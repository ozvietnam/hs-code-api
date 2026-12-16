import './test-isolate-data.mjs';
/**
 * scripts/test-ho-so-chu-cf.mjs — #3122 bước 2b: hồ sơ chữ đóng gói thành túi cho Đạo 2 Cloudflare chấm trùng nhà từng số;
 * chỗ cắm datNguonHoSoChu; danh sách túi cần đọc đủ cho việc chấm. Tất định, 0 LLM, 0 mạng, không ghi data/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hsMod = require('../lib/tri-thuc/ho-so-chu.js');
const cf = require('../lib/cloudflare/ho-so-chu-cf.js');

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) { passed += 1; console.log(`PASS ${ten}`); } else { failed += 1; console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`); }
}

const hs = hsMod.dungHoSoChu();
const goi = cf.dongGoiHoSoChuCf(hs.xuatChiMuc());
const daDoc = new Set();
const ob = cf.taoHoSoChuTuGoi({ meta: goi.meta, layTui: (k) => { daDoc.add(k); return goi.tui.get(k) || null; } });

// 1. Chấm trùng nhà từng số trên mô tả thật (300 tên hàng tiền lệ, lấy cách đều) và vài câu biên.
const pre = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'precedents.json'), 'utf8'));
const tatCa = [];
for (const ds of Object.values(pre)) for (const x of (Array.isArray(ds) ? ds : [])) if (x && x.productName) tatCa.push(String(x.productName));
const buoc = Math.max(1, Math.floor(tatCa.length / 300));
const mau = tatCa.filter((_, i) => i % buoc === 0).slice(0, 300);
mau.push('', 'giày thể thao đế cao su mũ vải', 'nồi cơm điện dùng cho gia đình, 700W, 220V', 'x'.repeat(2000), '电饭煲 rice cooker');
let lech = 0; let viDu = '';
for (const t of mau) {
  for (const f of ['chamChuong', 'chamNhom', 'chamNhomTheoChuong']) {
    if (JSON.stringify(hs[f](t)) !== JSON.stringify(ob[f](t))) { lech += 1; if (!viDu) viDu = `${f}: ${t.slice(0, 60)}`; }
  }
}
check(`1. ba hàm chấm trùng nhà trên ${mau.length} mô tả`, lech === 0, viDu);

// 2. Danh sách túi cần đọc phủ mọi túi hàm chấm thực sự đọc.
let thieuTui = 0;
for (const t of mau.slice(0, 50)) {
  daDoc.clear();
  ob.chamNhomTheoChuong(t);
  const can = new Set(cf.cacTuiCanDoc(t, goi.meta.soTui));
  for (const k of daDoc) if (!can.has(k)) thieuTui += 1;
}
check('2. cacTuiCanDoc phủ đủ túi được đọc', thieuTui === 0, String(thieuTui));

// 3. Kích thước gói hợp trần D1 (một dòng mỗi túi, dưới 60 KB mỗi dòng).
let lonNhat = 0;
for (const o of goi.tui.values()) lonNhat = Math.max(lonNhat, Buffer.byteLength(JSON.stringify(o)));
check('3. số túi bằng 2 x soTui và mỗi túi dưới 60 KB', goi.tui.size <= 2 * goi.meta.soTui && lonNhat < 60000, `${goi.tui.size} túi, lớn nhất ${lonNhat} B`);
check('3b. băm FNV-1a ổn định', cf.bamFnv1a('nồi cơm') === cf.bamFnv1a('nồi cơm') && cf.bamFnv1a('a') !== cf.bamFnv1a('b'));

// 4. Chỗ cắm: cắm thì hoSoChu() trả nguồn; biến thể bỏ khuôn mẫu không bị đổi; gỡ thì về như cũ.
const nha = hsMod.hoSoChu();
hsMod.datNguonHoSoChu(ob);
try {
  check('4a. cắm thì hoSoChu() trả nguồn gói', hsMod.hoSoChu() === ob);
  check('4b. hoSoChu({ boKhuonMau: true }) không lấy nguồn cắm', hsMod.hoSoChu({ boKhuonMau: true }) !== ob);
} finally {
  hsMod.datNguonHoSoChu(null);
}
check('4c. gỡ thì về chỉ mục nhà', hsMod.hoSoChu() === nha);
check('4d. đối tượng thiếu chamNhom thì không cắm', (() => { hsMod.datNguonHoSoChu({}); const ok = hsMod.hoSoChu() === nha; hsMod.datNguonHoSoChu(null); return ok; })());

// 5. Đầu cuối Đạo 2: gói 5 Đạo (chương 97, bật hồ sơ chữ) → tệp SQL D1 → SQLite giả D1 → dao-worker /ho-so-tui → nguồn não
//    taoNguonHoSoChuTuDao2 chấm trùng chỉ mục nhà.
const { DatabaseSync } = await import('node:sqlite');
const os = await import('node:os');
const ndcf = require('../lib/cloudflare/nam-dao-cf.js');
const daoWorker = (await import(pathToFileURL(path.join(GOC, 'cloudflare/5-dao/dao-worker.mjs')).href)).default;
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'ho-so-d2-'));
try {
  const ra = path.join(tam, 'goi');
  const sqlRa = path.join(tam, 'sql');
  const goiCat = ndcf.dongGoi5DaoCloudflare({ thuMucGoc: GOC, dsChuong: ['97'], hoSoChu: false });
  check('5a. gói cắt theo chương mặc định không mang hồ sơ chữ', goiCat.manifest.soDong.dao_2_ho_so_tui === 0 && !goiCat.boNho.dao2HoSo);
  const kqGoi = ndcf.dongGoi5DaoCloudflare({ thuMucGoc: GOC, thuMucRa: ra, dsChuong: ['97'], hoSoChu: true });
  check('5b. gói bật hồ sơ chữ ghi đủ dòng (meta + mọi túi)', kqGoi.manifest.soDong.dao_2_ho_so_tui === goi.tui.size + 1
    && fs.readFileSync(path.join(ra, 'dao-2-ho-so-tui.jsonl'), 'utf8').trim().split('\n').length === goi.tui.size + 1,
    String(kqGoi.manifest.soDong.dao_2_ho_so_tui));
  check('5c. bundleSha đổi khi có hồ sơ chữ, gói không hồ sơ giữ nguyên', kqGoi.manifest.bundleSha !== goiCat.manifest.bundleSha
    && ndcf.dongGoi5DaoCloudflare({ thuMucGoc: GOC, dsChuong: ['97'] }).manifest.bundleSha === goiCat.manifest.bundleSha);
  const keHoach = ndcf.xuatSqlD1Cho5Dao({ thuMucGoi: ra, thuMucSqlRa: sqlRa });
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(sqlRa, 'schema-d1.sql'), 'utf8'));
  const thuMucDao2 = path.join(sqlRa, 'dao_2_chi_muc');
  for (const dot of fs.readdirSync(thuMucDao2).filter((d) => /^dot-\d+$/.test(d)).sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)))) {
    for (const f of fs.readdirSync(path.join(thuMucDao2, dot)).filter((x) => x.endsWith('.sql')).sort()) db.exec(fs.readFileSync(path.join(thuMucDao2, dot, f), 'utf8'));
  }
  const soDongHs = db.prepare("SELECT COUNT(*) AS n FROM d2_chi_muc WHERE substr(khoa, 1, 3) = 'hs:'").get().n;
  check('5d. D1 Đạo 2 nhận đủ dòng túi, mỗi tệp SQL dưới 60 KB', soDongHs === goi.tui.size + 1 && keHoach.dao.dao_2_chi_muc.maxByteTep <= 60000,
    `${soDongHs} dòng, tệp lớn nhất ${keHoach.dao.dao_2_chi_muc.maxByteTep} B`);
  const d1 = { prepare(sql) { const st = db.prepare(sql); let a = []; return { bind(...x) { a = x; return this; }, async all() { return { results: st.all(...a) }; }, async first() { return st.get(...a) ?? null; } }; } };
  const env = { DB: d1, DAO_BEARER_TOKEN: 'khoa-thu' };
  const goiWorker = async (duong, body, khoa = 'khoa-thu') => daoWorker.fetch(new Request(`https://dao.test${duong}`, {
    method: 'POST', headers: { authorization: `Bearer ${khoa}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  }), env);
  let soLanGoi = 0;
  const nguon = cf.taoNguonHoSoChuTuDao2({ docTui: async (dsKhoa) => { soLanGoi += 1; const r = await goiWorker('/ho-so-tui', { khoa: dsKhoa }); return (await r.json()).tui; } });
  let lechD2 = 0; let viDuD2 = '';
  const mauD2 = mau.slice(0, 80);
  for (const t of mauD2) {
    const ob2 = await nguon.napTruoc([t]);
    for (const f of ['chamChuong', 'chamNhom', 'chamNhomTheoChuong']) {
      if (JSON.stringify(hs[f](t)) !== JSON.stringify(ob2[f](t))) { lechD2 += 1; if (!viDuD2) viDuD2 = `${f}: ${t.slice(0, 60)}`; }
    }
  }
  check(`5e. chấm qua Worker /ho-so-tui trùng nhà trên ${mauD2.length} mô tả`, lechD2 === 0, viDuD2);
  check('5f. không túi nào bị đọc mà chưa nạp trước', nguon.thongKe.soTuiChuaNap === 0, JSON.stringify(nguon.thongKe));
  const lanTruoc = soLanGoi;
  await nguon.napTruoc([mauD2[0]]);
  check('5g. mô tả đã nạp thì không gọi lại Worker', soLanGoi === lanTruoc);
  const rSai = await goiWorker('/ho-so-tui', { khoa: ['hs:meta', "x' OR 1=1 --", 'máy bơm', 'hs:c:abc'] });
  const bSai = await rSai.json();
  check('5h. khoá lạ bị lọc, chỉ trả túi đúng dạng', rSai.status === 200 && Object.keys(bSai.tui).join() === 'hs:meta' && bSai.soKhoa === 1);
  check('5i. thân sai kiểu trả 400, thiếu khoá Bearer trả 401', (await goiWorker('/ho-so-tui', { khoa: 'hs:meta' })).status === 400
    && (await goiWorker('/ho-so-tui', { khoa: ['hs:meta'] }, 'sai')).status === 401);
  const rQua = await goiWorker('/ho-so-tui', { khoa: Array.from({ length: 2001 }, (_, i) => `hs:c:${i}`) });
  check('5j. quá 2000 khoá một lần gọi trả 400', rQua.status === 400);
  const rCm = await goiWorker('/chi-muc', { dsTruyVan: ['hs c 1', 'meta'] });
  check('5k. /chi-muc không vấp dòng túi trong cùng bảng', rCm.status === 200 && (await rCm.json()).ok === true);
} finally {
  fs.rmSync(tam, { recursive: true, force: true });
}

console.log(`test-ho-so-chu-cf: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
