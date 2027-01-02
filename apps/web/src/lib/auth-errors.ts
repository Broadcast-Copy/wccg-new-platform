import type { AuthError } from "@supabase/supabase-js";

/**
 * Supabase answers 500 "Error sending ... email" when the station's mail server
 * refuses the message. The account is not created, and trying again cannot help,
 * so say that instead of showing the raw error.
 */
export function authErrorMessage(error: AuthError): string {
  if (/^Error sending .*email/i.test(error.message)) {
    return "We could not send your email, so this did not go through. The problem is on our side, not yours. Please call (910) 484-4932 and we will help you.";
  }
  return error.message;
}
