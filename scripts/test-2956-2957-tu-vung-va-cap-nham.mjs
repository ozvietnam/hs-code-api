#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Khoá hồi quy #2956 Mục 5 (bông mút trang điểm → 96162000) & #2957 Mục 4, 9 (chạc chia / phụ kiện ống 7307).
 * Thuần dữ liệu cục bộ, không gọi mạng hay LLM.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { lookupTradeTerms } = require(path.join(ROOT, 'lib', 'trade-synonyms.js'));
const { searchCandidates, detectQueryMaterials, whenMaterialBoost, TRADE_WHEN_MATERIAL_BOOST } = require(path.join(ROOT, 'lib', 'search-utils.js'));
const { filterTradeAnchoredTail } = require(path.join(ROOT, 'lib', 'search-low-confidence.js'));
const { breadcrumbOf } = require(path.join(ROOT, 'lib', 'hs-breadcrumb.js'));
const searchHandler = require(path.join(ROOT, 'api', 'search.js'));
const cp = require(path.join(ROOT, 'lib', 'confusion-pairs.js'));
const thesaurus = require(path.join(ROOT, 'data', 'trade-synonyms.json'));
const tax = require(path.join(ROOT, 'data', 'tax.json'));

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

// 1. #2956 Mục 5 — Bông mút trang điểm (96162000)
{
  const entry = (thesaurus.entries || []).find((e) => e.id === 'bong-mut-trang-diem-9616');
  check('1a. trade-synonyms có mục bong-mut-trang-diem-9616 trỏ 96162000', Boolean(entry && entry.candidates?.some((c) => c.hs === '96162000')));
  check(
    '1b. bong-mut-trang-diem-9616 giữ đủ 3 cụm tiếng Trung (美妆蛋, 化妆海绵, 粉扑)',
    ['美妆蛋', '化妆海绵', '粉扑'].every((t) => entry?.terms?.includes(t)),
  );
  for (const q of [
    'bông mút trang điểm',
    'bong mut trang diem',
    'mút trang điểm',
    'mút tán kem nền',
    'mut tan kem nen',
    'bông mút tán kem nền',
    'mút tán nền',
    'mút tán phấn',
    'mút xốp trang điểm',
    'bông phấn trang điểm',
    'miếng xoa mỹ phẩm',
    'bông tán kem nền',
    'bông mút vô cực',
    'makeup sponge',
    'cosmetic sponge',
    'cosmetic puff',
    'powder puff',
    'beauty sponge',
    'beauty blender',
  ]) {
    check(
      `1c. lookupTradeTerms("${q}") khớp bong-mut-trang-diem-9616`,
      (lookupTradeTerms(q).matches || []).some((m) => m.entryId === 'bong-mut-trang-diem-9616'),
    );
  }

  const bmTop = searchCandidates('bông mút trang điểm', { topCandidates: 10 });
  check(
    '1d. searchCandidates("bông mút trang điểm") đưa 96162000 lên hạng 1 (index 0)',
    bmTop[0]?.hsCode === '96162000' && bmTop[0]?.tradeMatch?.entryId === 'bong-mut-trang-diem-9616',
    bmTop.slice(0, 5).map((c) => c.hsCode).join(','),
  );
  for (const qTop1 of [
    'mút tán kem nền',
    'bông mút tán kem nền',
    'mút tán phấn',
    'mút xốp trang điểm',
    'makeup sponge',
    'cosmetic sponge',
    'beauty blender',
  ]) {
    const qTop = searchCandidates(qTop1, { topCandidates: 10 });
    check(
      `1d2. searchCandidates("${qTop1}") xếp 96162000 đứng #1 và loại avoid 3304/3926/961610`,
      qTop[0]?.hsCode === '96162000'
        && qTop[0]?.tradeMatch?.entryId === 'bong-mut-trang-diem-9616'
        && qTop.every((c) => !/^(3304|3926|961610)/.test(c.hsCode)),
      qTop.slice(0, 5).map((c) => c.hsCode).join(','),
    );
  }
  check(
    '1e. tradeTermMatches có bong-mut-trang-diem-9616 và avoid loại 3304/3926',
    (bmTop.tradeTermMatches || []).some((m) => m.entryId === 'bong-mut-trang-diem-9616')
      && (bmTop.avoidPrefixes || []).includes('3304')
      && (bmTop.avoidPrefixes || []).includes('3926')
      && bmTop.every((c) => !c.hsCode.startsWith('3304') && !c.hsCode.startsWith('3926')),
  );

  const sonTop = searchCandidates('son môi dưỡng ẩm', { topCandidates: 10 });
  check(
    '1f. Ca ngược "son môi dưỡng ẩm" vẫn ra 3304*, không ra 96162000',
    sonTop[0]?.hsCode?.startsWith('3304') && sonTop.every((c) => c.hsCode !== '96162000'),
    sonTop.slice(0, 3).map((c) => c.hsCode).join(','),
  );
  for (const neg of [
    'kem nền che khuyết điểm',
    'kem nền trang điểm dạng lỏng',
    'cọ trang điểm lông mềm',
    'bông tẩy trang 100 miếng',
    'son môi kèm bông mút',
    'tấm mút xốp cách âm',
    'mút rửa bát',
    'bọt biển tự nhiên',
  ]) {
    check(
      `1g. Ca ngược "${neg}" không kích hoạt bong-mut-trang-diem-9616`,
      !(lookupTradeTerms(neg).matches || []).some((m) => m.entryId === 'bong-mut-trang-diem-9616'),
    );
  }
}

