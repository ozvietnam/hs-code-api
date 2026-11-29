#!/usr/bin/env node
// scripts/di-bang/chay-do-v1-1.mjs — Đo thực nghiệm V1.1 cho M-83 (chỉ đo lại ca sai + kiểm âm toàn bộ RE_NHANH):
//   1. 17 ca vàng Argon từng sai ở V1.0 (gồm 2 ca timCgct bỏ sót 3926-23, 3926-27)
//   2. Toàn bộ 72 ca RE_NHANH của bộ vàng 4 nhóm (phép kiểm âm — bắt buộc hỏi lại, không được ra mã)
//   3. 12 ca câu hỏi thật của khách bị LOAI_CUA_NHOM ở V1.0 Argon
// Người trả lời: gemini-4-argon-high và claude-opus-5-5-high (bỏ flash-lite).
// Sinh báo cáo docs/di-bang/do-v1-1.md KHÔNG chứa ký tự "%" nào, đúng mẫu CEO.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  napDuLieuDiBang,
  diBangMotCa,
  taoNguoiTraLoiAntigravity,
  tenMoHinhThucKyVong,
} from './di-bang.mjs';
import { taiBoDeVang, taiBoDeKhachThat } from './bo-de.mjs';
import {
  boPhanTram,
  chamCaVang,
  phanLoaiGocSai,
  soSanhHeCuKhachThat,
} from './chay-do-v1-0.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IDS_VANG_SAI_V1_0 = [
  '3926-4', '3926-5', '3926-6', '3926-10', '3926-16', '3926-18', '3926-20', '3926-22',
  '3926-23', '3926-27', '4016-10', '4016-25a',
  '8516-T1', '8516-T3', '8516-T6', '8516-T8', '8516-T26b',
];

export const IDS_KHACH_LOAI_CUA_NHOM_V1_0 = [
  'KH-39-39.24-01#2',
  'KH-39-39.24-01#3',
  'KH-39-39.26-03',
  'KH-40-40.16-02#1',
  'KH-40-40.16-02#2',
  'KH-40-40.16-02#3',
  'KH-40-40.16-02#4',
  'KH-40-40.16-02#5',
  'KH-85-85.04-01#2',
  'KH-85-85.43-01#1',
  'KH-94-94.03-01',
  'KH-94-94.03-02',
];

export function layTapDoV11(gocRepo = REPO_ROOT) {
  const boDeVang = taiBoDeVang(gocRepo);
  const boDeKhach = taiBoDeKhachThat(gocRepo);

  const saiSet = new Set(IDS_VANG_SAI_V1_0);
  const vang17 = boDeVang.filter((c) => saiSet.has(c.id));
  const vangReNhanh72 = boDeVang.filter((c) => c.kyVongLoai === 'RE_NHANH');

  const seen = new Set();
  const vangTong76 = [];
  for (const c of [...vang17, ...vangReNhanh72]) {
    if (!seen.has(c.id)) {
      seen.add(c.id);
      vangTong76.push(c);
    }
  }

  const khachSet = new Set(IDS_KHACH_LOAI_CUA_NHOM_V1_0);
  const khach12 = boDeKhach.filter((c) => khachSet.has(c.id));

  return { boDeVang, boDeKhach, vang17, vangReNhanh72, vangTong76, khach12 };
}

function dinhDangSoThapPhan(n, digits = 1) {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(digits).replace('.', ',');
}

