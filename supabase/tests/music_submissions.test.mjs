// Proof for migration 125. Runs the real file in an in-memory Postgres.
// Never touches the live database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node --test supabase/tests/music_submissions.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const sql = readFileSync(path.join(here, "../migrations/125_music_submissions.sql"), "utf8");

const db = new PGlite();
// Supabase grants everything on new tables to anon and authenticated by default.
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create table stations(id text primary key); insert into stations values ('station_wccg');
create function is_staff() returns boolean language sql stable as $$ select current_setting('test.staff', true) = 'yes' $$;
create function can_access_station(p text) returns boolean language sql stable as $$ select true $$;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`);
await db.exec(sql);
await db.exec(sql);

const ID = "10000000-0000-4000-8000-000000000001";
const insert = `insert into music_submissions(id, source, artist_name, email, song_title, music_link)
  values ('${ID}', 'upload-music', 'Lil Test', 'lil@example.com', 'Track One', 'https://example.com/a.mp3')`;
async function as(role, staff, query) {
  await db.exec(`set test.staff = '${staff ? "yes" : "no"}'; set role ${role}`);
  try { return await db.query(query); } finally { await db.exec("reset role"); }
}

test("the function can add a song, and adding it twice keeps one row", async () => {
  await as("service_role", false, insert);
  await as("service_role", false, `${insert} on conflict (id) do nothing`);
  assert.equal((await db.query("select * from music_submissions")).rows.length, 1);
});

test("visitors can neither read nor write", async () => {
  await assert.rejects(as("anon", false, "select * from music_submissions"), /permission denied/);
  await assert.rejects(as("anon", false, insert), /permission denied/);
  await assert.rejects(as("authenticated", false, insert), /permission denied/);
});

test("signed-in listeners see nothing, staff see the list", async () => {
  assert.equal((await as("authenticated", false, "select * from music_submissions")).rows.length, 0);
  assert.equal((await as("authenticated", true, "select * from music_submissions")).rows.length, 1);
});

test("staff can change only the status", async () => {
  await as("authenticated", true, "update music_submissions set status = 'reviewed'");
  assert.equal((await db.query("select status from music_submissions")).rows[0].status, "reviewed");
  await assert.rejects(as("authenticated", true, "update music_submissions set email = 'x@example.com'"), /permission denied/);
  await as("authenticated", false, "update music_submissions set status = 'declined'");
  assert.equal((await db.query("select status from music_submissions")).rows[0].status, "reviewed");
});
