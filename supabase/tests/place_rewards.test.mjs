// Proof for migration 130 (claiming pages, spending points at businesses).
// Runs the real migration in an in-memory Postgres; never touches the live
// database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node supabase/tests/place_rewards.test.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const db = new PGlite();
const id = (n) => `00000000-0000-0000-0000-0000000000${n}`;
const ADMIN = id("0a"), OWNER = id("0b"), FAN = id("0c"), RIVAL = id("0d"), POOR = id("0e");
const read = (f) => readFileSync(path.join(here, "../migrations", f), "utf8");

await db.exec(`
create role anon; create role authenticated;
create schema auth; grant usage on schema auth, public to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_user::text $$;
create table auth.users(id uuid primary key);
create table profiles(id uuid primary key);
create table user_roles(profile_id uuid, role_id text);
create table notifications(id text primary key default gen_random_uuid()::text, user_id uuid not null, type text not null, title text not null, body text, link text);
create table user_points(id uuid primary key default gen_random_uuid(), user_id uuid unique not null, balance int not null default 0, updated_at timestamptz not null default now());
create table points_history(id uuid primary key default gen_random_uuid(), user_id uuid not null, amount int not null, reason text not null, description text, program text, created_at timestamptz not null default now());
create table points_rules(id uuid primary key default gen_random_uuid(), name text, trigger_type text, points_amount int, threshold int, cooldown_minutes int, is_active boolean default true);
create table reward_catalog(id text primary key, name text, points_cost int, stock_count int, is_active boolean default true, updated_at timestamptz);
create function is_staff() returns boolean language sql stable security definer as $$ select exists (select 1 from public.user_roles where profile_id = auth.uid()) $$;
create function is_admin() returns boolean language sql stable security definer as $$ select public.is_staff() $$;
create function user_points_enforce_balance() returns trigger language plpgsql security definer as $$ begin new.balance := coalesce((select sum(amount) from public.points_history where user_id = new.user_id), 0); return new; end $$;
create trigger e before insert or update on user_points for each row execute function user_points_enforce_balance();
create function points_history_sync_balance() returns trigger language plpgsql security definer as $$ begin insert into public.user_points(user_id) values (coalesce(new.user_id, old.user_id)) on conflict (user_id) do update set updated_at = now(); return null; end $$;
create trigger s after insert or update or delete on points_history for each row execute function points_history_sync_balance();
create schema storage; grant usage on schema storage to anon, authenticated;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security; grant all on storage.objects to anon, authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;`);
await db.exec(read("001_directory_listings.sql"));
await db.exec("grant all on directory_listings to anon, authenticated");
for (const u of [ADMIN, OWNER, FAN, RIVAL, POOR]) for (const t of ["auth.users", "profiles"]) await db.query(`insert into ${t} values ($1)`, [u]);
await db.query("insert into user_roles values ($1,'super_admin')", [ADMIN]);
await db.exec(`insert into directory_listings(id,name,slug,category) values ('rib','Test Ribs','test-ribs','Restaurants'),('cut','Test Cuts','test-cuts','Beauty & Barber');
insert into reward_catalog values ('badge','Badge',10,-1,true),('shirt','Shirt',10,1,true);`);
await db.exec(read("130_place_claims_and_rewards.sql"));
await db.exec(read("130_place_claims_and_rewards.sql")); // safe to run twice

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "ok  " : "FAIL"} ${label}${cond ? "" : "  " + detail}`); };
const eq = (label, a, b) => ok(label, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const as = async (uid, sql, params = []) => {
  await db.exec(`reset role; select set_config('test.uid','${uid ?? ""}',false); set role ${uid ? "authenticated" : "anon"};`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
};
const refused = async (label, uid, sql, params, match) => {
  try { ok(label, false, JSON.stringify(await as(uid, sql, params))); }
  catch (e) { ok(label, !match || e.message.includes(match), e.message); }
};
const one = async (sql, params) => Object.values((await db.query(sql, params)).rows[0])[0];
const give = (u, n) => db.query("insert into points_history(user_id,amount,reason) values ($1,$2,'SEED')", [u, n]);
const balance = (u) => one("select balance from user_points where user_id=$1", [u]);

// ── Claiming ──
const claim = "select submit_place_claim($1,'Test Person','Owner','910 555 0100') id";
await refused("signed out cannot claim", null, claim, ["rib"]);
const c1 = (await as(OWNER, claim, ["rib"]))[0].id;
await refused("the same person cannot claim twice", OWNER, claim, ["rib"], "already with the station");
const c2 = (await as(RIVAL, claim, ["rib"]))[0].id;
await refused("a phone number is needed", FAN, "select submit_place_claim('rib','Test Person','Owner','911')", [], "area code");
eq("others cannot read a claim's phone number", (await as(FAN, "select * from place_claims")).length, 0);
eq("claimants read only their own", (await as(OWNER, "select id from place_claims")).map((r) => r.id), [c1]);
eq("managers are notified", await one("select count(*)::int from notifications where user_id=$1", [ADMIN]), 2);
await refused("a claimant cannot approve", OWNER, "select review_place_claim($1,true)", [c1], "staff only");
await as(ADMIN, "select review_place_claim($1,true)", [c1]);
eq("approval hands over the page", await one("select owner_id from directory_listings where id='rib'"), OWNER);
eq("the rival claim is closed", await one("select status from place_claims where id=$1", [c2]), "rejected");
await refused("a claimed page cannot be claimed again", FAN, claim, ["rib"], "already been claimed");

// ── What an owner may change ──
await as(OWNER, `update directory_listings set hours='[null,"11:00-21:00",null,null,null,null,"18:00-02:00"]', featured=true, status='INACTIVE', slug='x', category='Churches', owner_id='${OWNER}' where id='rib'`);
eq("owners edit details but not status, featured, slug or category",
  (await db.query("select hours->>6 hours, featured, status, slug, category from directory_listings where id='rib'")).rows[0],
  { hours: "18:00-02:00", featured: false, status: "ACTIVE", slug: "test-ribs", category: "Restaurants" });
await as(OWNER, "delete from directory_listings where id='rib'");
eq("owners cannot delete a live page", await one("select count(*)::int from directory_listings where id='rib'"), 1);
await as(FAN, `insert into directory_listings(id,name,slug,category,owner_id,featured) values ('new','New Spot','new','Restaurants','${FAN}',true)`);
eq("a page anyone adds waits for the station", (await db.query("select status, featured from directory_listings where id='new'")).rows[0], { status: "PENDING", featured: false });
eq("and is not public", (await as(null, "select id from directory_listings where id='new'")).length, 0);
await refused("an ordinary account cannot publish it", FAN, "select review_new_place('new',true)", [], "staff only");
await as(ADMIN, "select review_new_place('new',true)");
eq("staff publish it as that person's page", (await as(FAN, "select status, claimed_at is not null c, place_counter_key('new') is not null k from directory_listings where id='new'"))[0], { status: "ACTIVE", c: true, k: true });

// ── Rewards ──
const save = "select save_place_offer(null,$1,$2,null,$3,$4,30,$1||'/a.jpg') id";
await refused("strangers cannot add a reward", FAN, save, ["rib", "$5 off", 500, 2], "do not manage");
const o1 = (await as(OWNER, save, ["rib", "$5 off any plate", 500, 2]))[0].id;
await refused("a reward needs a photo from its own page", OWNER, "select save_place_offer(null,'rib','$5 off',null,500,2,30,'cut/a.jpg')", [], "Add a photo");
const photo = "insert into storage.objects(bucket_id,name) values ('place-photos',$1)";
await as(OWNER, photo, ["rib/a.jpg"]);
eq("an owner adds photos to their own page", await one("select count(*)::int from storage.objects"), 1);
await refused("but not to someone else's", OWNER, photo, ["cut/a.jpg"], "row-level security");
await as(OWNER, "update storage.objects set name='rib/c.jpg'");
await as(OWNER, "delete from storage.objects");
eq("an approved photo cannot be swapped", await one("select name from storage.objects"), "rib/a.jpg");
await refused("hours need all seven days", OWNER, "update directory_listings set hours='[null]' where id='rib'", [], "hours_week");
eq("$5 costs 500 points", await one("select points_cost from place_offers where id=$1", [o1]), 500);
eq("listeners do not see an unapproved reward", (await as(FAN, "select * from place_offers")).length, 0);
await refused("an owner cannot approve it", OWNER, "select set_place_offer_status($1,'active')", [o1], "approves this reward first");
await give(FAN, 1200); await give(POOR, 40); await give(OWNER, 900); await give(RIVAL, 5000);
const redeem = "select redeem_place_offer($1) r";
await refused("an unapproved reward cannot be used", FAN, redeem, [o1], "not available");
await as(ADMIN, "select set_place_offer_status($1,'active')", [o1]);
eq("listeners see an approved reward", (await as(null, "select title from place_offers")).length, 1);
const cc = (await as(ADMIN, "select submit_place_claim('cut','Test Person','Owner','910 555 0100') id"))[0].id;
await as(ADMIN, "select review_place_claim($1,true)", [cc]);
await refused("points start with restaurants only", ADMIN, save, ["cut", "$5 off a cut", 500, 5], "not open to");

// ── Spending ──
await refused("signed out cannot spend", null, redeem, [o1]);
await refused("not enough points", POOR, redeem, [o1], "460 more points");
await refused("owners cannot spend at their own business", OWNER, redeem, [o1], "your own business");
const r1 = (await as(FAN, redeem, [o1]))[0].r;
eq("points leave when the code is issued", [r1.balance, await balance(FAN), r1.code.length], [700, 700, 6]);
const again = (await as(FAN, redeem, [o1]))[0].r;
eq("a double tap gives the same code and charges once", [again.code, again.balance], [r1.code, 700]);
eq("others cannot read the code", (await as(RIVAL, "select * from place_redemptions")).length, 0);
eq("the owner cannot see who redeemed", (await as(OWNER, "select * from place_redemptions")).length, 0);

const key = (await as(OWNER, "select place_counter_key('rib') k"))[0].k;
await refused("strangers cannot get the counter link", FAN, "select place_counter_key('rib')", [], "do not manage");
await refused("nobody reads the key table", OWNER, "select * from place_counter_keys");
const confirm = async (k, c) => (await as(null, "select confirm_place_code($1,$2) r", [k, c]))[0].r.result;
eq("a wrong link does nothing", await confirm(id("ff"), r1.code), "bad_link");
eq("a wrong code does nothing", await confirm(key, "ZZZZZZ"), "not_found");
eq("the counter accepts it, typed loosely, with no login", await confirm(key, ` ${r1.code.toLowerCase().slice(0, 3)}-${r1.code.slice(3)}`), "ok");
eq("a code works once", await confirm(key, r1.code), "already_used");
await refused("a used code cannot be cancelled for a refund", FAN, "select cancel_place_code($1)", [r1.id], "no longer open");
await refused("the same reward waits 30 days", FAN, redeem, [o1], "again on");

const r2 = (await as(RIVAL, redeem, [o1]))[0].r;
await refused("someone else cannot cancel it", FAN, "select cancel_place_code($1)", [r2.id], "no longer open");
await as(RIVAL, "select cancel_place_code($1)", [r2.id]);
eq("cancelling returns the points", await balance(RIVAL), 5000);
eq("returned points do not count as earned", await one("select count(*)::int from points_history where user_id=$1 and amount>0", [RIVAL]), 1);
const r3 = (await as(RIVAL, redeem, [o1]))[0].r;
await db.query("update place_redemptions set expires_at = now() - interval '1 minute' where id=$1", [r3.id]);
eq("a late code is refused", await confirm(key, r3.code), "expired");
eq("and its points are back", await balance(RIVAL), 5000);
const r4 = (await as(RIVAL, redeem, [o1]))[0].r;
await db.query("update place_redemptions set expires_at = now() - interval '1 minute' where id=$1", [r4.id]);
eq("the timer returns unused points", [await one("select expire_place_codes()"), await balance(RIVAL)], [1, 5000]);
const r5 = (await as(RIVAL, redeem, [o1]))[0].r; await confirm(key, r5.code);
await give(POOR, 1000);
await refused("the monthly limit holds", POOR, redeem, [o1], "used up for the month");

// ── Numbers and settings ──
const mine = await as(OWNER, "select * from place_reward_stats()");
eq("an owner sees only their page's totals", mine.map((m) => [m.place_id, m.used_month, Number(m.value_month_cents), m.customers, m.not_used]), [["rib", 2, 1000, 2, 3]]);
eq("staff see every claimed page", (await as(ADMIN, "select * from place_reward_stats()")).length, 3);
eq("listeners see none", (await as(POOR, "select * from place_reward_stats()")).length, 0);
await refused("only managers change what a point is worth", OWNER, "select set_place_reward_settings(true,1,15,null)", [], "Managers only");
await as(ADMIN, "select set_place_reward_settings(true,250,15,null)");
eq("one setting reprices every reward", await one("select points_cost from place_offers where id=$1", [o1]), 1250);
ok("opening every category works", !!(await as(ADMIN, save, ["cut", "$5 off a cut", 500, 5]))[0].id);
await as(OWNER, "select save_place_offer($1,'rib','$50 off',null,5000,5,30,'rib/b.jpg')", [o1]);
eq("an edited reward goes back for approval", await one("select status from place_offers where id=$1", [o1]), "pending");
await as(ADMIN, "select release_place('rib')");
eq("staff can take a page back", [await one("select owner_id from directory_listings where id='rib'"), await confirm(key, "ZZZZZZ")], [null, "bad_link"]);

// ── Earning ──
for (let i = 0; i < 4; i++) await as(ADMIN, "select award_points(500,'LISTENING')");
eq("earning stops at 1,000 points a day", await balance(ADMIN), 1000);
await as(FAN, "select redeem_reward('badge')");
await as(FAN, "select redeem_reward('shirt')");
eq("station rewards still work, and -1 stock is unlimited", await balance(FAN), 680);
await refused("a sold out reward is refused", FAN, "select redeem_reward('shirt')", [], "out of stock");
for (const f of ["return_place_code('" + r1.id + "')", "expire_place_codes()", "place_points_cost(100)"])
  await refused(`listeners cannot call ${f.split("(")[0]}`, FAN, `select ${f}`, [], "permission denied");
await refused("listeners cannot write a redemption", FAN, "update place_redemptions set status='returned'", [], "permission denied");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
