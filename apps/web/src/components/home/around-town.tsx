"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { dayLabel, NEWS_SOURCES, type NewsRow } from "@/lib/community-news";
import { createClient } from "@/lib/supabase/client";

interface EventRow {
  id: string;
  title: string;
  venue: string | null;
  start_date: string;
}

/** Real local headlines and events. Each half is left out when it has nothing. */
export function AroundTown() {
  const [loaded, setLoaded] = useState<{ news: NewsRow[]; events: EventRow[]; at: Date } | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void Promise.all([
      supabase.from("community_news").select("id,source,title,url,published_on")
        .eq("status", "visible").order("published_on", { ascending: false }).limit(4),
      supabase.from("events").select("id,title,venue,start_date")
        .eq("status", "PUBLISHED").eq("visibility", "PUBLIC")
        .gte("start_date", new Date().toISOString()).order("start_date").limit(4),
    ]).then(([news, events]) => {
      if (!active) return;
      setLoaded({
        news: (news.data ?? []) as NewsRow[],
        events: (events.data ?? []) as EventRow[],
        at: new Date(),
      });
    });
    return () => {
      active = false;
    };
  }, []);

  if (!loaded || loaded.news.length + loaded.events.length === 0) return null;
  const { news, events, at } = loaded;
  return (
    <section aria-labelledby="around-town">
      <h2 id="around-town" className="font-display text-3xl sm:text-4xl">Around Fayetteville</h2>
      <div className={news.length && events.length ? "mt-4 grid gap-10 lg:grid-cols-2" : "mt-4"}>
        {news.length > 0 && (
          <div>
            <ul className="divide-y divide-border border-y border-border">
              {news.map((item) => (
                <li key={item.id}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="group block py-3">
                    <span className="block text-lg font-semibold leading-snug underline-offset-4 group-hover:underline">{item.title}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {NEWS_SOURCES[item.source].name}, {dayLabel(item.published_on, at)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <Link href="/news" className="mt-4 inline-block font-bold underline underline-offset-4">More local news</Link>
          </div>
        )}
        {events.length > 0 && (
          <div>
            <ul className="divide-y divide-border border-y border-border">
              {events.map((event) => (
                <li key={event.id}>
                  <Link href={`/events/${event.id}`} className="group block py-3">
                    <span className="block text-lg font-semibold leading-snug underline-offset-4 group-hover:underline">{event.title}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {new Date(event.start_date).toLocaleString("en-US", {
                        timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
                      })}
                      {event.venue && `, ${event.venue}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/events" className="mt-4 inline-block font-bold underline underline-offset-4">All events</Link>
          </div>
        )}
      </div>
    </section>
  );
}
