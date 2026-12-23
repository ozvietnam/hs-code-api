#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Kiểm chứng #2792 (POM 3920.99.31/3916.90.29 + Đèn để bàn Ch.94),
 * #2794 (Mô đun mở rộng/định vị PLC 8537.10.19/8537.10.12 vs 8538.90.19),
 * #2791 (MT-049 nối tiền lệ 504/TB-TCHQ),
 * #2824 (Mục 2a/2b/7b: công tắc thyristor EL-21, bộ điều tốc MD-11, conflicts và tienLeAnhEmCungTieuDe),
 * #2957 (Mục 9: cảnh báo cặp mã dễ nhầm sống nhóm 7307 phụ kiện ghép nối ống sắt/thép/gang vs van 8481),
 * #2956 & #2958 (cảnh báo cụm mã dễ nhầm sống 96162000, cụm 8412 và sửa mã chết 84129000/84798999).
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
check('conflicts.json[39269099] thay mã chết 40169990 thành 40169999, giữ đủ mã sống cũ và thêm 39209931 + 39169029 + 96162000',
  !c3926.includes('40169990')
  && ['39249090', '39239090', '39259000', '40169999', '84879000', '39209931', '39169029', '96162000'].every((m) => c3926.includes(m)), JSON.stringify(c3926));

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

// 6. #2824 (Mục 2b): EL-21 Công tắc thyristor 8536.50.59 / 8536.50.51
const el21 = cp.getEntry('EL-21');
check('EL-21 tồn tại, origin=agent-evidence, verified=false, group dien-cong-tac-nguon',
  Boolean(el21 && el21.origin === 'agent-evidence' && el21.verified === false && el21.group === 'dien-cong-tac-nguon'));
check('EL-21 đúng hai phía mã',
  JSON.stringify(el21?.correctHs) === JSON.stringify(['8536.50.59', '8536.50.51'])
  && JSON.stringify(el21?.declaredHs) === JSON.stringify(['8536.50.99', '8537.10.99', '8504.40.90', '8532.10.00']));
const el21Text = [el21?.essenceTestVi, el21?.legalBasisVi, el21?.warningVi, ...(el21?.rules || []).map((r) => `${r.ifVi} ${r.hs || ''}`)].join(' ');
check('EL-21 đủ căn cứ pháp lý (CGCT 85.36 tr. 2057, 8536505, cách ly quang, 16 A, tụ bù 8532.10.00)',
  /2057/.test(el21Text) && /8536505/.test(el21Text) && /cách ly quang/i.test(el21Text) && /16\s*A/.test(el21Text) && /8532\.10\.00/.test(el21Text));
check('EL-21 bắt "bộ chuyển mạch thyristor bù công suất phản kháng"',
  cp.matchByText('bộ chuyển mạch thyristor bù công suất phản kháng').some((h) => h.entry.id === 'EL-21'));
check('EL-21 khớp matchByHs(85365059) phía correct',
  cp.matchByHs('85365059').some((h) => h.entry.id === 'EL-21' && h.side === 'correct'));
const alertElHigh = cp.confusionAlertsFor('bộ chuyển mạch thyristor bù công suất phản kháng', ['85321000']);
const alertElHigh99 = cp.confusionAlertsFor('bộ chuyển mạch thyristor', ['85365099']);
const alertElCheck = cp.confusionAlertsFor('bộ chuyển mạch thyristor', ['85365059']);
check('EL-21: 85321000/85365099 → HIGH, 85365059 → CHECK',
  alertElHigh[0]?.id === 'EL-21' && alertElHigh[0].severity === 'HIGH'
  && alertElHigh99[0]?.id === 'EL-21' && alertElHigh99[0].severity === 'HIGH'
  && alertElCheck[0]?.id === 'EL-21' && alertElCheck[0].severity === 'CHECK',
  JSON.stringify({ h1: alertElHigh[0]?.severity, h2: alertElHigh99[0]?.severity, ck: alertElCheck[0]?.severity }));

// 7. #2824 (Mục 7b): MD-11 Bộ điều tốc động cơ điện 9032.89.39 vs 8537.10.99 / 8537.10.40 / 8504.40.90
const md11 = cp.getEntry('MD-11');
check('MD-11 tồn tại, origin=agent-evidence, verified=false, group motor-drive-servo',
  Boolean(md11 && md11.origin === 'agent-evidence' && md11.verified === false && md11.group === 'motor-drive-servo'));
