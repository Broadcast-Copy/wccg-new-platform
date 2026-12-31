"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2 } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";
import { deductLocalPoints } from "@/lib/points-storage";
import { OFFER_COLUMNS, points, type PlaceOffer } from "@/lib/places";
import { display } from "./display-font";
import { RewardTicket } from "./reward-ticket";

interface OpenCode {
  id: string;
  code: string;
  title: string;
  points_cost: number;
  expires_at: string;
}

type Step =
  | { kind: "confirm"; offer: PlaceOffer }
  | { kind: "code"; code: OpenCode }
  | { kind: "done"; title: string }
  | { kind: "returned" };

/** The rewards on one business page, and the counter flow for using one. */
export function PlaceRewards({ placeId, placeName, user }: { placeId: string; placeName: string; user: User | null }) {
  const [offers, setOffers] = useState<PlaceOffer[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [openCode, setOpenCode] = useState<OpenCode | null>(null);
  const [minutes, setMinutes] = useState(15);
  /** When each reward opens up again for this listener, by reward id. */
  const [nextUse, setNextUse] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const userId = user?.id ?? null;

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void (async () => {
      const [o, s, b, c, u] = await Promise.all([
        supabase.from("place_offers").select(OFFER_COLUMNS).eq("place_id", placeId).eq("status", "active").order("points_cost"),
        supabase.from("place_reward_settings").select("enabled, code_minutes").maybeSingle(),
        userId ? supabase.from("user_points").select("balance").eq("user_id", userId).maybeSingle() : null,
        userId
          ? supabase
              .from("place_redemptions")
              .select("id, code, title, points_cost, expires_at")
              .eq("place_id", placeId)
              .eq("user_id", userId)
              .eq("status", "issued")
              .gt("expires_at", new Date().toISOString())
              .maybeSingle()
          : null,
        userId
          ? supabase
              .from("place_redemptions")
              .select("offer_id, used_at")
              .eq("place_id", placeId)
              .eq("user_id", userId)
              .eq("status", "used")
              .order("used_at")
          : null,
      ]);
      if (!active) return;
      setOffers(s.data?.enabled === false ? [] : ((o.data ?? []) as PlaceOffer[]));
      if (s.data) setMinutes(s.data.code_minutes);
      setBalance(b ? Number(b.data?.balance ?? 0) : null);
      setOpenCode((c?.data as OpenCode | null) ?? null);
      const waits: Record<string, string> = {};
      for (const used of (u?.data ?? []) as { offer_id: string; used_at: string }[]) {
        const offer = ((o.data ?? []) as PlaceOffer[]).find((x) => x.id === used.offer_id);
        if (!offer) continue;
        const again = new Date(new Date(used.used_at).getTime() + offer.days_between * 86_400_000);
        if (again.getTime() > Date.now())
          waits[offer.id] = again.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });
        else delete waits[offer.id];
      }
      setNextUse(waits);
    })();
    return () => {
      active = false;
    };
  }, [placeId, userId, version]);

  if (offers.length === 0 && !openCode) return null;

  async function getCode(offer: PlaceOffer) {
    setBusy(true);
    setError(null);
    const { data, error: rpcError } = await createClient().rpc("redeem_place_offer", { p_offer: offer.id });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const code = data as OpenCode;
    deductLocalPoints(user?.email, code.points_cost, code.title);
    setStep({ kind: "code", code });
    refresh();
  }

  async function cancel(code: OpenCode) {
    setBusy(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("cancel_place_code", { p_id: code.id });
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else setStep({ kind: "returned" });
    refresh();
  }

  return (
    <section id="rewards" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className={`${display.className} text-3xl font-extrabold leading-none`}>Use your points here</h2>
        {balance !== null && <p className="text-sm text-muted-foreground">You have {points(balance)}</p>}
      </div>

      {openCode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#7401df] px-5 py-4 text-white">
          <p className="font-semibold">Your code for {openCode.title} is open.</p>
          <Button className="bg-white text-[#1b1230] hover:bg-white/90" onClick={() => setStep({ kind: "code", code: openCode })}>
            Show my code
          </Button>
        </div>
      )}

      <ul className="grid gap-4 md:grid-cols-2">
        {offers.map((offer) => {
          const short = balance !== null ? offer.points_cost - balance : 0;
          return (
            <li key={offer.id} className="space-y-3">
              <RewardTicket title={offer.title} cost={offer.points_cost} detail={offer.terms} muted={short > 0 || !!nextUse[offer.id]} />
              {!user ? (
                <Button asChild variant="outline" className="h-11 w-full">
                  <Link href={`/login?next=${encodeURIComponent(typeof window === "undefined" ? "/places" : window.location.pathname)}`}>
                    Sign in to use points
                  </Link>
                </Button>
              ) : nextUse[offer.id] ? (
                <p className="text-sm text-muted-foreground">You used this one. It opens up again {nextUse[offer.id]}.</p>
              ) : short > 0 ? (
                <p className="text-sm text-muted-foreground">
                  {points(short)} to go.{" "}
                  <Link href="/channels" className="font-semibold text-foreground underline underline-offset-4">
                    Listen live to earn them
                  </Link>
                </p>
              ) : (
                <Button
                  className="h-11 w-full bg-[#7401df] text-white hover:bg-[#6200bd]"
                  disabled={!!openCode}
                  onClick={() => {
                    setError(null);
                    setStep({ kind: "confirm", offer });
                  }}
                >
                  Use {points(offer.points_cost)}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <Dialog open={!!step} onOpenChange={(open) => !open && !busy && setStep(null)}>
        <DialogContent className="sm:max-w-md">
          {step?.kind === "confirm" && (
            <>
              <DialogHeader>
                <DialogTitle>Are you at {placeName}?</DialogTitle>
                <DialogDescription>
                  Your code lasts {minutes} minutes, so get it when you&apos;re ready to pay. If you don&apos;t use it, your points come back.
                </DialogDescription>
              </DialogHeader>
              <RewardTicket title={step.offer.title} cost={step.offer.points_cost} detail={step.offer.terms} />
              {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
              <Button
                className="h-12 bg-[#7401df] text-base text-white hover:bg-[#6200bd]"
                disabled={busy}
                onClick={() => getCode(step.offer)}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Get my code
              </Button>
            </>
          )}
          {step?.kind === "code" && (
            <CodeView
              key={step.code.id}
              code={step.code}
              busy={busy}
              error={error}
              onCancel={() => cancel(step.code)}
              onSettled={(used) => {
                setStep(used ? { kind: "done", title: step.code.title } : { kind: "returned" });
                refresh();
              }}
            />
          )}
          {step?.kind === "done" && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Check className="h-5 w-5 text-primary" /> {step.title} used
                </DialogTitle>
                <DialogDescription>{placeName} accepted your code. Tell us how it was in the reviews.</DialogDescription>
              </DialogHeader>
              <Button className="h-11" onClick={() => setStep(null)}>Close</Button>
            </>
          )}
          {step?.kind === "returned" && (
            <>
              <DialogHeader>
                <DialogTitle>Your points are back</DialogTitle>
                <DialogDescription>That code no longer works. Get a new one when you&apos;re at the counter.</DialogDescription>
              </DialogHeader>
              <Button className="h-11" onClick={() => setStep(null)}>Close</Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function CodeView({
  code,
  busy,
  error,
  onCancel,
  onSettled,
}: {
  code: OpenCode;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSettled: (used: boolean) => void;
}) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    const end = new Date(code.expires_at).getTime();
    let active = true;
    let ticks = 0;
    const tick = async () => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(seconds);
      // The counter confirms on another device, so ask every 4 seconds.
      if (ticks++ % 4 !== 0 && seconds > 0) return;
      const { data } = await createClient().from("place_redemptions").select("status").eq("id", code.id).maybeSingle();
      if (!active) return;
      if (data?.status === "used") onSettled(true);
      else if (data?.status === "returned" || seconds === 0) onSettled(false);
    };
    const timer = setInterval(() => void tick(), 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // onSettled is a fresh closure each render; the code's id is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code.id, code.expires_at]);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Show this code at the counter</DialogTitle>
        <DialogDescription>{code.title}</DialogDescription>
      </DialogHeader>
      <div className="bg-[#ffcf33] px-4 py-7 text-center text-[#1b1230]">
        <p
          className={`${display.className} text-[4.5rem] font-extrabold leading-none tracking-[0.06em]`}
          aria-label={code.code.split("").join(" ")}
        >
          {code.code.slice(0, 3)} {code.code.slice(3)}
        </p>
        <p className="mt-3 font-semibold tabular-nums">
          {left === null ? " " : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left`}
        </p>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button variant="ghost" className="h-11 hover:bg-muted hover:text-foreground" disabled={busy} onClick={onCancel}>
        Cancel and keep my points
      </Button>
    </>
  );
}
