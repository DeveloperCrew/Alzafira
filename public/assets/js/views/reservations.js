/* Table reservations with conflict detection */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { date: null, status: 'active', view: 'day' };

  function resForm(r) {
    if (!S.guard('reservation.edit')) return;
    const isNew = !r;
    const now = new Date();
    const defTime = U.timeHM(new Date(Math.ceil(U.addMinutes(now, 60).getTime() / 1800000) * 1800000));
    r = r || { customerName: '', phone: '', customerId: null, date: ui.date || U.dayKey(now), time: defTime, guests: 2, tableId: '', duration: 90, requests: '', status: 'confirmed' };
    const tableOpts = (date, time, dur, guests) => {
      const probe = { date, time, duration: dur };
      return '<option value="">Assign later</option>' + DB.state.tables.map(t => {
        const c = S.reservationConflict({ ...probe, tableId: t.id }, r.id);
        const small = guests > t.capacity;
        return '<option value="' + t.id + '"' + (r.tableId === t.id ? ' selected' : '') + (c ? ' disabled' : '') + '>' + U.esc(t.number) + ' · ' + t.capacity + ' seats · ' + U.esc(t.zone) + (c ? ' — booked ' + U.fmtHM(c.time) : small ? ' — too small' : '') + '</option>';
      }).join('');
    };
    UI.modal({
      title: isNew ? 'New reservation' : 'Edit reservation',
      body: '<form id="rsForm" class="form-grid" onsubmit="return false">' +
        '<div class="field"><label>Phone <span class="req">*</span></label><input name="phone" type="tel" list="rsCust" required value="' + U.esc(r.phone) + '" /><datalist id="rsCust">' + DB.state.customers.map(c => '<option value="' + U.esc(c.phone) + '">' + U.esc(c.name) + '</option>').join('') + '</datalist></div>' +
        '<div class="field"><label>Customer name <span class="req">*</span></label><input name="customerName" type="text" required value="' + U.esc(r.customerName) + '" /></div>' +
        '<div class="field"><label>Date <span class="req">*</span></label><input name="date" type="date" required min="' + U.dayKey(isNew ? now : U.addDays(now, -365)) + '" value="' + r.date + '" /></div>' +
        '<div class="field"><label>Time <span class="req">*</span></label><input name="time" type="time" required step="900" value="' + r.time + '" /></div>' +
        '<div class="field"><label>Guests <span class="req">*</span></label><input name="guests" type="number" min="1" max="40" required value="' + r.guests + '" /></div>' +
        '<div class="field"><label>Duration</label><select name="duration">' + [[60, '1 hour'], [90, '1.5 hours'], [120, '2 hours'], [180, '3 hours']].map(([v, l]) => UI.opt(v, l, r.duration)).join('') + '</select></div>' +
        '<div class="field full"><label>Table</label><select name="tableId" id="rsTable">' + tableOpts(r.date, r.time, r.duration, r.guests) + '</select><span class="hint" id="rsHint">Tables already booked for an overlapping time are disabled.</span></div>' +
        '<div class="field full"><label>Special requests</label><textarea name="requests" rows="2" placeholder="e.g. birthday, high chair, window seat">' + U.esc(r.requests || '') + '</textarea></div>' +
        '<div class="field"><label>Status</label><select name="status">' + UI.options(Object.keys(S.RES_STATUS).map(k => ({ id: k, name: S.RES_STATUS[k].label })), r.status) + '</select></div></form>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: isNew ? 'Create reservation' : 'Save', cls: 'btn-primary', onClick: ctx => {
        const f = ctx.q('#rsForm');
        const ok = U.validate(f, {
          time: (v, d) => { if (isNew && d.date === U.dayKey(new Date()) && U.minutesOf(v) < new Date().getHours() * 60 + new Date().getMinutes() - 15) return 'Time is in the past'; return ''; },
          tableId: (v, d) => { if (!v) return ''; const t = DB.table(v); if (Number(d.guests) > t.capacity) return t.number + ' seats only ' + t.capacity + ' guests'; const c = S.reservationConflict({ ...d, tableId: v }, r.id); return c ? 'Conflicts with ' + c.customerName + ' at ' + U.fmtHM(c.time) : ''; }
        });
        if (!ok) return;
        const d = U.formData(f);
        const digits = String(d.phone).replace(/\D/g, '');
        const cust = DB.state.customers.find(c => c.phone.replace(/\D/g, '') === digits);
        const rec = { customerName: d.customerName, phone: d.phone, customerId: cust ? cust.id : null, date: d.date, time: d.time, guests: Number(d.guests), duration: Number(d.duration), tableId: d.tableId || null, requests: d.requests, status: d.status };
        DB.update(s => {
          if (isNew) {
            s.reservations.push({ id: U.uid('res'), createdAt: new Date().toISOString(), ...rec });
            S._notify(s, 'reservation', 'New reservation', rec.customerName + ' · ' + rec.guests + ' guests · ' + U.fmtDate(U.parseDay(rec.date)) + ' ' + U.fmtHM(rec.time) + (rec.tableId ? ' · ' + S.tableLabel(rec.tableId) : ''), '#/reservations');
          } else {
            const x = s.reservations.find(y => y.id === r.id);
            if (x.tableId && x.tableId !== rec.tableId) { const t = s.tables.find(y => y.id === x.tableId); if (t && t.reservationId === x.id && t.status === 'reserved') { t.status = 'available'; t.reservationId = null; } }
            Object.assign(x, rec);
          }
        });
        ctx.close(); UI.toast(isNew ? 'Reservation created for ' + rec.customerName : 'Reservation updated');
        setTimeout(() => S.housekeeping(), 100);
      } }],
      onMount: ctx => {
        const f = ctx.q('#rsForm');
        const refresh = () => { const d = U.formData(f); const cur = ctx.q('#rsTable').value; r.tableId = cur; ctx.q('#rsTable').innerHTML = tableOpts(d.date, d.time, Number(d.duration), Number(d.guests)); const sel = ctx.q('#rsTable'); if (sel.selectedOptions[0] && sel.selectedOptions[0].disabled) sel.value = ''; };
        ['date', 'time', 'duration', 'guests'].forEach(n => f.querySelector('[name=' + n + ']').addEventListener('change', refresh));
        f.querySelector('[name=phone]').addEventListener('input', e => {
          const digits = e.target.value.replace(/\D/g, '');
          const c = digits.length >= 8 && DB.state.customers.find(x => x.phone.replace(/\D/g, '') === digits);
          if (c && !f.querySelector('[name=customerName]').value) { f.querySelector('[name=customerName]').value = c.name; UI.toast('Customer found: ' + c.name, 'info', 1500); }
        });
      }
    });
  }

  async function setStatus(id, status) {
    if (!S.guard('reservation.edit')) return;
    const r = DB.find('reservations', id);
    if (status === 'seated') {
      if (!r.tableId) { UI.toast('Assign a table before seating the guests', 'warn'); resForm(r); return; }
      const t = DB.table(r.tableId);
      if (!['available', 'reserved'].includes(t.status) || (t.status === 'reserved' && t.reservationId && t.reservationId !== r.id)) { UI.toast('Table ' + t.number + ' is currently ' + t.status + '. Edit the reservation to pick another table.', 'warn'); return; }
      DB.update(s => {
        const tb = s.tables.find(x => x.id === r.tableId), rr = s.reservations.find(x => x.id === id);
        tb.status = 'occupied'; tb.occupiedAt = new Date().toISOString(); tb.guests = r.guests; tb.reservationId = id; tb.orderId = null;
        rr.status = 'seated';
      });
      UI.toast(r.customerName + ' seated at ' + S.tableLabel(r.tableId));
      return;
    }
    if (status === 'cancelled') {
      const ok = await UI.confirm({ title: 'Cancel reservation?', message: 'Cancel the booking for <b>' + U.esc(r.customerName) + '</b> on ' + U.fmtDate(U.parseDay(r.date)) + ' at ' + U.fmtHM(r.time) + '?', confirmText: 'Cancel reservation', cancelText: 'Keep', danger: true });
      if (!ok) return;
    }
    DB.update(s => {
      const rr = s.reservations.find(x => x.id === id); rr.status = status;
      if (['cancelled', 'completed'].includes(status)) { const t = s.tables.find(x => x.reservationId === id && x.status === 'reserved'); if (t) { t.status = 'available'; t.reservationId = null; } }
    });
    UI.toast('Reservation ' + S.RES_STATUS[status].label.toLowerCase());
    setTimeout(() => S.housekeeping(), 100);
  }

  Views.reservations = {
    subtitle: 'Bookings, table assignment and seating',
    render(el) {
      const today = U.dayKey(new Date());
      ui.date = ui.date || today;
      const all = DB.state.reservations;
      let list = ui.view === 'day' ? all.filter(r => r.date === ui.date) : all.filter(r => r.date >= today);
      if (ui.status === 'active') list = list.filter(r => ['pending', 'confirmed', 'seated'].includes(r.status));
      else if (ui.status !== 'all') list = list.filter(r => r.status === ui.status);
      list = U.sortBy(list, r => r.date + r.time);
      const todays = all.filter(r => r.date === today && r.status !== 'cancelled');
      const canEdit = S.can('reservation.edit');
      const act = (r, st, label, cls = 'btn-ghost', icon = '') => '<button class="btn btn-sm ' + cls + '" data-st="' + st + '" data-id="' + r.id + '">' + (icon ? I(icon) : '') + label + '</button>';
      el.innerHTML =
        '<div class="page-head"><div><h2>Reservations</h2><p>' + todays.length + ' bookings today · ' + U.sum(todays, r => r.guests) + ' guests expected · ' + all.filter(r => r.status === 'pending').length + ' awaiting confirmation</p></div><div class="page-actions">' +
        (canEdit ? '<button class="btn btn-primary" id="rsAdd">' + I('plus') + 'New reservation</button>' : '') + '</div></div>' +
        '<div class="toolbar">' + UI.seg('rview', [['day', 'Day view', 'calendar'], ['upcoming', 'All upcoming', 'menu']], ui.view) +
        (ui.view === 'day' ? '<div class="flex"><button class="icon-btn sm" id="rsPrev" aria-label="Previous day">' + I('chevronLeft') + '</button><input type="date" id="rsDate" value="' + ui.date + '" style="width:160px" /><button class="icon-btn sm" id="rsNext" aria-label="Next day">' + I('chevronRight') + '</button>' + (ui.date !== today ? '<button class="btn btn-sm btn-ghost" id="rsToday">Today</button>' : '') + '</div>' : '') +
        '<select id="rsStatus" style="width:auto">' + [['active', 'Active (pending, confirmed, seated)'], ['all', 'All statuses']].concat(Object.keys(S.RES_STATUS).map(k => [k, S.RES_STATUS[k].label])).map(([v, l]) => UI.opt(v, l, ui.status)).join('') + '</select></div>' +
        (list.length ? '<div class="col gap-12">' + list.map(r => {
          const t = r.tableId ? DB.table(r.tableId) : null;
          return '<div class="res-slot"><div class="res-time"><strong>' + U.fmtHM(r.time).replace(/ ?(am|pm)/i, '') + '</strong><span>' + (U.minutesOf(r.time) >= 720 ? 'PM' : 'AM') + '</span></div>' +
            '<div class="grow"><div class="flex flex-wrap gap-4"><b>' + U.esc(r.customerName) + '</b>' + S.badge(S.RES_STATUS, r.status) + (ui.view !== 'day' ? '<span class="badge b-gray">' + U.fmtDate(U.parseDay(r.date)) + '</span>' : '') + '</div>' +
            '<div class="small text-2 mt-4">' + I('users') + ' ' + r.guests + ' guests · ' + I('tables') + ' ' + (t ? U.esc(t.number) + ' (' + t.capacity + ' seats, ' + U.esc(t.zone) + ')' : '<span class="warn-text">No table assigned</span>') + ' · ' + I('phone') + ' ' + U.esc(r.phone) + ' · ' + r.duration + ' min</div>' +
            (r.requests ? '<div class="small mt-4 warn-text">“' + U.esc(r.requests) + '”</div>' : '') + '</div>' +
            (canEdit ? '<div class="btn-group" style="justify-content:flex-end">' +
              (r.status === 'pending' ? act(r, 'confirmed', 'Confirm', 'btn-soft', 'check') : '') +
              (['pending', 'confirmed'].includes(r.status) ? act(r, 'seated', 'Seat', 'btn-primary', 'users') : '') +
              (r.status === 'seated' ? (t && t.orderId ? '<a class="btn btn-sm btn-soft" href="#/pos?table=' + t.id + '">' + I('plus') + 'Add items</a>' : (t ? '<a class="btn btn-sm btn-primary" href="#/pos?table=' + t.id + '">' + I('plus') + 'Take order</a>' : '')) + act(r, 'completed', 'Complete', 'btn-ghost', 'checkCircle') : '') +
              (['pending', 'confirmed'].includes(r.status) ? act(r, 'cancelled', 'Cancel', 'btn-danger', 'x') : '') +
              '<button class="icon-btn sm" data-edit="' + r.id + '" title="Edit">' + I('edit') + '</button></div>' : '') + '</div>';
        }).join('') + '</div>' : '<div class="card">' + UI.empty('calendar', 'No reservations', ui.view === 'day' ? 'Nothing booked for ' + U.fmtDate(U.parseDay(ui.date)) + ' with this filter.' : 'No upcoming reservations.', canEdit ? '<button class="btn btn-primary" data-new>' + I('plus') + 'New reservation</button>' : '') + '</div>');

      UI.bindSeg(el, 'rview', v => { ui.view = v; App.render(true); });
      const d = el.querySelector('#rsDate'); if (d) d.addEventListener('change', e => { ui.date = e.target.value || today; App.render(true); });
      const shift = n => { ui.date = U.dayKey(U.addDays(U.parseDay(ui.date), n)); App.render(true); };
      const p = el.querySelector('#rsPrev'); if (p) p.addEventListener('click', () => shift(-1));
      const n = el.querySelector('#rsNext'); if (n) n.addEventListener('click', () => shift(1));
      const td = el.querySelector('#rsToday'); if (td) td.addEventListener('click', () => { ui.date = today; App.render(true); });
      el.querySelector('#rsStatus').addEventListener('change', e => { ui.status = e.target.value; App.render(true); });
      const add = el.querySelector('#rsAdd'); if (add) add.addEventListener('click', () => resForm(null));
      el.addEventListener('click', e => {
        const s = e.target.closest('[data-st]'); if (s) setStatus(s.dataset.id, s.dataset.st);
        const ed = e.target.closest('[data-edit]'); if (ed) resForm(DB.find('reservations', ed.dataset.edit));
        if (e.target.closest('[data-new]')) resForm(null);
      });
    }
  };
})();
