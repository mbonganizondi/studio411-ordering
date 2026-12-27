import { AccountShell } from "@/components/shop/account-shell";
import { ActionForm } from "@/components/shop/forms";
import { userClient } from "@/lib/supabase";
import { deleteAddress, saveAddress } from "../../actions";
export const metadata = { title: "Addresses" };
export default async function Addresses() {
  const { data } = await (await userClient()).from("customer_addresses").select("*").order("created_at");
  return <AccountShell tab="addresses"><div className="grid gap-12 md:grid-cols-2"><div>{data?.length ? <ul className="divide-y divide-line border-y border-line">{data.map((a) => <li key={a.id} className="flex items-start justify-between gap-4 py-4"><div><p className="font-bold">{a.label}</p><p>{a.street}, {a.suburb}, {a.postal_code}</p>{a.instructions && <p className="text-ink-soft">{a.instructions}</p>}</div><form action={deleteAddress.bind(null, a.id)}><button className="btn btn-line btn-sm" aria-label={`Remove ${a.label}`}>Remove</button></form></li>)}</ul> : <p>No saved addresses yet.</p>}</div>
    <section><h2 className="mb-4 text-2xl">Add an address</h2><ActionForm reset action={saveAddress} button="Save address" fields={[{ name: "label", label: "Name", defaultValue: "Home" }, { name: "street", label: "Street address", autoComplete: "address-line1" }, { name: "suburb", label: "Suburb" }, { name: "postal_code", label: "Postal code", inputMode: "numeric", maxLength: 4 }, { name: "instructions", label: "Delivery instructions (optional)", required: false }]} /></section></div></AccountShell>;
}
