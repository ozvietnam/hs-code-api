#!/usr/bin/env node
// scripts/ho-so-ma/lop-di-bang.mjs — M-84 (#2514, ADR-0012):
// Dựng và kiểm lớp dẫn đường đi bảng tại data/ho-so-ma/lop-di-bang/<ch>/{dich.jsonl, cau-khach.jsonl}.
// KHÔNG sửa tệp trong data/ho-so-ma/doc-mot-lan/ (giữ nguyên vân tay).
//
// Cách dùng:
//   node scripts/ho-so-ma/lop-di-bang.mjs --chuong 39,40,84,85,94 [--soat <tep-json>] [--xuat-can-soat <tep-json>]
//   node scripts/ho-so-ma/lop-di-bang.mjs --kiem [--chuong 39,40,84,85,94]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './cong.mjs';

const require = createRequire(import.meta.url);
const danChieu = require('../../lib/do-thi/dan-chieu.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LUAT_GOC_MAC_DINH = path.join(ROOT, 'data/luat-goc');
const DOC_MOT_LAN_MAC_DINH = path.join(ROOT, 'data/ho-so-ma/doc-mot-lan');
const LOP_DI_BANG_MAC_DINH = path.join(ROOT, 'data/ho-so-ma/lop-di-bang');

export const CACH_LAY_HOP_LE = Object.freeze(['CHUONG_DICH', 'CHU_LUAT', 'SOAT_MO_HINH']);
export const LOAI_CAU_HOP_LE = Object.freeze(['THAM_CHIEU', 'DU_KIEN']);
export const MAX_DO_DAI_NHAN = 160;
const RE_NUT_DICH = /^(?:phan:[IVX]+|chuong:\d{2}(?::pc:[IVX]+)?|bieu:\d{4,8}(?::td\d+)*)$/;
const RE_SNAKE_CODE = /[a-z0-9]+_[a-z0-9_]+/i;
const RE_CAMEL_CODE = /\b(?!mAh\b|kWh\b|dBm\b|pH\b|mW\b|kW\b|kV\b|mV\b|mA\b|kHz\b|MHz\b|GHz\b|eV\b|kPa\b|mPa\b|kN\b|mL\b|dB\b)[a-z]{2,}[A-Z][a-zA-Z0-9]*\b/;
const RE_SLUG_KHONG_DAU = /\b(?:loai|cong|dung|thiet|bi|nhom|hang|hoa|vat|lieu|chuc|nang|bo|phan|kieu|dang|kich|thuoc|trong|luong|muc|dich|nguon|dien|nhiet|cau|tao|phuong|thuc|tinh|chat|trang|thai|chung|san|pham|nguyen|tac|hoat|dong|ap|suat|toc|do|che|bien|hinh|the|thanh|phan)\s+(?:loai|cong|dung(?!\s+(?:dịch|môi|tích|lượng|cụ|sai|hợp)\b)|thiet|bi|nhom|hang|hoa|vat|lieu|chuc|nang|bo|phan|kieu|dang|kich|thuoc|trong|luong|muc|dich|nguon|dien|nhiet|cau|tao|phuong|thuc|tinh|chat|trang|thai|chung|san|pham|nguyen|tac|hoat|dong|ap|suat|toc|do|che|bien|hinh|the|thanh|phan|cua|trong|cho|theo|khac|chinh|phu|\d{4,})\b/i;
const RE_MO_HINH_CAM = /(?:gpt-oss|gemma|flash|lite|qwen|deepseek)/i;

const gon = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

/** Chuẩn hóa mã nút sang dạng đọc ngắn trong ngoặc: 84.15, 8456.40.10, Chương 87, Phần XVI. */
function dinhDangMaNut(d) {
  if (d.startsWith('bieu:')) {
    const num = d.slice(5).replace(/:td\d+/g, '');
    if (num.length === 4) return `${num.slice(0, 2)}.${num.slice(2, 4)}`;
    if (num.length === 6) return `${num.slice(0, 4)}.${num.slice(4, 6)}`;
    if (num.length === 8) return `${num.slice(0, 4)}.${num.slice(4, 6)}.${num.slice(6, 8)}`;
    return num;
  }
  if (d.startsWith('chuong:')) return `Chương ${d.slice(7).replace(/:pc:.*/, '')}`;
  if (d.startsWith('phan:')) return `Phần ${d.slice(5)}`;
  return d;
}

/** Cắt chuỗi gọn tại ranh giới từ <= maxLen (không cắt giữa từ, không để lửng giới từ/liên từ). */
function catTheoTu(s, maxLen) {
  const g = gon(s);
  if (g.length <= maxLen) return g;
  const sub = g.slice(0, maxLen - 1);
  const sp = sub.lastIndexOf(' ');
  let cut = sp >= Math.floor(maxLen * 0.45) ? sub.slice(0, sp) : sub;
  cut = cut.replace(/[,;:\-–—(\s]+$/, '').trim();
  // Bỏ từ nối lơ lửng cuối chuỗi trước dấu ba chấm
  cut = cut.replace(/\s+(?:và|hoặc|hay|của|cho|để|dùng|với|bằng|từ|trong|trên|các|những|nhưng|mà|được|có|không|như|về|tại|theo|gia)$/iu, '').trim();
  cut = cut.replace(/[,;:\-–—(\s]+$/, '').trim();
  return `${cut}…`;
}

/** Làm sạch tiền tố gạch đầu dòng, Chương/Phần và số chú thích (1) của tên nguyên văn trong biểu. */
function lamSachTenLuat(ten) {
  return gon(ten)
    .replace(/^(?:[-–—]\s*)+/, '')
    .replace(/^(?:Chương\s+\d+\s*:\s*|Phần\s+[IVX]+\s*:\s*)/iu, '')
    .replace(/\s*\(\d+\)\s*/g, ' ')
    .replace(/:\s*$/, '')
    .trim();
}

/** Tìm mọi vị trí dấu câu cắt hợp lệ (",", ";", ":") ở ngoài ngoặc đơn (depth === 0). */
function timDiemCatDauCau(s) {
  const diem = [];
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (depth === 0 && (ch === ',' || ch === ';' || ch === ':')) {
      diem.push({ idx: i, ch });
    }
  }
  return diem;
}

/** Kiểm tra chuỗi có ngoặc đơn mở/đóng lệch nhau (do cắt đứt giữa chừng trong ngoặc) hay không. */
function coNgoacLech(s) {
  let depth = 0;
  for (const ch of String(s ?? '')) {
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth < 0) return true;
    }
  }
  return depth !== 0;
}

/** Cắt chuỗi vượt quá limit khi không có dấu câu cấp ngoài ngoặc: đóng gọn tại dấu ',', ';', ':' trong ngoặc ('…)') hoặc cắt trước ngoặc phụ. */
function catGonKhongHoNgoac(s, limit) {
  let depth = 0;
  let outerOpenIdx = -1;
  const innerPuncts = [];
  const scanLen = Math.min(s.length, Math.max(0, limit - 2));
  for (let i = 0; i < scanLen; i += 1) {
    const ch = s[i];
    if (ch === '(') {
      if (depth === 0) outerOpenIdx = i;
      depth += 1;
    } else if (ch === ')' && depth > 0) {
      depth -= 1;
      if (depth === 0) outerOpenIdx = -1;
    } else if (depth === 1 && (ch === ',' || ch === ';' || ch === ':') && outerOpenIdx >= 0 && i >= outerOpenIdx + 4) {
      innerPuncts.push(i);
    }
  }
  if (depth > 0 && outerOpenIdx >= 0) {
    if (innerPuncts.length > 0) {
      return `${s.slice(0, innerPuncts[innerPuncts.length - 1]).trim()}…)`;
    }
    if (outerOpenIdx >= 8) {
      return s.slice(0, outerOpenIdx).replace(/[,;:\s]+$/, '').trim();
    }
  }
  return catTheoTu(s, limit);
}

/**
 * Cắt tên nguyên văn trong biểu theo luật QT (#2520):
 * CHỈ cắt ở dấu ",", ";", ":" ngoài ngoặc của chữ luật (hoặc đóng gọn ngoặc tại dấu ",", ";", ":" bên trong ngoặc khi chuỗi > 160 ký tự).
 * Không có dấu câu phù hợp thì giữ nguyên tới 160 ký tự (MAX_DO_DAI_NHAN).
 */
export function catMenhDeDau(ten, maxLen = 0) {
  let s = lamSachTenLuat(ten);
  if (!s) return '';

  // Luôn dừng ở dấu ";" ngoài ngoặc đầu tiên nếu có (ranh giới mệnh đề chuẩn của tên nhóm biểu thuế)
  const diemAll = timDiemCatDauCau(s);
  const firstSemi = diemAll.find((d) => d.ch === ';' && d.idx >= 6);
  if (firstSemi) {
    s = s.slice(0, firstSemi.idx).trim();
  }

  // Khi cần thu gọn theo ngân sách maxLen (> 0): CHỈ cắt ở dấu ",", ";", ":" ngoài ngoặc <= maxLen
  if (maxLen > 0 && s.length > maxLen) {
    const diem = timDiemCatDauCau(s);
    const ungVien = diem.filter((d) => d.idx >= 6 && d.idx <= maxLen);
    if (ungVien.length > 0) {
      s = s.slice(0, ungVien[ungVien.length - 1].idx).trim();
    } else if (s.length > MAX_DO_DAI_NHAN) {
      const trong160 = diem.filter((d) => d.idx >= 6 && d.idx <= MAX_DO_DAI_NHAN);
      if (trong160.length > 0) {
        s = s.slice(0, trong160[trong160.length - 1].idx).trim();
      } else {
        s = catGonKhongHoNgoac(s, MAX_DO_DAI_NHAN);
      }
    }
    // Nếu s.length <= MAX_DO_DAI_NHAN và không có dấu ",", ";", ":" trong maxLen -> giữ nguyên s, KHÔNG cắt giữa mệnh đề
  } else if (maxLen === 0 && s.length > MAX_DO_DAI_NHAN) {
    const diem = timDiemCatDauCau(s).filter((d) => d.idx >= 6 && d.idx <= MAX_DO_DAI_NHAN);
    if (diem.length > 0) s = s.slice(0, diem[diem.length - 1].idx).trim();
    else s = catGonKhongHoNgoac(s, MAX_DO_DAI_NHAN);
  }

  return s.replace(/[,;:\s]+$/, '').trim();
}

