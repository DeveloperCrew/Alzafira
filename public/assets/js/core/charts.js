/* Lightweight SVG charts with hover tooltips (global Charts). No external libraries. */
(function () {
  'use strict';

  const PALETTE = ['#C2410C', '#E8681A', '#3A6EA5', '#C0583B', '#7B5EA7', '#2A9D8F'];
  const tip = () => document.getElementById('tooltip');

  function showTip(e, html) {
    const t = tip();
    t.innerHTML = html; t.hidden = false;
    const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
    let x = e.clientX + pad, y = e.clientY - h - pad;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - pad;
    if (y < 8) y = e.clientY + pad;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  function hideTip() { tip().hidden = true; }

  function niceMax(v) {
    if (v <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / exp;
    const nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nf * exp;
  }
  const trim = n => (Math.round(n * 10) / 10).toString();
  const shortNum = v => v >= 1e5 ? trim(v / 1e5) + 'L' : v >= 1e3 ? trim(v / 1e3) + 'K' : String(Math.round(v));

  function axes(W, H, m, max, ticks, fmtAxis) {
    let g = '';
    for (let i = 0; i <= ticks; i++) {
      const v = max / ticks * i;
      const y = m.t + (H - m.t - m.b) * (1 - i / ticks);
      g += '<line class="grid-line" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y + '" y2="' + y + '"/>';
      g += '<text class="axis-label" x="' + (m.l - 8) + '" y="' + (y + 4) + '" text-anchor="end">' + fmtAxis(v) + '</text>';
    }
    return g;
  }

  const Charts = {
    PALETTE,

    /** Vertical bar chart. opts: {labels, values, titles, format, height, color, extra(i) → html} */
    bar(el, opts) {
      const W = Math.max(280, el.clientWidth || 600), H = opts.height || 240;
      const m = { t: 14, r: 8, b: 28, l: 48 };
      const vals = opts.values.map(v => Number(v) || 0);
      const max = niceMax(Math.max(...vals, 0) * 1.05);
      const n = vals.length, iw = W - m.l - m.r, step = iw / Math.max(1, n);
      const bw = Math.max(4, Math.min(34, step * 0.62));
      const fmt = opts.format || (v => U.moneyShort(v));
      const fmtAxis = opts.axisFormat || (v => (opts.currencyAxis === false ? '' : U.currency()) + shortNum(v));
      const every = Math.ceil(n / Math.max(1, Math.floor(iw / 44)));
      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="' + U.esc(opts.aria || 'Bar chart') + '">' + axes(W, H, m, max, 4, fmtAxis);
      vals.forEach((v, i) => {
        const x = m.l + step * i + (step - bw) / 2;
        const h = (H - m.t - m.b) * (v / max);
        const y = H - m.b - h;
        const r = Math.min(4, h, bw / 2);
        const path = h > 0 ? 'M' + x + ',' + (H - m.b) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + 'V' + (H - m.b) + 'Z' : '';
        svg += '<rect class="hit" data-i="' + i + '" x="' + (m.l + step * i) + '" y="' + m.t + '" width="' + step + '" height="' + (H - m.t - m.b) + '" fill="transparent"/>';
        if (path) svg += '<path class="bar" d="' + path + '" fill="' + (opts.colors ? opts.colors[i] : opts.color || PALETTE[0]) + '" pointer-events="none"/>';
        if (i % every === 0) svg += '<text class="axis-label" x="' + (x + bw / 2) + '" y="' + (H - 9) + '" text-anchor="middle">' + U.esc(opts.labels[i]) + '</text>';
      });
      svg += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '" stroke="#CFD9D3"/></svg>';
      el.innerHTML = '<div class="chart">' + svg + '</div>';
      el.querySelectorAll('.hit').forEach(r => {
        const i = +r.dataset.i;
        r.addEventListener('mousemove', e => showTip(e, '<div class="tt-title">' + U.esc((opts.titles || opts.labels)[i]) + '</div>' + fmt(vals[i]) + (opts.extra ? opts.extra(i) : '')));
        r.addEventListener('mouseleave', hideTip);
      });
    },

    /** Area/line chart with crosshair tooltip. opts: {labels, values, titles, format, height} */
    area(el, opts) {
      const W = Math.max(280, el.clientWidth || 600), H = opts.height || 240;
      const m = { t: 14, r: 12, b: 28, l: 48 };
      const vals = opts.values.map(v => Number(v) || 0);
      const n = vals.length;
      const max = niceMax(Math.max(...vals, 0) * 1.08);
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const X = i => m.l + (n <= 1 ? iw / 2 : iw * i / (n - 1));
      const Y = v => m.t + ih * (1 - v / max);
      const fmt = opts.format || (v => U.moneyShort(v));
      const color = opts.color || PALETTE[0];
      const every = Math.ceil(n / Math.max(1, Math.floor(iw / 44)));
      const pts = vals.map((v, i) => [X(i), Y(v)]);
      const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
      const areaPath = line + 'L' + X(n - 1) + ',' + (H - m.b) + 'L' + X(0) + ',' + (H - m.b) + 'Z';
      const gid = 'ag' + Math.random().toString(36).slice(2, 7);
      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="' + U.esc(opts.aria || 'Line chart') + '">' +
        '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".22"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>' +
        axes(W, H, m, max, 4, v => U.currency() + shortNum(v));
      svg += '<path d="' + areaPath + '" fill="url(#' + gid + ')"/>';
      svg += '<path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      opts.labels.forEach((l, i) => { if (i % every === 0) svg += '<text class="axis-label" x="' + X(i) + '" y="' + (H - 9) + '" text-anchor="middle">' + U.esc(l) + '</text>'; });
      svg += '<line class="xhair" x1="0" x2="0" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="#9FB2A8" stroke-dasharray="3 3" visibility="hidden"/>';
      svg += '<circle class="dotm" r="5" fill="' + color + '" stroke="#fff" stroke-width="2" visibility="hidden"/>';
      svg += '<rect class="overlay" x="' + m.l + '" y="' + m.t + '" width="' + iw + '" height="' + ih + '" fill="transparent"/></svg>';
      el.innerHTML = '<div class="chart">' + svg + '</div>';
      const s = el.querySelector('svg'), ov = s.querySelector('.overlay'), xh = s.querySelector('.xhair'), dot = s.querySelector('.dotm');
      ov.addEventListener('mousemove', e => {
        const rect = s.getBoundingClientRect();
        const px = (e.clientX - rect.left) * (W / rect.width);
        const i = U.clamp(Math.round((px - m.l) / (iw / Math.max(1, n - 1))), 0, n - 1);
        xh.setAttribute('x1', X(i)); xh.setAttribute('x2', X(i)); xh.setAttribute('visibility', 'visible');
        dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(vals[i])); dot.setAttribute('visibility', 'visible');
        showTip(e, '<div class="tt-title">' + U.esc((opts.titles || opts.labels)[i]) + '</div>' + fmt(vals[i]) + (opts.extra ? opts.extra(i) : ''));
      });
      ov.addEventListener('mouseleave', () => { hideTip(); xh.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
    },

    /** Donut with legend. opts: {labels, values, colors, format, centerLabel} */
    donut(el, opts) {
      const vals = opts.values.map(v => Math.max(0, Number(v) || 0));
      const total = U.sum(vals);
      const colors = opts.colors || PALETTE;
      const fmt = opts.format || (v => String(v));
      const R = 70, r = 46, C = 80;
      let svg = '<svg viewBox="0 0 160 160" role="img" aria-label="' + U.esc(opts.aria || 'Donut chart') + '">';
      if (total <= 0) {
        svg += '<circle cx="80" cy="80" r="58" fill="none" stroke="#EDF1EE" stroke-width="24"/>';
      } else {
        let a0 = -Math.PI / 2;
        vals.forEach((v, i) => {
          if (v <= 0) return;
          const frac = v / total;
          const a1 = a0 + frac * Math.PI * 2;
          const large = a1 - a0 > Math.PI ? 1 : 0;
          let d;
          if (frac >= 0.9999) {
            d = 'M' + C + ',' + (C - R) + 'A' + R + ',' + R + ' 0 1 1 ' + (C - 0.01) + ',' + (C - R) + 'L' + (C - 0.01) + ',' + (C - r) + 'A' + r + ',' + r + ' 0 1 0 ' + C + ',' + (C - r) + 'Z';
          } else {
            const p = (rad, a) => [C + rad * Math.cos(a), C + rad * Math.sin(a)];
            const [x0, y0] = p(R, a0), [x1, y1] = p(R, a1), [x2, y2] = p(r, a1), [x3, y3] = p(r, a0);
            d = 'M' + x0 + ',' + y0 + 'A' + R + ',' + R + ' 0 ' + large + ' 1 ' + x1 + ',' + y1 + 'L' + x2 + ',' + y2 + 'A' + r + ',' + r + ' 0 ' + large + ' 0 ' + x3 + ',' + y3 + 'Z';
          }
          svg += '<path class="seg" data-i="' + i + '" d="' + d + '" fill="' + colors[i % colors.length] + '" stroke="#fff" stroke-width="2" style="cursor:pointer;transition:opacity .15s"/>';
          a0 = a1;
        });
      }
      svg += '<text x="80" y="76" text-anchor="middle" style="font:800 19px var(--font);fill:var(--text)">' + U.esc(opts.centerValue !== undefined ? opts.centerValue : fmt(total)) + '</text>';
      svg += '<text x="80" y="95" text-anchor="middle" class="axis-label">' + U.esc(opts.centerLabel || 'Total') + '</text></svg>';
      const legend = opts.labels.map((l, i) => '<div class="row"><span class="sw" style="background:' + colors[i % colors.length] + '"></span><span>' + U.esc(l) + '</span><span class="v">' + fmt(vals[i]) + '<span class="muted small" style="font-weight:500;display:inline-block;min-width:44px;text-align:right">' + (total ? Math.round(vals[i] / total * 100) : 0) + '%</span></span></div>').join('');
      el.innerHTML = '<div class="donut-wrap"><div class="chart">' + svg + '</div><div class="donut-legend">' + legend + '</div></div>';
      el.querySelectorAll('.seg').forEach(p => {
        const i = +p.dataset.i;
        p.addEventListener('mousemove', e => { p.style.opacity = .82; showTip(e, '<div class="tt-title">' + U.esc(opts.labels[i]) + '</div>' + fmt(vals[i]) + ' · ' + Math.round(vals[i] / total * 100) + '%'); });
        p.addEventListener('mouseleave', () => { p.style.opacity = 1; hideTip(); });
      });
    },

    /** Horizontal ranked bars in HTML. rows: [{label, value, display, sub}] */
    hbars(rows, color = PALETTE[0]) {
      const max = Math.max(1, ...rows.map(r => r.value));
      return '<div class="hbar">' + rows.map(r =>
        '<div class="hbar-row"><span class="truncate" title="' + U.esc(r.label) + '">' + U.esc(r.label) + '</span>' +
        '<div class="track"><div class="fill" style="width:' + Math.max(2, r.value / max * 100) + '%;background:' + (r.color || color) + '"></div></div>' +
        '<span class="num bold small">' + (r.display !== undefined ? r.display : r.value) + '</span></div>').join('') + '</div>';
    },
    hideTip
  };

  window.Charts = Charts;
})();
