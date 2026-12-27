"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { env, testSecret } from "@/lib/env";
import { signTest } from "@/lib/payments/test-gateway";
import { handleWebhook } from "@/lib/payments/webhook";
import { serviceClient } from "@/lib/supabase";
/** Plays the gateway: sends a signed message through the same handler a real one uses, then returns the customer. */
export async function simulate(f: FormData) {
  if (env.paymentProvider !== "test") return;
  const db = serviceClient(), outcome = String(f.get("outcome"));
  const { data: p } = await db.from("payments").select("id,amount_cents,order_id").eq("id", String(f.get("id"))).eq("provider", "test").single(); if (!p) return;
  const { data: o } = await db.from("orders").select("reference,access_token").eq("id", p.order_id).single();
  const body = JSON.stringify({ id: randomUUID(), paymentId: p.id, outcome, amountCents: p.amount_cents });
  await handleWebhook("test", body, new Headers({ "x-test-signature": signTest(testSecret(), body) }));
  redirect(`/order/${o!.reference}?t=${o!.access_token}&from=${outcome === "cancelled" ? "cancelled" : "payment"}`);
}
