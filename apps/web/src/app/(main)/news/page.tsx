import type { Metadata } from "next";
import { CommunityNews } from "@/components/news/community-news";

export const metadata: Metadata = {
  title: "Cumberland County News | WCCG 104.5 FM",
  description:
    "The latest from Cumberland County, Cumberland County Schools and Fayetteville PWC, plus live weather alerts, linked to the official posts.",
};

export default function NewsPage() {
  return <CommunityNews />;
}
