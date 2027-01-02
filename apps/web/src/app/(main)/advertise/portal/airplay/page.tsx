"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSupabase } from "@/components/providers/supabase-provider";
import { usePortal } from "@/components/advertiser/portal-gate";
import { clockTime, dayAgo, fetchAirings, shortDate, type Airing } from "@/lib/advertiser-portal";

const thisMonth = () => dayAgo(0).slice(0, 7);
const lastDay = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};

export default function AirplayPage() {
  const { supabase } = useSupabase();
  const { client } = usePortal();
  const [month, setMonth] = useState(thisMonth);
  const [result, setResult] = useState<{ month: string; rows: Airing[] | null; through: string | null } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [rows, through] = await Promise.all([
          fetchAirings(supabase, client.id, `${month}-01`, lastDay(month)),
          supabase.rpc("portal_airings_through"),
        ]);
        if (active) setResult({ month, rows, through: (through.data as string | null) ?? null });
      } catch {
        if (active) setResult({ month, rows: null, through: null });
      }
    })();
    return () => { active = false; };
  }, [supabase, client.id, month]);

  const current = result?.month === month ? result : null;
  const rows = current?.rows ?? null;
  const totals = useMemo(() => {
    const by = new Map<string, number>();
    for (const r of rows ?? []) by.set(r.label, (by.get(r.label) ?? 0) + 1);
    return [...by.entries()];
  }, [rows]);
  const title = new Date(`${month}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div className="space-y-5">
      <div className="print:hidden flex flex-wrap items-end justify-between gap-3">
        <label className="text-sm text-muted-foreground">
          Month
          <input
            type="month" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="mt-1 block rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
          />
        </label>
        <Button variant="outline" onClick={() => window.print()} disabled={!rows?.length}>
          <Printer className="mr-1.5 h-4 w-4" /> Print or save as PDF
        </Button>
      </div>

      <div>
        <h2 className="text-lg font-bold text-foreground">Spots aired, {title}</h2>
        <p className="hidden text-sm print:block">{client.name}, WCCG 104.5 FM, Fayetteville NC</p>
        <p className="text-sm text-muted-foreground">
          Taken from the station&apos;s on-air log. Times are Eastern.
          {current?.through && ` Complete through ${shortDate(current.through)}.`}
        </p>
      </div>

      {!current ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : !rows ? (
        <p role="alert" className="py-10 text-sm text-muted-foreground">We could not load this report. Refresh the page to try again.</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No spots are on record for your account in {title}. If you expected some, send us a question from the Requests tab.
        </p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <li className="font-bold text-foreground">Total: {rows.length}</li>
            {totals.map(([label, n]) => <li key={label} className="text-muted-foreground">{label}: {n}</li>)}
          </ul>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead className="bg-foreground/[0.04] text-left text-muted-foreground">
                <tr><th className="px-4 py-2.5 font-medium">Date</th><th className="px-4 py-2.5 font-medium">Time</th><th className="px-4 py-2.5 font-medium">Spot</th><th className="px-4 py-2.5 text-right font-medium">Length</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.aired_on}${r.aired_at}${r.cart}`} className="border-t border-border text-foreground">
                    <td className="whitespace-nowrap px-4 py-2">{shortDate(r.aired_on)}</td>
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums">{clockTime(r.aired_at)}</td>
                    <td className="px-4 py-2">{r.label}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.seconds == null ? "" : `${r.seconds} sec`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
