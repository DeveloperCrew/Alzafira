/* Business logic shared by all modules (global S). Every mutation goes through DB.update(). */
(function () {
  'use strict';

  const ROLES = ['Admin', 'Manager', 'Cashier', 'Kitchen Staff', 'Waiter', 'Inventory Manager'];
  const ALL = ROLES;
  const MGMT = ['Admin', 'Manager'];

  /** Which roles may open each module */
  const MODULE_ACCESS = {
    dashboard: ['Admin', 'Manager', 'Cashier', 'Inventory Manager'],
    pos: ['Admin', 'Manager', 'Cashier', 'Waiter'],
    orders: ['Admin', 'Manager', 'Cashier', 'Waiter', 'Kitchen Staff'],
    billing: ['Admin', 'Manager', 'Cashier'],
    kitchen: ['Admin', 'Manager', 'Kitchen Staff', 'Waiter', 'Cashier'],
    tables: ['Admin', 'Manager', 'Cashier', 'Waiter'],
    reservations: ['Admin', 'Manager', 'Cashier', 'Waiter'],
    menu: ['Admin', 'Manager', 'Inventory Manager'],
    inventory: ['Admin', 'Manager', 'Inventory Manager', 'Kitchen Staff'],
    suppliers: ['Admin', 'Manager', 'Inventory Manager'],
    customers: ['Admin', 'Manager', 'Cashier'],
    staff: ['Admin', 'Manager'],
    expenses: ['Admin', 'Manager'],
    reports: ['Admin', 'Manager'],
    settings: ['Admin', 'Manager'],
    qr: ['Admin', 'Manager']
  };

  /** Fine-grained action permissions */
  const ACTIONS = {
    'order.create': ['Admin', 'Manager', 'Cashier', 'Waiter'],
    'order.cancel': ['Admin', 'Manager', 'Cashier'],
    'order.void': ['Admin', 'Manager', 'Cashier'],
    'order.discount': ['Admin', 'Manager', 'Cashier'],
    'kitchen.update': ['Admin', 'Manager', 'Kitchen Staff', 'Waiter', 'Cashier'],
    'payment.record': ['Admin', 'Manager', 'Cashier'],
    'payment.refund': MGMT,
    'bill.generate': ['Admin', 'Manager', 'Cashier', 'Waiter'],
    'table.manage': ['Admin', 'Manager', 'Cashier', 'Waiter'],
    'table.close': ['Admin', 'Manager', 'Cashier'],
    'menu.edit': ['Admin', 'Manager', 'Inventory Manager'],
    'menu.delete': MGMT,
    'menu.availability': ['Admin', 'Manager', 'Inventory Manager', 'Kitchen Staff'],
    'inventory.edit': ['Admin', 'Manager', 'Inventory Manager'],
    'inventory.wastage': ['Admin', 'Manager', 'Inventory Manager', 'Kitchen Staff'],
    'purchase.edit': ['Admin', 'Manager', 'Inventory Manager'],
    'supplier.pay': MGMT,
    'customer.edit': ['Admin', 'Manager', 'Cashier'],
    'customer.delete': MGMT,
    'staff.edit': MGMT,
    'attendance.edit': MGMT,
    'reservation.edit': ['Admin', 'Manager', 'Cashier', 'Waiter'],
    'expense.edit': MGMT,
    'reports.export': MGMT,
    'settings.edit': ['Admin'],
    'qr.manage': MGMT,
    'data.reset': ['Admin']
  };

  const ORDER_STATUS = {
    new: { label: 'New', cls: 'b-blue' },
    accepted: { label: 'Accepted', cls: 'b-purple' },
    preparing: { label: 'Preparing', cls: 'b-gold' },
    ready: { label: 'Ready', cls: 'b-green' },
    served: { label: 'Served', cls: 'b-teal' },
    completed: { label: 'Completed', cls: 'b-dark' },
    cancelled: { label: 'Cancelled', cls: 'b-red' }
  };
  const KITCHEN_FLOW = ['new', 'accepted', 'preparing', 'ready', 'served'];
  const TYPE_META = {
    'dine-in': { label: 'Dine-in', icon: 'dine', cls: 'b-green' },
    takeaway: { label: 'Takeaway', icon: 'bag', cls: 'b-gold' },
    delivery: { label: 'Delivery', icon: 'bike', cls: 'b-blue' }
  };
  const TABLE_STATUS = {
    available: { label: 'Available', cls: 'b-green' },
    occupied: { label: 'Occupied', cls: 'b-gold' },
    reserved: { label: 'Reserved', cls: 'b-blue' },
    billing: { label: 'Billing', cls: 'b-orange' },
    cleaning: { label: 'Cleaning', cls: 'b-gray' }
  };
  const PAY_STATUS = {
    unpaid: { label: 'Unpaid', cls: 'b-red' },
    partial: { label: 'Partially paid', cls: 'b-gold' },
    paid: { label: 'Paid', cls: 'b-green' },
    refunded: { label: 'Refunded', cls: 'b-gray' },
    part_refunded: { label: 'Part refunded', cls: 'b-purple' },
    void: { label: 'Void', cls: 'b-gray' }
  };
  const DELIVERY_STATUS = {
    pending: { label: 'Awaiting dispatch', cls: 'b-gray' },
    dispatched: { label: 'Out for delivery', cls: 'b-blue' },
    delivered: { label: 'Delivered', cls: 'b-green' },
    cancelled: { label: 'Cancelled', cls: 'b-red' }
  };
  const RES_STATUS = {
    pending: { label: 'Pending', cls: 'b-gold' },
    confirmed: { label: 'Confirmed', cls: 'b-blue' },
    seated: { label: 'Seated', cls: 'b-green' },
    completed: { label: 'Completed', cls: 'b-dark' },
    cancelled: { label: 'Cancelled', cls: 'b-red' }
  };
  const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Staff salaries', 'Raw materials', 'Delivery expenses', 'Maintenance', 'Packaging', 'Marketing', 'Other expenses'];
  const MOVE_TYPES = {
    purchase: { label: 'Purchase received', cls: 'b-green' },
    in: { label: 'Stock in', cls: 'b-green' },
    out: { label: 'Stock out', cls: 'b-gold' },
    wastage: { label: 'Wastage', cls: 'b-red' },
    consumption: { label: 'Recipe consumption', cls: 'b-blue' },
    reversal: { label: 'Returned (cancel/void)', cls: 'b-teal' },
    adjust: { label: 'Adjustment', cls: 'b-purple' }
  };

  const err = (msg) => { const e = new Error(msg); e.userMessage = msg; return e; };
  const now = () => new Date().toISOString();
  const imgCache = {};

  const S = {
    ROLES, MODULE_ACCESS, ACTIONS, ORDER_STATUS, KITCHEN_FLOW, TYPE_META, TABLE_STATUS, PAY_STATUS, DELIVERY_STATUS, RES_STATUS, EXPENSE_CATEGORIES, MOVE_TYPES,
    err,

    /* ================= Session & permissions ================= */
    userId() {
      let id = null;
      try { id = sessionStorage.getItem('irg_user'); } catch (e) { /* ignore */ }
      const u = id && DB.staffById(id);
      if (u && u.active) return id;
      return DB.state.session.userId;
    },
    user() { return DB.staffById(S.userId()) || { id: null, name: 'Guest', role: 'Waiter' }; },
    setUser(id) {
      try { sessionStorage.setItem('irg_user', id); } catch (e) { /* ignore */ }
      DB.update(s => { s.session.userId = id; }, { reason: 'user' });
    },
    canView(module) { const r = MODULE_ACCESS[module]; return !r || r.includes(S.user().role); },
    can(action) { const r = ACTIONS[action]; return !r || r.includes(S.user().role); },
    /** Returns true if allowed; otherwise shows a toast explaining why. */
    guard(action) {
      if (S.can(action)) return true;
      UI.toast('Your role (' + S.user().role + ') is not allowed to do this. Switch user to continue.', 'warn');
      return false;
    },
    rolesFor(action) { return ACTIONS[action] || ALL; },

    /* ================= Formatting ================= */
    formatOrderNo(seq, st) {
      st = st || DB.state.settings;
      const d = new Date();
      const date = st.includeDate ? '-' + String(d.getFullYear()).slice(2) + U.pad(d.getMonth() + 1) + U.pad(d.getDate()) : '';
      return (st.orderPrefix || 'ORD') + date + '-' + U.pad(seq, Number(st.seqPadding) || 4);
    },
    formatInvoiceNo(seq, st) {
      st = st || DB.state.settings;
      return (st.invoicePrefix || 'INV') + '-' + new Date().getFullYear() + '-' + U.pad(seq, Math.max(5, Number(st.seqPadding) || 4));
    },
    badge(map, key, dot = true) {
      const m = map[key] || { label: key || '—', cls: 'b-gray' };
      return '<span class="badge ' + m.cls + '">' + (dot ? '<span class="bdot"></span>' : '') + U.esc(m.label) + '</span>';
    },
    statusBadge(st) { return S.badge(ORDER_STATUS, st); },
    typeBadge(type) { const m = TYPE_META[type] || TYPE_META['dine-in']; return '<span class="badge ' + m.cls + '">' + I(m.icon) .replace('class="ic ', 'class="ic xs ') + m.label + '</span>'; },
    payBadge(o) { return S.badge(PAY_STATUS, S.payStatus(o)); },
    staffName(id) { const s = DB.staffById(id); return s ? s.name : '—'; },
    catName(id) { const c = DB.category(id); return c ? c.name : 'Uncategorised'; },
    tableLabel(id) { const t = DB.table(id); return t ? t.number : '—'; },
    orderTitle(o) {
      if (o.type === 'dine-in') return 'Table ' + S.tableLabel(o.tableId);
      return o.customer && o.customer.name ? o.customer.name : TYPE_META[o.type].label;
    },

    /* ================= Product images (generated artwork unless uploaded) ================= */
    img(p) {
      if (!p) return '';
      if (p.image) return p.image;
      const key = p.id + (p.emoji || '') + p.categoryId;
      if (imgCache[key]) return imgCache[key];
      const pal = {
        cat_rolls: ['#FBEBD0', '#EBC489'], cat_shawarma: ['#F7E2C2', '#DDAA6B'], cat_grills: ['#F8D6BC', '#D9895B'],
        cat_platters: ['#EFE1CE', '#C9A57A'], cat_combos: ['#E1EFE3', '#A9CDB2'], cat_beverages: ['#DDF0F2', '#9FCBD3'],
        cat_desserts: ['#F7E3E8', '#DDA9B6'], cat_extras: ['#FAEDC0', '#E6C46A']
      }[p.categoryId] || (() => { const c = U.colorFor(p.categoryId || p.name); return ['#EEF4F0', c + '88']; })();
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' +
        '<defs><radialGradient id="g" cx="35%" cy="30%" r="90%"><stop offset="0" stop-color="' + pal[0] + '"/><stop offset="1" stop-color="' + pal[1] + '"/></radialGradient>' +
        '<pattern id="p" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 14h28" stroke="#fff" stroke-opacity=".18" stroke-width="2"/></pattern></defs>' +
        '<rect width="400" height="300" fill="url(#g)"/><rect width="400" height="300" fill="url(#p)"/>' +
        '<ellipse cx="200" cy="238" rx="118" ry="20" fill="#000" fill-opacity=".10"/>' +
        '<circle cx="200" cy="150" r="96" fill="#fff" fill-opacity=".38"/>' +
        '<text x="200" y="152" font-size="120" text-anchor="middle" dominant-baseline="central">' + (p.emoji || '🍽️') + '</text></svg>';
      return (imgCache[key] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    },

    /* ================= Recipes, stock & product availability ================= */
    itemCost(p, mult = 1, addons = []) {
      let c = 0;
      (p.recipe || []).forEach(r => { const ing = DB.ingredient(r.ingredientId); if (ing) c += ing.costPerUnit * r.qty * mult; });
      addons.forEach(a => { const ing = a.ingredientId && DB.ingredient(a.ingredientId); if (ing) c += ing.costPerUnit * (a.qty || 0); });
      return U.round2(c);
    },
    /** Ingredient requirements for a list of order items: { ingredientId: qty } */
    requirements(items) {
      const need = {};
      items.forEach(it => {
        const p = DB.product(it.productId);
        if (p) (p.recipe || []).forEach(r => { need[r.ingredientId] = (need[r.ingredientId] || 0) + r.qty * (it.mult || 1) * it.qty; });
        (it.addons || []).forEach(a => { if (a.ingredientId) need[a.ingredientId] = (need[a.ingredientId] || 0) + (a.qty || 0) * it.qty; });
      });
      return need;
    },
    /** Returns array of shortages [{ingredient, need, have}] */
    checkStock(items) {
      const need = S.requirements(items);
      return Object.keys(need).map(id => ({ ingredient: DB.ingredient(id), need: U.round3(need[id]), have: DB.ingredient(id) ? DB.ingredient(id).stock : 0 }))
        .filter(x => x.ingredient && x.need > x.have + 1e-9);
    },
    /** Can at least one unit of the product be made from current stock? */
    productStockIssue(p) {
      if (!p.recipe || !p.recipe.length) return null;
      const short = p.recipe.filter(r => { const ing = DB.ingredient(r.ingredientId); return ing && ing.stock < r.qty; });
      return short.length ? short.map(r => DB.ingredient(r.ingredientId).name) : null;
    },
    productState(p) {
      if (!p.available) return { ok: false, label: 'Unavailable', cls: 'b-gray' };
      if (p.soldOut) return { ok: false, label: 'Sold out', cls: 'b-red' };
      const issue = S.productStockIssue(p);
      if (issue && DB.state.settings.autoSoldOut) {
        return DB.state.settings.stockPolicy === 'block' ? { ok: false, label: 'Out of stock', cls: 'b-red', issue } : { ok: true, label: 'Low stock', cls: 'b-gold', issue };
      }
      return { ok: true };
    },
    ingStatus(ing) {
      if (ing.stock < 0) return { key: 'negative', label: 'Negative', cls: 'b-red' };
      if (ing.stock === 0) return { key: 'out', label: 'Out of stock', cls: 'b-red' };
      if (ing.stock <= ing.minStock) return { key: 'low', label: 'Low stock', cls: 'b-gold' };
      return { key: 'ok', label: 'In stock', cls: 'b-green' };
    },
    lowStock() { return DB.state.ingredients.filter(i => i.stock <= i.minStock); },

    /** Internal: apply a stock movement inside a DB.update mutator */
    _move(s, ingredientId, type, qty, ref, note) {
      const ing = s.ingredients.find(i => i.id === ingredientId);
      if (!ing) return;
      ing.stock = U.round3(ing.stock + qty);
      s.stockMoves.push({ id: U.uid('mv'), ingredientId, type, qty: U.round3(qty), balance: ing.stock, at: now(), ref: ref || '', note: note || '', by: S.userId() });
      if (ing.stock <= ing.minStock && !ing.lowAlerted) {
        ing.lowAlerted = true;
        S._notify(s, 'stock', (ing.stock < 0 ? 'Negative stock: ' : 'Low stock: ') + ing.name, 'Only ' + U.qty(ing.stock, ing.unit) + ' left (minimum ' + U.qty(ing.minStock, ing.unit) + ')', '#/inventory');
      } else if (ing.stock > ing.minStock) ing.lowAlerted = false;
      if (s.stockMoves.length > 3000) s.stockMoves.splice(0, s.stockMoves.length - 3000);
    },
    _deduct(s, order, items) {
      const need = S.requirements(items);
      Object.keys(need).forEach(id => S._move(s, id, 'consumption', -need[id], order.orderNo, 'Recipe consumption'));
    },
    _restock(s, order, items, note) {
      const need = S.requirements(items);
      Object.keys(need).forEach(id => S._move(s, id, 'reversal', need[id], order.orderNo, note || 'Returned to stock'));
    },
    adjustStock(ingredientId, type, qty, note, unitCost) {
      return DB.update(s => {
        const ing = s.ingredients.find(i => i.id === ingredientId);
        if (!ing) throw err('Ingredient not found');
        let signed = Math.abs(qty);
        if (type === 'out' || type === 'wastage') signed = -signed;
        if (type === 'adjust') signed = qty - ing.stock; // qty = counted stock
        if (signed < 0 && ing.stock + signed < 0 && s.settings.stockPolicy === 'block') throw err('Not enough ' + ing.name + ' in stock (' + U.qty(ing.stock, ing.unit) + '). Stock policy prevents negative stock.');
        if ((type === 'in') && unitCost > 0 && ing.stock + signed > 0) {
          ing.costPerUnit = U.round2(((Math.max(0, ing.stock) * ing.costPerUnit) + signed * unitCost) / (Math.max(0, ing.stock) + signed));
        }
        S._move(s, ingredientId, type, signed, '', note);
        return ing;
      });
    },

    /* ================= Order building ================= */
    buildItem(p, { variantId, addonIds = [], qty = 1, note = '' } = {}) {
      const v = p.variants.length ? (p.variants.find(x => x.id === variantId) || p.variants[0]) : null;
      const addons = p.addons.filter(a => addonIds.includes(a.id));
      return {
        id: U.uid('it'), productId: p.id, name: p.name, categoryId: p.categoryId,
        variant: v ? v.name : null, variantId: v ? v.id : null, mult: v ? Number(v.mult) || 1 : 1,
        addons: addons.map(a => ({ id: a.id, name: a.name, price: Number(a.price) || 0, ingredientId: a.ingredientId || null, qty: Number(a.qty) || 0 })),
        unitPrice: U.round2((v ? Number(v.price) : Number(p.price)) + U.sum(addons, a => a.price)),
        qty: Math.max(1, Math.round(qty)), note: note || '', kotId: null,
        unitCost: S.itemCost(p, v ? Number(v.mult) || 1 : 1, addons)
      };
    },

    /** Totals for an order (or a draft with the same shape) */
    totals(o) {
      const subtotal = U.round2(U.sum(o.items || [], i => i.unitPrice * i.qty));
      let discount = 0;
      if (o.discount && o.discount.value > 0) {
        discount = o.discount.type === 'percent' ? subtotal * Math.min(100, o.discount.value) / 100 : Math.min(o.discount.value, subtotal);
      }
      discount = U.round2(discount);
      const after = U.round2(subtotal - discount);
      const service = o.type === 'dine-in' ? U.round2(after * (Number(o.serviceRate) || 0) / 100) : 0;
      const taxable = U.round2(after + service);
      const tax = U.round2(taxable * (Number(o.taxRate) || 0) / 100);
      const cgst = U.round2(tax / 2), sgst = U.round2(tax - cgst);
      const delivery = o.type === 'delivery' ? U.round2(Number(o.deliveryCharge) || 0) : 0;
      const grand = U.round2(taxable + tax + delivery);
      const paid = U.round2(U.sum(o.payments || [], p => p.amount));
      const refunded = U.round2(U.sum(o.refunds || [], r => r.amount));
      const due = U.round2(Math.max(0, grand - paid));
      const cost = U.round2(U.sum(o.items || [], i => (i.unitCost || 0) * i.qty));
      const itemsCount = U.sum(o.items || [], i => i.qty);
      return { subtotal, discount, after, service, taxable, tax, cgst, sgst, delivery, grand, paid, refunded, due, cost, itemsCount, change: U.round2(Math.max(0, paid - grand)) };
    },
    payStatus(o) {
      if (o.status === 'cancelled') { const t = S.totals(o); return t.paid > 0 ? (t.refunded >= t.paid ? 'refunded' : 'part_refunded') : 'void'; }
      const t = S.totals(o);
      if (t.refunded > 0) return t.refunded >= t.paid - 0.005 ? 'refunded' : 'part_refunded';
      if (t.paid >= t.grand - 0.005 && t.grand > 0) return 'paid';
      if (t.paid > 0) return 'partial';
      return 'unpaid';
    },
    activeOrders() { return DB.state.orders.filter(o => o.status !== 'completed' && o.status !== 'cancelled'); },
    orderKots(o) { return DB.state.kots.filter(k => k.orderId === o.id); },

    _notify(s, type, title, message, link) {
      s.notifications.unshift({ id: U.uid('ntf'), type, title, message, at: now(), read: false, link: link || '' });
      if (s.notifications.length > 200) s.notifications.length = 200;
    },

    _recompute(s, order) {
      if (order.status === 'completed' || order.status === 'cancelled') return;
      const kots = s.kots.filter(k => k.orderId === order.id && k.status !== 'cancelled');
      if (!kots.length) return;
      const idx = Math.min(...kots.map(k => KITCHEN_FLOW.indexOf(k.status)));
      const st = KITCHEN_FLOW[Math.max(0, idx)];
      if (st !== order.status) {
        order.status = st;
        order.timeline.push({ status: st, at: now(), by: S.userId() });
      }
      order.updatedAt = now();
    },

    _sendKot(s, order, items) {
      s.counters.kot++;
      const kot = { id: U.uid('kot'), kotNo: s.counters.kot, orderId: order.id, itemIds: items.map(i => i.id), status: 'new', createdAt: now(), acceptedAt: null, preparingAt: null, readyAt: null, servedAt: null };
      items.forEach(i => { i.kotId = kot.id; });
      s.kots.push(kot);
      S._deduct(s, order, items);
      order.stockDeducted = true;
      return kot;
    },

    /**
     * Create an order from a POS draft and send its items to the kitchen.
     * draft: { type, tableId, guests, customer:{name,phone,address}, saveCustomer, pickupTime, delivery:{address,instructions}, items, discount, notes, deliveryCharge }
     */
    createOrder(draft) {
      if (!draft.items || !draft.items.length) throw err('Add at least one item.');
      return DB.update(s => S._createOrderIn(s, draft), { reason: 'order' });
    },
    /** Internal: build an order inside a DB.update mutator (shared by the POS and QR table ordering). */
    _createOrderIn(s, draft) {
        const st = s.settings;
        let table = null;
        if (draft.type === 'dine-in') {
          table = s.tables.find(t => t.id === draft.tableId);
          if (!table) throw err('Select a table for dine-in orders.');
          if (table.orderId) throw err('Table ' + table.number + ' already has an open order.');
          if (table.status === 'cleaning' && !draft.allowCleaning) throw err('Table ' + table.number + ' is being cleaned.');
        }
        // customer link / auto-create
        let customerId = draft.customerId || null;
        const cust = draft.customer || { name: '', phone: '', address: '' };
        if (!customerId && cust.phone) {
          const digits = cust.phone.replace(/\D/g, '');
          const existing = s.customers.find(c => c.phone.replace(/\D/g, '') === digits);
          if (existing) customerId = existing.id;
          else if (draft.saveCustomer && cust.name) {
            const c = { id: U.uid('cus'), name: cust.name, phone: cust.phone, email: '', address: cust.address || '', notes: '', createdAt: now() };
            s.customers.push(c); customerId = c.id;
          }
        }
        if (customerId && draft.type === 'delivery' && cust.address) {
          const c = s.customers.find(x => x.id === customerId); if (c && !c.address) c.address = cust.address;
        }
        s.counters.order++;
        const order = {
          id: U.uid('ord'), orderNo: S.formatOrderNo(s.counters.order, st), type: draft.type, status: 'new',
          tableId: table ? table.id : null, guests: Number(draft.guests) || (table ? table.guests : 0) || 0,
          customerId, customer: { name: cust.name || '', phone: cust.phone || '', address: cust.address || '' },
          pickupTime: draft.type === 'takeaway' ? (draft.pickupTime || '') : '',
          delivery: draft.type === 'delivery' ? { address: (draft.delivery && draft.delivery.address) || cust.address || '', instructions: (draft.delivery && draft.delivery.instructions) || '', status: 'pending', rider: '' } : null,
          items: draft.items.map(i => ({ ...i, id: U.uid('it') })),
          discount: draft.discount && draft.discount.value > 0 ? { ...draft.discount } : null,
          taxRate: Number(st.taxRate) || 0, serviceRate: draft.type === 'dine-in' ? Number(st.serviceCharge) || 0 : 0,
          deliveryCharge: draft.type === 'delivery' ? Number(draft.deliveryCharge) || 0 : 0,
          notes: draft.notes || '', createdBy: S.userId(), createdAt: now(), updatedAt: now(),
          timeline: [{ status: 'new', at: now(), by: S.userId() }], invoiceNo: null, billedAt: null, payments: [], refunds: [],
          completedAt: null, cancelledAt: null, cancelReason: ''
        };
        s.orders.push(order);
        const kot = S._sendKot(s, order, order.items);
        if (table) {
          table.status = 'occupied'; table.orderId = order.id; table.occupiedAt = table.occupiedAt || now();
          table.guests = order.guests; table.reservationId = table.reservationId || null;
        }
        if (!draft.silent) S._notify(s, 'order', 'New order ' + order.orderNo, TYPE_META[order.type].label + (table ? ' · Table ' + table.number : '') + ' · ' + order.items.length + ' item(s) sent to kitchen (KOT #' + kot.kotNo + ')', '#/kitchen');
        return draft.withKot ? { order, kot } : order;
    },

    /** Add more items to an existing order (new kitchen ticket) */
    addItems(orderId, items) {
      if (!items.length) throw err('Add at least one item.');
      return DB.update(s => {
        const order = s.orders.find(o => o.id === orderId);
        if (!order) throw err('Order not found.');
        if (order.status === 'completed' || order.status === 'cancelled') throw err('This order is already ' + order.status + '.');
        const newItems = items.map(i => ({ ...i, id: U.uid('it') }));
        order.items.push(...newItems);
        const kot = S._sendKot(s, order, newItems);
        // back to kitchen flow
        const prev = order.status;
        order.status = 'new';
        if (prev !== 'new') order.timeline.push({ status: 'new', at: now(), by: S.userId(), note: 'Additional items (KOT #' + kot.kotNo + ')' });
        if (order.tableId) { const t = s.tables.find(x => x.id === order.tableId); if (t && t.status === 'billing') t.status = 'occupied'; }
        order.updatedAt = now();
        S._notify(s, 'order', 'Additional items · ' + order.orderNo, newItems.length + ' item(s) added' + (order.tableId ? ' for Table ' + S.tableLabel(order.tableId) : '') + ' (KOT #' + kot.kotNo + ')', '#/kitchen');
        return { order, kot };
      }, { reason: 'order' });
    },

    /** Move a kitchen ticket to a stage (default: next stage) */
    advanceKot(kotId, to) {
      return DB.update(s => {
        const kot = s.kots.find(k => k.id === kotId);
        if (!kot) throw err('Ticket not found.');
        const order = s.orders.find(o => o.id === kot.orderId);
        if (!order || order.status === 'cancelled') throw err('This order was cancelled.');
        const idx = KITCHEN_FLOW.indexOf(kot.status);
        const target = to || KITCHEN_FLOW[Math.min(idx + 1, KITCHEN_FLOW.length - 1)];
        const tIdx = KITCHEN_FLOW.indexOf(target);
        kot.status = target;
        KITCHEN_FLOW.forEach((st, i) => { if (i > 0) { if (i <= tIdx && !kot[st + 'At']) kot[st + 'At'] = now(); if (i > tIdx) kot[st + 'At'] = null; } });
        const before = order.status;
        S._recompute(s, order);
        if (target === 'ready' && order.status === 'ready' && before !== 'ready') {
          S._notify(s, 'ready', 'Order ready ' + order.orderNo, S.orderTitle(order) + ' – ready to ' + (order.type === 'dine-in' ? 'serve' : order.type === 'takeaway' ? 'hand over' : 'dispatch'), '#/orders?id=' + order.id);
        }
        if (target === 'served' && order.type === 'delivery' && order.delivery && order.delivery.status === 'pending' && order.status === 'served') order.delivery.status = 'dispatched';
        return { kot, order };
      }, { reason: 'kitchen' });
    },

    updateDelivery(orderId, status, rider) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o || !o.delivery) throw err('Not a delivery order.');
        o.delivery.status = status;
        if (rider !== undefined) o.delivery.rider = rider;
        if (status === 'dispatched' || status === 'delivered') {
          s.kots.filter(k => k.orderId === o.id && k.status !== 'cancelled').forEach(k => { if (k.status !== 'served') { k.status = 'served'; k.servedAt = now(); k.readyAt = k.readyAt || now(); } });
          S._recompute(s, o);
        }
        o.timeline.push({ status: 'delivery:' + status, at: now(), by: S.userId() });
        return o;
      }, { reason: 'order' });
    },

    voidItem(orderId, itemId, restock = true) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        const it = o.items.find(i => i.id === itemId);
        if (!it) throw err('Item not found.');
        if (o.items.length === 1) throw err('This is the only item – cancel the order instead.');
        const kot = s.kots.find(k => k.id === it.kotId);
        if (kot && ['ready', 'served'].includes(kot.status)) throw err('Item is already prepared and cannot be voided.');
        const remaining = o.items.filter(i => i.id !== itemId);
        if (S.totals({ ...o, items: remaining }).grand < S.totals(o).paid - 0.005) throw err('Amount already paid exceeds the new total. Refund first.');
        if (restock && o.stockDeducted) S._restock(s, o, [it], 'Item voided');
        o.items = remaining;
        if (kot) { kot.itemIds = kot.itemIds.filter(id => id !== itemId); if (!kot.itemIds.length) s.kots.splice(s.kots.indexOf(kot), 1); }
        o.timeline.push({ status: 'void', at: now(), by: S.userId(), note: 'Voided ' + it.qty + ' × ' + it.name });
        S._recompute(s, o);
        return o;
      }, { reason: 'order' });
    },

    cancelOrder(orderId, reason, restock) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        if (o.status === 'completed') throw err('Completed orders cannot be cancelled. Record a refund instead.');
        if (o.status === 'cancelled') throw err('Order is already cancelled.');
        const t = S.totals(o);
        if (t.paid - t.refunded > 0.005) throw err('This order has ' + U.money(t.paid - t.refunded) + ' collected. Refund the payment before cancelling.');
        o.status = 'cancelled'; o.cancelledAt = now(); o.cancelReason = reason || '';
        o.timeline.push({ status: 'cancelled', at: now(), by: S.userId(), note: reason });
        if (o.delivery) o.delivery.status = 'cancelled';
        s.kots.filter(k => k.orderId === o.id).forEach(k => { k.status = 'cancelled'; });
        if (restock && o.stockDeducted) { S._restock(s, o, o.items, 'Order cancelled'); o.stockDeducted = false; }
        s.tables.filter(tb => tb.orderId === o.id).forEach(tb => S._freeTable(s, tb));
        S._notify(s, 'cancel', 'Order cancelled ' + o.orderNo, (reason || 'No reason given') + ' · ' + S.orderTitle(o), '#/orders?id=' + o.id);
        return o;
      }, { reason: 'order' });
    },

    applyDiscount(orderId, discount) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        if (o.status === 'completed' || o.status === 'cancelled') throw err('Order is closed.');
        o.discount = discount && discount.value > 0 ? discount : null;
        if (S.totals(o).grand < S.totals(o).paid - 0.005) throw err('Discount would make the total lower than the amount already paid.');
        o.timeline.push({ status: 'discount', at: now(), by: S.userId(), note: discount && discount.value > 0 ? (discount.type === 'percent' ? discount.value + '%' : U.money(discount.value)) + ' discount' : 'Discount removed' });
        return o;
      }, { reason: 'order' });
    },

    generateBill(orderId) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        if (o.status === 'cancelled') throw err('Order is cancelled.');
        if (!o.invoiceNo) { s.counters.invoice++; o.invoiceNo = S.formatInvoiceNo(s.counters.invoice, s.settings); }
        o.billedAt = now();
        if (o.tableId) { const t = s.tables.find(x => x.id === o.tableId); if (t && t.status === 'occupied') t.status = 'billing'; }
        const tot = S.totals(o);
        if (tot.due > 0) S._notify(s, 'payment', 'Payment pending', 'Bill ' + o.invoiceNo + ' · ' + S.orderTitle(o) + ' · ' + U.money(tot.due) + ' due', '#/billing');
        o.timeline.push({ status: 'billed', at: now(), by: S.userId(), note: o.invoiceNo });
        return o;
      }, { reason: 'billing' });
    },

    /** Record a (simulated) payment. pay: {amount, method, ref, tendered} */
    _applyPayment(s, o, pay) {
      const t = S.totals(o);
      const amount = U.round2(pay.amount);
      if (!(amount > 0)) throw err('Enter an amount greater than zero.');
      if (amount > t.due + 0.005) throw err('Amount exceeds the balance due (' + U.money(t.due) + ').');
      if (!o.invoiceNo) { s.counters.invoice++; o.invoiceNo = S.formatInvoiceNo(s.counters.invoice, s.settings); o.billedAt = now(); }
      o.payments.push({ id: U.uid('pay'), amount, method: pay.method, ref: pay.ref || '', tendered: pay.tendered || null, at: now(), by: S.userId() });
      o.timeline.push({ status: 'payment', at: now(), by: S.userId(), note: U.money(amount) + ' via ' + pay.method });
      o.updatedAt = now();
    },

    recordPayment(orderId, pay, opts = {}) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        if (o.status === 'cancelled') throw err('Order is cancelled.');
        S._applyPayment(s, o, pay);
        const after = S.totals(o);
        if (opts.complete && after.due <= 0) {
          if (o.tableId && o.type === 'dine-in') S._closeTableOf(s, o);
          else S._complete(s, o);
        }
        return o;
      }, { reason: 'payment' });
    },

    refund(orderId, { amount, method, reason }) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        const t = S.totals(o);
        const amt = U.round2(amount);
        const refundable = U.round2(t.paid - t.refunded);
        if (!(amt > 0)) throw err('Enter a refund amount.');
        if (amt > refundable + 0.005) throw err('You can refund at most ' + U.money(refundable) + '.');
        if (!reason) throw err('Please enter a reason for the refund.');
        o.refunds.push({ id: U.uid('ref'), amount: amt, method, reason, at: now(), by: S.userId() });
        o.timeline.push({ status: 'refund', at: now(), by: S.userId(), note: U.money(amt) + ' – ' + reason });
        return o;
      }, { reason: 'payment' });
    },

    canComplete(o) {
      if (o.status === 'completed' || o.status === 'cancelled') return { ok: false, reason: 'Order is already ' + o.status + '.' };
      const t = S.totals(o);
      if (t.due > 0.005) return { ok: false, reason: U.money(t.due) + ' is still due. Record the payment first.' };
      const idx = KITCHEN_FLOW.indexOf(o.status);
      if (idx < KITCHEN_FLOW.indexOf('ready')) return { ok: false, reason: 'The kitchen has not marked this order ready yet.' };
      return { ok: true };
    },
    _complete(s, o) {
      s.kots.filter(k => k.orderId === o.id && k.status !== 'cancelled').forEach(k => { if (k.status !== 'served') { k.status = 'served'; k.servedAt = now(); k.readyAt = k.readyAt || now(); } });
      if (o.delivery && o.delivery.status !== 'delivered') o.delivery.status = 'delivered';
      o.status = 'completed'; o.completedAt = now(); o.updatedAt = now();
      o.timeline.push({ status: 'completed', at: now(), by: S.userId() });
    },
    completeOrder(orderId) {
      return DB.update(s => {
        const o = s.orders.find(x => x.id === orderId);
        if (!o) throw err('Order not found.');
        const c = S.canComplete(o);
        if (!c.ok) throw err(c.reason);
        if (o.tableId && o.type === 'dine-in' && s.tables.find(t => t.orderId === o.id)) S._closeTableOf(s, o);
        else S._complete(s, o);
        return o;
      }, { reason: 'order' });
    },

    /* ================= Tables ================= */
    tableOrder(t) { return t && t.orderId ? DB.order(t.orderId) : null; },
    _freeTable(s, t) {
      const next = s.settings.cleanAfterClose ? 'cleaning' : 'available';
      s.tables.filter(x => x.mergedInto === t.id).forEach(x => { x.mergedInto = null; x.orderId = null; x.occupiedAt = null; x.guests = 0; x.status = next; });
      t.orderId = null; t.occupiedAt = null; t.guests = 0; t.mergedInto = null; t.status = next;
      if (t.reservationId) {
        const r = s.reservations.find(x => x.id === t.reservationId);
        if (r && r.status === 'seated') r.status = 'completed';
        t.reservationId = null;
      }
    },
    _closeTableOf(s, o) {
      const t = s.tables.find(x => x.id === o.tableId && x.orderId === o.id);
      S._complete(s, o);
      if (t) S._freeTable(s, t);
    },
    openTable(tableId, guests) {
      return DB.update(s => {
        const t = s.tables.find(x => x.id === tableId);
        if (!t) throw err('Table not found.');
        if (!['available', 'reserved'].includes(t.status)) throw err('Table ' + t.number + ' is ' + t.status + '.');
        if (guests > t.capacity + 2) throw err('Table ' + t.number + ' seats ' + t.capacity + '. Merge tables for larger groups.');
        t.status = 'occupied'; t.occupiedAt = now(); t.guests = Number(guests) || t.capacity; t.orderId = null;
        if (t.reservationId) { const r = s.reservations.find(x => x.id === t.reservationId); if (r && ['pending', 'confirmed'].includes(r.status)) r.status = 'seated'; }
        return t;
      }, { reason: 'table' });
    },
    setTableStatus(tableId, status) {
      return DB.update(s => {
        const t = s.tables.find(x => x.id === tableId);
        if (!t) throw err('Table not found.');
        if (t.orderId && status === 'available') throw err('Table ' + t.number + ' has an open order. Close or transfer it first.');
        if (t.mergedInto && status === 'available') { t.mergedInto = null; t.orderId = null; }
        t.status = status;
        if (status === 'available' || status === 'cleaning') { t.occupiedAt = null; t.guests = 0; if (status === 'available' && t.reservationId) { const r = s.reservations.find(x => x.id === t.reservationId); if (!r || !['pending', 'confirmed'].includes(r.status)) t.reservationId = null; else t.reservationId = null; } }
        return t;
      }, { reason: 'table' });
    },
    transferTable(fromId, toId) {
      return DB.update(s => {
        const from = s.tables.find(x => x.id === fromId), to = s.tables.find(x => x.id === toId);
        if (!from || !to) throw err('Table not found.');
        if (from.mergedInto) throw err('Table ' + from.number + ' is merged into ' + S.tableLabel(from.mergedInto) + '. Transfer the main table instead.');
        if (to.status !== 'available' && to.status !== 'reserved') throw err('Table ' + to.number + ' is not available.');
        to.status = from.status; to.orderId = from.orderId; to.occupiedAt = from.occupiedAt; to.guests = from.guests;
        s.tables.filter(x => x.mergedInto === from.id).forEach(x => { x.mergedInto = to.id; x.orderId = to.orderId; });
        const o = s.orders.find(x => x.id === from.orderId);
        if (o) { o.tableId = to.id; o.timeline.push({ status: 'transfer', at: now(), by: S.userId(), note: 'Moved from ' + from.number + ' to ' + to.number }); }
        from.orderId = null; from.occupiedAt = null; from.guests = 0; from.status = s.settings.cleanAfterClose ? 'cleaning' : 'available';
        return to;
      }, { reason: 'table' });
    },
    /** Merge `sourceId` into `targetId`: items move to the target's order, source table is linked. */
    mergeTables(targetId, sourceId) {
      return DB.update(s => {
        const target = s.tables.find(x => x.id === targetId), source = s.tables.find(x => x.id === sourceId);
        if (!target || !source || target === source) throw err('Choose two different tables.');
        if (source.mergedInto || target.mergedInto) throw err('One of these tables is already merged.');
        if (s.tables.some(x => x.mergedInto === source.id)) throw err('Table ' + source.number + ' has tables merged into it. Pick it as the main table instead.');
        if (source.status === 'cleaning' || target.status === 'cleaning') throw err('Tables being cleaned cannot be merged.');
        const so = s.orders.find(o => o.id === source.orderId), to = s.orders.find(o => o.id === target.orderId);
        if (so && so.payments.length) throw err('Table ' + source.number + ' already has payments recorded and cannot be merged.');
        if (so && to) {
          to.items.push(...so.items);
          s.kots.filter(k => k.orderId === so.id).forEach(k => { k.orderId = to.id; });
          to.guests = (to.guests || 0) + (so.guests || 0);
          to.timeline.push({ status: 'merge', at: now(), by: S.userId(), note: 'Merged ' + so.orderNo + ' from ' + source.number });
          s.orders.splice(s.orders.indexOf(so), 1);
          S._recompute(s, to);
        } else if (so && !to) {
          so.tableId = target.id; target.orderId = so.id;
          so.timeline.push({ status: 'merge', at: now(), by: S.userId(), note: 'Moved to ' + target.number + ' (merged)' });
        }
        if (target.status === 'available' || target.status === 'reserved') { target.status = 'occupied'; target.occupiedAt = source.occupiedAt || now(); }
        target.guests = (target.guests || 0) + (source.guests || 0);
        source.mergedInto = target.id; source.status = 'occupied'; source.orderId = target.orderId; source.occupiedAt = source.occupiedAt || now();
        return target;
      }, { reason: 'table' });
    },
    unmergeTable(tableId) {
      return DB.update(s => {
        const t = s.tables.find(x => x.id === tableId);
        if (!t || !t.mergedInto) throw err('Table is not merged.');
        t.mergedInto = null; t.orderId = null; t.occupiedAt = null; t.guests = 0; t.status = 'cleaning';
        return t;
      }, { reason: 'table' });
    },
    closeTable(tableId) {
      return DB.update(s => {
        const t = s.tables.find(x => x.id === tableId);
        if (!t) throw err('Table not found.');
        if (t.mergedInto) throw err('Close the main table ' + S.tableLabel(t.mergedInto) + ' instead.');
        const o = s.orders.find(x => x.id === t.orderId);
        if (o) {
          const tot = S.totals(o);
          if (tot.due > 0.005) throw err(U.money(tot.due) + ' is still due on Table ' + t.number + '. Collect payment before closing.');
          S._complete(s, o);
        }
        S._freeTable(s, t);
        return t;
      }, { reason: 'table' });
    },

    /* ================= Purchases ================= */
    poTotals(po) {
      const ordered = U.round2(U.sum(po.items, i => i.qty * i.unitCost));
      const received = U.round2(U.sum(po.items, i => i.receivedQty * i.unitCost));
      const paid = U.round2(U.sum(po.payments || [], p => p.amount));
      const payable = po.status === 'cancelled' ? received : received;
      return { ordered, received, paid, outstanding: U.round2(Math.max(0, payable - paid)), advance: U.round2(Math.max(0, paid - payable)) };
    },
    supplierStats(supId) {
      const pos = DB.state.purchases.filter(p => p.supplierId === supId);
      const t = pos.map(S.poTotals);
      return { count: pos.length, ordered: U.sum(t, x => x.ordered), received: U.sum(t, x => x.received), paid: U.sum(t, x => x.paid), outstanding: U.sum(t, x => x.outstanding), pending: pos.filter(p => p.status === 'pending' || p.status === 'partial').length };
    },
    receivePurchase(poId, qtys) {
      return DB.update(s => {
        const po = s.purchases.find(p => p.id === poId);
        if (!po) throw err('Purchase order not found.');
        if (po.status === 'cancelled' || po.status === 'received') throw err('This purchase order is ' + po.status + '.');
        let any = false;
        po.items.forEach((it, idx) => {
          const q = U.round3(Number(qtys[idx]) || 0);
          if (q < 0) throw err('Received quantity cannot be negative.');
          if (q > U.round3(it.qty - it.receivedQty) + 1e-9) throw err('Cannot receive more than ordered for ' + (DB.ingredient(it.ingredientId) || {}).name + '.');
          if (q > 0) {
            any = true;
            const ing = s.ingredients.find(i => i.id === it.ingredientId);
            if (ing) { // weighted-average cost
              const base = Math.max(0, ing.stock);
              ing.costPerUnit = U.round2((base * ing.costPerUnit + q * it.unitCost) / (base + q));
            }
            it.receivedQty = U.round3(it.receivedQty + q);
            S._move(s, it.ingredientId, 'purchase', q, po.poNumber, 'Received from ' + ((s.suppliers.find(x => x.id === po.supplierId) || {}).name || 'supplier'));
          }
        });
        if (!any) throw err('Enter at least one received quantity.');
        po.status = po.items.every(i => i.receivedQty >= i.qty - 1e-9) ? 'received' : 'partial';
        po.receivedAt = now();
        return po;
      }, { reason: 'inventory' });
    },
    paySupplier(poId, { amount, method, note }) {
      return DB.update(s => {
        const po = s.purchases.find(p => p.id === poId);
        if (!po) throw err('Purchase order not found.');
        const t = S.poTotals(po);
        const amt = U.round2(amount);
        if (!(amt > 0)) throw err('Enter an amount.');
        const maxPay = U.round2(t.ordered - t.paid);
        if (amt > maxPay + 0.005) throw err('Payment exceeds the order value (max ' + U.money(maxPay) + ').');
        po.payments = po.payments || [];
        po.payments.push({ id: U.uid('sp'), amount: amt, method, note: note || '', at: now(), by: S.userId() });
        return po;
      }, { reason: 'purchase' });
    },

    /* ================= Reservations ================= */
    reservationConflict(r, excludeId) {
      if (!r.tableId) return null;
      const start = U.minutesOf(r.time), end = start + (Number(r.duration) || 90);
      return DB.state.reservations.find(x => x.id !== excludeId && x.tableId === r.tableId && x.date === r.date && ['pending', 'confirmed', 'seated'].includes(x.status) && (() => {
        const xs = U.minutesOf(x.time), xe = xs + (Number(x.duration) || 90);
        return start < xe && xs < end;
      })()) || null;
    },

    /* ================= Periodic housekeeping (runs every 30 s in each tab) ================= */
    housekeeping() {
      const st = DB.state;
      const nowMs = Date.now();
      const alertMs = (Number(st.settings.kitchenAlertMins) || 8) * 60000;
      const waiting = st.kots.filter(k => k.status === 'new' && !k.alerted && nowMs - new Date(k.createdAt).getTime() > alertMs);
      const today = U.dayKey(new Date());
      const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
      const toReserve = st.reservations.filter(r => r.status === 'confirmed' && r.date === today && r.tableId && U.minutesOf(r.time) - nowMin <= 60 && U.minutesOf(r.time) - nowMin > -30)
        .filter(r => { const t = DB.table(r.tableId); return t && t.status === 'available'; });
      const stale = st.tables.filter(t => t.status === 'reserved' && t.reservationId && (() => { const r = DB.find('reservations', t.reservationId); return !r || ['cancelled', 'completed'].includes(r.status); })());
      if (!waiting.length && !toReserve.length && !stale.length) return;
      DB.update(s => {
        waiting.forEach(w => {
          const k = s.kots.find(x => x.id === w.id); if (!k) return;
          k.alerted = true;
          const o = s.orders.find(x => x.id === k.orderId);
          if (o && o.status !== 'cancelled') S._notify(s, 'kitchen', 'Kitchen order waiting', 'KOT #' + k.kotNo + ' (' + o.orderNo + ', ' + S.orderTitle(o) + ') not accepted for ' + Math.round((nowMs - new Date(k.createdAt).getTime()) / 60000) + ' min', '#/kitchen');
        });
        toReserve.forEach(r => { const t = s.tables.find(x => x.id === r.tableId); if (t && t.status === 'available') { t.status = 'reserved'; t.reservationId = r.id; } });
        stale.forEach(x => { const t = s.tables.find(y => y.id === x.id); if (t && t.status === 'reserved') { t.status = 'available'; t.reservationId = null; } });
      }, { reason: 'housekeeping' });
    },

    /* ================= Analytics ================= */
    ordersIn(range, includeCancelled = false) {
      const a = range.start.getTime(), b = range.end.getTime();
      return DB.state.orders.filter(o => { const t = new Date(o.createdAt).getTime(); return t >= a && t <= b && (includeCancelled || o.status !== 'cancelled'); });
    },
    paymentsIn(range) {
      const out = [];
      DB.state.orders.forEach(o => {
        o.payments.forEach(p => { if (U.inRange(p.at, range)) out.push({ ...p, kind: 'payment', order: o }); });
        o.refunds.forEach(r => { if (U.inRange(r.at, range)) out.push({ ...r, kind: 'refund', order: o }); });
      });
      return U.sortBy(out, x => x.at, -1);
    },
    expensesIn(range) { return DB.state.expenses.filter(e => { const d = U.parseDay(e.date); return d >= U.startOfDay(range.start) && d <= range.end; }); },

    /** Full financial summary for a date range */
    summary(range) {
      const all = S.ordersIn(range, true);
      const orders = all.filter(o => o.status !== 'cancelled');
      const cancelled = all.filter(o => o.status === 'cancelled');
      const acc = { gross: 0, discounts: 0, netSales: 0, service: 0, delivery: 0, tax: 0, billed: 0, cogs: 0, refunds: 0, refundsExTax: 0, due: 0 };
      orders.forEach(o => {
        const t = S.totals(o);
        acc.gross += t.subtotal; acc.discounts += t.discount; acc.netSales += t.after; acc.service += t.service; acc.delivery += t.delivery;
        acc.tax += t.tax; acc.billed += t.grand; acc.cogs += t.cost; acc.due += t.due;
      });
      const pays = S.paymentsIn(range);
      const collected = U.sum(pays.filter(p => p.kind === 'payment'), p => p.amount);
      const refunds = pays.filter(p => p.kind === 'refund');
      acc.refunds = U.sum(refunds, r => r.amount);
      acc.refundsExTax = U.sum(refunds, r => r.amount / (1 + (Number(r.order.taxRate) || 0) / 100));
      const expenses = U.sum(S.expensesIn(range), e => e.amount);
      const revenue = acc.netSales + acc.service + acc.delivery - acc.refundsExTax;
      const grossProfit = revenue - acc.cogs;
      const profit = grossProfit - expenses;
      Object.keys(acc).forEach(k => { acc[k] = U.round2(acc[k]); });
      return {
        ...acc, orders, cancelled, all, collected: U.round2(collected), expenses: U.round2(expenses),
        revenue: U.round2(revenue), grossProfit: U.round2(grossProfit), profit: U.round2(profit),
        count: orders.length, avg: orders.length ? U.round2(acc.billed / orders.length) : 0,
        completed: orders.filter(o => o.status === 'completed').length,
        pending: orders.filter(o => o.status !== 'completed').length,
        margin: revenue > 0 ? profit / revenue * 100 : 0
      };
    },

    productSales(orders) {
      const m = {};
      orders.forEach(o => {
        const t = S.totals(o);
        const factor = t.subtotal > 0 ? t.after / t.subtotal : 1;
        o.items.forEach(i => {
          const k = i.productId;
          const r = m[k] || (m[k] = { productId: k, name: i.name, categoryId: i.categoryId, qty: 0, gross: 0, net: 0, cost: 0, orders: 0 });
          r.qty += i.qty; r.gross += i.unitPrice * i.qty; r.net += i.unitPrice * i.qty * factor; r.cost += (i.unitCost || 0) * i.qty; r.orders++;
        });
      });
      return U.sortBy(Object.values(m), r => r.qty, -1);
    },

    /** Sales series: per hour for single-day ranges, otherwise per day */
    salesSeries(range) {
      const orders = S.ordersIn(range);
      if (range.days <= 1) {
        const hours = []; for (let h = 10; h <= 23; h++) hours.push(h);
        const by = {}; orders.forEach(o => { const h = new Date(o.createdAt).getHours(); by[h] = (by[h] || 0) + S.totals(o).grand; });
        return { labels: hours.map(h => (h % 12 || 12) + (h < 12 ? 'a' : 'p')), full: hours.map(h => U.pad(h) + ':00 – ' + U.pad(h + 1) + ':00'), values: hours.map(h => U.round2(by[h] || 0)), counts: hours.map(h => orders.filter(o => new Date(o.createdAt).getHours() === h).length) };
      }
      const days = U.eachDay(range);
      const by = {}, cnt = {};
      orders.forEach(o => { const k = U.dayKey(o.createdAt); by[k] = (by[k] || 0) + S.totals(o).grand; cnt[k] = (cnt[k] || 0) + 1; });
      return { labels: days.map(d => days.length > 10 ? U.parseDay(d).getDate() + '' : U.weekday(U.parseDay(d)) + ' ' + U.parseDay(d).getDate()), full: days.map(d => U.fmtDate(U.parseDay(d))), values: days.map(d => U.round2(by[d] || 0)), counts: days.map(d => cnt[d] || 0) };
    },

    customerStats(cid) {
      const orders = DB.state.orders.filter(o => o.customerId === cid && o.status !== 'cancelled');
      const spend = U.sum(orders, o => S.totals(o).grand);
      const fav = S.productSales(orders).slice(0, 3);
      const last = orders.length ? U.sortBy(orders, o => o.createdAt, -1)[0].createdAt : null;
      return { orders, count: orders.length, spend: U.round2(spend), avg: orders.length ? spend / orders.length : 0, fav, last };
    }
  };

  window.S = S;
})();
