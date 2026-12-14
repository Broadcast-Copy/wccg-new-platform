import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { CtaBand } from "@/components/ui";
import { SITE_URL } from "@/lib/site";

const title = "Pricing — Broadcast Copy";
const description =
  "Broadcast Copy pricing is on request. What a station gets, how white-glove onboarding works, and how to start the conversation.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/pricing/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/pricing/` },
};

const INCLUDED = [
  ["The suite", "AirSuite On-Air, the Production app, the traffic desk, Studio Control and the Broadcast Copy Manager."],
  ["Your station's website", "Your own domain and theme, with the player, programming grid and on-demand library."],
  ["Your streams, untouched", "Point us at your existing Icecast, Shoutcast or Centova mounts. You do not have to move your host."],
  ["White-glove onboarding", "We provision your station, import your programming and hosts, and wire your streams with you."],
  ["Documentation", "Overview guides here, and the full step-by-step guides for customers after sign-in."],
] as const;

export default function Page() {
  return (
    <PageShell
      eyebrow="Pricing"
      title="Pricing on request."
      lede="We are onboarding a small group of licensed stations personally, so we quote after we have talked. There is no price list to publish yet, and we would rather say so than invent one."
    >
      <section>
        <h2 className="text-sm font-semibold tracking-[0.14em] uppercase">What a station gets</h2>
        <dl className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {INCLUDED.map(([h, b]) => (
            <div key={h} className="border-t border-line pt-4">
              <dt className="font-semibold">{h}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-dim">{b}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-14 max-w-2xl">
        <h2 className="text-sm font-semibold tracking-[0.14em] uppercase">How it starts</h2>
        <ol className="mt-5 list-decimal space-y-3 pl-5 text-base leading-relaxed text-dim">
          <li>Join the waitlist and tell us about the station: format, plant, and what you run today.</li>
          <li>We talk, and we say plainly whether Broadcast Copy fits yet. We are starting with licensed FCC stations; online-only stations can join the waitlist and we will reach out as we open up.</li>
          <li>If it fits, we quote, then provision and onboard you with you in the room.</li>
        </ol>
        <p className="mt-6 text-sm leading-relaxed text-dim">
          Nothing has to be switched off to begin. AirSuite On-Air runs beside your current automation in a muted
          shadow mode, and the traffic desk runs beside your current traffic system, until you decide.
        </p>
      </section>

      <CtaBand title="Ask for a quote." body="The waitlist form is the one way in. There is no sales call to book first." />
    </PageShell>
  );
}
