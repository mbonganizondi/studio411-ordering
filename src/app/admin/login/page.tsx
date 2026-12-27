import { redirect } from "next/navigation";
import { ActionForm } from "@/components/shop/forms";
import { Wordmark } from "@/components/shop/brand";
import { orderingConfigured } from "@/lib/env";
import { getStaff } from "@/lib/server";
import { staffSignIn } from "../actions";
export const metadata = { title: "Staff sign in", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Login() { if (await getStaff()) redirect("/admin/orders"); return <main className="grid min-h-dvh place-items-center bg-yolk p-4"><div className="w-full max-w-md border-t-8 border-ink bg-white p-7"><Wordmark className="text-2xl" /><h1 className="mb-6 mt-6 text-3xl">Staff sign in</h1>{orderingConfigured() ? <ActionForm action={staffSignIn} button="Sign in" fields={[{ name: "email", label: "Email", type: "email", autoComplete: "username" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} /> : <p className="notice notice-bad">Setup isn&apos;t finished. Add SUPABASE_SECRET_KEY to the hosting settings, then redeploy.</p>}</div></main>; }
