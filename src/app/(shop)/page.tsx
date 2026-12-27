import Image from "next/image";
import Link from "next/link";
import { AddButton, FoodImage, Price, ProductCard, SuburbCheck } from "@/components/shop/bits";
import { waLink } from "@/lib/format";
import { getStorefront } from "@/lib/storefront";
import type { Service } from "@/lib/types";

const state = (name: string, s: Service) => s.open ? `${name} open now` : s.enabled ? `${name} ${s.reason?.replace(/^Opens/, "opens") ?? "closed"}` : `${name} unavailable`;

export default async function Home() {
  const s = await getStorefront(), l = s.location;
  if (!l) return <div className="wrap py-24"><h1>We&apos;re not taking online orders yet</h1><p className="mt-4">Check back soon.</p></div>;
  const specials = s.products.filter((p) => p.effective_cents < p.price_cents), featured = s.products.filter((p) => p.is_featured), popular = s.products.filter((p) => p.is_popular && !p.is_featured).slice(0, 5);
  const cats = s.categories.map((c) => ({ ...c, items: s.products.filter((p) => p.category_id === c.id) })).filter((c) => c.items.length);
  const brand = s.settings.brand, hero = brand?.hero_image ?? featured[0]?.images[0]?.url;
  return <>
    <section className="bg-ink text-white"><div className="grid md:min-h-[34rem] md:grid-cols-[1.05fr_1fr]">
      <div className="edge flex flex-col justify-center py-9 md:py-16">
        <h1 className="max-w-[12ch] text-[clamp(2.9rem,1.7rem+4.6vw,5.4rem)] leading-[.96]">{brand?.tagline}</h1>
        <p className="mt-5 max-w-[36ch] text-lg text-white/90">{brand?.intro ?? `Meals, smoothies and coffee from our kitchen in ${l.suburb}.`}</p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3"><Link href="/menu" className="btn btn-yolk min-h-14 px-8 text-lg">Order now</Link>
          <p className="font-medium leading-snug">{state("Delivery", l.delivery)}<br />{state("Collection", l.collection)}</p></div>
      </div>
      {hero && <div className="relative aspect-[5/4] md:aspect-auto"><Image src={hero} alt="Trays of freshly cooked food, ready to go out" fill priority sizes="(min-width:768px) 50vw, 100vw" className="object-cover object-[50%_70%]" /></div>}
    </div><div aria-hidden className="plank h-5 md:h-7" /></section>

    <nav className="border-b border-line" aria-label="Food categories"><ul className="wrap no-bar flex gap-2 overflow-x-auto py-4">{cats.map((c) => <li key={c.id}><Link href={`/menu#${c.slug}`} className="btn btn-line btn-sm whitespace-nowrap">{c.name}</Link></li>)}</ul></nav>

    {s.banners.length > 0 && <section className="wrap pt-8" aria-label="Announcements"><ul className="grid gap-3 md:grid-cols-2">{s.banners.map((b) => <li key={b.id} className="border-l-8 border-chilli bg-mist p-5 md:col-span-2"><h2 className="text-xl">{b.title}</h2>{b.body && <p className="mt-1">{b.body}</p>}{b.link_url && <Link className="link mt-2 inline-block" href={b.link_url}>{b.link_label || "See more"}</Link>}</li>)}</ul></section>}

    {featured.length > 0 && <section className="wrap pt-12 md:pt-16"><div className="mb-6 flex items-end justify-between gap-4"><h2>Freshest from the kitchen</h2><Link className="link shrink-0" href="/menu">Full menu</Link></div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-6">{featured.slice(0, 4).map((p) => <li key={p.id}><ProductCard p={p} locationId={l.id} /></li>)}</ul></section>}

    {specials.length > 0 && <section className="mt-14 bg-ink text-white md:mt-20"><div className="wrap grid gap-8 py-10 md:grid-cols-[1fr_2fr] md:py-14"><h2 className="text-yolk">Today&apos;s specials</h2>
      <ul className="space-y-8">{specials.slice(0, 3).map((p) => <li key={p.id} className="relative grid grid-cols-[7.5rem_1fr] gap-5 sm:grid-cols-[13rem_1fr]"><FoodImage p={p} sizes="210px" /><div><h3 className="text-xl sm:text-2xl"><Link className="after:absolute after:inset-0" href={`/menu/${p.slug}`}>{p.name}</Link></h3><p className="mt-1 hidden text-white/85 sm:block">{p.description}</p>
        <p className="my-3 text-lg font-bold"><s className="mr-2 font-normal text-white/70">R{p.price_cents / 100}</s><span className="text-yolk">R{p.effective_cents / 100}</span></p><AddButton product={p} locationId={l.id} /></div></li>)}</ul></div></section>}

    <div className="wrap grid gap-14 pt-14 md:grid-cols-2 md:gap-16 md:pt-20">
      {popular.length > 0 && <section><h2 className="counter pb-4">Popular orders</h2><ul>{popular.map((p) => <li key={p.id} className="relative flex items-center gap-4 border-b border-line py-3"><FoodImage p={p} sizes="72px" className="size-18 shrink-0" /><div className="min-w-0 flex-1"><h3><Link className="after:absolute after:inset-0 hover:underline" href={`/menu/${p.slug}`}>{p.name}</Link></h3><Price p={p} /></div><AddButton product={p} locationId={l.id} /></li>)}</ul></section>}
      <section><h2 className="counter pb-4">Do we deliver to you?</h2><div className="pt-5">{l.delivery.enabled && s.zones.length ? <SuburbCheck zones={s.zones} /> : <p>{l.delivery.reason ?? "Delivery isn't available right now."} You can still order and collect.</p>}
        <p className="mt-4 border-t border-line pt-4">Collecting is free, from {[l.address, l.suburb].filter(Boolean).join(", ")}.</p></div></section>
    </div>

    {s.testimonials.length > 0 && <section className="mt-16 bg-mist md:mt-24"><ul className="wrap no-bar flex snap-x gap-10 overflow-x-auto py-12 md:py-16">{s.testimonials.map((t) => <li key={t.id} className="w-full max-w-3xl shrink-0 snap-start"><blockquote className="text-[clamp(1.5rem,1.2rem+1.6vw,2.4rem)] font-medium leading-tight tracking-tight">&ldquo;{t.quote}&rdquo;</blockquote><p className="mt-4">{t.author}{t.source && <span className="text-ink-soft">, {t.source}</span>}</p></li>)}</ul></section>}

    {(l.whatsapp || l.email) && <section className="mt-16 bg-ink text-white"><div className="grid md:grid-cols-[1.7fr_1fr]">{brand?.catering_image && <div className="relative aspect-[4/3] md:order-2 md:aspect-auto md:min-h-[26rem]"><Image src={brand.catering_image} alt="A Studio411 buffet with salads and layered desserts" fill sizes="(min-width:768px) 36vw, 100vw" className="object-cover object-[50%_75%]" /></div>}
      <div className="edge flex flex-col justify-center py-10 md:py-16"><h2>Feeding a crew or an office?</h2><p className="mt-3 max-w-prose text-white/90">We cater for film sets, companies and private functions. Tell us the date and how many people.</p>
      <p className="mt-6"><a className="btn btn-yolk" href={l.whatsapp ? waLink(l.whatsapp, "Hi Studio411, I'd like a catering quote.") : `mailto:${l.email}?subject=Catering%20enquiry`}>Ask for a quote</a></p></div></div></section>}
  </>;
}
