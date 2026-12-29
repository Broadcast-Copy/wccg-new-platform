/**
 * Sample ads for sales calls: the words.
 *
 * Scripts are assembled only from facts a person typed in. Nothing here looks
 * up or invents a claim about a business, so a sample never promises something
 * the business has not said itself.
 */

export type SampleLength = 15 | 30;
export type SampleAngle = "question" | "neighbor" | "direct";

export interface SampleFacts {
  business: string;
  /** What they sell, as a phrase: "fresh barbecue plates and catering". */
  sells: string;
  /** One true thing worth saying, as a sentence. Optional. */
  detail: string;
  /** A current offer, as a sentence. Optional. */
  offer: string;
  /** Street or neighborhood: "on Murchison Road". Optional. */
  where: string;
  phone: string;
  website: string;
}

export const ANGLES: { id: SampleAngle; label: string }[] = [
  { id: "question", label: "Ask a question" },
  { id: "neighbor", label: "Local and friendly" },
  { id: "direct", label: "Straight to the point" },
];

const PHONE = /(?:\+?1[-.\s]?)?\(?(\d{3})\)?[-.\s]?(\d{3})[-.\s]?(\d{4})\b/g;
const SITE = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|edu|gov|biz|info|shop|store|church|us|co))\b(?:\/\S*)?/gi;

/** "https://www.acme.com/menu/" -> "acme.com" */
export function plainSite(raw: string): string {
  return raw.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[/?#].*$/, "");
}

function sentence(raw: string): string {
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return "";
  const capped = s[0].toUpperCase() + s.slice(1);
  return /[.!?]$/.test(capped) ? capped : `${capped}.`;
}

function phrase(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").replace(/[.!?,;]+$/, "");
}

function callToAction(f: SampleFacts): string {
  const phone = f.phone.trim();
  const site = plainSite(f.website);
  if (phone && site) return `Call ${phone}, or visit ${site}.`;
  if (phone) return `Call ${phone}.`;
  if (site) return `Visit ${site}.`;
  return "";
}

export function buildScript(f: SampleFacts, angle: SampleAngle, length: SampleLength): string {
  const name = phrase(f.business);
  const sells = phrase(f.sells);
  const where = phrase(f.where);
  const long = length === 30;

  const open = {
    question: `Looking for ${sells}? Then it's time to meet ${name}.`,
    neighbor: `Hey Fayetteville, say hello to your neighbors at ${name}. They're here for ${sells}.`,
    direct: `${name}. That's the name to remember for ${sells}.`,
  }[angle];

  const close = {
    question: `${name}. Now you know where to go.`,
    neighbor: `${name}. Right here at home.`,
    direct: `Remember the name: ${name}.`,
  }[angle];

  const parts = [
    open,
    long ? sentence(f.detail) : "",
    sentence(f.offer) || (long ? "" : sentence(f.detail)),
    where && long ? `Find them ${where}.` : "",
    callToAction(f),
    long ? close : "",
  ];
  return parts.filter(Boolean).join(" ");
}

/** What the voice should read: phone digits one at a time, "acme dot com". */
export function speakable(script: string): string {
  const digits = (s: string) => s.split("").join(" ");
  return script
    .replace(PHONE, (_m, a: string, b: string, c: string) => `${digits(a)}, ${digits(b)}, ${digits(c)}`)
    .replace(SITE, (_m, host: string) => host.replace(/\./g, " dot "))
    .replace(/\bWCCG\b/g, "W-C-C-G");
}

/** Rough read time at a normal announcer pace, before the voice is made. */
export function estimateSeconds(script: string): number {
  const words = speakable(script).split(/\s+/).filter(Boolean).length;
  return words / 2.7;
}

export interface Caption {
  text: string;
  start: number;
  end: number;
}

/**
 * Split the script into short on-screen lines and spread them over the read.
 * The voice service returns no word times, so each line gets a share of the
 * read equal to how long its words take to say.
 */
export function captionsFor(script: string, start: number, duration: number, business = ""): Caption[] {
  const name = business.trim().replace(/\s+/g, " ");
  const glue = (s: string) => s.replace(/ /g, "\u00a0");
  // Hold the business name and phone number together so neither is split
  // between two screens.
  let source = script.trim().replace(/\s+/g, " ").replace(PHONE, glue);
  if (name) source = source.split(name).join(glue(name));
  const lines: { text: string; weight: number }[] = [];
  // A full stop only ends a line when a space or the end follows it, so
  // "acme.com" stays whole.
  for (const s of source.split(/(?<=[.!?]) /)) {
    if (!s) continue;
    // Aim for even lines, so a sentence never ends on one stray word.
    const target = s.length / Math.ceil(s.length / 32);
    let buf = "";
    const flush = (last: boolean) => {
      if (!buf) return;
      const text = name ? buf.split(glue(name)).join(name) : buf;
      lines.push({ text, weight: speakable(text).length + (last ? 7 : 0) });
      buf = "";
    };
    for (const w of s.split(" ")) {
      const next = buf ? `${buf} ${w}` : w;
      // Break before this word when that lands closer to the target length.
      if (buf && next.length - target > target - buf.length) { flush(false); buf = w; } else buf = next;
    }
    flush(true);
  }
  const total = lines.reduce((n, l) => n + l.weight, 0) || 1;
  let t = start;
  return lines.map((l) => {
    const c = { text: l.text, start: t, end: t + (l.weight / total) * duration };
    t = c.end;
    return c;
  });
}

export function sampleFileName(business: string, date: Date, length: SampleLength, ext: string): string {
  const slug = business.trim().replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "business";
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return `SAMPLE-${slug}-${length}s-${day}.${ext}`;
}
