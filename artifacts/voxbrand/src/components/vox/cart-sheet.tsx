import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Show } from "@clerk/react";
import { ArrowLeft, CheckCircle2, PackageCheck, ShieldAlert, Trash2 } from "lucide-react";
import {
  confirmCheckout,
  getGetAnalyticsQueryKey,
  getGetCartQueryKey,
  getListOrdersQueryKey,
  prepareCheckout,
  removeCartItem,
  useGetCart,
  type Checkout,
  type Order,
} from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useVox } from "@/lib/store";
import { errMessage, errStatus, formatINR } from "@/lib/vox";
import { ProductImage, SignInPrompt, SimBadge, SkeletonBlock } from "./bits";

type Step = "cart" | "delivery" | "review" | "done";

export function CartSheet() {
  const { brandId, cartOpen, cartStep, closeCart } = useVox();
  const qc = useQueryClient();
  const cartQ = useGetCart({ brandId }, { query: { enabled: !!brandId, queryKey: getGetCartQueryKey({ brandId }) } });
  const cart = cartQ.data;
  const [step, setStep] = useState<Step>("cart");
  const [delivery, setDelivery] = useState("");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  useEffect(() => {
    if (cartOpen) {
      setStep(cartStep === "checkout" ? "delivery" : "cart");
      setError(null);
      setNeedsAuth(false);
      setOrder(null);
    }
  }, [cartOpen, cartStep]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: getGetCartQueryKey({ brandId }) });
    qc.invalidateQueries({ queryKey: getGetAnalyticsQueryKey() });
  };

  const remove = async (productId: string) => {
    setBusy(productId);
    setError(null);
    try {
      const c = await removeCartItem(brandId, productId);
      qc.setQueryData(getGetCartQueryKey({ brandId }), c);
      refresh();
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const prepare = async () => {
    setBusy("prepare");
    setError(null);
    try {
      const c = await prepareCheckout({ brandId, delivery: delivery.trim() });
      setCheckout(c);
      setStep("review");
    } catch (e) {
      setError(errMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirm = async () => {
    if (!checkout) return;
    setBusy("confirm");
    setError(null);
    setNeedsAuth(false);
    try {
      const o = await confirmCheckout({ checkoutId: checkout.id, confirmed: true });
      setOrder(o);
      setStep("done");
      refresh();
      qc.invalidateQueries({ queryKey: getListOrdersQueryKey() });
    } catch (e) {
      if (errStatus(e) === 401) setNeedsAuth(true);
      else setError(errMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const items = cart?.items ?? [];
  const cur = cart?.currency ?? "INR";

  return (
    <Sheet open={cartOpen} onOpenChange={(o) => !o && closeCart()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <div className="border-b p-6">
          <div className="flex items-center gap-2">
            {(step === "delivery" || step === "review") && (
              <button onClick={() => setStep(step === "review" ? "delivery" : "cart")} className="press -ml-2 grid h-8 w-8 place-items-center rounded-full hover:bg-muted" data-testid="button-cart-back">
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <SheetTitle className="font-display text-2xl font-bold">
              {step === "cart" ? "Your cart" : step === "delivery" ? "Delivery" : step === "review" ? "Review order" : "Order placed"}
            </SheetTitle>
          </div>
          <SheetDescription className="mt-1 text-xs">Demo checkout. No payment is taken and nothing ships.</SheetDescription>
          <div className="mt-4 flex gap-1.5">
            {(["cart", "delivery", "review", "done"] as Step[]).map((s, i) => (
              <span key={s} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${["cart", "delivery", "review", "done"].indexOf(step) >= i ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        </div>

        <div className="scrollbar-thin flex-1 overflow-y-auto p-6">
          {error && <p className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive" data-testid="text-cart-error">{error}</p>}

          {step === "cart" && (
            cartQ.isLoading ? (
              <div className="space-y-3"><SkeletonBlock className="h-20" /><SkeletonBlock className="h-20" /></div>
            ) : cartQ.isError ? (
              <div className="text-sm">
                <p className="text-destructive">{errMessage(cartQ.error)}</p>
                <button onClick={() => cartQ.refetch()} className="mt-2 underline" data-testid="button-cart-retry">Retry</button>
              </div>
            ) : items.length === 0 ? (
              <div className="grid place-items-center py-16 text-center">
                <div className="h-20 w-20 rounded-full border-2 border-dashed border-primary/30" />
                <p className="font-display mt-5 text-xl font-semibold">Nothing here yet</p>
                <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">Ask the assistant for a recommendation, or add something from Discover.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {items.map((it) => (
                  <li key={it.product.id} className="flex gap-3 rounded-2xl border p-3" data-testid={`row-cart-${it.product.id}`}>
                    <ProductImage product={it.product} className="h-16 w-16 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-sm font-medium">{it.product.name}</p>
                      <p className="font-mono text-xs text-muted-foreground">Qty {it.quantity} x {formatINR(it.product.price, cur)}</p>
                      <p className="font-display mt-1 font-semibold">{formatINR(it.product.price * it.quantity, cur)}</p>
                    </div>
                    <button onClick={() => remove(it.product.id)} disabled={busy === it.product.id} className="press grid h-9 w-9 place-items-center self-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-40" title="Remove" data-testid={`button-remove-${it.product.id}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          )}

          {step === "delivery" && (
            <div className="space-y-4">
              <label className="block text-sm font-medium" htmlFor="delivery">Delivery label</label>
              <textarea
                id="delivery"
                value={delivery}
                onChange={(e) => setDelivery(e.target.value)}
                rows={3}
                maxLength={300}
                placeholder="Home, Indiranagar, Bengaluru 560038"
                className="w-full rounded-xl border bg-background p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
                data-testid="input-delivery"
              />
              <p className="text-xs text-muted-foreground">A demo label only. Do not enter a real phone number, card or OTP; none are needed.</p>
              {items.length === 0 && !cartQ.isLoading && <p className="text-sm text-destructive">Your cart is empty. Add an item first.</p>}
            </div>
          )}

          {step === "review" && checkout && (
            <div className="space-y-4">
              <SimBadge label="Simulated checkout" />
              <ul className="divide-y rounded-2xl border">
                {checkout.cart.items.map((it) => (
                  <li key={it.product.id} className="flex justify-between gap-3 p-3 text-sm">
                    <span className="line-clamp-1">{it.quantity} x {it.product.name}</span>
                    <span className="font-mono">{formatINR(it.product.price * it.quantity, checkout.cart.currency)}</span>
                  </li>
                ))}
              </ul>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="font-mono" data-testid="text-review-subtotal">{formatINR(checkout.cart.subtotal, checkout.cart.currency)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd className="font-mono">{checkout.cart.shipping === 0 ? "Free" : formatINR(checkout.cart.shipping, checkout.cart.currency)}</dd></div>
                <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="font-display text-xl" data-testid="text-review-total">{formatINR(checkout.cart.total, checkout.cart.currency)}</dd></div>
              </dl>
              <div className="rounded-xl bg-muted p-3 text-sm"><span className="text-muted-foreground">Deliver to: </span>{checkout.delivery}</div>
              <p className="flex gap-2 text-xs text-muted-foreground"><ShieldAlert className="h-4 w-4 shrink-0 text-primary" />{checkout.disclaimer}</p>
              <p className="font-mono text-[11px] text-muted-foreground">Hold expires {new Date(checkout.expiresAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</p>
              <Show when="signed-out"><SignInPrompt action="confirm this order" /></Show>
              {needsAuth && <SignInPrompt action="confirm this order" />}
            </div>
          )}

          {step === "done" && order && (
            <div className="rise grid place-items-center py-8 text-center">
              <CheckCircle2 className="h-14 w-14 text-primary" />
              <p className="font-display mt-4 text-2xl font-bold">Order confirmed</p>
              <p className="mt-1 text-sm text-muted-foreground">Demo order <span className="font-mono">{order.id.slice(0, 10)}</span> / {order.status}</p>
              <p className="font-display mt-4 text-3xl font-bold">{formatINR(order.total)}</p>
              <p className="mt-2 max-w-xs text-xs text-muted-foreground">Track it from the Orders tab in the assistant. This is a simulation; nothing will be delivered.</p>
            </div>
          )}
        </div>

        <div className="border-t p-6">
          {step === "cart" && cart && items.length > 0 && (
            <>
              <div className="mb-1 flex justify-between text-sm text-muted-foreground"><span>Subtotal</span><span className="font-mono">{formatINR(cart.subtotal, cur)}</span></div>
              <div className="mb-1 flex justify-between text-sm text-muted-foreground"><span>Shipping</span><span className="font-mono">{cart.shipping === 0 ? "Free" : formatINR(cart.shipping, cur)}</span></div>
              <div className="mb-4 flex justify-between font-semibold"><span>Total</span><span className="font-display text-xl" data-testid="text-cart-total">{formatINR(cart.total, cur)}</span></div>
              <button onClick={() => setStep("delivery")} className="press h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground" data-testid="button-to-checkout">Continue to checkout</button>
            </>
          )}
          {step === "delivery" && (
            <button disabled={delivery.trim().length < 5 || busy === "prepare" || items.length === 0} onClick={prepare} className="press h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-40" data-testid="button-prepare-checkout">
              {busy === "prepare" ? "Preparing" : "Review totals"}
            </button>
          )}
          {step === "review" && (
            <>
              <Show when="signed-in">
                <button disabled={busy === "confirm"} onClick={confirm} className="press h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-confirm-order">
                  {busy === "confirm" ? "Confirming" : "Confirm demo order"}
                </button>
              </Show>
              <Show when="signed-out">
                <button disabled className="h-12 w-full rounded-full bg-muted font-semibold text-muted-foreground" data-testid="button-confirm-locked">Sign in to confirm</button>
              </Show>
            </>
          )}
          {step === "done" && (
            <button onClick={closeCart} className="press inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border font-semibold" data-testid="button-cart-done"><PackageCheck className="h-4 w-4" />Done</button>
          )}
          {step === "cart" && items.length === 0 && (
            <button onClick={closeCart} className="press h-12 w-full rounded-full border font-semibold" data-testid="button-cart-close">Keep shopping</button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
