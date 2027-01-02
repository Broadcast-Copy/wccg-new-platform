"use client";

import { openText } from "@/lib/hours";
import { photoUrl } from "@/lib/place-photo";
import { points } from "@/lib/places";
import { HEAD, MUTED, RED, SHADE, Shot, Stamp, WORDS } from "./flash";
import { backOn, type Reward, type Standing } from "./use-rewards";

/** What the button says for this listener, and whether they can use the reward today. */
export function rewardAction(reward: Reward, { balance, used, open }: Standing): { label: string; ready: boolean } {
  const cost = reward.points_cost;
  if (open?.offer_id === reward.id) return { label: "Show my code", ready: true };
  const wait = backOn(reward, used);
  if (wait) return { label: `Yours again ${wait}`, ready: false };
  if (balance !== null && balance < cost) return { label: `Listen for ${points(cost - balance).replace(" point", " more point")}`, ready: false };
  return { label: `Get it for ${points(cost)}`, ready: true };
}

/** One reward as a photo you can tap. The caller sets its size. */
export function RewardShot({
  reward,
  standing,
  onOpen,
  named = true,
  className = "",
}: {
  reward: Reward;
  standing: Standing;
  onOpen: () => void;
  /** False on the business's own page, where its name is already the headline. */
  named?: boolean;
  className?: string;
}) {
  const { balance, used } = standing;
  const { label, ready } = rewardAction(reward, standing);
  const cost = points(reward.points_cost);
  const stamp = named ? openText(reward.place.hours) : null;
  const wait = backOn(reward, used);
  return (
    <article className={`relative flex flex-col justify-end overflow-hidden ${className}`}>
      <Shot src={photoUrl(reward.photo)} lit={balance === null || wait ? 1 : balance / reward.points_cost} shade={SHADE} />
      <div className={WORDS}>
        {stamp && <p className="mb-3"><Stamp className="text-[1.0625rem]">{stamp}</Stamp></p>}
        <h3 className={`${HEAD} text-[2.125rem] [overflow-wrap:anywhere]`}>{reward.title}</h3>
        <p className="mb-4 mt-2 text-[1.0625rem] leading-snug text-white/85">
          {named ? `At ${reward.place.name} for ${cost}.` : balance !== null && !ready && !wait ? `You have ${balance.toLocaleString("en-US")} of ${cost}.` : `${cost}.`}
        </p>
        <button type="button" onClick={onOpen} className={`${ready ? RED : MUTED} ${named ? "w-[calc(100%-4.25rem)] lg:w-full" : "w-full"} after:absolute after:inset-0`} aria-label={`${label}: ${reward.title}`}>
          {label}
        </button>
      </div>
    </article>
  );
}
