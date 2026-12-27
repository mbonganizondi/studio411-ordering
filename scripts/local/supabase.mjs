// LOCAL DEVELOPMENT ONLY. A small stand-in for the Supabase HTTP API (auth, REST, storage) so the app can be
// run and tested without an account. It runs the project's real migrations on a real Postgres engine, so row
// level security and every business rule behave as they will in production. It is NOT a production server.
import http from "node:http";
import { createHmac, randomBytes, scryptSync, timingSafeEqual, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const SECRET = "local-development-only-secret";
export const PUBLISHABLE_KEY = "sb_publishable_local", SECRET_KEY = "sb_secret_local";
const b64 = (x) => Buffer.from(x).toString("base64url");
const sign = (p) => { const h = b64('{"alg":"HS256","typ":"JWT"}') + "." + b64(JSON.stringify(p)); return h + "." + createHmac("sha256", SECRET).update(h).digest("base64url"); };
const verify = (t) => { const [h, p, s] = t.split("."); if (!s) return null; const e = createHmac("sha256", SECRET).update(h + "." + p).digest("base64url"); if (e !== s) return null; const c = JSON.parse(Buffer.from(p, "base64url")); return c.exp > Date.now() / 1000 ? c : null; };
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error("bad identifier " + s), { status: 400 }); return `"${s}"`; };
const hash = (pw, salt = randomBytes(16).toString("hex")) => salt + ":" + scryptSync(pw, salt, 32).toString("hex");
const check = (pw, h) => { const [s, k] = h.split(":"); return timingSafeEqual(Buffer.from(k, "hex"), scryptSync(pw, s, 32)); };

async function openDb({ databaseUrl, dataDir }) {
  if (databaseUrl) {
    const { default: pg } = await import("pg");
    pg.types.setTypeParser(1082, (v) => v); pg.types.setTypeParser(20, Number);
    const pool = new pg.Pool({ connectionString: databaseUrl, max: 10 });
    return { exec: (s) => pool.query(s), tx: async (f) => { const c = await pool.connect(); try { await c.query("begin"); const r = await f((s, a) => c.query(s, a).then((x) => x.rows)); await c.query("commit"); return r; } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); } }, close: () => pool.end() };
  }
  const { PGlite } = await import("@electric-sql/pglite"); const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  const db = await PGlite.create({ dataDir, extensions: { pgcrypto } });
  return { exec: (s) => db.exec(s), tx: (f) => db.transaction((t) => f((s, a) => t.query(s, a).then((x) => x.rows))), close: () => db.close() };
}

