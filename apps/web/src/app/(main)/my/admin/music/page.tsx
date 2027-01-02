"use client";

/**
 * Songs artists sent: /my/admin/music
 *
 * Listen, answer, and connect a song to its cart in the music library. Connecting
 * is what makes plays show on the artist's page. Nothing here emails anyone.
 */

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useSupabase } from "@/components/providers/supabase-provider";
import { fetchCover, plural, shortDay, signFiles, type SongStatus } from "@/lib/artist-music";

interface Row {
  id: string; created_at: string; source: string; user_id: string | null; artist_name: string; song_title: string; email: string;
  phone: string | null; city: string | null; genre: string | null; version: string | null; music_link: string | null;
  audio_path: string | null; notes: string | null; status: SongStatus; already_airing: boolean; artist_note: string | null;
  artist_song_carts: { id: string; cart: number; starts_on: string; ends_on: string | null }[];
}
interface Found { cart: number; artist: string | null; title: string | null; plays: number; first_on: string; last_on: string }

const COLUMNS = "id,created_at,source,user_id,artist_name,song_title,email,phone,city,genre,version,music_link,audio_path,notes,status,already_airing,artist_note,artist_song_carts(id,cart,starts_on,ends_on)";
const LABEL: Record<SongStatus, string> = { new: "New", reviewed: "Heard", accepted: "Accepted", declined: "Not added" };
const isLink = (u: string | null): u is string => !!u && /^https?:\/\//i.test(u);

