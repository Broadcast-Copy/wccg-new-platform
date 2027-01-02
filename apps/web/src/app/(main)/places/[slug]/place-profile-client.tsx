"use client";

/**
 * Place profile — Phase B3.
 *
 *   - Hero with name, category, address
 *   - Contact details (phone, email, website) + location map
 *   - Check-in (signed-in users; best-effort geolocation; public count via RPC)
 *   - Reviews (public read; signed-in users add/edit/delete their own)
 *   - Wiki link (lazy-resolved to /wiki/<slug>)
 *
 * Data: reads `directory_listings`, `place_reviews`, `place_checkins` directly
 * from Supabase in the browser (no API server). RLS is the real backstop:
 *   • place_reviews   — public SELECT; own INSERT/UPDATE/DELETE; UNIQUE(place_id,user_id)
 *   • place_checkins  — own SELECT + own INSERT
 *   • place_checkin_count(p_place_id text) → bigint (public RPC)
 *
 * There is no FK embed from place_reviews to profiles_public, so reviewer
 * identities are fetched with a second query and joined in JS.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Loader2, MapPin, MapPinCheckInside, Pencil, Phone, Star, Trash2, UtensilsCrossed } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { HEAD, MUTED, Night, PAD, RED, SHADE, Shot, Stamp, WHITE, WORDS } from "@/components/places/flash";
import { PlacesMap } from "@/components/places/places-map";
import { RewardShot } from "@/components/places/reward-shot";
import { Ticket } from "@/components/places/ticket";
import { useRewards, type Reward } from "@/components/places/use-rewards";
import { DAYS, dayText, openText, stationNow, type Hours } from "@/lib/hours";
import { realLink, realPhoto } from "@/lib/places";

interface Place {
  id: string;
  slug: string;
  name: string;
  category: string | null;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  imageUrl: string | null;
  lat: number | null;
  lng: number | null;
  hours: Hours | null;
  menuUrl: string | null;
  claimed: boolean;
}

/** Shape of the columns we read from `directory_listings`. */
interface DirectoryRow {
  id: string;
  slug: string | null;
  name: string | null;
  category: string | null;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  image_url: string | null;
  lat: number | null;
  lng: number | null;
  hours: Hours | null;
  menu_url: string | null;
  owner_id: string | null;
}

function mapRow(row: DirectoryRow): Place {
  return {
    id: row.id,
    slug: row.slug ?? row.id,
    name: row.name ?? "Untitled",
    category: row.category,
    description: row.description,
    address: row.address,
    city: row.city,
    state: row.state,
    zipCode: row.zip_code,
    phone: row.phone,
    email: row.email,
    website: realLink(row.website),
    imageUrl: realPhoto(row.image_url),
    lat: row.lat,
    lng: row.lng,
    hours: row.hours,
    menuUrl: realLink(row.menu_url),
    claimed: row.owner_id !== null,
  };
}

function formatLocality(place: Place): string {
  const cityState = [place.city, place.state].filter(Boolean).join(", ");
  return [cityState, place.zipCode].filter(Boolean).join(" ").trim();
}

// ---------------------------------------------------------------------------
// Reviews + check-ins
// ---------------------------------------------------------------------------

/** A row from `place_reviews` (no FK embed — reviewer is joined in JS). */
interface ReviewRow {
  id: string;
  user_id: string;
  rating: number;
  body: string | null;
  created_at: string;
}

/** A reviewer's public identity, looked up from `profiles_public`. */
interface PublicProfile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  username: string | null;
}

/** A review joined with its author's public profile (for rendering). */
interface ReviewWithAuthor extends ReviewRow {
  author: PublicProfile | null;
}

/** Display name for a reviewer, with graceful fallbacks. */
function authorName(author: PublicProfile | null): string {
  return author?.display_name?.trim() || author?.username?.trim() || "Anonymous";
}

/** Two-letter initials for the avatar fallback. */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Compact relative time, e.g. "just now", "3h ago", "2d ago". */
function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Date.now() - then;
  const sec = Math.round(diff / 1000);
  if (sec < 45) return "just now";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day}d ago`;
  const mo = Math.round(day / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.round(mo / 12)}y ago`;
}

