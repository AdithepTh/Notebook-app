// กฎคำนวณทั้งหมดอยู่ที่ไฟล์นี้ (ไม่ยุ่งกับหน้าจอ) เพื่อให้ทดสอบได้ — เงินเก็บเป็นสตางค์ (จำนวนเต็ม)
export const APP_VERSION = '6.0.0'; // ต้องตรงกับชื่อแคชใน sw.js (มีเทสต์เช็ก)
export const TH_M = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
export const TH_S = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
export const TYPES = [['card','บัตร'],['card_credit','เครดิตคืน'],['transfer_cash','โอน/เงินสด'],['income','รายรับ']];
export const DEFAULT_SETTINGS = { id:'main', cardCutoffDay:17, cardCutoffTime:'13:00', cardNoTimeRule:'next',
  salaryDay:25, salaryAmount:0, salaryFrom:'', cashRule:'calendar', pinHash:null, lockFails:0, lockUntil:0, lastBackupAt:null, warnDays:90, shopeeDay:25, sources:['Shopee','Lazada','ห้าง','ร้านค้าทั่วไป','อื่นๆ'], splitCount:2,
  owners:['ส่วนตัว','ภรรยา','ลูก','ครอบครัว/บ้าน','พ่อแม่'],
  itemCats:['ของใช้ทั่วไป','ของใช้ภายในบ้าน','ของเล่น/โมเดล','ไอที/อิเล็กทรอนิกส์','เสื้อผ้า/กระเป๋า/รองเท้า','เฟอร์/เครื่องใช้ไฟฟ้า','สุขภาพ/การแพทย์','กีฬา/อุปกรณ์/จักรยาน','ความงาม','รถอุปกรณ์/ของแต่ง','รถเช็คสภาพ/ซ่อม','ประกัน/พรบ/ภาษี','การศึกษา/ค่าเทอม','บ้านเช็คสภาพ/ซ่อม'],
  expTypes:['ประกัน/พรบ','ภาษี','รถเช็คสภาพ','รถซ่อม','ค่าเทอม','ค่ารักษาพยาบาล','การศึกษา','อื่นๆ'], refs:[] };
export const pad = n => String(n).padStart(2, '0');
export function addMonth(ym, n) {
  let [y, m] = ym.split('-').map(Number); m += n - 1; y += Math.floor(m / 12);
  return `${y}-${pad(((m % 12) + 12) % 12 + 1)}`;
}
export const ymLabel = ym => `${TH_M[+ym.slice(5) - 1]} ${+ym.slice(0, 4) + 543}`;
export const dateTH = d => `${+d.slice(8)} ${TH_S[+d.slice(5, 7) - 1]} ${+d.slice(0, 4) + 543}`;

// กฎ A: เดือนเงินเดือนของรายการ (card/card_credit ใช้รอบบัตร, อื่นๆ ใช้เดือนปฏิทิน)
export function billMonth(date, time, type, s) {
  const ym = date.slice(0, 7), d = +date.slice(8, 10);
  if (type === 'card' || type === 'card_credit') {
    if (d < s.cardCutoffDay) return ym;
    if (d > s.cardCutoffDay) return addMonth(ym, 1);
    if (!time) return s.cardNoTimeRule === 'current' ? ym : addMonth(ym, 1);
    return time < s.cardCutoffTime ? ym : addMonth(ym, 1);
  }
  if (s.cashRule === 'salary') return d >= s.salaryDay ? addMonth(ym, 1) : ym; // เผื่ออนาคต
  return ym;
}

// แปลงข้อความเป็นสตางค์ โดยไม่ใช้ทศนิยมลอยตัว (ปัดครึ่งขึ้น)
export function toSatang(str) {
  const m = String(str).replace(/,/g, '').trim().match(/^(-?)(\d*)(?:\.(\d*))?$/);
  if (!m || (!m[2] && !m[3])) return NaN;
  const f = (m[3] || '').padEnd(3, '0');
  let v = +(m[2] || 0) * 100 + +f.slice(0, 2);
  if (+f[2] >= 5) v++;
  return m[1] ? -v : v;
}
// สร้าง Intl.NumberFormat แค่ 2 ตัวแล้วใช้ซ้ำ (toLocaleString ทุกครั้งช้ามากบน iPhone เมื่อรายการเยอะ)
const NF = [0, 2].map(n => new Intl.NumberFormat('th-TH', { minimumFractionDigits: n, maximumFractionDigits: 2 }));
export const baht = s => NF[s % 100 ? 1 : 0].format(s / 100);

