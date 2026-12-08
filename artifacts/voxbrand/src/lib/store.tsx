import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Product } from "@workspace/api-client-react";

type CartStep = "cart" | "checkout";

interface VoxState {
  brandId: string;
  setBrandId: (id: string) => void;
  conversationId: string;
  setConversationId: (id: string) => void;
  openConversation: (brandId: string, conversationId: string) => void;
  theme: "light" | "dark";
  toggleTheme: () => void;
  cartOpen: boolean;
  cartStep: CartStep;
  openCart: (step?: CartStep) => void;
  closeCart: () => void;
  product: Product | null;
  viewProduct: (p: Product | null) => void;
  compare: Product[];
  toggleCompare: (p: Product) => boolean;
  clearCompare: () => void;
}

const Ctx = createContext<VoxState | null>(null);
const read = (k: string, d = "") => {
  try {
    return localStorage.getItem(k) ?? d;
  } catch {
    return d;
  }
};
const write = (k: string, v: string) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch {
    /* storage unavailable */
  }
};

export function VoxProvider({ children }: { children: ReactNode }) {
  const [brandId, setBrand] = useState(() => read("vox.brand", "amazon"));
  const [conversationId, setConv] = useState(() => read("vox.conversation"));
  const [theme, setTheme] = useState<"light" | "dark">(() => (read("vox.theme", "light") === "dark" ? "dark" : "light"));
  const [cartOpen, setCartOpen] = useState(false);
  const [cartStep, setCartStep] = useState<CartStep>("cart");
  const [product, viewProduct] = useState<Product | null>(null);
  const [compare, setCompare] = useState<Product[]>([]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    write("vox.theme", theme);
  }, [theme]);

  const setConversationId = useCallback((id: string) => {
    setConv(id);
    write("vox.conversation", id);
  }, []);
  const setBrandId = useCallback(
    (id: string) => {
      setBrand((prev) => {
        if (prev !== id) {
          setConv("");
          write("vox.conversation", "");
          setCompare([]);
        }
        return id;
      });
      write("vox.brand", id);
    },
    [],
  );
  const openConversation = useCallback((b: string, c: string) => {
    setBrand(b);
    write("vox.brand", b);
    setConv(c);
    write("vox.conversation", c);
  }, []);

  const toggleCompare = useCallback((p: Product) => {
    let ok = true;
    setCompare((list) => {
      if (list.some((x) => x.id === p.id)) return list.filter((x) => x.id !== p.id);
      if (list.length >= 3) {
        ok = false;
        return list;
      }
      return [...list, p];
    });
    return ok;
  }, []);

  const value = useMemo<VoxState>(
    () => ({
      brandId,
      setBrandId,
      conversationId,
      setConversationId,
      openConversation,
      theme,
      toggleTheme: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
      cartOpen,
      cartStep,
      openCart: (step = "cart") => {
        setCartStep(step);
        setCartOpen(true);
      },
      closeCart: () => setCartOpen(false),
      product,
      viewProduct,
      compare,
      toggleCompare,
      clearCompare: () => setCompare([]),
    }),
    [brandId, setBrandId, conversationId, setConversationId, openConversation, theme, cartOpen, cartStep, product, compare, toggleCompare],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useVox() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVox outside provider");
  return c;
}
