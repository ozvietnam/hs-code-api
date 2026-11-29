#!/usr/bin/env node
// scripts/di-bang/di-bang.mjs — Máy đi bảng thử 4 -> 6 -> 8 theo dữ liệu doc-mot-lan + lớp dẫn đường M-84 (M-83, V1.1).
// Không chạm lib/, api/, data/.
// V1.1 (ADR-0012):
//   1. Cổng máy kiểm bằng chứng nguyên văn (bangChung) trên mọi câu CO/KHONG; không khớp đầu vào -> máy đổi thành KHONG_RO.
//   2. Cửa vào gọi trực tiếp lib/tim-truoc.js (timTruoc), không sửa lib/.
//   3. Điều kiện THAM_CHIEU (data/ho-so-ma/lop-di-bang/ hoặc suy từ chữ luật) KHÔNG hỏi mô hình: máy đi sang nút đích hỏi câu DU_KIEN.
//   4. Gom câu dữ kiện 1 lượt mỗi nút (chunkSize = 100) và đo thời gian mỗi ca.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  napBieuMeta,
  chiaVeDieuKien,
  danhGiaCongThuc,
  doBangAnhEm,
  phanXuCapGiaiChong,
} from '../ho-so-ma/bang-anh-em.mjs';

const require = createRequire(import.meta.url);
const G = require('../../lib/ho-so-ma/ghep.js');
const { timTruoc } = require('../../lib/tim-truoc.js');
const danChieu = require('../../lib/do-thi/dan-chieu.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const CHUONG_MAC_DINH = ['39', '40', '84', '85', '94'];

const DEFAULT_BRAIN_ROOT = process.env.ANTIGRAVITY_BRAIN_ROOT
  || path.join(process.env.USERPROFILE || process.env.HOME || '', '.gemini', 'antigravity', 'brain');

const BANG_PHAN_CHUONG = [
  ['I', ['01', '02', '03', '04', '05']],
  ['II', ['06', '07', '08', '09', '10', '11', '12', '13', '14']],
  ['III', ['15']],
  ['IV', ['16', '17', '18', '19', '20', '21', '22', '23', '24']],
  ['V', ['25', '26', '27']],
  ['VI', ['28', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38']],
  ['VII', ['39', '40']],
  ['VIII', ['41', '42', '43']],
  ['IX', ['44', '45', '46']],
  ['X', ['47', '48', '49']],
  ['XI', ['50', '51', '52', '53', '54', '55', '56', '57', '58', '59', '60', '61', '62', '63']],
  ['XII', ['64', '65', '66', '67']],
  ['XIII', ['68', '69', '70']],
  ['XIV', ['71']],
  ['XV', ['72', '73', '74', '75', '76', '78', '79', '80', '81', '82', '83']],
  ['XVI', ['84', '85']],
  ['XVII', ['86', '87', '88', '89']],
  ['XVIII', ['90', '91', '92']],
  ['XIX', ['93']],
  ['XX', ['94', '95', '96']],
  ['XXI', ['97']],
];
const PHAN_SANG_CHUONG = new Map(BANG_PHAN_CHUONG.map(([p, ds]) => [p, new Set(ds)]));

const RE_NUT_DICH = /^(?:bieu:\d{4,8}|chuong:\d{2}(?::pc:[IVX]+)?|phan:[IVX]+)$/;
const RE_THAM_CHIEU_PHAN_BU = /(?:chi\s+tiết\s+hoặc\s+ghi\s+ở\s+nơi\s+khác|nhóm\s+trước\s+của\s+Chương|Chương\s+khác\s+(?:của|trong)\s+Danh\s+mục|thuộc\s+bất\s+kỳ\s+mục\s+nào\s+của\s+Chú\s+giải)/iu;
const RE_LOAI_TRU_CHUYEN_HUONG = /(?:không\s+bao\s+gồm|loại\s+trừ|trừ\s+(?:các|những|loại)|phân\s+loại\s+(?:vào|ở|trong|theo)|xếp\s+(?:vào|ở|trong)|thuộc\s+(?:các\s+)?(?:nhóm|phân\s+nhóm|chương|phần)|xem\s+(?:nhóm|phân\s+nhóm|chương|phần)|\((?:nhóm|chương|phần|xem)\s+)/iu;

function docJsonlAnToan(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    out.push(JSON.parse(t));
  }
  return out;
}

export function chuanHoaChuoiKhop(s) {
  return String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function ghepDauVaoKhach(moTa, thongSo = null) {
  const parts = [String(moTa || '').trim()];
  if (typeof thongSo === 'string' && thongSo.trim()) {
    parts.push(thongSo.trim());
  } else if (thongSo && typeof thongSo === 'object') {
    for (const [k, v] of Object.entries(thongSo)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        parts.push(`${k}: ${String(v).trim()}`);
      }
    }
  }
  return chuanHoaChuoiKhop(parts.filter(Boolean).join(' ; '));
}

function taoKhoNutTuLuatGoc(luatDir) {
  const allNodes = [];
  for (const f of ['phan.jsonl', 'chuong.jsonl', 'bieu.jsonl', 'gir.jsonl']) {
    const rows = docJsonlAnToan(path.join(luatDir, f));
    for (const r of rows) if (r?.id) allNodes.push(r);
  }
  return danChieu.taoKhoNut(allNodes);
}

function chuanHoaDichTho(raw, boiCanhId, khoNut) {
  const out = new Set();
  const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
  for (const item of list) {
    const s = String(item || '').trim();
    if (!s) continue;
    for (const part of s.split(/\s*[|,]\s*/)) {
      const p = part.trim();
      if (!p) continue;
      if (RE_NUT_DICH.test(p) && khoNut.tatCa.has(p)) {
        out.add(p);
        continue;
      }
      const dc = danChieu.rutDanChieuCau(p, { id: boiCanhId || '', khoNut });
      for (const c of dc.canh || []) {
        if (RE_NUT_DICH.test(c.den) && khoNut.tatCa.has(c.den)) out.add(c.den);
      }
    }
  }
  return [...out];
}

function tachDichTuChuLuat(text, idCau, khoNut) {
  if (!text || typeof text !== 'string') return [];
  const dc = danChieu.rutDanChieuCau(text, { id: idCau || '', khoNut });
  const out = new Set();
  for (const c of dc.canh || []) {
    if (RE_NUT_DICH.test(c.den) && khoNut.tatCa.has(c.den)) out.add(c.den);
  }
  return [...out];
}

function suyNutTuIdCauKhacNhom(idCau, nutHienTai, khoNut) {
  const m = /^(?:bieu|nhom|pn):(\d{4,8})(?::|#)/.exec(String(idCau || ''));
  if (!m) return null;
  const cand = `bieu:${m[1]}`;
  if (cand !== nutHienTai && khoNut.tatCa.has(cand)) return cand;
  const nhom4 = `bieu:${m[1].slice(0, 4)}`;
  if (nhom4 !== nutHienTai && khoNut.tatCa.has(nhom4)) return nhom4;
  return null;
}

/**
 * Dự phòng tất định khi một chương chưa có data/ho-so-ma/lop-di-bang/<ch>/dich.jsonl trên đĩa:
 * tự suy THAM_CHIEU + dich từ chuong.json (chuongDich) và dẫn chiếu chữ luật (lib/do-thi/dan-chieu.js).
 */
function suyThamChieuChuongDuPhong(chStr, dmlDir, dkRows, khoNut) {
  const out = new Map();
  const chFile = path.join(dmlDir, 'chuong.json');
  const chMap = new Map();
  if (fs.existsSync(chFile)) {
    try {
      const chuongDoc = JSON.parse(fs.readFileSync(chFile, 'utf8'));
      for (const lt of chuongDoc.loaiTru || []) {
        const raw = lt.chuongDich !== undefined ? lt.chuongDich : lt.dich;
        const dichs = chuanHoaDichTho(raw, `chuong:${chStr}`, khoNut);
        if (!dichs.length) continue;
        for (const cc of lt.canCu || []) {
          const idCau = cc.idCau || cc.nguon;
          if (!idCau) continue;
          if (!chMap.has(idCau)) chMap.set(idCau, new Set());
          for (const d of dichs) chMap.get(idCau).add(d);
        }
      }
    } catch { /* ignore */ }
  }

  for (const r of dkRows) {
    if (r.loai !== 'DIEU_KIEN' || r.ve !== 0) continue;
    const filterValid = (arr) => [...new Set(arr)].filter((d) => d !== r.nut && RE_NUT_DICH.test(d) && khoNut.tatCa.has(d));
    if (!r.phu) {
      const trichDich = filterValid(tachDichTuChuLuat(r.trich, r.nguon, khoNut));
      const laLoaiTruPhuFalse = trichDich.length > 0 && /(?:không\s+áp\s+dụng|không\s+bao\s+gồm|loại\s+trừ)/iu.test(r.trich || '');
      out.set(r.id, {
        id: r.id,
        nut: r.nut,
        dich: laLoaiTruPhuFalse ? trichDich : [],
        loaiCau: laLoaiTruPhuFalse ? 'THAM_CHIEU' : 'DU_KIEN',
        cachLay: 'DU_PHONG_CHU_LUAT',
        laThamChieuPhanBu: false,
      });
      continue;
    }

    const fromCh = chMap.has(r.nguon) ? [...chMap.get(r.nguon)] : [];
    const fromTrich = tachDichTuChuLuat(r.trich, r.nguon, khoNut);
    const nutTuNguon = suyNutTuIdCauKhacNhom(r.nguon, r.nut, khoNut);
    const fromNguon = (nutTuNguon && nutTuNguon.slice(5, 9) !== String(r.nut || '').slice(5, 9)) ? [nutTuNguon] : [];
    const moArr = Array.isArray(r.moNguon) ? r.moNguon : (r.moNguon ? [r.moNguon] : []);
    const fromMo = [];
    for (const mid of moArr) {
      if (chMap.has(mid)) fromMo.push(...chMap.get(mid));
      const nMo = suyNutTuIdCauKhacNhom(mid, r.nut, khoNut);
      if (nMo && nMo.slice(5, 9) !== String(r.nut || '').slice(5, 9)) fromMo.push(nMo);
    }

    const merged = filterValid([...fromCh, ...fromTrich, ...fromNguon, ...fromMo]);
    if (merged.length > 0 && (fromCh.length > 0 || RE_LOAI_TRU_CHUYEN_HUONG.test(r.trich || '') || fromNguon.length > 0)) {
      out.set(r.id, {
        id: r.id,
        nut: r.nut,
        dich: merged,
        loaiCau: 'THAM_CHIEU',
        cachLay: fromCh.length > 0 ? 'DU_PHONG_CHUONG_DICH' : 'DU_PHONG_CHU_LUAT',
        laThamChieuPhanBu: false,
      });
    } else {
      out.set(r.id, {
        id: r.id,
        nut: r.nut,
        dich: [],
        loaiCau: 'DU_KIEN',
        cachLay: 'DU_PHONG_CHU_LUAT',
        laThamChieuPhanBu: false,
      });
    }
  }
  return out;
}

export function napDuLieuDiBang({
  chuongs = CHUONG_MAC_DINH,
  gocRepo = REPO_ROOT,
  lopDiBangDir = null,
} = {}) {
  const luatDir = path.join(gocRepo, 'data', 'luat-goc');
  const hoSoDir = path.join(gocRepo, 'data', 'ho-so-ma');
  const cay = G.napLuat(luatDir);
  const bieuMeta = napBieuMeta(luatDir);
  const khoNut = taoKhoNutTuLuatGoc(luatDir);

  const lopDirChinh = lopDiBangDir && fs.existsSync(lopDiBangDir)
    ? lopDiBangDir
    : (fs.existsSync(path.join(hoSoDir, 'lop-di-bang')) ? path.join(hoSoDir, 'lop-di-bang') : null);

  const bangTheoCha = new Map();
  const dkTheoId = new Map();
  const dkTheoNut = new Map();
  const giaiChongTheoNut = new Map();
  const nguongTheoId = new Map();
  const nhom4CoTrongKho = new Set();
  const lopDichTheoId = new Map();
  const phanTuTheoId = new Map();
  const cauKhachTheoChaTruc = new Map();
  const nhomPhanBuSet = new Set();
  const nguonLopTheoChuong = {};

  function chuanHoaPhanTu(rawList) {
    if (!Array.isArray(rawList) || rawList.length <= 1) return null;
    const out = [];
    for (const pt of rawList) {
      if (!pt || typeof pt !== 'object') continue;
      const cau = String(pt.cau || pt.cauHoi || pt.trich || '').trim();
      const trich = String(pt.trich || pt.canCu || '').trim();
      if (!cau) continue;
      out.push({ cau, trich });
    }
    return out.length > 1 ? out : null;
  }

  for (const ch of chuongs) {
    const chStr = String(ch).padStart(2, '0');
    const dmlDir = path.join(hoSoDir, 'doc-mot-lan', chStr);
    if (!fs.existsSync(dmlDir)) continue;

    const dkRows = docJsonlAnToan(path.join(dmlDir, 'dieu-kien.jsonl'));
    for (const r of dkRows) {
      if (r.loai === 'DIEU_KIEN') {
        dkTheoId.set(r.id, r);
        if (!dkTheoNut.has(r.nut)) dkTheoNut.set(r.nut, []);
        dkTheoNut.get(r.nut).push(r);
        const m4 = /^bieu:(\d{4})$/.exec(r.nut || '');
        if (m4) nhom4CoTrongKho.add(m4[1]);
      } else if (r.loai === 'GIAI_CHONG') {
        if (!giaiChongTheoNut.has(r.nut)) giaiChongTheoNut.set(r.nut, []);
        giaiChongTheoNut.get(r.nut).push(r);
      }
    }

    const bangRows = docJsonlAnToan(path.join(dmlDir, 'bang-anh-em.jsonl'));
    for (const b of bangRows) {
      bangTheoCha.set(b.cha, b);
      const m4 = /^bieu:(\d{4})$/.exec(b.cha || '');
      if (m4) nhom4CoTrongKho.add(m4[1]);
    }

    const ngRows = docJsonlAnToan(path.join(hoSoDir, 'nguong', `${chStr}.jsonl`));
    for (const n of ngRows) {
      if (n?.id) nguongTheoId.set(n.id, n);
    }

    // Nạp lớp dẫn đường M-84 (dich.jsonl + cau-khach.jsonl + dữ liệu nguyên tử M-84b phanTu nếu có)
    const dichPath = lopDirChinh ? path.join(lopDirChinh, chStr, 'dich.jsonl') : null;
    if (dichPath && fs.existsSync(dichPath)) {
      nguonLopTheoChuong[chStr] = 'lop-di-bang';
      for (const row of docJsonlAnToan(dichPath)) {
        if (!row?.id) continue;
        const pt = chuanHoaPhanTu(row.phanTu);
        if (pt) phanTuTheoId.set(row.id, pt);
        lopDichTheoId.set(row.id, {
          id: row.id,
          nut: row.nut,
          dich: Array.isArray(row.dich) ? row.dich : [],
          loaiCau: row.loaiCau === 'THAM_CHIEU' ? 'THAM_CHIEU' : 'DU_KIEN',
          cachLay: row.cachLay || 'LOP_DI_BANG',
          laThamChieuPhanBu: false,
          ...(pt ? { phanTu: pt } : {}),
        });
      }
      // Quét bổ sung tệp tách phần tử nguyên tử M-84b nếu tách file riêng (nguyen-tu.jsonl / phan-tu.jsonl / du-kien.jsonl)
      for (const fnPt of ['nguyen-tu.jsonl', 'phan-tu.jsonl', 'du-kien.jsonl']) {
        const ptPath = path.join(lopDirChinh, chStr, fnPt);
        if (!fs.existsSync(ptPath)) continue;
        for (const row of docJsonlAnToan(ptPath)) {
          if (!row?.id) continue;
          const pt = chuanHoaPhanTu(row.phanTu);
          if (!pt) continue;
          phanTuTheoId.set(row.id, pt);
          const cur = lopDichTheoId.get(row.id);
          if (cur) {
            cur.phanTu = pt;
          } else {
            lopDichTheoId.set(row.id, {
              id: row.id,
              nut: row.nut || '',
              dich: [],
              loaiCau: 'DU_KIEN',
              cachLay: 'LOP_DI_BANG_PHAN_TU',
              laThamChieuPhanBu: false,
              phanTu: pt,
            });
          }
        }
      }
      const ckPath = path.join(lopDirChinh, chStr, 'cau-khach.jsonl');
      for (const row of docJsonlAnToan(ckPath)) {
        if (row?.cha && row?.truc) {
          cauKhachTheoChaTruc.set(`${row.cha}|${row.truc}`, row);
        }
      }
    } else {
      nguonLopTheoChuong[chStr] = 'du-phong-chu-luat';
      const fallbackMap = suyThamChieuChuongDuPhong(chStr, dmlDir, dkRows, khoNut);
      for (const [id, entry] of fallbackMap.entries()) {
        lopDichTheoId.set(id, entry);
      }
    }

    // Thăng cấp mệnh đề phần bù toàn biểu (vd 3926:8103, 4016:8105, 3924:8106) sang THAM_CHIEU
    // để tuyệt đối không đẩy câu siêu pháp lý toàn Danh mục cho LLM trả lời.
    for (const r of dkRows) {
      if (r.loai !== 'DIEU_KIEN' || r.ve !== 0 || r.phu !== true) continue;
      const cur = lopDichTheoId.get(r.id);
      const vanBan = `${r.cauHoi || ''} ${r.trich || ''}`;
      if (RE_THAM_CHIEU_PHAN_BU.test(vanBan) && (!cur || cur.loaiCau !== 'THAM_CHIEU' || cur.dich.length === 0)) {
        lopDichTheoId.set(r.id, {
          id: r.id,
          nut: r.nut,
          dich: cur?.dich || [],
          loaiCau: 'THAM_CHIEU',
          cachLay: 'THAM_CHIEU_PHAN_BU',
          laThamChieuPhanBu: true,
        });
        const m4 = /^bieu:(\d{4})$/.exec(r.nut || '');
        if (m4) nhomPhanBuSet.add(m4[1]);
      }
    }
  }

  function tenNut(nutId) {
    return bieuMeta.get(nutId)?.ten || cay.theoId.get(nutId)?.ten || nutId;
  }

  const boiCanhTruc = dungBoiCanhTruc(bangTheoCha, dkTheoId, dkTheoNut, lopDichTheoId);

  return {
    gocRepo,
    chuongs: chuongs.map((c) => String(c).padStart(2, '0')).filter((c) => nguonLopTheoChuong[c]),
    bangTheoCha,
    dkTheoId,
    dkTheoNut,
    giaiChongTheoNut,
    nguongTheoId,
    nhom4CoTrongKho,
    lopDichTheoId,
    phanTuTheoId,
    cauKhachTheoChaTruc,
    nhomPhanBuSet,
    nguonLopTheoChuong,
    lopDirChinh,
    boiCanhTruc,
    cay,
    bieuMeta,
    tenNut,
  };
}

let timTruocMutex = Promise.resolve();

function voiKhoaTimTruoc(fn) {
  const run = timTruocMutex.then(fn, fn);
  timTruocMutex = run.then(() => {}, () => {});
  return run;
}

/**
 * Cửa vào ứng viên 4 số theo ADR-0012: gọi trực tiếp lib/tim-truoc.js (không sửa lib/).
 * Bật kèm HS_TIM_TRUOC=do-thi và HS_TIM_CGCT=1 (hai cờ đã khai trong data/luat/bang-co.json)
 * dưới khóa tuần tự voiKhoaTimTruoc để chạy song song không bao giờ rò biến môi trường.
 */
export async function chonUngVien4So(moTa, duLieu, { thongSo = null, maxUngVien = 6 } = {}) {
  const tt = await voiKhoaTimTruoc(async () => {
    const prevTimTruoc = process.env.HS_TIM_TRUOC;
    const prevTimCgct = process.env.HS_TIM_CGCT;
    try {
      process.env.HS_TIM_TRUOC = 'do-thi';
      process.env.HS_TIM_CGCT = '1';
      const raw = { tenHang: String(moTa || '') };
      if (typeof thongSo === 'string' && thongSo.trim()) {
        raw.customerDescription = thongSo.trim();
      } else if (thongSo && typeof thongSo === 'object') {
        Object.assign(raw, thongSo);
      }
      return await timTruoc(raw);
    } finally {
      if (prevTimTruoc === undefined) delete process.env.HS_TIM_TRUOC;
      else process.env.HS_TIM_TRUOC = prevTimTruoc;
      if (prevTimCgct === undefined) delete process.env.HS_TIM_CGCT;
      else process.env.HS_TIM_CGCT = prevTimCgct;
    }
  });

  const rawList = [
    ...(tt?.tomTat?.nhom || []),
    ...((tt?.mucRong || []).map((m) => m?.nhom)),
    ...(tt?.tomTat?.deNham || []),
  ];
  const seen = new Set();
  const timTruocTop = [];
  const ungVienTrongKho = [];
  const ungVienNgoaiKho = [];

  for (const item of rawList) {
    const ma4 = String(item || '').replace(/\D/g, '').slice(0, 4);
    if (ma4.length !== 4 || seen.has(ma4)) continue;
    seen.add(ma4);
    timTruocTop.push(ma4);
    if (duLieu.nhom4CoTrongKho.has(ma4)) {
      if (ungVienTrongKho.length < maxUngVien) ungVienTrongKho.push(ma4);
    } else {
      ungVienNgoaiKho.push(ma4);
    }
  }

  return {
    ungVienTrongKho,
    ungVienNgoaiKho,
    timTruocTop,
    trangThaiTimTruoc: tt?.tomTat?.trangThai || 'KHONG_RO',
  };
}

function chuanCauTraLoi(val) {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return chuanCauTraLoi(val.traLoi ?? val.answer ?? val.ketQua);
  }
  if (val === true) return 'CO';
  if (val === false) return 'KHONG';
  const s = String(val || '').trim().toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D');
  if (s === 'CO' || s === 'YES' || s === 'TRUE' || s === '1') return 'CO';
  if (s === 'KHONG' || s === 'NO' || s === 'FALSE' || s === '0') return 'KHONG';
  return 'KHONG_RO';
}

const RE_PHU_DINH_TRUC_TIEP = /(?:^|[\s,.;:()/"'–-])(không|chưa|trừ|ngoại trừ|phi|miễn|chẳng|without|non-|not)(?=$|[\s,.;:()/"'–-])/i;

const TU_HU_PHU_DINH = new Set([
  'các', 'những', 'loại', 'sản', 'phẩm', 'hàng', 'hóa', 'hoá', 'dùng', 'cho', 'trong',
  'của', 'bằng', 'thuộc', 'thiết', 'bị', 'dụng', 'cụ', 'theo', 'hoặc', 'với', 'hay',
  'được', 'làm', 'khác', 'phải', 'tại', 'trên', 'dưới', 'cùng', 'như', 'một', 'hai',
  'phân', 'nhóm', 'chương', 'phần', 'mục', 'điều', 'kiện', 'chỉ', 'và', 'để', 'có', 'là',
]);

const RE_TIEN_TO_CHUNG_TAP = /^(?:các loại|loại|dụng cụ điện|thiết bị điện|hàng hóa thuộc|hàng hoá thuộc|sản phẩm|các sản phẩm)\s+/i;

function themCumSanh(outSet, raw) {
  const s = chuanHoaChuoiKhop(raw).toLowerCase();
  if (s.length >= 2) outSet.add(s);
}

/**
 * Trích tập cụm chữ chuẩn hóa từ dk.tap và dk.trich để kiểm bằng chứng câu nhánh theo trục (M-83 V1.2).
 */
export function tachCumTrucTuDk(dk) {
  const out = new Set();
  if (!dk) return [];
  for (const rawItem of dk.tap || []) {
    const s = chuanHoaChuoiKhop(rawItem).toLowerCase();
    if (s.length < 2) continue;
    themCumSanh(out, s);
    const noParen = chuanHoaChuoiKhop(s.replace(/\([^)]*\)/g, ' '));
    if (noParen.length >= 3) themCumSanh(out, noParen);
    for (const m of s.matchAll(/\(([^)]{3,})\)/g)) {
      const inner = chuanHoaChuoiKhop(m[1]);
      if (inner.length >= 3 && !/^ví dụ\b/i.test(inner)) themCumSanh(out, inner);
    }
    for (const part of noParen.split(/\s*(?:,|;|\bhoặc\b|\bhay\b|\bvà\b)\s*/i)) {
      const p = chuanHoaChuoiKhop(part);
      if (p.length >= 3) {
        themCumSanh(out, p);
        const stripped = chuanHoaChuoiKhop(p.replace(RE_TIEN_TO_CHUNG_TAP, ''));
        if (stripped.length >= 4 && stripped !== p) themCumSanh(out, stripped);
      }
    }
  }
  const rawTrich = chuanHoaChuoiKhop(
    String(dk.trich || '')
      .replace(/^[-–—+\s()*0-9a-z.)]+(?=\p{L})/iu, '')
      .replace(/[:;.]+$/, ''),
  ).toLowerCase();
  if (rawTrich.length >= 3 && rawTrich.length <= 80) {
    themCumSanh(out, rawTrich);
    const noParenTr = chuanHoaChuoiKhop(rawTrich.replace(/\([^)]*\)/g, ' '));
    if (noParenTr.length >= 4) themCumSanh(out, noParenTr);
  }
  return [...out];
}

const TU_CHUNG_CUA_NHOM = new Set([
  'bộ phận', 'máy móc', 'thiết bị', 'máy móc hoặc thiết bị', 'sản phẩm',
  'hàng hóa', 'hàng hoá', 'điện', 'gia dụng', 'vật liệu',
]);

function dungBoiCanhTruc(bangTheoCha, dkTheoId, dkTheoNut = new Map(), lopDichTheoId = new Map()) {
  const chaCuaNutCon = new Map();
  const cumTheoChaTruc = new Map();
  for (const [cha, bang] of bangTheoCha.entries()) {
    for (const ae of bang.anhEm || []) {
      chaCuaNutCon.set(ae.nut, cha);
      const ids = new Set();
      thuThapDkIdsTuCongThuc(ae?.congThuc, ids);
      for (const id of ids) {
        const dk = dkTheoId.get(id);
        if (!dk?.truc || (dk.ve === 0 && dk.phu === true)) continue;
        const key = `${cha}|${dk.truc}`;
        if (!cumTheoChaTruc.has(key)) cumTheoChaTruc.set(key, new Map());
        const byAe = cumTheoChaTruc.get(key);
        if (!byAe.has(ae.nut)) byAe.set(ae.nut, new Set());
        const setAe = byAe.get(ae.nut);
        for (const cum of tachCumTrucTuDk(dk)) setAe.add(cum);
      }
    }
  }

  // Chỉ mục cửa nhóm 4 số cho V1.3:
  // (1) các vế ve >= 1 cùng truc trong chính nhóm 4 số (vd 9405:8201 / 8202 / 8204 trên loaiDoiTuong9405);
  // (2) các cụm đặc thù (>= 4 ký tự, bỏ từ chung) của từng nhóm 4 số để làm trục cạnh tranh giữa ungVien4So.
  const cumTheoNhom4Truc = new Map();
  const cumDacThuTheoNhom4 = new Map();
  for (const [nut, dks] of dkTheoNut.entries()) {
    const m4 = /^bieu:(\d{4})$/.exec(nut || '');
    if (!m4) continue;
    const ma4 = m4[1];
    const setNhom4 = new Set();
    for (const dk of dks) {
      if (lopDichTheoId.get(dk.id)?.loaiCau === 'THAM_CHIEU') continue;
      if (dk.ve === 0 && dk.phu === true) continue;
      const cums = tachCumTrucTuDk(dk);
      for (const c of cums) {
        if (c.length >= 4 && !TU_CHUNG_CUA_NHOM.has(c)) setNhom4.add(c);
      }
      if (dk.truc && (dk.ve || 0) >= 1) {
        const key4 = `${nut}|${dk.truc}`;
        if (!cumTheoNhom4Truc.has(key4)) cumTheoNhom4Truc.set(key4, new Map());
        const byId = cumTheoNhom4Truc.get(key4);
        byId.set(dk.id, new Set(cums));
      }
    }
    cumDacThuTheoNhom4.set(ma4, setNhom4);
  }

  return { chaCuaNutCon, cumTheoChaTruc, cumTheoNhom4Truc, cumDacThuTheoNhom4 };
}

function khopPhuDinhTrucTiep(bcLow, ownPhrases) {
  const bcBoTuyChon = bcLow.replace(/\b(?:có\s+hoặc\s+không|đã\s+hoặc\s+chưa)\b/gu, ' ');
  if (!RE_PHU_DINH_TRUC_TIEP.test(bcBoTuyChon)) return false;
  for (const p of ownPhrases) {
    if (p.length >= 3 && bcLow.includes(p)) return true;
  }
  // Cho phép ghép từ khóa nội dung >= 3 ký tự của tap/trich đi kèm từ phủ định (vd "không chống cháy" cho "chống cháy", "không phải đồ vệ sinh y tế" cho "vệ sinh")
  const tokens = new Set();
  for (const p of ownPhrases) {
    for (const w of p.split(/[^\p{L}\p{N}-]+/u)) {
      const t = w.trim().toLowerCase();
      if (t.length >= 3 && !TU_HU_PHU_DINH.has(t)) tokens.add(t);
    }
  }
  for (const t of tokens) {
    const reTok = new RegExp(`(?:^|[^\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'u');
    if (reTok.test(bcLow)) return true;
  }
  return false;
}

/**
 * Cổng máy kiểm bằng chứng nguyên văn (M-83 V1.1 + V1.2):
 * - V1.1: Mọi câu CO hoặc KHONG phải kèm bangChung khớp chuỗi con nguyên văn đầu vào; ngưỡng số phải có chữ số.
 * - V1.2: Riêng câu nhánh có trục trong bảng con (không phải cửa 4 số và không phải loại trừ vế 0 DU_KIEN),
 *         câu trả lời KHONG chỉ hợp lệ khi bangChung nêu:
 *         (a) phủ định trực tiếp giá trị của điều kiện đó (khớp tap/trich kèm từ phủ định), HOẶC
 *         (b) một giá trị khác trên cùng trục (lấy từ tap/trich của anh em khác cùng truc).
 *         Tên hàng/bản chất hàng chung chung không đủ -> máy tự đổi thành KHONG_RO.
 */
export function kiemHopLeBangChung(mucTraLoi, dauVaoKhach, dk = null, loaiCau = 'DU_KIEN', boiCanhTruc = null) {
  const traLoiGoc = chuanCauTraLoi(mucTraLoi);
  const rawBc = (mucTraLoi && typeof mucTraLoi === 'object' && !Array.isArray(mucTraLoi))
    ? (mucTraLoi.bangChung ?? mucTraLoi.evidence ?? '')
    : '';
  const bc = chuanHoaChuoiKhop(rawBc);

  if (traLoiGoc === 'KHONG_RO') {
    return {
      traLoi: 'KHONG_RO',
      traLoiGoc: 'KHONG_RO',
      bangChung: bc,
      hopLe: true,
      biDoiKhongRo: false,
      lyDoDoi: null,
    };
  }

  if (bc.length < 2 || !/[\p{L}\p{N}]/u.test(bc)) {
    return {
      traLoi: 'KHONG_RO',
      traLoiGoc,
      bangChung: bc,
      hopLe: false,
      biDoiKhongRo: true,
      lyDoDoi: 'THIEU_BANG_CHUNG',
    };
  }

  const dv = chuanHoaChuoiKhop(dauVaoKhach);
  if (!dv.toLowerCase().includes(bc.toLowerCase())) {
    return {
      traLoi: 'KHONG_RO',
      traLoiGoc,
      bangChung: bc,
      hopLe: false,
      biDoiKhongRo: true,
      lyDoDoi: 'BANG_CHUNG_KHONG_KHOP_DAU_VAO',
    };
  }

  const laNguongSo = dk?.kieu === 'SO' || Boolean(dk?.nguong);
  if (laNguongSo && !(dk?.ve === 0 && dk?.phu === true && loaiCau === 'DU_KIEN') && !/\d/.test(bc)) {
    return {
      traLoi: 'KHONG_RO',
      traLoiGoc,
      bangChung: bc,
      hopLe: false,
      biDoiKhongRo: true,
      lyDoDoi: 'BANG_CHUNG_NGUONG_THIEU_SO',
    };
  }

  // V1.2 + V1.3: Kiểm bằng chứng cho câu trả lời KHONG:
  // - Giữ nguyên luật V1.1 cho câu loại trừ vế 0 dạng DU_KIEN (dk.ve === 0 && dk.phu === true).
  // - V1.2 áp cho mọi câu nhánh có truc trong bảng con (không phải cửa 4 số).
  // - V1.3 mở rộng áp cho MỌI điều kiện vế >= 1, kể cả câu cửa nhóm 4 số (^bieu:\d{4}$):
  //   KHONG chỉ hợp lệ khi bangChung phủ định trực tiếp HOẶC nêu giá trị khác cùng trục
  //   (từ anh em bảng con, vế khác cùng truc trên cửa nhóm, hoặc cụm đặc thù của nhóm ứng viên cạnh tranh trong ungVien4So).
  const laLoaiTruVe0DuKien = dk?.ve === 0 && dk?.phu === true && loaiCau === 'DU_KIEN';
  const laCuaNhom4So = /^bieu:\d{4}$/.test(dk?.nut || '');
  const laDieuKienCanKiemTruc = Boolean(dk)
    && !laLoaiTruVe0DuKien
    && (laCuaNhom4So ? (dk.ve || 0) >= 1 : (Boolean(dk.truc) || (dk.ve || 0) >= 1));

  if (traLoiGoc === 'KHONG' && laDieuKienCanKiemTruc) {
    const bcLow = bc.toLowerCase();
    const ownPhrases = tachCumTrucTuDk(dk);
    const ownAndParentSet = new Set([
      ...ownPhrases,
      ...(Array.isArray(dk?.cumCha) ? dk.cumCha : []),
    ]);
    const idGoc = dk?.parentId || dk?.id;

    // (a) Phủ định trực tiếp giá trị của điều kiện
    if (khopPhuDinhTrucTiep(bcLow, ownPhrases)) {
      return {
        traLoi: 'KHONG',
        traLoiGoc,
        bangChung: bc,
        hopLe: true,
        biDoiKhongRo: false,
        lyDoDoi: null,
      };
    }

    // (b) Nêu giá trị khác trên CÙNG TRỤC từ tap/trich của anh em khác cùng truc (hoặc ứng viên cạnh tranh ở cửa 4 số)
    const cumKhacCungTruc = [];
    if (Array.isArray(boiCanhTruc?.cumAnhEmCungTruc)) {
      for (const c of boiCanhTruc.cumAnhEmCungTruc) {
        const s = chuanHoaChuoiKhop(c).toLowerCase();
        if (s.length >= 3 && !ownAndParentSet.has(s)) cumKhacCungTruc.push(s);
      }
    } else if (!laCuaNhom4So && boiCanhTruc?.chaCuaNutCon && boiCanhTruc?.cumTheoChaTruc && dk.truc) {
      const cha = boiCanhTruc.chaCuaNutCon.get(dk.nut);
      const byAe = cha ? boiCanhTruc.cumTheoChaTruc.get(`${cha}|${dk.truc}`) : null;
      if (byAe) {
        for (const [nutKhac, setCum] of byAe.entries()) {
          if (nutKhac === dk.nut) continue;
          for (const cum of setCum) {
            if (cum.length >= 3 && !ownAndParentSet.has(cum)) cumKhacCungTruc.push(cum);
          }
        }
      }
    } else if (laCuaNhom4So && boiCanhTruc) {
      // (b1) Các vế ve >= 1 khác cùng truc trên chính cửa nhóm 4 số (so với idGoc để không tự rò cụm cha khi tách phanTu)
      if (dk.truc && boiCanhTruc.cumTheoNhom4Truc) {
        const byId = boiCanhTruc.cumTheoNhom4Truc.get(`${dk.nut}|${dk.truc}`);
        if (byId) {
          for (const [idKhac, setCum] of byId.entries()) {
            if (idKhac === idGoc) continue;
            for (const cum of setCum) {
              if (cum.length >= 3 && !ownAndParentSet.has(cum)) cumKhacCungTruc.push(cum);
            }
          }
        }
      }
      // (b2) Cụm đặc thù của các nhóm ứng viên 4 số cạnh tranh khác trong ungVien4So
      const ma4HienTai = dk.nut.slice(5, 9);
      if (Array.isArray(boiCanhTruc.ungVien4SoHienTai) && boiCanhTruc.cumDacThuTheoNhom4) {
        for (const hKhac of boiCanhTruc.ungVien4SoHienTai) {
          if (hKhac === ma4HienTai) continue;
          const setCumH = boiCanhTruc.cumDacThuTheoNhom4.get(hKhac);
          if (!setCumH) continue;
          for (const cum of setCumH) {
            if (cum.length >= 4 && !ownAndParentSet.has(cum)) cumKhacCungTruc.push(cum);
          }
        }
      }
    }

    if (cumKhacCungTruc.some((cum) => bcLow.includes(cum))) {
      return {
        traLoi: 'KHONG',
        traLoiGoc,
        bangChung: bc,
        hopLe: true,
        biDoiKhongRo: false,
        lyDoDoi: null,
      };
    }

    return {
      traLoi: 'KHONG_RO',
      traLoiGoc,
      bangChung: bc,
      hopLe: false,
      biDoiKhongRo: true,
      lyDoDoi: 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC',
    };
  }

  return {
    traLoi: traLoiGoc,
    traLoiGoc,
    bangChung: bc,
    hopLe: true,
    biDoiKhongRo: false,
    lyDoDoi: null,
  };
}

function lamSachCauHoiGuiMoHinh(dk) {
  const raw = String(dk?.cauHoi || dk?.trich || '').trim();
  // Đảm bảo không lọt id kỹ thuật kiểu hs:bieu:... hay bieu:xxxx vào câu hỏi gửi người trả lời
  return raw
    .replace(/\bhs:bieu:[0-9a-zA-Z:_.-]+/g, '')
    .replace(/\bbieu:\d{4,8}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function lamSachTenKhongMaHs(tenGoc) {
  return String(tenGoc || '')
    .replace(/\b\d{2}\.\d{2}(?:\.\d{2})?\b/g, '')
    .replace(/\bbieu:\d{4,8}\b/g, '')
    .replace(/\b(?:nhóm|chương|phần)\s+[0-9IVXLC.]+\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function thuThapDkIdsTuCongThuc(congThuc, outSet) {
  if (!congThuc || !Array.isArray(congThuc.cacVe)) return;
  for (const v of congThuc.cacVe) {
    const items = Array.isArray(v?.cacDieuKien) ? v.cacDieuKien : (Array.isArray(v) ? v : []);
    for (const item of items) {
      if (item?.id) outSet.add(item.id);
    }
  }
}

function thuThapDkIdsCuaBang(bang) {
  const out = new Set();
  for (const cha of bang.chuoiCha || []) {
    thuThapDkIdsTuCongThuc(cha?.congThuc, out);
  }
  for (const ae of bang.anhEm || []) {
    thuThapDkIdsTuCongThuc(ae?.congThuc, out);
    for (const c of ae?.cauHoiToiThieu || []) {
      if (c?.id) out.add(c.id);
    }
  }
  return [...out];
}

function taoMucCauHoi(id, duLieu, cauHoiPhuMap = null) {
  const dk = duLieu.dkTheoId.get(id);
  const cauHoiPhu = cauHoiPhuMap?.get(id);
  return {
    id,
    cauHoi: dk?.cauHoi || cauHoiPhu || dk?.trich || id,
    nguon: dk?.nguon || '',
    trich: dk?.trich || '',
  };
}

function timChongChuaPhanDinh(bang, ganDieuKien) {
  const coTen = (bang.anhEm || []).filter((x) => !x.laLoaiKhac);
  const trung = [];
  for (const ae of coTen) {
    const r = danhGiaCongThuc(ae.congThuc, ganDieuKien, bang);
    if (r === true) trung.push(ae);
  }
  if (trung.length <= 1) return null;

  // 1. Loại nhánh bị truAnhEm của một nhánh khác trong trung
  const conLai = trung.filter((x) => !trung.some(
    (y) => y.nut !== x.nut && (x.congThuc?.truAnhEm || []).includes(y.nut),
  ));
  if (conLai.length === 0) {
    return {
      ungVien: trung.map((x) => x.nut),
      capLienQuan: [],
    };
  }
  if (conLai.length === 1) return null;

  // 2. Xét phanXuCapGiaiChong từng cặp (tin đúng kết quả phanXuCapGiaiChong, KHÔNG ép gir:3:c hay đoán bừa thang[0])
  const thuTu = coTen.map((x) => x.nut);
  const giaiChong = bang.giaiChong || [];
  const biThua = new Set();
  const capChuaPhanDinh = [];

  for (let i = 0; i < conLai.length; i += 1) {
    for (let j = i + 1; j < conLai.length; j += 1) {
      const A = conLai[i].nut;
      const B = conLai[j].nut;
      const px = phanXuCapGiaiChong(A, B, giaiChong, thuTu);
      if (px.thua) {
        biThua.add(px.thua);
      } else {
        const gcCap = giaiChong.filter(
          (g) => g && Array.isArray(g.cap) && g.cap.includes(A) && g.cap.includes(B),
        );
        capChuaPhanDinh.push({ A, B, gcCap });
      }
    }
  }

  const thang = conLai.filter((x) => !biThua.has(x.nut));
  if (thang.length === 0) {
    return {
      ungVien: conLai.map((x) => x.nut),
      capLienQuan: capChuaPhanDinh,
    };
  }
  if (thang.length === 1) return null;

  const thangSet = new Set(thang.map((x) => x.nut));
  const capLienQuan = capChuaPhanDinh.filter((c) => thangSet.has(c.A) && thangSet.has(c.B));
  const coGiaiChongChuaPhanDinh = capLienQuan.some((c) => c.gcCap.length > 0);
  if (!coGiaiChongChuaPhanDinh) return null;

  return {
    ungVien: thang.map((x) => x.nut),
    capLienQuan,
  };
}

function capCuaNutBieu(nutId) {
  if (/^bieu:\d{8}$/.test(nutId || '')) return 8;
  if (/^bieu:\d{6}$/.test(nutId || '')) return 6;
  if (/^bieu:\d{4}$/.test(nutId || '')) return 4;
  return 0;
}

/** Kiểm tra một mã nhóm 4 số h có nằm trong phạm vi một đích dichItem (bieu:/chuong:/phan:) không. */
function nhom4KhopDich(ma4, dichItem) {
  const d = String(dichItem || '');
  if (d.startsWith('bieu:')) {
    return d.slice(5, 9) === ma4;
  }
  if (d.startsWith('chuong:')) {
    const ch = d.slice(7, 9);
    return ma4.slice(0, 2) === ch;
  }
  if (d.startsWith('phan:')) {
    const p = d.slice(5);
    const dsCh = PHAN_SANG_CHUONG.get(p);
    return Boolean(dsCh && dsCh.has(ma4.slice(0, 2)));
  }
  return false;
}

export async function diBangMotCa(moTa, {
  duLieu,
  traLoiFn,
  thongSo = null,
  nhomChiDinh = null,
  maxUngVien = 6,
  kiemBangChung = true,
} = {}) {
  if (!duLieu) throw new Error('diBangMotCa: thiếu tham số duLieu');
  if (typeof traLoiFn !== 'function') throw new Error('diBangMotCa: thiếu hàm traLoiFn');

  const t0 = Date.now();
  const dauVaoKhach = ghepDauVaoKhach(moTa, thongSo);
  const ganDieuKien = {};
  const chiTietTraLoi = {};
  const chiTietBangChung = {};
  const daHoi = new Set();
  const actualModels = new Set();
  const canCu = [];
  const daBoQuaThamChieu = new Set();
  const chiTietPhanTuTheoId = new Map();
  let soLuotGoi = 0;
  let soCauDaHoiNguoiTraLoi = 0;
  let soLanDoiKhongRoDoBangChung = 0;
  let soDieuKienTachPhanTu = 0;
  let boiCanhTrucCa = duLieu.boiCanhTruc || null;

  const lopDichTheoId = duLieu.lopDichTheoId || new Map();
  const phanTuTheoId = duLieu.phanTuTheoId || new Map();

  function thongTinLop(id) {
    return lopDichTheoId.get(id) || null;
  }

  function layPhanTuCuaId(id) {
    if (!id || laThamChieu(id)) return null;
    const pt = phanTuTheoId.get(id) || lopDichTheoId.get(id)?.phanTu || null;
    return Array.isArray(pt) && pt.length > 1 ? pt : null;
  }

  function taoCacMucCauHoi(id, cauHoiPhuMap = null) {
    const atoms = chiTietPhanTuTheoId.get(id);
    if (Array.isArray(atoms) && atoms.length > 0) {
      const parentDk = duLieu.dkTheoId.get(id);
      const chuaRo = atoms
        .filter((a) => a.traLoi === 'KHONG_RO')
        .map((a) => ({
          id: a.id,
          cauHoi: a.cauHoi,
          nguon: parentDk?.nguon || '',
          trich: a.trich || parentDk?.trich || '',
        }));
      if (chuaRo.length > 0) return chuaRo;
    }
    return [taoMucCauHoi(id, duLieu, cauHoiPhuMap)];
  }

  function laThamChieu(id) {
    return thongTinLop(id)?.loaiCau === 'THAM_CHIEU';
  }

  function loaiKiemCuaDk(dk) {
    if (!dk) return 'DIEU_KIEN_DU_KIEN';
    const lop = thongTinLop(dk.id);
    const lc = lop?.loaiCau || 'DU_KIEN';
    if (dk.ve === 0 && dk.phu === true && lc === 'DU_KIEN') return 'LOAI_TRU_VE_0_DU_KIEN';
    return 'DIEU_KIEN_DU_KIEN';
  }

  /**
   * Hỏi một lô câu dữ kiện trong ĐÚNG 1 lượt gọi traLoiFn (gom câu theo bậc/nút).
   * Tuyệt đối lọc bỏ mọi điều kiện THAM_CHIEU trước khi gửi cho người trả lời.
   */
  async function hoiNhieuMuc(mucList) {
    const canHoi = [];
    for (const m of mucList) {
      if (!m?.id || daHoi.has(m.id)) continue;
      if (!m.parentId && laThamChieu(m.id)) {
        daBoQuaThamChieu.add(m.id);
        continue;
      }
      const cauHoi = lamSachCauHoiGuiMoHinh({ cauHoi: m.cauHoi, trich: m.trich });
      if (!cauHoi) continue;
      daHoi.add(m.id);
      canHoi.push({
        id: m.id,
        parentId: m.parentId || null,
        dk: m.dk || null,
        cauHoi,
        loaiKiem: m.loaiKiem || loaiKiemCuaDk(m.dk),
        nguon: m.nguon || m.dk?.nguon || '',
        trich: m.trich || m.dk?.trich || '',
        nut: m.nut || m.dk?.nut || '',
      });
    }
    if (canHoi.length === 0) return;

    const dsGui = canHoi.map((item, idx) => ({
      ma: `Q${idx + 1}`,
      cauHoi: item.cauHoi,
      loaiKiem: item.loaiKiem,
    }));
    soLuotGoi += 1;
    soCauDaHoiNguoiTraLoi += dsGui.length;

    const rawRes = await traLoiFn(dauVaoKhach, dsGui);
    const mapTraLoi = (rawRes && typeof rawRes === 'object' && rawRes.traLoi && typeof rawRes.traLoi === 'object')
      ? rawRes.traLoi
      : (rawRes || {});
    if (rawRes?.actualModel) actualModels.add(String(rawRes.actualModel));
    if (Array.isArray(rawRes?.actualModels)) {
      for (const m of rawRes.actualModels) if (m) actualModels.add(String(m));
    }

    const gomTheoParent = new Map();

    for (let i = 0; i < canHoi.length; i += 1) {
      const { id, parentId, dk, cauHoi, nguon, trich, nut } = canHoi[i];
      const qKey = `Q${i + 1}`;
      const rawAns = mapTraLoi[qKey];
      let tl;
      let bc = '';
      let kqKiem = null;
      if (kiemBangChung) {
        const lc = thongTinLop(parentId || id)?.loaiCau || 'DU_KIEN';
        kqKiem = kiemHopLeBangChung(rawAns, dauVaoKhach, dk, lc, boiCanhTrucCa);
        tl = kqKiem.traLoi;
        bc = kqKiem.bangChung;
        if (kqKiem.biDoiKhongRo) soLanDoiKhongRoDoBangChung += 1;
        chiTietBangChung[id] = {
          traLoiGoc: kqKiem.traLoiGoc,
          traLoiSauKiem: kqKiem.traLoi,
          bangChung: kqKiem.bangChung,
          biDoiKhongRo: kqKiem.biDoiKhongRo,
          lyDoDoi: kqKiem.lyDoDoi,
        };
      } else {
        tl = chuanCauTraLoi(rawAns);
        if (rawAns && typeof rawAns === 'object' && rawAns.bangChung) bc = chuanHoaChuoiKhop(rawAns.bangChung);
      }

      if (parentId) {
        if (!gomTheoParent.has(parentId)) gomTheoParent.set(parentId, []);
        gomTheoParent.get(parentId).push({
          id,
          cauHoi,
          trich,
          traLoi: tl,
          bangChung: bc,
          biDoiKhongRo: Boolean(kqKiem?.biDoiKhongRo),
          lyDoDoi: kqKiem?.lyDoDoi || null,
        });
        continue;
      }

      chiTietTraLoi[id] = tl;
      if (tl === 'CO') ganDieuKien[id] = true;
      else if (tl === 'KHONG') ganDieuKien[id] = false;
      if (tl === 'CO' || tl === 'KHONG') {
        canCu.push({
          id,
          nut,
          nguon,
          trich,
          cauHoi,
          traLoi: tl,
          ...(bc ? { bangChung: bc } : {}),
        });
      }
    }

    // Hợp nhất các điều kiện đã tách phần tử nguyên tử (M-84b):
    // CO chỉ hợp lệ khi MỌI phần tử đều CO và mỗi phần tử có bằng chứng riêng;
    // có ít nhất 1 phần tử KHONG -> KHONG; còn lại -> KHONG_RO.
    for (const [parentId, atoms] of gomTheoParent.entries()) {
      daHoi.add(parentId);
      soDieuKienTachPhanTu += 1;
      chiTietPhanTuTheoId.set(parentId, atoms);
      const parentDk = duLieu.dkTheoId.get(parentId);
      const coKhong = atoms.find((a) => a.traLoi === 'KHONG');
      const tatCaCo = atoms.length > 0 && atoms.every((a) => a.traLoi === 'CO');

      let tlCha = 'KHONG_RO';
      let bcCha = '';
      if (coKhong) {
        tlCha = 'KHONG';
        bcCha = coKhong.bangChung;
        ganDieuKien[parentId] = false;
      } else if (tatCaCo) {
        tlCha = 'CO';
        bcCha = atoms.map((a) => a.bangChung).filter(Boolean).join(' ; ');
        ganDieuKien[parentId] = true;
      }
      chiTietTraLoi[parentId] = tlCha;
      chiTietBangChung[parentId] = {
        traLoiGoc: tlCha,
        traLoiSauKiem: tlCha,
        bangChung: bcCha,
        biDoiKhongRo: atoms.some((a) => a.biDoiKhongRo),
        lyDoDoi: atoms.find((a) => a.lyDoDoi)?.lyDoDoi || null,
        phanTu: atoms,
      };
      if (tlCha === 'CO' || tlCha === 'KHONG') {
        canCu.push({
          id: parentId,
          nut: parentDk?.nut || '',
          nguon: parentDk?.nguon || '',
          trich: parentDk?.trich || '',
          cauHoi: parentDk?.cauHoi || parentDk?.trich || '',
          traLoi: tlCha,
          ...(bcCha ? { bangChung: bcCha } : {}),
          phanTuBangChung: atoms,
        });
      }
    }
  }

  async function hoiNhieuDk(dkIds, cauHoiPhuMap = null) {
    const mucList = [];
    for (const id of dkIds) {
      if (!id || daHoi.has(id)) continue;
      if (laThamChieu(id)) {
        daBoQuaThamChieu.add(id);
        continue;
      }
      const dk = duLieu.dkTheoId.get(id);
      const phanTu = layPhanTuCuaId(id);
      if (phanTu) {
        const loaiKiem = loaiKiemCuaDk(dk);
        const cumCha = dk ? tachCumTrucTuDk(dk) : [];
        for (let k = 0; k < phanTu.length; k += 1) {
          const pt = phanTu[k];
          const subId = `${id}#pt${k}`;
          const ptCoSo = /\d/.test(pt.cau || '') || /\d/.test(pt.trich || '');
          const dkCon = dk
            ? {
                ...dk,
                id: subId,
                parentId: id,
                cumCha,
                cauHoi: pt.cau,
                trich: pt.trich || dk.trich,
                tap: pt.trich ? [pt.trich] : dk.tap,
                kieu: ptCoSo ? dk.kieu : (dk.kieu === 'SO' ? 'CO_KHONG' : dk.kieu),
                nguong: ptCoSo ? dk.nguong : null,
              }
            : { id: subId, parentId: id, cauHoi: pt.cau, trich: pt.trich };
          mucList.push({
            id: subId,
            parentId: id,
            dk: dkCon,
            cauHoi: pt.cau,
            trich: pt.trich || dk?.trich || '',
            nguon: dk?.nguon || '',
            nut: dk?.nut || '',
            loaiKiem,
          });
        }
        continue;
      }
      const cauHoi = dk ? (dk.cauHoi || dk.trich || '') : (cauHoiPhuMap?.get(id) || '');
      if (!cauHoi) continue;
      mucList.push({ id, dk, cauHoi, loaiKiem: loaiKiemCuaDk(dk) });
    }
    await hoiNhieuMuc(mucList);
  }

  /** Đánh giá riêng phần DU_KIEN của cửa nhóm 4 số (không đụng THAM_CHIEU). */
  function danhGiaDuKienCuaNhom(ma4) {
    const dks = duLieu.dkTheoNut.get(`bieu:${ma4}`) || [];
    const dkDuKien = dks.filter((d) => !laThamChieu(d.id));
    if (dkDuKien.length === 0) return true;
    const ct = chiaVeDieuKien(dkDuKien);
    return danhGiaCongThuc(ct, ganDieuKien);
  }

  function layCauHoiDuKienChuaRoCuaNhom(ma4) {
    const dks = duLieu.dkTheoNut.get(`bieu:${ma4}`) || [];
    const dkDuKien = dks.filter((d) => !laThamChieu(d.id));
    if (dkDuKien.length === 0) return [];
    const ct = chiaVeDieuKien(dkDuKien);
    const out = [];
    const seen = new Set();
    for (const v of ct.cacVe || []) {
      const veItems = v?.cacDieuKien || [];
      const veFalse = veItems.some((it) => {
        const val = ganDieuKien[it.id];
        if (val === undefined) return false;
        return it.phu ? val === true : val === false;
      });
      if (veFalse) continue;
      for (const it of veItems) {
        if (ganDieuKien[it.id] === undefined) {
          for (const qm of taoCacMucCauHoi(it.id)) {
            if (!seen.has(qm.id)) {
              seen.add(qm.id);
              out.push(qm);
            }
          }
        }
      }
    }
    return out;
  }

  function ketThuc({
    ketQua,
    lyDo,
    ma8So = null,
    capDaChot = 0,
    maDaChot = null,
    nhom4 = null,
    duongDi = [],
    ungVien4So = [],
    ungVienNgoaiKho = [],
    ungVienNgoaiKhoCanKiem = [],
    ungVienConLai = [],
    cauHoiCanHoi = [],
    nutLoai = null,
  }) {
    const out = {
      ketQua,
      lyDo,
      ma8So,
      capDaChot,
      maDaChot,
      nhom4,
      duongDi,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai,
      canCu,
      cauHoiCanHoi,
      chiTietTraLoi,
      chiTietBangChung,
      soCauDaHoiNguoiTraLoi,
      soLuotGoi,
      soLanDoiKhongRoDoBangChung,
      soDieuKienTachPhanTu,
      soCauThamChieuBoQuaHoiMoHinh: daBoQuaThamChieu.size,
      actualModels: [...actualModels],
      thoiGianMs: Date.now() - t0,
    };
    if (ungVienNgoaiKhoCanKiem.length > 0) out.ungVienNgoaiKhoCanKiem = ungVienNgoaiKhoCanKiem;
    if (nutLoai) out.nutLoai = nutLoai;
    return out;
  }

  // Bước 1: Chọn ứng viên 4 số từ lib/tim-truoc.js (ADR-0012)
  let ungVien4So = [];
  let ungVienNgoaiKho = [];
  let allRanked = [];
  if (nhomChiDinh) {
    const m4 = String(nhomChiDinh).replace(/\D/g, '').slice(0, 4);
    if (m4.length === 4) {
      ungVien4So = [m4];
      allRanked = [m4];
    }
  } else {
    const chon = await chonUngVien4So(moTa, duLieu, { thongSo, maxUngVien });
    ungVien4So = chon.ungVienTrongKho;
    ungVienNgoaiKho = chon.ungVienNgoaiKho;
    allRanked = chon.timTruocTop;
  }

  if (ungVien4So.length === 0) {
    return ketThuc({
      ketQua: 'NGOAI_PHAM_VI',
      lyDo: 'KHONG_CO_UNG_VIEN_TRONG_KHO',
      ungVien4So,
      ungVienNgoaiKho,
    });
  }

  // Gắn danh sách ungVien4So hiện tại vào boiCanhTrucCa để V1.3 kiểm bằng chứng câu cửa nhóm 4 số vế >= 1
  boiCanhTrucCa = duLieu.boiCanhTruc
    ? { ...duLieu.boiCanhTruc, ungVien4SoHienTai: ungVien4So }
    : { ungVien4SoHienTai: ungVien4So };

  // Bước 2: Cửa nhóm 4 số — tách sạch DU_KIEN (gom 1 lượt) và THAM_CHIEU (không hỏi mô hình, đi sang nút đích)
  const cuaMeta = new Map();
  const dkDuKienCuaIds = [];
  for (const ma4 of ungVien4So) {
    const nut4 = `bieu:${ma4}`;
    const dks = duLieu.dkTheoNut.get(nut4) || [];
    const ct = dks.length ? chiaVeDieuKien(dks) : null;
    cuaMeta.set(ma4, { nut4, dks, ct, ketQua: undefined });
    for (const d of dks) {
      if (!laThamChieu(d.id)) {
        dkDuKienCuaIds.push(d.id);
      } else {
        daBoQuaThamChieu.add(d.id);
      }
    }
  }
  // Hỏi TOÀN BỘ câu DU_KIEN của cửa các nhóm ứng viên trong ĐÚNG 1 LƯỢT
  await hoiNhieuDk(dkDuKienCuaIds);

  // Loại ngay nhóm có phần DU_KIEN bị false
  const songSotDuKien = [];
  for (const ma4 of ungVien4So) {
    const info = cuaMeta.get(ma4);
    const dkVal = danhGiaDuKienCuaNhom(ma4);
    if (dkVal === false) {
      info.ketQua = false;
    } else {
      songSotDuKien.push(ma4);
    }
  }

  if (songSotDuKien.length === 0) {
    return ketThuc({
      ketQua: 'NGOAI_PHAM_VI',
      lyDo: 'LOAI_CUA_NHOM',
      ungVien4So,
      ungVienNgoaiKho,
    });
  }

  // Bước 2B: Giải toàn bộ điều kiện THAM_CHIEU của các nhóm còn sống:
  // - Trong kho: chỉ đối chiếu giữa các ứng viên cạnh tranh trong ungVien4So (0 lượt LLM thừa).
  // - Ngoài kho (chương chưa nạp): nếu timTruoc xếp ứng viên ngoài kho h CAO HƠN ma4 và h khớp đích THAM_CHIEU của ma4,
  //   tuyệt đối KHÔNG gán false rồi chốt bừa mã 8 số -> giữ undefined và dừng CAN_CHUONG_NGOAI_KHO để giao động cơ cũ (ADR-0012 mục 2).
  const songSotSet = new Set(songSotDuKien);
  const duKienKetQuaTheoNhom = new Map(songSotDuKien.map((m) => [m, danhGiaDuKienCuaNhom(m)]));
  const rankTheoMa4 = new Map(allRanked.map((m, idx) => [m, idx]));
  const rankOf = (m) => (rankTheoMa4.has(m) ? rankTheoMa4.get(m) : Infinity);

  function coThamChieuToi(tuMa4, toiMa4) {
    const dksTu = duLieu.dkTheoNut.get(`bieu:${tuMa4}`) || [];
    for (const d of dksTu) {
      if (!laThamChieu(d.id)) continue;
      const lop = thongTinLop(d.id);
      if (lop?.laThamChieuPhanBu) continue;
      if ((lop?.dich || []).some((di) => nhom4KhopDich(toiMa4, di))) return true;
    }
    return false;
  }

  const keHoachThamChieu = [];
  for (const ma4 of songSotDuKien) {
    const info = cuaMeta.get(ma4);
    const rankMa4 = rankOf(ma4);
    for (const d of info.dks) {
      if (!laThamChieu(d.id)) continue;
      const lop = thongTinLop(d.id);
      if (lop?.laThamChieuPhanBu) {
        keHoachThamChieu.push({ ma4, dk: d, lop, targetsTrongKho: [], targetsNgoaiKhoUuTien: [] });
        continue;
      }
      const dichArr = lop?.dich || [];
      const tTrong = new Set();
      for (const h of ungVien4So) {
        if (h === ma4) continue;
        if (dichArr.some((di) => nhom4KhopDich(h, di))) {
          tTrong.add(h);
        }
      }
      const tNgoaiUuTien = new Set();
      for (const h of ungVienNgoaiKho) {
        if (rankOf(h) < rankMa4 && dichArr.some((di) => nhom4KhopDich(h, di))) {
          tNgoaiUuTien.add(h);
        }
      }
      keHoachThamChieu.push({
        ma4,
        dk: d,
        lop,
        targetsTrongKho: [...tTrong],
        targetsNgoaiKhoUuTien: [...tNgoaiUuTien],
      });
    }
  }

  // Gán giá trị tất định cho từng điều kiện THAM_CHIEU (có chống tự sát hai chiều A <-> B và chặn lọt đích ngoài kho ưu tiên)
  const cauHoiDichTheoTc = new Map();
  const capChongHaiChieu = new Set();

  for (const item of keHoachThamChieu) {
    if (item.lop?.laThamChieuPhanBu) continue;
    const { ma4, dk, targetsTrongKho, targetsNgoaiKhoUuTien } = item;
    let coTargetTrue = false;
    let coTargetUndef = false;
    const qDich = [];

    for (const h of targetsTrongKho) {
      const valH = songSotSet.has(h) ? duKienKetQuaTheoNhom.get(h) : false;
      if (valH === true) {
        // Nếu hai nhóm cùng đạt DU_KIEN = true và tham chiếu lẫn nhau (biên hai chiều A <-> B)
        // thì KHÔNG cho triệt tiêu nhau thành LOAI_CUA_NHOM; giữ cả hai để dừng CHONG_NHOM_4_SO.
        if (duKienKetQuaTheoNhom.get(ma4) === true && coThamChieuToi(h, ma4)) {
          capChongHaiChieu.add(`${ma4}|${h}`);
          capChongHaiChieu.add(`${h}|${ma4}`);
          continue;
        }
        coTargetTrue = true;
      } else if (valH === undefined) {
        coTargetUndef = true;
        qDich.push(...layCauHoiDuKienChuaRoCuaNhom(h));
      }
    }

    if (coTargetTrue) {
      ganDieuKien[dk.id] = dk.phu ? true : false;
    } else if (coTargetUndef || targetsNgoaiKhoUuTien.length > 0) {
      if (targetsNgoaiKhoUuTien.length > 0) {
        const moTaNgoai = targetsNgoaiKhoUuTien
          .map((h) => lamSachTenKhongMaHs(duLieu.tenNut(`bieu:${h}`)))
          .filter(Boolean)
          .join('; ');
        qDich.push({
          id: `ngoai_kho:${dk.id}`,
          loai: 'CAN_CHUONG_NGOAI_KHO',
          dichNgoaiKho: targetsNgoaiKhoUuTien.map((h) => `bieu:${h}`),
          cauHoi: `Cần đối chiếu điều kiện loại trừ sang nhóm thuộc chương chưa nạp (${moTaNgoai || 'chương ngoài phạm vi đã đọc'}) để động cơ cũ hoặc chuyên viên xử lý.`,
          nguon: dk.nguon || '',
          trich: dk.trich || '',
        });
      }
      cauHoiDichTheoTc.set(dk.id, qDich);
    } else {
      ganDieuKien[dk.id] = dk.phu ? false : true;
    }
  }

  // Xét riêng điều kiện phần bù toàn biểu (3926:8103, 4016:8105):
  // chỉ bật loại trừ nếu có nhóm không-phần-bù khác đạt DU_KIEN === true và KHÔNG nằm trong cặp biên hai chiều với ma4
  const nhomCuTheDatTrue = new Set();
  for (const h of songSotDuKien) {
    if (duLieu.nhomPhanBuSet?.has(h)) continue;
    if (duKienKetQuaTheoNhom.get(h) === true) nhomCuTheDatTrue.add(h);
  }
  for (const item of keHoachThamChieu) {
    if (!item.lop?.laThamChieuPhanBu) continue;
    const coNhomCuTheKhacTrue = [...nhomCuTheDatTrue].some(
      (h) => h !== item.ma4 && !capChongHaiChieu.has(`${item.ma4}|${h}`) && !coThamChieuToi(h, item.ma4),
    );
    ganDieuKien[item.dk.id] = coNhomCuTheKhacTrue ? true : false;
  }

  const nhomTrue = [];
  const nhomUndef = [];
  for (const ma4 of songSotDuKien) {
    const info = cuaMeta.get(ma4);
    const val = info.ct ? danhGiaCongThuc(info.ct, ganDieuKien) : true;
    info.ketQua = val;
    if (val === true) nhomTrue.push(ma4);
    else if (val === undefined) nhomUndef.push(ma4);
  }

  // Bất biến chống tự sát hai chiều: nếu có nhóm đã qua DU_KIEN nhưng THAM_CHIEU loại lẫn nhau sạch sẽ -> dừng CHONG_NHOM_4_SO, KHÔNG trả LOAI_CUA_NHOM!
  if (nhomTrue.length === 0 && nhomUndef.length === 0) {
    const duKienTrue = songSotDuKien.filter((m) => duKienKetQuaTheoNhom.get(m) === true);
    const conLaiAnToan = duKienTrue.length > 0 ? duKienTrue : songSotDuKien;
    const cauHoiCanHoi = conLaiAnToan.map((ma4) => ({
      id: `chong:bieu:${ma4}`,
      cauHoi: `Hàng thuộc nhóm "${duLieu.tenNut(`bieu:${ma4}`)}" hay nhóm khác trong các ứng viên cạnh tranh?`,
      nguon: `bieu:${ma4}#1`,
      trich: duLieu.tenNut(`bieu:${ma4}`),
    }));
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHONG_NHOM_4_SO',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai: conLaiAnToan.map((m) => `bieu:${m}`),
      cauHoiCanHoi,
    });
  }

  if (nhomUndef.length > 0) {
    const cauHoiCanHoi = [];
    const seenQ = new Set();
    for (const ma4 of nhomUndef) {
      const info = cuaMeta.get(ma4);
      for (const v of info.ct?.cacVe || []) {
        const veItems = v?.cacDieuKien || [];
        const veCoFalse = veItems.some((it) => {
          const valDk = ganDieuKien[it.id];
          if (valDk === undefined) return false;
          return it.phu ? valDk === true : valDk === false;
        });
        if (veCoFalse) continue;
        for (const it of veItems) {
          if (ganDieuKien[it.id] !== undefined) continue;
          if (laThamChieu(it.id)) {
            for (const qd of cauHoiDichTheoTc.get(it.id) || []) {
              if (!seenQ.has(qd.id)) {
                seenQ.add(qd.id);
                cauHoiCanHoi.push(qd);
              }
            }
          } else {
            for (const qm of taoCacMucCauHoi(it.id)) {
              if (!seenQ.has(qm.id)) {
                seenQ.add(qm.id);
                cauHoiCanHoi.push(qm);
              }
            }
          }
        }
      }
    }
    const ungVienNgoaiKhoCanKiem = [];
    const seenNgoai = new Set();
    for (const q of cauHoiCanHoi) {
      for (const dn of q.dichNgoaiKho || []) {
        if (!seenNgoai.has(dn)) {
          seenNgoai.add(dn);
          ungVienNgoaiKhoCanKiem.push(dn);
        }
      }
    }
    const chiVuongChuongNgoaiKho = cauHoiCanHoi.length > 0
      && cauHoiCanHoi.every((q) => q.loai === 'CAN_CHUONG_NGOAI_KHO');
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: chiVuongChuongNgoaiKho ? 'CAN_CHUONG_NGOAI_KHO' : 'CHUA_RO_CUA_NHOM',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienNgoaiKhoCanKiem,
      ungVienConLai: [...nhomTrue, ...nhomUndef].map((m) => `bieu:${m}`),
      cauHoiCanHoi,
    });
  }

  if (nhomTrue.length >= 2) {
    const cauHoiCanHoi = nhomTrue.map((ma4) => ({
      id: `chong:bieu:${ma4}`,
      cauHoi: `Hàng thuộc nhóm "${duLieu.tenNut(`bieu:${ma4}`)}" hay nhóm khác trong các ứng viên trùng?`,
      nguon: `bieu:${ma4}#1`,
      trich: duLieu.tenNut(`bieu:${ma4}`),
    }));
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHONG_NHOM_4_SO',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai: nhomTrue.map((m) => `bieu:${m}`),
      cauHoiCanHoi,
    });
  }

  // Đúng 1 nhóm 4 số mở cửa -> bước 3 đi từng bậc 4 -> 6 -> 8 (mỗi nút gửi ĐÚNG 1 LƯỢT câu DU_KIEN)
  const nhom4 = nhomTrue[0];
  let hienTai = `bieu:${nhom4}`;
  let capDaChot = 4;
  let maDaChot = nhom4;
  const duongDi = [hienTai];

  async function giaiThamChieuNutCon(dkIds, aeTheoNut = null, bang = null) {
    const dkDichCanHoi = [];
    for (const id of dkIds) {
      if (!laThamChieu(id) || id in ganDieuKien) continue;
      const lop = thongTinLop(id);
      for (const dNut of lop?.dich || []) {
        if (!dNut.startsWith('bieu:') || aeTheoNut?.has(dNut)) continue;
        const dksDich = duLieu.dkTheoNut.get(dNut) || [];
        for (const x of dksDich) {
          if (!laThamChieu(x.id)) dkDichCanHoi.push(x.id);
        }
      }
    }
    if (dkDichCanHoi.length > 0) {
      await hoiNhieuDk(dkDichCanHoi);
    }

    const rankNhom4 = rankOf(nhom4);
    for (const id of dkIds) {
      if (!laThamChieu(id) || id in ganDieuKien) continue;
      const dk = duLieu.dkTheoId.get(id);
      const lop = thongTinLop(id);
      const dichArr = lop?.dich || [];
      let coTrue = false;
      let coUndef = false;
      for (const dNut of dichArr) {
        if (aeTheoNut?.has(dNut)) {
          const rAe = danhGiaCongThuc(aeTheoNut.get(dNut).congThuc, ganDieuKien, bang);
          if (rAe === true) coTrue = true;
          else if (rAe === undefined) coUndef = true;
        } else if (duLieu.dkTheoNut.has(dNut)) {
          const dksDich = (duLieu.dkTheoNut.get(dNut) || []).filter((x) => !laThamChieu(x.id));
          if (dksDich.length > 0) {
            const rDich = danhGiaCongThuc(chiaVeDieuKien(dksDich), ganDieuKien);
            if (rDich === true) coTrue = true;
            else if (rDich === undefined) coUndef = true;
          }
        } else if (ungVienNgoaiKho.some((h) => rankOf(h) < rankNhom4 && nhom4KhopDich(h, dNut))) {
          coUndef = true;
        }
      }
      if (coTrue) ganDieuKien[id] = dk?.phu ? true : false;
      else if (!coUndef) ganDieuKien[id] = dk?.phu ? false : true;
    }
  }

  for (let buoc = 0; buoc < 12; buoc += 1) {
    if (!duLieu.bangTheoCha.has(hienTai)) {
      if (/^bieu:\d{8}$/.test(hienTai)) {
        return ketThuc({
          ketQua: 'DUNG',
          lyDo: 'VE_DONG_8_SO',
          ma8So: hienTai.slice(5),
          capDaChot: 8,
          maDaChot: hienTai.slice(5),
          nhom4,
          duongDi,
          ungVien4So,
          ungVienNgoaiKho,
        });
      }

      const cons = G.conCua(hienTai, duLieu.cay);
      if (cons.length === 1) {
        const con0 = cons[0];
        const dksCon = duLieu.dkTheoNut.get(con0) || [];
        if (dksCon.length > 0) {
          const idsCon = dksCon.map((d) => d.id);
          await hoiNhieuDk(idsCon);
          await giaiThamChieuNutCon(idsCon, null, null);
          const kqCon = danhGiaCongThuc(chiaVeDieuKien(dksCon), ganDieuKien);
          if (kqCon === false) {
            return ketThuc({
              ketQua: 'NGOAI_PHAM_VI',
              lyDo: 'LOAI_NUT_CON_DUY_NHAT',
              capDaChot,
              maDaChot,
              nhom4,
              duongDi,
              ungVien4So,
              ungVienNgoaiKho,
              nutLoai: con0,
            });
          }
          if (kqCon === undefined) {
            const seenCon = new Set();
            const thieu = [];
            for (const d of dksCon) {
              if (laThamChieu(d.id) || ganDieuKien[d.id] !== undefined) continue;
              for (const muc of taoCacMucCauHoi(d.id)) {
                if (!seenCon.has(muc.id)) {
                  seenCon.add(muc.id);
                  thieu.push(muc);
                }
              }
            }
            return ketThuc({
              ketQua: 'CHUA_DU_DU_KIEN',
              lyDo: 'RE_NHANH',
              capDaChot,
              maDaChot,
              nhom4,
              duongDi,
              ungVien4So,
              ungVienNgoaiKho,
              ungVienConLai: [con0],
              cauHoiCanHoi: thieu,
            });
          }
        }
        hienTai = con0;
        duongDi.push(hienTai);
        const capMoi = capCuaNutBieu(hienTai);
        if (capMoi > capDaChot) {
          capDaChot = capMoi;
          maDaChot = hienTai.slice(5);
        }
        continue;
      }

      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'DUNG_NUT',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: cons,
      });
    }

    const bang = duLieu.bangTheoCha.get(hienTai);
    const cauHoiPhuMap = new Map();
    for (const ae of bang.anhEm || []) {
      for (const c of ae.cauHoiToiThieu || []) {
        if (c?.id && c.cauHoi && !cauHoiPhuMap.has(c.id)) cauHoiPhuMap.set(c.id, c.cauHoi);
      }
    }

    const dkIdsTang = thuThapDkIdsCuaBang(bang);
    // Gom toàn bộ câu dữ kiện của nút này vào ĐÚNG 1 LƯỢT (lọc bỏ THAM_CHIEU)
    await hoiNhieuDk(dkIdsTang, cauHoiPhuMap);

    // Tự giải mọi điều kiện THAM_CHIEU trong bảng con (không hỏi mô hình; xử lý cả đích cùng kho và đích ngoài kho ưu tiên)
    const aeTheoNut = new Map((bang.anhEm || []).map((ae) => [ae.nut, ae]));
    await giaiThamChieuNutCon(dkIdsTang, aeTheoNut, bang);

    // Bảo vệ chống tự đoán thang[0] khi có chồng GIAI_CHONG dạng CHUA_PHAN_DINH
    const chongCanPhanXu = timChongChuaPhanDinh(bang, ganDieuKien);
    if (chongCanPhanXu) {
      const cauHoiCanHoi = [];
      for (const cap of chongCanPhanXu.capLienQuan) {
        for (const g of cap.gcCap) {
          cauHoiCanHoi.push({
            id: g.id || `gc:${cap.A}:${cap.B}`,
            cauHoi: `Cần xác định yếu tố phân xử (chức năng chính / đặc tính cơ bản theo ${g.cach || 'QUY_TAC_3'}) giữa "${duLieu.tenNut(cap.A)}" và "${duLieu.tenNut(cap.B)}".`,
            nguon: g.nguon || '',
            trich: g.trich || '',
          });
        }
      }
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'CHONG_CAN_PHAN_XU',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: chongCanPhanXu.ungVien,
        cauHoiCanHoi,
      });
    }

    const r = doBangAnhEm(hienTai, ganDieuKien, new Map([[hienTai, bang]]), {
      L: { cay: duLieu.cay },
      nguongById: duLieu.nguongTheoId,
    });

    if (r.trangThai === 'DICH') {
      hienTai = r.dich;
      duongDi.push(hienTai);
      const capMoi = capCuaNutBieu(hienTai);
      if (capMoi > capDaChot) {
        capDaChot = capMoi;
        maDaChot = hienTai.slice(5);
      }
      continue;
    }

    if (r.trangThai === 'RE_NHANH') {
      const thieuIds = Array.isArray(r.thieuIds) && r.thieuIds.length
        ? r.thieuIds
        : (r.cauHoiToiThieu || []).filter((c) => ganDieuKien[c.id] === undefined).map((c) => c.id);
      const seen = new Set();
      const seenMuc = new Set();
      const cauHoiCanHoi = [];
      for (const id of thieuIds) {
        if (!id || seen.has(id) || laThamChieu(id)) continue;
        seen.add(id);
        const dk = duLieu.dkTheoId.get(id);
        const ckTruc = dk?.truc ? duLieu.cauKhachTheoChaTruc?.get(`${hienTai}|${dk.truc}`) : null;
        for (const muc of taoCacMucCauHoi(id, cauHoiPhuMap)) {
          if (seenMuc.has(muc.id)) continue;
          seenMuc.add(muc.id);
          if (ckTruc?.cauHoi) muc.cauKhachTheoTruc = ckTruc.cauHoi;
          cauHoiCanHoi.push(muc);
        }
      }
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'RE_NHANH',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: r.chuaRo || [],
        cauHoiCanHoi,
      });
    }

    if (r.trangThai === 'CHONG_LAP') {
      const cauHoiCanHoi = (r.ungVien || []).map((nutId) => ({
        id: `chong:${nutId}`,
        cauHoi: `Cần xác định rõ hàng thuộc nhánh "${duLieu.tenNut(nutId)}" hay nhánh còn lại (chồng chưa có luật phân xử).`,
        nguon: `${nutId}#1`,
        trich: duLieu.tenNut(nutId),
      }));
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'CHONG_LAP',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienConLai: r.ungVien || [],
        cauHoiCanHoi,
      });
    }

    if (r.trangThai === 'NGOAI_PHAM_VI') {
      return ketThuc({
        ketQua: 'NGOAI_PHAM_VI',
        lyDo: 'NGOAI_PHAM_VI',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
        nutLoai: r.nutLoai,
      });
    }

    if (r.trangThai === 'HO_PHU') {
      return ketThuc({
        ketQua: 'CHUA_DU_DU_KIEN',
        lyDo: 'HO_PHU',
        capDaChot,
        maDaChot,
        nhom4,
        duongDi,
        ungVien4So,
        ungVienNgoaiKho,
      });
    }

    break;
  }

  return ketThuc({
    ketQua: 'CHUA_DU_DU_KIEN',
    lyDo: 'DUNG_NUT',
    capDaChot,
    maDaChot,
    nhom4,
    duongDi,
    ungVien4So,
    ungVienNgoaiKho,
  });
}

