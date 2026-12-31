"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { SITE_URL } from "@/lib/site";
import { createClient } from "@/lib/supabase/client";

const SHARE_URL = `${SITE_URL}/listen/wccg/?utm_source=listener_share&utm_medium=referral&utm_campaign=listen_wccg`;

export function StayInTouch() {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [shareMessage, setShareMessage] = useState("");

  async function subscribe(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get("email") ?? "").trim();
    setSaving(true);
    const { error } = await createClient()
      .from("newsletter_subscribers")
      .insert({ email, source: "home" });
    setSaving(false);
    // 23505: already on the list, which reads the same to the person typing.
    if (error && error.code !== "23505") {
      setMessage("That didn't save. Check your connection and try again.");
      return;
    }
    form.reset();
    setMessage("You're on the list.");
    void track("newsletter_subscribed", { source: "home" });
  }

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "WCCG 104.5 FM", url: SHARE_URL });
        void track("station_share", { source: "home", method: "native" });
        return;
      }
      await navigator.clipboard.writeText(SHARE_URL);
      void track("station_share", { source: "home", method: "copy" });
      setShareMessage("Link copied.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setShareMessage(`Copy this link: ${SHARE_URL}`);
    }
  }

  return (
    <section className="grid gap-10 border-t border-border pt-10 lg:grid-cols-2">
      <div>
        <h2 className="text-2xl font-bold">Get station news by email</h2>
        <form onSubmit={subscribe} className="mt-4 flex max-w-md">
          <label className="sr-only" htmlFor="home-email">Email</label>
          <input
            id="home-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            className="h-12 min-w-0 flex-1 border-2 border-r-0 border-foreground/25 bg-background px-3 text-base focus:border-foreground focus:outline-none"
          />
          <button type="submit" disabled={saving} className="h-12 bg-foreground px-5 font-bold text-background disabled:opacity-60">
            {saving ? "Saving…" : "Sign up"}
          </button>
        </form>
        <p role="status" aria-live="polite" className="mt-3 font-semibold">{message}</p>
      </div>
      <div>
        <h2 className="text-2xl font-bold">Put a friend on</h2>
        <p className="mt-2 text-muted-foreground">Send a link that opens WCCG and plays.</p>
        <button type="button" onClick={share} className="mt-4 h-12 border-2 border-foreground px-5 font-bold hover:bg-foreground hover:text-background">
          Share WCCG
        </button>
        <p role="status" aria-live="polite" className="mt-3 break-all font-semibold">{shareMessage}</p>
      </div>
    </section>
  );
}
