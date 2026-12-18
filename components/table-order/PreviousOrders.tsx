"use client";
import { useState } from "react";
import { formatINR } from "../../lib/menu";
import type { DemoReceipt } from "./OrderTrackingSheet";
import VegBadge from "./VegBadge";
import { ChevronRightIcon } from "./Icons";

const fmtTime = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** "Already ordered" – one card per earlier order at this table. Orders with more than one dish get a ">" that expands the full list. */
export default function PreviousOrders({ orders }: { orders: DemoReceipt[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (orders.length === 0) return null;

  return (
    <section className="prev" aria-labelledby="prev-title">
      <h3 className="prev__title" id="prev-title">Already ordered <span className="pill">{orders.length} {orders.length === 1 ? "order" : "orders"}</span></h3>
      <div className="prev__list">
        {orders.map((o) => {
          const expandable = o.items.length > 1;
          const isOpen = open === o.ref;
          const first = o.items[0];
          const more = o.items.length - 1;
          const body = (
            <>
              <span className="prev-card__main">
                <span className="prev-card__name">
                  {first.name}{first.quantity > 1 && <> &times; {first.quantity}</>}
                  {more > 0 && <span className="prev-card__more"> +{more} more</span>}
                </span>
                <span className="prev-card__meta">
                  <span className={`status ${o.paid ? "status--paid" : "status--due"}`}>{o.paid ? "Paid" : "Pay at table"}</span>
                  <span>{o.id} &middot; {fmtTime(o.time)}</span>
                </span>
              </span>
              <span className="prev-card__amount">{formatINR(o.total)}</span>
              {expandable && <ChevronRightIcon size={18} className="prev-card__chev" aria-hidden="true" />}
            </>
          );
          return (
            <article className={`prev-card${isOpen ? " is-open" : ""}`} key={o.ref}>
              {expandable ? (
                <button type="button" className="prev-card__head" aria-expanded={isOpen} aria-controls={`prev-${o.ref}`} onClick={() => setOpen(isOpen ? null : o.ref)}>{body}</button>
              ) : (
                <div className="prev-card__head">{body}</div>
              )}
              {expandable && isOpen && (
                <div className="prev-card__details" id={`prev-${o.ref}`}>
                  {o.items.map((it) => (
                    <div className="prev-card__row" key={it.key}>
                      <VegBadge veg={it.veg} />
                      <span>{it.name} <em>&times; {it.quantity}</em></span>
                      <b>{formatINR(it.amount)}</b>
                    </div>
                  ))}
                  <div className="prev-card__row prev-card__row--total"><span>Order total <em>incl. GST</em></span><b>{formatINR(o.total)}</b></div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
