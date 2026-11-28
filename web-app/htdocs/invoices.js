'use strict';
// ====== Invoices & Receivables ======
PAGES.invoices = {
  title: 'Invoices',
  render() {
    const u = UI.invoices || (UI.invoices = { tab: 'issued', q: '', limit: 150 });
    const issued = S.orders.filter(o => !!o.invoiceNo && !o.cancelled);
    const unpaid = issued.filter(o => orderBal(o) > 0.005);
    const overdue = S.orders.filter(o => overdueDays(o) > 0);
    const ready = S.orders.filter(o => !o.invoiceNo && !o.cancelled && o.status !== 'returned');
    const totInv = issued.reduce((a, o) => a + o.total, 0);
    const totPaid = issued.reduce((a, o) => a + o.paid, 0);
    const totDue = unpaid.reduce((a, o) => a + orderBal(o), 0);
    const totOver = overdue.reduce((a, o) => a + orderBal(o), 0);

    const q = u.q.trim().toLowerCase();
    const src = u.tab === 'unpaid' ? unpaid : u.tab === 'overdue' ? overdue : u.tab === 'ready' ? ready : issued;
    const list = src.filter(o => !q || `${o.invoiceNo || ''} ${o.no} ${o.cName} ${o.cPhone}`.toLowerCase().includes(q)).sort((a, b) => b.id - a.id);
    const shown = list.slice(0, u.limit);
    const chip = (k, l, c) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${esc(t(l))}<span class="c">${c}</span></button>`;
    return `<div class="grid gA" style="margin-bottom:14px">
      <div class="card kpi"><div class="l">${t('Total invoiced')}</div><div class="n">${money(totInv)}</div><div class="d">${issued.length} ${t('invoices')}</div></div>
      <div class="card kpi ok"><div class="l">${t('Collected')}</div><div class="n">${money(totPaid)}</div></div>
      <div class="card kpi ${totDue > 0 ? 'warn' : 'ok'}"><div class="l">${t('Receivables (balance due)')}</div><div class="n">${money(totDue)}</div><div class="d">${unpaid.length} ${t('unpaid')}</div></div>
      <div class="card kpi ${overdue.length ? 'bad' : 'ok'}"><div class="l">${t('Overdue credit / invoices')}</div><div class="n">${money(totOver)}</div><div class="d">${overdue.length} ${t('overdue')}</div></div>
      <div class="card kpi ${ready.length ? 'warn' : ''}"><div class="l">${t('Orders without invoice')}</div><div class="n">${ready.length}</div></div>
    </div>
    ${pageBar(`${chip('issued', 'Issued invoices', issued.length)}${chip('unpaid', 'Unpaid / due', unpaid.length)}${chip('overdue', 'Overdue', overdue.length)}${chip('ready', 'Ready to invoice', ready.length)}<span class="sp"></span><input id="inv-q" placeholder="${esc(t('Search INV, order, customer...'))}" value="${esc(u.q)}" style="min-width:250px">`)}
    <div class="tw">${shown.length ? `<table><thead><tr><th>${t('Invoice')}</th><th>${t('Order')}</th><th>${t('Date')}</th><th>${t('Due')}</th><th>${t('Customer')}</th><th class="num">${t('Total')}</th><th class="num">${t('Paid')}</th><th class="num">${t('Balance')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>
    ${shown.map(o => {
      const bal = orderBal(o), od = overdueDays(o);
      return `<tr class="click" data-open="${o.id}"><td>${o.invoiceNo ? `<b>${esc(o.invoiceNo)}</b>` : `<span class="muted">-</span>`}</td><td>${esc(o.no)}</td><td>${esc(o.invoiceDate || o.date)}</td><td>${bal > 0.005 ? (od > 0 ? `<span class="badge b-bad">${t('OVERDUE')} (${od}d)</span><div class="muted small">${esc(orderDueDate(o))}</div>` : `<span class="muted small">${esc(orderDueDate(o))}</span>`) : '-'}</td><td>${esc(o.cName)}<div class="muted small">${esc(o.cPhone)}</div></td><td class="num">${money(o.total)}</td><td class="num">${money(o.paid)}</td><td class="num">${bal > 0.005 ? `<span class="badge b-bad">${money(bal)}</span>` : `<span class="badge b-ok">${t('Paid')}</span>`}</td><td>${stBadge(o.status)}</td><td class="num" data-stop>${o.invoiceNo ? `<button class="btn sm" data-pi="${o.id}">${t('Print')}</button> ` : `<button class="btn sm pri" data-iss="${o.id}">${t('Issue invoice')}</button> `}${bal > 0.005 && o.cPhone ? `<button class="btn sm" data-rem="${o.id}">${t('Remind')}</button> ` : ''}${bal > 0.005 && o.codStatus !== 'remitted' ? `<button class="btn sm pri" data-pay="${o.id}">${t('Pay')}</button>` : ''}</td></tr>`;
    }).join('')}</tbody></table>` : empty('Nothing to show.')}</div>
    ${list.length > shown.length ? `<div class="sp14 right"><button class="btn" id="inv-more">${t('Show more')}</button></div>` : ''}`;
  },
  mount(el) {
    const u = UI.invoices;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; u.limit = 150; render(); });
    const iq = $('#inv-q'); if (iq) iq.oninput = () => { u.q = iq.value; const p = iq.selectionStart; render(); const n = $('#inv-q'); n.focus(); n.setSelectionRange(p, p); };
    const mo = $('#inv-more'); if (mo) mo.onclick = () => { u.limit += 200; render(); };
    $$('tr[data-open]', el).forEach(r => r.onclick = e => { if (e.target.closest('[data-stop]')) return; openOrder(+r.dataset.open); });
    $$('[data-pi]', el).forEach(b => b.onclick = () => printDoc('invoice', OX[b.dataset.pi]));
    $$('[data-iss]', el).forEach(b => b.onclick = async () => {
      const r = await act(() => api('POST', '/api/orders/invoice', { id: +b.dataset.iss }), 'Invoice issued');
      if (r) { await reload(); printDoc('invoice', OX[b.dataset.iss]); }
    });
    $$('[data-rem]', el).forEach(b => b.onclick = () => sendPaymentReminderWA(OX[b.dataset.rem]));
    $$('[data-pay]', el).forEach(b => b.onclick = () => paymentDlg(OX[b.dataset.pay], () => reload()));
  }
};
