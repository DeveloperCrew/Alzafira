/* Inventory: ingredients, stock in/out, wastage, adjustments, movement history, valuation */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { tab: 'stock', q: '', group: 'all', status: 'all', mType: 'all', mIng: 'all', period: 'week' };
  const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'pack', 'dozen'];

  function ingredientForm(ing) {
    if (!S.guard('inventory.edit')) return;
    const isNew = !ing;
    ing = ing || { name: '', unit: 'kg', stock: 0, minStock: 1, costPerUnit: 0, supplierId: '', group: 'Produce' };
    const groups = [...new Set(DB.state.ingredients.map(i => i.group).concat(['Meat & Poultry', 'Dairy', 'Bakery', 'Produce', 'Sauces', 'Pantry', 'Beverages', 'Packaging']))];
    UI.modal({
      title: isNew ? 'Add ingredient' : 'Edit ' + ing.name,
      body: '<form id="ingForm" class="form-grid" onsubmit="return false">' +
        '<div class="field full"><label>Ingredient name <span class="req">*</span></label><input name="name" type="text" required maxlength="60" value="' + U.esc(ing.name) + '" /></div>' +
        '<div class="field"><label>Unit <span class="req">*</span></label><select name="unit" required>' + UI.options(UNITS, ing.unit) + '</select></div>' +
        '<div class="field"><label>Group</label><input name="group" type="text" list="ingGroups" value="' + U.esc(ing.group || '') + '" /><datalist id="ingGroups">' + groups.map(g => '<option value="' + U.esc(g) + '">').join('') + '</datalist></div>' +
        (isNew ? '<div class="field"><label>Opening stock</label><input name="stock" type="number" min="0" step="0.001" value="0" /></div>' : '<div class="field"><label>Current stock</label><input type="text" disabled value="' + U.qty(ing.stock, ing.unit) + '" /><span class="hint">Use Stock in / out / Adjust to change.</span></div>') +
        '<div class="field"><label>Minimum stock level <span class="req">*</span></label><input name="minStock" type="number" min="0" step="0.001" required value="' + ing.minStock + '" /><span class="hint">Alert when stock falls to this level.</span></div>' +
        '<div class="field"><label>Cost per unit (' + U.currency() + ') <span class="req">*</span></label><input name="costPerUnit" type="number" min="0" step="0.01" required value="' + ing.costPerUnit + '" /></div>' +
        '<div class="field"><label>Preferred supplier</label><select name="supplierId"><option value="">—</option>' + UI.options(DB.state.suppliers, ing.supplierId) + '</select></div></form>',
      actions: [
        ...(!isNew ? [{ label: 'Delete', cls: 'btn-danger left', icon: 'trash', onClick: async ctx => {
          const usedIn = DB.state.products.filter(p => p.recipe.some(r => r.ingredientId === ing.id));
          const ok = await UI.confirm({ title: 'Delete ' + ing.name + '?', danger: true, confirmText: 'Delete', message: usedIn.length ? 'It is used in ' + usedIn.length + ' recipe(s): ' + U.esc(usedIn.map(p => p.name).slice(0, 4).join(', ')) + '. It will be removed from those recipes.' : 'This ingredient and its stock history will be removed.' });
          if (!ok) return;
          DB.update(s => { s.ingredients = s.ingredients.filter(i => i.id !== ing.id); s.products.forEach(p => { p.recipe = p.recipe.filter(r => r.ingredientId !== ing.id); p.addons.forEach(a => { if (a.ingredientId === ing.id) a.ingredientId = null; }); }); });
          ctx.close(); UI.toast(ing.name + ' deleted', 'warn');
        } }] : []),
        { label: 'Cancel', cls: 'btn-ghost' },
        { label: isNew ? 'Add ingredient' : 'Save', cls: 'btn-primary', onClick: ctx => {
          const f = ctx.q('#ingForm');
          if (!U.validate(f, { name: v => DB.state.ingredients.some(i => i.name.toLowerCase() === v.toLowerCase() && i.id !== ing.id) ? 'Ingredient already exists' : '' })) return;
          const d = U.formData(f);
          DB.update(s => {
            if (isNew) {
              const n = { id: U.uid('ing'), name: d.name, unit: d.unit, group: d.group || 'Other', stock: 0, minStock: d.minStock, costPerUnit: d.costPerUnit, supplierId: d.supplierId || null, lowAlerted: false };
              s.ingredients.push(n);
              if (d.stock > 0) S._move(s, n.id, 'in', d.stock, '', 'Opening stock');
              else n.lowAlerted = n.minStock > 0;
            } else Object.assign(s.ingredients.find(i => i.id === ing.id), { name: d.name, unit: d.unit, group: d.group, minStock: d.minStock, costPerUnit: d.costPerUnit, supplierId: d.supplierId || null });
          });
          ctx.close(); UI.toast(isNew ? d.name + ' added' : 'Ingredient updated');
        } }
      ]
    });
  }

  function stockModal(id, type) {
    const perm = type === 'wastage' ? 'inventory.wastage' : 'inventory.edit';
    if (!S.guard(perm)) return;
    const ing = DB.ingredient(id);
    const meta = { in: ['Stock in', 'Add received or found stock', 'btn-primary'], out: ['Stock out', 'Remove stock used outside recipes (e.g. staff meal, transfer)', 'btn-primary'], wastage: ['Record wastage', 'Spoiled, expired or dropped stock', 'btn-danger solid'], adjust: ['Stock count adjustment', 'Set the physically counted quantity', 'btn-primary'] }[type];
    UI.modal({
      title: meta[0] + ' · ' + ing.name, sub: meta[1], size: 'sm',
      body: '<form id="stForm" class="col gap-12" onsubmit="return false"><div class="stat-strip"><div class="stat-box"><div class="l">Current stock</div><div class="v">' + U.qty(ing.stock, ing.unit) + '</div></div><div class="stat-box"><div class="l">After</div><div class="v" id="stAfter">' + U.qty(ing.stock, ing.unit) + '</div></div></div>' +
        '<div class="field"><label>' + (type === 'adjust' ? 'Counted quantity' : 'Quantity') + ' (' + ing.unit + ') <span class="req">*</span></label><input name="qty" id="stQty" type="number" min="0" step="0.001" required autofocus /></div>' +
        (type === 'in' ? '<div class="field"><label>Unit cost (' + U.currency() + ')</label><input name="cost" type="number" min="0" step="0.01" value="' + ing.costPerUnit + '" /><span class="hint">Updates the weighted average cost.</span></div>' : '') +
        '<div class="field"><label>' + (type === 'wastage' ? 'Reason' : 'Note') + (type === 'wastage' ? ' <span class="req">*</span>' : '') + '</label>' +
        (type === 'wastage' ? '<select name="note" required>' + UI.options(['', 'Spoiled / expired', 'Dropped / damaged', 'Over-production', 'Quality rejected', 'Other'], '') + '</select>' : '<input name="note" type="text" placeholder="Optional" />') + '</div>' +
        '<div id="stWarn"></div></form>',
      actions: [{ label: 'Cancel', cls: 'btn-ghost' }, { label: meta[0], cls: meta[2], onClick: ctx => {
        const f = ctx.q('#stForm');
        if (!U.validate(f, { qty: v => type !== 'adjust' && !(v > 0) ? 'Enter a quantity above 0' : '' })) return;
        const d = U.formData(f);
        try {
          S.adjustStock(id, type, Number(d.qty), d.note || (type === 'in' ? 'Manual stock in' : type === 'out' ? 'Manual stock out' : type === 'adjust' ? 'Stock count' : ''), Number(d.cost) || 0);
          ctx.close(); UI.toast(meta[0] + ' recorded for ' + ing.name);
        } catch (_) { /* toasted */ }
      } }],
      onMount: ctx => ctx.q('#stQty').addEventListener('input', e => {
        const q = Number(e.target.value) || 0;
        const after = type === 'adjust' ? q : type === 'in' ? ing.stock + q : ing.stock - q;
        ctx.q('#stAfter').textContent = U.qty(after, ing.unit);
        ctx.q('#stAfter').className = 'v ' + (after < 0 ? 'danger-text' : after <= ing.minStock ? 'warn-text' : '');
        ctx.q('#stWarn').innerHTML = after < 0 ? '<div class="alert ' + (DB.state.settings.stockPolicy === 'block' ? 'danger' : 'warn') + ' small">' + I('alert') + '<div>Stock would become negative. ' + (DB.state.settings.stockPolicy === 'block' ? 'The current stock policy will block this.' : 'Allowed by the current policy, but please verify.') + '</div></div>' : '';
      })
    });
  }

  function historyDrawer(id) {
    const ing = DB.ingredient(id);
    const moves = U.sortBy(DB.state.stockMoves.filter(m => m.ingredientId === id), m => m.at, -1);
    const usedIn = DB.state.products.filter(p => p.recipe.some(r => r.ingredientId === id));
    UI.drawer({
      title: ing.name, sub: 'Stock movement history', size: 'wide',
      body: '<div class="stat-strip mb-16"><div class="stat-box"><div class="l">In stock</div><div class="v">' + U.qty(ing.stock, ing.unit) + '</div></div><div class="stat-box"><div class="l">Minimum</div><div class="v">' + U.qty(ing.minStock, ing.unit) + '</div></div><div class="stat-box"><div class="l">Value</div><div class="v">' + U.money0(Math.max(0, ing.stock) * ing.costPerUnit) + '</div></div><div class="stat-box"><div class="l">Supplier</div><div class="v small">' + U.esc((DB.supplier(ing.supplierId) || {}).name || '—') + '</div></div></div>' +
        (usedIn.length ? '<div class="mb-16"><div class="label mb-8">Used in recipes</div><div class="flex flex-wrap gap-4">' + usedIn.map(p => '<span class="badge b-gray">' + U.esc(p.name) + ' · ' + U.qty(p.recipe.find(r => r.ingredientId === id).qty, ing.unit) + '</span>').join('') + '</div></div>' : '') +
        (moves.length ? '<div class="table-wrap"><table class="table compact"><thead><tr><th>When</th><th>Type</th><th class="text-right">Qty</th><th class="text-right">Balance</th><th>Reference / note</th></tr></thead><tbody>' +
          moves.slice(0, 150).map(m => '<tr><td class="small">' + U.fmtDateTime(m.at) + '</td><td>' + S.badge(S.MOVE_TYPES, m.type, false) + '</td><td class="text-right num bold ' + (m.qty < 0 ? 'danger-text' : 'success-text') + '">' + (m.qty > 0 ? '+' : '') + U.qty(m.qty) + '</td><td class="text-right num">' + U.qty(m.balance) + '</td><td class="small">' + U.esc([m.ref, m.note].filter(Boolean).join(' · ')) + '<div class="row-sub">' + U.esc(S.staffName(m.by)) + '</div></td></tr>').join('') +
          '</tbody></table></div>' : UI.empty('layers', 'No movements yet'))
    });
  }

  Views.inventory = {
    subtitle: 'Ingredient stock with recipe-based consumption',
    render(el) {
      const ings = DB.state.ingredients;
      const value = U.sum(ings, i => Math.max(0, i.stock) * i.costPerUnit);
      const low = ings.filter(i => i.stock <= i.minStock);
      const out = ings.filter(i => i.stock <= 0);
      const month = U.range('month'), today = U.range('today');
      const costOf = m => { const i = DB.ingredient(m.ingredientId); return i ? Math.abs(m.qty) * i.costPerUnit : 0; };
      const wastage = U.sum(DB.state.stockMoves.filter(m => m.type === 'wastage' && U.inRange(m.at, month)), costOf);
      const consumedToday = U.sum(DB.state.stockMoves.filter(m => m.type === 'consumption' && U.inRange(m.at, today)), costOf);
      const policy = DB.state.settings.stockPolicy;

      el.innerHTML =
        '<div class="page-head"><div><h2>Inventory</h2><p>Stock policy: <span class="badge ' + (policy === 'block' ? 'b-red' : 'b-gold') + '">' + (policy === 'block' ? 'Block orders when stock is insufficient' : 'Warn & allow negative stock') + '</span> ' + (S.can('settings.edit') ? '<a href="#/settings?s=inventory" class="small">change</a>' : '') + '</p></div>' +
        '<div class="page-actions">' + (S.can('purchase.edit') && low.length ? '<button class="btn btn-ghost" id="iReorder">' + I('truck') + 'Reorder low stock (' + low.length + ')</button>' : '') + (S.can('inventory.edit') ? '<button class="btn btn-primary" id="iAdd">' + I('plus') + 'Add ingredient</button>' : '') + '</div></div>' +
        '<div class="kpi-grid">' +
        UI.kpi({ label: 'Inventory valuation', value: U.money0(value), sub: ings.length + ' ingredients at current cost', icon: 'package', cls: 'highlight' }) +
        UI.kpi({ label: 'Low-stock items', value: '<span class="' + (low.length ? 'danger-text' : '') + '">' + low.length + '</span>', sub: out.length + ' out of stock or negative', icon: 'alert', tone: 'red' }) +
        UI.kpi({ label: 'Consumed today', value: U.money0(consumedToday), sub: 'recipe-based, at cost', icon: 'chef', tone: 'blue' }) +
        UI.kpi({ label: 'Wastage this month', value: U.money0(wastage), sub: DB.state.stockMoves.filter(m => m.type === 'wastage' && U.inRange(m.at, month)).length + ' entries', icon: 'trash', tone: 'gold' }) +
        '</div>' +
        (low.length ? '<div class="alert warn mb-16">' + I('alert') + '<div><b>Low stock:</b> ' + low.map(i => U.esc(i.name) + ' (' + U.qty(i.stock, i.unit) + ')').join(', ') + '</div></div>' : '') +
        '<div class="tabs" id="iTabs">' + [['stock', 'Ingredients'], ['moves', 'Stock movements']].map(([k, l]) => '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + l + '</button>').join('') + '</div><div id="iBody"></div>';

      const body = el.querySelector('#iBody');
      if (ui.tab === 'stock') {
        const q = ui.q.toLowerCase();
        const groups = [...new Set(ings.map(i => i.group))];
        const list = U.sortBy(ings.filter(i => (!q || i.name.toLowerCase().includes(q)) && (ui.group === 'all' || i.group === ui.group) && (ui.status === 'all' || (ui.status === 'low' ? i.stock <= i.minStock : i.stock > i.minStock))), i => i.name);
        const canEdit = S.can('inventory.edit'), canWaste = S.can('inventory.wastage');
        body.innerHTML = '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="iSearch" type="search" placeholder="Search ingredients…" value="' + U.esc(ui.q) + '" /></div>' +
          '<select id="iGroup" style="width:auto">' + UI.opt('all', 'All groups', ui.group) + groups.map(g => UI.opt(g, g, ui.group)).join('') + '</select>' +
          UI.seg('istatus', [['all', 'All'], ['low', 'Low stock'], ['ok', 'Healthy']], ui.status) + '</div>' +
          '<div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Ingredient</th><th style="min-width:170px">Stock level</th><th class="text-right">Minimum</th><th class="text-right">Cost / unit</th><th class="text-right">Value</th><th>Status</th><th class="text-right">Actions</th></tr></thead><tbody>' +
            list.map(i => {
              const stt = S.ingStatus(i);
              const pct = U.clamp(i.minStock > 0 ? i.stock / (i.minStock * 2.5) * 100 : 100, 0, 100);
              return '<tr><td><div class="semibold">' + U.esc(i.name) + '</div><div class="row-sub">' + U.esc(i.group || '') + ' · ' + U.esc((DB.supplier(i.supplierId) || {}).name || 'No supplier') + '</div></td>' +
                '<td><div class="flex between small"><b class="num ' + (i.stock < 0 ? 'danger-text' : '') + '">' + U.qty(i.stock, i.unit) + '</b></div><div class="progress ' + (stt.key === 'ok' ? '' : stt.key === 'low' ? 'warn' : 'danger') + ' mt-4"><span style="width:' + pct + '%"></span></div></td>' +
                '<td class="text-right num">' + U.qty(i.minStock, i.unit) + '</td><td class="text-right num">' + U.money(i.costPerUnit) + '</td><td class="text-right num">' + U.money0(Math.max(0, i.stock) * i.costPerUnit) + '</td>' +
                '<td>' + '<span class="badge ' + stt.cls + '">' + stt.label + '</span></td>' +
                '<td><div class="actions">' +
                (canEdit ? '<button class="btn btn-sm btn-soft" data-st="in" data-id="' + i.id + '" title="Stock in">' + I('plus') + 'In</button><button class="btn btn-sm btn-ghost" data-st="out" data-id="' + i.id + '" title="Stock out">' + I('minus') + 'Out</button>' : '') +
                (canWaste ? '<button class="icon-btn sm ghost danger" data-st="wastage" data-id="' + i.id + '" title="Record wastage">' + I('trash') + '</button>' : '') +
                (canEdit ? '<button class="icon-btn sm ghost" data-st="adjust" data-id="' + i.id + '" title="Stock count adjustment">' + I('hash') + '</button><button class="icon-btn sm ghost" data-edit="' + i.id + '" title="Edit">' + I('edit') + '</button>' : '') +
                '<button class="icon-btn sm ghost" data-hist="' + i.id + '" title="Movement history">' + I('clock') + '</button></div></td></tr>';
            }).join('') + '</tbody><tfoot><tr><td colspan="4">Total inventory value</td><td class="text-right num">' + U.money0(U.sum(list, i => Math.max(0, i.stock) * i.costPerUnit)) + '</td><td colspan="2"></td></tr></tfoot></table></div>' : UI.empty('package', 'No ingredients found')) + '</div>';
        body.querySelector('#iSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
        body.querySelector('#iGroup').addEventListener('change', e => { ui.group = e.target.value; App.render(true); });
        UI.bindSeg(body, 'istatus', v => { ui.status = v; App.render(true); });
      } else {
        const r = U.range(ui.period);
        let moves = DB.state.stockMoves.filter(m => U.inRange(m.at, r));
        if (ui.mType !== 'all') moves = moves.filter(m => m.type === ui.mType);
        if (ui.mIng !== 'all') moves = moves.filter(m => m.ingredientId === ui.mIng);
        moves = U.sortBy(moves, m => m.at, -1);
        body.innerHTML = '<div class="toolbar"><select id="mPeriod" style="width:auto">' + [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['last30', 'Last 30 days']].map(([v, l]) => UI.opt(v, l, ui.period)).join('') + '</select>' +
          '<select id="mType" style="width:auto">' + UI.opt('all', 'All movement types', ui.mType) + Object.keys(S.MOVE_TYPES).map(k => UI.opt(k, S.MOVE_TYPES[k].label, ui.mType)).join('') + '</select>' +
          '<select id="mIng" style="width:auto">' + UI.opt('all', 'All ingredients', ui.mIng) + UI.options(U.sortBy(ings, i => i.name), ui.mIng) + '</select><span class="muted small">' + moves.length + ' movements</span></div>' +
          '<div class="card">' + (moves.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date & time</th><th>Ingredient</th><th>Type</th><th class="text-right">Quantity</th><th class="text-right">Balance after</th><th class="text-right">Value</th><th>Reference / note</th><th>By</th></tr></thead><tbody>' +
            moves.slice(0, 300).map(m => { const i = DB.ingredient(m.ingredientId) || { name: '(deleted)', unit: '', costPerUnit: 0 }; return '<tr><td class="small">' + U.fmtDateTime(m.at) + '</td><td class="semibold">' + U.esc(i.name) + '</td><td>' + S.badge(S.MOVE_TYPES, m.type, false) + '</td><td class="text-right num bold ' + (m.qty < 0 ? 'danger-text' : 'success-text') + '">' + (m.qty > 0 ? '+' : '') + U.qty(m.qty, i.unit) + '</td><td class="text-right num">' + U.qty(m.balance, i.unit) + '</td><td class="text-right num">' + U.money(Math.abs(m.qty) * i.costPerUnit) + '</td><td class="small">' + U.esc([m.ref, m.note].filter(Boolean).join(' · ')) + '</td><td class="small">' + U.esc(S.staffName(m.by)) + '</td></tr>'; }).join('') +
            '</tbody></table></div>' : UI.empty('layers', 'No stock movements', 'Movements from orders, purchases, wastage and adjustments appear here.')) + '</div>';
        body.querySelector('#mPeriod').addEventListener('change', e => { ui.period = e.target.value; App.render(true); });
        body.querySelector('#mType').addEventListener('change', e => { ui.mType = e.target.value; App.render(true); });
        body.querySelector('#mIng').addEventListener('change', e => { ui.mIng = e.target.value; App.render(true); });
      }

      el.querySelector('#iTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; App.render(true); } });
      const add = el.querySelector('#iAdd'); if (add) add.addEventListener('click', () => ingredientForm(null));
      const ro = el.querySelector('#iReorder'); if (ro) ro.addEventListener('click', () => Views.suppliers.reorderLowStock());
      body.addEventListener('click', e => {
        const st = e.target.closest('[data-st]'); if (st) stockModal(st.dataset.id, st.dataset.st);
        const ed = e.target.closest('[data-edit]'); if (ed) ingredientForm(DB.ingredient(ed.dataset.edit));
        const h = e.target.closest('[data-hist]'); if (h) historyDrawer(h.dataset.hist);
      });
    }
  };
})();
