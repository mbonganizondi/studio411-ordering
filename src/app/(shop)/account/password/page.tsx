import { AccountShell } from "@/components/shop/account-shell";
import { ActionForm } from "@/components/shop/forms";
import { getUser, userClient } from "@/lib/supabase";
import { changePassword, saveProfile } from "../../actions";
export const metadata = { title: "Your details" };
export default async function Details() {
  const u = await getUser(), { data: p } = u ? await (await userClient()).from("profiles").select("*").eq("id", u.id).maybeSingle() : { data: null };
  return <AccountShell tab="password"><div className="grid gap-12 md:grid-cols-2"><section><h2 className="mb-4 text-2xl">Details</h2><p className="mb-4">Signed in as {u?.email}</p><ActionForm action={saveProfile} button="Save details" fields={[{ name: "full_name", label: "Name", autoComplete: "name", defaultValue: p?.full_name ?? "" }, { name: "phone", label: "Mobile number", type: "tel", autoComplete: "tel", defaultValue: p?.phone ?? "" }]}><label className="flex items-center gap-3"><input type="checkbox" name="marketing" className="size-5 accent-ink" defaultChecked={p?.marketing_opt_in} />Email me about specials</label></ActionForm></section>
    <section><h2 className="mb-4 text-2xl">Change password</h2><ActionForm action={changePassword} button="Change password" fields={[{ name: "password", label: "New password", type: "password", autoComplete: "new-password", hint: "At least 10 characters." }]} /></section></div></AccountShell>;
}
