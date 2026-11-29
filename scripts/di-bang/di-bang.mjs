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
  laPhuCuaNhau,
  chuanNguongSo,
  chongKhoang,
} from '../ho-so-ma/bang-anh-em.mjs';

const require = createRequire(import.meta.url);
const G = require('../../lib/ho-so-ma/ghep.js');
const { timTruoc } = require('../../lib/tim-truoc.js');
const danChieu = require('../../lib/do-thi/dan-chieu.js');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..');
export const CHUONG_MAC_DINH = ['39', '40', '84', '85', '94'];
export const DEFAULT_LOAI_TRUC_V16_PATH = path.join(REPO_ROOT, 'docs', 'di-bang', 'thu-loai-truc-4-nhom.json');

export function layTatCaChuongDocMotLan(gocRepo = REPO_ROOT) {
  const dir = path.join(gocRepo, 'data', 'ho-so-ma', 'doc-mot-lan');
  if (!fs.existsSync(dir)) return [...CHUONG_MAC_DINH];
  const ds = fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{2}$/.test(d.name))
    .map((d) => d.name)
    .sort();
  return ds.length > 0 ? ds : [...CHUONG_MAC_DINH];
}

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
  const canhTranhTheoNut = new Map();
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
      } else if (r.loai === 'CANH_TRANH') {
        if (!canhTranhTheoNut.has(r.nut)) canhTranhTheoNut.set(r.nut, []);
        canhTranhTheoNut.get(r.nut).push(r);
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
        const chaKey = row?.nut || row?.cha;
        const cauTxt = row?.cau || row?.cauHoi || '';
        if (chaKey && row?.truc && cauTxt) {
          cauKhachTheoChaTruc.set(`${chaKey}|${row.truc}`, { ...row, cha: chaKey, cauHoi: cauTxt });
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
    canhTranhTheoNut,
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
export async function chonUngVien4So(moTa, duLieu, { thongSo = null, maxUngVien = 10 } = {}) {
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

// ============================================================================
// V1.6 thử (#2506) — Opt-in (mặc định TẮT để bảo toàn 100% V1.0–V1.5):
// - R1: Chấp nhận KHONG trên trục định danh khi bằng chứng nguyên văn là tên hàng cụ thể
//       (không chỉ lặp lại chữ của nhóm 4 số, dòng cha hoặc cụm chung chung).
// - R2: Máy tự suy câu phần bù (vd 85167:8103, truAnhEm) từ kết quả các anh em đứng trên sau R1.
// ============================================================================

const CUM_CHUNG_V16_R1 = [
  'cao su lưu hóa không xốp',
  'cao su lưu hoá không xốp',
  'cao su lưu hóa có xốp',
  'cao su lưu hoá có xốp',
  'cao su lưu hóa xốp',
  'cao su lưu hoá xốp',
  'cao su lưu hóa',
  'cao su lưu hoá',
  'cao su không xốp',
  'cao su có xốp',
  'cao su xốp',
  'cao su cứng',
  'cao su tự nhiên',
  'cao su tổng hợp',
  'không xốp',
  'có xốp',
  'bằng plastic',
  'bằng nhựa',
  'chất dẻo',
  'điện gia dụng',
  'nhiệt điện',
  'dùng điện',
  'bằng điện',
  'chạy điện',
  'gia đình',
  'gia dụng',
  'dân dụng',
  'đèn chiếu sáng',
  'bộ đèn',
  'chiếu sáng',
  'phát sáng',
  'mặt hàng',
  'sản phẩm',
  'hàng hóa',
  'hàng hoá',
  'vật liệu',
  'thiết bị',
  'dụng cụ',
  'chi tiết',
  'bộ phận',
  'phụ kiện',
  'loại khác',
  'tương tự',
  'các loại',
  'một số',
  'sử dụng trong',
  'dùng trong',
  'dùng cho',
  'được làm',
  'làm bằng',
  'cấu tạo từ',
  'lắp đặt',
];

const RE_CUM_CHUNG_V16_R1 = CUM_CHUNG_V16_R1.map(
  (p) => new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu'),
);

const TU_CHUNG_DON_V16_R1 = new Set([
  ...TU_HU_PHU_DINH,
  'không', 'chưa', 'trừ', 'ngoại', 'nhựa', 'plastic', 'cao', 'su', 'xốp', 'cứng',
  'điện', 'nhiệt', 'gia', 'đình', 'dân', 'sử', 'kiểu', 'dạng', 'kể', 'gồm', 'bao',
  'đã', 'đang', 'từ', 'đến', 'tới', 'vào', 'ra', 'này', 'đó', 'nào', 'mọi', 'cả',
  'chúng', 'tương', 'tự', 'chuyên', 'phổ', 'thông', 'thường', 'tính', 'mẫu', 'cỡ',
  'cấp', 'độ', 'biểu', 'số', 'nhiều', 'khác',
  'rubber', 'plastics', 'vulcanised', 'vulcanized', 'cellular', 'non', 'hard',
  'other', 'articles', 'parts', 'electric', 'electrical', 'electro', 'thermic',
  'domestic', 'lamps', 'lighting', 'fittings', 'luminaires', 'and', 'or', 'of',
  'for', 'with', 'in', 'the', 'not', 'than',
]);

function tachTuChuanV16(raw) {
  const s = chuanHoaChuoiKhop(raw).toLowerCase();
  const out = [];
  for (const m of s.matchAll(/[\p{L}\p{N}]+/gu)) {
    const tok = m[0];
    if (tok.length < 2 || /^\d+$/.test(tok)) continue;
    out.push(tok);
  }
  return out;
}

/**
 * Nạp bảng gán thử loại trục cho 4 nhóm vàng (V1.6 thử, docs/di-bang/thu-loai-truc-4-nhom.json).
 */
export function napBangLoaiTrucV16(jsonPath = DEFAULT_LOAI_TRUC_V16_PATH) {
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const theoNhomTruc = new Map();
  for (const [ma4, ds] of Object.entries(raw?.trucTheoNhom || {})) {
    const nhom = String(ma4).replace(/\D/g, '').slice(0, 4);
    for (const item of ds || []) {
      if (!item?.truc || !item?.loai) continue;
      const key = `${nhom}|${chuanHoaChuoiKhop(item.truc).toLowerCase()}`;
      theoNhomTruc.set(key, {
        nhom,
        truc: item.truc,
        loai: item.loai,
        nguonGan: item.nguonGan || 'MO_HINH_SOAT',
        lyDo: item.lyDo || '',
      });
    }
  }
  return {
    meta: raw,
    theoNhomTruc,
    tra(nutOrMa4, truc) {
      const ma4 = String(nutOrMa4 || '').replace(/^bieu:/, '').slice(0, 4);
      const tNorm = chuanHoaChuoiKhop(truc || '').toLowerCase();
      if (ma4.length !== 4 || !tNorm) return null;
      return theoNhomTruc.get(`${ma4}|${tNorm}`) || null;
    },
    traLoaiTruc(nutOrMa4, truc) {
      return this.tra(nutOrMa4, truc)?.loai || null;
    },
  };
}

export const DEFAULT_LOAI_NHANH_V16_PATH = path.join(REPO_ROOT, 'docs', 'di-bang', 'thu-loai-nhanh-4-nhom.json');

/** R1' (#2506): bảng kiểu từng dòng anh em có tên — TEN_LOAI (gọi tên một vật) hoặc PHAM_TRU (định nghĩa bằng công dụng, thuộc tính). Nút ngoài bảng trả null. */
export function napBangLoaiNhanhV16(jsonPath = DEFAULT_LOAI_NHANH_V16_PATH) {
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const theoNut = new Map();
  for (const x of raw?.dong || []) {
    if (x?.nut && (x.kieu === 'TEN_LOAI' || x.kieu === 'PHAM_TRU')) theoNut.set(x.nut, x.kieu);
  }
  return {
    meta: { phienBan: raw?.phienBan || null, nguoiSoat: raw?.nguoiSoat || null, soDong: theoNut.size },
    theoNut,
    tra(nut) { return theoNut.get(nut) ?? null; },
  };
}

/**
 * Kiểm 3 điều kiện của R1 (V1.6 thử):
 * - Điều 1: trục của câu nhánh thuộc loại `dinh_danh` trong bảng loại trục.
 * - Điều 2: bằng chứng nguyên văn đã qua cổng khớp chuỗi con (bc có ít nhất 2 ký tự chữ/số).
 * - Điều 3: bằng chứng nêu tên hàng cụ thể, không chỉ lặp lại chữ của nhóm 4 số hay dòng cha.
 */
export function kiemTenHangCuTheR1(bc, dk, boiCanhTruc = null, tenNutFn = null) {
  const loaiNhanhBang = boiCanhTruc?.loaiNhanhV16 || null;
  if (loaiNhanhBang) {
    // R1' (#2506): xét kiểu chính dòng anh em; dòng PHAM_TRU hoặc ngoài bảng không được loại bằng tên hàng.
    if (loaiNhanhBang.tra(dk?.nut) !== 'TEN_LOAI') {
      return { dat: false, lyDoChan: 'DIEU_1_DONG_PHAM_TRU', loaiTruc: null, tuCuThe: [] };
    }
  } else {
    const loaiTrucBang = boiCanhTruc?.loaiTrucV16 || null;
    if (!loaiTrucBang || !dk?.truc) {
      return { dat: false, lyDoChan: 'DIEU_1_KHONG_CO_TRONG_BANG_TRUC', loaiTruc: null, tuCuThe: [] };
    }
    const mucTruc = loaiTrucBang.tra(dk.nut, dk.truc);
    if (!mucTruc) {
      return { dat: false, lyDoChan: 'DIEU_1_KHONG_CO_TRONG_BANG_TRUC', loaiTruc: null, tuCuThe: [] };
    }
    if (mucTruc.loai !== 'dinh_danh') {
      return { dat: false, lyDoChan: 'DIEU_1_TRUC_THUOC_TINH', loaiTruc: mucTruc.loai, tuCuThe: [] };
    }
  }

  const bcSach = chuanHoaChuoiKhop(bc);
  if (bcSach.length < 2 || !/[\p{L}\p{N}]/u.test(bcSach)) {
    return { dat: false, lyDoChan: 'DIEU_2_THIEU_BANG_CHUNG', loaiTruc: 'dinh_danh', tuCuThe: [] };
  }

  // R1' (#2506): điều 3 (đếm từ cụ thể) là phép so từng từ, tắt được bằng r1Dieu3: false.
  if (boiCanhTruc?.r1Dieu3 === false) {
    return { dat: true, lyDoChan: null, loaiTruc: loaiNhanhBang ? 'TEN_LOAI' : 'dinh_danh', tuCuThe: [] };
  }

  // Bước 3a: bóc cụm chung chung nhiều từ trước khi tách từ đơn (giữ nguyên từ đơn như "mặt" trong "Máy sấy khô mặt")
  let bcCon = bcSach.toLowerCase();
  for (const re of RE_CUM_CHUNG_V16_R1) {
    bcCon = bcCon.replace(re, ' ');
  }

  // Bước 3b: thu thập toàn bộ từ của nhóm 4 số và dòng cha để loại trừ việc lặp lại chữ của nhóm/cha
  const fnTen = tenNutFn || boiCanhTruc?.tenNut || null;
  const tuNhomVaCha = new Set();
  const ma4 = String(dk.nut || '').replace(/^bieu:/, '').slice(0, 4);
  const nutNhom4 = ma4.length === 4 ? `bieu:${ma4}` : null;
  const nutCha = boiCanhTruc?.chaCuaNutCon?.get(dk.nut) || null;
  if (typeof fnTen === 'function') {
    if (nutNhom4) {
      for (const t of tachTuChuanV16(lamSachTenKhongMaHs(fnTen(nutNhom4)))) tuNhomVaCha.add(t);
    }
    if (nutCha && nutCha !== nutNhom4) {
      for (const t of tachTuChuanV16(lamSachTenKhongMaHs(fnTen(nutCha)))) tuNhomVaCha.add(t);
    }
  }

  const tuCuThe = [];
  const seen = new Set();
  for (const tok of tachTuChuanV16(bcCon)) {
    if (TU_CHUNG_DON_V16_R1.has(tok)) continue;
    if (tuNhomVaCha.has(tok)) continue;
    if (seen.has(tok)) continue;
    seen.add(tok);
    tuCuThe.push(tok);
  }

  if (tuCuThe.length === 0) {
    return {
      dat: false,
      lyDoChan: 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA',
      loaiTruc: 'dinh_danh',
      tuCuThe: [],
    };
  }

  return {
    dat: true,
    lyDoChan: null,
    loaiTruc: 'dinh_danh',
    tuCuThe,
  };
}

function dungBoiCanhTruc(bangTheoCha, dkTheoId, dkTheoNut = new Map(), lopDichTheoId = new Map()) {
  const chaCuaNutCon = new Map();
  const cumTheoChaTruc = new Map();
  const cumDacThuTheoChaNut = new Map();
  const capQuyTac3TheoCha = new Map();
  for (const [cha, bang] of bangTheoCha.entries()) {
    const qt3Set = new Set();
    for (const g of bang.giaiChong || []) {
      if (g?.cach === 'QUY_TAC_3' && Array.isArray(g.cap) && g.cap.length >= 2) {
        for (let i = 0; i < g.cap.length; i += 1) {
          for (let j = i + 1; j < g.cap.length; j += 1) {
            qt3Set.add(`${g.cap[i]}|${g.cap[j]}`);
            qt3Set.add(`${g.cap[j]}|${g.cap[i]}`);
          }
        }
      }
    }
    if (qt3Set.size > 0) capQuyTac3TheoCha.set(cha, qt3Set);

    const byNutCha = new Map();
    for (const ae of bang.anhEm || []) {
      chaCuaNutCon.set(ae.nut, cha);
      const ids = new Set();
      thuThapDkIdsTuCongThuc(ae?.congThuc, ids);
      const setDacThuAe = !ae.laLoaiKhac ? new Set() : null;
      for (const id of ids) {
        const dk = dkTheoId.get(id);
        if (!dk || (dk.ve === 0 && dk.phu === true)) continue;
        const cums = tachCumTrucTuDk(dk);
        if (setDacThuAe) {
          for (const c of cums) {
            if (c.length >= 4 && !TU_CHUNG_CUA_NHOM.has(c)) setDacThuAe.add(c);
          }
        }
        if (!dk.truc) continue;
        const key = `${cha}|${dk.truc}`;
        if (!cumTheoChaTruc.has(key)) cumTheoChaTruc.set(key, new Map());
        const byAe = cumTheoChaTruc.get(key);
        if (!byAe.has(ae.nut)) byAe.set(ae.nut, new Set());
        const setAe = byAe.get(ae.nut);
        for (const cum of cums) setAe.add(cum);
      }
      if (setDacThuAe && setDacThuAe.size > 0) {
        byNutCha.set(ae.nut, setDacThuAe);
      }
    }
    if (byNutCha.size > 0) cumDacThuTheoChaNut.set(cha, byNutCha);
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

  return {
    chaCuaNutCon,
    cumTheoChaTruc,
    cumDacThuTheoChaNut,
    capQuyTac3TheoCha,
    cumTheoNhom4Truc,
    cumDacThuTheoNhom4,
  };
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

const TU_CHUNG_THUOC_TINH_R1P = new Set(['các', 'và', 'có', 'của', 'cho', 'loại', 'khác', 'dùng', 'trong', 'hoặc', 'bằng', 'là', 'đã', 'được', 'những', 'sản', 'phẩm', 'hàng', 'hóa', 'hoá', 'với', 'từ', 'để', 'như', 'đó', 'này', 'một', 'kể', 'cả']);

function tuNoiDungR1p(s) {
  return String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}\p{N}]+/u)
    .map((w) => w.trim()).filter((w) => w.length >= 2 && !TU_CHUNG_THUOC_TINH_R1P.has(w));
}

/**
 * R1' (#2506): với dòng PHAM_TRU (định nghĩa bằng thuộc tính), câu KHÔNG chỉ hợp lệ khi từ phủ định đứng ngay trước
 * (cách tối đa một từ đệm) một từ đặc trưng của chính chữ dòng đó, tức từ không có trong chữ dòng cha và chữ nhóm 4 số.
 * Vd "không thể bơm hơi" phủ định được "Các sản phẩm có thể bơm hơi khác"; "không xốp" thì không.
 */
function khopPhuDinhThuocTinhR1p(bcLow, dk, boiCanhTruc) {
  const tenFn = boiCanhTruc?.tenNut;
  if (typeof tenFn !== 'function' || !dk?.nut) return false;
  const nut = dk.nut;
  const cha = boiCanhTruc?.chaCuaNutCon?.get(nut) || null;
  const nhom4 = `bieu:${String(nut).replace(/^bieu:/, '').slice(0, 4)}`;
  const nen = new Set([...tuNoiDungR1p(cha ? tenFn(cha) : ''), ...tuNoiDungR1p(tenFn(nhom4))]);
  const dacTrung = new Set(tuNoiDungR1p(tenFn(nut)).filter((w) => !nen.has(w)));
  if (!dacTrung.size) return false;
  const re = /(?:^|[^\p{L}])(?:không|chưa|chẳng)(?:\s+(?:phải|có|thể|được|là|bị|dùng))?\s+([\p{L}\p{N}]+)(?:\s+([\p{L}\p{N}]+))?/gu;
  for (const m of bcLow.matchAll(re)) {
    if (dacTrung.has(m[1]) || (m[2] && dacTrung.has(m[2]))) return true;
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

  // V1.4 (#2506): Ở cửa nhóm 4 số (^bieu:\d{4}$), câu nhận diện dương trả KHONG không còn dùng để loại nhóm
  // nên không bắt buộc bangChung (chỉ CO mới đòi bằng chứng nguyên văn cho từng phần tử).
  // Luật bằng chứng cho câu nhánh bên trong nhóm giữ nguyên như V1.2; mọi câu loại trừ (phu === true) ở cửa nhóm
  // hoặc vế 0 DU_KIEN (kể cả Chương 40 có ve >= 1 && phu === true) vẫn bắt buộc bằng chứng nguyên văn như V1.1.
  const laCuaNhom4So = /^bieu:\d{4}$/.test(dk?.nut || '');
  const laLoaiTruVe0DuKien = dk?.phu === true && loaiCau === 'DU_KIEN' && (dk?.ve === 0 || laCuaNhom4So);
  if (traLoiGoc === 'KHONG' && laCuaNhom4So && !laLoaiTruVe0DuKien) {
    return {
      traLoi: 'KHONG',
      traLoiGoc: 'KHONG',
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
  if (laNguongSo && !laLoaiTruVe0DuKien && !/\d/.test(bc)) {
    return {
      traLoi: 'KHONG_RO',
      traLoiGoc,
      bangChung: bc,
      hopLe: false,
      biDoiKhongRo: true,
      lyDoDoi: 'BANG_CHUNG_NGUONG_THIEU_SO',
    };
  }

  // V1.5 (#2506): Bảo vệ phạm vi chuyên dụng trên câu nhánh bảng con trả CO (không cho tự suy diễn
  // phạm vi công nghiệp / y tế / phòng thí nghiệm / hàng không khi đầu vào chỉ nêu chung chung).
  if (traLoiGoc === 'CO' && dk && !dk.phu && !laCuaNhom4So && loaiCau === 'DU_KIEN') {
    const tapItems = (Array.isArray(dk.tap) && dk.tap.length > 0 ? dk.tap : (dk.trich ? [dk.trich] : []))
      .map((x) => chuanHoaChuoiKhop(x))
      .filter(Boolean);
    if (tapItems.length > 0) {
      const phamViChuyenDung = [
        {
          reYeuCau: /(?<![\p{L}\p{N}])công\s+nghiệp(?![\p{L}\p{N}])/iu,
          rePhuDinh: /(?<![\p{L}\p{N}])(?:không\s+phải|trừ)\s+[^,;.]*công\s+nghiệp(?![\p{L}\p{N}])/iu,
          reDauVao: /(?<![\p{L}\p{N}])(?:công\s+nghiệp|nhà\s+máy|phân\s+xưởng|sản\s+xuất\s+hàng\s+loạt)(?![\p{L}\p{N}])/iu,
        },
        {
          reYeuCau: /(?<![\p{L}\p{N}])(?:y\s+tế|phẫu\s+thuật|nha\s+khoa|thú\s+y)(?![\p{L}\p{N}])/iu,
          rePhuDinh: /(?<![\p{L}\p{N}])(?:không\s+phải|trừ)\s+[^,;.]*(?:y\s+tế|phẫu\s+thuật|nha\s+khoa|thú\s+y)(?![\p{L}\p{N}])/iu,
          reDauVao: /(?<![\p{L}\p{N}])(?:y\s+tế|phẫu\s+thuật|nha\s+khoa|thú\s+y|bệnh\s+viện|phòng\s+khám|lâm\s+sàng)(?![\p{L}\p{N}])/iu,
        },
        {
          reYeuCau: /(?<![\p{L}\p{N}])phòng\s+thí\s+nghiệm(?![\p{L}\p{N}])/iu,
          rePhuDinh: /(?<![\p{L}\p{N}])(?:không\s+phải|trừ)\s+[^,;.]*phòng\s+thí\s+nghiệm(?![\p{L}\p{N}])/iu,
          reDauVao: /(?<![\p{L}\p{N}])(?:phòng\s+thí\s+nghiệm|thí\s+nghiệm)(?![\p{L}\p{N}])/iu,
        },
        {
          reYeuCau: /(?<![\p{L}\p{N}])hàng\s+không(?![\p{L}\p{N}])/iu,
          rePhuDinh: /(?<![\p{L}\p{N}])(?:không\s+phải|trừ)\s+[^,;.]*hàng\s+không(?![\p{L}\p{N}])/iu,
          reDauVao: /(?<![\p{L}\p{N}])(?:hàng\s+không|máy\s+bay|tàu\s+bay|phương\s+tiện\s+bay)(?![\p{L}\p{N}])/iu,
        },
      ];
      for (const pv of phamViChuyenDung) {
        const moiTapYeuCau = tapItems.every((s) => pv.reYeuCau.test(s) && !pv.rePhuDinh.test(s));
        if (moiTapYeuCau && !pv.reDauVao.test(dv)) {
          return {
            traLoi: 'KHONG_RO',
            traLoiGoc,
            bangChung: bc,
            hopLe: false,
            biDoiKhongRo: true,
            lyDoDoi: 'BANG_CHUNG_THIEU_PHAM_VI_CHUYEN_DUNG',
          };
        }
      }
    }
  }

  // V1.2 (giữ nguyên cho câu nhánh bên trong nhóm):
  // Trên câu nhánh bảng con (!laCuaNhom4So && !laLoaiTruVe0DuKien), KHONG chỉ hợp lệ khi bangChung
  // phủ định trực tiếp HOẶC nêu giá trị khác trên cùng trục (từ tap/trich anh em cùng truc).
  const laDieuKienCanKiemTruc = Boolean(dk)
    && !laLoaiTruVe0DuKien
    && !laCuaNhom4So
    && (Boolean(dk.truc) || (dk.ve || 0) >= 1);

  if (traLoiGoc === 'KHONG' && laDieuKienCanKiemTruc) {
    const bcLow = bc.toLowerCase();
    const ownPhrases = tachCumTrucTuDk(dk);
    const ownAndParentSet = new Set([
      ...ownPhrases,
      ...(Array.isArray(dk?.cumCha) ? dk.cumCha : []),
    ]);
    const idGoc = dk?.parentId || dk?.id;

    // (a) Phủ định trực tiếp giá trị của điều kiện (R1': dòng PHAM_TRU phải phủ định đúng từ đặc trưng của chính dòng đó)
    const laDongPhamTruR1pA = Boolean(boiCanhTruc?.loaiNhanhV16) && boiCanhTruc.loaiNhanhV16.tra(dk.nut) === 'PHAM_TRU';
    if (laDongPhamTruR1pA ? khopPhuDinhThuocTinhR1p(bcLow, dk, boiCanhTruc) : khopPhuDinhTrucTiep(bcLow, ownPhrases)) {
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

    // R1' (#2506): dòng PHAM_TRU định nghĩa bằng thuộc tính; cụm chữ của một dòng anh em xuất hiện trong mô tả
    // (vd "đệm" trong "đệm nước") không chứng minh hàng thiếu thuộc tính đó. Chỉ áp khi bộ đo truyền bảng kiểu dòng.
    const laDongPhamTruR1p = !laCuaNhom4So && Boolean(boiCanhTruc?.loaiNhanhV16) && boiCanhTruc.loaiNhanhV16.tra(dk.nut) === 'PHAM_TRU';
    if (!laDongPhamTruR1p && cumKhacCungTruc.some((cum) => bcLow.includes(cum))) {
      return {
        traLoi: 'KHONG',
        traLoiGoc,
        bangChung: bc,
        hopLe: true,
        biDoiKhongRo: false,
        lyDoDoi: null,
      };
    }

    // (c) V1.6 thử (opt-in qua boiCanhTruc.loaiTrucV16 — mặc định TẮT):
    // R1: Chấp nhận KHONG trên trục định danh khi bằng chứng nguyên văn là tên hàng cụ thể
    // không chỉ lặp lại chữ của nhóm 4 số hay dòng cha; trục thuộc tính giữ nguyên luật V1.2.
    if (boiCanhTruc?.loaiTrucV16 || boiCanhTruc?.loaiNhanhV16) {
      const r1 = kiemTenHangCuTheR1(bc, dk, boiCanhTruc, boiCanhTruc.tenNut || null);
      if (r1.dat) {
        return {
          traLoi: 'KHONG',
          traLoiGoc,
          bangChung: bc,
          hopLe: true,
          biDoiKhongRo: false,
          lyDoDoi: null,
          quaR1: true,
          trucR1: dk.truc || '',
          tuCuTheR1: r1.tuCuThe,
        };
      }
      return {
        traLoi: 'KHONG_RO',
        traLoiGoc,
        bangChung: bc,
        hopLe: false,
        biDoiKhongRo: true,
        lyDoDoi: 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC',
        lyDoChanR1: r1.lyDoChan,
        loaiTrucR1: r1.loaiTruc,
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

// Các nhóm "bộ phận có công dụng chung" theo Chú giải 2 Phần XV (tránh khớp nhầm toàn Phần XV như 73.26, 74.19, 82.05)
const NHOM_BO_PHAN_CONG_DUNG_CHUNG_PHAN_XV = new Set([
  '7307', '7312', '7315', '7317', '7318', '7320',
  '7412', '7413', '7415', '7507', '7609', '7614', '7616',
  '8301', '8302', '8306', '8308', '8310',
]);
const RE_BO_PHAN_CONG_DUNG_CHUNG = /bộ\s+phận\s+có\s+công\s+dụng\s+chung/iu;
export const MAX_CAU_HOI_LUOT_DAU = 3;

/** Kiểm tra một mã nhóm 4 số h có nằm trong phạm vi một đích dichItem (bieu:/chuong:/phan:) không. */
function nhom4KhopDich(ma4, dichItem, dk = null) {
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
    if (p === 'XV' && dk && RE_BO_PHAN_CONG_DUNG_CHUNG.test(`${dk.trich || ''} ${dk.cauHoi || ''}`)) {
      return NHOM_BO_PHAN_CONG_DUNG_CHUNG_PHAN_XV.has(ma4);
    }
    const dsCh = PHAN_SANG_CHUONG.get(p);
    return Boolean(dsCh && dsCh.has(ma4.slice(0, 2)));
  }
  return false;
}

/**
 * V1.6-G (#2506): gộp các câu hỏi khách còn lại của CÙNG một nút cha thành MỘT câu hỏi chọn.
 *
 * Luật (đóng cả hai chiều, theo #2506#issuecomment-7257719332):
 *  1. Câu được gộp: mọi điều kiện của câu đều thuộc các dòng anh em TRỰC TIẾP của cùng một nút cha.
 *     Mọi câu như vậy của một nút gộp thành một câu chọn.
 *  2. Câu không được gộp (giữ nguyên): câu thuộc tính bên dưới một dòng đã CÓ, câu thuộc nút khác, câu bằng chứng.
 *  3. Lựa chọn: mỗi dòng anh em còn mở (chưa bị loại, chưa CÓ) là một lựa chọn, theo thứ tự biểu;
 *     chữ lấy từ dữ liệu luật đã nạp (`ten` của dòng anh em), không gõ lại;
 *     mỗi lựa chọn mang `nut`, `chu` và `cacDieuKienIds` = tập điều kiện cũ của dòng đó;
 *     nút có dòng phần bù (Loại khác) thì thêm lựa chọn "Không thuộc dòng nào ở trên".
 */
export const LUA_CHON_KHONG_THUOC_DONG_NAO = 'Không thuộc dòng nào ở trên';

function gopCauHoiTheoNutCha(dsCauHoi, ctx) {
  const duLieu = ctx?.duLieu || null;
  const ganDieuKien = ctx?.ganDieuKien || {};
  if (!duLieu || !Array.isArray(dsCauHoi) || dsCauHoi.length === 0) return dsCauHoi || [];

  const chaCuaNutCon = duLieu.boiCanhTruc?.chaCuaNutCon || new Map();
  const nhomTheoCha = new Map();
  const chaCuaCau = new Map();
  const giuNguyen = [];

  const idsCuaCau = (q) => (Array.isArray(q.cacDieuKienIds) && q.cacDieuKienIds.length
    ? q.cacDieuKienIds
    : (duLieu.dkTheoId.has(q.id) ? [q.id] : []));

  for (const q of dsCauHoi) {
    const ids = idsCuaCau(q);
    const chas = new Set();
    let hopLe = ids.length > 0;
    for (const id of ids) {
      const dk = duLieu.dkTheoId.get(id);
      // Luật 2: câu bằng chứng (điều kiện loại trừ vế 0) giữ nguyên, không gộp.
      if (dk && dk.ve === 0 && dk.phu === true) { hopLe = false; break; }
      const nut = dk?.nut;
      const cha = nut ? chaCuaNutCon.get(nut) : null;
      if (!cha) { hopLe = false; break; }
      chas.add(cha);
    }
    // Luật 2: câu có điều kiện thuộc nhiều nút khác nhau thì không gộp, giữ nguyên.
    if (!hopLe || chas.size !== 1) {
      giuNguyen.push(q);
      continue;
    }
    const cha = [...chas][0];
    // Luật 1: chỉ gộp câu của NÚT ĐANG ĐI (nút cha là nút hiện tại của bước đi), không gộp câu của nút khác.
    if (!cha || cha !== ctx?.nutHienTai) {
      giuNguyen.push(q);
      continue;
    }
    if (!nhomTheoCha.has(cha)) nhomTheoCha.set(cha, []);
    nhomTheoCha.get(cha).push(q);
    chaCuaCau.set(q, cha);
  }

  const cauGop = [];
  for (const [cha, dsQ] of nhomTheoCha) {
    const bang = duLieu.bangTheoCha.get(cha);
    if (!bang) { giuNguyen.push(...dsQ); continue; }

    // Tập điều kiện cũ đang được hỏi của nút này (dùng để gán lại từng dòng).
    const dsIdDaHoi = new Set();
    for (const q of dsQ) for (const id of idsCuaCau(q)) dsIdDaHoi.add(id);

    const luaChon = [];
    const seenNut = new Set();
    let coLoaiKhac = false;
    for (const ae of bang.anhEm || []) {
      if (ae.laLoaiKhac) { coLoaiKhac = true; continue; }
      const r = danhGiaCongThuc(ae.congThuc, ganDieuKien, bang);
      if (r === true || r === false) continue; // đã CÓ hoặc đã bị loại -> không còn mở
      // Chữ lấy từ dữ liệu luật đã nạp (chữ biểu của dòng), bỏ dấu "-" đầu dòng và ":" cuối nếu có.
      const chu = String(ae.ten || duLieu.tenNut(ae.nut) || '')
        .replace(/^[\s\-–—•*·]+/u, '')
        .replace(/[\s:：]+$/u, '')
        .trim();
      if (!chu || seenNut.has(ae.nut)) continue;
      seenNut.add(ae.nut);
      const idsCuaDong = (ae.dieuKienIds || []).filter((id) => dsIdDaHoi.has(id));
      luaChon.push({
        nut: ae.nut,
        chu,
        cacDieuKienIds: idsCuaDong.length ? idsCuaDong : (ae.dieuKienIds || []).slice(),
      });
    }

    if (coLoaiKhac) {
      const aeKhac = (bang.anhEm || []).find((ae) => ae.laLoaiKhac);
      const idsKhac = (aeKhac?.dieuKienIds || []).filter((id) => dsIdDaHoi.has(id));
      luaChon.push({
        nut: aeKhac?.nut || null,
        chu: LUA_CHON_KHONG_THUOC_DONG_NAO,
        cacDieuKienIds: idsKhac.length ? idsKhac : (aeKhac?.dieuKienIds || []).slice(),
        laPhanBu: true,
      });
    }

    // Cần tối thiểu 2 lựa chọn thì mới là câu HỎI CHỌN (1 lựa chọn thì giữ câu cũ).
    if (luaChon.length < 2) { giuNguyen.push(...dsQ); continue; }

    const maCha = String(cha).replace(/^bieu:/, '');
    const sucQuyetDinh = Math.max(...dsQ.map((q) => q.sucQuyetDinh || 1));
    const tatCaIds = [...new Set(luaChon.flatMap((o) => o.cacDieuKienIds))];
    // Luật L2: câu hỏi gửi khách phải mang `canCu` + `nguon` (căn cứ từng dòng anh em được gộp).
    const canCu = luaChon.map((o) => {
      const idDau = (o.cacDieuKienIds || [])[0] || null;
      const dk = idDau ? duLieu.dkTheoId.get(idDau) : null;
      return {
        nut: o.nut,
        id: idDau,
        nguon: dk?.nguon || `${o.nut}#1`,
        trich: dk?.trich || o.chu,
      };
    });
    cauGop.push({
      id: `chon:${cha}`,
      cauHoi: `Hàng thuộc dòng nào dưới đây của nhóm ${maCha}? ${luaChon.map((o) => o.chu).join(' | ')}?`,
      luaChon,
      canCu,
      cacDieuKienIds: tatCaIds,
      nguon: canCu[0]?.nguon || dsQ[0]?.nguon || '',
      trich: dsQ[0]?.trich || '',
      sucQuyetDinh,
      laCauChonNutCha: true,
    });
  }

  // Giữ thứ tự gốc: câu gộp đứng ở vị trí câu đầu tiên của nhóm nó thay thế.
  const ketQua = [];
  const daGop = new Set();
  for (const q of dsCauHoi) {
    const cha = chaCuaCau.get(q);
    if (cha) {
      if (daGop.has(cha)) continue;
      daGop.add(cha);
      const g = cauGop.find((c) => c.id === `chon:${cha}`);
      if (g) { ketQua.push(g); continue; }
    }
    ketQua.push(q);
  }
  for (const g of cauGop) {
    if (!ketQua.some((q) => q.id === g.id)) ketQua.push(g);
  }
  return ketQua;
}

function xepHangVaCatCauHoiLuotDau(dsCauHoi, maxCau = MAX_CAU_HOI_LUOT_DAU, ctx = null) {
  const dsDaGop = gopCauHoiTheoNutCha(dsCauHoi, ctx);
  const indexed = (dsDaGop || []).map((q, idx) => ({ q, idx }));
  indexed.sort((a, b) => ((b.q.sucQuyetDinh || 1) - (a.q.sucQuyetDinh || 1)) || (a.idx - b.idx));
  const sorted = indexed.map((x) => x.q);
  return {
    cauHoiCanHoi: sorted.slice(0, maxCau),
    cauHoiLuotSau: sorted.slice(maxCau),
  };
}

// ============================================================================
// V1.5 (#2506): Nhận diện dương bên trong bảng anh em (Mục 1, 2, 3)
// ============================================================================

function nguonThuocCayNutConV15(nguon, nutId) {
  const raw = String(nguon || '');
  const chu = G.chuCuaCau(raw) || raw.split('#')[0];
  if (!chu || !nutId) return false;
  if (chu === nutId || chu.startsWith(`${nutId}:`)) return true;
  const ma = nutId.replace(/^bieu:/, '');
  if (!ma || ma.includes(':')) return false;
  for (const pre of ['bieu:', 'pn:', 'sen:']) {
    if (chu.startsWith(pre)) {
      const rest = chu.slice(pre.length);
      if (rest === ma || rest.startsWith(`${ma}:`) || (ma.length < 8 && /^\d/.test(rest) && rest.startsWith(ma))) {
        return true;
      }
    }
  }
  return false;
}

function laThuaTruMotChieuV15(nutThua, nutThang, aeThua, bang) {
  if ((aeThua?.congThuc?.truAnhEm || []).includes(nutThang)) return true;
  return (bang.giaiChong || []).some((g) => (
    g?.cach === 'TRU'
    && Array.isArray(g.cap)
    && g.cap.includes(nutThua)
    && g.cap.includes(nutThang)
    && nguonThuocCayNutConV15(g.nguon, nutThua)
    && !nguonThuocCayNutConV15(g.nguon, nutThang)
  ));
}

function coCanhTranhHoacGiaiChongV15(nutA, nutB, bang, duLieu) {
  const coGc = (bang.giaiChong || []).some(
    (g) => g && Array.isArray(g.cap) && g.cap.includes(nutA) && g.cap.includes(nutB),
  );
  if (coGc) return true;
  for (const [src, dst] of [[nutA, nutB], [nutB, nutA]]) {
    const recs = duLieu.canhTranhTheoNut?.get(src) || [];
    for (const rec of recs) {
      const dsCt = Array.isArray(rec.nhomCanhTranh) ? rec.nhomCanhTranh : [];
      const phepThus = Array.isArray(rec.phepThu) ? rec.phepThu : [];
      if (dsCt.includes(dst) || phepThus.some((pt) => pt?.nhom === dst)) return true;
    }
  }
  return false;
}

function danhGiaMotVeV15(cacDk, ganDieuKien) {
  let coUndef = false;
  for (const d of cacDk || []) {
    const val = ganDieuKien[d.id];
    if (val === undefined) {
      coUndef = true;
    } else {
      const ok = d.phu ? val === false : val === true;
      if (!ok) return false;
    }
  }
  return coUndef ? undefined : true;
}

function veRoiNhauDonTriV15(veT, veU, duLieu) {
  const ngMap = duLieu.nguongTheoId || new Map();
  for (const rawA of veT || []) {
    const a = duLieu.dkTheoId?.get(rawA.id) || rawA;
    for (const rawB of veU || []) {
      const b = duLieu.dkTheoId?.get(rawB.id) || rawB;
      if (laPhuCuaNhau(a, b, ngMap)) return true;
      if (a.kieu === 'SO' && b.kieu === 'SO' && !a.phu && !b.phu) {
        const na = chuanNguongSo(ngMap.get(a.nguong)?.nguong);
        const nb = chuanNguongSo(ngMap.get(b.nguong)?.nguong);
        if (na && nb && na.khoa === nb.khoa && !chongKhoang(na, nb)) return true;
      }
      if (
        a.kieu === 'GIA_TRI'
        && b.kieu === 'GIA_TRI'
        && !a.phu
        && !b.phu
        && !a.daTri
        && !b.daTri
      ) {
        const ta = chuanHoaChuoiKhop(a.truc || '').toLowerCase();
        const tb = chuanHoaChuoiKhop(b.truc || '').toLowerCase();
        if (ta && ta === tb) {
          const sa = new Set((a.tap || []).map((v) => chuanHoaChuoiKhop(v).toLowerCase()).filter(Boolean));
          const sb = new Set((b.tap || []).map((v) => chuanHoaChuoiKhop(v).toLowerCase()).filter(Boolean));
          if (sa.size > 0 && sb.size > 0 && ![...sa].some((v) => sb.has(v))) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function thuThapIdChuaRoAnhEmV15(ae, ganDieuKien, bang, anhEmDaLoai, outIds, _seen = new Set()) {
  const ct = ae?.congThuc;
  if (!ct || ct.loai !== 'HOAC_CUA_VA' || _seen.has(ae.nut)) return;
  _seen.add(ae.nut);
  for (const tid of ct.truAnhEm || []) {
    if (anhEmDaLoai.has(tid)) continue;
    const aeTru = (bang.anhEm || []).find((x) => x.nut === tid);
    if (aeTru && danhGiaCongThuc(aeTru.congThuc, ganDieuKien, bang) === undefined) {
      thuThapIdChuaRoAnhEmV15(aeTru, ganDieuKien, bang, anhEmDaLoai, outIds, _seen);
    }
  }
  const cacVe = ct.cacVe || [];
  const coVeTrue = cacVe.some((v) => danhGiaMotVeV15(v.cacDieuKien || [], ganDieuKien) === true);
  if (!coVeTrue) {
    for (const v of cacVe) {
      if (danhGiaMotVeV15(v.cacDieuKien || [], ganDieuKien) === undefined) {
        for (const d of v.cacDieuKien || []) {
          if (ganDieuKien[d.id] === undefined) outIds.add(d.id);
        }
      }
    }
  }
}

/**
 * V1.5 (#2506) — Định tuyến nhận diện dương bên trong bảng anh em:
 * - Mục 3: Nếu không có nhánh có tên nào CÓ (trung.length === 0) -> trả null (giữ nguyên luật chặt cho "Loại khác").
 * - Mục 1: Nếu đúng 1 nhánh có tên CÓ (trungHieuLuc.length === 1), mọi anh em chưa rõ cùng trục đơn trị (daTri:false)
 *   có tập giá trị rời nhau (hoặc thua TRU một chiều) được coi như KHONG và không hỏi.
 * - Mục 2: Anh em khác trục, hoặc daTri:true, hoặc có CANH_TRANH / GIAI_CHONG với nhánh đang CÓ, hoặc nhánh đang CÓ
 *   là nhánh phần bù "... khác" thua TRU trước anh em đó -> giữ lại trong chuaRoCanHoi để chỉ hỏi đúng các câu đó.
 */
function dinhTuyenDuongAnhEmV15(bang, ganDieuKien, duLieu) {
  const coTen = (bang.anhEm || []).filter((x) => !x.laLoaiKhac);
  const trung = [];
  const chuaRo = [];
  for (const ae of coTen) {
    const val = danhGiaCongThuc(ae.congThuc, ganDieuKien, bang);
    if (val === true) trung.push(ae);
    else if (val === undefined) chuaRo.push(ae);
  }
  if (trung.length === 0) return null;

  const trungHieuLuc = trung.filter((u) => !trung.some(
    (t) => t.nut !== u.nut && laThuaTruMotChieuV15(u.nut, t.nut, u, bang),
  ));
  if (trungHieuLuc.length !== 1) return null;

  const t = trungHieuLuc[0];
  const veTrueList = (t.congThuc?.cacVe || []).filter(
    (v) => danhGiaMotVeV15(v.cacDieuKien || [], ganDieuKien) === true,
  );

  const chuaRoCanHoi = [];
  const anhEmDaLoai = new Set(coTen.map((x) => x.nut));
  anhEmDaLoai.delete(t.nut);

  for (const u of chuaRo) {
    // (a) u thua một chiều trước t (truAnhEm hoặc GIAI_CHONG TRU nguồn thuộc u) -> coi như KHONG
    if (laThuaTruMotChieuV15(u.nut, t.nut, u, bang)) continue;
    // (b) t là nhánh "... khác" thua TRU trước u -> không được nuốt nhánh cụ thể đang chưa rõ
    if (laThuaTruMotChieuV15(t.nut, u.nut, t, bang)) {
      chuaRoCanHoi.push(u);
      anhEmDaLoai.delete(u.nut);
      continue;
    }
    // (c) Có bản ghi GIAI_CHONG hoặc CANH_TRANH giữa t và u (Mục 2) -> phải hỏi u
    if (coCanhTranhHoacGiaiChongV15(t.nut, u.nut, bang, duLieu)) {
      chuaRoCanHoi.push(u);
      anhEmDaLoai.delete(u.nut);
      continue;
    }
    // (d) Kiểm cùng trục đơn trị (daTri:false) có tập giá trị rời nhau (Mục 1)
    const veMoList = (u.congThuc?.cacVe || []).filter(
      (v) => danhGiaMotVeV15(v.cacDieuKien || [], ganDieuKien) !== false,
    );
    const roiNhauDonTri = veTrueList.length > 0
      && veMoList.length > 0
      && veTrueList.some((vt) => veMoList.every((vu) => veRoiNhauDonTriV15(vt.cacDieuKien || [], vu.cacDieuKien || [], duLieu)));
    if (roiNhauDonTri) {
      continue; // Coi như KHONG, không hỏi
    }
    // Khác trục, hoặc daTri:true, hoặc tập giá trị giao nhau (Mục 2) -> giữ lại để hỏi đúng u
    chuaRoCanHoi.push(u);
    anhEmDaLoai.delete(u.nut);
  }

  if (chuaRoCanHoi.length === 0) {
    return { trangThai: 'DICH', dich: t.nut };
  }

  const thieuIdsSet = new Set();
  for (const u of chuaRoCanHoi) {
    thuThapIdChuaRoAnhEmV15(u, ganDieuKien, bang, anhEmDaLoai, thieuIdsSet);
  }
  return {
    trangThai: 'RE_NHANH_V15',
    nhanhCo: t.nut,
    chuaRo: chuaRoCanHoi.map((x) => x.nut),
    thieuIds: [...thieuIdsSet],
  };
}

export async function diBangMotCa(moTa, {
  duLieu,
  traLoiFn,
  thongSo = null,
  nhomChiDinh = null,
  maxUngVien = 10,
  kiemBangChung = true,
  loaiTrucV16 = null,
  loaiNhanhV16 = null,
  r1Dieu3 = true,
} = {}) {
  if (!duLieu) throw new Error('diBangMotCa: thiếu tham số duLieu');
  if (typeof traLoiFn !== 'function') throw new Error('diBangMotCa: thiếu hàm traLoiFn');

  const t0 = Date.now();
  const dauVaoKhach = ghepDauVaoKhach(moTa, thongSo);
  const ganDieuKien = {};
  // V1.6-G (#2506): ngữ cảnh gộp câu hỏi theo nút cha (dùng chung cho mọi chỗ gọi xepHangVaCatCauHoiLuotDau).
  let nutHienTai = null;
  const ctxGopCauHoi = { duLieu, ganDieuKien, get nutHienTai() { return nutHienTai; } };
  const chiTietTraLoi = {};
  const chiTietBangChung = {};
  const chiTietSuyR2 = {};
  const daHoi = new Set();
  const actualModels = new Set();
  const canCu = [];
  const daBoQuaThamChieu = new Set();
  const chiTietPhanTuTheoId = new Map();
  let soLuotGoi = 0;
  let soCauDaHoiNguoiTraLoi = 0;
  let soLanDoiKhongRoDoBangChung = 0;
  let soDieuKienTachPhanTu = 0;
  const loaiTrucOpt = loaiTrucV16 === true ? napBangLoaiTrucV16() : (loaiTrucV16 || null);
  let boiCanhTrucCa = duLieu.boiCanhTruc
    ? (loaiTrucOpt ? { ...duLieu.boiCanhTruc, loaiTrucV16: loaiTrucOpt, tenNut: duLieu.tenNut } : duLieu.boiCanhTruc)
    : (loaiTrucOpt ? { loaiTrucV16: loaiTrucOpt, tenNut: duLieu.tenNut } : null);
  // R1' (#2506): bảng kiểu từng dòng và công tắc điều 3, chỉ khi bộ đo truyền vào; mặc định giữ nguyên hành vi.
  const themR1p = loaiNhanhV16 ? { loaiNhanhV16, r1Dieu3, tenNut: duLieu.tenNut } : (r1Dieu3 === false ? { r1Dieu3 } : null);
  if (themR1p) boiCanhTrucCa = { ...(boiCanhTrucCa || {}), ...themR1p };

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
    // V1.4 (#2506) Sửa 3: điều kiện ghép tách phanTu — nếu 1 phần tử đã KHONG thì bỏ hết các phần tử còn lại;
    // khi phải hỏi khách thì gộp các phần tử chưa rõ của cùng 1 điều kiện thành ĐÚNG 1 câu duy nhất.
    const atoms = chiTietPhanTuTheoId.get(id);
    if (Array.isArray(atoms) && atoms.length > 0) {
      if (chiTietTraLoi[id] === 'KHONG' || atoms.some((a) => a.traLoi === 'KHONG')) {
        return [];
      }
      const parentDk = duLieu.dkTheoId.get(id);
      const chuaRo = atoms.filter((a) => a.traLoi === 'KHONG_RO');
      if (chuaRo.length === 1) {
        const a = chuaRo[0];
        return [{
          id,
          cauHoi: a.cauHoi,
          nguon: parentDk?.nguon || '',
          trich: a.trich || parentDk?.trich || '',
        }];
      }
      if (chuaRo.length >= 2) {
        const tatCaChuaRo = chuaRo.length === atoms.length;
        const cauGop = (tatCaChuaRo && parentDk?.cauHoi)
          ? parentDk.cauHoi
          : `${chuaRo.map((a) => String(a.cauHoi || '').replace(/\?+\s*$/, '').trim()).filter(Boolean).join('; đồng thời ')}?`;
        return [{
          id,
          cauHoi: cauGop,
          nguon: parentDk?.nguon || '',
          trich: parentDk?.trich || chuaRo.map((a) => a.trich).filter(Boolean).join('; '),
        }];
      }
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
          ...(kqKiem.quaR1 ? { quaR1: true, trucR1: kqKiem.trucR1, tuCuTheR1: kqKiem.tuCuTheR1 } : {}),
          ...(kqKiem.lyDoChanR1 ? { lyDoChanR1: kqKiem.lyDoChanR1, loaiTrucR1: kqKiem.loaiTrucR1 } : {}),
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
          ...(kqKiem?.quaR1 ? { quaR1: true, trucR1: kqKiem.trucR1, tuCuTheR1: kqKiem.tuCuTheR1 } : {}),
          ...(kqKiem?.lyDoChanR1 ? { lyDoChanR1: kqKiem.lyDoChanR1, loaiTrucR1: kqKiem.loaiTrucR1 } : {}),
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
      const atomQuaR1 = atoms.find((a) => a.quaR1);
      const atomChanR1 = atoms.find((a) => a.lyDoChanR1);
      chiTietBangChung[parentId] = {
        traLoiGoc: tlCha,
        traLoiSauKiem: tlCha,
        bangChung: bcCha,
        biDoiKhongRo: atoms.some((a) => a.biDoiKhongRo),
        lyDoDoi: atoms.find((a) => a.lyDoDoi)?.lyDoDoi || null,
        phanTu: atoms,
        ...(atomQuaR1 ? { quaR1: true, trucR1: atomQuaR1.trucR1, tuCuTheR1: atomQuaR1.tuCuTheR1 } : {}),
        ...(atomChanR1 ? { lyDoChanR1: atomChanR1.lyDoChanR1, loaiTrucR1: atomChanR1.loaiTrucR1 } : {}),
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
    cauHoiLuotSau = [],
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
    if (cauHoiLuotSau.length > 0) out.cauHoiLuotSau = cauHoiLuotSau;
    if (ungVienNgoaiKhoCanKiem.length > 0) out.ungVienNgoaiKhoCanKiem = ungVienNgoaiKhoCanKiem;
    if (nutLoai) out.nutLoai = nutLoai;
    if (loaiTrucOpt && Object.keys(chiTietSuyR2).length > 0) out.chiTietSuyR2 = chiTietSuyR2;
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

  boiCanhTrucCa = duLieu.boiCanhTruc
    ? {
        ...duLieu.boiCanhTruc,
        ungVien4SoHienTai: ungVien4So,
        ...(loaiTrucOpt ? { loaiTrucV16: loaiTrucOpt, tenNut: duLieu.tenNut } : {}),
      }
    : {
        ungVien4SoHienTai: ungVien4So,
        ...(loaiTrucOpt ? { loaiTrucV16: loaiTrucOpt, tenNut: duLieu.tenNut } : {}),
      };
  if (themR1p) boiCanhTrucCa = { ...boiCanhTrucCa, ...themR1p };

  // Bước 2 (V1.4 — #2506): Qua cửa nhóm 4 số bằng NHẬN DIỆN DƯƠNG (Quy tắc 1), không bằng loại hết nhóm khác:
  // - Tách riêng: (a) dkNhanDien (gồm dkVe0Duong + veOrMap thật), (b) dkLoaiTruVe0 (gồm ve===0 phu===true
  //   và các vế ve >= 1 thuần phu===true như 4006:8103/8104, 4008:8104 — tuyệt đối không cho vế thuần phủ định tự mở nhóm),
  //   (c) THAM_CHIEU.
  // - Hỏi mô hình dkNhanDien của các ứng viên trong 1 lượt (CO vẫn đòi bằng chứng từng phần tử; KHONG ở cửa nhóm không đòi bằng chứng).
  // - Ngắt mạch vế HOẶC: một vế ve >= 1 dương đã CÓ thì coi phần HOẶC là true, không bao giờ hỏi khách các vế HOẶC còn lại.
  const RE_RANG_BUOC_PHU_VE_CAO = /^\s*(?:xác nhận\b|nếu\s+(?:là|mặt hàng là)\s+chỉ\s+sợi)/iu;
  const cuaMeta = new Map();
  const dkNhanDienCuaIds = [];
  for (const ma4 of ungVien4So) {
    const nut4 = `bieu:${ma4}`;
    const dks = duLieu.dkTheoNut.get(nut4) || [];
    const dkNhanDien = [];
    const dkVe0Duong = [];
    const veOrMap = new Map();
    const dkLoaiTruVe0 = [];
    const dkThamChieu = [];

    const nonTcByVe = new Map();
    for (const d of dks) {
      if (laThamChieu(d.id)) {
        daBoQuaThamChieu.add(d.id);
        dkThamChieu.push(d);
        continue;
      }
      const v = Number(d.ve || 0);
      if (v === 0 && d.phu === true) {
        dkLoaiTruVe0.push(d);
        continue;
      }
      if (!nonTcByVe.has(v)) nonTcByVe.set(v, []);
      nonTcByVe.get(v).push(d);
    }

    for (const [v, items] of nonTcByVe.entries()) {
      if (v === 0) {
        for (const d of items) {
          dkVe0Duong.push(d);
          dkNhanDien.push(d);
          dkNhanDienCuaIds.push(d.id);
        }
        continue;
      }
      // Chặn vế ve >= 1 thuần phu===true (vd 4008:8104, 4006:8103/8104): là điều kiện loại trừ, không phải nhánh nhận diện dương!
      if (items.every((x) => x.phu === true)) {
        for (const d of items) dkLoaiTruVe0.push(d);
        continue;
      }
      // Chặn điều kiện ràng buộc đơn lẻ ở ve >= 2 kiểu "Xác nhận KHÔNG..." / "Nếu là chỉ sợi..." (vd 4007:8103/8104, 4008:8103, 4009:8103)
      // hoặc điều kiện tình trạng hoàn thiện chung gir:2:a (vd 8302:8203): không được tự kích hoạt mở nhóm thay cho vế chính!
      if (
        items.length === 1
        && !items[0].phu
        && (
          (v >= 2 && RE_RANG_BUOC_PHU_VE_CAO.test(items[0].cauHoi || ''))
          || String(items[0].nguon || '').startsWith('gir:2:a')
        )
      ) {
        dkVe0Duong.push(items[0]);
        dkNhanDien.push(items[0]);
        dkNhanDienCuaIds.push(items[0].id);
        continue;
      }
      veOrMap.set(v, items);
      for (const d of items) {
        dkNhanDien.push(d);
        dkNhanDienCuaIds.push(d.id);
      }
    }

    // V1.5 (#2506): Gộp các vế đơn lẻ bổ nghĩa thuộc cùng một câu định nghĩa nhóm (vd 8302, 8418, 8438, 8479, 4810...)
    // vào dkVe0Duong (điều kiện VÀ) thay vì veOrMap (HOẶC), giữ nguyên các nhóm có HOẶC thật (3923, 3926, 8509, 9025, 9506...).
    if (veOrMap.size >= 2 && [...veOrMap.values()].every((arr) => arr.length === 1)) {
      const orItems = [...veOrMap.values()].map((arr) => arr[0]);
      const trucs = orItems.map((x) => chuanHoaChuoiKhop(x.truc || '').toLowerCase());
      const sameTruc = trucs.every(Boolean) && new Set(trucs).size === 1;
      if (!sameTruc) {
        const tenNhom = duLieu.tenNut(nut4) || '';
        const hasSemicolon = tenNhom.includes(';');
        const allBieu1 = orItems.every((x) => x.nguon === `${nut4}#1`);
        const subContained = orItems.some((a, i) => orItems.some((b, j) => {
          if (i === j) return false;
          const tb = chuanHoaChuoiKhop(b.trich || '').toLowerCase();
          const ta = chuanHoaChuoiKhop(a.trich || '').toLowerCase();
          return tb.length >= 6 && ta.includes(tb);
        }));
        if (subContained || (allBieu1 && !hasSemicolon)) {
          for (const it of orItems) dkVe0Duong.push(it);
          veOrMap.clear();
        }
      }
    }

    cuaMeta.set(ma4, { nut4, dks, dkNhanDien, dkVe0Duong, veOrMap, dkLoaiTruVe0, dkThamChieu });
  }

  await hoiNhieuDk(dkNhanDienCuaIds);

  function danhGiaNhanDienNhom(ma4) {
    const info = cuaMeta.get(ma4);
    const dkNhanDien = info?.dkNhanDien || [];
    if (dkNhanDien.length === 0) return { dat: true, kqVe0: true, kqOr: true };

    const dkVe0Duong = info?.dkVe0Duong || [];
    const veOrMap = info?.veOrMap || new Map();

    let kqVe0 = true;
    for (const d of dkVe0Duong) {
      const val = ganDieuKien[d.id];
      if (val === undefined) {
        if (kqVe0 === true) kqVe0 = undefined;
      } else {
        const ok = d.phu ? val === false : val === true;
        if (!ok) {
          kqVe0 = false;
          break;
        }
      }
    }

    let kqOr = true;
    if (veOrMap.size > 0) {
      let coVeTrue = false;
      let coVeUndef = false;
      for (const items of veOrMap.values()) {
        let veFalse = false;
        let veUndef = false;
        for (const it of items) {
          const val = ganDieuKien[it.id];
          if (val === undefined) {
            veUndef = true;
          } else {
            const ok = it.phu ? val === false : val === true;
            if (!ok) {
              veFalse = true;
              break;
            }
          }
        }
        if (!veFalse && !veUndef) {
          coVeTrue = true;
          break; // Ngắt mạch vế HOẶC: 1 vế ve >= 1 đã CÓ là đủ nhận diện
        }
        if (!veFalse && veUndef) coVeUndef = true;
      }
      if (coVeTrue) kqOr = true;
      else if (coVeUndef) kqOr = undefined;
      else kqOr = false;
    }

    let dat = undefined;
    if (kqVe0 === true && kqOr === true) dat = true;
    else if (kqVe0 === false || kqOr === false) dat = false;
    return { dat, kqVe0, kqOr };
  }

  function layCauHoiDaiDienNhom(ma4) {
    const info = cuaMeta.get(ma4);
    const dkNhanDien = info?.dkNhanDien || [];
    const dkVe0Duong = info?.dkVe0Duong || [];
    const dg = danhGiaNhanDienNhom(ma4);

    // Ngắt mạch vế HOẶC: nếu phần vế HOẶC đã CÓ thì chỉ hỏi phần ve === 0 dương còn thiếu, không hỏi các vế HOẶC khác
    if (dg.kqOr === true) {
      for (const d of dkVe0Duong) {
        if (ganDieuKien[d.id] === undefined) {
          const ms = taoCacMucCauHoi(d.id);
          if (ms.length > 0) return ms[0];
        }
      }
    }

    // Ưu tiên điều kiện nhận diện dương đầu tiên đang chưa rõ
    for (const d of dkNhanDien) {
      if (d.phu) continue;
      if (ganDieuKien[d.id] === undefined) {
        const ms = taoCacMucCauHoi(d.id);
        if (ms.length > 0) return ms[0];
      }
    }

    // Nếu mọi câu nhận diện bị trả KHONG ở cửa nhóm (không dùng để loại), đưa đúng 1 câu đại diện của nhóm
    const dkDau = dkNhanDien.find((d) => !d.phu) || dkNhanDien[0];
    if (dkDau) {
      return taoMucCauHoi(dkDau.id, duLieu);
    }
    const tenSach = lamSachTenKhongMaHs(duLieu.tenNut(`bieu:${ma4}`));
    return {
      id: `nhan_dien:bieu:${ma4}`,
      cauHoi: `Hàng hóa có thuộc nhóm "${tenSach || ma4}" không?`,
      nguon: `bieu:${ma4}#1`,
      trich: duLieu.tenNut(`bieu:${ma4}`),
    };
  }

  const nhomNhanDienCo = [];
  for (const ma4 of ungVien4So) {
    const dg = danhGiaNhanDienNhom(ma4);
    if (dg.dat === true) nhomNhanDienCo.push(ma4);
  }

  // Trường hợp 0 nhóm nhận diện CÓ -> ưu tiên nhóm đang KHONG_RO trước nhóm đã trả KHONG,
  // hỏi khách câu nhận diện của tối đa 3 nhóm đứng đầu (KHÔNG dùng KHONG cửa nhóm để loại)
  if (nhomNhanDienCo.length === 0) {
    const chuaRoCua = ungVien4So.filter((m) => danhGiaNhanDienNhom(m).dat !== false);
    const khongCua = ungVien4So.filter((m) => danhGiaNhanDienNhom(m).dat === false);
    const uuTienCua = [...chuaRoCua, ...khongCua];
    const top3 = uuTienCua.slice(0, MAX_CAU_HOI_LUOT_DAU);
    const dsCau = [];
    const seenQ = new Set();
    for (let idx = 0; idx < top3.length; idx += 1) {
      const ma4 = top3[idx];
      const q = layCauHoiDaiDienNhom(ma4);
      if (q && !seenQ.has(q.id)) {
        seenQ.add(q.id);
        dsCau.push({ ...q, sucQuyetDinh: MAX_CAU_HOI_LUOT_DAU - idx });
      }
    }
    const { cauHoiCanHoi, cauHoiLuotSau } = xepHangVaCatCauHoiLuotDau(dsCau, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
    const conLaiGiu = [...new Set([...top3, ...chuaRoCua])];
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHUA_RO_CUA_NHOM',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai: conLaiGiu.map((m) => `bieu:${m}`),
      cauHoiCanHoi,
      cauHoiLuotSau,
    });
  }

  // Có >= 1 nhóm nhận diện CÓ -> bỏ hoàn toàn các nhóm ứng viên không CÓ;
  // chỉ soát loại trừ vế 0 DU_KIEN và cạnh THAM_CHIEU trên các nhóm đã CÓ.
  const dkLoaiTruCanHoiIds = [];
  for (const ma4 of nhomNhanDienCo) {
    for (const d of cuaMeta.get(ma4)?.dkLoaiTruVe0 || []) {
      dkLoaiTruCanHoiIds.push(d.id);
    }
  }
  if (dkLoaiTruCanHoiIds.length > 0) {
    await hoiNhieuDk(dkLoaiTruCanHoiIds);
  }

  // Loại nhóm có loại trừ vế 0 DU_KIEN trả CO (có bằng chứng nguyên văn)
  const songSotSauVe0 = [];
  for (const ma4 of nhomNhanDienCo) {
    const biLoaiVe0 = (cuaMeta.get(ma4)?.dkLoaiTruVe0 || []).some((d) => ganDieuKien[d.id] === true);
    if (!biLoaiVe0) songSotSauVe0.push(ma4);
  }

  if (songSotSauVe0.length === 0) {
    return ketThuc({
      ketQua: 'NGOAI_PHAM_VI',
      lyDo: 'LOAI_CUA_NHOM',
      ungVien4So,
      ungVienNgoaiKho,
    });
  }

  const rankTheoMa4 = new Map(allRanked.map((m, idx) => [m, idx]));
  const rankOf = (m) => (rankTheoMa4.has(m) ? rankTheoMa4.get(m) : Infinity);

  function coThamChieuToi(tuMa4, toiMa4) {
    const dksTu = duLieu.dkTheoNut.get(`bieu:${tuMa4}`) || [];
    for (const d of dksTu) {
      if (!laThamChieu(d.id)) continue;
      const lop = thongTinLop(d.id);
      if (lop?.laThamChieuPhanBu) continue;
      if ((lop?.dich || []).some((di) => nhom4KhopDich(toiMa4, di, d))) return true;
    }
    return false;
  }

  // Nếu có >= 2 nhóm cùng CÓ, giải trừ THAM_CHIEU một chiều và nhóm phần bù giữa chính các nhóm CÓ đó
  let conSauThamChieu = [...songSotSauVe0];
  if (conSauThamChieu.length >= 2) {
    const biLoaiMotChieu = new Set();
    for (const a of conSauThamChieu) {
      for (const b of conSauThamChieu) {
        if (a === b) continue;
        if (coThamChieuToi(a, b) && !coThamChieuToi(b, a)) {
          biLoaiMotChieu.add(a);
          break;
        }
      }
    }
    if (biLoaiMotChieu.size < conSauThamChieu.length) {
      conSauThamChieu = conSauThamChieu.filter((m) => !biLoaiMotChieu.has(m));
    }

    if (conSauThamChieu.length >= 2) {
      const nhomCuThe = conSauThamChieu.filter((m) => !duLieu.nhomPhanBuSet?.has(m));
      if (nhomCuThe.length > 0) {
        const boPhanBu = conSauThamChieu.filter((m) => {
          if (!duLieu.nhomPhanBuSet?.has(m)) return true;
          const biNhuong = nhomCuThe.some((other) => other !== m && !coThamChieuToi(other, m));
          return !biNhuong;
        });
        if (boPhanBu.length > 0) conSauThamChieu = boPhanBu;
      }
    }
  }

  // V1.5 (Mục 4): Nếu có ứng viên ngoài kho xếp cao hơn MỌI nhóm đang CÓ và khớp THAM_CHIEU của nhóm đứng đầu -> CAN_DONG_CO_CU
  if (conSauThamChieu.length >= 2 && ungVienNgoaiKho.length > 0) {
    const sortedCo = [...conSauThamChieu].sort((a, b) => rankOf(a) - rankOf(b));
    const topMa4 = sortedCo[0];
    const topRank = rankOf(topMa4);
    const ngoaiCaoHon = [];
    const seenNg2 = new Set();
    for (const d of cuaMeta.get(topMa4)?.dkThamChieu || []) {
      const lop = thongTinLop(d.id);
      if (lop?.laThamChieuPhanBu) continue;
      const dichArr = lop?.dich || [];
      for (const h of ungVienNgoaiKho) {
        if (rankOf(h) < topRank && dichArr.some((di) => nhom4KhopDich(h, di, d))) {
          const nutNg = `bieu:${h}`;
          if (!seenNg2.has(nutNg)) {
            seenNg2.add(nutNg);
            ngoaiCaoHon.push(nutNg);
          }
        }
      }
    }
    if (ngoaiCaoHon.length > 0) {
      return ketThuc({
        ketQua: 'CAN_DONG_CO_CU',
        lyDo: 'CAN_CHUONG_NGOAI_KHO',
        capDaChot: 0,
        maDaChot: null,
        nhom4: topMa4,
        ungVien4So,
        ungVienNgoaiKho,
        ungVienNgoaiKhoCanKiem: ngoaiCaoHon,
        ungVienConLai: conSauThamChieu.map((m) => `bieu:${m}`),
        cauHoiCanHoi: [],
        cauHoiLuotSau: [],
      });
    }
  }

  // Từ hai nhóm CÓ trở lên sau soát loại trừ: chỉ hỏi phép thử phân biệt giữa các nhóm đó
  // (bản ghi CANH_TRANH.phepThu hoặc loại trừ có dich trỏ sang nhau), tối đa 3 câu lượt đầu.
  if (conSauThamChieu.length >= 2) {
    const dsPhanBiet = [];
    const seenPb = new Set();
    const themPb = (muc) => {
      if (!muc?.cauHoi) return;
      const key = `${muc.id}|${chuanHoaChuoiKhop(muc.cauHoi).toLowerCase()}`;
      if (seenPb.has(key)) return;
      seenPb.add(key);
      dsPhanBiet.push(muc);
    };

    for (let i = 0; i < conSauThamChieu.length; i += 1) {
      for (let j = i + 1; j < conSauThamChieu.length; j += 1) {
        const A = conSauThamChieu[i];
        const B = conSauThamChieu[j];
        const nutA = `bieu:${A}`;
        const nutB = `bieu:${B}`;
        const tenA = lamSachTenKhongMaHs(duLieu.tenNut(nutA)) || A;
        const tenB = lamSachTenKhongMaHs(duLieu.tenNut(nutB)) || B;
        let coCauCap = false;

        // 1. Lấy phép thử phân biệt từ bản ghi CANH_TRANH.phepThu giữa A và B
        for (const [src, dst, sTen, dTen] of [[nutA, nutB, tenA, tenB], [nutB, nutA, tenB, tenA]]) {
          const recs = duLieu.canhTranhTheoNut?.get(src) || [];
          for (const rec of recs) {
            const dsCt = Array.isArray(rec.nhomCanhTranh) ? rec.nhomCanhTranh : [];
            const phepThus = Array.isArray(rec.phepThu) ? rec.phepThu : [];
            const khopCap = dsCt.includes(dst) || phepThus.some((pt) => pt?.nhom === dst);
            if (!khopCap) continue;
            const riengCap = phepThus.filter((pt) => pt?.nhom === dst);
            const chonPt = riengCap.length > 0 ? riengCap : phepThus.slice(0, 1);
            for (let k = 0; k < chonPt.length; k += 1) {
              const pt = chonPt[k];
              const trichSach = lamSachCauHoiGuiMoHinh({ cauHoi: pt?.trich || '' }).replace(/%/g, ' phần trăm');
              if (!trichSach) continue;
              coCauCap = true;
              themPb({
                id: `ct:${src.slice(5)}:${dst.slice(5)}:${k}`,
                cauHoi: `Để phân biệt giữa "${sTen}" và "${dTen}", hàng hóa có thuộc trường hợp sau không: ${trichSach}?`,
                nguon: pt?.nguon || `${src}#1`,
                trich: pt?.trich || trichSach,
                sucQuyetDinh: 3,
              });
            }
          }
        }

        // 2. Lấy điều kiện loại trừ có dich trỏ sang nhau giữa A và B
        for (const [srcMa4, dstMa4] of [[A, B], [B, A]]) {
          const dksSrc = cuaMeta.get(srcMa4)?.dks || [];
          for (const d of dksSrc) {
            if (!(d.ve === 0 && d.phu === true)) continue;
            const lop = thongTinLop(d.id);
            if (!lop?.dich?.length || lop?.laThamChieuPhanBu) continue;
            if (lop.dich.some((di) => nhom4KhopDich(dstMa4, di, d))) {
              const qSach = lamSachCauHoiGuiMoHinh(d).replace(/%/g, ' phần trăm');
              if (!qSach) continue;
              coCauCap = true;
              themPb({
                id: d.id,
                cauHoi: qSach,
                nguon: d.nguon || '',
                trich: d.trich || '',
                sucQuyetDinh: 2,
              });
            }
          }
        }

        // 3. Dự phòng nếu cặp chưa có CANH_TRANH.phepThu hoặc dich trỏ nhau
        if (!coCauCap) {
          themPb({
            id: `chong:${nutA}:${nutB}`,
            cauHoi: `Hàng hóa thuộc nhóm "${tenA}" hay "${tenB}"?`,
            nguon: `${nutA}#1`,
            trich: `${tenA} / ${tenB}`,
            sucQuyetDinh: 1,
          });
        }
      }
    }

    const { cauHoiCanHoi, cauHoiLuotSau } = xepHangVaCatCauHoiLuotDau(dsPhanBiet, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHONG_NHOM_4_SO',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienConLai: conSauThamChieu.map((m) => `bieu:${m}`),
      cauHoiCanHoi,
      cauHoiLuotSau,
    });
  }

  // Đúng 1 nhóm 4 số mở cửa -> kiểm tra loại trừ vế 0 chưa rõ và đích THAM_CHIEU ngoài kho ưu tiên của riêng nhóm này
  const nhom4 = conSauThamChieu[0];
  const infoChon = cuaMeta.get(nhom4);
  const rankNhom4 = rankOf(nhom4);
  const cauHoiVe0ChuaRo = [];
  const seenCuaChon = new Set();

  for (const d of infoChon?.dkLoaiTruVe0 || []) {
    if (ganDieuKien[d.id] !== undefined) continue;
    for (const muc of taoCacMucCauHoi(d.id)) {
      if (!seenCuaChon.has(muc.id)) {
        seenCuaChon.add(muc.id);
        cauHoiVe0ChuaRo.push({ ...muc, sucQuyetDinh: 2 });
      }
    }
  }

  const ungVienNgoaiKhoCanKiem = [];
  const seenNgoai = new Set();
  for (const d of infoChon?.dkThamChieu || []) {
    const lop = thongTinLop(d.id);
    if (lop?.laThamChieuPhanBu) continue;
    const dichArr = lop?.dich || [];
    for (const h of ungVienNgoaiKho) {
      if (rankOf(h) < rankNhom4 && dichArr.some((di) => nhom4KhopDich(h, di, d))) {
        const nutNgoai = `bieu:${h}`;
        if (!seenNgoai.has(nutNgoai)) {
          seenNgoai.add(nutNgoai);
          ungVienNgoaiKhoCanKiem.push(nutNgoai);
        }
      }
    }
  }

  // V1.5 (Mục 4 — #2506): Khi một nhóm trong kho đã CÓ mà timTruoc xếp một nhóm ngoài kho (ngoài 16 chương) cao hơn
  // thuộc đích loại trừ THAM_CHIEU của nhóm đó -> trả kết quả CAN_DONG_CO_CU, đếm riêng, không tính sai, không hỏi khách.
  if (ungVienNgoaiKhoCanKiem.length > 0 && cauHoiVe0ChuaRo.length === 0) {
    return ketThuc({
      ketQua: 'CAN_DONG_CO_CU',
      lyDo: 'CAN_CHUONG_NGOAI_KHO',
      capDaChot: 0,
      maDaChot: null,
      nhom4,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienNgoaiKhoCanKiem,
      ungVienConLai: [`bieu:${nhom4}`],
      cauHoiCanHoi: [],
      cauHoiLuotSau: [],
    });
  }

  if (cauHoiVe0ChuaRo.length > 0) {
    const { cauHoiCanHoi, cauHoiLuotSau } = xepHangVaCatCauHoiLuotDau(cauHoiVe0ChuaRo, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
    return ketThuc({
      ketQua: 'CHUA_DU_DU_KIEN',
      lyDo: 'CHUA_RO_CUA_NHOM',
      capDaChot: 0,
      maDaChot: null,
      ungVien4So,
      ungVienNgoaiKho,
      ungVienNgoaiKhoCanKiem,
      ungVienConLai: [`bieu:${nhom4}`],
      cauHoiCanHoi,
      cauHoiLuotSau,
    });
  }

  // Đánh dấu đã giải sạch các điều kiện THAM_CHIEU cửa nhóm nhom4 (không để chuoiCha hỏi lại 20+ nhóm ngoài ứng viên ở bước 3)
  for (const d of infoChon?.dkThamChieu || []) {
    if (!(d.id in ganDieuKien)) {
      ganDieuKien[d.id] = d.phu ? false : true;
    }
  }

  // Đúng 1 nhóm 4 số mở cửa sạch -> bước 3 đi từng bậc 4 -> 6 -> 8 (mỗi nút gửi ĐÚNG 1 LƯỢT câu DU_KIEN)
  let hienTai = `bieu:${nhom4}`;
  nutHienTai = hienTai;
  let capDaChot = 4;
  let maDaChot = nhom4;
  const duongDi = [hienTai];

  const nhomNhanDienCoSet = new Set(nhomNhanDienCo);
  async function giaiThamChieuNutCon(dkIds, aeTheoNut = null, bang = null) {
    const dkDichCanHoi = [];
    for (const id of dkIds) {
      if (!laThamChieu(id) || id in ganDieuKien) continue;
      const lop = thongTinLop(id);
      for (const dNut of lop?.dich || []) {
        if (!dNut.startsWith('bieu:') || aeTheoNut?.has(dNut)) continue;
        // Không hỏi lại nhóm 4 số khác không vượt qua nhận diện dương ở cửa nhóm
        const m4d = /^bieu:(\d{4})$/.exec(dNut);
        if (m4d && m4d[1] !== nhom4 && !nhomNhanDienCoSet.has(m4d[1])) continue;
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
    const maxVongSuy = loaiTrucOpt ? 3 : 1;
    for (let vong = 0; vong < maxVongSuy; vong += 1) {
      let coCapNhat = false;
      for (const id of dkIds) {
        if (!laThamChieu(id) || id in ganDieuKien) continue;
        const dk = duLieu.dkTheoId.get(id);
        const lop = thongTinLop(id);
        const dichArr = lop?.dich || [];
        let coTrue = false;
        let coUndef = false;
        const chiTietDich = [];
        for (const dNut of dichArr) {
          if (aeTheoNut?.has(dNut)) {
            const rAe = danhGiaCongThuc(aeTheoNut.get(dNut).congThuc, ganDieuKien, bang);
            chiTietDich.push({ nut: dNut, giaTri: rAe === true ? 'CO' : (rAe === false ? 'KHONG' : 'KHONG_RO') });
            if (rAe === true) coTrue = true;
            else if (rAe === undefined) coUndef = true;
          } else if (duLieu.dkTheoNut.has(dNut)) {
            const m4d = /^bieu:(\d{4})$/.exec(dNut);
            if (m4d && m4d[1] !== nhom4 && !nhomNhanDienCoSet.has(m4d[1])) continue;
            const dksDich = (duLieu.dkTheoNut.get(dNut) || []).filter((x) => !laThamChieu(x.id));
            if (dksDich.length > 0) {
              const rDich = danhGiaCongThuc(chiaVeDieuKien(dksDich), ganDieuKien);
              chiTietDich.push({ nut: dNut, giaTri: rDich === true ? 'CO' : (rDich === false ? 'KHONG' : 'KHONG_RO') });
              if (rDich === true) coTrue = true;
              else if (rDich === undefined) coUndef = true;
            }
          } else if (ungVienNgoaiKho.some((h) => rankOf(h) < rankNhom4 && nhom4KhopDich(h, dNut, dk))) {
            coUndef = true;
          }
        }
        if (coTrue) {
          ganDieuKien[id] = dk?.phu ? true : false;
          coCapNhat = true;
          if (loaiTrucOpt) {
            chiTietSuyR2[id] = { loai: 'THAM_CHIEU', giaTri: ganDieuKien[id] ? 'CO' : 'KHONG', tuCacNut: chiTietDich };
          }
        } else if (!coUndef) {
          ganDieuKien[id] = dk?.phu ? false : true;
          coCapNhat = true;
          if (loaiTrucOpt) {
            chiTietSuyR2[id] = { loai: 'THAM_CHIEU', giaTri: ganDieuKien[id] ? 'CO' : 'KHONG', tuCacNut: chiTietDich };
          }
        }
      }
      if (!coCapNhat) break;
    }
    if (loaiTrucOpt && bang && aeTheoNut) {
      for (const ae of bang.anhEm || []) {
        const truList = ae?.congThuc?.truAnhEm || [];
        if (truList.length === 0) continue;
        const tatCaTruFalse = truList.every((tn) => {
          const aeTru = aeTheoNut.get(tn);
          return aeTru && danhGiaCongThuc(aeTru.congThuc, ganDieuKien, bang) === false;
        });
        if (tatCaTruFalse) {
          chiTietSuyR2[`truAnhEm:${ae.nut}`] = {
            loai: 'TRU_ANH_EM',
            nut: ae.nut,
            daLoaiHet: truList,
          };
        }
      }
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
                  thieu.push({ ...muc, cacDieuKienIds: [d.id], sucQuyetDinh: 1 });
                }
              }
            }
            const { cauHoiCanHoi, cauHoiLuotSau } = xepHangVaCatCauHoiLuotDau(thieu, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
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
              cauHoiCanHoi,
              cauHoiLuotSau,
            });
          }
        }
        hienTai = con0;
        nutHienTai = hienTai;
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
      const dsChongPx = [];
      for (const cap of chongCanPhanXu.capLienQuan) {
        for (const g of cap.gcCap) {
          dsChongPx.push({
            id: g.id || `gc:${cap.A}:${cap.B}`,
            cauHoi: `Cần xác định yếu tố phân xử (chức năng chính / đặc tính cơ bản theo ${g.cach || 'QUY_TAC_3'}) giữa "${duLieu.tenNut(cap.A)}" và "${duLieu.tenNut(cap.B)}".`,
            nguon: g.nguon || '',
            trich: g.trich || '',
            sucQuyetDinh: 2,
          });
        }
      }
      const { cauHoiCanHoi, cauHoiLuotSau } = xepHangVaCatCauHoiLuotDau(dsChongPx, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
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
        cauHoiLuotSau,
      });
    }

    let r = doBangAnhEm(hienTai, ganDieuKien, new Map([[hienTai, bang]]), {
      L: { cay: duLieu.cay },
      nguongById: duLieu.nguongTheoId,
    });

    // V1.5 (Mục 1, 2, 3 — #2506): Nhận diện dương bên trong bảng anh em
    if (r.trangThai === 'RE_NHANH') {
      const rV15 = dinhTuyenDuongAnhEmV15(bang, ganDieuKien, duLieu);
      if (rV15?.trangThai === 'DICH') {
        r = { trangThai: 'DICH', dich: rV15.dich };
      } else if (rV15?.trangThai === 'RE_NHANH_V15') {
        r = {
          ...r,
          chuaRo: rV15.chuaRo,
          thieuIds: rV15.thieuIds,
        };
      }
    }

    if (r.trangThai === 'DICH') {
      hienTai = r.dich;
      nutHienTai = hienTai;
      duongDi.push(hienTai);
      const capMoi = capCuaNutBieu(hienTai);
      if (capMoi > capDaChot) {
        capDaChot = capMoi;
        maDaChot = hienTai.slice(5);
      }
      continue;
    }

    if (r.trangThai === 'RE_NHANH') {
      let thieuIds = Array.isArray(r.thieuIds) && r.thieuIds.length
        ? r.thieuIds
        : (r.cauHoiToiThieu || []).filter((c) => ganDieuKien[c.id] === undefined).map((c) => c.id);
      if (thieuIds.length === 0 && Array.isArray(r.chuaRo) && r.chuaRo.length > 0) {
        const fallbackIds = new Set();
        for (const ae of bang.anhEm || []) {
          if (!r.chuaRo.includes(ae.nut)) continue;
          thuThapDkIdsTuCongThuc(ae?.congThuc, fallbackIds);
        }
        thieuIds = [...fallbackIds].filter((id) => ganDieuKien[id] === undefined);
      }

      // Tính sức quyết định theo số anh em chưa rõ phụ thuộc vào từng điều kiện (gồm cả lan truyền truAnhEm)
      const chuaRoSet = new Set(r.chuaRo || []);
      const anhEmTheoDkId = new Map();
      const dkTheoAnhEm = new Map();
      for (const ae of bang.anhEm || []) {
        if (chuaRoSet.size > 0 && !chuaRoSet.has(ae.nut)) continue;
        const idsAe = new Set();
        thuThapDkIdsTuCongThuc(ae?.congThuc, idsAe);
        dkTheoAnhEm.set(ae.nut, idsAe);
        for (const idAe of idsAe) {
          if (!anhEmTheoDkId.has(idAe)) anhEmTheoDkId.set(idAe, new Set());
          anhEmTheoDkId.get(idAe).add(ae.nut);
        }
      }
      for (const ae of bang.anhEm || []) {
        if (chuaRoSet.size > 0 && !chuaRoSet.has(ae.nut)) continue;
        for (const nutTru of ae?.congThuc?.truAnhEm || []) {
          const idsTru = dkTheoAnhEm.get(nutTru);
          if (!idsTru) continue;
          for (const idTru of idsTru) {
            if (!anhEmTheoDkId.has(idTru)) anhEmTheoDkId.set(idTru, new Set());
            anhEmTheoDkId.get(idTru).add(ae.nut);
          }
        }
      }

      // Lọc điều kiện thật sự cần hỏi (bỏ THAM_CHIEU và bỏ điều kiện phanTu đã có phần tử KHONG)
      const dsIdHopLe = [];
      const seenId = new Set();
      const mucTheoId = new Map();
      const demTheoTruc = new Map();
      for (const id of thieuIds) {
        if (!id || seenId.has(id) || laThamChieu(id)) continue;
        seenId.add(id);
        const dkCheck = duLieu.dkTheoId.get(id);
        // Không kéo lại các vế HOẶC cửa nhóm hienTai đã mở cửa sạch ở Bước 2
        if (dkCheck?.nut === hienTai && /^bieu:\d{4}$/.test(hienTai)) continue;
        const mucs = taoCacMucCauHoi(id, cauHoiPhuMap);
        if (mucs.length === 0) continue;
        dsIdHopLe.push(id);
        mucTheoId.set(id, mucs);
        const dk = duLieu.dkTheoId.get(id);
        if (dk?.truc) {
          demTheoTruc.set(dk.truc, (demTheoTruc.get(dk.truc) || 0) + 1);
        }
      }

      // Gộp các điều kiện thiếu có chung trục tại nút hienTai thành 1 câu hỏi theo trục (dùng cau-khach.jsonl kèm nhãn lựa chọn)
      const daGopTruc = new Set();
      const dsCauHoiGop = [];
      for (const id of dsIdHopLe) {
        const dk = duLieu.dkTheoId.get(id);
        const truc = dk?.truc || '';
        const ckTruc = truc ? duLieu.cauKhachTheoChaTruc?.get(`${hienTai}|${truc}`) : null;
        const nenGopTruc = Boolean(truc) && ((demTheoTruc.get(truc) || 0) >= 2 || Boolean(ckTruc));

        if (nenGopTruc) {
          if (daGopTruc.has(truc)) continue;
          daGopTruc.add(truc);
          const groupIds = dsIdHopLe.filter((x) => duLieu.dkTheoId.get(x)?.truc === truc);
          const anhEmLienQuan = new Set();
          for (const gid of groupIds) {
            for (const nutAe of anhEmTheoDkId.get(gid) || []) anhEmLienQuan.add(nutAe);
          }
          const sucQuyetDinh = Math.max(1, anhEmLienQuan.size);

          // Gom nhãn lựa chọn sạch từ cau-khach.jsonl (ưu tiên anh em còn trong chuaRoSet) hoặc từ tap/tenNut
          const dsNhan = [];
          const seenNhan = new Set();
          const themNhan = (raw) => {
            const s = lamSachCauHoiGuiMoHinh({ cauHoi: String(raw || '') }).replace(/%/g, ' phần trăm');
            if (!s) return;
            const k = s.toLowerCase();
            if (seenNhan.has(k)) return;
            seenNhan.add(k);
            dsNhan.push(s);
          };
          if (Array.isArray(ckTruc?.luaChon) && ckTruc.luaChon.length > 0) {
            const locChuaRo = ckTruc.luaChon.filter((lc) => chuaRoSet.size === 0 || !lc.nut || chuaRoSet.has(lc.nut));
            const nguonLc = locChuaRo.length >= 2 ? locChuaRo : ckTruc.luaChon;
            for (const lc of nguonLc) themNhan(lc?.nhan);
          }
          if (dsNhan.length < 2) {
            for (const gid of groupIds) {
              const gDk = duLieu.dkTheoId.get(gid);
              if (gDk?.tap?.length) themNhan(gDk.tap.join('; '));
              else if (gDk?.nut) themNhan(lamSachTenKhongMaHs(duLieu.tenNut(gDk.nut)));
            }
          }

          // Nếu chỉ có 1 điều kiện trên trục này và câu khách không có >= 2 lựa chọn rõ hơn -> giữ đúng 1 câu của điều kiện đó
          if (groupIds.length === 1 && dsNhan.length < 2) {
            for (const muc of mucTheoId.get(groupIds[0]) || []) {
              dsCauHoiGop.push({
                ...muc,
                truc,
                cacDieuKienIds: [groupIds[0]],
                sucQuyetDinh,
              });
            }
            continue;
          }

          const mucDau = mucTheoId.get(groupIds[0])?.[0];
          const cauMoDau = String(ckTruc?.cauHoi || `Với "${lamSachTenKhongMaHs(duLieu.tenNut(hienTai))}", hàng hóa thuộc trường hợp nào`)
            .replace(/\s*dưới đây\??\s*$/iu, '')
            .replace(/\?+\s*$/, '')
            .replace(/%/g, ' phần trăm')
            .trim();
          const cauHoiTruc = dsNhan.length >= 2
            ? `${cauMoDau}: ${dsNhan.join(' | ')} (hay loại khác)?`
            : (mucDau?.cauHoi || `${cauMoDau}?`);

          dsCauHoiGop.push({
            id: `truc:${hienTai}:${truc}`,
            cauHoi: cauHoiTruc,
            truc,
            cacDieuKienIds: groupIds,
            luaChon: dsNhan,
            nguon: ckTruc?.canCu?.[0]?.nguon || mucDau?.nguon || dk?.nguon || '',
            trich: ckTruc?.canCu?.[0]?.trich || mucDau?.trich || dk?.trich || '',
            sucQuyetDinh,
          });
        } else {
          const sucQuyetDinh = Math.max(1, anhEmTheoDkId.get(id)?.size || 1);
          for (const muc of mucTheoId.get(id) || []) {
            dsCauHoiGop.push({
              ...muc,
              ...(truc ? { truc } : {}),
              cacDieuKienIds: [id],
              sucQuyetDinh,
            });
          }
        }
      }

      // Đẩy các câu điều kiện phụ riêng lẻ của 1 nút con (vd 94053:8203 "cây Nô-en") xuống lượt sau
      // khi chính nút con đó (bieu:94053) đã nằm trong một trục đa anh em ở lượt đầu (vd kieuDen)
      const nutDaCoTrucGop = new Set();
      for (const q of dsCauHoiGop) {
        if ((q.cacDieuKienIds || []).length >= 2) {
          for (const cid of q.cacDieuKienIds) {
            const cNut = duLieu.dkTheoId.get(cid)?.nut;
            if (cNut) nutDaCoTrucGop.add(cNut);
          }
        }
      }
      const dsLuotDauUuTien = [];
      const dsDeLuotSau = [];
      for (const q of dsCauHoiGop) {
        const ids = q.cacDieuKienIds || [];
        if (ids.length === 1) {
          const dkSingle = duLieu.dkTheoId.get(ids[0]);
          const nutSingle = dkSingle?.nut;
          if (nutSingle && nutDaCoTrucGop.has(nutSingle)) {
            dsDeLuotSau.push(q);
            continue;
          }
        }
        dsLuotDauUuTien.push(q);
      }
      const nguonLuotDau = dsLuotDauUuTien.length > 0 ? dsLuotDauUuTien : dsCauHoiGop;
      const { cauHoiCanHoi, cauHoiLuotSau: luotSauCat } = xepHangVaCatCauHoiLuotDau(nguonLuotDau, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
      const cauHoiLuotSau = [...luotSauCat, ...(dsLuotDauUuTien.length > 0 ? dsDeLuotSau : [])];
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
        cauHoiLuotSau,
      });
    }

    if (r.trangThai === 'CHONG_LAP') {
      const dsChongLap = (r.ungVien || []).map((nutId) => ({
        id: `chong:${nutId}`,
        cauHoi: `Cần xác định rõ hàng thuộc nhánh "${duLieu.tenNut(nutId)}" hay nhánh còn lại (chồng chưa có luật phân xử).`,
        nguon: `${nutId}#1`,
        trich: duLieu.tenNut(nutId),
        sucQuyetDinh: 2,
      }));
      const { cauHoiCanHoi, cauHoiLuotSau } = xepHangVaCatCauHoiLuotDau(dsChongLap, MAX_CAU_HOI_LUOT_DAU, ctxGopCauHoi);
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
        cauHoiLuotSau,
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
  cachePath = null,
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
  const resolvedCacheFile = cacheFile || cachePath || (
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
  --chuong <ds>            Danh sách chương phân cách dấu phẩy hoặc "all" (mặc định: toàn bộ chương doc-mot-lan)
  --json                   In toàn bộ kết quả ở định dạng JSON
`);
}

function phanTichThamSo(argv) {
  const args = { chuong: null, json: false, lopDiBangDir: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--json') args.json = true;
    else if (a === '--mo-ta') args.moTa = argv[++i];
    else if (a === '--nhom') args.nhom = argv[++i];
    else if (a === '--model') args.model = argv[++i];
    else if (a === '--lop-di-bang-dir') args.lopDiBangDir = path.resolve(argv[++i]);
    else if (a === '--mock-tra-loi') args.mockTraLoi = argv[++i];
    else if (a === '--chuong') {
      const val = String(argv[++i] || '').trim();
      args.chuong = /^all$/i.test(val) ? layTatCaChuongDocMotLan() : val.split(',').filter(Boolean);
    }
  }
  if (!args.chuong) args.chuong = layTatCaChuongDocMotLan();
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
