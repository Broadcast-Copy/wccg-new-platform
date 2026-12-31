"use client";

/**
 * Places — directory map + list. Phase B3.
 *
 * Data: reads `directory_listings` directly from Supabase in the browser
 * (no API server; RLS-protected anon key). Static-export friendly.
 *
 * Map: MapLibre GL via CDN (loaded lazily) on top of OSM raster tiles to
 * skip an npm dep + an API key for v1. Upgrade path: vector tiles + Mapbox.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { display } from "@/components/places/display-font";
import { RewardTicket } from "@/components/places/reward-ticket";
import { createClient } from "@/lib/supabase/client";
import { OFFER_COLUMNS, PLACE_CATEGORIES, points, realPhoto, searchTerm, type PlaceOffer } from "@/lib/places";

interface Place {
  id: string;
  slug: string;
  name: string;
  category: string;
  city: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  imageUrl: string | null;
  featured: boolean;
  claimed: boolean;
}

/** Shape of the columns we read from `directory_listings`. */
interface DirectoryRow {
  id: string;
  slug: string | null;
  name: string | null;
  category: string | null;
  city: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  image_url: string | null;
  featured: boolean | null;
  owner_id: string | null;
}

const CATEGORIES = ["All", ...PLACE_CATEGORIES];

function mapRow(row: DirectoryRow): Place {
  return {
    id: row.id,
    slug: row.slug ?? row.id,
    name: row.name ?? "Untitled",
    category: row.category ?? "",
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    imageUrl: realPhoto(row.image_url),
    featured: row.featured ?? false,
    claimed: row.owner_id !== null,
  };
}

