// lib/tri-thuc/dau-doc-cau-hoi/so-tay-bac-sau.js — Đầu đọc SO_TAY_BAC_SAU cho cửa hợp nhất S8 (ADR-0019).
// Đọc loadSoTay(h4) (lib/so-tay-gates.js) cho cả 2 bậc:
//   1. Bậc 6 số (tieuChi6[]): khi uv có >= 2 phân nhóm 6 số khác nhau trong cùng nhóm h4.
//   2. Bậc 8 số (dong8[] + dieuKienNut[] thuần của sổ tay): khi uv có >= 2 dòng 8 số trong cùng phân nhóm pn6.
// Thuần tất định, 0 lượt LLM, không trộn ranh-gioi, không ghi.
'use strict';

const { loadSoTay, khoaCuaFact } = require('../../so-tay-gates');
const { FACT_LABELS } = require('../../so-tay-cau-hoi');
const DK = require('../../dieu-kien-so');
const TV = require('../../tu-vung');
const { laDkTenNhom } = require('../../mon-bi-tru');
const {
  dungCauDong8TuSoTay,
  xayKhoangSo,
  khoangOpSo,
  roiNhauKhoang,
  conCuaKhoang,
  thuCanCu,
  hoanThienCau,
  layKhoaAnToan,
  cauHoiTuVung,
  CHAT_LIEU_KHAC,
} = require('./ranh-gioi-pn6');

const NGUON = 'SO_TAY_BAC_SAU';
const THU_TU_DO_TIN = ['NGUOI_DUYET', 'CLAUDE_DUYET', 'AI_DA_KIEM', 'LUAT_SUY', 'AI_NHAP'];

const mang = (x) => (Array.isArray(x) ? x : []);
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const dsGiaTri = (v) => (Array.isArray(v) ? v : (v == null ? [] : [v]));

// Bảng quy đổi đơn vị cho các khoá số cũ trong FACT_LABELS (chưa có trong tu-vung@2).
const HE_DON_VI_CU = [
  { chuan: 'mm', heSo: { mm: 1, cm: 10, m: 1000, inch: 25.4 } },
  { chuan: 'kg', heSo: { g: 0.001, gram: 0.001, kg: 1, 'tấn': 1000, tan: 1000 } },
  { chuan: 'W', heSo: { w: 1, kw: 1000, kva: 1000, kvar: 1000, hp: 745.7 } },
  { chuan: 'V', heSo: { mv: 0.001, v: 1, kv: 1000 } },
  { chuan: 'A', heSo: { ma: 0.001, a: 1 } },
  { chuan: 'lít', heSo: { ml: 0.001, cm3: 0.001, cc: 0.001, 'lít': 1, lit: 1, l: 1, m3: 1000 } },
  { chuan: 'bar', heSo: { bar: 1, bars: 1, kpa: 0.01, mpa: 10 } },
];

function boQuyDoiCu(conds) {
  const dvs = [...new Set(mang(conds).map((c) => String((c && c.donVi) || '').trim()).filter(Boolean))];
  if (dvs.length <= 1) {
    return { donViChuan: dvs[0] || '', quyDoi: (val) => val };
  }
  const lower = dvs.map((u) => u.toLowerCase());
  for (const he of HE_DON_VI_CU) {
    if (lower.every((u) => Object.prototype.hasOwnProperty.call(he.heSo, u))) {
      return {
        donViChuan: he.chuan,
        quyDoi: (val, u) => {
          const f = he.heSo[String(u || '').trim().toLowerCase()];
          return Number.isFinite(f) ? val * f : null;
        },
      };
    }
  }
  return null;
}

/** Chọn nhãn độ tin thận trọng nhất (đứng sau nhất trong THU_TU_DO_TIN; nhãn ngoài bảng đứng sau cùng). */
function doTinThanTrong(ds, macDinh) {
  const nhans = mang(ds).filter(Boolean);
  if (!nhans.length) return macDinh;
  let chon = nhans[0];
  let hangMax = THU_TU_DO_TIN.indexOf(chon);
  if (hangMax < 0) hangMax = THU_TU_DO_TIN.length;
  for (const n of nhans.slice(1)) {
    const h = THU_TU_DO_TIN.indexOf(n);
    const diem = h < 0 ? THU_TU_DO_TIN.length : h;
    if (diem > hangMax) { hangMax = diem; chon = n; }
  }
  return chon;
}

function danhGiaDieuKienSoCu(c, khoangChon, quyDoiFn) {
  const v = quyDoiFn(c.value, c.donVi);
  if (v == null || !Number.isFinite(v)) return 'CHUA_BIET';
  const ci = khoangOpSo(c.op, v);
  const tt = conCuaKhoang(khoangChon, ci) ? 'THOA' : roiNhauKhoang(khoangChon, ci) ? 'TRAI' : 'CHUA_BIET';
  return c.chieu === 'PHAI_KHONG' ? (tt === 'THOA' ? 'TRAI' : tt === 'TRAI' ? 'THOA' : tt) : tt;
}

