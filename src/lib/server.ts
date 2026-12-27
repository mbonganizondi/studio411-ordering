import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { serviceClient, userClient } from "./supabase";
import type { StaffProfile } from "./types";

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
/** True while the caller is within the limit. */
export async function withinLimit(name: string, max: number, seconds: number, who?: string) {
  const { data, error } = await serviceClient().rpc("hit_rate_limit", { p_bucket: `${name}:${who ?? (await clientIp())}`, p_max: max, p_window_seconds: seconds });
  if (error) throw error;
  return data as boolean;
}
export const getStaff = cache(async (): Promise<StaffProfile | null> => {
  const db = await userClient();
  const { data: u } = await db.auth.getUser();
  if (!u.user) return null;
  const { data } = await db.rpc("my_staff_profile");
  return (data as StaffProfile) ?? null;
});
/** Guards every dashboard page. The database repeats the same check on every read and write. */
export async function requireStaff(permission = "orders.view") {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (!s.permissions.includes(permission)) redirect("/admin/orders");
  return s;
}
