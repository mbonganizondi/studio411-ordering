"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { rand } from "@/lib/format";
import type { Product } from "@/lib/types";
import { Stepper } from "./bits";
import { cartActions, makeItem, useCart } from "./cart-store";

export function ProductForm({ p, locationId }: { p: Product; locationId: string }) {
  const cart = useCart(locationId), editKey = useSearchParams().get("edit"), editing = cart.items.find((i) => i.key === editKey);
  return cart.ready ? <Form key={editing?.key ?? "new"} p={p} editing={editing} /> : <div className="h-64" aria-busy />;
}
function Form({ p, editing }: { p: Product; editing?: ReturnType<typeof makeItem> }) {
  const router = useRouter(), valid = new Set(p.groups.flatMap((g) => g.options.filter((o) => o.available).map((o) => o.id)));
  const [ids, setIds] = useState<string[]>(editing?.optionIds.filter((i) => valid.has(i)) ?? p.groups.filter((g) => g.min === 1 && g.max === 1).flatMap((g) => g.options.find((o) => o.available)?.id ?? []));
  const [qty, setQty] = useState(editing?.quantity ?? 1), [note, setNote] = useState(editing?.note ?? "");
  const item = makeItem(p, qty, ids, note), missing = p.groups.find((g) => g.options.filter((o) => ids.includes(o.id)).length < g.min);
  return <form onSubmit={(e) => { e.preventDefault(); cartActions.add(item, editing?.key); router.push("/cart"); }}>
    {p.groups.map((g) => { const chosen = g.options.filter((o) => ids.includes(o.id)), single = g.max === 1 && g.min === 1, full = chosen.length >= g.max;
      return <fieldset key={g.id} className="border-t border-line py-5"><legend className="float-left mb-2 w-full"><span className="text-lg font-bold">{g.name}</span> <span className="hint">{single ? "Choose one" : g.min ? `Choose ${g.min} to ${g.max}` : `Optional, up to ${g.max}`}</span></legend>
        <div className="clear-both">{g.options.map((o) => { const on = ids.includes(o.id), off = !o.available || (!on && !single && full);
          return <label key={o.id} className={`flex min-h-12 items-center gap-3 border-b border-line/70 py-1 last:border-0 ${off ? "opacity-50" : ""}`}><input type={single ? "radio" : "checkbox"} name={g.id} className="size-5 accent-ink" checked={on} disabled={off} onChange={() => setIds(single ? [...ids.filter((i) => !g.options.some((x) => x.id === i)), o.id] : on ? ids.filter((i) => i !== o.id) : [...ids, o.id])} />
            <span className="flex-1">{o.name}{!o.available && " (not available)"}</span><span className="tabular-nums">{o.price_cents ? `+${rand(o.price_cents)}` : ""}</span></label>; })}</div></fieldset>; })}
    <div className="border-t border-line py-5"><label className="label" htmlFor="note">Note for the kitchen</label><textarea id="note" className="field" rows={2} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="No onion, dressing on the side" /><p className="hint mt-1">For a serious allergy, contact us before you order.</p></div>
    <div className="flex flex-wrap items-center gap-4"><Stepper value={qty} onChange={setQty} label="Quantity" /><button className="btn btn-main min-w-56 flex-1" disabled={p.sold_out || !!missing}>{p.sold_out ? "Sold out" : missing ? `Choose ${missing.name.toLowerCase()}` : `${editing ? "Update cart" : "Add to cart"}, ${rand(item.unitCents * qty)}`}</button></div>
  </form>;
}
