"use client";

/** Where an owner runs a claimed page: details, rewards, the counter link and results. */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { HEAD, RED, SHADE, Shot, Stamp, WORDS } from "@/components/places/flash";
import { text } from "@/components/places/fonts";
import { useAuth } from "@/hooks/use-auth";
import { createClient } from "@/lib/supabase/client";
import { DAYS, openText, type Hours } from "@/lib/hours";
import { photoUrl, uploadPlacePhoto } from "@/lib/place-photo";
import { dollars, points, realPhoto, OFFER_COLUMNS, type PlaceOffer, type PlaceStats, type RewardSettings } from "@/lib/places";

interface OwnedPlace {
  id: string;
  slug: string;
  name: string;
  category: string;
  status: string;
  description: string | null;
  address: string | null;
  city: string | null;
  zip_code: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  menu_url: string | null;
  image_url: string | null;
  hours: Hours | null;
}
interface Claim {
  id: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  place: { name: string } | null;
}
interface Data {
  places: OwnedPlace[];
  claims: Claim[];
  offers: PlaceOffer[];
  stats: PlaceStats[];
  settings: RewardSettings | null;
}

export default function MyBusinessPage() {
  const { user, isLoading } = useAuth();
  const userId = user?.id ?? null;
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const supabase = createClient();
    void (async () => {
      const [p, c, s, st] = await Promise.all([
        supabase
          .from("directory_listings")
          .select("id, slug, name, category, status, description, address, city, zip_code, phone, email, website, menu_url, image_url, hours")
          .eq("owner_id", userId)
          .order("name"),
        supabase.from("place_claims").select("id, status, reason, place:directory_listings(name)").eq("user_id", userId).neq("status", "approved").order("created_at", { ascending: false }),
        supabase.from("place_reward_settings").select("*").maybeSingle(),
        supabase.rpc("place_reward_stats"),
      ]);
      const places = (p.data ?? []) as OwnedPlace[];
      const o = places.length
        ? await supabase.from("place_offers").select(OFFER_COLUMNS).in("place_id", places.map((x) => x.id)).neq("status", "ended").order("created_at")
        : { data: [], error: null };
      if (!active) return;
      setFailed(!!(p.error || c.error || s.error || st.error || o.error));
      setData({
        places,
        claims: (c.data ?? []) as unknown as Claim[],
        offers: (o.data ?? []) as PlaceOffer[],
        stats: (st.data ?? []) as PlaceStats[],
        settings: s.data as RewardSettings | null,
      });
    })();
    return () => {
      active = false;
    };
  }, [userId, version]);

  if (isLoading || (user && !data)) return <p className="py-10 text-muted-foreground">Loading your business…</p>;
  if (!user) {
    return (
      <div className="space-y-4 py-10">
        <p>Sign in to manage your business page.</p>
        <Button asChild><Link href="/login?next=/my/business">Sign in</Link></Button>
      </div>
    );
  }
  if (!data) return null;

  const place = data.places.find((p) => p.id === chosen) ?? data.places[0];
  return (
    <div className={`${text.className} max-w-5xl space-y-12`}>
      {failed && (
        <p role="alert" className="rounded-lg border border-destructive px-4 py-3">
          Some of this didn&apos;t load. <button type="button" className="font-semibold underline" onClick={reload}>Try again</button>
        </p>
      )}

      {data.claims.length > 0 && (
        <ul className="space-y-2" aria-label="My claims">
          {data.claims.map((c) => (
            <li key={c.id} className="rounded-lg border border-border px-4 py-3">
              {c.status === "pending"
                ? `The station is checking your claim for ${c.place?.name ?? "a page"}.`
                : `Your claim for ${c.place?.name ?? "a page"} wasn't approved. ${c.reason ?? ""}`}
            </li>
          ))}
        </ul>
      )}

      {!place ? (
        <div className="space-y-4">
          <h1 className={`${HEAD} text-5xl`}>You don&apos;t manage a page yet</h1>
          <Button asChild className="h-11"><Link href="/places/claim">Find and claim your page</Link></Button>
        </div>
      ) : (
        <>
          <header className="space-y-3">
            {data.places.length > 1 && (
              <select aria-label="Business" value={place.id} onChange={(e) => setChosen(e.target.value)} className="h-11 rounded-lg border border-border bg-card px-3">
                {data.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            <h1 className={`${HEAD} text-5xl lg:text-6xl`}>{place.name}</h1>
            {place.status === "ACTIVE" ? (
              <Link href={`/places/${place.slug}`} className="font-semibold underline underline-offset-4">See my page</Link>
            ) : (
              <p className="text-muted-foreground">
                {place.status === "PENDING" ? "The station is checking this page. It isn't public yet." : "This page isn't public. Contact the station if that's wrong."}
              </p>
            )}
          </header>
          {place.status === "ACTIVE" && (
            <>
              <Results stats={data.stats.find((s) => s.place_id === place.id)} />
              <Rewards key={`r-${place.id}`} place={place} offers={data.offers.filter((o) => o.place_id === place.id)} settings={data.settings} onChange={reload} />
              <CounterLink key={`c-${place.id}`} placeId={place.id} />
            </>
          )}
          <Details key={`d-${place.id}`} place={place} onChange={reload} />
        </>
      )}
    </div>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className={`${HEAD} text-3xl`}>{children}</h2>;
}

function Results({ stats }: { stats?: PlaceStats }) {
  if (!stats || stats.used_total === 0) {
    return <p className="text-muted-foreground">Once customers start using points here, you&apos;ll see how many came in and how many came back.</p>;
  }
  return (
    <section className="space-y-3">
      <Heading>What points brought in</Heading>
      <p className="max-w-2xl text-lg leading-relaxed">
        {stats.used_month} {stats.used_month === 1 ? "reward was" : "rewards were"} used this month, worth {dollars(Number(stats.value_month_cents))}.
        Since you started, {stats.customers} {stats.customers === 1 ? "listener has" : "different listeners have"} come in and {stats.returning_customers} came back.
      </p>
    </section>
  );
}

const STATUS: Record<PlaceOffer["status"], string> = {
  active: "Live",
  pending: "Waiting for the station to approve",
  paused: "Paused",
  rejected: "Needs a change",
  ended: "Ended",
};

function Rewards({ place, offers, settings, onChange }: { place: OwnedPlace; offers: PlaceOffer[]; settings: RewardSettings | null; onChange: () => void }) {
  const [editing, setEditing] = useState<PlaceOffer | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = !settings?.categories || settings.categories.includes(place.category);

  async function setStatus(offer: PlaceOffer, status: string) {
    setBusy(true);
    const { error: e } = await createClient().rpc("set_place_offer_status", { p_offer: offer.id, p_status: status });
    setBusy(false);
    if (e) toast.error(e.message);
    onChange();
  }

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error: rpcError } = await createClient().rpc("save_place_offer", {
      p_offer: editing && editing !== "new" ? editing.id : null,
      p_place: place.id,
      p_title: String(form.get("title") ?? ""),
      p_terms: String(form.get("terms") ?? ""),
      p_value_cents: Math.round(Number(form.get("value")) * 100),
      p_monthly_limit: Math.round(Number(form.get("limit"))),
      p_days_between: Math.round(Number(form.get("days"))),
      p_photo: String(form.get("photo") ?? ""),
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setEditing(null);
    toast.success("Sent to the station for approval.");
    onChange();
  }

  const current = editing && editing !== "new" ? editing : null;
  return (
    <section className="space-y-5">
      <Heading>Rewards for listeners</Heading>
      {!open && offers.length === 0 ? (
        <p className="text-muted-foreground">Points rewards aren&apos;t open to {place.category.toLowerCase()} yet. Your page still works, and you&apos;ll be able to add a reward here when they open.</p>
      ) : (
        <>
          <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((o) => (
              <li key={o.id} className="space-y-2.5">
                <div className={`relative flex h-96 flex-col justify-end overflow-hidden rounded-2xl text-white ${o.status === "active" ? "" : "grayscale"}`}>
                  <Shot src={photoUrl(o.photo)} shade={SHADE} />
                  <div className={WORDS}>
                    <h3 className={`${HEAD} text-[1.875rem] [overflow-wrap:anywhere]`}>{o.title}</h3>
                    <p className="mt-2 text-white/85">{points(o.points_cost)}</p>
                  </div>
                </div>
                {o.terms && <p className="text-sm">{o.terms}</p>}
                <p className="text-sm"><span className="font-semibold">{STATUS[o.status]}.</span> {o.reason} Up to {o.monthly_limit} a month, once every {o.days_between} days per person.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(null); setEditing(o); }}>Edit</Button>
                  {o.status === "active" && <Button variant="outline" size="sm" disabled={busy} onClick={() => setStatus(o, "paused")}>Pause</Button>}
                  {o.status === "paused" && o.approved_at && <Button variant="outline" size="sm" disabled={busy} onClick={() => setStatus(o, "active")}>Resume</Button>}
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => setStatus(o, "ended")}>End</Button>
                </div>
              </li>
            ))}
          </ul>
          {editing ? (
            <form key={current?.id ?? "new"} onSubmit={save} className="max-w-2xl space-y-5 rounded-2xl border border-border p-5">
              <PhotoField id="photo" placeId={place.id} label="Photo of what they get" help="Use your phone, get close and turn the flash on. This is what listeners see first." value={current?.photo ?? null} src={photoUrl} />
              <FormField id="title" label="What the customer gets" placeholder="$5 off any plate" defaultValue={current?.title} maxLength={80} required />
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField id="value" label="Worth, in dollars" type="number" min={1} max={100} step="0.01" defaultValue={current ? current.value_cents / 100 : 5} required />
                <FormField id="limit" label="Most per month" type="number" min={1} max={1000} defaultValue={current?.monthly_limit ?? 25} required />
                <FormField id="days" label="Days between uses" type="number" min={1} max={365} defaultValue={current?.days_between ?? 30} required />
              </div>
              <FormField id="terms" label="Conditions (optional)" placeholder="Dine in only, not with other offers" defaultValue={current?.terms ?? ""} maxLength={300} />
              <p className="text-sm text-muted-foreground">
                Listeners pay {settings?.points_per_dollar ?? 100} points for each dollar. You cover the reward itself.{current?.status === "active" && " Saving takes this reward down until the station approves the change."}
              </p>
              {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Send for approval</Button>
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              </div>
            </form>
          ) : (
            open && offers.length < 5 && <Button className="h-11" onClick={() => { setError(null); setEditing("new"); }}>Add a reward</Button>
          )}
        </>
      )}
    </section>
  );
}

