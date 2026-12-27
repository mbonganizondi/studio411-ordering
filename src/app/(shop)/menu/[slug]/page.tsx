import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Favourite, FoodImage, Price, ProductCard } from "@/components/shop/bits";
import { ProductForm } from "@/components/shop/product-form";
import { DIETARY, SUNDAY_NOTE, isSunday } from "@/lib/format";
import { getStorefront } from "@/lib/storefront";
import { getUser, userClient } from "@/lib/supabase";
type Props = { params: Promise<{ slug: string }> };
const find = async (p: Props["params"]) => { const s = await getStorefront(), slug = (await p).slug; return { s, p: s.products.find((x) => x.slug === slug) }; };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { p } = await find(params); return p ? { title: p.name, description: p.description ?? undefined, openGraph: { title: p.name, images: p.images[0] ? [p.images[0].url] : [] } } : {}; }
export default async function ProductPage({ params }: Props) {
  const { s, p } = await find(params); if (!p || !s.location) notFound();
  const user = await getUser(), fav = user ? (await (await userClient()).from("favourites").select("product_id").eq("user_id", user.id).eq("product_id", p.id)).data?.length : 0;
  const cat = s.categories.find((c) => c.id === p.category_id), more = s.products.filter((x) => x.category_id !== p.category_id && !x.sold_out).slice(0, 4);
  const facts = [["Portion", p.portion_size], ["Ready in", p.prep_minutes ? `About ${p.prep_minutes} minutes` : null], ["Ingredients", p.ingredients], ["Allergens", p.allergens.length ? `Contains ${p.allergens.join(", ")}` : "Not listed yet. Please ask us."]].filter((f) => f[1]);
  return <><div className="wrap grid gap-x-12 pt-4 md:grid-cols-2 md:pt-8">
    <div><p className="mb-3"><Link className="link" href={`/menu#${cat?.slug}`}>{cat?.name}</Link></p><div className="md:sticky md:top-24"><FoodImage p={p} sizes="(min-width:768px) 50vw, 100vw" priority className="counter" />{p.images[0]?.is_placeholder && <p className="hint mt-2">Illustration. Photo to follow.</p>}</div></div>
    <div className="pt-6 md:pt-9"><div className="flex items-start justify-between gap-4"><h1 className="text-[clamp(1.9rem,1.5rem+1.8vw,2.9rem)]">{p.name}</h1><Favourite productId={p.id} initial={!!fav} signedIn={!!user} /></div>
      <p className="mt-3 text-2xl"><Price p={p} />{p.is_sample && <span className="ml-3 text-base text-ink-soft">Demo price</span>}</p>{isSunday(p.slug) && <p className="notice mt-4">{SUNDAY_NOTE}</p>}<p className="mt-3 max-w-prose">{p.description}</p>
      {p.dietary.length > 0 && <ul className="mt-4 flex flex-wrap gap-2">{p.dietary.map((d) => <li key={d} className="tag bg-leaf-soft text-leaf">{DIETARY[d] ?? d}</li>)}</ul>}
      <dl className="my-6 space-y-2">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr]"><dt className="text-ink-soft">{k}</dt><dd>{v}</dd></div>)}</dl>
      <Suspense><ProductForm p={p} locationId={s.location.id} /></Suspense></div></div>
    {more.length > 0 && <section className="wrap pt-16"><h2>Goes well with</h2><ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6">{more.map((x) => <li key={x.id}><ProductCard p={x} locationId={s.location!.id} /></li>)}</ul></section>}</>;
}
