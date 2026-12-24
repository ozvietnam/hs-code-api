#!/usr/bin/env node
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { searchPrecedents } = require('../lib/precedent-search.js');

let passed = 0;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    console.log('PASS', name);
    passed += 1;
  } else {
    console.log('FAIL', name, detail || '');
    failed += 1;
  }
}

const matches = searchPrecedents('máy bơm Pentax', { topK: 5 });
assert('precedent search returns results', matches.length > 0);
assert('match has similarity', matches[0].similarity > 0);
assert('match has finalHsCode', /^\d{8}$/.test(matches[0].finalHsCode));

// Thang điểm = độ phủ câu hỏi × khớp tên lõi (sau đợt gộp 2.400 tiền lệ 2026-09-24):
// tiền lệ có lý do dài lặp từ khoá không được chạm trần nữa.
function top(q) {
  const m = searchPrecedents(q, { topK: 1 })[0];
  return m ? { hs: m.finalHsCode, sim: m.similarity, name: m.precedent.productNameRaw } : null;
}
const t1 = top('xe nâng tay');
assert('xe nâng tay → 8427', t1 && t1.hs.startsWith('8427'), JSON.stringify(t1));
const t2 = top('rơ le điện từ 5V');
assert('rơ le điện từ 5V → 85364990, điểm ≥ 0,8', t2 && t2.hs === '85364990' && t2.sim >= 0.8, JSON.stringify(t2));
const t3 = top('thép cuộn cán nguội');
assert('thép cuộn cán nguội → 7209', t3 && t3.hs.startsWith('7209'), JSON.stringify(t3));
const t4 = top('nhãn nhựa tự dính đã in');
assert('nhãn nhựa tự dính đã in → 3919', t4 && t4.hs.startsWith('3919'), JSON.stringify(t4));
const t7 = top('Rơ le điện từ, hiệu Omron, model MY2N 5V, hàng mới 100%');
assert('nhãn hiệu + model + khuôn mẫu tờ khai không kéo tụt dưới ngưỡng cộng điểm: rơ le điện từ Omron MY2N 5V → 85364990 ≥ 0,5', t7 && t7.hs === '85364990' && t7.sim >= 0.5, JSON.stringify(t7));
const { stripDeclarationBoilerplate } = require('../lib/precedent-search.js');
assert('bỏ khuôn mẫu tờ khai nhưng giữ "tín hiệu"', stripDeclarationBoilerplate('Cáp tín hiệu, hiệu Omron, model X1, xuất xứ Trung Quốc, hàng mới 100%') === 'Cáp tín hiệu, Omron, X1, Trung Quốc,', JSON.stringify(stripDeclarationBoilerplate('Cáp tín hiệu, hiệu Omron, model X1, xuất xứ Trung Quốc, hàng mới 100%')));
const t9 = top('thép cuộn cán nguội SPCC Posco 1.2mm x 1219mm');
assert('thép cuộn cán nguội SPCC Posco 1.2mm → 7209 ≥ 0,5', t9 && t9.hs.startsWith('7209') && t9.sim >= 0.5, JSON.stringify(t9));
const t8 = searchPrecedents('Airtac SC50x100', { topK: 1 });
assert('câu hỏi toàn nhãn hiệu/model không khớp tiền lệ nào', !t8.length || t8[0].similarity === 0, JSON.stringify(t8.map((m) => [m.finalHsCode, m.similarity])));
const t5 = top('xi lanh thủy lực');
assert('xi lanh thủy lực: không có tiền lệ tên khớp → điểm < 0,7 (không chạm trần)', t5 && t5.sim < 0.7, JSON.stringify(t5));
const t6 = searchPrecedents('máy bơm Pentax', { topK: 3 });
assert('máy bơm Pentax: không có tiền lệ nào ≥ 0,5 (không được cộng điểm)', t6.every((m) => m.similarity < 0.5), JSON.stringify(t6.map((m) => [m.finalHsCode, m.similarity])));
const { applyPrecedentBoost } = require('../lib/precedent-search.js');
const boosted = applyPrecedentBoost([{ hsCode: '85364990', confidence: 50 }, { hsCode: '85365099', confidence: 55 }], 'rơ le điện từ 5V');
assert('applyPrecedentBoost cộng điểm cho 85364990 và ghi lý do tiền lệ', Boolean(boosted.suggestions[0].precedentReasoning) && boosted.suggestions[0].hsCode === '85364990', JSON.stringify(boosted.suggestions));
const noCand = applyPrecedentBoost([{ hsCode: '85365099', confidence: 55 }], 'máy bơm Pentax');
assert('có tiền lệ ≥ 0,5 nhưng không ứng viên nào mang mã đó → danh sách giữ nguyên', !noCand.suggestions[0].precedentReasoning && noCand.suggestions.length === 1, JSON.stringify(noCand));
const weak = applyPrecedentBoost([{ hsCode: '34039912', confidence: 50 }], 'máy bơm Pentax');
assert('khớp yếu (< 0,5) không cộng điểm', weak.suggestions[0].confidence === 50, JSON.stringify(weak));

