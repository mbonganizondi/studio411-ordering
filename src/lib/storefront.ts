import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { env } from "./env";
import type { Storefront } from "./types";

/** Menu, hours, zones and site content for the chosen location, read as an anonymous visitor. */
export const getStorefront = cache(async (): Promise<Storefront> => {
  const slug = (await cookies()).get("location")?.value ?? null;
  const db = createClient(env.supabaseUrl, env.publishableKey, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("storefront", { p_location: slug });
  if (error) throw new Error(`Could not load the menu: ${error.message}`);
  return data as Storefront;
});
