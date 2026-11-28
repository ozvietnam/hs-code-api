#!/usr/bin/env node
/**
 * scripts/kiem-van-ban-bao-cao.mjs
 *
 * Kiểm tra văn bản báo cáo / mô tả PR / bình luận GitHub trước khi đăng
 * (`gh pr create --body-file`, `gh issue comment --body-file`, `gh pr comment --body-file`).
 *
 * Chặn tức thì các lỗi để sót chỗ trống chưa điền số hoặc bị shell nuốt backtick (`cat << EOF` không nháy đơn):
 *   - Ngoặc tròn rỗng `()` hoặc `( )` ngoài khối mã hàng rào (hỗ trợ cả hàng rào 3+ dấu `` ` `` hoặc `~` theo CommonMark)
 *   - Chỗ trống thiếu số trước đơn vị tiếng Việt có dấu (dùng ranh giới Unicode `(?![\p{L}\p{M}\p{N}_])` thay cho `\b` ASCII):
 *     vd `( nhóm,  mã 8 số)`, `(22 nhóm,  mã 8 số)`, `( mã 8 số)`, `:**  nhóm`, `nguyên văn  lỗi`
 *     mà không báo nhầm dấu `**` đóng in đậm hợp lệ như `| **134** bảng |`, `- **Phạm vi:** chương 48`
 *   - Cặp backtick rỗng `` `` `` hoặc chỉ chứa khoảng trắng do shell đánh giá mất giá trị
 *   - Biến mẫu chưa điền `{{...}}`, `${...}`, `<TODO...>`, `<head_sha>`, `undefined`, `NaN`, `[object Object]`
 *     (tránh báo nhầm khi inline code trích dẫn mã JS `${e.name}` hoặc cú pháp CLI `--chuong <chuong>`)
 *   - Tuỳ chọn `--cam-phan-tram`: chặn ký hiệu phần trăm (kể cả `` `95,5%` `` hoặc `` `95,5`% ``) theo chỉ thị `#1922`
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const DON_VI_BAO_CAO = '(?:nhóm|mã(?:\\s+8\\s+số|\\s+6\\s+số)?|câu(?:\\s+trích)?|lỗi|tệp|bảng|mục|điểm|ca|chương|vòng|phiếu)';

/**
 * Tách bỏ nội dung bên trong khối mã hàng rào CommonMark/GFM (từ 3 dấu `` ` `` hoặc `~` trở lên,
 * hỗ trợ khối 4 dấu huyền ```` ````md ```` bọc khối 3 dấu huyền bên trong) để không báo nhầm `fn()`.
 * @param {string} text
 * @returns {string}
 */
