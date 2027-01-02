"use client";

/**
 * The directory. Rewards come first, one photo to a screen on a phone; every
 * place, photo or not, is in the list below. Reads Supabase from the browser
 * with the public key; row security is the real gate.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Map as MapIcon, Phone, Search } from "lucide-react";
import { HEAD, MUTED, Night, PAD, RED, Shot, Stamp, WHITE, WORDS, feed } from "@/components/places/flash";
import { PlaceRow } from "@/components/places/place-row";
import { PlacesMap } from "@/components/places/places-map";
import { RewardShot, rewardAction } from "@/components/places/reward-shot";
import { Ticket } from "@/components/places/ticket";
import { useRewards, type Reward } from "@/components/places/use-rewards";
import { openText, type Hours } from "@/lib/hours";
import { photoUrl } from "@/lib/place-photo";
import { createClient } from "@/lib/supabase/client";
import { CATEGORY_WORDS, points, realPhoto } from "@/lib/places";

interface Place {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string | null;
  city: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  image_url: string | null;
  hours: Hours | null;
}

const FIRST = 24;

export default function PlacesPage() {
  const standing = useRewards();
  const { rewards, balance, open } = standing;
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [everything, setEverything] = useState(false);
  const [map, setMap] = useState(false);
  const [ticket, setTicket] = useState<{ reward?: Reward } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await createClient()
        .from("directory_listings")
        .select("id, slug, name, category, description, city, phone, lat, lng, image_url, hours")
        .eq("status", "ACTIVE")
        .order("name")
        .limit(500);
      if (!active) return;
      setFailed(!!error);
      setPlaces((data ?? []) as Place[]);
    })();
    return () => {
      active = false;
    };
  }, []);

  const rewardAt = useMemo(() => new Map([...rewards].reverse().map((r) => [r.place_id, r])), [rewards]);
  const categories = useMemo(() => Object.keys(CATEGORY_WORDS).filter((c) => places?.some((p) => p.category === c)), [places]);
  const shown = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return (places ?? [])
      .filter((p) => (!category || p.category === category) && words.every((w) => `${p.name} ${p.description ?? ""} ${p.city ?? ""} ${p.category}`.toLowerCase().includes(w)))
      .sort((a, b) => Number(rewardAt.has(b.id)) - Number(rewardAt.has(a.id)));
  }, [places, search, category, rewardAt]);
  const pins = useMemo(
    () => shown.flatMap((p) => (p.lat != null && p.lng != null ? [{ lat: p.lat, lng: p.lng, name: p.name, href: `/places/${p.slug}`, big: rewardAt.has(p.id) }] : [])),
    [shown, rewardAt],
  );
  const visible = everything ? shown : shown.slice(0, FIRST);
  const [first, ...rest] = rewards;

  return (
    <Night>
      {first && <style>{"html{scroll-snap-type:y proximity;scroll-padding-top:6.1875rem}"}</style>}
      {ticket && <Ticket reward={ticket.reward} standing={standing} onClose={() => setTicket(null)} />}

      {open && (
        <div className={`${PAD} flex flex-wrap items-center justify-between gap-3 bg-white py-3 text-black`}>
          <p className="text-lg font-bold">Your code for {open.title} is open.</p>
          <button type="button" className={`${RED} h-12`} onClick={() => setTicket({})}>Show my code</button>
        </div>
      )}

      {first ? (
        <section aria-label="Rewards">
          <h1 className="sr-only">Get it with points around Fayetteville</h1>
          <Hero reward={first} standing={standing} onOpen={() => setTicket({ reward: first })} />
          {rest.length > 0 && (
            <div className="lg:-mt-16 lg:flex lg:flex-wrap lg:gap-1.5 lg:px-1.5">
              {rest.map((r) => (
                <RewardShot key={r.id} reward={r} standing={standing} onOpen={() => setTicket({ reward: r })} className={`${feed} snap-start lg:!h-[32.5rem] lg:grow ${rest.length % 3 === 1 ? "lg:basis-[40%]" : "lg:basis-[30%]"}`} />
              ))}
            </div>
          )}
        </section>
      ) : (
        standing.loaded && <Opener count={places?.length ?? 0} />
      )}

      <div className={`${PAD} grid snap-start gap-x-18 gap-y-14 pt-14 [&>*]:min-w-0 lg:grid-cols-2 lg:pt-18`}>
        <section aria-labelledby="all">
          <div className="flex items-end justify-between gap-4">
            <h2 id="all" className={`${HEAD} text-[2.5rem] lg:text-[2.75rem]`}>All {places?.length || ""} places</h2>
            <button type="button" aria-pressed={map} onClick={() => setMap((v) => !v)} className={`${MUTED} h-11 px-4 text-base`}>
              <MapIcon className="h-5 w-5" /> {map ? "Hide map" : "Map"}
            </button>
          </div>
          <div className="relative mt-5">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/60" />
            <input
              type="search"
              aria-label="Search places"
              placeholder="Name, food or city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-13 w-full rounded-2xl bg-white/12 pl-12 pr-4 text-lg placeholder:text-white/60 focus-visible:outline-3 focus-visible:outline-white"
            />
          </div>
          <div role="group" aria-label="Type of place" className="-mx-5 mt-3 flex gap-5 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:gap-y-0 lg:px-0">
            {[null, ...categories].map((c) => (
              <button
                key={c ?? "all"}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className="min-h-11 shrink-0 border-b-3 border-transparent text-lg font-semibold text-white/65 hover:text-white focus-visible:outline-3 focus-visible:outline-white aria-pressed:border-[#e0141e] aria-pressed:text-white"
              >
                {c ? CATEGORY_WORDS[c] : "All"}
              </button>
            ))}
          </div>

          {map && <PlacesMap pins={pins} className="mt-4 h-96" />}
          <p role="status" className={places && shown.length === places.length ? "sr-only" : "pt-4 text-white/65"}>
            {!places ? "Loading places…" : failed ? "The places didn't load. Check your connection and reload the page." : shown.length === 0 ? "Nothing matches. Try a shorter word or a different type." : `${shown.length} ${shown.length === 1 ? "place" : "places"}`}
          </p>
          <ul className="mt-1">
            {visible.map((p) => {
              const reward = rewardAt.get(p.id);
              return (
                <li key={p.id}>
                  <PlaceRow
                    name={p.name}
                    detail={[CATEGORY_WORDS[p.category] ?? p.category, p.city, openText(p.hours)?.replace(/^O|^C/, (x) => x.toLowerCase())].filter(Boolean).join(", ")}
                    photo={realPhoto(p.image_url) ?? (reward && photoUrl(reward.photo))}
                    href={`/places/${p.slug}`}
                    side={
                      reward ? (
                        <span className="text-lg font-bold">{points(reward.points_cost)}</span>
                      ) : (
                        p.phone && (
                          <a href={`tel:${p.phone}`} aria-label={`Call ${p.name}`} className="grid h-11 w-11 place-items-center rounded-full bg-white/12 hover:bg-white/25 focus-visible:outline-3 focus-visible:outline-white">
                            <Phone className="h-5 w-5" />
                          </a>
                        )
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>
          {shown.length > visible.length && (
            <button type="button" className={`${MUTED} mt-5 w-full`} onClick={() => setEverything(true)}>Show {shown.length - visible.length} more</button>
          )}
        </section>

        {first && (
          <section className="relative -mx-5 flex h-[32rem] flex-col justify-end overflow-hidden lg:sticky lg:top-24 lg:mx-0">
            <Shot src="/images/places/owner.webp" focus="max-lg:object-[72%_50%]" shade="bg-[linear-gradient(#0000_35%,#000e)] lg:bg-[linear-gradient(90deg,#000c,#0000_65%)]" />
            <div className="relative p-5 lg:max-w-sm lg:p-8">
              <h2 className={`${HEAD} text-[2.5rem]`}>Is one of these yours?</h2>
              <p className="mb-5 mt-3 text-lg leading-snug text-white/90">Claim your page, add your photos and pick what listeners can get with points.</p>
              <Link href="/places/claim" className={`${WHITE} w-full lg:w-auto`}>Claim your page</Link>
            </div>
          </section>
        )}
      </div>

      {balance !== null && standing.used.length > 0 && (
        <p className={`${PAD} pt-10 text-lg`}>
          <Link href="/places/roll" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">See everything you got with points</Link>
        </p>
      )}
    </Night>
  );
}

/** The first reward: a full screen on a phone, a wide photo with the words beside it on a computer. */
function Hero({ reward, standing, onOpen }: { reward: Reward; standing: ReturnType<typeof useRewards>; onOpen: () => void }) {
  const { balance, used } = standing;
  const { label, ready } = rewardAction(reward, standing);
  const hours = openText(reward.place.hours);
  const waiting = used.some((c) => c.offer_id === reward.id);
  return (
    <article className={`${feed} relative flex snap-start flex-col justify-end overflow-hidden lg:!h-[min(46rem,82vh)] lg:flex-row lg:items-center`}>
      {/* On a computer the photo stops short of the right edge, so the words sit beside it. */}
      <div className="absolute inset-0 lg:right-[30%]">
      <Shot
        src={photoUrl(reward.photo)}
        lit={balance === null || waiting ? 1 : balance / reward.points_cost}
        eager
        shade="bg-[linear-gradient(#0006,#0000_18%)] lg:bg-[linear-gradient(90deg,#0000_55%,#080808),linear-gradient(#0000_70%,#080808)]"
      />
      </div>
      {balance !== null && (
        <Link href="/places/roll" className="absolute right-4 top-4 z-10 inline-flex h-11 items-center rounded-full bg-white px-4 text-[1.0625rem] font-bold text-black">{points(balance)}</Link>
      )}
      <div className={`${WORDS} lg:w-[44%] lg:!bg-none lg:p-0 lg:pr-14`}>
        {hours && <p className="mb-3 lg:mb-5"><Stamp className="text-[1.0625rem] lg:text-[1.375rem]">{hours}</Stamp></p>}
        <h2 className={`${HEAD} text-[2.625rem] [overflow-wrap:anywhere] lg:text-[clamp(3.25rem,5.4vw,5.25rem)]`}>{reward.title}</h2>
        <p className="mb-4 mt-2 text-[1.0625rem] leading-snug text-white/85 lg:mb-7 lg:mt-5 lg:text-[1.375rem]">At {reward.place.name} for {points(reward.points_cost)}.</p>
        <button type="button" onClick={onOpen} className={`${ready ? RED : MUTED} w-[calc(100%-4.25rem)] lg:h-16 lg:w-auto lg:text-[1.3125rem]`}>{label}</button>
      </div>
    </article>
  );
}

/** Before any business has a live reward, the page opens by asking for the first one. */
function Opener({ count }: { count: number }) {
  return (
    <header className="relative flex h-[min(38rem,78svh)] flex-col justify-end overflow-hidden">
      <Shot src="/images/places/owner.webp" focus="max-lg:object-[72%_50%]" eager shade="bg-[linear-gradient(#0000_30%,#080808)] lg:bg-[linear-gradient(90deg,#000c,#0000_65%),linear-gradient(#0000_70%,#080808)]" />
      <div className={`${PAD} relative max-w-3xl pb-6 lg:pb-14`}>
        <h1 className={`${HEAD} text-[3rem] lg:text-[5.25rem]`}>{count ? `${count} places` : "Places"} around Fayetteville</h1>
        <p className="mb-5 mt-3 max-w-md text-lg leading-snug text-white/90 lg:text-xl">Own one of them? Claim your page and give WCCG listeners a reason to walk in.</p>
        <Link href="/places/claim" className={RED}>Claim your page</Link>
      </div>
    </header>
  );
}
