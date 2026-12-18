/* Dashboard */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const st = { preset: 'today', from: '', to: '' };

  Views.dashboard = {
    heavy: true,
    subtitle: () => 'Welcome back, ' + S.user().name.split(' ')[0],
    render(el) {
      const r = U.range(st.preset, st.from, st.to);
      const sum = S.summary(r);
      // previous period comparison (same length)
      const prevR = { start: U.addDays(r.start, -r.days), end: U.addDays(r.end, -r.days), days: r.days };
      const prev = S.summary(prevR);
      const tables = DB.state.tables;
      const avail = tables.filter(t => t.status === 'available').length;
      const occ = tables.filter(t => ['occupied', 'billing'].includes(t.status)).length;
      const low = S.lowStock();
      const trend = (a, b) => {
        if (!b) return '';
        const d = (a - b) / Math.abs(b) * 100;
        return '<span class="trend ' + (d >= 0 ? 'up' : 'down') + '">' + I(d >= 0 ? 'arrowUp' : 'arrowDown') + Math.abs(d).toFixed(0) + '%</span> vs previous';
      };
      const live = S.activeOrders();
      const statusCounts = ['new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'].map(k => sum.all.filter(o => o.status === k).length);
      const top = S.productSales(sum.orders).slice(0, 6);
      const pays = S.paymentsIn(r).slice(0, 7);
      const recent = U.sortBy(sum.all, o => o.createdAt, -1).slice(0, 7);

      el.innerHTML =
        '<div class="page-head"><div><h2>' + U.esc(r.label) + '’s overview</h2><p>' + U.fmtDate(r.start) + (r.days > 1 ? ' – ' + U.fmtDate(r.end) : '') + ' · all figures calculated from recorded orders, payments & expenses</p></div>' +
        '<div class="page-actions">' + UI.rangeControl(st) + '</div></div>' +

        '<div class="kpi-grid">' +
        UI.kpi({ label: 'Total sales', value: U.money0(sum.billed), sub: trend(sum.billed, prev.billed) || 'incl. tax · ' + U.money0(sum.collected) + ' collected', icon: 'rupee', cls: 'highlight clickable', action: 'go:reports' }) +
        UI.kpi({ label: 'Total orders', value: sum.count, sub: trend(sum.count, prev.count) || sum.cancelled.length + ' cancelled', icon: 'orders', cls: 'clickable', action: 'go:orders' }) +
        UI.kpi({ label: 'Pending orders', value: sum.pending, sub: live.length + ' active right now', icon: 'clock', tone: 'gold', cls: 'clickable', action: 'go:orders' }) +
        UI.kpi({ label: 'Completed orders', value: sum.completed, sub: sum.count ? Math.round(sum.completed / sum.count * 100) + '% of orders' : '—', icon: 'checkCircle' }) +
        UI.kpi({ label: 'Average order value', value: U.money0(sum.avg), sub: trend(sum.avg, prev.avg) || 'per non-cancelled order', icon: 'trending', tone: 'blue' }) +
        UI.kpi({ label: 'Total expenses', value: U.money0(sum.expenses), sub: S.expensesIn(r).length + (S.expensesIn(r).length === 1 ? ' expense entry' : ' expense entries'), icon: 'wallet', tone: 'red', cls: 'clickable', action: 'go:expenses' }) +
        UI.kpi({ label: 'Estimated net profit', value: '<span class="' + (sum.profit < 0 ? 'danger-text' : '') + '">' + U.money0(sum.profit) + '</span>', sub: 'Revenue ' + U.moneyShort(sum.revenue) + ' − food cost ' + U.moneyShort(sum.cogs) + ' − expenses', icon: 'chart', tone: 'purple' }) +
        UI.kpi({ label: 'Tables', value: avail + ' <span class="muted" style="font-size:14px;font-weight:600">free</span> · ' + occ + ' <span class="muted" style="font-size:14px;font-weight:600">occupied</span>', sub: tables.filter(t => t.status === 'reserved').length + ' reserved · ' + tables.filter(t => t.status === 'cleaning').length + ' cleaning', icon: 'tables', cls: 'clickable', action: 'go:tables' }) +
        UI.kpi({ label: 'Low-stock ingredients', value: '<span class="' + (low.length ? 'danger-text' : '') + '">' + low.length + '</span>', sub: low.length ? U.esc(low.slice(0, 2).map(i => i.name).join(', ')) + (low.length > 2 ? '…' : '') : 'All ingredients above minimum', icon: 'package', tone: 'red', cls: 'clickable', action: 'go:inventory' }) +
        '</div>' +

        '<div class="grid grid-dash">' +
        '<div class="card"><div class="card-head"><div><h3>Sales overview</h3><div class="sub">' + (r.days <= 1 ? 'Billed amount by hour' : 'Billed amount by day') + ' · ' + U.money0(sum.billed) + '</div></div></div><div class="card-body"><div id="dSales"></div></div></div>' +
        '<div class="card"><div class="card-head"><div><h3>Order status overview</h3><div class="sub">' + sum.all.length + ' orders in period</div></div></div><div class="card-body"><div id="dStatus"></div></div></div>' +
        '</div>' +

        '<div class="grid grid-3 mt-16">' +
        '<div class="card"><div class="card-head"><h3>Top-selling products</h3><a href="#/reports?r=products" class="small">View report</a></div><div class="card-body">' +
        (top.length ? top.map((p, i) => '<div class="list-item"><span class="rank ' + (i === 0 ? 'r1' : '') + '">' + (i + 1) + '</span><img src="' + S.img(DB.product(p.productId)) + '" alt="" style="width:38px;height:38px;border-radius:9px;object-fit:cover" /><div class="grow"><div class="semibold truncate">' + U.esc(p.name) + '</div><div class="row-sub">' + p.qty + ' sold · ' + U.esc(S.catName(p.categoryId)) + '</div></div><span class="num bold">' + U.money0(p.gross) + '</span></div>').join('') : UI.empty('utensils', 'No sales yet', 'Products sold in this period will rank here.')) +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h3>Recent orders</h3><a href="#/orders" class="small">All orders</a></div><div class="card-body">' +
        (recent.length ? recent.map(o => '<div class="list-item clickable" data-order="' + o.id + '"><span class="list-icon">' + I(S.TYPE_META[o.type].icon) + '</span><div class="grow"><div class="semibold">' + U.esc(o.orderNo) + ' <span class="row-sub">· ' + U.esc(S.orderTitle(o)) + '</span></div><div class="row-sub">' + U.relTime(o.createdAt) + ' · ' + S.totals(o).itemsCount + ' items</div></div><div class="col" style="align-items:flex-end;gap:3px"><span class="num bold">' + U.money0(S.totals(o).grand) + '</span>' + S.statusBadge(o.status) + '</div></div>').join('') : UI.empty('orders', 'No orders in this period')) +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h3>Recent transactions</h3><a href="#/billing?tab=history" class="small">Payment history</a></div><div class="card-body">' +
        (pays.length ? pays.map(p => '<div class="list-item clickable" data-order="' + p.order.id + '"><span class="list-icon" style="' + (p.kind === 'refund' ? 'background:var(--red-bg);color:var(--red)' : '') + '">' + I(p.kind === 'refund' ? 'undo' : ({ Cash: 'cash', UPI: 'upi', Card: 'card' }[p.method] || 'other')) + '</span><div class="grow"><div class="semibold">' + (p.kind === 'refund' ? 'Refund · ' : '') + U.esc(p.method) + ' <span class="row-sub">· ' + U.esc(p.order.invoiceNo || p.order.orderNo) + '</span></div><div class="row-sub">' + U.fmtDateTime(p.at) + '</div></div><span class="num bold ' + (p.kind === 'refund' ? 'danger-text' : 'success-text') + '">' + (p.kind === 'refund' ? '−' : '+') + U.money0(p.amount) + '</span></div>').join('') : UI.empty('wallet', 'No transactions yet')) +
        '</div></div></div>' +

        '<div class="grid grid-2 mt-16">' +
        '<div class="card"><div class="card-head"><h3>Live kitchen & floor</h3><a href="#/kitchen" class="small">Open kitchen display</a></div><div class="card-body"><div class="stat-strip">' +
        ['new', 'accepted', 'preparing', 'ready'].map(k => '<div class="stat-box"><div class="l">' + S.ORDER_STATUS[k].label + ' tickets</div><div class="v">' + DB.state.kots.filter(x => x.status === k).length + '</div></div>').join('') +
        '</div><div class="mt-16 flex flex-wrap gap-4">' + tables.map(t => '<span class="badge ' + S.TABLE_STATUS[t.status].cls + '" title="' + S.TABLE_STATUS[t.status].label + '">' + U.esc(t.number) + '</span>').join('') + '</div></div></div>' +
        '<div class="card"><div class="card-head"><h3>Revenue vs profit</h3><div class="sub">Sales revenue is not profit — estimate below</div></div><div class="card-body"><dl class="kv">' +
        '<dt>Gross item sales</dt><dd>' + U.money(sum.gross) + '</dd>' +
        '<dt>− Discounts</dt><dd class="success-text">−' + U.money(sum.discounts) + '</dd>' +
        '<dt>+ Service & delivery charges</dt><dd>' + U.money(sum.service + sum.delivery) + '</dd>' +
        '<dt>− Refunds (excl. tax)</dt><dd>−' + U.money(sum.refundsExTax) + '</dd>' +
        '<dt class="bold" style="color:var(--text)">Net revenue (excl. tax)</dt><dd>' + U.money(sum.revenue) + '</dd>' +
        '<dt>− Estimated food cost (recipes)</dt><dd>−' + U.money(sum.cogs) + '</dd>' +
        '<dt>− Operating expenses</dt><dd>−' + U.money(sum.expenses) + '</dd>' +
        '<dt class="bold" style="color:var(--text)">Estimated net operating result</dt><dd class="' + (sum.profit < 0 ? 'danger-text' : 'success-text') + '" style="font-size:15px">' + U.money(sum.profit) + '</dd>' +
        '<dt>Tax collected (liability, not revenue)</dt><dd class="muted">' + U.money(sum.tax) + '</dd>' +
        '</dl></div></div></div>';

      UI.bindRange(el, st, () => App.render(true));
      el.querySelectorAll('[data-action^="go:"]').forEach(k => {
        const go = () => App.go('#/' + k.dataset.action.slice(3));
        k.addEventListener('click', go);
        k.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      });
      el.querySelectorAll('[data-order]').forEach(x => x.addEventListener('click', () => App.go('#/orders?id=' + x.dataset.order)));

      requestAnimationFrame(() => {
        const ser = S.salesSeries(r);
        const salesEl = el.querySelector('#dSales');
        if (!salesEl) return;
        const opts = { labels: ser.labels, titles: ser.full, values: ser.values, height: 250, format: v => U.money0(v), extra: i => '<br>' + ser.counts[i] + ' orders', aria: 'Sales by ' + (r.days <= 1 ? 'hour' : 'day') };
        if (ser.values.length > 16) Charts.area(salesEl, opts); else Charts.bar(salesEl, opts);
        const labels = ['New', 'Accepted', 'Preparing', 'Ready', 'Served', 'Completed', 'Cancelled'];
        const colors = ['#3A6EA5', '#7B5EA7', '#B7791F', '#1E7A50', '#2A9D8F', '#2A1610', '#C0583B'];
        const nz = statusCounts.map((v, i) => [v, labels[i], colors[i]]).filter(x => x[0] > 0);
        Charts.donut(el.querySelector('#dStatus'), { labels: nz.map(x => x[1]), values: nz.map(x => x[0]), colors: nz.map(x => x[2]), centerLabel: 'orders', format: v => String(v), aria: 'Order status breakdown' });
      });
    }
  };
})();
