'use strict';
// ====== core helpers ======
let S = null;                       // server state
let LANG = 'en';
try { LANG = localStorage.getItem('lse_lang') || 'en'; } catch (e) {}
const UI = {};                      // per-page UI state (filters etc.)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = s => (LANG === 'si' && typeof SI !== 'undefined' && SI[s]) || s;
const num = v => { const n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const isAdmin = () => S && S.me.role === 'admin';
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
let VX = {}, CX = {}, KX = {}, OX = {}, LX = {}, POX = {}, PRX = {}, QX = {};
function index() {
  // Go encodes empty slices as null - make them arrays
  for (const k of ['products', 'orders', 'customers', 'suppliers', 'couriers', 'codes', 'returns', 'remits', 'ads', 'moves', 'purchaseOrders', 'purchases', 'quotations', 'expenses', 'users', 'locations']) S[k] = S[k] || [];
  S.stock = S.stock || {};
  S.products.forEach(p => { p.variants = p.variants || []; p.bundle = p.bundle || []; });
  S.orders.forEach(o => { o.lines = o.lines || []; o.payments = o.payments || []; o.history = o.history || []; });
  S.quotations.forEach(q => { q.lines = q.lines || []; });
  S.returns.forEach(r => { r.lines = r.lines || []; });
  S.remits.forEach(r => { r.orderIds = r.orderIds || []; });
  S.purchaseOrders.forEach(po => { po.lines = po.lines || []; });
  S.purchases.forEach(r => { r.lines = r.lines || []; r.payments = r.payments || []; });
  S.settings.channels = S.settings.channels || [];
  VX = {}; CX = {}; KX = {}; OX = {}; LX = {}; POX = {}; PRX = {}; QX = {};
  for (const p of S.products) for (const v of p.variants) VX[v.id] = { p, v };
  for (const c of S.customers) CX[c.id] = c;
  for (const c of S.couriers) KX[c.id] = c;
  for (const o of S.orders) OX[o.id] = o;
  for (const l of S.locations) LX[l.id] = l;
  for (const po of S.purchaseOrders) POX[po.id] = po;
  for (const pr of S.purchases) PRX[pr.id] = pr;
  for (const q of S.quotations) QX[q.id] = q;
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
const stLabel = s => t({ new: 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', returned: 'Returned', draft: 'Draft', ordered: 'Ordered', partial: 'Partial', received: 'Received', sent: 'Sent', accepted: 'Accepted', converted: 'Converted', declined: 'Declined' }[s] || s);
const stBadge = s => `<span class="badge b-${esc(s)}">${esc(stLabel(s))}</span>`;
const payLabel = m => t({ cash: 'Cash', card: 'Card', bank: 'Bank transfer', online: 'Online payment', cod: 'Cash on delivery (COD)', credit: 'Credit (pay later)' }[m] || m);
const orderDueDate = o => o.dueDate || addDays(o.invoiceDate || o.date, S.settings.creditDays ?? 14);
function overdueDays(o) {
  if (!o || o.cancelled || o.status === 'returned') return 0;
  if (r2(o.total - (o.returnedValue || 0) - o.paid) <= 0.005) return 0;
  if (o.payMethod === 'cod' && !o.dueDate) return 0;
  if (!o.dueDate && o.payMethod !== 'credit' && !o.invoiceNo) return 0;
  const due = orderDueDate(o), td = today();
  if (due >= td) return 0;
  return Math.max(1, Math.round((new Date(td + 'T00:00:00') - new Date(due + 'T00:00:00')) / 86400000));
}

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
  const adm = isAdmin();
  const newCount = S.orders.filter(o => o.status === 'new' && !o.cancelled).length;
  const openQuoCount = S.quotations.filter(q => ['draft', 'sent', 'accepted'].includes(q.status)).length;
  const unpaidInvCount = S.orders.filter(o => o.invoiceNo && !o.cancelled && r2(o.total - (o.returnedValue || 0) - o.paid) > 0.005).length;
  const openPoCount = adm ? S.purchaseOrders.filter(po => ['draft', 'ordered', 'partial'].includes(po.status)).length : 0;
  const items = [
    ['dashboard', '▦', 'Dashboard'],
    ...(adm ? [['purchasing', '📋', 'Purchasing', openPoCount]] : []),
    ['products', '📦', 'Products'],
    ['stock', '🏬', 'Stock'],
    ['quotations', '📝', 'Quotations', openQuoCount],
    ['orders', '🧾', 'Orders', newCount],
    ['invoices', '📄', 'Invoices', unpaidInvCount],
    ['customers', '👥', 'Customers'],
    ['delivery', '🚚', 'Couriers & COD'],
    ['returns', '↩', 'Returns']
  ];
  if (adm) items.push(['marketing', '📣', 'Marketing'], ['reports', '📈', 'Reports'], ['settings', '⚙', 'Settings']);
  return items;
}
function route() { return (location.hash.replace(/^#\/?/, '') || 'dashboard').split('/')[0]; }

function render() {
  if (!S) return;
  const r = PAGES[route()] ? route() : 'dashboard';
  const pg = PAGES[r];
  const logo = S.settings.logo ? `<img src="${esc(S.settings.logo)}" alt="">` : 'L';
  const scroll = $('.page') ? $('.page').scrollTop : 0;
  $('#app').innerHTML = `<div class="layout">
    <aside class="side">
      <div class="brand"><div class="logo">${logo}</div><div><b>LUMIERE SOFT</b><small>Ecom</small></div></div>
      <nav class="nav">${navItems().map(([k, ic, name, c]) => `<a href="#/${k}" class="${r === k ? 'on' : ''}"><span class="ic">${ic}</span><span>${esc(t(name))}</span>${c ? `<span class="cnt">${c}</span>` : ''}</a>`).join('')}</nav>
      <div class="side-foot"><div class="who">${esc(S.me.name)}</div><div>${S.me.role === 'admin' ? t('Owner / Admin') : t('Sales staff')}</div>
        <div class="flex sp8"><button class="link" style="color:var(--side-ink)" id="logout">${t('Sign out')}</button>${isAdmin() && S.app.mode !== 'web' ? `<button class="link" style="color:var(--side-ink)" id="quit">${t('Close app')}</button>` : ''}</div></div>
    </aside>
    <div class="main">
      <div class="top"><h1>${esc(t(pg.title))}</h1>
        <span class="muted small">${esc(S.settings.businessName)}</span>
        <div class="seg" id="langseg"><button data-l="en" class="${LANG === 'en' ? 'on' : ''}">EN</button><button data-l="si" class="${LANG === 'si' ? 'on' : ''}">සිං</button></div>
      </div>
      <div class="page" id="page">${pg.render()}</div>
    </div></div>`;
  $('#logout').onclick = async () => { await api('POST', '/api/logout').catch(() => {}); S = null; bootLogin(); };
  const q = $('#quit'); if (q) q.onclick = async () => { if (await confirmBox(t('Close LUMIERE SOFT Ecom? Your data is saved automatically.'))) { await api('POST', '/api/quit').catch(() => {}); document.body.innerHTML = '<div class="login"><div class="card">' + esc(t('The app has been closed. You can close this tab.')) + '</div></div>'; } };
  $$('#langseg button').forEach(b => b.onclick = () => setLang(b.dataset.l));
  if (pg.mount) pg.mount($('#page'));
}
async function setLang(l) {
  LANG = l; try { localStorage.setItem('lse_lang', l); } catch (e) {}
  document.documentElement.lang = l === 'si' ? 'si' : 'en';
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
  if (d.startsWith('0')) d = '94' + d.slice(1);
  else if (d.length === 9) d = '94' + d;
  return d;
}
function waLink(phone, text) { return 'https://wa.me/' + waNumber(phone) + '?text=' + encodeURIComponent(text); }
