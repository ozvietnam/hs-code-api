#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Kiểm chứng #2792 (POM 3920.99.31/3916.90.29 + Đèn để bàn Ch.94),
 * #2794 (Mô đun mở rộng/định vị PLC 8537.10.19/8537.10.12 vs 8538.90.19),
 * #2791 (MT-049 nối tiền lệ 504/TB-TCHQ).
 * Thuần dữ liệu cục bộ, không gọi mạng hay LLM.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const cp = require(path.join(ROOT, 'lib', 'confusion-pairs.js'));
const tax = require(path.join(ROOT, 'data', 'tax.json'));
const conflicts = require(path.join(ROOT, 'data', 'conflicts.json'));
const { timTriThuc } = require(path.join(ROOT, 'lib', 'tri-thuc', 'cua-vao-cong.js'));

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// 1. MT-049 nối tiền lệ 504/TB-TCHQ (84123100)
const mt049 = cp.getEntry('MT-049');
check('MT-049 có sourceRefs 504/TB-TCHQ', Boolean(mt049?.sourceRefs?.some((r) => r.reference === '504/TB-TCHQ')));
check('MT-049 nối precedents 504/TB-TCHQ mã 84123100', Boolean(mt049?.precedents?.some((p) => p.tbTchqNumber === '504/TB-TCHQ' && p.hsCode === '84123100')), JSON.stringify(mt049?.precedents));
const alertMt049 = cp.confusionAlertsFor('xi lanh khí nén Airtac', ['84818099']);
check('MT-049 cảnh báo HIGH mang theo tiền lệ 504/TB-TCHQ', alertMt049[0]?.id === 'MT-049' && alertMt049[0].severity === 'HIGH' && alertMt049[0].precedents?.some((p) => p.tbTchqNumber === '504/TB-TCHQ'));

// 2. NH-16 POM / polyacetal / polyoxymethylene
const nh16 = cp.getEntry('NH-16');
check('NH-16 tồn tại, verified=false, group nhua-cao-su', Boolean(nh16 && nh16.verified === false && nh16.group === 'nhua-cao-su'));
check('NH-16 đúng hai phía mã', JSON.stringify(nh16?.correctHs) === JSON.stringify(['3920.99.31', '3916.90.29']) && JSON.stringify(nh16?.declaredHs) === JSON.stringify(['3920.99.21', '3921.90.90', '3926.90.99']));
const nh16Text = [nh16?.essenceTestVi, nh16?.legalBasisVi, nh16?.warningVi, ...(nh16?.rules || []).map((r) => `${r.ifVi} ${r.hs || ''}`)].join(' ');
check('NH-16 đủ 4 tiêu chí pháp lý (poly(oxymethylene), 3916.90.29, 3920/3921, 3926.90.99)',
  /poly\(oxymethylene\)/i.test(nh16Text) && /877/.test(nh16Text) && /909/.test(nh16Text) && /39\.?21/.test(nh16Text) && /3926\.90\.99/.test(nh16Text));
check('NH-16 bắt "tấm nhựa polyacetal POM"', cp.matchByText('tấm nhựa polyacetal POM').some((h) => h.entry.id === 'NH-16'));
check('NH-16 bắt "thanh nhựa POM"', cp.matchByText('thanh nhựa POM').some((h) => h.entry.id === 'NH-16'));
const alertNhHigh = cp.confusionAlertsFor('tấm nhựa polyacetal POM', ['39209921']);
const alertNhCheck = cp.confusionAlertsFor('tấm nhựa polyacetal POM', ['39209931']);
check('NH-16: 39209921 → HIGH, 39209931 → CHECK', alertNhHigh[0]?.id === 'NH-16' && alertNhHigh[0].severity === 'HIGH' && alertNhCheck[0]?.id === 'NH-16' && alertNhCheck[0].severity === 'CHECK');

// 3. BM-13 Mô đun mở rộng / định vị / xuất xung / I/O PLC
const bm13 = cp.getEntry('BM-13');
check('BM-13 tồn tại, verified=false, group board-module-hmi, nối MT-014', Boolean(bm13 && bm13.verified === false && bm13.group === 'board-module-hmi' && bm13.relatedIds?.includes('MT-014')));
check('BM-13 đúng hai phía mã', JSON.stringify(bm13?.correctHs) === JSON.stringify(['8537.10.19', '8537.10.12']) && JSON.stringify(bm13?.declaredHs) === JSON.stringify(['8538.90.19', '8538.90.90', '8537.10.99']));
check('BM-13 nối được tiền lệ TB-TCHQ có thật', Boolean(bm13?.precedents?.length > 0 && bm13?.sourceRefs?.some((r) => r.reference === '4814/TB-TCHQ') && bm13?.sourceRefs?.some((r) => r.reference === '4978/TB-TCHQ')), JSON.stringify(bm13?.precedents));
check('BM-13 bắt "mô đun định vị PLC 2 trục xuất xung"', cp.matchByText('mô đun định vị PLC 2 trục xuất xung').some((h) => h.entry.id === 'BM-13'));
const alertBmHigh = cp.confusionAlertsFor('mô đun định vị PLC 2 trục xuất xung', ['85389019']);
const alertBmCheck = cp.confusionAlertsFor('mô đun định vị PLC 2 trục xuất xung', ['85371019']);
check('BM-13: 85389019 → HIGH, 85371019 → CHECK', alertBmHigh[0]?.id === 'BM-13' && alertBmHigh[0].severity === 'HIGH' && alertBmCheck[0]?.id === 'BM-13' && alertBmCheck[0].severity === 'CHECK');

