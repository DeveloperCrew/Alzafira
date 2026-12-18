/* Utility helpers (global U) */
(function () {
  'use strict';

  const pad = (n, l = 2) => String(n).padStart(l, '0');

  const U = {
    pad,

    uid(prefix = 'id') {
      return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    },

    esc(v) {
      if (v === null || v === undefined) return '';
      return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },

    round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; },
    round3(n) { return Math.round((Number(n) + Number.EPSILON) * 1000) / 1000; },
    clamp(n, a, b) { return Math.min(b, Math.max(a, n)); },
    sum(arr, fn) { return arr.reduce((s, x) => s + (fn ? Number(fn(x)) || 0 : Number(x) || 0), 0); },

    groupBy(arr, fn) {
      const m = {};
      arr.forEach(x => { const k = fn(x); (m[k] = m[k] || []).push(x); });
      return m;
    },

    sortBy(arr, fn, dir = 1) {
      return arr.slice().sort((a, b) => { const x = fn(a), y = fn(b); return x < y ? -dir : x > y ? dir : 0; });
    },

    currency() { return (window.DB && DB.state && DB.state.settings.currency) || '₹'; },

    money(n, dec = 2) {
      const v = Number(n) || 0;
      const s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      return (v < 0 ? '−' : '') + U.currency() + s;
    },
    money0(n) { return U.money(Math.round(Number(n) || 0), 0); },
    moneyShort(n) {
      const v = Number(n) || 0, a = Math.abs(v), c = U.currency();
      const sign = v < 0 ? '−' : '';
      if (a >= 1e7) return sign + c + (a / 1e7).toFixed(2) + 'Cr';
      if (a >= 1e5) return sign + c + (a / 1e5).toFixed(2) + 'L';
      if (a >= 1e4) return sign + c + (a / 1e3).toFixed(1) + 'K';
      return sign + c + Math.round(a).toLocaleString('en-IN');
    },
    qty(n, unit) {
      const v = U.round3(n);
      return v.toLocaleString('en-IN', { maximumFractionDigits: 3 }) + (unit ? ' ' + unit : '');
    },
    pct(n, dec = 1) { return (Number(n) || 0).toFixed(dec) + '%'; },

    /* ----- Dates ----- */
    dayKey(d) { d = new Date(d); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); },
    parseDay(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); },
    startOfDay(d) { d = new Date(d); d.setHours(0, 0, 0, 0); return d; },
    endOfDay(d) { d = new Date(d); d.setHours(23, 59, 59, 999); return d; },
    addDays(d, n) { d = new Date(d); d.setDate(d.getDate() + n); return d; },
    addMinutes(d, n) { return new Date(new Date(d).getTime() + n * 60000); },
    timeHM(d) { d = new Date(d); return pad(d.getHours()) + ':' + pad(d.getMinutes()); },
    combine(dayKey, hm) { const d = U.parseDay(dayKey); const [h, m] = (hm || '00:00').split(':').map(Number); d.setHours(h, m, 0, 0); return d; },
    minutesOf(hm) { const [h, m] = (hm || '0:0').split(':').map(Number); return h * 60 + m; },

    fmtDate(d) { if (!d) return '—'; return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); },
    fmtDateShort(d) { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }); },
    fmtTime(d) { if (!d) return '—'; return new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }); },
    fmtDateTime(d) { if (!d) return '—'; return U.fmtDate(d) + ', ' + U.fmtTime(d); },
    fmtHM(hm) { if (!hm) return '—'; const [h, m] = hm.split(':').map(Number); const d = new Date(); d.setHours(h, m); return U.fmtTime(d); },
    weekday(d) { return new Date(d).toLocaleDateString('en-IN', { weekday: 'short' }); },

    relTime(d) {
      const diff = (Date.now() - new Date(d).getTime()) / 1000;
      if (diff < 45) return 'just now';
      if (diff < 3600) return Math.round(diff / 60) + ' min ago';
      if (diff < 86400) return Math.round(diff / 3600) + ' h ago';
      if (diff < 86400 * 7) return Math.round(diff / 86400) + ' d ago';
      return U.fmtDate(d);
    },
    duration(ms) {
      const m = Math.max(0, Math.floor(ms / 60000));
      if (m < 60) return m + 'm';
      return Math.floor(m / 60) + 'h ' + pad(m % 60) + 'm';
    },
    clockElapsed(ms) {
      const s = Math.max(0, Math.floor(ms / 1000));
      const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
      return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(sec);
    },

    /** Resolve a named date range to {start, end, label} */
    range(preset, from, to) {
      const now = new Date();
      let start, end, label;
      switch (preset) {
        case 'yesterday': start = U.startOfDay(U.addDays(now, -1)); end = U.endOfDay(start); label = 'Yesterday'; break;
        case 'week': {
          const d = U.startOfDay(now); const wd = (d.getDay() + 6) % 7; // Monday start
          start = U.addDays(d, -wd); end = U.endOfDay(now); label = 'This week'; break;
        }
        case 'month': start = new Date(now.getFullYear(), now.getMonth(), 1); end = U.endOfDay(now); label = 'This month'; break;
        case 'last30': start = U.startOfDay(U.addDays(now, -29)); end = U.endOfDay(now); label = 'Last 30 days'; break;
        case 'custom': {
          start = from ? U.startOfDay(U.parseDay(from)) : U.startOfDay(now);
          end = to ? U.endOfDay(U.parseDay(to)) : U.endOfDay(now);
          if (end < start) { const t = start; start = U.startOfDay(end); end = U.endOfDay(t); }
          label = U.fmtDateShort(start) + ' – ' + U.fmtDateShort(end); break;
        }
        default: start = U.startOfDay(now); end = U.endOfDay(now); label = 'Today';
      }
      const days = Math.round((U.startOfDay(end) - start) / 86400000) + 1;
      return { start, end, label, days, preset };
    },
    inRange(d, r) { const t = new Date(d).getTime(); return t >= r.start.getTime() && t <= r.end.getTime(); },
    eachDay(r) { const out = []; let d = U.startOfDay(r.start); while (d <= r.end) { out.push(U.dayKey(d)); d = U.addDays(d, 1); } return out; },

    debounce(fn, ms = 200) { let t; return function (...a) { clearTimeout(t); t = setTimeout(() => fn.apply(this, a), ms); }; },
    clone(o) { return JSON.parse(JSON.stringify(o)); },
    initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join(''); },
    colorFor(str) {
      const colors = ['#1E7A50', '#2F5F95', '#B7791F', '#C0583B', '#7B5EA7', '#2A9D8F', '#24563F', '#8A5A2B'];
      let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      return colors[h % colors.length];
    },
    phoneOk(p) { return /^[+]?[\d\s-]{8,15}$/.test(String(p || '').trim()); },
    emailOk(e) { return !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); },

    /* ----- Files / export ----- */
    download(filename, content, mime = 'text/plain') {
      const blob = content instanceof Blob ? content : new Blob([content], { type: mime + ';charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    },
    toCSV(columns, rows) {
      const cell = v => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      const head = columns.map(c => cell(c.label)).join(',');
      const body = rows.map(r => columns.map(c => cell(c.csv ? c.csv(r) : (c.value ? c.value(r) : r[c.key]))).join(',')).join('\n');
      return '﻿' + head + '\n' + body;
    },
    /** Read an image file, downscale to maxW and return a JPEG data URL (keeps LocalStorage small). */
    readImage(file, maxW = 480) {
      return new Promise((resolve, reject) => {
        if (!file) return reject(new Error('No file'));
        if (!/^image\//.test(file.type)) return reject(new Error('Please choose an image file'));
        if (file.size > 8 * 1024 * 1024) return reject(new Error('Image is larger than 8 MB'));
        const fr = new FileReader();
        fr.onerror = () => reject(new Error('Could not read file'));
        fr.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Unsupported image'));
          img.onload = () => {
            const scale = Math.min(1, maxW / img.width);
            const c = document.createElement('canvas');
            c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            resolve(c.toDataURL(file.type === 'image/png' && maxW <= 200 ? 'image/png' : 'image/jpeg', 0.82));
          };
          img.src = fr.result;
        };
        fr.readAsDataURL(file);
      });
    },

    /** Deterministic PRNG (for demo data) */
    rng(seed) {
      let a = seed >>> 0;
      const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
      f.pick = arr => arr[Math.floor(f() * arr.length)];
      f.weighted = (arr, w) => { const tot = w.reduce((s, x) => s + x, 0); let r = f() * tot; for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };
      return f;
    },

    /** Read the values of a form as an object. Checkbox → boolean, number inputs → number */
    formData(form) {
      const out = {};
      form.querySelectorAll('input[name], select[name], textarea[name]').forEach(el => {
        if (el.type === 'checkbox') out[el.name] = el.checked;
        else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
        else if (el.type === 'number') out[el.name] = el.value === '' ? '' : Number(el.value);
        else if (el.type === 'file') { /* handled separately */ }
        else out[el.name] = el.value.trim();
      });
      return out;
    },

    /**
     * Validate a form. rules: { fieldName: fn(value, data) => errorString | '' }
     * Also enforces `required`, min/max on number inputs. Returns true when valid.
     */
    validate(form, rules = {}) {
      form.querySelectorAll('.field-error').forEach(e => e.remove());
      form.querySelectorAll('.invalid').forEach(e => e.classList.remove('invalid'));
      const data = U.formData(form);
      let first = null;
      const fail = (el, msg) => {
        el.classList.add('invalid');
        const err = document.createElement('div'); err.className = 'field-error'; err.textContent = msg;
        (el.closest('.field') || el.parentElement).appendChild(err);
        if (!first) first = el;
      };
      form.querySelectorAll('input[name], select[name], textarea[name]').forEach(el => {
        if (el.disabled || el.type === 'file' || el.type === 'checkbox' || el.closest('.hidden')) return;
        const v = el.value.trim();
        if (el.required && v === '') return fail(el, 'This field is required');
        if (el.type === 'number' && v !== '') {
          const n = Number(v);
          if (!Number.isFinite(n)) return fail(el, 'Enter a valid number');
          if (el.min !== '' && n < Number(el.min)) return fail(el, 'Must be at least ' + el.min);
          if (el.max !== '' && n > Number(el.max)) return fail(el, 'Must be at most ' + el.max);
        }
        if (el.type === 'tel' && v !== '' && !U.phoneOk(v)) return fail(el, 'Enter a valid phone number');
        if (el.type === 'email' && v !== '' && !U.emailOk(v)) return fail(el, 'Enter a valid email');
        const r = rules[el.name];
        if (r) { const msg = r(data[el.name], data); if (msg) return fail(el, msg); }
      });
      if (first) first.focus();
      return !first;
    }
  };

  window.U = U;
})();
