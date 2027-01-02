"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useSupabase } from "@/components/providers/supabase-provider";
import {
  EVENT_FILTERS, groupEvents, shortDate, timeLabel, type CommunityEvent,
} from "@/lib/community-events";

const DAYS_SHOWN = 14;

const MORE_CALENDARS = [
  { label: "Downtown Fayetteville", href: "https://visitdowntownfayetteville.com/explore-downtown/calendar/" },
  { label: "Visit Fayetteville", href: "https://www.visitfaync.com/events/" },
  { label: "Cape Fear Botanical Garden", href: "https://capefearbg.org/events/" },
  { label: "Gilbert Theater", href: "https://www.gilberttheater.com/our-2026-2027-season/" },
  { label: "Fort Bragg MWR", href: "https://bragg.armymwr.com/calendar" },
  { label: "Greater Fayetteville Chamber", href: "https://business.faybiz.com/events/" },
  { label: "Fayetteville Tech", href: "https://www.faytechcc.edu/events/" },
  { label: "Hope Mills", href: "https://townofhopemills.com/calendar.aspx" },
];

function dayHeading(day: string, today: string): string {
  const name = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "long", month: "long", day: "numeric",
  });
  return day === today ? `Today, ${name}` : name;
}

function EventRow({ event: e, compact }: { event: CommunityEvent; compact?: boolean }) {
  const when = e.start_time ? timeLabel(e.start_time) : e.category === "library" ? "All day" : null;
  const extra = [e.ends_on && `${shortDate(e.starts_on)} to ${shortDate(e.ends_on)}`, e.note].filter(Boolean).join(". ");
  return (
    <li>
      <a href={e.url} target="_blank" rel="noopener noreferrer" className="group grid grid-cols-[4.75rem_1fr] gap-3 py-3">
        <span className="pt-0.5 text-sm font-semibold tabular-nums text-foreground">{when}</span>
        <span>
          <span className={`block font-bold leading-snug text-foreground group-hover:underline ${compact ? "text-base" : "text-lg"}`}>{e.title}</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{e.venue}</span>
          {extra && <span className="block text-sm text-muted-foreground">{extra}</span>}
          {!compact && (
            <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground/80">
              {e.organizer}
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">(opens their page)</span>
            </span>
          )}
        </span>
      </a>
    </li>
  );
}

function LibraryList({ summary, events }: { summary: string; events: CommunityEvent[] }) {
  return (
    <details className="border-t border-border">
      <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-foreground underline decoration-foreground/30 underline-offset-4">
        {summary}
      </summary>
      <ul className="divide-y divide-border">
        {events.map((e) => <EventRow key={e.id} event={e} compact />)}
      </ul>
    </details>
  );
}

const libraryCount = (n: number) => (n === 1 ? "1 library event" : `${n} library events`);

export function CommunityEvents() {
  const { supabase } = useSupabase();
  const [data, setData] = useState<{ rows: CommunityEvent[]; today: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("all");
  const [days, setDays] = useState(DAYS_SHOWN);

  useEffect(() => {
    let active = true;
    async function load() {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
      const { data: rows, error } = await supabase
        .from("community_events")
        .select("id,title,starts_on,start_time,ends_on,venue,url,organizer,category,note")
        .eq("status", "visible")
        .or(`starts_on.gte.${today},ends_on.gte.${today}`)
        .order("starts_on")
        .order("start_time", { nullsFirst: false })
        .order("title")
        .limit(1000);
      if (!active) return;
      if (error) return setFailed(true);
      setData({ rows: rows as CommunityEvent[], today });
    }
    void load();
    return () => {
      active = false;
    };
  }, [supabase]);

  const grouped = useMemo(() => {
    if (!data) return null;
    const allowed = EVENT_FILTERS.find((f) => f.key === filter)!.categories;
    return groupEvents(data.rows.filter((r) => allowed.includes(r.category)), data.today);
  }, [data, filter]);

  return (
    <section aria-label="Around Fayetteville" className="mx-auto max-w-3xl space-y-6">
      <div role="group" aria-label="Kind of event" className="flex flex-wrap gap-2">
        {EVENT_FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => {
              setFilter(f.key);
              setDays(DAYS_SHOWN);
            }}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
              filter === f.key
                ? "border-foreground bg-foreground text-background"
                : "border-border text-foreground hover:bg-foreground/5"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!grouped && !failed && <p className="text-muted-foreground">Loading events…</p>}
      {failed && (
        <p role="status" className="rounded-lg border border-border p-4 text-sm text-foreground">
          Events can&apos;t load right now. Try again in a few minutes, or use the calendars below.
        </p>
      )}

      {grouped && grouped.now.length > 0 && (
        <div>
          <h2 className="text-xl font-bold text-foreground">Happening now</h2>
          <ul className="mt-1 divide-y divide-border">
            {grouped.now.map((e) => <EventRow key={e.id} event={{ ...e, start_time: null }} />)}
          </ul>
        </div>
      )}

      {grouped?.days.slice(0, days).map(({ day, events, library }) => {
        const heading = dayHeading(day, data!.today);
        // A day with only library programs is one line, so bigger events stand out.
        if (filter !== "library" && events.length === 0) {
          return <LibraryList key={day} summary={`${heading}: ${libraryCount(library.length)}`} events={library} />;
        }
        return (
          <div key={day}>
            <h2 className="border-b-2 border-foreground/80 pb-1.5 text-base font-bold text-foreground">{heading}</h2>
            <ul className="divide-y divide-border">
              {(filter === "library" ? library : events).map((e) => (
                <EventRow key={e.id} event={e} compact={filter === "library"} />
              ))}
            </ul>
            {filter !== "library" && library.length > 0 && (
              <LibraryList summary={libraryCount(library.length)} events={library} />
            )}
          </div>
        );
      })}

      {grouped && grouped.now.length + grouped.days.length === 0 && (
        <p className="text-muted-foreground">Nothing listed here yet. Try another kind of event.</p>
      )}
      {grouped && grouped.days.length > days && (
        <button type="button" onClick={() => setDays(days + DAYS_SHOWN)} className="min-h-11 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:bg-foreground/5">
          Show later events
        </button>
      )}

      <div className="border-t border-border pt-6">
        <h2 className="text-xl font-bold text-foreground">More local calendars</h2>
        <ul className="mt-2 grid sm:grid-cols-2 sm:gap-x-8">
          {MORE_CALENDARS.map((c) => (
            <li key={c.href}>
              <a href={c.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-current">
                {c.label}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          Plans change, so check the organizer&apos;s page before you go. WCCG 104.5 FM lists these events and is not running or endorsing them.
        </p>
      </div>
    </section>
  );
}
