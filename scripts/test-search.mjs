#!/usr/bin/env node
import './test-isolate-data.mjs';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(rootDir, 'package.json'));
const { searchCandidates, timTheoChu, removeDiacritics } = require('./lib/search-utils');

const casesPath = join(rootDir, 'tests', 'search-cases.json');
const cases = JSON.parse(readFileSync(casesPath, 'utf8'));

let passed = 0;
let failed = 0;
let total = 0;

function check(id, ok, passDetail, failDetail) {
  total += 1;
  if (ok) {
    passed += 1;
    console.log(`PASS ${id}: ${passDetail}`);
  } else {
    failed += 1;
    console.error(`FAIL ${id}: ${failDetail}`);
  }
}

for (const tc of cases) {
  const results = searchCandidates(tc.query, { topCandidates: 10 });
  const okCount = results.length >= (tc.minResults || 1);
  const topHs = results[0]?.hsCode || '';
  const okPrefix = !tc.topHsPrefix || topHs.startsWith(tc.topHsPrefix);
  check(
    tc.id,
    okCount && okPrefix,
    `"${tc.query}" -> ${results.length} (top ${topHs})`,
    `"${tc.query}" -> ${results.length} results, top=${topHs || 'none'}` +
      (tc.topHsPrefix ? ` (expected prefix ${tc.topHsPrefix})` : ''),
  );
}

// --- Hồi quy tối ưu searchCandidates (#1830): tất định, cô lập ACFTA, đủ nhánh & tốc độ ấm ---
{
  const a1 = searchCandidates('máy bơm nước', { topCandidates: 10 });
  const snap1 = JSON.stringify(a1);
  const origEligible = a1[0]?.taxAcftaChina?.eligible;
  const origNote = a1[0]?.taxAcftaChina?.noteVi;
  if (a1[0]?.taxAcftaChina) {
    a1[0].taxAcftaChina.eligible = !origEligible;
    a1[0].taxAcftaChina.noteVi = 'mutated';
  }
  const a2 = searchCandidates('máy bơm nước', { topCandidates: 10 });
  const snap2 = JSON.stringify(a2);
  check(
    'reg-acfta-isolation-and-determinism',
    a2.length > 0 &&
      origEligible !== undefined &&
      a2[0].taxAcftaChina?.eligible === origEligible &&
      a2[0].taxAcftaChina?.noteVi === origNote &&
      a2[0].taxAcftaChina !== a1[0].taxAcftaChina &&
      snap1 === snap2,
    'taxAcftaChina độc lập giữa các lần gọi và kết quả tất định',
    `eligible=${a2[0]?.taxAcftaChina?.eligible} vs ${origEligible}, deterministic=${snap1 === snap2}`,
  );
}

{
  const viAccented = searchCandidates('máy bơm nước', { topCandidates: 10 });
  const viPlain = searchCandidates('may bom nuoc', { topCandidates: 10 });
  const viNfd = searchCandidates('ma\u0301y bo\u031bm nu\u031bo\u031b\u0301c', { topCandidates: 10 });
  const nfdRow = searchCandidates('nước cốt dừa', { topCandidates: 10 });
  check(
    'reg-vi-accented-plain-nfd',
    viAccented[0]?.hsCode?.startsWith('8413') &&
      viPlain[0]?.hsCode?.startsWith('8413') &&
      viNfd[0]?.hsCode?.startsWith('8413') &&
      nfdRow.some((x) => x.hsCode === '21069093'),
    `có dấu=${viAccented[0]?.hsCode}, không dấu=${viPlain[0]?.hsCode}, NFD=${viNfd[0]?.hsCode}, dòng NFD=${nfdRow[0]?.hsCode}`,
    `vi=${viAccented[0]?.hsCode}, plain=${viPlain[0]?.hsCode}, nfd=${viNfd[0]?.hsCode}, coconut=${nfdRow[0]?.hsCode}`,
  );
}

{
  const cjk = searchCandidates('静止式变流器', { topCandidates: 10 });
  check(
    'reg-cjk-zh',
    cjk.length > 0 && cjk[0].hsCode.startsWith('850440'),
    `静止式变流器 -> ${cjk.length} (top ${cjk[0]?.hsCode})`,
    `len=${cjk.length}, top=${cjk[0]?.hsCode || 'none'}`,
  );
}

{
  const hsNum = searchCandidates('8501', { topCandidates: 10 });
  check(
    'reg-hs-numeric-8501',
    hsNum.length > 0 && hsNum.every((x) => x.hsCode.startsWith('8501')),
    `8501 -> ${hsNum.length} mã cùng nhóm`,
    `len=${hsNum.length}, top=${hsNum[0]?.hsCode || 'none'}`,
  );
}

