// npm run demo — the whole platform on your computer, no accounts needed. Data is kept in .local/ (delete it to start again).
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { startLocalSupabase, DEMO_TWEAKS, PUBLISHABLE_KEY, SECRET_KEY } from "./supabase.mjs";
mkdirSync(".local", { recursive: true });
const sb = await startLocalSupabase({ port: 54321, dataDir: ".local/db" });
const [{ n }] = await sb.sql("select count(*)::int n from public.staff");
if (!n) {
  await sb.exec(DEMO_TWEAKS);
  await sb.exec(readFileSync("supabase/demo-content.sql", "utf8"));
  const u = await sb.createUser({ email: "owner@demo.local", password: "demo-owner-411" });
  await sb.sql("insert into public.staff(user_id,role_key,display_name,email) values($1,'owner','Demo owner',$2)", [u.id, u.email]);
}
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: sb.url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: SECRET_KEY, SITE_URL: "http://localhost:3000", PAYMENT_PROVIDER: "test", PAYMENT_TEST_SECRET: "local-demo-payment-secret-000000", CRON_SECRET: "local-demo-cron-secret-00000000", EMAIL_PROVIDER: "log" };
console.log("\n  Shop       http://localhost:3000\n  Dashboard  http://localhost:3000/admin   owner@demo.local / demo-owner-411\n");
const next = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "dev"], { stdio: "inherit", env, shell: process.platform === "win32" });
const stop = async () => { next.kill(); await sb.close(); process.exit(0); };
next.on("exit", stop); process.on("SIGINT", stop);
