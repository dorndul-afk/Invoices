// สั่งสินค้าด้วยเสียง: เสียง -> ข้อความ (Web Speech API) -> แยก "ชื่อ + จำนวน" -> จับคู่สินค้า
// ส่วนแยกข้อความ (Voice.parse / Voice.rank) ไม่พึ่ง DOM จึงทดสอบด้วย node ได้
(function (root) {
  'use strict';
  const Voice = {};

  const UNITS = 'ขวด|กระป๋อง|แพ็ค|แพค|ชิ้น|กล่อง|ถุง|อัน|ลัง|โหล|ซอง|ห่อ|กิโล|กก|แผง|ใบ|ชุด|ถัง|กระสอบ';
  const DIGIT = { ศูนย์: 0, หนึ่ง: 1, เอ็ด: 1, สอง: 2, ยี่: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9 };
  const NUMWORD = 'ศูนย์|หนึ่ง|เอ็ด|สอง|ยี่|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ร้อย';

  // "ยี่สิบห้า" -> 25 (รองรับถึงหลักพัน)
  function thaiWordsToNumber(s) {
    const toks = s.match(new RegExp(NUMWORD, 'g')) || [];
    let total = 0, d = null;
    for (const t of toks) {
      if (t === 'สิบ') { total += (d === null ? 1 : d) * 10; d = null; }
      else if (t === 'ร้อย') { total += (d === null ? 1 : d) * 100; d = null; }
      else d = DIGIT[t];
    }
    if (d !== null) total += d;
    return total;
  }

  // แปลงคำเลขไทยเป็นตัวเลข เฉพาะเมื่ออยู่ติดหน่วย/ช่องว่าง/ท้ายประโยค (กันชื่อสินค้าอย่าง "ห้าดาว" ถูกแปลง)
  Voice.normalizeNumbers = function (text) {
    const re = new RegExp('(?:' + NUMWORD + ')+(?=\\s|$|' + UNITS + ')', 'g');
    return text.replace(re, (m) => String(thaiWordsToNumber(m)));
  };

  // แยก "น้ำดื่ม 3 ขวด ปลากระป๋อง 2" -> [{name:'น้ำดื่ม', qty:3}, {name:'ปลากระป๋อง', qty:2}]
  Voice.parse = function (raw) {
    let text = String(raw || '').replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50));
    text = Voice.normalizeNumbers(text);
    text = text.replace(/(แล้วก็|และ|กับ|ด้วย|จำนวน|เอา|ขอ|สั่ง|ครับ|ค่ะ|คะ|นะ)/g, ' , ').replace(/[,;，、\n]+/g, ',');
    const unitRe = new RegExp('(\\d+(?:\\.\\d+)?)\\s*(?:' + UNITS + ')?', 'g');
    const items = [];
    let pendingQty = null;
    text.split(',').forEach((seg) => {
      // ตัดหลังตัวเลข+หน่วย เพื่อแยกหลายรายการที่ไม่มีตัวคั่น
      const pieces = seg.replace(unitRe, (m) => m + '|').split('|');
      pieces.forEach((piece) => {
        const nums = piece.match(/\d+(?:\.\d+)?/);
        const name = piece.replace(unitRe, ' ').replace(/\s+/g, ' ').trim();
        if (nums && name) { items.push({ name, qty: parseFloat(nums[0]) }); pendingQty = null; }
        else if (nums) pendingQty = parseFloat(nums[0]);
        else if (name) { items.push({ name, qty: pendingQty || 1 }); pendingQty = null; }
      });
    });
    return items.filter((i) => i.qty > 0 && i.qty <= 100000);
  };

  // ความคล้ายแบบ bigram (Dice) — ทนเสียงเพี้ยน/ตัวสะกดต่างกันเล็กน้อย
  function bigrams(s) { const g = []; for (let i = 0; i < s.length - 1; i++) g.push(s.slice(i, i + 2)); return g.length ? g : [s]; }
  function dice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const ga = bigrams(a), gb = bigrams(b); const map = new Map();
    ga.forEach((g) => map.set(g, (map.get(g) || 0) + 1));
    let hit = 0; gb.forEach((g) => { const c = map.get(g); if (c) { hit++; map.set(g, c - 1); } });
    return (2 * hit) / (ga.length + gb.length);
  }
  const norm = (s) => String(s || '').toLowerCase().replace(/[\s\-_.()]+/g, '');

  /** คืนสินค้าที่ใกล้เคียงที่สุด n รายการ พร้อมคะแนน 0..1 */
  Voice.rank = function (query, products, n) {
    const q = norm(query);
    if (!q) return [];
    return products.map((p) => {
      const name = norm(p.product_name);
      let score = dice(q, name);
      if (name.includes(q) || q.includes(name)) score = Math.max(score, 0.85 + Math.min(q.length, name.length) / Math.max(q.length, name.length) * 0.15);
      if (norm(p.sku) === q || (p.barcode && norm(p.barcode) === q)) score = 1;
      return { product: p, score };
    }).filter((r) => r.score > 0.3).sort((a, b) => b.score - a.score).slice(0, n || 5);
  };

  Voice.match = function (text, products) {
    return Voice.parse(text).map((it) => {
      const cands = Voice.rank(it.name, products, 5);
      return { heard: it.name, qty: it.qty, candidates: cands, pick: cands.length && cands[0].score >= 0.5 ? cands[0].product : null };
    });
  };

  // ---------- ไมโครโฟน ----------
  Voice.supported = () => !!(root.SpeechRecognition || root.webkitSpeechRecognition);
  Voice.listen = function ({ lang, onInterim, onFinal, onEnd, onError }) {
    const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SR) { onError && onError('เบราว์เซอร์นี้ไม่รองรับการฟังเสียง (ลอง Chrome บน Android หรือ Safari บน iPhone และเปิดนอกแอป LINE)'); return { stop() {} }; }
    const rec = new SR();
    rec.lang = lang || 'th-TH';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = '', fin = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        (e.results[i].isFinal ? (fin += e.results[i][0].transcript) : (interim += e.results[i][0].transcript));
      }
      if (interim && onInterim) onInterim(interim);
      if (fin && onFinal) onFinal(fin);
    };
    rec.onerror = (e) => {
      const map = { 'not-allowed': 'ไม่ได้รับอนุญาตใช้ไมโครโฟน — เปิดสิทธิ์ในการตั้งค่าเบราว์เซอร์', 'service-not-allowed': 'เบราว์เซอร์นี้ไม่อนุญาตให้ใช้ไมโครโฟน (ถ้าเปิดจาก LINE ให้เปิดในเบราว์เซอร์)', 'no-speech': 'ไม่ได้ยินเสียง ลองพูดอีกครั้ง', 'audio-capture': 'ไม่พบไมโครโฟน', network: 'ต้องใช้อินเทอร์เน็ตเพื่อแปลงเสียงเป็นข้อความ' };
      onError && onError(map[e.error] || 'ฟังเสียงไม่สำเร็จ (' + e.error + ')');
    };
    rec.onend = () => onEnd && onEnd();
    try { rec.start(); } catch (e) { onError && onError('เริ่มฟังเสียงไม่ได้'); }
    return { stop() { try { rec.stop(); } catch (e) { /* ignore */ } } };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Voice; else root.Voice = Voice;
})(typeof window !== 'undefined' ? window : globalThis);
