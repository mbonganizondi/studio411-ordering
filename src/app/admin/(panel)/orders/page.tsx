import Link from "next/link";
import { OrdersBoard } from "@/components/admin/orders-board";
import { getLocations } from "@/lib/admin-data";
import { requireStaff } from "@/lib/server";
import { userClient } from "@/lib/supabase";
export const metadata = { title: "Orders" };
const VIEWS = [["live", "Live"], ["unpaid", "Awaiting payment"], ["refunds", "Refunds due"], ["all", "All orders"]];
export default async function Orders({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const me = await requireStaff(), v = (await searchParams).view, view = VIEWS.some(([k]) => k === v) ? v! : "live", { data } = await (await userClient()).rpc("admin_orders", { p_view: view }), locs = await getLocations(me.location_id);
  return <><h1 className="text-3xl">Orders</h1><nav className="no-bar my-4 flex gap-5 overflow-x-auto border-b border-line" aria-label="Order views">{VIEWS.map(([k, t]) => <Link key={k} href={`/admin/orders?view=${k}`} aria-current={k === view ? "page" : undefined} className={`whitespace-nowrap border-b-4 py-2 font-semibold ${k === view ? "border-ink" : "border-transparent hover:border-line"}`}>{t}</Link>)}</nav><OrdersBoard key={view} view={view} initial={data ?? []} locations={locs.filter((l) => l.is_active).map(({ id, name }) => ({ id, name }))} /></>;
}
