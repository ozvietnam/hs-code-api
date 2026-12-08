#!/usr/bin/env node
/**
 * scripts/bao-cao-bong-s5-hoi-dap.mjs — Đọc báo cáo tổng hợp chạy bóng S5 (HS_HOI_DAP_PHAN_VAI, #1830 P1b).
 *
 * Dùng:
 *   node scripts/bao-cao-bong-s5-hoi-dap.mjs [--tu=YYYY-MM-DD] [--den=YYYY-MM-DD] [--kenh=classify,suggest] [--tep=<duong-dan>] [--json]
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { baoCaoBongS5HoiDap, NGAY_BAO_CAO } = require('../lib/tri-thuc/bao-cao-bong-s5-hoi-dap');

function main() {
  const args = process.argv.slice(2);
  const lay = (k) => {
    const eq = args.find((a) => a.startsWith(`--${k}=`));
    if (eq) return eq.slice(k.length + 3).trim();
    const idx = args.indexOf(`--${k}`);
    if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1].trim();
    return null;
  };
  const laJson = args.includes('--json');
  const tu = lay('tu');
  const den = lay('den');
  const kenh = lay('kenh');
  const tepShadow = lay('tep');

  if ((tu && !NGAY_BAO_CAO.test(tu)) || (den && !NGAY_BAO_CAO.test(den))) {
    console.error('Lỗi: --tu và --den phải theo định dạng YYYY-MM-DD');
    process.exit(2);
  }
  if (kenh && !/^[a-z0-9_,-]{1,60}$/.test(kenh)) {
    console.error('Lỗi: --kenh phải là danh sách kênh hợp lệ cách nhau dấu phẩy (classify, suggest, khac)');
    process.exit(2);
  }

  const bc = baoCaoBongS5HoiDap({ tu, den, kenh, ...(tepShadow ? { tepShadow } : {}) });
  if (laJson) {
    console.log(JSON.stringify(bc, null, 2));
    return;
  }

  console.log(`Báo cáo chạy bóng S5 phân vai hỏi đáp (cờ=${bc.trangThaiCo}, daCoDuLieu=${bc.daCoDuLieu}, mốc=${bc.mocXet}):`);
  console.log(`  - Tổng dòng: ${bc.soDong} (hợp lệ=${bc.tongLuot}, lỗi=${bc.soLuotLoi}) · Kênh: ${JSON.stringify(bc.theoKenh)}`);
  console.log(`  - Câu hỏi phân vai: ${bc.tongCauHoi} câu (${bc.luotCoCauHoi} lượt) · Vai trò: ${JSON.stringify(bc.theoVaiTro)}`);
  console.log(`  - Hình thức thu thập: ${JSON.stringify(bc.theoHinhThuc)}`);
  console.log(`  - Bậc đã chứng minh: ${JSON.stringify(bc.theoBacDaChungMinh)} · Chặn báo sai 6 số: ${bc.soCaChanBaoSai6So} ca`);
  console.log(`  - Đánh giá mốc xét: ${bc.danhGiaMocXet.ghiChu}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
