import type { Metadata } from "next";
import { ClaimClient } from "./claim-client";

export const metadata: Metadata = {
  title: "Claim your business page | WCCG 104.5 FM",
  description: "Run a business near Fayetteville? Claim your free WCCG page and let listeners spend their points with you.",
};

export default function ClaimPage() {
  return <ClaimClient />;
}
