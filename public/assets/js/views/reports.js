/* Reports & analytics with charts, CSV export and printing */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { preset: 'month', from: '', to: '', report: 'sales', group: 'day' };

  const REPORTS = [
    ['sales', 'Sales summary', 'trending'], ['products', 'Product sales', 'utensils'], ['categories', 'Category sales', 'layers'],
    ['payments', 'Payment methods', 'wallet'], ['types', 'Order types', 'dine'], ['cancelled', 'Cancelled orders', 'x'],
    ['discounts', 'Discounts', 'percent'], ['tax', 'Tax summary', 'receipt'], ['expenses', 'Expenses', 'wallet'],
    ['consumption', 'Inventory consumption', 'package'], ['lowstock', 'Low stock', 'alert'], ['staff', 'Staff performance', 'badge'], ['pl', 'Profit & loss', 'chart']
  ];

  const col = (label, value, opts = {}) => ({ label, value, ...opts });
  const m = v => U.money(v), m0 = v => U.money0(v);

  function weekKey(d) { d = U.startOfDay(d); const wd = (d.getDay() + 6) % 7; return U.dayKey(U.addDays(d, -wd)); }
  function periodKey(d, g) { if (g === 'week') return weekKey(d); if (g === 'month') { d = new Date(d); return d.getFullYear() + '-' + U.pad(d.getMonth() + 1); } return U.dayKey(d); }
  function periodLabel(k, g) { if (g === 'month') { const [y, mo] = k.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); } if (g === 'week') return 'Week of ' + U.fmtDate(U.parseDay(k)); return U.fmtDate(U.parseDay(k)) + ' (' + U.weekday(U.parseDay(k)) + ')'; }

  function build(r) {
    const sum = S.summary(r);
    const orders = sum.orders;
    switch (ui.report) {
      case 'sales': {
        const groups = {};
        orders.forEach(o => { const k = periodKey(o.createdAt, ui.group); (groups[k] = groups[k] || []).push(o); });
        let keys = Object.keys(groups).sort();
        if (ui.group === 'day') keys = U.eachDay(r);
        const rows = keys.map(k => { const os = groups[k] || []; const ts = os.map(S.totals); return { k, label: periodLabel(k, ui.group), orders: os.length, gross: U.sum(ts, t => t.subtotal), disc: U.sum(ts, t => t.discount), tax: U.sum(ts, t => t.tax), charges: U.sum(ts, t => t.service + t.delivery), billed: U.sum(ts, t => t.grand), avg: os.length ? U.sum(ts, t => t.grand) / os.length : 0 }; });
        return {
          kpis: [['Billed sales', m0(sum.billed)], ['Orders', sum.count], ['Average order', m0(sum.avg)], ['Collected', m0(sum.collected)]],
          chart: el => Charts.bar(el, { labels: rows.map(x => ui.group === 'day' ? (rows.length > 10 ? String(U.parseDay(x.k).getDate()) : U.weekday(U.parseDay(x.k))) : ui.group === 'week' ? U.fmtDateShort(U.parseDay(x.k)) : x.label.split(' ')[0].slice(0, 3)), titles: rows.map(x => x.label), values: rows.map(x => x.billed), format: m0, extra: i => '<br>' + rows[i].orders + ' orders', aria: 'Sales by period' }),
          columns: [col('Period', x => x.label), col('Orders', x => x.orders, { num: 1 }), col('Gross sales', x => x.gross, { money: 1 }), col('Discounts', x => x.disc, { money: 1 }), col('Charges', x => x.charges, { money: 1 }), col('Tax', x => x.tax, { money: 1 }), col('Billed total', x => x.billed, { money: 1, bold: 1 }), col('Avg order', x => x.avg, { money: 1 })],
          rows, foot: ['Total', sum.count, sum.gross, sum.discounts, sum.service + sum.delivery, sum.tax, sum.billed, sum.avg], grouping: true
        };
      }
      case 'products': {
        const rows = S.productSales(orders);
        return {
          kpis: [['Items sold', U.sum(rows, x => x.qty)], ['Products sold', rows.length], ['Net item sales', m0(U.sum(rows, x => x.net))], ['Est. food cost', m0(U.sum(rows, x => x.cost))]],
          chartHtml: Charts.hbars(rows.slice(0, 10).map(x => ({ label: x.name, value: x.qty, display: x.qty + ' · ' + U.moneyShort(x.gross) }))),
          columns: [col('Product', x => x.name), col('Category', x => S.catName(x.categoryId)), col('Qty sold', x => x.qty, { num: 1 }), col('Gross sales', x => x.gross, { money: 1 }), col('Net (after discounts)', x => x.net, { money: 1 }), col('Food cost', x => x.cost, { money: 1 }), col('Margin %', x => x.net ? ((1 - x.cost / x.net) * 100).toFixed(1) + '%' : '—', { right: 1 })],
          rows, foot: ['Total', '', U.sum(rows, x => x.qty), U.sum(rows, x => x.gross), U.sum(rows, x => x.net), U.sum(rows, x => x.cost), '']
        };
      }
      case 'categories': {
        const ps = S.productSales(orders), byC = {};
        ps.forEach(p => { const c = byC[p.categoryId] || (byC[p.categoryId] = { id: p.categoryId, qty: 0, gross: 0, net: 0, cost: 0 }); c.qty += p.qty; c.gross += p.gross; c.net += p.net; c.cost += p.cost; });
        const rows = U.sortBy(Object.values(byC), x => x.gross, -1);
        const tot = U.sum(rows, x => x.gross);
        const top = rows.slice(0, 5), rest = rows.slice(5);
        return {
          kpis: [['Categories sold', rows.length], ['Top category', rows[0] ? S.catName(rows[0].id) : '—'], ['Gross sales', m0(tot)]],
          chart: el => Charts.donut(el, { labels: top.map(x => S.catName(x.id)).concat(rest.length ? ['Other'] : []), values: top.map(x => x.gross).concat(rest.length ? [U.sum(rest, x => x.gross)] : []), format: v => U.moneyShort(v), centerValue: U.moneyShort(tot), centerLabel: 'gross sales', aria: 'Sales by category' }),
          columns: [col('Category', x => S.catName(x.id)), col('Items sold', x => x.qty, { num: 1 }), col('Gross sales', x => x.gross, { money: 1 }), col('Net sales', x => x.net, { money: 1 }), col('Food cost', x => x.cost, { money: 1 }), col('Share', x => tot ? (x.gross / tot * 100).toFixed(1) + '%' : '—', { right: 1 })],
          rows, foot: ['Total', U.sum(rows, x => x.qty), tot, U.sum(rows, x => x.net), U.sum(rows, x => x.cost), '100%']
        };
      }
      case 'payments': {
        const pays = S.paymentsIn(r), by = {};
        pays.forEach(p => { const x = by[p.method] || (by[p.method] = { method: p.method, count: 0, amount: 0, refunds: 0, rcount: 0 }); if (p.kind === 'payment') { x.count++; x.amount += p.amount; } else { x.rcount++; x.refunds += p.amount; } });
        const rows = U.sortBy(Object.values(by), x => x.amount, -1);
        const tot = U.sum(rows, x => x.amount);
        return {
          kpis: [['Collected', m0(tot)], ['Payments', U.sum(rows, x => x.count)], ['Refunded', m0(U.sum(rows, x => x.refunds))], ['Net collected', m0(tot - U.sum(rows, x => x.refunds))]],
          chart: el => Charts.donut(el, { labels: rows.map(x => x.method), values: rows.map(x => x.amount), format: v => U.moneyShort(v), centerValue: U.moneyShort(tot), centerLabel: 'collected', aria: 'Payment method breakdown' }),
          columns: [col('Method', x => x.method), col('Payments', x => x.count, { num: 1 }), col('Amount', x => x.amount, { money: 1 }), col('Share', x => tot ? (x.amount / tot * 100).toFixed(1) + '%' : '—', { right: 1 }), col('Refunds', x => x.refunds, { money: 1 }), col('Net', x => x.amount - x.refunds, { money: 1, bold: 1 })],
          rows, foot: ['Total', U.sum(rows, x => x.count), tot, '100%', U.sum(rows, x => x.refunds), tot - U.sum(rows, x => x.refunds)]
        };
      }
      case 'types': {
        const rows = ['dine-in', 'takeaway', 'delivery'].map(t => { const os = orders.filter(o => o.type === t); const b = U.sum(os, o => S.totals(o).grand); return { type: t, count: os.length, billed: b, avg: os.length ? b / os.length : 0, cancelled: sum.cancelled.filter(o => o.type === t).length }; });
        return {
          kpis: rows.map(x => [S.TYPE_META[x.type].label, x.count + ' · ' + U.moneyShort(x.billed)]),
          chart: el => Charts.donut(el, { labels: rows.map(x => S.TYPE_META[x.type].label), values: rows.map(x => x.count), format: v => String(v), centerLabel: 'orders', aria: 'Orders by type' }),
          columns: [col('Order type', x => S.TYPE_META[x.type].label), col('Orders', x => x.count, { num: 1 }), col('Billed sales', x => x.billed, { money: 1 }), col('Average order', x => x.avg, { money: 1 }), col('Share of orders', x => sum.count ? (x.count / sum.count * 100).toFixed(1) + '%' : '—', { right: 1 }), col('Cancelled', x => x.cancelled, { num: 1 })],
          rows, foot: ['Total', sum.count, sum.billed, sum.avg, '100%', sum.cancelled.length]
        };
      }
      case 'cancelled': {
        const rows = U.sortBy(sum.cancelled, o => o.createdAt, -1);
        const lost = U.sum(rows, o => S.totals(o).grand);
        return {
          kpis: [['Cancelled orders', rows.length], ['Cancellation rate', sum.all.length ? (rows.length / sum.all.length * 100).toFixed(1) + '%' : '0%'], ['Value of cancelled orders', m0(lost)]],
          columns: [col('Order', o => o.orderNo), col('Date', o => U.fmtDateTime(o.createdAt)), col('Type', o => S.TYPE_META[o.type].label), col('For', o => S.orderTitle(o)), col('Reason', o => o.cancelReason || '—'), col('Cancelled by', o => S.staffName((o.timeline.find(x => x.status === 'cancelled') || {}).by)), col('Value', o => S.totals(o).grand, { money: 1 })],
          rows, foot: ['Total', '', '', '', '', '', lost], empty: 'No cancelled orders in this period'
        };
      }
      case 'discounts': {
        const rows = U.sortBy(orders.filter(o => S.totals(o).discount > 0), o => o.createdAt, -1);
        const tot = U.sum(rows, o => S.totals(o).discount);
        return {
          kpis: [['Discounted orders', rows.length], ['Total discounts', m0(tot)], ['Share of gross sales', sum.gross ? (tot / sum.gross * 100).toFixed(1) + '%' : '0%']],
          columns: [col('Order', o => o.orderNo), col('Date', o => U.fmtDateTime(o.createdAt)), col('For', o => S.orderTitle(o)), col('Discount', o => o.discount.type === 'percent' ? o.discount.value + '%' : 'Flat ' + U.money0(o.discount.value)), col('Reason', o => o.discount.reason || '—'), col('Subtotal', o => S.totals(o).subtotal, { money: 1 }), col('Discount amount', o => S.totals(o).discount, { money: 1, bold: 1 })],
          rows, foot: ['Total', '', '', '', '', U.sum(rows, o => S.totals(o).subtotal), tot], empty: 'No discounts given in this period'
        };
      }
      case 'tax': {
        const by = {};
        orders.forEach(o => { const k = U.dayKey(o.createdAt); const t = S.totals(o); const x = by[k] || (by[k] = { k, taxable: 0, cgst: 0, sgst: 0, tax: 0, count: 0 }); x.taxable += t.taxable; x.cgst += t.cgst; x.sgst += t.sgst; x.tax += t.tax; x.count++; });
        const rows = U.eachDay(r).map(k => by[k] || { k, taxable: 0, cgst: 0, sgst: 0, tax: 0, count: 0 }).reverse();
        return {
          kpis: [['Taxable value', m0(U.sum(rows, x => x.taxable))], ['CGST', m(U.sum(rows, x => x.cgst))], ['SGST', m(U.sum(rows, x => x.sgst))], ['Total GST', m(U.sum(rows, x => x.tax))]],
          note: 'GST collected is a liability payable to the government and is excluded from revenue and profit. Current rate: ' + DB.state.settings.taxRate + '% (CGST + SGST split equally).',
          columns: [col('Date', x => U.fmtDate(U.parseDay(x.k))), col('Invoices', x => x.count, { num: 1 }), col('Taxable value', x => x.taxable, { money: 1 }), col('CGST', x => x.cgst, { money: 1 }), col('SGST', x => x.sgst, { money: 1 }), col('Total tax', x => x.tax, { money: 1, bold: 1 })],
          rows, foot: ['Total', U.sum(rows, x => x.count), U.sum(rows, x => x.taxable), U.sum(rows, x => x.cgst), U.sum(rows, x => x.sgst), U.sum(rows, x => x.tax)]
        };
      }
      case 'expenses': {
        const xs = U.sortBy(S.expensesIn(r), x => x.date, -1);
        const by = {}; xs.forEach(x => { by[x.category] = (by[x.category] || 0) + x.amount; });
        const cats = U.sortBy(Object.keys(by), k => by[k], -1);
        return {
          kpis: [['Total expenses', m0(sum.expenses)], ['Entries', xs.length], ['Largest category', cats[0] || '—']],
          chartHtml: Charts.hbars(cats.map(c => ({ label: c, value: by[c], display: U.moneyShort(by[c]) })), '#C0583B'),
          columns: [col('Date', x => U.fmtDate(U.parseDay(x.date))), col('Category', x => x.category), col('Description', x => x.description), col('Paid to', x => x.vendor || '—'), col('Method', x => x.method), col('Amount', x => x.amount, { money: 1, bold: 1 })],
          rows: xs, foot: ['Total', '', '', '', '', sum.expenses], empty: 'No expenses in this period'
        };
      }
      case 'consumption': {
        const need = S.requirements(orders.flatMap(o => o.items));
        const wastage = {}; DB.state.stockMoves.filter(x => x.type === 'wastage' && U.inRange(x.at, r)).forEach(x => { wastage[x.ingredientId] = (wastage[x.ingredientId] || 0) + Math.abs(x.qty); });
        const ids = [...new Set(Object.keys(need).concat(Object.keys(wastage)))];
        const rows = U.sortBy(ids.map(id => { const i = DB.ingredient(id); if (!i) return null; return { i, used: need[id] || 0, waste: wastage[id] || 0, cost: (need[id] || 0) * i.costPerUnit, wcost: (wastage[id] || 0) * i.costPerUnit }; }).filter(Boolean), x => x.cost, -1);
        return {
          kpis: [['Ingredients used', rows.filter(x => x.used).length], ['Consumption value', m0(U.sum(rows, x => x.cost))], ['Wastage value', m0(U.sum(rows, x => x.wcost))]],
          note: 'Consumption is calculated from sold items × recipe quantities (including variant multipliers and add-ons), valued at current ingredient cost.',
          chartHtml: Charts.hbars(rows.slice(0, 8).map(x => ({ label: x.i.name, value: x.cost, display: U.moneyShort(x.cost) }))),
          columns: [col('Ingredient', x => x.i.name), col('Unit', x => x.i.unit), col('Consumed', x => U.qty(x.used), { right: 1 }), col('Consumption value', x => x.cost, { money: 1 }), col('Wastage', x => U.qty(x.waste), { right: 1 }), col('Wastage value', x => x.wcost, { money: 1 }), col('Current stock', x => U.qty(x.i.stock), { right: 1 })],
          rows, foot: ['Total', '', '', U.sum(rows, x => x.cost), '', U.sum(rows, x => x.wcost), '']
        };
      }
      case 'lowstock': {
        const rows = U.sortBy(S.lowStock(), i => i.stock / Math.max(0.001, i.minStock));
        return {
          kpis: [['Low-stock items', rows.length], ['Out / negative', rows.filter(i => i.stock <= 0).length], ['Reorder value (est.)', m0(U.sum(rows, i => Math.max(i.minStock, i.minStock * 2.5 - i.stock) * i.costPerUnit))]],
          note: 'Current stock levels (not date-filtered). Suggested reorder brings stock to 2.5× the minimum.',
          columns: [col('Ingredient', i => i.name), col('Group', i => i.group), col('In stock', i => U.qty(i.stock, i.unit), { right: 1 }), col('Minimum', i => U.qty(i.minStock, i.unit), { right: 1 }), col('Suggested reorder', i => U.qty(Math.max(i.minStock, U.round3(i.minStock * 2.5 - i.stock)), i.unit), { right: 1 }), col('Supplier', i => (DB.supplier(i.supplierId) || {}).name || '—'), col('Status', i => S.ingStatus(i).label)],
          rows, empty: 'All ingredients are above their minimum stock levels'
        };
      }
      case 'staff': {
        const days = U.eachDay(r);
        const rows = DB.state.staff.map(s => {
          const os = orders.filter(o => o.createdBy === s.id);
          const pays = S.paymentsIn(r).filter(p => p.kind === 'payment' && p.by === s.id);
          let kitchen = 0; S.ordersIn(r).forEach(o => o.timeline.forEach(t => { if (t.by === s.id && ['accepted', 'preparing', 'ready'].includes(t.status)) kitchen++; }));
          const att = DB.state.attendance.filter(a => a.staffId === s.id && days.includes(a.date) && ['present', 'half'].includes(a.status)).length;
          const sales = U.sum(os, o => S.totals(o).grand);
          return { s, orders: os.length, sales, avg: os.length ? sales / os.length : 0, pays: pays.length, collected: U.sum(pays, p => p.amount), kitchen, att };
        }).filter(x => x.orders || x.pays || x.kitchen || x.att);
        const sorted = U.sortBy(rows, x => x.sales, -1);
        return {
          kpis: [['Staff with activity', rows.length], ['Top seller', sorted[0] && sorted[0].orders ? sorted[0].s.name : '—'], ['Payments collected', m0(U.sum(rows, x => x.collected))]],
          chartHtml: Charts.hbars(sorted.filter(x => x.sales).map(x => ({ label: x.s.name, value: x.sales, display: U.moneyShort(x.sales) }))),
          columns: [col('Employee', x => x.s.name), col('Role', x => x.s.role), col('Orders taken', x => x.orders, { num: 1 }), col('Sales value', x => x.sales, { money: 1 }), col('Avg order', x => x.avg, { money: 1 }), col('Payments collected', x => x.collected, { money: 1 }), col('Kitchen updates', x => x.kitchen, { num: 1 }), col('Days present', x => x.att, { num: 1 })],
          rows: sorted, empty: 'No staff activity in this period'
        };
      }
      case 'pl': {
        const xs = S.expensesIn(r), by = {}; xs.forEach(x => { by[x.category] = (by[x.category] || 0) + x.amount; });
        const L = (label, value, opts = {}) => ({ label, value, ...opts });
        const rows = [
          L('Gross item sales', sum.gross), L('Less: discounts', -sum.discounts), L('Net item sales', sum.netSales, { bold: 1 }),
          L('Add: service charges', sum.service), L('Add: delivery charges', sum.delivery), L('Less: refunds (excl. tax)', -sum.refundsExTax),
          L('Net revenue (excl. GST)', sum.revenue, { bold: 1 }), L('Less: food cost (recipe estimate)', -sum.cogs), L('Gross profit', sum.grossProfit, { bold: 1 }),
          ...Object.keys(by).sort().map(k => L('Less: ' + k, -by[k])),
          L('Total operating expenses', -sum.expenses, { bold: 1 }), L('Estimated net operating result', sum.profit, { bold: 1, big: 1 }),
          L('Memo: GST collected (liability)', sum.tax, { memo: 1 }), L('Memo: amount collected from customers', sum.collected, { memo: 1 }), L('Memo: outstanding customer dues', sum.due, { memo: 1 })
        ];
        return {
          kpis: [['Net revenue', m0(sum.revenue)], ['Gross profit', m0(sum.grossProfit) + ' · ' + (sum.revenue ? (sum.grossProfit / sum.revenue * 100).toFixed(0) : 0) + '%'], ['Expenses', m0(sum.expenses)], ['Net operating result', m0(sum.profit) + ' · ' + sum.margin.toFixed(1) + '%']],
          note: 'Estimated profit & loss. Food cost is derived from recipes at current ingredient prices; supplier payments are inventory purchases and are not counted again as expenses.',
          columns: [col('Line item', x => x.label, { bold: 0 }), col('Amount', x => x.value, { money: 1 })],
          rows, rowClass: x => (x.bold ? 'bold' : '') + (x.memo ? ' muted' : '') + (x.big ? ' big' : '')
        };
      }
    }
    return { kpis: [], columns: [], rows: [] };
  }

  function cell(c, x) {
    const v = c.value(x);
    if (c.money) return U.money(v);
    return v === null || v === undefined ? '' : v;
  }

  function exportCSV(r, rep, title) {
    if (!S.guard('reports.export')) return;
    const cols = rep.columns.map(c => ({ label: c.label, value: x => { const v = c.value(x); return c.money ? U.round2(v) : v; } }));
    const csv = U.toCSV(cols, rep.rows);
    U.download(title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '_' + U.dayKey(r.start) + '_' + U.dayKey(r.end) + '.csv', csv, 'text/csv');
    UI.toast('CSV exported');
  }
  function printReport(r, rep, title) {
    const st = DB.state.settings;
    const html = '<div class="print-report"><h1>' + U.esc(title) + '</h1><div>' + U.esc(st.name) + ' · ' + U.esc(r.label) + ' (' + U.fmtDate(r.start) + ' – ' + U.fmtDate(r.end) + ') · printed ' + U.fmtDateTime(new Date()) + '</div>' +
      (rep.kpis.length ? '<table><tr>' + rep.kpis.map(k => '<th>' + U.esc(k[0]) + '</th>').join('') + '</tr><tr>' + rep.kpis.map(k => '<td>' + k[1] + '</td>').join('') + '</tr></table>' : '') +
      (rep.note ? '<p style="font-size:11px">' + U.esc(rep.note) + '</p>' : '') +
      '<table><thead><tr>' + rep.columns.map(c => '<th>' + U.esc(c.label) + '</th>').join('') + '</tr></thead><tbody>' +
      rep.rows.map(x => '<tr>' + rep.columns.map(c => '<td>' + U.esc(cell(c, x)) + '</td>').join('') + '</tr>').join('') + '</tbody>' +
      (rep.foot ? '<tfoot><tr>' + rep.foot.map((v, i) => '<th>' + U.esc(rep.columns[i] && rep.columns[i].money && typeof v === 'number' ? U.money(v) : v) + '</th>').join('') + '</tr></tfoot>' : '') + '</table></div>';
    UI.print(html);
  }

  Views.reports = {
    heavy: true,
    subtitle: 'Sales, costs, inventory and staff analytics',
    render(el, params) {
      if (params.r && params._r !== params.r) { params._r = params.r; ui.report = params.r; }
      const r = U.range(ui.preset, ui.from, ui.to);
      const meta = REPORTS.find(x => x[0] === ui.report) || REPORTS[0];
      const rep = build(r);
      const title = meta[1];
      const align = c => c.money || c.num || c.right ? ' class="text-right num"' : '';
      el.innerHTML =
        '<div class="page-head"><div><h2>Reports & analytics</h2><p>' + U.esc(r.label) + ' · ' + U.fmtDate(r.start) + ' – ' + U.fmtDate(r.end) + '</p></div><div class="page-actions">' + UI.rangeControl(ui) + '</div></div>' +
        '<div class="chips mb-16" id="rList">' + REPORTS.map(([k, l, ic]) => '<button class="chip ' + (k === ui.report ? 'active' : '') + '" data-r="' + k + '">' + I(ic) + l + '</button>').join('') + '</div>' +
        '<div class="card"><div class="card-head"><div><h3>' + U.esc(title) + '</h3>' + (rep.note ? '<div class="sub" style="max-width:720px">' + U.esc(rep.note) + '</div>' : '') + '</div><div class="flex flex-wrap">' +
        (rep.grouping ? UI.seg('rgroup', [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']], ui.group) : '') +
        (S.can('reports.export') ? '<button class="btn btn-sm btn-ghost" id="rCsv">' + I('download') + 'Export CSV</button>' : '') + '<button class="btn btn-sm btn-ghost" id="rPrint">' + I('printer') + 'Print</button></div></div>' +
        '<div class="card-body">' +
        (rep.kpis.length ? '<div class="stat-strip mb-16">' + rep.kpis.map(k => '<div class="stat-box"><div class="l">' + U.esc(k[0]) + '</div><div class="v">' + k[1] + '</div></div>').join('') + '</div>' : '') +
        (rep.chart ? '<div id="rChart" class="mb-16" style="max-width:' + (ui.report === 'sales' ? 'none' : '560px') + '"></div>' : '') +
        (rep.chartHtml && rep.rows.length ? '<div class="mb-16" style="max-width:720px">' + rep.chartHtml + '</div>' : '') +
        '</div>' +
        (rep.rows.length ? '<div class="table-wrap"><table class="table"><thead><tr>' + rep.columns.map(c => '<th' + align(c) + '>' + U.esc(c.label) + '</th>').join('') + '</tr></thead><tbody>' +
          rep.rows.map(x => '<tr class="' + (rep.rowClass ? rep.rowClass(x) : '') + '"' + (x.big ? ' style="font-size:15px;background:var(--secondary)"' : '') + '>' + rep.columns.map(c => '<td' + align(c) + (c.bold ? ' style="font-weight:700"' : '') + '>' + U.esc(cell(c, x)) + '</td>').join('') + '</tr>').join('') + '</tbody>' +
          (rep.foot ? '<tfoot><tr>' + rep.foot.map((v, i) => '<td' + (rep.columns[i] ? align(rep.columns[i]) : '') + '>' + U.esc(rep.columns[i] && rep.columns[i].money && typeof v === 'number' ? U.money(v) : v) + '</td>').join('') + '</tr></tfoot>' : '') + '</table></div>'
          : UI.empty('chart', rep.empty || 'No data for this period', 'Try a wider date range.')) + '</div>';

      UI.bindRange(el, ui, () => App.render(true));
      el.querySelector('#rList').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { ui.report = b.dataset.r; App.render(true); } });
      UI.bindSeg(el, 'rgroup', v => { ui.group = v; App.render(true); });
      const csv = el.querySelector('#rCsv'); if (csv) csv.addEventListener('click', () => exportCSV(r, rep, title));
      el.querySelector('#rPrint').addEventListener('click', () => printReport(r, rep, title));
      if (rep.chart) requestAnimationFrame(() => { const c = el.querySelector('#rChart'); if (c) rep.chart(c); });
    }
  };
})();