{
  const csRes = searchCandidates('điện thoại', { topCandidates: 10, csOnly: true });
  check(
    'reg-cs-only-true',
    csRes.length > 0 && csRes.every((x) => x.hasPolicyWarning === true && Boolean(x.policyByHs)),
    `csOnly=true -> ${csRes.length} mã đều có cảnh báo chính sách`,
    `len=${csRes.length}, allCs=${csRes.every((x) => x.hasPolicyWarning)}`,
  );
}

{
  const liftRes = searchCandidates('thang máy lắp trong tòa nhà, động cơ điện', {
    topCandidates: 10,
    facts: { liftKind: 'chở người' },
  });
  const dec = liftRes.decisions?.[0];
  check(
    'reg-facts-decision-table',
    Boolean(dec && dec.status === 'RESOLVED' && dec.hs && liftRes.some((x) => x.hsCode === dec.hs)),
    `bảng quyết định chốt ${dec?.hs} (status=${dec?.status})`,
    `decisions=${JSON.stringify(liftRes.decisions || [])}`,
  );
}

{
  const m35 = searchCandidates('động cơ điện một chiều 3.5W 12V', { topCandidates: 10 });
  const m22 = searchCandidates('động cơ bước 2.2W 24VDC', { topCandidates: 10 });
  const m51 = searchCandidates('động cơ điện xoay chiều 3 pha 51W 380V', { topCandidates: 10 });
  check(
    'reg-motor-8501-branches',
    m35[0]?.hsCode === '85011049' && m22[0]?.hsCode === '85011022' && m51[0]?.hsCode === '85015119',
    `3.5W=${m35[0]?.hsCode}, 2.2W=${m22[0]?.hsCode}, 51W=${m51[0]?.hsCode}`,
    `3.5W=${m35[0]?.hsCode}, 2.2W=${m22[0]?.hsCode}, 51W=${m51[0]?.hsCode}`,
  );
}

{
  const mayRes = searchCandidates('máy giặt Toshiba 8kg', { topCandidates: 10 });
  const tvRes = searchCandidates('tivi màn hình LCD', { topCandidates: 10 });
  const acRes = searchCandidates('máy điều hòa Daikin', { topCandidates: 10 });
  const brandRes = searchCandidates('Samsung TV 55 inch', { topCandidates: 10 });
  check(
    'reg-may-tv-ac-brand',
    mayRes[0]?.hsCode?.startsWith('84') &&
      tvRes.length > 0 &&
      tvRes[0].hsCode.startsWith('8528') &&
      acRes.length > 0 &&
      acRes.every((x) => x.hsCode.startsWith('8415')) &&
      brandRes[0]?.hsCode?.startsWith('8528'),
    `máy=${mayRes[0]?.hsCode}, tivi=${tvRes[0]?.hsCode}, điều hòa=${acRes[0]?.hsCode}, brand=${brandRes[0]?.hsCode}`,
    `máy=${mayRes[0]?.hsCode}, tivi=${tvRes[0]?.hsCode}, điều hòa=${acRes[0]?.hsCode}, brand=${brandRes[0]?.hsCode}`,
  );
}

{
  const avoidRes = searchCandidates('tấm thép làm khuôn nhựa', { topCandidates: 10 });
  const aliasRes = searchCandidates('xi lanh khí nén', { topCandidates: 10 });
  check(
    'reg-trade-avoid-and-aliases',
    Boolean(avoidRes.tradeTermMatches?.length) &&
      Boolean(avoidRes.avoidPrefixes?.length) &&
      Boolean(avoidRes.avoidedByTradeRules?.length) &&
      avoidRes[0]?.hsCode?.startsWith('72') &&
      aliasRes.some((x) => Boolean(x.aliasMatch)) &&
      aliasRes[0]?.hsCode?.startsWith('8412'),
    `avoid=${avoidRes.avoidPrefixes?.join(',')}, top=${avoidRes[0]?.hsCode}; alias top=${aliasRes[0]?.hsCode}`,
    `avoidPrefixes=${avoidRes.avoidPrefixes?.length || 0}, avoided=${avoidRes.avoidedByTradeRules?.length || 0}, aliasTop=${aliasRes[0]?.hsCode}`,
  );
}

