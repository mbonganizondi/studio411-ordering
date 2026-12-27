import Link from "next/link";
import { Check } from "lucide-react";
import { SalesChart } from "@/components/admin/chart";
import { ActionButton } from "@/components/admin/ui";
import { includeTest, launchChecklist } from "@/lib/admin-data";
import { rand } from "@/lib/format";
import { requireStaff } from "@/lib/server";
import { userClient } from "@/lib/supabase";
import type { Report } from "@/lib/types";
import { confirmItem } from "../actions";
export default async function Today() {
  const me = await requireStaff("reports.view"), { data, error } = await (await userClient()).rpc("dashboard_stats", { p_location: me.location_id, p_include_test: includeTest }); if (error) throw new Error(error.message);
  const d = data as Record<string, number> & { today: Report["totals"]; week: Report }, list = me.permissions.includes("settings.manage") ? await launchChecklist() : [], left = list.filter((x) => !x.done);
  const now = [["Waiting to be accepted", d.pending, d.pending > 0], ["In the kitchen", d.preparing], ["Ready or on the way", d.on_the_way], ["Completed today", d.completed_today], ["Cancelled today", d.cancelled_today]] as [string, number, boolean?][];
  return <><h1 className="text-3xl">Today</h1><div className="mt-5 grid gap-x-10 gap-y-6 border-b-8 border-ink pb-6 sm:grid-cols-3"><div><p className="text-ink-soft">Sales</p><p className="text-5xl font-extrabold tracking-tight" style={{ fontStretch: "110%" }}>{rand(d.today.sales_cents)}</p></div><div><p className="text-ink-soft">Orders</p><p className="text-5xl font-extrabold">{d.orders_today}</p></div><div><p className="text-ink-soft">Average order</p><p className="text-5xl font-extrabold tracking-tight">{rand(d.today.average_cents)}</p></div></div>
    <ul className="grid grid-cols-2 border-b border-line sm:grid-cols-5">{now.map(([t, n, hot]) => <li key={t} className={hot ? "bg-yolk" : ""}><Link href="/admin/orders" className="block p-4 hover:underline"><span className="block text-3xl font-extrabold">{n}</span><span className="text-[.95rem]">{t}</span></Link></li>)}</ul>
    {d.refunds_due > 0 && <p className="notice notice-bad mt-5"><Link className="link" href="/admin/orders?view=refunds">{d.refunds_due} {d.refunds_due === 1 ? "order needs" : "orders need"} a refund</Link></p>}
    <div className="mt-10 grid gap-12 lg:grid-cols-[1.5fr_1fr]"><section><h2 className="mb-10 text-2xl">Sales, last 7 days</h2><SalesChart data={d.week.daily.map((x) => { const t = new Date(x.day + "T12:00:00Z"); return { key: x.day, cents: x.sales_cents, orders: x.orders, label: t.toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }), short: t.toLocaleDateString("en-ZA", { weekday: "short", timeZone: "UTC" }) }; })} /></section>
      <section><h2 className="mb-4 text-2xl">Best sellers, last 7 days</h2>{d.week.products.length ? <ol className="border-t border-line">{d.week.products.slice(0, 6).map((p) => <li key={p.name} className="flex justify-between gap-4 border-b border-line py-2.5"><span>{p.name}</span><span className="tabular-nums text-ink-soft">{p.quantity} sold</span></li>)}</ol> : <p className="text-ink-soft">Sales will show here.</p>}</section></div>
    {left.length > 0 && <section className="mt-12 bg-mist p-6"><h2 className="text-2xl">Before you take real orders</h2><p className="mt-1">{list.length - left.length} of {list.length} done.</p><ul className="mt-4">{list.map((x) => <li key={x.text} className="flex flex-wrap items-center gap-3 border-t border-ink/15 py-2.5"><span aria-hidden className={`grid size-6 place-items-center rounded-full ${x.done ? "bg-leaf text-white" : "border-2 border-ink-soft bg-white"}`}>{x.done && <Check size={15} strokeWidth={3} />}</span><span className={`flex-1 ${x.done ? "text-ink-soft" : "font-semibold"}`}>{x.href && !x.done ? <Link className="link" href={x.href}>{x.text}</Link> : x.text}<span className="sr-only">{x.done ? " (done)" : " (to do)"}</span></span>{"confirm" in x && x.confirm && !x.done && <ActionButton run={confirmItem.bind(null, x.confirm)}>They&apos;re correct</ActionButton>}</li>)}</ul></section>}</>;
}
