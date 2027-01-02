/**
 * Sums behind /my/admin/audience. Pure functions: the page fetches the series
 * (audience_series, migration 124) and everything shown is worked out here.
 *
 * A gap stays a gap: a period with no data is null, never 0.
 */

export type Metric = "followers" | "views" | "posts" | "sessions" | "listeners" | "hours" | "peak" | "average";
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

/** Days for 30 days, 7-day blocks for about 90 days, calendar months for a year (or `months` of them). */
export function buckets(range: Range, end: string, months = 12): Bucket[] {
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
  return Array.from({ length: months }, (_, i) => {
    const start = new Date(Date.UTC(y, m - months + i, 1)).toISOString().slice(0, 10);
    const last = new Date(Date.UTC(y, m - months + 1 + i, 0)).toISOString().slice(0, 10);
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

/** Whether at least 80% of a calendar month has data, so totals can be compared. */
export function mostOfMonth(points: Points, first: string): boolean {
  const [y, m] = first.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return points.filter(([d]) => d.slice(0, 7) === first.slice(0, 7)).length >= days * 0.8;
}

/** Same-length period just before, only when nearly all its days have data. */
export function previousSum(points: Points, start: string, end: string): number | null {
  const n = daysBetween(start, end);
  const from = addDays(start, -n);
  const covered = points.filter(([d]) => d >= from && d < start).length;
  return covered >= n * 0.9 ? sum(points, from, addDays(start, -1)) : null;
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
