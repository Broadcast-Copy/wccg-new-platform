// What to do with a finished phone call. No Deno APIs here, so Node can test it:
//   node --test supabase/tests/phone_call_webhook.test.ts

const MAX_AGE_SECS = 30 * 60; // same window as ElevenLabs' own SDK

const hex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** Checks the `ElevenLabs-Signature: t=<unix secs>,v0=<hmac>` header over the raw body. */
export async function verifySignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSecs: number,
): Promise<boolean> {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2) ?? "";
  const given = parts.find((p) => p.startsWith("v0="))?.slice(3) ?? "";
  if (!/^\d+$/.test(t) || !given || Math.abs(nowSecs - Number(t)) > MAX_AGE_SECS) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const want = hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${rawBody}`)));
  let diff = want.length ^ given.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
  return diff === 0;
}

export interface Lead {
  id: string;
  name: string;
  company: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  status: "lead";
  notes: string;
}
export interface Email { key: string; subject: string; text: string }
export interface Deps {
  /** Must do nothing when a lead with this id already exists. */
  saveLead(lead: Lead): Promise<void>;
  /** Must send at most once per key. */
  sendEmail(email: Email): Promise<void>;
}

// deno-lint-ignore no-explicit-any
type Json = any;

/** The same call always gets the same lead id, so a repeated delivery cannot add a second lead. */
async function leadId(conversationId: string): Promise<string> {
  const h = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`wccg-phone:${conversationId}`)));
  const variant = ((parseInt(h[16], 16) & 3) | 8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function handleCall(event: Json, deps: Deps): Promise<"lead" | "message" | "ignored"> {
  const data = event?.data;
  if (event?.type !== "post_call_transcription" || !data?.conversation_id) return "ignored";
  // Practice calls from a browser carry no phone_call block; keep them out of the lead list.
  if (!data.metadata?.phone_call) return "ignored";

  const results = data.analysis?.data_collection_results ?? {};
  const field = (id: string): string | null => {
    const v = results[id]?.value;
    if (v === null || v === undefined) return null;
    return String(v).replace(/\s+/g, " ").trim().slice(0, 500) || null;
  };

  const type = field("call_type");
  if (type === "spam") return "ignored";

  const caller = field("caller_name");
  const business = field("business_name");
  const callerId = data.metadata.phone_call.external_number ?? null;
  const phone = field("callback_number") ?? callerId;
  const urgent = field("urgent") === "true";
  const isLead = type === "advertising";

  const details = [
    ["Caller", caller],
    ["Business", business],
    ["Call back", phone],
    ["Called from", callerId],
    ["Email", field("email")],
    ["About", field("interest")],
    ["Wants to start", field("start_timing")],
    ["Best time", field("best_time")],
    ["Summary", data.analysis?.transcript_summary ?? null],
    ["Call ID", data.conversation_id],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");

  if (isLead) {
    await deps.saveLead({
      id: await leadId(data.conversation_id),
      name: business ?? caller ?? `Phone lead ${phone ?? data.conversation_id}`,
      company: business,
      contact_name: caller,
      contact_phone: phone,
      contact_email: field("email"),
      status: "lead",
      notes: `From the automated phone line\n${details}`,
    });
  }

  const who = business ?? caller ?? phone ?? "unknown caller";
  const kind = isLead ? "New advertising call" : `Phone message (${(type ?? "unsorted").replace(/_/g, " ")})`;
  await deps.sendEmail({
    key: `phone-call-${data.conversation_id}`,
    subject: `${urgent ? "URGENT: " : ""}${kind}: ${who}`,
    text: details,
  });
  return isLead ? "lead" : "message";
}