export async function startLocalSupabase({ port = 54321, databaseUrl, dataDir, mediaDir = join(root, ".local/media") } = {}) {
  const db = await openDb({ databaseUrl, dataDir });
  const ready = (await db.tx((q) => q("select to_regclass('public.orders') is not null as ok")))[0].ok;
  if (!ready) for (const f of ["scripts/local/bootstrap.sql", ...readdirSync(join(root, "supabase/migrations")).sort().map((f) => "supabase/migrations/" + f), "supabase/seed.sql"]) await db.exec(readFileSync(join(root, f), "utf8"));
  const admin = (sql, a) => db.tx((q) => q(sql, a));
  const asUser = (role, claims, f) => db.tx(async (q) => { await q("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(claims ?? {})]); await q(`set local role ${role}`); return f(q); });
  const pub = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.created_at, user_metadata: u.raw_user_meta_data, app_metadata: { provider: "email" }, identities: [{ id: u.id }], created_at: u.created_at });
  const session = async (u) => { const token = randomBytes(24).toString("hex"), exp = Math.floor(Date.now() / 1000) + 3600; await admin("insert into auth.refresh_tokens values($1,$2)", [token, u.id]); return { access_token: sign({ sub: u.id, role: "authenticated", email: u.email, aud: "authenticated", exp, session_id: randomUUID() }), token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: token, user: pub(u) }; };
  const createUser = async (b) => { try { return (await admin("insert into auth.users(email,encrypted_password,raw_user_meta_data) values(lower($1),$2,$3) returning *", [b.email, hash(b.password ?? randomUUID()), JSON.stringify(b.data ?? b.user_metadata ?? {})]))[0]; } catch (e) { if (e.code === "23505") throw Object.assign(new Error("User already registered"), { status: 422, code: "user_already_exists" }); throw e; } };

  function where(params, args) {
    const out = [];
    for (const [k, v] of params) {
      if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
      const m = /^(not\.)?(eq|neq|gt|gte|lt|lte|ilike|is|in)\.(.*)$/s.exec(v); if (!m) throw Object.assign(new Error("unsupported filter " + k + "=" + v), { status: 400 });
      const [, not, op, x] = m; let c;
      if (op === "is") c = `${ident(k)} is ${{ null: "null", true: "true", false: "false" }[x]}`;
      else if (op === "in") c = `${ident(k)} in (${x.slice(1, -1).split(",").map((y) => { args.push(y.replace(/^"|"$/g, "")); return "$" + args.length; }).join(",") || "null"})`;
      else { args.push(op === "ilike" ? x.replaceAll("*", "%") : x); c = `${ident(k)} ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", ilike: "ilike" }[op]} $${args.length}`; }
      out.push(not ? `not (${c})` : c);
    }
    return out.length ? " where " + out.join(" and ") : "";
  }
  const cols = (s) => (!s || s === "*" ? "*" : s.split(",").map((c) => ident(c.trim())).join(","));

  async function rest(req, url, body, role, claims) {
    const name = url.pathname.slice("/rest/v1/".length), prefer = req.headers.prefer ?? "", one = (req.headers.accept ?? "").includes("pgrst.object");
    if (name.startsWith("rpc/")) {
      const f = name.slice(4); ident(f);
      const meta = (await admin("select p.proretset, coalesce(p.proargnames,'{}') as names, (select array_agg(format_type(t,null)) from unnest(p.proargtypes) t) as types from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1", [f]))[0];
      if (!meta) return [404, { message: "function not found", code: "PGRST202" }];
      const keys = Object.keys(body ?? {}), args = keys.map((k) => (body[k] !== null && typeof body[k] === "object" ? JSON.stringify(body[k]) : body[k]));
      const call = `public.${ident(f)}(${keys.map((k, i) => `${ident(k)} => $${i + 1}::${meta.types[meta.names.indexOf(k)]}`).join(",")})`;
      const rows = await asUser(role, claims, (q) => q(meta.proretset ? `select * from ${call}` : `select ${call} as r`, args));
      return [200, meta.proretset ? rows : rows[0].r];
    }
    const t = "public." + ident(name), args = []; let rows;
    if (req.method === "GET") {
      const w = where(url.searchParams, args), o = url.searchParams.get("order");
      const order = o ? " order by " + o.split(",").map((x) => { const [c, d, n] = x.split("."); return `${ident(c)} ${d === "desc" ? "desc" : "asc"}${n === "nullslast" ? " nulls last" : n === "nullsfirst" ? " nulls first" : ""}`; }).join(",") : "";
      const l = url.searchParams.get("limit");
      rows = await asUser(role, claims, (q) => q(`select ${cols(url.searchParams.get("select"))} from ${t}${w}${order}${l ? " limit " + Number(l) : ""}`, args));
    } else {
      const wantRows = prefer.includes("return=representation"), ret = wantRows ? ` returning ${cols(url.searchParams.get("select"))}` : "";
      let sql;
      if (req.method === "POST") {
        const list = Array.isArray(body) ? body : [body]; const c = [...new Set(list.flatMap(Object.keys))].map(ident).join(",");
        args.push(JSON.stringify(list)); sql = `insert into ${t} (${c}) select ${c} from json_populate_recordset(null::${t}, $1::json)`;
        if (prefer.includes("resolution=")) { const oc = url.searchParams.get("on_conflict"); const k = oc ? oc.split(",").map(ident).join(",") : ident("id"); sql += ` on conflict (${k}) do ${prefer.includes("ignore-duplicates") ? "nothing" : "update set " + c.split(",").map((x) => `${x}=excluded.${x}`).join(",")}`; }
      } else if (req.method === "PATCH") {
        const c = Object.keys(body).map(ident); args.push(JSON.stringify(body));
        const w = where(url.searchParams, args); sql = `update ${t} set ${c.map((x) => `${x}=(select ${x} from json_populate_record(null::${t}, $1::json))`).join(",")}${w}`;
      } else if (req.method === "DELETE") { const w = where(url.searchParams, args); if (!w) return [400, { message: "DELETE requires a filter" }]; sql = `delete from ${t}${w}`; }
      rows = await asUser(role, claims, (q) => q(sql + ret, args));
      if (!wantRows) return [204, null];
    }
    if (one) return rows.length === 1 ? [200, rows[0]] : [406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${rows.length} rows` }];
    return [200, rows];
  }

  async function auth(req, url, body, claims, isSecret) {
    const p = url.pathname.slice("/auth/v1".length);
    const byId = async (id) => (await admin("select * from auth.users where id=$1", [id]))[0];
    if (p === "/signup") return [200, await session(await createUser(body))];
    if (p === "/token") {
      if (url.searchParams.get("grant_type") === "refresh_token") { const r = (await admin("delete from auth.refresh_tokens where token=$1 returning user_id", [body.refresh_token]))[0]; return r ? [200, await session(await byId(r.user_id))] : [400, { code: "refresh_token_not_found", msg: "Invalid Refresh Token" }]; }
      const u = (await admin("select * from auth.users where email=lower($1)", [body.email]))[0];
      return u && check(body.password, u.encrypted_password) ? [200, await session(u)] : [400, { code: "invalid_credentials", msg: "Invalid login credentials" }];
    }
    if (p === "/recover") return [200, {}];
    if (p.startsWith("/admin/users")) { if (!isSecret) return [403, { msg: "forbidden" }]; if (req.method === "POST") return [200, pub(await createUser(body))]; const id = p.split("/")[3]; if (req.method === "DELETE") { await admin("delete from auth.users where id=$1", [id]); return [200, {}]; } return [200, { users: (await admin("select * from auth.users")).map(pub) }]; }
    if (!claims) return [401, { code: "bad_jwt", msg: "invalid JWT" }];
    if (p === "/logout") return [204, null];
    if (p === "/user") { if (req.method === "PUT") { if (body.password) await admin("update auth.users set encrypted_password=$2 where id=$1", [claims.sub, hash(body.password)]); } const u = await byId(claims.sub); return u ? [200, pub(u)] : [403, { code: "user_not_found", msg: "User not found" }]; }
    return [404, { msg: "not found" }];
  }

  const server = http.createServer(async (req, res) => {
    const send = (s, b, type = "application/json") => { res.writeHead(s, { "content-type": type, "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }); res.end(b == null ? "" : Buffer.isBuffer(b) ? b : JSON.stringify(b)); };
    try {
      if (req.method === "OPTIONS") return send(204);
      const url = new URL(req.url, "http://x"), chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks);
      const PUBMEDIA = "/storage/v1/object/public/";
      if (url.pathname.startsWith(PUBMEDIA)) { const f = join(mediaDir, normalize("/" + decodeURIComponent(url.pathname.slice(PUBMEDIA.length)))); return existsSync(f) ? send(200, readFileSync(f), f.endsWith(".png") ? "image/png" : f.endsWith(".webp") ? "image/webp" : "image/jpeg") : send(404, {}); }
      const key = req.headers.apikey, bearer = (req.headers.authorization ?? "").replace("Bearer ", "");
      const claims = bearer.includes(".") ? verify(bearer) : null, isSecret = key === SECRET_KEY && !claims;
      if (key !== SECRET_KEY && key !== PUBLISHABLE_KEY) return send(401, { message: "No API key" });
      if (bearer.includes(".") && !claims) return send(401, { code: "PGRST301", message: "JWT expired" });
      const role = claims ? "authenticated" : isSecret ? "service_role" : "anon";
      if (url.pathname.startsWith("/storage/v1/object/")) {
        const name = decodeURIComponent(url.pathname.slice("/storage/v1/object/".length)), [bucket, ...rest] = name.split("/");
        await asUser(role, claims, (q) => q("insert into storage.objects(bucket_id,name) values($1,$2)", [bucket, rest.join("/")]));
        const f = join(mediaDir, normalize("/" + name)); mkdirSync(dirname(f), { recursive: true });
        // supabase-js may send multipart; keep only the file bytes.
        let data = raw; const b = /boundary=(.+)$/.exec(req.headers["content-type"] ?? "")?.[1];
        if (b) { const fd = await new Response(raw, { headers: { "content-type": req.headers["content-type"] } }).formData(); for (const v of fd.values()) if (typeof v !== "string") data = Buffer.from(await v.arrayBuffer()); }
        writeFileSync(f, data); return send(200, { Key: name, Id: randomUUID() });
      }
      const body = raw.length ? JSON.parse(raw) : null;
      const [s, b] = url.pathname.startsWith("/auth/v1/") ? await auth(req, url, body, claims, isSecret) : url.pathname.startsWith("/rest/v1/") ? await rest(req, url, body, role, claims) : [404, { message: "not found" }];
      send(s, b);
    } catch (e) { if (process.env.LOCAL_SUPABASE_DEBUG) console.error(req.method, req.url, e.message); send(e.status ?? (e.code === "42501" ? 403 : e.code === "23505" || e.code === "23503" ? 409 : 400), { message: e.message, msg: e.message, code: e.code ?? "error", details: e.detail ?? null, hint: null }); }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${port}`, sql: admin, exec: db.exec, createUser, close: async () => { server.closeAllConnections(); server.close(); await db.close(); } };
}

/** Open every day, all day, with cash enabled, so the demo works whenever you try it. */
export const DEMO_TWEAKS = `
 delete from public.operating_hours;
 insert into public.operating_hours(location_id,service,weekday,opens,closes) select '10000000-0000-4000-8000-000000000001',s,d,'00:00','23:59:59.999999' from unnest(array['delivery','collection']) s, generate_series(0,6) d;
 update public.settings set value='{"online":true,"cash_on_collection":true,"manual_eft":false}' where key='payment_methods';
 insert into public.location_alerts values('10000000-0000-4000-8000-000000000001','orders@studio411.example') on conflict do nothing;
 insert into public.drivers(location_id,name,phone) values('10000000-0000-4000-8000-000000000001','Demo driver','+27820000000');`;
