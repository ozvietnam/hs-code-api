// scripts/sinh-du-lieu-day-cay-bieu.mjs — Sinh bộ dữ liệu huấn luyện tất định cho câu cây biểu CAY_BIEU (#3099).
// Không gọi mạng, không dùng dữ liệu khách hàng thật, kiểm lọt 0 với bộ thử 1.815 ca (kiem-lot-bo-thu-3099.mjs).

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { khongDau, xayChiMucBoThu3099, kiemBanGhiLotBoThu } from './kiem-lot-bo-thu-3099.mjs';
import {
  kiemTraDuongDanRaAnToan,
  docPhienBanDuLieu,
  chonPhanTheoBam,
  sha256Hex,
} from './sinh-du-lieu-day-nhan-dang-nhom.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const { nuaCuaSo, lyDoBanGhiHong, chuanSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const {
  bacCuaNut,
  chuoiNutTuBac4,
  dungCauHoiTuGoi,
  timNhanhDanToi,
  GIA_TRI_LOI_THOAT_CAY_BIEU,
} = require('../lib/tri-thuc/bo-di-bac/cay-va-vet');
const { chuanMaBieu, laConChauBieu, conTrucTiepBieu } = require('../lib/tri-thuc/bac-bieu');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');

function docJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(GOC, relPath), 'utf8'));
}

function mod(a, b) {
  if (!b || b <= 0) return 0;
  return a - Math.floor(a / b) * b;
}

function chiSoBam(khoa, tran) {
  if (!tran || tran <= 0) return 0;
  const h = sha256Hex(khoa).slice(0, 8);
  return mod(parseInt(h, 16), tran);
}

