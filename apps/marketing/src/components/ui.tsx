import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { WAITLIST_HREF } from "@/lib/nav";

/** Small ink-safe label over a heading. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold tracking-[0.2em] text-signal-ink uppercase">{children}</p>
  );
}

/** A full-width band with a heading, used for every home / hub section. */
export function Band({
  id,
  eyebrow,
  title,
  lede,
  tone = "ground",
  children,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  lede?: ReactNode;
  tone?: "ground" | "card";
  children?: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`scroll-mt-20 ${tone === "card" ? "border-y border-line bg-surface" : ""}`}
    >
      <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
        <div className="max-w-2xl">
          {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
          <h2 className="mt-3 text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {title}
          </h2>
          {lede ? (
            <p className="mt-4 text-base leading-relaxed text-dim text-pretty sm:text-lg">{lede}</p>
          ) : null}
        </div>
        {children ? <div className="mt-8 sm:mt-10">{children}</div> : null}
      </div>
    </section>
  );
}

const BTN =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-6 text-sm font-semibold transition bc-press bc-arrow";

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${BTN} bg-signal text-fg hover:bg-signal-soft`}>
      {children} <ArrowRight className="h-4 w-4" aria-hidden />
    </Link>
  );
}

export function SecondaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${BTN} border border-line bg-elevated hover:border-dim/40`}>
      {children}
    </Link>
  );
}

/** Text link with an arrow, 44 px tall. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="bc-arrow inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-signal-ink underline-offset-2 hover:underline"
    >
      {children} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}

/** The closing call to action every page ends with. */
export function CtaBand({
  title = "Evaluating it for a station?",
  body = "Tell us about your plant and what it has to connect to. Pricing is on request.",
  secondary,
}: {
  title?: string;
  body?: string;
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="mt-16 flex flex-col gap-5 rounded-2xl border border-line bg-elevated p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-dim">{body}</p>
      </div>
      <div className="flex flex-none flex-col gap-3 sm:flex-row">
        {secondary ? <SecondaryLink href={secondary.href}>{secondary.label}</SecondaryLink> : null}
        <PrimaryLink href={WAITLIST_HREF}>Join the waitlist</PrimaryLink>
      </div>
    </section>
  );
}
