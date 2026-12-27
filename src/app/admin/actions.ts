"use server";
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { slugify } from "@/lib/format";
import { dispatchNotifications } from "@/lib/notify";
import { getStaff, withinLimit } from "@/lib/server";
import { serviceClient, userClient } from "@/lib/supabase";
import { email as emailSchema, phone as phoneSchema } from "@/lib/validate";
import type { FormState } from "@/app/(shop)/actions";

// Every write below runs as the signed-in person, so the database's own permission rules decide what is allowed.
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const friendly = (e: { code?: string; message: string }) => e.code === "42501" ? "You don't have permission to do that." : e.code === "23505" ? "Something with that name or code already exists." : e.code === "23503" ? "This is still in use, so it can't be deleted. Hide it instead." : e.code === "23514" ? "One of the values isn't allowed. Check the amounts and dates." : e.code === "P0001" ? e.message : "That didn't save. Try again.";
const refresh = () => { revalidatePath("/admin", "layout"); revalidatePath("/", "layout"); };

export async function staffSignIn(_: FormState, f: FormData): Promise<FormState> {
  if (!(await withinLimit("staff-login", 10, 600))) return { error: "Too many tries. Wait ten minutes." };
  const db = await userClient(), { error } = await db.auth.signInWithPassword({ email: s(f, "email"), password: String(f.get("password") ?? "") });
  if (error) return { error: "That email and password don't match." };
  const { data } = await db.rpc("my_staff_profile");
  if (!data) { await db.auth.signOut(); return { error: "This account doesn't have staff access." }; }
  redirect((data as { permissions: string[] }).permissions.includes("reports.view") ? "/admin" : "/admin/orders");
}
export async function staffSignOut() { await (await userClient()).auth.signOut(); redirect("/admin/login"); }

// ---------- Orders ----------
export async function setStatus(id: string, status: string, reason?: string): Promise<FormState> {
  const { error } = await (await userClient()).rpc("staff_set_status", { p_order: id, p_status: status, p_reason: reason ?? null });
  if (error) return { error: friendly(error) };
  after(() => dispatchNotifications(id)); revalidatePath(`/admin/orders/${id}`); return { ok: "Updated" };
}
export async function setPayment(id: string, status: "paid" | "refunded"): Promise<FormState> { const { error } = await (await userClient()).rpc("staff_set_payment", { p_order: id, p_status: status }); revalidatePath(`/admin/orders/${id}`); return error ? { error: friendly(error) } : { ok: "Updated" }; }
export async function assignDriver(id: string, driver: string | null): Promise<FormState> { const { error } = await (await userClient()).rpc("staff_assign_driver", { p_order: id, p_driver: driver }); revalidatePath(`/admin/orders/${id}`); return error ? { error: friendly(error) } : { ok: "Updated" }; }
export async function addNote(_: FormState, f: FormData): Promise<FormState> { const { error } = await (await userClient()).from("order_notes").insert({ order_id: s(f, "order_id"), body: s(f, "body") }); revalidatePath(`/admin/orders/${s(f, "order_id")}`); return error ? { error: friendly(error) } : { ok: "Note added." }; }
export async function setSoldOut(product: string, location: string, soldOut: boolean): Promise<FormState> { const { data, error } = await (await userClient()).from("product_locations").update({ is_sold_out: soldOut }).eq("product_id", product).eq("location_id", location).select("product_id"); refresh(); return error || !data?.length ? { error: error ? friendly(error) : "You don't have permission to do that." } : { ok: "Updated" }; }

