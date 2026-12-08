import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { HttpError } from "../vox/errors";

// Application safety caps. These are separate from provider usage estimates,
// and are never reduced after a failed or uncertain request.
export const budgetPolicy = {
  limitCents: 500,
  liveSessionSeconds: 60,
  plan: { limit: 50, cents: 10 },
  research: { limit: 10, cents: 25 },
  live: { limit: 3, cents: 200 },
} as const;
// Reviewed against provider pricing pages on 2026-11-12. Update this version
// and the rates together when a provider changes its prices or model.
export const pricing = {
  version: "2026-11-12",
  openai: {
    model: "gpt-5.4-mini",
    inputMicrosPerToken: 0.75,
    cachedInputMicrosPerToken: 0.075,
    outputMicrosPerToken: 4.5,
    webSearchMicrosPerCall: 10_000,
    source: "https://developers.openai.com/api/docs/pricing",
  },
  google: {
    model: process.env.GEMINI_LIVE_MODEL || "gemini-2.0-flash-exp",
    inputTextMicrosPerToken: 0.75,
    inputAudioMicrosPerToken: 3,
    outputTextMicrosPerToken: 4.5,
    outputAudioMicrosPerToken: 12,
    source: "https://ai.google.dev/gemini-api/docs/pricing",
  },
} as const;
export type Operation = "plan" | "research" | "live";
type Counters = { plan: number; research: number; live: number; reservedCents: number };
const empty = (): Counters => ({ plan: 0, research: 0, live: 0, reservedCents: 0 });
type Provider = "openai" | "google";
type UsageStatus = "pending" | "recorded" | "uncertain";
export interface BudgetReservation {
  id: string;
  budgetId: string;
  operation: Operation;
  provider: Provider;
  expectedModel: string;
  reservationCents: number;
  priceVersion: string;
}
export interface ProviderUsage {
  provider: Provider;
  model: string;
  inputTextTokens: number;
  inputAudioTokens?: number;
  outputTextTokens: number;
  outputAudioTokens?: number;
  cachedInputTokens?: number;
  unknownInputTokens?: number;
  unknownOutputTokens?: number;
  toolCalls?: number;
}
type UsageEvent = Omit<BudgetReservation, "expectedModel"> & {
  expectedModel: string;
  model?: string | null;
  status: UsageStatus;
  usagePriceVersion?: string;
  inputTextTokens: number;
  inputAudioTokens: number;
  outputTextTokens: number;
  outputAudioTokens: number;
  cachedInputTokens: number;
  unknownInputTokens: number;
  unknownOutputTokens: number;
  toolCalls: number;
  estimatedMicros: number | null;
  usageReported: number;
};
const usageSchema = new mongoose.Schema({
  id: String, budgetId: String, operation: String, provider: String, expectedModel: String, model: String,
  reservationCents: Number, priceVersion: String, status: String, usagePriceVersion: String,
  inputTextTokens: Number, inputAudioTokens: Number, outputTextTokens: Number,
  outputAudioTokens: Number, cachedInputTokens: Number, unknownInputTokens: Number,
  unknownOutputTokens: Number, toolCalls: Number, estimatedMicros: Number, usageReported: Number,
  createdAt: { type: Date, default: Date.now },
}, { _id: false, versionKey: false, strict: true });
const schema = new mongoose.Schema({
  _id: String, plan: { type: Number, default: 0 }, research: { type: Number, default: 0 },
  live: { type: Number, default: 0 }, reservedCents: { type: Number, default: 0 },
  usage: { type: [usageSchema], default: [] },
}, { versionKey: false });
const MongoBudget = mongoose.models.JarvisBudget ?? mongoose.model("JarvisBudget", schema);

export function budgetPeriod(userId: string, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return { id: `${userId}:${day}`, resetsAt: new Date(`${day}T00:00:00Z`).getTime() + 86400000 };
}
const memBudgets = new Map<string, Counters>();
const memEvents = new Map<string, UsageEvent[]>();

