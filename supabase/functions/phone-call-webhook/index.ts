import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createInbox, inboxConfig } from "../_shared/station-inbox.ts";
import { handleCall, verifySignature } from "./call.ts";

/**
 * phone-call-webhook  (verify_jwt=false; ElevenLabs HMAC signature required)
 *
 * ElevenLabs posts here after each call to the station's automated phone line.
 * Advertising calls become a CRM lead and a deal, plus an email. Every other real
 * call is emailed as a message.
 *
 * Any failure answers 500 so ElevenLabs delivers the call again (retries must be
 * switched on for the webhook). Repeats are safe, see ../_shared/station-inbox.ts,
 * which also lists the email secrets.
 *
 * Also needs PHONE_WEBHOOK_SECRET, shown once when the ElevenLabs webhook is created.
 */

const inbox = createInbox(inboxConfig(Deno.env), fetch);

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return Response.json({ ok: false }, { status: 405 });
  const raw = await req.text();
  const secret = Deno.env.get("PHONE_WEBHOOK_SECRET") ?? "";
  if (!(await verifySignature(raw, req.headers.get("elevenlabs-signature"), secret, Date.now() / 1000))) {
    return Response.json({ ok: false }, { status: 401 });
  }
  try {
    return Response.json({ ok: true, result: await handleCall(JSON.parse(raw), inbox) });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false }, { status: 500 });
  }
});
