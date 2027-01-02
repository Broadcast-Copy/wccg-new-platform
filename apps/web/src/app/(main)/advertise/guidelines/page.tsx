import type { ReactNode } from "react";
import Link from "next/link";
import { display } from "@/components/advertise/display-font";
import { FactTable } from "@/components/advertise/fact-table";

export const metadata = {
  title: "Ad Specs and Deadlines | WCCG 104.5 FM",
  description: "File formats, sizes, rules and deadlines for advertising on WCCG 104.5 FM.",
};

const audioSpecs = [
  { label: "Format", value: "MP3 or WAV" },
  { label: "Sample Rate", value: "44.1 kHz" },
  { label: "Bit Rate", value: "128 kbps minimum (320 kbps preferred)" },
  { label: "Channels", value: "Stereo" },
  { label: "Spot Lengths", value: ":15, :30, or :60 seconds" },
  { label: "Max File Size", value: "10 MB" },
];

const digitalSpecs = [
  { label: "Banner Ad (Leaderboard)", value: "728 x 90 px" },
  { label: "Banner Ad (Mobile)", value: "320 x 50 px" },
  { label: "Medium Rectangle", value: "300 x 250 px" },
  { label: "Half Page", value: "300 x 600 px" },
  { label: "Formats", value: "JPG, PNG, GIF, HTML5" },
  { label: "Max File Size", value: "150 KB (static), 200 KB (animated)" },
  { label: "Animation Length", value: "15 seconds max, 3 loops" },
];

const deadlines = [
  { label: "Commercials", value: "48 hours before the first airdate" },
  { label: "Host-read scripts", value: "24 hours before airtime" },
  { label: "Website banners", value: "72 hours before launch" },
  { label: "Event sponsorship", value: "2 weeks before the event" },
];

const rules = [
  "All ads must comply with FCC regulations and FTC advertising guidelines",
  "No misleading, deceptive, or false claims",
  "Political advertising must include required disclaimers and sponsorship identification",
  "Ads for alcohol, gambling, or tobacco must comply with applicable state and federal regulations",
  "WCCG reserves the right to reject any ad that conflicts with our community standards",
  "Live reads and DJ endorsements must be clearly identified as sponsored content",
  "All creative must be submitted at least 48 hours before scheduled airdate",
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-16 gap-y-4 lg:grid-cols-[14rem_1fr]">
      <h2 className="text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function AdvertiserGuidelinesPage() {
  return (
    <div className="space-y-14 pb-8 pt-2 lg:space-y-16">
      <header className="space-y-6">
        <h1
          className={`${display.className} text-[clamp(4.5rem,9vw,7.5rem)] leading-[0.82] tracking-[-0.01em]`}
        >
          Ad specs and deadlines
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-foreground/80">
          What to send us, and when, so your ad starts on time.
        </p>
      </header>

      <Section title="Deadlines">
        <FactTable rows={deadlines} />
      </Section>
      <Section title="Commercials">
        <FactTable rows={audioSpecs} />
      </Section>
      <Section title="Website ads">
        <FactTable rows={digitalSpecs} />
      </Section>
      <Section title="Rules">
        <ul className="max-w-3xl list-disc space-y-2 pl-5 leading-relaxed text-foreground/80 marker:text-[#d90416]">
          {rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </Section>

      <p className="max-w-2xl leading-relaxed text-foreground/80">
        Ready to choose your hours?{" "}
        <Link
          href="/advertise"
          className="font-semibold underline decoration-foreground/40 underline-offset-4 hover:decoration-foreground"
        >
          See prices and build a plan
        </Link>
        .
      </p>
    </div>
  );
}
