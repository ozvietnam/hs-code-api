#!/usr/bin/env node
/**
 * scripts/bao-cao-bong-pheu-7-kenh.mjs — Đọc báo cáo chạy bóng Phễu 7 kênh + Bộ đi bậc H4 (HS_BONG_PHEU_7_KENH)
 * hoặc chạy đối chứng tất định trên tệp danh sách tên hàng (--tep-ten <file> như ten50.txt, hoặc --do-mau).
 *
 * Dùng:
 *   node scripts/bao-cao-bong-pheu-7-kenh.mjs [--tu=YYYY-MM-DD] [--den=YYYY-MM-DD] [--ben-goi=erp,cong-oz] [--endpoint=classify,suggest,suggest_batch] [--json]
 *   node scripts/bao-cao-bong-pheu-7-kenh.mjs --tep-ten=ten50.txt [--json]
 *   node scripts/bao-cao-bong-pheu-7-kenh.mjs --do-mau [--json]
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { BO_MAU_ERP_H3 } from './bao-cao-bong-e-a.mjs';

const require = createRequire(import.meta.url);
const { baoCaoBongPheu7Kenh, NGAY_BAO_CAO, TRAN_GOI_BYTE, CHI_PHI_KHONG_LLM } = require('../lib/tri-thuc/bao-cao-bong-pheu-h4');
const { timTriThucKemCongVaPheu } = require('../lib/tri-thuc/cua-vao-pheu');
const { diBacPhanLoai } = require('../lib/tri-thuc/bo-di-bac');

function rutNhom4(v) {
  const s = String(v == null ? '' : v).replace(/\D/g, '');
  return s.length >= 4 ? s.slice(0, 4) : null;
}

/**
 * Chạy tất định (0 lượt LLM) Phễu 7 kênh + Bộ đi bậc H4 trên danh sách mẫu { tenHang, chatLieu?, congDung?, maDoiChung? }.
 */
export async function danhGiaLoPheuH4(danhSach = []) {
  const phanBoTranBacB0 = {};
  const phanBoTrangThaiH4 = {};
  let soKetLuanBiPheuThuThach = 0;
  let soChot8SoKiemVetDat = 0;
  let kichThuocPheuMax = null;
  let vuot8Kb = 0;
  let mauSoCoMaDoiChung = 0;
  let khopNhomPheu = 0;
  let khopNhomH4 = 0;
  let soTraiNhomH4 = 0;
  const chiTiet = [];

  for (let i = 0; i < danhSach.length; i += 1) {
    const item = typeof danhSach[i] === 'string'
      ? { tenHang: danhSach[i] }
      : (danhSach[i] || {});
    const q = String(
      item.queryUnderstanding?.productFactsVi?.tenHangVi
      || item.queryUnderstanding?.searchTextVi
      || item.tenHang
      || '',
    ).trim();
    if (!q) continue;

    const pheu = await timTriThucKemCongVaPheu(q, {
      kiemCongB0: true,
      kemCanhLoaiTru: true,
      kemPheu7Kenh: true,
      thongTinB0: { tenHang: q, chatLieu: item.chatLieu, congDung: item.congDung },
    });
    const h4 = await diBacPhanLoai(
      { tenHang: q, chatLieu: item.chatLieu, congDung: item.congDung },
      { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false },
    );

    const kichThuoc = Number.isFinite(pheu?.kichThuoc) ? pheu.kichThuoc : 0;
    if (kichThuocPheuMax === null || kichThuoc > kichThuocPheuMax) kichThuocPheuMax = kichThuoc;
    if (kichThuoc > TRAN_GOI_BYTE) vuot8Kb += 1;

    const tranB0 = Number.isInteger(pheu?.congBanChatB0?.tranBacChoPhep)
      ? pheu.congBanChatB0.tranBacChoPhep
      : (Number.isInteger(h4?.ketQuaCongB0?.tranBacChoPhep) ? h4.ketQuaCongB0.tranBacChoPhep : null);
    const tranKey = tranB0 !== null ? String(tranB0) : 'khong_ro';
    phanBoTranBacB0[tranKey] = (phanBoTranBacB0[tranKey] || 0) + 1;

    const ttH4 = h4?.trangThai || 'khong_ro';
    phanBoTrangThaiH4[ttH4] = (phanBoTrangThaiH4[ttH4] || 0) + 1;

    const biThuThach = Boolean(pheu?.ketLuanBiPheuThuThach);
    if (biThuThach) soKetLuanBiPheuThuThach += 1;

    const chot8Dat = h4?.trangThai === 'CHOT' && h4?.kiemVet?.dat === true;
    if (chot8Dat) soChot8SoKiemVetDat += 1;

    const dsPheu = Array.isArray(pheu?.ungVienPheu7Kenh?.dsMaNhom4) ? pheu.ungVienPheu7Kenh.dsMaNhom4 : [];
    const h4Nhom4 = rutNhom4(h4?.maChot || h4?.nutHienTai || h4?.vet?.[0]?.chon);

    const dsDoiChung = (Array.isArray(item.maDoiChung) ? item.maDoiChung : [item.maDoiChung])
      .map(rutNhom4)
      .filter(Boolean);
    if (dsDoiChung.length) {
      mauSoCoMaDoiChung += 1;
      if (dsDoiChung.some((m) => dsPheu.includes(m))) khopNhomPheu += 1;
      if (h4Nhom4) {
        if (dsDoiChung.includes(h4Nhom4)) khopNhomH4 += 1;
        else soTraiNhomH4 += 1;
      }
    }

    chiTiet.push({
      stt: item.stt ?? (i + 1),
      tranBacB0: tranB0,
      pheuKichThuoc: kichThuoc,
      soNhomPheu: dsPheu.length,
      ketLuanBiPheuThuThach: biThuThach,
      h4TrangThai: ttH4,
      h4LyDoDung: h4?.lyDoDung || null,
      h4MaChot: h4?.maChot || null,
      h4Nhom4,
      h4KiemVetDat: h4?.kiemVet ? Boolean(h4.kiemVet.dat) : null,
    });
  }

  return {
    tong: chiTiet.length,
    phanBoTranBacB0,
    phanBoTrangThaiH4,
    soKetLuanBiPheuThuThach,
    mauSoCoMaDoiChung,
    tyLeKhopNhomPheu: mauSoCoMaDoiChung > 0 ? Number((khopNhomPheu / mauSoCoMaDoiChung).toFixed(4)) : null,
    khopNhomPheu,
    khopNhomH4,
    soChot8SoKiemVetDat,
    soTraiNhomH4,
    kichThuocPheuMax,
    vuot8Kb,
    chiPhiLlm: { ...CHI_PHI_KHONG_LLM },
    chiTiet,
  };
}