check('MD-11 đúng hai phía mã',
  JSON.stringify(md11?.correctHs) === JSON.stringify(['9032.89.39'])
  && JSON.stringify(md11?.declaredHs) === JSON.stringify(['8537.10.99', '8537.10.40', '8504.40.90']));
const md11Text = [md11?.essenceTestVi, md11?.legalBasisVi, md11?.warningVi, ...(md11?.rules || []).map((r) => `${r.ifVi} ${r.hs || ''}`)].join(' ');
check('MD-11 đủ căn cứ pháp lý (Chú giải 7 Chương 90, CGCT 90.32 (II), vòng quay/phút, loại trừ khỏi 85.37)',
  /Chú giải 7.*90/i.test(md11Text) && /90\.32\s*\(II\)/.test(md11Text) && /vòng quay\/phút/i.test(md11Text) && /85\.37/.test(md11Text) && /8537\.10\.40/.test(md11Text));
check('MD-11 bắt "bộ điều tốc động cơ điện"',
  cp.matchByText('bộ điều tốc động cơ điện').some((h) => h.entry.id === 'MD-11'));
check('MD-11 khớp matchByHs(90328939) phía correct',
  cp.matchByHs('90328939').some((h) => h.entry.id === 'MD-11' && h.side === 'correct'));
const alertMdHigh = cp.confusionAlertsFor('bộ điều tốc động cơ điện', ['85371099']);
const alertMdHigh40 = cp.confusionAlertsFor('bộ điều tốc động cơ điện', ['85371040']);
const alertMdCheck = cp.confusionAlertsFor('bộ điều tốc động cơ điện', ['90328939']);
check('MD-11: 85371099/85371040 → HIGH, 90328939 → CHECK',
  alertMdHigh[0]?.id === 'MD-11' && alertMdHigh[0].severity === 'HIGH'
  && alertMdHigh40[0]?.id === 'MD-11' && alertMdHigh40[0].severity === 'HIGH'
  && alertMdCheck[0]?.id === 'MD-11' && alertMdCheck[0].severity === 'CHECK',
  JSON.stringify({ h1: alertMdHigh[0]?.severity, h2: alertMdHigh40[0]?.severity, ck: alertMdCheck[0]?.severity }));

// 8. #2824 data/conflicts.json: 5 mã mới sống 100 trong tax.json
const new2824ConflictKeys = ['85365051', '85365059', '85365099', '85371099', '90328939'];
for (const k of new2824ConflictKeys) {
  const c = conflicts[k];
  const allLive = Boolean(c && Array.isArray(c.confusedWith) && c.confusedWith.length > 0 && c.confusedWith.every((m) => Boolean(tax[m])) && Array.isArray(c.reasonsVi) && c.reasonsVi.length >= c.confusedWith.length);
  check(`conflicts.json[${k}] hợp lệ và toàn mã sống trong tax.json`, allLive, JSON.stringify(c?.confusedWith));
}
check('conflicts.json[85365059] chứa đủ mã đối chiếu trọng tâm',
  ['85365051', '85365099', '85371099', '85044090', '85321000'].every((m) => conflicts['85365059']?.confusedWith?.includes(m)));
check('conflicts.json[90328939] chứa đủ mã đối chiếu trọng tâm',
  ['85371099', '85371040', '85044090'].every((m) => conflicts['90328939']?.confusedWith?.includes(m)));

// 9. #2824 (Mục 2a): /api/precedents?hs=<8 số> gợi ý tiền lệ mã anh em cùng tiêu đề mẹ
process.env.HS_PUBLIC_READ = 'true';
const datasetHandler = require(path.join(ROOT, 'api', 'dataset.js'));
const callDataset = async (query) => {
  const res = {
    __c: 0, __b: '',
    status(c) { this.__c = c; return this; },
    json(b) { this.__b = JSON.stringify(b); return this; },
    setHeader() { return this; },
    getHeader() { return undefined; },
    removeHeader() { return this; },
  };
  await datasetHandler({ method: 'GET', url: `/api/dataset?${new URLSearchParams(query)}`, query, headers: {} }, res);
  return { status: res.__c, body: JSON.parse(res.__b || '{}') };
};