{
  const warmQueries = [
    ['8501', {}],
    ['điện thoại', {}],
    ['iPhone', {}],
    ['MacBook Pro M3', {}],
    ['máy giặt Toshiba 8kg', {}],
    ['tủ lạnh side-by-side', {}],
    ['Samsung TV 55 inch', {}],
    ['máy bơm nước', {}],
    ['máy điều hòa Daikin', {}],
    ['thép không gỉ', {}],
    ['ống nhựa PVC', {}],
    ['giày thể thao Nike', {}],
    ['smartphone iPhone 15 Pro unlocked', {}],
    ['van điện từ khí nén', {}],
    ['bàn nâng thủy lực', {}],
    ['nồi cơm điện', {}],
    ['tấm thép làm khuôn nhựa', {}],
    ['xi lanh khí nén', {}],
    ['静止式变流器', {}],
    ['động cơ điện xoay chiều 3 pha 51W 380V', {}],
  ];
  const warmLimitMs = process.env.CI ? 900 : 300;
  // Khởi động ấm trước khi đo 20 câu đa dạng
  searchCandidates('máy bơm nước', { topCandidates: 10 });
  const t0 = performance.now();
  for (const [q, opts] of warmQueries) {
    searchCandidates(q, { topCandidates: 10, ...opts });
  }
  const elapsedMs = performance.now() - t0;
  check(
    'perf-warm-20-diverse-queries',
    elapsedMs < warmLimitMs,
    `20 câu đa dạng (ấm) mất ${elapsedMs.toFixed(1)} ms (< ${warmLimitMs} ms)`,
    `20 câu đa dạng (ấm) mất ${elapsedMs.toFixed(1)} ms (>= ${warmLimitMs} ms)`,
  );
}

// --- Hồi quy P1a (#1830): tổ hợp mặt nạ bit, hasUsageMarker, phraseChecks, hasDupWord, topK & tốc độ ADR-0016 ---
{
  const khopChu = (q) => timTheoChu(q, { topCandidates: 15, csOnly: true }).filter((x) => x.source === 'tax.json'); // mặt nạ bit chỉ lọc dòng khớp chữ, không lọc dòng từ điển đưa vào
  const mayCs = khopChu('máy bơm nước');
  const tiviCs = khopChu('tivi màn hình LCD');
  const acCs = khopChu('máy điều hòa Daikin');
  const ltRes = searchCandidates('động vật linh trưởng sống', { topCandidates: 10 });
  const nonLtRes = searchCandidates('động vật sống', { topCandidates: 50 });
  const may8413 = searchCandidates('máy bơm nước 8413', { topCandidates: 50 });
  const may8413NonMay = may8413.filter(
    (x) =>
      x.hsCode.startsWith('8413') &&
      !x.nameVi.toLowerCase().includes('máy') &&
      !x.nameVi.toLowerCase().includes('may'),
  );
  check(
    'reg-bitmask-combos',
    mayCs.length > 0 &&
      mayCs.every((x) => x.hasPolicyWarning === true && /m[aá]y/i.test(x.nameVi)) &&
      tiviCs.length > 0 &&
      tiviCs.every((x) => x.hasPolicyWarning === true && x.hsCode.startsWith('852')) &&
      acCs.length > 0 &&
      acCs.every((x) => x.hasPolicyWarning === true && x.hsCode.startsWith('8415')) &&
      ltRes[0]?.hsCode === '01061100' &&
      nonLtRes.length > 0 &&
      !nonLtRes.some((x) => removeDiacritics(x.nameVi.toLowerCase()).includes('linh truong')) &&
      may8413[0]?.hsCode?.startsWith('8413') &&
      may8413NonMay.length > 0,
    `may+cs=${mayCs.length}, tivi+cs=${tiviCs.length}, ac+cs=${acCs.length}, lt=${ltRes[0]?.hsCode}, may+8413 non-may=${may8413NonMay.length}`,
    `mayCs=${mayCs.length}, tiviCs=${tiviCs.length}, acCs=${acCs.length}, lt=${ltRes[0]?.hsCode}, may8413NonMay=${may8413NonMay.length}`,
  );
}

{
  const riceCooker = searchCandidates('nồi cơm điện', { topCandidates: 10 });
  const usageSwitch = searchCandidates('công tắc dùng cho nồi cơm điện', { topCandidates: 10 });
  const usagePart = searchCandidates('bộ phận của máy bơm nước', { topCandidates: 10 });
  const usageFor = searchCandidates('ống nhựa dùng để dẫn nước sạch', { topCandidates: 10 });
  check(
    'reg-usage-marker-own-checks',
    riceCooker[0]?.hsCode?.startsWith('8516') &&
      usageSwitch[0]?.hsCode === '85365040' &&
      usagePart.length > 0 &&
      usageFor.length > 0,
    `nồi cơm=${riceCooker[0]?.hsCode}, công tắc dùng cho=${usageSwitch[0]?.hsCode}, bộ phận=${usagePart[0]?.hsCode}, dùng để=${usageFor[0]?.hsCode}`,
    `rice=${riceCooker[0]?.hsCode}, switch=${usageSwitch[0]?.hsCode}, partLen=${usagePart.length}, forLen=${usageFor.length}`,
  );
}

