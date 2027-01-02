// Proof for migration 131 (artist pages). Runs the real migration files (125, 131) in
// an in-memory Postgres with a small stand-in for the tables they build on.
// Never touches the live database.
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node supabase/tests/artist_airplay.test.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const db = new PGlite();

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b";
const S = "00000000-0000-0000-0000-00000000000c", U = "00000000-0000-0000-0000-00000000000d";
const KEY = "20000000-0000-0000-0000-000000000001";
const OLD = "30000000-0000-8000-8000-000000000001", OLD_U = "30000000-0000-8000-8000-000000000002";

await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema storage;
grant usage on schema auth, storage, public to anon, authenticated;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table stations(id text primary key, org_id text);
insert into stations values ('station_wccg','org_carson');
create table airsuite_station_keys(station_id text primary key, key uuid);
alter table airsuite_station_keys enable row level security;
create table user_roles(profile_id uuid, role_id text);
create function can_access_station(p text) returns boolean language sql stable as $$ select true $$;
create function is_staff() returns boolean language sql stable security definer set search_path to 'public' as
 $$ select exists (select 1 from public.user_roles where profile_id=auth.uid()) $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
grant all on all tables in schema storage to anon, authenticated;
insert into auth.users values ('${A}','a@example.test',now()),('${B}','b@example.test',now()),('${S}','s@example.test',now()),('${U}','u@example.test',null);
insert into user_roles values ('${S}','role_admin');
insert into airsuite_station_keys values ('station_wccg','${KEY}');
`);
const run = (f) => db.exec(readFileSync(path.join(here, "../migrations", f), "utf8"));
await run("125_music_submissions.sql");
await db.exec(`insert into music_submissions(id,source,artist_name,email,song_title,music_link) values
 ('${OLD}','contact','Artist A','A@Example.test','Old One','https://x.test/1'),
 ('${OLD_U}','contact','Artist U','u@example.test','Old Two','https://x.test/2')`);
await run("131_artist_airplay.sql");
await run("131_artist_airplay.sql"); // safe to run twice

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "ok  " : "FAIL"} ${label}${cond ? "" : "  " + JSON.stringify(detail)}`); };
const as = async (uid, sql, params = []) => {
  await db.exec(`reset role; select set_config('test.uid','${uid ?? ""}',false); set role ${uid ? "authenticated" : "anon"};`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
};
const refused = async (label, match, ...args) => {
  try { await as(...args); ok(label, false, "was allowed"); } catch (e) { ok(label, match.test(e.message), e.message); }
};
const day = async (n) => (await db.query(`select ((now() at time zone 'America/New_York')::date - $1::int)::text d`, [n])).rows[0].d;
const send = (uid, p) => as(uid, `select artist_send_song($1::jsonb) id`, [JSON.stringify({ artist_name: "Artist A", song_title: "New", music_link: "https://x.test/s", rights: true, ...p })]);
const songs = (uid) => as(uid, "select * from artist_songs()");
const push = (d, rows, key = KEY) => as(null, "select station_push_song_airings('station_wccg',$1,$2::date,$3::jsonb) n", [key, d, JSON.stringify(rows)]);

// Sending a song
const id = (await send(A, {}))[0].id;
ok("an artist's song is saved under their account", (await songs(A)).some((s) => s.id === id));
ok("another artist cannot see it", (await songs(B)).length === 0);
await refused("a visitor cannot send", /permission denied/, null, "select artist_send_song('{}')");
await refused("a song with no file or link is refused", /Add the song file/, A, `select artist_send_song('{"artist_name":"A","song_title":"x","rights":true}')`);
await refused("rights must be confirmed", /rights/, A, `select artist_send_song('{"artist_name":"A","song_title":"x","music_link":"https://x.test"}')`);
await refused("a script link is refused", /https/, A, `select artist_send_song('{"artist_name":"A","song_title":"x","music_link":"javascript:alert(1)","rights":true}')`);
ok("a song already on air needs no file", (await send(B, { music_link: "", already_airing: true })).length === 1);

// Files
await as(A, "insert into storage.objects(bucket_id,name) values ('artist-music',$1)", [`${A}/song.mp3`]);
await refused("no uploading into another artist's folder", /row-level security/, B, "insert into storage.objects(bucket_id,name) values ('artist-music',$1)", [`${A}/x.mp3`]);
ok("no reading another artist's files", (await as(B, "select * from storage.objects")).length === 0);
ok("staff can hear the file", (await as(S, "select * from storage.objects")).length === 1);
ok("an uploaded file is attached", (await send(A, { music_link: "", audio_path: `${A}/song.mp3` })).length === 1);
await refused("another artist's file cannot be attached", /did not upload/, B, `select artist_send_song('{"artist_name":"B","song_title":"x","rights":true,"audio_path":"${A}/song.mp3"}')`);

// Older submissions join the account with the same confirmed email
ok("an earlier song joins its sender's account", (await as(A, "select artist_claim_by_email() n"))[0].n === 1 && (await songs(A)).some((s) => s.id === OLD));
ok("an unconfirmed email claims nothing", (await as(U, "select artist_claim_by_email() n"))[0].n === 0);

// Plays
const d1 = await day(1), d2 = await day(2), d9 = await day(9), today = await day(0);
await refused("a wrong station key is refused", /unauthorized/, null, "select station_push_song_airings('station_wccg','nope',$1::date,'[]')", [d1]);
await refused("an unfinished day is refused", /finished day/, null, "select station_push_song_airings('station_wccg',$1,$2::date,'[]')", [KEY, today]);
const row = (aired_at, cart = 15000, title = "New") => ({ aired_at, cart, artist: "Artist A", title, seconds: 180 });
await push(d9, [row("09:00:00", 15000, "Another Song")]);
await push(d2, [row("16:12:05")]);
await push(d1, [row("01:00:00"), row("13:30:00"), row("14:00:00", 15001, "Other")]);
await push(d1, [row("01:00:00"), row("13:30:00"), row("14:00:00", 15001, "Other")]);
await refused("an empty day does not wipe what was sent", /1 to 2000/, null, "select station_push_song_airings('station_wccg',$1,$2::date,'[]')", [KEY, d1]);
ok("sending a day twice does not double it", (await db.query("select count(*)::int n from station_song_airings where aired_on=$1", [d1])).rows[0].n === 3);
ok("nothing shows until staff connect the song", (await songs(A)).find((s) => s.id === id).plays === 0);
ok("staff find the cart by title", (await as(S, "select * from staff_find_cart('new')"))[0]?.cart === 15000);
ok("an artist cannot search carts", (await as(A, "select * from staff_find_cart('new')")).length === 0);
await refused("an artist cannot connect a cart", /staff only/, A, "select staff_link_cart($1,15000,$2::date)", [id, d2]);
await refused("an artist cannot answer a song", /staff only/, A, "select staff_answer_song($1,'accepted')", [id]);
const link = (await as(S, "select staff_link_cart($1,15000,$2::date) id", [id, d2]))[0].id;
const mine = (await songs(A)).find((s) => s.id === id);
ok("plays are counted from the first day on", mine.plays === 3 && mine.plays_7 === 3 && mine.status === "accepted", mine);
ok("the last play is the latest time of the latest day", mine.last_at === "13:30:00", mine);
ok("days for the chart include repeats", mine.recent_days.length === 3, mine);
const plays = (uid) => as(uid, "select * from artist_song_plays($1,$2::date,$3::date)", [id, d9, d1]);
ok("the artist reads every play, newest first", (await plays(A)).map((p) => p.aired_at).join() === "13:30:00,01:00:00,16:12:05");
ok("another artist cannot read them", (await plays(B)).length === 0);
ok("staff can read them", (await plays(S)).length === 3);
ok("an artist cannot read the whole log", (await as(A, "select * from station_song_airings")).length === 0);
await refused("the inner play list is not callable", /permission denied/, A, "select * from artist_plays($1)", [id]);
await push(d2, [row("16:12:05"), { ...row("18:00:00"), seconds: 3 }]);
ok("a song cut off in its first seconds is not a play", (await plays(A)).length === 3);
await as(null, "select station_push_song_airings('station_wccg',$1,$2::date,$3::jsonb,true)", [KEY, d9, JSON.stringify([row("09:00:00")])]);
ok("a day with a broken record is marked", (await as(A, "select artist_gap_days($1::date,$2::date)::text d", [d9, d1])).map((x) => x.d).join() === d9);
await as(S, "select staff_answer_song($1,'accepted','Nights first.')", [id]);
ok("the artist reads the station's answer", (await songs(A)).find((s) => s.id === id).artist_note === "Nights first.");
await refused("the table itself stays closed to edits", /permission denied/, S, "update music_submissions set status='new'");
ok("an artist cannot read other people's contact details", (await as(B, "select * from music_submissions")).length === 0);
await as(S, "select staff_unlink_cart($1)", [link]);
ok("disconnecting removes the plays", (await songs(A)).find((s) => s.id === id).plays === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
