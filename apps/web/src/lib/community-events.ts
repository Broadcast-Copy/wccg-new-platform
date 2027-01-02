export type EventCategory = "music" | "comedy" | "sports" | "arts" | "community" | "library";

export interface CommunityEvent {
  id: string;
  title: string;
  starts_on: string;
  start_time: string | null;
  ends_on: string | null;
  venue: string;
  url: string;
  organizer: string;
  category: EventCategory;
  note: string | null;
}

export const EVENT_FILTERS: { key: string; label: string; categories: EventCategory[] }[] = [
  { key: "all", label: "All", categories: ["music", "comedy", "sports", "arts", "community", "library"] },
  { key: "nights", label: "Music and comedy", categories: ["music", "comedy"] },
  { key: "sports", label: "Sports", categories: ["sports"] },
  { key: "arts", label: "Arts", categories: ["arts"] },
  { key: "community", label: "Community", categories: ["community"] },
  { key: "library", label: "Library", categories: ["library"] },
];

export interface EventDay {
  day: string;
  events: CommunityEvent[];
  library: CommunityEvent[];
}

/** `events` must already be in date and time order. `today` is YYYY-MM-DD in Fayetteville. */
export function groupEvents(events: CommunityEvent[], today: string): { now: CommunityEvent[]; days: EventDay[] } {
  const now: CommunityEvent[] = [];
  const days = new Map<string, EventDay>();
  for (const e of events) {
    if ((e.ends_on ?? e.starts_on) < today) continue;
    if (e.starts_on < today) {
      now.push(e);
      continue;
    }
    const d = days.get(e.starts_on) ?? { day: e.starts_on, events: [], library: [] };
    (e.category === "library" ? d.library : d.events).push(e);
    days.set(e.starts_on, d);
  }
  return { now, days: [...days.values()] };
}

/** "19:30:00" → "7:30 PM" */
export function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

export function shortDate(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}
