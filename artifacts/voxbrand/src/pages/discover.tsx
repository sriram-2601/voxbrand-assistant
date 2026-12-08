import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { getListProductsQueryKey, useListBrands, useListProducts, type ListProductsParams } from "@workspace/api-client-react";
import { useVox } from "@/lib/store";
import { errMessage, formatINR } from "@/lib/vox";
import { ProductCard, useAddToCart } from "@/components/vox/product-card";
import { ErrorPanel, PageHead, ProductImage, SimBadge, SkeletonBlock, Stars } from "@/components/vox/bits";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const PRICES = [0, 15000, 30000, 60000, 100000];

export default function DiscoverPage() {
  const { brandId, setBrandId, compare, toggleCompare, clearCompare, viewProduct } = useVox();
  const brands = useListBrands();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [category, setCategory] = useState("");
  const [maxPrice, setMaxPrice] = useState(0);
  const [showCompare, setShowCompare] = useState(false);
  const { add, busy } = useAddToCart();

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const baseParams: ListProductsParams = { brandId: brandId || undefined };
  const base = useListProducts(baseParams, { query: { enabled: !!brandId, queryKey: getListProductsQueryKey(baseParams) } });
  const categories = useMemo(() => Array.from(new Set((base.data ?? []).map((p) => p.category))).sort(), [base.data]);
  const params: ListProductsParams = { brandId: brandId || undefined };
  if (debounced) params.search = debounced;
  if (category) params.category = category;
  if (maxPrice) params.maxPrice = maxPrice;
  const q = useListProducts(params, { query: { enabled: !!brandId, queryKey: getListProductsQueryKey(params) } });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 pb-32 md:px-8">
      <PageHead kicker="Discover" title={<>Browse the <span className="font-italic-serif font-normal text-primary">sample shelf</span></>}>
        <SimBadge label="Sample catalogue, prices and ratings" />
      </PageHead>

      <div className="flex flex-wrap gap-2">
        {brands.data?.map((b) => (
          <button key={b.id} onClick={() => setBrandId(b.id)} className={`press rounded-full border px-4 py-1.5 text-sm transition-colors ${b.id === brandId ? "border-foreground bg-foreground text-background" : "hover:border-primary"}`} data-testid={`button-filter-brand-${b.id}`}>
            {b.name}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
        <label className="flex items-center gap-2 rounded-full border bg-card px-4 focus-within:ring-2 focus-within:ring-ring/40">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, maker or spec" className="h-11 flex-1 bg-transparent text-sm outline-none" data-testid="input-search" />
          {search && <button onClick={() => setSearch("")} data-testid="button-clear-search"><X className="h-4 w-4" /></button>}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {PRICES.map((p) => (
            <button key={p} onClick={() => setMaxPrice(p)} className={`press rounded-full px-3 py-2 font-mono text-xs ${maxPrice === p ? "bg-primary text-primary-foreground" : "bg-muted"}`} data-testid={`button-price-${p}`}>
              {p ? `< ${formatINR(p)}` : "Any price"}
            </button>
          ))}
        </div>
      </div>
      <div className="scrollbar-thin mt-3 flex gap-1.5 overflow-x-auto">
        <button onClick={() => setCategory("")} className={`shrink-0 rounded-full px-3 py-1 text-xs ${!category ? "bg-accent font-semibold" : "text-muted-foreground"}`} data-testid="button-category-all">All</button>
        {categories.map((c) => (
          <button key={c} onClick={() => setCategory(c)} className={`shrink-0 rounded-full px-3 py-1 text-xs capitalize ${category === c ? "bg-accent font-semibold" : "text-muted-foreground"}`} data-testid={`button-category-${c}`}>{c}</button>
        ))}
      </div>

      <div className="mt-8">
        {q.isLoading || !brandId ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <SkeletonBlock key={i} className="h-80" />)}</div>
        ) : q.isError ? (
          <ErrorPanel message={errMessage(q.error)} onRetry={() => q.refetch()} />
        ) : !q.data?.length ? (
          <div className="rounded-3xl border border-dashed p-12 text-center">
            <p className="font-display text-2xl font-semibold">Nothing on this shelf</p>
            <p className="mt-1 text-sm text-muted-foreground">Loosen the price cap or clear the search.</p>
            <button onClick={() => { setSearch(""); setCategory(""); setMaxPrice(0); }} className="press mt-4 rounded-full border px-4 py-2 text-sm" data-testid="button-reset-filters">Reset filters</button>
          </div>
        ) : (
          <>
            <p className="mb-3 font-mono text-xs text-muted-foreground" data-testid="text-result-count">{q.data.length} sample items</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {q.data.map((p, i) => <ProductCard key={p.id} product={p} index={i} />)}
            </div>
          </>
        )}
      </div>

      {compare.length > 0 && (
        <div className="rise fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-2xl items-center gap-3 rounded-full border bg-card/95 p-2 pl-4 shadow-2xl backdrop-blur md:bottom-6" data-testid="tray-compare">
          <span className="font-mono text-xs">{compare.length}/3</span>
          <div className="flex flex-1 gap-1.5 overflow-hidden">
            {compare.map((p) => (
              <button key={p.id} onClick={() => toggleCompare(p)} className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs" data-testid={`button-uncompare-${p.id}`}>
                <span className="max-w-[90px] truncate">{p.name}</span><X className="h-3 w-3" />
              </button>
            ))}
          </div>
          <button onClick={clearCompare} className="text-xs text-muted-foreground" data-testid="button-clear-compare">Clear</button>
          <button disabled={compare.length < 2} onClick={() => setShowCompare(true)} className="press rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-open-compare">Compare</button>
        </div>
      )}

      <Dialog open={showCompare} onOpenChange={setShowCompare}>
        <DialogContent className="max-h-[90dvh] max-w-4xl overflow-auto rounded-3xl">
          <DialogTitle className="font-display text-2xl font-bold">Side by side</DialogTitle>
          <DialogDescription>Sample data for comparison only. Prices and ratings are simulated.</DialogDescription>
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${compare.length}, minmax(180px, 1fr))` }}>
            {compare.map((p) => {
              const cheapest = Math.min(...compare.map((c) => c.price));
              const best = Math.max(...compare.map((c) => c.rating));
              return (
                <div key={p.id} className="flex flex-col rounded-2xl border p-3" data-testid={`col-compare-${p.id}`}>
                  <ProductImage product={p} className="h-28" />
                  <button onClick={() => { setShowCompare(false); viewProduct(p); }} className="font-display mt-3 text-left font-semibold hover:text-primary">{p.name}</button>
                  <p className="text-xs text-muted-foreground">{p.maker}</p>
                  <p className={`font-display mt-2 text-xl font-bold ${p.price === cheapest ? "text-primary" : ""}`}>{formatINR(p.price)}</p>
                  {p.price === cheapest && <span className="font-mono text-[10px] uppercase text-primary">Lowest price</span>}
                  <div className="mt-1 flex items-center gap-2"><Stars rating={p.rating} />{p.rating === best && <span className="font-mono text-[10px] uppercase text-primary">Top rated</span>}</div>
                  <p className="mt-2 text-xs">{p.inStock ? "In stock (sim)" : "Out of stock"}</p>
                  <ul className="mt-3 space-y-1 border-t pt-3 text-xs">{p.specs.map((s) => <li key={s}>{s}</li>)}</ul>
                  <button disabled={!p.inStock || busy === p.id} onClick={() => add(p)} className="press mt-auto rounded-full bg-foreground py-2 text-xs font-semibold text-background disabled:opacity-40" data-testid={`button-compare-add-${p.id}`}>Add to cart</button>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
