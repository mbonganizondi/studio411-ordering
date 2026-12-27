import { createHmac, timingSafeEqual } from "node:crypto";
import { WebhookRejected, type Gateway } from "./types";

export const signTest = (secret: string, body: string) => createHmac("sha256", secret).update(body).digest("hex");
/** Built-in simulator. No money moves, but messages are signed and verified exactly like a real gateway's. */
export function testGateway(cfg: { secret: string; siteUrl: string }): Gateway {
  return {
    id: "test", label: "Test payments", mode: "test", isConfigured: () => true,
    async createCheckout(i) { return { kind: "redirect", url: `${cfg.siteUrl}/pay/test/${i.paymentId}` }; },
    async verifyWebhook(body, headers) {
      const a = Buffer.from(signTest(cfg.secret, body)), b = Buffer.from(headers.get("x-test-signature") ?? "");
      if (a.length !== b.length || !timingSafeEqual(a, b)) throw new WebhookRejected("signature does not match");
      const e = JSON.parse(body); return { eventId: e.id, paymentId: e.paymentId, outcome: e.outcome, amountCents: e.amountCents, providerReference: `test_${e.id}`, raw: e };
    },
  };
}
