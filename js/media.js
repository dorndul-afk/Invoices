// ฟีเจอร์เครื่องมือในสมาร์ทโฟน: กล้อง (ถ่ายรูป/สแกนบาร์โค้ด), พิกัด GPS, สั่นเตือน, ตรวจเบราว์เซอร์ในแอป
(function () {
  'use strict';
  const { el, icon } = U;
  const Media = (window.Media = {});

  // เบราว์เซอร์ในแอป (LINE/Facebook ฯลฯ) มักปิดกล้อง/ไมค์ — เตือนให้เปิดในเบราว์เซอร์จริง
  Media.inAppBrowser = () => /Line\/|FBAN|FBAV|Instagram|MicroMessenger|Messenger/i.test(navigator.userAgent);

  Media.feedback = function () {
    try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* ignore */ }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = new C(); const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 1100; g.gain.value = 0.05; o.connect(g); g.connect(ctx.destination); o.start();
      setTimeout(() => { o.stop(); ctx.close(); }, 90);
    } catch (e) { /* ignore */ }
  };

  // ---------- ถ่ายรูป: ใช้ input[capture] ทำงานได้ทั้ง iOS/Android และในเบราว์เซอร์ที่ getUserMedia ไม่ผ่าน ----------
  Media.takePhoto = function () {
    return new Promise((resolve) => {
      const inp = el('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'offscreen' });
      let settled = false;
      inp.addEventListener('change', () => { settled = true; const f = inp.files && inp.files[0]; inp.remove(); resolve(f || null); });
      window.addEventListener('focus', () => setTimeout(() => { if (!settled && !(inp.files && inp.files.length)) { inp.remove(); resolve(null); } }, 800), { once: true });
      document.body.appendChild(inp);
      inp.click();
    });
  };

  // ย่อรูป + ถอด EXIF (รวมถึงพิกัดที่ฝังในรูป) โดยการวาดใหม่ลง canvas
  Media.resize = async function (file, maxDim, quality) {
    if (!/^image\//.test(file.type)) throw new Error('ไฟล์ต้องเป็นรูปภาพ');
    if (file.size > 25 * 1024 * 1024) throw new Error('รูปใหญ่เกินไป');
    maxDim = maxDim || 1280; quality = quality || 0.72;
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('เปิดรูปไม่ได้')); im.src = URL.createObjectURL(file); });
    }
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
    const k = Math.min(1, maxDim / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  };

  // ---------- พิกัด ----------
  Media.location = function () {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
    });
  };

  // ---------- สแกนบาร์โค้ด/QR ด้วยกล้อง ----------
  // opts: { continuous:boolean, onCode(code)->void }
  Media.scan = async function (opts) {
    opts = opts || {};
    const readerId = 'reader-' + Date.now();
    const status = el('p', { class: 'muted center', text: 'กำลังเปิดกล้อง…' });
    const manual = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'หรือพิมพ์รหัส/บาร์โค้ดเอง', autocomplete: 'off' });
    const body = el('div', {}, el('div', { id: readerId, class: 'reader' }), status,
      el('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); const v = manual.value.trim(); if (v) { manual.value = ''; found(v); } } }, manual, el('button', { class: 'btn', type: 'submit' }, 'ตกลง')));
    let scanner = null, stopped = false, last = '', lastAt = 0;
    const stop = async () => {
      if (stopped) return; stopped = true;
      try { if (scanner) { if (scanner.isScanning) await scanner.stop(); scanner.clear(); } } catch (e) { /* ignore */ }
    };
    const m = U.modal({ title: opts.continuous ? 'สแกนบาร์โค้ด (ต่อเนื่อง)' : 'สแกนบาร์โค้ด', body, onClose: stop,
      actions: [el('button', { class: 'btn primary', onclick: () => m.close() }, 'เสร็จ')] });
    function found(code) {
      const now = Date.now();
      if (code === last && now - lastAt < 1500) return; // กันอ่านซ้ำรัว ๆ
      last = code; lastAt = now;
      Media.feedback();
      status.textContent = 'อ่านได้: ' + code;
      opts.onCode && opts.onCode(code);
      if (!opts.continuous) m.close();
    }
    try {
      await U.loadScript('vendor/html5-qrcode.min.js');
      if (stopped) return;
      scanner = new window.Html5Qrcode(readerId, { verbose: false, formatsToSupport: undefined });
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: (w, h) => ({ width: Math.floor(Math.min(w, 320) * 0.9), height: Math.floor(Math.min(h, 240) * 0.6) }), aspectRatio: 1.333 }, found, () => {});
      status.textContent = 'เล็งกล้องไปที่บาร์โค้ด';
    } catch (e) {
      status.textContent = Media.inAppBrowser()
        ? 'เปิดกล้องไม่ได้: เบราว์เซอร์ในแอป (เช่น LINE) ไม่อนุญาต — กด ⋮ แล้วเลือก "เปิดด้วยเบราว์เซอร์"'
        : 'เปิดกล้องไม่ได้ — ตรวจสิทธิ์กล้องของเบราว์เซอร์ (ต้องเปิดผ่าน https) หรือพิมพ์รหัสด้านล่าง';
      status.classList.add('warn-text');
    }
    return m;
  };


  // ---------- อัดเสียง (แนบกับใบสั่งซื้อ) ----------
  // onDone({dataUrl, seconds}) — ความยาวสูงสุด maxSec วินาที, บิตเรตต่ำ ไฟล์เล็ก (~3 KB/วินาที)
  Media.record = function ({ maxSec, onDone }) {
    maxSec = maxSec || 120;
    const MAXB = 2800000;
    const status = el('p', { class: 'muted center', text: 'กดปุ่มไมค์เพื่อเริ่มอัด' });
    const timer = el('div', { class: 'rec-time', text: '0:00' });
    const player = el('audio', { controls: true, class: 'audio-prev' }); player.hidden = true;
    const micBtn = el('button', { class: 'mic-btn', type: 'button', 'aria-label': 'เริ่ม/หยุดอัดเสียง' }, icon('mic', 30));
    let rec = null, stream = null, chunks = [], t0 = 0, tick = null, blob = null, seconds = 0, mime = '';
    const use = el('button', { class: 'btn primary', disabled: true, onclick: () => {
      const fr = new FileReader();
      fr.onload = () => { onDone({ dataUrl: fr.result, seconds }); m.close(); };
      fr.readAsDataURL(blob);
    } }, 'ใช้เสียงนี้');
    function cleanup() { clearInterval(tick); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; micBtn.classList.remove('on'); }
    function fmt(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
    async function start() {
      if (!window.MediaRecorder || !navigator.mediaDevices) { status.textContent = 'เบราว์เซอร์นี้ไม่รองรับการอัดเสียง'; return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { status.textContent = Media.inAppBrowser() ? 'เปิดไมค์ไม่ได้: เบราว์เซอร์ในแอป (เช่น LINE) ไม่อนุญาต — เปิดด้วย Chrome/Safari' : 'เปิดไมค์ไม่ได้ — อนุญาตการใช้ไมโครโฟนในเบราว์เซอร์'; status.classList.add('warn-text'); return; }
      mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      chunks = []; blob = null; use.disabled = true; player.hidden = true;
      rec = new MediaRecorder(stream, Object.assign({ audioBitsPerSecond: 24000 }, mime ? { mimeType: mime } : {}));
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        cleanup();
        blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm').split(';')[0] + (/codecs/.test(rec.mimeType || '') ? ';' + (rec.mimeType.split(';')[1] || '') : '') });
        if (blob.size > MAXB) { status.textContent = 'เสียงยาวเกินไป (ไฟล์ใหญ่) — อัดใหม่ให้สั้นลง'; blob = null; return; }
        player.src = URL.createObjectURL(blob); player.hidden = false; use.disabled = false;
        status.textContent = 'อัดเสร็จ ' + fmt(seconds) + ' — ฟังก่อน แล้วกด "ใช้เสียงนี้"';
      };
      rec.start(); t0 = Date.now(); micBtn.classList.add('on'); status.textContent = 'กำลังอัด… กดอีกครั้งเพื่อหยุด';
      tick = setInterval(() => { seconds = (Date.now() - t0) / 1000; timer.textContent = fmt(seconds); if (seconds >= maxSec) stop(); }, 250);
    }
    function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }
    micBtn.addEventListener('click', () => { if (rec && rec.state === 'recording') stop(); else start(); });
    const m = U.modal({ title: 'อัดเสียงแนบใบสั่ง', onClose: () => { try { stop(); } catch (e) { /* ignore */ } cleanup(); },
      body: el('div', { class: 'center' }, micBtn, timer, status, player),
      actions: [el('button', { class: 'btn', onclick: () => m.close() }, 'ยกเลิก'), use] });
    return m;
  };

  Media.photoButton = function (label, onDataUrl) {
    return el('button', { class: 'btn', type: 'button', onclick: async () => {
      const f = await Media.takePhoto(); if (!f) return;
      try { onDataUrl(await U.busy(() => Media.resize(f))); } catch (e) { U.toast(e.message, 'err'); }
    } }, icon('camera', 18), label || 'ถ่ายรูป');
  };
})();
