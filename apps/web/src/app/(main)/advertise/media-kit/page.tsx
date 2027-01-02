import type { ReactNode } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { display } from "@/components/advertise/display-font";
import { FactTable } from "@/components/advertise/fact-table";

export const metadata = {
  title: "Media Kit | WCCG 104.5 FM",
  description:
    "The WCCG 104.5 FM 2027 media kit: who we program for, where the station is heard, what is on and how to advertise.",
};

const MEDIA_KIT_PDF = "/downloads/WCCG_1045_FM_Media_Kit_2027.pdf";

const station = [
  { label: "Target age", value: "Adults 18 to 34" },
  { label: "Format", value: "Urban Contemporary: Hip Hop and R&B" },
  { label: "Where we focus", value: "Fayetteville and Hope Mills, Cumberland County, NC" },
  { label: "Signal", value: "104.5 FM, FCC Class A, 6,000 watts, licensed to Hope Mills. On the air since 1997." },
  { label: "Radio market", value: "Fayetteville, NC. Nielsen Audio metro 133, with 382,300 people age 12 and up (Spring 2026)." },
  { label: "Social following", value: "23,300 on Facebook and 4,700 on Instagram (December 2026)" },
  { label: "Online, as a bonus", value: "The station also streams on this site and in the mY1045 app." },
];

const schedule = [
  { label: "Weekdays, 6 to 10 AM", value: "Yung Joc and the Streetz Morning Takeover" },
  { label: "Weekdays, 10 AM to 3 PM", value: "Way Up with Angela Yee" },
  { label: "Weekdays, 3 to 7 PM", value: "Afternoon drive: Hip Hop and R&B, local music and the 5 PM mix" },
  { label: "Weekdays, 7 PM to midnight", value: "Posted on the Corner with Incognito and DJ Misses" },
  { label: "Weekdays, after midnight", value: "The Bootleg Kev Show" },
  { label: "Saturday", value: "Streetz weekend show, The Deja Vu Show and DJ mixes" },
  { label: "Sunday, 6 AM to 3 PM", value: "The Sunday Gospel Caravan, with The Marvin Sapp Radio Show and local church services" },
  { label: "Sunday, after 3 PM", value: "Hip Hop and R&B, and Crank with Shorty Corleone" },
  { label: "In season", value: "Duke football and basketball" },
];

const ways = [
  { label: "Commercials", value: "15, 30 or 60 seconds, in the hours you choose. From $25 each between 6 AM and midnight." },
  { label: "Host reads", value: "A WCCG DJ talks about your business during their show." },
  { label: "Live broadcasts", value: "The station broadcasts from your store, opening or event." },
  { label: "Duke sports", value: "One game, a tournament or the full season." },
  { label: "Events", value: "Title or presenting sponsor of WCCG concerts and community events." },
  { label: "Podcasts", value: "Sponsor an episode or a segment of Inside the Lines, Island Frequency and others." },
  { label: "Online", value: "Website banners, audio on our streams and social posts." },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-16 gap-y-4 lg:grid-cols-[14rem_1fr]">
      <h2 className="text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function MediaKitPage() {
  return (
    <div className="space-y-14 pb-8 pt-2 lg:space-y-16">
      <header className="space-y-6">
        <h1
          className={`${display.className} text-[clamp(4.5rem,9vw,7.5rem)] leading-[0.82] tracking-[-0.01em]`}
        >
          2027 media kit
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-foreground/80">
          The facts about WCCG 104.5 FM, the Hip Hop station for Fayetteville and Hope Mills. The PDF has the same
          facts in five pages you can print or pass on.
        </p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <a
            href={MEDIA_KIT_PDF}
            download
            className="inline-flex items-center gap-2 rounded-md bg-[#d90416] px-5 py-3 font-bold text-white hover:bg-[#b00312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            <Download className="size-4" aria-hidden />
            Download the PDF
          </a>
          <Link
            href="/advertise"
            className="font-semibold underline decoration-foreground/40 underline-offset-4 hover:decoration-foreground"
          >
            See prices and build a plan
          </Link>
        </div>
      </header>

      <Section title="The station">
        <FactTable rows={station} />
      </Section>
      <Section title="What is on">
        <FactTable rows={schedule} />
      </Section>
      <Section title="Ways to advertise">
        <FactTable rows={ways} />
      </Section>

      <p className="max-w-2xl leading-relaxed text-foreground/80">
        Advertising: <a href="mailto:sales@wccg1045fm.com" className="font-semibold underline underline-offset-4">sales@wccg1045fm.com</a>{" "}
        or <a href="tel:+19104844932" className="font-semibold underline underline-offset-4">(910) 484-4932</a>. 115
        Gillespie Street, Fayetteville, NC 28301.
      </p>
    </div>
  );
}
