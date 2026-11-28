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
    const td = today(), live = liveOrders(), adm = isAdmin();
    const tOrders = live.filter(o => o.date === td);
    const sales = tOrders.reduce((a, o) => a + o.total, 0);
    const cnt = st => S.orders.filter(o => !o.cancelled && o.status === st).length;
    const toPack = cnt('new') + cnt('confirmed') + cnt('packed');
    const transit = cnt('shipped');
    const codOut = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'delivered').reduce((a, o) => a + o.codAmount, 0);
    const codTransit = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'shipped').reduce((a, o) => a + o.codAmount, 0);
    const low = lowStock();
    const overdue = S.orders.filter(o => overdueDays(o) > 0).sort((a, b) => overdueDays(b) - overdueDays(a));
    const overdueTot = overdue.reduce((a, o) => a + orderBal(o), 0);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(td, -i), os = live.filter(o => o.date === d);
      days.push({ label: d, v: os.reduce((a, o) => a + o.total, 0), n: os.length, today: i === 0 });
    }
    const d30 = addDays(td, -29), chs = {};
    live.filter(o => o.date >= d30).forEach(o => { const c = chs[o.channel] || (chs[o.channel] = { n: 0, v: 0 }); c.n++; c.v += o.total; });
    const chRows = Object.entries(chs).sort((a, b) => b[1].v - a[1].v), chMax = Math.max(1, ...chRows.map(r => r[1].v));
    const attention = S.orders.filter(o => !o.cancelled && ['new', 'confirmed', 'packed', 'shipped'].includes(o.status)).sort((a, b) => a.id - b.id).slice(0, 8);
    const stageBtn = o => {
      if (o.status === 'new') return `<button class="btn sm pri" data-qact="confirmed" data-oid="${o.id}">${t('Confirm')}</button>`;
      if (o.status === 'confirmed') return `<button class="btn sm pri" data-qact="pack" data-oid="${o.id}">${t('Pack & print label')}</button>`;
      if (o.status === 'packed') return `<button class="btn sm pri" data-qact="ship" data-oid="${o.id}">${t('Ship')}</button>`;
      if (o.status === 'shipped') return `<button class="btn sm" data-qact="delivered" data-oid="${o.id}">${t('Deliver')}</button>`;
      return '';
    };
    return `${pageBar(`<button class="btn pri" id="d-pos">+ ${t('Quick POS / Place order')}</button><button class="btn" id="d-ord">${t('Orders')}</button><button class="btn" id="d-pack">${t('Pack & print label')} (${cnt('confirmed')})</button><button class="btn" id="d-ship">${t('Ship & tracking')} (${cnt('packed')})</button><button class="btn" id="d-inv">${t('Invoices')}</button><button class="btn" id="d-quo">${t('Quotations')}</button>${adm ? `<button class="btn" id="d-po">${t('Purchasing')}</button>` : ''}`)}
    <div class="grid gA">
      <div class="card kpi click" data-nav="today"><div class="l">${t("Today's orders")}</div><div class="n">${tOrders.length}</div><div class="d">${money(sales)}</div></div>
      <div class="card kpi click ${toPack ? 'warn' : ''}" data-nav="topack"><div class="l">${t('To pack / process')}</div><div class="n">${toPack}</div><div class="d">${t('new, confirmed, packed')}</div></div>
      <div class="card kpi click" data-nav="shipped"><div class="l">${t('On the way')}</div><div class="n">${transit}</div><div class="d">${t('shipped, not delivered')}</div></div>
      <div class="card kpi click ${codOut > 0 ? 'warn' : ''}" data-nav="cod"><div class="l">${t('COD to receive')}</div><div class="n">${money(codOut)}</div><div class="d">${t('in transit')}: ${money(codTransit)}</div></div>
      <div class="card kpi click ${overdue.length ? 'bad' : 'ok'}" data-nav="overdue"><div class="l">${t('Overdue credit / invoices')}</div><div class="n">${overdue.length}</div><div class="d">${money(overdueTot)}</div></div>
      <div class="card kpi click ${low.length ? 'bad' : 'ok'}" data-nav="low"><div class="l">${t('Low stock items')}</div><div class="n">${low.length}</div><div class="d">${t('at or below reorder level')}</div></div></div>
    ${overdue.length ? `<div class="card sp14" style="border-color:var(--bad)"><div class="flex"><h2 style="color:var(--bad)">⚠ ${t('Overdue credit / invoices')} (${overdue.length} · ${money(overdueTot)})</h2><button class="btn sm" style="margin-left:auto" data-nav="overdue">${t('View all')}</button></div>
    <table>${overdue.slice(0, 6).map(o => `<tr class="click" data-open="${o.id}"><td><b>${esc(o.invoiceNo || o.no)}</b>${o.invoiceNo ? ` <span class="muted small">${esc(o.no)}</span>` : ''}<div class="muted small">${t('Due')}: ${esc(orderDueDate(o))} · <span class="badge b-bad">${t('OVERDUE')} (${overdueDays(o)}d)</span></div></td><td>${esc(o.cName)}<div class="muted small">${esc(o.cPhone)}</div></td><td class="num"><b>${money(orderBal(o))}</b></td><td class="num" data-stop>${o.cPhone ? `<button class="btn sm" data-drem="${o.id}">${t('Remind')}</button> ` : ''}<button class="btn sm pri" data-dpay="${o.id}">${t('Pay')}</button></td></tr>`).join('')}</table></div>` : ''}
    <div class="card sp14"><h2>${t('Order pipeline')}</h2><div class="pipe">
      <div class="pipe-s" data-stnav="new"><div class="l">1. ${t('New')}</div><div class="n">${cnt('new')}</div></div>
      <div class="pipe-s" data-stnav="confirmed"><div class="l">2. ${t('Confirmed')}</div><div class="n">${cnt('confirmed')}</div></div>
      <div class="pipe-s" data-stnav="packed"><div class="l">3. ${t('Packed')}</div><div class="n">${cnt('packed')}</div></div>
      <div class="pipe-s" data-stnav="shipped"><div class="l">4. ${t('Shipped')}</div><div class="n">${cnt('shipped')}</div></div>
      <div class="pipe-s" data-stnav="delivered"><div class="l">5. ${t('Delivered')}</div><div class="n">${cnt('delivered')}</div></div>
      <div class="pipe-s" data-nav="returns"><div class="l">6. ${t('Returns / Disputes')}</div><div class="n">${S.returns.length}</div></div>
    </div></div>
    <div class="grid g2 sp14"><div class="card"><h2>${t('Sales - last 14 days')}</h2>${barChart(days)}</div>
      <div class="card"><h2>${t('Channels - last 30 days')}</h2>${chRows.length ? chRows.map(([k, c]) => `<div style="margin:8px 0"><div class="flex"><b>${esc(chName(k))}</b><span class="muted small" style="margin-left:auto">${c.n} ${t('orders')} · ${money(c.v)}</span></div><div style="height:8px;background:var(--line);border-radius:5px;margin-top:4px"><div style="height:8px;width:${Math.round(c.v / chMax * 100)}%;background:var(--pri);border-radius:5px"></div></div></div>`).join('') : empty('No orders in this period yet.')}</div></div>
    <div class="grid g2 sp14"><div class="card"><h2>${t('Orders waiting for action')}</h2>${attention.length ? `<table>${attention.map(o => `<tr class="click" data-open="${o.id}"><td><b>${esc(o.no)}</b><div class="muted small">${esc(o.date)}</div></td><td>${esc(o.cName)}</td><td>${stBadge(o.status)}</td><td class="num">${money(o.total)}</td><td class="num" data-stop>${stageBtn(o)}</td></tr>`).join('')}</table>` : empty('Nothing waiting. All caught up!')}</div>
      <div class="card"><h2>${t('Low stock')}</h2>${low.length ? `<table>${low.slice(0, 8).map(x => `<tr><td>${esc(x.p.name)} <span class="muted">${esc(x.v.attrs)}</span><div class="muted small">${esc(x.v.sku)}</div></td><td class="num"><span class="badge ${x.total <= 0 ? 'b-bad' : 'b-warn'}">${x.total}</span></td><td class="num muted small">${t('reorder at')} ${x.v.reorder}</td></tr>`).join('')}</table>` : empty('All items are well stocked.')}</div></div>`;
  },
  mount(el) {
    const goOrders = patch => { UI.orders = Object.assign({ status: 'all', channel: '', q: '', from: '', to: '', pay: '', limit: 150, sel: {} }, patch); location.hash = '#/orders'; };
    $('#d-pos').onclick = () => orderForm();
    $('#d-ord').onclick = () => goOrders({});
    $('#d-pack').onclick = () => goOrders({ status: 'confirmed' });
    $('#d-ship').onclick = () => goOrders({ status: 'packed' });
    $('#d-inv').onclick = () => { location.hash = '#/invoices'; };
    $('#d-quo').onclick = () => { location.hash = '#/quotations'; };
    const dpo = $('#d-po'); if (dpo) dpo.onclick = () => { location.hash = '#/purchasing'; };
    $$('[data-stnav]', el).forEach(c => c.onclick = () => goOrders({ status: c.dataset.stnav }));
    $$('[data-nav]', el).forEach(c => c.onclick = () => {
      const k = c.dataset.nav;
      if (k === 'today') goOrders({ from: today(), to: today() });
      else if (k === 'topack') goOrders({ status: 'confirmed' });
      else if (k === 'shipped') goOrders({ status: 'shipped' });
      else if (k === 'cod') { UI.delivery = { tab: 'cod' }; location.hash = '#/delivery'; }
      else if (k === 'overdue') { UI.invoices = Object.assign(UI.invoices || {}, { tab: 'overdue', q: '' }); location.hash = '#/invoices'; }
      else if (k === 'low') { UI.stock = Object.assign(UI.stock || {}, { tab: 'levels', low: true }); location.hash = '#/stock'; }
      else if (k === 'returns') { location.hash = '#/returns'; }
    });
    $$('tr[data-open]', el).forEach(r => r.onclick = e => { if (e.target.closest('[data-stop]')) return; openOrder(+r.dataset.open); });
    $$('[data-qact]', el).forEach(b => b.onclick = () => runOrderQuickAction(+b.dataset.oid, b.dataset.qact));
    $$('[data-drem]', el).forEach(b => b.onclick = () => sendPaymentReminderWA(OX[b.dataset.drem]));
    $$('[data-dpay]', el).forEach(b => b.onclick = () => paymentDlg(OX[b.dataset.dpay], () => reload()));
  }
};

