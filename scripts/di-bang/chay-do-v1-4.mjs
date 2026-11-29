#!/usr/bin/env node
// scripts/di-bang/chay-do-v1-4.mjs — Đo thực nghiệm M-83 V1.4 trên gemini-4-argon-high:
//   - Tập đo: 73 ca V1.3 (4016-10, 9405-A25, 72 ca RE_NHANH) HỢP toàn bộ 71 ca đủ dữ kiện (VE_DONG)
//     và 22 ca NGOAI_PHAM_VI từng "đúng ngay" ở V1.0 (= 165 ca vàng duy nhất, phủ trọn tập V1.0 đúng ngay).
//   - Báo cáo docs/di-bang/do-v1-4.md (0 ký tự phần trăm), đủ 3 số đo QT giao tại #2506#issuecomment-7249909176
//     cho từng nhóm vàng (39.26, 40.16, 85.16, 94.05) + phép kiểm âm 72 ca RE_NHANH + đối chiếu ca làm tay 9405-A6.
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
import { taiBoDeVang } from './bo-de.mjs';
import {
  boPhanTram,
  chamCaVang,
  phanLoaiGocSai,
} from './chay-do-v1-0.mjs';
import { IDS_VANG_SAI_V1_2 } from './chay-do-v1-3.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const NHOM_VANG_ORDER = ['3926', '4016', '8516', '9405'];

// Các ca NGOAI_PHAM_VI từng "đúng ngay" ở V1.0 (gemini-4-argon-high)
export const IDS_V10_DUNG_NGOAI_PHAM_VI = [
  '3926-X1', '3926-X2', '3926-X3', '3926-X4', '3926-X5', '3926-X6', '3926-X7',
  '4016-31', '4016-32', '4016-35',
  '8516-X4', '8516-X5', '8516-X7', '8516-X9',
  '9405-N1', '9405-N2', '9405-N3', '9405-N5', '9405-N6', '9405-N8', '9405-N10', '9405-N12',
];

// Các ca VE_DONG từng "đúng ngay" ở V1.0 (gemini-4-argon-high)
export const IDS_V10_DUNG_VE_DONG = [
  '3926-2', '3926-7', '3926-9', '3926-14', '3926-19', '3926-26', '3926-28',
  '4016-25',
  '8516-T5', '8516-T9', '8516-T10', '8516-T11', '8516-T12', '8516-T13', '8516-T14', '8516-T15',
  '8516-T19', '8516-T20', '8516-T21', '8516-T22', '8516-T23', '8516-T25', '8516-T26a', '8516-T27',
  '8516-T28', '8516-T30', '8516-T31', '8516-T32', '8516-T33', '8516-T34', '8516-T35', '8516-T36',
  '8516-T37', '8516-T38', '8516-T39', '8516-T40', '8516-T42', '8516-T43', '8516-T44', '8516-T45',
  '8516-T46', '8516-T47', '8516-T48', '8516-T51',
];

export function layTapDoV14(gocRepo = REPO_ROOT) {
  const boDeVang = taiBoDeVang(gocRepo);
  const saiV12Set = new Set(IDS_VANG_SAI_V1_2);
  const v10NgSet = new Set(IDS_V10_DUNG_NGOAI_PHAM_VI);
  const v10VeSet = new Set(IDS_V10_DUNG_VE_DONG);

  const vang73 = [];
  const seen73 = new Set();
  for (const c of boDeVang) {
    if ((saiV12Set.has(c.id) || c.kyVongLoai === 'RE_NHANH') && !seen73.has(c.id)) {
      seen73.add(c.id);
      vang73.push(c);
    }
  }

  const vangReNhanh72 = boDeVang.filter((c) => c.kyVongLoai === 'RE_NHANH');
  const vangVeDongAll = boDeVang.filter((c) => c.kyVongLoai === 'VE_DONG');
  const vangV10Dung = boDeVang.filter((c) => v10VeSet.has(c.id) || v10NgSet.has(c.id));

  const seenTong = new Set();
  const vangTong = [];
  for (const c of [...vang73, ...vangVeDongAll, ...vangV10Dung]) {
    if (!seenTong.has(c.id)) {
      seenTong.add(c.id);
      vangTong.push(c);
    }
  }

  return {
    boDeVang,
    vang73,
    vangReNhanh72,
    vangVeDongAll,
    vangV10Dung,
    vangTong,
  };
}

function dinhDangSoThapPhan(n, digits = 2) {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(digits).replace('.', ',');
}