/** Đọc tệp văn bản mỗi dòng một tên hàng (bỏ dòng trống và dòng #) rồi đánh giá Phễu + H4. */
export async function danhGiaTepTenPheuH4(duongDan) {
  const raw = fs.readFileSync(duongDan, 'utf8');
  const ds = [];
  for (const line of raw.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    if (s.startsWith('{')) {
      try { ds.push(JSON.parse(s)); continue; } catch { /* rơi về tên thuần */ }
    }
    ds.push({ tenHang: s });
  }
  return danhGiaLoPheuH4(ds);
}

async function main() {
  const args = process.argv.slice(2);
  const lay = (k) => {
    const eq = args.find((a) => a.startsWith(`--${k}=`));
    if (eq) return eq.slice(k.length + 3).trim();
    const idx = args.indexOf(`--${k}`);
    if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1].trim();
    return null;
  };
  const laJson = args.includes('--json');

  const tepTen = lay('tep-ten');
  if (tepTen) {
    if (!fs.existsSync(tepTen)) {
      console.error(`Lỗi: không tìm thấy tệp ${tepTen}`);
      process.exit(2);
    }
    const kq = await danhGiaTepTenPheuH4(tepTen);
    if (laJson) console.log(JSON.stringify(kq, null, 2));
    else {
      console.log(`Đối chứng Phễu 7 kênh + H4 trên ${tepTen} (${kq.tong} mẫu, 0 LLM):`);
      console.log(`  - Phân bổ trần B0: ${JSON.stringify(kq.phanBoTranBacB0)}`);
      console.log(`  - Phân bổ trạng thái H4: ${JSON.stringify(kq.phanBoTrangThaiH4)}`);
      console.log(`  - Kết luận bị phễu thách thức: ${kq.soKetLuanBiPheuThuThach} · Chốt 8 số đạt kiểm vết: ${kq.soChot8SoKiemVetDat}`);
      console.log(`  - Kích thước phễu lớn nhất: ${kq.kichThuocPheuMax} byte · vượt 8192 byte: ${kq.vuot8Kb}`);
    }
    if (kq.vuot8Kb > 0) process.exit(1);
    return;
  }

  if (args.includes('--do-mau')) {
    const kq = await danhGiaLoPheuH4(BO_MAU_ERP_H3);
    if (laJson) console.log(JSON.stringify(kq, null, 2));
    else {
      console.log(`Đo mẫu Phễu 7 kênh + H4 (${kq.tong} ca công khai, 0 LLM):`);
      console.log(`  - Khớp nhóm phễu: ${kq.khopNhomPheu}/${kq.mauSoCoMaDoiChung} (tỷ lệ: ${kq.tyLeKhopNhomPheu})`);
      console.log(`  - Phân bổ trần B0: ${JSON.stringify(kq.phanBoTranBacB0)}`);
      console.log(`  - Phân bổ trạng thái H4: ${JSON.stringify(kq.phanBoTrangThaiH4)}`);
      console.log(`  - Kết luận bị phễu thách thức: ${kq.soKetLuanBiPheuThuThach} · Chốt 8 số đạt kiểm vết: ${kq.soChot8SoKiemVetDat} · Trái nhóm H4: ${kq.soTraiNhomH4}`);
      console.log(`  - Kích thước phễu lớn nhất: ${kq.kichThuocPheuMax} byte · vượt 8192 byte: ${kq.vuot8Kb}`);
    }
    if (kq.vuot8Kb > 0) process.exit(1);
    return;
  }

  const tu = lay('tu');
  const den = lay('den');
  const benGoi = lay('ben-goi');
  const endpointRaw = lay('endpoint');
  const coCoEndpoint = args.some((a) => a === '--endpoint' || a.startsWith('--endpoint='));
  let endpoint = null;
  if (coCoEndpoint) {
    const TAP_ENDPOINT_HOP_LE = new Set(['classify', 'suggest', 'suggest_batch']);
    const dsEp = String(endpointRaw || '').toLowerCase().split(',').map((s) => s.trim());
    if (!endpointRaw || endpointRaw.length > 100 || !dsEp.length || dsEp.some((e) => !TAP_ENDPOINT_HOP_LE.has(e))) {
      console.error('Lỗi: --endpoint chỉ nhận classify, suggest, suggest_batch (cách nhau dấu phẩy)');
      process.exit(2);
    }
    endpoint = [...new Set(dsEp)].join(',');
  }
  if ((tu && !NGAY_BAO_CAO.test(tu)) || (den && !NGAY_BAO_CAO.test(den))) {
    console.error('Lỗi: --tu và --den phải theo định dạng YYYY-MM-DD');
    process.exit(2);
  }
  const bc = baoCaoBongPheu7Kenh({ tu, den, benGoi, ...(endpoint ? { endpoint } : {}) });
  if (laJson) {
    console.log(JSON.stringify(bc, null, 2));
    return;
  }
  console.log(`Báo cáo chạy bóng Phễu 7 kênh + H4 (cờ=${bc.trangThaiCo}, daCoDuLieu=${bc.daCoDuLieu}):`);
  console.log(`  - Tổng dòng: ${bc.soDong} · chạy thật: ${bc.soLuotChay} · lỗi: ${bc.soLuotLoi} · bỏ qua: ${JSON.stringify(bc.boQuaTheoLyDo)}`);
  console.log(`  - Theo endpoint: ${JSON.stringify(bc.theoEndpoint)} · Theo bên gọi: ${JSON.stringify(bc.theoBenGoi)}`);
  console.log(`  - Phân bổ trần B0: ${JSON.stringify(bc.phanBoTranBacB0)}`);
  console.log(`  - Phân bổ trạng thái H4: ${JSON.stringify(bc.phanBoTrangThaiH4)}`);
  console.log(`  - Kết luận bị phễu thách thức: ${bc.soKetLuanBiPheuThuThach} · Tỷ lệ khớp nhóm phễu: ${bc.tyLeKhopNhomPheu} · Chốt 8 số đạt kiểm vết: ${bc.soChot8SoKiemVetDat} · Trái nhóm H4: ${bc.soTraiNhomH4}`);
  console.log(`  - Kích thước phễu lớn nhất: ${bc.kichThuocPheuMax} byte · vượt 8192 byte: ${bc.vuot8Kb}`);
  console.log(`  - Chi phí LLM bóng: ${JSON.stringify(bc.chiPhiLlm)} · ms: ${JSON.stringify(bc.ms)}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
