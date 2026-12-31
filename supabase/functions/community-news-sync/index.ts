import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { findWithdrawn, SOURCES, type SourceKey } from "./parse.ts";

// community-news-sync (deploy with verify_jwt=false; called by pg_cron, see
// migration 124). Reads each official news page and records its headlines.
// It takes no input, and a source read in the last 4 minutes is skipped, so an
// outside caller can neither change what is stored nor hammer the sources.
// Each source is independent: one that fails keeps its posts and records why.

const MIN_GAP_MS = 4 * 60_000;

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

async function syncSource(key: SourceKey): Promise<string> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - MIN_GAP_MS).toISOString();
  const claimed = must(
    await admin.from("community_news_sources")
      .update({ last_checked_at: now.toISOString() })
      .eq("source", key)
      .or(`last_checked_at.is.null,last_checked_at.lt.${cutoff}`)
      .select("source"),
  );
  if (!claimed?.length) return "skipped";

  try {
    const { feedUrl, parse, emptyIsNormal } = SOURCES[key];
    const res = await fetch(feedUrl, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; community-news-reader)" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.text();
    const items = parse(body);
    // An empty list usually means the page changed shape, not that the news was deleted.
    if (items.length === 0 && !emptyIsNormal?.(body)) throw new Error("no posts found on the page");

    if (items.length) {
      must(
        await admin.from("community_news").upsert(
          items.map((i) => ({ source: key, ...i })),
          { onConflict: "source,external_id" },
        ),
      );
    }
    // Back on the official page after being withdrawn. Staff-hidden stays hidden.
    must(
      await admin.from("community_news").update({ status: "visible" })
        .eq("source", key).eq("status", "withdrawn")
        .in("external_id", items.map((i) => i.external_id)),
    );
    const stored = must(
      await admin.from("community_news").select("external_id,published_on")
        .eq("source", key).eq("status", "visible")
        .order("published_on", { ascending: false }).limit(200),
    ) ?? [];
    const gone = findWithdrawn(items, stored);
    if (gone.length) {
      must(
        await admin.from("community_news").update({ status: "withdrawn" })
          .eq("source", key).in("external_id", gone),
      );
    }
    must(
      await admin.from("community_news_sources")
        .update({ last_ok_at: new Date().toISOString(), last_error: null })
        .eq("source", key),
    );
    return `ok: ${items.length} read, ${gone.length} withdrawn`;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await admin.from("community_news_sources").update({ last_error: message.slice(0, 300) }).eq("source", key);
    return `failed: ${message}`;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const keys = Object.keys(SOURCES) as SourceKey[];
  const results = await Promise.all(keys.map(syncSource));
  return Response.json(Object.fromEntries(keys.map((k, i) => [k, results[i]])));
});
