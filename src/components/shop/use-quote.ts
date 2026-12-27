"use client";
import { useEffect, useState } from "react";
import type { Quote } from "@/lib/types";
import type { CartState } from "./cart-store";
/** Asks the server to price the cart. The browser never works out a total itself. */
export function useQuote(locationId: string, c: CartState & { ready: boolean }) {
  const [r, setR] = useState<{ quote: Quote | null; error: string; key: string }>({ quote: null, error: "", key: "" });
  const [again, setAgain] = useState(0);
  const body = JSON.stringify({ location_id: locationId, fulfilment: c.fulfilment, suburb: c.fulfilment === "delivery" ? c.suburb || null : null, promo_code: c.promo || null, items: c.items.map((i) => ({ product_id: i.productId, quantity: i.quantity, option_ids: i.optionIds, note: i.note || null })) });
  const empty = !c.ready || !c.items.length;
  useEffect(() => {
    if (empty) return; const ac = new AbortController();
    const t = setTimeout(async () => { try { const res = await fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body, signal: ac.signal }), j = await res.json(); setR(res.ok ? { quote: j, error: "", key: body } : { quote: null, error: j.error, key: body }); } catch (e) { if (!ac.signal.aborted) setR({ quote: null, error: "We can't reach the kitchen. Check your connection.", key: body }); } }, 180);
    return () => { clearTimeout(t); ac.abort(); };
  }, [body, empty, again]);
  return { quote: empty ? null : r.quote, error: r.key === body ? r.error : "", loading: !empty && r.key !== body, refresh: () => { setR((x) => ({ ...x, key: "" })); setAgain((n) => n + 1); }, setQuote: (q: Quote) => setR({ quote: q, error: "", key: body }) };
}
