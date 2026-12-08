import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, GitCompareArrows, Plus } from "lucide-react";
import { addCartItem, getGetAnalyticsQueryKey, getGetCartQueryKey, type Product } from "@workspace/api-client-react";
import { useVox } from "@/lib/store";
import { errMessage, formatINR } from "@/lib/vox";
import { useToast } from "@/hooks/use-toast";
import { ProductImage, Stars } from "./bits";

export function useAddToCart() {
  const { brandId } = useVox();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const add = async (p: Product, quantity = 1) => {
    if (!brandId) return;
    setBusy(p.id);
    try {
      await addCartItem({ brandId, productId: p.id, quantity });
      qc.invalidateQueries({ queryKey: getGetCartQueryKey({ brandId }) });
      qc.invalidateQueries({ queryKey: getGetAnalyticsQueryKey() });
      toast({ title: "Added to cart", description: p.name });
    } catch (e) {
      toast({ title: "Could not add to cart", description: errMessage(e), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };
  return { add, busy };
}

export function ProductCard({ product, compact = false, index = 0 }: { product: Product; compact?: boolean; index?: number }) {
  const { viewProduct, compare, toggleCompare } = useVox();
  const { add, busy } = useAddToCart();
  const { toast } = useToast();
  const inCompare = compare.some((c) => c.id === product.id);
  return (
    <article
      className="group lift rise flex flex-col rounded-2xl border bg-card p-3"
      style={{ animationDelay: `${index * 60}ms` }}
      data-testid={`card-product-${product.id}`}
    >
      <button onClick={() => viewProduct(product)} className="text-left" data-testid={`button-view-${product.id}`}>
        <ProductImage product={product} className={compact ? "h-28" : "h-40"} />
        <div className="mt-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{product.maker} / {product.category}</p>
            <h3 className="font-display mt-1 line-clamp-2 text-base font-semibold leading-tight">{product.name}</h3>
          </div>
        </div>
      </button>
      {!compact && product.reason && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{product.reason}</p>}
      <div className="mt-auto flex items-center justify-between pt-3">
        <div>
          <p className="font-display text-lg font-bold" data-testid={`text-price-${product.id}`}>{formatINR(product.price)}</p>
          <Stars rating={product.rating} />
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={() => {
              if (!toggleCompare(product)) toast({ title: "Compare holds 3 items", description: "Remove one to add another." });
            }}
            className={`press grid h-9 w-9 place-items-center rounded-full border transition-colors ${inCompare ? "border-primary bg-primary/10 text-primary" : "hover:border-primary/50"}`}
            title={inCompare ? "Remove from compare" : "Add to compare"}
            data-testid={`button-compare-${product.id}`}
          >
            {inCompare ? <Check className="h-4 w-4" /> : <GitCompareArrows className="h-4 w-4" />}
          </button>
          <button
            disabled={!product.inStock || busy === product.id}
            onClick={() => add(product)}
            className="press grid h-9 w-9 place-items-center rounded-full bg-foreground text-background transition-opacity disabled:opacity-40"
            title={product.inStock ? "Add to cart" : "Out of stock"}
            data-testid={`button-add-${product.id}`}
          >
            <Plus className={`h-4 w-4 ${busy === product.id ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>
    </article>
  );
}
