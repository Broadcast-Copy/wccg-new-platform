/**
 * Sample ads for sales calls: the sound and picture.
 * Everything is mixed and drawn in the browser; only the script text leaves it.
 */
import type { Caption } from "@/lib/sample-ad";

const SR = 44100;
const LEAD_IN = 1.25; // music alone before the voice
const TAIL = 1.2; // room for the closing hit after the voice
export const VIDEO_W = 720;
export const VIDEO_H = 1280;

export async function decodeAudio(data: ArrayBuffer): Promise<AudioBuffer> {
  // An offline context decodes without opening the sound card.
  return new OfflineAudioContext(2, 1, SR).decodeAudioData(data);
}

export function base64ToBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export interface Mix {
  audio: AudioBuffer;
  voiceStart: number;
  voiceDuration: number;
}

/** Longest read that still fits a spot of this length. */
export function longestRead(length: number): number {
  return length - LEAD_IN - TAIL;
}

/** Gain that brings the sounding parts of a clip to `target` RMS. */
function levelTo(buffer: AudioBuffer, target: number): number {
  const x = buffer.getChannelData(0);
  const win = Math.round(buffer.sampleRate * 0.05);
  const loud: number[] = [];
  for (let i = 0; i + win <= x.length; i += win) {
    let sum = 0;
    for (let j = i; j < i + win; j++) sum += x[j] * x[j];
    if (sum / win > 1e-5) loud.push(sum / win); // leave pauses out
  }
  if (!loud.length) return 1;
  return Math.min(8, target / Math.sqrt(loud.reduce((a, b) => a + b, 0) / loud.length));
}

/** Voice over a finished music bed that ducks under it. Always exactly `length` seconds. */
export async function mixSpot(voice: AudioBuffer, bed: AudioBuffer | null, length: number): Promise<Mix> {
  const voiceEnd = LEAD_IN + voice.duration;
  const ctx = new OfflineAudioContext(2, Math.round(length * SR), SR);

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  // The browser's compressor adds its own make-up gain, so leave headroom after it.
  const out = ctx.createGain();
  out.gain.value = 0.8;
  limiter.connect(out).connect(ctx.destination);

  // Announcer chain: level, clear out rumble, add presence, even it out.
  const v = ctx.createBufferSource();
  v.buffer = voice;
  const level = ctx.createGain();
  level.gain.value = levelTo(voice, 0.14);
  const rumble = ctx.createBiquadFilter();
  rumble.type = "highpass";
  rumble.frequency.value = 70;
  const presence = ctx.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = 4200;
  presence.Q.value = 1;
  presence.gain.value = 2.5;
  const even = ctx.createDynamicsCompressor();
  even.threshold.value = -22;
  even.ratio.value = 3.5;
  even.attack.value = 0.005;
  even.release.value = 0.09;
  v.connect(level).connect(rumble).connect(presence).connect(even).connect(limiter);
  v.start(LEAD_IN);

  if (bed) {
    const m = ctx.createBufferSource();
    m.buffer = bed;
    const g = ctx.createGain();
    const full = 0.85, under = 0.3;
    g.gain.setValueAtTime(full, 0);
    g.gain.setValueAtTime(full, LEAD_IN - 0.25);
    g.gain.linearRampToValueAtTime(under, LEAD_IN);
    g.gain.setValueAtTime(under, voiceEnd);
    g.gain.linearRampToValueAtTime(full, voiceEnd + 0.2);
    m.connect(g).connect(limiter);
    m.start(0);
  }
  return { audio: await ctx.startRendering(), voiceStart: LEAD_IN, voiceDuration: voice.duration };
}

/** 16-bit PCM WAV. */
export function encodeWav(buffer: AudioBuffer): Blob {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const block = channels.length * 2;
  const size = buffer.length * block;
  const view = new DataView(new ArrayBuffer(44 + size));
  const text = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  text(0, "RIFF"); view.setUint32(4, 36 + size, true); text(8, "WAVE"); text(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels.length, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * block, true);
  view.setUint16(32, block, true); view.setUint16(34, 16, true); text(36, "data"); view.setUint32(40, size, true);
  let off = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (const ch of channels) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

export interface VideoLook {
  business: string;
  phone: string;
  website: string;
  color: string;
  photo: HTMLImageElement | null;
}

const FONT = "system-ui, -apple-system, 'Segoe UI', Arial, sans-serif";

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > max) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draw centered text, shrinking until it fits the width and line count. */
function block(ctx: CanvasRenderingContext2D, text: string, cy: number, size: number, maxLines: number, weight = 800) {
  const max = VIDEO_W - 112;
  let lines: string[] = [];
  let px = size;
  for (; px >= 22; px -= 2) {
    ctx.font = `${weight} ${px}px ${FONT}`;
    lines = wrap(ctx, text, max);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= max)) break;
  }
  const lh = px * 1.18;
  lines.forEach((l, i) => ctx.fillText(l, VIDEO_W / 2, cy + (i - (lines.length - 1) / 2) * lh));
}

