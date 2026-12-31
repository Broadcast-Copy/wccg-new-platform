"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { useSupabase } from "@/components/providers/supabase-provider";
import {
  clockLabel, dayLabel, groupByDay, NEWS_SOURCE_KEYS, NEWS_SOURCES,
  type NewsRow, type NewsSource, type SourceStatus,
} from "@/lib/community-news";
import { WeatherAlerts } from "./weather-alerts";

const REFRESH_MS = 2 * 60_000;
const BEHIND_MS = 60 * 60_000;
const PAGE = 20;

const OFFICIAL_LINKS = [
  { label: "Sign up for Cumberland Alerts", note: "Emergency calls and texts from the county", href: "https://www.cumberlandcountync.gov/emergencyservices/cumberland-alerts" },
  { label: "See the PWC outage map", note: "Current power outages", href: "https://outagemap.faypwc.com/" },
  { label: "Read City of Fayetteville news", note: "Releases on the city's own site", href: "https://www.fayettevillenc.gov/Media-Releases" },
  { label: "Read county public notices", note: "Hearings, bids and legal notices", href: "https://www.cumberlandcountync.gov/top-navigation-groups/your-gov/county-news/public-notices" },
];

type Loaded = { rows: NewsRow[]; sources: SourceStatus[]; at: Date };

export function CommunityNews({ section }: { section?: NewsSource }) {
  const { supabase } = useSupabase();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let active = true;
    async function load() {
      let query = supabase.from("community_news")
        .select("id,source,title,url,published_on")
        .eq("status", "visible");
      if (section) query = query.eq("source", section);
      const [news, sources] = await Promise.all([
        query
          .order("published_on", { ascending: false })
          .order("published_at", { ascending: false, nullsFirst: false })
          .order("first_seen_at", { ascending: false })
          .order("id")
          .limit(limit + 1),
        supabase.from("community_news_sources").select("source,last_ok_at"),
      ]);
      if (!active) return;
      if (news.error || sources.error) return setFailed(true);
      setFailed(false);
      setData({ rows: news.data as NewsRow[], sources: sources.data as SourceStatus[], at: new Date() });
    }
    void load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [supabase, section, limit]);

  const shown = section ? [section] : NEWS_SOURCE_KEYS;
  const behind = data
    ? shown.flatMap((key) => {
        const ok = data.sources.find((s) => s.source === key)?.last_ok_at ?? null;
        return ok && data.at.getTime() - new Date(ok).getTime() < BEHIND_MS ? [] : [{ key, ok }];
      })
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <header>
        <h1 className="text-3xl font-black leading-tight tracking-tight text-foreground sm:text-4xl">
          {section ? NEWS_SOURCES[section].pageTitle : "Cumberland County news"}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">
          {section
            ? NEWS_SOURCES[section].intro
            : "Public information from the county, the schools and PWC, linked straight to the official posts."}
        </p>
      </header>

      <nav aria-label="News sections" className="flex border-b border-border">
        {[undefined, ...NEWS_SOURCE_KEYS].map((key) => (
          <Link
            key={key ?? "all"}
            href={key ? `/news/${key}` : "/news"}
            aria-current={key === section ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-[3px] px-4 text-[15px] font-semibold ${
              key === section
                ? "border-[#dc2626] text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {key ? NEWS_SOURCES[key].tab : "All"}
          </Link>
        ))}
      </nav>

      <WeatherAlerts />

      {behind.map(({ key, ok }) => (
        <p key={key} role="status" className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
          {ok
            ? `We haven't been able to check ${NEWS_SOURCES[key].name} since ${clockLabel(ok, data!.at)}. `
            : `We haven't been able to check ${NEWS_SOURCES[key].name} yet. `}
          <a href={NEWS_SOURCES[key].officialUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
            Read it on their site
          </a>
        </p>
      ))}

      {!data && !failed && <p className="text-muted-foreground">Loading news…</p>}

      {failed && (
        <div role="status" className="rounded-lg border border-border p-4 text-sm">
          <p className="font-semibold text-foreground">
            {data ? "News can't refresh right now. This list may be out of date." : "News can't load right now."}
          </p>
          <p className="mt-1 text-muted-foreground">Read it at the source:</p>
          <ul className="mt-1">
            {shown.map((key) => (
              <li key={key}>
                <a href={NEWS_SOURCES[key].officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">
                  {NEWS_SOURCES[key].name}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && (
        <div className="space-y-7">
          {groupByDay(data.rows.slice(0, limit)).map(([day, rows]) => (
            <section key={day}>
              <h2 className="text-sm font-semibold text-muted-foreground">{dayLabel(day, data.at)}</h2>
              <ul className="mt-1 divide-y divide-border">
                {rows.map((r) => (
                  <li key={r.id}>
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="group block py-3.5">
                      <span className="block text-lg font-bold leading-snug text-foreground group-hover:underline">{r.title}</span>
                      <span className={`mt-1 flex items-center gap-2 text-sm font-medium ${NEWS_SOURCES[r.source].tagClass}`}>
                        <span className={`h-2 w-2 rounded-full ${NEWS_SOURCES[r.source].dotClass}`} aria-hidden="true" />
                        {NEWS_SOURCES[r.source].name}
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sr-only">(opens the official post)</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {data.rows.length > limit && (
            <button type="button" onClick={() => setLimit(limit + PAGE)} className="min-h-11 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:bg-foreground/5">
              Show older news
            </button>
          )}
        </div>
      )}

      <section className="border-t border-border pt-6">
        <h2 className="text-xl font-bold text-foreground">Official alerts and notices</h2>
        <ul className="mt-2 grid sm:grid-cols-2 sm:gap-x-8">
          {OFFICIAL_LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className="group block py-2.5">
                <span className="block font-semibold text-foreground underline decoration-foreground/30 underline-offset-4 group-hover:decoration-current">{l.label}</span>
                <span className="block text-sm text-muted-foreground">{l.note}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted-foreground">
          In an emergency, call 911. WCCG 104.5 FM gathers these headlines and is not part of, or endorsed by, any agency listed here.
        </p>
      </section>
    </div>
  );
}
