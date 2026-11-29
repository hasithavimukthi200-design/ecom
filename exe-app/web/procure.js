'use strict';
// ====== Purchasing: suppliers, purchase orders, GRN, supplier payments, purchase returns, reorder ======

const poLabel = s => t({ draft: 'Draft', sent: 'Sent', partial: 'Part received', received: 'Received', closed: 'Closed', cancelled: 'Cancelled' }[s] || s);
const poBadge = s => `<span class="badge ${{ draft: '', sent: 'b-warn', partial: 'b-warn', received: 'b-ok', closed: 'b-ok', cancelled: 'b-bad' }[s] || ''}">${esc(poLabel(s))}</span>`;
const supName = id => (SX[id] || {}).name || (id ? '(deleted)' : t('Unknown / no supplier'));
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);

// supplier ledger: opening + GRNs - returns - payments, with FIFO aging of unpaid bills
function supLedger(id) {
  const s = SX[id]; if (!s) return { entries: [], balance: 0, bills: [], aging: [0, 0, 0, 0] };
  const entries = [];
  if (s.opening) entries.push({ date: '', type: 'Opening balance', ref: '', debit: 0, credit: s.opening, due: '' });
  S.purchases.filter(p => p.supplierId === id && !p.voided).forEach(p => entries.push({ date: p.date, type: 'GRN', ref: p.no + (p.invNo ? ' / ' + p.invNo : ''), debit: 0, credit: p.total, due: p.dueDate, id: p.id }));
  S.pReturns.filter(p => p.supplierId === id).forEach(p => entries.push({ date: p.date, type: 'Purchase return', ref: p.no, debit: p.total, credit: 0 }));
  S.supPays.filter(p => p.supplierId === id).forEach(p => entries.push({ date: p.date, type: 'Payment', ref: p.no + (p.method ? ' (' + p.method + ')' : ''), debit: p.amount, credit: 0, payId: p.id }));
  entries.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.credit ? -1 : 1));
  let bal = 0; entries.forEach(e => { bal += e.credit - e.debit; e.bal = Math.round(bal * 100) / 100; });
  // FIFO: credits (payments+returns) clear oldest bills first
  let credits = entries.reduce((a, e) => a + e.debit, 0);
  const bills = entries.filter(e => e.credit > 0).map(e => ({ date: e.date, ref: e.ref, due: e.due || e.date || '', amt: e.credit, left: e.credit }));
  for (const b of bills) { const x = Math.min(b.left, credits); b.left = Math.round((b.left - x) * 100) / 100; credits -= x; }
  const open = bills.filter(b => b.left > 0.004);
  const aging = [0, 0, 0, 0], td = today();
  open.forEach(b => { const d = b.due ? daysBetween(b.due, td) : 0; b.overdue = d; aging[d <= 0 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : 3] += b.left; });
  return { entries, balance: Math.round(bal * 100) / 100, bills: open, aging };
}
const supBalances = () => S.suppliers.map(s => ({ s, ...supLedger(s.id) }));

