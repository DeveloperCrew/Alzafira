/* Table / floor management */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { filter: 'all' };

  function cardHtml(t) {
    const o = S.tableOrder(t);
    const parent = t.mergedInto ? DB.table(t.mergedInto) : null;
    const tot = o ? S.totals(o) : null;
    const res = t.reservationId ? DB.find('reservations', t.reservationId) : null;
    let info = '';
    if (parent) info = '<span class="merged-tag">' + I('merge') + ' Merged with ' + U.esc(parent.number) + '</span>';
    else if (o) info = '<span>' + U.esc(o.orderNo) + ' · ' + S.statusBadge(o.status) + '</span><span class="tc-amount">' + U.money0(tot.grand) + (tot.paid ? ' <span class="small success-text">paid ' + U.money0(tot.paid) + '</span>' : '') + '</span>';
    else if (t.status === 'reserved' && res) info = '<span>' + I('calendar') + ' ' + U.esc(res.customerName) + '</span><span class="small">' + U.fmtHM(res.time) + ' · ' + res.guests + ' guests</span>';
    else if (t.status === 'occupied') info = '<span class="small">Seated · no order yet</span>';
    else if (t.status === 'cleaning') info = '<span class="small">' + I('broom') + ' Being cleaned</span>';
    else info = '<span class="small success-text">Ready for guests</span>';
    const merged = DB.state.tables.filter(x => x.mergedInto === t.id).map(x => x.number);
    return '<button class="table-card s-' + t.status + '" data-tid="' + t.id + '">' +
      '<div class="tc-top"><div><div class="tc-no">' + U.esc(t.number) + (merged.length ? '<span class="small muted" style="font-weight:700"> +' + merged.join(', ') + '</span>' : '') + '</div><div class="tc-cap">' + I('users') + (t.guests ? t.guests + '/' : '') + t.capacity + ' seats</div></div>' +
      S.badge(S.TABLE_STATUS, t.status) + '</div>' +
      '<div class="seats">' + Array.from({ length: t.capacity }, (_, i) => '<i style="' + (t.guests && i >= t.guests ? 'opacity:.35' : '') + '"></i>').join('') + '</div>' +
      '<div class="tc-info">' + info + (t.occupiedAt && ['occupied', 'billing'].includes(t.status) ? '<span class="small muted">' + I('clock') + ' <span data-since="' + t.occupiedAt + '">' + U.duration(Date.now() - new Date(t.occupiedAt)) + '</span> occupied</span>' : '') + '</div></button>';
  }

  function openTableModal(id) {
    const m = UI.modal({ title: 'Table', size: '', body: '', footer: ' ', onMount: ctx => draw(ctx) });
    const off = DB.on(() => { if (!document.body.contains(m.el)) { off(); return; } draw(m); });
    function draw(ctx) {
      const t = DB.table(id);
      if (!t) { ctx.close(); return; }
      const o = S.tableOrder(t);
      const parent = t.mergedInto ? DB.table(t.mergedInto) : null;
      const res = t.reservationId ? DB.find('reservations', t.reservationId) : null;
      const merged = DB.state.tables.filter(x => x.mergedInto === t.id);
      ctx.el.querySelector('.modal-head h3').innerHTML = 'Table ' + U.esc(t.number) + ' <span class="muted small" style="font-weight:600">· ' + t.capacity + ' seats · ' + U.esc(t.zone) + '</span>';
      let body = '<div class="flex flex-wrap gap-4 mb-12">' + S.badge(S.TABLE_STATUS, t.status) + (t.occupiedAt ? '<span class="badge b-gray">' + I('clock') + ' occupied <span data-since="' + t.occupiedAt + '">' + U.duration(Date.now() - new Date(t.occupiedAt)) + '</span></span>' : '') + (t.guests ? '<span class="badge b-gray">' + I('users') + t.guests + ' guests</span>' : '') + (merged.length ? '<span class="badge b-purple">' + I('merge') + 'Merged: ' + merged.map(x => U.esc(x.number)).join(', ') + '</span>' : '') + '</div>';
      if (parent) body += '<div class="alert info">' + I('merge') + '<div>This table is merged with <b>' + U.esc(parent.number) + '</b>. The bill and order are managed on the main table.</div></div>';
      if (res && !o) body += '<div class="alert info mb-12">' + I('calendar') + '<div><b>' + U.esc(res.customerName) + '</b> · ' + res.guests + ' guests · ' + U.fmtHM(res.time) + ' (' + U.esc(S.RES_STATUS[res.status].label) + ')' + (res.requests ? '<br><span class="small">' + U.esc(res.requests) + '</span>' : '') + '</div></div>';
      if (o) {
        const tot = S.totals(o);
        body += '<div class="card pad" style="box-shadow:none;background:#FAFBFA"><div class="flex between mb-8"><div><div class="bold">' + U.esc(o.orderNo) + '</div><div class="row-sub">by ' + U.esc(S.staffName(o.createdBy)) + ' · ' + U.fmtTime(o.createdAt) + '</div></div><div class="flex gap-4">' + S.statusBadge(o.status) + S.payBadge(o) + '</div></div>' +
          o.items.map(i => '<div class="line-row"><span><b>' + i.qty + '×</b> ' + U.esc(i.name) + (i.variant ? ' <span class="muted">(' + U.esc(i.variant) + ')</span>' : '') + '</span><span class="num">' + U.money(i.unitPrice * i.qty) + '</span></div>').join('') +
          '<div class="totals mt-8"><div class="row grand"><span>Bill amount</span><span>' + U.money(tot.grand) + '</span></div>' + (tot.paid ? '<div class="row"><span>Paid</span><span class="success-text">' + U.money(tot.paid) + '</span></div>' : '') + '<div class="row bold"><span>Due</span><span class="' + (tot.due > 0 ? 'danger-text' : 'success-text') + '">' + U.money(tot.due) + '</span></div></div></div>';
      } else if (!parent && ['occupied'].includes(t.status)) body += '<div class="alert warn">' + I('info') + '<div>Guests are seated but no order has been sent yet.</div></div>';
      else if (t.status === 'available') body += '<p class="muted">This table is free. Open it to seat guests, or start an order straight away.</p>';
      else if (t.status === 'cleaning') body += '<p class="muted">Mark the table available once it has been cleaned and reset.</p>';
      ctx.setBody(body);

      const b = (a, label, cls = 'btn-ghost', icon = '') => '<button class="btn ' + cls + '" data-a="' + a + '">' + (icon ? I(icon) : '') + label + '</button>';
      let f = '';
      const can = a => S.can(a);
      f = '<button class="icon-btn" data-a="qr" title="Show this table\'s QR code" aria-label="QR code">' + I('qr') + '</button>';
      if (parent) f += b('unmerge', 'Unmerge', 'btn-danger left', 'x') + b('gomain', 'Open ' + parent.number, 'btn-primary', 'arrowRight');
      else if (t.status === 'available') f += b('reserve', 'Mark reserved', 'btn-ghost left', 'calendar') + b('clean', 'Mark cleaning', 'btn-ghost', 'broom') + b('merge', 'Merge', 'btn-ghost', 'merge') + b('open', 'Seat guests', 'btn-soft', 'users') + b('order', 'New order', 'btn-primary', 'plus');
      else if (t.status === 'reserved') f += b('release', 'Release table', 'btn-ghost left', 'x') + b('open', 'Seat guests', 'btn-primary', 'users');
      else if (t.status === 'cleaning') f += b('free', 'Mark available', 'btn-primary', 'check');
      else if (t.status === 'occupied' && !o) f += b('free', 'Mark available', 'btn-ghost left') + b('merge', 'Merge', 'btn-ghost', 'merge') + b('order', 'Take order', 'btn-primary', 'plus');
      else if (o) {
        const tot = S.totals(o);
        f += (can('table.manage') ? b('transfer', 'Transfer', 'btn-ghost left', 'transfer') + b('merge', 'Merge', 'btn-ghost', 'merge') : '') +
          b('view', 'Order details', 'btn-ghost', 'eye') + (can('order.create') ? b('add', 'Add items', 'btn-ghost', 'plus') : '') +
          (can('bill.generate') ? b('bill', t.status === 'billing' ? 'View bill' : 'Generate bill', 'btn-soft', 'receipt') : '') +
          (tot.due > 0 && can('payment.record') ? b('pay', 'Collect payment', 'btn-gold', 'wallet') : '') +
          (tot.due <= 0 && can('table.close') ? b('close', 'Close table', 'btn-primary', 'checkCircle') : '');
      }
      ctx.el.querySelector('.modal-foot').innerHTML = f;
    }
    m.el.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const t = DB.table(id), o = S.tableOrder(t);
      try {
        switch (a.dataset.a) {
          case 'qr': Views.qr.showTableQr(t); break;
          case 'order': m.close(); App.go('#/pos?table=' + id); break;
          case 'add': m.close(); App.go('#/pos?table=' + id); break;
          case 'open': {
            if (!S.guard('table.manage')) return;
            const g = await UI.prompt({ title: 'Seat guests at ' + t.number, label: 'Number of guests', value: String(t.reservationId && DB.find('reservations', t.reservationId) ? DB.find('reservations', t.reservationId).guests : Math.min(2, t.capacity)), confirmText: 'Seat & open table' });
            if (g === null) return;
            if (!(Number(g) > 0)) { UI.toast('Enter a valid number of guests', 'warn'); return; }
            S.openTable(id, Number(g)); UI.toast('Table ' + t.number + ' opened for ' + g + ' guests');
            break;
          }
          case 'reserve': if (!S.guard('table.manage')) return; S.setTableStatus(id, 'reserved'); UI.toast(t.number + ' marked reserved'); break;
          case 'release': case 'free': if (!S.guard('table.manage')) return; S.setTableStatus(id, 'available'); UI.toast(t.number + ' is now available'); break;
          case 'clean': if (!S.guard('table.manage')) return; S.setTableStatus(id, 'cleaning'); UI.toast(t.number + ' marked for cleaning'); break;
          case 'view': Views.orders.openDetail(o.id); break;
          case 'bill': Views.billing.openBill(o.id); break;
          case 'pay': Views.billing.openPayment(o.id); break;
          case 'close': {
            if (!S.guard('table.close')) return;
            const ok = await UI.confirm({ title: 'Close table ' + t.number + '?', message: 'The order ' + U.esc(o.orderNo) + ' will be marked completed and the table will be ' + (DB.state.settings.cleanAfterClose ? 'sent for cleaning' : 'made available') + '.', confirmText: 'Close table', icon: 'checkCircle' });
            if (!ok) return;
            S.closeTable(id); UI.toast('Table ' + t.number + ' closed · order completed'); m.close();
            break;
          }
          case 'transfer': transferModal(id); break;
          case 'merge': mergeModal(id); break;
          case 'unmerge': { const ok = await UI.confirm({ title: 'Unmerge ' + t.number + '?', message: 'The table will be detached and sent for cleaning. The order stays on ' + U.esc(S.tableLabel(t.mergedInto)) + '.', confirmText: 'Unmerge' }); if (ok) { S.unmergeTable(id); UI.toast(t.number + ' unmerged'); } break; }
          case 'gomain': { const pid = t.mergedInto; m.close(); openTableModal(pid); break; }
        }
      } catch (_) { /* errors already toasted */ }
    });
  }

  function pickTableModal(title, desc, tables, onPick) {
    UI.modal({
      title, size: 'sm',
      body: '<p class="muted small">' + desc + '</p>' + (tables.length ? '<div class="table-picker mt-12">' + tables.map(x => '<button type="button" class="tp-btn" data-pick="' + x.id + '">' + U.esc(x.number) + '<small>' + x.capacity + ' seats · ' + S.TABLE_STATUS[x.status].label + '</small></button>').join('') + '</div>' : UI.empty('tables', 'No suitable tables', 'All other tables are busy.')),
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }],
      onMount: ctx => ctx.body.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) { ctx.close(); onPick(b.dataset.pick); } })
    });
  }
  function transferModal(id) {
    if (!S.guard('table.manage')) return;
    const t = DB.table(id);
    pickTableModal('Transfer ' + t.number + ' to…', 'Move the running order and guests to another free table.', DB.state.tables.filter(x => x.id !== id && ['available', 'reserved'].includes(x.status) && !x.mergedInto), async to => {
      try { S.transferTable(id, to); UI.toast('Order moved from ' + t.number + ' to ' + S.tableLabel(to)); UI.closeAll(); } catch (_) { /* */ }
    });
  }
  function mergeModal(id) {
    if (!S.guard('table.manage')) return;
    const t = DB.table(id);
    const cands = DB.state.tables.filter(x => x.id !== id && !x.mergedInto && !DB.state.tables.some(y => y.mergedInto === x.id) && ['available', 'occupied', 'billing', 'reserved'].includes(x.status));
    pickTableModal('Merge a table into ' + t.number, 'The selected table joins ' + t.number + '. Any running order on it is combined into this table’s bill.', cands, async src => {
      const s = DB.table(src);
      const ok = await UI.confirm({ title: 'Merge ' + s.number + ' into ' + t.number + '?', message: (S.tableOrder(s) ? 'Order ' + U.esc(S.tableOrder(s).orderNo) + ' will be combined into ' + t.number + '. ' : '') + 'You can unmerge the table later.', confirmText: 'Merge tables', icon: 'merge' });
      if (!ok) return;
      try { S.mergeTables(id, src); UI.toast(s.number + ' merged into ' + t.number); } catch (_) { /* */ }
    });
  }

  Views.tables = {
    subtitle: 'Live floor plan · tap a table for actions',
    render(el) {
      const tables = DB.state.tables;
      const counts = U.groupBy(tables, t => t.status);
      const list = tables.filter(t => ui.filter === 'all' || t.status === ui.filter);
      const zones = U.groupBy(list, t => t.zone || 'Main');
      const seated = U.sum(tables.filter(t => ['occupied', 'billing'].includes(t.status)), t => t.guests || 0);
      const running = U.sum(tables.filter(t => t.orderId && !t.mergedInto).map(t => S.tableOrder(t)).filter(Boolean), o => S.totals(o).grand);
      el.innerHTML =
        '<div class="page-head"><div><h2>Tables & floor</h2><p>' + tables.length + ' tables · ' + U.sum(tables, t => t.capacity) + ' seats · ' + seated + ' guests seated · ' + U.money0(running) + ' running bills</p></div>' +
        '<div class="page-actions">' + (S.can('settings.edit') || S.user().role === 'Manager' ? '<a class="btn btn-ghost" href="#/settings?s=tables">' + I('settings') + 'Configure tables</a>' : '') + '<a class="btn btn-ghost" href="#/reservations">' + I('calendar') + 'Reservations</a></div></div>' +
        '<div class="chips mb-16" id="tFilter"><button class="chip ' + (ui.filter === 'all' ? 'active' : '') + '" data-f="all">All <span class="count">' + tables.length + '</span></button>' +
        Object.keys(S.TABLE_STATUS).map(k => '<button class="chip ' + (ui.filter === k ? 'active' : '') + '" data-f="' + k + '"><span class="sdot s-' + k + '"></span>' + S.TABLE_STATUS[k].label + ' <span class="count">' + ((counts[k] || []).length) + '</span></button>').join('') + '</div>' +
        (list.length ? Object.keys(zones).map(z => '<section class="zone"><div class="zone-title">' + U.esc(z) + ' <span class="badge b-gray">' + zones[z].length + '</span></div><div class="floor">' + zones[z].map(cardHtml).join('') + '</div></section>').join('')
          : '<div class="card">' + UI.empty('tables', 'No tables with this status') + '</div>');
      el.querySelector('#tFilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { ui.filter = b.dataset.f; App.render(true); } });
      el.querySelectorAll('[data-tid]').forEach(c => c.addEventListener('click', () => openTableModal(c.dataset.tid)));
    },
    open: openTableModal
  };
})();
