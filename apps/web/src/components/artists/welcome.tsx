"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StereoDisplay } from "@/components/artists/stereo-display";

const STEPS = [
  ["Send the song", "Upload the file or share a link, with the cover if you have one."],
  ["Get an answer", "The programming team listens. Their answer shows up on your page, yes or no."],
  ["See every play", "If it goes on the air, each play is on your page the next morning, with the day and time."],
];

export function ArtistWelcome() {
  const [artist, setArtist] = useState("");
  const [song, setSong] = useState("");
  const typed = [artist.trim(), song.trim()].filter(Boolean).join(" - ");

  return (
    <div className="space-y-16">
      <section className="-mx-4 -mt-8 bg-[#0d0a08] text-white sm:-mx-6 lg:-mx-8 2xl:-mx-12">
        <div className="relative overflow-hidden">
          {/* The display is placed in percent of the photo, so it stays on the radio at every size. */}
          <div className="@container relative left-1/2 aspect-video w-[230%] -translate-x-1/2 bg-[url(/images/artists/car-radio.jpg)] bg-cover sm:w-[140%] lg:w-full">
            <StereoDisplay bare text={typed || "WCCG 104.5 FM"} className="artist-radio absolute" />
          </div>
          <div className="absolute inset-x-0 top-0 bg-[linear-gradient(#0d0a08d9,#0d0a0800)] px-5 pb-16 pt-8 sm:px-10 sm:pt-12 lg:px-14">
            <h1 className="wide max-w-[13ch] text-[clamp(2.1rem,6vw,5.25rem)] font-extrabold leading-[0.98] tracking-[-0.02em]">
              Know every time we play your song
            </h1>
          </div>
        </div>
        <div className="grid gap-8 px-5 py-8 sm:px-10 lg:grid-cols-[1fr_auto] lg:items-end lg:px-14">
          <div>
            <p className="mb-4 max-w-prose text-lg">Put your name on the radio. Type it here, then send us the song.</p>
            <div className="grid max-w-xl gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label htmlFor="try-artist">Artist</Label><Input id="try-artist" maxLength={60} autoComplete="off" value={artist} onChange={(e) => setArtist(e.target.value)} className="border-white/40 bg-white/10 text-white" /></div>
              <div className="space-y-1.5"><Label htmlFor="try-song">Song</Label><Input id="try-song" maxLength={80} autoComplete="off" value={song} onChange={(e) => setSong(e.target.value)} className="border-white/40 bg-white/10 text-white" /></div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-[#ffa62b] text-[#2b1200] hover:bg-[#ffb950]"><Link href="/login?next=/artists">Sign in</Link></Button>
            <Button asChild size="lg" variant="outline" className="border-white/50 bg-transparent text-white hover:bg-white/10 hover:text-white"><Link href="/register">Create an artist login</Link></Button>
          </div>
        </div>
      </section>

      <section className="grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-20">
        <div>
          <h2 className="wide text-3xl font-extrabold leading-tight text-foreground">From your laptop to the car radio</h2>
          <ol className="mt-6 space-y-6">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-x-3">
                <span aria-hidden className="font-[family-name:var(--font-pixels)] text-4xl font-black leading-none text-[var(--aired)]">{i + 1}</span>
                <div><h3 className="text-lg font-semibold text-foreground">{title}</h3><p className="max-w-prose text-muted-foreground">{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div className="space-y-8 text-muted-foreground">
          <div><h2 className="text-lg font-semibold text-foreground">Already playing on WCCG?</h2><p className="mt-1">Sign in and tell us which song. Once we match it to our music library, you see its plays.</p></div>
          <div><h2 className="text-lg font-semibold text-foreground">What counts as a play</h2><p className="mt-1">The song started on WCCG 104.5 FM, taken from the station&apos;s own record of what aired. Songs inside DJ mixes and syndicated shows are not in that record.</p></div>
          <div><h2 className="text-lg font-semibold text-foreground">Does sending a song guarantee airplay?</h2><p className="mt-1">No. The programming team chooses what goes on the air.</p></div>
        </div>
      </section>
    </div>
  );
}
