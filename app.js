import * as L from './logic.js';
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// แก้การแสดงผลบน iPhone: ช่องวันที่ไม่ล้นจอ, ล็อกการเลื่อนหน้าหลังตอนเปิดฟอร์ม (กันหน้าสะบัด/ค้างตอนแป้นพิมพ์ขึ้น)
document.head.append(Object.assign(document.createElement('style'), { textContent: `input[type=date]{-webkit-appearance:none;appearance:none;display:block;min-width:0;max-width:100%;height:50px;text-align:left}
input[type=date]::-webkit-date-and-time-value{text-align:left;margin:0}
.sh-body{-webkit-overflow-scrolling:auto;overscroll-behavior:contain;overflow-x:hidden}.sheet{overscroll-behavior:contain}
body.modal{overflow:hidden;overscroll-behavior:none}
.sg{border:1px solid var(--line);background:var(--card);border-radius:12px;margin:2px 0 10px;overflow:hidden}.sg button{display:block;width:100%;text-align:left;padding:10px 12px;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--tx);font:inherit}.sg button:last-child{border-bottom:0}.sg small{display:block;color:var(--mu);font-size:13px}` }));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${L.pad(d.getMonth() + 1)}-${L.pad(d.getDate())}`; };
const stars = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
const row = (a, b, cls = '') => `<div class="r ${cls}"><span>${a}</span><span>${b}</span></div>`;
// ป๊อปอัปมาตรฐาน: หัวมีปุ่ม ✕ (ติดอยู่ ไม่เลื่อนหาย) + ปุ่มยกเลิกท้ายฟอร์ม + แตะพื้นหลังเพื่อปิด
function sheet(title, body, cancel = 'ยกเลิก') { return `<div class="bg" data-act="closeform"></div><div class="sheet"><div class="sh-head"><b>${title}</b><button class="x" data-act="closeform" aria-label="ปิด">✕</button></div><div class="sh-body">${body}<button class="btn alt" data-act="closeform">${cancel}</button></div></div>`; }
// กล่องยืนยัน/กรอกข้อความในแอปเอง (confirm/prompt ของเบราว์เซอร์ใช้ไม่ได้ในบางโหมด เช่น หน้าฝังหรือบางเวอร์ชัน iOS ทำให้ปุ่มดูเหมือนไม่ทำงาน)
const ask = (msg, { text, val = '', okLabel = 'ตกลง' } = {}) => new Promise(ok => { const d = document.createElement('div'); d.className = 'askwrap';
  d.innerHTML = `<div class="bg" style="z-index:30"></div><div class="sheet" style="z-index:31"><div class="sh-body"><p style="white-space:pre-wrap">${esc(msg)}</p>${text ? `<textarea id="ask-t" rows="${text === 'area' ? 4 : 1}">${esc(val)}</textarea>` : ''}<button class="btn" data-a="y">${okLabel}</button><button class="btn alt" data-a="n">ยกเลิก</button></div></div>`;
  d.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a && !e.target.classList.contains('bg')) return; const v = d.querySelector('#ask-t')?.value; d.remove(); ok(a?.dataset.a === 'y' ? (text ? v : true) : (text ? null : false)); });
  document.body.append(d); d.querySelector('#ask-t')?.focus(); });
function toast(t) { const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 1800); }

// ---------- ฐานข้อมูลในเครื่อง (IndexedDB) ----------
const STORES = ['settings', 'items', 'places', 'shopee', 'debts', 'expenses', 'trips', 'tcosts'];
let db;
const openDB = () => new Promise((ok, no) => { const r = indexedDB.open('mymoney', 6);
  r.onupgradeneeded = () => STORES.forEach(n => { if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = (n, mode, f) => new Promise((ok, no) => { const t = db.transaction(n, mode); const o = f(t.objectStore(n));
  t.oncomplete = () => ok(o && o.result); t.onerror = () => no(t.error); });
const all = n => run(n, 'readonly', s => s.getAll());
const put = (n, v) => run(n, 'readwrite', s => s.put(v));
const del = (n, id) => run(n, 'readwrite', s => s.delete(id));
const clear = n => run(n, 'readwrite', s => s.clear());

const S = { st: null, trips: [], tcosts: [], trip: '', ttab: 'stay', tf: null, cf: null, items: [], places: [], shopee: [], debts: [], expenses: [], nf: null, showDone: false, showDoneD: false, lim: {}, ecat: '', rcat: 'all', rf: { y: 0, o: '', c: '', r: '', s: '', k: '' }, ryear: +today().slice(0, 4), view: 'home', sb: innerWidth >= 900, locked: false, pinForm: null, iform: null, pform: null,
  iq: '', iown: '', istat: '', isort: 'new', iset: '', cmp: [], showCmp: false, prov: '', tscope: 'th', pscope: 'th', pq: '', ptype: '', pmin: 0, pdist: '', tq: '' };
async function load() {
  db = await openDB();
  const s0 = (await all('settings'))[0]; S.st = { ...L.DEFAULT_SETTINGS, ...(s0 || {}) }; if (!s0) await put('settings', S.st);
  S.items = await all('items'); S.places = await all('places'); S.shopee = await all('shopee'); S.debts = await all('debts'); S.expenses = await all('expenses'); S.trips = await all('trips'); S.tcosts = await all('tcosts'); S.locked = !!S.st.pinHash; navigator.storage?.persist?.();
}
const wOf = i => L.warranty(i, today(), S.st.warnDays);
const WCOL = { ok: 'ok', soon: 'warn', out: 'bad', none: 'mu', expired_product: 'bad' };

// ---------- ของใช้ ----------
function itemRow(i) { const w = wOf(i);
  return `<div class="tx"><input type="checkbox" class="ck" data-act="cmp" data-id="${i.id}" ${S.cmp.includes(i.id) ? 'checked' : ''}>
  <div data-act="edititem" data-id="${i.id}" style="flex:1">${i.star ? '<span class="warn">★</span> ' : ''}<b>${esc(i.name)}</b>${i.status && i.status !== 'ใช้งานอยู่' ? ` <span class="mu">[${esc(i.status)}]</span>` : ''}${i.renewed ? ' <span class="ok">[ต่อแล้ว]</span>' : i.noRenew ? ' <span class="mu">[ไม่ต่อ]</span>' : ''}${i.pay === 'spay' ? ` <span class="chip">SPayLater ${L.shopeeInfo({ date: i.date, price: i.price, terms: i.terms || 1, paid: i.paid }, nowYm(), sd()).paid}/${i.terms || 1}</span>` : ''}
  <div class="mu">${i.owner ? '' : '<span class="warn">⚠️ เจ้าของ: ยังไม่ระบุ</span> · '}${[i.owner, i.category, i.ref, i.location && '📍' + i.location, i.date ? L.dateTH(i.date) : 'ไม่ทราบวันที่ซื้อ'].filter(Boolean).map(esc).join(' · ')}</div>
  ${w.status !== 'none' ? `<div class="${WCOL[w.status]}" style="font-size:14px">${L.WSTATUS[w.status]}${w.end ? ` · ${w.start ? L.dateTH(w.start) + ' – ' : ''}${L.dateTH(w.end)}${w.left >= 0 ? ` (อีก ${w.left} วัน)` : ''}` : ''}</div>` : ''}</div>
  <div class="a" data-act="edititem" data-id="${i.id}">${L.baht(i.price)}</div><button class="chip" data-act="togstar" data-id="${i.id}" aria-label="ติดดาว">${i.star ? '★' : '☆'}</button></div>`; }
function itemList() { const q = S.iq.trim().toLowerCase();
  const k = x => { const l = wOf(x).left; return l == null ? 2e9 : l < 0 ? 1e9 - l : l; };
  const sorts = { new: (a, b) => (b.date || '').localeCompare(a.date || ''), price: (a, b) => b.price - a.price, end: (a, b) => k(a) - k(b), name: (a, b) => a.name.localeCompare(b.name, 'th') };
  return S.items.filter(i => (!S.iown || (S.iown === '__none' ? !i.owner : i.owner === S.iown)) && (!S.istat || wOf(i).status === S.istat) &&
    (!q || [i.name, i.owner, i.category, i.store, L.splitStore(i, S.st.sources).source, i.serial, i.note, i.ref, i.location, i.status].join(' ').toLowerCase().includes(q))).sort((a, b) => (q ? (b.star ? 1 : 0) - (a.star ? 1 : 0) : 0) || sorts[S.isort](a, b)); }
function itemListHTML() { const l = itemList(), head = `<div class="mu">${l.length} รายการ · มูลค่ารวม ${L.baht(l.reduce((s, i) => s + i.price, 0))} บาท</div>`;
  if (!l.length) return head + '<div class="mu">ไม่พบรายการ แตะ + เพื่อเพิ่ม</div>';
  return head + pg('items', l).map(itemRow).join('') + moreBtn('items', l.length); }
// แสดงทีละ 20 รายการ ที่เหลือซ่อนไว้ มีปุ่ม "ดูเพิ่มเติม" (เบาเครื่อง/เลื่อนน้อยลง) รีเซ็ตเมื่อเปลี่ยนหน้า/ตัวกรอง/ค้นหา
const PAGE = 20, curP = (k, n) => Math.min(S.lim[k] || 0, Math.max(0, Math.ceil(n / PAGE) - 1)), pg = (k, a) => a.slice(curP(k, a.length) * PAGE, (curP(k, a.length) + 1) * PAGE);
// แสดงทีละหน้า (หน้าละ 20) แทนการต่อรายการยาวขึ้นเรื่อยๆ — จำนวนแถวบนจอคงที่ ไอโฟนจึงไม่หน่วง
const moreBtn = (k, n) => { if (n <= PAGE) return ''; const c = curP(k, n), t = Math.ceil(n / PAGE);
  return `<div class="two" style="margin-top:10px"><button class="btn alt" data-act="pgto" data-k="${k}" data-p="${c - 1}" ${c ? '' : 'disabled'}>◀ ก่อนหน้า</button><button class="btn alt" data-act="pgto" data-k="${k}" data-p="${c + 1}" ${c < t - 1 ? '' : 'disabled'}>ถัดไป ▶</button></div><div class="mu" style="text-align:center">หน้า ${c + 1} / ${t} · รายการที่ ${c * PAGE + 1}–${Math.min(n, (c + 1) * PAGE)} จาก ${n}</div>`; };
const opts = (arr, cur) => arr.map(([k, v]) => `<option value="${esc(k)}" ${String(cur) === String(k) ? 'selected' : ''}>${esc(v)}</option>`).join('');
function vItems() {
  return `<input id="iq" placeholder="ค้นหา ชื่อ/หมวด/ร้าน/อ้างอิง/S-N (ติดดาวขึ้นก่อน)" value="${esc(S.iq)}">
  <div class="chips">${['', ...S.st.owners, ...(S.items.some(i => !i.owner) ? ['__none'] : [])].map(o => `<button class="chip ${S.iown === o ? 'on' : ''}" data-act="iown" data-v="${esc(o)}">${o === '__none' ? '⚠️ ยังไม่ระบุเจ้าของ (' + S.items.filter(i => !i.owner).length + ')' : esc(o) || 'ทั้งหมด'}</button>`).join('')}</div>
  <div class="two"><select data-f="istat">${opts([['', 'ประกันทุกสถานะ'], ...Object.entries(L.WSTATUS)], S.istat)}</select><select data-f="isort">${opts([['new', 'ใหม่สุด'], ['price', 'ราคาสูงสุด'], ['end', 'ประกันใกล้หมดก่อน'], ['name', 'ชื่อ ก-ฮ']], S.isort)}</select></div>
  <button class="btn" id="cmpbtn" data-act="showcmp">⚖️ เปรียบเทียบ (${S.cmp.length})</button>
  <div class="card" id="ilist" style="margin-top:12px">${itemListHTML()}</div>`; }
function cmpHTML() { const it = S.cmp.map(id => S.items.find(i => i.id === id)).filter(Boolean), t = today();
  const age = i => i.date ? L.daysBetween(i.date, t) / 365.25 : null, d = x => x ? L.dateTH(x) : '';
  const R = [['เจ้าของ', i => i.owner], ['หมวด', i => i.category], ['อ้างอิง', i => i.ref], ['ที่เก็บ', i => i.location], ['ร้าน', i => i.store], ['รุ่น/S-N', i => i.serial], ['สถานะ', i => i.status],
    ['วันที่ซื้อ', i => d(i.date)], ['ราคา (บาท)', i => L.baht(i.price)], ['ประกัน (ปี)', i => i.warrantyYears || ''], ['เริ่มประกัน', i => d(wOf(i).start)], ['หมดประกัน', i => d(wOf(i).end)],
    ['สถานะประกัน', i => L.WSTATUS[wOf(i).status]], ['เหลือ (วัน)', i => wOf(i).left ?? ''], ['อายุใช้งาน (ปี)', i => age(i) == null ? '' : age(i).toFixed(1)], ['ราคา/ปีที่ใช้', i => age(i) > 0.05 ? L.baht(Math.round(i.price / age(i))) : '']];
  return sheet(`เปรียบเทียบ ${it.length} รายการ`, `<div style="overflow:auto"><table><tr><th></th>${it.map(i => `<th>${esc(i.name)}</th>`).join('')}</tr>
  ${R.map(([n, f]) => `<tr><td class="mu">${n}</td>${it.map(i => { const v = f(i); return `<td>${v === '' || v == null ? '—' : esc(v)}</td>`; }).join('')}</tr>`).join('')}</table></div><button class="btn alt" data-act="clrcmp">ล้างที่เลือก</button>`, 'ปิด'); }
const blankItem = () => ({ name: '', price: '', owner: '', category: '', ref: '', star: '', location: '', status: 'ใช้งานอยู่', source: '', pay: 'general', terms: '1', paid: '', norenew: '', store: '', date: today(), wstart: '', years: '', expiry: '', serial: '', link: '', note: '' });
function iformHTML() { const f = S.iform, v = k => esc(f[k]), uniq = k => [...new Set(S.items.map(i => i[k]).filter(Boolean))];
  const sel = (id, arr, cur, blank) => `<select id="${id}"><option value="">${blank}</option>${(cur && !arr.includes(cur) ? [...arr, cur] : arr).map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
  return sheet(f.id ? 'แก้ไขของใช้' : 'เพิ่มของใช้', `
  <input id="i-name" data-sg="iname" autocomplete="off" placeholder="ชื่อสิ่งของ เช่น จอคอมพิวเตอร์ 27 นิ้ว" value="${v('name')}"><input id="i-price" inputmode="decimal" placeholder="ราคา (บาท)" value="${v('price')}">
  <div class="two">${sel('i-owner', S.st.owners, f.owner, 'เจ้าของ')}${sel('i-cat', S.st.itemCats, f.category, 'หมวด')}</div>
  <div class="two">${sel('i-ref', S.st.refs || [], f.ref, 'อ้างอิง (เช่น รถคันไหน)')}<select id="i-star">${opts([['', '☆ ไม่ติดดาว'], ['y', '★ ติดดาว (ราคาดีสุด)']], f.star)}</select></div>
  <div class="two"><input id="i-loc" list="dl-loc" placeholder="ที่เก็บ/ห้อง" value="${v('location')}"><datalist id="dl-loc">${uniq('location').map(x => `<option value="${esc(x)}">`).join('')}</datalist>${sel('i-status', L.ITEM_STATUS, f.status, 'สถานะ')}</div>
  <div class="two">${sel('i-source', S.st.sources, f.source, 'ซื้อจาก (เลือก)')}<input id="i-store" data-sg="istore" autocomplete="off" placeholder="ชื่อร้าน" value="${v('store')}"></div>
  ${f.source === 'Shopee' ? `<select id="i-pay">${opts([['general', 'จ่ายทั่วไป (บัตร/โอน/เงินสด)'], ['spay', 'จ่ายด้วย SPayLater (ตัดยอดวันที่ ' + sd() + ')']], f.pay)}</select>${f.pay === 'spay' ? `<div class="two"><input id="i-terms" type="number" min="1" max="60" placeholder="จำนวนงวด (1 = จ่ายครั้งเดียว)" value="${v('terms')}"><input id="i-paid" type="number" min="0" placeholder="จ่ายแล้วกี่งวด (ว่าง = อัตโนมัติ)" value="${v('paid')}"></div>` : ''}` : ''}<label class="mu">วันที่ซื้อ</label><input type="date" id="i-date" value="${v('date')}">
  <div class="two"><input id="i-years" inputmode="decimal" placeholder="ประกัน (ปี) เช่น 0.5 / 1 / 5" value="${v('years')}"><input id="i-sn" placeholder="รุ่น / S-N" value="${v('serial')}"></div>
  <label class="mu">วันเริ่มประกัน (ว่าง = วันที่ซื้อ)</label><input type="date" id="i-wstart" value="${v('wstart')}"><div class="prev" id="iprev"></div>
  ${f.id ? `<select id="i-norenew">${opts([['', 'การแจ้งเตือนหมดประกัน: แจ้งตามปกติ'], ['y', 'ไม่ต่อ / ไม่ต้องแจ้งเตือนอีก']], f.norenew)}</select>` : ''}
  <label class="mu">วันหมดอายุสินค้า (ถ้ามี)</label><input type="date" id="i-exp" value="${v('expiry')}"><input id="i-link" placeholder="ลิงก์ใบเสร็จ/ใบประกัน" value="${v('link')}"><textarea id="i-note" rows="2" placeholder="หมายเหตุ">${v('note')}</textarea>
  <button class="btn" data-act="saveitem">บันทึก</button>${f.id && f.years ? '<button class="btn" data-act="renewitem">🔁 ต่อประกัน/ต่ออายุ (สร้างรายการใหม่ให้)</button>' : ''}${f.id ? '<button class="btn alt" data-act="dupitem">คัดลอกเป็นรายการใหม่</button><button class="btn del" data-act="delitem">ลบรายการนี้</button>' : ''}`); }
