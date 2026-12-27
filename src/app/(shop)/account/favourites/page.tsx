import Link from "next/link";
import { AccountShell } from "@/components/shop/account-shell";
import { ProductCard } from "@/components/shop/bits";
import { getStorefront } from "@/lib/storefront";
import { userClient } from "@/lib/supabase";
export const metadata = { title: "Favourites" };
export default async function Favourites() {
  const [{ data }, s] = await Promise.all([(await userClient()).from("favourites").select("product_id"), getStorefront()]), ids = new Set((data ?? []).map((f) => f.product_id)), list = s.products.filter((p) => ids.has(p.id));
  return <AccountShell tab="favourites">{list.length && s.location ? <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{list.map((p) => <li key={p.id}><ProductCard p={p} locationId={s.location!.id} /></li>)}</ul> : <div><p>Tap Save on any item to keep it here.</p><Link href="/menu" className="btn btn-main mt-5">See the menu</Link></div>}</AccountShell>;
}
