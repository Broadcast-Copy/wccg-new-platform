"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AroundTown } from "@/components/home/around-town";
import { Channels } from "@/components/home/channels";
import { LatestMixes } from "@/components/home/latest-mixes";
import { OnAir } from "@/components/home/on-air";
import { OpenContest } from "@/components/home/open-contest";
import { StayInTouch } from "@/components/home/stay-in-touch";
import { JustPlayed } from "@/components/requests/just-played";
import { MostRequested } from "@/components/requests/most-requested";
import { SongRequest } from "@/components/requests/song-request";
import { DukeGameDay } from "@/components/sports/duke-game-day";
import { track } from "@/lib/analytics";

const MORE = [
  { href: "/shows", label: "Shows and hosts" },
  { href: "/community", label: "Local directory" },
  { href: "/weather", label: "Weather" },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/rewards", label: "Rewards" },
  { href: "/creators", label: "Submit your music" },
  { href: "/studio", label: "Studio services" },
  { href: "/advertise", label: "Advertise" },
];

export default function HomePageContent() {
  const [sent, setSent] = useState(0);
  const tracked = useRef(false);

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    void track("visit_home");
  }, []);

  return (
    <div className="space-y-14 lg:space-y-20">
      <OnAir />
      <JustPlayed />
      <OpenContest />
      <section className="grid gap-12 lg:grid-cols-2 lg:gap-16" aria-labelledby="request">
        <div>
          <h2 id="request" className="mb-5 font-display text-3xl sm:text-4xl">Request a song</h2>
          <SongRequest onSent={() => setSent((n) => n + 1)} />
        </div>
        <div>
          <h3 className="mb-4 text-xl font-bold">Most requested this week</h3>
          <MostRequested limit={5} refreshKey={sent} />
        </div>
      </section>
      {/* The card brings its own side padding, so cancel it here to line up with the page. */}
      <div className="[&>section]:px-0"><DukeGameDay /></div>
      <LatestMixes />
      <AroundTown />
      <Channels />
      <StayInTouch />
      <nav aria-label="More from WCCG" className="flex flex-wrap gap-x-6 gap-y-3">
        {MORE.map((link) => (
          <Link key={link.href} href={link.href} className="font-semibold underline-offset-4 hover:underline">
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
