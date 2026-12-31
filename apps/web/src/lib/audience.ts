/**
 * Sums behind /my/admin/audience. Pure functions: the page fetches the series
 * (audience_series, migration 124) and everything shown is worked out here.
 *
 * A gap stays a gap: a period with no data is null, never 0.
 */

export type Metric = "followers" | "views" | "posts" | "sessions" | "listeners" | "hours" | "peak";
export interface Series {
  channel: string;
  metric: Metric;
  grain: "day" | "month";
  received_at: string;
  points: [day: string, value: number][];
}
export type Range = "30d" | "90d" | "12m";
export interface Bucket {
  start: string;
  end: string;
  label: string;
}

const DAY = 86_400_000;
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(ms(day) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY) + 1;
const fmt = (day: string, o: Intl.DateTimeFormatOptions) =>
  new Date(ms(day)).toLocaleDateString("en-US", { timeZone: "UTC", ...o });
export const shortDay = (day: string) => fmt(day, { month: "short", day: "numeric" });
export const longDay = (day: string) => fmt(day, { month: "short", day: "numeric", year: "numeric" });

/** Days for 30 days, 7-day blocks for about 90 days, calendar months for a year. */
export function buckets(range: Range, end: string): Bucket[] {
  if (range === "30d") {
    return Array.from({ length: 30 }, (_, i) => {
      const d = addDays(end, i - 29);
      return { start: d, end: d, label: shortDay(d) };
    });
  }
  if (range === "90d") {
    return Array.from({ length: 13 }, (_, i) => {
      const start = addDays(end, (i - 12) * 7 - 6);
      const stop = addDays(start, 6);
      return { start, end: stop, label: `${shortDay(start)} to ${shortDay(stop)}` };
    });
  }
  const [y, m] = end.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const start = new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 10);
    const last = new Date(Date.UTC(y, m - 11 + i, 0)).toISOString().slice(0, 10);
    return { start, end: last > end ? end : last, label: fmt(start, { month: "short", year: "numeric" }) };
  });
}

type Points = Series["points"];
/** Latest value on or before a day (followers are a level, not a flow). */
export function levelAt(points: Points, day: string): number | null {
  let v: number | null = null;
  for (const [d, x] of points) {
    if (d > day) break;
    v = x;
  }
  return v;
}

/** Followers gained (+) or lost (-) between the day before `start` and `end`. */
export function netChange(points: Points, start: string, end: string): number | null {
  if (!points.some(([d]) => d >= start && d <= end)) return null;
  const before = levelAt(points, addDays(start, -1));
  const after = levelAt(points, end);
  return before === null || after === null ? null : after - before;
}

export function sum(points: Points, start: string, end: string): number | null {
  const inside = points.filter(([d]) => d >= start && d <= end);
  return inside.length ? inside.reduce((s, [, v]) => s + v, 0) : null;
}

/** Same-length period just before, only when nearly all its days have data. */
export function previousSum(points: Points, start: string, end: string): number | null {
  const n = daysBetween(start, end);
  const from = addDays(start, -n);
  const covered = points.filter(([d]) => d >= from && d < start).length;
  return covered >= n * 0.9 ? sum(points, from, addDays(start, -1)) : null;
}

/** Listening hours spread over the days that have data: people on at a time. */
export function averageListeners(hours: Points, start: string, end: string): number | null {
  const inside = hours.filter(([d]) => d >= start && d <= end);
  return inside.length ? inside.reduce((s, [, v]) => s + v, 0) / (inside.length * 24) : null;
}

export function percentChange(now: number | null, before: number | null): number | null {
  return now === null || !before ? null : ((now - before) / before) * 100;
}

export const signed = (n: number) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}`;

/** Round axis values that cover [lo, hi]. */
export function ticks(lo: number, hi: number, count = 3): number[] {
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * pow).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let i = Math.floor(lo / step); i * step < hi + step * 0.999; i++) out.push(Number((i * step).toPrecision(12)));
  return out;
}
