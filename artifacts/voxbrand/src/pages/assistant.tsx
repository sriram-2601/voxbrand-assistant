import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/lib/auth-context";
import { Link } from "wouter";
import {
  ArrowUp, Headset, Keyboard, Maximize2, Mic, MicOff, Minimize2, Package, Plus, RotateCcw, Sparkles, Square, Volume2, VolumeX,
} from "lucide-react";
import {
  createConversation, createSupportRequest, getGetAnalyticsQueryKey, getGetCartQueryKey, getGetConversationQueryKey,
  getListConversationsQueryKey, getListOrdersQueryKey, sendMessage, sendVoice, submitFeedback, useGetConversation,
  useListBrands, useListOrders, type ActionResult, type Turn, type VoiceInputFormat,
} from "@workspace/api-client-react";
import { useVox } from "@/lib/store";
import { useRecorder, MAX_RECORD_MS } from "@/lib/use-recorder";
import { blobToBase64, errMessage, errStatus, formatINR, suggestionsFor, timeAgo } from "@/lib/vox";
import { Orb, Waveform, type OrbState } from "@/components/vox/orb";
import { ProductCard } from "@/components/vox/product-card";
import { SimBadge, SkeletonBlock } from "@/components/vox/bits";

type Pending = { kind: "text"; content: string } | { kind: "voice"; blob: Blob; format: VoiceInputFormat };
type Layout = "normal" | "max" | "min";
type Tab = "picks" | "orders" | "support";

