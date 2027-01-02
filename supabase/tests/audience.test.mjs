// Proof for migration 124 (audience_daily) and the sums on the staff page.
// Runs the real migration in an in-memory Postgres; never touches the live
// database. Needs Node 22.18 or later (it imports a .ts file).
//   npm i --no-save @electric-sql/pglite   (anywhere)
//   PGLITE_DIR=<that folder> node supabase/tests/audience.test.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as A from "../../apps/web/src/lib/audience.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(process.env.PGLITE_DIR ?? here, "x.js"));
const { PGlite } = await import(pathToFileURL(req.resolve("@electric-sql/pglite")).href);
const db = new PGlite();
const S = "00000000-0000-0000-0000-00000000000c", N = "00000000-0000-0000-0000-00000000000d";
const KEY = "20000000-0000-0000-0000-000000000001";

await db.exec(`
create role anon; create role authenticated;
create schema auth; grant usage on schema auth, public to anon, authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table organizations(id text primary key); insert into organizations values ('org_carson');
create table stations(id text primary key, org_id text); insert into stations values ('station_wccg','org_carson');
create table airsuite_station_keys(station_id text primary key, key uuid); alter table airsuite_station_keys enable row level security;
insert into airsuite_station_keys values ('station_wccg','${KEY}');
create function can_access_org(p text) returns boolean language sql stable as $$ select p = 'org_carson' $$;
create function is_staff() returns boolean language sql stable as $$ select auth.uid() = '${S}' $$;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;`);
await db.exec(readFileSync(path.join(here, "../migrations/124_audience_daily.sql"), "utf8"));

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "ok  " : "FAIL"} ${label}${cond ? "" : "  " + detail}`); };
const eq = (label, a, b) => ok(label, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const as = async (uid, sql, params = []) => {
  await db.exec(`reset role; select set_config('test.uid','${uid ?? ""}',false); set role ${uid ? "authenticated" : "anon"};`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
};
const refused = async (label, uid, sql, params) => {
  try { const r = await as(uid, sql, params); ok(label, false, JSON.stringify(r)); } catch { ok(label, true); }
};
const push = "select station_push_audience('station_wccg',$1,$2::jsonb) n";
const read = "select audience_series('station_wccg','2026-01-01') s";
const row = (o) => ({ channel: "instagram", metric: "followers", day: "2026-12-01", value: 10, ...o });
const send = (...rows) => as(null, push, [KEY, JSON.stringify(rows)]);

eq("the station key can send rows", (await send(row({ day: "2026-12-02", value: 12 }), row(), row({ channel: "stream_hot", metric: "hours", day: "2026-11-01", grain: "month", value: 5.5 })))[0].n, 3);
await send(row({ value: 11 }));
const got = (await as(S, read))[0].s;
eq("staff read ordered points, and a resent day is replaced", got[0].points, [["2026-12-01", 11], ["2026-12-02", 12]]);
eq("a monthly row stays marked as monthly", got[1].grain, "month");
eq("an ordinary account reads nothing", (await as(N, read))[0].s, []);
eq("an ordinary account sees no rows in the table", (await as(N, "select * from audience_daily")).length, 0);
await refused("signed out cannot read", null, read);
await refused("signed out cannot read the table", null, "select * from audience_daily");
await refused("staff cannot write directly", S, "delete from audience_daily");
await refused("a wrong key is refused", null, push, ["nope", JSON.stringify([row()])]);
await refused("a future day is refused", null, push, [KEY, JSON.stringify([row({ day: "2999-01-01" })])]);
await refused("an unknown metric is refused", null, push, [KEY, JSON.stringify([row({ metric: "ip" })])]);
await refused("a negative value is refused", null, push, [KEY, JSON.stringify([row({ value: -1 })])]);
await refused("a monthly row must start on the 1st", null, push, [KEY, JSON.stringify([row({ grain: "month", day: "2026-12-02" })])]);

const p = [["2026-11-29", 100], ["2026-11-30", 105], ["2026-12-01", 103], ["2026-12-03", 110]];
eq("a net loss is negative", A.netChange(p, "2026-12-01", "2026-12-01"), -2);
eq("a period without data is a gap, not 0", A.netChange(p, "2026-12-02", "2026-12-02"), null);
eq("no earlier level means no change is claimed", A.netChange(p, "2026-11-29", "2026-11-30"), null);
eq("a sum over nothing is a gap", A.sum(p, "2026-10-01", "2026-10-31"), null);
const june = Array.from({ length: 13 }, (_, i) => [`2026-06-${18 + i}`, 1]);
eq("13 days of June is not enough to compare", A.mostOfMonth(june, "2026-06-01"), false);
eq("27 of 31 days is", A.mostOfMonth(Array.from({ length: 27 }, (_, i) => [A.addDays("2026-08-01", i), 1]), "2026-08-01"), true);
eq("24 months back from December 2026 starts January 2025", A.buckets("12m", "2026-12-30", 24)[0].start, "2025-01-01");
eq("a half-covered earlier period is not compared", A.previousSum(p, "2026-12-03", "2026-12-06"), null);
const m = A.buckets("12m", "2026-12-30");
eq("12 calendar months", [m.length, m[0].start, m[1].end, m[11].end], [12, "2026-01-01", "2026-02-28", "2026-12-30"]);
const w = A.buckets("90d", "2026-12-30");
eq("13 whole weeks that touch", [w.length, w[12].end, A.daysBetween(w[0].start, w[12].end), A.addDays(w[3].end, 1) === w[4].start], [13, "2026-12-30", 91, true]);
eq("30 days", [A.buckets("30d", "2026-12-30")[0].start, A.buckets("30d", "2026-12-30").length], ["2026-12-01", 30]);
for (const [lo, hi] of [[-40, 12], [0, 323451], [23376, 23643], [0, 0], [58, 80]]) {
  const t = A.ticks(lo, hi);
  ok(`the axis covers ${lo} to ${hi}`, t[0] <= lo && t[t.length - 1] >= hi && t.length <= 6, t.join());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
