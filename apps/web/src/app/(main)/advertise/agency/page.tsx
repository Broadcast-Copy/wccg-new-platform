"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSupabase } from "@/components/providers/supabase-provider";
import { useAgency } from "@/components/agency/agency-gate";
import { StatePill } from "@/components/agency/order-parts";
import { money, shortDate } from "@/lib/advertiser-portal";
import { ORDER_SELECT, type Order } from "@/lib/agency-portal";

interface Progress { order_id: string; aired: number; booked: number; waiting: number; problem: number }

/** How much of an order has aired, is on the log, and is still to come. */
function ProgressBar({ p }: { p: Progress }) {
  const total = p.aired + p.booked + p.waiting + p.problem;
  if (!total) return null;
  const part = (n: number, c: string) => n > 0 && <span className={c} style={{ width: `${(n / total) * 100}%` }} />;
  return (
    <span className="block w-full sm:w-56">
      <span aria-hidden className="flex h-2.5 bg-[var(--ordered)]">{part(p.aired, "bg-[var(--on-air)]")}{part(p.booked, "bg-foreground")}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{p.aired} aired, {p.booked} on the log{p.problem > 0 && `, ${p.problem} to make up`}</span>
    </span>
  );
}

export default function AgencyOrdersPage() {
  const { supabase } = useSupabase();
  const { agency } = useAgency();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [progress, setProgress] = useState<Map<string, Progress>>(new Map());
  const [failed, setFailed] = useState(false);
  const [client, setClient] = useState("");

  useEffect(() => {
    let active = true;
    void (async () => {
      const [{ data, error }, done] = await Promise.all([
        supabase.from("agency_orders").select(ORDER_SELECT).eq("agency_id", agency.id).order("created_at", { ascending: false }).limit(500),
        supabase.rpc("agency_progress", { p_agency: agency.id }),
      ]);
      if (!active) return;
      setProgress(new Map(((done.data ?? []) as Progress[]).map((x) => [x.order_id, x])));
      if (error) setFailed(true); else setOrders((data ?? []) as Order[]);
    })();
    return () => { active = false; };
  }, [supabase, agency.id]);

  if (failed) return <p role="alert" className="py-10 text-sm text-muted-foreground">We could not load your orders. Refresh the page to try again.</p>;
  if (!orders) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const clients = Object.entries(agency.client_names).sort((a, b) => a[1].localeCompare(b[1]));
  const shown = client ? orders.filter((o) => o.client_id === client) : orders;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {clients.length > 1 ? (
          <select aria-label="Client" value={client} onChange={(e) => setClient(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm text-foreground">
            <option value="">All clients</option>
            {clients.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        ) : <span />}
        <Button asChild><Link href="/advertise/agency/new"><Plus className="mr-1.5 h-4 w-4" /> New order</Link></Button>
      </div>
      {shown.length === 0 ? (
        <p className="max-w-md border-t-4 border-foreground pt-5 text-foreground">
          No orders yet. Start a new order to pick dates and times and see the price before you send it.
        </p>
      ) : (
        <ul className="divide-y divide-border border-y border-foreground/70">
          {shown.map((o) => (
            <li key={o.id}>
              <Link href={`/advertise/agency/order?id=${o.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-1 py-4 hover:bg-foreground/[0.03]">
                <span className="min-w-0 flex-1 basis-72">
                  <span className="figure block text-2xl font-bold leading-tight text-foreground">{agency.client_names[o.client_id]}: {o.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    Order {o.order_no}{o.estimate_no && `, estimate ${o.estimate_no}`}. {shortDate(o.starts_on)} to {shortDate(o.ends_on)}
                  </span>
                </span>
                {progress.has(o.id) && <ProgressBar p={progress.get(o.id) as Progress} />}
                <span className="flex items-center gap-4 text-sm text-foreground">
                  <span className="tabular-nums">{o.spots} spots, {money(o.net)} net</span>
                  <StatePill order={o} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