// กฎ C: สรุปเดือน (fixed = ผ่อน+ภาระประจำ เพิ่มในเฟส 3)
export function summarize(txs, ym, s, fixed = 0) {
  const r = { card: 0, credit: 0, cash: 0, income: 0, hasSalary: false };
  for (const t of txs) {
    if (t.billMonth !== ym) continue;
    if (t.type === 'card') r.card += t.amount;
    else if (t.type === 'card_credit') r.credit += t.amount;
    else if (t.type === 'transfer_cash') r.cash += t.amount;
    else if (t.type === 'income') { r.income += t.amount; if (t.isSalary) r.hasSalary = true; }
  }
  const raw = r.card - r.credit;
  r.netCard = Math.max(0, raw);          // เครดิตเกินยอดบัตร = ปัดเป็น 0
  r.excessCredit = Math.max(0, -raw);
  r.fixed = fixed;
  r.expense = r.netCard + r.fixed + r.cash;
  r.autoSalary = !r.hasSalary && s.salaryAmount > 0 && (!s.salaryFrom || ym >= s.salaryFrom) ? s.salaryAmount : 0; // ไม่นับซ้ำ
  r.incomeTotal = r.income + r.autoSalary;
  r.balance = r.incomeTotal - r.expense;
  r.ok = r.balance >= 0;
  return r;
}

// ของใช้: วันหมดประกัน = วันซื้อ + (ปี×12) เดือน (วันที่เกินท้ายเดือนจะถอยมาวันสุดท้ายของเดือน)
export function addMonthsDate(iso, n) {
  const [y, m, d] = iso.split('-').map(Number), t = m - 1 + n;
  const yy = y + Math.floor(t / 12), mm = ((t % 12) + 12) % 12;
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate()))}`;
}
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const WSTATUS = { ok: 'ยังอยู่ในประกัน', soon: 'ใกล้หมดประกัน', out: 'หมดประกันแล้ว', none: 'ไม่มีประกัน', expired_product: 'สินค้าหมดอายุแล้ว' };
export function warranty(item, today, warnDays = 90) {
  const start = item.warrantyStart || item.date || '';   // วันเริ่มประกัน (ไม่กรอก = วันที่ซื้อ)
  const end = start && item.warrantyYears > 0 ? addMonthsDate(start, Math.round(item.warrantyYears * 12)) : '';
  const left = end ? daysBetween(today, end) : null;
  let status = 'ok';
  if (item.expiry && item.expiry < today) status = 'expired_product';
  else if (!end) status = 'none';
  else if (left < 0) status = 'out';
  else if (left <= warnDays) status = 'soon';
  return { start, end, left, status };
}

// ค่าน้ำ-ค่าไฟ (กฎ D) — เงินเป็นสตางค์, หน่วยเป็นตัวเลขธรรมดา, ช่องที่ไม่มีข้อมูล = null (ไม่ใช่ 0)
const halfUp = (t, n) => Math.floor((2 * t + n) / (2 * n)); // ปัดครึ่งขึ้นที่ 2 ตำแหน่ง (สตางค์)
export const splitShare = u => u.electric == null || u.water == null ? null : halfUp(u.electric + u.water - (u.deduct || 0), u.split || 2);
export const utilVal = (list, y, m, f) => { const u = list.find(x => x.month === `${y}-${pad(m)}`); return u && u[f] != null ? u[f] : null; };
export function compareYears(list, y1, y2) {
  return Array.from({ length: 12 }, (_, i) => { const row = { m: i + 1 };
    for (const f of ['electricUnits', 'electric', 'waterUnits', 'water']) {
      const a = utilVal(list, y1, i + 1, f), b = utilVal(list, y2, i + 1, f), diff = a == null || b == null ? null : b - a;
      row[f] = { a, b, diff, pct: diff == null || a === 0 ? null : diff / a };
    } return row; });
}
export function yearSummary(list, y) {
  const us = list.filter(u => u.month.startsWith(y + '-'));
  const part = (b, un) => { const x = us.filter(u => u[b] != null); if (!x.length) return null;
    const p = x.filter(u => u[un] > 0), units = p.reduce((s, u) => s + u[un], 0);
    return { total: x.reduce((s, u) => s + u[b], 0), n: x.length, units: p.length ? units : null, perUnit: units ? p.reduce((s, u) => s + u[b], 0) / units : null }; };
  const e = part('electric', 'electricUnits'), w = part('water', 'waterUnits');
  return { e, w, avgE: e && e.total / e.n, avgW: w && w.total / w.n, all: (e ? e.total : 0) + (w ? w.total : 0) };
}

// ตรวจไฟล์สำรองก่อนนำเข้า: คืนข้อความ error หรือ '' ถ้าใช้ได้ (รับไฟล์สำรองรุ่นเก่าที่มี items ได้)
export function validateBackup(d) {
  if (!d || d.app !== 'mymoney') return 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้';
  if (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings)) return 'ส่วน settings ไม่ถูกต้อง';
  const secs = { shopee: x => x.id && typeof x.name === 'string' && Number.isInteger(x.price) && x.terms >= 1, debts: x => x.id && typeof x.name === 'string' && x.terms >= 1 && Number.isInteger(x.monthly), expenses: x => x.id && typeof x.cat === 'string' && Number.isInteger(x.amount), items: x => x.id && typeof x.name === 'string', trips: x => x.id && typeof x.name === 'string', tcosts: x => x.id && x.tripId && (x.amount == null || Number.isInteger(x.amount)), places: x => x.id && typeof x.name === 'string' && PLACE_TYPES.some(t => t[0] === x.type) && (x.scope === 'abroad' ? typeof x.country === 'string' && x.country.trim() : ALL_PROVINCES.includes(x.province)) };
  for (const [k, ok] of Object.entries(secs)) {
    if (d[k] === undefined && ['places', 'shopee', 'debts', 'expenses', 'trips', 'tcosts'].includes(k)) continue;
    if (!Array.isArray(d[k])) return `ส่วน ${k} ต้องเป็น array`;
    if (!d[k].every(x => x && typeof x === 'object' && ok(x))) return `ข้อมูลในส่วน ${k} ผิดรูปแบบ`;
  }
  return '';
}

// ส่งออกวันครบกำหนดเป็น .ics (all-day + เตือนล่วงหน้า remindDays วัน เวลา 09:00) events = [{uid,date,title,remindDays,note}]
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
export function buildICS(events, now = new Date()) {
  const esc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const fold = ln => Array.from(ln).reduce((o, c, i) => o + (i && i % 70 === 0 ? '\r\n ' : '') + c, '');
  const d8 = iso => iso.replace(/-/g, ''), stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//mymoney//TH', 'CALSCALE:GREGORIAN'];
  for (const e of events) { const n = e.remindDays || 0;
    out.push('BEGIN:VEVENT', `UID:${e.uid}@mymoney.local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(addDays(e.date, 1))}`,
      `SUMMARY:${esc(e.title)}`, ...(e.note ? [`DESCRIPTION:${esc(e.note)}`] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${n > 0 ? `-P${n - 1}DT15H` : 'PT9H'}`, 'END:VALARM', 'END:VEVENT'); }
  out.push('END:VCALENDAR'); return out.map(fold).join('\r\n') + '\r\n';
}

