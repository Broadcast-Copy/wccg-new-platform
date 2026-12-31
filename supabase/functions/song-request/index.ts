import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRequestHandler, type Store } from "./handler.ts";

/**
 * song-request  (verify_jwt=false; public, called by /requests and the homepage)
 *
 * Saves a listener's song request. The title and artist come from Apple's
 * catalog, looked up here by id, so the public list cannot carry a visitor's
 * own words. Songs Apple doesn't have are saved for staff only.
 */
const url = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(url, key);

const store: Store = {
  async recent(hash, since) {
    const { data, error } = await db.from("song_requests")
      .select("track_id,title,artist").eq("requester_hash", hash).gte("created_at", since);
    if (error) throw error;
    return data;
  },
  async countFromNetwork(networkHash, since) {
    const { count, error } = await db.from("song_requests")
      .select("id", { count: "exact", head: true }).eq("network_hash", networkHash).gte("created_at", since);
    if (error) throw error;
    return count ?? 0;
  },
  async save(row) {
    const { error } = await db.from("song_requests").insert(row);
    if (error) throw error;
  },
};

Deno.serve(createRequestHandler(store, fetch, key));
