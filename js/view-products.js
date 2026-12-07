// หน้า "สินค้า": รายการ ค้นหา กรอง เพิ่ม/แก้ไข (ต้นทุน/ราคาขาย/ราคาปลีก/เงื่อนไขพิเศษ) ถ่ายรูป สแกน ปรับสต็อก ตั้งราคาอัตโนมัติ
(function () {
  'use strict';
  const { el, icon } = U;
  window.Views = window.Views || {};
  const seeCost = () => API.session.user.role !== 'sales';
  const canEdit = () => ['admin', 'stock'].includes(API.session.user.role);

  function thumb(p) {
    const src = U.safeImg(p.image_url);
    return src ? el('img', { class: 'thumb', src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : el('div', { class: 'thumb ph' }, icon('box', 22));
  }

  Views.products = function (root) {
    const S = App.state;
    const q = el('input', { type: 'search', placeholder: 'ค้นหาชื่อ / Barcode', autocomplete: 'off', 'aria-label': 'ค้นหาสินค้า' });
    const list = el('div', { class: 'plist' });
    const filters = [['', 'ทั้งหมด'], ['low', 'ใกล้หมด/หมด'], ['noprice', 'ยังไม่ตั้งราคา']];
    if (seeCost()) filters.push(['nocost', 'ไม่มีต้นทุน']);
    const only = el('select', { 'aria-label': 'กรอง' }, filters.map(([v, l]) => el('option', { value: v, selected: v === (S.pfilter || '') }, l)));
    const missing = S.products.filter((p) => !(p.price > 0)).length;

    function draw() {
      const k = U.norm(q.value);
      S.pfilter = only.value;
      const rows = S.products.filter((p) => (!k || U.norm(p.product_name).includes(k) || U.norm(p.sku).includes(k)) &&
        (only.value === '' || (only.value === 'low' && p.stock <= p.min_stock) || (only.value === 'noprice' && !(p.price > 0)) || (only.value === 'nocost' && !(p.cost > 0))));
      list.replaceChildren();
      if (!rows.length) return list.appendChild(U.empty('box', 'ไม่พบสินค้า'));
      rows.slice(0, 200).forEach((p) => {
        const low = p.stock <= p.min_stock;
        list.appendChild(el('button', { class: 'pitem', type: 'button', onclick: () => form(p) },
          thumb(p),
          el('div', { class: 'p-main' }, el('div', { class: 'p-name', text: p.product_name }),
            el('div', { class: 'p-sub' }, p.sku, p.category ? ' · ' + p.category : '', seeCost() && p.cost > 0 ? ' · ทุน ' + U.money(p.cost) : '')),
          el('div', { class: 'p-side' },
            p.price > 0 ? el('div', { class: 'p-price' }, U.money(p.price)) : el('span', { class: 'badge warn' }, 'ยังไม่ตั้งราคา'),
            el('span', { class: 'badge ' + (p.stock <= 0 ? 'bad' : low ? 'warn' : 'ok') }, p.stock <= 0 ? 'หมด' : 'เหลือ ' + U.num(p.stock)))));
      });
      if (rows.length > 200) list.appendChild(el('p', { class: 'muted center', text: 'แสดง 200 จาก ' + rows.length + ' รายการ — พิมพ์ค้นหาเพื่อกรอง' }));
    }
    q.addEventListener('input', U.debounce(draw, 120)); only.addEventListener('change', draw);
    root.append(
      el('div', { class: 'title-row' }, el('h1', { class: 'page-title' }, 'สินค้า (' + S.products.length + ')'), canEdit() ? el('button', { class: 'btn primary', type: 'button', onclick: () => form(null) }, icon('plus', 18), 'เพิ่ม') : null),
      missing && API.session.user.role === 'admin' ? el('div', { class: 'banner warn' }, icon('alert', 18), el('span', {}, 'มี ' + missing + ' รายการยังไม่ตั้งราคาขาย (ขายไม่ได้) '), el('button', { class: 'btn sm', type: 'button', onclick: () => Views.markup() }, 'ตั้งราคาอัตโนมัติ')) : null,
      el('div', { class: 'picker-bar' }, el('div', { class: 'search' }, icon('search', 18), q), only), list);
    draw();
  };

  function form(p) {
    const isNew = !p, edit = canEdit(), cost = seeCost();
    let image = p ? p.image_url : '';
    const num = (v) => (v === null || v === undefined ? '' : v);
    const f = {
      sku: el('input', { type: 'text', maxlength: '40', value: p ? p.sku : '', disabled: !isNew, inputmode: 'numeric', autocomplete: 'off' }),
      name: el('input', { type: 'text', maxlength: '200', value: p ? p.product_name : '', disabled: !edit }),
      cost: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p ? num(p.cost) : '', disabled: !edit }),
      price: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p ? num(p.price) : '', disabled: !edit }),
      retail: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p ? num(p.retail) : '', disabled: !edit }),
      special: el('input', { type: 'text', maxlength: '300', value: p ? p.special : '', disabled: !edit, placeholder: 'เช่น ซื้อ 12 ขวดขึ้นไป ราคา 11.50' }),
      stock: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p ? p.stock : 0, disabled: !isNew }),
      cat: el('input', { type: 'text', maxlength: '60', value: p ? p.category : '', disabled: !edit, list: 'cats' }),
      min: el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p ? p.min_stock : 0, disabled: !edit })
    };
    const margin = el('small', { class: 'muted' });
    const calc = () => {
      const c = parseFloat(f.cost.value), pr = parseFloat(f.price.value), rt = parseFloat(f.retail.value);
      const part = (label, v) => (c > 0 && v > 0 ? label + ' กำไร ' + U.money(v - c) + ' (' + ((v - c) / c * 100).toFixed(1) + '%)' : '');
      margin.textContent = [part('ขายปกติ', pr), part('ปลีก', rt)].filter(Boolean).join('  ·  ');
    };
    ['input'].forEach((ev) => [f.cost, f.price, f.retail].forEach((i) => i.addEventListener(ev, calc))); calc();
    const cats = [...new Set(App.state.products.map((x) => x.category).filter(Boolean))];
    const img = el('div', { class: 'photo-prev' });
    const drawImg = () => { img.replaceChildren(); const s = U.safeImg(image); if (s) img.appendChild(el('img', { src: s, alt: 'รูปสินค้า', referrerpolicy: 'no-referrer' })); };
    drawImg();

    const body = el('div', { class: 'form' },
      U.field('Barcode / รหัสสินค้า *', el('div', { class: 'row' }, f.sku, isNew ? el('button', { class: 'btn square', type: 'button', 'aria-label': 'สแกนบาร์โค้ด', onclick: () => Media.scan({ onCode: (c) => { f.sku.value = c; } }) }, icon('scan', 20)) : null)),
      U.field('ชื่อสินค้า *', f.name),
      cost ? U.field('ราคาต้นทุน', f.cost) : null,
      el('div', { class: 'grid2' }, U.field('ราคาขายปกติ (Sale)', f.price), U.field('ราคาปลีก (Retail)', f.retail)),
      cost ? margin : null,
      U.field('ช่องทางราคาขายพิเศษ (เงื่อนไข)', f.special),
      el('div', { class: 'grid2' }, U.field(isNew ? 'สต็อกเริ่มต้น' : 'สต็อกคงเหลือ', f.stock), U.field('สต็อกขั้นต่ำ (แจ้งเตือน)', f.min)),
      U.field('หมวดหมู่', f.cat),
      el('datalist', { id: 'cats' }, cats.map((c) => el('option', { value: c }))),
      edit ? el('div', { class: 'row' }, Media.photoButton('ถ่ายรูปสินค้า', async (d) => {
        try { const up = await U.busy(() => API.call('uploadFile', { kind: 'product', dataUrl: d })); image = up.url; drawImg(); U.toast('อัปโหลดรูปแล้ว', 'ok'); } catch (e) { U.toast(e.message, 'err'); }
      })) : null, img,
      !isNew && API.session.user.role === 'admin' ? el('button', { class: 'btn', type: 'button', onclick: () => adjust(p, m) }, icon('edit', 18), 'ปรับสต็อกจากการนับจริง') : null);

    const actions = [el('button', { class: 'btn', onclick: () => m.close() }, edit ? 'ยกเลิก' : 'ปิด')];
    if (edit) actions.push(el('button', { class: 'btn primary', onclick: async () => {
      if (!f.sku.value.trim() || !f.name.value.trim()) return U.toast('ต้องมี Barcode และชื่อสินค้า', 'warn');
      try {
        await U.busy(() => API.call('saveProduct', { sku: f.sku.value.trim(), product_name: f.name.value, cost: f.cost.value, price: f.price.value, retail: f.retail.value, special: f.special.value, stock: f.stock.value, category: f.cat.value, min_stock: f.min.value, image_url: image }));
        m.close(); U.toast('บันทึกสินค้าแล้ว', 'ok'); await App.refreshProducts(); App.render();
      } catch (e) { U.toast(e.message, 'err'); }
    } }, 'บันทึก'));
    const m = U.modal({ title: isNew ? 'เพิ่มสินค้า' : (edit ? 'แก้ไขสินค้า' : p.product_name), body, actions, wide: true });
  }

  function adjust(p, parent) {
    const n = el('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: p.stock });
    const note = el('input', { type: 'text', maxlength: '200', placeholder: 'เช่น นับสต็อกสิ้นเดือน' });
    const m = U.modal({ title: 'ปรับสต็อก: ' + p.product_name, body: el('div', { class: 'form' }, el('p', { class: 'muted', text: 'ระบบเดิมคือ ' + U.num(p.stock) + ' — ใส่จำนวนที่นับได้จริง ประวัติจะถูกบันทึกไว้' }), U.field('จำนวนที่นับได้', n), U.field('หมายเหตุ', note)),
      actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'), el('button', { class: 'btn primary', onclick: async () => {
        try { await U.busy(() => API.call('adjustStock', { sku: p.sku, stock: n.value, note: note.value })); m.close(); parent.close(); U.toast('ปรับสต็อกแล้ว', 'ok'); await App.refreshProducts(); App.render(); } catch (e) { U.toast(e.message, 'err'); }
      } }, 'ยืนยัน')] });
  }

  // ตั้งราคาขายอัตโนมัติ = ต้นทุน + x% (เฉพาะสินค้าที่ยังไม่มีราคา) — ชีตจริงยังไม่มีราคาขายเลย ใช้เริ่มต้นได้เร็ว
  Views.markup = function () {
    const S = App.state;
    const pct = el('input', { type: 'number', min: '0', max: '500', step: 'any', inputmode: 'decimal', value: '20' });
    const tier = el('select', {}, el('option', { value: 'price' }, 'ราคาขายปกติ (Sale)'), el('option', { value: 'retail' }, 'ราคาปลีก (Retail)'));
    const round = el('select', {}, [['0.5', 'ปัดขึ้นเป็น 0.50 บาท'], ['1', 'ปัดขึ้นเป็นบาทเต็ม'], ['5', 'ปัดขึ้นเป็น 5 บาท'], ['0', 'ไม่ปัด (ทศนิยม 2 ตำแหน่ง)']].map(([v, l]) => el('option', { value: v }, l)));
    const only = el('input', { type: 'checkbox', checked: true });
    const out = el('p', { class: 'muted' });
    const upd = () => { const t = tier.value, n = S.products.filter((p) => p.cost > 0 && (!only.checked || !(p[t] > 0))).length; out.textContent = 'จะตั้งราคาให้ ' + n + ' รายการ (ที่มีต้นทุน)'; };
    [tier, only].forEach((i) => i.addEventListener('change', upd)); upd();
    const m = U.modal({ title: 'ตั้งราคาขายอัตโนมัติ', body: el('div', { class: 'form' },
      el('p', { class: 'muted', text: 'ราคา = ต้นทุน + เปอร์เซ็นต์ที่ใส่ แล้วปัดตามที่เลือก ตรวจและปรับรายตัวได้ภายหลังที่หน้าสินค้า' }),
      U.field('บวกกำไร (%)', pct), U.field('ตั้งให้ช่อง', tier), U.field('การปัดราคา', round),
      el('label', { class: 'check' }, only, ' เฉพาะสินค้าที่ยังไม่มีราคานั้น (ไม่ทับราคาที่ตั้งไว้แล้ว)'), out),
      actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'), el('button', { class: 'btn primary', onclick: async () => {
        if (!(await U.confirm('ยืนยันตั้งราคา', 'ระบบจะเขียนราคาลงชีตจริง ยืนยัน?', 'ตั้งราคา'))) return;
        try {
          const r = await U.busy(() => API.call('bulkMarkup', { percent: pct.value, tier: tier.value, round: round.value, only_empty: only.checked }));
          m.close(); await App.refreshProducts(); App.render();
          U.toast('ตั้งราคาแล้ว ' + r.count + ' รายการ' + (r.sample[0] ? ' เช่น ' + r.sample[0].name + ' ' + U.money(r.sample[0].cost) + ' → ' + U.money(r.sample[0].price) : ''), 'ok');
        } catch (e) { U.toast(e.message, 'err'); }
      } }, 'ตั้งราคา')] });
  };
})();
