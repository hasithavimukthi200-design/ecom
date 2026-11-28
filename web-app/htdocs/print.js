'use strict';
// ====== printing: invoice, receipt, packing slip, courier label ======

function printHTML(title, css, body) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentWindow.document;
  d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  *{box-sizing:border-box}body{margin:0;font-family:"Segoe UI","Nirmala UI","Iskoola Pota",Arial,sans-serif;color:#111;font-size:12px}
  table{border-collapse:collapse;width:100%}.r{text-align:right}.c{text-align:center}.b{font-weight:700}
  ${css}</style></head><body>${body}</body></html>`);
  d.close();
  const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast(e.message, true); } setTimeout(() => f.remove(), 60000); };
  setTimeout(go, 350);
}

function bizHead() {
  const s = S.settings;
  return { name: s.businessName, addr: s.address, phone: s.phone, email: s.email, vat: s.vatNo, logo: s.logo };
}
const dispDisc = o => (o.codeDisc || 0) + (o.manualDisc || 0) + (o.pointsValue || 0);
const lineAmt = l => l.qty * l.price - (l.discount || 0);

function invoiceHTML(o, proforma) {
  const s = S.settings, b = bizHead();
  let title = proforma ? t('PROFORMA INVOICE') : (s.invTitle || 'INVOICE');
  if (!proforma && s.vatEnabled && /^invoice$/i.test(title)) title = 'TAX INVOICE';
  const docNo = !proforma && o.invoiceNo ? o.invoiceNo : o.no;
  const docDate = !proforma && o.invoiceDate ? o.invoiceDate : o.date;
  const rows = o.lines.map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(l.name)}</b>${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="m">${esc(l.sku)}${l.warranty ? ' · ' + t('Warranty') + ': ' + l.warranty + ' ' + t('months') : ''}</div></td><td class="r">${l.qty}</td><td class="r">${money(l.price)}</td><td class="r">${l.discount ? money(l.discount) : ''}</td><td class="r">${money(lineAmt(l))}</td></tr>`).join('');
  const due = Math.max(0, r2(o.total - (o.returnedValue || 0) - o.paid));
  const codLine = o.payMethod === 'cod' && o.codAmount > 0 ? `<tr class="b"><td colspan="2">${t('Cash to collect on delivery')}</td><td class="r">${money(o.codAmount)}</td></tr>` : '';
  return `<div class="pg">
  <table class="hd"><tr><td style="width:60%">${b.logo ? `<img src="${esc(b.logo)}" style="max-height:64px;max-width:200px;margin-bottom:6px"><br>` : ''}<div style="font-size:18px" class="b">${esc(b.name)}</div>
    <div class="m">${esc(b.addr).replace(/\n/g, '<br>')}</div><div class="m">${esc(b.phone)} ${b.email ? '· ' + esc(b.email) : ''}</div>${b.vat ? `<div class="m">VAT No: ${esc(b.vat)}</div>` : ''}</td>
    <td class="r"><div style="font-size:22px;letter-spacing:1px" class="b">${esc(title)}</div><div># <b>${esc(docNo)}</b></div><div>${t('Date')}: ${esc(docDate)}</div>${!proforma && o.invoiceNo ? `<div class="m">${t('Order')}: ${esc(o.no)}</div>` : ''}${o.channelRef ? `<div class="m">${esc(chName(o.channel))} ref: ${esc(o.channelRef)}</div>` : ''}</td></tr></table>
  <hr>
  <table><tr><td style="width:55%"><div class="m">${t('Bill to / Ship to')}</div><div class="b" style="font-size:14px">${esc(o.cName)}</div><div>${esc(o.cAddress).replace(/\n/g, '<br>')}</div><div>${esc(o.cCity)}</div><div>${esc(o.cPhone)}</div></td>
  <td class="r"><div class="m">${t('Payment')}</div><div class="b">${esc(payLabel(o.payMethod))}</div><div class="m">${t('Status')}: ${esc(stLabel(o.status))}</div></td></tr></table>
  <table class="it"><thead><tr><th>#</th><th>${t('Item')}</th><th class="r">${t('Qty')}</th><th class="r">${t('Price')}</th><th class="r">${t('Discount')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="tot" style="width:46%;margin-left:54%"><tr><td>${t('Subtotal')}</td><td class="r">${money(o.subtotal)}</td></tr>
   ${dispDisc(o) ? `<tr><td>${t('Discounts')}${o.code ? ' (' + esc(o.code) + ')' : ''}</td><td class="r">- ${money(dispDisc(o))}</td></tr>` : ''}
   ${s.vatEnabled ? `<tr><td>VAT ${s.vatRate}%${s.vatInclusive ? ' (' + t('included') + ')' : ''}</td><td class="r">${money(o.vat)}</td></tr>` : ''}
   ${o.shipping ? `<tr><td>${t('Delivery charge')}</td><td class="r">${money(o.shipping)}</td></tr>` : ''}
   <tr class="gt"><td>${t('TOTAL')}</td><td class="r">${money(o.total)}</td></tr>
   ${o.paid ? `<tr><td>${t('Paid')}</td><td class="r">${money(o.paid)}</td></tr>` : ''}
   ${due > 0.005 ? `<tr class="b"><td>${t('Balance due')}</td><td class="r">${money(due)}</td></tr>` : ''}${codLine}</table>
  ${o.notes ? `<p class="m">${t('Notes')}: ${esc(o.notes)}</p>` : ''}
  <p class="c" style="margin-top:26px">${esc(s.invFooter)}</p>
  <table style="margin-top:40px"><tr><td style="width:45%;border-top:1px solid #333" class="c m">${t('Customer signature')}</td><td></td><td style="width:45%;border-top:1px solid #333" class="c m">${t('Authorized signature')}</td></tr></table></div>`;
}
const invoiceCSS = `@page{size:A4;margin:12mm}.pg{font-size:12px}.m{color:#555;font-size:11px}
.it th{background:#f0f2f8;text-align:left;padding:6px;border-bottom:1px solid #999;font-size:11px}.it td{padding:6px;border-bottom:1px solid #ddd;vertical-align:top}.it th.r{text-align:right}
.tot td{padding:4px 6px}.gt td{font-size:15px;font-weight:700;border-top:2px solid #222}hr{border:0;border-top:1px solid #999;margin:10px 0}`;

