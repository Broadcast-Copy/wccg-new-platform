// Where inquiries from outside land: the CRM (crm_clients + sales_deals) and the
// station's mailbox. Used by phone-call-webhook and contact-form. No Deno APIs,
// so Node can test it: node --test supabase/tests/contact_form.test.ts
//
// Every write is safe to repeat: ids are derived from the inquiry, existing rows
// are left alone, and Resend drops a repeated Idempotency-Key.

export interface InboxConfig {
  supabaseUrl: string;
  serviceKey: string;
  resendKey: string;
  notifyEmail: string;
  notifyFrom: string;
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

/** A row of public.music_submissions (migration 125). */
export interface Song {
  id: string;
  source: "contact" | "upload-music";
  artist_name: string;
  legal_name: string | null;
  email: string;
  phone: string | null;
  city: string | null;
  state: string | null;
  links: string | null;
  song_title: string;
  genre: string | null;
  version: string | null;
  music_link: string;
  notes: string | null;
}

export interface Email {
  key: string;
  subject: string;
  text: string;
  replyTo?: string;
}

interface ClientRow {
  id: string;
  name: string | null;
  company: string | null;
  contact_phone: string | null;
  contact_email: string | null;
}

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Environment (Dashboard -> Edge Functions -> Secrets):
 *   RESEND_API_KEY        required
 *   STATION_NOTIFY_EMAIL  default wccg1045fm@gmail.com
 *   STATION_NOTIFY_FROM   default onboarding@resend.dev. wccg1045fm.com is not
 *                         verified at Resend, so sending from it is refused (403),
 *                         and until a domain is verified Resend only delivers to
 *                         the account owner, which is the default recipient.
 */
export function inboxConfig(env: { get(name: string): string | undefined }): InboxConfig {
  return {
    supabaseUrl: env.get("SUPABASE_URL") ?? "",
    serviceKey: env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    resendKey: env.get("RESEND_API_KEY") ?? "",
    notifyEmail: env.get("STATION_NOTIFY_EMAIL") ?? "wccg1045fm@gmail.com",
    notifyFrom: env.get("STATION_NOTIFY_FROM") ?? "WCCG 104.5 FM <onboarding@resend.dev>",
  };
}

export const hex = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** The same text always gives the same UUID. */
export async function stableId(text: string): Promise<string> {
  const h = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const variant = ((parseInt(h.charAt(16), 16) & 3) | 8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const plain = (s: string | null) => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const phoneKey = (s: string | null) => {
  const digits = (s ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
};
const emailKey = (s: string | null) => (s ?? "").trim().toLowerCase();

function sameClient(row: ClientRow, lead: Lead): boolean {
  const business = plain(lead.company);
  const phone = phoneKey(lead.contact_phone);
  const email = emailKey(lead.contact_email);
  return row.id === lead.id ||
    (business !== "" && (plain(row.name) === business || plain(row.company) === business)) ||
    (phone !== "" && phoneKey(row.contact_phone) === phone) ||
    (email !== "" && emailKey(row.contact_email) === email);
}

export function createInbox(config: InboxConfig, fetchFn: Fetch) {
  const rest = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const res = await fetchFn(`${config.supabaseUrl}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: config.serviceKey,
        Authorization: `Bearer ${config.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=minimal",
      },
    });
    if (!res.ok) throw new Error(`database refused ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res;
  };
  const insert = (table: string, row: object) =>
    rest(`${table}?on_conflict=id`, { method: "POST", body: JSON.stringify(row) });

  return {
    /** Adds a client with status 'lead' unless the business is already there, then a deal for it. */
    async saveLead(lead: Lead): Promise<void> {
      const res = await rest("crm_clients?select=id,name,company,contact_phone,contact_email");
      const rows = (await res.json()) as ClientRow[];
      const existing = rows.find((row) => sameClient(row, lead));
      if (!existing) await insert("crm_clients", lead);
      await insert("sales_deals", {
        id: await stableId(`deal:${lead.id}`),
        client_id: existing?.id ?? lead.id,
        title: `Inquiry: ${lead.name}`,
        status: "lead",
        notes: lead.notes,
      });
    },

    /** Adds the song to the list of everyone who has sent music. */
    async saveSong(song: Song): Promise<void> {
      await insert("music_submissions", song);
    },

    async sendEmail(email: Email): Promise<void> {
      const res = await fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.resendKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": email.key,
        },
        body: JSON.stringify({
          from: config.notifyFrom,
          to: [config.notifyEmail],
          subject: email.subject,
          text: email.text,
          ...(email.replyTo ? { reply_to: email.replyTo } : {}),
        }),
      });
      if (!res.ok) throw new Error(`email not sent: ${res.status} ${(await res.text()).slice(0, 200)}`);
    },
  };
}
