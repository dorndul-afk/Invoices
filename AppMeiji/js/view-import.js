// หน้า "นำเข้าไฟล์": Excel (.xlsx) / CSV -> ตรวจ -> ดูตัวอย่าง -> นำเข้า
(function () {
  'use strict';
  const { el, icon } = U;
  window.Views = window.Views || {};

  // รองรับหัวคอลัมน์ตามชีตจริง (เช่น "Barcode/รหัสสินค้า", "ราคาต้นทุน", "ราคาขายปกติ(Sale)") และชื่อภาษาอังกฤษ
  const ALIASES = {
    sku: ['barcode/รหัสสินค้า', 'barcode', 'sku', 'รหัส', 'รหัสสินค้า', 'code', 'บาร์โค้ด'],
    product_name: ['ชื่อสินค้า', 'ชื่อสืนค้า', 'product_name', 'name', 'ชื่อ', 'สินค้า', 'รายการ', 'product'],
    cost: ['ราคาต้นทุน', 'ต้นทุน', 'cost'],
    price: ['ราคาขายปกติ(sale)', 'ราคาขายปกติ', 'ราคาขาย', 'price', 'sale'],
    retail: ['ราคาปลีก(retail)', 'ราคาปลีก', 'retail'],
    special: ['ช่องทางราคาขายพิเศษ(งื่อนไข)', 'ช่องทางราคาขายพิเศษ', 'special'],
    image_url: ['ภาพสินค้า', 'image_url', 'image', 'รูป'],
    stock: ['สต็อก(stock)', 'stock', 'คงเหลือ', 'สต็อก', 'สต๊อก', 'จำนวน', 'qty', 'quantity'],
    min_stock: ['สต็อกขั้นต่ำ(min_stock)', 'min_stock', 'ขั้นต่ำ', 'สต็อกขั้นต่ำ', 'สต๊อกขั้นต่ำ'],
    category: ['หมวดหมู่(category)', 'category', 'หมวด', 'หมวดหมู่', 'ประเภท']
  };
  const FIELDS = Object.keys(ALIASES);
  const MAX_BYTES = 5 * 1024 * 1024;

  // CSV parser ที่รองรับเครื่องหมายคำพูด ขึ้นบรรทัดใหม่ในช่อง และ BOM
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === ';' || c === '\t') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
  }

  async function readFile(file) {
    if (file.size > MAX_BYTES) throw new Error('ไฟล์ใหญ่เกิน 5 MB');
    const name = file.name.toLowerCase();
    if (name.endsWith('.xlsx')) {
      if (!window.readXlsxFile) await U.loadScript('vendor/read-excel-file.min.js');
      return await window.readXlsxFile(file);
    }
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      const buf = await file.arrayBuffer();
      try { return parseCSV(new TextDecoder('utf-8', { fatal: true }).decode(buf)); }
      catch (e) { return parseCSV(new TextDecoder('windows-874').decode(buf)); } // CSV ภาษาไทยจาก Excel เก่า
    }
    if (name.endsWith('.xls')) throw new Error('ไม่รองรับ .xls รุ่นเก่า — เปิดใน Excel แล้ว "บันทึกเป็น" .xlsx หรือ CSV');
    if (name.endsWith('.pdf')) throw new Error('ยังไม่รองรับ PDF ในเวอร์ชันนี้ — ใช้ Excel/CSV');
    throw new Error('รองรับเฉพาะ .xlsx และ .csv');
  }

  function mapRows(matrix) {
    if (matrix.length < 2) throw new Error('ไฟล์ไม่มีข้อมูล (ต้องมีแถวหัวตาราง + อย่างน้อย 1 แถว)');
    const header = matrix[0].map((h) => String(h == null ? '' : h).trim().toLowerCase().replace(/\s+/g, ''));
    const colOf = {};
    const taken = new Set();
    FIELDS.forEach((f) => { const i = header.findIndex((h, x) => !taken.has(x) && ALIASES[f].includes(h)); if (i >= 0) { colOf[f] = i; taken.add(i); } });
    FIELDS.forEach((f) => { if (colOf[f] !== undefined) return; const i = header.findIndex((h, x) => !taken.has(x) && h && ALIASES[f].some((a) => a.length >= 4 && h.startsWith(a))); if (i >= 0) { colOf[f] = i; taken.add(i); } });
    if (colOf.sku === undefined || colOf.product_name === undefined) throw new Error('ไม่พบคอลัมน์ Barcode/รหัสสินค้า และ ชื่อสินค้า ในแถวแรก');
    const out = [], errors = [];
    matrix.slice(1).forEach((r, i) => {
      const o = {};
      FIELDS.forEach((f) => { const v = colOf[f] === undefined ? '' : r[colOf[f]]; o[f] = v == null ? '' : (v instanceof Date ? '' : String(v).trim()); });
      const line = i + 2;
      if (!o.sku) return errors.push('แถว ' + line + ': ไม่มี Barcode/รหัสสินค้า');
      if (!o.product_name) return errors.push('แถว ' + line + ': ไม่มีชื่อสินค้า');
      for (const f of ['cost', 'price', 'retail', 'stock', 'min_stock']) {
        if (o[f] === '') continue;
        const n = Number(String(o[f]).replace(/,/g, ''));
        if (!isFinite(n) || n < 0) return errors.push('แถว ' + line + ': ' + f + ' ต้องเป็นตัวเลขไม่ติดลบ ("' + o[f] + '")');
        o[f] = n;
      }
      out.push(o);
    });
    const seen = new Set(); const dup = [];
    out.forEach((o) => { if (seen.has(o.sku)) dup.push(o.sku); seen.add(o.sku); });
    if (dup.length) errors.push('Barcode ซ้ำในไฟล์: ' + [...new Set(dup)].slice(0, 5).join(', ') + (dup.length > 5 ? '…' : ''));
    return { rows: out, errors, mapped: Object.keys(colOf) };
  }

  Views.import = function (root) {
    const file = el('input', { type: 'file', accept: '.xlsx,.csv,.txt', 'aria-label': 'เลือกไฟล์' });
    const mode = el('select', { 'aria-label': 'วิธีจัดการสต็อก' },
      el('option', { value: 'keep' }, 'ไม่แตะสต็อกของสินค้าเดิม (แก้เฉพาะชื่อ/ราคา)'),
      el('option', { value: 'set' }, 'ตั้งสต็อก = ค่าในไฟล์ (นับสต็อกใหม่)'),
      el('option', { value: 'add' }, 'บวกสต็อกตามไฟล์ (รับของเข้า)'));
    const out = el('div', {});
    let parsed = null;

    file.addEventListener('change', async () => {
      out.replaceChildren(); parsed = null;
      const f = file.files[0]; if (!f) return;
      try {
        const m = await U.busy(() => readFile(f));
        parsed = mapRows(m);
      } catch (e) { out.appendChild(el('div', { class: 'alert err' }, icon('alert', 18), e.message)); return; }
      renderPreview();
    });

    function renderPreview() {
      out.replaceChildren();
      const { rows, errors, mapped } = parsed;
      out.appendChild(el('div', { class: 'alert ' + (errors.length ? 'warn' : 'ok') }, icon(errors.length ? 'alert' : 'check', 18),
        'พร้อมนำเข้า ' + rows.length + ' แถว' + (errors.length ? ' · ข้ามแถวที่ผิด/ซ้ำ ' + errors.length + ' รายการ' : '') + ' · คอลัมน์ที่พบ: ' + mapped.join(', ')));
      if (errors.length) out.appendChild(el('details', { class: 'card' }, el('summary', { text: 'ดูรายการที่ผิดพลาด' }), el('ul', { class: 'errlist' }, errors.slice(0, 30).map((e) => el('li', { text: e })))));
      const cols = ['sku', 'product_name', 'cost', 'price', 'retail', 'stock'];
      out.appendChild(el('div', { class: 'tablewrap' }, el('table', {},
        el('thead', {}, el('tr', {}, cols.map((c) => el('th', { text: c })))),
        el('tbody', {}, rows.slice(0, 8).map((r) => el('tr', {}, cols.map((c) => el('td', { text: r[c] === '' ? '—' : String(r[c]) }))))))));
      if (rows.length > 8) out.appendChild(el('p', { class: 'muted', text: 'แสดง 8 แถวแรกจาก ' + rows.length }));
      out.appendChild(el('button', { class: 'btn primary lg', type: 'button', disabled: !rows.length, onclick: run }, icon('upload', 20), 'นำเข้า ' + rows.length + ' แถว'));
    }

    async function run() {
      if (!(await U.confirm('ยืนยันนำเข้า', 'จะเพิ่ม/อัปเดตสินค้า ' + parsed.rows.length + ' รายการ ในชีตจริง', 'นำเข้า'))) return;
      const total = { added: 0, updated: 0, errors: [] };
      try {
        await U.busy(async () => {
          for (let i = 0; i < parsed.rows.length; i += 300) {
            const r = await API.call('importProducts', { rows: parsed.rows.slice(i, i + 300), stock_mode: mode.value });
            total.added += r.added; total.updated += r.updated; total.errors.push(...(r.errors || []));
          }
        });
      } catch (e) { U.toast(e.message + ' (บางส่วนอาจนำเข้าไปแล้ว)', 'err'); }
      await App.refreshProducts();
      out.replaceChildren(el('div', { class: 'alert ok' }, icon('check', 18), 'นำเข้าเสร็จ: เพิ่มใหม่ ' + total.added + ' · อัปเดต ' + total.updated + (total.errors.length ? ' · ผิดพลาด ' + total.errors.length : '')));
      if (total.errors.length) out.appendChild(el('ul', { class: 'errlist' }, total.errors.slice(0, 30).map((e) => el('li', { text: e }))));
      file.value = ''; parsed = null;
    }

    function template() {
      const csv = '﻿sku,product_name,price,stock,category,min_stock,barcode\r\nP100,ตัวอย่างสินค้า,25,100,เครื่องดื่ม,10,8850000000100\r\n';
      const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'products-template.csv' });
      document.body.appendChild(a); a.click(); a.remove();
    }

    root.append(
      el('h1', { class: 'page-title' }, 'นำเข้าสินค้าจากไฟล์'),
      el('section', { class: 'card form' },
        el('p', { class: 'muted', text: 'รองรับ Excel (.xlsx) และ CSV — แถวแรกเป็นหัวตาราง ต้องมีอย่างน้อย Barcode/รหัสสินค้า และ ชื่อสินค้า — ใช้หัวคอลัมน์เดียวกับชีต Products ได้เลย ช่องว่างจะไม่ทับค่าเดิม' }),
        el('button', { class: 'btn', type: 'button', onclick: template }, icon('download', 18), 'ดาวน์โหลดไฟล์ตัวอย่าง (CSV)'),
        U.field('เลือกไฟล์', file), U.field('ถ้ามีสินค้านี้อยู่แล้ว', mode)),
      out);
  };
})();
