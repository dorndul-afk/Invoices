// Service worker: เก็บไฟล์หน้าแอปไว้เปิดเร็ว/ใช้ออฟไลน์ได้ (ข้อมูลธุรกิจไม่ถูกแคช — ทุกคำสั่งไป API สดเสมอ)
const VERSION = 'meiji-v1.1.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/config.js', 'js/util.js', 'js/seed-ksc.js', 'js/api.js', 'js/voice.js', 'js/media.js', 'js/picker.js',
  'js/view-trade.js', 'js/view-orders.js', 'js/view-products.js', 'js/view-import.js', 'js/view-dash.js', 'js/view-more.js', 'js/app.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png'
];
const LAZY = ['vendor/chart.umd.js', 'vendor/html5-qrcode.min.js', 'vendor/read-excel-file.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL).then(() => Promise.allSettled(LAZY.map((u) => c.add(u))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // API (script.google.com) และไฟล์ภายนอกไม่ยุ่ง
  // เอกสารหลัก: เอาจากเครือข่ายก่อน (ได้เวอร์ชันใหม่เสมอ) ถ้าออฟไลน์ใช้แคช
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put('index.html', copy)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  // ไฟล์อื่น: แคชก่อน แล้วอัปเดตเบื้องหลัง
  e.respondWith(caches.match(req).then((hit) => {
    const net = fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
