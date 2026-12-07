// lib/tri-thuc/cham-nguoc-da-kenh.js — Lo luyen dem da kenh (ADR-0016 Tru cot 3).
// Chay NGOAI TUYEN (0 LLM, 0 mang, 0 ghi vao data/, 0 cham L1):
//   - Cong chan bat buoc: maHsChot 8 chu so co that trong data/tax.json + vetKiemTra dat kiemVet (chong o nhiem to khai tho).
//   - Lam sach PII qua cheThongTin (./ghim-toa-do).
//   - Cham nguoc 6 kenh tim kiem doc lap (timCau {cumCon:true}, searchCandidates, timTriThuc, tradeClassifyHints, searchPrecedents, matchByText).
//   - Tai tao 6 huong tich san:
//       + Huong A: tenKhac lop BO_TRO dat chuan kiemBatBienNguDem (./ngu-dem.js).
//       + Huong D: boSungKiemThuHoiQuy (chan doan kenh mu / chim / sap bay + mau hoi quy ngoai tuyen).
//       + Huong B, C, E, F/G: xep hangChoDoiChung (CHO_DOI_CHUNG_MO_HINH / CHO_DUYET_NGUOI), khong tu ghi kho.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { kiemVet } = require('./kiem-vet');
const { ghim, cheThongTin } = require('./ghim-toa-do');
const { kiemBatBienNguDem } = require('./ngu-dem');
const { timCau } = require('./chi-muc');
const { timTriThuc } = require('./cua-vao-cong');
const { searchCandidates } = require('../search-utils');
const { tradeClassifyHints } = require('../trade-classify-hints');
const { searchPrecedents } = require('../precedent-search');
const { matchByText } = require('../confusion-pairs');

const TEP_TAX = path.join(__dirname, '..', '..', 'data', 'tax.json');
const RE_DAU_CHE_PII = /\[(?:DA_CHE_SDT|DA_CHE_EMAIL|DA_CHE_MST|IP_NOI_BO)\]/g;
const RE_ID_CHU_GIAI = /^(?:nhom|pn|chuong|phan|sen|wco):/;

let TAX_CACHE = null;

function napBangThue() {
  if (TAX_CACHE) return TAX_CACHE;
  TAX_CACHE = JSON.parse(fs.readFileSync(TEP_TAX, 'utf8'));
  return TAX_CACHE;
}

function ngonCua(s) {
  if (/[\u3400-\u9fff]/u.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(s)) return 'vi';
  return 'en';
}

function lamSachChuoi(s) {
  if (s === undefined || s === null) return '';
  const chuan = String(s).normalize('NFC').replace(/\s+/g, ' ').trim();
  return chuan ? cheThongTin(chuan) : '';
}

function rutMa4(giaTri) {
  const s = String(giaTri || '').trim();
  if (!s) return null;
  const theoTienTo = /^(?:bieu|nhom|pn|sen|wco|en):(\d{4})/.exec(s);
  if (theoTienTo) return theoTienTo[1];
  const chiSo = s.replace(/\./g, '').match(/^(\d{4})\d{0,4}(?::td\d+)*$/);
  return chiSo ? chiSo[1] : null;
}

function giuThuTuKhongTrung(ds) {
  const daCo = new Set();
  const kq = [];
  for (const ma of ds) {
    if (!ma || !/^\d{4}$/.test(ma) || daCo.has(ma)) continue;
    daCo.add(ma);
    kq.push(ma);
  }
  return kq;
}

/** Ghim toan bo cau trich trong vetKiemTra qua ghim-toa-do de tao toaDoGhim cho Huong A. */
function ghimToanBoVet(vetKiemTra, thuMucLuat) {
  const dsTrich = [
    ...(Array.isArray(vetKiemTra?.trich) ? vetKiemTra.trich : []),
    ...(Array.isArray(vetKiemTra?.vet) ? vetKiemTra.vet.flatMap((b) => (Array.isArray(b?.trich) ? b.trich : [])) : []),
  ];
  const toaDo = [];
  const daCo = new Set();
  for (const t of dsTrich) {
    const id = String(t?.id || '').trim();
    const cau = String(t?.cau ?? '');
    if (!id || !cau) return { ok: false, toaDo: [] };
    const r = ghim(id, cau, { thuMuc: thuMucLuat });
    if (!r.ok) return { ok: false, toaDo: [] };
    const khoa = `${id}|${r.tu}|${r.den}`;
    if (daCo.has(khoa)) continue;
    daCo.add(khoa);
    toaDo.push({ id, nut: r.nut, tu: r.tu, den: r.den, cau: r.nguyenVan });
  }
  return { ok: toaDo.length > 0, toaDo };
}

