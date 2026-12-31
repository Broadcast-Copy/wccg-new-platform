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
  addDays, buckets, levelAt, longDay, mostOfMonth, netChange, previousSum, signed, sum,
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
const FLAGSHIP = "stream_wccg";
const one = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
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
  const streams = STATIONS.filter((s) => s.id !== FLAGSHIP);
  // The main stream's host reports by month, and only an average.
  const main = find(FLAGSHIP, "average", "month");
  const mainEnd = [listenEnd, main[main.length - 1]?.[0]].filter((d) => d !== undefined).sort().pop();
  const mainBuckets = main.length ? buckets("12m", mainEnd!, 24) : [];
  const mainMarks = marks(mainBuckets, (b) => sum(main, b.start, b.end));
  const newest = [socialEnd, listenEnd].filter((d) => d !== undefined).sort().pop();
  const [before, latest] = [main[main.length - 2], main[main.length - 1]];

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

          {newest && (
            <section className="space-y-4">
              <SectionTitle title="Gains and losses by month" note={`Data through ${longDay(newest)}`} />
              <MonthTable
                heads={[...social.map((s) => s.name), "Main 104.5 stream", "Other streams"]}
                rows={buckets("12m", newest).map((b, i, all) => ({
                  month: b.label,
                  cells: [
                    ...social.map((s): Cell => {
                      const net = netChange(find(s.id, "followers"), b.start, b.end);
                      return { text: net === null ? null : signed(net), change: net };
                    }),
                    versus(all[i - 1] ?? buckets("12m", addDays(b.start, -1))[11], b, (x) => sum(main, x.start, x.end), one),
                    versus(all[i - 1], b, (x) => add(streams.map((s) => sum(find(s.id, "sessions"), x.start, x.end))), whole, (x) =>
                      streams.some((s) => mostOfMonth(find(s.id, "sessions"), x.start))),
                  ],
                }))}
              />
              <p className="max-w-3xl text-xs text-muted-foreground">
                Social columns are {social.map((s) => s.people).includes("subscribers") ? "followers or subscribers" : "followers"} gained
                or lost that month. The main stream shows average listeners at a time and the other streams show listening
                sessions, each with the change from the
                month before when both months are covered.
              </p>
            </section>
          )}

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
            {latest ? (
              <article className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5">
                <Headline
                  name={STATIONS.find((s) => s.id === FLAGSHIP)!.name}
                  value={one(latest[1])}
                  unit={`listening at a time in ${month(latest[0])}`}
                  delta={before ? Math.round((latest[1] - before[1]) * 10) / 10 : null}
                  note={before ? `since ${month(before[0])}` : ""}
                />
                {table ? (
                  <Table
                    heads={["Month", "Average listeners"]}
                    rows={mainMarks.map((m) => [m.label, m.value === null ? "No data" : one(m.value)])}
                  />
                ) : (
                  <Plot title="Average listeners at a time, last 24 months">
                    <TrendChart kind="columns" title="Average listeners at a time" format={one} marks={mainMarks} />
                  </Plot>
                )}
                <p className="max-w-3xl text-xs text-muted-foreground">
                  Worked out from the stream host&apos;s monthly song reports: the average number of people connected while a
                  song played. Months without a report show no data, and some reports cover only part of a month.
                </p>
              </article>
            ) : (
              <NoHistory name={STATIONS.find((s) => s.id === FLAGSHIP)!.name} />
            )}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {streams.map((s) => {
                const sessions = find(s.id, "sessions");
                if (sessions.length === 0) return <NoHistory key={s.id} name={s.name} />;
                const start = listenBuckets[0].start;
                const total = sum(sessions, start, listenEnd!);
                const earlier = previousSum(sessions, start, listenEnd!);
                const hours = sum(find(s.id, "hours"), start, listenEnd!);
                const perBucket = marks(listenBuckets, (b) => sum(sessions, b.start, b.end));
                return (
                  <article key={s.id} className="min-w-0 space-y-5 rounded-xl border border-border bg-card p-5">
                    <Headline
                      name={s.name}
                      value={cell(total)}
                      unit={total === 1 ? "listening session" : "listening sessions"}
                      delta={total === null || earlier === null ? null : total - earlier}
                      note="vs the period before"
                    />
                    {table ? (
                      <Table
                        heads={["Period", "Sessions", "Hours"]}
                        rows={listenBuckets.map((b, i) => {
                          const h = sum(find(s.id, "hours"), b.start, b.end);
                          return [b.label, cell(perBucket[i].value), h === null ? "No data" : one(h)];
                        })}
                      />
                    ) : (
                      <Plot title={`Listening sessions ${per}`}>
                        <TrendChart kind="columns" title={`${s.name} listening sessions ${per}`} format={whole} marks={perBucket} />
                      </Plot>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {hours !== null && `${one(hours)} hours of listening in this period. `}
                      Records from {longDay(sessions[0][0])} to {longDay(sessions[sessions.length - 1][0])}. Sessions under a
                      minute, bots and the station&apos;s own connections are left out.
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
const month = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
const cell = (n: number | null) => (n === null ? "No data" : whole(n));

interface Cell {
  text: string | null;
  /** Up or down; null when there is nothing to compare with. */
  change: number | null;
  /** The change in words, when `text` is not already the change. */
  note?: string;
}

const add = (list: (number | null)[]) =>
  list.every((n) => n === null) ? null : list.reduce<number>((t, n) => t + (n ?? 0), 0);

function versus(prev: Bucket | undefined, now: Bucket, value: (b: Bucket) => number | null, format: (n: number) => string, full: (b: Bucket) => boolean = () => true): Cell {
  const n = value(now);
  const p = prev && full(prev) && full(now) ? value(prev) : null;
  const change = n === null || p === null ? null : Math.round((n - p) * 10) / 10;
  return { text: n === null ? null : format(n), change, note: change === null ? undefined : signed(change) };
}

function MonthTable({ heads, rows }: { heads: string[]; rows: { month: string; cells: Cell[] }[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="sticky left-0 bg-card px-4 py-3 text-left font-medium">Month</th>
            {heads.map((h) => <th key={h} className="px-4 py-3 text-right font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr key={r.month} className="border-t border-border">
              <th className="sticky left-0 whitespace-nowrap bg-card px-4 py-2 text-left font-normal text-muted-foreground">{r.month}</th>
              {r.cells.map((c, i) => {
                const Icon = !c.change ? null : c.change > 0 ? ArrowUp : ArrowDown;
                return (
                  <td key={heads[i]} className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-foreground">
                    {c.text === null ? (
                      <span className="text-muted-foreground">No data</span>
                    ) : (
                      <span className="inline-flex items-center justify-end gap-1">
                        {c.note && <span className="mr-1">{c.text}</span>}
                        {Icon && <Icon className={`h-3.5 w-3.5 ${c.change! > 0 ? "text-[#257de0]" : "text-[#ec4647]"}`} aria-hidden />}
                        <span className={c.note ? "text-muted-foreground" : ""}>{c.note ?? c.text}</span>
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

function NoHistory({ name }: { name: string }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <h3 className="text-sm font-semibold text-foreground">{name}</h3>
      <p className="mt-2 text-sm text-muted-foreground">No listening history has been recorded for this stream.</p>
    </article>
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

function Headline({ name, value, unit, delta, note }: {
  name: string;
  value: string;
  unit: string;
  delta: number | null;
  note: string;
}) {
  const shown = delta;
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
            <span className="font-semibold text-foreground">{signed(shown)}</span> {note}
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
