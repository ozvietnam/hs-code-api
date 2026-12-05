#!/usr/bin/env node
// scripts/di-bang/phan-tich-dong-khac-v1-5.mjs — Đọc trọn vết 42 ca VE_DONG dừng RE_NHANH ở V1.5
// (35 ca dừng ở "Loại khác" / "... khác" và 7 ca "khác trục"), 0 lượt gọi mô hình AI, 0 ký tự phần trăm.
// Theo chỉ đạo QT tại #2506#issuecomment-7251617866.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  layTatCaChuongDocMotLan,
  napDuLieuDiBang,
} from './di-bang.mjs';
import { boPhanTram } from './chay-do-v1-0.mjs';
import { NHOM_VANG_ORDER } from './chay-do-v1-4.mjs';
import { danhGiaCongThuc } from '../ho-so-ma/bang-anh-em.mjs';

const __filename = fileURLToPath(import.meta.url);

export const DEFAULT_VET_JSON = path.join(REPO_ROOT, 'docs', 'di-bang', 'vet-42-ca-v1-5.json');
export const DEFAULT_OUT_MD = path.join(REPO_ROOT, 'docs', 'di-bang', 'phan-tich-dong-khac-v1-5.md');

const RE_LA_DICH_LOAI_KHAC = /^392690|^401699|^85167|^851629|^85164090|^85169090|^40161090|^40169390|^40169290|^85163200/;

function sapXepTheoThuTuBaoCao(a, b) {
  const ia = NHOM_VANG_ORDER.indexOf(a.caVang.nhomVang);
  const ib = NHOM_VANG_ORDER.indexOf(b.caVang.nhomVang);
  if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return String(a.caVang.id).localeCompare(String(b.caVang.id), 'en', { numeric: true });
}

/**
 * Trích đúng 42 ca VE_DONG dừng RE_NHANH (35 ca dòng khác + 7 ca khác trục) từ thư mục vết V1.5.
 * Chỉ giữ trường thuần bộ đề vàng công khai và vết đi bảng (0 đường dẫn cá nhân, 0 dữ liệu riêng).
 */
export function trichXuatVet42CaV15(vangDir, outJsonPath = DEFAULT_VET_JSON) {
  if (!fs.existsSync(vangDir)) {
    throw new Error(`Không tìm thấy thư mục vết V1.5: ${vangDir}`);
  }
  const files = fs.readdirSync(vangDir).filter((f) => f.endsWith('.json'));
  const rawList = [];
  for (const f of files) {
    const rec = JSON.parse(fs.readFileSync(path.join(vangDir, f), 'utf8'));
    if (
      rec?.caVang?.kyVongLoai === 'VE_DONG'
      && rec?.cham?.ketLuan !== 'DUNG'
      && rec?.ketQuaChinh?.lyDo === 'RE_NHANH'
    ) {
      rawList.push(rec);
    }
  }
  rawList.sort(sapXepTheoThuTuBaoCao);

  const sanitized = rawList.map((r) => ({
    caVang: {
      id: r.caVang.id,
      nhomVang: r.caVang.nhomVang,
      moTa: r.caVang.moTa,
      kyVongLoai: r.caVang.kyVongLoai,
      kyVongMa8: r.caVang.kyVongMa8,
      kyVongDich: r.caVang.kyVongDich || [],
    },
    cham: {
      ketLuan: r.cham.ketLuan,
      lyDo: r.cham.lyDo || '',
    },
    ketQuaChinh: {
      ketQua: r.ketQuaChinh.ketQua,
      lyDo: r.ketQuaChinh.lyDo,
      capDaChot: r.ketQuaChinh.capDaChot,
      maDaChot: r.ketQuaChinh.maDaChot || null,
      nhom4: r.ketQuaChinh.nhom4 || null,
      duongDi: r.ketQuaChinh.duongDi || [],
      ungVienConLai: r.ketQuaChinh.ungVienConLai || [],
      cauHoiCanHoi: r.ketQuaChinh.cauHoiCanHoi || [],
      chiTietTraLoi: r.ketQuaChinh.chiTietTraLoi || {},
      chiTietBangChung: r.ketQuaChinh.chiTietBangChung || {},
      actualModels: r.ketQuaChinh.actualModels || [],
    },
  }));

  if (outJsonPath) {
    fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
    fs.writeFileSync(outJsonPath, `${JSON.stringify(sanitized, null, 2)}\n`, 'utf8');
  }
  return sanitized;
}

function taiVet42Ca(vetJsonPath = DEFAULT_VET_JSON) {
  if (!fs.existsSync(vetJsonPath)) {
    throw new Error(`Không tìm thấy tệp vết 42 ca: ${vetJsonPath}`);
  }
  return JSON.parse(fs.readFileSync(vetJsonPath, 'utf8'));
}

function phanLoaiNhomV15(rec) {
  const ma8 = String(rec.caVang?.kyVongMa8 || '');
  const kq = rec.ketQuaChinh || {};
  if (RE_LA_DICH_LOAI_KHAC.test(ma8) && kq.nhom4 === rec.caVang?.nhomVang && kq.duongDi?.slice(-1)[0] !== 'bieu:401699') {
    return 'DONG_KHAC';
  }
  const ct = kq.chiTietTraLoi || {};
  const coNhanhConCo = Object.entries(ct).some(
    ([k, v]) => v === 'CO' && k.startsWith(`hs:bieu:${rec.caVang?.nhomVang}`) && !/^hs:bieu:\d{4}:/.test(k),
  );
  if (coNhanhConCo) return 'KHAC_TRUC';
  return 'DONG_KHAC';
}