function kiemTraHopLeDauVao(caChot, idx, tuyChon) {
  const idRaw = caChot?.id !== undefined && caChot?.id !== null && String(caChot.id).trim()
    ? lamSachChuoi(caChot.id)
    : `cn-${idx + 1}`;
  const idCa = idRaw || `cn-${idx + 1}`;
  const taxData = tuyChon.taxData || napBangThue();
  const maHsChot = typeof caChot?.maHsChot === 'string' ? caChot.maHsChot : '';

  if (!/^\d{8}$/.test(maHsChot) || !Object.prototype.hasOwnProperty.call(taxData, maHsChot)) {
    return { hopLe: false, loi: { nhanVaoLo: false, id: idCa, lyDoTuChoi: 'MA_HS_KHONG_TON_TAI' } };
  }

  const vet = caChot?.vetKiemTra;
  if (!vet || typeof vet !== 'object' || Array.isArray(vet) || !Array.isArray(vet.vet) || !vet.vet.length) {
    return {
      hopLe: false,
      loi: {
        nhanVaoLo: false,
        id: idCa,
        lyDoTuChoi: 'THIEU_HOAC_SAI_VET_LUAT',
        chiTietKiemVet: { dat: false, loi: ['Thieu vetKiemTra co mang vet buoc'] },
      },
    };
  }

  const kiemVetFn = tuyChon.kiemVetFn || kiemVet;
  const chiTietKiemVet = kiemVetFn(vet);
  if (!chiTietKiemVet || chiTietKiemVet.dat !== true) {
    return {
      hopLe: false,
      loi: { nhanVaoLo: false, id: idCa, lyDoTuChoi: 'THIEU_HOAC_SAI_VET_LUAT', chiTietKiemVet },
    };
  }

  const g = ghimToanBoVet(vet, tuyChon.thuMucLuat);
  if (!g.ok) {
    return {
      hopLe: false,
      loi: {
        nhanVaoLo: false,
        id: idCa,
        lyDoTuChoi: 'THIEU_HOAC_SAI_VET_LUAT',
        chiTietKiemVet: { ...chiTietKiemVet, dat: false, loi: ['Thieu cau trich ghim toa do trong vetKiemTra'] },
      },
    };
  }

  const tenHangSach = lamSachChuoi(caChot?.tenHang);
  if (tenHangSach.length < 2) {
    return { hopLe: false, loi: { nhanVaoLo: false, id: idCa, lyDoTuChoi: 'THIEU_TEN_HANG' } };
  }

  const modelSach = lamSachChuoi(caChot?.model);
  return {
    hopLe: true,
    duLieu: { idCa, maHsChot, ma4Dung: maHsChot.slice(0, 4), tenHangSach, modelSach, chiTietKiemVet, toaDoGhim: g.toaDo },
  };
}

function trichChuGiaiKhacTuCau(dsCau, ma4Dung, kenhNguon) {
  const ds = [];
  const chuongDung = ma4Dung.slice(0, 2);
  for (const c of Array.isArray(dsCau) ? dsCau : []) {
    const id = String(c?.id || c?.nut || '').trim();
    const nut = String(c?.nut || id.split('#')[0]).trim();
    if (!id || (!RE_ID_CHU_GIAI.test(id) && !RE_ID_CHU_GIAI.test(nut))) continue;
    if (/^chuong:(\d{2})(?::|$)/.test(nut) && nut.slice(7, 9) === chuongDung) continue;
    const ma4 = rutMa4(nut) || rutMa4(id);
    if (ma4 === ma4Dung) continue;
    ds.push({ kenhNguon, id, nut, ma4: ma4 || null, chu: c?.chu || c?.nguyenVan || '' });
  }
  return ds;
}

