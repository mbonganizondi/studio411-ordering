import { redirect } from "next/navigation";
import { ActionForm } from "@/components/shop/forms";
import { getUser } from "@/lib/supabase";
import { requestReset, signIn, signUp } from "../actions";
export const metadata = { title: "Account" };
export default async function Account({ searchParams }: { searchParams: Promise<{ next?: string; link?: string }> }) {
  const { next, link } = await searchParams; if (await getUser()) redirect("/account/orders");
  return <div className="wrap pt-8"><h1>Your account</h1><p className="mt-3 max-w-prose">Optional. Save addresses, see past orders and order your favourites again.</p>{link === "expired" && <p className="notice notice-bad mt-5">That link has expired or was already used. Sign in, or ask for a new one.</p>}
    <div className="mt-8 grid gap-14 md:grid-cols-2"><section><h2 className="counter mb-5 pb-3 text-2xl">Sign in</h2><ActionForm action={signIn} button="Sign in" hidden={{ next: next ?? "" }} fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "password", label: "Password", type: "password", autoComplete: "current-password" }]} />
      <details className="mt-6"><summary className="link">Forgot your password?</summary><div className="pt-4"><ActionForm action={requestReset} button="Send reset link" fields={[{ name: "email", label: "Email", type: "email", autoComplete: "email" }]} /></div></details></section>
      <section><h2 className="counter mb-5 pb-3 text-2xl">Create an account</h2><ActionForm action={signUp} button="Create account" fields={[{ name: "full_name", label: "Name", autoComplete: "name" }, { name: "email", label: "Email", type: "email", autoComplete: "email" }, { name: "phone", label: "Mobile number", type: "tel", autoComplete: "tel" }, { name: "password", label: "Password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." }]} /></section></div></div>;
}
