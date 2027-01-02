// npm test. No network, no microphone, no model: a scripted stand-in plays the model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { initializeLogger, voice } from "@livekit/agents";
import { Assistant, type Call, finishCall } from "../src/assistant.ts";
import { Crm, DEFAULT_DEPARTMENTS, type Department } from "../src/crm.ts";
import { staffAreIn } from "../src/hours.ts";
import { Recorder, SAMPLE_RATE } from "../src/recorder.ts";

initializeLogger({ pretty: false, level: "silent" });

const tone = (secs: number, level = 3000) => new Int16Array(secs * SAMPLE_RATE).fill(level);
const feed = (r: Recorder, audio: Int16Array) => { for (let i = 0; i < audio.length; i += 320) r.push(audio.subarray(i, i + 320)); };
const until = async (ok: () => boolean) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); assert.ok(ok(), "timed out"); };

type Script = NonNullable<ConstructorParameters<typeof voice.testing.FakeLLM>[0]>;
async function phone(line: "main" | "hotline", script: Script, over: Partial<Call> & { reply?: object; down?: boolean } = {}) {
  const posts: Record<string, unknown>[] = [], uploads: number[] = [], moved: string[] = [];
  const crm = new Crm({ callId: "call-1", line, callerPhone: "+19105550142" }, "https://fn.test", "key", async (url, init) => {
    if (init?.method === "PUT") { uploads.push((init.body as Uint8Array).length); return new Response("{}"); }
    if (over.down) return new Response("", { status: 500 });
    const body = JSON.parse(String(init?.body));
    posts.push(body);
    return Response.json({ ok: true, texted: false, uploadUrl: body.audioSeconds ? "https://up.test" : null, ...over.reply });
  }, 1);
  const call: Call = {
    crm, recorder: new Recorder(), departments: DEFAULT_DEPARTMENTS, staffAreIn: true, heard: [], pending: new Set(),
    transfer: async (n) => { moved.push(n); crm.filed++; }, hangUp: async () => { moved.push("hung up"); }, ...over,
  };
  const session = new voice.AgentSession({ llm: new voice.testing.FakeLLM(script) });
  await session.start({ agent: new Assistant(call) });
  const say = async (text: string) => { call.heard.push(text); await session.run({ userInput: text }).wait(); };
  return { call, session, say, posts, uploads, moved };
}
const uses = (input: string, name: string, args: Record<string, unknown>): Script => [{ input, toolCalls: [{ name, args }] }];

test("recording stops after a pause, keeps the audio, and is a playable wav", async () => {
  const r = new Recorder(), done = r.record(120);
  feed(r, tone(3)); feed(r, tone(2, 0)); feed(r, tone(1)); feed(r, tone(4, 0));
  const rec = await done;
  assert.equal(rec.reason, "pause");
  assert.equal(rec.seconds, 10);
  assert.equal(new TextDecoder().decode(rec.wav.slice(0, 4)), "RIFF");
  assert.equal(rec.wav.length, 44 + 10 * SAMPLE_RATE * 2);
});

test("a silent caller, the time limit and a hang-up all end a recording", async () => {
  const run = async (fn: (r: Recorder) => void, limit = 120) => { const r = new Recorder(), d = r.record(limit); fn(r); return d; };
  assert.deepEqual(await run((r) => feed(r, tone(8, 50))).then((x) => [x.reason, x.seconds]), ["silent", 0]);
  assert.deepEqual(await run((r) => feed(r, tone(90)), 60).then((x) => [x.reason, x.seconds]), ["limit", 60]);
  assert.deepEqual(await run((r) => { feed(r, tone(2)); r.stop("hangup"); }).then((x) => [x.reason, x.seconds]), ["hangup", 2]);
});

test("an advertiser is filed for the CRM with what they said", async () => {
  const p = await phone("main", uses("I want to run ads", "saveAdvertiser", { business: "Test Bakery", details: "Morning ads" }));
  await p.say("I want to run ads");
  assert.equal(p.posts[0]?.kind, "commercial");
  assert.equal(p.posts[0]?.business, "Test Bakery");
  assert.equal(p.posts[0]?.callerPhone, "+19105550142");
  assert.match(String(p.posts[0]?.transcript), /run ads/);
  await p.session.close();
});