/** Chay doc lap 6 kenh tim kiem va cham foundAt / top1Ma4 / sapBay cho tung kenh. */
async function chaySauKenhDocLap(tenHangSach, ma4Dung, tuyChon = {}) {
  const kenhTuyChon = tuyChon.kenh || {};
  const goi = {
    timCau: kenhTuyChon.timCau || timCau,
    searchCandidates: kenhTuyChon.searchCandidates || searchCandidates,
    timTriThuc: kenhTuyChon.timTriThuc || timTriThuc,
    tradeClassifyHints: kenhTuyChon.tradeClassifyHints || tradeClassifyHints,
    searchPrecedents: kenhTuyChon.searchPrecedents || searchPrecedents,
    matchByText: kenhTuyChon.matchByText || matchByText,
  };

  const tho = {};
  try { tho.timCau = goi.timCau(tenHangSach, { cumCon: true }) || []; } catch { tho.timCau = []; }
  try { tho.searchCandidates = goi.searchCandidates(tenHangSach, { topCandidates: 20 }) || []; } catch { tho.searchCandidates = []; }
  try {
    tho.timTriThuc = await goi.timTriThuc(tenHangSach, {
      ...(tuyChon.thuMucThucThe ? { thuMuc: tuyChon.thuMucThucThe } : {}),
      batNghia: false,
    });
  } catch { tho.timTriThuc = null; }
  try { tho.tradeClassifyHints = goi.tradeClassifyHints(tenHangSach) || null; } catch { tho.tradeClassifyHints = null; }
  try { tho.searchPrecedents = goi.searchPrecedents(tenHangSach, { topK: 20 }) || []; } catch { tho.searchPrecedents = []; }
  try { tho.matchByText = goi.matchByText(tenHangSach) || []; } catch { tho.matchByText = []; }

  const ungVienTheoKenh = {
    timCau: giuThuTuKhongTrung(tho.timCau.map((x) => rutMa4(x?.nut) || rutMa4(x?.id))),
    searchCandidates: giuThuTuKhongTrung(tho.searchCandidates.map((x) => rutMa4(x?.hsCode || x?.hs))),
    timTriThuc: giuThuTuKhongTrung([
      rutMa4(tho.timTriThuc?.ketLuan?.ma),
      ...(tho.timTriThuc?.hoiKhach?.ungVien || []).map(rutMa4),
      ...(tho.timTriThuc?.thucThe || []).flatMap((e) => [rutMa4(e?.chot?.ma), ...(e?.thuoc || []).map((t) => rutMa4(t?.nut))]),
      ...(tho.timTriThuc?.cau || []).map((c) => rutMa4(c?.nut) || rutMa4(c?.id)),
    ]),
    tradeClassifyHints: giuThuTuKhongTrung([
      ...(tho.tradeClassifyHints?.preferCodes || []).map((c) => rutMa4(c?.hs || c?.hsCode)),
      ...(tho.tradeClassifyHints?.preferHeadings || []).map(rutMa4),
    ]),
    searchPrecedents: giuThuTuKhongTrung(tho.searchPrecedents.map((x) => rutMa4(x?.finalHsCode || x?.precedent?.finalHsCode))),
    matchByText: giuThuTuKhongTrung(tho.matchByText.flatMap((h) => [
      ...(h?.entry?._correct || []).map(rutMa4),
      ...(h?.entry?.correctHs || []).map(rutMa4),
    ])),
  };

  const diemKenh = {};
  for (const [tenKenh, dsMa4] of Object.entries(ungVienTheoKenh)) {
    const top1Ma4 = dsMa4.length ? dsMa4[0] : null;
    const foundAt = dsMa4.indexOf(ma4Dung);
    const sapBay = top1Ma4 !== null && top1Ma4 !== ma4Dung;
    diemKenh[tenKenh] = { tenKenh, foundAt, top1Ma4, sapBay, ungVienMa4: dsMa4 };
  }

  return { diemKenh, tho };
}