const r85365059 = await callDataset({ resource: 'precedents', hs: '85365059' });
const sib59 = r85365059.body.tienLeAnhEmCungTieuDe;
const tbNums59 = (sib59?.items || []).map((x) => x.tbTchqNumber);
check('/api/precedents?hs=85365059 giữ found=false và items=[]',
  r85365059.status === 200 && r85365059.body.found === false && Array.isArray(r85365059.body.items) && r85365059.body.items.length === 0,
  JSON.stringify({ status: r85365059.status, found: r85365059.body.found, itemsLen: r85365059.body.items?.length }));
check('/api/precedents?hs=85365059 gắn tienLeAnhEmCungTieuDe tiêu đề 8536505 với anh em 85365051',
  Boolean(sib59 && sib59.tieuDeMe?.ma === '8536505' && /thyristor/i.test(sib59.tieuDeMe?.moTa || '')
    && Array.isArray(sib59.danhSachMaAnhEm) && sib59.danhSachMaAnhEm.includes('85365051')
    && sib59.soLuong >= 3 && typeof sib59.ghiChu === 'string' && sib59.ghiChu.length > 20
    && sib59.items.every((it) => it.tuMa === '85365051')),
  JSON.stringify(sib59));
check('/api/precedents?hs=85365059 có đủ 18181/TB-CHQ, 18180/TB-CHQ, 4012/TB-TCHQ trong tiền lệ anh em',
  ['18181/TB-CHQ', '18180/TB-CHQ', '4012/TB-TCHQ'].every((n) => tbNums59.includes(n)),
  JSON.stringify(tbNums59));

const r85365051 = await callDataset({ resource: 'precedents', hs: '85365051' });
check('[Ca âm tính] /api/precedents?hs=85365051 (có tiền lệ trực tiếp) trả found=true và KHÔNG gắn tienLeAnhEmCungTieuDe',
  r85365051.status === 200 && r85365051.body.found === true && r85365051.body.items?.length >= 3 && !('tienLeAnhEmCungTieuDe' in r85365051.body),
  JSON.stringify({ found: r85365051.body.found, total: r85365051.body.total, hasSib: 'tienLeAnhEmCungTieuDe' in r85365051.body }));

const r90328939 = await callDataset({ resource: 'precedents', hs: '90328939' });
check('[Ca âm tính] /api/precedents?hs=90328939 (anh em không có tiền lệ) trả found=false, items=[], không gắn tienLeAnhEmCungTieuDe',
  r90328939.status === 200 && r90328939.body.found === false && Array.isArray(r90328939.body.items) && r90328939.body.items.length === 0 && !('tienLeAnhEmCungTieuDe' in r90328939.body),
  JSON.stringify(r90328939.body));

const r11072000 = await callDataset({ resource: 'precedents', hs: '11072000' });
check('[Ca âm tính] /api/precedents?hs=11072000 (cha trực tiếp là nhóm 4 số quá rộng) không gắn tienLeAnhEmCungTieuDe',
  r11072000.status === 200 && r11072000.body.found === false && !('tienLeAnhEmCungTieuDe' in r11072000.body),
  JSON.stringify(r11072000.body));

const r99999999 = await callDataset({ resource: 'precedents', hs: '99999999' });
check('[Ca âm tính] /api/precedents?hs=99999999 (mã không tồn tại) trả found=false, không lỗi, không gắn tienLeAnhEmCungTieuDe',
  r99999999.status === 200 && r99999999.body.found === false && !('tienLeAnhEmCungTieuDe' in r99999999.body),
  JSON.stringify(r99999999.body));

