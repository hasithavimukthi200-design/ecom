'use strict';
// ====== Social Links, Channels & Live Auto-Orders Inbox ======

PAGES.social = {
  title: 'Social & Auto-Orders',
  render() {
    const u = UI.social || (UI.social = { tab: 'inbox', filter: 'new' });
    const tabs = [['inbox', 'Live Inbox'], ['connect', 'Connect Channels & Links'], ['test', 'Test / Simulate Order']];
    if (!tabs.find(x => x[0] === u.tab)) u.tab = 'inbox';
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${esc(t(l))}</button>`).join('')}</div>${this['tab_' + u.tab](u)}`;
  },
  tab_inbox(u) {
    const all = (S.socialInbox || []).slice().sort((a, b) => b.id - a.id);
    const counts = { new: 0, auto_order: 0, converted: 0, ignored: 0, all: all.length };
    all.forEach(x => { counts[x.status] = (counts[x.status] || 0) + 1; });
    const list = u.filter === 'all' ? all : all.filter(x => x.status === u.filter);
    const chip = (k, l) => `<button class="chip ${u.filter === k ? 'on' : ''}" data-f="${k}">${esc(t(l))}<span class="c">${counts[k] || 0}</span></button>`;
    const s = S.settings.social || {};
    const quickLinks = [
      s.fbPageUrl ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(s.fbPageUrl)}">📘 Facebook ↗</a>` : '',
      s.waPhone ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(waLink(s.waPhone, ''))}">💬 WhatsApp ↗</a>` : '',
      s.igHandle ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(s.igHandle.startsWith('http') ? s.igHandle : 'https://instagram.com/' + s.igHandle.replace(/^@/, ''))}">📸 Instagram ↗</a>` : '',
      s.webStoreUrl ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(s.webStoreUrl)}">🌐 Website ↗</a>` : '',
    ].filter(Boolean).join('');
    return `${pageBar(`<button class="btn pri" id="soc-sync">↻ ${t('Sync Now')}</button><button class="btn" id="soc-sim">+ ${t('Test Incoming Order')}</button><button class="btn" id="soc-tpl">📋 ${t('Copy Customer Order Template')}</button>${quickLinks}<span class="sp"></span><span class="tag">${s.autoCreate ? t('Auto-Order ON') : t('Review in Inbox')}</span>`)}
    <div class="chips" style="margin-bottom:12px">${chip('new', 'Waiting')}${chip('auto_order', 'Auto Created')}${chip('converted', 'Processed')}${chip('ignored', 'Ignored')}${chip('all', 'All')}</div>
    <div class="tw">${list.length ? `<table><thead><tr><th>${t('Time')}</th><th>${t('Channel')}</th><th>${t('Customer')}</th><th>${t('Matched Items')}</th><th>${t('Message')}</th><th>${t('Status')}</th><th></th></tr></thead><tbody>
      ${list.map(x => `<tr>
        <td><div class="small">${esc(x.at)}</div></td>
        <td><b>${esc(chName(x.channel))}</b>${x.senderHandle ? `<div class="muted small">${esc(x.senderHandle)}</div>` : ''}</td>
        <td><b>${esc(x.senderName || '-')}</b><div class="muted small">${esc(x.phone)} ${x.city ? '· ' + esc(x.city) : ''}</div>${x.address ? `<div class="muted small">${esc(x.address)}</div>` : ''}</td>
        <td>${x.lines.length ? x.lines.map(l => `<div class="small">${esc(l.name)} <b>×${l.qty}</b></div>`).join('') + `<div class="small"><b>${money(x.subtotal)}</b></div>` : `<span class="muted small">${t('Needs item match')}</span>`}</td>
        <td style="max-width:260px"><div class="small" style="white-space:pre-wrap;max-height:70px;overflow:auto">${esc(x.message)}</div>${x.note ? `<div class="muted small">${esc(x.note)}</div>` : ''}</td>
        <td>${stBadge(x.status)}${x.orderNo ? `<div class="small"><button class="link" data-openo="${x.orderId}">${esc(x.orderNo)}</button></div>` : ''}</td>
        <td class="num" style="white-space:nowrap">${x.status === 'new' ? `<button class="btn sm pri" data-place="${x.id}">${t('Place Order')}</button> <button class="btn sm" data-ign="${x.id}">${t('Ignore')}</button>` : x.orderId ? `<button class="btn sm" data-openo="${x.orderId}">${t('Open')}</button>` : `<button class="btn sm" data-re="${x.id}">${t('Restore')}</button>`} ${can('delete') ? `<button class="btn sm bad" data-del="${x.id}">✕</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>` : empty('No incoming social messages yet. Connect a channel or run Test Incoming Order.')}</div>`;
  },
  tab_connect() {
    const s = S.settings.social || {};
    const isDesktop = S.app && !S.app.mode; // Go desktop does not set app.mode (web sets app.mode='web')
    const baseUrl = location.origin;
    const hookUrl = `${baseUrl}/api/webhook/social?token=${s.webhookSecret || ''}`;
    return `<div class="card" style="box-shadow:none;margin-bottom:14px">
      <h2>🔄 ${t('How Facebook, WhatsApp, Instagram Auto-Loading Works')}</h2>
      <div class="hint" style="margin:0">
        <b>1. ${t('Web App (Public URL)')}:</b> ${t('Copy the Webhook URL & Verify Token below into Meta Developers (WhatsApp / Facebook Messenger / Instagram), WooCommerce, or Zapier/Make. Orders arrive straight into Live Inbox or auto-create Orders.')}<br>
        <b>2. ${t('Windows Desktop EXE')}:</b> ${t('Your PC has no public URL, so connect Cloud Bridge to your Web App (auto-syncs every 20s) OR enter a Facebook/Instagram Page Token to fetch DMs directly.')}
      </div>
    </div>
    <div class="card" style="box-shadow:none;margin-bottom:14px">
      <h2>🔗 ${t('Universal Webhook URL & Automation')}</h2>
      <div class="row">
        <div class="fld"><label>${t('Webhook URL (POST orders/messages here)')}</label><div class="flex"><input id="wh-url" value="${esc(hookUrl)}" readonly><button class="btn sm" data-cp="wh-url">${t('Copy')}</button></div></div>
        <div class="fld"><label>${t('Meta Hub Verify Token (GET verification)')}</label><div class="flex"><input name="verifyToken" id="wh-ver" value="${esc(s.verifyToken || '')}"><button class="btn sm" data-cp="wh-ver">${t('Copy')}</button></div></div>
      </div>
      <div class="row">
        ${fld('Webhook Secret Token', `<input name="webhookSecret" value="${esc(s.webhookSecret || '')}">`)}
        ${fld('Default location for auto-orders', `<select name="defaultLocId">${locOpts(s.defaultLocId || (S.locations[0] || {}).id)}</select>`)}
      </div>
      <label class="chk"><input type="checkbox" name="autoCreate" ${s.autoCreate ? 'checked' : ''}> <b>${t('Auto-create Order immediately')}</b> — ${t('When phone + items match in stock, create a New Order automatically without manual click')}</label>
    </div>

    <div class="ch-grid">
      <div class="ch-card">
        <h3>📘 Facebook Page & Messenger</h3>
        ${fld('Facebook Page URL (Direct Link)', `<input name="fbPageUrl" placeholder="https://facebook.com/yourpage" value="${esc(s.fbPageUrl || '')}">`)}
        ${fld('Facebook Page ID (for direct DM fetch)', `<input name="fbPageId" placeholder="e.g. 123456789012345" value="${esc(s.fbPageId || '')}">`)}
        ${fld('Page Access Token', `<input type="password" name="fbToken" placeholder="EAA..." value="${esc(s.fbToken || '')}">`)}
      </div>
      <div class="ch-card">
        <h3>💬 WhatsApp Business</h3>
        ${fld('Business WhatsApp Number (Direct Link)', `<input name="waPhone" placeholder="0771234567" value="${esc(s.waPhone || '')}">`)}
        ${fld('WhatsApp Cloud Phone Number ID', `<input name="waPhoneId" placeholder="Meta Phone Number ID" value="${esc(s.waPhoneId || '')}">`)}
        ${fld('WhatsApp Cloud API Token', `<input type="password" name="waToken" placeholder="EAA..." value="${esc(s.waToken || '')}">`)}
      </div>
      <div class="ch-card">
        <h3>📸 Instagram Business / DM</h3>
        ${fld('Instagram Handle or URL (Direct Link)', `<input name="igHandle" placeholder="@yourstore" value="${esc(s.igHandle || '')}">`)}
        ${fld('Instagram Business / Page ID', `<input name="igUserId" placeholder="IG Business Account / Linked Page ID" value="${esc(s.igUserId || '')}">`)}
        ${fld('Instagram / Page Access Token', `<input type="password" name="igToken" placeholder="EAA..." value="${esc(s.igToken || '')}">`)}
      </div>
      <div class="ch-card">
        <h3>🌐 ${isDesktop ? 'Desktop ↔ Cloud Web Bridge' : 'Website & Bridge Sync'}</h3>
        ${fld('Website / Store URL (Direct Link)', `<input name="webStoreUrl" placeholder="https://yourstore.com" value="${esc(s.webStoreUrl || '')}">`)}
        ${fld('Cloud Bridge Web App URL (to auto-pull into EXE)', `<input name="bridgeUrl" placeholder="https://yourstore.com" value="${esc(s.bridgeUrl || '')}">`)}
        ${fld('Bridge Secret Token (must match Web App Secret)', `<input name="bridgeToken" placeholder="Paste Web App Webhook Secret" value="${esc(s.bridgeToken || '')}">`)}
        <label class="chk"><input type="checkbox" name="bridgeAutoSync" ${s.bridgeAutoSync ? 'checked' : ''}> ${t('Auto-sync every 20 seconds in background')}</label>
      </div>
    </div>
    <div class="sp14 flex"><button class="btn pri" id="soc-save">${t('Save Connections')}</button><button class="btn" id="soc-sync2">↻ ${t('Test Sync / Fetch Now')}</button><span class="err-t" id="soc-err"></span></div>`;
  },
  tab_test() {
    const chs = S.settings.channels || [];
    return `<div class="card" style="max-width:780px">
      <h2>🧪 ${t('Test Social / Messaging Auto-Loader')}</h2>
      <p class="hint">${t('Simulate a real incoming message from Facebook, WhatsApp, Instagram, or Webhook to verify automatic parsing & order creation.')}</p>
      <div class="row">${fld('Channel', `<select id="ts-ch">${chs.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}</select>`)}${fld('Sender Name (optional)', `<input id="ts-name" placeholder="Kasun Perera">`)}</div>
      <div class="flex wrap" style="margin-bottom:10px">
        <button class="btn sm" data-smp="wa">💬 Sample WhatsApp Order</button>
        <button class="btn sm" data-smp="fb">📘 Sample Facebook Order</button>
        <button class="btn sm" data-smp="ig">📸 Sample Instagram Order</button>
      </div>
      ${fld('Incoming Customer Message', `<textarea id="ts-msg" rows="6" placeholder="Name: Kasun Perera&#10;Phone: 0771234567&#10;Address: 45 Galle Rd, Colombo&#10;Item: SKU x2&#10;Payment: COD"></textarea>`)}
      <div class="flex"><button class="btn pri" id="ts-go">${t('Simulate Incoming Order')}</button></div>
    </div>`;
  },
  mount(el) {
    const u = UI.social;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    $$('[data-f]', el).forEach(b => b.onclick = () => { u.filter = b.dataset.f; render(); });
    const sim = $('#soc-sim'); if (sim) sim.onclick = () => { u.tab = 'test'; render(); };
    const tpl = $('#soc-tpl'); if (tpl) tpl.onclick = async () => {
      const sample = `📦 *ORDER FORM*\nName:\nPhone:\nAddress:\nCity:\nItems & Qty:\nPayment (COD / Bank): COD`;
      try { await navigator.clipboard.writeText(sample); toast(t('Customer order template copied!')); } catch (e) { alert(sample); }
    };
    const doSync = async () => {
      const r = await act(() => api('POST', '/api/social/sync', {}));
      if (!r) return;
      await reload();
      const errMsg = (r.errors || []).join(' | ');
      toast(`${t('Synced')}: ${r.inbox || 0} ${t('messages')}, ${r.orders || 0} ${t('auto-orders')}${errMsg ? ' (' + errMsg + ')' : ''}`, !!errMsg);
    };
    const sy1 = $('#soc-sync'); if (sy1) sy1.onclick = doSync;
    const sy2 = $('#soc-sync2'); if (sy2) sy2.onclick = doSync;
    $$('[data-place]', el).forEach(b => b.onclick = () => {
      const it = (S.socialInbox || []).find(x => x.id === +b.dataset.place);
      if (!it) return;
      orderForm(null, {
        inboxId: it.id, channel: it.channel, channelRef: it.externalId,
        cName: it.senderName, cPhone: it.phone, cAddress: it.address, cCity: it.city,
        payMethod: it.payMethod || 'cod', notes: it.message,
        lines: it.lines.map(l => ({ variantId: l.variantId, qty: l.qty, price: l.price, discount: 0, warranty: ((VX[l.variantId] || { p: {} }).p.warrantyMonths || 0) }))
      });
    });
    $$('[data-ign]', el).forEach(b => b.onclick = async () => {
      if (await act(() => api('POST', '/api/social/status', { id: +b.dataset.ign, status: 'ignored' }), 'Ignored')) reload();
    });
    $$('[data-re]', el).forEach(b => b.onclick = async () => {
      if (await act(() => api('POST', '/api/social/status', { id: +b.dataset.re, status: 'new' }), 'Restored')) reload();
    });
    $$('[data-del]', el).forEach(b => b.onclick = async () => {
      if (await confirmBox(t('Delete this inbox entry?'))) { if (await act(() => api('POST', '/api/social/delete', { id: +b.dataset.del }), 'Deleted')) reload(); }
    });
    $$('[data-openo]', el).forEach(b => b.onclick = () => openOrder(+b.dataset.openo));
    $$('[data-cp]', el).forEach(b => b.onclick = async () => {
      const inp = $('#' + b.dataset.cp); if (!inp) return;
      try { await navigator.clipboard.writeText(inp.value); toast(t('Copied')); } catch (e) { inp.select(); document.execCommand('copy'); toast(t('Copied')); }
    });
    const sv = $('#soc-save'); if (sv) sv.onclick = async () => {
      if (!can('settings')) { toast(t('You do not have permission to change settings'), true); return; }
      const v = fv(el);
      v.defaultLocId = +v.defaultLocId || 1;
      const body = Object.assign({}, S.settings, { social: Object.assign({}, S.settings.social || {}, v) });
      try { await api('POST', '/api/settings', body); await reload(); toast(t('Connections saved')); }
      catch (e) { const er = $('#soc-err'); if (er) er.textContent = e.message; toast(e.message, true); }
    };
    const firstProd = S.products.find(p => p.active && p.variants.length);
    const sampleItem = firstProd ? `${firstProd.variants[0].sku || firstProd.name} x2` : 'SKU-00001 x2';
    $$('[data-smp]', el).forEach(b => b.onclick = () => {
      const k = b.dataset.smp;
      if (k === 'wa') {
        $('#ts-ch').value = 'whatsapp'; $('#ts-name').value = 'Amali Fernando';
        $('#ts-msg').value = `Name: Amali Fernando\nPhone: 0774567890\nAddress: 22 Lake Road, Kandy\nCity: Kandy\nOrder: ${sampleItem}\nPayment: COD`;
      } else if (k === 'fb') {
        $('#ts-ch').value = 'facebook'; $('#ts-name').value = 'Nuwan Perera';
        $('#ts-msg').value = `Nuwan Perera\n0712345678\nNo 15 Station Rd, Negombo\n${sampleItem}\nBank transfer`;
      } else {
        $('#ts-ch').value = 'instagram'; $('#ts-name').value = 'Dilani Silva';
        $('#ts-msg').value = `Hi I want ${sampleItem}\nName: Dilani Silva\nMobile: 0769876543\n48 Havelock Rd, Colombo 05`;
      }
    });
    const tg = $('#ts-go'); if (tg) tg.onclick = async () => {
      const r = await act(() => api('POST', '/api/social/test', { channel: $('#ts-ch').value, senderName: $('#ts-name').value, message: $('#ts-msg').value }));
      if (!r) return;
      u.tab = 'inbox'; u.filter = r.orders > 0 ? 'auto_order' : 'new';
      await reload();
      toast(r.orders > 0 ? t('Auto-created a New Order from social message!') : t('Loaded into Live Inbox!'));
    };
  }
};
