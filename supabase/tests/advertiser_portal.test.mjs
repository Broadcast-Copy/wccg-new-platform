// Proof for migration 122 (advertiser portal). Runs the real migration file in
// an in-memory Postgres with a small stand-in for the tables it builds on.
// Never touches the live database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node supabase/tests/advertiser_portal.test.mjs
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

// Invites
await refused("a client account cannot create an invite", A, "select portal_create_invite($1)", [CA]);
await refused("signed out cannot create an invite", null, "select portal_create_invite($1)", [CA]);
const old = (await as(S, "select portal_create_invite($1) c", [CA]))[0].c;
const code = (await as(S, "select portal_create_invite($1) c", [CA]))[0].c;
ok("a code is 32 hex characters", /^[0-9a-f]{32}$/.test(code));
await refused("a replaced code stops working", A, "select portal_accept_invite($1)", [old]);
await refused("the invites table cannot be read, even by staff", S, "select * from portal_invites");
ok("the code is not stored", !(await db.query("select code_hash from portal_invites")).rows.some((r) => r.code_hash === code));
await refused("signed out cannot use a code", null, "select portal_accept_invite($1)", [code]);
await refused("a wrong code is refused", A, "select portal_accept_invite($1)", ["0".repeat(32)]);
ok("before accepting, account A sees no client", (await as(A, "select * from portal_my_clients()")).length === 0);
ok("the right code connects the account", (await as(A, "select portal_accept_invite($1) n", [" " + code.toUpperCase() + " "]))[0].n === "Client A");
await refused("a used code cannot be used again", B, "select portal_accept_invite($1)", [code]);
await refused("a connected client cannot get a second code", S, "select portal_create_invite($1)", [CA]);
const cb = (await as(S, "select portal_create_invite($1) c", [CB]))[0].c;
ok("staff see one open invite", (await as(S, "select * from portal_open_invites()")).length === 1);
ok("a client sees no open invites", (await as(A, "select * from portal_open_invites()")).length === 0);
await db.exec("update portal_invites set expires_at = now() - interval '1 minute' where used_at is null and revoked_at is null");
await refused("an expired code is refused", B, "select portal_accept_invite($1)", [cb]);
const cb2 = (await as(S, "select portal_create_invite($1) c", [CB]))[0].c;
await as(B, "select portal_accept_invite($1)", [cb2]);

// Own account only
for (const [uid, own, other, name] of [[A, CA, CB, "A"], [B, CB, CA, "B"]]) {
  const me = await as(uid, "select * from portal_my_clients()");
  ok(`${name} sees exactly its own client`, me.length === 1 && me[0].id === own && !("notes" in me[0]));
  ok(`${name} cannot read the client table (internal notes)`, (await count(uid, "crm_clients")) === 0);
  const inv = await as(uid, "select client_id from sales_invoices");
  ok(`${name} sees only its own invoice`, inv.length === 1 && inv[0].client_id === own);
  const po = await as(uid, "select client_id from production_orders");
  ok(`${name} sees only its own production order`, po.length === 1 && po[0].client_id === own);
  await as(uid, "insert into portal_requests(client_id,created_by,kind,details) values ($1,$2,'new_campaign','hello')", [own, uid]);
  await refused(`${name} cannot send a request as the other client`, uid, "insert into portal_requests(client_id,created_by,kind,details) values ($1,$2,'question','x')", [other, uid]);
  const rq = await as(uid, "select client_id from portal_requests");
  ok(`${name} sees only its own request`, rq.length === 1 && rq[0].client_id === own);
  await as(uid, "insert into storage.objects(bucket_id,name) values ('crm-assets',$1)", [`${own}/x.mp3`]);
  await refused(`${name} cannot upload into the other client's folder`, uid, "insert into storage.objects(bucket_id,name) values ('crm-assets',$1)", [`${other}/x.mp3`]);
  await refused(`${name} cannot upload into another bucket`, uid, "insert into storage.objects(bucket_id,name) values ('sermons',$1)", [`${own}/x.mp3`]);
  await as(uid, "insert into client_assets(client_id,name,storage_path,uploaded_by) values ($1,'x',$2,$3)", [own, `${own}/x.mp3`, uid]);
  await refused(`${name} cannot list a file that sits in the other folder`, uid, "insert into client_assets(client_id,name,storage_path,uploaded_by) values ($1,'x',$2,$3)", [own, `${other}/x.mp3`, uid]);
  await refused(`${name} cannot plant an outside link as a file`, uid, "insert into client_assets(client_id,name,storage_path,file_url,uploaded_by) values ($1,'x',$2,'https://evil.test',$3)", [own, `${own}/x.mp3`, uid]);
}
ok("A sees only its own stored files", (await count(A, "storage.objects")) === 1);
ok("A sees only its own file list", (await count(A, "client_assets")) === 1);
await refused("a client cannot mark its request booked on sending", A, "insert into portal_requests(client_id,created_by,kind,details,status) values ($1,$2,'question','x','booked')", [CA, A]);
ok("a client cannot change a request afterwards", (await as(A, "update portal_requests set status='booked' returning id")).length === 0);
ok("a client cannot delete a request", (await as(A, "delete from portal_requests returning id")).length === 0);

