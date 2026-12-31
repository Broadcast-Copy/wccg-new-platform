import type { Metadata } from "next";
import { ContestsPageContent } from "./contests-page-content";

export const metadata: Metadata = {
  title: "Contests | WCCG 104.5 FM",
  description: "Contests open now on WCCG 104.5 FM in Fayetteville, NC. Free to enter.",
  alternates: { canonical: "/contests" },
};

export default function ContestsPage() {
  return <ContestsPageContent />;
}
