"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSupabase } from "@/components/providers/supabase-provider";
import { useAuth } from "@/hooks/use-auth";
import type { Agency } from "@/lib/agency-portal";

const AgencyContext = createContext<{ agency: Agency } | null>(null);

/** The signed-in buyer's agency. Only valid under <AgencyGate>. */
export function useAgency() {
  const ctx = useContext(AgencyContext);
  if (!ctx) throw new Error("useAgency must be used inside AgencyGate");
  return ctx;
}

const INVITE_KEY = "wccg_agency_invite";
const TABS = [
  { href: "/advertise/agency", label: "Orders" },
  { href: "/advertise/agency/new", label: "New order" },
];

/** Invite links carry the code after "#", which browsers never send to a server. */
function savedInvite(): string {
  if (typeof window === "undefined") return "";
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get("invite");
  if (fromLink) sessionStorage.setItem(INVITE_KEY, fromLink);
  return fromLink ?? sessionStorage.getItem(INVITE_KEY) ?? "";
}

function InviteForm({ onDone }: { onDone: () => void }) {
  const { supabase } = useSupabase();
  const [code, setCode] = useState(savedInvite);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("agency_accept_invite", { p_code: code });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    sessionStorage.removeItem(INVITE_KEY);
    window.history.replaceState(null, "", window.location.pathname);
    toast.success(`You are connected to ${data as string}.`);
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label htmlFor="agency-code">Invite code</Label>
        <Input id="agency-code" required autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Connect my agency</Button>
    </form>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="max-w-xl space-y-4 border-t-4 border-foreground pt-5">
      <h2 className="text-3xl font-bold leading-tight text-foreground">{title}</h2>
      {children}
    </div>
  );
}

export function AgencyGate({ children }: { children: React.ReactNode }) {
  const { supabase } = useSupabase();
  const { user, isLoading } = useAuth();
  const pathname = usePathname().replace(/\/$/, "");
  const userId = user?.id ?? null;
  const [loaded, setLoaded] = useState<{ userId: string; agencies: Agency[]; error: string | null } | null>(null);
  const [agencyId, setAgencyId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => { savedInvite(); }, []);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      const { data, error } = await supabase.rpc("agency_my");
      if (active) setLoaded({ userId, agencies: (data ?? []) as Agency[], error: error?.message ?? null });
    })();
    return () => { active = false; };
  }, [supabase, userId, version]);

  const mine = loaded && loaded.userId === userId ? loaded : null;
  const agency = mine?.agencies.find((a) => a.id === agencyId) ?? mine?.agencies[0] ?? null;

  let body: React.ReactNode;
  if (isLoading || (userId && !mine)) {
    body = <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  } else if (!userId) {
    body = (
      <Panel title="Sign in to your agency account">
        <p className="text-sm text-muted-foreground">
          Place orders for your clients, send commercials, and see when every spot is booked and aired.
          If the station sent you an invite link, sign in or create a login first, then open the link again.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/login?next=/advertise/agency">Sign in</Link></Button>
          <Button asChild variant="outline"><Link href="/register">Create a login</Link></Button>
        </div>
      </Panel>
    );
  } else if (mine?.error) {
    body = (
      <Panel title="We could not open your account">
        <p className="text-sm text-muted-foreground">Please try again in a moment. If it keeps happening, call the station.</p>
        <Button onClick={reload}>Try again</Button>
      </Panel>
    );
  } else if (!agency) {
    body = (
      <Panel title="Connect your agency">
        <p className="text-sm text-muted-foreground">Enter the invite code from WCCG. Each buyer at your agency gets their own.</p>
        <InviteForm onDone={reload} />
        <p className="text-sm text-muted-foreground">
          No code? <Link href="/advertise#inquiry" className="text-foreground underline">Send us a message</Link> and we will set you up.
        </p>
      </Panel>
    );
  } else {
    body = (
      <AgencyContext.Provider value={{ agency }}>
        <nav aria-label="Agency account" className="print:hidden flex gap-1 overflow-x-auto border-b border-border">
          {TABS.map((t) => {
            const on = pathname === t.href || (t.href === "/advertise/agency" && pathname === "/advertise/agency/order");
            return (
              <Link
                key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined}
                className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${on ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        <div key={agency.id}>{children}</div>
      </AgencyContext.Provider>
    );
  }

  return (
    <div className="space-y-7">
      <header className="print:hidden flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">WCCG 104.5 FM for agencies</p>
          <h1 className="text-5xl font-bold leading-none text-foreground">{agency ? agency.name : "Agency portal"}</h1>
        </div>
        {agency && mine && mine.agencies.length > 1 && (
          <label className="text-sm text-muted-foreground">
            Agency{" "}
            <select value={agency.id} onChange={(e) => setAgencyId(e.target.value)} className="ml-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground">
              {mine.agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        )}
      </header>
      {body}
    </div>
  );
}
