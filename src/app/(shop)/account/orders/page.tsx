import Link from "next/link";
import { AccountShell } from "@/components/shop/account-shell";
import { Reorder } from "@/components/shop/reorder";
import { dateTime, rand, statusLabel } from "@/lib/format";
import { getStorefront } from "@/lib/storefront";
import { userClient } from "@/lib/supabase";
import type { Order } from "@/lib/types";
export const metadata = { title: "Your orders" };
export default async function Orders() {
  const [{ data }, s] = await Promise.all([(await userClient()).rpc("my_orders"), getStorefront()]), orders = (data ?? []) as Order[];
  return <AccountShell tab="orders">{orders.length === 0 ? <div><p>You haven&apos;t ordered while signed in yet.</p><Link href="/menu" className="btn btn-main mt-5">See the menu</Link></div> : <ul className="divide-y divide-line border-y border-line">{orders.map((o) => <li key={o.id} className="flex flex-wrap items-start justify-between gap-4 py-5"><div className="min-w-0 flex-1"><p className="font-bold"><Link className="link" href={`/order/${o.reference}?t=${o.token}`}>{o.reference}</Link> <span className="ml-2 font-normal text-ink-soft">{dateTime(o.placed_at)}</span></p><p className="mt-1">{o.items.map((i) => `${i.quantity} × ${i.product_name}`).join(", ")}</p><p className="mt-1 text-ink-soft">{statusLabel(o.status, o.fulfilment)}, {rand(o.total_cents)}</p></div>{s.location && <Reorder items={o.items} products={s.products} locationId={s.location.id} />}</li>)}</ul>}</AccountShell>;
}
