// Run: node --test supabase/tests/phone_message.test.ts   (Node 22.18+)
// Every request goes to a stand-in; nothing here can reach Supabase, Resend or Twilio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createPhoneHandler, type PhoneConfig } from "../functions/phone-message/handler.ts";

const config: PhoneConfig = {
  supabaseUrl: "https://db.test", serviceKey: "svc", resendKey: "re", notifyEmail: "station@example.com", notifyFrom: "x@example.com",
  agentKey: "k".repeat(32), songUploadUrl: "https://station.example/artists/send",
  sms: { accountSid: "AC1", authToken: "tok", from: "+19105550100" },
};
const voicemail = { callId: "room-1", line: "main", kind: "voicemail", callerPhone: "+19105550142", callerName: "Ann", transcript: "Call me" };

function setup(over: Partial<PhoneConfig> = {}, fail: { db?: boolean; sms?: number } = {}) {
  const sent: { url: string; method: string; body: string }[] = [];
  const handler = createPhoneHandler({ ...config, ...over }, async (url, init) => {
    const method = init?.method ?? "GET";
    sent.push({ url, method, body: String(init?.body ?? "") });
    if (url.includes("/phone_departments")) return Response.json([{ id: "sales", name: "Sales", transfer_number: "+19105550111" }]);
    if (url.includes("/upload/sign/")) return Response.json({ url: "/object/upload/sign/phone-audio/x.wav?token=t" });
    if (url.includes("api.twilio.com")) return new Response("{}", { status: fail.sms ?? 201 });
    if (fail.db) return new Response("down", { status: 500 });
    return method === "GET" ? Response.json([]) : new Response("{}", { status: 200 });
  });
  const post = async (body: unknown, key = config.agentKey) => {
    const res = await handler(new Request("https://fn.test", { method: "POST", headers: { "x-phone-key": key }, body: JSON.stringify(body) }));
    return { status: res.status, json: await res.json() };
  };
  const to = (part: string) => sent.filter((s) => s.method !== "GET" && s.url.includes(part));
  return { post, to, row: () => JSON.parse(to("/phone_messages")[0].body) };
}

test("without the right key nothing happens, even when no key is configured", async () => {
  for (const [s, key] of [[setup(), "wrong"], [setup({ agentKey: "" }), ""]] as const) {
    assert.equal((await s.post(voicemail, key)).status, 401);
    assert.equal(s.to("").length, 0);
  }
});

test("a voicemail is filed in the CRM, emailed, and gets a place for its recording", async () => {
  const s = setup();
  const r = await s.post({ ...voicemail, department: "music", askedFor: "the program director", audioSeconds: 12 });
  assert.equal(r.status, 200);
  const row = s.row();
  assert.equal(row.department_id, "music");
  assert.equal(row.asked_for, "the program director");
  assert.equal(row.audio_path, `${row.id}.wav`);
  assert.equal(r.json.uploadUrl, "https://db.test/storage/v1/object/upload/sign/phone-audio/x.wav?token=t");
  assert.equal(s.to("/crm_clients").length, 0, "not a lead");
  assert.equal(s.to("resend").length, 1);
});

test("someone who wants to advertise becomes a lead linked to the message, without a price", async () => {
  const s = setup();
  await s.post({ ...voicemail, kind: "commercial", business: "Test Bakery", summary: "Wants morning ads from February" });
  const client = JSON.parse(s.to("/crm_clients")[0].body);
  assert.equal(client.status, "lead");
  assert.match(client.notes, /^Source: phone line/);
  assert.match(client.notes, /morning ads/);
  assert.equal(JSON.parse(s.to("/sales_deals")[0].body).client_id, client.id);
  assert.equal(s.row().client_id, client.id);
});

test("sending the same message twice uses the same id", async () => {
  const a = setup(), b = setup();
  await a.post(voicemail); await b.post(voicemail);
  assert.equal(a.row().id, b.row().id);
  const c = setup();
  await c.post({ ...voicemail, kind: "shoutout" });
  assert.notEqual(c.row().id, a.row().id);
  const d = setup();
  await d.post({ ...voicemail, nth: 2 });
  assert.notEqual(d.row().id, a.row().id, "a second voicemail in one call keeps the first");
});

test("the song link is texted only after a yes, to a US number, once", async () => {
  const song = { ...voicemail, kind: "song", textConsent: true };
  const s = setup();
  assert.equal((await s.post(song)).json.texted, true);
  const sms = new URLSearchParams(s.to("twilio")[0].body);
  assert.equal(sms.get("To"), "+19105550142");
  assert.match(sms.get("Body")!, /^WCCG 104\.5 FM:.*https:\/\/station\.example\/artists\/send.*Reply STOP/);
  assert.equal(s.row().link_texted, true);
  for (const [over, body] of [
    [{}, { ...song, textConsent: false }], [{}, { ...song, textConsent: "true" }],
    [{}, { ...song, callerPhone: "+442071234567" }], [{}, { ...song, callerPhone: "+19005550142" }],
    [{ sms: null }, song], [{ songUploadUrl: "" }, song],
  ] as [Partial<PhoneConfig>, object][]) {
    const t = setup(over);
    const r = await t.post(body);
    assert.equal(r.json.texted, false);
    assert.equal(t.to("twilio").length, 0);
    assert.equal(t.row().kind, "song", "the request is still filed for the Music team");
  }
});

test("a refused text is reported as not sent, and the request is still filed", async () => {
  const s = setup({}, { sms: 400 });
  assert.equal((await s.post({ ...voicemail, kind: "song", textConsent: true })).json.texted, false);
  assert.equal(s.row().link_texted, false);
});

test("shoutouts keep the caller's yes or no to airing, and don't fill up the mailbox", async () => {
  const s = setup();
  await s.post({ ...voicemail, line: "hotline", kind: "shoutout", okToAir: true });
  assert.equal(s.row().ok_to_air, true);
  assert.equal(s.to("resend").length, 0);
  const t = setup();
  await t.post({ ...voicemail, kind: "shoutout" });
  assert.equal(t.row().ok_to_air, false);
});

test("bad input is refused and a database failure is not reported as success", async () => {
  for (const bad of [{}, { ...voicemail, kind: "fax" }, { ...voicemail, callId: "" }, { ...voicemail, line: "x" }, null, "[]"])
    assert.equal((await setup().post(bad)).status, 400);
  assert.equal((await setup({}, { db: true }).post(voicemail)).status, 500);
});

test("the assistant can ask for the departments", async () => {
  const r = await setup().post({ action: "departments" });
  assert.deepEqual(r.json.departments, [{ id: "sales", name: "Sales", transferNumber: "+19105550111" }]);
});
