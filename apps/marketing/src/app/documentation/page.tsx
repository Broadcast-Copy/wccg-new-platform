import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { PageShell, Panel, Row } from "@/components/page-shell";
import { DOC_TOPICS, MEMBER_DOCS_URL, PUBLIC_DOCS_ENABLED } from "@/content";
import { DOC_GUIDES } from "@/content-docs";
import { Shot } from "@/components/shot";
import { WAITLIST_HREF } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

const title = "Documentation — Broadcast Copy";
const lockedDescription =
  "What Broadcast Copy's customer documentation covers: the daily log, traffic, production and installing the suite. The guides are for customers and open after you sign in.";

const description = PUBLIC_DOCS_ENABLED
  ? "Public documentation for Broadcast Copy: getting started, and an overview guide for the daily log, traffic, production and music. The full step-by-step guides open after sign-in."
  : lockedDescription;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/documentation/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/documentation/` },
};

/**
 * PUBLIC overview only. The guides are members-only (bc_docs, RLS, read at
 * platform.broadcastcopy.ai/docs after sign-in), so this static page says what
 * they cover and where to sign in - never what they say. Owner, 2026-09-27:
 * nothing below "What the guides cover" (the guide teasers and the public
 * references list went; the changelog is in the footer).
 */
export default function DocumentationPage() {
  if (PUBLIC_DOCS_ENABLED) return <PublicHub />;
  return (
    <PageShell
      eyebrow="Documentation"
      title="How the station runs itself."
      lede="Broadcast Copy's customer documentation walks each department through its day in the suite: the daily log, traffic, production and installing the software. The guides are for customers and open after you sign in."
    >
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-8">
        <div className="flex items-center gap-3">
          <LockKeyhole className="h-5 w-5 flex-none text-signal-ink" aria-hidden />
          <h2 className="text-xl font-semibold tracking-tight">Customer documentation</h2>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-dim">
          Step-by-step guides, written against the real screens, live inside the Broadcast Copy
          control plane. Sign in with your account to read them.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <a
            href={MEMBER_DOCS_URL}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-signal px-6 text-sm font-semibold text-fg transition hover:bg-signal-soft"
          >
            Customer documentation — sign in
            <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
          <p className="text-sm text-dim">
            No account yet?{" "}
            <Link
              href={WAITLIST_HREF}
              className="inline-flex min-h-11 items-center font-semibold text-signal-ink underline-offset-2 hover:underline"
            >
              Join the waitlist
            </Link>
          </p>
        </div>
      </section>

      <Panel title="What the guides cover">
        {DOC_TOPICS.map((t) => (
          <Row key={t.title} title={t.title} body={t.body} />
        ))}
      </Panel>
    </PageShell>
  );
}

/** The hub while PUBLIC_DOCS_ENABLED is true (content.ts). */
function PublicHub() {
  return (
    <PageShell
      wide
      eyebrow="Documentation"
      title="How the station runs itself, written down."
      lede="Start with getting started if you are installing. Each guide below is an overview of one department's day in the suite. The step-by-step versions, written against every screen, open after you sign in."
    >
      <div className="grid gap-5 sm:grid-cols-2">
        {DOC_GUIDES.map((g, i) => (
          <Link
            key={g.slug}
            href={`/documentation/${g.slug}/`}
            className={`group flex flex-col rounded-2xl border border-line bg-elevated p-5 transition hover:border-dim/40 ${i === 0 ? "sm:col-span-2" : ""}`}
          >
            <span className="text-xs tracking-[0.16em] text-dim uppercase">
              {i === 0 ? "Start here" : "Overview guide"}
            </span>
            <span className="mt-2 text-xl font-semibold tracking-tight group-hover:underline">{g.title}</span>
            <span className="mt-2 text-sm leading-relaxed text-dim">{g.summary}</span>
            <span className="mt-3 text-xs text-dim">For: {g.audience}</span>
          </Link>
        ))}
      </div>

      <section className="mt-14 grid items-center gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">A guide on every page of the app.</h2>
          <p className="mt-3 text-sm leading-relaxed text-dim">
            Press Guide or F1 in the Production app and the page&rsquo;s own walkthrough opens beside it: first whether
            the page can reach air, then the steps in order, each with a Show me link. This is the same text the
            member documentation expands on.
          </p>
        </div>
        <Shot id="guide-panel" caption="short" />
      </section>

      <section className="mt-14 rounded-2xl border border-line bg-surface p-5 sm:p-8">
        <div className="flex items-center gap-3">
          <LockKeyhole className="h-5 w-5 flex-none text-signal-ink" aria-hidden />
          <h2 className="text-xl font-semibold tracking-tight">Full step-by-step guides: sign in</h2>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-dim">
          Customers read the full guides, written against the real screens, in the Broadcast Copy control plane.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <a
            href={MEMBER_DOCS_URL}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-signal px-6 text-sm font-semibold text-fg transition hover:bg-signal-soft"
          >
            Customer documentation: sign in <ArrowRight className="h-4 w-4" aria-hidden />
          </a>
          <p className="text-sm text-dim">
            No account yet?{" "}
            <Link
              href={WAITLIST_HREF}
              className="inline-flex min-h-11 items-center font-semibold text-signal-ink underline-offset-2 hover:underline"
            >
              Join the waitlist
            </Link>
          </p>
        </div>
      </section>
    </PageShell>
  );
}
