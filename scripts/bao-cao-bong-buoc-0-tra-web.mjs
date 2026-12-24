#!/usr/bin/env node
/**
 * scripts/bao-cao-bong-buoc-0-tra-web.mjs — Báo cáo tổng hợp chạy bóng tra web Bước 0 (HS_BUOC_0_TRA_WEB=shadow).
 * Dùng: node scripts/bao-cao-bong-buoc-0-tra-web.mjs [--tu=YYYY-MM-DD] [--den=YYYY-MM-DD] [--json]
 */
import { createRequire } from 'node:module';

const { baoCaoDieuTra, NGAY_BAO_CAO } = createRequire(import.meta.url)('../lib/tri-thuc/noi-dieu-tra');
const lay = (k) => process.argv.slice(2).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3).trim() || null;
const tu = lay('tu'); const den = lay('den');
if ([tu, den].some((n) => n && !NGAY_BAO_CAO.test(n))) {
  console.error('Lỗi: --tu và --den phải theo định dạng YYYY-MM-DD');
  process.exit(2);
}
const bc = baoCaoDieuTra({ tu, den });
if (process.argv.includes('--json')) console.log(JSON.stringify(bc, null, 2));
else {
  console.log(`Báo cáo chạy bóng tra web Bước 0 (công tắc=${bc.trangThaiCo}, đã có dữ liệu=${bc.daCoDuLieu}):`);
  console.log(`  - Dòng: ${bc.soDong} · chạy thật: ${bc.soLuotChay} · bỏ qua: ${JSON.stringify(bc.boQua)}`);
  console.log(`  - Kết quả: ${JSON.stringify(bc.theoTrangThai)} · có trang: ${bc.soCaCoTrang} · có trang nhắc đúng mã khách: ${bc.soCaCoTrangCoMa} · hết giờ: ${bc.soCaHetHan}`);
  console.log(`  - Chưa tra được vì máy lỗi: ${bc.failOpen.soCaFailOpen}/${bc.soLuotChay}`);
  console.log(`  - Thời gian ms: ${JSON.stringify(bc.ms)}`);
  console.log(`  - Chi phí: ${JSON.stringify(bc.chiPhiLlm)} · câu tìm: ${bc.soCauTim}`);
}
