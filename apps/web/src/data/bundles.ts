export interface AdBundle {
  id: string;
  name: string;
  spotCount: number;
  price: number;
  savings?: string;
  description: string;
  features: string[];
  isPopular?: boolean;
  ctaText: string;
}

/** Station rate card, run of schedule (6 AM to midnight, any day): $25 a spot. */
const ANYTIME_SPOT = 25;

export const AD_BUNDLES: AdBundle[] = [
  {
    id: "starter",
    name: "Starter",
    spotCount: 10,
    price: 10 * ANYTIME_SPOT,
    description: "Perfect for local businesses",
    features: [
      "10 radio ad spots",
      "Any time from 6 AM to midnight",
      "Basic analytics dashboard",
      "Email support",
    ],
    ctaText: "Contact Sales",
  },
  {
    id: "growth",
    name: "Growth",
    spotCount: 25,
    price: 25 * ANYTIME_SPOT,
    description: "Most Popular",
    features: [
      "25 radio ad spots",
      "Any time from 6 AM to midnight",
      "Free sponsored reward placement",
      "Advanced analytics dashboard",
      "Dedicated account manager",
    ],
    isPopular: true,
    ctaText: "Contact Sales",
  },
  {
    id: "premium",
    name: "Premium",
    spotCount: 50,
    price: 50 * ANYTIME_SPOT,
    description: "For longer campaigns",
    features: [
      "50 radio ad spots",
      "Any time from 6 AM to midnight",
      "Sponsored reward placement",
      "Sponsored multiplier hour",
      "Full analytics suite",
      "Dedicated account manager",
      "Custom campaign strategy",
    ],
    ctaText: "Contact Sales",
  },
];
