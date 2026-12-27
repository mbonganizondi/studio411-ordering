// Runs the real migrations on a real Postgres and checks pricing, payments, RLS and concurrency.
// Needs TEST_DATABASE_URL pointing at a server where databases can be created.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";

const base = process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5544/postgres";
const DB = "s411_test";
const LOC = "10000000-0000-4000-8000-000000000001", LOC2 = "10000000-0000-4000-8000-000000000002";
const prod = (n) => `40000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
let pool, users = {}, opt = {};
const root = new URL("..", import.meta.url);

before(async () => {
  const a = new pg.Client(base); await a.connect();
  await a.query(`drop database if exists ${DB} with (force)`); await a.query(`create database ${DB}`); await a.end();
  const u = new URL(base); u.pathname = "/" + DB;
  pool = new pg.Pool({ connectionString: u.href, max: 20 });
  const files = ["scripts/local/bootstrap.sql", ...readdirSync(new URL("supabase/migrations", root)).sort().map((f) => "supabase/migrations/" + f), "supabase/seed.sql"];
  for (const f of files) await pool.query(readFileSync(new URL(f, root), "utf8"));
  await pool.query("delete from operating_hours; insert into operating_hours(location_id,service,weekday,opens,closes) select l.id,s,d,'00:00','23:59:59.999999' from locations l, unnest(array['delivery','collection']) s, generate_series(0,6) d");
  await pool.query("update settings set value='{\"online\":true,\"cash_on_collection\":true,\"manual_eft\":false}' where key='payment_methods'");
  for (const k of ["alice", "bob", "owner", "manager2", "kitchen"]) users[k] = (await pool.query("insert into auth.users(email) values($1) returning id", [k + "@test.za"])).rows[0].id;
  await pool.query("insert into staff(user_id,role_key,location_id,display_name) values($1,'owner',null,'Owner'),($2,'manager',$4,'Diep manager'),($3,'kitchen',$5,'Cook')", [users.owner, users.manager2, users.kitchen, LOC2, LOC]);
  for (const r of (await pool.query("select id,name from options")).rows) opt[r.name] = r.id;
});
after(() => pool.end());

async function as(who, sql, args = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${who === "service" ? "service_role" : who ? "authenticated" : "anon"}`);
    await c.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify(who && who !== "service" ? { sub: users[who] } : {})]);
    const r = await c.query(sql, args); await c.query("commit"); return r.rows;
  } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}
const fn = async (who, name, ...args) => (await as(who, `select ${name}(${args.map((_, i) => "$" + (i + 1)).join(",")}) r`, args.map((a) => (a && typeof a === "object" ? JSON.stringify(a) : a))))[0].r;
const cart = (o = {}) => ({ location_id: LOC, fulfilment: "delivery", suburb: "Florida", items: [{ product_id: prod(1), quantity: 2, option_ids: [opt["Avocado"]] }], ...o });
const order = (o = {}) => ({ ...cart(), idempotency_key: randomUUID(), payment_method: "online", name: "Thandi M", phone: "+27821234567", email: "thandi@test.za", street: "1 Main Rd", postal_code: "1709", ...o });
const place = (o) => fn("service", "place_order", order(o));
const pay = async (o) => (await fn("service", "start_payment", o.order_id, "test", "test"));
const evt = (p, id, outcome = "succeeded", amt = p.amount_cents) => fn("service", "apply_payment_event", "test", id, p.payment_id, outcome, amt, "ref", {});
const row = async (id) => (await pool.query("select * from orders where id=$1", [id])).rows[0];

