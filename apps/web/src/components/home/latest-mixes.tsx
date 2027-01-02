"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppImage as Image } from "@/components/ui/app-image";
import { ALL_HOSTS, getHostDjSlug } from "@/data/hosts";
import { createClient } from "@/lib/supabase/client";

interface Mix {
  slug: string;
  name: string;
  airedAt: string;
}

interface DropRow {
  airs_at: string;
  djs: { slug: string; display_name: string } | null;
}

const photoBySlug = new Map(
  ALL_HOSTS.flatMap((h) => {
    const slug = getHostDjSlug(h.id);
    return slug && h.imageUrl ? [[slug, h.imageUrl] as const] : [];
  }),
);

/** The newest mix from each of the last few Mix Squad DJs on the air. */
export function LatestMixes({ limit = 4 }: { limit?: number }) {
  const [mixes, setMixes] = useState<Mix[]>([]);

  useEffect(() => {
    let active = true;
    void createClient()
      .from("dj_drops")
      .select("airs_at, djs(slug, display_name)")
      .eq("status", "published")
      .lte("airs_at", new Date().toISOString())
      .order("airs_at", { ascending: false })
      .limit(40)
      .then(({ data }) => {
        if (!active || !data) return;
        const bySlug = new Map<string, Mix>();
        for (const row of data as unknown as DropRow[]) {
          if (!row.djs || row.djs.slug === "dj-admin" || bySlug.has(row.djs.slug)) continue;
          bySlug.set(row.djs.slug, { slug: row.djs.slug, name: row.djs.display_name, airedAt: row.airs_at });
        }
        setMixes([...bySlug.values()].slice(0, limit));
      });
    return () => {
      active = false;
    };
  }, [limit]);

  if (mixes.length === 0) return null;
  return (
    <section aria-labelledby="latest-mixes">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 id="latest-mixes" className="font-display text-3xl sm:text-4xl">Fresh from the Mix Squad</h2>
        <Link href="/mixshows" className="font-bold underline underline-offset-4">All mixes</Link>
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {mixes.map((mix) => {
          const photo = photoBySlug.get(mix.slug);
          return (
            <li key={mix.slug}>
              <Link
                href={`/mixshows?dj=${mix.slug}`}
                className="group block focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#E6151B]"
              >
                <span className="relative block aspect-square overflow-hidden bg-[#E6151B]">
                  {photo ? (
                    <Image src={photo} alt="" fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover" />
                  ) : (
                    <span className="absolute inset-x-4 bottom-4 font-display text-4xl leading-none text-white">{mix.name}</span>
                  )}
                </span>
                <span className="mt-2 block text-lg font-bold underline-offset-4 group-hover:underline">{mix.name}</span>
                <span className="block text-sm text-muted-foreground">
                  Aired{" "}
                  {new Date(mix.airedAt).toLocaleDateString("en-US", {
                    timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric",
                  })}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
