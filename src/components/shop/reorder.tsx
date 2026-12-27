"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OrderItem, Product } from "@/lib/types";
import { cartActions, makeItem, useCart } from "./cart-store";
/** Puts a past order back in the cart at today's prices, skipping anything no longer sold. */
export function Reorder({ items, products, locationId }: { items: OrderItem[]; products: Product[]; locationId: string }) {
  useCart(locationId); const router = useRouter(), [msg, setMsg] = useState("");
  return <div><button className="btn btn-yolk btn-sm" onClick={() => { let n = 0; for (const i of items) { const p = products.find((x) => x.id === i.product_id && !x.sold_out); if (!p) continue; const ok = p.groups.flatMap((g) => g.options.filter((o) => o.available)).map((o) => o.id); cartActions.add(makeItem(p, i.quantity, i.options.map((o) => o.option_id ?? "").filter((id) => ok.includes(id)), i.note ?? "")); n++; } if (n) router.push("/cart"); else setMsg("None of these items are available today."); }}>Order again</button>{msg && <p className="mt-2 text-sm text-chilli" role="alert">{msg}</p>}</div>;
}