/** Kiểm máy luật cắt nhãn (#2520): mọi đoạn "<tên rút gọn> (<mã>)" chỉ được cắt ở dấu ",", ";", ":" của chữ luật (không cắt giữa mệnh đề). */
export function kiemCatNhanHopLe(nhan, chiMuc) {
  const loi = [];
  const s = gon(nhan);
  if (!s) return loi;
  if (coNgoacLech(s)) {
    loi.push(`nhãn "${s}" bị cắt giữa mệnh đề làm hở ngoặc đơn "(" chưa đóng`);
    return loi;
  }
  if (!chiMuc || !chiMuc.tenTheoNut) return loi;
  const { tenTheoNut } = chiMuc;

  for (const segRaw of s.split(/\s*;\s*/)) {
    const seg = segRaw.trim();
    // Bỏ qua các đoạn không gắn 1 mã đơn cụ thể (như "(85.16)" hoặc nhóm nhiều mã "(84.56, 84.60)")
    const m = /^(?:Dùng cho\s+)?(.+?)\s*\((Chương\s+\d+|Phần\s+[IVX]+|\d{2}\.\d{2}(?:\.\d{2}){0,2})\)$/u.exec(seg);
    if (!m) continue;
    let tenNhan = m[1].trim();
    const maStr = m[2].trim();
    // Nếu trước đoạn có tiền tố mô tả riêng cách bằng ":" hoặc "—" (vd "<mô tả>: <tên nhóm> (85.17)"), lấy phần sau dấu ngăn
    if (tenNhan.includes(': ')) tenNhan = tenNhan.slice(tenNhan.lastIndexOf(': ') + 2).trim();
    if (tenNhan.includes(' — ')) tenNhan = tenNhan.slice(tenNhan.lastIndexOf(' — ') + 3).trim();
    if (!tenNhan) continue;

    let nodeId = null;
    if (maStr.startsWith('Chương ')) nodeId = `chuong:${maStr.slice(7).trim().padStart(2, '0')}`;
    else if (maStr.startsWith('Phần ')) nodeId = `phan:${maStr.slice(5).trim()}`;
    else nodeId = `bieu:${maStr.replace(/\./g, '')}`;

    const tenGoc = lamSachTenLuat(tenTheoNut.get(nodeId) || '');
    if (!tenGoc) continue;

    if (tenNhan.endsWith('…')) {
      const gocKhongCham = tenNhan.slice(0, -1).trim();
      if (tenGoc.length <= MAX_DO_DAI_NHAN) {
        loi.push(`nhãn "${seg}" dùng dấu "…" dù chữ luật gốc (${nodeId}) chỉ dài ${tenGoc.length} <= ${MAX_DO_DAI_NHAN} ký tự`);
      } else {
        const coDauCau = timDiemCatDauCau(tenGoc).some((d) => d.idx >= 6 && d.idx <= MAX_DO_DAI_NHAN);
        if (coDauCau && tenGoc.toLowerCase().startsWith(gocKhongCham.toLowerCase())) {
          loi.push(`nhãn "${seg}" cắt bằng "…" dù chữ luật gốc (${nodeId}) có dấu ",", ";", ":" hợp lệ trong 160 ký tự đầu`);
        }
      }
      continue;
    }

    if (tenGoc.toLowerCase() === tenNhan.toLowerCase()) continue;
    if (tenGoc.toLowerCase().startsWith(tenNhan.toLowerCase())) {
      const phanConLai = tenGoc.slice(tenNhan.length).trimStart();
      if (phanConLai && !/^[,;:]/.test(phanConLai)) {
        loi.push(`nhãn "${seg}" bị cắt giữa mệnh đề của ${nodeId} (không nằm ở dấu ",", ";", ":" — chữ tiếp theo là "${phanConLai.slice(0, 24)}")`);
      }
    }
  }
  return loi;
}

/** Kiểm tra một câu khách có lộ tên trục dạng mã (có "_" hoặc dấu cách không dấu) hay không. */
export function kiemCauKhachSach(cau, truc) {
  const loi = [];
  const c = gon(cau);
  if (!c) {
    loi.push('cau rỗng');
    return loi;
  }
  if (!c.endsWith('?')) {
    loi.push('cau phải kết thúc bằng dấu "?"');
  }
  if (coNgoacLech(c)) {
    loi.push('cau bị cắt giữa mệnh đề làm hở ngoặc đơn "(" chưa đóng');
  }
  if (RE_SNAKE_CODE.test(c)) {
    loi.push(`cau chứa mã dạng snake_case (${c.match(RE_SNAKE_CODE)[0]})`);
  }
  if (RE_CAMEL_CODE.test(c)) {
    loi.push(`cau chứa mã dạng camelCase (${c.match(RE_CAMEL_CODE)[0]})`);
  }
  if (RE_SLUG_KHONG_DAU.test(c)) {
    loi.push(`cau chứa cụm chữ không dấu dạng mã trục ("${c.match(RE_SLUG_KHONG_DAU)[0]}")`);
  }
  if (typeof truc === 'string' && truc.trim()) {
    const tRaw = gon(truc);
    const tSpace = gon(tRaw.replace(/[_-]+/g, ' '));
    const tCamel = gon(tRaw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' '));
    const laTrucMaKhongDau = /^[\x00-\x7F]+$/.test(tRaw) && (tRaw.includes('_') || tRaw.includes('-') || /\d/.test(tRaw) || tSpace.includes(' ') || RE_CAMEL_CODE.test(tRaw));
    const cLower = c.toLowerCase();
    for (const cand of new Set([tRaw, tSpace, tCamel])) {
      if (!cand || cand.length < 4) continue;
      if (laTrucMaKhongDau && cLower.includes(cand.toLowerCase())) {
        loi.push(`cau chứa tên trục dạng mã "${cand}"`);
        break;
      }
    }
    if (cLower.includes(`theo tiêu chí "${tSpace.toLowerCase()}"`) || cLower.includes(`theo tiêu chí "${tRaw.toLowerCase()}"`)) {
      loi.push(`cau chứa cụm lặp tên trục theo tiêu chí "${tSpace}"`);
    }
  }
  return loi;
}

/** Nạp chỉ mục nút hợp lệ + tên nguyên văn từ data/luat-goc/{phan,chuong,bieu,gir}.jsonl. */
export function napChiMucLuat(luatDir = LUAT_GOC_MAC_DINH) {
  const allNodes = [];
  const tenTheoNut = new Map();
  const chaTheoNut = new Map();
  const conTheoCha = new Map();
  const loaiKhacSet = new Set();

  for (const f of ['phan.jsonl', 'chuong.jsonl', 'bieu.jsonl', 'gir.jsonl']) {
    const p = path.join(luatDir, f);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      let obj;
      try { obj = JSON.parse(line); } catch { continue; }
      allNodes.push(obj);
      if (obj.id) {
        const ten = obj.ten || obj.tieuDe || obj.nguyenVan || '';
        if (ten && !tenTheoNut.has(obj.id)) tenTheoNut.set(obj.id, gon(ten));
        if (obj.cha) {
          chaTheoNut.set(obj.id, obj.cha);
          if (!conTheoCha.has(obj.cha)) conTheoCha.set(obj.cha, []);
          conTheoCha.get(obj.cha).push(obj.id);
        }
        if (obj.loaiKhac && !obj.loaiKhacCoVe) loaiKhacSet.add(obj.id);
      }
    }
  }
  const khoNut = danChieu.taoKhoNut(allNodes);
  const L = napLuatCong(luatDir);
  return { khoNut, L, tenTheoNut, chaTheoNut, conTheoCha, loaiKhacSet };
}

/** Chuẩn hoá một chuỗi đích thô (ví dụ "bieu:2710|bieu:3403", "chuong:49", "Phần XVI") thành mảng nút hợp lệ. */
function chuanHoaDichTho(raw, boiCanhId, khoNut) {
  const out = new Set();
  const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
  for (const item of list) {
    const s = String(item || '').trim();
    if (!s) continue;
    for (const part of s.split(/\s*[|,]\s*/)) {
      const p = part.trim();
      if (!p) continue;
      if (RE_NUT_DICH.test(p)) {
        const g = khoNut.giaiId(p);
        if (g) { out.add(g); continue; }
      }
      const dc = danChieu.rutDanChieuCau(p, { id: boiCanhId || '', khoNut });
      for (const c of dc.canh || []) {
        if (RE_NUT_DICH.test(c.den) && khoNut.tatCa.has(c.den)) out.add(c.den);
      }
    }
  }
  return [...out];
}

/** Tách các nút đích hợp lệ từ một câu chữ luật (KHÔNG dùng cauHoi). */
export function tachDichTuChuLuat(text, idCau, khoNut) {
  if (!text || typeof text !== 'string') return [];
  const dc = danChieu.rutDanChieuCau(text, { id: idCau || '', khoNut });
  const out = new Set();
  for (const c of dc.canh || []) {
    if (RE_NUT_DICH.test(c.den) && khoNut.tatCa.has(c.den)) {
      out.add(c.den);
    }
  }
  return [...out];
}

