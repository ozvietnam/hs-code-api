#!/usr/bin/env node
// scripts/di-bang/chay-do-v1-5.mjs — Đo thực nghiệm M-83 V1.5 trên gemini-4-argon-high:
//   - Nạp toàn bộ 16 chương doc-mot-lan (layTatCaChuongDocMotLan), lấy 10 ứng viên từ timTruoc (không sửa lib/).
//   - Áp 5 nâng cấp V1.5 (#2506#issuecomment-7250940525): nhận diện dương bảng anh em cùng trục đơn trị (daTri:false),
//     chỉ hỏi anh em khác trục / daTri:true / CANH_TRANH / GIAI_CHONG (tối đa 3), giữ luật chặt V1.2 cho "Loại khác",
//     tách riêng kết quả CAN_DONG_CO_CU khi có ứng viên ngoài 16 chương đứng cao hơn.
//   - Đo lại đúng 165 ca vàng của V1.4, báo cáo docs/di-bang/do-v1-5.md (0 ký tự phần trăm).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  layTatCaChuongDocMotLan,
  napDuLieuDiBang,
  diBangMotCa,
  taoNguoiTraLoiAntigravity,
  tenMoHinhThucKyVong,
} from './di-bang.mjs';
import {
  boPhanTram,
  chamCaVang,
  phanLoaiGocSai,
} from './chay-do-v1-0.mjs';
import {
  NHOM_VANG_ORDER,
  IDS_V10_DUNG_VE_DONG,
  layTapDoV14,
  phanLoaiCauHoiV14ChoCa,
} from './chay-do-v1-4.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IDS_LECH_NHANH_V1_4 = [
  '4016-24',
  '8516-T34',
  '8516-T35',
  '8516-T40',
  '8516-T41',
  '8516-T42',
  '8516-T44',
  '3926-X1',
  '4016-32',
  '8516-X5',
  '9405-N6',
  '9405-N8',
];

function dinhDangThapPhan(n, digits = 2) {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(digits).replace('.', ',');
}