// 10. #2957 (Mục 9): data/conflicts.json nhóm 7307 (5 mã mới sống trong tax.json + chiếu ngược 84818099)
const new2957ConflictKeys = ['73071900', '73072110', '73079210', '73079910', '73079990'];
const kyTuPhanTram = String.fromCharCode(37);
for (const k of new2957ConflictKeys) {
  const c = conflicts[k];
  const hopLe = Boolean(
    tax[k]
    && c
    && c.hsCode === k
    && c.riskLevel === 'ORANGE'
    && Array.isArray(c.confusedWith)
    && c.confusedWith.length >= 4
    && c.confusedWith.every((m) => Boolean(tax[m]))
    && Array.isArray(c.reasonsVi)
    && c.reasonsVi.length >= c.confusedWith.length
    && c.reasonsVi.every((r) => typeof r === 'string' && r.length > 20 && !r.includes(kyTuPhanTram)),
  );
  check(`#2957 conflicts.json[${k}] tồn tại, hsCode khớp key và toàn mã sống trong tax.json`, hopLe, JSON.stringify(c?.confusedWith));
}

check('#2957 ranh giới 7307.92 <-> 7307.99 (khuỷu/măng sông có ren vs chạc chữ T/loại khác)',
  conflicts['73079910']?.confusedWith?.includes('73079210')
  && conflicts['73079990']?.confusedWith?.includes('73079290')
  && conflicts['73079210']?.confusedWith?.includes('73079910')
  && conflicts['73079210']?.confusedWith?.includes('73079290'));

check('#2957 ranh giới 7307.1x <-> 7307.9x và 7307.21 (đúc gang/thép vs không đúc vs mặt bích thép không gỉ)',
  ['73071900', '73071190', '73072110', '73079990'].every((m) => conflicts['73079910']?.confusedWith?.includes(m))
  && ['73079910', '73079990', '73071190', '73072110'].every((m) => conflicts['73071900']?.confusedWith?.includes(m))
  && ['73071900', '73079910', '73079110'].every((m) => conflicts['73072110']?.confusedWith?.includes(m))
  && conflicts['73079990']?.confusedWith?.includes('73071900')
  && conflicts['73079210']?.confusedWith?.includes('73071900'));

const c8481 = conflicts['84818099'];
check('#2957 ranh giới 7307 <-> 8481 hai chiều (cả 5 mã 7307* trỏ 84818099 và 84818099 cập nhật mã sống AHTN 2022 + chiếu ngược 73079910)',
  new2957ConflictKeys.every((k) => conflicts[k]?.confusedWith?.includes('84818099'))
  && Boolean(c8481)
  && ['84812090', '84818030', '84818073', '84818072', '8413', '73079910'].every((m) => c8481.confusedWith?.includes(m))
  && ['84818020', '84818040', '84818010'].every((dead) => !c8481.confusedWith?.includes(dead))
  && Array.isArray(c8481.reasonsVi)
  && c8481.reasonsVi.length >= c8481.confusedWith.length,
  JSON.stringify(c8481?.confusedWith));

// Gọi trực tiếp api/dataset.js cho /api/conflicts?hs=...
for (const hs of ['73079910', '73071900', '73079210', '73072110', '73079990']) {
  const r = await callDataset({ resource: 'conflicts', hs });
  check(`#2957 /api/conflicts?hs=${hs} trả 200 found=true đủ confusedWith và reasonsVi`,
    r.status === 200
    && r.body.found === true
    && r.body.hsCode === hs
    && Array.isArray(r.body.confusedWith)
    && r.body.confusedWith.length >= 4
    && Array.isArray(r.body.reasonsVi)
    && r.body.reasonsVi.length >= r.body.confusedWith.length,
    JSON.stringify({ status: r.status, found: r.body.found, len: r.body.confusedWith?.length }));
}

const r8481Conf = await callDataset({ resource: 'conflicts', hs: '84818099' });
check('#2957 /api/conflicts?hs=84818099 trả 200 found=true kèm chiếu ngược 73079910',
  r8481Conf.status === 200
  && r8481Conf.body.found === true
  && Array.isArray(r8481Conf.body.confusedWith)
  && r8481Conf.body.confusedWith.includes('73079910'),
  JSON.stringify({ status: r8481Conf.status, cw: r8481Conf.body.confusedWith }));

const rPrefix7307 = await callDataset({ resource: 'conflicts', hs: '7307' });
check('[Ca âm tính] /api/conflicts?hs=7307 (tiền tố 4 số, endpoint chỉ tra khóa 8 số) trả 404 found=false',
  rPrefix7307.status === 404 && rPrefix7307.body.found === false,
  JSON.stringify({ status: rPrefix7307.status, body: rPrefix7307.body }));