async function mongo() {
  if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 10000 });
}
export async function readBudget(userId: string) {
  const { id, resetsAt } = budgetPeriod(userId);
  const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
  let counters: Counters;
  let events: UsageEvent[];
  if (process.env.MONGODB_URI) {
    await mongo();
    await MongoBudget.updateMany(
      { _id: id, usage: { $elemMatch: { status: "pending", createdAt: { $lt: staleBefore } } } },
      { $set: { "usage.$[event].status": "uncertain" } },
      { arrayFilters: [{ "event.status": "pending", "event.createdAt": { $lt: staleBefore } }] },
    );
    const doc = await MongoBudget.findById(id).lean() as unknown as (Counters & { usage?: UsageEvent[] }) | null;
    counters = doc ?? empty();
    events = doc?.usage ?? [];
  } else {
    try {
      const { pool } = await import("@workspace/db");
      await pool.query(
        "UPDATE jarvis_usage_events SET status='uncertain' WHERE budget_id=$1 AND status='pending' AND created_at<$2",
        [id, staleBefore],
      );
      const [budget, usage] = await Promise.all([pool.query(
        'SELECT plan, research, live, reserved_cents AS "reservedCents" FROM jarvis_budgets WHERE id=$1', [id],
      ), pool.query(
        `SELECT id, budget_id AS "budgetId", operation, provider, expected_model AS "expectedModel",
          model, reservation_cents AS "reservationCents",
          reservation_price_version AS "reservationPriceVersion",
          usage_price_version AS "usagePriceVersion", status,
          input_text_tokens AS "inputTextTokens", input_audio_tokens AS "inputAudioTokens",
          output_text_tokens AS "outputTextTokens", output_audio_tokens AS "outputAudioTokens",
          cached_input_tokens AS "cachedInputTokens", unknown_input_tokens AS "unknownInputTokens",
          unknown_output_tokens AS "unknownOutputTokens", tool_calls AS "toolCalls",
          estimated_micros AS "estimatedMicros", usage_reported AS "usageReported"
         FROM jarvis_usage_events WHERE budget_id=$1`, [id],
      )]);
      counters = budget.rows[0] ?? empty();
      events = usage.rows.map((row: Record<string, unknown>) => ({
        ...row,
        estimatedMicros: row.estimatedMicros === null || row.estimatedMicros === undefined ? null : Number(row.estimatedMicros),
        reservationCents: Number(row.reservationCents),
        usageReported: Number(row.usageReported),
        priceVersion: row.reservationPriceVersion,
      })) as UsageEvent[];
    } catch {
      counters = memBudgets.get(id) ?? empty();
      events = memEvents.get(id) ?? [];
    }
  }
  const missingByOperation = {
    plan: Math.max(0, counters.plan - events.filter(event => event.operation === "plan").length),
    research: Math.max(0, counters.research - events.filter(event => event.operation === "research").length),
    live: Math.max(0, counters.live - events.filter(event => event.operation === "live").length),
  };
  const missingReservations = missingByOperation.plan + missingByOperation.research + missingByOperation.live;
  const operationSummaries = (["plan", "research", "live"] as const).map(operation => {
    const operationEvents = events.filter(event => event.operation === operation);
    return {
      operation, used: counters[operation], limit: budgetPolicy[operation].limit,
      remaining: Math.max(0, budgetPolicy[operation].limit - counters[operation]),
      reservationUsd: budgetPolicy[operation].cents / 100,
      reservedUsd: counters[operation] * budgetPolicy[operation].cents / 100,
      estimatedUsd: sumEstimates(operationEvents),
      reportedCount: operationEvents.filter(event => event.usageReported > 0).length,
      pendingCount: operationEvents.filter(event => event.status === "pending").length,
      uncertainCount: operationEvents.filter(event => event.status === "uncertain").length + missingByOperation[operation],
      mismatchCount: operationEvents.filter(isMismatch).length,
    };
  });
  const recordedEvents = events.filter(event => event.usageReported > 0);
  const mismatchCount = events.filter(isMismatch).length;
  const pricingChanged = events.some(event =>
    event.usageReported > 0 && (event.usagePriceVersion !== pricing.version ||
      event.priceVersion !== pricing.version || !modelMatchesCurrent(event)),
  );
  return {
    resetsAt: new Date(resetsAt).toISOString(), limitUsd: budgetPolicy.limitCents / 100,
    reservedUsd: counters.reservedCents / 100,
    remainingUsd: Math.max(0, budgetPolicy.limitCents - counters.reservedCents) / 100,
    liveSessionSeconds: budgetPolicy.liveSessionSeconds,
    estimatedUsd: sumEstimates(recordedEvents),
    reportedCount: recordedEvents.length,
    pendingCount: events.filter(event => event.status === "pending").length,
    uncertainCount: events.filter(event => event.status === "uncertain").length + missingReservations,
    mismatchCount, pricingChanged, pricingVersion: pricing.version,
    pricingAsOf: pricing.version,
    pricingSources: [pricing.openai.source, pricing.google.source],
    operations: operationSummaries,
  };
}
export async function reserveBudget(userId: string, operation: Operation): Promise<BudgetReservation> {
  const { id, resetsAt } = budgetPeriod(userId);
  const { cents, limit } = budgetPolicy[operation];
  const reservation: BudgetReservation = {
    id: randomUUID(), budgetId: id, operation,
    provider: operation === "live" ? "google" : "openai",
    expectedModel: operation === "live" ? pricing.google.model : pricing.openai.model,
    reservationCents: cents, priceVersion: pricing.version,
  };
  let accepted = false;
  if (process.env.MONGODB_URI) {
    await mongo();
    // _id is unique; bootstrap separately so conditional upsert cannot exceed quotas.
    await MongoBudget.updateOne({ _id: id }, { $setOnInsert: empty() }, { upsert: true }).catch((e) => {
      if (e.code !== 11000) throw e;
    });
    const result = await MongoBudget.updateOne(
      { _id: id, [operation]: { $lt: limit }, reservedCents: { $lte: budgetPolicy.limitCents - cents } },
      { $inc: { [operation]: 1, reservedCents: cents }, $push: { usage: {
        ...reservation, model: null, status: "pending", inputTextTokens: 0, inputAudioTokens: 0,
        outputTextTokens: 0, outputAudioTokens: 0, cachedInputTokens: 0,
        unknownInputTokens: 0, unknownOutputTokens: 0, toolCalls: 0,
        estimatedMicros: null, usageReported: 0, createdAt: new Date(),
      } } },
    );
    accepted = result.modifiedCount === 1;
  } else {
    try {
      const { pool } = await import("@workspace/db");
      // The reservation counter and its usage-ledger row commit atomically.
      // Column name is exclusively the server-owned Operation enum.
      const result = await pool.query(`
        WITH reserved AS (
          INSERT INTO jarvis_budgets (id, ${operation}, reserved_cents) VALUES ($1, 1, $2)
          ON CONFLICT (id) DO UPDATE SET ${operation}=jarvis_budgets.${operation}+1,
            reserved_cents=jarvis_budgets.reserved_cents+$2
          WHERE jarvis_budgets.${operation}<$3 AND jarvis_budgets.reserved_cents<=$4
          RETURNING id
        )
        INSERT INTO jarvis_usage_events
          (id,budget_id,operation,provider,expected_model,reservation_cents,reservation_price_version)
        SELECT $5,id,$6,$7,$8,$2,$9 FROM reserved
        RETURNING id`, [id, cents, limit, budgetPolicy.limitCents - cents,
        reservation.id, operation, reservation.provider, reservation.expectedModel, reservation.priceVersion]);
      accepted = result.rowCount === 1;
    } catch {
      const current = memBudgets.get(id) ?? empty();
      if (current[operation] < limit && current.reservedCents <= budgetPolicy.limitCents - cents) {
        current[operation]++;
        current.reservedCents += cents;
        memBudgets.set(id, current);
        const evs = memEvents.get(id) ?? [];
        evs.push({
          ...reservation,
          status: "pending",
          inputTextTokens: 0,
          inputAudioTokens: 0,
          outputTextTokens: 0,
          outputAudioTokens: 0,
          cachedInputTokens: 0,
          unknownInputTokens: 0,
          unknownOutputTokens: 0,
          toolCalls: 0,
          estimatedMicros: null,
          usageReported: 0,
          createdAt: new Date(),
        } as any);
        memEvents.set(id, evs);
        accepted = true;
      }
    }
  }
  if (!accepted) throw new HttpError(429, `Your daily assistant request or reserved-cost budget is exhausted. Resets at ${new Date(resetsAt).toISOString()}.`);
  return reservation;
}