function CounterLink({ placeId }: { placeId: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(reset: boolean) {
    if (reset && !window.confirm("The old link stops working on every device. Make a new one?")) return;
    setBusy(true);
    const { data, error } = await createClient().rpc("place_counter_key", { p_place: placeId, p_reset: reset });
    setBusy(false);
    if (error || !data) toast.error(error?.message ?? "This page has no counter link. Contact the station.");
    else setUrl(`${window.location.origin}/counter#${data}`);
  }

  return (
    <section className="space-y-4">
      <Heading>Counter page</Heading>
      <p className="max-w-2xl">Open this on the phone or tablet at your register. Anyone with the link can accept codes for you, so share it only with staff.</p>
      {url ? (
        <div className="space-y-3">
          <Input readOnly aria-label="Counter link" value={url} onFocus={(e) => e.target.select()} className="h-11 max-w-2xl" />
          <div className="flex flex-wrap gap-2">
            <Button asChild><a href={url} target="_blank" rel="noopener noreferrer">Open counter page</a></Button>
            <Button
              variant="outline"
              onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied."), () => toast.error("Select the link and copy it."))}
            >
              Copy link
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => load(true)}>Replace link</Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" className="h-11" disabled={busy} onClick={() => load(false)}>Show counter link</Button>
      )}
    </section>
  );
}

