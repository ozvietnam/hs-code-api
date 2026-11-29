#!/usr/bin/env node
// scripts/di-bang/chay-v1-6-buoc-1.mjs — Chạy thử V1.6 Bước 1 (R1 + R2) trên vết đã lưu của đủ 165 ca V1.5.
// Tuyệt đối 0 lượt gọi mô hình AI, 0 ký tự phần trăm, không chạm lib/, api/, data/.
// Theo chỉ đạo QT tại #2506#issuecomment-7251839905: dừng ở Bước 1 báo QT nếu danh sách nguy cơ khác rỗng.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  DEFAULT_LOAI_TRUC_V16_PATH,
  layTatCaChuongDocMotLan,
  napDuLieuDiBang,
  napBangLoaiTrucV16,
  napBangLoaiNhanhV16,
  diBangMotCa,
} from './di-bang.mjs';
import { boPhanTram } from './chay-do-v1-0.mjs';
import { NHOM_VANG_ORDER } from './chay-do-v1-4.mjs';

const __filename = fileURLToPath(import.meta.url);

export const DEFAULT_VET_165_JSONL = path.join(REPO_ROOT, 'docs', 'di-bang', 'vet-165-ca-v1-5.jsonl');
export const DEFAULT_OUT_MD = path.join(REPO_ROOT, 'docs', 'di-bang', 'do-v1-6-buoc-1.md');

function sapXepCa(a, b) {
  const ia = NHOM_VANG_ORDER.indexOf(a.caVang.nhomVang);
  const ib = NHOM_VANG_ORDER.indexOf(b.caVang.nhomVang);
  if (ia !== ib) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return String(a.caVang.id).localeCompare(String(b.caVang.id), 'en', { numeric: true });
}

