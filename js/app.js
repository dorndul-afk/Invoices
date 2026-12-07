// เปลือกแอป: ล็อกอิน เมนู เราเตอร์ บิลค้างส่ง สถานะออนไลน์ ติดตั้ง PWA
(function () {
  'use strict';
  const { el, icon } = U;
  const CFG = window.APP_CONFIG;
  const App = (window.App = {});
  App.state = { products: [], customers: [], cart: [], recv: [], po: null, meta: null, lastCustomer: '', dashDays: 30, tier: 'price' };
  App.installPrompt = null;

  // ---------- บิลค้างส่ง (เน็ตหลุดระหว่างขาย) ----------
  const PKEY = 'meiji.pending.v1';
  App.pending = {
    get() { try { return JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { return null; } },
    set(s) { try { localStorage.setItem(PKEY, JSON.stringify(s)); } catch (e) { /* ignore */ } window.dispatchEvent(new Event('pending-changed')); },
    clear() { try { localStorage.removeItem(PKEY); } catch (e) { /* ignore */ } window.dispatchEvent(new Event('pending-changed')); }
  };
  /** ส่งบิล: สำเร็จ=true, เน็ตหลุด=เก็บไว้ส่งใหม่ (sale_id เดิมกันบิลซ้ำ), ข้อผิดพลาดอื่น=แจ้งแล้วคืน false */
  App.sendSale = async function (sale) {
    App.pending.set(sale);
    try {
      const r = await U.busy(() => API.call('sell', sale));
      App.pending.clear();
      await App.refreshProducts();
      U.modal({ title: 'บันทึกการขายแล้ว', body: el('div', { class: 'center' }, el('div', { class: 'big-check' }, icon('check', 40)), el('p', { class: 'big-money', text: U.money(r.total != null ? r.total : sale._total) }), el('p', { class: 'muted', text: 'เลขบิล ' + sale.sale_id + (r.duplicate ? ' (เคยบันทึกไว้แล้ว)' : '') })),
        actions: [el('button', { class: 'btn primary', onclick: (e) => e.target.closest('.overlay').querySelector('.icon-btn').click() }, 'ขายบิลใหม่')] });
      renderBanner();
      return true;
    } catch (e) {
      if (e.code === 'network') { U.toast('ส่งไม่สำเร็จ เก็บบิลไว้ในเครื่อง จะส่งใหม่อัตโนมัติเมื่อออนไลน์', 'warn'); }
      else { App.pending.clear(); U.toast(e.message, 'err'); }
      renderBanner();
      return false;
    }
  };

  App.refreshProducts = async function () {
    const [p, c] = await Promise.all([API.call('getProducts'), API.call('getCustomers')]);
    App.state.products = p; App.state.customers = c;
  };

  // ---------- โครงหน้า ----------
  const root = document.getElementById('app');
  const NAV = [
    { id: 'dash', label: 'ภาพรวม', icon: 'chart', roles: ['admin', 'sales', 'stock'] },
    { id: 'sell', label: 'ขาย', icon: 'cart', roles: ['admin', 'sales'] },
    { id: 'orders', label: 'สั่งซื้อ', icon: 'inbox', roles: ['admin', 'sales', 'stock'] },
    { id: 'products', label: 'สินค้า', icon: 'box', roles: ['admin', 'sales', 'stock'] },
    { id: 'more', label: 'อื่นๆ', icon: 'more', roles: ['admin', 'sales', 'stock'] }
  ];
  let main, bannerBox, nav;

  function renderBanner() {
    if (!bannerBox) return;
    bannerBox.replaceChildren();
    if (!navigator.onLine) bannerBox.appendChild(el('div', { class: 'banner warn' }, icon('wifioff', 18), 'ออฟไลน์ — บันทึกรายการไม่ได้จนกว่าจะต่ออินเทอร์เน็ต'));
    if (API.demo) bannerBox.appendChild(el('div', { class: 'banner info' }, 'โหมดเดโม: ข้อมูลอยู่ในเครื่องนี้เท่านั้น · ใส่ API_URL ใน js/config.js เพื่อเชื่อม Google Sheet'));
    if (Media.inAppBrowser()) bannerBox.appendChild(el('div', { class: 'banner warn' }, icon('alert', 18), 'คุณเปิดผ่านแอปอื่น (เช่น LINE) — กล้อง/ไมค์อาจใช้ไม่ได้ ให้กดเมนู ⋮ แล้ว "เปิดด้วยเบราว์เซอร์"'));
    const p = App.pending.get();
    if (p) bannerBox.appendChild(el('div', { class: 'banner err' }, icon('alert', 18), el('span', {}, 'มีบิลค้างส่ง ' + U.money(p._total) + ' '),
      el('button', { class: 'btn sm', type: 'button', onclick: () => retryPending() }, 'ส่งใหม่'),
      el('button', { class: 'btn sm', type: 'button', onclick: async () => { if (await U.confirm('ยกเลิกบิลค้างส่ง', 'บิลนี้จะไม่ถูกบันทึกในระบบ ยืนยัน?', 'ยกเลิกบิล')) { App.pending.clear(); renderBanner(); App.render(); } } }, 'ยกเลิกบิล')));
  }
  async function retryPending() { const p = App.pending.get(); if (p) { await App.sendSale(p); App.render(); } }

  App.render = function () {
    if (!main || !API.session) return;
    const role = API.session.user.role;
    const allowed = NAV.filter((n) => n.roles.includes(role)).map((n) => n.id).concat(['import']);
    let id = (location.hash.replace('#/', '') || '').split('?')[0];
    if (!allowed.includes(id)) id = NAV.find((n) => n.roles.includes(role)).id;
    if (id === 'import' && !['admin', 'stock'].includes(role)) id = 'products';
    nav.querySelectorAll('a').forEach((a) => { const on = a.dataset.id === id || (id === 'import' && a.dataset.id === 'more'); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    main.replaceChildren();
    window.scrollTo(0, 0);
    try { Views[id](main); } catch (e) { console.error(e); main.appendChild(el('div', { class: 'alert err' }, icon('alert', 18), 'แสดงหน้านี้ไม่ได้: ' + e.message)); }
    renderBanner();
  };

  async function startShell() {
    const me = API.session.user;
    root.replaceChildren();
    bannerBox = el('div', { class: 'banners' });
    main = el('main', { id: 'main', tabindex: '-1' });
    nav = el('nav', { class: 'bottom-nav', 'aria-label': 'เมนูหลัก' }, NAV.filter((n) => n.roles.includes(me.role)).map((n) => el('a', { href: '#/' + n.id, 'data-id': n.id }, icon(n.icon, 24), el('span', { text: n.label }))));
    root.append(
      el('header', { class: 'topbar' }, el('div', { class: 'brand' }, el('span', { class: 'logo' }, icon('box', 20)), CFG.APP_NAME), el('div', { class: 'who' }, me.display_name)),
      bannerBox, main, nav);
    main.appendChild(el('div', { class: 'skeleton' }));
    try { await U.busy(async () => { App.state.meta = await API.call('getMeta'); await App.refreshProducts(); }); } catch (e) { if (API.session) U.toast(e.message, 'err'); }
    if (API.session) App.render();
  }

  // ---------- ล็อกอิน ----------
  function loginScreen() {
    root.replaceChildren();
    const user = el('input', { type: 'text', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', placeholder: 'ชื่อผู้ใช้', value: localStorage.getItem('meiji.lastuser') || '' });
    const pin = el('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '8', autocomplete: 'current-password', placeholder: 'PIN' });
    const err = el('div', { class: 'form-err', role: 'alert' });
    const btn = el('button', { class: 'btn primary lg', type: 'submit' }, 'เข้าสู่ระบบ');
    const form = el('form', { class: 'login-card', onsubmit: async (ev) => {
      ev.preventDefault(); err.textContent = ''; btn.disabled = true;
      try {
        await API.login(user.value.trim(), pin.value);
        try { localStorage.setItem('meiji.lastuser', user.value.trim()); } catch (e) { /* ignore */ }
        App.state.cart = []; App.state.recv = []; App.state.po = null; startShell();
      } catch (e) { err.textContent = e.message; pin.value = ''; pin.focus(); } finally { btn.disabled = false; }
    } },
      el('div', { class: 'logo big' }, icon('box', 34)),
      el('h1', { text: CFG.APP_NAME }), el('p', { class: 'muted', text: 'ระบบขายและสต็อก' }),
      U.field('ชื่อผู้ใช้', user), U.field('PIN', pin), err, btn,
      API.demo ? el('div', { class: 'demo-hint' }, el('b', { text: 'โหมดเดโม' }), ' ลองเข้าด้วย ', el('code', { text: 'admin / 246810' }), ' (ขาย: sales / 135790, คลัง: stock / 975310)') : null,
      Media.inAppBrowser() ? el('div', { class: 'banner warn' }, 'เปิดผ่านแอปอื่น (เช่น LINE) กล้อง/ไมค์อาจใช้ไม่ได้ — เปิดด้วย Chrome/Safari') : null);
    root.appendChild(el('div', { class: 'login-wrap' }, form));
    (user.value ? pin : user).focus();
  }

  App.logout = function () {
    API.logout(); App.state.cart = []; App.state.recv = []; App.state.po = null; App.state.products = [];
    location.hash = ''; loginScreen();
  };

  window.addEventListener('session-expired', () => { U.toast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'warn'); loginScreen(); });
  window.addEventListener('hashchange', () => { if (API.session && main) App.render(); });
  window.addEventListener('online', () => { renderBanner(); if (App.pending.get() && API.session) retryPending(); });
  window.addEventListener('offline', renderBanner);
  window.addEventListener('pending-changed', renderBanner);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); App.installPrompt = e; });

  // ออกจากระบบอัตโนมัติเมื่อ token หมดอายุตามเวลาในเครื่อง
  setInterval(() => { if (API.session && API.session.exp < Date.now()) { API.logout(); loginScreen(); U.toast('เซสชันหมดอายุ', 'warn'); } }, 60000);

  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
    navigator.serviceWorker && navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  if (API.session) startShell(); else loginScreen();
})();