test("prices, extras and zone fee are calculated by the database", async () => {
  const q = await fn("service", "quote_cart", cart());
  assert.equal(q.ok, true, JSON.stringify(q.errors));
  assert.equal(q.subtotal_cents, 2 * (9500 + 1800)); assert.equal(q.delivery_fee_cents, 2500); assert.equal(q.total_cents, 25100);
});
test("special price applies; free delivery threshold; minimum order; outside area", async () => {
  assert.equal((await fn("service", "quote_cart", cart({ items: [{ product_id: prod(3), quantity: 2 }] }))).subtotal_cents, 13800);
  assert.equal((await fn("service", "quote_cart", cart({ items: [{ product_id: prod(4), quantity: 4 }] }))).delivery_fee_cents, 0);
  const low = await fn("service", "quote_cart", cart({ items: [{ product_id: prod(12), quantity: 1 }] })); assert.equal(low.errors[0].code, "below_minimum"); assert.match(low.errors[0].message, /R58\.00 more/);
  assert.equal((await fn("service", "quote_cart", cart({ suburb: "Sandton" }))).errors[0].code, "outside_area");
  assert.equal((await fn("service", "quote_cart", cart({ fulfilment: "collection", suburb: null }))).delivery_fee_cents, 0);
});
test("sold out, missing required choice, foreign extras and bad quantities are refused", async () => {
  const c = async (items) => (await fn("service", "quote_cart", cart({ fulfilment: "collection", items }))).errors.map((e) => e.code);
  assert.deepEqual(await c([{ product_id: prod(9), quantity: 1 }]), ["unavailable"]);
  assert.deepEqual(await c([{ product_id: prod(10), quantity: 1 }]), ["option_required", "option_required"]);
  assert.deepEqual(await c([{ product_id: prod(1), quantity: 1, option_ids: [opt["Oat"]] }]), ["option_unavailable"]);
  await assert.rejects(fn("service", "quote_cart", cart({ items: [{ product_id: prod(1), quantity: -3 }] })));
});
test("promo: percent, minimum spend, unknown code, once per customer", async () => {
  const q = await fn("service", "quote_cart", cart({ promo_code: "insta10" })); assert.equal(q.discount_cents, 2260);
  assert.equal((await fn("service", "quote_cart", cart({ promo_code: "NOPE" }))).errors[0].code, "promo");
  assert.match((await fn("service", "quote_cart", cart({ promo_code: "INSTA10", items: [{ product_id: prod(3), quantity: 1 }, ], fulfilment: "collection" }))).errors[0].message, /Spend/);
  assert.equal((await place({ promo_code: "INSTA10", email: "once@test.za" })).ok, true);
  assert.equal((await place({ promo_code: "INSTA10", email: "once@test.za" })).ok, false);
});
test("a limited promo cannot be overspent by simultaneous orders", async () => {
  await pool.query("insert into promotions(name,code,kind,value,max_redemptions) values('Two only','TWO','fixed',1000,2)");
  const r = await Promise.all(Array.from({ length: 8 }, (_, i) => place({ promo_code: "TWO", email: `p${i}@test.za` })));
  assert.equal(r.filter((x) => x.ok).length, 2);
});
test("double-clicking 'place order' creates one order", async () => {
  const o = order(); const r = await Promise.all(Array.from({ length: 6 }, () => fn("service", "place_order", o)));
  assert.equal(new Set(r.map((x) => x.order_id)).size, 1);
  assert.equal(Number((await pool.query("select count(*) from order_items where order_id=$1", [r[0].order_id])).rows[0].count), 1);
});
test("a tampered or stale total is refused", async () => { const r = await place({ expected_total_cents: 100 }); assert.equal(r.ok, false); assert.equal(r.quote.errors[0].code, "price_changed"); });
test("closed kitchen and paused delivery block ordering", async () => {
  await pool.query("update locations set delivery_enabled=false, delivery_paused_reason='Rain delay' where id=$1", [LOC]);
  assert.equal((await fn("service", "quote_cart", cart())).errors[0].message, "Rain delay");
  await pool.query("update locations set delivery_enabled=true where id=$1", [LOC]);
  await pool.query("insert into location_closures(location_id,closed_on) values($1,(now() at time zone 'Africa/Johannesburg')::date)", [LOC]);
  const r = await place(); assert.equal(r.ok, false); assert.equal(r.quote.errors[0].code, "closed");
  await pool.query("delete from location_closures");
});
test("payment success, and the same message ten times at once counts once", async () => {
  const o = await place(), p = await pay(o);
  const r = await Promise.all(Array.from({ length: 10 }, () => evt(p, "evt-dup")));
  assert.equal(r.filter((x) => x.result === "paid").length, 1); assert.equal(r.filter((x) => x.result === "duplicate").length, 9);
  const d = await row(o.order_id); assert.equal(d.status, "payment_confirmed"); assert.equal(d.payment_status, "paid");
  const n = (await pool.query("select template from notifications where order_id=$1 order by 1", [o.order_id])).rows.map((x) => x.template);
  assert.deepEqual(n, ["order_received", "payment_confirmed"]); // no studio mailbox set yet
});
test("wrong amount never marks an order paid", async () => { const o = await place(), p = await pay(o); assert.equal((await evt(p, "evt-low", "succeeded", 100)).result, "amount_mismatch"); assert.equal((await row(o.order_id)).payment_status, "pending"); });
test("failed payment can be retried; late failure does not undo success", async () => {
  const o = await place(), p1 = await pay(o); assert.equal((await evt(p1, "f1", "failed")).result, "failed"); assert.equal((await row(o.order_id)).payment_status, "failed");
  const p2 = await pay(o); assert.equal((await evt(p2, "f2")).result, "paid"); assert.equal((await evt(p2, "f3", "failed")).result, "ignored"); assert.equal((await row(o.order_id)).payment_status, "paid");
});
test("payment arriving after expiry flags a refund", async () => {
  const o = await place(), p = await pay(o); await pool.query("update orders set placed_at=now()-interval '2 hours' where id=$1", [o.order_id]);
  assert.ok((await fn("service", "expire_unpaid_orders", 60)) >= 1); assert.equal((await row(o.order_id)).status, "cancelled");
  assert.equal((await evt(p, "late")).result, "refund_due"); assert.equal((await row(o.order_id)).payment_status, "refund_due");
});
test("status steps are enforced, audited and permission checked", async () => {
  const o = await place(), p = await pay(o);
  await assert.rejects(fn("owner", "staff_set_status", o.order_id, "accepted")); // unpaid
  await evt(p, "ok-1");
  await assert.rejects(fn("alice", "staff_set_status", o.order_id, "accepted"), /permission/);
  await assert.rejects(fn("manager2", "staff_set_status", o.order_id, "accepted"), /permission/);
  for (const s of ["accepted", "preparing", "out_for_delivery", "delivered"]) await fn("kitchen", "staff_set_status", o.order_id, s);
  await assert.rejects(fn("kitchen", "staff_set_status", o.order_id, "cancelled", "x"));
  const ev = (await pool.query("select to_status,actor_name from order_events where order_id=$1 and kind='status' order by id", [o.order_id])).rows;
  assert.deepEqual(ev.map((e) => e.to_status), ["received", "payment_confirmed", "accepted", "preparing", "out_for_delivery", "delivered"]); assert.equal(ev[2].actor_name, "Cook");
});
test("cancelling a paid order leaves reports and shows as refund due", async () => {
  const today = new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);
  const o = await place(), p = await pay(o); await evt(p, "c-1");
  const a = await fn("owner", "sales_report", today, today, LOC, true);
  await fn("owner", "staff_set_status", o.order_id, "cancelled", "Out of stock");
  const b = await fn("owner", "sales_report", today, today, LOC, true);
  assert.equal(a.totals.orders - b.totals.orders, 1); assert.equal(a.totals.sales_cents - b.totals.sales_cents, 25100);
  assert.equal((await fn("owner", "sales_report", today, today, LOC, false)).totals.orders, 0); // test payments stay out of real sales
  await fn("owner", "staff_set_payment", o.order_id, "refunded"); assert.equal((await row(o.order_id)).payment_status, "refunded");
});
test("cash on collection: only for collection, paid on handover, counted as a real sale", async () => {
  assert.equal((await place({ payment_method: "cash_on_collection" })).ok, false);
  assert.equal((await place({ payment_method: "manual_eft" })).ok, false);
  const o = await place({ payment_method: "cash_on_collection", fulfilment: "collection", suburb: null });
  for (const s of ["accepted", "preparing", "ready", "delivered"]) await fn("owner", "staff_set_status", o.order_id, s);
  assert.equal((await row(o.order_id)).payment_status, "paid");
  const today = new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);
  const r = await fn("owner", "sales_report", today, today, LOC, false); assert.equal(r.totals.orders, 1); assert.equal(r.totals.sales_cents, 22600); assert.equal(r.fulfilment[0].name, "collection");
});
test("customers see only their own orders, addresses and favourites", async () => {
  await place({ user_id: users.alice, email: "alice@test.za" });
  assert.equal((await as("alice", "select * from orders")).length, 1); assert.equal((await as("bob", "select * from orders")).length, 0);
  assert.equal((await as("bob", "select * from order_items")).length, 0); assert.equal((await fn("alice", "my_orders")).length, 1);
  await assert.rejects(as(null, "select * from orders"), /permission denied/);
  await as("alice", "insert into customer_addresses(user_id,street,suburb,postal_code) values($1,'x','Florida','1709')", [users.alice]);
  assert.equal((await as("bob", "select * from customer_addresses")).length, 0);
  await assert.rejects(as("bob", "insert into customer_addresses(user_id,street,suburb,postal_code) values($1,'x','Florida','1709')", [users.alice]), /row-level/);
  await assert.rejects(as("alice", "update orders set payment_status='paid'"), /permission denied/);
  assert.equal((await as("alice", "select * from profiles")).length, 1);
});
test("customers and visitors cannot reach staff tables or server functions", async () => {
  for (const who of [null, "alice"]) {
    for (const f of ["quote_cart('{}')", "place_order('{}')", "apply_payment_event('test','x',gen_random_uuid(),'succeeded',1)", "track_order('x')", "claim_notifications()", "hit_rate_limit('x',1,1)"]) await assert.rejects(as(who, `select ${f}`), /permission denied/);
    await assert.rejects(as(who, "select * from payment_events"), /permission denied/);
  }
  await assert.rejects(as(null, "select * from staff"), /permission denied/); await assert.rejects(as(null, "select * from promotions"), /permission denied/);
  assert.equal((await as("alice", "select * from promotions")).length, 0); assert.equal((await as("alice", "select * from staff")).length, 0);
  assert.equal((await as("alice", "update products set price_cents=1 returning id")).length, 0);
  await assert.rejects(fn("alice", "sales_report", "2026-01-01", "2026-01-02")); await assert.rejects(fn("alice", "dashboard_stats"));
  assert.equal((await as(null, "select * from settings where key='eft_details'")).length, 0);
  assert.equal((await as("alice", "select * from location_alerts")).length, 0);
});
test("role limits: kitchen, single-location manager, owner", async () => {
  assert.equal((await as("kitchen", "update products set price_cents=1 returning id")).length, 0);
  assert.equal((await as("kitchen", "update product_locations set is_sold_out=true where product_id=$1 returning product_id", [prod(12)])).length, 1);
  await assert.rejects(fn("kitchen", "sales_report", "2026-01-01", "2026-01-02"), /permission/);
  await assert.rejects(as("kitchen", "insert into staff(user_id,role_key,display_name) values($1,'owner','Bob')", [users.bob]), /row-level/);
  assert.equal((await as("manager2", "select * from orders")).length, 0);
  assert.equal((await as("manager2", "update delivery_zones set fee_cents=0 returning id")).length, 0);
  assert.equal((await as("manager2", "update products set price_cents=1 returning id")).length, 0); // products are shared by all locations
  assert.equal((await as("owner", "update staff set role_key='kitchen' where user_id=$1 returning user_id", [users.owner])).length, 0);
  assert.equal((await as("owner", "update products set price_cents=9600 where id=$1 returning id", [prod(1)])).length, 1);
  const log = (await pool.query("select * from audit_log where table_name='products' order by id desc limit 1")).rows[0]; assert.equal(log.before.price_cents, 9500); assert.equal(log.actor_id, users.owner);
  await as("owner", "update products set price_cents=9500 where id=$1", [prod(1)]);
});
test("tracking needs the private link or matching contact details", async () => {
  const o = await place();
  assert.equal(await fn("service", "track_order", o.reference), null);
  assert.equal(await fn("service", "track_order", o.reference, null, "someone@else.za"), null);
  assert.equal(await fn("service", "track_order", o.reference, null, "123"), null);
  assert.ok(await fn("service", "track_order", o.reference.toLowerCase(), null, "082 123 4567")); assert.ok(await fn("service", "track_order", o.reference, null, "Thandi@test.za")); assert.ok(await fn("service", "track_order", o.reference, o.token));
});
test("notifications are claimed once and retried with a delay", async () => {
  await pool.query("delete from notifications"); await place();
  const [a, b] = await Promise.all([as("service", "select * from claim_notifications(5)"), as("service", "select * from claim_notifications(5)")]);
  assert.equal(a.length + b.length, 1); const n = [...a, ...b][0];
  await fn("service", "finish_notification", n.id, false, "mail down");
  const r = (await pool.query("select status,next_attempt_at>now() later from notifications where id=$1", [n.id])).rows[0]; assert.equal(r.status, "queued"); assert.equal(r.later, true);
});
test("rate limit", async () => { const r = []; for (let i = 0; i < 4; i++) r.push(await fn("service", "hit_rate_limit", "t", 3, 60)); assert.deepEqual(r, [true, true, true, false]); });