// ── Kiểm định bất biến tối ưu 0-ULP Float64 & tốc độ ấm (#1830) ──
const psMod = require('../lib/precedent-search.js');
assert('xuất đúng 14 khóa module.exports (#3233 thêm tienLeTheoNguoiGoi)', Object.keys(psMod).length === 14 && typeof psMod.tienLeTheoNguoiGoi === 'function', JSON.stringify(Object.keys(psMod)));

function khopTungBit(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].precedent.precedentId !== b[i].precedent.precedentId) return false;
    if (!Object.is(a[i].similarity, b[i].similarity)) return false;
    if (Boolean(a[i].uuTienNhom) !== Boolean(b[i].uuTienNhom)) return false;
    if (Boolean(a[i].biChanTran) !== Boolean(b[i].biChanTran)) return false;
  }
  return true;
}

const dsCauKiemNhanh = [
  'rơ le điện từ 5V',
  'xe nâng tay',
  'glove box gas purification',
  'van điện từ 6V đóng mở đường ống nước',
  'máy bơm nước ly tâm 1.5HP',
  'thép cuộn cán nguội',
  'Airtac SC50x100',
];
let lechNhanh = [];
for (let i = 0; i < dsCauKiemNhanh.length; i += 1) {
  const q = dsCauKiemNhanh[i];
  const rNhanh = psMod.searchPrecedents(q, { topK: 5, minSimilarity: 0.15 });
  const rToanBo = psMod.searchPrecedents(q, { topK: 5, minSimilarity: 0 }).filter((x) => x.similarity >= 0.15);
  if (!khopTungBit(rNhanh, rToanBo)) lechNhanh.push(q);
}
assert('đồng nhất 0-ULP giữa minSimilarity 0.15 và minSimilarity 0 trên các câu mẫu', lechNhanh.length === 0, JSON.stringify(lechNhanh));

const rUuTienNhanh = psMod.searchPrecedents('rơ le điện từ 5V', { topK: 5, minSimilarity: 0.15, maHs: '85364990' });
const rUuTienToanBo = psMod.searchPrecedents('rơ le điện từ 5V', { topK: 5, minSimilarity: 0, maHs: '85364990' }).filter((x) => x.similarity >= 0.15);
assert(
  'maHs 85364990 gắn uuTienNhom true và khớp 0-ULP giữa nhánh nhanh và toàn bộ',
  rUuTienNhanh.length > 0 && rUuTienNhanh.some((x) => x.uuTienNhom === true && x.finalHsCode.startsWith('8536')) && khopTungBit(rUuTienNhanh, rUuTienToanBo),
  JSON.stringify(rUuTienNhanh.map((x) => [x.finalHsCode, x.similarity, x.uuTienNhom])),
);

