'use strict';
// ====== core helpers ======
let S = null;                       // server state
let LANG = 'en';
let THEME = 'default';
let SIDE_HIDE = false;
try { LANG = localStorage.getItem('lse_lang') || 'en'; } catch (e) {}
try { THEME = localStorage.getItem('lse_theme') || 'default'; } catch (e) {}
try { SIDE_HIDE = localStorage.getItem('lse_side_hide') === '1'; } catch (e) {}
const THEMES = [
  ['default', '🎨 Default'],
  ['dark', '🌙 Dark'],
  ['light', '☀️ Light'],
  ['christmas', '🎄 Christmas'],
  ['newyear', '🎆 New Year']
];
function applyTheme(th) {
  const valid = THEMES.some(x => x[0] === th) ? th : 'default';
  THEME = valid;
  document.documentElement.dataset.theme = valid;
}
applyTheme(THEME);
const UI = {};                      // per-page UI state (filters etc.)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = s => (LANG === 'si' && typeof SI !== 'undefined' && SI[s]) || (LANG === 'ta' && typeof TA !== 'undefined' && TA[s]) || s;
const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const PERM_DEFS = [
  ['orders', 'Orders & returns'],
  ['social', 'Social & auto-orders'],
  ['customers', 'Customers'],
  ['stock', 'Products, stock & couriers'],
  ['buy', 'Purchasing & suppliers'],
  ['money', 'Accounts, marketing & reports'],
  ['cost', 'View item costs & profit'],
  ['delete', 'Delete orders / customers'],
  ['settings', 'Manage business settings']
];
const ROLE_PERMS = {
  admin: { orders: true, social: true, customers: true, stock: true, buy: true, money: true, cost: true, delete: true, settings: true },
  sales: { orders: true, social: true, customers: true, stock: false, buy: false, money: false, cost: false, delete: false, settings: false },
  warehouse: { orders: true, social: false, customers: true, stock: true, buy: true, money: false, cost: true, delete: false, settings: false },
  accounts: { orders: true, social: true, customers: true, stock: false, buy: true, money: true, cost: true, delete: false, settings: false }
};
const isAdmin = () => !!(S && S.me && S.me.role === 'admin');
const can = p => {
  if (!S || !S.me) return false;
  if (!p) return true;
  if (S.me.role === 'admin') return true;
  if (p === 'admin') return false;
  if (S.me.perms && typeof S.me.perms === 'object') return !!S.me.perms[p];
  return !!(ROLE_PERMS[S.me.role] || ROLE_PERMS.sales)[p];
};
const seeCost = () => can('cost');
const roleLabel = r => t({ admin: 'Owner / Admin', sales: 'Sales staff', warehouse: 'Warehouse / Purchasing', accounts: 'Accountant' }[r] || r);
function money(n) {
  return (S ? S.settings.currency : 'Rs.') + ' ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (r.status === 401) { if (S) { S = null; bootLogin(); } throw new Error(j.error || 'Please sign in'); }
  if (!r.ok) throw new Error(j.error || ('Error ' + r.status));
  return j;
}

function toast(msg, err) {
  const d = document.createElement('div');
  d.className = 'toast' + (err ? ' err' : '');
  d.textContent = msg;
  $('#toasts').appendChild(d);
  setTimeout(() => d.remove(), err ? 7000 : 2800);
}

// run an async action, toast errors; returns result or undefined
async function act(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(t(okMsg)); return r === undefined ? true : r; }
  catch (e) { toast(e.message, true); return undefined; }
}

