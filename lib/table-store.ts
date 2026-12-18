import { createHash } from "node:crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldPath, getFirestore, Timestamp, type Transaction } from "firebase-admin/firestore";
import type { TableMenu } from "./menu";

type Pricing = Pick<TableMenu, "gstRate" | "serviceRate" | "discountRate" | "serviceRemainder" | "taxRemainder">;
export type PublishedMenu = Omit<TableMenu, "topic" | "tableId" | "table" | keyof Pricing> & {
  tables: (Pricing & { id: string; number: string })[];
};
export type Channel = { owner: string; menu: string; seen: number };
export type Ticket = { payload: string; status: string; created: number };

const day = 86400000;
export function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9]{12,48}$/.test(value);
}

export async function store() {
  const existing = getApps().find(app => app.name === "table-relay");
  if (existing) return getFirestore(existing);

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  const missing = [
    !projectId && "FIREBASE_PROJECT_ID",
    !clientEmail && "FIREBASE_CLIENT_EMAIL",
    !privateKey && "FIREBASE_PRIVATE_KEY",
  ].filter(Boolean);
  if (missing.length) throw new Error("Missing Firebase environment variables: " + missing.join(", "));
  return getFirestore(initializeApp({
    credential: cert({ projectId, clientEmail, privateKey: privateKey!.replace(/\\n/g, "\n") }),
    projectId,
  }, "table-relay"));
}

export async function channel(topic: string, transaction?: Transaction) {
  if (!validId(topic)) return undefined;
  const ref = (await store()).collection("channels").doc(topic);
  const snapshot = transaction ? await transaction.get(ref) : await ref.get();
  return snapshot.data() as Channel | undefined;
}

export async function ticket(topic: string, ref: string, transaction?: Transaction) {
  if (!validId(topic) || !validId(ref)) return undefined;
  const document = (await store()).collection("requests").doc(topic + "_" + ref);
  const snapshot = transaction ? await transaction.get(document) : await document.get();
  return snapshot.data() as Ticket | undefined;
}

// Increment a per-topic counter so pending requests retain insertion order
// even when several serverless instances receive orders in the same millisecond.
export async function createTicket(transaction: Transaction, topic: string, ref: string, payload: string) {
  const db = await store();
  const counter = db.collection("requestCounters").doc(topic);
  const previous = await transaction.get(counter);
  const sequence = (previous.get("sequence") as number | undefined ?? 0) + 1;
  const created = Date.now();
  transaction.set(counter, { sequence });
  transaction.create(db.collection("requests").doc(topic + "_" + ref), {
    topic, ref, created, payload, status: "", sequence,
    expiresAt: Timestamp.fromMillis(created + day),
  });
}

export async function exchange(topic: string, owner: string, menu: PublishedMenu | undefined, updates: unknown[], now: number) {
  const db = await store();
  const channels = db.collection("channels");
  const requests = db.collection("requests");
  const document = channels.doc(topic);
  const statuses = new Map<string, string>();
  for (const update of updates) {
    if (update && typeof update === "object" && "ref" in update && validId(update.ref)) {
      statuses.set(topic + "_" + update.ref, JSON.stringify(update));
    }
  }

  const response = await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(document);
    const current = snapshot.data() as Channel | undefined;
    if (current && current.owner !== owner) return { error: "This channel belongs to another dashboard.", status: 403 };
    if (!current && !menu) return { publish: true };
    if (menu && (!Array.isArray(menu.tables) || !Array.isArray(menu.items))) return { error: "Invalid menu.", status: 400 };

    const ownerLock = db.collection("owners").doc(owner);
    // The owner document serializes simultaneous publications of different topics.
    if (menu) await transaction.get(ownerLock);
    const otherChannels = menu ? await transaction.get(
      channels.where("owner", "==", owner).where(FieldPath.documentId(), "!=", topic).select()
    ) : undefined;
    // Allow room for requests that this exchange is about to acknowledge.
    // The sequence preserves the original insertion ordering across instances.
    const recent = await transaction.get(requests.where("topic", "==", topic)
      .where("status", "==", "").where("created", ">=", now - 30000)
      .where("sequence", ">=", 1).orderBy("sequence").orderBy("created")
      .limit(25 + statuses.size).select("payload"));
    const pendingIds = new Set(recent.docs.map(doc => doc.id));
    const unread = [...statuses.keys()].filter(id => !pendingIds.has(id));
    const existing = unread.length ? await transaction.getAll(...unread.map(id => requests.doc(id))) : [];

    if (menu) {
      transaction.set(ownerLock, { topic });
      transaction.set(document, { owner, menu: JSON.stringify(menu), seen: now });
      for (const other of otherChannels!.docs) transaction.delete(other.ref);
    } else {
      transaction.update(document, { seen: now });
    }
    for (const doc of recent.docs) {
      const status = statuses.get(doc.id);
      if (status !== undefined) transaction.update(doc.ref, { status });
    }
    for (const doc of existing) {
      if (!doc.exists) continue;
      if (menu && Number(doc.get("created")) < now - day) {
        transaction.delete(doc.ref);
      } else {
        transaction.update(doc.ref, { status: statuses.get(doc.id)! });
      }
    }
    const pending = recent.docs
      .filter(doc => !statuses.has(doc.id))
      .slice(0, 25).map(doc => JSON.parse(String(doc.get("payload"))));
    return { pending };
  });

  // Explicit cleanup on publish complements the asynchronous Firestore TTL policy.
  // Page the deletions to keep each transaction bounded.
  if (menu && "pending" in response) {
    let removed: number;
    do {
      removed = await db.runTransaction(async transaction => {
        const old = await transaction.get(requests.where("created", "<", now - day).limit(400).select());
        for (const doc of old.docs) transaction.delete(doc.ref);
        return old.size;
      });
    } while (removed === 400);
  }
  return response;
}

export async function tableMenu(topic: string, tableId: string) {
  const current = await channel(topic);
  if (!current) return { error: "This QR code is unavailable. Ask staff for the current table code." };

  const { tables, ...menu }: PublishedMenu = JSON.parse(current.menu);
  const table = tables.find(t => t.id === tableId);
  if (!table) return { error: "This table has been removed. Please ask a waiter for help." };

  const etag = '"' + createHash("sha256").update(current.menu + table.id).digest("hex") + '"';
  const { gstRate, serviceRate, discountRate, serviceRemainder, taxRemainder } = table;
  const data: TableMenu = {
    ...menu, gstRate, serviceRate, discountRate, serviceRemainder, taxRemainder,
    topic, tableId, table: "Table " + table.number,
  };
  return { data, etag };
}
