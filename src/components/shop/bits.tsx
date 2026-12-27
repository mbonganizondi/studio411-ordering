"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Check, Heart, Minus, Plus, ShoppingBag } from "lucide-react";
import { rand } from "@/lib/format";
import type { Product } from "@/lib/types";
import { cartActions, makeItem, useCart } from "./cart-store";
import { chooseLocation, toggleFavourite } from "@/app/(shop)/actions";

export function CartLink({ locationId }: { locationId: string }) {
  const { count } = useCart(locationId);
  return <Link href="/cart" className="btn btn-yolk btn-sm px-3 sm:px-4" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`}><ShoppingBag size={18} aria-hidden /> <span className={`tabular-nums ${count ? "" : "hidden sm:inline"}`}>{count || "Cart"}</span></Link>;
}
/** Phone only: keeps the way to checkout in thumb reach. */
export function StickyCart({ locationId }: { locationId: string }) {
  const { count, subtotal } = useCart(locationId), path = usePathname();
  if (!count || /^\/(cart|checkout|pay|order)/.test(path)) return null;
  return <div className="sticky bottom-0 z-30 bg-ink px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden">
    <Link href="/cart" className="btn btn-yolk w-full justify-between"><span>View cart ({count})</span><span>{rand(subtotal)}</span></Link></div>;
}
export function Stepper({ value, onChange, min = 1, label }: { value: number; onChange: (n: number) => void; min?: number; label: string }) {
  return <div className="inline-flex items-center rounded-sm border-2 border-ink bg-white" role="group" aria-label={label}>
    <button type="button" className="grid size-11 place-items-center disabled:opacity-35" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label="One less"><Minus size={18} /></button>
    <span className="w-8 text-center font-bold tabular-nums" aria-live="polite">{value}</span>
    <button type="button" className="grid size-11 place-items-center disabled:opacity-35" disabled={value >= 50} onClick={() => onChange(value + 1)} aria-label="One more"><Plus size={18} /></button></div>;
}
export function AddButton({ product: p, locationId }: { product: Product; locationId: string }) {
  useCart(locationId);
  const [done, setDone] = useState(false);
  useEffect(() => { if (done) { const t = setTimeout(() => setDone(false), 1600); return () => clearTimeout(t); } }, [done]);
  if (p.sold_out) return <span className="tag bg-chilli-soft text-chilli">Sold out</span>;
  if (p.groups.some((g) => g.min > 0)) return <Link href={`/menu/${p.slug}`} className="btn btn-line btn-sm relative z-10" aria-label={`Choose options for ${p.name}`}>Choose</Link>;
  return <button type="button" className={`btn btn-sm relative z-10 ${done ? "bg-leaf text-white" : "btn-yolk"}`} onClick={() => { cartActions.add(makeItem(p, 1, [], "")); setDone(true); }} aria-label={`Add ${p.name} to cart`}>
    {done ? <><Check size={17} aria-hidden /> Added</> : <><Plus size={17} aria-hidden /> Add</>}</button>;
}
export function Price({ p, className = "" }: { p: Product; className?: string }) {
  const special = p.effective_cents < p.price_cents, from = p.groups.some((g) => g.min > 0 && g.options.some((o) => o.price_cents > 0));
  return <span className={`font-bold tabular-nums ${className}`}>{from && <span className="font-normal">From </span>}{special && <><span className="sr-only">Was </span><s className="mr-1.5 font-normal text-ink-soft">{rand(p.price_cents)}</s><span className="sr-only">Now </span></>}<span className={special ? "text-chilli" : ""}>{rand(p.effective_cents)}</span></span>;
}
export function FoodImage({ p, sizes, priority, className = "" }: { p: Product; sizes: string; priority?: boolean; className?: string }) {
  const i = p.images[0];
  return <div className={`relative aspect-square overflow-hidden bg-mist ${className}`}>{i && <Image src={i.url} alt={i.alt ?? p.name} fill sizes={sizes} priority={priority} className={`object-cover ${p.sold_out ? "opacity-55 grayscale" : ""}`} />}{className.includes("counter") && <span aria-hidden className="plank absolute inset-x-0 bottom-0 h-[9px]" />}</div>;
}
export function ProductCard({ p, locationId, sizes = "(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw", priority }: { p: Product; locationId: string; sizes?: string; priority?: boolean }) {
  return <article className="group relative flex h-full flex-col">
    <FoodImage p={p} sizes={sizes} priority={priority} className="counter" />
    <div className="flex flex-1 flex-col pt-3">
      <h3><Link href={`/menu/${p.slug}`} className="after:absolute after:inset-0 group-hover:underline decoration-2 underline-offset-4">{p.name}</Link></h3>
      {p.is_sample && <p className="mt-1 text-sm text-ink-soft">Demo price</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2"><Price p={p} /><AddButton product={p} locationId={locationId} /></div>
    </div></article>;
}
export function Favourite({ productId, initial, signedIn }: { productId: string; initial: boolean; signedIn: boolean }) {
  const [on, setOn] = useState(initial), [busy, go] = useTransition(), router = useRouter();
  return <button type="button" className="btn btn-line btn-sm" aria-pressed={on} disabled={busy} onClick={() => { if (!signedIn) return router.push("/account"); const next = !on; setOn(next); go(async () => { if (!(await toggleFavourite(productId, next))) setOn(!next); }); }}>
    <Heart size={18} fill={on ? "currentColor" : "none"} className={on ? "text-chilli" : ""} aria-hidden /> {on ? "Saved" : "Save"}</button>;
}
export function LocationPicker({ locations, current }: { locations: { slug: string; name: string }[]; current: string }) {
  const [busy, go] = useTransition();
  return <label className="flex items-center gap-2 text-sm"><span className="sr-only">Order from</span>
    <select className="field field-sm" disabled={busy} value={current} onChange={(e) => go(() => chooseLocation(e.target.value))}>{locations.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}</select></label>;
}
export function SuburbCheck({ zones }: { zones: { name: string; suburbs: string[]; fee_cents: number; min_order_cents: number; free_over_cents: number | null; eta_min: number; eta_max: number }[] }) {
  const [v, setV] = useState("");
  const z = zones.find((x) => x.suburbs.includes(v));
  const all = [...new Set(zones.flatMap((x) => x.suburbs))].sort();
  return <div><label className="label" htmlFor="suburb-check">Your suburb</label>
    <select id="suburb-check" className="field max-w-sm" value={v} onChange={(e) => setV(e.target.value)}><option value="">Choose a suburb</option>{all.map((s) => <option key={s}>{s}</option>)}<option value="-">Mine isn&apos;t listed</option></select>
    <p className="mt-3 min-h-[3.2rem]" aria-live="polite">{z ? <>Delivery to {v} is <b>{rand(z.fee_cents)}</b>, in about {z.eta_min} to {z.eta_max} minutes. Minimum order {rand(z.min_order_cents)}.{z.free_over_cents ? ` Free over ${rand(z.free_over_cents)}.` : ""}</> : v === "-" ? "We don't deliver there yet. You can order now and collect." : "See the fee and delivery time before you order."}</p></div>;
}
export function RegisterServiceWorker() {
  useEffect(() => { if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}
