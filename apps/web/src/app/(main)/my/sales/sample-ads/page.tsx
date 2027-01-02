"use client";

/**
 * Sample ads — /my/sales/sample-ads
 *
 * Pick a client or lead, type a few true facts, and get a voiced radio spot
 * and a short vertical video to play on the sales call. Saved to the client's
 * record. Nothing is sent to anyone from here.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Mic, Save, Video, Wand2 } from "lucide-react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/lib/supabase/client";
import { getBasePath } from "@/lib/base-path";
import {
  ANGLES, buildScript, captionsFor, estimateSeconds, plainSite, sampleFileName, speakable,
  type SampleAngle, type SampleFacts, type SampleLength,
} from "@/lib/sample-ad";
import { base64ToBuffer, decodeAudio, encodeWav, longestRead, mixSpot, recordVideo, type Mix } from "@/lib/sample-ad-media";

interface Client { id: string; name: string; status: string; contact_phone: string | null; website: string | null }
interface Made { mix: Mix; script: string; length: SampleLength; audio: Blob; audioUrl: string; video: Blob | null; videoUrl: string | null }

// The voices chosen for the station. Keys match the sample-ad-voice function.
const VOICES = [
  { id: "nelle", label: "Nelle, younger woman" },
  { id: "jt", label: "JT, younger man" },
  { id: "dan", label: "Dan, younger man, Southern" },
  { id: "tpt", label: "TPT, man" },
  { id: "mia", label: "Mia, woman" },
];
// Each bed is a finished 15 or 30 with its own ending: /commercial-beds/<id>-<length>.mp3
const BEDS = [
  { id: "bounce", label: "Bounce" }, { id: "cookout", label: "Cookout" }, { id: "", label: "No music" },
];
const EMPTY: SampleFacts = { business: "", sells: "", detail: "", offer: "", where: "", phone: "", website: "" };
const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#74ddc7]/40";

export default function SampleAdsPage() {
  const [supabase] = useState(() => createClient());
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState("");
  const [facts, setFacts] = useState<SampleFacts>(EMPTY);
  const [angle, setAngle] = useState<SampleAngle>("question");
  const [length, setLength] = useState<SampleLength>(30);
  const [script, setScript] = useState("");
  const [voice, setVoice] = useState(VOICES[0].id);
  const [bed, setBed] = useState("bounce");
  const [color, setColor] = useState("#74ddc7");
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const urlFor = (b: Blob) => { const u = URL.createObjectURL(b); urls.current.push(u); return u; };

  const pick = (c: Client | undefined) => {
    setClientId(c?.id ?? "");
    setFacts(c ? { ...EMPTY, business: c.name, phone: c.contact_phone ?? "", website: plainSite(c.website ?? "") } : EMPTY);
    setScript(""); setMade(null); setSaved(null); setError(null);
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error: err } = await supabase
        .from("crm_clients").select("id,name,status,contact_phone,website").neq("status", "archived").order("name");
      if (!active) return;
      if (err) { setError("The client list did not load. Refresh the page to try again."); return; }
      const rows = (data ?? []) as Client[];
      setClients(rows);
      const wanted = new URLSearchParams(window.location.search).get("client");
      const found = wanted ? rows.find((r) => r.id === wanted) : undefined;
      if (found) pick(found);
    })();
    return () => { active = false; };
  }, [supabase]);

  const set = (k: keyof SampleFacts) => (v: string) => setFacts((f) => ({ ...f, [k]: v }));
  const seconds = useMemo(() => estimateSeconds(script), [script]);
  const canWrite = !!facts.business.trim() && !!facts.sells.trim();

  const writeScript = () => { setScript(buildScript(facts, angle, length)); setMade(null); setSaved(null); setError(null); };

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label); setError(null);
    try { await job(); } catch (e) { setError((e as Error).message || "Something went wrong. Try again."); } finally { setBusy(null); }
  };

  const readScript = async (speed: number): Promise<AudioBuffer> => {
    const { data, error: err } = await supabase.functions.invoke<{ audio_b64?: string; error?: string }>("sample-ad-voice", {
      body: { text: speakable(script), voice, speed },
    });
    if (err || !data?.audio_b64) {
      const said = err instanceof FunctionsHttpError ? ((await err.context.json().catch(() => null)) as { error?: string } | null)?.error : null;
      throw new Error(said || "The voice could not be made. Wait a minute and try again.");
    }
    return decodeAudio(base64ToBuffer(data.audio_b64));
  };

  const makeSpot = () => run("Recording the voice…", async () => {
    setSaved(null); setMade(null);
    const room = longestRead(length);
    let read = await readScript(1);
    if (read.duration > room) {
      // Up to 15% faster still sounds natural. Past that, the script is too long.
      const faster = Math.ceil((read.duration / room - 1) * 100) + 1;
      if (faster > 15) throw new Error(`This script runs ${Math.round(read.duration)} seconds. Shorten it to fit ${length}.`);
      setBusy("Tightening the read to fit…");
      read = await readScript(1 + faster / 100);
      if (read.duration > room) throw new Error(`This script is a little too long. Shorten it to fit ${length}.`);
    }
    setBusy("Mixing with music…");
    let music: AudioBuffer | null = null;
    if (bed) {
      const res = await fetch(`${getBasePath()}/commercial-beds/${bed}-${length}.mp3`);
      if (!res.ok) throw new Error("The music did not load. Try again, or choose No music.");
      music = await decodeAudio(await res.arrayBuffer());
    }
    const mix = await mixSpot(read, music, length);
    const audio = encodeWav(mix.audio);
    setMade({ mix, script, length, audio, audioUrl: urlFor(audio), video: null, videoUrl: null });
  });

  const makeVideo = () => made && run("Recording the video, 0%", async () => {
    setSaved(null);
    const caps = captionsFor(made.script, made.mix.voiceStart, made.mix.voiceDuration, facts.business);
    const video = await recordVideo(made.mix.audio, caps,
      { business: facts.business.trim(), phone: facts.phone.trim(), website: plainSite(facts.website), color, photo },
      (p) => setBusy(`Recording the video, ${Math.round(p * 100)}%`));
    setMade({ ...made, video, videoUrl: urlFor(video) });
  });

  const save = () => made && clientId && run("Saving to the client…", async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const files = [
      { blob: made.audio, kind: "audio", ext: "wav" },
      ...(made.video ? [{ blob: made.video, kind: "video", ext: extOf(made.video) }] : []),
    ];
    const paths: string[] = [];
    const undo = async () => { if (paths.length) await supabase.storage.from("crm-assets").remove(paths); };
    const rows = [];
    for (const f of files) {
      const name = sampleFileName(facts.business, new Date(), made.length, f.ext);
      // Outside the client's own folder, so a client signed in to the
      // advertiser portal cannot open a sample before sales shows it.
      const path = `samples/${clientId}/${Date.now()}-${name}`;
      const { error: upErr } = await supabase.storage.from("crm-assets").upload(path, f.blob, { contentType: f.blob.type });
      if (upErr) { await undo(); throw new Error("The files did not save. Try again."); }
      paths.push(path);
      rows.push({ client_id: clientId, name, kind: f.kind, storage_path: path, size_bytes: f.blob.size, uploaded_by: user?.id, notes: `Sample ad script: ${made.script}` });
    }
    const { error: rowErr } = await supabase.from("client_assets").insert(rows);
    if (rowErr) { await undo(); throw new Error("The files did not save to this client. Your account may not have permission to edit clients."); }
    setSaved(`Saved to ${clients.find((c) => c.id === clientId)?.name ?? "the client"}, under Assets.`);
  });

  const choosePhoto = (file: File | undefined) => {
    setMade((m) => (m ? { ...m, video: null, videoUrl: null } : m));
    if (!file) { setPhoto(null); return; }
    const img = new Image();
    img.onload = () => setPhoto(img);
    img.onerror = () => setError("That picture could not be opened. Try a JPG or PNG.");
    img.src = urlFor(file);
  };

  const fileName = (ext: string) => sampleFileName(facts.business, new Date(), made?.length ?? length, ext);

  const alert = error && <div role="alert" className="rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{error}</div>;

  return (
    <div className="space-y-6 py-6">
      <header>
        <h1 className="text-3xl font-black tracking-tight text-foreground md:text-4xl">Sample ads</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Make a radio spot and a short video to play on a sales call. Nothing is sent to the business from this page.
        </p>
      </header>

      {!clients.length && alert}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <fieldset disabled={!!busy} className="min-w-0 space-y-6">
          <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">1. The business</h2>
            <div>
              <Label htmlFor="client" className="mb-1">Client or lead</Label>
              <select id="client" value={clientId} onChange={(e) => pick(clients.find((c) => c.id === e.target.value))} className={inputClass}>
                <option value="">Not in the client list</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status === "lead" ? " (lead)" : ""}</option>)}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="business" label="Business name as it should be said" value={facts.business} onChange={set("business")} />
              <Field id="sells" label="What they sell" value={facts.sells} onChange={set("sells")} hint="fresh barbecue plates and catering" />
              <Field id="detail" label="One true thing about them" value={facts.detail} onChange={set("detail")} hint="Everything is smoked on site" />
              <Field id="offer" label="Current offer, if any" value={facts.offer} onChange={set("offer")} hint="Kids eat free on Tuesdays" />
              <Field id="where" label="Where they are" value={facts.where} onChange={set("where")} hint="on Murchison Road" />
              <Field id="phone" label="Phone" value={facts.phone} onChange={set("phone")} />
              <Field id="website" label="Website" value={facts.website} onChange={set("website")} />
            </div>
            <p className="text-xs text-muted-foreground">Use only facts from the business or its own website. Leave a box empty if you are not sure.</p>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">2. The script</h2>
            <div className="flex flex-wrap items-end gap-3">
              <Choice id="angle" label="Style" value={angle} onChange={(v) => setAngle(v as SampleAngle)} options={ANGLES} />
              <Choice id="length" label="Length" value={String(length)} onChange={(v) => { setLength(Number(v) as SampleLength); setMade(null); }}
                options={[{ id: "30", label: "30 seconds" }, { id: "15", label: "15 seconds" }]} />
              <Button type="button" onClick={writeScript} disabled={!canWrite} variant={script ? "outline" : "default"}>
                <Wand2 className="mr-1.5 h-4 w-4" /> {script ? "Rewrite script" : "Write script"}
              </Button>
            </div>
            <div>
              <Label htmlFor="script" className="mb-1">Script</Label>
              <Textarea id="script" rows={6} maxLength={800} value={script} onChange={(e) => { setScript(e.target.value); setMade(null); setSaved(null); }}
                placeholder="Fill in the business name and what they sell, then choose Write script. You can edit every word." />
              {script && <p className="mt-1 text-xs text-muted-foreground">About {Math.round(seconds)} seconds when read. {seconds > longestRead(length) * 1.1 ? `That may be too long for ${length}.` : `Music fills the rest of the ${length}.`}</p>}
            </div>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">3. Sound and look</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice id="voice" label="Voice" value={voice} onChange={(v) => { setVoice(v); setMade(null); }} options={VOICES} />
              <Choice id="bed" label="Music" value={bed} onChange={(v) => { setBed(v); setMade(null); }} options={BEDS} />
              <div>
                <Label htmlFor="photo" className="mb-1">Video background photo, optional</Label>
                <input id="photo" type="file" accept="image/*" onChange={(e) => choosePhoto(e.target.files?.[0])} className="w-full text-sm" />
              </div>
              <div>
                <Label htmlFor="color" className="mb-1">Business color</Label>
                <input id="color" type="color" value={color} className="h-9 w-16 rounded border border-border bg-background"
                  onChange={(e) => { setColor(e.target.value); setMade((m) => (m ? { ...m, video: null, videoUrl: null } : m)); }} />
              </div>
            </div>
          </section>
        </fieldset>

        <section className="h-fit space-y-4 rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-6">
          <h2 className="font-bold">4. The sample</h2>
          <Button type="button" onClick={makeSpot} disabled={!!busy || !script.trim()} className="w-full">
            <Mic className="mr-1.5 h-4 w-4" /> {made ? "Make the radio spot again" : "Make the radio spot"}
          </Button>
          {!!clients.length && alert}
          <p aria-live="polite" className="text-sm text-muted-foreground empty:hidden">
            {busy ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {busy}</span> : saved}
          </p>
          {made && (
            <>
              <audio controls src={made.audioUrl} className="w-full" />
              <DownloadLink href={made.audioUrl} name={fileName("wav")} label="Download the spot" />
              <Button type="button" variant="outline" onClick={makeVideo} disabled={!!busy} className="w-full">
                <Video className="mr-1.5 h-4 w-4" /> {made.video ? "Make the video again" : "Make the video"}
              </Button>
              {!made.video && <p className="text-xs text-muted-foreground">Takes {made.length} seconds. Keep this tab showing until it finishes.</p>}
              {made.video && made.videoUrl && (
                <>
                  <video controls playsInline src={made.videoUrl} className="mx-auto aspect-[9/16] max-h-[480px] rounded-xl bg-black" />
                  <DownloadLink href={made.videoUrl} name={fileName(extOf(made.video))} label="Download the video" />
                </>
              )}
              <Button type="button" onClick={save} disabled={!!busy || !clientId || !!saved} className="w-full">
                <Save className="mr-1.5 h-4 w-4" /> {saved ? "Saved" : "Save to this client"}
              </Button>
              {!clientId && <p className="text-xs text-muted-foreground">Add the business in CRM first if you want to save this to a client.</p>}
              <p className="text-xs text-muted-foreground">This is a sample. Get the business&apos;s approval and produce a final spot before anything airs or is posted.</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const extOf = (b: Blob) => (b.type.includes("mp4") ? "mp4" : "webm");

function DownloadLink({ href, name, label }: { href: string; name: string; label: string }) {
  return <a href={href} download={name} className="inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4"><Download className="h-4 w-4" /> {label}</a>;
}

function Field({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  return (
    <div>
      <Label htmlFor={id} className="mb-1">{label}</Label>
      <input id={id} value={value} maxLength={160} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      {hint && <p className="mt-1 text-xs text-muted-foreground">Example: {hint}</p>}
    </div>
  );
}

function Choice({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[] }) {
  return (
    <div>
      <Label htmlFor={id} className="mb-1">{label}</Label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </div>
  );
}
