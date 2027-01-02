"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSupabase } from "@/components/providers/supabase-provider";
import { InviteForm, usePortal } from "@/components/advertiser/portal-gate";
import { clockTime, dayAgo, fetchAirings, money, shortDate, type Airing, type Plan } from "@/lib/advertiser-portal";

interface Summary { airings: Airing[]; openRequests: number; owed: number; unpaid: number; plans: number; }

export default function AdvertiserPortalPage() {
  const { supabase } = useSupabase();
  const { client, reload } = usePortal();
  const [data, setData] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [airings, req, inv, plans] = await Promise.all([
          fetchAirings(supabase, client.id, dayAgo(30), dayAgo(0)),
          supabase.from("portal_requests").select("id", { count: "exact", head: true })
            .eq("client_id", client.id).in("status", ["new", "in_progress"]),
          supabase.from("sales_invoices").select("total").eq("client_id", client.id).eq("status", "unpaid"),
          supabase.rpc("portal_plans", { p_client: client.id }),
        ]);
        if (req.error || inv.error || plans.error) throw new Error("load failed");
        if (!active) return;
        const bills = (inv.data ?? []) as { total: number | null }[];
        setData({
          airings, openRequests: req.count ?? 0, unpaid: bills.length,
          plans: ((plans.data ?? []) as Plan[]).filter((p) => p.state === "open").length,
          owed: bills.reduce((sum, b) => sum + (b.total ?? 0), 0),
        });
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => { active = false; };
  }, [supabase, client.id]);

  if (failed) return <p role="alert" className="py-10 text-sm text-muted-foreground">We could not load your account. Refresh the page to try again.</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const latest = [...data.airings]
    .sort((a, b) => (b.aired_on + b.aired_at).localeCompare(a.aired_on + a.aired_at))
    .slice(0, 5);
  const cards = [
    { href: "/advertise/portal/airplay", label: "Spots aired, last 30 days", value: String(data.airings.length) },
    { href: "/advertise/portal/requests", label: "Open requests", value: String(data.openRequests) },
    { href: "/advertise/portal/invoices", label: data.unpaid === 1 ? "1 unpaid invoice" : `${data.unpaid} unpaid invoices`, value: money(data.owed) },
  ];

  return (
    <div className="space-y-6">
      {data.plans > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-bold text-foreground">{data.plans === 1 ? "A plan is" : `${data.plans} plans are`} waiting for your answer</h2>
          <Button asChild><Link href="/advertise/portal/plans">Review and approve</Link></Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#74ddc7]/40 bg-[#74ddc7]/10 p-6">
        <div>
          <h2 className="text-lg font-bold text-foreground">Ready to get back on the air?</h2>
          <p className="text-sm text-muted-foreground">Tell us your dates and what you want to say. We reply with a plan and a price before anything is booked.</p>
        </div>
        <Button asChild><Link href="/advertise/portal/requests">Request a campaign <ArrowRight className="ml-1.5 h-4 w-4" /></Link></Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="rounded-xl border border-border bg-card p-5 hover:border-input">
            <p className="text-2xl font-bold text-foreground">{c.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{c.label}</p>
          </Link>
        ))}
      </div>

      {data.airings.length > 0 && (
        <section className="rounded-xl border border-border bg-card">
          <h2 className="border-b border-border px-5 py-4 font-semibold text-foreground">Latest spots aired</h2>
          <ul className="divide-y divide-border">
            {latest.map((a) => (
              <li key={`${a.aired_on}${a.aired_at}${a.cart}`} className="flex flex-wrap justify-between gap-2 px-5 py-3 text-sm">
                <span className="font-medium text-foreground">{a.label}</span>
                <span className="text-muted-foreground">{shortDate(a.aired_on)}, {clockTime(a.aired_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="rounded-xl border border-border bg-card p-5">
        <summary className="cursor-pointer text-sm font-medium text-foreground">Add another business to this login</summary>
        <div className="mt-4"><InviteForm onDone={reload} /></div>
      </details>
    </div>
  );
}
