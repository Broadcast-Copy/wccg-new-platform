const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const HOURLY_LIMIT = 5;
// Phones on one network share an address, so this ceiling is higher.
const HOURLY_NETWORK_LIMIT = 40;

export interface Song {
  track_id: number | null;
  title: string;
  artist: string;
  album_art: string | null;
}
export interface Row extends Song {
  requester_name: string | null;
  note: string | null;
  requester_hash: string;
  network_hash: string;
}
export interface Store {
  recent(hash: string, since: string): Promise<Pick<Song, "track_id" | "title" | "artist">[]>;
  countFromNetwork(networkHash: string, since: string): Promise<number>;
  save(row: Row): Promise<void>;
}
type Result = "sent" | "already" | "limit" | "song" | "error";

const reply = (result: Result, status: number) =>
  Response.json({ result }, { status, headers: CORS });

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

async function sha256(input: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The song as Apple lists it, or null when it can't be confirmed. */
async function lookUp(id: number, fetchFn: typeof fetch): Promise<Song | null> {
  try {
    const res = await fetchFn(`https://itunes.apple.com/lookup?id=${id}&entity=song`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const hit = (await res.json())?.results?.[0];
    if (hit?.kind !== "song" || hit.trackId !== id) return null;
    return {
      track_id: id,
      title: text(hit.trackCensoredName ?? hit.trackName, 160),
      artist: text(hit.artistName, 160),
      album_art: text(hit.artworkUrl100, 400).replace("100x100bb", "300x300bb") || null,
    };
  } catch {
    return null;
  }
}

export function createRequestHandler(store: Store, fetchFn: typeof fetch, salt: string) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return reply("error", 405);

    let body: Record<string, unknown>;
    try {
      const raw = await req.text();
      if (raw.length > 4000) return reply("error", 413);
      body = JSON.parse(raw) ?? {};
    } catch {
      return reply("error", 400);
    }

    const id = Number(body.trackId);
    const typed: Song = {
      track_id: null,
      title: text(body.title, 160),
      artist: text(body.artist, 160),
      album_art: null,
    };
    const song = Number.isSafeInteger(id) && id > 0 ? (await lookUp(id, fetchFn)) ?? typed : typed;
    if (!song.title || !song.artist) return reply("song", 400);

    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
    const hash = await sha256(`${salt}:${ip}:${text(body.device, 64)}`);
    const networkHash = await sha256(`${salt}:${ip}`);

    try {
      const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
      const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
      const [today, lastHour, network] = await Promise.all([
        store.recent(hash, dayAgo),
        store.recent(hash, hourAgo),
        ip ? store.countFromNetwork(networkHash, hourAgo) : 0,
      ]);
      const same = (r: Pick<Song, "track_id" | "title" | "artist">) =>
        song.track_id !== null
          ? r.track_id === song.track_id
          : r.title.toLowerCase() === song.title.toLowerCase() &&
            r.artist.toLowerCase() === song.artist.toLowerCase();
      if (today.some(same)) return reply("already", 200);
      if (lastHour.length >= HOURLY_LIMIT || network >= HOURLY_NETWORK_LIMIT) return reply("limit", 429);

      await store.save({
        ...song,
        requester_name: text(body.name, 40) || null,
        note: text(body.note, 200) || null,
        requester_hash: hash,
        network_hash: networkHash,
      });
      return reply("sent", 200);
    } catch (err) {
      console.error(err);
      return reply("error", 502);
    }
  };
}