const DETAIL_FIELDS = ["name", "description", "address", "city", "zip_code", "phone", "email", "website", "menu_url", "image_url"] as const;

function Details({ place, onChange }: { place: OwnedPlace; onChange: () => void }) {
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = Object.fromEntries(DETAIL_FIELDS.map((f) => [f, String(form.get(f) ?? "").trim() || null]));
    const hours: Hours = DAYS.map((_, i) => (form.get(`open-${i}`) && form.get(`close-${i}`) ? `${form.get(`open-${i}`)}-${form.get(`close-${i}`)}` : null));
    setBusy(true);
    const { data, error } = await createClient()
      .from("directory_listings")
      .update({ ...values, hours: hours.some(Boolean) ? hours : null }).eq("id", place.id).select("id");
    setBusy(false);
    if (error || !data?.length) toast.error(error?.message ?? "You no longer manage this page.");
    else {
      toast.success("Page saved.");
      onChange();
    }
  }

  return (
    <section className="space-y-5">
      <Heading>Page details</Heading>
      <form onSubmit={save} className="max-w-3xl space-y-5">
        <PhotoField id="image_url" placeId={place.id} label="Main photo" help="Your front, your dining room or your best plate. Wide photos work best." value={realPhoto(place.image_url)} src={(v) => v} save={photoUrl} />
        <FormField id="name" label="Business name" defaultValue={place.name} required />
        <FormArea id="description" label="What you're known for" defaultValue={place.description} />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <FormField id="address" label="Street address" defaultValue={place.address ?? ""} />
          <FormField id="city" label="City" defaultValue={place.city ?? ""} />
          <FormField id="zip_code" label="ZIP code" defaultValue={place.zip_code ?? ""} />
        </div>
        <HoursField hours={place.hours} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="phone" label="Phone" type="tel" defaultValue={place.phone ?? ""} />
          <FormField id="email" label="Public email" type="email" defaultValue={place.email ?? ""} />
          <FormField id="website" label="Website" defaultValue={place.website ?? ""} />
          <FormField id="menu_url" label="Menu link" defaultValue={place.menu_url ?? ""} />
        </div>
        <Button type="submit" disabled={busy} className="h-11">{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save page</Button>
      </form>
    </section>
  );
}