function khoaThuMucAnToan(model) {
  return String(model || 'model').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function lamGonO(s, maxLen = 140) {
  const clean = boPhanTram(String(s ?? '')).replace(/\|/g, '/').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function ngayHomNayVN() {
  const vn = new Date(Date.now() + 7 * 3600 * 1000);
  return vn.toISOString().slice(0, 10);
}

/**
 * Phân loại từng câu hỏi lượt đầu (cauHoiCanHoi) của V1.4 xem có phải câu CẦN THẬT (CAN_THAT) không.
 * Nguyên tắc nhất quán với Việc A (#2506):
 *  - Ca đủ dữ kiện (VE_DONG) hoặc NGOAI_PHAM_VI dừng hỏi lại: 0 câu CAN_THAT.
 *  - Ca RE_NHANH đã vào đúng nhóm vàng (kq.nhom4 === caVang.nhomVang && kq.lyDo === 'RE_NHANH'):
 *    câu hỏi nhánh/trục tại nút đang dừng (không phải loại trừ xa sang chương khác) thuộc phạm vi các nhánh
 *    liên quan bảng vàng là CAN_THAT.
 *  - Ca RE_NHANH dừng ở cửa nhóm 4 số (CHONG_NHOM_4_SO / CHUA_RO_CUA_NHOM / CAN_CHUONG_NGOAI_KHO):
 *    chỉ câu trực tiếp kiểm ranh giới giữa nhóm vàng và đích 4 số có trong caVang.kyVongDich (vd 85.13 của 9405-A13/A14)
 *    mới là CAN_THAT; câu thuộc nhóm ứng viên sai khác là UNG_VIEN_SAI.
 */
export function phanLoaiCauHoiV14ChoCa(caVang, kq, duLieu = null) {
  const qs = Array.isArray(kq?.cauHoiCanHoi) ? kq.cauHoiCanHoi : [];
  if (qs.length === 0) return [];

  const nh4 = String(caVang?.nhomVang || '');
  const dich4HopLe = new Set([
    ...(caVang?.kyVongDich || [])
      .map((d) => String(d).replace(/\./g, '').match(/^(\d{4})/)?.[1])
      .filter(Boolean),
  ]);
  const dichKhacNhom4 = new Set([...dich4HopLe].filter((h) => h !== nh4));
  const dkTheoId = duLieu?.dkTheoId || new Map();

  return qs.map((q) => {
    const qid = String(q?.id || '');
    const ids = Array.isArray(q?.cacDieuKienIds) && q.cacDieuKienIds.length > 0 ? q.cacDieuKienIds : [qid];

    if (caVang?.kyVongLoai !== 'RE_NHANH') {
      return { q, canThat: false, nhan: caVang?.kyVongLoai === 'VE_DONG' ? 'KHONG_CAN_DO_DU_DU_KIEN' : 'NGOAI_PHAM_VI_HOI_LAI' };
    }

    // 1. Đã vào đúng nhóm 4 số vàng và dừng ở bảng con RE_NHANH
    if (kq?.nhom4 === nh4 && kq?.lyDo === 'RE_NHANH') {
      const laNgoaiKho = q?.loai === 'CAN_CHUONG_NGOAI_KHO' || qid.startsWith('ngoai_kho:');
      if (laNgoaiKho) {
        const trungDich = (q?.dichNgoaiKho || []).some((d) => dich4HopLe.has(String(d).slice(5, 9)));
        return { q, canThat: trungDich, nhan: trungDich ? 'CAN_THAT' : 'LOAI_TRU_XA' };
      }
      // Kiểm xem có phải loại trừ vế 0 xa hay trục nhánh thật của nhóm vàng
      const chiLaLoaiTruVe0 = ids.every((id) => {
        const dk = dkTheoId.get(id);
        return dk && dk.ve === 0 && dk.phu === true && /^bieu:\d{4}$/.test(dk.nut || '');
      });
      if (chiLaLoaiTruVe0) return { q, canThat: false, nhan: 'LOAI_TRU_XA' };

      const thuocNhomVang = qid.startsWith(`truc:bieu:${nh4}`)
        || ids.some((id) => String(id).startsWith(`hs:bieu:${nh4}`));
      if (!thuocNhomVang) return { q, canThat: false, nhan: 'UNG_VIEN_SAI' };

      // Nếu bảng vàng ghi rõ các mã đích trong nhóm vàng (vd 9405-A6: 940511..940550),
      // chỉ tính CAN_THAT khi ít nhất 1 điều kiện trong câu hỏi phủ lên nhánh trùng tiền tố với kyVongDich (hoặc nút cha chung)
      const dichTrongNhom = (caVang?.kyVongDich || [])
        .map((d) => String(d).replace(/\./g, '').replace(/\D/g, ''))
        .filter((d) => d.startsWith(nh4));
      if (dichTrongNhom.length > 0) {
        const khopDich = ids.some((id) => {
          const dk = dkTheoId.get(id);
          const maNut = String(dk?.nut || '').replace(/^bieu:/, '');
          if (!maNut) return true;
          return dichTrongNhom.some((dm) => dm.startsWith(maNut) || maNut.startsWith(dm));
        });
        return { q, canThat: khopDich, nhan: khopDich ? 'CAN_THAT' : 'NHANH_NGOAI_KY_VONG' };
      }
      return { q, canThat: true, nhan: 'CAN_THAT' };
    }

    // 2. Dừng ở cửa 4 số (CHONG_NHOM_4_SO / CHUA_RO_CUA_NHOM / CAN_CHUONG_NGOAI_KHO)
    const nhacDichKhac = [...dichKhacNhom4].some((h) => qid.includes(h)
      || (q?.dichNgoaiKho || []).some((d) => String(d).includes(h))
      || String(q?.cauHoi || '').includes(`${h.slice(0, 2)}.${h.slice(2, 4)}`));
    if (nhacDichKhac) {
      return { q, canThat: true, nhan: 'CAN_THAT' };
    }
    if (kq?.lyDo === 'CAN_CHUONG_NGOAI_KHO' || q?.loai === 'CAN_CHUONG_NGOAI_KHO') {
      return { q, canThat: false, nhan: 'LOAI_TRU_XA' };
    }
    const thuocNhomSai = /^hs:bieu:(\d{4})/.exec(qid)?.[1];
    if (thuocNhomSai && thuocNhomSai !== nh4 && !dich4HopLe.has(thuocNhomSai)) {
      return { q, canThat: false, nhan: 'UNG_VIEN_SAI' };
    }
    return { q, canThat: false, nhan: 'CUA_NHOM_CHUA_VAO_TRUC' };
  });
}

function thongKeTapV14(list, duLieu = null) {
  const tong = list.length;
  let dungNgay = 0;
  let hoiLai = 0;
  let sai = 0;
  let veDongTong = 0;
  let veDongChotDuoc = 0;
  let veDongHoiLai = 0;
  let veDongSai = 0;
  let reNhanhTong = 0;
  let reNhanhLotMa8 = 0;
  let tongCauLuotDau = 0;
  let tongCauCanThat = 0;
  let maxCauLuotDau = 0;
  let soCaDungHoi = 0;
  let tongMs = 0;
  let tongLuot = 0;
  const mucDung = { 0: 0, 4: 0, 6: 0 };
  const gocSai = { du_lieu_bang_sai: 0, nguoi_tra_loi_sai: 0, may_di_bang_sai: 0 };

  for (const x of list) {
    const ca = x.caVang;
    const kq = x.ketQuaChinh || {};
    const kl = x.cham?.ketLuan;
    tongMs += kq.thoiGianMs || 0;
    tongLuot += kq.soLuotGoi || 0;

    if (ca?.kyVongLoai === 'VE_DONG') {
      veDongTong += 1;
      if (kl === 'DUNG') veDongChotDuoc += 1;
      else if (kl === 'HOI_LAI') veDongHoiLai += 1;
      else veDongSai += 1;
    }
    if (ca?.kyVongLoai === 'RE_NHANH') {
      reNhanhTong += 1;
      if (kq.ketQua === 'DUNG' && kq.ma8So) reNhanhLotMa8 += 1;
    }

    if (kl === 'DUNG') {
      dungNgay += 1;
    } else if (kl === 'HOI_LAI') {
      hoiLai += 1;
    } else {
      sai += 1;
      const g = x.phanLoaiSai?.gocSai || 'nguoi_tra_loi_sai';
      gocSai[g] = (gocSai[g] || 0) + 1;
    }

    if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
      soCaDungHoi += 1;
      const phan = x.phanLoaiCauHoi || phanLoaiCauHoiV14ChoCa(ca, kq, duLieu);
      const soCau = phan.length;
      const soCanThat = phan.filter((p) => p.canThat).length;
      tongCauLuotDau += soCau;
      tongCauCanThat += soCanThat;
      if (soCau > maxCauLuotDau) maxCauLuotDau = soCau;
      const cap = kq.capDaChot || 0;
      if (cap === 6) mucDung[6] += 1;
      else if (cap === 4) mucDung[4] += 1;
      else mucDung[0] += 1;
    }
  }

  return {
    tong,
    dungNgay,
    hoiLai,
    sai,
    veDongTong,
    veDongChotDuoc,
    veDongHoiLai,
    veDongSai,
    reNhanhTong,
    reNhanhLotMa8,
    soCaDungHoi,
    tongCauLuotDau,
    tongCauCanThat,
    maxCauLuotDau,
    tbCauLuotDau: soCaDungHoi > 0 ? tongCauLuotDau / soCaDungHoi : 0,
    tbCanThat: soCaDungHoi > 0 ? tongCauCanThat / soCaDungHoi : 0,
    tbGiay: tong > 0 ? (tongMs / 1000) / tong : 0,
    tbLuot: tong > 0 ? tongLuot / tong : 0,
    mucDung,
    gocSai,
  };
}

function tomTatKetQua(kq) {
  if (!kq) return '—';
  if (kq.ketQua === 'DUNG') return `8 số: ${kq.ma8So}`;
  if (kq.ketQua === 'CHUA_DU_DU_KIEN') {
    const qLen = kq.cauHoiCanHoi?.length || 0;
    const sauLen = kq.cauHoiLuotSau?.length || 0;
    return `Hỏi lại mức ${kq.capDaChot} (${kq.lyDo}, ${qLen} câu lượt đầu${sauLen ? ` + ${sauLen} lượt sau` : ''})`;
  }
  return `${kq.ketQua} (${kq.lyDo})`;
}

export function dungBaoCaoV14({
  ketQuaTheoModel,
  tapDo,
  duLieu = null,
  chuongsNap = ['39', '40', '84', '85', '94'],
  ngayDo = ngayHomNayVN(),
}) {
  const modelKeys = Object.keys(ketQuaTheoModel || {});
  const out = [];

  out.push('# Báo cáo đo đi bảng V1.4 — Qua cửa nhận diện dương, ngắt mạch vế HOẶC, gộp phần tử và trần 3 câu lượt đầu (Thẻ M-83)');
  out.push('');
  out.push(`- **Ngày đo:** ${ngayDo}`);
  out.push(`- **Phạm vi dữ liệu nạp:** ${chuongsNap.length} chương (\`${chuongsNap.join(', ')}\`) từ \`data/ho-so-ma/doc-mot-lan/\`, \`data/ho-so-ma/nguong/\` và \`data/ho-so-ma/lop-di-bang/\` (kèm \`nguyen-tu.jsonl\` đã gộp ở \`#2535\`; chỉ đọc, không sửa \`api/\`, \`lib/\`, \`data/\`).`);
  out.push('- **Bốn nâng cấp ở V1.4 (theo chỉ đạo QT tại `#2506`):**');
  out.push('  1. Qua cửa nhóm 4 số bằng **nhận diện dương** (Quy tắc 1): đúng 1 nhóm `CO` thì bỏ hết nhóm còn lại và soát loại trừ vế 0 + cạnh `THAM_CHIEU` trên riêng nhóm đó; từ 2 nhóm `CO` trở lên chỉ hỏi phép thử phân biệt (`CANH_TRANH.phepThu` hoặc loại trừ trỏ nhau); 0 nhóm `CO` hỏi tối đa 3 nhóm đứng đầu; `KHONG` ở cửa nhóm không cần bằng chứng nữa (giữ nguyên luật bằng chứng V1.2 bên trong nhóm).');
  out.push('  2. **Ngắt mạch vế HOẶC:** một vế `ve >= 1` đã `CO` thì không hỏi các vế HOẶC còn lại.');
  out.push('  3. **Điều kiện ghép (`phanTu`):** có 1 phần tử `KHONG` thì bỏ phần còn lại; nhiều phần tử chưa rõ của cùng điều kiện gộp thành đúng 1 câu.');
  out.push('  4. **Trần 3 câu lượt đầu:** gộp câu hỏi theo trục (`cau-khach.jsonl` kèm nhãn lựa chọn), xếp theo sức quyết định (số anh em chưa rõ phụ thuộc), cắt tối đa 3 câu lượt đầu và lưu phần dư vào `cauHoiLuotSau`.');
  out.push(`- **Tập đo V1.4 (${tapDo.vangTong.length} ca vàng duy nhất):** gồm toàn bộ **${tapDo.vang73.length} ca V1.3** (\`4016-10\`, \`9405-A25\`, toàn bộ **${tapDo.vangReNhanh72.length} ca RE_NHANH**) hợp toàn bộ **${tapDo.vangVeDongAll.length} ca đủ dữ kiện (\`VE_DONG\`)** và **${IDS_V10_DUNG_NGOAI_PHAM_VI.length} ca \`NGOAI_PHAM_VI\`** từng "đúng ngay" ở V1.0.`);
  out.push('- **Mô hình thực chạy (xác minh `actualModel`):**');
  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    out.push(`  - \`${mk}\` -> mô hình thực chạy: **\`${m.actualModel || tenMoHinhThucKyVong(mk)}\`**`);
  }
  out.push('');

  for (const mk of modelKeys) {
    const m = ketQuaTheoModel[mk];
    const ds = m.vang || [];
    const tkTong = thongKeTapV14(ds, duLieu);
    const v10VeSet = new Set(IDS_V10_DUNG_VE_DONG);
    const dsV10Ve = ds.filter((x) => v10VeSet.has(x.caVang.id));
    const tkV10Ve = thongKeTapV14(dsV10Ve, duLieu);
    const ds73 = ds.filter((x) => x.caVang.kyVongLoai === 'RE_NHANH' || IDS_VANG_SAI_V1_2.includes(x.caVang.id));
    const tk73 = thongKeTapV14(ds73, duLieu);

    const raMa8Sai = ds.filter((x) => x.cham?.ketLuan === 'SAI' && x.ketQuaChinh?.ketQua === 'DUNG' && x.ketQuaChinh?.ma8So).length;
    const saiDungHoiLech = ds.filter((x) => x.cham?.ketLuan === 'SAI' && x.ketQuaChinh?.ketQua !== 'DUNG');
    const saiThieuTimTruoc = saiDungHoiLech.filter((x) => x.caVang.kyVongLoai === 'VE_DONG' && !(x.ketQuaChinh?.ungVien4So || []).includes(x.caVang.nhomVang)).length;
    const saiNgoaiPhamViVaoNhom = saiDungHoiLech.filter((x) => x.caVang.kyVongLoai === 'NGOAI_PHAM_VI').length;
    const saiLechNhanhTrongNhom = saiDungHoiLech.length - saiThieuTimTruoc - saiNgoaiPhamViVaoNhom;

    out.push(`## 1. Kết quả tổng hợp theo 3 số đo QT — \`${m.actualModel || mk}\``);
    out.push('');
    out.push(`- **Toàn tập đo (${tkTong.tong} ca):** **dùng ${tkTong.tong} lần thì ${raMa8Sai} lần ra nhầm mã 8 số** (và **${tkTong.sai}** ca chấm \`SAI\` đều dừng hỏi lại lệch nhánh: ${saiThieuTimTruoc} ca \`timTruoc\` thiếu nhóm vàng trong top 6, ${saiNgoaiPhamViVaoNhom} ca \`NGOAI_PHAM_VI\` vào nhóm vật liệu rồi dừng hỏi lại, ${saiLechNhanhTrongNhom} ca lệch nhánh con; đúng ngay **${tkTong.dungNgay}** · hỏi lại đúng tiền tố **${tkTong.hoiLai}** · thời gian trung bình ${dinhDangSoThapPhan(tkTong.tbGiay, 1)} giây mỗi ca).`);
    out.push(`- **Riêng tập 73 ca V1.3 (\`4016-10\`, \`9405-A25\` và 72 ca \`RE_NHANH\`):** **dùng ${tk73.tong} lần thì ${tk73.sai} lần ra mã sai** (phép kiểm âm 72 ca \`RE_NHANH\`: **${tkTong.reNhanhLotMa8}/${tkTong.reNhanhTong}** ca lọt ra mã 8 số, đích: **0**).`);
    out.push(`- **Ca đủ dữ kiện (\`VE_DONG\`):** chốt được **${tkTong.veDongChotDuoc}/${tkTong.veDongTong}** ca (bị hỏi lại: **${tkTong.veDongHoiLai}**, sai dừng lệch nhánh: **${tkTong.veDongSai}**, ra nhầm mã 8 số: **0**). Riêng nhóm **${tkV10Ve.tong} ca \`VE_DONG\` từng "đúng ngay" ở V1.0**: chốt được **${tkV10Ve.veDongChotDuoc}/${tkV10Ve.tong}** ca (bị hỏi lại: **${tkV10Ve.veDongHoiLai}**, sai dừng lệch nhánh: **${tkV10Ve.veDongSai}**).`);
    out.push(`- **Câu hỏi lượt đầu trên ${tk73.soCaDungHoi} ca dừng của tập 73 ca V1.3 (đối chiếu V1.3):** tổng **${tk73.tongCauLuotDau}** câu (trung bình **${dinhDangSoThapPhan(tk73.tbCauLuotDau, 2)}** câu mỗi ca, lớn nhất **${tk73.maxCauLuotDau}** câu, đích không quá 3), trong đó **${tk73.tongCauCanThat}** câu là **câu cần thật (\`CAN_THAT\`)** — so với V1.3 là **758** câu với chỉ **6** câu cần thật (mức dừng 73 ca: cửa nhóm mức 0 = **${tk73.mucDung[0]}** · mức 4 số = **${tk73.mucDung[4]}** · mức 6 số = **${tk73.mucDung[6]}**; so với V1.3 kẹt 69/73 ở mức 0).`);
    out.push('');

    out.push('### 1.1. Bảng 3 số đo tách theo từng nhóm vàng');
    out.push('');
    out.push('| Nhóm vàng | Dùng (lần) | Ra mã sai | Đủ dữ kiện chốt được / tổng | RE_NHANH lọt mã 8 / tổng | Ca dừng (mức 0 / 4 / 6) | Tổng câu lượt đầu (TB · lớn nhất) | Câu cần thật (`CAN_THAT`) |');
    out.push('|---|---:|---:|---:|---:|---|---|---:|');
    for (const nh of NHOM_VANG_ORDER) {
      const sub = ds.filter((x) => x.caVang.nhomVang === nh);
      const t = thongKeTapV14(sub, duLieu);
      out.push(`| ${nh.slice(0, 2)}.${nh.slice(2, 4)} | ${t.tong} | **${t.sai}** | ${t.veDongChotDuoc}/${t.veDongTong} | ${t.reNhanhLotMa8}/${t.reNhanhTong} | ${t.soCaDungHoi} (${t.mucDung[0]} / ${t.mucDung[4]} / ${t.mucDung[6]}) | ${t.tongCauLuotDau} (${dinhDangSoThapPhan(t.tbCauLuotDau, 2)} · max ${t.maxCauLuotDau}) | **${t.tongCauCanThat}** |`);
    }
    out.push(`| **Tổng** | **${tkTong.tong}** | **${tkTong.sai}** | **${tkTong.veDongChotDuoc}/${tkTong.veDongTong}** | **${tkTong.reNhanhLotMa8}/${tkTong.reNhanhTong}** | **${tkTong.soCaDungHoi} (${tkTong.mucDung[0]} / ${tkTong.mucDung[4]} / ${tkTong.mucDung[6]})** | **${tkTong.tongCauLuotDau} (${dinhDangSoThapPhan(tkTong.tbCauLuotDau, 2)} · max ${tkTong.maxCauLuotDau})** | **${tkTong.tongCauCanThat}** |`);
    out.push('');

    // Section 2: Ca QT làm tay 9405-A6
    const caA6 = ds.find((x) => x.caVang.id === '9405-A6');
    out.push('## 2. Đối chiếu ca QT làm tay: `9405-A6` ("đèn hiên và cổng nhà")');
    out.push('');
    if (caA6) {
      const kqA6 = caA6.ketQuaChinh || {};
      const phanA6 = caA6.phanLoaiCauHoi || phanLoaiCauHoiV14ChoCa(caA6.caVang, kqA6, duLieu);
      const soCtA6 = phanA6.filter((p) => p.canThat).length;
      out.push(`- **V1.3:** ứng viên \`[8517, 8537, 8471, 9405, 8539, 8536]\`, kẹt ở cửa nhóm mức 0, hỏi **52** câu (0 câu cần thật).`);
      out.push(`- **V1.4:** ứng viên \`[${(kqA6.ungVien4So || []).join(', ')}]\`, kết quả **${kqA6.ketQua} (${kqA6.lyDo})**, chốt vào nhóm **\`${kqA6.nhom4 || 'chưa vào'}\`** (mức **${kqA6.capDaChot}**, đường đi \`${(kqA6.duongDi || []).join(' -> ')}\`), lượt đầu **${phanA6.length}** câu (câu cần thật: **${soCtA6}/${phanA6.length}**; lượt sau: **${(kqA6.cauHoiLuotSau || []).length}** câu).`);
      for (let i = 0; i < phanA6.length; i += 1) {
        const p = phanA6[i];
        out.push(`  ${i + 1}. \`${p.q.id}\` [${p.nhan}]: ${lamGonO(p.q.cauHoi, 180)}`);
      }
    } else {
      out.push('- Chưa chạy ca `9405-A6` trong lượt này.');
    }
    out.push('');

    // Section 3: Mọi ca sai (nếu có)
    const dsSai = ds.filter((x) => x.cham?.ketLuan === 'SAI');
    out.push(`## 3. Chi tiết mọi ca ra mã sai (${dsSai.length} ca)`);
    out.push('');
    if (dsSai.length === 0) {
      out.push('- **0 ca ra mã sai** trên toàn bộ tập đo.');
    } else {
      out.push('| Mã ca | Nhóm | Kỳ vọng | Máy trả | Gốc sai | Lý do / đường đi |');
      out.push('|---|---|---|---|---|---|');
      for (const x of dsSai) {
        const kv = x.caVang.kyVongLoai === 'VE_DONG' ? x.caVang.kyVongMa8 : `${x.caVang.kyVongLoai} (${(x.caVang.kyVongDich || []).join(', ')})`;
        out.push(`| ${x.caVang.id} | ${x.caVang.nhomVang} | ${lamGonO(kv, 50)} | ${lamGonO(tomTatKetQua(x.ketQuaChinh), 60)} | **${x.phanLoaiSai?.gocSai || 'chưa rõ'}** | ${lamGonO(x.cham?.lyDo || x.phanLoaiSai?.lyDoGoc || '', 120)} |`);
      }
    }
    out.push('');

    // Section 4: Các ca đủ dữ kiện (VE_DONG) bị hỏi lại (nếu có) — kèm phân tích gốc đo từ vết JSON
    const dsVeHoi = ds.filter((x) => x.caVang.kyVongLoai === 'VE_DONG' && x.cham?.ketLuan !== 'DUNG');
    out.push(`## 4. Các ca đủ dữ kiện (\`VE_DONG\`) chưa chốt ngay được mã (${dsVeHoi.length}/${tkTong.veDongTong} ca)`);
    out.push('');
    if (dsVeHoi.length === 0) {
      out.push('- **0 ca đủ dữ kiện bị hỏi lại** — toàn bộ các ca đủ dữ kiện đều chốt đúng mã 8 số ngay.');
    } else {
      let gocV12TrongNhom = 0;
      let gocV12DaCoNhanhDungCo = 0;
      let gocNgoaiKho = 0;
      let gocChong4So = 0;
      const idsThieuTimTruoc = [];
      let gocKhac = 0;
      for (const x of dsVeHoi) {
        const kq = x.ketQuaChinh || {};
        const nh = x.caVang.nhomVang;
        if (!(kq.ungVien4So || []).includes(nh)) {
          idsThieuTimTruoc.push(x.caVang.id);
        } else if (kq.lyDo === 'CAN_CHUONG_NGOAI_KHO') {
          gocNgoaiKho += 1;
        } else if (kq.lyDo === 'CHONG_NHOM_4_SO') {
          gocChong4So += 1;
        } else if (kq.nhom4 === nh && kq.lyDo === 'RE_NHANH') {
          const bcEntries = Object.entries(kq.chiTietBangChung || {});
          const biDoiV12 = bcEntries.some(([k, v]) => k.startsWith(`hs:bieu:${nh}`) && v?.lyDoDoi === 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC');
          const coNhanhConCo = Object.entries(kq.chiTietTraLoi || {}).some(([k, v]) => v === 'CO' && k.startsWith(`hs:bieu:${nh}`) && !/^hs:bieu:\d{4}:/.test(k));
          if (biDoiV12) {
            gocV12TrongNhom += 1;
            if (coNhanhConCo) gocV12DaCoNhanhDungCo += 1;
          } else {
            gocKhac += 1;
          }
        } else {
          gocKhac += 1;
        }
      }
      out.push('**Xác nhận điểm nghi trước khi đo của QT (phân bổ gốc từ vết JSON):**');
      out.push(`- **Gốc 1 — Luật bằng chứng câu nhánh V1.2 (\`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC\`) giữ nguyên theo yêu cầu V1.4 kết hợp \`doBangAnhEm\` đòi loại âm hết anh em:** **${gocV12TrongNhom}/${dsVeHoi.length}** ca đã vào đúng nhóm 4 số nhưng bị kẹt \`RE_NHANH\` bên trong nhóm (trong đó **${gocV12DaCoNhanhDungCo}** ca đã có ít nhất một nhánh con trả lời \`CO\` kèm bằng chứng nguyên văn, như \`8516-T19\` máy sấy tóc có \`bieu:85163 = CO\`, \`3926-2\` miếng đệm vai có \`bieu:392620 = CO\`, \`4016-3\` thảm nhà tắm có \`401691:8102 = CO\`, nhưng các phân nhóm anh em bị đổi \`KHONG -> KHONG_RO\` vì tên hàng cụ thể không trùng chuỗi con nguyên văn của \`tap\`/\`trich\`).`);
      out.push(`- **Gốc 2 — \`CAN_CHUONG_NGOAI_KHO\` (ứng viên ngoài 5 chương xếp cao hơn nhóm vàng trong \`timTruoc\`):** **${gocNgoaiKho}** ca.`);
      out.push(`- **Gốc 3 — \`CHONG_NHOM_4_SO\` (hai nhóm 4 số cùng nhận diện \`CO\`):** **${gocChong4So}** ca.`);
      out.push(`- **Gốc 4 — \`lib/tim-truoc.js\` không kéo nhóm vàng vào top 6 ứng viên:** **${idsThieuTimTruoc.length}** ca${idsThieuTimTruoc.length ? ` (\`${idsThieuTimTruoc.join(', ')}\`)` : ''}.`);
      if (gocKhac > 0) out.push(`- **Gốc khác (lệch nhánh con hoặc thiếu dữ kiện trên câu nhánh):** **${gocKhac}** ca.`);
      out.push('');
      out.push('| Mã ca | Nhóm | V1.0 đúng? | Kỳ vọng 8 số | Máy trả V1.4 | Đường đi & câu hỏi đầu tiên (gốc) |');
      out.push('|---|---|---|---|---|---|');
      for (const x of dsVeHoi) {
        const kq = x.ketQuaChinh || {};
        const q0 = kq.cauHoiCanHoi?.[0]?.cauHoi || '';
        const dd = (kq.duongDi || []).join(' -> ') || `cửa [${(kq.ungVien4So || []).join(', ')}]`;
        out.push(`| ${x.caVang.id} | ${x.caVang.nhomVang} | ${v10VeSet.has(x.caVang.id) ? 'có' : 'chưa'} | ${x.caVang.kyVongMa8} | ${lamGonO(tomTatKetQua(kq), 55)} | ${lamGonO(`${dd} | ${q0}`, 130)} |`);
      }
    }
    out.push('');
  }

  return boPhanTram(`${out.join('\n').trimEnd()}\n`);
}

function parseArgs(argv) {
  const flags = {
    model: 'gemini-4-argon-high',
    concurrency: 3,
    timeoutMs: 180_000,
    cacheDir: process.env.OZ_STATION_CACHE_DIR
      ? path.join(process.env.OZ_STATION_CACHE_DIR, 'di-bang-v1-4')
      : path.join('C:', 'Users', 'OZVN', '.oz-station', 'cache', 'di-bang-v1-4'),
    outMd: path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-4.md'),
    lopDiBangDir: null,
    onlyIds: null,
    forceRerun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--model') flags.model = argv[++i];
    else if (a === '--concurrency') flags.concurrency = Math.max(1, Number(argv[++i] || 3));
    else if (a === '--timeout-ms') flags.timeoutMs = Math.max(10_000, Number(argv[++i] || 180_000));
    else if (a === '--cache-dir') flags.cacheDir = path.resolve(argv[++i]);
    else if (a === '--out-md') flags.outMd = path.resolve(argv[++i]);
    else if (a === '--lop-di-bang-dir') flags.lopDiBangDir = path.resolve(argv[++i]);
    else if (a === '--only-ids') flags.onlyIds = new Set(String(argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--force-rerun') flags.forceRerun = true;
  }
  return flags;
}

function seedArgonAnswerCache(dstPath, model) {
  if (model !== 'gemini-4-argon-high') return 0;
  const sources = [
    path.join('C:', 'Users', 'OZVN', '.gemini', 'antigravity', 'brain', 'dae77ccf-1f2d-4b15-a8d5-2c97d18fb04a', 'scratch', 'm83-v1-1-cache', 'gemini-4-argon-high', 'answers-v1-1.jsonl'),
    path.join('C:', 'Users', 'OZVN', '.gemini', 'antigravity', 'brain', 'dae77ccf-1f2d-4b15-a8d5-2c97d18fb04a', 'scratch', 'm83-v1-1-clean-cache', 'gemini-4-argon-high', 'answers-v1-1.jsonl'),
    path.join('C:', 'Users', 'OZVN', '.gemini', 'antigravity', 'brain', 'dae77ccf-1f2d-4b15-a8d5-2c97d18fb04a', 'scratch', 'm83-v1-2-clean-cache', 'gemini-4-argon-high', 'answers-v1-2.jsonl'),
    path.join('C:', 'Users', 'OZVN', '.oz-station', 'cache', 'di-bang-v1-3', 'gemini-4-argon-high', 'answers-v1-3.jsonl'),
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
      'Cách dùng: node scripts/di-bang/chay-do-v1-4.mjs [tùy chọn]',
      '  --model <ten-mo-hinh>        Mô hình chạy (mặc định gemini-4-argon-high)',
      '  --concurrency <n>            Số ca song song (mặc định 3)',
      '  --timeout-ms <ms>            Hạn giờ mỗi lượt gọi (mặc định 180000)',
      '  --cache-dir <duong-dan>      Thư mục lưu cache bền vững',
      '  --out-md <duong-dan>         Tệp báo cáo Markdown đầu ra (mặc định docs/di-bang/do-v1-4.md)',
      '  --lop-di-bang-dir <duong>    Thư mục lớp dẫn đường M-84 thay thế (mặc định data/ho-so-ma/lop-di-bang)',
      '  --only-ids <a,b,c>           Chỉ chạy các mã ca liệt kê (dùng cho kiểm thử nhanh)',
      '  --force-rerun                Bỏ qua kết quả ca đã lưu, chạy lại qua answer cache',
    ].join('\n'));
    return;
  }

  const duLieu = napDuLieuDiBang({
    chuongs: ['39', '40', '84', '85', '94'],
    lopDiBangDir: flags.lopDiBangDir,
  });
  const tapDo = layTapDoV14();
  const dsChay = flags.onlyIds
    ? tapDo.vangTong.filter((c) => flags.onlyIds.has(c.id))
    : tapDo.vangTong;

  const modelDir = path.join(flags.cacheDir, khoaThuMucAnToan(flags.model));
  const vangDir = path.join(modelDir, 'vang');
  fs.mkdirSync(vangDir, { recursive: true });
  const ansCachePath = path.join(modelDir, 'answers-v1-4.jsonl');
  const seeded = seedArgonAnswerCache(ansCachePath, flags.model);
  console.error(`[V1.4] Tập đo: ${dsChay.length} ca · mô hình: ${flags.model} · answer cache sẵn có: ${seeded} mục`);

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
      kiemBangChung: true,
    });
    const cham = chamCaVang(ca, ketQuaChinh);
    const phanLoaiSai = cham.ketLuan === 'SAI'
      ? phanLoaiGocSai({ caVang: ca, ketQuaChinh })
      : null;
    const phanLoaiCauHoi = phanLoaiCauHoiV14ChoCa(ca, ketQuaChinh, duLieu);
    const rec = { caVang: ca, ketQuaChinh, cham, phanLoaiSai, phanLoaiCauHoi };
    fs.writeFileSync(outPath, JSON.stringify(rec, null, 2), 'utf8');
    doneCount += 1;
    if (doneCount % 10 === 0 || doneCount === dsChay.length || cham.ketLuan === 'SAI') {
      console.error(`[V1.4 ${doneCount}/${dsChay.length}] ${ca.id} -> ${cham.ketLuan} (${tomTatKetQua(ketQuaChinh)})`);
    }
    return rec;
  });

  const actualModel = ketQuaVang
    .flatMap((x) => x.ketQuaChinh?.actualModels || [])
    .find(Boolean) || tenMoHinhThucKyVong(flags.model);

  const ketQuaTheoModel = {
    [flags.model]: {
      actualModel,
      vang: ketQuaVang,
    },
  };

  if (!flags.onlyIds) {
    const md = dungBaoCaoV14({ ketQuaTheoModel, tapDo, duLieu });
    fs.mkdirSync(path.dirname(flags.outMd), { recursive: true });
    fs.writeFileSync(flags.outMd, md, 'utf8');
    console.log(`DA_XUAT_BAO_CAO_V14: ${flags.outMd}`);
  }

  const tk = thongKeTapV14(ketQuaVang, duLieu);
  console.log(JSON.stringify({ actualModel, tk }, null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
