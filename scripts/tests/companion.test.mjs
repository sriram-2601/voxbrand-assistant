import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";

let handler;
const local = { pairedOrigin: "https://assistant.example.com", siteOrigins: ["https://shop.example.com"] };
const session = {};
let created = 0, executed = 0;
const storage = (data) => ({
  get: async (keys) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, data[key]])),
  set: async (value) => Object.assign(data, value),
  remove: async (keys) => { for (const key of Array.isArray(keys) ? keys : [keys]) delete data[key]; },
  clear: async () => { for (const key of Object.keys(data)) delete data[key]; },
});
globalThis.crypto ||= webcrypto;
globalThis.chrome = {
  storage: { local: storage(local), session: storage(session) },
  runtime: { getURL: () => "chrome-extension://trusted/", onMessage: { addListener: (fn) => { handler = fn; } } },
  permissions: {
    contains: async ({ origins }) => origins.every((o) => local.siteOrigins.includes(o.replace(/\/\*$/, ""))),
    getAll: async () => ({ origins: [] }), remove: async () => {},
  },
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
  tabs: {
    create: async ({ url }) => { created++; return { id: 1, url }; },
    get: async () => ({ id: 1, url: "https://shop.example.com/products" }),
    update: async (id, { url }) => ({ id, url }),
  },
  scripting: {
    unregisterContentScripts: async () => {},
    executeScript: async ({ args: [command] }) => {
      if (command.kind === "describe") return [{ result: { label: "Search", tag: "BUTTON", url: "https://shop.example.com/products", value: command.value } }];
      executed++;
      return [{ result: { message: "Executed" } }];
    },
  },
};
const { publicOrigin } = await import("../../extensions/voxbrand-companion/background.js");
const appSender = { url: local.pairedOrigin + "/", tab: { id: 99 } };
const popupSender = { url: "chrome-extension://trusted/popup.html" };
const send = (command, sender = appSender, source = "app") => new Promise((resolve) => handler({ source, command }, sender, resolve));

test("public URL boundary rejects private addresses, protocols and credentials", () => {
  for (const url of ["http://shop.example.com", "https://localhost", "https://127.0.0.1", "https://0x7f000001", "https://[::1]", "https://host.local", "https://user:secret@example.com", "file:///etc/passwd", "https://host.internal", "https://example.com:9443"]) {
    assert.throws(() => publicOrigin(url), undefined, url);
  }
  assert.equal(publicOrigin("https://shop.example.com/path"), "https://shop.example.com");
});
test("unpaired origins and fake popup senders cannot control the browser", async () => {
  assert.match((await send({ kind: "open", url: "https://shop.example.com" }, { url: "https://attacker.example.com", tab: { id: 7 } })).error, /Unpaired/);
  assert.match((await send({ kind: "arm" }, appSender, "popup")).error, /Unpaired/);
  assert.equal(created, 0);
});
test("control is disabled until explicitly armed and site grants are enforced", async () => {
  assert.match((await send({ kind: "open", url: "https://shop.example.com" })).error, /Enable browser control/);
  await send({ kind: "arm" }, popupSender, "popup");
  assert.match((await send({ kind: "open", url: "https://unpermitted.example.com" })).error, /Site permission needed/);
  assert.equal(created, 0);
  assert.equal((await send({ kind: "open", url: "https://shop.example.com" })).tabId, 1);
  assert.equal(created, 1);
});
test("input actions only queue a popup approval; concurrent approval is single use", async () => {
  const command = { kind: "click", snapshot: "snapshot", elementId: "0", value: "", url: "" };
  const pending = await send(command);
  assert.equal(pending.needsApproval, true);
  assert.equal(executed, 0);
  const results = await Promise.all([
    send({ kind: "approve", id: pending.id }, popupSender, "popup"),
    send({ kind: "approve", id: pending.id }, popupSender, "popup"),
  ]);
  assert.equal(executed, 1);
  assert.ok(results.some((result) => /expired/i.test(result.error || "")));
  const poll = await send({ kind: "approval_status", id: pending.id });
  assert.equal(poll.result.message, "Executed");
});
test("rejection, cancellation and sensitive values do not execute an action", async () => {
  const command = { kind: "type", snapshot: "snapshot", elementId: "0", value: "Delhi", url: "" };
  const pending = await send(command);
  await send({ kind: "reject", id: pending.id }, popupSender, "popup");
  assert.match((await send({ kind: "approval_status", id: pending.id })).error, /rejected/);
  const second = await send(command);
  await send({ kind: "cancel" });
  assert.match((await send({ kind: "approve", id: second.id }, popupSender, "popup")).error, /expired/i);
  assert.match((await send({ ...command, value: "4111 1111 1111 1111" })).error, /Sensitive/);
  assert.equal(executed, 1);
});
test("disabling control blocks subsequent actions", async () => {
  await send({ kind: "disarm" }, popupSender, "popup");
  assert.match((await send({ kind: "read" })).error, /Enable browser control/);
});
const { pageOperation } = await import("../../extensions/voxbrand-companion/page.js");
test("login and checkout pages are blocked without reading any content", () => {
  globalThis.location = { pathname: "/checkout", origin: "https://shop.example.com", href: "https://shop.example.com/checkout" };
  const result = pageOperation({ kind: "read" });
  assert.equal(result.blocked, true);
  assert.equal(result.text, undefined);
});
test("stale page snapshots cannot be used to click", () => {
  globalThis.location = { pathname: "/products", origin: "https://shop.example.com", href: "https://shop.example.com/products" };
  globalThis.document = { querySelectorAll: () => [] };
  globalThis.__voxSnapshot = null;
  assert.throws(() => pageOperation({ kind: "click", snapshot: "old", elementId: "0" }), /Page changed/);
});
test("commitment buttons and changed approved labels are blocked", () => {
  let label = "Pay";
  const button = {
    type: "button", tagName: "BUTTON", isConnected: true, name: "", id: "",
    getClientRects: () => [1], getAttribute: (key) => key === "aria-label" ? label : null,
    closest: () => null, click: () => { throw new Error("Must never execute"); },
  };
  globalThis.getComputedStyle = () => ({ visibility: "visible" });
  globalThis.__voxSnapshot = { token: "latest", url: location.href, elements: [button] };
  assert.throws(() => pageOperation({ kind: "describe", snapshot: "latest", elementId: "0" }), /Final commitments/);
  label = "Search";
  assert.throws(() => pageOperation({ kind: "click", snapshot: "latest", elementId: "0", approvedLabel: "Different" }), /element changed/);
});
