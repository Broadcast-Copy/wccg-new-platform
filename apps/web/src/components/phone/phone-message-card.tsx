"use client";

/** One message from the phone assistants: who called, what they said, the recording. */

import { useState } from "react";
import Link from "next/link";
import { Check, Loader2, Phone, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export interface PhoneMessage {
  id: string;
  line: "main" | "hotline";
  kind: "voicemail" | "shoutout" | "commercial" | "song" | "unfinished";
  department_id: string | null;
  assigned_to: string | null;
  asked_for: string | null;
  client_id: string | null;
  caller_name: string | null;
  caller_phone: string | null;
  summary: string | null;
  transcript: string | null;
  audio_path: string | null;
  audio_seconds: number | null;
  ok_to_air: boolean;
  link_texted: boolean;
  status: "new" | "done";
  staff_note: string | null;
  created_at: string;
}
export interface Department { id: string; name: string; transfer_number: string | null }
export interface Person { id: string; name: string }

const KIND: Record<PhoneMessage["kind"], { label: string; color: string }> = {
  commercial: { label: "Wants to advertise", color: "bg-[#74ddc7]/15 text-teal-700 dark:text-[#74ddc7]" },
  voicemail: { label: "Voicemail", color: "bg-blue-500/15 text-blue-400" },
  shoutout: { label: "Shoutout", color: "bg-fuchsia-500/15 text-fuchsia-400" },
  song: { label: "Song upload", color: "bg-amber-500/15 text-amber-400" },
  unfinished: { label: "Hung up early", color: "bg-muted text-muted-foreground" },
};

export function formatPhone(phone: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : phone;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-US", {
  timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

interface Props {
  message: PhoneMessage;
  departments: Department[];
  people: Person[];
  /** Called after a change is saved. Leave out to show the message without controls. */
  onChanged?: () => void;
}

export function PhoneMessageCard({ message: m, departments, people, onChanged }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const note = draft ?? m.staff_note ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (change: Partial<Pick<PhoneMessage, "status" | "department_id" | "assigned_to">>) => {
    setBusy(true);
    const next = { ...m, ...change };
    const { error } = await createClient().rpc("update_phone_message", {
      p_id: m.id, p_status: next.status, p_department: next.department_id, p_assigned: next.assigned_to, p_note: note,
    });
    setBusy(false);
    setError(error ? `Not saved: ${error.message}` : null);
    if (!error) onChanged?.();
  };

  const kind = KIND[m.kind];
  return (
    <article className={`space-y-3 rounded-2xl border bg-card p-5 ${m.status === "new" ? "border-[#74ddc7]/40" : "border-border"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold text-foreground">{m.caller_name ?? formatPhone(m.caller_phone) ?? "Unknown caller"}</h2>
          <p className="text-xs text-muted-foreground">
            {when(m.created_at)} · {m.line === "hotline" ? "Hotline" : "Main line"}
            {m.asked_for && <> · asked for {m.asked_for}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
          <span className={`rounded-full px-2 py-0.5 ${kind.color}`}>{kind.label}</span>
          {m.kind === "shoutout" && (
            <span className={`rounded-full px-2 py-0.5 ${m.ok_to_air ? "bg-green-500/15 text-green-500" : "bg-red-500/15 text-red-400"}`}>
              {m.ok_to_air ? "OK to air" : "Do not air"}
            </span>
          )}
          {m.kind === "song" && <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{m.link_texted ? "Link texted" : "Link not sent"}</span>}
        </div>
      </div>

      {m.summary && <p className="text-sm text-foreground">{m.summary}</p>}
      {m.transcript && <p className="whitespace-pre-wrap text-sm text-muted-foreground">“{m.transcript}”</p>}
      {m.audio_path && <Recording path={m.audio_path} seconds={m.audio_seconds} />}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {m.caller_phone && (
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <a href={`tel:${m.caller_phone}`}><Phone className="mr-1.5 h-3.5 w-3.5" />{formatPhone(m.caller_phone)}</a>
          </Button>
        )}
        {m.client_id && onChanged && <Link href={`/my/sales/crm?client=${m.client_id}`} className="text-xs font-bold text-[#74ddc7] hover:underline">Open in CRM</Link>}
      </div>

      {onChanged && (
        <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <Pick label="Department" value={m.department_id} options={departments} disabled={busy} onPick={(v) => save({ department_id: v })} />
          <Pick label="Handed to" value={m.assigned_to} options={people} empty="Whole department" disabled={busy} onPick={(v) => save({ assigned_to: v })} />
          <label className="min-w-40 flex-1 text-xs text-muted-foreground">Note
            <input value={note} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (note.trim() !== (m.staff_note ?? "")) save({}); }}
              className="mt-1 block w-full rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground" />
          </label>
          <Button size="sm" disabled={busy} variant={m.status === "new" ? "default" : "outline"} className="rounded-full"
            onClick={() => save({ status: m.status === "new" ? "done" : "new" })}>
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : m.status === "new" ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <RotateCcw className="mr-1.5 h-3.5 w-3.5" />}
            {m.status === "new" ? "Mark done" : "Reopen"}
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </article>
  );
}

function Pick({ label, value, options, empty, disabled, onPick }: {
  label: string; value: string | null; options: { id: string; name: string }[]; empty?: string; disabled: boolean; onPick: (id: string | null) => void;
}) {
  return (
    <label className="text-xs text-muted-foreground">{label}
      <select value={value ?? ""} disabled={disabled} onChange={(e) => onPick(e.target.value || null)}
        className="mt-1 block max-w-44 rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground">
        {(empty || !value) && <option value="">{empty ?? "None"}</option>}
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );
}

function Recording({ path, seconds }: { path: string; seconds: number | null }) {
  const [state, setState] = useState<{ status: "idle" | "loading" | "missing" } | { status: "ready"; url: string }>({ status: "idle" });
  const load = async () => {
    setState({ status: "loading" });
    const { data } = await createClient().storage.from("phone-audio").createSignedUrl(path, 3600);
    setState(data?.signedUrl ? { status: "ready", url: data.signedUrl } : { status: "missing" });
  };
  if (state.status === "ready") return <audio controls autoPlay src={state.url} className="w-full" />;
  if (state.status === "missing") return <p className="text-xs text-muted-foreground">The recording isn&apos;t available. What they said is above.</p>;
  return (
    <Button size="sm" variant="outline" className="rounded-full" onClick={load} disabled={state.status === "loading"}>
      <Play className="mr-1.5 h-3.5 w-3.5" /> Play{seconds ? ` (${seconds} sec)` : ""}
    </Button>
  );
}
