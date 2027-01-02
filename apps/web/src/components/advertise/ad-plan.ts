import { getDaypartsForDay, ROS_RATE, type DayCategory } from "@/data/rate-card";

// The Advertise page's plan builder. Hours and prices come from the station
// rate card (data/rate-card.ts); only the wording below lives here.

export interface AdSlot {
  id: string;
  /** Used in the plan and in the request sent to the station. */
  name: string;
  onAir: string;
  startHour: number;
  endHour: number;
  rate: number;
}

export const DAYS: { id: DayCategory; label: string }[] = [
  { id: "weekday", label: "Monday to Friday" },
  { id: "saturday", label: "Saturday" },
  { id: "sunday", label: "Sunday" },
];

const DAY_PREFIX: Record<DayCategory, string> = {
  weekday: "Weekday",
  saturday: "Saturday",
  sunday: "Sunday",
};

/** What is on during each block of the rate card. */
const ON_AIR: Record<string, { part: string; onAir: string }> = {
  wd_overnight: { part: "overnight", onAir: "Bootleg Kev" },
  wd_morning_drive: { part: "mornings", onAir: "Yung Joc and the Streetz Morning Takeover" },
  wd_midday: { part: "middays", onAir: "Way Up with Angela Yee" },
  wd_afternoon: { part: "afternoons", onAir: "Local music and the 5 PM mix" },
  wd_evening: { part: "nights", onAir: "Posted on the Corner" },
  sat_overnight: { part: "overnight", onAir: "Hip Hop and R&B" },
  sat_morning: { part: "morning", onAir: "Streetz Morning Takeover, weekend show" },
  sat_midday: { part: "midday", onAir: "Hip Hop and R&B" },
  sat_afternoon: { part: "afternoon", onAir: "Hip Hop and R&B" },
  sat_evening: { part: "night", onAir: "Hip Hop and R&B" },
  sun_overnight: { part: "overnight", onAir: "Hip Hop and R&B" },
  sun_gospel: { part: "morning", onAir: "Sunday Gospel Caravan" },
  sun_afternoon: { part: "afternoon", onAir: "Hip Hop and R&B" },
  sun_evening: { part: "night", onAir: "Hip Hop and R&B" },
};

export const ANY_TIME: AdSlot = {
  id: "any_time",
  name: "Any time, any day",
  onAir: "We place them where there is room",
  startHour: ROS_RATE.startHour,
  endHour: ROS_RATE.endHour,
  rate: ROS_RATE.ratePerSpot,
};

export function slotsFor(day: DayCategory): AdSlot[] {
  return getDaypartsForDay(day)
    .map((d) => ({
      id: d.id,
      name: `${DAY_PREFIX[day]} ${ON_AIR[d.id]?.part ?? d.label}`,
      onAir: ON_AIR[d.id]?.onAir ?? "Hip Hop and R&B",
      startHour: d.startHour,
      endHour: d.endHour,
      rate: d.ratePerSpot,
    }))
    .sort((a, b) => a.startHour - b.startHour);
}

const ALL_SLOTS = new Map(
  [ANY_TIME, ...DAYS.flatMap((d) => slotsFor(d.id))].map((s) => [s.id, s] as const)
);

/** The tallest block on the rate card, which sets the scale of the day. */
export const TOP_RATE = Math.max(...[...ALL_SLOTS.values()].map((s) => s.rate));

/** Commercials a week, by slot id. */
export type AdPlan = Record<string, number>;

export const planLines = (plan: AdPlan) =>
  Object.entries(plan).flatMap(([id, count]) => {
    const slot = ALL_SLOTS.get(id);
    return slot && count > 0 ? [{ slot, count, cost: slot.rate * count }] : [];
  });

export const planTotal = (plan: AdPlan, weeks: number) =>
  planLines(plan).reduce((sum, line) => sum + line.cost, 0) * weeks;

export const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;

export function hour(h: number) {
  if (h % 24 === 0) return "Midnight";
  if (h === 12) return "Noon";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

export const hours = (s: AdSlot) => `${hour(s.startHour)} to ${hour(s.endHour).toLowerCase().replace(/[ap]m$/, (m) => m.toUpperCase())}`;

/** The plan as plain text, for the request the station receives. */
export function planText(plan: AdPlan, weeks: number) {
  const lines = planLines(plan);
  if (lines.length === 0) return "";
  return [
    `Plan from the Advertise page, ${weeks} ${weeks === 1 ? "week" : "weeks"}:`,
    ...lines.map(
      ({ slot, count, cost }) =>
        `- ${slot.name} (${hours(slot)}): ${count} a week at ${dollars(slot.rate)}, ${dollars(cost)} a week`
    ),
    `Total: ${dollars(planTotal(plan, weeks))}`,
  ].join("\n");
}