function lamSachDoanBieu(vanBan) {
  return String(vanBan || '')
    .replace(/\s*\(SEN\)\s*$/i, '')
    .replace(/^[-\s]+/, '')
    .replace(/[:;,\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function ghepMoTaBieuTuMa8(ma8) {
  const chuoi = chuoiNutTuBac4(ma8);
  if (!chuoi.length) return '';
  const doan = [];
  for (const nutId of chuoi) {
    const sach = lamSachDoanBieu(chu(nutId));
    if (sach && sach !== doan[doan.length - 1]) doan.push(sach);
  }
  return doan.join('; ');
}

function taoBoDemCay(taxMap, gopBacCay) {
  const cacheCauHoi = new Map();
  const nhanhReTheoNhom4 = new Map();
  const nhom4ReTheoChuong = new Map();
  const tatCaNhom4ReSet = new Set();

  const layCauHoi = (nutId) => {
    const key = `${nutId}|${gopBacCay}`;
    if (cacheCauHoi.has(key)) return cacheCauHoi.get(key);
    const luaChon = conTrucTiepBieu(nutId)
      .filter((id) => chu(id) != null)
      .map((id) => ({ id, chu: chu(id) }));
    if (luaChon.length < 2) {
      cacheCauHoi.set(key, null);
      return null;
    }
    const ds = dungCauHoiTuGoi(
      { nut: nutId, luaChon },
      '',
      null,
      { gopBacCay, loiThoatCayBieu: true },
    );
    const q = ds[0] || null;
    if (!q || !Array.isArray(q.luaChon) || q.luaChon.length < 3) {
      cacheCauHoi.set(key, null);
      return null;
    }
    const cuoi = q.luaChon[q.luaChon.length - 1];
    if (!cuoi || cuoi.value !== GIA_TRI_LOI_THOAT_CAY_BIEU || cuoi.phuDinhNhanh !== true) {
      cacheCauHoi.set(key, null);
      return null;
    }
    cacheCauHoi.set(key, q);
    return q;
  };

  const nutDaDuyet = new Set();
  for (const ma8 of Object.keys(taxMap).sort()) {
    if (!/^\d{8}$/.test(ma8) || ma8.startsWith('98')) continue;
    const chuoi = chuoiNutTuBac4(ma8);
    const h4 = ma8.slice(0, 4);
    const ch2 = ma8.slice(0, 2);
    for (let i = 0; i < chuoi.length - 1; i += 1) {
      const nut = chuoi[i];
      if (nutDaDuyet.has(nut)) continue;
      nutDaDuyet.add(nut);
      const q = layCauHoi(nut);
      if (!q) continue;
      if (!nhanhReTheoNhom4.has(h4)) nhanhReTheoNhom4.set(h4, []);
      nhanhReTheoNhom4.get(h4).push(nut);
      if (nut === `bieu:${h4}`) {
        tatCaNhom4ReSet.add(h4);
        if (!nhom4ReTheoChuong.has(ch2)) nhom4ReTheoChuong.set(ch2, new Set());
        nhom4ReTheoChuong.get(ch2).add(h4);
      }
    }
  }

  for (const [h4, arr] of nhanhReTheoNhom4.entries()) arr.sort();
  const nhom4TheoChuong = new Map();
  for (const [ch2, s] of nhom4ReTheoChuong.entries()) {
    nhom4TheoChuong.set(ch2, [...s].sort());
  }

  return {
    layCauHoi,
    nhanhReTheoNhom4,
    nhom4TheoChuong,
    tatCaNhom4Re: [...tatCaNhom4ReSet].sort(),
  };
}

function taoBanDoXungDot(conflictsRaw) {
  const theoNhom4 = new Map();
  const them = (a4, b4) => {
    if (!/^\d{4}$/.test(a4) || !/^\d{4}$/.test(b4) || a4 === b4) return;
    if (!theoNhom4.has(a4)) theoNhom4.set(a4, new Set());
    theoNhom4.get(a4).add(b4);
  };
  const giaTri = Array.isArray(conflictsRaw) ? conflictsRaw : Object.values(conflictsRaw || {});
  for (const entry of giaTri) {
    const hs = String(entry?.hsCode || '').replace(/\D/g, '');
    if (hs.length < 4 || hs.startsWith('98')) continue;
    const h4 = hs.slice(0, 4);
    for (const c of Array.isArray(entry?.confusedWith) ? entry.confusedWith : []) {
      const cSo = String(c || '').replace(/\D/g, '');
      if (cSo.length < 4 || cSo.startsWith('98')) continue;
      const c4 = cSo.slice(0, 4);
      them(h4, c4);
      them(c4, h4);
    }
  }
  const ketQua = new Map();
  for (const [k, s] of theoNhom4.entries()) ketQua.set(k, [...s].sort());
  return ketQua;
}

function thuThapUngVienBieuThue(taxMap, chiMucBoThu, gioiHan = 0) {
  const ds = [];
  const maList = Object.keys(taxMap).filter((k) => /^\d{8}$/.test(k) && !k.startsWith('98')).sort();
  for (const maDung of maList) {
    if (chu(`bieu:${maDung}`) == null) continue;
    const moTa = ghepMoTaBieuTuMa8(maDung);
    if (!moTa) continue;
    const nguonId = `tax:${maDung}`;
    if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa }, chiMucBoThu)) continue;
    const canonicalKey = khongDau(moTa);
    if (!canonicalKey) continue;
    ds.push({
      nguon: 'bieu_thue',
      nguonId,
      moTa,
      maDung,
      nhomDung: maDung.slice(0, 4),
      canonicalKey,
    });
    if (gioiHan > 0 && ds.length >= gioiHan) break;
  }
  return ds;
}

export const RE_LOI_CHUA_TACH = /(?:chưa tách được mô tả|(?:không|chưa) có (?:data|dữ liệu|thông tin) mô tả|hàng hóa theo thông báo)/iu;

export function lamSachMoTaTienLe(raw) {
  return String(raw == null ? '' : raw)
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-\s•–—]+/, '')
    .replace(/^tờ khai hải quan[ \t]*:[ \t]*/iu, '')
    .replace(/^[-\s•–—]+/, '')
    .trim();
}

