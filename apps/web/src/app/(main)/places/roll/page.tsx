"use client";

/** Your roll: every reward this listener has used, kept as a dated photo. */

import Link from "next/link";
import { HEAD, Night, PAD, RED, Shot, Stamp, WHITE } from "@/components/places/flash";
import { photoDate } from "@/components/places/ticket";
import { backOn, useRewards, type Code } from "@/components/places/use-rewards";
import { photoUrl } from "@/lib/place-photo";
import { points } from "@/lib/places";

export default function RollPage() {
  const { loaded, user, balance, used, rewards } = useRewards();
  const again = (code: Code) => {
    const reward = rewards.find((r) => r.id === code.offer_id);
    if (!reward || used.find((c) => c.offer_id === code.offer_id) !== code) return null;
    const wait = backOn(reward, used);
    return wait ? `You can get this one again on ${wait}.` : "You can get this one again now.";
  };
  return (
    <Night className="min-h-[70vh]">
      <div className={`${PAD} pt-8 lg:pt-14`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className={`${HEAD} text-[2.75rem] lg:text-[4.5rem]`}>Your roll</h1>
            <p className="mt-2 text-lg text-white/75">Everything you got with points.</p>
          </div>
          {balance !== null && <p className="rounded-full bg-white px-4 py-2.5 text-[1.0625rem] font-bold text-black">{points(balance)}</p>}
        </div>

        {!loaded ? (
          <p className="py-10 text-white/75">Loading your roll…</p>
        ) : !user ? (
          <div className="space-y-5 py-10 text-lg">
            <p>Sign in to see what you got.</p>
            <Link href="/login?next=/places/roll" className={RED}>Sign in</Link>
          </div>
        ) : used.length === 0 ? (
          <div className="max-w-md space-y-5 py-10 text-lg leading-snug">
            <p>Nothing here yet. Use your points at a business and the photo lands here with the date on it.</p>
            <Link href="/places" className={WHITE}>See what you can get</Link>
          </div>
        ) : (
          <ul className="mt-7 grid grid-cols-2 gap-x-2.5 gap-y-7 lg:grid-cols-4 [&>li:first-child]:col-span-2">
            {used.map((c, i) => (
              <li key={c.id}>
                <div className={`relative overflow-hidden ${i ? "h-52 lg:h-96" : "h-[26rem] lg:h-96"}`}>
                  <Shot src={photoUrl(c.photo)} shade="bg-[linear-gradient(#0000_65%,#000c)]" />
                  <Stamp className={`absolute bottom-3.5 right-3.5 ${i ? "text-sm" : "text-[1.1875rem]"}`}>{photoDate(c.used_at ?? c.expires_at)}</Stamp>
                </div>
                <h2 className={`${HEAD} mt-3 ${i ? "text-xl" : "text-[1.625rem]"}`}>{c.title}</h2>
                <p className="mt-1 text-white/75">
                  {c.place && <Link href={`/places/${c.place.slug}`} className="underline underline-offset-4">{c.place.name}</Link>}
                  {again(c) && <span className="block">{again(c)}</span>}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Night>
  );
}
