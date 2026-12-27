import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { payfast, payfastSignature, phpEncode } from "../src/lib/payments/payfast";
import { yoco, yocoSignature } from "../src/lib/payments/yoco";
import { signTest, testGateway } from "../src/lib/payments/test-gateway";
import { WebhookRejected } from "../src/lib/payments/types";

const input = { paymentId: "11111111-1111-4111-8111-111111111111", reference: "S411-ABC234", amountCents: 25100, customer: { name: "Thandi O'Brien", email: "t@test.za", phone: "0821234567" }, returnUrl: "https://x.za/order?a=1&b=2", cancelUrl: "https://x.za/c", webhookUrl: "https://x.za/w" };
const pf = (reply = "VALID", ok = true) => payfast({ mode: "sandbox", merchantId: "10000100", merchantKey: "key", passphrase: "pass phrase!" }, (async () => new Response(reply, { status: ok ? 200 : 500 })) as typeof fetch);
const itn = (o: Record<string, string> = {}, pass = "pass phrase!") => {
  const f = { m_payment_id: input.paymentId, pf_payment_id: "1089250", payment_status: "COMPLETE", item_name: "Studio411 order", item_description: "", amount_gross: "251.00", amount_fee: "-5.77", merchant_id: "10000100", ...o };
  const pairs = Object.entries(f) as [string, string][];
  return new URLSearchParams([...pairs, ["signature", payfastSignature(pairs, pass)]]).toString();
};
test("PayFast encoding matches PHP urlencode", () => { assert.equal(phpEncode("a b&c=d'(é)~!*-_."), "a+b%26c%3Dd%27%28%C3%A9%29%7E%21%2A-_."); });
test("PayFast checkout form is signed in order with the passphrase", async () => {
  const r = await pf().createCheckout(input); assert.equal(r.kind, "form"); if (r.kind !== "form") return;
  assert.equal(r.action, "https://sandbox.payfast.co.za/eng/process"); assert.equal(r.fields.amount, "251.00");
  const { signature, ...rest } = r.fields; const s = Object.entries(rest).map(([k, v]) => `${k}=${phpEncode(v)}`).join("&") + "&passphrase=pass+phrase%21";
  assert.equal(signature, createHash("md5").update(s).digest("hex"));
});
test("PayFast message: genuine, failed, tampered, wrong merchant, not recognised, network fault", async () => {
  const h = new Headers(); const e = await pf().verifyWebhook(itn(), h);
  assert.equal(e!.outcome, "succeeded"); assert.equal(e!.amountCents, 25100); assert.equal(e!.paymentId, input.paymentId);
  assert.equal((await pf().verifyWebhook(itn({ payment_status: "CANCELLED" }), h))!.outcome, "cancelled");
  await assert.rejects(pf().verifyWebhook(itn().replace("251.00", "1.00"), h), WebhookRejected);
  await assert.rejects(pf().verifyWebhook(itn({}, "wrong"), h), WebhookRejected);
  await assert.rejects(pf().verifyWebhook(itn({ merchant_id: "999" }), h), WebhookRejected);
  await assert.rejects(pf("INVALID").verifyWebhook(itn(), h), WebhookRejected);
  await assert.rejects(pf("", false).verifyWebhook(itn(), h), (x: Error) => !(x instanceof WebhookRejected));
});
test("Yoco checkout request and message checks", async () => {
  const secret = "whsec_" + Buffer.from("super-secret").toString("base64"); let sent: { url: string; init: RequestInit } | undefined;
  const g = yoco({ secretKey: "sk_test_x", webhookSecret: secret }, (async (url: string, init: RequestInit) => { sent = { url, init }; return Response.json({ id: "ch_1", redirectUrl: "https://c.yoco.com/1" }); }) as unknown as typeof fetch);
  const r = await g.createCheckout(input); assert.deepEqual(r, { kind: "redirect", url: "https://c.yoco.com/1", providerReference: "ch_1" });
  assert.equal(JSON.parse(sent!.init.body as string).amount, 25100);
  const mk = (body: object, ts = String(Math.floor(Date.now() / 1000)), s = secret) => { const b = JSON.stringify(body); return [b, new Headers({ "webhook-id": "evt_1", "webhook-timestamp": ts, "webhook-signature": "v1,AAAA v1," + yocoSignature(s, "evt_1", ts, b) })] as const; };
  const ok = { id: "e", type: "payment.succeeded", payload: { id: "p_1", amount: 25100, currency: "ZAR", status: "succeeded", mode: "test", metadata: { paymentId: input.paymentId } } };
  const e = await g.verifyWebhook(...mk(ok)); assert.equal(e!.eventId, "evt_1"); assert.equal(e!.amountCents, 25100);
  assert.equal(await g.verifyWebhook(...mk({ ...ok, payload: { ...ok.payload, metadata: {} } })), null);
  await assert.rejects(g.verifyWebhook(...mk(ok, "1000")), WebhookRejected);
  await assert.rejects(g.verifyWebhook(...mk(ok, undefined, "whsec_AAAA")), WebhookRejected);
  await assert.rejects(g.verifyWebhook(...mk({ ...ok, payload: { ...ok.payload, mode: "live" } })), WebhookRejected);
});
test("Test gateway rejects unsigned messages", async () => {
  const g = testGateway({ secret: "s", siteUrl: "http://x" }), b = JSON.stringify({ id: "1", paymentId: "p", outcome: "succeeded", amountCents: 1 });
  await assert.rejects(g.verifyWebhook(b, new Headers()), WebhookRejected); assert.equal((await g.verifyWebhook(b, new Headers({ "x-test-signature": signTest("s", b) })))!.outcome, "succeeded");
});