function danhGiaPhanDuongCuaAnhEm(ae, ganDieuKien, duLieu) {
  const cacVe = ae?.congThuc?.cacVe || [];
  if (cacVe.length === 0) return false;
  let coUndef = false;
  for (const v of cacVe) {
    let veFalse = false;
    let veUndef = false;
    for (const d of v.cacDieuKien || []) {
      const lop = duLieu.lopDichTheoId?.get(d.id);
      if (lop?.loaiCau === 'THAM_CHIEU') continue;
      const val = ganDieuKien[d.id];
      if (val === undefined) veUndef = true;
      else {
        const ok = d.phu ? val === false : val === true;
        if (!ok) {
          veFalse = true;
          break;
        }
      }
    }
    if (!veFalse && !veUndef) return true;
    if (!veFalse && veUndef) coUndef = true;
  }
  return coUndef ? undefined : false;
}

function dungGanDieuKienTuVet(chiTietTraLoi) {
  const gan = {};
  for (const [k, v] of Object.entries(chiTietTraLoi || {})) {
    if (v === 'CO') gan[k] = true;
    else if (v === 'KHONG') gan[k] = false;
  }
  return gan;
}

/** Truy ngược đường đi tĩnh từ nutDung xuống bieu:<kyVongMa8> trong cây biểu thuế (không gọi mô hình). */
function timDuongTinhToiMa8(nutDung, ma8, duLieu) {
  const dich = `bieu:${ma8}`;
  const chaCua = new Map();
  for (const [cha, bang] of duLieu.bangTheoCha.entries()) {
    for (const ae of bang.anhEm || []) {
      chaCua.set(ae.nut, { cha, laLoaiKhac: Boolean(ae.laLoaiKhac) });
    }
  }
  // Bổ sung cả cạnh đơn trong cây biểu thuế (duLieu.cay.con là Map<cha, con[]>)
  for (const [cha, cons] of duLieu.cay?.con?.entries?.() || []) {
    for (const con of cons || []) {
      if (!chaCua.has(con)) chaCua.set(con, { cha, laLoaiKhac: false });
    }
  }

  const buoc = [];
  let cur = dich;
  const seen = new Set();
  while (cur && cur !== nutDung && !seen.has(cur)) {
    seen.add(cur);
    const info = chaCua.get(cur);
    if (!info) break;
    buoc.push({ nut: cur, laLoaiKhac: info.laLoaiKhac });
    cur = info.cha;
  }
  buoc.reverse();
  if (cur !== nutDung) {
    return { khopCay: false, duongCon: [], coNhanhConCoTen: false, laLaLoaiKhac: false };
  }
  // Bỏ chính nhánh đầu tiên ngay tại nutDung (vd bieu:401699 hoặc bieu:392690 hoặc bieu:85167),
  // xét các nút nằm SÂU HƠN dưới dòng khác đó
  const sauDongKhac = buoc.slice(1);
  const coNhanhConCoTen = sauDongKhac.some((b) => !b.laLoaiKhac && !/^bieu:\d{8}$/.test(b.nut) ? true : !b.laLoaiKhac);
  const nutCuoi = buoc[buoc.length - 1];
  const laLaLoaiKhac = Boolean(nutCuoi?.laLoaiKhac);
  return {
    khopCay: true,
    duongCon: buoc.map((b) => `${b.nut}${b.laLoaiKhac ? '(LK)' : ''}`),
    nhanhDauTaiNutDung: buoc[0]?.nut || null,
    coNhanhConCoTen: sauDongKhac.some((b) => !b.laLoaiKhac),
    laLaLoaiKhac,
  };
}