// 11. #2956 & #2958: cụm mã dễ nhầm sống 96162000 + 8412* + chiếu ngược 39269099 (xóa sạch mã chết 84129000/84798999/40169990)
const precedentsJson = require(path.join(ROOT, 'data', 'precedents.json'));
const keys2956_2958 = ['39269099', '84122100', '84122900', '84123100', '84123900', '84129090', '96162000'];
for (const k of keys2956_2958) {
  const c = conflicts[k];
  const cw = Array.isArray(c?.confusedWith) ? c.confusedWith : [];
  const rv = Array.isArray(c?.reasonsVi) ? c.reasonsVi : [];
  const precs = Array.isArray(c?.precedents) ? c.precedents : [];
  const realTbNums = new Set((precedentsJson[k] || []).map((p) => p.tbTchqNumber));
  const precsHopLe = precs.every((p) => p && realTbNums.has(p.tbTchqNumber) && p.determinedHsCode === k);
  const hopLe = Boolean(
    tax[k]
    && c
    && c.hsCode === k
    && c.riskLevel === 'ORANGE'
    && cw.length >= 4
    && new Set(cw).size === cw.length
    && !cw.includes(k)
    && cw.every((m) => /^\d{8}$/.test(m) && Boolean(tax[m]))
    && rv.length === cw.length
    && rv.every((r) => typeof r === 'string' && r.length > 20 && !r.includes(kyTuPhanTram))
    && precsHopLe,
  );
  check(`#2956/#2958 conflicts.json[${k}] toàn mã 8 số sống trong tax.json, lý do 1-1 sạch ký tự phần trăm, tiền lệ thật`,
    hopLe,
    JSON.stringify({ cwLen: cw.length, rvLen: rv.length, dead: cw.filter((m) => !tax[m]), precsHopLe }));
}

const c841231 = conflicts['84123100'];
check('#2958 conflicts.json[84123100] xóa sạch mã chết 84129000/84798999, thay 84129090/84798970 và đủ mã thực chiến',
  Boolean(c841231)
  && !c841231.confusedWith.includes('84129000')
  && !c841231.confusedWith.includes('84798999')
  && c841231.reasonsVi.every((r) => !/8412\.?90\.?00|8479\.?89\.?99/.test(r))
  && /37,5\s*W/.test(c841231.reasonsVi[6] || '')
  && ['84122100', '84123900', '84129090', '84798970', '84812090', '84818099', '85011099', '40169390'].every((m) => c841231.confusedWith.includes(m))
  && ['504/TB-TCHQ', '757/TB-TCHQ'].every((tb) => c841231.precedents.some((p) => p.tbTchqNumber === tb)),
  JSON.stringify({ cw: c841231?.confusedWith, tb: c841231?.precedents?.map((p) => p.tbTchqNumber) }));

check('#2958 cụm 84122100 / 84122900 / 84123900 / 84129090 đủ ranh giới đối chiếu, chuẩn GIR 6 (8409.99/84.08, 8501.10 <= 37,5 W) và tiền lệ 869/TB-TCHQ',
  ['84123100', '84122900', '84129090', '85011099', '40169390'].every((m) => conflicts['84122100']?.confusedWith?.includes(m))
  && /37,5\s*W/.test(conflicts['84122100']?.reasonsVi?.[3] || '')
  && conflicts['84122100']?.precedents?.some((p) => p.tbTchqNumber === '869/TB-TCHQ')
  && ['84122100', '84123900', '84129090', '84136090'].every((m) => conflicts['84122900']?.confusedWith?.includes(m))
  && ['84123100', '84122900', '84129090', '84812090', '84818099'].every((m) => conflicts['84123900']?.confusedWith?.includes(m))
  && ['84123100', '84122100', '40169390', '84842000', '84099977'].every((m) => conflicts['84129090']?.confusedWith?.includes(m))
  && /84\.08/.test(conflicts['84129090']?.reasonsVi?.[4] || '')
  && /8409\.91/.test(conflicts['84129090']?.reasonsVi?.[4] || '')
  && /50 mm/.test(conflicts['84129090']?.reasonsVi?.[4] || '')
  && /155 mm/.test(conflicts['84129090']?.reasonsVi?.[4] || ''));

