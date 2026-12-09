#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2927 — Tiền lệ tiếng Việt bỏ dấu khớp nhầm ("vang số" -> "váng sữa" 820/TB-TCHQ 19011020):
 * - Cờ HS_TIEN_LE_GIU_DAU mặc định TẮT (giữ nguyên hành vi origin/main khi OFF).
 * - Khi BẬT (HS_TIEN_LE_GIU_DAU=on): câu hỏi có dấu tiếng Việt so khớp giữ dấu thanh và mũ/móc
 *   theo chuẩn bất biến đặt dấu cũ/mới ("hóa" === "hoá", "thủy" === "thuỷ"), vẫn giữ đường bỏ dấu
 *   cho câu hỏi không dấu ("vang sua") và tiền lệ tiếng Anh.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ps = require('../lib/precedent-search.js');

let passed = 0;
let failed = 0;
function kiem(ten, dieuKien, chiTiet) {
  if (dieuKien) {
    passed += 1;
    console.log(`PASS ${ten}`);
  } else {
    failed += 1;
    console.log(`FAIL ${ten}`, chiTiet === undefined ? '' : JSON.stringify(chiTiet).slice(0, 400));
  }
}

const prevFlag = process.env.HS_TIEN_LE_GIU_DAU;

try {
  // 1. Kiểm bất biến đặt dấu cũ/mới và tách thanh/mũ/móc ở canonDiacriticToken
  kiem('1a. hóa === hoá', ps.canonDiacriticToken('hóa') === ps.canonDiacriticToken('hoá'));
  kiem('1b. thủy === thuỷ', ps.canonDiacriticToken('thủy') === ps.canonDiacriticToken('thuỷ'));
  kiem('1c. hòa === hoà', ps.canonDiacriticToken('hòa') === ps.canonDiacriticToken('hoà'));
  kiem(
    '1d. vang !== váng !== vàng',
    new Set([
      ps.canonDiacriticToken('vang'),
      ps.canonDiacriticToken('váng'),
      ps.canonDiacriticToken('vàng'),
    ]).size === 3,
  );
  kiem(
    '1e. vân !== ván !== van',
    new Set([
      ps.canonDiacriticToken('vân'),
      ps.canonDiacriticToken('ván'),
      ps.canonDiacriticToken('van'),
    ]).size === 3,
  );
  kiem('1f. cơ !== cọ', ps.canonDiacriticToken('cơ') !== ps.canonDiacriticToken('cọ'));
  kiem('1g. số !== sữa', ps.canonDiacriticToken('số') !== ps.canonDiacriticToken('sữa'));
  kiem(
    '1h. đẩy !== đầy !== dây',
    new Set([
      ps.canonDiacriticToken('đẩy'),
      ps.canonDiacriticToken('đầy'),
      ps.canonDiacriticToken('dây'),
    ]).size === 3,
  );

  // 2. Mặc định TẮT: giữ nguyên hành vi origin/main (tái hiện 19011020 khi OFF)
  delete process.env.HS_TIEN_LE_GIU_DAU;
  kiem('2a. Mặc định coGiuDauTienLe() = false', ps.coGiuDauTienLe() === false);
  const offVangSo = ps.searchPrecedents('vang số', { topK: 5, minSimilarity: ps.NGUONG_KHOP_TIEN_LE });
  kiem(
    '2b. Khi OFF giữ nguyên hành vi origin/main (vang số còn khớp nhầm 19011020)',
    offVangSo.some((x) => x.finalHsCode === '19011020'),
    offVangSo.map((x) => `${x.finalHsCode}:${x.similarity.toFixed(3)}`),
  );

  // 3. Khi BẬT: chặn khớp nhầm "vang số", "Vang số KT900 BAGODO", "vang cơ"
  process.env.HS_TIEN_LE_GIU_DAU = 'on';
  kiem('3a. Bật cờ coGiuDauTienLe() = true', ps.coGiuDauTienLe() === true);

  const onVangSo55 = ps.searchPrecedents('vang số', { topK: 5, minSimilarity: ps.NGUONG_KHOP_TIEN_LE });
  kiem(
    '3b. ON: searchPrecedents("vang số", 0.55) không trả 19011020 / 820/TB-TCHQ',
    !onVangSo55.some((x) => x.finalHsCode === '19011020' || String(x.precedent?.tbTchqNumber || '').includes('820/TB-TCHQ')),
    onVangSo55.map((x) => x.finalHsCode),
  );

  const onVangSo15 = ps.searchPrecedents('vang số', { topK: 5 });
  kiem(
    '3c. ON: searchPrecedents("vang số", mặc định 0.15) không trả 19011020 / 820/TB-TCHQ',
    !onVangSo15.some((x) => x.finalHsCode === '19011020' || String(x.precedent?.tbTchqNumber || '').includes('820/TB-TCHQ')),
    onVangSo15.map((x) => x.finalHsCode),
  );

  const onBagodoBoost = ps.applyPrecedentBoost([], 'Vang số KT900 BAGODO');
  kiem(
    '3d. ON: applyPrecedentBoost("Vang số KT900 BAGODO") không gắn tiền lệ 19011020',
    !onBagodoBoost.precedentMatches.some((x) => x.finalHsCode === '19011020' || String(x.precedent?.tbTchqNumber || '').includes('820/TB-TCHQ')),
    onBagodoBoost.precedentMatches.map((x) => x.finalHsCode),
  );

  const onVangCo = ps.searchPrecedents('vang cơ', { topK: 5 });
  const nhieuVangCo = onVangCo.filter((x) => ['19011020', '32041210', '96039010'].includes(x.finalHsCode));
  kiem(
    '3e. ON: searchPrecedents("vang cơ") sạch nhiễu Váng sữa / Bột màu vàng / cọ sơn',
    nhieuVangCo.length === 0,
    nhieuVangCo.map((x) => `${x.finalHsCode}:${x.precedent?.productNameRaw}`),
  );

  // 4. Không giết câu đúng: có dấu chuẩn, không dấu, biến thể đặt dấu cũ/mới, tiếng Anh, và 38 ca mẫu vàng
  const onVangSuaCoDau = ps.searchPrecedents('váng sữa', { topK: 3, minSimilarity: ps.NGUONG_KHOP_TIEN_LE });
  kiem(
    '4a. ON: "váng sữa" vẫn trả 820/TB-TCHQ (19011020, similarity >= 0.70)',
    onVangSuaCoDau[0]?.finalHsCode === '19011020'
      && onVangSuaCoDau[0]?.precedent?.tbTchqNumber === '820/TB-TCHQ'
      && onVangSuaCoDau[0]?.similarity >= 0.7,
    onVangSuaCoDau[0]?.similarity,
  );

  const onVangSuaKhongDau = ps.searchPrecedents('vang sua', { topK: 3, minSimilarity: ps.NGUONG_KHOP_TIEN_LE });
  kiem(
    '4b. ON: "vang sua" không dấu vẫn trả 820/TB-TCHQ (19011020, similarity >= 0.70)',
    onVangSuaKhongDau[0]?.finalHsCode === '19011020'
      && onVangSuaKhongDau[0]?.precedent?.tbTchqNumber === '820/TB-TCHQ'
      && onVangSuaKhongDau[0]?.similarity >= 0.7,
    onVangSuaKhongDau[0]?.similarity,
  );

  const thuyCu = ps.searchPrecedents('máy bơm thủy lực', { topK: 5 }).map((x) => `${x.finalHsCode}:${x.similarity.toFixed(6)}`);
  const thuyMoi = ps.searchPrecedents('máy bơm thuỷ lực', { topK: 5 }).map((x) => `${x.finalHsCode}:${x.similarity.toFixed(6)}`);
  kiem('4c. ON: bất biến đặt dấu cũ/mới "thủy" vs "thuỷ"', JSON.stringify(thuyCu) === JSON.stringify(thuyMoi), { thuyCu, thuyMoi });

  const hoaCu = ps.searchPrecedents('hóa chất', { topK: 5 }).map((x) => `${x.finalHsCode}:${x.similarity.toFixed(6)}`);
  const hoaMoi = ps.searchPrecedents('hoá chất', { topK: 5 }).map((x) => `${x.finalHsCode}:${x.similarity.toFixed(6)}`);
  kiem('4d. ON: bất biến đặt dấu cũ/mới "hóa" vs "hoá"', JSON.stringify(hoaCu) === JSON.stringify(hoaMoi), { hoaCu, hoaMoi });

  // Kiểm đối chiếu ON vs OFF trên bộ 38 ca mẫu vàng + 2 ca tiếng Anh
  const golden = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'soat', 'ca-tong-hop.json'), 'utf8'));
  const goldenItems = Array.isArray(golden) ? golden : (golden.ca || golden.cases || golden.items || []);
  const engCases = ['glove box', 'pneumatic cylinder'];

  delete process.env.HS_TIEN_LE_GIU_DAU;
  const offGoldenTop = goldenItems.map((c) => {
    const r = ps.searchPrecedents(c.moTa || '', { topK: 3, minSimilarity: ps.NGUONG_KHOP_TIEN_LE });
    return { id: c.id, top1: r[0]?.finalHsCode || null, len: r.length };
  });
  const offEng = engCases.map((q) => ps.searchPrecedents(q, { topK: 3 }).map((x) => `${x.finalHsCode}:${x.similarity.toFixed(6)}`));

  process.env.HS_TIEN_LE_GIU_DAU = 'on';
  const changedGolden = [];
  for (let i = 0; i < goldenItems.length; i += 1) {
    const c = goldenItems[i];
    const r = ps.searchPrecedents(c.moTa || '', { topK: 3, minSimilarity: ps.NGUONG_KHOP_TIEN_LE });
    const nowTop1 = r[0]?.finalHsCode || null;
    if (nowTop1 !== offGoldenTop[i].top1 || (offGoldenTop[i].len > 0 && r.length === 0)) {
      changedGolden.push({ id: c.id, off: offGoldenTop[i], on: { top1: nowTop1, len: r.length } });
    }
  }
  kiem(`4e. ON: 38/38 ca mẫu vàng bảo toàn top-1 HS và không rơi ngưỡng`, goldenItems.length === 38 && changedGolden.length === 0, changedGolden);

  const onEng = engCases.map((q) => ps.searchPrecedents(q, { topK: 3 }).map((x) => `${x.finalHsCode}:${x.similarity.toFixed(6)}`));
  kiem('4f. ON: ca tiếng Anh giữ nguyên kết quả', JSON.stringify(offEng) === JSON.stringify(onEng), { offEng, onEng });

  // 5. Đảm bảo JSON.stringify(precedent) không bị lọt trường nội bộ và OFF không nạp sớm _coDau
  const touchedRec = onVangSuaCoDau[0]?.precedent;
  const serialized = JSON.stringify(touchedRec);
  kiem(
    '5a. Đã gắn nội bộ _coDau/_headDiac sau chấm ON và JSON.stringify không làm lộ trường nội bộ',
    Boolean(touchedRec && touchedRec._coDau === true && touchedRec._headDiac instanceof Set)
      && !serialized.includes('_coDau') && !serialized.includes('_headDiac') && !serialized.includes('_nameDiac'),
  );
  delete process.env.HS_TIEN_LE_GIU_DAU;
  ps.reset();
  const coldRec = ps.loadFlatPrecedents()[0];
  kiem('5b. Khi OFF không nạp háo hức _coDau lúc buildSearchAccel()', coldRec && coldRec._coDau === undefined);
} finally {
  if (prevFlag === undefined) delete process.env.HS_TIEN_LE_GIU_DAU;
  else process.env.HS_TIEN_LE_GIU_DAU = prevFlag;
}

console.log(`Tổng kết #2927: ${passed}/${passed + failed} PASS (${failed} FAIL)`);
if (failed > 0) process.exit(1);
