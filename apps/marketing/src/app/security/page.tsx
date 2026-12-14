import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { CtaBand, TextLink } from "@/components/ui";
import { SITE_URL } from "@/lib/site";

const title = "Security — Broadcast Copy";
const description =
  "How Broadcast Copy keeps a station's data separate, verifies what it installs, and records every change to the log.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/security/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/security/` },
};

const ITEMS = [
  {
    h: "Your station's data stays yours",
    b: "Every station-scoped table carries a station ID, and row-level security in the database filters on it, not only the app. Before a second station goes live, the tables that hold private data move to strict per-station reads. The planned architecture goes further: each station gets its own database, and only shared records such as accounts and licences live in a common control plane.",
  },
  {
    h: "What you install is checked",
    b: "The Broadcast Copy Manager verifies every artifact against its published SHA-256 before a single file is installed. A missing or different checksum is a refusal, and a download that does not match is discarded. The Manager's own checksum is printed on the Download page.",
  },
  {
    h: "Installs stay small",
    b: "The Manager installs for the current user without administrator rights, and adds no services, scheduled tasks or firewall rules. A module's installer prints what it touches and ships an uninstaller that reverses it.",
  },
  {
    h: "Every log change is on the record",
    b: "A change to the log is recorded against the signed-in profile with its reason, in an append-only record the database itself refuses to update or delete. Rows are never renumbered, and played rows cannot be moved or removed.",
  },
  {
    h: "A person decides what airs",
    b: "The suite's AI is advisory. A drafted script only fills a box and nothing is saved until a person does it. A song held from air stays held until a person releases it, with a written reason.",
  },
  {
    h: "Console outputs ship switched off",
    b: "The audition bus cannot reach the transmitter, and the console never changes Dante routing itself.",
  },
] as const;

export default function Page() {
  return (
    <PageShell
      eyebrow="Security"
      title="What it protects, and how you can check."
      lede="This page says only what the software does today. It is not a certification claim, and we have none to show."
    >
      <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
        {ITEMS.map((i) => (
          <div key={i.h} className="border-t border-line pt-4">
            <dt className="font-semibold">{i.h}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-dim">{i.b}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 flex flex-wrap gap-x-6">
        <TextLink href="/download/">Checksums on the Download page</TextLink>
        <TextLink href="/developers/">The Developers page</TextLink>
      </div>
      <CtaBand title="A security question for your station?" body="Ask it on the waitlist form and we will answer it before you decide anything." />
    </PageShell>
  );
}
