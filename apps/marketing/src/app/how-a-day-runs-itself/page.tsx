import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { Shot } from "@/components/shot";
import { CtaBand, TextLink } from "@/components/ui";
import { DAY_CAVEATS, DAY_STEPS } from "@/content-site";
import { SITE_URL } from "@/lib/site";

const title = "How a day runs itself — Broadcast Copy";
const description =
  "From the evening build to the 06:00 recheck: how Broadcast Copy builds tomorrow's log, validates it, publishes it, hands it to the player, and tells the owner when it cannot.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/how-a-day-runs-itself/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/how-a-day-runs-itself/` },
};

export default function Page() {
  return (
    <PageShell
      wide
      eyebrow="How it works"
      title="How a day runs itself."
      lede="Six steps between the evening and the next morning. Most days nobody touches them. On the days something goes wrong, the software says which step, and why."
    >
      <ol className="space-y-0">
        {DAY_STEPS.map((s) => (
          <li key={s.n} className="bc-step grid gap-2 border-t border-line py-7 sm:grid-cols-[6rem_1fr] sm:gap-8">
            <span className="bc-step-n font-mono text-sm text-signal-ink">{s.n}</span>
            <div className="max-w-2xl">
              <h2 className="text-xl font-semibold tracking-tight">{s.h}</h2>
              <p className="mt-1 text-xs tracking-wide text-dim uppercase">{s.when}</p>
              <p className="mt-3 text-base leading-relaxed text-dim">{s.b}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="mt-12 space-y-10">
        <Shot id="log-validation-gate" phoneCover />
        <div className="flex flex-wrap items-start gap-x-8 gap-y-8">
          <Shot id="readiness-ready" grow />
          <Shot id="readiness-checked" grow />
        </div>
      </section>

      <section className="mt-16 max-w-2xl">
        <h2 className="text-xl font-semibold tracking-tight">What to know before you rely on it</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-dim">
          {DAY_CAVEATS.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-x-6">
          <TextLink href="/documentation/daily-log/">Read the daily log guide</TextLink>
          <TextLink href="/products/production/">The Production app</TextLink>
        </div>
      </section>

      <CtaBand />
    </PageShell>
  );
}