function taiTaoHuongD({ idCa, tenHangSach, modelSach, maHsChot, ma4Dung, diemKenh, ngay }) {
  const kenhDungTop1 = [];
  const kenhBiChim = [];
  const kenhBiMu = [];
  const kenhSapBay = [];

  for (const [tenKenh, kq] of Object.entries(diemKenh)) {
    if (kq.foundAt === 0) kenhDungTop1.push(tenKenh);
    else if (kq.foundAt > 0) kenhBiChim.push(tenKenh);
    else kenhBiMu.push(tenKenh);
    if (kq.sapBay) kenhSapBay.push(tenKenh);
  }

  return {
    idCa,
    tenHang: tenHangSach,
    ...(modelSach ? { model: modelSach } : {}),
    maHsChot,
    ma4Dung,
    kenhDungTop1,
    kenhBiChim,
    kenhBiMu,
    kenhSapBay,
    coCanBoSungHoiQuy: kenhBiMu.length > 0 || kenhSapBay.length > 0 || kenhBiChim.length > 0,
    mauHoiQuy: {
      id: idCa,
      tenHang: tenHangSach,
      ...(modelSach ? { model: modelSach } : {}),
      maHsKyVong: maHsChot,
      ma4KyVong: ma4Dung,
      kenhCanCaiThien: [...new Set([...kenhBiMu, ...kenhSapBay, ...kenhBiChim])],
      ngay,
    },
  };
}

function rutCumTuMoRong(tenHangSach, toaDoGhim) {
  const sachTen = tenHangSach.replace(RE_DAU_CHE_PII, ' ').replace(/\s+/g, ' ').trim();
  const cum = [];
  if (sachTen.length >= 2) cum.push(sachTen);
  for (const td of toaDoGhim) {
    const chuGoc = String(td?.cau || '').replace(/^[\s\-–—]+/, '').trim();
    if (chuGoc.length >= 3 && !cum.includes(chuGoc) && cum.length < 4) cum.push(chuGoc);
  }
  return cum;
}

function coModelSachHopLe(modelSach) {
  if (!modelSach) return false;
  const conLai = modelSach.replace(RE_DAU_CHE_PII, ' ').replace(/\s+/g, ' ').trim();
  return conLai.length >= 2 && /[A-Za-z0-9]/.test(conLai);
}