// ---------- ของใช้: สถานะ/จัดชุด ----------
export const ITEM_STATUS = ['ใช้งานอยู่', 'เก็บไว้', 'ชำรุด', 'ขายแล้ว', 'ทิ้ง/เลิกใช้'];
export function groupBySet(items) { // ของชุดเดียวกัน (เช่น คอมพิวเตอร์: เครื่อง/จอ/เมาส์) คืนชุดเรียงตามชื่อ ของที่ไม่มีชุดอยู่ท้ายสุด
  const m = new Map(); for (const i of items) { const k = i.setName || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
  return [...m].map(([name, its]) => ({ name, items: its, total: its.reduce((s, i) => s + i.price, 0) }))
    .sort((a, b) => !a.name - !b.name || a.name.localeCompare(b.name, 'th'));
}
// ---------- ท่องเที่ยว 77 จังหวัด ----------
export const PROVINCES = {
  'เหนือ': ['เชียงราย', 'เชียงใหม่', 'น่าน', 'พะเยา', 'แพร่', 'แม่ฮ่องสอน', 'ลำปาง', 'ลำพูน', 'อุตรดิตถ์'],
  'ตะวันออกเฉียงเหนือ': ['กาฬสินธุ์', 'ขอนแก่น', 'ชัยภูมิ', 'นครพนม', 'นครราชสีมา', 'บึงกาฬ', 'บุรีรัมย์', 'มหาสารคาม', 'มุกดาหาร', 'ยโสธร', 'ร้อยเอ็ด', 'เลย', 'สกลนคร', 'สุรินทร์', 'ศรีสะเกษ', 'หนองคาย', 'หนองบัวลำภู', 'อุดรธานี', 'อุบลราชธานี', 'อำนาจเจริญ'],
  'กลาง': ['กรุงเทพมหานคร', 'กำแพงเพชร', 'ชัยนาท', 'นครนายก', 'นครปฐม', 'นครสวรรค์', 'นนทบุรี', 'ปทุมธานี', 'พระนครศรีอยุธยา', 'พิจิตร', 'พิษณุโลก', 'เพชรบูรณ์', 'ลพบุรี', 'สมุทรปราการ', 'สมุทรสงคราม', 'สมุทรสาคร', 'สิงห์บุรี', 'สุโขทัย', 'สุพรรณบุรี', 'สระบุรี', 'อ่างทอง', 'อุทัยธานี'],
  'ตะวันออก': ['จันทบุรี', 'ฉะเชิงเทรา', 'ชลบุรี', 'ตราด', 'ปราจีนบุรี', 'ระยอง', 'สระแก้ว'],
  'ตะวันตก': ['กาญจนบุรี', 'ตาก', 'ประจวบคีรีขันธ์', 'เพชรบุรี', 'ราชบุรี'],
  'ใต้': ['กระบี่', 'ชุมพร', 'ตรัง', 'นครศรีธรรมราช', 'นราธิวาส', 'ปัตตานี', 'พังงา', 'พัทลุง', 'ภูเก็ต', 'ระนอง', 'สงขลา', 'สตูล', 'สุราษฎร์ธานี', 'ยะลา'],
};
export const ALL_PROVINCES = Object.values(PROVINCES).flat();
export const regionOf = p => Object.keys(PROVINCES).find(r => PROVINCES[r].includes(p)) || '';
export const PLACE_TYPES = [['trip', '🧳 ทริป'], ['stay', '🏨 ที่พัก'], ['food', '🍜 ร้านอาหาร'], ['sight', '📍 ที่เที่ยว'], ['other', '📝 อื่นๆ']];
export const PLACE_ICON = Object.fromEntries(PLACE_TYPES.map(([k, l]) => [k, l.split(' ')[0]]));
export const visitedProvinces = places => new Set(places.filter(p => !isWant(p)).map(p => p.province).filter(Boolean));
export function filterPlaces(places, { province = '', country = '', type = '', minRating = 0, district = '', q = '' } = {}) {
  const s = q.trim().toLowerCase();
  return places.filter(p => (!province || p.province === province) && (!country || p.country === country) && (!type || p.type === type) && (p.rating || 0) >= minRating && (!district || p.district === district) &&
    (!s || [p.province, p.country, p.district, p.name, p.note, (p.tags || []).join(' ')].join(' ').toLowerCase().includes(s)))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.date || '').localeCompare(a.date || ''));
}
// ร้านอาหารที่เคยไปใกล้ที่พักนี้: ผูกไว้กับที่พัก หรืออยู่อำเภอ/เมือง/ย่านเดียวกัน (จังหวัดหรือประเทศเดียวกัน) เรียงคะแนนสูงสุดก่อน
export const nearbyFood = (places, stay) => filterPlaces(places, { type: 'food' })
  .filter(f => (f.province || '') === (stay.province || '') && (f.country || '') === (stay.country || '') && (f.nearId === stay.id || (stay.district && f.district === stay.district && !f.nearId)));