const c9616 = conflicts['96162000'];
const c3926Sau = conflicts['39269099'];
check('#2956 conflicts.json[96162000] đối chiếu đủ 39249090/39269099/40161090/40169999/96033000 và chiếu ngược 39269099 sạch mã chết 40169990',
  Boolean(c9616)
  && ['39249090', '39269099', '40161090', '40169999', '96033000'].every((m) => c9616.confusedWith.includes(m))
  && !c9616.confusedWith.includes('40169990')
  && c9616.reasonsVi.some((r) => /96\.16 mục \(4\)/.test(r))
  && /cao su lưu hóa không xốp/i.test(c9616.reasonsVi[3] || '')
  && !/mút cao su/i.test(c9616.reasonsVi[3] || '')
  && Boolean(c3926Sau)
  && !c3926Sau.confusedWith.includes('40169990')
  && c3926Sau.reasonsVi.every((r) => !/4016\.?99\.?90/.test(r))
  && ['39249090', '39239090', '39259000', '40169999', '84879000', '39209931', '39169029', '96162000'].every((m) => c3926Sau.confusedWith.includes(m))
  && c3926Sau.reasonsVi.length === c3926Sau.confusedWith.length
  && c3926Sau.reasonsVi.every((r) => !r.includes(kyTuPhanTram)),
  JSON.stringify({ c9616: c9616?.confusedWith, c3926: c3926Sau?.confusedWith }));

for (const hs of keys2956_2958) {
  const r = await callDataset({ resource: 'conflicts', hs });
  check(`#2956/#2958 /api/conflicts?hs=${hs} trả 200 found=true đủ confusedWith sống và reasonsVi`,
    r.status === 200
    && r.body.found === true
    && r.body.hsCode === hs
    && Array.isArray(r.body.confusedWith)
    && r.body.confusedWith.length >= 4
    && r.body.confusedWith.every((m) => Boolean(tax[m]))
    && Array.isArray(r.body.reasonsVi)
    && r.body.reasonsVi.length === r.body.confusedWith.length,
    JSON.stringify({ status: r.status, found: r.body.found, len: r.body.confusedWith?.length }));
}

const r3926Conf = await callDataset({ resource: 'conflicts', hs: '39269099' });
check('#2956 /api/conflicts?hs=39269099 trả 200 found=true kèm chiếu ngược 96162000 và không còn mã chết 40169990',
  r3926Conf.status === 200
  && r3926Conf.body.found === true
  && Array.isArray(r3926Conf.body.confusedWith)
  && !r3926Conf.body.confusedWith.includes('40169990')
  && r3926Conf.body.confusedWith.includes('40169999')
  && r3926Conf.body.confusedWith.includes('96162000'),
  JSON.stringify({ status: r3926Conf.status, cw: r3926Conf.body.confusedWith }));

const rDead84129000 = await callDataset({ resource: 'conflicts', hs: '84129000' });
check('[Ca âm tính] /api/conflicts?hs=84129000 (mã chết đã loại bỏ) trả 404 found=false',
  rDead84129000.status === 404 && rDead84129000.body.found === false,
  JSON.stringify({ status: rDead84129000.status, body: rDead84129000.body }));

const rPrefix9616 = await callDataset({ resource: 'conflicts', hs: '9616' });
check('[Ca âm tính] /api/conflicts?hs=9616 (tiền tố 4 số, endpoint chỉ tra khóa 8 số) trả 404 found=false',
  rPrefix9616.status === 404 && rPrefix9616.body.found === false,
  JSON.stringify({ status: rPrefix9616.status, body: rPrefix9616.body }));

// 12. Pillar 1 AHTN 2017 -> AHTN 2022 (TT 31/2022/TT-BTC): 102 khóa chuẩn, 0 mã 8 số chết, 0 trùng lặp, 0 tự tham chiếu
const allConflictKeys = Object.keys(conflicts);
check('Pillar 1 conflicts.json giữ đúng 102 khóa top-level và mọi khóa top-level đều sống trong tax.json',
  allConflictKeys.length === 102 && allConflictKeys.every((k) => Boolean(tax[k])),
  JSON.stringify({ count: allConflictKeys.length, deadTop: allConflictKeys.filter((k) => !tax[k]) }));