function thuThapHangChoDoiChung({ idCa, tenHangSach, modelSach, maHsChot, ma4Dung, diemKenh, tho, toaDoGhim, caChot }) {
  const hangCho = [];

  // Huong B: de xuat cum tu mo rong tim kiem cho cac kenh bi mu
  const kenhBiMu = Object.values(diemKenh).filter((k) => k.foundAt === -1).map((k) => k.tenKenh);
  if (kenhBiMu.length) {
    hangCho.push({
      huong: 'B',
      loai: 'DE_XUAT_MO_RONG_TU_KHOA',
      trangThai: 'CHO_DOI_CHUNG_MO_HINH',
      idCa,
      maHsChot,
      ma4Dung,
      tenHang: tenHangSach,
      kenhBiMu,
      cumTuDeXuat: rutCumTuMoRong(tenHangSach, toaDoGhim),
    });
  }

  // Huong C: de xuat canh do thi LOAI_SANG neu kenh sai co trich dan/lien quan den chu giai nhom khac
  const chuGiaiKenhSai = [];
  if (diemKenh.timCau.sapBay || diemKenh.timCau.foundAt !== 0) {
    chuGiaiKenhSai.push(...trichChuGiaiKhacTuCau(tho.timCau, ma4Dung, 'timCau'));
  }
  if (diemKenh.timTriThuc.sapBay || diemKenh.timTriThuc.foundAt !== 0) {
    chuGiaiKenhSai.push(...trichChuGiaiKhacTuCau(tho.timTriThuc?.cau, ma4Dung, 'timTriThuc'));
    for (const e of tho.timTriThuc?.thucThe || []) {
      const dsThuoc = (e?.thuoc || []).map((t) => ({ id: t?.cau || t?.nut, nut: t?.nut, chu: t?.nguyenVan || '' }));
      chuGiaiKenhSai.push(...trichChuGiaiKhacTuCau(dsThuoc, ma4Dung, 'timTriThuc'));
    }
  }
  if ((diemKenh.tradeClassifyHints.sapBay || diemKenh.tradeClassifyHints.foundAt !== 0) && tho.tradeClassifyHints?.matches?.length) {
    for (const m of tho.tradeClassifyHints.matches) {
      const maLienQuan = (m?.candidates || []).map((c) => rutMa4(c?.hsCode || c?.hs)).find((x) => x && x !== ma4Dung);
      if (maLienQuan && m?.sourceVi) {
        chuGiaiKenhSai.push({
          kenhNguon: 'tradeClassifyHints',
          id: `nhom:${maLienQuan}`,
          nut: `nhom:${maLienQuan}`,
          ma4: maLienQuan,
          chu: m.sourceVi,
        });
      }
    }
  }
  if ((diemKenh.matchByText.sapBay || diemKenh.matchByText.foundAt !== 0) && tho.matchByText?.length) {
    for (const h of tho.matchByText) {
      const maLienQuan = [...(h?.entry?._declared || []), ...(h?.entry?._correct || [])]
        .map(rutMa4)
        .find((x) => x && x !== ma4Dung);
      if (maLienQuan && (h?.entry?.legalBasisVi || (h?.entry?.sourceRefs || []).length)) {
        chuGiaiKenhSai.push({
          kenhNguon: 'matchByText',
          id: `nhom:${maLienQuan}`,
          nut: `nhom:${maLienQuan}`,
          ma4: maLienQuan,
          chu: h.entry.legalBasisVi || String(h.entry.sourceRefs[0] || ''),
        });
      }
    }
  }

  const daDeXuatCanh = new Set();
  for (const cg of chuGiaiKenhSai) {
    const tu = cg.nut || cg.id;
    const den = `bieu:${ma4Dung}`;
    const khoa = `${tu}->${den}`;
    if (daDeXuatCanh.has(khoa)) continue;
    daDeXuatCanh.add(khoa);
    hangCho.push({
      huong: 'C',
      loai: 'DE_XUAT_CANH_LOAI_SANG',
      trangThai: 'CHO_DOI_CHUNG_MO_HINH',
      idCa,
      maHsChot,
      ma4Dung,
      canhDeXuat: {
        loai: 'LOAI_SANG',
        tu,
        den,
        idCauLienQuan: cg.id,
        kenhNguon: cg.kenhNguon,
      },
      trichDanLienQuan: cg.chu,
    });
  }

  // Huong E: de xuat anh xa model B0 neu ca co model sach va nguon chung co
  const chungCoGoc = caChot?.nguonChungCo ?? caChot?.dongThuan;
  const chungCoSach = typeof chungCoGoc === 'string' ? lamSachChuoi(chungCoGoc) : chungCoGoc;
  const coChungCo = caChot?.nguonChungCo !== false && Boolean(chungCoSach || toaDoGhim.length > 0);
  if (coModelSachHopLe(modelSach) && coChungCo) {
    hangCho.push({
      huong: 'E',
      loai: 'DE_XUAT_ANH_XA_MODEL_B0',
      trangThai: 'CHO_DUYET_NGUOI',
      idCa,
      maHsChot,
      ma4Dung,
      anhXaModelDeXuat: {
        model: modelSach,
        maHsChot,
        ma4Dung,
        tenHang: tenHangSach,
        nguonChungCo: chungCoSach || toaDoGhim.map((t) => t.id),
      },
    });
  }

  // Huong F/G: >= 2 kenh cung xep top1Ma4 === ma4Bay !== ma4Dung -> capDeNhamDeXuat
  const theoBay = new Map();
  for (const k of Object.values(diemKenh)) {
    if (!k.sapBay || !k.top1Ma4) continue;
    if (!theoBay.has(k.top1Ma4)) theoBay.set(k.top1Ma4, []);
    theoBay.get(k.top1Ma4).push(k.tenKenh);
  }
  for (const [ma4Bay, kenhSapBay] of theoBay.entries()) {
    if (kenhSapBay.length < 2) continue;
    hangCho.push({
      huong: 'F/G',
      loai: 'DE_XUAT_CAP_DE_NHAM',
      trangThai: 'CHO_DUYET_NGUOI',
      idCa,
      maHsChot,
      ma4Dung,
      tenHang: tenHangSach,
      capDeNhamDeXuat: {
        ma4Dung,
        ma4Bay,
        kenhSapBay,
      },
    });
  }

  return hangCho;
}

/**
 * Cham nguoc mot ca da chot qua 6 kenh doc lap sau khi qua cong chan ma HS + kiemVet + che PII.
 * @param {object} caChot - { id?, tenHang, model?, maHsChot, vetKiemTra, dongThuan? }
 * @param {object} tuyChon
 */
