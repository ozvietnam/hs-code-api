import './test-isolate-data.mjs';
/**
 * scripts/test-ho-so-chu-cf.mjs — #3122 bước 2b: hồ sơ chữ đóng gói thành túi cho Đạo 2 Cloudflare chấm trùng nhà từng số;
 * chỗ cắm datNguonHoSoChu; danh sách túi cần đọc đủ cho việc chấm. Tất định, 0 LLM, 0 mạng, không ghi data/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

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

console.log(`test-ho-so-chu-cf: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
