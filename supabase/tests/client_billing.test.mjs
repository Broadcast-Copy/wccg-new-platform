// Proof for migration 132. Runs the real migration files (077, 078, 122, 126, 132) in an
// in-memory Postgres, and follows one client and one agency from request to payment.
// Never touches the live database.
//   PGLITE_DIR=<folder with @electric-sql/pglite> node supabase/tests/client_billing.test.mjs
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

const sql = (n) => readFileSync(path.join(here, `../migrations/${n}.sql`), "utf8") + "\n";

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
create table production_orders(id uuid primary key default gen_random_uuid(), client_id uuid, title text, type text, brief text, due_date date, metadata jsonb, org_id text default 'org_carson');
create table profiles(id uuid primary key);
create table notifications(id text primary key default gen_random_uuid()::text, user_id uuid not null references profiles(id), type text, title text, body text, link text);
alter table notifications enable row level security;
create policy own on notifications for select using (user_id = auth.uid());
create schema net; create table net.sent(body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language plpgsql security definer as $$ begin insert into net.sent values (body); return 1; end $$;
create table production_order_files(id uuid primary key default gen_random_uuid(), order_id uuid, org_id text default 'org_carson');
create table client_assets(id uuid primary key default gen_random_uuid(), client_id uuid not null, name text not null, storage_path text, file_url text, uploaded_by uuid, org_id text default 'org_carson');
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant execute on all functions in schema storage, auth to anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['crm_clients','production_orders','production_order_files','client_assets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy tenant_isolation on public.%I as restrictive using (can_access_org(org_id))', t);
    execute format('create policy staff_all on public.%I to authenticated using (is_staff()) with check (is_staff())', t);
  end loop; end $$;
alter table storage.objects enable row level security;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant all on all tables in schema public, storage to anon, authenticated;
insert into auth.users values ('${A}','a@example.test'),('${B}','b@example.test'),('${S}','s@example.test'),('${N}','n@example.test');
insert into profiles select id from auth.users where id <> '${B}';
insert into user_roles values ('${S}','role_sales');
insert into airsuite_station_keys values ('station_wccg','${KEY}');
insert into crm_clients(id,name,status,notes) values ('${CA}','Client A','active','internal A'),('${CB}','Client B','active','internal B');
insert into production_orders(client_id,title) values ('${CA}','order A'),('${CB}','order B');
`);
await db.exec(sql("077_sales_portal") + sql("078_sales_invoices"));
for (const x of ["sales_products", "sales_deals", "sales_deal_items", "sales_invoices", "sales_invoice_items"])
  await db.exec(`alter table ${x} add column org_id text not null default 'org_carson';
    create policy tenant_isolation on ${x} as restrictive using (can_access_org(org_id));`);
await db.exec(sql("122_advertiser_portal") + sql("126_agency_portal"));
await db.exec(sql("132_client_plans_and_billing"));
await db.exec(sql("132_client_plans_and_billing")); // running it twice is harmless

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


const rpc = async (u, call, params = []) => (await as(u, `select ${call} r`, params))[0].r;
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const today = (await one("select (now() at time zone 'America/New_York')::date::text d")).d;
const D = (n) => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
const bell = async (u) => (await as(u, "select title, link from notifications where user_id = auth.uid()")).map((n) => n.title);

// 1. A client is invited, signs in and asks for a campaign
await rpc(A, "portal_accept_invite($1)", [await rpc(S, "portal_create_invite($1)", [CA])]);
await rpc(B, "portal_accept_invite($1)", [await rpc(S, "portal_create_invite($1)", [CB])]);
const reqId = (await as(A, `insert into portal_requests(client_id,created_by,kind,details,monthly_budget,starts_on) values ($1,$2,'new_campaign','Grand opening',500,$3) returning id`, [CA, A, D(10)]))[0].id;
ok("the sales team is told about a request", (await bell(S)).includes("Client A sent a request") && (await one("select body from net.sent")).body.id === reqId);
ok("the alert email carries no client details", JSON.stringify(Object.keys((await one("select body from net.sent")).body).sort()) === '["event","id"]');
const openDeal = (await as(S, "insert into sales_deals(client_id,title) values ($1,'X') returning id", [CB]))[0].id;
await refused("a client cannot attach a request to a deal", A, "insert into portal_requests(client_id,created_by,kind,details,deal_id) values ($1,$2,'question','x',$3)", [CA, A, openDeal]);
await refused("a client cannot start a deal", A, "select sales_deal_from_request($1)", [reqId]);
const deal = await rpc(S, "sales_deal_from_request($1)", [reqId]);
ok("staff turn the request into one deal, however often they press", (await rpc(S, "sales_deal_from_request($1)", [reqId])) === deal);
ok("what the client asked for is in the deal", /Grand opening[\s\S]*\$500/.test((await one("select notes from sales_deals where id=$1", [deal])).notes));

// 2. Plan
const send = (u = S, o = {}) => rpc(u, "sales_send_plan($1,$2,$3,$4,$5)", [o.deal ?? deal, D(10), o.ends ?? D(40), "Spots run weekdays.", o.by ?? D(7)]);
const sendNo = async (label, ...a) => { try { await send(...a); ok(label, false); } catch { ok(label, true); } };
const plans = (u, c = CA) => as(u, "select * from portal_plans($1)", [c]);
await sendNo("a plan with no price cannot be sent");
const spot = (await one("select id from sales_products where category='ad_spot' limit 1")).id;
await as(S, "insert into sales_deal_items(deal_id,product_id,description,qty,unit_price) values ($1,$2,'30 second spots',20,37.50),($1,null,'Commercial',1,99.99)", [deal, spot]);
ok("a client sees no plan before it is sent", (await plans(A)).length === 0);
await sendNo("a client cannot send a plan", A);
await sendNo("the last day cannot be before the first", S, { ends: D(1) });
await sendNo("a reply-by date in the past is refused", S, { by: D(-1) });
await send();
let pl = (await plans(A))[0];
ok("the client sees the plan to the cent", pl.state === "open" && pl.plan.total === 849.99 && pl.plan.items.length === 2, JSON.stringify(pl));
ok("but never the internal notes", !JSON.stringify(pl).includes("Source:"));
ok("another client does not", (await plans(B)).length === 0 && (await plans(N)).length === 0);
ok("the client is told", (await bell(A)).includes("WCCG sent you a plan to approve"));
for (const t of ["sales_deals", "sales_deal_items", "sales_products"]) ok(`a client reads nothing from ${t}`, (await count(A, t)) === 0);
const answer = (u, yes, v, name = "Ann Client") => rpc(u, "portal_answer_plan($1,$2,$3,$4,'Too much')", [deal, yes, v, name]);
const answerNo = async (label, ...a) => { try { await answer(...a); ok(label, false); } catch { ok(label, true); } };
await as(S, "update sales_deal_items set qty=10 where deal_id=$1 and product_id is not null", [deal]);
ok("edits stay hidden until the plan is sent again", (await plans(A))[0].plan.total === 849.99);
await send();
await answerNo("the client cannot approve a version they have not seen", A, true, pl.version);
pl = (await plans(A))[0];
await answerNo("another client cannot approve it", B, true, pl.version);
await answerNo("staff cannot approve for the client", S, true, pl.version);
await answerNo("a name is needed", A, true, pl.version, " ");
await answerNo("a missing version is refused", A, true, null);
await refused("a client cannot be given a won deal by a table edit", A, "insert into sales_deals(title) values ('x')");
await answer(A, false, pl.version);
ok("a no is recorded and the team is told why", (await plans(A))[0].state === "declined" && (await bell(S)).includes("Client A turned down a plan"));
await send();
await db.query("update sales_deals set expires_on=$2 where id=$1", [deal, D(-1)]);
ok("an old plan shows as expired", (await plans(A))[0].state === "expired");
await answerNo("and cannot be approved", A, true, pl.version);
await send();
pl = (await plans(A))[0];
await answer(A, true, pl.version);
await answerNo("a plan is answered once", A, true, pl.version);
ok("approval wins the deal and keeps who approved", (await one("select status, accepted_name n, accepted_by b from sales_deals where id=$1", [deal])).n === "Ann Client" && (await plans(A))[0].state === "accepted");
const po = (await db.query("select * from production_orders where metadata->>'deal_id'=$1", [deal])).rows;
ok("and starts the commercial", po.length === 1 && po[0].type === "commercial" && po[0].client_id === CA);
await sendNo("an approved plan cannot be sent again");
await refused("nor moved to another client", S, "update sales_deals set client_id=$2 where id=$1", [deal, CB]);
await refused("nor put back to quoted by a screen left open", S, "update sales_deals set status='quoted' where id=$1", [deal]);
ok("the team is told", (await bell(S)).includes("Client A approved a plan"));
await as(S, "insert into sales_deal_items(deal_id,description,qty,unit_price) values ($1,'Surprise',1,5000)", [deal]);

// 3. Invoice
await refused("a client cannot make an invoice", A, "select sales_make_invoice($1)", [deal]);
await refused("an open deal cannot be invoiced", S, "select sales_make_invoice($1)", [openDeal]);
const inv = await rpc(S, "sales_make_invoice($1)", [deal]);
await refused("a deal is invoiced once", S, "select sales_make_invoice($1)", [deal]);
await refused("even past the function", S, "insert into sales_invoices(deal_id,client_id,title) values ($1,$2,'again')", [deal, CA]);
const seen = async (u) => (await as(u, "select i.*, (select sum(line_total) from sales_invoice_items x where x.invoice_id=i.id) s from sales_invoices i"));
let si = (await seen(A))[0];
ok("the invoice is what was approved, not later edits", Number(si.total) === 474.99 && Number(si.s) === 474.99, JSON.stringify(si));
ok("another client does not see it", (await seen(B)).length === 0);
ok("the client is told about the invoice", (await bell(A)).some((t) => t.startsWith("New invoice")));
await refused("a payment link has to be https", S, "update sales_invoices set pay_url='javascript:alert(1)' where id=$1", [inv]);
await as(S, "update sales_invoices set pay_url='https://pay.example.test/1' where id=$1", [inv]);
ok("the client sees the payment link", (await seen(A))[0].pay_url === "https://pay.example.test/1");
await as(A, "update sales_invoices set status='paid'");
ok("a client cannot mark it paid", (await seen(A))[0].status === "unpaid");
const setInv = "select sales_set_invoice_status($1,$2,$3,$4)";
await refused("not through the function either", A, setInv, [inv, "paid", "check", null]);
await refused("a payment needs a method", S, setInv, [inv, "paid", null, null]);
await as(S, setInv, [inv, "paid", "check", "1042"]);
si = (await seen(A))[0];
const dealStatus = async () => (await one("select status s from sales_deals where id=$1", [deal])).s;
ok("a payment is dated and closes the deal", si.status === "paid" && si.paid_ref === "1042" && si.paid_method === "check" && (await dealStatus()) === "paid");
await refused("a paid invoice cannot be voided by accident", S, setInv, [inv, "void", null, null]);
await as(S, setInv, [inv, "unpaid", null, null]);
ok("a payment entered by mistake can be undone", (await dealStatus()) === "invoiced" && (await seen(A))[0].paid_on === null);
await as(S, setInv, [inv, "void", null, null]);
ok("voiding reopens the deal so it can be invoiced again", (await dealStatus()) === "won" && !!(await rpc(S, "sales_make_invoice($1)", [deal])));
const old = (await as(S, "insert into sales_deals(client_id,title,status,subtotal) values ($1,'Old style','won',250) returning id", [CB]))[0].id;
const oi = await rpc(S, "sales_make_invoice($1)", [old]);
ok("a won deal with only a total still invoices", Number((await one("select total t from sales_invoices where id=$1", [oi])).t) === 250 && Number((await one("select count(*) n from sales_invoice_items where invoice_id=$1", [oi])).n) === 1);

// 4. Agency: bill what aired
const X = "30000000-0000-0000-0000-00000000000a", Y = "30000000-0000-0000-0000-00000000000b";
await as(S, "insert into agencies(id,name) values ($1,'Agency X'),($2,'Agency Y')", [X, Y]);
await as(S, "insert into agency_clients(agency_id,client_id) values ($1,$2)", [X, CA]);
await rpc(N, "agency_accept_invite($1)", [await rpc(S, "agency_create_invite($1,'Buyer')", [X])]);
await rpc(B, "agency_accept_invite($1)", [await rpc(S, "agency_create_invite($1,'Buyer')", [Y])]);
const order = (await rpc(N, "agency_submit_order($1,$2)", [X, JSON.stringify({ client_id: CA, title: "Spring", estimate_no: "E-1", starts_on: D(10), ends_on: D(16),
  lines: [{ rate_id: "ros", spot_length: 30, per_day: [1, 1, 1, 1, 1, 1, 1] }] })])).id;
ok("the sales team is told about an agency order", (await bell(S)).some((t) => /Agency X sent order/.test(t)));
await as(S, "select agency_decide_order($1,true)", [order]);
ok("the buyer is told it was accepted", (await bell(N)).some((t) => /was accepted/.test(t)));
// Pretend it ran last week: seven booked spots, six aired.
await db.query("update agency_orders set starts_on=$2, ends_on=$3 where id=$1", [order, D(-8), D(-2)]);
await db.query("update agency_order_spots set air_date = air_date - 18, state='booked', cart=500, booked_time='15:00' where order_id=$1", [order]);
const push = (n, rows) => as(null, "select station_push_spot_airings('station_wccg',$1,$2,$3)", [KEY, D(n), JSON.stringify(rows)]);
const aired = [{ aired_at: "15:01:00", cart: 500, seconds: 30 }];
for (const n of [-8, -7, -6]) await push(n, aired);
const bill = (a, b, u = S) => rpc(u, "agency_make_invoice($1,$2,$3)", [order, D(a), D(b)]);
const billNo = async (label, ...a) => { try { await bill(...a); ok(label, false); } catch (e) { ok(label, true); return e.message; } };
ok("billing waits for the station's air record", /has not sent the air record/.test(await billNo("a period with days missing is refused", -8, -2)));
await billNo("a buyer cannot make an invoice", -8, -6, N);
await billNo("today cannot be billed", -8, 0);
const i1 = await bill(-8, -6);
const rate = Number((await one("select rate r from agency_order_lines where order_id=$1", [order])).r);
const tot = async (id) => Number((await one("select total t from sales_invoices where id=$1", [id])).t);
ok("three aired spots are billed at net", (await tot(i1)) === Math.round(rate * 3 * 85) / 100, `${await tot(i1)} at ${rate}`);
await billNo("the same spots are not billed twice", -8, -6);
for (const n of [-5, -4, -3]) await push(n, aired);
await push(-2, []);
const i2 = await bill(-8, -2);
ok("the next invoice has only the new spots, and not the missed one", (await tot(i2)) === Math.round(rate * 3 * 85) / 100);
ok("the lines add up to the total", Number((await one("select sum(line_total) s from sales_invoice_items where invoice_id=$1", [i2])).s) === (await tot(i2)));
ok("the agency reads its two invoices and their lines", (await seen(N)).length === 2 && (await seen(N)).every((x) => x.s !== null));
ok("the advertiser does not see the agency's price", !(await seen(A)).some((x) => x.agency_id));
ok("nor does another agency", !(await seen(B)).some((x) => x.agency_id));
await refused("an invoice cannot name both an agency and a client", S, "update sales_invoices set client_id=$2 where id=$1", [i1, CA]);
const paidAt = async () => (await one("select paid_at p from agency_orders where id=$1", [order])).p;
await as(S, setInv, [i1, "paid", "ach", null]);
ok("one payment of two leaves the order open", (await paidAt()) === null);
await as(S, setInv, [i2, "paid", "ach", null]);
ok("the last payment closes the order", (await paidAt()) !== null);
await as(S, setInv, [i2, "unpaid", null, null]); await as(S, setInv, [i2, "void", null, null]);
ok("voiding frees its spots to be billed again", (await paidAt()) === null && (await tot(await bill(-8, -2))) === (await tot(i1)));
await rpc(N, "agency_cancel_order($1,'x')", [order]).catch(() => {});

// 5. Alerts are never in the way, and never open
for (const f of ["notify_sales_team('request',gen_random_uuid(),'x','x','/')", "notify_account(null,null,'x','x','/')", "sales_deal_plan(gen_random_uuid())"])
  await refused(`nobody can call ${f.split("(")[0]} from the web`, A, `select ${f}`);
for (const f of ["portal_plans(gen_random_uuid())", "sales_make_invoice(gen_random_uuid())"]) await refused(`signed out cannot call ${f.split("(")[0]}`, null, `select ${f}`);
await db.exec("alter function net.http_post(text,jsonb,jsonb) rename to broken");
await as(A, `insert into portal_requests(client_id,created_by,kind,details) values ($1,$2,'question','Still saved')`, [CA, A]);
ok("a request is saved even if the alert fails", (await one("select count(*)::int n from portal_requests where details='Still saved'")).n === 1);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
