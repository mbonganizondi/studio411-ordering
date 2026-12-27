/**
 * The payment layer. To add a gateway (Peach Payments, for example): implement Gateway in a new file and
 * register it in index.ts. Nothing else in the app knows which provider is in use.
 */
export type CheckoutInput = {
  paymentId: string; reference: string; amountCents: number;
  customer: { name: string; email: string; phone: string };
  returnUrl: string; cancelUrl: string; webhookUrl: string;
};
/** Either send the browser to a URL, or post a form to the gateway. */
export type CheckoutResult = { kind: "redirect"; url: string; providerReference?: string } | { kind: "form"; action: string; fields: Record<string, string> };
export type VerifiedEvent = {
  /** Unique per gateway message, used to ignore repeats. */
  eventId: string; paymentId: string; outcome: "succeeded" | "failed" | "cancelled"; amountCents: number; providerReference: string | null; raw: unknown;
};
export interface Gateway {
  id: string; label: string; mode: "test" | "live";
  isConfigured(): boolean;
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  /** Must throw WebhookRejected unless the message is proven to come from the gateway. null = genuine but irrelevant. */
  verifyWebhook(body: string, headers: Headers): Promise<VerifiedEvent | null>;
}
export class WebhookRejected extends Error {}