/** Suy nút nguồn trực tiếp từ idCau khi câu nguồn là tiêu đề/chú giải của một nhóm khác (vd bieu:9616#1, nhom:3919:ct:1#2). */
function suyNutTuIdCauKhacNhom(idCau, nutHienTai, khoNut) {
  if (!idCau || typeof idCau !== 'string') return null;
  const m = /^(?:bieu|nhom|pn):(\d{4,8})(?::|#)/.exec(idCau);
  if (!m) return null;
  const cand = `bieu:${m[1]}`;
  if (cand === nutHienTai) return null;
  // Chỉ nhận nếu là nhóm khác (4 số khác nhau) hoặc nút anh em khác trong cùng nhóm
  if (khoNut.tatCa.has(cand)) return cand;
  const nhom4 = `bieu:${m[1].slice(0, 4)}`;
  if (nhom4 !== nutHienTai && khoNut.tatCa.has(nhom4)) return nhom4;
  return null;
}

/** Kiểm tra nút d có nằm trên đường cha-con trực tiếp của nut (chính nó hoặc cha trực tiếp không phải đích chuyển hướng). */
function laTuThamChieu(d, nut) {
  return d === nut;
}

/** Kiểm câu luật có mang sắc thái loại trừ/chuyển hướng sang nhóm/chương/phần khác hay không. */
const RE_LOAI_TRU_CHUYEN_HUONG = /(?:không\s+bao\s+gồm|loại\s+trừ|trừ\s+(?:các|những|loại)|phân\s+loại\s+(?:vào|ở|trong|theo)|xếp\s+(?:vào|ở|trong)|thuộc\s+(?:các\s+)?(?:nhóm|phân\s+nhóm|chương|phần)|xem\s+(?:nhóm|phân\s+nhóm|chương|phần)|\((?:nhóm|chương|phần|xem)\s+)/iu;

/** Kiểm tra câu luật có phải là câu mở đầu rỗng ("2. Chương này không bao gồm:") không chứa đích cụ thể. */
const RE_CAU_MO_DAU_LOAI_TRU = /^(?:\d+\.\s*)?(?:chương|phần|nhóm)\s+này\s+không\s+bao\s+gồm\s*:?\s*$/iu;

/** Dựng bảng ánh xạ idCau -> Set<dich> từ chuong.json (loaiTru[].chuongDich hoặc loaiTru[].dich). */
function dungBangChuongDich(chuongDoc, ch, khoNut) {
  const map = new Map();
  for (const lt of chuongDoc.loaiTru || []) {
    const raw = lt.chuongDich !== undefined ? lt.chuongDich : lt.dich;
    const dichs = chuanHoaDichTho(raw, `chuong:${ch}`, khoNut);
    if (!dichs.length) continue;
    for (const cc of lt.canCu || []) {
      const idCau = cc.idCau || cc.nguon;
      if (!idCau) continue;
      if (!map.has(idCau)) map.set(idCau, new Set());
      for (const d of dichs) map.get(idCau).add(d);
    }
  }
  return map;
}

/** Dựng bảng ánh xạ (nut) -> Set<anhEmBiTru> từ GIAI_CHONG cach="TRU" trong dieu-kien.jsonl. */
function dungBangAnhEmTru(allRecords) {
  const map = new Map();
  for (const r of allRecords) {
    if (r.loai !== 'GIAI_CHONG' || r.cach !== 'TRU' || !Array.isArray(r.cap) || r.cap.length !== 2) continue;
    const [a, b] = r.cap;
    // Thường cap = [anhEmDungTren, nutKhac]; hoặc theo nguon = nutKhac
    const nguonNut = typeof r.nguon === 'string' && r.nguon.startsWith('bieu:') ? r.nguon.split('#')[0] : null;
    const target = nguonNut === a ? a : b;
    const excluded = target === a ? b : a;
    if (!map.has(target)) map.set(target, new Set());
    map.get(target).add(excluded);
  }
  return map;
}

/** Dựng các bản ghi dich.jsonl cho 1 chương. */
export function dungDichChuong(ch, {
  luatDir = LUAT_GOC_MAC_DINH,
  docMotLanDir = DOC_MOT_LAN_MAC_DINH,
  chiMuc = null,
  banSoat = null,
} = {}) {
  const cm = chiMuc || napChiMucLuat(luatDir);
  const { khoNut, L, chaTheoNut } = cm;
  const chDir = path.join(docMotLanDir, ch);
  const chuongDoc = JSON.parse(fs.readFileSync(path.join(chDir, 'chuong.json'), 'utf8'));
  const dkRaw = fs.readFileSync(path.join(chDir, 'dieu-kien.jsonl'), 'utf8')
    .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));

  const chMap = dungBangChuongDich(chuongDoc, ch, khoNut);
  const anhEmTruMap = dungBangAnhEmTru(dkRaw);
  const ve0List = dkRaw.filter((r) => r.loai === 'DIEU_KIEN' && r.ve === 0);

  const ketQua = [];
  const canSoat = [];

  for (const r of ve0List) {
    const canCu = { nguon: r.nguon, trich: r.trich };
    const override = banSoat && banSoat[r.id] ? banSoat[r.id] : null;

    if (override) {
      const dichClean = [...new Set((override.dich || []).filter((d) => RE_NUT_DICH.test(d) && khoNut.tatCa.has(d)))];
      ketQua.push({
        id: r.id,
        nut: r.nut,
        dich: dichClean,
        loaiCau: override.loaiCau,
        cachLay: 'SOAT_MO_HINH',
        canCu,
        nguoiSoat: override.nguoiSoat,
      });
      continue;
    }

    const filterValid = (arr) => [...new Set(arr)].filter((d) => !laTuThamChieu(d, r.nut) && RE_NUT_DICH.test(d) && khoNut.tatCa.has(d));

    // Trường hợp 1: Điều kiện khẳng định (phu === false) trên vế 0
    if (!r.phu) {
      const trichDich = filterValid(tachDichTuChuLuat(r.trich, r.nguon, khoNut));
      // Kiểm xem câu trích có thực sự là câu loại trừ viết nhầm phu:false không (vd "Nhóm này loại trừ ... (nhóm 40.17)")
      const laCauLoaiTruNhungPhuFalse = trichDich.length > 0 && /(?:không\s+áp\s+dụng|không\s+bao\s+gồm|loại\s+trừ)/iu.test(r.trich || '');
      if (laCauLoaiTruNhungPhuFalse) {
        // Để mô hình mạnh soát lại vì phu=false nhưng câu trích nói loại trừ
        canSoat.push({
          ch,
          lyDoCanSoat: 'PHU_FALSE_NHUNG_TRICH_LOAI_TRU',
          id: r.id,
          nut: r.nut,
          phu: r.phu,
          truc: r.truc || null,
          nguon: r.nguon,
          trich: r.trich,
          goiYDich: trichDich,
        });
        ketQua.push({
          id: r.id,
          nut: r.nut,
          dich: trichDich,
          loaiCau: 'THAM_CHIEU',
          cachLay: 'CHU_LUAT',
          canCu,
          nguoiSoat: null,
        });
      } else {
        // Điều kiện dữ kiện về bản thân hàng hoá (chất liệu, đơn vị monome, dạng vật lý, ngưỡng số...)
        ketQua.push({
          id: r.id,
          nut: r.nut,
          dich: [],
          loaiCau: 'DU_KIEN',
          cachLay: 'CHU_LUAT',
          canCu,
          nguoiSoat: null,
        });
      }
      continue;
    }

    // Trường hợp 2: Điều kiện phủ định / loại trừ (phu === true) trên vế 0
    // 2a. Loại trừ anh em trong cùng nhóm qua nguong trỏ nút anh em (nếu có)
    if (r.nguong && typeof r.nguong === 'string') {
      const mNg = /^hs:(bieu:\d{4,8}(?::td\d+)*):/.exec(r.nguong);
      if (mNg && mNg[1] !== r.nut && khoNut.tatCa.has(mNg[1]) && chaTheoNut.get(mNg[1]) === chaTheoNut.get(r.nut)) {
        ketQua.push({
          id: r.id,
          nut: r.nut,
          dich: [mNg[1]],
          loaiCau: 'THAM_CHIEU',
          cachLay: 'CHU_LUAT',
          canCu,
          nguoiSoat: null,
        });
        continue;
      }
    }

    // 2b. CHUONG_DICH: nguon trùng canCu.idCau của loại trừ cấp chương (chuong.json)
    const fromCh = chMap.has(r.nguon) ? filterValid([...chMap.get(r.nguon)]) : [];
    const fromTrich = filterValid(tachDichTuChuLuat(r.trich, r.nguon, khoNut));
    if (fromCh.length > 0) {
      // Gộp thêm đích cụ thể ngay trong trich nếu cùng câu (giữ CHUONG_DICH là nguồn chính)
      const merged = filterValid([...fromCh, ...fromTrich]);
      ketQua.push({
        id: r.id,
        nut: r.nut,
        dich: merged,
        loaiCau: 'THAM_CHIEU',
        cachLay: 'CHUONG_DICH',
        canCu,
        nguoiSoat: null,
      });
      continue;
    }

    // 2c. CHU_LUAT trực tiếp từ trich (chữ luật nguyên văn)
    if (fromTrich.length > 0) {
      ketQua.push({
        id: r.id,
        nut: r.nut,
        dich: fromTrich,
        loaiCau: 'THAM_CHIEU',
        cachLay: 'CHU_LUAT',
        canCu,
        nguoiSoat: null,
      });
      continue;
    }

    // 2d. CHU_LUAT từ idCau của chính câu nguồn (khi câu nguồn là tiêu đề/chú giải của nhóm đích khác, vd bieu:9616#1, nhom:3919:ct:1#2)
    const nutTuNguon = suyNutTuIdCauKhacNhom(r.nguon, r.nut, khoNut);
    if (nutTuNguon && nutTuNguon.slice(5, 9) !== r.nut.slice(5, 9)) {
      ketQua.push({
        id: r.id,
        nut: r.nut,
        dich: [nutTuNguon],
        loaiCau: 'THAM_CHIEU',
        cachLay: 'CHU_LUAT',
        canCu,
        nguoiSoat: null,
      });
      continue;
    }

    // 2e. CHU_LUAT từ các câu luật nguyên văn trong moNguon (ví dụ trich chỉ là dòng tiêu đề "2. Chương này không bao gồm:" và moNguon chứa chuong:39:cg:2:e#1, 2:l#1)
    const moArr = Array.isArray(r.moNguon) ? r.moNguon : (r.moNguon ? [r.moNguon] : []);
    const fromMoCh = [];
    const fromMoText = [];
    for (const mid of moArr) {
      if (chMap.has(mid)) fromMoCh.push(...chMap.get(mid));
      const fullSrc = L.chuCau(mid);
      if (fullSrc) fromMoText.push(...tachDichTuChuLuat(fullSrc, mid, khoNut));
      const nMo = suyNutTuIdCauKhacNhom(mid, r.nut, khoNut);
      if (nMo && nMo.slice(5, 9) !== r.nut.slice(5, 9)) fromMoText.push(nMo);
    }
    const mergedMo = filterValid([...fromMoCh, ...fromMoText]);
    if (mergedMo.length > 0 && (RE_CAU_MO_DAU_LOAI_TRU.test(gon(r.trich)) || RE_LOAI_TRU_CHUYEN_HUONG.test(r.trich || '') || moArr.some((m) => chMap.has(m)))) {
      ketQua.push({
        id: r.id,
        nut: r.nut,
        dich: mergedMo,
        loaiCau: 'THAM_CHIEU',
        cachLay: fromMoCh.length > 0 ? 'CHUONG_DICH' : 'CHU_LUAT',
        canCu,
        nguoiSoat: null,
      });
      continue;
    }

    // 2f. Loại trừ anh em cùng cấp của nút mang chữ "khác" (có GIAI_CHONG TRU trỏ đích anh em)
    const isNutKhac = /^bieu:\d{5,8}/.test(r.nut) && /\bkhác\b/iu.test(r.trich || '');
    const anhEmBiTru = anhEmTruMap.has(r.nut) ? filterValid([...anhEmTruMap.get(r.nut)]) : [];
    if (isNutKhac && anhEmBiTru.length > 0) {
      ketQua.push({
        id: r.id,
        nut: r.nut,
        dich: anhEmBiTru,
        loaiCau: 'THAM_CHIEU',
        cachLay: 'CHU_LUAT',
        canCu,
        nguoiSoat: null,
      });
      continue;
    }

    // 2g. Còn lại: không trích được đích rõ ràng bằng máy -> đưa vào danh sách cần mô hình mạnh soát (SOAT_MO_HINH)
    canSoat.push({
      ch,
      lyDoCanSoat: 'PHU_TRUE_KHONG_CO_DICH_TU_DONG',
      id: r.id,
      nut: r.nut,
      phu: r.phu,
      truc: r.truc || null,
      nguon: r.nguon,
      moNguon: moArr,
      trich: r.trich,
      cauGocDayDu: L.chuCau(r.nguon) || null,
      moNguonDich: mergedMo,
      anhEmBiTru,
      tap: r.tap || [],
    });
    // Tạm đặt DU_KIEN nếu chưa có file banSoat
    ketQua.push({
      id: r.id,
      nut: r.nut,
      dich: [],
      loaiCau: 'DU_KIEN',
      cachLay: 'CHU_LUAT',
      canCu,
      nguoiSoat: null,
    });
  }

  return { ketQua, canSoat };
}

