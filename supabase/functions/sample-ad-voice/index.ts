import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * sample-ad-voice: the announcer for the Sample Ads page.
 *
 * Reads a script with one of the ElevenLabs voices chosen for WCCG. Every
 * call spends plan credits, so it is staff only, limited to these voices and
 * to short scripts.
 *
 * Needs the ELEVENLABS_API_KEY secret, from a paid plan: ElevenLabs does not
 * serve library voices over its API, or license commercial use, on the free one.
 */

// Keep these keys in step with VOICES on the Sample Ads page.
const VOICES: Record<string, string> = {
  jt: "eaUXKVZd3BRhTu96qilZ",
  dan: "1cuDPO8sIMatoOE4Z2Zv",
  tpt: "333PlSIJOTOkUqAeLC73",
  nelle: "kIJG9xBx8890KFEQwv0n",
  mia: "zMpLkQsoxcWvAn6fKm5M",
};
const MAX_CHARS = 900;
// Delivery direction for the voice model. It is not read aloud.
const DIRECTION = "[relaxed, upbeat, talking to a friend] ";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

function b64(bytes: Uint8Array): string {
  let bin = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(bin);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user }, error: uErr } = await userClient.auth.getUser();
    if (uErr || !user) return json({ error: "Not authenticated" }, 401);
    const { data: staff } = await userClient.rpc("is_staff");
    if (staff !== true) return json({ error: "Staff only" }, 403);

    const key = Deno.env.get("ELEVENLABS_API_KEY");
    if (!key) return json({ error: "The voices are not switched on yet." }, 503);

    const body = await req.json().catch(() => ({}));
    // Square brackets are delivery directions to the voice model, so typed ones are dropped.
    const text = (body.text ?? "").toString().replace(/[[\]]/g, "").trim();
    const name = (body.voice ?? "").toString();
    const voiceId = Object.hasOwn(VOICES, name) ? VOICES[name] : undefined;
    const speed = Number(body.speed ?? 1);
    if (!text) return json({ error: "Missing script text" }, 400);
    if (text.length > MAX_CHARS) return json({ error: `Script too long (max ${MAX_CHARS} characters).` }, 400);
    if (!voiceId) return json({ error: "Invalid voice" }, 400);
    if (!(speed >= 0.9 && speed <= 1.2)) return json({ error: "Invalid speed" }, 400);

    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ text: DIRECTION + text, model_id: "eleven_v4", voice_settings: { speed } }),
    });
    if (!res.ok) {
      const detail = await res.text();
      console.error("elevenlabs", res.status, detail.slice(0, 500));
      if (detail.includes("quota_exceeded")) return json({ error: "This month's voice credits are used up." }, 402);
      return json({ error: "The voice service did not answer. Wait a minute and try again." }, 502);
    }
    const audio = new Uint8Array(await res.arrayBuffer());
    if (audio.length < 1000) return json({ error: "No audio produced" }, 502);
    return json({ audio_b64: b64(audio), mime: "audio/mpeg", characters: text.length });
  } catch (e) {
    console.error("sample-ad-voice", e);
    return json({ error: "Something went wrong making the voice." }, 500);
  }
});