// 2. #2957 Mục 4 — Mở rộng chac-chia-phu-kien-ong (73079910, 73071900)
{
  for (const q of [
    'chạc ba ren',
    'chạc 3 khí nén',
    'nối chữ t',
    'pipe tee',
    'pneumatic tee',
    'chạc ba ren sắt khí nén',
    'chạc chia 3 khí nén sắt',
    'tê chia khí nén bằng sắt',
    'đầu nối chữ T thép khí nén',
  ]) {
    check(
      `2a. lookupTradeTerms("${q}") khớp chac-chia-phu-kien-ong`,
      (lookupTradeTerms(q).matches || []).some((m) => m.entryId === 'chac-chia-phu-kien-ong'),
    );
  }
  for (const neg of ['van bi khí nén', 'bộ lọc khí nén', 'van chia khí có tay gạt', 'van chia khí 3 ngả tay gạt']) {
    check(
      `2b. Ca ngược "${neg}" bị loại khỏi chac-chia-phu-kien-ong`,
      !(lookupTradeTerms(neg).matches || []).some((m) => m.entryId === 'chac-chia-phu-kien-ong'),
    );
  }

  const cbTop = searchCandidates('chạc ba ren sắt khí nén', { topCandidates: 10 });
  const cbCodes = cbTop.map((c) => c.hsCode);
  check(
    '2c. searchCandidates("chạc ba ren sắt khí nén") có cả 73079910, 73079990, 73071900, 74122091, 39174000 với tradeTermMatches',
    ['73079910', '73079990', '73071900', '74122091', '39174000'].every((h) => cbCodes.includes(h))
      && (cbTop.tradeTermMatches || []).some((m) => m.entryId === 'chac-chia-phu-kien-ong'),
    cbCodes.join(','),
  );
  for (const qSat of ['chạc chia 3 khí nén sắt', 'tê chia khí nén bằng sắt', 'đầu nối chữ T thép khí nén']) {
    const tSat = searchCandidates(qSat, { topCandidates: 10 });
    const tCodes = tSat.map((c) => c.hsCode);
    check(
      `2c2. searchCandidates("${qSat}") đưa nhóm 7307 lên top 3 và loại hẳn 8481`,
      tCodes.slice(0, 3).every((h) => h.startsWith('7307'))
        && ['73079910', '73079990', '73071900'].every((h) => tCodes.slice(0, 3).includes(h))
        && tCodes.every((h) => !h.startsWith('8481')),
      tCodes.slice(0, 5).join(','),
    );
  }
  check(
    '2d. 73079910 và 73079990 mang tradeMatch.entryId = chac-chia-phu-kien-ong và tránh 8481',
    cbTop.find((c) => c.hsCode === '73079910')?.tradeMatch?.entryId === 'chac-chia-phu-kien-ong'
      && cbTop.find((c) => c.hsCode === '73079990')?.tradeMatch?.entryId === 'chac-chia-phu-kien-ong'
      && cbTop.every((c) => !c.hsCode.startsWith('8481')),
  );
}