// Airplay
const push = (key, date, rows, uid = null) => as(uid, "select station_push_spot_airings('station_wccg',$1,$2,$3) n", [key, date, JSON.stringify(rows)]);
const pushRefused = async (label, ...a) => { try { await push(...a); ok(label, false, "allowed"); } catch { ok(label, true); } };
await pushRefused("a wrong station key is refused", "20000000-0000-0000-0000-000000000009", "2026-01-05", []);
await pushRefused("today or later cannot be sent", KEY, "2999-01-01", []);
const day = [{ aired_at: "07:20:51", cart: 302, seconds: 30 }, { aired_at: "08:01:00", cart: 303, seconds: 30 }, { aired_at: "09:00:00", cart: 700, seconds: 60 }];
await push(KEY, "2026-01-05", [...day, { aired_at: "10:00:00", cart: 302, seconds: 30 }]);
ok("sending a day twice replaces it", (await push(KEY, "2026-01-05", day))[0].n === 3
  && Number((await db.query("select count(*) n from station_spot_airings")).rows[0].n) === 3);
await push(KEY, "2026-02-05", [{ aired_at: "07:00:00", cart: 302, seconds: 30 }]);
await as(S, "insert into crm_client_carts(client_id,cart,label,starts_on,ends_on) values ($1,302,'Spot A','2026-01-01','2026-01-31')", [CA]);
await as(S, "insert into crm_client_carts(client_id,cart,label,starts_on) values ($1,303,'Spot B','2026-01-01')", [CB]);
await refused("a cart cannot belong to two clients at once", S, "insert into crm_client_carts(client_id,cart,label,starts_on) values ($1,302,'x','2026-01-31')", [CB]);
await as(S, "insert into crm_client_carts(client_id,cart,label,starts_on) values ($1,302,'Reused','2026-02-01')", [CB]);
const air = (uid, c) => as(uid, "select cart, aired_on::text d, aired_at::text t from portal_airings($1,'2026-01-01','2026-03-01')", [c]);
const aA = await air(A, CA), aB = await air(B, CB);
ok("A sees its airing, not the reused cart's later one", aA.length === 1 && aA[0].cart === 302 && aA[0].d === "2026-01-05" && aA[0].t === "07:20:51", JSON.stringify(aA));
ok("B sees its own and the reused cart from its start", aB.length === 2, JSON.stringify(aB));
ok("A asking for B's airplay gets nothing", (await air(A, CB)).length === 0);
ok("staff can see a client's airplay", (await air(S, CA)).length === 1);
ok("A cannot read the station's airing table", (await count(A, "station_spot_airings")) === 0);
ok("A cannot read the cart list", (await count(A, "crm_client_carts")) === 0);
await refused("A cannot write airings", A, "insert into station_spot_airings values ('station_wccg','2026-01-06','01:00',302,30,'org_carson')");

// A stranger, and signed out
ok("a stranger sees nothing", (await count(N, "crm_clients")) + (await count(N, "sales_invoices")) + (await count(N, "portal_requests")) + (await count(N, "storage.objects")) === 0);
ok("signed out sees no clients or invoices", (await count(null, "crm_clients")) + (await count(null, "sales_invoices")) === 0);
await refused("signed out cannot read requests", null, "select * from portal_requests");
await refused("signed out cannot ask for airplay", null, "select * from portal_airings($1,'2026-01-01','2026-02-01')", [CA]);
await refused("signed out cannot list clients", null, "select * from portal_my_clients()");

// Staff
ok("staff see every client and request", (await count(S, "crm_clients")) === 2 && (await count(S, "portal_requests")) === 2);
const ask = "insert into ad_inquiries(business_name,contact_name,email) values ('New Co','Pat','pat@example.test')";
await as(null, ask); await as(N, ask);
ok("anyone can send an inquiry and staff see it", (await count(S, "ad_inquiries")) === 2);
await refused("signed out cannot read inquiries", null, "select * from ad_inquiries");
ok("a client cannot read inquiries", (await count(A, "ad_inquiries")) === 0);
await refused("the public cannot set an inquiry's status", null, "insert into ad_inquiries(business_name,contact_name,email,status) values ('x','x','x@y','won')");
await refused("a client cannot disconnect anyone", A, "select portal_disconnect($1)", [CB]);
await as(S, "select portal_disconnect($1)", [CA]);
ok("after a disconnect the old login sees nothing", (await as(A, "select * from portal_my_clients()")).length === 0 && (await count(A, "sales_invoices")) === 0);
await as(S, "update crm_clients set status='archived' where id=$1", [CB]);
ok("an archived client's login sees nothing", (await count(B, "sales_invoices")) === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