function syncI() { const g = i => document.getElementById(i)?.value; if (!document.getElementById('i-name') || !S.iform) return;
  Object.assign(S.iform, { name: g('i-name'), price: g('i-price'), owner: g('i-owner'), category: g('i-cat'), ref: g('i-ref'), star: g('i-star'), location: g('i-loc'), status: g('i-status'), source: g('i-source'), pay: g('i-pay') ?? S.iform.pay, terms: g('i-terms') ?? S.iform.terms, paid: g('i-paid') ?? S.iform.paid, norenew: g('i-norenew') ?? S.iform.norenew, store: g('i-store'), date: g('i-date'), years: g('i-years'), serial: g('i-sn'), wstart: g('i-wstart'), expiry: g('i-exp'), link: g('i-link'), note: g('i-note') }); }
const yrs = s => parseFloat(String(s).replace(',', '.')) || 0;
function updateIPrev() { syncI(); const f = S.iform, p = document.getElementById('iprev'); if (!p) return;
  const w = L.warranty({ date: f.date, warrantyStart: f.wstart, warrantyYears: yrs(f.years), expiry: f.expiry }, today(), S.st.warnDays);
  p.textContent = w.end ? `ประกัน ${L.dateTH(w.start)} – ${L.dateTH(w.end)} (${w.left >= 0 ? 'เหลือ ' + w.left + ' วัน' : 'หมดแล้ว'})` : 'ยังไม่มีประกัน (ใส่จำนวนปีและวันที่ซื้อ)'; }

// ---------- ท่องเที่ยว (ในประเทศ 77 จังหวัด + ต่างประเทศ) ----------
const areaOf = p => p.scope === 'abroad' ? p.country : p.province;
const tripOf = id => S.trips.find(t => t.id === id);
const fref = l => l.fcur && l.famt != null ? `อ้างอิง ${(+l.famt).toLocaleString('en-US')} ${l.fcur}` : '';
const tripBits = p => p.tripId ? ['🧳 ' + (tripOf(p.tripId)?.name || 'ทริป'), L.payLabel(p.pstatus), fref(p)].filter(Boolean) : [];
const placeRow = (p, showArea) => `<div class="tx" data-act="editp" data-id="${p.id}"><div style="flex:1"><b>${L.PLACE_ICON[p.type]} ${esc(p.name)}</b> ${L.isWant(p) ? '<span class="chip on">📌 อยากไป</span>' : `<span class="warn">${stars(p.rating)}</span>${p.revisit ? ' <span class="ok">⭐ ไปซ้ำได้</span>' : ''}`}
  <div class="mu">${[showArea && (p.scope === 'abroad' ? '🌏 ' : '') + areaOf(p), p.district, L.placeRange(p), p.cost != null && L.baht(p.cost) + ' บาท', ...tripBits(p), ...(p.tags || []).map(t => '#' + t)].filter(Boolean).map(esc).join(' · ')}</div>
  ${p.note ? `<div class="mu">${esc(p.note.slice(0, 100))}</div>` : ''}${linkHTML(p)}${p.type === 'stay' ? nearHTML(p) : ''}${L.isWant(p) ? `<button class="chip" data-act="visited" data-id="${p.id}">✓ ไปแล้ว</button>` : ''}</div></div>`;
const safeUrl = u => /^https?:\/\//i.test(u || '') ? esc(u) : '';
const linkHTML = p => [[p.mapLink || p.link, '🗺️ แผนที่'], [p.fbLink, '🔗 ลิงก์']].filter(([u]) => safeUrl(u)).map(([u, l]) => `<a data-act="noop" href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer" style="margin-right:10px">${l}</a>`).join('');
const nearHTML = s => { const f = L.nearbyFood(S.places, s).filter(x => S.view !== 'prov' || (x.rating || 0) >= S.pmin).slice(0, 3); return f.length ? `<div class="ok" style="font-size:14px">🍜 ใกล้ที่พักนี้: ${f.map(x => `${esc(x.name)}${x.rating ? ' ' + x.rating + '★' : ''}`).join(', ')}</div>` : ''; };
const provGridHTML = vis => Object.entries(L.PROVINCES).map(([r, ps]) => `<h2>ภาค${r} · ${ps.filter(p => vis.has(p)).length}/${ps.length}</h2><div class="chips wrap">${ps.map(p => { const c = S.places.filter(x => x.province === p).length;
  return `<button class="chip ${c ? 'on' : ''}" data-act="prov" data-v="${p}">${p}${c ? ` (${c})` : ''}</button>`; }).join('')}</div>`).join('');
const abroadHTML = () => { const m = {}; S.places.filter(p => p.scope === 'abroad').forEach(p => { m[p.country] = (m[p.country] || 0) + 1; }); const cs = Object.keys(m).sort((x, y) => x.localeCompare(y, 'th'));
  return cs.length ? `<div class="chips wrap">${cs.map(c => `<button class="chip on" data-act="prov" data-v="${esc(c)}" data-s="abroad">${esc(c)} (${m[c]})</button>`).join('')}</div>` : '<div class="card mu">ยังไม่มีบันทึกต่างประเทศ แตะ + เพื่อเพิ่ม แล้วเลือก 🌏 ต่างประเทศ</div>'; };
const placeResultsHTML = () => { const l = L.filterPlaces(S.places, { q: S.tq }); return `<div class="card">${pg('ps', l).map(p => placeRow(p, true)).join('') || '<div class="mu">ไม่พบ</div>'}${moreBtn('ps', l.length)}</div>`; };
const tresHTML = () => S.tq.trim() ? placeResultsHTML() : S.tscope === 'th' ? provGridHTML(L.visitedProvinces(S.places)) : abroadHTML();
function vTravel() { const vis = L.visitedProvinces(S.places), cn = L.visitedCountries(S.places), th = S.tscope === 'th';
  return `<input id="tq" placeholder="ค้นหาทั้งหมด: จังหวัด/ประเทศ/อำเภอ/ชื่อที่/แท็ก/รีวิว" value="${esc(S.tq)}">
  <div class="seg3" style="grid-template-columns:1fr 1fr"><button class="${th ? 'on' : ''}" data-act="tscope" data-v="th">🇹🇭 ในประเทศ</button><button class="${th ? '' : 'on'}" data-act="tscope" data-v="abroad">🌏 ต่างประเทศ</button></div>
  <div class="card"><b>${th ? `ไปแล้ว ${vis.size}/77 จังหวัด` : `ไปแล้ว ${cn.size} ประเทศ`}</b>${th ? `<div class="bar" style="width:${vis.size / 77 * 100}%;background:var(--mint)"></div>` : ''}</div>
  ${tripsHTML()}${wishHTML()}<div id="tres">${tresHTML()}</div>`; }
function tripSum(t) { return L.tripSummary(t, S.places, S.tcosts); }
function tripsHTML() { const l = [...S.trips].sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  return `<div class="card"><b>🧳 ทริป (${l.length})</b>${l.map(t => { const sm = tripSum(t), n = sm.tbc.length;
    return `<div class="tx" data-act="opentrip" data-id="${t.id}"><div style="flex:1"><b>${esc(t.name)}</b><div class="mu">${[t.area, t.start && L.dateTH(t.start) + (t.end ? ' – ' + L.dateTH(t.end) : ''), `ที่พัก ${S.places.filter(p => p.tripId === t.id && p.type === 'stay').length}`].filter(Boolean).map(esc).join(' · ')}</div>${n ? `<div class="warn" style="font-size:13px">⚠️ รอยืนยัน ${n} รายการ</div>` : ''}</div><div style="text-align:right">${L.baht(sm.total)}<div class="mu">บาท</div></div></div>`; }).join('') || '<div class="mu">รวมที่พัก ค่าตั๋ว ค่าใช้จ่ายของการเดินทางครั้งเดียวไว้ที่เดียว</div>'}
  <button class="btn alt" data-act="addtrip">＋ สร้างทริป</button></div>`; }
function wishHTML() { const w = S.places.filter(L.isWant), y = +today().slice(0, 4);
  return `<div class="card"><b>💰 ค่าเที่ยวที่ใช้ไป</b>${row('ทั้งหมด', baht2(L.travelSpend(S.places, 0, S.tcosts)))}${row('ปี ' + (y + 543), baht2(L.travelSpend(S.places, y, S.tcosts)))}</div>${w.length ? `<div class="card"><b>📌 อยากไป (${w.length})</b>${pg('wish', w).map(p => placeRow(p, true)).join('')}${moreBtn('wish', w.length)}</div>` : ''}`; }
function provListHTML() { const l = L.filterPlaces(S.places, { ...(S.pscope === 'th' ? { province: S.prov } : { country: S.prov }), type: S.ptype, minRating: S.pmin, district: S.pdist, q: S.pq });
  if (!l.length) return '<div class="mu">ไม่พบบันทึก แตะ + เพื่อเพิ่ม</div>';
  let left = PAGE, skip = curP('pl', l.length) * PAGE; return L.PLACE_TYPES.map(([k, lb]) => { const g = l.filter(p => p.type === k); if (!g.length || left <= 0) return ''; if (skip >= g.length) { skip -= g.length; return ''; } const sh = g.slice(skip, skip + left); skip = 0; left -= sh.length; return `<div class="mu" style="margin-top:8px">${lb} · ${g.length}</div>${sh.map(p => placeRow(p, false)).join('')}`; }).join('') + moreBtn('pl', l.length); }
function vProv() { const p = S.prov, th = S.pscope === 'th', mine = S.places.filter(x => (th ? x.province === p : x.scope === 'abroad' && x.country === p));
  const dists = [...new Set(mine.map(x => x.district).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'th'));
  return `<div class="nav2"><button data-act="view" data-v="travel">‹</button><b>${p}</b><span style="width:44px"></span></div><div class="mu">${th ? 'ภาค' + L.regionOf(p) : '🌏 ต่างประเทศ'} · ${mine.length} บันทึก</div>
  ${(rv => rv.length ? `<div class="card"><b class="ok">⭐ ไปซ้ำได้ใน${esc(p)}</b>${rv.map(x => placeRow(x, false)).join('')}</div>` : '')(L.revisitPicks(S.places, p))}
  <input id="pq" placeholder="ค้นหาใน${th ? 'จังหวัด' : 'ประเทศ'}นี้" value="${esc(S.pq)}">
  <div class="chips">${[['', 'ทั้งหมด'], ...L.PLACE_TYPES].map(([k, l]) => `<button class="chip ${S.ptype === k ? 'on' : ''}" data-act="ptypef" data-v="${k}">${l}</button>`).join('')}</div>
  <div class="two"><select data-f="pmin">${opts([[0, 'ทุกคะแนน'], [3, '★3 ขึ้นไป'], [4, '★4 ขึ้นไป'], [5, '★5 เท่านั้น']], S.pmin)}</select><select data-f="pdist">${opts([['', th ? 'ทุกอำเภอ/ย่าน' : 'ทุกเมือง/ย่าน'], ...dists.map(x => [x, x])], S.pdist)}</select></div>
  <div class="card" id="plist">${provListHTML()}</div>`; }
const blankPlace = () => { const inArea = S.view === 'prov', scope = inArea ? S.pscope : S.tscope;
  const b = { scope, type: 'stay', province: inArea && scope === 'th' ? S.prov : '', country: inArea && scope === 'abroad' ? S.prov : '', district: '', name: '', date: today(), dateEnd: '', rating: '0', cost: '', near: '', tags: '', status: 'visited', mapLink: '', fbLink: '', revisit: '', note: '', tripId: '', pstatus: '', fcur: '', famt: '' };
  if (S.view === 'trip' && tripOf(S.trip)) { const t = tripOf(S.trip), th = t.scope === 'th'; Object.assign(b, { tripId: t.id, scope: th ? 'th' : 'abroad', province: th ? t.area : '', country: th ? '' : t.area, type: S.ttab === 'place' ? 'food' : 'stay', date: S.ttab === 'place' ? '' : t.start || today(), pstatus: 'unpaid' }); }
  return b; };
