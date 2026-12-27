"use client";
import { useSyncExternalStore } from "react";
import type { CartItem, Product } from "@/lib/types";

export type CartState = { items: CartItem[]; fulfilment: "delivery" | "collection"; suburb: string; promo: string };
const EMPTY: CartState = { items: [], fulfilment: "delivery", suburb: "", promo: "" };
let state = EMPTY, loaded: string | null = null;
const listeners = new Set<() => void>();
const keyFor = (loc: string) => `s411-cart-v1-${loc}`;

const read = (loc: string): CartState => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(keyFor(loc)) ?? "{}") }; } catch { return EMPTY; } };
const commit = (next: CartState) => { state = next; try { localStorage.setItem(keyFor(loaded!), JSON.stringify(next)); } catch { /* Private mode: the cart lasts for this visit. */ } listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => { if (loaded && e.key === keyFor(loaded)) { state = read(loaded); listeners.forEach((x) => x()); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
};
/** Each location has its own cart, because menus and stock differ. */
export function useCart(locationId: string) {
  const snapshot = () => { if (loaded !== locationId) { loaded = locationId; state = read(locationId); } return state; };
  const s = useSyncExternalStore<CartState | null>(subscribe, snapshot, () => null);
  const cart = s ?? EMPTY;
  return { ...cart, ready: s !== null, count: cart.items.reduce((n, i) => n + i.quantity, 0), subtotal: cart.items.reduce((n, i) => n + i.quantity * i.unitCents, 0) };
}
export const itemKey = (productId: string, optionIds: string[], note: string) => [productId, ...[...optionIds].sort(), note.trim()].join("|");
export function makeItem(p: Product, quantity: number, optionIds: string[], note: string): CartItem {
  const chosen = p.groups.flatMap((g) => g.options).filter((o) => optionIds.includes(o.id));
  return { key: itemKey(p.id, optionIds, note), productId: p.id, slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, quantity, optionIds, optionLabels: chosen.map((o) => o.name), unitCents: p.effective_cents + chosen.reduce((n, o) => n + o.price_cents, 0), note: note.trim() };
}
export const cartActions = {
  add(item: CartItem, replaceKey?: string) {
    const items = state.items.filter((i) => i.key !== replaceKey), same = items.find((i) => i.key === item.key);
    commit({ ...state, items: same ? items.map((i) => (i === same ? { ...item, quantity: Math.min(50, i.quantity + item.quantity) } : i)) : [...items, item] });
  },
  quantity(key: string, q: number) { commit({ ...state, items: q < 1 ? state.items.filter((i) => i.key !== key) : state.items.map((i) => (i.key === key ? { ...i, quantity: Math.min(50, q) } : i)) }); },
  set(patch: Partial<Omit<CartState, "items">>) { commit({ ...state, ...patch }); },
  clear() { commit({ ...EMPTY, fulfilment: state.fulfilment, suburb: state.suburb }); },
};
