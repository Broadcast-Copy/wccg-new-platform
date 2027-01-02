"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { SongArt } from "@/components/requests/song-art";
import {
  requestMessage,
  requestSong,
  searchSongs,
  type SongPick,
} from "@/lib/song-requests";
import { track } from "@/lib/analytics";

const FIELD =
  "h-12 w-full border-2 border-foreground/25 bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none";
const BUTTON =
  "inline-flex h-12 items-center justify-center bg-[#E6151B] px-6 text-base font-bold text-white hover:bg-[#c21016] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E6151B] disabled:opacity-60";

/** Find a song, say who's asking, send it to the studio. */
export function SongRequest({ onSent }: { onSent?: () => void }) {
  const id = useId();
  const [term, setTerm] = useState("");
  // Results remember their search, so old ones never show under new words.
  const [found, setFound] = useState<{ term: string; songs: SongPick[] | null } | null>(null);
  const [pick, setPick] = useState<SongPick | null>(null);
  const [typing, setTyping] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  const query = term.trim();
  const current = found?.term === query ? found : null;

  useEffect(() => {
    if (query.length < 2 || pick || typing) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      searchSongs(query, abort.signal)
        .then((songs) => setFound({ term: query, songs }))
        .catch(() => {
          if (!abort.signal.aborted) setFound({ term: query, songs: null });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, pick, typing]);

  function choose(song: SongPick) {
    setPick(song);
    setMessage("");
    requestAnimationFrame(() => nameRef.current?.focus());
  }

  function startOver() {
    setPick(null);
    setTyping(false);
    setTerm("");
    setNote("");
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!pick) return;
    setSending(true);
    const result = await requestSong(pick, { name, note });
    setSending(false);
    setMessage(requestMessage(result, pick.title || "That song"));
    if (result === "sent" || result === "already") startOver();
    if (result === "sent") {
      void track("song_requested", { source: "form" });
      onSent?.();
    }
  }

  return (
    <div>
      {!pick && (
        <>
          <label htmlFor={`${id}-song`} className="mb-2 block font-semibold">
            Song or artist
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <input
              id={`${id}-song`}
              type="search"
              autoComplete="off"
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
                setMessage("");
              }}
              className={`${FIELD} pl-10`}
            />
          </div>

          {query.length >= 2 && (
            <div className="mt-3">
              {!current && <p className="text-sm text-muted-foreground">Looking…</p>}
              {current?.songs && current.songs.length > 0 && (
                <ul className="divide-y divide-border border-y border-border">
                  {current.songs.map((song) => (
                    <li key={song.trackId}>
                      <button
                        type="button"
                        onClick={() => choose(song)}
                        className="flex w-full items-center gap-3 py-2 text-left hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-[#E6151B]"
                      >
                        <SongArt src={song.art} className="h-12 w-12" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{song.title}</span>
                          <span className="block truncate text-sm text-muted-foreground">{song.artist}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {current && (
                <p className="mt-3 text-sm text-muted-foreground">
                  {current.songs === null
                    ? "Song search isn't answering. "
                    : current.songs.length === 0
                      ? "Nothing by that name. "
                      : "Local artist, or not listed? "}
                  <button
                    type="button"
                    className="font-semibold text-foreground underline underline-offset-4"
                    onClick={() => {
                      setTyping(true);
                      choose({ trackId: null, title: query, artist: "", art: null });
                    }}
                  >
                    Type it in yourself
                  </button>
                </p>
              )}
            </div>
          )}
        </>
      )}

      {pick && (
        <form onSubmit={send} className="space-y-4">
          {typing ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block font-semibold">
                <span className="mb-2 block">Song</span>
                <input required maxLength={160} value={pick.title} onChange={(e) => setPick({ ...pick, title: e.target.value })} className={FIELD} />
              </label>
              <label className="block font-semibold">
                <span className="mb-2 block">Artist</span>
                <input required maxLength={160} value={pick.artist} onChange={(e) => setPick({ ...pick, artist: e.target.value })} className={FIELD} />
              </label>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <SongArt src={pick.art} className="h-20 w-20" />
              <div className="min-w-0">
                <p className="text-lg font-bold leading-tight">{pick.title}</p>
                <p className="text-muted-foreground">{pick.artist}</p>
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block font-semibold">
              <span className="mb-2 block">Your first name <span className="font-normal text-muted-foreground">(optional)</span></span>
              <input ref={nameRef} maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
            </label>
            <label className="block font-semibold">
              <span className="mb-2 block">Shout-out <span className="font-normal text-muted-foreground">(optional)</span></span>
              <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className={FIELD} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="submit" disabled={sending} className={BUTTON}>
              {sending ? "Sending…" : "Send request"}
            </button>
            <button type="button" onClick={startOver} className="font-semibold underline underline-offset-4">
              Pick a different song
            </button>
          </div>
        </form>
      )}
      <p role="status" aria-live="polite" className={message ? "mt-4 font-semibold" : ""}>{message}</p>
    </div>
  );
}
