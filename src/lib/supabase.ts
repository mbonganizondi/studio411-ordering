import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "./env";

/** Acts as the signed-in person. Row Level Security applies. */
export async function userClient(): Promise<SupabaseClient> {
  const jar = await cookies();
  return createServerClient(env.supabaseUrl, env.publishableKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* Server Components cannot set cookies; proxy.ts refreshes them. */ } },
    },
  });
}
/** Acts as the server and bypasses RLS. Only for the audited database functions. */
let service: SupabaseClient | null = null;
export function serviceClient(): SupabaseClient {
  if (!env.secretKey) throw new Error("SUPABASE_SECRET_KEY is not set");
  return (service ??= createClient(env.supabaseUrl, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } }));
}
export async function getUser() {
  const db = await userClient();
  const { data } = await db.auth.getUser();
  return data.user;
}
