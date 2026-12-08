import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Show, useUser } from "@/lib/auth-context";
import { BarChart3, Blocks, Compass, History, Info, Laptop, Mic, Moon, ShoppingBag, Store, Sun, UserRound } from "lucide-react";
import { getGetCartQueryKey, useGetCart, useHealthCheck, useListBrands } from "@workspace/api-client-react";
import { useVox } from "@/lib/store";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Orb } from "./orb";


const NAV = [
  { href: "@assistant", label: "Computer", icon: Laptop },
  { href: "/commerce-demo", label: "Legacy demo", icon: Mic },
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/brands", label: "Brands", icon: Store },
  { href: "/history", label: "History", icon: History },
  { href: "/integrations", label: "Integrations", icon: Blocks },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/account", label: "Account", icon: UserRound },
  { href: "/welcome", label: "About", icon: Info },
];

export function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className={small ? "h-7 w-7" : "h-8 w-8"} />
      <span className="font-display text-xl font-bold tracking-tight">
        Vox<span className="text-primary">Brand</span>
      </span>
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const assistantHref = "/";
  const { brandId, setBrandId, theme, toggleTheme, openCart } = useVox();
  const brands = useListBrands();
  const health = useHealthCheck({ query: { queryKey: ["/api/healthz"], refetchInterval: 30000 } });
  const cart = useGetCart({ brandId }, { query: { enabled: !!brandId, queryKey: getGetCartQueryKey({ brandId }) } });
  const count = cart.data?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const { user } = useUser();

  useEffect(() => {
    const list = brands.data;
    if (!list?.length) return;
    if (!list.some((b) => b.id === brandId)) {
      const amazon = list.find((b) => /amazon/i.test(b.name) || /amazon/i.test(b.id));
      setBrandId((amazon ?? list[0]).id);
    }
  }, [brands.data, brandId, setBrandId]);

  const active = brands.data?.find((b) => b.id === brandId);
  const isAssistant = loc === "/" || loc === "/assistant";
  const healthy = health.data?.status === "ok" || (health.isSuccess && !!health.data);

  const navLinks = NAV.map((n) => {
    const href = n.href === "@assistant" ? assistantHref : n.href;
    const on = n.href === "@assistant" ? isAssistant : loc.startsWith(n.href);
    return { ...n, href, on };
  });

  return (
    <div className="bg-mesh min-h-[100dvh] md:grid md:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 hidden h-[100dvh] flex-col border-r bg-sidebar/70 px-4 py-6 backdrop-blur md:flex">
        <Link href={assistantHref} className="px-2" data-testid="link-home"><BrandMark /></Link>
        <nav className="mt-10 flex flex-col gap-1">
          {navLinks.map((n) => (
            <Link key={n.label} href={n.href} className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${n.on ? "bg-foreground text-background" : "text-foreground/70 hover:bg-sidebar-accent hover:text-foreground"}`} data-testid={`link-nav-${n.label.toLowerCase()}`}>
              <n.icon className="h-4 w-4 transition-transform group-hover:scale-110" />
              {n.label}
              {n.on && <span className="absolute right-3 h-1.5 w-1.5 rounded-full bg-primary" />}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <div className="flex items-center gap-2 px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground" data-testid="status-api">
            <span className={`h-2 w-2 rounded-full ${health.isLoading ? "bg-muted-foreground animate-pulse" : healthy ? "bg-chart-4" : "bg-destructive"}`} />
            API {health.isLoading ? "checking" : healthy ? "online" : "offline"}
          </div>
          <Show when="signed-in">
            <Link href="/account" className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-sm hover:border-primary/50" data-testid="link-account">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-primary/15 font-semibold text-primary">
                {(user?.firstName?.[0] ?? user?.primaryEmailAddress?.emailAddress?.[0] ?? "U").toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{user?.firstName ?? "Account"}</span>
                <span className="block truncate text-xs text-muted-foreground">{user?.primaryEmailAddress?.emailAddress}</span>
              </span>
            </Link>
          </Show>
          <Show when="signed-out">
            <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
              Browsing as guest. Sign in for planning, live research and voice.
              <div className="mt-2 flex gap-2">
                <Link href="/sign-in" className="press rounded-full bg-foreground px-3 py-1 font-semibold text-background" data-testid="link-sign-in">Sign in</Link>
                <Link href="/sign-up" className="press rounded-full border px-3 py-1 font-semibold text-foreground" data-testid="link-sign-up">Join</Link>
              </div>
            </div>
          </Show>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/75 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-8">
            <Link href={assistantHref} className="shrink-0 md:hidden" data-testid="link-home-mobile"><BrandMark small /></Link>
            {!isAssistant && <div className="order-last flex w-full items-center justify-between gap-2 sm:order-none sm:ml-auto sm:w-auto md:ml-0">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Talking to</span>
              <Select value={brandId || undefined} onValueChange={setBrandId}>
                <SelectTrigger className="h-9 w-[150px] rounded-full sm:w-[190px]" data-testid="select-brand">
                  <span className="mr-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: active?.color ?? "hsl(var(--primary))" }} />
                  <SelectValue placeholder={brands.isLoading ? "Loading" : "Choose brand"} />
                </SelectTrigger>
                <SelectContent>
                  {brands.data?.map((b) => (
                    <SelectItem key={b.id} value={b.id} data-testid={`option-brand-${b.id}`}>
                      {b.name}{b.demo ? " (demo)" : " (custom)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>}
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <button onClick={toggleTheme} className="press grid h-9 w-9 place-items-center rounded-full border hover:border-primary/50" title="Toggle theme" data-testid="button-theme">
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              {!isAssistant && <button onClick={() => openCart("cart")} className="press relative inline-flex h-9 items-center gap-2 rounded-full bg-foreground px-3.5 text-sm font-medium text-background" data-testid="button-open-cart">
                <ShoppingBag className="h-4 w-4" />
                <span className="hidden sm:inline">Cart</span>
                {count > 0 && <span key={count} className="rise grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 font-mono text-[11px] text-primary-foreground" data-testid="text-cart-count">{count}</span>}
              </button>}
              <Show when="signed-in">
                <Link href="/account" className="press grid h-9 w-9 place-items-center rounded-full border md:hidden" data-testid="link-account-mobile"><UserRound className="h-4 w-4" /></Link>
              </Show>
              <Show when="signed-out">
                <Link href="/sign-in" className="press rounded-full border px-3 py-1.5 text-sm font-medium md:hidden" data-testid="link-sign-in-mobile">Sign in</Link>
              </Show>
            </div>
          </div>
          <nav className="scrollbar-thin flex gap-1 overflow-x-auto px-3 pb-2 md:hidden">
            {navLinks.map((n) => (
              <Link key={n.label} href={n.href} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${n.on ? "bg-foreground text-background" : "bg-muted text-foreground/70"}`} data-testid={`link-mnav-${n.label.toLowerCase()}`}>
                <n.icon className="h-3.5 w-3.5" />{n.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t px-4 py-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground md:px-8">
          {isAssistant ? "The real browser companion requires installing the extension and granting site permissions. Not every brand or site is accessible; actions only run on sites you permit." : <>Legacy VoxBrand demo. Brand integrations, catalogue, prices, ratings and policies are simulations and are not official or affiliated.</>}
        </footer>
      </div>

      {!isAssistant && (
        <Link href={assistantHref} className="press fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-full border bg-card/90 py-2 pl-2 pr-4 shadow-xl backdrop-blur" data-testid="link-mini-assistant">
          <Orb state="idle" size={40} />
          <span className="text-sm font-medium">Computer assistant</span>
        </Link>
      )}
    </div>
  );
}
