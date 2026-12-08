import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from "react";
import { useLocation } from "wouter";

export interface User {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  imageUrl: string;
  primaryEmailAddress: { emailAddress: string };
  provider: "google" | "github" | "apple" | "email" | "guest";
}

interface AuthContextType {
  user: User | null;
  isSignedIn: boolean;
  isLoaded: boolean;
  login: (provider: "google" | "github" | "apple" | "email", customData?: { email?: string; name?: string }) => Promise<void>;
  signOut: (options?: { redirectUrl?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isSignedIn: false,
  isLoaded: false,
  login: async () => {},
  signOut: async () => {},
});

const STORAGE_KEY = "vox_user_session";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [, setLocation] = useLocation();

  useEffect(() => {
    // Check localStorage first for instant load
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.id) {
          setUser(parsed);
          setIsLoaded(true);
        }
      } catch {}
    }

    // Verify with backend
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => {
        if (data.user) {
          const u: User = {
            id: data.user.id,
            fullName: data.user.fullName,
            firstName: data.user.firstName,
            lastName: data.user.lastName,
            imageUrl: data.user.imageUrl,
            primaryEmailAddress: { emailAddress: data.user.email },
            provider: data.user.provider || "google",
          };
          setUser(u);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
        } else if (!saved) {
          setUser(null);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoaded(true));

    // Listen for cross-tab auth updates
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("vox_auth_channel");
      bc.onmessage = (event) => {
        if (event.data?.type === "VOX_AUTH_SUCCESS" && event.data.user) {
          const d = event.data.user;
          const u: User = {
            id: d.id,
            fullName: d.fullName,
            firstName: d.firstName,
            lastName: d.lastName,
            imageUrl: d.imageUrl,
            primaryEmailAddress: { emailAddress: d.email },
            provider: d.provider || "google",
          };
          setUser(u);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
        }
      };
    } catch {}

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          setUser(JSON.parse(event.newValue));
        } catch {}
      }
    };
    window.addEventListener("storage", handleStorage);

    return () => {
      try {
        bc?.close();
      } catch {}
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const login = useCallback(
    async (provider: "google" | "github" | "apple" | "email", customData?: { email?: string; name?: string }) => {
      let defaultName = "Sriram Venkat";
      let defaultEmail = "sriram@gmail.com";
      let defaultAvatar = "https://lh3.googleusercontent.com/a/default-user=s96-c";

      if (provider === "github") {
        defaultName = "sriram-dev";
        defaultEmail = "sriram@github.com";
        defaultAvatar = "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png";
      } else if (provider === "apple") {
        defaultName = "Sriram Apple";
        defaultEmail = "sriram@privaterelay.appleid.com";
        defaultAvatar = "https://api.dicebear.com/7.x/bottts/svg?seed=apple-user";
      }

      const payload = {
        provider,
        email: customData?.email?.trim() || defaultEmail,
        name: customData?.name?.trim() || defaultName,
        avatar: defaultAvatar,
      };

      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.user) {
          const u: User = {
            id: data.user.id,
            fullName: data.user.fullName,
            firstName: data.user.firstName,
            lastName: data.user.lastName,
            imageUrl: data.user.imageUrl,
            primaryEmailAddress: { emailAddress: data.user.email },
            provider: data.user.provider || provider,
          };
          setUser(u);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
          setLocation("/");
        }
      } catch (err) {
        console.error("Login failed:", err);
      }
    },
    [setLocation]
  );

  const signOut = useCallback(
    async (options?: { redirectUrl?: string }) => {
      setUser(null);
      localStorage.removeItem(STORAGE_KEY);
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } catch {}
      if (options?.redirectUrl) {
        setLocation(options.redirectUrl);
      } else {
        setLocation("/");
      }
    },
    [setLocation]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isSignedIn: !!user,
        isLoaded,
        login,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useUser() {
  const { user, isSignedIn, isLoaded } = useContext(AuthContext);
  return { user, isSignedIn, isLoaded };
}

export function useClerk() {
  const { signOut } = useContext(AuthContext);
  return {
    signOut,
    openSignIn: () => {},
    openSignUp: () => {},
  };
}

export function Show({ when, children }: { when: "signed-in" | "signed-out"; children: ReactNode }) {
  const { isSignedIn, isLoaded } = useUser();
  if (!isLoaded) return null;
  if (when === "signed-in" && isSignedIn) return <>{children}</>;
  if (when === "signed-out" && !isSignedIn) return <>{children}</>;
  return null;
}