/** Uploads as soon as a photo is picked, and hands the form its address. */
function PhotoField({
  id,
  placeId,
  label,
  help,
  value,
  src,
  save = (path) => path,
}: {
  id: string;
  placeId: string;
  label: string;
  help: string;
  value: string | null;
  /** Where to show the saved value from. */
  src: (value: string) => string;
  /** What to keep for a newly uploaded path. */
  save?: (path: string) => string;
}) {
  const [current, setCurrent] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      setCurrent(save(await uploadPlacePhoto(placeId, file)));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      {current && (
        <div className="relative h-44 w-36 shrink-0 overflow-hidden rounded-xl"><Shot src={src(current)} /></div>
      )}
      <div className="min-w-0 max-w-sm flex-1 basis-60 space-y-2.5">
        <p className="text-lg font-bold">{label}</p>
        <p className="text-muted-foreground">{help}</p>
        <label className={`${RED} h-12 cursor-pointer px-5 text-base has-focus-visible:outline-3 has-focus-visible:outline-foreground`}>
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />} {busy ? "Adding…" : current ? "Change photo" : "Add a photo"}
          <input type="file" accept="image/*" aria-label={label} disabled={busy} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
      </div>
      <input type="hidden" name={id} value={current ?? ""} />
    </div>
  );
}

function HoursField({ hours }: { hours: Hours | null }) {
  const [week, setWeek] = useState<Hours>(hours ?? Array(7).fill(null));
  const set = (day: number, value: string | null) => setWeek((w) => w.map((x, i) => (i === day ? value : x)));
  const stamp = openText(week.some(Boolean) ? week : null);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-lg font-bold">Hours</legend>
      <p className="text-muted-foreground">Put the closing time even when it&apos;s after midnight. Use the same time twice if you never close.</p>
      <ul className="max-w-xl">
        {[1, 2, 3, 4, 5, 6, 0].map((d, n, order) => {
          const [from, to] = week[d]?.split("-") ?? [];
          return (
            <li key={d} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-1.5">
              <label className="flex w-32 items-center gap-2.5">
                <input type="checkbox" checked={!!week[d]} onChange={(e) => set(d, e.target.checked ? (week[order[n - 1]] ?? "11:00-21:00") : null)} className="h-5 w-5 accent-[#e0141e]" />
                {DAYS[d]}
              </label>
              {week[d] ? (
                <span className="flex items-center gap-2">
                  <Input type="time" required name={`open-${d}`} aria-label={`${DAYS[d]} opens`} value={from} onChange={(e) => set(d, `${e.target.value}-${to}`)} className="h-11 w-32" />
                  to
                  <Input type="time" required name={`close-${d}`} aria-label={`${DAYS[d]} closes`} value={to} onChange={(e) => set(d, `${from}-${e.target.value}`)} className="h-11 w-32" />
                </span>
              ) : (
                <span className="text-muted-foreground">Closed</span>
              )}
            </li>
          );
        })}
      </ul>
      {stamp && <p className="inline-flex items-center rounded-xl bg-black px-4 py-3"><Stamp>{stamp}</Stamp></p>}
    </fieldset>
  );
}

function FormField({ id, label, ...props }: { id: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} maxLength={300} className="h-11" {...props} />
    </div>
  );
}

function FormArea({ id, label, defaultValue }: { id: string; label: string; defaultValue: string | null }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} name={id} rows={3} maxLength={1000} defaultValue={defaultValue ?? ""} />
    </div>
  );
}
