"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { getDistanceMeters, useGeolocation } from "@/hooks/use-geolocation";
import { awardCheckInPoints } from "@/hooks/use-listening-points";
import {
  CHECK_IN_RADIUS_METERS,
  isOpenOn,
  todayEastern,
  type CheckInLocation,
} from "@/lib/check-in";

function formatDistance(meters: number): string {
  const miles = meters / 1609.34;
  return miles < 0.1 ? `${Math.round(meters * 3.281)} feet away` : `${miles.toFixed(1)} miles away`;
}

export default function CheckInClient({ locations }: { locations: CheckInLocation[] }) {
  const { user } = useAuth();
  const { latitude, longitude, error, loading, refresh } = useGeolocation();
  // Read after mount: the page is built ahead of time, on some other day.
  const [today, setToday] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    queueMicrotask(() => setToday(todayEastern()));
  }, []);

  const open = useMemo(
    () => (today ? locations.filter((l) => isOpenOn(l, today)) : []),
    [locations, today],
  );
  const located = latitude !== null && longitude !== null;

  function checkIn(location: CheckInLocation) {
    setMessage(
      awardCheckInPoints(location.id)
        ? `You're checked in at ${location.name}. 10 points added.`
        : `You already checked in at ${location.name}.`,
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Street team check-in</h1>
        <p className="mt-3 max-w-prose text-muted-foreground">
          When WCCG is out in Fayetteville, check in at the spot and get 10 points.
        </p>
      </header>

      {today && open.length === 0 && (
        <div className="border-t border-border pt-6">
          <h2 className="text-xl font-bold">We&apos;re not out anywhere today</h2>
          <p className="mt-2 max-w-prose text-muted-foreground">
            The next stop will show up here on the day. Until then, see what else is happening around town.
          </p>
          <Button asChild className="mt-4">
            <Link href="/events">See local events</Link>
          </Button>
        </div>
      )}

      {open.length > 0 && !user && (
        <p>
          <Link href="/login" className="font-semibold underline underline-offset-4">
            Sign in
          </Link>{" "}
          to check in and keep your points.
        </p>
      )}
      {open.length > 0 && user && !located && (
        <div className="space-y-2">
          <Button onClick={refresh} disabled={loading}>
            {loading ? "Finding you…" : "Share my location"}
          </Button>
          <p className="text-sm text-muted-foreground">
            {error ?? "Your location is only used to confirm you're at the stop."}
          </p>
        </div>
      )}

      {open.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {open.map((location) => {
            const meters = located
              ? getDistanceMeters(latitude, longitude, location.lat, location.lng)
              : null;
            return (
              <li key={location.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">{location.name}</h2>
                  <p className="text-sm text-muted-foreground">{location.address}</p>
                  {location.description && <p className="mt-1 text-sm">{location.description}</p>}
                  {meters !== null && <p className="mt-1 text-sm font-medium">{formatDistance(meters)}</p>}
                </div>
                {user && (
                  <Button
                    disabled={meters === null || meters > CHECK_IN_RADIUS_METERS}
                    onClick={() => checkIn(location)}
                  >
                    Check in
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p role="status" aria-live="polite" className="font-medium">{message}</p>
    </div>
  );
}