// ============================================================================
// Người trả lời qua Antigravity Language Server nội bộ (V1.1: bắt buộc bangChung nguyên văn)
// ============================================================================

export function tenMoHinhThucKyVong(model) {
  if (model === 'flash_lite') return 'gemini-3.5-flash-lite';
  return model;
}

function docPhanHoiTuTranscript(convId, brainRoot) {
  const base = path.join(brainRoot, convId, '.system_generated', 'logs');
  const tp = path.join(base, 'transcript.jsonl');
  const fp = path.join(base, 'transcript_full.jsonl');
  if (!fs.existsSync(tp)) return { done: false, error: null, actualModel: null, content: '' };

  const lines = fs.readFileSync(tp, 'utf8').split(/\r?\n/).filter(Boolean);
  const steps = [];
  for (const l of lines) {
    try { steps.push(JSON.parse(l)); } catch { /* ignore partial write */ }
  }
  const errStep = steps.find((s) => s.status === 'ERROR');
  if (errStep) {
    return {
      done: false,
      error: String(errStep.error || errStep.content || 'ERROR'),
      actualModel: errStep.model || null,
      content: '',
    };
  }
  const planners = steps.filter((s) => s.type === 'PLANNER_RESPONSE');
  const last = planners[planners.length - 1];
  const toolCalls = last?.tool_calls || [];
  const done = Boolean(last && last.status === 'DONE' && toolCalls.length === 0);
  if (!done) return { done: false, error: null, actualModel: last?.model || null, content: '' };

  let content = String(last.content || '');
  if (Array.isArray(last.truncated_fields) && last.truncated_fields.includes('content') && fs.existsSync(fp)) {
    for (const fl of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
      if (!fl.trim()) continue;
      try {
        const obj = JSON.parse(fl);
        if (obj.step_index === last.step_index && obj.type === 'PLANNER_RESPONSE') {
          content = String(obj.content || content);
          break;
        }
      } catch { /* ignore */ }
    }
  }
  return {
    done: true,
    error: null,
    actualModel: last.actual_model || last.model || null,
    content,
  };
}

