import { rand, statusLabel } from "../format";
import type { Order } from "../types";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
type Copy = { subject: string; heading: string; body: string; button?: string };

function copy(template: string, o: Order): Copy {
  const first = o.customer_name.split(" ")[0], where = o.location?.name ?? "Studio411";
  const pickup = [o.location?.address, o.location?.suburb].filter(Boolean).join(", ");
  switch (template) {
    case "order_received": return { subject: `We have your order ${o.reference}`, heading: `Thanks, ${first}. We have your order.`,
      body: o.total_cents === 0 ? "There is nothing to pay. We'll let you know when the kitchen accepts it." : o.payment_method === "online" ? "We'll start on it as soon as your payment is confirmed. If you haven't paid yet, use the link below." : o.payment_method === "cash_on_collection" ? "Pay when you collect. We'll let you know when the kitchen accepts it." : "We'll start on it once your EFT has been received.", button: "View your order" };
    case "payment_confirmed": return { subject: `Payment received for ${o.reference}`, heading: "Your payment went through.", body: `We received ${rand(o.total_cents)}. ${where} will accept your order shortly.`, button: "Track your order" };
    case "order_accepted": return { subject: `${o.reference} is confirmed by the kitchen`, heading: "The kitchen has your order.", body: o.fulfilment === "delivery" && o.eta_max ? `Expect it in about ${o.eta_min} to ${o.eta_max} minutes.` : "We'll email you when it's ready to collect.", button: "Track your order" };
    case "order_ready": return { subject: `${o.reference} is ready to collect`, heading: "Your food is ready.", body: `Collect it from ${where}${pickup ? `, ${pickup}` : ""}. Give your order number at the counter.`, button: "View your order" };
    case "out_for_delivery": return { subject: `${o.reference} is on its way`, heading: "Your food is on its way.", body: `It's going to ${o.street}, ${o.suburb}. Keep your phone nearby.`, button: "Track your order" };
    case "order_completed": return { subject: `${o.reference} is complete`, heading: "Enjoy your meal.", body: "Thanks for ordering from Studio411.", button: "View your order" };
    case "order_cancelled": return { subject: `${o.reference} has been cancelled`, heading: "Your order has been cancelled.", body: `${o.cancel_reason ?? ""}${o.payment_status === "refund_due" ? " We owe you a refund and will contact you about it." : ""}`.trim(), button: "View your order" };
    case "studio_new_order": return { subject: `New order ${o.reference}, ${rand(o.total_cents)}, ${o.fulfilment}`, heading: `New ${o.fulfilment} order`, body: `${o.customer_name}, ${o.customer_phone}. ${o.payment_status === "paid" ? "Paid." : "Not paid yet: " + o.payment_method.replaceAll("_", " ") + "."}`, button: "Open in dashboard" };
    default: return { subject: `Update on ${o.reference}`, heading: statusLabel(o.status, o.fulfilment), body: "" };
  }
}

export function renderEmail(template: string, o: Order, siteUrl: string) {
  const c = copy(template, o), studio = template === "studio_new_order";
  const link = studio ? `${siteUrl}/admin/orders/${o.id}` : `${siteUrl}/order/${o.reference}?t=${o.token}`;
  const lines = o.items.map((i) => ({ name: `${i.quantity} × ${i.product_name}`, extra: [i.options.map((x) => x.name).join(", "), i.note].filter(Boolean).join(". "), price: rand(i.line_total_cents) }));
  const totals = [["Subtotal", rand(o.subtotal_cents)], ...(o.discount_cents ? [["Discount", "-" + rand(o.discount_cents)]] : []), ...(o.fulfilment === "delivery" ? [["Delivery", rand(o.delivery_fee_cents)]] : []), ["Total", rand(o.total_cents)]];
  const test = o.is_test ? "TEST ORDER. No money was taken." : "";
  const text = [test, c.heading, c.body, "", ...lines.map((l) => `${l.name}${l.extra ? ` (${l.extra})` : ""}  ${l.price}`), "", ...totals.map(([a, b]) => `${a}: ${b}`), "", `${c.button}: ${link}`].filter((x, i) => x || i > 2).join("\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f6f2ec;font-family:Arial,Helvetica,sans-serif;color:#2b2928"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:520px;background:#fff" cellpadding="0" cellspacing="0">
<tr><td style="background:#2b2928;color:#fff;border-bottom:8px solid #c08a4e;padding:16px 28px;font-size:20px;font-weight:700"><img src="${esc(siteUrl)}/icons/icon-192.png" width="44" height="44" alt="" style="vertical-align:middle;margin-right:12px;border-radius:22px">Studio411</td></tr>
<tr><td style="padding:28px">${test ? `<p style="margin:0 0 16px;padding:8px 12px;background:#a03a16;color:#fff;font-weight:700">${test}</p>` : ""}<h1 style="margin:0 0 10px;font-size:24px;line-height:1.2">${esc(c.heading)}</h1><p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(c.body)}</p>
<p style="margin:0 0 24px"><a href="${esc(link)}" style="display:inline-block;background:#2b2928;color:#fff;text-decoration:none;font-weight:700;padding:14px 22px">${c.button}</a></p>
<p style="margin:0 0 8px;font-weight:700">Order ${esc(o.reference)}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;border-top:4px solid #2b2928">
${lines.map((l) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e3dcd2">${esc(l.name)}${l.extra ? `<br><span style="font-size:13px;color:#6a625b">${esc(l.extra)}</span>` : ""}</td><td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid #e3dcd2;white-space:nowrap">${l.price}</td></tr>`).join("")}
${totals.map(([a, b], i) => `<tr><td style="padding:6px 0;${i === totals.length - 1 ? "font-weight:700" : ""}">${a}</td><td align="right" style="${i === totals.length - 1 ? "font-weight:700" : ""}">${b}</td></tr>`).join("")}</table></td></tr></table></td></tr></table></body></html>`;
  return { subject: (o.is_test ? "[TEST] " : "") + c.subject, text, html };
}
