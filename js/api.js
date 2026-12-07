// ชั้นเรียก API: โหมดจริง = Apps Script Web App / โหมดเดโม = localStorage (ไว้ลองหน้าตา ไม่ต้องมีหลังบ้าน)
(function () {
  'use strict';
  const CFG = window.APP_CONFIG;
  const API = (window.API = {});
  API.demo = !CFG.API_URL;

  const SKEY = 'meiji.session.v1';
  API.session = null;
  try {
    const s = JSON.parse(localStorage.getItem(SKEY) || 'null');
    if (s && s.exp > Date.now()) API.session = s;
  } catch (e) { /* ignore */ }
  API.saveSession = (s) => { API.session = s; try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) { /* ignore */ } };

  class ApiError extends Error { constructor(m, code) { super(m); this.code = code; } }
  API.ApiError = ApiError;

  async function post(body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    let res;
    try {
      // text/plain = "simple request" ไม่ทำ CORS preflight (Apps Script ไม่รองรับ OPTIONS)
      res = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', credentials: 'omit', signal: ctrl.signal });
    } catch (e) {
      throw new ApiError(e.name === 'AbortError' ? 'เซิร์ฟเวอร์ตอบช้า ลองใหม่อีกครั้ง' : 'เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ต', 'network');
    } finally { clearTimeout(timer); }
    let json;
    try { json = await res.json(); } catch (e) { throw new ApiError('เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง (ตรวจว่าตั้ง Web App เป็น Anyone)', 'bad'); }
    return json;
  }

  API.login = async function (username, pin) {
    const r = API.demo ? await Demo.handle('login', { username, pin }) : await post({ action: 'login', username, pin });
    if (!r.ok) throw new ApiError(r.error || 'เข้าสู่ระบบไม่สำเร็จ', 'auth');
    const s = { token: r.data.token, user: r.data.user, exp: Date.now() + (r.data.expires_hours || CFG.SESSION_HOURS) * 3600 * 1000 };
    API.saveSession(s);
    return s;
  };
  API.logout = () => API.saveSession(null);

  API.call = async function (action, data) {
    if (!API.session) throw new ApiError('กรุณาเข้าสู่ระบบ', 'auth');
    const r = API.demo ? await Demo.handle(action, data || {}, API.session) : await post({ action, token: API.session.token, data: data || {} });
    if (!r.ok) {
      const expired = /เซสชันหมดอายุ/.test(r.error || '');
      if (expired) { API.logout(); window.dispatchEvent(new Event('session-expired')); }
      throw new ApiError(r.error || 'เกิดข้อผิดพลาด', expired ? 'auth' : 'server');
    }
    return r.data;
  };

  // ======================= DEMO BACKEND (ข้อมูลตัวอย่างจากชีตจริง) =======================
  const Demo = {};
  const DKEY = 'meiji.demo.v2';
  const DEMO_USERS = [
    { username: 'admin', display_name: 'ผู้ดูแล (เดโม)', role: 'admin', pin: '246810', active: true },
    { username: 'sales', display_name: 'พนักงานขาย (เดโม)', role: 'sales', pin: '135790', active: true },
    { username: 'stock', display_name: 'พนักงานคลัง (เดโม)', role: 'stock', pin: '975310', active: true }
  ];
  const catOf = (n) => /ไพเกน|บัลแกเรีย|โยเกิร์ต|ธรรมชาติ|มิกซ์เบอร์รี่|\dg /.test(n) ? 'โยเกิร์ต' : /เนย|ครีม|Butter/i.test(n) ? 'เนย/ครีม' : 'นม/เครื่องดื่ม';
  const dayStr = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const nowStr = () => { const n = new Date(); return dayStr(n) + ' ' + n.toTimeString().slice(0, 8); };
  function seed() {
    let seedN = 11; const rnd = () => (seedN = (seedN * 16807) % 2147483647) / 2147483647;
    const src = window.KSC_SEED || [{ sku: '8850000000011', name: 'สินค้าตัวอย่าง', cost: 10, img: '' }];
    const products = src.map((x, i) => {
      const priced = i % 5 !== 0; // เว้นบางรายการให้ "ยังไม่ตั้งราคา" เหมือนชีตจริง
      const price = priced && x.cost ? Math.ceil(x.cost * 1.2 * 2) / 2 : null;
      return { sku: x.sku, barcode: x.sku, product_name: x.name, cost: x.cost, price, retail: priced && x.cost ? Math.ceil(x.cost * 1.3) : null, special: '', stock: Math.floor(rnd() * 60), min_stock: 12, category: catOf(x.name), image_url: x.img || '' };
    });
    const sellable = products.filter((p) => p.price);
    const sales = [];
    for (let d = 29; d >= 0; d--) {
      const day = new Date(Date.now() - d * 86400000), ds = dayStr(day), orders = 2 + Math.floor(rnd() * 5);
      for (let o = 0; o < orders; o++) {
        const sid = 'SD' + ds + o, lines = 1 + Math.floor(rnd() * 3);
        for (let l = 0; l < lines; l++) { const p = sellable[Math.floor(rnd() * sellable.length)], q = 1 + Math.floor(rnd() * 12); sales.push({ sale_id: sid, datetime: ds + ' 1' + o + ':00:00', username: rnd() > 0.5 ? 'sales' : 'admin', sku: p.sku, product_name: p.product_name, qty: q, tier: 'price', price: p.price, cost: p.cost, total: p.price * q }); }
      }
    }
    return { products, customers: [{ customer_id: 'C001', name: 'ลูกค้าทั่วไป', phone: '', address: '' }, { customer_id: 'C002', name: 'ร้านตัวอย่าง', phone: '0800000000', address: 'พัทยา' }], sales, pos: [], users: DEMO_USERS };
  }
  function load() { try { const d = JSON.parse(localStorage.getItem(DKEY)); if (d && d.products) return d; } catch (e) { /* ignore */ } const d = seed(); save(d); return d; }
  function save(d) { try { localStorage.setItem(DKEY, JSON.stringify(d)); } catch (e) { throw new Error('พื้นที่เก็บข้อมูลเดโมเต็ม (ไฟล์เสียง/รูปใหญ่เกินไป)'); } }
  const ok = (data) => ({ ok: true, data });
  const bad = (error) => ({ ok: false, error });
  const delay = () => new Promise((r) => setTimeout(r, 120));
  const ALL = 'asx';
  const PERM = { getMeta: ALL, getProducts: ALL, getCustomers: ALL, getDashboard: ALL, sell: 'as', saveCustomer: 'as', createPO: ALL, listPO: ALL, uploadFile: ALL, receivePO: 'ax', receive: 'ax', cancelPO: 'a', getFile: 'ax', adjustStock: 'a', saveProduct: 'ax', importProducts: 'ax', bulkMarkup: 'a', listUsers: 'a', saveUser: 'a', changePin: ALL };
  const num = (v) => { if (v === '' || v === null || v === undefined) return null; const n = Number(String(v).replace(/,/g, '')); return isFinite(n) && n >= 0 ? n : NaN; };
  const poStatus = (it) => it.every((i) => i.status === 'ยกเลิก') ? 'ยกเลิก' : it.every((i) => i.status === 'รับครบ' || i.status === 'ยกเลิก') ? 'รับครบ' : it.some((i) => i.received_qty > 0) ? 'รับบางส่วน' : 'สั่งแล้ว';

  Demo.handle = async function (action, d, session) {
    await delay();
    const db = load();
    if (action === 'login') {
      const u = db.users.find((x) => x.username === String(d.username).toLowerCase().trim());
      if (!u || !u.active || u.pin !== String(d.pin)) return bad('ชื่อผู้ใช้หรือ PIN ไม่ถูกต้อง');
      return ok({ token: 'demo', user: { username: u.username, role: u.role, display_name: u.display_name }, expires_hours: 12 });
    }
    const role = session.user.role, me = session.user;
    const code = { admin: 'a', sales: 's', stock: 'x' }[role];
    if (!(PERM[action] || '').includes(code)) return bad('ไม่มีสิทธิ์ทำรายการนี้');
    const seeCost = role !== 'sales';
    const pub = (p) => { const o = Object.assign({}, p); if (!seeCost) delete o.cost; return o; };
    try {
      switch (action) {
        case 'getMeta': return ok({ bill_to: ['KSC', 'EKT'], tiers: [{ key: 'price', label: 'ราคาขายปกติ' }, { key: 'retail', label: 'ราคาปลีก' }], version: '1.1' });
        case 'getProducts': return ok(db.products.map(pub));
        case 'getCustomers': return ok(db.customers);
        case 'saveCustomer': {
          if (!String(d.name || '').trim()) return bad('กรุณากรอกชื่อลูกค้า');
          const id = d.customer_id || 'C' + String(db.customers.length + 1).padStart(3, '0');
          const rec = { customer_id: id, name: d.name.trim(), phone: d.phone || '', address: d.address || '' };
          const i = db.customers.findIndex((c) => c.customer_id === id); if (i >= 0) db.customers[i] = rec; else db.customers.push(rec);
          save(db); return ok({ customer_id: id });
        }
        case 'saveProduct': {
          const sku = String(d.sku || '').trim(); if (!sku || !String(d.product_name || '').trim()) return bad('ต้องมีรหัสและชื่อสินค้า');
          const f = {}; for (const k of ['cost', 'price', 'retail', 'min_stock', 'stock']) { f[k] = num(d[k]); if (Number.isNaN(f[k])) return bad('ตัวเลขไม่ถูกต้อง: ' + k); }
          const rec = { sku, barcode: sku, product_name: d.product_name.trim(), cost: f.cost, price: f.price, retail: f.retail, special: d.special || '', stock: f.stock || 0, min_stock: f.min_stock || 0, category: d.category || '', image_url: d.image_url || '' };
          const i = db.products.findIndex((p) => p.sku === sku);
          if (i >= 0) { rec.stock = db.products[i].stock; rec.image_url = rec.image_url || db.products[i].image_url; db.products[i] = rec; } else db.products.push(rec);
          save(db); return ok({ sku });
        }
        case 'receive': {
          for (const it of d.items) { if (!db.products.find((x) => x.sku === it.sku)) return bad('ไม่พบสินค้า ' + it.sku); if (!(Number(it.qty) > 0)) return bad('จำนวนไม่ถูกต้อง'); }
          d.items.forEach((it) => { db.products.find((x) => x.sku === it.sku).stock += Number(it.qty); });
          save(db); return ok({ count: d.items.length });
        }
        case 'adjustStock': { const p = db.products.find((x) => x.sku === d.sku); if (!p) return bad('ไม่พบสินค้า'); const n = num(d.stock); if (n === null || Number.isNaN(n)) return bad('จำนวนสต็อกไม่ถูกต้อง'); p.stock = n; save(db); return ok({ stock: n }); }
        case 'sell': {
          if (db.sales.some((s) => s.sale_id === d.sale_id)) return ok({ sale_id: d.sale_id, duplicate: true });
          const tier = d.tier === 'retail' ? 'retail' : 'price', need = {};
          d.items.forEach((it) => { need[it.sku] = (need[it.sku] || 0) + Number(it.qty); });
          for (const sku of Object.keys(need)) {
            const p = db.products.find((x) => x.sku === sku); if (!p) return bad('ไม่พบสินค้า ' + sku);
            if (!(p[tier] > 0)) return bad('ยังไม่ได้ตั้ง' + (tier === 'retail' ? 'ราคาปลีก' : 'ราคาขายปกติ') + ': ' + p.product_name);
            if (p.stock < need[sku]) return bad('สต็อกไม่พอ: ' + p.product_name + ' (เหลือ ' + p.stock + ')');
          }
          let total = 0; const cust = db.customers.find((c) => c.customer_id === d.customer_id);
          d.items.forEach((it) => { const p = db.products.find((x) => x.sku === it.sku); p.stock -= Number(it.qty); const t = p[tier] * it.qty; total += t; db.sales.push({ sale_id: d.sale_id, datetime: nowStr(), username: me.username, customer_id: cust ? cust.customer_id : '', sku: p.sku, product_name: p.product_name, qty: Number(it.qty), tier, price: p[tier], cost: p.cost, total: t, lat: d.lat, lng: d.lng }); });
          save(db); return ok({ sale_id: d.sale_id, total });
        }
        case 'createPO': {
          if (!d.bill_to) return bad('เลือก "ออกบิลในนาม"');
          const month = dayStr(new Date()).slice(0, 7).replace('-', ''), prefix = 'PO' + month + '-';
          const n = db.pos.filter((p) => p.po_no.startsWith(prefix)).length + 1;
          const items = d.items.map((it) => { const p = db.products.find((x) => x.sku === it.sku); return p ? { sku: p.sku, name: p.product_name, qty: Number(it.qty), unit_cost: p.cost, received_qty: 0, status: 'สั่งแล้ว' } : null; });
          if (items.includes(null)) return bad('ไม่พบสินค้าบางรายการ');
          const po = { po_no: prefix + String(n).padStart(3, '0'), date: nowStr(), orderer: d.orderer || me.display_name, bill_to: d.bill_to, image_file: d.image_file || '', audio_file: d.audio_file || '', note: d.note || '', created_by: me.username, received_date: '', items };
          db.pos.push(po); save(db);
          return ok({ po_no: po.po_no, lines: items.length, total: items.reduce((a, i) => a + (i.unit_cost || 0) * i.qty, 0) });
        }
        case 'listPO': {
          let list = db.pos.filter((p) => role !== 'sales' || p.created_by === me.username).map((p) => {
            const g = JSON.parse(JSON.stringify(p)); g.status = poStatus(g.items);
            g.total = seeCost ? g.items.reduce((a, i) => a + (i.unit_cost || 0) * i.qty, 0) : 0;
            if (!seeCost) g.items.forEach((i) => { i.unit_cost = null; }); return g;
          });
          if (d.only_open) list = list.filter((g) => g.status === 'สั่งแล้ว' || g.status === 'รับบางส่วน');
          return ok(list.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 100));
        }
        case 'receivePO': {
          const po = db.pos.find((p) => p.po_no === d.po_no); if (!po) return bad('ไม่พบใบสั่งซื้อ');
          for (const r of d.items) { const it = po.items.find((i) => i.sku === r.sku && i.status !== 'ยกเลิก'); if (!it) return bad('สินค้า ' + r.sku + ' ไม่อยู่ในใบสั่งนี้'); if (Number(r.qty) > it.qty - it.received_qty + 1e-9) return bad('รับเกินจำนวนที่สั่ง: ' + it.name + ' (ค้างรับ ' + (it.qty - it.received_qty) + ')'); }
          d.items.forEach((r) => { const it = po.items.find((i) => i.sku === r.sku); it.received_qty += Number(r.qty); it.status = it.received_qty >= it.qty ? 'รับครบ' : 'รับบางส่วน'; db.products.find((x) => x.sku === r.sku).stock += Number(r.qty); });
          po.received_date = dayStr(new Date()); save(db); return ok({ po_no: po.po_no, count: d.items.length });
        }
        case 'cancelPO': {
          const po = db.pos.find((p) => p.po_no === d.po_no); if (!po) return bad('ไม่พบใบสั่งซื้อ');
          if (po.items.some((i) => i.received_qty > 0)) return bad('ใบสั่งนี้รับของไปแล้วบางส่วน ยกเลิกไม่ได้');
          po.items.forEach((i) => { i.status = 'ยกเลิก'; }); save(db); return ok({ po_no: po.po_no });
        }
        case 'uploadFile': {
          if ((d.kind === 'product' || d.kind === 'receipt') && !seeCost) return bad('ไม่มีสิทธิ์ทำรายการนี้');
          if (!/^data:(image|audio)\//.test(String(d.dataUrl))) return bad('ไฟล์ไม่ถูกต้อง');
          return ok({ id: 'demo', url: d.dataUrl });
        }
        case 'getFile': return String(d.url || '').startsWith('data:') ? ok({ dataUrl: d.url }) : bad('ไม่พบไฟล์');
        case 'importProducts': {
          let added = 0, updated = 0; const errors = [], seen = new Set();
          d.rows.forEach((r, i) => {
            const sku = String(r.sku || '').trim(), name = String(r.product_name || '').trim();
            if (!sku || !name) { errors.push('แถว ' + (i + 2) + ': ต้องมี Barcode และชื่อสินค้า'); return; }
            if (seen.has(sku)) { errors.push('แถว ' + (i + 2) + ': Barcode ซ้ำในไฟล์ (' + sku + ')'); return; } seen.add(sku);
            const f = {}; for (const k of ['cost', 'price', 'retail', 'stock', 'min_stock']) f[k] = num(r[k]);
            const ex = db.products.find((p) => p.sku === sku);
            if (ex) { ex.product_name = name; for (const k of ['cost', 'price', 'retail']) if (f[k] !== null) ex[k] = f[k]; if (r.special) ex.special = r.special; if (r.image_url) ex.image_url = r.image_url; if (r.category) ex.category = r.category; if (d.stock_mode === 'set') ex.stock = f.stock || 0; else if (d.stock_mode === 'add') ex.stock += f.stock || 0; updated++; }
            else { db.products.push({ sku, barcode: sku, product_name: name, cost: f.cost, price: f.price, retail: f.retail, special: r.special || '', stock: f.stock || 0, min_stock: f.min_stock || 0, category: r.category || '', image_url: r.image_url || '' }); added++; }
          });
          save(db); return ok({ added, updated, errors, error_count: errors.length });
        }
        case 'bulkMarkup': {
          const pct = Number(d.percent); if (!(pct >= 0 && pct <= 500)) return bad('เปอร์เซ็นต์ไม่ถูกต้อง');
          const tier = d.tier === 'retail' ? 'retail' : 'price', step = Number(d.round) || 0, only = d.only_empty !== false; let count = 0; const sample = [];
          db.products.forEach((p) => { if (!(p.cost > 0)) return; if (only && p[tier] > 0) return; let np = p.cost * (1 + pct / 100); np = step ? Math.ceil(np / step - 1e-9) * step : Math.round(np * 100) / 100; p[tier] = Math.round(np * 100) / 100; count++; if (sample.length < 5) sample.push({ name: p.product_name, cost: p.cost, price: p[tier] }); });
          save(db); return ok({ count, sample });
        }
        case 'listUsers': return ok(db.users.map((u) => ({ username: u.username, display_name: u.display_name, role: u.role, active: u.active })));
        case 'saveUser': {
          const u = db.users.find((x) => x.username === d.username);
          if (u) { Object.assign(u, { display_name: d.display_name || u.display_name, role: d.role, active: d.active !== false }); if (d.pin) u.pin = d.pin; }
          else { if (!d.pin) return bad('ผู้ใช้ใหม่ต้องตั้ง PIN'); db.users.push({ username: d.username, display_name: d.display_name || d.username, role: d.role, pin: d.pin, active: true }); }
          save(db); return ok({ username: d.username });
        }
        case 'changePin': { const u = db.users.find((x) => x.username === me.username); if (u.pin !== String(d.old_pin)) return bad('PIN เดิมไม่ถูกต้อง'); u.pin = String(d.new_pin); save(db); return ok({ changed: true }); }
        case 'getDashboard': {
          const days = Math.min(Math.max(parseInt(d.days, 10) || 30, 7), 90), today = dayStr(new Date()), month = today.slice(0, 7);
          const daily = {}; for (let i = days - 1; i >= 0; i--) daily[dayStr(new Date(Date.now() - i * 86400000))] = 0;
          const pmap = {}; db.products.forEach((p) => { pmap[p.sku] = p; });
          let tT = 0, mT = 0, mProfit = 0, mKnown = 0; const oT = {}, oM = {}, prod = {}, cat = {}, usr = {};
          db.sales.forEach((s) => {
            const day = s.datetime.slice(0, 10);
            if (daily[day] !== undefined) { daily[day] += s.total; prod[s.product_name] = (prod[s.product_name] || 0) + s.total; const c = (pmap[s.sku] && pmap[s.sku].category) || 'ไม่ระบุ'; cat[c] = (cat[c] || 0) + s.total; usr[s.username] = (usr[s.username] || 0) + s.total; }
            if (day === today) { tT += s.total; oT[s.sale_id] = 1; }
            if (day.slice(0, 7) === month) { mT += s.total; oM[s.sale_id] = 1; if (s.cost != null) { mProfit += s.total - s.cost * s.qty; mKnown += s.total; } }
          });
          const top = (o, n) => Object.keys(o).map((k) => ({ name: k, value: o[k] })).sort((a, b) => b.value - a.value).slice(0, n);
          const low = db.products.filter((p) => p.stock <= p.min_stock);
          const out = {
            today: { total: tT, orders: Object.keys(oT).length }, month: { total: mT, orders: Object.keys(oM).length },
            daily: Object.keys(daily).map((k) => ({ date: k, total: daily[k] })), top_products: top(prod, 8), by_category: top(cat, 8), by_user: role === 'admin' ? top(usr, 10) : [],
            low_stock: low.slice(0, 20).map((p) => ({ sku: p.sku, name: p.product_name, stock: p.stock, min_stock: p.min_stock })), low_stock_count: low.length,
            product_count: db.products.length, missing_price_count: db.products.filter((p) => !(p.price > 0)).length,
            inventory_value_sale: db.products.reduce((a, p) => a + (p.price || 0) * p.stock, 0)
          };
          if (seeCost) {
            out.inventory_value_cost = db.products.reduce((a, p) => a + (p.cost || 0) * p.stock, 0);
            out.no_cost_count = db.products.filter((p) => !(p.cost > 0)).length;
            const pos = db.pos.map((p) => ({ po_no: p.po_no, date: p.date, status: poStatus(p.items), orderer: p.orderer, bill_to: p.bill_to, items: p.items.length, total: p.items.reduce((a, i) => a + (i.unit_cost || 0) * i.qty, 0) })).sort((a, b) => (a.date < b.date ? 1 : -1));
            out.po = { open_count: pos.filter((p) => p.status === 'สั่งแล้ว' || p.status === 'รับบางส่วน').length, month_total: pos.filter((p) => p.date.slice(0, 7) === month && p.status !== 'ยกเลิก').reduce((a, p) => a + p.total, 0), recent: pos.slice(0, 5) };
          }
          if (role === 'admin') out.profit = { month: mProfit, margin_pct: mKnown ? mProfit / mKnown * 100 : null, coverage_pct: mT ? mKnown / mT * 100 : null };
          return ok(out);
        }
        default: return bad('ไม่รู้จักคำสั่ง');
      }
    } catch (e) { return bad(e.message); }
  };
  API.resetDemo = () => { try { localStorage.removeItem(DKEY); } catch (e) { /* ignore */ } };
})();
