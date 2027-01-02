// Run: node --test supabase/tests/phone_call_webhook.test.ts   (Node 22.18+)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleCall, verifySignature } from "../functions/phone-call-webhook/call.ts";

const SECRET = "wsec_test";
const NOW = 1_800_000_000;
const sign = (body: string, t = NOW, secret = SECRET) =>
  `t=${t},v0=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

function call(fields: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    type: "post_call_transcription",
    data: {
      agent_id: "agent_1",
      conversation_id: "conv_abc",
      metadata: { call_duration_secs: 60, phone_call: { external_number: "+19105550199" } },
      analysis: {
        transcript_summary: "Caller wants ads.",
        data_collection_results: Object.fromEntries(
          Object.entries(fields).map(([k, value]) => [k, { data_collection_id: k, value, rationale: "" }]),
        ),
      },
      ...extra,
    },
  };
}

function recorder() {
  const leads: Record<string, unknown>[] = [];
  const emails: { key: string; subject: string; text: string }[] = [];
  return {
    leads, emails,
    deps: {
      saveLead: async (l: Record<string, unknown>) => { leads.push(l); },
      sendEmail: async (e: { key: string; subject: string; text: string }) => { emails.push(e); },
    },
  };
}

test("accepts a body signed with the webhook secret", async () => {
  assert.equal(await verifySignature("{}", sign("{}"), SECRET, NOW), true);
});

test("rejects a changed body, a wrong secret, a stale or missing signature", async () => {
  assert.equal(await verifySignature('{"a":1}', sign("{}"), SECRET, NOW), false);
  assert.equal(await verifySignature("{}", sign("{}", NOW, "other"), SECRET, NOW), false);
  assert.equal(await verifySignature("{}", sign("{}", NOW - 1801), SECRET, NOW), false);
  assert.equal(await verifySignature("{}", null, SECRET, NOW), false);
  assert.equal(await verifySignature("{}", sign("{}", NOW, ""), "", NOW), false);
});

test("an advertising call becomes a lead and an email", async () => {
  const r = recorder();
  const out = await handleCall(call({
    call_type: "advertising", caller_name: "Denise Walker", business_name: "Walker Family Dental",
    callback_number: "910-555-0142", interest: "dental practice", start_timing: "mid January", best_time: "mornings",
  }), r.deps);
  assert.equal(out, "lead");
  assert.equal(r.leads.length, 1);
  const lead = r.leads[0];
  assert.equal(lead.status, "lead");
  assert.equal(lead.name, "Walker Family Dental");
  assert.equal(lead.contact_name, "Denise Walker");
  assert.equal(lead.contact_phone, "910-555-0142");
  assert.match(String(lead.notes), /dental practice/);
  assert.match(String(lead.notes), /mid January/);
  assert.match(r.emails[0].subject, /Walker Family Dental/);
});

test("the same call delivered twice keeps one lead id and one email key", async () => {
  const r = recorder();
  const c = call({ call_type: "advertising", caller_name: "Tasha" });
  await handleCall(c, r.deps);
  await handleCall(c, r.deps);
  assert.match(String(r.leads[0].id), /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(r.leads[0].id, r.leads[1].id);
  assert.equal(r.emails[0].key, r.emails[1].key);
});

test("an advertiser who hangs up early is still kept, using the caller's number", async () => {
  const r = recorder();
  await handleCall(call({ call_type: "advertising", caller_name: null, business_name: "" }), r.deps);
  assert.equal(r.leads[0].contact_phone, "+19105550199");
  assert.equal(r.leads[0].name, "Phone lead +19105550199");
});

test("staff messages and unclassified calls are emailed and add no lead", async () => {
  for (const type of ["staff_message", "current_client", undefined]) {
    const r = recorder();
    assert.equal(await handleCall(call({ call_type: type, caller_name: "Ray", urgent: true }), r.deps), "message");
    assert.equal(r.leads.length, 0);
    assert.match(r.emails[0].subject, /^URGENT/);
    assert.match(r.emails[0].text, /Caller wants ads\./);
  }
});

test("spam and practice calls from a browser are ignored", async () => {
  const r = recorder();
  assert.equal(await handleCall(call({ call_type: "spam" }), r.deps), "ignored");
  assert.equal(await handleCall(call({ call_type: "advertising" }, { metadata: {} }), r.deps), "ignored");
  assert.equal(await handleCall({ type: "post_call_audio", data: {} }, r.deps), "ignored");
  assert.equal(r.leads.length + r.emails.length, 0);
});

test("a line break in caller text cannot split the email subject", async () => {
  const r = recorder();
  await handleCall(call({ call_type: "other", caller_name: "Ray\r\nBcc: x@example.com" }), r.deps);
  assert.doesNotMatch(r.emails[0].subject, /[\r\n]/);
});

test("a failed email is reported so the call is delivered again", async () => {
  const r = recorder();
  r.deps.sendEmail = async () => { throw new Error("email down"); };
  await assert.rejects(handleCall(call({ call_type: "advertising" }), r.deps), /email down/);
  assert.equal(r.leads.length, 1);
});
