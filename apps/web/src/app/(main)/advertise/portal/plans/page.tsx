"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import { usePortal } from "@/components/advertiser/portal-gate";
import { money, shortDate, type Plan } from "@/lib/advertiser-portal";

const STATE: Record<Plan["state"], string> = {
  open: "Waiting for your answer", accepted: "Approved", declined: "Turned down", expired: "Expired", closed: "Closed",
};

export default function PortalPlansPage() {
  const { supabase } = useSupabase();
  const { client } = usePortal();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await supabase.rpc("portal_plans", { p_client: client.id });
      if (!active) return;
      setFailed(!!error);
      if (!error) setPlans((data ?? []) as Plan[]);
    })();
    return () => { active = false; };
  }, [supabase, client.id, version]);

  if (failed) return <p role="alert" className="py-10 text-sm text-muted-foreground">We could not load your plans. Refresh the page to try again.</p>;
  if (!plans) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (plans.length === 0) return <p className="py-10 text-sm text-muted-foreground">No plans yet. When you send a request, the station puts a plan and a price here for you to approve.</p>;
  return <div className="space-y-6">{plans.map((p) => <PlanCard key={p.id + p.version} plan={p} onAnswered={() => setVersion((v) => v + 1)} />)}</div>;
}

function PlanCard({ plan: p, onAnswered }: { plan: Plan; onAnswered: () => void }) {
  const { supabase } = useSupabase();
  const [name, setName] = useState("");
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const answer = async (accept: boolean) => {
    setBusy(true);
    const { error } = await supabase.rpc("portal_answer_plan", { p_deal: p.id, p_accept: accept, p_version: p.version, p_name: name, p_reason: reason });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(accept ? "Approved. We will get your commercial ready and book your spots." : "Thank you. We will follow up.");
    onAnswered();
  };

  return (
    <article className="space-y-5 rounded-xl border border-border bg-card p-5 text-sm sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">{p.plan.title}</h2>
          {p.plan.starts_on && <p className="text-muted-foreground">{shortDate(p.plan.starts_on)}{p.plan.ends_on && ` to ${shortDate(p.plan.ends_on)}`}</p>}
        </div>
        <p className="text-muted-foreground">{STATE[p.state]}{p.state === "open" && p.expires_on && `. Good through ${shortDate(p.expires_on)}`}</p>
      </header>
      <table className="w-full">
        <tbody className="divide-y divide-border">
          {p.plan.items.map((i, n) => (
            <tr key={n}><td className="py-2 text-foreground">{i.description}<span className="block text-muted-foreground">{i.qty} at {money(i.unit_price)}</span></td><td className="py-2 pl-4 text-right align-top tabular-nums text-foreground">{money(i.line_total)}</td></tr>
          ))}
          <tr className="text-base font-bold text-foreground"><td className="py-3">Total</td><td className="py-3 text-right tabular-nums">{money(p.plan.total)}</td></tr>
        </tbody>
      </table>
      {p.plan.terms && <p className="whitespace-pre-wrap text-foreground">{p.plan.terms}</p>}

      {p.state === "accepted" && <p className="text-muted-foreground">Approved by {p.accepted_name} on {shortDate(p.accepted_at)}.</p>}
      {p.state === "expired" && <p className="text-muted-foreground">Still interested? Send a request and we will update it.</p>}
      {p.state === "open" && (declining ? (
        <form className="space-y-3 border-t border-border pt-5" onSubmit={(e) => { e.preventDefault(); void answer(false); }}>
          <Label htmlFor={`why-${p.id}`}>What should we change? (optional)</Label>
          <Textarea id={`why-${p.id}`} rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex gap-3"><Button type="submit" variant="outline" disabled={busy}>Turn down this plan</Button><Button type="button" variant="ghost" onClick={() => setDeclining(false)}>Go back</Button></div>
        </form>
      ) : (
        <form className="space-y-3 border-t border-border pt-5" onSubmit={(e) => { e.preventDefault(); void answer(true); }}>
          <div className="max-w-sm space-y-1.5"><Label htmlFor={`name-${p.id}`}>Type your full name to approve</Label>
            <Input id={`name-${p.id}`} required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <p className="text-muted-foreground">By approving, you agree to this plan and its total. We send the invoice after you approve. Payment is due in 30 days.</p>
          <div className="flex flex-wrap gap-3"><Button type="submit" disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Approve {money(p.plan.total)}</Button><Button type="button" variant="ghost" onClick={() => setDeclining(true)}>Not this plan</Button></div>
        </form>
      ))}
    </article>
  );
}
