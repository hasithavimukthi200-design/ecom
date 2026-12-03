'use strict';
// ====== Products ======
const prodStock = p => p.isBundle ? Math.min(...p.variants.map(v => availTotal(v.id))) : p.kind === 'physical' ? p.variants.reduce((a, v) => a + stockTotal(v.id), 0) : null;

PAGES.products = {
  title: 'Products',
  render() {
    const u = UI.products || (UI.products = { q: '', cat: '', kind: '', show: 'active' });
    const cats = [...new Set(S.products.map(p => p.category).filter(Boolean))].sort();
    const q = u.q.trim().toLowerCase();
    const list = S.products.filter(p => {
      if (u.show === 'active' && !p.active) return false;
      if (u.show === 'inactive' && p.active) return false;
      if (u.cat && p.category !== u.cat) return false;
      if (u.kind && p.kind !== u.kind) return false;
      if (q && !(`${p.name} ${p.category} ${p.variants.map(v => v.sku + ' ' + v.attrs + ' ' + v.barcode).join(' ')}`.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
    const adm = can('stock'), sc = seeCost();
    return `${pageBar(`${adm ? `<button class="btn pri" id="p-new">+ ${t('New product')}</button><button class="btn" id="p-imp">📥 ${t('Import from Excel / CSV')}</button>` : ''}<span class="sp"></span>
      <select id="p-cat"><option value="">${t('All categories')}</option>${cats.map(c => `<option ${u.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="p-kind"><option value="">${t('All types')}</option>${[['physical', 'Physical'], ['digital', 'Digital'], ['service', 'Service']].map(([k, l]) => `<option value="${k}" ${u.kind === k ? 'selected' : ''}>${t(l)}</option>`).join('')}</select>
      <select id="p-show">${[['active', 'Active'], ['inactive', 'Inactive'], ['all', 'All']].map(([k, l]) => `<option value="${k}" ${u.show === k ? 'selected' : ''}>${t(l)}</option>`).join('')}</select>
      <input id="p-q" placeholder="${esc(t('Search name, SKU, barcode...'))}" value="${esc(u.q)}" style="min-width:240px">`)}
    <div class="tw">${list.length ? `<table><thead><tr><th>${t('Product')}</th><th>${t('Category')}</th><th>${t('Type')}</th><th>${t('Variants / SKU')}</th><th class="num">${t('Price')}</th>${sc ? `<th class="num">${t('Cost')}</th>` : ''}<th class="num">${t('Stock')}</th><th>${t('Warranty')}</th></tr></thead><tbody>
    ${list.map(p => { const ps = p.variants.map(v => v.price), mn = Math.min(...ps), mx = Math.max(...ps), st = prodStock(p), cs = p.variants.map(v => v.cost); const hasLink = !!(p.digitalLink || p.variants.some(v => v.digitalLink)); const thumb = p.image ? `<img class="prod-ico" src="${esc(p.image)}" alt="">` : `<span class="prod-ico">${p.kind === 'digital' ? '⚡' : p.kind === 'service' ? '🛠' : '📦'}</span>`; return `<tr class="click" data-id="${p.id}"><td><div class="flex" style="gap:8px">${thumb}<div><b>${esc(p.name)}</b>${p.isBundle ? ' <span class="tag">bundle</span>' : ''}${p.kind === 'digital' && hasLink ? ' <span class="badge b-new">⚡ Link</span>' : ''}${p.active ? '' : ' <span class="badge b-bad">inactive</span>'}</div></div></td><td>${esc(p.category)}</td><td>${t({ physical: 'Physical', digital: 'Digital', service: 'Service' }[p.kind])}</td><td>${p.variants.length > 1 ? p.variants.length + ' ' + t('variants') : esc(p.variants[0].sku)}<div class="muted small">${esc(p.variants.slice(0, 3).map(v => v.attrs).filter(Boolean).join(', '))}${p.variants.length > 3 ? '…' : ''}</div></td><td class="num">${mn === mx ? money(mn) : money(mn) + ' - ' + money(mx)}</td>${sc ? `<td class="num">${money(Math.min(...cs))}${Math.min(...cs) !== Math.max(...cs) ? '+' : ''}</td>` : ''}<td class="num">${st === null ? '-' : `<span class="badge ${st <= 0 ? 'b-bad' : 'b-ok'}">${st}</span>`}</td><td>${p.warrantyMonths ? p.warrantyMonths + ' ' + t('months') : '-'}</td></tr>`; }).join('')}</tbody></table>` : empty('No products yet.')}</div>`;
  },
  mount(el) {
    const u = UI.products, rr = () => render();
    const n = $('#p-new'); if (n) n.onclick = () => productForm();
    const imp = $('#p-imp'); if (imp) imp.onclick = () => importProductsDlg();
    const q = $('#p-q'); q.oninput = () => { u.q = q.value; const p = q.selectionStart; rr(); const x = $('#p-q'); x.focus(); x.setSelectionRange(p, p); };
    $('#p-cat').onchange = e => { u.cat = e.target.value; rr(); }; $('#p-kind').onchange = e => { u.kind = e.target.value; rr(); }; $('#p-show').onchange = e => { u.show = e.target.value; rr(); };
    $$('tr[data-id]', el).forEach(r => r.onclick = () => productForm(+r.dataset.id));
  }
};

function productForm(id, onSaved) {
  const adm = can('stock'), ex = id ? S.products.find(p => p.id === id) : null;
  const p = ex ? JSON.parse(JSON.stringify(ex)) : { id: 0, name: '', category: '', kind: 'physical', unit: '', warrantyMonths: S.settings.warrantyMonths || 0, active: true, isBundle: false, bundle: [], image: '', digitalLink: '', digitalNote: '', variants: [{ id: 0, sku: '', barcode: '', attrs: '', price: 0, cost: 0, reorder: 0, digitalLink: '' }], notes: '' };
  const cats = [...new Set(S.products.map(x => x.category).filter(Boolean))];
  const ro = adm ? '' : 'disabled';
  const m = modal({
    title: ex ? esc(p.name) : t('New product'), size: 'mid',
    body: `<div class="row">${fld('Product name', `<input name="name" value="${esc(p.name)}" ${ro}>`)}${fld('Category', `<input name="category" list="catl" value="${esc(p.category)}" ${ro}><datalist id="catl">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`)}</div>
    <div class="row">${fld('Type', `<select name="kind" ${ro}>${[['physical', 'Physical'], ['digital', 'Digital'], ['service', 'Service']].map(([k, l]) => `<option value="${k}" ${p.kind === k ? 'selected' : ''}>${t(l)}</option>`).join('')}</select>`)}${fld('Warranty (months)', `<input name="warrantyMonths" type="number" min="0" step="1" value="${p.warrantyMonths}" ${ro}>`)}</div>
    <div class="fld"><label>${t('Product image')}</label><div class="flex wrap" id="imgbox">${p.image ? `<img id="imgprev" src="${esc(p.image)}" style="height:56px;width:56px;object-fit:cover;border-radius:8px;border:1px solid var(--line)">` : '<span class="muted small" id="imgprev">' + t('No image') + '</span>'}${adm ? `<input type="file" id="pimg" accept="image/*" style="width:auto"><button type="button" class="link" id="pimg-x">${t('Remove')}</button>` : ''}</div></div>
    <div class="flex wrap"><label class="chk"><input type="checkbox" name="active" ${p.active ? 'checked' : ''} ${ro}> ${t('Active (can be sold)')}</label><label class="chk"><input type="checkbox" name="isBundle" ${p.isBundle ? 'checked' : ''} ${ro}> ${t('Bundle / combo pack (made of other items)')}</label></div>
    <div id="digibox"></div>
    <div id="bund"></div>
    <h2 class="sp14" id="vh"></h2><div id="vars"></div>${adm ? `<button class="btn sm sp8" id="addv">+ ${t('Add variant')}</button>` : ''}
    ${fld('Notes', `<textarea name="notes" rows="2" ${ro}>${esc(p.notes)}</textarea>`)}<div class="err-t" id="perr"></div>`,
    foot: `${ex && adm ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Close')}</button>${adm ? `<button class="btn pri" data-ok>${t('Save')}</button>` : ''}`
  });
  m.q('[data-c]').onclick = m.close;
  const pimg = m.q('#pimg');
  if (pimg) pimg.onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      p.image = await compressImage(f, 340);
      const pv = m.q('#imgprev');
      if (pv) { const img = document.createElement('img'); img.id = 'imgprev'; img.src = p.image; img.style.cssText = 'height:56px;width:56px;object-fit:cover;border-radius:8px;border:1px solid var(--line)'; pv.replaceWith(img); }
    } catch (err) { toast(err.message, true); }
  };
  const pimx = m.q('#pimg-x');
  if (pimx) pimx.onclick = () => {
    p.image = '';
    const pv = m.q('#imgprev'); if (pv) { const sp = document.createElement('span'); sp.id = 'imgprev'; sp.className = 'muted small'; sp.textContent = t('No image'); pv.replaceWith(sp); }
    if (pimg) pimg.value = '';
  };
  const hdr = () => { const v = fv(m.el); p.name = v.name; p.category = v.category; p.kind = v.kind; p.warrantyMonths = Math.max(0, Math.floor(num(v.warrantyMonths))); p.active = v.active; p.isBundle = v.isBundle; if (v.digitalLink !== undefined) p.digitalLink = v.digitalLink; if (v.digitalNote !== undefined) p.digitalNote = v.digitalNote; p.notes = v.notes; };
  function drawDigital() {
    const db = m.q('#digibox');
    if (p.kind !== 'digital' && p.kind !== 'service') { db.innerHTML = ''; return; }
    db.innerHTML = `<div class="digital-box">
      <div class="lbl" style="color:var(--info);margin-bottom:6px">⚡ ${t('Digital Product Access / Download Link (Sent via WhatsApp)')}</div>
      ${fld('Download / Access Link (URL)', `<input name="digitalLink" placeholder="https://drive.google.com/... or website link" value="${esc(p.digitalLink || '')}" ${ro}>`)}
      ${fld('Access Note / Password / Instructions (optional)', `<input name="digitalNote" placeholder="${esc(t('e.g. Password / License info'))}" value="${esc(p.digitalNote || '')}" ${ro}>`)}
      <div class="hint" style="margin:0">${t('Digital orders skip courier shipping and deliver this link directly to customer via WhatsApp.')}</div>
    </div>`;
  }
  function drawVars() {
    const phys = p.kind === 'physical' && !p.isBundle, dig = p.kind === 'digital';
    m.q('#vh').textContent = p.isBundle ? t('Bundle price') : t('Variants (size / colour / model)');
    m.q('#vars').innerHTML = `<div class="tw"><table><thead><tr>${p.isBundle ? '' : `<th>${t('Variant')}</th>`}<th>SKU</th><th>${t('Barcode')}</th><th>${t('Price')}</th><th>${t('Cost')}${p.isBundle ? ' (auto)' : ''}</th>${phys ? `<th>${t('Reorder at')}</th>` : ''}${dig ? `<th>${t('Variant Link (optional)')}</th>` : ''}<th></th></tr></thead><tbody>${p.variants.map((v, i) => `<tr>${p.isBundle ? '' : `<td><input data-k="attrs" data-i="${i}" value="${esc(v.attrs)}" placeholder="e.g. Red / M" ${ro} style="width:130px"></td>`}<td><input data-k="sku" data-i="${i}" value="${esc(v.sku)}" placeholder="auto" ${ro} style="width:110px"></td><td><input data-k="barcode" data-i="${i}" value="${esc(v.barcode)}" ${ro} style="width:110px"></td><td><input data-k="price" data-i="${i}" type="number" min="0" step="0.01" value="${v.price}" ${ro} style="width:100px"></td><td><input data-k="cost" data-i="${i}" type="number" min="0" step="0.01" value="${p.isBundle ? bundleCost() : v.cost}" ${p.isBundle || !adm ? 'disabled' : ''} style="width:100px"></td>${phys ? `<td><input data-k="reorder" data-i="${i}" type="number" min="0" step="1" value="${v.reorder}" ${ro} style="width:70px"></td>` : ''}${dig ? `<td><input data-k="digitalLink" data-i="${i}" value="${esc(v.digitalLink || '')}" placeholder="https://..." ${ro} style="width:160px"></td>` : ''}<td>${adm && p.variants.length > 1 && !p.isBundle ? `<button class="link" data-rm="${i}">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    ${phys && ex ? `<div class="hint">${t('Stock is changed from the Stock page (Stock In / Adjust). Cost updates automatically when you receive stock.')}</div>` : ''}`;
    $$('#vars [data-k]', m.el).forEach(i => i.onchange = () => { const v = p.variants[+i.dataset.i], k = i.dataset.k; v[k] = ['price', 'cost'].includes(k) ? Math.max(0, num(i.value)) : k === 'reorder' ? Math.max(0, Math.floor(num(i.value))) : i.value.trim(); });
    $$('#vars [data-rm]', m.el).forEach(b => b.onclick = () => { p.variants.splice(+b.dataset.rm, 1); drawVars(); });
  }
  const bundleCost = () => r2(p.bundle.reduce((a, b) => a + ((VX[b.variantId] || { v: { cost: 0 } }).v.cost || 0) * b.qty, 0));
  function drawBundle() {
    const b = m.q('#bund');
    if (!p.isBundle) { b.innerHTML = ''; return; }
    b.innerHTML = `<h2 class="sp14">${t('Bundle contents')}</h2><div class="fld pick"><label>${t('Add item to bundle')}</label><input id="bq" placeholder="${esc(t('Type to search...'))}" autocomplete="off" ${ro}><div class="pick-list" id="bl" hidden></div></div>
    ${p.bundle.length ? `<table>${p.bundle.map((x, i) => `<tr><td>${esc(vName(x.variantId))}</td><td style="width:90px"><input type="number" min="1" step="1" value="${x.qty}" data-bq="${i}" class="qty" ${ro}></td><td>${adm ? `<button class="link" data-brm="${i}">✕</button>` : ''}</td></tr>`).join('')}</table>` : `<div class="hint">${t('No items yet')}</div>`}`;
    const bq = $('#bq', b), bl = $('#bl', b);
    if (bq) bq.oninput = () => {
      const v = bq.value.trim().toLowerCase(); if (v.length < 1) { bl.hidden = true; return; }
      const res = []; for (const pr of S.products) { if (pr.isBundle || pr.kind !== 'physical' || pr.id === p.id) continue; for (const vv of pr.variants) if (`${pr.name} ${vv.attrs} ${vv.sku}`.toLowerCase().includes(v) && res.length < 10) res.push(vv); }
      bl.innerHTML = res.map(vv => `<div data-v="${vv.id}"><span>${esc(vName(vv.id))}</span><span class="muted">${esc(vv.sku)}</span></div>`).join('') || `<div class="muted">${t('No item found')}</div>`; bl.hidden = false;
      $$('[data-v]', bl).forEach(d => d.onclick = () => { const id = +d.dataset.v; const e = p.bundle.find(x => x.variantId === id); if (e) e.qty++; else p.bundle.push({ variantId: id, qty: 1 }); drawBundle(); drawVars(); });
    };
    $$('[data-bq]', b).forEach(i => i.onchange = () => { p.bundle[+i.dataset.bq].qty = Math.max(1, Math.floor(num(i.value))); drawVars(); });
    $$('[data-brm]', b).forEach(x => x.onclick = () => { p.bundle.splice(+x.dataset.brm, 1); drawBundle(); drawVars(); });
  }
  const redraw = () => { hdr(); if (p.isBundle && p.variants.length > 1) p.variants.length = 1; drawDigital(); drawBundle(); drawVars(); };
  ['kind', 'isBundle'].forEach(n => m.q(`[name=${n}]`).onchange = redraw);
  const av = m.q('#addv'); if (av) av.onclick = () => { hdr(); p.variants.push({ id: 0, sku: '', barcode: '', attrs: '', price: p.variants[0] ? p.variants[0].price : 0, cost: p.variants[0] ? p.variants[0].cost : 0, reorder: 0, digitalLink: '' }); drawVars(); };
  drawDigital(); drawBundle(); drawVars();
  const ok = m.q('[data-ok]');
  if (ok) ok.onclick = async () => {
    hdr();
    if (p.isBundle) p.variants.forEach(v => { v.attrs = ''; });
    else if (p.variants.length > 1 && p.variants.some(v => !v.attrs)) { m.q('#perr').textContent = t('Give every variant a name (e.g. Red / M)'); return; }
    try {
      const r = await api('POST', '/api/products', p);
      m.close();
      if (onSaved) { S = await api('GET', '/api/state'); index(); onSaved(r.id); toast(t('Product saved')); }
      else { await reload(); toast(t('Product saved')); }
    } catch (e) { m.q('#perr').textContent = e.message; }
  };
  const del = m.q('[data-del]');
  if (del) del.onclick = async () => {
    if (!(await confirmBox(t('Delete this product? If it has order history it will just be switched off.')))) return;
    const r = await act(() => api('POST', '/api/products/delete', { id: p.id })); if (r) { m.close(); await reload(); toast(r.deactivated ? t('Product has history - switched to inactive') : t('Deleted')); }
  };
}

function importProductsDlg() {
  const m = modal({
    title: t('Import products from Excel / CSV'), size: 'mid',
    body: `<p class="hint">${t('Upload an Excel (.xlsx) or CSV file with your products, variants, prices and opening stock. Existing SKUs are updated cleanly.')}
      <a class="link" href="/api/products/template.xlsx" target="_blank">${t('Download Excel template (.xlsx)')}</a> · <button class="link" type="button" id="ptpl">${t('CSV template')}</button></p>
    <input type="file" id="pf" accept=".xlsx,.xlsm,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    <div id="psheet" class="sp8"></div><div id="pmap" class="sp14"></div><div id="pres"></div>`,
    foot: `<button class="btn" data-c>${t('Close')}</button><button class="btn pri" data-ok disabled>${t('Import')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  m.q('#ptpl').onclick = () => downloadCSV('products-template.csv', [['Product', 'Category', 'Type', 'Variant', 'SKU', 'Barcode', 'Price', 'Cost', 'Qty', 'Reorder level', 'Warranty (months)', 'Digital Link'], ['Cotton T-Shirt', 'Apparel', 'physical', 'Blue / M', 'TSH-BLU-M', '890100001', '2200', '1200', '25', '5', '0', '']]);
  let sheets = [], hdr = [], rows = [];
  const FIELDS = [
    ['name', 'Product name', /^product|item|^name$|title/i],
    ['category', 'Category', /cat|group/i],
    ['kind', 'Type (physical/digital/service)', /^type$|kind/i],
    ['variant', 'Variant / size / colour', /var|attr|size|col/i],
    ['sku', 'SKU / code', /sku|code/i],
    ['barcode', 'Barcode', /bar/i],
    ['price', 'Selling price', /price|sell|mrp|rate/i],
    ['cost', 'Unit cost', /cost|buy|purch/i],
    ['qty', 'Opening stock qty', /qty|stock|quant/i],
    ['reorder', 'Reorder level', /reord|min/i],
    ['warranty', 'Warranty (months)', /warr/i],
    ['digitalLink', 'Digital link (optional)', /link|url|download/i]
  ];
  const drawMap = (sheetIdx) => {
    const all = (sheets[sheetIdx] || {}).rows || [];
    if (all.length < 2) { m.q('#pmap').innerHTML = `<div class="err-t">${t('The file is empty')}</div>`; m.q('[data-ok]').disabled = true; return; }
    hdr = all[0].map(x => String(x || '').trim()); rows = all.slice(1);
    m.q('#pmap').innerHTML = `<div class="row">${FIELDS.map(([k, l, re]) => { const g = hdr.findIndex(h => re.test(h)); return fld(l, `<select data-f="${k}"><option value="">-</option>${hdr.map((h, i) => `<option value="${i}" ${i === g ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select>`); }).join('')}</div>
    <div class="row">${fld('Add opening stock into location', `<select id="ploc">${locOpts()}</select>`)}</div><div class="hint">${rows.length} ${t('rows found')}</div>`;
    m.q('[data-ok]').disabled = false;
  };
  m.q('#pf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      sheets = await readSpreadsheetFile(f);
      if (sheets.length > 1) {
        m.q('#psheet').innerHTML = fld('Excel sheet', `<select id="psh">${sheets.map((s, i) => `<option value="${i}">${esc(s.name)} (${s.rows.length - 1})</option>`).join('')}</select>`);
        m.q('#psh').onchange = ev => drawMap(+ev.target.value);
      } else m.q('#psheet').innerHTML = '';
      drawMap(0);
    } catch (err) { toast(err.message, true); }
  };
  m.q('[data-ok]').onclick = async () => {
    const col = {}; $$('[data-f]', m.el).forEach(s => col[s.dataset.f] = s.value === '' ? -1 : +s.value);
    if (col.name < 0 && col.sku < 0) { toast(t('Map at least the Product name or SKU column'), true); return; }
    const g = (r, k) => col[k] >= 0 ? String(r[col[k]] || '').trim() : '';
    const list = rows.map((r, i) => ({
      row: i + 2, name: g(r, 'name'), category: g(r, 'category'), kind: g(r, 'kind'), variant: g(r, 'variant'),
      sku: g(r, 'sku'), barcode: g(r, 'barcode'), price: num(g(r, 'price')), cost: num(g(r, 'cost')),
      qty: Math.max(0, Math.floor(num(g(r, 'qty')))), reorder: Math.max(0, Math.floor(num(g(r, 'reorder')))),
      warrantyMonths: Math.max(0, Math.floor(num(g(r, 'warranty')))), digitalLink: g(r, 'digitalLink')
    })).filter(x => x.name || x.sku);
    m.q('[data-ok]').disabled = true;
    try {
      let created = 0, updated = 0, stockAdded = 0, errs = [];
      const locId = +m.q('#ploc').value;
      for (let i = 0; i < list.length; i += 100) {
        const res = await api('POST', '/api/products/import', { locId, products: list.slice(i, i + 100) });
        created += res.created || 0; updated += res.updated || 0; stockAdded += res.stockAdded || 0;
        errs = errs.concat(res.errors || []);
      }
      await reload();
      m.q('#pres').innerHTML = `<div class="card sp14" style="box-shadow:none"><b>${created} ${t('new products')}, ${updated} ${t('updated')}, ${stockAdded} ${t('stock units added')}</b>${errs.length ? `<div class="err-t">${errs.length} ${t('problems')}:</div><div class="small" style="max-height:160px;overflow:auto">${errs.map(e => `Row ${esc(e.row)} ${esc(e.name || '')}: ${esc(e.error)}`).join('<br>')}</div>` : ''}</div>`;
      toast(t('Import finished'));
    } catch (err) { toast(err.message, true); m.q('[data-ok]').disabled = false; }
  };
}

// ====== Stock page lives in stock.js ======
function adjustDlg(vid) {
  const m = modal({
    title: t('Adjust stock') + ' - ' + esc(vName(vid)),
    body: `${fld('Location', `<select name="loc">${locOpts()}</select>`)}<div class="hint" id="cur"></div>${fld('Counted quantity (new stock level)', '<input name="q" type="number" min="0" step="1">')}${fld('Reason (damaged, stock count, lost...)', '<input name="n">')}<div class="err-t" id="aerr"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  const cur = () => { const l = +m.q('[name=loc]').value; m.q('#cur').textContent = t('Current stock here') + ': ' + stockAt(vid, l); m.q('[name=q]').value = stockAt(vid, l); };
  m.q('[name=loc]').onchange = cur; cur();
  m.q('[data-ok]').onclick = async () => { try { await api('POST', '/api/stock/adjust', { variantId: vid, locId: +m.q('[name=loc]').value, newQty: Math.floor(num(m.q('[name=q]').value)), note: m.q('[name=n]').value }); m.close(); await reload(); toast(t('Stock adjusted')); } catch (e) { m.q('#aerr').textContent = e.message; } };
}
function transferDlg(vid) {
  if (S.locations.length < 2) { toast(t('Add a second location first (Stock > Locations)'), true); return; }
  const m = modal({
    title: t('Transfer stock') + ' - ' + esc(vName(vid)),
    body: `<div class="row">${fld('From', `<select name="f">${locOpts(S.locations[0].id)}</select>`)}${fld('To', `<select name="to">${locOpts(S.locations[1].id)}</select>`)}</div><div class="hint" id="cur"></div>${fld('Quantity', '<input name="q" type="number" min="1" step="1" value="1">')}${fld('Note', '<input name="n">')}<div class="err-t" id="terr"></div>`,
    foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Transfer')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  const cur = () => { m.q('#cur').textContent = t('Available at source') + ': ' + stockAt(vid, +m.q('[name=f]').value); };
  m.q('[name=f]').onchange = cur; cur();
  m.q('[data-ok]').onclick = async () => { try { await api('POST', '/api/stock/transfer', { variantId: vid, from: +m.q('[name=f]').value, to: +m.q('[name=to]').value, qty: Math.floor(num(m.q('[name=q]').value)), note: m.q('[name=n]').value }); m.close(); await reload(); toast(t('Stock transferred')); } catch (e) { m.q('#terr').textContent = e.message; } };
}
function locationDlg(id) {
  const l = id ? LX[id] : { id: 0, name: '', type: 'warehouse' };
  const m = modal({ title: id ? esc(l.name) : t('New location'), body: `${fld('Name', `<input name="name" value="${esc(l.name)}">`)}${fld('Type', `<select name="type"><option value="warehouse" ${l.type === 'warehouse' ? 'selected' : ''}>${t('Warehouse')}</option><option value="shop" ${l.type === 'shop' ? 'selected' : ''}>${t('Shop')}</option></select>`)}<div class="err-t" id="e"></div>`, foot: `${id ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { try { await api('POST', '/api/locations', Object.assign({ id: l.id }, fv(m.el))); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; } };
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this location?'))) { const r = await act(() => api('POST', '/api/locations', { id: l.id, delete: true })); if (r) { m.close(); await reload(); } } };
}

// ====== Customers ======
const custStats = c => { const os = S.orders.filter(o => o.customerId === c.id); const live = os.filter(o => !o.cancelled && o.status !== 'returned'); return { n: os.length, spent: live.reduce((a, o) => a + o.total, 0), bad: os.filter(o => o.cancelled || o.status === 'returned').length }; };
PAGES.customers = {
  title: 'Customers',
  render() {
    const u = UI.customers || (UI.customers = { q: '', bl: false, limit: 200 });
    const q = u.q.trim().toLowerCase(), d = q.replace(/\D/g, '');
    const list = S.customers.filter(c => (!u.bl || c.blacklisted) && (!q || c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q) || (d.length >= 3 && ((c.phone || '') + (c.phone2 || '')).replace(/\D/g, '').includes(d)))).sort((a, b) => b.id - a.id);
    return `${pageBar(`<button class="btn pri" id="c-new">+ ${t('New customer')}</button><span class="sp"></span><label class="chk"><input type="checkbox" id="c-bl" ${u.bl ? 'checked' : ''}> ${t('Blacklisted only')}</label><input id="c-q" placeholder="${esc(t('Search name, phone, city...'))}" value="${esc(u.q)}" style="min-width:240px">`)}
    <div class="tw">${list.length ? `<table><thead><tr><th>${t('Name')}</th><th>${t('Phone')}</th><th>${t('City')}</th><th class="num">${t('Orders')}</th><th class="num">${t('Total spent')}</th><th class="num">${t('Cancelled / returned')}</th><th class="num">${t('Points')}</th></tr></thead><tbody>${list.slice(0, u.limit).map(c => { const s = custStats(c); return `<tr class="click" data-id="${c.id}"><td><b>${esc(c.name)}</b> ${c.blacklisted ? '<span class="badge b-bad">BLACKLISTED</span>' : ''}</td><td>${esc(c.phone)}</td><td>${esc(c.city)}</td><td class="num">${s.n}</td><td class="num">${money(s.spent)}</td><td class="num">${s.bad ? `<span class="badge b-warn">${s.bad}</span>` : '-'}</td><td class="num">${c.points || '-'}</td></tr>`; }).join('')}</tbody></table>` : empty('No customers yet.')}</div>${list.length > u.limit ? `<div class="sp14 right"><button class="btn" id="c-more">${t('Show more')}</button></div>` : ''}`;
  },
  mount(el) {
    const u = UI.customers;
    $('#c-new').onclick = () => customerDlg();
    const q = $('#c-q'); q.oninput = () => { u.q = q.value; const p = q.selectionStart; render(); const n = $('#c-q'); n.focus(); n.setSelectionRange(p, p); };
    $('#c-bl').onchange = e => { u.bl = e.target.checked; render(); };
    const mo = $('#c-more'); if (mo) mo.onclick = () => { u.limit += 300; render(); };
    $$('tr[data-id]', el).forEach(r => r.onclick = () => customerDlg(+r.dataset.id));
  }
};
function customerDlg(id) {
  const adm = isAdmin(), c = id ? CX[id] : { id: 0, name: '', phone: '', phone2: '', email: '', address: '', city: '', notes: '', blacklisted: false, blackReason: '', points: 0 };
  const os = id ? S.orders.filter(o => o.customerId === id).sort((a, b) => b.id - a.id) : [];
  const m = modal({
    title: id ? esc(c.name) : t('New customer'), size: 'mid',
    body: `<div class="row">${fld('Name', `<input name="name" value="${esc(c.name)}">`)}${fld('Phone', `<input name="phone" value="${esc(c.phone)}" inputmode="tel">`)}${fld('Phone 2', `<input name="phone2" value="${esc(c.phone2)}">`)}</div>
    <div class="row">${fld('Address', `<input name="address" value="${esc(c.address)}">`)}${fld('City', `<input name="city" value="${esc(c.city)}">`)}${fld('Email', `<input name="email" value="${esc(c.email)}">`)}</div>${fld('Notes', `<textarea name="notes" rows="2">${esc(c.notes)}</textarea>`)}
    ${adm ? `<div class="row"><label class="chk"><input type="checkbox" name="blacklisted" ${c.blacklisted ? 'checked' : ''}> ${t('Blacklisted (fake orders / refuses delivery)')}</label>${fld('Blacklist reason', `<input name="blackReason" value="${esc(c.blackReason)}">`)}${fld('Loyalty points', `<input name="points" type="number" step="1" value="${c.points || 0}">`)}</div>` : ''}
    <div class="err-t" id="e"></div>
    ${os.length ? `<h2 class="sp14">${t('Orders')} (${os.length})</h2><div class="tw" style="max-height:220px"><table>${os.map(o => `<tr class="click" data-o="${o.id}"><td><b>${esc(o.no)}</b></td><td>${esc(o.date)}</td><td class="num">${money(o.total)}</td><td>${stBadge(o.cancelled ? 'cancelled' : o.status)}</td></tr>`).join('')}</table></div>` : ''}`,
    foot: `${id && adm ? `<button class="btn bad" data-del style="margin-right:auto">${t('Delete')}</button>` : ''}${id && c.phone ? `<button class="btn" data-wa>WhatsApp</button>` : ''}<button class="btn" data-c>${t('Close')}</button><button class="btn pri" data-ok>${t('Save')}</button>`
  });
  m.q('[data-c]').onclick = m.close;
  $$('[data-o]', m.el).forEach(r => r.onclick = () => { m.close(); openOrder(+r.dataset.o); });
  m.q('[data-ok]').onclick = async () => {
    const v = fv(m.el); v.id = c.id; if (adm) v.points = num(v.points);
    try { await api('POST', '/api/customers', v); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; }
  };
  const wa = m.q('[data-wa]'); if (wa) wa.onclick = () => window.open(waLink(c.phone, ''), '_blank');
  const d = m.q('[data-del]'); if (d) d.onclick = async () => { if (await confirmBox(t('Delete this customer?'))) { const r = await act(() => api('POST', '/api/customers/delete', { id: c.id })); if (r) { m.close(); await reload(); } } };
}
