/* QR Table Ordering: table QR codes, guest menu curation, incoming QR orders and setup */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { tab: 'codes', cat: 'all' };
  let root = null, shownMenuAt = null;

  const CONN = {
    live: ['Live', 'b-green', 'Receiving guest orders'],
    connecting: ['Connecting…', 'b-gold', 'Opening the connection to the ordering service'],
    reconnecting: ['Reconnecting…', 'b-gold', 'Connection dropped – retrying automatically'],
    offline: ['Offline', 'b-red', 'This device has no internet connection'],
    unsupported: ['Not supported', 'b-red', 'This browser cannot receive live orders'],
    none: ['Not connected', 'b-red', 'Keep this app open in a browser tab to receive orders']
  };

  function conn() {
    const st = QR.status();
    if (!st.at || Date.now() - st.at > 60000) return CONN.none;
    return CONN[st.conn] || CONN.connecting;
  }

  function printCards(tables) {
    const st = DB.state.settings;
    const logo = st.logo || '/assets/images/al-zafira-logo.png';
    const html = '<div class="qr-print">' + tables.map(t => '<div class="qr-card-print">' +
      '<img src="' + logo + '" alt="" class="qp-logo" /><div class="qp-name">' + U.esc(st.name) + '</div>' +
      '<div class="qp-call">Scan to see the menu &amp; order</div>' + QR.svg(QR.tableUrl(t), 220, 'Table ' + t.number) +
      '<div class="qp-table">Table ' + U.esc(t.number) + '</div><div class="qp-foot">Point your phone camera at the code · your order goes straight to our kitchen</div></div>').join('') + '</div>';
    UI.print(html, 'qr-mode');
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); UI.toast('Link copied'); }
    catch (e) { UI.toast('Copy this link: ' + text, 'info', 9000); }
  }

  function showTableQr(t) {
    const url = QR.tableUrl(t);
    UI.modal({
      title: 'Table ' + t.number + ' QR code', sub: t.zone + ' · ' + t.capacity + ' seats', size: 'sm',
      body: '<div class="col" style="align-items:center;gap:12px"><div class="qr-frame">' + QR.svg(url, 240, 'Table ' + t.number) + '</div>' +
        (url ? '<div class="qr-url">' + U.esc(url) + '</div>' : '') + (QR.urlWarning() ? '<div class="alert warn small">' + I('alert') + '<div>' + U.esc(QR.urlWarning()) + '</div></div>' : '') + '</div>',
      actions: [{ label: 'Close', cls: 'btn-ghost' },
        ...(url ? [{ label: 'Copy link', cls: 'btn-ghost', onClick: () => copy(url) }, { label: 'Open guest menu', cls: 'btn-soft', onClick: () => window.open(url, '_blank') }] : []),
        { label: 'Print', cls: 'btn-primary', onClick: () => printCards([t]) }]
    });
  }

  function statusCards() {
    const st = DB.state.settings;
    const c = conn();
    const menu = QR.menuInfo();
    const today = DB.state.qrInbox.filter(x => U.inRange(x.at, U.range('today')));
    const ok = today.filter(x => x.ok);
    const onMenu = QR.menuProducts().length;
    const s = QR.status();
    return '<div class="kpi-grid qr-kpis">' +
      '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Order connection</span><span class="kpi-icon">' + I('wifi') + '</span></div><div class="kpi-value" id="qrConn"><span class="badge ' + c[1] + '" style="font-size:14px;padding:6px 12px"><span class="bdot"></span>' + c[0] + '</span></div><div class="kpi-sub" id="qrConnSub">' + c[2] + (s.error ? ' · last error: ' + U.esc(s.error) : '') + '</div></div>' +
      '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Table ordering</span><span class="kpi-icon gold">' + I('qr') + '</span></div><div class="kpi-value">' +
        (S.can('qr.manage') ? '<label class="switch"><input type="checkbox" id="qrOn"' + (st.qrEnabled ? ' checked' : '') + ' /><span class="track"></span><span style="font-size:16px">' + (st.qrEnabled ? 'Open' : 'Paused') + '</span></label>' : (st.qrEnabled ? 'Open' : 'Paused')) +
        '</div><div class="kpi-sub">' + (st.qrEnabled ? 'Guests can order from their table' : 'Guests can browse the menu but not order') + '</div></div>' +
      '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Guest menu</span><span class="kpi-icon blue">' + I('utensils') + '</span></div><div class="kpi-value">' + onMenu + ' <span class="muted" style="font-size:14px;font-weight:600">of ' + DB.state.products.length + ' items</span></div><div class="kpi-sub">' +
        (menu ? 'Published ' + U.relTime(new Date(menu.at).toISOString()) : 'Not published yet') + (s.menuError ? ' · <span class="danger-text">' + U.esc(s.menuError) + '</span>' : '') + '</div></div>' +
      '<div class="kpi"><div class="kpi-top"><span class="kpi-label">QR orders today</span><span class="kpi-icon purple">' + I('orders') + '</span></div><div class="kpi-value">' + ok.length + '</div><div class="kpi-sub">' + U.sum(ok, x => x.guests) + ' guests · ' + U.money0(U.sum(ok, x => x.amount || 0)) + ' items value' + (today.length - ok.length ? ' · ' + (today.length - ok.length) + ' rejected' : '') + '</div></div>' +
      '</div>';
  }

  function codesTab() {
    const warn = QR.urlWarning();
    const zones = U.groupBy(DB.state.tables, t => t.zone);
    return (warn ? '<div class="alert warn mb-16">' + I('alert') + '<div><b>QR links will not open on phones yet.</b> ' + U.esc(warn) + ' <a href="#" data-tab-go="setup">Open setup</a></div></div>' : '') +
      Object.keys(zones).map(z => '<h3 class="mb-12 mt-8">' + U.esc(z) + '</h3><div class="qr-grid mb-16">' + zones[z].map(t => {
        const url = QR.tableUrl(t);
        return '<div class="card qr-card"><div class="qr-frame sm" data-show="' + t.id + '" role="button" tabindex="0" title="Enlarge">' + QR.svg(url, 132, 'Table ' + t.number) + '</div>' +
          '<div class="grow"><div class="flex between"><strong style="font-size:17px">Table ' + U.esc(t.number) + '</strong>' + S.badge(S.TABLE_STATUS, t.status) + '</div>' +
          '<div class="row-sub">' + t.capacity + ' seats' + (t.orderId && DB.order(t.orderId) && DB.order(t.orderId).source === 'qr' ? ' · ordered by QR' : '') + '</div>' +
          '<div class="flex flex-wrap gap-4 mt-8"><button class="btn btn-sm btn-ghost" data-print="' + t.id + '">' + I('printer') + 'Print</button>' +
          (url ? '<button class="btn btn-sm btn-ghost" data-open="' + t.id + '">' + I('eye') + 'Open</button><button class="icon-btn sm ghost" data-copy="' + t.id + '" title="Copy link">' + I('copy') + '</button>' : '') + '</div></div></div>';
      }).join('') + '</div>').join('');
  }

  function menuTab() {
    const can = S.can('qr.manage');
    const st = DB.state.settings;
    const cats = DB.state.categories;
    const prods = DB.state.products.filter(p => ui.cat === 'all' || p.categoryId === ui.cat);
    return '<div class="card pad mb-16"><div class="flex between flex-wrap gap-12"><div><h3>What guests see</h3><p class="muted small mt-4">Turn items on or off for the table menu. Items hidden or marked sold out in <a href="#/menu">Menu</a> are hidden or shown as sold out automatically. Changes reach guests\' phones within a few seconds.</p></div>' +
      '<div class="flex gap-8">' + (can ? '<button class="btn btn-ghost btn-sm" id="qrAllOn">' + I('check') + 'Show all</button><button class="btn btn-ghost btn-sm" id="qrAllOff">' + I('x') + 'Hide all</button>' : '') + '<button class="btn btn-soft btn-sm" id="qrPublish">' + I('upload') + 'Publish now</button></div></div>' +
      '<div class="field mt-12"><label for="qrWelcome">Welcome message on the guest menu</label><div class="flex gap-8"><input id="qrWelcome" type="text" maxlength="160" value="' + U.esc(st.qrWelcome || '') + '"' + (can ? '' : ' disabled') + ' />' + (can ? '<button class="btn btn-primary btn-sm" id="qrWelcomeSave">Save</button>' : '') + '</div></div></div>' +
      '<div class="chips mb-12">' + [['all', 'All', DB.state.products.length]].concat(cats.map(c => [c.id, (c.icon ? c.icon + ' ' : '') + c.name, DB.state.products.filter(p => p.categoryId === c.id).length])).map(([id, l, n]) => '<button class="chip ' + (ui.cat === id ? 'active' : '') + '" data-qcat="' + id + '">' + U.esc(l) + ' <span class="count">' + n + '</span></button>').join('') + '</div>' +
      '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Item</th><th>Category</th><th class="num">Price</th><th>Menu status</th><th>Show on QR menu</th></tr></thead><tbody>' +
      prods.map(p => {
        const ps = S.productState(p);
        const status = !p.available ? '<span class="badge b-gray">Hidden in Menu</span>' : !ps.ok ? '<span class="badge ' + ps.cls + '">' + ps.label + '</span>' : '<span class="badge b-green">Orderable</span>';
        return '<tr><td><div class="flex gap-8"><img src="' + S.img(p) + '" alt="" style="width:38px;height:38px;border-radius:9px;object-fit:cover" /><div><div class="semibold">' + U.esc(p.name) + '</div><div class="row-sub">' + (p.variants.length ? p.variants.length + ' sizes · ' : '') + (p.addons.length ? p.addons.length + ' add-ons' : '') + '</div></div></div></td>' +
          '<td>' + U.esc(S.catName(p.categoryId)) + '</td><td class="num">' + U.money0(p.variants.length ? Math.min(...p.variants.map(v => v.price)) : p.price) + '</td><td>' + status + '</td>' +
          '<td>' + (can ? '<label class="switch"><input type="checkbox" data-qrp="' + p.id + '"' + (p.qrMenu !== false ? ' checked' : '') + (p.available ? '' : ' disabled') + ' /><span class="track"></span></label>' : (p.qrMenu !== false ? 'Yes' : 'No')) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function ordersTab() {
    const list = DB.state.qrInbox.slice(0, 60);
    if (!list.length) return '<div class="card">' + UI.empty('qr', 'No QR orders yet', 'When a guest scans a table QR code and places an order, it appears here and on the Kitchen Display.', '<button class="btn btn-primary" data-tab-go="codes">' + I('qr') + 'View table QR codes</button>') + '</div>';
    return '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Received</th><th>Table</th><th>Guests</th><th>Items</th><th class="num">Value</th><th>Result</th><th>Kitchen</th></tr></thead><tbody>' +
      list.map(x => {
        const k = x.kotId && DB.kot(x.kotId);
        const o = k && DB.order(k.orderId);
        return '<tr' + (o ? ' class="clickable" data-oid="' + o.id + '"' : '') + '><td>' + U.fmtTime(x.at) + '<div class="row-sub">' + U.relTime(x.at) + '</div></td><td class="bold">' + U.esc(x.table) + (x.name ? '<div class="row-sub">' + U.esc(x.name) + '</div>' : '') + '</td><td>' + (x.guests || '—') + '</td><td>' + (x.items || 0) + '</td><td class="num">' + (x.amount ? U.money0(x.amount) : '—') + '</td>' +
          '<td>' + (x.ok ? '<span class="badge b-green">' + I('check') + (x.added ? 'Added to ' : 'Sent · ') + U.esc(x.orderNo) + '</span><div class="row-sub">KOT #' + x.kotNo + '</div>' : '<span class="badge b-red">Rejected</span><div class="row-sub" style="max-width:320px;white-space:normal">' + U.esc(x.msg || '') + '</div>') + '</td>' +
          '<td>' + (k ? S.statusBadge(o && o.status === 'cancelled' ? 'cancelled' : k.status) : x.ok ? '<span class="muted small">—</span>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function setupTab() {
    const can = S.can('qr.manage');
    const st = DB.state.settings;
    const base = QR.baseUrl();
    const warn = QR.urlWarning();
    const s = QR.status();
    return '<div class="grid grid-2">' +
      '<div class="card pad"><h3 class="mb-12">Website address for QR codes</h3>' +
      '<div class="field"><label for="qrBase">Public address of this app</label><input id="qrBase" type="url" placeholder="https://your-restaurant.example/" value="' + U.esc(st.qrBaseUrl || '') + '"' + (can ? '' : ' disabled') + ' />' +
      '<span class="hint">Leave empty to use this server and the local network address when available. QR codes open <b>/order</b> at this address.</span></div>' +
      '<div class="stat-box mt-12"><div class="l">QR codes currently point to</div><div class="small semibold" style="word-break:break-all">' + (base ? U.esc(base) + 'order' : '—') + '</div></div>' +
      (warn ? '<div class="alert warn small mt-12">' + I('alert') + '<div>' + U.esc(warn) + '</div></div>' : '<div class="alert success small mt-12">' + I('checkCircle') + '<div>Phones can open the QR links.</div></div>') +
      (can ? '<div class="flex mt-16" style="justify-content:flex-end"><button class="btn btn-primary" id="qrBaseSave">' + I('check') + 'Save address</button></div>' : '') + '</div>' +

      '<div class="card pad"><h3 class="mb-12">Ordering channel</h3>' +
      '<dl class="kv"><dt>Status</dt><dd>' + conn()[0] + '</dd><dt>Channel</dt><dd class="small" style="word-break:break-all">' + U.esc(st.qrTopic) + '</dd><dt>Server</dt><dd class="small">' + U.esc(location.host) + '</dd>' +
      '<dt>Handled by</dt><dd class="small">' + (QR.isLeader() ? 'This tab' : (s.at && Date.now() - s.at < 60000 ? 'Another open tab of this app' : 'No tab yet')) + '</dd></dl>' +
      '<p class="hint mt-12">The channel name is a long random code built into every table QR code. Generate a new one if a QR link was shared publicly; all table QR codes must then be printed again.</p>' +
      (can ? '<div class="flex mt-12" style="justify-content:flex-end"><button class="btn btn-danger btn-sm" id="qrRegen">' + I('refresh') + 'Generate new channel</button></div>' : '') + '</div></div>' +

      '<div class="card pad mt-16"><h3 class="mb-12">How it works</h3><ol class="qr-steps">' +
      '<li><b>Print a QR code for each table</b> from the <i>Table QR codes</i> tab and place it on the table.</li>' +
      '<li><b>The guest scans it</b> with their phone camera. The menu you chose opens with prices, sizes and add-ons. No app or login needed.</li>' +
      '<li><b>The guest picks items and quantities</b>, enters how many people are at the table, and taps <i>Place order</i>.</li>' +
      '<li><b>The order goes straight to the Kitchen Display</b> as a new ticket marked “QR”, the table becomes occupied and stock is deducted by recipe. Ordering again from the same table adds a new ticket to the same bill.</li>' +
      '<li><b>The guest sees live progress</b> on their phone: received, accepted, preparing and ready.</li></ol>' +
      '<div class="alert info small mt-12">' + I('info') + '<div><b>Receiving orders</b> Keep the dashboard open on this device. For local testing, connect guest phones to the same Wi-Fi network. Online payments are simulated.</div></div></div>';
  }

  Views.qr = {
    heavy: false,
    subtitle: 'Guests scan, order and the ticket goes straight to the kitchen',
    render(el, params) {
      root = el;
      shownMenuAt = (QR.menuInfo() || {}).at || null;
      if (params.tab && params._tab !== params.tab) { params._tab = params.tab; ui.tab = params.tab; }
      const tabs = [['codes', 'Table QR codes', 'qr'], ['menu', 'Guest menu', 'utensils'], ['orders', 'QR orders', 'orders'], ['setup', 'Setup', 'settings']];
      const first = DB.state.tables[0];
      el.innerHTML = '<div class="page-head"><div><h2>QR Table Ordering</h2><p>Guests scan the code on their table, choose items and quantities, enter the number of guests and order. The ticket appears on the Kitchen Display instantly.</p></div>' +
        '<div class="page-actions">' + (first && QR.tableUrl(first) ? '<a class="btn btn-ghost" target="_blank" rel="noopener" href="' + U.esc(QR.tableUrl(first)) + '">' + I('phone') + 'Preview guest menu</a>' : '') +
        '<button class="btn btn-primary" id="qrPrintAll">' + I('printer') + 'Print all QR codes</button></div></div>' +
        statusCards() +
        '<div class="tabs mb-16">' + tabs.map(([k, l, ic]) => '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + I(ic) + l + (k === 'orders' && DB.state.qrInbox.length ? ' <span class="count">' + DB.state.qrInbox.length + '</span>' : '') + '</button>').join('') + '</div>' +
        '<div id="qrBody">' + ({ codes: codesTab, menu: menuTab, orders: ordersTab, setup: setupTab }[ui.tab] || codesTab)() + '</div>';

      const q = s => el.querySelector(s);
      el.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { ui.tab = b.dataset.tab; App.render(true); }));
      el.querySelectorAll('[data-tab-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); ui.tab = b.dataset.tabGo; App.render(true); }));
      q('#qrPrintAll').addEventListener('click', () => printCards(DB.state.tables));
      const on = q('#qrOn');
      if (on) on.addEventListener('change', () => {
        if (!S.guard('qr.manage')) { on.checked = !on.checked; return; }
        DB.update(s => { s.settings.qrEnabled = on.checked; });
        UI.toast(on.checked ? 'Table ordering is open' : 'Table ordering paused – guests can still browse the menu', on.checked ? 'success' : 'warn');
      });
      el.addEventListener('click', e => {
        const t = id => DB.table(id);
        const sh = e.target.closest('[data-show]'); if (sh) showTableQr(t(sh.dataset.show));
        const pr = e.target.closest('[data-print]'); if (pr) printCards([t(pr.dataset.print)]);
        const op = e.target.closest('[data-open]'); if (op) window.open(QR.tableUrl(t(op.dataset.open)), '_blank');
        const cp = e.target.closest('[data-copy]'); if (cp) copy(QR.tableUrl(t(cp.dataset.copy)));
        const oc = e.target.closest('[data-qcat]'); if (oc) { ui.cat = oc.dataset.qcat; App.render(true); }
        const od = e.target.closest('[data-oid]'); if (od) Views.orders.openDetail(od.dataset.oid);
      });
      el.addEventListener('keydown', e => { const sh = e.target.closest('[data-show]'); if (sh && e.key === 'Enter') showTableQr(DB.table(sh.dataset.show)); });
      el.addEventListener('change', e => {
        const id = e.target.dataset.qrp;
        if (!id) return;
        if (!S.guard('qr.manage')) { e.target.checked = !e.target.checked; return; }
        DB.update(s => { s.products.find(p => p.id === id).qrMenu = e.target.checked; });
        UI.toast(DB.product(id).name + (e.target.checked ? ' is on the guest menu' : ' hidden from the guest menu'), 'success', 1800);
      });
      const bulk = val => {
        if (!S.guard('qr.manage')) return;
        DB.update(s => s.products.filter(p => ui.cat === 'all' || p.categoryId === ui.cat).forEach(p => { p.qrMenu = val; }));
        UI.toast(val ? 'Items shown on the guest menu' : 'Items hidden from the guest menu');
      };
      if (q('#qrAllOn')) q('#qrAllOn').addEventListener('click', () => bulk(true));
      if (q('#qrAllOff')) q('#qrAllOff').addEventListener('click', () => bulk(false));
      if (q('#qrPublish')) q('#qrPublish').addEventListener('click', async ev => {
        const b = ev.currentTarget; b.disabled = true;
        try { await QR.publishMenu(true); UI.toast('Guest menu published'); } catch (er) { UI.toast(er.message, 'error'); }
        App.render(true);
      });
      if (q('#qrWelcomeSave')) q('#qrWelcomeSave').addEventListener('click', () => {
        if (!S.guard('qr.manage')) return;
        DB.update(s => { s.settings.qrWelcome = q('#qrWelcome').value.trim(); });
        UI.toast('Welcome message saved');
      });
      if (q('#qrBaseSave')) q('#qrBaseSave').addEventListener('click', () => {
        if (!S.guard('qr.manage')) return;
        const v = q('#qrBase').value.trim();
        if (v) { try { const u = new URL(v); if (!/^https?:$/.test(u.protocol)) throw new Error(); } catch (er) { q('#qrBase').classList.add('invalid'); UI.toast('Enter a full web address starting with https://', 'warn'); return; } }
        DB.update(s => { s.settings.qrBaseUrl = v; });
        UI.toast(v ? 'QR codes now point to ' + v : 'QR codes use this app\'s address');
      });
      if (q('#qrRegen')) q('#qrRegen').addEventListener('click', async () => {
        if (!S.guard('qr.manage')) return;
        const ok = await UI.confirm({ title: 'Generate a new ordering channel?', message: 'All table QR codes change. Codes already printed will stop working and must be printed again.', confirmText: 'Generate new channel', danger: true });
        if (!ok) return;
        DB.update(s => { s.settings.qrTopic = DB.newTopic(); });
        UI.toast('New channel created – print the table QR codes again', 'warn');
      });
    },
    tick() {
      if (!root || !document.body.contains(root)) return;
      const at = (QR.menuInfo() || {}).at || null;
      if (at !== shownMenuAt && !UI.hasOpen()) { App.render(true); return; }
      const c = conn(), el = root.querySelector('#qrConn');
      if (el && !el.textContent.includes(c[0])) { el.innerHTML = '<span class="badge ' + c[1] + '" style="font-size:14px;padding:6px 12px"><span class="bdot"></span>' + c[0] + '</span>'; root.querySelector('#qrConnSub').textContent = c[2]; }
    }
  };

  Views.qr.showTableQr = showTableQr;
})();
