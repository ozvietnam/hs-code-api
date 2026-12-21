#!/usr/bin/env node
// Cổng kiểm Lượt A -> B và đánh giá độ sẵn sàng 7 trục cho kho phán quyết đa chiều (doc-phan-quyet@2).
// Dùng lại coNguyenVan và coMaHs từ cham-doc-phan-quyet.mjs để không nhân đôi logic kiểm chứng.
// CLI: node scripts/phan-quyet/danh-gia-tai-san.mjs --ket-qua=<ket-qua.jsonl> [--vao=<vao.jsonl>] [--json]
import fs from 'node:fs';
import { coNguyenVan, coMaHs } from './cham-doc-phan-quyet.mjs';
import { docCoCli, docJsonl, laTepChinh } from './chung-doc.mjs';

export const TRUC_PHAN_LOAI = Object.freeze([
  'tenChung',
  'chatLieu',
  'cauTaoThanhPhan',
  'chucNangNguyenLy',
  'noiDungCachDung',
  'thongSoGir',
  'luatVaMaVN',
]);

/**
 * Cổng chặn giữa Lượt A và Lượt B (Bước 3 trong phan-quyet-my.md):
 * lọc bỏ dữ kiện không nằm nguyên văn trong phán quyết hoặc có mã HS lọt vào giá trị mô tả
 * trước khi tốn GPU gọi Lượt B; chỉ cho vào Lượt B khi còn tối thiểu `minDuKien` dữ kiện sạch.
 */
export function locDuKienLuotA(docA, van, { minDuKien = 1 } = {}) {
  if (!docA || typeof docA !== 'object') {
    return {
      dat: false,
      docA: null,
      boDuKien: 0,
      boMaHs: 0,
      boThanhPhan: 0,
      boLyDo: 0,
      lyDo: 'Thiếu kết quả Lượt A hợp lệ.',
    };
  }
  const nguon = String(van ?? '');
  const duKienGoc = Array.isArray(docA.duKien) ? docA.duKien : [];
  const duKienSach = [];
  let boDuKien = 0;
  let boMaHs = 0;
  for (const d of duKienGoc) {
    if (!d || typeof d !== 'object') { boDuKien += 1; continue; }
    const giaTri = String(d.giaTri ?? '').trim();
    const nguyenVan = String(d.nguyenVan ?? '').trim();
    const coTrich = coNguyenVan(nguyenVan, nguon);
    const loMa = coMaHs(giaTri);
    if (coTrich && giaTri && !loMa) {
      duKienSach.push({ ...d, giaTri, nguyenVan });
    } else {
      boDuKien += 1;
      if (loMa) boMaHs += 1;
    }
  }

  const tpGoc = Array.isArray(docA.thanhPhan) ? docA.thanhPhan : [];
  const tpSach = [];
  let boThanhPhan = 0;
  for (const c of tpGoc) {
    if (!c || typeof c !== 'object') { boThanhPhan += 1; continue; }
    const lo = coMaHs(c.ten) || coMaHs(c.vatLieu);
    const coTrich = coNguyenVan(c.nguyenVan, nguon);
    if (coTrich && !lo) tpSach.push(c);
    else { boThanhPhan += 1; if (lo) boMaHs += 1; }
  }

  const ldGoc = Array.isArray(docA.lyDoNguyenVan) ? docA.lyDoNguyenVan : [];
  const ldSach = ldGoc.filter((s) => coNguyenVan(s, nguon));
  const boLyDo = ldGoc.length - ldSach.length;

  const nguong = Math.max(1, Math.floor(Number(minDuKien) || 1));
  const dat = duKienSach.length >= nguong;
  return {
    dat,
    docA: { ...docA, duKien: duKienSach, thanhPhan: tpSach, lyDoNguyenVan: ldSach },
    boDuKien,
    boMaHs,
    boThanhPhan,
    boLyDo,
    lyDo: dat ? 'Đủ dữ kiện nguyên văn sạch cho Lượt B.' : `Chỉ còn ${duKienSach.length} dữ kiện đạt nguyên văn (cần ${nguong}).`,
  };
}

/**
 * Đánh giá mức độ sẵn sàng đưa vào kho tri thức đa chiều (ASSET_READY vs QUARANTINE_REVIEW).
 * Truyền `van = ''` khi chỉ cần soát lộ mã HS và độ phủ 7 trục; truyền `van` gốc để soát kèm nguyên văn.
 */