export default function AssistantPage() {
  const { user } = useUser();
  const qc = useQueryClient();
  const { brandId, conversationId, setConversationId, openCart } = useVox();
  const brands = useListBrands();
  const brand = brands.data?.find((b) => b.id === brandId);
  const convQ = useGetConversation(conversationId, { query: { enabled: !!conversationId, queryKey: getGetConversationQueryKey(conversationId) } });
  const conv = convQ.data && convQ.data.brandId === brandId ? convQ.data : undefined;

  const [phase, setPhase] = useState<"idle" | "processing" | "thinking" | "speaking" | "error">("idle");
  const busy = phase === "processing" || phase === "thinking";
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<Pending | null>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(false);
  const [layout, setLayout] = useState<Layout>("normal");
  const [tab, setTab] = useState<Tab>("picks");
  const [notice, setNotice] = useState<string | null>(null);
  const [escalation, setEscalation] = useState<{ reply: string; at: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (convQ.isError && errStatus(convQ.error) === 404) setConversationId("");
  }, [convQ.isError, convQ.error, setConversationId]);

  const stopAudio = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    audioRef.current = null;
    setPhase((p) => (p === "speaking" ? "idle" : p));
  }, []);
  useEffect(() => () => stopAudio(), [stopAudio]);
  useEffect(() => { stopAudio(); }, [brandId, stopAudio]);

  const play = useCallback((b64: string, fmt?: string) => {
    stopAudio();
    if (mutedRef.current) { setPhase("idle"); return; }
    const a = new Audio(`data:audio/${(fmt || "wav").replace("audio/", "")};base64,${b64}`);
    audioRef.current = a;
    a.onended = () => { if (audioRef.current === a) { audioRef.current = null; setPhase("idle"); } };
    a.onerror = () => { if (audioRef.current === a) { audioRef.current = null; setPhase("idle"); setNotice("The voice reply could not be played. The transcript is below."); } };
    setPhase("speaking");
    a.play().catch(() => { audioRef.current = null; setPhase("idle"); setNotice("Your browser blocked audio autoplay. Read the reply below or tap the mic to continue."); });
  }, [stopAudio]);

  const ensureConversation = async () => {
    if (conversationId && conv) return conversationId;
    const c = await createConversation({ brandId });
    qc.setQueryData(getGetConversationQueryKey(c.id), c);
    setConversationId(c.id);
    qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    return c.id;
  };

  const handleTurn = (turn: Turn) => {
    qc.setQueryData(getGetConversationQueryKey(turn.conversation.id), turn.conversation);
    qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetAnalyticsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetCartQueryKey({ brandId }) });
    qc.invalidateQueries({ queryKey: getListOrdersQueryKey() });
    if (turn.conversation.products.length) setTab("picks");
    if (turn.action === "view_cart") openCart("cart");
    else if (turn.action === "checkout") openCart("checkout");
    else if (turn.action === "support") { setEscalation({ reply: turn.reply, at: new Date().toISOString() }); setTab("support"); }
    if (turn.audio) play(turn.audio, turn.audioFormat);
    else setPhase("idle");
  };

  const run = async (input: Pending) => {
    if (!brandId || busy) return;
    if (!user) { setError("Sign in to use AI in the legacy demo. It shares the main assistant's daily budget."); return; }
    stopAudio();
    setError(null); setFailed(null); setNotice(null);
    setPhase("processing");
    setPendingText(input.kind === "text" ? input.content : "Voice message");
    try {
      const id = await ensureConversation();
      const encoded = input.kind === "voice" ? await blobToBase64(input.blob) : undefined;
      setPhase("thinking");
      const turn = input.kind === "text"
        ? await sendMessage(id, { content: input.content })
        : await sendVoice(id, { audio: encoded!, format: input.format });
      setPendingText(null);
      handleTurn(turn);
    } catch (e) {
      setPendingText(null);
      setError(errMessage(e, "The assistant could not respond."));
      setFailed(input);
      setPhase("error");
    } finally {
      void qc.invalidateQueries({ queryKey: ["jarvis-budget", user?.id] });
    }
  };
  const runRef = useRef(run);
  runRef.current = run;

  const rec = useRecorder((blob, format) => runRef.current({ kind: "voice", blob, format }));
  const recording = rec.state === "recording";
  const orbState: OrbState = recording ? "listening" : phase === "error" ? "error" : phase;

  const onMic = () => {
    if (recording) { rec.stop(); return; }
    if (!user) { setError("Sign in before recording a paid AI request."); return; }
    if (busy || rec.state === "requesting") return;
    stopAudio();
    void rec.start();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return;
      if (e.code === "Space") { e.preventDefault(); onMicRef.current(); }
      if (e.key === "Escape") { stopAudio(); if (recording) rec.cancel(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const onMicRef = useRef(onMic);
  onMicRef.current = onMic;

  const submitText = () => {
    const c = text.trim();
    if (!c || busy) return;
    setText("");
    void run({ kind: "text", content: c });
  };

  const newChat = () => { stopAudio(); setConversationId(""); setError(null); setEscalation(null); };

  const messages = conv?.messages ?? [];
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, pendingText]);

  const statusLabel = recording ? `Listening  ${Math.floor(rec.elapsed / 1000)}s / ${MAX_RECORD_MS / 1000}s` : rec.state === "requesting" ? "Waiting for microphone permission" : phase === "processing" ? "Processing your message" : phase === "thinking" ? "Thinking it through" : phase === "speaking" ? "Speaking" : phase === "error" ? "Something went wrong" : conv ? "Your turn" : "Ready when you are";
  const suggestions = suggestionsFor(brand?.type);
  const lastReply = [...messages].reverse().find((m) => m.role === "assistant");

  const req = conv?.requirements;
  const reqChips = useMemo(() => {
    if (!req) return [];
    const out: string[] = [];
    if (req.category) out.push(req.category);
    if (req.budget) out.push(`under ${formatINR(req.budget)}`);
    if (req.usage) out.push(req.usage);
    if (req.brandPreference) out.push(req.brandPreference);
    (req.features ?? []).forEach((f) => out.push(f));
    return out;
  }, [req]);

  const stage = (
    <section className={`relative flex flex-col items-center overflow-hidden rounded-[2rem] border bg-card/70 backdrop-blur ${layout === "min" ? "flex-row gap-4 p-3" : "px-5 pb-6 pt-5 md:px-8"}`} data-testid="panel-stage">
      <div className={`flex w-full items-center justify-between ${layout === "min" ? "hidden" : ""}`}>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: brand?.color }} />
          <span className="text-sm font-medium" data-testid="text-active-brand">{brand?.name ?? "Loading brand"}</span>
          <SimBadge label={brand?.demo === false ? "Custom config" : "Demo simulation"} />
        </div>
        <div className="flex gap-1">
          <button onClick={() => setLayout(layout === "max" ? "normal" : "max")} className="press grid h-8 w-8 place-items-center rounded-full hover:bg-muted" title={layout === "max" ? "Restore" : "Maximise"} data-testid="button-maximize">
            {layout === "max" ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button onClick={() => setLayout("min")} className="press grid h-8 w-8 place-items-center rounded-full hover:bg-muted" title="Minimise" data-testid="button-minimize">
            <Minus />
          </button>
        </div>
      </div>

      {layout === "min" ? (
        <>
          <Orb state={orbState} size={56} levelRef={rec.levelRef} />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">{statusLabel}</p>
            <p className="line-clamp-1 text-sm">{lastReply?.content ?? `Ask ${brand?.name ?? "the store"} anything`}</p>
          </div>
          <MicButton small recording={recording} disabled={busy} onClick={onMic} />
          <button onClick={() => setLayout("normal")} className="press grid h-10 w-10 place-items-center rounded-full border" title="Expand" data-testid="button-expand"><Maximize2 className="h-4 w-4" /></button>
        </>
      ) : (
        <>
          <button onClick={onMic} className="mt-6 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-ring/40" aria-label="Talk" data-testid="button-orb">
            <Orb state={orbState} size={layout === "max" ? 300 : 220} levelRef={rec.levelRef} />
          </button>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.2em] text-primary" data-testid="text-status" aria-live="polite">{statusLabel}</p>
          <p className="font-display mt-2 max-w-lg text-center text-2xl font-semibold leading-tight md:text-3xl">
            {phase === "thinking" ? <span className="dot-pulse inline-flex gap-1 text-primary"><span /><span /><span /></span>
              : lastReply ? <span className="line-clamp-3">{lastReply.content}</span>
              : <>Tell me what you need. <span className="font-italic-serif font-normal text-primary">I'll find the right one.</span></>}
          </p>
          <Waveform state={orbState} levelRef={rec.levelRef} className="mt-5 max-w-md" />

          <div className="mt-4 flex items-center gap-3">
            <button onClick={() => { setMuted((m) => !m); if (!muted) stopAudio(); }} className={`press grid h-11 w-11 place-items-center rounded-full border ${muted ? "border-primary text-primary" : ""}`} title={muted ? "Unmute replies" : "Mute replies"} data-testid="button-mute">
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <MicButton recording={recording} disabled={busy || rec.state === "requesting"} onClick={onMic} />
            <button onClick={() => { stopAudio(); if (recording) rec.cancel(); }} disabled={!recording && phase !== "speaking"} className="press grid h-11 w-11 place-items-center rounded-full border disabled:opacity-30" title="Stop" data-testid="button-stop">
              <Square className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 hidden text-xs text-muted-foreground md:block">Press Space to talk. Esc stops. Auto-sends after a short pause.</p>

          {(rec.error || error || notice) && (
            <div className="rise mt-4 w-full max-w-lg rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm" data-testid="text-voice-error">
              <div className="flex items-start gap-2">
                {rec.error ? <MicOff className="mt-0.5 h-4 w-4 shrink-0 text-destructive" /> : null}
                <p className="flex-1 text-destructive">{rec.error ?? error ?? notice}</p>
              </div>
              <div className="mt-2 flex gap-2">
                {failed && <button onClick={() => run(failed)} className="press inline-flex items-center gap-1 rounded-full bg-destructive px-3 py-1 text-xs font-semibold text-destructive-foreground" data-testid="button-retry-turn"><RotateCcw className="h-3 w-3" />Retry</button>}
                <button onClick={() => { rec.setError(null); setError(null); setNotice(null); setPhase((p) => (p === "error" ? "idle" : p)); }} className="rounded-full px-3 py-1 text-xs text-muted-foreground hover:bg-muted" data-testid="button-dismiss-error">Dismiss</button>
              </div>
            </div>
          )}

          <form onSubmit={(e) => { e.preventDefault(); submitText(); }} className="mt-5 flex w-full max-w-lg items-center gap-2 rounded-full border bg-background/80 p-1.5 pl-4 focus-within:ring-2 focus-within:ring-ring/40">
            <Keyboard className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder="Or type it, Hinglish welcome" className="min-w-0 flex-1 bg-transparent text-sm outline-none" data-testid="input-message" />
            <button disabled={!text.trim() || busy} className="press grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-30" data-testid="button-send"><ArrowUp className="h-4 w-4" /></button>
          </form>

          {messages.length === 0 && (
            <div className="mt-5 flex max-w-xl flex-wrap justify-center gap-2">
              {suggestions.map((s, i) => (
                <button key={s} onClick={() => run({ kind: "text", content: s })} disabled={busy} className="press rise rounded-full border bg-background/60 px-3.5 py-1.5 text-xs hover:border-primary hover:text-primary" style={{ animationDelay: `${200 + i * 70}ms` }} data-testid={`button-suggestion-${i}`}>
                  {s}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );

  const transcript = (
    <section className="flex min-h-0 flex-col rounded-[2rem] border bg-card/70 backdrop-blur" data-testid="panel-transcript">
      <div className="flex items-center justify-between border-b px-5 py-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Transcript</h2>
          <p className="text-xs text-muted-foreground">{conv ? `${conv.title} / started ${timeAgo(conv.createdAt)}` : "A new conversation starts with your first message"}</p>
        </div>
        <button onClick={newChat} className="press inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs" data-testid="button-new-chat"><Plus className="h-3.5 w-3.5" />New</button>
      </div>
      <div ref={scrollRef} className="scrollbar-thin max-h-[52vh] min-h-[200px] flex-1 space-y-3 overflow-y-auto p-5 lg:max-h-none">
        {convQ.isLoading && conversationId ? (
          <><SkeletonBlock className="h-12 w-2/3" /><SkeletonBlock className="ml-auto h-12 w-1/2" /></>
        ) : messages.length === 0 && !pendingText ? (
          <div className="grid h-full place-items-center py-10 text-center text-sm text-muted-foreground">
            <div>
              <Sparkles className="mx-auto h-5 w-5 text-primary" />
              <p className="mt-2 max-w-[15rem]">Everything you and the assistant say appears here, voice or text.</p>
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`rise flex ${m.role === "user" ? "justify-end" : ""}`} data-testid={`row-message-${m.id}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === "user" ? "rounded-br-md bg-foreground text-background" : "rounded-bl-md bg-muted"}`}>
                <p className="whitespace-pre-wrap">{m.content}</p>
                <p className={`mt-1 flex items-center gap-1 font-mono text-[10px] ${m.role === "user" ? "text-background/60" : "text-muted-foreground"}`}>
                  {m.mode === "voice" ? <Mic className="h-3 w-3" /> : <Keyboard className="h-3 w-3" />}
                  {new Date(m.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          ))
        )}
        {pendingText && (
          <>
            <div className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-foreground/70 px-4 py-2.5 text-sm text-background">{pendingText}</div></div>
            <div className="flex"><div className="dot-pulse inline-flex gap-1 rounded-2xl rounded-bl-md bg-muted px-4 py-3.5 text-muted-foreground"><span /><span /><span /></div></div>
          </>
        )}
      </div>
      {conv && messages.length > 1 && <Feedback id={conv.id} value={conv.feedback ?? null} />}
    </section>
  );

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 md:px-8">
      <p className="mb-4 rounded-xl border bg-card px-4 py-3 text-sm" data-testid="text-demo-budget">Legacy AI uses your account's daily budget: $0.10 per text turn and $2.00 per recorded voice turn (including transcription, reasoning and speech). <Link href="/" className="font-semibold text-primary underline">View remaining limits</Link>. {!user && <Link href="/sign-in" className="font-semibold text-primary underline">Sign in to use AI</Link>}</p>
      {layout === "max" ? (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">{stage}{transcript}</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {stage}
            {reqChips.length > 0 && (
              <div className="rise flex flex-wrap items-center gap-2 px-1" data-testid="list-requirements">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Understood</span>
                {reqChips.map((c) => <span key={c} className="rounded-full bg-accent px-3 py-1 text-xs">{c}</span>)}
              </div>
            )}
            <SidePanel tab={tab} setTab={setTab} products={conv?.products ?? []} brandId={brandId} escalation={escalation} />
          </div>
          {transcript}
        </div>
      )}
    </div>
  );
}

function Minus() {
  return <span className="block h-[2px] w-3.5 rounded bg-current" />;
}

function MicButton({ recording, disabled, onClick, small }: { recording: boolean; disabled: boolean; onClick: () => void; small?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className={`press relative grid place-items-center rounded-full text-primary-foreground transition-colors disabled:opacity-40 ${small ? "h-10 w-10" : "h-16 w-16"} ${recording ? "bg-foreground text-background" : "bg-primary"}`} title={recording ? "Stop and send" : "Talk"} data-testid="button-mic">
      {recording && <span className="absolute inset-0 animate-ping rounded-full bg-primary/40" />}
      {recording ? <Square className={small ? "h-3.5 w-3.5" : "h-5 w-5"} fill="currentColor" /> : <Mic className={small ? "h-4 w-4" : "h-6 w-6"} />}
    </button>
  );
}

function Feedback({ id, value }: { id: string; value: number | null }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState(0);
  const rate = async (rating: number) => {
    setBusy(true); setErr(null);
    try {
      await submitFeedback(id, { rating });
      qc.setQueryData(getGetConversationQueryKey(id), (old: unknown) => (old && typeof old === "object" ? { ...old, feedback: rating } : old));
      qc.invalidateQueries({ queryKey: getGetAnalyticsQueryKey() });
      qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    } catch (e) { setErr(errMessage(e)); } finally { setBusy(false); }
  };
  const shown = hover || value || 0;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3 text-xs" data-testid="panel-feedback">
      <span className="text-muted-foreground">{value ? "Thanks. Your rating:" : "How helpful was this?"}</span>
      <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} disabled={busy} onMouseEnter={() => setHover(n)} onClick={() => rate(n)} className={`press grid h-7 w-7 place-items-center rounded-full border font-mono transition-colors ${n <= shown ? "border-primary bg-primary text-primary-foreground" : ""}`} data-testid={`button-rate-${n}`}>{n}</button>
        ))}
      </div>
      {err && <span className="text-destructive">{err}</span>}
    </div>
  );
}

