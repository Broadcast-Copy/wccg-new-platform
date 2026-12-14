import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { PrimaryLink, TextLink } from "@/components/ui";
import { WAITLIST_HREF } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

const title = "Contact — Broadcast Copy";
const description =
  "How to reach Broadcast Copy: the waitlist form for stations, and the support page for customers.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/contact/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/contact/` },
};

export default function Page() {
  return (
    <PageShell
      eyebrow="Contact"
      title="Start with the waitlist form."
      lede="It is the one way in for stations, and a person reads every submission."
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <section className="rounded-2xl border border-line bg-elevated p-6">
          <h2 className="text-lg font-semibold">Evaluating Broadcast Copy</h2>
          <p className="mt-2 text-sm leading-relaxed text-dim">
            Tell us about your station: format, plant, and what you run today. Questions about pricing,
            security or how moving over would work go on the same form.
          </p>
          <div className="mt-5">
            <PrimaryLink href={WAITLIST_HREF}>Join the waitlist</PrimaryLink>
          </div>
        </section>
        <section className="rounded-2xl border border-line bg-elevated p-6">
          <h2 className="text-lg font-semibold">Already a customer</h2>
          <p className="mt-2 text-sm leading-relaxed text-dim">
            Support routes are on the support page. The full documentation opens after you sign in.
          </p>
          <div className="mt-5">
            <TextLink href="/support/">Support</TextLink>
          </div>
        </section>
      </div>
      <p className="mt-10 text-sm text-dim">
        Prefer to read first? <Link href="/documentation/" className="font-semibold text-signal-ink underline underline-offset-2">Documentation</Link> and{" "}
        <Link href="/pricing/" className="font-semibold text-signal-ink underline underline-offset-2">pricing</Link> are open.
      </p>
    </PageShell>
  );
}