/** Nhãn từ nguyên văn dòng biểu: bỏ gạch đầu dòng và dấu ":" cuối; dài quá MAX_DO_DAI_NHAN thì cắt ở ranh giới mệnh đề. */
export function nhanTuChuDongBieu(ten, maxLen = MAX_DO_DAI_NHAN) {
  const sach = gon(ten).replace(/^(?:[-–—]\s*)+/, '').replace(/:\s*$/, '').trim();
  return sach.length <= maxLen ? sach : catMenhDeDau(sach, maxLen);
}

/** Tạo nhãn lựa chọn gọn (<= 160 ký tự) giữ tên nhóm đích cắt CHỈ ở dấu ",", ";", ":" + số nhóm trong ngoặc. */
export function lamGiauNhanTuBieu(tapStr, nutCha, chiMuc, maxLen = MAX_DO_DAI_NHAN) {
  const goc = gon(tapStr);
  if (!goc) return '';
  const { khoNut, tenTheoNut } = chiMuc;
  const laMoTaLoaiTruAnhEm = /(?:\bkhác\s+ngoài\b|\bngoài\s+\d+\s+(?:nhánh|phân\s+nhóm)\b|\bđứng\s+trên\b)/iu.test(goc);
  const dichs = laMoTaLoaiTruAnhEm ? [] : [...new Set(tachDichTuChuLuat(goc, nutCha, khoNut))];

  // Không có mã đích ngoại nhóm -> giữ nguyên văn ngắn gọn <= maxLen (chỉ cắt ở ",", ";", ":")
  if (!dichs.length) {
    if (goc.length <= maxLen) return goc;
    const ngan = catMenhDeDau(goc, maxLen);
    return ngan.length <= maxLen ? ngan : catGonKhongHoNgoac(goc, maxLen);
  }

  /** Lấy đoạn tên ngắn hợp lệ nhất cho 1 nút (chỉ cắt tại ",", ";", ":"). */
  const layTenHopLe = (d, budget) => {
    const tenGoc = tenTheoNut.get(d) || (d.startsWith('bieu:') && d.length > 9 ? tenTheoNut.get(d.slice(0, 9)) : '') || '';
    if (!tenGoc) return '';
    return catMenhDeDau(tenGoc, budget);
  };

  /**
   * Ghép danh sách mục "<tên hợp lệ> (<mã>)" sao cho tổng <= maxLen mà KHÔNG BAO GIỜ cắt giữa mệnh đề:
   * nếu ghép đủ tên bị vượt quá maxLen thì rút bớt tên của mục dài nhất xuống chỉ còn "(<mã>)".
   */
  const ghepMucKhongDutMenhDe = (prefix, items) => {
    const cur = items.map((it) => ({ ...it }));
    const render = () => `${prefix}${cur.map((it) => (it.ten ? `${it.ten} (${it.ma})` : `(${it.ma})`)).join('; ')}`;
    if (render().length <= maxLen) return render();
    // Lần lượt rút tên của mục dài nhất về chỉ "(<mã>)" cho đến khi <= maxLen
    while (render().length > maxLen) {
      let maxIdx = -1;
      let maxT = 0;
      for (let i = 0; i < cur.length; i += 1) {
        if (cur[i].ten && cur[i].ten.length > maxT) {
          maxT = cur[i].ten.length;
          maxIdx = i;
        }
      }
      if (maxIdx < 0) break;
      cur[maxIdx].ten = '';
    }
    const out = render();
    return out.length <= maxLen ? out : null;
  };

  // Tạo danh sách mục "<tên cắt đúng dấu câu> (<mã>)" theo ngân sách ký tự
  const buildTargetItems = (budgetPerItem) => dichs.map((d) => ({
    ten: layTenHopLe(d, budgetPerItem),
    ma: dinhDangMaNut(d),
  }));

  // Nhóm các mã 6–8 số cùng nhóm 4 số để tránh lặp tiêu đề dài (vd 8466.10.10 có 7 mã 8 số thuộc 84.56/84.60/84.65)
  const buildGroupedItems = (budgetPerGroup) => {
    const byH4 = new Map();
    for (const d of dichs) {
      const h4 = d.startsWith('bieu:') && d.length >= 9 ? d.slice(0, 9) : d;
      if (!byH4.has(h4)) byH4.set(h4, []);
      byH4.get(h4).push(dinhDangMaNut(d));
    }
    const items = [];
    for (const [h4, codes] of byH4.entries()) {
      items.push({
        ten: catMenhDeDau(tenTheoNut.get(h4) || '', budgetPerGroup),
        ma: codes.join(', '),
      });
    }
    return items;
  };

  // Nếu bản thân tapStr là chuỗi liệt kê mã / "dùng cho hàng hóa thuộc nhóm ..." / "dùng cho xe của Chương 87" / "nhóm X (...); nhóm Y (...)"
  const laChuoiLietKeMa = /^(?:(?:chỉ |chủ yếu )?(?:dùng |sử dụng |thích hợp )?cho (?:hàng hóa |xe |các )?(?:thuộc |của )?)?(?:các )?(?:nhóm|phân nhóm|chương|phần|\d{2,4}\.\d{2})/iu.test(goc);
  const coTienToDungCho = /^(?:chỉ |chủ yếu )?(?:dùng |sử dụng )?cho\b/iu.test(goc);

  if (laChuoiLietKeMa) {
    const prefix = coTienToDungCho && dichs.length <= 2 ? 'Dùng cho ' : '';
    for (const b of [80, 60, 42, 28]) {
      const items = buildTargetItems(b);
      const raw = `${prefix}${items.map((it) => (it.ten ? `${it.ten} (${it.ma})` : `(${it.ma})`)).join('; ')}`;
      if (raw.length <= maxLen) return raw;
    }
    // Không nhét đủ mọi tên ngắn -> gom theo nhóm 4 số nếu có nhiều mã con cùng nhóm
    const grouped = ghepMucKhongDutMenhDe(prefix, buildGroupedItems(48));
    if (grouped) return grouped;
    const trimmed = ghepMucKhongDutMenhDe(prefix, buildTargetItems(42));
    if (trimmed) return trimmed;
    // Rất nhiều mã đích (vd 11 mã 8 số): giữ tên mệnh đề đầu của nhóm đầu (cắt ở dấu câu) + toàn bộ mã đích trong ngoặc
    const allCodes = dichs.map(dinhDangMaNut).join(', ');
    const firstH4 = dichs[0].startsWith('bieu:') ? dichs[0].slice(0, 9) : dichs[0];
    const firstName = catMenhDeDau(tenTheoNut.get(firstH4) || '', 48);
    const compact = firstName && `${prefix}${firstName} (${allCodes})`.length <= maxLen
      ? `${prefix}${firstName} (${allCodes})`
      : `${prefix}(${allCodes})`;
    return compact.length <= maxLen ? compact : catTheoTu(compact, maxLen);
  }

  // Trường hợp tapStr có mô tả hàng cụ thể đi kèm mã tham chiếu (vd "ăng-ten, bộ phản xạ... (85.17, 85.25–85.28)")
  const moTaChinh = goc.length <= maxLen ? goc : catMenhDeDau(goc, maxLen);
  const moTaGom = catMenhDeDau(goc, 72);
  const maKeoTheo = dichs.map(dinhDangMaNut);
  const dichChuaCoTrongMoTa = dichs.filter((d, idx) => !moTaGom.includes(maKeoTheo[idx]));

  if (!dichChuaCoTrongMoTa.length) {
    // Mọi mã đã có sẵn trong moTaGom -> chỉ bổ sung tên nhóm cắt đúng dấu câu nếu vừa maxLen
    const tenKem = dichs.slice(0, 2)
      .map((d) => {
        const t = layTenHopLe(d, 40);
        return t ? `${t} (${dinhDangMaNut(d)})` : `(${dinhDangMaNut(d)})`;
      })
      .join('; ');
    const cand = `${moTaGom} — ${tenKem}`;
    if (cand.length <= maxLen) return cand;
    return moTaChinh.length <= maxLen ? moTaChinh : catTheoTu(moTaChinh, maxLen);
  }

  for (const b of [48, 32, 24]) {
    const tail = dichs.map((d) => {
      const t = layTenHopLe(d, b);
      const ma = dinhDangMaNut(d);
      return t ? `${t} (${ma})` : `(${ma})`;
    }).join('; ');
    const cand = `${moTaGom}: ${tail}`;
    if (cand.length <= maxLen) return cand;
  }
  const tailCodes = `${moTaGom} (${maKeoTheo.join(', ')})`;
  if (tailCodes.length <= maxLen) return tailCodes;
  return moTaChinh.length <= maxLen ? moTaChinh : catTheoTu(moTaChinh, maxLen);
}

