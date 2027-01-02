// Emails the station when a client or agency needs an answer. Never emails a client.
// Called by the database (migration 132) with only an event name and a row id. The
// row is read again here, so a made-up call sends nothing, and a repeated call is
// dropped by Resend. No Deno APIs: node --test supabase/tests/notify_sales.test.ts
import { createInbox, type Fetch, type InboxConfig } from "../_shared/station-inbox.ts";

interface Row {
  id: string; title?: string; details?: string; kind?: string; order_no?: number; spots?: number; net?: number; status?: string;
  cancel_requested_at?: string | null; cancel_reason?: string | null;
  accepted_at?: string | null; accepted_name?: string | null; declined_at?: string | null; decline_reason?: string | null; subtotal?: number;
  crm_clients?: { name: string } | null; agencies?: { name: string } | null;
}
type Message = { state?: string; subject: string; lines: (string | null | undefined)[]; page: string };

const SITE = "https://app.wccg1045fm.com";
const usd = (n: number | undefined) => `$${Number(n ?? 0).toFixed(2)}`;
const ORDER = "agency_orders?select=id,title,order_no,spots,net,status,cancel_requested_at,cancel_reason,agencies(name),crm_clients(name)";

const EVENTS: Record<string, { read: string; write: (r: Row) => Message | null }> = {
  request: {
    read: "portal_requests?select=id,kind,details,crm_clients(name)",
    write: (r) => ({ subject: `${r.crm_clients?.name} sent a request`, lines: [r.details], page: "/my/sales/portal" }),
  },
  order: {
    read: ORDER,
    write: (r) => ({
      subject: `${r.agencies?.name} sent order ${r.order_no}`, page: "/my/sales/agencies",
      lines: [`${r.crm_clients?.name}: ${r.title}`, `${r.spots} spots, ${usd(r.net)} net`, r.status === "review" ? "It is waiting for you to accept it." : "It passed every check and was accepted automatically."],
    }),
  },
  cancel: {
    read: ORDER,
    write: (r) => r.cancel_requested_at ? {
      subject: `${r.agencies?.name} asked to cancel order ${r.order_no}`, lines: [`${r.crm_clients?.name}: ${r.title}`, r.cancel_reason], page: "/my/sales/agencies",
    } : null,
  },
  plan: {
    read: "sales_deals?select=id,title,subtotal,accepted_at,accepted_name,declined_at,decline_reason,crm_clients(name)",
    write: (r) => r.accepted_at ? {
      state: r.accepted_at, subject: `${r.crm_clients?.name} approved a plan`, page: `/my/sales/deals?id=${r.id}`,
      lines: [`${r.title}, ${usd(r.subtotal)}`, `Approved by ${r.accepted_name}.`, "Next: get the commercial ready, book the spots and make the invoice."],
    } : r.declined_at ? {
      state: r.declined_at, subject: `${r.crm_clients?.name} turned down a plan`, lines: [r.title, r.decline_reason], page: `/my/sales/deals?id=${r.id}`,
    } : null,
  },
};

const answer = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export function createNotifyHandler(config: InboxConfig, fetchFn: Fetch) {
  const inbox = createInbox(config, fetchFn);
  return async (req: Request): Promise<Response> => {
    const body = (await req.json().catch(() => null)) as { event?: unknown; id?: unknown } | null;
    const event = typeof body?.event === "string" && Object.hasOwn(EVENTS, body.event) ? body.event : null;
    const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
    if (!event || !id) return answer(400, { ok: false });
    try {
      const res = await fetchFn(`${config.supabaseUrl}/rest/v1/${EVENTS[event].read}&id=eq.${id}`, {
        headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` },
      });
      if (!res.ok) throw new Error(`database refused ${event}: ${res.status}`);
      const row = ((await res.json()) as Row[])[0];
      const message = row && EVENTS[event].write(row);
      if (!message) return answer(404, { ok: false });
      await inbox.sendEmail({
        key: `sales:${event}:${id}:${message.state ?? ""}`,
        subject: message.subject.replace(/\s+/g, " ").slice(0, 200),
        text: [...message.lines.filter(Boolean), "", `${SITE}${message.page}`].join("\n"),
      });
      return answer(200, { ok: true });
    } catch (e) {
      console.error("notify-sales:", (e as Error).message);
      return answer(502, { ok: false });
    }
  };
}
