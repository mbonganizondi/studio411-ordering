import { NextResponse, after, type NextRequest } from "next/server";
import { runMaintenance } from "@/lib/notify";
import { getStaff, withinLimit } from "@/lib/server";
import { userClient } from "@/lib/supabase";
import { env } from "@/lib/env";

/** Polled every few seconds by the open dashboard. */
export async function GET(req: NextRequest) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Signed out" }, { status: 401 });
  const q = req.nextUrl.searchParams, db = await userClient();
  const { data, error } = await db.rpc("admin_orders", { p_view: q.get("view") ?? "live", p_search: q.get("q") || null, p_location: q.get("location") || null });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (env.secretKey) after(async () => { try { if (await withinLimit("maintenance", 1, 60, "all")) await runMaintenance(); } catch (e) { console.error("[maintenance]", e); } });
  return NextResponse.json(data);
}