/** Dựng các bản ghi cau-khach.jsonl cho 1 chương: mỗi dòng một (nút cha, trục). */
export function dungCauKhachChuong(ch, {
  luatDir = LUAT_GOC_MAC_DINH,
  docMotLanDir = DOC_MOT_LAN_MAC_DINH,
  chiMuc = null,
} = {}) {
  const cm = chiMuc || napChiMucLuat(luatDir);
  const { tenTheoNut, L } = cm;
  const chDir = path.join(docMotLanDir, ch);

  const baeRaw = fs.readFileSync(path.join(chDir, 'bang-anh-em.jsonl'), 'utf8')
    .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
  const dkRaw = fs.readFileSync(path.join(chDir, 'dieu-kien.jsonl'), 'utf8')
    .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));

  const dkById = new Map();
  for (const r of dkRaw) {
    if (r.loai === 'DIEU_KIEN' && r.id) dkById.set(r.id, r);
  }

  const ketQua = [];

  for (const b of baeRaw) {
    const nutCha = b.cha;
    if (!nutCha || !Array.isArray(b.anhEm) || b.anhEm.length < 2) continue;

    // Thu thập các trục GIA_TRI dương (phu === false) theo từng anh em trực tiếp
    const trucMap = new Map(); // truc -> { byNut: Map<nut, { taps: Set, canCu: Map<nguon, trich> }> }
    const loaiKhacAnhEm = [];

    for (const ae of b.anhEm) {
      if (ae.laLoaiKhac) {
        loaiKhacAnhEm.push(ae);
        continue;
      }
      const dks = (ae.dieuKienIds || []).map((id) => dkById.get(id)).filter(Boolean);
      for (const dk of dks) {
        if (dk.phu || dk.kieu !== 'GIA_TRI' || !dk.truc || !Array.isArray(dk.tap) || !dk.tap.length) continue;
        if (!trucMap.has(dk.truc)) trucMap.set(dk.truc, new Map());
        const byNut = trucMap.get(dk.truc);
        if (!byNut.has(ae.nut)) byNut.set(ae.nut, { taps: new Set(), canCu: new Map() });
        const slot = byNut.get(ae.nut);
        for (const t of dk.tap) slot.taps.add(gon(t));
        if (dk.nguon && dk.trich) slot.canCu.set(dk.nguon, dk.trich);
      }
    }

    const tenChaRaw = catMenhDeDau(tenTheoNut.get(nutCha) || '', 72);
    const tenCha = tenChaRaw && !/^loại\s+khác$/iu.test(tenChaRaw) ? tenChaRaw : '';

    for (const [truc, byNut] of trucMap.entries()) {
      // Cần ít nhất 2 lựa chọn (hoặc >= 2 anh em có tên, hoặc >= 1 anh em có tên + >= 1 dòng Loại khác)
      const tongLuaChon = byNut.size + loaiKhacAnhEm.length;
      if (tongLuaChon < 2) continue;

      const luaChon = [];
      const canCuMap = new Map();

      for (const ae of b.anhEm) {
        if (ae.laLoaiKhac) {
          luaChon.push({
            nut: ae.nut,
            nhan: 'không thuộc các loại trên',
          });
          const idCauLk = `${ae.nut}#1`;
          const srcLk = L.chuCau(idCauLk);
          if (srcLk) canCuMap.set(idCauLk, srcLk);
          continue;
        }
        const slot = byNut.get(ae.nut);
        if (!slot) continue;
        const tapJoined = [...slot.taps].join('; ');
        // tap dạng mã (chương đọc theo khuôn cũ) không được làm nhãn cho khách: lấy nguyên văn dòng biểu của nút lựa chọn.
        const nhan = RE_SNAKE_CODE.test(tapJoined)
          ? nhanTuChuDongBieu(tenTheoNut.get(ae.nut) || '')
          : lamGiauNhanTuBieu(tapJoined, nutCha, cm);
        luaChon.push({
          nut: ae.nut,
          nhan,
        });
        for (const [ng, tr] of slot.canCu.entries()) {
          if (!canCuMap.has(ng)) canCuMap.set(ng, tr);
        }
      }

      const canCu = [...canCuMap.entries()].map(([nguon, trich]) => ({ nguon, trich }));
      // Câu khách tự nhiên theo chữ biểu nút cha — TUYỆT ĐỐI không đem tên trục nội bộ vào câu hỏi
      const cau = tenCha
        ? `Với "${tenCha}", hàng hóa thuộc trường hợp nào dưới đây?`
        : 'Hàng hóa thuộc trường hợp nào dưới đây?';

      ketQua.push({
        nut: nutCha,
        truc,
        cau,
        luaChon,
        canCu,
      });
    }
  }

  return ketQua;
}

const RE_VE_NHUONG_BO = /(?:đã\s+hoặc\s+chưa(?:\s+\S+){0,2}|có\s+hoặc\s+không(?:\s+\S+){0,2}|dùng\s+điện\s+hoặc\s+không\s+dùng\s+điện|được\s+hoặc\s+không\s+được(?:\s+\S+){0,2}|hoặc\s+không\s+dùng\s+điện)/giu;
const boVeNhuongBo = (s) => gon(s).replace(RE_VE_NHUONG_BO, ' ');

