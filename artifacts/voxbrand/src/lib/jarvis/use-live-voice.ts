import { useCallback, useEffect, useRef, useState } from "react";
import { createLiveVoiceToken } from "@workspace/api-client-react";
import { errMessage } from "@/lib/vox";

type State = "idle" | "connecting" | "listening" | "speaking" | "error";
interface Options {
  onBudgetChange: () => void;
  onTranscript: (role: "user" | "assistant", text: string, id: string) => void;
  onTool: (name: string, args: Record<string, unknown>) => Promise<string>;
  onCancel: () => void;
}
interface LiveMessage {
  setupComplete?: object;
  error?: { message?: string };
  serverContent?: {
    interrupted?: boolean; turnComplete?: boolean;
    inputTranscription?: { text?: string }; outputTranscription?: { text?: string };
    modelTurn?: { parts?: { inlineData?: { data: string; mimeType?: string } }[] };
  };
  toolCall?: { functionCalls?: { id: string; name: string; args?: Record<string, unknown> }[] };
  toolCallCancellation?: { ids?: string[] };
  goAway?: { timeLeft?: string };
}

export function useLiveVoice(options: Options) {
  const opts = useRef(options); opts.current = options;
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const socket = useRef<WebSocket | null>(null);
  const capture = useRef<AudioContext | null>(null);
  const playback = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const sources = useRef(new Set<AudioBufferSourceNode>());
  const nextTime = useRef(0);
  const active = useRef(false);
  const ready = useRef(false);
  const epoch = useRef(0);
  const tokenData = useRef<{ token: string; model: string; expiresAt: string } | null>(null);
  const setupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelled = useRef(new Set<string>());
  const executing = useRef(new Set<string>());
  const turns = useRef({ user: crypto.randomUUID(), assistant: crypto.randomUUID() });

  const stopAudio = useCallback(() => {
    for (const source of sources.current) { try { source.stop(); } catch { /* Already ended. */ } }
    sources.current.clear(); nextTime.current = 0;
  }, []);
  const release = useCallback(() => {
    active.current = false; ready.current = false; epoch.current++;
    if (setupTimer.current) clearTimeout(setupTimer.current);
    socket.current?.close(); socket.current = null;
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    void capture.current?.close(); capture.current = null;
    stopAudio(); void playback.current?.close(); playback.current = null;
    tokenData.current = null;
    for (const id of executing.current) cancelled.current.add(id);
    opts.current.onCancel();
    opts.current.onBudgetChange();
  }, [stopAudio]);
  const stop = useCallback(() => { release(); setState("idle"); setMuted(false); mutedRef.current = false; }, [release]);
  const fail = useCallback((message: string) => { release(); setError(message); setState("error"); }, [release]);
  const send = useCallback((message: object) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message));
  }, []);
  const connect = useRef<(id: number) => Promise<void>>(async () => {});
  connect.current = async (id) => {
    try {
      setState("connecting"); ready.current = false;
      if (!tokenData.current) {
        try {
          tokenData.current = await createLiveVoiceToken({ headers: { "Content-Type": "application/json" } });
        } finally { opts.current.onBudgetChange(); }
      }
      if (!active.current || epoch.current !== id) return;
      const session = tokenData.current;
      const endpoint = new URL("/api/jarvis/live", window.location.href);
      endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(endpoint);
      socket.current = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ ticket: session.token }));
        setupTimer.current = setTimeout(() => { if (!ready.current) fail("Google did not initialize live voice. Check model access and reconnect."); }, 20000);
      };
      ws.onmessage = (event) => {
        void (async () => {
          if (!active.current || socket.current !== ws) return;
          const raw = typeof event.data === "string" ? event.data : await (event.data as Blob).text();
          const msg = JSON.parse(raw) as LiveMessage;
          if (msg.error) { fail(msg.error.message || "Voice session ended."); return; }
          if (msg.setupComplete) {
            if (setupTimer.current) clearTimeout(setupTimer.current);
            ready.current = true; setError(null); setState("listening");
          }
          if (msg.goAway) { ws.close(); return; }
          const content = msg.serverContent;
          if (content?.interrupted) { stopAudio(); setState("listening"); }
          if (content?.inputTranscription?.text) opts.current.onTranscript("user", content.inputTranscription.text, turns.current.user);
          if (content?.outputTranscription?.text) opts.current.onTranscript("assistant", content.outputTranscription.text, turns.current.assistant);
          for (const part of content?.modelTurn?.parts || []) {
            if (!part.inlineData?.mimeType?.startsWith("audio/pcm")) continue;
            const ctx = playback.current;
            if (!ctx || ctx.state === "closed") continue;
            const binary = atob(part.inlineData.data);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
            const view = new DataView(bytes.buffer);
            const audio = ctx.createBuffer(1, Math.floor(bytes.length / 2), 24000);
            const samples = audio.getChannelData(0);
            for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
            const source = ctx.createBufferSource(); source.buffer = audio; source.connect(ctx.destination);
            const when = Math.max(ctx.currentTime + 0.02, nextTime.current);
            nextTime.current = when + audio.duration;
            sources.current.add(source);
            source.onended = () => { sources.current.delete(source); if (active.current && sources.current.size === 0 && ready.current) setState("listening"); };
            source.start(when); setState("speaking");
          }
          if (content?.turnComplete) {
            turns.current = { user: crypto.randomUUID(), assistant: crypto.randomUUID() };
            if (!sources.current.size && ready.current) setState("listening");
          }
          for (const callId of msg.toolCallCancellation?.ids || []) {
            cancelled.current.add(callId);
            if (executing.current.has(callId)) opts.current.onCancel();
          }
          for (const call of msg.toolCall?.functionCalls || []) {
            if (executing.current.has(call.id) || cancelled.current.has(call.id)) continue;
            executing.current.add(call.id);
            // Do not block the message receiver while a browser action awaits approval.
            void opts.current.onTool(call.name, call.args || {}).then((result) => {
              if (!cancelled.current.has(call.id) && active.current && socket.current === ws) {
                ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: call.id, name: call.name, response: { result } }] } }));
              }
            }).catch(() => {
              if (active.current && socket.current === ws && !cancelled.current.has(call.id)) ws.send(JSON.stringify({ toolResponse: { functionResponses: [{ id: call.id, name: call.name, response: { error: "Task failed. No success is confirmed." } }] } }));
            }).finally(() => executing.current.delete(call.id));
          }
        })().catch(() => fail("Live voice data could not be processed. The session has stopped."));
      };
      ws.onerror = () => { setError("Live connection interrupted. Reconnecting if possible."); };
      ws.onclose = () => {
        if (!active.current || socket.current !== ws || epoch.current !== id) return;
        ready.current = false;
        if (setupTimer.current) clearTimeout(setupTimer.current);
        stopAudio();
        if (executing.current.size) {
          for (const callId of executing.current) cancelled.current.add(callId);
          opts.current.onCancel();
        }
        fail("Live connection closed. Start a new session to continue; each new session reserves budget.");
      };
    } catch (e) { if (active.current && epoch.current === id) fail(errMessage(e, "Could not start Gemini Live.")); }
  };
  const start = useCallback(async () => {
    if (active.current) return;
    setError(null); setState("connecting"); active.current = true;
    mutedRef.current = false; setMuted(false);
    const id = ++epoch.current;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (!active.current || epoch.current !== id) { media.getTracks().forEach((t) => t.stop()); return; }
      stream.current = media;
      const ctx = new AudioContext({ sampleRate: 16000 }); capture.current = ctx;
      const output = new AudioContext(); playback.current = output;
      await Promise.all([ctx.resume(), output.resume()]);
      await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}jarvis-capture.js`);
      if (!active.current || epoch.current !== id) return;
      const source = ctx.createMediaStreamSource(media), processor = new AudioWorkletNode(ctx, "vox-capture");
      const silent = ctx.createGain(); silent.gain.value = 0;
      processor.connect(silent); silent.connect(ctx.destination); source.connect(processor);
      processor.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (!active.current || !ready.current || mutedRef.current || socket.current?.readyState !== WebSocket.OPEN) return;
        const input = event.data;
        // Resample if the browser could not honor the requested 16kHz capture context.
        const ratio = ctx.sampleRate / 16000, length = Math.floor(input.length / ratio);
        const bytes = new Uint8Array(length * 2), view = new DataView(bytes.buffer);
        for (let i = 0; i < length; i++) {
          const sample = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)] ?? 0));
          view.setInt16(i * 2, sample < 0 ? sample * 32768 : sample * 32767, true);
        }
        let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte);
        send({ realtimeInput: { audio: { data: btoa(binary), mimeType: "audio/pcm;rate=16000" } } });
      };
      await connect.current(id);
    } catch (e) { if (active.current && epoch.current === id) fail(errMessage(e, "Microphone permission or audio support is unavailable.")); }
  }, [fail, send]);
  const toggleMute = useCallback(() => {
    mutedRef.current = !mutedRef.current; setMuted(mutedRef.current);
    stream.current?.getAudioTracks().forEach((t) => { t.enabled = !mutedRef.current; });
    if (mutedRef.current) send({ realtimeInput: { audioStreamEnd: true } });
  }, [send]);
  const sendText = useCallback((text: string) => {
    if (!ready.current) { setError("Wait for live voice to connect before sending text."); return; }
    opts.current.onTranscript("user", text, crypto.randomUUID());
    send({ clientContent: { turns: [{ role: "user", parts: [{ text }] }], turnComplete: true } });
  }, [send]);
  useEffect(() => () => release(), [release]);
  return { state, error, muted, start, stop, toggleMute, sendText };
}