export function thuThapUngVienTienLe(taxMap, precedentsRaw, chiMucBoThu, gioiHan = 0) {
  const theoMoTa = new Map();
  const maList = Object.keys(precedentsRaw || {}).sort();
  for (const maDung of maList) {
    const arr = precedentsRaw[maDung];
    if (!/^\d{8}$/.test(maDung) || maDung.startsWith('98') || !taxMap[maDung]) continue;
    if (chu(`bieu:${maDung}`) == null || !Array.isArray(arr)) continue;
    for (const o of arr) {
      if (!o || lyDoBanGhiHong(o)) continue;
      const so = chuanSoThongBao(o.tbTchqNumber);
      if (!so || nuaCuaSo(so) !== 'DUC') continue;
      const moTaTho = String(o.productName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
      if (RE_LOI_CHUA_TACH.test(moTaTho)) continue;
      const moTa = lamSachMoTaTienLe(moTaTho);
      if (moTa.length < 12 || RE_LOI_CHUA_TACH.test(moTa)) continue;
      const canonicalKey = khongDau(moTa);
      if (!canonicalKey) continue;
      const nguonId = `tb:${so}`;
      if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa }, chiMucBoThu)) continue;
      if (moTaTho !== moTa && kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: moTaTho }, chiMucBoThu)) continue;
      if (!theoMoTa.has(canonicalKey)) {
        theoMoTa.set(canonicalKey, { maSet: new Set(), ds: [] });
      }
      const nhom = theoMoTa.get(canonicalKey);
      nhom.maSet.add(maDung);
      nhom.ds.push({
        nguon: 'tien_le',
        nguonId,
        moTa,
        maDung,
        nhomDung: maDung.slice(0, 4),
        canonicalKey,
      });
    }
  }
  const ungVienTho = [];
  for (const nhom of theoMoTa.values()) {
    if (nhom.maSet.size !== 1) continue;
    nhom.ds.sort((a, b) => a.nguonId.localeCompare(b.nguonId));
    ungVienTho.push(nhom.ds[0]);
  }
  ungVienTho.sort((a, b) => (
    a.maDung.localeCompare(b.maDung)
    || a.nguonId.localeCompare(b.nguonId)
    || a.canonicalKey.localeCompare(b.canonicalKey)
  ));
  return gioiHan > 0 ? ungVienTho.slice(0, gioiHan) : ungVienTho;
}

function laNutHopLeLamMauAm(nutAm, qAm, maDung) {
  if (!nutAm || !qAm) return false;
  const dichId = `bieu:${maDung}`;
  if (nutAm === dichId || laConChauBieu(nutAm, dichId)) return false;
  const maNut = chuanMaBieu(nutAm);
  if (!maNut) return false;
  if (!maNut.includes(':td') && maDung.startsWith(maNut)) return false;
  const ans = timNhanhDanToi(qAm.luaChon.map((o) => ({ id: o.value })), maDung);
  if (ans !== null) return false;
  for (const o of qAm.luaChon) {
    if (o.phuDinhNhanh) continue;
    for (const g of Array.isArray(o.giu) ? o.giu : []) {
      const m = String(g || '').trim();
      if (!m) continue;
      if (m.includes(':td')) {
        if (laConChauBieu(`bieu:${m}`, dichId)) return false;
      } else if (maDung.startsWith(m)) {
        return false;
      }
    }
  }
  return true;
}

