"use client";

import Link from "next/link";
import { useState } from "react";
import { ENTER_MESSAGES, enterContest, type PublicContest } from "@/lib/contests";
import { track } from "@/lib/analytics";

const FIELD =
  "mt-2 h-12 w-full border-2 border-foreground/25 bg-background px-3 text-base font-normal text-foreground focus:border-foreground focus:outline-none";

export function ContestEntry({ contest }: { contest: PublicContest }) {
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    setSending(true);
    const result = await enterContest({
      contestId: contest.id,
      name: text("name"),
      email: text("email"),
      phone: text("phone"),
      zip: text("zip"),
      word: text("word"),
      ofAge: form.get("ofAge") === "on",
    });
    setSending(false);
    setMessage(ENTER_MESSAGES[result]);
    setDone(result === "entered" || result === "already");
    if (result === "entered") void track("contest_entered", { contest: contest.id });
  }

  return (
    <div>
      {!done && (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {contest.needs_word && (
            <label className="block font-semibold sm:col-span-2">
              The word you heard on 104.5
              <input name="word" required autoComplete="off" className={FIELD} />
            </label>
          )}
          <label className="block font-semibold">
            Full name
            <input name="name" required maxLength={80} autoComplete="name" className={FIELD} />
          </label>
          <label className="block font-semibold">
            Email
            <input name="email" type="email" required maxLength={160} autoComplete="email" className={FIELD} />
          </label>
          <label className="block font-semibold">
            Phone
            <input name="phone" type="tel" required autoComplete="tel" className={FIELD} />
          </label>
          <label className="block font-semibold">
            ZIP code
            <input name="zip" required inputMode="numeric" pattern="[0-9]{5}" maxLength={5} autoComplete="postal-code" className={FIELD} />
          </label>
          <label className="flex items-start gap-3 sm:col-span-2">
            <input name="ofAge" type="checkbox" required className="mt-1 h-5 w-5 accent-[#E6151B]" />
            <span>
              I&apos;m {contest.min_age} or older, I live in North Carolina, and I agree to the{" "}
              <Link href="/contest-rules" className="font-semibold underline underline-offset-4">contest rules</Link>.
            </span>
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={sending}
              className="h-12 bg-[#E6151B] px-6 font-bold text-white hover:bg-[#c21016] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E6151B] disabled:opacity-60"
            >
              {sending ? "Entering…" : "Enter"}
            </button>
            <p className="mt-3 text-sm text-muted-foreground">
              We use your details to run this contest and reach you if you win.
            </p>
          </div>
        </form>
      )}
      <p role="status" aria-live="polite" className={message ? "mt-4 font-semibold" : ""}>{message}</p>
    </div>
  );
}
