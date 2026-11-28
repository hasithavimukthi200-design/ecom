'use strict';
// ====== Settings ======
PAGES.settings = {
  title: 'Settings',
  render() {
    const u = UI.settings || (UI.settings = { tab: 'business' });
    const tabs = [['business', 'Business & tax'], ['printing', 'Printing'], ['channels', 'Channels & commission'], ['loyalty', 'Loyalty & messages'], ['users', 'Users'], ['data', 'Data & backup']];
    return `<div class="chips" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button class="chip ${u.tab === k ? 'on' : ''}" data-tab="${k}">${t(l)}</button>`).join('')}</div><div class="card" style="max-width:900px">${this['tab_' + u.tab]()}</div>`;
  },
  tab_business() {
    const s = S.settings;
    return `<div class="row">${fld('Business name', `<input name="businessName" value="${esc(s.businessName)}">`)}${fld('Phone', `<input name="phone" value="${esc(s.phone)}">`)}${fld('Email', `<input name="email" value="${esc(s.email)}">`)}</div>
    ${fld('Address', `<textarea name="address" rows="2">${esc(s.address)}</textarea>`)}
    <div class="fld"><label>${t('Logo')}</label><div class="flex">${s.logo ? `<img src="${esc(s.logo)}" style="height:48px;background:#fff;border:1px solid var(--line);border-radius:6px">` : ''}<input type="file" id="logo" accept="image/*"><button class="link" id="logo-x">${t('Remove logo')}</button></div></div>
    <h2 class="sp14">${t('Currency & tax')}</h2><div class="row">${fld('Currency symbol', `<input name="currency" value="${esc(s.currency)}">`)}${fld('VAT registration no.', `<input name="vatNo" value="${esc(s.vatNo)}">`)}${fld('VAT rate %', `<input name="vatRate" type="number" min="0" max="100" step="0.01" value="${s.vatRate}">`)}</div>
    <label class="chk"><input type="checkbox" name="vatEnabled" ${s.vatEnabled ? 'checked' : ''}> ${t('Charge VAT on orders (shows as TAX INVOICE)')}</label><label class="chk"><input type="checkbox" name="vatInclusive" ${s.vatInclusive ? 'checked' : ''}> ${t('Prices already include VAT')}</label>
    <h2 class="sp14">${t('Stock & warranty')}</h2><div class="row">${fld('Default warranty for new products (months)', `<input name="warrantyMonths" type="number" min="0" step="1" value="${s.warrantyMonths}">`)}${fld('Default credit terms (days)', `<input name="creditDays" type="number" min="0" step="1" value="${s.creditDays ?? 14}">`)}${fld('Default language', `<select name="defaultLang"><option value="en" ${s.defaultLang === 'en' ? 'selected' : ''}>English</option><option value="si" ${s.defaultLang === 'si' ? 'selected' : ''}>සිංහල</option></select>`)}</div>
    <div class="row">${fld('Order number prefix', `<input name="orderPrefix" value="${esc(s.orderPrefix)}">`)}${fld('Quotation prefix', `<input name="quoPrefix" value="${esc(s.quoPrefix || 'QUO-')}">`)}${fld('PO prefix', `<input name="poPrefix" value="${esc(s.poPrefix || 'PO-')}">`)}${fld('GRN prefix', `<input name="grnPrefix" value="${esc(s.grnPrefix || 'GRN-')}">`)}${fld('Invoice prefix', `<input name="invPrefix" value="${esc(s.invPrefix || 'INV-')}">`)}</div>
    <label class="chk"><input type="checkbox" name="allowNegative" ${s.allowNegative ? 'checked' : ''}> ${t('Allow selling when stock is 0 (stock goes negative)')}</label>${this.saveBtn()}`;
  },
  tab_printing() {
    const s = S.settings;
    const lblOpts = [
      ['80x50', '80 x 50 mm (Barcode Printer)'],
      ['58x40', '58 x 40 mm (Barcode Printer)'],
      ['50x25', '50 x 25 mm (Mini Barcode Sticker)'],
      ['100x100', '100 x 100 mm (Thermal Label)'],
      ['4x6', '4 x 6 inch / 100 x 150 mm (Shipping Thermal)'],
      ['A6', 'A6 (105 x 148 mm)'],
      ['A5', 'A5 (148 x 210 mm)']
    ];
    return `<div class="row">${fld('Thermal receipt paper', `<select name="thermalWidth"><option value="80" ${s.thermalWidth === 80 ? 'selected' : ''}>80 mm</option><option value="58" ${s.thermalWidth === 58 ? 'selected' : ''}>58 mm</option></select>`)}${fld('Packing / shipping label size (Barcode printer)', `<select name="labelSize">${lblOpts.map(([k, l]) => `<option value="${k}" ${s.labelSize === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}${fld('Invoice heading', `<input name="invTitle" value="${esc(s.invTitle)}" maxlength="30">`)}</div>
    ${fld('Invoice / receipt footer text', `<textarea name="invFooter" rows="3">${esc(s.invFooter)}</textarea>`)}
    <div class="hint">${t('In the print window choose your barcode/thermal printer and set "Margins: None" and Scale: 100%.')}</div>${this.saveBtn()}`;
  },
  tab_channels() {
    const s = S.settings;
    return `<div class="hint">${t('Commission % and fixed fee per order are used in profit reports (e.g. Daraz).')}</div><div id="chs">${s.channels.map((c, i) => `<div class="row" style="align-items:end" data-ch="${i}"><div class="fld"><label>${t('Channel name')}</label><input data-k="name" value="${esc(c.name)}"></div><div class="fld"><label>${t('Commission %')}</label><input data-k="commission" type="number" min="0" max="100" step="0.01" value="${c.commission}"></div><div class="fld"><label>${t('Fixed fee / order')}</label><input data-k="fixedFee" type="number" min="0" step="0.01" value="${c.fixedFee}"></div><div class="fld"><button class="btn sm bad" data-rm="${i}">${t('Remove')}</button></div></div>`).join('')}</div>
    <button class="btn sm" id="ch-add">+ ${t('Add channel')}</button>${this.saveBtn()}`;
  },
  tab_loyalty() {
    const s = S.settings;
    return `<h2>${t('Loyalty points')}</h2><div class="row">${fld('Spend this much (Rs.) to earn 1 point (0 = off)', `<input name="loyaltyEarnPer" type="number" min="0" step="1" value="${s.loyaltyEarnPer}">`)}${fld('Value of 1 point when redeemed (Rs.)', `<input name="loyaltyValue" type="number" min="0" step="0.01" value="${s.loyaltyValue}">`)}</div>
    <h2 class="sp14">${t('WhatsApp messages')}</h2><div class="hint">${t('Placeholders')}: {name} {order} {invoice} {total} {business} {courier} {waybill} {cod}</div>
    ${fld('Order confirmation (English)', `<textarea name="waConfirm" rows="2">${esc(s.waConfirm)}</textarea>`)}${fld('Packed / ready (English)', `<textarea name="waPacked" rows="2">${esc(s.waPacked || '')}</textarea>`)}${fld('Shipped / tracking (English)', `<textarea name="waShipped" rows="2">${esc(s.waShipped)}</textarea>`)}${fld('Delivered (English)', `<textarea name="waDelivered" rows="2">${esc(s.waDelivered || '')}</textarea>`)}
    ${fld('Order confirmation (Sinhala)', `<textarea name="waConfirmSi" rows="2">${esc(s.waConfirmSi)}</textarea>`)}${fld('Packed / ready (Sinhala)', `<textarea name="waPackedSi" rows="2">${esc(s.waPackedSi || '')}</textarea>`)}${fld('Shipped / tracking (Sinhala)', `<textarea name="waShippedSi" rows="2">${esc(s.waShippedSi)}</textarea>`)}${fld('Delivered (Sinhala)', `<textarea name="waDeliveredSi" rows="2">${esc(s.waDeliveredSi || '')}</textarea>`)}${this.saveBtn()}`;
  },
  tab_users() {
    return `<div class="bar"><button class="btn pri" id="u-new">+ ${t('New user')}</button></div><table><thead><tr><th>${t('Name')}</th><th>${t('Username')}</th><th>${t('Role')}</th><th>${t('Status')}</th></tr></thead><tbody>${S.users.map(x => `<tr class="click" data-u="${x.id}"><td><b>${esc(x.name)}</b></td><td>${esc(x.login)}</td><td>${x.role === 'admin' ? t('Owner / Admin') : t('Sales staff')}</td><td>${x.active ? `<span class="badge b-ok">${t('Active')}</span>` : `<span class="badge">${t('Off')}</span>`}</td></tr>`).join('')}</tbody></table>
    <h2 class="sp14">${t('My password')}</h2><div class="row">${fld('Current password', '<input type="password" id="pw0" autocomplete="current-password">')}${fld('New password', '<input type="password" id="pw1" autocomplete="new-password">')}</div><button class="btn" id="pw-save">${t('Change password')}</button>
    <div class="hint sp14">${t('Sales staff can create and process orders, manage customers and view stock - but cannot see costs, profit, reports or settings.')}</div>`;
  },
  tab_data() {
    const a = S.app;
    if (a.mode === 'web') {
      return `<h2>${t('Server data & Excel export')}</h2><p class="hint">${t('Data is saved on the web server. You can download a full Excel workbook or create/restore backups below.')}</p>
      <div class="flex wrap"><button class="btn" id="d-xl">${t('Download Excel')}</button><button class="btn" id="d-bk">${t('Backup now')}</button><button class="btn" id="d-rs">${t('Restore a backup')}</button></div>
      <h2 class="sp14">${t('About')}</h2><div class="muted">${esc(a.name)} v${esc(a.version)} (Web)</div>`;
    }
    return `<h2>${t('Where your data is saved')}</h2><p><code>${esc(a.dataDir)}</code></p><p class="hint">${t('Everything is saved automatically (data.json + LumiereSoftEcom.xlsx for Excel). Put this folder inside OneDrive / Google Drive / Box to keep a cloud copy.')}</p>
    <div class="flex wrap"><button class="btn" id="d-folder">${t('Change data folder')}</button><button class="btn" id="d-xl">${t('Download Excel')}</button><button class="btn" id="d-bk">${t('Backup now')}</button><button class="btn" id="d-rs">${t('Restore a backup')}</button></div>
    <h2 class="sp14">${t('Cloud backup location (Box Drive, Google Drive, OneDrive)')}</h2>
    <p>${a.backupDir ? `<code>${esc(a.backupDir)}</code>` : `<span class="muted">${t('Not configured')}</span>`}</p>
    <p class="hint">${t('Automatically saves a copy of your Excel workbook (.xlsx) and daily backups to your cloud drive folder.')}</p>
    <div id="cd-list" class="chips" style="margin-bottom:10px"></div>
    <div class="flex wrap"><input id="cd-path" style="flex:1;min-width:240px" placeholder="e.g. G:\\My Drive or C:\\Users\\You\\Box" value="${esc(a.backupDir || '')}"><button class="btn" id="cd-browse">${t('Browse...')}</button><button class="btn pri" id="cd-save">${t('Save cloud folder')}</button>${a.backupDir ? `<button class="btn bad" id="cd-clear">${t('Clear')}</button>` : ''}</div>
    <h2 class="sp14">${t('Use on other computers (same Wi-Fi / LAN)')}</h2>
    <label class="chk"><input type="checkbox" id="lan" ${a.lan ? 'checked' : ''}> ${t('Allow other computers in this network to open the app')}</label>
    <div class="hint">${t('Restart the app after changing this. Other computers open:')} ${a.urls.length ? a.urls.map(x => `<code>${esc(x)}</code>`).join(' ') : ''}<br>${t('You may need to allow the app in Windows Firewall. All computers must be on the same network.')}</div>
    <h2 class="sp14">${t('About')}</h2><div class="muted">${esc(a.name)} v${esc(a.version)}</div>`;
  },
  saveBtn() { return `<div class="sp14"><button class="btn pri" id="s-save">${t('Save settings')}</button> <span class="err-t" id="s-err"></span></div>`; },
  mount(el) {
    const u = UI.settings;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { u.tab = b.dataset.tab; render(); });
    const save = async (patch) => {
      const body = Object.assign({}, S.settings, patch);
      try { await api('POST', '/api/settings', body); await reload(); toast(t('Settings saved')); } catch (e) { const x = $('#s-err'); if (x) x.textContent = e.message; toast(e.message, true); }
    };
    const sb = $('#s-save');
    if (sb) sb.onclick = () => {
      const v = fv($('.card', el)), p = {};
      const nums = ['vatRate', 'warrantyMonths', 'creditDays', 'thermalWidth', 'loyaltyEarnPer', 'loyaltyValue'];
      for (const k in v) { if (k === '' ) continue; p[k] = nums.includes(k) ? num(v[k]) : v[k]; }
      if (u.tab === 'channels') {
        p.channels = $$('[data-ch]', el).map(r => { const i = +r.dataset.ch, o = S.settings.channels[i]; return { key: o.key, name: $('[data-k=name]', r).value, commission: num($('[data-k=commission]', r).value), fixedFee: num($('[data-k=fixedFee]', r).value) }; });
        (UI.newCh || []).forEach(c => p.channels.push(c)); UI.newCh = [];
        // newly added rows have empty keys (server derives key from name)
      }
      if (UI.logoData !== undefined) { p.logo = UI.logoData; UI.logoData = undefined; }
      save(p);
    };
    const lg = $('#logo'); if (lg) lg.onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 1.5e6) { toast(t('Logo is too large (max 1.5 MB)'), true); return; }
      const r = new FileReader(); r.onload = () => { UI.logoData = r.result; toast(t('Logo selected - press Save settings')); }; r.readAsDataURL(f);
    };
    const lx = $('#logo-x'); if (lx) lx.onclick = () => { UI.logoData = ''; toast(t('Logo will be removed - press Save settings')); };
    const ca = $('#ch-add'); if (ca) ca.onclick = () => {
      const chs = $$('[data-ch]', el).map(r => { const i = +r.dataset.ch, o = S.settings.channels[i]; return { key: o.key, name: $('[data-k=name]', r).value, commission: num($('[data-k=commission]', r).value), fixedFee: num($('[data-k=fixedFee]', r).value) }; });
      chs.push({ key: '', name: 'New channel', commission: 0, fixedFee: 0 });
      api('POST', '/api/settings', Object.assign({}, S.settings, { channels: chs })).then(reload).catch(e => toast(e.message, true));
    };
    $$('[data-rm]', el).forEach(b => b.onclick = () => {
      const chs = S.settings.channels.filter((_, i) => i !== +b.dataset.rm);
      act(() => api('POST', '/api/settings', Object.assign({}, S.settings, { channels: chs })), 'Settings saved').then(r => { if (r) reload(); });
    });
    const un = $('#u-new'); if (un) un.onclick = () => userDlg();
    $$('[data-u]', el).forEach(r => r.onclick = () => userDlg(+r.dataset.u));
    const pw = $('#pw-save'); if (pw) pw.onclick = async () => { const r = await act(() => api('POST', '/api/password', { old: $('#pw0').value, new: $('#pw1').value }), 'Password changed'); if (r) { $('#pw0').value = ''; $('#pw1').value = ''; } };
    const df = $('#d-folder'); if (df) df.onclick = folderDlg;
    const dx = $('#d-xl'); if (dx) dx.onclick = () => { location.href = '/api/export.xlsx'; };
    const db = $('#d-bk'); if (db) db.onclick = async () => { const r = await act(() => api('POST', '/api/backup')); if (r) toast(t('Backup saved') + ': ' + r.name + (r.cloudSynced ? ' (+ Cloud)' : '')); };
    const dr = $('#d-rs'); if (dr) dr.onclick = restoreDlg;
    const lan = $('#lan'); if (lan) lan.onchange = async () => { const r = await act(() => api('POST', '/api/lan', { on: lan.checked })); if (r) toast(t('Restart the app for this to take effect')); };
    if (u.tab === 'data' && S.app.mode !== 'web') {
      const cdList = $('#cd-list'), cdPath = $('#cd-path');
      api('GET', '/api/clouddrives').then(list => {
        if (!cdList || !list || !list.length) return;
        cdList.innerHTML = list.map(d => `<button class="chip" data-cd="${esc(d.path)}">${esc(d.label)}: ${esc(d.path)}</button>`).join('');
        $$('[data-cd]', cdList).forEach(b => b.onclick = () => { if (cdPath) cdPath.value = b.dataset.cd; });
      }).catch(() => {});
      const br = $('#cd-browse'); if (br) br.onclick = async () => {
        const r = await act(() => api('POST', '/api/pickfolder'));
        if (r && r.path && cdPath) cdPath.value = r.path;
      };
      const sv = $('#cd-save'); if (sv) sv.onclick = async () => {
        const p = cdPath ? cdPath.value.trim() : '';
        if (!p) { toast(t('Select or enter a cloud folder path'), true); return; }
        const r = await act(() => api('POST', '/api/backupdir', { path: p }));
        if (r) { await reload(); toast(t('Cloud backup folder saved and synced')); }
      };
      const cl = $('#cd-clear'); if (cl) cl.onclick = async () => {
        const r = await act(() => api('POST', '/api/backupdir', { path: '' }));
        if (r) { await reload(); toast(t('Cloud backup disabled')); }
      };
    }
  }
};

function userDlg(id) {
  const x = id ? S.users.find(u => u.id === id) : { id: 0, name: '', login: '', role: 'sales', active: true };
  const m = modal({ title: id ? esc(x.name) : t('New user'), body: `<div class="row">${fld('Name', `<input name="name" value="${esc(x.name)}">`)}${fld('Username', `<input name="login" value="${esc(x.login)}" autocomplete="off">`)}</div><div class="row">${fld('Role', `<select name="role"><option value="sales" ${x.role === 'sales' ? 'selected' : ''}>${t('Sales staff')}</option><option value="admin" ${x.role === 'admin' ? 'selected' : ''}>${t('Owner / Admin')}</option></select>`)}${fld(id ? 'New password (leave empty to keep)' : 'Password', '<input name="password" type="password" autocomplete="new-password">')}</div><label class="chk"><input type="checkbox" name="active" ${x.active ? 'checked' : ''}> ${t('Active')}</label><div class="err-t" id="e"></div>`, foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Save')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => { const v = fv(m.el); v.id = x.id; try { await api('POST', '/api/users', v); m.close(); await reload(); toast(t('Saved')); } catch (e) { m.q('#e').textContent = e.message; } };
}
function folderDlg() {
  const m = modal({ title: t('Change data folder'), body: `<p class="hint">${t('Type the full folder path, e.g. C:\\Users\\You\\OneDrive\\LumiereEcom. Your current data will be copied there.')}</p>${fld('Folder path', `<input name="p" value="${esc(S.app.dataDir)}">`)}<div class="err-t" id="e"></div>`, foot: `<button class="btn" data-c>${t('Cancel')}</button><button class="btn pri" data-ok>${t('Change')}</button>` });
  m.q('[data-c]').onclick = m.close;
  m.q('[data-ok]').onclick = async () => {
    const p = m.q('[name=p]').value;
    try {
      let r = await api('POST', '/api/datafolder', { path: p });
      if (r.exists) {
        const use = await confirmBox(t('That folder already has Lumiere data.\n\nOK = use the data that is there (you will sign in again).\nCancel = replace it with your current data.'), t('Use existing data'));
        r = await api('POST', '/api/datafolder', { path: p, mode: use ? 'use' : 'copy' });
        if (use) { m.close(); S = null; bootLogin(); return; }
      }
      m.close(); await reload(); toast(t('Data folder changed'));
    } catch (e) { m.q('#e').textContent = e.message; }
  };
}
async function restoreDlg() {
  const list = await act(() => api('GET', '/api/backups')); if (!list) return;
  const m = modal({ title: t('Restore a backup'), body: list.length ? `<p class="hint">${t('Your current data is saved as a "before-restore" backup first.')}</p><table>${list.map(b => `<tr><td>${esc(b.name)} ${b.cloud ? '<span class="badge b-ok">Cloud</span>' : ''}</td><td class="muted">${esc(b.time)}</td><td class="num"><button class="btn sm" data-rs="${esc(b.name)}">${t('Restore')}</button></td></tr>`).join('')}</table>` : empty('No backups yet.') });
  $$('[data-rs]', m.el).forEach(b => b.onclick = async () => { if (await confirmBox(t('Restore this backup? Everything entered after it will be replaced.') + '\n' + b.dataset.rs)) { const r = await act(() => api('POST', '/api/restore', { name: b.dataset.rs })); if (r) { m.close(); S = null; bootLogin(); } } });
}
