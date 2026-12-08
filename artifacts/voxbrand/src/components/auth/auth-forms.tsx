import React, { useState, useEffect } from "react";
import { Link } from "wouter";

interface AuthProps {
  mode: "sign-in" | "sign-up";
}

export function AuthForm({ mode }: AuthProps) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);

  // Listen for popup OAuth messages from Google & GitHub across all channels
  useEffect(() => {
    const handleAuth = (user: any) => {
      if (!user) return;
      localStorage.setItem("vox_user_session", JSON.stringify(user));
      window.location.href = "/";
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "VOX_AUTH_SUCCESS" && event.data.user) {
        handleAuth(event.data.user);
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("vox_auth_channel");
      bc.onmessage = (event) => {
        if (event.data?.type === "VOX_AUTH_SUCCESS" && event.data.user) {
          handleAuth(event.data.user);
        }
      };
    } catch {}

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "vox_auth_timestamp" || event.key === "vox_user_session") {
        const raw = localStorage.getItem("vox_user_session");
        if (raw) {
          try {
            handleAuth(JSON.parse(raw));
          } catch {}
        }
      }
    };

    window.addEventListener("message", handleMessage);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener("message", handleMessage);
      window.removeEventListener("storage", handleStorage);
      try {
        bc?.close();
      } catch {}
    };
  }, []);

  // Real OAuth Popup handler
  const handleOAuthPopup = (provider: "google" | "github" | "apple") => {
    if (provider === "apple") {
      // Direct Apple simulation
      handleDirectLogin("apple");
      return;
    }

    setLoadingProvider(provider);
    const width = 540;
    const height = 660;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      `/api/auth/${provider}`,
      `${provider}_oauth_popup`,
      `width=${width},height=${height},left=${left},top=${top},status=0,toolbar=0,menubar=0,location=1`
    );

    const checkTimer = setInterval(() => {
      // Actively poll /api/auth/me while the popup is open
      fetch("/api/auth/me")
        .then((r) => r.json())
        .then((data) => {
          if (data.user) {
            clearInterval(checkTimer);
            try {
              if (popup && !popup.closed) {
                popup.close();
              }
            } catch {}
            localStorage.setItem("vox_user_session", JSON.stringify(data.user));
            window.location.href = "/";
          }
        })
        .catch(() => {});

      if (!popup || popup.closed) {
        clearInterval(checkTimer);
        setLoadingProvider(null);
      }
    }, 700);
  };

  const handleDirectLogin = async (provider: "google" | "github" | "apple" | "email") => {
    setLoadingProvider(provider);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          email: email.trim() || undefined,
          name: name.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.user) {
        localStorage.setItem("vox_user_session", JSON.stringify(data.user));
        window.location.href = "/";
      }
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    await handleDirectLogin("email");
  };

  return (
    <div className="w-full max-w-md space-y-6 rounded-3xl border border-border/80 bg-card p-7 shadow-xl shadow-foreground/5 md:p-8">
      <div className="space-y-1.5 text-center">
        <h2 className="font-display text-2xl font-bold tracking-tight text-card-foreground">
          {mode === "sign-in" ? "Sign in to VoxBrand" : "Create your VoxBrand account"}
        </h2>
        <p className="text-xs text-muted-foreground">
          {mode === "sign-in"
            ? "Connect your account for voice planning and daily budget tracking"
            : "Get started with your personal AI browser assistant"}
        </p>
      </div>

      {/* Social OAuth Buttons */}
      <div className="space-y-2.5">
        {/* Google Real OAuth Button */}
        <button
          type="button"
          onClick={() => handleOAuthPopup("google")}
          disabled={!!loadingProvider}
          className="press flex w-full items-center justify-center gap-3 rounded-2xl border border-border/80 bg-background px-4 py-3 text-sm font-semibold text-foreground shadow-sm transition hover:border-primary/50 hover:bg-muted/30 disabled:opacity-60"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          {loadingProvider === "google" ? "Opening Google Sign-In..." : "Continue with Google"}
        </button>

        {/* GitHub Real OAuth Button */}
        <button
          type="button"
          onClick={() => handleOAuthPopup("github")}
          disabled={!!loadingProvider}
          className="press flex w-full items-center justify-center gap-3 rounded-2xl border border-border/80 bg-background px-4 py-3 text-sm font-semibold text-foreground shadow-sm transition hover:border-primary/50 hover:bg-muted/30 disabled:opacity-60"
        >
          <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
            />
          </svg>
          {loadingProvider === "github" ? "Opening GitHub OAuth..." : "Continue with GitHub"}
        </button>

        {/* Apple Button */}
        <button
          type="button"
          onClick={() => handleOAuthPopup("apple")}
          disabled={!!loadingProvider}
          className="press flex w-full items-center justify-center gap-3 rounded-2xl border border-border/80 bg-background px-4 py-3 text-sm font-semibold text-foreground shadow-sm transition hover:border-primary/50 hover:bg-muted/30 disabled:opacity-60"
        >
          <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.63-.79 1.06-1.88.94-2.98-.94.04-2.03.63-2.68 1.41-.57.68-1.08 1.79-.95 2.87 1.04.08 2.09-.54 2.69-1.3" />
          </svg>
          {loadingProvider === "apple" ? "Connecting to Apple..." : "Continue with Apple"}
        </button>
      </div>

      {/* Divider */}
      <div className="relative flex items-center justify-center">
        <div className="w-full border-t border-border/80" />
        <span className="absolute bg-card px-3 text-[11px] uppercase tracking-wider text-muted-foreground">
          or with email
        </span>
      </div>

      {/* Email Form */}
      <form onSubmit={handleEmailSubmit} className="space-y-3.5">
        {mode === "sign-up" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-foreground">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sriram Venkat"
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary"
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-foreground">Email address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-foreground">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary"
          />
        </div>

        <button
          type="submit"
          disabled={!email.trim() || !!loadingProvider}
          className="press mt-2 w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-primary-foreground shadow transition hover:opacity-95 disabled:opacity-40"
        >
          {loadingProvider === "email"
            ? "Signing in..."
            : mode === "sign-in"
            ? "Sign In"
            : "Create Account"}
        </button>
      </form>

      {/* Mode toggle */}
      <div className="text-center text-xs text-muted-foreground">
        {mode === "sign-in" ? (
          <p>
            Don't have an account?{" "}
            <Link href="/sign-up" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
        ) : (
          <p>
            Already have an account?{" "}
            <Link href="/sign-in" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
