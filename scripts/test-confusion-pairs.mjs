#!/usr/bin/env node
/**
 * Khoá từ điển mâu thuẫn HS (data/confusion-pairs.json + lib/confusion-pairs.js):
 *  1. Mã nào cũng phải sống trong biểu thuế hiện hành, trừ mục đã gắn cờ oldTariff.
 *  2. Alias không được là từ chung (kẻo "cảm biến" bắn cảnh báo cho mọi câu).
 *  3. Nhận diện theo tên hàng phải bắt đúng mục, và KHÔNG lan sang câu không liên quan.
 *  4. Mức cảnh báo: gợi ý đầu rơi vào mã DN hay khai sai → HIGH; vào mã HQ ấn định → CHECK.
 *  5. Không nơi nào phát ra nhãn GIR, kể cả girRule của nguồn do AI soạn.
 */
import './test-isolate-data.mjs';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const cp = require(join(ROOT, 'lib', 'confusion-pairs.js'));
const taxData = require(join(ROOT, 'data', 'tax.json'));
const doc = require(join(ROOT, 'data', 'confusion-pairs.json'));

let failed = 0;
function check(name, cond, detail = '') {
  if (cond) console.log(`  ✓ ${name}`);
  else {
    failed++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const prefixes = new Set();
for (const k of Object.keys(taxData)) if (/^\d{8}$/.test(k)) { prefixes.add(k.slice(0, 4)); prefixes.add(k.slice(0, 6)); prefixes.add(k); }

console.log('\n== Cấu trúc ==');
check('có ≥ 200 mục', doc.entries.length >= 200, String(doc.entries.length));
const ids = doc.entries.map((e) => e.id);
check('id duy nhất', new Set(ids).size === ids.length);
const missing = doc.entries.filter((e) => !e.nameVi || !e.aliases?.length || (!e.correctHs?.length && !e.legalBasisVi));
check('mục nào cũng có nameVi, alias, và correctHs hoặc legalBasisVi', missing.length === 0, missing.map((e) => e.id).join(' '));
const noDiacritics = doc.entries.filter((e) => e.origin === 'grok-deep' && /^[\x00-\x7f]+$/.test(e.nameVi) && !/^[A-Z][a-zA-Z /()-]+$/.test(e.nameVi));
check('tên tiếng Việt đã khôi phục dấu (mục grok-deep)', noDiacritics.length <= 3, noDiacritics.map((e) => `${e.id}:${e.nameVi}`).join(' | '));
check('mọi mục verified:false cho tới khi CEO duyệt (không tự bật)', doc.entries.every((e) => e.verified === false || e.verifiedBy), '');

console.log('\n== Mã HS ==');
const dead = [];
for (const e of doc.entries) {
  for (const c of [...e.correctHs, ...e.declaredHs, ...e.rules.map((r) => r.hs).filter(Boolean)]) {
    const d = cp.hsDigits(c);
    if (![4, 6, 8].includes(d.length)) dead.push(`${e.id}:${c}(độ dài)`);
    else if (!prefixes.has(d) && !e.oldTariff) dead.push(`${e.id}:${c}`);
  }
}
check('mã 4/6/8 số sống trong biểu thuế, mã cũ phải có cờ oldTariff', dead.length === 0, dead.slice(0, 15).join(', '));
const flagged = doc.entries.filter((e) => e.oldTariff);
check(`mục mã cũ có liệt kê oldTariffCodes (${flagged.length} mục)`, flagged.every((e) => e.oldTariffCodes?.length));

console.log('\n== Alias ==');
const generic = ['cảm biến', 'sensor', 'máy', 'van', 'robot', 'motor', 'động cơ', 'module', 'camera', 'relay', 'rơ le', 'bơm', 'máy in', 'laser'];
const bad = [];
for (const e of doc.entries) for (const a of e.aliases) if (generic.includes(a.toLowerCase()) || cp.fold(a).length < 4) bad.push(`${e.id}:"${a}"`);
check('không alias chung chung / quá ngắn', bad.length === 0, bad.join(', '));
const fam = {};
for (const e of doc.entries) for (const a of e.aliases) { const f = cp.fold(a); (fam[f] ||= []).push(e.id); }
const shared = Object.entries(fam).filter(([, l]) => new Set(l).size > 3);
check('một alias không thuộc quá 3 mục', shared.length === 0, shared.map(([a, l]) => `${a}→${[...new Set(l)].join('/')}`).slice(0, 8).join('; '));

console.log('\n== Nhận diện theo tên hàng ==');
const cases = [
  ['xi lanh khí nén SMC CQ2 hành trình 50mm', 'MT-049'],
  ['van điện từ 24VDC 5/2 Airtac 4V210', 'MT-042'],
  ['robot hút bụi lau nhà Xiaomi', 'MT-002'],
  ['biến tần Delta 2.2kW 3 pha', 'MT-012'],
  ['bộ lưu điện UPS 1000VA', 'MT-017'],
  ['máy cắt laser fiber 1500W CNC', 'MT-016'],
  ['cảm biến tiệm cận cảm ứng Omron E2E', 'MT-028'],
  ['đồng hồ thông minh Huawei Watch', 'MT-005'],
  ['tấm ốp bảo vệ gầm xe bảo vệ pin thép mangan Leapmotor A10', 'PT-13'],
];
for (const [q, id] of cases) {
  const hits = cp.matchByText(q).map((h) => h.entry.id);
  check(`"${q}" → ${id}`, hits.includes(id), `nhận ${hits.join(',') || '(không)'}`);
}
const noise = ['thép cuộn cán nguội 1.2mm', 'áo thun cotton nam', 'máy tính xách tay Dell', 'ống nhựa PVC phi 90', 'hạt nhựa PP nguyên sinh', 'cà phê rang xay 500g', 'ổ cắm điện 3 chấu'];
for (const q of noise) {
  const hits = cp.matchByText(q).map((h) => h.entry.id);
  check(`không lan: "${q}"`, hits.length === 0, `nhận ${hits.join(',')}`);
}

console.log('\n== Mức cảnh báo ==');
const high = cp.confusionAlertsFor('xi lanh khí nén Airtac', ['84818099', '84123100']);
check('xi lanh khí nén + gợi ý đầu 8481.80 → HIGH', high[0]?.id === 'MT-049' && high[0].severity === 'HIGH', JSON.stringify(high.map((a) => [a.id, a.severity])));
const ok = cp.confusionAlertsFor('xi lanh khí nén Airtac', ['84123100']);
check('xi lanh khí nén + gợi ý đầu 8412.31 → CHECK', ok[0]?.id === 'MT-049' && ok[0].severity === 'CHECK', JSON.stringify(ok.map((a) => [a.id, a.severity])));
check('cảnh báo mang tiêu chí phân biệt + mã hai phía', high[0] && high[0].essenceTestVi && high[0].correctHs.length && high[0].declaredHs.length);
const info = cp.confusionAlertsFor('thiết bị không tên', ['84798939']);
check('chỉ trùng mã DN hay khai (không khớp tên) → INFO, ≤ 3', info.every((a) => a.severity === 'INFO') && info.length <= 3, JSON.stringify(info.map((a) => a.id)));
check('không cảnh báo khi không khớp gì', cp.confusionAlertsFor('cà phê rang xay', ['09012120']).length === 0);
// CEO 10/10/2026: ốp gầm / bảo vệ pin bắt vào khung gầm — DN/AI hay khai 8708.29.95 (thân xe), đúng là 8708.99.6x
const guard = cp.confusionAlertsFor('tấm ốp bảo vệ gầm xe bảo vệ pin Leapmotor', ['87082995']);
check('ốp gầm + gợi ý đầu 8708.29.95 → PT-13 HIGH, tiêu chí "gắn vào đâu"', guard[0]?.id === 'PT-13' && guard[0].severity === 'HIGH' && /KHUNG GẦM/.test(guard[0].essenceTestVi), JSON.stringify(guard.map((a) => [a.id, a.severity])));
check('ốp gầm + gợi ý đầu 8708.99.62 → CHECK', cp.confusionAlertsFor('ốp gầm xe điện', ['87089962'])[0]?.severity === 'CHECK');
const dup = cp.confusionAlertsFor('robot hút bụi Xiaomi', ['85081100']);
check('mục MT và mục nhóm ngành cùng mặt hàng gộp thành một cảnh báo (alsoIds)', dup.filter((a) => a.matchedBy === 'text').length === 1 && (dup[0].alsoIds || []).length >= 1, JSON.stringify(dup.map((a) => [a.id, a.alsoIds])));
const review = doc.entries.filter((e) => e.needsReview);
check('mục nguồn ghi đáng ngờ có needsReview + reviewNoteVi', review.length >= 5 && review.every((e) => e.reviewNoteVi), review.map((e) => e.id).join(' '));

console.log('\n== GIR ==');
const sample = cp.getEntry('MT-049');
check('đầu ra không có trường girRulesApplied/basis tự gắn', sample && !('girRulesApplied' in sample) && !('basis' in sample) && !('girRuleVi' in sample) && !('girRule' in sample) && Boolean(doc.entries.find((e) => e.id === 'MT-049')?.girRule));
const withPrec = doc.entries.filter((e) => cp.getEntry(e.id).precedents.length).map((e) => e.id);
console.log(`  (thông tin) ${withPrec.length} mục nối được tiền lệ TB-TCHQ trong kho: ${withPrec.join(' ')}`);

console.log('\n== Tiền lệ TB-TCHQ sạch (chặn nhiễm chéo, khử trùng lặp, tự liên kết #2791) ==');
const precKey = (p) => `${p.hsCode}|${String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase()}|${p.year || ''}`;

const mt049Precs = cp.getEntry('MT-049')?.precedents || [];
check(
  'MT-049 có đúng 1 dòng 84123100|504/TB-TCHQ|2025 và không còn 30032000 (Daimenox)',
  mt049Precs.filter((p) => precKey(p) === '84123100|504/TB-TCHQ|2025').length === 1
    && !mt049Precs.some((p) => p.hsCode === '30032000' || /Daimenox/i.test(p.productName || '')),
  JSON.stringify(mt049Precs)
);

const bm13Precs = cp.getEntry('BM-13')?.precedents || [];
const bm13Nums = bm13Precs.map((p) => String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase());
check(
  'BM-13 đủ 3 số hiệu khác nhau (4978/TB-TCHQ, 4800/TB-TCHQ, 14061/TB-CHQ), không trùng 4800/TB-TCHQ, không còn 38249999',
  bm13Precs.length === 3
    && new Set(bm13Nums).size === 3
    && ['4978/TB-TCHQ', '4800/TB-TCHQ', '14061/TB-CHQ'].every((n) => bm13Nums.includes(n))
    && !bm13Precs.some((p) => p.hsCode === '38249999')
    && bm13Precs.every((p) => /^853[78]/.test(cp.hsDigits(p.hsCode))),
  JSON.stringify(bm13Precs)
);

const pt03Precs = cp.getEntry('PT-03')?.precedents || [];
check(
  'PT-03 chỉ còn đúng 2 dòng (1056/TB-TCHQ năm 2018 và 1055/TB-TCHQ năm 2018), không trùng 1055/TB-TCHQ year null',
  pt03Precs.length === 2
    && pt03Precs.some((p) => p.tbTchqNumber === '1056/TB-TCHQ' && Number(p.year) === 2018)
    && pt03Precs.some((p) => p.tbTchqNumber === '1055/TB-TCHQ' && Number(p.year) === 2018)
    && !pt03Precs.some((p) => p.tbTchqNumber === '1055/TB-TCHQ' && p.year == null),
  JSON.stringify(pt03Precs)
);

const dd02Precs = cp.getEntry('DD-02')?.precedents || [];
check(
  'DD-02 đủ 3 tiền lệ đều thuộc 850440, không còn 17029099 hay 69041000',
  dd02Precs.length === 3
    && dd02Precs.every((p) => cp.hsDigits(p.hsCode).startsWith('850440'))
    && !dd02Precs.some((p) => p.hsCode === '17029099' || p.hsCode === '69041000'),
  JSON.stringify(dd02Precs)
);

const cb10Precs = cp.getEntry('CB-10')?.precedents || [];
check(
  'CB-10 chỉ còn 85365061 (3387/TB-TCHQ năm 2024), không còn 20099010',
  cb10Precs.length === 1
    && cb10Precs[0].hsCode === '85365061'
    && cb10Precs[0].tbTchqNumber === '3387/TB-TCHQ'
    && Number(cb10Precs[0].year) === 2024
    && !cb10Precs.some((p) => p.hsCode === '20099010'),
  JSON.stringify(cb10Precs)
);

for (const [id, badHs] of [['DD-03', '38249999'], ['DD-04', '27101990'], ['DM-14', '30039000'], ['GG-02', '38249999']]) {
  const precs = cp.getEntry(id)?.precedents || [];
  check(
    `${id} còn tiền lệ hợp lệ và không còn ${badHs}`,
    precs.length > 0 && !precs.some((p) => p.hsCode === badHs),
    JSON.stringify(precs)
  );
}

const kk14Precs = cp.getEntry('KK-14')?.precedents || [];
check(
  'KK-14 giữ được 82090000|1967/TB-TCHQ|2018 (không hiểu nhầm số hiệu 1967 là năm)',
  kk14Precs.length === 1 && precKey(kk14Precs[0]) === '82090000|1967/TB-TCHQ|2018',
  JSON.stringify(kk14Precs)
);

const crossChapterBad = [];
const dupKeyBad = [];
const undatedDupBad = [];
for (const raw of doc.entries) {
  const entry = cp.getEntry(raw.id);
  const precs = entry?.precedents || [];
  const chs = new Set((raw.chapters || []).map((c) => String(c).padStart(2, '0')));
  for (const h of [...(raw.correctHs || []), ...(raw.declaredHs || [])]) {
    const d = cp.hsDigits(h);
    if (d.length >= 2) chs.add(d.slice(0, 2));
  }
  const seen = new Set();
  const datedPairs = new Set();
  for (const p of precs) {
    if (p.year != null && Number(p.year) > 0) {
      datedPairs.add(`${p.hsCode}|${String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase()}`);
    }
  }
  for (const p of precs) {
    const d = cp.hsDigits(p.hsCode);
    if (chs.size > 0 && (d.length < 2 || !chs.has(d.slice(0, 2)))) {
      crossChapterBad.push(`${raw.id}:${precKey(p)}`);
    }
    const k = precKey(p);
    if (seen.has(k)) dupKeyBad.push(`${raw.id}:${k}`);
    seen.add(k);
    const pair = `${p.hsCode}|${String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase()}`;
    if (p.year == null && datedPairs.has(pair)) undatedDupBad.push(`${raw.id}:${pair}`);
  }
}
check(`toàn kho ${doc.entries.length} mục: 0 tiền lệ rơi ra ngoài chương hợp lệ`, crossChapterBad.length === 0, crossChapterBad.slice(0, 10).join(', '));
check(`toàn kho ${doc.entries.length} mục: 0 dòng tiền lệ trùng khoá hsCode|tbTchqNumber|year`, dupKeyBad.length === 0, dupKeyBad.slice(0, 10).join(', '));
check(`toàn kho ${doc.entries.length} mục: 0 dòng year null trùng hsCode|tbTchqNumber với dòng đã có năm`, undatedDupBad.length === 0, undatedDupBad.slice(0, 10).join(', '));

for (const id of ['EL-05', 'MT-025', 'MT-030', 'OQ-05']) {
  const precs = cp.getEntry(id)?.precedents || [];
  check(
    `${id} tự liên kết được tiền lệ cùng mã/tên hàng (autoLinkedByHs=true)`,
    precs.length >= 1 && precs.every((p) => p.autoLinkedByHs === true),
    JSON.stringify(precs)
  );
}

const bv01Precs = cp.getEntry('BV-01')?.precedents || [];
check(
  'ca chặn nhiễu cấu tạo: BV-01 không kéo nhầm 4164/TB-TCHQ (Họng ga xe máy)',
  !bv01Precs.some((p) => String(p.tbTchqNumber || '').includes('4164/TB-TCHQ') || /họng ga xe máy/i.test(p.productName || '')),
  JSON.stringify(bv01Precs)
);

const mt026Precs = cp.getEntry('MT-026')?.precedents || [];
check(
  'ca chặn nhiễu cấu tạo: MT-026 không kéo nhầm 3609/TB-TCHQ (Electric Actuator)',
  !mt026Precs.some((p) => String(p.tbTchqNumber || '').includes('3609/TB-TCHQ') || /electric actuator/i.test(p.productName || '')),
  JSON.stringify(mt026Precs)
);

console.log('\n== Xếp hạng tra cứu theo bậc bằng chứng và tiền tố dài nhất (#2794 Mục 1b) ==');
// 1. Bảo toàn tuyệt đối thứ tự nội bộ của matchByHs / matchByText (cho lib/tim-truoc.js và lib/so-tay-cau-hoi.js)
const rawHs8537 = cp.matchByHs('85371019');
check(
  'matchByHs(85371019) giữ nguyên thứ tự mảng gốc (BM-01 đầu, BM-06 thứ 5)',
  rawHs8537.length >= 36 && rawHs8537[0]?.entry?.id === 'BM-01' && rawHs8537[4]?.entry?.id === 'BM-06',
  JSON.stringify(rawHs8537.slice(0, 6).map((h) => [h.entry.id, h.side, h.prefix]))
);
check(
  'matchByHs(85364990) giữ nguyên prefix gốc cho MT-037 (không đổi hành vi nội bộ)',
  cp.matchByHs('85364990').find((h) => h.entry.id === 'MT-037')?.prefix === '853649'
);
check(
  'matchByText giữ nguyên thứ tự gốc cho "bộ điều khiển PLC", "bộ điều khiển lập trình", "cảm biến quang", "biến tần"',
  JSON.stringify(cp.matchByText('bộ điều khiển PLC').map((h) => h.entry.id)) === JSON.stringify(['MT-014'])
    && JSON.stringify(cp.matchByText('bộ điều khiển lập trình').map((h) => h.entry.id)) === JSON.stringify(['BM-06', 'MT-014'])
    && JSON.stringify(cp.matchByText('cảm biến quang').map((h) => h.entry.id)) === JSON.stringify(['CB-08', 'MT-010', 'MT-031'])
    && JSON.stringify(cp.matchByText('biến tần').map((h) => h.entry.id)) === JSON.stringify(['MD-06', 'MT-012'])
);

// 2. Bậc bằng chứng evidenceTierOf (3 > 2 > 1 > 0, kể cả giả lập verified=true)
const tVerified = cp.evidenceTierOf({ verified: true, origin: 'grok-deep', sourceRefs: [] }, 0);
const tAgent = cp.evidenceTierOf({ verified: false, origin: 'agent-evidence', sourceRefs: [] }, 3);
const tRef = cp.evidenceTierOf({ verified: false, origin: 'grok-mt', sourceRefs: [{ reference: '3681/HQHCM-TXNK' }] }, 0);
const tPrec = cp.evidenceTierOf({ verified: false, origin: 'grok-deep', sourceRefs: [] }, 1);
const tMt = cp.evidenceTierOf({ verified: false, origin: 'grok-mt', sourceRefs: [] }, 0);
const tDeep = cp.evidenceTierOf({ verified: false, origin: 'grok-deep', sourceRefs: [] }, 0);
check(
  'evidenceTierOf phân 4 bậc chuẩn: verified(3) > agent-evidence/sourceRefs/precedents(2) > grok-mt(1) > grok-deep(0)',
  tVerified === 3 && tAgent === 2 && tRef === 2 && tPrec === 2 && tMt === 1 && tDeep === 0
    && tVerified > tAgent && tAgent > tMt && tMt > tDeep,
  JSON.stringify({ tVerified, tAgent, tRef, tPrec, tMt, tDeep })
);

// 3. lookupByHs('85371019')
const lk8537 = cp.lookupByHs('85371019');
const idxBm13 = lk8537.findIndex((e) => e.id === 'BM-13');
const idxMt027 = lk8537.findIndex((e) => e.id === 'MT-027');
const idxMt014 = lk8537.findIndex((e) => e.id === 'MT-014');
const idxBm06 = lk8537.findIndex((e) => e.id === 'BM-06');
const idxBm01 = lk8537.findIndex((e) => e.id === 'BM-01');
const idxBm04 = lk8537.findIndex((e) => e.id === 'BM-04');
check(
  'lookupByHs(85371019): Top 1 là BM-13 (correct, 85371019, 3 tiền lệ)',
  lk8537[0]?.id === 'BM-13'
    && lk8537[0].side === 'correct'
    && lk8537[0].matchedPrefix === '85371019'
    && lk8537[0].precedents.length === 3,
  JSON.stringify(lk8537.slice(0, 5).map((e) => [e.id, e.side, e.matchedPrefix, e.origin, e.precedents.length, e.sourceRefs.length]))
);
check(
  'lookupByHs(85371019): MT-027 (tier 2 có CV sourceRef) đứng #2, MT-014 (tier 1 grok-mt) đứng #3, BM-06 (tier 0 grok-deep) đứng sau cả BM-13 và MT-014',
  idxBm13 === 0
    && idxMt027 === 1 && lk8537[1].side === 'correct' && lk8537[1].matchedPrefix === '85371019'
    && idxMt014 === 2 && lk8537[2].side === 'correct' && lk8537[2].matchedPrefix === '85371019'
    && idxBm06 > idxBm13 && idxBm06 > idxMt014 && idxBm06 === 4,
  JSON.stringify({ idxBm13, idxMt027, idxMt014, idxBm06, top5: lk8537.slice(0, 5).map((e) => e.id) })
);
const prefixLens = lk8537.map((e) => e.matchedPrefix.length);
const monoLens = prefixLens.every((len, i) => i === 0 || prefixLens[i - 1] >= len);
check(
  'lookupByHs(85371019): mọi mục khớp 8 số đứng trước 6 số, 6 số đứng trước 4 số (BM-01 và BM-04 ở nhóm 4 số cuối)',
  monoLens
    && lk8537[idxBm01]?.matchedPrefix === '8537'
    && lk8537[idxBm04]?.matchedPrefix === '8537'
    && idxBm01 > idxBm06 && idxBm04 > idxBm06,
  JSON.stringify({ monoLens, idxBm01, idxBm04, pBm01: lk8537[idxBm01]?.matchedPrefix, pBm04: lk8537[idxBm04]?.matchedPrefix })
);
check(
  'lookupByHs biên độ dài: mã ngắn hơn minPrefix trả rỗng, minPrefix=6 lọc bỏ mục 4 số',
  cp.lookupByHs('853').length === 0
    && cp.lookupByHs('85371019', { minPrefix: 6 }).every((e) => e.matchedPrefix.length >= 6)
);

// 4. lookupByText
const lkPlc1 = cp.lookupByText('bộ điều khiển PLC');
const lkPlcBare = cp.lookupByText('PLC');
const lkPlcLapTrinh = cp.lookupByText('bộ điều khiển lập trình');
const lkCpuPlc = cp.lookupByText('CPU PLC');
const lkMoRongPlc = cp.lookupByText('module mở rộng PLC');
const lkQuang = cp.lookupByText('cảm biến quang');
const lkBienTan = cp.lookupByText('biến tần');
check(
  'lookupByText("bộ điều khiển PLC") trả MT-014 và lookupByText("PLC") trả rỗng (không có alias 3 ký tự)',
  lkPlc1[0]?.id === 'MT-014' && lkPlcBare.length === 0,
  JSON.stringify({ lkPlc1: lkPlc1.map((e) => e.id), lkPlcBare: lkPlcBare.map((e) => e.id) })
);
check(
  'lookupByText("bộ điều khiển lập trình") và "CPU PLC": MT-014 (grok-mt) đứng trước BM-06 (grok-deep chưa kiểm chứng)',
  lkPlcLapTrinh[0]?.id === 'MT-014' && lkPlcLapTrinh[1]?.id === 'BM-06'
    && lkCpuPlc[0]?.id === 'MT-014' && lkCpuPlc[1]?.id === 'BM-06',
  JSON.stringify({ lapTrinh: lkPlcLapTrinh.map((e) => e.id), cpuPlc: lkCpuPlc.map((e) => e.id) })
);
check(
  'lookupByText ưu tiên tier >= 2 trên grok-deep tier 0 ("module mở rộng PLC", "cảm biến quang", "biến tần")',
  lkMoRongPlc[0]?.id === 'BM-13' && lkMoRongPlc[1]?.id === 'BM-05'
    && lkQuang[0]?.id === 'MT-010' && lkQuang[1]?.id === 'MT-031' && lkQuang[2]?.id === 'CB-08'
    && lkBienTan[0]?.id === 'MT-012' && lkBienTan[1]?.id === 'MD-06',
  JSON.stringify({
    moRong: lkMoRongPlc.map((e) => e.id),
    quang: lkQuang.map((e) => e.id),
    bienTan: lkBienTan.map((e) => e.id),
  })
);

// 5. Tiền tố dài nhất trên 13 cặp đa độ dài tiền tố cùng phía + xuyên phía
const lk85364990 = cp.lookupByHs('85364990');
const mt37On90 = lk85364990.find((e) => e.id === 'MT-037');
const mt38On90 = lk85364990.find((e) => e.id === 'MT-038');
const mt37On91 = cp.lookupByHs('85364191').find((e) => e.id === 'MT-037');
const mt36On61 = cp.lookupByHs('85365061').find((e) => e.id === 'MT-036');
check(
  'tiền tố dài nhất: MT-037/MT-038 trên 85364990, MT-037 trên 85364191, MT-036 trên 85365061 đều trả đủ 8 số',
  mt37On90?.matchedPrefix === '85364990' && mt38On90?.matchedPrefix === '85364990'
    && mt37On91?.matchedPrefix === '85364191'
    && mt36On61?.matchedPrefix === '85365061'
    && ['MT-037', 'MT-038'].includes(lk85364990[0]?.id)
    && ['MT-037', 'MT-038'].includes(lk85364990[1]?.id),
  JSON.stringify({
    mt37On90: mt37On90?.matchedPrefix,
    mt38On90: mt38On90?.matchedPrefix,
    mt37On91: mt37On91?.matchedPrefix,
    mt36On61: mt36On61?.matchedPrefix,
  })
);

const sameSidePrefixBad = [];
let sameSidePairCount = 0;
for (const e of doc.entries) {
  for (const arr of [e.correctHs || [], e.declaredHs || []]) {
    const ds = arr.map(cp.hsDigits).filter((p) => p.length >= 4);
    for (let i = 0; i < ds.length; i++) {
      for (let j = i + 1; j < ds.length; j++) {
        if (ds[j].length > ds[i].length && ds[j].startsWith(ds[i])) {
          sameSidePairCount += 1;
          const hit = cp.lookupByHs(ds[j]).find((x) => x.id === e.id);
          if (!hit || hit.matchedPrefix !== ds[j]) {
            sameSidePrefixBad.push(`${e.id}:${ds[j]}->${hit?.matchedPrefix || 'null'}`);
          }
        }
      }
    }
  }
}
check(
  `toàn bộ ${sameSidePairCount} cặp đa độ dài tiền tố cùng phía đều khớp tiền tố dài nhất 8 số`,
  sameSidePairCount >= 13 && sameSidePrefixBad.length === 0,
  sameSidePrefixBad.join(', ')
);

const mt005Cross = cp.lookupByHs('85176210').find((e) => e.id === 'MT-005');
check(
  'xuyên phía: tiền tố dài hơn ở declared thắng tiền tố ngắn hơn ở correct (MT-005 trên 85176210 → declared:851762)',
  mt005Cross?.side === 'declared' && mt005Cross?.matchedPrefix === '851762',
  JSON.stringify(mt005Cross && [mt005Cross.side, mt005Cross.matchedPrefix])
);

// 6. Gọi trực tiếp handler api/dataset.js (không mở server mạng)
const datasetHandler = require(join(ROOT, 'api', 'dataset.js'));
const prevApiToken = process.env.HS_API_TOKEN;
process.env.HS_API_TOKEN = 'test-confusion-pairs-rank-token';
async function callConfusionDataset(query) {
  const res = {
    statusCode: 0,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    getHeader(k) { return this.headers[k]; },
    removeHeader(k) { delete this.headers[k]; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  await datasetHandler(
    {
      method: 'GET',
      url: `/api/dataset?${new URLSearchParams({ resource: 'confusion_pairs', ...query })}`,
      query: { resource: 'confusion_pairs', ...query },
      headers: { authorization: 'Bearer test-confusion-pairs-rank-token' },
    },
    res
  );
  return res;
}
try {
  const rApiHs = await callConfusionDataset({ hs: '85371019' });
  const apiHsIds = (rApiHs.body?.entries || []).map((e) => e.id);
  check(
    'GET /api/dataset?resource=confusion_pairs&hs=85371019 trả BM-13 #1, MT-027 #2, MT-014 #3, BM-06 sau MT-014 (#5)',
    rApiHs.statusCode === 200
      && rApiHs.body?.found === true
      && apiHsIds[0] === 'BM-13'
      && apiHsIds[1] === 'MT-027'
      && apiHsIds[2] === 'MT-014'
      && apiHsIds.indexOf('BM-06') > apiHsIds.indexOf('MT-014'),
    JSON.stringify({ status: rApiHs.statusCode, top6: apiHsIds.slice(0, 6) })
  );

  const rApiQPlc = await callConfusionDataset({ q: 'bộ điều khiển lập trình' });
  const rApiQCpu = await callConfusionDataset({ q: 'CPU PLC' });
  const rApiQMod = await callConfusionDataset({ q: 'module mở rộng PLC' });
  const rApiQCtrl = await callConfusionDataset({ q: 'bộ điều khiển PLC' });
  check(
    'GET /api/dataset?resource=confusion_pairs&q=... xếp MT-014 trên BM-06 và BM-13 trên BM-05',
    rApiQPlc.statusCode === 200
      && rApiQPlc.body?.entries?.[0]?.id === 'MT-014'
      && rApiQPlc.body?.entries?.[1]?.id === 'BM-06'
      && rApiQCpu.statusCode === 200
      && rApiQCpu.body?.entries?.[0]?.id === 'MT-014'
      && rApiQCpu.body?.entries?.[1]?.id === 'BM-06'
      && rApiQMod.statusCode === 200
      && rApiQMod.body?.entries?.[0]?.id === 'BM-13'
      && rApiQMod.body?.entries?.[1]?.id === 'BM-05'
      && rApiQCtrl.statusCode === 200
      && rApiQCtrl.body?.entries?.[0]?.id === 'MT-014',
    JSON.stringify({
      lapTrinh: rApiQPlc.body?.entries?.map((e) => e.id),
      cpu: rApiQCpu.body?.entries?.map((e) => e.id),
      mod: rApiQMod.body?.entries?.map((e) => e.id),
      ctrl: rApiQCtrl.body?.entries?.map((e) => e.id),
    })
  );

  const rApi8536 = await callConfusionDataset({ hs: '85364990' });
  const top2_8536 = (rApi8536.body?.entries || []).slice(0, 2);
  check(
    'GET /api/dataset?resource=confusion_pairs&hs=85364990 trả MT-037 và MT-038 đầu bảng với matchedPrefix=85364990',
    rApi8536.statusCode === 200
      && top2_8536.length === 2
      && top2_8536.every((e) => ['MT-037', 'MT-038'].includes(e.id) && e.matchedPrefix === '85364990'),
    JSON.stringify(top2_8536.map((e) => [e.id, e.matchedPrefix]))
  );

  console.log('\n== Cặp dễ nhầm đèn bàn LED 9405.21 vs 9405.42 và 8513.10 (#2776: NT-10, NT-11) ==');
  const nt10 = cp.getEntry('NT-10');
  const nt11 = cp.getEntry('NT-11');
  check(
    'NT-10 và NT-11 tồn tại, group=noi-that-do-choi, origin=agent-evidence, verified=false, có sourceRefs pháp lý chuẩn',
    Boolean(nt10 && nt11)
      && nt10.group === 'noi-that-do-choi' && nt11.group === 'noi-that-do-choi'
      && nt10.origin === 'agent-evidence' && nt11.origin === 'agent-evidence'
      && nt10.verified === false && nt11.verified === false
      && nt10.sourceRefs.length >= 2 && nt11.sourceRefs.length >= 2,
    JSON.stringify({ nt10: nt10 && [nt10.group, nt10.origin, nt10.verified, nt10.sourceRefs.length], nt11: nt11 && [nt11.group, nt11.origin, nt11.verified, nt11.sourceRefs.length] })
  );
  check(
    'NT-10 và NT-11 đúng hai phía mã HS sống trong data/tax.json',
    JSON.stringify(nt10?.correctHs) === JSON.stringify(['9405.21.90', '9405.21.10'])
      && JSON.stringify(nt10?.declaredHs) === JSON.stringify(['9405.42.90', '9405.49.90'])
      && JSON.stringify(nt11?.correctHs) === JSON.stringify(['9405.21.90'])
      && JSON.stringify(nt11?.declaredHs) === JSON.stringify(['8513.10.90', '9405.42.90'])
      && [...nt10.correctHs, ...nt10.declaredHs, ...nt11.correctHs, ...nt11.declaredHs].every((c) => Boolean(taxData[cp.hsDigits(c)])),
    JSON.stringify({ nt10: [nt10?.correctHs, nt10?.declaredHs], nt11: [nt11?.correctHs, nt11?.declaredHs] })
  );

  const lk8513 = cp.lookupByHs('85131090');
  check(
    'lookupByHs(85131090): trước rỗng 0 → nay có NT-11 đứng #1 với matchedPrefix=85131090',
    lk8513.length >= 1
      && lk8513[0]?.id === 'NT-11'
      && lk8513[0].matchedPrefix === '85131090'
      && lk8513[0].side === 'declared',
    JSON.stringify(lk8513.map((e) => [e.id, e.side, e.matchedPrefix]))
  );

  const lk940521 = cp.lookupByHs('94052190');
  const ids940521 = lk940521.map((e) => e.id);
  const top2_940521 = lk940521.slice(0, 2);
  check(
    'lookupByHs(94052190): NT-10 và NT-11 đứng top #1, #2 (matchedPrefix=94052190, cao hơn EL-10 và EL-18 bậc 4 số)',
    top2_940521.length === 2
      && ['NT-10', 'NT-11'].every((id) => top2_940521.some((e) => e.id === id && e.side === 'correct' && e.matchedPrefix === '94052190'))
      && ids940521.indexOf('EL-10') >= 2
      && ids940521.indexOf('EL-18') >= 2,
    JSON.stringify(lk940521.map((e) => [e.id, e.side, e.matchedPrefix]))
  );

  const lkTextDenBanPin = cp.lookupByText('đèn bàn LED pin sạc');
  const idsTextDenBanPin = lkTextDenBanPin.map((e) => e.id);
  check(
    'lookupByText("đèn bàn LED pin sạc") trả đủ NT-11 và NT-10',
    idsTextDenBanPin.includes('NT-10') && idsTextDenBanPin.includes('NT-11'),
    JSON.stringify(lkTextDenBanPin.map((e) => [e.id, e.matchedAlias]))
  );
  check(
    'lookupByText phủ đủ biến thể tiếng Việt có dấu, không dấu và tiếng Anh cho NT-10 và NT-11',
    cp.lookupByText('đèn đầu giường LED').some((e) => e.id === 'NT-10')
      && cp.lookupByText('đèn cây đứng sàn').some((e) => e.id === 'NT-10')
      && cp.lookupByText('bedside lamp LED').some((e) => e.id === 'NT-10')
      && cp.lookupByText('đèn silicone hình thú LED').some((e) => e.id === 'NT-11')
      && cp.lookupByText('đèn xách tay pin LED').some((e) => e.id === 'NT-11')
      && cp.lookupByText('portable LED lamp').some((e) => e.id === 'NT-11')
      && cp.lookupByText('rechargeable table lamp').some((e) => e.id === 'NT-11')
  );
  check(
    'ca ngược sạch: NT-10 và NT-11 không kích hoạt trên laptop xách tay, pin dự phòng hay bóng đèn LED rời',
    ['máy tính xách tay Dell', 'cục pin sạc dự phòng 10000mAh', 'bóng đèn LED đuôi E27']
      .every((q) => !cp.lookupByText(q).some((e) => e.id === 'NT-10' || e.id === 'NT-11'))
  );

  const alertPin8513 = cp.confusionAlertsFor('đèn bàn LED pin sạc', ['85131090']);
  const alertPin9405 = cp.confusionAlertsFor('đèn bàn LED pin sạc', ['94052190']);
  const alertDesk42 = cp.confusionAlertsFor('đèn bàn LED', ['94054290']);
  check(
    'confusionAlertsFor: đèn bàn LED pin sạc + 85131090 → HIGH (NT-11, alsoIds NT-10), + 94052190 → CHECK; đèn bàn LED + 94054290 → HIGH (NT-10)',
    alertPin8513[0]?.id === 'NT-11' && alertPin8513[0].severity === 'HIGH' && (alertPin8513[0].alsoIds || []).includes('NT-10')
      && alertPin9405[0]?.id === 'NT-11' && alertPin9405[0].severity === 'CHECK'
      && alertDesk42[0]?.id === 'NT-10' && alertDesk42[0].severity === 'HIGH',
    JSON.stringify({
      a8513: alertPin8513.map((a) => [a.id, a.severity, a.alsoIds]),
      a9405: alertPin9405.map((a) => [a.id, a.severity, a.alsoIds]),
      a42: alertDesk42.map((a) => [a.id, a.severity]),
    })
  );

  const ntBadPrecs = [];
  for (const [entry, allowedChs] of [[nt10, new Set(['94'])], [nt11, new Set(['85', '94'])]]) {
    for (const p of entry?.precedents || []) {
      const ch = cp.hsDigits(p.hsCode).slice(0, 2);
      if (!allowedChs.has(ch)) ntBadPrecs.push(`${entry.id}:${p.hsCode}`);
    }
  }
  check(
    'NT-10 và NT-11 sạch 0 tiền lệ sai chương (không nhiễm chéo)',
    ntBadPrecs.length === 0,
    JSON.stringify({ nt10: nt10?.precedents, nt11: nt11?.precedents, bad: ntBadPrecs })
  );

  const rApi8513 = await callConfusionDataset({ hs: '85131090' });
  const rApi940521 = await callConfusionDataset({ hs: '94052190' });
  const rApiDenBanPin = await callConfusionDataset({ q: 'đèn bàn LED pin sạc' });
  const apiIds940521 = (rApi940521.body?.entries || []).map((e) => e.id);
  const apiIdsDenBanPin = (rApiDenBanPin.body?.entries || []).map((e) => e.id);
  check(
    'GET /api/dataset?resource=confusion_pairs&hs=85131090 trả NT-11 đứng #1',
    rApi8513.statusCode === 200
      && rApi8513.body?.found === true
      && rApi8513.body?.entries?.[0]?.id === 'NT-11',
    JSON.stringify({ status: rApi8513.statusCode, ids: (rApi8513.body?.entries || []).map((e) => e.id) })
  );
  check(
    'GET /api/dataset?resource=confusion_pairs&hs=94052190 trả NT-10 và NT-11 đứng top #1, #2 (trước EL-10, EL-18)',
    rApi940521.statusCode === 200
      && rApi940521.body?.found === true
      && ['NT-10', 'NT-11'].every((id) => apiIds940521.slice(0, 2).includes(id))
      && apiIds940521.indexOf('EL-10') >= 2
      && apiIds940521.indexOf('EL-18') >= 2,
    JSON.stringify({ status: rApi940521.statusCode, ids: apiIds940521 })
  );
  check(
    'GET /api/dataset?resource=confusion_pairs&q=đèn bàn LED pin sạc trả đủ NT-10 và NT-11',
    rApiDenBanPin.statusCode === 200
      && rApiDenBanPin.body?.found === true
      && apiIdsDenBanPin.includes('NT-10')
      && apiIdsDenBanPin.includes('NT-11'),
    JSON.stringify({ status: rApiDenBanPin.statusCode, ids: apiIdsDenBanPin })
  );
} finally {
  if (prevApiToken === undefined) delete process.env.HS_API_TOKEN;
  else process.env.HS_API_TOKEN = prevApiToken;
}

console.log('\n== Hồi quy chỉ mục hóa: ranh giới từ, chống đột biến, _reset và tốc độ (#1830 P1a) ==');
// (a) Ranh giới từ chính xác của matchByText
const mStart = cp.matchByText('biến tần Delta 2.2kW');
const mMid = cp.matchByText('tủ điều khiển có biến tần công nghiệp');
const mEnd = cp.matchByText('tủ điện lắp biến tần');
const mMulti = cp.matchByText('thiết bị bộ-điều/khiển(lập_trình) công nghiệp');
check(
  'matchByText khớp chính xác đầu/giữa/cuối câu và cụm đa từ sau khi chuẩn hóa dấu câu',
  mStart.some((h) => h.entry.id === 'MT-012' && h.matchedAlias === 'bien tan')
    && mMid.some((h) => h.entry.id === 'MT-012' && h.matchedAlias === 'bien tan')
    && mEnd.some((h) => h.entry.id === 'MT-012' && h.matchedAlias === 'bien tan')
    && JSON.stringify(mMulti.map((h) => h.entry.id)) === JSON.stringify(['BM-06', 'MT-014']),
  JSON.stringify({
    start: mStart.map((h) => [h.entry.id, h.matchedAlias]),
    mid: mMid.map((h) => [h.entry.id, h.matchedAlias]),
    end: mEnd.map((h) => [h.entry.id, h.matchedAlias]),
    multi: mMulti.map((h) => [h.entry.id, h.matchedAlias]),
  })
);
const partialWords = ['xbiến tần', 'biến tầnx', '123biến tần', 'biến tần456', 'biếntần', 'xilanhkhinen', 'ABCxi lanh khí nén', 'xi lanh2025 khí nén'];
const partialHits = partialWords.filter((q) => cp.matchByText(q).length > 0);
check(
  'matchByText không khớp một phần từ khi dính chữ cái hoặc chữ số',
  partialHits.length === 0,
  partialHits.join(', ')
);
const boundaryFallback = cp.matchByText('xi lanh khí nén2025');
check(
  'matchByText tôn trọng ranh giới từ cuối cụm ("xi lanh khí nén2025" không khớp "xi lanh khi nen", chỉ lùi về "xi lanh khi")',
  boundaryFallback.length === 1
    && boundaryFallback[0].entry.id === 'MT-049'
    && boundaryFallback[0].matchedAlias === 'xi lanh khi',
  JSON.stringify(boundaryFallback.map((h) => [h.entry.id, h.matchedAlias]))
);
const emptyInputs = ['', '   ', '---///...!!!', null, undefined];
check(
  'matchByText trả rỗng an toàn với chuỗi rỗng, khoảng trắng, chỉ dấu câu hoặc null/undefined',
  emptyInputs.every((q) => cp.matchByText(q).length === 0)
);
const firstHit = mStart[0];
check(
  'matchByText giữ nguyên hình dạng entry (_aliases gồm text + RegExp, _correct, _declared)',
  Boolean(firstHit && firstHit.entry)
    && Array.isArray(firstHit.entry._aliases)
    && firstHit.entry._aliases.every((a) => typeof a.text === 'string' && a.re instanceof RegExp)
    && Array.isArray(firstHit.entry._correct)
    && Array.isArray(firstHit.entry._declared)
);

// (b) Chống đột biến getEntry(id).precedents
const bm13First = cp.getEntry('BM-13');
const bm13Snap = JSON.stringify(bm13First.precedents);
bm13First.precedents[0].hsCode = '00000000';
bm13First.precedents[0].productName = 'DA_BI_SUA';
bm13First.precedents.push({ hsCode: '99999999', tbTchqNumber: 'FAKE/TB' });
const bm13Second = cp.getEntry('BM-13');
const el05First = cp.getEntry('EL-05');
const el05Snap = JSON.stringify(el05First.precedents);
el05First.precedents[0].autoLinkedByHs = false;
el05First.precedents.push({ hsCode: '99999999' });
const el05Second = cp.getEntry('EL-05');
check(
  'getEntry(id).precedents trả bản sao nông an toàn (push hoặc sửa phần tử không làm bẩn bộ đệm)',
  JSON.stringify(bm13Second.precedents) === bm13Snap
    && bm13Second.precedents !== bm13First.precedents
    && JSON.stringify(el05Second.precedents) === el05Snap
    && el05Second.precedents !== el05First.precedents
);

// (c) cp._reset() nạp lại sạch hoàn toàn và cho kết quả giống hệt
const snapshotState = () => JSON.stringify({
  bm13: cp.getEntry('BM-13'),
  el05: cp.getEntry('EL-05'),
  mt049: cp.getEntry('MT-049'),
  matchText: cp.matchByText('xi lanh khí nén SMC').map((h) => [h.entry.id, h.matchedAlias]),
  lookupText: cp.lookupByText('đèn bàn LED pin sạc'),
  matchHs: cp.matchByHs('85371019').map((h) => [h.entry.id, h.side, h.prefix]),
  lookupHs: cp.lookupByHs('85371019'),
  alerts: cp.confusionAlertsFor('xi lanh khí nén Airtac', ['84818099']),
  stats: cp.stats(),
});
const beforeReset = snapshotState();
cp._reset();
const afterReset = snapshotState();
check(
  'cp._reset() xóa sạch chỉ mục/bộ đệm và nạp lại cho kết quả giống hệt',
  afterReset === beforeReset
);

// (d) Ngưỡng tốc độ an toàn CI
const NGUONG_MATCH_400_MS = process.env.CI ? 400 : 120;
const NGUONG_GET_ALL_MS = process.env.CI ? 500 : 150;
const matchBenchQueries = [
  'xi lanh khí nén SMC CQ2 hành trình 50mm',
  'van điện từ 24VDC 5/2 Airtac 4V210',
  'robot hút bụi lau nhà Xiaomi',
  'biến tần Delta 2.2kW 3 pha',
  'bộ lưu điện UPS 1000VA',
  'máy cắt laser fiber 1500W CNC',
  'cảm biến tiệm cận cảm ứng Omron E2E',
  'đồng hồ thông minh Huawei Watch',
  'tấm ốp bảo vệ gầm xe bảo vệ pin thép mangan Leapmotor A10',
  'đèn bàn LED pin sạc tích điện',
  'bộ điều khiển lập trình PLC công nghiệp',
  'module mở rộng PLC ngõ vào số',
  'thép cuộn cán nguội 1.2mm',
  'áo thun cotton nam',
  'máy tính xách tay Dell',
  'ống nhựa PVC phi 90',
  'hạt nhựa PP nguyên sinh',
  'cà phê rang xay 500g',
  'ổ cắm điện 3 chấu',
  'máy bơm nước ly tâm trục ngang thân gang',
];
const tMatch0 = performance.now();
for (let round = 0; round < 20; round++) {
  for (let j = 0; j < matchBenchQueries.length; j++) {
    cp.matchByText(matchBenchQueries[j]);
  }
}
const match400Ms = performance.now() - tMatch0;
check(
  `tốc độ matchByText 400 lượt < ${NGUONG_MATCH_400_MS} ms (đo ${match400Ms.toFixed(1)} ms)`,
  match400Ms < NGUONG_MATCH_400_MS,
  `${match400Ms.toFixed(1)} ms >= ${NGUONG_MATCH_400_MS} ms`
);

const tGetAll0 = performance.now();
for (let i = 0; i < doc.entries.length; i++) {
  cp.getEntry(doc.entries[i].id);
}
const getAllMs = performance.now() - tGetAll0;
check(
  `tốc độ getEntry toàn kho (${doc.entries.length} mục) < ${NGUONG_GET_ALL_MS} ms (đo ${getAllMs.toFixed(1)} ms)`,
  getAllMs < NGUONG_GET_ALL_MS,
  `${getAllMs.toFixed(1)} ms >= ${NGUONG_GET_ALL_MS} ms`
);

console.log('\n== Hợp nhất MT-013, xóa RB-05 và phát hiện cặp mâu thuẫn đảo chiều (#3146 Mục 1) ==');
const mt013 = cp.getEntry('MT-013');
const rb05 = cp.getEntry('RB-05');
check(
  'MT-013 tồn tại (verified=false), RB-05 đã xóa hẳn khỏi kho và 0 relatedIds còn trỏ RB-05',
  Boolean(mt013)
    && mt013.verified === false
    && rb05 === null
    && !doc.entries.some((e) => e.id === 'RB-05')
    && !doc.entries.some((e) => (e.relatedIds || []).includes('RB-05'))
    && ['PT-09', 'RB-12', 'RB-13'].every((id) => (cp.getEntry(id)?.relatedIds || []).includes('MT-013')),
  JSON.stringify({ hasMt013: Boolean(mt013), rb05, refs: doc.entries.filter((e) => (e.relatedIds || []).includes('RB-05')).map((e) => e.id) })
);
const mt013Refs = (mt013?.sourceRefs || []).map((r) => String(r.reference || '').replace(/\s+/g, '').toUpperCase());
check(
  'MT-013 đủ correctHs (8428.70.00, 8704.60.29), declaredHs (8709.11.00, 8709.19.00, 8479.50.00, 8479.89, 8501) và đủ 3 nguồn cốt lõi AGV/AMR (19554, 23956 thay 4967, 1538), không lặp nguồn xe sân golf của PT-09',
  JSON.stringify(mt013?.correctHs) === JSON.stringify(['8428.70.00', '8704.60.29'])
    && JSON.stringify(mt013?.declaredHs) === JSON.stringify(['8709.11.00', '8709.19.00', '8479.50.00', '8479.89', '8501'])
    && ['19554/CHQ-NVTHQ', '23956/TB-CHQ', '1538/TB-TCHQ'].every((ref) => mt013Refs.includes(ref))
    && !mt013Refs.includes('22499/TB-CHQ')
    && !mt013Refs.includes('25123/TB-CHQ')
    && !mt013Refs.includes('25124/TB-CHQ')
    && (mt013?.rules || []).length >= 4,
  JSON.stringify({ correctHs: mt013?.correctHs, declaredHs: mt013?.declaredHs, refs: mt013Refs })
);
const qAgv3146 = 'Xe tự hành AGV dùng pin, dạng thùng, trong nhà xưởng, không có cơ cấu nâng';
const lkTextAgv = cp.lookupByText(qAgv3146);
const lkTextRobotGh = cp.lookupByText('Robot giao hàng tự hành dùng pin trong công viên');
const lkTextRb05Alias = cp.lookupByText('xe dẫn đường tự động trong kho');
const alertsAgv3146 = cp.confusionAlertsFor(qAgv3146, ['87091100', '84287000']);
check(
  'lookupByText(AGV) chỉ trả duy nhất MT-013 (0 mâu thuẫn), gom đủ alias RB-05 + robot giao hàng tự hành, confusionAlertsFor trả MT-013 mức HIGH',
  lkTextAgv.length === 1
    && lkTextAgv[0].id === 'MT-013'
    && !lkTextAgv[0].mauThuanVoi
    && lkTextRobotGh.some((e) => e.id === 'MT-013')
    && lkTextRb05Alias.some((e) => e.id === 'MT-013')
    && alertsAgv3146[0]?.id === 'MT-013'
    && alertsAgv3146[0]?.severity === 'HIGH'
    && !alertsAgv3146.some((a) => a.id === 'RB-05'),
  JSON.stringify({ lkTextAgv: lkTextAgv.map((e) => e.id), alerts: alertsAgv3146.map((a) => [a.id, a.severity]) })
);
const lk8709 = cp.lookupByHs('87091100');
check(
  'lookupByHs(87091100) trả MT-013 và PT-09 cùng phía declared (không còn RB-05 đảo chiều, không gắn mauThuanVoi oan)',
  lk8709.some((e) => e.id === 'MT-013' && e.side === 'declared' && !e.mauThuanVoi)
    && lk8709.some((e) => e.id === 'PT-09' && e.side === 'declared' && !e.mauThuanVoi)
    && !lk8709.some((e) => e.id === 'RB-05'),
  JSON.stringify(lk8709.map((e) => [e.id, e.side, e.mauThuanVoi]))
);
const lkApSuatMauThuan = cp.lookupByText('công tắc áp suất');
const mt07MauThuan = lkApSuatMauThuan.find((e) => e.id === 'MT-007');
const cb02MauThuan = lkApSuatMauThuan.find((e) => e.id === 'CB-02');
const lkQuangChungDung = cp.lookupByText('cảm biến quang');
const mt10Quang = lkQuangChungDung.find((e) => e.id === 'MT-010');
const mt31Quang = lkQuangChungDung.find((e) => e.id === 'MT-031');
const lkHsMauThuan = cp.lookupByHs('90262010');
const lkVanXiLanh = cp.lookupByHs('84818099');
const mt042Van = lkVanXiLanh.find((e) => e.id === 'MT-042');
const mt049XiLanh = lkVanXiLanh.find((e) => e.id === 'MT-049');
const lk8704Dedup = cp.lookupByHs('87046029');
const allPrecKeys8704 = lk8704Dedup.flatMap((e) => (e.precedents || []).map((p) => `${p.hsCode}|${String(p.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase()}`));
check(
  'cơ chế phát hiện mâu thuẫn đảo chiều chỉ gắn khi CÙNG mặt hàng và KHÔNG chung mã đúng: bắt MT-007 <-> CB-02 (90262010), KHÔNG gắn oan cặp chung mã đúng (MT-010 vs MT-031) hay khác hàng (MT-042 vs MT-049)',
  Array.isArray(mt07MauThuan?.mauThuanVoi) && mt07MauThuan.mauThuanVoi.includes('CB-02')
    && typeof mt07MauThuan.canhBaoMauThuanVi === 'string' && mt07MauThuan.canhBaoMauThuanVi.includes('CB-02')
    && Array.isArray(cb02MauThuan?.mauThuanVoi) && cb02MauThuan.mauThuanVoi.includes('MT-007')
    && lkHsMauThuan.some((e) => e.id === 'MT-007' && (e.mauThuanVoi || []).includes('CB-02'))
    && Boolean(mt10Quang && mt31Quang)
    && !(mt10Quang.mauThuanVoi || []).includes('MT-031')
    && !(mt31Quang.mauThuanVoi || []).includes('MT-010')
    && Boolean(mt042Van && mt049XiLanh)
    && !(mt042Van.mauThuanVoi || []).includes('MT-049')
    && !(mt049XiLanh.mauThuanVoi || []).includes('MT-042'),
  JSON.stringify({
    apSuat: lkApSuatMauThuan.map((e) => [e.id, e.mauThuanVoi]),
    quangChungDung: lkQuangChungDung.map((e) => [e.id, e.mauThuanVoi]),
    hs902620: lkHsMauThuan.map((e) => [e.id, e.mauThuanVoi]),
    vanXiLanh: { mt042: mt042Van?.mauThuanVoi, mt049: mt049XiLanh?.mauThuanVoi },
  })
);
check(
  'lookupByHs(87046029) không lặp lại tiền lệ giữa MT-013 và PT-09 và gọn dưới 7.600 ký tự (giảm từ 9.639 ký tự trước khi bỏ nguồn lặp)',
  lk8704Dedup.some((e) => e.id === 'MT-013')
    && lk8704Dedup.some((e) => e.id === 'PT-09')
    && new Set(allPrecKeys8704).size === allPrecKeys8704.length
    && JSON.stringify(lk8704Dedup).length < 7600,
  JSON.stringify({ len: JSON.stringify(lk8704Dedup).length, allPrecKeys8704 })
);

console.log('\n== Không dòng luật nào dựa trên thông báo đã bị Hải quan thay thế (#3146) ==');
// Thông báo bị thay lấy từ cả hai sổ: data/tien-le-thay-the.json và trường biThay của data/luat-goc/thong-bao.jsonl. Khớp số hiệu + năm.
// Mục có dẫn một thông báo như vậy (để giải thích vì sao hay khai nhầm) thì TỪNG DÒNG luật phải ghi `nguon`: thông báo nằm trong sourceRefs của mục,
// còn hiệu lực, và xếp đúng mã của dòng. Xét theo dòng nên một mã vẫn dùng được cho mặt hàng khác có thông báo còn hiệu lực (DM-04: 5407.20.00 cho vải dạng cuộn).
const soTb = (so, nam) => `${String(so || '').replace(/\s+/g, '').toUpperCase()}|${String(nam || '').slice(0, 4)}`;
const chiSo = (x) => String(x || '').replace(/\D/g, '');
const thongBao = readFileSync(join(ROOT, 'data', 'luat-goc', 'thong-bao.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const maCua = new Map(thongBao.map((t) => [soTb(t.so, t.nam), []]));
for (const t of thongBao) maCua.get(soTb(t.so, t.nam)).push(t.maLucBanHanh);
const biThay = new Map(thongBao.filter((t) => t.biThay?.length).map((t) => [soTb(t.so, t.nam), t.biThay[0].so]));
for (const t of thongBao) for (const [, so, nam] of (t.thayThe || []).map((c) => String(c).match(/^(.+)\/(\d{4})$/) || [])) if (so) biThay.set(soTb(so, nam), t.so); // thông báo mới tự ghi nó thay thông báo nào
for (const m of require(join(ROOT, 'data', 'tien-le-thay-the.json')).muc) biThay.set(soTb(m.cu.soHieu, m.cu.ngay), m.moi.soHieu);
// Dòng luật cũng được dựa thẳng vào một câu chú giải chương trong kho luật (ghi mã câu), miễn câu đó gọi đúng nhóm của dòng.
const cauLuat = new Map(readFileSync(join(ROOT, 'data', 'luat-goc', 'chuong.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((c) => [c.id, c.nguyenVan || '']));
const loiNguon = (e) => {
  const khoa = new Map((e.sourceRefs || []).map((r) => [r.reference, soTb(r.reference, r.date || r.year)]));
  if (![...khoa.values()].some((k) => biThay.has(k))) return [];
  const loi = (e.rules || []).flatMap((r) => (r.nguon?.length ? r.nguon : [null]).map((n) => {
    if (cauLuat.has(n)) return cauLuat.get(n).includes(String(r.hs).slice(0, 4).replace(/(..)(..)/, '$1.$2')) ? null : `dòng "${r.ifVi}" ghi ${r.hs}, câu ${n} không nói tới nhóm đó`;
    const k = khoa.get(n);
    if (!k) return `dòng "${r.ifVi}" không ghi nguồn có trong sourceRefs`;
    if (biThay.has(k)) return `dòng "${r.ifVi}" theo ${n}, đã bị ${biThay.get(k)} thay`;
    return (maCua.get(k) || []).includes(chiSo(r.hs)) ? null : `dòng "${r.ifVi}" ghi ${r.hs}, khác mã trong ${n}`;
  })).filter(Boolean);
  const maLuat = new Set((e.rules || []).map((r) => chiSo(r.hs)));
  return loi.concat((e.correctHs || []).filter((hs) => !maLuat.has(chiSo(hs))).map((hs) => `correctHs ${hs} không có dòng luật nào`)).map((l) => `${e.id}: ${l}`);
};
const loiTatCa = doc.entries.flatMap(loiNguon);
check('mọi dòng luật của mục có dẫn thông báo bị thay đều dựa trên thông báo còn hiệu lực', loiTatCa.length === 0, loiTatCa.join(' | '));
const goc = (id) => structuredClone(doc.entries.find((e) => e.id === id));
const them = (id, sua) => { const e = goc(id); sua(e); return loiNguon(e).length; };
check('ca ngược: dòng theo thông báo bị thay, dòng không ghi nguồn, dòng lệch mã của nguồn, mã đúng không có dòng luật đều bị bắt',
  them('DM-04', (e) => { e.rules[2] = { ifVi: 'thử', hs: '5407.20.00', nguon: ['1900/TB-TCHQ'] }; }) > 0
    && them('PT-09', (e) => { e.rules.push({ ifVi: 'thử', hs: '8709.11.00' }); }) === 1
    && them('DM-04', (e) => { e.rules[2].hs = '5407.20.00'; }) > 0
    && them('DM-04', (e) => { e.sourceRefs.push({ reference: '606/TB-TCHQ', date: '2021-01-01' }); e.rules[2].nguon = ['606/TB-TCHQ']; }) > 0 // chỉ có ở trường thayThe của thông báo mới
    && them('GG-12', (e) => { e.correctHs.push('5603.92.00'); }) === 1 && them('GG-12', (e) => { e.rules[1].hs = '4805.40.00'; }) > 0);
check('khai theo mã của thông báo bị thay vẫn được cảnh báo (PT-09, GG-12); DM-04 giữ 5407.20.00 cho vải dạng cuộn, 5911.90.90 cho ống đã may',
  cp.lookupByHs('87091100').some((e) => e.id === 'PT-09' && e.side === 'declared')
    && cp.confusionAlertsFor('Giấy lọc túi trà', ['56039100']).some((e) => e.id === 'GG-12' && e.severity === 'CHECK' && /thay thế/.test(e.warningVi) && e.rules.length === 2) // CHECK: 56.03 vẫn đúng khi sợi dệt nặng hơn xơ giấy
    && ['54072000', '59119090'].every((hs) => cp.lookupByHs(hs).some((e) => e.id === 'DM-04' && e.side === 'correct')));

if (failed) {
  console.log(`\n❌ ${failed} kiểm tra thất bại`);
  process.exit(1);
}
console.log('\n✅ confusion-pairs: tất cả kiểm tra đạt');
