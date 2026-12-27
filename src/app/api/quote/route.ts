import { NextResponse, type NextRequest } from "next/server";
import { orderingConfigured } from "@/lib/env";
import { withinLimit } from "@/lib/server";
import { getUser, serviceClient } from "@/lib/supabase";
import { cartSchema } from "@/lib/validate";

export async function POST(req: NextRequest) {
  if (!orderingConfigured()) return NextResponse.json({ error: "Online ordering is not switched on yet." }, { status: 503 });
  const body = cartSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Something in your cart isn't valid. Remove it and add it again." }, { status: 400 });
  if (!(await withinLimit("quote", 120, 60))) return NextResponse.json({ error: "Too many requests. Wait a minute and try again." }, { status: 429 });
  const user = await getUser();
  const { data, error } = await serviceClient().rpc("quote_cart", { p: { ...body.data, email: user?.email } });
  if (error) { console.error("[quote]", error.message); return NextResponse.json({ error: "We couldn't price your cart. Try again." }, { status: error.code === "22023" ? 400 : 500 }); }
  return NextResponse.json(data);
}
