"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Search } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { display } from "@/components/places/display-font";
import { RewardTicket } from "@/components/places/reward-ticket";
import { createClient } from "@/lib/supabase/client";
import { searchTerm } from "@/lib/places";

interface Row {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string | null;
  owner_id: string | null;
}
const COLUMNS = "id, slug, name, category, city, owner_id";

export function ClaimClient() {
  const [user, setUser] = useState<User | null>(null);
  const [rate, setRate] = useState(100);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Row[] | null>(null);
  const [place, setPlace] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void (async () => {
      const slug = new URLSearchParams(window.location.search).get("place");
      const [u, s, p] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("place_reward_settings").select("points_per_dollar").maybeSingle(),
        slug ? supabase.from("directory_listings").select(COLUMNS).eq("slug", slug).eq("status", "ACTIVE").maybeSingle() : null,
      ]);
      if (!active) return;
      setUser(u.data.user ?? null);
      if (s.data) setRate(s.data.points_per_dollar);
      if (p?.data) setPlace(p.data as Row);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const term = searchTerm(query);
    let active = true;
    const timer = setTimeout(async () => {
      if (term.length < 2) {
        if (active) setResults(null);
        return;
      }
      const { data } = await createClient()
        .from("directory_listings")
        .select(COLUMNS)
        .eq("status", "ACTIVE")
        .ilike("name", `%${term}%`)
        .order("name")
        .limit(8);
      if (active) setResults((data ?? []) as Row[]);
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!place) return;
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setBusy(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("submit_place_claim", {
      p_place: place.id,
      p_name: text("name"),
      p_role: text("role"),
      p_phone: text("phone"),
      p_email: text("email"),
      p_note: text("note"),
    });
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else setSent(true);
  }

  const loginHref = `/login?next=${encodeURIComponent(`/places/claim${place ? `?place=${place.slug}` : ""}`)}`;

  return (
    <div className="space-y-14 pb-10">
      <header className="grid items-center gap-10 bg-[#7401df] px-6 py-10 text-white sm:px-10 lg:grid-cols-[1.25fr_1fr] lg:py-14">
        <div>
          <h1 className={`${display.className} text-balance text-5xl font-extrabold leading-[0.9] md:text-7xl`}>
            Turn WCCG listeners into your customers
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed">
            Claim your page for free. Listeners earn points for tuning in, and you give them a reason to spend those points with you.
          </p>
        </div>
        <figure className="space-y-3">
          <RewardTicket title="$5 off any plate" place="Your restaurant" cost={5 * rate} />
          <figcaption className="text-sm">An example of the reward listeners would see.</figcaption>
        </figure>
      </header>

      <section id="claim" className="grid gap-10 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-5">
          {sent ? (
            <div className="space-y-4" role="status">
              <h2 className={`${display.className} flex items-center gap-3 text-4xl font-extrabold leading-none`}>
                <Check className="h-8 w-8 text-primary" /> Claim sent
              </h2>
              <p className="text-lg">The station will check that {place?.name} is yours, and may call the number you gave. You&apos;ll get a notification here when it&apos;s answered.</p>
              <Button asChild className="h-11"><Link href="/my/business">See my claims</Link></Button>
            </div>
          ) : !place ? (
            <>
              <h2 className={`${display.className} text-4xl font-extrabold leading-none`}>Find your business</h2>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  aria-label="Business name"
                  placeholder="Business name"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-12 pl-10 text-base"
                />
              </div>
              {results && (
                <ul className="divide-y divide-border border-y border-border">
                  {results.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.name}</p>
                        <p className="truncate text-sm text-muted-foreground">{[r.category, r.city].filter(Boolean).join(", ")}</p>
                      </div>
                      {r.owner_id ? (
                        <span className="shrink-0 text-sm text-muted-foreground">Already claimed</span>
                      ) : (
                        <Button variant="outline" className="h-11 shrink-0" onClick={() => setPlace(r)}>This is mine</Button>
                      )}
                    </li>
                  ))}
                  {results.length === 0 && (
                    <li className="py-4 text-muted-foreground">
                      We don&apos;t have that one yet.{" "}
                      <Link href="/my/directory" className="font-semibold text-foreground underline underline-offset-4">Add your business</Link>
                    </li>
                  )}
                </ul>
              )}
            </>
          ) : (
            <>
              <div>
                <h2 className={`${display.className} text-4xl font-extrabold leading-none`}>Claim {place.name}</h2>
                <button type="button" className="mt-2 text-sm underline underline-offset-4" onClick={() => setPlace(null)}>
                  Choose a different business
                </button>
              </div>
              {place.owner_id ? (
                <p>This page is already claimed. If that&apos;s wrong, <Link href="/contact" className="font-semibold underline underline-offset-4">tell the station</Link>.</p>
              ) : !user ? (
                <div className="space-y-3">
                  <p>Sign in first, so the page can be linked to you.</p>
                  <Button asChild className="h-11 bg-[#7401df] px-6 text-white hover:bg-[#6200bd]"><Link href={loginHref}>Sign in</Link></Button>
                </div>
              ) : (
                <form onSubmit={submit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="name" label="Your name" autoComplete="name" required />
                    <Field id="role" label="Your role, such as owner or manager" required />
                    <Field id="phone" label="Phone number we can call" type="tel" autoComplete="tel" required />
                    <Field id="email" label="Business email (optional)" type="email" autoComplete="email" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="note">Anything that helps us confirm it&apos;s yours (optional)</Label>
                    <Textarea id="note" name="note" rows={3} maxLength={1000} />
                  </div>
                  {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
                  <Button type="submit" disabled={busy} className="h-12 bg-[#7401df] px-6 text-base text-white hover:bg-[#6200bd]">
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send my claim
                  </Button>
                  <p className="text-sm text-muted-foreground">Only station staff see these contact details.</p>
                </form>
              )}
            </>
          )}
        </div>

        <div className="space-y-5 lg:border-l lg:border-border lg:pl-10">
          <h2 className={`${display.className} text-4xl font-extrabold leading-none`}>How points work for you</h2>
          <ol className="list-decimal space-y-4 pl-5 marker:font-semibold">
            <li className="pl-2">You choose the reward and what it&apos;s worth. The station approves it before listeners see it.</li>
            <li className="pl-2">A listener uses points at your counter and gets a code on their phone.</li>
            <li className="pl-2">Your cashier types the code into a page on any phone or tablet. No app and no login.</li>
          </ol>
          <p>You cover the reward, so you set a monthly limit and how often one person can use it. You see how many people came in and how many came back.</p>
          <p className="text-muted-foreground">Any business can claim a page now. Points rewards are opening to restaurants first.</p>
        </div>
      </section>
    </div>
  );
}

function Field({ id, label, ...props }: { id: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="flex flex-col justify-end space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} maxLength={200} className="h-11" {...props} />
    </div>
  );
}
