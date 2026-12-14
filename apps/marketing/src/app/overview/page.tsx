import type { Metadata } from "next";
import type React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WhatsNew } from "@/components/station-tour";
import { LiveOnAir } from "@/components/live-on-air";
import { TourDialog } from "@/components/tour-dialog";
import { Shot } from "@/components/shot";
import { Band, Eyebrow, PrimaryLink, SecondaryLink, TextLink } from "@/components/ui";
import { DAY_STEPS, PRODUCTS, ROLES } from "@/content-site";
import { DOC_GUIDES } from "@/content-docs";
import { FAQS, PUBLIC_DOCS_ENABLED, STATS, STATS_AS_OF_LABEL } from "@/content";
import { SHOTS, shotSrc } from "@/lib/shots";
import { WAITLIST_HREF } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

const title = "Overview — Broadcast Copy";
const description =
  "Broadcast Copy runs a licensed radio station's day: clocks, tomorrow's log, traffic and playout, with a validation gate between a mistake and your air. Native Windows software, running at WCCG 104.5 FM.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/overview/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/overview/` },
};

export default function Page() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <WhatsNew />

      {/* ------------------------------------------------------- hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-6xl px-5 pt-10 pb-10 sm:pt-14 sm:pb-12">
          <div className="max-w-3xl">
            <div className="bc-rise">
              <Eyebrow>Native software for licensed radio stations</Eyebrow>
            </div>
            <h1 style={{ "--d": 60 } as React.CSSProperties} className="bc-rise mt-4 text-[2.4rem] leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
              A station that builds, checks and airs its own day.
            </h1>
            <p style={{ "--d": 130 } as React.CSSProperties} className="bc-rise mt-6 max-w-2xl text-lg leading-relaxed text-fg2 text-pretty">
              Broadcast Copy is the suite behind the log: clocks, library, traffic and playout in one
              system, with a validation gate between a mistake and your air.
            </p>
            <div style={{ "--d": 190 } as React.CSSProperties} className="bc-rise mt-8 flex flex-col gap-3 sm:flex-row">
              <PrimaryLink href={WAITLIST_HREF}>Join the waitlist</PrimaryLink>
              <SecondaryLink href="/products/">See the products</SecondaryLink>
            </div>
            <p className="mt-5 text-sm text-dim">
              Running in production at{" "}
              <Link
                href="/case-studies/wccg-1045-fm/"
                className="inline-flex min-h-11 items-center font-semibold text-fg underline underline-offset-2"
              >
                WCCG 104.5 FM
              </Link>
              , Fayetteville, NC. Pricing on request.
            </p>
            <LiveOnAir />
          </div>

          {/* the product, above the fold: ONE legible crop (the verdict and the week), a second small crop overlapping it */}
          <div className="mt-10 lg:mt-12">
            <div style={{ "--d": 260 } as React.CSSProperties} className="bc-unveil">
              <Shot id="readiness-ready" caption={false} priority phoneCover />
            </div>
            <div style={{ "--d": 520 } as React.CSSProperties} className="bc-unveil mt-4 lg:relative lg:z-10 lg:-mt-14 lg:ml-auto lg:w-[56%] lg:max-w-[630px]">
              <Shot id="readiness-checked" caption={false} priority className="max-sm:hidden" />
            </div>
            <p className="mt-4 text-xs text-dim">
              Real screens of the Production app (Format Readiness), cropped from the running software. Private details removed.
            </p>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------- proof */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-5 py-8">
          <p className="text-xs tracking-[0.2em] text-dim uppercase">
            On air at WCCG 104.5 FM · Fayetteville, NC
            <span className="tracking-normal normal-case"> — counted {STATS_AS_OF_LABEL}. One station so far.</span>
          </p>
          <dl className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.label}>
                <dt className="sr-only">{stat.label}</dt>
                <dd>
                  <span className="block text-3xl font-semibold tracking-tight sm:text-4xl">{stat.value}</span>
                  <span className="mt-1 block text-sm text-dim">{stat.label}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ----------------------------------------- runs itself timeline */}
      <Band
        id="runs-itself"
        eyebrow="How a day runs itself"
        title="Most days, nobody touches the log."
        lede="Between the evening and the next morning the suite builds the day, checks it, publishes it, hands it to the player, and tells the owner if it could not."
      >
        <ol className="grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {DAY_STEPS.map((s, i) => (
            <li key={s.n} style={{ "--c": i % 3 } as React.CSSProperties} className="bc-step border-t-2 border-fg pt-4">
              <div className="flex items-baseline gap-3">
                <span className="bc-step-n font-mono text-xs text-signal-ink">{s.n}</span>
                <h3 className="font-semibold">{s.h}</h3>
                <span className="text-xs text-dim">{s.when}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-dim">{s.short}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6">
          <TextLink href="/how-a-day-runs-itself/">Read what each step does</TextLink>
        </div>
      </Band>

      {/* ---------------------------------------------------- products */}
      <Band
        id="products"
        tone="card"
        eyebrow="Products"
        title="Four pieces, one system."
        lede="Each runs as a native Windows program, installs from one download, and is a client of services on your own network."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          {PRODUCTS.map((p) => {
            const shot = SHOTS[p.cardShot];
            return (
              <Link
                key={p.slug}
                href={`/products/${p.slug}/`}
                className="bc-card group block flex h-full flex-col rounded-2xl border border-line bg-elevated p-4 transition hover:border-dim/40 sm:p-5"
              >
                <div className="bc-frame aspect-[16/10]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static export */}
                  <img
                    src={shotSrc(shot, true)}
                    width={shot.w}
                    height={shot.h}
                    alt={shot.alt}
                    loading="lazy"
                    decoding="async"
                    className="block h-full w-full object-cover object-left-top"
                  />
                </div>
                <h3 className="mt-4 text-lg font-semibold group-hover:underline">{p.name}</h3>
                <p className="mt-1 text-sm leading-relaxed text-dim">{p.tagline}</p>
                <span className="mt-auto inline-flex min-h-11 items-center gap-1.5 pt-2 text-sm font-semibold text-signal-ink">
                  See the screens <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </Link>
            );
          })}
        </div>
      </Band>

      {/* ------------------------------------------------------- roles */}
      <Band
        id="roles"
        eyebrow="Who it is for"
        title="Built around the four people who answer for the air."
      >
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => (
            <div key={r.id} className="border-t border-line pt-5">
              <h3 className="font-semibold">{r.name}</h3>
              <p className="mt-2 text-sm leading-relaxed text-dim">{r.headline}</p>
              <TextLink href={`/solutions/#${r.id}`}>Read more</TextLink>
            </div>
          ))}
        </div>
      </Band>

      {/* ------------------------------------------------- case study */}
      <Band
        tone="card"
        eyebrow="Proof"
        title="It runs a real station."
        lede="WCCG 104.5 FM in Fayetteville, NC plays out through AirSuite, and its day's log is built and gated by the Production app. One station, so far, and we say so."
      >
        <div className="flex flex-wrap gap-3">
          <PrimaryLink href="/case-studies/wccg-1045-fm/">Read the WCCG case study</PrimaryLink>
          <SecondaryLink href="/security/">How it is kept safe</SecondaryLink>
        </div>
      </Band>

      {/* ------------------------------------------------------- docs */}
      <Band
        id="docs"
        eyebrow="Documentation"
        title={PUBLIC_DOCS_ENABLED ? "Read how it works before you install it." : "Guides for every department."}
        lede={
          PUBLIC_DOCS_ENABLED
            ? "Overview guides for the daily log, traffic, production and music, and a getting-started guide for the first studio PC. The step-by-step guides open after sign-in."
            : "Step-by-step guides for the daily log, traffic, production and installing the suite open after you sign in."
        }
      >
        {PUBLIC_DOCS_ENABLED ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {DOC_GUIDES.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/documentation/${g.slug}/`}
                  className="flex h-full min-h-11 flex-col rounded-xl border border-line bg-elevated p-4 transition hover:border-dim/40"
                >
                  <span className="font-semibold">{g.title}</span>
                  <span className="mt-1 text-xs leading-relaxed text-dim">{g.audience}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <TextLink href="/documentation/">What the guides cover</TextLink>
        )}
      </Band>

      {/* --------------------------------------------------------- tour */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-xl font-semibold tracking-tight">Walk the station, room by room.</h2>
            <p className="mt-2 text-sm leading-relaxed text-dim">
              An interactive 3D model of a full-power station, from the studios to the front office, and a short
              video tour of the software.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <TourDialog />
            <SecondaryLink href="/tour/">Open the 3D tour</SecondaryLink>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- faq */}
      <section id="faq" className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <h2 className="text-[1.75rem] font-semibold tracking-tight sm:text-4xl">Questions we get from GMs.</h2>
        <dl className="mt-8 space-y-6">
          {FAQS.map((faq) => (
            <div key={faq.q} className="border-t border-line pt-5">
              <dt className="font-medium">{faq.q}</dt>
              <dd className="mt-2 text-sm leading-relaxed text-dim">{faq.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ----------------------------------------------------------- cta */}
      <section className="border-t border-line bg-fg text-ink">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              Put your station on Broadcast Copy.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink/80">
              We are onboarding a small group of licensed stations personally. Tell us about yours and we will
              walk you through what moving over looks like.
            </p>
          </div>
          <Link
            href={WAITLIST_HREF}
            className="inline-flex min-h-12 flex-none items-center justify-center gap-2 rounded-lg bg-signal px-6 text-sm font-semibold text-fg transition hover:bg-signal-soft"
          >
            Join the waitlist <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