function receiptHTML(o) {
  const s = S.settings, b = bizHead();
  const rows = o.lines.map(l => `<div class="b">${esc(l.name)}${l.attrs ? ' ' + esc(l.attrs) : ''}</div><div class="ln"><span>${l.qty} x ${money(l.price).replace(s.currency + ' ', '')}${l.discount ? ' -' + money(l.discount).replace(s.currency + ' ', '') : ''}</span><span>${money(lineAmt(l)).replace(s.currency + ' ', '')}</span></div>`).join('');
  const due = Math.max(0, r2(o.total - (o.returnedValue || 0) - o.paid));
  return `<div class="rc">
  <div class="c">${b.logo ? `<img src="${esc(b.logo)}" style="max-width:60%;max-height:50px"><br>` : ''}<div class="b" style="font-size:14px">${esc(b.name)}</div><div>${esc(b.addr).replace(/\n/g, '<br>')}</div><div>${esc(b.phone)}</div>${b.vat ? `<div>VAT: ${esc(b.vat)}</div>` : ''}</div>
  <div class="dash"></div><div class="ln"><span>${esc(o.no)}</span><span>${esc(o.date)}</span></div><div>${esc(o.cName)} ${o.cPhone ? ' · ' + esc(o.cPhone) : ''}</div><div class="dash"></div>
  ${rows}<div class="dash"></div>
  <div class="ln"><span>${t('Subtotal')}</span><span>${money(o.subtotal).replace(s.currency + ' ', '')}</span></div>
  ${dispDisc(o) ? `<div class="ln"><span>${t('Discounts')}</span><span>-${money(dispDisc(o)).replace(s.currency + ' ', '')}</span></div>` : ''}
  ${s.vatEnabled ? `<div class="ln"><span>VAT ${s.vatRate}%</span><span>${money(o.vat).replace(s.currency + ' ', '')}</span></div>` : ''}
  ${o.shipping ? `<div class="ln"><span>${t('Delivery charge')}</span><span>${money(o.shipping).replace(s.currency + ' ', '')}</span></div>` : ''}
  <div class="ln b" style="font-size:14px"><span>${t('TOTAL')} (${esc(s.currency)})</span><span>${money(o.total).replace(s.currency + ' ', '')}</span></div>
  <div class="ln"><span>${esc(payLabel(o.payMethod))}</span><span>${money(o.paid).replace(s.currency + ' ', '')}</span></div>
  ${due > 0.005 ? `<div class="ln b"><span>${t('Balance due')}</span><span>${money(due).replace(s.currency + ' ', '')}</span></div>` : ''}
  <div class="dash"></div><div class="c">${esc(s.invFooter)}</div><div class="c" style="margin-top:6px">*</div></div>`;
}
function receiptCSS() {
  const w = S.settings.thermalWidth === 58 ? 58 : 80;
  return `@page{size:${w}mm auto;margin:2mm}body{width:${w - 4}mm}.rc{font-size:${w === 58 ? 10 : 11.5}px;line-height:1.35}.ln{display:flex;justify-content:space-between;gap:6px}.dash{border-top:1px dashed #000;margin:4px 0}`;
}

