// The four tabs of the site's contact page, plus the form on
// /creators/upload-music. Field names must match the `name` of each input in
// that form's page (a test checks this).
// A label ending in * is required.

interface FormSpec {
  title: string;
  /** Field that says who is writing, for the email subject. */
  who: string;
  email: string;
  fields: Record<string, string>;
}

export const FORMS = {
  general: {
    title: "Website message",
    who: "name",
    email: "email",
    fields: { name: "Name*", email: "Email*", subject: "Subject", message: "Message*" },
  },
  music: {
    title: "Music submission",
    who: "artist-name",
    email: "contact-email",
    fields: {
      "artist-name": "Artist*", "legal-name": "Legal name*", "contact-email": "Email*", phone: "Phone*",
      city: "City*", state: "State*", "social-links": "Links", "song-title": "Song*", genre: "Genre*",
      version: "Version", "song-desc": "Description", "music-link": "Music file*",
    },
  },
  "upload-music": {
    title: "Music submission",
    who: "artist-name",
    email: "contact-email",
    fields: {
      "artist-name": "Artist*", "contact-email": "Email*", phone: "Phone", "song-title": "Song*", genre: "Genre*",
      "music-link": "Music file*", "song-desc": "Description",
    },
  },
  advertiser: {
    title: "New advertising inquiry",
    who: "biz-name",
    email: "adv-email",
    fields: {
      "biz-name": "Business*", "contact-name": "Contact*", "adv-email": "Email*", "adv-phone": "Phone*",
      "ad-interest": "Interested in", budget: "Monthly budget", "ad-message": "Goals*",
    },
  },
  creator: {
    title: "Creator services request",
    who: "cr-name",
    email: "cr-email",
    fields: {
      "cr-name": "Name*", "cr-email": "Email*", "cr-phone": "Phone", "service-type": "Service*",
      "project-desc": "Project*", portfolio: "Portfolio",
    },
  },
} satisfies Record<string, FormSpec>;

export type FormId = keyof typeof FORMS;

export interface Submission {
  form: FormId;
  title: string;
  who: string;
  email: string;
  values: Record<string, string>;
  /** One "Label: value" line per filled-in field. */
  text: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isFormId = (v: unknown): v is FormId => typeof v === "string" && Object.hasOwn(FORMS, v);

/** Returns null for anything the page could not have sent. */
export function parseSubmission(input: unknown): Submission | null {
  if (!isRecord(input) || !isFormId(input.form) || !isRecord(input.fields)) return null;
  // Hidden on the page, so only a bot fills it in.
  if (input.fields["leave-blank"]) return null;

  const spec: FormSpec = FORMS[input.form];
  const values: Record<string, string> = {};
  const lines: string[] = [];
  for (const [name, label] of Object.entries(spec.fields)) {
    const raw = input.fields[name] ?? "";
    if (typeof raw !== "string") return null;
    const value = raw.trim();
    if (!value && label.endsWith("*")) return null;
    if (!value) continue;
    values[name] = value;
    lines.push(`${label.replace("*", "")}: ${value}`);
  }

  const email = values[spec.email] ?? "";
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return null;
  return {
    form: input.form,
    title: spec.title,
    who: (values[spec.who] ?? "").replace(/\s+/g, " ").slice(0, 100),
    email,
    values,
    text: lines.join("\n"),
  };
}
