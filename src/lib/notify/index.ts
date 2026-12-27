import "server-only";
import { env, siteUrl } from "../env";
import { serviceClient } from "../supabase";
import type { Order } from "../types";
import { renderEmail } from "./templates";

type Message = { to: string; subject: string; text: string; html: string; idempotencyKey: string };
type Channel = { send(m: Message): Promise<void> };

const email: Record<string, Channel> = {
  log: { async send(m) { console.log(`[email not sent, EMAIL_PROVIDER=log] to ${m.to}: ${m.subject}`); } },
  resend: { async send(m) {
    const r = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/emails`, { method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json", "idempotency-key": m.idempotencyKey },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject, text: m.text, html: m.html }) });
    if (!r.ok) throw new Error(`Resend answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
  } },
};
/** WhatsApp slots in here: add a "whatsapp" channel and queue rows with channel = 'whatsapp'. */
const channels: Record<string, () => Channel | undefined> = { email: () => email[env.emailProvider] };

/** Sends queued notifications. Failures go back on the queue with a growing delay. */
export async function dispatchNotifications(orderId?: string) {
  const db = serviceClient();
  const { data: rows, error } = await db.rpc("claim_notifications", { p_limit: 20, p_order: orderId ?? null });
  if (error) { console.error("[notify] could not claim", error.message); return 0; }
  for (const n of (rows ?? []) as { id: string; order_id: string; template: string; recipient: string; channel: string }[]) {
    let problem: string | null = null;
    try {
      const channel = channels[n.channel]?.(); if (!channel) throw new Error(`Channel "${n.channel}" is not set up`);
      const { data: o } = await db.from("orders").select("reference,access_token").eq("id", n.order_id).single();
      const { data: order } = await db.rpc("track_order", { p_reference: o!.reference, p_token: o!.access_token });
      await channel.send({ to: n.recipient, ...renderEmail(n.template, order as Order, siteUrl()), idempotencyKey: n.id });
    } catch (e) { problem = e instanceof Error ? e.message : String(e); console.error("[notify]", n.template, problem); }
    await db.rpc("finish_notification", { p_id: n.id, p_ok: !problem, p_error: problem });
  }
  return rows?.length ?? 0;
}
/** Housekeeping: cancel abandoned unpaid orders and resend anything stuck. Runs from the cron job and, at most once a minute, while a dashboard is open. */
export async function runMaintenance() {
  const { data: expired, error } = await serviceClient().rpc("expire_unpaid_orders", { p_minutes: 60 });
  if (error) throw error;
  return { expired, notifications: await dispatchNotifications() };
}