PAGES.purchasing = {
  title: 'Purchasing',
  render() {
    const u = UI.pur || (UI.pur = { tab: 'po', ps: '', q: '', sup: '' });
    const tabs = [['po', 'Purchase orders'], ['grn', 'Goods received (GRN)'], ['sup', 'Suppliers']];
    if (can('money')) tabs.push(['pay', 'Supplier payments']);
    tabs.push(['ret', 'Purchase returns'], ['reorder', 'Reorder suggestions']);
    if (!tabs.find(x => x[0] === u.tab)) u.tab = 'po';
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>${this['tab_' + u.tab](u)}`;
  },
  tab_po(u) {
    const q = u.q.trim().toLowerCase();
    const rows = S.pos.slice().sort((a, b) => b.id - a.id).filter(p => (!u.ps || p.status === u.ps) && (!q || `${p.no} ${supName(p.supplierId)}`.toLowerCase().includes(q)));
    const openVal = S.pos.filter(p => p.status === 'sent' || p.status === 'partial').reduce((a, p) => a + p.lines.reduce((x, l) => x + (l.qty - l.received) * l.cost, 0), 0);
    return `${pageBar(`<input id="p-q" placeholder="${esc(t('Search PO or supplier...'))}" value="${esc(u.q)}"><select id="p-ps"><option value="">${t('All statuses')}</option>${['draft', 'sent', 'partial', 'received', 'closed', 'cancelled'].map(x => `<option value="${x}" ${u.ps === x ? 'selected' : ''}>${poLabel(x)}</option>`).join('')}</select><span class="sp"></span><span class="muted">${t('On order')}: <b>${money(openVal)}</b></span><button class="btn pri" id="po-new">+ ${t('New purchase order')}</button>`)}
    <div class="tw">${rows.length ? `<table><thead><tr><th>${t('PO No.')}</th><th>${t('Date')}</th><th>${t('Supplier')}</th><th>${t('Deliver to')}</th><th>${t('Expected')}</th><th class="num">${t('Ordered / received')}</th><th class="num">${t('Total')}</th><th>${t('Status')}</th></tr></thead><tbody>${rows.map(p => { const o = p.lines.reduce((a, l) => a + l.qty, 0), r = p.lines.reduce((a, l) => a + l.received, 0); const late = p.expected && (p.status === 'sent' || p.status === 'partial') && p.expected < today(); return `<tr class="click" data-po="${p.id}"><td><b>${esc(p.no)}</b></td><td>${esc(p.date)}</td><td>${esc(supName(p.supplierId))}</td><td>${esc((LX[p.locId] || {}).name || '')}</td><td>${esc(p.expected || '')}${late ? ' <span class="badge b-bad">' + t('Late') + '</span>' : ''}</td><td class="num">${o} / ${r}</td><td class="num">${money(p.total)}</td><td>${poBadge(p.status)}</td></tr>`; }).join('')}</tbody></table>` : empty('No purchase orders yet.')}</div>`;
  },
  tab_grn(u) {
    const q = u.q.trim().toLowerCase();
    const rows = S.purchases.slice().sort((a, b) => b.id - a.id).filter(p => !q || `${p.no} ${p.invNo} ${supName(p.supplierId)}`.toLowerCase().includes(q));
    return `${pageBar(`<input id="p-q" placeholder="${esc(t('Search GRN, invoice or supplier...'))}" value="${esc(u.q)}"><span class="sp"></span><button class="btn pri" id="grn-new">+ ${t('Receive goods')}</button>`)}
    <div class="tw">${rows.length ? `<table><thead><tr><th>${t('GRN No.')}</th><th>${t('Date')}</th><th>${t('Supplier')}</th><th>${t('Supplier invoice')}</th><th>PO</th><th>${t('Location')}</th><th class="num">${t('Total')}</th><th>${t('Due')}</th><th></th></tr></thead><tbody>${rows.map(p => `<tr class="click" data-grn="${p.id}"><td><b>${esc(p.no)}</b></td><td>${esc(p.date)}</td><td>${esc(supName(p.supplierId))}</td><td>${esc(p.invNo || '')}</td><td>${esc((S.pos.find(x => x.id === p.poId) || {}).no || '')}</td><td>${esc((LX[p.locId] || {}).name || '')}</td><td class="num">${money(p.total)}</td><td>${esc(p.dueDate || '')}</td><td>${p.voided ? `<span class="badge b-bad">${t('Voided')}</span>` : ''}</td></tr>`).join('')}</tbody></table>` : empty('No goods received yet.')}</div>`;
  },
  tab_sup(u) {
    const q = u.q.trim().toLowerCase(), bl = supBalances().filter(x => !q || `${x.s.name} ${x.s.code} ${x.s.phone} ${x.s.contact}`.toLowerCase().includes(q));
    const money_ = can('money'), tot = bl.reduce((a, x) => a + x.balance, 0), od = bl.reduce((a, x) => a + x.aging[1] + x.aging[2] + x.aging[3], 0);
    return `${pageBar(`<input id="p-q" placeholder="${esc(t('Search supplier...'))}" value="${esc(u.q)}"><span class="sp"></span><span class="muted">${t('We owe')}: <b>${money(tot)}</b> · ${t('Overdue')}: <b class="err-t">${money(od)}</b></span><button class="btn pri" id="sup-new">+ ${t('Register supplier')}</button>`)}
    <div class="tw">${bl.length ? `<table><thead><tr><th>${t('Code')}</th><th>${t('Supplier')}</th><th>${t('Contact')}</th><th>${t('Phone')}</th><th class="num">${t('Credit days')}</th><th class="num">${t('Balance (we owe)')}</th><th class="num">${t('Overdue')}</th></tr></thead><tbody>${bl.map(x => `<tr class="click" data-sup="${x.s.id}"><td class="muted">${esc(x.s.code)}</td><td><b>${esc(x.s.name)}</b> ${x.s.inactive ? '<span class="badge">' + t('Inactive') + '</span>' : ''}</td><td>${esc(x.s.contact)}</td><td>${esc(x.s.phone)}</td><td class="num">${x.s.termsDays || 0}</td><td class="num"><b>${money(x.balance)}</b></td><td class="num ${x.aging[1] + x.aging[2] + x.aging[3] > 0 ? 'err-t' : ''}">${money(x.aging[1] + x.aging[2] + x.aging[3])}</td></tr>`).join('')}</tbody></table>` : empty('No suppliers registered yet.')}</div>`;
  },
  tab_pay(u) {
    const rows = S.supPays.slice().sort((a, b) => b.id - a.id);
    return `${pageBar(`<span class="sp"></span><button class="btn pri" id="pay-new">+ ${t('Record payment')}</button>`)}<div class="tw">${rows.length ? `<table><thead><tr><th>${t('No.')}</th><th>${t('Date')}</th><th>${t('Supplier')}</th><th>${t('Method')}</th><th>${t('Reference')}</th><th class="num">${t('Amount')}</th><th></th></tr></thead><tbody>${rows.map(p => `<tr><td><b>${esc(p.no)}</b></td><td>${esc(p.date)}</td><td>${esc(supName(p.supplierId))}</td><td>${p.method === 'bank' ? t('Bank') : t('Cash')}</td><td>${esc(p.ref || p.note || '')}</td><td class="num">${money(p.amount)}</td><td class="num"><button class="link bad-t" data-pdel="${p.id}">${t('Delete')}</button></td></tr>`).join('')}</tbody></table>` : empty('No supplier payments yet.')}</div>`;
  },
  tab_ret() {
    const rows = S.pReturns.slice().sort((a, b) => b.id - a.id);
    return `${pageBar(`<span class="sp"></span><button class="btn pri" id="ret-new">+ ${t('New purchase return')}</button>`)}<div class="tw">${rows.length ? `<table><thead><tr><th>${t('No.')}</th><th>${t('Date')}</th><th>${t('Supplier')}</th><th>${t('Items')}</th><th class="num">${t('Credit value')}</th><th>${t('Note')}</th></tr></thead><tbody>${rows.map(p => `<tr><td><b>${esc(p.no)}</b></td><td>${esc(p.date)}</td><td>${esc(supName(p.supplierId))}</td><td>${p.lines.map(l => esc(vName(l.variantId)) + ' x' + l.qty).join(', ')}</td><td class="num">${money(p.total)}</td><td>${esc(p.note || '')}</td></tr>`).join('')}</tbody></table>` : empty('No purchase returns yet.')}</div>`;
  },
  tab_reorder() {
    const lastSup = {}; S.purchases.filter(p => !p.voided).forEach(p => p.lines.forEach(l => { lastSup[l.variantId] = p.supplierId; }));
    const onOrder = {}; S.pos.filter(p => p.status === 'sent' || p.status === 'partial').forEach(p => p.lines.forEach(l => { onOrder[l.variantId] = (onOrder[l.variantId] || 0) + l.qty - l.received; }));
    const rows = [];
    S.products.forEach(p => { if (!p.active || p.kind !== 'physical' || p.isBundle) return; p.variants.forEach(v => { const have = stockTotal(v.id), oo = onOrder[v.id] || 0; if (v.reorder > 0 && have + oo <= v.reorder) rows.push({ p, v, have, oo, sug: Math.max(1, v.reorder * 2 - have - oo) }); }); });
    UI.pur.reorder = rows;
    return `${pageBar(`<span class="muted small">${t('Items at or below their reorder level (stock + already on order). Tick what to order; draft purchase orders are created per supplier.')}</span><span class="sp"></span><button class="btn pri" id="ro-go">${t('Create draft PO(s)')}</button>`)}
    <div class="tw">${rows.length ? `<table><thead><tr><th></th><th>${t('Item')}</th><th class="num">${t('In stock')}</th><th class="num">${t('On order')}</th><th class="num">${t('Reorder at')}</th><th class="num">${t('Order qty')}</th><th>${t('Supplier')}</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><input type="checkbox" data-rc="${i}" checked></td><td>${esc(r.p.name)} <span class="muted">${esc(r.v.attrs)}</span></td><td class="num">${r.have}</td><td class="num">${r.oo}</td><td class="num">${r.v.reorder}</td><td class="num"><input class="qty" type="number" min="1" data-rq="${i}" value="${r.sug}"></td><td><select data-rs="${i}">${opts(S.suppliers.filter(s => !s.inactive).map(s => [s.id, s.name]), lastSup[r.v.id], t('- choose -'))}</select></td></tr>`).join('')}</tbody></table>` : empty('Nothing needs reordering right now.')}</div>`;
  },
  mount(el) {
    const u = UI.pur;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; u.q = ''; render(); });
    const q = $('#p-q'); if (q) q.oninput = () => { u.q = q.value; const p = q.selectionStart; render(); const n = $('#p-q'); n.focus(); n.setSelectionRange(p, p); };
    const ps = $('#p-ps'); if (ps) ps.onchange = () => { u.ps = ps.value; render(); };
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
    on('#po-new', () => poDlg()); on('#grn-new', () => receiveDlg()); on('#sup-new', () => supplierDlg()); on('#pay-new', () => payDlg()); on('#ret-new', () => preturnDlg());
    $$('[data-po]', el).forEach(r => r.onclick = () => poView(+r.dataset.po));
    $$('[data-grn]', el).forEach(r => r.onclick = () => grnView(+r.dataset.grn));
    $$('[data-sup]', el).forEach(r => r.onclick = () => supView(+r.dataset.sup));
    $$('[data-pdel]', el).forEach(b => b.onclick = async () => { if (await confirmBox(t('Delete this payment? The supplier balance will go back up.'))) { const r = await act(() => api('POST', '/api/suppay/delete', { id: +b.dataset.pdel })); if (r) reload(); } });
    on('#ro-go', async () => {
      const rows = UI.pur.reorder || [], by = {};
      $$('[data-rc]', el).forEach(c => { if (!c.checked) return; const i = +c.dataset.rc, sid = +$(`[data-rs="${i}"]`).value, qty = Math.max(1, Math.floor(num($(`[data-rq="${i}"]`).value))); if (!sid) return; (by[sid] = by[sid] || []).push({ variantId: rows[i].v.id, qty, cost: rows[i].v.cost }); });
      const ids = Object.keys(by); if (!ids.length) { toast(t('Tick items and choose a supplier for each'), true); return; }
      const loc = (S.locations.find(l => l.type !== 'shop') || S.locations[0]).id;
      try { for (const sid of ids) await api('POST', '/api/po', { supplierId: +sid, locId: loc, date: today(), lines: by[sid], status: 'draft', notes: 'From reorder suggestions' }); toast(ids.length + ' ' + t('draft PO(s) created')); u.tab = 'po'; reload(); } catch (e) { toast(e.message, true); }
    });
  }
};

