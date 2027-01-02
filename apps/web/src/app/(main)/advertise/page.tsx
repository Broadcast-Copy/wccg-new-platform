import Link from "next/link";
import { display } from "@/components/advertise/display-font";
import { AdRequest } from "@/components/advertise/request-form";

export const metadata = {
  title: "Advertise | WCCG 104.5 FM",
  description:
    "Commercials on WCCG 104.5 FM, Fayetteville and Hope Mills' Hip Hop station. Pick your hours, see the price and send your plan.",
};

const more = [
  {
    title: "Live from your business",
    text: "We broadcast from your store, opening or event, with commercials leading up to the day.",
  },
  {
    title: "Duke football and basketball",
    text: "WCCG carries the games. Sponsor one game, a tournament or the season.",
  },
  {
    title: "Read by the host",
    text: "One of our DJs talks about your business in their own words during their show.",
  },
  {
    title: "Website and streams",
    text: "Banners on this site and audio on our online streams, added to your FM commercials.",
  },
];

const link =
  "font-semibold underline underline-offset-4 decoration-foreground/40 hover:decoration-foreground";

export default function AdvertisePage() {
  return (
    <div className="space-y-14 pb-8 pt-2 lg:space-y-20">
      <header className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-[1fr_minmax(0,26rem)]">
        <h1
          className={`${display.className} max-w-[17ch] text-balance text-[clamp(4.5rem,9vw,7.5rem)] leading-[0.82] tracking-[-0.01em]`}
        >
          Put your business on 104.5
        </h1>
        <p className="text-lg leading-relaxed text-foreground/80">
          WCCG plays Hip Hop and R&amp;B for Fayetteville and Hope Mills, and we program it for adults 18 to 34.
          Choose the hours your customers are up, see what it costs and send us the plan.
        </p>
      </header>

      <AdRequest />

      <section aria-labelledby="more-heading" className="grid gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="space-y-2">
          <h2 id="more-heading" className="text-2xl font-bold">
            More than commercials
          </h2>
          <p className="text-foreground/75">Mention any of these in your request and we will price it with your plan.</p>
        </div>
        <dl className="grid gap-x-12 gap-y-6 sm:grid-cols-2">
          {more.map((item) => (
            <div key={item.title} className="space-y-1">
              <dt className="font-semibold">{item.title}</dt>
              <dd className="leading-relaxed text-foreground/75">{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="max-w-2xl border-t border-foreground/15 pt-6 leading-relaxed text-foreground/80">
        Need something for your files? See the{" "}
        <Link href="/advertise/media-kit" className={link}>
          2027 media kit
        </Link>{" "}
        and the{" "}
        <Link href="/advertise/guidelines" className={link}>
          ad specs and deadlines
        </Link>
        . Already on the air? Your spots and invoices are in the{" "}
        <Link href="/advertise/portal" className={link}>
          advertiser portal
        </Link>
        .
      </p>
    </div>
  );
}
