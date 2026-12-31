"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ContestEntry } from "@/components/contests/contest-entry";
import {
  contestDate,
  contestPhase,
  fetchPublicContests,
  type ContestPhase,
  type PublicContest,
} from "@/lib/contests";

interface Loaded {
  contests: (PublicContest & { phase: ContestPhase })[];
  failed: boolean;
}

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 });

export function ContestsPageContent() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicContests()
      .then((rows) => {
        const now = Date.now();
        if (active) {
          setLoaded({ contests: rows.map((c) => ({ ...c, phase: contestPhase(c, now) })), failed: false });
        }
      })
      .catch(() => active && setLoaded({ contests: [], failed: true }));
    return () => {
      active = false;
    };
  }, []);

  const current = loaded?.contests.filter((c) => c.phase !== "ended") ?? [];
  const winners = loaded?.contests.filter((c) => c.phase === "ended" && c.winner_public) ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-14">
      <header>
        <h1 className="font-display text-5xl leading-none sm:text-6xl">Contests</h1>
        <p className="mt-4 max-w-prose text-muted-foreground">
          Free to enter, one entry per person.{" "}
          <Link href="/contest-rules" className="font-semibold text-foreground underline underline-offset-4">
            Read the rules
          </Link>
        </p>
      </header>

      {!loaded && <p className="text-muted-foreground">Loading contests…</p>}

      {loaded && current.length === 0 && (
        <section className="border-t border-border pt-6">
          <h2 className="text-2xl font-bold">
            {loaded.failed ? "Contests didn't load" : "Nothing to win right now"}
          </h2>
          <p className="mt-2 max-w-prose text-muted-foreground">
            {loaded.failed
              ? "Check your connection and reload the page."
              : "The next contest will open here and be announced on 104.5."}
          </p>
        </section>
      )}

      {current.map((c) => (
        <article key={c.id} className="border-t-4 border-[#E6151B] pt-6">
          <h2 className="font-display text-3xl sm:text-4xl">{c.title}</h2>
          <dl className="my-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Term name="Prize">{c.prize} (worth {money(c.prize_value)})</Term>
            <Term name={c.phase === "upcoming" ? "Opens" : "Closes"}>
              {contestDate(c.phase === "upcoming" ? c.starts_at : c.ends_at)}
            </Term>
            <Term name="How to enter">{c.how_to_enter}</Term>
            <Term name="How the winner is picked">{c.how_won}</Term>
            {c.sponsor && <Term name="Sponsor">{c.sponsor}</Term>}
          </dl>
          {c.phase === "open" && <ContestEntry contest={c} />}
        </article>
      ))}

      {winners.length > 0 && (
        <section className="border-t border-border pt-6">
          <h2 className="text-2xl font-bold">Recent winners</h2>
          <ul className="mt-4 space-y-3">
            {winners.map((c) => (
              <li key={c.id}>
                <span className="font-semibold">{c.winner_public}</span> won {c.prize}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Term({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="mt-0.5 font-medium">{children}</dd>
    </div>
  );
}