// 3. #2957 Mục 9 — Cặp dễ nhầm NV-7307-CHAC-CHIA-PHU-KIEN-ONG
{
  const entry = cp.getEntry('NV-7307-CHAC-CHIA-PHU-KIEN-ONG');
  check(
    '3a. getEntry(NV-7307-CHAC-CHIA-PHU-KIEN-ONG) tồn tại, verified=false, origin=agent-evidence',
    Boolean(entry && entry.verified === false && entry.origin === 'agent-evidence'),
  );
  check(
    '3b. Đúng mã hai phía sống trong tax.json',
    ['7307.99.10', '7307.99.90', '7307.19.00'].every((c) => entry?.correctHs?.includes(c) && Boolean(tax[cp.hsDigits(c)]))
      && ['7307.21', '7307.92', '8481', '7307'].every((c) => entry?.declaredHs?.includes(c)),
  );
  const hs7307Hits = cp.matchByHs('7307');
  check(
    '3c. matchByHs("7307") trả về NV-7307-CHAC-CHIA-PHU-KIEN-ONG (số mục tăng lên >= 2)',
    hs7307Hits.length >= 2 && hs7307Hits.some((h) => h.entry.id === 'NV-7307-CHAC-CHIA-PHU-KIEN-ONG'),
    JSON.stringify(hs7307Hits.map((h) => h.entry.id)),
  );
  const hs73079910Hits = cp.matchByHs('73079910');
  check(
    '3d. matchByHs("73079910") khớp phía correct với prefix 73079910',
    hs73079910Hits.some((h) => h.entry.id === 'NV-7307-CHAC-CHIA-PHU-KIEN-ONG' && h.side === 'correct' && h.prefix === '73079910'),
  );
  const textHits = cp.matchByText('chạc chia 3 khí nén ren 1/4');
  check(
    '3e. matchByText("chạc chia 3 khí nén ren 1/4") trả NV-7307-CHAC-CHIA-PHU-KIEN-ONG cảnh báo 7307.21 / 7307.92 / 84.81',
    textHits.some((h) => h.entry.id === 'NV-7307-CHAC-CHIA-PHU-KIEN-ONG')
      && /7307\.21/.test(entry?.warningVi || '')
      && /7307\.92/.test(entry?.warningVi || '')
      && /84\.81/.test(entry?.warningVi || ''),
  );
  check(
    '3f. confusionAlertsFor phân đúng mức HIGH (73072110, 73079210, 84818099) và CHECK (73079910)',
    cp.confusionAlertsFor('chạc chia 3 khí nén ren 1/4', ['73072110'])[0]?.severity === 'HIGH'
      && cp.confusionAlertsFor('chạc chia 3 khí nén ren 1/4', ['73079210'])[0]?.severity === 'HIGH'
      && cp.confusionAlertsFor('chạc chia 3 khí nén ren 1/4', ['84818099'])[0]?.severity === 'HIGH'
      && cp.confusionAlertsFor('chạc chia 3 khí nén ren 1/4', ['73079910'])[0]?.severity === 'CHECK',
  );
  for (const neg of ['ống nhựa PVC phi 90', 'van bi tay gạt']) {
    check(
      `3g. Ca ngược "${neg}" không kích hoạt NV-7307-CHAC-CHIA-PHU-KIEN-ONG`,
      !cp.matchByText(neg).some((h) => h.entry.id === 'NV-7307-CHAC-CHIA-PHU-KIEN-ONG'),
    );
  }
}

// 4. Kiểm thử đầu-cuối /api/search (#2957 Mục 4 & #2956 Mục 5) + hàm thuần lọc đuôi / ưu tiên vật liệu
async function callSearch(query) {
  const res = {
    statusCode: 0,
    payload: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    getHeader(k) { return this.headers[k]; },
    status(c) { this.statusCode = c; return this; },
    json(p) { this.payload = p; return this; },
    end() { return this; },
  };
  await searchHandler({ method: 'GET', url: '/api/search', query, headers: {} }, res);
  return res;
}