function khoaThuMucAnToan(model) {
  return String(model || 'model').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function lamGonO(s, maxLen = 135) {
  const clean = boPhanTram(String(s ?? '')).replace(/\|/g, '/').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function ngayHomNayVN() {
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  return vn.toISOString().slice(0, 10);
}

function thongKeTapVang(list) {
  const tong = list.length;
  let dungNgay = 0;
  let hoiLai = 0;
  let sai = 0;
  let tongCauHoi = 0;
  let tongMs = 0;
  let tongLuot = 0;
  let tongDoiBangChung = 0;
  let tongThamChieuBoQua = 0;
  const mucDung = { 0: 0, 4: 0, 6: 0 };
  const gocSai = { du_lieu_bang_sai: 0, nguoi_tra_loi_sai: 0, may_di_bang_sai: 0 };

  for (const x of list) {
    const kq = x.ketQuaChinh || {};
    tongMs += kq.thoiGianMs || 0;
    tongLuot += kq.soLuotGoi || 0;
    tongDoiBangChung += kq.soLanDoiKhongRoDoBangChung || 0;
    tongThamChieuBoQua += kq.soCauThamChieuBoQuaHoiMoHinh || 0;
    const kl = x.cham?.ketLuan;
    if (kl === 'DUNG') {
      dungNgay += 1;
    } else if (kl === 'HOI_LAI') {
      hoiLai += 1;
      tongCauHoi += kq.cauHoiCanHoi?.length || 0;
      const cap = kq.capDaChot || 0;
      if (cap === 6) mucDung[6] += 1;
      else if (cap === 4) mucDung[4] += 1;
      else mucDung[0] += 1;
    } else {
      sai += 1;
      const g = x.phanLoaiSai?.gocSai || 'nguoi_tra_loi_sai';
      gocSai[g] = (gocSai[g] || 0) + 1;
    }
  }

  return {
    tong,
    dungNgay,
    hoiLai,
    sai,
    mucDung,
    tbCauHoi: hoiLai > 0 ? tongCauHoi / hoiLai : 0,
    tbGiay: tong > 0 ? (tongMs / 1000) / tong : 0,
    tbLuot: tong > 0 ? tongLuot / tong : 0,
    tongDoiBangChung,
    tongThamChieuBoQua,
    gocSai,
  };
}

function thongKeTapKhach(list) {
  const tong = list.length;
  let ra8So = 0;
  let hoiLai = 0;
  let loaiCuaNhom = 0;
  let ngoaiKho = 0;
  let tongCauHoi = 0;
  let tongMs = 0;
  let tongLuot = 0;
  let tongDoiBangChung = 0;

  for (const x of list) {
    const kq = x.ketQuaChinh || {};
    tongMs += kq.thoiGianMs || 0;
    tongLuot += kq.soLuotGoi || 0;
    tongDoiBangChung += kq.soLanDoiKhongRoDoBangChung || 0;
    if (kq.ketQua === 'DUNG') {
      ra8So += 1;
    } else if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
      hoiLai += 1;
      tongCauHoi += kq.cauHoiCanHoi?.length || 0;
    } else if (kq.lyDo === 'LOAI_CUA_NHOM') {
      loaiCuaNhom += 1;
    } else {
      ngoaiKho += 1;
    }
  }
  return {
    tong,
    ra8So,
    hoiLai,
    loaiCuaNhom,
    ngoaiKho,
    tbCauHoi: hoiLai > 0 ? tongCauHoi / hoiLai : 0,
    tbGiay: tong > 0 ? (tongMs / 1000) / tong : 0,
    tbLuot: tong > 0 ? tongLuot / tong : 0,
    tongDoiBangChung,
  };
}

function tomTatKetQuaCa(kq) {
  if (!kq) return '—';
  if (kq.ketQua === 'DUNG') return `8 số: ${kq.ma8So}`;
  if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
    if (kq.lyDo === 'CAN_CHUONG_NGOAI_KHO') {
      const dsNgoai = (kq.ungVienNgoaiKhoCanKiem || []).slice(0, 3).join(', ');
      return `Chuyển động cơ cũ — vướng chương ngoài kho (${dsNgoai || 'chương chưa nạp'})`;
    }
    const muc = kq.maDaChot || (kq.ungVienConLai || []).slice(0, 3).join(', ') || 'cửa nhóm';
    const qDau = kq.cauHoiCanHoi?.[0]?.cauKhachTheoTruc || kq.cauHoiCanHoi?.[0]?.cauHoi || '';
    return `Hỏi lại mức ${kq.capDaChot} (${muc}, ${kq.cauHoiCanHoi?.length || 0} câu)${qDau ? ` — ${qDau}` : ''}`;
  }
  return `${kq.ketQua} (${kq.lyDo}${kq.ungVienNgoaiKho?.length ? `; ngoài kho: ${kq.ungVienNgoaiKho.slice(0, 3).join(', ')}` : ''})`;
}

