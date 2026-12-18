"use client";
import { useEffect, useRef, useState } from "react";
import { formatINR } from "../../lib/menu";
import { send, reference } from "../../lib/table-client";
import { useCart } from "./CartContext";
import type { DemoReceipt } from "./OrderTrackingSheet";
import PreviousOrders from "./PreviousOrders";
import VegBadge from "./VegBadge";
import { CheckIcon, CloseIcon, MinusIcon, PlusIcon, TrashIcon, UsersIcon } from "./Icons";

const PAYMENT_METHODS = [
  { id: "upi", label: "UPI", detail: "Any UPI app or UPI ID", icon: "upi" },
  { id: "card", label: "Credit or debit card", detail: "Visa, Mastercard, RuPay", icon: "card" },
  { id: "bank", label: "Net banking", detail: "All major banks", icon: "bank" },
  { id: "wallet", label: "Wallet", detail: "Paytm, PhonePe and others", icon: "wallet" },
] as const;

const PAYMENT_ICONS = {
  upi: "m5 5 4 14M10 5l4 14m1-14 4 14",
  card: "M3 6h18v12H3zM3 10h18",
  bank: "m3 9 9-6 9 6M4 20h16M6 10v7m6-7v7m6-7v7",
  wallet: "M3 7h18v10H3zM14 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z",
};

const GUEST_CHIPS = [1, 2, 3, 4, 5, 6, 8];
const round2 = (n: number) => Math.round(n * 100) / 100;

