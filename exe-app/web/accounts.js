'use strict';
// ====== Accounts: P&L, expenses, cash book, receivables, payables ======

// every money movement as a cash/bank entry
function cashEntries() {
  const E = [], acct = m => (m === 'cash' ? 'cash' : 'bank');
  S.orders.forEach(o => (o.payments || []).forEach(p => { if (p.method === 'cod' || !p.amount) return; E.push({ date: p.date, acct: acct(p.method), desc: `${p.amount < 0 ? t('Refund') : t('Sale')} ${o.no} - ${o.cName || ''}`, inn: p.amount > 0 ? p.amount : 0, out: p.amount < 0 ? -p.amount : 0 }); }));
  S.remits.forEach(r => E.push({ date: r.date, acct: 'bank', desc: `${t('COD remittance')} - ${(KX[r.courierId] || {}).name || ''}`, inn: r.received, out: 0 }));
  S.supPays.forEach(p => E.push({ date: p.date, acct: acct(p.method), desc: `${t('Supplier payment')} ${p.no} - ${supName(p.supplierId)}`, inn: 0, out: p.amount }));
  S.expenses.forEach(x => E.push({ date: x.date, acct: acct(x.method), desc: `${t('Expense')}: ${x.category}${x.payee ? ' - ' + x.payee : ''}`, inn: 0, out: x.amount }));
  S.ads.forEach(a => E.push({ date: a.date, acct: 'bank', desc: `${t('Ad spend')} - ${chName(a.channel)}${a.campaign ? ' / ' + a.campaign : ''}`, inn: 0, out: a.amount }));
  return E.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}
const sum_ = (a, f) => a.reduce((x, y) => x + f(y), 0);

