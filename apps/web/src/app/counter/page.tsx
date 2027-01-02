import type { Metadata } from "next";
import { CounterClient } from "./counter-client";

export const metadata: Metadata = {
  title: "Accept points | WCCG 104.5 FM",
  robots: { index: false, follow: false },
};

export default function CounterPage() {
  return <CounterClient />;
}
