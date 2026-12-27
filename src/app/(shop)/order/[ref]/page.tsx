import type { Metadata } from "next";
import Link from "next/link";
import { OrderView } from "@/components/shop/order-view";
import { serviceClient } from "@/lib/supabase";
import type { Order } from "@/lib/types";
export const metadata: Metadata = { title: "Your order", robots: { index: false }, referrer: "no-referrer" };
export default async function OrderPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ t?: string; from?: string }> }) {
  const { ref } = await params, { t, from } = await searchParams, db = serviceClient();
  const { data } = t && /^[0-9a-f-]{36}$/i.test(t) ? await db.rpc("track_order", { p_reference: ref, p_token: t }) : { data: null };
  if (!data) return <div className="wrap py-16"><h1>We need to check it&apos;s you</h1><p className="mt-4">Enter your order number and the email or phone number you used.</p><Link href="/track" className="btn btn-main mt-6">Track an order</Link></div>;
  const o = data as Order, eft = o.payment_method === "manual_eft" ? (await db.from("settings").select("value").eq("key", "eft_details").maybeSingle()).data?.value?.text : undefined;
  return <OrderView order={o} from={from} eft={eft} test={o.is_test} />;
}
