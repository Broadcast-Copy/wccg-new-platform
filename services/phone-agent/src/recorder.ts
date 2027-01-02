// Records one message from the caller's audio and decides when they are finished.

export const SAMPLE_RATE = 16_000;
const SPEECH_LEVEL = 400; // RMS of 16-bit audio; phone line hiss sits well below this
const PAUSE_SECS = 4; // quiet this long after speaking = done
const NO_SPEECH_SECS = 8; // nothing said at all = give up

export type StopReason = "pause" | "silent" | "limit" | "key" | "hangup";
export interface Recording { reason: StopReason; seconds: number; wav: Uint8Array }

export class Recorder {
  #active: { chunks: Int16Array[]; samples: number; quiet: number; spoke: boolean; limit: number; done: (r: Recording) => void } | null = null;

  /** Resolves when the caller stops, presses a key, hangs up or reaches the limit. */
  record(limitSecs: number): Promise<Recording> {
    this.stop("limit");
    return new Promise((done) => {
      this.#active = { chunks: [], samples: 0, quiet: 0, spoke: false, limit: limitSecs * SAMPLE_RATE, done };
    });
  }

  push(frame: Int16Array): void {
    const a = this.#active;
    if (!a || frame.length === 0) return;
    a.chunks.push(frame.slice());
    a.samples += frame.length;
    let sum = 0;
    for (const s of frame) sum += s * s;
    if (Math.sqrt(sum / frame.length) >= SPEECH_LEVEL) {
      a.spoke = true;
      a.quiet = 0;
    } else {
      a.quiet += frame.length;
    }
    if (a.samples >= a.limit) this.stop("limit");
    else if (a.spoke && a.quiet >= PAUSE_SECS * SAMPLE_RATE) this.stop("pause");
    else if (!a.spoke && a.quiet >= NO_SPEECH_SECS * SAMPLE_RATE) this.stop("silent");
  }

  stop(reason: StopReason): void {
    const a = this.#active;
    if (!a) return;
    this.#active = null;
    // A recording nobody spoke on is nothing to keep, however it ended.
    a.done(a.spoke
      ? { reason, seconds: a.samples / SAMPLE_RATE, wav: toWav(a.chunks, a.samples) }
      : { reason: reason === "hangup" ? "hangup" : "silent", seconds: 0, wav: new Uint8Array() });
  }
}

function toWav(chunks: Int16Array[], samples: number): Uint8Array {
  const out = new DataView(new ArrayBuffer(44 + samples * 2));
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF"); out.setUint32(4, 36 + samples * 2, true); ascii(8, "WAVEfmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, SAMPLE_RATE, true); out.setUint32(28, SAMPLE_RATE * 2, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  ascii(36, "data"); out.setUint32(40, samples * 2, true);
  let at = 44;
  for (const chunk of chunks) for (const s of chunk) { out.setInt16(at, s, true); at += 2; }
  return new Uint8Array(out.buffer);
}
