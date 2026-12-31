export type NewsSource = "county" | "schools" | "pwc";

export interface NewsRow {
  id: string;
  source: NewsSource;
  title: string;
  url: string;
  published_on: string;
}

export interface SourceStatus {
  source: NewsSource;
  last_ok_at: string | null;
}

export const NEWS_SOURCES = {
  county: {
    tab: "County",
    name: "Cumberland County",
    pageTitle: "Cumberland County news",
    intro: "Shelters, closings, meetings, taxes and services from county government.",
    officialUrl:
      "https://www.cumberlandcountync.gov/departments/public-information-group/public-information/news-releases",
    tagClass: "text-teal-700 dark:text-teal-300",
    dotClass: "bg-teal-600 dark:bg-teal-300",
  },
  schools: {
    tab: "Schools",
    name: "Cumberland County Schools",
    pageTitle: "Cumberland County Schools news",
    intro: "Weekly family updates, board meetings and school news from the district.",
    officialUrl: "https://www.ccs.k12.nc.us/news/",
    tagClass: "text-amber-700 dark:text-amber-300",
    dotClass: "bg-amber-500 dark:bg-amber-300",
  },
  pwc: {
    tab: "PWC",
    name: "Fayetteville PWC",
    pageTitle: "Fayetteville PWC news",
    intro: "Power, water and billing news from the Public Works Commission.",
    officialUrl: "https://www.faypwc.com/category/news/",
    tagClass: "text-blue-700 dark:text-blue-300",
    dotClass: "bg-blue-600 dark:bg-blue-300",
  },
} as const satisfies Record<NewsSource, unknown>;

export const NEWS_SOURCE_KEYS = Object.keys(NEWS_SOURCES) as NewsSource[];

const TZ = "America/New_York";
const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });

/** "Today", "Yesterday" or "Wednesday, December 23" for a YYYY-MM-DD date. */
export function dayLabel(day: string, now: Date): string {
  if (day === isoDay.format(now)) return "Today";
  if (day === isoDay.format(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "long", month: "long", day: "numeric",
  });
}

export function groupByDay(rows: NewsRow[]): [string, NewsRow[]][] {
  const days = new Map<string, NewsRow[]>();
  for (const r of rows) days.set(r.published_on, [...(days.get(r.published_on) ?? []), r]);
  return [...days];
}

/** "3:10 PM" today, "Wed, Dec 30, 3:10 PM" otherwise, always Fayetteville time. */
export function clockLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  const sameDay = isoDay.format(d) === isoDay.format(now);
  return d.toLocaleString("en-US", {
    timeZone: TZ, hour: "numeric", minute: "2-digit",
    ...(sameDay ? {} : { weekday: "short", month: "short", day: "numeric" }),
  });
}

// ─── National Weather Service alerts ────────────────────────────────────────
// Read live from the NWS by each visitor's browser and never stored, so an old
// alert cannot linger here. NCC051 = the county, NCZ088 = its forecast zone.

export const NWS_ALERTS_URL =
  "https://api.weather.gov/alerts/active?status=actual&zone=NCC051,NCZ088";

export interface WeatherAlert {
  id: string;
  event: string;
  severity: string;
  sent: string;
  until: string;
  description: string;
  instruction: string;
}

export function parseAlerts(json: unknown): WeatherAlert[] {
  const features = (json as { features?: { properties?: Record<string, unknown> }[] })?.features;
  if (!Array.isArray(features)) throw new Error("unexpected NWS response");
  return features.flatMap(({ properties: p }) => {
    const text = (k: string) => (typeof p?.[k] === "string" ? (p[k] as string) : "");
    const until = text("ends") || text("expires");
    if (!text("event") || !until || text("messageType") === "Cancel") return [];
    return [{
      id: text("id"), event: text("event"), severity: text("severity"),
      sent: text("sent"), until, description: text("description"), instruction: text("instruction"),
    }];
  });
}

export function inEffect(alerts: WeatherAlert[], now: Date): WeatherAlert[] {
  return alerts.filter((a) => new Date(a.until) > now);
}
