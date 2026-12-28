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
import type { PortalClient } from "@/lib/advertiser-portal";

interface PortalState {
  client: PortalClient;
  userId: string;
  reload: () => void;
}
const PortalContext = createContext<PortalState | null>(null);

/** The signed-in advertiser's account. Only valid under <PortalGate>. */
export function usePortal(): PortalState {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside PortalGate");
  return ctx;
}

const INVITE_KEY = "wccg_portal_invite";
const TABS = [
  { href: "/advertise/portal", label: "Overview" },
  { href: "/advertise/portal/airplay", label: "Spots aired" },
  { href: "/advertise/portal/requests", label: "Requests" },
  { href: "/advertise/portal/invoices", label: "Invoices" },
];

/** Invite links carry the code after "#", which browsers never send to a server. */
function savedInvite(): string {
  if (typeof window === "undefined") return "";
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get("invite");
  if (fromLink) sessionStorage.setItem(INVITE_KEY, fromLink);
  return fromLink ?? sessionStorage.getItem(INVITE_KEY) ?? "";
}

export function InviteForm({ onDone }: { onDone: () => void }) {
  const { supabase } = useSupabase();
  const [code, setCode] = useState(savedInvite);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("portal_accept_invite", { p_code: code });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    sessionStorage.removeItem(INVITE_KEY);
    window.history.replaceState(null, "", window.location.pathname);
    setCode("");
    toast.success(`You are connected to ${data as string}.`);
    onDone();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label htmlFor="invite-code">Invite code</Label>
        <Input id="invite-code" required autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy}>
        {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} Connect my account
      </Button>
    </form>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-xl border border-border bg-card p-6 sm:p-8">
      <h2 className="text-xl font-bold text-foreground">{title}</h2>
      {children}
    </div>
  );
}

export function PortalGate({ children }: { children: React.ReactNode }) {
  const { supabase } = useSupabase();
  const { user, isLoading } = useAuth();
  const pathname = usePathname().replace(/\/$/, "");
  const userId = user?.id ?? null;
  const [loaded, setLoaded] = useState<{ userId: string; clients: PortalClient[]; error: string | null } | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => { savedInvite(); }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      const { data, error } = await supabase.rpc("portal_my_clients");
      if (active) setLoaded({ userId, clients: (data ?? []) as PortalClient[], error: error?.message ?? null });
    })();
    return () => { active = false; };
  }, [supabase, userId, version]);

  const mine = loaded && loaded.userId === userId ? loaded : null;
  const client = mine?.clients.find((c) => c.id === clientId) ?? mine?.clients[0] ?? null;

  let body: React.ReactNode;
  if (isLoading || (userId && !mine)) {
    body = <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  } else if (!userId) {
    body = (
      <Panel title="Sign in to your advertiser account">
        <p className="text-sm text-muted-foreground">
          See when your spots aired, send us your next campaign, upload commercials and print invoices.
          If the station sent you an invite link, sign in or create a login first, then open the link again.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/login?next=/advertise/portal">Sign in</Link></Button>
          <Button asChild variant="outline"><Link href="/register">Create a login</Link></Button>
        </div>
        <p className="text-sm text-muted-foreground">
          New to WCCG? <Link href="/advertise#inquiry" className="text-foreground underline">Ask us about advertising</Link>.
        </p>
      </Panel>
    );
  } else if (mine?.error) {
    body = (
      <Panel title="We could not open your account">
        <p className="text-sm text-muted-foreground">Please try again in a moment. If it keeps happening, call the station.</p>
        <Button onClick={reload}>Try again</Button>
      </Panel>
    );
  } else if (!client) {
    body = (
      <Panel title="Connect your business">
        <p className="text-sm text-muted-foreground">
          Enter the invite code from your WCCG account rep. It ties this login to your business, so only you can see your account.
        </p>
        <InviteForm onDone={reload} />
        <p className="text-sm text-muted-foreground">
          No code? <Link href="/advertise#inquiry" className="text-foreground underline">Send us a message</Link> and we will set you up.
        </p>
      </Panel>
    );
  } else {
    body = (
      <PortalContext.Provider value={{ client, userId, reload }}>
        <nav aria-label="Advertiser account" className="print:hidden flex gap-1 overflow-x-auto border-b border-border">
          {TABS.map((t) => (
            <Link
              key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${pathname === t.href ? "border-[#74ddc7] text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        {/* Start each page fresh when the account changes. */}
        <div key={client.id}>{children}</div>
      </PortalContext.Provider>
    );
  }

  return (
    <div className="space-y-6">
      <header className="print:hidden flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">WCCG 104.5 FM advertisers</p>
          <h1 className="text-3xl font-bold text-foreground">{client ? client.name : "Advertiser portal"}</h1>
        </div>
        {client && mine && mine.clients.length > 1 && (
          <label className="text-sm text-muted-foreground">
            Account{" "}
            <select
              value={client.id} onChange={(e) => setClientId(e.target.value)}
              className="ml-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              {mine.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </header>
      {body}
    </div>
  );
}