function slipHTML(o) {
  const b = bizHead();
  const rows = o.lines.map(l => `<tr><td style="width:22px">☐</td><td><b>${esc(l.name)}</b>${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="m">${esc(l.sku)}</div></td><td class="r b" style="font-size:15px">${l.qty}</td></tr>`).join('');
  return `<div class="pg"><table><tr><td><div class="b" style="font-size:16px">${t('PACKING SLIP')}</div><div class="m">${esc(b.name)}</div></td><td class="r"><div class="b" style="font-size:15px"># ${esc(o.no)}</div><div>${esc(o.date)}</div><div class="m">${esc(chName(o.channel))}${o.channelRef ? ' · ' + esc(o.channelRef) : ''}</div></td></tr></table><hr>
  <div class="m">${t('Ship to')}</div><div class="b" style="font-size:14px">${esc(o.cName)}</div><div>${esc(o.cAddress).replace(/\n/g, '<br>')} ${esc(o.cCity)}</div><div class="b">${esc(o.cPhone)}</div>
  ${o.courierId && KX[o.courierId] ? `<div class="m sp">${t('Courier')}: ${esc(KX[o.courierId].name)} ${o.waybill ? '· ' + esc(o.waybill) : ''}</div>` : ''}
  <table class="it"><thead><tr><th></th><th>${t('Item')}</th><th class="r">${t('Qty')}</th></tr></thead><tbody>${rows}</tbody></table>
  ${o.payMethod === 'cod' && o.codAmount > 0 ? `<p class="b" style="font-size:15px">${t('COLLECT ON DELIVERY')}: ${money(o.codAmount)}</p>` : ''}
  ${o.notes ? `<p><b>${t('Notes')}:</b> ${esc(o.notes)}</p>` : ''}
  <table style="margin-top:28px"><tr><td style="border-top:1px solid #333;width:40%" class="m c">${t('Packed by')}</td><td></td><td style="border-top:1px solid #333;width:40%" class="m c">${t('Checked by')}</td></tr></table></div>`;
}
const slipCSS = `@page{size:A5;margin:8mm}.pg{font-size:12px}.m{color:#555;font-size:11px}hr{border:0;border-top:1px solid #999;margin:8px 0}.it{margin-top:12px}.it th{text-align:left;border-bottom:1px solid #999;padding:5px;font-size:11px}.it th.r{text-align:right}.it td{padding:7px 5px;border-bottom:1px solid #ddd}`;

