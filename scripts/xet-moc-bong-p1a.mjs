#!/usr/bin/env node
/**
 * scripts/xet-moc-bong-p1a.mjs — Công cụ dòng lệnh xét mốc chạy bóng 3 luồng P1a (2026-12-14):
 *   H3 (HS_BONG_TRI_THUC_E_A) + H4 (HS_BONG_PHEU_7_KENH) + Bước 0 tra web (HS_BUOC_0_TRA_WEB).
 *
 * Dùng:
 *   node scripts/xet-moc-bong-p1a.mjs [--tu=YYYY-MM-DD] [--den=YYYY-MM-DD] [--ben-goi=erp,cong-oz] [--kenh-b0=searxng,minimax] [--kem-do-mau] [--json]
 *   node scripts/xet-moc-bong-p1a.mjs --url=https://hs-kb.uythacnhapkhau.com [--token-env=HS_ADMIN_TOKEN] [--tu=...] [--den=...] [--json]
 *
 * Bảo mật: từ chối truyền khóa trực tiếp qua --token= trên dòng lệnh (mã thoát 2); chỉ đọc biến môi trường HS_ADMIN_TOKEN hoặc HS_API_TOKEN.
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { BO_MAU_ERP_H3 } from './bao-cao-bong-e-a.mjs';
import { danhGiaLoPheuH4 } from './bao-cao-bong-pheu-7-kenh.mjs';

const require = createRequire(import.meta.url);
const { danhGiaLoEA } = require('../lib/tri-thuc/bong-e-a');
const {
  NGAY_BAO_CAO,
  KET_LUAN_CHUNG,
  chuanHoaEndpointH4,
  xetMocBongP1aCucBo,
  layVaXetMocBongTuMayChu,
} = require('../lib/tri-thuc/xet-moc-bong-p1a');

const TEN_BIEN_KHOA_HOP_LE = new Set(['HS_ADMIN_TOKEN', 'HS_API_TOKEN']);

export async function chayDoMauNgoaiTuyen(soLuong = null) {
  const dsMau = Number.isInteger(soLuong) && soLuong > 0
    ? BO_MAU_ERP_H3.slice(0, soLuong)
    : BO_MAU_ERP_H3;
  const [h3, h4] = await Promise.all([
    danhGiaLoEA(dsMau),
    danhGiaLoPheuH4(dsMau),
  ]);
  return {
    h3: {
      tong: h3.tong,
      soChay: h3.soChay,
      coNhomDungCuaA: h3.coNhomDungCuaA,
      soKetLuan: h3.soKetLuan,
      soKetLuanSai: h3.soKetLuanSai,
      vuot8Kb: h3.vuot8Kb,
    },
    h4: {
      tong: h4.tong,
      khopNhomPheu: h4.khopNhomPheu,
      mauSoCoMaDoiChung: h4.mauSoCoMaDoiChung,
      soKetLuanBiPheuThuThach: h4.soKetLuanBiPheuThuThach,
      soChot8SoKiemVetDat: h4.soChot8SoKiemVetDat,
      vuot8Kb: h4.vuot8Kb,
    },
  };
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  if (argv.some((a) => a === '--token' || a.startsWith('--token='))) {
    console.error('Lỗi bảo mật: không truyền trực tiếp --token= trên dòng lệnh; hãy đặt HS_ADMIN_TOKEN hoặc HS_API_TOKEN và dùng --token-env=HS_ADMIN_TOKEN');
    process.exit(2);
  }

  const lay = (k) => {
    const hit = argv.find((a) => a.startsWith(`--${k}=`));
    return hit ? hit.slice(k.length + 3).trim() : null;
  };

  if (argv.includes('--endpoint-h4')) {
    console.error('Lỗi: --endpoint-h4 phải có giá trị dạng --endpoint-h4=classify,suggest,suggest_batch');
    process.exit(2);
  }
  const epArg = argv.find((a) => a.startsWith('--endpoint-h4='));
  let endpointH4 = null;
  if (epArg !== undefined) {
    const ep = chuanHoaEndpointH4(epArg.slice('--endpoint-h4='.length));
    if (!ep.hopLe) {
      console.error('Lỗi: --endpoint-h4 chỉ nhận danh sách thuộc classify, suggest, suggest_batch (cách nhau dấu phẩy)');
      process.exit(2);
    }
    endpointH4 = ep.endpoint;
  }

  const tu = lay('tu');
  const den = lay('den');
  const benGoi = lay('ben-goi');
  const kenhB0 = lay('kenh-b0');
  const url = lay('url');
  const tokenEnv = lay('token-env') || 'HS_ADMIN_TOKEN';
  const gioiHanMauRaw = lay('gioi-han-mau');
  const kemDoMau = argv.includes('--kem-do-mau');
  const laJson = argv.includes('--json');

  if ((tu && !NGAY_BAO_CAO.test(tu)) || (den && !NGAY_BAO_CAO.test(den))) {
    console.error('Lỗi: --tu và --den phải theo định dạng YYYY-MM-DD');
    process.exit(2);
  }

  let gioiHanMau = null;
  if (gioiHanMauRaw !== null) {
    if (!/^[1-9]\d*$/.test(gioiHanMauRaw)) {
      console.error('Lỗi: --gioi-han-mau phải là số nguyên dương');
      process.exit(2);
    }
    gioiHanMau = Number(gioiHanMauRaw);
  }

  if (url && !TEN_BIEN_KHOA_HOP_LE.has(tokenEnv)) {
    console.error('Lỗi: --token-env chỉ nhận HS_ADMIN_TOKEN hoặc HS_API_TOKEN');
    process.exit(2);
  }

  const doMau = kemDoMau ? await chayDoMauNgoaiTuyen(gioiHanMau) : null;

  let kq;
  if (url) {
    const token = String(env?.[tokenEnv] || '').trim();
    if (!token) {
      console.error(`Lỗi: thiếu biến môi trường ${tokenEnv} để gọi cửa quản trị từ xa`);
      process.exit(2);
    }
    kq = await layVaXetMocBongTuMayChu({
      baseUrl: url,
      token,
      tu,
      den,
      benGoi,
      endpointH4,
      kenhB0,
      doMau,
    });
  } else {
    kq = xetMocBongP1aCucBo({
      tu,
      den,
      benGoi,
      endpointH4,
      kenhB0,
      env,
      doMau,
    });
  }

  if (laJson) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    const h4Ep = kq.luong.h4.theoEndpoint ? ` · theoEndpoint=${JSON.stringify(kq.luong.h4.theoEndpoint)}` : '';
    console.log(`Xét mốc chạy bóng 3 luồng P1a (mốc=${kq.mocXet}, ngày=${kq.ngayDanhGia}, kết luận=${kq.ketLuanChung}):`);
    console.log(`  - H3 (${kq.luong.h3.trangThaiCo}): ${kq.luong.h3.ketLuan} · chạy=${kq.luong.h3.soLuotChay} · thiếu=${kq.luong.h3.conThieuLuotChay} · vượt 8KB=${kq.luong.h3.vuot8Kb} · vi phạm=${JSON.stringify(kq.luong.h3.viPham)}`);
    console.log(`  - H4 (${kq.luong.h4.trangThaiCo}): ${kq.luong.h4.ketLuan} · chạy=${kq.luong.h4.soLuotChay} · thiếu=${kq.luong.h4.conThieuLuotChay} · vượt 8KB=${kq.luong.h4.vuot8Kb}${h4Ep} · vi phạm=${JSON.stringify(kq.luong.h4.viPham)}`);
    console.log(`  - Bước 0 tra web (${kq.luong.buoc0TraWeb.trangThaiCo}): ${kq.luong.buoc0TraWeb.ketLuan} · dòng=${kq.luong.buoc0TraWeb.soDong} · kênh=${kq.luong.buoc0TraWeb.soCaTraKenh} · failOpen=${kq.luong.buoc0TraWeb.tyLeFailOpen} · vi phạm=${JSON.stringify(kq.luong.buoc0TraWeb.viPham)}`);
    console.log(`  - Checklist .120: ${JSON.stringify(kq.checklist120)}`);
    if (kq.doMau) {
      console.log(`  - Đo mẫu ngoại tuyến: H3 sai=${kq.doMau.h3.soKetLuanSai} (vượt 8KB=${kq.doMau.h3.vuot8Kb}) · H4 khớp phễu=${kq.doMau.h4.khopNhomPheu}/${kq.doMau.h4.mauSoCoMaDoiChung} (vượt 8KB=${kq.doMau.h4.vuot8Kb})`);
    }
  }

  if (kq.ketLuanChung === KET_LUAN_CHUNG.VI_PHAM_TIEU_CHI_TAT) {
    process.exit(1);
  }
}

const duongDanHienTai = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (import.meta.url === duongDanHienTai) {
  main().catch((err) => {
    console.error(`Lỗi xét mốc P1a: ${err?.message || 'KHONG_RO'}`);
    process.exit(1);
  });
}