function pformHTML() { const f = S.pform, v = k => esc(f[k]), th = f.scope !== 'abroad', [l1, l2] = L.PLACE_DATE_LABELS[f.type], want = f.status === 'want';
  const stays = S.places.filter(p => p.type === 'stay' && p.id !== f.id && (th ? p.scope !== 'abroad' && p.province === f.province : p.scope === 'abroad' && p.country === f.country));
  const countries = [...new Set([...L.COUNTRY_SUGGEST, ...S.places.map(p => p.country).filter(Boolean)])];
  return sheet(f.id ? 'แก้ไขบันทึกท่องเที่ยว' : 'เพิ่มบันทึกท่องเที่ยว', `
  <div class="seg3" style="grid-template-columns:1fr 1fr"><button class="${th ? 'on' : ''}" data-act="pscope" data-v="th">🇹🇭 ในประเทศ</button><button class="${th ? '' : 'on'}" data-act="pscope" data-v="abroad">🌏 ต่างประเทศ</button></div>
  <div class="seg3" style="grid-template-columns:1fr 1fr"><button class="${want ? 'on' : ''}" data-act="pstatus" data-v="want">📌 อยากไป</button><button class="${want ? '' : 'on'}" data-act="pstatus" data-v="visited">✅ ไปแล้ว</button></div>
  <div class="seg3">${L.PLACE_TYPES.map(([k, l]) => `<button class="${f.type === k ? 'on' : ''}" data-act="ptype" data-v="${k}">${l}</button>`).join('')}</div>
  ${th ? `<select id="p-prov"><option value="">เลือกจังหวัด</option>${Object.entries(L.PROVINCES).map(([r, ps]) => `<optgroup label="ภาค${r}">${ps.map(p => `<option ${p === f.province ? 'selected' : ''}>${p}</option>`).join('')}</optgroup>`).join('')}</select>`
    : `<input id="p-country" list="dl-cty" placeholder="ประเทศ เช่น ญี่ปุ่น" value="${v('country')}"><datalist id="dl-cty">${countries.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`}
  <input id="p-dist" placeholder="${th ? 'อำเภอ/ย่าน เช่น บางแสน' : 'เมือง/ย่าน เช่น โตเกียว ชินจูกุ'}" value="${v('district')}"><input id="p-name" placeholder="ชื่อที่พัก / ร้าน / สถานที่ / ทริป" value="${v('name')}">
  ${want ? '<div class="mu">เก็บไว้เตือนว่าต้องไป — ไปแล้วกด “✓ ไปแล้ว” ที่รายการเพื่อใส่วันที่และรีวิว</div>' : `<label class="mu">${l1}</label><input type="date" id="p-date" value="${v('date')}">${l2 ? `<label class="mu">${l2}</label><input type="date" id="p-dateend" value="${v('dateEnd')}">` : ''}<div class="prev" id="pprev"></div>`}
  ${want ? '' : `<select id="p-rate">${[0, 1, 2, 3, 4, 5].map(n => `<option value="${n}" ${+f.rating === n ? 'selected' : ''}>${n ? stars(n) : 'ไม่ให้คะแนน'}</option>`).join('')}</select>
  <input id="p-cost" inputmode="decimal" placeholder="ค่าใช้จ่ายรวมที่ใช้ไป (บาท)" value="${v('cost')}">${f.type === 'food' || f.type === 'stay' ? `<select id="p-rev">${opts([['', 'ไปซ้ำไหม? (ไม่ระบุ — ★4 ขึ้นไปแนะนำอัตโนมัติ)'], ['y', '⭐ ดี ไปซ้ำได้'], ['n', 'ไม่ไปซ้ำ']], f.revisit)}</select>` : ''}
  ${S.trips.length ? `<select id="p-trip">${opts([['', 'ไม่ผูกกับทริป'], ...S.trips.map(t => [t.id, '🧳 ' + t.name])], f.tripId)}</select>` : ''}
  ${f.tripId ? `<select id="p-pst">${opts(L.PAY_STATUS, f.pstatus || 'unpaid')}</select><div class="two"><input id="p-fcur" placeholder="สกุลเงินที่จ่ายจริง เช่น JPY" value="${v('fcur')}"><input id="p-famt" inputmode="decimal" placeholder="ยอดอ้างอิงสกุลนั้น" value="${v('famt')}"></div><div class="mu">ยอดอ้างอิงไม่ถูกรวมกับบาท · ช่องบาทเว้นว่างได้ถ้ายังไม่ทราบยอด</div>` : ''}`}
  ${f.type !== 'stay' && stays.length ? `<select id="p-near"><option value="">ใกล้ที่พักไหน (ไม่บังคับ)</option>${stays.map(s => `<option value="${s.id}" ${s.id === f.near ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
  <input id="p-tags" placeholder="แท็ก เช่น ทะเล, ครอบครัว (คั่นด้วย ,)" value="${v('tags')}"><input id="p-map" placeholder="ลิงก์ Google Maps" value="${v('mapLink')}"><input id="p-fb" placeholder="ลิงก์ Facebook / เพจ / เว็บ" value="${v('fbLink')}">
  <textarea id="p-note" rows="3" placeholder="${want ? 'ทำไมอยากไป / เมนูที่อยากลอง' : 'รีวิวหลังไป เช่น ห้องสะอาด อาหารอร่อย ที่จอดรถ'}">${v('note')}</textarea>
  <button class="btn" data-act="savep">บันทึก</button>${f.id ? '<button class="btn del" data-act="delp">ลบบันทึกนี้</button>' : ''}`); }
function syncP() { const g = i => document.getElementById(i)?.value; if (!document.getElementById('p-name') || !S.pform) return; const f = S.pform;
  Object.assign(f, { province: g('p-prov') ?? f.province, country: g('p-country') ?? f.country, district: g('p-dist'), name: g('p-name'), date: g('p-date') ?? f.date, dateEnd: g('p-dateend') ?? f.dateEnd, rating: g('p-rate') ?? f.rating, cost: g('p-cost') ?? f.cost, near: g('p-near') ?? f.near, tags: g('p-tags'), mapLink: g('p-map'), fbLink: g('p-fb'), revisit: g('p-rev') ?? f.revisit, note: g('p-note'), tripId: g('p-trip') ?? f.tripId, pstatus: g('p-pst') ?? f.pstatus, fcur: g('p-fcur') ?? f.fcur, famt: g('p-famt') ?? f.famt }); if (f.status === 'want') { f.date = g('p-date') ?? f.date; } }
function updatePPrev() { syncP(); const f = S.pform, p = document.getElementById('pprev'); if (!p) return; const [l1, l2] = L.PLACE_DATE_LABELS[f.type];
  p.style.display = l2 && f.date ? '' : 'none'; if (!l2 || !f.date) return;
  p.textContent = !f.dateEnd ? `ยังไม่ได้ใส่${l2}` : f.dateEnd < f.date ? `⚠️ ${l2}ต้องไม่ก่อน${l1}` : L.placeRange({ type: f.type, date: f.date, dateEnd: f.dateEnd }); }

// ---------- ทริป (รวมที่พัก + ค่าใช้จ่ายของการเดินทางครั้งเดียว) ----------
const PCLS = { paid: 'ok', unpaid: 'bad', onsite: 'warn', tbc: 'warn' };
const payTag = k => `<span class="${PCLS[k || 'paid']}">${L.payLabel(k)}</span>`;
const lineRow = l => `<div class="tx" data-act="${l.src === 'stay' ? 'editp' : 'editcost'}" data-id="${l.id}"><div style="flex:1"><b>${esc(l.name)}</b><div class="mu">${[l.cat, l.date && L.dateTH(l.date), fref(l)].filter(Boolean).map(esc).join(' · ')}</div></div><div style="text-align:right">${l.amount == null ? '<span class="mu">ไม่ระบุยอด</span>' : L.baht(l.amount)}<div style="font-size:13px">${payTag(l.pstatus)}</div></div></div>`;
function vTrip() { const t = tripOf(S.trip); if (!t) return '<div class="card mu">ไม่พบทริป</div>';
  const sm = tripSum(t), bs = sm.byStatus, days = t.start && t.end && t.end >= t.start ? Math.round((Date.parse(t.end) - Date.parse(t.start)) / 864e5) + 1 : 0, tab = S.ttab;
  const stays = S.places.filter(p => p.tripId === t.id && p.type === 'stay').sort((a, b) => (a.date || '').localeCompare(b.date || '')), others = S.places.filter(p => p.tripId === t.id && p.type !== 'stay');
  const costs = sm.lines.filter(l => l.src === 'cost').sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const tabs = [['stay', `🏨 ที่พัก (${stays.length})`], ['cost', `🧾 ค่าใช้จ่าย (${costs.length})`], ['place', `🍜 ที่กิน/เที่ยว (${others.length})`], ['sum', '📊 สรุป']];
  const body = tab === 'stay' ? `<div class="card">${stays.map(p => placeRow(p, false)).join('') || '<div class="mu">ยังไม่มีที่พัก</div>'}<button class="btn alt" data-act="add">＋ เพิ่มที่พัก</button></div>`
    : tab === 'cost' ? `<div class="card">${costs.map(lineRow).join('') || '<div class="mu">ยังไม่มีค่าใช้จ่ายอื่น (ตั๋วเครื่องบิน ประกัน รถเช่า อาหาร ฯลฯ) · ค่าที่พักอยู่ในแท็บที่พัก</div>'}<button class="btn alt" data-act="add">＋ เพิ่มค่าใช้จ่าย</button></div>`
    : tab === 'place' ? `<div class="card">${others.map(p => placeRow(p, false)).join('') || '<div class="mu">ยังไม่มีร้านอาหาร/ที่เที่ยวของทริปนี้</div>'}<button class="btn alt" data-act="add">＋ เพิ่มร้าน/ที่เที่ยว</button></div>`
    : `<div class="card"><b>ตามหมวด</b>${Object.entries(sm.byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => row(esc(k), baht2(v))).join('') || '<div class="mu">ยังไม่มียอด</div>'}</div>
      <div class="card"><b>ตามวัน</b>${Object.entries(sm.byDay).sort().map(([k, v]) => row(L.dateTH(k), baht2(v))).join('') || '<div class="mu">ยังไม่มียอดที่ระบุวัน</div>'}</div>
      ${Object.keys(sm.foreign).length ? `<div class="card"><b>อ้างอิงสกุลเงินที่จ่ายจริง</b>${Object.entries(sm.foreign).map(([k, v]) => row(esc(k), v.toLocaleString('en-US'))).join('')}<div class="mu">เป็นข้อมูลอ้างอิงเท่านั้น ไม่รวมกับยอดบาท</div></div>` : ''}`;
  return `<div class="nav2"><button data-act="view" data-v="travel">‹</button><b>${esc(t.name)}</b><button data-act="edittrip" aria-label="แก้ไขทริป">✎</button></div>
  <div class="mu">${[t.area, t.start && L.dateTH(t.start) + (t.end ? ' – ' + L.dateTH(t.end) : ''), days && days + ' วัน', t.pax].filter(Boolean).map(esc).join(' · ')}</div>
  <div class="card"><b>💰 รวมทั้งทริป ${baht2(sm.total)}</b>${row('จ่ายแล้ว', baht2(bs.paid), 'ok')}${bs.unpaid ? row('ยังไม่จ่าย', baht2(bs.unpaid), 'bad') : ''}${bs.onsite ? row('จ่ายหน้างาน', baht2(bs.onsite), 'warn') : ''}${bs.tbc ? row('รอยืนยัน', baht2(bs.tbc), 'warn') : ''}
  ${sm.tbc.length ? `<div class="warn" style="font-size:14px">⚠️ รอยืนยัน ${sm.tbc.length} รายการ: ${sm.tbc.map(l => esc(l.name)).join(', ')}</div>` : ''}${sm.noAmount.length ? `<div class="warn" style="font-size:14px">⚠️ ยังไม่ระบุยอด ${sm.noAmount.length} รายการ ยอดรวมยังไม่ครบ</div>` : ''}${t.note ? `<div class="mu">${esc(t.note.slice(0, 200))}</div>` : ''}</div>
  <div class="chips wrap">${tabs.map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-act="ttab" data-v="${k}">${l}</button>`).join('')}</div>${body}`; }
const blankTrip = () => ({ name: '', scope: 'abroad', area: '', start: today(), end: '', pax: '', note: '' });
function tformHTML() { const f = S.tf, v = k => esc(f[k]), th = f.scope === 'th', countries = [...new Set([...L.COUNTRY_SUGGEST, ...S.trips.map(t => t.scope !== 'th' && t.area).filter(Boolean)])];
  return sheet(f.id ? 'แก้ไขทริป' : 'สร้างทริป', `<div class="seg3" style="grid-template-columns:1fr 1fr"><button class="${th ? 'on' : ''}" data-act="tfscope" data-v="th">🇹🇭 ในประเทศ</button><button class="${th ? '' : 'on'}" data-act="tfscope" data-v="abroad">🌏 ต่างประเทศ</button></div>
  <input id="t-name" placeholder="ชื่อทริป เช่น เที่ยวทะเลกับครอบครัว" value="${v('name')}">
  ${th ? `<select id="t-area"><option value="">เลือกจังหวัดหลัก</option>${Object.entries(L.PROVINCES).map(([r, ps]) => `<optgroup label="ภาค${r}">${ps.map(p => `<option ${p === f.area ? 'selected' : ''}>${p}</option>`).join('')}</optgroup>`).join('')}</select>` : `<input id="t-area" list="dl-cty2" placeholder="ประเทศ เช่น ญี่ปุ่น" value="${v('area')}"><datalist id="dl-cty2">${countries.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`}
  <label class="mu">วันเริ่มทริป</label><input type="date" id="t-start" value="${v('start')}"><label class="mu">วันกลับ</label><input type="date" id="t-end" value="${v('end')}">
  <input id="t-pax" placeholder="ผู้เดินทาง เช่น พ่อ แม่ ลูก" value="${v('pax')}"><textarea id="t-note" rows="3" placeholder="บันทึกรวมของทริป เช่น สรุปความประทับใจ ข้อควรจำครั้งหน้า">${v('note')}</textarea>
  <button class="btn" data-act="savetrip">บันทึก</button>${f.id ? '<button class="btn del" data-act="deltrip">ลบทริป</button>' : ''}`); }
function syncT() { const g = i => document.getElementById(i)?.value; if (!S.tf || !document.getElementById('t-name')) return; Object.assign(S.tf, { name: g('t-name'), area: g('t-area') ?? S.tf.area, start: g('t-start'), end: g('t-end'), pax: g('t-pax'), note: g('t-note') }); }
const blankCost = () => ({ tripId: S.trip, cat: 'ตั๋วเครื่องบิน', name: '', date: tripOf(S.trip)?.start || today(), amount: '', pstatus: 'unpaid', fcur: '', famt: '', note: '' });
function cformHTML() { const f = S.cf, v = k => esc(f[k]);
  return sheet(f.id ? 'แก้ไขค่าใช้จ่ายทริป' : 'เพิ่มค่าใช้จ่ายทริป', `<select id="c-cat">${opts(L.TRIP_CATS.map(c => [c, c]), f.cat)}</select>
  <input id="c-name" placeholder="รายการ เช่น ขาไป 24 ธ.ค. (3 คน)" value="${v('name')}"><label class="mu">วันที่จ่าย/ใช้</label><input type="date" id="c-date" value="${v('date')}">
  <input id="c-amt" inputmode="decimal" placeholder="จำนวนเงิน (บาท) เว้นว่างถ้ายังไม่ทราบ" value="${v('amount')}"><select id="c-pst">${opts(L.PAY_STATUS, f.pstatus)}</select>
  <div class="two"><input id="c-fcur" placeholder="สกุลเงินที่จ่ายจริง เช่น JPY" value="${v('fcur')}"><input id="c-famt" inputmode="decimal" placeholder="ยอดอ้างอิงสกุลนั้น" value="${v('famt')}"></div>
  <div class="mu">ยอดอ้างอิงไม่ถูกรวมกับบาท · ห้ามใส่เลขจอง/เลขกรมธรรม์/เลขพาสปอร์ต</div><textarea id="c-note" rows="2" placeholder="หมายเหตุ">${v('note')}</textarea>
  <button class="btn" data-act="savecost">บันทึก</button>${f.id ? '<button class="btn del" data-act="delcost">ลบรายการนี้</button>' : ''}`); }
function syncC() { const g = i => document.getElementById(i)?.value; if (!S.cf || !document.getElementById('c-name')) return; Object.assign(S.cf, { cat: g('c-cat'), name: g('c-name'), date: g('c-date'), amount: g('c-amt'), pstatus: g('c-pst'), fcur: g('c-fcur'), famt: g('c-famt'), note: g('c-note') }); }

// ---------- หน้าแรก / ตั้งค่า / โครงหน้า ----------
function homeFin() { const day = S.st.salaryDay || 25, ym = L.shopeeCycle(today(), day), list = shopeeList(), sd0 = sd(), pm = L.addMonth(ym, -1);
  const sh = L.shopeeMonths(list, sd0).filter(([m]) => m <= ym).map(([m]) => [m, L.shopeeDue(list, m, sd0, nowYm()).filter(x => !x.paid)]).filter(([, d]) => d.length);
  const dd = S.debts.map(d => [d, L.debtNext(d)]).filter(([, n]) => n && n.date.slice(0, 7) <= ym);
  if (!S.shopee.length && !S.debts.length && !list.length) return '';
  return `<div class="card"><b>💳 ต้องจ่ายรอบเงินเดือน ${L.ymLabel(ym)}</b><div class="mu">รอบ ${day} ${L.TH_S[+pm.slice(5) - 1]} – ${day - 1} ${L.TH_S[+ym.slice(5) - 1]} · กด “จ่ายแล้ว” เมื่อจ่ายเสร็จ รายการจะขยับไปงวดถัดไปเอง</div>
  ${sh.map(([m, d]) => `<div class="tx"><div style="flex:1">🛍️ ผ่อน SPayLater ${L.ymLabel(m)}<div class="mu">${d.length} รายการ${m < ym ? ' · ค้างจากรอบก่อน' : ''}</div></div><span class="${m < ym ? 'bad' : 'warn'}">${L.baht(d.reduce((a, x) => a + x.amt, 0))}</span><button class="chip" data-act="paym" data-v="${m}">จ่ายแล้ว</button></div>`).join('')}
  ${dd.map(([d, n]) => `<div class="tx"><div style="flex:1">${d.kind === 'car' ? '🚗' : '💳'} ${esc(d.name)} งวด ${n.n}/${d.terms}<div class="mu">ครบกำหนด ${L.dateTH(n.date)}</div></div><span class="${n.date < today() ? 'bad' : 'warn'}">${L.baht(d.monthly)}</span><button class="chip" data-act="pay" data-id="${d.id}">จ่ายแล้ว</button></div>`).join('')}
  ${sh.length + dd.length ? '' : '<div class="ok">✅ จ่ายครบทุกรายการของรอบนี้แล้ว</div>'}</div>`; }
function vHome() { const tot = S.items.reduce((s, i) => s + i.price, 0), vis = L.visitedProvinces(S.places), cn = L.visitedCountries(S.places), own = {};
  S.items.forEach(i => { const o = i.owner || 'ยังไม่ระบุ'; own[o] = (own[o] || 0) + i.price; }); const mx = Math.max(1, ...Object.values(own));
  const ws = S.items.map(i => [i, wOf(i)]), soon = ws.filter(([i, w]) => w.status === 'soon' && !i.noRenew && !i.renewed).sort((a, b) => a[1].left - b[1].left), out = ws.filter(([i, w]) => w.status === 'out' && !i.noRenew && !i.renewed).length;
  const es = S.expenses.filter(e => e.wyears > 0 && !e.noRenew && !e.renewed).map(e => [e, L.expWarranty(e, today(), S.st.warnDays)]).filter(([e, w]) => w.status === 'soon' || w.status === 'out').sort((a, b) => a[1].left - b[1].left);
  const old = S.items.length + S.places.length && (!S.st.lastBackupAt || Date.now() - new Date(S.st.lastBackupAt) > 14 * 864e5);
  return `${old ? '<div class="card warn">ยังไม่ได้สำรองข้อมูลเกิน 2 สัปดาห์ — ไปที่ ตั้งค่า → สำรองข้อมูล</div>' : ''}
  <div class="two"><button class="btn" data-act="additem">＋ ของใช้</button><button class="btn alt" data-act="addplace">＋ ท่องเที่ยว</button></div><div style="height:12px"></div>
  ${soon.length + es.length ? `<div class="card"><b class="warn">ต้องทำเร็วๆ นี้ · ประกัน/ภาษีใกล้หมดใน ${S.st.warnDays} วัน (${soon.length + es.length})</b>${es.map(([e, w]) => `<div class="tx" data-act="editn" data-k="exp" data-id="${e.id}"><div style="flex:1">${esc(e.name || e.sub)}<div class="mu">${e.ref ? esc(e.ref) + ' · ' : ''}${w.left < 0 ? 'หมดแล้ว' : 'ครบ'} ${L.dateTH(w.end)}</div></div><span class="${w.left < 0 ? 'bad' : 'warn'}">${w.left < 0 ? 'เลยมา ' + (-w.left) : 'อีก ' + w.left} วัน</span></div>`).join('')}${soon.slice(0, 8).map(([i, w]) => `<div class="tx" data-act="edititem" data-id="${i.id}"><div style="flex:1">${esc(i.name)}<div class="mu">หมดประกัน ${L.dateTH(w.end)}</div></div><span class="warn">อีก ${w.left} วัน</span></div>`).join('')}${soon.length > 8 ? `<button class="btn alt" data-act="showsoon">ดูทั้งหมด (${soon.length})</button>` : ''}<div class="mu">แตะรายการเพื่อต่อประกัน (สร้างรายการใหม่) หรือเลือก “ไม่ต่อ” เพื่อหยุดเตือน</div></div>` : ''}
  <div class="card"><b>🎒 ของใช้</b>${row('จำนวน', S.items.length + ' ชิ้น')}${row('มูลค่ารวม', L.baht(tot) + ' บาท')}${out ? `<div class="r bad" data-act="showout" style="cursor:pointer"><span>หมดประกันแล้ว (แตะเพื่อดูรายการ)</span><span>${out} ชิ้น ›</span></div>` : row('หมดประกันแล้ว', '0 ชิ้น')}
  ${Object.entries(own).sort((a, b) => b[1] - a[1]).map(([o, v]) => `<div class="r sub"><span>${esc(o)}</span><span>${L.baht(v)}</span></div><div class="bar" style="width:${v / mx * 100}%;background:var(--lav)"></div>`).join('')}</div>
  ${S.items.some(i => !i.owner) ? `<div class="card" data-act="noowner"><b class="warn">⚠️ ยังไม่ระบุเจ้าของ ${S.items.filter(i => !i.owner).length} ชิ้น</b><div class="mu">แตะเพื่อดูรายการและเลือกเจ้าของให้ครบ</div></div>` : ''}${homeFin()}<div class="card" data-act="view" data-v="travel" style="cursor:pointer"><b>🧳 ท่องเที่ยว ›</b>${row('ในประเทศ', vis.size + '/77 จังหวัด')}<div class="bar" style="width:${vis.size / 77 * 100}%;background:var(--mint)"></div>${row('ต่างประเทศ', cn.size + ' ประเทศ')}${row('📌 อยากไป', S.places.filter(L.isWant).length + ' รายการ')}</div>`; }
const si = (k, label) => `<label class="mu">${label}</label><input data-set="${k}" type="number" value="${esc(S.st[k])}">`;
const vSettings = () => `<div class="card"><b>ค่าตั้งต้น</b>${si('warnDays', 'เตือนก่อนหมดประกัน (วัน)')}${si('shopeeDay', 'วันตัดรอบบิล Shopee (1–28)')}<label class="mu">เจ้าของ/ขอบเขต (คั่นด้วย ,)</label><input data-set="owners" value="${esc(S.st.owners.join(', '))}">
  <label class="mu">ซื้อจากที่ไหน (คั่นด้วย , เพิ่ม/ลบ/แก้ได้ — รายการเก่าไม่เปลี่ยนชื่อตาม)</label><input data-set="sources" value="${esc(S.st.sources.join(', '))}">
  <label class="mu">หมวด (ใช้ร่วมกันทั้งของใช้และค่าใช้จ่าย คั่นด้วย ,)</label><input data-set="itemCats" value="${esc(S.st.itemCats.join(', '))}">
  <label class="mu">ประเภทค่าใช้จ่าย (คั่นด้วย ,)</label><input data-set="expTypes" value="${esc((S.st.expTypes || []).join(', '))}">
  <label class="mu">อ้างอิง เช่น รถแต่ละคัน (คั่นด้วย ,)</label><input data-set="refs" value="${esc((S.st.refs || []).join(', '))}"></div>
  <div class="card"><b>ล็อกแอป (รหัสผ่าน)</b><div class="mu">ล็อกหน้าจอแอป ใส่ผิด 5 ครั้งแล้วต้องรอ ไม่ได้เข้ารหัสข้อมูล ความปลอดภัยหลักคือรหัสเครื่อง iPhone ของคุณ</div>
  <button class="btn alt" data-act="setpin">${S.st.pinHash ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน'}</button>${S.st.pinHash ? '<button class="btn del" data-act="rmpin">ปิดการล็อก</button>' : ''}</div>
  <div class="card"><b>สำรองข้อมูล</b><div class="mu">เก็บไฟล์ไว้ใน iCloud Drive/Files เท่านั้น ห้ามอัปโหลดขึ้น GitHub</div>
  <button class="btn" data-act="exportJson">สำรองทั้งหมดเป็น JSON</button><button class="btn alt" data-act="exportCsvI">ส่งออกของใช้ (CSV/Excel)</button><button class="btn alt" data-act="exportCsvP">ส่งออกท่องเที่ยว (CSV/Excel)</button><button class="btn alt" data-act="exportShopee">ส่งออกยอดผ่อน Shopee รายเดือน (CSV)</button>
  <button class="btn alt" data-act="import">นำเข้าจากไฟล์ JSON</button><input type="file" id="imp" accept=".json,application/json" hidden>
  <button class="btn alt" data-act="impadd">เพิ่มทริปจากไฟล์ (ไม่ทับข้อมูลเดิม)</button><input type="file" id="impadd" accept=".json,application/json" hidden></div>
  <div class="card"><b>ปฏิทิน (iPhone)</b><div class="mu">ส่งออกวันหมดประกัน/หมดอายุเป็นไฟล์ .ics แล้วเปิดด้วยแอปปฏิทิน</div><button class="btn alt" data-act="exportIcs">ส่งออกวันครบกำหนด (.ics)</button></div>
  <div class="card"><b>อัปเดตแอป</b><div class="mu">เวอร์ชันในเครื่องนี้: ${L.APP_VERSION}</div><button class="btn alt" data-act="chkupd">🔄 ตรวจสอบเวอร์ชันใหม่</button></div>
  <div class="card"><button class="btn del" data-act="wipe">ลบข้อมูลทั้งหมด</button></div><div class="mu" style="text-align:center">เวอร์ชัน ${L.APP_VERSION} · วาดหน้าล่าสุด ${S.renderMs ?? '-'} มิลลิวินาที</div>`;
function pinFormHTML() { const m = S.pinForm, has = !!S.st.pinHash;
  return sheet(m === 'remove' ? 'ปิดการล็อกแอป' : has ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน', `${has ? `<input id="pin0" type="password" autocomplete="off" maxlength="${L.PASS_MAX}" placeholder="รหัสเดิม">` : ''}
  ${m === 'set' ? `<div class="mu">${L.PASS_MIN}–${L.PASS_MAX} ตัวอักษร ใช้ตัวอักษร ตัวเลข สัญลักษณ์ได้ แนะนำ 8 ตัวขึ้นไป (PIN ตัวเลข 6 หลักก็ใช้ได้)</div>
  <input id="pin1" type="password" autocomplete="new-password" maxlength="${L.PASS_MAX}" placeholder="รหัสใหม่"><input id="pin2" type="password" autocomplete="new-password" maxlength="${L.PASS_MAX}" placeholder="ยืนยันรหัสใหม่">` : ''}
  <button class="btn" data-act="savepin">${m === 'remove' ? 'ปิดการล็อก' : 'บันทึกรหัส'}</button>`); }
// ---------- v4: Shopee ผ่อน / หนี้ / ค่าใช้จ่าย / รายงาน ----------
const sd = () => S.st.shopeeDay || 25, nowYm = () => L.shopeeCycle(today(), sd());
const SH = { done: ['ผ่อนครบ', 'mu'], wait: ['ยังไม่เริ่ม', 'warn'], going: ['กำลังผ่อน', 'ok'] };
const baht2 = v => L.baht(v) + ' บาท';
const srcOf = i => L.splitStore(i, S.st.sources).source;
// SPayLater ผ่อนมาจากหน้า "ของใช้" (ซื้อจาก Shopee + จ่ายด้วย SPayLater) + รายการเก่าที่เคยเพิ่มในหน้านี้ (store 'shopee')
const shopeeList = () => [...S.items.filter(i => srcOf(i) === 'Shopee' && i.pay === 'spay' && i.date).map(i => ({ id: i.id, src: 'items', name: i.name, date: i.date, price: i.price, terms: i.terms || 1, paid: i.paid })), ...S.shopee.map(x => ({ ...x, src: 'shopee' }))];
const shopeeAll = () => [...S.items.filter(i => srcOf(i) === 'Shopee' && i.date && !i.noReport).map(i => ({ date: i.date, price: i.price, name: i.name, terms: i.pay === 'spay' ? i.terms || 1 : 1 })), ...S.shopee];
const setPaid = async (x, paid) => { const rec = S[x.src].find(r => r.id === x.id); await put(x.src, { ...rec, paid }); S[x.src] = await all(x.src); };
function vShopee() { const ym = nowYm(), list = shopeeList(), all = shopeeAll(), infos = list.map(i => [i, L.shopeeInfo(i, ym, sd())]), months = L.shopeeMonths(list, sd());
  const ord = { going: 0, wait: 1, done: 2 }, sorted = [...infos].sort((a, b) => ord[a[1].status] - ord[b[1].status] || (a[1].status === 'done' ? b[0].date.localeCompare(a[0].date) : a[1].end.localeCompare(b[1].end)));
  const show = months.filter(([m]) => m >= L.addMonth(ym, -2)), rowOf = ([i, f]) => `<div class="tx" data-act="${i.src === 'items' ? 'edititem' : 'editn'}" data-k="shopee" data-id="${i.id}"><div style="flex:1"><b>${esc(i.name)}</b><div class="mu">${L.dateTH(i.date)} · ${L.baht(i.price)} บาท${i.terms > 1 ? ` · ${i.terms} งวด งวดละ ${L.baht(f.per)}` : ' · จ่ายครั้งเดียว (ตัดยอดวันที่ ' + sd() + ')'}</div>
  <div class="mu">${L.ymLabel(f.start)}${i.terms > 1 ? ' – ' + L.ymLabel(f.end) : ''} · <span class="${SH[f.status][1]}">${SH[f.status][0]}</span> <b>${f.paid}/${i.terms}</b>${f.status !== 'done' ? ` · คงเหลือ ${L.baht(f.left)}` : ''}</div></div></div>`;
  const act = sorted.filter(x => x[1].status !== 'done'), done = sorted.filter(x => x[1].status === 'done');
  return `<div class="card"><b>🛍️ ยอด Shopee</b>${row('ซื้อทั้งหมดที่เคยบันทึก', baht2(all.reduce((a, i) => a + i.price, 0)))}${row('จำนวน', all.length + ' รายการ')}${row('ผ่อน SPayLater รอบนี้ (' + L.ymLabel(ym) + ')', baht2(L.shopeeMonth(list, ym, sd())), 'warn')}${row('ยอดผ่อนคงเหลือรวม', baht2(infos.reduce((a, [, f]) => a + f.left, 0)))}
  <div class="mu">หน้านี้แสดงอย่างเดียว เพิ่มรายการที่หน้า “ของใช้” → ซื้อจาก Shopee → เลือกจ่ายด้วย SPayLater และจำนวนงวด · รอบบิลตัดวันที่ ${sd()} (ซื้อตั้งแต่วันที่ ${sd()} นับเป็นรอบเดือนถัดไป)</div><button class="btn alt" data-act="gotoitems">ไปหน้าของใช้ เพื่อเพิ่มรายการ</button></div>
  <div class="card"><b>ยอดผ่อนรวมต่อเดือน → ใส่ Google Sheet</b>
  ${show.map(([m, v]) => { const due = L.shopeeDue(list, m, sd(), ym), ok = due.length && due.every(x => x.paid);
    return `<div class="tx"><span class="${m === ym ? 'warn' : ''}">${L.ymLabel(m)}</span><span>${L.baht(v)} <button class="chip" data-act="copym" data-v="${v}">คัดลอก</button> ${ok ? `<button class="chip on" data-act="unpaym" data-v="${m}">✓ จ่ายแล้ว</button>` : `<button class="chip" data-act="paym" data-v="${m}">จ่ายแล้ว?</button>`}</span></div>`; }).join('') || '<div class="mu">ยังไม่มีรายการ SPayLater ผ่อน</div>'}
  <div class="mu">กด “จ่ายแล้ว?” เมื่อโอนชำระเดือนนั้นแล้ว ทุกรายการของเดือนนั้นจะขยับงวด (เช่น 2/3 → 3/3) · กด “✓ จ่ายแล้ว” อีกครั้งเพื่อยกเลิก</div>
  <div class="two"><button class="btn alt" data-act="copyall">คัดลอกทุกเดือน</button><button class="btn alt" data-act="exportShopee">ส่งออก CSV</button></div></div>
  <div class="card"><b>กำลังผ่อน / รอเริ่ม (${act.length})</b>${pg('sh', act).map(rowOf).join('') || '<div class="mu">ไม่มีรายการที่ต้องจ่าย</div>'}${moreBtn('sh', act.length)}</div>
  ${done.length ? `<div class="card"><button class="btn alt" data-act="togdone">${S.showDone ? '▾ ซ่อน' : '▸ ดู'} รายการที่ผ่อนครบแล้ว (${done.length})</button>${S.showDone ? pg('shd', done).map(rowOf).join('') + moreBtn('shd', done.length) : ''}</div>` : ''}`; }
const debtCard = d => { const paid = L.debtPaid(d), nx = L.debtNext(d), pl = L.loanPlan(d);
    return `<div class="card"><b>${d.kind === 'car' ? '🚗' : '💳'} ${esc(d.name)}</b>
    ${d.price ? row('ราคา / ยอดหนี้', baht2(d.price)) : ''}${d.down ? row('เงินดาวน์', baht2(d.down)) : ''}${row('ยอดผ่อน', baht2(pl.financed))}${row(`ค่างวด ${d.terms} งวด`, baht2(d.monthly) + ' / เดือน')}${row('ดอกเบี้ยรวม', baht2(pl.interest))}${row('จ่ายรวมทั้งหมด (รวมดาวน์)', baht2(pl.grand))}
    <div class="r"><span>จ่ายแล้ว ${paid}/${d.terms} งวด</span><span class="ok">คงเหลือ ${baht2(L.debtLeft(d))}</span></div><div class="bar" style="width:${paid / d.terms * 100}%;background:var(--mint)"></div>
    ${nx ? `<div class="${nx.date < today() ? 'bad' : 'mu'}">งวดถัดไป: งวดที่ ${nx.n} ครบกำหนด ${L.dateTH(nx.date)}${nx.date < today() ? ' (เลยกำหนด)' : ''}</div>` : '<div class="ok">ผ่อนครบแล้ว 🎉</div>'}
    <div class="two">${nx ? `<button class="btn" data-act="pay" data-id="${d.id}">✓ จ่ายงวดที่ ${nx.n}</button>` : '<span></span>'}<button class="btn alt" data-act="editn" data-k="debt" data-id="${d.id}">แก้ไข</button></div>${paid ? `<button class="btn alt" data-act="unpay" data-id="${d.id}">↩ ยกเลิกการจ่ายงวดล่าสุด</button>` : ''}</div>`; };
const debtsHTML = () => { const act = S.debts.filter(d => L.debtPaid(d) < d.terms).sort((a, b) => L.debtNext(a).date.localeCompare(L.debtNext(b).date)), done = S.debts.filter(d => L.debtPaid(d) >= d.terms);
  return (pg('debt', act).map(debtCard).join('') + moreBtn('debt', act.length) || (done.length ? '' : '<div class="card mu">ยังไม่มีหนี้ แตะ + เพื่อเพิ่ม (ผ่อนรถ ใส่ราคา เงินดาวน์ จำนวนงวด ค่างวด)</div>')) + (done.length ? `<div class="card"><button class="btn alt" data-act="togdoned">${S.showDoneD ? '▾ ซ่อน' : '▸ ดู'} หนี้ที่ผ่อนครบแล้ว (${done.length})</button></div>${S.showDoneD ? pg('dd', done).map(debtCard).join('') + moreBtn('dd', done.length) : ''}` : ''); };
function vDebts() { const ym = today().slice(0, 7), left = S.debts.reduce((a, d) => a + L.debtLeft(d), 0);
  return `<div class="card"><b>💳 หนี้ / ผ่อนรถ</b>${row('ค่างวดเดือนนี้ (ถึงกำหนด)', baht2(L.debtMonth(S.debts, ym)), 'warn')}${row('คงเหลือต้องจ่ายอีก', baht2(left))}</div>
  ${debtsHTML()}`; }
function vExp() { const l = S.expenses.filter(e => !S.ecat || L.catLabel(e.cat) === S.ecat).sort((a, b) => b.date.localeCompare(a.date)), cats = [...new Set(S.expenses.map(e => L.catLabel(e.cat)))];
  return `<select data-f="ecat">${opts([['', 'ทุกหมวด'], ...cats.map(c => [c, c])], S.ecat)}</select>
  <div class="mu">${l.length} รายการ · รวม ${baht2(l.reduce((a, e) => a + e.amount, 0))}</div><div class="card">${pg('exp', l).map(e => { const w = e.wyears > 0 ? L.expWarranty(e, today(), S.st.warnDays) : null;
    return `<div class="tx" data-act="editn" data-k="exp" data-id="${e.id}"><div style="flex:1"><b>${esc(e.name || e.sub)}</b><div class="mu">${esc([L.catLabel(e.cat), e.sub, e.ref, e.owner].filter(Boolean).join(' · '))} · ${L.dateTH(e.date)}</div>${w && w.end ? `<div class="${e.renewed || e.noRenew ? 'mu' : WCOL[w.status]}" style="font-size:14px">${e.renewed ? 'ต่อแล้ว' : e.noRenew ? 'ไม่ต่อ' : 'ครบ ' + L.dateTH(w.end) + (w.left >= 0 ? ` (อีก ${w.left} วัน)` : ' (เลยกำหนด)')}</div>` : ''}</div><span>${L.baht(e.amount)}</span></div>`; }).join('') || '<div class="mu">ยังไม่มีรายการ แตะ + เพื่อเพิ่ม</div>'}${moreBtn('exp', l.length)}</div>`; }
function vReportTravel() { const en = L.ledger('travel', { expenses: S.expenses, debts: S.debts, shopee: shopeeAll(), places: S.places, tcosts: S.tcosts }), ys = [...new Set([...en.map(e => +e.date.slice(0, 4)), +today().slice(0, 4)])].sort((a, b) => b - a);
  if (!ys.includes(S.ryear)) S.ryear = ys[0]; const r = L.report(en, S.ryear), mx = Math.max(1, ...r.byMonth), sm = Math.max(1, ...Object.values(r.bySub));
  return `  <div class="card"><b>🧳 เที่ยว · ยอดรวมทั้งหมด</b><div style="font-size:26px;font-weight:700">${baht2(r.total)}</div><div class="mu">${en.length} รายการ</div>
  ${Object.entries(r.byYear).sort((a, b) => b[0] - a[0]).map(([y, v]) => `<div class="r sub"><span>ปี ${+y + 543}</span><span>${L.baht(v)}</span></div>`).join('')}</div>
  <div class="card"><div class="r"><b>รายเดือน</b><select data-f="ryear" style="width:auto">${ys.map(y => `<option value="${y}" ${y === S.ryear ? 'selected' : ''}>ปี ${y + 543}</option>`).join('')}</select></div>${row('รวมปีนี้', baht2(r.yearTotal), 'warn')}${row('เฉลี่ยต่อเดือน (เดือนที่มียอด)', baht2(Math.round(r.yearTotal / Math.max(1, r.byMonth.filter(Boolean).length))))}
  ${r.byMonth.map((v, i) => `<div class="r sub"><span>${L.TH_S[i]}</span><span>${v ? L.baht(v) : '-'}</span></div><div class="bar" style="width:${v / mx * 100}%;background:var(--lav)"></div>`).join('')}</div>
  <div class="card"><b>แยกประเภท (ปี ${S.ryear + 543})</b>${Object.entries(r.bySub).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="r sub"><span>${esc(k)}</span><span>${L.baht(v)}</span></div><div class="bar" style="width:${v / sm * 100}%;background:var(--mint)"></div>`).join('') || '<div class="mu">ไม่มีข้อมูลปีนี้</div>'}</div>`; }

const RQ = [['all', '📊 ทั้งหมด'], ['shopee', '🛍️ Shopee'], ['car', '🚗 รถ'], ['child', '🧒 ลูก'], ['travel', '🧳 เที่ยว']];
const KIND_TH = { item: 'ของใช้', exp: 'ค่าใช้จ่าย', debt: 'ผ่อน/หนี้' };
const rbars = (m, color, nm = k => k || 'ไม่ระบุ') => { const e = Object.entries(m).sort((a, b) => b[1] - a[1]), mx = Math.max(1, ...e.map(x => x[1])); return e.map(([k, v]) => `<div class="r sub"><span>${esc(nm(k))}</span><span>${L.baht(v)}</span></div><div class="bar" style="width:${v / mx * 100}%;background:var(--${color})"></div>`).join('') || '<div class="mu">ไม่มีข้อมูล</div>'; };
function vReport() {
  const chips = `<div class="chips">${RQ.map(([k, lb]) => `<button class="chip ${S.rcat === k ? 'on' : ''}" data-act="rcat" data-v="${k}">${lb}</button>`).join('')}</div>`;
  if (S.rcat === 'travel') return chips + vReportTravel();
  const f = S.rf, en = L.ledgerAll({ items: S.items, expenses: S.expenses, debts: S.debts, shopee: S.shopee }, S.st.sources), fl = L.filterLedger(en, f), r = L.ledgerSummary(fl, f.y);
  const ys = [...new Set(en.map(e => e.date.slice(0, 4)).filter(Boolean))].sort().reverse(), cats = [...new Set([...S.st.itemCats, ...en.map(e => e.cat).filter(Boolean)])];
  const fs = (id, label, arr, cur) => `<select data-f="rf_${id}">${opts([['', label], ...arr], cur)}</select>`;
  return `${chips}<div class="card"><div class="two">${fs('y', 'ทุกปี', ys.map(y => [y, 'ปี ' + (+y + 543)]), f.y ? String(f.y) : '')}${fs('o', 'ทุกเจ้าของ', [...S.st.owners.map(o => [o, o]), ['__none', 'ยังไม่ระบุ']], f.o)}</div>
  <div class="two">${fs('c', 'ทุกหมวด', cats.map(c => [c, c]), f.c)}${fs('r', 'ทุกอ้างอิง', [['__any', 'มีอ้างอิงทั้งหมด (รถ)'], ...(S.st.refs || []).map(x => [x, x])], f.r)}</div>
  <div class="two">${fs('s', 'ทุกแหล่งซื้อ', S.st.sources.map(x => [x, x]), f.s)}${fs('k', 'ทุกประเภทรายการ', Object.entries(KIND_TH), f.k)}</div></div>
  <div class="card"><b>ยอดรวม${f.y ? ' ปี ' + (+f.y + 543) : 'ทั้งหมด'}</b><div style="font-size:26px;font-weight:700">${baht2(r.total)}</div><div class="mu">${r.count} รายการ${f.s ? ' · แหล่งซื้อนับราคาเต็ม ไม่ใช่ค่างวด' : ''}</div>
  ${Object.entries(r.byKind).map(([k, v]) => `<div class="r sub"><span>${KIND_TH[k]}</span><span>${L.baht(v)}</span></div>`).join('')}</div>
  <div class="card"><b>ตามหมวด</b>${rbars(r.byCat, 'lav', k => k || 'ไม่มีหมวด (ผ่อน/หนี้)')}</div>
  <div class="card"><b>ตามเจ้าของ</b>${rbars(r.byOwner, 'mint', k => k || 'ยังไม่ระบุ')}</div>
  ${Object.keys(r.byRef).some(Boolean) ? `<div class="card"><b>ตามอ้างอิง (เช่น รถแต่ละคัน)</b>${rbars(Object.fromEntries(Object.entries(r.byRef).filter(([k]) => k)), 'lav')}</div>` : ''}
  <div class="card"><b>${f.y ? 'รายเดือน' : 'รายปี'}</b>${f.y ? r.byMonth.map((v, i) => `<div class="r sub"><span>${L.TH_S[i]}</span><span>${v ? L.baht(v) : '-'}</span></div>`).join('') : rbars(Object.fromEntries(Object.entries(r.byYear).sort((a, b) => b[0].localeCompare(a[0]))), 'mint', k => k === '?' ? 'ไม่มีวันที่' : 'ปี ' + (+k + 543))}</div>
  <div class="card"><b>รายการ (${fl.length})</b>${pg('rep', fl.slice().sort((a, b) => b.date.localeCompare(a.date))).map(e => `<div class="tx"><div style="flex:1"><b>${esc(e.name)}</b><div class="mu">${KIND_TH[e.kind]} · ${esc([e.cat, e.sub, e.ref, e.owner].filter(Boolean).join(' · '))} · ${e.date ? L.dateTH(e.date) : 'ไม่มีวันที่'}</div></div><span>${L.baht(e.amount)}</span></div>`).join('') || '<div class="mu">ไม่มีรายการ</div>'}${moreBtn('rep', fl.length)}</div>`; }

// ฟอร์ม v4 ใช้ S.nf (kind: shopee | debt | exp) อ่านค่าจากช่องที่มี data-k
const fv = k => esc(S.nf[k] ?? ''), nin = (k, ph, ex = '') => `<input data-k="${k}" placeholder="${ph}" value="${fv(k)}" ${ex}>`;
const blankNF = kind => ({ shopee: { kind, name: '', date: today(), price: '', terms: '1' }, debt: { kind, dkind: 'car', name: '', price: '', down: '', downDate: today(), terms: '', monthly: '', rate: '', start: today(), paid: '0', note: '', owner: '', ref: '' },
  exp: { kind, cat: '', owner: '', sub: '', ref: '', date: today(), name: '', amount: '', note: '', wstart: '', wyears: '', norenew: '' } })[kind];
function syncN() { if (!S.nf || !document.querySelector('.sheet [data-k]')) return; document.querySelectorAll('.sheet [data-k]').forEach(el => { S.nf[el.dataset.k] = el.value; }); }
const nsel = (k, arr, blank) => { const cur = S.nf[k] || ''; return `<select data-k="${k}"><option value="">${blank}</option>${(cur && !arr.includes(cur) ? [...arr, cur] : arr).map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`; };
function nfHTML() { const f = S.nf, e = !!f.id;
  if (f.kind === 'shopee') return sheet(e ? 'แก้ไขรายการ Shopee' : 'เพิ่มรายการ Shopee', `${nin('name', 'ชื่อสินค้า')}<label class="mu">วันที่ซื้อ</label><input type="date" data-k="date" value="${fv('date')}">${nin('price', 'ราคารวม (บาท)', 'inputmode="decimal"')}
    <label class="mu">จำนวนงวด (1 = จ่ายเต็ม)</label><input type="number" min="1" max="60" data-k="terms" value="${fv('terms')}"><div class="prev" id="nprev"></div><button class="btn" data-act="savenf">บันทึก</button>${e ? '<button class="btn del" data-act="delnf">ลบรายการนี้</button>' : ''}`);
  if (f.kind === 'debt') return sheet(e ? 'แก้ไขหนี้' : 'เพิ่มหนี้ / ผ่อนรถ', `<div class="seg3" style="grid-template-columns:1fr 1fr"><button class="${f.dkind === 'car' ? 'on' : ''}" data-act="nset" data-k="dkind" data-v="car">🚗 ผ่อนรถ</button><button class="${f.dkind === 'car' ? '' : 'on'}" data-act="nset" data-k="dkind" data-v="other">💳 หนี้อื่น</button></div>
    ${nin('name', 'ชื่อ เช่น รถของฉัน / ผ่อนมือถือ')}<div class="two">${nsel('owner', S.st.owners, 'เจ้าของ')}${nsel('ref', S.st.refs || [], 'อ้างอิง (เช่น ชื่อรถ)')}</div>${nin('price', 'ราคารถ / ยอดหนี้ทั้งหมด (บาท)', 'inputmode="decimal"')}${nin('down', 'เงินดาวน์ (บาท ถ้ามี)', 'inputmode="decimal"')}${f.dkind === 'car' ? `<label class="mu">วันที่จ่ายเงินดาวน์</label><input type="date" data-k="downDate" value="${fv('downDate')}">` : ''}
    <input type="number" min="1" max="120" data-k="terms" placeholder="จำนวนงวด เช่น 48" value="${fv('terms')}">${nin('monthly', 'ค่างวดต่อเดือน (บาท)', 'inputmode="decimal"')}${nin('rate', 'หรือ ดอกเบี้ยคงที่ %/ปี (ใช้คำนวณค่างวดถ้าไม่ใส่ค่างวด)', 'inputmode="decimal"')}
    <label class="mu">วันครบกำหนดงวดแรก</label><input type="date" data-k="start" value="${fv('start')}"><label class="mu">จ่ายไปแล้วกี่งวด</label><input type="number" min="0" data-k="paid" value="${fv('paid')}">${nin('note', 'หมายเหตุ')}<div class="prev" id="nprev"></div>
    <button class="btn" data-act="savenf">บันทึก</button>${e ? '<button class="btn del" data-act="delnf">ลบหนี้นี้</button>' : ''}`);
  return sheet(e ? 'แก้ไขค่าใช้จ่าย' : 'เพิ่มค่าใช้จ่าย', `${nin('name', 'รายละเอียด เช่น ประกันรถ / ค่าเทอมเทอม 1', 'data-sg="ename" autocomplete="off"')}
    <div class="two">${nsel('cat', S.st.itemCats, 'หมวด')}${nsel('owner', S.st.owners, 'เจ้าของ')}</div><div class="two">${nsel('sub', S.st.expTypes || [], 'ประเภท')}${nsel('ref', S.st.refs || [], 'อ้างอิง (เช่น ชื่อรถ)')}</div>
    <div class="two"><div><label class="mu">วันที่จ่าย</label><input type="date" data-k="date" value="${fv('date')}"></div>${nin('amount', 'จำนวนเงิน (บาท)', 'inputmode="decimal"')}</div>
    <div class="mu">ประกัน/ภาษีที่ต้องต่อทุกปี ใส่วันเริ่มคุ้มครองกับจำนวนปี แอปจะเตือนที่หน้าภาพรวม</div>
    <div class="two"><div><label class="mu">วันเริ่มคุ้มครอง/ครบกำหนด</label><input type="date" data-k="wstart" value="${fv('wstart')}"></div><div><label class="mu">จำนวนปี</label><input data-k="wyears" inputmode="decimal" placeholder="เช่น 1" value="${fv('wyears')}"></div></div>
    ${e ? `<select data-k="norenew"><option value="">การเตือนต่ออายุ: แจ้งตามปกติ</option><option value="y" ${f.norenew === 'y' ? 'selected' : ''}>ไม่ต่อ / ไม่ต้องเตือนอีก</option></select>` : ''}${nin('note', 'หมายเหตุ')}
    <button class="btn" data-act="savenf">บันทึก</button>${e && f.wyears ? '<button class="btn" data-act="renewexp">🔁 ต่ออายุ (สร้างรายการใหม่ให้)</button>' : ''}${e ? '<button class="btn del" data-act="delnf">ลบรายการนี้</button>' : ''}`); }
function updateNPrev() { syncN(); const f = S.nf, p = document.getElementById('nprev'); if (!p || !f) return; p.style.display = ''; 
  if (f.kind === 'shopee') { const pr = num(f.price), t = +f.terms; if (!f.date || !(pr > 0) || !(t >= 1)) { p.style.display = 'none'; return; } const i = L.shopeeInfo({ date: f.date, price: pr, terms: t }, nowYm(), sd());
    p.innerHTML = `เริ่มผ่อนรอบ ${L.ymLabel(i.start)}${t > 1 ? ' ถึง ' + L.ymLabel(i.end) : ''} · งวดละ ${L.baht(i.per)} บาท`; }
  else if (f.kind === 'debt') { const t = +f.terms, pl = L.loanPlan({ price: num(f.price) || 0, down: num(f.down) || 0, terms: t, monthly: num(f.monthly) || 0, ratePct: f.rate === '' ? null : +f.rate }); if (!(t >= 1) || !(pl.monthly > 0)) { p.style.display = 'none'; return; }
    p.innerHTML = `ยอดผ่อน ${L.baht(pl.financed)} · ค่างวด ${L.baht(pl.monthly)} × ${t} = ${L.baht(pl.total)}<br>ดอกเบี้ยรวม ${L.baht(pl.interest)} · จ่ายรวมทั้งหมด ${L.baht(pl.grand)} บาท`; } else p.style.display = 'none'; }

const MENU = [['home', '🏠', 'ภาพรวม'], ['items', '🎒', 'ของใช้'], ['travel', '🧳', 'ท่องเที่ยว'], ['shopee', '🛍️', 'Shopee ผ่อน'], ['debts', '💳', 'หนี้ / ผ่อนรถ'], ['exp', '🧾', 'ค่าใช้จ่าย'], ['report', '📊', 'รายงาน'], ['settings', '⚙️', 'ตั้งค่า / สำรองข้อมูล']];
function render() { const t0 = performance.now(); try { renderNow(); } finally { S.renderMs = Math.round(performance.now() - t0); document.body.classList.toggle('modal', !!(S.iform || S.pform || S.tf || S.cf || S.nf || S.showCmp || S.pinForm)); } }
function renderNow() {
  if (S.locked) { S.pgH = S.lyH = null; app.innerHTML = `<div class="lock"><div style="font-size:48px">🔒</div><b>ใส่รหัสผ่าน</b><input id="pin" type="password" autocomplete="off" autocapitalize="none" maxlength="${L.PASS_MAX}" placeholder="รหัสผ่าน" autofocus>
    <button class="btn" data-act="unlock" style="width:min(280px,80vw)">ปลดล็อก</button><div class="mu" id="lockmsg"></div></div>`; return; }
  const v = { home: vHome, items: vItems, travel: vTravel, prov: vProv, trip: vTrip, shopee: vShopee, debts: vDebts, exp: vExp, report: vReport, settings: vSettings }[S.view](), act = S.view === 'prov' || S.view === 'trip' ? 'travel' : S.view;
  if (!app.querySelector('#pg')) { app.innerHTML = '<div id="pg"></div><div id="ly"></div>'; S.pgH = S.lyH = null; }
  // วาดเฉพาะส่วนที่เปลี่ยน: เปิด/ปิดหน้าต่างแก้ไขจะไม่สร้างรายการทั้งหน้าใหม่ (ลดภาระบนไอโฟน)
  const pgH = `<div class="shell ${S.sb ? 'sb-open' : ''}"><aside><div class="brand">📒 คลังของฉัน</div>${MENU.map(([k, i, l]) => `<button class="mi ${act === k ? 'on' : ''}" data-act="view" data-v="${k}">${i} ${l}</button>`).join('')}</aside><div class="bgm" data-act="sb"></div>
  <div class="content"><header><button class="burger" data-act="sb">☰</button><b>${MENU.find(m => m[0] === act)[2]}</b></header><main>${v}</main></div></div>${['items', 'travel', 'prov', 'trip', 'debts', 'exp'].includes(S.view) ? '<button class="fab" data-act="add">＋</button>' : ''}`, lyH = `${S.iform ? iformHTML() : ''}${S.pform ? pformHTML() : ''}${S.tf ? tformHTML() : ''}${S.cf ? cformHTML() : ''}${S.showCmp ? cmpHTML() : ''}${S.pinForm ? pinFormHTML() : ''}${S.nf ? nfHTML() : ''}`;
  if (pgH !== S.pgH) { document.getElementById('pg').innerHTML = pgH; S.pgH = pgH; }
  if (lyH !== S.lyH) { document.getElementById('ly').innerHTML = lyH; S.lyH = lyH; }
  if (S.nf) updateNPrev(); if (S.iform) updateIPrev(); if (S.pform) updatePPrev(); }

// ---------- การกระทำ ----------
const num = s => { const v = L.toSatang(s || ''); return isNaN(v) ? null : v; };
const A = {
  sb: () => { S.sb = !S.sb; render(); },
  view: d => { S.lim = {}; S.view = d.v; if (innerWidth < 900) S.sb = false; render(); window.scrollTo?.(0, 0); },
  iown: d => { S.lim = {}; S.iown = d.v; render(); },
  renewitem: () => { syncI(); const f = S.iform, o = S.items.find(x => x.id === f.id); if (!o) return; const w = wOf(o);
    S.iform = { ...f, id: undefined, renewOf: o.id, date: today(), wstart: w.end || '', norenew: '', paid: '', serial: f.serial }; render(); toast('คัดลอกแล้ว: ตรวจราคา/วันเริ่มประกันใหม่ แล้วกดบันทึก'); },
  pgto: d => { S.lim[d.k] = Math.max(0, +d.p); render(); window.scrollTo?.(0, 0); },
  togdoned: () => { S.showDoneD = !S.showDoneD; render(); },
  togdone: () => { S.showDone = !S.showDone; render(); },
  showsoon: () => { S.istat = 'soon'; S.iown = ''; S.iq = ''; S.view = 'items'; render(); window.scrollTo?.(0, 0); },
  showout: () => { S.istat = 'out'; S.iown = ''; S.iq = ''; S.view = 'items'; render(); window.scrollTo?.(0, 0); },
  gotoitems: () => { S.view = 'items'; render(); window.scrollTo?.(0, 0); },
  async paym(d) { const list = shopeeList(), due = L.shopeeDue(list, d.v, sd(), nowYm()).filter(x => !x.paid); if (!due.length) return;
    if (!await ask(`บันทึกว่าจ่าย SPayLater รอบ ${L.ymLabel(d.v)} แล้ว (${L.baht(due.reduce((a, x) => a + x.amt, 0))} บาท, ${due.length} รายการ)?`)) return;
    for (const x of due) await setPaid(list.find(r => r.id === x.it.id && r.src === x.it.src), x.k); render(); toast('อัปเดตงวดแล้ว'); },
  async unpaym(d) { const list = shopeeList(), due = L.shopeeDue(list, d.v, sd(), nowYm()).filter(x => x.paid && x.it.paid === x.k); if (!due.length) return toast('ยกเลิกไม่ได้: รายการนี้ถูกนับอัตโนมัติ');
    if (!await ask('ยกเลิกการจ่ายของรอบนี้?')) return; for (const x of due) await setPaid(list.find(r => r.id === x.it.id && r.src === x.it.src), x.k - 1); render(); },
  noowner: () => { S.iown = '__none'; S.view = 'items'; render(); window.scrollTo?.(0, 0); },
  cmp: (d, el) => { const i = S.cmp.indexOf(d.id);
    if (el.checked && i < 0) { if (S.cmp.length >= 4) { el.checked = false; return toast('เปรียบเทียบได้สูงสุด 4 ชิ้น'); } S.cmp.push(d.id); } else if (!el.checked && i >= 0) S.cmp.splice(i, 1);
    const b = document.getElementById('cmpbtn'); if (b) b.textContent = `⚖️ เปรียบเทียบ (${S.cmp.length})`; },
  showcmp: () => S.cmp.length < 2 ? toast('ติ๊กช่องหน้ารายการอย่างน้อย 2 ชิ้น') : (S.showCmp = true, render()),
  clrcmp: () => { S.cmp = []; S.showCmp = false; render(); },
  add: () => { if (S.view === 'items') S.iform = blankItem(); else if (S.view === 'shopee') S.nf = blankNF('shopee'); else if (S.view === 'debts') S.nf = blankNF('debt'); else if (S.view === 'exp') S.nf = blankNF('exp'); else if (S.view === 'trip' && (S.ttab === 'cost' || S.ttab === 'sum')) S.cf = blankCost(); else S.pform = blankPlace(); render(); },
  additem: () => { S.iform = blankItem(); render(); }, addplace: () => { S.pform = blankPlace(); render(); },
  closeform: () => { S.iform = null; S.pform = null; S.tf = null; S.cf = null; S.nf = null; S.showCmp = false; S.pinForm = null; render(); },
  edititem: d => { const i = S.items.find(x => x.id === d.id); S.iform = { id: i.id, name: i.name, price: String(i.price / 100), owner: i.owner || '', category: i.category || '', ref: i.ref || '', star: i.star ? 'y' : '', location: i.location || '', status: i.status || 'ใช้งานอยู่', source: L.splitStore(i, S.st.sources).source, store: L.splitStore(i, S.st.sources).shop, pay: i.pay || 'general', terms: String(i.terms || 1), paid: Number.isInteger(i.paid) ? String(i.paid) : '', norenew: i.noRenew ? 'y' : '', date: i.date || '', wstart: i.warrantyStart || '', years: i.warrantyYears ? String(i.warrantyYears) : '', expiry: i.expiry || '', serial: i.serial || '', link: i.link || '', note: i.note || '' }; render(); },
  async saveitem() { syncI(); const f = S.iform, p = L.toSatang(f.price || '0');
    if (!f.name.trim() || !(p >= 0)) return toast('กรอกชื่อและราคาให้ถูกต้อง');
    await put('items', { id: f.id || crypto.randomUUID(), name: f.name.trim(), owner: f.owner, category: f.category, ref: f.ref || '', star: f.star === 'y', setName: (S.items.find(x => x.id === f.id) || {}).setName || '', location: f.location.trim(), status: f.status, source: f.source, ...(f.source === 'Shopee' && f.pay === 'spay' ? { pay: 'spay', terms: Math.min(60, Math.max(1, Math.round(+f.terms) || 1)), paid: f.paid === '' ? undefined : Math.max(0, Math.round(+f.paid) || 0) } : { pay: 'general' }), noRenew: f.norenew === 'y', renewed: (S.items.find(x => x.id === f.id) || {}).renewed || false, store: f.store.trim(), date: f.date, price: p, warrantyStart: f.wstart, warrantyYears: yrs(f.years), expiry: f.expiry, serial: f.serial.trim(), link: f.link.trim(), note: f.note });
    if (f.renewOf) { const o = S.items.find(x => x.id === f.renewOf); if (o) await put('items', { ...o, renewed: true }); }
    S.items = await all('items'); S.iform = null; render(); toast(f.renewOf ? 'ต่ออายุแล้ว รายการเดิมหยุดแจ้งเตือน' : 'บันทึกแล้ว'); },
  async togstar(d) { const o = S.items.find(x => x.id === d.id); if (!o) return; await put('items', { ...o, star: !o.star }); S.items = await all('items'); const el = document.getElementById('ilist'); if (el) el.innerHTML = itemListHTML(); else render(); },
  dupitem: () => { syncI(); const f = { ...S.iform }; delete f.id; f.serial = ''; S.iform = f; render(); toast('คัดลอกแล้ว แก้ไขแล้วกดบันทึก'); },
  async delitem() { if (!await ask('ลบของใช้ชิ้นนี้?')) return; await del('items', S.iform.id); S.cmp = S.cmp.filter(x => x !== S.iform.id); S.items = await all('items'); S.iform = null; render(); },
  prov: d => { S.lim = {}; S.prov = d.v; S.pscope = d.s || 'th'; S.tscope = S.pscope; S.view = 'prov'; S.pq = ''; S.ptype = ''; S.pmin = 0; S.pdist = ''; render(); window.scrollTo?.(0, 0); },
  tscope: d => { S.tscope = d.v; render(); },
  pscope: d => { syncP(); S.pform.scope = d.v; render(); },
  ptypef: d => { S.lim = {}; S.ptype = d.v; render(); },
  ptype: d => { syncP(); S.pform.type = d.v; render(); },
  pstatus: d => { syncP(); S.pform.status = d.v; if (d.v === 'want') { S.pform.dateEnd = ''; } render(); },
  editp: d => { const p = S.places.find(x => x.id === d.id); S.pform = { id: p.id, scope: p.scope === 'abroad' ? 'abroad' : 'th', type: p.type, province: p.province || '', country: p.country || '', district: p.district || '', name: p.name, date: p.date || '', dateEnd: p.dateEnd || '', rating: String(p.rating || 0), cost: p.cost == null ? '' : String(p.cost / 100), near: p.nearId || '', tags: (p.tags || []).join(', '), status: p.status === 'want' ? 'want' : 'visited', mapLink: p.mapLink || p.link || '', fbLink: p.fbLink || '', revisit: p.revisit === true ? 'y' : p.revisit === false ? 'n' : '', note: p.note || '', tripId: p.tripId || '', pstatus: p.pstatus || '', fcur: p.fcur || '', famt: p.famt == null ? '' : String(p.famt) }; render(); },
  async savep() { syncP(); const f = S.pform, th = f.scope !== 'abroad', end = L.PLACE_DATE_LABELS[f.type][1] ? f.dateEnd : '';
    if (th ? !f.province : !f.country.trim()) return toast(th ? 'เลือกจังหวัด' : 'ใส่ชื่อประเทศ'); if (!f.name.trim()) return toast('ใส่ชื่อที่พัก/ร้าน/สถานที่');
    if (end && f.date && end < f.date) return toast(`${L.PLACE_DATE_LABELS[f.type][1]}ต้องไม่ก่อน${L.PLACE_DATE_LABELS[f.type][0]}`);
    await put('places', { id: f.id || crypto.randomUUID(), scope: th ? 'th' : 'abroad', type: f.type, province: th ? f.province : '', country: th ? '' : f.country.trim(), district: f.district.trim(), name: f.name.trim(), date: f.date, dateEnd: end, rating: +f.rating || 0, cost: num(f.cost), nearId: f.type === 'stay' ? '' : f.near || '', tags: f.tags.split(',').map(s => s.trim()).filter(Boolean), status: f.status === 'want' ? 'want' : 'visited', mapLink: f.mapLink.trim(), fbLink: f.fbLink.trim(), link: f.mapLink.trim(), revisit: f.revisit === 'y' ? true : f.revisit === 'n' ? false : undefined, note: f.note, tripId: f.tripId || undefined, pstatus: f.tripId ? f.pstatus || 'unpaid' : undefined, fcur: f.tripId ? (f.fcur || '').trim().toUpperCase() : undefined, famt: f.tripId && String(f.famt ?? '').trim() !== '' && !isNaN(+String(f.famt).replace(/,/g, '')) ? +String(f.famt).replace(/,/g, '') : undefined });
    S.places = await all('places'); if (f.tripId) { S.trip = f.tripId; S.view = 'trip'; S.ttab = f.type === 'stay' ? 'stay' : 'place'; S.pform = null; render(); return toast('บันทึกแล้ว'); }
    S.prov = th ? f.province : f.country.trim(); S.pscope = th ? 'th' : 'abroad'; S.tscope = S.pscope; S.view = 'prov'; S.ptype = ''; S.pmin = 0; S.pdist = ''; S.pq = ''; S.pform = null; render(); toast('บันทึกแล้ว'); },
  async delp() { if (!await ask('ลบบันทึกนี้?')) return; await del('places', S.pform.id); S.places = await all('places'); S.pform = null; render(); },
  opentrip: d => { S.lim = {}; S.trip = d.id; S.ttab = 'stay'; S.view = 'trip'; render(); window.scrollTo?.(0, 0); },
  ttab: d => { S.ttab = d.v; render(); },
  addtrip: () => { S.tf = blankTrip(); render(); },
  edittrip: () => { const t = tripOf(S.trip); S.tf = { id: t.id, name: t.name, scope: t.scope || 'abroad', area: t.area || '', start: t.start || '', end: t.end || '', pax: t.pax || '', note: t.note || '' }; render(); },
  tfscope: d => { syncT(); S.tf.scope = d.v; S.tf.area = ''; render(); },
  async savetrip() { syncT(); const f = S.tf; if (!f.name.trim()) return toast('ใส่ชื่อทริป'); if (f.end && f.start && f.end < f.start) return toast('วันกลับต้องไม่ก่อนวันเริ่ม');
    const id = f.id || crypto.randomUUID(); await put('trips', { id, name: f.name.trim(), scope: f.scope, area: (f.area || '').trim(), start: f.start, end: f.end, pax: f.pax.trim(), note: f.note });
    S.trips = await all('trips'); S.tf = null; S.trip = id; if (S.view !== 'trip') S.ttab = 'stay'; S.view = 'trip'; render(); toast('บันทึกแล้ว'); },
  async deltrip() { if (!await ask('ลบทริปนี้? ค่าใช้จ่ายของทริปจะถูกลบ ส่วนที่พัก/ร้านยังอยู่ในหน้าท่องเที่ยว')) return; const id = S.tf.id;
    for (const c of S.tcosts.filter(c => c.tripId === id)) await del('tcosts', c.id);
    for (const p of S.places.filter(p => p.tripId === id)) { const { tripId, pstatus, fcur, famt, ...rest } = p; await put('places', rest); }
    await del('trips', id); S.trips = await all('trips'); S.tcosts = await all('tcosts'); S.places = await all('places'); S.tf = null; S.view = 'travel'; render(); },
  editcost: d => { const c = S.tcosts.find(x => x.id === d.id); S.cf = { id: c.id, tripId: c.tripId, cat: c.cat, name: c.name, date: c.date || '', amount: c.amount == null ? '' : String(c.amount / 100), pstatus: c.pstatus || 'unpaid', fcur: c.fcur || '', famt: c.famt == null ? '' : String(c.famt), note: c.note || '' }; render(); },
  async savecost() { syncC(); const f = S.cf; if (!f.name.trim()) return toast('ใส่ชื่อรายการ');
    const am = f.amount.trim() === '' ? null : num(f.amount); if (f.amount.trim() !== '' && (am == null || am < 0)) return toast('จำนวนเงินไม่ถูกต้อง');
    const fa = String(f.famt).replace(/,/g, '').trim();
    await put('tcosts', { id: f.id || crypto.randomUUID(), tripId: f.tripId, cat: f.cat, name: f.name.trim(), date: f.date, amount: am, pstatus: f.pstatus, fcur: f.fcur.trim().toUpperCase(), famt: fa === '' || isNaN(+fa) ? null : +fa, note: f.note });
    S.tcosts = await all('tcosts'); S.cf = null; S.ttab = 'cost'; render(); toast('บันทึกแล้ว'); },
  async delcost() { if (!await ask('ลบรายการนี้?')) return; await del('tcosts', S.cf.id); S.tcosts = await all('tcosts'); S.cf = null; render(); },
  ecat: d => { S.lim = {}; S.ecat = d.v; render(); }, rcat: d => { S.lim = {}; S.rcat = d.v; S.rf = { y: S.rf.y, o: '', c: '', r: '', s: '', k: '' }; if (d.v === 'shopee') S.rf.s = 'Shopee'; else if (d.v === 'car') S.rf.r = '__any'; else if (d.v === 'child') S.rf.o = 'ลูก'; render(); window.scrollTo?.(0, 0); },
  nset: d => { syncN(); S.nf[d.k] = d.v; render(); },
  renewexp: () => { syncN(); const f = S.nf, o = S.expenses.find(x => x.id === f.id); if (!o) return; const w = L.expWarranty(o, today()); S.nf = { ...f, id: undefined, renewOf: o.id, date: today(), wstart: w.end || today(), amount: '', norenew: '' }; render(); toast('คัดลอกแล้ว: ใส่จำนวนเงินใหม่ แล้วกดบันทึก'); },
  editn: d => { const k = d.k, o = S[k === 'exp' ? 'expenses' : k === 'debt' ? 'debts' : 'shopee'].find(x => x.id === d.id), c = v => v == null ? '' : String(v / 100);
    S.nf = k === 'shopee' ? { kind: k, id: o.id, name: o.name, date: o.date, price: c(o.price), terms: String(o.terms) }
      : k === 'debt' ? { kind: k, id: o.id, dkind: o.kind, name: o.name, price: c(o.price), down: o.down ? c(o.down) : '', downDate: o.downDate || o.start, terms: String(o.terms), monthly: c(o.monthly), rate: '', start: o.start, paid: String((o.payments || []).length), note: o.note || '', payments: o.payments || [], owner: o.owner || '', ref: o.ref || '' }
      : { kind: k, id: o.id, cat: L.catLabel(o.cat) === o.cat ? o.cat : L.catLabel(o.cat), owner: o.owner || '', sub: o.sub || '', ref: o.ref || '', date: o.date, name: o.name || '', amount: c(o.amount), note: o.note || '', wstart: o.wstart || '', wyears: o.wyears ? String(o.wyears) : '', norenew: o.noRenew ? 'y' : '' }; render(); },
  async savenf() { syncN(); const f = S.nf, id = f.id || crypto.randomUUID();
    if (f.kind === 'shopee') { const price = num(f.price), terms = Math.round(+f.terms); if (!f.name.trim() || !f.date || !(price > 0) || !(terms >= 1 && terms <= 60)) return toast('กรอกชื่อ วันที่ ราคา และจำนวนงวด (1–60) ให้ถูกต้อง');
      await put('shopee', { ...(S.shopee.find(x => x.id === f.id) || {}), id, name: f.name.trim(), date: f.date, price, terms }); S.shopee = await all('shopee'); }
    else if (f.kind === 'debt') { const terms = Math.round(+f.terms), pl = L.loanPlan({ price: num(f.price) || 0, down: num(f.down) || 0, terms, monthly: num(f.monthly) || 0, ratePct: f.rate === '' ? null : +f.rate });
      if (!f.name.trim() || !(terms >= 1) || !(pl.monthly > 0) || !f.start) return toast('กรอกชื่อ จำนวนงวด ค่างวด (หรือดอกเบี้ย) และวันครบกำหนดงวดแรก');
      const d = { id, kind: f.dkind, name: f.name.trim(), price: num(f.price) || 0, down: num(f.down) || 0, downDate: f.downDate || f.start, terms, monthly: pl.monthly, start: f.start, note: f.note || '', owner: f.owner || '', ref: f.ref || '' };
      const want = Math.min(terms, Math.max(0, Math.round(+f.paid) || 0)); let pays = (f.payments || []).slice(0, want); for (let n = pays.length + 1; n <= want; n++) pays.push(L.debtDue(d, n)); d.payments = pays;
      await put('debts', d); S.debts = await all('debts'); }
    else { const amount = num(f.amount); if (!f.date || !(amount > 0)) return toast('กรอกวันที่และจำนวนเงิน');
      if (!f.cat) return toast('เลือกหมวด'); await put('expenses', { id, cat: f.cat, owner: f.owner || '', sub: f.sub || '', ref: f.ref || '', date: f.date, name: f.name.trim(), amount, note: f.note || '', wstart: f.wstart || '', wyears: yrs(f.wyears), noRenew: f.norenew === 'y', renewed: (S.expenses.find(x => x.id === f.id) || {}).renewed || false });
      if (f.renewOf) { const o = S.expenses.find(x => x.id === f.renewOf); if (o) await put('expenses', { ...o, renewed: true }); } S.expenses = await all('expenses'); }
    S.nf = null; render(); toast('บันทึกแล้ว'); },
  async delnf() { if (!await ask('ลบรายการนี้?')) return; const k = S.nf.kind; await del(k === 'exp' ? 'expenses' : k === 'debt' ? 'debts' : 'shopee', S.nf.id); S.shopee = await all('shopee'); S.debts = await all('debts'); S.expenses = await all('expenses'); S.nf = null; render(); },
  async pay(d) { const o = S.debts.find(x => x.id === d.id), n = L.debtNext(o); if (!n || !await ask(`บันทึกว่าจ่ายงวดที่ ${n.n} แล้ว (${L.baht(o.monthly)} บาท)?`)) return; await put('debts', { ...o, payments: [...(o.payments || []), today()] }); S.debts = await all('debts'); render(); toast('บันทึกการจ่ายแล้ว'); },
  async unpay(d) { const o = S.debts.find(x => x.id === d.id); if (!await ask('ยกเลิกการจ่ายงวดล่าสุด?')) return; await put('debts', { ...o, payments: o.payments.slice(0, -1) }); S.debts = await all('debts'); render(); },
  async copym(d) { const t = (d.v / 100).toFixed(2); try { await navigator.clipboard.writeText(t); toast('คัดลอก ' + t + ' แล้ว วางใน Google Sheet ได้เลย'); } catch { await ask('คัดลอกตัวเลขนี้ไปวางเอง', { text: 'line', val: t, okLabel: 'ปิด' }); } },
  async copyall() { const t = L.shopeeMonths(shopeeList(), sd()).map(([m, v]) => `${m}\t${(v / 100).toFixed(2)}`).join('\n'); try { await navigator.clipboard.writeText(t); toast('คัดลอกทุกเดือนแล้ว'); } catch { await ask('คัดลอกข้อความนี้ไปวางเอง', { text: 'area', val: t, okLabel: 'ปิด' }); } },
  async exportShopee() { await saveFile(`shopee-monthly-${today()}.csv`, 'text/csv', csv([['เดือน(รอบเงินเดือน)', 'ยอดผ่อนรวม'], ...L.shopeeMonths(shopeeList(), sd()).map(([m, v]) => [m, v / 100])])); },
  visited: d => { const p = S.places.find(x => x.id === d.id); A.editp(d); S.pform.status = 'visited'; S.pform.date = today(); S.pform.dateEnd = ''; render(); },
  noop: () => {},
  setpin: () => { S.pinForm = 'set'; render(); }, rmpin: () => { S.pinForm = 'remove'; render(); },
  async savepin() { const g = i => document.getElementById(i)?.value ?? '', has = !!S.st.pinHash;
    if (has && !(await L.verifyPasscode(g('pin0'), S.st.pinHash))) return toast('รหัสเดิมไม่ถูกต้อง');
    if (S.pinForm === 'set') { const e = L.validatePasscode(g('pin1')); if (e) return toast(e); if (g('pin1') !== g('pin2')) return toast('รหัสใหม่ไม่ตรงกัน'); S.st.pinHash = await L.hashPasscode(g('pin1')); }
    else S.st.pinHash = null;
    S.st.lockFails = 0; S.st.lockUntil = 0; await put('settings', S.st); S.pinForm = null; render(); toast(S.st.pinHash ? 'บันทึกรหัสผ่านแล้ว' : 'ปิดการล็อกแล้ว'); },
  async unlock() { const el = document.getElementById('pin'), msg = document.getElementById('lockmsg'); if (!el) return;
    const wait = Math.ceil(((S.st.lockUntil || 0) - Date.now()) / 1000); if (wait > 0) { msg.textContent = `ลองใหม่ได้ในอีก ${wait} วินาที`; return; }
    if (await L.verifyPasscode(el.value, S.st.pinHash)) { if (typeof S.st.pinHash === 'string') S.st.pinHash = await L.hashPasscode(el.value); // อัปเกรดรหัสรุ่นเก่าเป็นแฮชใหม่
      S.st.lockFails = 0; S.st.lockUntil = 0; await put('settings', S.st); S.locked = false; render(); return; }
    S.st.lockFails = (S.st.lockFails || 0) + 1; const d = L.lockDelay(S.st.lockFails); S.st.lockUntil = d ? Date.now() + d * 1000 : 0; await put('settings', S.st);
    el.value = ''; msg.textContent = d ? `รหัสผิด ${S.st.lockFails} ครั้ง รอ ${d} วินาทีก่อนลองใหม่` : `รหัสไม่ถูกต้อง (ผิด ${S.st.lockFails} ครั้ง)`; },
  async exportJson() { if (await saveFile(`mylibrary-${today()}.json`, 'application/json', JSON.stringify(backupData()))) { S.st.lastBackupAt = new Date().toISOString(); await put('settings', S.st); toast('สำรองแล้ว'); } },
  async exportCsvI() { await saveFile(`items-${today()}.csv`, 'text/csv', csv([['ชื่อ', 'เจ้าของ', 'หมวด', 'อ้างอิง', 'ที่เก็บ', 'สถานะ', 'ซื้อจาก', 'ชื่อร้าน', 'วันที่ซื้อ', 'ราคา', 'ประกัน(ปี)', 'เริ่มประกัน', 'หมดประกัน', 'รุ่น/S-N', 'หมายเหตุ'],
    ...S.items.map(i => { const w = wOf(i); return [i.name, i.owner, i.category, i.ref || '', i.location, i.status, L.splitStore(i, S.st.sources).source, L.splitStore(i, S.st.sources).shop, i.date, i.price / 100, i.warrantyYears || '', w.start, w.end, i.serial, i.note]; })])); },
  async exportCsvP() { await saveFile(`travel-${today()}.csv`, 'text/csv', csv([['ขอบเขต', 'จังหวัด/ประเทศ', 'อำเภอ/เมือง', 'ประเภท', 'ชื่อ', 'วันเริ่ม/เช็คอิน', 'วันสิ้นสุด/เช็คเอาท์', 'คะแนน', 'ค่าใช้จ่าย', 'ใกล้ที่พัก', 'แท็ก', 'ลิงก์', 'หมายเหตุ'],
    ...S.places.map(p => [p.scope === 'abroad' ? 'ต่างประเทศ' : 'ในประเทศ', areaOf(p), p.district, p.type, p.name, p.date, p.dateEnd || '', p.rating || '', p.cost == null ? '' : p.cost / 100, S.places.find(x => x.id === p.nearId)?.name || '', (p.tags || []).join(' '), p.link, p.note])])); },
  async exportIcs() { const t = today(), ev = [];
    for (const i of S.items) { const w = wOf(i);
      if (w.end && w.end >= t) ev.push({ uid: 'w-' + i.id, date: w.end, title: `หมดประกัน: ${i.name}`, remindDays: S.st.warnDays, note: [i.owner, i.store].filter(Boolean).join(' · ') });
      if (i.expiry && i.expiry >= t) ev.push({ uid: 'x-' + i.id, date: i.expiry, title: `สินค้าหมดอายุ: ${i.name}`, remindDays: 7 }); }
    for (const e of S.expenses) { if (!(e.wyears > 0) || e.noRenew || e.renewed) continue; const w = L.expWarranty(e, t); if (w.end && w.end >= t) ev.push({ uid: 'e-' + e.id, date: w.end, title: `ต่อ: ${e.name || e.sub}`, remindDays: S.st.warnDays, note: [e.ref, e.owner].filter(Boolean).join(' · ') }); }
    if (!ev.length) return toast('ยังไม่มีวันครบกำหนดข้างหน้า'); await saveFile('mylibrary-due.ics', 'text/calendar', L.buildICS(ev)); },
  import: () => document.getElementById('imp').click(),
  impadd: () => document.getElementById('impadd').click(),
  async wipe() { if (!await ask('ลบข้อมูลทั้งหมดในเครื่อง? (สำรองไว้แล้วใช่ไหม)') || !await ask('ยืนยันอีกครั้ง: ลบทั้งหมดและกู้คืนไม่ได้')) return;
    for (const n of ['items', 'places', 'shopee', 'debts', 'expenses', 'trips', 'tcosts']) await clear(n); S.trips = []; S.tcosts = []; S.items = []; S.places = []; S.shopee = []; S.debts = []; S.expenses = []; S.cmp = []; render(); },
  async chkupd() {
    toast('กำลังตรวจสอบ…'); let remote = '';
    try { const r = await fetch('sw.js?c=' + Date.now(), { cache: 'reload' }); remote = ((await r.text()).match(/mymoney-([\d.]+)/) || [])[1] || ''; } catch {}
    if (!remote) return toast('ตรวจไม่ได้ ตอนนี้อาจออฟไลน์อยู่');
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
    for (let i = 0; i < 24 && !document.querySelector('.upd'); i++) await new Promise(r => setTimeout(r, 250));
    if (document.querySelector('.upd')) return toast(`มีเวอร์ชัน ${remote} พร้อมอัปเดต กดแบนเนอร์ด้านล่าง`);
    toast(remote !== L.APP_VERSION ? `เว็บเป็นเวอร์ชัน ${remote} แต่เครื่องนี้ ${L.APP_VERSION} — รอสักครู่แล้วกดตรวจอีกครั้ง` : `เป็นเวอร์ชันล่าสุดแล้ว (${L.APP_VERSION})`);
  },
  doupdate: async () => { if ((S.iform || S.pform || S.nf) && !await ask('มีรายการที่กรอกค้างอยู่ จะหายถ้าอัปเดตตอนนี้ อัปเดตเลยไหม?')) return; updating = true; waitingSW.postMessage('SKIP_WAITING'); },
};
const csv = rows => '\ufeff' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
const backupData = () => ({ app: 'mymoney', version: 6, exportedAt: new Date().toISOString(), settings: { ...S.st, pinHash: null }, items: S.items, places: S.places, shopee: S.shopee, debts: S.debts, expenses: S.expenses, trips: S.trips, tcosts: S.tcosts });
async function importBackup(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { return toast('ไฟล์ไม่ใช่ JSON'); }
  const err = L.validateBackup(d); if (err) return toast(err);       // ตรวจก่อนแตะข้อมูลเดิม
  if (!await ask(`นำเข้า ${d.items.length} ของใช้, ${(d.places || []).length} ท่องเที่ยว, ${(d.shopee || []).length} Shopee, ${(d.debts || []).length} หนี้, ${(d.expenses || []).length} ค่าใช้จ่าย, ${(d.trips || []).length} ทริป? ข้อมูลเดิมในเครื่องจะถูกแทนที่`)) return;
  const snap = {}; for (const s of STORES) snap[s] = await all(s);   // สแนปชอตไว้กู้คืนถ้าพัง
  if (S.items.length + S.places.length + S.shopee.length + S.debts.length + S.expenses.length + S.trips.length && !(await saveFile(`mylibrary-ก่อนนำเข้า-${today()}.json`, 'application/json', JSON.stringify(backupData()))) && !await ask('ยังไม่ได้บันทึกไฟล์สำรองของข้อมูลเดิม นำเข้าต่อเลยไหม?')) return;
  try { const pin = S.st.pinHash; for (const n of STORES) await clear(n);
    await put('settings', { ...L.DEFAULT_SETTINGS, ...d.settings, pinHash: pin, lockFails: 0, lockUntil: 0 });
    for (const [n, a] of [['items', d.items], ['places', d.places || []], ['shopee', d.shopee || []], ['debts', d.debts || []], ['expenses', d.expenses || []], ['trips', d.trips || []], ['tcosts', d.tcosts || []]]) for (const x of a) await put(n, x);
    await load(); S.locked = false; render(); toast('นำเข้าแล้ว');
  } catch { for (const s of STORES) { await clear(s); for (const x of snap[s]) await put(s, x); } await load(); S.locked = false; render(); toast('นำเข้าไม่สำเร็จ กู้ข้อมูลเดิมคืนแล้ว'); }
}
async function importAdd(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { return toast('ไฟล์ไม่ใช่ JSON'); }
  const err = L.validateBackup(d); if (err) return toast(err);
  const n = [(d.trips || []).length, (d.places || []).length, (d.tcosts || []).length];
  if (!n.some(Boolean)) return toast('ไฟล์นี้ไม่มีทริปหรือสถานที่ให้เพิ่ม');
  if (!await ask(`เพิ่ม ${n[0]} ทริป, ${n[1]} ที่พัก/สถานที่, ${n[2]} ค่าใช้จ่ายทริป? ข้อมูลเดิมไม่ถูกลบหรือทับ (ยกเว้นรายการที่ id เดียวกัน)`)) return;
  for (const [k, a] of [['trips', d.trips || []], ['places', d.places || []], ['tcosts', d.tcosts || []]]) for (const x of a) await put(k, x);
  S.trips = await all('trips'); S.places = await all('places'); S.tcosts = await all('tcosts'); render(); toast('เพิ่มแล้ว');
}
async function saveFile(name, type, text) { const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); return true; }

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) A[b.dataset.act]?.(b.dataset, b); });
// คำแนะนำจากชื่อที่เคยบันทึก: คำนวณสดตอนพิมพ์จากข้อมูลในหน้าจอ ไม่เก็บดัชนีเพิ่ม (กินหน่วยความจำ/พื้นที่เพิ่มเกือบศูนย์)
function sgList(kind, q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const m = new Map();
  for (const x of kind === 'ename' ? S.expenses : S.items) {
    const key = (kind === 'istore' ? L.splitStore(x, S.st.sources).shop : kind === 'ename' ? x.name || x.sub : x.name || '').trim(), lk = key.toLowerCase();
    if (!key || !lk.includes(q)) continue;
    const e = m.get(lk) || { text: key, n: 0, last: null }; e.n++;
    if (!e.last || (x.date || '') > (e.last.date || '')) { e.last = x; e.text = key; } m.set(lk, e);
  }
  const l = [...m.values()].sort((a, b) => b.text.toLowerCase().startsWith(q) - a.text.toLowerCase().startsWith(q) || b.n - a.n || (b.last.date || '').localeCompare(a.last.date || ''));
  return l.length === 1 && l[0].text.toLowerCase() === q ? [] : l.slice(0, 6);
}
function sgClose(t) { const a = t.closest('.two') || t, n = a.nextElementSibling; if (n?.classList.contains('sg')) n.remove(); }
function sgShow(t) {
  sgClose(t);
  const l = sgList(t.dataset.sg, t.value); if (!l.length) return;
  const sub = e => t.dataset.sg === 'istore' ? `${e.n} รายการ` : `${e.last.date ? L.dateTH(e.last.date) : ''} · ${L.baht(e.last.price ?? e.last.amount)}${t.dataset.sg === 'iname' && e.last.store ? ' · ' + e.last.store : ''}${e.n > 1 ? ` · ${e.n} ครั้ง` : ''}`;
  const anc = t.closest('.two') || t;
  anc.insertAdjacentHTML('afterend', `<div class="sg">${l.map(e => `<button type="button" data-sgv="${esc(e.text)}">${esc(e.text)}<small>${esc(sub(e))}</small></button>`).join('')}</div>`);
  anc.nextElementSibling._inp = t;
}
document.addEventListener('pointerdown', e => { const b = e.target.closest('.sg button'); if (!b) return; e.preventDefault(); const box = b.parentElement, inp = box._inp; if (!inp) return; inp.value = b.dataset.sgv; box.remove(); inp.focus(); });
document.addEventListener('focusout', e => { if (e.target.dataset?.sg) setTimeout(() => sgClose(e.target), 200); });
document.addEventListener('input', async e => { const t = e.target, id = t.id; if (t.dataset?.sg) sgShow(t);
  if (id === 'iq') { S.lim = {}; S.iq = t.value; document.getElementById('ilist').innerHTML = itemListHTML(); }
  else if (id === 'tq') { S.lim = {}; S.tq = t.value; document.getElementById('tres').innerHTML = tresHTML(); }
  else if (id === 'pq') { S.lim = {}; S.pq = t.value; document.getElementById('plist').innerHTML = provListHTML(); }
  else if (S.nf && t.closest('.sheet')) updateNPrev();
  else if (S.iform && t.closest('.sheet')) updateIPrev();
  else if (S.pform && t.closest('.sheet')) updatePPrev();
});
document.addEventListener('change', async e => { const t = e.target, f = t.dataset.f, k = t.dataset.set;
  if (f && f.startsWith('rf_')) { S.lim = {}; S.rcat = 'custom'; S.rf[f.slice(3)] = f === 'rf_y' ? +t.value : t.value; return render(); }
  if (f) { S.lim = {}; S[f] = f === 'pmin' || f === 'ryear' ? +t.value : t.value; return render(); }
  if (k) { let v = t.value; if (k === 'warnDays') v = Math.max(0, +v || 0); else if (k === 'shopeeDay') v = Math.min(28, Math.max(1, Math.round(+v) || 25)); else v = v.split(',').map(s => s.trim()).filter(Boolean);
    S.st[k] = v; await put('settings', S.st); toast('บันทึกการตั้งค่าแล้ว'); }
  if (t.id === 'p-prov' && S.pform) { syncP(); render(); }
  if ((t.id === 'i-source' || t.id === 'i-pay') && S.iform) { syncI(); render(); }
  if (t.id === 'imp' && t.files[0]) { await importBackup(t.files[0]); t.value = ''; }
  if (t.id === 'impadd' && t.files[0]) { await importAdd(t.files[0]); t.value = ''; }
  if (t.id === 'p-trip' && S.pform) { syncP(); const tr = tripOf(t.value); S.pform.tripId = t.value; if (tr) { if (!S.pform.pstatus) S.pform.pstatus = 'unpaid'; if (tr.scope === 'th') { S.pform.scope = 'th'; S.pform.province = S.pform.province || tr.area; } else { S.pform.scope = 'abroad'; S.pform.country = S.pform.country || tr.area; } } render(); return; }
});
document.addEventListener('visibilitychange', () => { syncI(); syncP(); syncN(); // เก็บร่างที่พิมพ์ค้างไว้ก่อนเสมอ แล้วค่อยล็อก (ร่างไม่หาย)
  const was = S.locked; if (document.hidden && S.st?.pinHash) { S.locked = true; S.pinForm = null; } // ล็อก+วาดหน้าล็อกทันทีที่ออกจากแอป (ภาพตัวอย่างในหน้าสลับแอปจะไม่เห็นข้อมูล)
  if (S.locked !== was) render(); });

document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pin') A.unlock(); if (e.key === 'Escape' && (S.iform || S.pform || S.tf || S.cf || S.nf || S.showCmp || S.pinForm)) A.closeform(); });
let updating = false, waitingSW = null;
function showUpdate(w) { waitingSW = w; if (document.querySelector('.upd')) return; const b = document.createElement('div'); b.className = 'upd';
  b.innerHTML = '<span>มีเวอร์ชันใหม่</span><button data-act="doupdate">อัปเดต</button>'; document.body.append(b); } // อยู่นอก render() ร่างที่พิมพ์ค้างจึงไม่ถูกรีเซ็ต
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const watch = w => w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w); });
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
  });
}
load().then(render);
