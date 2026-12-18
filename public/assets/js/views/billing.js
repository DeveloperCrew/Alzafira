/* Billing & payments: pending bills, invoices, payment history, payment / refund / bill modals */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { tab: 'history', period: 'today', method: 'all', q: '' };
  const METHOD_ICON = { Cash: 'cash', UPI: 'upi', Card: 'card', Other: 'other' };

  function fakeQR(seedStr) {
    let h = 0; for (const c of seedStr) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = U.rng(h || 7), n = 25, s = 6;
    let cells = '';
    const finder = (x, y) => '<rect x="' + x * s + '" y="' + y * s + '" width="' + 7 * s + '" height="' + 7 * s + '" fill="#2A1610"/><rect x="' + (x + 1) * s + '" y="' + (y + 1) * s + '" width="' + 5 * s + '" height="' + 5 * s + '" fill="#fff"/><rect x="' + (x + 2) * s + '" y="' + (y + 2) * s + '" width="' + 3 * s + '" height="' + 3 * s + '" fill="#2A1610"/>';
    const inFinder = (x, y) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && rnd() < 0.48) cells += '<rect x="' + x * s + '" y="' + y * s + '" width="' + s + '" height="' + s + '" fill="#2A1610"/>';
    return '<svg viewBox="0 0 ' + n * s + ' ' + n * s + '" width="100%" height="100%">' + cells + finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7) + '</svg>';
  }

  Views.billing = {
    subtitle: 'Bills, invoices and payment history (simulated payments)',
    render(el, params) {
      if (params.tab && params._t !== params.tab) { params._t = params.tab; ui.tab = params.tab; }
      const today = U.range('today');
      const pays = S.paymentsIn(today);
      const byMethod = {};
      pays.filter(p => p.kind === 'payment').forEach(p => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amount; });
      const pending = DB.state.orders.filter(o => o.status !== 'cancelled' && S.totals(o).due > 0.005);
      const pendingDue = U.sum(pending, o => S.totals(o).due);
      const refundsToday = U.sum(pays.filter(p => p.kind === 'refund'), p => p.amount);

      el.innerHTML =
        '<div class="page-head"><div><h2>Billing & Payments</h2><p>Payments are simulated for this demo — no real money is processed.</p></div></div>' +
        '<div class="kpi-grid">' +
        UI.kpi({ label: 'Collected today', value: U.money0(U.sum(pays.filter(p => p.kind === 'payment'), p => p.amount)), sub: pays.filter(p => p.kind === 'payment').length + ' payments', icon: 'wallet', cls: 'highlight' }) +
        ['Cash', 'UPI', 'Card', 'Other'].map(m => UI.kpi({ label: m, value: U.money0(byMethod[m] || 0), sub: 'today', icon: METHOD_ICON[m], tone: m === 'UPI' ? 'blue' : m === 'Card' ? 'purple' : m === 'Other' ? 'gold' : '' })).join('') +
        UI.kpi({ label: 'Pending dues', value: '<span class="' + (pendingDue ? 'danger-text' : '') + '">' + U.money0(pendingDue) + '</span>', sub: pending.length + ' open bills', icon: 'clock', tone: 'red' }) +
        UI.kpi({ label: 'Refunds today', value: U.money0(refundsToday), sub: pays.filter(p => p.kind === 'refund').length + ' refunds', icon: 'undo', tone: 'gold' }) +
        '</div>' +
        '<div class="tabs" id="bTabs">' + [['pending', 'Awaiting payment', pending.length], ['invoices', 'Invoices'], ['history', 'Payment history']].map(([k, l, c]) => '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + l + (c !== undefined ? ' <span class="count">' + c + '</span>' : '') + '</button>').join('') + '</div>' +
        '<div id="bBody"></div>';

      const body = el.querySelector('#bBody');
      const periodSel = '<select id="bPeriod" style="width:auto">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['last30', 'Last 30 days']].map(([v, l]) => UI.opt(v, l, ui.period)).join('') + '</select>';
      const search = '<div class="search"><span>' + I('search') + '</span><input id="bSearch" type="search" placeholder="Invoice, order or customer…" value="' + U.esc(ui.q) + '" /></div>';
      const q = ui.q.trim().toLowerCase();
      const match = o => !q || [o.orderNo, o.invoiceNo, o.customer.name, o.customer.phone, S.orderTitle(o)].join(' ').toLowerCase().includes(q);

      if (ui.tab === 'pending') {
        const list = U.sortBy(pending.filter(match), o => o.createdAt, -1);
        body.innerHTML = '<div class="toolbar">' + search + '</div><div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Order / Invoice</th><th>For</th><th>Kitchen</th><th class="text-right">Total</th><th class="text-right">Paid</th><th class="text-right">Due</th><th>Payment</th><th></th></tr></thead><tbody>' +
          list.map(o => { const t = S.totals(o); return '<tr><td><div class="bold">' + U.esc(o.orderNo) + '</div><div class="row-sub">' + (o.invoiceNo ? U.esc(o.invoiceNo) : 'Bill not generated') + '</div></td><td>' + S.typeBadge(o.type) + ' <span class="semibold">' + U.esc(S.orderTitle(o)) + '</span></td><td>' + S.statusBadge(o.status) + '</td>' +
            '<td class="text-right num">' + U.money(t.grand) + '</td><td class="text-right num">' + U.money(t.paid) + '</td><td class="text-right num bold danger-text">' + U.money(t.due) + '</td><td>' + S.payBadge(o) + '</td>' +
            '<td><div class="actions"><button class="btn btn-sm btn-ghost" data-bill="' + o.id + '">' + I('receipt') + 'Bill</button>' + (S.can('payment.record') ? '<button class="btn btn-sm btn-gold" data-pay="' + o.id + '">' + I('wallet') + 'Pay</button>' : '') + '</div></td></tr>'; }).join('') +
          '</tbody></table></div>' : UI.empty('checkCircle', 'No pending payments', 'All bills are settled. Orders with an outstanding balance will appear here.')) + '</div>';
      } else if (ui.tab === 'invoices') {
        const r = U.range(ui.period);
        const list = U.sortBy(DB.state.orders.filter(o => o.invoiceNo && U.inRange(o.billedAt || o.createdAt, r) && match(o)), o => o.billedAt || o.createdAt, -1);
        const tot = U.sum(list, o => S.totals(o).grand);
        body.innerHTML = '<div class="toolbar">' + search + periodSel + '<span class="muted small">' + list.length + ' invoices · ' + U.money(tot) + '</span></div><div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Invoice</th><th>Order</th><th>Customer / Table</th><th>Date</th><th class="text-right">Amount</th><th>Methods</th><th>Status</th><th></th></tr></thead><tbody>' +
          list.slice(0, 150).map(o => '<tr><td class="bold">' + U.esc(o.invoiceNo) + '</td><td>' + U.esc(o.orderNo) + '</td><td>' + U.esc(S.orderTitle(o)) + '</td><td class="small">' + U.fmtDateTime(o.billedAt || o.createdAt) + '</td><td class="text-right num bold">' + U.money(S.totals(o).grand) + '</td>' +
            '<td class="small">' + U.esc([...new Set(o.payments.map(p => p.method))].join(', ') || '—') + '</td><td>' + S.payBadge(o) + '</td>' +
            '<td><div class="actions"><button class="icon-btn sm ghost" data-bill="' + o.id + '" title="View">' + I('eye') + '</button><button class="icon-btn sm ghost" data-print="' + o.id + '" title="Print">' + I('printer') + '</button><button class="icon-btn sm ghost" data-dl="' + o.id + '" title="Download">' + I('download') + '</button></div></td></tr>').join('') +
          '</tbody></table></div>' : UI.empty('receipt', 'No invoices in this period')) + '</div>';
      } else {
        const r = U.range(ui.period);
        let list = S.paymentsIn(r);
        if (ui.method !== 'all') list = list.filter(p => p.method === ui.method);
        if (q) list = list.filter(p => match(p.order) || (p.ref || '').toLowerCase().includes(q));
        const inSum = U.sum(list.filter(p => p.kind === 'payment'), p => p.amount), outSum = U.sum(list.filter(p => p.kind === 'refund'), p => p.amount);
        body.innerHTML = '<div class="toolbar">' + search + periodSel + '<select id="bMethod" style="width:auto">' + UI.opt('all', 'All methods', ui.method) + ['Cash', 'UPI', 'Card', 'Other'].map(m => UI.opt(m, m, ui.method)).join('') + '</select>' +
          '<span class="muted small">In ' + U.money(inSum) + ' · Refunds ' + U.money(outSum) + ' · Net ' + U.money(inSum - outSum) + '</span></div><div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date & time</th><th>Type</th><th>Invoice / Order</th><th>Method</th><th>Reference</th><th>By</th><th class="text-right">Amount</th></tr></thead><tbody>' +
          list.slice(0, 200).map(p => '<tr class="clickable" data-open="' + p.order.id + '"><td class="small">' + U.fmtDateTime(p.at) + '</td><td>' + (p.kind === 'refund' ? '<span class="badge b-red">Refund</span>' : '<span class="badge b-green">Payment</span>') + '</td>' +
            '<td><div class="semibold">' + U.esc(p.order.invoiceNo || '—') + '</div><div class="row-sub">' + U.esc(p.order.orderNo) + '</div></td><td>' + I(METHOD_ICON[p.method] || 'other') + ' ' + U.esc(p.method) + '</td><td class="small muted">' + U.esc(p.kind === 'refund' ? p.reason : (p.ref || '—')) + '</td><td class="small">' + U.esc(S.staffName(p.by)) + '</td>' +
            '<td class="text-right num bold ' + (p.kind === 'refund' ? 'danger-text' : 'success-text') + '">' + (p.kind === 'refund' ? '−' : '') + U.money(p.amount) + '</td></tr>').join('') +
          '</tbody></table></div>' : UI.empty('wallet', 'No transactions', 'Payments and refunds recorded in this period appear here.')) + '</div>';
      }

      el.querySelector('#bTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; App.render(true); } });
      const bs = el.querySelector('#bSearch'); if (bs) bs.addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 220));
      const bp = el.querySelector('#bPeriod'); if (bp) bp.addEventListener('change', e => { ui.period = e.target.value; App.render(true); });
      const bm = el.querySelector('#bMethod'); if (bm) bm.addEventListener('change', e => { ui.method = e.target.value; App.render(true); });
      body.addEventListener('click', e => {
        const t = e.target.closest('[data-pay],[data-bill],[data-print],[data-dl],[data-open]'); if (!t) return;
        if (t.dataset.pay) Views.billing.openPayment(t.dataset.pay);
        else if (t.dataset.bill) Views.billing.openBill(t.dataset.bill);
        else if (t.dataset.print) Receipt.print(DB.order(t.dataset.print));
        else if (t.dataset.dl) Receipt.download(DB.order(t.dataset.dl));
        else if (t.dataset.open) Views.orders.openDetail(t.dataset.open);
      });
    },

    /** Bill / invoice preview. Generates the invoice number if needed. */
    openBill(id) {
      let o = DB.order(id);
      if (!o) return;
      if (!o.invoiceNo || (o.status !== 'completed' && o.tableId && DB.table(o.tableId) && DB.table(o.tableId).status === 'occupied')) {
        if (!S.guard('bill.generate')) return;
        try { o = S.generateBill(id); UI.toast('Bill ' + o.invoiceNo + ' generated' + (o.tableId ? ' · Table ' + S.tableLabel(o.tableId) + ' moved to billing' : '')); } catch (e) { return; }
      }
      const t = S.totals(o);
      UI.modal({
        title: (t.due > 0 ? 'Bill ' : 'Invoice ') + o.invoiceNo, sub: o.orderNo + ' · ' + U.esc(S.orderTitle(o)), size: 'sm',
        body: '<div class="receipt-preview">' + Receipt.html(o) + '</div>',
        actions: [
          { label: 'Download', cls: 'btn-ghost left', icon: 'download', onClick: () => Receipt.download(DB.order(id)) },
          { label: 'Print', cls: 'btn-ghost', icon: 'printer', onClick: () => Receipt.print(DB.order(id)) },
          ...(t.due > 0 && S.can('payment.record') ? [{ label: 'Collect ' + U.money(t.due), cls: 'btn-gold', icon: 'wallet', onClick: ctx => { ctx.close(); Views.billing.openPayment(id); } }] : [{ label: 'Done', cls: 'btn-primary' }])
        ]
      });
    },

    /** Payment modal with simulated Cash / UPI / Card / Other flows */
    openPayment(id) {
      if (!S.guard('payment.record')) return;
      const o0 = DB.order(id);
      if (!o0) return;
      const t0 = S.totals(o0);
      if (t0.due <= 0) { UI.toast('This order is already fully paid', 'info'); return; }
      const methods = DB.state.settings.paymentMethods.filter(m => m.enabled);
      const st = { method: methods[0] ? methods[0].id : 'Cash', amount: t0.due, tendered: '', ref: '', approved: false, processing: false };
      const isUpi = () => st.method === 'UPI', isCard = () => st.method === 'Card', isCash = () => st.method === 'Cash';
      const kitchenDone = S.KITCHEN_FLOW.indexOf(o0.status) >= S.KITCHEN_FLOW.indexOf('ready');
      const completeLabel = o0.type === 'dine-in' ? 'Close table ' + S.tableLabel(o0.tableId) + ' after full payment' : 'Mark order completed after full payment';

      const methodPanel = () => {
        const o = DB.order(id);
        if (isCash()) {
          const change = Number(st.tendered) > st.amount ? Number(st.tendered) - st.amount : 0;
          const suggestions = [...new Set([Math.ceil(st.amount / 100) * 100, Math.ceil(st.amount / 500) * 500, Math.ceil(st.amount / 1000) * 1000, 2000])].filter(v => v >= st.amount).slice(0, 4);
          return '<div class="form-grid"><div class="field"><label for="payTendered">Cash received</label><input id="payTendered" type="number" min="0" step="1" value="' + U.esc(st.tendered) + '" placeholder="' + st.amount + '" /></div>' +
            '<div class="field"><label>Change to return</label><div class="stat-box"><div class="v" id="payChange">' + U.money(change) + '</div></div></div></div>' +
            '<div class="quick-amts mt-8">' + suggestions.map(v => '<button type="button" class="chip" data-tender="' + v + '">' + U.money0(v) + '</button>').join('') + '</div>';
        }
        if (isUpi()) {
          return '<div class="flex gap-16 flex-wrap" style="align-items:center"><div class="qr-box">' + fakeQR((o.invoiceNo || o.orderNo) + st.amount) + '</div>' +
            '<div class="grow col"><div class="badge b-blue" style="align-self:flex-start">Demo QR · not a real payment code</div><div class="small text-2">Ask the customer to scan and pay <b>' + U.money(st.amount) + '</b> to <b>' + U.esc(DB.state.settings.name) + '</b>. Enter the UPI reference once the payment is confirmed on your device.</div>' +
            '<div class="field"><label for="payRef">UPI reference no.</label><input id="payRef" type="text" value="' + U.esc(st.ref) + '" placeholder="e.g. 4329 8812 0091" /></div>' +
            '<button type="button" class="btn btn-sm btn-soft" data-simref style="align-self:flex-start">' + I('sparkle') + 'Simulate customer payment</button></div></div>';
        }
        if (isCard()) {
          return '<div class="form-grid"><div class="field"><label for="payRef">Card last 4 digits</label><input id="payRef" type="text" inputmode="numeric" maxlength="4" value="' + U.esc(st.ref) + '" placeholder="1234" /></div>' +
            '<div class="field"><label>Terminal status</label><div class="stat-box flex" id="cardStatus">' + (st.processing ? '<span class="spinner"></span> Processing…' : st.approved ? '<span class="success-text bold">' + I('checkCircle') + ' Approved (simulated)</span>' : '<span class="muted">Waiting for card</span>') + '</div></div></div>' +
            '<button type="button" class="btn btn-sm btn-soft mt-8" data-swipe' + (st.approved ? ' disabled' : '') + '>' + I('card') + 'Send to card terminal (simulated)</button>';
        }
        return '<div class="field"><label for="payRef">Payment details</label><input id="payRef" type="text" value="' + U.esc(st.ref) + '" placeholder="e.g. Swiggy / Zomato settlement, voucher, wallet" /></div>';
      };

      const body = () => {
        const o = DB.order(id), t = S.totals(o);
        return '<div class="due-box mb-16"><div><div class="l">' + U.esc(o.orderNo) + ' · ' + U.esc(S.orderTitle(o)) + '</div><div class="small" style="color:#CFE0D6">Total ' + U.money(t.grand) + (t.paid ? ' · paid ' + U.money(t.paid) : '') + '</div></div><div class="text-right"><div class="l">Balance due</div><div class="v">' + U.money(t.due) + '</div></div></div>' +
          '<div class="label mb-8">Payment method</div><div class="pay-methods mb-16">' + methods.map(m => '<button type="button" class="pay-method ' + (m.id === st.method ? 'active' : '') + '" data-method="' + U.esc(m.id) + '">' + I(METHOD_ICON[m.id] || 'other') + U.esc(m.label) + '</button>').join('') + '</div>' +
          '<div class="form-grid mb-12"><div class="field"><label for="payAmt">Amount to record</label><input id="payAmt" type="number" min="1" step="0.01" max="' + t.due + '" value="' + st.amount + '" /><span class="hint">Enter less than the due amount for a partial / split payment.</span></div>' +
          '<div class="field"><label>&nbsp;</label><div class="flex"><button type="button" class="chip" data-amt="full">Full ' + U.money0(t.due) + '</button><button type="button" class="chip" data-amt="half">Half</button></div></div></div>' +
          '<div id="methodPanel">' + methodPanel() + '</div>' +
          '<hr><label class="check small"><input type="checkbox" id="payComplete"' + (kitchenDone ? ' checked' : '') + ' /> ' + U.esc(completeLabel) + '</label>' +
          (kitchenDone ? '' : '<div class="hint mt-4">The kitchen has not finished this order yet – it will stay open after payment until it is ready.</div>') +
          '<div class="alert info mt-12 small">' + I('info') + '<div>Demo mode: this records a simulated payment. No real transaction is processed.</div></div>';
      };

      const m = UI.modal({
        title: 'Record payment', size: 'lg', body: body(), noAutofocus: true,
        actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: 'Record payment', cls: 'btn-primary', id: 'payGo', icon: 'check', onClick: ctx => submit(ctx) }],
        onMount: ctx => bind(ctx)
      });

      function refreshPanel(ctx) { ctx.q('#methodPanel').innerHTML = methodPanel(); updateBtn(ctx); }
      function updateBtn(ctx) { const b = ctx.q('#payGo'); if (b) b.innerHTML = I('check') + 'Record ' + U.money(st.amount || 0) + ' · ' + U.esc(st.method); }
      function bind(ctx) {
        updateBtn(ctx);
        ctx.body.addEventListener('click', e => {
          const mb = e.target.closest('[data-method]');
          if (mb) { st.method = mb.dataset.method; st.ref = ''; st.approved = false; ctx.qa('[data-method]').forEach(x => x.classList.toggle('active', x === mb)); refreshPanel(ctx); return; }
          const am = e.target.closest('[data-amt]');
          if (am) { const due = S.totals(DB.order(id)).due; st.amount = am.dataset.amt === 'full' ? due : U.round2(due / 2); ctx.q('#payAmt').value = st.amount; st.approved = false; refreshPanel(ctx); return; }
          const td = e.target.closest('[data-tender]');
          if (td) { st.tendered = td.dataset.tender; refreshPanel(ctx); return; }
          if (e.target.closest('[data-simref]')) { st.ref = String(Math.floor(1e11 + Math.random() * 9e11)); refreshPanel(ctx); UI.toast('Simulated: customer paid via UPI', 'info'); return; }
          if (e.target.closest('[data-swipe]')) {
            const last4 = (ctx.q('#payRef').value || '').trim();
            if (!/^\d{4}$/.test(last4)) { ctx.q('#payRef').classList.add('invalid'); UI.toast('Enter the last 4 digits of the card', 'warn'); return; }
            st.ref = last4; st.processing = true; refreshPanel(ctx);
            setTimeout(() => { st.processing = false; st.approved = true; if (document.body.contains(ctx.el)) refreshPanel(ctx); }, 1300);
          }
        });
        ctx.body.addEventListener('input', e => {
          if (e.target.id === 'payAmt') { st.amount = U.round2(Number(e.target.value) || 0); st.approved = false; updateBtn(ctx); if (isCash()) { const c = ctx.q('#payChange'); if (c) c.textContent = U.money(Number(st.tendered) > st.amount ? Number(st.tendered) - st.amount : 0); } }
          if (e.target.id === 'payTendered') { st.tendered = e.target.value; const c = ctx.q('#payChange'); if (c) c.textContent = U.money(Number(st.tendered) > st.amount ? Number(st.tendered) - st.amount : 0); }
          if (e.target.id === 'payRef') st.ref = e.target.value.trim();
        });
      }
      function submit(ctx) {
        const o = DB.order(id), t = S.totals(o);
        const amt = U.round2(st.amount);
        const amtEl = ctx.q('#payAmt');
        if (!(amt > 0)) { amtEl.classList.add('invalid'); UI.toast('Enter an amount greater than zero', 'warn'); return; }
        if (amt > t.due + 0.005) { amtEl.classList.add('invalid'); UI.toast('Amount exceeds balance due (' + U.money(t.due) + ')', 'warn'); return; }
        if (isCash() && st.tendered !== '' && Number(st.tendered) < amt) { ctx.q('#payTendered').classList.add('invalid'); UI.toast('Cash received is less than the amount', 'warn'); return; }
        if (isUpi() && !st.ref) { ctx.q('#payRef').classList.add('invalid'); UI.toast('Enter the UPI reference (or simulate the payment)', 'warn'); return; }
        if (isCard() && !st.approved) { UI.toast('Send the payment to the card terminal first', 'warn'); return; }
        const complete = ctx.q('#payComplete').checked && S.KITCHEN_FLOW.indexOf(o.status) >= S.KITCHEN_FLOW.indexOf('ready');
        let after;
        try {
          after = S.recordPayment(id, { amount: amt, method: st.method, ref: isCard() ? 'Card •••• ' + st.ref : st.ref, tendered: isCash() && st.tendered ? Number(st.tendered) : null }, { complete });
        } catch (e) { return; }
        const at = S.totals(after);
        const change = isCash() && Number(st.tendered) > amt ? Number(st.tendered) - amt : 0;
        ctx.close();
        UI.toast('Payment of ' + U.money(amt) + ' recorded' + (at.due > 0 ? ' · ' + U.money(at.due) + ' still due' : ''));
        UI.modal({
          title: at.due > 0 ? 'Partial payment recorded' : 'Payment complete', size: 'sm',
          body: '<div class="text-center"><div class="confirm-icon" style="margin:0 auto 12px;background:var(--green-bg);color:var(--green)">' + I('checkCircle') + '</div>' +
            '<h3>' + U.money(amt) + ' via ' + U.esc(st.method) + '</h3><p class="muted mt-4">' + U.esc(after.invoiceNo) + ' · ' + U.esc(after.orderNo) + '</p>' +
            (change ? '<div class="alert warn mt-12" style="justify-content:center">Return change: <b>' + U.money(change) + '</b></div>' : '') +
            (at.due > 0 ? '<div class="alert danger mt-12" style="justify-content:center">Balance due: <b>' + U.money(at.due) + '</b></div>' : '<p class="small mt-12">' + (after.status === 'completed' ? (after.type === 'dine-in' ? 'Table closed and order completed.' : 'Order completed.') : 'Order remains open until the kitchen finishes / it is completed.') + '</p>') + '</div>',
          actions: [
            { label: 'Download', cls: 'btn-ghost left', icon: 'download', onClick: () => Receipt.download(DB.order(id)) },
            { label: 'Print receipt', cls: 'btn-ghost', icon: 'printer', onClick: () => Receipt.print(DB.order(id)) },
            at.due > 0 ? { label: 'Collect remaining', cls: 'btn-gold', onClick: c => { c.close(); Views.billing.openPayment(id); } } : { label: 'Done', cls: 'btn-primary' }
          ]
        });
      }
      return m;
    },

    openRefund(id) {
      if (!S.guard('payment.refund')) return;
      const o = DB.order(id), t = S.totals(o);
      const max = U.round2(t.paid - t.refunded);
      if (max <= 0) { UI.toast('Nothing to refund on this order', 'info'); return; }
      UI.modal({
        title: 'Record refund · ' + o.orderNo, size: 'sm',
        body: '<form id="rfForm" class="col gap-12" onsubmit="return false"><div class="alert warn small">' + I('info') + '<div>Refundable: <b>' + U.money(max) + '</b>. Refunds are recorded for reporting; no money is actually moved in this demo.</div></div>' +
          '<div class="field"><label>Amount <span class="req">*</span></label><input name="amount" type="number" min="0.01" step="0.01" max="' + max + '" required value="' + max + '" /></div>' +
          '<div class="field"><label>Refund method</label><select name="method">' + UI.options(DB.state.settings.paymentMethods.filter(m => m.enabled).map(m => m.id), o.payments[0] ? o.payments[0].method : 'Cash') + '</select></div>' +
          '<div class="field"><label>Reason <span class="req">*</span></label><input name="reason" type="text" required placeholder="e.g. item quality, wrong order" /></div></form>',
        actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: 'Record refund', cls: 'btn-danger solid', onClick: async ctx => {
          const f = ctx.q('#rfForm');
          if (!U.validate(f)) return;
          const d = U.formData(f);
          const ok = await UI.confirm({ title: 'Confirm refund', message: 'Refund <b>' + U.money(d.amount) + '</b> via ' + U.esc(d.method) + ' for ' + U.esc(o.orderNo) + '?', confirmText: 'Refund', danger: true });
          if (!ok) return;
          try { S.refund(id, d); ctx.close(); UI.toast('Refund of ' + U.money(d.amount) + ' recorded'); } catch (_) { /* */ }
        } }]
      });
    }
  };
})();