function docTieuChi6(h4, pn6s, s, cau, biLoc) {
  const tc6 = mang(s.tieuChi6);
  if (!tc6.length) return;
  const pn6Set = new Set(pn6s);
  const pb = [...pn6s].sort();

  const byFact = new Map();
  for (const c of tc6) {
    if (!c || c.chuaSoHoa || !c.fact || laDkTenNhom(c)) continue; // điều kiện của cả nhóm không tách được phân nhóm
    const p6 = so(c.hs6).slice(0, 6);
    if (p6.length !== 6 || !pn6Set.has(p6)) continue;
    let entry = byFact.get(c.fact);
    if (!entry) { entry = { conds: [], byPn6: new Map() }; byFact.set(c.fact, entry); }
    entry.conds.push(c);
    let ds = entry.byPn6.get(p6);
    if (!ds) { ds = []; entry.byPn6.set(p6, ds); }
    ds.push(c);
  }

  for (const fact of [...byFact.keys()].sort()) {
    const info = byFact.get(fact);
    const khoaBase = `soTayTieuChi6:${h4}:${fact}`;
    const k = layKhoaAnToan(fact);
    const doTin = doTinThanTrong(info.conds.map((c) => c.nguonLoai || 'AI_NHAP'), 'AI_NHAP');
    const canCuCau = thuCanCu(info.conds);

    if (k) {
      if (['TEN_LOAI', 'CONG_DUNG'].includes(k.kieu) || info.conds.some((c) => c.op === 'TUONG_TU')) {
        biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
        continue;
      }
      const noiDung = cauHoiTuVung(fact);
      if (!noiDung || noiDung.includes('→')) {
        biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
        continue;
      }

      // Một phân nhóm p6 chỉ bị loại khi có điều kiện TƯỜNG MINH trên fact trái tất định;
      // phân nhóm không ràng fact này (gồm phanConLai: true) luôn được giữ an toàn, không bác oan.
      const tinhGiu6 = (fObj) => {
        const giu = [];
        for (const p6 of pb) {
          const pConds = info.byPn6.get(p6);
          if (!pConds || !pConds.length) { giu.push(p6); continue; }
          const biTrai = pConds.some((c) => {
            const r = DK.danhGiaDieuKien(c, fObj);
            return r.trangThai === 'TRAI' && r.tatDinh === true;
          });
          if (!biTrai) giu.push(p6);
        }
        return giu.sort();
      };

      if (k.kieu === 'CO_KHONG') {
        const luaChon = [
          { value: 'CO', labelVi: 'Có', giu: tinhGiu6({ fact, giaTri: true }) },
          { value: 'KHONG', labelVi: 'Không', giu: tinhGiu6({ fact, giaTri: false }) },
        ].filter((o) => o.giu.length > 0);
        cau.push(hoanThienCau({ khoa: khoaBase, nguon: NGUON, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
        continue;
      }

      if (k.kieu === 'LIET_KE') {
        const hopLe = mang(k.giaTriHopLe);
        const daNeu = new Set();
        for (const c of info.conds) for (const v of dsGiaTri(c.value)) if (hopLe.includes(v)) daNeu.add(v);
        const thuTu = hopLe.filter((v) => daNeu.has(v));
        const luaChon = [];
        for (const v of thuTu) {
          const giu = tinhGiu6({ fact, giaTri: v });
          if (giu.length) luaChon.push({ value: v, labelVi: (k.moTaGiaTri && k.moTaGiaTri[v] && k.moTaGiaTri[v].nhanVi) || v, giu });
        }
        const giuKhac = tinhGiu6({ fact, giaTri: DK.NGOAI_LIET_KE });
        if (giuKhac.length) luaChon.push({ value: 'KHAC', labelVi: 'Khác (không thuộc các loại trên)', giu: giuKhac });
        cau.push(hoanThienCau({ khoa: khoaBase, nguon: NGUON, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
        continue;
      }

      if (k.kieu === 'CHAT_LIEU_THEO_VI_TRI') {
        const theoViTri = new Map();
        for (const c of info.conds) {
          const vt = c.viTri || 'CHINH';
          let ds = theoViTri.get(vt);
          if (!ds) { ds = []; theoViTri.set(vt, ds); }
          ds.push(c);
        }
        const dsVt = [...theoViTri.keys()].sort((a, b) => (a === 'CHINH' ? -1 : b === 'CHINH' ? 1 : a.localeCompare(b)));
        const hopLe = mang(k.giaTriHopLe);
        for (const vt of dsVt) {
          const vtConds = theoViTri.get(vt);
          const daNeu = new Set();
          for (const c of vtConds) for (const v of dsGiaTri(c.value)) if (hopLe.includes(v)) daNeu.add(v);
          const thuTu = hopLe.filter((v) => daNeu.has(v));
          const vtNhan = vt === 'CHINH' ? '' : ((k.moTaViTri && k.moTaViTri[vt] && k.moTaViTri[vt].nhanVi) || vt);
          const luaChon = [];
          for (const m of thuTu) {
            const giu = tinhGiu6({ fact, giaTri: [{ viTri: vt, chatLieu: m }] });
            if (!giu.length) continue;
            const nhanM = (k.moTaGiaTri && k.moTaGiaTri[m] && k.moTaGiaTri[m].nhanVi) || m;
            luaChon.push({ value: vt === 'CHINH' ? m : `${vt}:${m}`, labelVi: vt === 'CHINH' ? nhanM : `${vtNhan}: ${nhanM}`, giu });
          }
          const giuKhac = tinhGiu6({ fact, giaTri: [{ viTri: vt, chatLieu: CHAT_LIEU_KHAC }] });
          if (giuKhac.length) {
            luaChon.push({
              value: vt === 'CHINH' ? 'KHAC' : `${vt}:KHAC`,
              labelVi: vt === 'CHINH' ? 'Chất liệu khác' : `${vtNhan}: chất liệu khác`,
              giu: giuKhac,
            });
          }
          const khoaVt = (vt === 'CHINH' || dsVt.length === 1) ? khoaBase : `${khoaBase}:${vt}`;
          cau.push(hoanThienCau({ khoa: khoaVt, nguon: NGUON, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
        }
        continue;
      }

      if (k.kieu === 'SO') {
        const phan = xayKhoangSo(info.conds, (val, donVi) => TV.quyDoi(fact, val, donVi), k.donViChuan);
        if (phan.loi) {
          biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: phan.loi });
          continue;
        }
        const luaChon = [];
        for (const kh of phan.khoang) {
          const fObj = { fact, giaTri: kh.duKienGiaTri, donVi: k.donViChuan, ...(kh.duKienOp ? { op: kh.duKienOp } : {}) };
          const giu = tinhGiu6(fObj);
          if (giu.length) luaChon.push({ value: kh.value, labelVi: kh.labelVi, giu });
        }
        cau.push(hoanThienCau({ khoa: khoaBase, nguon: NGUON, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
        continue;
      }

      biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
      continue;
    }

    // Khoá số cũ có nhãn trong FACT_LABELS (lib/so-tay-cau-hoi.js)
    const label = FACT_LABELS[khoaCuaFact(fact) || fact];
    if (!label) {
      biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
      continue;
    }
    const qd = boQuyDoiCu(info.conds);
    if (!qd) {
      biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: 'NGUONG_KHAC_QUY_UOC' });
      continue;
    }
    const phan = xayKhoangSo(info.conds, qd.quyDoi, qd.donViChuan);
    if (phan.loi) {
      biLoc.push({ khoa: khoaBase, nguon: NGUON, lyDo: phan.loi });
      continue;
    }
    const noiDung = `${label}${qd.donViChuan ? ` (${qd.donViChuan})` : ''}?`;
    const luaChon = [];
    for (const kh of phan.khoang) {
      const giu = [];
      for (const p6 of pb) {
        const pConds = info.byPn6.get(p6);
        if (!pConds || !pConds.length) { giu.push(p6); continue; }
        const biTrai = pConds.some((c) => danhGiaDieuKienSoCu(c, kh.khoang, qd.quyDoi) === 'TRAI');
        if (!biTrai) giu.push(p6);
      }
      if (giu.length) luaChon.push({ value: kh.value, labelVi: kh.labelVi, giu: giu.sort() });
    }
    cau.push(hoanThienCau({ khoa: khoaBase, nguon: NGUON, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
  }
}

function docDong8KhoaCu({ pn6, pb, soTayObj, b, cau, biLoc }) {
  const fact = b.factGoc;
  const label = FACT_LABELS[khoaCuaFact(fact) || fact];
  if (!label) {
    biLoc.push({ khoa: b.khoa, nguon: NGUON, lyDo: 'CHUA_HO_TRO_DANG_CAU' });
    return;
  }
  const qd = boQuyDoiCu(b.conds);
  if (!qd) {
    biLoc.push({ khoa: b.khoa, nguon: NGUON, lyDo: 'NGUONG_KHAC_QUY_UOC' });
    return;
  }
  const phan = xayKhoangSo(b.conds, qd.quyDoi, qd.donViChuan);
  if (phan.loi) {
    biLoc.push({ khoa: b.khoa, nguon: NGUON, lyDo: phan.loi });
    return;
  }
  const noiDung = `${label}${qd.donViChuan ? ` (${qd.donViChuan})` : ''}?`;
  const ddMap = new Map(pb.map((hs) => [hs, DK.duongDiDong8(hs, { soTay: soTayObj })]));
  const luaChon = [];
  for (const kh of phan.khoang) {
    const giu = [];
    for (const hs of pb) {
      const dd = ddMap.get(hs);
      let mauThuan = false;
      for (const g of mang(dd && dd.nhom)) {
        if (!g || !g.dieuKien) continue;
        const cFact = DK.traiPhang(g.dieuKien).filter((c) => c && c.fact === fact);
        if (!cFact.length) continue;
        if (g.chieu === 'PHAI_CO') {
          if (cFact.some((c) => danhGiaDieuKienSoCu(c, kh.khoang, qd.quyDoi) === 'TRAI')) { mauThuan = true; break; }
        } else {
          // PHAI_KHONG: mâu thuẫn khi MỌI điều kiện của nhóm anh em đều chỉ thuộc fact này và đều THOẢ
          const tatCaLaFact = g.dieuKien.every((c) => c && c.fact === fact);
          if (tatCaLaFact && cFact.every((c) => danhGiaDieuKienSoCu(c, kh.khoang, qd.quyDoi) === 'THOA')) { mauThuan = true; break; }
        }
      }
      if (!mauThuan) giu.push(hs);
    }
    if (giu.length) luaChon.push({ value: kh.value, labelVi: kh.labelVi, giu: giu.sort() });
  }
  const doTin = doTinThanTrong(b.nguonLoai, 'AI_DA_KIEM');
  const canCuCau = thuCanCu(b.canCu);
  cau.push(hoanThienCau({ khoa: b.khoa, nguon: NGUON, doTin, noiDung, pb, luaChon, canCuCau, factKey: fact }));
}

function docDong8(pn6, lines, s, cau, biLoc) {
  const soTayThuan = {
    nhom: s.nhom,
    dong8: mang(s.dong8),
    dieuKienNut: mang(s.dieuKienNut),
  };
  if (!soTayThuan.dong8.length) return;
  const r = dungCauDong8TuSoTay({
    pn6,
    lines,
    soTayObj: soTayThuan,
    nguon: NGUON,
    tienToKhoa: 'soTayDong8',
    doTinMacDinh: 'AI_DA_KIEM',
    layDoTin: (info) => doTinThanTrong(info.nguonLoai, 'AI_DA_KIEM'),
  });
  cau.push(...r.cau);
  const pb = [...lines].sort();
  for (const b of r.biLoc) {
    if (b._khongCoTV) {
      docDong8KhoaCu({ pn6, pb, soTayObj: soTayThuan, b, cau, biLoc });
    } else {
      biLoc.push({ khoa: b.khoa, nguon: b.nguon, lyDo: b.lyDo });
    }
  }
}

/** Đầu đọc SO_TAY_BAC_SAU: ({ ungVien, moTa }) => { cau[], biLoc[] }. */
function dauDocSoTayBacSau({ ungVien = [] } = {}) {
  const cau = [];
  const biLoc = [];
  const uv = [...new Set(mang(ungVien).map(so).filter((m) => m.length >= 6))];
  if (uv.length < 2) return { cau, biLoc };

  // 1) Bậc 6 số: >= 2 phân nhóm 6 số khác nhau trong cùng h4
  const pn6TheoH4 = new Map();
  for (const u of uv) {
    const h4 = u.slice(0, 4);
    const p6 = u.slice(0, 6);
    let tap = pn6TheoH4.get(h4);
    if (!tap) { tap = new Set(); pn6TheoH4.set(h4, tap); }
    tap.add(p6);
  }
  for (const h4 of [...pn6TheoH4.keys()].sort()) {
    const pn6s = [...pn6TheoH4.get(h4)].sort();
    if (pn6s.length < 2) continue;
    const s = loadSoTay(h4);
    if (!s) continue;
    docTieuChi6(h4, pn6s, s, cau, biLoc);
  }

  // 2) Bậc 8 số: >= 2 dòng 8 số trong cùng pn6
  const dongTheoPn6 = new Map();
  for (const u of uv) {
    if (u.length !== 8) continue;
    const pn6 = u.slice(0, 6);
    let ds = dongTheoPn6.get(pn6);
    if (!ds) { ds = []; dongTheoPn6.set(pn6, ds); }
    ds.push(u);
  }
  for (const pn6 of [...dongTheoPn6.keys()].sort()) {
    const lines = dongTheoPn6.get(pn6);
    if (lines.length < 2) continue;
    const s = loadSoTay(pn6.slice(0, 4));
    if (!s) continue;
    docDong8(pn6, lines, s, cau, biLoc);
  }

  return { cau, biLoc };
}

module.exports = { dauDocSoTayBacSau, doTinThanTrong, boQuyDoiCu };
