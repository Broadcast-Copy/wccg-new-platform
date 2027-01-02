import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { inboxConfig } from "../_shared/station-inbox.ts";
import { createPhoneHandler } from "./handler.ts";

/**
 * phone-message  (verify_jwt=false; the x-phone-key header is checked instead)
 *
 * The phone agent (services/phone-agent) posts here during and after each call.
 *
 * Secrets, besides the email ones in ../_shared/station-inbox.ts:
 *   PHONE_AGENT_KEY       required, the same long random value as in the agent
 *   SONG_UPLOAD_URL       set once the song upload page is live
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM   set once texting is approved
 */
const env = (name: string) => Deno.env.get(name) ?? "";
const sms = { accountSid: env("TWILIO_ACCOUNT_SID"), authToken: env("TWILIO_AUTH_TOKEN"), from: env("TWILIO_FROM") };

Deno.serve(createPhoneHandler({
  ...inboxConfig(Deno.env),
  agentKey: env("PHONE_AGENT_KEY"),
  songUploadUrl: env("SONG_UPLOAD_URL"),
  sms: sms.accountSid && sms.authToken && sms.from ? sms : null,
}, fetch));
