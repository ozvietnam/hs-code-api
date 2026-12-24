// lib/bieu-thue-enrich.js — moTaEn/dvtEn/canCu nguyên văn (#336)
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { enrichTax } = require('../lib/bieu-thue-enrich.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');

let pass = 0, fail = 0;
const check = (n, c, x = '') => { if (c) { pass++; console.log(`PASS ${n}`); } else { fail++; console.log(`FAIL ${n} ${x}`); } };

// 1. moTaEn đúng từng dòng (không dùng chung)
const e1 = enrichTax('68132010');
check('moTaEn có giá trị', !!e1?.moTaEn && e1.moTaEn.length > 5, JSON.stringify(e1?.moTaEn));
const e2 = enrichTax('68132090');
check('moTaEn khác nhau giữa 2 dòng cùng nhóm', e1?.moTaEn !== e2?.moTaEn, e1?.moTaEn + ' vs ' + e2?.moTaEn);

// 2. dvtEn
check('dvtEn có giá trị', !!e1?.dvtEn, String(e1?.dvtEn));

// 3. canCu nguyên văn
const cc = e1?.canCuChiTiet;
check('canCuChiTiet có mfn vanBan + hieuLuc', cc?.mfn?.vanBan && cc?.mfn?.hieuLuc, JSON.stringify(cc?.mfn));
check('canCuChiTiet có tt + vat + acfta', cc?.tt?.vanBan && cc?.vat?.vanBan && cc?.acfta?.vanBan);

// 4. API chain: buildTaxLookup có đầy đủ
const r = buildTaxLookup('68132010', {});
check('API: nameEn trong response (bỏ moTaEn trùng lặp)', !!r.nameEn && !('moTaEn' in r));
check('API: dvtEn trong response hợp lệ (không phải số thụt dòng Excel)', !!r.dvtEn && !/^\d+$/.test(String(r.dvtEn)), String(r.dvtEn));
check('API: canCuChiTiet trong response', !!r.canCuChiTiet?.mfn?.vanBan);

// 5. ACFTA eligible → mauCO = E
const rCN = buildTaxLookup('85044011', { origin: 'CN' });
check('ACFTA eligible → mauCO=E', rCN.acfta?.mauCO === 'E');

// 6. Mã không có trong bieu-chinh → null (không crash)
check('mã lạ → null an toàn', enrichTax('99999999') === null);

// 7. Ô ngày của biểu gốc là chuỗi chép nguyên văn từ tệp Excel của hải quan: quét MỌI ô ngày của căn cứ thuế trong cả tệp trích.
//    Ngày không có thật chỉ được là những lỗi gõ đã biết của nguồn (ghi ở đây kèm số dòng); bản trích mới có thêm lỗi thì đỏ.
const { laNgayHopLe, canCuDuaRa, docJsonlGz } = require('../lib/bieu-thue.js');
const { dataReadPath } = require('../lib/data-paths.js');
//    Quét MỌI bản trích có trong data/bieu-thue (bản mới thêm vào là được quét ngay, không cần sửa bài kiểm), và mọi khoá của ô căn cứ:
//    khoá ngoài ba khoá bộ trích đang sinh (vanBan, hieuLuc, ngayVanBan) thì đỏ, để người thêm khoá phải mở rộng luật canCuDuaRa.
const fsBt = require('node:fs'); const pathBt = require('node:path');
const LOI_GO_CUA_NGUON = { '2026.04.05': { '30/06/20025': 1561 } }; // ô "ngày hiệu lực" của căn cứ thuế GTGT
const KHOA_CAN_CU = new Set(['vanBan', 'hieuLuc', 'ngayVanBan']);
const gocBieu = pathBt.dirname(pathBt.dirname(dataReadPath('bieu-thue/2026.04.05/bieu-chinh.jsonl.gz')));
const cacBan = fsBt.readdirSync(gocBieu).filter((t) => fsBt.existsSync(pathBt.join(gocBieu, t, 'bieu-chinh.jsonl.gz'))).sort();
check('quét cả tệp: thấy bản trích 2026.04.05 mà lib/bieu-thue-enrich.js đang đọc', cacBan.includes('2026.04.05'), cacBan.join(','));
let dongBieu = null;
for (const ban of cacBan) {
  const dong = docJsonlGz(pathBt.join(gocBieu, ban, 'bieu-chinh.jsonl.gz'));
  if (ban === '2026.04.05') dongBieu = dong;
  let soONgay = 0; const ngaySai = {}; const khoaLa = new Set();
  for (const d of dong) for (const cc of Object.values(d.canCu || {})) {
    if (!cc || typeof cc !== 'object') continue;
    for (const k of Object.keys(cc)) if (!KHOA_CAN_CU.has(k)) khoaLa.add(k);
    for (const o of ['hieuLuc', 'ngayVanBan']) if (o in cc) { soONgay++; if (!laNgayHopLe(cc[o])) ngaySai[cc[o]] = (ngaySai[cc[o]] || 0) + 1; }
  }
  check(`quét bản ${ban}: có ô ngày để quét`, soONgay > 200000, String(soONgay));
  check(`quét bản ${ban}: ô căn cứ chỉ có ba khoá đã biết`, khoaLa.size === 0, [...khoaLa].join(','));
  check(`quét bản ${ban}: ngày không có thật chỉ gồm lỗi gõ đã biết của nguồn`, JSON.stringify(ngaySai) === JSON.stringify(LOI_GO_CUA_NGUON[ban] || {}), JSON.stringify(ngaySai).slice(0, 300));
}

