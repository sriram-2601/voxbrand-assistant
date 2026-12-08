import { useGetAnalytics } from "@workspace/api-client-react";
import { errMessage, timeAgo } from "@/lib/vox";
import { ErrorPanel, PageHead, SkeletonBlock } from "@/components/vox/bits";

export default function AnalyticsPage() {
  const q = useGetAnalytics();
  const a = q.data;
  const stats = a ? [
    { k: "Conversations", v: a.conversations },
    { k: "Voice turns", v: a.voiceInteractions },
    { k: "Discoveries", v: a.discoveries },
    { k: "Cart events", v: a.cartEvents },
    { k: "Orders", v: a.orders },
  ] : [];
  const max = Math.max(1, ...(a?.byBrand ?? []).map((b) => b.conversations));
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-8">
      <PageHead kicker="Analytics / this session" title={<>What actually <span className="font-italic-serif font-normal text-primary">happened</span></>}>
        <button onClick={() => q.refetch()} className="press rounded-full border px-4 py-2 text-sm" data-testid="button-refresh-analytics">Refresh</button>
      </PageHead>
      {q.isLoading ? <div className="grid gap-3 md:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <SkeletonBlock key={i} className="h-28" />)}</div>
        : q.isError ? <ErrorPanel message={errMessage(q.error)} onRetry={() => q.refetch()} />
        : a && (
          <>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border bg-border md:grid-cols-6">
              {stats.map((s) => (
                <div key={s.k} className="bg-card p-5" data-testid={`stat-${s.k.toLowerCase().replace(" ", "-")}`}>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{s.k}</p>
                  <p className="font-display mt-2 text-4xl font-bold">{s.v}</p>
                </div>
              ))}
              <div className="bg-foreground p-5 text-background" data-testid="stat-satisfaction">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-background/60">Satisfaction</p>
                <p className="font-display mt-2 text-4xl font-bold">{a.satisfaction == null ? "--" : a.satisfaction.toFixed(1)}</p>
                <p className="text-xs text-background/60">{a.satisfaction == null ? "No ratings yet" : "avg of 5"}</p>
              </div>
            </div>
            <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
              <section className="rounded-3xl border bg-card p-5">
                <h2 className="font-display text-lg font-semibold">Conversations by brand</h2>
                {a.byBrand.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No conversations yet.</p> : (
                  <ul className="mt-4 space-y-3">
                    {a.byBrand.map((b) => (
                      <li key={b.name} data-testid={`row-brand-metric-${b.name}`}>
                        <div className="flex justify-between text-sm"><span>{b.name}</span><span className="font-mono">{b.conversations}</span></div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full origin-left rounded-full bg-primary transition-transform duration-700" style={{ transform: `scaleX(${b.conversations / max})` }} /></div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section className="rounded-3xl border bg-card p-5">
                <h2 className="font-display text-lg font-semibold">Event log</h2>
                {a.activity.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">Nothing logged yet. Talk to the assistant and events appear here.</p> : (
                  <ol className="scrollbar-thin mt-4 max-h-[420px] space-y-0 overflow-y-auto">
                    {a.activity.map((ev) => (
                      <li key={ev.id} className="relative flex gap-3 border-l pb-4 pl-4" data-testid={`row-activity-${ev.id}`}>
                        <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm">{ev.label}</p>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{ev.type} / {timeAgo(ev.createdAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          </>
        )}
    </div>
  );
}
