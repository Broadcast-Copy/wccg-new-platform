import { createInbox, type Fetch, type InboxConfig, stableId } from "../_shared/station-inbox.ts";
import { parseSubmission } from "./forms.ts";

const MAX_CHARS = 20_000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (ok: boolean, status: number) => Response.json({ ok }, { status, headers: CORS });

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createContactHandler(config: InboxConfig, fetchFn: Fetch) {
  const inbox = createInbox(config, fetchFn);

  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return reply(false, 405);
    const raw = await req.text();
    if (raw.length > MAX_CHARS) return reply(false, 413);
    const sub = parseSubmission(parseJson(raw));
    if (!sub) return reply(false, 400);

    const id = await stableId(`contact-form:${sub.form}:${sub.text}`);
    const deliveries = [
      inbox.sendEmail({
        key: `contact-form-${id}`,
        subject: `${sub.title}: ${sub.who}`,
        text: `${sub.text}\n\nSent from the website. Reply to this email to answer.`,
        replyTo: sub.email,
      }),
    ];
    if (sub.form === "advertiser") {
      const v = sub.values;
      deliveries.push(inbox.saveLead({
        id,
        name: sub.who,
        company: v["biz-name"] ?? null,
        contact_name: v["contact-name"] ?? null,
        contact_phone: v["adv-phone"] ?? null,
        contact_email: sub.email,
        status: "lead",
        notes: `Source: website contact form\n${sub.text}`,
      }));
    }

    if (sub.form === "music" || sub.form === "upload-music") {
      const v = sub.values;
      deliveries.push(inbox.saveSong({
        id,
        source: sub.form === "music" ? "contact" : "upload-music",
        artist_name: v["artist-name"],
        legal_name: v["legal-name"] ?? null,
        email: sub.email,
        phone: v.phone ?? null,
        city: v.city ?? null,
        state: v.state ?? null,
        links: v["social-links"] ?? null,
        song_title: v["song-title"],
        genre: v.genre ?? null,
        version: v.version ?? null,
        music_link: v["music-link"],
        notes: v["song-desc"] ?? null,
      }));
    }

    // One copy reaching the station is enough to tell the visitor it arrived.
    const results = await Promise.allSettled(deliveries);
    for (const r of results) if (r.status === "rejected") console.error(r.reason);
    return results.some((r) => r.status === "fulfilled") ? reply(true, 200) : reply(false, 502);
  };
}
