'use strict';
// ====== Couriers & COD ======
PAGES.delivery = {
  title: 'Couriers & COD',
  render() {
    const u = UI.delivery || (UI.delivery = { tab: 'queue' });
    const adm = isAdmin();
    const tabs = [['queue', 'Delivery queue']].concat(adm ? [['cod', 'COD settlement'], ['couriers', 'Couriers & riders']] : []);
    if (!tabs.find(x => x[0] === u.tab)) u.tab = 'queue';
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>${this['tab_' + u.tab](u)}`;
  },
  tab_queue() {
    const ready = S.orders.filter(o => !o.cancelled && o.status === 'packed').sort((a, b) => a.id - b.id);
    const transit = S.orders.filter(o => !o.cancelled && o.status === 'shipped').sort((a, b) => a.id - b.id);
    const tbl = (list, ship) => list.length ? `<div class="tw"><table><thead><tr><th>${t('Order')}</th><th>${t('Customer')}</th><th>${t('Courier')}</th><th class="num">COD</th><th>${t('Date')}</th><th></th></tr></thead><tbody>${list.map(o => `<tr><td><b>${esc(o.no)}</b></td><td>${esc(o.cName)}<div class="muted small">${esc(o.cCity)} · ${esc(o.cPhone)}</div></td><td>${KX[o.courierId] ? esc(KX[o.courierId].name) : '-'}${o.waybill ? `<div class="muted small">${esc(o.waybill)}</div>` : ''}</td><td class="num">${o.codAmount > 0 ? money(o.codAmount) : '-'}</td><td>${esc(o.date)}</td><td class="num"><button class="btn sm" data-view="${o.id}">${t('Open')}</button> ${ship ? `<button class="btn sm pri" data-ship="${o.id}">${t('Ship')}</button>` : `<button class="btn sm pri" data-deliv="${o.id}">${t('Delivered')}</button>`}</td></tr>`).join('')}</tbody></table></div>` : empty('Nothing here.');
    return `${pageBar(`<button class="btn" id="q-exp">${t('Export packed CSV (for courier)')}</button><button class="btn" id="q-imp">${t('Import tracking CSV')}</button>`)}
    <div class="card"><h2>${t('Packed - ready to hand over')} (${ready.length})</h2>${tbl(ready, true)}</div><div class="card sp14"><h2>${t('On the way')} (${transit.length})</h2>${tbl(transit, false)}</div>`;
  },
  tab_cod(u) {
    const pend = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'delivered' && !o.cancelled);
    const by = {};
    pend.forEach(o => { (by[o.courierId || 0] = by[o.courierId || 0] || []).push(o); });
    const transit = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'shipped').reduce((a, o) => a + o.codAmount, 0);
    const hist = S.remits.slice().sort((a, b) => b.id - a.id).slice(0, 100);
    return `<div class="grid gA"><div class="card kpi warn"><div class="l">${t('COD delivered, not yet received')}</div><div class="n">${money(pend.reduce((a, o) => a + o.codAmount, 0))}</div><div class="d">${pend.length} ${t('orders')}</div></div><div class="card kpi"><div class="l">${t('COD still in transit')}</div><div class="n">${money(transit)}</div></div></div>
    <div class="card sp14"><h2>${t('Waiting for settlement')}</h2>${Object.keys(by).length ? Object.entries(by).map(([cid, os]) => `<div class="flex" style="padding:8px 0;border-bottom:1px solid var(--line)"><b>${esc((KX[cid] || { name: t('(no courier)') }).name)}</b><span class="muted">${os.length} ${t('orders')} · ${money(os.reduce((a, o) => a + o.codAmount, 0))}</span><span style="margin-left:auto">${+cid ? `<button class="btn sm pri" data-settle="${cid}">${t('Record settlement')}</button>` : `<span class="muted small">${t('Assign a courier to these orders first')}</span>`}</span></div>`).join('') : empty('No COD is waiting.')}</div>
    <div class="card sp14"><h2>${t('Settlement history')}</h2>${hist.length ? `<table><thead><tr><th>${t('Date')}</th><th>${t('Courier')}</th><th class="num">${t('Orders')}</th><th class="num">COD</th><th class="num">${t('Fees')}</th><th class="num">${t('Received')}</th><th class="num">${t('Difference')}</th><th></th></tr></thead><tbody>${hist.map(r => { const diff = r2(r.received - (r.codTotal - r.fees)); return `<tr><td>${esc(r.date)}</td><td>${esc((KX[r.courierId] || {}).name || '')}</td><td class="num">${r.orderIds.length}</td><td class="num">${money(r.codTotal)}</td><td class="num">${money(r.fees)}</td><td class="num">${money(r.received)}</td><td class="num">${Math.abs(diff) < 0.005 ? '<span class="badge b-ok">OK</span>' : `<span class="badge b-bad">${money(diff)}</span>`}</td><td class="num"><button class="link" data-rdel="${r.id}">${t('Undo')}</button></td></tr>`; }).join('')}</tbody></table>` : empty('No settlements yet.')}</div>`;
  },
  tab_couriers() {
    return `${pageBar(`<button class="btn pri" id="k-new">+ ${t('New courier / rider')}</button><button class="btn" id="k-def">${t('Add Sri Lankan couriers')}</button>`)}<div class="tw">${S.couriers.length ? `<table><thead><tr><th>${t('Name')}</th><th>${t('Type')}</th><th>${t('Phone')}</th><th class="num">${t('Fee / parcel')}</th><th class="num">${t('COD handling %')}</th><th class="num">${t('Orders')}</th><th>${t('Status')}</th></tr></thead><tbody>${S.couriers.map(c => `<tr class="click" data-k="${c.id}"><td><b>${esc(c.name)}</b></td><td>${c.kind === 'rider' ? t('Own rider') : t('Courier')}</td><td>${esc(c.phone)}</td><td class="num">${money(c.fee)}</td><td class="num">${c.codPct}%</td><td class="num">${S.orders.filter(o => o.courierId === c.id).length}</td><td>${c.active ? `<span class="badge b-ok">${t('Active')}</span>` : `<span class="badge">${t('Inactive')}</span>`}</td></tr>`).join('')}</tbody></table>` : empty('No couriers yet.')}</div>`;
  },
  mount(el) {
    const u = UI.delivery;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    $$('[data-view]', el).forEach(b => b.onclick = () => openOrder(+b.dataset.view));
    $$('[data-ship]', el).forEach(b => b.onclick = () => { const o = OX[b.dataset.ship]; courierDlg(o, 'shipped', () => reload()); });
    $$('[data-deliv]', el).forEach(b => b.onclick = async () => { const r = await act(() => api('POST', '/api/orders/status', { id: +b.dataset.deliv, status: 'delivered' }), 'Updated'); if (r) reload(); });
    $$('[data-settle]', el).forEach(b => b.onclick = () => settleDlg(+b.dataset.settle));
    $$('[data-rdel]', el).forEach(b => b.onclick = async () => { if (await confirmBox(t('Undo this settlement? The orders go back to "COD waiting".'))) { const r = await act(() => api('POST', '/api/remit/delete', { id: +b.dataset.rdel }), 'Done'); if (r) reload(); } });
    const kn = $('#k-new'); if (kn) kn.onclick = () => courierEditDlg();
    $$('[data-k]', el).forEach(r => r.onclick = () => courierEditDlg(+r.dataset.k));
    const kd = $('#k-def'); if (kd) kd.onclick = async () => {
      const names = ['Domex', 'Pronto', 'Koombiyo', 'Royal Express', 'Prompt Xpress', 'Speed Post'];
      for (const n of names) if (!S.couriers.find(c => c.name.toLowerCase() === n.toLowerCase())) await api('POST', '/api/couriers', { name: n, kind: 'courier', fee: 0, codPct: 0, active: true }).catch(() => {});
      await reload(); toast(t('Couriers added - set each one\'s fee'));
    };
    const qe = $('#q-exp'); if (qe) qe.onclick = () => {
      const ready = S.orders.filter(o => !o.cancelled && o.status === 'packed').sort((a, b) => a.id - b.id);
      if (!ready.length) { toast(t('No packed orders to export'), true); return; }
      const rows = [['Order No', 'Customer Name', 'Phone', 'Address', 'City', 'COD Amount', 'Items', 'Notes']].concat(ready.map(o => [
        o.no, o.cName, o.cPhone, o.cAddress, o.cCity, o.payMethod === 'cod' ? o.codAmount : 0,
        o.lines.map(l => `${l.name}${l.attrs ? ' ' + l.attrs : ''} x${l.qty}`).join('; '), o.notes
      ]));
      downloadCSV(`courier-dispatch-${today()}.csv`, rows);
    };
    const qi = $('#q-imp'); if (qi) qi.onclick = importTrackingDlg;
  }
};

function importTrackingDlg() {
  const m = modal({
    title: t('Import tracking numbers (CSV)'), size: 'mid',
    body: `<p class="hint">${t('Upload a CSV with Order No and Waybill / Tracking No columns to mark packed orders as shipped in bulk.')}</p>
    ${fld('Courier / rider', `<select id="tc">${S.couriers.filter(c => c.active).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>`)}
    <input type="file" id="tf" accept=".csv,text/csv"><div id="tmap" class="sp14"></div><div id="tres"></div>`,
    foot: `<button class="btn" data-c>${t('Close')}</button><button class="btn pri" data-ok disabled>${t('Update & mark shipped')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  let rows = [], hdr = [];
  m.q('#tf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const all = parseCSV(await f.text()); if (all.length < 2) { toast(t('The file is empty'), true); return; }
    hdr = all[0].map(x => x.trim()); rows = all.slice(1);
    const go = hdr.findIndex(h => /order|ref|no/i.test(h));
    const gw = hdr.findIndex(h => /waybill|track|awb|cn/i.test(h));
    const gf = hdr.findIndex(h => /fee|charge|cost/i.test(h));
    const mk = (id, g, opt) => `<select id="${id}">${opt ? '<option value="">-</option>' : ''}${hdr.map((h, i) => `<option value="${i}" ${i === g ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select>`;
    m.q('#tmap').innerHTML = `<div class="row">${fld('Order No column', mk('t-o', Math.max(0, go)))}${fld('Tracking / Waybill column', mk('t-w', Math.max(0, gw)))}${fld('Courier fee (optional)', mk('t-f', gf, true))}</div><div class="hint">${rows.length} ${t('rows found')}</div>`;
    m.q('[data-ok]').disabled = false;
  };
  m.q('[data-ok]').onclick = async () => {
    const cid = +m.q('#tc').value;
    if (!cid) { toast(t('Choose a courier / rider'), true); return; }
    const co = +m.q('#t-o').value, cw = +m.q('#t-w').value, cf = m.q('#t-f').value === '' ? -1 : +m.q('#t-f').value;
    let ok = 0, errs = [];
    m.q('[data-ok]').disabled = true;
    for (const r of rows) {
      const no = (r[co] || '').trim(), wb = (r[cw] || '').trim(), fee = cf >= 0 ? num(r[cf]) : 0;
      if (!no || !wb) continue;
      const o = S.orders.find(x => x.no.toLowerCase() === no.toLowerCase() || (x.channelRef && x.channelRef.toLowerCase() === no.toLowerCase()));
      if (!o) { errs.push(`${no}: not found`); continue; }
      try { await api('POST', '/api/orders/status', { id: o.id, status: 'shipped', courierId: cid, waybill: wb, courierFee: fee }); ok++; }
      catch (e) { errs.push(`${no}: ${e.message}`); }
    }
    await reload();
    m.q('#tres').innerHTML = `<div class="card sp14" style="box-shadow:none"><b>${ok} ${t('orders marked as shipped')}</b>${errs.length ? `<div class="err-t">${errs.slice(0, 20).map(esc).join('<br>')}</div>` : ''}</div>`;
  };
}

function courierEditDlg(id) {
  const c = id ? KX[id] : { id: 0, name: '', kind: 'courier', phone: '', fee: 0, codPct: 0, active: true, notes: '' };
  const m = modal({
    title: id ? esc(c.name) : t('New courier / rider'),
    body: `<div class="row">${fld('Name', `<input name="name" value="${esc(c.name)}">`)}${fld('Type', `<select name="kind"><option value="courier" ${c.kind === 'courier' ? 'selected' : ''}>${t('Courier company')}</option><option value="rider" ${c.kind === 'rider' ? 'selected' : ''}>${t('Own rider')}</option></select>`)}</div>
    <div class="row">${fld('Phone', `<input name="phone" value="${esc(c.phone)}">`)}${fld('Default fee per parcel', `<input name="fee" type="number" min="0" step="0.01" value="${c.fee}">`)}${fld('COD handling % (of COD amount)', `<input name="codPct" type="number" min="0" max="100" step="0.01" value="${c.codPct}">`)}</div>
    <label class="chk"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}> ${t('Active')}</label>${fld('Notes', `<textarea name="notes" rows="2">${esc(c.notes)}</textarea>`)}<div class="err-t" id="e"></div>`,
    foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const v = fv(m.el); v.id = c.id; v.fee = num(v.fee); v.codPct = num(v.codPct); try { await api('POST', '/api/couriers', v); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; } };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this courier? If it has orders it will be switched to inactive.'))) { const r = await act(() => api('POST', '/api/couriers', { id: c.id, delete: true })); if (r) { m.close(); await reload(); } } };
}

function settleDlg(cid) {
  const c = KX[cid];
  const os = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'delivered' && o.courierId === cid && !o.cancelled).sort((a, b) => a.id - b.id);
  const st = os.map(o => ({ o, on: true, fee: r2((o.courierFee || c.fee) + o.codAmount * c.codPct / 100) }));
  const m = modal({
    title: t('COD settlement') + ' - ' + esc(c.name), size: 'mid',
    body: `<div class="row">${fld('Date', `<input type="date" name="date" value="${today()}">`)}${fld('Amount actually received from courier', '<input name="rec" type="number" min="0" step="0.01">')}</div>
    <div class="tw"><table><thead><tr><th></th><th>${t('Order')}</th><th>${t('Customer')}</th><th class="num">COD</th><th class="num">${t('Courier fee')}</th></tr></thead><tbody>${st.map((x, i) => `<tr><td><input type="checkbox" data-on="${i}" checked></td><td><b>${esc(x.o.no)}</b><div class="muted small">${esc(x.o.waybill)}</div></td><td>${esc(x.o.cName)}</td><td class="num">${money(x.o.codAmount)}</td><td class="num"><input class="pr" type="number" min="0" step="0.01" data-fee="${i}" value="${x.fee}"></td></tr>`).join('')}</tbody></table></div>
    <div class="card sp14" style="box-shadow:none"><div class="sum" id="ssum"></div></div>${fld('Note', '<input name="note">')}<div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save settlement')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  let recTouched = false;
  const calc = () => {
    const sel = st.filter(x => x.on), cod = r2(sel.reduce((a, x) => a + x.o.codAmount, 0)), fees = r2(sel.reduce((a, x) => a + x.fee, 0)), expect = r2(cod - fees);
    if (!recTouched) m.q('[name=rec]').value = expect;
    const rec = num(m.q('[name=rec]').value), diff = r2(rec - expect);
    m.q('#ssum').innerHTML = `<span>${t('COD collected by courier')}</span><span class="right">${money(cod)}</span><span>${t('Courier fees')}</span><span class="right">- ${money(fees)}</span><div class="t"><span>${t('Expected to receive')}</span><span>${money(expect)}</span></div><span>${t('Difference')}</span><span class="right ${Math.abs(diff) > 0.005 ? 'err-t' : ''}">${money(diff)}</span>`;
  };
  $$('[data-on]', m.el).forEach(c => c.onchange = () => { st[+c.dataset.on].on = c.checked; calc(); });
  $$('[data-fee]', m.el).forEach(c => c.oninput = () => { st[+c.dataset.fee].fee = Math.max(0, num(c.value)); calc(); });
  m.q('[name=rec]').oninput = () => { recTouched = true; calc(); };
  calc();
  m.q('[data-ok]').onclick = async () => {
    const sel = st.filter(x => x.on);
    try { await api('POST', '/api/remit', { courierId: cid, date: m.q('[name=date]').value, received: num(m.q('[name=rec]').value), note: m.q('[name=note]').value, items: sel.map(x => ({ orderId: x.o.id, fee: x.fee })) }); m.close(); await reload(); toast(t('Settlement saved')); } catch (e) { m.q('#e').textContent = e.message; }
  };
}

// ====== Returns & Disputes ======
PAGES.returns = {
  title: 'Returns & Disputes',
  render() {
    const list = S.returns.slice().sort((a, b) => b.id - a.id);
    const kindLbl = { return: 'Return', exchange: 'Exchange', refund: 'Refund only', dispute: 'Dispute' };
    return `${pageBar(`<button class="btn pri" id="r-new">+ ${t('New return / dispute')}</button>`)}<div class="tw">${list.length ? `<table><thead><tr><th>${t('Return')}</th><th>${t('Date')}</th><th>${t('Order')}</th><th>${t('Type')}</th><th>${t('Items')} / ${t('Note')}</th><th class="num">${t('Refund')}</th><th>${t('By')}</th></tr></thead><tbody>${list.map(r => `<tr class="click" data-o="${r.orderId}"><td><b>${esc(r.no)}</b></td><td>${esc(r.date)}</td><td>${esc(r.orderNo)}</td><td><span class="badge ${r.kind === 'dispute' ? 'b-warn' : ''}">${t(kindLbl[r.kind] || r.kind)}</span></td><td>${r.lines.map(l => esc(l.name) + ' x' + l.qty + (l.restock ? '' : ' (' + t('not restocked') + ')') + (l.reason ? ' - ' + esc(l.reason) : '')).join('<br>')}${r.note ? `<div class="muted small">${esc(r.note)}</div>` : ''}</td><td class="num">${r.refund ? money(r.refund) : '-'}</td><td>${esc(r.by)}</td></tr>`).join('')}</tbody></table>` : empty('No returns or disputes yet.')}</div>`;
  },
  mount(el) { $('#r-new').onclick = () => returnDlg(); $$('tr[data-o]', el).forEach(r => r.onclick = () => openOrder(+r.dataset.o)); }
};

function returnDlg(orderId, defaultKind) {
  const eligible = S.orders.filter(o => !o.cancelled && ['shipped', 'delivered', 'returned'].includes(o.status)).sort((a, b) => b.id - a.id).slice(0, 400);
  const m = modal({
    title: t('Return / dispute / refund'), size: 'mid',
    body: `${fld('Order', `<select name="o"><option value="">-</option>${eligible.map(o => `<option value="${o.id}" ${o.id === orderId ? 'selected' : ''}>${esc(o.no)} · ${esc(o.cName)} · ${money(o.total)}</option>`).join('')}</select>`)}
    <div id="rbody"></div><div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok disabled>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  let o = null;
  const draw = () => {
    if (!o) { m.q('#rbody').innerHTML = ''; m.q('[data-ok]').disabled = true; return; }
    const prev = {}; S.returns.filter(r => r.orderId === o.id).forEach(r => r.lines.forEach(l => prev[l.variantId] = (prev[l.variantId] || 0) + l.qty));
    const kd = defaultKind || 'return';
    m.q('#rbody').innerHTML = `<div class="row">${fld('Type', `<select name="kind"><option value="return" ${kd === 'return' ? 'selected' : ''}>${t('Return (goods come back)')}</option><option value="dispute" ${kd === 'dispute' ? 'selected' : ''}>${t('Dispute / issue (customer complaint, damaged...)')}</option><option value="exchange" ${kd === 'exchange' ? 'selected' : ''}>${t('Exchange (create a new order for the new item)')}</option><option value="refund" ${kd === 'refund' ? 'selected' : ''}>${t('Refund only (no goods)')}</option></select>`)}${fld('Date', `<input type="date" name="date" value="${today()}">`)}</div>
    <div class="tw"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Ordered')}</th><th class="num">${t('Already returned')}</th><th>${t('Return qty')}</th><th>${t('Reason')}</th><th>${t('Put back in stock')}</th></tr></thead><tbody>${o.lines.map((l, i) => { const mx = l.qty - (prev[l.variantId] || 0); return `<tr><td>${esc(l.name)} ${esc(l.attrs)}</td><td class="num">${l.qty}</td><td class="num">${prev[l.variantId] || 0}</td><td><input class="qty" type="number" min="0" max="${mx}" step="1" value="0" data-q="${i}" ${mx <= 0 ? 'disabled' : ''}></td><td><input data-r="${i}" placeholder="${esc(t('e.g. damaged'))}"></td><td><input type="checkbox" data-s="${i}" checked></td></tr>`; }).join('')}</tbody></table></div>
    <div class="row sp14">${fld(`Refund amount (customer paid ${money(o.paid)})`, `<input name="refund" type="number" min="0" step="0.01" value="0">`)}${fld('Refund method', `<select name="rm">${['cash', 'bank', 'card', 'online'].map(x => `<option value="${x}">${esc(payLabel(x))}</option>`).join('')}</select>`)}</div>${fld('Dispute / resolution note', '<input name="note" placeholder="e.g. Damaged parcel, replacement sent, partial refund...">')}`;
    m.q('[data-ok]').disabled = false;
    $$('[data-q]', m.el).forEach(i => i.oninput = () => {
      const t0 = o.lines.reduce((a, l, k) => a + (num(m.q(`[data-q="${k}"]`).value) * (l.price - (l.discount || 0) / l.qty)), 0);
      m.q('[name=refund]').value = Math.min(r2(t0), o.paid);
    });
  };
  m.q('[name=o]').onchange = e => { o = OX[e.target.value] || null; draw(); };
  if (orderId) { o = OX[orderId]; draw(); }
  m.q('[data-ok]').onclick = async () => {
    const kind = m.q('[name=kind]').value;
    const ls = o.lines.map((l, i) => ({ variantId: l.variantId, qty: Math.floor(num(m.q(`[data-q="${i}"]`).value)), reason: m.q(`[data-r="${i}"]`).value, restock: m.q(`[data-s="${i}"]`).checked })).filter(l => l.qty > 0);
    try { await api('POST', '/api/returns', { orderId: o.id, kind, date: m.q('[name=date]').value, lines: ls, refund: num(m.q('[name=refund]').value), refundMethod: m.q('[name=rm]').value, note: m.q('[name=note]').value }); m.close(); await reload(); toast(kind === 'dispute' ? t('Dispute recorded') : t('Return saved')); if (kind === 'exchange') toast(t('Now create a new order for the replacement item')); } catch (e) { m.q('#e').textContent = e.message; }
  };
}

// ====== Marketing: ad spend + discount codes ======
PAGES.marketing = {
  title: 'Marketing',
  render() {
    const u = UI.marketing || (UI.marketing = { tab: 'ads', from: monthStart(), to: today() });
    const tabs = [['ads', 'Ad spend'], ['codes', 'Discount codes']];
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>${u.tab === 'ads' ? this.ads(u) : this.codes()}`;
  },
  ads(u) {
    const list = S.ads.filter(a => a.date >= u.from && a.date <= u.to).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const by = {}; list.forEach(a => by[a.channel] = (by[a.channel] || 0) + a.amount);
    return `${pageBar(`<button class="btn pri" id="a-new">+ ${t('Add ad spend')}</button><span class="sp"></span><label class="muted small">${t('From')} <input type="date" id="a-from" value="${u.from}"></label><label class="muted small">${t('To')} <input type="date" id="a-to" value="${u.to}"></label>`)}
    <div class="grid gA"><div class="card kpi"><div class="l">${t('Total ad spend')}</div><div class="n">${money(list.reduce((a, x) => a + x.amount, 0))}</div></div>${Object.entries(by).map(([k, v]) => `<div class="card kpi"><div class="l">${esc(chName(k))}</div><div class="n">${money(v)}</div></div>`).join('')}</div>
    <div class="tw sp14">${list.length ? `<table><thead><tr><th>${t('Date')}</th><th>${t('Channel')}</th><th>${t('Campaign')}</th><th class="num">${t('Amount')}</th><th>${t('Note')}</th></tr></thead><tbody>${list.map(a => `<tr class="click" data-ad="${a.id}"><td>${esc(a.date)}</td><td>${esc(chName(a.channel))}</td><td>${esc(a.campaign)}</td><td class="num">${money(a.amount)}</td><td>${esc(a.note)}</td></tr>`).join('')}</tbody></table>` : empty('No ad spend recorded in this period.')}</div>`;
  },
  codes() {
    return `${pageBar(`<button class="btn pri" id="d-new">+ ${t('New discount code')}</button>`)}<div class="tw">${S.codes.length ? `<table><thead><tr><th>${t('Code')}</th><th>${t('Discount')}</th><th class="num">${t('Min order')}</th><th class="num">${t('Used')}</th><th>${t('Expiry')}</th><th>${t('Status')}</th></tr></thead><tbody>${S.codes.map(c => `<tr class="click" data-dc="${c.id}"><td><b>${esc(c.code)}</b></td><td>${c.type === 'percent' ? c.value + '%' : money(c.value)}</td><td class="num">${c.minTotal ? money(c.minTotal) : '-'}</td><td class="num">${c.used}${c.maxUses ? ' / ' + c.maxUses : ''}</td><td>${esc(c.expiry) || '-'}</td><td>${c.active ? `<span class="badge b-ok">${t('Active')}</span>` : `<span class="badge">${t('Off')}</span>`}</td></tr>`).join('')}</tbody></table>` : empty('No discount codes yet.')}</div>`;
  },
  mount(el) {
    const u = UI.marketing;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    const af = $('#a-from'); if (af) { af.onchange = e => { u.from = e.target.value; render(); }; $('#a-to').onchange = e => { u.to = e.target.value; render(); }; }
    const an = $('#a-new'); if (an) an.onclick = () => adDlg();
    $$('[data-ad]', el).forEach(r => r.onclick = () => adDlg(+r.dataset.ad));
    const dn = $('#d-new'); if (dn) dn.onclick = () => codeDlg();
    $$('[data-dc]', el).forEach(r => r.onclick = () => codeDlg(+r.dataset.dc));
  }
};
function adDlg(id) {
  const a = id ? S.ads.find(x => x.id === id) : { id: 0, date: today(), channel: S.settings.channels[0].key, campaign: '', amount: 0, note: '' };
  const m = modal({ title: id ? t('Ad spend') : t('Add ad spend'), body: `<div class="row">${fld('Date', `<input type="date" name="date" value="${a.date}">`)}${fld('Channel', `<select name="channel">${chOpts(a.channel)}</select>`)}</div><div class="row">${fld('Campaign', `<input name="campaign" value="${esc(a.campaign)}">`)}${fld('Amount spent', `<input name="amount" type="number" min="0" step="0.01" value="${a.amount || ''}">`)}</div>${fld('Note', `<input name="note" value="${esc(a.note)}">`)}<div class="err-t" id="e"></div>`, foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const v = fv(m.el); v.id = a.id; v.amount = num(v.amount); try { await api('POST', '/api/ads', v); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; } };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this entry?'))) { await api('POST', '/api/ads/delete', { id: a.id }); m.close(); await reload(); } };
}
function codeDlg(id) {
  const c = id ? S.codes.find(x => x.id === id) : { id: 0, code: '', type: 'percent', value: 10, minTotal: 0, maxUses: 0, used: 0, expiry: '', active: true };
  const m = modal({ title: id ? esc(c.code) : t('New discount code'), body: `<div class="row">${fld('Code', `<input name="code" value="${esc(c.code)}" style="text-transform:uppercase">`)}${fld('Type', `<select name="type"><option value="percent" ${c.type === 'percent' ? 'selected' : ''}>%</option><option value="fixed" ${c.type === 'fixed' ? 'selected' : ''}>${esc(S.settings.currency)} ${t('fixed amount')}</option></select>`)}${fld('Value', `<input name="value" type="number" min="0" step="0.01" value="${c.value}">`)}</div><div class="row">${fld('Minimum order', `<input name="minTotal" type="number" min="0" step="0.01" value="${c.minTotal || ''}">`)}${fld('Max uses (0 = unlimited)', `<input name="maxUses" type="number" min="0" step="1" value="${c.maxUses || ''}">`)}${fld('Expiry date', `<input name="expiry" type="date" value="${esc(c.expiry)}">`)}</div><label class="chk"><input type="checkbox" name="active" ${c.active ? 'checked' : ''}> ${t('Active')}</label><div class="err-t" id="e"></div>`, foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const v = fv(m.el); v.id = c.id; ['value', 'minTotal'].forEach(k => v[k] = num(v[k])); v.maxUses = Math.floor(num(v.maxUses)); try { await api('POST', '/api/codes', v); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; } };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this code?'))) { await api('POST', '/api/codes/delete', { id: c.id }); m.close(); await reload(); } };
}

// ====== Reports ======
function periodOrders(from, to) { return S.orders.filter(o => !o.cancelled && o.status !== 'returned' && o.date >= from && o.date <= to); }
function orderEconomics(o) {
  // revenue excludes VAT; partial returns reduce revenue and (if restocked) cost
  const rets = S.returns.filter(r => r.orderId === o.id);
  let refund = 0, restockCost = 0;
  rets.forEach(r => { refund += r.refund; r.lines.forEach(l => { if (l.restock) { const ol = o.lines.find(x => x.variantId === l.variantId); if (ol) restockCost += ol.cost * l.qty; } }); });
  const revenue = o.total - o.vat - (o.returnedValue || 0);
  const cogs = o.lines.reduce((a, l) => a + l.qty * l.cost, 0) - restockCost;
  return { revenue, cogs, commission: o.commission, courier: o.courierFee || 0, refund };
}

const EXP_CATS = ['Packaging', 'Rent', 'Salary / Wages', 'Utilities / Internet', 'Fuel / Transport', 'Equipment', 'Other'];

PAGES.reports = {
  title: 'Reports',
  render() {
    const u = UI.reports || (UI.reports = { tab: 'pl', from: monthStart(), to: today(), cat: '' });
    if (!u.tab) u.tab = 'pl';
    const tabs = [['pl', 'Profit & Loss'], ['expenses', 'Business expenses']];
    const bar = `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-rtab="${k}">${t(l)}</button>`).join('')}</div>`;
    if (u.tab === 'expenses') return bar + this.tab_expenses(u);
    const os = periodOrders(u.from, u.to);
    const ch = {};
    S.settings.channels.forEach(c => ch[c.key] = { name: c.name, n: 0, rev: 0, cogs: 0, com: 0, cour: 0, ads: 0 });
    os.forEach(o => { const e = orderEconomics(o), c = ch[o.channel] || (ch[o.channel] = { name: o.channel, n: 0, rev: 0, cogs: 0, com: 0, cour: 0, ads: 0 }); c.n++; c.rev += e.revenue; c.cogs += e.cogs; c.com += e.commission; c.cour += e.courier; });
    S.ads.filter(a => a.date >= u.from && a.date <= u.to).forEach(a => { if (ch[a.channel]) ch[a.channel].ads += a.amount; });
    const rows = Object.values(ch).filter(c => c.n || c.ads);
    const tot = rows.reduce((a, c) => { for (const k of ['n', 'rev', 'cogs', 'com', 'cour', 'ads']) a[k] += c[k]; return a; }, { n: 0, rev: 0, cogs: 0, com: 0, cour: 0, ads: 0 });
    const profit = c => c.rev - c.cogs - c.com - c.cour - c.ads;
    const exps = S.expenses.filter(e => e.date >= u.from && e.date <= u.to);
    const expTot = exps.reduce((a, e) => a + e.amount, 0);
    const trueNet = profit(tot) - expTot;
    // products
    const pr = {}; os.forEach(o => o.lines.forEach(l => { const k = l.variantId + '|' + l.name + '|' + l.attrs; const x = pr[k] || (pr[k] = { name: l.name + (l.attrs ? ' - ' + l.attrs : ''), qty: 0, rev: 0, cost: 0 }); x.qty += l.qty; x.rev += l.qty * l.price - l.discount; x.cost += l.qty * l.cost; }));
    const top = Object.values(pr).sort((a, b) => b.rev - a.rev).slice(0, 15);
    // daily
    const dy = {}; os.forEach(o => { const x = dy[o.date] || (dy[o.date] = { n: 0, v: 0 }); x.n++; x.v += o.total; });
    const days = Object.entries(dy).sort((a, b) => a[0].localeCompare(b[0]));
    // stock valuation
    let sv = 0, sr = 0; S.products.forEach(p => { if (p.kind === 'physical' && !p.isBundle) p.variants.forEach(v => { const q = stockTotal(v.id); sv += q * v.cost; sr += q * v.price; }); });
    // cancellations / returns
    const rangeAll = S.orders.filter(o => o.date >= u.from && o.date <= u.to);
    const canc = rangeAll.filter(o => o.cancelled), retd = S.returns.filter(r => r.date >= u.from && r.date <= u.to);
    const codOut = S.orders.filter(o => o.codStatus === 'pending' && o.status === 'delivered').reduce((a, o) => a + o.codAmount, 0);
    const pctf = (a, b) => b > 0 ? Math.round(a / b * 100) + '%' : '-';
    return `${bar}${pageBar(`<label class="muted small">${t('From')} <input type="date" id="r-from" value="${u.from}"></label><label class="muted small">${t('To')} <input type="date" id="r-to" value="${u.to}"></label>
      <button class="btn sm" data-q="today">${t('Today')}</button><button class="btn sm" data-q="week">${t('Last 7 days')}</button><button class="btn sm" data-q="month">${t('This month')}</button><button class="btn sm" data-q="30">${t('Last 30 days')}</button><span class="sp"></span><button class="btn" id="r-xl">${t('Download Excel (all data)')}</button>`)}
    <div class="grid gA"><div class="card kpi"><div class="l">${t('Orders')}</div><div class="n">${tot.n}</div></div><div class="card kpi"><div class="l">${t('Revenue (excl. VAT)')}</div><div class="n">${money(tot.rev)}</div></div>
      <div class="card kpi"><div class="l">${t('Operating profit')}</div><div class="n">${money(profit(tot))}</div><div class="d">${pctf(profit(tot), tot.rev)} ${t('margin')}</div></div>
      <div class="card kpi warn"><div class="l">${t('Business expenses')}</div><div class="n">${money(expTot)}</div><div class="d">${exps.length} ${t('entries')}</div></div>
      <div class="card kpi ${trueNet < 0 ? 'bad' : 'ok'}"><div class="l">${t('True net profit')}</div><div class="n">${money(trueNet)}</div><div class="d">${pctf(trueNet, tot.rev)} ${t('after expenses')}</div></div>
      <div class="card kpi"><div class="l">${t('Cancelled / Returns')}</div><div class="n">${canc.length} / ${retd.length}</div><div class="d">${money(retd.reduce((a, r) => a + r.refund, 0))} ${t('refunded')}</div></div></div>
    <div class="card sp14"><div class="flex"><h2 style="margin:0">${t('Profit by channel')}</h2><button class="link" id="x-ch" style="margin-left:auto">CSV</button></div><div class="tw sp8"><table><thead><tr><th>${t('Channel')}</th><th class="num">${t('Orders')}</th><th class="num">${t('Revenue')}</th><th class="num">${t('Cost of goods')}</th><th class="num">${t('Commission / fees')}</th><th class="num">${t('Courier cost')}</th><th class="num">${t('Ad spend')}</th><th class="num">${t('Net profit')}</th><th class="num">ROAS</th></tr></thead><tbody>
      ${rows.map(c => `<tr><td><b>${esc(c.name)}</b></td><td class="num">${c.n}</td><td class="num">${money(c.rev)}</td><td class="num">${money(c.cogs)}</td><td class="num">${money(c.com)}</td><td class="num">${money(c.cour)}</td><td class="num">${money(c.ads)}</td><td class="num"><b class="${profit(c) < 0 ? 'err-t' : ''}">${money(profit(c))}</b></td><td class="num">${c.ads > 0 ? (c.rev / c.ads).toFixed(1) + 'x' : '-'}</td></tr>`).join('') || `<tr><td colspan="9">${empty('No data for this period.')}</td></tr>`}
      <tr style="font-weight:700"><td>${t('Total')}</td><td class="num">${tot.n}</td><td class="num">${money(tot.rev)}</td><td class="num">${money(tot.cogs)}</td><td class="num">${money(tot.com)}</td><td class="num">${money(tot.cour)}</td><td class="num">${money(tot.ads)}</td><td class="num">${money(profit(tot))}</td><td></td></tr></tbody></table></div>
      <div class="hint">${t('Revenue excludes VAT and refunds. Courier cost is taken when set on the order. ROAS = revenue / ad spend.')}</div></div>
    <div class="grid g2 sp14"><div class="card"><div class="flex"><h2 style="margin:0">${t('Top products')}</h2><button class="link" id="x-pr" style="margin-left:auto">CSV</button></div><table class="sp8"><thead><tr><th>${t('Product')}</th><th class="num">${t('Qty')}</th><th class="num">${t('Revenue')}</th><th class="num">${t('Profit')}</th></tr></thead><tbody>${top.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.qty}</td><td class="num">${money(x.rev)}</td><td class="num">${money(x.rev - x.cost)}</td></tr>`).join('') || `<tr><td colspan="4">${empty('No data for this period.')}</td></tr>`}</tbody></table></div>
      <div class="card"><div class="flex"><h2 style="margin:0">${t('Sales by day')}</h2><button class="link" id="x-dy" style="margin-left:auto">CSV</button></div><div style="max-height:360px;overflow:auto"><table class="sp8"><thead><tr><th>${t('Date')}</th><th class="num">${t('Orders')}</th><th class="num">${t('Sales')}</th></tr></thead><tbody>${days.map(([d, x]) => `<tr><td>${d}</td><td class="num">${x.n}</td><td class="num">${money(x.v)}</td></tr>`).join('') || `<tr><td colspan="3">${empty('No data for this period.')}</td></tr>`}</tbody></table></div></div></div>
    <div class="grid g2 sp14"><div class="card kpi"><div class="l">${t('Stock value')} (${t('at cost')})</div><div class="n">${money(sv)}</div><div class="d">${t('retail value')} ${money(sr)}</div></div><div class="card kpi ${codOut ? 'warn' : ''}"><div class="l">${t('COD delivered, not yet received')}</div><div class="n">${money(codOut)}</div></div></div>`;
  },
  tab_expenses(u) {
    const list = S.expenses.filter(e => e.date >= u.from && e.date <= u.to && (!u.cat || e.category === u.cat)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const byCat = {}; list.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + e.amount; });
    return `${pageBar(`<button class="btn pri" id="ex-new">+ ${t('Add expense')}</button><select id="ex-cat"><option value="">${t('All categories')}</option>${EXP_CATS.map(c => `<option ${u.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><span class="sp"></span><label class="muted small">${t('From')} <input type="date" id="r-from" value="${u.from}"></label><label class="muted small">${t('To')} <input type="date" id="r-to" value="${u.to}"></label>`)}
    <div class="grid gA"><div class="card kpi warn"><div class="l">${t('Total expenses')}</div><div class="n">${money(list.reduce((a, x) => a + x.amount, 0))}</div></div>${Object.entries(byCat).map(([k, v]) => `<div class="card kpi"><div class="l">${esc(k)}</div><div class="n">${money(v)}</div></div>`).join('')}</div>
    <div class="tw sp14">${list.length ? `<table><thead><tr><th>${t('Date')}</th><th>${t('Category')}</th><th>${t('Description')}</th><th>${t('Method')}</th><th class="num">${t('Amount')}</th><th>${t('Note')}</th></tr></thead><tbody>
    ${list.map(e => `<tr class="click" data-ex="${e.id}"><td>${esc(e.date)}</td><td><span class="badge">${esc(e.category)}</span></td><td><b>${esc(e.title)}</b></td><td>${esc(payLabel(e.method))}</td><td class="num">${money(e.amount)}</td><td>${esc(e.note)}</td></tr>`).join('')}</tbody></table>` : empty('No expenses in this period.')}</div>`;
  },
  mount(el) {
    const u = UI.reports;
    $$('[data-rtab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.rtab; render(); });
    const rf = $('#r-from'); if (rf) rf.onchange = e => { u.from = e.target.value; render(); };
    const rt = $('#r-to'); if (rt) rt.onchange = e => { u.to = e.target.value; render(); };
    $$('[data-q]', el).forEach(b => b.onclick = () => { const k = b.dataset.q; u.to = today(); u.from = k === 'today' ? today() : k === 'week' ? addDays(today(), -6) : k === 'month' ? monthStart() : addDays(today(), -29); render(); });
    const rxl = $('#r-xl'); if (rxl) rxl.onclick = () => { location.href = '/api/export.xlsx'; };
    const tbl = id => () => { const tb = $('#' + id).closest('.card').querySelector('table'); downloadCSV(id + '.csv', [...tb.rows].map(r => [...r.cells].map(c => c.innerText.trim()))); };
    ['x-ch', 'x-pr', 'x-dy'].forEach(id => { const b = $('#' + id); if (b) b.onclick = tbl(id); });
    const ec = $('#ex-cat'); if (ec) ec.onchange = e => { u.cat = e.target.value; render(); };
    const en = $('#ex-new'); if (en) en.onclick = () => expenseDlg();
    $$('[data-ex]', el).forEach(r => r.onclick = () => expenseDlg(+r.dataset.ex));
  }
};

function expenseDlg(id) {
  const x = id ? S.expenses.find(e => e.id === id) : { id: 0, date: today(), category: 'Packaging', title: '', amount: 0, method: 'cash', note: '' };
  const m = modal({
    title: id ? esc(x.title) : t('Add expense'),
    body: `<div class="row">${fld('Date', `<input type="date" name="date" value="${esc(x.date)}">`)}${fld('Category', `<select name="category">${EXP_CATS.map(c => `<option ${x.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`)}</div>
    <div class="row">${fld('Description', `<input name="title" value="${esc(x.title)}" placeholder="e.g. Polybags, Internet bill...">`)}${fld('Amount', `<input name="amount" type="number" min="0" step="0.01" value="${x.amount || ''}">`)}</div>
    <div class="row">${fld('Payment method', `<select name="method">${['cash', 'bank', 'card', 'online'].map(p => `<option value="${p}" ${x.method === p ? 'selected' : ''}>${esc(payLabel(p))}</option>`).join('')}</select>`)}${fld('Note', `<input name="note" value="${esc(x.note)}">`)}</div><div class="err-t" id="e"></div>`,
    foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const v = fv(m.el); v.id = x.id; v.amount = num(v.amount); try { await api('POST', '/api/expenses', v); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; } };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this expense?'))) { await api('POST', '/api/expenses/delete', { id: x.id }); m.close(); await reload(); } };
}
