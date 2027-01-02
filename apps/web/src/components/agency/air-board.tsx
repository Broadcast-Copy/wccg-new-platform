import { hours, type SpotState } from "@/lib/agency-portal";

/** One day on the board: the hours that were bought, and each spot at its time. */
export interface BoardRow {
  key: string;
  label: string;
  bands: { from: number; to: number; count: number }[];
  marks: { id: string; at: number; state: SpotState; title: string }[];
}

const AXIS = [0, 3, 6, 9, 12, 15, 18, 21];
const axisLabel = (h: number) => (h === 0 ? "12 AM" : h === 12 ? "Noon" : `${h % 12} ${h < 12 ? "AM" : "PM"}`);
const pct = (h: number) => `${(h / 24) * 100}%`;

/* Shape carries the meaning as well as color: solid aired, outlined booked, crossed did not air. */
const MARK: Partial<Record<SpotState, string>> = {
  aired: "bg-[var(--on-air)]",
  booked: "border-2 border-foreground bg-background",
  missed: "bg-[linear-gradient(135deg,transparent_42%,var(--color-foreground)_42%,var(--color-foreground)_58%,transparent_58%)] border border-foreground/50",
};

/**
 * The broadcast day, midnight to midnight, one row a day. Ordered time shows as
 * a shaded stretch; each spot lands on the row where it is booked or aired.
 */
export function AirBoard({ rows, label }: { rows: BoardRow[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="[print-color-adjust:exact]">
      <div className="ml-20 flex h-6 text-xs text-muted-foreground sm:ml-28" aria-hidden>
        {AXIS.map((h) => <span key={h} className={`flex-1 whitespace-nowrap ${h % 6 ? "hidden sm:block" : ""}`}>{axisLabel(h)}</span>)}
      </div>
      <div className="border-y border-foreground/70">
        {rows.map((r) => (
          <div key={r.key} className="flex border-b border-border last:border-b-0">
            <span className="w-20 shrink-0 self-center whitespace-nowrap text-xs text-foreground sm:w-28 sm:text-sm">{r.label}</span>
            <div className="relative h-7 flex-1 bg-[repeating-linear-gradient(to_right,var(--color-border)_0_1px,transparent_1px_12.5%)]">
              {r.bands.map((b) => (
                <span
                  key={`${b.from}-${b.to}`} title={`${b.count} ordered, ${hours(b.from, b.to)}`}
                  className="absolute inset-y-1 flex items-center justify-center bg-[var(--ordered)] text-xs font-semibold tabular-nums text-foreground"
                  style={{ left: pct(b.from), width: pct(b.to - b.from) }}
                >
                  {b.count > 0 && b.count}
                </span>
              ))}
              {r.marks.map((m) => (
                <span key={m.id} title={m.title} className={`absolute inset-y-0.5 w-1.5 -translate-x-1/2 sm:w-2 ${MARK[m.state] ?? ""}`} style={{ left: pct(m.at) }} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BoardKey() {
  const items: [string, string][] = [
    [MARK.aired as string, "Aired"], [MARK.booked as string, "On the log"], ["bg-[var(--ordered)]", "Time you ordered"], [MARK.missed as string, "Did not air"],
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
      {items.map(([c, t]) => <li key={t} className="flex items-center gap-2"><span aria-hidden className={`h-4 w-2 [print-color-adjust:exact] ${c}`} />{t}</li>)}
    </ul>
  );
}

/** "16:48:00" as hours into the day, for placing on the board. */
export const hourOf = (t: string) => { const [h, m] = t.split(":").map(Number); return h + m / 60; };