function SidePanel({ tab, setTab, products, brandId, escalation }: { tab: Tab; setTab: (t: Tab) => void; products: import("@workspace/api-client-react").Product[]; brandId: string; escalation: { reply: string; at: string } | null }) {
  const tabs: { id: Tab; label: string; icon: typeof Sparkles }[] = [
    { id: "picks", label: `Picks${products.length ? ` (${products.length})` : ""}`, icon: Sparkles },
    { id: "orders", label: "Orders", icon: Package },
    { id: "support", label: "Support", icon: Headset },
  ];
  return (
    <section className="rounded-[2rem] border bg-card/70 p-4 backdrop-blur md:p-5">
      <div className="flex gap-1 rounded-full bg-muted p-1">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`press flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium transition-colors ${tab === t.id ? "bg-background shadow-sm" : "text-muted-foreground"}`} data-testid={`tab-${t.id}`}>
            <t.icon className="h-3.5 w-3.5" />{t.label}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {tab === "picks" && (products.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Recommendations appear here once the assistant understands your needs.
            <div className="mt-2"><Link href="/discover" className="text-primary underline-offset-4 hover:underline" data-testid="link-browse">Or browse the sample catalogue</Link></div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {products.map((p, i) => <ProductCard key={p.id} product={p} compact index={i} />)}
          </div>
        ))}
        {tab === "orders" && <OrdersList brandId={brandId} />}
        {tab === "support" && <SupportForm brandId={brandId} escalation={escalation} />}
      </div>
    </section>
  );
}

