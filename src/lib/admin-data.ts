import "server-only";
import { userClient } from "./supabase";
import { env } from "./env";
export const includeTest = env.paymentProvider === "test";
export type LocationRow = { id: string; name: string; slug: string; address: string | null; suburb: string | null; postal_code: string | null; phone: string | null; whatsapp: string | null; email: string | null; is_active: boolean; delivery_enabled: boolean; collection_enabled: boolean; delivery_paused_reason: string | null; sort: number };
export async function getLocations(limitTo: string | null = null) { const { data } = await (await userClient()).from("locations").select("*").order("sort"); return ((data ?? []) as LocationRow[]).filter((l) => !limitTo || l.id === limitTo); }
/** Everything that must be real before the shop takes real orders. */
export async function launchChecklist() {
  const db = await userClient(), n = async (t: string) => (await db.from(t).select("id").eq("is_sample", true)).data?.length ?? 0;
  const [p, z, c, l, img, al] = await Promise.all([n("products"), n("delivery_zones"), db.from("settings").select("value").eq("key", "confirmations").maybeSingle(), getLocations(), db.from("product_images").select("product_id").eq("is_placeholder", true), db.from("location_alerts").select("location_id,order_email")]);
  const conf = (c.data?.value ?? {}) as Record<string, boolean>, active = l.filter((x) => x.is_active);
  return [
    { done: p === 0, text: p ? `Confirm the price of ${p} menu items` : "Prices confirmed", href: "/admin/menu" },
    { done: !img.data?.length, text: img.data?.length ? `Add photos to ${img.data.length} items` : "Photos added", href: "/admin/menu" },
    { done: z === 0 && (!!conf.zones || z === 0), text: z ? `Replace ${z} sample delivery zones` : "Delivery zones are real", href: "/admin/delivery" },
    { done: !!conf.hours, text: "Confirm opening hours", href: "/admin/delivery", confirm: "hours" as const },
    { done: active.length > 0 && active.every((x) => x.phone || x.whatsapp || x.email), text: "Add a phone, WhatsApp or email for customers", href: "/admin/settings" },
    { done: active.every((x) => al.data?.some((a) => a.location_id === x.id && a.order_email)), text: "Set the email that receives new orders", href: "/admin/delivery" },
    { done: env.emailProvider !== "log", text: "Connect the email service (hosting settings)" },
    { done: env.paymentProvider !== "test", text: "Connect PayFast or Yoco (hosting settings)" },
  ];
}
