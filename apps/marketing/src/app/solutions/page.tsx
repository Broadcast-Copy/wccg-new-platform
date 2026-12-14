import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { CtaBand, TextLink } from "@/components/ui";
import { ROLES } from "@/content-site";
import { SITE_URL } from "@/lib/site";

const title = "Solutions by role — Broadcast Copy";
const description =
  "Broadcast Copy for program directors, traffic managers, engineers, and owners and GMs: what each one gets and where to read more.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/solutions/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/solutions/` },
};

export default function Page() {
  return (
    <PageShell
      wide
      eyebrow="Solutions"
      title="Start from the job you do."
      lede="The same suite looks different from each chair. Find yours."
    >
      <nav aria-label="Roles" className="flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <a
            key={r.id}
            href={`#${r.id}`}
            className="inline-flex min-h-11 items-center rounded-full border border-line bg-elevated px-4 text-sm font-medium hover:border-dim/40"
          >
            {r.name.replace("For ", "")}
          </a>
        ))}
      </nav>

      <div className="mt-12 space-y-4">
        {ROLES.map((r) => (
          <section key={r.id} id={r.id} className="grid gap-6 border-t border-line pt-10 lg:grid-cols-[1fr_1.2fr] lg:gap-14">
            <div>
              <h2 className="text-sm font-semibold tracking-[0.14em] uppercase">{r.name}</h2>
              <p className="mt-4 text-2xl leading-snug font-semibold tracking-tight text-balance">{r.headline}</p>
              <p className="mt-4 text-base leading-relaxed text-dim">{r.body}</p>
            </div>
            <div>
              <ul className="space-y-3 text-sm leading-relaxed text-dim">
                {r.points.map((p) => (
                  <li key={p} className="border-l-2 border-signal pl-4">
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap gap-x-6">
                {r.links.map((l) => (
                  <TextLink key={l.href} href={l.href}>
                    {l.label}
                  </TextLink>
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>
      <p className="mt-10 text-sm text-dim">
        Not sure where you fit? <Link href="/contact/" className="font-semibold text-signal-ink underline underline-offset-2">Tell us about the station</Link>.
      </p>
      <CtaBand />
    </PageShell>
  );
}
