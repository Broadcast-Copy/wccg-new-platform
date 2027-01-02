/** Opening hours for directory pages. All times are station time, whatever the phone says. */

/** Sunday first: "11:00-02:00", or null for closed. The same time twice means open all day. */
export type Hours = (string | null)[];

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const range = (day: string | null | undefined) => (day && /^\d\d:\d\d-\d\d:\d\d$/.test(day) ? (day.split("-").map(minutes) as [number, number]) : null);

/** 1380 becomes "11 PM". */
function clock(min: number): string {
  if (min === 0) return "midnight";
  if (min === 720) return "noon";
  const m = min % 60;
  return `${Math.floor(min / 60) % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${min < 720 ? "AM" : "PM"}`;
}

export function dayText(day: string | null): string {
  const r = range(day);
  if (!r) return "Closed";
  return r[0] === r[1] ? "Open 24 hours" : `${clock(r[0])} to ${clock(r[1])}`;
}

/** Today's place in the week, Sunday being 0, and minutes since midnight. */
export function stationNow(now = new Date()): { day: number; min: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { day: DAYS.indexOf(parts.weekday), min: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** "Open to 2 AM", "Opens 11 AM" or "Closed now". Null when the hours aren't listed. */
export function openText(hours: Hours | null | undefined, now = new Date()): string | null {
  if (!hours) return null;
  const { day, min } = stationNow(now);
  const last = range(hours[(day + 6) % 7]);
  if (last && last[1] < last[0] && min < last[1]) return `Open to ${clock(last[1])}`;
  const today = range(hours[day]);
  if (!today) return "Closed now";
  const [open, close] = today;
  if (open === close) return "Open 24 hours";
  if (min < open) return `Opens ${clock(open)}`;
  return min < close || close < open ? `Open to ${clock(close)}` : "Closed now";
}