type NormalizedUsage = {
  model: string;
  inputTextTokens: number;
  inputAudioTokens: number;
  outputTextTokens: number;
  outputAudioTokens: number;
  cachedInputTokens: number;
  unknownInputTokens: number;
  unknownOutputTokens: number;
  toolCalls: number;
  estimatedMicros: number | null;
};
function safeCount(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? Math.min(value, 2_000_000_000) : 0;
}
function normalizeUsage(reservation: BudgetReservation, report: ProviderUsage): NormalizedUsage {
  const inputTextTokens = safeCount(report.inputTextTokens);
  const inputAudioTokens = safeCount(report.inputAudioTokens);
  const outputTextTokens = safeCount(report.outputTextTokens);
  const outputAudioTokens = safeCount(report.outputAudioTokens);
  const cachedInputTokens = Math.min(inputTextTokens, safeCount(report.cachedInputTokens));
  const unknownInputTokens = safeCount(report.unknownInputTokens);
  const unknownOutputTokens = safeCount(report.unknownOutputTokens);
  const toolCalls = safeCount(report.toolCalls);
  const model = report.model.slice(0, 120);
  const modelIsKnown = report.provider === reservation.provider &&
    (report.provider === "openai"
      ? model === pricing.openai.model || model.startsWith(`${pricing.openai.model}-`)
      : model === pricing.google.model);
  let cost: number | null = null;
  if (modelIsKnown && unknownInputTokens === 0 && unknownOutputTokens === 0) {
    if (report.provider === "openai") {
      cost = (inputTextTokens - cachedInputTokens) * pricing.openai.inputMicrosPerToken
        + cachedInputTokens * pricing.openai.cachedInputMicrosPerToken
        + outputTextTokens * pricing.openai.outputMicrosPerToken
        + toolCalls * pricing.openai.webSearchMicrosPerCall;
    } else {
      cost = inputTextTokens * pricing.google.inputTextMicrosPerToken
        + inputAudioTokens * pricing.google.inputAudioMicrosPerToken
        + outputTextTokens * pricing.google.outputTextMicrosPerToken
        + outputAudioTokens * pricing.google.outputAudioMicrosPerToken;
    }
  }
  return {
    model, inputTextTokens, inputAudioTokens, outputTextTokens, outputAudioTokens,
    cachedInputTokens, unknownInputTokens, unknownOutputTokens, toolCalls,
    estimatedMicros: cost === null ? null : Math.round(cost),
  };
}

