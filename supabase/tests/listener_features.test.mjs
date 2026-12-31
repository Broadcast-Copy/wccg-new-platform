// Proof for migrations 126 and 127. Runs the real files in an in-memory
// Postgres. Never touches the live database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node --test supabase/tests/listener_features.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const migration = (name) => readFileSync(path.join(here, "../migrations", name), "utf8");

const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create table stations(id text primary key); insert into stations values ('station_wccg');
create function is_staff() returns boolean language sql stable as $$ select current_setting('test.staff', true) = 'yes' $$;
create table song_requests(
  id uuid primary key default gen_random_uuid(), user_id uuid not null, title text not null, artist text not null,
  album_art text, is_priority boolean default false, status text not null default 'pending'
    constraint song_requests_status_check check (status in ('pending','playing','played','rejected')),
  position int, created_at timestamptz not null default now(), station_id text not null default 'station_wccg');
alter table song_requests enable row level security;
create policy "Users can view all requests" on song_requests for select using (true);
create policy "Users can insert own requests" on song_requests for insert with check (true);
insert into song_requests(user_id, title, artist) values (gen_random_uuid(), 'Old', 'Row');
create table check_in_locations(id text primary key, station_id text, is_active boolean, created_at timestamptz);
insert into check_in_locations values ('sample', 'station_wccg', true, '2026-06-17'), ('real', 'station_wccg', true, '2027-02-01');
create table shows(id text primary key, time_slot text);
insert into shows values ('show_deja_vu', '10:00 AM - 3:00 PM');
create table schedule_blocks(id text primary key, stream_id text not null, show_id text, title text not null, day_of_week int not null,
  start_time text not null, end_time text not null, is_override boolean not null default false, is_active boolean not null default true, station_id text not null);
