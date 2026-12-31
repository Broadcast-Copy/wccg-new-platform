import { createClient } from "@/lib/supabase/client";
import { getDeviceId } from "@/lib/device-id";

export interface SongPick {
  /** Apple Music song id; null when the listener typed a song Apple doesn't have. */
  trackId: number | null;
  title: string;
  artist: string;
  art: string | null;
}

export interface RequestedSong {
  track_id: number;
  title: string;
  artist: string;
  album_art: string | null;
  requests: number;
}

export type RequestResult = "sent" | "already" | "limit" | "song" | "error";

interface AppleSong {
  trackId: number;
  trackName: string;
  trackCensoredName?: string;
  artistName: string;
  artworkUrl100?: string;
}

/** Songs matching what the listener typed. Versions of one song collapse into the first. */
export async function searchSongs(term: string, signal?: AbortSignal): Promise<SongPick[]> {
  const query = new URLSearchParams({
    term: term.slice(0, 100),
    media: "music",
    entity: "song",
    country: "US",
    limit: "15",
  });
  const res = await fetch(`https://itunes.apple.com/search?${query}`, { signal });
  if (!res.ok) throw new Error(`Song search answered ${res.status}`);
  const { results } = (await res.json()) as { results: AppleSong[] };
  const seen = new Set<string>();
  const songs: SongPick[] = [];
  for (const r of results) {
    const title = r.trackCensoredName ?? r.trackName;
    const key = `${title}|${r.artistName}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    songs.push({
      trackId: r.trackId,
      title,
      artist: r.artistName,
      art: r.artworkUrl100?.replace("100x100bb", "300x300bb") ?? null,
    });
  }
  return songs.slice(0, 6);
}

export async function requestSong(
  song: SongPick,
  extra: { name?: string; note?: string } = {},
): Promise<RequestResult> {
  const { data, error } = await createClient().functions.invoke("song-request", {
    body: {
      trackId: song.trackId,
      title: song.title,
      artist: song.artist,
      name: extra.name,
      note: extra.note,
      device: getDeviceId(),
    },
  });
  if (!error) return (data as { result: RequestResult }).result;
  // Non-2xx answers still say why.
  const response = (error as { context?: unknown }).context;
  if (response instanceof Response) {
    const body = (await response.json().catch(() => null)) as { result?: RequestResult } | null;
    return body?.result ?? "error";
  }
  return "error";
}

export async function fetchMostRequested(limit = 10): Promise<RequestedSong[]> {
  const { data, error } = await createClient().rpc("most_requested_songs", {
    p_days: 7,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as RequestedSong[];
}

export function requestMessage(result: RequestResult, title: string): string {
  switch (result) {
    case "sent":
      return `${title} is in. The studio has your request.`;
    case "already":
      return `You already asked for ${title} today. Pick another one.`;
    case "limit":
      return "That's five in an hour. Come back in a bit for more.";
    case "song":
      return "Add both the song and the artist, then send it again.";
    case "error":
      return "Your request didn't go through. Check your connection and try again.";
  }
}
