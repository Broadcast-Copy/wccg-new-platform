import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { CtaBand } from "@/components/ui";
import { PRODUCTS } from "@/content-site";
import { SHOTS, shotSrc } from "@/lib/shots";
import { SITE_URL } from "@/lib/site";

const title = "Products — Broadcast Copy";
const description =
  "The four pieces of Broadcast Copy: AirSuite On-Air playout, the Production app, the traffic desk, and Studio Control with the Broadcast Copy Manager. Real screens, who uses each, and how they fit.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${SITE_URL}/products/` },
  openGraph: { title, description, type: "website", url: `${SITE_URL}/products/` },
};

export default function ProductsPage() {
  return (
    <PageShell
      wide
      eyebrow="Products"
      title="The software, one piece at a time."
      lede="Four native Windows programs that share one library service. Each page shows the real screens, says who uses them, and says what it connects to."
    >
      <div className="grid gap-10">
        {PRODUCTS.map((p, i) => {
          const shot = SHOTS[p.cardShot];
          return (
            <article
              key={p.slug}
              className={`grid items-center gap-6 border-t border-line pt-10 lg:gap-12 ${i % 2 === 1 ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"}`}
            >
              <div className={i % 2 === 1 ? "lg:order-2" : ""}>
                <Link href={`/products/${p.slug}/`} className="bc-frame block" style={{ maxWidth: shot.w }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- static export */}
                  <img
                    src={shotSrc(shot, true)}
                    srcSet={shot.small ? `${shotSrc(shot, true)} 800w, ${shotSrc(shot)} ${shot.w}w` : undefined}
                    sizes="(min-width: 1024px) 700px, calc(100vw - 40px)"
                    width={shot.w}
                    height={shot.h}
                    alt={shot.alt}
                    loading={i === 0 ? "eager" : "lazy"}
                    decoding="async"
                    className="block h-auto w-full"
                  />
                </Link>
              </div>
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">{p.name}</h2>
                <p className="mt-3 text-base leading-relaxed text-dim">{p.tagline}</p>
                <ul className="mt-4 space-y-1 text-sm text-dim">
                  {p.who.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
                <Link
                  href={`/products/${p.slug}/`}
                  className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-signal-ink underline-offset-2 hover:underline"
                >
                  {p.name}: the screens <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
      <CtaBand
        secondary={{ href: "/how-a-day-runs-itself/", label: "How a day runs itself" }}
      />
    </PageShell>
  );
}
