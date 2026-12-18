"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatINR, type CategoryId, type MenuItem } from "../../lib/menu";
import { useCart } from "./CartContext";
import FoodArt from "./FoodArt";
import VegBadge from "./VegBadge";
import ItemSheet from "./ItemSheet";
import OrderSheet from "./OrderSheet";
import OrderTrackingSheet, { reviveReceipts, type DemoReceipt } from "./OrderTrackingSheet";
import { ChevronRightIcon, CloseIcon, MinusIcon, PlusIcon, BellIcon, ClockIcon, LeafIcon, SearchIcon, StarIcon, TableIcon } from "./Icons";

import { send, reference, progress } from "../../lib/table-client";

function ItemCard({ item, onOpen }: { item: MenuItem; onOpen: (i: MenuItem) => void }) {
  const { qtyForItem, lastLineKeyForItem, inc, dec, addLine } = useCart();
  const qty = qtyForItem(item.id);
  const hasOptions = !!(item.sizes?.length || item.extras?.length);

  const add = () => {
    if (hasOptions) onOpen(item);
    else addLine({ itemId: item.id, extraIds: [], note: "", qty: 1 });
  };
  const key = lastLineKeyForItem(item.id);

  return (
    <article className="card">
      <div className="card__text">
        <div className="card__meta">
          <VegBadge veg={item.veg} />
          {item.bestseller && <span className="chip-bestseller"><StarIcon /> Bestseller</span>}
        </div>
        <h3 className="card__name" onClick={() => onOpen(item)}>{item.name}</h3>
        <div className="card__price">
          {hasOptions && <span>from</span>}<b>{formatINR(item.price)}</b>
        </div>
        <p className="card__desc">{item.description}</p>
      </div>

      <div className="card__side">
        <button className="card__art" onClick={() => onOpen(item)} aria-label={`View ${item.name}`}>
          <FoodArt item={item} />
        </button>
        <div className="card__action">
          {qty > 0 ? (
            <div className="stepper stepper--sm">
              <button onClick={() => key && dec(key)} aria-label={`Remove one ${item.name}`}><MinusIcon size={15} /></button>
              <span aria-live="polite">{qty}</span>
              <button onClick={() => (hasOptions ? onOpen(item) : key && inc(key))} aria-label={`Add one ${item.name}`}><PlusIcon size={15} /></button>
            </div>
          ) : (
            <button className="add-btn" onClick={add} aria-label={`Add ${item.name}`}>ADD <PlusIcon size={15} /></button>
          )}
          <span className="card__opts" aria-hidden={!hasOptions || qty > 0}>{hasOptions && qty === 0 ? "options" : ""}</span>
        </div>
      </div>
    </article>
  );
}

