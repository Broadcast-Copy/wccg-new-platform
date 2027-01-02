"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check as CheckIcon, Clock, Loader2, Paperclip, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AirBoard, BoardKey, hourOf, type BoardRow } from "@/components/agency/air-board";
import { useSupabase } from "@/components/providers/supabase-provider";
import { UPLOAD_ACCEPT, clockTime, money, shortDate } from "@/lib/advertiser-portal";
import {
  DAY_NAMES, SPOT_STATE, addOrderFile, fetchSchedule, hours, missingLengths, orderState,
  type Check, type Order, type Spot, type SpotState,
} from "@/lib/agency-portal";

export function StatePill({ order }: { order: Order }) {
  const text = orderState(order);
  const tone = text === "Accepted" ? "bg-[var(--ordered)]" : order.status === "review" || order.status === "accepted" ? "bg-amber-500/20" : "bg-foreground/[0.06]";
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium text-foreground ${tone}`}>{text}</span>;
}

export function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="space-y-1.5 text-sm">
      {checks.map((c) => (
        <li key={c.key} className="flex items-start gap-2 text-foreground">
          {c.ok ? <CheckIcon aria-label="Passed" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            : c.ok === null ? <Clock aria-label="To be confirmed" className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              : <AlertTriangle aria-label="Needs the station" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />}
          <span>{c.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** What was ordered: one row per line, spots on each weekday. */
export function LinesTable({ order }: { order: Order }) {
  return (
    <div className="overflow-x-auto border-y border-foreground/70">
      <table className="w-full text-xs sm:text-sm">
        <thead className="border-b border-border text-left text-muted-foreground">
          <tr>
            <th className="px-1 py-2.5 sm:px-4 font-medium">Time</th><th className="px-1 py-2.5 sm:px-2 font-medium">Length</th>
            {DAY_NAMES.map((d) => <th key={d} className="px-1 py-2.5 sm:px-2 text-center font-medium">{d}</th>)}
            <th className="px-1 py-2.5 sm:px-4 text-right font-medium">Per spot</th>
          </tr>
        </thead>
        <tbody>
          {order.agency_order_lines.map((l) => (
            <tr key={l.id} className="border-t border-border text-foreground">
              <td className="px-1 py-2 sm:px-4"><span className="block">{l.label}</span><span className="text-xs text-muted-foreground">{hours(l.from_hour, l.to_hour)}</span></td>
              <td className="whitespace-nowrap px-1 py-2 sm:px-2">{l.spot_length} sec</td>
              {l.per_day.map((n, i) => <td key={DAY_NAMES[i]} className="px-1 py-2 sm:px-2 text-center tabular-nums">{n || ""}</td>)}
              <td className="px-1 py-2 sm:px-4 text-right tabular-nums">
                {money(l.rate)}{l.rate < l.card_rate && <span className="block text-xs text-muted-foreground">card {money(l.card_rate)}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Commercials and scripts, with a way to add or replace them. The station also gives each its cart. */
export function OrderFiles({ order, onChanged, station = false }: { order: Order; onChanged: () => void; station?: boolean }) {
  const { supabase } = useSupabase();
  const [busy, setBusy] = useState(false);
  const open = order.status === "review" || order.status === "accepted";
  const lengths = [...new Set(order.agency_order_lines.map((l) => l.spot_length))].sort((a, b) => a - b);
  const missing = missingLengths(order);
  const files = order.agency_order_files.filter((f) => f.is_active);

  const add = async (input: HTMLInputElement, opts: Parameters<typeof addOrderFile>[3]) => {
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      await addOrderFile(supabase, order, file, opts);
      toast.success(`${file.name} is on the order.`);
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      input.value = "";
      setBusy(false);
    }
  };
  const openFile = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from("crm-assets").createSignedUrl(path, 300);
    if (error) { toast.error(`${name}: ${error.message}`); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  };
  const saveCart = async (e: React.FormEvent<HTMLFormElement>, id: string) => {
    e.preventDefault();
    const { error } = await supabase.rpc("agency_set_cart", { p_file: id, p_cart: Number(new FormData(e.currentTarget).get("cart")) });
    if (error) { toast.error(error.message); return; }
    toast.success("Cart saved.");
    onChanged();
  };
  const picker = "block cursor-pointer rounded-md border border-input px-3 py-2 text-sm font-medium text-foreground hover:bg-foreground/[0.04] focus-within:ring-2 focus-within:ring-ring";

  return (
    <section className="space-y-3">
      <h3 className="text-2xl font-bold leading-tight text-foreground">Commercials</h3>
      {open && missing.length > 0 && !station && (
        <p className="text-sm text-foreground">
          {order.station_makes_spot
            ? `The station is making your ${missing.join(" and ")} second commercial. Spots go on the log once it is ready.`
            : `Send your ${missing.join(" and ")} second commercial. Spots go on the log once it is here.`}
        </p>
      )}
      {open && station && (
        <p className="text-sm text-muted-foreground">
          {missing.length > 0 && (order.station_makes_spot
            ? `WCCG is recording the ${missing.join(" and ")} second commercial. Add it here when it is done. `
            : `Waiting for the agency's ${missing.join(" and ")} second commercial. `)}
          Load each commercial into the station, then enter its cart number. Spots go on the log only after that.
        </p>
      )}
      <ul className="space-y-2">
        {files.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void openFile(f.storage_path, f.name)} className="flex items-center gap-2 text-left text-sm text-foreground underline">
              <Paperclip className="h-4 w-4 shrink-0" /> {f.name}{f.kind === "script" ? " (script)" : ` (${f.spot_length} sec)`}
            </button>
            {station && open && f.kind === "audio" && (
              <form onSubmit={(e) => void saveCart(e, f.id)} className="flex items-center gap-2">
                <Input name="cart" type="number" required min={1} max={1999} defaultValue={f.cart ?? ""} placeholder="Cart" aria-label={`Cart for ${f.name}`} className="w-24" />
                <Button type="submit" size="sm" variant="outline">Save cart</Button>
              </form>
            )}
          </li>
        ))}
      </ul>
      {open && (
        <div className="flex flex-wrap items-center gap-2">
          {lengths.map((n) => (
            <label key={n} className={picker}>
              {missing.includes(n) ? `Add ${n} second audio` : `Replace ${n} second audio`}
              <input type="file" accept="audio/*" className="sr-only" disabled={busy} onChange={(e) => void add(e.target, { kind: "audio", length: n, replace: true })} />
            </label>
          ))}
          <label className={picker}>
            Add a script
            <input type="file" accept={UPLOAD_ACCEPT} className="sr-only" disabled={busy} onChange={(e) => void add(e.target, { kind: "script" })} />
          </label>
          {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
      )}
    </section>
  );
}

