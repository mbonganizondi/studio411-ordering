import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { beginPayment } from "@/lib/payments";
import { withinLimit } from "@/lib/server";
import { serviceClient } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const b = z.object({ reference: z.string().max(20), token: z.guid() }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "That link isn't valid." }, { status: 400 });
  if (!(await withinLimit("pay", 15, 600))) return NextResponse.json({ error: "Too many attempts. Wait a few minutes." }, { status: 429 });
  const { data: o } = await serviceClient().rpc("track_order", { p_reference: b.data.reference, p_token: b.data.token });
  if (!o) return NextResponse.json({ error: "We couldn't find that order." }, { status: 404 });
  try { return NextResponse.json({ checkout: await beginPayment({ id: o.id, reference: o.reference, token: o.token, name: o.customer_name, email: o.customer_email, phone: o.customer_phone }) }); }
  catch (e) { console.error("[pay]", e); return NextResponse.json({ error: "Payment couldn't start. Try again in a moment." }, { status: 502 }); }
}
