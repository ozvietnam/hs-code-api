#!/usr/bin/env node
/**
 * scripts/test-kiem-van-ban-bao-cao.mjs
 * Kiểm định hai chiều cổng `scripts/kiem-van-ban-bao-cao.mjs`:
 *   - Chiều thuận: bảng Markdown in đậm (`| **134** bảng |`), nhãn `- **Phạm vi:** chương 48`,
 *     cụm inline code trích mã JS `` `${e.name}` `` / cú pháp CLI `` `--chuong <chuong>` ``, hàng rào 4 dấu huyền ```` ````md ````.
 *   - Chiều ngược: lỗi thật ở #2526 / #2483 (`( nhóm,  mã 8 số)`, `()`), Unicode tiếng Việt (`mã`, `số`, `lỗi`),
 *     cặp backtick rỗng, biến mẫu chưa điền, và chế độ `--cam-phan-tram`.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kiemVanBanBaoCao } from './kiem-van-ban-bao-cao.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(__dirname, 'kiem-van-ban-bao-cao.mjs');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL ${name}: ${err.message}`);
    failed += 1;
  }
}

test('chiều thuận #1: mô tả PR thật có bảng Markdown in đậm (`| **134** bảng |`), `- **Phạm vi:** chương 48` & khối 4 dấu huyền → PASS', () => {
  const good = [
    '**HOÀN TẤT Chương 48 (`22` nhóm, `253` mã 8 số)** — Đã đọc mù một lần (`gemini-4-hydrogen-tiered-xhigh`) + phản biện 1 vòng (`gemini-4-argon-high`):',
    '- **PR:** https://github.com/ozvietnam/hs-code-api/pull/2526 (head `f993498af`)',
    '- **Phạm vi:** chương 48, đã kiểm **toàn bộ** nhóm 4 số.',
    '- **Thống kê:** `22` nhóm · `1.150` `DIEU_KIEN` · **`48.919` câu trích nguyên văn `0` lỗi**.',
    '',
    '| Hạng mục | Số lượng |',
    '|---|---|',
    '| Nhóm 4 số (`4801..4823`) | **22 / 22** nhóm (`+ chuong.json`) |',
    '| Bảng anh em (`bang-anh-em.jsonl`) | **134** bảng |',
    '| Dòng 8 số (`ma8`) | **253** mã (`171 ĐÚNG` · `82 CHƯA ĐỦ DỮ KIỆN`) |',
    '| Bảng soát 5 Luật | **333** mục |',
    '',
    '````md',
    'Ví dụ khối mã lồng bên trong hàng rào 4 dấu huyền:',
    '```js',
    'const emptyTupleInExample = ();',
    'function viDuTrongKhoiMa() { return undefined; }',
    '```',
    '````',
  ].join('\n');
  const r = kiemVanBanBaoCao(good);
  assert.equal(r.ok, true, `Kỳ vọng PASS nhưng gặp lỗi: ${r.loi.join('; ')}`);
});

test('chiều thuận #2: bình luận kỹ thuật có inline code trích mã JS `${e.name}`, cú pháp CLI `--chuong <chuong>`, giải thích `<head_sha>` → PASS', () => {
  const techComment = [
    'Đã bổ sung cổng `scripts/kiem-van-ban-bao-cao.mjs`:',
    '- Cú pháp chạy CLI: `node scripts/ho-so-ma/goi-chuong.mjs --chuong <chuong>` và `node scripts/ho-so-ma/goi-nhom.mjs --nhom <nhom>`.',
    '- Đoạn mã kiểm thư mục: `if (!e.isDirectory() || !THU_MUC_KHO.includes(e.name)) loi.push(\`${e.name}: lạ ở gốc kho hồ sơ\`)`.',
    '- Cổng này chặn biến mẫu `<head_sha>` hoặc `<pr_url>` khi để sót ở trường báo cáo.',
  ].join('\n');
  const r = kiemVanBanBaoCao(techComment);
  assert.equal(r.ok, true, `Kỳ vọng PASS nhưng gặp lỗi: ${r.loi.join('; ')}`);
});

test('ca ngược #1a (lỗi thật ở #2526 / #2483): `( nhóm,  mã 8 số)` và `()` → ĐỎ', () => {
  const badReal = '**HOÀN TẤT Chương 48 ( nhóm,  mã 8 số)** — Đã đọc mù một lần () + phản biện 1 vòng & soát Bảng 5 Luật ()';
  const r = kiemVanBanBaoCao(badReal);
  assert.equal(r.ok, false);
  assert.ok(r.loi.some((x) => x.includes('ngoặc tròn rỗng ()')));
  assert.ok(r.loi.some((x) => x.includes('thiếu số trước đơn vị')));
});

test('ca ngược #1b (ranh giới từ Unicode tiếng Việt `mã`, `số`, `lỗi`): từng mẫu lẻ đều bị bắt ĐỎ độc lập', () => {
  for (const mau of [
    '**HOÀN TẤT Chương 48 (22 nhóm,  mã 8 số)**',
    'Chương 48 ( mã 8 số)',
    'Thống kê ·  mã 8 số',
    'Thống kê ·  mã 6 số',
    '- **Thống kê:**  nhóm',
    '** câu trích nguyên văn `0` lỗi**',
    'Đã kiểm 48.919 câu trích nguyên văn  lỗi.',
  ]) {
    const r = kiemVanBanBaoCao(mau);
    assert.equal(r.ok, false, `Mẫu Unicode tiếng Việt "${mau}" phải bị chặn đỏ`);
    assert.ok(r.loi.some((x) => x.includes('thiếu số trước đơn vị')), `Mẫu "${mau}" phải báo lỗi thiếu số trước đơn vị`);
  }
});

test('ca ngược #2: cặp backtick rỗng `` `` do biến rỗng trong mẫu báo cáo → ĐỎ', () => {
  const badBacktick = '- **PR:** https://github.com/ozvietnam/hs-code-api/pull/2526 (head ``)';
  const r = kiemVanBanBaoCao(badBacktick);
  assert.equal(r.ok, false);
  assert.ok(r.loi.some((x) => x.includes('backtick rỗng')));
});

test('ca ngược #3: biến mẫu `{{SO_NHOM}}` (kể cả bọc trong backtick đơn), `${HEAD_SHA}`, `<head_sha>`, `undefined`, `NaN` → ĐỎ', () => {
  for (const mau of [
    'Hoàn tất Chương 96 ({{SO_NHOM}} nhóm)',
    'Hoàn tất Chương 96 (`{{SO_NHOM}}` nhóm)',
    'Head commit: ${HEAD_SHA}',
    'Head commit: `${HEAD_SHA}`',
    '- **PR:** <pr_url> (head <head_sha>)',
    '- **PR:** `<pr_url>` (head `<head_sha>`)',
    'Tổng số lỗi: undefined câu',
    'Điểm: NaN',
  ]) {
    const r = kiemVanBanBaoCao(mau);
    assert.equal(r.ok, false, `Mẫu "${mau}" phải bị chặn đỏ`);
  }
});

test('ca ngược #4: `--cam-phan-tram` chặn số đo % kể cả khi bọc trong backtick `` `95,5%` `` hoặc `` `95,5`% `` → ĐỎ', () => {
  for (const mau of [
    'Tổng kết Chủ nhật: đã nộp 6 PR, tỉ lệ đạt 95,5%.',
    'Tổng kết Chủ nhật: đã nộp `6` PR, tỉ lệ đạt `95,5%`.',
    'Tổng kết Chủ nhật: đã nộp `6` PR, tỉ lệ đạt `95,5`%.',
  ]) {
    const r = kiemVanBanBaoCao(mau, { camPhanTram: true });
    assert.equal(r.ok, false, `Mẫu phần trăm "${mau}" phải bị chặn đỏ`);
    assert.ok(r.loi.some((x) => x.includes('%')));
  }

  const rOk = kiemVanBanBaoCao('Tổng kết Chủ nhật: đã nộp `6` PR, bị trả `1` lần, số lỗi lặp lại cùng loại: `0`.', { camPhanTram: true });
  assert.equal(rOk.ok, true);
});

test('CLI thoát 0 với tệp sạch và thoát 1 với tệp sót chỗ trống', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'test-bao-cao-'));
  try {
    const okFile = path.join(tmp, 'ok.md');
    const badFile = path.join(tmp, 'bad.md');
    fs.writeFileSync(okFile, 'Báo cáo Chương 96 (`20` nhóm, `115` mã 8 số) — head `abc1234`.\n', 'utf8');
    fs.writeFileSync(badFile, 'Báo cáo Chương 96 (20 nhóm,  mã 8 số) — ().\n', 'utf8');

    const outOk = execFileSync(process.execPath, [CLI, okFile], { encoding: 'utf8' });
    assert.match(outOk, /PASS kiem-van-ban-bao-cao/);

    let cliFailed = false;
    try {
      execFileSync(process.execPath, [CLI, badFile], { encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      cliFailed = e.status === 1;
    }
    assert.equal(cliFailed, true, 'CLI phải thoát mã 1 khi gặp tệp sót chỗ trống');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

console.log(`\ntest-kiem-van-ban-bao-cao: ${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
