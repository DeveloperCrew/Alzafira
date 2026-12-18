/* App shell: routing, navigation, role-based access, notifications, user switching, live ticking */
(function () {
  'use strict';

  const NAV = [
    { group: 'Overview', items: [['dashboard', 'Dashboard', 'dashboard']] },
    { group: 'Operations', items: [['pos', 'New Order (POS)', 'pos'], ['orders', 'Orders', 'orders'], ['kitchen', 'Kitchen Display', 'chef'], ['tables', 'Tables', 'tables'], ['qr', 'QR Table Ordering', 'qr'], ['reservations', 'Reservations', 'calendar'], ['billing', 'Billing & Payments', 'receipt']] },
    { group: 'Management', items: [['menu', 'Menu', 'utensils'], ['inventory', 'Inventory', 'package'], ['suppliers', 'Suppliers & Purchases', 'truck'], ['customers', 'Customers', 'users'], ['staff', 'Staff', 'badge'], ['expenses', 'Expenses', 'wallet']] },
    { group: 'Insights', items: [['reports', 'Reports & Analytics', 'chart']] },
    { group: 'System', items: [['settings', 'Settings', 'settings']] }
  ];
  const TITLES = {}; NAV.forEach(g => g.items.forEach(([k, l]) => { TITLES[k] = l; }));

  const App = {
    route: { name: null, params: {} },
    lastUnread: 0,

    init() {
      DB.load();
      document.getElementById('menuToggle').innerHTML = I('menu');
      document.getElementById('collapseToggle').innerHTML = I('sidebar');
      
      document.getElementById('quickNewOrder').innerHTML = I('plus') + 'New Order';

      try { if (localStorage.getItem('irg_sidebar_collapsed') === '1') document.getElementById('app').classList.add('collapsed'); } catch (e) { /* ignore */ }
      document.getElementById('collapseToggle').addEventListener('click', () => {
        const app = document.getElementById('app');
        app.classList.toggle('collapsed');
        try { localStorage.setItem('irg_sidebar_collapsed', app.classList.contains('collapsed') ? '1' : '0'); } catch (e) { /* ignore */ }
        setTimeout(() => App.render(true), 280);
      });
      document.getElementById('menuToggle').addEventListener('click', () => document.getElementById('app').classList.add('nav-open'));
      document.getElementById('sidebarBackdrop').addEventListener('click', () => document.getElementById('app').classList.remove('nav-open'));
      document.getElementById('bellBtn').addEventListener('click', App.openNotifications);
      document.getElementById('userChip').addEventListener('click', App.switchUser);

      window.addEventListener('hashchange', App.onHash);
      DB.on(App.onData);
      if (!location.hash) history.replaceState(history.state, '', '#/billing');
      let lastW = window.innerWidth;
      window.addEventListener('resize', U.debounce(() => { if (Math.abs(window.innerWidth - lastW) > 40) { lastW = window.innerWidth; App.render(true); } }, 250));

      App.lastUnread = DB.state.notifications.filter(n => !n.read).length;
      App.renderChrome();
      App.onHash();
      DB.warnings.forEach(w => UI.toast(w, 'warn', 7000));

      setInterval(App.tick, 1000);
      setInterval(() => { try { S.housekeeping(); } catch (e) { /* non-fatal */ } }, 30000);
      setTimeout(() => { try { S.housekeeping(); } catch (e) { /* ignore */ } }, 1500);
      try { QR.start(); } catch (e) { console.warn('QR ordering unavailable', e); }
    },

    parseHash() {
      const h = (location.hash || '').replace(/^#\/?/, '');
      const [name, qs] = h.split('?');
      const params = {};
      if (qs) qs.split('&').forEach(p => { const [k, v] = p.split('='); params[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
      return { name: name || '', params };
    },

    defaultRoute() {
      const role = S.user().role;
      if (role === 'Kitchen Staff') return 'kitchen';
      if (role === 'Waiter') return 'tables';
      return 'dashboard';
    },

    go(hash) { if (location.hash === hash) App.onHash(); else location.hash = hash; },

    onHash() {
      const r = App.parseHash();
      if (!r.name || !window.Views[r.name]) { location.replace('#/' + App.defaultRoute()); return; }
      const changed = r.name !== App.route.name;
      App.route = r;
      document.getElementById('app').classList.remove('nav-open');
      if (changed) document.body.classList.remove('kds-fullscreen');
      UI.closeAll();
      App.renderNav();
      App.render(false, changed);
      if (changed) window.scrollTo(0, 0);
    },

    /** Render the current view. keep=true preserves scroll & focus (used for live refresh). */
    render(keep = false, withSkeleton = false) {
      const name = App.route.name;
      const view = window.Views[name];
      const main = document.getElementById('view');
      document.getElementById('pageTitle').textContent = TITLES[name] || 'Dashboard';
      document.getElementById('pageSubtitle').textContent = view.subtitle ? (typeof view.subtitle === 'function' ? view.subtitle() : view.subtitle) : '';
      document.title = (TITLES[name] || 'Dashboard') + ' · ' + DB.state.settings.name;

      if (!S.canView(name)) {
        main.innerHTML = '<div class="card">' + UI.empty('lock', 'Access restricted', 'Your role (<b>' + U.esc(S.user().role) + '</b>) does not have access to ' + U.esc(TITLES[name]) + '. Switch to a user with the right permissions.', '<button class="btn btn-primary" id="deniedSwitch">' + I('users') + 'Switch user</button>') + '</div>';
        main.querySelector('#deniedSwitch').addEventListener('click', App.switchUser);
        return;
      }

      // preserve focus/scroll for refreshes
      const scrollY = window.scrollY;
      const active = document.activeElement;
      const focusId = keep && active && main.contains(active) && active.id ? active.id : null;
      const selStart = focusId && 'selectionStart' in active ? active.selectionStart : null;

      const el = document.createElement('div');
      clearTimeout(App._pending);
      const doRender = () => {
        if (App.route.name !== name) return; // user navigated away before a delayed render ran
        try { view.render(el, App.route.params); }
        catch (e) { console.error(e); el.innerHTML = '<div class="card">' + UI.empty('alert', 'Something went wrong', U.esc(e.message) + '<br>Try refreshing the page. If it persists, reset demo data from Settings.') + '</div>'; }
        main.replaceChildren(el);
        if (keep) {
          window.scrollTo(0, scrollY);
          if (focusId) { const f = document.getElementById(focusId); if (f) { f.focus({ preventScroll: true }); try { if (selStart !== null) f.setSelectionRange(selStart, selStart); } catch (_) { /* ignore */ } } }
        } else main.focus({ preventScroll: true });
      };
      if (withSkeleton && view.heavy) {
        main.innerHTML = UI.skeleton();
        App._pending = setTimeout(doRender, 140);
      } else doRender();
    },

    onData(reason) {
      App.renderChrome();
      const view = window.Views[App.route.name];
      if (!view) return;
      if (reason === 'user') { App.renderNav(); if (!S.canView(App.route.name)) { App.go('#/' + App.defaultRoute()); return; } }
      if (reason === 'reset') { UI.closeAll(); App.renderNav(); }
      if (view.onChange && view.onChange(reason) === true) return;
      if (UI.hasOpen() && reason === 'housekeeping') return;
      App.render(true);
    },

    renderChrome() {
      const st = DB.state.settings;
      document.getElementById('brandName').textContent = st.name;
      document.getElementById('brandLogo').src = st.logo || '/assets/images/al-zafira-logo.png';
      const u = S.user();
      document.getElementById('userChip').innerHTML = UI.avatar(u.name) + '<span class="meta"><strong>' + U.esc(u.name) + '</strong><span>' + U.esc(u.role) + '</span></span>' + I('chevronDown');
      const unread = DB.state.notifications.filter(n => !n.read).length;
      const bc = document.getElementById('bellCount');
      bc.hidden = unread === 0; bc.textContent = unread > 99 ? '99+' : unread;
      if (unread > App.lastUnread) {
        const bell = document.getElementById('bellBtn');
        bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring');
        // pop a toast for guest orders arriving from table QR codes
        DB.state.notifications.slice(0, unread - App.lastUnread).filter(n => n.type === 'qr' && !n.read && Date.now() - new Date(n.at) < 15000).forEach(n => UI.toast(n.title + ' – ' + n.message, /not accepted/.test(n.title) ? 'warn' : 'success', 6000));
      }
      App.lastUnread = unread;
      document.getElementById('quickNewOrder').classList.toggle('hidden', !S.canView('pos'));
      App.renderNav();
    },

    renderNav() {
      const s = DB.state;
      const badges = {
        orders: [S.activeOrders().length, ''],
        kitchen: [s.kots.filter(k => k.status === 'new').length, 'red'],
        billing: [s.orders.filter(o => o.status !== 'cancelled' && S.totals(o).due > 0 && (o.invoiceNo || o.status === 'served' || o.status === 'ready')).length, ''],
        inventory: [S.lowStock().length, 'red'],
        reservations: [s.reservations.filter(r => r.date === U.dayKey(new Date()) && ['pending', 'confirmed'].includes(r.status)).length, '']
      };
      document.getElementById('sidebarNav').innerHTML = NAV.map(g => {
        const items = g.items.filter(([k]) => S.canView(k));
        if (!items.length) return '';
        return '<div class="nav-group"><div class="nav-group-title">' + g.group + '</div>' + items.map(([k, l, icon]) => {
          const b = badges[k];
          return '<a href="#/' + k + '" class="nav-link ' + (App.route.name === k ? 'active' : '') + '" title="' + U.esc(l) + '">' + I(icon) + '<span>' + U.esc(l) + '</span>' +
            (b && b[0] ? '<em class="nav-badge ' + b[1] + '">' + b[0] + '</em>' : '') + '</a>';
        }).join('') + '</div>';
      }).join('');
    },

    tick() {
      const c = document.getElementById('clock');
      if (c) c.textContent = new Date().toLocaleString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      const now = Date.now();
      document.querySelectorAll('[data-since]').forEach(el => {
        const ms = now - new Date(el.dataset.since).getTime();
        el.textContent = el.dataset.fmt === 'clock' ? U.clockElapsed(ms) : U.duration(ms);
      });
      const view = window.Views[App.route.name];
      if (view && view.tick) view.tick();
    },

    /* ---------- Notifications center ---------- */
    openNotifications() {
      let filter = 'all';
      const meta = {
        order: ['cart', 'b-blue'], qr: ['qr', 'b-teal'], ready: ['checkCircle', 'b-green'], kitchen: ['chef', 'b-gold'], stock: ['package', 'b-red'],
        reservation: ['calendar', 'b-purple'], payment: ['wallet', 'b-orange'], cancel: ['x', 'b-red'], info: ['info', 'b-gray']
      };
      const body = () => {
        const list = DB.state.notifications.filter(n => filter === 'all' || !n.read);
        const unread = DB.state.notifications.filter(n => !n.read).length;
        return '<div class="flex between mb-12">' + UI.seg('nf', [['all', 'All'], ['unread', 'Unread (' + unread + ')']], filter) +
          '<div class="flex"><button class="btn btn-sm btn-ghost" data-n="readall"' + (unread ? '' : ' disabled') + '>' + I('check') + 'Mark all read</button>' +
          '<button class="btn btn-sm btn-ghost" data-n="clear" title="Remove read notifications">' + I('trash') + '</button></div></div>' +
          (list.length ? list.map(n => {
            const [ic, cls] = meta[n.type] || meta.info;
            return '<div class="notif ' + (n.read ? '' : 'unread') + '" data-nid="' + n.id + '"><span class="n-icon badge ' + cls + '" style="padding:0">' + I(ic) + '</span><div class="grow"><div class="n-title">' + U.esc(n.title) + '</div><div class="n-msg">' + U.esc(n.message) + '</div><div class="n-time">' + U.relTime(n.at) + ' · ' + U.fmtTime(n.at) + '</div></div></div>';
          }).join('') : UI.empty('bell', filter === 'unread' ? 'You are all caught up' : 'No notifications', 'Alerts about new orders, ready orders, low stock, reservations and payments appear here.'));
      };
      const m = UI.drawer({ title: 'Notifications', sub: 'Live alerts across the restaurant', body: body(), onMount: ctx => bind(ctx) });
      const off = DB.on(() => { if (document.body.contains(m.el)) { m.setBody(body()); bind(m); } else off(); });
      function bind(ctx) {
        UI.bindSeg(ctx.body, 'nf', v => { filter = v; ctx.setBody(body()); bind(ctx); });
        ctx.body.querySelectorAll('[data-nid]').forEach(el => el.addEventListener('click', () => {
          const n = DB.state.notifications.find(x => x.id === el.dataset.nid);
          if (!n) return;
          DB.update(s => { const x = s.notifications.find(y => y.id === n.id); if (x) x.read = true; });
          if (n.link) { ctx.close(); off(); App.go(n.link); }
        }));
        const ra = ctx.body.querySelector('[data-n=readall]');
        if (ra) ra.addEventListener('click', () => { DB.update(s => s.notifications.forEach(n => { n.read = true; })); UI.toast('All notifications marked as read'); });
        ctx.body.querySelector('[data-n=clear]').addEventListener('click', () => { DB.update(s => { s.notifications = s.notifications.filter(n => !n.read); }); UI.toast('Read notifications cleared'); });
      }
    },

    /* ---------- User switching (demo PIN login) ---------- */
    switchUser() {
      let selected = null;
      const staff = DB.state.staff.filter(s => s.active);
      const m = UI.modal({
        title: 'Switch user', sub: 'Role-based access demo · each user sees only what their role allows', size: 'lg',
        body: '<div class="user-pick">' + staff.map(s => '<button type="button" data-uid="' + s.id + '" class="' + (s.id === S.userId() ? 'active' : '') + '">' + UI.avatar(s.name, 'lg') + '<strong>' + U.esc(s.name) + '</strong><span>' + U.esc(s.role) + '</span></button>').join('') + '</div>' +
          '<div id="pinBox" class="hidden mt-16"><div class="field" style="max-width:260px;margin:0 auto"><label for="pinInput">Enter 4-digit PIN for <span id="pinName"></span></label><input id="pinInput" class="pin-input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" /><div class="hint text-center" id="pinHint"></div></div></div>',
        actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: 'Sign in', cls: 'btn-primary', id: 'pinGo', onClick: ctx => tryLogin(ctx) }],
        onMount: ctx => {
          ctx.qa('[data-uid]').forEach(b => b.addEventListener('click', () => {
            selected = DB.staffById(b.dataset.uid);
            ctx.qa('[data-uid]').forEach(x => x.classList.toggle('active', x === b));
            ctx.q('#pinBox').classList.remove('hidden');
            ctx.q('#pinName').textContent = selected.name;
            ctx.q('#pinHint').innerHTML = 'Demo PIN: <b>' + U.esc(selected.pin) + '</b>';
            const inp = ctx.q('#pinInput'); inp.value = ''; inp.classList.remove('invalid'); inp.focus();
          }));
          ctx.q('#pinInput').addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(ctx); });
          ctx.q('#pinInput').addEventListener('input', e => { if (e.target.value.length === 4) tryLogin(ctx); });
        },
        noAutofocus: true
      });
      function tryLogin(ctx) {
        if (!selected) { UI.toast('Choose a user first', 'warn'); return; }
        const inp = ctx.q('#pinInput');
        if (inp.value !== String(selected.pin)) { inp.classList.add('invalid'); UI.toast('Incorrect PIN', 'error'); inp.select(); return; }
        ctx.close();
        S.setUser(selected.id);
        UI.toast('Signed in as ' + selected.name + ' (' + selected.role + ')');
        if (!S.canView(App.route.name)) App.go('#/' + App.defaultRoute());
      }
      return m;
    }
  };

  window.Views = window.Views || {};
  window.App = App;
  App.init();
})();