{
  const phraseRes = searchCandidates('máy bơm nước ly tâm', { topCandidates: 10 });
  const singleRes = searchCandidates('bơm', { topCandidates: 10 });
  const dupMay1 = searchCandidates('máy bơm nước máy bơm nước', { topCandidates: 10 });
  const dupMay2 = searchCandidates('máy bơm nước máy bơm nước', { topCandidates: 10 });
  const dupVan = searchCandidates('van khí nén van khí nén 8481 8481', { topCandidates: 10 });
  const exactScoreParity =
    dupMay1.length === dupMay2.length &&
    dupMay1.every((x, i) => x.hsCode === dupMay2[i].hsCode && Object.is(x.score, dupMay2[i].score));
  check(
    'reg-phrase-checks-and-dup-words',
    phraseRes[0]?.hsCode?.startsWith('8413') &&
      singleRes.length > 0 &&
      phraseRes[0].score > singleRes[0].score &&
      dupMay1[0]?.hsCode?.startsWith('8413') &&
      dupVan[0]?.hsCode?.startsWith('8481') &&
      exactScoreParity,
    `phrase top=${phraseRes[0]?.hsCode}(${phraseRes[0]?.score}), dupMay=${dupMay1[0]?.hsCode}, dupVan=${dupVan[0]?.hsCode}`,
    `phrase=${phraseRes[0]?.hsCode}(${phraseRes[0]?.score}), single=${singleRes[0]?.score}, dupMay=${dupMay1[0]?.hsCode}, dupVan=${dupVan[0]?.hsCode}, parity=${exactScoreParity}`,
  );
}

{
  const qTop = 'hộp đựng bằng nhựa polypropylene PP nắp bật kín dùng đựng thực phẩm';
  const top0 = timTheoChu(qTop, { topCandidates: 0 });
  const top5 = timTheoChu(qTop, { topCandidates: 5 });
  const top10 = timTheoChu(qTop, { topCandidates: 10 });
  const top100 = timTheoChu(qTop, { topCandidates: 100 });
  const prefixMatch5 = top5.every(
    (x, i) => x.hsCode === top100[i]?.hsCode && Object.is(x.score, top100[i]?.score),
  );
  const prefixMatch10 = top10.every(
    (x, i) => x.hsCode === top100[i]?.hsCode && Object.is(x.score, top100[i]?.score),
  );
  const liftNoFact = searchCandidates('thang máy lắp trong tòa nhà, động cơ điện', { topCandidates: 10 });
  const liftPassenger = searchCandidates('thang máy lắp trong tòa nhà, động cơ điện', {
    topCandidates: 10,
    facts: { liftKind: 'chở người' },
  });
  check(
    'reg-topk-consistency-and-live-facts',
    top0.length === 0 &&
      top5.length === 5 &&
      top10.length === 10 &&
      top100.length > 10 &&
      prefixMatch5 &&
      prefixMatch10 &&
      liftNoFact.decisions?.[0]?.status !== 'RESOLVED' &&
      liftPassenger.decisions?.[0]?.status === 'RESOLVED',
    `top0=0, top5/top10 khớp tuyệt đối tiền tố top100 (${top100.length}), facts sống không bị cache`,
    `lens=[${top0.length},${top5.length},${top10.length},${top100.length}], p5=${prefixMatch5}, p10=${prefixMatch10}, st0=${liftNoFact.decisions?.[0]?.status}, st1=${liftPassenger.decisions?.[0]?.status}`,
  );
}

{
  const samePrefix = (sub, full) =>
    sub.every((x, i) => x.hsCode === full[i]?.hsCode && Object.is(x.score, full[i]?.score));
  const fullTxt = timTheoChu('máy bơm nước', { topCandidates: Infinity });
  const nanTxt = timTheoChu('máy bơm nước', { topCandidates: Number.NaN });
  const zeroTxt = timTheoChu('máy bơm nước', { topCandidates: 0 });
  const negZeroTxt = timTheoChu('máy bơm nước', { topCandidates: -0 });
  const negOneTxt = timTheoChu('máy bơm nước', { topCandidates: -1 });
  const frac05Txt = timTheoChu('máy bơm nước', { topCandidates: 0.5 });
  const frac25Txt = timTheoChu('máy bơm nước', { topCandidates: 2.5 });
  const negInfTxt = timTheoChu('máy bơm nước', { topCandidates: -Infinity });
  const str5Txt = timTheoChu('máy bơm nước', { topCandidates: '5' });

  const fullHs9811 = timTheoChu('9811', { topCandidates: Infinity });
  const negOneHs9811 = timTheoChu('9811', { topCandidates: -1 });
  const fullHs8501 = timTheoChu('8501', { topCandidates: Infinity });
  const negOneHs8501 = timTheoChu('8501', { topCandidates: -1 });
  const nanHs8501 = timTheoChu('8501', { topCandidates: Number.NaN });
  const frac25Hs8501 = timTheoChu('8501', { topCandidates: 2.5 });

  check(
    'reg-top-candidates-edge-limits',
    fullTxt.length > 5 &&
      nanTxt.length === 0 &&
      zeroTxt.length === 0 &&
      negZeroTxt.length === 0 &&
      negInfTxt.length === 0 &&
      frac05Txt.length === 0 &&
      negOneTxt.length === fullTxt.length - 1 &&
      samePrefix(negOneTxt, fullTxt) &&
      frac25Txt.length === 2 &&
      samePrefix(frac25Txt, fullTxt) &&
      str5Txt.length === 5 &&
      samePrefix(str5Txt, fullTxt) &&
      fullHs9811.length > 0 &&
      negOneHs9811.length === Math.max(0, fullHs9811.length - 1) &&
      samePrefix(negOneHs9811, fullHs9811) &&
      fullHs8501.length > 5 &&
      negOneHs8501.length === fullHs8501.length - 1 &&
      samePrefix(negOneHs8501, fullHs8501) &&
      nanHs8501.length === 0 &&
      frac25Hs8501.length === 2 &&
      samePrefix(frac25Hs8501, fullHs8501),
    `txt full=${fullTxt.length}, -1=${negOneTxt.length}, 2.5=${frac25Txt.length}, '5'=${str5Txt.length}; 9811 full=${fullHs9811.length}/-1=${negOneHs9811.length}; 8501 full=${fullHs8501.length}/-1=${negOneHs8501.length}`,
    `txt=[${fullTxt.length},${nanTxt.length},${zeroTxt.length},${negOneTxt.length},${frac25Txt.length},${str5Txt.length}], 9811=[${fullHs9811.length},${negOneHs9811.length}], 8501=[${fullHs8501.length},${negOneHs8501.length},${nanHs8501.length},${frac25Hs8501.length}]`,
  );
}

