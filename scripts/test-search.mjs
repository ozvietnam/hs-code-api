#!/usr/bin/env node
import './test-isolate-data.mjs';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(rootDir, 'package.json'));
const { searchCandidates } = require('./lib/search-utils');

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
  // Khởi động ấm trước khi đo 20 câu đa dạng
  searchCandidates('máy bơm nước', { topCandidates: 10 });
  const t0 = performance.now();
  for (const [q, opts] of warmQueries) {
    searchCandidates(q, { topCandidates: 10, ...opts });
  }
  const elapsedMs = performance.now() - t0;
  check(
    'perf-warm-20-diverse-queries',
    elapsedMs < 300,
    `20 câu đa dạng (ấm) mất ${elapsedMs.toFixed(1)} ms (< 300 ms)`,
    `20 câu đa dạng (ấm) mất ${elapsedMs.toFixed(1)} ms (>= 300 ms)`,
  );
}

console.log(`\n${passed}/${total} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