function OrdersList({ brandId }: { brandId: string }) {
  const q = useListOrders();
  if (q.isLoading) return <div className="space-y-2"><SkeletonBlock className="h-16" /><SkeletonBlock className="h-16" /></div>;
  if (q.isError) return <p className="text-sm text-destructive">{errMessage(q.error)} <button className="underline" onClick={() => q.refetch()} data-testid="button-orders-retry">Retry</button></p>;
  const list = (q.data ?? []).filter((o) => !brandId || o.brandId === brandId);
  if (!list.length) return <p className="py-8 text-center text-sm text-muted-foreground">No demo orders for this brand yet. Confirmed checkouts show up here with their tracking status.</p>;
  return (
    <ul className="space-y-2">
      {list.map((o) => (
        <li key={o.id} className="rounded-2xl border p-3 text-sm" data-testid={`row-order-${o.id}`}>
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs">#{o.id.slice(0, 10)}</span>
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary">{o.status}</span>
          </div>
          <p className="mt-1 line-clamp-1">{o.items.map((i) => `${i.quantity} x ${i.product.name}`).join(", ")}</p>
          <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{o.delivery}</span><span className="font-display text-sm font-semibold text-foreground">{formatINR(o.total)}</span></div>
          <p className="mt-1 font-mono text-[10px] text-muted-foreground">{timeAgo(o.createdAt)}{o.demo ? " / demo order" : ""}</p>
        </li>
      ))}
    </ul>
  );
}

