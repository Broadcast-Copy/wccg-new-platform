"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import type { Hours } from "@/lib/hours";
import { createClient } from "@/lib/supabase/client";
import { OFFER_COLUMNS, type PlaceOffer } from "@/lib/places";

interface RewardPlace {
  name: string;
  slug: string;
  hours: Hours | null;
}
export type Reward = PlaceOffer & { place: RewardPlace };
/** A code this listener has open or has used. */
export interface Code {
  id: string;
  offer_id: string;
  code: string;
  title: string;
  photo: string;
  points_cost: number;
  expires_at: string;
  used_at: string | null;
  status: "issued" | "used";
  place: RewardPlace | null;
}

const PLACE = "place:directory_listings(name, slug, hours)";

/** Live rewards, and where the signed-in listener stands with each one. */
export function useRewards(placeId?: string) {
  const [state, setState] = useState({
    loaded: false,
    user: null as User | null,
    balance: null as number | null,
    minutes: 15,
    rewards: [] as Reward[],
    open: null as Code | null,
    used: [] as Code[],
  });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void (async () => {
      let offers = supabase.from("place_offers").select(`${OFFER_COLUMNS}, ${PLACE}`).eq("status", "active");
      if (placeId) offers = offers.eq("place_id", placeId);
      const [o, s, u] = await Promise.all([
        offers.order("points_cost"),
        supabase.from("place_reward_settings").select("enabled, code_minutes").maybeSingle(),
        supabase.auth.getUser(),
      ]);
      const user = u.data.user ?? null;
      const [b, c] = user
        ? await Promise.all([
            supabase.from("user_points").select("balance").eq("user_id", user.id).maybeSingle(),
            supabase
              .from("place_redemptions")
              .select(`id, offer_id, code, title, photo, points_cost, expires_at, used_at, status, ${PLACE}`)
              .eq("user_id", user.id)
              .neq("status", "returned")
              .order("created_at", { ascending: false }),
          ])
        : [null, null];
      if (!active) return;
      const codes = (c?.data ?? []) as unknown as Code[];
      setState({
        loaded: true,
        user,
        balance: b ? Number(b.data?.balance ?? 0) : null,
        minutes: s.data?.code_minutes ?? 15,
        rewards: s.data?.enabled === false ? [] : ((o.data ?? []) as unknown as Reward[]).filter((r) => r.place),
        open: codes.find((x) => x.status === "issued" && new Date(x.expires_at).getTime() > Date.now()) ?? null,
        used: codes.filter((x) => x.status === "used"),
      });
    })();
    return () => {
      active = false;
    };
  }, [placeId, version]);

  return { ...state, reload };
}

export type Standing = ReturnType<typeof useRewards>;

/** "February 1" while this listener has to wait for the reward, otherwise null. */
export function backOn(reward: PlaceOffer, used: Code[]): string | null {
  const last = used.find((c) => c.offer_id === reward.id)?.used_at;
  if (!last) return null;
  const again = new Date(new Date(last).getTime() + reward.days_between * 86_400_000);
  return again.getTime() > Date.now() ? again.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" }) : null;
}
