"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSupabase } from "@/components/providers/supabase-provider";
import { useAgency } from "@/components/agency/agency-gate";
import { CheckList, LinesTable, OrderFiles, Schedule, StatePill } from "@/components/agency/order-parts";
import { money, shortDate } from "@/lib/advertiser-portal";
import { ORDER_SELECT, type Order } from "@/lib/agency-portal";

function OrderView() {
  const { supabase } = useSupabase();
  const { agency } = useAgency();
  const id = useSearchParams().get("id");
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data } = id
        ? await supabase.from("agency_orders").select(ORDER_SELECT).eq("id", id).eq("agency_id", agency.id).maybeSingle()
        : { data: null };
      if (active) setOrder(data as Order | null);
    })();
    return () => { active = false; };
  }, [supabase, id, agency.id, version]);

  if (order === undefined) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!order) return <p className="py-10 text-sm text-muted-foreground">That order is not on this account. <Link href="/advertise/agency" className="text-foreground underline">See all orders</Link></p>;

  const cancel = async () => {
    const { data, error } = await supabase.rpc("agency_cancel_order", { p_order: order.id, p_reason: reason.trim() || null });
    if (error) { toast.error(error.message); return; }
    toast.success(data === "cancelled" ? "The order is cancelled." : "Sent. The station will confirm the last day.");
    setCancelling(false);
    reload();
  };
  const clientName = agency.client_names[order.client_id] ?? "Client";
  const open = order.status === "review" || order.status === "accepted";

  return (
    <div className="space-y-8">
      <div className="space-y-2 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-3xl font-bold leading-tight text-foreground">{clientName}: {order.title}</h2>
          <StatePill order={order} />
        </div>
        <p className="text-sm text-muted-foreground">
          Order {order.order_no}{order.estimate_no && `, estimate ${order.estimate_no}`}. {shortDate(order.starts_on)} to {shortDate(order.ends_on)}.
          {" "}{order.spots} spots, {money(order.gross)} gross, {money(order.net)} net after {Number(order.commission_pct)}% commission.
        </p>
        {order.station_note && <p className="whitespace-pre-wrap border-l-4 border-foreground pl-4 text-sm text-foreground"><span className="font-semibold">WCCG: </span>{order.station_note}</p>}
        {order.instructions && <p className="whitespace-pre-wrap text-sm text-foreground">{order.instructions}</p>}
      </div>

      {order.status === "review" && (
        <section className="space-y-3 border-l-4 border-amber-500 pl-5 print:hidden">
          <h3 className="text-2xl font-bold leading-tight text-foreground">The station is looking at this order</h3>
          <CheckList checks={order.checks} />
        </section>
      )}

      <style dangerouslySetInnerHTML={{ __html: "@media print { body * { visibility: hidden !important; } #print-doc, #print-doc * { visibility: visible !important; } #print-doc { position: absolute; left: 0; top: 0; width: 100%; } footer { display: none !important; } }" }} />
      <div id="print-doc"><Schedule order={order} clientName={clientName} agencyName={agency.name} printable /></div>

      <div className="space-y-8 print:hidden">
        <section className="space-y-3"><h3 className="text-2xl font-bold leading-tight text-foreground">What you ordered</h3><LinesTable order={order} /></section>
        <OrderFiles order={order} onChanged={reload} />
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5 print:hidden">
        <Button asChild variant="outline"><Link href={`/advertise/agency/new?from=${order.id}`}>Order again</Link></Button>
        {open && !order.cancel_requested_at && (cancelling ? (
          <>
            <Input aria-label="Reason" placeholder="Reason (optional)" maxLength={1000} className="w-64" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button variant="destructive" onClick={() => void cancel()}>{order.status === "review" ? "Cancel this order" : "Ask to cancel"}</Button>
            <Button variant="outline" onClick={() => setCancelling(false)}>Keep it</Button>
          </>
        ) : <Button variant="ghost" onClick={() => setCancelling(true)}>Cancel order</Button>)}
      </div>
    </div>
  );
}

export default function AgencyOrderPage() {
  return <Suspense><OrderView /></Suspense>;
}
