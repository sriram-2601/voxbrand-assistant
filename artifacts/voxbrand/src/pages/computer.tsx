import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Show } from "@/lib/auth-context";
import { ArrowUpRight, Check, Copy, Download, Globe, Hand, Laptop, Lock, Mic, MicOff, PhoneOff, RefreshCw, Search, ShieldCheck, Square, Trash2, TriangleAlert } from "lucide-react";
import { useComputerAssistant } from "@/lib/jarvis/use-computer-assistant";
import { Orb, type OrbState } from "@/components/vox/orb";

type Mode = "task" | "research";

const EXAMPLES: Record<Mode, string[]> = {
  task: ["Open my permitted shop site and find the return policy", "Scroll this article and summarise the key points"],
  research: ["Find flight options from Hyderabad to Delhi next Friday", "Compare current laptop options under ₹60,000 in India"],
};

function Pill({ ok, label, testId }: { ok: boolean | null; label: string; testId: string }) {
  return (
    <span data-testid={testId} className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em]">
      <span className={`h-2 w-2 rounded-full ${ok === null ? "animate-pulse bg-muted-foreground" : ok ? "bg-chart-4" : "bg-destructive"}`} />
      {label}
    </span>
  );
}

export default function ComputerPage() {
  const a = useComputerAssistant();
  const [mode, setMode] = useState<Mode>("task");
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const origin = window.location.origin;
  const voiceOn = a.voice.state === "listening" || a.voice.state === "speaking" || a.voice.state === "connecting";
  const voiceReady = !!a.status?.voiceConfigured;
  const canUse = (operation: "plan" | "research" | "live") => {
    if (!a.budget) return true;
    const quota = a.budget?.operations.find(q => q.operation === operation);
    return !quota || (!a.budgetError && quota.remaining > 0 && a.budget.remainingUsd >= quota.reservationUsd);
  };

  useEffect(() => {
    if (a.messages.length || a.steps.length) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [a.messages.length, a.steps.length]);

  const orbState: OrbState = a.voice.state === "error" || a.error ? "error"
    : a.voice.state === "speaking" ? "speaking"
    : a.voice.state === "listening" ? "listening"
    : a.busy || a.voice.state === "connecting" ? "thinking" : "idle";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    if (voiceOn) { a.voice.sendText(t); return; }
    void (mode === "task" ? a.runTask(t) : a.research(t));
  };

  const copyOrigin = async () => {
    try { await navigator.clipboard.writeText(origin); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); }
  };

  return (
    <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-6 md:px-8 lg:grid-cols-[1fr_380px]">
      <section className="flex min-w-0 flex-col gap-5">
        <header className="rise flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Personal computer assistant</p>
            <h1 className="mt-2 font-display text-4xl font-extrabold leading-[0.95] md:text-5xl">
              Say it. <span className="font-italic-serif font-normal text-primary">Watch your browser</span> do it.
            </h1>
            <p className="mt-3 max-w-xl text-sm text-muted-foreground">Reads, opens and scrolls on sites you permit. Every click, keystroke and selection waits for your approval in the extension.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Pill testId="status-bridge" ok={a.bridge.connected} label={a.bridge.connected ? `Extension ${a.bridge.version ?? "connected"}` : "Extension not connected"} />
            <Pill testId="status-voice" ok={a.statusLoading ? null : voiceReady} label={a.statusLoading ? "Checking voice" : voiceReady ? "Voice ready" : "Voice unavailable"} />
            <Pill testId="status-planner" ok={a.statusLoading ? null : !!a.status?.plannerConfigured} label={a.statusLoading ? "Checking planner" : a.status?.plannerConfigured ? "Planner ready" : "Planner unavailable"} />
          </div>
        </header>

        <div className="rise relative overflow-hidden rounded-[1.75rem] border bg-card">
          <div className="grid gap-6 p-5 md:grid-cols-[auto_1fr] md:items-center md:p-7">
            <div className="grid place-items-center"><Orb state={orbState} size={150} /></div>
            <div className="space-y-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground" data-testid="text-voice-state">
                Live voice: {a.voice.state}{a.voice.muted ? " (muted)" : ""}{a.status?.liveModel ? ` / ${a.status.liveModel}` : ""}
              </p>
              {!a.statusLoading && !voiceReady && (
                <p className="text-sm text-muted-foreground" data-testid="text-voice-unavailable">Live voice is unavailable until GEMINI_API_KEY is configured on the server. {a.status?.message}</p>
              )}
              {a.voice.error && <p className="text-sm text-destructive" data-testid="text-voice-error">{a.voice.error}</p>}
              <div className="flex flex-wrap gap-2">
                {!voiceOn ? (
                  <button disabled={!voiceReady || !canUse("live")} onClick={() => void a.voice.start()} className="press inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-voice-start">
                    <Mic className="h-4 w-4" /> Start live voice
                  </button>
                ) : (
                  <>
                    <button onClick={a.voice.stop} className="press inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background" data-testid="button-voice-stop"><PhoneOff className="h-4 w-4" /> End session</button>
                    <button onClick={a.voice.toggleMute} className="press inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm" data-testid="button-voice-mute">
                      {a.voice.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{a.voice.muted ? "Unmute" : "Mute"}
                    </button>
                  </>
                )}
                <Show when="signed-out">
                  <Link href="/sign-in" className="press inline-flex items-center gap-1 rounded-full border px-4 py-2.5 text-sm" data-testid="link-sign-in-voice">Sign in for planning, research and voice <ArrowUpRight className="h-3.5 w-3.5" /></Link>
                </Show>
              </div>
              <p className="text-xs text-muted-foreground">Speak naturally; it detects pauses and supports interruption. Audio is relayed securely through our server to Google. Sessions stop after 60 seconds or 8 responses, whichever comes first; text and audio input are also capped.</p>
            </div>
          </div>
        </div>

        {a.waiting && (
          <div className="rise flex gap-3 rounded-2xl border border-[hsl(var(--marigold))] bg-[hsl(var(--marigold)/0.12)] p-4" data-testid="status-waiting">
            <Hand className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold">Waiting for you: {a.waiting}</p>
              <p className="mt-1 text-muted-foreground">Open the VoxBrand Companion extension popup and approve the exact element and value. If the site isn't granted yet, add its host permission in the popup first.</p>
            </div>
          </div>
        )}
        {a.error && (
          <div className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm" data-testid="text-error">
            <TriangleAlert className="h-5 w-5 shrink-0 text-destructive" /><span>{a.error}</span>
          </div>
        )}

        <div className="flex min-h-[320px] flex-col rounded-[1.75rem] border bg-card/70">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Transcript (this tab only, not saved)</span>
            <div className="flex gap-1.5">
              {a.busy && <button onClick={a.stop} className="press inline-flex items-center gap-1.5 rounded-full bg-destructive px-3 py-1 text-xs font-semibold text-destructive-foreground" data-testid="button-stop"><Square className="h-3 w-3" /> Cancel task</button>}
              <button onClick={a.clear} disabled={!a.messages.length && !a.steps.length} className="press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs disabled:opacity-40" data-testid="button-clear"><Trash2 className="h-3 w-3" /> Clear</button>
            </div>
          </div>
          <div className="scrollbar-thin max-h-[52vh] flex-1 space-y-3 overflow-y-auto p-5">
            {!a.messages.length && !a.steps.length ? (
              <div className="grid h-full place-items-center py-10 text-center">
                <div>
                  <p className="font-display text-2xl font-bold">Nothing yet.</p>
                  <p className="mt-1 text-sm text-muted-foreground">Try one of these, or speak.</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {EXAMPLES[mode].map((x, i) => (
                      <button key={x} onClick={() => setText(x)} className="press rounded-full border bg-background px-3 py-1.5 text-xs hover:border-primary/60" data-testid={`button-example-${i}`}>{x}</button>
                    ))}
                  </div>
                </div>
              </div>
            ) : a.messages.map((m) => (
              <div key={m.id} className={`rise flex ${m.role === "user" ? "justify-end" : "justify-start"}`} data-testid={`msg-${m.id}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-foreground text-background" : m.role === "system" ? "border border-dashed font-mono text-xs text-muted-foreground" : "bg-muted"}`}>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                  {!!m.sources?.length && (
                    <ul className="mt-2 space-y-1 border-t pt-2">
                      {m.sources.map((s, i) => (
                        <li key={s.url + i}><a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline" data-testid={`link-source-${m.id}-${i}`}>{s.title}<ArrowUpRight className="h-3 w-3" /></a></li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
            {a.busy && <div className="dot-pulse flex gap-1 text-muted-foreground"><span /><span /><span /></div>}
            <div ref={endRef} />
          </div>

          <form onSubmit={submit} className="border-t p-3">
            {!voiceOn && (
              <div className="mb-2 inline-flex rounded-full border bg-background p-1" role="tablist">
                {(["task", "research"] as Mode[]).map((m) => (
                  <button type="button" key={m} onClick={() => setMode(m)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${mode === m ? "bg-foreground text-background" : "text-muted-foreground"}`} data-testid={`button-mode-${m}`}>
                    {m === "task" ? <Laptop className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}{m === "task" ? "Computer task" : "Live web research"}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={voiceOn ? "Type into the live voice session" : mode === "task" ? "Tell it what to do in your browser" : "Ask a question to research on the live web"} className="h-11 min-w-0 flex-1 rounded-full border bg-background px-4 text-sm outline-none focus:border-primary" data-testid="input-command" />
              <button type="submit" disabled={!text.trim() || (a.busy && !voiceOn) || (!voiceOn && !canUse(mode === "task" ? "plan" : "research"))} className="press rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-submit">{voiceOn ? "Send" : mode === "task" ? "Run" : "Research"}</button>
            </div>
          </form>
        </div>

        {!!a.steps.length && (
          <ol className="space-y-2" data-testid="list-steps">
            {a.steps.map((s, i) => (
              <li key={s.id} className="rise flex gap-3 rounded-xl border bg-card px-4 py-3 text-sm" data-testid={`step-${s.id}`}>
                <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[10px] ${s.state === "done" ? "bg-chart-4 text-background" : s.state === "blocked" ? "bg-destructive text-destructive-foreground" : "animate-pulse bg-[hsl(var(--marigold))]"}`}>{s.state === "done" ? <Check className="h-3 w-3" /> : i + 1}</span>
                <div className="min-w-0"><p className="font-medium">{s.label}</p>{s.result && <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">{s.result}</p>}</div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <aside className="space-y-5">
        <div className="rounded-[1.5rem] border bg-card p-5" data-testid="panel-budget">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Your daily AI budget</h2>
            {a.signedIn && <button onClick={a.refreshBudget} title="Refresh budget" className="press rounded-full border p-2"><RefreshCw className="h-3.5 w-3.5" /></button>}
          </div>
          {!a.signedIn ? <p className="mt-3 text-sm text-muted-foreground">Sign in to see your account limits and remaining budget.</p>
            : a.budgetLoading ? <p className="mt-3 text-sm">Loading your limits…</p>
            : a.budgetError ? <p className="mt-3 text-sm text-destructive">Budget unavailable. AI requests remain blocked until limits can be checked. Try refreshing.</p>
            : a.budget && <>
              <p className="mt-3 text-sm" data-testid="text-budget-remaining"><strong>${a.budget.remainingUsd.toFixed(2)}</strong> remaining of ${a.budget.limitUsd.toFixed(2)} daily reserved-cost budget.</p>
              <div className="mt-4 rounded-xl border bg-background p-3" data-testid="panel-usage-comparison">
                <p className="text-xs font-semibold uppercase tracking-wide">Reservation vs provider estimate</p>
                <p className="mt-2 text-sm" data-testid="text-usage-total">
                  <strong>${a.budget.estimatedUsd.toFixed(6)}</strong> estimated from provider-reported usage
                  <span className="text-muted-foreground"> · ${a.budget.reservedUsd.toFixed(2)} reserved</span>
                </p>
                <ul className="mt-3 space-y-2 text-xs">
                  {a.budget.operations.map(q => (
                    <li key={q.operation} className="grid grid-cols-[1fr_auto] gap-x-3" data-testid={`usage-${q.operation}`}>
                      <span>{q.operation === "plan" ? "Planning" : q.operation === "research" ? "Live research" : "Voice sessions"} · {q.used}/{q.limit} used</span>
                      <span className="text-right">${q.estimatedUsd.toFixed(6)} est. / ${q.reservedUsd.toFixed(2)} held</span>
                      {(q.pendingCount > 0 || q.uncertainCount > 0) && (
                        <span className="col-span-2 text-muted-foreground">
                          {q.pendingCount > 0 ? `${q.pendingCount} still pending` : ""}
                          {q.pendingCount > 0 && q.uncertainCount > 0 ? " · " : ""}
                          {q.uncertainCount > 0 ? `${q.uncertainCount} usage ${q.uncertainCount === 1 ? "record" : "records"} uncertain` : ""}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {(a.budget.pricingChanged || a.budget.mismatchCount > 0) && (
                  <p className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive" role="status" data-testid="warning-usage-mismatch">
                    {a.budget.pricingChanged && "The model or price card changed since some usage was estimated. "}
                    {a.budget.mismatchCount > 0 && `${a.budget.mismatchCount} reservation comparison${a.budget.mismatchCount === 1 ? "" : "s"} need review. `}
                    Check the provider rate cards before changing reservations.
                  </p>
                )}
                {(a.budget.pendingCount > 0 || a.budget.uncertainCount > 0) && (
                  <p className="mt-2 text-xs text-muted-foreground" data-testid="text-usage-uncertainty">
                    {a.budget.pendingCount} pending · {a.budget.uncertainCount} uncertain. These reservations remain held; missing usage is never treated as zero or refunded.
                  </p>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  Estimates use server-reported token counts and the {a.budget.pricingVersion} price snapshot, not invoices. OpenAI uses published list rates; Replit-managed charges may differ. Google Live is billed directly by Google.
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  The legacy commerce demo shares these request limits, but its separate AI pipeline is not included in this estimator and may appear as uncertain.
                </p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {a.budget.pricingSources.map((url, i) => (
                    <a key={url} href={url} target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline" data-testid={`link-pricing-${i}`}>
                      {i === 0 ? "OpenAI pricing" : "Google pricing"} <ArrowUpRight className="inline h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
              <ul className="mt-3 space-y-2 text-sm">
                {a.budget.operations.map(q => <li key={q.operation} className="flex justify-between gap-2" data-testid={`budget-${q.operation}`}>
                  <span>{q.operation === "plan" ? "Planning / demo text" : q.operation === "research" ? "Research requests" : "Live / demo voice"}</span>
                  <span>{q.remaining}/{q.limit} left · ${q.reservationUsd.toFixed(2)} each</span>
                </li>)}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">Resets {new Date(a.budget.resetsAt).toLocaleString()} (midnight UTC). Shared across your devices and tabs.</p>
              {a.budget.operations.some(q => !canUse(q.operation)) && <p className="mt-3 text-sm text-destructive" role="status">Some actions have reached a request or cost limit. Wait for the daily reset.</p>}
              <p className="mt-3 text-xs text-muted-foreground">Reservations are committed before provider work and never refunded automatically. Every planning step and new voice connection counts. Research and planning used during Live voice count separately. The estimate is separate from the hard request/session limits; there are no automatic paid top-ups.</p>
            </>}
        </div>
        <div className="rounded-[1.5rem] border bg-card p-5" data-testid="panel-setup">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Set up the companion</h2>
            <button onClick={() => void a.refreshBridge()} className="press grid h-8 w-8 place-items-center rounded-full border" title="Refresh connection" data-testid="button-refresh-bridge"><RefreshCw className="h-3.5 w-3.5" /></button>
          </div>
          <ol className="mt-4 space-y-3 text-sm">
            <li><span className="font-mono text-xs text-primary">01</span> <a href={`${import.meta.env.BASE_URL}downloads/voxbrand-companion.zip`} download className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline" data-testid="link-download-extension"><Download className="h-3.5 w-3.5" /> Download the extension</a> and unzip it.</li>
            <li><span className="font-mono text-xs text-primary">02</span> In Chrome or Edge open <code className="rounded bg-muted px-1">chrome://extensions</code>, enable Developer mode, click Load unpacked and pick the folder.</li>
            <li><span className="font-mono text-xs text-primary">03</span> In the extension popup, pair this exact origin:
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border bg-background p-1.5 pl-3">
                <code className="min-w-0 flex-1 truncate text-xs" data-testid="text-origin">{origin}</code>
                <button onClick={() => void copyOrigin()} className="press inline-flex items-center gap-1 rounded-md bg-foreground px-2 py-1 text-xs text-background" data-testid="button-copy-origin">{copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}{copied ? "Copied" : "Copy"}</button>
              </div>
            </li>
            <li><span className="font-mono text-xs text-primary">04</span> Grant each site you want it to use, from the popup.</li>
            <li><span className="font-mono text-xs text-primary">05</span> Click Enable for 15 minutes in the popup. Reload this tab, then refresh the connection.</li>
            <li><span className="font-mono text-xs text-primary">06</span> Ask to open a permitted site to create a task tab, or open the site yourself and choose Use current tab for tasks.</li>
          </ol>
          <div className="mt-4 rounded-xl bg-muted p-3 text-xs" data-testid="text-bridge-detail">
            {a.bridge.connected ? (
              <>
                <p>Paired origin: <span className="font-mono">{a.bridge.pairedOrigin ?? "unknown"}</span></p>
                <p className="mt-1">Permitted sites: {a.bridge.siteOrigins?.length ? a.bridge.siteOrigins.join(", ") : "none granted yet"}</p>
              </>
            ) : <p>No extension detected on this tab yet.</p>}
          </div>
        </div>

        <div className="rounded-[1.5rem] border bg-[hsl(var(--ink))] p-5 text-[hsl(36_30%_92%)]" data-testid="panel-limits">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold"><ShieldCheck className="h-5 w-5" /> Honest limits</h2>
          <ul className="mt-3 space-y-2.5 text-sm text-[hsl(36_30%_92%/0.8)]">
            <li className="flex gap-2"><Globe className="mt-0.5 h-4 w-4 shrink-0" />Page text and your prompts go to the AI only for sites you have permitted.</li>
            <li className="flex gap-2"><Hand className="mt-0.5 h-4 w-4 shrink-0" />Reading, opening and scrolling are automatic. Clicking, typing and selecting always need your approval in the extension.</li>
            <li className="flex gap-2"><Lock className="mt-0.5 h-4 w-4 shrink-0" />Sensitive fields and recognized login/checkout pages are blocked. Sites can label content incorrectly: review access carefully. Handle secrets and payments yourself on the site.</li>
            <li className="flex gap-2"><Search className="mt-0.5 h-4 w-4 shrink-0" />Researching flight options is not booking. A booking is only reported when the provider's confirmation page shows it.</li>
            <li className="flex gap-2"><Laptop className="mt-0.5 h-4 w-4 shrink-0" />No terminal or OS control, and no training on scraped stores. Transcripts live in memory only.</li>
          </ul>
          {a.status?.purchases && <p className="mt-3 border-t border-white/15 pt-3 text-xs text-[hsl(36_30%_92%/0.6)]" data-testid="text-purchases">{a.status.purchases}</p>}
        </div>

        <Link href="/commerce-demo" className="block rounded-[1.5rem] border border-dashed p-4 text-sm text-muted-foreground hover:border-primary/50" data-testid="link-legacy-demo">
          Looking for the old shopping assistant? It lives on as a <span className="font-semibold text-foreground">legacy demo</span> with simulated catalogues.
        </Link>
      </aside>
    </div>
  );
}
