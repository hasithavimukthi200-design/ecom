'use strict';
// ====== Dashboard ======
function lowStock() {
  const out = [];
  for (const p of S.products) {
    if (!p.active || p.kind !== 'physical' || p.isBundle) continue;
    for (const v of p.variants) { const tt = stockTotal(v.id); if (v.reorder > 0 && tt <= v.reorder) out.push({ p, v, total: tt }); }
  }
  return out.sort((a, b) => a.total - b.total);
}
const isDigitalOrder = o => (o.lines || []).length > 0 && o.lines.every(l => (l.kind || ((VX[l.variantId] || { p: {} }).p.kind)) === 'digital');
const liveOrders = () => S.orders.filter(o => !o.cancelled && o.status !== 'returned');

function barChart(days) {
  const max = Math.max(1, ...days.map(d => d.v));
  const w = 640, h = 180, bw = w / days.length;
  return `<svg class="chart" viewBox="0 0 ${w} ${h + 22}" preserveAspectRatio="none">${days.map((d, i) => {
    const bh = Math.round((d.v / max) * (h - 18));
    return `<g><rect x="${i * bw + 5}" y="${h - bh}" width="${bw - 10}" height="${bh}" rx="3" fill="var(--pri)" opacity="${d.today ? 1 : .55}"><title>${esc(d.label)}: ${esc(money(d.v))} (${d.n})</title></rect>
    <text x="${i * bw + bw / 2}" y="${h + 14}" font-size="10" text-anchor="middle" fill="var(--muted)">${esc(d.label.slice(5))}</text></g>`;
  }).join('')}</svg>`;
}

PAGES.dashboard = {
  title: 'Dashboard',
  render() {
    const td = today(), live = liveOrders();
    const tOrders = live.filter(o => o.date === td);
    const sales = tOrders.reduce((a, o) => a + o.total, 0);
    const toPack = S.orders.filter(o => !o.cancelled && ['new', 'confirmed', 'packed'].includes(o.status)).length;
    const transit = S.orders.filter(o => o.status === 'shipped' && !o.cancelled).length;
    const codOut = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'delivered').reduce((a, o) => a + o.codAmount, 0);
    const codTransit = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'shipped').reduce((a, o) => a + o.codAmount, 0);
    const low = lowStock();
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(td, -i), os = live.filter(o => o.date === d);
      days.push({ label: d, v: os.reduce((a, o) => a + o.total, 0), n: os.length, today: i === 0 });
    }
    const d30 = addDays(td, -29), chs = {};
    live.filter(o => o.date >= d30).forEach(o => { const c = chs[o.channel] || (chs[o.channel] = { n: 0, v: 0 }); c.n++; c.v += o.total; });
    const chRows = Object.entries(chs).sort((a, b) => b[1].v - a[1].v), chMax = Math.max(1, ...chRows.map(r => r[1].v));
    const attention = S.orders.filter(o => !o.cancelled && ['new', 'confirmed', 'packed'].includes(o.status)).sort((a, b) => a.id - b.id).slice(0, 8);
    const inboxWait = (S.socialInbox || []).filter(x => x.status === 'new').length;
    const promoOn = !!S.settings.promoActive;
    const topStrip = (inboxWait > 0 || promoOn) ? `<div class="bar">${promoOn ? `<span class="promo-pill on" id="d-promo">🎉 ${esc(S.settings.promoTitle || t('Promotion Active'))}</span>` : ''}${inboxWait > 0 ? `<button class="btn pri sm" id="d-soc">🔗 ${inboxWait} ${t('new incoming FB/WA/IG orders waiting')}</button>` : ''}</div>` : '';
    return `${topStrip}<div class="grid gA">
      <div class="card kpi"><div class="l">${t("Today's orders")}</div><div class="n">${tOrders.length}</div><div class="d">${money(sales)}</div></div>
      <div class="card kpi ${toPack ? 'warn' : ''}"><div class="l">${t('To pack / process')}</div><div class="n">${toPack}</div><div class="d">${t('new, confirmed, packed')}</div></div>
      <div class="card kpi"><div class="l">${t('On the way')}</div><div class="n">${transit}</div><div class="d">${t('shipped, not delivered')}</div></div>
      <div class="card kpi ${codOut > 0 ? 'warn' : ''}"><div class="l">${t('COD to receive')}</div><div class="n">${money(codOut)}</div><div class="d">${t('in transit')}: ${money(codTransit)}</div></div>
      <div class="card kpi ${low.length ? 'bad' : 'ok'}"><div class="l">${t('Low stock items')}</div><div class="n">${low.length}</div><div class="d">${t('at or below reorder level')}</div></div></div>
    <div class="grid g2 sp14"><div class="card"><h2>${t('Sales - last 14 days')}</h2>${barChart(days)}</div>
      <div class="card"><h2>${t('Channels - last 30 days')}</h2>${chRows.length ? chRows.map(([k, c]) => `<div style="margin:8px 0"><div class="flex"><b>${esc(chName(k))}</b><span class="muted small" style="margin-left:auto">${c.n} ${t('orders')} · ${money(c.v)}</span></div><div style="height:8px;background:var(--line);border-radius:5px;margin-top:4px"><div style="height:8px;width:${Math.round(c.v / chMax * 100)}%;background:var(--pri);border-radius:5px"></div></div></div>`).join('') : empty('No orders in this period yet.')}</div></div>
    <div class="grid g2 sp14"><div class="card"><h2>${t('Orders waiting for action')}</h2>${attention.length ? `<table>${attention.map(o => `<tr class="click" data-open="${o.id}"><td><b>${esc(o.no)}</b>${isDigitalOrder(o) ? ' <span class="badge b-new">⚡ Digital</span>' : ''}<div class="muted small">${esc(o.date)}</div></td><td>${esc(o.cName)}</td><td>${stBadge(o.status)}</td><td class="num">${money(o.total)}</td></tr>`).join('')}</table>` : empty('Nothing waiting. All caught up!')}</div>
      <div class="card"><h2>${t('Low stock')}</h2>${low.length ? `<table>${low.slice(0, 8).map(x => `<tr><td>${esc(x.p.name)} <span class="muted">${esc(x.v.attrs)}</span><div class="muted small">${esc(x.v.sku)}</div></td><td class="num"><span class="badge ${x.total <= 0 ? 'b-bad' : 'b-warn'}">${x.total}</span></td><td class="num muted small">${t('reorder at')} ${x.v.reorder}</td></tr>`).join('')}</table>` : empty('All items are well stocked.')}</div></div>`;
  },
  mount(el) {
    $$('[data-open]', el).forEach(r => r.onclick = () => openOrder(+r.dataset.open));
    const ds = $('#d-soc'); if (ds) ds.onclick = () => { location.hash = '#/social'; };
    const dp = $('#d-promo'); if (dp) dp.onclick = () => { if (can('money')) { UI.marketing = Object.assign(UI.marketing || {}, { tab: 'promos' }); location.hash = '#/marketing'; } };
  }
};

// ====== Orders list ======
function orderBal(o) { return Math.max(0, r2(o.total - (o.returnedValue || 0) - o.paid)); }