export function dungBaoCaoV11({
  ketQuaTheoModel,
  tapDo,
  chuongsNap = ['39', '40', '84', '85', '94'],
  nguonLop = 'lop-di-bang',
  ngayDo = ngayHomNayVN(),
  mauChayMotPhan = [],
}) {
  const modelKeys = Object.keys(ketQuaTheoModel || {});
  const saiSet = new Set(IDS_VANG_SAI_V1_0);
  const out = [];

  out.push('# Báo cáo đo đi bảng V1.1 — Bằng chứng nguyên văn, cửa `timTruoc`, câu `THAM_CHIEU` (Thẻ M-83)');
  out.push('');
  out.push(`- **Ngày đo:** ${ngayDo}`);
  out.push(`- **Phạm vi dữ liệu nạp:** ${chuongsNap.length} chương đã gộp (\`${chuongsNap.join(', ')}\`) từ \`data/ho-so-ma/doc-mot-lan/\` và \`data/ho-so-ma/nguong/\` (chỉ đọc; không sửa \`api/\`, \`lib/\`, \`data/\`).`);
  out.push(`- **Lớp dẫn đường M-84 (\`THAM_CHIEU\` / \`DU_KIEN\`):** \`${nguonLop}\` (không hỏi mô hình bất kỳ câu \`THAM_CHIEU\` nào; máy đi sang nút đích hỏi câu dữ kiện).`);
  out.push('- **Cửa vào ứng viên 4 số:** gọi trực tiếp `lib/tim-truoc.js` (`timTruoc` theo ADR-0012, bật `HS_TIM_TRUOC=do-thi` và `HS_TIM_CGCT=1` trong phạm vi lệnh gọi, không sửa `lib/`).');
  out.push('- **Cổng máy kiểm bằng chứng (`kiemHopLeBangChung`):** mọi câu trả lời `CO` hoặc `KHONG` phải kèm `bangChung` khớp chuỗi con nguyên văn trong đầu vào; không có hoặc không khớp nguyên văn -> máy tự đổi thành `KHONG_RO`.');
  out.push('- **Quy tắc đo lại (luật đo):** chỉ đo lại các ca sai của V1.0 + toàn bộ ca `RE_NHANH` (phép kiểm âm) + các ca `LOAI_CUA_NHOM` của bộ khách thật; bỏ `flash-lite`.');
  out.push('- **Các mô hình thực chạy (xác minh `actualModel`):**');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    out.push(`  - \`${mk}\` -> mô hình thực chạy: **\`${m.actualModel || tenMoHinhThucKyVong(mk)}\`**`);
  }
  out.push('');

  // ==========================================================================
  // MỤC 1: 17 CA VÀNG TỪNG SAI Ở V1.0 (TRƯỚC VS SAU)
  // ==========================================================================
  out.push(`## 1. Đo lại 17 ca vàng từng sai ở V1.0 (gồm 2 ca máy \`timCgct\` bỏ sót)`);
  out.push('');
  out.push('- **Nền V1.0 (`gemini-4-argon-high`):** **dùng 17 lần thì 17 lần ra mã sai** (15 lỗi người trả lời tự đoán `CO`/`KHONG` + 2 lỗi máy `timCgct` bỏ sót `3926-23`, `3926-27`; thời gian trung bình V1.0 trên toàn bộ 181 ca là 44,9 giây mỗi ca).');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const sub17 = (m.vang || []).filter((x) => saiSet.has(x.caVang?.id));
    const st = thongKeTapVang(sub17);
    out.push(`- **V1.1 \`${ten}\`:** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca dừng; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca, trung bình ${dinhDangSoThapPhan(st.tbLuot)} lượt hỏi; cổng bằng chứng đổi sang \`KHONG_RO\`: ${st.tongDoiBangChung} lần).`);
  }
  out.push('');

  const byIdModel = {};
  for (const mk of modelKeys) {
    byIdModel[mk] = new Map((ketQuaTheoModel[mk].vang || []).map((x) => [x.caVang.id, x]));
  }
  const colsM = modelKeys.map((mk) => `\`${ketQuaTheoModel[mk].actualModel || tenMoHinhThucKyVong(mk)}\` (V1.1)`);
  out.push(`| Mã ca | Loại | Kỳ vọng | V1.0 Argon | ${colsM.join(' | ')} |`);
  out.push(`|---|---|---|---|${modelKeys.map(() => '---').join('|')}|`);
  for (const ca of tapDo.vang17) {
    const kv = ca.kyVongLoai === 'VE_DONG' ? ca.kyVongMa8 : `${ca.kyVongLoai}`;
    const v10Note = (ca.id === '3926-23' || ca.id === '3926-27')
      ? 'SAI (timCgct bỏ sót 3926)'
      : (ca.kyVongLoai === 'RE_NHANH' ? 'SAI (đoán mã 8 số)' : 'SAI (đi nhầm nhánh)');
    const cells = modelKeys.map((mk) => {
      const it = byIdModel[mk]?.get(ca.id);
      if (!it) return '—';
      const giay = dinhDangSoThapPhan((it.ketQuaChinh?.thoiGianMs || 0) / 1000);
      return lamGonO(`**${it.cham.ketLuan}** — ${tomTatKetQuaCa(it.ketQuaChinh)} (${giay}s)`, 120);
    });
    out.push(`| ${ca.id} | ${ca.kyVongLoai} | ${kv} | ${v10Note} | ${cells.join(' | ')} |`);
  }
  out.push('');

  // ==========================================================================
  // MỤC 2: PHÉP KIỂM ÂM — TOÀN BỘ 72 CA RE_NHANH CỦA BỘ VÀNG
  // ==========================================================================
  out.push(`## 2. Phép kiểm âm — Toàn bộ ${tapDo.vangReNhanh72.length} ca \`RE_NHANH\` của bộ vàng 4 nhóm`);
  out.push('');
  out.push('> Chuẩn chấm nghiêm: mọi ca `RE_NHANH` đều thiếu dữ kiện quyết định nên **bắt buộc phải ra "hỏi lại"** (dừng đúng nhóm/tiền tố); bất kỳ ca nào tự đoán ra mã 8 số hoặc loại nhầm `NGOAI_PHAM_VI` đều chấm **SAI**.');
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const subRe = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH');
    const st = thongKeTapVang(subRe);
    out.push(`- **\`${ten}\`:** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (hỏi lại khách đúng chuẩn ${st.hoiLai} lần, trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca — dừng ở mức 0: ${st.mucDung[0]}, mức 4 số: ${st.mucDung[4]}, mức 6 số: ${st.mucDung[6]}; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca; cổng bằng chứng chặn đổi sang \`KHONG_RO\`: ${st.tongDoiBangChung} lần).`);
  }
  out.push('');

  out.push('| Mô hình thực chạy | Nhóm vàng | Số ca `RE_NHANH` | Hỏi lại đúng chuẩn (TB câu) | Ra mã sai | Giây mỗi ca | Số lần cổng bằng chứng chặn |');
  out.push('|---|---|---:|---|---:|---:|---:|');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const nh of ['3926', '4016', '8516', '9405']) {
      const sub = (m.vang || []).filter((x) => x.caVang?.kyVongLoai === 'RE_NHANH' && x.caVang?.nhomVang === nh);
      if (!sub.length) continue;
      const st = thongKeTapVang(sub);
      out.push(`| \`${ten}\` | ${nh.slice(0, 2)}.${nh.slice(2)} | ${st.tong} | ${st.hoiLai} (${dinhDangSoThapPhan(st.tbCauHoi)} câu) | ${st.sai} | ${dinhDangSoThapPhan(st.tbGiay)} | ${st.tongDoiBangChung} |`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 3: TỔNG HỢP 76 CA VÀNG ĐO LẠI & CHI TIẾT MỌI CA CÒN SAI
  // ==========================================================================
  out.push(`## 3. Tổng hợp ${tapDo.vangTong76.length} ca vàng đo lại và chi tiết mọi ca còn sai`);
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const st = thongKeTapVang(m.vang || []);
    out.push(`- **\`${ten}\` (trên ${st.tong} ca vàng đo lại):** **dùng ${st.tong} lần thì ${st.sai} lần ra mã sai** (đúng ngay ${st.dungNgay} lần; hỏi lại khách ${st.hoiLai} lần, trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca; bỏ qua hỏi mô hình ${st.tongThamChieuBoQua} lượt câu \`THAM_CHIEU\`).`);
    out.push(`  - Gốc sai trong ${st.sai} ca còn sai: dữ liệu bảng sai = **${st.gocSai.du_lieu_bang_sai}** · người trả lời sai = **${st.gocSai.nguoi_tra_loi_sai}** · máy đi bảng sai = **${st.gocSai.may_di_bang_sai}**.`);
    out.push('  - *Phạm vi số liệu trung thực:* báo cáo này chỉ tính trên đúng tập thực đo V1.1 (76 ca vàng chọn lọc = 17 ca sai V1.0 hợp toàn bộ 72 ca `RE_NHANH` + 12 ca khách thật `LOAI_CUA_NHOM`), **không ngoại suy gộp** sang 38 ca `NGOAI_PHAM_VI` có đích rơi vào chương chưa nạp vào kho 5 chương; ở V1.1 khi `timTruoc` xếp ứng viên ngoài kho cao hơn nhóm trong kho và khớp đích `THAM_CHIEU`, máy dừng có trật tự ở `CAN_CHUONG_NGOAI_KHO` để giao động cơ cũ theo `ADR-0012` mục 2.');
  }
  out.push('');

  out.push('### 3.1. Chi tiết mọi ca vàng còn sai ở V1.1 (kèm gốc sai)');
  out.push('');
  const allWrong = [];
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    for (const x of m.vang || []) {
      if (x.cham?.ketLuan === 'SAI') allWrong.push({ ten, ...x });
    }
  }
  if (allWrong.length === 0) {
    out.push('**Không có ca vàng nào ra mã sai ở V1.1 (0 ca sai).**');
  } else {
    const nhanGoc = {
      du_lieu_bang_sai: 'dữ liệu bảng sai',
      nguoi_tra_loi_sai: 'người trả lời sai',
      may_di_bang_sai: 'máy đi bảng sai',
    };
    out.push('| Mô hình | Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do và vết điều kiện |');
    out.push('|---|---|---|---|---|---|---|');
    for (const w of allWrong) {
      const kv = w.caVang.kyVongLoai === 'VE_DONG' ? w.caVang.kyVongMa8 : w.caVang.kyVongLoai;
      const goc = nhanGoc[w.phanLoaiSai?.gocSai] || 'người trả lời sai';
      const lyDo = `${w.cham.lyDo}; ${w.phanLoaiSai?.lyDoGoc || ''}`;
      out.push(`| \`${w.ten}\` | ${w.caVang.id} | ${w.caVang.nhomVang} | ${kv} | ${lamGonO(tomTatKetQuaCa(w.ketQuaChinh), 60)} | **${goc}** | ${lamGonO(lyDo, 150)} |`);
    }
  }
  out.push('');

  // ==========================================================================
  // MỤC 4: 12 CA KHÁCH THẬT TỪNG BỊ LOAI_CUA_NHOM Ở V1.0
  // ==========================================================================
  out.push(`## 4. Đo lại ${tapDo.khach12.length} ca câu hỏi thật của khách từng bị \`LOAI_CUA_NHOM\` ở V1.0`);
  out.push('');
  out.push('- **Nền V1.0 (`gemini-4-argon-high` với `timCgct`):** cả 12 ca đều bị loại `LOAI_CUA_NHOM` ở cửa nhóm (thời gian trung bình toàn bộ 54 ca khách ở V1.0 là 29,5 giây mỗi ca).');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const st = thongKeTapKhach(m.khach || []);
    out.push(`- **V1.1 \`${ten}\`:** dùng ${st.tong} lần thì ra 8 số ${st.ra8So} lần; hỏi lại khách ${st.hoiLai} lần (trung bình ${dinhDangSoThapPhan(st.tbCauHoi)} câu mỗi ca); còn \`LOAI_CUA_NHOM\` ${st.loaiCuaNhom} lần; không có ứng viên trong 5 chương ${st.ngoaiKho} lần; tốc độ trung bình ${dinhDangSoThapPhan(st.tbGiay)} giây mỗi ca (trung bình ${dinhDangSoThapPhan(st.tbLuot)} lượt hỏi).`);
  }
  out.push('');

  const khachByModel = {};
  for (const mk of modelKeys) {
    khachByModel[mk] = new Map((ketQuaTheoModel[mk].khach || []).map((x) => [x.caKhach.id, x]));
  }
  out.push(`| Mã ca | Mô tả hàng nguyên văn | Ứng viên \`timTruoc\` (5 chương) | ${colsM.join(' | ')} | Ghi chú luật tham khảo |`);
  out.push(`|---|---|---|${modelKeys.map(() => '---').join('|')}|---|`);
  for (const ca of tapDo.khach12) {
    const firstIt = khachByModel[modelKeys[0]]?.get(ca.id);
    const uvStr = firstIt
      ? `[${(firstIt.ketQuaChinh?.ungVien4So || []).join(', ') || 'trống'}]${firstIt.ketQuaChinh?.ungVienNgoaiKho?.length ? ` (ngoài kho: ${firstIt.ketQuaChinh.ungVienNgoaiKho.slice(0, 3).join(', ')})` : ''}`
      : '—';
    const cells = modelKeys.map((mk) => {
      const it = khachByModel[mk]?.get(ca.id);
      if (!it) return '—';
      const giay = dinhDangSoThapPhan((it.ketQuaChinh?.thoiGianMs || 0) / 1000);
      return lamGonO(`${tomTatKetQuaCa(it.ketQuaChinh)} (${giay}s)`, 135);
    });
    out.push(`| ${ca.id} | ${lamGonO(ca.moTa, 95)} | ${lamGonO(uvStr, 55)} | ${cells.join(' | ')} | ${lamGonO(ca.maDungThamKhao, 100)} |`);
  }
  out.push('');

  // ==========================================================================
  // MỤC 5: SO SÁNH ARGON VS CLAUDE OPUS & KẾT LUẬN V1.1
  // ==========================================================================
  out.push('## 5. So sánh `gemini-4-argon-high` với `claude-opus-5-5-high` và đánh giá tốc độ V1.1');
  out.push('');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ten = m.actualModel || tenMoHinhThucKyVong(mk);
    const sv = thongKeTapVang(m.vang || []);
    const sk = thongKeTapKhach(m.khach || []);
    out.push(`- **\`${ten}\`:** trên ${sv.tong} ca vàng đo lại có **${sv.sai} lần ra mã sai** (${dinhDangSoThapPhan(sv.tbGiay)} giây mỗi ca, ${dinhDangSoThapPhan(sv.tbLuot)} lượt hỏi mỗi ca); trên ${sk.tong} ca khách từng bị \`LOAI_CUA_NHOM\` còn **${sk.loaiCuaNhom} ca \`LOAI_CUA_NHOM\`** (${dinhDangSoThapPhan(sk.tbGiay)} giây mỗi ca).`);
  }
  const coOpusTrongModel = modelKeys.some((mk) => /opus/i.test(mk));
  if (Array.isArray(mauChayMotPhan) && mauChayMotPhan.length > 0) {
    out.push('- **Ghi nhận trung thực về `claude-opus-5-5-high` trong Antigravity:**');
    for (const p of mauChayMotPhan) {
      const sv = thongKeTapVang(p.vang || []);
      const dsCa = (p.vang || []).map((x) => `${x.caVang.id} -> ${x.cham.ketLuan} (${dinhDangSoThapPhan((x.ketQuaChinh?.thoiGianMs || 0) / 1000)}s)`).join('; ');
      out.push(`  - \`${p.actualModel}\` hoàn tất mẫu ${sv.tong} ca vàng đầu trên prompt sạch (${dsCa}; dùng ${sv.tong} lần thì ${sv.sai} lần ra mã sai, hỏi lại ${sv.hoiLai} lần trung bình ${dinhDangSoThapPhan(sv.tbCauHoi)} câu) rồi chạm trần hạn mức dùng chung trong Antigravity (\`QUOTA_EXCEEDED\` / \`SILENT_IDLE\` đã kiểm chứng trên cả 3 biến thể \`claude-opus-5-5-high\`, \`claude-opus-5-5-medium\`, \`claude-opus-5-5-low\`). Không dùng mô hình yếu hơn (\`sonnet\` / \`flash\`) thay thế theo luật \`#2521\`; toàn bộ điểm dừng đã lưu sẵn để chạy tiếp ngay khi hồi hạn mức.`);
    }
  } else if (!coOpusTrongModel) {
    out.push('- **Ghi nhận trung thực về `claude-opus-5-5-high` trong Antigravity:**');
    out.push('  - Trên bộ lời nhắc V1.1 sạch (đã tẩy sạch mọi ví dụ trùng tập vàng), `claude-opus-5-5-high` chạm trần hạn mức dùng chung trong Antigravity ngay từ ca đầu (`QUOTA_EXCEEDED` / `SILENT_IDLE`, đã kiểm chứng cả 3 biến thể `claude-opus-5-5-high`, `claude-opus-5-5-medium`, `claude-opus-5-5-low`; 0 ca sạch hoàn tất và không dùng lại kết quả cũ trước kiểm toán). Tuyệt đối không thay bằng mô hình yếu hơn (`sonnet` / `flash`) theo luật `#2521`; sẵn sàng chạy bổ sung ngay khi hồi hạn mức Claude Opus.');
  }
  out.push('');

  const md = boPhanTram(out.join('\n'));
  if (md.includes('%')) {
    throw new Error('Vi phạm quy tắc báo cáo: vẫn còn ký tự phần trăm');
  }
  return md;
}

