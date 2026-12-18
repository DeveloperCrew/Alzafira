/* Expense management */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { preset: 'month', from: '', to: '', cat: 'all', q: '', tab: 'list' };
  const METHODS = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque'];

  function expenseForm(x) {
    if (!S.guard('expense.edit')) return;
    const isNew = !x;
    x = x || { date: U.dayKey(new Date()), category: 'Raw materials', amount: '', method: 'Cash', description: '', vendor: '', receipt: null };
    let receipt = x.receipt;
    UI.modal({
      title: isNew ? 'Add expense' : 'Edit expense',
      body: '<form id="exForm" class="form-grid" onsubmit="return false">' +
        '<div class="field"><label>Date <span class="req">*</span></label><input name="date" type="date" required max="' + U.dayKey(new Date()) + '" value="' + x.date + '" /></div>' +
        '<div class="field"><label>Category <span class="req">*</span></label><select name="category" required>' + UI.options(S.EXPENSE_CATEGORIES, x.category) + '</select></div>' +
        '<div class="field"><label>Amount (' + U.currency() + ') <span class="req">*</span></label><input name="amount" type="number" min="1" step="0.01" required value="' + x.amount + '" /></div>' +
        '<div class="field"><label>Payment method</label><select name="method">' + UI.options(METHODS, x.method) + '</select></div>' +
        '<div class="field full"><label>Description <span class="req">*</span></label><input name="description" type="text" required maxlength="120" value="' + U.esc(x.description) + '" /></div>' +
        '<div class="field"><label>Paid to / vendor</label><input name="vendor" type="text" value="' + U.esc(x.vendor || '') + '" /></div>' +
        '<div class="field"><label>Receipt attachment</label><label class="btn btn-ghost btn-sm" style="cursor:pointer;align-self:flex-start">' + I('upload') + '<span id="exRcpt">' + (receipt ? U.esc(receipt) : 'Attach file') + '</span><input type="file" id="exFile" hidden /></label><span class="hint">Demo placeholder – only the file name is stored.</span></div></form>',
      actions: [
        ...(!isNew ? [{ label: 'Delete', cls: 'btn-danger left', icon: 'trash', onClick: ctx => { ctx.close(); deleteExpense(x.id); } }] : []),
        { label: 'Cancel', cls: 'btn-ghost' },
        { label: isNew ? 'Add expense' : 'Save', cls: 'btn-primary', onClick: ctx => {
          const f = ctx.q('#exForm');
          if (!U.validate(f)) return;
          const d = U.formData(f);
          DB.update(s => {
            if (isNew) s.expenses.push({ id: U.uid('exp'), createdBy: S.userId(), createdAt: new Date().toISOString(), ...d, amount: Number(d.amount), receipt });
            else Object.assign(s.expenses.find(e => e.id === x.id), d, { amount: Number(d.amount), receipt });
          });
          ctx.close(); UI.toast(isNew ? 'Expense of ' + U.money(d.amount) + ' recorded' : 'Expense updated');
        } }
      ],
      onMount: ctx => ctx.q('#exFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) { receipt = f.name; ctx.q('#exRcpt').textContent = f.name; } })
    });
  }
  async function deleteExpense(id) {
    if (!S.guard('expense.edit')) return;
    const x = DB.find('expenses', id);
    const ok = await UI.confirm({ title: 'Delete expense?', message: U.esc(x.description) + ' · ' + U.money(x.amount) + ' on ' + U.fmtDate(U.parseDay(x.date)), confirmText: 'Delete', danger: true });
    if (!ok) return;
    DB.update(s => { s.expenses = s.expenses.filter(e => e.id !== id); });
    UI.toast('Expense deleted', 'warn');
  }

  Views.expenses = {
    heavy: true,
    subtitle: 'Operating expenses and net operating result',
    render(el) {
      const r = U.range(ui.preset, ui.from, ui.to);
      const all = S.expensesIn(r);
      const q = ui.q.toLowerCase();
      const list = U.sortBy(all.filter(x => (ui.cat === 'all' || x.category === ui.cat) && (!q || [x.description, x.vendor, x.category].join(' ').toLowerCase().includes(q))), x => x.date + x.createdAt, -1);
      const total = U.sum(all, x => x.amount);
      const sum = S.summary(r);
      const byCat = {};
      all.forEach(x => { byCat[x.category] = (byCat[x.category] || 0) + x.amount; });
      const cats = U.sortBy(Object.keys(byCat), k => byCat[k], -1);
      const canEdit = S.can('expense.edit');

      el.innerHTML =
        '<div class="page-head"><div><h2>Expenses</h2><p>' + U.esc(r.label) + ' · ' + all.length + ' entries</p></div><div class="page-actions">' + UI.rangeControl(ui) +
        (canEdit ? '<button class="btn btn-primary" id="exAdd">' + I('plus') + 'Add expense</button>' : '') + '</div></div>' +
        '<div class="kpi-grid">' +
        UI.kpi({ label: 'Total expenses', value: U.money0(total), sub: r.days + ' day period · avg ' + U.money0(total / Math.max(1, r.days)) + '/day', icon: 'wallet', tone: 'red', cls: 'highlight' }) +
        UI.kpi({ label: 'Largest category', value: cats[0] ? '<span style="font-size:18px">' + U.esc(cats[0]) + '</span>' : '—', sub: cats[0] ? U.money0(byCat[cats[0]]) + ' · ' + Math.round(byCat[cats[0]] / total * 100) + '%' : '', icon: 'tag', tone: 'gold' }) +
        UI.kpi({ label: 'Sales revenue (excl. tax)', value: U.money0(sum.revenue), sub: 'after discounts & refunds', icon: 'rupee', tone: 'blue' }) +
        UI.kpi({ label: 'Net operating result', value: '<span class="' + (sum.profit < 0 ? 'danger-text' : 'success-text') + '">' + U.money0(sum.profit) + '</span>', sub: 'Revenue − food cost − expenses', icon: 'chart', tone: 'purple' }) +
        '</div>' +
        '<div class="grid grid-dash mb-16"><div class="card"><div class="card-head"><h3>Expenses by day</h3></div><div class="card-body"><div id="exBar"></div></div></div>' +
        '<div class="card"><div class="card-head"><h3>By category</h3></div><div class="card-body"><div id="exDonut"></div></div></div></div>' +
        '<div class="tabs" id="exTabs">' + [['list', 'All expenses'], ['daily', 'Daily summary'], ['monthly', 'Monthly summary'], ['pl', 'Operating result']].map(([k, l]) => '<button class="tab ' + (ui.tab === k ? 'active' : '') + '" data-tab="' + k + '">' + l + '</button>').join('') + '</div><div id="exBody"></div>';
      const body = el.querySelector('#exBody');

      if (ui.tab === 'list') {
        body.innerHTML = '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="exSearch" type="search" placeholder="Description, vendor…" value="' + U.esc(ui.q) + '" /></div>' +
          '<select id="exCat" style="width:auto">' + UI.opt('all', 'All categories', ui.cat) + S.EXPENSE_CATEGORIES.map(c => UI.opt(c, c, ui.cat)).join('') + '</select></div>' +
          '<div class="card">' + (list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid to</th><th>Method</th><th>Receipt</th><th class="text-right">Amount</th><th></th></tr></thead><tbody>' +
            list.map(x => '<tr><td class="nowrap small">' + U.fmtDate(U.parseDay(x.date)) + '</td><td><span class="badge b-gray">' + U.esc(x.category) + '</span></td><td class="semibold">' + U.esc(x.description) + '</td><td class="small">' + U.esc(x.vendor || '—') + '</td><td class="small">' + U.esc(x.method) + '</td><td class="small">' + (x.receipt ? '<span class="badge b-blue">' + I('note') + U.esc(x.receipt).slice(0, 18) + '</span>' : '<span class="muted">—</span>') + '</td>' +
              '<td class="text-right num bold">' + U.money(x.amount) + '</td><td><div class="actions">' + (canEdit ? '<button class="icon-btn sm ghost" data-edit="' + x.id + '" title="Edit">' + I('edit') + '</button><button class="icon-btn sm ghost danger" data-del="' + x.id + '" title="Delete">' + I('trash') + '</button>' : '') + '</div></td></tr>').join('') +
            '</tbody><tfoot><tr><td colspan="6">Total</td><td class="text-right num">' + U.money(U.sum(list, x => x.amount)) + '</td><td></td></tr></tfoot></table></div>' : UI.empty('wallet', 'No expenses recorded', 'Expenses in this period will appear here.', canEdit ? '<button class="btn btn-primary" data-new>' + I('plus') + 'Add expense</button>' : '')) + '</div>';
        body.querySelector('#exSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
        body.querySelector('#exCat').addEventListener('change', e => { ui.cat = e.target.value; App.render(true); });
      } else if (ui.tab === 'daily') {
        const days = U.eachDay(r).reverse();
        body.innerHTML = '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th class="text-right">Entries</th><th>Categories</th><th class="text-right">Sales (billed)</th><th class="text-right">Expenses</th></tr></thead><tbody>' +
          days.map(d => { const xs = all.filter(x => x.date === d); const dr = { start: U.startOfDay(U.parseDay(d)), end: U.endOfDay(U.parseDay(d)) }; const sales = U.sum(S.ordersIn(dr), o => S.totals(o).grand); return '<tr><td class="semibold">' + U.fmtDate(U.parseDay(d)) + ' <span class="row-sub">' + U.weekday(U.parseDay(d)) + '</span></td><td class="text-right">' + xs.length + '</td><td class="small">' + U.esc([...new Set(xs.map(x => x.category))].join(', ') || '—') + '</td><td class="text-right num">' + U.money0(sales) + '</td><td class="text-right num bold">' + U.money0(U.sum(xs, x => x.amount)) + '</td></tr>'; }).join('') +
          '</tbody><tfoot><tr><td colspan="4">Total</td><td class="text-right num">' + U.money0(total) + '</td></tr></tfoot></table></div></div>';
      } else if (ui.tab === 'monthly') {
        const months = [];
        for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(d); }
        const mr = d => ({ start: new Date(d.getFullYear(), d.getMonth(), 1), end: U.endOfDay(new Date(d.getFullYear(), d.getMonth() + 1, 0)), days: 31 });
        const data = months.map(d => { const xs = S.expensesIn(mr(d)); const c = {}; xs.forEach(x => { c[x.category] = (c[x.category] || 0) + x.amount; }); return { d, c, t: U.sum(xs, x => x.amount) }; });
        body.innerHTML = '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Category</th>' + months.map(d => '<th class="text-right">' + d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }) + '</th>').join('') + '</tr></thead><tbody>' +
          S.EXPENSE_CATEGORIES.map(c => '<tr><td class="semibold">' + c + '</td>' + data.map(m => '<td class="text-right num">' + (m.c[c] ? U.money0(m.c[c]) : '<span class="muted">—</span>') + '</td>').join('') + '</tr>').join('') +
          '</tbody><tfoot><tr><td>Total</td>' + data.map(m => '<td class="text-right num">' + U.money0(m.t) + '</td>').join('') + '</tr></tfoot></table></div></div>';
      } else {
        body.innerHTML = '<div class="card pad" style="max-width:640px"><h3 class="mb-12">Net operating result · ' + U.esc(r.label) + '</h3><dl class="kv">' +
          '<dt>Gross sales (items)</dt><dd>' + U.money(sum.gross) + '</dd><dt>− Discounts</dt><dd>−' + U.money(sum.discounts) + '</dd><dt>+ Service & delivery charges</dt><dd>' + U.money(sum.service + sum.delivery) + '</dd><dt>− Refunds (excl. tax)</dt><dd>−' + U.money(sum.refundsExTax) + '</dd>' +
          '<dt class="bold" style="color:var(--text)">= Net sales revenue</dt><dd>' + U.money(sum.revenue) + '</dd><dt>− Food cost (recipe-based estimate)</dt><dd>−' + U.money(sum.cogs) + '</dd><dt class="bold" style="color:var(--text)">= Gross profit</dt><dd>' + U.money(sum.grossProfit) + '</dd>' +
          cats.map(c => '<dt>− ' + U.esc(c) + '</dt><dd>−' + U.money(byCat[c]) + '</dd>').join('') +
          '<dt class="bold" style="color:var(--text);font-size:15px">= Estimated net operating result</dt><dd style="font-size:16px" class="' + (sum.profit < 0 ? 'danger-text' : 'success-text') + '">' + U.money(sum.profit) + '</dd></dl>' +
          '<p class="hint mt-16">Sales revenue is what customers paid for food (excluding GST, which is a tax liability). The result is an estimate: food cost is calculated from recipes at current ingredient prices, and supplier payments are not double-counted as expenses.</p></div>';
      }

      UI.bindRange(el, ui, () => App.render(true));
      el.querySelector('#exTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { ui.tab = b.dataset.tab; App.render(true); } });
      const add = el.querySelector('#exAdd'); if (add) add.addEventListener('click', () => expenseForm(null));
      body.addEventListener('click', e => {
        const ed = e.target.closest('[data-edit]'); if (ed) expenseForm(DB.find('expenses', ed.dataset.edit));
        const dl = e.target.closest('[data-del]'); if (dl) deleteExpense(dl.dataset.del);
        if (e.target.closest('[data-new]')) expenseForm(null);
      });

      requestAnimationFrame(() => {
        const b = el.querySelector('#exBar'); if (!b) return;
        const days = U.eachDay(r);
        const vals = days.map(d => U.sum(all.filter(x => x.date === d), x => x.amount));
        Charts.bar(b, { labels: days.map(d => days.length > 10 ? String(U.parseDay(d).getDate()) : U.weekday(U.parseDay(d))), titles: days.map(d => U.fmtDate(U.parseDay(d))), values: vals, color: '#C0583B', height: 220, format: v => U.money0(v), aria: 'Expenses by day' });
        const top = cats.slice(0, 5), rest = cats.slice(5);
        const labels = top.concat(rest.length ? ['Other'] : []), values = top.map(c => byCat[c]).concat(rest.length ? [U.sum(rest, c => byCat[c])] : []);
        Charts.donut(el.querySelector('#exDonut'), { labels, values, format: v => U.moneyShort(v), centerValue: U.moneyShort(total), centerLabel: 'total', aria: 'Expenses by category' });
      });
    }
  };
})();
