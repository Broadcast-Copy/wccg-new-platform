// Talks to the phone-message edge function, which files everything in the CRM.

export interface Department { id: string; name: string; transferNumber: string | null }
export type Kind = "voicemail" | "shoutout" | "commercial" | "song" | "unfinished";
export interface Message {
  kind: Kind;
  department?: string; askedFor?: string; callerName?: string; business?: string; email?: string;
  callerPhone?: string; summary?: string; transcript?: string; okToAir?: boolean; textConsent?: boolean;
}
export interface CallInfo { callId: string; line: "main" | "hotline"; callerPhone: string | null }
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

// Used when the CRM can't be reached, so a caller can still leave a message.
export const DEFAULT_DEPARTMENTS: Department[] = [
  { id: "sales", name: "Sales", transferNumber: null }, { id: "music", name: "Music", transferNumber: null },
  { id: "promotions", name: "Promotions", transferNumber: null }, { id: "front_desk", name: "Front Desk", transferNumber: null },
];

export class Crm {
  readonly info: CallInfo;
  readonly #url: string;
  readonly #key: string;
  readonly #fetch: Fetch;
  readonly #waitMs: number;
  readonly #count = new Map<Kind, number>();
  filed = 0;

  constructor(info: CallInfo, url: string, key: string, fetchFn: Fetch = fetch, waitMs = 1000) {
    this.info = info; this.#url = url; this.#key = key; this.#fetch = fetchFn; this.#waitMs = waitMs;
  }

  async #post(body: object, tries: number): Promise<Record<string, unknown>> {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await this.#fetch(this.#url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-phone-key": this.#key },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`CRM answered ${res.status}`);
        return (await res.json()) as Record<string, unknown>;
      } catch (e) {
        if (attempt >= tries) throw e;
        await new Promise((r) => setTimeout(r, this.#waitMs * attempt));
      }
    }
  }

  async departments(): Promise<Department[]> {
    try {
      const { departments } = await this.#post({ action: "departments" }, 1);
      if (Array.isArray(departments) && departments.length) return departments as Department[];
    } catch (e) {
      console.error("using the default departments:", e);
    }
    return DEFAULT_DEPARTMENTS;
  }

  async file(message: Message, audio?: { wav: Uint8Array; seconds: number }): Promise<{ texted: boolean }> {
    const nth = (this.#count.get(message.kind) ?? 0) + 1;
    this.#count.set(message.kind, nth);
    // Repeats are safe because the id comes from the call, except a text, which would go out twice.
    const result = await this.#post({
      ...this.info, ...message, callerPhone: message.callerPhone || this.info.callerPhone, nth,
      audioSeconds: audio?.seconds,
    }, message.kind === "song" ? 1 : 3);
    this.filed++;
    if (audio && typeof result.uploadUrl === "string") {
      const res = await this.#fetch(result.uploadUrl, {
        method: "PUT", headers: { "Content-Type": "audio/wav" }, body: audio.wav as BodyInit,
      });
      if (!res.ok) console.error(`recording not stored: ${res.status}`);
    }
    return { texted: result.texted === true };
  }
}