{
  const beforeShort = searchCandidates('máy bơm nước', { topCandidates: 10 });
  const beforeSnap = JSON.stringify(beforeShort);
  const words45 = [
    'máy',
    'bơm',
    'nước',
    'ly',
    'tâm',
    ...Array.from({ length: 42 }, (_, idx) => `tuvungbonmuoi${idx + 1}`),
  ].join(' ');
  const words85 = [
    'máy',
    'bơm',
    'nước',
    'ly',
    'tâm',
    'điện',
    'thép',
    'nhựa',
    ...Array.from({ length: 82 }, (_, idx) => `tuvungtammuoi${idx + 1}`),
  ].join(' ');
  const res45 = searchCandidates(words45, { topCandidates: 10 });
  const res85 = searchCandidates(words85, { topCandidates: 10 });
  const afterShort = searchCandidates('máy bơm nước', { topCandidates: 10 });
  const afterSnap = JSON.stringify(afterShort);
  const exactAfter =
    beforeSnap === afterSnap &&
    beforeShort.length === afterShort.length &&
    beforeShort.every((x, i) => x.hsCode === afterShort[i].hsCode && Object.is(x.score, afterShort[i].score));
  check(
    'reg-long-query-over-80-unique-words',
    res45.length > 0 && res85.length > 0 && exactAfter,
    `truy vấn 47 từ (${res45.length}) và 90 từ (${res85.length}) chạy sạch, truy vấn ngắn sau đó bất biến`,
    `res45=${res45.length}, res85=${res85.length}, exactAfter=${exactAfter}`,
  );
}

{
  const avoidCheck = searchCandidates('tấm thép làm khuôn nhựa', { topCandidates: 10 });
  const avoidedList = avoidCheck.avoidedByTradeRules || [];
  const allHaveNameVi =
    avoidedList.length > 0 &&
    avoidedList.every(
      (a) => typeof a.hsCode === 'string' && a.hsCode.length > 0 && typeof a.nameVi === 'string' && a.nameVi.trim().length > 0,
    );
  check(
    'reg-trade-avoid-namevi-preserved',
    allHaveNameVi,
    `avoidedByTradeRules (${avoidedList.length} mục) đều giữ đủ nameVi chuỗi khác rỗng`,
    `avoidedCount=${avoidedList.length}, sample=${JSON.stringify(avoidedList.slice(0, 2))}`,
  );
}

