import type { SupabaseClient } from "@supabase/supabase-js";

/** Shared by the artist pages (/artists) and the staff page (/my/admin/music).
 *  Every rule is enforced by the database: migration 131. */

export type SongStatus = "new" | "reviewed" | "accepted" | "declined";
export interface Song {
  id: string; artist_name: string; song_title: string; status: SongStatus; already_airing: boolean;
  artist_note: string | null; cover_path: string | null; sent_at: string; linked: boolean;
  plays: number; plays_7: number; plays_30: number;
  last_on: string | null; last_at: string | null; recent_days: string[];
}
export interface Play { aired_on: string; aired_at: string; seconds: number | null }
export interface Cover { first_day: string | null; last_day: string | null }

export const GENRES = ["Hip hop", "R&B", "Soul", "Gospel", "Afrobeats", "Reggae or dancehall", "Pop", "Other"];
export const AUDIO_TYPES = ".mp3,.wav,.flac,audio/mpeg,audio/wav,audio/flac";
export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";
const MB = 1024 * 1024;

/** Where a song stands, in the words the artist reads. */
export function songState(s: Song): string {
  if (s.linked) return s.plays > 0 ? "On the air" : "In the music library, no plays yet";
  if (s.status === "declined") return "Not added";
  if (s.status === "accepted") return "Accepted, being added to the music library";
  if (s.already_airing) return "Waiting for the station to match it to the music library";
  return s.status === "reviewed" ? "Heard by the station" : "Waiting for the station to listen";
}

const at = (iso: string) => new Date(`${iso}T12:00:00`);
export const longDay = (iso: string) => at(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
export const shortDay = (iso: string) => at(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
/** What the stereo display reads for a song's latest play. */
export const lastPlay = (day: string, time: string) =>
  `LAST PLAY ${at(day).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${clock(time)}`.toUpperCase();
/** "16:12:05" → "4:12 PM" */
export function clock(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export function addDays(iso: string, n: number): string {
  const d = at(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

/** Every play in the range. The API returns at most 1,000 rows a call, so read on. */
export async function fetchPlays(supabase: SupabaseClient, songId: string, from: string, to: string): Promise<Play[]> {
  const size = 1000;
  const all: Play[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await supabase
      .rpc("artist_song_plays", { p_submission: songId, p_from: from, p_to: to }).range(start, start + size - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Play[];
    all.push(...rows);
    if (rows.length < size) return all;
  }
}

export async function fetchCover(supabase: SupabaseClient): Promise<Cover> {
  const { data, error } = await supabase.rpc("artist_plays_cover");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Cover[])[0] ?? { first_day: null, last_day: null };
}

/** Days in the range when the station's record of what aired has holes. */
export async function fetchGapDays(supabase: SupabaseClient, from: string, to: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("artist_gap_days", { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  return (data ?? []) as string[];
}

/** Links to private files, good for an hour. Files that cannot be read are left out. */
export async function signFiles(supabase: SupabaseClient, paths: (string | null)[]): Promise<Map<string, string>> {
  const wanted = paths.filter((p): p is string => !!p);
  if (!wanted.length) return new Map();
  const { data } = await supabase.storage.from("artist-music").createSignedUrls(wanted, 3600);
  return new Map((data ?? []).flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl] as const] : [])));
}

/** Puts one file in the artist's private folder and returns its path. */
export async function uploadMusicFile(supabase: SupabaseClient, userId: string, file: File, kind: "audio" | "cover"): Promise<string> {
  const limit = kind === "audio" ? 100 : 10;
  if (file.size > limit * MB) throw new Error(`${file.name} is larger than ${limit} MB.`);
  const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100)}`;
  const { error } = await supabase.storage.from("artist-music").upload(path, file, { contentType: file.type || undefined });
  if (error) throw new Error(`${file.name} did not upload: ${error.message}`);
  return path;
}

/** One line per play, for a booking agent, a distributor or a royalty claim. */
export function playsCsv(song: Pick<Song, "artist_name" | "song_title">, plays: Play[]): string {
  // A leading = + - @ would run as a formula in a spreadsheet.
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const rows = plays.map((p) => [song.artist_name, song.song_title, "WCCG 104.5 FM, Fayetteville NC", p.aired_on, clock(p.aired_at), p.seconds === null ? "" : String(p.seconds)]);
  return [["Artist", "Song", "Station", "Date", "Time (Eastern)", "Seconds played"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
