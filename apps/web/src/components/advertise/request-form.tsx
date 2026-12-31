"use client";

import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { useSupabase } from "@/components/providers/supabase-provider";
import { PlanBuilder } from "./plan-builder";
import { ANY_TIME, planText, type AdPlan } from "./ad-plan";

const EMPTY = { businessName: "", contactName: "", email: "", phone: "", budget: "", message: "" };

const control =
  "w-full rounded-md border border-foreground/30 bg-card px-3 py-2.5 text-base text-foreground focus-visible:border-foreground focus-visible:outline-2 focus-visible:outline-foreground";

function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold">
        {label}
        {optional && <span className="font-normal text-foreground/70"> (optional)</span>}
      </span>
      {children}
    </label>
  );
}

const Input = (props: ComponentProps<"input">) => <input required className={control} {...props} />;

/** The plan builder and the request form, which sends the plan along. */
export function AdRequest() {
  const { supabase } = useSupabase();
  const [plan, setPlan] = useState<AdPlan>({ [ANY_TIME.id]: 10 });
  const [weeks, setWeeks] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState<"editing" | "sending" | "sent" | "failed">("editing");

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const summary = planText(plan, weeks);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setState("sending");
    // Files the CRM lead and emails the station (supabase/functions/contact-form).
    // Field names must match its "advertiser" form.
    const { error } = await supabase.functions.invoke("contact-form", {
      body: {
        form: "advertiser",
        fields: {
          "biz-name": form.businessName,
          "contact-name": form.contactName,
          "adv-email": form.email,
          "adv-phone": form.phone,
          budget: form.budget,
          "ad-message": [form.message.trim(), summary].filter(Boolean).join("\n\n"),
        },
      },
    });
    setState(error ? "failed" : "sent");
  };

  return (
    <>
      <PlanBuilder plan={plan} weeks={weeks} onPlan={setPlan} onWeeks={setWeeks} />

      <section
        id="inquiry"
        aria-labelledby="request-heading"
        className="grid scroll-mt-24 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,22rem)_1fr]"
      >
        <div className="space-y-4">
          <h2 id="request-heading" className="text-2xl font-bold">
            Send it to the station
          </h2>
          <p className="text-foreground/75">
            Nothing is booked or charged when you send this. We check that those hours are open, then call or
            email you to set the dates and the commercial.
          </p>
          <p className="text-foreground/75">
            Rather talk? Call{" "}
            <a href="tel:+19104844932" className="font-semibold text-foreground underline underline-offset-4">
              (910) 484-4932
            </a>
            .
          </p>
          {summary && (
            <p className="whitespace-pre-line border-l-4 border-[#d90416] pl-4 text-sm leading-relaxed">
              {summary}
            </p>
          )}
        </div>

        {state === "sent" ? (
          <div role="status" className="space-y-4 self-start">
            <h3 className="text-xl font-bold">Your request is in.</h3>
            <p className="max-w-md text-foreground/75">
              Someone from the station will contact you within 1 to 2 business days at {form.email} or{" "}
              {form.phone}.
            </p>
            <button
              type="button"
              onClick={() => {
                setForm(EMPTY);
                setState("editing");
              }}
              className="font-semibold underline underline-offset-4"
            >
              Send another request
            </button>
          </div>
        ) : (
          <form onSubmit={send} className="grid gap-5 sm:grid-cols-2">
            <Field label="Business name">
              <Input value={form.businessName} onChange={set("businessName")} autoComplete="organization" />
            </Field>
            <Field label="Your name">
              <Input value={form.contactName} onChange={set("contactName")} autoComplete="name" />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={set("email")} autoComplete="email" />
            </Field>
            <Field label="Phone">
              <Input type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" />
            </Field>
            <Field label="Monthly budget" optional>
              <select value={form.budget} onChange={set("budget")} className={control}>
                <option value="">Choose a range</option>
                <option value="under-500">Under $500</option>
                <option value="500-1000">$500 to $1,000</option>
                <option value="1000-2500">$1,000 to $2,500</option>
                <option value="2500-5000">$2,500 to $5,000</option>
                <option value="5000-plus">$5,000 or more</option>
                <option value="not-sure">Not sure yet</option>
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="What are you promoting?" optional={Boolean(summary)}>
                <textarea
                  required={!summary}
                  rows={4}
                  value={form.message}
                  onChange={set("message")}
                  className={control}
                />
              </Field>
            </div>
            <div className="space-y-3 sm:col-span-2">
              {state === "failed" && (
                <p role="alert" className="font-semibold text-[#b00312] dark:text-[#ff8a8f]">
                  Your request was not sent. Try again, or call (910) 484-4932.
                </p>
              )}
              <button
                type="submit"
                disabled={state === "sending"}
                className="rounded-md bg-[#d90416] px-6 py-3 font-bold text-white hover:bg-[#b00312] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-60"
              >
                {state === "sending" ? "Sending request" : "Send request"}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
