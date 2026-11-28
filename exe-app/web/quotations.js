'use strict';
// ====== Quotations (QUO-) -> Order / Invoice ======
PAGES.quotations = {
  title: 'Quotations',
  render() {
    const u = UI.quotations || (UI.quotations = { st: 'all', q: '' });
    const counts = { all: S.quotations.length };
    S.quotations.forEach(x => { counts[x.status] = (counts[x.status] || 0) + 1; });
    const q = u.q.trim().toLowerCase();
    const list = S.quotations.filter(x => {
      if (u.st !== 'all' && x.status !== u.st) return false;
      if (q && !`${x.no} ${x.cName} ${x.cPhone} ${x.orderNo || ''}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => b.id - a.id);
    const open = S.quotations.filter(x => ['draft', 'sent', 'accepted'].includes(x.status));
    const acc = S.quotations.filter(x => x.status === 'accepted');
    const conv = S.quotations.filter(x => x.status === 'converted');
    const chip = (k, l) => `<button class="chip ${u.st === k ? 'on' : ''}" data-st="${k}">${esc(l)}<span class="c">${counts[k] || 0}</span></button>`;
    return `<div class="grid gA" style="margin-bottom:14px">
      <div class="card kpi"><div class="l">${t('Open quotations')}</div><div class="n">${open.length}</div><div class="d">${money(open.reduce((a, x) => a + x.total, 0))}</div></div>
      <div class="card kpi ok"><div class="l">${t('Accepted (ready to convert)')}</div><div class="n">${acc.length}</div><div class="d">${money(acc.reduce((a, x) => a + x.total, 0))}</div></div>
      <div class="card kpi"><div class="l">${t('Converted to orders')}</div><div class="n">${conv.length}</div></div>
    </div>
    ${pageBar(`<button class="btn pri" id="q-new">+ ${t('New quotation')}</button><span class="sp"></span><input id="q-q" placeholder="${esc(t('Search QUO, customer, phone...'))}" value="${esc(u.q)}" style="min-width:250px">`)}
    <div class="chips" style="margin-bottom:12px">${chip('all', t('All'))}${['draft', 'sent', 'accepted', 'converted', 'declined'].map(s => chip(s, stLabel(s))).join('')}</div>
    <div class="tw">${list.length ? `<table><thead><tr><th>${t('Quotation')}</th><th>${t('Date')}</th><th>${t('Valid until')}</th><th>${t('Customer')}</th><th class="num">${t('Total')}</th><th>${t('Status')}</th><th>${t('Order')}</th></tr></thead><tbody>
    ${list.map(x => {
      const exp = x.validUntil && x.validUntil < today() && !['converted', 'declined'].includes(x.status);
      return `<tr class="click" data-qid="${x.id}"><td><b>${esc(x.no)}</b></td><td>${esc(x.date)}</td><td>${x.validUntil ? `<span class="${exp ? 'err-t' : ''}">${esc(x.validUntil)}${exp ? ' (' + t('Expired') + ')' : ''}</span>` : '-'}</td><td>${esc(x.cName)}<div class="muted small">${esc(x.cPhone)}</div></td><td class="num">${money(x.total)}</td><td>${stBadge(x.status)}</td><td>${x.orderNo ? `<span class="tag">${esc(x.orderNo)}</span>` : '-'}</td></tr>`;
    }).join('')}</tbody></table>` : empty('No quotations yet.')}</div>`;
  },
  mount(el) {
    const u = UI.quotations;
    $('#q-new').onclick = () => quotationForm();
    $$('[data-st]', el).forEach(b => b.onclick = () => { u.st = b.dataset.st; render(); });
    const qq = $('#q-q'); if (qq) qq.oninput = () => { u.q = qq.value; const p = qq.selectionStart; render(); const n = $('#q-q'); n.focus(); n.setSelectionRange(p, p); };
    $$('[data-qid]', el).forEach(r => r.onclick = () => openQuotation(+r.dataset.qid));
  }
};

function quotationForm(editId) {
  const ex = editId ? QX[editId] : null;
  const defLoc = ex ? ex.locId : (S.locations[0] || {}).id;
  const defCh = ex ? ex.channel : (S.settings.channels[0] || {}).key;
  const st = {
    editing: ex, customerId: ex ? ex.customerId : 0,
    lines: ex ? ex.lines.map(l => ({ variantId: l.variantId, qty: l.qty, price: l.price, discount: l.discount || 0, warranty: l.warranty })) : [],
    code: ex ? ex.code : '', manualDisc: ex ? ex.manualDisc : 0, points: 0, shipping: ex ? ex.shipping : 0
  };
  const body = `<div class="grid" style="grid-template-columns:minmax(0,1.45fr) minmax(0,1.15fr);gap:16px">
    <div>
      <div class="card" style="box-shadow:none"><h2>${t('Customer')}</h2>
        <div class="fld pick"><label>${t('Find existing customer (name or phone)')}</label><input id="qcq" placeholder="${esc(t('Type to search...'))}" autocomplete="off"><div class="pick-list" id="qcl" hidden></div></div>
        <div class="row">${fld('Name', `<input name="cName" value="${esc(ex ? ex.cName : '')}">`)}${fld('Phone', `<input name="cPhone" value="${esc(ex ? ex.cPhone : '')}" inputmode="tel">`)}</div>
        <div class="row">${fld('Address', `<input name="cAddress" value="${esc(ex ? ex.cAddress : '')}">`)}${fld('City', `<input name="cCity" value="${esc(ex ? ex.cCity : '')}">`)}</div>
      </div>
      <div class="card sp14" style="box-shadow:none"><h2>${t('Items')}</h2>
        <div class="fld pick"><label>${t('Add item (name, SKU or barcode)')}</label><input id="qiq" placeholder="${esc(t('Type or scan...'))}" autocomplete="off"><div class="pick-list" id="qil" hidden></div></div>
        <div id="qlines"></div>
      </div>
    </div>
    <div>
      <div class="card" style="box-shadow:none"><div class="row">${fld('Date', `<input type="date" name="date" value="${esc(ex ? ex.date : today())}">`)}${fld('Valid until', `<input type="date" name="validUntil" value="${esc(ex ? ex.validUntil : addDays(today(), 14))}">`)}</div>
        <div class="row">${fld('Channel', `<select name="channel">${chOpts(defCh)}</select>`)}${fld('Warehouse / location', `<select name="locId">${locOpts(defLoc)}</select>`)}</div>
        <div class="row">${fld('Status', `<select name="status">${['draft', 'sent', 'accepted', 'declined'].map(s => `<option value="${s}" ${(ex ? ex.status : 'sent') === s ? 'selected' : ''}>${esc(stLabel(s))}</option>`).join('')}</select>`)}${fld('Delivery charge', `<input name="shipping" type="number" min="0" step="0.01" value="${st.shipping || ''}">`)}</div>
        <div class="row">${fld('Discount code', `<input name="code" value="${esc(st.code)}" style="text-transform:uppercase">`)}${fld('Extra discount', `<input name="manualDisc" type="number" min="0" step="0.01" value="${st.manualDisc || ''}">`)}</div>
        <div id="qsum" class="sp8"></div>
        ${fld('Notes / terms', `<textarea name="notes" rows="2">${esc(ex ? ex.notes : '')}</textarea>`)}
      </div>
    </div>
  </div><div class="err-t" id="qerr"></div>`;
  const m = modal({
    title: ex ? `${t('Edit quotation')} ${esc(ex.no)}` : t('New quotation'), size: 'wide', body,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-s>${t('Save quotation')}</button><button class="btn" data-sp>${t('Save & print')}</button>`
  });
  const q = m.q, F = n => m.q(`[name=${n}]`);
  q('[data-c]').onclick = m.close;
  const cq = q('#qcq'), cl = q('#qcl');
  cq.oninput = () => {
    const v = cq.value.trim().toLowerCase(), d = v.replace(/\D/g, '');
    if (v.length < 2) { cl.hidden = true; return; }
    const res = S.customers.filter(c => c.name.toLowerCase().includes(v) || (d.length >= 3 && (c.phone || '').replace(/\D/g, '').includes(d))).slice(0, 8);
    cl.innerHTML = res.map(c => `<div data-id="${c.id}"><span>${esc(c.name)}</span><span class="muted">${esc(c.phone)}</span></div>`).join('') || `<div class="muted">${t('No match')}</div>`;
    cl.hidden = false;
    $$('[data-id]', cl).forEach(el => el.onclick = () => {
      const c = CX[el.dataset.id]; st.customerId = c.id;
      F('cName').value = c.name; F('cPhone').value = c.phone; F('cAddress').value = c.address; F('cCity').value = c.city;
      cl.hidden = true; cq.value = '';
    });
  };
  const iq = q('#qiq'), il = q('#qil'); let hits = [];
  const addItem = h => {
    if (!h) return;
    const ex1 = st.lines.find(l => l.variantId === h.v.id);
    if (ex1) ex1.qty++; else st.lines.push({ variantId: h.v.id, qty: 1, price: h.v.price, discount: 0, warranty: h.p.warrantyMonths });
    iq.value = ''; il.hidden = true; hits = []; draw(); iq.focus();
  };
  iq.oninput = () => {
    const v = iq.value.trim().toLowerCase(); if (!v) { il.hidden = true; return; } hits = [];
    for (const p of S.products) { if (!p.active) continue; for (const vv of p.variants) { if (`${p.name} ${vv.attrs} ${vv.sku} ${vv.barcode}`.toLowerCase().includes(v)) hits.push({ p, v: vv }); if (hits.length >= 10) break; } if (hits.length >= 10) break; }
    il.innerHTML = hits.map((h, i) => `<div data-i="${i}"><span>${esc(h.p.name)} ${esc(h.v.attrs)}</span><span class="muted">${money(h.v.price)}</span></div>`).join('') || `<div class="muted">${t('No item found')}</div>`;
    il.hidden = false;
    $$('[data-i]', il).forEach(d => d.onclick = () => addItem(hits[+d.dataset.i]));
  };
  iq.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (hits[0]) addItem(hits[0]); } };
  function draw() {
    q('#qlines').innerHTML = st.lines.length ? `<table><thead><tr><th>${t('Item')}</th><th>${t('Qty')}</th><th>${t('Price')}</th><th>${t('Discount')}</th><th class="num">${t('Amount')}</th><th></th></tr></thead><tbody>
      ${st.lines.map((l, i) => `<tr><td>${esc(vName(l.variantId))}</td><td><input class="qty" type="number" min="1" step="1" data-k="qty" data-i="${i}" value="${l.qty}"></td><td><input class="pr" type="number" min="0" step="0.01" data-k="price" data-i="${i}" value="${l.price}"></td><td><input class="pr" type="number" min="0" step="0.01" data-k="discount" data-i="${i}" value="${l.discount || ''}"></td><td class="num">${money(l.qty * l.price - l.discount)}</td><td><button class="link" data-rm="${i}">✕</button></td></tr>`).join('')}</tbody></table>` : `<div class="empty">${t('No items yet')}</div>`;
    $$('#qlines [data-k]', m.el).forEach(inp => inp.onchange = () => { st.lines[+inp.dataset.i][inp.dataset.k] = inp.dataset.k === 'qty' ? Math.max(1, Math.floor(num(inp.value))) : Math.max(0, num(inp.value)); draw(); });
    $$('#qlines [data-rm]', m.el).forEach(b => b.onclick = () => { st.lines.splice(+b.dataset.rm, 1); draw(); });
    st.code = F('code').value.trim(); st.manualDisc = num(F('manualDisc').value); st.shipping = num(F('shipping').value);
    const T = computeTotals(st), s = S.settings;
    q('#qsum').innerHTML = `<div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(T.sub)}</span>${T.codeDisc ? `<span>${t('Code discount')}</span><span class="right">- ${money(T.codeDisc)}</span>` : ''}${st.manualDisc ? `<span>${t('Extra discount')}</span><span class="right">- ${money(st.manualDisc)}</span>` : ''}${s.vatEnabled ? `<span>VAT ${s.vatRate}%</span><span class="right">${money(T.vat)}</span>` : ''}${st.shipping ? `<span>${t('Delivery charge')}</span><span class="right">${money(st.shipping)}</span>` : ''}<div class="t"><span>${t('TOTAL')}</span><span>${money(T.total)}</span></div></div>${T.codeErr ? `<div class="err-t">${esc(T.codeErr)}</div>` : ''}`;
  }
  ['code', 'manualDisc', 'shipping'].forEach(n => F(n).oninput = draw);
  draw();
  async function save(andPrint) {
    const v = fv(m.el);
    try {
      const r = await api('POST', '/api/quotations', {
        id: ex ? ex.id : 0, date: v.date, validUntil: v.validUntil, channel: v.channel, locId: +v.locId,
        customerId: st.customerId, cName: v.cName, cPhone: v.cPhone, cAddress: v.cAddress, cCity: v.cCity,
        lines: st.lines, code: v.code.trim(), manualDisc: num(v.manualDisc), shipping: num(v.shipping), status: v.status, notes: v.notes
      });
      m.close(); await reload(); toast(t('Quotation saved') + ': ' + r.no);
      if (andPrint) printDoc('quotation', QX[r.id]); else openQuotation(r.id);
    } catch (e) { q('#qerr').textContent = e.message; }
  }
  q('[data-s]').onclick = () => save(false);
  q('[data-sp]').onclick = () => save(true);
}

