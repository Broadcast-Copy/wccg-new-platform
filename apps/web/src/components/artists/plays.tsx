import { addDays, clock, longDay, plural, shortDay, type Play } from "@/lib/artist-music";

/** Thirty days up to the last one the station has sent, one column a day. */
export function MonthStrip({ days, through }: { days: string[]; through: string }) {
  const count = new Map<string, number>();
  for (const d of days) count.set(d, (count.get(d) ?? 0) + 1);
  const top = Math.max(4, ...count.values());
  const all = Array.from({ length: 30 }, (_, i) => addDays(through, i - 29));
  return (
    <figure>
      <div role="img" aria-label={`${plural(days.length, "play")} in the 30 days to ${longDay(through)}`} className="flex h-14 items-end gap-0.5 border-b border-foreground/40">
        {all.map((d) => {
          const n = count.get(d) ?? 0;
          return (
            <span key={d} title={`${shortDay(d)}: ${plural(n, "play")}`} className="flex h-full flex-1 items-end hover:bg-foreground/10">
              {n > 0 && <span className="w-full rounded-t-[3px] bg-[var(--aired)]" style={{ height: `${(n / top) * 100}%` }} />}
            </span>
          );
        })}
      </div>
      <figcaption className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{shortDay(all[0])}</span><span>{shortDay(through)}</span></figcaption>
    </figure>
  );
}

const AXIS = [[0, "12 AM"], [6, "6 AM"], [12, "Noon"], [18, "6 PM"]] as const;
const left = (t: string) => { const [h, m] = t.split(":").map(Number); return `${((h + m / 60) / 24) * 100}%`; };

/** The broadcast day, midnight to midnight, one row a day, a mark where the song started. */
export function PlayBoard({ plays, from, to }: { plays: Play[]; from: string; to: string }) {
  const rows: string[] = [];
  for (let d = to; d >= from; d = addDays(d, -1)) rows.push(d);
  return (
    <div role="img" aria-label={`${plural(plays.length, "play")}, shown by day and time. The same plays are listed below.`} className="[print-color-adjust:exact]">
      <div aria-hidden className="ml-24 flex h-6 text-xs text-muted-foreground">{AXIS.map(([h, l]) => <span key={h} className="flex-1">{l}</span>)}</div>
      <div className="border-y border-foreground/60">
        {rows.map((d) => (
          <div key={d} className="flex items-center">
            <span className="w-24 shrink-0 text-xs text-muted-foreground">{shortDay(d)}</span>
            <div className="relative h-5 flex-1 border-b border-border bg-[repeating-linear-gradient(to_right,var(--color-border)_0_1px,transparent_1px_25%)]">
              {plays.filter((p) => p.aired_on === d).map((p) => (
                <span key={p.aired_at} title={`${longDay(d)}, ${clock(p.aired_at)}`} className="absolute inset-y-0 w-4 -translate-x-1/2 before:absolute before:inset-y-[3px] before:left-1/2 before:w-2 before:-translate-x-1/2 before:rounded-[2px] before:bg-[var(--aired)]" style={{ left: left(p.aired_at) }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
