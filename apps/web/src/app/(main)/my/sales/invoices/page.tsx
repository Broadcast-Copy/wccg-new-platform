"use client";

/**
 * Invoices (SP4) — Supabase-direct against sales_invoices / sales_invoice_items.
 * Generate an invoice from a won deal (snapshots its line items, advances the
 * deal to "invoiced"), mark paid (flips invoice + deal to "paid"), and open a
 * printable invoice. No API server; staff-RLS gated.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Receipt,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  FileText,
  ArrowLeft,
  CreditCard,
  Plus,
  Printer,
  X,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type InvStatus = "unpaid" | "paid" | "void";

interface Invoice {
  id: string;
  invoice_number: string;
  status: InvStatus;
  subtotal: number | null;
  total: number | null;
  issue_date: string;
  due_date: string | null;
  deal_id: string | null;
  client: { id: string; name: string } | null;
  agency: { name: string } | null;
  title: string | null;
  pay_url: string | null;
  paid_on: string | null;
  paid_method: string | null;
  paid_ref: string | null;
}

interface WonDealItem {
  description: string | null;
  qty: number;
  unit_price: number;
  line_total: number;
}

interface WonDeal {
  id: string;
  title: string;
  subtotal: number | null;
  client_id: string | null;
  client: { id: string; name: string } | null;
  items: WonDealItem[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}

function formatDate(iso: string) {
  return new Date(iso + (iso.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const STATUS_STYLES: Record<InvStatus, string> = {
  unpaid: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  paid: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  void: "bg-foreground/[0.06] text-muted-foreground border-border",
};

type Filter = "all" | InvStatus;

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [wonDeals, setWonDeals] = useState<WonDeal[]>([]);
  const [managing, setManaging] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function fetchAll() {
    const supabase = createClient();
    const [invRes, dealRes] = await Promise.all([
      supabase
        .from("sales_invoices")
        .select(
          "id, invoice_number, status, subtotal, total, issue_date, due_date, deal_id, title, pay_url, paid_on, paid_method, paid_ref, client:crm_clients(id, name), agency:agencies(name)",
        )
        .order("issue_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("sales_deals")
        .select("id, title, subtotal, client_id, client:crm_clients(id, name), items:sales_deal_items(description, qty, unit_price, line_total)")
        .eq("status", "won")
        .order("updated_at", { ascending: false }),
    ]);
    return {
      invoices: (invRes.data ?? []) as unknown as Invoice[],
      wonDeals: (dealRes.data ?? []) as unknown as WonDeal[],
    };
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      const data = await fetchAll();
      if (!active) return;
      setInvoices(data.invoices);
      setWonDeals(data.wonDeals);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function reload() {
    const data = await fetchAll();
    setInvoices(data.invoices);
    setWonDeals(data.wonDeals);
  }

  async function call(key: string, fn: string, args: Record<string, unknown>) {
    setBusy(key);
    setErr(null);
    const { error } = await createClient().rpc(fn, args);
    setBusy(null);
    if (error) {
      setErr(error.message);
      return false;
    }
    await reload();
    return true;
  }

  async function generateFromDeal(deal: WonDeal) {
    if (await call(deal.id, "sales_make_invoice", { p_deal: deal.id })) setPicking(false);
  }

  const loading = invoices === null;
  const list = invoices ?? [];
  const managed = list.find((i) => i.id === managing);

  const totalRevenue = list.filter((i) => i.status === "paid").reduce((s, i) => s + (i.total ?? 0), 0);
  const outstanding = list.filter((i) => i.status === "unpaid").reduce((s, i) => s + (i.total ?? 0), 0);
  const unpaidCount = list.filter((i) => i.status === "unpaid").length;
  const paidCount = list.filter((i) => i.status === "paid").length;

  const stats = [
    { label: "Collected", value: formatCurrency(totalRevenue), icon: DollarSign, color: "text-emerald-400", bg: "bg-emerald-500/10" },
    { label: "Outstanding", value: formatCurrency(outstanding), icon: AlertCircle, color: "text-yellow-400", bg: "bg-yellow-500/10" },
    { label: "Unpaid", value: unpaidCount.toString(), icon: FileText, color: "text-muted-foreground", bg: "bg-foreground/[0.06]" },
    { label: "Paid", value: paidCount.toString(), icon: CheckCircle2, color: "text-emerald-400", bg: "bg-emerald-500/10" },
  ];

  const filtered = filter === "all" ? list : list.filter((i) => i.status === filter);
  const FILTERS: Filter[] = ["all", "unpaid", "paid", "void"];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          href="/my/sales"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border hover:bg-foreground/[0.04] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-muted-foreground" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Receipt className="h-6 w-6 text-yellow-400" />
            Invoices
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Generate invoices from won deals, track payment, and print.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setErr(null); setPicking(true); }}
          className="flex items-center gap-1.5 rounded-lg bg-[#74ddc7] px-4 py-2 text-xs font-semibold text-[#0a0a0f] hover:bg-[#74ddc7]/90 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Generate Invoice
        </button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{stat.label}</span>
              <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${stat.bg}`}>
                <stat.icon className={`h-4 w-4 ${stat.color}`} />
              </div>
            </div>
            <p className="text-2xl font-bold text-foreground">
              {loading ? <span className="text-muted-foreground/40">—</span> : stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-1 rounded-lg border border-border bg-card p-1 w-fit">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
              filter === f ? "bg-foreground/[0.08] text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04]"
            }`}
          >
            {f}
            {f !== "all" && <span className="ml-1 opacity-60">({list.filter((i) => i.status === f).length})</span>}
          </button>
        ))}
      </div>

      {err && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">{err}</p>
      )}

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="text-left font-medium px-4 py-3">Invoice #</th>
              <th className="text-left font-medium px-4 py-3 hidden sm:table-cell">Client</th>
              <th className="text-left font-medium px-4 py-3 hidden md:table-cell">For</th>
              <th className="text-left font-medium px-4 py-3">Status</th>
              <th className="text-right font-medium px-4 py-3">Total</th>
              <th className="text-right font-medium px-4 py-3 hidden lg:table-cell">Issued</th>
              <th className="text-right font-medium px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground text-sm">Loading invoices…</td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                  <FileText className="h-8 w-8 mx-auto mb-2 text-foreground/20" />
                  <p className="text-sm font-medium">No invoices {filter !== "all" ? `(${filter})` : "yet"}</p>
                  <p className="text-xs mt-1">Generate one from a won deal to get started.</p>
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.id} className="border-b border-border last:border-0 hover:bg-foreground/[0.02]">
                  <td className="px-4 py-3">
                    <Link href={`/my/sales/quote?invoice=${inv.id}`} className="font-medium text-foreground hover:text-[#74ddc7]">
                      {inv.invoice_number}
                    </Link>
                    <div className="text-[11px] text-muted-foreground sm:hidden">{inv.agency?.name ?? inv.client?.name ?? "—"}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden sm:table-cell">{inv.agency?.name ?? inv.client?.name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell truncate max-w-[200px]">{inv.title ?? inv.invoice_number}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${STATUS_STYLES[inv.status]}`}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-foreground">{formatCurrency(inv.total ?? 0)}</td>
                  <td className="px-4 py-3 text-right text-muted-foreground text-xs hidden lg:table-cell">{formatDate(inv.issue_date)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link
                        href={`/my/sales/quote?invoice=${inv.id}`}
                        className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground hover:bg-foreground/[0.04] transition-colors"
                        title="View / print"
                      >
                        <Printer className="h-3 w-3" />
                        View
                      </Link>
                      {inv.status !== "void" && (
                        <button
                          type="button"
                          onClick={() => { setErr(null); setManaging(inv.id); }}
                          className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-semibold text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                        >
                          <CreditCard className="h-3 w-3" /> Payment
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {managed && (
        <PaymentDialog
          key={managed.id + managed.status}
          invoice={managed}
          busy={busy === managed.id}
          error={err}
          onClose={() => setManaging(null)}
          onStatus={async (status, method, ref) => {
            if (await call(managed.id, "sales_set_invoice_status", { p_invoice: managed.id, p_status: status, p_method: method ?? null, p_ref: ref ?? null })) setManaging(null);
          }}
          onLink={async (url) => {
            const { error } = await createClient().from("sales_invoices").update({ pay_url: url || null }).eq("id", managed.id).select("id").single();
            if (error) { setErr(error.message.includes("pay_url") ? "The link has to start with https://" : error.message); return; }
            toast.success(url ? "The client now sees a Pay online button." : "Link removed.");
            await reload();
          }}
        />
      )}

      {/* Generate-from-deal picker */}
      {picking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h2 className="text-lg font-bold text-foreground">Generate invoice from a won deal</h2>
              <button type="button" onClick={() => setPicking(false)} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4 space-y-2">
              {wonDeals.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No deals in the <span className="font-semibold">won</span> stage. Advance a deal to “won” in the{" "}
                  <Link href="/my/sales/deals" className="text-[#74ddc7] hover:underline">pipeline</Link> first.
                </p>
              ) : (
                wonDeals.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => generateFromDeal(d)}
                    disabled={busy === d.id}
                    className="w-full text-left rounded-lg border border-border bg-background p-3 hover:border-[#74ddc7]/40 transition-colors disabled:opacity-50 flex items-center gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground truncate">{d.title}</p>
                      <p className="text-xs text-muted-foreground">{d.client?.name ?? "No client"} · {(d.items ?? []).length} line item(s)</p>
                    </div>
                    <span className="text-sm font-bold text-[#74ddc7]">{formatCurrency(d.subtotal ?? 0)}</span>
                    {busy === d.id && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const METHODS = { check: "Check", card: "Card or payment link", ach: "Bank transfer", cash: "Cash", other: "Other" };

function PaymentDialog({ invoice: i, busy, error, onClose, onStatus, onLink }: {
  invoice: Invoice; busy: boolean; error: string | null; onClose: () => void;
  onStatus: (status: InvStatus, method?: string, ref?: string) => Promise<void>; onLink: (url: string) => Promise<void>;
}) {
  const [method, setMethod] = useState("check");
  const [ref, setRef] = useState("");
  const [url, setUrl] = useState(i.pay_url ?? "");
  const [voiding, setVoiding] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{i.invoice_number}, {formatCurrency(i.total ?? 0)}</DialogTitle>
          <DialogDescription>{i.agency?.name ?? i.client?.name}</DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        {i.status === "paid" ? (
          <div className="space-y-4 text-sm">
            <p className="text-foreground">Paid{i.paid_on && ` ${formatDate(i.paid_on)}`}{i.paid_method && `, ${METHODS[i.paid_method as keyof typeof METHODS]}`}{i.paid_ref && `, ${i.paid_ref}`}.</p>
            <Button variant="outline" disabled={busy} onClick={() => void onStatus("unpaid")}>Entered by mistake, mark unpaid</Button>
          </div>
        ) : (
          <div className="space-y-6 text-sm">
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void onStatus("paid", method, ref); }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="pay-method">Paid by</Label>
                  <select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-foreground">
                    {Object.entries(METHODS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select></div>
                <div className="space-y-1.5"><Label htmlFor="pay-ref">Check number or reference</Label><Input id="pay-ref" maxLength={120} value={ref} onChange={(e) => setRef(e.target.value)} /></div>
              </div>
              <Button type="submit" disabled={busy}>Mark paid</Button>
            </form>
            <form className="space-y-3 border-t border-border pt-5" onSubmit={(e) => { e.preventDefault(); void onLink(url.trim()); }}>
              <div className="space-y-1.5"><Label htmlFor="pay-url">Online payment link</Label><Input id="pay-url" type="url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></div>
              <p className="text-muted-foreground">Make a link for {formatCurrency(i.total ?? 0)} with your payment company and paste it here.</p>
              <Button type="submit" variant="outline" disabled={url.trim() === (i.pay_url ?? "")}>Save link</Button>
            </form>
            <div className="border-t border-border pt-5">
              {voiding ? <div className="flex items-center gap-3"><Button variant="destructive" disabled={busy} onClick={() => void onStatus("void")}>Cancel this invoice</Button><Button variant="ghost" onClick={() => setVoiding(false)}>Keep it</Button></div>
                : <Button variant="ghost" onClick={() => setVoiding(true)}>Cancel invoice</Button>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
