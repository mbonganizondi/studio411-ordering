import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { rand } from "@/lib/format";
import { serviceClient } from "@/lib/supabase";
import { simulate } from "./action";
export const metadata = { title: "Test payment", robots: { index: false } };
export default async function TestPay({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (env.paymentProvider !== "test" || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: p } = await serviceClient().from("payments").select("*").eq("id", id).eq("provider", "test").maybeSingle(); if (!p) notFound();
  return <div className="wrap max-w-xl py-10"><div className="border-8 border-chilli p-6"><p className="font-bold text-chilli">Test payment. No money moves.</p><h1 className="mt-3">{rand(p.amount_cents)}</h1><p className="mt-3">This page stands in for the real payment page. Choose what should happen.</p>
    {p.status !== "pending" && <p className="notice mt-4">This payment already {p.status === "succeeded" ? "succeeded" : "ended"}.</p>}
    <form action={simulate} className="mt-6 grid gap-3"><input type="hidden" name="id" value={id} /><button className="btn btn-main min-h-14" name="outcome" value="succeeded">Payment succeeds</button><button className="btn btn-danger" name="outcome" value="failed">Payment fails</button><button className="btn btn-line" name="outcome" value="cancelled">Customer cancels</button></form></div></div>;
}
