export interface BridgeStatus {
  connected: boolean;
  version?: string;
  pairedOrigin?: string;
  siteOrigins?: string[];
}
export interface BrowserResult {
  error?: string;
  message?: string;
  needsApproval?: boolean;
  waiting?: boolean;
  id?: string;
  result?: unknown;
  blocked?: boolean;
  [key: string]: unknown;
}

export function companion(command: object, timeout = 12000): Promise<BrowserResult> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const cleanup = () => { clearTimeout(timer); window.removeEventListener("message", receive); };
    const receive = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.channel !== "voxbrand:response" || event.data.id !== id) return;
      cleanup();
      const result = event.data.result as BrowserResult | undefined;
      if (!result || typeof result !== "object") reject(new Error("Invalid companion response."));
      else if (result.error) reject(new Error(result.error));
      else resolve(result);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Companion did not respond. Install, pair and reload the app tab. An in-flight action may still have executed; check the target tab before retrying."));
    }, timeout);
    window.addEventListener("message", receive);
    window.postMessage({ channel: "voxbrand:request", id, command }, window.location.origin);
  });
}
