"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { clockLabel, inEffect, NWS_ALERTS_URL, parseAlerts, type WeatherAlert } from "@/lib/community-news";

const REFRESH_MS = 2 * 60_000;
const STALE_MS = 10 * 60_000;

export function WeatherAlerts() {
  const [alerts, setAlerts] = useState<WeatherAlert[]>([]);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const res = await fetch(NWS_ALERTS_URL, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const next = parseAlerts(await res.json());
        if (!active) return;
        setAlerts(next);
        setCheckedAt(new Date());
        setFailed(false);
      } catch {
        if (active) setFailed(true);
      }
      if (active) setNow(new Date());
    }
    void check();
    const timer = setInterval(check, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!now) return <p className="text-sm text-muted-foreground">Checking for weather alerts…</p>;

  const source = (
    <a href="https://www.weather.gov/rah/" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
      National Weather Service
    </a>
  );

  // Never say "no alerts" unless the Weather Service has just said so.
  if (!checkedAt || (failed && now.getTime() - checkedAt.getTime() > STALE_MS)) {
    return (
      <p role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
        We can&apos;t reach the weather alert service right now. Check the {source} directly.
      </p>
    );
  }

  const current = inEffect(alerts, now);
  if (current.length === 0) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        No weather alerts for Cumberland County as of {clockLabel(checkedAt.toISOString(), now)}, from the {source}.
      </p>
    );
  }

  return (
    <section aria-label="Weather alerts" className="space-y-3">
      {current.map((a) => (
        <article key={a.id} role="alert" className="rounded-lg bg-[#b91c1c] px-4 py-4 text-white sm:px-5">
          <h2 className="flex items-start gap-2 text-xl font-bold leading-tight">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            {a.event}
          </h2>
          <p className="mt-1 text-sm font-medium">
            In effect until {clockLabel(a.until, now)}. Issued {clockLabel(a.sent, now)}.
          </p>
          {a.instruction && <p className="mt-2 whitespace-pre-line text-sm">{a.instruction}</p>}
          {a.description && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-semibold">Read the full alert</summary>
              <p className="mt-2 whitespace-pre-line">{a.description}</p>
            </details>
          )}
        </article>
      ))}
      <p className="text-sm text-muted-foreground">
        From the {source}, checked {clockLabel(checkedAt.toISOString(), now)}.
      </p>
    </section>
  );
}