export const visitedCountries = places => new Set(places.filter(p => p.scope === 'abroad' && !isWant(p)).map(p => p.country).filter(Boolean));
// ชื่อช่องวันที่ตามประเภท: [วันเริ่ม, วันสิ้นสุด] (ว่าง = ไม่มีวันสิ้นสุด)
export const PLACE_DATE_LABELS = { trip: ['วันเดินทาง', 'วันกลับ'], stay: ['วันเช็คอิน', 'วันเช็คเอาท์'], food: ['วันที่ไปกิน', ''], sight: ['วันที่ไป', ''], other: ['วันที่', ''] };
export function placeRange(p) {
  if (!p.date) return '';
  if (!p.dateEnd || !PLACE_DATE_LABELS[p.type]?.[1]) return dateTH(p.date);
  const n = daysBetween(p.date, p.dateEnd);
  return `${dateTH(p.date)} – ${dateTH(p.dateEnd)}` + (n < 0 ? '' : p.type === 'stay' ? (n > 0 ? ` (${n} คืน)` : '') : ` (${n + 1} วัน)`);
}
export const COUNTRY_SUGGEST = ['ญี่ปุ่น', 'เกาหลีใต้', 'จีน', 'ฮ่องกง', 'มาเก๊า', 'ไต้หวัน', 'สิงคโปร์', 'มาเลเซีย', 'เวียดนาม', 'ลาว', 'กัมพูชา', 'เมียนมา', 'อินโดนีเซีย', 'ฟิลิปปินส์', 'บรูไน', 'อินเดีย', 'เนปาล', 'ภูฏาน', 'ศรีลังกา', 'มัลดีฟส์', 'ตุรกี', 'สหรัฐอาหรับเอมิเรตส์', 'อียิปต์', 'อังกฤษ', 'ฝรั่งเศส', 'เยอรมนี', 'อิตาลี', 'สเปน', 'สวิตเซอร์แลนด์', 'เนเธอร์แลนด์', 'ออสเตรีย', 'สหรัฐอเมริกา', 'แคนาดา', 'ออสเตรเลีย', 'นิวซีแลนด์'];

