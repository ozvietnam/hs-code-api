import './test-isolate-data.mjs';
/**
 * scripts/test-kho-tep.mjs — #3122: một chỗ đọc tệp dữ liệu cho não (lib/kho-tep.js) và chính sách nạp trước của Cửa Cloudflare
 * (lib/cloudflare/kho-tep-cf.js). Mặc định trùng fs; cắm nguồn thì module não đọc từ nguồn; theo dõi thấy đúng khoá logic.
 * Tất định, 0 LLM, 0 mạng, không ghi data/.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(GOC, 'data');
const kt = require('../lib/kho-tep.js');
const cf = require('../lib/cloudflare/kho-tep-cf.js');

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) { passed += 1; console.log(`PASS ${ten}`); } else { failed += 1; console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`); }
}
const nemLoi = (fn) => { try { fn(); return null; } catch (e) { return e; } };

// 1. Mặc định trùng fs.
const relSt = 'so-tay/8504.json';
const absSt = path.join(DATA, relSt);
check('1a. docTep mặc định trả đúng nội dung đĩa', kt.docTep(relSt, absSt) === fs.readFileSync(absSt, 'utf8'));
check('1b. coTep / lietKe mặc định như fs', kt.coTep(relSt, absSt) === true && kt.coTep('so-tay/0000.json', path.join(DATA, 'so-tay/0000.json')) === false
  && JSON.stringify(kt.lietKe('so-tay', path.join(DATA, 'so-tay'))) === JSON.stringify(fs.readdirSync(path.join(DATA, 'so-tay'))));
const eThieu = nemLoi(() => kt.docTep('so-tay/0000.json', path.join(DATA, 'so-tay/0000.json')));
check('1c. tệp thiếu ném ENOENT như fs', eThieu && eThieu.code === 'ENOENT');

// 2. Theo dõi: thấy khoá logic, byte, cờ toàn cục, lần tra thiếu; hàm theo dõi lỗi không làm hỏng lần đọc.
const thay = [];
kt.datTheoDoiTep((e) => thay.push(e));
try {
  kt.docTep(relSt, absSt);
  kt.docTep('luat-goc/bieu.jsonl', path.join(DATA, 'luat-goc/bieu.jsonl'), { toanCuc: true });
  nemLoi(() => kt.docTep('so-tay/0000.json', path.join(DATA, 'so-tay/0000.json')));
  kt.docTep(null, absSt);
} finally {
  kt.datTheoDoiTep(null);
}
check('2a. theo dõi ghi khoá, byte, cờ toàn cục, lần thiếu; khoá rỗng không ghi',
  thay.length === 3 && thay[0].rel === relSt && thay[0].kieu === 'doc' && thay[0].byte === Buffer.byteLength(fs.readFileSync(absSt, 'utf8'))
  && thay[1].toanCuc === true && thay[2].kieu === 'thieu' && thay[2].rel === 'so-tay/0000.json', JSON.stringify(thay.map((x) => [x.rel, x.kieu, x.toanCuc])));
kt.datTheoDoiTep(() => { throw new Error('hong'); });
try {
  check('2b. hàm theo dõi ném lỗi không làm hỏng lần đọc', kt.docTep(relSt, absSt).length > 0);
} finally {
  kt.datTheoDoiTep(null);
}

// 3. Cắm nguồn: chuỗi thì dùng, null thì thiếu, undefined thì rơi về đĩa; khoá rỗng đi thẳng đĩa.
kt.datNguonTep({
  doc: (rel) => (rel === 'gia/a.json' ? '{"x":1}' : rel === 'gia/thieu.json' ? null : undefined),
  co: (rel) => (rel === 'gia/a.json' ? true : undefined),
  lietKe: (rel) => (rel === 'gia' ? ['a.json'] : undefined),
});
try {
  check('3a. nguồn trả chuỗi thì dùng chuỗi đó', kt.docTep('gia/a.json', '/khong/co/a.json') === '{"x":1}');
  const e3 = nemLoi(() => kt.docTep('gia/thieu.json', '/khong/co/thieu.json'));
  check('3b. nguồn trả null thì ENOENT', e3 && e3.code === 'ENOENT');
  check('3c. nguồn trả undefined thì rơi về đĩa', kt.docTep(relSt, absSt) === fs.readFileSync(absSt, 'utf8'));
  check('3d. coTep / lietKe theo nguồn', kt.coTep('gia/a.json', '/khong/co') === true && JSON.stringify(kt.lietKe('gia', '/khong/co')) === '["a.json"]');
  check('3e. khoá rỗng bỏ qua nguồn', nemLoi(() => kt.docTep(null, '/khong/co/a.json'))?.code === 'ENOENT');
} finally {
  kt.datNguonTep(null);
}

// 4. Module não đi qua kho-tep: theo dõi thấy đúng khoá; cắm nguồn thì module đọc từ nguồn.
const thay4 = [];
kt.datTheoDoiTep((e) => thay4.push(e));
const hsd = require('../lib/tri-thuc/ho-so-doc.js');
const stg = require('../lib/so-tay-gates.js');
const bd4 = require('../lib/tri-thuc/dau-doc-cau-hoi/ban-do-4so.js');
const bb = require('../lib/tri-thuc/bac-bieu.js');
const ldb = require('../lib/tri-thuc/dau-doc-cau-hoi/lop-di-bang.js');
let hs84;
try {
  hsd.datLai();
  hs84 = hsd.hoSoChuong('84');
  stg.loadSoTay('8504');
  bd4.docBanDo4So('0703');
  bb.thongTinNutBieu('bieu:8504');
  ldb.docCauKhachChuong('84');
} finally {
  kt.datTheoDoiTep(null);
}
const khoaThay = new Set(thay4.filter((e) => e.kieu === 'doc').map((e) => e.rel));
for (const k of ['ho-so-ma/doc-mot-lan/84/dieu-kien.jsonl', 'ho-so-ma/doc-mot-lan/84/diem-mo-ho.jsonl', 'so-tay/8504.json', 'do-thi/ban-do-4so/0703.json', 'luat-goc/bieu.jsonl', 'ho-so-ma/lop-di-bang/84/cau-khach.jsonl']) {
  check(`4a. module não đọc qua kho-tep: ${k}`, khoaThay.has(k));
}
check('4b. cây biểu đánh dấu toàn cục', thay4.some((e) => e.rel === 'luat-goc/bieu.jsonl' && e.toanCuc));

// Nguồn phát lại đúng nội dung đĩa cho mọi khoá → hồ sơ chương trùng hệt bản đọc đĩa.
let soLanNguon = 0;
kt.datNguonTep({ doc: (rel) => { soLanNguon += 1; return fs.readFileSync(path.join(DATA, rel), 'utf8'); }, co: (rel) => fs.existsSync(path.join(DATA, rel)) });
try {
  hsd.datLai();
  const hs84Nguon = hsd.hoSoChuong('84');
  const tuanTu = (h) => JSON.stringify(['moHo', 'dieuKien', 'giaiChong'].map((k) => [...h[k].entries()]));
  check('4c. hồ sơ chương đọc qua nguồn trùng bản đọc đĩa', soLanNguon >= 2 && tuanTu(hs84Nguon) === tuanTu(hs84));
} finally {
  kt.datNguonTep(null);
  hsd.datLai();
}
// Nguồn cấp một sổ tay không có trên đĩa → loadSoTay trả đúng sổ tay đó (đường Cửa: dữ liệu từ D1, không từ đĩa).
kt.datNguonTep({ doc: (rel) => (rel === 'so-tay/9999.json' ? JSON.stringify({ nhom: '9999', loaiTru: [] }) : undefined) });
try {
  const st = stg.loadSoTay('9999');
  check('4d. sổ tay lấy từ nguồn cắm khi đĩa không có', st && st.nhom === '9999');
} finally {
  kt.datNguonTep(null);
}

// 5. so-vet/kiem với kho luật khác data/ (bộ test): đi thẳng đĩa, không theo dõi.
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'kho-tep-'));
try {
  fs.mkdirSync(path.join(tam, 'nghia-canh'));
  fs.writeFileSync(path.join(tam, 'nghia-canh', 'a.jsonl'), `${JSON.stringify({ tu: 'bieu:0101', den: 'bieu:0102' })}\n`);
  const thay5 = [];
  kt.datTheoDoiTep((e) => thay5.push(e));
  let kq5;
  try { kq5 = require('../lib/so-vet/kiem.js').napNghiaCanh(tam); } finally { kt.datTheoDoiTep(null); }
  check('5a. kho luật ngoài data/: đọc được, không theo dõi', kq5.coTep === true && kq5.canh.length === 1 && thay5.length === 0, JSON.stringify(thay5));
  check('5b. thư mục nghia-canh không có thì coTep false', require('../lib/so-vet/kiem.js').napNghiaCanh(path.join(tam, 'khong')).coTep === false);
} finally {
  fs.rmSync(tam, { recursive: true, force: true });
}

// 6. Chính sách nạp trước và bộ đếm.
check('6a. tệp theo khoá ra đơn vị chương', cf.donViCuaTep('so-tay/8504.json') === 'chuong:85' && cf.donViCuaTep('ho-so-ma/doc-mot-lan/84/dieu-kien.jsonl') === 'chuong:84'
  && cf.donViCuaTep('do-thi/ban-do-4so/0703.json') === 'chuong:07' && cf.donViCuaTep('ho-so/ranh-gioi/850440.json') === 'chuong:85'
  && cf.donViCuaTep('ho-so-ma/lop-di-bang/84/cau-khach.jsonl') === 'chuong:84');
check('6b. toàn cục ra null; tệp ngoài chính sách ra tep:<khoá>', cf.donViCuaTep('luat-goc/bieu.jsonl', { toanCuc: true }) === null
  && cf.donViCuaTep('ho-so-ma/doc-mot-lan/84/8401.json') === 'tep:ho-so-ma/doc-mot-lan/84/8401.json');
check('6c. đơn vị từ ứng viên phễu', JSON.stringify(cf.donViTuUngVien(['8504', '8516', '3923', 'x', '85'])) === '["chuong:85","chuong:39"]');
const tep84 = cf.tepCuaDonVi(DATA, 'chuong:84');
check('6d. tệp của đơn vị chỉ gồm tệp não đọc', tep84.includes('ho-so-ma/doc-mot-lan/84/dieu-kien.jsonl') && tep84.includes('so-tay/8481.json')
  && !tep84.includes('ho-so-ma/doc-mot-lan/84/8401.json') && tep84.every((r) => cf.donViCuaTep(r) === 'chuong:84'), String(tep84.length));
const bd = cf.taoBoDemNapTruoc({ thuMucData: DATA });
bd.batDauCa();
bd.batDauLuot();
bd.napTheoUngVien(['8504']);
bd.theoDoi({ rel: 'so-tay/8504.json', kieu: 'doc', byte: 10 });
bd.theoDoi({ rel: 'so-tay/8516.json', kieu: 'doc', byte: 10 });
bd.theoDoi({ rel: 'so-tay/0101.json', kieu: 'thieu', byte: 0 });
bd.theoDoi({ rel: 'luat-goc/bieu.jsonl', kieu: 'doc', byte: 5, toanCuc: true });
bd.theoDoi({ rel: 'so-tay/8504.json', kieu: 'co', byte: 0 });
bd.batDauLuot();
bd.theoDoi({ rel: 'so-tay/0102.json', kieu: 'doc', byte: 1 });
const t = bd.thongKe();
check('6e. bộ đếm: phủ, thiếu, lượt thiếu, toàn cục', t.soDocTheoKhoa === 4 && t.soPhu === 3 && t.soThieu === 1 && t.soLuotThieu === 1
  && t.soDocToanCuc === 1 && t.soTepToanCuc === 1 && t.soDonViNap === 2 && t.soCa === 1 && t.soLuot === 2 && t.thieuTheoLoai['so-tay'] === 1, JSON.stringify(t));

// 7. Chế độ theo nhóm: lát nhóm của hồ sơ đọc một lần, nguồn lát, chính sách nhóm / nhẹ / top.
const tach84 = cf.tachDocMotLanTheoNhom(DATA, '84');
const dongGoc = (ten) => fs.readFileSync(path.join(DATA, 'ho-so-ma/doc-mot-lan/84', ten), 'utf8').split('\n').filter((d) => d.trim()).length;
const dongLat = (ten) => [...tach84.entries()].filter(([k]) => k.endsWith(`.${ten}`)).reduce((n, [, v]) => n + v.split('\n').filter((d) => d.trim()).length, 0);
check('7a. tách theo nhóm giữ đủ dòng của cả hai tệp', dongLat('dieu-kien.jsonl') === dongGoc('dieu-kien.jsonl') && dongLat('diem-mo-ho.jsonl') === dongGoc('diem-mo-ho.jsonl'));
check('7b. lát nhóm chỉ chứa nút của nhóm đó', [...tach84.entries()].filter(([k]) => /\/nhom\/8481\./.test(k))
  .every(([, v]) => v.split('\n').filter((d) => d.trim()).every((d) => JSON.parse(d).nut.startsWith('bieu:8481'))));
check('7c. latCuaNut', hsd.latCuaNut('bieu:84811000') === '8481' && hsd.latCuaNut('bieu:8481:td1') === '8481' && hsd.latCuaNut('chuong:84') === 'chuong' && hsd.latCuaNut('bieu:84') === 'chuong');
// hoSoNut qua lát trùng hệt qua cả chương, trên mọi nút có dữ liệu của chương 84 và 39.
let soNut = 0;
let lechNut = '';
for (const cc of ['84', '39']) {
  hsd.datLai();
  const caChuong = hsd.hoSoChuong(cc);
  const nuts = [...new Set([...caChuong.moHo.keys(), ...caChuong.giaiChong.keys(), ...caChuong.dieuKien.keys()])].filter((n) => /^bieu:\d{4}/.test(n));
  const conTheoCha = new Map();
  for (const n of caChuong.dieuKien.keys()) {
    const cha = n.replace(/^bieu:(\d{4,}?)\d{2}$/, 'bieu:$1');
    if (!conTheoCha.has(cha)) conTheoCha.set(cha, []);
    conTheoCha.get(cha).push(n);
  }
  const nha = nuts.map((n) => JSON.stringify(hsd.hoSoNut(n, conTheoCha.get(n) || []), (k, v) => (v instanceof Map ? [...v] : v)));
  kt.datNguonTep(cf.taoNguonLatNhom(DATA));
  try {
    hsd.datLai();
    nuts.forEach((n, i) => {
      soNut += 1;
      const lat = JSON.stringify(hsd.hoSoNut(n, conTheoCha.get(n) || []), (k, v) => (v instanceof Map ? [...v] : v));
      if (lat !== nha[i] && !lechNut) lechNut = n;
    });
    check(`7d-${cc}. hồ sơ cấp chương qua lát chương trùng cả chương`, (() => { const a = JSON.stringify(hsd.hoSoCapChuong(cc)); kt.datNguonTep(null); hsd.datLai(); const b = JSON.stringify(hsd.hoSoCapChuong(cc)); return a === b; })());
  } finally {
    kt.datNguonTep(null);
    hsd.datLai();
  }
}
check(`7e. hoSoNut qua lát nhóm trùng qua cả chương (${soNut} nút)`, soNut > 100 && !lechNut, lechNut);
const nguonLat = cf.taoNguonLatNhom(DATA);
check('7f. nguồn lát: dấu theo nhóm, lát có / không, khoá khác rơi về đĩa', nguonLat.co(hsd.REL_DAU_THEO_NHOM) === true
  && typeof nguonLat.doc('ho-so-ma/doc-mot-lan/84/nhom/8481.dieu-kien.jsonl') === 'string' && nguonLat.doc('ho-so-ma/doc-mot-lan/84/nhom/8499.dieu-kien.jsonl') === null
  && nguonLat.doc('so-tay/8504.json') === undefined && nguonLat.co('so-tay/8504.json') === undefined);
check('7g. đơn vị theo nhóm: lát, nhẹ, ranh giới, chương', cf.donViCuaTep('ho-so-ma/doc-mot-lan/84/nhom/8481.dieu-kien.jsonl') === 'nhom:8481'
  && cf.donViCuaTep('ho-so-ma/doc-mot-lan/84/nhom/chuong.diem-mo-ho.jsonl') === 'chuong:84' && cf.donViCuaTep('so-tay/8504.json', { theoNhom: true }) === 'nhe:8504'
  && cf.donViCuaTep('do-thi/ban-do-4so/0703.json', { theoNhom: true }) === 'nhe:0703' && cf.donViCuaTep('ho-so/ranh-gioi/850440.json', { theoNhom: true }) === 'nhom:8504'
  && cf.donViCuaTep('so-tay/8504.json') === 'chuong:85');
const dv = cf.donViTuUngVien(['8504', '8516', '3923'], { theoNhom: true, top: 1, lanCan: (n4) => (n4 === '8504' ? ['8501'] : ['9999']) });
check('7h. top và lân cận: chỉ nhóm đầu có hồ sơ lớn và mở rộng lân cận', JSON.stringify(dv.sort()) === JSON.stringify(['chuong:39', 'chuong:85', 'nhe:3923', 'nhe:8501', 'nhe:8504', 'nhe:8516', 'nhom:8504'].sort()), JSON.stringify(dv));
const byteNhom = cf.tepCuaDonVi(DATA, 'nhom:8481', { theoNhom: true }).reduce((n, r) => n + cf.byteCuaTep(DATA, r), 0);
const byteChuong = cf.tepCuaDonVi(DATA, 'chuong:84').reduce((n, r) => n + cf.byteCuaTep(DATA, r), 0);
check('7i. đơn vị nhóm nhỏ hơn hẳn đơn vị cả chương', byteNhom > 0 && byteNhom * 10 < byteChuong, `${byteNhom} / ${byteChuong}`);

console.log(`test-kho-tep: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