{
  const adr20Queries = [
    'hộp đựng bằng nhựa polypropylene PP nắp bật kín dùng đựng thực phẩm',
    'bồn chứa bằng hợp kim nhôm dung tích 500 lít dùng trong nhà máy thực phẩm',
    'bình đun nước siêu tốc bằng thép không gỉ công suất 1800W dùng trong gia đình',
    'tấm nhựa POM đặc không xốp chưa gia cố kích thước 10x500x1000mm',
    'thanh tròn đặc bằng nhựa POM polyoxymethylene đường kính 30mm',
    'ống nhựa TPU dẻo dẫn khí nén có cốt gia cố vải dệt',
    'xi lanh khí nén tác động kép thân hợp kim nhôm hành trình 100mm',
    'mô đun ngõ vào số PLC dùng cho bộ điều khiển lập trình',
    'đèn pha LED chiếu sáng nhà xưởng công suất 150W vỏ nhôm',
    'ổ cứng thể rắn SSD giao tiếp NVMe dùng cho máy tính',
    'cánh quạt bằng nhựa dùng riêng cho quạt thông gió công nghiệp',
    'dây cáp điện bọc nhựa PVC cách điện áp suất làm việc 300V có đầu nối',
    'động cơ điện một chiều 24V công suất 20W vỏ nhôm',
    'động cơ điện xoay chiều một pha công suất 500W dùng cho máy bơm nước',
    'keo dán công nghiệp gốc polyurethane đóng phuy 200 kg',
    'van giảm áp khí nén model AR2000 cổng ren 1/4 inch',
    'móng tay nhân tạo bằng nhựa acrylic gắn trang trí',
    'bàn ủi hơi nước cầm tay công suất 1200W',
    'máy bơm nước ly tâm trục ngang thân gang họng hút xả 50mm',
    'bộ lọc khí nén công nghiệp cốc lọc polycarbonate cổng 1/2 inch',
  ];
  const adrLimitMs = process.env.CI ? 600 : 250;
  for (const q of adr20Queries) searchCandidates(q, { topCandidates: 10 });
  const tAdr0 = performance.now();
  for (const q of adr20Queries) searchCandidates(q, { topCandidates: 10 });
  const adrElapsedMs = performance.now() - tAdr0;
  check(
    'perf-warm-20-adr0016-queries',
    adrElapsedMs < adrLimitMs,
    `20 ca ADR-0016 (ấm) mất ${adrElapsedMs.toFixed(1)} ms (< ${adrLimitMs} ms)`,
    `20 ca ADR-0016 (ấm) mất ${adrElapsedMs.toFixed(1)} ms (>= ${adrLimitMs} ms)`,
  );
}

// Từ điển tên hàng (lib/tri-thuc/dau-ten.js): so từ đầu tên khách, tên nằm giữa câu không được tính
{
  const { nhomTheoTen } = require('./lib/tri-thuc/dau-ten');
  const nhom = (q) => nhomTheoTen(q).map((x) => x.ma4);
  const dau = (q) => searchCandidates(q, { topCandidates: 20 })[0]?.hsCode.slice(0, 4);
  for (const [q, dung] of [['áo thun cotton', '6109'], ['máy đo huyết áp', '9018'], ['muối sulphat', '2833'], ['ao thun cotton', '6109']]) check(`dau-ten "${q}" đứng đầu nhóm ${dung}`, dau(q) === dung, dung, String(dau(q)));
  for (const [q, chua] of [['túi đựng máy tính xách tay', '8471'], ['vỏ hộp đựng tai nghe', '8518']]) {
    check(`dau-ten CA NGƯỢC "${q}": món được chứa không đứng đầu`, !nhom(q).includes(chua) && dau(q) !== chua, `đứng đầu ${dau(q)}`, `${nhom(q).slice(0, 3).join(' ')}, đứng đầu ${dau(q)}`);
  }
  check('dau-ten tên phải hỏi thì trả đủ các cách đọc', ['3923', '3924'].every((x) => nhom('hộp nhựa đựng thực phẩm').includes(x)), '3923 và 3924', nhom('hộp nhựa đựng thực phẩm').join(' '));
  check('dau-ten một từ chung không kéo tên ghép ("bàn" không phải "bàn chải")', !nhom('bàn').includes('9603'), 'không có 9603', nhom('bàn').join(' '));
  check('dau-ten có dấu thì phải đúng dấu, không dấu thì khớp bỏ dấu', nhom('ao thun').includes('6109') && !nhom('ào thun').length, 'ao thun có 6109, ào thun không có gì', `${nhom('ao thun')} | ${nhom('ào thun')}`);
  check('dau-ten tổng điểm không quá 1, khớp một phần thì được đúng phần đó', Math.abs(nhomTheoTen('áo thun').reduce((a, x) => a + x.diem, 0) - 1) < 1e-9 && nhomTheoTen('áo thun vải lạ hoắc').reduce((a, x) => a + x.diem, 0) < 0.5, '1 và dưới 0,5', String(nhomTheoTen('áo thun vải lạ hoắc').reduce((a, x) => a + x.diem, 0)));
  for (const [ten, f, q] of [['nhomTheoTen', nhomTheoTen, 'máy bơm nước '.repeat(13500)], ['searchCandidates', searchCandidates, 'dùng cho máy '.repeat(13500)]]) {
    const t0 = performance.now(); f(q); const ms = performance.now() - t0;
    check(`dau-ten ${ten} câu 40.000 từ lặp dưới 2 giây`, ms < 2000, `${ms.toFixed(0)} ms`, `${ms.toFixed(0)} ms`);
  }
}

