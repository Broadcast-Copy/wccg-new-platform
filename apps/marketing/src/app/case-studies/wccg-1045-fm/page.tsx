import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { Shot } from "@/components/shot";
import { CtaBand } from "@/components/ui";
import { CASE_STUDY } from "@/content-site";
import { STATS, STATS_AS_OF_LABEL } from "@/content";
import { FLAGSHIP_URL, SITE_URL } from "@/lib/site";

const title = "WCCG 104.5 FM, Fayetteville, NC — Broadcast Copy case study";
const description =
  "How WCCG 104.5 FM runs on Broadcast Copy: playout through AirSuite On-Air, tomorrow's log built and gated every evening, and a website on its own domain.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/case-studies/wccg-1045-fm/` },
  openGraph: { title, description, type: "article", url: `${SITE_URL}/case-studies/wccg-1045-fm/` },
};

export default function Page() {
  return (
    <PageShell
      wide
      eyebrow="Case study"
      title="WCCG 104.5 FM runs on it."
      lede="Broadcast Copy was built at WCCG 104.5 FM in Fayetteville, NC, and the station runs on it today. This is what that means, and what it does not yet. One station, so far."
    >
      <section aria-label="WCCG by the numbers" className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label}>
              <dt className="sr-only">{s.label}</dt>
              <dd>
                <span className="block text-3xl font-semibold tracking-tight">{s.value}</span>
                <span className="mt-1 block text-sm text-dim">{s.label}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-xs text-dim">
          Counted {STATS_AS_OF_LABEL} from the station&rsquo;s own database. These are the numbers as of that date, not live.
        </p>
      </section>

      <section className="mt-14">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight">What runs there</h2>
          <ul className="mt-5 space-y-3 text-base leading-relaxed text-dim">
            {CASE_STUDY.runs.map((r) => (
              <li key={r} className="border-l-2 border-signal pl-4">
                {r}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-dim">
            The public site is{" "}
            <a href={FLAGSHIP_URL} className="font-semibold text-signal-ink underline underline-offset-2">
              wccg1045fm.com
            </a>
            .
          </p>
        </div>
        <div className="mt-10">
          <Shot id="log-validation-gate" phoneCover />
        </div>
      </section>

      <section className="mt-16">
        <h2 className="text-2xl font-semibold tracking-tight">What running a real station taught it</h2>
        <div className="mt-6 grid gap-8 md:grid-cols-3">
          {CASE_STUDY.learned.map((l) => (
            <div key={l.h} className="border-t border-line pt-4">
              <h3 className="font-semibold">{l.h}</h3>
              <p className="mt-2 text-sm leading-relaxed text-dim">{l.b}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="mt-12 max-w-2xl text-sm leading-relaxed text-dim">
        There are no customer quotes on this page, because we have not asked for any. The station is also the
        company&rsquo;s own, so treat this as how the software runs where it is made, not as an independent review.
      </p>
      <CtaBand />
    </PageShell>
  );
}
