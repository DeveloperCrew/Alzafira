/* UI primitives: toasts, modals, drawers, confirm dialogs, empty states (global UI) */
(function () {
  'use strict';

  const root = () => document.getElementById('modalRoot');
  const stack = [];

  const UI = {
    toast(message, type = 'success', ms = 3200) {
      const icons = { success: 'check', error: 'alert', warn: 'alert', info: 'info' };
      const el = document.createElement('div');
      el.className = 'toast ' + type;
      el.setAttribute('role', type === 'error' ? 'alert' : 'status');
      el.innerHTML = '<span class="t-icon">' + I(icons[type] || 'info') + '</span><div class="grow">' + U.esc(message) + '</div>';
      const rootEl = document.getElementById('toastRoot');
      rootEl.appendChild(el);
      while (rootEl.children.length > 4) rootEl.firstChild.remove();
      const close = () => { el.classList.add('leaving'); setTimeout(() => el.remove(), 260); };
      el.addEventListener('click', close);
      setTimeout(close, ms);
    },

    /**
     * Open a modal.
     * opts: { title, sub, body, size: 'sm'|'lg'|'xl', footer (html) | actions:[{label, cls, id, onClick(ctx)}], onMount(ctx), onClose, drawer:true }
     * ctx: { el, body, close(), q(sel), qa(sel) }
     */
    modal(opts) {
      const wrap = document.createElement('div');
      const isDrawer = !!opts.drawer;
      wrap.innerHTML = isDrawer
        ? '<div class="drawer-backdrop"></div><aside class="drawer ' + (opts.size === 'wide' ? 'wide' : '') + '" role="dialog" aria-modal="true"></aside>'
        : '<div class="modal-backdrop"><div class="modal ' + (opts.size || '') + '" role="dialog" aria-modal="true"></div></div>';
      const box = wrap.querySelector(isDrawer ? '.drawer' : '.modal');
      box.innerHTML =
        '<div class="modal-head"><div class="grow"><h3>' + U.esc(opts.title || '') + '</h3>' + (opts.sub ? '<div class="sub">' + opts.sub + '</div>' : '') + '</div>' +
        (opts.headExtra || '') + '<button class="icon-btn sm ghost" data-close aria-label="Close">' + I('x') + '</button></div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        ((opts.actions && opts.actions.length) || opts.footer ? '<div class="modal-foot">' + (opts.footer || '') + '</div>' : '');
      root().appendChild(wrap);
      const prevFocus = document.activeElement;
      const ctx = {
        el: box, wrap,
        body: box.querySelector('.modal-body'),
        q: sel => box.querySelector(sel),
        qa: sel => Array.from(box.querySelectorAll(sel)),
        close: () => {
          const i = stack.indexOf(ctx); if (i >= 0) stack.splice(i, 1);
          wrap.remove();
          if (opts.onClose) opts.onClose();
          if (prevFocus && prevFocus.focus && document.body.contains(prevFocus)) prevFocus.focus({ preventScroll: true });
        },
        setBody(html) { ctx.body.innerHTML = html; }
      };
      if (opts.actions) {
        const foot = box.querySelector('.modal-foot');
        opts.actions.forEach(a => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn ' + (a.cls || '') + (a.left ? ' left' : '');
          b.innerHTML = (a.icon ? I(a.icon) : '') + U.esc(a.label);
          if (a.id) b.id = a.id;
          b.addEventListener('click', async () => {
            if (!a.onClick) return ctx.close();
            if (b.disabled) return;
            try { const r = await a.onClick(ctx, b); if (r !== false && a.closes !== false) { /* handler closes explicitly when needed */ } } catch (e) { if (!e.userMessage) console.error(e); }
          });
          foot.appendChild(b);
        });
      }
      box.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', ctx.close));
      const backdrop = wrap.querySelector(isDrawer ? '.drawer-backdrop' : '.modal-backdrop');
      backdrop.addEventListener('mousedown', e => { if (e.target === backdrop && !opts.persistent) ctx.close(); });
      stack.push(ctx);
      if (opts.onMount) opts.onMount(ctx);
      setTimeout(() => {
        const f = box.querySelector('[autofocus]') || box.querySelector('.modal-body input:not([type=hidden]):not([type=checkbox]):not([type=radio]), .modal-body select, .modal-body textarea');
        if (f && !opts.noAutofocus) f.focus(); else box.querySelector('[data-close]').focus();
      }, 30);
      return ctx;
    },
    drawer(opts) { return UI.modal({ ...opts, drawer: true }); },
    closeTop() { const top = stack[stack.length - 1]; if (top) top.close(); },
    hasOpen() { return stack.length > 0; },
    closeAll() { while (stack.length) stack[stack.length - 1].close(); },

    /** Promise-based confirm dialog */
    confirm({ title = 'Are you sure?', message = '', confirmText = 'Confirm', cancelText = 'Cancel', danger = false, icon, extra = '' } = {}) {
      return new Promise(resolve => {
        let done = false;
        const m = UI.modal({
          size: 'sm', title,
          body: '<div class="confirm-icon ' + (danger ? 'danger' : '') + '">' + I(icon || (danger ? 'alert' : 'info')) + '</div><p class="text-2">' + message + '</p>' + extra,
          actions: [
            { label: cancelText, cls: 'btn-ghost', onClick: ctx => { done = true; ctx.close(); resolve(false); } },
            { label: confirmText, cls: danger ? 'btn-danger solid' : 'btn-primary', id: 'confirmOk', onClick: ctx => { done = true; const data = {}; ctx.qa('input,select,textarea').forEach(i => { data[i.name] = i.type === 'checkbox' ? i.checked : i.value; }); ctx.close(); resolve(extra ? data : true); } }
          ],
          noAutofocus: true,
          onMount: ctx => setTimeout(() => (ctx.q('input,textarea') || ctx.q('#confirmOk')).focus(), 40),
          onClose: () => { if (!done) resolve(false); }
        });
        return m;
      });
    },

    /** Ask for a short text input. Resolves to string or null */
    prompt({ title, label, placeholder = '', value = '', confirmText = 'Save', required = true, textarea = false }) {
      return new Promise(resolve => {
        let done = false;
        UI.modal({
          size: 'sm', title,
          body: '<form class="field" onsubmit="return false"><label>' + U.esc(label) + '</label>' +
            (textarea ? '<textarea name="v" placeholder="' + U.esc(placeholder) + '">' + U.esc(value) + '</textarea>' : '<input type="text" name="v" value="' + U.esc(value) + '" placeholder="' + U.esc(placeholder) + '" />') + '</form>',
          actions: [
            { label: 'Cancel', cls: 'btn-ghost', onClick: ctx => { done = true; ctx.close(); resolve(null); } },
            { label: confirmText, cls: 'btn-primary', onClick: ctx => {
              const v = ctx.q('[name=v]').value.trim();
              if (required && !v) { ctx.q('[name=v]').classList.add('invalid'); ctx.q('[name=v]').focus(); return; }
              done = true; ctx.close(); resolve(v);
            } }
          ],
          onMount: ctx => { const inp = ctx.q('[name=v]'); inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !textarea) { e.preventDefault(); ctx.el.querySelector('.modal-foot .btn-primary').click(); } }); },
          onClose: () => { if (!done) resolve(null); }
        });
      });
    },

    empty(icon, title, text = '', action = '') {
      return '<div class="empty"><div class="empty-icon">' + I(icon) + '</div><h4>' + U.esc(title) + '</h4>' + (text ? '<p>' + text + '</p>' : '') + action + '</div>';
    },

    skeleton() {
      return '<div class="skeleton-page"><div class="skeleton" style="height:34px;width:240px"></div>' +
        '<div class="kpi-grid">' + '<div class="skeleton" style="height:104px"></div>'.repeat(4) + '</div>' +
        '<div class="grid grid-dash"><div class="skeleton" style="height:300px"></div><div class="skeleton" style="height:300px"></div></div></div>';
    },

    /** Small helpers for building markup */
    opt(value, label, selected) { return '<option value="' + U.esc(value) + '"' + (String(selected) === String(value) ? ' selected' : '') + '>' + U.esc(label) + '</option>'; },
    options(list, selected, valueKey = 'id', labelKey = 'name') { return list.map(x => typeof x === 'string' ? UI.opt(x, x, selected) : UI.opt(x[valueKey], x[labelKey], selected)).join(''); },
    seg(name, items, active) {
      return '<div class="seg" data-seg="' + name + '">' + items.map(([v, l, icon]) => '<button type="button" data-val="' + U.esc(v) + '" class="' + (String(v) === String(active) ? 'active' : '') + '">' + (icon ? I(icon) : '') + U.esc(l) + '</button>').join('') + '</div>';
    },
    switch(name, checked, label = '') {
      return '<label class="switch"><input type="checkbox" name="' + name + '"' + (checked ? ' checked' : '') + ' /><span class="track"></span>' + (label ? '<span>' + U.esc(label) + '</span>' : '') + '</label>';
    },
    avatar(name, cls = '') { return '<span class="avatar ' + cls + '" style="background:' + U.colorFor(name) + '">' + U.esc(U.initials(name)) + '</span>'; },
    kpi({ label, value, sub = '', icon = 'chart', tone = '', cls = '', action = '' }) {
      return '<div class="kpi ' + cls + '"' + (action ? ' data-action="' + action + '" role="button" tabindex="0"' : '') + '><div class="kpi-top"><span class="kpi-label">' + U.esc(label) + '</span><span class="kpi-icon ' + tone + '">' + I(icon) + '</span></div>' +
        '<div class="kpi-value">' + value + '</div>' + (sub ? '<div class="kpi-sub">' + sub + '</div>' : '') + '</div>';
    },

    /** Date range filter control used by dashboard & reports */
    rangeControl(state) {
      return '<div class="flex flex-wrap" data-range-control>' +
        UI.seg('range', [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['custom', 'Custom']], state.preset) +
        '<div class="flex ' + (state.preset === 'custom' ? '' : 'hidden') + '" data-custom-range>' +
        '<input type="date" class="input-sm" style="width:150px" data-range-from value="' + (state.from || U.dayKey(U.addDays(new Date(), -6))) + '" max="' + U.dayKey(new Date()) + '" aria-label="From date" />' +
        '<span class="muted small">to</span>' +
        '<input type="date" class="input-sm" style="width:150px" data-range-to value="' + (state.to || U.dayKey(new Date())) + '" max="' + U.dayKey(new Date()) + '" aria-label="To date" /></div></div>';
    },
    /** Wire a range control. onChange(stateObj) */
    bindRange(container, state, onChange) {
      const ctl = container.querySelector('[data-range-control]');
      if (!ctl) return;
      ctl.querySelectorAll('[data-seg=range] button').forEach(b => b.addEventListener('click', () => {
        state.preset = b.dataset.val;
        if (state.preset === 'custom') { state.from = ctl.querySelector('[data-range-from]').value; state.to = ctl.querySelector('[data-range-to]').value; }
        onChange(state);
      }));
      ['from', 'to'].forEach(k => {
        const inp = ctl.querySelector('[data-range-' + k + ']');
        inp.addEventListener('change', () => { state.from = ctl.querySelector('[data-range-from]').value; state.to = ctl.querySelector('[data-range-to]').value; state.preset = 'custom'; onChange(state); });
      });
    },

    /** Simple segmented control binding (delegated) */
    bindSeg(container, name, onChange) {
      container.querySelectorAll('[data-seg="' + name + '"] button').forEach(b => b.addEventListener('click', () => {
        b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
        onChange(b.dataset.val);
      }));
    },

    /** Print arbitrary HTML via the hidden print area */
    print(html, mode = '') {
      const area = document.getElementById('printArea');
      area.className = 'print-area ' + mode;
      area.innerHTML = html;
      const imgs = Array.from(area.querySelectorAll('img'));
      Promise.all(imgs.map(img => img.complete ? 1 : new Promise(r => { img.onload = img.onerror = r; }))).then(() => {
        setTimeout(() => { window.print(); }, 60);
      });
    }
  };

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && stack.length) { e.preventDefault(); UI.closeTop(); }
  });

  window.UI = UI;
})();