function chonNutAmChoUngVien(uv, daDungNut, soCanLay, boDemCay, xungDotTheoNhom4) {
  if (soCanLay <= 0) return [];
  const ketQua = [];
  const h4 = uv.nhomDung;
  const ch2 = h4.slice(0, 2);

  // 1. Ưu tiên nhánh con anh em cùng nhóm 4 số (nhưng khác nhánh chứa mã đúng) — ca bẫy khó nhất
  const nhanhCungNhom = (boDemCay.nhanhReTheoNhom4.get(h4) || []).filter(
    (nut) => nut !== `bieu:${h4}` && !daDungNut.has(nut),
  );
  if (nhanhCungNhom.length > 0) {
    const start = chiSoBam(`${uv.canonicalKey}:nhanh`, nhanhCungNhom.length);
    for (let i = 0; i < nhanhCungNhom.length; i += 1) {
      const nutAm = nhanhCungNhom[mod(start + i, nhanhCungNhom.length)];
      const qAm = boDemCay.layCauHoi(nutAm);
      if (laNutHopLeLamMauAm(nutAm, qAm, uv.maDung)) {
        daDungNut.add(nutAm);
        ketQua.push({ nut: nutAm, q: qAm, loaiMauAm: 'NHANH_KHAC' });
        break;
      }
    }
  }

  if (ketQua.length >= soCanLay) return ketQua;

  // 2. Nhóm 4 số lân cận / xung đột (D2: hàng của nhóm khác -> KHONG_MUC_NAO_DUNG)
  const ungVienNhomKhac = [];
  const daXetH4 = new Set([h4]);
  const themH4 = (khacH4) => {
    if (!khacH4 || daXetH4.has(khacH4)) return;
    daXetH4.add(khacH4);
    ungVienNhomKhac.push(khacH4);
  };

  for (const c4 of xungDotTheoNhom4.get(h4) || []) themH4(c4);

  const cungChuong = (boDemCay.nhom4TheoChuong.get(ch2) || [])
    .filter((x) => x !== h4)
    .sort((a, b) => Math.abs(Number(a) - Number(h4)) - Math.abs(Number(b) - Number(h4)) || a.localeCompare(b));
  if (cungChuong.length > 0) {
    const offset = chiSoBam(`${uv.canonicalKey}:chuong`, Math.min(cungChuong.length, 6));
    for (let i = 0; i < cungChuong.length; i += 1) {
      themH4(cungChuong[mod(offset + i, cungChuong.length)]);
    }
  }

  const tatCa = boDemCay.tatCaNhom4Re;
  if (tatCa.length > 1 && ungVienNhomKhac.length < soCanLay + 2) {
    const startAll = chiSoBam(`${uv.canonicalKey}:toan_bo`, tatCa.length);
    for (let i = 0; i < Math.min(tatCa.length, 16); i += 1) {
      themH4(tatCa[mod(startAll + i, tatCa.length)]);
    }
  }

  for (const h4Am of ungVienNhomKhac) {
    if (ketQua.length >= soCanLay) break;
    const nutAm = `bieu:${h4Am}`;
    if (daDungNut.has(nutAm)) continue;
    const qAm = boDemCay.layCauHoi(nutAm);
    if (!laNutHopLeLamMauAm(nutAm, qAm, uv.maDung)) continue;
    daDungNut.add(nutAm);
    ketQua.push({ nut: nutAm, q: qAm, loaiMauAm: 'NHOM_KHAC' });
  }

  return ketQua;
}

function taoBanGhi({ uv, tag, phienBanDuLieu, nut, q, dapAn, laDapAnAm, loaiMauAm, phan }) {
  const hashId = sha256Hex(`${uv.nguonId}|${uv.maDung}|${uv.canonicalKey}`).slice(0, 16);
  return {
    id: `${uv.nguon}:${hashId}:${tag}`,
    nguon: uv.nguon,
    nguonId: uv.nguonId,
    phienBanDuLieu,
    loaiCau: 'CAY_BIEU',
    moTa: uv.moTa,
    maDung: uv.maDung,
    nhomDung: uv.nhomDung,
    nut,
    bacNut: bacCuaNut(nut),
    khoa: q.khoa,
    noiDung: q.noiDung,
    luaChon: q.luaChon.map((o) => {
      let giu = Array.isArray(o.giu) && o.giu.length ? o.giu : [];
      if (!giu.length && !o.phuDinhNhanh) {
        const maOpt = chuanMaBieu(o.value);
        if (maOpt) giu = [maOpt];
      }
      return {
        value: o.value,
        labelVi: o.labelVi,
        ...(o.phuDinhNhanh ? { phuDinhNhanh: true } : {}),
        giu,
      };
    }),
    dapAn,
    laDapAnAm,
    loaiMauAm: loaiMauAm || null,
    phan,
  };
}

