/* Suppliers, purchase orders, receiving and supplier payments */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { tab: 'suppliers', q: '', poStatus: 'all' };
  const PO_STATUS = { pending: { label: 'Pending', cls: 'b-gold' }, partial: { label: 'Partially received', cls: 'b-blue' }, received: { label: 'Received', cls: 'b-green' }, cancelled: { label: 'Cancelled', cls: 'b-red' } };
  const PAY_METHODS = ['Bank transfer', 'UPI', 'Cash', 'Cheque', 'Card'];

  function supplierForm(sup) {
    if (!S.guard('purchase.edit')) return;
    const isNew = !sup;
    sup = sup || { name: '', contact: '', phone: '', email: '', address: '', items: '', terms: 'Net 7 days' };
    UI.modal({
      title: isNew ? 'Add supplier' : 'Edit supplier',
      body: '<form id="supForm" class="form-grid" onsubmit="return false">' +
        '<div class="field full"><label>Company name <span class="req">*</span></label><input name="name" type="text" required value="' + U.esc(sup.name) + '" /></div>' +
        '<div class="field"><label>Contact person <span class="req">*</span></label><input name="contact" type="text" required value="' + U.esc(sup.contact) + '" /></div>' +
        '<div class="field"><label>Phone <span class="req">*</span></label><input name="phone" type="tel" required value="' + U.esc(sup.phone) + '" /></div>' +
        '<div class="field"><label>Email</label><input name="email" type="email" value="' + U.esc(sup.email) + '" /></div>' +
        '<div class="field"><label>Payment terms</label><input name="terms" type="text" value="' + U.esc(sup.terms || '') + '" /></div>' +
        '<div class="field full"><label>Address</label><input name="address" type="text" value="' + U.esc(sup.address) + '" /></div>' +
        '<div class="field full"><label>Supplies</label><input name="items" type="text" placeholder="e.g. chicken, mutton" value="' + U.esc(sup.items) + '" /></div></form>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: isNew ? 'Add supplier' : 'Save', cls: 'btn-primary', onClick: ctx => {
        const f = ctx.q('#supForm');
        if (!U.validate(f)) return;
        const d = U.formData(f);
        DB.update(s => { if (isNew) s.suppliers.push({ id: U.uid('sup'), createdAt: new Date().toISOString(), ...d }); else Object.assign(s.suppliers.find(x => x.id === sup.id), d); });
        ctx.close(); UI.toast(isNew ? 'Supplier added' : 'Supplier updated');
      } }]
    });
  }

  function poForm(prefill = {}) {
    if (!S.guard('purchase.edit')) return;
    const ings = U.sortBy(DB.state.ingredients, i => i.name);
    const lineRow = (l = {}) => '<div class="repeat-row r4" data-line><select name="ing" aria-label="Ingredient"><option value="">Select ingredient…</option>' + ings.map(i => UI.opt(i.id, i.name + ' (' + i.unit + ')', l.ingredientId)).join('') + '</select>' +
      '<input name="qty" type="number" min="0" step="0.001" placeholder="Qty" value="' + (l.qty || '') + '" aria-label="Quantity" /><input name="cost" type="number" min="0" step="0.01" placeholder="Unit cost" value="' + (l.unitCost !== undefined ? l.unitCost : '') + '" aria-label="Unit cost" /><button type="button" class="icon-btn sm ghost danger" data-del-line>' + I('trash') + '</button></div>';
    UI.modal({
      title: 'New purchase order', size: 'lg',
      body: '<form id="poForm" onsubmit="return false"><div class="form-grid mb-16"><div class="field"><label>Supplier <span class="req">*</span></label><select name="supplierId" required><option value="">Select supplier…</option>' + UI.options(DB.state.suppliers, prefill.supplierId) + '</select></div>' +
        '<div class="field"><label>Expected delivery</label><input name="expectedAt" type="date" value="' + U.dayKey(U.addDays(new Date(), 1)) + '" /></div></div>' +
        '<div class="repeat-row r4 small muted bold"><span>Ingredient</span><span>Quantity</span><span>Unit cost</span><span></span></div><div id="poLines">' + (prefill.lines && prefill.lines.length ? prefill.lines.map(lineRow).join('') : lineRow()) + '</div>' +
        '<button type="button" class="btn btn-sm btn-soft" id="poAddLine">' + I('plus') + 'Add line</button>' +
        '<div class="field mt-16"><label>Notes</label><input name="notes" type="text" placeholder="Optional" /></div>' +
        '<div class="flex between mt-16"><label class="check small"><input type="checkbox" name="receiveNow" /> Goods already received – add to stock now</label><div class="bold" style="font-size:17px">Total <span id="poTotal">' + U.money(0) + '</span></div></div></form>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: 'Create purchase order', cls: 'btn-primary', icon: 'check', onClick: ctx => {
        const f = ctx.q('#poForm');
        if (!U.validate(f)) return;
        const d = U.formData(f);
        const lines = ctx.qa('[data-line]').map(r => ({ ingredientId: r.querySelector('[name=ing]').value, qty: Number(r.querySelector('[name=qty]').value), unitCost: Number(r.querySelector('[name=cost]').value) || 0, receivedQty: 0 })).filter(l => l.ingredientId);
        if (!lines.length) { UI.toast('Add at least one ingredient line', 'warn'); return; }
        if (lines.some(l => !(l.qty > 0))) { UI.toast('Each line needs a quantity above 0', 'warn'); return; }
        if (new Set(lines.map(l => l.ingredientId)).size !== lines.length) { UI.toast('Each ingredient should appear only once', 'warn'); return; }
        let po;
        DB.update(s => {
          s.counters.po++;
          po = { id: U.uid('po'), poNumber: 'PO-' + s.counters.po, supplierId: d.supplierId, items: lines, status: 'pending', notes: d.notes, createdAt: new Date().toISOString(), expectedAt: d.expectedAt, receivedAt: null, payments: [], createdBy: S.userId() };
          s.purchases.push(po);
        });
        if (d.receiveNow) S.receivePurchase(po.id, lines.map(l => l.qty));
        ctx.close(); UI.toast(po.poNumber + ' created' + (d.receiveNow ? ' and stock updated' : ''));
      } }],
      onMount: ctx => {
        const total = () => { ctx.q('#poTotal').textContent = U.money(U.sum(ctx.qa('[data-line]'), r => (Number(r.querySelector('[name=qty]').value) || 0) * (Number(r.querySelector('[name=cost]').value) || 0))); };
        ctx.q('#poAddLine').addEventListener('click', () => { ctx.q('#poLines').insertAdjacentHTML('beforeend', lineRow()); });
        ctx.body.addEventListener('click', e => { const d = e.target.closest('[data-del-line]'); if (d) { d.closest('[data-line]').remove(); total(); } });
        ctx.body.addEventListener('input', total);
        ctx.body.addEventListener('change', e => {
          if (e.target.name === 'ing') { const i = DB.ingredient(e.target.value); const c = e.target.closest('[data-line]').querySelector('[name=cost]'); if (i && !c.value) c.value = i.costPerUnit; total(); }
          if (e.target.name === 'supplierId' && !prefill.lines) { /* nothing */ }
        });
        total();
      }
    });
  }

  function receiveModal(id) {
    if (!S.guard('purchase.edit')) return;
    const po = DB.find('purchases', id);
    UI.modal({
      title: 'Receive ' + po.poNumber, sub: U.esc((DB.supplier(po.supplierId) || {}).name || ''), size: 'lg',
      body: '<p class="muted small">Enter the quantities delivered now. Received items are added to inventory immediately and the ingredient cost is updated (weighted average).</p><div class="table-wrap"><table class="table compact"><thead><tr><th>Ingredient</th><th class="text-right">Ordered</th><th class="text-right">Received so far</th><th style="width:140px">Receive now</th></tr></thead><tbody>' +
        po.items.map((it, idx) => { const i = DB.ingredient(it.ingredientId) || { name: '(deleted)', unit: '' }; const rem = U.round3(it.qty - it.receivedQty); return '<tr><td class="semibold">' + U.esc(i.name) + '</td><td class="text-right num">' + U.qty(it.qty, i.unit) + '</td><td class="text-right num">' + U.qty(it.receivedQty, i.unit) + '</td><td><input type="number" min="0" max="' + rem + '" step="0.001" value="' + rem + '" data-rec="' + idx + '"' + (rem <= 0 ? ' disabled' : '') + ' /></td></tr>'; }).join('') +
        '</tbody></table></div>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: 'Receive into stock', cls: 'btn-primary', icon: 'package', onClick: ctx => {
        const q = po.items.map((_, idx) => { const inp = ctx.q('[data-rec="' + idx + '"]'); return inp && !inp.disabled ? Number(inp.value) || 0 : 0; });
        try { const r = S.receivePurchase(id, q); ctx.close(); UI.toast(po.poNumber + (r.status === 'received' ? ' fully received' : ' partially received') + ' · stock updated'); } catch (_) { /* */ }
      } }]
    });
  }

  function payModal(id) {
    if (!S.guard('supplier.pay')) return;
    const po = DB.find('purchases', id), t = S.poTotals(po);
    const suggested = t.outstanding > 0 ? t.outstanding : U.round2(t.ordered - t.paid);
    if (suggested <= 0) { UI.toast('This purchase order is fully paid', 'info'); return; }
    UI.modal({
      title: 'Supplier payment · ' + po.poNumber, sub: U.esc((DB.supplier(po.supplierId) || {}).name || ''), size: 'sm',
      body: '<div class="stat-strip mb-12"><div class="stat-box"><div class="l">Order value</div><div class="v">' + U.money0(t.ordered) + '</div></div><div class="stat-box"><div class="l">Received</div><div class="v">' + U.money0(t.received) + '</div></div><div class="stat-box"><div class="l">Paid</div><div class="v">' + U.money0(t.paid) + '</div></div></div>' +
        '<form id="spForm" class="col gap-12" onsubmit="return false"><div class="field"><label>Amount <span class="req">*</span></label><input name="amount" type="number" min="0.01" step="0.01" max="' + U.round2(t.ordered - t.paid) + '" required value="' + suggested + '" /><span class="hint">Outstanding on received goods: ' + U.money(t.outstanding) + '. Advance payments up to the order value are allowed.</span></div>' +
        '<div class="field"><label>Method</label><select name="method">' + UI.options(PAY_METHODS, 'Bank transfer') + '</select></div><div class="field"><label>Reference / note</label><input name="note" type="text" placeholder="UTR, cheque no…" /></div></form>' +
        '<p class="hint mt-8">Supplier payments settle inventory purchases. They are tracked separately from operating expenses so food cost isn’t counted twice in profit reports.</p>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: 'Record payment', cls: 'btn-primary', onClick: ctx => {
        const f = ctx.q('#spForm');
        if (!U.validate(f)) return;
        try { S.paySupplier(id, U.formData(f)); ctx.close(); UI.toast('Supplier payment recorded'); } catch (_) { /* */ }
      } }]
    });
  }

  function poDrawer(id) {
    const po = DB.find('purchases', id), t = S.poTotals(po), sup = DB.supplier(po.supplierId) || {};
    UI.drawer({
      title: po.poNumber, sub: U.esc(sup.name || '') + ' · ' + S.badge(PO_STATUS, po.status),
      body: '<dl class="kv mb-16"><dt>Created</dt><dd>' + U.fmtDateTime(po.createdAt) + '</dd><dt>Expected</dt><dd>' + (po.expectedAt ? U.fmtDate(U.parseDay(po.expectedAt)) : '—') + '</dd><dt>Received</dt><dd>' + U.fmtDateTime(po.receivedAt) + '</dd>' + (po.notes ? '<dt>Notes</dt><dd>' + U.esc(po.notes) + '</dd>' : '') + '</dl>' +
        '<div class="table-wrap"><table class="table compact"><thead><tr><th>Ingredient</th><th class="text-right">Ordered</th><th class="text-right">Received</th><th class="text-right">Unit cost</th><th class="text-right">Amount</th></tr></thead><tbody>' +
        po.items.map(it => { const i = DB.ingredient(it.ingredientId) || { name: '(deleted)', unit: '' }; return '<tr><td>' + U.esc(i.name) + '</td><td class="text-right num">' + U.qty(it.qty, i.unit) + '</td><td class="text-right num">' + U.qty(it.receivedQty, i.unit) + '</td><td class="text-right num">' + U.money(it.unitCost) + '</td><td class="text-right num">' + U.money(it.qty * it.unitCost) + '</td></tr>'; }).join('') +
        '</tbody></table></div><div class="totals mt-12"><div class="row"><span>Order value</span><span>' + U.money(t.ordered) + '</span></div><div class="row"><span>Received value</span><span>' + U.money(t.received) + '</span></div><div class="row"><span>Paid</span><span class="success-text">' + U.money(t.paid) + '</span></div><div class="row grand"><span>Outstanding</span><span>' + U.money(t.outstanding) + '</span></div></div>' +
        ((po.payments || []).length ? '<h4 class="mt-16 mb-8">Payments</h4>' + po.payments.map(p => '<div class="line-row"><span>' + U.esc(p.method) + (p.note ? ' · ' + U.esc(p.note) : '') + '<div class="row-sub">' + U.fmtDateTime(p.at) + '</div></span><span class="num bold">' + U.money(p.amount) + '</span></div>').join('') : '')
    });
  }

  Views.suppliers = {
    subtitle: 'Suppliers, purchase orders and payables',
    render(el) {
      const sups = DB.state.suppliers, pos = DB.state.purchases;
      const totals = pos.map(S.poTotals);
      const outstanding = U.sum(totals, t => t.outstanding);
      const pending = pos.filter(p => ['pending', 'partial'].includes(p.status));
      const month = U.range('month');
      const purchasedMonth = U.sum(pos.filter(p => U.inRange(p.createdAt, month) && p.status !== 'cancelled'), p => S.poTotals(p).received);
      const canEdit = S.can('purchase.edit');
      el.innerHTML =
        '<div class="page-head"><div><h2>Suppliers & Purchases</h2><p>' + sups.length + ' suppliers · ' + pending.length + ' pending deliveries</p></div><div class="page-actions">' +
        (canEdit ? '<button class="btn btn-ghost" id="sAddSup">' + I('plus') + 'Add supplier</button><button class="btn btn-primary" id="sAddPO">' + I('truck') + 'New purchase order</button>' : '') + '</div></div>' +
        '<div class="kpi-grid">' +
        UI.kpi({ label: 'Outstanding payables', value: U.money0(outstanding), sub: 'for goods already received', icon: 'wallet', cls: 'highlight' }) +
        UI.kpi({ label: 'Pending purchase orders', value: pending.length, sub: U.money0(U.sum(pending, p => S.poTotals(p).ordered - S.poTotals(p).received)) + ' yet to arrive', icon: 'truck', tone: 'gold' }) +
        UI.kpi({ label: 'Purchased this month', value: U.money0(purchasedMonth), sub: 'received value', icon: 'package', tone: 'blue' }) +
        UI.kpi({ label: 'Paid to suppliers', value: U.money0(U.sum(totals, t => t.paid)), sub: 'all time', icon: 'checkCircle' }) +
        '</div>' +
        '<div class="tabs" id="sTabs">' + [['suppliers', 'Suppliers', sups.length], ['pos', 'Purchase orders', pos.length], ['payments', 'Supplier payments']].map(([k, l, c]) => '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + l + (c !== undefined ? ' <span class="count">' + c + '</span>' : '') + '</button>').join('') + '</div><div id="sBody"></div>';
      const body = el.querySelector('#sBody');
      const q = ui.q.toLowerCase();

      if (ui.tab === 'suppliers') {
        const list = sups.filter(s => !q || [s.name, s.contact, s.items, s.phone].join(' ').toLowerCase().includes(q));
        body.innerHTML = '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="sSearch" type="search" placeholder="Search suppliers…" value="' + U.esc(ui.q) + '" /></div></div>' +
          (list.length ? '<div class="grid grid-3">' + list.map(s => {
            const st = S.supplierStats(s.id);
            return '<div class="card supplier-card"><div class="flex"><span class="list-icon">' + I('truck') + '</span><div class="grow"><h4>' + U.esc(s.name) + '</h4><div class="row-sub">' + U.esc(s.items || '') + '</div></div></div>' +
              '<div class="small text-2 col" style="gap:3px"><span>' + I('user') + ' ' + U.esc(s.contact) + '</span><span>' + I('phone') + ' <a href="tel:' + U.esc(s.phone) + '">' + U.esc(s.phone) + '</a></span>' + (s.email ? '<span>' + I('inbox') + ' ' + U.esc(s.email) + '</span>' : '') + (s.address ? '<span>' + I('pin') + ' ' + U.esc(s.address) + '</span>' : '') + '<span>' + I('clock') + ' ' + U.esc(s.terms || '—') + '</span></div>' +
              '<div class="stat-strip"><div class="stat-box"><div class="l">Orders</div><div class="v">' + st.count + '</div></div><div class="stat-box"><div class="l">Outstanding</div><div class="v ' + (st.outstanding > 0 ? 'danger-text' : '') + '">' + U.money0(st.outstanding) + '</div></div></div>' +
              '<div class="flex"><button class="btn btn-sm btn-soft grow" data-newpo="' + s.id + '">' + I('plus') + 'Purchase order</button>' + (canEdit ? '<button class="icon-btn sm" data-editsup="' + s.id + '" title="Edit">' + I('edit') + '</button><button class="icon-btn sm danger" data-delsup="' + s.id + '" title="Delete">' + I('trash') + '</button>' : '') + '</div></div>';
          }).join('') + '</div>' : '<div class="card">' + UI.empty('truck', 'No suppliers found') + '</div>');
        body.querySelector('#sSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
      } else if (ui.tab === 'pos') {
        const list = U.sortBy(pos.filter(p => (ui.poStatus === 'all' || p.status === ui.poStatus) && (!q || (p.poNumber + ' ' + ((DB.supplier(p.supplierId) || {}).name || '')).toLowerCase().includes(q))), p => p.createdAt, -1);
        body.innerHTML = '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="sSearch" type="search" placeholder="PO number or supplier…" value="' + U.esc(ui.q) + '" /></div>' +
          UI.seg('postatus', [['all', 'All'], ['pending', 'Pending'], ['partial', 'Partial'], ['received', 'Received'], ['cancelled', 'Cancelled']], ui.poStatus) + '</div>' +
          '<div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>PO</th><th>Supplier</th><th>Created</th><th>Expected</th><th class="text-right">Order value</th><th class="text-right">Received</th><th class="text-right">Paid</th><th class="text-right">Outstanding</th><th>Status</th><th class="text-right">Actions</th></tr></thead><tbody>' +
            list.map(p => { const t = S.poTotals(p); return '<tr><td class="bold"><a href="#" data-viewpo="' + p.id + '">' + U.esc(p.poNumber) + '</a></td><td>' + U.esc((DB.supplier(p.supplierId) || {}).name || '—') + '</td><td class="small">' + U.fmtDate(p.createdAt) + '</td><td class="small">' + (p.expectedAt ? U.fmtDate(U.parseDay(p.expectedAt)) : '—') + '</td>' +
              '<td class="text-right num">' + U.money0(t.ordered) + '</td><td class="text-right num">' + U.money0(t.received) + '</td><td class="text-right num">' + U.money0(t.paid) + '</td><td class="text-right num bold ' + (t.outstanding > 0 ? 'danger-text' : '') + '">' + U.money0(t.outstanding) + '</td><td>' + S.badge(PO_STATUS, p.status) + '</td>' +
              '<td><div class="actions">' + (['pending', 'partial'].includes(p.status) && canEdit ? '<button class="btn btn-sm btn-soft" data-recv="' + p.id + '">' + I('package') + 'Receive</button>' : '') +
              (p.status !== 'cancelled' && t.ordered - t.paid > 0.005 && S.can('supplier.pay') ? '<button class="btn btn-sm btn-ghost" data-paypo="' + p.id + '">' + I('wallet') + 'Pay</button>' : '') +
              (p.status === 'pending' && canEdit ? '<button class="icon-btn sm ghost danger" data-cancelpo="' + p.id + '" title="Cancel PO">' + I('x') + '</button>' : '') +
              '<button class="icon-btn sm ghost" data-viewpo="' + p.id + '" title="View">' + I('eye') + '</button></div></td></tr>'; }).join('') +
            '</tbody></table></div>' : UI.empty('truck', 'No purchase orders', 'Create a purchase order to restock ingredients.')) + '</div>';
        body.querySelector('#sSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
        UI.bindSeg(body, 'postatus', v => { ui.poStatus = v; App.render(true); });
      } else {
        const pays = [];
        pos.forEach(p => (p.payments || []).forEach(x => pays.push({ ...x, po: p })));
        const list = U.sortBy(pays, p => p.at, -1);
        body.innerHTML = '<div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Supplier</th><th>PO</th><th>Method</th><th>Note</th><th class="text-right">Amount</th></tr></thead><tbody>' +
          list.map(p => '<tr><td class="small">' + U.fmtDateTime(p.at) + '</td><td>' + U.esc((DB.supplier(p.po.supplierId) || {}).name || '—') + '</td><td>' + U.esc(p.po.poNumber) + '</td><td>' + U.esc(p.method) + '</td><td class="small muted">' + U.esc(p.note || '') + '</td><td class="text-right num bold">' + U.money(p.amount) + '</td></tr>').join('') +
          '</tbody><tfoot><tr><td colspan="5">Total paid</td><td class="text-right num">' + U.money(U.sum(list, p => p.amount)) + '</td></tr></tfoot></table></div>' : UI.empty('wallet', 'No supplier payments yet')) + '</div>';
      }

      el.querySelector('#sTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; ui.q = ''; App.render(true); } });
      const as = el.querySelector('#sAddSup'); if (as) as.addEventListener('click', () => supplierForm(null));
      const ap = el.querySelector('#sAddPO'); if (ap) ap.addEventListener('click', () => poForm());
      body.addEventListener('click', async e => {
        const t = e.target.closest('[data-newpo],[data-editsup],[data-delsup],[data-recv],[data-paypo],[data-cancelpo],[data-viewpo]');
        if (!t) return;
        e.preventDefault();
        if (t.dataset.newpo) poForm({ supplierId: t.dataset.newpo });
        else if (t.dataset.editsup) supplierForm(DB.supplier(t.dataset.editsup));
        else if (t.dataset.delsup) {
          if (!S.guard('purchase.edit')) return;
          const s = DB.supplier(t.dataset.delsup);
          if (DB.state.purchases.some(p => p.supplierId === s.id && ['pending', 'partial'].includes(p.status))) { UI.toast('This supplier has open purchase orders', 'warn'); return; }
          if (S.supplierStats(s.id).outstanding > 0) { UI.toast('Settle the outstanding balance before deleting', 'warn'); return; }
          const ok = await UI.confirm({ title: 'Delete ' + s.name + '?', message: 'Past purchase orders remain for reporting.', confirmText: 'Delete', danger: true });
          if (ok) { DB.update(st => { st.suppliers = st.suppliers.filter(x => x.id !== s.id); st.ingredients.forEach(i => { if (i.supplierId === s.id) i.supplierId = null; }); }); UI.toast('Supplier deleted', 'warn'); }
        }
        else if (t.dataset.recv) receiveModal(t.dataset.recv);
        else if (t.dataset.paypo) payModal(t.dataset.paypo);
        else if (t.dataset.viewpo) poDrawer(t.dataset.viewpo);
        else if (t.dataset.cancelpo) {
          const po = DB.find('purchases', t.dataset.cancelpo);
          const ok = await UI.confirm({ title: 'Cancel ' + po.poNumber + '?', message: 'Nothing has been received on this order yet.', confirmText: 'Cancel PO', danger: true });
          if (ok) { DB.update(s => { s.purchases.find(p => p.id === po.id).status = 'cancelled'; }); UI.toast(po.poNumber + ' cancelled', 'warn'); }
        }
      });
    },

    newPO: poForm,
    reorderLowStock() {
      if (!S.guard('purchase.edit')) return;
      const low = S.lowStock();
      if (!low.length) { UI.toast('No low-stock ingredients', 'info'); return; }
      const groups = U.groupBy(low, i => i.supplierId || '');
      UI.modal({
        title: 'Reorder low stock', sub: 'Suggested quantity restores stock to 2.5× the minimum level',
        body: Object.keys(groups).map(sid => {
          const sup = DB.supplier(sid);
          return '<div class="card pad mb-12" style="box-shadow:none"><div class="flex between mb-8"><h4>' + U.esc(sup ? sup.name : 'No supplier assigned') + '</h4>' + (sup ? '<button class="btn btn-sm btn-primary" data-po="' + sid + '">' + I('truck') + 'Create PO</button>' : '') + '</div>' +
            groups[sid].map(i => '<div class="line-row"><span>' + U.esc(i.name) + ' <span class="row-sub">· ' + U.qty(i.stock, i.unit) + ' left (min ' + U.qty(i.minStock, i.unit) + ')</span></span><span class="num semibold">+' + U.qty(Math.max(i.minStock, U.round3(i.minStock * 2.5 - i.stock)), i.unit) + '</span></div>').join('') + '</div>';
        }).join(''),
        actions: [{ label: 'Close', cls: 'btn-ghost' }],
        onMount: ctx => ctx.body.addEventListener('click', e => {
          const b = e.target.closest('[data-po]'); if (!b) return;
          ctx.close();
          poForm({ supplierId: b.dataset.po, lines: groups[b.dataset.po].map(i => ({ ingredientId: i.id, qty: Math.ceil(Math.max(i.minStock, i.minStock * 2.5 - i.stock)), unitCost: i.costPerUnit })) });
        })
      });
    }
  };
})();
