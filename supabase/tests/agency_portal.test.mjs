// Proof for migration 126 (agency portal). Runs the real migration files (122, 126) in
// an in-memory Postgres with a small stand-in for the tables it builds on.
// Never touches the live database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node supabase/tests/agency_portal.test.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const load = (m) => import(pathToFileURL(req.resolve(m)).href);
const { PGlite } = await load("@electric-sql/pglite");
const { pgcrypto } = await load("@electric-sql/pglite/contrib/pgcrypto");
const db = new PGlite({ extensions: { pgcrypto } });

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b";
const S = "00000000-0000-0000-0000-00000000000c", N = "00000000-0000-0000-0000-00000000000d";
const CA = "10000000-0000-0000-0000-00000000000a", CB = "10000000-0000-0000-0000-00000000000b";
const KEY = "20000000-0000-0000-0000-000000000001";

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema storage; create schema extensions;
create extension pgcrypto schema extensions;
grant usage on schema auth, storage, extensions, public to anon, authenticated;
create table auth.users(id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_user::text $$;
create table organizations(id text primary key); insert into organizations values ('org_carson');
create table stations(id text primary key, org_id text, status text, is_public boolean);
insert into stations values ('station_wccg','org_carson','active',true);
create table airsuite_station_keys(station_id text primary key, key uuid);
alter table airsuite_station_keys enable row level security;
create table user_roles(profile_id uuid, role_id text);
alter table user_roles enable row level security;
create policy own on user_roles for select using (profile_id = auth.uid());
create function can_access_org(p_org text) returns boolean language sql stable security definer set search_path to 'public' as
 $$ select exists (select 1 from public.stations s where s.org_id=p_org and s.status='active' and s.is_public) $$;
create function is_staff() returns boolean language sql stable security definer set search_path to 'public' as
 $$ select exists (select 1 from public.user_roles where profile_id=auth.uid() and replace(role_id,'role_','') in ('sales','admin','super_admin')) $$;
create function sales_set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create table crm_clients(id uuid primary key default gen_random_uuid(), name text not null, contact_name text, contact_email text, contact_phone text,
  status text not null default 'lead', portal_user_id uuid references auth.users(id), portal_email text, notes text, org_id text not null default 'org_carson');
create policy "Client reads own record" on crm_clients for select to authenticated using (portal_user_id = auth.uid());
create table sales_invoices(id uuid primary key default gen_random_uuid(), client_id uuid, total numeric, org_id text default 'org_carson');
create table sales_invoice_items(id uuid primary key default gen_random_uuid(), invoice_id uuid, org_id text default 'org_carson');
create table production_orders(id uuid primary key default gen_random_uuid(), client_id uuid, title text, org_id text default 'org_carson');
create table production_order_files(id uuid primary key default gen_random_uuid(), order_id uuid, org_id text default 'org_carson');
create table client_assets(id uuid primary key default gen_random_uuid(), client_id uuid not null, name text not null, storage_path text, file_url text, uploaded_by uuid, org_id text default 'org_carson');
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant execute on all functions in schema storage, auth to anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['crm_clients','sales_invoices','sales_invoice_items','production_orders','production_order_files','client_assets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy tenant_isolation on public.%I as restrictive using (can_access_org(org_id))', t);
    execute format('create policy staff_all on public.%I to authenticated using (is_staff()) with check (is_staff())', t);
  end loop; end $$;
alter table storage.objects enable row level security;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant all on all tables in schema public, storage to anon, authenticated;
insert into auth.users values ('${A}','a@example.test'),('${B}','b@example.test'),('${S}','s@example.test'),('${N}','n@example.test');
insert into user_roles values ('${S}','role_sales');
insert into airsuite_station_keys values ('station_wccg','${KEY}');
insert into crm_clients(id,name,status,notes) values ('${CA}','Client A','active','internal A'),('${CB}','Client B','active','internal B');
insert into sales_invoices(client_id,total) values ('${CA}',100),('${CB}',200);
insert into production_orders(client_id,title) values ('${CA}','order A'),('${CB}','order B');
`);
await db.exec(readFileSync(path.join(here, "../migrations/122_advertiser_portal.sql"), "utf8"));
await db.exec(readFileSync(path.join(here, "../migrations/126_agency_portal.sql"), "utf8"));

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "ok  " : "FAIL"} ${label}${cond ? "" : "  " + detail}`); };
const as = async (uid, sql, params = [], role = uid ? "authenticated" : "anon") => {
  await db.exec(`reset role; select set_config('test.uid','${uid ?? ""}',false); set role ${role};`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
};
const refused = async (label, uid, sql, params) => {
  try { const r = await as(uid, sql, params); ok(label, false, "allowed: " + JSON.stringify(r)); } catch (e) { ok(label, true); return e.message; }
};
const count = async (uid, from) => Number((await as(uid, `select count(*) n from ${from}`))[0].n);

// Two agencies. X buys for clients A and B; Y buys for client B only.
const X = "30000000-0000-0000-0000-00000000000a", Y = "30000000-0000-0000-0000-00000000000b";
await as(S, "insert into agencies(id,name,notes) values ($1,'Agency X','private note'),($2,'Agency Y','other note')", [X, Y]);
await as(S, "insert into agency_clients(agency_id,client_id) values ($1,$2),($1,$3),($4,$3)", [X, CA, CB, Y]);
await refused("a buyer cannot make an invite", A, "select agency_create_invite($1)", [X]);
const inv = async (g) => (await as(S, "select agency_create_invite($1,'Buyer') c", [g]))[0].c;
const cx = await inv(X), cy = await inv(Y);
ok("the invite code is not stored", !(await db.query("select code_hash h from agency_invites")).rows.some((r) => r.h === cx));
await refused("staff cannot read the invite table", S, "select * from agency_invites");
await refused("signed out cannot use an invite", null, "select agency_accept_invite($1)", [cx]);
ok("an invite connects a buyer", (await as(A, "select agency_accept_invite($1) n", [cx]))[0].n === "Agency X");
await as(B, "select agency_accept_invite($1)", [cy]);
await refused("an invite works once", N, "select agency_accept_invite($1)", [cx]);
const cz = await inv(X);
const open = await as(S, "select * from agency_open_invites($1)", [X]);
ok("staff see the open invite, a buyer does not", open.length === 1 && (await as(A, "select * from agency_open_invites($1)", [X])).length === 0);
await as(S, "select agency_revoke_invite($1)", [open[0].id]);
await refused("a cancelled invite stops working", N, "select agency_accept_invite($1)", [cz]);

const my = async (u) => (await as(u, "select agency_my() m"))[0].m;
const mx = await my(A), my2 = await my(B);
ok("X sees its two clients, Y its one", mx.length === 1 && mx[0].clients.length === 2 && my2[0].clients.length === 1 && my2[0].clients[0].name === "Client B");
ok("a buyer is not shown notes, credit or the automatic setting", !/private note|credit_limit|auto_accept/.test(JSON.stringify(mx)));
for (const t of ["agencies", "agency_members", "agency_clients", "crm_clients", "sales_invoices", "agency_order_spots", "station_avails", "agency_settings"])
  ok(`a buyer reads nothing from ${t}`, (await count(A, t)) === 0);
await refused("a buyer cannot add a client to the agency", B, "insert into agency_clients(agency_id,client_id) values ($1,$2)", [Y, CA]);

// Dates: the next Monday at least 10 days out, whatever day the test runs.
const day0 = new Date(Date.now() + 10 * 864e5); while (day0.getUTCDay() !== 1) day0.setUTCDate(day0.getUTCDate() + 1);
const D = (n) => new Date(day0.getTime() + n * 864e5).toISOString().slice(0, 10);
const order = (o = {}, line = {}) => ({ client_id: CA, title: "Spring", starts_on: D(0), ends_on: D(4),
  lines: [{ rate_id: "wd_morning", spot_length: 30, per_day: [2, 2, 2, 2, 2, 0, 0], ...line }], ...o });
const submit = async (u, g, o, preview = false) => (await as(u, "select agency_submit_order($1,$2,$3) r", [g, JSON.stringify(o), preview]))[0].r;
const no = async (label, u, g, o) => refused(label, u, "select agency_submit_order($1,$2)", [g, JSON.stringify(o)]);
const check = (r, key) => r.checks.find((c) => c.key === key)?.ok;

await no("a buyer cannot order for another agency", B, X, order());
await no("a buyer cannot order for a client that is not theirs", B, Y, order());
await no("signed out cannot order", null, X, order());
await no("the first day has to be ahead", A, X, order({ starts_on: "2020-01-01" }));
await no("a weekday time is refused on Saturday", A, X, order({}, { per_day: [0, 0, 0, 0, 0, 1, 0] }));
await no("a negative count is refused", A, X, order({}, { per_day: [-1, 2, 2, 2, 2, 0, 0] }));
await no("an order with no spots is refused", A, X, order({}, { per_day: [0, 0, 0, 0, 0, 0, 0] }));
await no("an odd length is refused", A, X, order({}, { spot_length: 45 }));

const pv = await submit(A, X, order(), true);
ok("a preview prices the order and saves nothing", pv.spots === 10 && Number(pv.gross) === 600 && Number(pv.net) === 510 && (await count(S, "agency_orders")) === 0 && (await count(S, "agency_order_spots")) === 0, JSON.stringify(pv));
ok("with no terms and no open-time report, those checks are unknown", check(pv, "credit") === null && check(pv, "room") === null && check(pv, "rates") === true);
const o1 = await submit(A, X, order({ estimate_no: "E-1" }));
ok("a new agency's order waits for a person", o1.status === "review");
ok("a price below the card is caught", check(await submit(A, X, order({}, { rate: 20 }), true), "rates") === false);
await as(S, "update agency_clients set agreed_rate=20 where agency_id=$1 and client_id=$2", [X, CA]);
ok("the agreed price for that client passes", check(await submit(A, X, order({}, { rate: 20 }), true), "rates") === true);
ok("a price below the agreed price is caught", check(await submit(A, X, order({}, { rate: 19 }), true), "rates") === false);
ok("the same price for another client is caught", check(await submit(A, X, order({ client_id: CB }, { rate: 20 }), true), "rates") === false);
ok("political ads go to a person", check(await submit(A, X, order({ is_political: true }), true), "political") === false);
ok("crowded spots are caught", check(await submit(A, X, order({}, { per_day: [9, 0, 0, 0, 0, 0, 0] }), true), "spacing") === false);
const tomorrow = (await db.query("select ((now() at time zone 'America/New_York')::date+1)::text d")).rows[0].d;
ok("tomorrow is too soon", check(await submit(A, X, order({ starts_on: tomorrow, ends_on: D(4) }, { rate_id: "ros", per_day: [1, 1, 1, 1, 1, 1, 1] }), true), "dates") === false);

// Automatic acceptance
const push2 = (rows, key = KEY) => as(null, "select station_push_avails('station_wccg',$1,$2) n", [key, JSON.stringify(rows)]);
await refused("open time needs the station key", null, "select station_push_avails('station_wccg','x','[]')");
const hours = (d, sec) => Array.from({ length: 24 }, (_, h) => ({ date: D(d), hour: h, open_spots: sec }));
await push2([0, 1, 2, 3, 4].flatMap((d) => hours(d, 1)));  // one position an hour
await as(S, "update agencies set auto_accept=true, credit_limit=1300 where id=$1", [X]);
const aft = { rate_id: "wd_afternoon" };                          // 3 to 7 PM: 4 positions a day, $40
const wm = await submit(A, X, order(), true);
ok("weekday mornings always need the station", wm.status === "review" && check(wm, "hours") === null);
const o2 = await submit(A, X, order({}, aft));
ok("an order that passes everything is accepted by itself", o2.status === "accepted", JSON.stringify(o2.checks));
const o3 = await submit(A, X, order({}, { ...aft, spot_length: 60 }));
ok("a second one that just fits is accepted, whatever its length", o3.status === "accepted", JSON.stringify(o3.checks));
const o4 = await submit(A, X, order({}, { ...aft, per_day: [1, 0, 0, 0, 0, 0, 0] }));
ok("one spot more does not fit, and waits", o4.status === "review" && check(o4, "room") === false, JSON.stringify(o4.checks));
const o5 = await submit(A, X, order({}, { rate_id: "wd_evening" }));  // net owed 340 + 340 + 255 = 935
ok("a different time still has room", o5.status === "accepted", JSON.stringify(o5.checks));
const o6 = await submit(A, X, order({}, { rate_id: "wd_midday", per_day: [1, 1, 1, 1, 1, 0, 0] })); // 212.50
ok("only the hours that may be sold are counted (2 to 3 PM)", check(o6, "room") === true && o6.status === "accepted" && check(await submit(A, X, order({}, { rate_id: "wd_midday", per_day: [1, 0, 0, 0, 0, 0, 0] }), true), "room") === false, JSON.stringify(o6.checks));
const ros = (n) => submit(A, X, order({}, { rate_id: "ros", per_day: [n, 0, 0, 0, 0, 0, 0] }), true);
// 2 PM to midnight is 10 positions; 1 midday + 4 afternoon + 2 evening are promised.
ok("any-time orders count what is promised inside them", check(await ros(3), "room") === true && check(await ros(4), "room") === false);
const o7 = await submit(A, X, order({}, { rate_id: "wd_overnight", per_day: [6, 6, 6, 0, 0, 0, 0] })); // 229.50 more, over 1300
ok("over the credit limit waits for a person", o7.status === "review" && check(o7, "credit") === false && check(o7, "room") === true, JSON.stringify(o7.checks));
await refused("a buyer cannot mark an order paid", A, "select agency_mark_paid($1,true)", [o2.id]);
await as(S, "select agency_mark_paid($1,true)", [o2.id]);
ok("paying frees credit", check(await submit(A, X, order({}, { rate_id: "wd_overnight", per_day: [6, 6, 6, 0, 0, 0, 0] }), true), "credit") === true);
await db.exec("update station_avails set received_at = now() - interval '3 days'");
ok("an old open-time report is not trusted", check(await submit(A, X, order({}, { rate_id: "wd_evening" }), true), "room") === null);

// Separation
const oy = await submit(B, Y, order({ client_id: CB, title: "Y order" }));
ok("each agency sees only its own orders", (await as(B, "select id from agency_orders")).map((r) => r.id).join() === oy.id && !(await as(A, "select id from agency_orders")).some((r) => r.id === oy.id));
ok("and only its own lines", (await count(B, "agency_order_lines")) === 1);
ok("another agency's schedule is empty", (await as(B, "select * from agency_order_schedule($1)", [o2.id])).length === 0);
await refused("another agency's order cannot be cancelled", B, "select agency_cancel_order($1)", [o2.id]);
await refused("a buyer cannot accept an order", A, "select agency_decide_order($1,true)", [o1.id]);
await refused("a buyer cannot change an order", A, "update agency_orders set status='accepted' where id=$1", [o1.id]);
await refused("a buyer cannot raise its own credit", A, "select agency_staff_cancel($1,'2999-01-01')", [o2.id]);
ok("a buyer cannot switch on automatic", (await as(B, "update agencies set auto_accept=true returning id")).length === 0);
ok("a buyer sees no direct requests or files of its clients", (await count(A, "portal_requests")) === 0 && (await count(A, "client_assets")) === 0);
ok("the client's own login does not see agency orders", (await count(N, "agency_orders")) === 0);

// Files
const put = (u, p) => as(u, "insert into storage.objects(bucket_id,name) values ('crm-assets',$1)", [p]);
await put(A, `agency/${X}/one.mp3`); await put(B, `agency/${Y}/y.mp3`);
await refused("a buyer cannot upload into another agency's folder", B, "insert into storage.objects(bucket_id,name) values ('crm-assets',$1)", [`agency/${X}/z.mp3`]);
ok("a buyer sees only its agency's files", (await count(A, "storage.objects")) === 1);
const file = (u, o, p, len = 30, sec = 30, rep = false) => as(u, "select agency_add_file($1,'audio','c.mp3',$2,$3,$4,null,$5) f", [o, p, len, sec, rep]);
const fileNo = async (label, ...a) => { try { await file(...a); ok(label, false, "allowed"); } catch { ok(label, true); } };
await fileNo("a file has to be there", A, o2.id, `agency/${X}/none.mp3`);
await fileNo("another agency's file cannot be attached", A, o2.id, `agency/${Y}/y.mp3`);
await fileNo("a file cannot be added to another agency's order", B, o2.id, `agency/${Y}/y.mp3`);
await fileNo("a 45 second file is refused for a 30", A, o2.id, `agency/${X}/one.mp3`, 30, 45);
await fileNo("a length that was not ordered is refused", A, o2.id, `agency/${X}/one.mp3`, 60, 60);

// The station
const work = async (key = KEY) => (await as(null, "select station_agency_work('station_wccg',$1) w", [key]))[0].w;
const report = async (rows) => (await as(null, "select station_agency_report('station_wccg',$1,$2) n", [KEY, JSON.stringify(rows)]))[0].n;
await refused("the station's work list needs its key", null, "select station_agency_work('station_wccg','nope')");
ok("nothing is handed to the station without a commercial", (await work()).length === 0);
await file(A, o2.id, `agency/${X}/one.mp3`);
ok("nor before the station gives the commercial a cart", (await work()).length === 0);
const fileOf = async (o) => (await db.query("select id from agency_order_files where order_id=$1 and is_active", [o])).rows[0].id;
const cart = (u, f, n) => as(u, "select agency_set_cart($1,$2)", [f, n]);
const cartNo = async (label, ...a) => { try { await cart(...a); ok(label, false, "allowed"); } catch { ok(label, true); } };
await cartNo("a buyer cannot set a cart", A, await fileOf(o2.id), 500);
await cartNo("PSA carts are refused", S, await fileOf(o2.id), 250);
await as(S, "insert into crm_client_carts(client_id,cart,label,starts_on) values ($1,400,'Other client','2026-01-01')", [CB]);
await cartNo("a cart that belongs to another client is refused", S, await fileOf(o2.id), 400);
await cart(S, await fileOf(o2.id), 500);
let w = await work();
ok("with a commercial, the accepted order is handed over", w.length === 1 && w[0].order_id === o2.id && w[0].book.length === 10 && w[0].files[0].cart === 500);
ok("an order in review is never handed over", !w.some((x) => x.order_id === o1.id));
const revSpot = (await db.query("select id from agency_order_spots where order_id=$1 limit 1", [o1.id])).rows[0].id;
ok("the station cannot book an order in review", (await report([{ id: revSpot, state: "booked", time: "07:00", cart: 500 }])) === 0);
const b = w[0].book;
await report(b.map((s, i) => i === 9 ? { id: s.id, state: "no_room" } : { id: s.id, state: "booked", time: i % 2 ? "17:20" : "15:20", cart: 500 }));
ok("booked spots leave the work list", (await work()).length === 0);
const sched = (o, u = A) => as(u, "select id, air_date::text d, state, booked_time::text b, aired_time::text a from agency_order_schedule($1)", [o]);
let sc = await sched(o2.id);
await db.exec("begin");
const lost = (await db.query("select id from agency_order_spots where order_id=$1 and state='booked' order by air_date desc limit 1", [o2.id])).rows[0].id;
await report([{ id: lost, state: "no_room" }]);
ok("a booked spot that lost its place can be reported", (await sched(o2.id)).some((x) => x.id === lost && x.state === "no_room" && x.b === null));
await db.exec("rollback; begin");
await db.query("update agency_order_spots set air_date = current_date - 3 where id=$1", [lost]);
ok("not once its day has passed", (await report([{ id: lost, state: "no_room" }])) === 0);
await db.exec("rollback");
ok("the agency sees the booked times and the one with no room", sc.length === 10 && sc.filter((x) => x.state === "booked").length === 9 && sc.filter((x) => x.state === "no_room").length === 1);

// Aired: two booked that day, one airing arrives.
await db.query("insert into station_spot_airings values ('station_wccg',$1,'15:21:10',500,30,'org_carson')", [D(0)]);
await db.query("insert into station_spot_airing_days(station_id,aired_on) values ('station_wccg',$1)", [D(0)]);
sc = (await sched(o2.id)).filter((x) => x.d === D(0));
ok("one airing marks one spot aired and the other missed", sc.map((x) => x.state).sort().join() === "aired,missed" && sc.find((x) => x.state === "aired").a === "15:21:10", JSON.stringify(sc));

const prog = async (u, g) => as(u, "select * from agency_progress($1)", [g]);
const p2 = (await prog(A, X)).find((r) => r.order_id === o2.id);
ok("the order list shows how far along an order is", p2.aired === 1 && p2.booked === 7 && p2.problem === 2 && p2.waiting === 0, JSON.stringify(p2));
ok("not to another agency", (await prog(B, X)).length === 0);

// Cancel
ok("an order in review cancels at once", (await as(A, "select agency_cancel_order($1,'x') s", [o1.id]))[0].s === "cancelled");
ok("an accepted order becomes a request", (await as(A, "select agency_cancel_order($1,'budget') s", [o2.id]))[0].s === "requested");
ok("nothing is removed until the station confirms", (await sched(o2.id)).filter((x) => x.state === "booked").length === 7);
await refused("today cannot be cancelled", S, "select agency_staff_cancel($1,(now() at time zone 'America/New_York')::date)", [o2.id]);
await as(S, "select agency_staff_cancel($1,$2)", [o2.id, D(2)]);
w = await work();
ok("booked spots after the date go back to the station to remove", w.length === 1 && w[0].remove.length === 5 && w[0].remove[0].cart === 500 && w[0].book.length === 0, JSON.stringify(w[0]));
const left = (await db.query("select spots, gross, net, ends_on::text e from agency_orders where id=$1", [o2.id])).rows[0];
ok("the order is priced on what is left", left.spots === 4 && Number(left.gross) === 160 && Number(left.net) === 136 && left.e === D(1), JSON.stringify(left));
await report(w[0].remove.map((s) => ({ id: s.id, state: "cancelled" })));
ok("the station confirms and the list is empty", (await work()).length === 0);
// Cancelled while the station was busy booking it
await put(A, `agency/${X}/two.mp3`); await file(A, o3.id, `agency/${X}/two.mp3`, 60, 60); await cart(S, await fileOf(o3.id), 501);
const race = (await work())[0].book;
await as(S, "select agency_staff_cancel($1,$2)", [o3.id, D(0)]);
await report([{ id: race[0].id, state: "booked", time: "07:00", cart: 501 }]);
w = await work();
ok("a late booking on a cancelled order is sent back for removal", w.length === 1 && w[0].remove.length === 1 && w[0].book.length === 0);

// Ordering again with the same commercial
await db.exec("update station_avails set received_at = now()");
const again = await submit(A, X, order({ reuse_from: o2.id }, { rate_id: "wd_evening", per_day: [1, 1, 0, 0, 0, 0, 0] }));
w = await work();
ok("a repeat order brings its commercial and cart, and needs no one", again.status === "accepted" && w.find((x) => x.order_id === again.id)?.files[0].cart === 500 && w.find((x) => x.order_id === again.id).book.length === 2, JSON.stringify([again.checks, w]));
const steal = await submit(B, Y, order({ client_id: CB, reuse_from: o2.id }));
ok("another agency cannot reuse that commercial", (await db.query("select 1 from agency_order_files where order_id=$1", [steal.id])).rows.length === 0);
ok("nor can another client of the same agency", (await submit(A, X, order({ client_id: CB, reuse_from: o2.id }))) && Number((await db.query("select count(*) n from agency_order_files f join agency_orders o on o.id=f.order_id where o.client_id=$1", [CB])).rows[0].n) === 0);

// Staff decisions
await refused("an order is decided once", S, "select agency_decide_order($1,true)", [o2.id]);
await as(S, "select agency_decide_order($1,false,'Try next week')", [o4.id]);
const dec = (await as(A, "select status, station_note from agency_orders where id=$1", [o4.id]))[0];
ok("the agency sees a declined order and why", dec.status === "declined" && dec.station_note === "Try next week");
await fileNo("a closed order takes no files", A, o4.id, `agency/${X}/one.mp3`);
await as(S, "update agencies set status='paused' where id=$1", [X]);
await no("a paused agency cannot order", A, X, order());
await as(S, "delete from agency_clients where agency_id=$1 and client_id=$2", [Y, CB]);
await no("a client moved away cannot be ordered for", B, Y, order({ client_id: CB }));
ok("but the agency keeps its past order", (await count(B, "agency_orders")) === 2);
await as(S, "delete from agency_members where agency_id=$1 and user_id=$2", [X, A]);
ok("a removed buyer sees nothing", (await my(A)).length === 0 && (await count(A, "agency_orders")) === 0 && (await count(A, "storage.objects")) === 0);

// A year-long order stays quick
await as(S, "select 1");
const t0 = Date.now();
const big = await submit(B, Y, order({ client_id: CB }), true).catch((e) => e.message);
ok("still refused after the client left", typeof big === "string");
await as(S, "insert into agency_clients(agency_id,client_id) values ($1,$2)", [Y, CB]);
const yr = await submit(B, Y, order({ client_id: CB, ends_on: D(360) }, { rate_id: "ros", per_day: [10, 10, 10, 10, 10, 10, 10] }), true);
ok("a year of 10 spots a day is checked in seconds", yr.spots === 3610 && Date.now() - t0 < 20000, JSON.stringify([yr.spots, Date.now() - t0]));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
