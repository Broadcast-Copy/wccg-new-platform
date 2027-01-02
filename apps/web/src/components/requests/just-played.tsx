"use client";

import { useEffect, useState } from "react";
import { SongArt } from "@/components/requests/song-art";
import { fetchSongHistory, formatTime, type SongHistoryEntry } from "@/lib/song-history";
import { requestMessage, requestSong, searchSongs } from "@/lib/song-requests";
import { track } from "@/lib/analytics";

const REFRESH_MS = 90_000;

const plain = (text: string) =>
  text.toLowerCase().replace(/[([].*$/, "").replace(/\b(ft|feat|featuring)\b.*$/, "").replace(/[^a-z0-9]/g, "");

/** A search's first hit can be a cover or a karaoke track, so both names must agree. */
function sameSong(a: { title: string; artist: string }, b: { title: string; artist: string }): boolean {
  const [aa, ba] = [plain(a.artist), plain(b.artist)];
  return !!aa && !!ba && plain(a.title) === plain(b.title) && (aa.includes(ba) || ba.includes(aa));
}

/** What 104.5 just played. Tap a cover to ask for it again. */
export function JustPlayed({ limit = 8 }: { limit?: number }) {
  const [songs, setSongs] = useState<SongHistoryEntry[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const load = () =>
      fetchSongHistory("WCCG", 30)
        .then(({ songs: rows }) => {
          if (!active) return;
          // The feed can list one song twice around a break.
          const seen = new Set<string>();
          setSongs(
            rows
              .filter((s) => {
                const key = `${s.title}|${s.artist}`.toLowerCase();
                return !seen.has(key) && !!seen.add(key);
              })
              .slice(0, limit),
          );
        })
        .catch(() => {});
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [limit]);

  async function again(song: SongHistoryEntry) {
    setBusy(song.id);
    setMessage("");
    // Match it to Apple's catalog so it counts on the public list.
    const match = await searchSongs(`${song.artist} ${song.title}`)
      .then((found) => found.find((f) => sameSong(f, song)))
      .catch(() => undefined);
    const result = await requestSong(
      match ?? { trackId: null, title: song.title, artist: song.artist, art: song.album_art },
    );
    setBusy(null);
    setMessage(requestMessage(result, song.title));
    if (result === "sent") void track("song_requested", { source: "just_played" });
  }

  if (songs.length === 0) return null;
  return (
    <section aria-labelledby="just-played">
      <h2 id="just-played" className="font-display text-3xl sm:text-4xl">Just played</h2>
      <p className="mt-1 text-muted-foreground">Tap a song to request it again.</p>
      <ul className="-mx-4 mt-5 flex snap-x scroll-pl-4 gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:scroll-pl-0 sm:px-0">
        {songs.map((song) => (
          <li key={song.id} className="w-36 shrink-0 snap-start sm:w-40">
            <button
              type="button"
              onClick={() => again(song)}
              disabled={busy !== null}
              aria-label={`Request ${song.title} by ${song.artist}`}
              className="group block w-full text-left focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#E6151B]"
            >
              <SongArt src={song.album_art} className="aspect-square w-full" />
              <span className="mt-2 line-clamp-2 block font-bold leading-snug">{song.title}</span>
              <span className="block truncate text-sm text-muted-foreground">{song.artist}</span>
              <span className="mt-1 block text-sm">
                {busy === song.id ? "Sending…" : (
                  <>
                    <time dateTime={song.played_at} className="text-muted-foreground">{formatTime(song.played_at)}</time>{" "}
                    <span className="font-bold underline-offset-4 group-hover:underline">Request</span>
                  </>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className={message ? "font-semibold" : ""}>{message}</p>
    </section>
  );
}