// Xếp lại theo hồ sơ chữ của nhóm: searchCandidates so với phần chỉ so chữ (timTheoChu)
{
  const { filterLowConfidence } = require('./lib/search-low-confidence');
  const cu = (q) => timTheoChu(q, { topCandidates: 20 });
  const nhomCua = (ds) => [...new Set(filterLowConfidence(ds).results.map((c) => c.hsCode.slice(0, 4)))];
  const moi = (q) => nhomCua(searchCandidates(q, { topCandidates: 20 }));
  for (const [q, dung, trong] of [['bép hàn', ['8468', '8515'], 2], ['sữa rửa mặt', ['3401'], 1], ['thực phẩm chức năng', ['2106'], 1], ['màng co PE', ['3920'], 2], ['bạt che', ['6306'], 3],
    ['trạm sạc ô tô', ['8504'], 1], ['Thuốc không kê đơn', ['3004'], 1], ['máy tính xách tay', ['8471'], 1], ['ghế văn phòng', ['9401'], 1], ['giày thể thao', ['6402', '6404'], 2],
    ['bàn nâng thủy lực', ['8428'], 1], ['bếp từ', ['8516'], 1], ['quạt điện', ['8414'], 1], ['đồng hồ đeo tay', ['9102'], 1]]) {
    const n = moi(q);
    check(`ho-so-chu ${q}`, dung.every((x) => n.indexOf(x) >= 0 && n.indexOf(x) < Math.max(trong, dung.length)), n.slice(0, 4).join(' '), `${n.slice(0, 6).join(' ')} (cần ${dung.join(', ')} trong ${trong} nhóm đầu)`);
  }
  const ma = (ds) => ds.map((c) => `${c.hsCode}:${c.score}`).join();
  for (const q of ['hàng tốt giá rẻ', 'trạm sạc', 'giay the thao', '8509', '电磁阀', 'chạc ba ren sắt khí nén']) {
    check(`ho-so-chu CA NGƯỢC ${q}`, ma(searchCandidates(q, { topCandidates: 20 })) === ma(cu(q)), 'giữ nguyên kết quả cũ', 'câu này không được xếp lại');
  }
  const lechLimit = ['đồng hồ đeo tay', 'kem đánh răng', 'dao nhà bếp', 'dầu thủy lực', 'đệm cao su'].filter((q) => {
    const du = searchCandidates(q, { topCandidates: 20 }).map((c) => c.hsCode);
    return [1, 3].some((n) => searchCandidates(q, { topCandidates: n }).map((c) => c.hsCode).join() !== du.slice(0, n).join());
  });
  check('ho-so-chu limit nhỏ không đổi thứ tự', lechLimit.length === 0, 'limit 1 và 3 trùng phần đầu của 20', lechLimit.join(', '));
  check('ho-so-chu Chương 98 không chiếm chỗ khi limit nhỏ', !searchCandidates('đệm cao su', { topCandidates: 1 })[0].hsCode.startsWith('98')
    && searchCandidates('đệm cao su', { topCandidates: 20, giuChuong98: true }).some((c) => c.hsCode.startsWith('98')), 'đệm cao su ra mã thật; xin Chương 98 thì vẫn có', 'sai thứ tự Chương 98');
  const thuoc = searchCandidates('Thuốc không kê đơn', { topCandidates: 20 });
  check('ho-so-chu bảng quyết định của nhóm khác không theo sang', !thuoc.decisions && thuoc.every((c) => !c.decision), 'không còn câu hỏi về chip cho thuốc', JSON.stringify(thuoc.decisions || []).slice(0, 200));
  check('ho-so-chu dòng đưa thêm có tên tiếng Trung', thuoc[0].source === 'ho-so-chu' && Boolean(thuoc[0].nameZh), String(thuoc[0].nameZh), JSON.stringify(thuoc[0]).slice(0, 200));
  // Bỏ đuôi lạc (lib/search-low-confidence.js#boDuoiLac): đo máy thật 23/12/2026, sau các dòng đúng là đĩa từ, ô tô, lưu huỳnh, gỗ.
  const { boDuoiLac } = require('./lib/search-low-confidence');
  const chuongCua = (q) => [...new Set(boDuoiLac(searchCandidates(q, { topCandidates: 20 })).results.map((c) => c.hsCode.slice(0, 2)))].join();
  check('bo-duoi-lac giày thể thao chỉ còn chương 64', chuongCua('giày thể thao') === '64', '64', chuongCua('giày thể thao'));
  check('bo-duoi-lac loa bluetooth không còn lưu huỳnh, gỗ, sợi', !/25|44|56|58|73/.test(chuongCua('loa bluetooth')) && /85/.test(chuongCua('loa bluetooth')), chuongCua('loa bluetooth'), chuongCua('loa bluetooth'));
  const gia = (ds) => boDuoiLac(ds.map(([hsCode, score, them]) => ({ hsCode, score, ...them }))).results.map((c) => c.hsCode.slice(0, 2)).join();
  const chuaChac = [['39249090', 300], ...Array.from({ length: 9 }, (_, i) => [`732393${i}0`, 60]), ['25030000', 53], ['85167990', 90]];
  check('bo-duoi-lac máy chưa chắc: mười dòng đầu ở lại dù điểm thấp, đuôi sau đó chỉ bỏ dòng dưới 80', [...new Set(gia(chuaChac).split(','))].join() === '39,73,85', '39,73,85', gia(chuaChac));
  for (const [q, dung] of [['bạt che', '6306'], ['bép hàn', '8515']]) {
    const con = [...new Set(boDuoiLac(searchCandidates(q, { topCandidates: 20 })).results.map((c) => c.hsCode.slice(0, 4)))];
    check(`bo-duoi-lac nhóm đúng nằm trong mười dòng đầu mà điểm thấp: "${q}" vẫn còn nhóm ${dung}`, con.includes(dung), dung, con.join());
  }
const dauDS = [['64041190', 441], ['64032000', 260], ['64029990', 250], ['64011000', 245], ['64061090', 240], ['64052000', 239], ['64041910', 238], ['64035990', 237], ['64039990', 236], ['64019200', 235]];
  check('bo-duoi-lac máy đã chắc thì đuôi sau mười dòng chỉ giữ từ nửa điểm, dòng cùng chương, cùng nhóm với mười dòng đầu', gia([...dauDS, ['42022100', 230], ['85232983', 179], ['64062010', 90]]) === [...dauDS.map(() => '64'), '42', '64'].join(), 'bỏ 8523', gia([...dauDS, ['42022100', 230], ['85232983', 179], ['64062010', 90]]));
  for (const [q, dung] of [['Thạch rau câu vị đào U', '2106'], ['Bộ hãm điện (brake) cẩu điện 2 tấn', '8431'], ['găng tay bảo hộ nitrile', '4015'], ['Thuốc kê đơn SIVKORT Sterile Suspension Injection', '3004']]) {
    const con = [...new Set(boDuoiLac(searchCandidates(q, { topCandidates: 20 })).results.map((c) => c.hsCode.slice(0, 4)))];
    check(`bo-duoi-lac dòng đầu sai mà điểm cao: "${q}" vẫn còn nhóm ${dung}`, con.includes(dung), dung, con.join());
  }
  check('câu lẫn số hiệu nhóm và chữ Trung không bị báo thiếu tên tiếng Trung', !/tiếng Trung/.test(filterLowConfidence([], '8504 静止式变流器').suggestionVi), 'lời gợi ý chung', filterLowConfidence([], '8504 静止式变流器').suggestionVi);
  check('bo-duoi-lac không bỏ tiền lệ khai, từ điển tên thương mại, bảng quyết định', gia([['64041190', 441], ['85232983', 60, { aliasMatch: {} }], ['39249090', 60, { tradeMatch: {} }], ['73239310', 60, { decision: {} }]]) === '64,85,39,73', 'giữ đủ', 'mất dòng có căn cứ');
  const han = filterLowConfidence(searchCandidates('电水壶', { topCandidates: 20 }), '电水壶');
  check('tim tieng Trung khong ra thi chi cach tim lai', han.lowConfidence && /tiếng Việt/.test(han.suggestionVi) && !/tiếng Trung/.test(filterLowConfidence([], 'xyz').suggestionVi), han.suggestionVi, JSON.stringify(han).slice(0, 200));
  // Thông báo phân loại nửa THU không được nạp vào hồ sơ, nên là đề chưa từng thấy.
  const { nuaCuaSo } = require('./lib/tri-thuc/chia-doi-tb-tchq');
  const kho = require('./data/precedents.json');
  const de = [];
  for (const hs of Object.keys(kho).sort()) {
    if (!/^\d{8}$/.test(hs) || !Array.isArray(kho[hs])) continue;
    for (const p of kho[hs]) {
      const ten = String(p.productName || '').split(/[;.—]| - /)[0].trim();
      if (nuaCuaSo(p.tbTchqNumber) === 'THU' && ten.length > 5 && ten.length < 160 && !/SKIP/.test(ten)) de.push([ten, hs.slice(0, 4)]);
    }
  }
  let truoc = 0; let sau = 0; let n = 0;
  for (let i = 0; i < de.length; i += 5) { n += 1; if (nhomCua(cu(de[i][0]))[0] === de[i][1]) truoc += 1; if (moi(de[i][0])[0] === de[i][1]) sau += 1; }
  check('ho-so-chu thông báo chưa từng nạp', sau >= n * 0.35 && sau >= truoc * 1.5, `nhóm đứng đầu đúng ${truoc} lên ${sau} trên ${n}`, `nhóm đứng đầu đúng ${truoc} lên ${sau} trên ${n}`);
}

console.log(`\n${passed}/${total} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
