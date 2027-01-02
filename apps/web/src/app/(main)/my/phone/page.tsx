"use client";

/**
 * Phone inbox: /my/phone
 *
 * Everything the phone assistants take on the main line and the hotline, already
 * sorted into departments by the CRM (migration 133). CRM staff see all of it;
 * everyone else sees their departments and what was handed to them.
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2, PhoneIncoming, RefreshCw, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneMessageCard, type Department, type Person, type PhoneMessage } from "@/components/phone/phone-message-card";
import { PhoneSettings } from "@/components/phone/phone-settings";
import { useUserRoles } from "@/hooks/use-user-roles";
import { createClient } from "@/lib/supabase/client";

const LIMIT = 300;

export default function PhoneInboxPage() {
  const { isAdmin, isSuperAdmin } = useUserRoles();
  const [me, setMe] = useState<string | null>(null);
  const [messages, setMessages] = useState<PhoneMessage[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [view, setView] = useState("all");
  const [showDone, setShowDone] = useState(false);
  const [settings, setSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = createClient();
    let query = supabase.from("phone_messages").select("*").order("created_at", { ascending: false }).limit(LIMIT);
    if (!showDone) query = query.eq("status", "new");
    const [user, m, d, p] = await Promise.all([
      supabase.auth.getUser(), query,
      supabase.from("phone_departments").select("id,name,transfer_number").order("sort"),
      supabase.rpc("phone_people"),
    ]);
    setMe(user.data.user?.id ?? null);
    setMessages((m.data ?? []) as PhoneMessage[]);
    setDepartments((d.data ?? []) as Department[]);
    setPeople((p.data ?? []) as Person[]);
    setError((m.error ?? d.error ?? p.error)?.message ?? null);
    setLoading(false);
  }, [showDone]);
  useEffect(() => { void (async () => { await load(); })(); }, [load]);

  const inView = (m: PhoneMessage, v: string) => v === "all" || (v === "mine" ? m.assigned_to === me : m.department_id === v);
  const shown = messages.filter((m) => inView(m, view));
  const tabs = [{ id: "all", name: "All" }, { id: "mine", name: "Handed to me" }, ...departments];

  return (
    <div className="space-y-6 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">CRM</p>
          <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">Phone inbox</h1>
          <p className="mt-1 text-sm text-muted-foreground">Voicemails, shoutouts and requests from the main line and the hotline.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => { setLoading(true); void load(); }} disabled={loading} variant="outline" size="sm" className="rounded-full"><RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh</Button>
          {(isAdmin || isSuperAdmin) && (
            <Button onClick={() => setSettings((s) => !s)} variant={settings ? "default" : "outline"} size="sm" className="rounded-full">
              <Settings className="mr-1.5 h-3.5 w-3.5" /> Departments
            </Button>
          )}
        </div>
      </header>

      {error && <div role="alert" className="rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
      {settings && <PhoneSettings departments={departments} people={people} onChanged={load} />}

      <div className="flex flex-wrap items-center gap-1.5">
        {tabs.map((t) => {
          const fresh = messages.filter((m) => m.status === "new" && inView(m, t.id)).length;
          return (
            <button key={t.id} onClick={() => setView(t.id)} aria-pressed={view === t.id}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${view === t.id ? "bg-[#74ddc7] text-[#0a0a0f]" : "border border-border text-muted-foreground hover:text-foreground"}`}>
              {t.name}{fresh > 0 && ` (${fresh})`}
            </button>
          );
        })}
        <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show finished
        </label>
      </div>

      {loading && messages.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/40 px-6 py-12 text-center">
          <PhoneIncoming className="mx-auto h-10 w-10 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">Nothing waiting here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((m) => <PhoneMessageCard key={m.id} message={m} departments={departments} people={people} onChanged={load} />)}
          {messages.length === LIMIT && <p className="text-center text-xs text-muted-foreground">Showing the newest {LIMIT} messages.</p>}
        </div>
      )}
    </div>
  );
}
