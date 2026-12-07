// หน้า "อื่นๆ": บัญชี เปลี่ยน PIN จัดการผู้ใช้ (admin) ติดตั้งแอป ออกจากระบบ
(function () {
  'use strict';
  const { el, icon } = U;
  window.Views = window.Views || {};
  const ROLE = { admin: 'ผู้ดูแล', sales: 'พนักงานขาย', stock: 'พนักงานคลัง' };

  Views.more = function (root) {
    const me = API.session.user;
    const items = [];
    if (['admin', 'stock'].includes(me.role)) items.push(row('upload', 'นำเข้าสินค้าจากไฟล์', 'Excel / CSV', () => { location.hash = '#/import'; }));
    if (me.role === 'admin') items.push(row('chart', 'ตั้งราคาขายอัตโนมัติ', 'ต้นทุน + % สำหรับสินค้าที่ยังไม่มีราคา', () => Views.markup()));
    items.push(row('user', 'เปลี่ยน PIN ของฉัน', '', changePin));
    if (me.role === 'admin') items.push(row('user', 'จัดการผู้ใช้', 'เพิ่ม / ปิดใช้งาน / รีเซ็ต PIN', usersModal));
    if (App.installPrompt) items.push(row('download', 'ติดตั้งแอปบนหน้าจอหลัก', '', async () => { App.installPrompt.prompt(); App.installPrompt = null; App.render(); }));
    else if (/iPhone|iPad/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches) items.push(row('download', 'ติดตั้งบน iPhone', 'แตะปุ่มแชร์ใน Safari แล้วเลือก "เพิ่มลงในหน้าจอโฮม"', () => {}));
    if (API.demo) items.push(row('trash', 'รีเซ็ตข้อมูลเดโม', '', async () => { if (await U.confirm('รีเซ็ตเดโม', 'ล้างข้อมูลทดลองในเครื่องนี้และเริ่มใหม่?')) { API.resetDemo(); await App.refreshProducts(); U.toast('รีเซ็ตแล้ว', 'ok'); App.render(); } }));
    items.push(row('logout', 'ออกจากระบบ', '', () => App.logout()));
    root.append(
      el('h1', { class: 'page-title' }, 'อื่นๆ'),
      el('section', { class: 'card profile' }, el('div', { class: 'avatar' }, icon('user', 26)), el('div', {}, el('div', { class: 'p-name', text: me.display_name }), el('div', { class: 'muted', text: '@' + me.username + ' · ' + (ROLE[me.role] || me.role) }))),
      el('section', { class: 'card menu' }, items),
      el('p', { class: 'muted center small', text: window.APP_CONFIG.APP_NAME + ' v' + window.APP_CONFIG.VERSION + (API.demo ? ' · โหมดเดโม' : '') }));
  };

  function row(ic, title, sub, fn) {
    return el('button', { class: 'menu-row', type: 'button', onclick: fn }, icon(ic, 22), el('div', {}, el('div', { class: 'm-title', text: title }), sub ? el('div', { class: 'muted small', text: sub }) : null));
  }

  function pinInput(label) { return U.field(label, el('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '8', autocomplete: 'off' })); }

  function changePin() {
    const o = pinInput('PIN เดิม'), n = pinInput('PIN ใหม่ (4-8 หลัก ตัวเลข)'), c = pinInput('ยืนยัน PIN ใหม่');
    const val = (f) => f.querySelector('input').value;
    const m = U.modal({ title: 'เปลี่ยน PIN', body: el('div', { class: 'form' }, o, n, c),
      actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'), el('button', { class: 'btn primary', onclick: async () => {
        if (val(n) !== val(c)) return U.toast('PIN ใหม่ไม่ตรงกัน', 'warn');
        try { await U.busy(() => API.call('changePin', { old_pin: val(o), new_pin: val(n) })); m.close(); U.toast('เปลี่ยน PIN แล้ว', 'ok'); } catch (e) { U.toast(e.message, 'err'); }
      } }, 'บันทึก')] });
  }

  async function usersModal() {
    let users;
    try { users = await U.busy(() => API.call('listUsers')); } catch (e) { return U.toast(e.message, 'err'); }
    const list = el('div', {});
    const m = U.modal({ title: 'ผู้ใช้งาน', wide: true, body: list, actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ปิด'), el('button', { class: 'btn primary', onclick: () => edit(null) }, icon('plus', 18), 'เพิ่มผู้ใช้')] });
    function draw() {
      list.replaceChildren(...users.map((u) => el('button', { class: 'menu-row', type: 'button', onclick: () => edit(u) }, icon('user', 20),
        el('div', {}, el('div', { class: 'm-title', text: u.display_name + ' (@' + u.username + ')' }), el('div', { class: 'muted small', text: (ROLE[u.role] || u.role) + (u.active ? '' : ' · ปิดใช้งาน') })))));
    }
    draw();
    function edit(u) {
      const un = el('input', { type: 'text', maxlength: '30', value: u ? u.username : '', disabled: !!u, autocomplete: 'off', autocapitalize: 'none' });
      const dn = el('input', { type: 'text', maxlength: '60', value: u ? u.display_name : '' });
      const role = el('select', {}, Object.keys(ROLE).map((r) => el('option', { value: r, selected: u && u.role === r }, ROLE[r])));
      const pin = pinInput(u ? 'PIN ใหม่ (เว้นว่าง = ไม่เปลี่ยน)' : 'PIN เริ่มต้น (4-8 หลัก)');
      const act = el('input', { type: 'checkbox', checked: u ? u.active : true });
      const e = U.modal({ title: u ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้', body: el('div', { class: 'form' }, U.field('ชื่อผู้ใช้ (a-z 0-9)', un), U.field('ชื่อที่แสดง', dn), U.field('บทบาท', role), pin, el('label', { class: 'check' }, act, ' เปิดใช้งาน')),
        actions: [el('button', { class: 'btn', onclick: () => e.close() }, 'ยกเลิก'), el('button', { class: 'btn primary', onclick: async () => {
          try {
            await U.busy(() => API.call('saveUser', { username: un.value.trim(), display_name: dn.value, role: role.value, pin: pin.querySelector('input').value, active: act.checked }));
            users = await API.call('listUsers'); draw(); e.close(); U.toast('บันทึกผู้ใช้แล้ว', 'ok');
          } catch (er) { U.toast(er.message, 'err'); }
        } }, 'บันทึก')] });
    }
  }
})();
