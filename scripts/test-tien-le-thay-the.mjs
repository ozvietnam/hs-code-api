// Test lib/tien-le-thay-the.js — TB-TCHQ đã bị Hải quan sửa đổi, thay thế không được trích lúc chạy (07/11/2026).
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const T = require('../lib/tien-le-thay-the.js');
const { dataPath } = require('../lib/data-paths.js');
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
}
check('1e địa chỉ căn cứ là nơi chép câu trích (4967/TB-TCHQ: cổng Hải quan)', /^https:\/\/www\.customs\.gov\.vn\//.test(theoKhoa.get('4967/TB-TCHQ|2024').canCu.url));
{
  // 1f. Kho luật hỏng hoặc rỗng: danh sách rỗng nhưng phải ghi log, không im lặng.
  const tep = dataPath('luat-goc', 'thong-bao.jsonl'); const goc = console.error; const log = [];
  fs.mkdirSync(path.dirname(tep), { recursive: true });
  console.error = (...a) => log.push(a.join(' '));
  try { for (const chu of ['', '{"biThay":[{hỏng']) { fs.writeFileSync(tep, chu); T.reset(); check(`1f kho luật ${chu ? 'hỏng' : 'rỗng'} ⇒ danh sách rỗng`, T.danhSach().length === 0); } } finally { console.error = goc; fs.rmSync(tep); T.reset(); }
  check('1f mỗi lần hỏng có đúng một dòng log lỗi', log.length === 2 && log.every((l) => /tien-le-thay-the: .*KHÔNG bị lọc/.test(l)), log);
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

// Bỏ thông báo cũ thì khách không được mất lối tới thông báo mới.
{
  process.env.HS_PUBLIC_READ = 'true';
  const PS = require('../lib/precedent-search.js'); const { timTruoc } = require('../lib/tim-truoc.js'); const dataset = require('../api/dataset.js');
  const goi = async (query) => { let b = null; const res = { setHeader() { return this; }, getHeader() {}, removeHeader() {}, status() { return this; }, json(x) { b = x; return this; }, end() { return this; } }; await dataset({ method: 'GET', url: '/api/precedents', query: { resource: 'precedents', ...query }, headers: {}, socket: {} }, res); return b; };
  const boThay = D.precedentsBiThayThe.filter((b) => b.thayBoi);
  const matHet = Object.keys(prec).filter((ma) => Array.isArray(prec[ma]) && !data[ma] && boThay.some((b) => b.ma === ma));
  const thieuBao = []; for (const ma of matHet) { const b = await goi({ hs: ma }); if (!b.tienLeBiThayThe?.length || !b.canhBaoThayTheVi) thieuBao.push(ma); }
  check(`6a mã nào mất hết tiền lệ vì lọc thì /api/precedents?hs= có lời báo (${matHet.join(', ')})`, matHet.includes('68109110') && thieuBao.length === 0, thieuBao);
  // Tên người khai đặt: vế đứng trước phần cơ quan mô tả hàng, trước tên nhà sản xuất và trước chữ "mới 100".
  const tenKhaiBao = (ten) => String(ten || '').split(/ — | - | \| |,?\s+(?:nhà sản xuất|(?:hàng\s+)?mới 100)/iu)[0].trim();
  // Kho chép lời mô tả của cơ quan vào ô tên ở ba bản ghi này; đó không phải tên người khai dùng để tìm.
  const LA_MO_TA = /^(?:- Thành phần, cấu tạo|Sản phẩm không dệt, thành phần|Thép hợp kim, trong đó Bo)/;
  const capTen = [...new Map(boThay.filter((b) => (data[b.maMoi] || []).some((r) => T.khoaTb(r.tbTchqNumber, r.issuedDate || r.year) === T.khoaTb(b.thayBoi, b.ngayMoi))).map((b) => ({ ...b, ten: tenKhaiBao(b.ten) })).filter((b) => !LA_MO_TA.test(b.ten)).map((b) => [`${b.soHieu} ${b.ten}`, b])).values()];
  const khongRaApi = []; const khongRaKhoi = [];
  for (const b of capTen) {
    const kq = await goi({ q: b.ten });
    if (!kq.found || !kq.matches.some((m) => m.precedent.tbTchqNumber === b.thayBoi && m.finalHsCode === b.maMoi)) khongRaApi.push(`${b.soHieu} ${b.ten.slice(0, 40)}`);
    // Khối chỉ nêu một thông báo mỗi nhóm; hàng có nhiều thông báo cùng tên thì có thể nêu bản khác, nhưng phải cùng mã với bản mới.
    const { khoi } = await timTruoc({ tenHang: b.ten }); const dong = khoi.split('\n').filter((l) => /^ +• \d+\/TB-/.test(l));
    if (!dong.some((l) => l.includes(`${b.thayBoi} → ${b.maMoi}`)) && !dong.some((l) => l.includes(`→ ${b.maMoi} `))) khongRaKhoi.push(`${b.soHieu} ${b.ten.slice(0, 40)}`);
  }
  check(`6b ${capTen.length} tên khai báo của bản cũ: /api/precedents?q= ra bản mới`, capTen.length >= 20 && new Set(capTen.map((b) => b.soHieu)).size === 17 && khongRaApi.length === 0, khongRaApi);
  check('6c khối timTruoc nêu bản mới, hoặc thông báo khác cùng mã với bản mới', khongRaKhoi.length === 0, khongRaKhoi);
  const nhom = (await timTruoc({ tenHang: 'ageLOC TRME' })).tomTat.nhom;
  check('6d "ageLOC TRME": nhóm 2106 vẫn trong hai nhóm đầu', nhom.indexOf('2106') >= 0 && nhom.indexOf('2106') < 2, nhom);
  // Ba bản mới từng bị kho chép cụt tên. Tên hiển thị phải là chữ của chính thông báo đó (moTaKhaiBao trong kho luật), không mượn chữ của thông báo cũ.
  const kho = fs.readFileSync(new URL('../data/luat-goc/thong-bao.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const gon = (c) => String(c).replace(/Mục \d+: |\s+/g, (m) => (/\S/.test(m) ? '' : ' '));
  const TEN_CUA_NO = [
    ['638/TB-TCHQ', 'tb:638-2025:', '21069099', ['Thực phẩm bổ sung ageLOC TRME protein đậu phân lập maltodextrin bột protein gạo', 'ageLOC TRME Greenshake protein đậu phân lập']],
    ['657/TB-TCHQ', 'tb:657-2022:', '59119090', ['Ống địa kỹ thuật làm bằng vải mã hàng HG120/120NW được may từ sản phẩm dệt gồm 02 lớp', 'Ống địa kỹ thuật HG120/120NW dạng ống may từ sản phẩm dệt']],
    ['1133/TB-TCHQ', 'tb:1133-2022:', '72287010', ['Thép hình chữ H cán nóng, hợp kim có chứa nguyên tố Boron, chiều dài 6000mm', 'Thép hình chữ H cán nóng, Bo là nguyên tố duy nhất quyết định yếu tố thép hợp kim']],
  ];
  for (const [so, id, ma, cau] of TEN_CUA_NO) {
    const khai = gon(kho.find((t) => t.id.startsWith(id)).moTaKhaiBao); const ban = (D.precedentsData[ma] || []).filter((r) => r.tbTchqNumber === so);
    const ten = ban.map((r) => r.productName.split(' - ')[0]).filter((t) => khai.includes(t));
    check(`6e ${so}: có bản ghi mang trọn tên khai báo của chính thông báo`, ten.length === 1 && ten[0].length > 60, ban.map((r) => r.productName.slice(0, 90)));
    for (const c of cau) {
      const kq = PS.searchPrecedents(c); const cho = kq.findIndex((x) => x.precedent.tbTchqNumber === so); const khacMa = kq.findIndex((x) => x.finalHsCode !== ma);
      check(`6f "${c.slice(0, 60)}": ${so} đứng trên mọi thông báo khác mã, ra không quá số bản ghi trong kho`, cho >= 0 && (khacMa < 0 || cho < khacMa) && kq.filter((x) => x.precedent.tbTchqNumber === so).length <= ban.length, kq.map((x) => `${x.precedent.tbTchqNumber} ${x.finalHsCode} ${x.similarity.toFixed(2)}`));
    }
  }
  const ten1133 = D.precedentsData['72287010'].filter((r) => r.tbTchqNumber === '1133/TB-TCHQ').map((r) => r.productName).join(' ');
  check('6e 1133/TB-TCHQ ghi quy cách của chính nó (120 x 64), không ghi của 1629/TB-TCHQ (126 x 64)', ten1133.includes('120 x 64') && !ten1133.includes('126 x 64'), ten1133.slice(0, 400));
  const boiTen = (c) => PS.applyPrecedentBoost([{ hsCode: '19019031', score: 0.6 }, { hsCode: '21069099', score: 0.6 }], c).suggestions.map((x) => x.hsCode);
  check('6g ageLOC TRME kèm thành phần: đẩy hạng về mã của bản mới, không về 1901', boiTen(TEN_CUA_NO[0][3][0])[0] === '21069099', boiTen(TEN_CUA_NO[0][3][0]));
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
