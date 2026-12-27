"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { siteUrl } from "@/lib/env";
import { withinLimit } from "@/lib/server";
import { getUser, serviceClient, userClient } from "@/lib/supabase";
import { email, phone } from "@/lib/validate";
import type { Order } from "@/lib/types";

export type FormState = { error?: string; ok?: string } | null;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const first = (e: z.ZodError) => e.issues[0].message;

export async function chooseLocation(slug: string) {
  if (/^[a-z0-9-]{1,60}$/.test(slug)) (await cookies()).set("location", slug, { maxAge: 31536000, sameSite: "lax", path: "/" });
  revalidatePath("/", "layout");
}
export async function toggleFavourite(productId: string, on: boolean) {
  const u = await getUser(); if (!u) return false;
  const db = await userClient();
  const { error } = on ? await db.from("favourites").upsert({ user_id: u.id, product_id: productId }, { onConflict: "user_id,product_id", ignoreDuplicates: true }) : await db.from("favourites").delete().eq("user_id", u.id).eq("product_id", productId);
  revalidatePath("/account/favourites");
  return !error;
}
export async function findOrder(_: FormState, f: FormData): Promise<FormState> {
  if (!(await withinLimit("track", 10, 600))) return { error: "Too many tries. Wait a few minutes and try again." };
  const { data } = await serviceClient().rpc("track_order", { p_reference: str(f, "reference"), p_contact: str(f, "contact") });
  if (!data) return { error: "We couldn't match that order number with those contact details. Check both and try again." };
  redirect(`/order/${(data as Order).reference}?t=${(data as Order).token}`);
}
export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const { error } = await (await userClient()).auth.signInWithPassword({ email: str(f, "email"), password: String(f.get("password") ?? "") });
  if (error) return { error: error.code === "email_not_confirmed" ? "Confirm your email address first. We sent you a link." : error.status === 429 ? "Too many tries. Wait a few minutes." : "That email and password don't match." };
  const next = str(f, "next"); redirect(/^\/(?![/\\])/.test(next) ? next : "/account/orders");
}
export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  const v = z.object({ full_name: z.string().min(2, "Enter your name."), email, phone, password: z.string().min(10, "Use at least 10 characters for your password.").max(72) }).safeParse({ full_name: str(f, "full_name"), email: str(f, "email"), phone: str(f, "phone"), password: String(f.get("password") ?? "") });
  if (!v.success) return { error: first(v.error) };
  const { data, error } = await (await userClient()).auth.signUp({ email: v.data.email, password: v.data.password, options: { data: { full_name: v.data.full_name, phone: v.data.phone }, emailRedirectTo: `${siteUrl()}/auth/confirm?next=/account/orders` } });
  if (error) return { error: error.code === "user_already_exists" ? "There is already an account with that email. Sign in instead." : error.code === "weak_password" ? "Choose a stronger password." : "We couldn't create your account. Try again in a few minutes." };
  if (!data.session) return { ok: "Check your email and open the link to finish creating your account." };
  redirect("/account/orders");
}
export async function signOut() { await (await userClient()).auth.signOut(); redirect("/account"); }
export async function requestReset(_: FormState, f: FormData): Promise<FormState> {
  await (await userClient()).auth.resetPasswordForEmail(str(f, "email"), { redirectTo: `${siteUrl()}/auth/confirm?next=/account/password` });
  return { ok: "If there is an account with that email, we've sent a link to reset the password." };
}
export async function changePassword(_: FormState, f: FormData): Promise<FormState> {
  const p = String(f.get("password") ?? ""); if (p.length < 10) return { error: "Use at least 10 characters." };
  const { error } = await (await userClient()).auth.updateUser({ password: p });
  return error ? { error: error.code === "same_password" ? "Choose a password you haven't used here." : "We couldn't change it. Sign in again and retry." } : { ok: "Password changed." };
}
export async function saveProfile(_: FormState, f: FormData): Promise<FormState> {
  const u = await getUser(); if (!u) redirect("/account");
  const v = z.object({ full_name: z.string().min(2, "Enter your name.").max(120), phone }).safeParse({ full_name: str(f, "full_name"), phone: str(f, "phone") });
  if (!v.success) return { error: first(v.error) };
  const { error } = await (await userClient()).from("profiles").upsert({ id: u.id, email: u.email, ...v.data, marketing_opt_in: f.get("marketing") === "on" });
  revalidatePath("/account"); return error ? { error: "Your details weren't saved. Try again." } : { ok: "Details saved." };
}
export async function saveAddress(_: FormState, f: FormData): Promise<FormState> {
  const u = await getUser(); if (!u) redirect("/account");
  const v = z.object({ label: z.string().min(1, "Name this address, like Home or Work.").max(40), street: z.string().min(4, "Enter the street address.").max(200), suburb: z.string().min(2, "Enter the suburb.").max(80), postal_code: z.string().regex(/^\d{4}$/, "Enter a 4-digit postal code."), instructions: z.string().max(300) })
    .safeParse(Object.fromEntries(["label", "street", "suburb", "postal_code", "instructions"].map((k) => [k, str(f, k)])));
  if (!v.success) return { error: first(v.error) };
  const { error } = await (await userClient()).from("customer_addresses").insert({ ...v.data, user_id: u.id });
  revalidatePath("/account/addresses"); return error ? { error: "The address wasn't saved. Try again." } : { ok: "Address saved." };
}
export async function deleteAddress(id: string) { await (await userClient()).from("customer_addresses").delete().eq("id", id); revalidatePath("/account/addresses"); }
