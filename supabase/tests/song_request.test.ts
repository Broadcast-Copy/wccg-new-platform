// node --experimental-strip-types --test supabase/tests/song_request.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequestHandler, type Row, type Store } from "../functions/song-request/handler.ts";

function setup(apple: unknown = { kind: "song", trackId: 5, trackName: "F Word", trackCensoredName: "F**d", artistName: "Real Artist", artworkUrl100: "https://x/100x100bb.jpg" }) {
  const rows: Row[] = [];
  const store: Store = {
    recent: async (hash) => rows.filter((r) => r.requester_hash === hash),
    countFromNetwork: async (hash) => rows.filter((r) => r.network_hash === hash).length,
    save: async (row) => void rows.push(row),
  };
  const fakeFetch = (async () => Response.json({ results: apple ? [apple] : [] })) as unknown as typeof fetch;
  const handle = createRequestHandler(store, fakeFetch, "salt");
  const send = async (body: unknown) => {
    const res = await handle(new Request("https://x", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": "203.0.113.9" } }));
    return ((await res.json()) as { result: string }).result;
  };
  return { rows, send };
}

test("the saved title comes from Apple, not from the visitor", async () => {
  const { rows, send } = setup();
  assert.equal(await send({ trackId: 5, title: "forged words", artist: "nobody", device: "d", name: " Kay ", note: "hi" }), "sent");
  assert.equal(rows[0].title, "F**d");
  assert.equal(rows[0].artist, "Real Artist");
  assert.equal(rows[0].album_art, "https://x/300x300bb.jpg");
  assert.equal(rows[0].requester_name, "Kay");
  assert.ok(!JSON.stringify(rows).includes("203.0.113.9"));
});

test("a song Apple can't confirm is kept without an id, so it stays private", async () => {
  const { rows, send } = setup(null);
  assert.equal(await send({ trackId: 5, title: "Local Track", artist: "Local", device: "d" }), "sent");
  assert.equal(rows[0].track_id, null);
});

test("the same song once a day, and five songs an hour", async () => {
  const { send } = setup(null);
  const song = (title: string, device = "d") => send({ title, artist: "A", device });
  assert.equal(await song("1"), "sent");
  assert.equal(await song("1"), "already");
  for (const t of ["2", "3", "4", "5"]) assert.equal(await song(t), "sent");
  assert.equal(await song("6"), "limit");
});

test("one address cannot flood the list by changing devices", async () => {
  const { send } = setup(null);
  let last = "";
  for (let i = 0; i < 60; i++) last = await send({ title: `t${i}`, artist: "A", device: `d${i}` });
  assert.equal(last, "limit");
});

test("missing song or bad body", async () => {
  const { send } = setup(null);
  assert.equal(await send({ title: "x" }), "song");
  assert.equal(await send(null), "song");
});