// ---------- supplier registration ----------
function supplierDlg(id) {
  const s = id ? SX[id] : { termsDays: 0, opening: 0 };
  const m = modal({
    title: id ? t('Edit supplier') : t('Register supplier'), size: 'mid',
    body: `<div class="row">${fld('Supplier name *', `<input name="name" value="${esc(s.name || '')}">`)}${fld('Supplier code', `<input name="code" value="${esc(s.code || '')}" placeholder="${esc(t('Auto'))}">`)}</div>
    <div class="row">${fld('Contact person', `<input name="contact" value="${esc(s.contact || '')}">`)}${fld('Phone', `<input name="phone" value="${esc(s.phone || '')}">`)}</div>
    <div class="row">${fld('Email', `<input name="email" value="${esc(s.email || '')}">`)}${fld('VAT / TIN no.', `<input name="vatNo" value="${esc(s.vatNo || '')}">`)}</div>
    ${fld('Address', `<textarea name="address" rows="2">${esc(s.address || '')}</textarea>`)}
    <div class="row">${fld('Credit period (days)', `<input name="termsDays" type="number" min="0" value="${s.termsDays || 0}">`)}${fld('Opening balance (we owe)', `<input name="opening" type="number" step="0.01" value="${s.opening || 0}">`)}</div>
    ${fld('Bank details', `<input name="bank" value="${esc(s.bank || '')}" placeholder="Bank / branch / account name">`)}${fld('Notes', `<input name="notes" value="${esc(s.notes || '')}">`)}
    <label class="chk"><input type="checkbox" name="inactive" ${s.inactive ? 'checked' : ''}> ${t('Inactive (hide from new orders)')}</label><div class="err-t" id="e"></div>`,
    foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    const f = fv(m.el); f.id = id || 0; f.termsDays = Math.floor(num(f.termsDays)); f.opening = num(f.opening);
    try { const r = await api('POST', '/api/suppliers', f); m.close(); await reload(); toast(t('Supplier saved')); return r; } catch (e) { m.q('#e').textContent = e.message; }
  };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this supplier? If it has transactions it will be made inactive instead.'))) { const r = await act(() => api('POST', '/api/suppliers', { id, delete: true })); if (r) { m.close(); reload(); } } };
}

function supView(id) {
  const s = SX[id]; if (!s) return;
  const L = supLedger(id), mon = can('money');
  const m = modal({
    title: `${esc(s.name)} <span class="muted small">${esc(s.code)}</span>`, size: 'wide',
    body: `<div class="cards3"><div class="card"><div class="muted small">${t('Balance (we owe)')}</div><b style="font-size:20px">${money(L.balance)}</b></div><div class="card"><div class="muted small">${t('Credit period')}</div><b style="font-size:20px">${s.termsDays || 0} ${t('days')}</b></div><div class="card"><div class="muted small">${t('Contact')}</div>${esc(s.contact || '-')} ${esc(s.phone || '')}${s.phone ? ` <a class="link" target="_blank" href="${esc(waLink(s.phone, ''))}">WhatsApp</a>` : ''}</div></div>
    <h3 style="margin:14px 0 6px">${t('Aging of unpaid bills')}</h3><div class="tw"><table><thead><tr><th class="num">${t('Not due')}</th><th class="num">1-30 ${t('days')}</th><th class="num">31-60 ${t('days')}</th><th class="num">60+ ${t('days')}</th></tr></thead><tbody><tr>${L.aging.map(x => `<td class="num">${money(x)}</td>`).join('')}</tr></tbody></table></div>
    <h3 style="margin:14px 0 6px">${t('Statement')}</h3><div class="tw" style="max-height:34vh"><table><thead><tr><th>${t('Date')}</th><th>${t('Type')}</th><th>${t('Reference')}</th><th class="num">${t('Bills (+)')}</th><th class="num">${t('Paid / returned (-)')}</th><th class="num">${t('Balance')}</th></tr></thead><tbody>${L.entries.map(e => `<tr><td>${esc(e.date)}</td><td>${esc(t(e.type))}</td><td>${esc(e.ref)}</td><td class="num">${e.credit ? money(e.credit) : ''}</td><td class="num">${e.debit ? money(e.debit) : ''}</td><td class="num">${money(e.bal)}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">${t('No transactions yet.')}</td></tr>`}</tbody></table></div>`,
    foot: `<button class="btn" data-edit>${t('Edit')}</button><button class="btn" data-po>${t('New purchase order')}</button><button class="btn" data-print>${t('Print statement')}</button>${mon ? `<button class="btn pri" data-pay>${t('Record payment')}</button>` : ''}<button class="btn" data-c>${t('Close')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-edit]').onclick = () => { m.close(); supplierDlg(id); };
  m.q('[data-po]').onclick = () => { m.close(); poDlg(null, id); };
  const pb = m.q('[data-pay]'); if (pb) pb.onclick = () => { m.close(); payDlg(id); };
  m.q('[data-print]').onclick = () => { const b = bizHead(); printHTML('Statement', `.h{display:flex;justify-content:space-between;margin-bottom:12px}th,td{border-bottom:1px solid #ddd;padding:5px;text-align:left}th{background:#f3f4f6}td.r,th.r{text-align:right}`, `<div style="padding:18px"><div class="h"><div><h2 style="margin:0">${esc(b.name)}</h2>${esc(b.addr || '')}</div><div class="r"><h2 style="margin:0">${t('SUPPLIER STATEMENT')}</h2>${esc(today())}</div></div><p><b>${esc(s.name)}</b> (${esc(s.code)})<br>${esc(s.address || '')}</p><table><thead><tr><th>${t('Date')}</th><th>${t('Type')}</th><th>${t('Reference')}</th><th class="r">${t('Bills (+)')}</th><th class="r">${t('Paid / returned (-)')}</th><th class="r">${t('Balance')}</th></tr></thead><tbody>${L.entries.map(e => `<tr><td>${esc(e.date)}</td><td>${esc(t(e.type))}</td><td>${esc(e.ref)}</td><td class="r">${e.credit ? money(e.credit) : ''}</td><td class="r">${e.debit ? money(e.debit) : ''}</td><td class="r">${money(e.bal)}</td></tr>`).join('')}</tbody></table><h3 class="r">${t('Balance (we owe)')}: ${money(L.balance)}</h3></div>`); };
}

// ---------- line editor shared by PO / GRN / return ----------
function lineEditor(m, lines, { priceCol, maxQty, getCost } = {}) {
  const host = m.q('#lines');
  const phys = [];
  S.products.forEach(p => { if (p.active && p.kind === 'physical' && !p.isBundle) p.variants.forEach(v => phys.push({ p, v })); });
  const draw = () => {
    host.innerHTML = `<table><thead><tr><th>${t('Item')}</th><th class="num" style="width:90px">${t('Qty')}</th><th class="num" style="width:120px">${t('Unit cost')}</th>${priceCol ? `<th class="num" style="width:120px">${t('New selling price')}</th>` : ''}<th class="num">${t('Amount')}</th><th></th></tr></thead><tbody>${lines.map((l, i) => `<tr><td>${esc(vName(l.variantId))}${maxQty ? `<div class="muted small">${t('Still to receive')}: ${maxQty(l)}</div>` : ''}</td><td class="num"><input class="qty" type="number" min="1" step="1" data-q="${i}" value="${l.qty}"></td><td class="num"><input class="qty" type="number" min="0" step="0.01" data-c="${i}" value="${l.cost}"></td>${priceCol ? `<td class="num"><input class="qty" type="number" min="0" step="0.01" data-p="${i}" value="${l.price || ''}" placeholder="${esc(money((VX[l.variantId] || { v: {} }).v.price || 0))}"></td>` : ''}<td class="num" data-a="${i}">${money(l.qty * l.cost)}</td><td><button class="link bad-t" data-rm="${i}" type="button">&times;</button></td></tr>`).join('') || `<tr><td colspan="6" class="muted">${t('No items yet.')}</td></tr>`}</tbody></table>`;
    $$('[data-q]', host).forEach(x => x.oninput = () => { lines[+x.dataset.q].qty = Math.max(0, Math.floor(num(x.value))); sum(); });
    $$('[data-c]', host).forEach(x => x.oninput = () => { lines[+x.dataset.c].cost = Math.max(0, num(x.value)); sum(); });
    $$('[data-p]', host).forEach(x => x.oninput = () => { lines[+x.dataset.p].price = Math.max(0, num(x.value)); });
    $$('[data-rm]', host).forEach(x => x.onclick = () => { lines.splice(+x.dataset.rm, 1); draw(); });
    sum();
  };
  const sum = () => { lines.forEach((l, i) => { const c = host.querySelector(`[data-a="${i}"]`); if (c) c.textContent = money(l.qty * l.cost); }); const tt = m.q('#ltotal'); if (tt) tt.textContent = money(lines.reduce((a, l) => a + l.qty * l.cost, 0)); };
  const add = m.q('#addline');
  if (add) {
    const dl = m.q('#addq');
    dl.oninput = () => {
      const q = dl.value.trim().toLowerCase(); const box = m.q('#addres');
      if (q.length < 1) { box.innerHTML = ''; return; }
      box.innerHTML = phys.filter(x => `${x.p.name} ${x.v.attrs} ${x.v.sku} ${x.v.barcode}`.toLowerCase().includes(q)).slice(0, 8).map(x => `<div class="pick" data-v="${x.v.id}">${esc(x.p.name)} <span class="muted">${esc(x.v.attrs)}</span> <span class="muted small">${esc(x.v.sku)}</span></div>`).join('');
      $$('[data-v]', box).forEach(d => d.onclick = () => { const vid = +d.dataset.v; const ex = lines.find(l => l.variantId === vid); if (ex) ex.qty++; else lines.push({ variantId: vid, qty: 1, cost: getCost ? getCost(vid) : VX[vid].v.cost || 0 }); dl.value = ''; box.innerHTML = ''; draw(); });
    };
    dl.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const first = m.q('#addres [data-v]'); if (first) first.click(); } };
  }
  draw();
  return draw;
}
const lineAdder = `<div class="fld"><label>${esc(t('Add item (name, SKU or barcode)'))}</label><input id="addq" placeholder="${esc(t('Type to search...'))}" autocomplete="off"><div id="addres" class="pick-list"></div><span id="addline"></span></div>`;

// ---------- purchase order ----------
function poDlg(id, supId) {
  const po = id ? S.pos.find(p => p.id === id) : null;
  const lines = po ? po.lines.map(l => ({ variantId: l.variantId, qty: l.qty, cost: l.cost })) : [];
  const m = modal({
    title: po ? `${t('Edit purchase order')} ${esc(po.no)}` : t('New purchase order'), size: 'wide',
    body: `<div class="row">${fld('Supplier *', `<select name="supplierId">${opts(S.suppliers.filter(s => !s.inactive || (po && po.supplierId === s.id)).map(s => [s.id, s.name]), po ? po.supplierId : supId, t('- choose -'))}</select>`)}${fld('Deliver to *', `<select name="locId">${locOpts(po ? po.locId : (S.locations.find(l => l.type !== 'shop') || S.locations[0]).id)}</select>`)}${fld('Order date', `<input type="date" name="date" value="${esc(po ? po.date : today())}">`)}${fld('Expected delivery', `<input type="date" name="expected" value="${esc(po ? po.expected : '')}">`)}</div>
    ${lineAdder}<div id="lines" class="tw"></div><div class="flex" style="justify-content:flex-end;margin:8px 0"><b>${t('Total')}: <span id="ltotal"></span></b></div>${fld('Notes / terms', `<input name="notes" value="${esc(po ? po.notes : '')}">`)}<div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn" data-draft>${t('Save as draft')}</button><button class="btn pri" data-send>${t('Save & mark as sent')}</button>`
  });
  lineEditor(m, lines);
  m.q('[data-c]').onclick = m.close;
  const save = async status => {
    const f = fv(m.el); const body = { id: id || 0, supplierId: +f.supplierId, locId: +f.locId, date: f.date, expected: f.expected, notes: f.notes, status, lines: lines.filter(l => l.qty > 0).map(l => ({ variantId: l.variantId, qty: l.qty, cost: l.cost })) };
    try { const r = await api('POST', '/api/po', body); m.close(); await reload(); toast(t('Saved') + ' ' + r.no); poView(r.id); } catch (e) { m.q('#e').textContent = e.message; }
  };
  m.q('[data-draft]').onclick = () => save('draft'); m.q('[data-send]').onclick = () => save('sent');
}

function poView(id) {
  const p = S.pos.find(x => x.id === id); if (!p) return;
  const grns = S.purchases.filter(g => g.poId === id);
  const can_ = can('buy'), open = p.status === 'sent' || p.status === 'partial';
  const m = modal({
    title: `${esc(p.no)} ${poBadge(p.status)}`, size: 'wide',
    body: `<div class="muted" style="margin-bottom:8px">${esc(supName(p.supplierId))} · ${t('Deliver to')}: ${esc((LX[p.locId] || {}).name || '')} · ${esc(p.date)}${p.expected ? ' · ' + t('Expected') + ': ' + esc(p.expected) : ''} · ${esc(p.by)}</div>
    <div class="tw"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Ordered')}</th><th class="num">${t('Received')}</th><th class="num">${t('Pending')}</th><th class="num">${t('Unit cost')}</th><th class="num">${t('Amount')}</th></tr></thead><tbody>${p.lines.map(l => `<tr><td>${esc(vName(l.variantId))}</td><td class="num">${l.qty}</td><td class="num">${l.received}</td><td class="num">${l.qty - l.received}</td><td class="num">${money(l.cost)}</td><td class="num">${money(l.qty * l.cost)}</td></tr>`).join('')}</tbody></table></div>
    <div class="flex" style="justify-content:flex-end;margin:8px 0"><b>${t('Total')}: ${money(p.total)}</b></div>${p.notes ? `<p class="muted">${esc(p.notes)}</p>` : ''}
    ${grns.length ? `<h3 style="margin:10px 0 4px">${t('Goods received against this PO')}</h3>${grns.map(g => `<div><a class="link" data-g="${g.id}">${esc(g.no)}</a> · ${esc(g.date)} · ${money(g.total)} ${g.voided ? '(' + t('Voided') + ')' : ''}</div>`).join('')}` : ''}`,
    foot: `${can_ && (p.status === 'draft' || p.status === 'cancelled') ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}${can_ && (p.status === 'draft' || p.status === 'sent') && !p.lines.some(l => l.received) ? `<button class="btn" data-edit>${t('Edit')}</button>` : ''}${can_ && (p.status === 'draft' || p.status === 'sent') && !p.lines.some(l => l.received) ? `<button class="btn" data-cancel>${t('Cancel order')}</button>` : ''}${can_ && open && p.status === 'partial' ? `<button class="btn" data-close>${t('Close short')}</button>` : ''}${p.supplierId && SX[p.supplierId] && SX[p.supplierId].phone ? `<button class="btn" data-wa>WhatsApp</button>` : ''}<button class="btn" data-print>${t('Print')}</button>${can_ && p.status === 'draft' ? `<button class="btn pri" data-sent>${t('Mark as sent')}</button>` : ''}${can_ && open ? `<button class="btn pri" data-recv>${t('Receive goods')}</button>` : ''}<button class="btn" data-c>${t('Close')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  $$('[data-g]', m.el).forEach(a => a.onclick = () => { m.close(); grnView(+a.dataset.g); });
  const on = (s, fn) => { const b = m.q(s); if (b) b.onclick = fn; };
  const st = async (status, msg) => { const r = await act(() => api('POST', '/api/po/status', { id, status }), msg); if (r) { m.close(); reload(); } };
  on('[data-edit]', () => { m.close(); poDlg(id); });
  on('[data-sent]', () => st('sent', t('Marked as sent')));
  on('[data-cancel]', async () => { if (await confirmBox(t('Cancel this purchase order?'))) st('cancelled', t('Cancelled')); });
  on('[data-close]', async () => { if (await confirmBox(t('Close this order? The pending quantities will not be received.'))) st('closed', t('Closed')); });
  on('[data-del]', async () => { if (await confirmBox(t('Delete this purchase order?'))) { const r = await act(() => api('POST', '/api/po/delete', { id })); if (r) { m.close(); reload(); } } });
  on('[data-recv]', () => { m.close(); receiveDlg(id); });
  on('[data-print]', () => printPO(p));
  on('[data-wa]', () => { const s = SX[p.supplierId]; const txt = `${S.settings.businessName}\n${t('Purchase order')} ${p.no}\n` + p.lines.map(l => `- ${vName(l.variantId)} x ${l.qty}`).join('\n') + (p.expected ? `\n${t('Expected')}: ${p.expected}` : ''); window.open(waLink(s.phone, txt), '_blank'); });
}

function printPO(p) {
  const b = bizHead(), s = SX[p.supplierId] || {};
  printHTML(p.no, `.w{padding:22px}.h{display:flex;justify-content:space-between;margin-bottom:14px}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}th{background:#f3f4f6}td.r,th.r{text-align:right}.sig{display:flex;justify-content:space-between;margin-top:60px}.sig div{border-top:1px solid #333;width:200px;text-align:center;padding-top:4px}`,
    `<div class="w"><div class="h"><div>${b.logo ? `<img src="${esc(b.logo)}" style="height:46px"><br>` : ''}<h2 style="margin:0">${esc(b.name)}</h2>${esc(b.addr || '')}<br>${esc(b.phone || '')} ${esc(b.email || '')}${b.vat ? '<br>VAT: ' + esc(b.vat) : ''}</div><div class="r"><h1 style="margin:0">${t('PURCHASE ORDER')}</h1><b>${esc(p.no)}</b><br>${t('Date')}: ${esc(p.date)}${p.expected ? '<br>' + t('Expected') + ': ' + esc(p.expected) : ''}</div></div>
    <p><b>${t('Supplier')}:</b> ${esc(s.name || '')}<br>${esc(s.address || '')}<br>${esc(s.phone || '')}<br><b>${t('Deliver to')}:</b> ${esc((LX[p.locId] || {}).name || '')}</p>
    <table><thead><tr><th>#</th><th>${t('Item')}</th><th>SKU</th><th class="r">${t('Qty')}</th><th class="r">${t('Unit cost')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${p.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(vName(l.variantId))}</td><td>${esc((VX[l.variantId] || { v: {} }).v.sku || '')}</td><td class="r">${l.qty}</td><td class="r">${money(l.cost)}</td><td class="r">${money(l.qty * l.cost)}</td></tr>`).join('')}</tbody></table>
    <h3 class="r">${t('Total')}: ${money(p.total)}</h3>${p.notes ? `<p>${esc(p.notes)}</p>` : ''}<div class="sig"><div>${t('Authorised by')}</div><div>${t('Supplier signature')}</div></div></div>`);
}

// ---------- receive goods (GRN) ----------
function receiveDlg(poId) {
  const po = poId ? S.pos.find(p => p.id === poId) : null;
  const lines = po ? po.lines.filter(l => l.qty > l.received).map(l => ({ variantId: l.variantId, qty: l.qty - l.received, cost: l.cost, price: 0, max: l.qty - l.received })) : [];
  const supOpts = S.suppliers.filter(s => !s.inactive || (po && po.supplierId === s.id)).map(s => [s.id, s.name]);
  const m = modal({
    title: po ? `${t('Receive goods')} - ${esc(po.no)}` : t('Receive goods (GRN)'), size: 'wide',
    body: `<div class="row">${po ? fld('Supplier', `<input value="${esc(supName(po.supplierId))}" readonly>`) : fld('Supplier', `<select name="supplierId">${opts(supOpts, '', t('- no supplier / own stock -'))}</select>`)}${fld('Receive into *', `<select name="locId">${locOpts(po ? po.locId : (S.locations.find(l => l.type !== 'shop') || S.locations[0]).id)}</select>`)}${fld('Date', `<input type="date" name="date" value="${today()}">`)}${fld('Supplier invoice no.', `<input name="invNo">`)}</div>
    ${po ? `<div class="hint">${t('Quantities default to what is still pending. Reduce them for a partial delivery.')}</div>` : lineAdder}<div id="lines" class="tw"></div><div class="flex" style="justify-content:flex-end;margin:8px 0"><b>${t('Total')}: <span id="ltotal"></span></b></div>${fld('Note', `<input name="note">`)}
    <div class="hint">${t('Stock increases and the item cost is re-averaged. The bill is added to the supplier balance and due after the supplier credit period.')}</div><div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Receive into stock')}</button>`
  });
  lineEditor(m, lines, { priceCol: true, maxQty: po ? l => l.max : null });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    const f = fv(m.el); const body = { poId: poId || 0, supplierId: po ? po.supplierId : +f.supplierId || 0, locId: +f.locId, date: f.date, invNo: f.invNo, note: f.note, lines: lines.filter(l => l.qty > 0).map(l => ({ variantId: l.variantId, qty: l.qty, cost: l.cost, price: l.price || 0 })) };
    try { const r = await api('POST', '/api/stock/in', body); m.close(); await reload(); toast(t('Goods received') + ' ' + r.no); } catch (e) { m.q('#e').textContent = e.message; }
  };
}

