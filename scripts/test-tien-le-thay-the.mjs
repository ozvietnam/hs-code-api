// Test lib/tien-le-thay-the.js — TB-TCHQ đã bị Hải quan sửa đổi, thay thế không được trích lúc chạy (07/11/2026).
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const T = require('../lib/tien-le-thay-the.js');
let pass = 0; let fail = 0;
const check = (ten, ok, them) => { if (ok) pass++; else { fail++; console.log('✗', ten, them === undefined ? '' : JSON.stringify(them).slice(0, 300)); } };

const prec = JSON.parse(fs.readFileSync(new URL('../data/precedents.json', import.meta.url), 'utf8'));
const doc = (f) => fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8');
const S = require('../lib/so-tay');
const ds = T.danhSach();
const theoKhoa = new Map(ds.map((m) => [m.khoa, m]));

// 1. Danh sách lấy từ kho luật: mỗi cặp đủ số hiệu, ngày, câu trích, địa chỉ
check('1a mỗi thông báo cũ một mục', ds.length >= 25 && theoKhoa.size === ds.length, ds.length);
for (const m of ds) {
  check(`1b ${m.khoa} đủ số, ngày, mã mới, địa chỉ`, [m.cu.ngay, m.moi.ngay].every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x || '')) && m.moi.soHieu && /^\d{8}$/.test(m.moi.ma || '') && /^https?:\/\//.test(m.canCu.url || ''), m);
  check(`1c ${m.khoa} thông báo mới ban hành sau`, m.moi.ngay > m.cu.ngay, m);
  check(`1d ${m.khoa} câu trích nhắc số hiệu thông báo cũ`, S.squash(m.canCu.trich).includes(S.squash(m.cu.soHieu.split('/')[0])), m.canCu);
  // Mọi cặp hiện có đều thay trọn thông báo cũ. Câu trích chỉ thay một mục, một mặt hàng thì phải có người đọc trước khi cho bỏ cả thông báo.
  check(`1e ${m.khoa} câu trích không giới hạn thay một phần`, !/thay thế[^.;]*(?:một phần|mục \d|mặt hàng|dòng hàng|khoản \d)/iu.test(m.canCu.trich), m.canCu.trich);
}

// 2. Khớp theo số hiệu VÀ năm (số hiệu lặp lại mỗi năm)
check('2a 293/TB-TCHQ 18/01/2018 bị thay', !!T.thayTheCua({ tbTchqNumber: '293/TB-TCHQ', issuedDate: '2018-01-18' }, ds));
check('2b 6449/TB-TCHQ ngày 23/12/2024 (thông báo khác) KHÔNG bị bỏ', !T.thayTheCua({ tbTchqNumber: '6449/TB-TCHQ', issuedDate: '2024-12-23' }, ds));
check('2c thiếu cả ngày lẫn năm ⇒ không khớp (giữ lại); chỉ có năm thì khớp theo năm', !T.thayTheCua({ tbTchqNumber: '293/TB-TCHQ' }, ds) && !!T.thayTheCua({ tbTchqNumber: '293/TB-TCHQ', year: 2018 }, ds) && !T.thayTheCua({ tbTchqNumber: '293/TB-TCHQ', year: 2019 }, ds));
check('2d số hiệu có khoảng trắng vẫn khớp', !!T.thayTheCua({ tbTchqNumber: '3675/TB-TC H Q', issuedDate: '2019-06-05' }, ds));
check('2e cùng số khác cơ quan ban hành là thông báo khác', !T.thayTheCua({ tbTchqNumber: '293/TB-CHQ', year: 2018 }, ds));

