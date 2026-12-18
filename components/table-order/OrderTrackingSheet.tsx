"use client";
import { useEffect } from "react";
import { useCart } from "./CartContext";
import type { Progress } from "../../lib/table-client";
import { formatINR } from "../../lib/menu";
import { CloseIcon } from "./Icons";

export type DemoReceipt = {
  ref: string;
  status: Progress["st"];
  service: number;
  discount: number;
  id: string;
  time: Date;
  /** "UPI", "Credit or debit card"… or "Pay at the table" */
  method: string;
  /** false when the guest chose to pay at the table after the meal */
  paid: boolean;
  guests: number;
  name: string;
  subtotal: number;
  gst: number;
  total: number;
  /** Unpaid earlier orders of this table that were added to this bill (settled online, or still due at the table). */
  previousDue: number;
  items: { key: string; name: string; veg: boolean; quantity: number; amount: number }[];
};

const SESSION_MS = 6 * 60 * 60 * 1000; // a table session is forgotten after 6 hours

/** Rebuild saved receipts after a reload; anything malformed or older than the session is dropped. */
export function reviveReceipts(raw: unknown): DemoReceipt[] {
  if (!Array.isArray(raw)) return [];
  const out: DemoReceipt[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const time = new Date(String(o.time));
    const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
    if (typeof o.ref !== 'string' || typeof o.id !== "string" || typeof o.method !== "string" || typeof o.paid !== "boolean" || Number.isNaN(time.getTime())) continue;
    if (Date.now() - time.getTime() > SESSION_MS) continue;
    if (![o.guests, o.subtotal, o.gst, o.total].every(num) || !Array.isArray(o.items) || o.items.length === 0) continue;
    const items = (o.items as Record<string, unknown>[]).filter((i) => i && typeof i.key === "string" && typeof i.name === "string" && num(i.quantity) && num(i.amount))
      .map((i) => ({ key: i.key as string, name: i.name as string, veg: i.veg !== false, quantity: i.quantity as number, amount: i.amount as number }));
    if (items.length === 0) continue;
    out.push({ ref: o.ref, status: o.status as Progress["st"], service: Number(o.service) || 0, discount: Number(o.discount) || 0, id: o.id, time, method: o.method, paid: o.paid, guests: o.guests as number, name: typeof o.name === "string" ? o.name : "",
      subtotal: o.subtotal as number, gst: o.gst as number, total: o.total as number, previousDue: num(o.previousDue) ? (o.previousDue as number) : 0, items });
  }
  return out;
}

const STEPS = [
  ["Order placed", "Sent to the kitchen"],
  ["Accepted", "The chef has your order"],
  ["Preparing", "Your food is being cooked"],
  ["Ready", "Coming to your table"],
  ["Served", "Enjoy your meal"],
];

export default function OrderTrackingSheet({ receipt, onClose }: { receipt: DemoReceipt; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { menu } = useCart();
  const step = ["received", "accepted", "preparing", "ready", "served"].indexOf(receipt.status);
  const gstPaise = Math.round(receipt.gst * 100);
  const cgstPaise = Math.ceil(gstPaise / 2);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet payment tracking" role="dialog" aria-modal="true" aria-labelledby="tracking-title" onClick={(event) => event.stopPropagation()}>
        <div className="payment__handle" aria-hidden="true" />
        <div className="payment__header">
          <h2 id="tracking-title">Order {receipt.id}</h2>
          <button className="icon-btn" aria-label="Close order tracking" onClick={onClose} autoFocus><CloseIcon size={16} /></button>
        </div>
        <div className="tracking__estimate">
          <div><small>Kitchen status</small><strong>{STEPS[step]?.[0] ?? "Cancelled"}</strong></div>
          <b>{menu.table}</b>
        </div>
        <ol className="tracking__steps">
          {STEPS.map(([title, detail], index) => (
            <li key={title} aria-current={index === step ? "step" : undefined}>
              <strong>{title}</strong>
              {index === 0 && <time dateTime={receipt.time.toISOString()}>{receipt.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}</time>}
              <small>{detail}</small>
            </li>
          ))}
        </ol>

        <h3 className="tracking__bill-title">Bill</h3>
        <div className="tracking__bill">
          <header><strong>{menu.name}</strong><br />{menu.table}</header>
          <div className="tracking__bill-group">
            {receipt.items.map((item) => (
              <div key={item.key}><span>{item.name} &times; {item.quantity}</span><span>{item.amount.toFixed(2)}</span></div>
            ))}
          </div>
          <div className="tracking__bill-group">
            <div><span>Item total</span><span>{receipt.subtotal.toFixed(2)}</span></div>
            {receipt.discount > 0 && <div><span>Table discount</span><span>-{receipt.discount.toFixed(2)}</span></div>}
            {receipt.service > 0 && <div><span>Service charge</span><span>{receipt.service.toFixed(2)}</span></div>}
            <div><span>CGST {menu.gstRate * 50}%</span><span>{(cgstPaise / 100).toFixed(2)}</span></div>
            <div><span>SGST {menu.gstRate * 50}%</span><span>{((gstPaise - cgstPaise) / 100).toFixed(2)}</span></div>
          </div>
          <div className="tracking__bill-group">
            {receipt.previousDue > 0 && (
              <>
                <div><span>This order</span><span>{receipt.total.toFixed(2)}</span></div>
                <div><span>Previous order (unpaid)</span><span>{receipt.previousDue.toFixed(2)}</span></div>
              </>
            )}
            <div><strong>{step < 0 ? "CANCELLED" : receipt.paid ? "TOTAL PAID" : "TOTAL DUE"}</strong><strong>{formatINR(Math.round((receipt.total + receipt.previousDue) * 100) / 100)}</strong></div>
            <div><span>{receipt.paid ? "Paid by" : "Payment"}</span><span>{receipt.paid ? receipt.method : "Pay at table"}</span></div>
          </div>
        </div>
        <button className="btn-primary payment-result__back" onClick={onClose}>Order more food</button>
      </div>
    </div>
  );
}