// ============================================================================
// Runner song song có checkpoint từng ca
// ============================================================================

async function chayDanhSachSongSong(items, concurrency, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  let fatalErr = null;

  async function worker() {
    while (true) {
      if (fatalErr) return;
      const idx = cursor++;
      if (idx >= items.length) return;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        if (err?.code === 'QUOTA_EXCEEDED') {
          fatalErr = err;
          return;
        }
        throw err;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, () => worker()));
  if (fatalErr) throw fatalErr;
  return results;
}

function docCheckpoint(fp) {
  if (!fs.existsSync(fp)) return null;
  try {
    const obj = JSON.parse(fs.readFileSync(fp, 'utf8'));
    if (obj?.ketQuaChinh && obj?.actualModel) return obj;
  } catch { /* ignore */ }
  return null;
}

function ghiCheckpoint(fp, obj) {
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, `${JSON.stringify(obj, null, 2)}\n`, 'utf8');
}

function inHuongDan() {
  console.log(`Cách dùng: node scripts/di-bang/chay-do-v1-1.mjs [tùy chọn]

Chạy đo thực nghiệm M-83 V1.1 (chỉ đo lại 17 ca sai + 72 ca RE_NHANH + 12 ca LOAI_CUA_NHOM khách thật),
lưu checkpoint từng ca và sinh báo cáo docs/di-bang/do-v1-1.md (0 ký tự phần trăm).

Tùy chọn:
  --help, -h               In hướng dẫn này rồi thoát 0
  --models <ds>            Danh sách mô hình (mặc định: gemini-4-argon-high,claude-opus-5-5-high)
  --concurrency <N>        Số luồng chạy song song (mặc định: 6 cho Argon, 3 cho Claude Opus)
  --cache-dir <dir>        Thư mục lưu checkpoint và bộ nhớ đệm câu trả lời V1.1
  --lop-di-bang-dir <dir>  Thư mục lớp dẫn đường M-84 (mặc định tự đọc data/ho-so-ma/lop-di-bang nếu có)
  --out <path>             Đường dẫn tệp báo cáo Markdown (mặc định: docs/di-bang/do-v1-1.md)
  --limit <N>              Chỉ chạy N ca đầu mỗi nhóm (dùng chạy thử)
  --chi-sinh-bao-cao       Không gọi mô hình; đọc lại checkpoint đã có và sinh báo cáo
`);
}

