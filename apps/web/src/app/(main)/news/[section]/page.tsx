import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommunityNews } from "@/components/news/community-news";
import { NEWS_SOURCE_KEYS, NEWS_SOURCES, type NewsSource } from "@/lib/community-news";

type Props = { params: Promise<{ section: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return NEWS_SOURCE_KEYS.map((section) => ({ section }));
}

const isSource = (s: string): s is NewsSource => s in NEWS_SOURCES;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  if (!isSource(section)) return {};
  const { pageTitle, intro } = NEWS_SOURCES[section];
  return { title: `${pageTitle} | WCCG 104.5 FM`, description: intro };
}

export default async function NewsSectionPage({ params }: Props) {
  const { section } = await params;
  if (!isSource(section)) notFound();
  return <CommunityNews section={section} />;
}
