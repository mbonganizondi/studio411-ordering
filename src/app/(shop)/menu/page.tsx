import type { Metadata } from "next";
import { MenuBrowser } from "@/components/shop/menu-browser";
import { getStorefront } from "@/lib/storefront";
export const metadata: Metadata = { title: "Menu", description: "Ready-to-eat meals, smoothies and coffee from Studio411." };
export default async function MenuPage() {
  const s = await getStorefront(), l = s.location; if (!l) return <div className="wrap py-20"><h1>The menu is not available yet</h1></div>;
  const closed = !l.delivery.open && !l.collection.open;
  return <><div className="wrap pb-6 pt-8"><h1>Menu</h1>
    {closed && <p className="notice mt-4">We&apos;re closed right now. {l.collection.reason ?? l.delivery.reason}. You can fill your cart and order when we open.</p>}
    {s.products.some((p) => p.is_sample) && <p className="notice notice-bad mt-4">Sample menu. These items and prices are placeholders until Studio411 adds its own. Pictures are illustrations.</p>}</div>
    <MenuBrowser products={s.products} categories={s.categories} locationId={l.id} /></>;
}
