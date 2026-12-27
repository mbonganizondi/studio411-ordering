import "server-only";
import { after } from "next/server";
import { serviceClient } from "../supabase";
import { dispatchNotifications } from "../notify";
import { webhookGateway } from "./index";
import { WebhookRejected } from "./types";

/** Verifies and applies one gateway message. A non-2xx answer tells the gateway to try again. */
export async function handleWebhook(provider: string, body: string, headers: Headers): Promise<{ status: number; result: string }> {
  const gateway = webhookGateway(provider);
  if (!gateway) return { status: 404, result: "unknown provider" };
  let event;
  try { event = await gateway.verifyWebhook(body, headers); } catch (e) {
    if (e instanceof WebhookRejected) { console.warn(`[payments] ${provider} webhook rejected: ${e.message}`); return { status: 400, result: "rejected" }; }
    console.error(`[payments] ${provider} webhook could not be checked`, e); return { status: 503, result: "try again" };
  }
  if (!event) return { status: 200, result: "ignored" };
  if (!/^[0-9a-f-]{36}$/i.test(event.paymentId)) return { status: 200, result: "unknown_payment" };
  const { data, error } = await serviceClient().rpc("apply_payment_event", { p_provider: provider, p_event_id: event.eventId, p_payment: event.paymentId, p_outcome: event.outcome, p_amount_cents: event.amountCents, p_reference: event.providerReference, p_payload: event.raw });
  if (error) { console.error("[payments] could not record event", error.message); return { status: 500, result: "try again" }; }
  if (data.order_id) after(() => dispatchNotifications(data.order_id));
  return { status: 200, result: data.result };
}
