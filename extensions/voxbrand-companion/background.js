import { pageOperation } from "./page.js";

export function publicOrigin(raw) {
  const u = new URL(raw);
  const host = u.hostname;
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")
    || !host.includes(".") || host.includes(":") || /^[\d.]+$/.test(host)
    || /\.(local|localhost|internal|test|invalid)$/i.test(host)) throw new Error("Only public HTTPS domains are allowed.");
  return u.origin;
}
const state = () => chrome.storage.session.get(["targetTab", "pending", "approvalResult", "armedUntil"]);
async function config() { return chrome.storage.local.get(["pairedOrigin", "siteOrigins"]); }
async function checkSite(url) {
  const origin = publicOrigin(url);
  const cfg = await config();
  if (origin === cfg.pairedOrigin) throw new Error("The assistant cannot automate its own app.");
  if (!cfg.siteOrigins?.includes(origin) || !await chrome.permissions.contains({ origins: [`${origin}/*`] })) {
    throw new Error(`Site permission needed: open the extension popup and grant ${origin}, then retry.`);
  }
  return origin;
}
async function target() {
  const saved = await state();
  if (!saved.targetTab) throw new Error("No task tab. Ask to open a website, or attach a tab from the extension popup.");
  const tab = await chrome.tabs.get(saved.targetTab);
  await checkSite(tab.url || "");
  return tab;
}
async function operation(tabId, command) {
  const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: pageOperation, args: [command] });
  return result?.result;
}
async function browserCommand(command) {
  const saved = await state();
  if (command.kind === "status") {
    const cfg = await config();
    return { connected: true, version: "1.0.0", pairedOrigin: cfg.pairedOrigin, siteOrigins: cfg.siteOrigins || [], armed: saved.armedUntil > Date.now() };
  }
  if (command.kind === "cancel") {
    if (saved.pending) await chrome.storage.session.set({ approvalResult: { id: saved.pending.id, error: "Cancelled by user." } });
    await chrome.storage.session.remove("pending");
    await chrome.action.setBadgeText({ text: "" });
    return { message: "Pending action cancelled." };
  }
  if (command.kind === "approval_status") {
    if (saved.approvalResult?.id === command.id) return saved.approvalResult;
    if (saved.pending?.id === command.id && saved.pending.expiresAt > Date.now()) return { waiting: true };
    return { error: "Approval expired or was cancelled. No action was executed." };
  }
  if (!saved.armedUntil || saved.armedUntil < Date.now()) throw new Error("Enable browser control for 15 minutes in the extension popup first.");
  if (saved.pending) throw new Error("An action is already awaiting approval. Approve, reject or cancel it first.");
  if (command.kind === "open") {
    if (typeof command.url !== "string" || command.url.length > 2000) throw new Error("Invalid URL.");
    await checkSite(command.url);
    let tab;
    if (saved.targetTab) {
      // Recheck the current tab before replacing a user-attached tab.
      await target();
      tab = await chrome.tabs.update(saved.targetTab, { url: command.url });
    } else {
      tab = await chrome.tabs.create({ url: command.url, active: false });
      await chrome.storage.session.set({ targetTab: tab.id });
    }
    return { message: "Opened permitted website in the task tab. Read it after loading to verify.", tabId: tab.id };
  }
  const tab = await target();
  if (["read", "scroll"].includes(command.kind)) return operation(tab.id, command);
  if (command.kind === "back") throw new Error("Use Open with a permitted HTTPS URL; automatic browser history is disabled.");
  if (!["click", "type", "select"].includes(command.kind)) throw new Error("Unsupported command.");
  if (typeof command.value !== "string" || command.value.length > 2000 || /(?:\d[ -]?){12,19}/.test(command.value)
    || /password|one.time.code|\botp\b|\bcvv\b/i.test(command.value)) throw new Error("Sensitive or invalid input is not permitted.");
  const description = await operation(tab.id, { ...command, kind: "describe" });
  if (description?.blocked) throw new Error(description.message);
  const id = crypto.randomUUID();
  await chrome.storage.session.set({ pending: {
    id, command, description, tabId: tab.id, pageUrl: tab.url,
    expiresAt: Date.now() + 120000,
  } });
  await chrome.action.setBadgeText({ text: "!" });
  await chrome.action.setBadgeBackgroundColor({ color: "#d94b35" });
  return { needsApproval: true, id, message: "Open the VoxBrand extension popup to review and approve this exact input action." };
}

