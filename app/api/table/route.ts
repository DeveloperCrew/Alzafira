import { networkInterfaces } from "node:os";
import { createHash } from "node:crypto";
import { channel, createTicket, exchange, store, tableMenu, ticket, validId, type PublishedMenu, type Ticket } from "../../../lib/table-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status = 400) {
  return Response.json({ error }, { status });
}

const expired = { st: "rejected", msg: "The restaurant did not receive this request. Please try again." };
function result(row: Ticket) {
  if (row.status) return JSON.parse(row.status);
  return Date.now() - row.created > 30000 ? expired : { st: "pending" };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const topic = params.get("k") || "";
  const ref = params.get("ref");
  if (ref) {
    if (!validId(topic) || !validId(ref)) return fail("Order unavailable.", 404);
    const row = await (await store()).runTransaction(async transaction =>
      await channel(topic, transaction) && await ticket(topic, ref, transaction), { readOnly: true });
    return row ? Response.json(result(row)) : fail("Order unavailable.", 404);
  }
  const menu = await tableMenu(topic, params.get("t") || "");
  if (!menu.data) return fail(menu.error, 404);
  if (request.headers.get("if-none-match") === menu.etag) return new Response(null, { status: 304 });
  return Response.json(menu.data, { headers: { ETag: menu.etag } });
}

// Staff authenticate separately from the public table code.
export async function PUT(request: Request) {
  const secret = request.headers.get("x-manager-key") || "";
  if (!validId(secret)) return fail("Invalid manager key.", 403);
  const owner = createHash("sha256").update(secret).digest("hex");
  const body = await request.json().catch(() => null);
  if (!body || !validId(body.topic) || !Array.isArray(body.updates)) return fail("Invalid channel.");
  const { topic, menu, updates } = body;
  const result = await exchange(topic, owner, menu, updates, Date.now());
  if (result.error) return fail(result.error, result.status);
  if (result.publish) return Response.json({ publish: true });
  const pending = result.pending;
  const lan = Object.values(networkInterfaces()).flat().find(ip => ip?.family === "IPv4" && !ip.internal);
  return Response.json({ pending, lan: lan?.address });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !validId(body.topic) || !validId(body.ref)) return fail("Invalid table request.");
  const { topic, ref, tb, k, items } = body;
  return (await store()).runTransaction(async transaction => {
    const current = await channel(topic, transaction);
    if (!current) return fail("Please scan the current table code.", 404);
    const existing = await ticket(topic, ref, transaction);
    if (existing) return Response.json(result(existing));
    if (Date.now() - current.seen > 15000) return fail("The kitchen is offline. Please ask staff for help.", 503);
    const menu: PublishedMenu = JSON.parse(current.menu);
    if (!menu.tables.some(t => t.id === tb)) return fail("Invalid table.");
    if (k === "order") {
      if (!menu.enabled) return fail("Table ordering is paused. Please ask a waiter.");
      if (!Array.isArray(items) || !items.length || items.length > 40 || !Number.isInteger(body.g)
          || body.g < 1 || body.g > 50 || !items.every(line => line && Number.isInteger(line.q)
          && line.q > 0 && line.q <= 50 && Array.isArray(line.a) && typeof line.p === "string")
          || !Array.isArray(body.previous) || !Number.isFinite(body.total)
          || !["", "UPI", "Card", "Other"].includes(body.method)) return fail("Invalid order.");
    } else if (k !== "waiter") return fail("Invalid request.");
    const payload = JSON.stringify(body);
    if (payload.length > 24000) return fail("Order too large.");
    await createTicket(transaction, topic, ref, payload);
    return Response.json({ st: "pending" }, { status: 202 });
  });
}
