"use client";

/**
 * Advertiser portal, sales side — /my/sales/portal
 *
 * What clients asked for, who wrote in from the public Advertise page, and
 * every client's portal access and cart numbers. Nothing here emails anyone:
 * an invite is a link the rep copies and sends.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Loader2, Paperclip, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import {
  REQUEST_KINDS, REQUEST_STATUS, dayAgo, fetchAirings, money, shortDate,
  type PortalRequest, type RequestStatus,
} from "@/lib/advertiser-portal";

interface Client { id: string; name: string; status: string; portal_user_id: string | null; portal_email: string | null }
interface Inquiry {
  id: string; business_name: string; contact_name: string; email: string; phone: string | null;
  budget: string | null; message: string | null; status: string; created_at: string;
}
interface Cart { id: string; cart: number; label: string; starts_on: string; ends_on: string | null }
interface Data { clients: Client[]; requests: PortalRequest[]; inquiries: Inquiry[]; invites: Map<string, string> }

const INQUIRY_STATUS = ["new", "contacted", "won", "lost"];
const selectClass = "h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground";
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function SalesPortalPage() {
  const { supabase } = useSupabase();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [c, r, q, i] = await Promise.all([
        supabase.from("crm_clients").select("id,name,status,portal_user_id,portal_email").neq("status", "archived").order("name"),
        supabase.from("portal_requests").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("ad_inquiries").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.rpc("portal_open_invites"),
      ]);
      if (!active) return;
      const err = c.error ?? r.error ?? q.error ?? i.error;
      if (err) { setError(err.message); return; }
      setError(null);
      setData({
        clients: (c.data ?? []) as Client[],
        requests: (r.data ?? []) as PortalRequest[],
        inquiries: (q.data ?? []) as Inquiry[],
        invites: new Map(((i.data ?? []) as { client_id: string; expires_at: string }[]).map((x) => [x.client_id, x.expires_at])),
      });
    })();
    return () => { active = false; };
  }, [supabase, version]);

  const names = useMemo(() => new Map(data?.clients.map((c) => [c.id, c.name])), [data]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.clients ?? []).filter((c) =>
      q ? c.name.toLowerCase().includes(q) : showAll || c.status === "active" || !!c.portal_user_id);
  }, [data, search, showAll]);

  if (error) {
    return (
      <div role="alert" className="space-y-3 py-10">
        <p className="text-sm text-foreground">The advertiser portal could not be loaded: {error}</p>
        <Button onClick={reload}>Try again</Button>
      </div>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const connected = data.clients.filter((c) => c.portal_user_id).length;
  const newRequests = data.requests.filter((r) => r.status === "new").length;
  const newInquiries = data.inquiries.filter((q) => q.status === "new").length;
  const openClient = data.clients.find((c) => c.id === openId) ?? null;

  return (
    <div className="space-y-6 py-6">
      <header>
        <h1 className="text-3xl font-bold text-foreground">Advertiser portal</h1>
        <p className="mt-1 text-sm text-muted-foreground">{connected} of {data.clients.length} clients have a login.</p>
      </header>

      <Tabs defaultValue="requests">
        <TabsList>
          <TabsTrigger value="requests">Client requests{newRequests > 0 && ` (${newRequests} new)`}</TabsTrigger>
          <TabsTrigger value="inquiries">New businesses{newInquiries > 0 && ` (${newInquiries} new)`}</TabsTrigger>
          <TabsTrigger value="clients">Clients</TabsTrigger>
        </TabsList>

        <TabsContent value="requests" className="space-y-3 pt-4">
          {data.requests.length === 0 && <p className="text-sm text-muted-foreground">No client has sent a request yet.</p>}
          {data.requests.map((r) => <RequestCard key={r.id} request={r} clientName={names.get(r.client_id) ?? "Archived client"} onSaved={reload} />)}
        </TabsContent>

        <TabsContent value="inquiries" className="space-y-3 pt-4">
          {data.inquiries.length === 0 && <p className="text-sm text-muted-foreground">Messages from the public Advertise page show up here.</p>}
          {data.inquiries.map((q) => <InquiryCard key={q.id} inquiry={q} onSaved={reload} />)}
        </TabsContent>

        <TabsContent value="clients" className="space-y-3 pt-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input aria-label="Search clients" placeholder="Search all clients" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show past clients too
            </label>
          </div>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {shown.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.portal_user_id ? `Login: ${c.portal_email ?? "connected"}`
                      : data.invites.has(c.id) ? `Invite open until ${when(data.invites.get(c.id) as string)}` : "No login yet"}
                    {c.status !== "active" && `, ${c.status}`}
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setOpenId(c.id)}>Manage</Button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No client matches.</li>}
          </ul>
        </TabsContent>
      </Tabs>

      <Dialog open={!!openClient} onOpenChange={(o) => { if (!o) setOpenId(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {openClient && <ClientPanel key={openClient.id} client={openClient} onChanged={reload} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RequestCard({ request: r, clientName, onSaved }: { request: PortalRequest; clientName: string; onSaved: () => void }) {
  const { supabase } = useSupabase();
  const [status, setStatus] = useState<RequestStatus>(r.status);
  const [reply, setReply] = useState(r.staff_reply ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from("portal_requests")
      .update({ status, staff_reply: reply.trim() || null }).eq("id", r.id).select("id").single();
    setBusy(false);
    if (error) { toast.error(`Not saved: ${error.message}`); return; }
    toast.success("Saved. The client sees this in their portal.");
    onSaved();
  };

  const openFiles = async () => {
    const { data, error } = await supabase.from("client_assets").select("name,storage_path").in("id", r.asset_ids).eq("client_id", r.client_id);
    if (error || !data?.length) { toast.error("The files could not be found."); return; }
    for (const a of data as { name: string; storage_path: string }[]) {
      const { data: link, error: linkErr } = await supabase.storage.from("crm-assets").createSignedUrl(a.storage_path, 300, { download: a.name });
      if (linkErr) { toast.error(`${a.name}: ${linkErr.message}`); continue; }
      window.open(link.signedUrl, "_blank", "noopener");
    }
  };

  const facts = [
    r.starts_on && `From ${shortDate(r.starts_on)}`, r.ends_on && `to ${shortDate(r.ends_on)}`,
    r.spot_length && `${r.spot_length} second spots`, r.monthly_budget != null && `${money(r.monthly_budget)} a month budget`,
    r.contact_phone && `Call ${r.contact_phone}`,
  ].filter(Boolean).join(", ");

  return (
    <article className="space-y-3 rounded-xl border border-border bg-card p-5 text-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold text-foreground">{clientName}: {REQUEST_KINDS[r.kind]}</h2>
        <span className="text-muted-foreground">{when(r.created_at)}</span>
      </div>
      <p className="whitespace-pre-wrap text-foreground">{r.details}</p>
      {facts && <p className="text-muted-foreground">{facts}</p>}
      {r.asset_ids.length > 0 && (
        <Button size="sm" variant="outline" onClick={openFiles}><Paperclip className="mr-1.5 h-4 w-4" /> Download {r.asset_ids.length} file{r.asset_ids.length === 1 ? "" : "s"}</Button>
      )}
      <Textarea aria-label="Reply to client" rows={2} maxLength={4000} placeholder="Reply the client will see in their portal" value={reply} onChange={(e) => setReply(e.target.value)} />
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as RequestStatus)}>
          {Object.entries(REQUEST_STATUS).map(([k, label]) => <option key={k} value={k}>{k === "new" ? "New" : label}</option>)}
        </select>
        <Button size="sm" onClick={save} disabled={busy || (status === r.status && reply.trim() === (r.staff_reply ?? ""))}>Save</Button>
      </div>
    </article>
  );
}

function InquiryCard({ inquiry: q, onSaved }: { inquiry: Inquiry; onSaved: () => void }) {
  const { supabase } = useSupabase();
  const setStatus = async (status: string) => {
    const { error } = await supabase.from("ad_inquiries").update({ status }).eq("id", q.id).select("id").single();
    if (error) { toast.error(`Not saved: ${error.message}`); return; }
    onSaved();
  };
  return (
    <article className="space-y-2 rounded-xl border border-border bg-card p-5 text-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold text-foreground">{q.business_name}</h2>
        <span className="text-muted-foreground">{when(q.created_at)}</span>
      </div>
      <p className="text-muted-foreground">
        {q.contact_name}, <a className="underline" href={`mailto:${encodeURIComponent(q.email)}`}>{q.email}</a>
        {q.phone && <>, <a className="underline" href={`tel:${q.phone.replace(/[^\d+]/g, "")}`}>{q.phone}</a></>}
        {q.budget && `, budget: ${q.budget}`}
      </p>
      {q.message && <p className="whitespace-pre-wrap text-foreground">{q.message}</p>}
      <select aria-label="Status" className={selectClass} value={q.status} onChange={(e) => void setStatus(e.target.value)}>
        {INQUIRY_STATUS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
      </select>
    </article>
  );
}

const EMPTY_CART = { cart: "", label: "", starts: "", ends: "" };

function ClientPanel({ client, onChanged }: { client: Client; onChanged: () => void }) {
  const { supabase } = useSupabase();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [carts, setCarts] = useState<Cart[] | null>(null);
  const [aired, setAired] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_CART);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [c, a] = await Promise.all([
          supabase.from("crm_client_carts").select("id,cart,label,starts_on,ends_on").eq("client_id", client.id).order("starts_on", { ascending: false }),
          fetchAirings(supabase, client.id, dayAgo(30), dayAgo(0)),
        ]);
        if (c.error) throw new Error(c.error.message);
        if (active) { setCarts((c.data ?? []) as Cart[]); setAired(a.length); }
      } catch (e) {
        if (active) toast.error(`Could not load this client's spots: ${(e as Error).message}`);
      }
    })();
    return () => { active = false; };
  }, [supabase, client.id, version]);

  const invite = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc("portal_create_invite", { p_client: client.id });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setLink(`${window.location.origin}/advertise/portal/#invite=${data as string}`);
    onChanged();
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast.success("Link copied."); }
    catch { toast.error("Copy did not work. Select the link and copy it."); }
  };
  const disconnect = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("portal_disconnect", { p_client: client.id });
    setBusy(false); setConfirming(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Login disconnected.");
    onChanged();
  };
  const addCart = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("crm_client_carts").insert({
      client_id: client.id, cart: Number(form.cart), label: form.label.trim(), starts_on: form.starts, ends_on: form.ends || null,
    });
    if (error) { toast.error(error.message); return; }
    setForm(EMPTY_CART); setVersion((v) => v + 1);
  };
  const endCart = async (id: string, ends_on: string) => {
    const { error } = await supabase.from("crm_client_carts").update({ ends_on: ends_on || null }).eq("id", id);
    if (error) toast.error(error.message);
    setVersion((v) => v + 1);
  };
  const removeCart = async (id: string) => {
    const { error } = await supabase.from("crm_client_carts").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    setVersion((v) => v + 1);
  };

  return (
    <div className="space-y-6 text-sm">
      <DialogHeader>
        <DialogTitle>{client.name}</DialogTitle>
        <DialogDescription>Portal login and the spots this client can see.</DialogDescription>
      </DialogHeader>

      <section className="space-y-3">
        <h3 className="font-semibold text-foreground">Login</h3>
        {client.portal_user_id ? (
          <>
            <p className="text-muted-foreground">Connected to {client.portal_email ?? "a login"}.</p>
            {confirming ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-foreground">They will lose access right away.</span>
                <Button size="sm" variant="destructive" onClick={disconnect} disabled={busy}>Disconnect</Button>
                <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>Keep</Button>
              </div>
            ) : <Button size="sm" variant="outline" onClick={() => setConfirming(true)}>Disconnect login</Button>}
          </>
        ) : link ? (
          <>
            <div className="flex gap-2">
              <Input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} />
              <Button onClick={copy}><Copy className="mr-1.5 h-4 w-4" /> Copy</Button>
            </div>
            <p className="text-muted-foreground">Send this only to {client.name}. It works once, for 14 days, and is not shown again.</p>
          </>
        ) : (
          <>
            <Button size="sm" onClick={invite} disabled={busy}>Make an invite link</Button>
            <p className="text-muted-foreground">Nothing is emailed. You copy the link and send it yourself. A new link cancels the old one.</p>
          </>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-foreground">Cart numbers</h3>
        <p className="text-muted-foreground">
          The client sees airplay for these carts, between these dates only.
          {aired !== null && ` Last 30 days: ${aired} aired.`}
        </p>
        {!carts ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : carts.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2">
            <span className="font-medium text-foreground">{c.cart}, {c.label}</span>
            <span className="text-muted-foreground">from {shortDate(c.starts_on)}</span>
            <label className="flex items-center gap-2 text-muted-foreground">to
              <Input type="date" className="w-40" min={c.starts_on} defaultValue={c.ends_on ?? ""} onBlur={(e) => { if (e.target.value !== (c.ends_on ?? "")) void endCart(c.id, e.target.value); }} />
            </label>
            <Button size="sm" variant="ghost" aria-label={`Remove cart ${c.cart}`} className="ml-auto" onClick={() => void removeCart(c.id)}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <form onSubmit={addCart} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="cart">Cart</Label><Input id="cart" type="number" required min={1} max={1999} value={form.cart} onChange={(e) => setForm({ ...form, cart: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="label">Name the client will see</Label><Input id="label" required maxLength={120} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="starts">First day</Label><Input id="starts" type="date" required value={form.starts} onChange={(e) => setForm({ ...form, starts: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="ends">Last day (optional)</Label><Input id="ends" type="date" min={form.starts || undefined} value={form.ends} onChange={(e) => setForm({ ...form, ends: e.target.value })} /></div>
          <div className="sm:col-span-2"><Button type="submit" size="sm">Add cart</Button></div>
        </form>
      </section>
    </div>
  );
}
