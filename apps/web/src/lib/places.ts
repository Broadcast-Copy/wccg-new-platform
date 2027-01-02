/** Shared shapes and helpers for directory pages, claims and points rewards. */

export interface PlaceOffer {
  id: string;
  place_id: string;
  title: string;
  /** Path in the place-photos bucket; see photoUrl. */
  photo: string;
  terms: string | null;
  value_cents: number;
  points_cost: number;
  monthly_limit: number;
  days_between: number;
  status: "pending" | "active" | "paused" | "rejected" | "ended";
  reason: string | null;
  approved_at: string | null;
}

export const OFFER_COLUMNS =
  "id, place_id, title, photo, terms, value_cents, points_cost, monthly_limit, days_between, status, reason, approved_at";

export interface PlaceStats {
  place_id: string;
  name: string;
  slug: string;
  category: string;
  claimed_at: string | null;
  live_rewards: number;
  used_month: number;
  value_month_cents: number;
  used_total: number;
  customers: number;
  returning_customers: number;
  not_used: number;
}

export interface RewardSettings {
  enabled: boolean;
  points_per_dollar: number;
  code_minutes: number;
  categories: string[] | null;
}

/** Each category, and the short word for it in the directory's filters. */
export const CATEGORY_WORDS: Record<string, string> = {
  Restaurants: "Food",
  "Beauty & Barber": "Hair",
  "Auto Services": "Cars",
  Entertainment: "Going out",
  "Health & Wellness": "Health",
  "Home Services": "Home",
  Churches: "Churches",
  Education: "Schools",
  "Legal Services": "Legal",
  "Real Estate": "Real estate",
  "Government & Services": "Public services",
};
export const PLACE_CATEGORIES = Object.keys(CATEGORY_WORDS);

export const points = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "point" : "points"}`;

export const dollars = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 ? 2 : 0,
  });

/** A link we can safely show: http(s) only, and never a sample address. */
export function realLink(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (/(^|\.)example\.(com|org|net)$/i.test(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** The starter pages carry stock photos of other places; don't pass them off as this one. */
export function realPhoto(raw: string | null | undefined): string | null {
  const href = realLink(raw);
  return href && new URL(href).hostname !== "images.unsplash.com" ? href : null;
}

/** Characters that would break out of a PostgREST or() filter. */
export const searchTerm = (raw: string) => raw.replace(/[,()%*\\"]/g, " ").trim();
