#!/usr/bin/env node
/**
 * scripts/bao-cao-bong-buoc-0-tra-web.mjs — Đọc báo cáo tổng hợp chạy bóng tra web Bước 0 (HS_BUOC_0_TRA_WEB).
 *
 * Dùng:
 *   node scripts/bao-cao-bong-buoc-0-tra-web.mjs [--tu=YYYY-MM-DD] [--den=YYYY-MM-DD] [--kenh=searxng,minimax] [--json]
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { baoCaoBongTraWebBuoc0, NGAY_BAO_CAO } = require('../lib/tri-thuc/bao-cao-bong-tra-web-b0');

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

  if ((tu && !NGAY_BAO_CAO.test(tu)) || (den && !NGAY_BAO_CAO.test(den))) {
    console.error('Lỗi: --tu và --den phải theo định dạng YYYY-MM-DD');
    process.exit(2);
  }
  if (kenh && !/^[a-z0-9_,-]{1,100}$/.test(kenh)) {
    console.error('Lỗi: --kenh phải là danh sách tên kênh hợp lệ cách nhau dấu phẩy');
    process.exit(2);
  }

  const bc = baoCaoBongTraWebBuoc0({ tu, den, kenh });
  if (laJson) {
    console.log(JSON.stringify(bc, null, 2));
    return;
  }

  console.log(`Báo cáo chạy bóng tra web Bước 0 (cờ=${bc.trangThaiCo}, daCoDuLieu=${bc.daCoDuLieu}):`);
  console.log(`  - Tổng dòng: ${bc.soDong} · Theo kênh: ${JSON.stringify(bc.theoKenh)}`);
  console.log(`  - Fail-open: ${bc.failOpen.soCaFailOpen}/${bc.soDong} (tỷ lệ: ${bc.failOpen.tyLeFailOpen}) · lý do: ${JSON.stringify(bc.failOpen.theoLyDo)}`);
  console.log(`  - Bản chất: trước đủ 2 nét ${bc.banChat.truocDu2BanChat} -> sau đủ 2 nét ${bc.banChat.sauDu2BanChat} · tự đủ nhờ web: ${bc.banChat.tuDuNhoTraWeb} · vẫn phải hỏi khách: ${bc.banChat.vanPhaiHoiKhach}`);
  console.log(`  - An toàn: nguồn xác minh ${bc.anToan.tongNguonXacMinh} (${bc.anToan.soCaCoNguonXacMinh} ca) · nét sai bị chặn: ${bc.anToan.netSaiBiChan} · tiền lệ bị chặn: ${bc.anToan.tongTienLeBiChan}`);
  console.log(`  - Thời gian ms: ${JSON.stringify(bc.ms)}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
