#!/usr/bin/env node
/**
 * Kiểm thử cho cổng kiểm Bảng năng lực đội agy (`scripts/kiem-nang-luc-doi.mjs` — #1922).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kiemNangLucDoiText } from './kiem-nang-luc-doi.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOC_PATH = path.join(ROOT, 'docs', 'tu-nang-cap', 'nang-luc-doi.md');

let passed = 0;
let failed = 0;

function runCase(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL ${name}: ${err.message}`);
    failed++;
  }
}

const liveText = fs.readFileSync(DOC_PATH, 'utf8');

runCase('tệp thật docs/tu-nang-cap/nang-luc-doi.md đạt chuẩn vào ngày đo và sát trần 14 ngày', () => {
  const m = /-\s*\*\*Ngày đo:\*\*\s*`(\d{4}-\d{2}-\d{2})`/.exec(liveText);
  assert.ok(m, 'Phải tìm thấy ít nhất một Ngày đo trong tệp thật');
  const kq0 = kiemNangLucDoiText(liveText, { ngayHienTai: m[1] });
  assert.equal(kq0.ok, true, kq0.loi.join('; '));

  const dt = new Date(`${m[1]}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 14);
  const day14 = dt.toISOString().slice(0, 10);
  const kq14 = kiemNangLucDoiText(liveText, { ngayHienTai: day14 });
  assert.equal(kq14.ok, true, kq14.loi.join('; '));
});

runCase('ca ngược 1: mục quá 14 ngày (ngày thứ 15) bị báo đỏ bắt đo lại', () => {
  const m = /-\s*\*\*Ngày đo:\*\*\s*`(\d{4}-\d{2}-\d{2})`/.exec(liveText);
  const dt = new Date(`${m[1]}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + 15);
  const day15 = dt.toISOString().slice(0, 10);
  const kq15 = kiemNangLucDoiText(liveText, { ngayHienTai: day15 });
  assert.equal(kq15.ok, false);
  assert.ok(kq15.loi.some((x) => x.includes('quá 15 ngày (> 14 ngày)')));
});

runCase('ca ngược 2: thiếu dòng Ngày đo ở bất kỳ mục nào bị báo đỏ', () => {
  const broken = liveText.replace(/-\s*\*\*Ngày đo:\*\*\s*`\d{4}-\d{2}-\d{2}`/, '- Ghi chú không ngày');
  const kq = kiemNangLucDoiText(broken, { ngayHienTai: '2026-11-29' });
  assert.equal(kq.ok, false);
  assert.ok(kq.loi.some((x) => x.includes('Thiếu dòng "- **Ngày đo:**')));
});

runCase('ca ngược 3: mục 4 vượt 5 dòng hoặc thiếu mã PR #số bị báo đỏ', () => {
  const noPr = liveText.replace('(`#2487`, `#2488`)', '(không dẫn PR)');
  const kqNoPr = kiemNangLucDoiText(noPr, { ngayHienTai: '2026-11-29' });
  assert.equal(kqNoPr.ok, false);
  assert.ok(kqNoPr.loi.some((x) => x.includes('Thiếu dẫn chứng PR')));

  const over5 = liveText.replace(
    '4. Tổng hợp nghiên cứu kiến trúc phân loại HS tự động và sổ tay bẫy thực tế liên chương (`#2487`, `#2488`).',
    [
      '4. Tổng hợp nghiên cứu kiến trúc phân loại HS tự động (`#2487`).',
      '  5. Bổ sung nguồn thực tế liên chương (`#2488`).',
      '  6. Dòng thứ sáu vượt trần năm dòng (`#2511`).',
    ].join('\n'),
  );
  const kqOver5 = kiemNangLucDoiText(over5, { ngayHienTai: '2026-11-29' });
  assert.equal(kqOver5.ok, false);
  assert.ok(kqOver5.loi.some((x) => x.includes('vượt trần tối đa 5 dòng')));
});

runCase('ca ngược 4: mục 6 vượt quá 3 dòng đánh số bị báo đỏ', () => {
  const extra6 = liveText.replace(
    '3. **Bảng phối hợp `/swarm` nhiều vai có bộ nhớ chung (`swarm_pane`):** Sẽ thử ở thẻ rà chéo xung đột 6 kho từ vựng (`G1-2`) hoặc thẻ kiểm chéo liên chương sau khi xong hàng đợi M-82.',
    [
      '3. **Bảng phối hợp `/swarm` nhiều vai có bộ nhớ chung (`swarm_pane`):** Sẽ thử ở thẻ `G1-2`.',
      '  4. **Mục thứ tư vượt trần ba mục:** Sẽ thử ở thẻ `#2483`.',
    ].join('\n'),
  );
  const kq = kiemNangLucDoiText(extra6, { ngayHienTai: '2026-11-29' });
  assert.equal(kq.ok, false);
  assert.ok(kq.loi.some((x) => x.includes('vượt trần tối đa 3 mục')));
});

runCase('ca ngược 5: rò rỉ địa chỉ mạng nội bộ riêng tư hoặc email trong nang-luc-doi.md bị chặn đỏ', () => {
  const fakeIp = ['192', '168', '0', '99'].join('.');
  const leak = `${liveText}\n<!-- ${fakeIp} -->\n`;
  const kq = kiemNangLucDoiText(leak, { ngayHienTai: '2026-11-29' });
  assert.equal(kq.ok, false);
  assert.ok(kq.loi.some((x) => x.includes('mạng nội bộ riêng tư')));
});

runCase('ca ngược 6: chứa ký hiệu phần trăm trong nang-luc-doi.md bị chặn đỏ', () => {
  const pct = `${liveText}\n- Ghi chú sai quy ước: 95\x25.\n`;
  const kq = kiemNangLucDoiText(pct, { ngayHienTai: '2026-11-29' });
  assert.equal(kq.ok, false);
  assert.ok(kq.loi.some((x) => x.includes('phần trăm')));
});

runCase('ca ngược 7: bỏ một mục của Máy 4 (hitachi-agy) hoặc thiếu hẳn Máy 4 thì kiểm phải đỏ', () => {
  const idxMay4 = liveText.indexOf('## Máy 4: `hitachi-agy`');
  assert.ok(idxMay4 > 0, 'Phải có Máy 4 hitachi-agy trong tệp thật');
  const head = liveText.slice(0, idxMay4);
  const tail = liveText.slice(idxMay4).replace('### 5. Bộ canh việc', '#### Bỏ mục năm');
  const kqMissingSec = kiemNangLucDoiText(head + tail, { ngayHienTai: '2026-11-29' });
  assert.equal(kqMissingSec.ok, false);
  assert.ok(kqMissingSec.loi.some((x) => x.includes('[hitachi-agy] Thiếu mục "### 5. ..."')));

  const kqMissingMay4 = kiemNangLucDoiText(head, { ngayHienTai: '2026-11-29' });
  assert.equal(kqMissingMay4.ok, false);
  assert.ok(kqMissingMay4.loi.some((x) => x.includes('hitachi-agy')));
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
