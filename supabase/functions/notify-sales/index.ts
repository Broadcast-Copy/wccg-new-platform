import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { inboxConfig } from "../_shared/station-inbox.ts";
import { createNotifyHandler } from "./handler.ts";

/**
 * notify-sales  (verify_jwt=false; called by the database through pg_net)
 *
 * Emails the station's own inbox. Secrets: see ../_shared/station-inbox.ts.
 */
Deno.serve(createNotifyHandler(inboxConfig(Deno.env), fetch));
