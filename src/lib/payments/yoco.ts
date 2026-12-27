import { createHmac, timingSafeEqual } from "node:crypto";
import { WebhookRejected, type Gateway } from "./types";

type YocoEvent = { id: string; type: string; payload: { id: string; amount: number; currency: string; status: string; mode?: string; metadata?: Record<string, string> } };

/** Yoco signs webhooks with the Standard Webhooks scheme: HMAC-SHA256 over "id.timestamp.body". */
export const yocoSignature = (secret: string, id: string, ts: string, body: string) => createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${ts}.${body}`).digest("base64");

export function yoco(cfg: { secretKey: string; webhookSecret: string }, http: typeof fetch = fetch): Gateway {
  const mode = cfg.secretKey.startsWith("sk_live") ? "live" : "test";
  return {
    id: "yoco", label: "Yoco", mode, isConfigured: () => Boolean(cfg.secretKey && cfg.webhookSecret),
    async createCheckout(i) {
      const r = await http("https://payments.yoco.com/api/checkouts", {
        method: "POST", signal: AbortSignal.timeout(15_000),
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.secretKey}`, "idempotency-key": i.paymentId },
        body: JSON.stringify({ amount: i.amountCents, currency: "ZAR", successUrl: i.returnUrl, cancelUrl: i.cancelUrl, failureUrl: i.cancelUrl, externalId: i.reference, metadata: { paymentId: i.paymentId, reference: i.reference } }),
      });
      if (!r.ok) throw new Error(`Yoco answered ${r.status}`);
      const c = (await r.json()) as { id: string; redirectUrl: string };
      return { kind: "redirect", url: c.redirectUrl, providerReference: c.id };
    },
    async verifyWebhook(body, headers) {
      const id = headers.get("webhook-id"), ts = headers.get("webhook-timestamp"), sigs = headers.get("webhook-signature");
      if (!id || !ts || !sigs) throw new WebhookRejected("missing signature headers");
      if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) throw new WebhookRejected("message is too old");
      const expected = Buffer.from(yocoSignature(cfg.webhookSecret, id, ts, body));
      const ok = sigs.split(" ").some((s) => { const g = Buffer.from(s.split(",")[1] ?? ""); return g.length === expected.length && timingSafeEqual(g, expected); });
      if (!ok) throw new WebhookRejected("signature does not match");
      const e = JSON.parse(body) as YocoEvent, p = e.payload;
      const outcome = ({ "payment.succeeded": "succeeded", "payment.failed": "failed" } as const)[e.type as "payment.succeeded"];
      // Yoco sends every payment on the account here, including ones that are not from this shop.
      if (!outcome || !p.metadata?.paymentId) return null;
      if (p.currency !== "ZAR" || (p.mode && p.mode !== mode)) throw new WebhookRejected("wrong currency or mode");
      return { eventId: id, paymentId: p.metadata.paymentId, outcome, amountCents: p.amount, providerReference: p.id, raw: e };
    },
  };
}
