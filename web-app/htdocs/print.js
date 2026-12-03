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
const dispDisc = o => (o.codeDisc || 0) + (o.promoDisc || 0) + (o.manualDisc || 0) + (o.pointsValue || 0);
const lineAmt = l => l.qty * l.price - (l.discount || 0);

function invoiceHTML(o) {
  const s = S.settings, b = bizHead();
  let title = s.invTitle || 'INVOICE';
  if (s.vatEnabled && /^invoice$/i.test(title)) title = 'TAX INVOICE';
  const rows = o.lines.map((l, i) => `<tr><td>${i + 1}</td><td><b>${esc(l.name)}</b>${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="m">${esc(l.sku)}${l.warranty ? ' · ' + t('Warranty') + ': ' + l.warranty + ' ' + t('months') : ''}</div></td><td class="r">${l.qty}</td><td class="r">${money(l.price)}</td><td class="r">${l.discount ? money(l.discount) : ''}</td><td class="r">${money(lineAmt(l))}</td></tr>`).join('');
  const due = Math.max(0, r2(o.total - (o.returnedValue || 0) - o.paid));
  const codLine = o.payMethod === 'cod' && o.codAmount > 0 ? `<tr class="b"><td colspan="2">${t('Cash to collect on delivery')}</td><td class="r">${money(o.codAmount)}</td></tr>` : '';
  return `<div class="pg">
  <table class="hd"><tr><td style="width:60%">${b.logo ? `<img src="${esc(b.logo)}" style="max-height:64px;max-width:200px;margin-bottom:6px"><br>` : ''}<div style="font-size:18px" class="b">${esc(b.name)}</div>
    <div class="m">${esc(b.addr).replace(/\n/g, '<br>')}</div><div class="m">${esc(b.phone)} ${b.email ? '· ' + esc(b.email) : ''}</div>${b.vat ? `<div class="m">VAT No: ${esc(b.vat)}</div>` : ''}</td>
    <td class="r"><div style="font-size:24px;letter-spacing:1px" class="b">${esc(title)}</div><div># <b>${esc(o.no)}</b></div><div>${t('Date')}: ${esc(o.date)}</div>${o.channelRef ? `<div>${esc(chName(o.channel))} ref: ${esc(o.channelRef)}</div>` : ''}</td></tr></table>
  <hr>
  <table><tr><td style="width:55%"><div class="m">${t('Bill to / Ship to')}</div><div class="b" style="font-size:14px">${esc(o.cName)}</div><div>${esc(o.cAddress).replace(/\n/g, '<br>')}</div><div>${esc(o.cCity)}</div><div>${esc(o.cPhone)}</div></td>
  <td class="r"><div class="m">${t('Payment')}</div><div class="b">${esc(payLabel(o.payMethod))}</div><div class="m">${t('Status')}: ${esc(stLabel(o.status))}</div></td></tr></table>
  <table class="it"><thead><tr><th>#</th><th>${t('Item')}</th><th class="r">${t('Qty')}</th><th class="r">${t('Price')}</th><th class="r">${t('Discount')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="tot" style="width:46%;margin-left:54%"><tr><td>${t('Subtotal')}</td><td class="r">${money(o.subtotal)}</td></tr>
   ${dispDisc(o) ? `<tr><td>${t('Discounts')}${o.code ? ' (' + esc(o.code) + ')' : ''}${o.promoName ? ' · ' + esc(o.promoName) : ''}</td><td class="r">- ${money(dispDisc(o))}</td></tr>` : ''}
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

const LABEL_SPECS = {
  A5:        { w: 148, h: 210, pad: '6mm',  font: 13, hdr: 14, sub: 10.5, nm: 24, ad: 16, ph: 20, cod: 20, bc: 62, gap: 8,  mini: false },
  A6:        { w: 105, h: 148, pad: '4mm',  font: 11, hdr: 12, sub: 9.5,  nm: 19, ad: 13.5, ph: 17, cod: 16, bc: 46, gap: 6, mini: false },
  '4x6':     { w: 102, h: 152, pad: '4mm',  font: 11, hdr: 12, sub: 9.5,  nm: 19, ad: 13.5, ph: 17, cod: 16, bc: 46, gap: 6, mini: false },
  '100x150': { w: 100, h: 150, pad: '4mm',  font: 11, hdr: 12, sub: 9.5,  nm: 18, ad: 13, ph: 16, cod: 15, bc: 44, gap: 5,  mini: false },
  '100x100': { w: 100, h: 100, pad: '3mm',  font: 10, hdr: 11, sub: 8.5,  nm: 16, ad: 12, ph: 15, cod: 13, bc: 34, gap: 4,  mini: false },
  '100x70':  { w: 100, h: 70,  pad: '2.5mm',font: 9.5,hdr: 10.5,sub: 8,   nm: 14, ad: 10.5,ph:13.5,cod:12, bc: 26, gap: 3,  mini: true },
  '80x50':   { w: 80,  h: 50,  pad: '2mm',  font: 8.5,hdr: 9.5, sub: 7.5,  nm: 12.5,ad:9.5, ph: 11.5,cod:10.5,bc:22, gap: 2,  mini: true },
  '58x40':   { w: 58,  h: 40,  pad: '1.5mm',font: 7.5,hdr: 8.5, sub: 6.5,  nm: 10.5,ad:8,   ph: 10,  cod: 9,  bc: 18, gap: 1.5,mini: true },
  '50x25':   { w: 50,  h: 25,  pad: '1mm',  font: 6.5,hdr: 7.5, sub: 6,    nm: 8.5, ad:7,   ph: 8.5, cod: 7.5,bc: 12, gap: 1,  mini: true }
};

function labelSpec() { return LABEL_SPECS[S.settings.labelSize] || LABEL_SPECS.A6; }

function labelHTML(o) {
  const b = bizHead(), k = KX[o.courierId], sp = labelSpec();
  const cod = o.payMethod === 'cod' && o.codAmount > 0;
  const code = o.waybill || o.no;
  const units = o.lines.reduce((a, l) => a + l.qty, 0);
  const bizSub = [String(b.addr || '').replace(/\s*\n\s*/g, ', ').trim(), String(b.phone || '').trim()].filter(Boolean).join(' · ');
  const addrParts = [String(o.cAddress || '').replace(/\s*\n\s*/g, ', ').trim(), String(o.cCity || '').trim()].filter(Boolean);
  return `<div class="lb ${sp.mini ? 'mini' : ''}">
  <div class="top">
    <div class="from"><div class="bn">${esc(b.name)}</div>${bizSub && !sp.mini ? `<div class="m">${esc(bizSub)}</div>` : ''}</div>
    <div class="r meta">${k ? `<div class="cr">${esc(k.name)}</div>` : ''}<div class="m">${esc(o.date)}</div></div>
  </div>
  <div class="to">
    <div class="lbl-to">${t('DELIVER TO')}</div>
    <div class="nm">${esc(o.cName)}</div>
    ${sp.mini ? `<div class="ad">${esc(addrParts.join(', '))}</div>` : `${o.cAddress ? `<div class="ad">${esc(o.cAddress).replace(/\n/g, '<br>')}</div>` : ''}${o.cCity ? `<div class="ct">${esc(o.cCity)}</div>` : ''}`}
    ${o.cPhone ? `<div class="ph">☎ ${esc(o.cPhone)}</div>` : ''}
  </div>
  <div class="bot">
    <div class="cod ${cod ? 'on' : ''}">${cod ? `${t('COLLECT')}: ${money(o.codAmount)}` : t('PAID - DO NOT COLLECT')}</div>
    <div class="bc">${barcodeSVG(code, sp.bc)}<div class="bcode">${esc(code)}</div></div>
    <div class="ft"><span>${t('Order')}: <b>${esc(o.no)}</b></span><span>${units} ${t('pcs')}</span>${o.channelRef && !sp.mini ? `<span>${esc(o.channelRef)}</span>` : ''}</div>
  </div>
</div>`;
}
function labelCSS() {
  const sp = labelSpec();
  const mg = sp.mini ? 1.5 : 3;
  const innerH = r2(sp.h - mg * 2);
  return `@page{size:${sp.w}mm ${sp.h}mm;margin:${mg}mm}
  html,body{margin:0;padding:0;font-family:"Segoe UI","Nirmala UI","Iskoola Pota",Arial,sans-serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .lb{border:1.5px solid #000;border-radius:3px;padding:${sp.pad};font-size:${sp.font}px;width:100%;height:${innerH}mm;display:flex;flex-direction:column;justify-content:space-between;gap:${sp.gap}px;overflow:hidden;box-sizing:border-box;break-inside:avoid;page-break-inside:avoid}
  .lb .top{display:flex;justify-content:space-between;align-items:flex-start;gap:6px;border-bottom:1.5px solid #000;padding-bottom:${Math.max(2, sp.gap - 1)}px;flex:none}
  .bn{font-size:${sp.hdr}px;font-weight:800;letter-spacing:.3px;line-height:1.15}
  .cr{font-size:${sp.hdr}px;font-weight:800;line-height:1.15}
  .m{color:#333;font-size:${sp.sub}px;line-height:1.2}
  .to{flex:1 1 auto;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center;gap:${sp.mini ? 1 : 3}px}
  .lbl-to{font-size:${Math.max(6.5, sp.sub - 0.5)}px;font-weight:700;letter-spacing:.8px;color:#333;text-transform:uppercase}
  .nm{font-size:${sp.nm}px;font-weight:800;line-height:1.15;letter-spacing:.1px}
  .ad{font-size:${sp.ad}px;line-height:1.25;color:#111}
  .ct{font-size:${Math.round(sp.ad * 1.15)}px;font-weight:700;line-height:1.2}
  .ph{font-size:${sp.ph}px;font-weight:800;line-height:1.2;margin-top:2px;letter-spacing:.4px;font-variant-numeric:tabular-nums}
  .bot{flex:none;display:flex;flex-direction:column;gap:${sp.gap}px}
  .cod{border:1.5px solid #000;border-radius:2px;text-align:center;padding:${sp.mini ? 2 : 4}px;font-weight:800;font-size:${sp.cod}px;line-height:1.15}
  .cod.on{background:#000;color:#fff}
  .bc{line-height:1}.bcode{text-align:center;font-family:Consolas,"Courier New",monospace;font-weight:700;font-size:${Math.max(7.5, sp.font - 1)}px;letter-spacing:1.8px;margin-top:1px}
  .ft{display:flex;justify-content:space-between;align-items:center;gap:4px;border-top:1px solid #000;padding-top:${sp.mini ? 2 : 4}px;font-size:${sp.sub}px;white-space:nowrap}`;
}

function printDoc(kind, o) {
  const map = {
    invoice: [`Invoice ${o.no}`, invoiceCSS, invoiceHTML(o)],
    receipt: [`Receipt ${o.no}`, receiptCSS(), receiptHTML(o)],
    slip: [`Packing ${o.no}`, slipCSS, slipHTML(o)],
    label: [`Label ${o.no}`, labelCSS(), labelHTML(o)]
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
const WA_DEF = {
  en: {
    confirm: 'Hello {name}, your order {order} is confirmed. Total: {total}. Thank you for shopping with {business}!',
    packed: 'Hello {name}, your order {order} is packed and ready for dispatch from {business}!',
    shipped: 'Hello {name}, your order {order} has been shipped via {courier}. Tracking/Waybill: {waybill}. {cod}',
    delivered: 'Hello {name}, your order {order} has been delivered! Thank you for shopping with {business}!',
    digital: 'Hello {name}, thank you for purchasing from {business}! Here are your digital links for order {order}:\n\n{links}'
  },
  si: {
    confirm: 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} තහවුරු කළා. මුළු මුදල {total}. {business} වෙතින් ගත්තාට ස්තූතියි!',
    packed: 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} ඇසුරුම් කර යැවීමට සූදානම් කර ඇත. ({business})',
    shipped: 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} {courier} මගින් යවා ඇත. Waybill: {waybill}. {cod}',
    delivered: 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} සාර්ථකව භාර දෙන ලදී! {business} වෙතින් මිලදී ගත්තාට ස්තූතියි!',
    digital: 'ආයුබෝවන් {name}, {business} වෙතින් මිලදී ගත්තාට ස්තූතියි! ඔබගේ ඇණවුම ({order}) සඳහා Digital සබැඳි (Links):\n\n{links}'
  },
  ta: {
    confirm: 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} உறுதி செய்யப்பட்டது. மொத்த தொகை: {total}. {business} மூலம் வாங்கியதற்கு நன்றி!',
    packed: 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} பேக் செய்யப்பட்டு அனுப்ப தயாராக உள்ளது! ({business})',
    shipped: 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} {courier} மூலம் அனுப்பப்பட்டது. Tracking/Waybill: {waybill}. {cod}',
    delivered: 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} வெற்றிகரமாக டெலிவரி செய்யப்பட்டது! {business} உடன் வாங்கியதற்கு நன்றி!',
    digital: 'வணக்கம் {name}, {business} மூலம் வாங்கியதற்கு நன்றி! உங்கள் ஆர்டர் ({order}) க்கான டிஜிட்டல் இணைப்புகள்:\n\n{links}'
  }
};

function waStatusKind(o, kind) {
  if (kind && kind !== 'auto') return kind;
  if (o.status === 'packed') return 'packed';
  if (o.status === 'shipped') return 'shipped';
  if (o.status === 'delivered') return digitalItemsOf(o).length && o.lines.every(l => (l.kind || ((VX[l.variantId] || { p: {} }).p.kind)) === 'digital') ? 'digital' : 'delivered';
  return 'confirm';
}

function waText(o, kind) {
  const s = S.settings, l = (LANG === 'si' || LANG === 'ta') ? LANG : 'en';
  const kKind = waStatusKind(o, kind);
  const sfx = l === 'si' ? 'Si' : l === 'ta' ? 'Ta' : '';
  const mapKey = { confirm: 'waConfirm', packed: 'waPacked', shipped: 'waShipped', delivered: 'waDelivered', digital: 'waDigital' }[kKind] || 'waConfirm';
  const tpl = s[mapKey + sfx] || (WA_DEF[l] && WA_DEF[l][kKind]) || WA_DEF.en[kKind];
  const k = KX[o.courierId];
  const codTxt = o.codAmount > 0 ? (l === 'si' ? 'ගෙවිය යුතු මුදල (COD): ' : l === 'ta' ? 'செலுத்த வேண்டிய தொகை (COD): ' : 'Please keep ready (COD): ') + money(o.codAmount) : '';
  const bal = Math.max(0, r2(o.total - (o.returnedValue || 0) - o.paid));
  const itemsTxt = (o.lines || []).map(x => `${x.name}${x.attrs ? ' (' + x.attrs + ')' : ''} x${x.qty}`).join(', ');
  const links = digitalItemsOf(o).map(x => `• ${x.l.name}${x.link ? '\n  🔗 ' + x.link : ''}${x.note ? '\n  📝 ' + x.note : ''}`).join('\n\n') || '-';
  return tpl
    .replace(/\{name\}/g, o.cName || 'Customer')
    .replace(/\{order\}/g, o.no)
    .replace(/\{status\}/g, stLabel(o.cancelled ? 'cancelled' : o.status))
    .replace(/\{items\}/g, itemsTxt)
    .replace(/\{total\}/g, money(o.total))
    .replace(/\{paid\}/g, money(o.paid))
    .replace(/\{balance\}/g, money(bal))
    .replace(/\{business\}/g, s.businessName)
    .replace(/\{courier\}/g, k ? k.name : '-')
    .replace(/\{waybill\}/g, o.waybill || '-')
    .replace(/\{cod\}/g, codTxt)
    .replace(/\{links\}/g, links)
    .replace(/\s+$/g, '');
}
function sendWA(o, kind) {
  if (!o || !waNumber(o.cPhone)) { toast(t('This order has no phone number'), true); return; }
  window.open(waLink(o.cPhone, waText(o, kind)), '_blank');
}
function digitalItemsOf(o) {
  return (o.lines || []).map(l => {
    const vr = VX[l.variantId];
    const kind = l.kind || (vr && vr.p ? vr.p.kind : 'physical');
    const link = l.digitalLink || (vr ? ((vr.v && vr.v.digitalLink) || (vr.p && vr.p.digitalLink) || '') : '');
    const note = l.digitalNote || (vr && vr.p ? (vr.p.digitalNote || '') : '');
    return { l, kind, link, note };
  }).filter(x => x.kind === 'digital' || x.kind === 'service' || !!x.link);
}
function waDigitalText(o) { return waText(o, 'digital'); }
function sendDigitalWA(o) { sendWA(o, 'digital'); }
