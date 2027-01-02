"use client";

import { useEffect, useState } from "react";
import { CommunityEvents } from "@/components/events/community-events";
import { EventCard } from "@/components/events/event-card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface EventItem {
  id: string;
  title: string;
  description?: string;
  startDate: string;
  venue?: string;
  imageUrl?: string;
  isFree?: boolean;
}

// Raw shape of a `public.events` row (snake_case) we read from Supabase.
interface EventRow {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  venue: string | null;
  image_url: string | null;
  banner_url: string | null;
  is_free: boolean;
}

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchEvents() {
      try {
        const supabase = createClient();
        // RLS only exposes PUBLISHED events to anon visitors; filter explicitly
        // so creators don't see their own drafts mixed into the public list.
        const { data, error: queryError } = await supabase
          .from("events")
          .select(
            "id, title, description, start_date, venue, image_url, banner_url, is_free",
          )
          .eq("status", "PUBLISHED")
          .gte("end_date", new Date().toISOString())
          .order("start_date", { ascending: true });

        if (cancelled) return;

        if (queryError) {
          setError("WCCG's own events can't load right now.");
          setEvents([]);
          return;
        }

        const mapped: EventItem[] = ((data as EventRow[] | null) ?? []).map(
          (row) => ({
            id: row.id,
            title: row.title,
            description: row.description ?? undefined,
            startDate: row.start_date,
            venue: row.venue ?? undefined,
            imageUrl: row.image_url ?? row.banner_url ?? undefined,
            isFree: row.is_free,
          }),
        );
        setError(null);
        setEvents(mapped);
      } catch {
        if (!cancelled) {
          setError("WCCG's own events can't load right now.");
          setEvents([]);
        }
      }
    }

    fetchEvents();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-gray-900 via-orange-950/60 to-gray-900 border border-border/30">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0" style={{ backgroundImage: `radial-gradient(circle at 30% 40%, rgba(249,115,22,0.3) 0%, transparent 50%), radial-gradient(circle at 70% 70%, rgba(139,92,246,0.2) 0%, transparent 50%)` }} />
        </div>
        <div className="relative px-6 py-10 sm:px-10 sm:py-14">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-red-600 shadow-xl shadow-orange-500/20">
              <CalendarDays className="h-8 w-8 text-white" />
            </div>
            <div className="flex-1">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-2">Local events</h1>
              <p className="text-base text-white/60 max-w-2xl">Shows, games, comedy, art and family fun around Fayetteville and Cumberland County.</p>
            </div>
            <Button asChild className="rounded-full gap-2 bg-orange-500 hover:bg-orange-600 text-white shadow-lg shadow-orange-500/20">
              <Link href="/events/create"><Plus className="h-4 w-4" />Create Event</Link>
            </Button>
          </div>
        </div>
      </div>

      {events.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-foreground">From WCCG</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} eventId={event.id} title={event.title} description={event.description}
                date={new Date(event.startDate).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                venue={event.venue} ticketPrice={event.isFree ? "Free" : "Ticketed"} />
            ))}
          </div>
        </section>
      )}
      {error && <p role="status" className="text-sm text-muted-foreground">{error}</p>}

      <CommunityEvents />
    </div>
  );
}
