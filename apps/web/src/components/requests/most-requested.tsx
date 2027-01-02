"use client";

import { useEffect, useState } from "react";
import { SongArt } from "@/components/requests/song-art";
import {
  fetchMostRequested,
  requestMessage,
  requestSong,
  type RequestedSong,
} from "@/lib/song-requests";
import { track } from "@/lib/analytics";

/** The week's requests, one count per listener. Says so when there are none. */
export function MostRequested({ limit = 10, refreshKey = 0 }: { limit?: number; refreshKey?: number }) {
  const [songs, setSongs] = useState<RequestedSong[] | null>(null);
  const [message, setMessage] = useState("");
  const [asked, setAsked] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    let active = true;
    fetchMostRequested(limit)
      .then((rows) => active && setSongs(rows))
      .catch(() => active && setSongs([]));
    return () => {
      active = false;
    };
  }, [limit, refreshKey]);

  async function second(song: RequestedSong) {
    const result = await requestSong({
      trackId: song.track_id,
      title: song.title,
      artist: song.artist,
      art: song.album_art,
    });
    setMessage(requestMessage(result, song.title));
    if (result !== "sent" && result !== "already") return;
    setAsked((prev) => new Set(prev).add(song.track_id));
    if (result === "sent") {
      void track("song_requested", { source: "most_requested" });
      setSongs((rows) =>
        rows?.map((r) => (r.track_id === song.track_id ? { ...r, requests: r.requests + 1 } : r)) ?? rows,
      );
    }
  }

  if (songs === null) return <p className="text-muted-foreground">Loading this week&apos;s requests…</p>;
  if (songs.length === 0) {
    return <p className="text-muted-foreground">Nobody has asked for anything yet this week. Yours can be first.</p>;
  }
  return (
    <>
      <ol className="divide-y divide-border border-y border-border">
        {songs.map((song, i) => (
          <li key={song.track_id} className="flex items-center gap-3 py-2.5">
            <span className="w-7 shrink-0 text-center font-display text-2xl tabular-nums">{i + 1}</span>
            <SongArt src={song.album_art} className="h-12 w-12" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{song.title}</span>
              <span className="block truncate text-sm text-muted-foreground">{song.artist}</span>
              <span className="block text-sm">{song.requests} {song.requests === 1 ? "request" : "requests"}</span>
            </span>
            <button
              type="button"
              disabled={asked.has(song.track_id)}
              onClick={() => second(song)}
              aria-label={`Request ${song.title} too`}
              className="h-10 shrink-0 border-2 border-foreground/25 px-3 text-sm font-bold hover:border-foreground disabled:opacity-60"
            >
              {asked.has(song.track_id) ? "Requested" : "Me too"}
            </button>
          </li>
        ))}
      </ol>
      <p role="status" aria-live="polite" className={message ? "mt-3 text-sm font-semibold" : ""}>{message}</p>
    </>
  );
}
