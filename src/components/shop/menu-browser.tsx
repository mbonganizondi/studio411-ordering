"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { DIETARY } from "@/lib/format";
import type { Product } from "@/lib/types";
import { ProductCard } from "./bits";

export function MenuBrowser({ products, categories, locationId }: { products: Product[]; categories: { id: string; slug: string; name: string; description: string | null }[]; locationId: string }) {
  const [q, setQ] = useState(""), [diet, setDiet] = useState<string[]>([]), [show, setShow] = useState<"all" | "popular" | "specials">("all"), [hideOut, setHideOut] = useState(false);
  const term = useDeferredValue(q.trim().toLowerCase());
  const diets = useMemo(() => [...new Set(products.flatMap((p) => p.dietary))].sort(), [products]);
  const list = products.filter((p) => (!term || [p.name, p.description, p.ingredients].join(" ").toLowerCase().includes(term)) && diet.every((d) => p.dietary.includes(d)) && (show === "all" || (show === "popular" ? p.is_popular : p.effective_cents < p.price_cents)) && !(hideOut && p.sold_out));
  const chip = (on: boolean) => `btn btn-sm whitespace-nowrap ${on ? "btn-main" : "btn-line"}`;
  const active = term || diet.length || show !== "all" || hideOut;
  const reset = () => { setQ(""); setDiet([]); setShow("all"); setHideOut(false); };
  return <>
    <div className="wrap"><div className="grid gap-3 md:grid-cols-[minmax(16rem,24rem)_1fr] md:items-center">
      <label className="relative block"><span className="sr-only">Search the menu</span><Search className="pointer-events-none absolute left-3 top-3.5" size={20} aria-hidden /><input type="search" className="field pl-11" placeholder="Search meals or ingredients" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <div className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filters">
        <button className={chip(show === "popular")} aria-pressed={show === "popular"} onClick={() => setShow(show === "popular" ? "all" : "popular")}>Popular</button>
        <button className={chip(show === "specials")} aria-pressed={show === "specials"} onClick={() => setShow(show === "specials" ? "all" : "specials")}>Specials</button>
        {diets.map((d) => <button key={d} className={chip(diet.includes(d))} aria-pressed={diet.includes(d)} onClick={() => setDiet(diet.includes(d) ? diet.filter((x) => x !== d) : [...diet, d])}>{DIETARY[d] ?? d}</button>)}
        <button className={chip(hideOut)} aria-pressed={hideOut} onClick={() => setHideOut(!hideOut)}>Hide sold out</button></div></div>
      <p className="sr-only" aria-live="polite">{list.length} items</p></div>
    <nav className="sticky top-16 z-20 mt-4 border-y border-line bg-white" aria-label="Menu sections"><ul className="wrap no-bar flex gap-6 overflow-x-auto">{categories.filter((c) => list.some((p) => p.category_id === c.id)).map((c) => <li key={c.id}><a href={`#${c.slug}`} className="block whitespace-nowrap py-3 font-semibold decoration-2 underline-offset-4 hover:underline">{c.name}</a></li>)}</ul></nav>
    <div className="wrap">{list.length === 0 && <div className="py-16"><h2>Nothing matches that</h2><p className="mt-2">Try fewer filters or a different word.</p><button className="btn btn-main mt-5" onClick={reset}>Show the full menu</button></div>}
      {categories.map((c) => { const items = list.filter((p) => p.category_id === c.id); return items.length ? <section key={c.id} id={c.slug} className="pt-10"><h2>{c.name}</h2>{c.description && <p className="mt-1 text-ink-soft">{c.description}</p>}
        <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{items.map((p) => <li key={p.id}><ProductCard p={p} locationId={locationId} /></li>)}</ul></section> : null; })}
      {active && list.length > 0 ? <button className="link mt-10" onClick={reset}>Clear search and filters</button> : null}</div></>;
}
