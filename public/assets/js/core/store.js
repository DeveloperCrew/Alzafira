/* LocalStorage-backed data store (global DB). All writes go through DB.update() for safe, atomic saves. */
(function () {
  'use strict';

  const KEY = 'irg_rms_v1';
  const BACKUP_KEY = 'irg_rms_corrupt_backup';
  const COLLECTIONS = ['categories', 'products', 'ingredients', 'stockMoves', 'suppliers', 'purchases', 'customers', 'staff', 'shifts', 'attendance', 'tables', 'orders', 'kots', 'expenses', 'reservations', 'notifications'];

  const listeners = new Set();
  let lastSaved = '';

  const DB = {
    state: null,
    warnings: [],

    /** Load from LocalStorage, repairing or reseeding when data is missing/corrupt. */
    load() {
      let raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { DB.warnings.push('LocalStorage is not available – data will not persist in this browser session.'); }
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || !parsed.settings) throw new Error('Invalid shape');
          DB.state = DB.repair(parsed);
          lastSaved = raw;
          return;
        } catch (e) {
          try { localStorage.setItem(BACKUP_KEY, raw); } catch (_) { /* ignore */ }
          DB.warnings.push('Stored data was unreadable and has been replaced with fresh demo data. A backup copy of the damaged data was kept.');
        }
      }
      DB.state = DB.repair(SEED.build());
      DB.save();
    },

    /** Fill any missing collections / settings with defaults so older or partial data still works. */
    repair(s) {
      const defaults = SEED.defaultSettings();
      s.settings = Object.assign({}, defaults, s.settings || {});
      if (s.settings.name === 'Istanbul Rolls & Grills') {
        s.settings.name = defaults.name;
        if (s.settings.orderPrefix === 'IRG') s.settings.orderPrefix = defaults.orderPrefix;
        if (s.settings.email === 'hello@istanbulrolls.example') s.settings.email = defaults.email;
        if (s.settings.receiptFooter?.includes('@istanbulrollsgrills')) s.settings.receiptFooter = defaults.receiptFooter;
        for (const staff of s.staff || []) {
          if (staff?.email) staff.email = staff.email.replace('@istanbulrolls.example', '@alzafira.example');
        }
        for (const product of s.products || []) {
          if (product?.name === 'Istanbul Mixed Grill Platter') product.name = 'Al Zafira Mixed Grill Platter';
        }
      }
      if (!Array.isArray(s.settings.paymentMethods) || !s.settings.paymentMethods.length) s.settings.paymentMethods = defaults.paymentMethods;
      COLLECTIONS.forEach(c => { if (!Array.isArray(s[c])) s[c] = []; s[c] = s[c].filter(x => x && typeof x === 'object' && x.id); });
      if (!s.categories.length) s.categories = SEED.CATEGORIES.map(c => ({ ...c }));
      s.counters = Object.assign({ order: 1000, invoice: 2400, kot: 0, po: 100 }, s.counters || {});
      s.session = s.session || {};
      if (!s.staff.find(x => x.id === s.session.userId)) s.session.userId = (s.staff.find(x => x.role === 'Admin' && x.active) || s.staff[0] || {}).id || null;
      // integrity: tables pointing at missing orders
      s.tables.forEach(t => {
        if (t.orderId && !s.orders.find(o => o.id === t.orderId)) { t.orderId = null; if (t.status === 'occupied' || t.status === 'billing') t.status = 'available'; }
        if (t.mergedInto && !s.tables.find(x => x.id === t.mergedInto)) t.mergedInto = null;
      });
      s.orders.forEach(o => {
        o.items = Array.isArray(o.items) ? o.items : [];
        o.payments = Array.isArray(o.payments) ? o.payments : [];
        o.refunds = Array.isArray(o.refunds) ? o.refunds : [];
        o.timeline = Array.isArray(o.timeline) ? o.timeline : [];
        o.customer = o.customer || { name: '', phone: '', address: '' };
      });
      s.products.forEach(p => { p.variants = p.variants || []; p.addons = p.addons || []; p.recipe = p.recipe || []; if (p.qrMenu === undefined) p.qrMenu = true; });
      // QR table ordering: private ordering channel for this restaurant + processed-order log
      if (!/^[a-z0-9]{12,48}$/.test(s.settings.qrTopic || '')) s.settings.qrTopic = DB.newTopic();
      s.qrInbox = Array.isArray(s.qrInbox) ? s.qrInbox.filter(x => x && x.ref) : [];
      return s;
    },

    save() {
      try {
        const str = JSON.stringify(DB.state);
        localStorage.setItem(KEY, str);
        lastSaved = str;
        return true;
      } catch (e) {
        const quota = e && (e.name === 'QuotaExceededError' || e.code === 22);
        if (window.UI) UI.toast(quota ? 'Storage is full – remove large product images or export & reset data.' : 'Could not save data: ' + e.message, 'error');
        return false;
      }
    },

    /**
     * Apply a mutation atomically. If the mutator throws, or the save fails, state is rolled back.
     * Returns the mutator's return value.
     */
    update(mutator, opts = {}) {
      const snapshot = JSON.stringify(DB.state);
      let result;
      try {
        result = mutator(DB.state);
        DB.state.updatedAt = new Date().toISOString();
        if (!DB.save()) throw new Error('save failed');
      } catch (e) {
        DB.state = JSON.parse(snapshot);
        if (e.message !== 'save failed') {
          if (!e.userMessage) console.error(e);
          if (window.UI && !opts.quiet) UI.toast(e.userMessage || ('Action failed: ' + e.message), 'error');
        }
        throw e;
      }
      if (!opts.silent) DB.emit(opts.reason || 'update');
      return result;
    },

    /** Random, hard-to-guess channel name for QR table ordering */
    newTopic() {
      const a = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(a);
      return 'irg' + Array.from(a, b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    },
    /** QR settings survive a demo reset so printed table QR codes keep working */
    _keepQr(s, old) {
      if (old && old.settings) ['qrTopic', 'qrBaseUrl'].forEach(k => { if (old.settings[k]) s.settings[k] = old.settings[k]; });
      if (old && Array.isArray(old.qrInbox)) s.qrInbox = old.qrInbox.map(x => ({ ...x, orderId: null, kotId: null }));
      return s;
    },

    reset() {
      const old = DB.state;
      DB.state = DB._keepQr(DB.repair(SEED.build()), old);
      DB.save();
      DB.emit('reset');
    },

    clearAll() {
      const s = SEED.build();
      const keep = { settings: s.settings, categories: s.categories, staff: s.staff, shifts: s.shifts, tables: s.tables.map(t => ({ ...t, status: 'available', orderId: null, occupiedAt: null, reservationId: null, mergedInto: null, guests: 0 })) };
      COLLECTIONS.forEach(c => { s[c] = keep[c] || []; });
      s.counters = { order: 1000, invoice: 2400, kot: 0, po: 100 };
      DB.state = DB._keepQr(DB.repair(s), DB.state); DB.save(); DB.emit('reset');
    },

    exportJSON() { return JSON.stringify(DB.state, null, 2); },
    importJSON(str) {
      const parsed = JSON.parse(str);
      if (!parsed || !parsed.settings || !Array.isArray(parsed.orders)) throw new Error('This file is not a valid backup.');
      DB.state = DB.repair(parsed); DB.save(); DB.emit('reset');
    },

    sizeKB() { return Math.round((lastSaved.length * 2) / 1024); },

    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit(reason) { listeners.forEach(fn => { try { fn(reason); } catch (e) { console.error(e); } }); },

    /* ---------- lookups ---------- */
    find(col, id) { return id ? DB.state[col].find(x => x.id === id) || null : null; },
    product(id) { return DB.find('products', id); },
    ingredient(id) { return DB.find('ingredients', id); },
    table(id) { return DB.find('tables', id); },
    order(id) { return DB.find('orders', id); },
    customer(id) { return DB.find('customers', id); },
    staffById(id) { return DB.find('staff', id); },
    supplier(id) { return DB.find('suppliers', id); },
    category(id) { return DB.find('categories', id); },
    kot(id) { return DB.find('kots', id); }
  };

  /* Cross-tab sync: when another tab (e.g. the kitchen screen) saves, reload here. */
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || e.newValue === lastSaved) return;
    try {
      DB.state = DB.repair(JSON.parse(e.newValue));
      lastSaved = e.newValue;
      DB.emit('sync');
    } catch (err) { console.warn('Ignored unreadable sync payload', err); }
  });

  window.DB = DB;
})();
