"use client";

import { useState, type CSSProperties } from "react";
import { Minus, Plus } from "lucide-react";
import type { DayCategory } from "@/data/rate-card";
import { display } from "./display-font";
import {
  ANY_TIME,
  DAYS,
  TOP_RATE,
  dollars,
  hour,
  hours,
  planLines,
  planTotal,
  slotsFor,
  type AdPlan,
  type AdSlot,
} from "./ad-plan";

const FIRST_ADD = 5;
const MAX_COUNT = 100;
const MAX_WEEKS = 52;
const ANY_TIME_PACKS = [10, 25, 50];

const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

function Stepper({
  value,
  min,
  max,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (value: number) => void;
}) {
  const button = `grid size-10 place-items-center rounded-md border border-foreground/25 hover:bg-foreground/5 disabled:opacity-40 ${focus}`;
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button
        type="button"
        className={button}
        aria-label="One fewer"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus className="size-4" />
      </button>
      <span className="w-10 text-center font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={button}
        aria-label="One more"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** One block of the day: as long as its hours, as tall (on phones, as wide) as its price. */
function DayBlock({ slot, chosen, onToggle }: { slot: AdSlot; chosen: boolean; onToggle: () => void }) {
  const scale = {
    "--rate": `${(slot.rate / TOP_RATE) * 100}%`,
    "--hours": slot.endHour - slot.startHour,
  } as CSSProperties;
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onToggle}
      style={scale}
      className={`group flex w-full flex-col gap-1.5 text-left lg:w-auto lg:flex-[var(--hours)_1_0%] lg:gap-2 ${focus}`}
    >
      <span className="flex items-baseline justify-between gap-3 lg:hidden">
        <span className="shrink-0 text-sm font-semibold">{hours(slot)}</span>
        <span className="truncate text-sm text-foreground/70">{slot.onAir}</span>
      </span>
      <span className="flex w-full lg:h-72 lg:items-end">
        <span
          className={`${display.className} flex h-14 w-[max(var(--rate),7.5rem)] items-center justify-between rounded-sm px-3 text-4xl leading-none text-white motion-safe:transition-[height,width,background-color] motion-safe:duration-300 lg:h-[max(var(--rate),4rem)] lg:w-full lg:items-start lg:pt-3 lg:text-6xl ${
            chosen
              ? "bg-[#1a1a2e] dark:bg-white dark:text-[#1a1a2e]"
              : "bg-[#d90416] group-hover:bg-[#b00312]"
          }`}
        >
          {dollars(slot.rate)}
          <span className="font-sans text-sm font-semibold not-italic lg:pt-1">
            {chosen ? "Added" : "Add"}
          </span>
        </span>
      </span>
      <span className="hidden flex-col gap-0.5 pr-3 lg:flex">
        <span className="text-sm font-semibold">{hour(slot.startHour)}</span>
        <span className="text-sm leading-snug text-foreground/70">{slot.onAir}</span>
      </span>
    </button>
  );
}

export function PlanBuilder({
  plan,
  weeks,
  onPlan,
  onWeeks,
}: {
  plan: AdPlan;
  weeks: number;
  onPlan: (plan: AdPlan) => void;
  onWeeks: (weeks: number) => void;
}) {
  const [day, setDay] = useState<DayCategory>("weekday");
  const lines = planLines(plan);
  const total = planTotal(plan, weeks);

  const setCount = (id: string, count: number) => {
    const next = { ...plan };
    if (count > 0) next[id] = count;
    else delete next[id];
    onPlan(next);
  };

  return (
    <section aria-labelledby="plan-heading" className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="max-w-xl space-y-1">
          <h2 id="plan-heading" className="text-2xl font-bold">
            Pick your hours
          </h2>
          <p className="text-foreground/75">
            Each price is for one commercial. The bigger the block, the more those hours cost.
          </p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Day of the week">
          {DAYS.map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={day === d.id}
              onClick={() => setDay(d.id)}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${focus} ${
                day === d.id
                  ? "bg-foreground text-background"
                  : "text-foreground/75 hover:bg-foreground/5"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 lg:space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:gap-1">
          {slotsFor(day).map((slot, i) => (
            <DayBlock
              key={i}
              slot={slot}
              chosen={Boolean(plan[slot.id])}
              onToggle={() => setCount(slot.id, plan[slot.id] ? 0 : FIRST_ADD)}
            />
          ))}
        </div>

        {/* Runs under the hours it covers, 6 AM to midnight. */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-sm border-2 border-[#d90416] px-3 py-3 lg:ml-[25%]">
          <p className="flex items-center gap-3">
            <span className={`${display.className} text-4xl leading-none`}>{dollars(ANY_TIME.rate)}</span>
            <span className="text-sm leading-snug">
              <span className="font-semibold">Any time from 6 AM to midnight</span>
              <br />
              <span className="text-foreground/70">We choose the hours, any day of the week</span>
            </span>
          </p>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Any-time commercials a week">
            {ANY_TIME_PACKS.map((count) => {
              const chosen = plan[ANY_TIME.id] === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => setCount(ANY_TIME.id, chosen ? 0 : count)}
                  className={`rounded-md px-3 py-2 text-sm font-semibold ${focus} ${
                    chosen ? "bg-foreground text-background" : "bg-foreground/5 hover:bg-foreground/10"
                  }`}
                >
                  {count} for {dollars(count * ANY_TIME.rate)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid gap-x-12 gap-y-6 border-t border-foreground/15 pt-6 lg:grid-cols-[1fr_auto]">
        {lines.length === 0 ? (
          <p className="max-w-md text-foreground/75">
            Your plan is empty. Add a block of hours above, or start with a set of any-time commercials.
          </p>
        ) : (
          <ul className="max-w-2xl divide-y divide-foreground/10">
            {lines.map(({ slot, count, cost }) => (
              <li
                key={slot.id}
                className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-3 first:pt-0 sm:grid-cols-[1fr_auto_6rem]"
              >
                <span className="leading-snug">
                  <span className="font-semibold">{slot.name}</span>
                  <br />
                  <span className="text-sm text-foreground/70">
                    {hours(slot)}, {dollars(slot.rate)} each
                  </span>
                </span>
                <Stepper
                  value={count}
                  min={0}
                  max={MAX_COUNT}
                  label={`${slot.name}, commercials a week`}
                  onChange={(n) => setCount(slot.id, n)}
                />
                <span className="text-sm tabular-nums sm:text-right">{dollars(cost)} a week</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4 lg:flex-col lg:items-end">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold">Weeks</span>
            <Stepper value={weeks} min={1} max={MAX_WEEKS} label="Weeks on the air" onChange={onWeeks} />
          </div>
          <p className="lg:text-right" aria-live="polite">
            <span className={`${display.className} block text-7xl leading-[0.85] tabular-nums`}>
              {dollars(total)}
            </span>
            <span className="text-sm text-foreground/70">
              total for {weeks} {weeks === 1 ? "week" : "weeks"}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
