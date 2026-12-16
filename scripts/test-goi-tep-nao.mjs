import './test-isolate-data.mjs';
/**
 * scripts/test-goi-tep-nao.mjs — #3122: gói tệp não cho D1 Đạo 4 (khoá tep:<rel> trong d4_goi) và kho tệp phía Cửa.
 * Đầu cuối: dòng gói → tệp SQL D1 → SQLite giả D1 → dao-worker /goi → taoKhoTepTuDao4 → lib/kho-tep.js → module não; so với đĩa.
 * Tất định, 0 LLM, 0 mạng, không ghi data/.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(GOC, 'data');
const kt = require('../lib/kho-tep.js');
const cf = require('../lib/cloudflare/kho-tep-cf.js');
const ndcf = require('../lib/cloudflare/nam-dao-cf.js');
const hsd = require('../lib/tri-thuc/ho-so-doc.js');

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) { passed += 1; console.log(`PASS ${ten}`); } else { failed += 1; console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`); }
}
const nemLoi = (fn) => { try { fn(); return null; } catch (e) { return e; } };

// 1. Chia mảnh UTF-8.
const chuoi = 'Nồi cơm điện ấá 电饭煲 '.repeat(900);
const manh = cf.chiaManhUtf8(chuoi, 6500);
check('1. chia mảnh UTF-8: ghép lại đúng, mỗi mảnh <= 6.500 byte, không vỡ ký tự', manh.join('') === chuoi
  && manh.every((m) => Buffer.byteLength(m, 'utf8') <= 6500 && !m.includes('�')) && cf.chiaManhUtf8('').length === 1);

// 2. Đóng gói từ data/.
const goi = cf.dongGoiTepNao(DATA);
const coRel = (rel) => goi.mucLuc.tep.includes(rel);
check('2a. mục lục có lát nhóm, chuong.json, sổ tay, bản đồ 4 số, nghĩa cạnh, cây biểu', coRel('ho-so-ma/doc-mot-lan/84/nhom/8481.dieu-kien.jsonl')
  && coRel('ho-so-ma/doc-mot-lan/84/chuong.json') && coRel('so-tay/8504.json') && coRel('do-thi/ban-do-4so/0703.json')
  && coRel('luat-goc/nghia-canh/nhom.jsonl') && coRel('luat-goc/bieu.jsonl') && coRel('ho-so-ma/lop-di-bang/84/cau-khach.jsonl'));
check('2b. không đóng tệp cả chương đã tách và tệp lạ', !coRel('ho-so-ma/doc-mot-lan/84/dieu-kien.jsonl') && !coRel('ho-so-ma/doc-mot-lan/84/8401.json')
  && goi.mucLuc.tep.every((rel) => cf.trongPhamViGoi(rel)));
check('2c. nội dung tệp đĩa giữ nguyên', ['so-tay/8504.json', 'luat-goc/bieu.jsonl', 'ho-so-ma/doc-mot-lan/84/chuong.json']
  .every((rel) => goi.tep.get(rel) === fs.readFileSync(path.join(DATA, rel), 'utf8')));
check('2d. thư mục não liệt kê có trong mục lục', JSON.stringify(goi.mucLuc.lietKe['so-tay']) === JSON.stringify(fs.readdirSync(path.join(DATA, 'so-tay')))
  && Array.isArray(goi.mucLuc.lietKe['ho-so-ma/doc-mot-lan']) && Array.isArray(goi.mucLuc.lietKe['luat-goc/nghia-canh']));
const ghep = new Map();
for (const d of goi.dong) { if (!ghep.has(d.khoa)) ghep.set(d.khoa, []); ghep.get(d.khoa)[d.phan] = d.noiDung; }
check('2e. dòng d4_goi ghép lại đúng nội dung, mỗi mảnh <= 6.500 byte', goi.dong.every((d) => Buffer.byteLength(d.noiDung, 'utf8') <= 6500)
  && ghep.get('tep:luat-goc/bieu.jsonl').join('') === goi.tep.get('luat-goc/bieu.jsonl')
  && JSON.parse(ghep.get(cf.KHOA_MUC_LUC_TEP).join('')).tep.length === goi.mucLuc.tep.length, String(goi.thongKe.soDong));

// 3. Nguồn từ gói: trong gói thì trả, trong phạm vi mà không có thì "không có", ngoài phạm vi thì để rơi về đĩa và báo.
const bao = [];
const nguon = cf.taoNguonTuGoiTepNao({ mucLuc: goi.mucLuc, layNoiDung: (rel) => goi.tep.get(rel), khiThieu: (k, rel) => bao.push([k, rel]) });
check('3a. trong gói: co và doc', nguon.co('so-tay/8504.json') === true && nguon.doc('so-tay/8504.json') === goi.tep.get('so-tay/8504.json'));
check('3b. trong phạm vi mà không có: false / null, không báo', nguon.co('so-tay/0000.json') === false && nguon.doc('ho-so-ma/doc-mot-lan/84/nhom/8499.dieu-kien.jsonl') === null && bao.length === 0);
check('3c. ngoài phạm vi: undefined và báo ngoaiGoi', nguon.doc('tax.json') === undefined && bao.length === 1 && bao[0][0] === 'ngoaiGoi');
check('3d. dấu theo nhóm bật, thư mục liệt kê', nguon.co(hsd.REL_DAU_THEO_NHOM) === true && Array.isArray(nguon.lietKe('so-tay')) && nguon.lietKe('luat-goc/cau') === undefined);

// 4. Đầu cuối qua D1 giả và dao-worker /goi. Gói con: mục lục + tệp của nhóm 8481, chương 84 và vài tệp khác.
const { DatabaseSync } = await import('node:sqlite');
const daoWorker = (await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/dao-worker.mjs')).href)).default;
const relChon = new Set([
  ...cf.relCuaDonViTrongMucLuc(goi.mucLuc, 'nhom:8481'), ...cf.relCuaDonViTrongMucLuc(goi.mucLuc, 'chuong:84'),
  ...cf.relCuaDonViTrongMucLuc(goi.mucLuc, 'nhe:8481'), 'luat-goc/bieu.jsonl',
]);
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'goi-tep-nao-'));
try {
  const goiDir = path.join(tam, 'goi');
  fs.mkdirSync(goiDir);
  fs.writeFileSync(path.join(goiDir, 'manifest-5-dao.json'), JSON.stringify({ khuon: 'thu', bundleSha: 'thu-goi-tep-nao', ngayVn: '2026-12-16' }));
  const dongChon = goi.dong.filter((d) => d.khoa === cf.KHOA_MUC_LUC_TEP || relChon.has(d.khoa.slice(4)));
  fs.writeFileSync(path.join(goiDir, 'dao-4-tep-nao.jsonl'), dongChon.map((d) => JSON.stringify(d)).join('\n') + '\n');
  const sqlDir = path.join(tam, 'sql');
  const keHoach = ndcf.xuatSqlD1Cho5Dao({ thuMucGoi: goiDir, thuMucSqlRa: sqlDir });
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(sqlDir, 'schema-d1.sql'), 'utf8'));
  const dir4 = path.join(sqlDir, 'dao_4_goi_bac');
  for (const dot of fs.readdirSync(dir4).filter((d) => /^dot-\d+$/.test(d)).sort()) {
    for (const f of fs.readdirSync(path.join(dir4, dot)).sort()) db.exec(fs.readFileSync(path.join(dir4, dot, f), 'utf8'));
  }
  const soDongTep = db.prepare("SELECT COUNT(*) AS n FROM d4_goi WHERE substr(khoa, 1, 4) = 'tep:'").get().n;
  check('4a. D1 Đạo 4 nhận đủ dòng tep:, tệp SQL dưới 60 KB', soDongTep === dongChon.length && keHoach.dao.dao_4_goi_bac.maxByteTep <= 60000, `${soDongTep}/${dongChon.length}`);
  const d1 = { prepare(sql) { const st = db.prepare(sql); let a = []; return { bind(...x) { a = x; return this; }, async all() { return { results: st.all(...a) }; }, async first() { return st.get(...a) ?? null; } }; } };
  const env = { DB: d1, DAO_BEARER_TOKEN: 'khoa-thu' };
  let soGoi = 0;
  const kho = cf.taoKhoTepTuDao4({
    docKhoa: async (dsKhoa) => {
      soGoi += 1;
      const r = await daoWorker.fetch(new Request('https://dao.test/goi', {
        method: 'POST', headers: { authorization: 'Bearer khoa-thu', 'content-type': 'application/json' }, body: JSON.stringify({ khoa: dsKhoa }),
      }), env);
      return (await r.json()).goiLuat;
    },
  });
  await kho.napMucLuc();
  check('4b. mục lục đọc qua Worker trùng mục lục gói', kho.layMucLuc().tep.length === goi.mucLuc.tep.length);
  const soCan = await kho.napTruoc([...relChon, 'tax.json']);
  check('4c. nạp trước chỉ hỏi tệp có trong mục lục', soCan === relChon.size && kho.thongKe.soTepNap === relChon.size, JSON.stringify(kho.thongKe));
  const lanGoiTruoc = soGoi;
  await kho.napTruoc([...relChon]);
  check('4d. tệp đã nạp không hỏi lại', soGoi === lanGoiTruoc);

  // Module não đọc qua kho phía Cửa: hồ sơ nút trong nhóm 8481 trùng bản đọc đĩa; tệp chưa nạp thì báo chuaNap.
  hsd.datLai();
  const caChuong = hsd.hoSoChuong('84');
  const nuts = [...new Set([...caChuong.moHo.keys(), ...caChuong.giaiChong.keys(), ...caChuong.dieuKien.keys()])].filter((n) => n.startsWith('bieu:8481'));
  const tuanTu = (n) => JSON.stringify(hsd.hoSoNut(n, [...caChuong.dieuKien.keys()].filter((c) => c.startsWith(n) && c !== n)), (k, v) => (v instanceof Map ? [...v] : v));
  const nha = nuts.map(tuanTu);
  const capNha = JSON.stringify(hsd.hoSoCapChuong('84'));
  kt.datNguonTep(kho.layNguon());
  let qua;
  let capQua;
  try {
    hsd.datLai();
    qua = nuts.map(tuanTu);
    capQua = JSON.stringify(hsd.hoSoCapChuong('84'));
    nemLoi(() => kt.docTep('so-tay/0101.json', path.join(DATA, 'so-tay/0101.json')));
  } finally {
    kt.datNguonTep(null);
    hsd.datLai();
  }
  check(`4e. hoSoNut nhóm 8481 qua Worker trùng đĩa (${nuts.length} nút)`, nuts.length > 5 && JSON.stringify(qua) === JSON.stringify(nha));
  check('4f. hoSoCapChuong 84 qua Worker trùng đĩa', capQua === capNha);
  check('4g. đọc tệp trong mục lục mà chưa nạp được đếm', kho.thongKe.soChuaNap >= 1, JSON.stringify(kho.thongKe));
} finally {
  fs.rmSync(tam, { recursive: true, force: true });
}

// 5. Gói 5 Đạo cắt theo chương mặc định không mang tệp não, bundleSha giữ nguyên.
const goiCat = ndcf.dongGoi5DaoCloudflare({ thuMucGoc: GOC, dsChuong: ['97'] });
const goiCatKhong = ndcf.dongGoi5DaoCloudflare({ thuMucGoc: GOC, dsChuong: ['97'], tepNao: false });
check('5. gói cắt theo chương: không tệp não, bundleSha như khi tắt', goiCat.manifest.soDong.dao_4_tep_nao === 0 && goiCat.manifest.bundleSha === goiCatKhong.manifest.bundleSha);

console.log(`test-goi-tep-nao: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
