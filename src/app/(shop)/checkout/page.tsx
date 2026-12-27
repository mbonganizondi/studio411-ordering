import { CheckoutForm } from "@/components/shop/checkout-form";
import { env, orderingConfigured } from "@/lib/env";
import { getStorefront } from "@/lib/storefront";
import { getUser, userClient } from "@/lib/supabase";
export const metadata = { title: "Checkout" };
export default async function CheckoutPage() {
  const s = await getStorefront(), l = s.location, u = await getUser(), db = await userClient(); if (!l) return null;
  if (!orderingConfigured()) return <div className="wrap py-14"><h1>Online ordering opens soon</h1><p className="mt-4">You can browse the menu, but we can&apos;t take orders here yet.</p></div>;
  const [{ data: p }, { data: a }] = u ? await Promise.all([db.from("profiles").select("full_name,phone").eq("id", u.id).maybeSingle(), db.from("customer_addresses").select("*").eq("user_id", u.id).order("created_at")]) : [{ data: null }, { data: [] }];
  return <div className="wrap pt-8"><h1>Checkout</h1><CheckoutForm locationId={l.id} pickup={[l.name, l.address, l.suburb].filter(Boolean).join(", ")} zones={s.zones} delivery={l.delivery.enabled} collection={l.collection.enabled} methods={s.settings.payment_methods ?? { online: true, cash_on_collection: false, manual_eft: false }} profile={{ name: p?.full_name ?? "", phone: p?.phone ?? "", email: u?.email ?? "" }} addresses={a ?? []} signedIn={!!u} test={env.paymentProvider === "test"} /></div>;
}
