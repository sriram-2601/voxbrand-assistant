import { Link } from "wouter";
import { useClerk, useUser } from "@/lib/auth-context";
import { LogOut } from "lucide-react";
import { useListConversations, useListOrders } from "@workspace/api-client-react";
import { basePath, formatINR } from "@/lib/vox";
import { PageHead } from "@/components/vox/bits";

export default function AccountPage() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const convs = useListConversations();
  const orders = useListOrders();
  const initial = (user?.firstName?.[0] ?? user?.primaryEmailAddress?.emailAddress?.[0] ?? "U").toUpperCase();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:px-8">
      <PageHead kicker="Account" title={<>Namaste, <span className="font-italic-serif font-normal text-primary">{user?.firstName ?? "shopper"}</span></>} />
      <div className="rounded-3xl border bg-card p-6">
        <div className="flex items-center gap-4">
          {user?.imageUrl ? <img src={user.imageUrl} alt="" className="h-16 w-16 rounded-full object-cover" /> : <span className="font-display grid h-16 w-16 place-items-center rounded-full bg-primary/15 text-2xl font-bold text-primary">{initial}</span>}
          <div>
            <p className="font-display text-2xl font-semibold" data-testid="text-user-name">{user?.fullName || user?.firstName || "VoxBrand member"}</p>
            <p className="text-sm text-muted-foreground" data-testid="text-user-email">{user?.primaryEmailAddress?.emailAddress}</p>
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border">
          <div className="bg-background p-4"><dt className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Conversations</dt><dd className="font-display text-3xl font-bold">{convs.data?.length ?? "--"}</dd></div>
          <div className="bg-background p-4"><dt className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Demo orders</dt><dd className="font-display text-3xl font-bold">{orders.data?.length ?? "--"}</dd></div>
        </dl>
        {!!orders.data?.length && (
          <ul className="mt-4 divide-y rounded-2xl border text-sm">
            {orders.data.map((o) => <li key={o.id} className="flex justify-between p-3"><span className="font-mono text-xs">#{o.id.slice(0, 10)} / {o.status}</span><span>{formatINR(o.total)}</span></li>)}
          </ul>
        )}
        <p className="mt-4 text-xs text-muted-foreground">Your guest-session conversations and cart stay attached after signing in. Signing in unlocks order confirmation and saving brand configs.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/history" className="press rounded-full border px-4 py-2 text-sm" data-testid="link-account-history">View history</Link>
          <button onClick={() => signOut({ redirectUrl: basePath || "/" })} className="press inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background" data-testid="button-sign-out"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      </div>
    </div>
  );
}
