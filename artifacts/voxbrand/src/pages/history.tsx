import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useUser } from "@/lib/auth-context";
import { MessageSquare, Search } from "lucide-react";
import { useListBrands, useListConversations } from "@workspace/api-client-react";
import { useVox } from "@/lib/store";
import { errMessage, timeAgo } from "@/lib/vox";
import { ErrorPanel, PageHead, SkeletonBlock } from "@/components/vox/bits";

export default function HistoryPage() {
  const q = useListConversations();
  const brands = useListBrands();
  const { openConversation, conversationId } = useVox();
  const [, nav] = useLocation();
  const { isSignedIn } = useUser();
  const [filter, setFilter] = useState("");
  const list = useMemo(() => {
    const f = filter.toLowerCase();
    return [...(q.data ?? [])]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((c) => !f || c.title.toLowerCase().includes(f) || c.messages.some((m) => m.content.toLowerCase().includes(f)));
  }, [q.data, filter]);
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 md:px-8">
      <PageHead kicker="History" title={<>Pick up <span className="font-italic-serif font-normal text-primary">where you left off</span></>}>
        <label className="flex items-center gap-2 rounded-full border bg-card px-4"><Search className="h-4 w-4 text-muted-foreground" /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search conversations" className="h-10 bg-transparent text-sm outline-none" data-testid="input-history-search" /></label>
      </PageHead>
      {q.isLoading ? <div className="space-y-3"><SkeletonBlock className="h-24" /><SkeletonBlock className="h-24" /></div>
        : q.isError ? <ErrorPanel message={errMessage(q.error)} onRetry={() => q.refetch()} />
        : list.length === 0 ? (
          <div className="rounded-3xl border border-dashed p-12 text-center"><MessageSquare className="mx-auto h-6 w-6 text-primary" /><p className="font-display mt-3 text-xl font-semibold">{filter ? "No matches" : "No conversations yet"}</p><p className="mt-1 text-sm text-muted-foreground">Your talks with the assistant are kept for this session.</p></div>
        ) : (
          <ul className="space-y-3">
            {list.map((c, i) => {
              const b = brands.data?.find((x) => x.id === c.brandId);
              const last = c.messages[c.messages.length - 1];
              return (
                <li key={c.id} className="rise" style={{ animationDelay: `${i * 40}ms` }}>
                  <button onClick={() => { openConversation(c.brandId, c.id); nav(isSignedIn ? "/assistant" : "/"); }} className={`lift w-full rounded-2xl border bg-card p-4 text-left ${c.id === conversationId ? "border-primary" : ""}`} data-testid={`button-reopen-${c.id}`}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: b?.color }} /><span className="truncate font-medium">{c.title}</span></div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{timeAgo(c.createdAt)}</span>
                    </div>
                    {last && <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{last.content}</p>}
                    <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{b?.name ?? c.brandId} / {c.messages.length} messages / {c.products.length} picks{c.feedback ? ` / rated ${c.feedback}` : ""}{c.id === conversationId ? " / open" : ""}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
