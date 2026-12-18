/* Receipt / invoice and KOT rendering, printing & downloading (global Receipt) */
(function () {
  'use strict';

  const RECEIPT_CSS = `
    body{margin:0;background:#f1f1f1;font-family:"Courier New",ui-monospace,monospace}
    .receipt{font-family:"Courier New",ui-monospace,monospace;font-size:12px;color:#000;max-width:320px;margin:20px auto;background:#fff;padding:16px;line-height:1.45}
    .r-center{text-align:center}.r-brand{font-family:Arial,Helvetica,sans-serif;font-weight:800;font-size:17px;letter-spacing:.02em}
    .r-logo{width:48px;height:48px;margin:0 auto 6px;display:block;border-radius:10px}
    .r-hr{border-top:1px dashed #000;margin:8px 0}table{width:100%;border-collapse:collapse;font-size:12px}
    td,th{padding:2px 0;vertical-align:top}th{text-align:left;border-bottom:1px dashed #000}
    .r-right{text-align:right}.r-total{font-size:15px;font-weight:800}.r-mod{font-size:10.5px;color:#333}
    @media print{body{background:#fff}.receipt{margin:0 auto}}`;

  const LOGO_DATA = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">   <defs>     <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">       <stop offset="0" stop-color="#FFAB66"/>       <stop offset="1" stop-color="#E8681A"/>     </linearGradient>   </defs>   <rect width="64" height="64" rx="16" fill="#2A1610"/>   <circle cx="32" cy="32" r="23" fill="none" stroke="url(#g)" stroke-width="2"/>   <!-- crescent dome -->   <path d="M20 34c0-7 5.4-12.5 12-12.5S44 27 44 34" fill="none" stroke="url(#g)" stroke-width="2.6" stroke-linecap="round"/>   <path d="M32 21.5V16" stroke="url(#g)" stroke-width="2.4" stroke-linecap="round"/>   <circle cx="32" cy="14.6" r="1.8" fill="url(#g)"/>   <!-- grill lines -->   <path d="M17 38h30M19.5 43h25M23 48h18" stroke="#FAEEE8" stroke-width="2.4" stroke-linecap="round"/> </svg> `);
  const logoSrc = () => DB.state.settings.logo || LOGO_DATA;

  const Receipt = {
    /** Customer receipt / tax invoice */
    html(o, opts = {}) {
      const st = DB.state.settings;
      const t = S.totals(o);
      const e = U.esc;
      const rows = o.items.map(i =>
        '<tr><td>' + e(i.name) + (i.variant ? ' <span class="r-mod">(' + e(i.variant) + ')</span>' : '') +
        (i.addons.length ? '<div class="r-mod">+ ' + i.addons.map(a => e(a.name)).join(', ') + '</div>' : '') +
        '</td><td class="r-right">' + i.qty + '</td><td class="r-right">' + U.money(i.unitPrice) + '</td><td class="r-right">' + U.money(i.unitPrice * i.qty) + '</td></tr>').join('');
      const pays = o.payments.map(p => '<tr><td>Paid · ' + e(p.method) + (p.ref ? ' <span class="r-mod">' + e(p.ref) + '</span>' : '') + '</td><td class="r-right">' + U.money(p.amount) + '</td></tr>').join('');
      const refunds = o.refunds.map(r => '<tr><td>Refund · ' + e(r.method) + '</td><td class="r-right">−' + U.money(r.amount) + '</td></tr>').join('');
      const cashTendered = o.payments.filter(p => p.method === 'Cash' && p.tendered && p.tendered > p.amount);
      const status = S.payStatus(o);
      const src = opts.absoluteLogo ? opts.absoluteLogo : logoSrc();
      return '<div class="receipt">' +
        '<div class="r-center"><img class="r-logo" src="' + e(src) + '" alt="" />' +
        '<div class="r-brand">' + e(st.name) + '</div>' +
        (st.tagline ? '<div>' + e(st.tagline) + '</div>' : '') +
        '<div>' + e(st.address) + '</div><div>Ph: ' + e(st.phone) + '</div>' + (st.gstin ? '<div>GSTIN: ' + e(st.gstin) + '</div>' : '') + '</div>' +
        '<div class="r-hr"></div><div class="r-center"><b>' + (t.due > 0 ? 'BILL / PROFORMA' : 'TAX INVOICE') + '</b></div><div class="r-hr"></div>' +
        '<table><tr><td>Invoice</td><td class="r-right">' + e(o.invoiceNo || 'Not generated') + '</td></tr>' +
        '<tr><td>Order</td><td class="r-right">' + e(o.orderNo) + '</td></tr>' +
        '<tr><td>Date</td><td class="r-right">' + e(U.fmtDateTime(o.billedAt || o.createdAt)) + '</td></tr>' +
        '<tr><td>Type</td><td class="r-right">' + e(S.TYPE_META[o.type].label) + (o.tableId ? ' · ' + e(S.tableLabel(o.tableId)) : '') + '</td></tr>' +
        (o.customer && o.customer.name ? '<tr><td>Customer</td><td class="r-right">' + e(o.customer.name) + '</td></tr>' : '') +
        (o.customer && o.customer.phone ? '<tr><td>Phone</td><td class="r-right">' + e(o.customer.phone) + '</td></tr>' : '') +
        (o.type === 'delivery' && o.delivery ? '<tr><td colspan="2">Deliver to: ' + e(o.delivery.address) + '</td></tr>' : '') +
        '<tr><td>Served by</td><td class="r-right">' + e(S.staffName(o.createdBy)) + '</td></tr></table>' +
        '<div class="r-hr"></div><table><thead><tr><th>Item</th><th class="r-right">Qty</th><th class="r-right">Rate</th><th class="r-right">Amt</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div class="r-hr"></div><table>' +
        '<tr><td>Subtotal</td><td class="r-right">' + U.money(t.subtotal) + '</td></tr>' +
        (t.discount ? '<tr><td>Discount' + (o.discount.type === 'percent' ? ' (' + o.discount.value + '%)' : '') + '</td><td class="r-right">−' + U.money(t.discount) + '</td></tr>' : '') +
        (t.service ? '<tr><td>Service charge (' + o.serviceRate + '%)</td><td class="r-right">' + U.money(t.service) + '</td></tr>' : '') +
        '<tr><td>CGST (' + (o.taxRate / 2) + '%)</td><td class="r-right">' + U.money(t.cgst) + '</td></tr>' +
        '<tr><td>SGST (' + (o.taxRate / 2) + '%)</td><td class="r-right">' + U.money(t.sgst) + '</td></tr>' +
        (t.delivery ? '<tr><td>Delivery charge</td><td class="r-right">' + U.money(t.delivery) + '</td></tr>' : '') +
        '</table><div class="r-hr"></div><table><tr class="r-total"><td>TOTAL</td><td class="r-right">' + U.money(t.grand) + '</td></tr></table><div class="r-hr"></div>' +
        '<table>' + (pays || '<tr><td>Payment</td><td class="r-right">Pending</td></tr>') + refunds +
        cashTendered.map(p => '<tr><td class="r-mod">Cash tendered ' + U.money(p.tendered) + '</td><td class="r-right r-mod">Change ' + U.money(p.tendered - p.amount) + '</td></tr>').join('') +
        (t.due > 0 ? '<tr><td><b>Balance due</b></td><td class="r-right"><b>' + U.money(t.due) + '</b></td></tr>' : '') +
        '<tr><td>Status</td><td class="r-right">' + e(S.PAY_STATUS[status].label.toUpperCase()) + '</td></tr></table>' +
        '<div class="r-hr"></div><div class="r-center">' + e(st.receiptFooter || '') + '</div>' +
        '<div class="r-center r-mod" style="margin-top:6px">Demo receipt · payments are simulated</div></div>';
    },

    /** Kitchen order ticket */
    kotHtml(kot) {
      const o = DB.order(kot.orderId);
      if (!o) return '';
      const items = o.items.filter(i => kot.itemIds.includes(i.id));
      const e = U.esc;
      return '<div class="receipt"><div class="r-center"><div class="r-brand">KITCHEN ORDER TICKET</div><div>KOT #' + kot.kotNo + ' · ' + e(o.orderNo) + '</div></div><div class="r-hr"></div>' +
        '<table><tr><td>' + e(S.TYPE_META[o.type].label) + (o.tableId ? ' · Table ' + e(S.tableLabel(o.tableId)) : '') + '</td><td class="r-right">' + e(U.fmtTime(kot.createdAt)) + '</td></tr></table><div class="r-hr"></div>' +
        '<table>' + items.map(i => '<tr><td style="width:30px"><b>' + i.qty + '×</b></td><td><b>' + e(i.name) + '</b>' + (i.variant ? ' (' + e(i.variant) + ')' : '') +
          (i.addons.length ? '<div class="r-mod">+ ' + i.addons.map(a => e(a.name)).join(', ') + '</div>' : '') + (i.note ? '<div class="r-mod">» ' + e(i.note) + '</div>' : '') + '</td></tr>').join('') + '</table>' +
        (o.notes ? '<div class="r-hr"></div><div><b>Note:</b> ' + e(o.notes) + '</div>' : '') + '</div>';
    },

    print(o) { UI.print(Receipt.html(o), 'receipt-mode'); },
    printKot(kot) { UI.print(Receipt.kotHtml(kot), 'receipt-mode'); },

    /** Download a standalone HTML receipt (open & "Save as PDF" from any browser) */
    download(o) {
      const logo = DB.state.settings.logo || LOGO_DATA;
      const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Receipt ' + U.esc(o.invoiceNo || o.orderNo) + '</title><style>' + RECEIPT_CSS + '</style></head><body>' + Receipt.html(o, { absoluteLogo: logo }) + '</body></html>';
      U.download('receipt-' + (o.invoiceNo || o.orderNo) + '.html', html, 'text/html');
      UI.toast('Receipt downloaded');
    }
  };

  window.Receipt = Receipt;
})();