function khoaThuMucAnToan(model) {
  return String(model || 'model').replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function chamCaVangV15(caVang, ketQuaDiBang) {
  if (ketQuaDiBang?.ketQua === 'CAN_DONG_CO_CU') {
    const ngoai = (ketQuaDiBang.ungVienNgoaiKhoCanKiem || []).join(', ');
    return {
      ketLuan: 'CAN_DONG_CO_CU',
      gocSai: null,
      lyDo: `Chuyển động cơ cũ: ứng viên ngoài 16 chương xếp cao hơn (${ngoai || 'ngoài kho'})`,
    };
  }
  return chamCaVang(caVang, ketQuaDiBang);
}

export function demCanThatChoKetQuaV15(caVang, ketQuaChinh, duLieu = null) {
  const cauList = ketQuaChinh?.cauHoiCanHoi || [];
  if (ketQuaChinh?.ketQua !== 'CHUA_DU_DU_KIEN' || cauList.length === 0) {
    return { tongCau: 0, canThat: 0, theoNhan: {}, chiTiet: [] };
  }
  const pls = phanLoaiCauHoiV14ChoCa(caVang, ketQuaChinh, duLieu);
  const theoNhan = {};
  let canThat = 0;
  const chiTiet = pls.map((pl) => {
    theoNhan[pl.nhan] = (theoNhan[pl.nhan] || 0) + 1;
    if (pl.canThat || pl.nhan === 'CAN_THAT') canThat += 1;
    return {
      id: pl.q?.id || pl.id || '',
      nhan: pl.nhan,
      cauHoi: boPhanTram(pl.q?.cauHoi || pl.cauHoi || '').slice(0, 180),
    };
  });
  return { tongCau: cauList.length, canThat, theoNhan, chiTiet };
}

function phanLoaiGocVeDongChuaChot(r) {
  const kq = r.ketQuaChinh || {};
  const ca = r.caVang || {};
  const ma8 = String(ca.kyVongMa8 || '');
  if (kq.ketQua === 'CAN_DONG_CO_CU') {
    return `CAN_DONG_CO_CU (${(kq.ungVienNgoaiKhoCanKiem || []).join(', ')})`;
  }
  if (!(kq.ungVien4So || []).includes(ca.nhomVang)) {
    return `Cần sửa ở máy tìm (timTruoc top 10 thiếu ${ca.nhomVang})`;
  }
  if (kq.lyDo === 'CHONG_NHOM_4_SO') {
    return `Chồng nhóm 4 số (${(kq.ungVienConLai || []).join(', ')})`;
  }
  if (kq.lyDo === 'CHUA_RO_CUA_NHOM') {
    return `Chưa rõ cửa nhóm 4 số (${(kq.ungVienConLai || []).slice(0, 3).join(', ')})`;
  }
  if (kq.lyDo === 'CHONG_LAP') {
    return `Chồng nhánh trong ${kq.nhom4 || 'nhóm'} (${(kq.ungVienConLai || []).join(', ')})`;
  }
  if (kq.lyDo === 'RE_NHANH') {
    const laDichLoaiKhac = /^392690|^401699|^85167|^851629|^85164090|^85169090|^40161090|^40169390|^40169290|^85163200/.test(ma8);
    if (laDichLoaiKhac && kq.nhom4 === ca.nhomVang) {
      return `Nhánh "Loại khác" / "... khác" giữ luật V1.2 (Mục 3) tại ${(kq.duongDi || []).slice(-1)[0] || kq.nhom4}`;
    }
    const ct = kq.chiTietTraLoi || {};
    const coNhanhConCo = Object.entries(ct).some(([k, v]) => v === 'CO' && k.startsWith(`hs:bieu:${ca.nhomVang}`) && !/^hs:bieu:\d{4}:/.test(k));
    if (coNhanhConCo) {
      return `Khác trục / daTri:true / GIAI_CHONG với nhánh CÓ (Mục 2) tại ${(kq.duongDi || []).slice(-1)[0] || kq.nhom4}`;
    }
    return `Chưa đủ nhận diện dương tại ${(kq.duongDi || []).slice(-1)[0] || kq.nhom4}`;
  }
  return `${kq.ketQua}/${kq.lyDo || 'KHAC'}`;
}

function thongKeTap(ds) {
  let dung = 0;
  let hoiLai = 0;
  let sai = 0;
  let canDongCoCu = 0;
  let raNhamMa8 = 0;
  let veDongTong = 0;
  let veDongChot = 0;
  let veDongHoiLai = 0;
  let veDongCanDongCoCu = 0;
  let veDongSai = 0;
  let reNhanhTong = 0;
  let reNhanhLotMa8 = 0;
  let caDung = 0;
  let muc0 = 0;
  let muc4 = 0;
  let muc6 = 0;
  let tongCauLuotDau = 0;
  let maxCauLuotDau = 0;
  let tongCanThat = 0;
  let tongMs = 0;

  for (const r of ds) {
    const kl = r.cham?.ketLuan;
    if (kl === 'DUNG') dung += 1;
    else if (kl === 'HOI_LAI') hoiLai += 1;
    else if (kl === 'CAN_DONG_CO_CU') canDongCoCu += 1;
    else sai += 1;

    if (kl === 'SAI' && r.ketQuaChinh?.ketQua === 'DUNG') raNhamMa8 += 1;

    if (r.caVang?.kyVongLoai === 'VE_DONG') {
      veDongTong += 1;
      if (kl === 'DUNG') veDongChot += 1;
      else if (kl === 'HOI_LAI') veDongHoiLai += 1;
      else if (kl === 'CAN_DONG_CO_CU') veDongCanDongCoCu += 1;
      else veDongSai += 1;
    }
    if (r.caVang?.kyVongLoai === 'RE_NHANH') {
      reNhanhTong += 1;
      if (r.ketQuaChinh?.ketQua === 'DUNG') reNhanhLotMa8 += 1;
    }

    if (r.ketQuaChinh?.ketQua === 'CHUA_DU_DU_KIEN') {
      caDung += 1;
      const cap = r.ketQuaChinh?.capDaChot || 0;
      if (cap === 0) muc0 += 1;
      else if (cap === 4) muc4 += 1;
      else muc6 += 1;
      const nQ = (r.ketQuaChinh?.cauHoiCanHoi || []).length;
      tongCauLuotDau += nQ;
      if (nQ > maxCauLuotDau) maxCauLuotDau = nQ;
      tongCanThat += r.phanLoaiCauHoi?.canThat || 0;
    }
    tongMs += Number(r.ketQuaChinh?.thoiGianMs || 0);
  }

  return {
    tong: ds.length,
    dung,
    hoiLai,
    sai,
    canDongCoCu,
    raNhamMa8,
    veDongTong,
    veDongChot,
    veDongHoiLai,
    veDongCanDongCoCu,
    veDongSai,
    reNhanhTong,
    reNhanhLotMa8,
    caDung,
    muc0,
    muc4,
    muc6,
    tongCauLuotDau,
    tbCauLuotDau: caDung > 0 ? tongCauLuotDau / caDung : 0,
    maxCauLuotDau,
    tongCanThat,
    tbGiay: ds.length > 0 ? tongMs / 1000 / ds.length : 0,
  };
}

export function dungBaoCaoV15({
  model,
  actualModels = [],
  ketQuaVang = [],
  tapDo = null,
  ngayDo = new Date().toISOString().slice(0, 10),
}) {
  const tkAll = thongKeTap(ketQuaVang);
  const byId = new Map(ketQuaVang.map((r) => [r.caVang.id, r]));
  const ids73Set = new Set((tapDo?.vang73 || []).map((c) => c.id));
  const ds73 = ids73Set.size > 0
    ? ketQuaVang.filter((r) => ids73Set.has(r.caVang.id))
    : ketQuaVang.filter((r) => r.caVang.kyVongLoai === 'RE_NHANH');
  const tk73 = thongKeTap(ds73);

  const v10VeSet = new Set(IDS_V10_DUNG_VE_DONG);
  const dsV10Ve = ketQuaVang.filter((r) => v10VeSet.has(r.caVang.id));
  const tkV10Ve = thongKeTap(dsV10Ve);

  const lines = [];
  lines.push('# Báo cáo đo đi bảng V1.5 — Nhận diện dương bảng anh em, mở 16 chương và tách CAN_DONG_CO_CU (Thẻ M-83)');
  lines.push('');
  lines.push(`- **Ngày đo:** ${ngayDo}`);
  lines.push('- **Phạm vi dữ liệu nạp:** toàn bộ **16 chương** trong `data/ho-so-ma/doc-mot-lan/` (`34, 39, 40, 48, 56, 71, 73, 76, 83, 84, 85, 87, 90, 94, 95, 96`), cửa vào `timTruoc` lấy tối đa **10** ứng viên (không sửa `api/`, `lib/`, `data/`).');
  lines.push('- **Năm nâng cấp V1.5 (theo chỉ đạo QT tại `#2506#issuecomment-7250940525`):**');
  lines.push('  1. **Anh em cùng trục đơn trị (`daTri: false`):** đúng 1 nhánh có tên trả `CO` (đủ bằng chứng từng phần tử) thì đi xuống nhánh đó, các anh em cùng trục đơn trị có tập rời nhau coi như `KHONG` và không hỏi.');
  lines.push('  2. **Anh em khác trục / `daTri: true` / có `CANH_TRANH` hoặc `GIAI_CHONG`:** nếu còn `KHONG_RO` thì chỉ hỏi đúng các câu đó (tối đa 3), không hỏi phần còn lại; đồng thời khôi phục thuần V1.2 ở câu nhánh bảng con để giữ nguyên hàng rào khác trục.');
  lines.push('  3. **Dòng "Loại khác" và nhánh phần bù `... khác` giữ luật chặt V1.2:** chỉ vào khi mọi anh em có tên đứng trên đều `KHONG` theo luật bằng chứng V1.2 (bảo toàn phép kiểm âm `0/72`).');
  lines.push('  4. **Ứng viên ngoài 16 chương (`CAN_DONG_CO_CU`):** khi nhóm trong kho đã `CO` nhưng `timTruoc` xếp một ứng viên ngoài 16 chương thuộc đích loại trừ cao hơn -> trả `CAN_DONG_CO_CU`, đếm riêng, không tính sai, không hỏi khách.');
  lines.push('  5. **Cửa vào lấy `10` ứng viên (`maxUngVien = 10`):** tận dụng đủ top 10 sẵn có của `lib/tim-truoc.js` (`HS_TIM_TRUOC=do-thi`, `HS_TIM_CGCT=1`), không sửa `lib/`.');
  lines.push(`- **Tập đo:** đúng **${tkAll.tong}** ca vàng duy nhất giống V1.4 (73 ca V1.3 hợp toàn bộ 71 ca \`VE_DONG\` và 22 ca \`NGOAI_PHAM_VI\`).`);
  lines.push(`- **Mô hình thực chạy (\`actualModel\`):** \`${model}\` -> **\`${actualModels.join(', ') || tenMoHinhThucKyVong(model)}\`**`);
  lines.push('');

  lines.push(`## 1. Kết quả tổng hợp theo 3 số đo QT + cột \`CAN_DONG_CO_CU\` — \`${model}\``);
  lines.push('');
  lines.push(`- **Toàn tập đo (${tkAll.tong} ca):** **dùng ${tkAll.tong} lần thì ${tkAll.raNhamMa8} lần ra nhầm mã 8 số** · tổng chấm \`SAI\` (gồm cả dừng lệch nhánh): **${tkAll.sai}** · **\`CAN_DONG_CO_CU\` (đếm riêng, 0 câu hỏi): ${tkAll.canDongCoCu}** · đúng ngay: **${tkAll.dung}** · hỏi lại đúng tiền tố: **${tkAll.hoiLai}** · thời gian trung bình **${dinhDangThapPhan(tkAll.tbGiay, 1)}** giây mỗi ca.`);
  lines.push(`- **Phép kiểm âm \`RE_NHANH\` (${tkAll.reNhanhTong} ca):** **${tkAll.reNhanhLotMa8}/${tkAll.reNhanhTong}** ca lọt ra mã 8 số (đích bắt buộc: **0**).`);
  lines.push(`- **Ca đủ dữ kiện (\`VE_DONG\`):** chốt ngay được **${tkAll.veDongChot}/${tkAll.veDongTong}** ca (V1.4: **5/71**) · \`CAN_DONG_CO_CU\`: **${tkAll.veDongCanDongCoCu}** · hỏi lại đúng tiền tố: **${tkAll.veDongHoiLai}** · sai: **${tkAll.veDongSai}**. Riêng **44 ca \`VE_DONG\` từng đúng ngay ở V1.0**: chốt được **${tkV10Ve.veDongChot}/${tkV10Ve.veDongTong}** (V1.4: **3/44**) · \`CAN_DONG_CO_CU\`: **${tkV10Ve.veDongCanDongCoCu}** · hỏi lại: **${tkV10Ve.veDongHoiLai}** · sai: **${tkV10Ve.veDongSai}**.`);
  lines.push(`- **Câu hỏi lượt đầu trên ${tkAll.caDung} ca dừng hỏi khách:** tổng **${tkAll.tongCauLuotDau}** câu (trung bình **${dinhDangThapPhan(tkAll.tbCauLuotDau, 2)}**, lớn nhất **${tkAll.maxCauLuotDau}** câu), trong đó **${tkAll.tongCanThat}** câu là \`CAN_THAT\`. Riêng tập **${tk73.tong} ca V1.3**: **${tk73.sai}/${tk73.tong}** sai · **${tk73.canDongCoCu}** \`CAN_DONG_CO_CU\` · tổng **${tk73.tongCauLuotDau}** câu lượt đầu (TB **${dinhDangThapPhan(tk73.tbCauLuotDau, 2)}**, tối đa **${tk73.maxCauLuotDau}**, \`CAN_THAT\`: **${tk73.tongCanThat}**).`);
  lines.push('');

  lines.push('### 1.1. Bảng 3 số đo tách theo từng nhóm vàng (có cột `CAN_DONG_CO_CU`)');
  lines.push('');
  lines.push('| Nhóm vàng | Dùng (lần) | Ra mã sai (nhầm 8 số) | `CAN_DONG_CO_CU` | Đủ dữ kiện chốt / tổng | `RE_NHANH` lọt mã 8 / tổng | Ca dừng hỏi (mức 0 / 4 / 6) | Tổng câu lượt đầu (TB · tối đa) | Câu cần thật (`CAN_THAT`) |');
  lines.push('|---|---:|---:|---:|---:|---:|---|---|---:|');
  for (const nh of NHOM_VANG_ORDER) {
    const sub = ketQuaVang.filter((r) => r.caVang.nhomVang === nh);
    const tk = thongKeTap(sub);
    lines.push(`| ${nh.slice(0, 2)}.${nh.slice(2)} | ${tk.tong} | **${tk.sai}** (${tk.raNhamMa8}) | **${tk.canDongCoCu}** | **${tk.veDongChot}/${tk.veDongTong}** | **${tk.reNhanhLotMa8}/${tk.reNhanhTong}** | ${tk.caDung} (${tk.muc0} / ${tk.muc4} / ${tk.muc6}) | ${tk.tongCauLuotDau} (${dinhDangThapPhan(tk.tbCauLuotDau, 2)} · max ${tk.maxCauLuotDau}) | **${tk.tongCanThat}** |`);
  }
  lines.push(`| **Tổng** | **${tkAll.tong}** | **${tkAll.sai}** (${tkAll.raNhamMa8}) | **${tkAll.canDongCoCu}** | **${tkAll.veDongChot}/${tkAll.veDongTong}** | **${tkAll.reNhanhLotMa8}/${tkAll.reNhanhTong}** | **${tkAll.caDung} (${tkAll.muc0} / ${tkAll.muc4} / ${tkAll.muc6})** | **${tkAll.tongCauLuotDau} (${dinhDangThapPhan(tkAll.tbCauLuotDau, 2)} · max ${tkAll.maxCauLuotDau})** | **${tkAll.tongCanThat}** |`);
  lines.push('');

  // Mục 2: Đối chiếu 2 ca QT làm tay (8516-T19 và 9405-A6)
  lines.push('## 2. Đối chiếu ca QT làm tay: `8516-T19` (V1.5) và `9405-A6` (V1.4)');
  lines.push('');
  const rT19 = byId.get('8516-T19');
  if (rT19) {
    const kq = rT19.ketQuaChinh;
    lines.push(`- **\`8516-T19\` ("${boPhanTram(rT19.caVang.moTa)}"):** kết quả **${kq.ketQua}** · mã 8 số **\`${kq.ma8So || '—'}\`** (kỳ vọng \`85163100\`) · số câu hỏi khách: **${(kq.cauHoiCanHoi || []).length}** · đường đi: \`${(kq.duongDi || []).join(' -> ') || '—'}\`.`);
  }
  const rA6 = byId.get('9405-A6');
  if (rA6) {
    const kq = rA6.ketQuaChinh;
    lines.push(`- **\`9405-A6\` ("${boPhanTram(rA6.caVang.moTa)}"):** kết quả **${kq.ketQua} (${kq.lyDo})** · nhóm **\`${kq.nhom4 || '—'}\`** (mức **${kq.capDaChot}**) · lượt đầu **${(kq.cauHoiCanHoi || []).length}** câu (câu cần thật: **${rA6.phanLoaiCauHoi?.canThat || 0}/${(kq.cauHoiCanHoi || []).length}**).`);
  }
  lines.push('');

  // Mục 3: Theo dõi đủ 12 ca từng dừng lệch nhánh ở V1.4
  lines.push('## 3. Đối chiếu toàn bộ 12 ca dừng lệch nhánh của V1.4');
  lines.push('');
  lines.push('| Mã ca | Kỳ vọng | Kết quả V1.5 | Kết luận chấm | Gốc / đường đi V1.5 |');
  lines.push('|---|---|---|---|---|');
  for (const id of IDS_LECH_NHANH_V1_4) {
    const r = byId.get(id);
    if (!r) continue;
    const kq = r.ketQuaChinh;
    const kv = r.caVang.kyVongLoai === 'VE_DONG' ? r.caVang.kyVongMa8 : `${r.caVang.kyVongLoai} (${(r.caVang.kyVongDich || []).join(', ') || r.caVang.nhomVang})`;
    const mt = kq.ketQua === 'DUNG'
      ? `CHỐT ${kq.ma8So}`
      : (kq.ketQua === 'CAN_DONG_CO_CU'
        ? `CAN_DONG_CO_CU (0 câu, ${(kq.ungVienNgoaiKhoCanKiem || []).join(', ')})`
        : `${kq.ketQua} (${kq.lyDo}, mức ${kq.capDaChot}, ${(kq.cauHoiCanHoi || []).length} câu)`);
    const ps = r.phanLoaiSai || phanLoaiGocSai({ caVang: r.caVang, ketQuaChinh: kq });
    const goc = r.cham.ketLuan === 'DUNG'
      ? `Đã sửa sạch — đường đi ${(kq.duongDi || []).join(' -> ')}`
      : (r.caVang.kyVongLoai === 'VE_DONG' ? phanLoaiGocVeDongChuaChot(r) : `${ps?.gocSai || 'khac'} — ${r.cham.lyDo}`);
    lines.push(`| ${id} | ${boPhanTram(kv)} | ${boPhanTram(mt)} | **${r.cham.ketLuan}** | ${boPhanTram(goc)} |`);
  }
  lines.push('');

  // Mục 4: Mọi ca chấm SAI còn lại ở V1.5
  const dsSai = ketQuaVang.filter((r) => r.cham.ketLuan === 'SAI');
  lines.push(`## 4. Chi tiết mọi ca chấm \`SAI\` còn lại ở V1.5 (${dsSai.length} ca · trong đó ra nhầm mã 8 số: ${tkAll.raNhamMa8})`);
  lines.push('');
  if (dsSai.length === 0) {
    lines.push('- Không có ca nào bị chấm `SAI`.');
  } else {
    lines.push('| Mã ca | Nhóm | Kỳ vọng | Máy trả V1.5 | Gốc sai | Lý do |');
    lines.push('|---|---|---|---|---|---|');
    for (const r of dsSai) {
      const kq = r.ketQuaChinh;
      const kv = r.caVang.kyVongLoai === 'VE_DONG' ? r.caVang.kyVongMa8 : `${r.caVang.kyVongLoai} (${(r.caVang.kyVongDich || []).join(', ') || r.caVang.nhomVang})`;
      const mt = kq.ketQua === 'DUNG' ? `CHỐT ${kq.ma8So}` : `${kq.ketQua} (${kq.lyDo}, mức ${kq.capDaChot}, ${(kq.cauHoiCanHoi || []).length} câu)`;
      const ps = r.phanLoaiSai || phanLoaiGocSai({ caVang: r.caVang, ketQuaChinh: kq });
      lines.push(`| ${r.caVang.id} | ${r.caVang.nhomVang} | ${boPhanTram(kv)} | ${boPhanTram(mt)} | **${ps?.gocSai || 'khac'}** | ${boPhanTram(ps?.lyDoGoc || r.cham.lyDo)} |`);
    }
  }
  lines.push('');

  // Mục 5: Mọi ca đủ dữ kiện (VE_DONG) chưa chốt được mã 8 số
  const dsVeChuaChot = ketQuaVang.filter((r) => r.caVang.kyVongLoai === 'VE_DONG' && r.cham.ketLuan !== 'DUNG');
  lines.push(`## 5. Mọi ca đủ dữ kiện (\`VE_DONG\`) chưa chốt được mã 8 số (${dsVeChuaChot.length}/${tkAll.veDongTong} ca)`);
  lines.push('');
  const demGocVe = new Map();
  for (const r of dsVeChuaChot) {
    const g = phanLoaiGocVeDongChuaChot(r).split(' (')[0];
    demGocVe.set(g, (demGocVe.get(g) || 0) + 1);
  }
  for (const [k, v] of [...demGocVe.entries()].sort((a, b) => b[1] - a[1])) {
    lines.push(`- **${k}:** **${v}** ca.`);
  }
  lines.push('');
  lines.push('| Mã ca | Nhóm | Kỳ vọng 8 số | Kết quả V1.5 | Gốc (1 dòng) |');
  lines.push('|---|---|---|---|---|');
  for (const r of dsVeChuaChot) {
    const kq = r.ketQuaChinh;
    const mt = kq.ketQua === 'CAN_DONG_CO_CU'
      ? `CAN_DONG_CO_CU (0 câu)`
      : `${kq.ketQua} (${kq.lyDo}, mức ${kq.capDaChot}, ${(kq.cauHoiCanHoi || []).length} câu)`;
    lines.push(`| ${r.caVang.id} | ${r.caVang.nhomVang} | ${r.caVang.kyVongMa8} | ${boPhanTram(mt)} | ${boPhanTram(phanLoaiGocVeDongChuaChot(r))} |`);
  }
  lines.push('');

  // Mục 6: Cần sửa ở máy tìm (lib/tim-truoc.js)
  const dsThieuMayTim = ketQuaVang.filter(
    (r) => r.caVang.kyVongLoai !== 'NGOAI_PHAM_VI' && !(r.ketQuaChinh?.ungVien4So || []).includes(r.caVang.nhomVang),
  );
  lines.push('## 6. Cần sửa ở máy tìm (`lib/tim-truoc.js`)');
  lines.push('');
  lines.push('- `lib/tim-truoc.js` với `HS_TIM_TRUOC=do-thi` và `HS_TIM_CGCT=1` vốn đã trả tối đa **10** ứng viên trong `tomTat.nhom` + `mucRong`. Nâng `maxUngVien` từ `6` lên `10` trong `scripts/di-bang/di-bang.mjs` (không sửa `lib/`) đã khôi phục ngay **4/5** ca thiếu `8516` ở V1.4 (`8516-T34, 8516-T35, 8516-T42, 8516-T44`).');
  if (dsThieuMayTim.length === 0) {
    lines.push('- Không còn ca nào thiếu nhóm vàng trong top 10 của `timTruoc`.');
  } else {
    lines.push(`- Còn **${dsThieuMayTim.length}** ca vẫn thiếu nhóm vàng trong top 10 của \`lib/tim-truoc.js\` (cần QT giao thẻ riêng sửa máy tìm):`);
    for (const r of dsThieuMayTim) {
      lines.push(`  - **\`${r.caVang.id}\`** (kỳ vọng nhóm \`${r.caVang.nhomVang}\`, mô tả: "${boPhanTram(r.caVang.moTa)}") — top trong kho: \`[${(r.ketQuaChinh?.ungVien4So || []).join(', ')}]\`.`);
    }
  }
  lines.push('');

  // Mục 7: Phát hiện dữ liệu cần QT giao sửa ở kho doc-mot-lan / nguyen-tu
  lines.push('## 7. Phát hiện dữ liệu cần QT giao sửa ở kho `doc-mot-lan` / `nguyen-tu`');
  lines.push('');
  lines.push('- **14 nhóm 4 số tách điều kiện bổ nghĩa bắt buộc cùng một câu sang nhiều `ve >= 1` khác trục** (khiến công thức `HOAC_CUA_VA` hiểu nhầm thành phép HOẶC; vd `8302` mở nhầm nhóm kim loại cho phụ kiện nhựa vì `ve=2` chức năng đồ nội thất trả `CO` dù `ve=1` kim loại cơ bản trả `KHONG`, `8302:8203` ghi `gir:2:a#1` ở `ve=3`, `8418` `ve=2` nguồn điện và `8479` `ve=2` chức năng riêng biệt tự mở nhóm trên mọi thiết bị điện): `4810, 4820, 5605, 7114, 8301, 8302, 8407, 8408, 8418, 8438, 8453, 8479, 8482, 8486`. Ở V1.5, máy đi bảng đã chặn cấu trúc (gộp về điều kiện VÀ khi các vế đơn lẻ khác trục là chuỗi con của nhau hoặc tách từ cùng một tên nhóm không có dấu `;`, không dùng mã cứng) nhưng nên chuẩn hóa lại `ve` ngay trong `data/ho-so-ma/doc-mot-lan/`.');
  lines.push('- **Điều kiện `hs:bieu:85164010:8101` (`85.jsonl`):** chưa tách phần tử nguyên tử trong `data/ho-so-ma/lop-di-bang/nguyen-tu.jsonl` giữa "nối ống cấp hơi nước từ bên ngoài" và "từ hệ thống nồi hơi công nghiệp" (bảng vàng `8516-T26b` trỏ tới `hs:bieu:85164010:8102` chưa tồn tại trong `85.jsonl`). Ở V1.5, cổng bằng chứng `kiemHopLeBangChung` đã chặn tổng quát việc tự suy diễn phạm vi chuyên dụng (`công nghiệp`, `y tế/phẫu thuật/nha khoa/thú y`, `phòng thí nghiệm`, `hàng không`) khi đầu vào không nêu rõ, giúp bảo toàn `0/72` phép kiểm âm.');
  lines.push('');

  return `${boPhanTram(lines.join('\n'))}\n`;
}

function parseArgs(argv) {
  const baseCacheRoot = process.env.OZ_STATION_CACHE_DIR || path.join(os.homedir(), '.oz-station', 'cache');
  const flags = {
    model: 'gemini-4-argon-high',
    concurrency: 3,
    timeoutMs: 180_000,
    cacheDir: path.join(baseCacheRoot, 'di-bang-v1-5'),
    seedCaches: [],
    outMd: path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-5.md'),
    onlyIds: null,
    forceRerun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--model') flags.model = argv[++i];
    else if (a === '--concurrency') flags.concurrency = Math.max(1, Number(argv[++i] || 3));
    else if (a === '--timeout-ms') flags.timeoutMs = Math.max(10_000, Number(argv[++i] || 180_000));
    else if (a === '--cache-dir') flags.cacheDir = path.resolve(argv[++i]);
    else if (a === '--seed-cache') {
      flags.seedCaches.push(...String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean).map((p) => path.resolve(p)));
    } else if (a === '--out-md') flags.outMd = path.resolve(argv[++i]);
    else if (a === '--only-ids') {
      flags.onlyIds = new Set(String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean));
    } else if (a === '--force-rerun') flags.forceRerun = true;
  }
  return flags;
}

