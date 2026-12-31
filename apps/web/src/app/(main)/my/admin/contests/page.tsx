"use client";

/** Staff: write, publish and draw contests. Tables are staff-only by RLS. */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { contestDate, contestPhase } from "@/lib/contests";
import { createClient } from "@/lib/supabase/client";

interface Contest {
  id: string;
  title: string;
  prize: string;
  prize_value: number | null;
  how_to_enter: string | null;
  how_won: string | null;
  sponsor: string | null;
  keyword: string | null;
  min_age: number;
  starts_at: string;
  ends_at: string;
  status: "draft" | "published" | "cancelled";
  winner_entry: string | null;
  winner_public: string | null;
}

interface Entry {
  id: string;
  name: string;
  email: string;
  phone: string;
  zip: string;
  eligible: boolean;
  created_at: string;
}

const INPUT = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal";

/** Eastern wall-clock text for a datetime-local field, and back. */
function toLocalInput(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: "America/New_York" }).slice(0, 16).replace(" ", "T");
}
function fromLocalInput(value: string): string {
  // Try both Eastern offsets and keep the one that reads back the same.
  for (const offset of ["-05:00", "-04:00"]) {
    const date = new Date(`${value}:00${offset}`);
    if (!Number.isNaN(date.getTime()) && toLocalInput(date.toISOString()) === value) return date.toISOString();
  }
  throw new Error("Enter a real date and time.");
}