// ---------- รหัสผ่านล็อกแอป ----------
// รหัสนี้ล็อกหน้าจอแอป (ไม่ได้เข้ารหัสข้อมูล) เก็บเป็นแฮช PBKDF2-SHA256 + salt สุ่ม; รหัสรุ่นเก่า (SHA-256 ล้วน) ยังตรวจผ่านได้
export const PASS_MIN = 4, PASS_MAX = 15;
export const validatePasscode = p => typeof p !== 'string' || p.length < PASS_MIN || p.length > PASS_MAX ? `รหัสต้องยาว ${PASS_MIN}–${PASS_MAX} ตัวอักษร`
  : p !== p.trim() ? 'ห้ามขึ้นต้นหรือลงท้ายด้วยช่องว่าง' : '';
export const lockDelay = fails => fails < 5 ? 0 : Math.min(3600, 30 * 2 ** (fails - 5)); // วินาที: ผิด 5 ครั้งแรกไม่รอ แล้ว 30, 60, 120 ... สูงสุด 1 ชม.
const b64 = u8 => btoa(String.fromCharCode(...u8)), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function hashPasscode(pass, salt, iter = 600000) {
  const s = salt || b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(s), iterations: iter }, key, 256);
  return { v: 2, salt: s, iter, hash: b64(new Uint8Array(bits)) };
}
export async function verifyPasscode(pass, rec) {
  if (!rec) return false;
  if (typeof rec === 'string') { // รุ่นเก่า
    const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mm1:' + pass)))].map(b => b.toString(16).padStart(2, '0')).join('');
    return h === rec; }
  return (await hashPasscode(pass, rec.salt, rec.iter)).hash === rec.hash;
}


