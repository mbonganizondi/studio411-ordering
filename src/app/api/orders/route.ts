import { NextResponse, after, type NextRequest } from "next/server";
import { orderingConfigured } from "@/lib/env";
import { dispatchNotifications } from "@/lib/notify";
import { beginPayment } from "@/lib/payments";
import { withinLimit } from "@/lib/server";
import { getUser, serviceClient } from "@/lib/supabase";
import { fieldErrors, orderSchema } from "@/lib/validate";

export async function POST(req: NextRequest) {
  if (!orderingConfigured()) return NextResponse.json({ error: "Online ordering is not switched on yet." }, { status: 503 });
  const body = orderSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Check the highlighted details.", fields: fieldErrors(body.error) }, { status: 400 });
  if (!(await withinLimit("order", 12, 600))) return NextResponse.json({ error: "Too many orders from this connection. Wait a few minutes and try again." }, { status: 429 });
  const user = await getUser(), d = body.data;
  const { data, error } = await serviceClient().rpc("place_order", { p: { ...d, user_id: user?.id ?? null } });
  if (error) { console.error("[order]", error.message); return NextResponse.json({ error: "We couldn't place your order. You have not been charged. Try again." }, { status: 500 }); }
  if (!data.ok) return NextResponse.json({ error: data.quote.errors[0]?.message, quote: data.quote }, { status: 409 });
  after(() => dispatchNotifications(data.order_id));
  const url = `/order/${data.reference}?t=${data.token}`;
  if (data.payment_method !== "online" || data.total_cents === 0) return NextResponse.json({ ok: true, url });
  try {
    return NextResponse.json({ ok: true, url, checkout: await beginPayment({ id: data.order_id, reference: data.reference, token: data.token, name: d.name, email: d.email, phone: d.phone }) });
  } catch (e) {
    // The order is saved. Its page offers "Pay now" so the customer can try again.
    console.error("[order] payment could not start", e);
    return NextResponse.json({ ok: true, url: `${url}&from=payment_error` });
  }
}