PAGES.orders = {
  title: 'Orders',
  render() {
    const u = UI.orders || (UI.orders = { status: 'all', channel: '', q: '', from: '', to: '', pay: '', limit: 150, sel: {} });
    const counts = { all: S.orders.length };
    for (const o of S.orders) { const k = o.cancelled ? 'cancelled' : o.status; counts[k] = (counts[k] || 0) + 1; }
    const q = u.q.trim().toLowerCase();
    let list = S.orders.filter(o => {
      const st = o.cancelled ? 'cancelled' : o.status;
      if (u.status !== 'all' && st !== u.status) return false;
      if (u.channel && o.channel !== u.channel) return false;
      if (u.from && o.date < u.from) return false;
      if (u.to && o.date > u.to) return false;
      if (u.pay === 'unpaid' && !(orderBal(o) > 0.005 && !o.cancelled)) return false;
      if (u.pay === 'cod' && o.codStatus !== 'pending') return false;
      if (q && !(`${o.no} ${o.cName} ${o.cPhone} ${o.channelRef} ${o.waybill} ${o.cCity}`.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => b.id - a.id);
    const total = list.length, shown = list.slice(0, u.limit);
    const selN = Object.keys(u.sel).length;
    const chip = (k, label) => `<button class="chip ${u.status === k ? 'on' : ''}" data-st="${k}">${esc(label)}<span class="c">${counts[k] || 0}</span></button>`;
    return `${pageBar(`<button class="btn pri" id="o-new">+ ${t('New order')}</button><button class="btn" id="o-imp">${t('Import from Excel / CSV')}</button><span class="sp"></span>
      <input id="o-q" placeholder="${esc(t('Search order, name, phone, waybill...'))}" value="${esc(u.q)}" style="min-width:260px">`)}
    <div class="chips" style="margin-bottom:12px">${chip('all', t('All'))}${STATUSES.map(s => chip(s, stLabel(s))).join('')}${chip('cancelled', stLabel('cancelled'))}${chip('returned', stLabel('returned'))}</div>
    ${pageBar(`<select id="o-ch"><option value="">${t('All channels')}</option>${chOpts(u.channel)}</select>
      <select id="o-pay"><option value="">${t('Any payment')}</option><option value="unpaid" ${u.pay === 'unpaid' ? 'selected' : ''}>${t('Balance due')}</option><option value="cod" ${u.pay === 'cod' ? 'selected' : ''}>${t('COD pending')}</option></select>
      <label class="muted small">${t('From')} <input type="date" id="o-from" value="${esc(u.from)}"></label><label class="muted small">${t('To')} <input type="date" id="o-to" value="${esc(u.to)}"></label>
      <button class="link" id="o-clr">${t('Clear filters')}</button><span class="sp"></span>
      ${selN ? `<span class="muted">${selN} ${t('selected')}</span><button class="btn sm" id="b-lab">${t('Print labels')}</button><button class="btn sm" id="b-slip">${t('Print packing slips')}</button><button class="btn sm" id="b-pack">${t('Mark as packed')}</button>` : ''}`)}
    <div class="tw">${shown.length ? `<table><thead><tr><th><input type="checkbox" id="o-all"></th><th>${t('Order')}</th><th>${t('Date')}</th><th>${t('Customer')}</th><th>${t('Channel')}</th><th>${t('Courier')}</th><th class="num">${t('Total')}</th><th class="num">${t('Balance')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>
      ${shown.map(o => { const k = KX[o.courierId], bal = orderBal(o), dig = isDigitalOrder(o); return `<tr class="click" data-open="${o.id}"><td data-stop><input type="checkbox" class="o-sel" data-id="${o.id}" ${u.sel[o.id] ? 'checked' : ''}></td><td><b>${esc(o.no)}</b>${dig ? ' <span class="badge b-new">⚡ Digital</span>' : ''}${o.channelRef ? `<div class="muted small">${esc(o.channelRef)}</div>` : ''}</td><td>${esc(o.date)}</td><td>${esc(o.cName)}<div class="muted small">${esc(o.cPhone)}${o.cCity ? ' · ' + esc(o.cCity) : ''}</div></td><td>${esc(chName(o.channel))}</td><td>${dig ? `<span class="badge b-new">💬 WhatsApp Link</span>` : k ? esc(k.name) : '<span class="muted">-</span>'}${o.waybill ? `<div class="muted small">${esc(o.waybill)}</div>` : ''}</td><td class="num">${money(o.total)}</td><td class="num">${o.cancelled ? '-' : bal > 0.005 ? `<span class="badge ${o.payMethod === 'cod' ? 'b-warn' : 'b-bad'}">${o.payMethod === 'cod' ? 'COD ' : ''}${money(bal)}</span>` : `<span class="badge b-ok">${t('Paid')}</span>`}</td><td>${stBadge(o.cancelled ? 'cancelled' : o.status)}</td><td class="num" data-stop>${o.cPhone && !o.cancelled ? `<button class="btn sm" data-qwa="${o.id}" title="${esc(t('Send status on WhatsApp'))}">💬</button>` : ''}</td></tr>`; }).join('')}</tbody></table>` : empty('No orders match.')}</div>
    ${total > shown.length ? `<div class="sp14 right"><span class="muted">${shown.length} / ${total}</span> <button class="btn" id="o-more">${t('Show more')}</button></div>` : ''}`;
  },
  mount(el) {
    const u = UI.orders, rerender = () => { render(); };
    $('#o-new').onclick = () => orderForm();
    $('#o-imp').onclick = importOrdersDlg;
    const q = $('#o-q'); q.oninput = () => { u.q = q.value; u.limit = 150; const pos = q.selectionStart; rerender(); const n = $('#o-q'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('[data-st]', el).forEach(b => b.onclick = () => { u.status = b.dataset.st; u.limit = 150; rerender(); });
    $('#o-ch').onchange = e => { u.channel = e.target.value; rerender(); };
    $('#o-pay').onchange = e => { u.pay = e.target.value; rerender(); };
    $('#o-from').onchange = e => { u.from = e.target.value; rerender(); };
    $('#o-to').onchange = e => { u.to = e.target.value; rerender(); };
    $('#o-clr').onclick = () => { Object.assign(u, { status: 'all', channel: '', q: '', from: '', to: '', pay: '', limit: 150 }); rerender(); };
    const more = $('#o-more'); if (more) more.onclick = () => { u.limit += 300; rerender(); };
    $$('tr[data-open]', el).forEach(r => r.onclick = e => { if (e.target.closest('[data-stop]')) return; openOrder(+r.dataset.open); });
    $$('[data-qwa]', el).forEach(b => b.onclick = () => sendWA(OX[b.dataset.qwa], 'auto'));
    $$('.o-sel', el).forEach(c => c.onchange = () => { if (c.checked) u.sel[c.dataset.id] = 1; else delete u.sel[c.dataset.id]; rerender(); });
    const all = $('#o-all'); if (all) all.onchange = () => { $$('.o-sel', el).forEach(c => { if (all.checked) u.sel[c.dataset.id] = 1; else delete u.sel[c.dataset.id]; }); rerender(); };
    const sel = () => Object.keys(u.sel).map(id => OX[id]).filter(Boolean);
    const bl = $('#b-lab'); if (bl) bl.onclick = () => printLabels(sel());
    const bs = $('#b-slip'); if (bs) bs.onclick = () => printHTML('Packing slips', slipCSS + '.pg{page-break-after:always}', sel().map(slipHTML).join(''));
    const bp = $('#b-pack'); if (bp) bp.onclick = async () => {
      let ok = 0, bad = [];
      for (const o of sel()) { if (o.status === 'packed' || o.status === 'shipped' || o.status === 'delivered' || o.cancelled) continue; try { await api('POST', '/api/orders/status', { id: o.id, status: 'packed' }); ok++; } catch (e) { bad.push(o.no + ': ' + e.message); } }
      u.sel = {}; await reload(); toast(`${ok} ${t('orders marked as packed')}` + (bad.length ? ' | ' + bad.join('; ') : ''), bad.length > 0);
    };
  }
};

// ====== Order form (new / edit) ======
function promoEligibleAmt(pr, st) {
  if (!pr.category) return st.lines.reduce((a, l) => a + l.qty * l.price - (l.discount || 0), 0);
  const cat = pr.category.trim().toLowerCase();
  return r2(st.lines.reduce((a, l) => {
    const vr = VX[l.variantId];
    return a + (vr && (vr.p.category || '').trim().toLowerCase() === cat ? l.qty * l.price - (l.discount || 0) : 0);
  }, 0));
}

function calcPromoForCart(pr, st, sub) {
  if (!pr) return { disc: 0, err: t('Promotion not found') };
  if (!pr.active) return { disc: 0, err: t('Promotion is switched off') };
  const td = today();
  if (pr.startDate && pr.startDate > td) return { disc: 0, err: t('Promotion has not started yet') };
  if (pr.endDate && pr.endDate < td) return { disc: 0, err: t('Promotion has expired') };
  if (pr.channel && st.channel && pr.channel.toLowerCase() !== st.channel.toLowerCase()) return { disc: 0, err: t('Applies only to') + ' ' + chName(pr.channel) };
  if (sub < (pr.minTotal || 0)) return { disc: 0, err: t('Minimum order') + ' ' + money(pr.minTotal) };
  const elig = r2(promoEligibleAmt(pr, st));
  if (pr.category && elig <= 0) return { disc: 0, err: t('No matching category items') };
  const disc = pr.type === 'percent' ? r2(elig * pr.value / 100) : Math.min(pr.value, elig);
  return { disc: r2(disc), err: '' };
}

function computeTotals(st) {
  const s = S.settings;
  let sub = 0;
  st.lines.forEach(l => { sub += l.qty * l.price - l.discount; });
  sub = r2(sub);
  let codeDisc = 0, codeErr = '';
  if (st.code) {
    const dc = S.codes.find(c => c.code.toLowerCase() === st.code.toLowerCase());
    if (!dc) codeErr = t('Code not found');
    else if (!dc.active) codeErr = t('Code is switched off');
    else if (dc.expiry && dc.expiry < today()) codeErr = t('Code has expired');
    else if (dc.maxUses > 0 && dc.used >= dc.maxUses && !(st.editing && st.editing.code && st.editing.code.toLowerCase() === dc.code.toLowerCase())) codeErr = t('Code use limit reached');
    else if (sub < dc.minTotal) codeErr = t('Minimum order') + ' ' + money(dc.minTotal);
    else codeDisc = dc.type === 'percent' ? r2(sub * dc.value / 100) : Math.min(dc.value, sub);
  }
  let promoDisc = 0, promoName = '', promoErr = '';
  if (st.promoId) {
    const pr = (S.promotions || []).find(p => p.id === +st.promoId);
    const res = calcPromoForCart(pr, st, sub);
    promoDisc = res.disc; promoErr = res.err; promoName = pr ? pr.name : '';
  }
  const pv = st.points > 0 ? r2(st.points * s.loyaltyValue) : 0;
  const net = sub - codeDisc - promoDisc - st.manualDisc - pv;
  let vat = 0, total = net;
  if (s.vatEnabled && s.vatRate > 0) {
    if (s.vatInclusive) vat = r2(net - net / (1 + s.vatRate / 100));
    else { vat = r2(net * s.vatRate / 100); total = net + vat; }
  }
  total = r2(total + st.shipping);
  return { sub, codeDisc, codeErr, promoDisc, promoName, promoErr, pv, net: r2(net), vat, total };
}

function orderForm(editId, prefill) {
  const ex = editId ? OX[editId] : null;
  const pf = prefill || null;
  const defLoc = ex ? ex.locId : (S.locations[0] || {}).id;
  let initCust = ex ? ex.customerId : 0;
  if (!ex && pf && pf.cPhone) {
    const nd = pf.cPhone.replace(/\D/g, '').replace(/^94/, '0');
    const mc = S.customers.find(c => (c.phone || '').replace(/\D/g, '').replace(/^94/, '0') === nd);
    if (mc) initCust = mc.id;
  }
  const st = {
    editing: ex, inboxId: pf ? (pf.inboxId || 0) : 0, customerId: initCust,
    lines: ex ? ex.lines.map(l => ({ variantId: l.variantId, qty: l.qty, price: l.price, discount: l.discount || 0, warranty: l.warranty })) : (pf && pf.lines ? pf.lines.map(l => Object.assign({}, l)) : []),
    code: ex ? ex.code : '', promoId: ex ? (ex.promoId || 0) : 0, manualDisc: ex ? ex.manualDisc : 0, points: ex ? ex.pointsUsed : 0, shipping: ex ? ex.shipping : 0,
    channel: ex ? ex.channel : (pf && pf.channel ? pf.channel : (S.settings.channels[0] || {}).key),
    autoPaid: true, paid: 0
  };
  const defCh = st.channel;
  const activePromos = (S.promotions || []).filter(p => p.active || (ex && ex.promoId === p.id));
  const showPromoBox = (S.settings.promoActive && activePromos.length > 0) || (ex && ex.promoId > 0);
  const body = `<div class="grid" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px" id="of">
  <div>
    <div class="card" style="box-shadow:none"><h2>${t('Customer')}</h2>
      <div class="fld pick"><label>${t('Find existing customer (name or phone)')}</label><input id="cq" placeholder="${esc(t('Type to search...'))}" autocomplete="off"><div class="pick-list" id="cl" hidden></div></div>
      <div id="cwarn"></div>
      <div class="row">${fld('Name', `<input name="cName" value="${esc(ex ? ex.cName : (pf ? pf.cName || '' : ''))}">`)}${fld('Phone', `<input name="cPhone" value="${esc(ex ? ex.cPhone : (pf ? pf.cPhone || '' : ''))}" inputmode="tel">`)}</div>
      <div class="row">${fld('Address', `<input name="cAddress" value="${esc(ex ? ex.cAddress : (pf ? pf.cAddress || '' : ''))}">`)}${fld('City', `<input name="cCity" value="${esc(ex ? ex.cCity : (pf ? pf.cCity || '' : ''))}">`)}</div>
    </div>
    <div class="card sp14" style="box-shadow:none">
      <div class="flex wrap" style="margin-bottom:8px"><h2 style="margin:0">${t('Inventory items')}</h2><span class="sp"></span>${can('stock') ? `<button type="button" class="btn sm" id="o-addp">+ ${t('New product')}</button>` : ''}</div>
      <div class="fld pick"><input id="iq" placeholder="${esc(t('Search item, SKU or scan barcode...'))}" autocomplete="off"><div class="pick-list" id="il" hidden></div></div>
      <div class="pos-cat" id="pos-cat"></div>
      <div class="pos-grid" id="pos-grid"></div>
    </div>
  </div>
  <div>
    <div class="card" style="box-shadow:none"><h2>${t('Cart')}</h2><div id="lines"></div></div>
    <div class="card sp14" style="box-shadow:none"><div class="row">${fld('Date', `<input type="date" name="date" value="${esc(ex ? ex.date : today())}">`)}${fld('Channel', `<select name="channel">${chOpts(defCh)}</select>`)}</div>
      <div class="row">${fld('Channel order ref (optional)', `<input name="channelRef" value="${esc(ex ? ex.channelRef : (pf ? pf.channelRef || '' : ''))}">`)}${fld('Ship from', `<select name="locId">${locOpts(defLoc)}</select>`)}</div></div>
    <div class="card sp14" style="box-shadow:none">
      ${showPromoBox ? `<div class="promo-box"><div class="lbl" style="color:var(--ok);margin-bottom:4px">🎉 ${esc(S.settings.promoTitle || t('Promotion Active'))}</div>
        <div class="flex"><select name="promoId" style="flex:1"><option value="0">${t('No promotion applied')}</option>${activePromos.map(p => `<option value="${p.id}" ${st.promoId === p.id ? 'selected' : ''}>${esc(p.name)} (${p.type === 'percent' ? p.value + '%' : money(p.value)})</option>`).join('')}</select>
        ${S.settings.promoActive ? `<button type="button" class="btn sm pri" id="promo-best">${t('Auto-best')}</button>` : ''}</div></div>` : ''}
      <div id="sum"></div>
      <div class="row sp8">${fld('Discount code', `<div class="flex"><input name="code" value="${esc(st.code)}" style="text-transform:uppercase"></div>`)}${fld('Extra discount', `<input name="manualDisc" type="number" min="0" step="0.01" value="${st.manualDisc || ''}">`)}</div>
      <div class="row"><div id="ptsbox">${fld('Loyalty points to use', `<input name="points" type="number" min="0" step="1" value="${st.points || ''}">`)}</div>${fld('Delivery charge (customer pays)', `<input name="shipping" type="number" min="0" step="0.01" value="${st.shipping || ''}">`)}</div></div>
    <div class="card sp14" style="box-shadow:none">
      ${ex ? '' : `<div class="row">${fld('Payment method', `<select name="payMethod">${['cash', 'card', 'bank', 'online', 'cod', 'credit'].map(m => `<option value="${m}" ${pf && pf.payMethod === m ? 'selected' : ''}>${esc(payLabel(m))}</option>`).join('')}</select>`)}${fld('Paid now', `<input name="paid" type="number" min="0" step="0.01">`)}</div>
      <div class="row">${fld('Order status', `<select name="status">${STATUSES.map(s => `<option value="${s}">${esc(stLabel(s))}</option>`).join('')}</select>`)}</div>`}
      ${ex ? `<div class="row">${fld('Payment method', `<select name="payMethod">${['cash', 'card', 'bank', 'online', 'cod', 'credit'].map(m => `<option value="${m}" ${ex.payMethod === m ? 'selected' : ''}>${esc(payLabel(m))}</option>`).join('')}</select>`)}</div>` : ''}
      <div class="row">${fld('Courier / rider (optional)', `<select name="courierId"><option value="">-</option>${S.couriers.filter(c => c.active || (ex && ex.courierId === c.id)).map(c => `<option value="${c.id}" ${ex && ex.courierId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}${fld('Waybill / tracking no.', `<input name="waybill" value="${esc(ex ? ex.waybill : '')}">`)}</div>
      ${fld('Notes', `<textarea name="notes" rows="2">${esc(ex ? ex.notes : (pf ? pf.notes || '' : ''))}</textarea>`)}</div>
  </div></div><div class="err-t" id="oerr"></div>`;
  const m = modal({
    title: ex ? `${t('Edit order')} ${esc(ex.no)}` : (pf ? t('New order from Live Inbox') : t('New order')), size: 'pos-wide', body,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-s>${t('Save order')}</button>${ex ? '' : `<button class="btn pri" data-sp="invoice">${t('Save & print invoice')}</button><button class="btn pri" data-sp="receipt">${t('Save & print receipt')}</button>`}`
  });
  const q = m.q, F = n => m.q(`[name=${n}]`);
  m.q('[data-c]').onclick = m.close;
  const locId = () => +F('locId').value;

  // --- customer pick
  const cust = () => st.customerId ? CX[st.customerId] : null;
  function showCustWarn() {
    const c = cust(); let h = '';
    if (c) {
      const n = S.orders.filter(o => o.customerId === c.id).length;
      h = `<div class="hint">${t('Existing customer')}: <b>${esc(c.name)}</b> · ${n} ${t('orders')} ${c.points ? '· ' + c.points + ' ' + t('points') : ''}</div>`;
      if (c.blacklisted) h += `<div class="err-t">⚠ ${t('BLACKLISTED customer')}${c.blackReason ? ': ' + esc(c.blackReason) : ''}</div>`;
      q('#ptsbox').style.display = c.points > 0 ? '' : 'none';
    } else q('#ptsbox').style.display = 'none';
    q('#cwarn').innerHTML = h;
  }
  function pickCustomer(c) {
    st.customerId = c.id;
    F('cName').value = c.name; F('cPhone').value = c.phone; F('cAddress').value = c.address; F('cCity').value = c.city;
    q('#cl').hidden = true; q('#cq').value = ''; showCustWarn(); draw();
  }
  const cq = q('#cq');
  cq.oninput = () => {
    const v = cq.value.trim().toLowerCase(), d = v.replace(/\D/g, ''), l = q('#cl');
    if (v.length < 2) { l.hidden = true; return; }
    const res = S.customers.filter(c => c.name.toLowerCase().includes(v) || (d.length >= 3 && (c.phone || '').replace(/\D/g, '').includes(d))).slice(0, 8);
    l.innerHTML = res.map(c => `<div data-id="${c.id}"><span>${esc(c.name)}${c.blacklisted ? ' ⚠' : ''}</span><span class="muted">${esc(c.phone)}</span></div>`).join('') || `<div class="muted">${t('No match - fill the details below to add a new customer')}</div>`;
    l.hidden = false;
    $$('[data-id]', l).forEach(d => d.onclick = () => pickCustomer(CX[d.dataset.id]));
  };
  F('cPhone').onchange = () => {
    const d = F('cPhone').value.replace(/\D/g, '').replace(/^94/, '0'); if (d.length < 9) return;
    const c = S.customers.find(c => (c.phone || '').replace(/\D/g, '').replace(/^94/, '0') === d || (c.phone2 || '').replace(/\D/g, '').replace(/^94/, '0') === d);
    if (c && c.id !== st.customerId) { if (!F('cName').value.trim() || confirm(t('A customer with this phone exists: ') + c.name + '. ' + t('Use that customer?'))) pickCustomer(c); }
  };

  // --- items + visual POS inventory grid
  const iq = q('#iq'), il = q('#il'), posGrid = q('#pos-grid'), posCatEl = q('#pos-cat');
  let hits = [], posCat = '';
  function drawPOS() {
    const loc = locId(), qv = iq.value.trim().toLowerCase();
    const cats = [...new Set(S.products.filter(p => p.active && p.category).map(p => p.category))].sort();
    posCatEl.innerHTML = `<button type="button" class="chip ${posCat === '' ? 'on' : ''}" data-pcat="">${t('All')}</button>` + cats.map(c => `<button type="button" class="chip ${posCat === c ? 'on' : ''}" data-pcat="${esc(c)}">${esc(c)}</button>`).join('');
    $$('[data-pcat]', posCatEl).forEach(b => b.onclick = () => { posCat = b.dataset.pcat; drawPOS(); });
    const cards = [];
    for (const p of S.products) {
      if (!p.active) continue;
      if (posCat && p.category !== posCat) continue;
      for (const vv of p.variants) {
        if (qv && !`${p.name} ${vv.attrs} ${vv.sku} ${vv.barcode} ${p.category}`.toLowerCase().includes(qv)) continue;
        cards.push({ p, v: vv, a: availableAt(vv.id, loc) });
        if (cards.length >= 60) break;
      }
      if (cards.length >= 60) break;
    }
    posGrid.innerHTML = cards.length ? cards.map((x, idx) => `<button type="button" class="pos-item ${x.a <= 0 ? 'oos' : ''}" data-pc="${idx}">
      <div class="pos-thumb">${x.p.image ? `<img src="${esc(x.p.image)}" alt="">` : (x.p.kind === 'digital' ? '⚡' : x.p.kind === 'service' ? '🛠' : '📦')}</div>
      <div class="small" style="font-weight:700;line-height:1.2">${esc(x.p.name)}${x.v.attrs ? ` <span class="muted" style="font-weight:400">${esc(x.v.attrs)}</span>` : ''}</div>
      <div class="muted" style="font-size:11px">${esc(x.v.sku)}</div>
      <div class="flex" style="justify-content:space-between;margin-top:auto;width:100%"><b style="font-size:12.5px">${money(x.v.price)}</b><span class="badge ${x.a === Infinity ? 'b-new' : x.a <= 0 ? 'b-bad' : 'b-ok'}" style="font-size:10.5px;padding:0 6px">${x.a === Infinity ? (x.p.kind === 'digital' ? '⚡' : '∞') : x.a}</span></div>
    </button>`).join('') : `<div class="muted small" style="grid-column:1/-1;padding:16px;text-align:center">${t('No items in inventory. Click "+ New product" to add items.')}</div>`;
    $$('[data-pc]', posGrid).forEach(b => b.onclick = () => addItem(cards[+b.dataset.pc]));
  }
  const addpBtn = q('#o-addp');
  if (addpBtn) addpBtn.onclick = () => productForm(0, () => { drawPOS(); });

  const searchItems = () => {
    drawPOS();
    const v = iq.value.trim().toLowerCase(); if (!v) { il.hidden = true; hits = []; return; }
    hits = [];
    for (const p of S.products) {
      if (!p.active) continue;
      for (const vv of p.variants) {
        if (`${p.name} ${vv.attrs} ${vv.sku} ${vv.barcode} ${p.category}`.toLowerCase().includes(v)) hits.push({ p, v: vv });
        if (hits.length >= 12) break;
      }
      if (hits.length >= 12) break;
    }
    il.innerHTML = hits.map((h, i) => { const a = availableAt(h.v.id, locId()); return `<div data-i="${i}"><span>${esc(h.p.name)} <span class="muted">${esc(h.v.attrs)}</span> ${h.p.isBundle ? '<span class="tag">bundle</span>' : ''}<div class="muted small">${esc(h.v.sku)}</div></span><span class="right">${money(h.v.price)}<div class="small ${a <= 0 ? 'err-t' : 'muted'}">${a === Infinity ? '' : t('in stock') + ': ' + a}</div></span></div>`; }).join('') || `<div class="muted">${t('No item found')}</div>`;
    il.hidden = false;
    $$('[data-i]', il).forEach(d => d.onclick = () => addItem(hits[+d.dataset.i]));
  };
  function addItem(h) {
    if (!h) return;
    const ex1 = st.lines.find(l => l.variantId === h.v.id);
    if (ex1) ex1.qty++; else st.lines.push({ variantId: h.v.id, qty: 1, price: h.v.price, discount: 0, warranty: h.p.warrantyMonths });
    iq.value = ''; il.hidden = true; hits = []; drawPOS(); draw(); iq.focus();
  }
  iq.oninput = searchItems;
  iq.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault(); const v = iq.value.trim().toLowerCase(); if (!v) return;
      let exact = null;
      for (const p of S.products) for (const vv of p.variants) if (p.active && (vv.sku.toLowerCase() === v || (vv.barcode && vv.barcode.toLowerCase() === v))) exact = { p, v: vv };
      addItem(exact || hits[0]);
    }
  };
  drawPOS();

  // --- drawing lines + summary
  function readHeader() {
    st.code = F('code').value.trim(); st.manualDisc = num(F('manualDisc').value); st.shipping = num(F('shipping').value);
    st.channel = F('channel').value;
    const fp = F('promoId'); st.promoId = fp ? (+fp.value || 0) : 0;
    const c = cust(); st.points = c ? Math.min(Math.max(0, Math.floor(num(F('points').value))), c.points + (ex && ex.customerId === c.id ? ex.pointsUsed : 0)) : 0;
  }
  function draw() {
    const loc = locId();
    q('#lines').innerHTML = st.lines.length ? `<table><thead><tr><th>${t('Item')}</th><th class="num">${t('Stock')}</th><th>${t('Qty')}</th><th>${t('Price')}</th><th>${t('Discount')}</th><th class="num">${t('Amount')}</th><th></th></tr></thead><tbody>${st.lines.map((l, i) => {
      const a = availableAt(l.variantId, loc), over = a !== Infinity && l.qty > a + (ex && !ex.cancelled && ex.locId === loc ? ex.lines.filter(x => x.variantId === l.variantId).reduce((z, x) => z + x.qty, 0) : 0);
      return `<tr><td>${esc(vName(l.variantId))}<div class="muted small">${esc((VX[l.variantId] || { v: {} }).v.sku || '')}</div></td><td class="num ${over ? 'err-t' : 'muted'}">${a === Infinity ? '-' : a}</td>
      <td><input class="qty" type="number" min="1" step="1" value="${l.qty}" data-k="qty" data-i="${i}"></td><td><input class="pr" type="number" min="0" step="0.01" value="${l.price}" data-k="price" data-i="${i}"></td><td><input class="pr" type="number" min="0" step="0.01" value="${l.discount || ''}" data-k="discount" data-i="${i}"></td>
      <td class="num">${money(l.qty * l.price - l.discount)}</td><td><button class="link" data-rm="${i}">✕</button></td></tr>`; }).join('')}</tbody></table>` : `<div class="empty">${t('No items yet - search above')}</div>`;
    $$('#lines [data-k]', m.el).forEach(inp => inp.onchange = () => { st.lines[+inp.dataset.i][inp.dataset.k] = inp.dataset.k === 'qty' ? Math.max(1, Math.floor(num(inp.value))) : Math.max(0, num(inp.value)); draw(); });
    $$('#lines [data-rm]', m.el).forEach(b => b.onclick = () => { st.lines.splice(+b.dataset.rm, 1); draw(); });
    readHeader();
    const T = computeTotals(st), s = S.settings;
    q('#sum').innerHTML = `<div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(T.sub)}</span>
      ${T.codeDisc ? `<span>${t('Code discount')}</span><span class="right">- ${money(T.codeDisc)}</span>` : ''}${T.promoDisc ? `<span>${t('Promotion')} (${esc(T.promoName)})</span><span class="right">- ${money(T.promoDisc)}</span>` : ''}${st.manualDisc ? `<span>${t('Extra discount')}</span><span class="right">- ${money(st.manualDisc)}</span>` : ''}${T.pv ? `<span>${t('Points')}</span><span class="right">- ${money(T.pv)}</span>` : ''}
      ${s.vatEnabled ? `<span>VAT ${s.vatRate}%${s.vatInclusive ? ' (' + t('included') + ')' : ''}</span><span class="right">${money(T.vat)}</span>` : ''}${st.shipping ? `<span>${t('Delivery charge')}</span><span class="right">${money(st.shipping)}</span>` : ''}
      <div class="t"><span>${t('TOTAL')}</span><span>${money(T.total)}</span></div></div>${T.codeErr ? `<div class="err-t">${esc(T.codeErr)}</div>` : ''}${T.promoErr ? `<div class="err-t">${esc(T.promoErr)}</div>` : ''}`;
    if (!ex) syncPaid(T.total);
  }
  function syncPaid(total) {
    const pm = F('payMethod').value, p = F('paid');
    if (st.autoPaid) p.value = (pm === 'cod' || pm === 'credit') ? '' : total || '';
  }
  ['code', 'manualDisc', 'points', 'shipping'].forEach(n => F(n).oninput = draw);
  const fpm = F('promoId'); if (fpm) fpm.onchange = draw;
  const pbest = q('#promo-best'); if (pbest) pbest.onclick = () => {
    readHeader();
    const sub = r2(st.lines.reduce((a, l) => a + l.qty * l.price - (l.discount || 0), 0));
    let bestId = 0, bestD = 0;
    (S.promotions || []).forEach(p => {
      const res = calcPromoForCart(p, st, sub);
      if (!res.err && res.disc > bestD) { bestD = res.disc; bestId = p.id; }
    });
    if (!bestId) { toast(t('No active promotion matches this cart yet'), true); return; }
    F('promoId').value = bestId; draw(); toast(t('Best promotion applied!'));
  };
  F('locId').onchange = () => { drawPOS(); draw(); };
  if (!ex) {
    F('paid').oninput = () => { st.autoPaid = false; };
    F('payMethod').onchange = () => { st.autoPaid = true; draw(); };
    F('channel').onchange = () => { if (F('channel').value === 'shop') { F('status').value = 'delivered'; } draw(); };
    if (S.settings.channels.length && F('channel').value === 'shop') F('status').value = 'delivered';
  } else {
    F('channel').onchange = draw;
  }
  F('courierId').onchange = () => { };
  showCustWarn(); draw();

  async function save(printKind, force) {
    const v = fv(m.el); readHeader();
    const body = {
      id: ex ? ex.id : 0, inboxId: st.inboxId || 0, date: v.date, channel: v.channel, channelRef: v.channelRef, customerId: st.customerId, cName: v.cName, cPhone: v.cPhone, cAddress: v.cAddress, cCity: v.cCity,
      locId: +v.locId, lines: st.lines.map(l => ({ variantId: l.variantId, qty: l.qty, price: l.price, discount: l.discount, warranty: l.warranty })), code: st.code, promoId: st.promoId || 0, manualDisc: st.manualDisc, pointsUsed: st.points, shipping: st.shipping,
      payMethod: v.payMethod, paid: ex ? 0 : num(v.paid), status: ex ? '' : v.status, courierId: +v.courierId || 0, waybill: v.waybill, courierFee: 0, notes: v.notes, force: !!force
    };
    if (!body.courierId) { body.waybill = ''; }
    try {
      const r = await api('POST', '/api/orders', body);
      m.close(); await reload(); toast(t('Order saved') + ': ' + r.no);
      if (printKind) printDoc(printKind, OX[r.id]);
      else if (!ex) openOrder(r.id);
    } catch (e) {
      if (e.message.startsWith('BLACKLISTED')) { if (await confirmBox(e.message.replace('BLACKLISTED: ', '') + '\n\n' + t('Save this order anyway?'))) return save(printKind, true); return; }
      q('#oerr').textContent = e.message; toast(e.message, true);
    }
  }
  m.q('[data-s]').onclick = () => save(null);
  $$('[data-sp]', m.el).forEach(b => b.onclick = () => save(b.dataset.sp));
}

// ====== Order detail ======
function openOrder(id) {
  const o = OX[id]; if (!o) return;
  const adm = isAdmin();
  const st = o.cancelled ? 'cancelled' : o.status, k = KX[o.courierId], bal = orderBal(o), dig = isDigitalOrder(o), dItems = digitalItemsOf(o);
  const editable = !o.cancelled && o.status !== 'returned' && (adm || STATUSES.indexOf(o.status) <= 1);
  const nextIdx = STATUSES.indexOf(o.status) + 1;
  const next = !o.cancelled && o.status !== 'returned' && nextIdx > 0 && nextIdx < STATUSES.length ? STATUSES[nextIdx] : null;
  const lines = o.lines.map(l => `<tr><td>${esc(l.name)}${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="muted small">${esc(l.sku)}${l.warranty ? ' · ' + t('Warranty') + ': ' + l.warranty + ' ' + t('months') + ' (' + t('until') + ' ' + warrantyUntil(o.date, l.warranty) + ')' : ''}</div></td><td class="num">${l.qty}</td><td class="num">${money(l.price)}</td><td class="num">${money(l.qty * l.price - l.discount)}</td></tr>`).join('');
  const digPanel = dItems.length ? `<div class="digital-box">
    <h2 style="font-size:14px;color:var(--info);margin-bottom:8px">⚡ ${t('Digital Product Delivery (WhatsApp)')}</h2>
    ${dItems.map((x, idx) => `<div style="margin-bottom:8px"><b>${esc(x.l.name)}</b>${x.link ? `<div class="flex" style="gap:6px;margin-top:4px"><input value="${esc(x.link)}" readonly style="font-size:12px;padding:4px 8px"><button class="btn sm" data-dcp="${idx}">${t('Copy')}</button><a class="btn sm" target="_blank" rel="noopener" href="${esc(x.link)}">↗</a></div>` : `<div class="muted small">${t('No download link set on this product yet')}</div>`}${x.note ? `<div class="muted small sp8">${esc(x.note)}</div>` : ''}</div>`).join('')}
    <div class="flex wrap sp8">${!o.cancelled && o.status !== 'delivered' && o.status !== 'returned' ? `<button class="btn pri" id="a-wad">💬 ${t('Deliver on WhatsApp & Complete')}</button>` : `<button class="btn pri" id="a-wal">💬 ${t('Send Digital Links on WhatsApp')}</button>`}</div>
  </div>` : '';
  const body = `<div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px">
  <div>
    <div class="flex wrap"><h2 style="font-size:20px">${esc(o.no)}</h2>${dig ? `<span class="badge b-new">⚡ ${t('Digital')}</span>` : ''}${stBadge(st)}<span class="muted">${esc(o.date)} · ${esc(chName(o.channel))}${o.channelRef ? ' · ' + esc(o.channelRef) : ''}</span></div>
    ${o.cancelled ? `<div class="err-t">${t('Cancelled')}: ${esc(o.cancelReason)}</div>` : ''}
    ${digPanel}
    <div class="card sp14" style="box-shadow:none"><div class="lbl">${t('Customer')}</div><div class="b"><b>${esc(o.cName)}</b> ${CX[o.customerId] && CX[o.customerId].blacklisted ? '<span class="badge b-bad">BLACKLISTED</span>' : ''}</div><div>${esc(o.cAddress)} ${esc(o.cCity)}</div><div>${esc(o.cPhone)}</div>
      ${k ? `<div class="sp8 lbl">${t('Courier')}</div><div>${esc(k.name)} ${o.waybill ? '· <b>' + esc(o.waybill) + '</b>' : ''}</div>` : ''}${o.notes ? `<div class="sp8 lbl">${t('Notes')}</div><div>${esc(o.notes)}</div>` : ''}</div>
    <div class="tw sp14"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Qty')}</th><th class="num">${t('Price')}</th><th class="num">${t('Amount')}</th></tr></thead><tbody>${lines}</tbody></table></div>
    <div class="card sp14" style="box-shadow:none"><div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(o.subtotal)}</span>
      ${dispDisc(o) ? `<span>${t('Discounts')}${o.code ? ' (' + esc(o.code) + ')' : ''}${o.promoName ? ' · ' + esc(o.promoName) : ''}</span><span class="right">- ${money(dispDisc(o))}</span>` : ''}
      ${S.settings.vatEnabled ? `<span>VAT</span><span class="right">${money(o.vat)}</span>` : ''}${o.shipping ? `<span>${t('Delivery charge')}</span><span class="right">${money(o.shipping)}</span>` : ''}
      <div class="t"><span>${t('TOTAL')}</span><span>${money(o.total)}</span></div>
      ${o.returnedValue ? `<span>${t('Returned goods value')}</span><span class="right">- ${money(o.returnedValue)}</span>` : ''}
      <span>${t('Paid')} (${esc(payLabel(o.payMethod))})</span><span class="right">${money(o.paid)}</span>
      ${bal > 0.005 && !o.cancelled ? `<span><b>${t('Balance due')}</b></span><span class="right"><b>${money(bal)}</b></span>` : ''}
      ${seeCost() && !o.cancelled ? `<span class="muted small">${t('Cost of goods')} / ${t('Commission')}</span><span class="right muted small">${money(o.lines.reduce((a, l) => a + l.qty * l.cost, 0))} / ${money(o.commission)}</span>` : ''}</div>
      ${o.codStatus === 'pending' ? `<div class="hint sp8">COD: ${money(o.codAmount)} ${t('to collect')}${o.status === 'delivered' ? ' - ' + t('waiting for settlement from courier') : ''}</div>` : o.codStatus === 'remitted' ? `<div class="hint sp8">COD ${t('settled')}</div>` : ''}</div>
  </div>
  <div>
    <div class="card" style="box-shadow:none"><h2>${t('Actions')}</h2><div class="flex wrap" id="acts">
      ${next && !dig ? `<button class="btn pri" data-go="${next}">${t('Mark as')} ${esc(stLabel(next))}</button>` : ''}
      ${dig && !o.cancelled && o.status !== 'delivered' && o.status !== 'returned' ? `<button class="btn" data-go="delivered">${t('Mark delivered')}</button>` : ''}
      ${!dig && !o.cancelled && o.status !== 'returned' ? `<button class="btn" id="a-cour">${t('Courier / waybill')}</button>` : ''}
      ${!o.cancelled && bal > 0.005 && o.codStatus !== 'remitted' ? `<button class="btn" id="a-pay">${t('Record payment')}</button>` : ''}
      ${editable ? `<button class="btn" id="a-edit">${t('Edit')}</button>` : ''}
      ${!o.cancelled && ['shipped', 'delivered', 'returned'].includes(o.status) ? `<button class="btn" id="a-ret">${t('Return / refund')}</button>` : ''}
      ${!o.cancelled && ['new', 'confirmed', 'packed', 'shipped'].includes(o.status) ? `<button class="btn bad" id="a-can">${t('Cancel order')}</button>` : ''}
      ${o.cancelled && adm ? `<button class="btn" id="a-reopen">${t('Reopen')}</button>` : ''}
      ${can('delete') ? `<button class="btn bad" id="a-del">${t('Delete')}</button>` : ''}</div></div>
    <div class="card sp14" style="box-shadow:none"><h2>${t('Print')}</h2><div class="flex wrap"><button class="btn sm" data-p="invoice">${t('Invoice (A4)')}</button><button class="btn sm" data-p="receipt">${t('Receipt')}</button>${!dig ? `<button class="btn sm" data-p="slip">${t('Packing slip')}</button><button class="btn sm" data-p="label">${t('Courier label')}</button>` : ''}</div>
      <h2 class="sp14">WhatsApp</h2><div class="flex wrap">${dItems.length ? `<button class="btn sm pri" id="a-wal2">💬 ${t('Send digital link')}</button>` : `<button class="btn sm pri" data-wa="auto">💬 ${t('Send status update')} (${esc(stLabel(st))})</button>`}<button class="btn sm" data-wa="confirm">${t('Confirmed')}</button>${!dig ? `<button class="btn sm" data-wa="packed">${t('Packed')}</button><button class="btn sm" data-wa="shipped">${t('Shipped / tracking')}</button>` : ''}<button class="btn sm" data-wa="delivered">${t('Delivered')}</button></div></div>
    <div class="card sp14" style="box-shadow:none"><h2>${t('History')}</h2><div class="tl">${o.history.slice().reverse().map(h => `<div><b>${esc(stLabel(h.status))}</b> <span class="muted small">${esc(h.at)} · ${esc(h.by)}</span>${h.note ? `<div class="small">${esc(h.note)}</div>` : ''}</div>`).join('')}</div>
      ${o.payments.length ? `<h2 class="sp14">${t('Payments')}</h2>${o.payments.map(p => `<div class="small"><b>${money(p.amount)}</b> ${esc(payLabel(p.method))} <span class="muted">${esc(p.date)} ${esc(p.note)}</span></div>`).join('')}` : ''}</div>
  </div></div>`;
  const m = modal({ title: t('Order'), body, size: 'wide', onMount: () => { } });
  const done = async () => { m.close(); await reload(); };
  $$('[data-p]', m.el).forEach(b => b.onclick = () => printDoc(b.dataset.p, o));
  $$('[data-wa]', m.el).forEach(b => b.onclick = () => sendWA(o, b.dataset.wa));
  $$('[data-dcp]', m.el).forEach(b => b.onclick = async () => { const x = dItems[+b.dataset.dcp]; if (x && x.link) { try { await navigator.clipboard.writeText(x.link); toast(t('Link copied')); } catch (e) {} } });
  const awad = m.q('#a-wad');
  if (awad) awad.onclick = async () => {
    sendDigitalWA(o);
    const r = await act(() => api('POST', '/api/orders/status', { id, status: 'delivered', note: 'Digital link delivered via WhatsApp' }), 'Delivered via WhatsApp');
    if (r) { await done(); openOrder(id); }
  };
  const awal = m.q('#a-wal'); if (awal) awal.onclick = () => sendDigitalWA(o);
  const awal2 = m.q('#a-wal2'); if (awal2) awal2.onclick = () => sendDigitalWA(o);
  const go = m.q('[data-go]');
  if (go) go.onclick = () => {
    const to = go.dataset.go;
    if (to === 'shipped') return courierDlg(o, 'shipped', async () => { await done(); openOrder(id); });
    act(() => api('POST', '/api/orders/status', { id, status: to }), 'Updated').then(async r => { if (r) { await done(); openOrder(id); } });
  };
  const ec = m.q('#a-cour'); if (ec) ec.onclick = () => courierDlg(o, null, async () => { await done(); openOrder(id); });
  const ep = m.q('#a-pay'); if (ep) ep.onclick = () => paymentDlg(o, async () => { await done(); openOrder(id); });
  const ee = m.q('#a-edit'); if (ee) ee.onclick = () => { m.close(); orderForm(id); };
  const er = m.q('#a-ret'); if (er) er.onclick = () => { m.close(); returnDlg(id); };
  const ecn = m.q('#a-can'); if (ecn) ecn.onclick = () => reasonDlg(t('Cancel order') + ' ' + o.no, t('Reason for cancelling (e.g. customer refused, fake order, out of stock)'), async reason => { const r = await act(() => api('POST', '/api/orders/status', { id, status: 'cancelled', reason }), 'Order cancelled'); if (r) { await done(); openOrder(id); } return !!r; });
  const eo = m.q('#a-reopen'); if (eo) eo.onclick = async () => { const r = await act(() => api('POST', '/api/orders/status', { id, status: 'new', reason: 'Reopened' }), 'Order reopened'); if (r) { await done(); openOrder(id); } };
  const ed = m.q('#a-del'); if (ed) ed.onclick = async () => { if (await confirmBox(t('Delete this order permanently? Stock will be put back.') + '\n' + o.no, t('Delete'))) { const r = await act(() => api('POST', '/api/orders/delete', { id }), 'Deleted'); if (r) done(); } };
}
function warrantyUntil(date, months) {
  const d = new Date(date + 'T00:00:00'); d.setMonth(d.getMonth() + months);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function reasonDlg(title, label, onOk) {
  const m = modal({ title: esc(title), body: fld(label, '<textarea name="r" rows="3"></textarea>'), foot: `<button class="btn" data-c>${t('Back')}</button><button class="btn pri" data-ok>${t('Confirm')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const v = m.q('[name=r]').value.trim(); if (!v) { toast(t('Please enter a reason'), true); return; } if (await onOk(v)) m.close(); };
}

function courierDlg(o, thenStatus, onDone) {
  const cur = KX[o.courierId];
  const list = S.couriers.filter(c => c.active || c.id === o.courierId);
  const m = modal({
    title: t('Courier / rider') + ' - ' + esc(o.no),
    body: `${list.length ? '' : `<div class="err-t">${t('No couriers added yet. Add them in Couriers & COD.')}</div>`}${fld('Courier / rider', `<select name="c"><option value="">-</option>${list.map(c => `<option value="${c.id}" ${o.courierId === c.id ? 'selected' : ''}>${esc(c.name)}${c.kind === 'rider' ? ' (rider)' : ''}</option>`).join('')}</select>`)}
    ${fld('Waybill / tracking no.', `<input name="w" value="${esc(o.waybill)}">`)}${fld('Courier fee (what you pay the courier)', `<input name="f" type="number" min="0" step="0.01" value="${o.courierFee || ''}" placeholder="${t('leave empty for the courier default')}">`)}
    ${o.payMethod === 'cod' && o.codAmount > 0 ? `<div class="hint">COD ${t('to collect')}: <b>${money(o.codAmount)}</b></div>` : ''}`,
    foot: `<button class="btn" data-c>${t('Back')}</button><button class="btn pri" data-ok>${thenStatus ? t('Mark as shipped') : t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    const cid = +m.q('[name=c]').value;
    if (!cid) { toast(t('Choose a courier / rider'), true); return; }
    const r = await act(() => api('POST', '/api/orders/status', { id: o.id, status: thenStatus || (o.cancelled ? 'cancelled' : o.status), courierId: cid, waybill: m.q('[name=w]').value, courierFee: num(m.q('[name=f]').value), note: 'Courier: ' + (KX[cid] || {}).name }), 'Updated');
    if (r) { m.close(); onDone(); }
  };
}

function paymentDlg(o, onDone) {
  const bal = orderBal(o);
  const m = modal({
    title: t('Record payment') + ' - ' + esc(o.no),
    body: `<div class="hint">${t('Balance due')}: <b>${money(bal)}</b></div><div class="row">${fld('Amount', `<input name="a" type="number" min="0" step="0.01" value="${bal}">`)}${fld('Method', `<select name="m">${['cash', 'card', 'bank', 'online'].map(x => `<option value="${x}">${esc(payLabel(x))}</option>`).join('')}</select>`)}</div>${fld('Note', '<input name="n">')}`,
    foot: `<button class="btn" data-c>${t('Back')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    const r = await act(() => api('POST', '/api/orders/payment', { id: o.id, amount: num(m.q('[name=a]').value), method: m.q('[name=m]').value, note: m.q('[name=n]').value }), 'Payment saved');
    if (r) { m.close(); onDone(); }
  };
}

// ====== CSV import ======
function importOrdersDlg() {
  const m = modal({
    title: t('Import orders from Excel / CSV'), size: 'mid',
    body: `<p class="hint">${t('Export orders from your website (WooCommerce, Shopify, etc.) as Excel (.xlsx) or CSV, then pick it here. Items are matched by SKU, so your products must exist first.')} <button class="link" id="tpl">${t('Download a template')}</button></p>
    <input type="file" id="f" accept=".xlsx,.xlsm,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"><div id="map" class="sp14"></div><div id="res"></div>`,
    foot: `<button class="btn" data-c>${t('Close')}</button><button class="btn pri" data-ok disabled>${t('Import')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('#tpl').onclick = () => downloadCSV('orders-template.csv', [['order_id', 'date', 'customer_name', 'phone', 'address', 'city', 'sku', 'qty', 'price', 'shipping', 'payment'], ['WEB-1001', today(), 'Nimal Perera', '0771234567', '12 Temple Rd', 'Kandy', 'SKU-00001', '2', '1500', '350', 'cod']]);
  let rows = [], hdr = [];
  const FIELDS = [['ref', 'Order ID / number', /order|^id$|number|ref/i], ['date', 'Date', /date/i], ['name', 'Customer name', /name|customer/i], ['phone', 'Phone', /phone|mobile|tel/i], ['address', 'Address', /address|street/i], ['city', 'City', /city|town/i], ['sku', 'SKU', /sku|code/i], ['qty', 'Quantity', /qty|quantity/i], ['price', 'Unit price', /price/i], ['ship', 'Shipping', /ship/i], ['pay', 'Payment method', /pay/i]];
  m.q('#f').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    let all = [];
    try { const sh = await readSpreadsheetFile(f); all = (sh[0] || {}).rows || []; } catch (err) { toast(err.message, true); return; }
    if (all.length < 2) { toast(t('The file is empty'), true); return; }
    hdr = all[0].map(x => String(x || '').trim()); rows = all.slice(1);
    m.q('#map').innerHTML = `<div class="row">${FIELDS.map(([k, l, re]) => { const g = hdr.findIndex(h => re.test(h)); return fld(l, `<select data-f="${k}"><option value="">-</option>${hdr.map((h, i) => `<option value="${i}" ${i === g ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select>`); }).join('')}</div>
    <div class="row">${fld('Channel', `<select id="ich">${chOpts('website')}</select>`)}${fld('Ship from', `<select id="iloc">${locOpts()}</select>`)}${fld('Default payment', `<select id="ipay">${['cod', 'cash', 'card', 'bank', 'online'].map(x => `<option value="${x}">${esc(payLabel(x))}</option>`).join('')}</select>`)}${fld('Status', `<select id="ist">${STATUSES.map(s => `<option value="${s}">${esc(stLabel(s))}</option>`).join('')}</select>`)}</div><div class="hint">${rows.length} ${t('rows found')}</div>`;
    m.q('[data-ok]').disabled = false;
  };
  m.q('[data-ok]').onclick = async () => {
    const col = {}; $$('[data-f]', m.el).forEach(s => col[s.dataset.f] = s.value === '' ? -1 : +s.value);
    if (col.sku < 0 || col.qty < 0) { toast(t('Map at least the SKU and Quantity columns'), true); return; }
    const g = (r, k) => col[k] >= 0 ? (r[col[k]] || '').trim() : '';
    const groups = new Map();
    rows.forEach((r, i) => {
      const key = col.ref >= 0 && g(r, 'ref') ? g(r, 'ref') : '#row' + i;
      if (!groups.has(key)) groups.set(key, { row: i + 2, ref: col.ref >= 0 ? g(r, 'ref') : '', rs: [] });
      groups.get(key).rs.push(r);
    });
    const payMap = x => { x = x.toLowerCase(); if (/cod|cash on/.test(x)) return 'cod'; if (/card|visa|master/.test(x)) return 'card'; if (/bank|transfer/.test(x)) return 'bank'; if (/online|payhere|paypal|stripe/.test(x)) return 'online'; if (/cash/.test(x)) return 'cash'; return ''; };
    const orders = [...groups.values()].map(gr => {
      const f = gr.rs[0];
      return {
        row: gr.row, channel: m.q('#ich').value, channelRef: gr.ref, locId: +m.q('#iloc').value, status: m.q('#ist').value, date: (g(f, 'date').slice(0, 10).match(/^\d{4}-\d{2}-\d{2}$/) ? g(f, 'date').slice(0, 10) : today()),
        cName: g(f, 'name'), cPhone: g(f, 'phone'), cAddress: g(f, 'address'), cCity: g(f, 'city'), shipping: num(g(f, 'ship')), payMethod: payMap(g(f, 'pay')) || m.q('#ipay').value, paid: 0,
        lines: gr.rs.map(r => ({ sku: g(r, 'sku'), qty: Math.max(1, Math.floor(num(g(r, 'qty')) || 1)), price: num(g(r, 'price')) }))
      };
    });
    let created = 0, errs = [];
    m.q('[data-ok]').disabled = true;
    for (let i = 0; i < orders.length; i += 40) {
      try { const r = await api('POST', '/api/orders/import', { orders: orders.slice(i, i + 40) }); created += r.created; errs = errs.concat(r.errors || []); } catch (e) { errs.push({ row: '-', error: e.message }); break; }
    }
    await reload();
    m.q('#res').innerHTML = `<div class="card sp14" style="box-shadow:none"><b>${created} ${t('orders imported')}</b>${errs.length ? `<div class="err-t">${errs.length} ${t('problems')}:</div><div class="small" style="max-height:180px;overflow:auto">${errs.map(e => `Row ${esc(e.row)} ${esc(e.ref || '')}: ${esc(e.error)}`).join('<br>')}</div>` : ''}</div>`;
    const ok = m.q('[data-ok]'); ok.disabled = true;
  };
}
