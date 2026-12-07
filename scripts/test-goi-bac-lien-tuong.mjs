#!/usr/bin/env node
// scripts/test-goi-bac-lien-tuong.mjs — Kiểm nối Hướng C (lien-tuong.js) vào goi-bac.js sau cờ HS_GOI_BAC_LIEN_TUONG (mặc định TẮT).
// 1. Khi cờ TẮT (trống / off): KHÔNG gọi lien-tuong.js, đầu ra goiBac khớp 100% sha256 với origin/main trên >= 8 ca đại diện.
// 2. Khi cờ BẬT (1|on|true): bổ sung nút liên quan cho "móng tay nhân tạo", "ống tiêm", kichThuoc <= TRAN, không lặp id.
// 3. Ca ngược: truy vấn rỗng / vô nghĩa không ném lỗi khi cờ bật.
import crypto from 'node:crypto';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { goiBac, TRAN } = require('../lib/tri-thuc/goi-bac.js');
const lienTuongPath = require.resolve('../lib/tri-thuc/lien-tuong.js');

const sha256 = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
const tatCaIdPhaiDoc = (r) => (r.phaiDoc || []).flatMap((b) => (b.muc || []).map((m) => m.id));
const idsLienQuan = (r) => new Set((r.phaiDoc || []).flatMap((b) => (b.muc || []).filter((m) => m.lienQuan).map((m) => m.id)));

let dat = 0;
let sai = 0;
const ca = (ten, ok, chiTiet = '') => {
  if (ok) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
};