// ================= v4: Shopee ผ่อน / หนี้ / รายงาน / ท่องเที่ยวอยากไป =================
// รอบบิล Shopee: ซื้อวันที่ >= shopeeDay นับเป็นรอบเดือนถัดไป (ตามชีต v5) งวดแรกอยู่เดือนของรอบ แล้วเดือนละงวด
export const shopeeCycle = (date, day = 25) => { const ym = date.slice(0, 7); return +date.slice(8, 10) >= day ? addMonth(ym, 1) : ym; };
// ค่างวดที่ k (1..terms) เป็นสตางค์จำนวนเต็ม: เศษสตางค์ไปอยู่งวดแรกๆ ผลรวมครบราคาพอดี
export const termAmount = (price, terms, k) => Math.floor(price / terms) + (k <= price % terms ? 1 : 0);
export function shopeeInfo(it, nowYm, day = 25) {
  const start = shopeeCycle(it.date, day), end = addMonth(start, it.terms - 1), idx = ym => (+ym.slice(0, 4) - +start.slice(0, 4)) * 12 + (+ym.slice(5) - +start.slice(5)) + 1;
  const auto = nowYm < start ? 0 : Math.min(it.terms, idx(nowYm));                       // นับจากปฏิทินถ้ายังไม่เคยกด "จ่ายแล้ว"
  const paid = Number.isInteger(it.paid) ? Math.min(it.terms, Math.max(0, it.paid)) : auto; // กดจ่ายแล้ว = it.paid (จำนวนงวดที่จ่ายจริง)
  const status = paid >= it.terms ? 'done' : paid === 0 && nowYm < start ? 'wait' : 'going';
  return { start, end, status, paid, remaining: it.terms - paid, per: termAmount(it.price, it.terms, 1), left: it.price - Array.from({ length: paid }, (_, i) => termAmount(it.price, it.terms, i + 1)).reduce((a, b) => a + b, 0) };
}
// รายการที่ถึงงวดในเดือน ym: [{it, k (งวดที่), amt, paid}] ถ้าไม่เคยกดจ่าย เดือนที่ผ่านมาแล้ว (< nowYm) ถือว่าจ่ายแล้ว
export function shopeeDue(items, ym, day = 25, nowYm = ym) {
  const out = []; for (const it of items) { const start = shopeeCycle(it.date, day), end = addMonth(start, it.terms - 1); if (ym < start || ym > end) continue;
    const k = (+ym.slice(0, 4) - +start.slice(0, 4)) * 12 + (+ym.slice(5) - +start.slice(5)) + 1;
    out.push({ it, k, amt: termAmount(it.price, it.terms, k), paid: Number.isInteger(it.paid) ? it.paid >= k : ym < nowYm }); }
  return out;
}
// ยอดผ่อนรวมของเดือน ym (เดือนรอบเงินเดือน) = ตัวเลขที่เอาไปใส่ Google Sheet
export const shopeeMonth = (items, ym, day = 25) => shopeeDue(items, ym, day).reduce((s, x) => s + x.amt, 0);
export function shopeeMonths(items, day = 25) {
  if (!items.length) return []; const ss = items.map(i => shopeeInfo(i, '0000-00', day)), a = ss.map(x => x.start).sort()[0], b = ss.map(x => x.end).sort().at(-1), out = [];
  for (let m = a; m <= b; m = addMonth(m, 1)) out.push([m, shopeeMonth(items, m, day)]); return out;
}
// ผ่อนรถ/หนี้: price=ราคา down=ดาวน์ terms=จำนวนงวด monthly=ค่างวด (หรือให้คำนวณจากดอกเบี้ยคงที่ ratePct ต่อปี)
export function loanPlan({ price = 0, down = 0, terms, monthly, ratePct }) {
  const financed = Math.max(0, price - down);
  if (!(monthly > 0) && ratePct != null && terms > 0) monthly = Math.ceil(financed * (1 + ratePct / 100 * terms / 12) / terms / 100) * 100; // ปัดขึ้นเป็นบาท
  const total = monthly * terms; return { financed, monthly, total, interest: total - financed, grand: down + total };
}
export const debtDue = (d, n) => addMonthsDate(d.start, n - 1);            // วันครบกำหนดงวดที่ n
export const debtPaid = d => (d.payments || []).length;
export const debtLeft = d => Math.max(0, d.terms - debtPaid(d)) * d.monthly;
export const debtNext = d => debtPaid(d) >= d.terms ? null : { n: debtPaid(d) + 1, date: debtDue(d, debtPaid(d) + 1) };
// ยอดค่างวดหนี้ทั้งหมดที่ครบกำหนดในเดือน ym (ใช้ใส่ชีต "ผ่อนรถ/หนี้")
export const debtMonth = (debts, ym) => debts.reduce((s, d) => { for (let n = 1; n <= d.terms; n++) if (debtDue(d, n).slice(0, 7) === ym) return s + d.monthly; return s; }, 0);