function openQuotation(id) {
  const q = QX[id]; if (!q) return;
  const disc = (q.codeDisc || 0) + (q.manualDisc || 0);
  const canEdit = q.status !== 'converted', canConv = !['converted', 'declined'].includes(q.status);
  const body = `<div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:18px">
    <div>
      <div class="flex wrap"><h2 style="font-size:20px">${esc(q.no)}</h2>${stBadge(q.status)}<span class="muted">${esc(q.date)}${q.validUntil ? ' · ' + t('Valid until') + ': ' + esc(q.validUntil) : ''}</span></div>
      <div class="card sp14" style="box-shadow:none"><div class="lbl">${t('Customer')}</div><b>${esc(q.cName)}</b><div>${esc(q.cAddress || '')} ${esc(q.cCity || '')}</div><div>${esc(q.cPhone || '')}</div>${q.notes ? `<div class="sp8 lbl">${t('Notes')}</div><div>${esc(q.notes)}</div>` : ''}</div>
      <div class="tw sp14"><table><thead><tr><th>${t('Item')}</th><th class="num">${t('Qty')}</th><th class="num">${t('Price')}</th><th class="num">${t('Amount')}</th></tr></thead><tbody>
        ${q.lines.map(l => `<tr><td>${esc(l.name)} ${esc(l.attrs)}<div class="muted small">${esc(l.sku)}</div></td><td class="num">${l.qty}</td><td class="num">${money(l.price)}</td><td class="num">${money(l.qty * l.price - l.discount)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="card sp14" style="box-shadow:none"><div class="sum"><span>${t('Subtotal')}</span><span class="right">${money(q.subtotal)}</span>${disc ? `<span>${t('Discounts')}</span><span class="right">- ${money(disc)}</span>` : ''}${S.settings.vatEnabled ? `<span>VAT</span><span class="right">${money(q.vat)}</span>` : ''}${q.shipping ? `<span>${t('Delivery charge')}</span><span class="right">${money(q.shipping)}</span>` : ''}<div class="t"><span>${t('TOTAL')}</span><span>${money(q.total)}</span></div></div></div>
    </div>
    <div>
      <div class="card" style="box-shadow:none"><h2>${t('Actions')}</h2><div class="flex wrap">
        ${canConv ? `<button class="btn pri" id="q-conv">${t('Convert to order')}</button><button class="btn pri" id="q-convi">${t('Convert & issue invoice')}</button>` : ''}
        ${q.orderId ? `<button class="btn pri" id="q-openo">${t('Open order')} ${esc(q.orderNo)}</button>` : ''}
        ${q.status === 'draft' ? `<button class="btn" id="q-sent">${t('Mark sent')}</button>` : ''}
        ${['draft', 'sent'].includes(q.status) ? `<button class="btn" id="q-acc">${t('Mark accepted')}</button>` : ''}
        ${canEdit ? `<button class="btn" id="q-edit">${t('Edit')}</button>` : ''}
        <button class="btn" id="q-pr">${t('Print quotation (A4)')}</button>
        <button class="btn" id="q-wa">WhatsApp</button>
        ${canEdit ? `<button class="btn bad" id="q-del">${t('Delete')}</button>` : ''}
      </div></div>
    </div>
  </div>`;
  const m = modal({ title: t('Quotation'), body, size: 'wide' });
  const doConv = issueInv => convertQuotationDlg(q, issueInv, m);
  const cv = m.q('#q-conv'); if (cv) cv.onclick = () => doConv(false);
  const cvi = m.q('#q-convi'); if (cvi) cvi.onclick = () => doConv(true);
  const oo = m.q('#q-openo'); if (oo) oo.onclick = () => { m.close(); openOrder(q.orderId); };
  const ms = m.q('#q-sent'); if (ms) ms.onclick = async () => { const r = await act(() => api('POST', '/api/quotations/status', { id: q.id, status: 'sent' }), 'Updated'); if (r) { m.close(); await reload(); openQuotation(id); } };
  const ma = m.q('#q-acc'); if (ma) ma.onclick = async () => { const r = await act(() => api('POST', '/api/quotations/status', { id: q.id, status: 'accepted' }), 'Accepted'); if (r) { m.close(); await reload(); openQuotation(id); } };
  const ed = m.q('#q-edit'); if (ed) ed.onclick = () => { m.close(); quotationForm(id); };
  m.q('#q-pr').onclick = () => printDoc('quotation', q);
  m.q('#q-wa').onclick = () => sendQuotationWA(q);
  const dl = m.q('#q-del'); if (dl) dl.onclick = async () => { if (await confirmBox(t('Delete this quotation?'))) { const r = await act(() => api('POST', '/api/quotations/delete', { id: q.id }), 'Deleted'); if (r) { m.close(); await reload(); } } };
}

function convertQuotationDlg(q, issueInvoice, parentModal) {
  const defDue = addDays(today(), S.settings.creditDays ?? 14);
  const m = modal({
    title: `${t('Convert quotation')} ${esc(q.no)}`,
    body: `<div class="hint">${t('Total')}: <b>${money(q.total)}</b></div>
    <div class="row">${fld('Payment method', `<select name="pm">${['credit', 'cash', 'bank', 'card', 'online', 'cod'].map(x => `<option value="${x}">${esc(payLabel(x))}</option>`).join('')}</select>`)}${fld('Paid now', '<input name="paid" type="number" min="0" step="0.01" value="0">')}</div>
    <div class="row">${fld('Order status', `<select name="st">${STATUSES.map(s => `<option value="${s}" ${s === 'confirmed' ? 'selected' : ''}>${esc(stLabel(s))}</option>`).join('')}</select>`)}${fld('Payment due date', `<input type="date" name="due" value="${defDue}">`)}</div>
    <label class="chk"><input type="checkbox" name="inv" ${issueInvoice ? 'checked' : ''}> ${t('Issue invoice (INV-) immediately')}</label><div class="err-t" id="e"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Create order')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    try {
      const r = await api('POST', '/api/quotations/convert', {
        id: q.id, payMethod: m.q('[name=pm]').value, paid: num(m.q('[name=paid]').value),
        status: m.q('[name=st]').value, dueDate: m.q('[name=due]').value, issueInvoice: m.q('[name=inv]').checked
      });
      m.close(); if (parentModal) parentModal.close(); await reload();
      toast(t('Converted to order') + ': ' + r.no + (r.invoiceNo ? ' / ' + r.invoiceNo : ''));
      openOrder(r.id);
    } catch (e) { m.q('#e').textContent = e.message; }
  };
}