function trichJsonDoiTuong(text) {
  const s = String(text || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cand = fenced ? fenced[1].trim() : s;
  try {
    const o = JSON.parse(cand);
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch { /* fallback */ }
  const first = cand.indexOf('{');
  const last = cand.lastIndexOf('}');
  if (first >= 0 && last > first) {
    const o = JSON.parse(cand.slice(first, last + 1));
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  }
  throw new Error(`Không trích được JSON trả lời (đầu: ${s.slice(0, 140)})`);
}

function laLoiHanMuc(msg) {
  return /quota|resource_exhausted|rate.?limit|limit.?reached|capacity.?exhausted|HTTP 429/i.test(String(msg || ''));
}

export function taoNguoiTraLoiAntigravity({
  model,
  timeoutMs = 150_000,
  chunkSize = 100,
  lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS,
  csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN,
  projectId = process.env.ANTIGRAVITY_PROJECT_ID,
  brainRoot = DEFAULT_BRAIN_ROOT,
  cacheFile = null,
} = {}) {
  if (!model) throw new Error('taoNguoiTraLoiAntigravity: thiếu model');
  if (!lsAddress || !csrfToken) throw new Error('Thiếu ANTIGRAVITY_LS_ADDRESS hoặc ANTIGRAVITY_CSRF_TOKEN');

  const expectedActualModel = tenMoHinhThucKyVong(model);
  const headers = {
    'Content-Type': 'application/json',
    'Connect-Protocol-Version': '1',
    'x-antigravity-csrf-token': csrfToken,
  };

  // Tự động dọn mọi hội thoại tạm đang mở nếu tiến trình bị ngắt giữa chừng (SIGINT/SIGTERM)
  const activeTempConvs = new Set();
  const cleanupActiveConvs = async () => {
    const ids = [...activeTempConvs];
    activeTempConvs.clear();
    await Promise.allSettled(ids.map((id) => fetch(`http://${lsAddress}/product.v1.ConversationService/DeleteConversation`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ conversationId: id }),
    }).catch(() => {})));
  };
  if (!globalThis.__diBangCleanupRegistered) {
    globalThis.__diBangCleanupRegistered = new Set();
    for (const sig of ['SIGINT', 'SIGTERM']) {
      process.once(sig, async () => {
        await Promise.allSettled([...globalThis.__diBangCleanupRegistered].map((fn) => fn()));
        process.exit(130);
      });
    }
  }
  globalThis.__diBangCleanupRegistered.add(cleanupActiveConvs);

  // Nạp bộ nhớ đệm V1.1 theo (expectedActualModel, dauVao, loaiKiem, cauHoi)
  const resolvedCacheFile = cacheFile || (
    process.env.OZ_STATION_CACHE_DIR
      ? path.join(process.env.OZ_STATION_CACHE_DIR, `di-bang-${expectedActualModel.replace(/[^a-z0-9._-]+/gi, '_')}.jsonl`)
      : null
  );
  const cacheMap = new Map();
  if (resolvedCacheFile && fs.existsSync(resolvedCacheFile)) {
    for (const line of fs.readFileSync(resolvedCacheFile, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const rec = JSON.parse(line);
        if (rec?.k && rec?.v && typeof rec.v === 'object') cacheMap.set(rec.k, rec);
      } catch { /* ignore corrupted tail line */ }
    }
  }
  if (resolvedCacheFile) fs.mkdirSync(path.dirname(resolvedCacheFile), { recursive: true });

  function khoaCache(dauVao, loaiKiem, cauHoi) {
    return crypto.createHash('sha256')
      .update(`v1.1-clean\0${expectedActualModel}\0${chuanHoaChuoiKhop(dauVao)}\0${loaiKiem || 'DIEU_KIEN_DU_KIEN'}\0${cauHoi}`)
      .digest('hex')
      .slice(0, 24);
  }

  async function callRpc(method, payload) {
    const res = await fetch(`http://${lsAddress}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    return { ok: res.ok, status: res.status, json, text };
  }

  async function hoiMotLo(dauVao, loCauHoi) {
    const lines = loCauHoi.map((q) => `- ${q.ma} [${q.loaiKiem || 'DIEU_KIEN_DU_KIEN'}]: ${q.cauHoi}`).join('\n');
    const prompt = `KHÔNG lập kế hoạch, KHÔNG gọi bất kỳ công cụ nào, KHÔNG chọn mã HS. Suy nghĩ thật ngắn gọn và trả JSON ngay.
Bạn là người kiểm tra dữ kiện thuần túy theo chuẩn bằng chứng nguyên văn.
Với MỖI câu hỏi, trả về đối tượng {"traLoi":"CO"|"KHONG"|"KHONG_RO","bangChung":"<chuỗi con nguyên văn chép y nguyên từ ĐẦU VÀO>"}:

LUẬT CỨNG (MÁY SẼ KIỂM TỪNG KÝ TỰ, KHÔNG KHỚP SẼ ĐỔI THÀNH KHONG_RO):
1. Nếu traLoi là "CO" hoặc "KHONG", trường "bangChung" BẮT BUỘC phải là một chuỗi con NGUYÊN VĂN có mặt đúng từng ký tự trong mục "Đầu vào của khách" bên dưới. Cấm diễn giải lại, cấm tự bịa từ không có trong đầu vào.
2. Với câu gắn nhãn [DIEU_KIEN_DU_KIEN]:
   - Chỉ trả "CO" khi "bangChung" khẳng định trực tiếp điều câu hỏi nêu.
   - Chỉ trả "KHONG" khi "bangChung" phủ định trực tiếp (ví dụ "không phải...", "chưa lắp...") HOẶC nêu tên một vật liệu/loại hàng khác loại trừ lẫn nhau hoàn toàn với điều câu hỏi nêu (ví dụ "bàn ăn bằng gỗ sồi" không thể là "ghế ngồi"; "chai thủy tinh" không thể là "bình gốm sứ").
   - TUYỆT ĐỐI KHÔNG ĐOÁN: Nếu câu hỏi hỏi về một tính năng/công dụng/kiểu cấu tạo/ngưỡng số/nguồn cấp/ứng dụng phụ KHÔNG ĐƯỢC NHẮC TỚI trong đầu vào (ví dụ: đầu vào chỉ ghi "cà phê rang chưa xay" mà câu hỏi hỏi "đã khử cafein chưa?", hoặc chỉ ghi "áo sơ mi nam vải bông" mà hỏi "có dùng cho bảo hộ phòng sạch công nghiệp không?", hoặc chỉ ghi "chai thủy tinh đựng nước 500 ml" mà hỏi "có chịu nhiệt dùng trong phòng thí nghiệm không?"), KHÔNG ĐƯỢC lấy tên hàng chung làm bangChung để đoán "KHONG" — BẮT BUỘC trả {"traLoi":"KHONG_RO","bangChung":""}.
3. Riêng câu gắn nhãn [LOAI_TRU_VE_0_DU_KIEN] (câu loại trừ vế 0):
   - Trả "CO" nếu bangChung khớp điều bị loại trừ.
   - Được trả "KHONG" nếu bangChung là cụm nguyên văn nêu BẢN CHẤT HÀNG (ví dụ "hạt cà phê sống", "chai thủy tinh rỗng") mâu thuẫn trực tiếp với điều kiện loại trừ đó; nếu chưa rõ hàng có mang đặc tính bị loại trừ hay không thì trả {"traLoi":"KHONG_RO","bangChung":""}.
4. Khi traLoi là "KHONG_RO", để "bangChung": "".

Trả về DUY NHẤT 1 đối tượng JSON dạng:
{"Q1":{"traLoi":"CO"|"KHONG"|"KHONG_RO","bangChung":"..."},...}

Đầu vào của khách: ${dauVao}

Danh sách câu hỏi:
${lines}`;

    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, attempt * 5000));
      let convId = null;
      try {
        const payload = {
          title: `[M-83 V1.1 Q] ${model}`,
          model,
          prompt: [{ text: prompt }],
        };
        if (projectId) payload.projectId = projectId;

        const created = await callRpc('CreateConversation', payload);
        if (!created.ok || !created.json?.conversation?.id) {
          const msg = `CreateConversation HTTP ${created.status}: ${created.text.slice(0, 240)}`;
          if (laLoiHanMuc(msg)) {
            const err = new Error(msg);
            err.code = 'QUOTA_EXCEEDED';
            throw err;
          }
          throw new Error(msg);
        }
        convId = created.json.conversation.id;
        activeTempConvs.add(convId);

        const startedAt = Date.now();
        const deadline = startedAt + timeoutMs;
        let info = { done: false, error: null, actualModel: null, content: '' };
        let pollTick = 0;
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 1000));
          pollTick += 1;
          info = docPhanHoiTuTranscript(convId, brainRoot);
          if (info.done || info.error) break;
          if (Date.now() - startedAt >= 6000 && pollTick % 3 === 0) {
            const g = await callRpc('GetConversation', { conversationId: convId }).catch(() => null);
            const runState = g?.json?.state?.runState || g?.json?.conversation?.state?.runState;
            if (runState === 'RUN_STATE_IDLE') {
              await new Promise((r) => setTimeout(r, 500));
              info = docPhanHoiTuTranscript(convId, brainRoot);
              if (info.done || info.error) break;
              const err = new Error(`Hội thoại ${convId} (${model}) dừng SILENT_IDLE không phản hồi (nghi chạm trần hạn mức)`);
              err.code = 'QUOTA_EXCEEDED';
              throw err;
            }
          }
        }

        if (info.error) {
          if (laLoiHanMuc(info.error)) {
            const err = new Error(`Lỗi hạn mức ${model}: ${info.error}`);
            err.code = 'QUOTA_EXCEEDED';
            throw err;
          }
          throw new Error(`Hội thoại ${convId} lỗi: ${info.error.slice(0, 240)}`);
        }
        if (!info.done) {
          throw new Error(`Hội thoại ${convId} (${model}) quá thời gian ${timeoutMs}ms`);
        }
        if (info.actualModel !== expectedActualModel) {
          throw new Error(`Lệch mô hình: yêu cầu "${expectedActualModel}" nhưng thực chạy "${info.actualModel}"`);
        }

        const parsed = trichJsonDoiTuong(info.content);
        const traLoi = {};
        for (const q of loCauHoi) {
          const item = parsed[q.ma];
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            traLoi[q.ma] = {
              traLoi: chuanCauTraLoi(item.traLoi ?? item.answer ?? item.ketQua),
              bangChung: chuanHoaChuoiKhop(item.bangChung ?? item.evidence ?? ''),
            };
          } else {
            traLoi[q.ma] = { traLoi: chuanCauTraLoi(item), bangChung: '' };
          }
        }
        return { traLoi, actualModel: info.actualModel };
      } catch (err) {
        lastErr = err;
        if (err?.code === 'QUOTA_EXCEEDED') throw err;
      } finally {
        if (convId) {
          activeTempConvs.delete(convId);
          await callRpc('DeleteConversation', { conversationId: convId }).catch(() => {});
        }
      }
    }
    throw lastErr;
  }

  return async function traLoiAntigravity(dauVao, dsCauHoi) {
    const t0 = Date.now();
    const traLoi = {};
    const chuaCo = [];

    for (const q of dsCauHoi) {
      const k = khoaCache(dauVao, q.loaiKiem, q.cauHoi);
      const hit = cacheMap.get(k);
      if (hit) {
        traLoi[q.ma] = hit.v;
      } else {
        chuaCo.push({ ...q, _k: k });
      }
    }

    const usedModels = new Set();
    if (chuaCo.length === 0 && dsCauHoi.length > 0) {
      usedModels.add(expectedActualModel);
    }

    for (let i = 0; i < chuaCo.length; i += chunkSize) {
      const slice = chuaCo.slice(i, i + chunkSize);
      const reindexed = slice.map((item, idx) => ({
        ma: `Q${idx + 1}`,
        cauHoi: item.cauHoi,
        loaiKiem: item.loaiKiem || 'DIEU_KIEN_DU_KIEN',
      }));
      const res = await hoiMotLo(dauVao, reindexed);
      usedModels.add(res.actualModel);
      const appendLines = [];
      for (let j = 0; j < slice.length; j += 1) {
        const orig = slice[j];
        const v = res.traLoi[`Q${j + 1}`] || { traLoi: 'KHONG_RO', bangChung: '' };
        traLoi[orig.ma] = v;
        const rec = { k: orig._k, v, m: res.actualModel };
        cacheMap.set(orig._k, rec);
        appendLines.push(JSON.stringify(rec));
      }
      if (resolvedCacheFile && appendLines.length > 0) {
        fs.appendFileSync(resolvedCacheFile, `${appendLines.join('\n')}\n`, 'utf8');
      }
    }

    return {
      traLoi,
      actualModel: [...usedModels][0] || expectedActualModel,
      actualModels: [...usedModels],
      thoiGianMs: Date.now() - t0,
    };
  };
}

// ============================================================================
// CLI
// ============================================================================

function inHuongDan() {
  console.log(`Cách dùng: node scripts/di-bang/di-bang.mjs --mo-ta "<mô tả hàng>" [tùy chọn]

Máy đi bảng thử V1.1 (4 -> 6 -> 8) theo ADR-0012:
  - Cổng máy kiểm bằng chứng nguyên văn (bangChung)
  - Cửa vào lib/tim-truoc.js (timTruoc)
  - Điều kiện THAM_CHIEU đi sang nút đích, không hỏi mô hình
  - Gom câu dữ kiện 1 lượt mỗi nút

Tùy chọn:
  --help, -h               In hướng dẫn này rồi thoát 0
  --mo-ta "<chuỗi>"        Mô tả hàng cần đi bảng (tên, chất liệu, công dụng, thông số)
  --nhom <4so>             Chỉ định thẳng nhóm 4 số (vd: 3926, 4016, 8516, 9405)
  --model <ten>            Mô hình người trả lời trong Antigravity (vd: gemini-4-argon-high, claude-opus-5-5-high)
  --lop-di-bang-dir <dir>  Thư mục lớp dẫn đường M-84 (mặc định tự đọc data/ho-so-ma/lop-di-bang nếu có)
  --mock-tra-loi <json>    JSON trả lời giả lập hoặc đường dẫn tệp JSON (test offline)
  --chuong <ds>            Danh sách chương phân cách dấu phẩy (mặc định: 39,40,84,85,94)
  --json                   In toàn bộ kết quả ở định dạng JSON
`);
}

function phanTichThamSo(argv) {
  const args = { chuong: CHUONG_MAC_DINH, json: false, lopDiBangDir: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--json') args.json = true;
    else if (a === '--mo-ta') args.moTa = argv[++i];
    else if (a === '--nhom') args.nhom = argv[++i];
    else if (a === '--model') args.model = argv[++i];
    else if (a === '--lop-di-bang-dir') args.lopDiBangDir = path.resolve(argv[++i]);
    else if (a === '--mock-tra-loi') args.mockTraLoi = argv[++i];
    else if (a === '--chuong') args.chuong = String(argv[++i] || '').split(',').filter(Boolean);
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = phanTichThamSo(process.argv.slice(2));
  if (args.help) {
    inHuongDan();
    process.exit(0);
  }
  if (!args.moTa) {
    console.error('Thiếu --mo-ta "<mô tả hàng>". Dùng --help để xem hướng dẫn.');
    process.exit(2);
  }

  const duLieu = napDuLieuDiBang({ chuongs: args.chuong, lopDiBangDir: args.lopDiBangDir });
  let traLoiFn;
  let kiemBangChung = true;
  if (args.mockTraLoi) {
    const raw = fs.existsSync(args.mockTraLoi) ? fs.readFileSync(args.mockTraLoi, 'utf8') : args.mockTraLoi;
    const mockMap = JSON.parse(raw);
    kiemBangChung = false;
    traLoiFn = async (_moTa, dsCauHoi) => {
      const traLoi = {};
      for (const q of dsCauHoi) traLoi[q.ma] = mockMap[q.ma] || mockMap[q.cauHoi] || 'KHONG_RO';
      return { traLoi, actualModel: 'mock-offline' };
    };
  } else {
    traLoiFn = taoNguoiTraLoiAntigravity({ model: args.model || 'gemini-4-argon-high' });
  }

  const kq = await diBangMotCa(args.moTa, { duLieu, traLoiFn, nhomChiDinh: args.nhom || null, kiemBangChung });
  if (args.json) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(`Kết quả: ${kq.ketQua} (${kq.lyDo}) | Mã 8 số: ${kq.ma8So || '—'} | Mức đã chốt: ${kq.capDaChot} (${kq.maDaChot || '—'})`);
    console.log(`Đường đi: ${kq.duongDi.join(' -> ') || '—'} | Lượt hỏi: ${kq.soLuotGoi} (${kq.soCauDaHoiNguoiTraLoi} câu, đổi KHONG_RO do bằng chứng: ${kq.soLanDoiKhongRoDoBangChung}) | ${(kq.thoiGianMs / 1000).toFixed(2)}s`);
    if (kq.cauHoiCanHoi.length > 0) {
      console.log('Câu cần hỏi khách:');
      for (const c of kq.cauHoiCanHoi) console.log(`  - ${c.cauKhachTheoTruc || c.cauHoi}`);
    }
  }
}
