import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { type Email, handleCall, type Lead, verifySignature } from "./call.ts";

/**
 * phone-call-webhook  (verify_jwt=false; ElevenLabs HMAC signature required)
 *
 * ElevenLabs posts here after each call to the station's automated phone line.
 * Advertising calls become a crm_clients row with status 'lead' (shown at
 * /my/sales/crm) and an email. Every other real call is emailed as a message.
 *
 * Any failure answers 500 so ElevenLabs delivers the call again (retries must be
 * switched on for the webhook). Repeats are safe: the lead id comes from the call
 * id, and Resend drops a repeated Idempotency-Key.
 *
 * Required project secrets:
 *   PHONE_WEBHOOK_SECRET   (shown once when the ElevenLabs webhook is created)
 *   RESEND_API_KEY
 * Optional:
 *   PHONE_NOTIFY_EMAIL     (default wccg1045fm@gmail.com)
 *   PHONE_NOTIFY_FROM      (default "WCCG Phone Line <onboarding@resend.dev>")
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function saveLead(lead: Lead): Promise<void> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/crm_clients?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates,return=minimal",
    },
    body: JSON.stringify(lead),
  });
  if (!res.ok) throw new Error(`lead not saved: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

async function sendEmail(email: Email): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY") ?? ""}`,
      "Content-Type": "application/json",
      "Idempotency-Key": email.key,
    },
    body: JSON.stringify({
      from: Deno.env.get("PHONE_NOTIFY_FROM") ?? "WCCG Phone Line <onboarding@resend.dev>",
      to: [Deno.env.get("PHONE_NOTIFY_EMAIL") ?? "wccg1045fm@gmail.com"],
      subject: email.subject,
      text: email.text,
    }),
  });
  if (!res.ok) throw new Error(`email not sent: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  const raw = await req.text();
  const secret = Deno.env.get("PHONE_WEBHOOK_SECRET") ?? "";
  if (!(await verifySignature(raw, req.headers.get("elevenlabs-signature"), secret, Date.now() / 1000))) {
    return json({ ok: false, reason: "bad signature" }, 401);
  }
  try {
    return json({ ok: true, result: await handleCall(JSON.parse(raw), { saveLead, sendEmail }) }, 200);
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
});

function json(obj: unknown, status: number): Response {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
}
