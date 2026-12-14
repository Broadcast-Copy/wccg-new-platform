import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { CtaBand, TextLink } from "@/components/ui";
import { SITE_URL } from "@/lib/site";

const title = "About — Broadcast Copy";
const description =
  "Broadcast Copy is software for licensed radio stations, built at and for WCCG 104.5 FM in Fayetteville, NC.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/about/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/about/` },
};

export default function Page() {
  return (
    <PageShell
      eyebrow="About"
      title="Software for the people who answer for the air."
      lede="Broadcast Copy is a suite for licensed radio stations: the log, the library, traffic, playout and the website, in one system, as native Windows programs."
    >
      <div className="max-w-2xl space-y-6 text-base leading-relaxed text-dim">
        <p>
          It was built at WCCG 104.5 FM in Fayetteville, NC, a working station, and the station runs on it. That
          is where its priorities come from: a log that cannot silently fail, edits that are recorded, changes
          that go in a step at a time, and software that tells you when it could not do the job.
        </p>
        <p>
          The studio programs are native Windows software on purpose, not a web page in a window. Services run
          on your own network, and your station&rsquo;s data is scoped to your station.
        </p>
        <p>
          We are onboarding a small group of licensed stations personally. There is no team page, customer logo
          wall or press section yet, because there is not enough to put on them, and we would rather leave the
          space empty than fill it with filler.
        </p>
      </div>
      <div className="mt-8 flex flex-wrap gap-x-6">
        <TextLink href="/case-studies/wccg-1045-fm/">The WCCG case study</TextLink>
        <TextLink href="/security/">How it is kept safe</TextLink>
        <TextLink href="/contact/">Contact</TextLink>
      </div>
      <CtaBand />
    </PageShell>
  );
}
