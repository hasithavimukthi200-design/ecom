'use strict';
// ====== Purchasing: Purchase Orders (PO), GRN & Supplier Payables ======
PAGES.purchasing = {
  title: 'Purchasing',
  render() {
    const u = UI.purchasing || (UI.purchasing = { tab: 'po', st: 'all', q: '' });
    const tabs = [
      ['po', 'Purchase orders (PO)'],
      ['grn', 'Goods received (GRN)'],
      ['payables', 'Supplier payables'],
      ['suppliers', 'Suppliers']
    ];
    if (!tabs.find(x => x[0] === u.tab)) u.tab = 'po';
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>${this['tab_' + u.tab](u)}`;
  },
  tab_po(u) {
    const sup = id => (S.suppliers.find(s => s.id === id) || {}).name || '-';
    const counts = { all: S.purchaseOrders.length };
    S.purchaseOrders.forEach(po => { counts[po.status] = (counts[po.status] || 0) + 1; });
    const q = u.q.trim().toLowerCase();
    const list = S.purchaseOrders.filter(po => {
      if (u.st !== 'all' && po.status !== u.st) return false;
      if (q && !(`${po.no} ${sup(po.supplierId)} ${po.notes}`.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => b.id - a.id);
    const open = S.purchaseOrders.filter(po => ['draft', 'ordered', 'partial'].includes(po.status));
    const openVal = open.reduce((a, po) => a + po.total, 0);
    const lowCount = lowStock().length;
    const chip = (k, lbl) => `<button class="chip ${u.st === k ? 'on' : ''}" data-st="${k}">${esc(lbl)}<span class="c">${counts[k] || 0}</span></button>`;
    return `<div class="grid gA" style="margin-bottom:14px">
      <div class="card kpi"><div class="l">${t('Open POs')}</div><div class="n">${open.length}</div><div class="d">${money(openVal)}</div></div>
      <div class="card kpi"><div class="l">${t('Awaiting delivery')}</div><div class="n">${(counts.ordered || 0) + (counts.partial || 0)}</div><div class="d">${counts.partial || 0} ${t('partial')}</div></div>
      <div class="card kpi ${lowCount ? 'warn' : 'ok'}"><div class="l">${t('Low stock items')}</div><div class="n">${lowCount}</div><div class="d">${t('at or below reorder level')}</div></div>
    </div>
    ${pageBar(`<button class="btn pri" id="po-new">+ ${t('New purchase order')}</button>${lowCount ? `<button class="btn" id="po-low">${t('Order low stock (PO)')}</button>` : ''}<span class="sp"></span><input id="po-q" placeholder="${esc(t('Search PO, supplier...'))}" value="${esc(u.q)}" style="min-width:240px">`)}
    <div class="chips" style="margin-bottom:12px">${chip('all', t('All'))}${['draft', 'ordered', 'partial', 'received', 'cancelled'].map(s => chip(s, stLabel(s))).join('')}</div>
    <div class="tw">${list.length ? `<table><thead><tr><th>PO</th><th>${t('Date')}</th><th>${t('Expected')}</th><th>${t('Supplier')}</th><th>${t('Location')}</th><th class="num">${t('Received')}</th><th class="num">${t('Total')}</th><th>${t('Status')}</th></tr></thead><tbody>
    ${list.map(po => {
      const ordQ = po.lines.reduce((a, l) => a + l.qty, 0), recQ = po.lines.reduce((a, l) => a + (l.receivedQty || 0), 0);
      return `<tr class="click" data-po="${po.id}"><td><b>${esc(po.no)}</b></td><td>${esc(po.date)}</td><td>${esc(po.expected) || '-'}</td><td>${esc(sup(po.supplierId))}</td><td>${esc((LX[po.locId] || {}).name || '')}</td><td class="num">${recQ} / ${ordQ}</td><td class="num">${money(po.total)}</td><td>${stBadge(po.status)}</td></tr>`;
    }).join('')}</tbody></table>` : empty('No purchase orders yet.')}</div>`;
  },
  tab_grn() {
    const list = S.purchases.slice().sort((a, b) => b.id - a.id).slice(0, 200);
    const sup = id => (S.suppliers.find(s => s.id === id) || {}).name || '-';
    return `${pageBar(`<button class="btn pri" id="grn-new">+ ${t('Direct GRN (receive goods)')}</button>`)}
    <div class="tw">${list.length ? `<table><thead><tr><th>GRN</th><th>${t('Date')}</th><th>PO</th><th>${t('Supplier invoice')}</th><th>${t('Supplier')}</th><th>${t('Location')}</th><th class="num">${t('Total')}</th><th class="num">${t('Balance')}</th></tr></thead><tbody>
    ${list.map(g => {
      const bal = Math.max(0, r2(g.total - (g.paid || 0)));
      return `<tr class="click" data-grn="${g.id}"><td><b>${esc(g.no)}</b></td><td>${esc(g.date)}</td><td>${g.poNo ? `<span class="tag">${esc(g.poNo)}</span>` : '-'}</td><td>${esc(g.supplierInv) || '-'}</td><td>${esc(sup(g.supplierId))}</td><td>${esc((LX[g.locId] || {}).name || '')}</td><td class="num">${money(g.total)}</td><td class="num">${bal > 0.005 ? `<span class="badge b-bad">${money(bal)}</span>` : `<span class="badge b-ok">${t('Paid')}</span>`}</td></tr>`;
    }).join('')}</tbody></table>` : empty('No stock received yet.')}</div>`;
  },
  tab_payables() {
    const sup = id => (S.suppliers.find(s => s.id === id) || {}).name || '-';
    const due = S.purchases.filter(g => r2(g.total - (g.paid || 0)) > 0.005).sort((a, b) => b.id - a.id);
    const totDue = due.reduce((a, g) => a + r2(g.total - (g.paid || 0)), 0);
    return `<div class="grid gA" style="margin-bottom:14px"><div class="card kpi ${totDue > 0 ? 'warn' : 'ok'}"><div class="l">${t('Total supplier payables')}</div><div class="n">${money(totDue)}</div><div class="d">${due.length} ${t('unpaid GRNs')}</div></div></div>
    <div class="tw">${due.length ? `<table><thead><tr><th>GRN</th><th>${t('Date')}</th><th>${t('Supplier')}</th><th>${t('Supplier invoice')}</th><th class="num">${t('Total')}</th><th class="num">${t('Paid')}</th><th class="num">${t('Balance due')}</th><th></th></tr></thead><tbody>
    ${due.map(g => {
      const bal = r2(g.total - (g.paid || 0));
      return `<tr class="click" data-grn="${g.id}"><td><b>${esc(g.no)}</b></td><td>${esc(g.date)}</td><td>${esc(sup(g.supplierId))}</td><td>${esc(g.supplierInv) || '-'}</td><td class="num">${money(g.total)}</td><td class="num">${money(g.paid || 0)}</td><td class="num"><b class="err-t">${money(bal)}</b></td><td class="num" data-stop><button class="btn sm pri" data-paygrn="${g.id}">${t('Pay')}</button></td></tr>`;
    }).join('')}</tbody></table>` : empty('All supplier bills are paid.')}</div>`;
  },
  tab_suppliers() {
    return `${pageBar(`<button class="btn pri" id="sup-new">+ ${t('New supplier')}</button>`)}<div class="tw">${S.suppliers.length ? `<table><thead><tr><th>${t('Name')}</th><th>${t('Phone')}</th><th>${t('Address')}</th><th>${t('Notes')}</th></tr></thead><tbody>${S.suppliers.map(s => `<tr class="click" data-sup="${s.id}"><td><b>${esc(s.name)}</b></td><td>${esc(s.phone)}</td><td>${esc(s.address)}</td><td>${esc(s.notes)}</td></tr>`).join('')}</tbody></table>` : empty('No suppliers yet.')}</div>`;
  },
  mount(el) {
    const u = UI.purchasing;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    $$('[data-st]', el).forEach(b => b.onclick = () => { u.st = b.dataset.st; render(); });
    const pq = $('#po-q'); if (pq) pq.oninput = () => { u.q = pq.value; const p = pq.selectionStart; render(); const n = $('#po-q'); n.focus(); n.setSelectionRange(p, p); };
    const pn = $('#po-new'); if (pn) pn.onclick = () => poForm();
    const pl = $('#po-low'); if (pl) pl.onclick = () => poFormLowStock();
    $$('[data-po]', el).forEach(r => r.onclick = () => openPO(+r.dataset.po));
    const gn = $('#grn-new'); if (gn) gn.onclick = () => stockInDlg();
    $$('[data-grn]', el).forEach(r => r.onclick = e => { if (e.target.closest('[data-stop]')) return; grnDlg(+r.dataset.grn); });
    $$('[data-paygrn]', el).forEach(b => b.onclick = () => grnPayDlg(PRX[b.dataset.paygrn], () => reload()));
    const sn = $('#sup-new'); if (sn) sn.onclick = () => supplierDlg();
    $$('[data-sup]', el).forEach(r => r.onclick = () => supplierDlg(+r.dataset.sup));
  }
};

function poFormLowStock() {
  const low = lowStock();
  if (!low.length) { toast(t('All items are well stocked.')); return; }
  const pre = low.map(x => ({ variantId: x.v.id, qty: Math.max(1, (x.v.reorder * 2) - x.total), cost: x.v.cost || 0 }));
  poForm(0, pre);
}

function poForm(editId, prefillLines) {
  const ex = editId ? POX[editId] : null;
  const lines = ex ? ex.lines.map(l => ({ variantId: l.variantId, qty: l.qty, cost: l.cost })) : (prefillLines || []);
  const m = modal({
    title: ex ? `${t('Edit PO')} ${esc(ex.no)}` : t('New purchase order'), size: 'wide',
    body: `<div class="row">${fld('Supplier', `<select name="supplierId"><option value="0">-</option>${S.suppliers.map(s => `<option value="${s.id}" ${ex && ex.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`)}${fld('Deliver to', `<select name="locId">${locOpts(ex ? ex.locId : '')}</select>`)}${fld('Date', `<input type="date" name="date" value="${esc(ex ? ex.date : today())}">`)}${fld('Expected delivery', `<input type="date" name="expected" value="${esc(ex ? ex.expected : '')}">`)}</div>
    <div class="fld pick"><label>${t('Add item (name, SKU or barcode)')}</label><input id="pq" placeholder="${esc(t('Type name or SKU, or scan barcode...'))}" autocomplete="off"><div class="pick-list" id="pl" hidden></div></div>
    <div id="pls"></div>
    <div class="row sp14">${fld('Discount', `<input name="discount" type="number" min="0" step="0.01" value="${ex ? ex.discount || '' : ''}">`)}${fld('Shipping', `<input name="shipping" type="number" min="0" step="0.01" value="${ex ? ex.shipping || '' : ''}">`)}${fld('Status', `<select name="status"><option value="ordered" ${!ex || ex.status === 'ordered' ? 'selected' : ''}>${t('Ordered (send to supplier)')}</option><option value="draft" ${ex && ex.status === 'draft' ? 'selected' : ''}>${t('Draft')}</option></select>`)}</div>
    ${fld('Notes', `<textarea name="notes" rows="2">${esc(ex ? ex.notes : '')}</textarea>`)}<div id="posum" class="card sp8" style="box-shadow:none"></div><div class="err-t" id="poerr"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save PO')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  const draw = () => {
    m.q('#pls').innerHTML = lines.length ? `<table><thead><tr><th>${t('Item')}</th><th class="num">${t('Stock')}</th><th>${t('Qty')}</th><th>${t('Unit cost')}</th><th class="num">${t('Amount')}</th><th></th></tr></thead><tbody>
      ${lines.map((l, i) => `<tr><td>${esc(vName(l.variantId))}<div class="muted small">${esc((VX[l.variantId] || { v: {} }).v.sku || '')}</div></td><td class="num muted">${stockTotal(l.variantId)}</td><td><input class="qty" type="number" min="1" step="1" data-k="qty" data-i="${i}" value="${l.qty}"></td><td><input class="pr" type="number" min="0" step="0.01" data-k="cost" data-i="${i}" value="${l.cost}"></td><td class="num">${money(l.qty * l.cost)}</td><td><button class="link" data-rm="${i}">✕</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty">${t('No items yet')}</div>`;
    $$('#pls [data-k]', m.el).forEach(i => i.onchange = () => { const l = lines[+i.dataset.i]; l[i.dataset.k] = i.dataset.k === 'qty' ? Math.max(1, Math.floor(num(i.value))) : Math.max(0, num(i.value)); draw(); });
    $$('#pls [data-rm]', m.el).forEach(b => b.onclick = () => { lines.splice(+b.dataset.rm, 1); draw(); });
    const sub = r2(lines.reduce((a, l) => a + l.qty * l.cost, 0)), disc = num(m.q('[name=discount]').value), ship = num(m.q('[name=shipping]').value), tot = r2(sub - disc + ship);
    m.q('#posum').innerHTML = `<div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(sub)}</span>${disc ? `<span>${t('Discount')}</span><span class="right">- ${money(disc)}</span>` : ''}${ship ? `<span>${t('Shipping')}</span><span class="right">${money(ship)}</span>` : ''}<div class="t"><span>${t('TOTAL')}</span><span>${money(tot)}</span></div></div>`;
  };
  ['discount', 'shipping'].forEach(n => m.q(`[name=${n}]`).oninput = draw);
  const pq = m.q('#pq'), pl = m.q('#pl'); let hits = [];
  const add = h => { if (!h) return; const e = lines.find(l => l.variantId === h.id); if (e) e.qty++; else lines.push({ variantId: h.id, qty: 1, cost: h.cost }); pq.value = ''; pl.hidden = true; hits = []; draw(); pq.focus(); };
  pq.oninput = () => {
    const v = pq.value.trim().toLowerCase(); if (!v) { pl.hidden = true; return; } hits = [];
    for (const p of S.products) { if (p.kind !== 'physical' || p.isBundle) continue; for (const vv of p.variants) if (`${p.name} ${vv.attrs} ${vv.sku} ${vv.barcode}`.toLowerCase().includes(v) && hits.length < 10) hits.push(vv); }
    pl.innerHTML = hits.map((h, i) => `<div data-i="${i}"><span>${esc(vName(h.id))}</span><span class="muted">${esc(h.sku)}</span></div>`).join('') || `<div class="muted">${t('No item found')}</div>`; pl.hidden = false;
    $$('[data-i]', pl).forEach(d => d.onclick = () => add(hits[+d.dataset.i]));
  };
  pq.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = pq.value.trim().toLowerCase(); let ex1 = null; for (const p of S.products) for (const vv of p.variants) if (p.kind === 'physical' && !p.isBundle && (vv.sku.toLowerCase() === v || (vv.barcode && vv.barcode.toLowerCase() === v))) ex1 = vv; add(ex1 || hits[0]); } };
  draw();
  m.q('[data-ok]').onclick = async () => {
    const v = fv(m.el);
    try {
      const r = await api('POST', '/api/po', { id: ex ? ex.id : 0, supplierId: +v.supplierId, locId: +v.locId, date: v.date, expected: v.expected, discount: num(v.discount), shipping: num(v.shipping), status: v.status, notes: v.notes, lines });
      m.close(); await reload(); toast(t('Purchase order saved') + ': ' + r.no); openPO(r.id);
    } catch (e) { m.q('#poerr').textContent = e.message; }
  };
}

function openPO(id) {
  const po = POX[id]; if (!po) return;
  const sup = S.suppliers.find(s => s.id === po.supplierId) || {};
  const grns = S.purchases.filter(g => g.poId === po.id).sort((a, b) => b.id - a.id);
  const canRecv = ['draft', 'ordered', 'partial'].includes(po.status) && po.lines.some(l => (l.receivedQty || 0) < l.qty);
  const canEdit = ['draft', 'ordered'].includes(po.status);
  const body = `<div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px">
    <div>
      <div class="flex wrap"><h2 style="font-size:20px">${esc(po.no)}</h2>${stBadge(po.status)}<span class="muted">${esc(po.date)}${po.expected ? ' · ' + t('Expected') + ': ' + esc(po.expected) : ''}</span></div>
      <div class="card sp14" style="box-shadow:none"><div class="row"><div><div class="lbl">${t('Supplier')}</div><b>${esc(sup.name || '-')}</b><div class="muted small">${esc(sup.phone || '')}</div></div><div><div class="lbl">${t('Deliver to')}</div><b>${esc((LX[po.locId] || {}).name || '')}</b></div></div>${po.notes ? `<div class="sp8 lbl">${t('Notes')}</div><div>${esc(po.notes)}</div>` : ''}</div>
      <div class="tw sp14"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Ordered')}</th><th class="num">${t('Received')}</th><th class="num">${t('Remaining')}</th><th class="num">${t('Unit cost')}</th><th class="num">${t('Total')}</th></tr></thead><tbody>
        ${po.lines.map(l => { const rem = Math.max(0, l.qty - (l.receivedQty || 0)); return `<tr><td><b>${esc(l.name)}</b> ${esc(l.attrs)}<div class="muted small">${esc(l.sku)}</div></td><td class="num">${l.qty}</td><td class="num">${l.receivedQty || 0}</td><td class="num">${rem ? `<span class="badge b-warn">${rem}</span>` : `<span class="badge b-ok">0</span>`}</td><td class="num">${money(l.cost)}</td><td class="num">${money(l.qty * l.cost)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="card sp14" style="box-shadow:none"><div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(po.subtotal)}</span>${po.discount ? `<span>${t('Discount')}</span><span class="right">- ${money(po.discount)}</span>` : ''}${po.shipping ? `<span>${t('Shipping')}</span><span class="right">${money(po.shipping)}</span>` : ''}<div class="t"><span>${t('TOTAL')}</span><span>${money(po.total)}</span></div></div></div>
    </div>
    <div>
      <div class="card" style="box-shadow:none"><h2>${t('Actions')}</h2><div class="flex wrap">
        ${canRecv ? `<button class="btn pri" id="po-recv">${t('Receive goods (GRN)')}</button>` : ''}
        ${po.status === 'draft' ? `<button class="btn" id="po-ord">${t('Mark as ordered')}</button>` : ''}
        ${canEdit ? `<button class="btn" id="po-edit">${t('Edit')}</button>` : ''}
        <button class="btn" id="po-pr">${t('Print PO (A4)')}</button>
        ${canEdit ? `<button class="btn bad" id="po-can">${t('Cancel')}</button>` : ''}
        ${(po.status === 'draft' || po.status === 'cancelled') && !grns.length ? `<button class="btn bad" id="po-del">${t('Delete')}</button>` : ''}
      </div></div>
      <div class="card sp14" style="box-shadow:none"><h2>${t('Linked GRNs')} (${grns.length})</h2>
        ${grns.length ? `<table>${grns.map(g => `<tr class="click" data-g="${g.id}"><td><b>${esc(g.no)}</b><div class="muted small">${esc(g.date)}</div></td><td class="num">${money(g.total)}</td></tr>`).join('')}</table>` : `<div class="muted small">${t('No goods received yet.')}</div>`}
      </div>
    </div>
  </div>`;
  const m = modal({ title: t('Purchase order'), body, size: 'wide' });
  const recv = m.q('#po-recv'); if (recv) recv.onclick = () => { m.close(); stockInDlg(po); };
  const ord = m.q('#po-ord'); if (ord) ord.onclick = async () => { const r = await act(() => api('POST', '/api/po/status', { id: po.id, status: 'ordered' }), 'PO marked as ordered'); if (r) { m.close(); await reload(); openPO(id); } };
  const ed = m.q('#po-edit'); if (ed) ed.onclick = () => { m.close(); poForm(id); };
  m.q('#po-pr').onclick = () => printDoc('po', po);
  const can = m.q('#po-can'); if (can) can.onclick = async () => { if (await confirmBox(t('Cancel this purchase order?'))) { const r = await act(() => api('POST', '/api/po/status', { id: po.id, status: 'cancelled' }), 'PO cancelled'); if (r) { m.close(); await reload(); } } };
  const del = m.q('#po-del'); if (del) del.onclick = async () => { if (await confirmBox(t('Delete this purchase order?'))) { const r = await act(() => api('POST', '/api/po/delete', { id: po.id }), 'Deleted'); if (r) { m.close(); await reload(); } } };
  $$('[data-g]', m.el).forEach(r => r.onclick = () => { m.close(); grnDlg(+r.dataset.g); });
}

function stockInDlg(po) {
  const lines = po ? po.lines.map(l => ({ variantId: l.variantId, qty: Math.max(0, l.qty - (l.receivedQty || 0)), cost: l.cost, price: 0 })).filter(l => l.qty > 0) : [];
  const m = modal({
    title: po ? `${t('Receive goods (GRN)')} · ${esc(po.no)}` : t('Stock in (receive goods)'), size: 'mid',
    body: `<div class="row">${fld('Supplier', `<select name="supplierId" ${po ? 'disabled' : ''}><option value="0">-</option>${S.suppliers.map(s => `<option value="${s.id}" ${po && po.supplierId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>`)}${fld('Location', `<select name="locId">${locOpts(po ? po.locId : '')}</select>`)}${fld('Date', `<input type="date" name="date" value="${today()}">`)}</div>
    <div class="row">${fld('Supplier invoice no.', '<input name="supplierInv" placeholder="optional">')}${fld('Paid now', '<input name="paid" type="number" min="0" step="0.01" placeholder="0">')}${fld('Payment method', `<select name="payMethod">${['cash', 'bank', 'card', 'online', 'credit'].map(x => `<option value="${x}">${esc(payLabel(x))}</option>`).join('')}</select>`)}</div>
    ${po ? '' : `<div class="fld pick"><label>${t('Add item')}</label><input id="gq" placeholder="${esc(t('Type name or SKU, or scan barcode...'))}" autocomplete="off"><div class="pick-list" id="gl" hidden></div></div>`}
    <div id="gls"></div>${fld('Note', '<input name="note">')}<div class="err-t" id="gerr"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Receive stock (GRN)')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  const draw = () => {
    m.q('#gls').innerHTML = lines.length ? `<table><thead><tr><th>${t('Item')}</th><th>${t('Qty')}</th><th>${t('Unit cost')}</th><th>${t('New selling price')}</th><th class="num">${t('Total')}</th><th></th></tr></thead><tbody>${lines.map((l, i) => `<tr><td>${esc(vName(l.variantId))}<div class="muted small">${t('now')}: ${stockTotal(l.variantId)} · ${t('cost')} ${money(VX[l.variantId].v.cost)} · ${t('price')} ${money(VX[l.variantId].v.price)}</div></td><td><input class="qty" type="number" min="1" data-k="qty" data-i="${i}" value="${l.qty}"></td><td><input class="pr" type="number" min="0" step="0.01" data-k="cost" data-i="${i}" value="${l.cost}"></td><td><input class="pr" type="number" min="0" step="0.01" data-k="price" data-i="${i}" value="${l.price || ''}" placeholder="${t('keep')}"></td><td class="num">${money(l.qty * l.cost)}</td><td><button class="link" data-rm="${i}">✕</button></td></tr>`).join('')}</tbody></table><div class="right sp8"><b>${t('Total')}: ${money(lines.reduce((a, l) => a + l.qty * l.cost, 0))}</b></div>` : `<div class="empty">${t('No items yet')}</div>`;
    $$('#gls [data-k]', m.el).forEach(i => i.onchange = () => { const l = lines[+i.dataset.i]; l[i.dataset.k] = i.dataset.k === 'qty' ? Math.max(1, Math.floor(num(i.value))) : Math.max(0, num(i.value)); draw(); });
    $$('#gls [data-rm]', m.el).forEach(b => b.onclick = () => { lines.splice(+b.dataset.rm, 1); draw(); });
  };
  const gq = m.q('#gq'), gl = m.q('#gl'); let hits = [];
  if (gq) {
    const add = h => { if (!h) return; const e = lines.find(l => l.variantId === h.id); if (e) e.qty++; else lines.push({ variantId: h.id, qty: 1, cost: h.cost, price: 0 }); gq.value = ''; gl.hidden = true; hits = []; draw(); gq.focus(); };
    gq.oninput = () => {
      const v = gq.value.trim().toLowerCase(); if (!v) { gl.hidden = true; return; } hits = [];
      for (const p of S.products) { if (p.kind !== 'physical' || p.isBundle) continue; for (const vv of p.variants) if (`${p.name} ${vv.attrs} ${vv.sku} ${vv.barcode}`.toLowerCase().includes(v) && hits.length < 10) hits.push(vv); }
      gl.innerHTML = hits.map((h, i) => `<div data-i="${i}"><span>${esc(vName(h.id))}</span><span class="muted">${esc(h.sku)}</span></div>`).join('') || `<div class="muted">${t('No item found - add the product first')}</div>`; gl.hidden = false;
      $$('[data-i]', gl).forEach(d => d.onclick = () => add(hits[+d.dataset.i]));
    };
    gq.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const v = gq.value.trim().toLowerCase(); let ex = null; for (const p of S.products) for (const vv of p.variants) if (p.kind === 'physical' && !p.isBundle && (vv.sku.toLowerCase() === v || (vv.barcode && vv.barcode.toLowerCase() === v))) ex = vv; add(ex || hits[0]); } };
  }
  draw();
  m.q('[data-ok]').onclick = async () => {
    const v = fv(m.el);
    try {
      const r = await api('POST', '/api/stock/in', {
        poId: po ? po.id : 0, supplierId: po ? po.supplierId : +v.supplierId, locId: +v.locId,
        date: v.date, supplierInv: v.supplierInv, paid: num(v.paid), payMethod: v.payMethod, note: v.note, lines
      });
      m.close(); await reload(); toast(t('Stock received') + ': ' + r.no); grnDlg(r.id);
    } catch (e) { m.q('#gerr').textContent = e.message; }
  };
}

function grnDlg(id) {
  const g = PRX[id]; if (!g) return;
  const sup = (S.suppliers.find(s => s.id === g.supplierId) || {}).name || '-';
  const bal = Math.max(0, r2(g.total - (g.paid || 0)));
  const m = modal({
    title: g.no, size: 'mid',
    body: `<div class="flex wrap muted"><span>${esc(g.date)} · ${esc((LX[g.locId] || {}).name || '')} · ${esc(sup)}</span>${g.poNo ? `<button class="link" id="g-po">PO: ${esc(g.poNo)}</button>` : ''}${g.supplierInv ? `<span>${t('Supplier invoice')}: <b>${esc(g.supplierInv)}</b></span>` : ''}</div>
    <table class="sp14"><thead><tr><th>${t('Item')}</th><th class="num">${t('Qty')}</th><th class="num">${t('Unit cost')}</th><th class="num">${t('Total')}</th></tr></thead><tbody>${g.lines.map(l => `<tr><td>${esc(vName(l.variantId))}</td><td class="num">${l.qty}</td><td class="num">${money(l.cost)}</td><td class="num">${money(l.qty * l.cost)}</td></tr>`).join('')}</tbody></table>
    <div class="card sp14" style="box-shadow:none"><div class="sum"><span>${t('TOTAL')}</span><span class="right"><b>${money(g.total)}</b></span><span>${t('Paid')}</span><span class="right">${money(g.paid || 0)}</span>${bal > 0.005 ? `<span><b>${t('Balance due')}</b></span><span class="right"><b class="err-t">${money(bal)}</b></span>` : ''}</div></div>
    ${g.payments && g.payments.length ? `<div class="sp8">${g.payments.map(p => `<div class="small"><b>${money(p.amount)}</b> ${esc(payLabel(p.method))} <span class="muted">${esc(p.date)} ${esc(p.note)}</span></div>`).join('')}</div>` : ''}
    ${g.note ? `<p class="sp8">${esc(g.note)}</p>` : ''}`,
    foot: `${bal > 0.005 ? `<button class="btn pri" id="g-pay">${t('Pay supplier')}</button>` : ''}<button class="btn" id="g-pr">${t('Print GRN (A4)')}</button><button class="btn" data-c>${t('Close')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('#g-pr').onclick = () => printDoc('grn', g);
  const gp = m.q('#g-po'); if (gp) gp.onclick = () => { m.close(); openPO(g.poId); };
  const py = m.q('#g-pay'); if (py) py.onclick = () => grnPayDlg(g, async () => { m.close(); await reload(); grnDlg(id); });
}

function grnPayDlg(g, onDone) {
  if (!g) return;
  const bal = Math.max(0, r2(g.total - (g.paid || 0)));
  const m = modal({
    title: t('Pay supplier') + ' - ' + esc(g.no),
    body: `<div class="hint">${t('Balance due')}: <b>${money(bal)}</b></div><div class="row">${fld('Amount', `<input name="a" type="number" min="0" step="0.01" value="${bal}">`)}${fld('Method', `<select name="m">${['cash', 'bank', 'card', 'online'].map(x => `<option value="${x}">${esc(payLabel(x))}</option>`).join('')}</select>`)}</div><div class="row">${fld('Date', `<input type="date" name="d" value="${today()}">`)}${fld('Note', '<input name="n">')}</div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save payment')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    const r = await act(() => api('POST', '/api/purchases/payment', { id: g.id, amount: num(m.q('[name=a]').value), method: m.q('[name=m]').value, date: m.q('[name=d]').value, note: m.q('[name=n]').value }), 'Payment saved');
    if (r) { m.close(); onDone(); }
  };
}
