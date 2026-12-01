#!/usr/bin/env node
/**
 * Cổng kiểm máy cho Bảng năng lực đội agy (`docs/tu-nang-cap/nang-luc-doi.md` — #1922):
 *   1. Phải có đủ 4 máy: `agy`, `gpu-agy`, `5060-agy`, `hitachi-agy`.
 *   2. Mỗi máy phải có đủ 6 mục (`### 1.` .. `### 6.`).
 *   3. Mỗi mục phải có dòng `- **Ngày đo:** \`YYYY-MM-DD\`` hợp lệ và không quá 14 ngày
 *      so với ngày hiện tại (hoặc `--ngay-hien-tai YYYY-MM-DD`).
 *   4. Mục 4 (`Việc hợp và việc không hợp`): mỗi bên tối đa 5 dòng, mỗi dòng dẫn ít nhất một PR `#<số>`.
 *   5. Mục 6 (`Thế mạnh của Antigravity chưa dùng tới`): tối đa 3 mục đánh số.
 *   6. Không chứa ký hiệu phần trăm hay thông tin nhạy cảm (email cá nhân, địa chỉ mạng nội bộ riêng tư).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAY_BAT_BUOC = ['agy', 'gpu-agy', '5060-agy', 'hitachi-agy'];
const SO_NGAY_TOI_DA = 14;
const MS_MOT_NGAY = 24 * 60 * 60 * 1000;

export function parseNgayIso(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function kiemNangLucDoiText(rawText, { ngayHienTai = null, soNgayToiDa = SO_NGAY_TOI_DA } = {}) {
  const loi = [];
  const text = String(rawText ?? '');
  if (!text.trim()) {
    return { ok: false, loi: ['Tệp bảng năng lực đội rỗng.'] };
  }

  const refDate = ngayHienTai
    ? parseNgayIso(ngayHienTai)
    : (() => {
        const now = new Date();
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      })();

  if (!refDate) {
    return { ok: false, loi: [`Giá trị --ngay-hien-tai không hợp lệ: "${ngayHienTai}" (cần YYYY-MM-DD).`] };
  }

  const rePrivateIp = new RegExp(['192', '168', '\\d+', '\\d+'].join('\\.'));
  if (rePrivateIp.test(text) || /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(text)) {
    loi.push('Phát hiện địa chỉ mạng nội bộ riêng tư hoặc email trong nang-luc-doi.md.');
  }
  if (/%/.test(text)) {
    loi.push('Phát hiện ký hiệu phần trăm trong nang-luc-doi.md (quy ước đội không dùng ký hiệu này).');
  }

  // Tách theo H2 "## Máy ..."
  const h2Regex = /^##\s+Máy\s+\d+:\s+`([^`]+)`[^\n]*$/gm;
  const h2Matches = [...text.matchAll(h2Regex)];
  const mapMay = new Map();

  for (let i = 0; i < h2Matches.length; i++) {
    const tenMay = h2Matches[i][1].trim();
    const start = h2Matches[i].index;
    const end = i + 1 < h2Matches.length ? h2Matches[i + 1].index : text.length;
    if (mapMay.has(tenMay)) {
      loi.push(`Trùng mục máy "${tenMay}".`);
    }
    mapMay.set(tenMay, text.slice(start, end));
  }

  for (const may of MAY_BAT_BUOC) {
    if (!mapMay.has(may)) {
      loi.push(`Thiếu phần "## Máy ...: \`${may}\`" trong nang-luc-doi.md.`);
      continue;
    }
    const khoiMay = mapMay.get(may);
    const h3Regex = /^###\s+([1-6])\.\s+([^\n]+)$/gm;
    const h3Matches = [...khoiMay.matchAll(h3Regex)];
    const mapMuc = new Map();

    for (let j = 0; j < h3Matches.length; j++) {
      const soMuc = Number(h3Matches[j][1]);
      const start = h3Matches[j].index;
      const end = j + 1 < h3Matches.length ? h3Matches[j + 1].index : khoiMay.length;
      mapMuc.set(soMuc, khoiMay.slice(start, end));
    }

    for (let so = 1; so <= 6; so++) {
      if (!mapMuc.has(so)) {
        loi.push(`[${may}] Thiếu mục "### ${so}. ...".`);
        continue;
      }
      const khoiMuc = mapMuc.get(so);
      const mNgay = /^\s*-\s*\*\*Ngày đo:\*\*\s*`([^`]+)`/m.exec(khoiMuc);
      if (!mNgay) {
        loi.push(`[${may} - mục ${so}] Thiếu dòng "- **Ngày đo:** \`YYYY-MM-DD\`".`);
      } else {
        const dt = parseNgayIso(mNgay[1]);
        if (!dt) {
          loi.push(`[${may} - mục ${so}] Ngày đo "${mNgay[1]}" sai định dạng YYYY-MM-DD.`);
        } else {
          const soNgay = Math.floor((refDate.getTime() - dt.getTime()) / MS_MOT_NGAY);
          if (soNgay < 0) {
            loi.push(`[${may} - mục ${so}] Ngày đo "${mNgay[1]}" vượt quá ngày kiểm "${refDate.toISOString().slice(0, 10)}".`);
          } else if (soNgay > soNgayToiDa) {
            loi.push(`[${may} - mục ${so}] Ngày đo "${mNgay[1]}" đã quá ${soNgay} ngày (> ${soNgayToiDa} ngày) — cần đo lại.`);
          }
        }
      }

      if (so === 4) {
        const mHop = /\*\*Việc hợp[^*\n]*\*\*([\s\S]*?)(?=\n\s*-\s*\*\*Việc không hợp|$)/.exec(khoiMuc);
        const mKhongHop = /\*\*Việc không hợp[^*\n]*\*\*([\s\S]*)$/.exec(khoiMuc);
        for (const [nhan, sub] of [
          ['Việc hợp', mHop ? mHop[1] : ''],
          ['Việc không hợp', mKhongHop ? mKhongHop[1] : ''],
        ]) {
          if (!sub.trim()) {
            loi.push(`[${may} - mục 4] Thiếu tiểu mục "${nhan}".`);
            continue;
          }
          const items = [...sub.matchAll(/^\s*\d+\.\s+(.+)$/gm)].map((x) => x[1]);
          if (items.length === 0) {
            loi.push(`[${may} - mục 4 - ${nhan}] Phải có ít nhất 1 dòng đánh số.`);
          } else if (items.length > 5) {
            loi.push(`[${may} - mục 4 - ${nhan}] Có ${items.length} dòng (vượt trần tối đa 5 dòng).`);
          }
          items.forEach((line, idx) => {
            if (!/#\d+/.test(line)) {
              loi.push(`[${may} - mục 4 - ${nhan} dòng ${idx + 1}] Thiếu dẫn chứng PR dạng #<số>: "${line}".`);
            }
          });
        }
      }

      if (so === 6) {
        const items6 = [...khoiMuc.matchAll(/^\s*\d+\.\s+(.+)$/gm)];
        if (items6.length === 0) {
          loi.push(`[${may} - mục 6] Phải nêu ít nhất 1 mục.`);
        } else if (items6.length > 3) {
          loi.push(`[${may} - mục 6] Có ${items6.length} mục (vượt trần tối đa 3 mục).`);
        }
      }
    }
  }

  return { ok: loi.length === 0, loi };
}

function main() {
  const args = process.argv.slice(2);
  let filePath = 'docs/tu-nang-cap/nang-luc-doi.md';
  let ngayHienTai = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--ngay-hien-tai' && args[i + 1]) {
      ngayHienTai = args[++i];
    } else if (!args[i].startsWith('--')) {
      filePath = args[i];
    }
  }

  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    console.error(`FAIL kiem-nang-luc-doi: không tìm thấy tệp ${abs}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(abs, 'utf8');
  const kq = kiemNangLucDoiText(raw, { ngayHienTai });
  if (!kq.ok) {
    console.error(`FAIL kiem-nang-luc-doi (${kq.loi.length} lỗi):`);
    for (const l of kq.loi) console.error(`  - ${l}`);
    process.exit(1);
  }
  console.log('PASS kiem-nang-luc-doi: đủ 4 máy x 6 mục, ngày đo hợp lệ (<= 14 ngày) và đúng khuôn dẫn chứng PR.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
