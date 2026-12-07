// หน้า "ขาย" + ตัวช่วยรายการสินค้า (ใช้ร่วมกับหน้าสั่งซื้อ)
(function () {
  'use strict';
  const { el, icon } = U;
  window.Views = window.Views || {};

  /** รายการสินค้า: lines = [{sku,name,qty,...}], opts.sub(l) = ข้อความรอง, opts.right(l) = ข้อความขวา */
  function lineList(lines, { sub, onChange, emptyIcon, emptyText }) {
    const box = el('div', { class: 'lines' });
    function draw() {
      box.replaceChildren();
      if (!lines.length) { box.appendChild(U.empty(emptyIcon || 'cart', emptyText || 'ยังไม่มีรายการ — ค้นหา สแกน หรือพูดสั่งสินค้า')); return; }
      lines.forEach((l, i) => {
        const set = (q) => { l.qty = Math.max(0, q); if (l.qty === 0) lines.splice(i, 1); draw(); onChange(); };
        const qty = el('input', { type: 'number', class: 'qty-in', min: '0', step: 'any', inputmode: 'decimal', value: l.qty, 'aria-label': 'จำนวน ' + l.name,
          onchange: (e) => { const v = parseFloat(e.target.value); set(isFinite(v) ? v : l.qty); } });
        box.appendChild(el('div', { class: 'line' },
          el('div', { class: 'l-main' }, el('div', { class: 'l-name', text: l.name }), el('div', { class: 'l-sub' }, sub(l))),
          el('div', { class: 'stepper' },
            el('button', { class: 'btn square sm', type: 'button', 'aria-label': 'ลด', onclick: () => set(l.qty - 1) }, icon('minus', 16)),
            qty,
            el('button', { class: 'btn square sm', type: 'button', 'aria-label': 'เพิ่ม', onclick: () => set(l.qty + 1) }, icon('plus', 16)))));
      });
    }
    draw();
    return { node: box, draw };
  }
  Views._lineList = lineList;

  // ======================= ขาย =======================
  Views.sell = function (root) {
    const S = App.state;
    if (!S.tier) S.tier = 'price';
    const tierLabel = () => (S.tier === 'retail' ? 'ราคาปลีก' : 'ราคาขายปกติ');
    const priceOf = (p) => (p[S.tier] > 0 ? p[S.tier] : 0);
    const totalEl = el('b', { class: 'total', text: '฿0' });
    const countEl = el('span', { class: 'muted' });
    const submit = el('button', { class: 'btn primary lg', type: 'button', onclick: doSubmit }, icon('check', 20), 'บันทึกการขาย');
    const ll = lineList(S.cart, {
      sub: (l) => [U.money(l.price) + ' × ' + U.num(l.qty) + ' = ', el('b', { text: U.money(l.price * l.qty) }), l.special ? el('div', { class: 'special', text: '★ ' + l.special }) : null],
      onChange: refreshTotal
    });
    function refreshTotal() {
      totalEl.textContent = U.money(S.cart.reduce((a, l) => a + l.price * l.qty, 0));
      countEl.textContent = S.cart.length + ' รายการ · ' + tierLabel();
      submit.disabled = !S.cart.length || !!App.pending.get();
    }
    function add(p, qty) {
      if (!(priceOf(p) > 0)) return U.toast('ยังไม่ได้ตั้ง' + tierLabel() + ': ' + p.product_name, 'warn');
      if (p.stock <= 0) return U.toast('สินค้าหมด: ' + p.product_name, 'warn');
      const ex = S.cart.find((l) => l.sku === p.sku);
      const want = (ex ? ex.qty : 0) + qty, q = Math.min(want, p.stock);
      if (q < want) U.toast('สต็อกมี ' + U.num(p.stock) + ' เท่านั้น', 'warn');
      if (ex) ex.qty = q; else S.cart.push({ sku: p.sku, name: p.product_name, price: priceOf(p), special: p.special, stock: p.stock, qty: q });
      ll.draw(); refreshTotal();
    }

    // เลือกระดับราคา: เปลี่ยนแล้วคำนวณรายการในตะกร้าใหม่ (รายการที่ไม่มีราคาระดับนั้นจะถูกนำออก)
    const seg = el('div', { class: 'seg', role: 'tablist' }, [['price', 'ราคาขายปกติ'], ['retail', 'ราคาปลีก']].map(([k, label]) => el('button', { type: 'button', role: 'tab', class: S.tier === k ? 'on' : '', 'aria-selected': S.tier === k ? 'true' : 'false', onclick: () => {
      S.tier = k;
      const removed = [];
      for (let i = S.cart.length - 1; i >= 0; i--) { const p = S.products.find((x) => x.sku === S.cart[i].sku); if (p && priceOf(p) > 0) S.cart[i].price = priceOf(p); else { removed.push(S.cart[i].name); S.cart.splice(i, 1); } }
      if (removed.length) U.toast('นำออก (ไม่มี' + tierLabel() + '): ' + removed.join(', '), 'warn');
      seg.querySelectorAll('button').forEach((b) => { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      ll.draw(); refreshTotal();
    }, 'data-k': k }, label)));

    const custSel = el('select', { 'aria-label': 'ลูกค้า' }, el('option', { value: '' }, 'ลูกค้าทั่วไป'), S.customers.map((c) => el('option', { value: c.customer_id, selected: c.customer_id === S.lastCustomer }, c.name)));
    custSel.addEventListener('change', () => { S.lastCustomer = custSel.value; });
    const note = el('input', { type: 'text', maxlength: '200', placeholder: 'หมายเหตุ (ถ้ามี)', autocomplete: 'off' });
    const locChk = el('input', { type: 'checkbox', checked: localStorage.getItem('meiji.loc') !== '0' });
    locChk.addEventListener('change', () => localStorage.setItem('meiji.loc', locChk.checked ? '1' : '0'));

    async function doSubmit() {
      if (!S.cart.length) return;
      if (App.pending.get()) return U.toast('มีบิลค้างส่งอยู่ กรุณาส่งหรือยกเลิกก่อน', 'warn');
      let loc = null;
      if (locChk.checked) {
        loc = await U.busy(() => Media.location());
        if (!loc) U.toast('ไม่ได้พิกัด (ยังไม่ได้อนุญาตตำแหน่ง) — บันทึกบิลต่อไปโดยไม่มีพิกัด', 'warn');
      }
      const total = S.cart.reduce((a, l) => a + l.price * l.qty, 0);
      const sale = { sale_id: U.uid(), items: S.cart.map((l) => ({ sku: l.sku, qty: l.qty })), tier: S.tier, customer_id: custSel.value, note: note.value.trim(), lat: loc ? loc.lat : null, lng: loc ? loc.lng : null, _total: total, _lines: S.cart.length };
      const ok = await App.sendSale(sale);
      if (ok || App.pending.get()) { S.cart.length = 0; if (ok) note.value = ''; ll.draw(); refreshTotal(); }
    }

    root.append(
      el('h1', { class: 'page-title' }, 'ขายสินค้า'),
      seg,
      Picker({ getProducts: () => S.products, onPick: add, meta: (p) => [priceOf(p) > 0 ? U.money(priceOf(p)) : 'ยังไม่ตั้งราคา', ' · เหลือ ', U.num(p.stock)] }),
      el('section', { class: 'card' }, ll.node),
      el('section', { class: 'card form' },
        U.field('ลูกค้า', el('div', { class: 'row' }, custSel, el('button', { class: 'btn square', type: 'button', 'aria-label': 'เพิ่มลูกค้า', onclick: () => addCustomer(custSel) }, icon('plus', 20)))),
        U.field('หมายเหตุ', note),
        el('label', { class: 'check' }, locChk, icon('pin', 18), ' บันทึกพิกัดที่ขาย')),
      el('div', { class: 'sticky-foot' }, el('div', { class: 'sum' }, countEl, totalEl), submit));
    refreshTotal();
  };

  function addCustomer(sel) {
    const name = el('input', { type: 'text', maxlength: '120', autocomplete: 'off' });
    const phone = el('input', { type: 'tel', maxlength: '30', inputmode: 'tel' });
    const addr = el('input', { type: 'text', maxlength: '300' });
    const m = U.modal({ title: 'เพิ่มลูกค้า', body: el('div', { class: 'form' }, U.field('ชื่อ *', name), U.field('โทรศัพท์', phone), U.field('ที่อยู่', addr)),
      actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'), el('button', { class: 'btn primary', onclick: async () => {
        if (!name.value.trim()) return U.toast('กรุณากรอกชื่อ', 'warn');
        try {
          const r = await U.busy(() => API.call('saveCustomer', { name: name.value, phone: phone.value, address: addr.value }));
          App.state.customers = await API.call('getCustomers');
          sel.replaceChildren(el('option', { value: '' }, 'ลูกค้าทั่วไป'), App.state.customers.map((c) => el('option', { value: c.customer_id }, c.name)));
          sel.value = r.customer_id; App.state.lastCustomer = r.customer_id; m.close();
        } catch (e) { U.toast(e.message, 'err'); }
      } }, 'บันทึก')] });
  }
})();