PAGES.accounts = {
  title: 'Accounts',
  render() {
    const u = UI.acc || (UI.acc = { tab: 'pl', from: monthStart(), to: today(), cash: 'all', cat: '' });
    const tabs = [['pl', 'Profit & Loss'], ['exp', 'Expenses'], ['cash', 'Cash book'], ['rec', 'Receivables'], ['pay', 'Payables']];
    const bar = ['pl', 'exp', 'cash'].includes(u.tab) ? `<div class="bar"><label class="muted small">${t('From')} <input type="date" id="a-from" value="${u.from}"></label><label class="muted small">${t('To')} <input type="date" id="a-to" value="${u.to}"></label><button class="btn sm" data-q="month">${t('This month')}</button><button class="btn sm" data-q="30">${t('Last 30 days')}</button><button class="btn sm" data-q="year">${t('This year')}</button></div>` : '';
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>${bar}${this['tab_' + u.tab](u)}`;
  },
  tab_pl(u) {
    const os = periodOrders(u.from, u.to);
    let rev = 0, cogs = 0, com = 0, cour = 0;
    os.forEach(o => { const e = orderEconomics(o); rev += e.revenue; cogs += e.cogs; com += e.commission; cour += e.courier; });
    const ads = sum_(S.ads.filter(a => a.date >= u.from && a.date <= u.to), a => a.amount);
    const ex = S.expenses.filter(x => x.date >= u.from && x.date <= u.to), byCat = {};
    ex.forEach(x => byCat[x.category] = (byCat[x.category] || 0) + x.amount);
    const exT = sum_(ex, x => x.amount), gross = rev - cogs, net = gross - com - cour - ads - exT;
    const pct = v => rev > 0 ? (v / rev * 100).toFixed(1) + '%' : '-';
    const row = (l, v, b) => `<tr${b ? ' style="font-weight:700"' : ''}><td>${t(l)}</td><td class="num">${money(v)}</td><td class="num muted">${pct(v)}</td></tr>`;
    // monthly trend
    const mo = {}; const mk = d => d.slice(0, 7);
    os.forEach(o => { const e = orderEconomics(o), k = mk(o.date), m = mo[k] || (mo[k] = { rev: 0, cost: 0 }); m.rev += e.revenue; m.cost += e.cogs + e.commission + e.courier; });
    S.ads.filter(a => a.date >= u.from && a.date <= u.to).forEach(a => { const k = mk(a.date), m = mo[k] || (mo[k] = { rev: 0, cost: 0 }); m.cost += a.amount; });
    ex.forEach(x => { const k = mk(x.date), m = mo[k] || (mo[k] = { rev: 0, cost: 0 }); m.cost += x.amount; });
    const months = Object.entries(mo).sort((a, b) => a[0].localeCompare(b[0]));
    const mx = Math.max(1, ...months.map(([, m]) => Math.max(m.rev, m.cost)));
    return `<div class="grid gA"><div class="card kpi"><div class="l">${t('Revenue (excl. VAT)')}</div><div class="n">${money(rev)}</div></div><div class="card kpi"><div class="l">${t('Gross profit')}</div><div class="n">${money(gross)}</div><div class="d">${pct(gross)}</div></div><div class="card kpi"><div class="l">${t('Expenses')}</div><div class="n">${money(exT)}</div></div><div class="card kpi ${net < 0 ? 'bad' : 'ok'}"><div class="l">${t('Net profit')}</div><div class="n">${money(net)}</div><div class="d">${pct(net)} ${t('margin')}</div></div></div>
    <div class="grid g2 sp14"><div class="card"><h2 style="margin:0 0 8px">${t('Profit & Loss statement')}</h2><div class="tw"><table><tbody>
      ${row('Sales revenue (excl. VAT, net of returns)', rev, 1)}${row('Cost of goods sold', -cogs)}${row('Gross profit', gross, 1)}${row('Marketplace commission / fees', -com)}${row('Courier cost', -cour)}${row('Advertising', -ads)}
      <tr><td colspan="3" class="muted small" style="padding-top:10px">${t('Operating expenses')}</td></tr>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<tr><td style="padding-left:20px">${esc(c)}</td><td class="num">${money(-v)}</td><td class="num muted">${pct(v)}</td></tr>`).join('') || `<tr><td class="muted" style="padding-left:20px">${t('No expenses recorded')}</td><td></td><td></td></tr>`}
      ${row('Total expenses', -exT)}${row('Net profit', net, 1)}</tbody></table></div><div class="hint">${t('Based on order date. Supplier purchases are not expenses - they become cost of goods when sold.')}</div></div>
    <div class="card"><h2 style="margin:0 0 8px">${t('Monthly trend')}</h2>${months.length ? months.map(([k, m]) => `<div style="margin:8px 0"><div class="flex"><b>${esc(k)}</b><span class="muted small" style="margin-left:auto">${money(m.rev)} / ${money(m.cost)} → <b class="${m.rev - m.cost < 0 ? 'err-t' : ''}">${money(m.rev - m.cost)}</b></span></div><div style="height:8px;background:var(--line,#e5e7eb);border-radius:4px;overflow:hidden"><div style="height:100%;width:${m.rev / mx * 100}%;background:var(--pri,#3b5bdb)"></div></div><div style="height:8px;margin-top:3px;background:var(--line,#e5e7eb);border-radius:4px;overflow:hidden"><div style="height:100%;width:${m.cost / mx * 100}%;background:#f08c00"></div></div></div>`).join('') + `<div class="muted small">${t('Blue = revenue, orange = all costs')}</div>` : empty('No data for this period.')}</div></div>`;
  },
  tab_exp(u) {
    const cats = S.settings.expenseCats;
    const rows = S.expenses.filter(x => x.date >= u.from && x.date <= u.to && (!u.cat || x.category === u.cat)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    return `${pageBar(`<select id="x-cat"><option value="">${t('All categories')}</option>${cats.map(c => `<option ${u.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><span class="sp"></span><span class="muted">${t('Total')}: <b>${money(sum_(rows, x => x.amount))}</b></span><button class="btn pri" id="x-new">+ ${t('Add expense')}</button>`)}
    <div class="tw">${rows.length ? `<table><thead><tr><th>${t('Date')}</th><th>${t('No.')}</th><th>${t('Category')}</th><th>${t('Paid to')}</th><th>${t('Method')}</th><th>${t('Note')}</th><th class="num">${t('Amount')}</th></tr></thead><tbody>${rows.map(x => `<tr class="click" data-x="${x.id}"><td>${esc(x.date)}</td><td>${esc(x.no)}</td><td>${esc(x.category)}</td><td>${esc(x.payee || '')}</td><td>${x.method === 'bank' ? t('Bank') : t('Cash')}</td><td>${esc(x.note || x.ref || '')}</td><td class="num">${money(x.amount)}</td></tr>`).join('')}</tbody></table>` : empty('No expenses in this period.')}</div>`;
  },
  tab_cash(u) {
    const all = cashEntries(), st = S.settings;
    const open = { cash: st.openingCash || 0, bank: st.openingBank || 0 };
    all.filter(e => e.date < u.from).forEach(e => { open[e.acct] += e.inn - e.out; });
    const per = all.filter(e => e.date >= u.from && e.date <= u.to && (u.cash === 'all' || e.acct === u.cash));
    const tot = a => ({ i: sum_(all.filter(e => e.acct === a && e.date >= u.from && e.date <= u.to), e => e.inn), o: sum_(all.filter(e => e.acct === a && e.date >= u.from && e.date <= u.to), e => e.out) });
    const c = tot('cash'), b = tot('bank');
    let run = u.cash === 'all' ? open.cash + open.bank : open[u.cash];
    return `<div class="grid g2"><div class="card"><div class="muted small">${t('Cash in hand')}</div><b style="font-size:22px">${money(open.cash + c.i - c.o)}</b><div class="muted small">${t('Opening')} ${money(open.cash)} · +${money(c.i)} · −${money(c.o)}</div></div><div class="card"><div class="muted small">${t('Bank')}</div><b style="font-size:22px">${money(open.bank + b.i - b.o)}</b><div class="muted small">${t('Opening')} ${money(open.bank)} · +${money(b.i)} · −${money(b.o)}</div></div></div>
    ${pageBar(`<select id="c-acct"><option value="all" ${u.cash === 'all' ? 'selected' : ''}>${t('Cash + Bank')}</option><option value="cash" ${u.cash === 'cash' ? 'selected' : ''}>${t('Cash only')}</option><option value="bank" ${u.cash === 'bank' ? 'selected' : ''}>${t('Bank only')}</option></select><span class="muted small">${t('Cash-method payments go to Cash; card / bank / online / COD remittances go to Bank. Set opening balances in Settings.')}</span>`)}
    <div class="tw"><table><thead><tr><th>${t('Date')}</th><th>${t('Account')}</th><th>${t('Description')}</th><th class="num">${t('In')}</th><th class="num">${t('Out')}</th><th class="num">${t('Balance')}</th></tr></thead><tbody><tr class="muted"><td colspan="5">${t('Opening balance')}</td><td class="num">${money(run)}</td></tr>${per.map(e => { run += e.inn - e.out; return `<tr><td>${esc(e.date)}</td><td>${e.acct === 'cash' ? t('Cash') : t('Bank')}</td><td>${esc(e.desc)}</td><td class="num">${e.inn ? money(e.inn) : ''}</td><td class="num">${e.out ? money(e.out) : ''}</td><td class="num">${money(run)}</td></tr>`; }).join('')}</tbody></table></div>`;
  },
  tab_rec() {
    const td = today(), by = {};
    S.orders.forEach(o => { if (o.cancelled || o.status === 'returned' || o.payMethod === 'cod' || o.codAmount > 0) return; const bal = orderBal(o); if (bal < 0.005) return; const k = o.customerId || o.cName; const x = by[k] || (by[k] = { name: o.cName || (CX[o.customerId] || {}).name, phone: o.cPhone, aging: [0, 0, 0, 0], total: 0, orders: [] }); const d = daysBetween(o.date, td); x.aging[d <= 7 ? 0 : d <= 30 ? 1 : d <= 60 ? 2 : 3] += bal; x.total += bal; x.orders.push(o.no); });
    const rows = Object.values(by).sort((a, b) => b.total - a.total);
    const cod = {}; S.orders.forEach(o => { if (o.codStatus === 'pending' && !o.cancelled && (o.status === 'delivered' || o.status === 'shipped')) { const x = cod[o.courierId] || (cod[o.courierId] = { n: 0, amt: 0, old: 0 }); x.n++; x.amt += o.codAmount; if (daysBetween(o.date, td) > 14) x.old += o.codAmount; } });
    return `<div class="card"><h2 style="margin:0 0 8px">${t('Customer credit / unpaid balances')}</h2><div class="tw">${rows.length ? `<table><thead><tr><th>${t('Customer')}</th><th>${t('Orders')}</th><th class="num">0-7 ${t('days')}</th><th class="num">8-30</th><th class="num">31-60</th><th class="num">60+</th><th class="num">${t('Total')}</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td class="small">${esc(r.orders.join(', '))}</td>${r.aging.map(a => `<td class="num">${a ? money(a) : ''}</td>`).join('')}<td class="num"><b>${money(r.total)}</b></td><td>${r.phone ? `<a class="link" target="_blank" href="${esc(waLink(r.phone, `${t('Hello')}, ${t('your balance with')} ${S.settings.businessName} ${t('is')} ${money(r.total)}. ${t('Please settle soon. Thank you.')}`))}">${t('Remind')}</a>` : ''}</td></tr>`).join('')}<tr style="font-weight:700"><td colspan="6">${t('Total')}</td><td class="num">${money(sum_(rows, r => r.total))}</td><td></td></tr></tbody></table>` : empty('No unpaid customer balances.')}</div></div>
    <div class="card sp14"><h2 style="margin:0 0 8px">${t('COD held by couriers (not yet remitted)')}</h2><div class="tw">${Object.keys(cod).length ? `<table><thead><tr><th>${t('Courier')}</th><th class="num">${t('Orders')}</th><th class="num">${t('Amount')}</th><th class="num">${t('Older than 14 days')}</th></tr></thead><tbody>${Object.entries(cod).map(([k, x]) => `<tr><td>${esc((KX[k] || {}).name || t('No courier'))}</td><td class="num">${x.n}</td><td class="num">${money(x.amt)}</td><td class="num ${x.old ? 'err-t' : ''}">${money(x.old)}</td></tr>`).join('')}<tr style="font-weight:700"><td>${t('Total')}</td><td class="num">${sum_(Object.values(cod), x => x.n)}</td><td class="num">${money(sum_(Object.values(cod), x => x.amt))}</td><td class="num">${money(sum_(Object.values(cod), x => x.old))}</td></tr></tbody></table>` : empty('No COD waiting to be remitted.')}</div></div>`;
  },
  tab_pay() {
    const bl = supBalances().filter(x => Math.abs(x.balance) > 0.004).sort((a, b) => b.balance - a.balance);
    return `<div class="card"><h2 style="margin:0 0 8px">${t('Supplier payables')}</h2><div class="tw">${bl.length ? `<table><thead><tr><th>${t('Supplier')}</th><th class="num">${t('Not due')}</th><th class="num">1-30 ${t('days')}</th><th class="num">31-60</th><th class="num">60+</th><th class="num">${t('Balance')}</th><th></th></tr></thead><tbody>${bl.map(x => `<tr><td><b>${esc(x.s.name)}</b></td>${x.aging.map(a => `<td class="num">${a ? money(a) : ''}</td>`).join('')}<td class="num"><b>${money(x.balance)}</b></td><td class="num"><button class="link" data-pp="${x.s.id}">${t('Pay')}</button></td></tr>`).join('')}<tr style="font-weight:700"><td>${t('Total')}</td>${[0, 1, 2, 3].map(i => `<td class="num">${money(sum_(bl, x => x.aging[i]))}</td>`).join('')}<td class="num">${money(sum_(bl, x => x.balance))}</td><td></td></tr></tbody></table>` : empty('Nothing owed to suppliers.')}</div></div>`;
  },
  mount(el) {
    const u = UI.acc;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    const f = $('#a-from'), tt = $('#a-to'); if (f) f.onchange = () => { u.from = f.value || u.from; render(); }; if (tt) tt.onchange = () => { u.to = tt.value || u.to; render(); };
    $$('[data-q]', el).forEach(b => b.onclick = () => { const q = b.dataset.q; u.to = today(); u.from = q === 'month' ? monthStart() : q === 'year' ? today().slice(0, 4) + '-01-01' : addDays(today(), -29); render(); });
    const xc = $('#x-cat'); if (xc) xc.onchange = () => { u.cat = xc.value; render(); };
    const ca = $('#c-acct'); if (ca) ca.onchange = () => { u.cash = ca.value; render(); };
    const xn = $('#x-new'); if (xn) xn.onclick = () => expenseDlg();
    $$('[data-x]', el).forEach(r => r.onclick = () => expenseDlg(+r.dataset.x));
    $$('[data-pp]', el).forEach(b => b.onclick = () => payDlg(+b.dataset.pp));
  }
};