export default function ContestsAdminPage() {
  const [contests, setContests] = useState<Contest[] | null>(null);
  const [now, setNow] = useState(0);
  const [editing, setEditing] = useState<Contest | "new" | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: failed } = await createClient()
      .from("contests").select("*").order("ends_at", { ascending: false });
    setError(failed ? `Contests didn't load: ${failed.message}` : "");
    setNow(Date.now());
    setContests((data ?? []) as Contest[]);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  async function change(id: string, values: Partial<Contest>) {
    const { error: failed } = await createClient().from("contests").update(values).eq("id", id).select("id").single();
    if (failed) {
      setError(
        failed.code === "23514"
          ? "Add the prize value, how to enter and how the winner is picked before publishing."
          : `That didn't save: ${failed.message}`,
      );
      return;
    }
    await load();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Contests</h1>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            A contest shows on the website once you publish it. Winners are drawn at random after it closes.
          </p>
        </div>
        {!editing && <Button onClick={() => setEditing("new")}>New contest</Button>}
      </header>
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      {editing && (
        <ContestForm
          key={editing === "new" ? "new" : editing.id}
          contest={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {contests === null && <p className="text-sm text-muted-foreground">Loading…</p>}
      {contests?.length === 0 && !editing && !error && (
        <p className="text-sm text-muted-foreground">No contests yet. Start one with New contest.</p>
      )}
      <ul className="divide-y divide-border">
        {contests?.map((c) => {
          const phase = contestPhase(c, now);
          const state =
            c.status !== "published"
              ? c.status === "draft" ? "Draft" : "Cancelled"
              : phase === "open" ? "Open now" : phase === "upcoming" ? "Scheduled" : "Closed";
          return (
            <li key={c.id} className="space-y-3 py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{c.title}</h2>
                  <p className="text-sm text-muted-foreground">
                    {state}. {contestDate(c.starts_at)} to {contestDate(c.ends_at)}
                  </p>
                  <p className="text-sm">{c.prize}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.status === "draft" && <Button size="sm" onClick={() => change(c.id, { status: "published" })}>Publish</Button>}
                  {c.status === "published" && phase !== "ended" && (
                    <Button size="sm" variant="outline" onClick={() => change(c.id, { status: "draft" })}>Take down</Button>
                  )}
                  {!c.winner_entry && <Button size="sm" variant="outline" onClick={() => setEditing(c)}>Edit</Button>}
                </div>
              </div>
              <Entries contest={c} ended={phase === "ended"} onChanged={load} onError={setError} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ContestForm({ contest, onClose, onSaved }: { contest: Contest | null; onClose: () => void; onSaved: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    setSaving(true);
    try {
      const values = {
        title: text("title"),
        prize: text("prize"),
        prize_value: text("prize_value") ? Number(text("prize_value")) : null,
        how_to_enter: text("how_to_enter") || null,
        how_won: text("how_won") || null,
        sponsor: text("sponsor") || null,
        keyword: text("keyword") || null,
        min_age: Number(text("min_age")) || 18,
        starts_at: fromLocalInput(text("starts_at")),
        ends_at: fromLocalInput(text("ends_at")),
      };
      if (values.ends_at <= values.starts_at) throw new Error("The closing time has to be after the opening time.");
      const table = createClient().from("contests");
      const { error: failed } = contest
        ? await table.update(values).eq("id", contest.id).select("id").single()
        : await table.insert(values).select("id").single();
      if (failed) throw new Error(failed.message);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't save.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid gap-4 rounded-lg border border-border p-5 text-sm font-medium sm:grid-cols-2">
      <label className="sm:col-span-2">Title<input name="title" required minLength={3} maxLength={90} defaultValue={contest?.title} className={INPUT} /></label>
      <label>Prize<input name="prize" required minLength={3} maxLength={160} defaultValue={contest?.prize} className={INPUT} /></label>
      <label>Prize value in dollars<input name="prize_value" type="number" min={0} step="0.01" defaultValue={contest?.prize_value ?? ""} className={INPUT} /></label>
      <label>Opens (Eastern)<input name="starts_at" type="datetime-local" required defaultValue={contest ? toLocalInput(contest.starts_at) : ""} className={INPUT} /></label>
      <label>Closes (Eastern)<input name="ends_at" type="datetime-local" required defaultValue={contest ? toLocalInput(contest.ends_at) : ""} className={INPUT} /></label>
      <label>How to enter<textarea name="how_to_enter" rows={3} defaultValue={contest?.how_to_enter ?? ""} className={INPUT} /></label>
      <label>How the winner is picked<textarea name="how_won" rows={3} defaultValue={contest?.how_won ?? "One winner is drawn at random from all eligible entries after the contest closes."} className={INPUT} /></label>
      <label>On-air word (optional)<input name="keyword" maxLength={40} autoComplete="off" defaultValue={contest?.keyword ?? ""} className={INPUT} />
        <span className="mt-1 block font-normal text-muted-foreground">Listeners must type this word to enter. The website never shows it.</span></label>
      <div className="space-y-4">
        <label className="block">Sponsor (optional)<input name="sponsor" maxLength={90} defaultValue={contest?.sponsor ?? ""} className={INPUT} /></label>
        <label className="block">Minimum age<input name="min_age" type="number" min={13} max={99} required defaultValue={contest?.min_age ?? 18} className={INPUT} /></label>
      </div>
      {error && <p role="alert" className="font-semibold text-destructive sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : contest ? "Save changes" : "Save draft"}</Button>
        <Button type="button" variant="outline" onClick={onClose}>Close</Button>
      </div>
    </form>
  );
}

function Entries({ contest, ended, onChanged, onError }: {
  contest: Contest;
  ended: boolean;
  onChanged: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const supabase = createClient();

  async function show() {
    const [list, winner] = await Promise.all([
      supabase.from("contest_entries").select("id,name,email,phone,zip,eligible,created_at", { count: "exact" })
        .eq("contest_id", contest.id).order("created_at", { ascending: false }).limit(200),
      contest.winner_entry
        ? supabase.from("contest_entries").select("id,name,email,phone,zip,eligible,created_at").eq("id", contest.winner_entry)
        : null,
    ]);
    if (list.error) return onError(`Entries didn't load: ${list.error.message}`);
    const rows = list.data as Entry[];
    const won = (winner?.data ?? []) as Entry[];
    setTotal(list.count);
    setEntries([...won, ...rows.filter((r) => !won.some((w) => w.id === r.id))]);
  }

  async function draw() {
    const { error } = await supabase.rpc("draw_contest_winner", { p_contest: contest.id });
    if (error) return onError(error.message);
    onError("");
    setEntries(null);
    await onChanged();
  }

  async function setEligible(entry: Entry, eligible: boolean) {
    const { error } = await supabase.from("contest_entries").update({ eligible }).eq("id", entry.id).select("id").single();
    if (error) return onError(`That didn't save: ${error.message}`);
    setEntries((prev) => prev?.map((e) => (e.id === entry.id ? { ...e, eligible } : e)) ?? null);
  }

  async function announce(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("winner") ?? "").trim();
    const { error } = await supabase.from("contests").update({ winner_public: name || null }).eq("id", contest.id).select("id").single();
    if (error) return onError(`That didn't save: ${error.message}`);
    await onChanged();
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={entries ? () => setEntries(null) : show}>
          {entries ? "Close entries" : "See entries"}
        </Button>
        {ended && contest.status === "published" && (
          <Button size="sm" variant={contest.winner_entry ? "outline" : "default"} onClick={draw}>
            {contest.winner_entry ? "Draw again" : "Draw a winner"}
          </Button>
        )}
      </div>
      {contest.winner_entry && (
        <form onSubmit={announce} className="flex flex-wrap items-end gap-2">
          <label className="font-medium">
            Winner&apos;s name on the website
            <input name="winner" maxLength={80} defaultValue={contest.winner_public ?? ""} placeholder="First name and city" className={INPUT} />
          </label>
          <Button size="sm" type="submit" variant="outline">Save</Button>
          <span className="basis-full text-muted-foreground">
            Get the winner&apos;s OK first. To draw again, mark the first winner not eligible.
          </span>
        </form>
      )}
      {entries && (
        <>
          <p>{total} {total === 1 ? "entry" : "entries"}{total !== null && total > 200 ? ", newest 200 shown" : ""}</p>
          <ul className="divide-y divide-border border-y border-border">
            {entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className={e.eligible ? "" : "line-through opacity-60"}>
                  {e.id === contest.winner_entry && <strong>Winner: </strong>}
                  {e.name}, {e.phone}, {e.email}, {e.zip}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setEligible(e, !e.eligible)}>
                  {e.eligible ? "Not eligible" : "Make eligible"}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
