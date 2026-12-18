/* Menu management: products, categories, variants, add-ons, recipes, availability */
(function () {
  'use strict';
  window.Views = window.Views || {};
  const ui = { cat: 'all', q: '', avail: 'all', view: 'grid' };

  function marginOf(p) {
    const cost = S.itemCost(p, 1, []);
    const price = p.variants.length ? Number((p.variants.find(v => Number(v.mult) === 1) || p.variants[0]).price) : Number(p.price);
    const pre = price;
    return { cost, price: pre, pct: pre > 0 ? (1 - cost / pre) * 100 : 0 };
  }

  function productForm(p) {
    const isNew = !p;
    p = p ? U.clone(p) : { id: null, name: '', categoryId: ui.cat !== 'all' ? ui.cat : DB.state.categories[0].id, price: '', description: '', veg: true, emoji: '🍽️', image: null, available: true, soldOut: false, bestseller: false, prepTime: 10, variants: [], addons: [], recipe: [] };
    let tab = 'details';
    const ings = DB.state.ingredients;
    const varRow = (v = {}) => '<div class="repeat-row r4" data-row="variant"><input type="text" name="vname" placeholder="e.g. Large" value="' + U.esc(v.name || '') + '" aria-label="Variant name" /><input type="number" name="vprice" min="0" step="1" placeholder="Price" value="' + (v.price !== undefined ? v.price : '') + '" aria-label="Variant price" /><input type="number" name="vmult" min="0.1" step="0.05" placeholder="×" value="' + (v.mult !== undefined ? v.mult : 1) + '" title="Recipe multiplier (ingredient quantity factor)" aria-label="Recipe multiplier" /><button type="button" class="icon-btn sm ghost danger" data-del-row>' + I('trash') + '</button><input type="hidden" name="vid" value="' + U.esc(v.id || '') + '" /></div>';
    const addRow = (a = {}) => '<div class="repeat-row r5" data-row="addon"><input type="text" name="aname" placeholder="e.g. Extra cheese" value="' + U.esc(a.name || '') + '" aria-label="Add-on name" /><select name="aing" aria-label="Consumes ingredient"><option value="">No ingredient</option>' + ings.map(i => UI.opt(i.id, i.name + ' (' + i.unit + ')', a.ingredientId)).join('') + '</select><input type="number" name="aqty" min="0" step="0.001" placeholder="Qty" value="' + (a.qty || '') + '" aria-label="Ingredient quantity" /><input type="number" name="aprice" min="0" step="1" placeholder="Price" value="' + (a.price !== undefined ? a.price : '') + '" aria-label="Add-on price" /><button type="button" class="icon-btn sm ghost danger" data-del-row>' + I('trash') + '</button><input type="hidden" name="aid" value="' + U.esc(a.id || '') + '" /></div>';
    const recRow = (r = {}) => '<div class="repeat-row r3" data-row="recipe"><select name="ring" aria-label="Ingredient"><option value="">Select ingredient…</option>' + ings.map(i => UI.opt(i.id, i.name + ' (' + i.unit + ') · ' + U.money(i.costPerUnit) + '/' + i.unit, r.ingredientId)).join('') + '</select><input type="number" name="rqty" min="0" step="0.001" placeholder="Qty per unit" value="' + (r.qty || '') + '" aria-label="Quantity" /><button type="button" class="icon-btn sm ghost danger" data-del-row>' + I('trash') + '</button></div>';

    const body =
      '<div class="tabs" id="pfTabs">' + [['details', 'Details'], ['variants', 'Variants'], ['addons', 'Add-ons'], ['recipe', 'Recipe & cost']].map(([k, l]) => '<button type="button" class="tab ' + (k === tab ? 'active' : '') + '" data-ptab="' + k + '">' + l + '</button>').join('') + '</div>' +
      '<form id="pForm" onsubmit="return false">' +
      '<div data-pane="details"><div class="form-grid">' +
      '<div class="field full"><label>Product name <span class="req">*</span></label><input name="name" type="text" required maxlength="60" value="' + U.esc(p.name) + '" /></div>' +
      '<div class="field"><label>Category <span class="req">*</span></label><select name="categoryId" required>' + UI.options(DB.state.categories, p.categoryId) + '</select></div>' +
      '<div class="field"><label>Base price (' + U.currency() + ') <span class="req">*</span></label><input name="price" type="number" min="0" step="1" required value="' + U.esc(p.price) + '" /><span class="hint">Used when there are no variants.</span></div>' +
      '<div class="field full"><label>Description</label><textarea name="description" rows="2" maxlength="200">' + U.esc(p.description) + '</textarea></div>' +
      '<div class="field"><label>Icon (emoji used for generated artwork)</label><input name="emoji" type="text" maxlength="4" value="' + U.esc(p.emoji || '') + '" /></div>' +
      '<div class="field"><label>Prep time (minutes)</label><input name="prepTime" type="number" min="0" max="120" value="' + (p.prepTime || 0) + '" /></div>' +
      '<div class="field full"><label>Product image</label><div class="img-upload"><img id="pImg" src="' + S.img(p.id ? p : { ...p, id: 'new' }) + '" alt="" /><div class="col"><label class="btn btn-ghost btn-sm" style="cursor:pointer">' + I('upload') + 'Upload image<input type="file" accept="image/*" id="pFile" hidden /></label>' + '<button type="button" class="btn btn-sm btn-ghost ' + (p.image ? '' : 'hidden') + '" id="pImgRemove">' + I('trash') + 'Use generated artwork</button><span class="hint">JPG/PNG, resized automatically (stored in this browser).</span></div></div></div>' +
      '<div class="field full"><div class="flex flex-wrap gap-16">' + UI.switch('veg', p.veg, 'Vegetarian') + UI.switch('available', p.available, 'Available on menu') + UI.switch('soldOut', p.soldOut, 'Sold out today') + UI.switch('bestseller', p.bestseller, 'Bestseller tag') + UI.switch('qrMenu', p.qrMenu !== false, 'Show on QR table menu') + '</div></div>' +
      '</div></div>' +
      '<div data-pane="variants" class="hidden"><p class="muted small">Sizes or portions with their own price. The multiplier scales the recipe (e.g. Large = 1.5× ingredients). Leave empty for a single-price product.</p>' +
      '<div class="repeat-row r4 small muted bold"><span>Name</span><span>Price</span><span>Recipe ×</span><span></span></div><div id="vRows">' + p.variants.map(varRow).join('') + '</div><button type="button" class="btn btn-sm btn-soft" data-add="variant">' + I('plus') + 'Add variant</button></div>' +
      '<div data-pane="addons" class="hidden"><p class="muted small">Optional extras the customer can add. Link an ingredient so it is deducted from stock when ordered.</p>' +
      '<div class="repeat-row r5 small muted bold"><span>Name</span><span>Ingredient</span><span>Qty</span><span>Price</span><span></span></div><div id="aRows">' + p.addons.map(addRow).join('') + '</div><button type="button" class="btn btn-sm btn-soft" data-add="addon">' + I('plus') + 'Add add-on</button></div>' +
      '<div data-pane="recipe" class="hidden"><p class="muted small">Ingredients consumed for <b>one unit</b> of the base product. Stock is deducted automatically when the order is sent to the kitchen.</p>' +
      '<div class="repeat-row r3 small muted bold"><span>Ingredient</span><span>Quantity</span><span></span></div><div id="rRows">' + p.recipe.map(recRow).join('') + '</div><button type="button" class="btn btn-sm btn-soft" data-add="recipe">' + I('plus') + 'Add ingredient</button>' +
      '<div class="stat-strip mt-16" id="costBox"></div></div>' +
      '</form>';

    let imageData = p.image;
    UI.modal({
      title: isNew ? 'Add product' : 'Edit ' + p.name, size: 'lg', body,
      actions: [
        ...(!isNew && S.can('menu.delete') ? [{ label: 'Delete', cls: 'btn-danger left', icon: 'trash', onClick: ctx => deleteProduct(p.id, ctx) }] : []),
        { label: 'Cancel', cls: 'btn-ghost' },
        { label: isNew ? 'Add product' : 'Save changes', cls: 'btn-primary', icon: 'check', onClick: ctx => save(ctx) }
      ],
      onMount: ctx => {
        const showTab = k => { tab = k; ctx.qa('[data-ptab]').forEach(b => b.classList.toggle('active', b.dataset.ptab === k)); ctx.qa('[data-pane]').forEach(pn => pn.classList.toggle('hidden', pn.dataset.pane !== k)); if (k === 'recipe') cost(ctx); };
        ctx.q('#pfTabs').addEventListener('click', e => { const b = e.target.closest('[data-ptab]'); if (b) showTab(b.dataset.ptab); });
        ctx.body.addEventListener('click', e => {
          const add = e.target.closest('[data-add]');
          if (add) { const k = add.dataset.add; const box = ctx.q(k === 'variant' ? '#vRows' : k === 'addon' ? '#aRows' : '#rRows'); box.insertAdjacentHTML('beforeend', k === 'variant' ? varRow() : k === 'addon' ? addRow() : recRow()); box.lastElementChild.querySelector('input,select').focus(); }
          const del = e.target.closest('[data-del-row]');
          if (del) { del.closest('[data-row]').remove(); cost(ctx); }
        });
        ctx.body.addEventListener('input', () => { if (tab === 'recipe') cost(ctx); });
        ctx.body.addEventListener('change', () => { if (tab === 'recipe') cost(ctx); });
        ctx.q('#pFile').addEventListener('change', async e => {
          const f = e.target.files[0]; if (!f) return;
          try { imageData = await U.readImage(f, 480); ctx.q('#pImg').src = imageData; ctx.q('#pImgRemove').classList.remove('hidden'); UI.toast('Image ready – save to apply'); } catch (er) { UI.toast(er.message, 'error'); }
        });
        ctx.q('#pImgRemove').addEventListener('click', () => { imageData = null; ctx.q('#pImg').src = S.img({ ...p, id: 'tmp' + Date.now(), image: null, emoji: ctx.q('[name=emoji]').value }); ctx.q('#pImgRemove').classList.add('hidden'); });
      }
    });

    function collect(ctx) {
      const f = ctx.q('#pForm');
      const d = U.formData(f);
      const variants = ctx.qa('[data-row=variant]').map(r => ({ id: r.querySelector('[name=vid]').value || U.uid('v'), name: r.querySelector('[name=vname]').value.trim(), price: Number(r.querySelector('[name=vprice]').value), mult: Number(r.querySelector('[name=vmult]').value) || 1 })).filter(v => v.name);
      const addons = ctx.qa('[data-row=addon]').map(r => ({ id: r.querySelector('[name=aid]').value || U.uid('ad'), name: r.querySelector('[name=aname]').value.trim(), price: Number(r.querySelector('[name=aprice]').value) || 0, ingredientId: r.querySelector('[name=aing]').value || null, qty: Number(r.querySelector('[name=aqty]').value) || 0 })).filter(a => a.name);
      const recipe = ctx.qa('[data-row=recipe]').map(r => ({ ingredientId: r.querySelector('[name=ring]').value, qty: Number(r.querySelector('[name=rqty]').value) || 0 })).filter(r => r.ingredientId && r.qty > 0);
      return { d, variants, addons, recipe };
    }
    function cost(ctx) {
      const { d, recipe } = collect(ctx);
      const c = U.sum(recipe, r => { const i = DB.ingredient(r.ingredientId); return i ? i.costPerUnit * r.qty : 0; });
      const price = Number(d.price) || 0;
      ctx.q('#costBox').innerHTML = '<div class="stat-box"><div class="l">Food cost / unit</div><div class="v">' + U.money(c) + '</div></div><div class="stat-box"><div class="l">Base price</div><div class="v">' + U.money(price) + '</div></div>' +
        '<div class="stat-box"><div class="l">Gross margin</div><div class="v ' + (price && c / price > 0.4 ? 'danger-text' : 'success-text') + '">' + (price ? U.pct((1 - c / price) * 100, 0) : '—') + '</div></div><div class="stat-box"><div class="l">Food cost %</div><div class="v">' + (price ? U.pct(c / price * 100, 0) : '—') + '</div></div>';
    }
    function save(ctx) {
      if (!S.guard('menu.edit')) return;
      const f = ctx.q('#pForm');
      if (!U.validate(f, { name: v => DB.state.products.some(x => x.name.toLowerCase() === v.toLowerCase() && x.id !== p.id) ? 'A product with this name already exists' : '' })) {
        ctx.qa('[data-ptab]')[0].click(); return;
      }
      const { d, variants, addons, recipe } = collect(ctx);
      if (variants.some(v => !(v.price >= 0) || isNaN(v.price))) { ctx.qa('[data-ptab]')[1].click(); UI.toast('Every variant needs a valid price', 'warn'); return; }
      if (addons.some(a => a.ingredientId && !(a.qty > 0))) { ctx.qa('[data-ptab]')[2].click(); UI.toast('Enter a quantity for add-ons linked to an ingredient', 'warn'); return; }
      const rec = {
        name: d.name, categoryId: d.categoryId, price: Number(d.price), description: d.description, emoji: d.emoji || '🍽️', prepTime: Number(d.prepTime) || 0,
        veg: d.veg, available: d.available, soldOut: d.soldOut, bestseller: d.bestseller, qrMenu: d.qrMenu, image: imageData || null, variants, addons, recipe
      };
      try {
        DB.update(s => {
          if (isNew) s.products.push({ id: U.uid('p'), createdAt: new Date().toISOString(), ...rec });
          else Object.assign(s.products.find(x => x.id === p.id), rec);
        });
        ctx.close(); UI.toast(isNew ? rec.name + ' added to the menu' : 'Changes saved');
      } catch (_) { /* toasted */ }
    }
  }

  async function deleteProduct(id, ctx) {
    if (!S.guard('menu.delete')) return;
    const p = DB.product(id);
    const used = DB.state.orders.some(o => o.items.some(i => i.productId === id));
    const ok = await UI.confirm({ title: 'Delete ' + p.name + '?', message: used ? 'This product appears in past orders. Those orders keep their item names and prices, but the product will be removed from the menu permanently.' : 'This product will be removed from the menu permanently.', confirmText: 'Delete product', danger: true });
    if (!ok) return;
    DB.update(s => { s.products = s.products.filter(x => x.id !== id); });
    if (ctx) ctx.close();
    UI.toast(p.name + ' deleted', 'warn');
  }

  function categoriesModal() {
    if (!S.guard('menu.edit')) return;
    const draw = () => '<p class="muted small">Categories group products on the POS and in reports.</p><div class="list">' + DB.state.categories.map(c => {
      const n = DB.state.products.filter(p => p.categoryId === c.id).length;
      return '<div class="list-item"><input type="text" value="' + U.esc(c.icon || '') + '" data-cicon="' + c.id + '" style="width:54px;text-align:center" maxlength="4" aria-label="Icon" /><input type="text" value="' + U.esc(c.name) + '" data-cname="' + c.id + '" aria-label="Category name" /><span class="badge b-gray nowrap">' + n + ' items</span><button class="icon-btn sm ghost danger" data-cdel="' + c.id + '" title="Delete"' + (n ? ' disabled style="opacity:.35"' : '') + '>' + I('trash') + '</button></div>';
    }).join('') + '</div><div class="flex mt-12"><input type="text" id="newCatIcon" placeholder="🍕" style="width:54px;text-align:center" maxlength="4" aria-label="New category icon" /><input type="text" id="newCat" placeholder="New category name" /><button class="btn btn-soft" id="addCat">' + I('plus') + 'Add</button></div>';
    UI.modal({
      title: 'Manage categories', body: draw(),
      actions: [{ label: 'Done', cls: 'btn-primary' }],
      onMount: ctx => {
        const rebind = () => { ctx.setBody(draw()); };
        ctx.body.addEventListener('change', e => {
          const id = e.target.dataset.cname || e.target.dataset.cicon; if (!id) return;
          const v = e.target.value.trim();
          if (e.target.dataset.cname && !v) { UI.toast('Category name cannot be empty', 'warn'); rebind(); return; }
          DB.update(s => { const c = s.categories.find(x => x.id === id); if (e.target.dataset.cname) c.name = v; else c.icon = v; });
          UI.toast('Category updated');
        });
        ctx.body.addEventListener('click', async e => {
          const d = e.target.closest('[data-cdel]');
          if (d) {
            const c = DB.category(d.dataset.cdel);
            if (DB.state.products.some(p => p.categoryId === c.id)) { UI.toast('Move or delete the products in this category first', 'warn'); return; }
            const ok = await UI.confirm({ title: 'Delete category ' + c.name + '?', confirmText: 'Delete', danger: true });
            if (ok) { DB.update(s => { s.categories = s.categories.filter(x => x.id !== c.id); }); rebind(); UI.toast('Category deleted'); }
          }
          if (e.target.closest('#addCat')) {
            const name = ctx.q('#newCat').value.trim();
            if (!name) { ctx.q('#newCat').classList.add('invalid'); return; }
            if (DB.state.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) { UI.toast('Category already exists', 'warn'); return; }
            DB.update(s => s.categories.push({ id: U.uid('cat'), name, icon: ctx.q('#newCatIcon').value.trim() || '🍽️' }));
            rebind(); UI.toast('Category added');
          }
        });
      }
    });
  }

  Views.menu = {
    subtitle: 'Products, prices, variants, add-ons and recipes',
    render(el) {
      const prods = DB.state.products;
      const q = ui.q.toLowerCase();
      const list = prods.filter(p => (ui.cat === 'all' || p.categoryId === ui.cat) && (!q || p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)) &&
        (ui.avail === 'all' || (ui.avail === 'available' && p.available && !p.soldOut) || (ui.avail === 'soldout' && p.soldOut) || (ui.avail === 'off' && !p.available) || (ui.avail === 'stock' && S.productStockIssue(p))));
      const canEdit = S.can('menu.edit'), canAvail = S.can('menu.availability');
      el.innerHTML =
        '<div class="page-head"><div><h2>Menu</h2><p>' + prods.length + ' products · ' + prods.filter(p => p.available && !p.soldOut).length + ' available · ' + prods.filter(p => p.soldOut).length + ' sold out · ' + DB.state.categories.length + ' categories</p></div>' +
        '<div class="page-actions">' + (canEdit ? '<button class="btn btn-ghost" id="mCats">' + I('layers') + 'Categories</button><button class="btn btn-primary" id="mAdd">' + I('plus') + 'Add product</button>' : '') + '</div></div>' +
        '<div class="toolbar"><div class="search"><span>' + I('search') + '</span><input id="mSearch" type="search" placeholder="Search products…" value="' + U.esc(ui.q) + '" /></div>' +
        '<select id="mCat" style="width:auto">' + UI.opt('all', 'All categories', ui.cat) + DB.state.categories.map(c => UI.opt(c.id, c.name, ui.cat)).join('') + '</select>' +
        '<select id="mAvail" style="width:auto">' + [['all', 'Any availability'], ['available', 'Available'], ['soldout', 'Sold out'], ['off', 'Hidden / unavailable'], ['stock', 'Ingredient shortage']].map(([v, l]) => UI.opt(v, l, ui.avail)).join('') + '</select>' +
        UI.seg('mview', [['grid', 'Grid', 'dashboard'], ['list', 'List', 'menu']], ui.view) + '</div>' +
        (!list.length ? '<div class="card">' + UI.empty('utensils', 'No products found', 'Try a different filter, or add a new product.', canEdit ? '<button class="btn btn-primary" data-add-empty>' + I('plus') + 'Add product</button>' : '') + '</div>' :
          ui.view === 'grid'
            ? '<div class="menu-grid">' + list.map(p => {
              const ps = S.productState(p), mg = marginOf(p);
              return '<div class="card menu-card ' + (p.available && !p.soldOut ? '' : 'off') + '"><img class="m-img" src="' + S.img(p) + '" alt="" loading="lazy" />' +
                '<div class="m-body"><div class="flex between"><span class="badge b-gray">' + U.esc(S.catName(p.categoryId)) + '</span>' + (ps.label ? '<span class="badge ' + ps.cls + '">' + ps.label + '</span>' : '') + '</div>' +
                '<div class="flex" style="align-items:flex-start"><span class="veg-mark ' + (p.veg ? '' : 'nonveg') + '" style="margin-top:3px"></span><h4>' + U.esc(p.name) + '</h4></div>' +
                '<div class="small muted" style="min-height:36px">' + U.esc(p.description || '') + '</div>' +
                '<div class="flex between"><span class="bold" style="font-size:16px;color:var(--primary)">' + (p.variants.length ? p.variants.map(v => U.money0(v.price)).join(' / ') : U.money0(p.price)) + '</span><span class="small muted" title="Estimated food cost from recipe">cost ' + U.money0(mg.cost) + ' · ' + mg.pct.toFixed(0) + '% margin</span></div>' +
                '<div class="small muted">' + (p.variants.length ? p.variants.length + ' variants · ' : '') + p.addons.length + ' add-ons · ' + p.recipe.length + ' ingredients</div></div>' +
                '<div class="m-foot">' + (canAvail ? '<label class="switch small" title="Available on menu"><input type="checkbox" data-toggle="available" data-id="' + p.id + '"' + (p.available ? ' checked' : '') + ' /><span class="track"></span>On menu</label>' +
                  '<label class="check small"><input type="checkbox" data-toggle="soldOut" data-id="' + p.id + '"' + (p.soldOut ? ' checked' : '') + ' /> Sold out</label>' : '<span></span>') +
                (canEdit ? '<button class="btn btn-sm btn-soft" data-edit="' + p.id + '">' + I('edit') + 'Edit</button>' : '') + '</div></div>';
            }).join('') + '</div>'
            : '<div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Product</th><th>Category</th><th class="text-right">Price</th><th class="text-right">Food cost</th><th class="text-right">Margin</th><th>Variants / add-ons</th><th>On menu</th><th>Sold out</th><th></th></tr></thead><tbody>' +
              list.map(p => { const mg = marginOf(p), ps = S.productState(p); return '<tr><td><div class="flex"><img src="' + S.img(p) + '" alt="" style="width:40px;height:32px;border-radius:7px;object-fit:cover" /><div><div class="semibold">' + U.esc(p.name) + '</div>' + (ps.label ? '<span class="badge ' + ps.cls + '">' + ps.label + '</span>' : '') + '</div></div></td><td>' + U.esc(S.catName(p.categoryId)) + '</td>' +
                '<td class="text-right num">' + (p.variants.length ? p.variants.map(v => U.money0(v.price)).join(' / ') : U.money0(p.price)) + '</td><td class="text-right num">' + U.money(mg.cost) + '</td><td class="text-right num">' + mg.pct.toFixed(0) + '%</td><td class="small">' + p.variants.length + ' / ' + p.addons.length + '</td>' +
                '<td>' + (canAvail ? '<label class="switch"><input type="checkbox" data-toggle="available" data-id="' + p.id + '"' + (p.available ? ' checked' : '') + ' /><span class="track"></span></label>' : (p.available ? 'Yes' : 'No')) + '</td>' +
                '<td>' + (canAvail ? '<input type="checkbox" data-toggle="soldOut" data-id="' + p.id + '"' + (p.soldOut ? ' checked' : '') + ' aria-label="Sold out" />' : (p.soldOut ? 'Yes' : 'No')) + '</td>' +
                '<td><div class="actions">' + (canEdit ? '<button class="icon-btn sm ghost" data-edit="' + p.id + '" title="Edit">' + I('edit') + '</button>' : '') + (S.can('menu.delete') ? '<button class="icon-btn sm ghost danger" data-del="' + p.id + '" title="Delete">' + I('trash') + '</button>' : '') + '</div></td></tr>'; }).join('') +
              '</tbody></table></div></div>');

      el.querySelector('#mSearch').addEventListener('input', U.debounce(e => { ui.q = e.target.value; App.render(true); }, 200));
      el.querySelector('#mCat').addEventListener('change', e => { ui.cat = e.target.value; App.render(true); });
      el.querySelector('#mAvail').addEventListener('change', e => { ui.avail = e.target.value; App.render(true); });
      UI.bindSeg(el, 'mview', v => { ui.view = v; App.render(true); });
      const add = el.querySelector('#mAdd'); if (add) add.addEventListener('click', () => productForm(null));
      const cats = el.querySelector('#mCats'); if (cats) cats.addEventListener('click', categoriesModal);
      el.addEventListener('click', e => {
        const ed = e.target.closest('[data-edit]'); if (ed) productForm(DB.product(ed.dataset.edit));
        const dl = e.target.closest('[data-del]'); if (dl) deleteProduct(dl.dataset.del);
        if (e.target.closest('[data-add-empty]')) productForm(null);
      });
      el.addEventListener('change', e => {
        const t = e.target.closest('[data-toggle]'); if (!t) return;
        if (!S.guard('menu.availability')) { t.checked = !t.checked; return; }
        const key = t.dataset.toggle, val = t.checked;
        DB.update(s => { s.products.find(p => p.id === t.dataset.id)[key] = val; });
        const p = DB.product(t.dataset.id);
        UI.toast(p.name + (key === 'soldOut' ? (val ? ' marked sold out' : ' back in stock') : (val ? ' is on the menu' : ' hidden from menu')));
      });
    }
  };
})();
