// ตัวเลือกสินค้ากลาง ใช้ร่วมกันทั้งหน้า "ขาย" และ "รับของ": ค้นหา + สแกนบาร์โค้ด + สั่งด้วยเสียง
(function () {
  'use strict';
  const { el, icon } = U;

  // ---------- หน้าต่างสั่งด้วยเสียง ----------
  function voiceModal(products, onAdd) {
    let handle = null, listening = false;
    const transcript = el('textarea', { rows: 3, placeholder: 'กดไมค์แล้วพูด เช่น "น้ำดื่ม 3 ขวด ปลากระป๋อง 2 กระป๋อง" — หรือพิมพ์ในช่องนี้ก็ได้', 'aria-label': 'ข้อความที่ได้ยิน' });
    const hint = el('p', { class: 'muted center', text: Voice.supported() ? 'พูดทีละหลายรายการได้ รูปแบบ "ชื่อสินค้า จำนวน"' : 'เบราว์เซอร์นี้ไม่รองรับฟังเสียง — พิมพ์ข้อความ หรือกดไมค์บนคีย์บอร์ดมือถือ แล้วกด "วิเคราะห์"' });
    const result = el('div', { class: 'vresults' });
    const micBtn = el('button', { class: 'mic-btn', type: 'button', 'aria-label': 'เริ่ม/หยุดฟังเสียง', onclick: toggle }, icon('mic', 30));
    let rows = [];

    function stopListening() { listening = false; micBtn.classList.remove('on'); if (handle) { handle.stop(); handle = null; } }
    function toggle() {
      if (listening) return stopListening();
      if (Media.inAppBrowser()) U.toast('ถ้าไมค์ไม่ทำงาน ให้เปิดลิงก์นี้ด้วย Chrome/Safari แทนเบราว์เซอร์ในแอป', 'warn');
      listening = true; micBtn.classList.add('on'); hint.textContent = 'กำลังฟัง… พูดได้เลย';
      const base = transcript.value ? transcript.value.trim() + ' ' : '';
      handle = Voice.listen({
        lang: window.APP_CONFIG.SPEECH_LANG,
        onInterim: (t) => { transcript.value = base + t; },
        onFinal: (t) => { transcript.value = base + t; analyze(); },
        onEnd: () => { stopListening(); hint.textContent = 'แตะไมค์เพื่อพูดเพิ่ม หรือแก้ข้อความแล้วกด "วิเคราะห์"'; },
        onError: (m) => { stopListening(); U.toast(m, 'err'); hint.textContent = m; }
      });
    }

    function analyze() {
      const matches = Voice.match(transcript.value, products);
      rows = matches.map((m) => ({ heard: m.heard, qty: m.qty, candidates: m.candidates.map((c) => c.product), sku: m.pick ? m.pick.sku : '' }));
      render();
    }
    function render() {
      result.replaceChildren();
      if (!rows.length) { result.appendChild(el('p', { class: 'muted center', text: 'ยังไม่มีรายการ' })); return; }
      rows.forEach((r, i) => {
        const sel = el('select', { 'aria-label': 'เลือกสินค้าสำหรับ ' + r.heard, onchange: (e) => { r.sku = e.target.value; } },
          el('option', { value: '' }, '— ไม่ใช่รายการนี้ / ข้าม —'),
          // ถ้าเดาไม่เจอเลย ให้เลือกจากทั้งหมดได้
          (r.candidates.length ? r.candidates : products.slice(0, 50)).map((p) => el('option', { value: p.sku, selected: p.sku === r.sku }, p.product_name)));
        const qty = el('input', { type: 'number', min: '0', step: 'any', value: r.qty, class: 'qty-in', 'aria-label': 'จำนวน', oninput: (e) => { r.qty = parseFloat(e.target.value) || 0; } });
        result.appendChild(el('div', { class: 'vrow' + (r.sku ? '' : ' unmatched') },
          el('div', { class: 'heard' }, 'ได้ยิน: “', r.heard, '”'), sel, qty,
          el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'ลบ', onclick: () => { rows.splice(i, 1); render(); } }, icon('trash', 18))));
      });
    }
    render();

    const m = U.modal({
      title: 'สั่งสินค้าด้วยเสียง', onClose: stopListening, wide: true,
      body: el('div', {}, el('div', { class: 'center' }, micBtn), hint, transcript,
        el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: analyze }, 'วิเคราะห์ข้อความ')), result),
      actions: [
        el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'),
        el('button', { class: 'btn primary', onclick: () => {
          const ok = rows.filter((r) => r.sku && r.qty > 0);
          if (!ok.length) return U.toast('ยังไม่มีรายการที่เลือกสินค้า', 'warn');
          ok.forEach((r) => onAdd(products.find((p) => p.sku === r.sku), r.qty));
          m.close(); U.toast('เพิ่ม ' + ok.length + ' รายการแล้ว', 'ok');
        } }, 'เพิ่มเข้ารายการ')
      ]
    });
    // เริ่มฟังทันทีถ้าเบราว์เซอร์รองรับ
    if (Voice.supported()) setTimeout(toggle, 250);
  }

  // ---------- แถบค้นหา ----------
  window.Picker = function ({ getProducts, onPick, meta }) {
    const input = el('input', { type: 'search', placeholder: 'ค้นหา ชื่อ / รหัส / บาร์โค้ด', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'ค้นหาสินค้า' });
    const list = el('div', { class: 'results', role: 'listbox' });

    function findExact(code) {
      const c = U.norm(code);
      return getProducts().find((p) => U.norm(p.barcode) === c || U.norm(p.sku) === c);
    }
    function render() {
      const q = U.norm(input.value);
      list.replaceChildren();
      if (!q) return;
      const hits = getProducts().filter((p) => U.norm(p.product_name).includes(q) || U.norm(p.sku).includes(q) || (p.barcode && U.norm(p.barcode).includes(q))).slice(0, 8);
      if (!hits.length) { list.appendChild(el('div', { class: 'muted pad', text: 'ไม่พบสินค้า' })); return; }
      hits.forEach((p) => list.appendChild(el('button', { class: 'result', type: 'button', role: 'option', onclick: () => { onPick(p, 1); input.value = ''; render(); input.focus(); } },
        el('span', { class: 'r-name' }, p.product_name), el('span', { class: 'r-meta' }, meta ? meta(p) : [p.price > 0 ? U.money(p.price) : 'ยังไม่ตั้งราคา', ' · เหลือ ', U.num(p.stock)]))));
    }
    input.addEventListener('input', U.debounce(render, 120));
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const ex = findExact(input.value);
      if (ex) { onPick(ex, 1); input.value = ''; render(); }
      else { const first = list.querySelector('.result'); if (first) first.click(); }
    });

    const onCode = (code) => {
      const p = findExact(code);
      if (p) { onPick(p, 1); U.toast('เพิ่ม: ' + p.product_name, 'ok'); }
      else U.toast('ไม่พบสินค้ารหัส ' + code, 'warn');
    };
    return el('div', { class: 'picker' },
      el('div', { class: 'picker-bar' },
        el('div', { class: 'search' }, icon('search', 18), input),
        el('button', { class: 'btn square', type: 'button', 'aria-label': 'สแกนบาร์โค้ด', onclick: () => Media.scan({ continuous: true, onCode }) }, icon('scan', 22)),
        el('button', { class: 'btn square', type: 'button', 'aria-label': 'สั่งด้วยเสียง', onclick: () => voiceModal(getProducts(), onPick) }, icon('mic', 22))),
      list);
  };
})();