const COUNTS: { label: string; states: SpotState[]; always?: boolean }[] = [
  { label: "aired", states: ["aired"], always: true },
  { label: "on the log", states: ["booked"], always: true },
  { label: "not booked yet", states: ["ordered"], always: true },
  { label: "did not air", states: ["missed"] },
  { label: "had no room", states: ["no_room"] },
  { label: "cancelled", states: ["cancelled"] },
];

function boardRows(spots: Spot[]): BoardRow[] {
  const days = new Map<string, BoardRow>();
  for (const s of spots) {
    const day = days.get(s.air_date) ?? { key: s.air_date, bands: [], marks: [],
      label: new Date(`${s.air_date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) };
    days.set(s.air_date, day);
    if (s.state === "cancelled") continue;
    let band = day.bands.find((b) => b.from === s.from_hour && b.to === s.to_hour);
    if (!band) { band = { from: s.from_hour, to: s.to_hour, count: 0 }; day.bands.push(band); }
    const at = s.aired_time ?? s.booked_time;
    if (at) day.marks.push({ id: s.id, at: hourOf(at), state: s.state, title: `${SPOT_STATE[s.state]}, ${clockTime(at)}` });
    else if (s.state === "ordered") band.count += 1;
  }
  return [...days.values()];
}

/** Every spot, from ordered to aired, a month at a time. Prints as a proof of airing. */
export function Schedule({ order, clientName, agencyName, printable = false }: { order: Order; clientName: string; agencyName: string; printable?: boolean }) {
  const { supabase } = useSupabase();
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try { const s = await fetchSchedule(supabase, order.id); if (active) setSpots(s); }
      catch { if (active) setFailed(true); }
    })();
    return () => { active = false; };
  }, [supabase, order]);

  const months = useMemo(() => [...new Set((spots ?? []).map((s) => s.air_date.slice(0, 7)))], [spots]);
  if (failed) return <p role="alert" className="text-sm text-muted-foreground">We could not load the schedule. Refresh the page to try again.</p>;
  if (!spots) return <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  // Open on this month while the order is running, otherwise the nearest one.
  const now = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(0, 7);
  const month = picked ?? (months.includes(now) ? now : now > (months.at(-1) ?? now) ? months.at(-1) : months[0]);
  const shown = spots.filter((s) => s.air_date.startsWith(month ?? ""));
  const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <section className="space-y-4">
      <div className="hidden space-y-0.5 text-sm print:block">
        <p className="text-lg font-bold">Spot schedule, WCCG 104.5 FM, Fayetteville NC</p>
        <p>{clientName}, for {agencyName}. Order {order.order_no}{order.estimate_no ? `, estimate ${order.estimate_no}` : ""}. {month && monthName(month)}</p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <h3 className="text-2xl font-bold leading-tight text-foreground">Schedule</h3>
        <div className="flex items-center gap-2">
          {months.length > 1 && (
            <select aria-label="Month" value={month} onChange={(e) => setPicked(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground">
              {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
            </select>
          )}
          {printable && <Button size="sm" variant="outline" onClick={() => window.print()}><Printer className="mr-1.5 h-4 w-4" /> Print or save as PDF</Button>}
        </div>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-muted-foreground">
        {COUNTS.map((t) => {
          const n = spots.filter((s) => t.states.includes(s.state)).length;
          return (n > 0 || t.always) && (
            <span key={t.label}><span className={`figure mr-1.5 text-3xl font-bold tabular-nums ${t.label === "aired" ? "text-[var(--on-air)]" : "text-foreground"}`}>{n}</span>{t.label}</span>
          );
        })}
      </p>
      {months.length > 1 && <p className="text-xs text-muted-foreground">Totals are for the whole order. Below is {month && monthName(month)}.</p>}
      <AirBoard rows={boardRows(shown)} label={`Spots by day and hour, ${month ? monthName(month) : ""}. The table below has every spot.`} />
      <BoardKey />
      {order.status === "accepted" && spots.some((s) => s.state === "ordered") && (
        <p className="text-sm text-muted-foreground">The station builds its log a week at a time. Spots further out show as not booked yet until that week&apos;s log is ready.</p>
      )}
      <div className="overflow-x-auto border-y border-foreground/70">
        <table className="w-full text-xs sm:text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr><th className="px-1 sm:px-4 py-2.5 font-medium">Date</th><th className="hidden px-4 sm:table-cell print:table-cell py-2.5 font-medium">Ordered for</th><th className="hidden px-4 sm:table-cell print:table-cell py-2.5 font-medium">Length</th><th className="px-1 sm:px-4 py-2.5 font-medium">Booked at</th><th className="px-1 sm:px-4 py-2.5 font-medium">Aired at</th><th className="px-1 sm:px-4 py-2.5 font-medium">Status</th></tr>
          </thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id} className="border-t border-border text-foreground">
                <td className="whitespace-nowrap px-1 sm:px-4 py-2">{shortDate(s.air_date)}</td>
                <td className="whitespace-nowrap hidden px-4 sm:table-cell print:table-cell py-2">{hours(s.from_hour, s.to_hour)}</td>
                <td className="whitespace-nowrap hidden px-4 sm:table-cell print:table-cell py-2">{s.spot_length} sec</td>
                <td className="whitespace-nowrap px-1 sm:px-4 py-2 tabular-nums">{s.booked_time ? clockTime(s.booked_time) : ""}</td>
                <td className="whitespace-nowrap px-1 sm:px-4 py-2 tabular-nums">{s.aired_time ? clockTime(s.aired_time) : ""}</td>
                <td className="whitespace-nowrap px-1 sm:px-4 py-2"><span className={s.state === "missed" || s.state === "no_room" ? "font-semibold" : ""}>{SPOT_STATE[s.state]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Aired times come from the station&apos;s on-air log. Times are Eastern. If the station has to move a spot, the new time shows here.</p>
    </section>
  );
}
