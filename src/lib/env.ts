import "server-only";
import { createHmac } from "node:crypto";

export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  secretKey: process.env.SUPABASE_SECRET_KEY ?? "",
  paymentProvider: process.env.PAYMENT_PROVIDER || "test",
  emailProvider: process.env.EMAIL_PROVIDER || "log",
  cronSecret: process.env.CRON_SECRET ?? "",
};
/** Ordering needs the server key. Without it the menu still works but checkout says it isn't ready. */
export const orderingConfigured = () => Boolean(env.supabaseUrl && env.secretKey);

export function siteUrl() {
  const v = process.env.SITE_URL || (process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL) || "http://localhost:3000";
  return (v.startsWith("http") ? v : `https://${v}`).replace(/\/$/, "");
}
/** Signing key for the test gateway, derived so there is one less secret to manage. */
export const testSecret = () => process.env.PAYMENT_TEST_SECRET || createHmac("sha256", env.secretKey || "unset").update("studio411-test-gateway").digest("hex");