// 8. Ngày không có thật không được ra ngoài: mọi mã 8 số, cả căn cứ từng mức lẫn danh sách FTA.
const NGAY_TRONG_CHU = /\d{1,2}\/\d{1,2}\/\d{3,}/g;
const { ftaChoXuatXu, mucFta, FTA_DEFS } = require('../lib/fta.js');
let maCoNgaySai = 0; let soMa = 0; let maFtaSai = 0;
for (const d of dongBieu) {
  if (String(d.ma).length !== 8) continue;
  soMa++;
  if ((JSON.stringify(enrichTax(d.ma)).match(NGAY_TRONG_CHU) || []).some((x) => !laNgayHopLe(x))) maCoNgaySai++;
  if ((JSON.stringify(ftaChoXuatXu(d.ma, 'CN') || null).match(NGAY_TRONG_CHU) || []).some((x) => !laNgayHopLe(x))) maFtaSai++;
}
check('đầu ra enrichTax: 0 mã mang ngày không có thật', soMa > 11000 && maCoNgaySai === 0, `${maCoNgaySai}/${soMa}`);
check('đầu ra ftaChoXuatXu: 0 mã mang ngày không có thật', maFtaSai === 0, `${maFtaSai}/${soMa}`);
const e87 = enrichTax('87021010')?.canCuChiTiet;
check('87021010: căn cứ GTGT còn số văn bản, không còn ngày gõ sai', e87?.vat?.vanBan === '174/2025/NĐ-CP - PL2' && !('hieuLuc' in e87.vat), JSON.stringify(e87?.vat));
check('87021010: ngày có thật của mức khác vẫn giữ', e87?.mfn?.hieuLuc === '15/07/2023' && e87?.acfta?.hieuLuc === '30/12/2022', JSON.stringify(e87));
check('87021010: phản hồi tra thuế (đủ và gọn) không còn chuỗi 20025', !JSON.stringify(buildTaxLookup('87021010', {})).includes('20025') && !JSON.stringify(buildTaxLookup('87021010', { gon: true })).includes('20025'));

// 9. Luật ngày hợp lệ: đúng dạng dd/mm/yyyy, có thật trên lịch, năm trong khoảng hợp lý.
for (const [s, mong] of [['30/06/2025', true], ['1/7/2025', true], ['29/02/2024', true], ['29/02/2025', false], ['31/04/2025', false], ['00/01/2025', false], ['15/13/2025', false],
  ['30/06/20025', false], ['30/06/205', false], ['30/06/1989', false], ['30/06/2205', false], ['2025-07-01', false], ['', false], [null, false], [undefined, false], [45838, false],
  [' 30/06/2025 ', true], ['01/01/1995', true], [`31/12/${new Date().getUTCFullYear() + 1}`, true], ['30-06-2025', false], ['30.06.2025', false], ['x30/06/2025', false], ['30/06/2025x', false], [['30/06/2025'], false]]) {
  check(`laNgayHopLe(${JSON.stringify(s)}) = ${mong}`, laNgayHopLe(s) === mong);
}
const ccThu = { vanBan: '174/2025/NĐ-CP', hieuLuc: '30/06/20025', ngayVanBan: '30/06/2025', khac: 'x' };
check('canCuDuaRa: bỏ đúng ô ngày sai, giữ các ô khác, không sửa bản gốc', JSON.stringify(canCuDuaRa(ccThu)) === '{"vanBan":"174/2025/NĐ-CP","ngayVanBan":"30/06/2025","khac":"x"}' && ccThu.hieuLuc === '30/06/20025' && canCuDuaRa(null) === null && canCuDuaRa('26/2023/NĐ-CP') === '26/2023/NĐ-CP');
check('canCuDuaRa: ô ngayVanBan sai cũng bỏ', JSON.stringify(canCuDuaRa({ vanBan: 'x', ngayVanBan: '31/02/2025' })) === '{"vanBan":"x"}');
const [khoaFta, dnFta] = Object.entries(FTA_DEFS)[0];
const mucSai = mucFta(khoaFta, dnFta, '0', { vanBan: '118/2022/NĐ-CP', hieuLuc: '30/06/20025' }, 'CN');
const mucDung = mucFta(khoaFta, dnFta, '0', { vanBan: '118/2022/NĐ-CP', hieuLuc: '30/12/2022' }, 'CN');
// Mọi nhánh trả về của mucFta đều đi qua luật ngày: nhánh không có ưu đãi ("*") và nhánh nước không phải thành viên.
const ccSaiFta = { vanBan: '118/2022/NĐ-CP', hieuLuc: '30/06/20025' };
const mucSao = mucFta(khoaFta, dnFta, '*', ccSaiFta, 'CN');
const mucNgoai = mucFta(khoaFta, dnFta, '0', ccSaiFta, 'ZZ');
check('mucFta: nhánh "*" và nhánh nước ngoài hiệp định cũng bỏ ngày gõ sai', [mucSao, mucNgoai].every((m) => m && m.eligible === false && JSON.stringify(m.canCu) === '{"vanBan":"118/2022/NĐ-CP"}'), `${JSON.stringify(mucSao)} ${JSON.stringify(mucNgoai)}`.slice(0, 300));
check('mucFta: căn cứ có ngày gõ sai thì chỉ còn số văn bản; ngày có thật thì giữ', JSON.stringify(mucSai?.canCu) === '{"vanBan":"118/2022/NĐ-CP"}' && mucDung?.canCu?.hieuLuc === '30/12/2022', `${JSON.stringify(mucSai?.canCu)} ${JSON.stringify(mucDung?.canCu)}`);
const t0 = Date.now(); laNgayHopLe('1/'.repeat(40000)); laNgayHopLe('9'.repeat(40000)); laNgayHopLe(' '.repeat(40000) + '1/1/2025');
check('laNgayHopLe trên chuỗi 40.000 ký tự lặp: dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
