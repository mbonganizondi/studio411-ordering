import { createHash, timingSafeEqual } from "node:crypto";
import { WebhookRejected, type Gateway } from "./types";

/** PHP's urlencode(), which PayFast signatures are built with. */
export const phpEncode = (s: string) => encodeURIComponent(s).replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, "+");
export const payfastSignature = (pairs: [string, string][], passphrase?: string) => {
  const q = pairs.map(([k, v]) => `${k}=${phpEncode(v)}`).join("&") + (passphrase ? `&passphrase=${phpEncode(passphrase.trim())}` : "");
  return createHash("md5").update(q).digest("hex");
};

export function payfast(cfg: { mode: "sandbox" | "live"; merchantId: string; merchantKey: string; passphrase: string }, http: typeof fetch = fetch): Gateway {
  const host = cfg.mode === "live" ? "https://www.payfast.co.za" : "https://sandbox.payfast.co.za";
  return {
    id: "payfast", label: "PayFast", mode: cfg.mode === "live" ? "live" : "test",
    isConfigured: () => Boolean(cfg.merchantId && cfg.merchantKey),
    async createCheckout(i) {
      const [first, ...rest] = i.customer.name.trim().split(/\s+/);
      // PayFast signs fields in this exact order, leaving out empty ones.
      const pairs = ([
        ["merchant_id", cfg.merchantId], ["merchant_key", cfg.merchantKey], ["return_url", i.returnUrl], ["cancel_url", i.cancelUrl], ["notify_url", i.webhookUrl],
        ["name_first", first.slice(0, 100)], ["name_last", rest.join(" ").slice(0, 100)], ["email_address", i.customer.email],
        ["m_payment_id", i.paymentId], ["amount", (i.amountCents / 100).toFixed(2)], ["item_name", `Studio411 order ${i.reference}`],
      ] as [string, string][]).map(([k, v]) => [k, v.trim()] as [string, string]).filter(([, v]) => v !== "");
      return { kind: "form", action: `${host}/eng/process`, fields: { ...Object.fromEntries(pairs), signature: payfastSignature(pairs, cfg.passphrase) } };
    },
    async verifyWebhook(body) {
      const all = [...new URLSearchParams(body)], data = Object.fromEntries(all), signed: [string, string][] = [];
      for (const p of all) { if (p[0] === "signature") break; signed.push(p); }
      const expected = Buffer.from(payfastSignature(signed, cfg.passphrase)), given = Buffer.from(data.signature ?? "");
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new WebhookRejected("signature does not match");
      if (data.merchant_id !== cfg.merchantId) throw new WebhookRejected("wrong merchant");
      // Ask PayFast directly whether it sent this message. A network fault throws, so PayFast will retry.
      const r = await http(`${host}/eng/query/validate`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: signed.map(([k, v]) => `${k}=${phpEncode(v)}`).join("&"), signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`PayFast validation answered ${r.status}`);
      if (!(await r.text()).trim().startsWith("VALID")) throw new WebhookRejected("PayFast did not recognise this message");
      const outcome = ({ COMPLETE: "succeeded", FAILED: "failed", CANCELLED: "cancelled" } as const)[data.payment_status as "COMPLETE"];
      if (!outcome) return null;
      return { eventId: `${data.pf_payment_id}:${data.payment_status}`, paymentId: data.m_payment_id, outcome, amountCents: Math.round(Number(data.amount_gross) * 100), providerReference: data.pf_payment_id ?? null, raw: data };
    },
  };
}
