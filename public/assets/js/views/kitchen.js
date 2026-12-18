/* Kitchen Display System */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { type: 'all', sound: false, showServed: false };
  let audio = null, lastNewIds = null, root = null;
  const COLS = [
    ['new', 'New orders', '#3A6EA5'], ['accepted', 'Accepted', '#7B5EA7'], ['preparing', 'Preparing', '#B7791F'], ['ready', 'Ready', '#1E7A50']
  ];
  const NEXT = { new: ['Accept', 'check'], accepted: ['Start preparing', 'flame'], preparing: ['Mark ready', 'checkCircle'], ready: ['Served', 'dine'] };
  const servedLabel = o => o.type === 'dine-in' ? 'Served' : o.type === 'takeaway' ? 'Handed over' : 'Handed to rider';

  function beep() {
    if (!ui.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach(d => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.0001;
        o.connect(g); g.connect(audio.destination);
        const t = audio.currentTime + d;
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.start(t); o.stop(t + 0.18);
      });
    } catch (e) { /* audio not available */ }
  }

  function ticketHtml(k) {
    const o = DB.order(k.orderId);
    if (!o) return '';
    const items = o.items.filter(i => k.itemIds.includes(i.id));
    const e = U.esc;
    const sinceKey = k.status === 'ready' ? k.readyAt || k.createdAt : k.createdAt;
    const [label, icon] = NEXT[k.status] || [];
    const others = S.orderKots(o).filter(x => x.id !== k.id && x.status !== 'cancelled').length;
    return '<article class="ticket st-' + k.status + '" data-kid="' + k.id + '" data-created="' + k.createdAt + '" data-status="' + k.status + '">' +
      '<div class="ticket-head"><div><div class="t-no">' + (o.type === 'dine-in' ? 'Table ' + e(S.tableLabel(o.tableId)) : e(o.customer.name || S.TYPE_META[o.type].label)) + '</div>' +
      '<div class="t-sub">KOT #' + k.kotNo + ' · ' + e(o.orderNo) + (others ? ' · round ' + (S.orderKots(o).filter(x => x.status !== 'cancelled').indexOf(k) + 1) : '') + '</div>' +
      '<div class="flex flex-wrap gap-4 mt-4">' + S.typeBadge(o.type) + (k.source === 'qr' ? '<span class="badge b-teal" title="Ordered by the guest from the table QR code">' + I('qr').replace('class="ic ', 'class="ic xs ') + 'QR order' + (k.guests ? ' · ' + k.guests + ' guest' + (k.guests === 1 ? '' : 's') : '') + '</span>' : '') + (o.type === 'takeaway' && o.pickupTime ? '<span class="badge b-gray">' + I('clock') + 'Pickup ' + U.fmtHM(o.pickupTime) + '</span>' : '') + '</div></div>' +
      '<div class="col" style="align-items:flex-end;gap:4px"><span class="elapsed" data-since="' + sinceKey + '" data-fmt="clock">' + U.clockElapsed(Date.now() - new Date(sinceKey)) + '</span><span class="xs muted">' + U.fmtTime(k.createdAt) + '</span></div></div>' +
      '<ul class="ticket-items">' + items.map(i => '<li><span class="q">' + i.qty + '×</span><div><div class="semibold">' + e(i.name) + (i.variant ? ' <span class="muted" style="font-weight:500">· ' + e(i.variant) + '</span>' : '') + '</div>' +
        (i.addons.length ? '<div class="mods">+ ' + i.addons.map(a => e(a.name)).join(', ') + '</div>' : '') + (i.note ? '<div class="inote">» ' + e(i.note) + '</div>' : '') + '</div></li>').join('') + '</ul>' +
      (o.notes ? '<div class="ticket-note">' + I('note') + ' ' + e(o.notes) + '</div>' : '') +
      (k.note ? '<div class="ticket-note">' + I('note') + ' ' + e(k.note) + '</div>' : '') +
      '<div class="ticket-foot">' +
      (k.status !== 'new' ? '<button class="icon-btn sm" data-back="' + k.id + '" title="Move back a stage">' + I('undo') + '</button>' : '') +
      '<button class="icon-btn sm" data-print="' + k.id + '" title="Print KOT">' + I('printer') + '</button>' +
      (label ? '<button class="btn btn-sm ' + (k.status === 'preparing' ? 'btn-primary' : k.status === 'ready' ? 'btn-gold' : 'btn-soft') + '" data-next="' + k.id + '">' + I(icon) + (k.status === 'ready' ? servedLabel(o) : label) + '</button>' : '') +
      '</div></article>';
  }

  Views.kitchen = {
    subtitle: 'Live kitchen tickets · updates instantly across open tabs',
    render(el) {
      root = el;
      const kots = DB.state.kots.filter(k => {
        const o = DB.order(k.orderId);
        return o && o.status !== 'cancelled' && (ui.type === 'all' || o.type === ui.type);
      });
      lastNewIds = lastNewIds || new Set(DB.state.kots.filter(k => k.status === 'new').map(k => k.id));
      const by = U.groupBy(kots, k => k.status);
      const served = U.sortBy(by.served || [], k => k.servedAt || k.createdAt, -1).slice(0, 12);
      const fs = document.body.classList.contains('kds-fullscreen');
      const avg = (() => {
        const done = DB.state.kots.filter(k => k.readyAt && k.createdAt && U.inRange(k.readyAt, U.range('today')));
        return done.length ? U.sum(done, k => new Date(k.readyAt) - new Date(k.createdAt)) / done.length : 0;
      })();

      el.innerHTML =
        '<div class="kds-bar"><div class="grow"><h2>Kitchen Display</h2><div class="muted small">' + kots.filter(k => k.status !== 'served').length + ' open tickets · avg. prep time today ' + (avg ? U.duration(avg) : '—') + ' · alert after ' + DB.state.settings.kitchenAlertMins + ' min</div></div>' +
        UI.seg('ktype', [['all', 'All'], ['dine-in', 'Dine-in', 'dine'], ['takeaway', 'Takeaway', 'bag'], ['delivery', 'Delivery', 'bike']], ui.type) +
        '<button class="btn btn-ghost" id="kSound" title="Sound alert for new tickets">' + I(ui.sound ? 'volume' : 'mute') + (ui.sound ? 'Sound on' : 'Sound off') + '</button>' +
        '<button class="btn btn-ghost" id="kServed">' + I('checkCircle') + (ui.showServed ? 'Hide served' : 'Recently served') + '</button>' +
        '<button class="btn btn-primary" id="kFull">' + I(fs ? 'minimize' : 'maximize') + (fs ? 'Exit full screen' : 'Full screen') + '</button></div>' +
        '<div class="alert info small mb-16">' + I('info') + '<div>Tip: open this screen in a second browser tab or window (e.g. on the kitchen tablet). Orders placed in the POS appear here instantly and status changes sync back automatically.</div></div>' +
        '<div class="kds">' + COLS.map(([k, label, color]) => {
          const list = U.sortBy(by[k] || [], x => x.createdAt);
          return '<section class="kds-col"><div class="kds-col-head"><span><span class="dot" style="background:' + color + '"></span>' + label + '</span><span class="badge b-gray">' + list.length + '</span></div><div class="kds-list">' +
            (list.length ? list.map(ticketHtml).join('') : '<div class="empty" style="padding:24px 10px"><p class="small">No tickets</p></div>') + '</div></section>';
        }).join('') + '</div>' +
        (ui.showServed ? '<div class="card mt-16"><div class="card-head"><h3>Recently served</h3><span class="sub">Last 12 tickets · use undo to bring one back</span></div><div class="card-body"><div class="table-wrap"><table class="table compact"><thead><tr><th>KOT</th><th>Order</th><th>For</th><th>Items</th><th>Prep time</th><th>Served</th><th></th></tr></thead><tbody>' +
          (served.length ? served.map(k => { const o = DB.order(k.orderId); return '<tr><td class="bold">#' + k.kotNo + '</td><td>' + U.esc(o.orderNo) + '</td><td>' + U.esc(S.orderTitle(o)) + '</td><td>' + k.itemIds.length + '</td><td>' + (k.readyAt ? U.duration(new Date(k.readyAt) - new Date(k.createdAt)) : '—') + '</td><td>' + U.fmtTime(k.servedAt) + '</td><td>' + (o.status !== 'completed' ? '<button class="btn btn-sm btn-ghost" data-back="' + k.id + '">' + I('undo') + 'Undo</button>' : '') + '</td></tr>'; }).join('') : '<tr><td colspan="7" class="muted text-center">Nothing served yet</td></tr>') +
          '</tbody></table></div></div></div>' : '');

      UI.bindSeg(el, 'ktype', v => { ui.type = v; App.render(true); });
      el.querySelector('#kSound').addEventListener('click', () => { ui.sound = !ui.sound; if (ui.sound) beep(); App.render(true); });
      el.querySelector('#kServed').addEventListener('click', () => { ui.showServed = !ui.showServed; App.render(true); });
      el.querySelector('#kFull').addEventListener('click', () => {
        document.body.classList.toggle('kds-fullscreen');
        try { if (document.body.classList.contains('kds-fullscreen')) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); else document.fullscreenElement && document.exitFullscreen(); } catch (e) { /* ignore */ }
        App.render(true);
      });
      el.addEventListener('click', e => {
        const n = e.target.closest('[data-next]'), b = e.target.closest('[data-back]'), p = e.target.closest('[data-print]');
        if (p) { Receipt.printKot(DB.kot(p.dataset.print)); return; }
        if (!n && !b) return;
        if (!S.guard('kitchen.update')) return;
        const k = DB.kot((n || b).dataset.next || (n || b).dataset.back);
        if (!k) return;
        const flow = S.KITCHEN_FLOW, idx = flow.indexOf(k.status);
        try {
          if (n) { S.advanceKot(k.id); UI.toast('KOT #' + k.kotNo + ' → ' + S.ORDER_STATUS[flow[idx + 1]].label, 'success', 1800); }
          else if (idx > 0) { S.advanceKot(k.id, flow[idx - 1]); UI.toast('KOT #' + k.kotNo + ' moved back to ' + S.ORDER_STATUS[flow[idx - 1]].label, 'info', 1800); }
        } catch (_) { /* toast shown */ }
      });
      Views.kitchen.tick();
    },
    onChange() {
      const ids = new Set(DB.state.kots.filter(k => k.status === 'new').map(k => k.id));
      if (lastNewIds) { for (const id of ids) if (!lastNewIds.has(id)) { beep(); break; } }
      lastNewIds = ids;
      return false;
    },
    tick() {
      if (!root || !document.body.contains(root)) return;
      const alertMs = (Number(DB.state.settings.kitchenAlertMins) || 8) * 60000, now = Date.now();
      root.querySelectorAll('.ticket').forEach(t => {
        if (t.dataset.status === 'ready') return;
        const ms = now - new Date(t.dataset.created).getTime();
        t.classList.toggle('warn', ms > alertMs && ms <= alertMs * 2);
        t.classList.toggle('late', ms > alertMs * 2);
      });
    }
  };
})();