function expenseDlg(id) {
  const x = id ? S.expenses.find(e => e.id === id) : { date: today(), method: 'cash', category: '' };
  const m = modal({
    title: id ? `${t('Expense')} ${esc(x.no)}` : t('Add expense'), size: 'mid',
    body: `<div class="row">${fld('Date', `<input type="date" name="date" value="${esc(x.date)}">`)}${fld('Category *', `<select name="category">${opts(S.settings.expenseCats.map(c => [c, c]), x.category, t('- choose -'))}</select>`)}</div><div class="row">${fld('Amount *', `<input name="amount" type="number" step="0.01" min="0" value="${x.amount || ''}">`)}${fld('Paid from', `<select name="method"><option value="cash" ${x.method !== 'bank' ? 'selected' : ''}>${t('Cash')}</option><option value="bank" ${x.method === 'bank' ? 'selected' : ''}>${t('Bank')}</option></select>`)}</div>${fld('Paid to', `<input name="payee" value="${esc(x.payee || '')}">`)}${fld('Reference / bill no.', `<input name="ref" value="${esc(x.ref || '')}">`)}${fld('Note', `<input name="note" value="${esc(x.note || '')}">`)}<div class="err-t" id="e"></div>`,
    foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const f = fv(m.el); f.id = id || 0; f.amount = num(f.amount); try { await api('POST', '/api/expenses', f); m.close(); await reload(); toast(t('Expense saved')); } catch (e) { m.q('#e').textContent = e.message; } };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this expense?'))) { const r = await act(() => api('POST', '/api/expenses', { id, delete: true })); if (r) { m.close(); reload(); } } };
}
