import { useState } from "react";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useVox } from "@/lib/store";
import { formatINR } from "@/lib/vox";
import { ProductImage, SimBadge, Stars } from "./bits";
import { useAddToCart } from "./product-card";

export function ProductDialog() {
  const { product, viewProduct, compare, toggleCompare } = useVox();
  const { add, busy } = useAddToCart();
  const [qty, setQty] = useState(1);
  const inCompare = !!product && compare.some((c) => c.id === product.id);
  return (
    <Dialog open={!!product} onOpenChange={(o) => { if (!o) { viewProduct(null); setQty(1); } }}>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto rounded-3xl p-0">
        {product && (
          <div className="grid md:grid-cols-[1fr_1.1fr]">
            <ProductImage product={product} className="h-64 rounded-none md:h-full md:min-h-[420px]" />
            <div className="flex flex-col p-6">
              <SimBadge className="self-start" label="Sample catalogue item" />
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{product.maker} / {product.category}</p>
              <DialogTitle className="font-display mt-1 text-3xl font-bold leading-tight">{product.name}</DialogTitle>
              <div className="mt-2 flex items-center gap-3">
                <span className="font-display text-2xl font-bold" data-testid="text-product-price">{formatINR(product.price)}</span>
                <Stars rating={product.rating} />
                <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${product.inStock ? "bg-chart-4/15 text-chart-4" : "bg-destructive/10 text-destructive"}`}>
                  {product.inStock ? "In stock (sim)" : "Out of stock"}
                </span>
              </div>
              <DialogDescription className="mt-4 text-sm leading-relaxed text-foreground/80">{product.description}</DialogDescription>
              {product.reason && (
                <div className="mt-4 rounded-xl border-l-2 border-primary bg-primary/5 p-3 text-sm">
                  <span className="font-italic-serif text-base text-primary">Why it fits </span>
                  {product.reason}
                </div>
              )}
              <ul className="mt-4 grid gap-1.5 text-sm">
                {product.specs.map((s) => (
                  <li key={s} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />{s}</li>
                ))}
              </ul>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
                <div className="flex items-center rounded-full border">
                  <button className="press grid h-10 w-10 place-items-center" onClick={() => setQty((q) => Math.max(1, q - 1))} data-testid="button-qty-minus"><Minus className="h-4 w-4" /></button>
                  <span className="w-6 text-center font-mono text-sm" data-testid="text-qty">{qty}</span>
                  <button className="press grid h-10 w-10 place-items-center" onClick={() => setQty((q) => Math.min(10, q + 1))} data-testid="button-qty-plus"><Plus className="h-4 w-4" /></button>
                </div>
                <button
                  disabled={!product.inStock || busy === product.id}
                  onClick={() => add(product, qty)}
                  className="press inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                  data-testid="button-dialog-add"
                >
                  <ShoppingBag className="h-4 w-4" /> {busy === product.id ? "Adding" : "Add to cart"}
                </button>
                <button onClick={() => toggleCompare(product)} className="press h-10 rounded-full border px-4 text-sm" data-testid="button-dialog-compare">
                  {inCompare ? "In compare" : "Compare"}
                </button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
