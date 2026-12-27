"use client";
import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";
import { rand } from "@/lib/format";
import type { Zone } from "@/lib/types";
import { Stepper } from "./bits";
import { cartActions, useCart } from "./cart-store";
import { FulfilmentPicker, PromoBox, Totals } from "./summary";
import { useQuote } from "./use-quote";

export function CartView({ locationId, zones, delivery, collection }: { locationId: string; zones: Zone[]; delivery: boolean; collection: boolean }) {
  const c = useCart(locationId), { quote: q, error, loading } = useQuote(locationId, c);
  if (!c.ready) return <div className="min-h-[50vh]" aria-busy />;
  if (!c.items.length) return <div className="py-10"><p className="text-lg">Your cart is empty.</p><Link href="/menu" className="btn btn-main mt-5">See the menu</Link></div>;
  const general = q?.errors.filter((e) => e.index === undefined && !["promo", "suburb_required"].includes(e.code)) ?? [], itemErrors = q?.errors.some((e) => e.index !== undefined);
  return <div className="grid gap-x-14 gap-y-10 pt-6 lg:grid-cols-[1.5fr_1fr]"><ul className="self-start border-b-8 border-t border-b-ink border-t-line">{c.items.map((i, n) => { const bad = q?.errors.filter((e) => e.index === n) ?? [], line = q?.lines[n];
    return <li key={i.key} className="grid grid-cols-[5rem_1fr_auto] gap-x-4 border-b border-line py-4 last:border-0"><div className="relative aspect-square size-20 bg-yolk">{i.image && <Image src={i.image} alt="" fill sizes="80px" className="object-cover" />}</div>
      <div className="min-w-0"><h2 className="text-lg tracking-normal"><Link href={`/menu/${i.slug}`} className="hover:underline">{i.name}</Link></h2>{i.optionLabels.length > 0 && <p className="text-sm">{i.optionLabels.join(", ")}</p>}{i.note && <p className="text-sm text-ink-soft">&ldquo;{i.note}&rdquo;</p>}
        <Link href={`/menu/${i.slug}?edit=${encodeURIComponent(i.key)}`} className="link text-sm">Edit</Link>{bad.map((b) => <p key={b.message} className="mt-1 font-semibold text-chilli" role="alert">{b.message}</p>)}
        <div className="mt-3"><Stepper value={i.quantity} min={0} onChange={(v) => cartActions.quantity(i.key, v)} label={`Quantity of ${i.name}`} /></div></div>
      <div className="flex flex-col items-end justify-between"><span className="font-bold tabular-nums">{rand(line?.line_total_cents ?? i.unitCents * i.quantity)}</span><button className="grid size-11 place-items-center" onClick={() => cartActions.quantity(i.key, 0)} aria-label={`Remove ${i.name}`}><X size={20} /></button></div></li>; })}</ul>
    <section aria-label="Order summary" className="space-y-6"><FulfilmentPicker c={c} zones={zones} delivery={delivery} collection={collection} /><PromoBox key={c.promo} promo={c.promo} q={q} />
      <div className={loading ? "opacity-60" : ""} aria-live="polite"><Totals q={q} fulfilment={c.fulfilment} /></div>
      {error && <p className="notice notice-bad" role="alert">{error}</p>}{general.map((e) => <p key={e.message} className="notice notice-bad" role="alert">{e.message}</p>)}
      <div>{itemErrors || general.length || error ? <button className="btn btn-main w-full" disabled>{itemErrors ? "Fix the items above to continue" : "Checkout is not available"}</button> : <Link href="/checkout" className="btn btn-main min-h-14 w-full text-lg">Go to checkout</Link>}<p className="mt-3 text-center"><Link className="link" href="/menu">Add more items</Link></p></div></section></div>;
}