const dead8Remaining = [];
const dupEntries = [];
const selfRefEntries = [];
const fixedDead107 = [
  '04021090', '04022100', '04039000', '09029090', '11010000', '15049000', '17029000', '17029090',
  '18069000', '19011000', '19011090', '19012000', '21011100', '21011200', '21012010', '22019000',
  '22021000', '25309000', '28170000', '29072900', '29159000', '29163900', '29171200', '29173400',
  '29189990', '30021200', '30029090', '30069200', '32061100', '32064900', '32081000', '32082000',
  '32100000', '33079020', '33079060', '35010000', '35020000', '35030000', '38119000', '38123000',
  '38231900', '38237000', '38249990', '39069090', '39232900', '39269094', '39269098', '42022200',
  '42029200', '48239090', '49111000', '73170000', '73181400', '73181500', '73181600', '73181900',
  '74153300', '83089000', '84099999', '84178000', '84198999', '84713010', '84714100', '84772000',
  '84807900', '84811000', '84813000', '84814000', '84818010', '84818020', '84818040', '84818090',
  '84819000', '84819020', '84819030', '85043100', '85044012', '85141000', '85143100', '85160000',
  '85168000', '85171200', '85176254', '85176255', '85176262', '85176263', '85176264', '85176290',
  '85177090', '85177930', '85177950', '85177980', '85285900', '85286100', '85286900', '85287100',
  '85287200', '85287290', '85299090', '85389090', '85414000', '90019000', '90219090', '90328900',
  '94017900', '94029000', '94039000',
];
const fixedDeadSet = new Set(fixedDead107);
const fixedDeadHits = [];

for (const k of allConflictKeys) {
  const cw = Array.isArray(conflicts[k]?.confusedWith) ? conflicts[k].confusedWith : [];
  if (new Set(cw).size !== cw.length) dupEntries.push(k);
  if (cw.includes(k)) selfRefEntries.push(k);
  for (const m of cw) {
    if (/^\d{8}$/.test(m) && !tax[m]) dead8Remaining.push(`${k}:${m}`);
    if (fixedDeadSet.has(m)) fixedDeadHits.push(`${k}:${m}`);
  }
}

check('Pillar 1 không còn bất kỳ mã 8 số chết nào trong confusedWith của toàn bộ 102 mục',
  dead8Remaining.length === 0,
  JSON.stringify(dead8Remaining.slice(0, 15)));
check('Pillar 1 không có mã trùng lặp và không có tự tham chiếu trong confusedWith của toàn bộ 102 mục',
  dupEntries.length === 0 && selfRefEntries.length === 0,
  JSON.stringify({ dupEntries, selfRefEntries }));
check('Pillar 1 không còn mã nào trong danh sách 107 mã 8 số chết đã sửa xuất hiện trong confusedWith',
  fixedDead107.length === 107 && fixedDeadHits.length === 0,
  JSON.stringify(fixedDeadHits.slice(0, 15)));
check('Pillar 1 giữ nguyên 4 mã nhóm 4 số có chủ đích (8413 trong 84818099 và 8533/8514/6301 trong 85168090)',
  conflicts['84818099']?.confusedWith?.includes('8413')
  && ['8533', '8514', '6301'].every((h4) => conflicts['85168090']?.confusedWith?.includes(h4)),
  JSON.stringify({ c8481: conflicts['84818099']?.confusedWith, c8516: conflicts['85168090']?.confusedWith }));

const p1SpotCheckHs = ['19011020', '30064010', '39269093', '84818099', '85176259', '85176269', '85286200', '85287111', '85334000', '94032090'];
for (const hs of p1SpotCheckHs) {
  const r = await callDataset({ resource: 'conflicts', hs });
  const cw = Array.isArray(r.body.confusedWith) ? r.body.confusedWith : [];
  const rv = Array.isArray(r.body.reasonsVi) ? r.body.reasonsVi : [];
  const all8Live = cw.every((m) => /^\d{4}$/.test(m) || Boolean(tax[m]));
  const cleanPct = hs === '85287111' || rv.every((s) => typeof s === 'string' && !s.includes(kyTuPhanTram));
  check(`Pillar 1 /api/conflicts?hs=${hs} trả 200 found=true, toàn mã 8 số sống, không trùng/tự tham chiếu`,
    r.status === 200
    && r.body.found === true
    && r.body.hsCode === hs
    && cw.length >= 1
    && all8Live
    && new Set(cw).size === cw.length
    && !cw.includes(hs)
    && rv.length >= cw.length
    && cleanPct,
    JSON.stringify({ status: r.status, found: r.body.found, cw, rvLen: rv.length }));
}
check('Pillar 1 đối chiếu đại diện 30064010 đã chuyển 39069090 sang mã sống 39069099',
  conflicts['30064010']?.confusedWith?.includes('39069099') && !conflicts['30064010']?.confusedWith?.includes('39069090'),
  JSON.stringify(conflicts['30064010']?.confusedWith));

