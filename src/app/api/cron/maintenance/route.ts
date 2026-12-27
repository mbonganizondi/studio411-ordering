import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { runMaintenance } from "@/lib/notify";

export async function GET(req: Request) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  return NextResponse.json(await runMaintenance());
}