export const EXP_CATS = { car: ['🚗 รถยนต์', ['ภาษี', 'ประกัน/พรบ.', 'ตรวจเช็คสภาพ/ซ่อม', 'น้ำมัน/ชาร์จ', 'ของแต่ง/อุปกรณ์', 'อื่นๆ']], child: ['🧒 ลูก', ['ค่าเทอม', 'ของใช้ลูก', 'วัคซีน', 'ประกัน', 'รักษาพยาบาล', 'อื่นๆ']], home: ['🏠 ของใช้ในบ้าน', ['ซุปเปอร์/ของใช้', 'เครื่องใช้/เฟอร์นิเจอร์', 'ซ่อมบ้าน', 'ค่าไฟ/น้ำ', 'อื่นๆ']] };
// รวมรายการของหมวด: car รวมเงินดาวน์ + ค่างวดที่จ่ายแล้วของหนี้ชนิดรถ, shopee = ยอดซื้อเต็ม (ไม่ใช่ค่างวด)
export function ledger(cat, { expenses = [], debts = [], shopee = [], places = [], tcosts = [] } = {}) {
  if (cat === 'travel') return [...places.filter(p => !isWant(p) && isPaid(p.pstatus) && p.cost > 0 && p.date).map(p => ({ date: p.date, sub: PLACE_TYPES.find(t => t[0] === p.type)?.[1] || 'อื่นๆ', name: p.name, amount: p.cost })),
    ...tcosts.filter(c => tripCostPaid(c) && c.date).map(c => ({ date: c.date, sub: c.cat, name: c.name, amount: c.amount }))];
  if (cat === 'shopee') return shopee.map(i => ({ date: i.date, sub: i.terms > 1 ? 'ผ่อน' : 'จ่ายเต็ม', name: i.name, amount: i.price }));
  const out = expenses.filter(e => e.cat === cat).map(e => ({ date: e.date, sub: e.sub || 'อื่นๆ', name: e.name, amount: e.amount }));
  if (cat === 'car') for (const d of debts.filter(x => x.kind === 'car')) { if (d.down > 0) out.push({ date: d.downDate || d.start, sub: 'เงินดาวน์', name: d.name, amount: d.down }); (d.payments || []).forEach((p, i) => out.push({ date: p, sub: 'ค่างวด', name: `${d.name} งวด ${i + 1}`, amount: d.monthly })); }
  return out.filter(e => e.date);
}
export function report(entries, year) {
  const byYear = {}, bySub = {}, byMonth = Array(12).fill(0); let total = 0;
  for (const e of entries) { const y = +e.date.slice(0, 4); byYear[y] = (byYear[y] || 0) + e.amount; total += e.amount;
    if (y === year) { byMonth[+e.date.slice(5, 7) - 1] += e.amount; bySub[e.sub] = (bySub[e.sub] || 0) + e.amount; } }
  return { total, byYear, byMonth, bySub, yearTotal: byMonth.reduce((a, b) => a + b, 0) };
}
// ท่องเที่ยว: status 'want' = อยากไป, อย่างอื่น/ไม่มี = ไปแล้ว (ข้อมูลเก่าถือว่าไปแล้ว)
export const isWant = p => p.status === 'want';
export const PAY_STATUS = [['paid', 'จ่ายแล้ว'], ['unpaid', 'ยังไม่จ่าย'], ['onsite', 'จ่ายหน้างาน'], ['tbc', 'รอยืนยัน']];
export const payLabel = k => (PAY_STATUS.find(x => x[0] === k) || PAY_STATUS[0])[1];
export const isPaid = k => !k || k === 'paid';   // ไม่มีสถานะ = บันทึกเดิมก่อนมีทริป นับว่าจ่ายแล้ว
export const TRIP_CATS = ['ตั๋วเครื่องบิน', 'ที่พัก', 'ประกัน', 'รถเช่า', 'อินเทอร์เน็ต/eSIM', 'เดินทางในทริป', 'น้ำมัน/ทางด่วน/ที่จอด', 'อาหาร', 'กิจกรรม/ตั๋วเข้าชม', 'ช้อปปิ้ง/ของฝาก', 'ของลูก', 'ค่าธรรมเนียมบัตร/แลกเงิน', 'อื่นๆ'];
const tripCostPaid = c => isPaid(c.pstatus) && c.amount > 0;
export const travelSpend = (places, year, tcosts = []) => places.filter(p => !isWant(p) && isPaid(p.pstatus) && p.cost > 0 && (!year || (p.date || '').startsWith(String(year)))).reduce((s, p) => s + p.cost, 0)
  + tcosts.filter(c => tripCostPaid(c) && (!year || (c.date || '').startsWith(String(year)))).reduce((s, c) => s + c.amount, 0);
// สรุปหนึ่งทริป: ที่พักของทริป + ค่าใช้จ่ายอื่น รวมเป็นบาทเท่านั้น (famt/fcur เป็นข้อมูลอ้างอิง ไม่เอาไปรวม)
export function tripSummary(trip, places = [], tcosts = []) {
  const lines = [...places.filter(p => p.tripId === trip.id && p.type === 'stay').map(p => ({ src: 'stay', id: p.id, cat: 'ที่พัก', date: p.date || '', name: p.name, amount: p.cost ?? null, pstatus: p.pstatus || 'unpaid', fcur: p.fcur || '', famt: p.famt ?? null })),
    ...tcosts.filter(c => c.tripId === trip.id).map(c => ({ src: 'cost', id: c.id, cat: c.cat, date: c.date || '', name: c.name, amount: c.amount ?? null, pstatus: c.pstatus || 'unpaid', fcur: c.fcur || '', famt: c.famt ?? null }))];
  const r = { lines, total: 0, byStatus: { paid: 0, unpaid: 0, onsite: 0, tbc: 0 }, byCat: {}, byDay: {}, foreign: {}, tbc: lines.filter(l => l.pstatus === 'tbc'), noAmount: lines.filter(l => l.amount == null) };
  for (const l of lines) {
    if (l.fcur && l.famt != null) r.foreign[l.fcur] = (r.foreign[l.fcur] || 0) + l.famt;
    if (l.amount == null) continue;
    r.total += l.amount; r.byStatus[l.pstatus] = (r.byStatus[l.pstatus] || 0) + l.amount; r.byCat[l.cat] = (r.byCat[l.cat] || 0) + l.amount;
    if (l.date) r.byDay[l.date] = (r.byDay[l.date] || 0) + l.amount;
  }
  return r;
}
export const revisitPicks = (places, area) => places.filter(p => !isWant(p) && (p.province === area || p.country === area) && (p.type === 'food' || p.type === 'stay') && (p.revisit || (p.revisit == null && (p.rating || 0) >= 4)))
  .sort((a, b) => (b.rating || 0) - (a.rating || 0));

