// หน้า "สั่งซื้อ": ใบสั่งซื้อ (แท็บ Purcash Order) พร้อมแนบรูป/เสียง, รอรับของ, ประวัติ, รับของตรง
(function () {
  'use strict';
  const { el, icon } = U;
  window.Views = window.Views || {};
  const STATUS_CLS = { 'สั่งแล้ว': 'warn', 'รับบางส่วน': 'warn', 'รับครบ': 'ok', 'ยกเลิก': 'bad' };

  Views.orders = function (root) {
    const S = App.state, role = API.session.user.role;
    const canRecv = ['admin', 'stock'].includes(role);
    if (!S.po) S.po = { lines: [], bill: '', billOther: '', note: '', orderer: '', photo: null, audio: null, audioSec: 0 };
    const tabs = [['new', 'สั่งซื้อ'], ['open', 'รอรับของ'], ['all', 'ประวัติ']];
    if (canRecv) tabs.push(['direct', 'รับตรง']);
    let cur = tabs.some((t) => t[0] === S.ordersTab) ? S.ordersTab : 'new';
    const body = el('div', {});
    const seg = el('div', { class: 'seg', role: 'tablist' }, tabs.map(([k, label]) => el('button', { type: 'button', role: 'tab', 'data-k': k, class: k === cur ? 'on' : '', 'aria-selected': k === cur ? 'true' : 'false', onclick: () => go(k) }, label)));
    function go(k) {
      cur = k; S.ordersTab = k;
      seg.querySelectorAll('button').forEach((b) => { const on = b.dataset.k === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      body.replaceChildren();
      if (k === 'new') newPO(body); else if (k === 'direct') directReceive(body); else listPOs(body, k === 'open');
    }
    root.append(el('h1', { class: 'page-title' }, 'สั่งซื้อ / รับของ'), seg, body);
    go(cur);

    // ---------------- สร้างใบสั่งซื้อ ----------------
    function newPO(box) {
      const d = S.po, seeCost = role !== 'sales';
      const costTxt = (p) => (seeCost ? (p.cost > 0 ? U.money(p.cost) + ' ต้นทุน' : 'ไม่มีต้นทุน') : 'เหลือ ' + U.num(p.stock));
      const totalEl = el('b', { class: 'total', text: '' });
      const submit = el('button', { class: 'btn primary lg', type: 'button', onclick: doSubmit }, icon('check', 20), 'บันทึกใบสั่งซื้อ');
      const ll = Views._lineList(d.lines, {
        emptyIcon: 'inbox', emptyText: 'เพิ่มสินค้าที่ต้องการสั่ง — ค้นหา สแกน หรือพูดสั่ง',
        sub: (l) => (seeCost ? (l.cost > 0 ? [U.money(l.cost) + ' × ' + U.num(l.qty) + ' = ', el('b', { text: U.money(l.cost * l.qty) })] : 'ยังไม่มีต้นทุนในระบบ') : 'คงเหลือ ' + U.num(l.stock)),
        onChange: refresh
      });
      function refresh() {
        const est = d.lines.reduce((a, l) => a + (l.cost > 0 ? l.cost * l.qty : 0), 0);
        totalEl.textContent = seeCost && d.lines.length ? 'ประมาณ ' + U.money(est) : '';
        submit.disabled = !d.lines.length;
      }
      function add(p, qty) {
        const ex = d.lines.find((l) => l.sku === p.sku);
        if (ex) ex.qty += qty; else d.lines.push({ sku: p.sku, name: p.product_name, cost: p.cost, stock: p.stock, qty });
        ll.draw(); refresh();
      }
      const orderer = el('input', { type: 'text', maxlength: '80', value: d.orderer || API.session.user.display_name, autocomplete: 'off' });
      orderer.addEventListener('input', () => { d.orderer = orderer.value; });
      const bills = (S.meta && S.meta.bill_to) || ['KSC', 'EKT'];
      const billSel = el('select', { 'aria-label': 'ออกบิลในนาม' }, el('option', { value: '' }, '— เลือก —'), bills.map((b) => el('option', { value: b, selected: d.bill === b }, b)), el('option', { value: '__other', selected: d.bill === '__other' }, 'อื่นๆ (พิมพ์เอง)'));
      const billOther = el('input', { type: 'text', maxlength: '60', placeholder: 'ชื่อที่ต้องการออกบิล', value: d.billOther || '' });
      billOther.hidden = d.bill !== '__other';
      billSel.addEventListener('change', () => { d.bill = billSel.value; billOther.hidden = d.bill !== '__other'; });
      billOther.addEventListener('input', () => { d.billOther = billOther.value; });
      const note = el('input', { type: 'text', maxlength: '200', placeholder: 'หมายเหตุ เช่น ส่งด่วน', value: d.note || '', autocomplete: 'off' });
      note.addEventListener('input', () => { d.note = note.value; });

      const attach = el('div', { class: 'attach' });
      function drawAttach() {
        attach.replaceChildren();
        if (d.photo) attach.append(el('div', { class: 'photo-prev' }, el('img', { src: d.photo, alt: 'รูปแนบ' }), el('button', { class: 'btn sm', type: 'button', onclick: () => { d.photo = null; drawAttach(); } }, icon('trash', 16), 'ลบรูป')));
        if (d.audio) attach.append(el('div', { class: 'photo-prev' }, Object.assign(el('audio', { controls: true, class: 'audio-prev', src: d.audio }), {}), el('button', { class: 'btn sm', type: 'button', onclick: () => { d.audio = null; d.audioSec = 0; drawAttach(); } }, icon('trash', 16), 'ลบเสียง ' + Math.round(d.audioSec) + ' วินาที')));
      }
      drawAttach();

      async function doSubmit() {
        const billTo = d.bill === '__other' ? (d.billOther || '').trim() : d.bill;
        if (!d.lines.length) return;
        if (!billTo) return U.toast('เลือก "ออกบิลในนาม" ก่อน', 'warn');
        try {
          const r = await U.busy(async () => {
            let image_file = '', audio_file = '';
            if (d.photo) image_file = (await API.call('uploadFile', { kind: 'po_image', dataUrl: d.photo })).url;
            if (d.audio) audio_file = (await API.call('uploadFile', { kind: 'po_audio', dataUrl: d.audio })).url;
            return API.call('createPO', { items: d.lines.map((l) => ({ sku: l.sku, qty: l.qty })), bill_to: billTo, orderer: (d.orderer || '').trim(), note: (d.note || '').trim(), image_file, audio_file });
          });
          S.po = { lines: [], bill: d.bill, billOther: d.billOther, note: '', orderer: d.orderer, photo: null, audio: null, audioSec: 0 };
          U.modal({ title: 'บันทึกใบสั่งซื้อแล้ว', body: el('div', { class: 'center' }, el('div', { class: 'big-check' }, icon('check', 40)), el('p', { class: 'big-money', text: r.po_no }), el('p', { class: 'muted', text: r.lines + ' รายการ' + (seeCost && r.total ? ' · ประมาณ ' + U.money(r.total) : '') })),
            actions: [el('button', { class: 'btn primary', onclick: (e) => e.target.closest('.overlay').querySelector('.icon-btn').click() }, 'ตกลง')] });
          go('open');
        } catch (e) { U.toast(e.message, 'err'); }
      }

      box.append(
        Picker({ getProducts: () => S.products, onPick: add, meta: costTxt }),
        el('section', { class: 'card' }, ll.node),
        el('section', { class: 'card form' },
          U.field('ชื่อผู้สั่ง', orderer),
          U.field('ออกบิลในนาม', el('div', { class: 'form' }, billSel, billOther)),
          U.field('หมายเหตุ', note),
          el('div', { class: 'row wrap' },
            Media.photoButton('ถ่ายรูปแนบ', (data) => { d.photo = data; drawAttach(); }),
            el('button', { class: 'btn', type: 'button', onclick: () => Media.record({ maxSec: 120, onDone: (r) => { d.audio = r.dataUrl; d.audioSec = r.seconds; drawAttach(); } }) }, icon('mic', 18), 'อัดเสียงแนบ')),
          attach,
          el('p', { class: 'muted small', text: 'ถ้าใช้ "พูดสั่ง" (แปลงเสียงเป็นรายการ) กับ "อัดเสียงแนบ" ให้ทำทีละอย่าง เพราะมือถือบางรุ่นใช้ไมค์พร้อมกันไม่ได้' })),
        el('div', { class: 'sticky-foot' }, el('div', { class: 'sum' }, el('span', { class: 'muted', text: d.lines.length ? d.lines.length + ' รายการ' : '' }), totalEl), submit));
      refresh();
    }

    // ---------------- รายการใบสั่งซื้อ ----------------
    async function listPOs(box, onlyOpen) {
      box.appendChild(el('div', { class: 'skeleton' }));
      let list;
      try { list = await API.call('listPO', { only_open: onlyOpen }); } catch (e) { box.replaceChildren(el('div', { class: 'alert err' }, icon('alert', 18), e.message)); return; }
      if (cur !== (onlyOpen ? 'open' : 'all')) return;
      box.replaceChildren();
      if (!list.length) { box.appendChild(U.empty('inbox', onlyOpen ? 'ไม่มีใบสั่งที่รอรับของ' : 'ยังไม่มีใบสั่งซื้อ')); return; }
      list.forEach((g) => box.appendChild(el('button', { class: 'pitem po', type: 'button', onclick: () => detail(g) },
        el('div', { class: 'p-main' }, el('div', { class: 'p-name', text: g.po_no }), el('div', { class: 'p-sub' }, String(g.date).slice(0, 16), ' · ', g.orderer, ' · บิล ', g.bill_to), el('div', { class: 'p-sub' }, g.items.length + ' รายการ' + (g.items.length ? ' · ' + g.items[0].name + (g.items.length > 1 ? ' …' : '') : ''))),
        el('div', { class: 'p-side' }, el('span', { class: 'badge ' + (STATUS_CLS[g.status] || '') }, g.status), role !== 'sales' && g.total ? el('div', { class: 'p-price' }, U.money(g.total)) : null))));
    }

    function viewFile(url, title) {
      return U.busy(() => API.call('getFile', { url })).then((f) => {
        const node = /^data:audio/.test(f.dataUrl) ? el('audio', { controls: true, autoplay: true, class: 'audio-prev', src: f.dataUrl }) : el('img', { class: 'full-img', src: f.dataUrl, alt: title });
        const m = U.modal({ title, body: el('div', { class: 'center' }, node), actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ปิด')] });
      }).catch((e) => U.toast(e.message, 'err'));
    }

    function detail(g) {
      const open = g.status === 'สั่งแล้ว' || g.status === 'รับบางส่วน';
      const inputs = [];
      const rows = g.items.map((i) => {
        const remain = Math.max(0, i.qty - i.received_qty);
        let inp = null;
        if (canRecv && open && i.status !== 'ยกเลิก' && remain > 0) { inp = el('input', { type: 'number', min: '0', max: remain, step: 'any', inputmode: 'decimal', class: 'qty-in', value: remain, 'aria-label': 'รับ ' + i.name }); inputs.push({ sku: i.sku, inp, remain }); }
        return el('tr', {}, el('td', { text: i.name }), el('td', { text: U.num(i.qty) }), el('td', { text: U.num(i.received_qty) }), el('td', {}, inp || '—'));
      });
      const files = el('div', { class: 'row wrap' });
      const canView = canRecv;
      if (g.image_file) files.append(canView ? el('button', { class: 'btn sm', type: 'button', onclick: () => viewFile(g.image_file, 'รูปแนบ ' + g.po_no) }, icon('camera', 16), 'ดูรูปแนบ') : el('span', { class: 'badge ok', text: 'มีรูปแนบ' }));
      if (g.audio_file) files.append(canView ? el('button', { class: 'btn sm', type: 'button', onclick: () => viewFile(g.audio_file, 'เสียงแนบ ' + g.po_no) }, icon('mic', 16), 'ฟังเสียงแนบ') : el('span', { class: 'badge ok', text: 'มีเสียงแนบ' }));
      const actions = [el('button', { class: 'btn', onclick: () => m.close() }, 'ปิด')];
      if (role === 'admin' && open && g.items.every((i) => i.received_qty === 0)) actions.push(el('button', { class: 'btn', onclick: async () => {
        if (!(await U.confirm('ยกเลิกใบสั่งซื้อ', 'ยกเลิก ' + g.po_no + ' ?', 'ยกเลิกใบสั่ง'))) return;
        try { await U.busy(() => API.call('cancelPO', { po_no: g.po_no })); m.close(); U.toast('ยกเลิกแล้ว', 'ok'); go(cur); } catch (e) { U.toast(e.message, 'err'); }
      } }, 'ยกเลิกใบสั่ง'));
      if (inputs.length) actions.push(el('button', { class: 'btn primary', onclick: async () => {
        const items = inputs.map((x) => ({ sku: x.sku, qty: parseFloat(x.inp.value) || 0 })).filter((x) => x.qty > 0);
        if (!items.length) return U.toast('ใส่จำนวนที่รับอย่างน้อย 1 รายการ', 'warn');
        try { await U.busy(() => API.call('receivePO', { po_no: g.po_no, items })); m.close(); U.toast('รับของเข้าสต็อกแล้ว', 'ok'); await App.refreshProducts(); go(cur); } catch (e) { U.toast(e.message, 'err'); }
      } }, 'บันทึกรับของ'));
      const m = U.modal({ title: g.po_no, wide: true, actions, body: el('div', { class: 'form' },
        el('div', {}, el('span', { class: 'badge ' + (STATUS_CLS[g.status] || '') }, g.status), ' ', el('span', { class: 'muted', text: String(g.date).slice(0, 16) + ' · ผู้สั่ง ' + g.orderer + ' · ออกบิลในนาม ' + g.bill_to + (g.received_date ? ' · รับล่าสุด ' + g.received_date : '') })),
        g.note ? el('p', { text: 'หมายเหตุ: ' + g.note }) : null,
        el('div', { class: 'tablewrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['สินค้า', 'สั่ง', 'รับแล้ว', inputs.length ? 'รับครั้งนี้' : ''].map((h) => el('th', { text: h })))), el('tbody', {}, rows))),
        role !== 'sales' && g.total ? el('p', { class: 'muted', text: 'มูลค่าตามต้นทุน ' + U.money(g.total) }) : null, files) });
    }

    // ---------------- รับของตรง (ไม่มีใบสั่ง) ----------------
    function directReceive(box) {
      if (!S.recv) S.recv = [];
      const lines = S.recv;
      const ll = Views._lineList(lines, { emptyIcon: 'inbox', emptyText: 'ค้นหา/สแกนสินค้าที่รับเข้า', sub: (l) => 'คงเหลือเดิม ' + U.num(l.stock), onChange: refresh });
      const ref = el('input', { type: 'text', maxlength: '120', placeholder: 'เลขที่ใบส่งของ / ผู้ขาย', autocomplete: 'off' });
      const note = el('input', { type: 'text', maxlength: '200', placeholder: 'หมายเหตุ', autocomplete: 'off' });
      const preview = el('div', { class: 'photo-prev' });
      let photo = null;
      const submit = el('button', { class: 'btn primary lg', type: 'button', onclick: doSubmit }, icon('check', 20), 'บันทึกรับสินค้า');
      function refresh() { submit.disabled = !lines.length; }
      function add(p, qty) { const ex = lines.find((l) => l.sku === p.sku); if (ex) ex.qty += qty; else lines.push({ sku: p.sku, name: p.product_name, stock: p.stock, qty }); ll.draw(); refresh(); }
      function showPhoto() { preview.replaceChildren(); if (photo) preview.append(el('img', { src: photo, alt: 'รูปใบส่งของ' }), el('button', { class: 'btn sm', type: 'button', onclick: () => { photo = null; showPhoto(); } }, icon('trash', 16), 'ลบรูป')); }
      async function doSubmit() {
        try {
          await U.busy(async () => {
            let refText = ref.value.trim();
            if (photo) refText = (refText ? refText + ' | ' : '') + (await API.call('uploadFile', { kind: 'receipt', dataUrl: photo })).url;
            await API.call('receive', { items: lines.map((l) => ({ sku: l.sku, qty: l.qty })), ref: refText, note: note.value.trim() });
          });
          U.toast('รับสินค้าเข้าสต็อกแล้ว ' + lines.length + ' รายการ', 'ok');
          lines.length = 0; ref.value = ''; note.value = ''; photo = null; showPhoto(); ll.draw(); refresh();
          await App.refreshProducts();
        } catch (e) { U.toast(e.message, 'err'); }
      }
      box.append(
        el('p', { class: 'muted small', text: 'ใช้เมื่อได้ของมาโดยไม่มีใบสั่งซื้อในระบบ — ถ้ามีใบสั่ง ให้รับที่แท็บ "รอรับของ" เพื่อปิดใบสั่งอัตโนมัติ' }),
        Picker({ getProducts: () => S.products, onPick: add }),
        el('section', { class: 'card' }, ll.node),
        el('section', { class: 'card form' }, U.field('เลขที่ใบส่งของ / ผู้ขาย', ref), U.field('หมายเหตุ', note), el('div', { class: 'row' }, Media.photoButton('ถ่ายรูปใบส่งของ', (d) => { photo = d; showPhoto(); })), preview),
        el('div', { class: 'sticky-foot' }, submit));
      refresh();
    }
  };
})();
