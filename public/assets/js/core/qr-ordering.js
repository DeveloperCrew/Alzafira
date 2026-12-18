/*
 * QR table ordering – restaurant side (global QR).
 *  - builds and publishes the guest menu (Admin chooses which products appear)
 *  - receives orders from guests' phones and sends them straight to the kitchen
 *  - publishes kitchen progress back to the guest
 *  - renders table QR codes
 * Only one open tab per browser talks to the ordering server (Web Locks leader election);
 * other tabs see the results through the normal LocalStorage sync.
 */
(function () {
  'use strict';

  const K = { menu: 'az_menu', status: 'az_status', key: 'az_manager_key' };
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  const err = S.err;
  const nowIso = () => new Date().toISOString();

  let leader = false;
  let lastMenu = '';
  let sending = null;
  const sent = new Map();

  function setStatus(patch) {
    const cur = ls(K.status, {});
    lsSet(K.status, Object.assign(cur, patch, { at: Date.now() }));
  }

  const QR = {
    get topic() { return DB.state.settings.qrTopic; },
    baseUrl() {
      const custom = (DB.state.settings.qrBaseUrl || '').trim();
      if (custom) {
        try {
          const address = new URL(custom);
          if (['http:', 'https:'].includes(address.protocol)) return address.origin + '/';
        } catch { /* Use the local address when an imported setting is invalid. */ }
      }
      const url = new URL(location.origin);
      const lan = QR.status().lan;
      if (lan && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) url.hostname = lan;
      return url.href;
    },
    tableUrl(t) {
      const query = new URLSearchParams({ k: QR.topic, t: t.id, n: t.number });
      return QR.baseUrl() + 'order?' + query;
    },
    /** Returns a warning when phones would not be able to open the QR links. */
    urlWarning() {
      const b = QR.baseUrl();
      if (!b) return 'This app is opened as a local file, so phones cannot open the QR links. Publish the site (for example on GitHub Pages) and enter its address in QR Table Ordering → Setup, or open the app from that address.';
      try {
        const h = new URL(b).hostname;
        if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return 'QR links point to ' + h + ', which only works on this computer. Enter the public website address in QR Table Ordering → Setup so phones can open the menu.';
      } catch (e) { return 'The website address is not a valid URL.'; }
      return '';
    },
    /** SVG markup for a QR code. */
    svg(text, size = 160, label = 'QR code') {
      if (!text || typeof qrcode !== 'function') return '<div class="qr-missing">' + I('qr') + '<span>Set the website address to generate QR codes</span></div>';
      const q = qrcode(0, 'M');
      q.addData(text, 'Byte');
      q.make();
      const n = q.getModuleCount(), pad = 4, w = n + pad * 2;
      let d = '';
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + pad) + ' ' + (r + pad) + 'h1v1h-1z';
      return '<svg class="qr-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + w + '" width="' + size + '" height="' + size + '" shape-rendering="crispEdges" role="img" aria-label="' + U.esc(label) + '"><rect width="' + w + '" height="' + w + '" fill="#fff"/><path d="' + d + '" fill="#17231E"/></svg>';
    },

    /* ---------------- Guest menu ---------------- */
    menuProducts() {
      return DB.state.products.filter(p => p.available && p.qrMenu !== false && S.productState(p).ok);
    },
    menuPayload() {
      const { settings, tables, categories } = DB.state;
      const products = QR.menuProducts();
      const option = o => ({ id: o.id, label: o.name, price: Number(o.price) });
      return {
        name: settings.name, tagline: settings.tagline, phone: settings.phone,
        welcome: settings.qrWelcome, enabled: settings.qrEnabled,
        gstRate: Number(settings.taxRate) / 100, serviceRate: Number(settings.serviceCharge) / 100,
        tables: tables.map(t => {
          const active = t.mergedInto ? DB.table(t.mergedInto) : t;
          const order = active?.orderId ? DB.order(active.orderId) : null;
          const totals = order && S.totals(order);
          const gstRate = Number(order?.taxRate ?? settings.taxRate) / 100;
          const serviceRate = Number(order?.serviceRate ?? settings.serviceCharge) / 100;
          // Carry forward fractions of a paisa so tax on repeat orders matches the combined bill.
          return {
            id: t.id, number: t.number,
            serviceRemainder: totals ? totals.after * serviceRate - totals.service : 0,
            taxRemainder: totals ? totals.taxable * gstRate - totals.tax : 0,
            discountRate: order?.discount?.type === 'percent' ? order.discount.value / 100 : 0,
            gstRate, serviceRate
          };
        }),
        categories: categories.filter(c => products.some(p => p.categoryId === c.id))
          .map(c => ({ id: c.id, label: c.name, icon: c.icon || '' })),
        items: products.map(p => ({
          id: p.id, category: p.categoryId, name: p.name, art: p.emoji,
          description: p.description || '', price: Number(p.variants[0]?.price ?? p.price),
          veg: p.veg, bestseller: p.bestseller, sizes: p.variants.map(option), extras: p.addons.map(option),
          sizeTitle: p.id === 'p_softdrink' ? 'Choose a flavour' : undefined,
          image: p.image || undefined
        }))
      };
    },
    menuInfo() { return ls(K.menu, null); },
    async publishMenu() {
      if (sending) await sending;
      lastMenu = '';
      return QR.sync();
    },

    /* ---------------- Incoming orders ---------------- */
    /** Validate a guest order and send it to the kitchen. Returns { order, kot, table, added }. */
    accept(d) {
      return DB.update(s => {
        const st = s.settings;
        if (!st.qrEnabled) throw err('Ordering from the table is paused right now. Please ask our staff to take your order.');
        let t = s.tables.find(x => x.id === d.tb);
        if (!t) throw err('This QR code is no longer linked to a table. Please ask our staff for help.');
        const scanned = t;
        if (t.mergedInto) t = s.tables.find(x => x.id === t.mergedInto) || t;
        const guests = Math.round(Number(d.g));
        if (!(guests >= 1 && guests <= 50)) throw err('Please enter how many guests are at the table.');
        if (!Array.isArray(d.items) || !d.items.length) throw err('Your order is empty.');
        if (d.items.length > 40) throw err('That is a very large order. Please ask our staff to help you.');
        const items = d.items.map(x => {
          const p = s.products.find(pp => pp.id === x.p);
          if (!p || !p.available || p.qrMenu === false) throw err((p ? p.name : 'One of the items') + ' is no longer on the menu. Please remove it and order again.');
          const state = S.productState(p);
          if (!state.ok) throw err(p.name + ' is ' + state.label.toLowerCase() + ' right now. Please remove it and order again.');
          const qty = Math.round(Number(x.q));
          if (!(qty >= 1 && qty <= 50)) throw err('Please choose a quantity between 1 and 50 for ' + p.name + '.');
          if (x.v && !p.variants.find(v => v.id === x.v)) throw err('The size you chose for ' + p.name + ' is no longer available. Please add it again.');
          const addonIds = x.a.filter(id => p.addons.some(a => a.id === id));
          if (addonIds.length !== x.a.length || (!x.v && p.variants.length)) throw err('Options changed. Refresh the menu and try again.');
          return S.buildItem(p, { variantId: x.v, addonIds, qty, note: String(x.nt || '').trim().slice(0, 120) });
        });
        if (st.stockPolicy === 'block' && S.checkStock(items).length) throw err('Sorry, we do not have enough stock to make this whole order right now. Please reduce the quantities or ask our staff.');

        const name = String(d.n || '').trim().slice(0, 40);
        const note = String(d.note || '').trim().slice(0, 200);
        const open = t.orderId ? s.orders.find(o => o.id === t.orderId && o.status !== 'completed' && o.status !== 'cancelled') : null;
        const before = open ? S.totals(open) : { grand: 0, due: 0 };
        let order, kot;
        if (open) {
          order = open;
          order.items.push(...items);
          kot = S._sendKot(s, order, items);
          order.status = 'new';
          order.timeline.push({ status: 'new', at: nowIso(), by: null, note: 'Guest added items from the table QR (KOT #' + kot.kotNo + ')' });
          order.guests = Math.max(order.guests || 0, guests);
          t.guests = Math.max(t.guests || 0, guests);
          if (t.status === 'billing') t.status = 'occupied';
          if (name && !order.customer.name) order.customer.name = name;
          order.updatedAt = nowIso();
        } else {
          if (t.orderId) t.orderId = null; // stale link to a finished order
          const r = S._createOrderIn(s, { type: 'dine-in', tableId: t.id, guests, customer: { name, phone: '', address: '' }, items, notes: note, allowCleaning: true, silent: true, withKot: true });
          order = r.order; kot = r.kot;
          order.source = 'qr'; order.createdBy = null;
          order.timeline[0].by = null; order.timeline[0].note = 'Placed by the guest from the table QR code';
        }
        const totals = S.totals(order);
        const amount = U.round2(totals.grand - before.grand);
        if (Math.abs(amount - d.total) > 0.005) throw err('The bill has changed. Refresh the menu or ask a waiter for the current total.');
        if (d.method) {
          const previous = s.qrInbox.filter(x => x.orderId === order.id && !x.paid && d.previous.includes(x.ref));
          const payment = U.round2(amount + U.sum(previous, x => x.total));
          if (payment !== d.payment || payment > totals.due) throw err('Your outstanding balance changed. Please check with staff.');
          if (!st.paymentMethods.some(m => m.id === d.method && m.enabled)) throw err('Please choose another payment method.');
          S._applyPayment(s, order, { amount: payment, method: d.method, ref: 'QR ' + d.ref });
          previous.forEach(x => { x.paid = true; });
        }
        kot.source = 'qr'; kot.guests = guests;
        if (open && note) kot.note = note;
        const count = U.sum(items, i => i.qty);
        S._notify(s, 'qr', 'QR order · Table ' + t.number + (scanned !== t ? ' (via ' + scanned.number + ')' : ''), guests + ' guest' + (guests === 1 ? '' : 's') + ' · ' + count + ' item' + (count === 1 ? '' : 's') + ' sent to the kitchen (KOT #' + kot.kotNo + ')' + (name ? ' · ' + name : ''), '#/kitchen');
        s.qrInbox.unshift({ id: d.ref, ref: d.ref, total: amount, paid: !!d.method, at: nowIso(), ok: true, orderId: order.id, orderNo: order.orderNo, kotId: kot.id, kotNo: kot.kotNo, table: t.number, guests, items: count, amount: U.round2(U.sum(items, i => i.unitPrice * i.qty)), name, added: !!open });
        if (s.qrInbox.length > 300) s.qrInbox.length = 300;
        return { order, kot, table: t, added: !!open };
      }, { reason: 'qr', quiet: true });
    },

    reject(d, message, table) {
      try {
        DB.update(s => {
          const tn = table || (s.tables.find(t => t.id === d.tb) || {}).number || '';
          S._notify(s, 'qr', 'QR order not accepted' + (tn ? ' · Table ' + tn : ''), 'The guest was told: ' + message, '#/qr?tab=orders');
          s.qrInbox.unshift({ id: d.ref, ref: d.ref, at: nowIso(), ok: false, msg: message, table: tn || '—', guests: Number(d.g) || 0, items: Array.isArray(d.items) ? U.sum(d.items, i => Number(i.q) || 0) : 0, name: String(d.n || '').slice(0, 40) });
          if (s.qrInbox.length > 300) s.qrInbox.length = 300;
        }, { reason: 'qr' });
      } catch (e) { /* ignore */ }
    },

    handle(d) {
      if (DB.state.qrInbox.some(x => x.ref === d.ref)) return;
      if (d.k === 'waiter') {
        if (DB.state.notifications.some(n => n.ref === d.ref)) return;
        DB.update(s => {
          const table = s.tables.find(t => t.id === d.tb);
          if (!table) throw err('Table unavailable.');
          S._notify(s, 'qr', 'Waiter requested', 'Table ' + table.number + ' needs assistance.', '#/tables');
          s.notifications[0].ref = d.ref;
        }, { reason: 'qr' });
        return;
      }
      try {
        QR.accept(d);
      } catch (e) {
        QR.reject(d, e.userMessage || 'The kitchen could not accept your order. Please ask staff for help.');
      }
    },

    updates() {
      const updates = [];
      for (const entry of DB.state.qrInbox) {
        const { ref, orderNo, kotId, orderId } = entry;
        if (Date.now() - Date.parse(entry.at) > 86400000) continue;
        const order = DB.order(orderId);
        const kot = DB.kot(kotId);
        const cancelled = !order || !kot || order.status === 'cancelled';
        const status = cancelled ? 'cancelled' : kot.status === 'new' ? 'received' : kot.status;
        const update = entry.ok
          ? { ref, st: status, no: orderNo, paid: entry.paid || !!order && S.totals(order).due === 0 }
          : { ref, st: 'rejected', msg: entry.msg };
        if (sent.get(ref) !== JSON.stringify(update)) updates.push(update);
      }
      for (const n of DB.state.notifications) {
        if (n.ref && !sent.has(n.ref)) updates.push({ ref: n.ref, st: 'received' });
      }
      return updates;
    },

    async exchange(flush = true) {
      let secret = ls(K.key, null);
      if (!secret) {
        secret = DB.newTopic() + DB.newTopic();
        lsSet(K.key, secret);
      }
      const topic = QR.topic;
      const menu = QR.menuPayload();
      const signature = JSON.stringify([topic, menu]);
      const changed = signature !== lastMenu;
      const updates = QR.updates();
      const response = await fetch('/api/table', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-manager-key': secret },
        body: JSON.stringify({ topic, updates, menu: changed ? menu : undefined }),
        signal: AbortSignal.timeout(10000)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (topic !== QR.topic || result.publish) { lastMenu = ''; return; }
      setStatus({ conn: 'live', error: '', lan: result.lan });
      if (changed) {
        lastMenu = signature;
        lsSet(K.menu, { at: Date.now(), products: menu.items.length });
      }
      for (const update of updates) sent.set(update.ref, JSON.stringify(update));
      for (const request of result.pending) QR.handle(request);
      if (flush && result.pending.length && QR.updates().length) await QR.exchange(false);
    },

    sync() {
      if (!sending) {
        sending = QR.exchange().catch(error => {
          setStatus({ conn: 'reconnecting', error: error.message });
          throw error;
        }).finally(() => { sending = null; });
      }
      return sending;
    },
    isLeader() { return leader; },
    status() { return ls(K.status, {}); },
    start() {
      const become = () => {
        leader = true;
        const sync = () => QR.sync().catch(() => {});
        sync();
        DB.on(sync);
        setInterval(sync, 1500);
        window.addEventListener('online', sync);
      };
      if (navigator.locks) navigator.locks.request('az-table-orders', () => new Promise(() => become()));
      else become();
    }
  };

  window.QR = QR;
})();