const RE_PHU_TRONG_LUAT = /(?:không\s+bao\s+gồm|bị\s+loại\s+trừ|loại\s+trừ\s+khỏi|loại\s+trừ|ngoại\s+trừ|không\s+áp\s+dụng|không\s+thuộc|không\s+cần|không\s+có|không\s+phải|chưa\s+(?:cắt|gia\s+công|lưu\s+hóa|lắp)|(?:^|[\s(,:;])trừ\s+(?:loại|các|những|thiết\s+bị|hình|dạng|phương\s+tiện|máy|vật|sản\s+phẩm|bộ\s+phận))/iu;
const RE_PHU_TRICH_PHAN_TU = /(?:^|[\s(,:;])(?:trừ\s+(?:loại|các|những|thiết\s+bị|hình|dạng|phương\s+tiện|máy|vật|sản\s+phẩm|bộ\s+phận)|không\s+(?:bao\s+gồm|có|phải|thuộc|áp\s+dụng|cần|hoạt\s+động|chứa|gắn|kết\s+hợp|dùng|sử\s+dụng)|bị\s+loại\s+trừ|loại\s+trừ\s+khỏi|ngoại\s+trừ)/iu;
const RE_DAU_PHU_TRONG_CAU = /(?:(?:^|[\s(,:;])không\s+(?:phải|có|thuộc|bao\s+gồm|kết\s+hợp|đi\s+kèm|bị|được|quá|vượt|trên|dưới|hoạt\s+động|sử\s+dụng|chứa|lớn|nhỏ|gia\s+công|cắt|lắp|cần|còn|đủ|áp\s+dụng|phù\s+hợp)|(?:^|[\s(,:;])chưa\s+(?:cắt|gia\s+công|lưu\s+hóa|lắp|kết|chạy)|\(\s*trừ\s+|ngoại\s+trừ|trừ\s+khi|vượt\s+quá\s+mức|để\s+riêng|trở\s+xuống|≤)/iu;
const RE_CAU_CO_LOAI_TRU_MO_HO = /(?:^|[\s(,:;])có\s+loại\s+trừ(?=\s|$|[.,;:?!)])/iu;
const RE_LUAT_LOAI_TRU_RO = /(?:nhóm\s+này\s+không\s+bao\s+gồm|chương\s+này\s+không\s+bao\s+gồm|bị\s+loại\s+trừ\s+khỏi|không\s+áp\s+dụng\s+cho)/iu;
const RE_CAU_HOI_GIU_PHU = /(?:(?:^|[\s(,:;])KHÔNG(?=\s|$|[.,;:?!)])|không\s+vượt\s+quá|phải\s*≤)/u;
const RE_CAU_HOI_LOAI_VI_PHAM = /(?:vượt\s+quá\s+mức|để\s+riêng|nếu\s*≤|trở\s+xuống|không\s+đủ|không\s+phù\s+hợp|không\s+còn)/iu;

/** Xác định một điều kiện ghép (soDuKien >= 2) có thuộc diện bắt buộc kiểm chiều câu hỏi (phu=true hoặc có chữ phủ định/loại trừ) không. */
export function canKiemChieuCauHoi(dk, canCuTrich = '') {
  if (!dk) return false;
  const trich = boVeNhuongBo(canCuTrich || dk.trich || '');
  const cauHoi = boVeNhuongBo(dk.cauHoi || '');
  return Boolean(dk.phu) || RE_PHU_TRONG_LUAT.test(trich) || RE_CAU_HOI_GIU_PHU.test(cauHoi);
}

/**
 * Kiểm máy chiều câu hỏi nguyên tử (#2535):
 * Bắt lỗi đảo chiều (polarity inversion) khi soạn phanTu[].cau cho điều kiện có phu=true hoặc chữ phủ định/loại trừ trong luật.
 * Quy ước động cơ đi bảng (di-bang.mjs): tất cả phanTu đều CO => điều kiện = CO; sau đó phu=false thì GIỮ nút, phu=true thì LOẠI nút.
 */
export function kiemChieuCauHoiNguyenTu(r, dk) {
  const loi = [];
  if (!r || !dk || !Array.isArray(r.phanTu) || r.phanTu.length < 2) return loi;
  const canCuG = boVeNhuongBo(r.canCu?.trich || dk.trich || '');
  const dkCauHoi = boVeNhuongBo(dk.cauHoi || '');

  // P1: Cấm lối hỏi mơ hồ "có loại trừ ... không?" (dễ bị hiểu ngược chiều; phải hỏi "có không phải là / có phải không thuộc ... không?")
  for (let k = 0; k < r.phanTu.length; k += 1) {
    const pt = r.phanTu[k];
    if (pt && typeof pt.cau === 'string' && RE_CAU_CO_LOAI_TRU_MO_HO.test(pt.cau)) {
      loi.push(`pt#${k}: câu hỏi dùng cụm mơ hồ chiều "có loại trừ ... không?" — phải đổi rõ sang "có không phải là / có phải không thuộc ... không?"`);
    }
  }

  // P2: phu=false (all CO => GIỮ nút) nhưng câu luật là mệnh đề loại trừ hoặc dk.cauHoi yêu cầu xác nhận KHÔNG / ≤
  if (!dk.phu) {
    const laLuatLoaiTru = RE_LUAT_LOAI_TRU_RO.test(canCuG);
    const dkYeuCauPhu = RE_CAU_HOI_GIU_PHU.test(dkCauHoi);
    if (laLuatLoaiTru || dkYeuCauPhu) {
      const coPhanTuPhu = r.phanTu.some((pt) => pt && RE_DAU_PHU_TRONG_CAU.test(boVeNhuongBo(pt.cau || '')));
      if (!coPhanTuPhu) {
        loi.push('đảo chiều câu hỏi (phu=false với luật loại trừ / dk.cauHoi phủ định): ít nhất 1 phanTu.cau phải giữ chiều phủ định/xác nhận KHÔNG để all(CO) = GIỮ nút');
      }
    }

    // P3: Với phu=false, nếu chính pt.trich chứa mệnh đề loại trừ/phủ định trực tiếp ("trừ ...", "không có...", "bị loại trừ...")
    // thì bản thân pt.cau phải bảo toàn dấu phủ định (không hỏi khẳng định ngược chiều).
    for (let k = 0; k < r.phanTu.length; k += 1) {
      const pt = r.phanTu[k];
      if (!pt || typeof pt.trich !== 'string' || typeof pt.cau !== 'string') continue;
      if (RE_PHU_TRICH_PHAN_TU.test(boVeNhuongBo(pt.trich)) && !RE_DAU_PHU_TRONG_CAU.test(boVeNhuongBo(pt.cau))) {
        loi.push(`pt#${k}: đảo chiều trên phần tử có chữ phủ định/loại trừ trong trich ("${gon(pt.trich).slice(0, 60)}") nhưng phanTu.cau không giữ chiều phủ định`);
      }
    }
  } else {
    // P4: phu=true (all CO => LOẠI nút): nếu dk.cauHoi hỏi chiều vi phạm (vượt quá, để riêng, ≤, không phù hợp...)
    // trong khi canCu.trich viết theo chiều điều kiện dương ("với số lượng thích hợp", "trên 5 mm... thuộc nhóm này")
    // thì ít nhất 1 phanTu.cau phải hỏi theo chiều vi phạm/loại trừ (tránh chép nguyên chiều dương của canCu gây đảo chiều).
    const canCuLaDieuKienDuong = !RE_LUAT_LOAI_TRU_RO.test(canCuG) && /(?:được\s+phân\s+loại\s+(?:cùng\s+nhóm|như)|với\s+điều\s+kiện\s+là|trên\s+\d)/iu.test(canCuG);
    if (canCuLaDieuKienDuong && RE_CAU_HOI_LOAI_VI_PHAM.test(dkCauHoi)) {
      const coPhanTuViPham = r.phanTu.some((pt) => pt && RE_DAU_PHU_TRONG_CAU.test(boVeNhuongBo(pt.cau || '')));
      if (!coPhanTuViPham) {
        loi.push('đảo chiều câu hỏi (phu=true với canCu nêu điều kiện dương nhưng dk.cauHoi hỏi chiều vi phạm để loại): ít nhất 1 phanTu.cau phải hỏi chiều vi phạm/loại trừ để all(CO) = LOẠI nút');
      }
    }
  }

  return loi;
}

/** Kiểm tất định lớp nguyên tử hoá điều kiện DU_KIEN (M-84b: data/ho-so-ma/lop-di-bang/<ch>/nguyen-tu.jsonl). */
export function kiemNguyenTuChuong(ch, {
  luatDir = LUAT_GOC_MAC_DINH,
  docMotLanDir = DOC_MOT_LAN_MAC_DINH,
  lopDiBangDir = LOP_DI_BANG_MAC_DINH,
  chiMuc = null,
} = {}) {
  const cm = chiMuc || napChiMucLuat(luatDir);
  const { khoNut, L } = cm;
  const chDir = path.join(lopDiBangDir, ch);
  const dmlDir = path.join(docMotLanDir, ch);
  const ntPath = path.join(chDir, 'nguyen-tu.jsonl');
  const dichPath = path.join(chDir, 'dich.jsonl');
  const loi = [];
  const thongKe = { coNguyenTu: false, ntTong: 0, ntGhep: 0, ntPhanTu: 0 };

  if (!fs.existsSync(ntPath)) return { ok: true, loi, thongKe };
  thongKe.coNguyenTu = true;

  // Tập điều kiện DU_KIEN bắt buộc phủ 1-1:
  // (a) DIEU_KIEN ve === 0 có dich.jsonl loaiCau === 'DU_KIEN'
  // (b) DIEU_KIEN ve >= 1 trong doc-mot-lan/<ch>/dieu-kien.jsonl
  const ve0DuKienIds = new Set();
  if (fs.existsSync(dichPath)) {
    for (const line of fs.readFileSync(dichPath, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const d = JSON.parse(line);
        if (d.loaiCau === 'DU_KIEN' && d.id) ve0DuKienIds.add(d.id);
      } catch { /* đã bắt ở kiemLopDiBang */ }
    }
  }

  const dkCanPhu = new Map();
  for (const line of fs.readFileSync(path.join(dmlDir, 'dieu-kien.jsonl'), 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    if (r.loai !== 'DIEU_KIEN' || !r.id) continue;
    if (r.ve >= 1 || (r.ve === 0 && ve0DuKienIds.has(r.id))) {
      dkCanPhu.set(r.id, r);
    }
  }

  const rows = fs.readFileSync(ntPath, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l, i) => {
    try { return JSON.parse(l); } catch { loi.push(`Ch.${ch} nguyen-tu.jsonl:${i + 1}: JSON hỏng`); return null; }
  }).filter(Boolean);

  const seenIds = new Set();
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    const tag = `Ch.${ch} nguyen-tu.jsonl:${i + 1} (${r.id || '?'})`;
    if (!r.id || typeof r.id !== 'string') {
      loi.push(`${tag}: thiếu id`);
      continue;
    }
    if (seenIds.has(r.id)) loi.push(`${tag}: trùng id`);
    seenIds.add(r.id);

    const dk = dkCanPhu.get(r.id);
    if (!dk) {
      loi.push(`${tag}: id không thuộc tập điều kiện DU_KIEN của Ch.${ch}`);
      continue;
    }
    if (r.nut !== dk.nut || !khoNut.tatCa.has(r.nut)) {
      loi.push(`${tag}: nut "${r.nut}" lệch với điều kiện gốc "${dk.nut}"`);
    }
    if (r.ve !== dk.ve) {
      loi.push(`${tag}: ve=${r.ve} lệch với điều kiện gốc ve=${dk.ve}`);
    }
    if (!r.nguoiDoc || typeof r.nguoiDoc !== 'string') {
      loi.push(`${tag}: thiếu nguoiDoc`);
    } else if (RE_MO_HINH_CAM.test(r.nguoiDoc)) {
      loi.push(`${tag}: CẤM dùng ${r.nguoiDoc} làm nguoiDoc`);
    }
    if (r.nguoiSoat !== null && r.nguoiSoat !== undefined) {
      if (typeof r.nguoiSoat !== 'string' || !r.nguoiSoat.trim()) {
        loi.push(`${tag}: nguoiSoat phải là chuỗi không rỗng hoặc null`);
      } else if (RE_MO_HINH_CAM.test(r.nguoiSoat)) {
        loi.push(`${tag}: CẤM dùng ${r.nguoiSoat} làm nguoiSoat`);
      }
    }

    let canCuG = '';
    let srcG = '';
    if (!r.canCu || typeof r.canCu.nguon !== 'string' || typeof r.canCu.trich !== 'string') {
      loi.push(`${tag}: thiếu canCu.{nguon,trich}`);
    } else {
      if (/^(?:tb|wco):/.test(r.canCu.nguon)) loi.push(`${tag}: nguồn cấm ${r.canCu.nguon}`);
      if (r.canCu.nguon !== dk.nguon) loi.push(`${tag}: canCu.nguon "${r.canCu.nguon}" lệch với gốc "${dk.nguon}"`);
      canCuG = gon(r.canCu.trich);
      if (canCuG !== gon(dk.trich)) loi.push(`${tag}: canCu.trich lệch với trich gốc của điều kiện`);
      const src = L.chuCau(r.canCu.nguon);
      if (!src) loi.push(`${tag}: không tìm thấy câu nguồn "${r.canCu.nguon}"`);
      else {
        srcG = gon(src);
        if (!srcG.includes(canCuG)) loi.push(`${tag}: canCu.trich không phải chuỗi con nguyên văn của "${r.canCu.nguon}"`);
      }
    }

    if (!Number.isInteger(r.soDuKien) || r.soDuKien < 1) {
      loi.push(`${tag}: soDuKien phải là số nguyên >= 1`);
      continue;
    }

    thongKe.ntTong += 1;
    if (r.soDuKien === 1) {
      if (Array.isArray(r.phanTu) && r.phanTu.length > 0) {
        loi.push(`${tag}: soDuKien=1 không được mang phanTu không rỗng`);
      }
      continue;
    }

    thongKe.ntGhep += 1;
    if (!Array.isArray(r.phanTu) || r.phanTu.length < 2) {
      loi.push(`${tag}: soDuKien=${r.soDuKien} bắt buộc có phanTu.length >= 2`);
      continue;
    }
    if (r.phanTu.length !== r.soDuKien) {
      loi.push(`${tag}: soDuKien=${r.soDuKien} không khớp phanTu.length=${r.phanTu.length}`);
    }

    const seenTrich = new Set();
    for (let k = 0; k < r.phanTu.length; k += 1) {
      const pt = r.phanTu[k];
      thongKe.ntPhanTu += 1;
      if (!pt || typeof pt !== 'object') {
        loi.push(`${tag}#pt${k}: phần tử không hợp lệ`);
        continue;
      }
      for (const errCau of kiemCauKhachSach(pt.cau)) {
        loi.push(`${tag}#pt${k}: ${errCau}`);
      }
      const trG = gon(pt.trich || '');
      if (!trG || trG.length < 2) {
        loi.push(`${tag}#pt${k}: phanTu.trich rỗng`);
      } else {
        if (canCuG && !canCuG.includes(trG)) {
          loi.push(`${tag}#pt${k}: phanTu.trich không nằm trong canCu.trich của điều kiện`);
        }
        if (srcG && !srcG.includes(trG)) {
          loi.push(`${tag}#pt${k}: phanTu.trich không nằm trong câu luật gốc "${r.canCu?.nguon}"`);
        }
        if (seenTrich.has(trG)) {
          loi.push(`${tag}#pt${k}: phanTu.trich trùng lặp "${trG}"`);
        }
        seenTrich.add(trG);
      }
    }

    // Kiểm máy chiều câu hỏi cho điều kiện có phu=true hoặc chữ phủ định/loại trừ (#2535)
    for (const errChieu of kiemChieuCauHoiNguyenTu(r, dk)) {
      loi.push(`${tag}: ${errChieu}`);
    }
  }

  for (const id of dkCanPhu.keys()) {
    if (!seenIds.has(id)) loi.push(`Ch.${ch} nguyen-tu.jsonl: thiếu điều kiện DU_KIEN "${id}"`);
  }

  return { ok: loi.length === 0, loi, thongKe };
}

/** Kiểm tất định lớp dẫn đường đi bảng cho 1 hoặc nhiều chương. */
export function kiemLopDiBang(chuongs, {
  luatDir = LUAT_GOC_MAC_DINH,
  docMotLanDir = DOC_MOT_LAN_MAC_DINH,
  lopDiBangDir = LOP_DI_BANG_MAC_DINH,
  chiMuc = null,
} = {}) {
  const cm = chiMuc || napChiMucLuat(luatDir);
  const { khoNut, L } = cm;
  const loi = [];
  const thongKe = {};

  for (const ch of chuongs) {
    const chDir = path.join(lopDiBangDir, ch);
    const dmlDir = path.join(docMotLanDir, ch);
    const dichPath = path.join(chDir, 'dich.jsonl');
    const cauPath = path.join(chDir, 'cau-khach.jsonl');

    const tk = {
      chuong: ch,
      tongVe0: 0,
      CHUONG_DICH: 0,
      CHU_LUAT: 0,
      SOAT_MO_HINH: 0,
      DU_KIEN: 0,
      THAM_CHIEU: 0,
      soTruc: 0,
      soCauKhach: 0,
    };

    if (!fs.existsSync(dichPath)) {
      loi.push(`Ch.${ch}: thiếu tệp ${dichPath}`);
      thongKe[ch] = tk;
      continue;
    }
    if (!fs.existsSync(cauPath)) {
      loi.push(`Ch.${ch}: thiếu tệp ${cauPath}`);
      thongKe[ch] = tk;
      continue;
    }

    // Đối chiếu đủ 1-1 với mọi DIEU_KIEN ve===0 trong doc-mot-lan/<ch>/dieu-kien.jsonl
    const dkVe0Ids = new Set(
      fs.readFileSync(path.join(dmlDir, 'dieu-kien.jsonl'), 'utf8')
        .split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l))
        .filter((r) => r.loai === 'DIEU_KIEN' && r.ve === 0)
        .map((r) => r.id)
    );

    const dichRows = fs.readFileSync(dichPath, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l, i) => {
      try { return JSON.parse(l); } catch { loi.push(`Ch.${ch} dich.jsonl:${i + 1}: JSON hỏng`); return null; }
    }).filter(Boolean);

    const seenIds = new Set();
    for (let i = 0; i < dichRows.length; i += 1) {
      const r = dichRows[i];
      const tag = `Ch.${ch} dich.jsonl:${i + 1} (${r.id || '?'})`;
      if (!r.id || typeof r.id !== 'string') loi.push(`${tag}: thiếu id`);
      else if (seenIds.has(r.id)) loi.push(`${tag}: trùng id`);
      else seenIds.add(r.id);

      if (!r.nut || !khoNut.tatCa.has(r.nut)) loi.push(`${tag}: nut không có thật "${r.nut}"`);
      if (!Array.isArray(r.dich)) loi.push(`${tag}: dich phải là mảng`);
      else {
        for (const d of r.dich) {
          if (!RE_NUT_DICH.test(d) || !khoNut.tatCa.has(d)) loi.push(`${tag}: dich không có thật "${d}"`);
        }
      }
      if (!LOAI_CAU_HOP_LE.includes(r.loaiCau)) loi.push(`${tag}: loaiCau lạ "${r.loaiCau}"`);
      if (!CACH_LAY_HOP_LE.includes(r.cachLay)) loi.push(`${tag}: cachLay lạ "${r.cachLay}"`);
      if (r.loaiCau === 'THAM_CHIEU' && (!Array.isArray(r.dich) || r.dich.length === 0)) {
        loi.push(`${tag}: THAM_CHIEU bắt buộc có ít nhất 1 nút dich`);
      }
      if (r.cachLay === 'SOAT_MO_HINH' && (!r.nguoiSoat || typeof r.nguoiSoat !== 'string')) {
        loi.push(`${tag}: SOAT_MO_HINH bắt buộc ghi nguoiSoat`);
      }
      if (r.nguoiSoat && /(?:gpt-oss|gemma)/i.test(r.nguoiSoat)) {
        loi.push(`${tag}: CẤM dùng ${r.nguoiSoat} làm nguoiSoat`);
      }
      if (!r.canCu || typeof r.canCu.nguon !== 'string' || typeof r.canCu.trich !== 'string') {
        loi.push(`${tag}: thiếu canCu.{nguon,trich}`);
      } else {
        if (/^(?:tb|wco):/.test(r.canCu.nguon)) loi.push(`${tag}: nguồn cấm ${r.canCu.nguon}`);
        const src = L.chuCau(r.canCu.nguon);
        if (!src) loi.push(`${tag}: không tìm thấy câu nguồn "${r.canCu.nguon}"`);
        else if (!gon(src).includes(gon(r.canCu.trich))) loi.push(`${tag}: trich không phải chuỗi con nguyên văn của "${r.canCu.nguon}"`);
      }

      tk.tongVe0 += 1;
      if (CACH_LAY_HOP_LE.includes(r.cachLay)) tk[r.cachLay] += 1;
      if (LOAI_CAU_HOP_LE.includes(r.loaiCau)) tk[r.loaiCau] += 1;
    }

    for (const id of dkVe0Ids) {
      if (!seenIds.has(id)) loi.push(`Ch.${ch} dich.jsonl: thiếu điều kiện ve=0 "${id}"`);
    }
    for (const id of seenIds) {
      if (!dkVe0Ids.has(id)) loi.push(`Ch.${ch} dich.jsonl: dư id không thuộc ve=0 "${id}"`);
    }

    // Kiểm cau-khach.jsonl
    const cauRows = fs.readFileSync(cauPath, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l, i) => {
      try { return JSON.parse(l); } catch { loi.push(`Ch.${ch} cau-khach.jsonl:${i + 1}: JSON hỏng`); return null; }
    }).filter(Boolean);

    const seenCap = new Set();
    const trucSet = new Set();
    for (let i = 0; i < cauRows.length; i += 1) {
      const r = cauRows[i];
      const tag = `Ch.${ch} cau-khach.jsonl:${i + 1} (${r.nut || '?'}/${r.truc || '?'})`;
      if (!r.nut || !khoNut.tatCa.has(r.nut)) loi.push(`${tag}: nut không có thật "${r.nut}"`);
      if (!r.truc || typeof r.truc !== 'string') loi.push(`${tag}: thiếu truc`);
      const capKey = `${r.nut}|${r.truc}`;
      if (seenCap.has(capKey)) loi.push(`${tag}: trùng cặp (nut, truc)`);
      seenCap.add(capKey);
      trucSet.add(r.truc);

      if (!r.cau || typeof r.cau !== 'string') loi.push(`${tag}: thiếu cau`);
      else {
        for (const errCau of kiemCauKhachSach(r.cau, r.truc)) {
          loi.push(`${tag}: ${errCau}`);
        }
      }
      if (!Array.isArray(r.luaChon) || r.luaChon.length < 2) loi.push(`${tag}: luaChon phải có >= 2 lựa chọn`);
      else {
        for (const lc of r.luaChon) {
          if (!lc.nut || !khoNut.tatCa.has(lc.nut)) loi.push(`${tag}: luaChon.nut không có thật "${lc.nut}"`);
          if (!lc.nhan || typeof lc.nhan !== 'string' || !lc.nhan.trim()) loi.push(`${tag}: luaChon.nhan rỗng`);
          else if (RE_SNAKE_CODE.test(lc.nhan)) loi.push(`${tag}: luaChon.nhan (${lc.nut}) chứa mã dạng snake_case "${lc.nhan}"`);
          else {
            if (lc.nhan.length > MAX_DO_DAI_NHAN) loi.push(`${tag}: luaChon.nhan (${lc.nut}) dài ${lc.nhan.length} > ${MAX_DO_DAI_NHAN} ký tự`);
            for (const errCat of kiemCatNhanHopLe(lc.nhan, cm)) {
              loi.push(`${tag}: luaChon (${lc.nut}): ${errCat}`);
            }
          }
        }
      }
      if (!Array.isArray(r.canCu) || !r.canCu.length) loi.push(`${tag}: thiếu canCu`);
      else {
        for (const cc of r.canCu) {
          if (/^(?:tb|wco):/.test(cc.nguon || '')) loi.push(`${tag}: nguồn cấm ${cc.nguon}`);
          const src = L.chuCau(cc.nguon);
          if (!src) loi.push(`${tag}: không tìm thấy câu nguồn "${cc.nguon}"`);
          else if (!gon(src).includes(gon(cc.trich))) loi.push(`${tag}: trich không nguyên văn của "${cc.nguon}"`);
        }
      }
    }

    tk.soTruc = trucSet.size;
    tk.soCauKhach = cauRows.length;

    // Kiểm lớp nguyên tử hoá điều kiện DU_KIEN (M-84b) nếu có nguyen-tu.jsonl
    const nt = kiemNguyenTuChuong(ch, { chiMuc: cm, docMotLanDir, lopDiBangDir });
    loi.push(...nt.loi);
    tk.coNguyenTu = nt.thongKe.coNguyenTu;
    tk.ntTong = nt.thongKe.ntTong;
    tk.ntGhep = nt.thongKe.ntGhep;
    tk.ntPhanTu = nt.thongKe.ntPhanTu;

    thongKe[ch] = tk;
  }

  return { ok: loi.length === 0, loi, thongKe };
}