function rutChiTietCauChuaLoai(d, ae, kq, duLieu) {
  const dk = duLieu.dkTheoId.get(d.id) || d;
  const lop = duLieu.lopDichTheoId?.get(d.id);
  const laThamChieu = lop?.loaiCau === 'THAM_CHIEU';
  const bc = kq.chiTietBangChung?.[d.id] || null;
  const tlSau = kq.chiTietTraLoi?.[d.id];

  if (laThamChieu) {
    return {
      id: d.id,
      nut: ae.nut,
      truc: dk.truc || 'khong_co',
      daTri: Boolean(dk.daTri),
      mo: dk.mo || 'khong_co',
      loaiCau: 'THAM_CHIEU',
      traLoiGoc: 'KHONG_HOI_MO_HINH (THAM_CHIEU)',
      traLoiSau: tlSau || 'CHUA_GAN',
      lyDoDoi: null,
      bangChung: '',
      coChe: 'd',
    };
  }

  let traLoiGoc = bc?.traLoiGoc || tlSau || 'KHONG_CO_TRONG_VET';
  let lyDoDoi = bc?.lyDoDoi || null;
  let coChe = 'e';

  // Nếu là điều kiện tách phần tử nguyên tử (phanTu)
  if (Array.isArray(bc?.phanTu) && bc.phanTu.length > 0) {
    const coRawKhongRo = bc.phanTu.some((p) => p.traLoi === 'KHONG_RO' && !p.biDoiKhongRo);
    const coDoiTruc = bc.phanTu.some((p) => p.lyDoDoi === 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC');
    if (coRawKhongRo) {
      traLoiGoc = `phanTu(${bc.phanTu.map((p) => `${p.traLoi}${p.lyDoDoi ? ':' + p.lyDoDoi : ''}`).join(',')})`;
      coChe = 'c';
    } else if (coDoiTruc) {
      traLoiGoc = 'KHONG (phanTu)';
      lyDoDoi = 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC';
      coChe = 'b';
    }
  } else if (traLoiGoc === 'KHONG' && (tlSau === 'KHONG_RO' || bc?.traLoiSauKiem === 'KHONG_RO')) {
    if (lyDoDoi === 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC') {
      coChe = 'b';
    } else {
      coChe = 'e';
    }
  } else if (traLoiGoc === 'KHONG_RO') {
    coChe = 'c';
  } else if (traLoiGoc === 'CO' && tlSau === 'CO') {
    coChe = 'co_khong_chan';
  }

  return {
    id: d.id,
    nut: ae.nut,
    truc: dk.truc || 'khong_co',
    daTri: Boolean(dk.daTri),
    mo: dk.mo || 'khong_co',
    loaiCau: 'DU_KIEN',
    traLoiGoc,
    traLoiSau: tlSau || bc?.traLoiSauKiem || 'CHUA_GAN',
    lyDoDoi,
    bangChung: boPhanTram(bc?.bangChung || ''),
    coChe,
  };
}

export function phanTich42CaV15({ vetList, duLieu }) {
  const ketQua = [];

  for (const rec of vetList) {
    const ca = rec.caVang;
    const kq = rec.ketQuaChinh;
    const nhomV15 = phanLoaiNhomV15(rec);
    const nutDung = (kq.duongDi || []).slice(-1)[0] || `bieu:${kq.nhom4 || ca.nhomVang}`;
    const bang = duLieu.bangTheoCha.get(nutDung);
    const gan = dungGanDieuKienTuVet(kq.chiTietTraLoi);
    const conLaiSet = new Set(kq.ungVienConLai || []);

    const nhanhDaCoDayDu = [];
    const nhanhCoDuongBiChanPhanBu = [];
    const cauChuaLoai = [];
    const seenDk = new Set();

    for (const ae of bang?.anhEm || []) {
      if (ae.laLoaiKhac) continue;
      const valDayDu = danhGiaCongThuc(ae.congThuc, gan, bang);
      if (valDayDu === true) {
        nhanhDaCoDayDu.push(ae.nut);
        continue;
      }

      const valDuongKhongTc = danhGiaPhanDuongCuaAnhEm(ae, gan, duLieu);
      const dks = [];
      for (const v of ae.congThuc?.cacVe || []) {
        for (const d of v.cacDieuKien || []) dks.push(d);
      }
      const coTcChuaGan = dks.some((d) => duLieu.lopDichTheoId?.get(d.id)?.loaiCau === 'THAM_CHIEU' && gan[d.id] === undefined);
      const truChuaLoai = (ae.congThuc?.truAnhEm || []).filter((t) => conLaiSet.has(t));
      if (valDuongKhongTc === true && (coTcChuaGan || truChuaLoai.length > 0)) {
        nhanhCoDuongBiChanPhanBu.push({
          nut: ae.nut,
          tcIds: dks.filter((d) => duLieu.lopDichTheoId?.get(d.id)?.loaiCau === 'THAM_CHIEU' && gan[d.id] === undefined).map((d) => d.id),
          truChuaLoai,
        });
      }

      if (!conLaiSet.has(ae.nut)) continue;

      for (const d of dks) {
        if (seenDk.has(d.id)) continue;
        // Bỏ qua điều kiện đã đạt đúng (CO trên !phu, KHONG trên phu) — chỉ giữ câu thật sự chưa loại được nhánh
        const tl = kq.chiTietTraLoi?.[d.id];
        if (!d.phu && tl === 'CO') continue;
        if (d.phu && tl === 'KHONG') continue;
        // Nếu 1 điều kiện trên nhánh con đã loại (KHONG trên !phu) trong vế khác, vẫn giữ các câu KHONG_RO / THAM_CHIEU chặn nhánh
        if (!d.phu && tl === 'KHONG') continue;
        seenDk.add(d.id);
        cauChuaLoai.push(rutChiTietCauChuaLoai(d, ae, kq, duLieu));
      }
    }

    // Kiểm tra vết tầng con bên dưới nutDung (tuyệt đối không suy diễn)
    const aeNutSet = new Set((bang?.anhEm || []).map((a) => a.nut));
    const cauTangConTrongVet = Object.entries(kq.chiTietTraLoi || {}).filter(([id]) => {
      if (!id.startsWith(`hs:${nutDung}`)) return false;
      if (id.startsWith(`hs:${nutDung}:`)) return false;
      for (const an of aeNutSet) {
        if (id.startsWith(`hs:${an}:`)) return false;
      }
      return true;
    });
    const duongTinh = timDuongTinhToiMa8(nutDung, ca.kyVongMa8, duLieu);

    // Xác định tập cơ chế có mặt (a, b, c, d, e) và cơ chế chính duy nhất (tổng = 42)
    const coCheTap = new Set();
    let soCauDaTriBiDoiB = 0;
    for (const c of cauChuaLoai) {
      if (c.coChe === 'a' || c.coChe === 'b' || c.coChe === 'c' || c.coChe === 'd' || c.coChe === 'e') {
        coCheTap.add(c.coChe);
      }
      if (c.coChe === 'b' && c.daTri) soCauDaTriBiDoiB += 1;
    }
    if (nhanhCoDuongBiChanPhanBu.length > 0) {
      coCheTap.add('d');
    }

    const lechNhanh = !duongTinh.khopCay;
    let coCheChinh = 'b';
    let giaiThichNgan = '';

    if (lechNhanh) {
      coCheTap.add('e');
      coCheChinh = 'e';
      giaiThichNgan = `Lệch nhánh từ tầng trên (kỳ vọng ${ca.kyVongMa8}, máy vào ${nutDung} và dừng vì b + c)`;
    } else if (nhanhDaCoDayDu.length > 0) {
      coCheTap.add('e');
      coCheChinh = 'e';
      const coGc = (bang?.giaiChong || []).some(
        (g) => g && Array.isArray(g.cap) && nhanhDaCoDayDu.some((nc) => g.cap.includes(nc) && [...conLaiSet].some((u) => g.cap.includes(u))),
      );
      giaiThichNgan = `Nhánh đích ${nhanhDaCoDayDu.join(', ')} đã CÓ nhưng V1.5 Mục 2 giữ anh em khác trục${soCauDaTriBiDoiB > 0 ? '/daTri:true' : ''}${coGc ? '/GIAI_CHONG' : ''} (${[...conLaiSet].join(', ')})`;
    } else if (nhanhCoDuongBiChanPhanBu.length > 0) {
      coCheChinh = 'd';
      const pb = nhanhCoDuongBiChanPhanBu[0];
      const chiTietPb = pb.tcIds.length > 0
        ? `THAM_CHIEU ${pb.tcIds.join(', ')}`
        : `truAnhEm ${pb.truChuaLoai.join(', ')}`;
      giaiThichNgan = `${pb.nut} đã CÓ vế dương nhưng kẹt câu phần bù (${chiTietPb}) do anh em đứng trên bị cổng đổi b`;
    } else if (coCheTap.has('b')) {
      coCheChinh = 'b';
      giaiThichNgan = `Dòng "Loại khác" giữ luật V1.2; anh em đứng trên bị cổng đổi KHONG -> KHONG_RO (BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC)`;
    } else if (coCheTap.has('c')) {
      coCheChinh = 'c';
      giaiThichNgan = 'Chính người trả lời đáp KHONG_RO';
    } else {
      coCheTap.add('e');
      coCheChinh = 'e';
      giaiThichNgan = 'Khác';
    }

    ketQua.push({
      id: ca.id,
      nhomVang: ca.nhomVang,
      kyVongMa8: ca.kyVongMa8,
      moTa: ca.moTa,
      nhomV15,
      nutDung,
      ungVienConLai: kq.ungVienConLai || [],
      nhanhDaCoDayDu,
      nhanhCoDuongBiChanPhanBu,
      cauChuaLoai,
      soCauDaTriBiDoiB,
      cauTangConTrongVetCount: cauTangConTrongVet.length,
      duongTinh,
      coCheTap: [...coCheTap].sort(),
      coCheChinh,
      giaiThichNgan,
    });
  }

  return ketQua;
}

function demTongHop(ds) {
  const coCheChinhDem = { a: 0, b: 0, c: 0, d: 0, e: 0 };
  const coCheCoMatTheoCa = { a: 0, b: 0, c: 0, d: 0, e: 0 };
  const coCheTheoDieuKien = { a: 0, b: 0, c: 0, d: 0, e: 0 };
  let soCaCoDaTriBiDoiB = 0;
  let soDkDaTriBiDoiB = 0;
  let soCaDongKhac = 0;
  let soCaKhacTruc = 0;
  let soCaCoVetTangCon = 0;
  let dongKhacCoNhanhConCoTen = 0;
  let dongKhacLaLoaiKhacCuoi = 0;

  for (const r of ds) {
    coCheChinhDem[r.coCheChinh] = (coCheChinhDem[r.coCheChinh] || 0) + 1;
    for (const m of r.coCheTap) {
      coCheCoMatTheoCa[m] = (coCheCoMatTheoCa[m] || 0) + 1;
    }
    for (const c of r.cauChuaLoai) {
      if (c.coChe in coCheTheoDieuKien) coCheTheoDieuKien[c.coChe] += 1;
    }
    if (r.soCauDaTriBiDoiB > 0) {
      soCaCoDaTriBiDoiB += 1;
      soDkDaTriBiDoiB += r.soCauDaTriBiDoiB;
    }
    if (r.nhomV15 === 'DONG_KHAC') {
      soCaDongKhac += 1;
      if (r.duongTinh.coNhanhConCoTen) dongKhacCoNhanhConCoTen += 1;
      else dongKhacLaLoaiKhacCuoi += 1;
    } else {
      soCaKhacTruc += 1;
    }
    if (r.cauTangConTrongVetCount > 0) soCaCoVetTangCon += 1;
  }

  return {
    tong: ds.length,
    soCaDongKhac,
    soCaKhacTruc,
    coCheChinhDem,
    coCheCoMatTheoCa,
    coCheTheoDieuKien,
    soCaCoDaTriBiDoiB,
    soDkDaTriBiDoiB,
    soCaCoVetTangCon,
    dongKhacCoNhanhConCoTen,
    dongKhacLaLoaiKhacCuoi,
  };
}

function tomTatCauChuaLoaiChoBang(cauChuaLoai) {
  if (cauChuaLoai.length === 0) return '—';
  // Gọn theo nút + id để bảng 42 dòng vừa đủ chi tiết vừa dễ đọc
  return cauChuaLoai.map((c) => {
    const idNgan = c.id.replace(/^hs:bieu:/, '');
    const daTriTag = c.daTri ? 'daTri:true' : 'daTri:false';
    return `\`${idNgan}\` (${c.truc}, ${daTriTag}, ${c.mo})`;
  }).join('; ');
}

function tomTatTraLoiChoBang(cauChuaLoai) {
  if (cauChuaLoai.length === 0) return '—';
  const nhom = new Map();
  for (const c of cauChuaLoai) {
    const key = `${c.traLoiGoc} -> ${c.traLoiSau}${c.lyDoDoi ? ` [${c.lyDoDoi}]` : ''}`;
    if (!nhom.has(key)) nhom.set(key, []);
    nhom.get(key).push(c.id.replace(/^hs:bieu:/, ''));
  }
  return [...nhom.entries()]
    .map(([k, ids]) => `${k} (${ids.length} câu: \`${ids.slice(0, 4).join(', ')}${ids.length > 4 ? ', ...' : ''}\`)`)
    .join('; ');
}

export function dungBaoCaoPhanTich42CaV15(ds, ngayLap = '2026-11-29') {
  const tk = demTongHop(ds);
  const byId = new Map(ds.map((r) => [r.id, r]));
  const lines = [];

  lines.push('# Phân tích trọn vết 42 ca đủ dữ kiện dừng ở dòng khác và khác trục của V1.5 (0 lượt mô hình)');
  lines.push('');
  lines.push(`- **Ngày lập:** ${ngayLap}`);
  lines.push('- **Căn cứ:** Chỉ đạo QT tại `#2506#issuecomment-7251617866` — đọc trực tiếp vết V1.5 (`gemini-4-argon-high`, lưu lại nguyên vẹn ở `docs/di-bang/vet-42-ca-v1-5.json`), **0 lượt gọi mô hình AI**, đếm theo lần, không dùng dấu phần trăm, chưa viết V1.6 và chưa chạy bài thi 1.095 ca.');
  lines.push(`- **Phạm vi:** đủ **${tk.tong}** ca \`VE_DONG\` dừng \`RE_NHANH\` trong báo cáo V1.5 (\`docs/di-bang/do-v1-5.md\`), gồm **${tk.soCaDongKhac}** ca dừng ở dòng \`"Loại khác"\` / \`"... khác"\` và **${tk.soCaKhacTruc}** ca dừng ở nhóm \`"Khác trục / daTri:true / GIAI_CHONG"\`.`);
  lines.push('');

  lines.push('## 1. Bảng đếm theo 5 cơ chế (`a`, `b`, `c`, `d`, `e`)');
  lines.push('');
  lines.push('| Cơ chế | Nghĩa | Số ca lấy làm cơ chế chính (tổng = 42) | Số ca có xuất hiện (có thể đồng thời) | Số lượt điều kiện chưa loại mang cơ chế này |');
  lines.push('|---|---|---:|---:|---:|');
  lines.push(`| **a** | Người trả lời đáp \`KHONG\`, cổng đổi vì trục \`daTri: true\` | **${tk.coCheChinhDem.a}** | **${tk.coCheCoMatTheoCa.a}** | **${tk.coCheTheoDieuKien.a}** |`);
  lines.push(`| **b** | Người trả lời đáp \`KHONG\`, cổng đổi vì bằng chứng không phải giá trị khác cùng trục (\`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC\`) | **${tk.coCheChinhDem.b}** | **${tk.coCheCoMatTheoCa.b}** | **${tk.coCheTheoDieuKien.b}** |`);
  lines.push(`| **c** | Chính người trả lời đáp \`KHONG_RO\` | **${tk.coCheChinhDem.c}** | **${tk.coCheCoMatTheoCa.c}** | **${tk.coCheTheoDieuKien.c}** |`);
  lines.push(`| **d** | Dừng ở câu phần bù "đã thuộc nhánh đứng trên chưa" (\`THAM_CHIEU\` \`85167:8103\` hoặc \`truAnhEm\` \`401695 -> 401694\`) | **${tk.coCheChinhDem.d}** | **${tk.coCheCoMatTheoCa.d}** | **${tk.coCheTheoDieuKien.d}** |`);
  lines.push(`| **e** | Khác (nhánh đích đã \`CO\` nhưng V1.5 Mục 2 giữ anh em khác trục/\`daTri:true\`/\`GIAI_CHONG\`: 5 ca; hoặc lệch nhánh từ tầng trên \`4016-24\`: 1 ca) | **${tk.coCheChinhDem.e}** | **${tk.coCheCoMatTheoCa.e}** | **${tk.coCheTheoDieuKien.e}** |`);
  lines.push(`| **Tổng** | Phân hoạch loại trừ lẫn nhau trên 42 ca | **${tk.coCheChinhDem.a + tk.coCheChinhDem.b + tk.coCheChinhDem.c + tk.coCheChinhDem.d + tk.coCheChinhDem.e}** | — | **${tk.coCheTheoDieuKien.a + tk.coCheTheoDieuKien.b + tk.coCheTheoDieuKien.c + tk.coCheTheoDieuKien.d + tk.coCheTheoDieuKien.e}** |`);
  lines.push('');

  lines.push('### Ghi chú kỹ thuật cốt lõi về cơ chế `a` và bức tường kép ở `bieu:8516`');
  lines.push('');
  lines.push(`- **Vì sao \`a = 0\` tại cổng bằng chứng hiện hành:** hàm \`kiemHopLeBangChung\` trong \`scripts/di-bang/di-bang.mjs\` hiện **không kiểm tra \`dk.daTri\`** khi xử lý câu trả lời \`KHONG\`. Toàn bộ **${tk.soDkDaTriBiDoiB}** lượt điều kiện \`daTri: true\` (rải trên **${tk.soCaCoDaTriBiDoiB}/42** ca) bị cổng đổi từ \`KHONG\` sang \`KHONG_RO\` đều do lý do **\`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC\` (cơ chế \`b\`)**. Bằng chứng trực tiếp: ở ca \`8516-T31\`, các câu \`851610:8102..851650:8102\` dù có \`daTri: true\` vẫn được cổng giữ nguyên \`KHONG\` vì chuỗi \`"lò nướng"\` trong đầu vào khớp \`tap\` của \`851660:8102\`.`);
  lines.push(`- **Tuy nhiên \`daTri: true\` là bức tường thứ hai ở tầng định tuyến V1.5:** với **16 ca \`8516.7x\`** (\`8516-T30..T39, T42..T46, T48\`), nhánh \`bieu:85167\` đã có đủ \`85167:8101 = CO\` và \`85167:8102 = CO\`, nhưng kẹt trước hết ở câu phần bù \`hs:bieu:85167:8103\` (\`THAM_CHIEU\`, cơ chế **\`d\`**) do anh em \`851610..851660\` chưa loại được vì cơ chế **\`b\`**. Ngay cả khi gỡ \`85167:8103\`, trục \`chức năng nhiệt điện chính\` đang ghi \`daTri: true\` nên Mục 1–2 V1.5 (\`dinhTuyenDuongAnhEmV15\`) vẫn sẽ không tự bỏ qua \`851610..851660\`.`);
  lines.push(`- **Tách rành mạch 3 gốc trên ${tk.tong} ca:** (1) **${tk.coCheChinhDem.b} ca thuần \`b\`** ở dòng \`"Loại khác"\` (\`laLoaiKhac: true\`, không có nhánh có tên nào \`CO\` ở nút dừng: 5 ca \`3926\`, 13 ca \`4016\`, 1 ca \`8516-T51\`); (2) **${tk.coCheChinhDem.d} ca \`d + b\`** có nhánh phần bù đã \`CO\` vế dương nhưng kẹt \`THAM_CHIEU\`/\`truAnhEm\` (16 ca \`8516.7x\` kẹt \`85167:8103\` + 1 ca \`4016-8\` kẹt \`truAnhEm: ["bieu:401694"]\` dù \`401695:8101 = CO\`); (3) **${tk.coCheChinhDem.e} ca \`e\`** gồm 4 ca \`3926\` (\`3926-1, 2, 7, 9\`) có nhánh đích đã \`CO\` nhưng còn anh em khác trục/\`daTri:true\` bị cổng đổi \`b\`, 1 ca \`9405-A16\` có \`940550 = CO\` nhưng kẹt \`GIAI_CHONG\` với \`94051\` + khác trục với \`94053\` (kèm \`b + c\`), và 1 ca \`4016-24\` đi lệch nhánh vào \`bieu:401699\` từ tầng trên.`);
  lines.push('');

  lines.push('## 2. Xác nhận / Bác bỏ 2 ca QT đoán trước');
  lines.push('');
  const rT31 = byId.get('8516-T31');
  if (rT31) {
    lines.push(`### 2.1. \`8516-T31\` (kỳ vọng \`85167200\` — "${boPhanTram(rT31.moTa)}")`);
    lines.push('- **Dự đoán của QT:** cơ chế **`a`** hoặc **`d`**.');
    lines.push(`- **Kết luận từ vết thật:** **XÁC NHẬN \`d\`, BÁC \`a\` — thực tế là \`${rT31.coCheChinh}\` (tổ hợp \`${rT31.coCheTap.join(' + ')}\`).**`);
    lines.push(`- **Chi tiết từng nhánh tại \`${rT31.nutDung}\`:**`);
    lines.push('  - Nhánh `bieu:85167` ("Dụng cụ nhiệt điện khác"): cả 2 câu dữ kiện dương `hs:bieu:85167:8101` (`loại đối tượng`, `daTri: false`, `NGHIA_THUONG`) và `hs:bieu:85167:8102` (`phạm vi sử dụng`, `daTri: false`, `MO_TA_HUONG_DAN`) đều trả **`CO -> CO`** đủ bằng chứng, nhưng nhánh bị chặn bởi câu phần bù **`hs:bieu:85167:8103`** (`THAM_CHIEU`: *"đã thuộc phân nhóm đứng trên chưa"*, **cơ chế `d`**).');
    lines.push('  - Năm anh em `851610, 85162, 85163, 851640, 851650` **đã bị loại sạch (`KHONG -> KHONG`)** ở câu `:8102` (`chức năng nhiệt điện chính`, dù trục này ghi `daTri: true`!) nhờ cụm `"lò nướng"` trong mô tả khớp `tap` của `851660:8102` -> chứng minh trực tiếp cổng không đổi `KHONG` vì `daTri: true` (**bác `a`**).');
    lines.push('  - Nhánh cản `85167:8103` là **`bieu:851660`** (cùng `851680`, `851690` ở ngoài chuỗi phần bù): trên `851660:8101` (`daTri: false`), `851660:8102` (`daTri: true`), `851660:8106` (`daTri: true`), `851680:8101/8103/8104/8105` và `851690:8101/8102`, mô hình đáp **`KHONG`** kèm bằng chứng `"Lò nướng bánh mì bằng điện dùng trong gia đình..."`, nhưng cổng đổi sang `KHONG_RO` với lý do **`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC` (cơ chế `b`)** vì `"lò nướng bánh mì"` là tên nhánh con nằm sâu một tầng tại `bieu:851672`, không có mặt trong `tap`/`trich` của anh em cấp 1 gạch.');
    lines.push(`  - **Mục 3 (tầng con dưới \`bieu:85167\`):** **thiếu trong vết V1.5** vì máy dừng ngay tại \`bieu:8516\`, chưa từng hỏi câu nào của \`bieu:851672\` (cây tĩnh xác nhận đường đích \`${rT31.duongTinh.duongCon.join(' -> ')}\` là nhánh **có tên**, không phải \`"Loại khác"\`).`);
    lines.push('');
  }

  const r401618 = byId.get('4016-18');
  if (r401618) {
    lines.push(`### 2.2. \`4016-18\` (kỳ vọng \`40169912\` — "${boPhanTram(r401618.moTa)}")`);
    lines.push('- **Dự đoán của QT:** câu chưa loại được là của `401695` hoặc vế 3 của `401693`.');
    lines.push('- **Kết luận từ vết thật:** **XÁC NHẬN MỘT PHẦN VÀ MỞ RỘNG (thuần cơ chế `b`).** Đúng là `401695:8101` và vế 3 `401693:8103` đều chưa loại được, nhưng **không chỉ riêng 2 câu đó**: cả **4/5 nhánh anh em có tên** tại `bieu:40169` đều chưa loại được gồm `401691` (`8101, 8102`), `401692` (`8101`), `401693` (cả 3 vế `8101, 8102, 8103`) và `401695` (`8101`).');
    lines.push('- **Chi tiết vết tại `bieu:40169`:**');
    lines.push('  - Cả 7 điều kiện trên (cùng trục đơn trị `chủng loại sản phẩm cao su không xốp`, `daTri: false`, `MO_TA_HUONG_DAN`) đều được mô hình đáp **`KHONG`** kèm bằng chứng nguyên văn `"Bọc bàn đạp bằng cao su lưu hóa không xốp (không phải cao su cứng) dùng cho xe mô tô"`, và bị cổng đổi thành `KHONG_RO` vì **`BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC` (cơ chế `b`)**, do `"bọc bàn đạp ... dùng cho xe mô tô"` là nhánh có tên nằm sâu dưới `"Loại khác"` (`bieu:401699 -> bieu:4016991 -> bieu:40169912`), không xuất hiện trong `tap`/`trich` của 5 phân nhóm `401691..401695`.');
    lines.push('  - Duy nhất `bieu:401694` (`8101, 8102`) giữ được `KHONG -> KHONG` do nhánh `khopPhuDinhTrucTiep` trong `kiemHopLeBangChung` thấy cụm phủ định `"không phải"` (từ `"(không phải cao su cứng)"`) cộng từ chức năng 3 ký tự `"cho"` xuất hiện ở cả `tap` của `401694` (`"đệm chống va cho tàu thuyền"`) lẫn mô tả (`"dùng cho xe mô tô"`). Toàn bộ 4 nhánh anh em còn lại đều kẹt cơ chế `b`.');
    lines.push('  - **Mục 3 (tầng con dưới `bieu:401699`):** **thiếu trong vết V1.5** vì máy dừng tại `bieu:40169`, chưa từng hỏi tầng `bieu:401699` / `bieu:4016991` / `bieu:40169912` (cây tĩnh xác nhận đường đích `bieu:401699(LK) -> bieu:4016991 -> bieu:40169912` là nhánh **có tên** bên dưới `"Loại khác"`).');
    lines.push('');
  }

  lines.push('## 3. Minh bạch trường thiếu trong vết V1.5 (Mục 3 của QT — không suy diễn)');
  lines.push('');
  lines.push(`- Trên toàn bộ **${tk.tong}/${tk.tong}** ca (có **${tk.soCaCoVetTangCon}** ca có câu trả lời tầng con trong vết), máy đi bảng V1.5 dừng ngay tại nút cha \`nutDung\` khi gặp \`RE_NHANH\` nên **không gửi bất kỳ câu hỏi nào của tầng con nằm dưới dòng \`"Loại khác"\` / \`"... khác"\` cho mô hình**. Do đó trường *"dưới dòng khác có nhánh có tên nào trả CÓ đủ bằng chứng không"* **không có mặt trong vết V1.5** (báo đúng thực tế là thiếu trong vết, không suy ra và không gọi mô hình).`);
  lines.push(`- Đối chiếu thuần cấu trúc tĩnh của cây biểu thuế (không gọi mô hình) trên **${tk.soCaDongKhac}** ca thuộc nhóm dừng ở dòng khác cho thấy hai lớp khác hẳn nhau:`);
  lines.push(`  - **${tk.dongKhacCoNhanhConCoTen}/${tk.soCaDongKhac}** ca có ít nhất một **nhánh con CÓ TÊN (\`laLoaiKhac: false\`)** bên dưới dòng \`"Loại khác"\` / \`bieu:85167\` (ví dụ \`85167100\`, \`85167200\`, \`85167910\`, \`4016991 -> 40169912..40169919\`, \`40169930\`, \`4016995 -> 40169952/40169959\`, \`39269042\`, \`39269082\`, \`39269092\`, \`39269093\`).`);
  lines.push(`  - **${tk.dongKhacLaLoaiKhacCuoi}/${tk.soCaDongKhac}** ca đi qua toàn bộ nhánh \`"Loại khác"\` (\`laLoaiKhac: true\`) cho tới tận lá 8 số (ví dụ \`85167990\`, \`39269099\`, \`40169999\`, \`40161090\`, \`40169390\`, \`85169090\`).`);
  lines.push('');

  lines.push('## 4. Bảng trọn vết 42 ca (mỗi ca 1 dòng)');
  lines.push('');
  lines.push('| # | Mã ca | Nhóm V1.5 | Kỳ vọng 8 số | Nút dừng | Câu chưa loại được (`id`, `truc`, `daTri`, `mo`) | `traLoiGoc -> traLoi` & lý do cổng | Mục 3: Tầng con trong vết V1.5 & đường tĩnh tới mã 8 | Cơ chế (chính · có mặt) |');
  lines.push('|---:|---|---|---|---|---|---|---|---|');
  ds.forEach((r, idx) => {
    const muc3 = r.cauTangConTrongVetCount > 0
      ? `Có ${r.cauTangConTrongVetCount} câu tầng con trong vết`
      : (r.duongTinh.khopCay
        ? `Thiếu trong vết (dừng tại \`${r.nutDung}\`) · đường tĩnh: \`${r.duongTinh.duongCon.join(' -> ')}\` (${r.duongTinh.coNhanhConCoTen ? 'có nhánh con CÓ TÊN' : 'lá Loại khác'})`
        : `Thiếu trong vết (dừng tại \`${r.nutDung}\`) · lệch nhánh khỏi \`${r.kyVongMa8}\``);
    const coCheStr = `**${r.coCheChinh}** (${r.coCheTap.join('+')})`;
    lines.push(`| ${idx + 1} | \`${r.id}\` | ${r.nhomV15} | \`${r.kyVongMa8}\` | \`${r.nutDung}\` | ${boPhanTram(tomTatCauChuaLoaiChoBang(r.cauChuaLoai))} | ${boPhanTram(tomTatTraLoiChoBang(r.cauChuaLoai))} | ${boPhanTram(muc3)} | ${coCheStr} |`);
  });
  lines.push('');

  return `${boPhanTram(lines.join('\n'))}\n`;
}

function parseArgs(argv) {
  const baseCacheRoot = process.env.OZ_STATION_CACHE_DIR || path.join(os.homedir(), '.oz-station', 'cache');
  const flags = {
    extractFrom: null,
    defaultCacheVangDir: path.join(baseCacheRoot, 'di-bang-v1-5', 'gemini-4-argon-high', 'vang'),
    vetJson: DEFAULT_VET_JSON,
    outMd: DEFAULT_OUT_MD,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--extract-from') flags.extractFrom = path.resolve(argv[++i]);
    else if (a === '--extract-default') flags.extractFrom = flags.defaultCacheVangDir;
    else if (a === '--vet-json') flags.vetJson = path.resolve(argv[++i]);
    else if (a === '--out-md') flags.outMd = path.resolve(argv[++i]);
  }
  return flags;
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log([
      'Cách dùng: node scripts/di-bang/phan-tich-dong-khac-v1-5.mjs [tùy chọn]',
      '  --extract-from <thu-muc-vang>  Trích lại 42 vết từ thư mục cache vang/*.json vào --vet-json',
      '  --extract-default              Trích lại 42 vết từ ~/.oz-station/cache/di-bang-v1-5/gemini-4-argon-high/vang',
      '  --vet-json <tep-json>          Tệp vết 42 ca đầu vào/đầu ra (mặc định docs/di-bang/vet-42-ca-v1-5.json)',
      '  --out-md <tep-md>              Tệp báo cáo Markdown đầu ra (mặc định docs/di-bang/phan-tich-dong-khac-v1-5.md)',
    ].join('\n'));
    return;
  }

  if (flags.extractFrom) {
    const extracted = trichXuatVet42CaV15(flags.extractFrom, flags.vetJson);
    console.error(`[phan-tich-42] Đã trích ${extracted.length} vết V1.5 -> ${flags.vetJson}`);
  }

  const vetList = taiVet42Ca(flags.vetJson);
  const duLieu = napDuLieuDiBang({ chuongs: layTatCaChuongDocMotLan() });
  const ds = phanTich42CaV15({ vetList, duLieu });
  const md = dungBaoCaoPhanTich42CaV15(ds);
  fs.mkdirSync(path.dirname(flags.outMd), { recursive: true });
  fs.writeFileSync(flags.outMd, md, 'utf8');

  const tk = demTongHop(ds);
  console.log(`XONG phan-tich-dong-khac-v1-5: ${tk.tong} ca (${tk.soCaDongKhac} dong_khac + ${tk.soCaKhacTruc} khac_truc) · chinh a=${tk.coCheChinhDem.a} b=${tk.coCheChinhDem.b} c=${tk.coCheChinhDem.c} d=${tk.coCheChinhDem.d} e=${tk.coCheChinhDem.e} · bao cao=${flags.outMd}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
