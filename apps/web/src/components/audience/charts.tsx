"use client";

import { useEffect, useRef, useState } from "react";
import { ticks } from "@/lib/audience";

// Blue for the measure and for gains, red for losses. Checked for color-blind
// separation and contrast on both card colors; the sign and the direction from
// the zero line carry the same meaning without color.
const UP = "#257de0";
const DOWN = "#ec4647";

export interface Mark {
  label: string;
  value: number | null;
}

const compact = (n: number) =>
  n >= 10_000 ? `${Number((n / 1000).toFixed(1))}K` : n.toLocaleString("en-US");

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * One measure over time, as columns (gains above zero, losses below) or a
 * line. Hover, touch or arrow keys read any period; gaps are left empty.
 */
export function TrendChart({
  marks,
  kind,
  title,
  format,
  height = 132,
}: {
  marks: Mark[];
  kind: "columns" | "line";
  title: string;
  format: (n: number) => string;
  height?: number;
}) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const known = marks.flatMap((m) => (m.value === null ? [] : [m.value]));

  const left = 44;
  const top = 8;
  const bottom = 20;
  const plotW = Math.max(width - left - 8, 0);
  const plotH = height - top - bottom;
  const lo = kind === "line" ? Math.min(...known) : Math.min(0, ...known);
  const hi = kind === "line" ? Math.max(...known) : Math.max(0, ...known);
  const axis = known.length ? ticks(lo, hi) : [0, 1];
  const y = (v: number) => top + plotH - ((v - axis[0]) / (axis[axis.length - 1] - axis[0])) * plotH;
  const band = plotW / marks.length;
  const x = (i: number) => left + band * (i + 0.5);
  const barW = Math.min(24, Math.max(band - 2, 1));

  // A break in the data breaks the line.
  let path = "";
  marks.forEach((m, i) => {
    if (m.value === null) return;
    path += `${i > 0 && marks[i - 1].value !== null ? "L" : "M"}${x(i)},${y(m.value)}`;
  });

  const column = (i: number, v: number) => {
    const y0 = y(0);
    const y1 = y(v);
    const h = Math.abs(y1 - y0);
    const r = Math.min(4, h, barW / 2);
    const s = v >= 0 ? 1 : -1;
    const a = x(i) - barW / 2;
    const b = a + barW;
    return `M${a},${y0}V${y1 + s * r}Q${a},${y1} ${a + r},${y1}H${b - r}Q${b},${y1} ${b},${y1 + s * r}V${y0}Z`;
  };

  const move = (clientX: number, el: Element) => {
    const i = Math.floor((clientX - el.getBoundingClientRect().left - left) / band);
    setAt(Math.min(Math.max(i, 0), marks.length - 1));
  };
  const labelAt = [0, Math.floor((marks.length - 1) / 2), marks.length - 1];
  const on = at === null ? null : marks[at];

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && known.length > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          tabIndex={0}
          aria-label={`${title}. ${marks.length} periods, ${marks[0].label} to ${marks[marks.length - 1].label}. Use the arrow keys to read each one.`}
          className="block touch-pan-y rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onPointerMove={(e) => move(e.clientX, e.currentTarget)}
          onPointerDown={(e) => move(e.clientX, e.currentTarget)}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            setAt((p) => Math.min(Math.max((p ?? marks.length) + step, 0), marks.length - 1));
          }}
        >
          {axis.map((t) => (
            <g key={t}>
              <line
                x1={left} x2={width - 8} y1={y(t)} y2={y(t)}
                className="stroke-foreground"
                strokeOpacity={t === 0 && kind === "columns" ? 0.35 : 0.1}
              />
              <text x={left - 6} y={y(t) + 3.5} textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">
                {t < 0 ? "−" : ""}{compact(Math.abs(t))}
              </text>
            </g>
          ))}
          {on && <line x1={x(at!)} x2={x(at!)} y1={top} y2={top + plotH} className="stroke-foreground" strokeOpacity={0.3} />}
          {kind === "columns"
            ? marks.map((m, i) =>
                m.value ? (
                  <path key={m.label} d={column(i, m.value)} fill={m.value < 0 ? DOWN : UP} opacity={at === null || at === i ? 1 : 0.55} />
                ) : null,
              )
            : <path d={path} fill="none" stroke={UP} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {kind === "line" && on && on.value !== null && (
            <circle cx={x(at!)} cy={y(on.value)} r={5} fill={UP} strokeWidth={2} className="stroke-card" />
          )}
          {labelAt.map((i, n) => (
            <text
              key={i} x={n === 0 ? left : n === 2 ? width - 8 : x(i)} y={height - 5}
              textAnchor={n === 0 ? "start" : n === 2 ? "end" : "middle"}
              className="fill-muted-foreground text-[10px]"
            >
              {marks[i].label.split(" to ")[0]}
            </text>
          ))}
        </svg>
      )}
      {width > 0 && known.length === 0 && (
        <p className="flex h-full items-center justify-center text-xs text-muted-foreground">No data for this period</p>
      )}
      {on && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs shadow-md"
          style={x(at!) > width / 2 ? { right: width - x(at!) + 8 } : { left: x(at!) + 8 }}
        >
          <span className="font-semibold text-foreground">{on.value === null ? "No data" : format(on.value)}</span>
          <span className="ml-1.5 text-muted-foreground">{on.label}</span>
        </div>
      )}
    </div>
  );
}