export async function recordProviderUsage(
  reservation: BudgetReservation,
  report: ProviderUsage | null,
  complete = true,
): Promise<void> {
  if (!report || report.provider !== reservation.provider) {
    await markUsageUncertain(reservation);
    return;
  }
  const usage = normalizeUsage(reservation, report);
  if (usage.inputTextTokens + usage.inputAudioTokens + usage.outputTextTokens +
      usage.outputAudioTokens + usage.unknownInputTokens + usage.unknownOutputTokens === 0) {
    await markUsageUncertain(reservation);
    return;
  }
  const status: UsageStatus = usage.estimatedMicros === null ? "uncertain" : complete ? "recorded" : "pending";
  if (process.env.MONGODB_URI) {
    await mongo();
    await MongoBudget.updateOne(
      { _id: reservation.budgetId, "usage.id": reservation.id },
      { $set: {
        "usage.$[event].model": usage.model,
        "usage.$[event].usagePriceVersion": pricing.version,
        "usage.$[event].status": status,
        "usage.$[event].inputTextTokens": usage.inputTextTokens,
        "usage.$[event].inputAudioTokens": usage.inputAudioTokens,
        "usage.$[event].outputTextTokens": usage.outputTextTokens,
        "usage.$[event].outputAudioTokens": usage.outputAudioTokens,
        "usage.$[event].cachedInputTokens": usage.cachedInputTokens,
        "usage.$[event].unknownInputTokens": usage.unknownInputTokens,
        "usage.$[event].unknownOutputTokens": usage.unknownOutputTokens,
        "usage.$[event].toolCalls": usage.toolCalls,
        "usage.$[event].estimatedMicros": usage.estimatedMicros,
        "usage.$[event].usageReported": 1,
      } },
      { arrayFilters: [{ "event.id": reservation.id, "event.status": { $in: ["pending", "recorded", "uncertain"] } }] },
    );
  } else {
    const { pool } = await import("@workspace/db");
    await pool.query(
      `UPDATE jarvis_usage_events SET model=$3,usage_price_version=$4,status=$5,
        input_text_tokens=$6,input_audio_tokens=$7,output_text_tokens=$8,output_audio_tokens=$9,
        cached_input_tokens=$10,unknown_input_tokens=$11,unknown_output_tokens=$12,
        tool_calls=$13,estimated_micros=$14,usage_reported=1
       WHERE id=$1 AND budget_id=$2`,
      [reservation.id, reservation.budgetId, usage.model, pricing.version, status,
        usage.inputTextTokens, usage.inputAudioTokens, usage.outputTextTokens, usage.outputAudioTokens,
        usage.cachedInputTokens, usage.unknownInputTokens, usage.unknownOutputTokens, usage.toolCalls,
        usage.estimatedMicros],
    );
  }
}