// ---------- Simple records ----------
const text = (max: number) => z.string().max(max), opt = (max: number) => text(max).transform((v) => v || null);
const money = z.string().transform((v, c) => { const n = Number(v.replace(/[R\s]/gi, "").replace(",", ".")); if (!v || !Number.isFinite(n) || n < 0 || n > 100000) { c.addIssue({ code: "custom", message: "Enter an amount like 95 or 95.50." }); return 0; } return Math.round(n * 100); });
const optMoney = z.string().transform((v, c) => { if (!v) return null; const r = money.safeParse(v); if (!r.success) { c.addIssue({ code: "custom", message: r.error.issues[0].message }); return null; } return r.data; });
const int = (min: number, max: number) => z.string().transform(Number).pipe(z.int().min(min).max(max)), optInt = (min: number, max: number) => z.string().transform((v) => (v ? Number(v) : null)).pipe(z.int().min(min).max(max).nullable());
const bool = z.string().transform((v) => v === "on"), when = z.string().transform((v) => (v ? new Date(`${v}:00+02:00`).toISOString() : null));
const list = z.string().transform((v) => [...new Set(v.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))]), id = z.guid(), optId = z.string().transform((v) => v || null).pipe(z.guid().nullable());
const link = z.string().transform((v) => v || null).refine((v) => !v || /^(\/|https:\/\/)/.test(v), "Links start with / or https://"), optPhone = z.string().transform((v, c) => { if (!v) return null; const r = phoneSchema.safeParse(v); if (!r.success) { c.addIssue({ code: "custom", message: r.error.issues[0].message }); return null; } return r.data; });
const optEmail = z.union([z.literal("").transform(() => null), emailSchema]), name = z.string().min(1, "Give it a name.").max(120);
const TABLES = {
  categories: z.object({ name, description: opt(300), sort: int(0, 999), is_active: bool }),
  option_groups: z.object({ name, min_select: int(0, 20), max_select: int(1, 20), sort: int(0, 999) }).transform((v) => ({ ...v, is_sample: false })),
  options: z.object({ group_id: id, name, price_cents: money, sort: int(0, 999), is_available: bool }),
  promotions: z.object({ name, code: z.string().toUpperCase().transform((v) => v || null).refine((v) => !v || /^[A-Z0-9_-]{3,24}$/.test(v), "Codes are 3 to 24 letters and numbers, no spaces."), kind: z.enum(["percent", "fixed", "free_delivery"]), amount: z.string(), max_discount_cents: optMoney, min_spend_cents: optMoney.transform((v) => v ?? 0), starts_at: when, ends_at: when, max_redemptions: optInt(1, 1e6), max_per_customer: optInt(1, 1000), location_id: optId, is_active: bool })
    .transform(({ amount, ...v }, c) => { const n = Number(amount.replace(/[R%\s]/gi, "").replace(",", ".")); if (v.kind === "free_delivery") return { ...v, value: 0, is_sample: false }; if (!(n > 0) || (v.kind === "percent" && (n > 100 || !Number.isInteger(n)))) c.addIssue({ code: "custom", message: v.kind === "percent" ? "Enter a whole percentage from 1 to 100." : "Enter the discount in rand." }); return { ...v, value: v.kind === "percent" ? n : Math.round(n * 100), is_sample: false }; }),
  delivery_zones: z.object({ location_id: id, name, suburbs: list.refine((v) => v.length > 0, "Add at least one suburb."), fee_cents: money, min_order_cents: optMoney.transform((v) => v ?? 0), free_over_cents: optMoney, eta_min: int(1, 600), eta_max: int(1, 600), sort: int(0, 999), is_active: bool }).refine((v) => v.eta_max >= v.eta_min, "The longest delivery time must be more than the shortest.").transform((v) => ({ ...v, is_sample: false })),
  drivers: z.object({ location_id: optId, name, phone: optPhone, is_active: bool }),
  location_closures: z.object({ location_id: id, closed_on: z.iso.date("Choose a date."), reason: opt(120) }),
  locations: z.object({ name, address: opt(200), suburb: opt(80), postal_code: opt(4), phone: optPhone, whatsapp: optPhone, email: optEmail, sort: int(0, 999), is_active: bool }),
  banners: z.object({ title: name, body: opt(300), link_url: link, link_label: opt(40), starts_at: when, ends_at: when, sort: int(0, 999), is_active: bool }),
  testimonials: z.object({ author: name, quote: z.string().min(3, "Enter the quote.").max(500), source: opt(80), sort: int(0, 999), is_active: bool }),
} as const;
type Table = keyof typeof TABLES;
const HAS_SLUG = ["categories", "locations"];

