/* Orders list + order detail drawer (shared) */
(function () {
  'use strict';
  window.Views = window.Views || {};

  const ui = { tab: 'active', q: '', type: 'all', pay: 'all', period: 'today', limit: 40 };
  const NEXT_LABEL = { new: 'Accept', accepted: 'Start preparing', preparing: 'Mark ready', ready: 'Mark served' };

  function filtered() {
    let list = DB.state.orders.slice();
    if (ui.period !== 'all') { const r = U.range(ui.period === 'last30' ? 'last30' : ui.period); list = list.filter(o => U.inRange(o.createdAt, r) || (ui.tab === 'active' && !['completed', 'cancelled'].includes(o.status))); }
    if (ui.tab === 'active') list = list.filter(o => !['completed', 'cancelled'].includes(o.status));
    if (ui.tab === 'ready') list = list.filter(o => o.status === 'ready');
    if (ui.tab === 'completed') list = list.filter(o => o.status === 'completed');
    if (ui.tab === 'cancelled') list = list.filter(o => o.status === 'cancelled');
    if (ui.type !== 'all') list = list.filter(o => o.type === ui.type);
    if (ui.pay !== 'all') list = list.filter(o => S.payStatus(o) === ui.pay);
    const q = ui.q.trim().toLowerCase();
    if (q) list = list.filter(o => [o.orderNo, o.invoiceNo, o.customer.name, o.customer.phone, o.type === 'dine-in' ? 'table ' + S.tableLabel(o.tableId) : '', S.tableLabel(o.tableId)].join(' ').toLowerCase().includes(q));
    return U.sortBy(list, o => o.createdAt, -1);
  }

  function rowHtml(o) {
    const t = S.totals(o);
    return '<tr class="clickable" data-oid="' + o.id + '"><td><div class="bold">' + U.esc(o.orderNo) + '</div><div class="row-sub">' + U.fmtDateTime(o.createdAt) + '</div></td>' +
      '<td>' + S.typeBadge(o.type) + '</td>' +
      '<td><div class="semibold">' + U.esc(S.orderTitle(o)) + '</div><div class="row-sub">' + (o.type === 'dine-in' ? (o.guests || '—') + ' guests' : U.esc(o.customer.phone || '')) + '</div></td>' +
      '<td class="num">' + t.itemsCount + '</td>' +
      '<td class="num bold">' + U.money(t.grand) + (t.due > 0 && o.status !== 'cancelled' && t.paid > 0 ? '<div class="row-sub">' + U.money(t.due) + ' due</div>' : '') + '</td>' +
      '<td>' + S.payBadge(o) + '</td>' +
      '<td>' + S.statusBadge(o.status) + (o.delivery && !['cancelled'].includes(o.status) && o.status !== 'completed' ? '<div class="mt-4">' + S.badge(S.DELIVERY_STATUS, o.delivery.status, false) + '</div>' : '') + '</td>' +
      '<td class="muted small"><span data-since="' + o.createdAt + '"' + (['completed', 'cancelled'].includes(o.status) ? ' class="hidden"' : '') + '>' + U.duration(Date.now() - new Date(o.createdAt)) + '</span></td>' +
      '<td><div class="actions"><button class="btn btn-sm btn-soft" data-view="' + o.id + '">' + I('eye') + 'View</button></div></td></tr>';
  }

  Views.orders = {
    subtitle: 'Track every order from kitchen to payment',
    render(el, params) {
      const all = DB.state.orders;
      const counts = {
        active: all.filter(o => !['completed', 'cancelled'].includes(o.status)).length,
        ready: all.filter(o => o.status === 'ready').length
      };
      const list = filtered();
      el.innerHTML =
        '<div class="page-head"><div><h2>Orders</h2><p>' + counts.active + ' active orders · ' + counts.ready + ' ready to serve</p></div><div class="page-actions">' +
        (S.can('order.create') ? '<a class="btn btn-primary" href="#/pos">' + I('plus') + 'New order</a>' : '') + '</div></div>' +
        '<div class="tabs" id="oTabs">' + [['active', 'Active', counts.active], ['ready', 'Ready', counts.ready], ['all', 'All orders'], ['completed', 'Completed'], ['cancelled', 'Cancelled']].map(([k, l, c]) =>
          '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + l + (c !== undefined ? ' <span class="count">' + c + '</span>' : '') + '</button>').join('') + '</div>' +
        '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="oSearch" type="search" placeholder="Order no, customer, phone, table…" value="' + U.esc(ui.q) + '" /></div>' +
        UI.seg('otype', [['all', 'All types'], ['dine-in', 'Dine-in'], ['takeaway', 'Takeaway'], ['delivery', 'Delivery']], ui.type) +
        '<select id="oPay" style="width:auto">' + UI.opt('all', 'Any payment', ui.pay) + Object.keys(S.PAY_STATUS).map(k => UI.opt(k, S.PAY_STATUS[k].label, ui.pay)).join('') + '</select>' +
        '<select id="oPeriod" style="width:auto">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['last30', 'Last 30 days'], ['all', 'All time']].map(([v, l]) => UI.opt(v, l, ui.period)).join('') + '</select></div>' +
        '<div class="card">' + (list.length ?
          '<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Type</th><th>Table / Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Age</th><th></th></tr></thead><tbody>' +
          list.slice(0, ui.limit).map(rowHtml).join('') + '</tbody></table></div>' +
          (list.length > ui.limit ? '<div class="text-center" style="padding:12px"><button class="btn btn-ghost" id="oMore">Show more (' + (list.length - ui.limit) + ' remaining)</button></div>' : '')
          : UI.empty('orders', 'No orders match', ui.tab === 'active' ? 'There are no active orders right now. New orders from the POS will appear here.' : 'Try changing the filters or date period.', S.can('order.create') ? '<a href="#/pos" class="btn btn-primary">' + I('plus') + 'Create order</a>' : '')) + '</div>';

      el.querySelector('#oTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; ui.limit = 40; App.render(true); } });
      el.querySelector('#oSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 220));
      UI.bindSeg(el, 'otype', v => { ui.type = v; App.render(true); });
      el.querySelector('#oPay').addEventListener('change', e => { ui.pay = e.target.value; App.render(true); });
      el.querySelector('#oPeriod').addEventListener('change', e => { ui.period = e.target.value; App.render(true); });
      const more = el.querySelector('#oMore'); if (more) more.addEventListener('click', () => { ui.limit += 60; App.render(true); });
      el.querySelectorAll('[data-oid]').forEach(r => r.addEventListener('click', () => Views.orders.openDetail(r.dataset.oid)));

      if (params.id && params._opened !== params.id) { params._opened = params.id; setTimeout(() => Views.orders.openDetail(params.id), 50); }
    },

    /** Order detail drawer – usable from any module */
    openDetail(id) {
      if (!DB.order(id)) { UI.toast('Order not found (it may have been merged into another table).', 'warn'); return; }
      const m = UI.drawer({ title: 'Order', size: 'wide', body: '', footer: ' ', onMount: ctx => draw(ctx) });
      const off = DB.on(() => { if (!document.body.contains(m.el)) { off(); return; } if (!DB.order(id)) { m.close(); off(); return; } draw(m); });

      function draw(ctx) {
        const o = DB.order(id);
        const t = S.totals(o);
        const kots = S.orderKots(o);
        const closed = ['completed', 'cancelled'].includes(o.status);
        const e = U.esc;
        ctx.el.querySelector('.modal-head h3').innerHTML = e(o.orderNo) + ' <span class="muted" style="font-weight:600;font-size:13px">· ' + e(S.orderTitle(o)) + '</span>';
        let sub = ctx.el.querySelector('.modal-head .sub');
        if (!sub) { sub = document.createElement('div'); sub.className = 'sub'; ctx.el.querySelector('.modal-head .grow').appendChild(sub); }
        sub.innerHTML = '<div class="flex flex-wrap gap-4 mt-4">' + S.typeBadge(o.type) + (o.source === 'qr' ? '<span class="badge b-teal">' + I('qr').replace('class="ic ', 'class="ic xs ') + 'Guest QR order</span>' : '') + S.statusBadge(o.status) + S.payBadge(o) + (o.delivery ? S.badge(S.DELIVERY_STATUS, o.delivery.status, false) : '') + (o.invoiceNo ? '<span class="badge b-gray">' + I('receipt') + e(o.invoiceNo) + '</span>' : '') + '</div>';

        const info = [
          ['Created', U.fmtDateTime(o.createdAt) + ' by ' + S.staffName(o.createdBy)],
          o.type === 'dine-in' ? ['Table', 'Table ' + S.tableLabel(o.tableId) + ' · ' + (o.guests || '—') + ' guests'] : null,
          o.customer.name || o.customer.phone ? ['Customer', (o.customer.name || '—') + (o.customer.phone ? ' · ' + o.customer.phone : '') + (o.customerId ? ' <a href="#/customers?id=' + o.customerId + '" class="small">profile</a>' : '')] : null,
          o.type === 'takeaway' ? ['Pickup time', U.fmtHM(o.pickupTime)] : null,
          o.delivery ? ['Delivery address', e(o.delivery.address)] : null,
          o.delivery && o.delivery.instructions ? ['Instructions', e(o.delivery.instructions)] : null,
          o.delivery ? ['Rider', o.delivery.rider ? e(o.delivery.rider) : '<span class="muted">Not assigned</span>'] : null,
          o.cancelReason ? ['Cancel reason', e(o.cancelReason)] : null
        ].filter(Boolean);

        const kotHtml = kots.length ? kots.map(k => {
          const items = o.items.filter(i => k.itemIds.includes(i.id));
          const canNext = !closed && k.status !== 'served' && k.status !== 'cancelled' && S.can('kitchen.update');
          return '<div class="kot-block"><div class="kb-head"><span>KOT #' + k.kotNo + ' · ' + U.fmtTime(k.createdAt) + '</span><span class="flex gap-4">' + S.statusBadge(k.status) +
            (canNext ? '<button class="btn btn-sm btn-soft" data-kot="' + k.id + '">' + NEXT_LABEL[k.status] + '</button>' : '') +
            '<button class="icon-btn sm ghost" data-printkot="' + k.id + '" title="Print KOT">' + I('printer') + '</button></span></div><div class="kb-items">' +
            items.map(i => '<div class="line-row"><div><b>' + i.qty + '×</b> ' + e(i.name) + (i.variant ? ' <span class="muted">(' + e(i.variant) + ')</span>' : '') +
              (i.addons.length ? '<div class="row-sub">+ ' + i.addons.map(a => e(a.name)).join(', ') + '</div>' : '') + (i.note ? '<div class="row-sub warn-text">“' + e(i.note) + '”</div>' : '') + '</div>' +
              '<div class="flex gap-4"><span class="num semibold">' + U.money(i.unitPrice * i.qty) + '</span>' +
              (!closed && ['new', 'accepted', 'preparing'].includes(k.status) && S.can('order.void') && o.items.length > 1 ? '<button class="icon-btn sm ghost danger" data-void="' + i.id + '" title="Void item">' + I('x') + '</button>' : '') + '</div></div>').join('') + '</div></div>';
        }).join('') : '<div class="kot-block"><div class="kb-items">' + o.items.map(i => '<div class="line-row"><div><b>' + i.qty + '×</b> ' + e(i.name) + (i.variant ? ' <span class="muted">(' + e(i.variant) + ')</span>' : '') + (i.addons.length ? '<div class="row-sub">+ ' + i.addons.map(a => e(a.name)).join(', ') + '</div>' : '') + '</div><span class="num semibold">' + U.money(i.unitPrice * i.qty) + '</span></div>').join('') + '</div></div>';

        const pays = o.payments.map(p => '<div class="line-row"><span>' + I({ Cash: 'cash', UPI: 'upi', Card: 'card' }[p.method] || 'other') + ' ' + e(p.method) + (p.ref ? ' <span class="row-sub">' + e(p.ref) + '</span>' : '') + '<div class="row-sub">' + U.fmtDateTime(p.at) + ' · ' + e(S.staffName(p.by)) + '</div></span><span class="num bold success-text">' + U.money(p.amount) + '</span></div>').join('') +
          o.refunds.map(r => '<div class="line-row"><span>' + I('undo') + ' Refund · ' + e(r.method) + '<div class="row-sub">' + e(r.reason) + ' · ' + U.fmtDateTime(r.at) + '</div></span><span class="num bold danger-text">−' + U.money(r.amount) + '</span></div>').join('');

        const tl = o.timeline.map(x => {
          const lbl = (S.ORDER_STATUS[x.status] || {}).label || ({ billed: 'Bill generated', payment: 'Payment recorded', refund: 'Refund recorded', discount: 'Discount updated', transfer: 'Table transfer', merge: 'Tables merged', void: 'Item voided', 'delivery:dispatched': 'Out for delivery', 'delivery:delivered': 'Delivered', 'delivery:pending': 'Awaiting dispatch' }[x.status] || x.status);
          return '<li><b>' + e(lbl) + '</b>' + (x.note ? ' · ' + e(x.note) : '') + '<div class="row-sub">' + U.fmtDateTime(x.at) + ' · ' + e(S.staffName(x.by)) + '</div></li>';
        }).reverse().join('');

        ctx.setBody(
          '<dl class="kv mb-16" style="grid-template-columns:auto 1fr">' + info.map(([k, v]) => '<dt>' + k + '</dt><dd style="text-align:left;font-weight:500">' + v + '</dd>').join('') + '</dl>' +
          (o.notes ? '<div class="alert warn mb-12">' + I('note') + '<div><b>Kitchen instructions:</b> ' + e(o.notes) + '</div></div>' : '') +
          '<h4 class="mb-8">Items & kitchen tickets</h4>' + kotHtml +
          '<div class="card pad mt-12" style="box-shadow:none;background:#FAFBFA"><div class="totals">' +
          '<div class="row"><span>Subtotal</span><span>' + U.money(t.subtotal) + '</span></div>' +
          (t.discount ? '<div class="row discount"><span>Discount' + (o.discount.type === 'percent' ? ' (' + o.discount.value + '%)' : '') + (o.discount.reason ? ' · ' + e(o.discount.reason) : '') + '</span><span>−' + U.money(t.discount) + '</span></div>' : '') +
          (t.service ? '<div class="row"><span>Service charge (' + o.serviceRate + '%)</span><span>' + U.money(t.service) + '</span></div>' : '') +
          '<div class="row"><span>CGST ' + o.taxRate / 2 + '% + SGST ' + o.taxRate / 2 + '%</span><span>' + U.money(t.tax) + '</span></div>' +
          (t.delivery ? '<div class="row"><span>Delivery charge</span><span>' + U.money(t.delivery) + '</span></div>' : '') +
          '<div class="row grand"><span>Total</span><span>' + U.money(t.grand) + '</span></div>' +
          '<div class="row"><span>Paid</span><span class="success-text">' + U.money(t.paid) + '</span></div>' +
          (t.refunded ? '<div class="row"><span>Refunded</span><span class="danger-text">−' + U.money(t.refunded) + '</span></div>' : '') +
          (o.status !== 'cancelled' ? '<div class="row bold"><span>Balance due</span><span class="' + (t.due > 0 ? 'danger-text' : '') + '">' + U.money(t.due) + '</span></div>' : '') +
          '</div></div>' +
          (pays ? '<h4 class="mt-16 mb-8">Payments</h4>' + pays : '') +
          '<h4 class="mt-16 mb-8">Timeline</h4><ul class="timeline">' + tl + '</ul>'
        );

        // footer actions
        const can = S.can.bind(S);
        const btn = (act, label, cls = '', icon = '') => '<button class="btn ' + cls + '" data-a="' + act + '">' + (icon ? I(icon) : '') + label + '</button>';
        let f = '';
        if (!closed) {
          if (can('order.cancel')) f += btn('cancel', 'Cancel order', 'btn-danger left', 'x');
          if (can('order.create')) f += btn('add', 'Add items', 'btn-ghost', 'plus');
          if (can('order.discount') && t.paid === 0) f += btn('discount', 'Discount', 'btn-ghost', 'percent');
          if (o.delivery && o.delivery.status === 'pending' && ['ready', 'served'].includes(o.status)) f += btn('dispatch', 'Dispatch', 'btn-soft', 'bike');
          if (o.delivery && o.delivery.status === 'dispatched') f += btn('delivered', 'Mark delivered', 'btn-soft', 'check');
          if (can('bill.generate')) f += btn('bill', o.invoiceNo ? 'View bill' : 'Generate bill', 'btn-ghost', 'receipt');
          if (t.due > 0 && can('payment.record')) f += btn('pay', 'Record payment', 'btn-gold', 'wallet');
          if (S.canComplete(o).ok) f += btn('complete', o.type === 'dine-in' ? 'Close table & complete' : 'Complete order', 'btn-primary', 'checkCircle');
        } else {
          if (o.status === 'completed' && t.paid - t.refunded > 0 && can('payment.refund')) f += btn('refund', 'Refund', 'btn-danger left', 'undo');
          f += btn('print', 'Print receipt', 'btn-ghost', 'printer') + btn('download', 'Download', 'btn-ghost', 'download');
          if (o.status === 'completed') f += btn('bill', 'View invoice', 'btn-primary', 'receipt');
        }
        if (!closed && t.paid - t.refunded > 0 && can('payment.refund')) f += btn('refund', 'Refund', 'btn-ghost', 'undo');
        ctx.el.querySelector('.modal-foot').innerHTML = f;
      }

      m.el.addEventListener('click', async e => {
        const o = DB.order(id); if (!o) return;
        const kb = e.target.closest('[data-kot]');
        if (kb) { try { S.advanceKot(kb.dataset.kot); UI.toast('Kitchen status updated'); } catch (_) { /* toast shown */ } return; }
        const pk = e.target.closest('[data-printkot]');
        if (pk) { Receipt.printKot(DB.kot(pk.dataset.printkot)); return; }
        const vd = e.target.closest('[data-void]');
        if (vd) {
          const it = o.items.find(i => i.id === vd.dataset.void);
          const res = await UI.confirm({ title: 'Void item?', message: 'Remove <b>' + it.qty + ' × ' + U.esc(it.name) + '</b> from ' + U.esc(o.orderNo) + '?', confirmText: 'Void item', danger: true, extra: '<label class="check small mt-8"><input type="checkbox" name="restock" checked /> Return ingredients to stock</label>' });
          if (res) { try { S.voidItem(id, it.id, res.restock); UI.toast('Item voided'); } catch (_) { /* */ } }
          return;
        }
        const a = e.target.closest('[data-a]'); if (!a) return;
        switch (a.dataset.a) {
          case 'add': m.close(); App.go('#/pos?order=' + id); break;
          case 'cancel': Views.orders.cancelFlow(id); break;
          case 'discount': Views.orders.discountFlow(id); break;
          case 'dispatch': {
            const rider = await UI.prompt({ title: 'Dispatch order', label: 'Delivery rider name', placeholder: 'e.g. Salman', value: o.delivery.rider || '', confirmText: 'Dispatch' });
            if (rider !== null) { S.updateDelivery(id, 'dispatched', rider); UI.toast(o.orderNo + ' is out for delivery'); }
            break;
          }
          case 'delivered': S.updateDelivery(id, 'delivered'); UI.toast('Marked as delivered'); break;
          case 'bill': Views.billing.openBill(id); break;
          case 'pay': Views.billing.openPayment(id); break;
          case 'refund': Views.billing.openRefund(id); break;
          case 'complete':
            try { S.completeOrder(id); UI.toast(o.orderNo + ' completed' + (o.type === 'dine-in' ? ' · table closed' : '')); } catch (_) { /* */ }
            break;
          case 'print': Receipt.print(o); break;
          case 'download': Receipt.download(o); break;
        }
      });
      return m;
    },

    async cancelFlow(id) {
      if (!S.guard('order.cancel')) return;
      const o = DB.order(id);
      const started = S.orderKots(o).some(k => ['preparing', 'ready', 'served'].includes(k.status));
      const res = await UI.confirm({
        title: 'Cancel ' + o.orderNo + '?', danger: true, confirmText: 'Cancel order', cancelText: 'Keep order',
        message: 'The kitchen tickets will be withdrawn' + (o.tableId ? ' and Table ' + U.esc(S.tableLabel(o.tableId)) + ' will be released' : '') + '.',
        extra: '<div class="field mt-12"><label>Reason <span class="req">*</span></label><select name="reason">' + UI.options(['Customer cancelled', 'Customer left', 'Ordered by mistake', 'Item unavailable', 'Long waiting time', 'Other'], '') + '</select></div>' +
          '<label class="check small mt-12"><input type="checkbox" name="restock"' + (started ? '' : ' checked') + ' /> Return ingredients to stock' + (started ? ' <span class="muted">(food already being prepared)</span>' : '') + '</label>'
      });
      if (!res) return;
      try { S.cancelOrder(id, res.reason, res.restock); UI.toast(o.orderNo + ' cancelled', 'warn'); } catch (_) { /* */ }
    },

    discountFlow(id) {
      if (!S.guard('order.discount')) return;
      const o = DB.order(id);
      const d = o.discount || { type: 'percent', value: 10, reason: '' };
      UI.modal({
        title: 'Discount · ' + o.orderNo, size: 'sm',
        body: '<form id="odForm" class="col gap-12" onsubmit="return false">' + UI.seg('dt', [['percent', 'Percentage %'], ['flat', 'Flat amount']], d.type).replace('class="seg"', 'class="seg block"') +
          '<div class="field"><label>Value</label><input name="value" type="number" min="0" step="0.5" required value="' + d.value + '" /></div>' +
          '<div class="field"><label>Reason</label><input name="reason" type="text" value="' + U.esc(d.reason || '') + '" /></div></form>',
        actions: [
          ...(o.discount ? [{ label: 'Remove', cls: 'btn-danger left', onClick: ctx => { S.applyDiscount(id, null); ctx.close(); UI.toast('Discount removed'); } }] : []),
          { label: 'Cancel', cls: 'btn-ghost' },
          { label: 'Apply', cls: 'btn-primary', onClick: ctx => {
            const type = ctx.q('[data-seg=dt] .active').dataset.val;
            const f = ctx.q('#odForm');
            if (!U.validate(f, { value: v => type === 'percent' && v > 100 ? 'Cannot exceed 100%' : !(v > 0) ? 'Enter a value above 0' : '' })) return;
            const data = U.formData(f);
            try { S.applyDiscount(id, { type, value: data.value, reason: data.reason }); ctx.close(); UI.toast('Discount applied'); } catch (_) { /* */ }
          } }
        ],
        onMount: ctx => UI.bindSeg(ctx.body, 'dt', () => {})
      });
    }
  };
})();
