"use client";

import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";

// The shares, ranks and competitor numbers that used to be here were sample
// values, not measurements. Nothing is shown until a real report is on file.
export default function RatingsPage() {
  return (
    <div className="space-y-8 pb-12">
      <PageHeader icon={BarChart3} title="Ratings" description="Nielsen FM ratings for WCCG 104.5 FM" />
      <div className="max-w-2xl space-y-3 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        <p className="text-base font-semibold text-foreground">No ratings report is on file</p>
        <p>This page used to show sample numbers. They were removed because they were not real WCCG ratings.</p>
        <p>
          For what we can measure today, see{" "}
          <Link href="/my/admin/audience" className="font-medium text-foreground underline underline-offset-4">
            Audience Growth
          </Link>
          : social followers and views, and online listening.
        </p>
      </div>
    </div>
  );
}
