import type { SupabaseClient } from "@supabase/supabase-js";

/** Shared by the agency pages (/advertise/agency) and the station side
 *  (/my/sales/agencies). Every rule is enforced by the database: migration 126. */

export interface AgencyClient { id: string; name: string; agreed_rate: number | null }
export interface Agency {
  id: string; name: string; status: "active" | "paused"; commission_pct: number;
  first_date: string; clients: AgencyClient[]; client_names: Record<string, string>;
}
export interface Rate { id: string; label: string; days: number[]; from_hour: number; to_hour: number; rate: number }
export interface Check { key: string; ok: boolean | null; text: string }
export type OrderStatus = "review" | "accepted" | "declined" | "cancelled";
export interface OrderLine {
  id: string; rate_id: string; label: string; from_hour: number; to_hour: number;
  spot_length: number; per_day: number[]; rate: number; card_rate: number;
}
export interface OrderFile {
  id: string; kind: "audio" | "script"; name: string; storage_path: string;
  spot_length: number | null; isci: string | null; cart: number | null; is_active: boolean; created_at: string;
}
export interface Order {
  id: string; order_no: number; agency_id: string; client_id: string; title: string; estimate_no: string | null;
  starts_on: string; ends_on: string; instructions: string | null; is_political: boolean; station_makes_spot: boolean;
  status: OrderStatus; checks: Check[]; spots: number; gross: number; commission_pct: number; net: number;
  created_at: string; decided_auto: boolean; station_note: string | null; cancel_requested_at: string | null;
  cancel_reason: string | null; paid_at: string | null;
  agency_order_lines: OrderLine[]; agency_order_files: OrderFile[];
}
export type SpotState = "ordered" | "booked" | "aired" | "missed" | "no_room" | "cancelled";
export interface Spot {
  id: string; line_id: string; air_date: string; from_hour: number; to_hour: number; spot_length: number;
  state: SpotState; booked_time: string | null; aired_time: string | null;
}
export interface Quote { status: OrderStatus; checks: Check[]; spots: number; gross: number; net: number }
export interface SubmittedOrder extends Quote { id: string; order_no: number }

export const ORDER_SELECT = "*, agency_order_lines(*), agency_order_files(*)";
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const SPOT_LENGTHS = [15, 30, 60];
export const SPOT_STATE: Record<SpotState, string> = {
  ordered: "Not booked yet", booked: "On the log", aired: "Aired", missed: "Did not air", no_room: "No room", cancelled: "Cancelled",
};

/** What an agency or the station reads as the order's state, in one phrase. */
export function orderState(o: Order): string {
  if (o.status === "accepted" && o.cancel_requested_at && !o.station_note) return "Cancellation requested";
  if (o.status === "accepted" && needsCommercial(o)) return "Accepted, needs a commercial";
  return { review: "Waiting for the station", accepted: "Accepted", declined: "Declined", cancelled: "Cancelled" }[o.status];
}

/** Spot lengths on the order that have no commercial yet. */
export function missingLengths(o: Order): number[] {
  const have = new Set(o.agency_order_files.filter((f) => f.kind === "audio" && f.is_active).map((f) => f.spot_length));
  return [...new Set(o.agency_order_lines.map((l) => l.spot_length))].filter((n) => !have.has(n)).sort((a, b) => a - b);
}
export const needsCommercial = (o: Order) => missingLengths(o).length > 0;

/** Accepted, but the station still has to load a commercial or give it a cart number. */
export const needsStation = (o: Order) => o.status === "accepted" && (
  o.agency_order_files.some((f) => f.kind === "audio" && f.is_active && f.cart === null) || (o.station_makes_spot && needsCommercial(o)));

const hour = (h: number) => (h % 24 === 0 ? "midnight" : h === 12 ? "noon" : `${h % 12} ${h < 12 ? "AM" : "PM"}`);
export const hours = (from: number, to: number) => `${hour(from)} to ${hour(to)}`;

/** Every spot of an order. The API returns at most 1,000 rows a call, so read on. */
export async function fetchSchedule(supabase: SupabaseClient, orderId: string): Promise<Spot[]> {
  const size = 1000;
  const all: Spot[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await supabase.rpc("agency_order_schedule", { p_order: orderId }).range(start, start + size - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Spot[];
    all.push(...rows);
    if (rows.length < size) return all;
  }
}

/** Length of an audio file in seconds, or null when the browser cannot read it. */
function audioSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (n: number | null) => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(n); };
    const timer = setTimeout(() => done(null), 8000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : null);
    audio.onerror = () => done(null);
    audio.src = url;
  });
}

/** Uploads one commercial or script and attaches it to the order. */
export async function addOrderFile(
  supabase: SupabaseClient, order: { id: string; agency_id: string }, file: File,
  opts: { kind: "audio"; length: number; replace?: boolean } | { kind: "script" },
): Promise<void> {
  const seconds = opts.kind === "audio" ? await audioSeconds(file) : null;
  // The database checks this again; stopping here saves the upload.
  if (opts.kind === "audio" && seconds !== null && Math.abs(seconds - opts.length) > 1.5) {
    throw new Error(`${file.name} runs ${seconds.toFixed(1)} seconds, not ${opts.length}.`);
  }
  const path = `agency/${order.agency_id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120)}`;
  const { error: upErr } = await supabase.storage.from("crm-assets").upload(path, file, { upsert: false, contentType: file.type || undefined });
  if (upErr) throw new Error(`${file.name}: ${upErr.message}`);
  const { error } = await supabase.rpc("agency_add_file", {
    p_order: order.id, p_kind: opts.kind, p_name: file.name, p_path: path,
    p_length: opts.kind === "audio" ? opts.length : null, p_seconds: seconds,
    p_replace: opts.kind === "audio" ? !!opts.replace : false,
  });
  if (error) throw new Error(error.message);
}
