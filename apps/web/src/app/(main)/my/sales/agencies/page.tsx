"use client";

/**
 * Agencies, station side: /my/sales/agencies
 *
 * Orders agencies sent, and each agency's clients, terms and logins.
 * Nothing here emails anyone: an invite is a link the rep copies and sends.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Copy, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import { AgencyTheme } from "@/components/agency/agency-theme";
import { CheckList, LinesTable, OrderFiles, Schedule, StatePill } from "@/components/agency/order-parts";
import { dayAgo, money, shortDate } from "@/lib/advertiser-portal";
import { ORDER_SELECT, needsStation, type Order } from "@/lib/agency-portal";

interface AgencyRow {
  id: string; name: string; contact_name: string | null; contact_email: string | null; contact_phone: string | null;
  status: "active" | "paused"; commission_pct: number; auto_accept: boolean; credit_limit: number | null; notes: string | null;
  agency_clients: { client_id: string; agreed_rate: number | null }[];
  agency_members: { user_id: string; email: string | null }[];
}
interface Data { agencies: AgencyRow[]; orders: Order[]; clients: { id: string; name: string; status: string }[] }

const selectClass = "h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const tomorrow = () => new Date(Date.now() + 864e5).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

export default function SalesAgenciesPage() {
  const { supabase } = useSupabase();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const [openAgency, setOpenAgency] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [a, o, c] = await Promise.all([
        supabase.from("agencies").select("*, agency_clients(client_id,agreed_rate), agency_members(user_id,email)").order("name"),
        supabase.from("agency_orders").select(ORDER_SELECT).order("created_at", { ascending: false }).limit(300),
        supabase.from("crm_clients").select("id,name,status").order("name"),
      ]);
      if (!active) return;
      const err = a.error ?? o.error ?? c.error;
      if (err) { setError(err.message); return; }
      setError(null);
      setData({ agencies: a.data as AgencyRow[], orders: o.data as Order[], clients: c.data as Data["clients"] });
    })();
    return () => { active = false; };
  }, [supabase, version]);

  if (error) {
    return (
      <div role="alert" className="space-y-3 py-10">
        <p className="text-sm text-foreground">Agencies could not be loaded: {error}</p>
        <Button onClick={reload}>Try again</Button>
      </div>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const agencyName = (id: string) => data.agencies.find((a) => a.id === id)?.name ?? "Agency";
  const clientName = (id: string) => data.clients.find((c) => c.id === id)?.name ?? "Client";
  const needsYou = (o: Order) => o.status === "review" || needsStation(o) || (o.status === "accepted" && !!o.cancel_requested_at && !o.station_note);
  const waiting = data.orders.filter(needsYou);
  const rest = data.orders.filter((o) => !needsYou(o));
  const order = data.orders.find((o) => o.id === openOrder);
  const agency = data.agencies.find((a) => a.id === openAgency);

  const addAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: row, error: err } = await supabase.from("agencies").insert({ name: newName.trim() }).select("id").single();
    if (err) { toast.error(err.message); return; }
    setNewName("");
    reload();
    setOpenAgency(row.id as string);
  };

  const list = (orders: Order[]) => (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {orders.map((o) => (
        <li key={o.id}>
          <button type="button" onClick={() => setOpenOrder(o.id)} className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 text-left hover:bg-foreground/[0.03]">
            <span>
              <span className="block font-semibold text-foreground">{clientName(o.client_id)}: {o.title}</span>
              <span className="block text-sm text-muted-foreground">{agencyName(o.agency_id)}, order {o.order_no}. {shortDate(o.starts_on)} to {shortDate(o.ends_on)}</span>
            </span>
            <span className="flex items-center gap-4 text-sm text-foreground"><span className="tabular-nums">{o.spots} spots, {money(o.net)} net</span><StatePill order={o} /></span>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <AgencyTheme className="space-y-6 py-6">
      <header>
        <h1 className="text-3xl font-bold text-foreground">Agencies</h1>
        <p className="mt-1 text-sm text-muted-foreground">Orders from ad agencies, and which clients each agency buys for.</p>
      </header>
      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">Orders{waiting.length > 0 && ` (${waiting.length} waiting)`}</TabsTrigger>
          <TabsTrigger value="agencies">Agencies</TabsTrigger>
        </TabsList>
        <TabsContent value="orders" className="space-y-6 pt-4">
          {data.orders.length === 0 && <p className="text-sm text-muted-foreground">No agency has sent an order yet.</p>}
          {waiting.length > 0 && <section className="space-y-2"><h2 className="font-semibold text-foreground">Waiting for you</h2>{list(waiting)}</section>}
          {rest.length > 0 && <section className="space-y-2"><h2 className="font-semibold text-foreground">Everything else</h2>{list(rest)}</section>}
        </TabsContent>
        <TabsContent value="agencies" className="space-y-4 pt-4">
          <ul className="divide-y divide-border rounded-xl border border-border bg-card empty:hidden">
            {data.agencies.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <p className="font-semibold text-foreground">{a.name}{a.status === "paused" && " (paused)"}</p>
                  <p className="text-sm text-muted-foreground">
                    {a.agency_clients.length === 0 ? "No clients yet" : a.agency_clients.map((c) => clientName(c.client_id)).join(", ")}.
                    {" "}{a.agency_members.length === 0 ? "No one has a login" : `${a.agency_members.length} with a login`}.
                    {" "}{a.auto_accept ? "Orders that pass every check are accepted automatically." : "You approve every order."}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setOpenAgency(a.id)}>Manage</Button>
              </li>
            ))}
          </ul>
          <form onSubmit={addAgency} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5"><Label htmlFor="agency-name">Add an agency</Label><Input id="agency-name" required maxLength={160} className="w-72" value={newName} onChange={(e) => setNewName(e.target.value)} /></div>
            <Button type="submit"><Plus className="mr-1.5 h-4 w-4" /> Add</Button>
          </form>
        </TabsContent>
      </Tabs>

      <Dialog open={!!order} onOpenChange={(o) => { if (!o) setOpenOrder(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          {order && <OrderPanel key={order.id + order.status} order={order} clientName={clientName(order.client_id)} agencyName={agencyName(order.agency_id)} onChanged={reload} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!agency} onOpenChange={(o) => { if (!o) setOpenAgency(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {agency && <AgencyPanel key={agency.id} agency={agency} clients={data.clients} onChanged={reload} />}
        </DialogContent>
      </Dialog>
    </AgencyTheme>
  );
}

function OrderPanel({ order: o, clientName, agencyName, onChanged }: { order: Order; clientName: string; agencyName: string; onChanged: () => void }) {
  const { supabase } = useSupabase();
  const [note, setNote] = useState("");
  const [from, setFrom] = useState(tomorrow);
  const [billFrom, setBillFrom] = useState(o.starts_on);
  const [billTo, setBillTo] = useState(() => (o.ends_on < today() ? o.ends_on : dayAgo(1)));
  const [busy, setBusy] = useState(false);

  const run = async (fn: string, args: Record<string, unknown>, done: string) => {
    setBusy(true);
    const { error } = await supabase.rpc(fn, { p_order: o.id, ...args });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(done);
    onChanged();
  };

  return (
    <AgencyTheme className="min-w-0 space-y-6 text-sm">
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-3">{clientName}: {o.title} <StatePill order={o} /></DialogTitle>
        <DialogDescription>
          {agencyName}, order {o.order_no}{o.estimate_no && `, estimate ${o.estimate_no}`}. {shortDate(o.starts_on)} to {shortDate(o.ends_on)}.
          {" "}{o.spots} spots, {money(o.gross)} gross, {money(o.net)} net.
        </DialogDescription>
      </DialogHeader>
      {o.instructions && <p className="whitespace-pre-wrap text-foreground">{o.instructions}</p>}

      {o.status === "review" && (
        <section className="space-y-4 rounded-xl border border-border p-4">
          <CheckList checks={o.checks} />
          <Textarea aria-label="Note to the agency" rows={2} maxLength={4000} placeholder="Note the agency will see (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-3">
            <Button disabled={busy} onClick={() => void run("agency_decide_order", { p_accept: true, p_note: note }, "Accepted.")}>Accept order</Button>
            <Button disabled={busy} variant="outline" onClick={() => void run("agency_decide_order", { p_accept: false, p_note: note }, "Declined.")}>Decline</Button>
          </div>
        </section>
      )}
      <LinesTable order={o} />
      <OrderFiles order={o} onChanged={onChanged} station />
      <Schedule order={o} clientName={clientName} agencyName={agencyName} />

      {(o.status === "accepted" || o.status === "cancelled") && o.starts_on < today() && (
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5"><Label htmlFor="bill-from">Bill spots aired from</Label><Input id="bill-from" type="date" value={billFrom} onChange={(e) => setBillFrom(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="bill-to">to</Label><Input id="bill-to" type="date" value={billTo} onChange={(e) => setBillTo(e.target.value)} /></div>
            <Button variant="outline" disabled={busy || !billFrom || !billTo} onClick={() => void run("agency_make_invoice", { p_from: billFrom, p_to: billTo }, "Invoice made. The agency sees it in their portal.")}>Make invoice</Button>
          </div>
          <p className="text-muted-foreground">Bills only spots that aired and were not billed before, less commission. Payments are entered in <Link href="/my/sales/invoices" className="underline">Invoices</Link>.</p>
        </section>
      )}

      {o.status === "accepted" && (
        <section className="space-y-3 border-t border-border pt-4">
          {o.cancel_requested_at && !o.station_note && <p className="text-foreground">The agency asked to cancel{o.cancel_reason ? `: ${o.cancel_reason}` : "."}</p>}
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5"><Label htmlFor="cancel-from">Cancel spots from</Label><Input id="cancel-from" type="date" min={tomorrow()} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <Button variant="outline" disabled={busy || !from} onClick={() => void run("agency_staff_cancel", { p_from: from, p_note: note || `Cancelled from ${shortDate(from)}.` }, "Cancelled from that day.")}>Cancel the rest</Button>
            <Button variant="outline" className="ml-auto" disabled={busy} onClick={() => void run("agency_mark_paid", { p_paid: !o.paid_at }, o.paid_at ? "Marked unpaid." : "Marked paid.")}>{o.paid_at ? "Mark unpaid" : "Mark paid"}</Button>
          </div>
        </section>
      )}
    </AgencyTheme>
  );
}

function AgencyPanel({ agency: a, clients, onChanged }: { agency: AgencyRow; clients: Data["clients"]; onChanged: () => void }) {
  const { supabase } = useSupabase();
  const [form, setForm] = useState({
    name: a.name, contact_name: a.contact_name ?? "", contact_email: a.contact_email ?? "", contact_phone: a.contact_phone ?? "",
    commission_pct: String(a.commission_pct), credit_limit: a.credit_limit === null ? "" : String(a.credit_limit),
    auto_accept: a.auto_accept, paused: a.status === "paused", notes: a.notes ?? "",
  });
  const [invites, setInvites] = useState<{ id: string; for_whom: string | null; expires_at: string }[]>([]);
  const [buyer, setBuyer] = useState("");
  const [link, setLink] = useState("");
  const [adding, setAdding] = useState("");
  const [version, setVersion] = useState(0);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data } = await supabase.rpc("agency_open_invites", { p_agency: a.id });
      if (active) setInvites((data ?? []) as typeof invites);
    })();
    return () => { active = false; };
  }, [supabase, a.id, version]);

  const done = (error: { message: string } | null, text?: string) => {
    if (error) { toast.error(error.message); return; }
    if (text) toast.success(text);
    onChanged();
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("agencies").update({
      name: form.name.trim(), contact_name: form.contact_name.trim() || null, contact_email: form.contact_email.trim() || null,
      contact_phone: form.contact_phone.trim() || null, commission_pct: Number(form.commission_pct),
      credit_limit: form.credit_limit === "" ? null : Number(form.credit_limit), auto_accept: form.auto_accept,
      status: form.paused ? "paused" : "active", notes: form.notes.trim() || null,
    }).eq("id", a.id).select("id").single();
    done(error, "Saved.");
  };
  const setRate = async (client_id: string, value: string) => done((await supabase.from("agency_clients")
    .update({ agreed_rate: value === "" ? null : Number(value) }).eq("agency_id", a.id).eq("client_id", client_id).select("client_id").single()).error, "Price saved.");
  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await supabase.rpc("agency_create_invite", { p_agency: a.id, p_for: buyer });
    if (error) { toast.error(error.message); return; }
    setLink(`${window.location.origin}/advertise/agency/#invite=${data as string}`);
    setBuyer("");
    setVersion((v) => v + 1);
  };
  const mine = new Set(a.agency_clients.map((c) => c.client_id));
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? "Client";

  return (
    <AgencyTheme className="min-w-0 space-y-7 text-sm">
      <DialogHeader>
        <DialogTitle>{a.name}</DialogTitle>
        <DialogDescription>Clients, logins and terms.</DialogDescription>
      </DialogHeader>

      <section className="space-y-3">
        <h3 className="text-2xl font-bold leading-tight text-foreground">Clients this agency can order for</h3>
        <ul className="space-y-2">
          {a.agency_clients.map((c) => (
            <li key={c.client_id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2">
              <span className="font-medium text-foreground">{name(c.client_id)}</span>
              <label className="ml-auto flex items-center gap-2 text-muted-foreground">Agreed price per spot, $
                <Input type="number" min={0} step="0.01" className="w-24" placeholder="card" defaultValue={c.agreed_rate ?? ""}
                  onBlur={(e) => { if (e.target.value !== String(c.agreed_rate ?? "")) void setRate(c.client_id, e.target.value); }} />
              </label>
              <Button size="icon" variant="ghost" aria-label={`Remove ${name(c.client_id)}`} onClick={async () => done((await supabase.from("agency_clients").delete().eq("agency_id", a.id).eq("client_id", c.client_id)).error)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
        <div className="flex gap-3">
          <select aria-label="Client to add" className={`${selectClass} min-w-0 flex-1`} value={adding} onChange={(e) => setAdding(e.target.value)}>
            <option value="">Choose a client</option>
            {clients.filter((c) => c.status !== "archived" && !mine.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button variant="outline" disabled={!adding} onClick={async () => { done((await supabase.from("agency_clients").insert({ agency_id: a.id, client_id: adding })).error); setAdding(""); }}>Add client</Button>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-2xl font-bold leading-tight text-foreground">Logins</h3>
        <ul className="space-y-2">
          {a.agency_members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-3">
              <span className="text-foreground">{m.email ?? "Connected"}</span>
              <Button size="sm" variant="ghost" onClick={async () => done((await supabase.from("agency_members").delete().eq("agency_id", a.id).eq("user_id", m.user_id)).error, "Login removed.")}>Remove</Button>
            </li>
          ))}
          {invites.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 text-muted-foreground">
              <span>Invite open{i.for_whom && ` for ${i.for_whom}`}, until {shortDate(i.expires_at)}</span>
              <Button size="sm" variant="ghost" onClick={async () => { const { error } = await supabase.rpc("agency_revoke_invite", { p_invite: i.id }); if (error) toast.error(error.message); setVersion((v) => v + 1); }}>Cancel invite</Button>
            </li>
          ))}
        </ul>
        {link && (
          <div className="space-y-1.5">
            <div className="flex gap-2">
              <Input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} />
              <Button onClick={async () => { try { await navigator.clipboard.writeText(link); toast.success("Link copied."); } catch { toast.error("Copy did not work. Select the link and copy it."); } }}><Copy className="mr-1.5 h-4 w-4" /> Copy</Button>
            </div>
            <p className="text-muted-foreground">Send this to one buyer. It works once, for 14 days, and is not shown again.</p>
          </div>
        )}
        <form onSubmit={invite} className="flex items-end gap-3">
          <div className="flex-1 space-y-1.5"><Label htmlFor="buyer">Buyer&apos;s name</Label><Input id="buyer" required maxLength={160} value={buyer} onChange={(e) => setBuyer(e.target.value)} /></div>
          <Button type="submit" variant="outline">Make an invite link</Button>
        </form>
        <p className="text-muted-foreground">Nothing is emailed. You copy the link and send it yourself.</p>
      </section>

      <form onSubmit={save} className="space-y-4">
        <h3 className="text-2xl font-bold leading-tight text-foreground">Terms and contact</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="a-name">Agency name</Label><Input id="a-name" required maxLength={160} value={form.name} onChange={(e) => set({ name: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-contact">Contact</Label><Input id="a-contact" value={form.contact_name} onChange={(e) => set({ contact_name: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-email">Email</Label><Input id="a-email" type="email" value={form.contact_email} onChange={(e) => set({ contact_email: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-phone">Phone</Label><Input id="a-phone" type="tel" value={form.contact_phone} onChange={(e) => set({ contact_phone: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-comm">Commission, %</Label><Input id="a-comm" type="number" required min={0} max={50} step="0.01" value={form.commission_pct} onChange={(e) => set({ commission_pct: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="a-credit">Most they may owe at once, $</Label><Input id="a-credit" type="number" min={0} step="0.01" placeholder="Not set" value={form.credit_limit} onChange={(e) => set({ credit_limit: e.target.value })} /></div>
        </div>
        <label className="flex items-start gap-3 text-foreground">
          <Switch checked={form.auto_accept} onCheckedChange={(v) => set({ auto_accept: v })} />
          <span>Accept orders automatically when every check passes
            <span className="block text-muted-foreground">Dates, prices, spacing, open time, the limit above, no weekday mornings and not political. Anything else waits for you. A new commercial still needs its cart number.</span></span>
        </label>
        <label className="flex items-center gap-3 text-foreground"><Switch checked={form.paused} onCheckedChange={(v) => set({ paused: v })} /> Pause new orders</label>
        <div className="space-y-1.5"><Label htmlFor="a-notes">Station notes (the agency never sees these)</Label><Textarea id="a-notes" rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
        <Button type="submit">Save</Button>
      </form>
    </AgencyTheme>
  );
}
