// หน้าแดชบอร์ดภาพรวม (Chart.js เก็บไว้ในรีโป ไม่พึ่ง CDN)
(function () {
  'use strict';
  const { el, icon } = U;
  window.Views = window.Views || {};
  let charts = [];

  // พาเลตต์สีข้อมูล (ใช้ซ้ำทุกกราฟ ให้ทั้งแอปดูเป็นระบบเดียวกัน)
  const PAL = ['#0f766e', '#d97706', '#4f46e5', '#be185d', '#0369a1', '#65a30d', '#7c3aed', '#64748b'];
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function kpi(label, value, sub, tone) {
    return el('div', { class: 'kpi ' + (tone || '') }, el('div', { class: 'k-label', text: label }), el('div', { class: 'k-value', text: value }), sub ? el('div', { class: 'k-sub', text: sub }) : null);
  }
  const card = (title, child) => el('section', { class: 'card' }, el('h2', { class: 'card-title', text: title }), child);

  Views.dash = async function (root) {
    charts.forEach((c) => c.destroy()); charts = [];
    const days = el('select', { 'aria-label': 'ช่วงเวลา' }, [7, 30, 90].map((d) => el('option', { value: d, selected: d === (App.state.dashDays || 30) }, 'ย้อนหลัง ' + d + ' วัน')));
    const body = el('div', {});
    root.append(el('div', { class: 'title-row' }, el('h1', { class: 'page-title' }, 'ภาพรวม'), days), body);
    days.addEventListener('change', () => { App.state.dashDays = Number(days.value); load(); });

    async function load() {
      charts.forEach((c) => c.destroy()); charts = [];
      body.replaceChildren(el('div', { class: 'skeleton' }), el('div', { class: 'skeleton' }));
      let d;
      try { d = await API.call('getDashboard', { days: App.state.dashDays || 30 }); }
      catch (e) { body.replaceChildren(el('div', { class: 'alert err' }, icon('alert', 18), e.message)); return; }
      await U.loadScript('vendor/chart.umd.js');
      body.replaceChildren();
      const sumPeriod = d.daily.reduce((a, x) => a + x.total, 0);
      const k = [
        kpi('ยอดขายวันนี้', U.money(d.today.total), d.today.orders + ' บิล'),
        kpi('ยอดขายเดือนนี้', U.money(d.month.total), d.month.orders + ' บิล'),
        kpi('ยอดรวมช่วงที่เลือก', U.money(sumPeriod), 'เฉลี่ย ' + U.money(sumPeriod / d.daily.length) + '/วัน')
      ];
      if (d.profit) k.push(kpi('กำไรขั้นต้นเดือนนี้', U.money(d.profit.month), d.profit.margin_pct == null ? 'ยังไม่มีต้นทุนให้คำนวณ' : d.profit.margin_pct.toFixed(1) + '% · ครอบคลุม ' + (d.profit.coverage_pct || 0).toFixed(0) + '% ของยอดขาย'));
      if (d.po) { k.push(kpi('ใบสั่งซื้อรอรับของ', U.num(d.po.open_count), 'สั่งเดือนนี้ ' + U.money(d.po.month_total))); }
      k.push(kpi('สินค้าใกล้หมด', U.num(d.low_stock_count), 'จาก ' + U.num(d.product_count) + ' รายการ', d.low_stock_count ? 'warn' : ''));
      k.push(kpi('ยังไม่ตั้งราคาขาย', U.num(d.missing_price_count), d.no_cost_count != null ? 'ไม่มีต้นทุน ' + U.num(d.no_cost_count) + ' รายการ' : 'ขายไม่ได้จนกว่าจะตั้งราคา', d.missing_price_count ? 'warn' : ''));
      k.push(kpi(d.inventory_value_cost != null ? 'มูลค่าสต็อก (ต้นทุน)' : 'มูลค่าสต็อก (ราคาขาย)', U.money(d.inventory_value_cost != null ? d.inventory_value_cost : d.inventory_value_sale)));
      body.append(el('div', { class: 'kpis' }, k));

      const c1 = el('canvas', { role: 'img', 'aria-label': 'กราฟยอดขายรายวัน' });
      body.append(card('ยอดขายรายวัน', el('div', { class: 'chart tall' }, c1)));
      const text = css('--text-2'), grid = css('--line');
      Chart.defaults.font.family = getComputedStyle(document.body).fontFamily; Chart.defaults.color = text;
      const fmtDay = (s) => s.slice(8) + '/' + s.slice(5, 7);
      charts.push(new Chart(c1, { type: 'line', data: { labels: d.daily.map((x) => fmtDay(x.date)), datasets: [{ label: 'ยอดขาย', data: d.daily.map((x) => x.total), borderColor: PAL[0], backgroundColor: PAL[0] + '22', fill: true, tension: 0.3, pointRadius: d.daily.length > 31 ? 0 : 3 }] },
        options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => U.money(c.parsed.y) } } }, scales: { y: { beginAtZero: true, grid: { color: grid }, ticks: { callback: (v) => U.num(v) } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } } } } }));

      if (d.top_products.length) {
        const c2 = el('canvas', { role: 'img', 'aria-label': 'สินค้าขายดี' });
        body.append(card('สินค้าขายดี (ตามยอดเงิน)', el('div', { class: 'chart' }, c2)));
        charts.push(new Chart(c2, { type: 'bar', data: { labels: d.top_products.map((x) => x.name), datasets: [{ data: d.top_products.map((x) => x.value), backgroundColor: PAL[0], borderRadius: 4 }] },
          options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => U.money(c.parsed.x) } } }, scales: { x: { beginAtZero: true, grid: { color: grid }, ticks: { callback: (v) => U.num(v) } }, y: { grid: { display: false } } } } }));
      }
      if (d.by_category.length) {
        const c3 = el('canvas', { role: 'img', 'aria-label': 'สัดส่วนยอดขายตามหมวด' });
        body.append(card('ยอดขายตามหมวดหมู่', el('div', { class: 'chart' }, c3)));
        charts.push(new Chart(c3, { type: 'doughnut', data: { labels: d.by_category.map((x) => x.name), datasets: [{ data: d.by_category.map((x) => x.value), backgroundColor: PAL, borderColor: css('--surface'), borderWidth: 2 }] },
          options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => ' ' + c.label + ': ' + U.money(c.parsed) } } } } }));
      }
      if (d.by_user.length) {
        body.append(card('ยอดขายตามพนักงาน', el('ul', { class: 'rank' }, d.by_user.map((u, i) => el('li', {}, el('span', { text: (i + 1) + '. ' + u.name }), el('b', { text: U.money(u.value) }))))));
      }
      if (d.po && d.po.recent.length) {
        body.append(card('ใบสั่งซื้อล่าสุด', el('ul', { class: 'rank' }, d.po.recent.map((p) => el('li', {}, el('span', { text: p.po_no + ' · ' + p.bill_to + ' · ' + p.items + ' รายการ' }), el('span', { class: 'badge ' + ({ 'รับครบ': 'ok', 'ยกเลิก': 'bad' }[p.status] || 'warn') }, p.status))))));
      }
      body.append(card('สินค้าใกล้หมด / หมด', d.low_stock.length
        ? el('ul', { class: 'rank' }, d.low_stock.map((p) => el('li', {}, el('span', { text: p.name }), el('span', { class: 'badge ' + (p.stock <= 0 ? 'bad' : 'warn') }, p.stock <= 0 ? 'หมด' : 'เหลือ ' + U.num(p.stock) + ' / ขั้นต่ำ ' + U.num(p.min_stock)))))
        : el('p', { class: 'muted', text: 'ไม่มีสินค้าที่ต่ำกว่าขั้นต่ำ 🎉' })));
    }
    load();
  };
})();
