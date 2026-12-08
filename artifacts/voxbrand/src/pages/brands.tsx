import { Link, useLocation } from "wouter";
import { useUser } from "@/lib/auth-context";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import { useListBrands } from "@workspace/api-client-react";
import { useVox } from "@/lib/store";
import { errMessage } from "@/lib/vox";
import { ErrorPanel, PageHead, SimBadge, SkeletonBlock } from "@/components/vox/bits";

export default function BrandsPage() {
  const q = useListBrands();
  const { brandId, setBrandId } = useVox();
  const [, nav] = useLocation();
  const { isSignedIn } = useUser();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 md:px-8">
      <PageHead kicker="Storefronts" title={<>Who should the assistant <span className="font-italic-serif font-normal text-primary">speak for?</span></>}>
        <SimBadge label="All brand integrations simulated" />
      </PageHead>
      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2"><SkeletonBlock className="h-52" /><SkeletonBlock className="h-52" /><SkeletonBlock className="h-52" /></div>
      ) : q.isError ? (
        <ErrorPanel message={errMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {q.data?.map((b, i) => {
            const on = b.id === brandId;
            return (
              <article key={b.id} className={`lift rise relative overflow-hidden rounded-3xl border bg-card p-6 ${on ? "ring-2 ring-primary" : ""}`} style={{ animationDelay: `${i * 70}ms` }} data-testid={`card-brand-${b.id}`}>
                <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full opacity-20 blur-2xl" style={{ background: b.color }} />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-display grid h-12 w-12 place-items-center rounded-2xl text-lg font-bold text-white" style={{ background: b.color }}>{b.name.slice(0, 1)}</span>
                    <div>
                      <h2 className="font-display text-2xl font-bold">{b.name}</h2>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{b.type} / {b.status}</p>
                    </div>
                  </div>
                  <SimBadge label={b.demo ? "Demo" : "Custom"} />
                </div>
                <p className="relative mt-4 text-sm text-muted-foreground">{b.description}</p>
                <div className="relative mt-4 flex flex-wrap gap-1.5">
                  {b.services.map((s) => <span key={s} className="rounded-full bg-muted px-2.5 py-1 text-xs">{s}</span>)}
                </div>
                <div className="relative mt-6 flex gap-2">
                  <button onClick={() => { setBrandId(b.id); nav(isSignedIn ? "/assistant" : "/"); }} className="press inline-flex items-center gap-2 rounded-full bg-foreground px-5 py-2 text-sm font-semibold text-background" data-testid={`button-select-${b.id}`}>
                    {on ? <Check className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}{on ? "Selected, open assistant" : "Talk to this brand"}
                  </button>
                  {!b.demo && <Link href={`/integrations?edit=${b.id}`} className="press rounded-full border px-4 py-2 text-sm" data-testid={`link-edit-${b.id}`}>Edit config</Link>}
                </div>
              </article>
            );
          })}
          <Link href="/integrations?new=1" className="lift grid min-h-52 place-items-center rounded-3xl border-2 border-dashed p-6 text-center hover:border-primary" data-testid="link-custom-brand">
            <div>
              <Plus className="mx-auto h-6 w-6 text-primary" />
              <p className="font-display mt-2 text-xl font-semibold">Custom brand</p>
              <p className="mt-1 text-sm text-muted-foreground">Add instructions and a knowledge base for your own storefront.</p>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}
