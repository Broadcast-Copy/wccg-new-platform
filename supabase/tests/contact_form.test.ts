// Run: node --test supabase/tests/contact_form.test.ts   (Node 22.18+)
// Every request goes to a stand-in; nothing here can reach Supabase or Resend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createContactHandler } from "../functions/contact-form/handler.ts";
import { FORMS } from "../functions/contact-form/forms.ts";

const config = {
  supabaseUrl: "https://db.test", serviceKey: "svc", resendKey: "re_test",
  notifyEmail: "station@example.com", notifyFrom: "Site <site@example.com>",
};
const advertiser = {
  "biz-name": "Walker Family Dental", "contact-name": "Denise Walker",
  "adv-email": "denise@example.com", "adv-phone": "910-555-0142",
  "ad-interest": "radio", budget: "1000-2500", "ad-message": "Ads from mid January",
};
const samples = {
  general: { name: "Ann", email: "ann@example.com", subject: "Hi", message: "Love the station" },
  music: {
    "artist-name": "Lil Test", "legal-name": "Test Person", "contact-email": "lil@example.com", phone: "910-555-0100",
    city: "Fayetteville", state: "NC", "song-title": "Track One", genre: "hiphop", "music-link": "https://example.com/a.mp3",
  },
  "upload-music": {
    "artist-name": "Lil Test", "contact-email": "lil@example.com", "song-title": "Track One", genre: "hiphop",
    "music-link": "https://example.com/a.mp3", "song-desc": "Clean version",
  },
  advertiser,
  creator: { "cr-name": "Cee", "cr-email": "cee@example.com", "service-type": "podcast", "project-desc": "A show" },
};

type Client = { id: string; name: string; company: string | null; contact_phone: string | null; contact_email: string | null };

function setup(status: { db?: number; mail?: number; clients?: Client[] } = {}) {
  const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const fakeFetch = async (url: string | URL | Request, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") return Response.json(status.clients ?? [], { status: status.db ?? 200 });
    sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
    const code = String(url).startsWith("https://db.test") ? status.db ?? 201 : status.mail ?? 200;
    return new Response(code === 201 ? null : "{}", { status: code });
  };
  const handler = createContactHandler(config, fakeFetch);
  const post = (body: unknown) =>
    handler(new Request("https://fn.test", { method: "POST", body: JSON.stringify(body) }));
  return {
    post, handler,
    songs: () => sent.filter((s) => s.url.includes("/music_submissions")),
    leads: () => sent.filter((s) => s.url.includes("/crm_clients")),
    deals: () => sent.filter((s) => s.url.includes("/sales_deals")),
    emails: () => sent.filter((s) => s.url === "https://api.resend.com/emails"),
  };
}

test("every tab emails the station everything the visitor typed, replying to the visitor", async () => {
  for (const [form, fields] of Object.entries(samples)) {
    const s = setup();
    assert.equal((await s.post({ form, fields })).status, 200, form);
    assert.equal(s.emails().length, 1, form);
    const mail = s.emails()[0].body;
    assert.deepEqual(mail.to, ["station@example.com"]);
    for (const value of Object.values(fields)) assert.ok(String(mail.text).includes(value), `${form}: ${value}`);
    assert.match(String(mail.reply_to), /@example\.com$/);
  }
});

test("only the advertiser tab adds a lead", async () => {
  for (const [form, fields] of Object.entries(samples)) {
    const s = setup();
    await s.post({ form, fields });
    assert.equal(s.leads().length, form === "advertiser" ? 1 : 0, form);
  }
});

test("an advertiser lead carries contact details, budget and goals", async () => {
  const s = setup();
  await s.post({ form: "advertiser", fields: advertiser });
  const lead = s.leads()[0].body;
  assert.equal(lead.status, "lead");
  assert.equal(lead.name, "Walker Family Dental");
  assert.equal(lead.contact_name, "Denise Walker");
  assert.equal(lead.contact_email, "denise@example.com");
  assert.equal(lead.contact_phone, "910-555-0142");
  assert.match(String(lead.notes), /website contact form/);
  assert.match(String(lead.notes), /1000-2500/);
  assert.match(String(lead.notes), /mid January/);
});

test("an advertiser also gets a lead on the Deals page, tied to the client", async () => {
  const s = setup();
  await s.post({ form: "advertiser", fields: advertiser });
  assert.equal(s.deals().length, 1);
  assert.equal(s.deals()[0].body.client_id, s.leads()[0].body.id);
  assert.equal(s.deals()[0].body.status, "lead");
  assert.match(String(s.deals()[0].body.title), /Walker Family Dental/);
});

