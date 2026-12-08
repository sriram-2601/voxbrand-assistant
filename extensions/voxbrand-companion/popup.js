const $ = (id) => document.getElementById(id);
let pendingId;
function origin(raw) {
  const u = new URL(raw.trim());
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443") || !u.hostname.includes(".")
    || u.hostname.includes(":") || /^[\d.]+$/.test(u.hostname) || /\.(local|localhost|internal|test|invalid)$/i.test(u.hostname)) throw new Error("Use a public HTTPS origin.");
  if (u.pathname !== "/" || u.search || u.hash) throw new Error("Enter only the origin, without a page path.");
  return u.origin;
}
async function send(command) {
  const result = await chrome.runtime.sendMessage({ source: "popup", command });
  if (result?.error) throw new Error(result.error);
  return result;
}
async function refresh() {
  const s = await send({ kind: "popup_status" });
  $("paired").textContent = s.pairedOrigin ? `Paired: ${s.pairedOrigin}\nControl: ${s.armedUntil > Date.now() ? "enabled" : "disabled"}` : "Not paired";
  if (!$("app").value) $("app").value = s.pairedOrigin || "";
  $("sites").replaceChildren(...(s.siteOrigins || []).map((site) => { const li = document.createElement("li"); li.textContent = site; return li; }));
  const p = s.pending?.expiresAt > Date.now() ? s.pending : null;
  pendingId = p?.id;
  $("approval").hidden = !p; $("approveButtons").hidden = !p;
  if (p) $("approval").textContent = `APPROVE ONE REAL ACTION\nSite: ${p.description.url}\nAction: ${p.command.kind}\nElement: ${p.description.label}\nValue: ${p.command.value || "(none)"}\n\nThis may change your account or cart. Review the target page first. Never approve unexpected actions.`;
}
function bind(id, work) {
  $(id).addEventListener("click", async () => {
    $(id).disabled = true;
    try { const r = await work(); $("notice").textContent = r?.message || "Saved."; await refresh(); }
    catch (error) { $("notice").textContent = error.message || "Action failed."; }
    finally { $(id).disabled = false; }
  });
}
bind("pair", async () => {
  const pairedOrigin = origin($("app").value);
  const granted = await chrome.permissions.request({ origins: [`${pairedOrigin}/*`] });
  if (!granted) throw new Error("App access was not granted.");
  const old = await chrome.storage.local.get("pairedOrigin");
  if (old.pairedOrigin && old.pairedOrigin !== pairedOrigin) throw new Error("Unpair the previous app before changing origins.");
  await chrome.storage.local.set({ pairedOrigin });
  await chrome.scripting.unregisterContentScripts();
  await chrome.scripting.registerContentScripts([{ id: "vox-app-bridge", matches: [`${pairedOrigin}/*`], js: ["bridge.js"], runAt: "document_start", allFrames: true }]);
  return { message: "Paired. Reload the VoxBrand app tab to connect." };
});
bind("grant", async () => {
  const site = origin($("site").value);
  const granted = await chrome.permissions.request({ origins: [`${site}/*`] });
  if (!granted) throw new Error("Site permission was denied.");
  const s = await chrome.storage.local.get("siteOrigins");
  await chrome.storage.local.set({ siteOrigins: [...new Set([...(s.siteOrigins || []), site])] });
  return { message: `Access granted to ${site}.` };
});
for (const kind of ["arm", "disarm", "attach", "unpair"]) bind(kind, () => send({ kind }));
bind("approve", () => send({ kind: "approve", id: pendingId }));
bind("reject", () => send({ kind: "reject", id: pendingId }));
refresh().catch((e) => { $("notice").textContent = e.message; });