export default function PlaceProfileClient() {
  // Resolve the slug from the REAL URL. Under `output: export`, /places/<slug>
  // can be served by the _placeholder shim, so useParams() returns "_placeholder"
  // — but usePathname() reflects the actual browser path, so derive the slug from
  // it (and it updates on client-side place→place navigation).
  const pathname = usePathname();
  const slug = useMemo(() => {
    const segs = (pathname ?? "").split("/").filter(Boolean);
    const i = segs.indexOf("places");
    const seg = i >= 0 ? segs[i + 1] : undefined;
    if (!seg || seg === "_placeholder") return "";
    try {
      return decodeURIComponent(seg);
    } catch {
      return seg;
    }
  }, [pathname]);
  const [place, setPlace] = useState<Place | null>(null);
  // Lazy init: start in the loading state only when there is a slug to fetch.
  const [loading, setLoading] = useState(() => slug !== "");
  const [error, setError] = useState<string | null>(null);

  // Auth: who (if anyone) is signed in. Drives review authoring + check-in.
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Reviews state.
  const [reviews, setReviews] = useState<ReviewWithAuthor[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [reviewsReloadTick, setReviewsReloadTick] = useState(0);

  // Check-in state.
  const [checkinCount, setCheckinCount] = useState<number | null>(null);
  const [hasCheckedIn, setHasCheckedIn] = useState(false);
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);

  // Fetch the listing by slug. Every setState runs post-await behind an
  // `active` guard — never synchronously in the effect body.
  useEffect(() => {
    if (!slug) return;
    let active = true;
    const supabase = createClient();

    (async () => {
      const { data, error: queryError } = await supabase
        .from("directory_listings")
        .select(
          "id, slug, name, category, description, address, city, state, zip_code, phone, email, website, image_url, lat, lng, hours, menu_url, owner_id",
        )
        .eq("slug", slug)
        .eq("status", "ACTIVE")
        .maybeSingle();

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setPlace(null);
      } else {
        setPlace(data ? mapRow(data as DirectoryRow) : null);
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [slug]);

  // Resolve the current auth user once. setState only fires post-await,
  // behind the `active` guard (react-hooks/set-state-in-effect).
  useEffect(() => {
    let active = true;
    const supabase = createClient();

    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      setCurrentUser(data.user ?? null);
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // Listener fires asynchronously, so this is not a synchronous effect set.
      setCurrentUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Load reviews for this place, then resolve reviewer identities with a second
  // query (no FK embed exists) and join in JS. Re-runs on demand via the tick.
  const placeId = place?.id ?? null;
  useEffect(() => {
    if (!placeId) return;
    let active = true;
    const supabase = createClient();

    (async () => {
      setReviewsLoading(true);
      setReviewsError(null);
      const { data, error: qErr } = await supabase
        .from("place_reviews")
        .select("id,user_id,rating,body,created_at")
        .eq("place_id", placeId)
        .order("created_at", { ascending: false });

      if (!active) return;
      if (qErr) {
        setReviews([]);
        setReviewsError(qErr.message);
        setReviewsLoading(false);
        return;
      }

      const rows = (data ?? []) as ReviewRow[];
      const userIds = Array.from(new Set(rows.map((r) => r.user_id)));

      const profileMap = new Map<string, PublicProfile>();
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles_public")
          .select("id,display_name,avatar_url,username")
          .in("id", userIds);
        if (!active) return;
        for (const p of (profiles ?? []) as PublicProfile[]) {
          profileMap.set(p.id, p);
        }
      }

      setReviews(rows.map((r) => ({ ...r, author: profileMap.get(r.user_id) ?? null })));
      setReviewsLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [placeId, reviewsReloadTick]);

  // Load the public check-in count (RPC) + whether the current user already
  // checked in (own SELECT). Re-runs when the place or the signed-in user changes.
  const currentUserId = currentUser?.id ?? null;
  useEffect(() => {
    if (!placeId) return;
    let active = true;
    const supabase = createClient();

    (async () => {
      const [{ data: count }, ownRes] = await Promise.all([
        supabase.rpc("place_checkin_count", { p_place_id: placeId }),
        currentUserId
          ? supabase
              .from("place_checkins")
              .select("id")
              .eq("place_id", placeId)
              .eq("user_id", currentUserId)
              .limit(1)
          : Promise.resolve({ data: null }),
      ]);

      if (!active) return;
      setCheckinCount(typeof count === "number" ? count : Number(count ?? 0));
      const own = (ownRes as { data: { id: string }[] | null }).data;
      setHasCheckedIn(!!own && own.length > 0);
    })();

    return () => {
      active = false;
    };
  }, [placeId, currentUserId]);

  const pins = useMemo(
    () => (place?.lat != null && place.lng != null ? [{ lat: place.lat, lng: place.lng, name: place.name }] : null),
    [place],
  );

  // Derived review stats (client-side average + the signed-in user's own review).
  const ratingCount = reviews.length;
  const ratingAvg = useMemo(
    () => (ratingCount === 0 ? 0 : reviews.reduce((sum, r) => sum + r.rating, 0) / ratingCount),
    [reviews, ratingCount],
  );
  const myReview = useMemo(
    () => (currentUserId ? reviews.find((r) => r.user_id === currentUserId) ?? null : null),
    [reviews, currentUserId],
  );

  function reloadReviews() {
    setReviewsReloadTick((t) => t + 1);
  }

  // Best-effort: resolve the browser's coordinates, but never block on a denial.
  function readGeolocation(): Promise<{ lat: number | null; lng: number | null }> {
    return new Promise((resolve) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        resolve({ lat: null, lng: null });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve({ lat: null, lng: null }),
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    });
  }

  async function handleCheckIn() {
    if (!place || !currentUserId || checkinBusy || hasCheckedIn) return;
    setCheckinBusy(true);
    setCheckinError(null);
    try {
      const { lat, lng } = await readGeolocation();
      const supabase = createClient();
      const { error: insErr } = await supabase
        .from("place_checkins")
        .insert({ place_id: place.id, user_id: currentUserId, lat, lng });
      if (insErr) throw insErr;
      setHasCheckedIn(true);
      setCheckinCount((c) => (c ?? 0) + 1); // optimistic increment
    } catch (e) {
      setCheckinError((e as Error).message);
    } finally {
      setCheckinBusy(false);
    }
  }

  // While the slug resolves from the URL (static-export hydration) or the listing
  // loads, say so — never a premature "We couldn't find that place".
  if (loading || !slug || !place) {
    return (
      <Night className="min-h-[70vh]">
        <div className={`${PAD} space-y-5 pt-14 text-lg`}>
          {loading || !slug ? (
            <p className="text-white/75">Loading…</p>
          ) : (
            <>
              <h1 className={`${HEAD} text-[2.75rem]`}>{error ? "This page didn't load" : "We couldn't find that place"}</h1>
              <p>{error ? "Check your connection and reload the page." : "It may have been taken out of the directory."}</p>
              <Link href="/places" className={WHITE}>See every place</Link>
            </>
          )}
        </div>
      </Night>
    );
  }

  const locality = formatLocality(place);
  const address = [place.address, locality].filter(Boolean).join(", ");
  // The longest word sets the size, so a name like Barbershop never breaks.
  const longest = Math.max(...place.name.split(/\s+/).map((w) => w.length), 1);
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([place.name, address].filter(Boolean).join(", "))}`;
  const open = openText(place.hours);
  const today = stationNow().day;

  return (
    <Night>
      <header className="relative">
        <div className={`relative flex flex-col justify-end overflow-hidden ${place.imageUrl ? "h-[30rem] lg:h-[min(47.5rem,80vh)]" : "pt-10 lg:pt-20"}`}>
          {place.imageUrl && <Shot src={place.imageUrl} eager shade={SHADE} />}
          <div className={place.imageUrl ? `${WORDS} lg:!px-14` : PAD}>
            {open && <p className="mb-3 lg:mb-5"><Stamp className="text-[1.0625rem] lg:text-[1.375rem]">{open}</Stamp></p>}
            <h1
              className={`${HEAD} text-[length:min(3.25rem,var(--phone))] [overflow-wrap:anywhere] lg:max-w-[calc(100%-29.5rem)] lg:text-[length:var(--desk)]`}
              style={{ "--phone": `${Math.min(14, 150 / longest)}vw`, "--desk": `${Math.min(6.5, 60 / longest)}rem` } as React.CSSProperties}
            >
              {place.name}
            </h1>
            <p className="mt-2 text-lg text-white/80">{[place.category, place.city].filter(Boolean).join(" in ")}</p>
          </div>
        </div>
        <div className="flex gap-2 px-5 pt-3 lg:absolute lg:bottom-5 lg:right-24 lg:z-20 lg:p-0 [&>a]:flex-auto [&>a]:px-3 lg:[&>a]:px-6">
          {place.phone && <a href={`tel:${place.phone}`} className={WHITE}><Phone className="hidden h-5 w-5 lg:block" /> Call</a>}
          {place.address && <a href={directions} target="_blank" rel="noopener noreferrer" className={WHITE}><MapPin className="hidden h-5 w-5 lg:block" /> Directions</a>}
          {place.menuUrl && <a href={place.menuUrl} target="_blank" rel="noopener noreferrer" className={WHITE}><UtensilsCrossed className="hidden h-5 w-5 lg:block" /> Menu</a>}
        </div>
      </header>

      <div className={`${PAD} grid gap-x-16 gap-y-12 pt-10 lg:grid-cols-[minmax(0,1fr)_21rem]`}>
        <div className="min-w-0 space-y-12">
          {place.description && <p className="max-w-2xl text-xl leading-snug">{place.description}</p>}
          <PlaceRewards placeId={place.id} />

          {!place.claimed && (
            <section className="relative -mx-5 flex h-[30rem] flex-col justify-end overflow-hidden lg:mx-0 lg:h-[26rem]">
              <Shot src="/images/places/owner.webp" focus="max-lg:object-[72%_50%]" shade="bg-[linear-gradient(#0000_35%,#000e)] lg:bg-[linear-gradient(90deg,#000c,#0000_65%)]" />
              <div className="relative p-5 lg:max-w-sm lg:p-8">
                <h2 className={`${HEAD} text-[2.5rem]`}>Is this your place?</h2>
                <p className="mb-5 mt-3 text-lg leading-snug text-white/90">Claim the page for free. Add your photos and hours, and pick what listeners can get with points.</p>
                <Link href={`/places/claim?place=${encodeURIComponent(slug)}`} className={`${WHITE} w-full lg:w-auto`}>Claim this page</Link>
              </div>
            </section>
          )}

          <ReviewsSection
            placeId={place.id}
            reviews={reviews}
            loading={reviewsLoading}
            error={reviewsError}
            ratingAvg={ratingAvg}
            ratingCount={ratingCount}
            currentUser={currentUser}
            myReview={myReview}
            onChanged={reloadReviews}
          />
        </div>

        <aside className="space-y-10 text-lg">
          <section>
            <h2 className={`${HEAD} text-[1.875rem]`}>Hours</h2>
            {place.hours ? (
              <dl className="mt-4">
                {DAYS.map((_, i) => (today + i) % 7).map((d, i) => (
                  <div key={d} className={`flex justify-between gap-4 border-b border-white/15 py-2.5 ${i ? "text-white/75" : "font-bold"}`}>
                    <dt>{i ? DAYS[d] : "Today"}</dt>
                    <dd>{dayText(place.hours?.[d] ?? null)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-3 text-white/75">Not listed yet. Call before you go.</p>
            )}
          </section>

          {(address || place.phone || place.website || place.email) && (
            <address className="space-y-2 not-italic text-white/80">
              {address && <p>{address}</p>}
              {place.phone && <p>{place.phone}</p>}
              {place.website && (
                <a href={place.website} target="_blank" rel="noopener noreferrer" className="block break-words underline underline-offset-4">{new URL(place.website).hostname.replace(/^www\./, "")}</a>
              )}
              {place.email && <a href={`mailto:${place.email}`} className="block break-words underline underline-offset-4">{place.email}</a>}
            </address>
          )}
          {pins && <PlacesMap pins={pins} className="h-64" />}

          <section className="space-y-4">
            <p className="text-white/80">
              {checkinCount ? `${checkinCount} ${checkinCount === 1 ? "person has" : "people have"} checked in here.` : "Here now? Check in."}
            </p>
            {checkinError && <p role="alert" className="font-bold">{checkinError}</p>}
            {!currentUser ? (
              <Link href={`/login?next=${encodeURIComponent(pathname ?? "/places")}`} className={`${MUTED} w-full`}>Sign in to check in</Link>
            ) : hasCheckedIn ? (
              <p className="flex items-center gap-2 font-bold"><Check className="h-5 w-5" /> You checked in</p>
            ) : (
              <button type="button" onClick={handleCheckIn} disabled={checkinBusy} className={`${MUTED} w-full`}>
                {checkinBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <MapPinCheckInside className="h-5 w-5" />} Check in
              </button>
            )}
          </section>
          <p><Link href={`/wiki/${slug}`} className="underline underline-offset-4">Read the {place.name} wiki entry</Link></p>
        </aside>
      </div>
    </Night>
  );
}

/** What points get you here. Renders nothing until this business has a live reward. */
function PlaceRewards({ placeId }: { placeId: string }) {
  const standing = useRewards(placeId);
  const { rewards, balance, open } = standing;
  const [ticket, setTicket] = useState<{ reward?: Reward } | null>(null);
  if (rewards.length === 0 && !open && !ticket) return null;
  return (
    <section id="rewards" className="scroll-mt-24">
      {ticket && <Ticket reward={ticket.reward} standing={standing} onClose={() => setTicket(null)} />}
      {open && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4 text-black">
          <p className="text-lg font-bold">Your code for {open.title} is open.</p>
          <button type="button" className={`${RED} h-12`} onClick={() => setTicket({})}>Show my code</button>
        </div>
      )}
      {rewards.length > 0 && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className={`${HEAD} text-[1.875rem] lg:text-[2.25rem]`}>Get it with points</h2>
            {balance !== null && <p className="text-lg text-white/80">You have {balance.toLocaleString("en-US")}.</p>}
          </div>
          <div className="-mx-5 mt-4 grid gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] lg:mx-0">
            {rewards.map((r) => (
              <RewardShot key={r.id} reward={r} standing={standing} named={false} onOpen={() => setTicket({ reward: r })} className="h-[28rem]" />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Star rating — read-only display, or interactive (when `onSelect` is given)
// ---------------------------------------------------------------------------

function StarRating({
  value,
  size = "sm",
  onSelect,
}: {
  /** Rating to render (supports fractional values when read-only). */
  value: number;
  size?: "sm" | "md";
  /** When provided, the stars become a clickable 1–5 input. */
  onSelect?: (rating: number) => void;
}) {
  const dim = size === "md" ? "h-5 w-5" : "h-4 w-4";
  const interactive = !!onSelect;
  return (
    <div className="inline-flex items-center gap-0.5" role={interactive ? "radiogroup" : undefined}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(value);
        const StarIcon = (
          <Star
            className={`${dim} ${filled ? "fill-[#ff8a1f] text-[#ff8a1f]" : "fill-transparent text-muted-foreground/40"}`}
          />
        );
        if (!interactive) return <span key={star}>{StarIcon}</span>;
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={star === Math.round(value)}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            onClick={() => onSelect(star)}
            className="rounded transition-transform hover:scale-110"
          >
            {StarIcon}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Reviews section
// ---------------------------------------------------------------------------

function ReviewsSection({
  placeId,
  reviews,
  loading,
  error,
  ratingAvg,
  ratingCount,
  currentUser,
  myReview,
  onChanged,
}: {
  placeId: string;
  reviews: ReviewWithAuthor[];
  loading: boolean;
  error: string | null;
  ratingAvg: number;
  ratingCount: number;
  currentUser: User | null;
  myReview: ReviewWithAuthor | null;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);

  // Reviews from everyone except the signed-in user (theirs renders in the form area).
  const otherReviews = currentUser
    ? reviews.filter((r) => r.user_id !== currentUser.id)
    : reviews;

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={`${HEAD} text-[1.875rem] lg:text-[2.25rem]`}>Reviews</h2>
          {ratingCount > 0 ? (
            <div className="mt-1 flex items-center gap-2">
              <StarRating value={ratingAvg} />
              <span className="text-sm font-bold text-foreground">{ratingAvg.toFixed(1)}</span>
              <span className="text-sm text-muted-foreground">
                from {ratingCount} {ratingCount === 1 ? "review" : "reviews"}
              </span>
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">No reviews yet.</p>
          )}
        </div>
      </header>

      {/* Authoring area */}
      {currentUser ? (
        myReview && !editing ? (
          <OwnReviewCard review={myReview} onEdit={() => setEditing(true)} onChanged={onChanged} />
        ) : (
          <ReviewForm
            placeId={placeId}
            userId={currentUser.id}
            existing={myReview}
            onCancel={myReview ? () => setEditing(false) : undefined}
            onSaved={() => {
              setEditing(false);
              onChanged();
            }}
          />
        )
      ) : (
        <div>
          <p className="text-lg text-white/80">
            <Link href="/login" className="font-bold text-white underline underline-offset-4">
              Sign in
            </Link>{" "}
            to leave a review.
          </p>
        </div>
      )}

      {/* Error / loading / list */}
      {error ? (
        <p role="alert" className="text-white/80">The reviews didn&apos;t load. Reload the page to try again.</p>
      ) : loading ? (
        <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading reviews…
        </div>
      ) : otherReviews.length === 0 ? (
        ratingCount === 0 && (
          <p className="text-sm text-muted-foreground">Be the first to review this place.</p>
        )
      ) : (
        <div className="space-y-3">
          {otherReviews.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// A single review card (other people's reviews)
// ---------------------------------------------------------------------------

function ReviewAvatar({ author }: { author: PublicProfile | null }) {
  const name = authorName(author);
  if (author?.avatar_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={author.avatar_url}
        alt=""
        className="h-9 w-9 shrink-0 rounded-full border border-border object-cover"
      />
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold">
      {initials(name)}
    </div>
  );
}

function ReviewCard({ review }: { review: ReviewWithAuthor }) {
  return (
    <article className="border-b border-white/15 py-4">
      <div className="flex items-start gap-3">
        <ReviewAvatar author={review.author} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate text-sm font-bold text-foreground">
              {authorName(review.author)}
            </span>
            <span className="text-xs text-muted-foreground">{relativeTime(review.created_at)}</span>
          </div>
          <div className="mt-0.5">
            <StarRating value={review.rating} />
          </div>
          {review.body && (
            <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">{review.body}</p>
          )}
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// The signed-in user's own review (with edit / delete controls)
// ---------------------------------------------------------------------------

function OwnReviewCard({
  review,
  onEdit,
  onChanged,
}: {
  review: ReviewWithAuthor;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleDelete() {
    if (!window.confirm("Delete your review?")) return;
    setDeleting(true);
    setErr(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("place_reviews").delete().eq("id", review.id);
      if (error) throw error;
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
      setDeleting(false);
    }
  }

  return (
    <article className="border-b border-white/15 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            Your review
          </p>
          <div className="mt-1">
            <StarRating value={review.rating} />
          </div>
          {review.body && (
            <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">{review.body}</p>
          )}
          {err && <p className="mt-2 text-xs text-[#ff8a8f]">{err}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            title="Edit"
            aria-label="Edit your review"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            title="Delete"
            aria-label="Delete your review"
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/15 hover:text-white disabled:opacity-50"
          >
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Add / edit review form (upsert on place_id,user_id)
// ---------------------------------------------------------------------------

function ReviewForm({
  placeId,
  userId,
  existing,
  onCancel,
  onSaved,
}: {
  placeId: string;
  userId: string;
  existing: ReviewWithAuthor | null;
  /** Provided only when editing an existing review (lets the user back out). */
  onCancel?: () => void;
  onSaved: () => void;
}) {
  const [rating, setRating] = useState<number>(existing?.rating ?? 0);
  const [body, setBody] = useState<string>(existing?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (rating < 1 || rating > 5) {
      setErr("Pick a rating from 1 to 5 stars.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("place_reviews").upsert(
        { place_id: placeId, user_id: userId, rating, body: body.trim() || null },
        { onConflict: "place_id,user_id" },
      );
      if (error) throw error;
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl bg-white/8 p-5">
      <p className="font-bold">
        {existing ? "Edit your review" : "Add your review"}
      </p>
      <div className="mt-3 space-y-3">
        <div className="flex items-center gap-3">
          <StarRating value={rating} size="md" onSelect={setRating} />
          {rating > 0 && <span className="text-sm text-muted-foreground">{rating}/5</span>}
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share a few words (optional)"
          rows={3}
          className="w-full resize-y rounded-xl bg-white/12 px-4 py-3 text-base placeholder:text-white/60 focus-visible:outline-3 focus-visible:outline-white"
        />
        {err && <p className="text-xs text-[#ff8a8f]">{err}</p>}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className={`${WHITE} h-12 text-base`}
          >
            {busy ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving…
              </>
            ) : existing ? (
              "Save changes"
            ) : (
              "Post review"
            )}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className={`${MUTED} h-12 text-base`}
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
