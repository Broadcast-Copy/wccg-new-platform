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
      <Shot id={p.shots[0] ?? p.cardShot} caption="short" priority sizes="(min-width: 1152px) 1100px, calc(100vw - 40px)" />

      <section aria-labelledby="does" className="mt-16">
        <h2 id="does" className="text-sm font-semibold tracking-[0.14em] uppercase">
          What it does
        </h2>
        <dl className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2">
          {p.does.map((d) => (
            <div key={d.h} className="border-t border-line pt-4">
              <dt className="font-semibold">{d.h}</dt>
              <dd className="mt-1.5 text-sm leading-relaxed text-dim">{d.b}</dd>
            </div>
          ))}
        </dl>
      </section>

      {p.shots.length > 1 ? (
        <section aria-labelledby="screens" className="mt-16">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 id="screens" className="text-sm font-semibold tracking-[0.14em] uppercase">
              On the real screens
            </h2>
            <span className="hidden h-px flex-1 bg-line sm:block" />
            <span className="text-xs text-dim">test data; private details removed</span>
          </div>
          <div className="mt-6 grid gap-x-8 gap-y-10 md:grid-cols-2">
            {p.shots.slice(1).map((id) => (
              <Shot key={id} id={id} />
            ))}
          </div>
          {p.note ? <p className="mt-8 max-w-3xl text-sm leading-relaxed text-dim">{p.note}</p> : null}
        </section>
      ) : null}

      <section className="mt-16 grid gap-10 md:grid-cols-2">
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