insert into schedule_blocks values ('old', 'stream_main', 'show_deja_vu', 'x', 6, '10:00', '15:00', false, true, 'station_wccg');
`);
for (const name of ["126_listener_requests_contests.sql", "127_schedule_real_hours.sql"]) {
  await db.exec(migration(name));
  await db.exec(migration(name));
}

async function as(role, staff, query, params) {
  await db.exec(`set test.staff = '${staff ? "yes" : "no"}'; set role ${role}`);
  try { return (await db.query(query, params)).rows; } finally { await db.exec("reset role"); }
}
const request = (track, hash, title = "Song") =>
  as("service_role", false, "insert into song_requests(track_id, title, artist, requester_hash, note) values ($1, $2, 'A', $3, 'private')", [track, title, hash]);

test("requests: visitors cannot read or write the table", async () => {
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(as(role, false, "insert into song_requests(title, artist) values ('x','y')"), /permission denied/);
  }
  await assert.rejects(as("anon", false, "select * from song_requests"), /permission denied/);
  assert.equal((await as("authenticated", false, "select * from song_requests")).length, 0);
  assert.ok((await as("authenticated", true, "select * from song_requests")).length > 0);
});

test("requests: the public list counts people, and leaves out typed and hidden songs", async () => {
  await request(1, "a", "One"); await request(1, "a", "One"); await request(1, "b", "One");
  await request(2, "a", "Two"); await request(null, "a", "typed words"); await request(3, "a", "Hide me");
  await as("authenticated", true, "update song_requests set status = 'hidden' where track_id = 3");
  const rows = await as("anon", false, "select * from most_requested_songs()");
  assert.deepEqual(rows.map((r) => [r.title, Number(r.requests)]), [["One", 2], ["Two", 1]]);
  assert.ok(!("note" in rows[0]));
});

test("requests: staff change only the status", async () => {
  await assert.rejects(as("authenticated", true, "update song_requests set title = 'x'"), /permission denied/);
});

const HOUR = 3_600_000;
const at = (ms) => new Date(Date.now() + ms).toISOString();
async function contest(status, from, to, keyword = null) {
  const [row] = await as("authenticated", true,
    `insert into contests(title, prize, prize_value, how_to_enter, how_won, keyword, starts_at, ends_at, status)
     values ('Tickets', 'Two tickets', 80, 'Fill in the form here', 'Drawn at random', $1, $2, $3, $4) returning id`,
    [keyword, at(from), at(to), status]);
  return row.id;
}
let n = 0;
const enter = async (id, over = {}) => {
  n += 1;
  const e = { name: "Test Person", email: `t${n}@example.com`, phone: `910555${1000 + n}`, zip: "28301", ofAge: true, word: null, ...over };
  return (await as("anon", false, "select enter_contest($1,$2,$3,$4,$5,$6,$7) r", [id, e.name, e.email, e.phone, e.zip, e.ofAge, e.word]))[0].r;
};

test("contests: publishing needs the prize value and the rules", async () => {
  await assert.rejects(as("authenticated", true,
    `insert into contests(title, prize, starts_at, ends_at, status) values ('Bare', 'Thing', now(), now() + interval '1 day', 'published')`), /check constraint/);
});

test("contests: the public list hides drafts and never carries the word", async () => {
  const open = await contest("published", -HOUR, HOUR, "Juice");
  await contest("draft", -HOUR, HOUR);
  const rows = await as("anon", false, "select * from public_contests()");
  assert.deepEqual(rows.map((r) => r.id), [open]);
  assert.equal(rows[0].needs_word, true);
  assert.ok(!JSON.stringify(rows).includes("Juice"));
  await assert.rejects(as("anon", false, "select keyword from contests"), /permission denied/);
  assert.equal((await as("authenticated", false, "select * from contests")).length, 0);
});

test("contests: each reason to refuse an entry", async () => {
  const id = await contest("published", -HOUR, HOUR, "Real Juice!");
  assert.equal(await enter(id), "word");
  assert.equal(await enter(id, { word: "real juice" }), "entered");
  assert.equal(await enter(id, { word: "realjuice", ofAge: false }), "age");
  assert.equal(await enter(id, { word: "realjuice", zip: "abc" }), "details");
  assert.equal(await enter(id, { word: "realjuice", phone: "(910) 555-7777", email: "One@Example.com" }), "entered");
  assert.equal(await enter(id, { word: "realjuice", email: "one@example.com" }), "already");
  assert.equal(await enter(id, { word: "realjuice", phone: "+1 910-555-7777" }), "already");
  assert.equal(await enter(await contest("published", HOUR, 2 * HOUR)), "closed");
  assert.equal(await enter(await contest("draft", -HOUR, HOUR)), "closed");
});

test("contests: ten entries a day from one connection", async () => {
  const id = await contest("published", -HOUR, HOUR);
  await db.exec(`set request.headers = '{"x-forwarded-for":"203.0.113.9, 10.0.0.1"}'`);
  for (let i = 0; i < 10; i++) assert.equal(await enter(id), "entered");
  assert.equal(await enter(id), "busy");
  await db.exec("reset request.headers");
});

test("contests: staff draw once, after the close, from eligible entries", async () => {
  const id = await contest("published", -HOUR, HOUR);
  await enter(id); await enter(id);
  const draw = (staff) => as("authenticated", staff, "select draw_contest_winner($1) w", [id]);
  await assert.rejects(draw(false), /Staff only/);
  await assert.rejects(draw(true), /still open/);
  await db.query("update contests set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 minute' where id = $1", [id]);
  const [{ w: first }] = await draw(true);
  await assert.rejects(draw(true), /already drawn/);
  await as("authenticated", true, "update contest_entries set eligible = false where id = $1", [first]);
  const [{ w: second }] = await draw(true);
  assert.notEqual(second, first);
  await assert.rejects(as("anon", false, "select draw_contest_winner($1)", [id]), /permission denied/);
});

test("check-in: sample stops are off, later real ones stay on", async () => {
  const { rows } = await db.query("select id, is_active from check_in_locations order by id");
  assert.deepEqual(rows, [{ id: "real", is_active: true }, { id: "sample", is_active: false }]);
});

test("schedule: seven full days with no gaps or overlaps", async () => {
  const { rows } = await db.query("select day_of_week d, start_time s, end_time e from schedule_blocks where is_active order by 1, 2");
  for (let d = 0; d < 7; d++) {
    let edge = "00:00";
    for (const b of rows.filter((r) => r.d === d)) { assert.equal(b.s, edge, `day ${d}`); edge = b.e; }
    assert.equal(edge, "00:00", `day ${d}`);
  }
  assert.equal((await db.query("select time_slot from shows")).rows[0].time_slot, "2:00 PM - 6:00 PM");
});