async function runOrderQuickAction(id, action) {
  const o = OX[id]; if (!o) return;
  if (action === 'pack') {
    const r = await act(() => api('POST', '/api/orders/status', { id, status: 'packed' }), 'Packed - printing shipping label');
    if (r) { await reload(); printDoc('label', OX[id]); }
    return;
  }
  if (action === 'ship') {
    courierDlg(o, 'shipped', async () => { await reload(); });
    return;
  }
  const r = await act(() => api('POST', '/api/orders/status', { id, status: action }), 'Updated');
  if (r) await reload();
}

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
      if (q && !(`${o.no} ${o.invoiceNo || ''} ${o.cName} ${o.cPhone} ${o.channelRef} ${o.waybill} ${o.cCity}`.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => b.id - a.id);
    const total = list.length, shown = list.slice(0, u.limit);
    const selN = Object.keys(u.sel).length;
    const chip = (k, label) => `<button class="chip ${u.status === k ? 'on' : ''}" data-st="${k}">${esc(label)}<span class="c">${counts[k] || 0}</span></button>`;
    const rowAct = o => {
      if (o.cancelled || o.status === 'returned') return '';
      if (o.status === 'new') return `<button class="btn sm pri" data-qact="confirmed" data-oid="${o.id}">${t('Confirm')}</button>`;
      if (o.status === 'confirmed') return `<button class="btn sm pri" data-qact="pack" data-oid="${o.id}">${t('Pack & print label')}</button>`;
      if (o.status === 'packed') return `<button class="btn sm pri" data-qact="ship" data-oid="${o.id}">${t('Ship')}</button>`;
      if (o.status === 'shipped') return `<button class="btn sm" data-qact="delivered" data-oid="${o.id}">${t('Deliver')}</button>`;
      if (o.status === 'delivered') return `<button class="btn sm" data-qwa="${o.id}">WhatsApp</button>`;
      return '';
    };
    return `${pageBar(`<button class="btn pri" id="o-new">+ ${t('Quick POS / Place order')}</button><button class="btn" id="o-imp">${t('Import from CSV')}</button><span class="sp"></span>
      <input id="o-q" placeholder="${esc(t('Search order, name, phone, waybill...'))}" value="${esc(u.q)}" style="min-width:260px">`)}
    <div class="chips" style="margin-bottom:12px">${chip('all', t('All'))}${STATUSES.map(s => chip(s, stLabel(s))).join('')}${chip('cancelled', stLabel('cancelled'))}${chip('returned', stLabel('returned'))}</div>
    ${pageBar(`<select id="o-ch"><option value="">${t('All channels')}</option>${chOpts(u.channel)}</select>
      <select id="o-pay"><option value="">${t('Any payment')}</option><option value="unpaid" ${u.pay === 'unpaid' ? 'selected' : ''}>${t('Balance due')}</option><option value="cod" ${u.pay === 'cod' ? 'selected' : ''}>${t('COD pending')}</option></select>
      <label class="muted small">${t('From')} <input type="date" id="o-from" value="${esc(u.from)}"></label><label class="muted small">${t('To')} <input type="date" id="o-to" value="${esc(u.to)}"></label>
      <button class="link" id="o-clr">${t('Clear filters')}</button><span class="sp"></span>
      ${selN ? `<span class="muted">${selN} ${t('selected')}</span><button class="btn sm" id="b-lab">${t('Print labels')}</button><button class="btn sm" id="b-slip">${t('Print packing slips')}</button><button class="btn sm pri" id="b-pack">${t('Pack & print labels')}</button>` : ''}`)}
    <div class="tw">${shown.length ? `<table><thead><tr><th><input type="checkbox" id="o-all"></th><th>${t('Order')}</th><th>${t('Date')}</th><th>${t('Customer')}</th><th>${t('Channel')}</th><th>${t('Courier')}</th><th class="num">${t('Total')}</th><th class="num">${t('Balance')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>
      ${shown.map(o => { const k = KX[o.courierId], bal = orderBal(o); return `<tr class="click" data-open="${o.id}"><td data-stop><input type="checkbox" class="o-sel" data-id="${o.id}" ${u.sel[o.id] ? 'checked' : ''}></td><td><b>${esc(o.no)}</b>${o.invoiceNo ? `<div class="muted small">${esc(o.invoiceNo)}</div>` : o.channelRef ? `<div class="muted small">${esc(o.channelRef)}</div>` : ''}</td><td>${esc(o.date)}</td><td>${esc(o.cName)}<div class="muted small">${esc(o.cPhone)}${o.cCity ? ' · ' + esc(o.cCity) : ''}</div></td><td>${esc(chName(o.channel))}</td><td>${k ? esc(k.name) : '<span class="muted">-</span>'}${o.waybill ? `<div class="muted small">${esc(o.waybill)}</div>` : ''}</td><td class="num">${money(o.total)}</td><td class="num">${o.cancelled ? '-' : bal > 0.005 ? `<span class="badge ${o.payMethod === 'cod' ? 'b-warn' : 'b-bad'}">${o.payMethod === 'cod' ? 'COD ' : ''}${money(bal)}</span>` : `<span class="badge b-ok">${t('Paid')}</span>`}</td><td>${stBadge(o.cancelled ? 'cancelled' : o.status)}</td><td class="num" data-stop>${rowAct(o)}</td></tr>`; }).join('')}</tbody></table>` : empty('No orders match.')}</div>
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
    $$('[data-qact]', el).forEach(b => b.onclick = () => runOrderQuickAction(+b.dataset.oid, b.dataset.qact));
    $$('[data-qwa]', el).forEach(b => b.onclick = () => sendWA(OX[b.dataset.qwa], 'auto'));
    $$('.o-sel', el).forEach(c => c.onchange = () => { if (c.checked) u.sel[c.dataset.id] = 1; else delete u.sel[c.dataset.id]; rerender(); });
    const all = $('#o-all'); if (all) all.onchange = () => { $$('.o-sel', el).forEach(c => { if (all.checked) u.sel[c.dataset.id] = 1; else delete u.sel[c.dataset.id]; }); rerender(); };
    const sel = () => Object.keys(u.sel).map(id => OX[id]).filter(Boolean);
    const bl = $('#b-lab'); if (bl) bl.onclick = () => printLabels(sel());
    const bs = $('#b-slip'); if (bs) bs.onclick = () => printHTML('Packing slips', slipCSS + '.pg{page-break-after:always}', sel().map(slipHTML).join(''));
    const bp = $('#b-pack'); if (bp) bp.onclick = async () => {
      let ok = 0, bad = [], packedIds = [];
      for (const o of sel()) { if (o.status === 'packed' || o.status === 'shipped' || o.status === 'delivered' || o.cancelled) continue; try { await api('POST', '/api/orders/status', { id: o.id, status: 'packed' }); ok++; packedIds.push(o.id); } catch (e) { bad.push(o.no + ': ' + e.message); } }
      u.sel = {}; await reload(); toast(`${ok} ${t('orders marked as packed')}` + (bad.length ? ' | ' + bad.join('; ') : ''), bad.length > 0);
      if (packedIds.length) printLabels(packedIds.map(id => OX[id]).filter(Boolean));
    };
  }
};

// ====== Order form (new / edit) ======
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
  const pv = st.points > 0 ? r2(st.points * s.loyaltyValue) : 0;
  const net = sub - codeDisc - st.manualDisc - pv;
  let vat = 0, total = net;
  if (s.vatEnabled && s.vatRate > 0) {
    if (s.vatInclusive) vat = r2(net - net / (1 + s.vatRate / 100));
    else { vat = r2(net * s.vatRate / 100); total = net + vat; }
  }
  total = r2(total + st.shipping);
  return { sub, codeDisc, codeErr, pv, net: r2(net), vat, total };
}

const SL_CITIES = ['Colombo', 'Kandy', 'Galle', 'Gampaha', 'Negombo', 'Kurunegala', 'Matara', 'Kalutara', 'Ratnapura', 'Badulla', 'Anuradhapura', 'Jaffna', 'Batticaloa', 'Trincomalee', 'Kegalle', 'Panadura', 'Maharagama', 'Nugegoda', 'Dehiwala', 'Mount Lavinia', 'Wattala', 'Moratuwa', 'Kadawatha', 'Kiribathgoda', 'Malabe', 'Homagama', 'Avissawella', 'Piliyandala', 'Horana', 'Matale', 'Nuwara Eliya', 'Polonnaruwa', 'Ampara', 'Chilaw', 'Puttalam', 'Vavuniya', 'Mannar', 'Monaragala', 'Hambantota', 'Ratmalana', 'Kottawa', 'Ja-Ela', 'Ragama', 'Kandana', 'Kelaniya', 'Peliyagoda', 'Battaramulla', 'Rajagiriya', 'Boralesgamuwa', 'Thalawathugoda', 'Nawala', 'Kohuwala', 'Wellawatte', 'Bambalapitiya', 'Katunayake', 'Minuwangoda', 'Veyangoda', 'Kuliyapitiya', 'Tangalle', 'Weligama', 'Ambalangoda', 'Dambulla', 'Hatton', 'Bandarawela', 'Balangoda', 'Kalmunai', 'Pannipitiya', 'Athurugiriya', 'Kaduwela', 'Kolonnawa'];

function parseChatOrder(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return null;
  let lines = txt.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (lines.length === 1 && txt.includes(',')) {
    lines = txt.split(',').map(s => s.trim()).filter(Boolean);
  }
  let phone = '', name = '', address = '', city = '', channel = '', payMethod = '';
  const items = [];
  const lowTxt = txt.toLowerCase();
  if (/\b(fb|facebook|messenger)\b/.test(lowTxt)) channel = 'facebook';
  else if (/\b(wa|whatsapp)\b/.test(lowTxt)) channel = 'whatsapp';
  else if (/\b(ig|insta|instagram)\b/.test(lowTxt)) channel = 'instagram';
  if (/\b(cod|cash on delivery)\b/.test(lowTxt)) payMethod = 'cod';
  else if (/\b(bank|transfer|slip)\b/.test(lowTxt)) payMethod = 'bank';
  else if (/\b(card|visa|master)\b/.test(lowTxt)) payMethod = 'card';

  const normPh = s => {
    const d = s.replace(/\D/g, '');
    if (d.startsWith('94') && d.length >= 11) return '0' + d.slice(2, 11);
    if (d.length === 9 && /^[1-9]/.test(d)) return '0' + d;
    if (d.length === 10 && d.startsWith('0')) return d;
    return '';
  };

  const matchProduct = line => {
    const clean = line.replace(/^(item|product|order)\s*[:\-]\s*/i, '').trim();
    let qty = 1;
    let qStr = clean;
    const qm = clean.match(/(?:^|\s)(?:x|\*|qty[:\s]*)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:x|pcs?|units?|nos?)\b|\s(\d{1,2})$/i);
    if (qm) {
      qty = Math.max(1, parseInt(qm[1] || qm[2] || qm[3], 10) || 1);
      qStr = clean.slice(0, qm.index).trim() || clean.replace(qm[0], '').trim();
    }
    const lc = qStr.toLowerCase();
    if (!lc || lc.length < 2) return null;
    let best = null, bestScore = 0;
    for (const p of S.products) {
      if (!p.active) continue;
      for (const v of p.variants) {
        if (v.sku && lc.includes(v.sku.toLowerCase())) return { p, v, qty };
        if (v.barcode && lc.includes(v.barcode.toLowerCase())) return { p, v, qty };
        const full = `${p.name} ${v.attrs}`.toLowerCase();
        const tokens = full.split(/[\s\/\-]+/).filter(w => w.length >= 2);
        const hit = tokens.filter(w => lc.includes(w)).length;
        const score = tokens.length ? hit / tokens.length : 0;
        if (hit >= 1 && score > bestScore && (hit >= 2 || full === lc || p.name.toLowerCase() === lc)) {
          bestScore = score; best = { p, v, qty };
        }
      }
    }
    return bestScore >= 0.5 ? best : null;
  };

  const leftover = [];
  for (const rawLine of lines) {
    let ln = rawLine.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim();
    if (!ln || /^(hi+|hello+|hey+|good\s*(morning|afternoon|evening)|order\s*ekak|please\s*order)$/i.test(ln)) continue;

    // Labeled fields
    if (/^(name|customer|cust)\s*[:\-]/i.test(ln)) { name = ln.replace(/^(name|customer|cust)\s*[:\-]\s*/i, '').trim(); continue; }
    if (/^(city|town|area)\s*[:\-]/i.test(ln)) { city = ln.replace(/^(city|town|area)\s*[:\-]\s*/i, '').trim(); continue; }
    if (/^(address|addr|delivery(\s*address)?|location)\s*[:\-]/i.test(ln)) {
      const a = ln.replace(/^(address|addr|delivery(\s*address)?|location)\s*[:\-]\s*/i, '').trim();
      address = address ? address + ', ' + a : a;
      continue;
    }

    // Phone check
    const phMatch = ln.match(/(?:\+?94[\s-]?|0)?[1-9]\d[\s-]?\d{3}[\s-]?\d{4}/);
    if (phMatch && !phone) {
      const np = normPh(phMatch[0]);
      if (np) {
        phone = np;
        const rest = ln.replace(phMatch[0], '').replace(/^(phone|tel|mobile|tp|contact)\s*[:\-]?\s*/i, '').trim();
        if (!rest || rest.length < 2) continue;
        ln = rest;
      }
    }

    // Product match check
    const prodHit = matchProduct(ln);
    if (prodHit) {
      items.push(prodHit);
      continue;
    }
    if (/^(cod|cash on delivery|bank|bank transfer|card)$/i.test(ln)) continue;
    leftover.push(ln);
  }

  for (const ln of leftover) {
    if (!city) {
      const cHit = SL_CITIES.find(c => new RegExp('\\b' + c.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '\\b', 'i').test(ln));
      if (cHit) city = cHit;
    }
    const looksAddr = /\d|\/|\b(no|rd|road|lane|ln|st|street|mw|mawatha|place|ave|garden|waththa|town|city)\b/i.test(ln);
    if (!name && !looksAddr && ln.length <= 45) name = ln;
    else address = address ? address + ', ' + ln : ln;
  }
  return { name, phone, address, city, channel, payMethod, items };
}

function orderForm(editId) {
  const ex = editId ? OX[editId] : null;
  const defLoc = ex ? ex.locId : (S.locations[0] || {}).id;
  const st = {
    editing: ex, customerId: ex ? ex.customerId : 0,
    lines: ex ? ex.lines.map(l => ({ variantId: l.variantId, qty: l.qty, price: l.price, discount: l.discount || 0, warranty: l.warranty })) : [],
    code: ex ? ex.code : '', manualDisc: ex ? ex.manualDisc : 0, points: ex ? ex.pointsUsed : 0, shipping: ex ? ex.shipping : 0,
    autoPaid: true, paid: 0
  };
  const defCh = ex ? ex.channel : (S.settings.channels[0] || {}).key;
  const cats = [...new Set(S.products.filter(p => p.active && p.category).map(p => p.category))].sort();
  let posCat = '', posQ = '';
  const body = `<div class="card" style="box-shadow:none;margin-bottom:12px;padding:10px 14px">
    <div class="flex wrap"><b style="font-size:13px">✨ ${t('Smart Paste (FB / WhatsApp message)')}</b><span class="muted small" id="chat-msg">${t('Paste customer message with name, phone, address & items to auto-fill')}</span></div>
    <div class="flex wrap sp8"><textarea id="chat-in" rows="2" style="flex:1;min-width:240px" placeholder="${esc(t('e.g. Kamal Silva, 0771234567, 12 Temple Rd Kandy, Smart Watch x1, COD'))}"></textarea><button type="button" class="btn pri" id="chat-go">${t('Auto-fill order')}</button></div>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1.45fr) minmax(0,1.15fr);gap:16px" id="of">
  <div>
    <div class="card" style="box-shadow:none"><h2>${t('Items')} (POS)</h2>
      <div class="flex wrap"><input id="iq" placeholder="${esc(t('Scan barcode, SKU or search item...'))}" autocomplete="off" style="flex:1;min-width:200px"></div>
      <div class="chips sp8" id="pos-cats"><button class="chip on" data-cat="">${t('All items')}</button>${cats.map(c => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="pos-grid" id="pos-grid"></div>
    </div>
    <div class="card sp14" style="box-shadow:none"><h2>${t('Customer')}</h2>
      <div class="fld pick"><label>${t('Find existing customer (name or phone)')}</label><input id="cq" placeholder="${esc(t('Type to search...'))}" autocomplete="off" data-nofocus><div class="pick-list" id="cl" hidden></div></div>
      <div id="cwarn"></div>
      <div class="row">${fld('Name', `<input name="cName" value="${esc(ex ? ex.cName : '')}">`)}${fld('Phone', `<input name="cPhone" value="${esc(ex ? ex.cPhone : '')}" inputmode="tel">`)}</div>
      <div class="row">${fld('Address', `<input name="cAddress" value="${esc(ex ? ex.cAddress : '')}">`)}${fld('City', `<input name="cCity" value="${esc(ex ? ex.cCity : '')}">`)}</div>
    </div>
  </div>
  <div>
    <div class="card" style="box-shadow:none"><h2>${t('Cart')}</h2><div id="lines"></div></div>
    <div class="card sp14" style="box-shadow:none"><div class="row">${fld('Date', `<input type="date" name="date" value="${esc(ex ? ex.date : today())}">`)}${fld('Channel', `<select name="channel">${chOpts(defCh)}</select>`)}</div>
      <div class="row">${fld('Channel order ref (optional)', `<input name="channelRef" value="${esc(ex ? ex.channelRef : '')}">`)}${fld('Ship from', `<select name="locId">${locOpts(defLoc)}</select>`)}</div>
      <div id="sum" class="sp8"></div>
      <div class="row sp8">${fld('Discount code', `<div class="flex"><input name="code" value="${esc(st.code)}" style="text-transform:uppercase"></div>`)}${fld('Extra discount', `<input name="manualDisc" type="number" min="0" step="0.01" value="${st.manualDisc || ''}">`)}</div>
      <div class="row"><div id="ptsbox">${fld('Loyalty points to use', `<input name="points" type="number" min="0" step="1" value="${st.points || ''}">`)}</div>${fld('Delivery charge (customer pays)', `<input name="shipping" type="number" min="0" step="0.01" value="${st.shipping || ''}">`)}</div></div>
    <div class="card sp14" style="box-shadow:none">
      ${ex ? '' : `<div class="row">${fld('Payment method', `<select name="payMethod">${['cash', 'card', 'bank', 'online', 'cod', 'credit'].map(m => `<option value="${m}">${esc(payLabel(m))}</option>`).join('')}</select>`)}${fld('Paid now', `<input name="paid" type="number" min="0" step="0.01">`)}</div>
      <div class="row">${fld('Order status', `<select name="status">${STATUSES.map(s => `<option value="${s}">${esc(stLabel(s))}</option>`).join('')}</select>`)}${fld('Payment due date', `<input name="dueDate" type="date" value="">`)}</div>`}
      ${ex ? `<div class="row">${fld('Payment method', `<select name="payMethod">${['cash', 'card', 'bank', 'online', 'cod', 'credit'].map(m => `<option value="${m}" ${ex.payMethod === m ? 'selected' : ''}>${esc(payLabel(m))}</option>`).join('')}</select>`)}${fld('Payment due date', `<input name="dueDate" type="date" value="${esc(ex.dueDate || '')}">`)}</div>` : ''}
      <div class="row">${fld('Courier / rider (optional)', `<select name="courierId"><option value="">-</option>${S.couriers.filter(c => c.active || (ex && ex.courierId === c.id)).map(c => `<option value="${c.id}" ${ex && ex.courierId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}${fld('Waybill / tracking no.', `<input name="waybill" value="${esc(ex ? ex.waybill : '')}">`)}</div>
      ${fld('Notes', `<textarea name="notes" rows="2">${esc(ex ? ex.notes : '')}</textarea>`)}</div>
  </div></div><div class="err-t" id="oerr"></div>`;
  const m = modal({
    title: ex ? `${t('Edit order')} ${esc(ex.no)}` : t('Quick POS / Place order'), size: 'wide', body,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-s>${t('Place order')}</button>${ex ? '' : `<button class="btn" data-sp="label">${t('Place & print label')}</button><button class="btn pri" data-sp="invoice">${t('Place & print invoice')}</button><button class="btn" data-sp="receipt">${t('Place & print receipt')}</button>`}`
  });
  const q = m.q, F = n => m.q(`[name=${n}]`);
  m.q('[data-c]').onclick = m.close;
  const locId = () => +F('locId').value;

  const chatGo = q('#chat-go');
  if (chatGo) chatGo.onclick = () => {
    const parsed = parseChatOrder(q('#chat-in').value);
    if (!parsed) { toast(t('Paste a WhatsApp or Facebook message first'), true); return; }
    const hits = [];
    if (parsed.phone) {
      F('cPhone').value = parsed.phone; hits.push('Phone');
      const existing = S.customers.find(c => (c.phone || '').replace(/\D/g, '').replace(/^94/, '0') === parsed.phone || (c.phone2 || '').replace(/\D/g, '').replace(/^94/, '0') === parsed.phone);
      if (existing) {
        st.customerId = existing.id;
        if (!parsed.name) F('cName').value = existing.name;
        if (!parsed.address && existing.address) F('cAddress').value = existing.address;
        if (!parsed.city && existing.city) F('cCity').value = existing.city;
        showCustWarn();
      }
    }
    if (parsed.name) { F('cName').value = parsed.name; hits.push('Name'); }
    if (parsed.address) { F('cAddress').value = parsed.address; hits.push('Address'); }
    if (parsed.city) { F('cCity').value = parsed.city; hits.push('City'); }
    if (parsed.channel && S.settings.channels.some(c => c.key === parsed.channel)) { F('channel').value = parsed.channel; }
    if (parsed.payMethod && !ex) {
      F('payMethod').value = parsed.payMethod; st.autoPaid = true;
      if (parsed.payMethod === 'credit' && !F('dueDate').value) F('dueDate').value = addDays(F('date').value || today(), S.settings.creditDays ?? 14);
    }
    if (parsed.items.length) {
      for (const it of parsed.items) {
        const ex1 = st.lines.find(l => l.variantId === it.v.id);
        if (ex1) ex1.qty += it.qty;
        else st.lines.push({ variantId: it.v.id, qty: it.qty, price: it.v.price, discount: 0, warranty: it.p.warrantyMonths });
      }
      hits.push(`${parsed.items.length} item(s)`);
    }
    draw();
    q('#chat-msg').innerHTML = hits.length ? `<b style="color:var(--ok)">${t('Auto-filled')}: ${esc(hits.join(', '))}</b>` : `<span class="err-t">${t('Could not detect fields - check message format')}</span>`;
  };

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

  // --- POS catalog grid & search
  const iq = q('#iq'), posGrid = q('#pos-grid');
  function drawPOS() {
    const v = posQ.trim().toLowerCase(), loc = locId(), list = [];
    for (const p of S.products) {
      if (!p.active) continue;
      if (posCat && p.category !== posCat) continue;
      for (const vv of p.variants) {
        if (!v || `${p.name} ${vv.attrs} ${vv.sku} ${vv.barcode} ${p.category}`.toLowerCase().includes(v)) {
          list.push({ p, v: vv });
          if (list.length >= 60) break;
        }
      }
      if (list.length >= 60) break;
    }
    posGrid.innerHTML = list.length ? list.map((h, i) => {
      const a = availableAt(h.v.id, loc), out = a !== Infinity && a <= 0;
      return `<button type="button" class="pos-card ${out ? 'out' : ''}" data-pos="${i}"><div class="nm">${esc(h.p.name)}${h.v.attrs ? ` <span class="muted">${esc(h.v.attrs)}</span>` : ''}</div><div class="muted small">${esc(h.v.sku)}${a === Infinity ? '' : ` · <span class="${out ? 'err-t' : ''}">${a}</span>`}</div><div class="pr">${money(h.v.price)}</div></button>`;
    }).join('') : `<div class="empty">${t('No item found')}</div>`;
    $$('[data-pos]', posGrid).forEach(b => b.onclick = () => addItem(list[+b.dataset.pos]));
  }
  function addItem(h) {
    if (!h) return;
    const ex1 = st.lines.find(l => l.variantId === h.v.id);
    if (ex1) ex1.qty++; else st.lines.push({ variantId: h.v.id, qty: 1, price: h.v.price, discount: 0, warranty: h.p.warrantyMonths });
    draw();
  }
  $$('#pos-cats [data-cat]', m.el).forEach(b => b.onclick = () => {
    $$('#pos-cats [data-cat]', m.el).forEach(x => x.classList.remove('on'));
    b.classList.add('on'); posCat = b.dataset.cat; drawPOS();
  });
  iq.oninput = () => { posQ = iq.value; drawPOS(); };
  iq.onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault(); const v = iq.value.trim().toLowerCase(); if (!v) return;
      let exact = null;
      for (const p of S.products) for (const vv of p.variants) if (p.active && (vv.sku.toLowerCase() === v || (vv.barcode && vv.barcode.toLowerCase() === v))) exact = { p, v: vv };
      if (exact) { addItem(exact); iq.value = ''; posQ = ''; drawPOS(); }
      else { const first = $('[data-pos]', posGrid); if (first) first.click(); }
    }
  };

  // --- drawing lines + summary
  function readHeader() {
    st.code = F('code').value.trim(); st.manualDisc = num(F('manualDisc').value); st.shipping = num(F('shipping').value);
    const c = cust(); st.points = c ? Math.min(Math.max(0, Math.floor(num(F('points').value))), c.points + (ex && ex.customerId === c.id ? ex.pointsUsed : 0)) : 0;
  }
  function draw() {
    const loc = locId();
    q('#lines').innerHTML = st.lines.length ? `<table><thead><tr><th>${t('Item')}</th><th class="num">${t('Stock')}</th><th>${t('Qty')}</th><th>${t('Price')}</th><th>${t('Discount')}</th><th class="num">${t('Amount')}</th><th></th></tr></thead><tbody>${st.lines.map((l, i) => {
      const a = availableAt(l.variantId, loc), over = a !== Infinity && l.qty > a + (ex && !ex.cancelled && ex.locId === loc ? ex.lines.filter(x => x.variantId === l.variantId).reduce((z, x) => z + x.qty, 0) : 0);
      return `<tr><td>${esc(vName(l.variantId))}<div class="muted small">${esc((VX[l.variantId] || { v: {} }).v.sku || '')}</div></td><td class="num ${over ? 'err-t' : 'muted'}">${a === Infinity ? '-' : a}</td>
      <td><div class="flex" style="gap:4px"><button type="button" class="btn sm" data-qm="${i}">-</button><input class="qty" style="width:52px;text-align:center" type="number" min="1" step="1" value="${l.qty}" data-k="qty" data-i="${i}"><button type="button" class="btn sm" data-qp="${i}">+</button></div></td><td><input class="pr" style="width:82px" type="number" min="0" step="0.01" value="${l.price}" data-k="price" data-i="${i}"></td><td><input class="pr" style="width:72px" type="number" min="0" step="0.01" value="${l.discount || ''}" data-k="discount" data-i="${i}"></td>
      <td class="num">${money(l.qty * l.price - l.discount)}</td><td><button class="link" data-rm="${i}">✕</button></td></tr>`; }).join('')}</tbody></table>` : `<div class="empty">${t('Tap products on the left or scan a barcode')}</div>`;
    $$('#lines [data-qm]', m.el).forEach(b => b.onclick = () => { const l = st.lines[+b.dataset.qm]; if (l.qty > 1) l.qty--; else st.lines.splice(+b.dataset.qm, 1); draw(); });
    $$('#lines [data-qp]', m.el).forEach(b => b.onclick = () => { st.lines[+b.dataset.qp].qty++; draw(); });
    $$('#lines [data-k]', m.el).forEach(inp => inp.onchange = () => { st.lines[+inp.dataset.i][inp.dataset.k] = inp.dataset.k === 'qty' ? Math.max(1, Math.floor(num(inp.value))) : Math.max(0, num(inp.value)); draw(); });
    $$('#lines [data-rm]', m.el).forEach(b => b.onclick = () => { st.lines.splice(+b.dataset.rm, 1); draw(); });
    readHeader();
    const T = computeTotals(st), s = S.settings;
    q('#sum').innerHTML = `<div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(T.sub)}</span>
      ${T.codeDisc ? `<span>${t('Code discount')}</span><span class="right">- ${money(T.codeDisc)}</span>` : ''}${st.manualDisc ? `<span>${t('Extra discount')}</span><span class="right">- ${money(st.manualDisc)}</span>` : ''}${T.pv ? `<span>${t('Points')}</span><span class="right">- ${money(T.pv)}</span>` : ''}
      ${s.vatEnabled ? `<span>VAT ${s.vatRate}%${s.vatInclusive ? ' (' + t('included') + ')' : ''}</span><span class="right">${money(T.vat)}</span>` : ''}${st.shipping ? `<span>${t('Delivery charge')}</span><span class="right">${money(st.shipping)}</span>` : ''}
      <div class="t"><span>${t('TOTAL')}</span><span>${money(T.total)}</span></div></div>${T.codeErr ? `<div class="err-t">${esc(T.codeErr)}</div>` : ''}`;
    if (!ex) syncPaid(T.total);
  }
  function syncPaid(total) {
    const pm = F('payMethod').value, p = F('paid');
    if (st.autoPaid) p.value = (pm === 'cod' || pm === 'credit') ? '' : total || '';
  }
  ['code', 'manualDisc', 'points', 'shipping'].forEach(n => F(n).oninput = draw);
  F('locId').onchange = () => { drawPOS(); draw(); };
  if (!ex) {
    let autoDue = true;
    F('dueDate').oninput = () => { autoDue = false; };
    F('paid').oninput = () => { st.autoPaid = false; };
    F('payMethod').onchange = () => {
      st.autoPaid = true;
      if (autoDue) F('dueDate').value = F('payMethod').value === 'credit' ? addDays(F('date').value || today(), S.settings.creditDays ?? 14) : '';
      draw();
    };
    F('channel').onchange = () => { if (F('channel').value === 'shop') { F('status').value = 'delivered'; } };
    if (S.settings.channels.length && F('channel').value === 'shop') F('status').value = 'delivered';
  }
  F('courierId').onchange = () => { };
  showCustWarn(); drawPOS(); draw();

  async function save(printKind, force) {
    const v = fv(m.el); readHeader();
    const body = {
      id: ex ? ex.id : 0, date: v.date, dueDate: v.dueDate, channel: v.channel, channelRef: v.channelRef, customerId: st.customerId, cName: v.cName, cPhone: v.cPhone, cAddress: v.cAddress, cCity: v.cCity,
      locId: +v.locId, lines: st.lines.map(l => ({ variantId: l.variantId, qty: l.qty, price: l.price, discount: l.discount, warranty: l.warranty })), code: st.code, manualDisc: st.manualDisc, pointsUsed: st.points, shipping: st.shipping,
      payMethod: v.payMethod, paid: ex ? 0 : num(v.paid), status: ex ? '' : v.status, courierId: +v.courierId || 0, waybill: v.waybill, courierFee: 0, notes: v.notes, force: !!force, issueInvoice: printKind === 'invoice'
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
  const st = o.cancelled ? 'cancelled' : o.status, k = KX[o.courierId], bal = orderBal(o);
  const editable = !o.cancelled && o.status !== 'returned' && (adm || STATUSES.indexOf(o.status) <= 1);
  const nextIdx = STATUSES.indexOf(o.status) + 1;
  const next = !o.cancelled && o.status !== 'returned' && nextIdx > 0 && nextIdx < STATUSES.length ? STATUSES[nextIdx] : null;
  const curIdx = STATUSES.indexOf(o.status);
  const stepLabels = [['new', '1. Placed'], ['confirmed', '2. Confirmed'], ['packed', '3. Packing + Label'], ['shipped', '4. Shipped'], ['delivered', '5. Finished']];
  const stepBar = `<div class="steps">${stepLabels.map(([sk, sl], i) => {
    const cls = o.cancelled ? (i === 0 ? 'bad' : '') : o.status === 'returned' ? (i === 4 ? 'bad' : 'done') : (i < curIdx || (o.status === 'delivered' && i === 4) ? 'done' : i === curIdx ? 'cur' : '');
    return `<div class="step ${cls}">${t(sl)}</div>`;
  }).join('')}${o.cancelled ? `<div class="step bad">${t('Cancelled')}</div>` : o.status === 'returned' ? `<div class="step bad">${t('Returned')}</div>` : ''}</div>`;
  const nextBtnLabel = next === 'confirmed' ? t('Confirm order') : next === 'packed' ? t('Pack & print label') : next === 'shipped' ? t('Ship & tracking') : next === 'delivered' ? t('Mark delivered (finish)') : '';
  const lines = o.lines.map(l => `<tr><td>${esc(l.name)}${l.attrs ? ' - ' + esc(l.attrs) : ''}<div class="muted small">${esc(l.sku)}${l.warranty ? ' · ' + t('Warranty') + ': ' + l.warranty + ' ' + t('months') + ' (' + t('until') + ' ' + warrantyUntil(o.date, l.warranty) + ')' : ''}</div></td><td class="num">${l.qty}</td><td class="num">${money(l.price)}</td><td class="num">${money(l.qty * l.price - l.discount)}</td></tr>`).join('');
  const body = `${stepBar}<div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px">
  <div>
    <div class="flex wrap"><h2 style="font-size:20px">${esc(o.no)}</h2>${o.invoiceNo ? `<span class="badge b-ok">${esc(o.invoiceNo)}</span>` : ''}${stBadge(st)}<span class="muted">${esc(o.date)} · ${esc(chName(o.channel))}${o.channelRef ? ' · ' + esc(o.channelRef) : ''}</span></div>
    ${o.cancelled ? `<div class="err-t">${t('Cancelled')}: ${esc(o.cancelReason)}</div>` : ''}
    <div class="card sp14" style="box-shadow:none"><div class="lbl">${t('Customer')}</div><div class="b"><b>${esc(o.cName)}</b> ${CX[o.customerId] && CX[o.customerId].blacklisted ? '<span class="badge b-bad">BLACKLISTED</span>' : ''}</div><div>${esc(o.cAddress)} ${esc(o.cCity)}</div><div>${esc(o.cPhone)}</div>
      ${k ? `<div class="sp8 lbl">${t('Courier')}</div><div>${esc(k.name)} ${o.waybill ? '· <b>' + esc(o.waybill) + '</b>' : ''}</div>` : ''}${o.notes ? `<div class="sp8 lbl">${t('Notes')}</div><div>${esc(o.notes)}</div>` : ''}</div>
    <div class="tw sp14"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Qty')}</th><th class="num">${t('Price')}</th><th class="num">${t('Amount')}</th></tr></thead><tbody>${lines}</tbody></table></div>
    <div class="card sp14" style="box-shadow:none"><div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(o.subtotal)}</span>
      ${dispDisc(o) ? `<span>${t('Discounts')}${o.code ? ' (' + esc(o.code) + ')' : ''}</span><span class="right">- ${money(dispDisc(o))}</span>` : ''}
      ${S.settings.vatEnabled ? `<span>VAT</span><span class="right">${money(o.vat)}</span>` : ''}${o.shipping ? `<span>${t('Delivery charge')}</span><span class="right">${money(o.shipping)}</span>` : ''}
      <div class="t"><span>${t('TOTAL')}</span><span>${money(o.total)}</span></div>
      ${o.returnedValue ? `<span>${t('Returned goods value')}</span><span class="right">- ${money(o.returnedValue)}</span>` : ''}
      <span>${t('Paid')} (${esc(payLabel(o.payMethod))})</span><span class="right">${money(o.paid)}</span>
      ${bal > 0.005 && !o.cancelled ? `<span><b>${t('Balance due')}</b>${o.dueDate || o.payMethod === 'credit' ? ` <span class="muted small">(${t('Due')}: ${esc(orderDueDate(o))})</span>` : ''}</span><span class="right"><b>${money(bal)}</b>${overdueDays(o) > 0 ? ` <span class="badge b-bad">${t('OVERDUE')} (${overdueDays(o)}d)</span>` : ''}</span>` : ''}
      ${adm && !o.cancelled ? `<span class="muted small">${t('Cost of goods')} / ${t('Commission')}</span><span class="right muted small">${money(o.lines.reduce((a, l) => a + l.qty * l.cost, 0))} / ${money(o.commission)}</span>` : ''}</div>
      ${o.codStatus === 'pending' ? `<div class="hint sp8">COD: ${money(o.codAmount)} ${t('to collect')}${o.status === 'delivered' ? ' - ' + t('waiting for settlement from courier') : ''}</div>` : o.codStatus === 'remitted' ? `<div class="hint sp8">COD ${t('settled')}</div>` : ''}</div>
  </div>
  <div>
    <div class="card" style="box-shadow:none"><h2>${t('Actions')}</h2><div class="flex wrap" id="acts">
      ${next ? `<button class="btn pri" data-go="${next}">${esc(nextBtnLabel)}</button>` : ''}
      ${!o.cancelled && o.status !== 'returned' ? `<button class="btn" id="a-cour">${t('Courier / waybill')}</button>` : ''}
      ${!o.cancelled && !o.invoiceNo ? `<button class="btn" id="a-inv">${t('Issue invoice')}</button>` : ''}
      ${!o.cancelled && bal > 0.005 && o.codStatus !== 'remitted' ? `<button class="btn" id="a-pay">${t('Record payment')}</button>` : ''}
      ${editable ? `<button class="btn" id="a-edit">${t('Edit')}</button>` : ''}
      ${!o.cancelled && ['shipped', 'delivered', 'returned'].includes(o.status) ? `<button class="btn" id="a-disp">${t('Dispute / Return')}</button>` : ''}
      ${!o.cancelled && ['new', 'confirmed', 'packed', 'shipped'].includes(o.status) ? `<button class="btn bad" id="a-can">${t('Cancel order')}</button>` : ''}
      ${o.cancelled && adm ? `<button class="btn" id="a-reopen">${t('Reopen')}</button>` : ''}
      ${adm ? `<button class="btn bad" id="a-del">${t('Delete')}</button>` : ''}</div></div>
    <div class="card sp14" style="box-shadow:none"><h2>${t('Print')}</h2><div class="flex wrap"><button class="btn sm" data-p="label">${t('Courier label')}</button><button class="btn sm" data-p="slip">${t('Packing slip')}</button><button class="btn sm" data-p="invoice">${t('Invoice (A4)')}</button><button class="btn sm" data-p="proforma">${t('Proforma')}</button><button class="btn sm" data-p="receipt">${t('Receipt')}</button></div>
      <h2 class="sp14">WhatsApp</h2><div class="flex wrap"><button class="btn sm pri" data-wa="auto">${t('Update customer on WhatsApp')}</button><button class="btn sm" data-wa="confirm">${t('Confirm')}</button><button class="btn sm" data-wa="packed">${t('Packed')}</button><button class="btn sm" data-wa="shipped">${t('Shipped')}</button><button class="btn sm" data-wa="delivered">${t('Delivered')}</button></div></div>
    <div class="card sp14" style="box-shadow:none"><h2>${t('History')}</h2><div class="tl">${o.history.slice().reverse().map(h => `<div><b>${esc(stLabel(h.status))}</b> <span class="muted small">${esc(h.at)} · ${esc(h.by)}</span>${h.note ? `<div class="small">${esc(h.note)}</div>` : ''}</div>`).join('')}</div>
      ${o.payments.length ? `<h2 class="sp14">${t('Payments')}</h2>${o.payments.map(p => `<div class="small"><b>${money(p.amount)}</b> ${esc(payLabel(p.method))} <span class="muted">${esc(p.date)} ${esc(p.note)}</span></div>`).join('')}` : ''}</div>
  </div></div>`;
  const m = modal({ title: t('Order'), body, size: 'wide', onMount: () => { } });
  const done = async () => { m.close(); await reload(); };
  $$('[data-p]', m.el).forEach(b => b.onclick = async () => {
    const k = b.dataset.p;
    if (k === 'invoice' && !o.invoiceNo && !o.cancelled) {
      const r = await act(() => api('POST', '/api/orders/invoice', { id }));
      if (!r) return;
      await reload();
      printDoc('invoice', OX[id]);
      m.close();
      openOrder(id);
      return;
    }
    printDoc(k, o);
  });
  $$('[data-wa]', m.el).forEach(b => b.onclick = () => sendWA(o, b.dataset.wa));
  const ai = m.q('#a-inv'); if (ai) ai.onclick = async () => { const r = await act(() => api('POST', '/api/orders/invoice', { id }), 'Invoice issued'); if (r) { await done(); openOrder(id); } };
  const go = m.q('[data-go]');
  if (go) go.onclick = () => {
    const to = go.dataset.go;
    if (to === 'shipped') return courierDlg(o, 'shipped', async () => { await done(); openOrder(id); });
    act(() => api('POST', '/api/orders/status', { id, status: to }), to === 'packed' ? 'Packed - printing shipping label' : 'Updated').then(async r => {
      if (r) { await done(); if (to === 'packed') printDoc('label', OX[id]); openOrder(id); }
    });
  };
  const ec = m.q('#a-cour'); if (ec) ec.onclick = () => courierDlg(o, null, async () => { await done(); openOrder(id); });
  const ep = m.q('#a-pay'); if (ep) ep.onclick = () => paymentDlg(o, async () => { await done(); openOrder(id); });
  const ee = m.q('#a-edit'); if (ee) ee.onclick = () => { m.close(); orderForm(id); };
  const edp = m.q('#a-disp'); if (edp) edp.onclick = () => { m.close(); returnDlg(id, o.status === 'delivered' ? 'dispute' : 'return'); };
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
    title: t('Import orders from CSV'), size: 'mid',
    body: `<p class="hint">${t('Export orders from your website (WooCommerce, Shopify, etc.) as CSV, then pick it here. Items are matched by SKU, so your products must exist first.')} <button class="link" id="tpl">${t('Download a template')}</button></p>
    <input type="file" id="f" accept=".csv,text/csv"><div id="map" class="sp14"></div><div id="res"></div>`,
    foot: `<button class="btn" data-c>${t('Close')}</button><button class="btn pri" data-ok disabled>${t('Import')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('#tpl').onclick = () => downloadCSV('orders-template.csv', [['order_id', 'date', 'customer_name', 'phone', 'address', 'city', 'sku', 'qty', 'price', 'shipping', 'payment'], ['WEB-1001', today(), 'Nimal Perera', '0771234567', '12 Temple Rd', 'Kandy', 'SKU-00001', '2', '1500', '350', 'cod']]);
  let rows = [], hdr = [];
  const FIELDS = [['ref', 'Order ID / number', /order|^id$|number|ref/i], ['date', 'Date', /date/i], ['name', 'Customer name', /name|customer/i], ['phone', 'Phone', /phone|mobile|tel/i], ['address', 'Address', /address|street/i], ['city', 'City', /city|town/i], ['sku', 'SKU', /sku|code/i], ['qty', 'Quantity', /qty|quantity/i], ['price', 'Unit price', /price/i], ['ship', 'Shipping', /ship/i], ['pay', 'Payment method', /pay/i]];
  m.q('#f').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const all = parseCSV(await f.text()); if (all.length < 2) { toast(t('The file is empty'), true); return; }
    hdr = all[0].map(x => x.trim()); rows = all.slice(1);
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
