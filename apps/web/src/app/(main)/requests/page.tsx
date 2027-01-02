import type { Metadata } from "next";
import { RequestsPageContent } from "./requests-page-content";

export const metadata: Metadata = {
  title: "Request a Song | WCCG 104.5 FM",
  description: "Ask WCCG 104.5 FM to play your song. No account needed. See what Fayetteville is requesting this week.",
  alternates: { canonical: "/requests" },
};

export default function RequestsPage() {
  return <RequestsPageContent />;
}