// ซื้อจากที่ไหน: item.source (ช่องเลือก) + item.store (ชื่อร้าน) ข้อมูลเก่าที่พิมพ์ "Shopee : ชื่อร้าน" ในช่องเดียวจะถูกแยกให้อัตโนมัติ (ไม่แก้ข้อมูลเดิมจนกว่าจะกดบันทึก)
export function splitStore(i, sources = []) {
  if (i.source) return { source: i.source, shop: i.store || '' };
  const m = String(i.store || '').match(/^\s*([^:：]+?)\s*[:：]\s*(.*)$/);
  if (m) { const hit = sources.find(x => x.toLowerCase() === m[1].toLowerCase()); if (hit) return { source: hit, shop: m[2].trim() }; }
  return { source: '', shop: i.store || '' };
}

// ---------- v5: รายงานรวมทุกแหล่ง (ของใช้ + ค่าใช้จ่าย + หนี้ผ่อน) ด้วยคีย์ เจ้าของ / หมวด / อ้างอิง ----------
export const LEGACY_CAT = { car: 'รถ', child: 'ลูก', home: 'บ้าน' };
export const catLabel = c => LEGACY_CAT[c] || c || '';
export const expWarranty = (e, today, warnDays = 90) => warranty({ warrantyStart: e.wstart || e.date, warrantyYears: e.wyears, date: e.date }, today, warnDays);
export function ledgerAll({ items = [], expenses = [], debts = [], shopee = [] } = {}, sources = []) {
  const out = [];
  for (const i of items) out.push({ kind: 'item', date: i.date || '', amount: i.price, cat: i.category || '', owner: i.owner || '', ref: i.ref || '', source: splitStore(i, sources).source, sub: '', name: i.name });
  for (const e of expenses) out.push({ kind: 'exp', date: e.date || '', amount: e.amount, cat: catLabel(e.cat), owner: e.owner || '', ref: e.ref || '', source: '', sub: e.sub || '', name: e.name || e.sub || '' });
  for (const d of debts) { const b = { kind: 'debt', cat: '', owner: d.owner || '', ref: d.ref || '', source: '' };
    if (d.down > 0) out.push({ ...b, date: d.downDate || d.start || '', amount: d.down, sub: 'เงินดาวน์', name: d.name });
    (d.payments || []).forEach((p, k) => out.push({ ...b, date: p, amount: d.monthly, sub: 'ค่างวด', name: `${d.name} งวด ${k + 1}` })); }
  for (const s of shopee) out.push({ kind: 'item', date: s.date || '', amount: s.price, cat: '', owner: '', ref: '', source: 'Shopee', sub: '', name: s.name });
  return out;
}
// f = { y: ปี ค.ศ. (0 = ทั้งหมด), o: เจ้าของ ('__none' = ยังไม่ระบุ), c: หมวด, r: อ้างอิง ('__any' = มีอ้างอิง), s: แหล่งซื้อ, k: item|exp|debt }
export const filterLedger = (en, f = {}) => en.filter(e => (!f.y || String(e.date).startsWith(String(f.y))) && (!f.o || (f.o === '__none' ? !e.owner : e.owner === f.o)) && (!f.c || e.cat === f.c)
  && (!f.r || (f.r === '__any' ? !!e.ref : e.ref === f.r)) && (!f.s || e.source === f.s) && (!f.k || e.kind === f.k));
export function ledgerSummary(en, year = 0) {
  const by = k => { const m = {}; for (const e of en) { const key = e[k] || ''; m[key] = (m[key] || 0) + e.amount; } return m; };
  const byYear = {}, byMonth = Array(12).fill(0); let total = 0;
  for (const e of en) { total += e.amount; const y = String(e.date).slice(0, 4) || '?'; byYear[y] = (byYear[y] || 0) + e.amount; if (year && y === String(year)) byMonth[+e.date.slice(5, 7) - 1] += e.amount; }
  return { total, count: en.length, byKind: by('kind'), byCat: by('cat'), byOwner: by('owner'), byRef: by('ref'), bySub: by('sub'), byYear, byMonth };
}
