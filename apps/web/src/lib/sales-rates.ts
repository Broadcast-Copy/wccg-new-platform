// Spot prices for the Rate Cards and Proposals pages, from the station rate
// card (2024-2025): one price per spot, whatever its length.

export type RateDayPart =
  | "Morning Drive"
  | "Midday"
  | "Afternoon Drive"
  | "Evening"
  | "Overnight"
  | "Weekend Morning"
  | "Weekend";

export const RATE_DAYPARTS: RateDayPart[] = [
  "Morning Drive", "Midday", "Afternoon Drive", "Evening", "Overnight", "Weekend Morning", "Weekend",
];

/** Weekend Morning is Saturday 6-10 AM and Sunday 6 AM-3 PM; Weekend is the rest, 6 AM to midnight. */
export const CARD_SPOT_RATES: Record<RateDayPart, number> = {
  "Morning Drive": 60, Midday: 50, "Afternoon Drive": 40, Evening: 30, Overnight: 15, "Weekend Morning": 30, Weekend: 25,
};

/** The placeholder spot prices these pages started with before the rate card. */
const PLACEHOLDERS: Record<string, Partial<Record<string, number>>> = {
  ":30 Spot": { "Morning Drive": 75, Midday: 45, "Afternoon Drive": 65, Evening: 35, Overnight: 15, Weekend: 50 },
  ":60 Spot": { "Morning Drive": 125, Midday: 75, "Afternoon Drive": 110, Evening: 55, Overnight: 25, Weekend: 85 },
};

interface SavedRate {
  spotType: string;
  dayPart: string;
  baseRate: number;
}

/**
 * Bring rates saved in a browser before the rate card up to date, once: spot
 * prices nobody changed move to the card, and every price staff did change
 * stays. A list that already has Weekend Morning is returned as it is.
 */
export function upgradeSavedRates<T extends SavedRate>(saved: T[], card: T[]): T[] {
  if (saved.length === 0 || saved.some((r) => r.dayPart === "Weekend Morning")) return saved;
  const find = (list: T[], spotType: string, dayPart: string) =>
    list.find((r) => r.spotType === spotType && r.dayPart === dayPart);
  const untouched = (r: T) => PLACEHOLDERS[r.spotType]?.[r.dayPart] === r.baseRate;
  const kept = saved.map((r) =>
    untouched(r) ? { ...r, baseRate: find(card, r.spotType, r.dayPart)?.baseRate ?? r.baseRate } : r
  );
  const mornings = card
    .filter((r) => r.dayPart === "Weekend Morning")
    .map((r) => {
      // The old Weekend price covered these hours, so a changed one carries over.
      const weekend = find(saved, r.spotType, "Weekend");
      return weekend && !untouched(weekend) ? { ...r, baseRate: weekend.baseRate } : r;
    });
  return [...kept, ...mornings];
}
