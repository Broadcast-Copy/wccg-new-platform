"use client";

/**
 * The page a business keeps open at the register. The private key is in the
 * URL's # part, which browsers never send to the web server, so it stays out of
 * access logs. The key is the permission: no login at the counter.
 */

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { display } from "@/components/places/display-font";
import { dollars } from "@/lib/places";

interface Answer {
  result: "ok" | "not_found" | "already_used" | "expired" | "bad_link";
  title?: string;
  value_cents?: number;
  terms?: string | null;
  used_at?: string;
}

const LINK_PROBLEM = "This link no longer works. Ask the owner to open the new one from their business page.";

export function CounterClient() {
  const [key, setKey] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const k = window.location.hash.slice(1);
      const valid = /^[0-9a-f-]{36}$/i.test(k);
      const { data, error } = valid
        ? await createClient().rpc("counter_place_name", { p_key: k })
        : { data: null, error: null };
      if (!active) return;
      if (error) setProblem("We couldn't connect. Check the internet and reload this page.");
      else if (!data) setProblem(LINK_PROBLEM);
      else {
        setKey(k);
        setName(data as string);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (!key || code.length < 6 || busy) return;
    setBusy(true);
    setProblem(null);
    const { data, error } = await createClient().rpc("confirm_place_code", { p_key: key, p_code: code });
    setBusy(false);
    if (error) {
      setProblem("We couldn't check that code. Try again before you give the reward.");
      return;
    }
    setAnswer(data as Answer);
  }

  function next() {
    setAnswer(null);
    setCode("");
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  const good = answer?.result === "ok";
  return (
    <main
      className={`flex min-h-dvh flex-col items-center justify-center px-5 py-10 ${
        good ? "bg-[#74ddc7] text-[#0a0a0f]" : answer ? "bg-[#b3122b] text-white" : "bg-background text-foreground"
      }`}
    >
      <div className="w-full max-w-lg" aria-live="polite">
        {answer ? (
          <>
            <h1 className={`${display.className} text-balance text-6xl font-extrabold leading-[0.92] sm:text-7xl`}>
              {good ? `Give them ${answer.title}` : answer.result === "not_found" ? "No match for that code" : "Don't accept this code"}
            </h1>
            <p className="mt-5 text-xl leading-snug">
              {good
                ? `Worth ${dollars(answer.value_cents ?? 0)}. ${answer.terms ?? ""}`
                : answer.result === "already_used"
                  ? `It was used ${new Date(answer.used_at ?? "").toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.`
                  : answer.result === "expired"
                    ? "Time ran out and the points went back. The customer can get a new code on their phone."
                    : answer.result === "bad_link"
                      ? LINK_PROBLEM
                      : "Check each letter and number with the customer."}
            </p>
            <button
              type="button"
              autoFocus
              onClick={next}
              className="mt-8 h-14 w-full rounded-lg bg-[#0a0a0f] text-lg font-semibold text-white focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-current"
            >
              {good ? "Next customer" : "Enter another code"}
            </button>
          </>
        ) : name ? (
          <form onSubmit={check}>
            <h1 className={`${display.className} text-balance text-5xl font-extrabold leading-[0.95]`}>{name}</h1>
            <label htmlFor="code" className="mt-6 block text-lg">Type the code on the customer&apos;s phone</label>
            <input
              id="code"
              ref={inputRef}
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className={`${display.className} mt-3 h-24 w-full rounded-lg border-2 border-foreground/40 bg-transparent text-center text-6xl font-extrabold tracking-[0.12em] outline-none focus:border-[#7401df]`}
            />
            {problem && <p role="alert" className="mt-3 font-medium text-destructive">{problem}</p>}
            <button
              type="submit"
              disabled={code.length < 6 || busy}
              className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-[#7401df] text-lg font-semibold text-white disabled:opacity-50"
            >
              {busy && <Loader2 className="h-5 w-5 animate-spin" />}
              Check code
            </button>
          </form>
        ) : (
          <p role={problem ? "alert" : undefined} className="text-center text-xl">{problem ?? "Opening your counter page…"}</p>
        )}
      </div>
    </main>
  );
}