test("a voicemail is recorded, filed with its department, and the assistant comes back", async () => {
  const p = await phone("main", uses("Is the music director in?", "takeVoicemail", { department: "music", askedFor: "music director" }));
  await p.say("Is the music director in?");
  await until(() => p.call.pending.size === 1);
  p.call.heard.push("Please call me back");
  feed(p.call.recorder, tone(3)); feed(p.call.recorder, tone(4, 0));
  await until(() => p.session.currentAgent instanceof Assistant && p.uploads.length === 1);
  assert.deepEqual([p.posts[0]?.kind, p.posts[0]?.department, p.posts[0]?.askedFor, p.posts[0]?.transcript], ["voicemail", "music", "music director", "Please call me back"]);
  await finishCall(p.call);
  assert.equal(p.posts.length, 1);
  await p.session.close();
});

test("hanging up in the middle of a shoutout still saves it", async () => {
  const p = await phone("hotline", uses("Shoutout to my mom", "recordShoutout", { callerName: "Ann", okToAir: true }));
  await p.say("Shoutout to my mom");
  await until(() => p.call.pending.size === 1);
  feed(p.call.recorder, tone(2));
  await finishCall(p.call);
  assert.deepEqual([p.posts.length, p.posts[0]?.kind, p.posts[0]?.okToAir, p.uploads.length], [1, "shoutout", true, 1]);
  await p.session.close();
});

test("a caller who spoke and hung up is kept; one who said nothing is not", async () => {
  const p = await phone("main", [{ input: "Hi I own a shop", content: "Great!" }]);
  await p.say("Hi I own a shop");
  await finishCall(p.call);
  assert.deepEqual([p.posts[0]?.kind, p.posts[0]?.transcript], ["unfinished", "Hi I own a shop"]);
  const q = await phone("main", []);
  await finishCall(q.call);
  assert.equal(q.posts.length, 0);
  await Promise.all([p.session.close(), q.session.close()]);
});

test("the song link is requested once per call, with the caller's answer, and never retried", async () => {
  const p = await phone("main", [
    ...uses("yes text me", "sendSongLink", { agreedToText: true }), ...uses("send it again", "sendSongLink", { agreedToText: true }),
  ]);
  await p.say("yes text me"); await p.say("send it again");
  assert.deepEqual(p.posts.map((x) => [x.kind, x.textConsent]), [["song", true]]);
  await p.session.close();
});

test("live transfer is only offered in office hours to departments with a number", async () => {
  const departments: Department[] = [{ id: "sales", name: "Sales", transferNumber: "+19105550111" }, { id: "front_desk", name: "Front Desk", transferNumber: null }];
  const has = (c: Partial<Call>) => phone("main", uses("sales please", "connectCall", { department: "sales" }), { departments, ...c });
  const open = await has({}), shut = await has({ staffAreIn: false }), none = await phone("main", []);
  const ids = (p: typeof open) => Object.keys(p.session.currentAgent.toolCtx.functionTools);
  assert.ok(ids(open).includes("connectCall"));
  assert.ok(!ids(shut).includes("connectCall"));
  assert.ok(!ids(none).includes("connectCall"));
  await open.say("sales please");
  assert.deepEqual(open.moved, ["+19105550111"]);
  await finishCall(open.call);
  assert.equal(open.posts.length, 0, "a transferred call is not an unfinished one");
  await Promise.all([open, shut, none].map((p) => p.session.close()));
});

test("if the CRM is down the caller still gets departments, and isn't told it saved", async () => {
  const p = await phone("main", uses("leave a message", "takeVoicemail", { department: "sales" }), { down: true });
  assert.deepEqual(await p.call.crm.departments(), DEFAULT_DEPARTMENTS);
  await p.say("leave a message");
  await until(() => p.call.pending.size === 1);
  feed(p.call.recorder, tone(2)); feed(p.call.recorder, tone(4, 0));
  await until(() => p.session.currentAgent instanceof Assistant);
  await until(() => JSON.stringify(p.session.chatCtx.toJSON()).includes("wasn't saved"));
  assert.equal(p.call.crm.filed, 0);
  await p.session.close();
});

test("office hours follow Fayetteville time, summer and winter", () => {
  assert.equal(staffAreIn(new Date("2027-01-04T14:00:00Z")), true); // Mon 9 AM EST
  assert.equal(staffAreIn(new Date("2027-01-04T13:59:00Z")), false);
  assert.equal(staffAreIn(new Date("2027-07-05T13:00:00Z")), true); // Mon 9 AM EDT
  assert.equal(staffAreIn(new Date("2027-01-04T22:00:00Z")), false); // 5 PM
  assert.equal(staffAreIn(new Date("2027-01-02T15:00:00Z")), false); // Saturday
  assert.equal(staffAreIn(new Date("2027-01-04T15:00:00Z"), ""), false);
});