export async function saveRow(_: FormState, f: FormData): Promise<FormState> {
  const table = s(f, "_table") as Table, rowId = s(f, "_id");
  if (!Object.hasOwn(TABLES, table)) return { error: "Unknown record." };
  const shape = Object.fromEntries([...new Set([...f.keys()])].filter((k) => !k.startsWith("_") && !k.startsWith("$")).map((k) => [k, s(f, k)]));
  for (const k of s(f, "_checks").split(",").filter(Boolean)) shape[k] ??= "";
  const v = TABLES[table].safeParse(shape);
  if (!v.success) return { error: v.error.issues[0].message };
  const db = await userClient(), row: Record<string, unknown> = { ...v.data };
  if (!rowId && HAS_SLUG.includes(table)) row.slug = slugify(String(row.name)) || randomUUID().slice(0, 8);
  const { data, error } = rowId ? await db.from(table).update(row).eq("id", rowId).select("id") : await db.from(table).insert(row).select("id");
  if (error) return { error: friendly(error) };
  if (!data?.length) return { error: "You don't have permission to do that." };
  refresh(); return { ok: "Saved." };
}
export async function deleteRow(table: string, rowId: string): Promise<FormState> {
  if (!Object.hasOwn(TABLES, table)) return { error: "Unknown record." };
  const { data, error } = await (await userClient()).from(table).delete().eq("id", rowId).select("id");
  if (error || !data?.length) return { error: error ? friendly(error) : "You don't have permission to do that." };
  refresh(); return { ok: "Deleted." };
}

// ---------- Products ----------
const productSchema = z.object({ name, category_id: id, description: opt(1000), price_cents: money, special_price_cents: optMoney, special_starts_at: when, special_ends_at: when, ingredients: opt(1000), portion_size: opt(60), prep_minutes: optInt(0, 600), sort: int(0, 999), is_active: bool, is_featured: bool, is_popular: bool })
  .refine((v) => v.special_price_cents === null || v.special_price_cents < v.price_cents, "The special price must be lower than the normal price.");
