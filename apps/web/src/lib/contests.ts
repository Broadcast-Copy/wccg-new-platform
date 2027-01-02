import { createClient } from "@/lib/supabase/client";

export interface PublicContest {
  id: string;
  title: string;
  prize: string;
  prize_value: number;
  how_to_enter: string;
  how_won: string;
  sponsor: string | null;
  needs_word: boolean;
  min_age: number;
  starts_at: string;
  ends_at: string;
  winner_public: string | null;
}

export type EnterResult =
  | "entered" | "already" | "closed" | "age" | "details" | "word" | "busy" | "error";

export async function fetchPublicContests(): Promise<PublicContest[]> {
  const { data, error } = await createClient().rpc("public_contests");
  if (error) throw error;
  return (data ?? []) as PublicContest[];
}

export async function enterContest(entry: {
  contestId: string;
  name: string;
  email: string;
  phone: string;
  zip: string;
  ofAge: boolean;
  word: string;
}): Promise<EnterResult> {
  const { data, error } = await createClient().rpc("enter_contest", {
    p_contest: entry.contestId,
    p_name: entry.name,
    p_email: entry.email,
    p_phone: entry.phone,
    p_zip: entry.zip,
    p_of_age: entry.ofAge,
    p_word: entry.word || null,
  });
  return error ? "error" : (data as EnterResult);
}

export const ENTER_MESSAGES: Record<EnterResult, string> = {
  entered: "You're in. If you win, the station will call or email you.",
  already: "You're already in this one. One entry per person.",
  closed: "This contest isn't open right now.",
  age: "Confirm your age and that you live in North Carolina to enter.",
  details: "Check your email, 10-digit phone number and 5-digit ZIP code.",
  word: "That's not the word. Listen for it on 104.5 and try again.",
  busy: "Too many entries from this connection today. Try again tomorrow.",
  error: "Your entry didn't go through. Check your connection and try again.",
};

export type ContestPhase = "open" | "upcoming" | "ended";

export function contestPhase(c: { starts_at: string; ends_at: string }, now: number): ContestPhase {
  if (now < Date.parse(c.starts_at)) return "upcoming";
  return now < Date.parse(c.ends_at) ? "open" : "ended";
}

export function contestDate(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
