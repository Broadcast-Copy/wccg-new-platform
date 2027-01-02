"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSupabase } from "@/components/providers/supabase-provider";
import { money, shortDate } from "@/lib/advertiser-portal";
import { SITE_HOST, STATION_ADDRESS } from "@/lib/site";

/** Invoices as the payer sees them: an advertiser (client_id) or an agency
 *  (agency_id). The database decides which rows they may read (122, 132). */

interface Invoice {
  id: string; invoice_number: string; status: "unpaid" | "paid" | "void"; title: string | null;
  subtotal: number; total: number; issue_date: string; due_date: string | null;
  period_from: string | null; period_to: string | null; pay_url: string | null; paid_on: string | null;
  items: { id: string; description: string | null; qty: number; unit_price: number; line_total: number }[];
}

const STATUS = { unpaid: "Unpaid", paid: "Paid", void: "Cancelled" };
const PRINT_CSS =
  "@media print { body * { visibility: hidden !important; } #print-doc, #print-doc * { visibility: visible !important; } #print-doc { position: absolute; left: 0; top: 0; width: 100%; margin: 0; box-shadow: none !important; border: 0 !important; } }";

export function ClientInvoices({ column, id, billTo }: { column: "client_id" | "agency_id"; id: string; billTo: string }) {
  const { supabase } = useSupabase();
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await supabase.from("sales_invoices")
        .select("id, invoice_number, status, title, subtotal, total, issue_date, due_date, period_from, period_to, pay_url, paid_on, items:sales_invoice_items(id, description, qty, unit_price, line_total)")
        .eq(column, id).order("issue_date", { ascending: false });
      if (!active) return;
      if (error) setFailed(true); else setInvoices((data ?? []) as Invoice[]);
    })();
    return () => { active = false; };
  }, [supabase, column, id]);

  if (failed) return <p role="alert" className="py-10 text-sm text-muted-foreground">We could not load your invoices. Refresh the page to try again.</p>;
  if (!invoices) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const open = invoices.find((i) => i.id === openId);
  if (open) return <InvoiceDoc invoice={open} billTo={billTo} onClose={() => setOpenId(null)} />;

  const owed = invoices.filter((i) => i.status === "unpaid").reduce((s, i) => s + i.total, 0);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{invoices.length === 0 ? "No invoices yet. They appear here as soon as the station makes one." : <>You owe <strong className="text-foreground">{money(owed)}</strong>.</>}</p>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card empty:hidden">
        {invoices.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => setOpenId(i.id)} className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 text-left hover:bg-foreground/[0.03]">
              <span>
                <span className="block font-medium text-foreground">{i.title || i.invoice_number}</span>
                <span className="block text-sm text-muted-foreground">{i.invoice_number}, {i.status === "unpaid" && i.due_date ? `due ${shortDate(i.due_date)}` : `issued ${shortDate(i.issue_date)}`}</span>
              </span>
              <span className="flex items-center gap-4 text-sm"><span className={i.status === "unpaid" ? "text-foreground" : "text-muted-foreground"}>{STATUS[i.status]}</span><span className="font-semibold tabular-nums text-foreground">{money(i.total)}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function InvoiceDoc({ invoice: i, billTo, onClose }: { invoice: Invoice; billTo: string; onClose: () => void }) {
  return (
    <div className="space-y-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button variant="ghost" onClick={onClose}><ArrowLeft className="mr-1.5 h-4 w-4" /> All invoices</Button>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => window.print()}><Printer className="mr-1.5 h-4 w-4" /> Print or save</Button>
          {i.status === "unpaid" && i.pay_url && (
            <Button asChild><a href={i.pay_url} target="_blank" rel="noopener noreferrer">Pay {money(i.total)} online <ExternalLink className="ml-1.5 h-4 w-4" /></a></Button>
          )}
        </div>
      </div>

      <div id="print-doc" className="mx-auto max-w-3xl rounded-xl border border-border bg-white p-6 text-sm text-zinc-800 sm:p-10">
        <div className="flex flex-wrap justify-between gap-4 border-b border-zinc-200 pb-6">
          <div><p className="text-2xl font-black text-zinc-900">WCCG 104.5 FM</p><p className="text-zinc-600">{STATION_ADDRESS}</p><p className="text-zinc-600">{SITE_HOST}</p></div>
          <div className="sm:text-right"><p className="text-xl font-bold text-zinc-900">Invoice {i.invoice_number}</p><p>Issued {shortDate(i.issue_date)}</p>{i.due_date && <p>Due {shortDate(i.due_date)}</p>}</div>
        </div>
        <div className="mt-6">
          <p className="font-semibold text-zinc-900">{billTo}</p>
          {i.title && <p>{i.title}</p>}
          {i.period_from && <p>Spots aired {shortDate(i.period_from)} to {shortDate(i.period_to)}</p>}
        </div>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b border-zinc-300 text-left text-zinc-600"><th className="py-2 font-medium">Item</th><th className="py-2 pl-3 text-right font-medium">Count</th><th className="py-2 pl-3 text-right font-medium">Price</th><th className="py-2 pl-3 text-right font-medium">Amount</th></tr></thead>
            <tbody>
              {i.items.map((x) => (
                <tr key={x.id} className="border-b border-zinc-100"><td className="py-2.5">{x.description}</td><td className="py-2.5 pl-3 text-right tabular-nums">{x.qty}</td><td className="py-2.5 pl-3 text-right tabular-nums">{money(x.unit_price)}</td><td className="py-2.5 pl-3 text-right tabular-nums">{money(x.line_total)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-right text-lg font-bold text-zinc-900">{i.status === "paid" ? "Total" : "Total due"} {money(i.total)}</p>
        <p className="mt-8 text-zinc-600">
          {i.status === "paid" ? `Paid${i.paid_on ? ` ${shortDate(i.paid_on)}` : ""}. Thank you.`
            : i.status === "void" ? "This invoice was cancelled. Nothing is owed."
            : `Make checks payable to WCCG 104.5 FM and mail them to ${STATION_ADDRESS}. Write ${i.invoice_number} on the check. Questions? Call (910) 484-4932.`}
        </p>
      </div>
    </div>
  );
}
