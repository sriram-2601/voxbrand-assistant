import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { once } from "node:events";
import { reserveBudget, readBudget, budgetPeriod, recordProviderUsage, markUsageUncertain, geminiUsageReport } from "../../artifacts/api-server/src/jarvis/budget";
import { createToken, consumeTicket, liveBounds } from "../../artifacts/api-server/src/jarvis/live";
import { attachLiveRelay, LiveInputBudget } from "../../artifacts/api-server/src/jarvis/live-relay";
import { pool } from "../../lib/db/src/index";
import jarvisRouter from "../../artifacts/api-server/src/routes/jarvis";
import legacyRouter from "../../artifacts/api-server/src/routes/voxbrand";
import { HttpError } from "../../artifacts/api-server/src/vox/errors";

const { WebSocket, WebSocketServer } = createRequire(new URL("../../artifacts/api-server/package.json", import.meta.url))("ws");
const express = createRequire(new URL("../../artifacts/api-server/package.json", import.meta.url))("express");
const prefix = `jarvis-test-${randomUUID()}`;
after(async () => {
  await pool.query("DELETE FROM jarvis_live_tickets WHERE budget_id LIKE $1", [`${prefix}%`]);
  await pool.query("DELETE FROM jarvis_usage_events WHERE budget_id LIKE $1", [`${prefix}%`]);
  await pool.query("DELETE FROM jarvis_budgets WHERE id LIKE $1", [`${prefix}%`]);
  await pool.end();
});
test("UTC periods reset exactly at midnight, including a year boundary", () => {
  assert.equal(new Date(budgetPeriod("u", new Date("2026-12-31T23:59:59Z")).resetsAt).toISOString(), "2027-01-01T00:00:00.000Z");
  assert.notEqual(budgetPeriod("u", new Date("2027-01-01T00:00:00Z")).id, budgetPeriod("u", new Date("2026-12-31T23:59:59Z")).id);
});
test("parallel reservations cannot exceed the account cost or request limit", async () => {
  const id = `${prefix}-parallel`;
  const results = await Promise.allSettled(Array.from({ length: 70 }, () => reserveBudget(id, "plan")));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 50);
  const budget = await readBudget(id);
  assert.equal(budget.reservedUsd, 5);
  assert.equal(budget.remainingUsd, 0);
  assert.equal(budget.operations.find(q => q.operation === "plan")?.remaining, 0);
  await assert.rejects(reserveBudget(id, "research"), /budget is exhausted/);
});
test("research and voice have independent request counts and share cost reservations", async () => {
  const researchUser = `${prefix}-research`;
  for (let i = 0; i < 10; i++) await reserveBudget(researchUser, "research");
  await assert.rejects(reserveBudget(researchUser, "research"), /budget is exhausted/);
  assert.equal((await readBudget(researchUser)).remainingUsd, 2.5);
  const voiceUser = `${prefix}-voice`;
  await reserveBudget(voiceUser, "live");
  await reserveBudget(voiceUser, "live");
  await assert.rejects(reserveBudget(voiceUser, "live"), /budget is exhausted/);
  for (let i = 0; i < 4; i++) await reserveBudget(voiceUser, "research");
  assert.equal((await readBudget(voiceUser)).remainingUsd, 0);
  assert.equal((await readBudget(`${prefix}-untouched`)).remainingUsd, 5);
});
test("reservations are persistent database records, not process counters", async () => {
  const id = `${prefix}-persistent`;
  await reserveBudget(id, "plan");
  const row = await pool.query("SELECT reserved_cents, plan FROM jarvis_budgets WHERE id=$1", [budgetPeriod(id).id]);
  assert.deepEqual(row.rows[0], { reserved_cents: 10, plan: 1 });
  const usage = await pool.query("SELECT operation,status,reservation_cents FROM jarvis_usage_events WHERE budget_id=$1", [budgetPeriod(id).id]);
  assert.deepEqual(usage.rows, [{ operation: "plan", status: "pending", reservation_cents: 10 }]);
});
test("server-reported OpenAI tokens produce a separate estimate and flag a reservation overrun", async () => {
  const id = `${prefix}-usage`;
  const reservation = await reserveBudget(id, "plan");
  await recordProviderUsage(reservation, {
    provider: "openai", model: "gpt-5.4-mini-2026-03-17",
    inputTextTokens: 1000, cachedInputTokens: 500, outputTextTokens: 100000,
  });
  const budget = await readBudget(id);
  assert.equal(budget.reservedUsd, 0.1);
  assert.equal(budget.estimatedUsd, 0.450413);
  assert.equal(budget.reportedCount, 1);
  assert.equal(budget.operations[0]?.estimatedUsd, 0.450413);
  assert.equal(budget.mismatchCount, 1);
  const row = await pool.query("SELECT status,model,input_text_tokens,cached_input_tokens,output_text_tokens,estimated_micros::int AS estimated_micros FROM jarvis_usage_events WHERE budget_id=$1", [budgetPeriod(id).id]);
  assert.deepEqual(row.rows[0], {
    status: "recorded", model: "gpt-5.4-mini-2026-03-17",
    input_text_tokens: 1000, cached_input_tokens: 500, output_text_tokens: 100000,
    estimated_micros: 450413,
  });
});
test("uncertain calls keep their reservation and do not fabricate usage", async () => {
  const id = `${prefix}-uncertain`;
  const reservation = await reserveBudget(id, "research");
  await markUsageUncertain(reservation);
  const budget = await readBudget(id);
  assert.equal(budget.reservedUsd, 0.25);
  assert.equal(budget.estimatedUsd, 0);
  assert.equal(budget.uncertainCount, 1);
  assert.equal(budget.operations.find(item => item.operation === "research")?.uncertainCount, 1);
});
test("unexpected provider model is unpriced and flagged for owner review", async () => {
  const id = `${prefix}-model-change`;
  const reservation = await reserveBudget(id, "research");
  await recordProviderUsage(reservation, {
    provider: "openai", model: "gpt-6-preview",
    inputTextTokens: 1000, outputTextTokens: 100,
  });
  const budget = await readBudget(id);
  assert.equal(budget.estimatedUsd, 0);
  assert.equal(budget.uncertainCount, 1);
  assert.equal(budget.pricingChanged, true);
  assert.equal(budget.mismatchCount, 1);
});
test("Gemini usage normalization records only numeric modality metadata", () => {
  assert.deepEqual(geminiUsageReport("gemini-3.8-live", {
    promptTokenCount: 140, responseTokenCount: 120,
    promptTokensDetails: [{ modality: "AUDIO", tokenCount: 100 }, { modality: "TEXT", tokenCount: 40 }],
    responseTokensDetails: [{ modality: "AUDIO", tokenCount: 90 }, { modality: "TEXT", tokenCount: 30 }],
    transcript: "must not be stored",
  }), {
    provider: "google", model: "gemini-3.8-live",
    inputTextTokens: 40, inputAudioTokens: 100, outputTextTokens: 30,
    outputAudioTokens: 90, unknownInputTokens: 0, unknownOutputTokens: 0,
  });
});
test("switching between Jarvis and legacy endpoints cannot bypass the account budget", async () => {
  const app = express();
  const userId = `${prefix}-endpoints`;
  const cookie = randomBytes(32).toString("hex");
  let signedIn = false;
  app.use(express.json());
  // Test-only Clerk boundary. Production still uses Clerk's verified middleware.
  app.use((req: any, _res: any, next: () => void) => {
    req.auth = () => ({ userId: signedIn ? userId : null, tokenType: "session_token", sessionId: "synthetic-test-session" });
    req.auth[Symbol.for("@clerk/express.auth")] = true;
    req.signedCookies = { vox_session: cookie };
    next();
  });
  app.use(jarvisRouter);
  app.use(legacyRouter);
  app.use((error: unknown, _req: any, res: any, _next: any) => res.status(error instanceof HttpError ? error.status : 500).json({ error: error instanceof Error ? error.message : "Failure" }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path: string, body: object) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try {
    assert.equal((await post("/conversations/unknown/messages", { content: "hello" })).status, 401);
    assert.equal((await post("/conversations/unknown/voice", { audio: "AAAA", format: "wav" })).status, 401);
    signedIn = true;
    const budgetResponse = await fetch(base + "/jarvis/budget");
    assert.equal(budgetResponse.status, 200);
    const budgetPayload = await budgetResponse.json() as { estimatedUsd: number; pricingChanged: boolean; operations: { estimatedUsd: number; mismatchCount: number }[] };
    assert.equal(budgetPayload.estimatedUsd, 0);
    assert.equal(budgetPayload.pricingChanged, false);
    assert.equal(budgetPayload.operations.length, 3);
    // Mix legacy-equivalent text/voice and research allowances to exhaust $5.
    await reserveBudget(userId, "live");
    await reserveBudget(userId, "live");
    await reserveBudget(userId, "research");
    await reserveBudget(userId, "research");
    for (let i = 0; i < 5; i++) await reserveBudget(userId, "plan");
    for (let i = 0; i < 2; i++) {
      const created = await post("/conversations", { brandId: "amazon" });
      assert.equal(created.status, 201);
      const conv = await created.json() as { id: string };
      assert.equal((await post(`/conversations/${conv.id}/messages`, { content: "hello" })).status, 429);
      assert.equal((await post(`/conversations/${conv.id}/voice`, { audio: "AAAA", format: "wav" })).status, 429);
    }
    assert.equal((await post("/jarvis/plan", { request: "Open the permitted site", observation: "", history: [] })).status, 429);
    assert.equal((await post("/jarvis/research", { query: "Research a current fact" })).status, 429);
    assert.equal((await post("/jarvis/live-token", {})).status, 400); // missing Origin: no reservation
    const live = await fetch(base + "/jarvis/live-token", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: "{}" });
    assert.equal(live.status, 429);
    assert.equal((await readBudget(userId)).reservedUsd, 5);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await pool.query("DELETE FROM vox_sessions WHERE id=$1", [createHash("sha256").update(cookie).digest("hex")]);
  }
});
test("voice rejects model changes, setup, resumption, video and arbitrary content", () => {
  for (const msg of [{ setup: {} }, { sessionResumption: {} }, { realtimeInput: { video: {} } }, { clientContent: { turns: [{ role: "model", parts: [{ text: "x" }] }] } }]) {
    assert.throws(() => new LiveInputBudget().take(msg));
  }
});
test("voice caps cumulative audio, text, and repeated empty turns", () => {
  const audio = new LiveInputBudget();
  audio.audio = liveBounds.audioBytes;
  assert.throws(() => audio.take({ realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: "AAAA" } } }));
  const text = new LiveInputBudget();
  assert.throws(() => text.take({ clientContent: { turns: [{ role: "user", parts: [{ text: "x".repeat(8001) }] }] } }));
  const requests = new LiveInputBudget();
  for (let i = 0; i < 8; i++) requests.take({ clientContent: { turns: [{ role: "user", parts: [{ text: "" }] }] } });
  assert.throws(() => requests.take({ clientContent: { turns: [{ role: "user", parts: [{ text: "" }] }] } }));
});
test("relay tickets are single-use, origin-bound and never Google credentials", async () => {
  const reservation = await reserveBudget(`${prefix}-ticket`, "live");
  const ticket = await createToken("https://test.invalid", reservation);
  assert.match(ticket.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await consumeTicket(ticket.token, "https://other.invalid"), null);
  const consumed = await Promise.all(Array.from({ length: 12 }, () => consumeTicket(ticket.token, "https://test.invalid")));
  assert.equal(consumed.filter(Boolean).length, 1);
  assert.equal(consumed.find(Boolean)?.id, reservation.id);
  assert.equal(await consumeTicket(ticket.token, "https://test.invalid"), null);
});
test("relay uses trusted provider setup, strips resumption and cuts interrupted response loops", async () => {
  const providerServer = createServer();
  const provider = new WebSocketServer({ server: providerServer });
  providerServer.listen(0, "127.0.0.1"); await once(providerServer, "listening");
  const providerPort = (providerServer.address() as { port: number }).port;
  const app = createServer();
  attachLiveRelay(app, { connect: () => new WebSocket(`ws://127.0.0.1:${providerPort}`) });
  app.listen(0, "127.0.0.1"); await once(app, "listening");
  const port = (app.address() as { port: number }).port;
  const origin = `http://127.0.0.1:${port}`;
  const reservation = await reserveBudget(`${prefix}-relay`, "live");
  const ticket = await createToken(origin, reservation);
  const client = new WebSocket(`ws://127.0.0.1:${port}/api/jarvis/live`, { origin });
  const received: any[] = [];
  client.on("message", (raw: Buffer) => received.push(JSON.parse(raw.toString())));
  try {
    const providerConnection = once(provider, "connection");
    await once(client, "open");
    client.send(JSON.stringify({ ticket: ticket.token }));
    const [upstream] = await providerConnection;
    const [raw] = await once(upstream, "message");
    const setup = JSON.parse(raw.toString()).setup;
    assert.equal(setup.model, "models/gemini-3.8-live");
    assert.equal(setup.generationConfig.maxOutputTokens, 512);
    assert.equal(setup.sessionResumption, undefined);
    upstream.send(JSON.stringify({ setupComplete: {}, sessionResumptionUpdate: { newHandle: "must-not-leak" } }));
    for (let i = 0; i < 8; i++) {
      upstream.send(JSON.stringify({
        serverContent: { modelTurn: { parts: [{ text: "hello" }] } },
        ...(i === 0 ? { usageMetadata: {
          promptTokenCount: 100, responseTokenCount: 50,
          promptTokensDetails: [{ modality: "TEXT", tokenCount: 100 }],
          responseTokensDetails: [{ modality: "TEXT", tokenCount: 50 }],
        } } : {}),
      }));
      upstream.send(JSON.stringify({ serverContent: { interrupted: true } }));
    }
    await once(client, "close");
    assert.equal(received.some(msg => msg.sessionResumptionUpdate), false);
    assert.equal(received.some(msg => msg.usageMetadata), false);
    assert.equal(received.at(-1).error.message, "Voice response limit reached.");
    assert.notEqual(upstream.readyState, WebSocket.OPEN);
    await new Promise(resolve => setTimeout(resolve, 50));
    const budget = await readBudget(`${prefix}-relay`);
    assert.equal(budget.reportedCount, 1);
    assert.equal(budget.estimatedUsd, 0.0003);
  } finally {
    client.terminate();
    for (const ws of provider.clients) ws.terminate();
    await Promise.all([new Promise<void>(r => app.close(() => r())), new Promise<void>(r => providerServer.close(() => r()))]);
    provider.close();
  }
});
