import type { SupabaseClient } from "@supabase/supabase-js";

/** Shared by the advertiser portal (/advertise/portal) and the sales side
 *  (/my/sales/portal). Access is decided by the database: migration 122. */

export interface PortalClient {
  id: string;
  name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
}

export interface Airing {
  aired_on: string;
  aired_at: string;
  cart: number;
  label: string;
  seconds: number | null;
}

export type RequestKind = "new_campaign" | "renew" | "new_commercial" | "change" | "question";
export type RequestStatus = "new" | "in_progress" | "booked" | "closed";

export interface PortalRequest {
  id: string;
  client_id: string;
  kind: RequestKind;
  details: string;
  spot_length: number | null;
  starts_on: string | null;
  ends_on: string | null;
  monthly_budget: number | null;
  contact_phone: string | null;
  asset_ids: string[];
  status: RequestStatus;
  staff_reply: string | null;
  deal_id: string | null;
  created_at: string;
}

/** A priced plan, exactly as it was sent. `version` changes whenever the station sends a new one. */
export interface Plan {
  id: string;
  state: "open" | "accepted" | "declined" | "expired" | "closed";
  plan: {
    title: string; terms: string | null; starts_on: string | null; ends_on: string | null; total: number;
    items: { description: string | null; qty: number; unit_price: number; line_total: number }[];
  };
  version: string;
  sent_at: string;
  expires_on: string | null;
  accepted_at: string | null;
  accepted_name: string | null;
}

export const REQUEST_KINDS: Record<RequestKind, string> = {
  new_campaign: "Start a new campaign",
  renew: "Renew or extend my campaign",
  new_commercial: "Make or replace a commercial",
  change: "Change what is running",
  question: "Ask a question",
};

export const REQUEST_STATUS: Record<RequestStatus, string> = {
  new: "Sent",
  in_progress: "In progress",
  booked: "Booked",
  closed: "Closed",
};

/** Upload types the station can use; matches the file picker. */
export const UPLOAD_ACCEPT = "audio/*,image/*,video/*,.pdf,.doc,.docx,.txt";

export function money(n: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

/** A calendar date ("2026-12-28"), shown without shifting time zones. */
export function shortDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", year: "numeric",
  });
}

/** "19:05:09" → "7:05:09 PM" */
export function clockTime(t: string): string {
  const [h, m, s] = t.split(":");
  const hour = Number(h);
  return `${hour % 12 || 12}:${m}:${(s ?? "00").slice(0, 2)} ${hour < 12 ? "AM" : "PM"}`;
}

/** Local calendar date, `days` before today. */
export function dayAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Every airing in the range. The API returns at most 1,000 rows a call, so read on. */
export async function fetchAirings(
  supabase: SupabaseClient, clientId: string, from: string, to: string,
): Promise<Airing[]> {
  const size = 1000;
  const all: Airing[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await supabase
      .rpc("portal_airings", { p_client: clientId, p_from: from, p_to: to })
      .range(start, start + size - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as Airing[]));
    if (!data || data.length < size) return all;
  }
}

function assetKind(name: string): string {
  if (/\.(png|jpe?g|gif|webp|svg|heic)$/i.test(name)) return "image";
  if (/\.(mp3|wav|aac|m4a|flac|aiff?)$/i.test(name)) return "audio";
  if (/\.(mp4|mov|webm)$/i.test(name)) return "video";
  if (/\.(pdf|docx?|txt)$/i.test(name)) return "document";
  return "file";
}

/** Puts one file in the client's private folder and returns its record id. */
export async function uploadClientFile(
  supabase: SupabaseClient, clientId: string, userId: string, file: File,
): Promise<string> {
  const path = `${clientId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120)}`;
  const { error: upErr } = await supabase.storage
    .from("crm-assets")
    .upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (upErr) throw new Error(`${file.name}: ${upErr.message}`);
  const { data, error } = await supabase
    .from("client_assets")
    .insert({
      client_id: clientId, name: file.name, kind: assetKind(file.name),
      storage_path: path, size_bytes: file.size, uploaded_by: userId,
    })
    .select("id")
    .single();
  if (error) throw new Error(`${file.name}: ${error.message}`);
  return data.id as string;
}