function SupportForm({ brandId, escalation }: { brandId: string; escalation: { reply: string; at: string } | null }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ActionResult | null>(null);
  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await createSupportRequest({ brandId, message: msg.trim() });
      setReceipt(r); setMsg("");
      qc.invalidateQueries({ queryKey: getGetAnalyticsQueryKey() });
    } catch (e) { setErr(errMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3">
      {escalation && (
        <div className="rise rounded-2xl border-l-4 border-primary bg-primary/5 p-3 text-sm" data-testid="panel-escalation">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">Escalation noted / {timeAgo(escalation.at)}</p>
          <p className="mt-1">{escalation.reply}</p>
        </div>
      )}
      {receipt && (
        <div className="rise rounded-2xl border bg-accent/50 p-3 text-sm" data-testid="panel-support-receipt">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em]">Ticket {receipt.id.slice(0, 12)} (simulated)</p>
          <p className="mt-1">{receipt.message}</p>
        </div>
      )}
      <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} maxLength={2000} placeholder="Describe the issue. A human agent is simulated in this demo." className="w-full rounded-xl border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-ring" data-testid="input-support" />
      {err && <p className="text-sm text-destructive">{err}</p>}
      <button disabled={msg.trim().length < 5 || busy} onClick={send} className="press w-full rounded-full bg-foreground py-2.5 text-sm font-semibold text-background disabled:opacity-40" data-testid="button-support-send">{busy ? "Sending" : "Escalate to a person"}</button>
    </div>
  );
}
