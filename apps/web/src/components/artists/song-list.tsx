"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSupabase } from "@/components/providers/supabase-provider";
import { CoverArt } from "@/components/artists/cover-art";
import { MonthStrip } from "@/components/artists/plays";
import { StereoDisplay } from "@/components/artists/stereo-display";
import { fetchCover, lastPlay, longDay, plural, shortDay, signFiles, songState, type Song } from "@/lib/artist-music";

interface Data { songs: Song[]; through: string | null; files: Map<string, string> }

export function SongList() {
  const { supabase } = useSupabase();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        // Songs sent by email form before this login existed. Not worth stopping for.
        await supabase.rpc("artist_claim_by_email");
        const [list, cover] = await Promise.all([supabase.rpc("artist_songs"), fetchCover(supabase)]);
        if (list.error) throw new Error(list.error.message);
        const songs = (list.data ?? []) as Song[];
        const files = await signFiles(supabase, songs.map((s) => s.cover_path));
        if (active) setData({ songs, through: cover.last_day, files });
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => { active = false; };
  }, [supabase]);

  if (failed) return <p role="alert" className="py-16 text-foreground">We could not load your songs. Refresh the page to try again.</p>;
  if (!data) return <div className="flex justify-center py-32"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  const { songs, through, files } = data;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="wide text-4xl font-extrabold leading-none tracking-[-0.02em] text-foreground sm:text-5xl">Your songs</h1>
          {through && songs.some((s) => s.linked) && <p className="mt-2 text-muted-foreground">Plays on WCCG 104.5 FM through {longDay(through)}</p>}
        </div>
        <Button asChild size="lg"><Link href="/artists/send"><Plus className="mr-1.5 h-4 w-4" /> Send a song</Link></Button>
      </header>

      {songs.length === 0 && (
        <div className="max-w-xl space-y-4">
          <StereoDisplay text="YOUR SONG HERE" className="h-16 text-3xl" />
          <p className="text-lg text-foreground">You have not sent us a song yet.</p>
          <p className="text-muted-foreground">Send a new one, or tell us about a song of yours that already plays on WCCG, and its plays will show here.</p>
        </div>
      )}

      <ul className="space-y-10">
        {songs.map((s) => (
          <li key={s.id} className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-4 sm:grid-cols-[13rem_1fr] sm:gap-x-7">
            <CoverArt src={files.get(s.cover_path ?? "")} title={s.song_title} className="w-full sm:row-span-2" />
            <div className="min-w-0 self-center sm:self-start">
              <h2 className="wide break-words text-xl font-extrabold leading-tight text-foreground sm:text-3xl">
                {s.linked ? <Link href={`/artists/song?id=${s.id}`} className="underline-offset-4 hover:underline">{s.song_title}</Link> : s.song_title}
              </h2>
              <p className="text-muted-foreground">{s.artist_name}</p>
              {!s.plays && <p className="mt-2 text-foreground">{songState(s)}</p>}
              {s.artist_note && <p className="mt-2 max-w-prose text-sm text-foreground"><span className="text-muted-foreground">From the station: </span>{s.artist_note}</p>}
              {!s.linked && <p className="mt-1 text-sm text-muted-foreground">Sent {shortDay(s.sent_at.slice(0, 10))}</p>}
            </div>
            {s.plays > 0 && s.last_on && s.last_at && through && (
              <div className="col-span-2 space-y-4 sm:col-span-1 sm:col-start-2">
                <StereoDisplay text={lastPlay(s.last_on, s.last_at)} className="h-11 text-xl sm:text-2xl" />
                <MonthStrip days={s.recent_days} through={through} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-foreground">{plural(s.plays_30, "play")} in 30 days, {s.plays.toLocaleString("en-US")} in all</p>
                  <Button asChild variant="outline"><Link href={`/artists/song?id=${s.id}`}>See every play</Link></Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
