'use strict';
// ====== boot / login ======
async function bootLogin() {
  let b;
  try { b = await api('GET', '/api/boot'); } catch (e) { $('#app').innerHTML = `<div class="login"><div class="card">${esc(e.message)}</div></div>`; return; }
  if (!localStorage.getItem('lse_lang') && b.lang) { LANG = b.lang; }
  if (typeof applyTheme === 'function') applyTheme(THEME);
  const logo = `<img src="logo.jpg" alt="">`;
  const setup = b.needSetup;
  $('#app').innerHTML = `<div class="login"><div class="card"><div class="logo">${logo}</div><h1 style="text-align:center;font-size:20px;letter-spacing:.5px">LUMISOFT <span style="color:var(--pri)">ECOM</span></h1>
    <p class="muted" style="text-align:center;margin:4px 0 18px">${setup ? t('Welcome! Create the Owner / Admin account to begin.') : esc(b.business)}</p>
    <form id="lf">${setup ? fld('Business name', '<input name="business" placeholder="My Online Store">') + fld('Your name', '<input name="name">') : ''}
      ${fld('Username', '<input name="login" autocomplete="username" required>')}${fld('Password', '<input name="password" type="password" autocomplete="current-password" required>')}
      <div class="err-t" id="le"></div><button class="btn pri" style="width:100%;padding:10px">${setup ? t('Create account') : t('Sign in')}</button></form>
    <div class="seg" style="margin:14px auto 0;display:flex;justify-content:center;width:max-content"><button data-l="en" class="${LANG === 'en' ? 'on' : ''}">EN</button><button data-l="si" class="${LANG === 'si' ? 'on' : ''}">සිං</button><button data-l="ta" class="${LANG === 'ta' ? 'on' : ''}">தமிழ்</button></div></div></div>`;
  $$('.seg button').forEach(x => x.onclick = () => { LANG = x.dataset.l; try { localStorage.setItem('lse_lang', LANG); } catch (e) {} bootLogin(); });
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    const v = fv($('#lf'));
    try {
      await api('POST', setup ? '/api/setup' : '/api/login', v);
      await reload();
      if (S.me.lang && !localStorage.getItem('lse_lang')) LANG = S.me.lang;
      if (!location.hash) location.hash = '#/dashboard';
      if (setup) { UI.settings = { tab: 'business' }; location.hash = '#/settings'; toast(t('Set your business details, logo and tax here first')); }
    } catch (err) { $('#le').textContent = err.message; }
  };
  const first = $('#lf input'); if (first) first.focus();
}

(async function init() {
  document.documentElement.lang = (LANG === 'si' || LANG === 'ta') ? LANG : 'en';
  if (typeof applyTheme === 'function') applyTheme(THEME);
  try { S = await api('GET', '/api/state'); index(); if (!localStorage.getItem('lse_theme') && S.settings.theme) applyTheme(S.settings.theme); render(); } catch (e) { bootLogin(); }
})();
