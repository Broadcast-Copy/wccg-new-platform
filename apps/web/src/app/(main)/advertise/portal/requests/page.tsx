"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import { usePortal } from "@/components/advertiser/portal-gate";
import {
  REQUEST_KINDS, REQUEST_STATUS, UPLOAD_ACCEPT, dayAgo, shortDate, uploadClientFile,
  type PortalRequest, type RequestKind,
} from "@/lib/advertiser-portal";

const EMPTY = { kind: "new_campaign" as RequestKind, details: "", spotLength: "", startsOn: "", endsOn: "", budget: "" };
const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground";

export default function PortalRequestsPage() {
  const { supabase } = useSupabase();
  const { client, userId } = usePortal();
  const [form, setForm] = useState(EMPTY);
  const [phone, setPhone] = useState(client.contact_phone ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<PortalRequest[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("portal_requests").select("*").eq("client_id", client.id).order("created_at", { ascending: false });
    return error ? null : ((data ?? []) as PortalRequest[]);
  }, [supabase, client.id]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const rows = await load();
      if (!active) return;
      if (rows) setRequests(rows); else setFailed(true);
    })();
    return () => { active = false; };
  }, [load]);

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));
  const campaign = form.kind === "new_campaign" || form.kind === "renew";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length > 10) { toast.error("Please attach 10 files or fewer."); return; }
    setBusy(true);
    try {
      const assetIds: string[] = [];
      for (const f of files) assetIds.push(await uploadClientFile(supabase, client.id, userId, f));
      const { error } = await supabase.from("portal_requests").insert({
        client_id: client.id, created_by: userId, kind: form.kind, details: form.details.trim(),
        spot_length: campaign && form.spotLength ? Number(form.spotLength) : null,
        starts_on: campaign && form.startsOn ? form.startsOn : null,
        ends_on: campaign && form.endsOn ? form.endsOn : null,
        monthly_budget: campaign && form.budget ? Number(form.budget) : null,
        contact_phone: phone.trim() || null, asset_ids: assetIds,
      });
      if (error) throw new Error(error.message);
      toast.success("Sent. Your WCCG rep will reply here or by phone.");
      setForm(EMPTY); setFiles([]); setFileKey((k) => k + 1);
      const rows = await load();
      if (rows) setRequests(rows);
    } catch (err) {
      toast.error(`Your request was not sent. ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
        <h2 className="text-lg font-bold text-foreground">What do you need?</h2>
        <div className="space-y-1.5">
          <Label htmlFor="kind">Request</Label>
          <select id="kind" className={selectClass} value={form.kind} onChange={(e) => set({ kind: e.target.value as RequestKind })}>
            {Object.entries(REQUEST_KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </div>
        {campaign && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="starts">Start date</Label>
              <Input id="starts" type="date" min={dayAgo(0)} value={form.startsOn} onChange={(e) => set({ startsOn: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ends">End date</Label>
              <Input id="ends" type="date" min={form.startsOn || dayAgo(0)} value={form.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="length">Spot length</Label>
              <select id="length" className={selectClass} value={form.spotLength} onChange={(e) => set({ spotLength: e.target.value })}>
                <option value="">Not sure</option>
                {[15, 30, 60].map((n) => <option key={n} value={n}>{n} seconds</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="budget">Monthly budget (optional)</Label>
              <Input id="budget" type="number" inputMode="decimal" min={0} step="any" value={form.budget} onChange={(e) => set({ budget: e.target.value })} />
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="details">Details</Label>
          <Textarea id="details" required rows={5} maxLength={4000} value={form.details} onChange={(e) => set({ details: e.target.value })}
            placeholder="What are you promoting, and what should listeners do?" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="files">Commercial, logo or script (optional)</Label>
          <Input key={fileKey} id="files" type="file" multiple accept={UPLOAD_ACCEPT} onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Best phone number</Label>
          <Input id="phone" type="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Send request</Button>
        <p className="text-xs text-muted-foreground">Sending a request does not book or charge anything. We confirm the plan and price with you first.</p>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Your requests</h2>
        {failed ? (
          <p role="alert" className="text-sm text-muted-foreground">We could not load your requests. Refresh the page to try again.</p>
        ) : !requests ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        ) : requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing sent yet.</p>
        ) : requests.map((r) => (
          <article key={r.id} className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-semibold text-foreground">{REQUEST_KINDS[r.kind]}</h3>
              <span className="rounded-full bg-foreground/[0.06] px-2.5 py-0.5 text-xs font-medium text-foreground">{REQUEST_STATUS[r.status]}</span>
            </div>
            <p className="whitespace-pre-wrap text-muted-foreground">{r.details}</p>
            {r.staff_reply && <p className="whitespace-pre-wrap rounded-lg bg-[#74ddc7]/10 p-3 text-foreground"><span className="font-semibold">WCCG: </span>{r.staff_reply}</p>}
            <p className="text-xs text-muted-foreground">
              Sent {new Date(r.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              {r.starts_on && `, to start ${shortDate(r.starts_on)}`}
              {r.asset_ids.length > 0 && `, ${r.asset_ids.length} file${r.asset_ids.length === 1 ? "" : "s"} attached`}
            </p>
          </article>
        ))}
      </section>
    </div>
  );
}
