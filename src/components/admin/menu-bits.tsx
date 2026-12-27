"use client";
import Image from "next/image";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/(shop)/actions";
import { deleteProduct, saveProduct, setSoldOut } from "@/app/admin/actions";
import { ALLERGENS, DIETARY } from "@/lib/format";
import { ActionButton, Fields, Note, type FieldDef } from "./ui";

export function SoldOut({ product, name, location, initial }: { product: string; name: string; location: string; initial: boolean }) {
  const [v, setV] = useState(initial), [busy, go] = useTransition(), [err, setErr] = useState("");
  return <span><button type="button" role="switch" aria-checked={v} aria-label={`${name} sold out`} disabled={busy} className={`btn btn-sm w-28 ${v ? "bg-chilli text-white" : "btn-line"}`} onClick={() => go(async () => { const r = await setSoldOut(product, location, !v); if (r?.error) setErr(r.error); else { setV(!v); setErr(""); } })}>{v ? "Sold out" : "In stock"}</button>{err && <span role="alert" className="block text-sm text-chilli">{err}</span>}</span>;
}
type P = Record<string, unknown> & { id?: string; allergens?: string[]; dietary?: string[]; name?: string };
const F: FieldDef[] = [
  { name: "name", label: "Name", wide: true }, { name: "description", label: "Description", type: "textarea" }, { name: "price_cents", label: "Price", type: "money" }, { name: "category_id", label: "Category", type: "select" },
  { name: "ingredients", label: "Ingredients", type: "textarea" }, { name: "portion_size", label: "Portion size", placeholder: "450 g" }, { name: "prep_minutes", label: "Preparation time (minutes)", type: "number" }];
const S: FieldDef[] = [{ name: "special_price_cents", label: "Special price", type: "money", hint: "Leave empty for no special." }, { name: "sort", label: "Position in category", type: "number" }, { name: "special_starts_at", label: "Special starts", type: "datetime", hint: "Empty means now." }, { name: "special_ends_at", label: "Special ends", type: "datetime", hint: "Empty means until you remove it." }];
const V: FieldDef[] = [{ name: "is_active", label: "Show on the menu", type: "check" }, { name: "is_featured", label: "Feature on the homepage", type: "check" }, { name: "is_popular", label: "Mark as popular", type: "check" }];
export function ProductEditor({ p, image, categories, groups, locations, chosenGroups, chosenLocations, justSaved }: { p: P; image: { url: string; is_placeholder: boolean } | null; categories: [string, string][]; groups: { id: string; name: string; summary: string }[]; locations: { id: string; name: string }[]; chosenGroups: string[]; chosenLocations: string[]; justSaved: boolean }) {
  const [st, run, busy] = useActionState<FormState, FormData>(saveProduct, justSaved ? { ok: "Saved. Customers see it now." } : null), [preview, setPreview] = useState<string | null>(null), router = useRouter();
  useEffect(() => { if (st?.ok) { setPreview(null); router.refresh(); } }, [st, router]);
  const ticks = (name: string, items: [string, string][], on: string[]) => <div className="grid gap-x-5 sm:grid-cols-2">{items.map(([v, t]) => <label key={v} className="flex min-h-10 items-center gap-3"><input type="checkbox" name={name} value={v} defaultChecked={on.includes(v)} className="size-5 accent-ink" />{t}</label>)}</div>;
  const section = (t: string, c: React.ReactNode) => <fieldset className="border-t border-line py-6"><legend className="float-left mb-4 w-full text-xl font-bold">{t}</legend><div className="clear-both">{c}</div></fieldset>;
  const src = preview ?? image?.url;
  // onSubmit keeps what was typed if saving fails; React would otherwise reset the form.
  return <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); import("react").then(({ startTransition }) => startTransition(() => run(f))); }}><input type="hidden" name="_id" value={p.id ?? ""} /><div className="grid gap-x-12 lg:grid-cols-[1.6fr_1fr]"><div>
      {section("Details", <Fields id="p" values={p} fields={F.map((f) => (f.name === "category_id" ? { ...f, options: categories } : f))} />)}{section("Extras customers can choose", groups.length ? ticks("groups", groups.map((g) => [g.id, `${g.name} (${g.summary})`]), chosenGroups) : <p className="hint">Add extras on the Menu page first.</p>)}
      {section("Special price", <Fields id="s" values={{ sort: 0, ...p }} fields={S} />)}</div><div>
      {section("Photo", <><div className="counter relative aspect-square max-w-72 bg-yolk">{src && (preview ? <img src={src} alt="" className="size-full object-cover" /> : <Image src={src} alt="" fill sizes="288px" className="object-cover" />)}</div>{image?.is_placeholder && !preview && <p className="hint mt-2">This is a placeholder illustration.</p>}<label className="label mt-4" htmlFor="image">{image ? "Replace photo" : "Add photo"}</label><input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="field field-sm pt-1.5" onChange={(e) => { const f = e.target.files?.[0]; setPreview(f ? URL.createObjectURL(f) : null); }} /><p className="hint mt-1">Square photos work best. Up to 5 MB.</p></>)}
      {section("Where it shows", <><Fields id="v" values={{ is_active: true, ...p }} fields={V} /><p className="label mt-5">Sold at</p>{ticks("locations", locations.map((l) => [l.id, l.name]), chosenLocations)}</>)}{section("Allergens it contains", ticks("allergens", ALLERGENS.map((a) => [a, a[0].toUpperCase() + a.slice(1)]), p.allergens ?? []))}{section("Dietary labels", ticks("dietary", Object.entries(DIETARY), p.dietary ?? []))}</div></div>
    <div className="sticky bottom-0 z-10 -mx-4 border-t-8 border-ink bg-white px-4 py-4 sm:-mx-8 sm:px-8"><Note s={st} /><div className="mt-2 flex flex-wrap gap-3"><button className="btn btn-main" disabled={busy}>{busy ? "Saving" : p.id ? "Save item" : "Add item"}</button>{p.id && <ActionButton className="btn btn-danger" confirm={`Delete ${p.name}?`} run={() => deleteProduct(p.id!)}>Delete</ActionButton>}</div></div></form>;
}
