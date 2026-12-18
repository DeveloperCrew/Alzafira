"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { type TableMenu, type MenuItem } from "../../lib/menu";

export type CartLine = {
  key: string;
  itemId: string;
  sizeId?: string;
  extraIds: string[];
  note: string;
  qty: number;
};

type Ctx = {
  menu: TableMenu;
  itemById: (id: string) => MenuItem;
  service: number;
  discount: number;
  lines: CartLine[];
  addLine: (l: Omit<CartLine, "key">) => void;
  inc: (key: string) => void;
  dec: (key: string) => void;
  clear: () => void;
  qtyForItem: (itemId: string) => number;
  lastLineKeyForItem: (itemId: string) => string | undefined;
  unitPrice: (l: CartLine) => number;
  lineLabel: (l: CartLine) => string;
  count: number;
  subtotal: number;
  gst: number;
  total: number;
};

const CartCtx = createContext<Ctx | null>(null);
/** Parse a saved cart and drop anything that no longer matches the menu (renamed / removed dishes, bad data). */
function sanitize(raw: unknown, MENU: MenuItem[]): CartLine[] {
  if (!Array.isArray(raw)) return [];
  const out: CartLine[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const l = r as Partial<CartLine>;
    const item = MENU.find((m) => m.id === l.itemId);
    if (!item || typeof l.key !== "string" || typeof l.qty !== "number" || !Number.isFinite(l.qty) || l.qty < 1) continue;
    if (l.sizeId !== undefined && !item.sizes?.some((s) => s.id === l.sizeId)) continue;
    const extraIds = Array.isArray(l.extraIds) ? l.extraIds.filter((id): id is string => typeof id === "string" && !!item.extras?.some((e) => e.id === id)) : [];
    out.push({ key: l.key, itemId: item.id, sizeId: l.sizeId, extraIds, note: typeof l.note === "string" ? l.note.slice(0, 120) : "", qty: Math.min(50, Math.floor(l.qty)) });
  }
  return out;
}

export function CartProvider({ children, menu }: { children: ReactNode; menu: TableMenu }) {
  const STORAGE_KEY = 'az-cart-' + menu.topic + '-' + menu.tableId;
  const itemById = useCallback((id: string) => menu.items.find(item => item.id === id)!, [menu]);
  const [savedLines, setLines] = useState<CartLine[]>([]);
  const lines = useMemo(() => sanitize(savedLines, menu.items), [savedLines, menu.items]);
  const [hydrated, setHydrated] = useState(false);

  // Restore the cart after mount (not during render, so server and client HTML match).
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) setLines(sanitize(JSON.parse(saved), menu.items));
    } catch { /* storage blocked or corrupt – start with an empty cart */ }
    setHydrated(true);
  }, [menu, STORAGE_KEY]);

  useEffect(() => {
    if (!hydrated) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines)); } catch { /* ignore */ }
  }, [lines, hydrated, STORAGE_KEY]);

  const unitPrice = useCallback((l: CartLine) => {
    const it = itemById(l.itemId);
    const size = it.sizes?.find((s) => s.id === l.sizeId);
    const extras = (it.extras ?? []).filter((e) => l.extraIds.includes(e.id));
    return (size?.price ?? it.price) + extras.reduce((a, e) => a + e.price, 0);
  }, [itemById]);

  const lineLabel = useCallback((l: CartLine) => {
    const it = itemById(l.itemId);
    const parts: string[] = [];
    const size = it.sizes?.find((s) => s.id === l.sizeId);
    if (size) parts.push(size.label);
    (it.extras ?? []).filter((e) => l.extraIds.includes(e.id)).forEach((e) => parts.push(e.label));
    if (l.note) parts.push(`“${l.note}”`);
    return parts.join(" · ");
  }, [itemById]);

  const addLine: Ctx["addLine"] = useCallback((l) => {
    const key = [l.itemId, l.sizeId ?? "", [...l.extraIds].sort().join("+"), l.note].join("|");
    setLines((prev) => {
      const hit = prev.find((p) => p.key === key);
      if (hit) return prev.map((p) => (p.key === key ? { ...p, qty: Math.min(50, p.qty + l.qty) } : p));
      return [...prev, { ...l, key }];
    });
  }, []);

  const inc = useCallback((key: string) => setLines((p) => p.map((l) => (l.key === key ? { ...l, qty: Math.min(50, l.qty + 1) } : l))), []);
  const dec = useCallback(
    (key: string) => setLines((p) => p.flatMap((l) => (l.key !== key ? [l] : l.qty <= 1 ? [] : [{ ...l, qty: l.qty - 1 }]))),
    []
  );
  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<Ctx>(() => {
    const subtotal = lines.reduce((a, l) => a + unitPrice(l) * l.qty, 0);
    const round = (value: number) => Math.round(value * 100 + 1e-8) / 100;
    const discount = round(subtotal * menu.discountRate);
    const service = round((subtotal - discount) * menu.serviceRate + menu.serviceRemainder);
    const gst = round((subtotal - discount + service) * menu.gstRate + menu.taxRemainder);
    return {
      lines, addLine, inc, dec, clear, unitPrice, lineLabel,
      qtyForItem: (id) => lines.filter((l) => l.itemId === id).reduce((a, l) => a + l.qty, 0),
      lastLineKeyForItem: (id) => [...lines].reverse().find((l) => l.itemId === id)?.key,
      count: lines.reduce((a, l) => a + l.qty, 0),
      menu, itemById, subtotal, gst, service, discount, total: Math.round((subtotal - discount + service + gst) * 100) / 100,
    };
  }, [lines, addLine, inc, dec, clear, unitPrice, lineLabel, menu, itemById]);

  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export const useCart = () => {
  const c = useContext(CartCtx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
};
