"use client";

/** Staff: answer claims, new pages and rewards, set what a point is worth, and see what works. */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { photoUrl } from "@/lib/place-photo";
import { dollars, OFFER_COLUMNS, PLACE_CATEGORIES, points, type PlaceOffer, type PlaceStats, type RewardSettings } from "@/lib/places";

interface Claim {
  id: string;
  contact_name: string;
  contact_role: string;
  contact_phone: string;
  contact_email: string | null;
  note: string | null;
  created_at: string;
  place: { name: string; slug: string; phone: string | null; address: string | null } | null;
}
interface NewPlace {
  id: string;
  name: string;
  category: string;
  address: string | null;
  city: string | null;
  phone: string | null;
}
type WaitingOffer = PlaceOffer & { place: { name: string } | null };
interface Data {
  claims: Claim[];
  places: NewPlace[];
  offers: WaitingOffer[];
  stats: PlaceStats[];
  settings: RewardSettings | null;
}

export default function BusinessPagesAdmin() {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void (async () => {
      const [c, p, o, st, s] = await Promise.all([
        supabase
          .from("place_claims")
          .select("id, contact_name, contact_role, contact_phone, contact_email, note, created_at, place:directory_listings(name, slug, phone, address)")
          .eq("status", "pending")
          .order("created_at"),
        supabase.from("directory_listings").select("id, name, category, address, city, phone").eq("status", "PENDING").order("created_at"),
        supabase.from("place_offers").select(`${OFFER_COLUMNS}, place:directory_listings(name)`).eq("status", "pending").order("created_at"),
        supabase.rpc("place_reward_stats"),
        supabase.from("place_reward_settings").select("*").maybeSingle(),
      ]);
      if (!active) return;
      setFailed((c.error ?? p.error ?? o.error ?? st.error ?? s.error)?.message ?? null);
      setData({
        claims: (c.data ?? []) as unknown as Claim[],
        places: (p.data ?? []) as NewPlace[],
        offers: (o.data ?? []) as unknown as WaitingOffer[],
        stats: (st.data ?? []) as PlaceStats[],
        settings: s.data as RewardSettings | null,
      });
    })();
    return () => {
      active = false;
    };
  }, [version]);

  async function call(fn: string, args: Record<string, unknown>, done: string) {
    setBusy(true);
    const { error } = await createClient().rpc(fn, args);
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success(done);
    reload();
  }

  /** Ask why, so the business knows what to fix. Cancel stops the decline. */
  function reasonFor(what: string): string | null {
    return window.prompt(`Why decline ${what}? The business will see this.`);
  }

  if (!data) return <p className="py-10 text-muted-foreground">Loading business pages…</p>;
  const waiting = data.claims.length + data.places.length + data.offers.length;

  return (
    <div className="space-y-12">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Business pages</h1>
        <p className="mt-1 text-muted-foreground">{waiting === 0 ? "Nothing is waiting for an answer." : `${waiting} waiting for an answer.`}</p>
        {failed && <p role="alert" className="mt-3 font-medium text-destructive">Some of this didn&apos;t load: {failed}</p>}
      </header>

      {data.claims.length > 0 && (
        <Queue title="Claims" help="Call the number already on the page, not only the one in the claim, before you approve.">
          {data.claims.map((c) => (
            <Item
              key={c.id}
              busy={busy}
              onApprove={() => call("review_place_claim", { p_claim: c.id, p_approve: true }, "Claim approved.")}
              onDecline={() => {
                const reason = reasonFor("this claim");
                if (reason !== null) void call("review_place_claim", { p_claim: c.id, p_approve: false, p_reason: reason }, "Claim declined.");
              }}
            >
              <p className="font-semibold">{c.place && <Link href={`/places/${c.place.slug}`} className="underline underline-offset-4">{c.place.name}</Link>}</p>
              <p>{c.contact_name}, {c.contact_role}. {c.contact_phone}{c.contact_email && `, ${c.contact_email}`}</p>
              <p className="text-sm text-muted-foreground">Number on the page: {c.place?.phone ?? "none"}</p>
              {c.note && <p className="text-sm">{c.note}</p>}
            </Item>
          ))}
        </Queue>
      )}

      {data.places.length > 0 && (
        <Queue title="New pages">
          {data.places.map((p) => (
            <Item
              key={p.id}
              busy={busy}
              onApprove={() => call("review_new_place", { p_place: p.id, p_approve: true }, "Page published.")}
              onDecline={() => {
                const reason = reasonFor(p.name);
                if (reason !== null) void call("review_new_place", { p_place: p.id, p_approve: false, p_reason: reason }, "Page declined.");
              }}
            >
              <p className="font-semibold">{p.name}</p>
              <p>{[p.category, p.address, p.city, p.phone].filter(Boolean).join(", ")}</p>
            </Item>
          ))}
        </Queue>
      )}

      {data.offers.length > 0 && (
        <Queue title="Rewards">
          {data.offers.map((o) => (
            <Item
              key={o.id}
              busy={busy}
              onApprove={() => call("set_place_offer_status", { p_offer: o.id, p_status: "active" }, "Reward is live.")}
              onDecline={() => {
                const reason = reasonFor("this reward");
                if (reason !== null) void call("set_place_offer_status", { p_offer: o.id, p_status: "rejected", p_reason: reason }, "Reward declined.");
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl(o.photo)} alt={`Photo sent for ${o.title}`} className="mb-2 h-48 w-40 rounded-xl object-cover" />
              <p className="font-semibold">{o.title} at {o.place?.name}</p>
              <p>Worth {dollars(o.value_cents)}, costs {points(o.points_cost)}. Up to {o.monthly_limit} a month, once every {o.days_between} days per person.</p>
              {o.terms && <p className="text-sm">{o.terms}</p>}
            </Item>
          ))}
        </Queue>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-bold">What works</h2>
        {data.stats.length === 0 ? (
          <p className="text-muted-foreground">No business has claimed a page yet. Results show here once one does.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-border">
                <tr>
                  {["Business", "Live rewards", "Used this month", "Worth this month", "Used in total", "Customers", "Came back", "Codes not used", ""].map((h, i) => (
                    <th key={h || "actions"} scope="col" className={`py-2 pr-4 font-semibold ${i ? "text-right" : ""}`}>{h || <span className="sr-only">Actions</span>}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {data.stats.map((s) => (
                  <tr key={s.place_id}>
                    <th scope="row" className="py-3 pr-4 font-semibold">
                      <Link href={`/places/${s.slug}`} className="underline underline-offset-4">{s.name}</Link>
                      <span className="block font-normal text-muted-foreground">{s.category}</span>
                    </th>
                    {[s.live_rewards, s.used_month, dollars(Number(s.value_month_cents)), s.used_total, s.customers, s.returning_customers, s.not_used].map((v, i) => (
                      <td key={i} className="py-3 pr-4 text-right">{v}</td>
                    ))}
                    <td className="py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Take ${s.name} back from its owner? Its rewards end and the counter link stops working.`))
                            void call("release_place", { p_place: s.place_id }, "The page is unclaimed again.");
                        }}
                      >
                        Remove owner
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data.settings && <Settings key={JSON.stringify(data.settings)} settings={data.settings} busy={busy} onSave={(args) => call("set_place_reward_settings", args, "Settings saved.")} />}
    </div>
  );
}

function Queue({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">{title}</h2>
      {help && <p className="text-sm text-muted-foreground">{help}</p>}
      <ul className="divide-y divide-border border-y border-border">{children}</ul>
    </section>
  );
}

function Item({ children, busy, onApprove, onDecline }: { children: React.ReactNode; busy: boolean; onApprove: () => void; onDecline: () => void }) {
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">{children}</div>
      <div className="flex shrink-0 gap-2">
        <Button disabled={busy} onClick={onApprove}>Approve</Button>
        <Button variant="outline" disabled={busy} onClick={onDecline}>Decline</Button>
      </div>
    </li>
  );
}

function Settings({ settings, busy, onSave }: { settings: RewardSettings; busy: boolean; onSave: (args: Record<string, unknown>) => void }) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [rate, setRate] = useState(String(settings.points_per_dollar));
  const [minutes, setMinutes] = useState(String(settings.code_minutes));
  const [everyone, setEveryone] = useState(settings.categories === null);
  const [categories, setCategories] = useState<string[]>(settings.categories ?? []);

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Points at businesses</h2>
      <form
        className="max-w-2xl space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            p_enabled: enabled,
            p_points_per_dollar: Math.round(Number(rate)),
            p_code_minutes: Math.round(Number(minutes)),
            p_categories: everyone ? null : categories,
          });
        }}
      >
        <Tick checked={enabled} onChange={setEnabled}>Listeners can spend points at businesses</Tick>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rate">Points for each $1 of reward</Label>
            <Input id="rate" type="number" min={1} max={100000} required value={rate} onChange={(e) => setRate(e.target.value)} />
            <p className="text-sm text-muted-foreground">A $5 reward costs {points(Math.max(1, Math.round(5 * Number(rate))))}. Saving reprices every reward.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="minutes">Minutes a code lasts</Label>
            <Input id="minutes" type="number" min={5} max={120} required value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </div>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Who can offer rewards</legend>
          <Tick checked={everyone} onChange={setEveryone}>Every type of business</Tick>
          {!everyone && (
            <div className="grid gap-2 pl-7 sm:grid-cols-2">
              {PLACE_CATEGORIES.map((c) => (
                <Tick key={c} checked={categories.includes(c)} onChange={(on) => setCategories(on ? [...categories, c] : categories.filter((x) => x !== c))}>{c}</Tick>
              ))}
            </div>
          )}
        </fieldset>
        <Button type="submit" disabled={busy}>Save settings</Button>
      </form>
    </section>
  );
}

function Tick({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[#7401df]" />
      {children}
    </label>
  );
}