// 4. data/conflicts.json
const newConflictKeys = ['39209931', '39209921', '39169029', '85371019', '85389019'];
for (const k of newConflictKeys) {
  const c = conflicts[k];
  const allLive = Boolean(c && Array.isArray(c.confusedWith) && c.confusedWith.length > 0 && c.confusedWith.every((m) => Boolean(tax[m])) && Array.isArray(c.reasonsVi) && c.reasonsVi.length >= c.confusedWith.length);
  check(`conflicts.json[${k}] hợp lệ và toàn mã sống trong tax.json`, allLive, JSON.stringify(c?.confusedWith));
}
check('conflicts.json[85371012] đã bổ sung 85389019', Boolean(conflicts['85371012']?.confusedWith?.includes('85389019')));
const c3926 = conflicts['39269099']?.confusedWith || [];
check('conflicts.json[39269099] giữ đủ mã cũ và thêm 39209931 + 39169029',
  ['39249090', '39239090', '39259000', '40169990', '84879000', '39209931', '39169029'].every((m) => c3926.includes(m)), JSON.stringify(c3926));

// 5. Cửa A (Ch.85 & Ch.94)
const tt94 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'thuc-the', 'nguon', 'ten-thi-truong-94.json'), 'utf8'));
const t940108 = tt94.find((m) => m.id === 't94:0108');
check('t94:0108 (Bàn trang trí 94036090) giữ nguyên không đụng', Boolean(t940108 && t940108.ma === '94036090'));

const rPlc1 = await timTriThuc('Mô đun định vị PLC');
check('Cửa A Ch.85 "Mô đun định vị PLC" → hoiKhach bậc 4 [8537, 8538]',
  rPlc1.hoiKhach?.bac === 4
  && JSON.stringify(rPlc1.hoiKhach?.ungVien) === JSON.stringify(['bieu:8537', 'bieu:8538'])
  && rPlc1.thucThe?.[0]?.id?.startsWith('thi-truong:t85:2646#'),
  JSON.stringify({ id: rPlc1.thucThe?.[0]?.id, hoiKhach: rPlc1.hoiKhach }));

const rPlc2 = await timTriThuc('Mô đun mở rộng PLC');
check('Cửa A Ch.85 "Mô đun mở rộng PLC" → hoiKhach bậc 4 [8537, 8538]',
  rPlc2.hoiKhach?.bac === 4
  && JSON.stringify(rPlc2.hoiKhach?.ungVien) === JSON.stringify(['bieu:8537', 'bieu:8538'])
  && rPlc2.thucThe?.[0]?.id?.startsWith('thi-truong:t85:2647#'),
  JSON.stringify({ id: rPlc2.thucThe?.[0]?.id, hoiKhach: rPlc2.hoiKhach }));

const rDenLong = await timTriThuc('Đèn để bàn trang trí phòng ngủ LED pin sạc');
check('Cửa A Ch.94 câu dài ưu tiên "Đèn để bàn trang trí" (9405/8513) trên t94:0108, không chốt nhầm 94036090',
  rDenLong.thucThe?.[0]?.id === 'thi-truong:t94:0223#đèn để bàn trang trí'
  && JSON.stringify(rDenLong.thucThe?.[0]?.thuoc?.map((x) => x.nut)) === JSON.stringify(['bieu:9405', 'bieu:8513'])
  && rDenLong.ketLuan?.ma !== '94036090',
  JSON.stringify({ top0: rDenLong.thucThe?.[0]?.id, top1: rDenLong.thucThe?.[1]?.id, ketLuan: rDenLong.ketLuan }));

const rDenHoi = await timTriThuc('Đèn để bàn trang trí');
check('Cửa A Ch.94 "Đèn để bàn trang trí" → hoiKhach bậc 4 [9405, 8513]',
  rDenHoi.hoiKhach?.bac === 4
  && JSON.stringify(rDenHoi.hoiKhach?.ungVien) === JSON.stringify(['bieu:9405', 'bieu:8513']),
  JSON.stringify(rDenHoi.hoiKhach));

console.log(`\ntest-2792-2794-2791-cap-de-nham: ${passed}/${passed + failed} ca dat`);
if (failed > 0) process.exit(1);