// ====== indexes ======
let VX = {}, CX = {}, KX = {}, OX = {}, LX = {}, SX = {};
function index() {
  // Go encodes empty slices as null - make them arrays
  for (const k of ['products', 'orders', 'customers', 'suppliers', 'couriers', 'codes', 'promotions', 'socialInbox', 'returns', 'remits', 'ads', 'moves', 'purchases', 'users', 'locations', 'pos', 'supPays', 'pReturns', 'expenses', 'takes', 'audit']) S[k] = S[k] || [];
  S.stock = S.stock || {};
  S.socialInbox.forEach(x => { x.lines = x.lines || []; });
  S.settings.social = S.settings.social || {};
  S.products.forEach(p => { p.variants = p.variants || []; p.bundle = p.bundle || []; });
  S.orders.forEach(o => { o.lines = o.lines || []; o.payments = o.payments || []; o.history = o.history || []; });
  S.returns.forEach(r => { r.lines = r.lines || []; });
  S.remits.forEach(r => { r.orderIds = r.orderIds || []; });
  S.purchases.forEach(r => { r.lines = r.lines || []; });
  S.pos.forEach(r => { r.lines = r.lines || []; });
  S.pReturns.forEach(r => { r.lines = r.lines || []; });
  S.takes.forEach(r => { r.lines = r.lines || []; });
  S.settings.expenseCats = S.settings.expenseCats || [];
  S.settings.channels = S.settings.channels || [];
  VX = {}; CX = {}; KX = {}; OX = {}; LX = {}; SX = {};
  for (const p of S.products) for (const v of p.variants) VX[v.id] = { p, v };
  for (const c of S.customers) CX[c.id] = c;
  for (const c of S.couriers) KX[c.id] = c;
  for (const o of S.orders) OX[o.id] = o;
  for (const l of S.locations) LX[l.id] = l;
  for (const s of S.suppliers) SX[s.id] = s;
}
const stockAt = (v, l) => S.stock[v + ':' + l] || 0;
const stockTotal = v => S.locations.reduce((a, l) => a + stockAt(v, l.id), 0);
function availableAt(vid, loc) {
  const r = VX[vid]; if (!r) return 0;
  if (r.p.isBundle) {
    let m = Infinity;
    for (const b of r.p.bundle) m = Math.min(m, Math.floor(availableAt(b.variantId, loc) / (b.qty || 1)));
    return m === Infinity ? 0 : m;
  }
  if (r.p.kind !== 'physical') return Infinity;
  return stockAt(vid, loc);
}
function availTotal(vid) {
  const r = VX[vid]; if (!r) return 0;
  if (r.p.isBundle) { let m = Infinity; for (const b of r.p.bundle) m = Math.min(m, Math.floor(availTotal(b.variantId) / (b.qty || 1))); return m === Infinity ? 0 : m; }
  if (r.p.kind !== 'physical') return Infinity;
  return stockTotal(vid);
}
const vName = vid => { const r = VX[vid]; return r ? r.p.name + (r.v.attrs ? ' - ' + r.v.attrs : '') : '(deleted item)'; };
const chName = k => { const c = S.settings.channels.find(x => x.key === k); return c ? c.name : k; };
const STATUSES = ['new', 'confirmed', 'packed', 'shipped', 'delivered'];
const stLabel = s => t({ new: 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned', auto_order: 'Auto Order', converted: 'Order Created', ignored: 'Ignored' }[s] || s);
const stBadge = s => `<span class="badge b-${esc(s)}">${esc(stLabel(s))}</span>`;
const payLabel = m => t({ cash: 'Cash', card: 'Card', bank: 'Bank transfer', online: 'Online payment', cod: 'Cash on delivery (COD)', credit: 'Credit (pay later)' }[m] || m);

// ====== modal ======
const modalStack = [];
function modal({ title, body, foot, size, onMount }) {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="dlg ${size || ''}"><div class="dlg-h"><h2>${title}</h2><button class="x" data-x type="button" aria-label="Close">&times;</button></div><div class="dlg-b">${body}</div>${foot ? `<div class="dlg-f">${foot}</div>` : ''}</div>`;
  document.body.appendChild(ov);
  const m = { el: ov, q: s => $(s, ov), qa: s => $$(s, ov), close() { ov.remove(); const i = modalStack.indexOf(m); if (i >= 0) modalStack.splice(i, 1); } };
  $('[data-x]', ov).onclick = m.close;
  modalStack.push(m);
  const first = $('input:not([type=hidden]):not([readonly]),select', ov);
  if (first && !ov.querySelector('[data-nofocus]')) setTimeout(() => first.focus(), 30);
  if (onMount) onMount(m);
  return m;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalStack.length) modalStack[modalStack.length - 1].close(); });

function confirmBox(msg, okLabel) {
  return new Promise(res => {
    const m = modal({ title: t('Please confirm'), body: `<p style="white-space:pre-wrap">${esc(msg)}</p>`, foot: `<button class="btn" data-no>${t('Cancel')}</button><button class="btn pri" data-yes>${esc(okLabel || t('OK'))}</button>`, size: '' });
    m.q('[data-no]').onclick = () => { m.close(); res(false); };
    m.q('[data-yes]').onclick = () => { m.close(); res(true); };
    m.q('[data-x]').onclick = () => { m.close(); res(false); };
    m.q('[data-yes]').focus();
  });
}

// collect form values (inputs with name) inside root
function fv(root) {
  const o = {};
  $$('[name]', root).forEach(el => {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  });
  return o;
}

function downloadCSV(name, rows) {
  const csv = rows.map(r => r.map(c => { c = String(c ?? ''); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}

// ====== shell / router ======
const PAGES = {};   // name -> {title, icon, roles, render(), mount()}
function navItems() {
  const newCount = S.orders.filter(o => o.status === 'new' && !o.cancelled).length;
  const inboxCount = (S.socialInbox || []).filter(x => x.status === 'new').length;
  const items = [['dashboard', '▦', 'Dashboard']];
  if (can('orders')) items.push(['orders', '🧾', 'Orders', newCount]);
  if (can('social')) items.push(['social', '🔗', 'Social & Auto-Orders', inboxCount]);
  if (can('stock') || can('orders')) items.push(['products', '📦', 'Products'], ['stock', '🏬', 'Stock']);
  if (can('buy')) items.push(['purchasing', '🛒', 'Purchasing']);
  if (can('customers') || can('orders')) items.push(['customers', '👥', 'Customers']);
  if (can('stock') || can('orders')) items.push(['delivery', '🚚', 'Couriers & COD']);
  if (can('orders')) items.push(['returns', '↩', 'Returns']);
  if (can('money')) items.push(['accounts', '💰', 'Accounts'], ['marketing', '📣', 'Marketing'], ['reports', '📈', 'Reports']);
  if (isAdmin() || can('settings')) items.push(['settings', '⚙', 'Settings']);
  return items;
}
function route() { return (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/')[0]; }

function render() {
  if (!S) return;
  const r = PAGES[route()] ? route() : 'dashboard';
  const pg = PAGES[r];
  const scroll = $('.page') ? $('.page').scrollTop : 0;
  $('#app').innerHTML = `<div class="layout ${SIDE_HIDE ? 'side-hidden' : ''}">
    <aside class="side">
      <div class="brand"><div class="logo"><img src="logo.jpg" alt=""></div><div><b>LUMISOFT</b><small>ECOM</small></div></div>
      <nav class="nav">${navItems().map(([k, ic, name, c]) => `<a href="#/${k}" class="${r === k ? 'on' : ''}"><span class="ic">${ic}</span><span>${esc(t(name))}</span>${c ? `<span class="cnt">${c}</span>` : ''}</a>`).join('')}</nav>
      <div class="side-foot"><div class="who">${esc(S.me.name)}</div><div>${esc(roleLabel(S.me.role))}</div>
        <div class="flex sp8"><button class="link" style="color:var(--side-ink)" id="logout">${t('Sign out')}</button>${isAdmin() ? `<button class="link" style="color:var(--side-ink)" id="quit">${t('Close app')}</button>` : ''}</div></div>
    </aside>
    <div class="main">
      <div class="top">
        <button class="btn side-tog" id="side-tog" type="button" title="${esc(t('Hide / Show sidebar'))}">☰</button>
        <h1>${esc(t(pg.title))}</h1>
        <button class="promo-pill ${S.settings.promoActive ? 'on' : ''}" id="top-promo" title="${esc(t('Promotion status'))}">${S.settings.promoActive ? `🎉 ${esc(S.settings.promoTitle || t('Promotion Active'))}` : `🏷 ${t('Promo OFF')}`}</button>
        <select id="themesel" class="theme-sel" aria-label="Theme">${THEMES.map(([k, l]) => `<option value="${k}" ${THEME === k ? 'selected' : ''}>${esc(t(l))}</option>`).join('')}</select>
        <span class="muted small">${esc(S.settings.businessName)}</span>
        <div class="seg" id="langseg"><button data-l="en" class="${LANG === 'en' ? 'on' : ''}">EN</button><button data-l="si" class="${LANG === 'si' ? 'on' : ''}">සිං</button><button data-l="ta" class="${LANG === 'ta' ? 'on' : ''}">தமிழ்</button></div>
      </div>
      <div class="page" id="page">${pg.render()}</div>
    </div></div>`;
  const stg = $('#side-tog'); if (stg) stg.onclick = () => { SIDE_HIDE = !SIDE_HIDE; try { localStorage.setItem('lse_side_hide', SIDE_HIDE ? '1' : '0'); } catch (e) {} $('.layout').classList.toggle('side-hidden', SIDE_HIDE); };
  $('#logout').onclick = async () => { await api('POST', '/api/logout').catch(() => {}); S = null; bootLogin(); };
  const q = $('#quit'); if (q) q.onclick = async () => { if (await confirmBox(t('Close LUMISOFT ECOM? Your data is saved automatically.'))) { await api('POST', '/api/quit').catch(() => {}); document.body.innerHTML = '<div class="login"><div class="card">' + esc(t('The app has been closed. You can close this tab.')) + '</div></div>'; } };
  $$('#langseg button').forEach(b => b.onclick = () => setLang(b.dataset.l));
  const ts = $('#themesel'); if (ts) ts.onchange = () => setTheme(ts.value);
  const tp = $('#top-promo'); if (tp) tp.onclick = () => {
    if (can('money')) { UI.marketing = Object.assign(UI.marketing || {}, { tab: 'promos' }); location.hash = '#/marketing'; }
    else toast(S.settings.promoActive ? `${t('Promotion Active')}: ${S.settings.promoTitle || t('Active')}` : t('Promotion is currently OFF'));
  };
  if (pg.mount) pg.mount($('#page'));
}
async function setTheme(th) {
  applyTheme(th);
  try { localStorage.setItem('lse_theme', THEME); } catch (e) {}
  if (S && can('settings')) {
    S.settings.theme = THEME;
    api('POST', '/api/settings', S.settings).catch(() => {});
  }
}
let _pollBusy = false;
setInterval(async () => {
  if (!S || document.hidden || _pollBusy) return;
  _pollBusy = true;
  try {
    const prevInbox = (S.socialInbox || []).length;
    const prevOrds = (S.orders || []).length;
    const ns = await api('GET', '/api/state');
    if (!S) return;
    const ni = (ns.socialInbox || []).length, no = (ns.orders || []).length;
    if (ni !== prevInbox || no !== prevOrds) {
      S = ns; index();
      if (ni > prevInbox || no > prevOrds) toast(t('New incoming order update loaded!'));
      if (!modalStack.length) render();
    }
  } catch (e) {}
  finally { _pollBusy = false; }
}, 20000);
async function setLang(l) {
  LANG = l; try { localStorage.setItem('lse_lang', l); } catch (e) {}
  document.documentElement.lang = l === 'si' || l === 'ta' ? l : 'en';
  if (S) { api('POST', '/api/lang', { lang: l }).catch(() => {}); render(); }
}
async function reload(keepScroll) { S = await api('GET', '/api/state'); index(); render(); }
window.addEventListener('hashchange', () => { if (S) render(); });

// small UI builders
const fld = (label, inner, cls) => `<div class="fld ${cls || ''}"><label>${esc(t(label))}</label>${inner}</div>`;
const opts = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') + list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
const chOpts = sel => opts(S.settings.channels.map(c => [c.key, c.name]), sel);
const locOpts = sel => opts(S.locations.map(l => [l.id, l.name]), sel);
function empty(msg) { return `<div class="empty">${esc(t(msg))}</div>`; }
function pageBar(inner) { return `<div class="bar">${inner}</div>`; }
function monthStart() { return today().slice(0, 8) + '01'; }

// phone helpers
function waNumber(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '94' + d.slice(1);
  else if (d.length === 9 && d.startsWith('7')) d = '94' + d;
  return d;
}
function waLink(phone, text) {
  const n = waNumber(phone);
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(text || '');
}
function compressImage(file, maxDim = 340) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(new Error('Could not read image'));
    r.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error('Invalid image file'));
      img.onload = () => {
        const sc = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
        res(cv.toDataURL('image/jpeg', 0.82));
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
async function readSpreadsheetFile(file) {
  const nm = (file.name || '').toLowerCase();
  if (nm.endsWith('.xlsx') || nm.endsWith('.xlsm')) {
    const b64 = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => rej(new Error('Could not read Excel file'));
      fr.readAsDataURL(file);
    });
    const parsed = await api('POST', '/api/xlsx/parse', { data: b64 });
    return (parsed.sheetNames || []).map(s => ({ name: s, rows: (parsed.sheets || {})[s] || [] }));
  }
  const rows = parseCSV(await file.text());
  return [{ name: 'CSV', rows }];
}