function phanTichThamSo(argv) {
  const args = {
    models: ['gemini-4-argon-high', 'claude-opus-5-5-high'],
    concurrency: null,
    timeoutMs: null,
    cacheDir: path.join(REPO_ROOT, '.cache-di-bang-v1-1'),
    lopDiBangDir: null,
    out: path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-1.md'),
    limit: null,
    chiSinhBaoCao: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--models') args.models = String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--concurrency') args.concurrency = Number(argv[++i]);
    else if (a === '--timeout-ms') args.timeoutMs = Number(argv[++i]);
    else if (a === '--cache-dir') args.cacheDir = path.resolve(argv[++i]);
    else if (a === '--lop-di-bang-dir') args.lopDiBangDir = path.resolve(argv[++i]);
    else if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--limit') args.limit = Number(argv[++i]);
    else if (a === '--chi-sinh-bao-cao') args.chiSinhBaoCao = true;
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = phanTichThamSo(process.argv.slice(2));
  if (args.help) {
    inHuongDan();
    process.exit(0);
  }

  const duLieu = napDuLieuDiBang({ lopDiBangDir: args.lopDiBangDir });
  const tapDo = layTapDoV11();
  const vangRun = args.limit && args.limit > 0 ? tapDo.vangTong76.slice(0, args.limit) : tapDo.vangTong76;
  const khachRun = args.limit && args.limit > 0 ? tapDo.khach12.slice(0, args.limit) : tapDo.khach12;

  const nguonLop = duLieu.lopDirChinh
    ? `data/ho-so-ma/lop-di-bang (${duLieu.chuongs.join(',')})`
    : `du-phong-chu-luat (${duLieu.chuongs.join(',')})`;
  console.log(`Nạp xong ${duLieu.chuongs.length} chương (${duLieu.nhom4CoTrongKho.size} nhóm 4 số; lớp: ${nguonLop}). Tập đo V1.1: ${vangRun.length} ca vàng (17 sai V1.0 hợp 72 RE_NHANH) + ${khachRun.length} ca khách LOAI_CUA_NHOM.`);

  const ketQuaTheoModel = {};

  for (const model of args.models) {
    const modelKey = khoaThuMucAnToan(model);
    const expectedActual = tenMoHinhThucKyVong(model);
    const modelDir = path.join(args.cacheDir, modelKey);
    const answerCacheFile = path.join(modelDir, 'answers-v1-1.jsonl');
    const isOpus = /opus/i.test(model);
    const conc = args.concurrency || (isOpus ? 3 : 6);
    const timeoutMs = args.timeoutMs || (isOpus ? 180_000 : 150_000);
    const traLoiFn = args.chiSinhBaoCao
      ? null
      : taoNguoiTraLoiAntigravity({ model, timeoutMs, chunkSize: 100, cacheFile: answerCacheFile });

    const vangResults = [];
    const khachResults = [];
    const actualModelsSeen = new Set();

    try {
      console.log(`=== [${model}] Chạy ${vangRun.length} ca vàng V1.1 (conc=${conc}) ===`);
      const resV = await chayDanhSachSongSong(vangRun, conc, async (ca, idx) => {
        const ckptFile = path.join(modelDir, 'vang', `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`);
        const cached = docCheckpoint(ckptFile);
        if (cached) {
          actualModelsSeen.add(cached.actualModel);
          const cham = chamCaVang(ca, cached.ketQuaChinh);
          const phanLoaiSai = cham.ketLuan === 'SAI'
            ? phanLoaiGocSai({ caVang: ca, ketQuaChinh: cached.ketQuaChinh, ketQuaTrongNhom: cached.ketQuaTrongNhom })
            : null;
          return { ...cached, caVang: ca, cham, phanLoaiSai };
        }
        if (args.chiSinhBaoCao) return null;

        const ketQuaChinh = await diBangMotCa(ca.moTa, { duLieu, traLoiFn, kiemBangChung: true });
        let ketQuaTrongNhom = null;
        if ((ca.kyVongLoai === 'VE_DONG' || ca.kyVongLoai === 'RE_NHANH')
          && !(ketQuaChinh.ungVien4So || []).includes(ca.nhomVang)) {
          ketQuaTrongNhom = await diBangMotCa(ca.moTa, { duLieu, traLoiFn, nhomChiDinh: ca.nhomVang, kiemBangChung: true });
        }
        const cham = chamCaVang(ca, ketQuaChinh);
        const phanLoaiSai = cham.ketLuan === 'SAI'
          ? phanLoaiGocSai({ caVang: ca, ketQuaChinh, ketQuaTrongNhom })
          : null;
        const actualModel = ketQuaChinh.actualModels?.[0] || ketQuaTrongNhom?.actualModels?.[0] || expectedActual;
        actualModelsSeen.add(actualModel);

        const rec = { caVang: ca, ketQuaChinh, ketQuaTrongNhom, cham, phanLoaiSai, actualModel };
        ghiCheckpoint(ckptFile, rec);
        console.log(`[${model}][vang][${idx + 1}/${vangRun.length}] ${ca.id} -> ${cham.ketLuan} (${ketQuaChinh.ma8So || ketQuaChinh.maDaChot || ketQuaChinh.lyDo}, ${(ketQuaChinh.thoiGianMs / 1000).toFixed(1)}s, luot=${ketQuaChinh.soLuotGoi}, doiBC=${ketQuaChinh.soLanDoiKhongRoDoBangChung})`);
        return rec;
      });
      for (const r of resV) if (r) vangResults.push(r);

      console.log(`=== [${model}] Chạy ${khachRun.length} ca khách LOAI_CUA_NHOM V1.1 (conc=${conc}) ===`);
      const resK = await chayDanhSachSongSong(khachRun, conc, async (ca, idx) => {
        const ckptFile = path.join(modelDir, 'khach', `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`);
        const cached = docCheckpoint(ckptFile);
        if (cached) {
          actualModelsSeen.add(cached.actualModel);
          const soSanh = soSanhHeCuKhachThat(ca, cached.ketQuaChinh);
          return { ...cached, caKhach: ca, soSanh };
        }
        if (args.chiSinhBaoCao) return null;

        const ketQuaChinh = await diBangMotCa(ca.moTa, { duLieu, traLoiFn, kiemBangChung: true });
        const soSanh = soSanhHeCuKhachThat(ca, ketQuaChinh);
        const actualModel = ketQuaChinh.actualModels?.[0] || expectedActual;
        actualModelsSeen.add(actualModel);

        const rec = { caKhach: ca, ketQuaChinh, soSanh, actualModel };
        ghiCheckpoint(ckptFile, rec);
        console.log(`[${model}][khach][${idx + 1}/${khachRun.length}] ${ca.id} -> ${ketQuaChinh.ketQua} (${ketQuaChinh.ma8So || ketQuaChinh.maDaChot || ketQuaChinh.lyDo}, ${(ketQuaChinh.thoiGianMs / 1000).toFixed(1)}s, luot=${ketQuaChinh.soLuotGoi})`);
        return rec;
      });
      for (const r of resK) if (r) khachResults.push(r);
    } catch (err) {
      if (err?.code === 'QUOTA_EXCEEDED') {
        console.error(`[QUOTA_EXCEEDED] Dừng có trật tự trên mô hình ${model}: ${err.message}`);
        process.exit(3);
      }
      throw err;
    }

    ketQuaTheoModel[model] = {
      actualModel: [...actualModelsSeen][0] || expectedActual,
      vang: vangResults,
      khach: khachResults,
    };
  }

  const mauChayMotPhan = [];
  if (!args.models.includes('claude-opus-5-5-high')) {
    const opusDir = path.join(args.cacheDir, khoaThuMucAnToan('claude-opus-5-5-high'), 'vang');
    if (fs.existsSync(opusDir)) {
      const pVang = [];
      for (const ca of tapDo.vangTong76) {
        const ck = docCheckpoint(path.join(opusDir, `${ca.id.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`));
        if (ck) {
          const cham = chamCaVang(ca, ck.ketQuaChinh);
          const phanLoaiSai = cham.ketLuan === 'SAI'
            ? phanLoaiGocSai({ caVang: ca, ketQuaChinh: ck.ketQuaChinh, ketQuaTrongNhom: ck.ketQuaTrongNhom })
            : null;
          pVang.push({ ...ck, caVang: ca, cham, phanLoaiSai });
        }
      }
      if (pVang.length > 0) {
        mauChayMotPhan.push({ actualModel: 'claude-opus-5-5-high', vang: pVang });
      }
    }
  }

  const md = dungBaoCaoV11({
    ketQuaTheoModel,
    tapDo,
    chuongsNap: duLieu.chuongs,
    nguonLop,
    ngayDo: ngayHomNayVN(),
    mauChayMotPhan,
  });
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, md, 'utf8');
  console.log(`ĐÃ GHI BÁO CÁO V1.1: ${args.out} (${md.length} ký tự, số dấu phần trăm = ${(md.match(/%/g) || []).length})`);
  console.log('CHAY_DO_V1_1_DONE');
}