/** Gom cụm chia train/val/holdout theo nhóm 4 số (`nhomDung`) hợp nhất với `canonicalKey`, tránh rò mã anh em và rò mô tả chéo phần. */
export function ganPhanTheoCumNhom(ungVienList) {
  const n = ungVienList.length;
  const phanTheoChiSo = new Map();
  if (n === 0) return phanTheoChiSo;

  const cha = Array.from({ length: n }, (_, i) => i);
  const tim = (x) => {
    let r = x;
    while (cha[r] !== r) r = cha[r];
    let cur = x;
    while (cur !== r) {
      const nx = cha[cur];
      cha[cur] = r;
      cur = nx;
    }
    return r;
  };
  const hop = (a, b) => {
    const ra = tim(a);
    const rb = tim(b);
    if (ra !== rb) cha[rb] = ra;
  };

  const theoKhoa = new Map();
  const noiKhoa = (k, idx) => {
    if (!k) return;
    if (theoKhoa.has(k)) hop(theoKhoa.get(k), idx);
    else theoKhoa.set(k, idx);
  };

  for (let i = 0; i < n; i += 1) {
    const uv = ungVienList[i];
    noiKhoa(`nhom:${uv.nhomDung}`, i);
    noiKhoa(`mk:${uv.canonicalKey}`, i);
  }

  const nhomNhoNhatTheoGoc = new Map();
  for (let i = 0; i < n; i += 1) {
    const r = tim(i);
    const h4 = ungVienList[i].nhomDung;
    if (!nhomNhoNhatTheoGoc.has(r) || h4 < nhomNhoNhatTheoGoc.get(r)) {
      nhomNhoNhatTheoGoc.set(r, h4);
    }
  }

  for (let i = 0; i < n; i += 1) {
    const nhomGoc = nhomNhoNhatTheoGoc.get(tim(i));
    phanTheoChiSo.set(i, chonPhanTheoBam(`cum:${nhomGoc}`));
  }
  return phanTheoChiSo;
}