const prevGiuDau = process.env.HS_TIEN_LE_GIU_DAU;
try {
  process.env.HS_TIEN_LE_GIU_DAU = 'on';
  const onVangSo15 = psMod.searchPrecedents('vang số', { topK: 5, minSimilarity: 0.15 });
  const onVangSo0 = psMod.searchPrecedents('vang số', { topK: 5, minSimilarity: 0 }).filter((x) => x.similarity >= 0.15);
  const onVangSua15 = psMod.searchPrecedents('váng sữa', { topK: 5, minSimilarity: 0.15 });
  const onVangSua0 = psMod.searchPrecedents('váng sữa', { topK: 5, minSimilarity: 0 }).filter((x) => x.similarity >= 0.15);
  assert(
    'HS_TIEN_LE_GIU_DAU=on khớp 0-ULP và lọc đúng vang số / giữ đúng váng sữa',
    khopTungBit(onVangSo15, onVangSo0)
      && khopTungBit(onVangSua15, onVangSua0)
      && !onVangSo15.some((x) => x.finalHsCode === '19011020')
      && onVangSua15.some((x) => x.finalHsCode === '19011020'),
    JSON.stringify({ onVangSo15: onVangSo15.map((x) => x.finalHsCode), onVangSua15: onVangSua15.map((x) => x.finalHsCode) }),
  );

  delete process.env.HS_TIEN_LE_GIU_DAU;
  const offVangSo15 = psMod.searchPrecedents('vang số', { topK: 5, minSimilarity: 0.15 });
  const offVangSo0 = psMod.searchPrecedents('vang số', { topK: 5, minSimilarity: 0 }).filter((x) => x.similarity >= 0.15);
  assert(
    'HS_TIEN_LE_GIU_DAU=off khôi phục ngay không cần reset và khớp 0-ULP',
    khopTungBit(offVangSo15, offVangSo0) && offVangSo15.some((x) => x.finalHsCode === '19011020'),
    JSON.stringify(offVangSo15.map((x) => x.finalHsCode)),
  );
} finally {
  if (prevGiuDau === undefined) delete process.env.HS_TIEN_LE_GIU_DAU;
  else process.env.HS_TIEN_LE_GIU_DAU = prevGiuDau;
}

try {
  psMod.reset();
  const flatLive = psMod.loadFlatPrecedents();
  psMod.searchPrecedents('glove box gas purification', { topK: 5 });
  const m82 = flatLive.find((p) => p.precedentId && p.precedentId.includes('M82907'));
  if (m82) m82.confusedWith = ['842139'];
  const rMutCw = psMod.searchPrecedents('glove box gas purification', { topK: 5 });
  const m82Hit = rMutCw.find((m) => m.precedent.precedentId.includes('M82907'));
  assert('đột biến tại chỗ confusedWith có hiệu lực ngay không bị cache cũ', Boolean(m82Hit && m82Hit.viConfusedWith === true), JSON.stringify(rMutCw.map((m) => [m.precedent.precedentId, m.viConfusedWith])));

  const fakeId = 'tb-OZ-TEST-MUTATE-1830';
  flatLive.push({
    precedentId: fakeId,
    source: 'TB-TCHQ',
    loaiNguon: 'TB-TCHQ',
    instrumentType: null,
    country: 'VN',
    tbTchqNumber: 'OZ-TEST-1830',
    productName: 'van bi inox oztesttok9981',
    productNameRaw: 'van bi inox oztesttok9981',
    technicalSpec: 'van công nghiệp oztesttok9981',
    finalHsCode: '84818099',
    outcome: 'APPROVED',
    outcomeHs: '84818099',
    year: 2026,
    issuedDate: null,
    sourceUrl: null,
    sourceFile: null,
    snapshotHash: null,
    retrievedAt: null,
    confusedWith: [],
    _headTokens: new Set(['van', 'bi', 'inox', 'oztesttok9981']),
    _nameTokens: new Set(['van', 'bi', 'inox', 'oztesttok9981']),
    _specTokens: new Set(['van', 'cong', 'nghiep', 'oztesttok9981']),
    _xacMinhBase: 'CHUA',
    xacMinh: 'CHUA',
  });
  const rMutPush = psMod.searchPrecedents('van bi inox oztesttok9981', { topK: 5 });
  assert('flat.push bản ghi mới được tìm thấy ngay không cần reset', rMutPush.some((m) => m.precedent.precedentId === fakeId), JSON.stringify(rMutPush.map((m) => m.precedent.precedentId)));
} finally {
  psMod.reset();
}

