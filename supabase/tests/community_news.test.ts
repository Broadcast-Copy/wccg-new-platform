// node --experimental-strip-types --test supabase/tests/community_news.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { findWithdrawn, parseCounty, parseLongDate, parsePwc, parseSchools, SOURCES } from "../functions/community-news-sync/parse.ts";
import { dayLabel, inEffect, parseAlerts } from "../../apps/web/src/lib/community-news.ts";

test("county: skips the commented copy and the picture link, keeps the real headline", () => {
  const path = "/departments/x/news-releases/news-release-full-story/2026/12/29/county-opens-shelters-dec.-29---31";
  const items = parseCounty(`<!-- <a href='${path}'>Commented copy</a> -->
    <a href='${path}'><img src='a.jpg'/></a><b><a href='${path}'>County Opens Shelters &amp; More</a></b>
    <a href='/departments/other'>Menu</a>`);
  assert.deepEqual(items, [{
    external_id: "2026-12-29/county-opens-shelters-dec.-29---31",
    title: "County Opens Shelters & More",
    url: `https://www.cumberlandcountync.gov${path}`,
    published_on: "2026-12-29",
    published_at: null,
  }]);
});

test("county: a link to another site cannot leave the county's domain", () => {
  const [i] = parseCounty("<a href='https://evil.example/news-release-full-story/2026/12/29/x'>T</a>");
  assert.equal(new URL(i.url).host, "www.cumberlandcountync.gov");
});

test("county: an empty month is normal, a changed page is not", () => {
  assert.equal(SOURCES.county.emptyIsNormal?.("<x id='lstMonth'><x id='lstYear'>"), true);
  assert.equal(SOURCES.county.emptyIsNormal?.("<html>maintenance</html>"), false);
});

test("schools: reads headline, date and article link", () => {
  const items = parseSchools(`<div class="title" data-v-1><h2 data-v-1><a href="/article/3674899" class="" data-v-1>CCS Names Teacher</a></h2></div><div class="article-date" data-v-1>December 18, 2026</div>`);
  assert.deepEqual(items.map((i) => [i.external_id, i.title, i.published_on, i.url]),
    [["3674899", "CCS Names Teacher", "2026-12-18", "https://www.ccs.k12.nc.us/article/3674899"]]);
});

test("pwc: dates a late-evening post by Fayetteville time", () => {
  const [i] = parsePwc(`<item><title><![CDATA[Bill&#8217;s Tips]]></title><link>https://www.faypwc.com/a/</link>
    <pubDate>Wed, 23 Dec 2026 03:30:00 +0000</pubDate><guid isPermaLink="false">https://www.faypwc.com/?p=1</guid></item>
    <item><title>Bad date</title><link>https://www.faypwc.com/b/</link><pubDate>nope</pubDate></item>`);
  assert.equal(i.title, "Bill’s Tips");
  assert.equal(i.published_on, "2026-12-22");
});

test("parseLongDate handles short and long months, rejects junk", () => {
  assert.equal(parseLongDate("Dec. 5, 2026"), "2026-12-05");
  assert.equal(parseLongDate("Posted soon"), null);
});

test("withdrawn: only newer posts that vanished, never a whole page at once", () => {
  const row = (id: string, day: number) => ({ external_id: id, published_on: `2026-12-${day}` });
  const listed = [row("a", 30), row("b", 29), row("c", 28), row("d", 27), row("e", 26)];
  assert.deepEqual(findWithdrawn(listed, [...listed, row("pulled", 28), row("scrolled", 20)]), ["pulled"]);
  assert.deepEqual(findWithdrawn(listed, [27, 28, 29, 30].map((d) => row(`x${d}`, d))), []);
  assert.deepEqual(findWithdrawn(listed.slice(0, 2), [row("pulled", 30)]), []);
});

test("weather: drops cancelled and expired alerts, throws on a bad reply", () => {
  const f = (id: string, extra: object) => ({ properties: { id, event: "Tornado Warning", sent: "2026-12-31T12:00:00Z", expires: "2026-12-31T13:00:00Z", ...extra } });
  const alerts = parseAlerts({ features: [f("now", {}), f("cancelled", { messageType: "Cancel" }), f("long", { ends: "2026-12-31T20:00:00Z" })] });
  assert.deepEqual(alerts.map((a) => a.id), ["now", "long"]);
  assert.deepEqual(inEffect(alerts, new Date("2026-12-31T13:30:00Z")).map((a) => a.id), ["long"]);
  assert.throws(() => parseAlerts({ status: 500 }));
});

test("day labels use Fayetteville's date, not UTC's", () => {
  const now = new Date("2027-01-01T03:00:00Z"); // 10 PM Dec 31 in Fayetteville
  assert.equal(dayLabel("2026-12-31", now), "Today");
  assert.equal(dayLabel("2026-12-30", now), "Yesterday");
  assert.equal(dayLabel("2026-12-23", now), "Wednesday, December 23");
});
