"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, Loader2 } from "lucide-react";
import { LoginRequired } from "@/components/auth/login-required";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import { useAuth } from "@/hooks/use-auth";
import { StereoDisplay } from "@/components/artists/stereo-display";
import { AUDIO_TYPES, GENRES, IMAGE_TYPES, uploadMusicFile } from "@/lib/artist-music";

const fileClass = "block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground";

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}{hint && <p id={`${id}-hint`} className="text-sm text-muted-foreground">{hint}</p>}</div>;
}

function SendSong() {
  const { supabase } = useSupabase();
  const { user } = useAuth();
  const [airing, setAiring] = useState(false);
  const [artist, setArtist] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const form = e.currentTarget;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const picked = (k: string) => { const v = f.get(k); return v instanceof File && v.size > 0 ? v : null; };
    const audio = picked("audio");
    const cover = picked("cover");
    setError(null);
    if (!airing && !audio && !text("link")) { setError("Add the song file or a link to it."); return; }
    try {
      setBusy(audio ? "Uploading the song. Keep this page open." : "Sending");
      const audioPath = audio ? await uploadMusicFile(supabase, user.id, audio, "audio") : null;
      const coverPath = cover ? await uploadMusicFile(supabase, user.id, cover, "cover") : null;
      const { error: failed } = await supabase.rpc("artist_send_song", {
        p: {
          artist_name: artist, song_title: title, genre: text("genre"), version: text("version"), music_link: text("link"),
          phone: text("phone"), city: text("city"), notes: text("notes"), already_airing: airing, rights: f.get("rights") === "on",
          audio_path: audioPath, cover_path: coverPath,
        },
      });
      if (failed) throw new Error(failed.message);
      setSent(title);
      setTitle("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The song was not sent. Try again.");
    } finally {
      setBusy(null);
    }
  };

  if (sent) {
    return (
      <div className="mx-auto max-w-2xl space-y-5 py-8" role="status">
        <h1 className="wide text-4xl font-extrabold leading-none text-foreground">We have {sent}</h1>
        <p className="text-lg text-muted-foreground">{airing ? "We will match it to our music library. Its plays then show on your page." : "The programming team will listen, and their answer will show on your page."}</p>
        <div className="flex flex-wrap gap-3"><Button asChild><Link href="/artists">Go to your songs</Link></Button><Button variant="outline" onClick={() => setSent(null)}>Send another song</Button></div>
      </div>
    );
  }

  const kind = (value: boolean, label: string, detail: string) => (
    <label className={`flex cursor-pointer gap-3 rounded-md border p-4 has-focus-visible:ring-2 has-focus-visible:ring-ring ${airing === value ? "border-foreground" : "border-border"}`}>
      <input type="radio" name="kind" checked={airing === value} onChange={() => setAiring(value)} className="mt-1 accent-[var(--aired)]" />
      <span><span className="block font-semibold text-foreground">{label}</span><span className="text-sm text-muted-foreground">{detail}</span></span>
    </label>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-5">
        <Link href="/artists" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="h-4 w-4" /> Your songs</Link>
        <h1 className="wide text-4xl font-extrabold leading-none tracking-[-0.02em] text-foreground sm:text-5xl">Send a song</h1>
        <StereoDisplay text={[artist.trim(), title.trim()].filter(Boolean).join(" - ") || "ARTIST - SONG"} className="h-14 text-2xl sm:text-3xl" />
      </div>
      <form onSubmit={submit} className="space-y-6">
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">Is this song already on WCCG?</legend>
          {kind(false, "It is new to WCCG", "We listen and answer.")}
          {kind(true, "WCCG already plays it", "We match it so you see its plays.")}
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="artist" label="Artist name"><Input id="artist" required maxLength={120} value={artist} onChange={(e) => setArtist(e.target.value)} /></Field>
          <Field id="title" label="Song title"><Input id="title" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        </div>
        {!airing && (
          <>
            <Field id="audio" label="Song file" hint="MP3, WAV or FLAC, up to 100 MB. Send the clean version if you have one."><input id="audio" name="audio" type="file" accept={AUDIO_TYPES} aria-describedby="audio-hint" className={fileClass} /></Field>
            <Field id="link" label="Or a link to the song"><Input id="link" name="link" type="url" placeholder="https://" maxLength={500} /></Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="genre" label="Genre"><select id="genre" name="genre" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">{GENRES.map((g) => <option key={g}>{g}</option>)}</select></Field>
              <Field id="version" label="Version"><select id="version" name="version" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"><option>Clean</option><option>Explicit</option></select></Field>
            </div>
          </>
        )}
        <Field id="cover" label="Cover art (optional)" hint="JPG, PNG or WebP, square looks best."><input id="cover" name="cover" type="file" accept={IMAGE_TYPES} aria-describedby="cover-hint" className={fileClass} /></Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="city" label="Where you are based (optional)"><Input id="city" name="city" maxLength={120} placeholder="Fayetteville, NC" /></Field>
          <Field id="phone" label="Phone (optional)"><Input id="phone" name="phone" type="tel" maxLength={40} autoComplete="tel" /></Field>
        </div>
        <Field id="notes" label="Anything we should know (optional)"><Textarea id="notes" name="notes" rows={3} maxLength={2000} /></Field>
        <label className="flex gap-3 text-sm text-foreground">
          <input type="checkbox" name="rights" required className="mt-1 accent-[var(--aired)]" />
          <span>I own this song or have permission to send it, and WCCG 104.5 FM may play it on the air and on its streams. I am 18 or older, or my parent or guardian is sending this with me.</span>
        </label>
        {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground">{error}</p>}
        <div className="flex items-center gap-4">
          <Button type="submit" size="lg" disabled={!!busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Send song</Button>
          {busy && <span role="status" className="text-sm text-muted-foreground">{busy}</span>}
        </div>
      </form>
    </div>
  );
}

export default function SendSongPage() {
  return <LoginRequired message="Sign in to send a song"><SendSong /></LoginRequired>;
}