function CartFinder({ row, onDone }: { row: Row; onDone: () => void }) {
  const { supabase } = useSupabase();
  const [search, setSearch] = useState(row.song_title);
  const [found, setFound] = useState<Found[] | null>(null);
  const [from, setFrom] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("staff_find_cart", { p_search: search });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setFound((data ?? []) as Found[]);
  };
  const connect = async (f: Found, start: string) => {
    setBusy(true);
    const { error } = await supabase.rpc("staff_link_cart", { p_submission: row.id, p_cart: f.cart, p_from: start });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Connected to cart ${f.cart}`);
    onDone();
  };

  return (
    <div className="space-y-3">
      <form onSubmit={find} className="flex items-end gap-2">
        <div className="flex-1 space-y-1.5"><Label htmlFor={`find-${row.id}`}>Find it among songs that aired</Label><Input id={`find-${row.id}`} value={search} minLength={2} onChange={(e) => setSearch(e.target.value)} placeholder="Title, artist or cart number" /></div>
        <Button type="submit" variant="outline" disabled={busy}><Search className="mr-1.5 h-4 w-4" /> Find</Button>
      </form>
      {found?.length === 0 && <p className="text-sm text-muted-foreground">No aired song matches. It shows here the day after its first play.</p>}
      {!!found?.length && (
        <ul className="divide-y divide-border border-y border-border text-sm">
          {found.map((f) => {
            const key = `${f.cart}-${f.artist}-${f.title}`;
            const start = from[key] ?? f.first_on;
            return (
              <li key={key} className="flex flex-wrap items-end justify-between gap-3 py-2.5">
                <span className="text-foreground">{f.artist}, {f.title}<span className="block text-muted-foreground">Cart {f.cart}, {plural(f.plays, "play")}, {shortDay(f.first_on)} to {shortDay(f.last_on)}</span></span>
                <span className="flex items-end gap-2">
                  <label className="text-xs text-muted-foreground">Count from<Input type="date" value={start} onChange={(e) => setFrom({ ...from, [key]: e.target.value })} className="h-8 w-36" /></label>
                  <Button size="sm" disabled={busy || !start} onClick={() => void connect(f, start)}>Connect</Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SongRow({ row, audio, onDone }: { row: Row; audio?: string; onDone: () => void }) {
  const { supabase } = useSupabase();
  const [note, setNote] = useState(row.artist_note ?? "");
  const [busy, setBusy] = useState(false);

  const answer = async (status: SongStatus) => {
    setBusy(true);
    const { error } = await supabase.rpc("staff_answer_song", { p_submission: row.id, p_status: status, p_note: note });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(row.user_id ? "Saved. The artist can see it now." : "Saved. This artist has no login yet.");
    onDone();
  };
  const disconnect = async (id: string) => {
    const { error } = await supabase.rpc("staff_unlink_cart", { p_link: id });
    if (error) toast.error(error.message); else onDone();
  };

  return (
    <li className="grid gap-6 py-7 lg:grid-cols-2 lg:gap-10">
      <div className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold text-foreground">{row.song_title}</h2>
          <p className="text-muted-foreground">{row.artist_name}{row.city && `, ${row.city}`}</p>
        </div>
        {row.already_airing && <p className="text-sm font-medium text-foreground">The artist says WCCG already plays this song. Connect it on the right.</p>}
        {audio && <audio controls preload="none" src={audio} className="w-full" aria-label={`${row.song_title} by ${row.artist_name}`} />}
        {isLink(row.music_link) ? <a href={row.music_link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 break-all text-sm text-foreground underline">{row.music_link}<ExternalLink className="h-3.5 w-3.5 shrink-0" /></a> : row.music_link && <p className="text-sm">{row.music_link}</p>}
        {row.notes && <p className="max-w-prose whitespace-pre-wrap text-sm text-foreground">{row.notes}</p>}
        <p className="text-sm text-muted-foreground">
          {LABEL[row.status]}. Sent {shortDay(row.created_at.slice(0, 10))}{row.genre && `, ${row.genre}`}{row.version && `, ${row.version.toLowerCase()} version`}.
          {" "}<a href={`mailto:${row.email}`} className="underline">{row.email}</a>{row.phone && `, ${row.phone}`}
        </p>
      </div>
      <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor={`note-${row.id}`}>Answer the artist reads (optional)</Label>
          <Textarea id={`note-${row.id}`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => void answer("accepted")}>Accept</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void answer("reviewed")}>Mark as heard</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void answer("declined")}>Do not add</Button>
          </div>
        </div>
        {row.artist_song_carts.map((c) => (
          <p key={c.id} className="flex items-center justify-between gap-2 text-sm text-foreground">
            Connected to cart {c.cart} from {shortDay(c.starts_on)}{c.ends_on && ` to ${shortDay(c.ends_on)}`}
            <Button size="sm" variant="ghost" onClick={() => void disconnect(c.id)}><X className="mr-1 h-4 w-4" /> Disconnect</Button>
          </p>
        ))}
        {row.status !== "declined" && <CartFinder row={row} onDone={onDone} />}
      </div>
    </li>
  );
}

export default function AdminMusicPage() {
  const { supabase } = useSupabase();
  const [data, setData] = useState<{ rows: Row[]; files: Map<string, string>; through: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [list, cover] = await Promise.all([
        supabase.from("music_submissions").select(COLUMNS).order("created_at", { ascending: false }).limit(300),
        fetchCover(supabase).catch(() => null),
      ]);
      if (list.error) { if (active) setError(list.error.message); return; }
      const rows = (list.data ?? []) as Row[];
      const files = await signFiles(supabase, rows.map((r) => r.audio_path));
      if (active) { setError(null); setData({ rows, files, through: cover?.last_day ?? null }); }
    })();
    return () => { active = false; };
  }, [supabase, version]);

  if (error) return <p role="alert" className="py-10 text-foreground">We could not load the songs: {error}</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;

  const groups: { key: string; label: string; rows: Row[]; empty: string }[] = [
    { key: "new", label: "To answer", rows: data.rows.filter((r) => r.status === "new"), empty: "Every song has an answer." },
    { key: "add", label: "To connect", rows: data.rows.filter((r) => r.status === "accepted" && !r.artist_song_carts.length), empty: "Every accepted song is connected." },
    { key: "rest", label: "Done", rows: data.rows.filter((r) => r.status === "reviewed" || r.status === "declined" || (r.status === "accepted" && r.artist_song_carts.length > 0)), empty: "Nothing here yet." },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Songs from artists</h1>
        <p className="mt-1 text-muted-foreground">{data.through ? `Plays received through ${shortDay(data.through)}.` : "No plays received from the station yet, so songs cannot be connected."}</p>
      </div>
      <Tabs defaultValue="new">
        <TabsList>{groups.map((g) => <TabsTrigger key={g.key} value={g.key}>{g.label} ({g.rows.length})</TabsTrigger>)}</TabsList>
        {groups.map((g) => (
          <TabsContent key={g.key} value={g.key}>
            {g.rows.length === 0 ? <p className="py-10 text-muted-foreground">{g.empty}</p>
              : <ul className="divide-y divide-border">{g.rows.map((r) => <SongRow key={r.id} row={r} audio={data.files.get(r.audio_path ?? "")} onDone={reload} />)}</ul>}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