export function tachKhoiMa(text) {
  const lines = String(text ?? '').split('\n');
  const out = [];
  let fenceChar = null;
  let fenceLen = 0;

  for (const line of lines) {
    if (!fenceChar) {
      const mOpen = /^ {0,3}(`{3,}|~{3,})/.exec(line);
      if (mOpen) {
        fenceChar = mOpen[1][0];
        fenceLen = mOpen[1].length;
        out.push('');
        continue;
      }
      out.push(line);
    } else {
      const mClose = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (mClose && mClose[1][0] === fenceChar && mClose[1].length >= fenceLen) {
        fenceChar = null;
        fenceLen = 0;
      }
      out.push('');
    }
  }
  return out.join('\n');
}

/**
 * Kiểm tra văn bản báo cáo trước khi đăng lên GitHub.
 * @param {string} text
 * @param {{ camPhanTram?: boolean }} [opts]
 * @returns {{ ok: boolean, loi: string[] }}
 */
export function kiemVanBanBaoCao(text, opts = {}) {
  const raw = String(text ?? '');
  const loi = [];

  if (!raw.trim()) {
    return { ok: false, loi: ['Văn bản báo cáo rỗng.'] };
  }

  const ngoaiKhoiMa = tachKhoiMa(raw);

  const RE_INLINE_SPAN = /(?<!\\)(`+)((?:\\.|(?!\1)[^`\n])*?)(?<!\\)\1/g;

  // 1. Cặp backtick rỗng `` `` hoặc chỉ có khoảng trắng (thường do shell đánh giá mất biểu thức trong `...`)
  for (const line of ngoaiKhoiMa.split('\n')) {
    let mSpan;
    RE_INLINE_SPAN.lastIndex = 0;
    while ((mSpan = RE_INLINE_SPAN.exec(line)) !== null) {
      if (mSpan[2].trim().length === 0) {
        loi.push('Phát hiện cặp backtick rỗng `` (nghi bị shell nuốt giá trị do heredoc thiếu nháy đơn \'EOF\').');
        break;
      }
    }
    if (loi.length > 0) break;
  }

  // Chuỗi thay cụm inline code hợp lệ (kể cả ``...`` hoặc có \` thoát) bằng `CODE`
  const xoaBacktickInline = ngoaiKhoiMa.replace(RE_INLINE_SPAN, '`CODE`');
  // Chuỗi gỡ dấu ` đơn nhưng giữ nguyên nội dung bên trong (dùng cho --cam-phan-tram)
  const boDauBacktick = ngoaiKhoiMa.replace(/`/g, '');

  // 2. Ngoặc tròn rỗng `()` hoặc `( )` không gắn sau tên hàm/biến mã
  if (/(?<![\p{L}\p{M}\p{N}_$\]])\(\s*\)/u.test(xoaBacktickInline)) {
    loi.push('Phát hiện ngoặc tròn rỗng () chưa điền nội dung/tên mô hình/số liệu.');
  }

  // 3. Thiếu số trước đơn vị đếm tiếng Việt:
  //    Lưu ý: nhánh dấu `**` mở chỉ khớp `(?<=^|[\s(,·|-])\*\*(?!\*)\s+` để không bắt nhầm dấu `**` đóng
  //    sau chữ/số/dấu hai chấm như `| **134** bảng |`, `- **Phạm vi:** chương 48`, `**toàn bộ** nhóm`.
  const reThieuSoTruocDonVi = new RegExp(
    `(?:\\(\\s+|,\\s{2,}|·\\s{2,}|:\\s*\\*\\*\\s{2,}|:\\s{2,}|-\\s{2,}|(?<=^|[\\s(,·|-])\\*\\*(?!\\*)\\s+|[\\p{L}\\p{M}]{2,}\\s{2,})${DON_VI_BAO_CAO}(?![\\p{L}\\p{M}\\p{N}_])`,
    'iu',
  );
  const mThieuSo = reThieuSoTruocDonVi.exec(xoaBacktickInline);
  if (mThieuSo) {
    loi.push(`Phát hiện chỗ trống thiếu số trước đơn vị báo cáo: "${mThieuSo[0]}".`);
  }

  // 4. Trường khoá để trống cuối dòng hoặc trước dấu đóng ngoặc: `(head )`, `- **PR:** \n`
  if (/\(\s*(?:head|sha|commit)\s*\)/iu.test(boDauBacktick) || /\*\*(?:PR|Commit|Head|SHA)\s*:\*\*\s*$/imu.test(boDauBacktick)) {
    loi.push('Phát hiện nhãn PR/head/commit bị bỏ trống giá trị.');
  }

  // 5. Placeholder / giá trị lỗi JS chưa thay thế:
  //    - Ngoài inline code (`xoaBacktickInline`): quét đầy đủ `{{...}}`, `${...}`, `<TODO|TBD|head_sha|pr_url|...>`.
  //    - Bên trong inline code (`ngoaiKhoiMa`): chỉ chặn `{{...}}`, hoặc cụm backtick đơn chứa trọn biến vỏ lệnh
  //      `` `${TEN_BIEN}` ``, hoặc nằm ngay sau nhãn báo cáo như `head `<head_sha>`` / `**PR:** `<pr_url>``
  //      (không báo nhầm mã JS `` `${e.name}` `` hay cú pháp CLI `` `--chuong <chuong>` `` / văn xuôi mô tả `` `<head_sha>` ``).
  const mPlaceholderOutside = /\{\{[^}\n]+\}\}|\$\{[A-Za-z_][A-Za-z0-9_]*\}|<(?:TODO|TBD|head_sha|pr_url|so_[a-z0-9_]+|chuong|nhom)[^>\n]*>/iu.exec(xoaBacktickInline);
  const mPlaceholderInline = /`[^`\n]*\{\{[^`\n]+\}\}[^`\n]*`|`\s*\$\{[A-Z_][A-Z0-9_]*\}\s*`|(?:(?:\bhead|\bsha|\bcommit)\s+|\*\*(?:PR|Commit|Head|SHA)\s*:\*\*\s*)`<(?:TODO|TBD|head_sha|pr_url|so_[a-z0-9_]+)[^`\n]*>`/iu.exec(ngoaiKhoiMa);
  const mPlaceholder = mPlaceholderOutside || mPlaceholderInline;
  if (mPlaceholder) {
    loi.push(`Phát hiện biến mẫu chưa điền giá trị thật: "${mPlaceholder[0]}".`);
  }
  const mJsBad = /\b(?:undefined|NaN)\b|\[object Object\]/.exec(xoaBacktickInline);
  if (mJsBad) {
    loi.push(`Phát hiện giá trị lỗi nội suy (${mJsBad[0]}) trong văn bản báo cáo.`);
  }

  // 6. Chế độ cấm dùng phần trăm (áp cho báo cáo tổng kết đội trên #1922 — bắt cả `` `95,5%` `` và `` `95,5`% ``)
  if (opts.camPhanTram && /\d+(?:[.,]\d+)?\s*%/.test(boDauBacktick)) {
    loi.push('Phát hiện ký hiệu phần trăm (%) bị cấm trong báo cáo tổng kết theo chỉ thị #1922.');
  }

  return { ok: loi.length === 0, loi };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const camPhanTram = args.includes('--cam-phan-tram');
  const files = args.filter((a) => !a.startsWith('--'));
  const text = files.length > 0
    ? files.map((f) => fs.readFileSync(f, 'utf8')).join('\n')
    : fs.readFileSync(0, 'utf8');
  const res = kiemVanBanBaoCao(text, { camPhanTram });
  if (res.ok) {
    console.log('PASS kiem-van-ban-bao-cao: không có chỗ trống hay biến mẫu sót.');
    process.exit(0);
  }
  console.error(`FAIL kiem-van-ban-bao-cao (${res.loi.length} lỗi):`);
  for (const e of res.loi) console.error(`  ✗ ${e}`);
  process.exit(1);
}
