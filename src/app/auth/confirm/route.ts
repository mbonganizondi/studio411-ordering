import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { siteUrl } from "@/lib/env";
import { userClient } from "@/lib/supabase";
/** Landing point for links in sign-up and password emails. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, db = await userClient(), next = /^\/(?![/\\])/.test(q.get("next") ?? "") ? q.get("next")! : "/account";
  const { error } = q.get("code") ? await db.auth.exchangeCodeForSession(q.get("code")!) : q.get("token_hash") ? await db.auth.verifyOtp({ type: (q.get("type") as EmailOtpType) ?? "email", token_hash: q.get("token_hash")! }) : { error: new Error("missing code") };
  return NextResponse.redirect(`${siteUrl()}${error ? "/account?link=expired" : next}`);
}