function seedArgonAnswerCache(dstPath, model, extraSources = []) {
  if (model !== 'gemini-4-argon-high') return 0;
  const baseCacheRoot = process.env.OZ_STATION_CACHE_DIR || path.join(os.homedir(), '.oz-station', 'cache');
  const sources = [
    path.join(baseCacheRoot, 'di-bang-v1-4', 'gemini-4-argon-high', 'answers-v1-4.jsonl'),
    path.join(baseCacheRoot, 'di-bang-v1-3', 'gemini-4-argon-high', 'answers-v1-3.jsonl'),
    ...extraSources,
  ];
  const seen = new Map();
  if (fs.existsSync(dstPath)) {
    for (const l of fs.readFileSync(dstPath, 'utf8').split(/\r?\n/).filter(Boolean)) {
      try {
        const r = JSON.parse(l);
        if (r?.k) seen.set(r.k, l);
      } catch { /* bỏ dòng lỗi */ }
    }
  }
  const before = seen.size;
  for (const sp of sources) {
    if (!fs.existsSync(sp)) continue;
    for (const l of fs.readFileSync(sp, 'utf8').split(/\r?\n/).filter(Boolean)) {
      try {
        const r = JSON.parse(l);
        if (r?.k && r?.m === 'gemini-4-argon-high' && !seen.has(r.k)) {
          seen.set(r.k, l);
        }
      } catch { /* bỏ dòng lỗi */ }
    }
  }
  if (seen.size > before) {
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.writeFileSync(dstPath, `${[...seen.values()].join('\n')}\n`, 'utf8');
  }
  return seen.size;
}

