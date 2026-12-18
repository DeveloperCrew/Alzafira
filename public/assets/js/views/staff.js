/* Staff management: employees, attendance, shifts, roles & permissions */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { tab: 'employees', q: '', role: 'all', date: null };
  const ROLE_CLS = { Admin: 'b-dark', Manager: 'b-purple', Cashier: 'b-blue', 'Kitchen Staff': 'b-gold', Waiter: 'b-green', 'Inventory Manager': 'b-teal' };
  const ATT = [['present', 'Present'], ['absent', 'Absent'], ['leave', 'Leave'], ['half', 'Half-day']];

  function staffForm(st) {
    if (!S.guard('staff.edit')) return;
    const isNew = !st;
    st = st || { name: '', role: 'Waiter', phone: '', email: '', pin: '', shift: DB.state.shifts[0] ? DB.state.shifts[0].id : '', salary: 0, active: true, joinedAt: U.dayKey(new Date()) };
    UI.modal({
      title: isNew ? 'Add employee' : 'Edit ' + st.name,
      body: '<form id="stfForm" class="form-grid" onsubmit="return false">' +
        '<div class="field"><label>Full name <span class="req">*</span></label><input name="name" type="text" required value="' + U.esc(st.name) + '" /></div>' +
        '<div class="field"><label>Role <span class="req">*</span></label><select name="role" required>' + UI.options(S.ROLES, st.role) + '</select></div>' +
        '<div class="field"><label>Phone <span class="req">*</span></label><input name="phone" type="tel" required value="' + U.esc(st.phone) + '" /></div>' +
        '<div class="field"><label>Email</label><input name="email" type="email" value="' + U.esc(st.email || '') + '" /></div>' +
        '<div class="field"><label>Login PIN (4 digits) <span class="req">*</span></label><input name="pin" type="text" inputmode="numeric" maxlength="4" required value="' + U.esc(st.pin) + '" /><span class="hint">Used to switch user in this demo.</span></div>' +
        '<div class="field"><label>Shift</label><select name="shift">' + DB.state.shifts.map(s => UI.opt(s.id, s.name + ' (' + s.start + '–' + s.end + ')', st.shift)).join('') + '</select></div>' +
        '<div class="field"><label>Monthly salary (' + U.currency() + ')</label><input name="salary" type="number" min="0" step="100" value="' + (st.salary || 0) + '" /></div>' +
        '<div class="field"><label>Joined on</label><input name="joinedAt" type="date" value="' + U.esc(st.joinedAt || '') + '" /></div>' +
        '<div class="field full">' + UI.switch('active', st.active, 'Active employee (can sign in)') + '</div></form>',
      actions: [
        ...(!isNew ? [{ label: 'Delete', cls: 'btn-danger left', icon: 'trash', onClick: async ctx => {
          if (st.id === S.userId()) { UI.toast('You cannot delete yourself', 'warn'); return; }
          if (st.role === 'Admin' && DB.state.staff.filter(x => x.role === 'Admin' && x.active).length <= 1) { UI.toast('At least one active admin is required', 'warn'); return; }
          const ok = await UI.confirm({ title: 'Delete ' + st.name + '?', message: 'Their past orders and attendance stay in reports.', confirmText: 'Delete', danger: true });
          if (!ok) return;
          DB.update(s => { s.staff = s.staff.filter(x => x.id !== st.id); });
          ctx.close(); UI.toast('Employee deleted', 'warn');
        } }] : []),
        { label: 'Cancel', cls: 'btn-ghost' },
        { label: isNew ? 'Add employee' : 'Save', cls: 'btn-primary', onClick: ctx => {
          const f = ctx.q('#stfForm');
          if (!U.validate(f, {
            pin: v => !/^\d{4}$/.test(v) ? 'PIN must be exactly 4 digits' : DB.state.staff.some(x => x.pin === v && x.id !== st.id) ? 'PIN already used by another employee' : ''
          })) return;
          const d = U.formData(f);
          if (!isNew && st.id === S.userId() && (!d.active || d.role !== st.role)) { UI.toast('You cannot deactivate or change the role of the signed-in user', 'warn'); return; }
          const admins = DB.state.staff.filter(x => x.role === 'Admin' && x.active && x.id !== st.id).length;
          if (!isNew && st.role === 'Admin' && (d.role !== 'Admin' || !d.active) && admins < 1) { UI.toast('At least one active admin is required', 'warn'); return; }
          DB.update(s => { if (isNew) s.staff.push({ id: U.uid('stf'), ...d }); else Object.assign(s.staff.find(x => x.id === st.id), d); });
          ctx.close(); UI.toast(isNew ? d.name + ' added' : 'Employee updated');
        } }
      ]
    });
  }

  function attFor(staffId, date) { return DB.state.attendance.find(a => a.staffId === staffId && a.date === date); }
  function setAtt(staffId, date, patch) {
    if (!S.guard('attendance.edit')) return;
    DB.update(s => {
      let a = s.attendance.find(x => x.staffId === staffId && x.date === date);
      if (!a) { a = { id: U.uid('att'), staffId, date, status: 'present', checkIn: '', checkOut: '' }; s.attendance.push(a); }
      Object.assign(a, patch);
      if (patch.status && patch.status !== 'present' && patch.status !== 'half') { a.checkIn = ''; a.checkOut = ''; }
    });
  }

  Views.staff = {
    subtitle: 'Employees, roles, shifts and attendance',
    render(el) {
      const staff = DB.state.staff;
      const today = U.dayKey(new Date());
      ui.date = ui.date || today;
      const todayAtt = staff.filter(s => s.active).map(s => attFor(s.id, today));
      const present = todayAtt.filter(a => a && ['present', 'half'].includes(a.status)).length;
      const canEdit = S.can('staff.edit');
      el.innerHTML =
        '<div class="page-head"><div><h2>Staff</h2><p>' + staff.filter(s => s.active).length + ' active employees · ' + present + ' on duty today</p></div><div class="page-actions">' +
        (canEdit ? '<button class="btn btn-primary" id="sfAdd">' + I('plus') + 'Add employee</button>' : '') + '</div></div>' +
        '<div class="tabs" id="sfTabs">' + [['employees', 'Employees'], ['attendance', 'Attendance'], ['shifts', 'Shifts'], ['roles', 'Roles & permissions']].map(([k, l]) => '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + l + '</button>').join('') + '</div><div id="sfBody"></div>';
      const body = el.querySelector('#sfBody');

      if (ui.tab === 'employees') {
        const q = ui.q.toLowerCase();
        const list = staff.filter(s => (ui.role === 'all' || s.role === ui.role) && (!q || [s.name, s.phone, s.email, s.role].join(' ').toLowerCase().includes(q)));
        body.innerHTML = '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="sfSearch" type="search" placeholder="Search staff…" value="' + U.esc(ui.q) + '" /></div><select id="sfRole" style="width:auto">' + UI.opt('all', 'All roles', ui.role) + S.ROLES.map(r => UI.opt(r, r, ui.role)).join('') + '</select></div>' +
          (list.length ? '<div class="role-grid">' + list.map(s => {
            const sh = DB.state.shifts.find(x => x.id === s.shift);
            const a = attFor(s.id, today);
            const orders = DB.state.orders.filter(o => o.createdBy === s.id && U.inRange(o.createdAt, U.range('month'))).length;
            return '<div class="card staff-card ' + (s.active ? '' : 'inactive') + '"><div class="flex">' + UI.avatar(s.name, 'lg') + '<div class="grow"><h4>' + U.esc(s.name) + (s.id === S.userId() ? ' <span class="badge b-gray">You</span>' : '') + '</h4><span class="badge ' + (ROLE_CLS[s.role] || 'b-gray') + '">' + U.esc(s.role) + '</span></div>' +
              (canEdit ? '<label class="switch" title="Active"><input type="checkbox" data-active="' + s.id + '"' + (s.active ? ' checked' : '') + ' /><span class="track"></span></label>' : '') + '</div>' +
              '<div class="small text-2 col" style="gap:3px"><span>' + I('phone') + ' ' + U.esc(s.phone) + '</span>' + (s.email ? '<span>' + I('inbox') + ' ' + U.esc(s.email) + '</span>' : '') + '<span>' + I('clock') + ' ' + (sh ? U.esc(sh.name) + ' shift · ' + sh.start + '–' + sh.end : 'No shift') + '</span></div>' +
              '<div class="flex between"><span class="small">Today: ' + (a ? '<span class="badge ' + { present: 'b-green', absent: 'b-red', leave: 'b-blue', half: 'b-gold' }[a.status] + '">' + ATT.find(x => x[0] === a.status)[1] + (a.checkIn ? ' · in ' + a.checkIn : '') + '</span>' : '<span class="badge b-gray">Not marked</span>') + '</span><span class="small muted">' + orders + ' orders this month</span></div>' +
              (canEdit ? '<div class="flex"><button class="btn btn-sm btn-soft grow" data-edit="' + s.id + '">' + I('edit') + 'Edit</button></div>' : '') + '</div>';
          }).join('') + '</div>' : '<div class="card">' + UI.empty('users', 'No employees found') + '</div>');
        body.querySelector('#sfSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
        body.querySelector('#sfRole').addEventListener('change', e => { ui.role = e.target.value; App.render(true); });
      } else if (ui.tab === 'attendance') {
        const date = ui.date;
        const active = staff.filter(s => s.active);
        const recs = active.map(s => attFor(s.id, date));
        const cnt = k => recs.filter(a => a && a.status === k).length;
        const days = []; for (let i = 6; i >= 0; i--) days.push(U.dayKey(U.addDays(new Date(), -i)));
        body.innerHTML = '<div class="toolbar"><label class="small bold">Date</label><input type="date" id="attDate" value="' + date + '" max="' + today + '" style="width:170px" />' +
          '<span class="badge b-green">' + cnt('present') + ' present</span><span class="badge b-gold">' + cnt('half') + ' half-day</span><span class="badge b-blue">' + cnt('leave') + ' leave</span><span class="badge b-red">' + cnt('absent') + ' absent</span><span class="badge b-gray">' + recs.filter(a => !a).length + ' not marked</span></div>' +
          '<div class="card mb-16"><div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>Shift</th><th>Status</th><th>Check-in</th><th>Check-out</th><th></th></tr></thead><tbody>' +
          active.map(s => {
            const a = attFor(s.id, date), sh = DB.state.shifts.find(x => x.id === s.shift);
            const working = a && ['present', 'half'].includes(a.status);
            return '<tr><td><div class="flex">' + UI.avatar(s.name) + '<div><div class="semibold">' + U.esc(s.name) + '</div><div class="row-sub">' + U.esc(s.role) + '</div></div></div></td><td class="small">' + (sh ? U.esc(sh.name) + '<div class="row-sub">' + sh.start + '–' + sh.end + '</div>' : '—') + '</td>' +
              '<td><div class="att-btns">' + ATT.map(([k, l]) => '<button type="button" data-att="' + k + '" data-sid="' + s.id + '" class="' + (a && a.status === k ? 'on-' + k : '') + '">' + l + '</button>').join('') + '</div></td>' +
              '<td><input type="time" class="input-sm" style="width:120px" data-in="' + s.id + '" value="' + U.esc(a ? a.checkIn : '') + '"' + (working ? '' : ' disabled') + ' aria-label="Check-in time" /></td>' +
              '<td><input type="time" class="input-sm" style="width:120px" data-out="' + s.id + '" value="' + U.esc(a ? a.checkOut : '') + '"' + (working ? '' : ' disabled') + ' aria-label="Check-out time" /></td>' +
              '<td>' + (date === today ? (!a ? '<button class="btn btn-sm btn-soft" data-checkin="' + s.id + '">' + I('play') + 'Check in now</button>' : working && !a.checkOut ? '<button class="btn btn-sm btn-ghost" data-checkout="' + s.id + '">' + I('logout') + 'Check out now</button>' : '') : '') + '</td></tr>';
          }).join('') + '</tbody></table></div></div>' +
          '<div class="card"><div class="card-head"><h3>Last 7 days</h3><span class="sub">P = present · H = half-day · L = leave · A = absent</span></div><div class="card-body tight"><div class="table-wrap"><table class="table compact"><thead><tr><th>Employee</th>' + days.map(d => '<th class="text-center">' + U.weekday(U.parseDay(d)) + '<br>' + U.parseDay(d).getDate() + '</th>').join('') + '<th class="text-right">Present</th></tr></thead><tbody>' +
          active.map(s => '<tr><td class="semibold">' + U.esc(s.name) + '</td>' + days.map(d => { const a = attFor(s.id, d); const map = { present: ['P', 'b-green'], half: ['H', 'b-gold'], leave: ['L', 'b-blue'], absent: ['A', 'b-red'] }; return '<td class="text-center">' + (a ? '<span class="badge ' + map[a.status][1] + '">' + map[a.status][0] + '</span>' : '<span class="muted">·</span>') + '</td>'; }).join('') +
            '<td class="text-right num bold">' + days.filter(d => { const a = attFor(s.id, d); return a && a.status === 'present'; }).length + '/7</td></tr>').join('') + '</tbody></table></div></div></div>';
        body.querySelector('#attDate').addEventListener('change', e => { ui.date = e.target.value || today; App.render(true); });
        body.addEventListener('click', e => {
          const b = e.target.closest('[data-att]');
          if (b) { const s = DB.staffById(b.dataset.sid), sh = DB.state.shifts.find(x => x.id === s.shift); const a = attFor(s.id, date); setAtt(s.id, date, { status: b.dataset.att, checkIn: ['present', 'half'].includes(b.dataset.att) ? (a && a.checkIn) || (sh ? sh.start : '') : '' }); UI.toast(s.name + ': ' + ATT.find(x => x[0] === b.dataset.att)[1], 'success', 1500); }
          const ci = e.target.closest('[data-checkin]'); if (ci) { setAtt(ci.dataset.checkin, date, { status: 'present', checkIn: U.timeHM(new Date()) }); UI.toast('Checked in at ' + U.fmtTime(new Date())); }
          const co = e.target.closest('[data-checkout]'); if (co) { setAtt(co.dataset.checkout, date, { checkOut: U.timeHM(new Date()) }); UI.toast('Checked out at ' + U.fmtTime(new Date())); }
        });
        body.addEventListener('change', e => {
          const i = e.target.dataset.in, o = e.target.dataset.out;
          if (i) setAtt(i, date, { checkIn: e.target.value });
          if (o) {
            const a = attFor(o, date);
            if (a && a.checkIn && e.target.value && e.target.value < a.checkIn) { UI.toast('Check-out cannot be before check-in', 'warn'); e.target.value = a.checkOut || ''; return; }
            setAtt(o, date, { checkOut: e.target.value });
          }
        });
      } else if (ui.tab === 'shifts') {
        const canE = S.can('staff.edit');
        body.innerHTML = '<div class="grid grid-3">' + DB.state.shifts.map(sh => {
          const members = staff.filter(s => s.shift === sh.id && s.active);
          return '<div class="card pad"><div class="flex between mb-12"><div><h3>' + U.esc(sh.name) + '</h3><div class="muted small">' + sh.start + ' – ' + sh.end + '</div></div>' + (canE ? '<button class="icon-btn sm" data-editshift="' + sh.id + '" title="Edit shift">' + I('edit') + '</button>' : '') + '</div>' +
            (members.length ? members.map(s => '<div class="list-item">' + UI.avatar(s.name) + '<div class="grow"><div class="semibold">' + U.esc(s.name) + '</div><div class="row-sub">' + U.esc(s.role) + '</div></div>' +
              (canE ? '<select class="input-sm" style="width:120px" data-reassign="' + s.id + '" aria-label="Move to shift">' + DB.state.shifts.map(x => UI.opt(x.id, x.name, s.shift)).join('') + '</select>' : '') + '</div>').join('') : '<p class="muted small">No staff assigned.</p>') + '</div>';
        }).join('') + (canE ? '<div class="card pad flex" style="justify-content:center;border-style:dashed;min-height:140px"><button class="btn btn-soft" id="addShift">' + I('plus') + 'Add shift</button></div>' : '') + '</div>';
        const shiftForm = sh => {
          const isNew = !sh; sh = sh || { name: '', start: '09:00', end: '17:00' };
          UI.modal({
            title: isNew ? 'Add shift' : 'Edit shift', size: 'sm',
            body: '<form id="shForm" class="form-grid" onsubmit="return false"><div class="field full"><label>Name <span class="req">*</span></label><input name="name" required type="text" value="' + U.esc(sh.name) + '" /></div><div class="field"><label>Start</label><input name="start" type="time" required value="' + sh.start + '" /></div><div class="field"><label>End</label><input name="end" type="time" required value="' + sh.end + '" /></div></form>',
            actions: [
              ...(!isNew ? [{ label: 'Delete', cls: 'btn-danger left', onClick: async ctx => { if (staff.some(s => s.shift === sh.id)) { UI.toast('Reassign staff on this shift first', 'warn'); return; } DB.update(s => { s.shifts = s.shifts.filter(x => x.id !== sh.id); }); ctx.close(); UI.toast('Shift deleted'); } }] : []),
              { label: 'Cancel', cls: 'btn-ghost' }, { label: 'Save', cls: 'btn-primary', onClick: ctx => { const f = ctx.q('#shForm'); if (!U.validate(f)) return; const d = U.formData(f); DB.update(s => { if (isNew) s.shifts.push({ id: U.uid('sh'), ...d }); else Object.assign(s.shifts.find(x => x.id === sh.id), d); }); ctx.close(); UI.toast('Shift saved'); } }]
          });
        };
        body.addEventListener('click', e => { const b = e.target.closest('[data-editshift]'); if (b) shiftForm(DB.state.shifts.find(x => x.id === b.dataset.editshift)); if (e.target.closest('#addShift')) shiftForm(null); });
        body.addEventListener('change', e => { const r = e.target.dataset.reassign; if (r) { DB.update(s => { s.staff.find(x => x.id === r).shift = e.target.value; }); UI.toast('Shift updated'); } });
      } else {
        const mods = [['dashboard', 'Dashboard'], ['pos', 'POS'], ['orders', 'Orders'], ['kitchen', 'Kitchen'], ['tables', 'Tables'], ['reservations', 'Reservations'], ['billing', 'Billing'], ['menu', 'Menu'], ['inventory', 'Inventory'], ['suppliers', 'Suppliers'], ['customers', 'Customers'], ['staff', 'Staff'], ['expenses', 'Expenses'], ['reports', 'Reports'], ['settings', 'Settings']];
        const acts = [['order.cancel', 'Cancel orders'], ['order.discount', 'Apply discounts'], ['payment.record', 'Record payments'], ['payment.refund', 'Issue refunds'], ['table.close', 'Close tables'], ['menu.edit', 'Edit menu'], ['menu.delete', 'Delete products'], ['inventory.edit', 'Edit stock'], ['inventory.wastage', 'Record wastage'], ['supplier.pay', 'Pay suppliers'], ['expense.edit', 'Manage expenses'], ['staff.edit', 'Manage staff'], ['settings.edit', 'Edit settings'], ['data.reset', 'Reset demo data']];
        const yes = '<span class="perm-yes">' + I('check') + '</span>', no = '<span class="perm-no">' + I('minus') + '</span>';
        const tbl = (title, rows, fn) => '<div class="card mb-16"><div class="card-head"><h3>' + title + '</h3></div><div class="card-body tight"><div class="table-wrap"><table class="table compact perm-table"><thead><tr><th></th>' + S.ROLES.map(r => '<th>' + U.esc(r) + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map(([k, l]) => '<tr><td class="semibold">' + l + '</td>' + S.ROLES.map(r => '<td>' + (fn(k).includes(r) ? yes : no) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div></div>';
        body.innerHTML = '<div class="alert info mb-16">' + I('shield') + '<div>Navigation and actions are filtered by role. Use the user menu (top right) to switch between demo users and see each role’s view. In production these checks must also be enforced on the server.</div></div>' +
          tbl('Module access', mods, k => S.MODULE_ACCESS[k]) + tbl('Sensitive actions', acts, k => S.rolesFor(k));
      }

      el.querySelector('#sfTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; App.render(true); } });
      const add = el.querySelector('#sfAdd'); if (add) add.addEventListener('click', () => staffForm(null));
      if (ui.tab === 'employees') {
        body.addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) staffForm(DB.staffById(b.dataset.edit)); });
        body.addEventListener('change', e => {
          const id = e.target.dataset.active; if (!id) return;
          const s = DB.staffById(id);
          if (id === S.userId() && !e.target.checked) { e.target.checked = true; UI.toast('You cannot deactivate yourself', 'warn'); return; }
          if (s.role === 'Admin' && !e.target.checked && DB.state.staff.filter(x => x.role === 'Admin' && x.active).length <= 1) { e.target.checked = true; UI.toast('At least one active admin is required', 'warn'); return; }
          DB.update(st => { st.staff.find(x => x.id === id).active = e.target.checked; });
          UI.toast(s.name + (e.target.checked ? ' activated' : ' deactivated'));
        });
      }
    }
  };
})();
