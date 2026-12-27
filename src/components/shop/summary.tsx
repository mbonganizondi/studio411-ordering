"use client";
import { useState } from "react";
import { rand } from "@/lib/format";
import type { Quote, Zone } from "@/lib/types";
import { cartActions, type CartState } from "./cart-store";

export function Totals({ q, fulfilment }: { q: Quote | null; fulfilment: string }) {
  if (!q) return <p className="py-4 text-ink-soft" role="status">Working out your total</p>;
  const row = (a: string, b: string, k = "") => <div className={`flex justify-between gap-4 ${k}`}><dt>{a}</dt><dd className="tabular-nums">{b}</dd></div>;
  return <dl className="space-y-1.5">{row("Subtotal", rand(q.subtotal_cents))}{q.promo && row(q.promo.code ? `Code ${q.promo.code}` : q.promo.name, `-${rand(q.discount_cents)}`, "text-leaf font-semibold")}
    {fulfilment === "delivery" ? row("Delivery", q.zone ? (q.delivery_fee_cents ? rand(q.delivery_fee_cents) : "Free") : "Choose suburb") : row("Collection", "Free")}{row("Total", rand(q.total_cents), "border-t-2 border-ink pt-2 mt-2 text-xl font-bold")}
    {q.zone?.free_over_cents && q.delivery_fee_cents > 0 && q.subtotal_cents < q.zone.free_over_cents ? <p className="hint">Spend {rand(q.zone.free_over_cents - q.subtotal_cents)} more for free delivery.</p> : null}</dl>;
}
export function FulfilmentPicker({ c, zones, delivery, collection }: { c: CartState; zones: Zone[]; delivery: boolean; collection: boolean }) {
  const suburbs = [...new Set(zones.flatMap((z) => z.suburbs))].sort();
  const opt = (v: "delivery" | "collection", t: string, on: boolean) => <label className={`flex min-h-13 flex-1 items-center justify-center gap-2 rounded-sm border-2 px-3 font-bold has-focus-visible:outline-3 has-focus-visible:outline-offset-2 ${c.fulfilment === v ? "border-ink bg-ink text-white" : "border-ink bg-white"} ${on ? "" : "cursor-not-allowed opacity-45"}`}><input type="radio" name="fulfilment" value={v} className="sr-only" checked={c.fulfilment === v} disabled={!on} onChange={() => cartActions.set({ fulfilment: v })} />{t}</label>;
  return <fieldset><legend className="sr-only">Delivery or collection</legend><div className="flex gap-2">{opt("delivery", "Delivery", delivery)}{opt("collection", "Collection", collection)}</div>
    {c.fulfilment === "delivery" && <div className="mt-4"><label className="label" htmlFor="suburb">Suburb</label><select id="suburb" className="field" value={c.suburb} onChange={(e) => cartActions.set({ suburb: e.target.value })}><option value="">Choose your suburb</option>{suburbs.map((s) => <option key={s}>{s}</option>)}</select><p className="hint mt-1">Not listed? We don&apos;t deliver there yet, but you can collect.</p></div>}</fieldset>;
}
export function PromoBox({ promo, q }: { promo: string; q: Quote | null }) {
  const [v, setV] = useState(promo), bad = q?.errors.find((e) => e.code === "promo");
  return <form onSubmit={(e) => { e.preventDefault(); cartActions.set({ promo: v.trim().toUpperCase() }); }}><label className="label" htmlFor="promo">Promo code</label>
    <div className="flex gap-2"><input id="promo" className="field uppercase" value={v} onChange={(e) => setV(e.target.value)} maxLength={24} autoComplete="off" aria-invalid={!!bad} aria-describedby="promo-msg" />{promo ? <button type="button" className="btn btn-line" onClick={() => { setV(""); cartActions.set({ promo: "" }); }}>Remove</button> : <button className="btn btn-line">Apply</button>}</div>
    <p id="promo-msg" aria-live="polite" className={`mt-1 text-sm ${bad ? "text-chilli" : "text-leaf"}`}>{bad?.message ?? (promo && q?.promo?.code === promo ? `${q.promo.name} applied.` : "")}</p></form>;
}
