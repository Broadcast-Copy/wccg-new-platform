"use client";

/**
 * The page a business keeps open at the register. The private key is in the
 * URL's # part, which browsers never send to the web server, so it stays out of
 * access logs. The key is the permission: no login at the counter.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Delete, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Flash, HEAD, MUTED, Shot, WHITE } from "@/components/places/flash";
import { text } from "@/components/places/fonts";
import { photoUrl } from "@/lib/place-photo";

interface Answer {
  result: "ok" | "not_found" | "already_used" | "expired" | "bad_link";
  title?: string;
  photo?: string;
  value_cents?: number;
  terms?: string | null;
  used_at?: string;
}

/** The only characters codes use, so the keypad has no look-alikes to hunt through. */
const KEYS = "23456789ACDEFGHJKMNPQRTUVWXY";

const LINK_PROBLEM = "This link no longer works. Ask the owner to open the new one from their business page.";

export function CounterClient() {
  const [key, setKey] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const checking = useRef(false);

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

  const check = useCallback(
    async (full: string) => {
      if (!key || checking.current) return;
      checking.current = true;
      setBusy(true);
      setProblem(null);
      const { data, error } = await createClient().rpc("confirm_place_code", { p_key: key, p_code: full });
      checking.current = false;
      setBusy(false);
      if (error) {
        setProblem("We couldn't check that code. Try again before you give the reward.");
        return;
      }
      setAnswer(data as Answer);
      // A buzz the cashier can feel: one for yes, two for no.
      navigator.vibrate?.((data as Answer).result === "ok" ? 120 : [80, 70, 80]);
    },
    [key],
  );

  /** The sixth character checks the code by itself. */
  const type = useCallback(
    (text: string) => {
      if (checking.current) return;
      const next = (code + [...text.toUpperCase()].filter((c) => KEYS.includes(c)).join("")).slice(0, 6);
      if (next === code) return;
      setProblem(null);
      setCode(next);
      if (next.length === 6) void check(next);
    },
    [code, check],
  );
  const erase = useCallback(() => {
    if (!checking.current) setCode((c) => c.slice(0, -1));
  }, []);

  // Registers and tablets often have a real keyboard.
  useEffect(() => {
    if (!name || answer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Backspace") erase();
      else if (e.key.length === 1) type(e.key);
    };
    const onPaste = (e: ClipboardEvent) => type(e.clipboardData?.getData("text") ?? "");
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, [name, answer, type, erase]);

  function next() {
    setAnswer(null);
    setCode("");
  }

  if (answer) {
    const good = answer.result === "ok";
    const no = REFUSED[answer.result as keyof typeof REFUSED];
    const button = "h-[4.75rem] w-full text-2xl focus-visible:outline-4";
    return good ? (
      <main className={`${text.className} flex h-dvh flex-col overflow-hidden bg-[#050505] text-black`}>
        <div className="relative min-h-0 flex-1">
          {answer.photo && <Shot src={photoUrl(answer.photo)} eager />}
          <Flash />
        </div>
        <div role="alert" className="bg-[#2fe07a] p-5 pt-6">
          <div className="mx-auto max-w-2xl">
            <p className="flex items-center gap-2 text-2xl font-bold"><Check className="h-9 w-9" strokeWidth={4} aria-hidden /> Good code. Give it to them.</p>
            <h1 className={`${HEAD} mt-3 text-[clamp(2.75rem,13vw,5.5rem)] [overflow-wrap:anywhere]`}>{answer.title}</h1>
            {answer.terms && <p className="mt-3 text-xl leading-snug">{answer.terms}</p>}
            <button type="button" autoFocus onClick={next} className={`${WHITE} ${button} mt-6 !bg-black !text-white focus-visible:outline-black`}>Next customer</button>
          </div>
        </div>
      </main>
    ) : (
      <main className={`${text.className} flex min-h-dvh flex-col bg-[#e0141e] p-5 text-white`}>
        <div role="alert" className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center py-6">
          <X className="-ml-5 h-36 w-36" strokeWidth={3.5} aria-hidden />
          <h1 className={`${HEAD} text-[clamp(4rem,19vw,7.5rem)]`}>{no.title}</h1>
          <p className="mt-6 text-2xl font-bold leading-tight">Don&apos;t give the reward.</p>
          <p className="mt-2 text-xl leading-snug">
            {answer.result === "already_used"
              ? `This code was used ${new Date(answer.used_at ?? "").toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.`
              : no.help}
          </p>
        </div>
        <button type="button" autoFocus onClick={next} className={`${WHITE} ${button} mx-auto max-w-2xl`}>Type another code</button>
      </main>
    );
  }

  if (!name) {
    return (
      <main className={`${text.className} grid min-h-dvh place-items-center bg-[#050505] px-5 text-white`}>
        <p role={problem ? "alert" : undefined} className="max-w-md text-center text-xl">{problem ?? "Opening your counter page…"}</p>
      </main>
    );
  }

  return (
    <main className={`${text.className} flex min-h-dvh flex-col bg-[#050505] px-3 pb-4 pt-5 text-white`}>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
        <p className="text-lg text-white/75">{name}</p>
        <h1 className={`${HEAD} mt-1 text-[2.75rem]`}>Type the code</h1>
        <p className="mt-2 text-lg leading-snug text-white/75">It&apos;s on the customer&apos;s phone. It checks itself.</p>
        <div aria-hidden className="mt-5 grid grid-cols-[repeat(3,minmax(0,1fr))_0.75rem_repeat(3,minmax(0,1fr))] items-center rounded-[1.375rem] bg-white px-3 py-2 text-black">
          {[0, 1, 2, -1, 3, 4, 5].map((i) =>
            i < 0 ? (
              <span key="gap" />
            ) : (
              <span key={i} className="grid h-20 place-items-center text-[3.5rem] font-bold leading-none">
                {code[i] ?? <span className={`h-1.5 w-7 rounded-full ${i === code.length ? "bg-[#e0141e]" : "bg-black/20"}`} />}
              </span>
            ),
          )}
        </div>
        <p role="status" className="min-h-14 flex-1 py-3 text-lg font-bold">
          {problem ?? (busy ? "Checking…" : <span className="sr-only">{code.split("").join(" ")}</span>)}
        </p>
        {problem && code.length === 6 && (
          <button type="button" onClick={() => void check(code)} className={`${WHITE} mb-3 w-full`}>Check again</button>
        )}
        <div className="grid grid-cols-7 gap-1.5">
          {[...KEYS].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => type(c)}
              className={`h-[4.25rem] rounded-xl text-[1.875rem] font-bold focus-visible:outline-3 focus-visible:outline-white active:bg-white active:text-black ${c < "A" ? "bg-white/30" : "bg-white/12"}`}
            >
              {c}
            </button>
          ))}
          <button type="button" onClick={erase} className={`${MUTED} col-span-7`}><Delete className="h-6 w-6" aria-hidden /> Delete</button>
        </div>
      </div>
    </main>
  );
}

const REFUSED = {
  already_used: { title: "Already used", help: "" },
  expired: { title: "Out of time", help: "The points went back to them. They can open a new code on their phone." },
  not_found: { title: "No match", help: "Check each letter and number with the customer." },
  bad_link: { title: "Old link", help: LINK_PROBLEM },
};