// 11. #2791 (Mục 3c / fb-2791-05): /api/precedents?hs=84123100 khử trùng số hiệu 504/TB-TCHQ, ưu tiên bản mô tả đầy đủ và giữ kho gốc nguyên vẹn
{
  const { precedentsData } = require(path.join(ROOT, 'lib', 'data.js'));
  const r8412 = await callDataset({ resource: 'precedents', hs: '84123100' });
  const items8412 = Array.isArray(r8412.body.items) ? r8412.body.items : [];
  const tbs8412 = items8412.map((x) => String(x.tbTchqNumber || '').trim().toUpperCase()).filter(Boolean);
  const ban504 = items8412.find((x) => String(x.tbTchqNumber || '').toUpperCase() === '504/TB-TCHQ');
  check('#2791 (fb-2791-05): /api/precedents?hs=84123100 không lặp 504/TB-TCHQ, giữ đủ 504 & 757, ưu tiên bản mô tả Air cylinder và không mutate kho gốc',
    r8412.status === 200
      && r8412.body.found === true
      && items8412.length === 2
      && r8412.body.total === 2
      && new Set(tbs8412).size === tbs8412.length
      && Boolean(ban504 && /Air cylinder/i.test(ban504.productName || ''))
      && Array.isArray(precedentsData['84123100'])
      && precedentsData['84123100'].length === 3,
    JSON.stringify({ total: r8412.body.total, tbs8412, ban504Name: ban504?.productName?.slice(0, 60), rawLen: precedentsData['84123100']?.length }));

  const r84126 = await callDataset({ resource: 'precedents', hs: '841231' });
  const tbs84126 = (r84126.body.items || []).map((x) => `${x.tuMa}|${String(x.tbTchqNumber || '').trim().toUpperCase()}`);
  check('#2791 (fb-2791-05): tiền tố 6 số /api/precedents?hs=841231 cũng khử trùng cùng tuMa + số hiệu TB',
    r84126.status === 200 && r84126.body.found === true && new Set(tbs84126).size === tbs84126.length,
    JSON.stringify(tbs84126));

  // Phản chứng khác năm ban hành: số hiệu TB-TCHQ đánh lại mỗi năm — 38249999 có 1981/TB-TCHQ năm 2019 và 2020 (mỗi năm 2 bản cào trùng)
  const r3824 = await callDataset({ resource: 'precedents', hs: '38249999' });
  const raw3824_1981 = (precedentsData['38249999'] || []).filter((x) => String(x.tbTchqNumber || '').toUpperCase() === '1981/TB-TCHQ');
  const dedup3824_1981 = (r3824.body.items || []).filter((x) => String(x.tbTchqNumber || '').toUpperCase() === '1981/TB-TCHQ');
  const nam1981 = dedup3824_1981.map((x) => String(x.issuedDate || x.year || '').slice(0, 4)).sort();
  check('#2791 (phản chứng khác năm): 38249999 giữ đủ 2 văn bản 1981/TB-TCHQ khác năm (2019 & 2020) từ 4 bản thô',
    r3824.status === 200
      && r3824.body.found === true
      && raw3824_1981.length === 4
      && dedup3824_1981.length === 2
      && nam1981[0] === '2019'
      && nam1981[1] === '2020',
    JSON.stringify({ rawLen: raw3824_1981.length, dedupLen: dedup3824_1981.length, nam1981 }));
}

console.log(`\ntest-2792-2794-2791-cap-de-nham: ${passed}/${passed + failed} ca dat`);
if (failed > 0) process.exit(1);