const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };
export async function saveProduct(_: FormState, f: FormData): Promise<FormState> {
  const db = await userClient(), rowId = s(f, "_id");
  const keys = Object.keys(productSchema.shape), v = productSchema.safeParse(Object.fromEntries(keys.map((k) => [k, s(f, k)])));
  if (!v.success) return { error: v.error.issues[0].message };
  const file = f.get("image"), hasFile = file instanceof File && file.size > 0;
  if (hasFile && (!IMAGE_TYPES[file.type] || file.size > 5 * 1024 * 1024)) return { error: "Use a JPG, PNG, WebP or AVIF photo smaller than 5 MB." };
  const row = { ...v.data, allergens: f.getAll("allergens").map(String), dietary: f.getAll("dietary").map(String), is_sample: false };
  const q = rowId ? db.from("products").update(row).eq("id", rowId) : db.from("products").insert({ ...row, slug: `${slugify(row.name)}-${randomUUID().slice(0, 4)}` });
  const { data, error } = await q.select("id"); if (error) return { error: friendly(error) }; if (!data?.length) return { error: "You don't have permission to do that." };
  const pid = data[0].id as string, problems: string[] = [], note = (e: { code?: string; message: string } | null) => { if (e) problems.push(friendly(e)); };
  // Extras and locations: add what is ticked, remove what is not.
  const groups = f.getAll("groups").map(String), locs = f.getAll("locations").map(String);
  const { data: oldG } = await db.from("product_option_groups").select("group_id").eq("product_id", pid), { data: oldL } = await db.from("product_locations").select("location_id").eq("product_id", pid);
  if (groups.length) note((await db.from("product_option_groups").upsert(groups.map((group_id, sort) => ({ product_id: pid, group_id, sort })), { onConflict: "product_id,group_id" })).error);
  const dropG = (oldG ?? []).map((x) => x.group_id).filter((x) => !groups.includes(x)); if (dropG.length) note((await db.from("product_option_groups").delete().eq("product_id", pid).in("group_id", dropG)).error);
  const addL = locs.filter((l) => !(oldL ?? []).some((x) => x.location_id === l)); if (addL.length) note((await db.from("product_locations").insert(addL.map((location_id) => ({ product_id: pid, location_id })))).error);
  const dropL = (oldL ?? []).map((x) => x.location_id).filter((x) => !locs.includes(x)); if (dropL.length) note((await db.from("product_locations").delete().eq("product_id", pid).in("location_id", dropL)).error);
  if (hasFile) {
    const path = `products/${pid}/${randomUUID()}.${IMAGE_TYPES[file.type]}`, up = await db.storage.from("product-media").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (up.error) problems.push("The photo didn't upload. Everything else was saved.");
    else { const url = db.storage.from("product-media").getPublicUrl(path).data.publicUrl; await db.from("product_images").delete().eq("product_id", pid); note((await db.from("product_images").insert({ product_id: pid, url, alt: row.name })).error); }
  }
  refresh(); if (problems.length) return { error: problems[0] };
  if (!rowId) redirect(`/admin/menu/${pid}?saved=1`); return { ok: "Saved. Customers see it now." };
}
export async function deleteProduct(pid: string): Promise<FormState> { const { data, error } = await (await userClient()).from("products").delete().eq("id", pid).select("id"); if (error || !data?.length) return { error: error ? friendly(error) : "You don't have permission to do that." }; refresh(); redirect("/admin/menu"); }