async function chamNguocCaDaChot(caChot, tuyChon = {}) {
  const ktra = kiemTraHopLeDauVao(caChot, tuyChon._idx || 0, tuyChon);
  if (!ktra.hopLe) return ktra.loi;

  const { idCa, maHsChot, ma4Dung, tenHangSach, modelSach, chiTietKiemVet, toaDoGhim } = ktra.duLieu;
  const ngay = tuyChon.ngay || new Date().toISOString().slice(0, 10);

  const { diemKenh, tho } = await chaySauKenhDocLap(tenHangSach, ma4Dung, tuyChon);

  const huongA = {
    idCauHoi: idCa,
    thucTheId: `bieu:${maHsChot}`,
    tenKhacBoSung: {
      ten: tenHangSach,
      ngon: ngonCua(tenHangSach),
      lop: 'BO_TRO',
      nguon: `ngu-dem:${ngay}`,
      canCu: toaDoGhim[0].id,
    },
    maThamChieu: maHsChot,
    dongThuan: caChot?.dongThuan || 'KIEM_VET_DAT',
    toaDoGhim,
  };

  const boSungKiemThuHoiQuy = taiTaoHuongD({
    idCa,
    tenHangSach,
    modelSach,
    maHsChot,
    ma4Dung,
    diemKenh,
    ngay,
  });

  const hangChoDoiChung = thuThapHangChoDoiChung({
    idCa,
    tenHangSach,
    modelSach,
    maHsChot,
    ma4Dung,
    diemKenh,
    tho,
    toaDoGhim,
    caChot,
  });

  return {
    nhanVaoLo: true,
    id: idCa,
    tenHang: tenHangSach,
    ...(modelSach ? { model: modelSach } : {}),
    maHsChot,
    ma4Dung,
    chiTietKiemVet,
    diemKenh,
    huongA,
    boSungKiemThuHoiQuy,
    hangChoDoiChung,
  };
}

/**
 * Chay lo cham nguoc da kenh tren danh sach ca, xac minh bat bien M-82 qua kiemBatBienNguDem.
 * @param {Array<object>} danhSachCa
 * @param {object} tuyChon
 */
async function chayLoChamNguocDaKenh(danhSachCa, tuyChon = {}) {
  const ds = Array.isArray(danhSachCa) ? danhSachCa : [];
  const ngay = tuyChon.ngay || new Date().toISOString().slice(0, 10);

  const ketQuaTungCa = [];
  const boSungHuongA = [];
  const hangChoDoiChung = [];
  const boSungKiemThuHoiQuy = [];
  let soNhan = 0;
  let soTuChoi = 0;

  for (let i = 0; i < ds.length; i += 1) {
    const kq = await chamNguocCaDaChot(ds[i], { ...tuyChon, ngay, _idx: i });
    ketQuaTungCa.push(kq);
    if (kq.nhanVaoLo) {
      soNhan += 1;
      boSungHuongA.push(kq.huongA);
      if (kq.boSungKiemThuHoiQuy) boSungKiemThuHoiQuy.push(kq.boSungKiemThuHoiQuy);
      if (Array.isArray(kq.hangChoDoiChung)) hangChoDoiChung.push(...kq.hangChoDoiChung);
    } else {
      soTuChoi += 1;
    }
  }

  const kiemBatBienFn = tuyChon.kiemBatBienNguDemFn || kiemBatBienNguDem;
  const batBien = kiemBatBienFn({ boSung: boSungHuongA, thuMucLuat: tuyChon.thuMucLuat });
  if (!batBien.hopLe || batBien.soGhiDeKetLuan !== 0) {
    throw new Error(`BAT_BIEN_NGU_DEM_THAT_BAI: soGhiDeKetLuan=${batBien.soGhiDeKetLuan}; ${(batBien.viPham || []).join('; ')}`);
  }

  return {
    tomTat: {
      ngay,
      tongCa: ds.length,
      soNhan,
      soTuChoi,
      soBoSungHuongA: boSungHuongA.length,
      soHangChoDoiChung: hangChoDoiChung.length,
      soGhiDeKetLuan: batBien.soGhiDeKetLuan,
    },
    ketQuaTungCa,
    boSungHuongA,
    hangChoDoiChung,
    boSungKiemThuHoiQuy,
    batBien,
  };
}

module.exports = {
  chamNguocCaDaChot,
  chayLoChamNguocDaKenh,
};