export async function markUsageUncertain(reservation: BudgetReservation): Promise<void> {
  if (process.env.MONGODB_URI) {
    await mongo();
    await MongoBudget.updateOne(
      { _id: reservation.budgetId, usage: { $elemMatch: { id: reservation.id, status: "pending" } } },
      { $set: { "usage.$[event].status": "uncertain" } },
      { arrayFilters: [{ "event.id": reservation.id, "event.status": "pending" }] },
    );
  } else {
    const { pool } = await import("@workspace/db");
    await pool.query("UPDATE jarvis_usage_events SET status='uncertain' WHERE id=$1 AND budget_id=$2 AND status='pending'", [reservation.id, reservation.budgetId]);
  }
}

export async function finishProviderUsage(reservation: BudgetReservation): Promise<void> {
  if (process.env.MONGODB_URI) {
    await mongo();
    await MongoBudget.updateOne(
      { _id: reservation.budgetId, usage: { $elemMatch: { id: reservation.id, status: "pending" } } },
      { $set: { "usage.$[event].status": "recorded" } },
      { arrayFilters: [{ "event.id": reservation.id, "event.status": "pending", "event.usageReported": { $gt: 0 }, "event.estimatedMicros": { $ne: null } }] },
    );
    await MongoBudget.updateOne(
      { _id: reservation.budgetId, usage: { $elemMatch: { id: reservation.id, status: "pending" } } },
      { $set: { "usage.$[event].status": "uncertain" } },
      { arrayFilters: [{ "event.id": reservation.id, "event.status": "pending" }] },
    );
  } else {
    const { pool } = await import("@workspace/db");
    await pool.query(
      `UPDATE jarvis_usage_events SET status=CASE WHEN usage_reported>0 AND estimated_micros IS NOT NULL THEN 'recorded' ELSE 'uncertain' END
       WHERE id=$1 AND budget_id=$2 AND status='pending'`,
      [reservation.id, reservation.budgetId],
    );
  }
}

export function geminiUsageReport(model: string, raw: unknown): ProviderUsage | null {
  if (!raw || typeof raw !== "object") return null;
  const usage = raw as Record<string, unknown>;
  const details = (value: unknown) => Array.isArray(value) ? value as Record<string, unknown>[] : [];
  const inputDetails = details(usage.promptTokensDetails);
  const toolInputDetails = details(usage.toolUsePromptTokensDetails);
  const outputDetails = details(usage.responseTokensDetails);
  const byModality = (items: Record<string, unknown>[], modality: string) =>
    items.filter(item => item.modality === modality).reduce((sum, item) => sum + safeCount(item.tokenCount), 0);
  const promptTotal = safeCount(usage.promptTokenCount) + safeCount(usage.toolUsePromptTokenCount);
  const outputTotal = safeCount(usage.responseTokenCount);
  const inputTextTokens = byModality(inputDetails, "TEXT") + byModality(toolInputDetails, "TEXT");
  const inputAudioTokens = byModality(inputDetails, "AUDIO") + byModality(toolInputDetails, "AUDIO");
  const outputTextTokens = byModality(outputDetails, "TEXT");
  const outputAudioTokens = byModality(outputDetails, "AUDIO");
  const knownInput = inputTextTokens + inputAudioTokens;
  const knownOutput = outputTextTokens + outputAudioTokens;
  return {
    provider: "google", model,
    inputTextTokens, inputAudioTokens, outputTextTokens, outputAudioTokens,
    unknownInputTokens: Math.max(0, promptTotal - knownInput),
    unknownOutputTokens: Math.max(0, outputTotal - knownOutput),
  };
}

function sumEstimates(events: UsageEvent[]): number {
  return events.reduce((sum, event) => sum + (event.estimatedMicros ?? 0), 0) / 1_000_000;
}
function modelMatchesCurrent(event: UsageEvent): boolean {
  const expected = event.provider === "google" ? pricing.google.model : pricing.openai.model;
  const model = event.model ?? event.expectedModel;
  return model === expected || (event.provider === "openai" && model.startsWith(`${expected}-`));
}
function isMismatch(event: UsageEvent): boolean {
  return (event.estimatedMicros !== null && event.estimatedMicros !== undefined &&
      event.estimatedMicros > event.reservationCents * 10_000) ||
    (event.usageReported > 0 &&
      (event.usagePriceVersion !== pricing.version || event.priceVersion !== pricing.version || !modelMatchesCurrent(event)));
}
