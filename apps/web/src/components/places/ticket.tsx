"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { useStreamPlayer } from "@/components/player/stream-player-overlay";
import { createClient } from "@/lib/supabase/client";
import { openText } from "@/lib/hours";
import { photoUrl } from "@/lib/place-photo";
import { deductLocalPoints } from "@/lib/points-storage";
import { points } from "@/lib/places";
import { Flash, HEAD, MUTED, RED, SHADE, Shot, Stamp, WHITE, WORDS } from "./flash";
import { text } from "./fonts";
import { backOn, type Code, type Reward, type Standing } from "./use-rewards";

type Step = "look" | "code" | "used" | "returned";

/**
 * The ticket is the photo. It fills the phone: first the reward, then the code
 * the cashier types, then the photo they keep.
 */
export function Ticket({ reward, standing, onClose }: { reward?: Reward; standing: Standing; onClose: () => void }) {
  const { user, balance, open, used, minutes, reload } = standing;
  const pathname = usePathname();
  const { open: listen } = useStreamPlayer();
  const resumed = open && (!reward || open.offer_id === reward.id) ? open : null;
  const [step, setStep] = useState<Step>(resumed ? "code" : "look");
  const [code, setCode] = useState<Code | null>(resumed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = code?.title ?? reward?.title ?? "";
  const photo = code?.photo ?? reward?.photo ?? "";
  const place = reward?.place ?? code?.place;
  const cost = code?.points_cost ?? reward?.points_cost ?? 0;
  const short = balance === null ? 0 : Math.max(0, cost - balance);
  const wait = reward ? backOn(reward, used) : null;

  async function getCode() {
    if (!reward) return;
    setBusy(true);
    setError(null);
    const { data, error: failed } = await createClient().rpc("redeem_place_offer", { p_offer: reward.id });
    setBusy(false);
    if (failed) return setError(failed.message);
    const fresh = data as Code;
    deductLocalPoints(user?.email, fresh.points_cost, fresh.title);
    setCode(fresh);
    setStep("code");
    reload();
  }

  async function giveBack() {
    if (!code) return;
    setBusy(true);
    setError(null);
    const { error: failed } = await createClient().rpc("cancel_place_code", { p_id: code.id });
    setBusy(false);
    reload();
    if (failed) return setError(failed.message);
    setStep("returned");
  }

  const stamp = step !== "look" ? null : short > 0 && !wait ? `${short.toLocaleString("en-US")} to go` : openText(place?.hours);

  return (
    <D.Root open onOpenChange={(o) => !o && !busy && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/85" />
        <D.Content
          aria-describedby={undefined}
          className={`${text.className} dark fixed inset-0 z-50 flex flex-col justify-end overflow-y-auto bg-[#050505] text-white outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(53rem,calc(100dvh-2rem))] sm:w-[26rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[2rem]`}
        >
          <Shot key={step === "look" ? "look" : "lit"} src={photoUrl(photo)} lit={step === "look" && !wait && balance !== null ? balance / cost : 1} shade={SHADE} eager />
          {(step === "code" || step === "used") && <Flash key={step} />}
          <D.Close aria-label="Close" className="absolute left-4 top-4 z-10 grid h-12 w-12 place-items-center rounded-full bg-black/60 focus-visible:outline-3 focus-visible:outline-white">
            <X className="h-6 w-6" />
          </D.Close>
          {step === "code" && <LiveClock />}

          <div className={`${WORDS} !pb-[max(1.5rem,env(safe-area-inset-bottom))]`}>
            {stamp && <p className="mb-3"><Stamp className="text-[1.0625rem]">{stamp}</Stamp></p>}
            {step === "used" && <p className="mb-3 text-right"><Stamp className="text-xl">{photoDate()}</Stamp></p>}
            <D.Title className={`${HEAD} ${step === "look" ? "text-[2.625rem]" : "text-[2.125rem]"} [overflow-wrap:anywhere]`}>
              {step === "returned" ? "Your points are back" : title}
            </D.Title>

            {step === "look" && (
              <div className="mt-2 space-y-4 text-[1.0625rem] leading-snug text-white/85">
                <p>
                  {place?.name}.{" "}
                  {wait
                    ? `You already got this one. You can get it again on ${wait}.`
                    : short > 0
                      ? `You have ${points(balance ?? 0)} of ${cost.toLocaleString("en-US")}. Listening live lights up the rest.`
                      : balance !== null
                        ? `You have ${points(balance)} and this takes ${cost.toLocaleString("en-US")}.`
                        : `This takes ${points(cost)}. You earn them by listening live.`}
                </p>
                {reward?.terms && <p>{reward.terms}</p>}
                {user && !wait && short === 0 && <p>Get the code when you&apos;re at the counter. It lasts {minutes} minutes.</p>}
                {error && <p role="alert" className="font-bold text-white">{error}</p>}
                {open && !resumed ? (
                  <p className="font-bold text-white">You already have a code open for {open.title}. Use it or give it back first.</p>
                ) : !user ? (
                  <Link href={`/login?next=${encodeURIComponent(pathname ?? "/places")}`} className={`${RED} w-full`}>Sign in to use points</Link>
                ) : wait ? (
                  <Link href="/places/roll" className={`${WHITE} w-full`}>See your roll</Link>
                ) : short > 0 ? (
                  <button type="button" className={`${WHITE} w-full`} onClick={() => { onClose(); listen(); }}>Listen live</button>
                ) : (
                  <button type="button" className={`${RED} w-full`} disabled={busy} onClick={() => void getCode()}>
                    {busy && <Loader2 className="h-5 w-5 animate-spin" />} Use {points(cost)}
                  </button>
                )}
              </div>
            )}

            {step === "code" && code && (
              <>
                <p className="mb-4 mt-2 text-[1.0625rem] text-white/85">{place?.name}</p>
                <div className="rounded-[1.375rem] bg-white px-2 py-5 text-center text-black">
                  <p className="whitespace-nowrap text-[clamp(3.25rem,18vw,4.5rem)] font-bold leading-none tracking-[0.01em] sm:text-[4.375rem]" aria-label={[...code.code].join(" ")}>
                    {code.code.slice(0, 3)} {code.code.slice(3)}
                  </p>
                  <p className="mt-2.5 text-[1.0625rem] text-black/75">Show this to the cashier</p>
                </div>
                {error && <p role="alert" className="mt-3 font-bold">{error}</p>}
                <Countdown
                  key={code.id}
                  code={code}
                  onSettled={(wasUsed) => {
                    setStep(wasUsed ? "used" : "returned");
                    reload();
                  }}
                />
                <button type="button" className={`${MUTED} mt-5 w-full`} disabled={busy} onClick={() => void giveBack()}>Give back the code</button>
              </>
            )}

            {step === "used" && (
              <div className="mt-2 space-y-4 text-[1.0625rem] leading-snug text-white/85" role="status">
                <p>{place?.name} took your code. This one is in your roll now.</p>
                <Link href="/places/roll" className={`${WHITE} w-full`}>See your roll</Link>
              </div>
            )}

            {step === "returned" && (
              <div className="mt-2 space-y-4 text-[1.0625rem] leading-snug text-white/85" role="status">
                <p>That code no longer works. Get a new one when you&apos;re at the counter.</p>
                <button type="button" className={`${WHITE} w-full`} onClick={onClose}>Done</button>
              </div>
            )}
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** "01-02-27", the way a camera prints it, in station time. */
export const photoDate = (when: string | number = Date.now()) =>
  new Date(when).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "2-digit", timeZone: "America/New_York" }).replaceAll("/", "-");

const clockTime = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York" }).replace(/ [AP]M/, "");

/** A running clock a screenshot can't fake. */
function LiveClock() {
  const [now, setNow] = useState(clockTime);
  useEffect(() => {
    const timer = setInterval(() => setNow(clockTime()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <p aria-hidden className="absolute right-5 top-7 z-10"><Stamp className="text-xl">{`${photoDate()}  ${now}`}</Stamp></p>
  );
}

function Countdown({ code, onSettled }: { code: Code; onSettled: (used: boolean) => void }) {
  const [left, setLeft] = useState(() => secondsTo(code.expires_at));

  useEffect(() => {
    let active = true;
    let ticks = 0;
    const timer = setInterval(async () => {
      const seconds = secondsTo(code.expires_at);
      setLeft(seconds);
      // The cashier confirms on another device, so ask every 4 seconds.
      if (ticks++ % 4 !== 0 && seconds > 0) return;
      const { data } = await createClient().from("place_redemptions").select("status").eq("id", code.id).maybeSingle();
      if (!active) return;
      if (data?.status === "used") onSettled(true);
      else if (data?.status === "returned" || seconds === 0) onSettled(false);
    }, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // onSettled is a fresh closure each render; the code is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code.id, code.expires_at]);

  return (
    <div className="mt-4 flex items-center justify-between gap-4">
      <Stamp className="text-[2.125rem]">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</Stamp>
      <p className="text-right leading-snug text-white/85">left to use it. If time runs out, your {points(code.points_cost)} come back.</p>
    </div>
  );
}

const secondsTo = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 1000));
