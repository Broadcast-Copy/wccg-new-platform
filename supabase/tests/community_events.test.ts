// node --experimental-strip-types --test supabase/tests/community_events.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLibrary } from "../functions/community-events-sync/parse.ts";
import { groupEvents, timeLabel, type CommunityEvent } from "../../apps/web/src/lib/community-events.ts";

const vevent = (o: Record<string, string>) => {
  const e = {
    UID: "1", SUMMARY: "Mario Kart", "URL;VALUE=URI": "https://cumberland.librarycalendar.com/event/mario-1",
    STATUS: "CONFIRMED", DTSTART: "20270128T200000Z", LOCATION: "300 Maiden Lane\\, Fayetteville\\, NC\\, 28301\\, US", ...o,
  };
  return ["BEGIN:VEVENT", ...Object.entries(e).map(([k, v]) => `${k}:${v}`), "END:VEVENT", ""].join("\r\n");
};

test("library: local time, branch name, folded lines and escapes", () => {
  assert.deepEqual(parseLibrary(vevent({ SUMMARY: "Mario\\, Luigi &\r\n  friends" })), [{
    external_id: "1", title: "Mario, Luigi & friends",
    url: "https://cumberland.librarycalendar.com/event/mario-1",
    venue: "Headquarters Library", starts_on: "2027-01-28", start_time: "15:00",
  }]);
});

test("library: summer time, all-day, and a late event that is the next day in UTC", () => {
  assert.equal(parseLibrary(vevent({ DTSTART: "20270702T200000Z" }))[0].start_time, "16:00");
  assert.equal(parseLibrary(vevent({ DTSTART: "20270102T050000Z" }))[0].start_time, null);
  assert.equal(parseLibrary(vevent({ DTSTART: "20270103T010000Z" }))[0].starts_on, "2027-01-02");
});

test("library: closings, room holds, cancelled events and foreign links are dropped", () => {
  assert.equal(parseLibrary(vevent({ SUMMARY: "Closed for New Year's Day" })).length, 0);
  assert.equal(parseLibrary(vevent({ "URL;VALUE=URI": "https://cumberland.librarycalendar.com/event/blocking-tax-do-not-publish-1" })).length, 0);
  assert.equal(parseLibrary(vevent({ STATUS: "CANCELLED" })).length, 0);
  assert.equal(parseLibrary(vevent({ "URL;VALUE=URI": "https://evil.example/event/1" })).length, 0);
});

const ev = (o: Partial<CommunityEvent>): CommunityEvent => ({
  id: "x", title: "T", starts_on: "2027-01-22", start_time: "19:00:00", ends_on: null,
  venue: "V", url: "https://x", organizer: "O", category: "arts", note: null, ...o,
});

test("page: past events drop off, a running exhibit moves to 'now', library stays separate", () => {
  const g = groupEvents([
    ev({ id: "past", starts_on: "2027-01-20" }),
    ev({ id: "running", starts_on: "2027-01-21", ends_on: "2027-02-14" }),
    ev({ id: "a" }), ev({ id: "lib", category: "library" }),
  ], "2027-01-22");
  assert.deepEqual(g.now.map((e) => e.id), ["running"]);
  assert.deepEqual(g.days.map((d) => [d.day, d.events.map((e) => e.id), d.library.map((e) => e.id)]), [["2027-01-22", ["a"], ["lib"]]]);
});

test("page: times read naturally", () => {
  assert.equal(timeLabel("19:30:00"), "7:30 PM");
  assert.equal(timeLabel("12:00:00"), "12 PM");
  assert.equal(timeLabel("00:15:00"), "12:15 AM");
});
