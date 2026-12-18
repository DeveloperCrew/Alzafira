/* POS / Order taking */
(function () {
  'use strict';
  window.Views = window.Views || {};

  const KEY = 'irg_pos_draft';
  const ui = { cat: 'all', q: '', cartOpen: false, vegOnly: false };
  let draft = null;
  let root = null;

  function blankDraft(type) {
    const st = DB.state.settings;
    return {
      type: type || 'dine-in', tableId: null, guests: 2, customerId: null,
      customer: { name: '', phone: '', address: '' }, saveCustomer: true,
      pickupTime: U.timeHM(U.addMinutes(new Date(), 20)), delivery: { address: '', instructions: '' },
      deliveryCharge: Number(st.deliveryCharge) || 0, deliveryAuto: true,
      items: [], discount: null, notes: '', addTo: null
    };
  }
  function loadDraft() {
    try { const d = JSON.parse(sessionStorage.getItem(KEY)); if (d && Array.isArray(d.items)) return Object.assign(blankDraft(), d); } catch (e) { /* ignore */ }
    return blankDraft();
  }
  function saveDraft() { try { sessionStorage.setItem(KEY, JSON.stringify(draft)); } catch (e) { /* ignore */ } }

  function draftOrderShape() {
    const st = DB.state.settings;
    const base = draft.addTo ? DB.order(draft.addTo) : null;
    return {
      type: base ? base.type : draft.type, items: draft.items, discount: base ? base.discount : draft.discount,
      taxRate: base ? base.taxRate : st.taxRate, serviceRate: (base ? base.type : draft.type) === 'dine-in' ? (base ? base.serviceRate : st.serviceCharge) : 0,
      deliveryCharge: base ? 0 : draft.deliveryCharge, payments: [], refunds: []
    };
  }
  function autoDelivery() {
    if (!draft.deliveryAuto) return;
    const st = DB.state.settings;
    const sub = U.sum(draft.items, i => i.unitPrice * i.qty);
    draft.deliveryCharge = st.freeDeliveryAbove > 0 && sub >= st.freeDeliveryAbove ? 0 : Number(st.deliveryCharge) || 0;
  }
  const sameLine = (a, b) => a.productId === b.productId && a.variantId === b.variantId && a.note === b.note && JSON.stringify(a.addons.map(x => x.id).sort()) === JSON.stringify(b.addons.map(x => x.id).sort());

  function addItem(item) {
    const ex = draft.items.find(i => sameLine(i, item));
    if (ex) ex.qty += item.qty; else draft.items.push(item);
    autoDelivery(); saveDraft(); renderCart(); renderGridQty();
    const card = root && root.querySelector('[data-pid="' + item.productId + '"]');
    if (card) { card.classList.remove('bump'); void card.offsetWidth; card.classList.add('bump'); }
  }

  /* ---------- product customisation modal ---------- */
  function customize(p, existing) {
    const state = {
      variantId: existing ? existing.variantId : (p.variants[0] ? p.variants[0].id : null),
      addonIds: existing ? existing.addons.map(a => a.id) : [],
      qty: existing ? existing.qty : 1,
      note: existing ? existing.note : ''
    };
    const price = () => {
      const v = p.variants.find(x => x.id === state.variantId);
      return ((v ? Number(v.price) : Number(p.price)) + U.sum(p.addons.filter(a => state.addonIds.includes(a.id)), a => a.price)) * state.qty;
    };
    const body = () =>
      '<div class="customize-head"><img src="' + S.img(p) + '" alt="" /><div><div class="flex"><span class="veg-mark ' + (p.veg ? '' : 'nonveg') + '"></span><h3>' + U.esc(p.name) + '</h3></div><div class="muted small mt-4">' + U.esc(p.description || '') + '</div></div></div>' +
      (p.variants.length ? '<div class="label mb-8">Choose size / variant</div><div class="option-list mb-16">' + p.variants.map(v =>
        '<label class="option ' + (v.id === state.variantId ? 'selected' : '') + '"><input type="radio" name="variant" value="' + v.id + '"' + (v.id === state.variantId ? ' checked' : '') + ' /><span class="grow">' + U.esc(v.name) + '</span><span class="num bold">' + U.money0(v.price) + '</span></label>').join('') + '</div>' : '') +
      (p.addons.length ? '<div class="label mb-8">Add-ons & extra toppings</div><div class="option-list mb-16">' + p.addons.map(a =>
        '<label class="option ' + (state.addonIds.includes(a.id) ? 'selected' : '') + '"><input type="checkbox" name="addon" value="' + a.id + '"' + (state.addonIds.includes(a.id) ? ' checked' : '') + ' /><span class="grow">' + U.esc(a.name) + '</span><span class="num muted">' + (a.price ? '+' + U.money0(a.price) : 'Free') + '</span></label>').join('') + '</div>' : '') +
      '<div class="form-grid"><div class="field"><label>Quantity</label><div class="qty" style="align-self:flex-start"><button type="button" data-q="-1">' + I('minus') + '</button><span id="cqQty">' + state.qty + '</span><button type="button" data-q="1">' + I('plus') + '</button></div></div>' +
      '<div class="field"><label for="cqNote">Item note / preparation instructions</label><input id="cqNote" type="text" maxlength="120" placeholder="e.g. no onions, less spicy" value="' + U.esc(state.note) + '" /></div></div>';
    UI.modal({
      title: existing ? 'Edit item' : 'Customise item', size: '', body: body(),
      actions: [
        ...(existing ? [{ label: 'Remove', cls: 'btn-danger left', icon: 'trash', onClick: ctx => { draft.items = draft.items.filter(i => i !== existing); autoDelivery(); saveDraft(); renderCart(); renderGridQty(); ctx.close(); } }] : []),
        { label: 'Cancel', cls: 'btn-ghost' },
        { label: (existing ? 'Update · ' : 'Add to order · ') + U.money0(price()), cls: 'btn-primary', id: 'cqAdd', onClick: ctx => {
          state.note = ctx.q('#cqNote').value.trim();
          const item = S.buildItem(p, state);
          if (existing) { Object.assign(existing, item, { id: existing.id }); autoDelivery(); saveDraft(); renderCart(); renderGridQty(); }
          else addItem(item);
          ctx.close();
        } }
      ],
      onMount: ctx => {
        const refresh = () => { ctx.q('#cqAdd').textContent = (existing ? 'Update · ' : 'Add to order · ') + U.money0(price()); ctx.q('#cqQty').textContent = state.qty; };
        ctx.body.addEventListener('change', e => {
          if (e.target.name === 'variant') { state.variantId = e.target.value; ctx.qa('[name=variant]').forEach(r => r.closest('.option').classList.toggle('selected', r.checked)); }
          if (e.target.name === 'addon') { state.addonIds = ctx.qa('[name=addon]:checked').map(x => x.value); e.target.closest('.option').classList.toggle('selected', e.target.checked); }
          refresh();
        });
        ctx.body.addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { state.qty = Math.max(1, Math.min(99, state.qty + Number(b.dataset.q))); refresh(); } });
        ctx.q('#cqNote').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ctx.q('#cqAdd').click(); } });
      },
      noAutofocus: true
    });
  }

  function onProduct(pid) {
    const p = DB.product(pid);
    if (!p) return;
    const ps = S.productState(p);
    if (!ps.ok) { UI.toast(p.name + ' is ' + ps.label.toLowerCase() + (ps.issue ? ' (' + ps.issue.join(', ') + ')' : ''), 'warn'); return; }
    if (p.variants.length || p.addons.length) customize(p);
    else addItem(S.buildItem(p, {}));
  }

  /* ---------- products ---------- */
  function productsHtml() {
    const q = ui.q.toLowerCase();
    const list = DB.state.products.filter(p => (ui.cat === 'all' || p.categoryId === ui.cat) && (!ui.vegOnly || p.veg) && (!q || p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)));
    if (!list.length) return UI.empty('search', 'No products found', 'Try another category or search term.');
    return '<div class="product-grid">' + list.map(p => {
      const ps = S.productState(p);
      const v = p.variants.length ? Math.min(...p.variants.map(x => Number(x.price))) : p.price;
      return '<button class="product-card ' + (ps.ok ? '' : 'disabled') + '" data-pid="' + p.id + '" title="' + U.esc(p.name) + '">' +
        '<img class="p-img" src="' + S.img(p) + '" alt="" loading="lazy" />' +
        '<div class="p-flags">' + (p.bestseller ? '<span class="badge b-dark">' + I('star') + 'Bestseller</span>' : '') + (ps.label ? '<span class="badge ' + ps.cls + '">' + ps.label + '</span>' : '') + '</div>' +
        '<span class="p-qty hidden"></span>' +
        '<div class="p-body"><div class="p-name"><span class="veg-mark ' + (p.veg ? '' : 'nonveg') + '" title="' + (p.veg ? 'Vegetarian' : 'Non-vegetarian') + '"></span><span>' + U.esc(p.name) + '</span></div>' +
        '<div class="p-desc">' + U.esc(p.description || '') + '</div>' +
        '<div class="p-foot"><span class="p-price">' + (p.variants.length > 1 ? '<span class="muted xs" style="font-weight:600">from </span>' : '') + U.money0(v) + '</span><span class="p-add">' + I('plus') + '</span></div></div></button>';
    }).join('') + '</div>';
  }
  function renderGridQty() {
    if (!root) return;
    const counts = {};
    draft.items.forEach(i => { counts[i.productId] = (counts[i.productId] || 0) + i.qty; });
    root.querySelectorAll('[data-pid]').forEach(c => {
      const q = c.querySelector('.p-qty'); const n = counts[c.dataset.pid] || 0;
      q.textContent = n; q.classList.toggle('hidden', !n);
    });
    const fab = root.querySelector('#cartFab');
    if (fab) {
      const t = S.totals(draftOrderShape());
      fab.innerHTML = '<span>' + I('cart') + ' View order <span class="pill">' + t.itemsCount + '</span></span><span>' + U.money0(t.grand) + '</span>';
    }
  }

  /* ---------- cart ---------- */
  function tablePicker() {
    return '<div class="table-picker">' + DB.state.tables.map(t => {
      const busy = !!t.orderId || t.mergedInto;
      const blocked = t.status === 'cleaning';
      const lbl = t.mergedInto ? '→ ' + S.tableLabel(t.mergedInto) : busy ? (t.status === 'billing' ? 'Billing' : 'Running') : t.status === 'reserved' ? 'Reserved' : blocked ? 'Cleaning' : t.status === 'occupied' ? 'Seated' : t.capacity + ' seats';
      return '<button type="button" class="tp-btn ' + (draft.tableId === t.id ? 'active' : '') + (busy ? ' busy' : '') + (blocked ? ' blocked' : '') + '" data-table="' + t.id + '" title="' + U.esc(t.number + ' · ' + S.TABLE_STATUS[t.status].label) + '">' + U.esc(t.number) + '<small>' + lbl + '</small></button>';
    }).join('') + '</div>';
  }

  function cartHtml() {
    const base = draft.addTo ? DB.order(draft.addTo) : null;
    if (draft.addTo && (!base || ['completed', 'cancelled'].includes(base.status))) { draft.addTo = null; saveDraft(); }
    const shape = draftOrderShape();
    const t = S.totals(shape);
    const type = base ? base.type : draft.type;
    const c = draft.customer;
    const custList = '<datalist id="custList">' + DB.state.customers.map(x => '<option value="' + U.esc(x.phone) + '">' + U.esc(x.name) + '</option>').join('') + '</datalist>';
    let fields = '';
    if (base) {
      const bt = S.totals(base);
      fields = '<div class="cart-banner">' + I('plus') + '<div class="grow">Adding items to <b>' + U.esc(base.orderNo) + '</b> · ' + U.esc(S.orderTitle(base)) + '<br><span class="small">Current bill ' + U.money(bt.grand) + ' · ' + bt.itemsCount + ' items · a new kitchen ticket will be created</span></div><button class="btn btn-sm btn-ghost" data-act="exitAdd">Cancel</button></div>';
    } else if (type === 'dine-in') {
      fields = '<div class="field mb-8"><label>Select table <span class="req">*</span></label>' + tablePicker() + '</div>' +
        '<div class="form-grid"><div class="field"><label for="posGuests">Guests</label><input id="posGuests" type="number" min="1" max="30" value="' + draft.guests + '" data-f="guests" /></div>' +
        '<div class="field"><label for="posPhone">Customer phone <span class="muted">(optional)</span></label><input id="posPhone" type="tel" list="custList" value="' + U.esc(c.phone) + '" data-f="phone" placeholder="Search customers" /></div>' +
        '<div class="field full ' + (c.phone ? '' : 'hidden') + '" id="nameWrap"><label for="posName">Customer name</label><input id="posName" type="text" value="' + U.esc(c.name) + '" data-f="name" /></div></div>';
    } else {
      fields = '<div class="form-grid">' +
        '<div class="field"><label for="posPhone">Phone <span class="req">*</span></label><input id="posPhone" type="tel" list="custList" value="' + U.esc(c.phone) + '" data-f="phone" placeholder="Search or enter" /></div>' +
        '<div class="field"><label for="posName">Customer name <span class="req">*</span></label><input id="posName" type="text" value="' + U.esc(c.name) + '" data-f="name" /></div>' +
        (type === 'takeaway'
          ? '<div class="field"><label for="posPickup">Pickup time <span class="req">*</span></label><input id="posPickup" type="time" value="' + U.esc(draft.pickupTime) + '" data-f="pickup" /></div>' +
            '<div class="field" style="justify-content:flex-end"><label class="check small"><input type="checkbox" data-f="save"' + (draft.saveCustomer ? ' checked' : '') + ' /> Save to customers</label></div>'
          : '<div class="field full"><label for="posAddr">Delivery address <span class="req">*</span></label><textarea id="posAddr" rows="2" style="min-height:54px" data-f="address">' + U.esc(draft.delivery.address || c.address) + '</textarea></div>' +
            '<div class="field full"><label for="posInstr">Delivery instructions</label><input id="posInstr" type="text" value="' + U.esc(draft.delivery.instructions) + '" data-f="instructions" placeholder="Landmark, gate code…" /></div>' +
            '<div class="field"><label for="posDel">Delivery charge</label><input id="posDel" type="number" min="0" step="1" value="' + draft.deliveryCharge + '" data-f="delivery" />' +
            '<span class="hint">' + (DB.state.settings.freeDeliveryAbove > 0 ? 'Free above ' + U.money0(DB.state.settings.freeDeliveryAbove) : '') + (draft.deliveryAuto ? ' · auto' : ' · <a href="#" data-act="autoDel">reset to auto</a>') + '</span></div>' +
            '<div class="field" style="justify-content:flex-end"><label class="check small"><input type="checkbox" data-f="save"' + (draft.saveCustomer ? ' checked' : '') + ' /> Save to customers</label></div>') +
        '</div>';
    }

    const items = draft.items.length ? draft.items.map((i, idx) =>
      '<div class="cart-item"><div><div class="ci-name" data-act="edit" data-idx="' + idx + '" title="Edit item">' + U.esc(i.name) + '</div>' +
      '<div class="ci-meta">' + [i.variant, ...i.addons.map(a => '+ ' + a.name)].filter(Boolean).map(U.esc).join(' · ') + (i.variant || i.addons.length ? ' · ' : '') + U.money0(i.unitPrice) + ' each</div>' +
      (i.note ? '<div class="ci-note">“' + U.esc(i.note) + '”</div>' : '<a href="#" class="xs" data-act="edit" data-idx="' + idx + '">+ note / add-ons</a>') + '</div>' +
      '<div class="col" style="align-items:flex-end"><span class="ci-price">' + U.money0(i.unitPrice * i.qty) + '</span><div class="flex gap-4"><div class="qty"><button data-act="dec" data-idx="' + idx + '" aria-label="Decrease">' + I('minus') + '</button><span>' + i.qty + '</span><button data-act="inc" data-idx="' + idx + '" aria-label="Increase">' + I('plus') + '</button></div>' +
      '<button class="icon-btn sm ghost danger" data-act="del" data-idx="' + idx + '" aria-label="Remove item">' + I('trash') + '</button></div></div></div>').join('')
      : UI.empty('cart', 'No items yet', 'Tap a product to add it to the order.');

    const disc = base ? null : draft.discount;
    return '<div class="cart-head"><div class="flex between"><h3>' + (base ? 'Add to order' : 'Current order') + '</h3><div class="flex gap-4">' +
      (draft.items.length ? '<button class="btn btn-sm btn-ghost" data-act="clear">' + I('trash') + 'Clear</button>' : '') +
      '<button class="icon-btn sm cart-close" data-act="closeCart" aria-label="Close">' + I('x') + '</button></div></div>' +
      (base ? '' : '<div class="mt-8">' + UI.seg('otype', [['dine-in', 'Dine-in', 'dine'], ['takeaway', 'Takeaway', 'bag'], ['delivery', 'Delivery', 'bike']], type).replace('class="seg"', 'class="seg block"') + '</div>') + '</div>' +
      '<div class="cart-scroll">' + fields + custList + '<div class="mt-12">' + items + '</div>' +
      (draft.items.length ? '<div class="field mt-12"><label for="posNotes">Special instructions for kitchen</label><input id="posNotes" type="text" maxlength="160" value="' + U.esc(draft.notes) + '" data-f="notes" placeholder="e.g. allergy info, serve together" /></div>' : '') +
      '</div>' +
      '<div class="cart-foot"><div class="totals">' +
      '<div class="row"><span>Subtotal · ' + t.itemsCount + ' items</span><span>' + U.money(t.subtotal) + '</span></div>' +
      (base ? '' : '<div class="row discount"><span>' + (disc ? 'Discount' + (disc.type === 'percent' ? ' (' + disc.value + '%)' : '') + ' <a href="#" data-act="discount" class="xs">edit</a>' : '<a href="#" data-act="discount">' + I('percent') + ' Add discount</a>') + '</span><span>' + (t.discount ? '−' + U.money(t.discount) : '') + '</span></div>') +
      (t.service ? '<div class="row"><span>Service charge (' + shape.serviceRate + '%)</span><span>' + U.money(t.service) + '</span></div>' : '') +
      '<div class="row"><span>GST (' + shape.taxRate + '%: CGST + SGST)</span><span>' + U.money(t.tax) + '</span></div>' +
      (t.delivery ? '<div class="row"><span>Delivery charge</span><span>' + U.money(t.delivery) + '</span></div>' : (type === 'delivery' && !base ? '<div class="row"><span>Delivery charge</span><span class="success-text">Free</span></div>' : '')) +
      '<div class="row grand"><span>' + (base ? 'New items total' : 'Grand total') + '</span><span>' + U.money(t.grand) + '</span></div></div>' +
      '<div class="flex mt-12">' +
      '<button class="btn btn-primary btn-lg grow" data-act="send"' + (draft.items.length ? '' : ' disabled') + '>' + I('chef') + (base ? 'Send to kitchen' : 'Send to kitchen') + '</button>' +
      (S.can('payment.record') ? '<button class="btn btn-gold btn-lg" data-act="sendpay"' + (draft.items.length ? '' : ' disabled') + ' title="Send to kitchen and collect payment">' + I('wallet') + 'Pay</button>' : '') +
      '</div></div>';
  }

  function renderCart() {
    if (!root) return;
    const cart = root.querySelector('#posCart');
    const scroll = cart.querySelector('.cart-scroll');
    const top = scroll ? scroll.scrollTop : 0;
    const focusId = document.activeElement && cart.contains(document.activeElement) ? document.activeElement.id : null;
    cart.innerHTML = cartHtml();
    const ns = cart.querySelector('.cart-scroll'); if (ns) ns.scrollTop = top;
    if (focusId) { const f = document.getElementById(focusId); if (f) { f.focus(); try { const l = f.value.length; f.setSelectionRange(l, l); } catch (e) { /* ignore */ } } }
    UI.bindSeg(cart, 'otype', v => {
      draft.type = v; if (v !== 'dine-in') draft.tableId = null;
      if (v === 'takeaway' && !draft.pickupTime) draft.pickupTime = U.timeHM(U.addMinutes(new Date(), 20));
      autoDelivery(); saveDraft(); renderCart(); renderGridQty();
    });
    renderGridQty();
  }

  function selectTable(id) {
    const t = DB.table(id);
    if (!t) return;
    if (t.status === 'cleaning') { UI.toast('Table ' + t.number + ' is being cleaned. Mark it available from Tables first.', 'warn'); return; }
    const parent = t.mergedInto ? DB.table(t.mergedInto) : t;
    if (parent.orderId) {
      const o = DB.order(parent.orderId);
      if (o) {
        draft.addTo = o.id; draft.tableId = parent.id; saveDraft(); renderCart();
        UI.toast('Table ' + parent.number + ' has a running order – new items will be added to ' + o.orderNo, 'info');
        return;
      }
    }
    draft.tableId = parent.id;
    if (parent.guests) draft.guests = parent.guests;
    saveDraft(); renderCart();
  }

  function validateDraft() {
    const base = draft.addTo ? DB.order(draft.addTo) : null;
    if (!draft.items.length) { UI.toast('Add at least one item', 'warn'); return false; }
    if (base) return true;
    const c = draft.customer;
    if (draft.type === 'dine-in' && !draft.tableId) { UI.toast('Select a table for this dine-in order', 'warn'); openCart(); return false; }
    if (draft.type !== 'dine-in') {
      if (!c.phone || !U.phoneOk(c.phone)) { UI.toast('Enter a valid customer phone number', 'warn'); openCart(); focus('#posPhone'); return false; }
      if (!c.name) { UI.toast('Enter the customer name', 'warn'); openCart(); focus('#posName'); return false; }
    } else if (c.phone && !U.phoneOk(c.phone)) { UI.toast('Customer phone looks invalid', 'warn'); focus('#posPhone'); return false; }
    if (draft.type === 'takeaway' && !draft.pickupTime) { UI.toast('Choose a pickup time', 'warn'); focus('#posPickup'); return false; }
    if (draft.type === 'delivery' && !(draft.delivery.address || '').trim()) { UI.toast('Enter the delivery address', 'warn'); focus('#posAddr'); return false; }
    return true;
  }
  const focus = sel => setTimeout(() => { const f = root && root.querySelector(sel); if (f) { f.focus(); f.classList.add('invalid'); setTimeout(() => f.classList.remove('invalid'), 1800); } }, 50);

  async function send(andPay) {
    if (!S.guard('order.create')) return;
    if (!validateDraft()) return;
    const shortages = S.checkStock(draft.items);
    if (shortages.length) {
      const list = '<ul class="small" style="margin:8px 0 0;padding-left:18px">' + shortages.map(s => '<li><b>' + U.esc(s.ingredient.name) + '</b>: need ' + U.qty(s.need, s.ingredient.unit) + ', in stock ' + U.qty(s.have, s.ingredient.unit) + '</li>').join('') + '</ul>';
      if (DB.state.settings.stockPolicy === 'block') {
        UI.modal({ title: 'Not enough stock', size: 'sm', body: '<div class="alert danger">' + I('alert') + '<div>The stock policy is set to <b>block</b>. This order needs more ingredients than are available:' + list + '</div></div><p class="small muted mt-12">Restock in Inventory, remove items, or change the policy in Settings.</p>', actions: [{ label: 'OK', cls: 'btn-primary' }] });
        return;
      }
      const ok = await UI.confirm({ title: 'Low stock warning', message: 'Some ingredients will go below zero if you send this order:' + list + '<p class="small mt-8">Stock levels will be shown as negative until you record a stock-in.</p>', confirmText: 'Send anyway', icon: 'alert' });
      if (!ok) return;
    }
    let order, kotNo;
    try {
      if (draft.addTo) {
        const res = S.addItems(draft.addTo, draft.items);
        order = res.order; kotNo = res.kot.kotNo;
      } else {
        const d = { ...draft, customer: { ...draft.customer, address: draft.type === 'delivery' ? draft.delivery.address : draft.customer.address } };
        order = S.createOrder(d);
        kotNo = DB.state.kots.filter(k => k.orderId === order.id).slice(-1)[0].kotNo;
      }
    } catch (e) { return; }
    UI.toast(order.orderNo + ' sent to kitchen · KOT #' + kotNo);
    const keepType = draft.type;
    draft = blankDraft(keepType); saveDraft();
    ui.cartOpen = false;
    App.render(true);
    if (andPay && window.Views.billing) Views.billing.openPayment(order.id);
  }

  function openCart() { ui.cartOpen = true; root && root.querySelector('#posCart').classList.add('open'); }

  async function discountModal() {
    if (!S.guard('order.discount')) return;
    const d = draft.discount || { type: 'percent', value: 10, reason: '' };
    UI.modal({
      title: 'Apply discount', size: 'sm',
      body: '<form class="col gap-12" id="discForm" onsubmit="return false">' + UI.seg('dtype', [['percent', 'Percentage %'], ['flat', 'Flat amount']], d.type).replace('class="seg"', 'class="seg block"') +
        '<div class="field"><label for="dVal">Value</label><input id="dVal" name="value" type="number" min="0" step="0.5" required value="' + d.value + '" /></div>' +
        '<div class="flex flex-wrap gap-4" id="dQuick">' + [5, 10, 15, 20].map(v => '<button type="button" class="chip" data-v="' + v + '">' + v + '%</button>').join('') + '</div>' +
        '<div class="field"><label for="dReason">Reason</label><input id="dReason" name="reason" type="text" placeholder="e.g. loyal customer, complaint" value="' + U.esc(d.reason || '') + '" /></div></form>',
      actions: [
        ...(draft.discount ? [{ label: 'Remove', cls: 'btn-danger left', onClick: ctx => { draft.discount = null; saveDraft(); renderCart(); ctx.close(); } }] : []),
        { label: 'Cancel', cls: 'btn-ghost' },
        { label: 'Apply', cls: 'btn-primary', onClick: ctx => {
          const f = ctx.q('#discForm');
          const type = ctx.q('[data-seg=dtype] .active').dataset.val;
          if (!U.validate(f, { value: v => type === 'percent' && v > 100 ? 'Cannot exceed 100%' : !(v > 0) ? 'Enter a value above 0' : '' })) return;
          draft.discount = { type, value: Number(ctx.q('#dVal').value), reason: ctx.q('#dReason').value.trim() };
          saveDraft(); renderCart(); ctx.close(); UI.toast('Discount applied');
        } }
      ],
      onMount: ctx => {
        UI.bindSeg(ctx.body, 'dtype', () => {});
        ctx.q('#dQuick').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; ctx.q('#dVal').value = b.dataset.v; ctx.qa('[data-seg=dtype] button').forEach(x => x.classList.toggle('active', x.dataset.val === 'percent')); });
      }
    });
  }

  Views.pos = {
    /** Start a takeaway/delivery order pre-filled for a customer (used from CRM) */
    startForCustomer(c) {
      if (!draft) draft = loadDraft();
      if (draft.addTo) { draft.addTo = null; draft.items = []; }
      if (draft.type === 'dine-in') draft.type = c.address ? 'delivery' : 'takeaway';
      draft.customerId = c.id; draft.customer = { name: c.name, phone: c.phone, address: c.address || '' };
      draft.delivery = { address: c.address || '', instructions: '' };
      saveDraft();
    },
    subtitle: 'Take dine-in, takeaway and delivery orders',
    render(el, params) {
      root = el;
      if (!draft) draft = loadDraft();
      // route params
      if (params.table && params._handled !== params.table + (params.order || '')) {
        params._handled = params.table + (params.order || '');
        const t = DB.table(params.table);
        if (t) {
          const parent = t.mergedInto ? DB.table(t.mergedInto) : t;
          if (draft.items.length && ((draft.addTo && draft.addTo !== parent.orderId) || (!draft.addTo && draft.tableId !== parent.id))) { /* keep items but switch target */ }
          draft.type = 'dine-in'; draft.addTo = parent.orderId || null; draft.tableId = parent.id; draft.guests = parent.guests || draft.guests;
          saveDraft();
        }
      } else if (params.order && params._handled !== params.order) {
        params._handled = params.order;
        const o = DB.order(params.order);
        if (o && !['completed', 'cancelled'].includes(o.status)) { draft.addTo = o.id; draft.type = o.type; draft.tableId = o.tableId; saveDraft(); }
      }
      const cats = DB.state.categories;
      const counts = U.groupBy(DB.state.products, p => p.categoryId);
      el.innerHTML = '<div class="pos"><section class="pos-products">' +
        '<div class="pos-top"><div class="search"><span>' + I('search') + '</span><input id="posSearch" type="search" placeholder="Search menu… (press / to focus)" value="' + U.esc(ui.q) + '" autocomplete="off" /></div>' +
        '<label class="check small">' + UI.switch('vegOnly', ui.vegOnly) + 'Veg only</label></div>' +
        '<div class="chips" id="posCats"><button class="chip ' + (ui.cat === 'all' ? 'active' : '') + '" data-cat="all">All <span class="count">' + DB.state.products.length + '</span></button>' +
        cats.map(c => '<button class="chip ' + (ui.cat === c.id ? 'active' : '') + '" data-cat="' + c.id + '">' + U.esc(c.icon || '') + ' ' + U.esc(c.name) + ' <span class="count">' + ((counts[c.id] || []).length) + '</span></button>').join('') + '</div>' +
        '<div id="posGrid">' + productsHtml() + '</div></section>' +
        '<aside class="card pos-cart ' + (ui.cartOpen ? 'open' : '') + '" id="posCart"></aside>' +
        '<button class="cart-fab" id="cartFab" data-act="openCart"></button></div>';

      renderCart();

      el.querySelector('#posSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; el.querySelector('#posGrid').innerHTML = productsHtml(); renderGridQty(); }, 120));
      el.querySelector('[name=vegOnly]').addEventListener('change', e => { ui.vegOnly = e.target.checked; el.querySelector('#posGrid').innerHTML = productsHtml(); renderGridQty(); });
      el.querySelector('#posCats').addEventListener('click', e => {
        const b = e.target.closest('[data-cat]'); if (!b) return;
        ui.cat = b.dataset.cat;
        el.querySelectorAll('#posCats .chip').forEach(c => c.classList.toggle('active', c === b));
        el.querySelector('#posGrid').innerHTML = productsHtml(); renderGridQty();
      });

      el.addEventListener('click', e => {
        const pc = e.target.closest('[data-pid]');
        if (pc) { onProduct(pc.dataset.pid); return; }
        const tb = e.target.closest('[data-table]');
        if (tb) { selectTable(tb.dataset.table); return; }
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const idx = Number(a.dataset.idx);
        switch (a.dataset.act) {
          case 'inc': draft.items[idx].qty = Math.min(99, draft.items[idx].qty + 1); break;
          case 'dec': if (draft.items[idx].qty > 1) draft.items[idx].qty--; else draft.items.splice(idx, 1); break;
          case 'del': draft.items.splice(idx, 1); break;
          case 'edit': e.preventDefault(); { const it = draft.items[idx]; const p = DB.product(it.productId); if (p) customize(p, it); } return;
          case 'clear':
            UI.confirm({ title: 'Clear order?', message: 'Remove all items from the current order?', confirmText: 'Clear', danger: true }).then(ok => { if (ok) { const keep = draft.type; draft = blankDraft(keep); saveDraft(); renderCart(); } });
            return;
          case 'exitAdd': draft.addTo = null; draft.tableId = null; saveDraft(); renderCart(); return;
          case 'discount': e.preventDefault(); discountModal(); return;
          case 'autoDel': e.preventDefault(); draft.deliveryAuto = true; autoDelivery(); saveDraft(); renderCart(); return;
          case 'send': send(false); return;
          case 'sendpay': send(true); return;
          case 'openCart': openCart(); return;
          case 'closeCart': ui.cartOpen = false; el.querySelector('#posCart').classList.remove('open'); return;
          default: return;
        }
        autoDelivery(); saveDraft(); renderCart();
      });

      const cart = el.querySelector('#posCart');
      cart.addEventListener('input', e => {
        const f = e.target.dataset.f; if (!f) return;
        const v = e.target.value;
        if (f === 'guests') draft.guests = Math.max(1, Number(v) || 1);
        if (f === 'name') draft.customer.name = v;
        if (f === 'pickup') draft.pickupTime = v;
        if (f === 'address') { draft.delivery.address = v; draft.customer.address = v; }
        if (f === 'instructions') draft.delivery.instructions = v;
        if (f === 'notes') draft.notes = v;
        if (f === 'delivery') { draft.deliveryCharge = Math.max(0, Number(v) || 0); draft.deliveryAuto = false; }
        if (f === 'phone') {
          draft.customer.phone = v;
          const digits = v.replace(/\D/g, '');
          const match = digits.length >= 8 && DB.state.customers.find(c => c.phone.replace(/\D/g, '') === digits);
          if (match) {
            draft.customerId = match.id; draft.customer.name = match.name; draft.customer.address = match.address;
            if (draft.type === 'delivery' && !draft.delivery.address) draft.delivery.address = match.address;
            saveDraft(); renderCart(); UI.toast('Customer found: ' + match.name, 'info', 1800); return;
          } else if (draft.customerId) { draft.customerId = null; }
          const nw = cart.querySelector('#nameWrap'); if (nw) nw.classList.toggle('hidden', !v);
        }
        saveDraft();
        if (f === 'delivery') { const tEl = cart.querySelector('.cart-foot'); const tmp = document.createElement('div'); tmp.innerHTML = cartHtml(); tEl.replaceWith(tmp.querySelector('.cart-foot')); renderGridQty(); }
      });
      cart.addEventListener('change', e => { if (e.target.dataset.f === 'save') { draft.saveCustomer = e.target.checked; saveDraft(); } });
    },
    onChange(reason) {
      // keep the cart intact; refresh table picker and product availability
      if (!root || !document.body.contains(root)) return false;
      if (reason === 'reset') { draft = blankDraft(); saveDraft(); return false; }
      const grid = root.querySelector('#posGrid');
      if (grid) { grid.innerHTML = productsHtml(); }
      const focused = document.activeElement && root.querySelector('#posCart').contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON';
      if (!focused) renderCart(); else renderGridQty();
      return true;
    }
  };

  document.addEventListener('keydown', e => {
    if (e.key === '/' && App.route.name === 'pos' && !UI.hasOpen() && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault(); const s = document.getElementById('posSearch'); if (s) s.focus();
    }
  });
})();
