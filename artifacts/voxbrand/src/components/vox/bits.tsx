import { useState } from "react";
import { Link } from "wouter";
import { FlaskConical, LockKeyhole, Star } from "lucide-react";
import type { Product } from "@workspace/api-client-react";
import { imgSrc } from "@/lib/vox";

export function SimBadge({ label = "Simulated demo data", className = "" }: { label?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-dashed border-primary/40 bg-primary/5 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-primary ${className}`} data-testid="badge-simulation">
      <FlaskConical className="h-3 w-3" />
      {label}
    </span>
  );
}

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
      <Star className="h-3.5 w-3.5 fill-[hsl(var(--marigold))] text-[hsl(var(--marigold))]" />
      {rating.toFixed(1)}
      <span className="text-[9px] uppercase tracking-wider opacity-70">sim</span>
    </span>
  );
}

export function ProductImage({ product, className = "" }: { product: Product; className?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={`relative grid place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-accent/70 to-secondary ${className}`}>
      {!broken && product.image ? (
        <img src={imgSrc(product.image)} alt={product.name} onError={() => setBroken(true)} className="h-full w-full object-contain p-4 transition-transform duration-500 group-hover:scale-105" />
      ) : (
        <span className="font-display text-3xl font-bold text-primary/70">{product.maker.slice(0, 2).toUpperCase()}</span>
      )}
    </div>
  );
}

export function SignInPrompt({ action }: { action: string }) {
  return (
    <div className="rounded-xl border border-[hsl(var(--marigold))]/50 bg-[hsl(var(--marigold))]/10 p-4" data-testid="prompt-sign-in">
      <div className="flex items-start gap-3">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="text-sm">
          <p className="font-medium">Sign in to {action}.</p>
          <p className="mt-0.5 text-muted-foreground">Your conversation, cart and comparisons carry over after you sign in.</p>
          <div className="mt-3 flex gap-2">
            <Link href="/sign-in" className="press rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground" data-testid="link-sign-in-prompt">Sign in</Link>
            <Link href="/sign-up" className="press rounded-full border px-4 py-1.5 text-xs font-semibold" data-testid="link-sign-up-prompt">Create account</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PageHead({ kicker, title, children }: { kicker: string; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="rise mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">{kicker}</p>
        <h1 className="font-display mt-2 text-4xl font-bold leading-[0.95] md:text-5xl">{title}</h1>
      </div>
      {children}
    </header>
  );
}

export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-muted ${className}`} />;
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-sm" data-testid="status-error">
      <p className="font-medium text-destructive">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="press mt-3 rounded-full border border-destructive/40 px-4 py-1.5 text-xs font-semibold text-destructive" data-testid="button-retry">
          Try again
        </button>
      )}
    </div>
  );
}
