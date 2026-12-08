import type { VoiceInputFormat } from "@workspace/api-client-react";

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export function formatINR(n: number, currency = "INR") {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `Rs ${Math.round(n).toLocaleString("en-IN")}`;
  }
}

export function imgSrc(image: string) {
  if (!image) return "";
  if (/^(https?:|data:)/.test(image)) return image;
  return `${basePath}/${image.replace(/^\//, "")}`;
}

export function errStatus(e: unknown): number | undefined {
  if (e && typeof e === "object" && "status" in e) {
    const s = (e as { status?: unknown }).status;
    return typeof s === "number" ? s : undefined;
  }
  return undefined;
}

export function errMessage(e: unknown, fallback = "Something went wrong. Please try again.") {
  const status = errStatus(e);
  if (status === 401) return "You need to sign in for this step. Your cart and conversation stay right where they are.";
  if (status === 404) return "That item no longer exists on the server.";
  if (status === 413) return "That recording was too large. Try a shorter message.";
  if (e && typeof e === "object" && "data" in e) {
    const d = (e as { data?: unknown }).data;
    if (d && typeof d === "object" && "error" in d && typeof (d as { error: unknown }).error === "string") {
      return (d as { error: string }).error;
    }
  }
  if (e instanceof Error && e.message) return e.message.length > 160 ? fallback : e.message;
  return fallback;
}

export function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const list = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg", "audio/wav"];
  return list.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
}

export function mimeToFormat(mime: string): VoiceInputFormat {
  if (mime.includes("mp4") || mime.includes("aac") || mime.includes("m4a")) return "mp4";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  return "webm";
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result ?? "");
      resolve(s.slice(s.indexOf(",") + 1));
    };
    r.onerror = () => reject(new Error("Could not read the recording."));
    r.readAsDataURL(blob);
  });
}

export function timeAgo(iso: string) {
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return "";
  const s = Math.max(0, (Date.now() - d) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function suggestionsFor(type?: string): string[] {
  if (type === "telecom")
    return [
      "Which prepaid plan suits 2GB a day and OTT?",
      "My parents need a simple 4G phone under 8,000 rupees",
      "Where is my last order?",
      "I want to talk to a support person",
    ];
  return [
    "Laptop under 60,000 rupees for college coding",
    "Noise-cancelling headphones for my metro commute",
    "Phone with the best camera under 30,000",
    "Show me my cart",
  ];
}
