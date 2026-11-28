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
const RE_NUT_DICH = /^(?:phan:[IVX]+|chuong:\d{2}(?::pc:[IVX]+)?|bieu:\d{4,8}(?::td\d+)*)$/;

const gon = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

/** Cắt tên nguyên văn trong biểu tới mệnh đề đầu (trước dấu ";" ngoài ngoặc). */
export function catMenhDeDau(ten) {
  const s = gon(ten).replace(/^(?:[-–—]\s*)+/, '').replace(/:\s*$/, '').trim();
  if (!s) return '';
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (ch === ';' && depth === 0) {
      return s.slice(0, i).trim();
    }
  }
  return s;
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

/** Chèn tên nhóm/chương/phần nguyên văn (cắt mệnh đề đầu) vào nhãn lấy từ tap. Không tự đặt từ mới. */
export function lamGiauNhanTuBieu(tapStr, nutCha, chiMuc) {
  const goc = gon(tapStr);
  if (!goc) return '';
  const { khoNut, tenTheoNut } = chiMuc;
  const dichs = tachDichTuChuLuat(goc, nutCha, khoNut);
  if (!dichs.length) return goc;

  const moTaKem = [];
  const daGhi = new Set();
  for (const d of dichs) {
    if (daGhi.has(d)) continue;
    daGhi.add(d);
    const tenGoc = tenTheoNut.get(d);
    if (!tenGoc) continue;
    let tenNgan = catMenhDeDau(tenGoc);
    if (!tenNgan) continue;
    tenNgan = tenNgan.replace(/^(?:Chương\s+\d+\s*:\s*|Phần\s+[IVX]+\s*:\s*)/iu, '').trim();
    if (!tenNgan) continue;
    // Tránh lặp lại nếu chính tenNgan đã nằm nguyên văn trong tapStr
    if (goc.toLowerCase().includes(tenNgan.toLowerCase())) continue;
    const nhanMa = d.startsWith('bieu:')
      ? (d.length === 9 ? `${d.slice(5, 7)}.${d.slice(7, 9)}` : d.slice(5))
      : d.startsWith('chuong:')
        ? `Chương ${d.slice(7)}`
        : `Phần ${d.slice(5)}`;
    moTaKem.push(`${nhanMa}: ${tenNgan}`);
  }
  if (!moTaKem.length) return goc;
  return `${goc} [${moTaKem.join('; ')}]`;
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

    const tenCha = catMenhDeDau(tenTheoNut.get(nutCha) || '');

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
        const nhan = lamGiauNhanTuBieu(tapJoined, nutCha, cm);
        luaChon.push({
          nut: ae.nut,
          nhan,
        });
        for (const [ng, tr] of slot.canCu.entries()) {
          if (!canCuMap.has(ng)) canCuMap.set(ng, tr);
        }
      }

      const canCu = [...canCuMap.entries()].map(([nguon, trich]) => ({ nguon, trich }));
      const tenTrucSach = gon(truc).replace(/_/g, ' ');
      const cau = tenCha
        ? `Trong phạm vi "${tenCha}", hàng hóa thuộc lựa chọn nào theo tiêu chí "${tenTrucSach}"?`
        : `Hàng hóa thuộc lựa chọn nào theo tiêu chí "${tenTrucSach}"?`;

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
      if (!Array.isArray(r.luaChon) || r.luaChon.length < 2) loi.push(`${tag}: luaChon phải có >= 2 lựa chọn`);
      else {
        for (const lc of r.luaChon) {
          if (!lc.nut || !khoNut.tatCa.has(lc.nut)) loi.push(`${tag}: luaChon.nut không có thật "${lc.nut}"`);
          if (!lc.nhan || typeof lc.nhan !== 'string') loi.push(`${tag}: luaChon.nhan rỗng`);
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
      console.log(`  Ch.${ch}: tong=${tk.tongVe0} | CHUONG_DICH=${tk.CHUONG_DICH} | CHU_LUAT=${tk.CHU_LUAT} | SOAT_MO_HINH=${tk.SOAT_MO_HINH} | DU_KIEN=${tk.DU_KIEN} | THAM_CHIEU=${tk.THAM_CHIEU} | soTruc=${tk.soTruc} | soCauKhach=${tk.soCauKhach}`);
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