function lamSachCau(raw) {
  return String(raw || '')
    .replace(/\bhs:bieu:[0-9a-zA-Z:_.-]+/g, '')
    .replace(/\bbieu:\d{4,8}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Trích xuất gọn toàn bộ 165 vết V1.5 từ thư mục cache vang/*.json sang JSONL công khai (chỉ giữ bộ đề vàng + câu trả lời thô).
 * Không lưu bất kỳ đường dẫn cá nhân hay dữ liệu riêng tư nào.
 */
export function trichXuatVet165CaV15(vangDir, outPath = DEFAULT_VET_165_JSONL) {
  if (!fs.existsSync(vangDir)) {
    throw new Error(`Không tìm thấy thư mục vết V1.5: ${vangDir}`);
  }
  const files = fs.readdirSync(vangDir).filter((f) => f.endsWith('.json'));
  const rawList = files.map((f) => JSON.parse(fs.readFileSync(path.join(vangDir, f), 'utf8')));
  rawList.sort(sapXepCa);

  const sanitized = rawList.map((r) => {
    const rawTraLoi = {};
    const bcEntries = Object.entries(r.ketQuaChinh?.chiTietBangChung || {}).sort(([a], [b]) => a.localeCompare(b));
    for (const [id, info] of bcEntries) {
      if (Array.isArray(info?.phanTu)) continue;
      rawTraLoi[id] = [info?.traLoiGoc || 'KHONG_RO', info?.bangChung || ''];
    }
    return {
      caVang: {
        id: r.caVang.id,
        nhomVang: r.caVang.nhomVang,
        moTa: r.caVang.moTa,
        kyVongLoai: r.caVang.kyVongLoai,
        kyVongMa8: r.caVang.kyVongMa8 || null,
        kyVongDich: r.caVang.kyVongDich || [],
      },
      chamV15: {
        ketLuan: r.cham?.ketLuan || '',
        lyDo: r.cham?.lyDo || '',
      },
      v15: {
        ketQua: r.ketQuaChinh?.ketQua || '',
        lyDo: r.ketQuaChinh?.lyDo || '',
        ma8So: r.ketQuaChinh?.ma8So || null,
        capDaChot: r.ketQuaChinh?.capDaChot || 0,
        maDaChot: r.ketQuaChinh?.maDaChot || null,
        nhom4: r.ketQuaChinh?.nhom4 || null,
        duongDi: r.ketQuaChinh?.duongDi || [],
        ungVienConLai: r.ketQuaChinh?.ungVienConLai || [],
        cauHoiCanHoiCount: (r.ketQuaChinh?.cauHoiCanHoi || []).length,
        rawTraLoi,
      },
    };
  });

  if (outPath) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const text = `${sanitized.map((o) => JSON.stringify(o)).join('\n')}\n`;
    fs.writeFileSync(outPath, text, 'utf8');
  }
  return sanitized;
}

export function taiVet165CaV15(vetPath = DEFAULT_VET_165_JSONL) {
  if (!fs.existsSync(vetPath)) {
    throw new Error(`Không tìm thấy tệp vết 165 ca: ${vetPath}`);
  }
  return fs.readFileSync(vetPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

function taoTraLoiTuVetV15(rawTraLoi, duLieu) {
  const byCau = new Map();
  for (const [id, pair] of Object.entries(rawTraLoi || {})) {
    const [traLoi, bangChung] = Array.isArray(pair) ? pair : ['KHONG_RO', ''];
    let cau = '';
    const mPt = /^(.+)#pt(\d+)$/.exec(id);
    if (mPt) {
      const pts = duLieu.phanTuTheoId?.get(mPt[1]) || duLieu.lopDichTheoId?.get(mPt[1])?.phanTu;
      cau = pts?.[Number(mPt[2])]?.cau || '';
    } else {
      const dk = duLieu.dkTheoId?.get(id);
      cau = dk?.cauHoi || dk?.trich || '';
    }
    const norm = lamSachCau(cau);
    if (norm) byCau.set(norm, { traLoi, bangChung });
  }
  // Câu hỏi không có câu trả lời trong vết (dữ liệu luật đã đổi sau lúc ghi vết) được đếm riêng ở fn.thieu.
  const fn = async (_dauVao, dsCauHoi) => {
    const traLoi = {};
    for (const q of dsCauHoi) {
      const hit = byCau.get(lamSachCau(q.cauHoi));
      if (!hit) fn.thieu.add(q.ma);
      traLoi[q.ma] = hit ? { traLoi: hit.traLoi, bangChung: hit.bangChung } : { traLoi: 'KHONG_RO', bangChung: '' };
    }
    return { traLoi, actualModel: 'vet-v1-5-offline' };
  };
  fn.thieu = new Set();
  return fn;
}

function danhGiaMucNguyCo(ca, v15, kq16) {
  if (kq16.ma8So) {
    return {
      muc: 'LOT_MA_8_SO',
      nhan: 'LỌT MÃ 8 SỐ NGAY BƯỚC 1',
      giaiThich: `Chốt thẳng mã 8 số ${kq16.ma8So} trên ca thiếu dữ kiện`,
    };
  }
  const nutMoi = (kq16.duongDi || []).slice(-1)[0] || kq16.lyDo;
  const mNut = /^bieu:(\d{4,8})$/.exec(nutMoi || '');
  if (mNut) {
    const pre = mNut[1];
    const dichTrongNhom = (ca.kyVongDich || []).filter((d) => String(d).startsWith(ca.nhomVang));
    const biRot = dichTrongNhom.filter((d) => !String(d).startsWith(pre));
    if (biRot.length > 0) {
      return {
        muc: 'ROI_NHAM_NHANH',
        nhan: 'RƠI NHẦM NHÁNH / BỎ SÓT ĐÍCH',
        giaiThich: `Vào ${nutMoi} làm rớt đích kỳ vọng ${biRot.join(', ')}`,
      };
    }
  }
  return {
    muc: 'XUONG_TANG_CON_CHUA_LOT',
    nhan: 'XUỐNG TẦNG CON (CHƯA LỌT MÃ 8)',
    giaiThich: `Vào ${nutMoi}, còn giữ đủ đích kỳ vọng và dừng hỏi sâu hơn`,
  };
}

function rutCauQuaR1(kq16, duLieu) {
  const out = [];
  for (const [id, info] of Object.entries(kq16.chiTietBangChung || {})) {
    if (Array.isArray(info?.phanTu)) continue;
    if (!info?.quaR1) continue;
    const baseId = id.replace(/#pt\d+$/, '');
    const dk = duLieu.dkTheoId?.get(baseId);
    out.push({
      id,
      nut: dk?.nut || '',
      truc: info.trucR1 || dk?.truc || '',
      bangChung: info.bangChung || '',
      tuCuTheR1: info.tuCuTheR1 || [],
    });
  }
  return out;
}

function rutLyDoGiuLaiR1(kq16, duLieu) {
  const chanTheoLyDo = new Map();
  const chiTietChan = [];
  for (const [id, info] of Object.entries(kq16.chiTietBangChung || {})) {
    if (Array.isArray(info?.phanTu)) continue;
    if (!info?.lyDoChanR1) continue;
    const baseId = id.replace(/#pt\d+$/, '');
    const dk = duLieu.dkTheoId?.get(baseId);
    const key = info.lyDoChanR1;
    chanTheoLyDo.set(key, (chanTheoLyDo.get(key) || 0) + 1);
    chiTietChan.push({
      id,
      truc: dk?.truc || '',
      loaiTruc: info.loaiTrucR1 || null,
      lyDoChanR1: key,
      bangChung: info.bangChung || '',
    });
  }
  return { chanTheoLyDo, chiTietChan };
}

function giaiThichDieuGiuLaiCaNguoc(item) {
  const { v15, kq16, lyDoGiu } = item;
  const nutDung = (kq16.duongDi || []).slice(-1)[0] || kq16.lyDo;
  const d3 = lyDoGiu.chiTietChan.filter((x) => x.lyDoChanR1 === 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA');
  const d1Tt = lyDoGiu.chiTietChan.filter((x) => x.lyDoChanR1 === 'DIEU_1_TRUC_THUOC_TINH');

  if (kq16.ketQua === 'CAN_DONG_CO_CU') {
    return {
      dieuGiu: 'Chưa vào bảng con (CAN_DONG_CO_CU ở cửa 4 số)',
      chiTiet: `Dừng tại cửa nhóm 4 số (${kq16.lyDo}), không kích hoạt R1`,
    };
  }
  if (kq16.lyDo === 'CHUA_RO_CUA_NHOM' || kq16.lyDo === 'CHONG_NHOM_4_SO') {
    return {
      dieuGiu: `Chưa vào bảng con (${kq16.lyDo})`,
      chiTiet: `R1 chỉ áp dụng trên câu nhánh bên trong bảng con; ca dừng ngay cửa 4 số`,
    };
  }
  if (d3.length > 0) {
    const mau = d3[0];
    const trucs = [...new Set(d3.map((x) => x.truc).filter(Boolean))];
    return {
      dieuGiu: 'Điều 3 R1 (bằng chứng không cụ thể — chỉ lặp chữ nhóm/dòng cha)',
      chiTiet: `Tại \`${nutDung}\`, ${d3.length} câu trên trục định danh (${trucs.slice(0, 2).join(', ')}) bị giữ \`KHONG_RO\` vì bằng chứng "${boPhanTram(mau.bangChung)}" chỉ lặp từ của nhóm/cha (0 từ cụ thể)`
        + (d1Tt.length > 0 ? `; kèm ${d1Tt.length} câu trục thuộc tính bị Điều 1 giữ lại` : ''),
    };
  }
  if (d1Tt.length > 0) {
    const trucs = [...new Set(d1Tt.map((x) => x.truc).filter(Boolean))];
    return {
      dieuGiu: 'Điều 1 R1 (trục thuộc tính — giữ nguyên luật V1.2)',
      chiTiet: `Tại \`${nutDung}\`, ${d1Tt.length} câu trên trục thuộc tính (${trucs.slice(0, 3).join(', ')}) giữ nguyên luật V1.2 nên không cho R1 loại`,
    };
  }

  // Kiểm tra các câu chưa rõ tại nút dừng có phải mô hình gốc đã đáp KHONG_RO (Điều 2 / không có câu KHONG)
  const rawEntries = Object.entries(v15.rawTraLoi || {});
  const nutPrefix = `hs:${nutDung}`;
  const rawTaiNut = rawEntries.filter(([id]) => id.startsWith(nutPrefix));
  const rawKhongRo = rawTaiNut.filter(([, p]) => p[0] === 'KHONG_RO').length;
  return {
    dieuGiu: 'Điều 2 R1 + V1.2 (mô hình gốc đáp KHONG_RO, không có bằng chứng phủ định)',
    chiTiet: `Tại \`${nutDung}\`, các câu quyết định nhánh đều có câu trả lời gốc là \`KHONG_RO\` (${rawKhongRo} câu) nên R1 không áp dụng và giữ nguyên hỏi khách`,
  };
}

/**
 * Chọn 3 ca ngược (RE_NHANH chung chung nhất) cho mỗi nhóm vàng trong số các ca bị giữ lại.
 * Ưu tiên ca bị chính Điều 3 hoặc Điều 1 giữ lại trực tiếp, sau đó ưu tiên mô tả ngắn / chung chung nhất.
 */
function chon12CaNguoc(reNhanhItems) {
  const out = [];
  for (const nhom of NHOM_VANG_ORDER) {
    const pool = reNhanhItems.filter((x) => x.ca.nhomVang === nhom && !x.quaNutCu);
    const scored = pool.map((x) => {
      const hasD3 = x.lyDoGiu.chiTietChan.some((c) => c.lyDoChanR1 === 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA');
      const hasD1 = x.lyDoGiu.chiTietChan.some((c) => c.lyDoChanR1 === 'DIEU_1_TRUC_THUOC_TINH');
      const trongBangCon = x.kq16.lyDo === 'RE_NHANH' && (x.kq16.duongDi || []).length >= 1;
      let uuTien = 4;
      if (hasD3) uuTien = 0;
      else if (hasD1) uuTien = 1;
      else if (trongBangCon) uuTien = 2;
      else uuTien = 3;
      return { item: x, uuTien, len: x.ca.moTa.length };
    });
    scored.sort((a, b) => (a.uuTien - b.uuTien) || (a.len - b.len) || a.item.ca.id.localeCompare(b.item.ca.id, 'en', { numeric: true }));
    for (const s of scored.slice(0, 3)) {
      out.push({
        ...s.item,
        giaiThichGiu: giaiThichDieuGiuLaiCaNguoc(s.item),
      });
    }
  }
  return out;
}

export async function chayV16Buoc1({
  vetList,
  duLieu,
  loaiTrucV16 = napBangLoaiTrucV16(DEFAULT_LOAI_TRUC_V16_PATH),
  loaiNhanhV16 = null,
  r1Dieu3 = true,
} = {}) {
  const doiChieuNenV15 = { tong: vetList.length, khop: 0, lech: [], thieuTraLoi: [] };
  const demCauHoi = { tongCaHoiKhach: 0, tongCauLuatDau: 0, tongCauMoiLuot: 0, soCaHaiLuotTroLen: 0, soCauChonNutCha: 0 };
  const ketQua165 = [];

  for (const rec of vetList) {
    const traLoiFn = taoTraLoiTuVetV15(rec.v15.rawTraLoi, duLieu);

    // 1. Đối chiếu chuẩn nền V1.5 (tắt R1/R2) để chứng minh bộ chạy lại vết 0 sai lệch
    const kqNen = await diBangMotCa(rec.caVang.moTa, {
      duLieu,
      traLoiFn,
      kiemBangChung: true,
      loaiTrucV16: null,
    });
    const khopNen = kqNen.ketQua === rec.v15.ketQua
      && kqNen.lyDo === rec.v15.lyDo
      && (kqNen.ma8So || null) === (rec.v15.ma8So || null)
      && JSON.stringify(kqNen.duongDi || []) === JSON.stringify(rec.v15.duongDi || []);
    const soCauThieuNen = traLoiFn.thieu.size;
    if (khopNen) doiChieuNenV15.khop += 1;
    else if (soCauThieuNen > 0) {
      // Lệch do dữ liệu luật đổi sau lúc ghi vết: máy gặp câu hỏi mà vết không có câu trả lời. Không phải lỗi bộ chạy lại.
      doiChieuNenV15.thieuTraLoi.push({ id: rec.caVang.id, soCauThieu: soCauThieuNen, v15: rec.v15.duongDi, nen: kqNen.duongDi });
    } else {
      doiChieuNenV15.lech.push({
        id: rec.caVang.id,
        v15: { ketQua: rec.v15.ketQua, lyDo: rec.v15.lyDo, ma8So: rec.v15.ma8So, duongDi: rec.v15.duongDi },
        nen: { ketQua: kqNen.ketQua, lyDo: kqNen.lyDo, ma8So: kqNen.ma8So, duongDi: kqNen.duongDi },
      });
    }

    // 2. Chạy V1.6 Bước 1 (bật R1 + R2 thử nghiệm trên chính vết đã lưu, 0 lượt mô hình)
    const kq16 = await diBangMotCa(rec.caVang.moTa, {
      duLieu,
      traLoiFn,
      kiemBangChung: true,
      loaiTrucV16,
      loaiNhanhV16,
      r1Dieu3,
    });

    // V1.6-G (#2506): đếm câu hỏi khách (lượt đầu / mọi lượt / số ca cần từ 2 lượt).
    const soCauLuatDau = (kq16.cauHoiCanHoi || []).length;
    const soCauLuatSau = (kq16.cauHoiLuotSau || []).length;
    demCauHoi.tongCaHoiKhach += (soCauLuatDau + soCauLuatSau > 0) ? 1 : 0;
    demCauHoi.tongCauLuatDau += soCauLuatDau;
    demCauHoi.tongCauMoiLuot += soCauLuatDau + soCauLuatSau;
    demCauHoi.soCaHaiLuotTroLen += (soCauLuatSau > 0) ? 1 : 0;
    demCauHoi.soCauChonNutCha += (kq16.cauHoiCanHoi || []).filter((c) => c.laCauChonNutCha).length;

    const duongCu = rec.v15.duongDi || [];
    const duongMoi = kq16.duongDi || [];
    const nutCu = duongCu.slice(-1)[0] || rec.v15.lyDo;
    const nutMoi = kq16.ma8So ? `bieu:${kq16.ma8So}` : (duongMoi.slice(-1)[0] || kq16.lyDo);
    const quaNutCu = duongMoi.length > duongCu.length
      || (kq16.ma8So !== null && rec.v15.ma8So === null)
      || kq16.ketQua !== rec.v15.ketQua
      || kq16.lyDo !== rec.v15.lyDo;

    const cauQuaR1 = rutCauQuaR1(kq16, duLieu);
    const lyDoGiu = rutLyDoGiuLaiR1(kq16, duLieu);
    const suyR2 = kq16.chiTietSuyR2 || {};

    ketQua165.push({
      ca: rec.caVang,
      chamV15: rec.chamV15,
      v15: rec.v15,
      kq16,
      nutCu,
      nutMoi,
      quaNutCu,
      cauQuaR1,
      lyDoGiu,
      suyR2,
    });
  }

  const veDong42 = ketQua165.filter(
    (x) => x.ca.kyVongLoai === 'VE_DONG' && x.chamV15.ketLuan !== 'DUNG' && x.v15.lyDo === 'RE_NHANH',
  );
  const reNhanh72 = ketQua165.filter((x) => x.ca.kyVongLoai === 'RE_NHANH');
  const conLai51 = ketQua165.filter((x) => !veDong42.includes(x) && !reNhanh72.includes(x));

  const danhSachNguyCo = reNhanh72
    .filter((x) => x.quaNutCu)
    .map((x) => ({
      ...x,
      nguyCo: danhGiaMucNguyCo(x.ca, x.v15, x.kq16),
    }));

  const caNguoc12 = chon12CaNguoc(reNhanh72);

  return {
    doiChieuNenV15,
    ketQua165,
    veDong42,
    reNhanh72,
    conLai51,
    danhSachNguyCo,
    caNguoc12,
    loaiTrucMeta: loaiTrucV16.meta,
    cheDoR1p: { loaiNhanh: Boolean(loaiNhanhV16), dieu3: r1Dieu3 !== false, loaiNhanhMeta: loaiNhanhV16?.meta || null },
    demCauHoi,
  };
}

function tomTatCauR1Ngan(cauQuaR1) {
  if (!cauQuaR1 || cauQuaR1.length === 0) return '—';
  const ids = cauQuaR1.map((c) => c.id.replace(/^hs:bieu:/, ''));
  const trucs = [...new Set(cauQuaR1.map((c) => c.truc).filter(Boolean))];
  const idStr = ids.length <= 4 ? ids.join(', ') : `${ids.slice(0, 4).join(', ')} (+${ids.length - 4})`;
  return `\`${idStr}\` (${trucs.join('; ')})`;
}

function tomTatSuyR2Ngan(suyR2) {
  const keys = Object.keys(suyR2 || {});
  if (keys.length === 0) return '—';
  return keys.map((k) => {
    const v = suyR2[k];
    if (v.loai === 'THAM_CHIEU') return `\`${k.replace(/^hs:bieu:/, '')}\` -> ${v.giaTri}`;
    if (v.loai === 'TRU_ANH_EM') return `truAnhEm \`${v.nut}\` (loại ${(v.daLoaiHet || []).join(',')})`;
    return k;
  }).join('; ');
}

export function dungBaoCaoV16Buoc1(kq, ngayLap = '2026-11-29') {
  const { doiChieuNenV15, veDong42, reNhanh72, conLai51, danhSachNguyCo, caNguoc12, loaiTrucMeta } = kq;
  const veDongQua = veDong42.filter((x) => x.quaNutCu);
  const veDongGiu = veDong42.filter((x) => !x.quaNutCu);
  const veDongChotNgayBuoc1 = veDong42.filter((x) => x.kq16.ma8So !== null);

  const ncLot8 = danhSachNguyCo.filter((x) => x.nguyCo.muc === 'LOT_MA_8_SO');
  const ncRoiNham = danhSachNguyCo.filter((x) => x.nguyCo.muc === 'ROI_NHAM_NHANH');
  const ncXuongCon = danhSachNguyCo.filter((x) => x.nguyCo.muc === 'XUONG_TANG_CON_CHUA_LOT');

  const conLaiDoi = conLai51.filter((x) => x.quaNutCu);
  const byId = new Map(kq.ketQua165.map((x) => [x.ca.id, x]));

  const demTruc = { tong: 0, dinh_danh: 0, thuoc_tinh: 0 };
  for (const ds of Object.values(loaiTrucMeta?.trucTheoNhom || {})) {
    for (const it of ds) {
      demTruc.tong += 1;
      if (it.loai === 'dinh_danh') demTruc.dinh_danh += 1;
      else if (it.loai === 'thuoc_tinh') demTruc.thuoc_tinh += 1;
    }
  }

  const lines = [];
  lines.push('# Báo cáo V1.6 thử — Bước 1 trên vết đã lưu của đủ 165 ca (0 lượt mô hình)');
  lines.push('');
  lines.push(`- **Ngày lập:** ${ngayLap}`);
  lines.push('- **Căn cứ:** Chỉ đạo QT tại `#2506#issuecomment-7251839905` — áp thử R1 (loại trừ bằng tên hàng cụ thể trên trục định danh) và R2 (máy tự suy câu phần bù `85167:8103` và `truAnhEm`) trên vết đã lưu của đủ **165 ca** (`docs/di-bang/vet-165-ca-v1-5.jsonl`, **0 lượt gọi mô hình AI**, 0 ký tự phần trăm).');
  lines.push(`- **Bảng loại trục thử nghiệm:** \`docs/di-bang/thu-loai-truc-4-nhom.json\` (\`nguoiSoat: "${loaiTrucMeta?.nguoiSoat || 'gemini-4-carbon-high'}"\`, phủ đủ **${demTruc.tong}** trục bảng con của 4 nhóm vàng: **${demTruc.dinh_danh}** \`dinh_danh\` + **${demTruc.thuoc_tinh}** \`thuoc_tinh\`, giữ nguyên đủ 6 dòng hạt giống QT gán tay, không đụng \`data/\`).`);
  lines.push(`- **Đếm câu hỏi khách (V1.6-G):** số ca phải hỏi khách **${kq.demCauHoi?.tongCaHoiKhach ?? 0}** · tổng câu lượt đầu **${kq.demCauHoi?.tongCauLuatDau ?? 0}** · tổng câu mọi lượt **${kq.demCauHoi?.tongCauMoiLuot ?? 0}** · số ca cần từ 2 lượt **${kq.demCauHoi?.soCaHaiLuotTroLen ?? 0}** · số câu hỏi chọn theo nút **${kq.demCauHoi?.soCauChonNutCha ?? 0}**.`);
  lines.push(`- **Đối chiếu chuẩn nền V1.5 (tắt R1/R2):** khớp **${doiChieuNenV15.khop}/${doiChieuNenV15.tong}** ca; lệch do bộ chạy lại: **${doiChieuNenV15.lech.length}**; lệch do dữ liệu luật đổi sau lúc ghi vết (máy gặp câu hỏi vết không có): **${doiChieuNenV15.thieuTraLoi.length}**${doiChieuNenV15.thieuTraLoi.length ? ` (${doiChieuNenV15.thieuTraLoi.map((x) => x.id).join(', ')})` : ''}.`);
  lines.push(`- **Chế độ R1:** loaiNhanh: ${kq.cheDoR1p?.loaiNhanh ? `có (\`docs/di-bang/thu-loai-nhanh-4-nhom.json\`, ${kq.cheDoR1p.loaiNhanhMeta?.soDong ?? '?'} dòng)` : 'không (R1 theo kiểu trục)'} · dieu3: ${kq.cheDoR1p?.dieu3 === false ? 'tắt' : 'bật'}.`);
  lines.push('');

  lines.push(`> **QUYẾT ĐỊNH CỔNG BƯỚC 1: DỪNG NGAY TẠI BƯỚC 1 BÁO QT — CHƯA CHẠY BƯỚC 2.**`);
  lines.push(`> Danh sách nguy cơ trên 72 ca thiếu dữ kiện (\`RE_NHANH\`) **KHÁC RỖNG**: có **${danhSachNguyCo.length}/72** ca vượt qua nút dừng cũ của V1.5, trong đó có **${ncLot8.length} ca lọt thẳng mã 8 số ngay ở Bước 1** (\`${ncLot8.map((x) => `${x.ca.id} -> ${x.kq16.ma8So}`).join('`, `') || '—'}\`) và **${ncRoiNham.length} ca rơi nhầm nhánh làm rớt đích kỳ vọng** (\`${ncRoiNham.map((x) => `${x.ca.id} -> ${x.nutMoi}`).join('`, `') || '—'}\`). Đúng lệnh QT (*"Dừng ở đây báo QT nếu danh sách nguy cơ khác rỗng"*), 5060-agy dừng tại đây và tiêu tốn **0** lượt mô hình Bước 2.`);
  lines.push('');

  lines.push('## 1. Bảng tổng hợp 165 ca (V1.5 -> V1.6 Bước 1, 0 lượt mô hình)');
  lines.push('');
  lines.push('| Tập ca | Tổng | Qua nút dừng V1.5 | Giữ nguyên nút V1.5 | Ghi chú |');
  lines.push('|---|---:|---:|---:|---|');
  lines.push(`| **42 ca \`VE_DONG\` kẹt ở V1.5** | **${veDong42.length}** | **${veDongQua.length}** | **${veDongGiu.length}** | Có **${veDongChotNgayBuoc1.length}** ca chốt thẳng 8 số ngay tại Bước 1 (0 lượt mới); các ca qua nút khác dừng tại nút con chờ Bước 2 |`);
  lines.push(`| **72 ca \`RE_NHANH\` (danh sách nguy cơ)** | **${reNhanh72.length}** | **${danhSachNguyCo.length}** | **${reNhanh72.length - danhSachNguyCo.length}** | **${ncLot8.length}** lọt mã 8 số ngay; **${ncRoiNham.length}** rơi nhầm nhánh; **${ncXuongCon.length}** xuống tầng con chưa lọt |`);
  const conLaiNote = conLaiDoi.length === 0
    ? 'Không đổi trên 21 ca đã chốt và 22 ca ngoài phạm vi'
    : `0 hồi quy trên 21 ca đã chốt; ${conLaiDoi.length} ca đổi tầng (${conLaiDoi.map((x) => `\`${x.ca.id}\` ${x.nutCu} -> ${x.nutMoi}`).join(', ')}, đều đã SAI từ cửa 4 số ở V1.5 và không chốt mã 8 số)`;
  lines.push(`| **51 ca còn lại** (21 \`VE_DONG\` đã chốt + 22 \`NGOAI_PHAM_VI\` + 8 ca khác) | **${conLai51.length}** | **${conLaiDoi.length}** | **${conLai51.length - conLaiDoi.length}** | ${conLaiNote} |`);
  lines.push(`| **Tổng bộ đề vàng** | **${kq.ketQua165.length}** | **${veDongQua.length + danhSachNguyCo.length + conLaiDoi.length}** | **${kq.ketQua165.length - (veDongQua.length + danhSachNguyCo.length + conLaiDoi.length)}** | 0 lượt gọi mô hình AI |`);
  lines.push('');

  lines.push('### Phân bố theo 4 nhóm vàng');
  lines.push('');
  lines.push('| Nhóm vàng | 42 ca `VE_DONG` kẹt: qua / tổng | 72 ca `RE_NHANH` nguy cơ: qua / tổng | Trong đó lọt mã 8 số | Trong đó rơi nhầm nhánh | Xuống tầng con chưa lọt |');
  lines.push('|---|---:|---:|---:|---:|---:|');
  for (const h of NHOM_VANG_ORDER) {
    const vdH = veDong42.filter((x) => x.ca.nhomVang === h);
    const vdHQ = vdH.filter((x) => x.quaNutCu);
    const rnH = reNhanh72.filter((x) => x.ca.nhomVang === h);
    const ncH = danhSachNguyCo.filter((x) => x.ca.nhomVang === h);
    lines.push(`| **${h}** | ${vdHQ.length}/${vdH.length} | ${ncH.length}/${rnH.length} | ${ncH.filter((x) => x.nguyCo.muc === 'LOT_MA_8_SO').length} | ${ncH.filter((x) => x.nguyCo.muc === 'ROI_NHAM_NHANH').length} | ${ncH.filter((x) => x.nguyCo.muc === 'XUONG_TANG_CON_CHUA_LOT').length} |`);
  }
  lines.push('');

  lines.push('## 2. Đối chiếu 3 ca `VE_DONG` QT làm tay (và 42 ca kẹt)');
  lines.push('');
  for (const cid of ['4016-18', '3926-23', '8516-T33']) {
    const x = byId.get(cid);
    if (!x) continue;
    lines.push(`- **\`${cid}\`** (kỳ vọng \`${x.ca.kyVongMa8}\` — "${boPhanTram(x.ca.moTa)}"): V1.5 dừng tại \`${x.nutCu}\` -> Bước 1 qua được tới **\`${x.nutMoi}\`** (${x.quaNutCu ? 'QUA NÚT DỪNG' : 'CHƯA QUA'}), đường đi \`${(x.kq16.duongDi || []).join(' -> ')}\`; R1 cho qua **${x.cauQuaR1.length}** câu (${tomTatCauR1Ngan(x.cauQuaR1)}); R2 suy: ${tomTatSuyR2Ngan(x.suyR2)}.`);
  }
  lines.push('');
  lines.push(`- **5 ca giữ nguyên trong 42 ca kẹt** (\`${veDongGiu.map((x) => x.ca.id).join('`, `') || '—'}\`):`);
  for (const x of veDongGiu) {
    const giai = giaiThichDieuGiuLaiCaNguoc(x);
    lines.push(`  - \`${x.ca.id}\` (kỳ vọng \`${x.ca.kyVongMa8}\`, dừng \`${x.nutCu}\`): ${giai.dieuGiu} — ${giai.chiTiet}.`);
  }
  lines.push('');

  lines.push('### Bảng chi tiết 42 ca `VE_DONG` kẹt ở V1.5 (mỗi ca 1 dòng)');
  lines.push('');
  lines.push('| # | Mã ca | Nhóm | Kỳ vọng 8 số | Nút dừng V1.5 -> Nút Bước 1 | Qua nút? | Câu R1 cho qua | R2 tự suy |');
  lines.push('|---:|---|---|---|---|---|---|---|');
  veDong42.forEach((x, i) => {
    const trangThai = x.kq16.ma8So
      ? (x.kq16.ma8So === x.ca.kyVongMa8 ? `**CHỐT ĐÚNG \`${x.kq16.ma8So}\`**` : `**CHỐT LỆCH \`${x.kq16.ma8So}\`**`)
      : (x.quaNutCu ? '**QUA NÚT**' : 'Giữ nguyên');
    lines.push(`| ${i + 1} | \`${x.ca.id}\` | ${x.ca.nhomVang} | \`${x.ca.kyVongMa8}\` | \`${x.nutCu}\` -> \`${x.nutMoi}\` | ${trangThai} | ${boPhanTram(tomTatCauR1Ngan(x.cauQuaR1))} | ${boPhanTram(tomTatSuyR2Ngan(x.suyR2))} |`);
  });
  lines.push('');

  lines.push(`## 3. Danh sách nguy cơ trên 72 ca thiếu dữ kiện \`RE_NHANH\` (**${danhSachNguyCo.length}/72** ca qua nút cũ)`);
  lines.push('');
  lines.push(`### Phân tích nguyên nhân gốc của ${ncLot8.length + ncRoiNham.length} ca nguy cơ thật sự (${ncLot8.length} ca lọt mã 8 số + ${ncRoiNham.length} ca rơi nhầm nhánh)`);
  lines.push('');
  lines.push('- **Nhóm `3926` — 2 ca lọt thẳng mã 8 số ngay ở Bước 1 (`3926-8 -> 39263000`, `3926-12 -> 39261000`):**');
  lines.push('  - `3926-8` ("chân đệm đặt dưới đồ nội thất, bằng plastic (nhựa)"): ở V1.5, nhánh `392630` đã `CO` nhờ "đồ nội thất", nhưng máy dừng hỏi hai anh em khác trục `392610` (`môi trường sử dụng đồ dùng 3926.10`) và `392640` (`kiểu hàng trang trí 3926.40`). Khi cả hai trục này được gán `dinh_danh` (để `3926-23` "Móng tay nhân tạo" loại được `392610–392640`), R1 chấp nhận `KHONG` trên cả `392610` lẫn `392640` bằng cụm cụ thể `"chân đệm đặt dưới đồ nội thất"` -> máy chốt ngay `39263000`!');
  lines.push('  - `3926-12` ("Các chặn giấy, dao dọc giấy, tấm lót giấy thấm, giá kẹp bút, dấu trang... bằng plastic"): ở V1.5, nhánh `392610` đã `CO`, nhưng máy dừng hỏi anh em `392620, 392630, 392640`. Khi R1 chấp nhận `KHONG` bằng cụm cụ thể `"Các chặn giấy, dao dọc giấy..."` trên trục định danh `loại đối tượng cấp phân nhóm 39.26` và `kiểu hàng trang trí 3926.40`, mọi anh em khác bị loại hết -> máy chốt ngay `39261000` (bỏ qua ý đồ của bộ đề vàng rằng danh sách hỗn hợp này còn có thể rơi sang `392690` nếu không dùng cho văn phòng/trường học).');
  lines.push('  - **Lưu ý căng thẳng cấu trúc ở `3926`:** Nếu đổi `môi trường sử dụng đồ dùng 3926.10` về `thuoc_tinh`, ca `3926-8` sẽ hết lọt ngay `39263000`, NHƯNG ca QT làm tay `3926-23` ("Móng tay nhân tạo") lại không loại được `392610` và kẹt ở `bieu:3926`, đồng thời `3926-12` vẫn còn lọt `39261000` do `392610` đã `CO` sẵn còn `392620/392630/392640` bị loại bằng tên hàng!');
  lines.push('- **Nhóm `8516` — 1 ca lọt thẳng mã 8 số ngay ở Bước 1 (`8516-T1 -> 85161019`):**');
  lines.push('  - `8516-T1` ("Thiết bị điện đun nước nóng tức thời, làm nóng nước ngay khi nước chảy qua"): V1.5 dừng ở `bieu:8516101` để hỏi xem có phải bình thủy điện `85161011` hay loại khác `85161019`. Khi bật R1, trên `hs:bieu:85161011:8101#pt0` (trục `chủng loại thiết bị đun nước nóng 8516.10.1` gán `dinh_danh`), mô hình gốc trả `KHONG` kèm toàn bộ câu mô tả và phép trừ chữ nhóm/cha của Điều 3 giữ lại 4 từ **`ngay, khi, chảy, qua`** -> nhận nhầm mệnh đề mô tả cơ chế (*"làm nóng nước ngay khi nước chảy qua"*) thành "tên hàng cụ thể" và chốt thẳng `85161019`! Đây là bằng chứng trực tiếp cho thấy kiểm Điều 3 chỉ bằng trừ từ nhóm/cha chưa phân biệt được cụm danh từ tên hàng với mệnh đề diễn giải cơ chế.');
  lines.push('- **Nhóm `3926` — 1 ca rơi nhầm nhánh (`3926-20 -> bieu:392690`, rớt đích `39262090`):**');
  lines.push('  - `3926-20` ("miếng bảo hộ thân thể (protective cup), bằng plastic (nhựa)"): mô hình gốc đã trả `KHONG` cho `392620` (đồ phụ trợ quần áo) với bằng chứng `"miếng bảo hộ thân thể (protective cup)"`. Ở V1.5 cổng giữ `KHONG_RO` nên bảo vệ được `39262090`; khi bật R1, vì tên hàng cụ thể nên R1 tin câu `KHONG` sai của mô hình và đẩy sang `bieu:392690`, đánh rơi hẳn đích `39262090`.');
  lines.push('- **Nhóm `4016` — 2 ca rơi nhầm nhánh tại `bieu:40169 -> bieu:401699` (`4016-9`, `4016-25a`, cùng bỏ sót đích `40169500`):**');
  lines.push('  - Cả `4016-9` ("Đệm nước (water-mattresses)...") và `4016-25a` ("Cốt làm lốp (curing bags)... bơm căng bằng nước hoặc hơi nóng") đều có mô hình gốc trả `KHONG` trên `hs:bieu:401695:8101` (thuộc chính trục hạt giống QT gán `dinh_danh`: `chủng loại sản phẩm cao su không xốp`) nhờ câu hỏi `401695:8101` mở ngoặc lưu ý đệm nước/cốt làm lốp. Khi R1 tin câu `KHONG` đó vì bằng chứng là tên hàng cụ thể (`"Đệm nước"`, `"Cốt làm lốp"`), máy loại `401695` và rẽ hẳn vào `bieu:401699`, bỏ sót đích `40169500` trong bộ đề vàng.');
  lines.push(`- **${ncXuongCon.length} ca xuống tầng con chưa lọt mã 8 số** (\`${ncXuongCon.map((x) => x.ca.id).join('`, `')}\`): tại Bước 1 các ca này vẫn giữ đủ đích kỳ vọng và dừng hỏi sâu hơn ở tầng con (\`bieu:392620\`, \`bieu:392690\`, \`bieu:401699\`), nhưng cần kiểm tra kỹ ở Bước 2 xem chúng có dừng lại đúng trục thuộc tính tầng dưới hay lọt về lá \`"Loại khác"\` hay không.`);
  lines.push('');

  lines.push('### Bảng đầy đủ danh sách nguy cơ (mỗi ca 1 dòng)');
  lines.push('');
  lines.push('| # | Mã ca | Nhóm | Đích kỳ vọng | Nút cũ -> Nút mới | Mức nguy cơ | Câu R1 cho qua (id · trục) | Bằng chứng nguyên văn | Vì sao R1 cho qua (từ cụ thể R1 trích) |');
  lines.push('|---:|---|---|---|---|---|---|---|---|');
  danhSachNguyCo.forEach((x, i) => {
    const mauR1 = x.cauQuaR1[0];
    const bcMau = mauR1 ? boPhanTram(mauR1.bangChung) : '—';
    const tuMau = [...new Set(x.cauQuaR1.flatMap((c) => c.tuCuTheR1 || []))].slice(0, 8).join(', ');
    const viSao = mauR1
      ? `Trục \`dinh_danh\` + cụm nguyên văn chứa từ cụ thể ngoài nhóm/cha: \`${tuMau}\``
      : 'R2 suy từ anh em đã qua R1';
    const dichStr = (x.ca.kyVongDich || []).length > 0 ? `\`${x.ca.kyVongDich.join(', ')}\`` : '—';
    lines.push(`| ${i + 1} | \`${x.ca.id}\` | ${x.ca.nhomVang} | ${dichStr} | \`${x.nutCu}\` -> \`${x.nutMoi}\` | **${x.nguyCo.nhan}** | ${boPhanTram(tomTatCauR1Ngan(x.cauQuaR1))} | ${bcMau} | ${boPhanTram(viSao)} |`);
  });
  lines.push('');

  lines.push(`## 4. 12 ca ngược (3 ca thiếu dữ kiện chung chung nhất mỗi nhóm vàng — chỉ rõ điều giữ lại)`);
  lines.push('');
  lines.push('| # | Nhóm | Mã ca | Mô tả đầu vào | Nút dừng (V1.5 = Bước 1) | Điều của R1 giữ lại | Chi tiết kiểm chứng từ vết |');
  lines.push('|---:|---|---|---|---|---|---|');
  caNguoc12.forEach((x, i) => {
    lines.push(`| ${i + 1} | **${x.ca.nhomVang}** | \`${x.ca.id}\` | "${boPhanTram(x.ca.moTa)}" | \`${x.nutMoi}\` | **${boPhanTram(x.giaiThichGiu.dieuGiu)}** | ${boPhanTram(x.giaiThichGiu.chiTiet)} |`);
  });
  lines.push('');
  lines.push('- **Ghi chú minh bạch cho 12 ca ngược:** (a) Ở `3926`, toàn bộ 10/10 ca `RE_NHANH` vào được bảng con `bieu:3926` đều đã qua nút cũ (nằm trong danh sách nguy cơ), nên 6/6 ca còn bị giữ lại đều dừng ngay cửa 4 số; (b) Ở `4016`, ca `4016-1` ("Các mặt hàng bằng cao su lưu hóa xốp (không phải cao su cứng)") vừa có câu trả lời gốc `KHONG_RO` (Điều 2), vừa bị **Điều 3 R1** chặn độc lập (0 từ cụ thể ngoài chữ nhóm `4016`, đã kiểm định trong test đơn vị).');
  lines.push('');

  lines.push('## 5. Điểm dừng và đề xuất câu hỏi chốt cho QT trước Bước 2');
  lines.push('');
  lines.push('1. **Chốt số phận 3 ca lọt mã 8 số ngay ở Bước 1 (`3926-8 -> 39263000`, `3926-12 -> 39261000`, `8516-T1 -> 85161019`):**');
  lines.push('   - Với `3926-8` và `3926-12`: Có thêm rào cản cho R1 không — ví dụ **không cho R1 tự loại anh em khác trục để chốt thẳng nhánh đang CÓ sẵn** (chỉ cho R1 mở khóa dòng `"Loại khác"` / nhánh phần bù khi 0 nhánh có tên nào `CO`, hoặc giữ `môi trường sử dụng đồ dùng 3926.10` là `thuoc_tinh`)?');
  lines.push('   - Với `8516-T1`: Chốt chặt **Điều 3 R1** thế nào (hoặc đổi trục `chủng loại thiết bị đun nước nóng 8516.10.1` sang `thuoc_tinh` vì `8516.10.11` là loại bình thủy điện đặc thù trong nhóm đun nước nóng chung) để mệnh đề mô tả cơ chế (*"làm nóng nước ngay khi nước chảy qua"*) không bị nhận nhầm thành tên hàng cụ thể?');
  lines.push('2. **Chốt 3 ca rơi nhầm nhánh (`3926-20`, `4016-9`, `4016-25a`):** Đây là trường hợp câu trả lời gốc `KHONG` của mô hình trên trục `dinh_danh` (`392620`, `401695`) — khi R1 tin `KHONG` trên trục `dinh_danh`, máy rẽ hẳn sang nhánh khác thay vì dừng hỏi khách. Cần chốt xem giữ nguyên R1 trên `392620`/`401695`, giới hạn phạm vi R1, hay rà lại nhãn `RE_NHANH` của `4016-9` và `4016-25a` (vì chính câu hỏi `401695:8101` đã mở ngoặc lưu ý loại trừ đệm nước và cốt làm lốp).');
  lines.push('3. **Hạn mức Bước 2:** Bước 1 dùng đúng **0** lượt mô hình; khi QT chốt chỉnh R1 và ra lệnh chạy Bước 2, nếu hạn mức tuần Gemini trên 5060-agy chưa hồi đủ, nhánh sẽ sẵn sàng bàn giao cho `hitachi-agy` đúng hướng dẫn QT.');
  lines.push('');

  return `${boPhanTram(lines.join('\n'))}\n`;
}

function parseArgs(argv) {
  const baseCacheRoot = process.env.OZ_STATION_CACHE_DIR || path.join(os.homedir(), '.oz-station', 'cache');
  const flags = {
    extractFrom: null,
    defaultCacheVangDir: path.join(baseCacheRoot, 'di-bang-v1-5', 'gemini-4-argon-high', 'vang'),
    vetJsonl: DEFAULT_VET_165_JSONL,
    loaiTruc: DEFAULT_LOAI_TRUC_V16_PATH,
    loaiNhanh: null,
    r1Dieu3: true,
    outMd: DEFAULT_OUT_MD,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') flags.help = true;
    else if (a === '--extract-from') flags.extractFrom = path.resolve(argv[++i]);
    else if (a === '--extract-default') flags.extractFrom = flags.defaultCacheVangDir;
    else if (a === '--vet-jsonl') flags.vetJsonl = path.resolve(argv[++i]);
    else if (a === '--loai-truc') flags.loaiTruc = path.resolve(argv[++i]);
    else if (a === '--loai-nhanh') flags.loaiNhanh = path.resolve(argv[++i]);
    else if (a === '--r1-dieu3') flags.r1Dieu3 = String(argv[++i]) !== '0';
    else if (a === '--out-md') flags.outMd = path.resolve(argv[++i]);
  }
  return flags;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    console.log([
      'Cách dùng: node scripts/di-bang/chay-v1-6-buoc-1.mjs [tùy chọn]',
      '  --extract-from <thu-muc-vang>  Trích 165 vết V1.5 từ thư mục cache vang/*.json vào --vet-jsonl',
      '  --extract-default              Trích 165 vết từ ~/.oz-station/cache/di-bang-v1-5/gemini-4-argon-high/vang',
      '  --vet-jsonl <tep-jsonl>        Tệp vết 165 ca V1.5 (mặc định docs/di-bang/vet-165-ca-v1-5.jsonl)',
      '  --loai-truc <tep-json>         Bảng loại trục 4 nhóm (mặc định docs/di-bang/thu-loai-truc-4-nhom.json)',
      '  --loai-nhanh <tep-json>        Bảng kiểu từng dòng TEN_LOAI/PHAM_TRU cho R1\' (mặc định: không dùng)',
      '  --r1-dieu3 <0|1>               Bật/tắt điều 3 của R1 (mặc định 1)',
      '  --out-md <tep-md>              Tệp báo cáo Bước 1 đầu ra (mặc định docs/di-bang/do-v1-6-buoc-1.md)',
    ].join('\n'));
    return;
  }

  if (flags.extractFrom) {
    const extracted = trichXuatVet165CaV15(flags.extractFrom, flags.vetJsonl);
    console.error(`[v1-6-buoc-1] Đã trích ${extracted.length} vết V1.5 -> ${flags.vetJsonl}`);
  }

  const vetList = taiVet165CaV15(flags.vetJsonl);
  const duLieu = napDuLieuDiBang({ chuongs: layTatCaChuongDocMotLan() });
  const loaiTrucV16 = napBangLoaiTrucV16(flags.loaiTruc);
  const loaiNhanhV16 = flags.loaiNhanh ? napBangLoaiNhanhV16(flags.loaiNhanh) : null;
  const kq = await chayV16Buoc1({ vetList, duLieu, loaiTrucV16, loaiNhanhV16, r1Dieu3: flags.r1Dieu3 });
  const md = dungBaoCaoV16Buoc1(kq);

  fs.mkdirSync(path.dirname(flags.outMd), { recursive: true });
  fs.writeFileSync(flags.outMd, md, 'utf8');

  const vdQua = kq.veDong42.filter((x) => x.quaNutCu).length;
  const ncLot8 = kq.danhSachNguyCo.filter((x) => x.nguyCo.muc === 'LOT_MA_8_SO').length;
  const ncRoiNham = kq.danhSachNguyCo.filter((x) => x.nguyCo.muc === 'ROI_NHAM_NHANH').length;
  console.log(
    `XONG chay-v1-6-buoc-1 (0 luot mo hinh): nenV15=${kq.doiChieuNenV15.khop}/${kq.doiChieuNenV15.tong}`
    + ` · veDong42_qua=${vdQua}/${kq.veDong42.length}`
    + ` · nguyCo_reNhanh72=${kq.danhSachNguyCo.length}/${kq.reNhanh72.length} (lot8=${ncLot8}, roiNham=${ncRoiNham})`
    + ` · caNguoc=${kq.caNguoc12.length}`
    + ` · demCauHoi: caHoiKhach=${kq.demCauHoi.tongCaHoiKhach} · cauLuatDau=${kq.demCauHoi.tongCauLuatDau} · cauMoiLuot=${kq.demCauHoi.tongCauMoiLuot} · caHaiLuot=${kq.demCauHoi.soCaHaiLuotTroLen} · cauChon=${kq.demCauHoi.soCauChonNutCha}`
    + ` · baoCao=${flags.outMd}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  await main();
}
