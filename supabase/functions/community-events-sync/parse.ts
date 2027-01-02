// Pure parsing for community-events-sync, kept free of Deno APIs so
// supabase/tests/community_events.test.ts can run it under Node.
// Title, time, place and link only: no descriptions, pictures or staff contacts.

export interface EventItem {
  external_id: string;
  title: string;
  url: string;
  venue: string;
  /** Fayetteville calendar date and wall-clock time; null time = all day */
  starts_on: string;
  start_time: string | null;
}

export const FEED_URL = "https://cumberland.librarycalendar.com/events/feed/ical";
const LINK_PREFIX = "https://cumberland.librarycalendar.com/event/";

const PLACES: [street: string, name: string][] = [
  ["300 Maiden", "Headquarters Library"],
  ["3711 Village", "Bordeaux Community Library"],
  ["6882 Cliffdale", "Cliffdale Regional Library"],
  ["4809 Clinton", "East Regional Library"],
  ["3411 Golfview", "Hope Mills Community Library"],
  ["855 McArthur", "North Regional Library"],
  ["101 Laketree", "Spring Lake Community Library"],
  ["7469 Century", "West Regional Library"],
  ["536 N. Eastern", "Cape Fear Botanical Garden"],
];

function venueFor(location: string): string {
  const known = PLACES.find(([street]) => location.startsWith(street));
  if (known) return known[1];
  // "2214 Tar Kiln Drive, Fayetteville, NC, 28304, US"; just "US" when unset
  const parts = location.split(",").map((p) => p.trim());
  return parts.length > 2 ? `${parts[0]}, ${parts[1]}` : "Place on the library's page";
}

const local = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York", hourCycle: "h23",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

function localParts(stamp: string): { day: string; time: string } | null {
  const m = stamp.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/);
  if (!m) return null;
  const at = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  const p = Object.fromEntries(local.formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const unescape = (s: string) =>
  s.replace(/\\n/gi, " ").replace(/\\([\\,;])/g, "$1").replace(/\s+/g, " ").trim();

/** Room holds and closings sit in the same feed as the programs. */
const notAnEvent = (title: string, url: string) =>
  /^closed\b/i.test(title) || /do-not-publish|\/blocking-/.test(url) || /LibraryCalendar/i.test(title);

export function parseLibrary(ics: string): EventItem[] {
  const lines = ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const items = new Map<string, EventItem>();
  let e: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") e = {};
    else if (line === "END:VEVENT" && e) {
      const title = unescape(e.SUMMARY ?? "");
      const url = e.URL ?? "";
      const start = localParts(e.DTSTART ?? "");
      if (
        e.UID && title && start && url.startsWith(LINK_PREFIX) &&
        e.STATUS !== "CANCELLED" && !notAnEvent(title, url)
      ) {
        items.set(e.UID, {
          external_id: e.UID, title, url,
          venue: venueFor(unescape(e.LOCATION ?? "")),
          starts_on: start.day,
          start_time: start.time === "00:00" ? null : start.time,
        });
      }
      e = null;
    } else if (e) {
      const m = line.match(/^(UID|SUMMARY|URL|DTSTART|STATUS|LOCATION)(?:;[^:]*)?:(.*)$/);
      if (m) e[m[1]] = m[2];
    }
  }
  return [...items.values()];
}
