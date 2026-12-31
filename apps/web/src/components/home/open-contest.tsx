"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { contestDate, contestPhase, fetchPublicContests, type PublicContest } from "@/lib/contests";

/** The contest closing soonest. Nothing at all when none is open. */
export function OpenContest() {
  const [contest, setContest] = useState<PublicContest | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicContests()
      .then((rows) => {
        if (active) setContest(rows.find((c) => contestPhase(c, Date.now()) === "open") ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!contest) return null;
  return (
    <section className="flex flex-wrap items-center justify-between gap-6 bg-[#FFD400] p-6 text-black sm:p-8">
      <div>
        <h2 className="font-display text-4xl leading-none sm:text-5xl">{contest.title}</h2>
        <p className="mt-3 text-lg font-semibold">Win {contest.prize}. Closes {contestDate(contest.ends_at)}.</p>
      </div>
      <Link href="/contests" className="inline-flex h-14 items-center bg-black px-6 text-lg font-bold text-white">
        Enter
      </Link>
    </section>
  );
}
