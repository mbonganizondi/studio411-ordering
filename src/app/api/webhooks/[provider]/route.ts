import { NextResponse } from "next/server";
import { handleWebhook } from "@/lib/payments/webhook";

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const r = await handleWebhook((await params).provider, await req.text(), req.headers);
  return NextResponse.json({ result: r.result }, { status: r.status });
}
