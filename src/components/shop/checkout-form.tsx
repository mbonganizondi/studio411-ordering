"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SUNDAY_NOTE, isSunday, rand } from "@/lib/format";
import type { PaymentMethod, Zone } from "@/lib/types";
import { cartActions, useCart } from "./cart-store";
import { goPay } from "./go-pay";
import { FulfilmentPicker, PromoBox, Totals } from "./summary";
import { useQuote } from "./use-quote";

type Address = { id: string; label: string; street: string; suburb: string; postal_code: string; instructions: string | null };
type Props = { locationId: string; pickup: string; zones: Zone[]; delivery: boolean; collection: boolean; methods: Record<PaymentMethod, boolean>; profile: { name: string; phone: string; email: string }; addresses: Address[]; signedIn: boolean; test: boolean };
const Field = ({ name, label, error, hint, ...p }: { name: string; label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => <div><label className="label" htmlFor={name}>{label}</label><input id={name} name={name} className="field" aria-invalid={!!error} aria-describedby={error || hint ? `${name}-m` : undefined} {...p} />{(error || hint) && <p id={`${name}-m`} className={`mt-1 text-sm ${error ? "font-semibold text-chilli" : "text-ink-soft"}`}>{error ?? hint}</p>}</div>;

export function CheckoutForm(x: Props) {
  const router = useRouter(), c = useCart(x.locationId), { quote: q, error, loading, refresh, setQuote } = useQuote(x.locationId, c);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [fields, setFields] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<PaymentMethod>("online"), key = useRef(""), form = useRef<HTMLFormElement>(null), leaving = useRef(false);
  const cartSig = JSON.stringify([c.items, c.fulfilment, c.suburb, c.promo, method]);
  // One key per version of this order, so a double tap or a retry can never create two orders.
  useEffect(() => { key.current = crypto.randomUUID(); }, [cartSig]);
  const methods = ([["online", "Card or instant EFT", x.test ? "Simulated payment. No money moves." : "You'll pay on our payment provider's secure page."], ["cash_on_collection", "Cash when I collect", ""], ["manual_eft", "Manual EFT", "We'll show our bank details after you order."]] as const).filter(([m]) => x.methods[m] && (m !== "cash_on_collection" || c.fulfilment === "collection"));
  const chosen = methods.some(([m]) => m === method) ? method : methods[0]?.[0];
  if (!c.ready) return <div className="min-h-[60vh]" aria-busy />;
  if (!c.items.length && !leaving.current) return <div className="py-10"><p className="text-lg">Your cart is empty.</p><Link href="/menu" className="btn btn-main mt-5">See the menu</Link></div>;
  const blockers = q?.errors ?? [];

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy || !q?.ok || !chosen) return;
    setBusy(true); setProblem(""); setFields({});
    const f = new FormData(e.currentTarget), g = (k: string) => String(f.get(k) ?? "").trim();
    try {
      const res = await fetch("/api/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        idempotency_key: key.current, location_id: x.locationId, fulfilment: c.fulfilment, suburb: c.fulfilment === "delivery" ? c.suburb : null, promo_code: c.promo || null, expected_total_cents: q.total_cents, payment_method: chosen,
        items: c.items.map((i) => ({ product_id: i.productId, quantity: i.quantity, option_ids: i.optionIds, note: i.note || null })),
        name: g("name"), phone: g("phone"), email: g("email"), street: g("street") || null, postal_code: g("postal_code") || null, instructions: g("instructions") || null }) });
      const j = await res.json();
      if (res.ok) { leaving.current = true; cartActions.clear(); if (j.checkout) goPay(j.checkout); else router.replace(j.url); return; }
      setProblem(j.error); if (j.fields) { setFields(j.fields); (form.current?.elements.namedItem(Object.keys(j.fields)[0]) as HTMLElement | null)?.focus(); }
      if (j.quote) { setQuote(j.quote); if (j.quote.errors[0]?.code === "price_changed") refresh(); }
    } catch { setProblem("We lost the connection. Tap the button again. You won't be charged twice."); }
    setBusy(false);
  }
  const pickAddress = (a: Address) => { cartActions.set({ fulfilment: "delivery", suburb: x.zones.flatMap((z) => z.suburbs).find((s) => s.toLowerCase() === a.suburb.toLowerCase()) ?? "" }); const el = form.current!.elements; for (const k of ["street", "postal_code", "instructions"] as const) (el.namedItem(k) as HTMLInputElement).value = a[k] ?? ""; };

  return <div className="grid gap-x-14 gap-y-10 pt-6 lg:grid-cols-[1.4fr_1fr]">
    <form ref={form} id="checkout" onSubmit={submit} onInput={(e) => { const n = (e.target as HTMLInputElement).name; if (fields[n]) setFields(({ [n]: _, ...rest }) => rest); }} className="space-y-10" noValidate>
      <section><h2 className="mb-4 text-2xl">How do you want it?</h2><FulfilmentPicker c={c} zones={x.zones} delivery={x.delivery} collection={x.collection} />
        {c.fulfilment === "collection" && <p className="mt-4">Collect from {x.pickup}.</p>}
        <div className={c.fulfilment === "delivery" ? "mt-5 space-y-4" : "hidden"}>
          {x.addresses.length > 0 && <div><p className="label">Saved addresses</p><div className="flex flex-wrap gap-2">{x.addresses.map((a) => <button type="button" key={a.id} className="btn btn-line btn-sm" onClick={() => pickAddress(a)}>{a.label}</button>)}</div></div>}
          <Field name="street" label="Street address" autoComplete="address-line1" error={fields.street} hint="Include the unit, complex or company name." /><div className="max-w-44"><Field name="postal_code" label="Postal code" inputMode="numeric" maxLength={4} autoComplete="postal-code" error={fields.postal_code} /></div>
          <Field name="instructions" label="Delivery instructions (optional)" maxLength={300} placeholder="Gate code, reception desk" error={fields.instructions} /></div></section>
      <section><h2 className="mb-4 text-2xl">Your details</h2>{!x.signedIn && <p className="mb-4">No account needed. <Link className="link" href="/account?next=/checkout">Sign in</Link> to use saved addresses.</p>}
        <div className="space-y-4"><Field name="name" label="Name" autoComplete="name" defaultValue={x.profile.name} error={fields.name} /><div className="grid gap-4 sm:grid-cols-2"><Field name="phone" label="Mobile number" type="tel" autoComplete="tel" defaultValue={x.profile.phone} error={fields.phone} /><Field name="email" label="Email" type="email" autoComplete="email" defaultValue={x.profile.email} error={fields.email} hint="For your confirmation and updates." /></div></div></section>
      <section><h2 className="mb-4 text-2xl">Payment</h2><div className="space-y-2">{methods.map(([m, t, d]) => <label key={m} className={`flex min-h-14 items-center gap-3 rounded-sm border-2 px-4 py-2 ${chosen === m ? "border-ink bg-mist" : "border-line"}`}><input type="radio" name="method" className="size-5 accent-ink" checked={chosen === m} onChange={() => setMethod(m)} /><span><b>{t}</b>{d && <span className="block text-sm text-ink-soft">{d}</span>}</span></label>)}</div></section>
    </form>
    <aside className="self-start lg:sticky lg:top-24"><div className="border-t-4 border-ink bg-mist p-5"><div className="flex items-baseline justify-between"><h2 className="text-xl">Your order</h2><Link className="link text-sm" href="/cart">Edit</Link></div>
      <ul className="my-4 space-y-2 border-b border-ink/20 pb-4">{c.items.map((i, n) => <li key={i.key} className="flex justify-between gap-4 text-[.97rem]"><span>{i.quantity} × {i.name}{i.optionLabels.length > 0 && <span className="block text-sm text-ink-soft">{i.optionLabels.join(", ")}</span>}</span><span className="tabular-nums">{rand(q?.lines[n]?.line_total_cents ?? i.quantity * i.unitCents)}</span></li>)}</ul>
      <div className="mb-4"><PromoBox key={c.promo} promo={c.promo} q={q} /></div><div className={loading ? "opacity-60" : ""} aria-live="polite"><Totals q={q} fulfilment={c.fulfilment} /></div>
      {c.items.some((i) => isSunday(i.slug)) ? <p className="mt-3 text-sm font-medium">{SUNDAY_NOTE}</p> : q?.zone && <p className="mt-3 text-sm">Arrives about {q.zone.eta_min} to {q.zone.eta_max} minutes after the kitchen accepts it.</p>}</div>
      {(error || problem) && <p className="notice notice-bad mt-4" role="alert">{error || problem}</p>}
      {!problem && blockers.filter((b) => b.code !== "promo").map((b) => <p key={b.message} className="notice notice-bad mt-4" role="alert">{b.message}</p>)}
      <button form="checkout" className="btn btn-main mt-4 min-h-14 w-full text-lg" disabled={busy || loading || !q?.ok || !chosen}>{busy ? "Placing your order" : chosen === "online" && q?.total_cents ? `Pay ${rand(q.total_cents)}` : "Place order"}</button>
      <p className="hint mt-3">We use your details only to fulfil this order. <Link className="link" href="/privacy">Privacy</Link></p></aside></div>;
}
