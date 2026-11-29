'use strict';
// ====== Stock page: levels, movements, stock take, locations, barcode labels ======
PAGES.stock = {
  title: 'Stock',
  render() {
    const u = UI.stock || (UI.stock = { tab: 'levels', loc: '', low: false, q: '', mq: '', mt: '' });
    const tabs = [['levels', 'Stock levels']];
    if (S.me.role !== 'sales') tabs.push(['moves', 'Movements']);
    if (can('stock')) tabs.push(['takes', 'Stock take'], ['locations', 'Locations']);
    if (!tabs.find(x => x[0] === u.tab)) u.tab = 'levels';
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div>${this['tab_' + u.tab](u)}`;
  },
  tab_levels(u) {
    const q = u.q.trim().toLowerCase(), rows = [], sc = seeCost(), st = can('stock');
    for (const p of S.products) {
      if (!p.active || p.kind !== 'physical') continue;
      for (const v of p.variants) {
        if (q && !`${p.name} ${v.attrs} ${v.sku} ${v.barcode}`.toLowerCase().includes(q)) continue;
        const tt = p.isBundle ? availTotal(v.id) : stockTotal(v.id), low = !p.isBundle && v.reorder > 0 && tt <= v.reorder;
        if (u.low && !low) continue;
        rows.push({ p, v, tt, low });
      }
    }
    rows.sort((a, b) => a.p.name.localeCompare(b.p.name) || a.v.attrs.localeCompare(b.v.attrs));
    const val = rows.filter(r => !r.p.isBundle).reduce((a, r) => a + r.tt * r.v.cost, 0), retail = rows.filter(r => !r.p.isBundle).reduce((a, r) => a + r.tt * r.v.price, 0);
    const cols = u.loc ? S.locations.filter(l => l.id === +u.loc) : S.locations;
    return `${pageBar(`<input id="s-q" placeholder="${esc(t('Search item, SKU, barcode...'))}" value="${esc(u.q)}" style="min-width:240px"><select id="s-loc"><option value="">${t('All locations')}</option>${locOpts(u.loc)}</select><label class="chk"><input type="checkbox" id="s-low" ${u.low ? 'checked' : ''}> ${t('Low stock only')}</label><span class="sp"></span>
      ${st ? `<button class="btn" id="s-lab">${t('Print barcode labels')}</button>` : ''}${can('buy') ? `<button class="btn pri" id="s-in">+ ${t('Receive stock (GRN)')}</button>` : ''}`)}
    <div class="tw">${rows.length ? `<table><thead><tr><th>${t('Item')}</th><th>SKU</th>${cols.map(l => `<th class="num">${esc(l.name)}</th>`).join('')}<th class="num">${t('Total')}</th><th class="num">${t('Reorder at')}</th>${sc ? `<th class="num">${t('Value (cost)')}</th>` : ''}${st ? '<th></th>' : ''}</tr></thead><tbody>
    ${rows.map(r => `<tr><td>${esc(r.p.name)} <span class="muted">${esc(r.v.attrs)}</span> ${r.p.isBundle ? '<span class="tag">bundle</span>' : ''}</td><td class="muted small">${esc(r.v.sku)}</td>${cols.map(l => `<td class="num">${r.p.isBundle ? availableAt(r.v.id, l.id) : stockAt(r.v.id, l.id)}</td>`).join('')}<td class="num"><span class="badge ${r.tt <= 0 ? 'b-bad' : r.low ? 'b-warn' : 'b-ok'}">${r.tt}</span></td><td class="num">${r.p.isBundle ? '-' : r.v.reorder || '-'}</td>${sc ? `<td class="num">${r.p.isBundle ? '-' : money(r.tt * r.v.cost)}</td>` : ''}${st ? `<td class="num">${r.p.isBundle ? '' : `<button class="link" data-adj="${r.v.id}">${t('Adjust')}</button> · <button class="link" data-tr="${r.v.id}">${t('Transfer')}</button>`}</td>` : ''}</tr>`).join('')}</tbody></table>` : empty('Nothing to show.')}</div>
    ${sc ? `<div class="sp14 muted">${t('Stock value')}: ${t('cost')} <b>${money(val)}</b> · ${t('retail')} <b>${money(retail)}</b></div>` : ''}`;
  },
  tab_moves(u) {
    const q = u.mq.trim().toLowerCase();
    const rows = S.moves.slice().reverse().filter(m => (!u.mt || m.type === u.mt) && (!q || `${vName(m.variantId)} ${(VX[m.variantId] || { v: {} }).v.sku} ${m.ref} ${m.note}`.toLowerCase().includes(q))).slice(0, 300);
    return `${pageBar(`<input id="m-q" placeholder="${esc(t('Search...'))}" value="${esc(u.mq)}"><select id="m-t"><option value="">${t('All types')}</option>${['in', 'sale', 'return', 'cancel', 'edit', 'adjust', 'transfer', 'void', 'preturn'].map(x => `<option ${u.mt === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="muted small">${t('Showing the latest 300 of the last 800 movements')}</span>`)}
    <div class="tw"><table><thead><tr><th>${t('Time')}</th><th>${t('Type')}</th><th>${t('Item')}</th><th>${t('Location')}</th><th class="num">${t('Qty')}</th><th>${t('Reference')}</th><th>${t('Note')}</th><th>${t('By')}</th></tr></thead><tbody>${rows.map(m => `<tr><td>${esc(m.at)}</td><td><span class="badge">${esc(m.type)}</span></td><td>${esc(vName(m.variantId))}</td><td>${esc((LX[m.locId] || {}).name || '')}</td><td class="num"><b class="${m.qty < 0 ? 'err-t' : ''}">${m.qty > 0 ? '+' : ''}${m.qty}</b></td><td>${esc(m.ref)}</td><td>${esc(m.note)}</td><td>${esc(m.by)}</td></tr>`).join('')}</tbody></table></div>`;
  },
  tab_takes() {
    const list = S.takes.slice().sort((a, b) => b.id - a.id);
    return `${pageBar(`<button class="btn pri" id="t-new">+ ${t('New stock take')}</button><span class="muted small">${t('Count the real stock on the shelf, then post the differences as adjustments.')}</span>`)}
    <div class="tw">${list.length ? `<table><thead><tr><th>${t('No.')}</th><th>${t('Date')}</th><th>${t('Location')}</th><th class="num">${t('Counted')}</th><th class="num">${t('Differences')}</th><th>${t('Status')}</th></tr></thead><tbody>${list.map(x => { const done = x.lines.filter(l => l.done), diff = done.filter(l => l.counted !== l.system).length; return `<tr class="click" data-take="${x.id}"><td><b>${esc(x.no)}</b></td><td>${esc(x.date)}</td><td>${esc((LX[x.locId] || {}).name || '')}</td><td class="num">${done.length} / ${x.lines.length}</td><td class="num">${diff}</td><td>${x.status === 'open' ? `<span class="badge b-warn">${t('Open')}</span>` : `<span class="badge b-ok">${t('Posted')}</span>`}</td></tr>`; }).join('')}</tbody></table>` : empty('No stock takes yet.')}</div>`;
  },
  tab_locations() {
    return `${pageBar(`<button class="btn pri" id="loc-new">+ ${t('New location')}</button>`)}<div class="tw"><table><thead><tr><th>${t('Name')}</th><th>${t('Type')}</th><th class="num">${t('Units in stock')}</th></tr></thead><tbody>${S.locations.map(l => `<tr class="click" data-loc="${l.id}"><td><b>${esc(l.name)}</b></td><td>${l.type === 'shop' ? t('Shop') : t('Warehouse')}</td><td class="num">${Object.entries(S.stock).filter(([k]) => k.endsWith(':' + l.id)).reduce((a, [, v]) => a + v, 0)}</td></tr>`).join('')}</tbody></table></div>`;
  },
  mount(el) {
    const u = UI.stock;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    const keep = (id, fn) => { const i = $(id); if (!i) return; i.oninput = () => { fn(i.value); const p = i.selectionStart; render(); const n = $(id); n.focus(); n.setSelectionRange(p, p); }; };
    keep('#s-q', v => u.q = v); keep('#m-q', v => u.mq = v);
    const sl = $('#s-loc'); if (sl) sl.onchange = e => { u.loc = e.target.value; render(); };
    const lw = $('#s-low'); if (lw) lw.onchange = e => { u.low = e.target.checked; render(); };
    const mt = $('#m-t'); if (mt) mt.onchange = e => { u.mt = e.target.value; render(); };
    const si = $('#s-in'); if (si) si.onclick = () => receiveDlg();
    const sb = $('#s-lab'); if (sb) sb.onclick = labelsDlg;
    $$('[data-adj]', el).forEach(b => b.onclick = () => adjustDlg(+b.dataset.adj));
    $$('[data-tr]', el).forEach(b => b.onclick = () => transferDlg(+b.dataset.tr));
    const ln = $('#loc-new'); if (ln) ln.onclick = () => locationDlg();
    $$('[data-loc]', el).forEach(r => r.onclick = () => locationDlg(+r.dataset.loc));
    const tn = $('#t-new'); if (tn) tn.onclick = newTakeDlg;
    $$('[data-take]', el).forEach(r => r.onclick = () => takeDlg(+r.dataset.take));
  }
};

function newTakeDlg() {
  const m = modal({ title: t('New stock take'), body: `${fld('Location to count', `<select name="loc">${locOpts()}</select>`)}${fld('Note', '<input name="note" placeholder="e.g. Monthly count">')}<div class="hint">${t('A count sheet with every active physical item is created. Enter what you really find on the shelf.')}</div><div class="err-t" id="e"></div>`, foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Start counting')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { try { const r = await api('POST', '/api/takes', { locId: +m.q('[name=loc]').value, note: m.q('[name=note]').value }); m.close(); await reload(); takeDlg(r.id); } catch (e) { m.q('#e').textContent = e.message; } };
}

function takeDlg(id) {
  const tk = S.takes.find(x => x.id === id); if (!tk) return;
  const open = tk.status === 'open';
  const lines = tk.lines.map(l => ({ ...l }));
  const m = modal({
    title: `${esc(tk.no)} - ${esc((LX[tk.locId] || {}).name || '')} ${open ? '' : '(' + t('Posted') + ' ' + esc(tk.posted) + ')'}`, size: 'wide',
    body: `<div class="bar"><input id="tq" placeholder="${esc(t('Search item or SKU...'))}" style="min-width:240px"><label class="chk"><input type="checkbox" id="tdiff"> ${t('Show differences only')}</label><span class="sp"></span><span id="tsum" class="muted"></span></div>
    <div class="tw" style="max-height:60vh"><table><thead><tr><th>${t('Item')}</th><th>SKU</th><th class="num">${t('System')}</th><th class="num">${t('Counted')}</th><th class="num">${t('Difference')}</th></tr></thead><tbody>${lines.map((l, i) => `<tr data-i="${i}"><td>${esc(vName(l.variantId))}</td><td class="muted small">${esc((VX[l.variantId] || { v: {} }).v.sku || '')}</td><td class="num">${l.system}</td><td class="num">${open ? `<input class="qty" type="number" min="0" step="1" data-c="${i}" value="${l.done ? l.counted : ''}" placeholder="-">` : (l.done ? l.counted : '-')}</td><td class="num" data-d="${i}"></td></tr>`).join('')}</tbody></table></div><div class="err-t" id="e"></div>`,
    foot: `${open ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button><button class="btn" data-same>${t('Set all uncounted = system')}</button><button class="btn" data-save>${t('Save progress')}</button><button class="btn pri" data-post>${t('Post adjustments')}</button>` : ''}<button class="btn" data-c>${t('Close')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  const draw = () => {
    let done = 0, diffs = 0;
    lines.forEach((l, i) => { const c = m.q(`[data-d="${i}"]`); if (l.done) { done++; const d = l.counted - l.system; if (d) diffs++; c.innerHTML = d ? `<b class="${d < 0 ? 'err-t' : ''}">${d > 0 ? '+' : ''}${d}</b>` : '<span class="muted">0</span>'; } else c.textContent = ''; });
    m.q('#tsum').textContent = `${done} / ${lines.length} ${t('counted')} · ${diffs} ${t('differences')}`;
    filter();
  };
  const filter = () => {
    const q = m.q('#tq').value.trim().toLowerCase(), df = m.q('#tdiff').checked;
    lines.forEach((l, i) => { const row = m.q(`tr[data-i="${i}"]`); const txt = (vName(l.variantId) + ' ' + ((VX[l.variantId] || { v: {} }).v.sku || '')).toLowerCase(); row.style.display = (!q || txt.includes(q)) && (!df || (l.done && l.counted !== l.system)) ? '' : 'none'; });
  };
  m.q('#tq').oninput = filter; m.q('#tdiff').onchange = filter;
  if (open) {
    $$('[data-c]', m.el).forEach(inp => inp.oninput = () => { const l = lines[+inp.dataset.c]; if (inp.value === '') { l.done = false; l.counted = 0; } else { l.done = true; l.counted = Math.max(0, Math.floor(num(inp.value))); } draw(); });
    m.q('[data-same]').onclick = () => { lines.forEach((l, i) => { if (!l.done) { l.done = true; l.counted = l.system; m.q(`[data-c="${i}"]`).value = l.system; } }); draw(); };
    const save = async () => { await api('POST', '/api/takes/save', { id, lines: lines.map(l => ({ variantId: l.variantId, counted: l.counted, done: l.done })) }); };
    m.q('[data-save]').onclick = async () => { const r = await act(save, 'Saved'); if (r) reload(); };
    m.q('[data-post]').onclick = async () => {
      const unc = lines.filter(l => !l.done).length, dif = lines.filter(l => l.done && l.counted !== l.system).length;
      if (!(await confirmBox(`${dif} ${t('items will be adjusted.')}${unc ? '\n' + unc + ' ' + t('uncounted items stay unchanged.') : ''}\n\n${t('Post the differences to stock now?')}`, t('Post')))) return;
      try { await save(); await api('POST', '/api/takes/post', { id }); m.close(); await reload(); toast(t('Stock take posted')); } catch (e) { m.q('#e').textContent = e.message; }
    };
    m.q('[data-del]').onclick = async () => { if (await confirmBox(t('Delete this stock take?'))) { const r = await act(() => api('POST', '/api/takes/delete', { id })); if (r) { m.close(); reload(); } } };
  }
  draw();
}

// ====== barcode labels ======
function labelsDlg() {
  const items = [];
  for (const p of S.products) if (p.active && p.kind === 'physical') for (const v of p.variants) items.push({ p, v, n: 0 });
  const m = modal({
    title: t('Print barcode labels'), size: 'mid',
    body: `<div class="row">${fld('Label size', `<select name="size"><option value="50x30">50 x 30 mm</option><option value="38x25">38 x 25 mm</option><option value="70x40">70 x 40 mm</option></select>`)}<label class="chk"><input type="checkbox" name="price" checked> ${t('Show price')}</label><label class="chk"><input type="checkbox" name="biz"> ${t('Show business name')}</label></div>
    <div class="hint">${t('Barcode = the item barcode, or SKU when no barcode is set. Enter how many labels you need for each item.')}</div>
    <input id="lq" placeholder="${esc(t('Search item or SKU...'))}" style="width:100%;margin-bottom:8px"><div class="tw" style="max-height:48vh"><table><tbody>${items.map((x, i) => `<tr data-i="${i}"><td>${esc(x.p.name)} <span class="muted">${esc(x.v.attrs)}</span><div class="muted small">${esc(x.v.barcode || x.v.sku)}</div></td><td class="num">${money(x.v.price)}</td><td style="width:90px"><input class="qty" type="number" min="0" step="1" data-n="${i}" placeholder="0"></td></tr>`).join('')}</tbody></table></div>`,
    foot: `<button class="btn" data-c>${t('Close')}</button><button class="btn pri" data-ok>${t('Print')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('#lq').oninput = e => { const q = e.target.value.trim().toLowerCase(); items.forEach((x, i) => { m.q(`tr[data-i="${i}"]`).style.display = !q || `${x.p.name} ${x.v.attrs} ${x.v.sku} ${x.v.barcode}`.toLowerCase().includes(q) ? '' : 'none'; }); };
  $$('[data-n]', m.el).forEach(i => i.oninput = () => { items[+i.dataset.n].n = Math.max(0, Math.floor(num(i.value))); });
  m.q('[data-ok]').onclick = () => {
    const [w, h] = m.q('[name=size]').value.split('x').map(Number), showP = m.q('[name=price]').checked, showB = m.q('[name=biz]').checked;
    const out = [];
    items.forEach(x => { for (let k = 0; k < x.n; k++) out.push(`<div class="bl">${showB ? `<div class="bz">${esc(S.settings.businessName)}</div>` : ''}<div class="nm">${esc(x.p.name)}${x.v.attrs ? ' - ' + esc(x.v.attrs) : ''}</div>${showP ? `<div class="pr2">${esc(money(x.v.price))}</div>` : ''}${barcodeSVG(x.v.barcode || x.v.sku, h >= 40 ? 40 : 26)}<div class="cd">${esc(x.v.barcode || x.v.sku)}</div></div>`); });
    if (!out.length) { toast(t('Enter a quantity for at least one item'), true); return; }
    printHTML('Labels', `@page{size:${w}mm ${h}mm;margin:0}body{margin:0}.bl{width:${w}mm;height:${h}mm;padding:1.5mm 2mm;overflow:hidden;page-break-after:always;display:flex;flex-direction:column;justify-content:center;gap:.6mm}.nm{font-size:${h >= 40 ? 11 : 8.5}px;font-weight:700;line-height:1.1;max-height:2.4em;overflow:hidden}.pr2{font-size:${h >= 40 ? 14 : 10}px;font-weight:800}.bz{font-size:7px;color:#444}.cd{font-size:7.5px;text-align:center;letter-spacing:1px}`, out.join(''));
  };
}
