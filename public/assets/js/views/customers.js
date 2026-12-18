/* Customer management (CRM) */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { q: '', sort: 'spend' };

  function customerForm(c) {
    if (!S.guard('customer.edit')) return;
    const isNew = !c;
    c = c || { name: '', phone: '', email: '', address: '', notes: '' };
    UI.modal({
      title: isNew ? 'Add customer' : 'Edit customer',
      body: '<form id="cForm" class="form-grid" onsubmit="return false">' +
        '<div class="field"><label>Full name <span class="req">*</span></label><input name="name" type="text" required maxlength="60" value="' + U.esc(c.name) + '" /></div>' +
        '<div class="field"><label>Phone <span class="req">*</span></label><input name="phone" type="tel" required value="' + U.esc(c.phone) + '" /></div>' +
        '<div class="field full"><label>Email</label><input name="email" type="email" value="' + U.esc(c.email || '') + '" /></div>' +
        '<div class="field full"><label>Address</label><textarea name="address" rows="2">' + U.esc(c.address || '') + '</textarea></div>' +
        '<div class="field full"><label>Notes (preferences, allergies…)</label><textarea name="notes" rows="2">' + U.esc(c.notes || '') + '</textarea></div></form>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: isNew ? 'Add customer' : 'Save', cls: 'btn-primary', onClick: ctx => {
        const f = ctx.q('#cForm');
        const digits = v => String(v).replace(/\D/g, '');
        if (!U.validate(f, { phone: v => DB.state.customers.some(x => digits(x.phone) === digits(v) && x.id !== c.id) ? 'Another customer already uses this phone number' : '' })) return;
        const d = U.formData(f);
        DB.update(s => { if (isNew) s.customers.push({ id: U.uid('cus'), createdAt: new Date().toISOString(), ...d }); else Object.assign(s.customers.find(x => x.id === c.id), d); });
        ctx.close(); UI.toast(isNew ? d.name + ' added' : 'Customer updated');
      } }]
    });
  }

  function openCustomer(id) {
    const m = UI.drawer({ title: 'Customer', size: 'wide', body: '', footer: ' ', onMount: ctx => draw(ctx) });
    const off = DB.on(() => { if (!document.body.contains(m.el)) { off(); return; } if (!DB.customer(id)) { m.close(); off(); return; } draw(m); });
    function draw(ctx) {
      const c = DB.customer(id);
      if (!c) return;
      const st = S.customerStats(id);
      ctx.el.querySelector('.modal-head h3').textContent = c.name;
      const orders = U.sortBy(DB.state.orders.filter(o => o.customerId === id), o => o.createdAt, -1);
      ctx.setBody(
        '<div class="flex gap-16 mb-16">' + UI.avatar(c.name, 'lg') + '<div class="col" style="gap:2px"><div class="small">' + I('phone') + ' <a href="tel:' + U.esc(c.phone) + '">' + U.esc(c.phone) + '</a></div>' + (c.email ? '<div class="small">' + I('inbox') + ' ' + U.esc(c.email) + '</div>' : '') + (c.address ? '<div class="small">' + I('pin') + ' ' + U.esc(c.address) + '</div>' : '') + '<div class="row-sub">Customer since ' + U.fmtDate(c.createdAt) + '</div></div></div>' +
        '<div class="stat-strip mb-16"><div class="stat-box"><div class="l">Orders</div><div class="v">' + st.count + '</div></div><div class="stat-box"><div class="l">Total spent</div><div class="v">' + U.money0(st.spend) + '</div></div><div class="stat-box"><div class="l">Average order</div><div class="v">' + U.money0(st.avg) + '</div></div><div class="stat-box"><div class="l">Last order</div><div class="v small">' + (st.last ? U.relTime(st.last) : '—') + '</div></div></div>' +
        '<div class="label mb-8">Favourite products</div>' + (st.fav.length ? '<div class="flex flex-wrap gap-4 mb-16">' + st.fav.map(f => '<span class="badge b-gold">' + I('star') + U.esc(f.name) + ' ×' + f.qty + '</span>').join('') + '</div>' : '<p class="muted small mb-16">No orders yet.</p>') +
        '<div class="field mb-16"><label for="cNotes">Notes</label><textarea id="cNotes" rows="2" placeholder="Preferences, allergies, birthdays…">' + U.esc(c.notes || '') + '</textarea><div class="flex" style="justify-content:flex-end"><button class="btn btn-sm btn-soft" id="cSaveNotes">' + I('check') + 'Save notes</button></div></div>' +
        '<h4 class="mb-8">Order history</h4>' + (orders.length ? '<div class="table-wrap"><table class="table compact"><thead><tr><th>Order</th><th>Date</th><th>Type</th><th>Items</th><th class="text-right">Total</th><th>Status</th></tr></thead><tbody>' +
          orders.slice(0, 60).map(o => '<tr class="clickable" data-oid="' + o.id + '"><td class="semibold">' + U.esc(o.orderNo) + '</td><td class="small">' + U.fmtDateTime(o.createdAt) + '</td><td>' + S.typeBadge(o.type) + '</td><td class="small">' + U.esc(o.items.map(i => i.qty + '× ' + i.name).join(', ')).slice(0, 80) + '</td><td class="text-right num">' + U.money0(S.totals(o).grand) + '</td><td>' + S.statusBadge(o.status) + '</td></tr>').join('') + '</tbody></table></div>' : UI.empty('orders', 'No orders yet'))
      );
      ctx.el.querySelector('.modal-foot').innerHTML = (S.can('customer.delete') ? '<button class="btn btn-danger left" data-a="del">' + I('trash') + 'Delete</button>' : '') + (S.can('customer.edit') ? '<button class="btn btn-ghost" data-a="edit">' + I('edit') + 'Edit</button>' : '') + (S.can('order.create') ? '<button class="btn btn-primary" data-a="order">' + I('plus') + 'New order</button>' : '');
    }
    m.el.addEventListener('click', async e => {
      const c = DB.customer(id); if (!c) return;
      const o = e.target.closest('[data-oid]'); if (o) { Views.orders.openDetail(o.dataset.oid); return; }
      if (e.target.closest('#cSaveNotes')) { if (!S.guard('customer.edit')) return; const v = m.el.querySelector('#cNotes').value.trim(); DB.update(s => { s.customers.find(x => x.id === id).notes = v; }); UI.toast('Notes saved'); return; }
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'edit') customerForm(c);
      if (a.dataset.a === 'order') {
        Views.pos.startForCustomer(c);
        m.close(); App.go('#/pos');
      }
      if (a.dataset.a === 'del') {
        const ok = await UI.confirm({ title: 'Delete ' + c.name + '?', message: 'Their past orders remain in reports but will no longer be linked to a profile.', confirmText: 'Delete customer', danger: true });
        if (ok) { DB.update(s => { s.customers = s.customers.filter(x => x.id !== id); s.orders.forEach(o2 => { if (o2.customerId === id) o2.customerId = null; }); }); UI.toast('Customer deleted', 'warn'); }
      }
    });
  }

  Views.customers = {
    subtitle: 'Customer database, history and preferences',
    render(el, params) {
      const custs = DB.state.customers;
      const stats = {};
      custs.forEach(c => { stats[c.id] = S.customerStats(c.id); });
      const q = ui.q.toLowerCase();
      let list = custs.filter(c => !q || [c.name, c.phone, c.email, c.address].join(' ').toLowerCase().includes(q));
      list = ui.sort === 'name' ? U.sortBy(list, c => c.name.toLowerCase()) : ui.sort === 'orders' ? U.sortBy(list, c => stats[c.id].count, -1) : ui.sort === 'recent' ? U.sortBy(list, c => stats[c.id].last || '', -1) : U.sortBy(list, c => stats[c.id].spend, -1);
      const repeat = custs.filter(c => stats[c.id].count >= 2).length;
      const month = U.range('month');
      el.innerHTML =
        '<div class="page-head"><div><h2>Customers</h2><p>' + custs.length + ' customers · customers are also created automatically from takeaway & delivery orders</p></div><div class="page-actions">' +
        (S.can('customer.edit') ? '<button class="btn btn-primary" id="cAdd">' + I('plus') + 'Add customer</button>' : '') + '</div></div>' +
        '<div class="kpi-grid">' +
        UI.kpi({ label: 'Total customers', value: custs.length, sub: custs.filter(c => U.inRange(c.createdAt, month)).length + ' new this month', icon: 'users', cls: 'highlight' }) +
        UI.kpi({ label: 'Repeat customers', value: repeat, sub: custs.length ? Math.round(repeat / custs.length * 100) + '% of customers' : '—', icon: 'refresh', tone: 'gold' }) +
        UI.kpi({ label: 'Lifetime value (avg.)', value: U.money0(custs.length ? U.sum(custs, c => stats[c.id].spend) / custs.length : 0), sub: 'per customer', icon: 'rupee', tone: 'blue' }) +
        UI.kpi({ label: 'Top customer', value: '<span style="font-size:17px">' + U.esc(list.length && ui.sort === 'spend' && list[0] ? list[0].name : (U.sortBy(custs, c => stats[c.id].spend, -1)[0] || {}).name || '—') + '</span>', sub: 'by total spend', icon: 'star', tone: 'purple' }) +
        '</div>' +
        '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="cSearch" type="search" placeholder="Name, phone, email or address…" value="' + U.esc(ui.q) + '" /></div>' +
        '<select id="cSort" style="width:auto">' + [['spend', 'Sort: highest spend'], ['orders', 'Sort: most orders'], ['recent', 'Sort: most recent'], ['name', 'Sort: name A–Z']].map(([v, l]) => UI.opt(v, l, ui.sort)).join('') + '</select></div>' +
        '<div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Customer</th><th>Phone</th><th>Address</th><th class="text-right">Orders</th><th class="text-right">Total spent</th><th>Favourite</th><th>Last order</th><th></th></tr></thead><tbody>' +
          list.map(c => { const s = stats[c.id]; return '<tr class="clickable" data-cid="' + c.id + '"><td><div class="flex">' + UI.avatar(c.name) + '<div><div class="semibold">' + U.esc(c.name) + '</div>' + (c.notes ? '<div class="row-sub truncate" style="max-width:220px">' + U.esc(c.notes) + '</div>' : '') + '</div></div></td><td class="nowrap">' + U.esc(c.phone) + '</td><td class="small truncate" style="max-width:220px">' + U.esc(c.address || '—') + '</td>' +
            '<td class="text-right num">' + s.count + '</td><td class="text-right num bold">' + U.money0(s.spend) + '</td><td class="small">' + U.esc(s.fav[0] ? s.fav[0].name : '—') + '</td><td class="small">' + (s.last ? U.relTime(s.last) : '—') + '</td><td><div class="actions"><button class="btn btn-sm btn-soft" data-view="' + c.id + '">' + I('eye') + 'View</button></div></td></tr>'; }).join('') +
          '</tbody></table></div>' : UI.empty('users', 'No customers found', 'Try another search, or add a customer.')) + '</div>';
      el.querySelector('#cSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
      el.querySelector('#cSort').addEventListener('change', e => { ui.sort = e.target.value; App.render(true); });
      const add = el.querySelector('#cAdd'); if (add) add.addEventListener('click', () => customerForm(null));
      el.querySelectorAll('[data-cid]').forEach(r => r.addEventListener('click', () => openCustomer(r.dataset.cid)));
      if (params.id && params._opened !== params.id && DB.customer(params.id)) { params._opened = params.id; setTimeout(() => openCustomer(params.id), 50); }
    },
    open: openCustomer
  };
})();
