"use client";

/**
 * Audience growth: /my/admin/audience
 *
 * Followers gained and lost, social views and posts, and online listening,
 * from audience_daily (migration 124). Real data only: a period or a stream
 * without data says so instead of showing 0.
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Minus, RefreshCw, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { TrendChart, type Mark } from "@/components/audience/charts";
import { Button } from "@/components/ui/button";
import {
  addDays, averageListeners, buckets, levelAt, longDay, netChange, percentChange, previousSum, signed, sum,
  type Bucket, type Metric, type Range, type Series,
} from "@/lib/audience";
import { STATIONS } from "@/lib/stations";
import { createClient } from "@/lib/supabase/client";

const SOCIAL = [
  { id: "instagram", name: "Instagram", people: "followers" },
  { id: "facebook", name: "Facebook", people: "followers" },
  { id: "youtube", name: "YouTube", people: "subscribers" },
  { id: "tiktok", name: "TikTok", people: "followers" },
];
const RANGES: { id: Range; label: string; per: string }[] = [
  { id: "30d", label: "Last 30 days", per: "per day" },
  { id: "90d", label: "Last 13 weeks", per: "per week" },
  { id: "12m", label: "Last 12 months", per: "per month" },
];
const whole = (n: number) => Math.round(n).toLocaleString("en-US");

export default function AudiencePage() {
  const [series, setSeries] = useState<Series[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [range, setRange] = useState<Range>("12m");
  const [table, setTable] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    const from = addDays(new Date().toISOString().slice(0, 10), -800);
    const { data, error: failed } = await createClient().rpc("audience_series", {
      p_station: "station_wccg",
      p_from: from,
    });
    setError(!!failed);
    if (!failed) setSeries(data as Series[]);
    setBusy(false);
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const find = (channel: string, metric: Metric, grain: Series["grain"] = "day") =>
    series?.find((s) => s.channel === channel && s.metric === metric && s.grain === grain)?.points ?? [];
  const lastDay = (ids: string[]) =>
    (series ?? [])
      .filter((s) => s.grain === "day" && ids.includes(s.channel))
      .map((s) => s.points[s.points.length - 1][0])
      .sort()
      .pop();

  const per = RANGES.find((r) => r.id === range)!.per;
  const socialEnd = lastDay(SOCIAL.map((s) => s.id));
  const socialBuckets = socialEnd ? buckets(range, socialEnd) : [];
  const social = SOCIAL.filter((s) => find(s.id, "followers").length > 0);
  const listenEnd = lastDay(STATIONS.map((s) => s.id));
  const listenBuckets = listenEnd ? buckets(range, listenEnd) : [];
  const streams = STATIONS.map((s) => ({
    ...s,
    daily: find(s.id, "hours"),
    monthly: find(s.id, "hours", "month"),
  }));

  return (
    <div className="space-y-8 pb-12">
      <PageHeader
        icon={TrendingUp}
        title="Audience Growth"
        description="Who we are gaining and losing on social media and on the online streams"
      >
        <Button variant="outline" size="sm" onClick={load} disabled={busy}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${busy ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </PageHeader>

      {error && (
        <p role="alert" className="rounded-xl border border-border bg-card p-4 text-sm text-foreground">
          The audience numbers could not be loaded{series ? ", so these are the last ones that did" : ""}. Try Refresh.
        </p>
      )}
      {!series && busy && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading
        </p>
      )}

      {series && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Period" className="flex rounded-lg border border-border bg-card p-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={range === r.id}
                  onClick={() => setRange(r.id)}
                  className={`rounded-md px-3 py-1.5 text-sm ${range === r.id ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" aria-pressed={table} onClick={() => setTable(!table)}>
              {table ? "Show charts" : "Show tables"}
            </Button>
          </div>

          <section className="space-y-4">
            <SectionTitle title="Social media" note={socialEnd ? `Data through ${longDay(socialEnd)}` : undefined} />
            {!socialEnd && <Empty>No social media numbers have been sent yet.</Empty>}
            <div className="grid gap-4 lg:grid-cols-3">
              {social.map((s) => {
                const followers = find(s.id, "followers");
                const views = find(s.id, "views");
                const start = socialBuckets[0].start;
                const net = netChange(followers, start, socialEnd!);
                const viewsNow = sum(views, start, socialEnd!);
                const change = marks(socialBuckets, (b) => netChange(followers, b.start, b.end));
                const viewMarks = marks(socialBuckets, (b) => sum(views, b.start, b.end));
                const posts = sum(find(s.id, "posts"), start, socialEnd!);
                return (
                  <article key={s.id} className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5">
                    <Headline
                      name={s.name}
                      value={whole(levelAt(followers, socialEnd!) ?? 0)}
                      unit={s.people}
                      delta={net}
                      note="in this period"
                    />
                    {table ? (
                      <Table
                        heads={["Period", s.people, "Net", "Views", "Posts"]}
                        rows={socialBuckets.map((b, i) => [
                          b.label,
                          cell(sum(followers, b.start, b.end) === null ? null : levelAt(followers, b.end)),
                          change[i].value === null ? "No data" : signed(change[i].value),
                          cell(viewMarks[i].value),
                          cell(sum(find(s.id, "posts"), b.start, b.end)),
                        ])}
                      />
                    ) : (
                      <>
                        <Plot title={`Total ${s.people}`}>
                          <TrendChart
                            kind="line" title={`${s.name} ${s.people}`} format={whole}
                            marks={marks(socialBuckets, (b) => (sum(followers, b.start, b.end) === null ? null : levelAt(followers, b.end)))}
                          />
                        </Plot>
                        <Plot title={`Gained or lost ${per}`}>
                          <TrendChart kind="columns" title={`${s.name} ${s.people} gained or lost ${per}`} format={signed} marks={change} />
                        </Plot>
                        <Plot title={`Views ${per}`}>
                          <TrendChart kind="columns" title={`${s.name} views ${per}`} format={whole} marks={viewMarks} />
                        </Plot>
                      </>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {viewsNow === null ? "No view data" : `${whole(viewsNow)} views`}
                      {posts !== null && ` and ${whole(posts)} ${posts === 1 ? "post" : "posts"} published, stories included,`} in this period.
                    </p>
                  </article>
                );
              })}
            </div>
            {!!socialEnd && !social.some((s) => s.id === "tiktok") && <Empty>TikTok is not connected, so it has no numbers here.</Empty>}
          </section>

          <section className="space-y-4">
            <SectionTitle title="Online listening" note={listenEnd ? `Data through ${longDay(listenEnd)}` : undefined} />
            <p className="max-w-3xl text-sm text-muted-foreground">
              People listening on the internet streams. This does not include anyone listening on an FM radio.
            </p>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {streams.map((s) => {
                const monthlyOnly = s.daily.length === 0 && s.monthly.length > 0;
                const months = monthlyOnly ? buckets("12m", listenEnd ?? s.monthly[s.monthly.length - 1][0]) : [];
                const use = monthlyOnly ? months : listenBuckets;
                const points = monthlyOnly ? s.monthly : s.daily;
                if (points.length === 0 || use.length === 0) {
                  return (
                    <article key={s.id} className="rounded-xl border border-border bg-card p-5">
                      <h3 className="text-sm font-semibold text-foreground">{s.name}</h3>
                      <p className="mt-2 text-sm text-muted-foreground">No listening history has been recorded for this stream.</p>
                    </article>
                  );
                }
                const start = use[0].start;
                const end = use[use.length - 1].end;
                const hours = marks(use, (b) => sum(points, b.start, b.end));
                const total = sum(points, start, end);
                const avg = monthlyOnly ? null : averageListeners(points, start, end);
                const trend = monthlyOnly ? null : percentChange(total, previousSum(points, start, end));
                return (
                  <article key={s.id} className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5">
                    <Headline
                      name={s.name}
                      value={avg === null ? cell(total) : avg.toLocaleString("en-US", { maximumFractionDigits: 1 })}
                      unit={avg === null ? "listening hours" : "listening at a time, on average"}
                      delta={trend}
                      suffix="%"
                      note="hours vs the period before"
                    />
                    {table ? (
                      <Table
                        heads={["Period", "Hours"]}
                        rows={use.map((b, i) => [b.label, cell(hours[i].value)])}
                      />
                    ) : (
                      <Plot title={`Listening hours ${monthlyOnly ? "per month" : per}`}>
                        <TrendChart kind="columns" title={`${s.name} listening hours`} format={(n) => `${whole(n)} hours`} marks={hours} />
                      </Plot>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {monthlyOnly ? "Monthly reports" : "Records"} from {longDay(points[0][0])} to {longDay(points[points.length - 1][0])}.
                    </p>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="space-y-4">
            <SectionTitle title="FM radio ratings" />
            <Empty>
              No Nielsen ratings report for WCCG is on file, so FM listening cannot be charted yet. Once a report is on file, it
              belongs here.
            </Empty>
          </section>
        </>
      )}
    </div>
  );
}

const marks = (list: Bucket[], value: (b: Bucket) => number | null): Mark[] =>
  list.map((b) => ({ label: b.label, value: value(b) }));
const cell = (n: number | null) => (n === null ? "No data" : whole(n));

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{children}</p>;
}

function Plot({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-medium text-muted-foreground">{title}</h4>
      {children}
    </div>
  );
}

function Headline({ name, value, unit, delta, suffix = "", note }: {
  name: string;
  value: string;
  unit: string;
  delta: number | null;
  suffix?: string;
  note: string;
}) {
  const shown = delta === null ? null : Math.round(delta);
  const Icon = !shown ? Minus : shown > 0 ? ArrowUp : ArrowDown;
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">{name}</h3>
      <p className="mt-1 text-3xl font-semibold text-foreground">
        {value} <span className="text-sm font-normal text-muted-foreground">{unit}</span>
      </p>
      <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
        {shown === null ? (
          "No earlier period to compare"
        ) : (
          <>
            <Icon className={`h-4 w-4 ${shown > 0 ? "text-[#257de0]" : shown < 0 ? "text-[#ec4647]" : ""}`} aria-hidden />
            <span className="font-semibold text-foreground">{signed(shown)}{suffix}</span> {note}
          </>
        )}
      </p>
    </div>
  );
}

function Table({ heads, rows }: { heads: string[]; rows: string[][] }) {
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-card text-muted-foreground">
          <tr>
            {heads.map((h, i) => (
              <th key={h} className={`py-1.5 font-medium first-letter:uppercase ${i ? "pl-2 text-right" : "text-left"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r[0]} className="border-t border-border">
              {r.map((c, i) => (
                <td key={i} className={`py-1.5 ${i ? "pl-2 text-right tabular-nums text-foreground" : "text-muted-foreground"}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
