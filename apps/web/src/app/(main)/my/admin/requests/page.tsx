"use client";

/** Staff: what listeners asked for. Reads and marks `song_requests` (staff-only by RLS). */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SongArt } from "@/components/requests/song-art";
import { createClient } from "@/lib/supabase/client";

type Status = "new" | "played" | "hidden";

interface Row {
  id: string;
  track_id: number | null;
  title: string;
  artist: string;
  album_art: string | null;
  requester_name: string | null;
  note: string | null;
  status: Status;
  created_at: string;
}

const TABS: { status: Status; label: string }[] = [
  { status: "new", label: "Waiting" },
  { status: "played", label: "Played" },
  { status: "hidden", label: "Hidden" },
];

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });

export default function SongRequestsAdminPage() {
  const [tab, setTab] = useState<Status>("new");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async (status: Status) => {
    const { data, error: failed } = await createClient()
      .from("song_requests")
      .select("id,track_id,title,artist,album_art,requester_name,note,status,created_at")
      .eq("status", status)
      .order("created_at", { ascending: false })
      .limit(200);
    setError(failed ? `Requests didn't load: ${failed.message}` : "");
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void load(tab), 0);
    const timer = setInterval(() => void load(tab), 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [tab, load]);

  async function mark(row: Row, status: Status) {
    const { error: failed } = await createClient()
      .from("song_requests").update({ status }).eq("id", row.id).select("id").single();
    if (failed) {
      setError(`That didn't save: ${failed.message}`);
      return;
    }
    setError("");
    setRows((prev) => prev?.filter((r) => r.id !== row.id) ?? null);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Song requests</h1>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          Everything listeners send from the website. Names and shout-outs are only shown here.
          Hiding a request also takes it off the public list.
        </p>
      </header>
      <div className="flex gap-2">
        {TABS.map((t) => (
          <Button
            key={t.status}
            size="sm"
            variant={tab === t.status ? "default" : "outline"}
            aria-pressed={tab === t.status}
            onClick={() => {
              setRows(null);
              setTab(t.status);
            }}
          >
            {t.label}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      {rows === null && <p className="text-sm text-muted-foreground">Loading…</p>}
      {rows?.length === 0 && !error && <p className="text-sm text-muted-foreground">Nothing here.</p>}
      <ul className="divide-y divide-border">
        {rows?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-4 py-3">
            <SongArt src={r.album_art} className="h-14 w-14" />
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm text-muted-foreground">
                {r.artist}
                {r.track_id === null && " (typed in, so it isn't on the public list)"}
              </p>
              <p className="mt-1 text-sm">
                {r.requester_name ?? "No name"}, {when(r.created_at)}
                {r.note && <span className="mt-1 block">&ldquo;{r.note}&rdquo;</span>}
              </p>
            </div>
            <div className="flex gap-2">
              {r.status !== "played" && <Button size="sm" onClick={() => mark(r, "played")}>Mark played</Button>}
              {r.status !== "hidden" && <Button size="sm" variant="outline" onClick={() => mark(r, "hidden")}>Hide</Button>}
              {r.status !== "new" && <Button size="sm" variant="outline" onClick={() => mark(r, "new")}>Put back</Button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
