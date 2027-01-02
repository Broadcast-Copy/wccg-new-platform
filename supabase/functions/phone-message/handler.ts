// What the phone assistants tell the CRM. No Deno APIs, so Node can test it:
//   node --test supabase/tests/phone_message.test.ts
// Departments, client matching and notifications happen in the database
// (migration 133). Everything here is safe to repeat: ids come from the call.

import { createInbox, type Fetch, type InboxConfig, stableId } from "../_shared/station-inbox.ts";

export interface PhoneConfig extends InboxConfig {
  /** Shared with the phone agent. Empty = refuse everything. */
  agentKey: string;
  /** Empty until the upload form is live: requests are filed, nothing is texted. */
  songUploadUrl: string;
  sms: { accountSid: string; authToken: string; from: string } | null;
}

const KINDS = ["voicemail", "shoutout", "commercial", "song", "unfinished"] as const;
type Kind = (typeof KINDS)[number];
const LABEL: Record<Kind, string> = {
  voicemail: "Voicemail", shoutout: "Shoutout", commercial: "New advertising call",
  song: "Song upload request", unfinished: "Caller hung up early",
};

/** Ten-digit US numbers a text can go to; no 900/976 or foreign numbers. */
function textable(phone: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) && !/^900|^...976/.test(d) ? `+1${d}` : null;
}

async function sameKey(given: string, want: string): Promise<boolean> {
  if (!want) return false;
  return (await stableId(`phone-key:${given}`)) === (await stableId(`phone-key:${want}`));
}

export function createPhoneHandler(config: PhoneConfig, fetchFn: Fetch) {
  const inbox = createInbox(config, fetchFn);
  const db = async (path: string, init: RequestInit = {}) => {
    const res = await fetchFn(`${config.supabaseUrl}${path}`, {
      ...init,
      headers: {
        apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}`,
        "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal",
      },
    });
    if (!res.ok) throw new Error(`database refused ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res;
  };

  async function textSongLink(to: string): Promise<boolean> {
    const { sms, songUploadUrl } = config;
    if (!sms || !songUploadUrl) return false;
    const res = await fetchFn(`https://api.twilio.com/2010-04-01/Accounts/${sms.accountSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${sms.accountSid}:${sms.authToken}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: to, From: sms.from,
        Body: `WCCG 104.5 FM: here is the song upload link you asked for: ${songUploadUrl} Reply STOP to opt out.`,
      }).toString(),
    });
    if (!res.ok) console.error(`text not sent: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.ok;
  }

  async function save(input: Record<string, unknown>) {
    const text = (key: string, max = 500) => {
      const v = input[key];
      return typeof v === "string" ? v.trim().slice(0, max) || null : null;
    };
    const kind = KINDS.find((k) => k === input.kind);
    const line = input.line === "main" || input.line === "hotline" ? input.line : null;
    const callId = text("callId", 200);
    if (!kind || !line || !callId) return null;

    // A caller can leave more than one message of a kind in one call.
    const nth = typeof input.nth === "number" ? Math.round(input.nth) : 1;
    const id = await stableId(`phone:${callId}:${kind}:${nth}`);
    const caller = text("callerName"), business = text("business"), phone = text("callerPhone", 40);
    const summary = text("summary", 2000), transcript = text("transcript", 20000);
    const seconds = typeof input.audioSeconds === "number" && input.audioSeconds > 0 ? Math.round(input.audioSeconds) : null;
    const to = textable(phone);
    const texted = kind === "song" && input.textConsent === true && to !== null && (await textSongLink(to));

    const details = [
      ["Caller", caller], ["Business", business], ["Phone", phone], ["Email", text("email")],
      ["Asked for", text("askedFor")], ["Summary", summary], ["Said", transcript],
    ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");

    const clientId = kind === "commercial" ? await inbox.saveLead({
      id: await stableId(`wccg-phone:${callId}`),
      name: business ?? caller ?? `Phone lead ${phone ?? callId}`,
      company: business, contact_name: caller, contact_phone: phone, contact_email: text("email"),
      status: "lead", notes: `Source: phone line (${line})\n${details}`,
    }) : null;

    // merge-duplicates: a repeat updates the same row instead of failing.
    await db("/rest/v1/phone_messages?on_conflict=id", {
      method: "POST",
      body: JSON.stringify({
        id, call_id: callId, line, kind, department_id: text("department", 40), asked_for: text("askedFor"),
        ...(clientId ? { client_id: clientId } : {}),
        caller_name: caller ?? business, caller_phone: phone, summary, transcript,
        audio_path: seconds ? `${id}.wav` : null, audio_seconds: seconds,
        ok_to_air: input.okToAir === true, link_texted: texted,
      }),
    });

    let uploadUrl: string | null = null;
    if (seconds) {
      const res = await db(`/storage/v1/object/upload/sign/phone-audio/${id}.wav`, { method: "POST", body: "{}" });
      uploadUrl = `${config.supabaseUrl}/storage/v1${((await res.json()) as { url: string }).url}`;
    }
    if (kind !== "shoutout") {
      await inbox.sendEmail({
        key: `phone-message-${id}`,
        subject: `${LABEL[kind]}: ${business ?? caller ?? phone ?? "unknown caller"}`,
        text: `${details}\n\nListen and reply in the CRM phone inbox.`,
      });
    }
    return { ok: true, id, texted, uploadUrl };
  }

  return async function handle(req: Request): Promise<Response> {
    if (req.method !== "POST") return Response.json({ ok: false }, { status: 405 });
    if (!(await sameKey(req.headers.get("x-phone-key") ?? "", config.agentKey))) {
      return Response.json({ ok: false }, { status: 401 });
    }
    try {
      const body: unknown = await req.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) return Response.json({ ok: false }, { status: 400 });
      const input = body as Record<string, unknown>;
      if (input.action === "departments") {
        const res = await db("/rest/v1/phone_departments?select=id,name,transfer_number&order=sort");
        const rows = (await res.json()) as { id: string; name: string; transfer_number: string | null }[];
        return Response.json({ departments: rows.map((r) => ({ id: r.id, name: r.name, transferNumber: r.transfer_number })) });
      }
      const result = await save(input);
      return result ? Response.json(result) : Response.json({ ok: false }, { status: 400 });
    } catch (e) {
      console.error(e);
      return Response.json({ ok: false }, { status: 500 });
    }
  };
}
