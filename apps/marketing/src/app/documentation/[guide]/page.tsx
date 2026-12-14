import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Shot } from "@/components/shot";
import { DOC_GUIDES, guideBySlug } from "@/content-docs";
import { MEMBER_DOCS_URL, PUBLIC_DOCS_ENABLED } from "@/content";
import { SITE_URL } from "@/lib/site";

export const dynamicParams = false;

/**
 * With PUBLIC_DOCS_ENABLED false the list is empty and Next would reject an
 * empty static param set for an exported dynamic route, so one placeholder is
 * returned; the page then 404s for it (see below) and is excluded from the
 * sitemap.
 */
export function generateStaticParams() {
  return PUBLIC_DOCS_ENABLED ? DOC_GUIDES.map((g) => ({ guide: g.slug })) : [{ guide: "_off" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ guide: string }>;
}): Promise<Metadata> {
  const g = PUBLIC_DOCS_ENABLED ? guideBySlug((await params).guide) : undefined;
  if (!g) return {};
  const title = `${g.title} — Broadcast Copy documentation`;
  const url = `${SITE_URL}/documentation/${g.slug}/`;
  return {
    title,
    description: g.summary,
    alternates: { canonical: url },
    openGraph: { title, description: g.summary, type: "article", url },
  };
}

export default async function GuidePage({ params }: { params: Promise<{ guide: string }> }) {
  const g = PUBLIC_DOCS_ENABLED ? guideBySlug((await params).guide) : undefined;
  if (!g) notFound();
  const idx = DOC_GUIDES.findIndex((x) => x.slug === g.slug);
  const next = DOC_GUIDES[idx + 1];

  return (
    <PageShell
      eyebrow={
        <>
          <Link href="/documentation/" className="underline-offset-2 hover:underline">
            Documentation
          </Link>{" "}
          / {g.title}
        </>
      }
      title={g.title}
      lede={g.summary}
    >
      <p className="-mt-4 mb-10 text-sm text-dim">For: {g.audience}</p>

      <div className="space-y-12">
        {g.sections.map((s, i) => (
          <section key={s.h}>
            <h2 className="text-xl font-semibold tracking-tight">{s.h}</h2>
            {s.p?.map((t) => (
              <p key={t.slice(0, 40)} className="mt-3 max-w-2xl text-sm leading-relaxed text-dim sm:text-base">
                {t}
              </p>
            ))}
            {s.list ? (
              <ul className="mt-3 max-w-2xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-dim sm:text-base">
                {s.list.map((t) => (
                  <li key={t.slice(0, 40)}>{t}</li>
                ))}
              </ul>
            ) : null}
            {s.steps ? (
              <ol className="mt-3 max-w-2xl list-decimal space-y-2 pl-5 text-sm leading-relaxed text-dim sm:text-base">
                {s.steps.map((t) => (
                  <li key={t.slice(0, 40)}>{t}</li>
                ))}
              </ol>
            ) : null}
            {s.code ? (
              <pre className="mt-4 max-w-2xl overflow-x-auto rounded-lg border border-line bg-inset p-4 font-mono text-xs text-fg">
                {s.code}
              </pre>
            ) : null}
            {i === 0 && g.shots[0] ? (
              <div className="mt-6 max-w-2xl">
                <Shot id={g.shots[0]} />
              </div>
            ) : null}
          </section>
        ))}
      </div>

      {g.shots.length > 1 ? (
        <section className="mt-14">
          <h2 className="text-xl font-semibold tracking-tight">On the screen</h2>
          <div className="mt-6 grid gap-x-8 gap-y-10 md:grid-cols-2">
            {g.shots.slice(1).map((id) => (
              <Shot key={id} id={id} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-16 rounded-2xl border border-line bg-surface p-5 sm:p-8">
        <h2 className="text-lg font-semibold tracking-tight">Full step-by-step guide: sign in</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dim">
          This page is an overview. The step-by-step guides are in the customer documentation:
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-dim">
          {g.full.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <a
          href={MEMBER_DOCS_URL}
          className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-signal px-6 text-sm font-semibold text-fg transition hover:bg-signal-soft"
        >
          Sign in to read it <ArrowRight className="h-4 w-4" aria-hidden />
        </a>
      </section>

      {next ? (
        <p className="mt-10 text-sm">
          Next:{" "}
          <Link
            href={`/documentation/${next.slug}/`}
            className="inline-flex min-h-11 items-center font-semibold text-signal-ink underline-offset-2 hover:underline"
          >
            {next.title}
          </Link>
        </p>
      ) : null}
    </PageShell>
  );
}
