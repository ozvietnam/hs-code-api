import './test-isolate-data.mjs';
// Bộ lọc phán quyết EBTI: đọc CSV RFC 4180, giữ bản tiếng Anh, bỏ tên và địa chỉ cơ quan cấp, suy phiên bản HS.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { docCsv, trongNhuTiengAnh, phienBanHs, chuanHoaPhanQuyet, locThuMuc, ghiRa } from './phan-quyet/ebti-loc.mjs';

let dat = 0; let truot = 0;
function ca(ten, fn) { try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const COT = '"BTI_REFERENCE","ISSUING_COUNTRY","START_DATE_OF_VALIDITY","END_DATE_OF_VALIDITY","NOMENCLATURE_CODE","CLASSIFICATION_JUSTIFICATION","STATUS","INVALIDATION_REASON","INVALIDATION_JUSTIFICATION","LANGUAGE","PLACE_OF_ISSUE","DATE_OF _ISSUE","NAME_AND_ADDRESS","DESCRIPTION_OF_GOODS","KEYWORDS"';
const dong = (o) => [o.so, 'GB', o.tu || '17/12/2008', '04/03/2009', o.cn || '8528599020', o.ly || 'GIR 1 and 6', o.st || 'INVALID', '', '', o.lang || 'EN', 'LONDON', '17/12/2008', 'HM Revenue, 1 Street, London', o.mo, o.kw || 'MONITORS,LCD'].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',');

ca('CSV: trường có xuống dòng và dấu nháy kép', () => {
  const ds = [...docCsv('\ufeff"a","b"\n"x ""y""\nz",2\n')];
  can(ds.length === 2 && ds[1][0] === 'x "y"\nz' && ds[1][1] === '2', JSON.stringify(ds));
});
ca('nhận tiếng Anh, chặn văn bản tiếng khác gắn nhãn en', () => {
  can(trongNhuTiengAnh('A portable DVD player with a colour LCD screen for use in the car and of the type used in vehicles'), 'tiếng Anh');
  can(!trongNhuTiengAnh('Ett bärbart system som består av en skärm och en spelare för användning i bilar och fordon'), 'tiếng Thuỵ Điển');
});
ca('phiên bản HS theo ngày hiệu lực', () => {
  can(phienBanHs('31/12/2006') === 'HS2002' && phienBanHs('01/01/2007') === 'HS2007' && phienBanHs('15/06/2016') === 'HS2012' && phienBanHs('01/01/2022') === 'HS2022', 'ranh giới');
  can(phienBanHs('xx') === null, 'ngày hỏng');
});
ca('chuẩn hoá: bỏ tên và địa chỉ cơ quan cấp, giữ mô tả, mã, lý do, từ khoá', () => {
  const cot = [...docCsv(COT + '\n')][0];
  const r = Object.fromEntries(cot.map((k, i) => [k, [...docCsv(dong({ so: 'GB1', mo: 'PORTABLE DVD PLAYER WITH A COLOUR LCD MONITOR, CAPABLE OF IN CAR USE AND OPERATES ON A DC VOLTAGE OF 12V' }) + '\n')][0][i]]));
  const x = chuanHoaPhanQuyet(r);
  can(x && x.so === 'GB1' && x.hs6 === '852859' && x.cn === '8528599020' && x.hsBan === 'HS2007' && x.tu === '2008-12-17', JSON.stringify(x));
  can(!JSON.stringify(x).includes('Street') && !JSON.stringify(x).includes('LONDON'), 'không được giữ địa chỉ / nơi cấp');
  can(x.tuKhoa.length === 2 && x.tuKhoa[1] === 'LCD', JSON.stringify(x.tuKhoa));
});
ca('ca ngược: dòng tiếng Đức và dòng mã thiếu bị loại', () => {
  const cot = [...docCsv(COT + '\n')][0];
  const mk = (o) => Object.fromEntries(cot.map((k, i) => [k, [...docCsv(dong(o) + '\n')][0][i]]));
  can(chuanHoaPhanQuyet(mk({ so: 'DE1', lang: 'DE', mo: 'Ein tragbarer Spieler' })) === null, 'de');
  can(chuanHoaPhanQuyet(mk({ so: 'GB2', cn: '85**', mo: 'A player of the kind used in a car and for the home' })) === null, 'mã thiếu');
});
ca('lọc thư mục, gom theo chương, giữ bản sau cùng khi trùng số, thống kê đúng', () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'ebti-'));
  const moA = 'A portable DVD player with a colour LCD screen for use in the car';
  fs.writeFileSync(path.join(tam, 'EBTI_2008.csv'), [COT, dong({ so: 'GB1', mo: moA }), dong({ so: 'DE9', lang: 'DE', mo: 'Ein Spieler' })].join('\n') + '\n');
  fs.writeFileSync(path.join(tam, 'EBTI_2009.csv'), [COT, dong({ so: 'GB1', mo: moA + ' (amended)' }), dong({ so: 'GB3', cn: '6402999800', tu: '01/02/2023', st: 'VALID', mo: 'A shoe with an outer sole and uppers of rubber or plastics, for sports and for the beach' })].join('\n') + '\n');
  const { banGhi, thongKe } = locThuMuc(tam);
  can(thongKe.dongVao === 4 && thongKe.dongEn === 3 && thongKe.giu === 2, JSON.stringify(thongKe));
  const ra = path.join(tam, 'ra');
  const tk = ghiRa(banGhi, thongKe, ra);
  can(tk.chuong['85'] === 1 && tk.chuong['64'] === 1 && tk.conHieuLuc === 1 && tk.hsBan.HS2022 === 1, JSON.stringify(tk));
  const d85 = zlib.gunzipSync(fs.readFileSync(path.join(ra, '85.jsonl.gz'))).toString().trim().split('\n').map((l) => JSON.parse(l));
  can(d85.length === 1 && d85[0].moTa.endsWith('(amended)'), JSON.stringify(d85));
  const lan2 = path.join(tam, 'ra2'); ghiRa(banGhi, thongKe, lan2);
  can(Buffer.compare(fs.readFileSync(path.join(ra, '85.jsonl.gz')), fs.readFileSync(path.join(lan2, '85.jsonl.gz'))) === 0, 'tệp nén phải tất định');
  fs.rmSync(tam, { recursive: true, force: true });
});
ca('dữ liệu đã commit: đủ chương, không có thư điện tử, mỗi dòng có hs6 6 số', () => {
  const thu = path.join(process.cwd(), 'data', 'phan-quyet', 'ebti-en');
  const tk = JSON.parse(fs.readFileSync(path.join(thu, 'thong-ke.json'), 'utf8'));
  let n = 0;
  for (const [c, so] of Object.entries(tk.chuong)) {
    const ds = zlib.gunzipSync(fs.readFileSync(path.join(thu, `${c}.jsonl.gz`))).toString().trim().split('\n');
    can(ds.length === so, `chương ${c}: ${ds.length} khác ${so}`);
    for (const l of ds) { const x = JSON.parse(l); can(/^\d{6}$/.test(x.hs6) && x.hs6.startsWith(c), l.slice(0, 80)); can(!/[\w.-]+@[\w-]+\.[a-z]{2,}/i.test(l), `có thư điện tử: ${x.so}`); n += 1; }
  }
  can(n === tk.giu, `${n} khác ${tk.giu}`);
});
console.log(`test-ebti-loc: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
