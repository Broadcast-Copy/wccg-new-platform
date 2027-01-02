"use client";

/** Admins: rename departments, choose who is in each, and set numbers for live transfers. */

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { formatPhone, type Department, type Person } from "./phone-message-card";

export function PhoneSettings({ departments, people, onChanged }: { departments: Department[]; people: Person[]; onChanged: () => void }) {
  return (
    <section className="space-y-3">
      <p className="text-sm text-muted-foreground">
        People in a department see its messages and get a notification for each new one. CRM staff see every message.
        With a transfer number, callers can be connected to a person on weekdays; without one, they always leave a message.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {departments.map((d) => <DepartmentCard key={d.id} department={d} people={people} onChanged={onChanged} />)}
      </div>
    </section>
  );
}

function DepartmentCard({ department: d, people, onChanged }: { department: Department; people: Person[]; onChanged: () => void }) {
  const [name, setName] = useState(d.name);
  const [number, setNumber] = useState(formatPhone(d.transfer_number) ?? "");
  const [members, setMembers] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    createClient().from("phone_department_members").select("user_id").eq("department_id", d.id)
      .then(({ data, error }) => { setMembers((data ?? []).map((r) => r.user_id as string)); if (error) setMessage(error.message); });
  }, [d.id]);

  const save = async () => {
    const digits = number.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (digits && digits.length !== 10) return setMessage("The transfer number needs ten digits.");
    if (!name.trim()) return setMessage("The department needs a name.");
    const { data, error } = await createClient().from("phone_departments")
      .update({ name: name.trim(), transfer_number: digits ? `+1${digits}` : null }).eq("id", d.id).select("id");
    setMessage(error?.message ?? (data?.length ? "Saved." : "Only an admin can change this."));
    if (!error) onChanged();
  };
  const setMember = async (userId: string, add: boolean) => {
    const table = createClient().from("phone_department_members");
    const { error } = add ? await table.insert({ department_id: d.id, user_id: userId })
      : await table.delete().eq("department_id", d.id).eq("user_id", userId);
    if (error) return setMessage(error.message);
    setMembers((now) => add ? [...now, userId] : now.filter((id) => id !== userId));
  };

  const field = "mt-1 block w-full rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground";
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">Department name<input className={field} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-xs text-muted-foreground">Transfer calls to (optional)<input className={field} type="tel" value={number} onChange={(e) => setNumber(e.target.value)} /></label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {members.map((id) => {
          const who = people.find((p) => p.id === id)?.name ?? "Former staff";
          return (
            <span key={id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">
              {who}<button aria-label={`Remove ${who}`} onClick={() => setMember(id, false)}><X className="h-3 w-3" /></button>
            </span>
          );
        })}
        <select aria-label={`Add someone to ${d.name}`} value="" onChange={(e) => { if (e.target.value) setMember(e.target.value, true); }}
          className="rounded-full border border-border bg-background px-2 py-1 text-xs">
          <option value="">Add someone…</option>
          {people.filter((p) => !members.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-3">
        <Button size="sm" className="rounded-full" onClick={save}>Save</Button>
        {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
      </div>
    </div>
  );
}
