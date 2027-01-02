import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { FEED_URL, parseLibrary } from "./parse.ts";

// community-events-sync (deploy with verify_jwt=false). Reads the public
// library's own calendar feed. It is NOT scheduled, and it does nothing unless
// community_news_sources has a 'library' row (see migration 127). It takes no
// input, and a feed read in the last 30 minutes is skipped, so an outside
// caller can neither change what is stored nor hammer the library.
// Rows with source 'organizer' are never touched here.

const MIN_GAP_MS = 30 * 60_000;

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

async function sync(): Promise<string> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - MIN_GAP_MS).toISOString();
  const claimed = must(
    await admin.from("community_news_sources")
      .update({ last_checked_at: now.toISOString() })
      .eq("source", "library")
      .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`)
      .select("source"),
  );
  if (!claimed?.length) return "skipped";

  try {
    const res = await fetch(FEED_URL, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; community-news-reader)" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = parseLibrary(await res.text());
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
    const stored = must(
      await admin.from("community_events").select("external_id,status")
        .eq("source", "library").gte("starts_on", today).limit(1000),
    ) ?? [];
    const visible = stored.filter((s) => s.status === "visible").length;
    // A sudden collapse means the feed broke, not that the library cancelled everything.
    if (items.length === 0 || items.length < visible / 2) {
      throw new Error(`feed has ${items.length} events, expected about ${visible}`);
    }

    must(
      await admin.from("community_events").upsert(
        items.map((i) => ({ source: "library", organizer: "Cumberland County Public Library", category: "library", ...i })),
        { onConflict: "source,external_id" },
      ),
    );
    // Gone from the feed = cancelled. Staff-hidden events stay hidden.
    const live = new Set(items.map((i) => i.external_id));
    const setStatus = async (ids: string[], status: string) => {
      for (let i = 0; i < ids.length; i += 100) {
        must(
          await admin.from("community_events").update({ status })
            .eq("source", "library").in("external_id", ids.slice(i, i + 100)),
        );
      }
    };
    const gone = stored.filter((s) => s.status === "visible" && !live.has(s.external_id)).map((s) => s.external_id);
    const back = stored.filter((s) => s.status === "withdrawn" && live.has(s.external_id)).map((s) => s.external_id);
    await setStatus(gone, "withdrawn");
    await setStatus(back, "visible");
    must(
      await admin.from("community_news_sources")
        .update({ last_ok_at: new Date().toISOString(), last_error: null })
        .eq("source", "library"),
    );
    return `ok: ${items.length} read, ${gone.length} withdrawn`;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await admin.from("community_news_sources").update({ last_error: message.slice(0, 300) }).eq("source", "library");
    return `failed: ${message}`;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  return Response.json({ library: await sync() });
});
