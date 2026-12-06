// Cổng máy giữ hợp đồng kết quả phân loại (docs/hop-dong/ket-qua-phan-loai.md) khỏi trôi:
//  (1) bảng `status` trong tài liệu = đúng tập khoá lib/legal-basis.js#STATUS_MAP;
//  (2) mọi `reasonCode` backend phát ra (đọc mã nguồn lib/) đều có trong tài liệu;
//  (3) mỗi `status` có ít nhất một mẫu; mẫu thật nhất quán với STATUS_MAP và canCuPhapLy;
//  (4) kyVong.daChot đúng quy tắc "mã chắc" mục 1 — Cổng / zalo-bot / ERP test lại đúng kyVong này.
// Không mạng, không DB.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const doc = fs.readFileSync(path.join(root, 'docs/hop-dong/ket-qua-phan-loai.md'), 'utf8');
const mauTep = JSON.parse(fs.readFileSync(path.join(root, 'docs/hop-dong/mau/ket-qua-phan-loai.json'), 'utf8'));
const { STATUS_MAP } = require('../lib/legal-basis.js');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

// (1) bảng status mục 2: các dòng "| `XYZ`" (cột đầu)
const muc2 = doc.slice(doc.indexOf('## 2.'), doc.indexOf('## 3.'));
const statusTaiLieu = new Set([...muc2.matchAll(/^\| `([A-Z_]+)`/gm)].map((m) => m[1]));
const statusMa = new Set(Object.keys(STATUS_MAP));
check('tài liệu mục 2 liệt kê ĐÚNG tập status của STATUS_MAP',
  statusTaiLieu.size === statusMa.size && [...statusMa].every((s) => statusTaiLieu.has(s)),
  JSON.stringify({ taiLieu: [...statusTaiLieu], ma: [...statusMa] }));
for (const [s, pl] of Object.entries(STATUS_MAP)) {
  check(`tài liệu: ${s} → ${pl}`, new RegExp(`\\| \`${s}\`[^\\n]*\\| \`${pl}\``).test(muc2));
}

// (2) reasonCode backend phát ra (literal + engineFailed) ⊆ tài liệu
const nguon = [];
const duyet = (d) => {
  for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
    const r = path.join(d, e.name);
    if (e.isDirectory()) duyet(r); else if (/\.(m?js)$/.test(e.name)) nguon.push(fs.readFileSync(path.join(root, r), 'utf8'));
  }
};
duyet('lib');
nguon.push(fs.readFileSync(path.join(root, 'api/classify.js'), 'utf8'));
const maLyDo = new Set();
for (const s of nguon) {
  for (const m of s.matchAll(/reasonCode:\s*'([A-Z_0-9]+)'/g)) maLyDo.add(m[1]);
  for (const m of s.matchAll(/engineFailed:\s*'([A-Z_0-9]+)'/g)) maLyDo.add(m[1]);
}
const muc3 = doc.slice(doc.indexOf('## 3.'), doc.indexOf('## 4.'));
const thieu = [...maLyDo].filter((c) => !muc3.includes(`\`${c}\``));
check('mọi reasonCode trong lib/ có mặt ở tài liệu mục 3', maLyDo.size >= 5 && thieu.length === 0, JSON.stringify({ thieu, tim: [...maLyDo] }));
const loaiNA = ['USER_CONFIRM', 'ASK_USER', 'HUMAN_REVIEW', 'RETRY', 'REPHRASE'];
check('tài liệu mục 3 liệt kê đủ nextAction.type', loaiNA.every((t) => muc3.includes(`| \`${t}\``)));

// (3) mẫu
const mau = mauTep.mau || [];
check('tệp mẫu có ≥ 10 mẫu, tên không trùng', mau.length >= 10 && new Set(mau.map((m) => m.ten)).size === mau.length);
for (const s of statusMa) check(`có mẫu cho status ${s}`, mau.some((m) => m.phanHoi?.status === s));
check('có mẫu 503 QUA_GIO', mau.some((m) => m.httpStatus === 503 && m.phanHoi?.trangThai === 'QUA_GIO'));
const HIEN_THI = new Set(['MA_DA_CHOT', 'DE_XUAT', 'HOI_DU_KIEN', 'THU_LAI', 'CHUYEN_GIA', 'KHONG_RA_MA']);
const laMaChac = (p) => {
  const r = Array.isArray(p.results) ? p.results[0] : null;
  return Boolean(p.status === 'RESOLVED_BY_TABLE' && r && String(r.hs || '').length === 8 && r.duKien !== true
    && p.review?.needed !== true && p.degraded !== true && p.crossCheck?.secondDegraded !== true && !p.engine?.error && !p.llmError);
};
for (const m of mau) {
  const p = m.phanHoi || {};
  const k = m.kyVong || {};
  check(`mẫu ${m.ten}: có nguồn + kyVong.hienThi hợp lệ`, typeof m.nguon === 'string' && m.nguon.length > 10 && HIEN_THI.has(k.hienThi));
  check(`mẫu ${m.ten}: kyVong.daChot = quy tắc mã chắc (mục 1)`, k.daChot === laMaChac(p), JSON.stringify({ k: k.daChot, tinh: laMaChac(p) }));
  if (p.status) {
    check(`mẫu ${m.ten}: trangThaiPhapLy = STATUS_MAP`, k.trangThaiPhapLy === STATUS_MAP[p.status]);
    if (p.canCuPhapLy?.trangThai) check(`mẫu ${m.ten}: canCuPhapLy.trangThai khớp STATUS_MAP (backend nhất quán)`, p.canCuPhapLy.trangThai === STATUS_MAP[p.status]);
    check(`mẫu ${m.ten}: goiLai ⇔ nextAction.type RETRY`, k.goiLai === (p.nextAction?.type === 'RETRY'));
    check(`mẫu ${m.ten}: hoiKhach ⇔ ASK_USER`, k.hoiKhach === (p.nextAction?.type === 'ASK_USER'));
    if (p.nextAction?.reasonCode) check(`mẫu ${m.ten}: reasonCode có trong tài liệu`, muc3.includes(`\`${p.nextAction.reasonCode}\``));
  }
}
check('chỉ RESOLVED_BY_TABLE mới có daChot=true trong mẫu', mau.filter((m) => m.kyVong?.daChot).every((m) => m.phanHoi.status === 'RESOLVED_BY_TABLE'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