// ---------- Delivery, hours, settings ----------
export async function saveHours(_: FormState, f: FormData): Promise<FormState> {
  const db = await userClient(), location_id = s(f, "location_id"), service = s(f, "service"), rows = [], closed: number[] = [];
  for (let d = 0; d < 7; d++) { if (f.get(`open${d}`) !== "on") { closed.push(d); continue; } const opens = s(f, `from${d}`), closes = s(f, `to${d}`); if (!/^\d\d:\d\d$/.test(opens) || !/^\d\d:\d\d$/.test(closes) || closes <= opens) return { error: "Each open day needs a closing time later than its opening time." }; rows.push({ location_id, service, weekday: d, opens, closes }); }
  if (rows.length) { const { error } = await db.from("operating_hours").upsert(rows, { onConflict: "location_id,service,weekday" }); if (error) return { error: friendly(error) }; }
  if (closed.length) { const { error } = await db.from("operating_hours").delete().eq("location_id", location_id).eq("service", service).in("weekday", closed); if (error) return { error: friendly(error) }; }
  refresh(); return { ok: "Hours saved." };
}
export async function saveServices(_: FormState, f: FormData): Promise<FormState> {
  const db = await userClient(), lid = s(f, "location_id"), mail = optEmail.safeParse(s(f, "order_email")); if (!mail.success) return { error: "Enter a valid email address for order alerts." };
  const { data, error } = await db.from("locations").update({ delivery_enabled: f.get("delivery_enabled") === "on", collection_enabled: f.get("collection_enabled") === "on", delivery_paused_reason: s(f, "delivery_paused_reason").slice(0, 160) || null }).eq("id", lid).select("id");
  if (error || !data?.length) return { error: error ? friendly(error) : "You don't have permission to do that." };
  const r = await db.from("location_alerts").upsert({ location_id: lid, order_email: mail.data }, { onConflict: "location_id" }); refresh(); return r.error ? { error: friendly(r.error) } : { ok: "Saved." };
}
export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  const db = await userClient(), url = (v: string) => (!v || /^https:\/\//.test(v)); if (!url(s(f, "instagram")) || !url(s(f, "facebook"))) return { error: "Social links must start with https://" };
  const methods = { online: f.get("online") === "on", cash_on_collection: f.get("cash_on_collection") === "on", manual_eft: f.get("manual_eft") === "on" };
  if (!Object.values(methods).some(Boolean)) return { error: "Keep at least one payment method on." }; if (methods.manual_eft && !s(f, "eft")) return { error: "Add your bank details before turning on manual EFT." };
  const { data: old } = await db.from("settings").select("value").eq("key", "brand").maybeSingle();
  for (const [key, value] of [["brand", { ...(old?.value ?? {}), name: "Studio411", intro: s(f, "intro").slice(0, 240), tagline: s(f, "tagline").slice(0, 80), about: s(f, "about").slice(0, 400), instagram: s(f, "instagram"), facebook: s(f, "facebook") }], ["payment_methods", methods], ["eft_details", { text: s(f, "eft").slice(0, 600) }]] as const) {
    const { data, error } = await db.from("settings").update({ value }).eq("key", key).select("key"); if (error || !data?.length) return { error: error ? friendly(error) : "You don't have permission to do that." }; }
  refresh(); return { ok: "Settings saved." };
}
export async function confirmItem(key: "hours" | "zones" | "contact") { const db = await userClient(), { data } = await db.from("settings").select("value").eq("key", "confirmations").maybeSingle(); await db.from("settings").update({ value: { ...(data?.value ?? {}), [key]: true } }).eq("key", "confirmations"); refresh(); }
/** Takes every placeholder off the site in one go. Past orders keep their own copy of names and prices. */
export async function removeSamples(): Promise<FormState> { const db = await userClient(); for (const t of ["products", "option_groups", "delivery_zones", "promotions"]) { const { error } = await db.from(t).delete().eq("is_sample", true); if (error) return { error: friendly(error) }; } refresh(); return { ok: "Sample content removed." }; }

// ---------- Staff ----------
export async function saveStaff(_: FormState, f: FormData): Promise<FormState> {
  const me = await getStaff(); if (!me?.permissions.includes("staff.manage") || me.location_id) return { error: "You don't have permission to do that." };
  const v = z.object({ display_name: name, role_key: z.string().regex(/^[a-z]+$/), location_id: optId, is_active: bool }).safeParse(Object.fromEntries(["display_name", "role_key", "location_id", "is_active"].map((k) => [k, s(f, k)]))); if (!v.success) return { error: v.error.issues[0].message };
  const db = await userClient(); let uid = s(f, "_id"), msg = "Saved.";
  if (uid) { const { data, error } = await db.from("staff").update(v.data).eq("user_id", uid).select("user_id"); if (error || !data?.length) return { error: error ? friendly(error) : "You can't change your own access. Ask another owner." }; }
  else {
    const mail = emailSchema.safeParse(s(f, "email").toLowerCase()); if (!mail.success) return { error: mail.error.issues[0].message };
    const { data: p } = await serviceClient().from("profiles").select("id").eq("email", mail.data).maybeSingle();
    if (!p) return { error: "No account uses that email yet. Ask them to create one on the Account page of the shop first, then add them here." };
    uid = p.id; msg = "Added. They sign in here with their shop email and password.";
    const { error } = await db.from("staff").insert({ ...v.data, is_active: true, user_id: uid, email: mail.data }); if (error) return { error: friendly(error) };
  }
  refresh(); return { ok: msg };
}
export async function removeStaff(uid: string): Promise<FormState> { const { data, error } = await (await userClient()).from("staff").delete().eq("user_id", uid).select("user_id"); refresh(); return error || !data?.length ? { error: "You can't remove your own access." } : { ok: "Removed." }; }