export default function MenuPage() {
  const { count, subtotal, menu } = useCart();
  const { items: MENU, categories: CATEGORIES } = menu;
  const ORDERS_KEY = 'az-orders-' + menu.topic + '-' + menu.tableId;
  const [query, setQuery] = useState("");
  const [waiterNotice, setWaiterNotice] = useState("");
  const waiterTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (waiterTimer.current !== null) window.clearTimeout(waiterTimer.current);
  }, []);

  const callWaiter = async () => {
    if (waiterNotice) return;
    setWaiterNotice("Calling a waiter...");
    try {
      const response = await send(menu, reference(), { k: "waiter" });
      setWaiterNotice(response.st === "received" ? "Staff notified for " + menu.table : "Please ask staff for help.");
    } catch {
      setWaiterNotice("Unable to reach staff. Please try again.");
    }
    waiterTimer.current = window.setTimeout(() => setWaiterNotice(""), 3500);
  };
  const [vegOnly, setVegOnly] = useState(false);
  const [active, setActive] = useState<CategoryId>(CATEGORIES[0]?.id ?? "");
  const [openItem, setOpenItem] = useState<MenuItem | null>(null);
  useEffect(() => {
    setOpenItem(item => item ? menu.items.find(current => item.id === current.id) ?? null : null);
  }, [menu]);
  const [orderOpen, setOrderOpen] = useState(false);
  // Every order placed from this table in this session, oldest first (restored after a reload).
  const [orders, setOrders] = useState<DemoReceipt[]>([]);
  const [ordersReady, setOrdersReady] = useState(false);
  const receipt = orders.length ? orders[orders.length - 1] : null;
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ORDERS_KEY);
      if (saved) setOrders(reviveReceipts(JSON.parse(saved)));
    } catch { /* storage blocked or corrupt – start fresh */ }
    setOrdersReady(true);
  }, []);
  useEffect(() => {
    if (!ordersReady) return;
    try { window.localStorage.setItem(ORDERS_KEY, JSON.stringify(orders)); } catch { /* ignore */ }
  }, [orders, ordersReady]);
  useEffect(() => {
    if (!orders.length) return;
    let active = true;
    async function refresh() {
      for (const order of orders) {
        if (order.status === "cancelled" || (order.status === "served" && order.paid)) continue;
        const update = await progress(menu.topic, order.ref).catch(() => null);
        if (!active || !update || update.st === "pending") continue;
        if (update.st === order.status && (!update.paid || order.paid)) continue;
        setOrders(list => list.map(o => o.ref !== order.ref ? o : {
          ...o, status: update.st, paid: o.paid || !!update.paid,
          method: update.paid && !o.paid ? "At the table" : o.method,
        }));
      }
    }
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => { active = false; clearInterval(timer); };
  }, [orders, menu.topic]);
  /** Paying online also settles every earlier unpaid order, because its amount was included in this payment. */
  const addOrder = (r: DemoReceipt) =>
    setOrders((prev) => [...(r.paid ? prev.map((o) => (o.paid ? o : { ...o, paid: true, method: r.method })) : prev), r]);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const lockRef = useRef(false);
  const lockTimer = useRef<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MENU.filter((m) => (!vegOnly || m.veg) && (!q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)));
  }, [query, vegOnly, MENU]);

  const sections = CATEGORIES.map((c) => ({ ...c, items: filtered.filter((m) => m.category === c.id) })).filter((s) => s.items.length);
  const available = new Set(sections.map((s) => s.id));
  const filtersOn = query.trim() !== "" || vegOnly;
  const clearFilters = () => { setQuery(""); setVegOnly(false); };

  // scroll-spy + "nav is stuck" shadow
  useEffect(() => {
    const onScroll = () => {
      const nav = navRef.current;
      setStuck(!!nav && nav.getBoundingClientRect().top <= 0);
      if (lockRef.current) return;
      const navH = nav?.offsetHeight ?? 56;
      let cur: CategoryId = sections[0]?.id ?? "rolls";
      for (const s of sections) {
        const el = document.getElementById(`sec-${s.id}`);
        if (el && el.getBoundingClientRect().top <= navH + 24) cur = s.id;
      }
      // the last section is often too short to reach the threshold – activate it at the bottom of the page
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom && sections.length) cur = sections[sections.length - 1].id;
      setActive(cur);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [sections.map((s) => s.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep active chip in view
  useEffect(() => {
    const chip = navRef.current?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    chip?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [active]);

  // lock body scroll while a sheet is open
  useEffect(() => {
    document.body.style.overflow = openItem || orderOpen || trackingOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [openItem, orderOpen, trackingOpen]);

  useEffect(() => () => {
    if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
  }, []);

  const jump = (id: CategoryId) => {
    if (!available.has(id)) return;
    setActive(id);
    lockRef.current = true;
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    lockTimer.current = window.setTimeout(() => { lockRef.current = false; lockTimer.current = null; }, 800);
  };

  return (
    <div className="app">
      <header className="hero">
        <div className="hero__top">
          <span className="table-pill">{menu.table} &middot; Dine-in</span>
          <button className="waiter-link" type="button" onClick={callWaiter}>
            <BellIcon size={13} /> Call waiter
          </button>
        </div>
        <div className="waiter-notice" role="status">
          {waiterNotice && <span>{waiterNotice}</span>}
        </div>
        <h1>{menu.name}</h1>
        <p className="hero__tagline">{menu.tagline}</p>
        <ul className="hero__badges">
          <li><ClockIcon size={12} /> Pay after your meal</li>
          <li><LeafIcon size={12} /> Veg options available</li>
        </ul>
      </header>

      <div className="welcome">
        <TableIcon className="welcome__icon" />
        <div>
          <strong>Order from your table</strong>
          <p>{menu.enabled ? menu.welcome : "Table ordering is paused. Please ask a waiter for help."}</p>
        </div>
      </div>

      <div className="searchrow">
        <label className="search">
          <SearchIcon />
          <input type="search" placeholder="Search the menu" aria-label="Search the menu" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && (
            <button type="button" className="search__clear" onClick={() => setQuery("")} aria-label="Clear search"><CloseIcon size={16} /></button>
          )}
        </label>
        <button type="button" className={`veg-toggle${vegOnly ? " is-on" : ""}`} onClick={() => setVegOnly((v) => !v)} aria-pressed={vegOnly}>
          <VegBadge veg /> Veg only
        </button>
      </div>

      <nav className={`catnav${stuck ? " is-stuck" : ""}`} ref={navRef} aria-label="Menu categories">
        {CATEGORIES.map((c) => (
          <button
            key={c.id} type="button" data-cat={c.id}
            className={`catnav__chip${active === c.id ? " is-active" : ""}`}
            aria-current={active === c.id ? "true" : undefined}
            disabled={!available.has(c.id)}
            onClick={() => jump(c.id)}
          >
            <span className="catnav__icon" aria-hidden="true">{c.icon}</span>{c.label}
          </button>
        ))}
      </nav>

      <main>
        {sections.map((s, i) => (
          <section id={`sec-${s.id}`} key={s.id} className={`section${i === 0 ? " section--first" : ""}`}>
            <h2 className="section__title">{s.label}<span aria-label={`${s.items.length} dishes`}>{s.items.length}</span></h2>
            {s.items.map((it) => <ItemCard key={it.id} item={it} onOpen={setOpenItem} />)}
          </section>
        ))}
        {sections.length === 0 && (
          <div className="empty">
            <p>No dishes match your search.</p>
            {filtersOn && <button type="button" onClick={clearFilters}>Clear search &amp; filters</button>}
          </div>
        )}
      </main>

      <footer className="footer">
        <p>Prices exclude {Number((menu.gstRate * 100).toFixed(2))}% GST. Pay our staff after your meal.</p>
        <p>Need help? Call {menu.phone}</p>
      </footer>

      {count > 0 && (
        <button type="button" className="cartbar" onClick={() => setOrderOpen(true)}>
          <span className="cartbar__text">
            <b>{count} {count === 1 ? "item" : "items"}</b>
            <small>{formatINR(subtotal)} plus taxes</small>
          </span>
          <span className="cartbar__cta">View order <ChevronRightIcon /></span>
        </button>
      )}

      {openItem && <ItemSheet item={openItem} onClose={() => setOpenItem(null)} />}
      {count === 0 && receipt && (
        <button type="button" className="cartbar" onClick={() => setTrackingOpen(true)}>
          <span className="cartbar__text">
            <b>Order {receipt.id} &middot; {receipt.status === "received" ? "Order placed" : receipt.status}</b>
            <small>Tap to track your order</small>
          </span>
          <span className="order-track-link">Track <ChevronRightIcon size={14} /></span>
        </button>
      )}
      {orderOpen && (
        <OrderSheet
          onClose={() => setOrderOpen(false)}
          onOrdered={addOrder}
          previousOrders={orders.filter(o => o.status !== "cancelled")}
          onTrack={() => { setOrderOpen(false); setTrackingOpen(true); }}
        />
      )}
      {trackingOpen && receipt && <OrderTrackingSheet receipt={receipt} onClose={() => setTrackingOpen(false)} />}
    </div>
  );
}
