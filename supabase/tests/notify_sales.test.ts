// node --test supabase/tests/notify_sales.test.ts   (no network)
import test from "node:test";
import assert from "node:assert/strict";
import { createNotifyHandler } from "../functions/notify-sales/handler.ts";

const ID = "10000000-0000-0000-0000-00000000000a";
const config = { supabaseUrl: "https://db.test", serviceKey: "svc", resendKey: "re", notifyEmail: "station@example.test", notifyFrom: "WCCG <from@example.test>" };

async function run(body: unknown, row: object | null, mailStatus = 200) {
  const mails: { to: string[]; subject: string; text: string; key: string }[] = [];
  const reads: string[] = [];
  const handler = createNotifyHandler(config, async (url, init) => {
    if (url.startsWith("https://api.resend.com")) {
      mails.push({ ...JSON.parse(String(init?.body)), key: (init?.headers as Record<string, string>)["Idempotency-Key"] });
      return new Response("{}", { status: mailStatus });
    }
    reads.push(url);
    return new Response(JSON.stringify(row ? [row] : []));
  });
  const res = await handler(new Request("https://fn.test", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));
  return { status: res.status, mails, reads };
}

test("a request is emailed to the station only", async () => {
  const r = await run({ event: "request", id: ID }, { id: ID, details: "Grand opening", crm_clients: { name: "Shop\nA" } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.mails[0].to, ["station@example.test"]);
  assert.equal(r.mails[0].subject, "Shop A sent a request");
  assert.match(r.mails[0].text, /Grand opening[\s\S]*\/my\/sales\/portal/);
});

test("made-up calls send nothing", async () => {
  for (const body of ["nope", {}, { event: "toString", id: ID }, { event: "request", id: "1&select=*" }, { event: "other", id: ID }]) {
    const r = await run(body, null);
    assert.equal(r.status, 400);
    assert.equal(r.reads.length + r.mails.length, 0);
  }
  const missing = await run({ event: "request", id: ID }, null);
  assert.equal(missing.status, 404);
  assert.equal(missing.mails.length, 0);
});

test("a plan is only announced once answered, and each answer once", async () => {
  const plan = { id: ID, title: "Spring", subtotal: 474.99, crm_clients: { name: "Shop A" } };
  assert.equal((await run({ event: "plan", id: ID }, plan)).mails.length, 0);
  const no = await run({ event: "plan", id: ID }, { ...plan, declined_at: "t1", decline_reason: "Too much" });
  const yes = await run({ event: "plan", id: ID }, { ...plan, accepted_at: "t2", accepted_name: "Ann" });
  assert.match(no.mails[0].subject, /turned down/);
  assert.match(yes.mails[0].text, /\$474\.99[\s\S]*Ann/);
  assert.notEqual(no.mails[0].key, yes.mails[0].key);
});

test("orders and cancellations", async () => {
  const order = { id: ID, order_no: 12, title: "Spring", spots: 10, net: 510, status: "review", cancel_requested_at: null, agencies: { name: "Agency X" }, crm_clients: { name: "Shop A" } };
  assert.match((await run({ event: "order", id: ID }, order)).mails[0].text, /\$510\.00[\s\S]*waiting for you/);
  assert.equal((await run({ event: "cancel", id: ID }, order)).mails.length, 0);
});

test("a refused email is reported as a failure", async () => {
  assert.equal((await run({ event: "request", id: ID }, { id: ID, details: "x", crm_clients: { name: "A" } }, 403)).status, 502);
});
