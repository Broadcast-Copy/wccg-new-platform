import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { Shot } from "@/components/shot";
import { CtaBand } from "@/components/ui";
import { PRODUCTS, productBySlug } from "@/content-site";
import { SITE_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const p = productBySlug((await params).slug);
  if (!p) return {};
  const title = `${p.name} — Broadcast Copy`;
  const url = `${SITE_URL}/products/${p.slug}/`;
  return {
    title,
    description: p.lede,
    alternates: { canonical: url },
    openGraph: { title, description: p.lede, type: "website", url },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = productBySlug((await params).slug);
  if (!p) notFound();

  // the hero already shows its screen; a row never repeats it
  const items = p.does.map((d) => ({ ...d, shots: (d.shots ?? []).filter((s) => s !== p.hero) }));
  const rows = items.filter((d) => d.shots.length > 0);
  const plain = items.filter((d) => d.shots.length === 0);

  return (
    <PageShell
      wide
      eyebrow={
        <>
          <Link href="/products/" className="underline-offset-2 hover:underline">
            Products
          </Link>{" "}
          / {p.name}
        </>
      }
      title={p.title}
      lede={p.lede}
    >
      <Shot id={p.hero} caption="short" priority phoneCover />
      <p className="mt-3 text-xs text-dim">Real screens, test data, private details removed. Tap an image for the whole window where one is shown.</p>

      <div className="mt-14 sm:mt-20">
        {rows.map((d, i) => (
          <section key={d.h} className="border-t border-line py-10 first:border-t-0 first:pt-0 sm:py-14">
            {d.shots.length === 1 ? (
              <div
                className={`grid items-center gap-6 lg:gap-12 ${i % 2 === 0 ? "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"}`}
              >
                <div className={i % 2 === 1 ? "lg:order-2" : ""}>
                  <h2 className="text-2xl font-semibold tracking-tight text-balance">{d.h}</h2>
                  <p className="mt-3 text-base leading-relaxed text-dim">{d.b}</p>
                </div>
                <div className={i % 2 === 1 ? "lg:order-1" : ""}>
                  <Shot id={d.shots[0]!} caption="short" phoneCover />
                </div>
              </div>
            ) : (
              <div>
                <h2 className="text-2xl font-semibold tracking-tight text-balance">{d.h}</h2>
                <p className="mt-3 max-w-2xl text-base leading-relaxed text-dim">{d.b}</p>
                <div className="mt-8 flex flex-wrap items-start gap-x-8 gap-y-8">
                  {d.shots.map((id) => (
                    <Shot key={id} id={id} grow />
                  ))}
                </div>
              </div>
            )}
          </section>
        ))}
      </div>

      {plain.length > 0 ? (
        <section aria-labelledby="also" className="mt-6">
          <h2 id="also" className="text-sm font-semibold tracking-[0.14em] uppercase">
            Also
          </h2>
          <dl className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {plain.map((d) => (
              <div key={d.h} className="border-t border-line pt-4">
                <dt className="font-semibold">{d.h}</dt>
                <dd className="mt-1.5 text-sm leading-relaxed text-dim">{d.b}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
      {p.note ? <p className="mt-8 max-w-3xl text-sm leading-relaxed text-dim">{p.note}</p> : null}

      <section className="mt-14 grid gap-10 md:grid-cols-2">
        <div className="border-t border-line pt-4">
          <h2 className="text-sm font-semibold tracking-[0.14em] uppercase">Who uses it</h2>
          <ul className="mt-4 space-y-2 text-sm text-dim">
            {p.who.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
        <div className="border-t border-line pt-4">
          <h2 className="text-sm font-semibold tracking-[0.14em] uppercase">How it fits the rest</h2>
          <p className="mt-4 text-sm leading-relaxed text-dim">{p.fits}</p>
          <p className="mt-3 flex flex-wrap gap-x-5 text-sm">
            <Link
              href="/products/"
              className="inline-flex min-h-11 items-center font-semibold text-signal-ink underline-offset-2 hover:underline"
            >
              All products
            </Link>
            <Link
              href="/how-a-day-runs-itself/"
              className="inline-flex min-h-11 items-center font-semibold text-signal-ink underline-offset-2 hover:underline"
            >
              How a day runs itself
            </Link>
          </p>
        </div>
      </section>

      <CtaBand secondary={{ href: "/download/", label: "Download the Manager" }} />
    </PageShell>
  );
}
