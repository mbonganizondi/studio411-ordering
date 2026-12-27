import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { env, orderingConfigured } from "@/lib/env";
export const dynamic = "force-dynamic";
export async function GET() {
  const { error } = await createClient(env.supabaseUrl, env.publishableKey, { auth: { persistSession: false } }).from("categories").select("id").limit(1);
  return NextResponse.json({ database: !error, ordering: orderingConfigured() }, { status: error ? 503 : 200 });
}
