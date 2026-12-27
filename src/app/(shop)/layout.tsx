import Link from "next/link";
import { User } from "lucide-react";
import { CartLink, LocationPicker, RegisterServiceWorker, StickyCart } from "@/components/shop/bits";
import { Wordmark } from "@/components/shop/brand";
import { env } from "@/lib/env";
import { DAYS, waLink } from "@/lib/format";
import { getStorefront } from "@/lib/storefront";
import type { Location } from "@/lib/types";

export const dynamic = "force-dynamic";

function Hours({ l, service }: { l: Location; service: "delivery" | "collection" }) {
  const rows = l.hours.filter((h) => h.service === service);
  return <dl className="grid grid-cols-[auto_1fr] gap-x-5 text-[.95rem]">{[1, 2, 3, 4, 5, 6, 0].map((d) => { const h = rows.find((r) => r.weekday === d); return <div key={d} className="contents"><dt>{DAYS[d]}</dt><dd className="tabular-nums">{h ? h.opens === "00:00" && h.closes >= "23:59" ? "All day" : `${h.opens} to ${h.closes}` : "Closed"}</dd></div>; })}</dl>;
}
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const s = await getStorefront(), l = s.location, brand = s.settings.brand;
  return <div className="flex min-h-dvh flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
    {env.paymentProvider === "test" && <p className="bg-chilli px-4 py-1.5 text-center text-sm font-semibold text-white">Demo shop. No real payments or deliveries.</p>}
    <header className="sticky top-0 z-40 bg-ink text-white"><div className="wrap flex min-h-16 items-center gap-2 sm:gap-6">
      <Link href="/" className="flex items-center text-[1.2rem] sm:text-[1.45rem]" aria-label="Studio411 home"><Wordmark /></Link>
      <nav className="ml-auto flex items-center font-semibold" aria-label="Main">
        {[["/menu", "Menu"], ["/track", "Track"]].map(([h, t]) => <Link key={h} href={h} className={`px-1.5 py-3 text-[.95rem] decoration-2 underline-offset-4 hover:underline sm:px-3 sm:text-base ${h === "/track" ? "max-[374px]:hidden" : ""}`}>{t}</Link>)}
        <Link href="/account" className="grid min-h-11 min-w-10 place-items-center decoration-2 underline-offset-4 hover:underline sm:px-3" aria-label="Account"><User size={21} className="sm:hidden" aria-hidden /><span className="hidden sm:inline">Account</span></Link></nav>
      {l && <CartLink locationId={l.id} />}</div>
      {s.locations.length > 1 && l && <div className="wrap flex items-center gap-2 pb-2"><LocationPicker locations={s.locations} current={l.slug} /></div>}
    </header>
    <main id="main" className="flex-1">{children}</main>
    <footer className="mt-20 bg-ink text-white"><div aria-hidden className="plank h-3" /><div className="wrap grid gap-10 py-12 md:grid-cols-3">
      <div><Wordmark className="text-2xl" /><p className="mt-4 max-w-xs text-white/85">{brand?.about}</p></div>
      {l && <div><h2 className="text-lg">{l.name}</h2><address className="mt-2 not-italic text-white/85">{[l.address, l.suburb, l.postal_code].filter(Boolean).join(", ")}</address>
        <ul className="mt-3 space-y-1">{l.phone && <li><a className="link" href={`tel:${l.phone}`}>{l.phone}</a></li>}{l.whatsapp && <li><a className="link" href={waLink(l.whatsapp)}>WhatsApp us</a></li>}{l.email && <li><a className="link" href={`mailto:${l.email}`}>{l.email}</a></li>}
          {brand?.instagram && <li><a className="link" href={brand.instagram} rel="noopener">Instagram</a></li>}{brand?.facebook && <li><a className="link" href={brand.facebook} rel="noopener">Facebook</a></li>}</ul></div>}
      {l && <div><h2 className="mb-2 text-lg">Collection hours</h2><Hours l={l} service="collection" /></div>}
    </div><div className="wrap flex gap-6 border-t border-white/20 py-5 text-sm"><Link className="link" href="/track">Track an order</Link><Link className="link" href="/privacy">Privacy</Link><Link className="link" href="/admin">Staff sign in</Link></div></footer>
    {l && <StickyCart locationId={l.id} />}<RegisterServiceWorker />
  </div>;
}
