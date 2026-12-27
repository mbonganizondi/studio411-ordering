// Creates the first owner login on a real Supabase project.
//   node --env-file=.env.local scripts/create-owner.mjs you@example.com "Your Name"
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
const [email, name = "Owner"] = process.argv.slice(2);
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!email || !url || !key) { console.error('Usage: node --env-file=.env.local scripts/create-owner.mjs you@example.com "Your Name"'); process.exit(1); }
const db = createClient(url, key, { auth: { persistSession: false } });
const password = randomBytes(12).toString("base64url");
const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (error) { console.error(error.message); process.exit(1); }
const { error: e2 } = await db.from("staff").insert({ user_id: data.user.id, role_key: "owner", display_name: name, email });
if (e2) { console.error(e2.message); process.exit(1); }
console.log(`Owner created.\n  Email: ${email}\n  Temporary password: ${password}\nSign in at /admin, then change it under Your account.`);