export default function PlacesPage() {
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<unknown>(null);
  const [mapReady, setMapReady] = useState(false);
  const [offers, setOffers] = useState<(PlaceOffer & { place: { name: string; slug: string } | null })[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [onlyRewards, setOnlyRewards] = useState(false);

  // Live rewards and the signed-in listener's balance.
  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void (async () => {
      const [o, s, u] = await Promise.all([
        supabase
          .from("place_offers")
          .select(`${OFFER_COLUMNS}, place:directory_listings(name, slug)`)
          .eq("status", "active")
          .order("points_cost"),
        supabase.from("place_reward_settings").select("enabled").maybeSingle(),
        supabase.auth.getUser(),
      ]);
      if (!active) return;
      const rows = (o.data ?? []) as unknown as (PlaceOffer & { place: { name: string; slug: string } | null })[];
      setOffers(s.data?.enabled === false ? [] : rows.filter((row) => row.place));
      if (!u.data.user) return;
      const b = await supabase.from("user_points").select("balance").eq("user_id", u.data.user.id).maybeSingle();
      if (active) setBalance(Number(b.data?.balance ?? 0));
    })();
    return () => {
      active = false;
    };
  }, []);

  // Fetch list whenever filters change. setState happens post-await behind an
  // `active` guard — never synchronously in the effect body. The loading flag
  // is raised in the filter-change handlers (event handlers), not here.
  useEffect(() => {
    let active = true;
    const supabase = createClient();
    const term = searchTerm(search);

    (async () => {
      let query = supabase
        .from("directory_listings")
        .select(
          "id, slug, name, category, city, address, lat, lng, image_url, featured, owner_id",
        )
        .eq("status", "ACTIVE")
        .order("featured", { ascending: false })
        .order("name", { ascending: true })
        .limit(150);

      if (category !== "All") query = query.eq("category", category);
      if (term) {
        query = query.or(
          `name.ilike.%${term}%,description.ilike.%${term}%,city.ilike.%${term}%`,
        );
      }

      const { data, error } = await query;
      if (!active) return;
      if (error || !data) {
        setPlaces([]);
      } else {
        setPlaces((data as DirectoryRow[]).map(mapRow));
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [category, search]);

  // Lazy-load MapLibre GL from CDN once on mount.
  useEffect(() => {
    if (typeof window === "undefined" || !mapDivRef.current) return;
    let cancelled = false;
    (async () => {
      // Inject the MapLibre CSS + JS via CDN if not already present.
      if (!document.getElementById("maplibre-css")) {
        const link = document.createElement("link");
        link.id = "maplibre-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/maplibre-gl@4/dist/maplibre-gl.css";
        document.head.appendChild(link);
      }
      // @ts-expect-error — global injection via CDN
      if (!window.maplibregl) {
        await new Promise<void>((res, rej) => {
          const s = document.createElement("script");
          s.src = "https://unpkg.com/maplibre-gl@4/dist/maplibre-gl.js";
          s.onload = () => res();
          s.onerror = () => rej(new Error("maplibre load failed"));
          document.head.appendChild(s);
        });
      }
      if (cancelled || !mapDivRef.current) return;
      // @ts-expect-error — CDN global
      const ml = window.maplibregl;
      const map = new ml.Map({
        container: mapDivRef.current,
        style: {
          version: 8,
          sources: {
            osm: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: "© OpenStreetMap contributors",
            },
          },
          layers: [{ id: "osm", type: "raster", source: "osm" }],
        },
        center: [-78.879, 35.054], // Fayetteville, NC
        zoom: 11,
      });
      mapRef.current = map;
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      // @ts-expect-error — runtime ref
      mapRef.current?.remove?.();
    };
  }, []);

  const rewardPlaces = useMemo(() => new Set(offers.map((o) => o.place_id)), [offers]);
  const shown = useMemo(
    () => (onlyRewards ? places.filter((p) => rewardPlaces.has(p.id)) : places),
    [onlyRewards, places, rewardPlaces],
  );

  // Re-paint markers when the list changes, or when the map finishes loading after it.
  useEffect(() => {
    const map = mapRef.current as {
      _wccgMarkers?: Array<{ remove: () => void }>;
    } | null;
    if (!map) return;
    const existing = map._wccgMarkers ?? [];
    existing.forEach((m) => m.remove());
    // @ts-expect-error — CDN global
    const ml = window.maplibregl;
    const fresh: Array<{ remove: () => void }> = [];
    for (const p of shown) {
      if (p.lat == null || p.lng == null) continue;
      const el = document.createElement("a");
      el.href = `/places/${p.slug}`;
      el.className = `block h-6 w-6 rounded-full ring-2 ring-white ${rewardPlaces.has(p.id) ? "bg-[#ffcf33]" : "bg-[#7401df]"}`;
      el.title = p.name;
      el.setAttribute("aria-label", p.name);
      const marker = new ml.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
      fresh.push(marker);
    }
    map._wccgMarkers = fresh;
  }, [shown, mapReady, rewardPlaces]);

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className={`${display.className} text-balance text-5xl font-extrabold leading-[0.92] text-foreground md:text-7xl`}>
            Local spots around Fayetteville
          </h1>
          <p className="mt-4 max-w-xl text-base text-muted-foreground">
            {offers.length > 0
              ? "Listen to earn points, then spend them at the counter."
              : "Find a place to eat, get a cut or fix the car."}
          </p>
        </div>
        {balance !== null && offers.length > 0 && (
          <p className="text-lg font-semibold">You have {points(balance)}</p>
        )}
      </header>

      {offers.length > 0 && (
        <section aria-labelledby="rewards-heading" className="space-y-4">
          <h2 id="rewards-heading" className="text-xl font-bold">Spend your points</h2>
          <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {offers.map((offer) => (
              <li key={offer.id} className="w-[19rem] shrink-0 snap-start">
                <Link href={`/places/${offer.place?.slug}#rewards`} className="block focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#7401df]">
                  <RewardTicket title={offer.title} place={offer.place?.name} cost={offer.points_cost} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label="Search places"
              value={search}
              onChange={(e) => {
                setLoading(true);
                setSearch(e.target.value);
              }}
              placeholder="Search by name, food or city"
              className="h-12 w-full rounded-lg border border-border bg-card pl-10 pr-4 text-base focus:outline-none focus:ring-2 focus:ring-[#7401df]"
            />
          </div>
          <select
            aria-label="Type of place"
            value={category}
            onChange={(e) => {
              setLoading(true);
              setCategory(e.target.value);
            }}
            className="h-12 rounded-lg border border-border bg-card px-3 text-base focus:outline-none focus:ring-2 focus:ring-[#7401df]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c === "All" ? "Every type of place" : c}</option>
            ))}
          </select>
        </div>
        {offers.length > 0 && (
          <label className="flex w-fit cursor-pointer items-center gap-2.5 py-1 text-sm font-medium">
            <input type="checkbox" checked={onlyRewards} onChange={(e) => setOnlyRewards(e.target.checked)} className="h-5 w-5 accent-[#7401df]" />
            Only places that take points
          </label>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="pb-2 text-sm text-muted-foreground" role="status">
              {loading ? "Loading places…" : `${shown.length} ${shown.length === 1 ? "place" : "places"}`}
            </p>
            <ul className="divide-y divide-border border-y border-border lg:max-h-[600px] lg:overflow-y-auto">
              {!loading && shown.length === 0 && (
                <li className="py-10 text-muted-foreground">
                  Nothing matches. Try a shorter word or every type of place.
                </li>
              )}
              {shown.map((p) => (
                <li key={p.id}>
                  <Link href={`/places/${p.slug}`} className="flex items-center gap-4 py-4 pr-2 hover:bg-foreground/[0.04] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#7401df]">
                    {p.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-md object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="flex items-center gap-1.5 font-semibold text-foreground">
                        <span className="truncate">{p.name}</span>
                        {p.claimed && <BadgeCheck className="h-4 w-4 shrink-0 text-[#7401df] dark:text-[#b98aff]" aria-label="Run by the business" />}
                      </h3>
                      <p className="truncate text-sm text-muted-foreground">
                        {[p.category, p.city ?? p.address].filter(Boolean).join(", ")}
                      </p>
                    </div>
                    {rewardPlaces.has(p.id) && (
                      <span className="shrink-0 bg-[#ffcf33] px-2 py-1 text-xs font-bold text-[#1b1230]">Takes points</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div ref={mapDivRef} className="h-[360px] overflow-hidden rounded-lg border border-border bg-muted lg:sticky lg:top-24 lg:h-[600px]" />
        </div>
      </section>

      <section className="flex flex-col gap-5 bg-[#7401df] px-6 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
        <div>
          <h2 className={`${display.className} text-4xl font-extrabold leading-none`}>Is one of these yours?</h2>
          <p className="mt-2 max-w-lg">Claim the page for free, fix the details and bring WCCG listeners through your door.</p>
        </div>
        <Button asChild size="lg" className="h-12 bg-white px-6 text-base text-[#1b1230] hover:bg-white/90">
          <Link href="/places/claim">Claim your page</Link>
        </Button>
      </section>
    </div>
  );
}