test("a business already in the CRM is matched by name, phone or email and gets only a deal", async () => {
  const none = { name: "Someone Else", company: null, contact_phone: null, contact_email: null };
  const matches: Partial<Client>[] = [
    { name: "WALKER family dental " },
    { company: "Walker Family Dental" },
    { contact_phone: "+1 (910) 555-0142" },
    { contact_email: "Denise@Example.com" },
  ];
  for (const match of matches) {
    const s = setup({ clients: [{ id: "other", ...none }, { id: "existing", ...none, ...match }] });
    await s.post({ form: "advertiser", fields: advertiser });
    assert.equal(s.leads().length, 0, JSON.stringify(match));
    assert.equal(s.deals()[0].body.client_id, "existing");
  }
});

test("pressing send twice reuses the lead id and email key", async () => {
  const s = setup();
  await s.post({ form: "advertiser", fields: advertiser });
  await s.post({ form: "advertiser", fields: advertiser });
  assert.equal(s.leads()[0].body.id, s.leads()[1].body.id);
  const key = s.emails()[0].headers.get("idempotency-key");
  assert.ok(key);
  assert.equal(key, s.emails()[1].headers.get("idempotency-key"));
});

test("a failed email is an error the visitor sees", async () => {
  const s = setup({ mail: 403 });
  assert.equal((await s.post({ form: "general", fields: samples.general })).status, 502);
});

test("an advertiser is only told it failed when both the lead and the email failed", async () => {
  assert.equal((await setup({ mail: 500 }).post({ form: "advertiser", fields: advertiser })).status, 200);
  assert.equal((await setup({ db: 500 }).post({ form: "advertiser", fields: advertiser })).status, 200);
  assert.equal((await setup({ db: 500, mail: 500 }).post({ form: "advertiser", fields: advertiser })).status, 502);
});

test("both music forms add the song to the list, and only they do", async () => {
  for (const [form, fields] of Object.entries(samples)) {
    const s = setup();
    await s.post({ form, fields });
    const isMusic = form === "music" || form === "upload-music";
    assert.equal(s.songs().length, isMusic ? 1 : 0, form);
    if (!isMusic) continue;
    const song = s.songs()[0].body;
    assert.equal(song.source, form === "music" ? "contact" : "upload-music");
    assert.equal(song.artist_name, "Lil Test");
    assert.equal(song.email, "lil@example.com");
    assert.equal(song.song_title, "Track One");
    assert.equal(song.music_link, "https://example.com/a.mp3");
  }
});

test("a song counts as received when either the list or the email worked", async () => {
  const post = (status: { db?: number; mail?: number }) =>
    setup(status).post({ form: "upload-music", fields: samples["upload-music"] });
  assert.equal((await post({ mail: 403 })).status, 200);
  assert.equal((await post({ db: 404 })).status, 200);
  assert.equal((await post({ db: 404, mail: 403 })).status, 502);
});

test("bad submissions are refused and nothing is sent", async () => {
  const bad = [
    { form: "nope", fields: {} },
    { form: "general", fields: { ...samples.general, message: "  " } },
    { form: "general", fields: { ...samples.general, email: "not-an-email" } },
    { form: "general", fields: { ...samples.general, "leave-blank": "bot" } },
    { form: "general", fields: { ...samples.general, message: 5 } },
    { form: "toString", fields: {} },
    null,
  ];
  for (const body of bad) {
    const s = setup();
    assert.equal((await s.post(body)).status, 400, JSON.stringify(body));
    assert.equal(s.emails().length + s.leads().length, 0);
  }
  const s = setup();
  assert.equal((await s.post({ form: "general", fields: { ...samples.general, message: "x".repeat(30_000) } })).status, 413);
});

test("a line break cannot split the email subject", async () => {
  const s = setup();
  await s.post({ form: "general", fields: { ...samples.general, name: "Ann\r\nBcc: x@example.com" } });
  assert.doesNotMatch(String(s.emails()[0].body.subject), /[\r\n]/);
});

test("browsers on the site may call it", async () => {
  const res = await setup().handler(new Request("https://fn.test", { method: "OPTIONS" }));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("access-control-allow-headers") ?? "", /apikey/);
});

test("each page has an input for every field the server knows", async () => {
  const { readFile } = await import("node:fs/promises");
  const read = (route: string) =>
    readFile(new URL(`../../apps/web/src/app/(main)/${route}/page.tsx`, import.meta.url), "utf8");
  const contact = await read("contact");
  const upload = await read("creators/upload-music");
  for (const [form, spec] of Object.entries(FORMS)) {
    const page = form === "upload-music" ? upload : contact;
    for (const name of Object.keys(spec.fields)) assert.ok(page.includes(`name="${name}"`), `${form}: ${name}`);
  }
});