// 3. Lọc kho
const { data, boRa } = T.locHieuLuc(prec, ds);
check('3a có bản ghi bị bỏ', boRa.length >= ds.length, boRa.length);
check('3b 3004.20.91 không còn 293/TB-TCHQ', !(data['30042091'] || []).some((r) => r.tbTchqNumber === '293/TB-TCHQ'));
check('3c 3004.20.71 vẫn còn 2719/TB-TCHQ (TB thay thế)', (data['30042071'] || []).some((r) => r.tbTchqNumber === '2719/TB-TCHQ'));
check('3d 1901.10.20 giữ 6448, 6449/TB-TCHQ năm 2024', (data['19011020'] || []).filter((r) => /^644[89]\//.test(r.tbTchqNumber)).length === (prec['19011020'] || []).filter((r) => /^644[89]\//.test(r.tbTchqNumber)).length);
check('3e không đổi đối tượng gốc', (prec['30042091'] || []).some((r) => r.tbTchqNumber === '293/TB-TCHQ'));
const tong = (o) => Object.values(o).reduce((s, l) => s + (Array.isArray(l) ? l.length : 0), 0);
check('3f tổng = gốc − bỏ ra', tong(data) === tong(prec) - boRa.length, [tong(data), tong(prec), boRa.length]);
process.env.HS_LOC_TB_THAY_THE = 'false';
check('3g tắt khẩn cấp ⇒ không lọc', T.locHieuLuc(prec, ds).boRa.length === 0);
delete process.env.HS_LOC_TB_THAY_THE;

// Cổng (#3342): thông báo nào kho ghi đã bị thay, ở bất cứ chỗ nào, thì không còn sau locHieuLuc. Tự dò từ dữ liệu, không hỏi lại danhSach().
const RE_CAU_THAY = /thay\s+thế[^.;]{0,140}?(?<!\d)(\d{1,5})\s*\/\s*(TB\s*-\s*T?\s*C\s*H\s*Q)[^.;]{0,20}?ngày\s*\d{1,2}\s*[/-]\s*\d{1,2}\s*[/-]\s*(\d{4})/giu;
const khoTb = doc('luat-goc/thong-bao.jsonl').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const soPlhq = JSON.parse(doc('plhq-registry.json')).documents;
function daGhiBiThay({ nut = khoTb, kho = prec, plhq = soPlhq } = {}) {
  const ra = new Set();
  for (const t of nut) {
    if (t.biThay?.length) ra.add(T.khoaTb(t.so, t.nam));
    for (const c of t.thayThe || []) ra.add(T.khoaTb(c.slice(0, -5), c.slice(-4)));
  }
  const chu = [...nut.flatMap((t) => [t.nguyenVan, t.ketLuan]), ...Object.values(kho).flatMap((l) => (Array.isArray(l) ? l.flatMap((r) => [r.productName, r.technicalSpec, r.reasonVi]) : []))];
  for (const c of chu) for (const m of String(c || '').matchAll(RE_CAU_THAY)) ra.add(T.khoaTb(`${m[1]}/${m[2]}`, m[3]));
  for (const d of plhq) { const m = /^(\d+\/TB-T?CHQ)\/(\d{4})$/.exec(d.soHieu); if (m && d.quanHeNguoc?.bi_thay_the_boi?.length) ra.add(T.khoaTb(m[1], m[2])); }
  return ra;
}
const conLai = (kho, ghi) => Object.entries(kho).flatMap(([ma, l]) => (Array.isArray(l) ? l.filter((r) => ghi.has(T.khoaTb(r.tbTchqNumber, r.issuedDate || r.year))).map((r) => `${ma} ${r.tbTchqNumber}`) : []));
const ghi = daGhiBiThay();
check(`5a ${ghi.size} thông báo kho ghi đã bị thay: không cái nào còn sau locHieuLuc`, ghi.size >= 25 && conLai(data, ghi).length === 0, conLai(data, ghi));
check('5b danhSach() có đủ mọi thông báo đó', [...ghi].every((k) => theoKhoa.has(k)), [...ghi].filter((k) => !theoKhoa.has(k)));
check('5c 1900/TB-TCHQ (2020, ống địa kỹ thuật) không còn làm tiền lệ 5407.20.00; 1900/TB-TCHQ (2018) còn nguyên', !(data['54072000'] || []).some((r) => r.tbTchqNumber === '1900/TB-TCHQ') && (data['22029950'] || []).some((r) => r.tbTchqNumber === '1900/TB-TCHQ'));
const cu5 = { tbTchqNumber: '5/TB-TCHQ', issuedDate: '2030-01-02', productName: 'x', outcome: '54072000' }; const kho5 = { 54072000: [cu5] };
check('5d ca ngược: câu thay thế chỉ nằm trong chữ thông báo, hay chỉ ở sổ văn bản, mà bộ lọc chưa biết thì cổng thấy', [
  { nut: [{ nguyenVan: 'Thông báo này thay thế Thông báo số 5/TB-TCHQ ngày 02/01/2030', so: '9/TB-TCHQ', nam: 2031 }] }, { nut: [{ so: '9/TB-TCHQ', nam: 2031, thayThe: ['5/TB-TCHQ/2030'] }] }, { plhq: [{ soHieu: '5/TB-TCHQ/2030', quanHeNguoc: { bi_thay_the_boi: [{ tu: '9/TB-TCHQ/2031' }] } }] },
].every((x) => conLai(T.locHieuLuc(kho5, ds).data, daGhiBiThay({ nut: [], kho: {}, plhq: [], ...x })).length === 1));
// Bộ sinh kho luật (scripts/luat-goc/thong-bao.mjs) giữ hai danh sách câu thay thế; cặp nào có ít nhất một thông báo trong kho thì kho phải ghi.
const [{ THAY_THE }, { THAY_THE_TAY }] = await Promise.all([import('./luat-goc/thong-bao-du-lieu-bang-chung.mjs'), import('./luat-goc/thong-bao-doc.mjs')]);
const coNut = new Set(khoTb.map((t) => T.khoaTb(t.so, t.nam)));
const thieu = [...THAY_THE, ...THAY_THE_TAY].filter((m) => (coNut.has(T.khoaTb(m.cu, m.ngayCu)) || coNut.has(T.khoaTb(m.moi, m.ngayMoi))) && theoKhoa.get(T.khoaTb(m.cu, m.ngayCu))?.moi.soHieu !== m.moi);
check('5e kho luật ghi đủ các cặp của bộ sinh', thieu.length === 0, thieu);

// 4. Bộ nạp lúc chạy dùng kho đã lọc
const D = require('../lib/data.js');
check('4a lib/data precedentsData đã lọc', !(D.precedentsData['30042091'] || []).some((r) => r.tbTchqNumber === '293/TB-TCHQ'));
check('4b lib/data báo danh sách bị bỏ', Array.isArray(D.precedentsBiThayThe) && D.precedentsBiThayThe.length === boRa.length);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
