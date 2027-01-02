"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import { useAgency } from "@/components/agency/agency-gate";
import { AirBoard, type BoardRow } from "@/components/agency/air-board";
import { CheckList } from "@/components/agency/order-parts";
import { UPLOAD_ACCEPT, money, shortDate } from "@/lib/advertiser-portal";
import {
  DAY_NAMES, ORDER_SELECT, SPOT_LENGTHS, addOrderFile, hours,
  type Order, type Quote, type Rate, type SubmittedOrder,
} from "@/lib/agency-portal";

interface Line { key: string; rate_id: string; spot_length: number; per_day: number[]; rate: string }
const selectClass = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground";
const blankLine = (): Line => ({ key: crypto.randomUUID(), rate_id: "", spot_length: 30, per_day: [0, 0, 0, 0, 0, 0, 0], rate: "" });

function NewOrder() {
  const { supabase } = useSupabase();
  const { agency } = useAgency();
  const router = useRouter();
  const from = useSearchParams().get("from");
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState({
    client_id: agency.clients.length === 1 ? agency.clients[0].id : "", title: "", estimate_no: "", starts_on: "", ends_on: "",
    instructions: "", is_political: false, station_makes_spot: false,
  });
  const [lines, setLines] = useState<Line[]>(() => [blankLine()]);
  const [audio, setAudio] = useState<Record<number, File | undefined>>({});
  const [reuse, setReuse] = useState<{ id: string; order_no: number; client_id: string; lengths: number[] } | null>(null);
  const [useOld, setUseOld] = useState(true);
  const [script, setScript] = useState<File | undefined>();
  const [quote, setQuote] = useState<{ for: string; result: Quote | null; error: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const setLine = (key: string, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  useEffect(() => {
    let active = true;
    void (async () => {
      const [r, o] = await Promise.all([
        supabase.from("agency_rates").select("id,label,days,from_hour,to_hour,rate").eq("is_active", true).order("sort"),
        from ? supabase.from("agency_orders").select(ORDER_SELECT).eq("id", from).eq("agency_id", agency.id).maybeSingle() : null,
      ]);
      if (!active) return;
      if (r.error) { setFailed(true); return; }
      setRates(r.data as Rate[]);
      const old = o?.data as Order | null | undefined;
      if (old) {
        setForm((f) => ({
          ...f, title: old.title, instructions: old.instructions ?? "", is_political: old.is_political, station_makes_spot: old.station_makes_spot,
          client_id: agency.clients.some((c) => c.id === old.client_id) ? old.client_id : "",
        }));
        const had = old.agency_order_files.filter((f) => f.kind === "audio" && f.is_active).map((f) => f.spot_length as number);
        if (had.length) setReuse({ id: old.id, order_no: old.order_no, client_id: old.client_id, lengths: had });
        setLines(old.agency_order_lines.map((l) => ({ key: l.id, rate_id: l.rate_id, spot_length: l.spot_length, per_day: l.per_day, rate: String(l.rate) })));
      }
    })();
    return () => { active = false; };
  }, [supabase, from, agency]);

  const agreed = agency.clients.find((c) => c.id === form.client_id)?.agreed_rate ?? null;
  const price = (rate: Rate) => (agreed !== null ? Math.min(agreed, rate.rate) : rate.rate);

  const ready = !!form.client_id && !!form.starts_on && !!form.ends_on && form.ends_on >= form.starts_on
    && lines.every((l) => l.rate_id && l.per_day.some((n) => n > 0));
  const reusing = reuse && useOld && reuse.client_id === form.client_id ? reuse : null;
  const body = useMemo(() => JSON.stringify({
    ...form, reuse_from: reusing?.id ?? null, title: form.title.trim() || "Untitled",
    lines: lines.map((l) => ({ rate_id: l.rate_id, spot_length: l.spot_length, per_day: l.per_day, rate: l.rate === "" ? null : Number(l.rate) })),
  }), [form, lines, reusing?.id]);

  // The database prices and checks the order as it is typed; nothing is saved.
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc("agency_submit_order", { p_agency: agency.id, p: JSON.parse(body), p_preview: true });
      if (active) setQuote({ for: body, result: (data as Quote | null) ?? null, error: error?.message ?? null });
    }, 500);
    return () => { active = false; clearTimeout(timer); };
  }, [supabase, agency.id, ready, body]);
  const current = ready && quote?.for === body ? quote : null;

  const lengths = [...new Set(lines.map((l) => l.spot_length))].filter((n) => !reusing?.lengths.includes(n)).sort((a, b) => a - b);

  const week: BoardRow[] = lines.some((l) => l.rate_id && l.per_day.some((n) => n > 0)) ? DAY_NAMES.map((d, i) => ({
    key: d, label: d, marks: [],
    bands: [...lines.reduce((by, l) => {
      const r = rates?.find((x) => x.id === l.rate_id);
      if (r && l.per_day[i]) {
        const k = `${r.from_hour}-${r.to_hour}`;
        by.set(k, { from: r.from_hour, to: r.to_hour, count: (by.get(k)?.count ?? 0) + l.per_day[i] });
      }
      return by;
    }, new Map<string, BoardRow["bands"][number]>()).values()],
  })) : [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) { toast.error("Give every line a time and at least one spot."); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("agency_submit_order", { p_agency: agency.id, p: JSON.parse(body) });
    if (error) { setBusy(false); toast.error(`The order was not sent. ${error.message}`); return; }
    const sent = data as SubmittedOrder;
    // The order stands even if a file fails; it can be added on the order's page.
    const problems: string[] = [];
    const attach = async (file: File, opts: Parameters<typeof addOrderFile>[3]) => {
      try { await addOrderFile(supabase, { id: sent.id, agency_id: agency.id }, file, opts); }
      catch (err) { problems.push((err as Error).message); }
    };
    for (const n of lengths) { const f = audio[n]; if (f) await attach(f, { kind: "audio", length: n }); }
    if (script) await attach(script, { kind: "script" });
    if (problems.length) toast.error(`Order ${sent.order_no} was sent, but a file was not added. ${problems.join(" ")}`, { duration: 15000 });
    else toast.success(sent.status === "accepted" ? `Order ${sent.order_no} is accepted.` : `Order ${sent.order_no} is with the station.`);
    router.push(`/advertise/agency/order?id=${sent.id}`);
  };

  if (failed) return <p role="alert" className="py-10 text-sm text-muted-foreground">We could not load the rate card. Refresh the page to try again.</p>;
  if (!rates) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (agency.status === "paused") return <p className="py-10 text-sm text-foreground">Ordering is paused for your agency. Please call the station.</p>;
  if (agency.clients.length === 0) return <p className="py-10 text-sm text-foreground">The station has not added your clients yet. Please call and ask for them to be added.</p>;

  return (
    <form onSubmit={submit} className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-8">
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="client">Client</Label>
            <select id="client" required className={selectClass} value={form.client_id} onChange={(e) => {
              const id = e.target.value;
              set({ client_id: id });
              setLines((all) => all.map((l) => ({ ...l, rate: "" }))); // prices belong to a client
            }}>
              <option value="">Choose a client</option>
              {agency.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="title">Campaign name</Label>
            <Input id="title" required maxLength={160} value={form.title} onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="starts">First day</Label>
            <Input id="starts" type="date" required min={agency.first_date} value={form.starts_on} onChange={(e) => set({ starts_on: e.target.value })} />
            <p className="text-xs text-muted-foreground">The earliest is {shortDate(agency.first_date)}.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ends">Last day</Label>
            <Input id="ends" type="date" required min={form.starts_on || agency.first_date} value={form.ends_on} onChange={(e) => set({ ends_on: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="estimate">Your estimate or PO number (optional)</Label>
            <Input id="estimate" maxLength={60} value={form.estimate_no} onChange={(e) => set({ estimate_no: e.target.value })} />
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-3xl font-bold leading-tight text-foreground">Spots</h2>
            <p className="max-w-2xl text-sm text-muted-foreground">Enter how many spots to run on each day. The pattern repeats every week until the last day. Weekdays from 6 AM to 2 PM carry network shows with few open breaks, so the station checks those spots first.</p>
          </div>
          <div className="divide-y divide-border border-y border-foreground/70">
            {lines.map((l, i) => {
              const rate = rates.find((r) => r.id === l.rate_id);
              return (
                <fieldset key={l.key} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,23rem)] lg:items-end lg:gap-5">
                  <legend className="sr-only">Line {i + 1}</legend>
                  <div className="grid gap-3 grid-cols-[1fr_1fr_2.25rem] items-end sm:grid-cols-[minmax(0,1fr)_5.5rem_5rem_2.25rem] sm:items-end">
                    <div className="col-span-3 min-w-0 space-y-1.5 sm:col-span-1">
                      <Label htmlFor={`time-${l.key}`}>Time</Label>
                      <select id={`time-${l.key}`} required className={selectClass} value={l.rate_id} onChange={(e) => {
                        const next = rates.find((r) => r.id === e.target.value);
                        setLine(l.key, { rate_id: e.target.value, rate: "", per_day: l.per_day.map((n, d) => (next?.days.includes(d + 1) ? n : 0)) });
                      }}>
                        <option value="">Choose a time</option>
                        {rates.map((r) => <option key={r.id} value={r.id}>{r.label}, {hours(r.from_hour, r.to_hour)}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`length-${l.key}`}>Length</Label>
                      <select id={`length-${l.key}`} className={selectClass} value={l.spot_length} onChange={(e) => setLine(l.key, { spot_length: Number(e.target.value) })}>
                        {SPOT_LENGTHS.map((n) => <option key={n} value={n}>{n} sec</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`rate-${l.key}`}>Per spot, $</Label>
                      <Input
                        id={`rate-${l.key}`} type="number" inputMode="decimal" min={0} step="0.01" disabled={!rate}
                        value={l.rate !== "" ? l.rate : rate ? String(price(rate)) : ""} onChange={(e) => setLine(l.key, { rate: e.target.value })}
                      />
                    </div>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} disabled={lines.length === 1} onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {DAY_NAMES.map((d, n) => (
                      <label key={d} className="text-center text-xs text-muted-foreground">
                        {d}
                        <Input
                          type="number" inputMode="numeric" min={0} max={48} aria-label={`Line ${i + 1}, ${d}`} className="mt-1 px-1 text-center"
                          disabled={!rate?.days.includes(n + 1)} value={l.per_day[n] || ""} placeholder={rate?.days.includes(n + 1) ? "0" : ""}
                          onChange={(e) => setLine(l.key, { per_day: l.per_day.map((x, k) => (k === n ? Math.max(0, Math.min(48, Math.trunc(Number(e.target.value)) || 0)) : x)) })}
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setLines((all) => [...all, blankLine()])}><Plus className="mr-1.5 h-4 w-4" /> Add another time</Button>
          {week.length > 0 && (
            <div className="space-y-2 pt-3">
              <h3 className="text-2xl font-bold leading-tight text-foreground">Your week on the air</h3>
              <AirBoard rows={week} label="Spots ordered for each day of the week, by hour" />
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-3xl font-bold leading-tight text-foreground">Commercial</h2>
            <p className="text-sm text-muted-foreground">You can also send this later. Spots go on the log once the commercial is here.</p>
          </div>
          {reuse && reuse.client_id === form.client_id && (
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={useOld} onChange={(e) => setUseOld(e.target.checked)} /> Use the commercial from order {reuse.order_no}
            </label>
          )}
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={form.station_makes_spot} onChange={(e) => set({ station_makes_spot: e.target.checked })} />
            Ask WCCG to record it from our script
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            {!form.station_makes_spot && lengths.map((n) => (
              <div key={n} className="space-y-1.5">
                <Label htmlFor={`audio-${n}`}>{n} second audio</Label>
                <Input id={`audio-${n}`} type="file" accept="audio/*" onChange={(e) => setAudio((a) => ({ ...a, [n]: e.target.files?.[0] }))} />
              </div>
            ))}
            <div className="space-y-1.5">
              <Label htmlFor="script">Script{!form.station_makes_spot && " (optional)"}</Label>
              <Input id="script" type="file" accept={UPLOAD_ACCEPT} onChange={(e) => setScript(e.target.files?.[0])} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="instructions">Notes for the station (optional)</Label>
            <Textarea id="instructions" rows={3} maxLength={4000} value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={form.is_political} onChange={(e) => set({ is_political: e.target.checked })} />
            This is a political or issue ad
          </label>
        </section>
      </div>

      <aside className="h-fit space-y-4 border-t-4 border-foreground pt-4 xl:sticky xl:top-24" aria-live="polite">
        <h2 className="text-3xl font-bold leading-tight text-foreground">Order total</h2>
        {!ready ? (
          <p className="text-sm text-muted-foreground">Choose a client, dates and at least one spot to see the price.</p>
        ) : !current ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : current.error || !current.result ? (
          <p role="alert" className="text-sm text-foreground">{current.error}</p>
        ) : (
          <>
            <dl className="space-y-1.5 text-sm text-foreground">
              <div className="flex justify-between"><dt>Spots</dt><dd className="tabular-nums">{current.result.spots}</dd></div>
              <div className="flex justify-between"><dt>Gross</dt><dd className="tabular-nums">{money(current.result.gross)}</dd></div>
              <div className="flex justify-between"><dt>Commission, {Number(agency.commission_pct)}%</dt><dd className="tabular-nums">{money(current.result.net - current.result.gross)}</dd></div>
              <div className="flex justify-between items-baseline border-t border-foreground/70 pt-2 font-semibold"><dt>Net</dt><dd className="figure text-4xl font-bold tabular-nums">{money(current.result.net)}</dd></div>
            </dl>
            <CheckList checks={current.result.checks} />
            <p className="text-sm text-muted-foreground">
              {current.result.status === "accepted" ? "This order will be accepted as soon as you send it." : "The station confirms this order before it is booked."}
            </p>
          </>
        )}
        <Button type="submit" className="w-full" disabled={busy || !current?.result}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Send order</Button>
      </aside>
    </form>
  );
}

export default function NewOrderPage() {
  return <Suspense><NewOrder /></Suspense>;
}