try {
  psMod.reset();
  const flatNoHead = psMod.loadFlatPrecedents();
  const noHeadId = 'tb-OZ-TEST-NOHEAD-1830';
  const noHeadRec = {
    precedentId: noHeadId,
    source: 'TB-TCHQ',
    loaiNguon: 'TB-TCHQ',
    instrumentType: null,
    country: 'VN',
    tbTchqNumber: 'OZ-NOHEAD-1830',
    productName: 'van bi inox oztestnohead8821',
    productNameRaw: 'van bi inox oztestnohead8821',
    technicalSpec: 'van công nghiệp oztestnohead8821',
    finalHsCode: '84818099',
    outcome: 'APPROVED',
    outcomeHs: '84818099',
    year: 2026,
    issuedDate: null,
    sourceUrl: null,
    sourceFile: null,
    snapshotHash: null,
    retrievedAt: null,
    confusedWith: [],
    _nameTokens: new Set(['van', 'bi', 'inox', 'oztestnohead8821']),
    _specTokens: new Set(['van', 'cong', 'nghiep', 'oztestnohead8821']),
    _xacMinhBase: 'CHUA',
    xacMinh: 'CHUA',
  };
  flatNoHead.push(noHeadRec);
  const rNoHead = psMod.searchPrecedents('van bi inox oztestnohead8821', { topK: 5 });
  const hitNoHead = rNoHead.find((m) => m.precedent.precedentId === noHeadId);
  assert(
    'flat.push bản ghi thiếu _headTokens giữ _hDen undefined và chấm similarity > 0.9',
    Boolean(hitNoHead && hitNoHead.similarity > 0.9 && noHeadRec._hDen === undefined),
    JSON.stringify({ sim: hitNoHead?.similarity, hDen: noHeadRec._hDen, ids: rNoHead.map((m) => m.precedent.precedentId) }),
  );
} finally {
  psMod.reset();
}

const ds10CauAm = [
  'máy bơm nước ly tâm công suất 1.5HP',
  'van điện từ 6V đóng mở đường ống nước sinh hoạt bằng nhựa PVC',
  'rơ le điện từ 5V dùng cho tủ điều khiển',
  'thép cuộn cán nguội SPCC dày 1.2mm khổ 1219mm',
  'nhãn nhựa tự dính đã in mã vạch',
  'xe nâng tay thủy lực tải trọng 2 tấn',
  'xi lanh khí nén tác động kép thân hợp kim nhôm',
  'đèn pha LED chiếu sáng nhà xưởng công suất 150W vỏ nhôm',
  'dây cáp điện bọc nhựa PVC cách điện 300V có đầu nối',
  'động cơ điện một chiều 24V công suất 20W vỏ nhôm',
];
for (let i = 0; i < ds10CauAm.length; i += 1) {
  psMod.searchPrecedents(ds10CauAm[i], { topK: 5, minSimilarity: 0.2 });
}
const tBatDauAm = performance.now();
for (let luot = 0; luot < 10; luot += 1) {
  for (let i = 0; i < ds10CauAm.length; i += 1) {
    psMod.searchPrecedents(ds10CauAm[i], { topK: 5, minSimilarity: 0.2 });
  }
}
const tongMsAm = performance.now() - tBatDauAm;
const nguongMsAm = process.env.CI ? 1500 : 400;
assert(`tốc độ ấm 100 lượt searchPrecedents dưới ngưỡng ${nguongMsAm} ms (đo thật ${tongMsAm.toFixed(1)} ms)`, tongMsAm < nguongMsAm, `tongMsAm=${tongMsAm.toFixed(1)}`);

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
