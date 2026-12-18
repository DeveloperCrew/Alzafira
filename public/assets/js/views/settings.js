/* Settings: profile, billing & tax, numbering, inventory policy, tables, payment methods, categories, data */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { s: 'profile' };
  const SECTIONS = [['profile', 'Restaurant profile', 'store'], ['billing', 'Billing & tax', 'receipt'], ['numbering', 'Order numbering', 'hash'], ['inventory', 'Inventory & kitchen', 'package'], ['tables', 'Tables', 'tables'], ['payments', 'Payment methods', 'wallet'], ['categories', 'Menu categories', 'layers'], ['data', 'Data & demo', 'database']];

  function saveSettings(patch, msg = 'Settings saved') {
    if (!S.guard('settings.edit')) return false;
    DB.update(s => { Object.assign(s.settings, patch); });
    UI.toast(msg);
    return true;
  }

  function tableForm(t) {
    if (!S.guard('settings.edit')) return;
    const isNew = !t;
    const zones = [...new Set(DB.state.tables.map(x => x.zone))];
    t = t || { number: 'T' + (DB.state.tables.length + 1), capacity: 4, zone: zones[0] || 'Main Hall' };
    UI.modal({
      title: isNew ? 'Add table' : 'Edit table ' + t.number, size: 'sm',
      body: '<form id="tbForm" class="form-grid" onsubmit="return false"><div class="field"><label>Table number / name <span class="req">*</span></label><input name="number" type="text" required maxlength="10" value="' + U.esc(t.number) + '" /></div>' +
        '<div class="field"><label>Seats <span class="req">*</span></label><input name="capacity" type="number" min="1" max="20" required value="' + t.capacity + '" /></div>' +
        '<div class="field full"><label>Zone / area <span class="req">*</span></label><input name="zone" type="text" list="zoneList" required value="' + U.esc(t.zone) + '" /><datalist id="zoneList">' + zones.map(z => '<option value="' + U.esc(z) + '">').join('') + '</datalist></div></form>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: isNew ? 'Add table' : 'Save', cls: 'btn-primary', onClick: ctx => {
        const f = ctx.q('#tbForm');
        if (!U.validate(f, { number: v => DB.state.tables.some(x => x.number.toLowerCase() === v.toLowerCase() && x.id !== t.id) ? 'Table number already exists' : '' })) return;
        const d = U.formData(f);
        DB.update(s => {
          if (isNew) s.tables.push({ id: U.uid('t'), number: d.number, capacity: Number(d.capacity), zone: d.zone, status: 'available', orderId: null, occupiedAt: null, mergedInto: null, reservationId: null, guests: 0 });
          else Object.assign(s.tables.find(x => x.id === t.id), { number: d.number, capacity: Number(d.capacity), zone: d.zone });
        });
        ctx.close(); UI.toast(isNew ? 'Table ' + d.number + ' added' : 'Table updated');
      } }]
    });
  }

  function section(key) {
    const st = DB.state.settings;
    const ro = !S.can('settings.edit');
    const dis = ro ? ' disabled' : '';
    const saveBtn = id => ro ? '' : '<div class="flex mt-16" style="justify-content:flex-end"><button class="btn btn-primary" id="' + id + '">' + I('check') + 'Save changes</button></div>';
    switch (key) {
      case 'profile':
        return '<h3 class="mb-12">Restaurant profile</h3><form id="fProfile" class="form-grid" onsubmit="return false">' +
          '<div class="field full"><label>Logo</label><div class="img-upload"><img id="logoPrev" src="' + (st.logo || '/assets/images/al-zafira-logo.png') + '" alt="" style="width:84px;height:84px;object-fit:contain;padding:6px;background:#fff" /><div class="col">' + (ro ? '' : '<label class="btn btn-ghost btn-sm" style="cursor:pointer">' + I('upload') + 'Upload logo<input type="file" id="logoFile" accept="image/*" hidden /></label>' + (st.logo ? '<button type="button" class="btn btn-sm btn-ghost" id="logoReset">' + I('refresh') + 'Use default logo</button>' : '')) + '<span class="hint">Shown in the sidebar and on receipts. Square images work best.</span></div></div></div>' +
          '<div class="field"><label>Restaurant name <span class="req">*</span></label><input name="name" type="text" required value="' + U.esc(st.name) + '"' + dis + ' /></div>' +
          '<div class="field"><label>Tagline</label><input name="tagline" type="text" value="' + U.esc(st.tagline || '') + '"' + dis + ' /></div>' +
          '<div class="field full"><label>Address <span class="req">*</span></label><input name="address" type="text" required value="' + U.esc(st.address) + '"' + dis + ' /></div>' +
          '<div class="field"><label>Phone <span class="req">*</span></label><input name="phone" type="tel" required value="' + U.esc(st.phone) + '"' + dis + ' /></div>' +
          '<div class="field"><label>Email</label><input name="email" type="email" value="' + U.esc(st.email || '') + '"' + dis + ' /></div>' +
          '<div class="field"><label>GSTIN</label><input name="gstin" type="text" value="' + U.esc(st.gstin || '') + '"' + dis + ' /></div></form>' + saveBtn('sProfile');
      case 'billing':
        return '<h3 class="mb-12">Billing & tax</h3><form id="fBilling" class="form-grid" onsubmit="return false">' +
          '<div class="field"><label>Currency symbol <span class="req">*</span></label><select name="currency"' + dis + '>' + UI.options(['₹', '$', '€', '£', 'AED ', '₺'], st.currency) + '</select></div>' +
          '<div class="field"><label>GST / tax rate (%) <span class="req">*</span></label><input name="taxRate" type="number" min="0" max="40" step="0.5" required value="' + st.taxRate + '"' + dis + ' /><span class="hint">Split equally into CGST and SGST on receipts. Applies to new orders.</span></div>' +
          '<div class="field"><label>Service charge for dine-in (%)</label><input name="serviceCharge" type="number" min="0" max="20" step="0.5" value="' + st.serviceCharge + '"' + dis + ' /></div>' +
          '<div class="field"><label>Default delivery charge (' + U.currency() + ')</label><input name="deliveryCharge" type="number" min="0" step="1" value="' + st.deliveryCharge + '"' + dis + ' /></div>' +
          '<div class="field"><label>Free delivery above (' + U.currency() + ')</label><input name="freeDeliveryAbove" type="number" min="0" step="1" value="' + st.freeDeliveryAbove + '"' + dis + ' /><span class="hint">0 = never free.</span></div>' +
          '<div class="field full"><label>Receipt footer</label><textarea name="receiptFooter" rows="2"' + dis + '>' + U.esc(st.receiptFooter || '') + '</textarea></div></form>' + saveBtn('sBilling');
      case 'numbering':
        return '<h3 class="mb-12">Order & invoice numbering</h3><form id="fNum" class="form-grid" onsubmit="return false">' +
          '<div class="field"><label>Order number prefix <span class="req">*</span></label><input name="orderPrefix" type="text" maxlength="6" required value="' + U.esc(st.orderPrefix) + '"' + dis + ' /></div>' +
          '<div class="field"><label>Invoice prefix <span class="req">*</span></label><input name="invoicePrefix" type="text" maxlength="6" required value="' + U.esc(st.invoicePrefix) + '"' + dis + ' /></div>' +
          '<div class="field"><label>Sequence digits</label><select name="seqPadding"' + dis + '>' + UI.options(['3', '4', '5', '6'], String(st.seqPadding)) + '</select></div>' +
          '<div class="field" style="justify-content:flex-end">' + UI.switch('includeDate', st.includeDate, 'Include date (YYMMDD) in order numbers') + '</div>' +
          '<div class="field full"><label>Preview</label><div class="stat-box flex gap-16"><span>Next order: <b id="numPrev">' + S.formatOrderNo(DB.state.counters.order + 1) + '</b></span><span>Next invoice: <b id="invPrev">' + S.formatInvoiceNo(DB.state.counters.invoice + 1) + '</b></span></div></div></form>' + saveBtn('sNum');
      case 'inventory':
        return '<h3 class="mb-12">Inventory & kitchen</h3><form id="fInv" class="col gap-12" onsubmit="return false">' +
          '<div class="label">Stock policy when an order needs more ingredients than available</div>' +
          '<label class="option ' + (st.stockPolicy === 'warn' ? 'selected' : '') + '"><input type="radio" name="stockPolicy" value="warn"' + (st.stockPolicy === 'warn' ? ' checked' : '') + dis + ' /><div class="grow"><div>Warn and allow</div><div class="small muted" style="font-weight:500">Staff see a warning listing the shortages and can confirm. Stock may go negative and is flagged in red.</div></div></label>' +
          '<label class="option ' + (st.stockPolicy === 'block' ? 'selected' : '') + '"><input type="radio" name="stockPolicy" value="block"' + (st.stockPolicy === 'block' ? ' checked' : '') + dis + ' /><div class="grow"><div>Block the order</div><div class="small muted" style="font-weight:500">Orders that would make stock negative cannot be sent. Affected products show “Out of stock” on the POS.</div></div></label>' +
          UI.switch('autoSoldOut', st.autoSoldOut, 'Flag products on the POS when an ingredient is too low to make one portion') +
          UI.switch('cleanAfterClose', st.cleanAfterClose, 'Send tables to “Cleaning” after they are closed or transferred') +
          '<div class="field" style="max-width:280px"><label>Kitchen alert after (minutes)</label><input name="kitchenAlertMins" type="number" min="1" max="60" value="' + st.kitchenAlertMins + '"' + dis + ' /><span class="hint">Tickets turn amber after this time and red after twice this time; a notification is raised for tickets not yet accepted.</span></div></form>' + saveBtn('sInv');
      case 'tables': {
        const ts = DB.state.tables;
        return '<div class="flex between mb-12"><h3>Table configuration</h3>' + (ro ? '' : '<button class="btn btn-primary btn-sm" id="tbAdd">' + I('plus') + 'Add table</button>') + '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Table</th><th>Seats</th><th>Zone</th><th>Status</th><th></th></tr></thead><tbody>' +
          ts.map(t => '<tr><td class="bold">' + U.esc(t.number) + '</td><td>' + t.capacity + '</td><td>' + U.esc(t.zone) + '</td><td>' + S.badge(S.TABLE_STATUS, t.status) + '</td><td><div class="actions">' + (ro ? '' : '<button class="icon-btn sm ghost" data-tedit="' + t.id + '" title="Edit">' + I('edit') + '</button><button class="icon-btn sm ghost danger" data-tdel="' + t.id + '" title="Delete">' + I('trash') + '</button>') + '</div></td></tr>').join('') +
          '</tbody></table></div><p class="hint mt-8">' + ts.length + ' tables · ' + U.sum(ts, t => t.capacity) + ' seats. Tables with open orders or upcoming reservations cannot be deleted.</p>';
      }
      case 'payments':
        return '<h3 class="mb-12">Payment methods</h3><p class="muted small mb-12">Choose which methods appear in the payment screen. All payments are simulated in this demo.</p><div class="col gap-12">' +
          st.paymentMethods.map(m => '<div class="option"><span class="list-icon">' + I({ Cash: 'cash', UPI: 'upi', Card: 'card' }[m.id] || 'other') + '</span><div class="grow"><input type="text" value="' + U.esc(m.label) + '" data-plabel="' + U.esc(m.id) + '" style="max-width:240px"' + dis + ' aria-label="Label" /></div>' + (ro ? (m.enabled ? 'Enabled' : 'Disabled') : '<label class="switch"><input type="checkbox" data-pm="' + U.esc(m.id) + '"' + (m.enabled ? ' checked' : '') + ' /><span class="track"></span></label>') + '</div>').join('') + '</div>';
      case 'categories':
        return '<div class="flex between mb-12"><h3>Menu categories</h3>' + (S.can('menu.edit') ? '<button class="btn btn-primary btn-sm" id="catManage">' + I('edit') + 'Manage categories</button>' : '') + '</div><div class="flex flex-wrap gap-4">' +
          DB.state.categories.map(c => '<span class="chip">' + U.esc(c.icon || '') + ' ' + U.esc(c.name) + ' <span class="count">' + DB.state.products.filter(p => p.categoryId === c.id).length + '</span></span>').join('') + '</div>';
      case 'data':
        return '<h3 class="mb-12">Data & demo</h3>' +
          '<div class="stat-strip mb-16"><div class="stat-box"><div class="l">Storage used</div><div class="v">' + DB.sizeKB() + ' KB</div></div><div class="stat-box"><div class="l">Orders</div><div class="v">' + DB.state.orders.length + '</div></div><div class="stat-box"><div class="l">Stock movements</div><div class="v">' + DB.state.stockMoves.length + '</div></div><div class="stat-box"><div class="l">Last saved</div><div class="v small">' + U.fmtDateTime(DB.state.updatedAt || DB.state.createdAt) + '</div></div></div>' +
          '<div class="col gap-12">' +
          '<div class="option"><span class="list-icon">' + I('download') + '</span><div class="grow"><div>Export backup</div><div class="small muted" style="font-weight:500">Download all data as a JSON file.</div></div><button class="btn btn-ghost btn-sm" id="dExport">Export</button></div>' +
          '<div class="option"><span class="list-icon">' + I('upload') + '</span><div class="grow"><div>Import backup</div><div class="small muted" style="font-weight:500">Replace current data with a previously exported JSON file.</div></div><label class="btn btn-ghost btn-sm' + (S.can('data.reset') ? '' : ' disabled') + '" style="cursor:pointer">Import<input type="file" id="dImport" accept="application/json,.json" hidden /></label></div>' +
          '<div class="option"><span class="list-icon" style="background:var(--gold-bg);color:var(--gold)">' + I('refresh') + '</span><div class="grow"><div>Reset demo data</div><div class="small muted" style="font-weight:500">Restore the original sample restaurant (products, orders, tables, inventory…).</div></div><button class="btn btn-danger btn-sm" id="dReset"' + (S.can('data.reset') ? '' : ' disabled') + '>Reset</button></div>' +
          '<div class="option"><span class="list-icon" style="background:var(--red-bg);color:var(--red)">' + I('trash') + '</span><div class="grow"><div>Start fresh</div><div class="small muted" style="font-weight:500">Remove all orders, products, customers, inventory and expenses. Keeps settings, tables and staff.</div></div><button class="btn btn-danger btn-sm" id="dClear"' + (S.can('data.reset') ? '' : ' disabled') + '>Clear data</button></div></div>' +
          '<div class="alert info mt-16">' + I('info') + '<div><b>About this demo.</b> Restaurant records are saved in this browser. Keep a dashboard tab open to receive guest orders from the table menu. The server syncs the menu, requests and kitchen status. Payments are simulated.</div></div>';
    }
    return '';
  }

  Views.settings = {
    subtitle: 'Configure the restaurant, billing and system',
    render(el, params) {
      if (params.s && params._s !== params.s) { params._s = params.s; ui.s = params.s; }
      el.innerHTML = '<div class="page-head"><div><h2>Settings</h2><p>' + (S.can('settings.edit') ? 'Changes apply immediately across all modules.' : 'View only – sign in as Admin to change settings.') + '</p></div></div>' +
        '<div class="settings-layout"><nav class="card settings-nav" id="setNav">' + SECTIONS.map(([k, l, ic]) => '<button class="' + (ui.s === k ? 'active' : '') + '" data-s="' + k + '">' + I(ic) + l + '</button>').join('') + '</nav>' +
        '<section class="card pad" id="setBody">' + section(ui.s) + '</section></div>';
      el.querySelector('#setNav').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { ui.s = b.dataset.s; App.render(true); } });
      const body = el.querySelector('#setBody');
      const on = (sel, ev, fn) => { const x = body.querySelector(sel); if (x) x.addEventListener(ev, fn); };

      on('#sProfile', 'click', () => { const f = body.querySelector('#fProfile'); if (!U.validate(f)) return; saveSettings(U.formData(f)); });
      on('#logoFile', 'change', async e => {
        if (!S.guard('settings.edit')) return;
        try { const data = await U.readImage(e.target.files[0], 240); saveSettings({ logo: data }, 'Logo updated'); } catch (er) { UI.toast(er.message, 'error'); }
      });
      on('#logoReset', 'click', () => saveSettings({ logo: null }, 'Default logo restored'));
      on('#sBilling', 'click', () => { const f = body.querySelector('#fBilling'); if (!U.validate(f)) return; const d = U.formData(f); saveSettings({ ...d, taxRate: Number(d.taxRate), serviceCharge: Number(d.serviceCharge) || 0, deliveryCharge: Number(d.deliveryCharge) || 0, freeDeliveryAbove: Number(d.freeDeliveryAbove) || 0 }); });
      const numForm = body.querySelector('#fNum');
      if (numForm) {
        const prev = () => { const d = U.formData(numForm); const tmp = { ...DB.state.settings, ...d, seqPadding: Number(d.seqPadding) }; body.querySelector('#numPrev').textContent = S.formatOrderNo(DB.state.counters.order + 1, tmp); body.querySelector('#invPrev').textContent = S.formatInvoiceNo(DB.state.counters.invoice + 1, tmp); };
        numForm.addEventListener('input', prev); numForm.addEventListener('change', prev);
      }
      on('#sNum', 'click', () => { if (!U.validate(numForm, { orderPrefix: v => /^[A-Za-z0-9]+$/.test(v) ? '' : 'Letters and numbers only', invoicePrefix: v => /^[A-Za-z0-9]+$/.test(v) ? '' : 'Letters and numbers only' })) return; const d = U.formData(numForm); saveSettings({ ...d, orderPrefix: d.orderPrefix.toUpperCase(), invoicePrefix: d.invoicePrefix.toUpperCase(), seqPadding: Number(d.seqPadding) }, 'Numbering updated – applies to new orders'); });
      on('#sInv', 'click', () => { const f = body.querySelector('#fInv'); if (!U.validate(f)) return; const d = U.formData(f); saveSettings({ stockPolicy: d.stockPolicy, autoSoldOut: d.autoSoldOut, cleanAfterClose: d.cleanAfterClose, kitchenAlertMins: Number(d.kitchenAlertMins) || 8 }); });
      const invForm = body.querySelector('#fInv');
      if (invForm) invForm.addEventListener('change', e => { if (e.target.name === 'stockPolicy') invForm.querySelectorAll('[name=stockPolicy]').forEach(r => r.closest('.option').classList.toggle('selected', r.checked)); });

      on('#tbAdd', 'click', () => tableForm(null));
      body.addEventListener('click', async e => {
        const ed = e.target.closest('[data-tedit]'); if (ed) tableForm(DB.table(ed.dataset.tedit));
        const dl = e.target.closest('[data-tdel]');
        if (dl) {
          if (!S.guard('settings.edit')) return;
          const t = DB.table(dl.dataset.tdel);
          if (t.orderId || t.mergedInto || ['occupied', 'billing'].includes(t.status)) { UI.toast('Table ' + t.number + ' is in use. Close it first.', 'warn'); return; }
          if (DB.state.reservations.some(r => r.tableId === t.id && ['pending', 'confirmed', 'seated'].includes(r.status) && r.date >= U.dayKey(new Date()))) { UI.toast('Table ' + t.number + ' has upcoming reservations', 'warn'); return; }
          const ok = await UI.confirm({ title: 'Delete table ' + t.number + '?', confirmText: 'Delete', danger: true });
          if (ok) { DB.update(s => { s.tables = s.tables.filter(x => x.id !== t.id); }); UI.toast('Table deleted', 'warn'); }
        }
      });
      body.addEventListener('change', e => {
        const pm = e.target.dataset.pm, pl = e.target.dataset.plabel;
        if (pm) {
          if (!S.guard('settings.edit')) { e.target.checked = !e.target.checked; return; }
          const enabled = DB.state.settings.paymentMethods.filter(m => m.enabled && m.id !== pm).length;
          if (!e.target.checked && enabled === 0) { e.target.checked = true; UI.toast('At least one payment method must stay enabled', 'warn'); return; }
          DB.update(s => { s.settings.paymentMethods.find(m => m.id === pm).enabled = e.target.checked; });
          UI.toast(pm + (e.target.checked ? ' enabled' : ' disabled'));
        }
        if (pl) { const v = e.target.value.trim(); if (!v) { UI.toast('Label cannot be empty', 'warn'); return; } if (!S.guard('settings.edit')) return; DB.update(s => { s.settings.paymentMethods.find(m => m.id === pl).label = v; }); UI.toast('Label updated'); }
      });
      on('#catManage', 'click', () => { App.go('#/menu'); setTimeout(() => { const b = document.getElementById('mCats'); if (b) b.click(); }, 80); });

      on('#dExport', 'click', () => { U.download('al-zafira-backup-' + U.dayKey(new Date()) + '.json', DB.exportJSON(), 'application/json'); UI.toast('Backup downloaded'); });
      on('#dImport', 'change', e => {
        if (!S.guard('data.reset')) return;
        const f = e.target.files[0]; if (!f) return;
        const fr = new FileReader();
        fr.onload = async () => {
          const ok = await UI.confirm({ title: 'Import backup?', message: 'This replaces all current data with the contents of <b>' + U.esc(f.name) + '</b>.', confirmText: 'Import', danger: true });
          if (!ok) return;
          try { DB.importJSON(fr.result); UI.toast('Backup imported'); } catch (er) { UI.toast(er.message || 'Import failed', 'error'); }
        };
        fr.readAsText(f);
      });
      on('#dReset', 'click', async () => {
        if (!S.guard('data.reset')) return;
        const ok = await UI.confirm({ title: 'Reset demo data?', message: 'All changes will be lost and the original sample data restored. Export a backup first if you want to keep your data.', confirmText: 'Reset demo', danger: true });
        if (!ok) return;
        try { sessionStorage.removeItem('irg_pos_draft'); } catch (er) { /* ignore */ }
        DB.reset(); UI.toast('Demo data restored');
      });
      on('#dClear', 'click', async () => {
        if (!S.guard('data.reset')) return;
        const ok = await UI.confirm({ title: 'Clear all data?', message: 'Orders, products, customers, inventory, suppliers, expenses and reservations will be removed. Settings, tables and staff are kept.', confirmText: 'Clear everything', danger: true });
        if (!ok) return;
        try { sessionStorage.removeItem('irg_pos_draft'); } catch (er) { /* ignore */ }
        DB.clearAll(); UI.toast('All data cleared – starting fresh', 'warn');
      });
    }
  };
})();