// Nạp bản origin/main của lib/tri-thuc/goi-bac.js trong bộ nhớ (không tạo tệp rác).
function napGoiBacMain() {
  for (const ref of ['origin/main:lib/tri-thuc/goi-bac.js', 'HEAD~1:lib/tri-thuc/goi-bac.js']) {
    try {
      const src = execFileSync('git', ['show', ref], { cwd: GOC, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
      const fakePath = path.join(GOC, 'lib', 'tri-thuc', 'goi-bac.js');
      const m = new Module(fakePath);
      m.filename = fakePath;
      m.paths = Module._nodeModulePaths(path.dirname(fakePath));
      m._compile(src, fakePath);
      return { ref, goiBac: m.exports.goiBac };
    } catch { /* thử ref kế tiếp */ }
  }
  return null;
}

const MAU_DAI_DIEN = [
  { ten: 'b4-mong-tay-nhan-tao', args: { ungVien: ['3926', '3304'], q: 'móng tay nhân tạo' } },
  { ten: 'b4-mong-tay-gia', args: { ungVien: ['3926'], q: 'móng tay giả' } },
  { ten: 'b4-ong-tiem-3926-9018', args: { ungVien: ['3926', '9018'], q: 'ống tiêm' } },
  { ten: 'b4-ong-tiem-3825', args: { ungVien: ['3825'], q: 'ống tiêm' } },
  { ten: 'b4-camera-3926-8479', args: { ungVien: ['3926', '8479'], q: 'Nắp bảo vệ camera của máy gắn chip SMT, bằng plastic, 10x7cm' } },
  { ten: 'b6-3926-mong-tay-nhan-tao', args: { nut: '3926', q: 'móng tay nhân tạo' } },
  { ten: 'b7-392690-mong-tay-gia', args: { nut: '392690', q: 'móng tay giả' } },
  { ten: 'b8-3926909-mong-tay-gia', args: { nut: '3926909', q: 'móng tay giả' } },
  { ten: 'b6-3825-ong-tiem', args: { nut: '3825', q: 'ống tiêm' } },
  { ten: 'b6-8471-may-tinh', args: { nut: '8471', q: 'máy tính xách tay' } },
];

// ── 1. Cờ TẮT: không nạp lien-tuong.js và sha256 khớp 100% origin/main ─────────────────────────────
delete process.env.HS_GOI_BAC_LIEN_TUONG;
delete process.env.HS_GOI_BAC_DU;

const mainRef = napGoiBacMain();
const hashesUnset = MAU_DAI_DIEN.map((m) => ({ ten: m.ten, args: m.args, h: sha256(goiBac(m.args)) }));

ca('cờ mặc định TẮT không nạp lib/tri-thuc/lien-tuong.js', !(lienTuongPath in require.cache));

process.env.HS_GOI_BAC_LIEN_TUONG = 'off';
const hashesOff = MAU_DAI_DIEN.map((m) => ({ ten: m.ten, h: sha256(goiBac(m.args)) }));
ca('HS_GOI_BAC_LIEN_TUONG=off cũng không nạp lien-tuong.js', !(lienTuongPath in require.cache));
ca('HS_GOI_BAC_LIEN_TUONG=off khớp 100% sha256 với mặc định (trống) trên 10 đầu vào',
  hashesUnset.every((x, i) => x.h === hashesOff[i].h));

if (mainRef) {
  const lech = [];
  for (const x of hashesUnset) {
    const hMain = sha256(mainRef.goiBac(x.args));
    if (x.h !== hMain) lech.push(`${x.ten}: cur=${x.h.slice(0, 12)} main=${hMain.slice(0, 12)}`);
  }
  ca(`sha256 OFF == ${mainRef.ref} trên ${MAU_DAI_DIEN.length} đầu vào đại diện (bậc 4 ungVien + bậc 6/7/8 nut)`,
    lech.length === 0, lech.join('; '));
} else {
  ca('cờ TẮT giữ ổn định tuyệt đối giữa 2 lần gọi liên tiếp (fallback khi clone nông không có origin/main)',
    hashesUnset.every((x, i) => x.h === hashesOff[i].h));
}

// ── 2. Cờ BẬT: bổ sung nút liên quan cho "móng tay nhân tạo", "ống tiêm", kichThuoc <= TRAN ─────────
delete process.env.HS_GOI_BAC_LIEN_TUONG;
const baseMong3926 = goiBac({ nut: '3926', q: 'móng tay nhân tạo' });
const baseMongB4 = goiBac({ ungVien: ['3926', '3304'], q: 'móng tay nhân tạo' });
const baseTiem3825 = goiBac({ nut: '3825', q: 'ống tiêm' });

process.env.HS_GOI_BAC_LIEN_TUONG = 'on';
const onMong3926 = goiBac({ nut: '3926', q: 'móng tay nhân tạo' });
const lqOffMong3926 = idsLienQuan(baseMong3926);
const lqOnMong3926 = idsLienQuan(onMong3926);
const boSungMong = [...lqOnMong3926].filter((id) => !lqOffMong3926.has(id));
ca('BẬT (móng tay nhân tạo, nut=3926): bổ sung nút liên quan (bieu:3904..3913), giữ nguyên <= TRAN, không lặp id',
  boSungMong.length > 0
  && boSungMong.some((id) => /^bieu:39\d{2}$/.test(id))
  && lqOnMong3926.has('nhom:3926:ct:16')
  && onMong3926.kichThuoc <= TRAN
  && tatCaIdPhaiDoc(onMong3926).length === new Set(tatCaIdPhaiDoc(onMong3926)).size,
  `bổ sung ${boSungMong.length} nút (${boSungMong.slice(0, 4).join(', ')}), ${onMong3926.kichThuoc} bytes`);

const onMongB4 = goiBac({ ungVien: ['3926', '3304'], q: 'móng tay nhân tạo' });
const lqOnMongB4 = idsLienQuan(onMongB4);
ca('BẬT (móng tay nhân tạo, bậc 4 ungVien 3926,3304): bổ sung nút liên quan, giữ căn cứ 3926/3304, <= TRAN, không lặp id',
  lqOnMongB4.size > idsLienQuan(baseMongB4).size
  && lqOnMongB4.has('nhom:3926:ct:16') && lqOnMongB4.has('nhom:3304:ct:12')
  && onMongB4.kichThuoc <= TRAN
  && tatCaIdPhaiDoc(onMongB4).length === new Set(tatCaIdPhaiDoc(onMongB4)).size,
  `lq=${lqOnMongB4.size} (off=${idsLienQuan(baseMongB4).size}), ${onMongB4.kichThuoc} bytes`);

const onTiem3825 = goiBac({ nut: '3825', q: 'ống tiêm' });
const lqOffTiem3825 = idsLienQuan(baseTiem3825);
const lqOnTiem3825 = idsLienQuan(onTiem3825);
const boSungTiem = [...lqOnTiem3825].filter((id) => !lqOffTiem3825.has(id));
ca('BẬT (ống tiêm, nut=3825): bổ sung nút liên quan (bieu:2710/2620), <= TRAN, không lặp id',
  boSungTiem.length > 0
  && lqOnTiem3825.has('nhom:3825:ct:16')
  && onTiem3825.kichThuoc <= TRAN
  && tatCaIdPhaiDoc(onTiem3825).length === new Set(tatCaIdPhaiDoc(onTiem3825)).size,
  `bổ sung: ${boSungTiem.join(', ')}, ${onTiem3825.kichThuoc} bytes`);

const onTiemB4 = goiBac({ ungVien: ['3926', '9018'], q: 'ống tiêm' });
const onTiem9018 = goiBac({ nut: '9018', q: 'ống tiêm' });
ca('BẬT (ống tiêm, bậc 4 3926,9018 & nut=9018): <= TRAN, không lặp id',
  onTiemB4.kichThuoc <= TRAN && onTiem9018.kichThuoc <= TRAN
  && tatCaIdPhaiDoc(onTiemB4).length === new Set(tatCaIdPhaiDoc(onTiemB4)).size
  && tatCaIdPhaiDoc(onTiem9018).length === new Set(tatCaIdPhaiDoc(onTiem9018)).size,
  `b4=${onTiemB4.kichThuoc}B, 9018=${onTiem9018.kichThuoc}B`);

const onMongUv3926 = goiBac({ ungVien: ['3926'], q: 'móng tay nhân tạo' });
ca('BẬT (móng tay nhân tạo, ungVien=3926): giữ căn cứ 3926/3304, ghi chuGiaiDichConLai nếu chạm trần, <= TRAN',
  idsLienQuan(onMongUv3926).has('nhom:3926:ct:16')
  && idsLienQuan(onMongUv3926).has('nhom:3304:ct:12')
  && (onMongUv3926.chuGiaiDichConLai || []).length > 0
  && onMongUv3926.kichThuoc <= TRAN,
  `${onMongUv3926.kichThuoc} bytes`);

const onGang3926 = goiBac({ ungVien: ['3926'], q: 'găng tay cao su' });
ca('BẬT (găng tay cao su, ungVien=3926): giữ nguyên chuGiaiDich chuong:40 (CUA_VAO), <= TRAN, không lặp id',
  (onGang3926.chuGiaiDich || []).some((d) => d.den === 'chuong:40' && d.vi === 'CUA_VAO')
  && onGang3926.kichThuoc <= TRAN
  && tatCaIdPhaiDoc(onGang3926).length === new Set(tatCaIdPhaiDoc(onGang3926)).size,
  `${onGang3926.kichThuoc} bytes`);

// Nhận đủ 1 | on | true
for (const val of ['1', 'true', 'ON']) {
  process.env.HS_GOI_BAC_LIEN_TUONG = val;
  const r = goiBac({ nut: '3926', q: 'móng tay nhân tạo' });
  ca(`HS_GOI_BAC_LIEN_TUONG=${val} cũng bật đúng`, sha256(r) === sha256(onMong3926));
}

// ── 3. Ca ngược: truy vấn rỗng / vô nghĩa không ném lỗi ─────────────────────────────────────────────
process.env.HS_GOI_BAC_LIEN_TUONG = 'on';
let khongNemLoi = true;
try {
  for (const q of ['', '   ', undefined, 'xyzqw không có hàng này 9999']) {
    const r4 = goiBac({ ungVien: ['3926'], q });
    const r6 = goiBac({ nut: '3926', q });
    if (r4.loi || r6.loi || r4.kichThuoc > TRAN || r6.kichThuoc > TRAN) khongNemLoi = false;
  }
} catch {
  khongNemLoi = false;
}
ca('NGUOC: truy vấn rỗng / khoảng trắng / undefined / vô nghĩa khi cờ BẬT không ném lỗi và <= TRAN', khongNemLoi);

delete process.env.HS_GOI_BAC_LIEN_TUONG;

console.log(`${dat}/${dat + sai} passed, ${sai} failed`);
process.exit(sai ? 1 : 0);
