"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoginRequired } from "@/components/auth/login-required";
import { useSupabase } from "@/components/providers/supabase-provider";
import { CoverArt } from "@/components/artists/cover-art";
import { PlayBoard } from "@/components/artists/plays";
import { StereoDisplay } from "@/components/artists/stereo-display";
import { clock, fetchCover, fetchGapDays, fetchPlays, lastPlay, longDay, playsCsv, plural, shortDay, signFiles, type Cover, type Play, type Song } from "@/lib/artist-music";

const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const shift = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + n, 15);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const endOf = (m: string) => { const [y, mo] = m.split("-").map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, "0")}`; };

function SongPlays() {
  const id = useSearchParams().get("id") ?? "";
  const { supabase } = useSupabase();
  const [song, setSong] = useState<{ song: Song; cover: Cover; art?: string } | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [plays, setPlays] = useState<{ month: string; rows: Play[]; gaps: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [list, cover] = await Promise.all([supabase.rpc("artist_songs"), fetchCover(supabase)]);
        if (list.error) throw new Error(list.error.message);
        const found = ((list.data ?? []) as Song[]).find((s) => s.id === id);
        if (!active) return;
        if (!found) { setError("We could not find that song in your account."); return; }
        const files = await signFiles(supabase, [found.cover_path]);
        if (!active) return;
        setSong({ song: found, cover, art: files.get(found.cover_path ?? "") });
        setMonth((found.last_on ?? cover.last_day ?? new Date().toISOString()).slice(0, 7));
      } catch {
        if (active) setError("We could not load this song. Refresh the page to try again.");
      }
    })();
    return () => { active = false; };
  }, [supabase, id]);

  useEffect(() => {
    if (!month) return;
    let active = true;
    Promise.all([fetchPlays(supabase, id, `${month}-01`, endOf(month)), fetchGapDays(supabase, `${month}-01`, endOf(month))])
      .then(([rows, gaps]) => { if (active) setPlays({ month, rows, gaps }); })
      .catch(() => { if (active) setError("We could not load the plays. Refresh the page to try again."); });
    return () => { active = false; };
  }, [supabase, id, month]);

  if (error) return <div role="alert" className="space-y-3 py-16"><p className="text-foreground">{error}</p><Link href="/artists" className="underline">Back to your songs</Link></div>;
  if (!song || !month) return <div className="flex justify-center py-32"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const { song: s, cover, art } = song;
  const rows = plays?.month === month ? plays.rows : null;
  const firstDay = cover.first_day ?? `${month}-01`;
  const lastDay = cover.last_day ?? endOf(month);
  const from = `${month}-01` < firstDay ? firstDay : `${month}-01`;
  const to = endOf(month) > lastDay ? lastDay : endOf(month);

  const download = () => {
    const url = URL.createObjectURL(new Blob([playsCsv(s, rows ?? [])], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${s.song_title.replace(/[^a-zA-Z0-9]+/g, "-")}-WCCG-plays-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <Link href="/artists" className="print:hidden inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" /> Your songs</Link>

      <header className="grid gap-6 sm:grid-cols-[17rem_1fr] sm:gap-9">
        <CoverArt src={art} title={s.song_title} className="w-full max-w-sm print:w-32" />
        <div className="flex min-w-0 flex-col justify-between gap-6">
          <div>
            <h1 className="wide break-words text-4xl font-extrabold leading-none tracking-[-0.02em] text-foreground sm:text-6xl">{s.song_title}</h1>
            <p className="mt-2 text-xl text-muted-foreground">{s.artist_name}</p>
          </div>
          {s.last_on && s.last_at ? (
            <div className="space-y-3">
              <StereoDisplay text={lastPlay(s.last_on, s.last_at)} className="h-16 text-2xl sm:text-3xl" />
              <p className="text-lg text-foreground">{plural(s.plays_7, "play")} in 7 days, {s.plays_30.toLocaleString("en-US")} in 30 days, {s.plays.toLocaleString("en-US")} in all</p>
            </div>
          ) : <p className="text-lg text-foreground">No plays yet. The first one will show here the morning after it airs.</p>}
        </div>
      </header>

      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Month before" className="print:hidden" disabled={month <= firstDay.slice(0, 7)} onClick={() => setMonth(shift(month, -1))}><ChevronLeft className="h-5 w-5" /></Button>
            <h2 className="wide text-2xl font-extrabold text-foreground">{monthName(month)}</h2>
            <Button variant="ghost" size="icon" aria-label="Month after" className="print:hidden" disabled={month >= lastDay.slice(0, 7)} onClick={() => setMonth(shift(month, 1))}><ChevronRight className="h-5 w-5" /></Button>
          </div>
          <div className="print:hidden flex gap-2">
            <Button variant="outline" disabled={!rows?.length} onClick={download}><Download className="mr-1.5 h-4 w-4" /> Spreadsheet</Button>
            <Button variant="outline" disabled={!rows?.length} onClick={() => window.print()}><Printer className="mr-1.5 h-4 w-4" /> Print</Button>
          </div>
        </div>
        {!rows ? <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          : rows.length === 0 ? <p className="text-muted-foreground">No plays this month.</p>
          : (
            <>
              <PlayBoard plays={rows} from={from} to={to} />
              <table className="w-full text-left">
                <caption className="sr-only">Every play in {monthName(month)}</caption>
                <thead className="border-b border-foreground/60 text-sm text-muted-foreground"><tr><th className="w-2/5 py-2 font-medium">Day</th><th className="py-2 font-medium">Started at</th></tr></thead>
                <tbody className="tabular-nums text-foreground">
                  {[...new Set(rows.map((p) => p.aired_on))].map((d) => (
                    <tr key={d} className="border-b border-border align-top">
                      <td className="py-2 pr-4">{longDay(d)}</td>
                      <td className="py-2">{rows.filter((p) => p.aired_on === d).map((p) => clock(p.aired_at)).reverse().join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        {plays?.month === month && plays.gaps.length > 0 && (
          <p className="max-w-prose text-sm text-foreground">The station&apos;s record is missing some hours on {plays.gaps.map(shortDay).join("; ")}, so a play on those days may not show.</p>
        )}
        <p className="max-w-prose text-sm text-muted-foreground">
          From the record of what aired on WCCG 104.5 FM, Fayetteville, in Eastern time{cover.last_day && `, through ${longDay(cover.last_day)}`}. Plays inside DJ mixes and syndicated shows are not included, and neither is a play that was cut off in its first 30 seconds.
        </p>
      </section>
    </div>
  );
}

export default function SongPage() {
  return <LoginRequired><Suspense><SongPlays /></Suspense></LoginRequired>;
}