function layDanhSachChuong(argStr, dir) {
  if (argStr) {
    return argStr.split(',').map((s) => s.trim().padStart(2, '0')).filter((s) => /^\d{2}$/.test(s));
  }
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d{2}$/.test(e.name))
    .map((e) => e.name)
    .sort();
}

function main() {
  const args = process.argv.slice(2);
  const idxCh = args.indexOf('--chuong');
  const chArg = idxCh >= 0 ? args[idxCh + 1] : null;
  const laKiem = args.includes('--kiem');
  const idxSoat = args.indexOf('--soat');
  const soatMacDinh = path.join(LOP_DI_BANG_MAC_DINH, 'soat-mo-hinh.json');
  const soatPath = idxSoat >= 0 ? path.resolve(args[idxSoat + 1]) : (fs.existsSync(soatMacDinh) ? soatMacDinh : null);
  const idxXuat = args.indexOf('--xuat-can-soat');
  const xuatCanSoatPath = idxXuat >= 0 ? path.resolve(args[idxXuat + 1]) : null;

  const chiMuc = napChiMucLuat(LUAT_GOC_MAC_DINH);

  if (laKiem) {
    const chuongs = layDanhSachChuong(chArg, LOP_DI_BANG_MAC_DINH);
    const r = kiemLopDiBang(chuongs, { chiMuc });
    console.log(`${r.ok ? 'PASS' : 'FAIL'} lop-di-bang (${chuongs.join(', ')}): ${r.loi.length} lỗi`);
    for (const ch of chuongs) {
      const tk = r.thongKe[ch];
      const ntInfo = tk.coNguyenTu ? ` | nguyenTu=${tk.ntTong} (ghep=${tk.ntGhep}, phanTu=${tk.ntPhanTu})` : '';
      console.log(`  Ch.${ch}: tong=${tk.tongVe0} | CHUONG_DICH=${tk.CHUONG_DICH} | CHU_LUAT=${tk.CHU_LUAT} | SOAT_MO_HINH=${tk.SOAT_MO_HINH} | DU_KIEN=${tk.DU_KIEN} | THAM_CHIEU=${tk.THAM_CHIEU} | soTruc=${tk.soTruc} | soCauKhach=${tk.soCauKhach}${ntInfo}`);
    }
    for (const e of r.loi.slice(0, 40)) console.log(`  ✗ ${e}`);
    process.exit(r.ok ? 0 : 1);
  }

  const chuongs = layDanhSachChuong(chArg, DOC_MOT_LAN_MAC_DINH);
  if (!chuongs.length) {
    console.error('Thiếu --chuong NN');
    process.exit(1);
  }
  const banSoat = soatPath && fs.existsSync(soatPath) ? JSON.parse(fs.readFileSync(soatPath, 'utf8')) : null;
  const tatCaCanSoat = [];

  for (const ch of chuongs) {
    const outDir = path.join(LOP_DI_BANG_MAC_DINH, ch);
    fs.mkdirSync(outDir, { recursive: true });

    const { ketQua: dichRows, canSoat } = dungDichChuong(ch, { chiMuc, banSoat });
    const cauRows = dungCauKhachChuong(ch, { chiMuc });

    fs.writeFileSync(path.join(outDir, 'dich.jsonl'), dichRows.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
    fs.writeFileSync(path.join(outDir, 'cau-khach.jsonl'), cauRows.map((x) => JSON.stringify(x)).join('\n') + '\n', 'utf8');
    tatCaCanSoat.push(...canSoat);
  }

  if (xuatCanSoatPath) {
    fs.mkdirSync(path.dirname(xuatCanSoatPath), { recursive: true });
    fs.writeFileSync(xuatCanSoatPath, JSON.stringify(tatCaCanSoat, null, 2), 'utf8');
    console.log(`Đã xuất ${tatCaCanSoat.length} mục cần mô hình soát tại ${xuatCanSoatPath}`);
  }

  const r = kiemLopDiBang(chuongs, { chiMuc });
  console.log(`${r.ok ? 'PASS' : 'FAIL'} dựng & kiểm lop-di-bang (${chuongs.join(', ')}): ${r.loi.length} lỗi | canSoat=${tatCaCanSoat.length}`);
  for (const ch of chuongs) {
    const tk = r.thongKe[ch];
    console.log(`  Ch.${ch}: tong=${tk.tongVe0} | CHUONG_DICH=${tk.CHUONG_DICH} | CHU_LUAT=${tk.CHU_LUAT} | SOAT_MO_HINH=${tk.SOAT_MO_HINH} | DU_KIEN=${tk.DU_KIEN} | THAM_CHIEU=${tk.THAM_CHIEU} | soTruc=${tk.soTruc} | soCauKhach=${tk.soCauKhach}`);
  }
  for (const e of r.loi.slice(0, 40)) console.log(`  ✗ ${e}`);
  process.exit(r.ok ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