export function sinhDuLieuCayBieu(tuyChon = {}) {
  const kqRa = kiemTraDuongDanRaAnToan(tuyChon.ra || '');
  if (!kqRa.ok) throw new Error(kqRa.lyDo || 'Duong dan --ra khong hop le');
  const outDir = kqRa.absOut;
  const gioiHanBieu = Number.isFinite(tuyChon.gioiHanBieu) ? Math.max(0, Math.floor(tuyChon.gioiHanBieu)) : 0;
  const gioiHanTienLe = Number.isFinite(tuyChon.gioiHanTienLe) ? Math.max(0, Math.floor(tuyChon.gioiHanTienLe)) : 0;
  const gopBacCay = Number.isFinite(tuyChon.gopBacCay) ? Math.max(0, Math.floor(tuyChon.gopBacCay)) : 12;
  const mauAmMoiCa = Number.isFinite(tuyChon.mauAmMoiCa) ? Math.max(0, Math.floor(tuyChon.mauAmMoiCa)) : 2;

  const taxMap = docJson('data/tax.json');
  const precedentsRaw = docJson('data/precedents.json');
  const conflictsRaw = docJson('data/conflicts.json');
  const phienBanDuLieu = docPhienBanDuLieu();
  const chiMucBoThu = xayChiMucBoThu3099();
  const boDemCay = taoBoDemCay(taxMap, gopBacCay);
  const xungDotTheoNhom4 = taoBanDoXungDot(conflictsRaw);

  const uvBieu = thuThapUngVienBieuThue(taxMap, chiMucBoThu, gioiHanBieu);
  const uvTienLe = thuThapUngVienTienLe(taxMap, precedentsRaw, chiMucBoThu, gioiHanTienLe);
  const tatCaUngVien = [...uvBieu, ...uvTienLe];

  const banGhiRaw = [];
  const phanTheoChiSo = ganPhanTheoCumNhom(tatCaUngVien);
  let soDuongBoQuaKhongCoNhanh = 0;

  for (let idxUv = 0; idxUv < tatCaUngVien.length; idxUv += 1) {
    const uv = tatCaUngVien[idxUv];
    const phan = phanTheoChiSo.get(idxUv);

    const chuoi = chuoiNutTuBac4(uv.maDung);
    const daDungNut = new Set();
    let stepIdx = 0;

    for (let i = 0; i < chuoi.length - 1; i += 1) {
      const nut = chuoi[i];
      const q = boDemCay.layCauHoi(nut);
      if (!q) continue;
      const ans = timNhanhDanToi(q.luaChon.map((o) => ({ id: o.value })), uv.maDung);
      if (!ans || ans === GIA_TRI_LOI_THOAT_CAY_BIEU) continue;
      daDungNut.add(nut);
      banGhiRaw.push(taoBanGhi({
        uv,
        tag: `b${stepIdx}`,
        phienBanDuLieu,
        nut,
        q,
        dapAn: ans,
        laDapAnAm: false,
        loaiMauAm: null,
        phan,
      }));
      stepIdx += 1;
    }
    if (stepIdx === 0) soDuongBoQuaKhongCoNhanh += 1;

    const dsAm = chonNutAmChoUngVien(uv, daDungNut, mauAmMoiCa, boDemCay, xungDotTheoNhom4);
    for (let j = 0; j < dsAm.length; j += 1) {
      const m = dsAm[j];
      banGhiRaw.push(taoBanGhi({
        uv,
        tag: `a${j}`,
        phienBanDuLieu,
        nut: m.nut,
        q: m.q,
        dapAn: GIA_TRI_LOI_THOAT_CAY_BIEU,
        laDapAnAm: true,
        loaiMauAm: m.loaiMauAm,
        phan,
      }));
    }
  }

  // Bảo đảm id duy nhất tuyệt đối nếu hai nguồn trùng canonicalKey cùng mã đích
  const banGhi = [];
  const idDaCo = new Set();
  for (const r of banGhiRaw) {
    if (idDaCo.has(r.id)) continue;
    idDaCo.add(r.id);
    banGhi.push(r);
  }
  banGhi.sort((a, b) => a.id.localeCompare(b.id));

  const theoPhan = { train: [], val: [], holdout: [] };
  const theoNguon = { bieu_thue: 0, tien_le: 0 };
  const theoBacNut = {};
  const theoDapAn = { CHON_NHANH: 0, [GIA_TRI_LOI_THOAT_CAY_BIEU]: 0 };
  const theoLoaiMauAm = { NHANH_KHAC: 0, NHOM_KHAC: 0 };
  const tapMa8 = new Set();
  const tapNhom4 = new Set();
  const tapNutHoi = new Set();

  for (const r of banGhi) {
    theoPhan[r.phan].push(r);
    theoNguon[r.nguon] = (theoNguon[r.nguon] || 0) + 1;
    const bKey = String(r.bacNut ?? 'khac');
    theoBacNut[bKey] = (theoBacNut[bKey] || 0) + 1;
    if (r.laDapAnAm) {
      theoDapAn[GIA_TRI_LOI_THOAT_CAY_BIEU] += 1;
      if (r.loaiMauAm) theoLoaiMauAm[r.loaiMauAm] = (theoLoaiMauAm[r.loaiMauAm] || 0) + 1;
    } else {
      theoDapAn.CHON_NHANH += 1;
    }
    tapMa8.add(r.maDung);
    tapNhom4.add(r.nhomDung);
    tapNutHoi.add(r.nut);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const ghiJsonl = (tenTep, ds) => {
    const duongDan = path.join(outDir, tenTep);
    const noiDung = ds.map((x) => JSON.stringify(x)).join('\n') + (ds.length ? '\n' : '');
    fs.writeFileSync(duongDan, noiDung, 'utf8');
    return sha256Hex(noiDung);
  };

  const shaAll = ghiJsonl('all.jsonl', banGhi);
  const shaTrain = ghiJsonl('train.jsonl', theoPhan.train);
  const shaVal = ghiJsonl('val.jsonl', theoPhan.val);
  const shaHoldout = ghiJsonl('holdout.jsonl', theoPhan.holdout);

  const manifest = {
    phienBanKichBan: 'sinh-du-lieu-day-cay-bieu@1',
    phienBanDuLieu,
    chiaPhanTheo: 'cum_nhomDung',
    cauHinh: {
      gopBacCay,
      loiThoatCayBieu: true,
      mauAmMoiCa,
      gioiHanBieu,
      gioiHanTienLe,
    },
    ungVienDaChon: {
      bieu_thue: uvBieu.length,
      tien_le: uvTienLe.length,
      tong: tatCaUngVien.length,
    },
    soUngVienChiCo1La8So: soDuongBoQuaKhongCoNhanh,
    tongViDu: banGhi.length,
    soMa8KhacNhau: tapMa8.size,
    soNhomDungKhacNhau: tapNhom4.size,
    soNutHoiKhacNhau: tapNutHoi.size,
    theoPhan: {
      train: theoPhan.train.length,
      val: theoPhan.val.length,
      holdout: theoPhan.holdout.length,
    },
    theoNguon,
    theoBacNut,
    theoDapAn,
    theoLoaiMauAm,
    sha256: {
      all: shaAll,
      train: shaTrain,
      val: shaVal,
      holdout: shaHoldout,
    },
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { outDir, manifest };
}

function docThamSoCli(argv) {
  const kq = {
    ra: '',
    gioiHanBieu: 0,
    gioiHanTienLe: 0,
    gopBacCay: 12,
    mauAmMoiCa: 2,
    json: false,
  };
  for (const a of argv) {
    if (a.startsWith('--ra=')) kq.ra = a.slice('--ra='.length);
    else if (a.startsWith('--gioi-han-bieu=')) kq.gioiHanBieu = Number(a.slice('--gioi-han-bieu='.length));
    else if (a.startsWith('--gioi-han-tien-le=')) kq.gioiHanTienLe = Number(a.slice('--gioi-han-tien-le='.length));
    else if (a.startsWith('--gop-bac-cay=')) kq.gopBacCay = Number(a.slice('--gop-bac-cay='.length));
    else if (a.startsWith('--mau-am-moi-ca=')) kq.mauAmMoiCa = Number(a.slice('--mau-am-moi-ca='.length));
    else if (a === '--json') kq.json = true;
  }
  return kq;
}

function main() {
  const t0 = Date.now();
  const thamSo = docThamSoCli(process.argv.slice(2));
  try {
    const kq = sinhDuLieuCayBieu(thamSo);
    const out = {
      outDir: kq.outDir,
      elapsedMs: Date.now() - t0,
      manifest: kq.manifest,
    };
    if (thamSo.json) {
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(
        `sinh-du-lieu-day-cay-bieu: out=${kq.outDir} tongViDu=${kq.manifest.tongViDu} `
        + `duong=${kq.manifest.theoDapAn.CHON_NHANH} amD2=${kq.manifest.theoDapAn[GIA_TRI_LOI_THOAT_CAY_BIEU]} `
        + `ma8=${kq.manifest.soMa8KhacNhau} train=${kq.manifest.theoPhan.train} val=${kq.manifest.theoPhan.val} `
        + `holdout=${kq.manifest.theoPhan.holdout} (${out.elapsedMs}ms)`,
      );
    }
  } catch (err) {
    console.error(`LOI: ${err && err.message ? err.message : String(err)}`);
    process.exit(2);
  }
}

const laDiemVaoChinh = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (laDiemVaoChinh) {
  main();
}