async function popupMessage(command) {
  if (command.kind === "popup_status") return { ...await config(), ...await state() };
  if (command.kind === "arm") {
    await chrome.storage.session.set({ armedUntil: Date.now() + 15 * 60000 });
    return { message: "Enabled for 15 minutes. You can disable at any time." };
  }
  if (command.kind === "disarm") {
    await browserCommand({ kind: "cancel" });
    await chrome.storage.session.set({ armedUntil: 0 });
    return { message: "Browser control disabled." };
  }
  if (command.kind === "attach") {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await checkSite(tab?.url || "");
    await chrome.storage.session.set({ targetTab: tab.id });
    return { message: "This tab is now the task tab. Its visible text may be shared with AI when you request a task." };
  }
  if (command.kind === "approve" || command.kind === "reject") {
    const saved = await state();
    const pending = saved.pending;
    if (!pending || pending.id !== command.id || pending.expiresAt < Date.now()) throw new Error("Approval expired.");
    // Consume before side effects. Approval cannot be replayed after worker restart.
    await chrome.storage.session.remove("pending");
    await chrome.action.setBadgeText({ text: "" });
    if (command.kind === "reject") {
      await chrome.storage.session.set({ approvalResult: { id: pending.id, error: "User rejected this action." } });
      return { message: "Rejected. Nothing was executed." };
    }
    try {
      if (saved.armedUntil < Date.now()) throw new Error("Browser control permission expired.");
      const tab = await chrome.tabs.get(pending.tabId);
      await checkSite(tab.url || "");
      if (tab.url !== pending.pageUrl) throw new Error("Page changed since the approval request.");
      const current = await operation(tab.id, { ...pending.command, kind: "describe" });
      if (JSON.stringify(current) !== JSON.stringify(pending.description)) throw new Error("Element changed. Ask the assistant to read the page again.");
      const result = await operation(tab.id, { ...pending.command, approvedLabel: pending.description.label });
      await chrome.storage.session.set({ approvalResult: { id: pending.id, result } });
      return { message: "Executed once. Return to VoxBrand to see the result." };
    } catch (error) {
      await chrome.storage.session.set({ approvalResult: { id: pending.id, error: error.message } });
      throw error;
    }
  }
  if (command.kind === "unpair") {
    await popupMessage({ kind: "disarm" });
    await chrome.scripting.unregisterContentScripts();
    const permissions = await chrome.permissions.getAll();
    if (permissions.origins?.length) await chrome.permissions.remove({ origins: permissions.origins });
    await chrome.storage.local.clear();
    await chrome.storage.session.clear();
    return { message: "Unpaired and revoked all site access. Close or reload old app tabs." };
  }
  throw new Error("Unknown popup action.");
}
let queue = Promise.resolve();
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const work = queue.then(async () => {
    if (!message?.command || typeof message.command.kind !== "string") throw new Error("Invalid command.");
    if (message.source === "popup" && sender.url?.startsWith(chrome.runtime.getURL(""))) return popupMessage(message.command);
    const cfg = await config();
    if (message.source !== "app" || !cfg.pairedOrigin || !sender.tab || new URL(sender.url).origin !== cfg.pairedOrigin) throw new Error("Unpaired application.");
    return browserCommand(message.command);
  });
  queue = work.then(() => {}, () => {});
  work.then(respond, (error) => respond({ error: error?.message || "Browser action failed." }));
  return true;
});
