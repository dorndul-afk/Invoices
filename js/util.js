// ตัวช่วยพื้นฐาน: สร้าง DOM แบบปลอดภัย (ไม่ใช้ innerHTML กับข้อมูลผู้ใช้), toast, modal, จัดรูปแบบตัวเลข
(function () {
  'use strict';
  const U = (window.U = {});

  const PROP_KEYS = new Set(['value', 'checked', 'disabled', 'selected', 'id', 'htmlFor']);
  U.el = function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
        else if (PROP_KEYS.has(k)) n[k] = v;
        else n.setAttribute(k, v === true ? '' : String(v));
      }
    }
    const add = (c) => {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else n.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return n;
  };
  const el = U.el;

  // ไอคอน (stroke) — path เป็นค่าคงที่ ไม่ใช่ข้อมูลผู้ใช้
  const ICONS = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    cart: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6M9 20.5a.5.5 0 1 0 0 .01M17 20.5a.5.5 0 1 0 0 .01',
    box: 'M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8',
    inbox: 'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6l2-8z',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10',
    mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
    camera: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    x: 'M6 6l12 12M18 6L6 18',
    check: 'M5 13l4 4L19 7',
    upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4',
    download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
    pin: 'M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    logout: 'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 8l4 4-4 4M19 12H9',
    alert: 'M12 3l10 18H2L12 3zM12 10v5M12 18v.01',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
    trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
    chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-8',
    wifioff: 'M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5-2.6M19 12.9a10 10 0 0 0-2.6-1.9M12 20h.01'
  };
  U.icon = function (name, size) {
    const s = size || 22;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', s);
    svg.setAttribute('height', s);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICONS[name] || ICONS.box);
    svg.appendChild(p);
    return svg;
  };

  // ---------- รูปแบบตัวเลข ----------
  const nf = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
  U.num = (n) => nf.format(Number(n) || 0);
  U.money = (n) => '฿' + nf.format(Number(n) || 0);
  U.uid = () => 'S' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 8).toUpperCase();
  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
  U.safeImg = (u) => (typeof u === 'string' && (/^https:\/\/(drive\.google\.com|www\.cpmeiji\.com)\//.test(u) || /^data:image\/(jpeg|png|webp);base64,/.test(u))) ? u : '';

  const loaded = {};
  U.loadScript = (src) => loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('โหลด ' + src + ' ไม่สำเร็จ')); };
    document.head.appendChild(s);
  }));

  // ---------- Toast ----------
  U.toast = function (msg, type) {
    let box = document.getElementById('toasts');
    if (!box) { box = el('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.appendChild(box); }
    const t = el('div', { class: 'toast ' + (type || '') , role: 'status' }, msg);
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, type === 'err' ? 5000 : 2600);
  };

  // ---------- Modal ----------
  U.modal = function ({ title, body, actions, onClose, wide }) {
    const prevFocus = document.activeElement;
    const overlay = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'dialog' });
    const close = () => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      document.body.classList.remove('noscroll');
      if (onClose) onClose();
      if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* ignore */ }
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const sheet = el('div', { class: 'sheet' + (wide ? ' wide' : '') },
      el('div', { class: 'sheet-head' },
        el('h2', { text: title || '' }),
        el('button', { class: 'icon-btn', 'aria-label': 'ปิด', onclick: close }, U.icon('x'))),
      el('div', { class: 'sheet-body' }, body),
      actions && actions.length ? el('div', { class: 'sheet-foot' }, actions) : null);
    overlay.appendChild(sheet);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    document.body.classList.add('noscroll');
    const first = sheet.querySelector('input,select,textarea,button.primary');
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 50);
    return { close, sheet };
  };

  U.confirm = (title, text, okLabel) => new Promise((resolve) => {
    let done = false;
    const m = U.modal({
      title, body: el('p', { text }),
      onClose: () => { if (!done) resolve(false); },
      actions: [
        el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'),
        el('button', { class: 'btn primary', onclick: () => { done = true; m.close(); resolve(true); } }, okLabel || 'ยืนยัน')
      ]
    });
  });

  // ---------- Busy overlay ----------
  let busyCount = 0;
  U.busy = async function (fn) {
    busyCount++;
    document.body.classList.add('busy');
    try { return await fn(); } finally { if (--busyCount === 0) document.body.classList.remove('busy'); }
  };

  // ---------- ฟอร์ม ----------
  U.field = function (label, input, hint) {
    const id = 'f' + Math.random().toString(36).slice(2, 8);
    input.id = id;
    return el('div', { class: 'field' }, el('label', { htmlFor: id }, label), input, hint ? el('small', { text: hint }) : null);
  };
  U.empty = (icon, text) => el('div', { class: 'empty' }, U.icon(icon, 36), el('p', { text }));
})();
