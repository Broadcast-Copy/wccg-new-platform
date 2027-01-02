import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Local Deals | WCCG 104.5 FM",
  description: "Offers for WCCG listeners from businesses in and around Fayetteville, NC.",
};

export default function DealsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <header>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Listener deals</h1>
        <p className="mt-3 max-w-prose text-muted-foreground">
          There are no offers running right now. When a Fayetteville business puts one up for WCCG
          listeners, it will be here.
        </p>
        <Button asChild className="mt-5">
          <Link href="/community">Find a local business</Link>
        </Button>
      </header>
      <section className="border-t border-border pt-6">
        <h2 className="text-xl font-bold">Have a business?</h2>
        <p className="mt-2 max-w-prose text-muted-foreground">
          Put an offer in front of people who listen every day.{" "}
          <Link href="/advertise" className="font-semibold text-foreground underline underline-offset-4">
            Advertise with WCCG
          </Link>
        </p>
      </section>
    </div>
  );
}
