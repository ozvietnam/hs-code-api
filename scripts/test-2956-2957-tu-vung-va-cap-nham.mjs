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
const { searchCandidates } = require(path.join(ROOT, 'lib', 'search-utils.js'));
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
    'mút tán nền',
    'bông phấn trang điểm',
    'miếng xoa mỹ phẩm',
    'bông tán kem nền',
    'bông mút vô cực',
    'makeup sponge',
    'cosmetic puff',
    'powder puff',
    'beauty sponge',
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
  for (const neg of ['kem nền che khuyết điểm', 'cọ trang điểm lông mềm', 'bông tẩy trang 100 miếng', 'son môi kèm bông mút']) {
    check(
      `1g. Ca ngược "${neg}" không kích hoạt bong-mut-trang-diem-9616`,
      !(lookupTradeTerms(neg).matches || []).some((m) => m.entryId === 'bong-mut-trang-diem-9616'),
    );
  }
}

// 2. #2957 Mục 4 — Mở rộng chac-chia-phu-kien-ong (73079910, 73071900)
{
  for (const q of ['chạc ba ren', 'chạc 3 khí nén', 'nối chữ t', 'pipe tee', 'pneumatic tee', 'chạc ba ren sắt khí nén']) {
    check(
      `2a. lookupTradeTerms("${q}") khớp chac-chia-phu-kien-ong`,
      (lookupTradeTerms(q).matches || []).some((m) => m.entryId === 'chac-chia-phu-kien-ong'),
    );
  }
  for (const neg of ['van bi khí nén', 'bộ lọc khí nén']) {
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

// 4. ReDoS guard (Quy tắc 6b): < 2000 ms cho chuỗi lặp 40000 từ
{
  const t0 = performance.now();
  searchCandidates('bông '.repeat(40000), { topCandidates: 10 });
  const searchMs = performance.now() - t0;

  const t1 = performance.now();
  cp.matchByText('chạc '.repeat(40000));
  const matchMs = performance.now() - t1;

  check(`4a. ReDoS searchCandidates("bông ".repeat(40000)) < 2000 ms (đo ${searchMs.toFixed(1)} ms)`, searchMs < 2000);
  check(`4b. ReDoS matchByText("chạc ".repeat(40000)) < 2000 ms (đo ${matchMs.toFixed(1)} ms)`, matchMs < 2000);
}

console.log(`${passed}/${passed + failed} passed, ${failed} failed`);
if (failed) process.exit(1);
