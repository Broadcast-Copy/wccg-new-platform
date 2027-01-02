"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSupabase } from "@/components/providers/supabase-provider";

/** Sign in, or create a login, without leaving the client or agency portal.
 *  A new login only needs a name, email and password, and the confirmation
 *  email brings the person back to `path`. */
export function PortalLogin({ path, startNew }: { path: string; startNew: boolean }) {
  const { supabase } = useSupabase();
  const [isNew, setIsNew] = useState(startNew);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (!isNew) {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) toast.error(error.message);
        return; // the page reloads itself when the login changes
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(), password,
        options: { data: { display_name: name.trim(), user_type: "listener" }, emailRedirectTo: `${window.location.origin}${path}/` },
      });
      if (error) { toast.error(error.message); return; }
      // Supabase answers this way, with no error, when the email already has a login.
      if (data.user && data.user.identities?.length === 0) {
        setIsNew(false);
        toast.info("That email already has a login. Sign in with its password.");
        return;
      }
      if (!data.session) setSentTo(email.trim());
    } catch {
      toast.error("We could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <div role="status" className="space-y-3 text-sm">
        <p className="text-foreground">We sent a link to <strong>{sentTo}</strong>. Open it in this browser to finish, and you will come back here.</p>
        <p className="text-muted-foreground">Nothing after a few minutes? Check your spam folder, then call the station at (910) 484-4932.</p>
        <Button variant="outline" onClick={() => { setSentTo(null); setIsNew(false); }}>I confirmed my email, sign in</Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {isNew && (
        <div className="space-y-1.5"><Label htmlFor="pl-name">Your name</Label>
          <Input id="pl-name" required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></div>
      )}
      <div className="space-y-1.5"><Label htmlFor="pl-email">Email</Label>
        <Input id="pl-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div className="space-y-1.5">
        <div className="flex justify-between gap-3"><Label htmlFor="pl-password">Password</Label>
          {!isNew && <Link href="/forgot-password" className="text-xs text-muted-foreground underline">Forgot password?</Link>}</div>
        <Input id="pl-password" type="password" required minLength={isNew ? 8 : undefined} autoComplete={isNew ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        {isNew && <p className="text-xs text-muted-foreground">At least 8 characters.</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />} {isNew ? "Create my login" : "Sign in"}</Button>
        <button type="button" className="text-sm text-foreground underline" onClick={() => setIsNew(!isNew)}>{isNew ? "I already have a login" : "Create a login"}</button>
      </div>
    </form>
  );
}
