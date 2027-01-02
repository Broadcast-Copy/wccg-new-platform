// Proof for migration 133 (phone inbox). Runs the real migration in an in-memory
// Postgres with a small stand-in for the tables it builds on. Never touches the live database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node --test supabase/tests/phone_inbox.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const db = new PGlite();

const u = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const ADMIN = u(1), SALES = u(2), DJ = u(3), LISTENER = u(4), OTHER_DJ = u(5);
const CLIENT = "10000000-0000-0000-0000-000000000001";

await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
create table auth.users(id uuid primary key);
insert into auth.users values ('${ADMIN}'),('${SALES}'),('${DJ}'),('${LISTENER}'),('${OTHER_DJ}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table profiles(id uuid primary key, display_name text, first_name text, last_name text, is_active boolean default true, is_internal boolean default false);
insert into profiles(id, display_name, is_internal) values ('${ADMIN}','Admin',true),('${SALES}','Seller',true),('${DJ}','DJ One',true),('${LISTENER}','Fan',false),('${OTHER_DJ}','DJ Two',true);
create table user_roles(profile_id uuid, role_id text);
insert into user_roles values ('${ADMIN}','admin'),('${SALES}','sales');
create function is_staff() returns boolean language sql stable security definer set search_path to 'public' as $$ select exists (select 1 from user_roles where profile_id=auth.uid()) $$;
create function is_admin() returns boolean language sql stable security definer set search_path to 'public' as $$ select exists (select 1 from user_roles where profile_id=auth.uid() and role_id='admin') $$;
create function can_access_org(p text) returns boolean language sql stable as $$ select p = 'org_carson' $$;
create table crm_clients(id uuid primary key, name text, contact_phone text, status text default 'active', org_id text default 'org_carson', created_at timestamptz default now());
insert into crm_clients(id,name,contact_phone) values ('${CLIENT}','Test Bakery','(910) 555-0142');
create table notifications(id text primary key default gen_random_uuid()::text, user_id uuid, type text, title text, body text, link text);
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant select on storage.objects to authenticated;
`);
await db.exec(readFileSync(path.join(here, "../migrations/133_phone_inbox.sql"), "utf8"));
await db.exec(`insert into phone_department_members values ('music','${DJ}')`);

const as = async (uid, sql, params) => {
  await db.exec(`select set_config('test.uid','${uid}',false); set role authenticated;`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec(`reset role; select set_config('test.uid','',false);`); }
};
let n = 0;
const arrive = async (fields) => {
  const row = { id: `20000000-0000-0000-0000-${String(++n).padStart(12, "0")}`, call_id: `c${n}`, line: "main", kind: "voicemail", ...fields };
  const keys = Object.keys(row);
  await db.exec("set role service_role");
  try {
    return (await db.query(`insert into phone_messages(${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row))).rows[0];
  } finally { await db.exec("reset role"); }
};

test("the CRM picks the department by kind, and keeps the one the caller asked for", async () => {
  for (const [kind, dept] of [["commercial", "sales"], ["song", "music"], ["shoutout", "promotions"], ["voicemail", "front_desk"], ["unfinished", "front_desk"]])
    assert.equal((await arrive({ kind })).department_id, dept, kind);
  assert.equal((await arrive({ kind: "voicemail", department_id: "music" })).department_id, "music");
  assert.equal((await arrive({ kind: "voicemail", department_id: "nonsense" })).department_id, "front_desk");
});

test("a caller is matched to their CRM client whatever way the number is written", async () => {
  assert.equal((await arrive({ caller_phone: "+19105550142" })).client_id, CLIENT);
  assert.equal((await arrive({ caller_phone: "+19105550199" })).client_id, null);
  assert.equal((await arrive({ caller_phone: null })).client_id, null);
});

test("only the right people see a message and its recording", async () => {
  const m = await arrive({ kind: "song", audio_path: "a/song.wav" });
  await db.exec(`insert into storage.objects(bucket_id,name) values ('phone-audio','a/song.wav')`);
  const sees = async (uid) => [
    (await as(uid, "select id from phone_messages where id=$1", [m.id])).length,
    (await as(uid, "select id from storage.objects where name='a/song.wav'")).length];
  assert.deepEqual(await sees(ADMIN), [1, 1]);
  assert.deepEqual(await sees(SALES), [1, 1]);
  assert.deepEqual(await sees(DJ), [1, 1]);
  assert.deepEqual(await sees(OTHER_DJ), [0, 0]);
  assert.deepEqual(await sees(LISTENER), [0, 0]);
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from phone_messages"), /permission denied/);
  await db.exec("reset role");
});

test("a department member can hand a message on, and the next person is notified", async () => {
  const m = await arrive({ kind: "song", caller_name: "Ann" });
  const notes = async (uid) => (await db.query("select count(*)::int c from notifications where user_id=$1 and title like '%Ann'", [uid])).rows[0].c;
  assert.equal(await notes(DJ), 1);
  const upd = "select update_phone_message($1,$2,$3,$4,$5)";
  await assert.rejects(as(OTHER_DJ, upd, [m.id, "done", "music", null, ""]), /not found/);
  await as(DJ, upd, [m.id, "new", "sales", OTHER_DJ, "please call"]);
  assert.equal(await notes(OTHER_DJ), 1);
  assert.equal((await as(DJ, "select id from phone_messages where id=$1", [m.id])).length, 0);
  await as(OTHER_DJ, upd, [m.id, "done", "sales", OTHER_DJ, "called"]);
  const [done] = await as(OTHER_DJ, "select * from phone_messages where id=$1", [m.id]);
  assert.deepEqual([done.status, done.handled_by, done.staff_note], ["done", OTHER_DJ, "called"]);
  assert.equal(await notes(OTHER_DJ), 1, "marking done notifies nobody");
});

test("nobody can edit what a caller said, and only admins change departments", async () => {
  await assert.rejects(as(ADMIN, "update phone_messages set transcript='x'"), /permission denied/);
  await as(SALES, "update phone_departments set name='Hacked' where id='music'");
  assert.equal((await as(SALES, "select name from phone_departments where id='music'"))[0].name, "Music");
  await as(ADMIN, "update phone_departments set name='Programming' where id='music'");
  assert.equal((await as(DJ, "select name from phone_departments where id='music'"))[0].name, "Programming");
  await assert.rejects(as(DJ, "insert into phone_department_members values ('sales',$1)", [DJ]), /row-level security/);
});

test("the people list is for the station only", async () => {
  assert.equal((await as(LISTENER, "select * from phone_people()")).length, 0);
  assert.deepEqual((await as(DJ, "select name from phone_people()")).map((r) => r.name), ["Admin", "DJ One", "DJ Two", "Seller"]);
});
