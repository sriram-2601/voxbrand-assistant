(() => {
  if (window.__voxCompanionBridge) return;
  window.__voxCompanionBridge = true;
  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    const message = event.data;
    if (!message || message.channel !== "voxbrand:request" || typeof message.id !== "string") return;
    try {
      const result = await chrome.runtime.sendMessage({ source: "app", command: message.command });
      window.postMessage({ channel: "voxbrand:response", id: message.id, result }, location.origin);
    } catch {
      window.postMessage({ channel: "voxbrand:response", id: message.id, result: { error: "Companion disconnected. Reload the app after updating the extension." } }, location.origin);
    }
  });
})();