export function drawFrame(ctx: CanvasRenderingContext2D, t: number, total: number, captions: Caption[], look: VideoLook) {
  ctx.save();
  ctx.fillStyle = "#0a0a0f";
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  if (look.photo) {
    const { naturalWidth: w, naturalHeight: h } = look.photo;
    const s = Math.max(VIDEO_W / w, VIDEO_H / h) * (1 + 0.08 * (t / total));
    ctx.drawImage(look.photo, (VIDEO_W - w * s) / 2, (VIDEO_H - h * s) / 2, w * s, h * s);
    ctx.fillStyle = "rgba(10,10,15,0.62)";
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
  } else {
    const g = ctx.createRadialGradient(VIDEO_W / 2, 420, 40, VIDEO_W / 2, 420, 900);
    g.addColorStop(0, look.color);
    g.addColorStop(1, "#0a0a0f");
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  const last = captions[captions.length - 1];
  const contact = [look.phone, look.website].filter(Boolean);

  if (last && t >= last.end) {
    // End card
    block(ctx, look.business, 520, 76, 3);
    ctx.fillStyle = look.color;
    ctx.fillRect(VIDEO_W / 2 - 60, 660, 120, 8);
    ctx.fillStyle = "#ffffff";
    contact.forEach((c, i) => block(ctx, c, 750 + i * 80, 50, 1, 700));
  } else {
    block(ctx, look.business, 200, 44, 2, 700);
    ctx.fillStyle = look.color;
    ctx.fillRect(VIDEO_W / 2 - 40, 268, 80, 6);
    const now = captions.find((c) => t >= c.start && t < c.end);
    if (now) {
      ctx.globalAlpha = Math.min(1, (t - now.start) / 0.12);
      ctx.fillStyle = "#ffffff";
      block(ctx, now.text, 640, 72, 4);
      ctx.globalAlpha = 1;
    }
  }

  // Always on screen, so a copy that gets passed around is still marked.
  ctx.fillStyle = "rgba(10,10,15,0.72)";
  ctx.fillRect(0, VIDEO_H - 128, VIDEO_W, 128);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText("SAMPLE AD, NOT YET APPROVED", VIDEO_W / 2, VIDEO_H - 82);
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText("Made for you by WCCG 104.5 FM", VIDEO_W / 2, VIDEO_H - 44);
  ctx.restore();
}

function videoType(): string {
  const wanted = [
    "video/mp4;codecs=avc1.4D401F,mp4a.40.2",
    "video/mp4;codecs=avc1.4D401F,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ];
  const ok = typeof MediaRecorder === "undefined" ? undefined : wanted.find((t) => MediaRecorder.isTypeSupported(t));
  if (!ok) throw new Error("This browser can't make video. Use Chrome or Edge on a computer.");
  return ok;
}

/**
 * Record the video in real time (a 30 second ad takes 30 seconds). Browsers
 * pause drawing in a hidden tab, so leaving the tab stops with a clear message
 * instead of saving a frozen video.
 */
export async function recordVideo(
  audio: AudioBuffer, captions: Caption[], look: VideoLook, onProgress: (share: number) => void,
): Promise<Blob> {
  const type = videoType();
  const canvas = document.createElement("canvas");
  canvas.width = VIDEO_W;
  canvas.height = VIDEO_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the video.");
  const total = audio.duration;
  drawFrame(ctx, 0, total, captions, look);

  const audioCtx = new AudioContext();
  let timer: number | undefined;
  let onHide: (() => void) | undefined;
  const stream = canvas.captureStream(30);
  try {
    await audioCtx.resume();
    const out = audioCtx.createMediaStreamDestination();
    const src = audioCtx.createBufferSource();
    src.buffer = audio;
    src.connect(out);
    out.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));

    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000, audioBitsPerSecond: 160_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

    await new Promise<void>((resolve, reject) => {
      let failed = false;
      const fail = (msg: string) => { failed = true; if (rec.state !== "inactive") rec.stop(); reject(new Error(msg)); };
      onHide = () => { if (document.hidden) fail("The video stopped because this tab was hidden. Keep it open and try again."); };
      document.addEventListener("visibilitychange", onHide);
      rec.onerror = () => fail("The video could not be recorded. Try again.");
      rec.onstop = () => { if (!failed) resolve(); };
      rec.start(1000);
      const t0 = audioCtx.currentTime;
      src.start();
      timer = window.setInterval(() => {
        const t = audioCtx.currentTime - t0;
        drawFrame(ctx, Math.min(t, total), total, captions, look);
        onProgress(Math.min(1, t / total));
        if (t >= total && rec.state === "recording") rec.stop();
      }, 1000 / 30);
    });
    return new Blob(chunks, { type: type.split(";")[0] });
  } finally {
    if (timer !== undefined) window.clearInterval(timer);
    if (onHide) document.removeEventListener("visibilitychange", onHide);
    stream.getTracks().forEach((tr) => tr.stop());
    await audioCtx.close();
  }
}