export function danhGiaTaiSan(banGhiHoacDong, van = '') {
  const laDongLoi = banGhiHoacDong && typeof banGhiHoacDong === 'object' && !banGhiHoacDong.banGhi && (banGhiHoacDong.loi || 'banGhi' in banGhiHoacDong);
  const b = laDongLoi ? null : (banGhiHoacDong?.banGhi || banGhiHoacDong);
  if (!b || typeof b !== 'object') {
    return { muc: 'QUARANTINE_REVIEW', soTruc: 0, tongTruc: TRUC_PHAN_LOAI.length, trucCo: [], thieuTruc: [...TRUC_PHAN_LOAI], duKienSach: 0, lyDo: ['THIEU_BAN_GHI'] };
  }
  const lyDo = [];
  const vanChu = String(van ?? '');
  let duKienDung;
  let tpDung;
  if (vanChu) {
    const k = locDuKienLuotA(b, vanChu, { minDuKien: 1 });
    if (k.boDuKien > 0 || k.boThanhPhan > 0) lyDo.push(`LOAI_DU_KIEN:${k.boDuKien + k.boThanhPhan}`);
    duKienDung = k.docA.duKien;
    tpDung = k.docA.thanhPhan;
  } else {
    duKienDung = (Array.isArray(b.duKien) ? b.duKien : []).filter((d) => d && !coMaHs(d.giaTri));
    const lech = (Array.isArray(b.duKien) ? b.duKien.length : 0) - duKienDung.length;
    if (lech > 0) lyDo.push(`LO_MA_HS_DU_KIEN:${lech}`);
    tpDung = (Array.isArray(b.thanhPhan) ? b.thanhPhan : []).filter((c) => c && !coMaHs(c.ten) && !coMaHs(c.vatLieu));
    const lechTp = (Array.isArray(b.thanhPhan) ? b.thanhPhan.length : 0) - tpDung.length;
    if (lechTp > 0) lyDo.push(`LO_MA_HS_THANH_PHAN:${lechTp}`);
  }

  if (coMaHs(b.tenChungEn) || coMaHs(b.tenChungVi)) lyDo.push('LO_MA_HS_TEN_HANG');
  if (duKienDung.length === 0) lyDo.push('KHONG_DU_KIEN_SACH');
  if (b.canSoat) lyDo.push(`CAN_SOAT:${b.canSoat}`);

  const truong = new Set(duKienDung.map((f) => String(f?.truong || '').trim()));
  const trucCo = [];
  if (String(b.tenChungEn || '').trim() && String(b.tenChungVi || '').trim() && !coMaHs(b.tenChungEn) && !coMaHs(b.tenChungVi)) trucCo.push('tenChung');
  if ((Array.isArray(b.chatLieuChinhVi) && b.chatLieuChinhVi.length > 0) || truong.has('chatLieu')) trucCo.push('chatLieu');
  if (tpDung.length > 0 || truong.has('cauTao') || truong.has('thanhPhan')) trucCo.push('cauTaoThanhPhan');
  if (truong.has('chucNangChinh') || truong.has('nguyenLyHoatDong')) trucCo.push('chucNangNguyenLy');
  if (truong.has('noiDung') || truong.has('cachDung')) trucCo.push('noiDungCachDung');
  if (truong.has('kichThuoc') || truong.has('congSuatDienAp') || (Array.isArray(b.gir) && b.gir.length > 0)) trucCo.push('thongSoGir');
  if (String(b.maVN || '').trim() && Array.isArray(b.traLoi) && b.traLoi.some((t) => t?.traLoi === 'co' || t?.traLoi === 'khong')) trucCo.push('luatVaMaVN');

  const coSet = new Set(trucCo);
  const thieuTruc = TRUC_PHAN_LOAI.filter((x) => !coSet.has(x));
  const muc = lyDo.length === 0 && trucCo.length >= 3 ? 'ASSET_READY' : 'QUARANTINE_REVIEW';
  return { muc, soTruc: trucCo.length, tongTruc: TRUC_PHAN_LOAI.length, trucCo, thieuTruc, duKienSach: duKienDung.length, lyDo };
}

export function tongHopTaiSan(dsKetQua, { dsVao = null } = {}) {
  const theoId = dsVao ? new Map(dsVao.map((x) => [x.id, x.van || ''])) : null;
  const kq = { tong: 0, sanSang: 0, cachLy: 0, tongTruc: 0, theoTruc: Object.fromEntries(TRUC_PHAN_LOAI.map((k) => [k, 0])), mauCachLy: [] };
  for (const dong of dsKetQua) {
    kq.tong += 1;
    const dg = danhGiaTaiSan(dong, theoId ? (theoId.get(dong.id) || '') : '');
    if (dg.muc === 'ASSET_READY') kq.sanSang += 1;
    else {
      kq.cachLy += 1;
      if (kq.mauCachLy.length < 10) kq.mauCachLy.push({ id: dong.id || null, lyDo: dg.lyDo, soTruc: dg.soTruc });
    }
    kq.tongTruc += dg.soTruc;
    for (const tr of dg.trucCo) kq.theoTruc[tr] = (kq.theoTruc[tr] || 0) + 1;
  }
  kq.trucTrungBinh = kq.tong ? Math.round((kq.tongTruc / kq.tong) * 100) / 100 : 0;
  return kq;
}

if (laTepChinh(import.meta.url)) {
  const t = docCoCli();
  if (typeof t['ket-qua'] !== 'string' || !fs.existsSync(t['ket-qua'])) {
    console.error('Dùng: node scripts/phan-quyet/danh-gia-tai-san.mjs --ket-qua=<ket-qua.jsonl> [--vao=<vao.jsonl>] [--json]');
    process.exit(2);
  }
  if (t.vao !== undefined && (typeof t.vao !== 'string' || !fs.existsSync(t.vao))) {
    console.error(`--vao trỏ tới tệp không tồn tại: ${t.vao}`);
    process.exit(2);
  }
  const dsKetQua = docJsonl(t['ket-qua']);
  const dsVao = typeof t.vao === 'string' ? docJsonl(t.vao) : null;
  const kq = tongHopTaiSan(dsKetQua, { dsVao });
  if (t.json) console.log(JSON.stringify(kq));
  else console.log(`tổng ${kq.tong} | ASSET_READY ${kq.sanSang} | QUARANTINE_REVIEW ${kq.cachLy} | trung bình ${kq.trucTrungBinh}/${TRUC_PHAN_LOAI.length} trục`);
}