{
  // 4a. Unit test whenMaterialBoost (phủ định + 5 họ + tránh dương giả đồng)
  check(
    '4a. whenMaterialBoost loại mệnh đề phủ định "(không phải thép không gỉ)" khi truy vấn inox (TRADE_WHEN_MATERIAL_BOOST > 0)',
    TRADE_WHEN_MATERIAL_BOOST > 0
      && whenMaterialBoost(
        'chạc ba ren inox 304',
        'Bằng sắt hoặc thép không đúc (không phải thép không gỉ), đường kính trong dưới 15 cm',
      ) === 0
      && whenMaterialBoost('chạc ba ren inox 304', 'Bằng thép không gỉ (inox 304/316)') === TRADE_WHEN_MATERIAL_BOOST
      && whenMaterialBoost('chạc ba ren sắt khí nén', 'Bằng sắt hoặc thép không đúc (không phải thép không gỉ)') === TRADE_WHEN_MATERIAL_BOOST,
  );
  check(
    '4b. whenMaterialBoost & detectQueryMaterials tránh dương giả đồng (hợp đồng, đồng hồ, đồng bộ, đồng phục, đồng trục, đồng tâm, đồng phân, đồng vị, đồng xu)',
    whenMaterialBoost('hợp đồng mua bán chạc ba', 'Bằng hợp kim đồng / đồng thau') === 0
      && whenMaterialBoost('đồng hồ đo áp suất', 'Bằng đồng thau') === 0
      && whenMaterialBoost('dây đai đồng bộ', 'Đai răng đồng bộ bằng cao su') === 0
      && whenMaterialBoost('đồng phục công nhân', 'Bằng đồng / brass') === 0
      && whenMaterialBoost('phích cắm cáp đồng trục', 'Phích cắm / ổ cắm cho cáp đồng trục') === 0
      && !detectQueryMaterials('cáp đồng trục').dong
      && !detectQueryMaterials('ống đồng tâm').dong
      && !detectQueryMaterials('chất đồng phân hóa học').dong
      && !detectQueryMaterials('đồng vị phóng xạ').dong
      && !detectQueryMaterials('đồng xu lưu niệm').dong
      && detectQueryMaterials('chạc ba ren đồng khí nén').dong
      && whenMaterialBoost('chạc ba ren đồng khí nén', 'Bằng hợp kim đồng / đồng thau') === TRADE_WHEN_MATERIAL_BOOST,
  );
  check(
    '4c. filterTradeAnchoredTail không cắt khi rỗng/thiếu tradeMatches, cắt đúng đuôi điểm thấp ngoài chương neo',
    filterTradeAnchoredTail([{ hsCode: '03055400', score: 73 }], { tradeMatches: [] }).removed === 0
      && filterTradeAnchoredTail(
        [
          { hsCode: '73079990', score: 355, tradeMatch: { entryId: 'x' } },
          { hsCode: '73071100', score: 50 },
          { hsCode: '49119910', score: 120 },
          { hsCode: '03055400', score: 73 },
        ],
        { tradeMatches: [{ candidates: [{ hsCode: '73079990' }] }] },
      ).results.map((r) => r.hsCode).join(',') === '73079990,73071100,49119910',
  );

  // 4d. Đầu-cuối "chạc ba ren sắt khí nén" (limit=15)
  const rSat = await callSearch({ q: 'chạc ba ren sắt khí nén', limit: '15' });
  const satResults = rSat.payload?.results || [];
  const satCodes = satResults.map((r) => r.hsCode);
  const satAsks = rSat.payload?.clarifyingQuestionsVi || [];
  const item73079990 = satResults.find((r) => r.hsCode === '73079990');
  check(
    '4d. GET /api/search "chạc ba ren sắt khí nén" (limit=15) chỉ còn đúng 5 mã phụ kiện ống (0 mã 0305/2517/6201/6202)',
    rSat.statusCode === 200
      && satResults.length === 5
      && satCodes.every((h) => !/^(0305|2517|6201|6202)/.test(h)),
    satCodes.join(','),
  );
  check(
    '4e. "chạc ba ren sắt khí nén": top 3 đều thuộc 7307 đứng trên 74122091 và 39174000',
    satCodes.slice(0, 3).every((h) => h.startsWith('7307'))
      && satCodes.indexOf('74122091') >= 3
      && satCodes.indexOf('39174000') >= 3,
    satCodes.join(','),
  );
  check(
    '4f. "chạc ba ren sắt khí nén": bỏ câu hỏi vật liệu thừa, thay bằng câu đúc (7307.19) vs không đúc (7307.99) và giữ câu đường kính trong < 15 cm',
    satAsks.every((a) => !/^Vật liệu chế tạo .* là gì/i.test(a))
      && satAsks.some((a) => a.includes('7307.19') && a.includes('7307.99') && /không đúc/i.test(a))
      && satAsks.some((a) => /đường kính trong dưới 15 cm/i.test(a)),
    JSON.stringify(satAsks),
  );
  check(
    '4g. "chạc ba ren sắt khí nén": 73079990.breadcrumb.siblingCodes có { hsCode: "73079910", nameVi: "Có đường kính trong dưới 15 cm" }',
    Array.isArray(item73079990?.breadcrumb?.siblingCodes)
      && item73079990.breadcrumb.siblingCodes.some(
        (s) => s.hsCode === '73079910' && s.nameVi === 'Có đường kính trong dưới 15 cm',
      ),
    JSON.stringify(item73079990?.breadcrumb?.siblingCodes),
  );

  // 4h-4j. Biến thể đồng / nhựa / gang / chưa nêu vật liệu
  const rDong = await callSearch({ q: 'chạc ba ren đồng khí nén', limit: '15' });
  check(
    '4h. GET /api/search "chạc ba ren đồng khí nén" đưa 74122091 lên hạng 1 và bỏ câu hỏi vật liệu thừa',
    rDong.statusCode === 200
      && rDong.payload?.results?.[0]?.hsCode === '74122091'
      && (rDong.payload?.clarifyingQuestionsVi || []).every((a) => !/^Vật liệu chế tạo .* là gì/i.test(a)),
    (rDong.payload?.results || []).map((r) => r.hsCode).join(','),
  );

  const rNhua = await callSearch({ q: 'chạc ba khí nén nhựa', limit: '15' });
  check(
    '4i. GET /api/search "chạc ba khí nén nhựa" đưa 39174000 lên hạng 1 và bỏ câu hỏi vật liệu thừa',
    rNhua.statusCode === 200
      && rNhua.payload?.results?.[0]?.hsCode === '39174000'
      && (rNhua.payload?.clarifyingQuestionsVi || []).every((a) => !/^Vật liệu chế tạo .* là gì/i.test(a)),
    (rNhua.payload?.results || []).map((r) => r.hsCode).join(','),
  );

  const rChuaNeu = await callSearch({ q: 'chạc ba khí nén', limit: '15' });
  check(
    '4j. GET /api/search "chạc ba khí nén" (chưa nêu vật liệu) VẪN giữ câu hỏi "Vật liệu chế tạo ... là gì"',
    rChuaNeu.statusCode === 200
      && (rChuaNeu.payload?.clarifyingQuestionsVi || []).some((a) => /^Vật liệu chế tạo .* là gì/i.test(a)),
    JSON.stringify(rChuaNeu.payload?.clarifyingQuestionsVi),
  );

  // 4k-4l. "bông mút trang điểm", "mút tán kem nền" (limit=15) và công tắc tatLocDuoiNhieu=1
  const rBm = await callSearch({ q: 'bông mút trang điểm', limit: '15' });
  const bmCodes = (rBm.payload?.results || []).map((r) => r.hsCode);
  check(
    '4k. GET /api/search "bông mút trang điểm" (limit=15): 96162000 đứng #1, 0 mã 7019*, 0 mã 6907*, 0 mã 4205*',
    rBm.statusCode === 200
      && bmCodes[0] === '96162000'
      && bmCodes.every((h) => !/^(7019|6907|4205)/.test(h)),
    bmCodes.join(','),
  );
  for (const qMut of ['mút tán kem nền', 'bông mút tán kem nền', 'mút tán phấn']) {
    const rMut = await callSearch({ q: qMut, limit: '15' });
    const mutCodes = (rMut.payload?.results || []).map((r) => r.hsCode);
    check(
      `4k2. GET /api/search "${qMut}" (limit=15): chỉ giữ 96162000 đứng #1, 0 mã nhiễu 7907*/8710*/2844*/3304*/3926*`,
      rMut.statusCode === 200
        && mutCodes.length === 1
        && mutCodes[0] === '96162000'
        && mutCodes.every((h) => !/^(7907|8710|2844|3304|3926)/.test(h)),
      mutCodes.join(','),
    );
  }
  const rBmFull = await callSearch({ q: 'bông mút trang điểm', limit: '15', tatLocDuoiNhieu: '1' });
  const bmFullCodes = (rBmFull.payload?.results || []).map((r) => r.hsCode);
  check(
    '4l. GET /api/search "bông mút trang điểm" với tatLocDuoiNhieu=1 trả đầy đủ đuôi như trước',
    rBmFull.statusCode === 200
      && bmFullCodes[0] === '96162000'
      && bmFullCodes.length > bmCodes.length
      && bmFullCodes.some((h) => /^(7019|6907|4205)/.test(h)),
    `${bmCodes.length} vs ${bmFullCodes.length}`,
  );

  // 4m-4n. Khóa sạch siblingCodes: 0 rò nút ảo ~r, 0 mã ngoài 8 số, 0 nameVi rỗng, không xuất mảng rỗng
  for (const [hs, expectPresent] of [
    ['21069069', true],
    ['12122190', false],
    ['14019000', true],
    ['28129000', false],
  ]) {
    const rHs = await callSearch({ q: hs, limit: '5' });
    const hit = (rHs.payload?.results || []).find((x) => x.hsCode === hs);
    const sibs = hit?.breadcrumb?.siblingCodes;
    const okShape = expectPresent
      ? Array.isArray(sibs)
        && sibs.length > 0
        && sibs.every((s) => /^\d{8}$/.test(s.hsCode) && !s.hsCode.includes('~r') && typeof s.nameVi === 'string' && s.nameVi.length > 0)
      : sibs === undefined;
    check(
      `4m. GET /api/search?q=${hs}: siblingCodes sạch (${expectPresent ? 'chỉ lá 8 số có nameVi' : 'không xuất mảng rỗng'})`,
      rHs.statusCode === 200 && Boolean(hit) && okShape,
      JSON.stringify(sibs),
    );
  }

  let badVirtual = 0;
  let badFormat = 0;
  let badEmptyName = 0;
  let totalWithSibs = 0;
  for (const hs of Object.keys(tax)) {
    if (!/^\d{8}$/.test(hs)) continue;
    const crumb = breadcrumbOf(hs);
    const sibs = searchHandler.buildSiblingCodes(crumb, tax);
    if (sibs.length > 0) totalWithSibs += 1;
    for (const s of sibs) {
      if (String(s.hsCode || '').includes('~r')) badVirtual += 1;
      if (!/^\d{8}$/.test(String(s.hsCode || ''))) badFormat += 1;
      if (!s.nameVi || !String(s.nameVi).trim()) badEmptyName += 1;
    }
  }
  check(
    `4n. Quét toàn bộ biểu thuế (${totalWithSibs} mã có siblingCodes): 0 nút ảo ~r, 0 mã sai 8 số, 0 nameVi rỗng`,
    totalWithSibs > 0 && badVirtual === 0 && badFormat === 0 && badEmptyName === 0,
    JSON.stringify({ totalWithSibs, badVirtual, badFormat, badEmptyName }),
  );
}

