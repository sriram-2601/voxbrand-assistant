import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceInputFormat } from "@workspace/api-client-react";
import { mimeToFormat, pickMime } from "./vox";

export const MAX_RECORD_MS = 45_000;
export type RecorderState = "idle" | "requesting" | "recording";

export function useRecorder(onDone: (blob: Blob, format: VoiceInputFormat) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const levelRef = useRef(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const tickRef = useRef<number | undefined>(undefined);
  const cancelledRef = useRef(false);

  const cleanup = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(tickRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    levelRef.current = 0;
  }, []);

  const stop = useCallback(() => {
    const r = recRef.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    const r = recRef.current;
    if (r && r.state !== "inactive") r.stop();
    else cleanup();
    setState("idle");
  }, [cleanup]);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser cannot record audio. Type your question below instead.");
      return;
    }
    setState("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Microphone access is blocked. Allow it from the lock icon in your address bar, then tap the mic again."
          : name === "NotFoundError"
            ? "No microphone was found. Plug one in or type your question instead."
            : name === "NotReadableError"
              ? "Your microphone is being used by another app. Close it and try again."
              : "Could not start the microphone. Try again or use text.",
      );
      setState("idle");
      return;
    }
    streamRef.current = stream;
    cancelledRef.current = false;
    const mime = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch {
      cleanup();
      setError("Recording is not supported in this browser. Use text instead.");
      setState("idle");
      return;
    }
    recRef.current = rec;
    const chunks: Blob[] = [];
    rec.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    rec.onstop = () => {
      const type = rec.mimeType || mime || "audio/webm";
      const blob = new Blob(chunks, { type });
      cleanup();
      setState("idle");
      recRef.current = null;
      if (cancelledRef.current) return;
      if (blob.size < 1200) {
        setError("I didn't catch anything. Speak a little closer and try again.");
        return;
      }
      onDoneRef.current(blob, mimeToFormat(type));
    };
    rec.start(250);
    setState("recording");
    setElapsed(0);
    const startedAt = performance.now();
    tickRef.current = window.setInterval(() => setElapsed(performance.now() - startedAt), 200);

    // Level metering + silence auto-stop
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      let heard = false;
      let lastLoud = performance.now();
      const loop = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        levelRef.current = Math.min(1, rms * 5);
        const now = performance.now();
        if (rms > 0.035) {
          heard = true;
          lastLoud = now;
        }
        if ((heard && now - lastLoud > 1700 && now - startedAt > 1500) || now - startedAt > MAX_RECORD_MS) {
          stop();
          return;
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      window.setTimeout(stop, MAX_RECORD_MS);
    }
  }, [cleanup, stop]);

  useEffect(() => () => {
    cancelledRef.current = true;
    const r = recRef.current;
    if (r && r.state !== "inactive") r.stop();
    cleanup();
  }, [cleanup]);

  return { state, error, setError, elapsed, levelRef, start, stop, cancel };
}