export default function OrderSheet({ onClose, onOrdered, onTrack, previousOrders = [] }: {
  onClose: () => void;
  /** Called with the receipt once an order is sent – both for "Pay online" and "Pay at the table". */
  onOrdered: (receipt: DemoReceipt) => void;
  onTrack: () => void;
  /** Earlier orders of this table (oldest first). On a repeat order the guest count is reused and these are shown instead. */
  previousOrders?: DemoReceipt[];
}) {
  const { menu, itemById, service, discount, lines, inc, dec, clear, unitPrice, lineLabel, subtotal, gst, total: orderTotal } = useCart();
  const lastOrder = previousOrders[previousOrders.length - 1];
  const isRepeat = !!lastOrder;
  const [guests, setGuests] = useState<number | null>(lastOrder?.guests ?? null);
  const [name, setName] = useState(lastOrder?.name ?? "");

  // Earlier orders that are still unpaid are added to this bill and shown as "previous".
  const unpaid = previousOrders.filter((o) => !o.paid);
  const prevSub = round2(unpaid.reduce((a, o) => a + o.subtotal, 0));
  const prevGst = round2(unpaid.reduce((a, o) => a + o.gst, 0));
  const prevDue = round2(unpaid.reduce((a, o) => a + o.total, 0));
  const hasPrev = prevDue > 0;
  const total = round2(orderTotal + prevDue); // what the table owes right now
  const [note, setNote] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]["id"]>("upi");
  const [upi, setUpi] = useState("guest@okupi");
  const [payment, setPayment] = useState<DemoReceipt | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const guestsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || processing) return;
      if (paymentOpen) setPaymentOpen(false);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, paymentOpen, processing]);

  // If the cart is emptied (trash on the last item), go back to the menu.
  useEffect(() => {
    if (!payment && !processing && lines.length === 0) onClose();
  }, [lines.length, payment, processing, onClose]);

  const guestError = attempted && guests === null;

  /** Guest count is required. Returns true when it is missing – and brings it into view instead of changing screens. */
  const guestsMissing = () => {
    if (guests !== null) return false;
    setAttempted(true);
    setPaymentOpen(false);
    window.setTimeout(() => {
      guestsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      guestsRef.current?.focus({ preventScroll: true });
    }, 0);
    return true;
  };

  const makeReceipt = (paid: boolean, ref: string, id: string): DemoReceipt => ({
    id, ref, service, discount, status: "received",
    time: new Date(),
    method: paid ? (method === "upi" ? "UPI" : PAYMENT_METHODS.find((option) => option.id === method)!.label) : "Pay at the table",
    paid,
    guests: guests ?? 1,
    name: name.trim(),
    subtotal,
    gst,
    total: orderTotal,
    previousDue: prevDue,
    items: lines.map((line) => ({
      key: line.key,
      name: itemById(line.itemId).name,
      veg: itemById(line.itemId).veg,
      quantity: line.qty,
      amount: unitPrice(line) * line.qty,
    })),
  });

  const openPayment = () => {
    if (guestsMissing()) return;
    setPaymentOpen(true);
  };

  const submit = async (paid: boolean) => {
    if (processing || guestsMissing()) return;
    setError("");
    setProcessing(true);
    const request = {
      k: "order", g: guests, n: name.trim(), note, total: orderTotal,
      method: paid ? ({ upi: "UPI", card: "Card", bank: "Other", wallet: "Other" })[method] : "",
      payment: paid ? total : 0,
      previous: unpaid.map(o => o.ref),
      items: lines.map(line => ({
        p: line.itemId, v: line.sizeId, a: line.extraIds, q: line.qty, nt: line.note,
      })),
    };
    // Reuse the same reference if the kitchen accepted the order but its reply was lost.
    const pendingKey = "az-pending-" + menu.topic + "-" + menu.tableId;
    const fingerprint = JSON.stringify(request);
    let ref = reference();
    try {
      const saved = JSON.parse(localStorage.getItem(pendingKey) || "null");
      if (saved?.fingerprint === fingerprint) ref = saved.ref;
      localStorage.setItem(pendingKey, JSON.stringify({ fingerprint, ref }));
      const result = await send(menu, ref, request);
      localStorage.removeItem(pendingKey);
      if (!result.no || result.st === "rejected") throw new Error(result.msg || "Unable to place this order.");
      const receipt = makeReceipt(paid, ref, result.no);
      setPayment(receipt);
      onOrdered(receipt);
      clear();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry your order.");
    } finally {
      setPaymentOpen(false);
      setProcessing(false);
    }
  };

  if (processing) {
    return (
      <div className="overlay">
        <div className="sheet payment payment-result" role="dialog" aria-modal="true" aria-labelledby="processing-title" aria-busy="true">
          <div className="payment__handle" aria-hidden="true" />
          <div className="payment-spinner" aria-hidden="true" />
          <h2 id="processing-title">Confirming with the kitchen</h2>
          <p>{formatINR(total)} to {menu.name}</p>
          {paymentOpen && <p className="payment__note">Simulated payment</p>}
        </div>
      </div>
    );
  }

  if (payment) {
    return (
      <div className="overlay">
        <div className="sheet payment payment-result" role="dialog" aria-modal="true" aria-labelledby="payment-result-title">
          <div className="payment__handle" aria-hidden="true" />
          <div className="payment-result__check"><CheckIcon size={28} /></div>
          <h2 id="payment-result-title">{payment.paid ? "Payment successful" : "Order placed"}</h2>
          {payment.paid ? (
            <>
              <p>Order <strong>{payment.id}</strong> &middot; {formatINR(round2(payment.total + payment.previousDue))} paid by {payment.method}</p>
              {payment.previousDue > 0 && <p>Includes {formatINR(payment.previousDue)} from your earlier order.</p>}
              <p className="payment__note">Demo payment. No money was charged.</p>
            </>
          ) : (
            <>
              <p>Order <strong>{payment.id}</strong> for {payment.guests} {payment.guests === 1 ? "guest" : "guests"} at {menu.table} has gone straight to our kitchen.</p>
              {payment.previousDue > 0 ? (
                <p>This order <strong>{formatINR(payment.total)}</strong> + earlier order <strong>{formatINR(payment.previousDue)}</strong>. Pay <strong>{formatINR(round2(payment.total + payment.previousDue))}</strong> to our staff after your meal.</p>
              ) : (
                <p>Estimated total <strong>{formatINR(payment.total)}</strong> &middot; pay our staff after your meal.</p>
              )}
            </>
          )}
          <button className="btn-primary payment-result__track" onClick={onTrack} autoFocus>Track my order</button>
          <button className="btn-primary payment-result__back" onClick={onClose}>Back to menu</button>
        </div>
      </div>
    );
  }

  if (paymentOpen) {
    const closePayment = () => setPaymentOpen(false);
    return (
      <div className="overlay" onClick={closePayment}>
        <div className="sheet payment" role="dialog" aria-modal="true" aria-labelledby="payment-title" onClick={(event) => event.stopPropagation()}>
          <div className="payment__handle" aria-hidden="true" />
          <div className="payment__header">
            <h2 id="payment-title">Payment</h2>
            <button className="icon-btn" onClick={closePayment} aria-label="Back to your order" autoFocus><CloseIcon size={16} /></button>
          </div>
          <div className="payment__summary">
            <div><small>{menu.name} &middot; {menu.table}{hasPrev && <> &middot; incl. earlier order</>}</small><strong>{formatINR(total)}</strong></div>
            <span>Secure checkout<br />Demo mode</span>
          </div>
          <form className="payment__form" onSubmit={(event) => { event.preventDefault(); void submit(true); }}>
            <fieldset className="payment__methods">
              <legend>Choose a method</legend>
              {PAYMENT_METHODS.map(({ id, label, detail, icon }) => (
                <label key={id} className={`payment__method${method === id ? " is-selected" : ""}`}>
                  <span className="payment__icon">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PAYMENT_ICONS[icon]} /></svg>
                  </span>
                  <span><strong>{label}</strong><small>{detail}</small></span>
                  <input type="radio" name="payment-method" value={id} checked={method === id} onChange={() => setMethod(id)} />
                </label>
              ))}
            </fieldset>
            {method === "upi" && (
              <input className="input payment__upi" aria-label="Demo UPI ID" value={upi} onChange={(event) => setUpi(event.target.value)} required autoComplete="off" spellCheck={false} />
            )}
            <button className="btn-primary payment__submit" type="submit">Pay {formatINR(total)}</button>
            <p className="payment__note">Demo payment. No money is charged. A real payment gateway plugs in here.</p>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Your order" onClick={(e) => e.stopPropagation()}>
        <div className="order__header">
          <div>
            <h2>Your order</h2>
            <p>{menu.table}{isRepeat && lastOrder && <> &middot; {lastOrder.guests} {lastOrder.guests === 1 ? "guest" : "guests"}</>}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </div>

        <div className="order__scroll">
          {lines.map((l) => {
            const it = itemById(l.itemId);
            return (
              <div className="order-line" key={l.key}>
                <span className="order-line__veg"><VegBadge veg={it.veg} /></span>
                <div className="order-line__info">
                  <div className="order-line__name">{it.name}</div>
                  {lineLabel(l) && <div className="order-line__sub">{lineLabel(l)}</div>}
                  <div className="order-line__price">{formatINR(unitPrice(l) * l.qty)}</div>
                </div>
                <div className="stepper stepper--md">
                  <button onClick={() => dec(l.key)} aria-label={l.qty === 1 ? "Remove" : "Remove one"}>
                    {l.qty === 1 ? <TrashIcon /> : <MinusIcon />}
                  </button>
                  <span>{l.qty}</span>
                  <button onClick={() => inc(l.key)} aria-label="Add one"><PlusIcon size={16} /></button>
                </div>
              </div>
            );
          })}

          <button className="add-more" onClick={onClose}><PlusIcon size={18} strokeWidth={2.2} /> Add more items</button>

          {isRepeat ? (
            <PreviousOrders orders={previousOrders} />
          ) : (
            <div ref={guestsRef} tabIndex={-1} className={`guests${guestError ? " guests--error" : ""}`}>
              <div className="guests__title">
                <UsersIcon />
                <span>How many people are at the table?</span>
                <i>*</i>
              </div>
              <div className="guests__ctrl">
                <button className="sq-btn" onClick={() => setGuests((g) => Math.max(1, (g ?? 2) - 1))} aria-label="Fewer guests"><MinusIcon size={18} strokeWidth={2.2} /></button>
                <div className={`guests__num${guests === null ? " is-empty" : ""}`}>{guests ?? "–"}</div>
                <button className="sq-btn" onClick={() => setGuests((g) => Math.min(20, (g ?? 0) + 1))} aria-label="More guests"><PlusIcon size={18} strokeWidth={2.2} /></button>
              </div>
              <div className="guests__chips">
                {GUEST_CHIPS.map((n) => (
                  <button key={n} type="button" className={`chip-num${guests === n ? " is-on" : ""}`} aria-pressed={guests === n} onClick={() => setGuests(n)}>{n}</button>
                ))}
              </div>
              {guestError && <p className="guests__err" role="alert">Please tell us how many people are at the table</p>}
            </div>
          )}

          <label className="field field--tight">
            <span className="field__label">Your name <em>optional</em></span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" />
          </label>

          <label className="field field--tight2">
            <span className="field__label">Note for the kitchen <em>optional</em></span>
            <textarea className="input input--area" placeholder="Allergies, spice level, serve starters first…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
          </label>

          <div className="totals">
            <div className="totals__row"><span>Item total</span><span>{formatINR(round2(subtotal + prevSub))}</span></div>
            {hasPrev && (
              <>
                <div className="totals__row totals__row--sub"><span>This order</span><span>{formatINR(subtotal)}</span></div>
                <div className="totals__row totals__row--sub"><span>Previous order <i className="tag-prev">Unpaid</i></span><span>{formatINR(prevSub)}</span></div>
              </>
            )}
            {(discount > 0 || unpaid.some(o => o.discount)) && (
              <div className="totals__row"><span>Table discount</span><span>-{formatINR(unpaid.reduce((a, o) => a + o.discount, discount))}</span></div>
            )}
            {(service > 0 || unpaid.some(o => o.service)) && (
              <div className="totals__row"><span>Service charge</span><span>{formatINR(unpaid.reduce((a, o) => a + o.service, service))}</span></div>
            )}
            <div className="totals__row"><span>GST ({Number((menu.gstRate * 100).toFixed(2))}%) <small>estimated</small></span><span>{formatINR(round2(gst + prevGst))}</span></div>
            <div className="totals__grand"><span>{hasPrev ? "Total to pay" : "Estimated total"}</span><span>{formatINR(total)}</span></div>
            {hasPrev ? (
              <p className="totals__note">Includes <b>{formatINR(prevDue)}</b> from your earlier order that isn&rsquo;t paid yet.</p>
            ) : (
              <p className="totals__note">Your order goes straight to the kitchen.</p>
            )}
          </div>
        </div>

        <div className="order__footer">
          {error && <p className="guests__err" role="alert">{error}</p>}
          <button disabled={!menu.enabled} className="btn-primary btn-primary--xl" onClick={openPayment}>
            Pay online &middot; {formatINR(total)}
          </button>
          <button disabled={!menu.enabled} className="btn-primary btn-primary--xl order__pay-at-table" onClick={() => submit(false)}>
            Place order, pay at the table
          </button>
        </div>
      </div>
    </div>
  );
}
