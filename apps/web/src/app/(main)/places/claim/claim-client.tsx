"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Camera, Check, Loader2, Minus, Plus, Search } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { HEAD, Night, PAD, RED, SHADE, Shot, WHITE, WORDS } from "@/components/places/flash";
import { PlaceRow } from "@/components/places/place-row";
import { createClient } from "@/lib/supabase/client";
import { PLACE_CATEGORIES, dollars, points, searchTerm } from "@/lib/places";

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
  const [open, setOpen] = useState<string[] | null>([]);
  const [kind, setKind] = useState("Restaurants");
  const [named, setNamed] = useState("");
  const [amount, setAmount] = useState(5);
  const [limit, setLimit] = useState(25);
  /** Their own photo, shown from this device only. */
  const [mine, setMine] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void (async () => {
      const slug = new URLSearchParams(window.location.search).get("place");
      const [u, s, p] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from("place_reward_settings").select("points_per_dollar, categories").maybeSingle(),
        slug ? supabase.from("directory_listings").select(COLUMNS).eq("slug", slug).eq("status", "ACTIVE").maybeSingle() : null,
      ]);
      if (!active) return;
      setUser(u.data.user ?? null);
      if (s.data) {
        setRate(s.data.points_per_dollar);
        setOpen(s.data.categories);
      }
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

  const reward = `$${amount} off ${NOUN[kind] ?? "your visit"}`;
  const cost = amount * rate;
  const name = named.trim() || (kind === "Restaurants" ? "Your restaurant" : "Your business");

  return (
    <Night>
      <header className="relative lg:min-h-[50rem]">
        <div className="relative h-[27rem] lg:absolute lg:inset-0 lg:h-auto">
          <Shot src="/images/places/owner.webp" focus="max-lg:object-[72%_50%]" eager shade="bg-[linear-gradient(#0000_40%,#080808)] lg:bg-[linear-gradient(#0000_75%,#080808),linear-gradient(90deg,#000d,#0000_68%)]" />
        </div>
        <div className={`${PAD} relative -mt-28 lg:mt-0 lg:max-w-[46rem] lg:pb-16 lg:pt-24`}>
          {sent ? (
            <div className="space-y-5 text-lg leading-snug" role="status">
              <h1 className={`${H1} flex items-center gap-3`}><Check className="h-12 w-12 shrink-0" strokeWidth={3.5} /> Claim sent</h1>
              <p>The station will check that {place?.name} is yours, and may call the number you gave. You&apos;ll get a notification here when it&apos;s answered.</p>
              <Link href="/my/business" className={WHITE}>See my claims</Link>
            </div>
          ) : !place ? (
            <>
              <h1 className={H1}>Put your place in front of 104.5</h1>
              <p className="mb-6 mt-4 max-w-[30rem] text-lg leading-snug text-white/90 lg:mt-5 lg:text-[1.375rem]">
                Claiming is free. You choose what listeners can get, and how many you give out each month.
              </p>
              <div className="max-w-xl">
                <label htmlFor="find" className="mb-2 block text-[1.0625rem] font-bold">Find your business</label>
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-black/60" />
                  <input id="find" type="search" placeholder="Business name" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} className={`${FIELD} h-16 pl-12 text-xl`} />
                </div>
                {results && (
                  <ul className="mt-2 rounded-2xl bg-[#080808]/90 px-4">
                    {results.map((r) => (
                      <li key={r.id}>
                        <PlaceRow
                          name={r.name}
                          detail={[r.category, r.city].filter(Boolean).join(", ")}
                          side={
                            r.owner_id ? (
                              <span className="text-white/65">Already claimed</span>
                            ) : (
                              <button type="button" className={`${WHITE} h-11 px-4 text-base`} aria-label={`Claim ${r.name}`} onClick={() => setPlace(r)}>Claim</button>
                            )
                          }
                        />
                      </li>
                    ))}
                    {results.length === 0 && (
                      <li className="py-4 text-lg">We don&apos;t have that one yet. <Link href="/my/directory" className="font-bold underline underline-offset-4">Add your business</Link></li>
                    )}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 className={`${H1} [overflow-wrap:anywhere]`}>Claim {place.name}</h1>
              <button type="button" className="mt-2 min-h-11 text-lg underline underline-offset-4" onClick={() => setPlace(null)}>Choose a different business</button>
              <div className="mt-4 max-w-xl text-lg leading-snug">
                {place.owner_id ? (
                  <p>This page is already claimed. If that&apos;s wrong, <Link href="/contact" className="font-bold underline underline-offset-4">tell the station</Link>.</p>
                ) : !user ? (
                  <div className="space-y-4">
                    <p>Sign in first, so the page can be linked to you.</p>
                    <Link href={loginHref} className={RED}>Sign in</Link>
                  </div>
                ) : (
                  <form onSubmit={submit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field id="name" label="Your name" autoComplete="name" required />
                      <Field id="role" label="Your role" placeholder="Owner or manager" required />
                      <Field id="phone" label="Phone we can call" type="tel" autoComplete="tel" required />
                      <Field id="email" label="Business email (optional)" type="email" autoComplete="email" />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="note" className={LABEL}>Anything that helps us confirm it&apos;s yours (optional)</label>
                      <textarea id="note" name="note" rows={3} maxLength={1000} className={`${FIELD} py-3`} />
                    </div>
                    {error && <p role="alert" className="font-bold">{error}</p>}
                    <button type="submit" disabled={busy} className={`${RED} w-full sm:w-auto`}>
                      {busy && <Loader2 className="h-5 w-5 animate-spin" />} Send my claim
                    </button>
                    <p className="text-base text-white/75">Only station staff see these contact details.</p>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      <ol className={`${PAD} grid gap-x-9 gap-y-7 pt-14 sm:grid-cols-2 lg:grid-cols-4`}>
        {STEPS.map(([title, text]) => (
          <li key={title} className="border-t-2 border-white pt-4">
            <h2 className={`${HEAD} text-[1.75rem]`}>{title}</h2>
            <p className="mt-2 text-lg leading-snug text-white/75">{text}</p>
          </li>
        ))}
      </ol>

      <section className={`${PAD} grid items-center gap-x-20 gap-y-8 pt-20 lg:grid-cols-[minmax(0,1fr)_26rem]`}>
        <div className="space-y-6">
          <h2 className={`${HEAD} max-w-[14ch] text-[2.75rem] lg:text-[4rem]`}>See yours before you claim it</h2>
          <label className={`${WHITE} cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white`}>
            <Camera className="h-5 w-5" /> Try your own photo
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (mine) URL.revokeObjectURL(mine);
                setMine(URL.createObjectURL(file));
              }}
            />
          </label>
          <p className="max-w-lg text-lg leading-snug text-white/75">{mine ? "Nobody else sees this photo. It stays on your device." : "The photo here is a sample. Yours stays on your device while you try it."}</p>
          <div className="grid max-w-xl gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="try-name" className={LABEL}>Your business name</label>
              <input id="try-name" value={named} maxLength={40} placeholder={name} onChange={(e) => setNamed(e.target.value)} className={FIELD} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="try-kind" className={LABEL}>Type of place</label>
              <select id="try-kind" value={kind} onChange={(e) => setKind(e.target.value)} className={FIELD}>
                {PLACE_CATEGORIES.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
            <Stepper label="Take off" value={`$${amount}`} less="One dollar less" more="One dollar more" onChange={(by) => setAmount((v) => Math.min(25, Math.max(1, v + by)))} />
            <Stepper label="Most each month" value={String(limit)} less="Five fewer" more="Five more" onChange={(by) => setLimit((v) => Math.min(200, Math.max(5, v + by * 5)))} />
          </div>
          <p className="max-w-xl text-xl leading-snug" aria-live="polite">
            A listener pays {points(cost)}. If all {limit} get used, you give up {dollars(amount * limit * 100)} that month, and never more.
          </p>
          {open && !open.includes(kind) && (
            <p className="max-w-xl text-lg leading-snug text-white/75">You can claim your page now. Rewards start with {open.join(", ").toLowerCase() || "restaurants"}, and we&apos;ll tell you when your type opens.</p>
          )}
        </div>
        <div className="relative mx-auto flex h-[42rem] w-full max-w-[26rem] flex-col justify-end overflow-hidden rounded-[2rem]">
          <Shot key={mine ?? kind} src={mine ?? SAMPLES[kind] ?? "/images/places/owner.webp"} shade={SHADE} />
          <div className={WORDS}>
            <p className={`${HEAD} text-[2.625rem] [overflow-wrap:anywhere]`}>{reward}</p>
            <p className="mb-4 mt-2 text-[1.0625rem] text-white/85 [overflow-wrap:anywhere]">At {named.trim() || name.replace("Your", "your")} for {points(cost)}.</p>
            <span aria-hidden className={`${RED} w-full`}>Get it for {points(cost)}</span>
          </div>
        </div>
      </section>

      <dl className={`${PAD} grid gap-x-16 pt-20 lg:grid-cols-2`}>
        {DEAL.map(([t, d]) => (
          <div key={t} className="border-t border-white/20 py-5">
            <dt className={`${HEAD} text-2xl`}>{t}</dt>
            <dd className="mt-1.5 text-lg leading-snug text-white/75">{d}</dd>
          </div>
        ))}
      </dl>
    </Night>
  );
}

const H1 = `${HEAD} text-[2.875rem] lg:text-[5.25rem]`;
const LABEL = "block text-[1.0625rem] font-bold";
const FIELD = "block h-14 w-full rounded-2xl bg-white px-4 text-lg text-black placeholder:text-black/55 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white [textarea&]:h-auto";

const STEPS = [
  ["Claim it", "The station checks that it's really yours."],
  ["Shoot it", "Take a photo of what you're giving. Turn the flash on."],
  ["Pick the deal", "100 points is $1 off, and you cover it."],
  ["Type the code", "Your cashier needs no app and no login."],
];

/** Sample photos for the preview only. Real pages show the business's own. */
const SAMPLES: Record<string, string> = {
  Restaurants: "/images/places/burger.webp",
  "Beauty & Barber": "/images/places/fade.webp",
  "Auto Services": "/images/places/car.webp",
};

/** What the sample reward takes money off. */
const NOUN: Record<string, string> = { Restaurants: "any plate", "Beauty & Barber": "any cut", "Auto Services": "any service", Entertainment: "any ticket", "Home Services": "any job" };

const DEAL = [
  ["You only give it once per code", "The code works one time, for 15 minutes, and only at your counter."],
  ["You set the limits", "Choose how many a month, and how long before one person can get it again."],
  ["The station looks first", "We approve your claim and every reward before listeners see it."],
  ["You see who came back", "Your page counts how many people came in and how many returned."],
];

function Stepper({ label, value, less, more, onChange }: { label: string; value: string; less: string; more: string; onChange: (by: 1 | -1) => void }) {
  const button = "grid h-14 w-14 place-items-center rounded-2xl hover:bg-white/15 focus-visible:outline-3 focus-visible:outline-white";
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className={LABEL}>{label}</p>
      <div className="flex items-center justify-between rounded-2xl bg-white/12">
        <button type="button" aria-label={less} onClick={() => onChange(-1)} className={button}><Minus className="h-5 w-5" /></button>
        <output className="text-2xl font-bold">{value}</output>
        <button type="button" aria-label={more} onClick={() => onChange(1)} className={button}><Plus className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

function Field({ id, label, ...props }: { id: string; label: string } & React.ComponentProps<"input">) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <input id={id} name={id} maxLength={200} className={FIELD} {...props} />
    </div>
  );
}
