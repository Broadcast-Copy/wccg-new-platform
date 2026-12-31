"use client";

import { useState } from "react";
import { JustPlayed } from "@/components/requests/just-played";
import { MostRequested } from "@/components/requests/most-requested";
import { SongRequest } from "@/components/requests/song-request";

export function RequestsPageContent() {
  const [sent, setSent] = useState(0);
  return (
    <div className="mx-auto max-w-6xl space-y-14">
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
        <section>
          <h1 className="font-display text-5xl leading-none sm:text-6xl">Request a song</h1>
          <p className="mb-6 mt-4 max-w-prose text-muted-foreground">
            It goes straight to the station&apos;s list, and the DJs and programmers see it. You
            don&apos;t need an account. A request isn&apos;t a promise, but the songs people ask for most
            stand out.
          </p>
          <SongRequest onSent={() => setSent((n) => n + 1)} />
        </section>
        <section aria-labelledby="most-requested">
          <h2 id="most-requested" className="mb-4 font-display text-3xl sm:text-4xl">Most requested this week</h2>
          <MostRequested refreshKey={sent} />
        </section>
      </div>
      <JustPlayed limit={12} />
    </div>
  );
}