// 5. ReDoS guard (Quy tắc 6b): < 2000 ms cho chuỗi lặp 40000 từ
{
  const longBong = 'bông '.repeat(40000);
  const longChac = 'chạc '.repeat(40000);
  const longNeg = '(không phải '.repeat(40000);

  const t0 = performance.now();
  searchCandidates(longBong, { topCandidates: 10 });
  const searchMs = performance.now() - t0;

  const t1 = performance.now();
  cp.matchByText(longChac);
  const matchMs = performance.now() - t1;

  const t2 = performance.now();
  whenMaterialBoost(longChac, longNeg);
  const matMs = performance.now() - t2;

  require('../lib/tri-thuc/ho-so-chu').hoSoChu(); // chỉ mục dựng một lần lúc khởi động, không tính vào phép đo biểu thức
  const t3 = performance.now();
  await callSearch({ q: longChac, limit: '15' });
  const apiMs = performance.now() - t3;

  check(`5a. ReDoS searchCandidates("bông ".repeat(40000)) < 2000 ms (đo ${searchMs.toFixed(1)} ms)`, searchMs < 2000);
  check(`5b. ReDoS matchByText("chạc ".repeat(40000)) < 2000 ms (đo ${matchMs.toFixed(1)} ms)`, matchMs < 2000);
  check(`5c. ReDoS whenMaterialBoost(40000 từ lặp) < 2000 ms (đo ${matMs.toFixed(1)} ms)`, matMs < 2000);
  check(`5d. ReDoS GET /api/search("chạc ".repeat(40000)) < 2000 ms (đo ${apiMs.toFixed(1)} ms)`, apiMs < 2000);
}

console.log(`${passed}/${passed + failed} passed, ${failed} failed`);
if (failed) process.exit(1);
