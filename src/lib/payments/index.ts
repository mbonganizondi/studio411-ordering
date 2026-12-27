import "server-only";
import { env, siteUrl, testSecret } from "../env";
import { serviceClient } from "../supabase";
import { payfast } from "./payfast";
import { testGateway } from "./test-gateway";
import { yoco } from "./yoco";
import { type CheckoutResult, type Gateway } from "./types";

const registry: Record<string, () => Gateway> = {
  test: () => testGateway({ secret: testSecret(), siteUrl: siteUrl() }),
  payfast: () => payfast({ mode: process.env.PAYFAST_MODE === "live" ? "live" : "sandbox", merchantId: process.env.PAYFAST_MERCHANT_ID ?? "", merchantKey: process.env.PAYFAST_MERCHANT_KEY ?? "", passphrase: process.env.PAYFAST_PASSPHRASE ?? "" }),
  yoco: () => yoco({ secretKey: process.env.YOCO_SECRET_KEY ?? "", webhookSecret: process.env.YOCO_WEBHOOK_SECRET ?? "" }),
};
export function activeGateway(): Gateway {
  const make = registry[env.paymentProvider];
  if (!make) throw new Error(`Unknown PAYMENT_PROVIDER "${env.paymentProvider}"`);
  return make();
}
/** Gateway for an incoming message. A previous gateway still works after switching; the simulator only while active. */
export function webhookGateway(id: string): Gateway | null {
  if (!Object.hasOwn(registry, id) || (id === "test" && env.paymentProvider !== "test")) return null;
  const g = registry[id](); return g.isConfigured() ? g : null;
}
export async function beginPayment(order: { id: string; reference: string; token: string; name: string; email: string; phone: string }): Promise<CheckoutResult> {
  const g = activeGateway(), db = serviceClient();
  if (!g.isConfigured()) throw new Error(`${g.label} has no credentials`);
  const { data, error } = await db.rpc("start_payment", { p_order: order.id, p_provider: g.id, p_mode: g.mode });
  if (error) throw error;
  if (!data.ok) throw new Error(data.message);
  const back = `${siteUrl()}/order/${order.reference}?t=${order.token}`;
  const r = await g.createCheckout({ paymentId: data.payment_id, reference: order.reference, amountCents: data.amount_cents, customer: order, returnUrl: `${back}&from=payment`, cancelUrl: `${back}&from=cancelled`, webhookUrl: `${siteUrl()}/api/webhooks/${g.id}` });
  if (r.kind === "redirect" && r.providerReference) await db.rpc("set_payment_reference", { p_payment: data.payment_id, p_reference: r.providerReference });
  return r;
}
