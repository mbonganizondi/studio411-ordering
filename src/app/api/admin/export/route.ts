import { NextResponse, type NextRequest } from "next/server";
import { getStaff } from "@/lib/server";
import { userClient } from "@/lib/supabase";
import type { Report } from "@/lib/types";

/** Quote every cell, and stop spreadsheets from running text that looks like a formula. */
const cell = (v: unknown) => { let s = String(v ?? ""); if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
const csv = (rows: unknown[][]) => "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
const r2 = (c: number) => (c / 100).toFixed(2);

export async function GET(req: NextRequest) {
  const s = await getStaff();
  if (!s?.permissions.includes("reports.view")) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const q = req.nextUrl.searchParams, from = q.get("from") ?? "", to = q.get("to") ?? "", kind = q.get("kind") ?? "daily";
  const { data, error } = await (await userClient()).rpc("sales_report", { p_from: from, p_to: to, p_location: q.get("location") || null, p_include_test: q.get("test") === "1" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const r = data as Report;
  const rows: unknown[][] = kind === "products" ? [["Product", "Quantity", "Sales (R)"], ...r.products.map((p) => [p.name, p.quantity, r2(p.sales_cents)])]
    : kind === "categories" ? [["Category", "Quantity", "Sales (R)"], ...r.categories.map((p) => [p.name, p.quantity, r2(p.sales_cents)])]
    : [["Date", "Orders", "Sales (R)"], ...r.daily.map((d) => [d.day, d.orders, r2(d.sales_cents)])];
  return new NextResponse(csv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="studio411-${kind}-${from}-to-${to}.csv"` } });
}