// ---- Code 39 barcode (svg) ----
const C39 = { '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn', N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn', '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn' };
function barcodeSVG(text, h) {
  const clean = String(text || '').toUpperCase().replace(/[^0-9A-Z\-. $\/+%]/g, '');
  if (!clean) return '';
  const full = '*' + clean + '*';
  let x = 0; const rects = [];
  for (const ch of full) {
    const p = C39[ch];
    for (let i = 0; i < 9; i++) {
      const w = p[i] === 'w' ? 3 : 1;
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="0" width="${w}" height="${h}"/>`);
      x += w;
    }
    x += 1;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} ${h}" preserveAspectRatio="none" style="width:100%;height:${h}px" fill="#000">${rects.join('')}</svg>`;
}

function labelDim() {
  const ls = S.settings.labelSize || 'A6';
  const map = { A5: [148, 210], A6: [105, 148], '4x6': [100, 150], '100x100': [100, 100], '80x50': [80, 50], '58x40': [58, 40], '50x25': [50, 25] };
  if (map[ls]) return { w: map[ls][0], h: map[ls][1], key: ls };
  const m = String(ls).match(/^(\d{2,3})x(\d{2,3})$/i);
  if (m) return { w: +m[1], h: +m[2], key: ls };
  return { w: 105, h: 148, key: 'A6' };
}

function labelHTML(o) {
  const b = bizHead(), k = KX[o.courierId];
  const { h } = labelDim();
  const mini = h <= 32, compact = !mini && h <= 65, big = h >= 180;
  const cod = o.payMethod === 'cod' && o.codAmount > 0;
  const code = o.waybill || o.no;
  const units = o.lines.reduce((a, l) => a + l.qty, 0);
  if (mini) {
    return `<div class="lb mini">
    <div class="top"><b>${esc(o.cName)}</b><span>${esc(o.cPhone)}</span></div>
    <div class="cod ${cod ? 'on' : ''}">${cod ? `COD ${money(o.codAmount)}` : t('PAID')} · ${esc(o.cCity || '')}</div>
    <div class="bc">${barcodeSVG(code, 18)}<div class="ft"><b>${esc(code)}</b><span>${esc(o.no)} · ${units}${t('pcs')}</span></div></div></div>`;
  }
  if (compact) {
    const addr = [o.cAddress, o.cCity].filter(Boolean).join(', ');
    return `<div class="lb cmp">
    <div class="top"><b>${esc(b.name)}</b><span>${k ? esc(k.name) : esc(o.date)}</span></div>
    <div class="to"><div class="nm">${esc(o.cName)} <span class="ph">☎ ${esc(o.cPhone)}</span></div><div class="ad">${esc(addr)}</div></div>
    <div class="cod ${cod ? 'on' : ''}">${cod ? `${t('COLLECT')}: ${money(o.codAmount)}` : t('PAID - DO NOT COLLECT')}</div>
    <div class="bc">${barcodeSVG(code, h <= 42 ? 20 : 26)}<div class="ft"><span><b>${esc(code)}</b></span><span>${esc(o.no)} · ${units} ${t('pcs')}</span></div></div></div>`;
  }
  return `<div class="lb ${big ? 'big' : ''}">
  <div class="top"><div><b>${esc(b.name)}</b><div class="m">${esc(b.addr).replace(/\n/g, ', ')} · ${esc(b.phone)}</div></div><div class="r">${k ? `<b>${esc(k.name)}</b>` : ''}<div class="m">${esc(o.date)}</div></div></div>
  <div class="to"><div class="m">${t('DELIVER TO')}</div><div class="nm">${esc(o.cName)}</div><div class="ad">${esc(o.cAddress).replace(/\n/g, '<br>')}</div><div class="ct">${esc(o.cCity)}</div><div class="ph">☎ ${esc(o.cPhone)}</div></div>
  <div class="cod ${cod ? 'on' : ''}">${cod ? `${t('COLLECT')}: ${money(o.codAmount)}` : t('PAID - DO NOT COLLECT')}</div>
  <div class="bc">${barcodeSVG(code, big ? 70 : h <= 105 ? 40 : 52)}<div class="c b" style="letter-spacing:2px">${esc(code)}</div></div>
  <div class="ft"><span>${t('Order')}: <b>${esc(o.no)}</b></span><span>${units} ${t('pcs')}</span>${o.channelRef ? `<span>${esc(o.channelRef)}</span>` : ''}</div></div>`;
}
function labelCSS() {
  const { w, h } = labelDim();
  const mini = h <= 32, compact = !mini && h <= 65, med = !mini && !compact && h <= 110, big = h >= 180;
  const mg = (mini || compact) ? 1.5 : 3;
  const bw = w - mg * 2, bh = h - mg * 2;
  if (mini) {
    return `@page{size:${w}mm ${h}mm;margin:${mg}mm}.lb{width:${bw}mm;height:${bh}mm;border:1px solid #000;padding:1.5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;font-size:7.5px}
    .lb .top{display:flex;justify-content:space-between;gap:3px;font-size:8px;white-space:nowrap;overflow:hidden}.cod{border:1px solid #000;text-align:center;font-weight:800;font-size:8px;padding:1px}.cod.on{background:#000;color:#fff}
    .ft{display:flex;justify-content:space-between;font-size:7px}`;
  }
  if (compact) {
    return `@page{size:${w}mm ${h}mm;margin:${mg}mm}.lb{width:${bw}mm;height:${bh}mm;border:1.5px solid #000;padding:2mm;display:flex;flex-direction:column;justify-content:space-between;gap:1.5mm;overflow:hidden;font-size:8.5px}
    .lb .top{display:flex;justify-content:space-between;gap:4px;border-bottom:1px solid #000;padding-bottom:1.5px;font-size:8px;white-space:nowrap;overflow:hidden}
    .to{flex:1;overflow:hidden}.nm{font-size:${h <= 42 ? 10 : 11.5}px;font-weight:800;line-height:1.15}.ph{font-weight:800}.ad{font-size:${h <= 42 ? 8 : 9}px;line-height:1.2;margin-top:1px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .cod{border:1.5px solid #000;text-align:center;padding:2px;font-weight:800;font-size:${h <= 42 ? 9.5 : 11}px}.cod.on{background:#000;color:#fff}
    .ft{display:flex;justify-content:space-between;gap:4px;font-size:7.5px;padding-top:1px}`;
  }
  return `@page{size:${w}mm ${h}mm;margin:${mg}mm}.lb{width:${bw}mm;height:${bh}mm;border:2px solid #000;padding:${med ? 4 : 7}px;font-size:${big ? 13 : med ? 10 : 11}px;display:flex;flex-direction:column;gap:${med ? 4 : 8}px;overflow:hidden}
  .lb .top{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #000;padding-bottom:5px}.m{color:#444;font-size:${big ? 11 : med ? 8.5 : 9.5}px}
  .to{flex:1;overflow:hidden}.nm{font-size:${big ? 26 : med ? 16 : 20}px;font-weight:800;line-height:1.1;margin:2px 0}.ad{font-size:${big ? 18 : med ? 12 : 14}px;line-height:1.25}.ct{font-size:${big ? 22 : med ? 14 : 17}px;font-weight:800}.ph{font-size:${big ? 22 : med ? 14 : 17}px;font-weight:800;margin-top:3px}
  .cod{border:2px solid #000;text-align:center;padding:${med ? 4 : 6}px;font-weight:800;font-size:${big ? 22 : med ? 15 : 17}px}.cod.on{background:#000;color:#fff}
  .ft{display:flex;justify-content:space-between;gap:6px;border-top:1px solid #000;padding-top:4px}`;
}

function poHTML(po) {
  const b = bizHead();
  const sup = S.suppliers.find(s => s.id === po.supplierId) || {};
  const loc = LX[po.locId] || {};
  const rows = (po.lines || []).map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(l.name)}</b>${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="m">${esc(l.sku)}</div></td><td class="r">${l.qty}</td><td class="r">${money(l.cost)}</td><td class="r">${money(l.qty * l.cost)}</td></tr>`).join('');
  return `<div class="pg">
  <table class="hd"><tr><td style="width:60%">${b.logo ? `<img src="${esc(b.logo)}" style="max-height:60px;max-width:190px;margin-bottom:6px"><br>` : ''}<div style="font-size:18px" class="b">${esc(b.name)}</div>
    <div class="m">${esc(b.addr).replace(/\n/g, '<br>')}</div><div class="m">${esc(b.phone)} ${b.email ? '· ' + esc(b.email) : ''}</div></td>
    <td class="r"><div style="font-size:22px;letter-spacing:1px" class="b">${t('PURCHASE ORDER')}</div><div># <b>${esc(po.no)}</b></div><div>${t('Date')}: ${esc(po.date)}</div>${po.expected ? `<div>${t('Expected')}: ${esc(po.expected)}</div>` : ''}</td></tr></table>
  <hr>
  <table><tr><td style="width:55%"><div class="m">${t('Supplier')}</div><div class="b" style="font-size:14px">${esc(sup.name || '-')}</div><div>${esc(sup.address || '')}</div><div>${esc(sup.phone || '')}</div></td>
  <td class="r"><div class="m">${t('Deliver to')}</div><div class="b">${esc(loc.name || '')}</div><div class="m">${t('Status')}: ${esc(stLabel(po.status))}</div></td></tr></table>
  <table class="it"><thead><tr><th>#</th><th>${t('Item')}</th><th class="r">${t('Qty')}</th><th class="r">${t('Unit cost')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="tot" style="width:46%;margin-left:54%"><tr><td>${t('Subtotal')}</td><td class="r">${money(po.subtotal)}</td></tr>
    ${po.discount ? `<tr><td>${t('Discount')}</td><td class="r">- ${money(po.discount)}</td></tr>` : ''}
    ${po.shipping ? `<tr><td>${t('Shipping')}</td><td class="r">${money(po.shipping)}</td></tr>` : ''}
    <tr class="gt"><td>${t('TOTAL')}</td><td class="r">${money(po.total)}</td></tr></table>
  ${po.notes ? `<p class="m">${t('Notes')}: ${esc(po.notes)}</p>` : ''}
  <table style="margin-top:44px"><tr><td style="width:45%;border-top:1px solid #333" class="c m">${t('Prepared by')}: ${esc(po.by || '')}</td><td></td><td style="width:45%;border-top:1px solid #333" class="c m">${t('Authorized signature')}</td></tr></table></div>`;
}

function grnHTML(g) {
  const b = bizHead();
  const sup = S.suppliers.find(s => s.id === g.supplierId) || {};
  const loc = LX[g.locId] || {};
  const bal = Math.max(0, r2(g.total - (g.paid || 0)));
  const rows = (g.lines || []).map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(vName(l.variantId))}</b><div class="m">${esc((VX[l.variantId] || { v: {} }).v.sku || '')}</div></td><td class="r">${l.qty}</td><td class="r">${money(l.cost)}</td><td class="r">${money(l.qty * l.cost)}</td></tr>`).join('');
  return `<div class="pg">
  <table class="hd"><tr><td style="width:60%">${b.logo ? `<img src="${esc(b.logo)}" style="max-height:60px;max-width:190px;margin-bottom:6px"><br>` : ''}<div style="font-size:18px" class="b">${esc(b.name)}</div>
    <div class="m">${esc(b.addr).replace(/\n/g, '<br>')}</div><div class="m">${esc(b.phone)}</div></td>
    <td class="r"><div style="font-size:20px;letter-spacing:1px" class="b">${t('GOODS RECEIVED NOTE')}</div><div># <b>${esc(g.no)}</b></div><div>${t('Date')}: ${esc(g.date)}</div>${g.poNo ? `<div class="m">PO: <b>${esc(g.poNo)}</b></div>` : ''}${g.supplierInv ? `<div class="m">${t('Supplier invoice')}: ${esc(g.supplierInv)}</div>` : ''}</td></tr></table>
  <hr>
  <table><tr><td style="width:55%"><div class="m">${t('Supplier')}</div><div class="b" style="font-size:14px">${esc(sup.name || '-')}</div><div>${esc(sup.address || '')}</div><div>${esc(sup.phone || '')}</div></td>
  <td class="r"><div class="m">${t('Received at')}</div><div class="b">${esc(loc.name || '')}</div></td></tr></table>
  <table class="it"><thead><tr><th>#</th><th>${t('Item')}</th><th class="r">${t('Qty')}</th><th class="r">${t('Unit cost')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="tot" style="width:46%;margin-left:54%"><tr class="gt"><td>${t('TOTAL')}</td><td class="r">${money(g.total)}</td></tr>
    ${g.paid ? `<tr><td>${t('Paid')}</td><td class="r">${money(g.paid)}</td></tr>` : ''}
    ${bal > 0.005 ? `<tr class="b"><td>${t('Balance due')}</td><td class="r">${money(bal)}</td></tr>` : ''}</table>
  ${g.note ? `<p class="m">${t('Notes')}: ${esc(g.note)}</p>` : ''}
  <table style="margin-top:44px"><tr><td style="width:45%;border-top:1px solid #333" class="c m">${t('Received by')}: ${esc(g.by || '')}</td><td></td><td style="width:45%;border-top:1px solid #333" class="c m">${t('Checked by')}</td></tr></table></div>`;
}

function quotationHTML(q) {
  const s = S.settings, b = bizHead();
  const rows = (q.lines || []).map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(l.name)}</b>${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="m">${esc(l.sku)}${l.warranty ? ' · ' + t('Warranty') + ': ' + l.warranty + ' ' + t('months') : ''}</div></td><td class="r">${l.qty}</td><td class="r">${money(l.price)}</td><td class="r">${l.discount ? money(l.discount) : ''}</td><td class="r">${money(lineAmt(l))}</td></tr>`).join('');
  const disc = (q.codeDisc || 0) + (q.manualDisc || 0);
  return `<div class="pg">
  <table class="hd"><tr><td style="width:60%">${b.logo ? `<img src="${esc(b.logo)}" style="max-height:64px;max-width:200px;margin-bottom:6px"><br>` : ''}<div style="font-size:18px" class="b">${esc(b.name)}</div>
    <div class="m">${esc(b.addr).replace(/\n/g, '<br>')}</div><div class="m">${esc(b.phone)} ${b.email ? '· ' + esc(b.email) : ''}</div>${b.vat ? `<div class="m">VAT No: ${esc(b.vat)}</div>` : ''}</td>
    <td class="r"><div style="font-size:22px;letter-spacing:1px" class="b">${t('QUOTATION')}</div><div># <b>${esc(q.no)}</b></div><div>${t('Date')}: ${esc(q.date)}</div>${q.validUntil ? `<div>${t('Valid until')}: <b>${esc(q.validUntil)}</b></div>` : ''}</td></tr></table>
  <hr>
  <table><tr><td style="width:55%"><div class="m">${t('Prepared for')}</div><div class="b" style="font-size:14px">${esc(q.cName)}</div><div>${esc(q.cAddress || '').replace(/\n/g, '<br>')}</div><div>${esc(q.cCity || '')}</div><div>${esc(q.cPhone || '')}</div></td>
  <td class="r"><div class="m">${t('Status')}</div><div class="b">${esc(stLabel(q.status))}</div></td></tr></table>
  <table class="it"><thead><tr><th>#</th><th>${t('Item')}</th><th class="r">${t('Qty')}</th><th class="r">${t('Price')}</th><th class="r">${t('Discount')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="tot" style="width:46%;margin-left:54%"><tr><td>${t('Subtotal')}</td><td class="r">${money(q.subtotal)}</td></tr>
    ${disc ? `<tr><td>${t('Discounts')}${q.code ? ' (' + esc(q.code) + ')' : ''}</td><td class="r">- ${money(disc)}</td></tr>` : ''}
    ${s.vatEnabled ? `<tr><td>VAT ${s.vatRate}%${s.vatInclusive ? ' (' + t('included') + ')' : ''}</td><td class="r">${money(q.vat)}</td></tr>` : ''}
    ${q.shipping ? `<tr><td>${t('Delivery charge')}</td><td class="r">${money(q.shipping)}</td></tr>` : ''}
    <tr class="gt"><td>${t('TOTAL')}</td><td class="r">${money(q.total)}</td></tr></table>
  ${q.notes ? `<p class="m">${t('Notes')}: ${esc(q.notes)}</p>` : ''}
  <p class="c" style="margin-top:26px">${esc(s.invFooter)}</p>
  <table style="margin-top:40px"><tr><td style="width:45%;border-top:1px solid #333" class="c m">${t('Customer acceptance')}</td><td></td><td style="width:45%;border-top:1px solid #333" class="c m">${t('Authorized signature')}</td></tr></table></div>`;
}

function printDoc(kind, o) {
  const map = {
    invoice: [`Invoice ${o.invoiceNo || o.no}`, invoiceCSS, invoiceHTML(o, false)],
    proforma: [`Proforma ${o.no}`, invoiceCSS, invoiceHTML(o, true)],
    quotation: [`Quotation ${o.no}`, invoiceCSS, quotationHTML(o)],
    receipt: [`Receipt ${o.invoiceNo || o.no}`, receiptCSS(), receiptHTML(o)],
    slip: [`Packing ${o.no}`, slipCSS, slipHTML(o)],
    label: [`Label ${o.no}`, labelCSS(), labelHTML(o)],
    po: [`PO ${o.no}`, invoiceCSS, poHTML(o)],
    grn: [`GRN ${o.no}`, invoiceCSS, grnHTML(o)]
  };
  const [title, css, body] = map[kind];
  printHTML(title, css, body);
}
function printLabels(list) {
  if (!list.length) return;
  const css = labelCSS() + '.lb{page-break-after:always}';
  printHTML('Labels', css, list.map(labelHTML).join(''));
}

// ---- WhatsApp ----
function waText(o, kind) {
  const s = S.settings, si = LANG === 'si';
  if (!kind || kind === 'auto') {
    kind = o.cancelled ? 'cancelled' : ({ new: 'confirm', confirmed: 'confirm', packed: 'packed', shipped: 'shipped', delivered: 'delivered' }[o.status] || 'confirm');
  }
  const map = {
    confirm: si ? s.waConfirmSi : s.waConfirm,
    packed: (si ? s.waPackedSi : s.waPacked) || (si ? 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} ඇසුරුම් කර යැවීමට සූදානම්. ({business})' : 'Hello {name}, your order {order} is packed and ready for dispatch from {business}.'),
    shipped: si ? s.waShippedSi : s.waShipped,
    delivered: (si ? s.waDeliveredSi : s.waDelivered) || (si ? 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} සාර්ථකව බාර දී ඇත. {business} සමඟ රැඳී සිටියාට ස්තූතියි!' : 'Hello {name}, your order {order} has been delivered. Thank you for shopping with {business}!'),
    cancelled: si ? 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} අවලංගු කර ඇත. වැඩි විස්තර සඳහා {business} අමතන්න.' : 'Hello {name}, your order {order} has been cancelled. Please contact {business} if you have any questions.'
  };
  const tpl = map[kind] || map.confirm;
  const k = KX[o.courierId];
  const cod = o.codAmount > 0 ? (si ? 'ගෙවිය යුතු මුදල (COD): ' : 'Please keep ready (COD): ') + money(o.codAmount) : '';
  return tpl.replace(/\{name\}/g, o.cName).replace(/\{order\}/g, o.no).replace(/\{invoice\}/g, o.invoiceNo || o.no).replace(/\{total\}/g, money(o.total)).replace(/\{business\}/g, s.businessName)
    .replace(/\{courier\}/g, k ? k.name : '').replace(/\{waybill\}/g, o.waybill || '-').replace(/\{cod\}/g, cod).replace(/\s+$/g, '');
}
function sendWA(o, kind) {
  if (!o.cPhone) { toast(t('This order has no phone number'), true); return; }
  window.open(waLink(o.cPhone, waText(o, kind)), '_blank');
}

function sendPaymentReminderWA(o) {
  if (!o || !o.cPhone) { toast(t('This order has no phone number'), true); return; }
  const s = S.settings, si = LANG === 'si', bal = Math.max(0, r2(o.total - (o.returnedValue || 0) - o.paid));
  const inv = o.invoiceNo || o.no;
  const msg = si
    ? `ආයුබෝවන් ${o.cName}, ඔබගේ ඉන්වොයිසිය ${inv} (${o.no}) සඳහා ගෙවීමට ඇති ශේෂය ${money(bal)} කි. කරුණාකර ගෙවීම් සිදු කරන්න. ස්තූතියි! - ${s.businessName}`
    : `Hello ${o.cName}, friendly reminder: balance due for ${inv} (${o.no}) is ${money(bal)}. Please arrange payment at your convenience. Thank you! - ${s.businessName}`;
  window.open(waLink(o.cPhone, msg), '_blank');
}

function sendQuotationWA(q) {
  if (!q || !q.cPhone) { toast(t('This quotation has no phone number'), true); return; }
  const s = S.settings, si = LANG === 'si';
  const items = (q.lines || []).map(l => `• ${l.name}${l.attrs ? ' ' + l.attrs : ''} x${l.qty} = ${money(lineAmt(l))}`).join('\n');
  const msg = si
    ? `ආයුබෝවන් ${q.cName},\n${s.businessName} වෙතින් ඔබගේ මිල ගණන් (Quotation ${q.no}):\n${items}\nමුළු මුදල: ${money(q.total)}${q.validUntil ? `\nවලංගු දිනය: ${q.validUntil}` : ''}\nතහවුරු කිරීමට පිළිතුරු එවන්න.`
    : `Hello ${q.cName},\nHere is your Quotation ${q.no} from ${s.businessName}:\n${items}\nTotal: ${money(q.total)}${q.validUntil ? `\nValid until: ${q.validUntil}` : ''}\nReply to confirm your order!`;
  window.open(waLink(q.cPhone, msg), '_blank');
}

function printBarcodeStickers(p, v, qty) {
  const n = Math.min(200, Math.max(1, Math.floor(qty || 1)));
  const code = (v.barcode || v.sku || '').trim();
  if (!code) { toast(t('No SKU or barcode on this item'), true); return; }
  const svg = barcodeSVG(code, 30);
  const one = `<div class="stk"><div class="sn">${esc(p.name)}${v.attrs ? ' · ' + esc(v.attrs) : ''}</div><div class="sb">${svg}</div><div class="sf"><span>${esc(code)}</span><b>${esc(money(v.price))}</b></div></div>`;
  const css = `@page{size:50mm 25mm;margin:1.5mm}.stk{width:47mm;height:22mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;font-size:9px;overflow:hidden}.sn{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sb{flex:1;display:flex;align-items:center}.sf{display:flex;justify-content:space-between;font-size:8.5px}`;
  printHTML(`Barcode ${code}`, css, Array(n).fill(one).join(''));
}