function grnView(id) {
  const g = S.purchases.find(x => x.id === id); if (!g) return;
  const m = modal({
    title: `${esc(g.no)} ${g.voided ? '<span class="badge b-bad">' + t('Voided') + '</span>' : ''}`, size: 'wide',
    body: `<div class="muted" style="margin-bottom:8px">${esc(supName(g.supplierId))} · ${esc(g.date)} · ${esc((LX[g.locId] || {}).name || '')}${g.invNo ? ' · ' + t('Invoice') + ': ' + esc(g.invNo) : ''}${g.dueDate ? ' · ' + t('Due') + ': ' + esc(g.dueDate) : ''} · ${esc(g.by)}</div>
    <div class="tw"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Qty')}</th><th class="num">${t('Unit cost')}</th><th class="num">${t('Amount')}</th></tr></thead><tbody>${g.lines.map(l => `<tr><td>${esc(vName(l.variantId))}</td><td class="num">${l.qty}</td><td class="num">${money(l.cost)}</td><td class="num">${money(l.qty * l.cost)}</td></tr>`).join('')}</tbody></table></div><div class="flex" style="justify-content:flex-end;margin:8px 0"><b>${t('Total')}: ${money(g.total)}</b></div>${g.note ? `<p class="muted">${esc(g.note)}</p>` : ''}<div class="err-t" id="e"></div>`,
    foot: `${can('buy') && !g.voided ? `<button class="btn bad" data-void style="margin-right:auto">${t('Void GRN')}</button>` : ''}<button class="btn" data-print>${t('Print')}</button><button class="btn" data-c>${t('Close')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-print]').onclick = () => { const b = bizHead(); printHTML(g.no, `.w{padding:22px}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}th{background:#f3f4f6}td.r,th.r{text-align:right}.sig{display:flex;justify-content:space-between;margin-top:60px}.sig div{border-top:1px solid #333;width:200px;text-align:center;padding-top:4px}`, `<div class="w"><h2 style="margin:0">${esc(b.name)}</h2><h1>${t('GOODS RECEIVED NOTE')} ${esc(g.no)}</h1><p>${t('Date')}: ${esc(g.date)}<br>${t('Supplier')}: ${esc(supName(g.supplierId))}${g.invNo ? '<br>' + t('Invoice') + ': ' + esc(g.invNo) : ''}<br>${t('Location')}: ${esc((LX[g.locId] || {}).name || '')}</p><table><thead><tr><th>#</th><th>${t('Item')}</th><th class="r">${t('Qty')}</th><th class="r">${t('Unit cost')}</th><th class="r">${t('Amount')}</th></tr></thead><tbody>${g.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(vName(l.variantId))}</td><td class="r">${l.qty}</td><td class="r">${money(l.cost)}</td><td class="r">${money(l.qty * l.cost)}</td></tr>`).join('')}</tbody></table><h3 class="r">${t('Total')}: ${money(g.total)}</h3><div class="sig"><div>${t('Received by')}</div><div>${t('Checked by')}</div></div></div>`); };
  const v = m.q('[data-void]'); if (v) v.onclick = async () => { if (!(await confirmBox(t('Void this GRN? The stock received will be removed again and the supplier bill cancelled.')))) return; try { await api('POST', '/api/grn/void', { id }); m.close(); await reload(); toast(t('GRN voided')); } catch (e) { m.q('#e').textContent = e.message; } };
}

// ---------- supplier payment ----------
function payDlg(supId) {
  const m = modal({
    title: t('Record supplier payment'), size: 'mid',
    body: `${fld('Supplier *', `<select name="supplierId">${opts(S.suppliers.map(s => [s.id, s.name + ' (' + money(supLedger(s.id).balance) + ')']), supId, t('- choose -'))}</select>`)}<div class="row">${fld('Amount *', `<input name="amount" type="number" step="0.01" min="0">`)}${fld('Method', `<select name="method"><option value="cash">${t('Cash')}</option><option value="bank">${t('Bank')}</option></select>`)}${fld('Date', `<input type="date" name="date" value="${today()}">`)}</div>${fld('Reference (cheque / transfer no.)', `<input name="ref">`)}${fld('Note', `<input name="note">`)}<div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save payment')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  const sel = m.q('[name=supplierId]'); const amt = m.q('[name=amount]');
  sel.onchange = () => { if (sel.value && !amt.value) { const b = supLedger(+sel.value).balance; if (b > 0) amt.value = b; } };
  if (supId) sel.onchange();
  m.q('[data-ok]').onclick = async () => { const f = fv(m.el); f.supplierId = +f.supplierId; f.amount = num(f.amount); try { await api('POST', '/api/suppay', f); m.close(); await reload(); toast(t('Payment saved')); } catch (e) { m.q('#e').textContent = e.message; } };
}

// ---------- purchase return ----------
function preturnDlg() {
  const lines = [];
  const m = modal({
    title: t('New purchase return'), size: 'wide',
    body: `<div class="row">${fld('Supplier *', `<select name="supplierId">${opts(S.suppliers.map(s => [s.id, s.name]), '', t('- choose -'))}</select>`)}${fld('Return from *', `<select name="locId">${locOpts()}</select>`)}${fld('Date', `<input type="date" name="date" value="${today()}">`)}</div>${lineAdder}<div id="lines" class="tw"></div><div class="flex" style="justify-content:flex-end;margin:8px 0"><b>${t('Credit value')}: <span id="ltotal"></span></b></div>${fld('Reason / note', `<input name="note">`)}<div class="hint">${t('Stock is reduced and the value is credited to the supplier balance.')}</div><div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save return')}</button>`
  });
  lineEditor(m, lines);
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const f = fv(m.el); const body = { supplierId: +f.supplierId, locId: +f.locId, date: f.date, note: f.note, lines: lines.filter(l => l.qty > 0).map(l => ({ variantId: l.variantId, qty: l.qty, cost: l.cost })) }; try { await api('POST', '/api/preturns', body); m.close(); await reload(); toast(t('Purchase return saved')); } catch (e) { m.q('#e').textContent = e.message; } };
}