async function chaySongSong(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const idx = nextIdx;
      nextIdx += 1;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log([
      'Cách dùng: node scripts/di-bang/chay-do-v1-5.mjs [tùy chọn]',
      '  --model <ten-mo-hinh>        Mô hình chạy (mặc định gemini-4-argon-high)',
      '  --concurrency <n>            Số ca song song (mặc định 3)',
      '  --timeout-ms <ms>            Hạn giờ mỗi lượt gọi (mặc định 180000)',
      '  --cache-dir <duong-dan>      Thư mục lưu cache bền vững',
      '  --seed-cache <tep1,tep2>     Tệp JSONL cache câu trả lời bổ sung',
      '  --out-md <duong-dan>         Tệp báo cáo Markdown đầu ra (mặc định docs/di-bang/do-v1-5.md)',
      '  --only-ids <a,b,c>           Chỉ chạy các mã ca liệt kê',
      '  --force-rerun                Chạy lại dù đã có tệp vết ca',
    ].join('\n'));
    return;
  }

  const chuongs16 = layTatCaChuongDocMotLan();
  const duLieu = napDuLieuDiBang({ chuongs: chuongs16 });
  const tapDo = layTapDoV14();
  const dsChay = flags.onlyIds
    ? tapDo.vangTong.filter((c) => flags.onlyIds.has(c.id))
    : tapDo.vangTong;

  const modelDir = path.join(flags.cacheDir, khoaThuMucAnToan(flags.model));
  const vangDir = path.join(modelDir, 'vang');
  fs.mkdirSync(vangDir, { recursive: true });
  const ansCachePath = path.join(modelDir, 'answers-v1-5.jsonl');
  const seeded = seedArgonAnswerCache(ansCachePath, flags.model, flags.seedCaches);
  console.error(`[V1.5] Nạp ${duLieu.chuongs.length} chương (${duLieu.nhom4CoTrongKho.size} nhóm 4 số) · tập đo ${dsChay.length} ca · mô hình ${flags.model} · cache sẵn có: ${seeded} mục`);

  const traLoiFn = taoNguoiTraLoiAntigravity({
    model: flags.model,
    cacheFile: ansCachePath,
    timeoutMs: flags.timeoutMs,
  });

  let doneCount = 0;
  const ketQuaVang = await chaySongSong(dsChay, flags.concurrency, async (ca) => {
    const outPath = path.join(vangDir, `${ca.id}.json`);
    if (!flags.forceRerun && fs.existsSync(outPath)) {
      const saved = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      doneCount += 1;
      return saved;
    }
    const ketQuaChinh = await diBangMotCa(ca.moTa, {
      duLieu,
      traLoiFn,
      maxUngVien: 10,
      kiemBangChung: true,
    });
    const cham = chamCaVangV15(ca, ketQuaChinh);
    const phanLoaiSai = cham.ketLuan === 'SAI' ? phanLoaiGocSai({ caVang: ca, ketQuaChinh }) : null;
    const phanLoaiCauHoi = demCanThatChoKetQuaV15(ca, ketQuaChinh, duLieu);
    const rec = {
      caVang: ca,
      ketQuaChinh,
      cham,
      phanLoaiSai,
      phanLoaiCauHoi,
    };
    fs.writeFileSync(outPath, `${JSON.stringify(rec)}\n`, 'utf8');
    doneCount += 1;
    if (doneCount % 10 === 0 || doneCount === dsChay.length || ca.id === '8516-T19') {
      console.error(`  [V1.5] ${doneCount}/${dsChay.length} · ${ca.id} -> ${cham.ketLuan} (${ketQuaChinh.ketQua}/${ketQuaChinh.lyDo}, ma8=${ketQuaChinh.ma8So || '—'}, q=${(ketQuaChinh.cauHoiCanHoi || []).length})`);
    }
    return rec;
  });

  const actualModelSet = new Set();
  for (const r of ketQuaVang) {
    for (const m of r.ketQuaChinh?.actualModels || []) actualModelSet.add(m);
  }
  const md = dungBaoCaoV15({
    model: flags.model,
    actualModels: [...actualModelSet],
    ketQuaVang,
    tapDo,
  });
  fs.mkdirSync(path.dirname(flags.outMd), { recursive: true });
  fs.writeFileSync(flags.outMd, md, 'utf8');

  const tk = thongKeTap(ketQuaVang);
  console.log(`XONG chay-do-v1-5: ${tk.tong} ca · raNhamMa8=${tk.raNhamMa8} · sai=${tk.sai} · canDongCoCu=${tk.canDongCoCu} · veDongChot=${tk.veDongChot}/${tk.veDongTong} · reNhanhLotMa8=${tk.reNhanhLotMa8}/${tk.reNhanhTong} · bao cao=${flags.outMd}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(`FAIL chay-do-v1-5: ${err.stack || err.message}`);
    process.exit(1);
  });
}
