import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { inboxConfig } from "../_shared/station-inbox.ts";
import { createContactHandler } from "./handler.ts";

/**
 * contact-form  (verify_jwt=false; public, called by /contact and /creators/upload-music)
 *
 * Emails every submission to the station. Advertiser inquiries also become a CRM
 * lead and a deal, and songs are kept in music_submissions. Answers an error when nothing was delivered, so the page can
 * say so. Secrets: see ../_shared/station-inbox.ts.
 */
Deno.serve(createContactHandler(inboxConfig(Deno.env), fetch));
