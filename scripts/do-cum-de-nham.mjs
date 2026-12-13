#!/usr/bin/env node
// scripts/do-cum-de-nham.mjs — Thẻ #3010 Phần B: Gom cặp nhóm thiếu câu hỏi S8 thành cụm dễ nhầm và đối chiếu bảng cạnh.
//
// Khai báo phạm vi đo:
//   - Số đo là thống kê trên kho thông báo phân loại (nửa thu sạch, kênh tiền lệ tắt); KHÔNG phải thước đo trên dữ liệu khách.
//   - Chỉ đọc trong bộ nhớ, KHÔNG ghi vào data/, KHÔNG dựng đồ thị hay cạnh mới, KHÔNG gọi LLM, 0 lượt mạng.
//   - KHÔNG dùng cụm để chọn hay xếp nhóm trên bất kỳ đường nào (Luật L3); KHÔNG đề xuất chữ câu hỏi mới (Luật L2).
// Dùng: node scripts/do-cum-de-nham.mjs [--buoc=4] [--n=5] [--nguon=SO_TAY,SOI_TRUC] [--k-cum=5] [--json]
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { thuThapCanhDo } from './do-phu-cau-hoi.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { dungCanhNgang } = require('../lib/do-thi/dung-bang-canh');
const { loadSoTay } = require('../lib/so-tay-gates');
const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { rangBuocCuaNhom } = require('../lib/tri-thuc/soi-truc');

const UU_TIEN_LOAI = ['C7', 'C5', 'LOAI_TRU', 'C6', 'C16', 'C17', 'C8'];

export function sachPhanTram(s) {
  return String(s == null ? '' : s).replace(/\x25/g, ' phần trăm');
}

export function soViet(n) {
  const x = Math.trunc(Number(n) || 0);
  const am = x < 0 ? '-' : '';
  return `${am}${String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function tyLePhanTram(tu, mau) {
  if (!mau) return '0,0 phần trăm';
  return `${((Number(tu) * 100) / Number(mau)).toFixed(1).replace('.', ',')} phần trăm`;
}

function thanhMap(m) {
  if (m instanceof Map) return m;
  if (m && typeof m === 'object') return new Map(Object.entries(m));
  return new Map();
}

function sapKhoaObj(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
}

const chuanChu = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const chuanNhom4 = (v) => {
  const d = String(v == null ? '' : v).replace(/\D/g, '');
  return d.length >= 4 ? d.slice(0, 4) : null;
};
const nhomTrong = (v) => [...new Set(String(Array.isArray(v) ? v.join(' ') : v || '').match(/\d{2}\.?\d{2}/g) || [])]
  .map((x) => x.replace(/\D/g, '').slice(0, 4));
const hangBac = (b) => {
  const n = Number(b);
  return Number.isFinite(n) ? n : 99;
};
const hangLoai = (l) => {
  const i = UU_TIEN_LOAI.indexOf(String(l));
  return i < 0 ? 99 : i;
};
const soSanhChuoi = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function chuanCap(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function xepCapThieuGiam(mapThieu) {
  return [...mapThieu.entries()].sort((a, b) => (b[1] - a[1]) || soSanhChuoi(a[0], b[0]));
}

// ── Mục 1: Tổng hợp số đo cặp cạnh ──────────────────────────────────────────────────────────────────
export function tongHopCanhDo(kqDo) {
  const tk = (kqDo && kqDo.thongKe) || {};
  const mapThieu = thanhMap(kqDo && kqDo.capThieu);
  const mapCanhDo = thanhMap(kqDo && kqDo.canhDo);
  let soCapLuonTachDuoc = 0;
  let soCapTachMotPhan = 0;
  let soCapChuaTachHoanToan = 0;
  for (const muc of mapCanhDo.values()) {
    if (muc && muc.daCoCauTach) soCapLuonTachDuoc += 1;
    else if (muc && muc.tachMotPhan) soCapTachMotPhan += 1;
    else soCapChuaTachHoanToan += 1;
  }
  let tongCaChuaTach = 0;
  for (const v of mapThieu.values()) tongCaChuaTach += Number(v) || 0;
  return {
    buoc: Number(kqDo && kqDo.buoc) || 4,
    n: Number(kqDo && kqDo.n) || 5,
    nguon: [...((kqDo && kqDo.nguon) || [])],
    ca: Number(tk.ca) || 0,
    dungTrongN: Number(tk.dungTrongN) || 0,
    coCau: Number(tk.coCau) || 0,
    coCauDungNhomDung: Number(tk.coCauDungNhomDung) || 0,
    capDoiThu: Number(tk.capDoiThu) || 0,
    capCoCauTach: Number(tk.capCoCauTach) || 0,
    capChuaCoCauTach: (Number(tk.capDoiThu) || 0) - (Number(tk.capCoCauTach) || 0),
    tachHet: Number(tk.tachHet) || 0,
    tongCauHoiDuoc: Number(tk.tongCauHoiDuoc) || 0,
    soCapPhanBiet: mapCanhDo.size,
    soCapLuonTachDuoc,
    soCapTachMotPhan,
    soCapChuaTachHoanToan,
    soCapCoCaChuaTach: mapThieu.size,
    tongCaChuaTach,
    theoNguon: sapKhoaObj((kqDo && kqDo.theoNguon) || {}),
    biLoc: sapKhoaObj((kqDo && kqDo.biLoc) || {}),
  };
}

// ── Mục 2: Đối chiếu bảng cạnh ──────────────────────────────────────────────────────────────────────
/** Ánh xạ cạnh nối hai nhóm 4 số khác nhau sang Map<"a|b", edge[]>. Bỏ đích chương 2 số / phần / cùng nhóm. */
export function anhXaCanhNgangTheoCap(canhNgang) {
  const map = new Map();
  for (const e of Array.isArray(canhNgang) ? canhNgang : []) {
    if (!e) continue;
    const tuStr = String(e.tu || '');
    const toiStr = String(e.toi || '');
    if (!/^\d{4}/.test(tuStr) || !/^\d{4}/.test(toiStr)) continue;
    const h1 = tuStr.slice(0, 4);
    const h2 = toiStr.slice(0, 4);
    if (h1 === h2) continue;
    const cap = chuanCap(h1, h2);
    let ds = map.get(cap);
    if (!ds) {
      ds = [];
      map.set(cap, ds);
    }
    ds.push(e);
  }
  return map;
}

export function doiChieuBangCanh(capThieu, canhNgang = null) {
  const mapThieu = thanhMap(capThieu);
  const dsCanh = canhNgang === null ? dungCanhNgang() : canhNgang;
  const canhTheoCap = anhXaCanhNgangTheoCap(dsCanh);

  const daCo = { soCanhDo: 0, soCa: 0, topCap: [] };
  const chuaCo = { soCanhDo: 0, soCa: 0, topCap: [] };
  const demLoaiBac = new Map();
  const demRoiNhau = new Map();
  const dsDaCo = [];
  const dsChuaCo = [];

  for (const [cap, soCaRaw] of xepCapThieuGiam(mapThieu)) {
    const soCa = Number(soCaRaw) || 0;
    const edges = canhTheoCap.get(cap);
    if (!edges || edges.length === 0) {
      chuaCo.soCanhDo += 1;
      chuaCo.soCa += soCa;
      dsChuaCo.push({ cap, soCa });
      continue;
    }
    daCo.soCanhDo += 1;
    daCo.soCa += soCa;

    // 1) Đếm theo từng cặp (loai, bac) có mặt (không cộng trùng khi một cặp có nhiều cạnh cùng (loai, bac))
    const tapLoaiBac = new Map();
    for (const e of edges) {
      const loai = String(e.loai || 'KHAC');
      const bac = Number.isFinite(Number(e.bac)) ? Number(e.bac) : 99;
      const khoa = `${loai}|${bac}`;
      if (!tapLoaiBac.has(khoa)) tapLoaiBac.set(khoa, { loai, bac });
    }
    for (const [khoa, { loai, bac }] of tapLoaiBac.entries()) {
      let muc = demLoaiBac.get(khoa);
      if (!muc) {
        muc = { loai, bac, soCanhDo: 0, soCa: 0 };
        demLoaiBac.set(khoa, muc);
      }
      muc.soCanhDo += 1;
      muc.soCa += soCa;
    }

    // 2) Phân loại rời nhau theo (bacTotNhat: 1 < 2 < 4, loaiUuTien: C7 > C5 > LOAI_TRU > C6 > C16 > C17 > C8)
    const xepLB = [...tapLoaiBac.values()].sort(
      (x, y) => (hangBac(x.bac) - hangBac(y.bac)) || (hangLoai(x.loai) - hangLoai(y.loai)) || soSanhChuoi(x.loai, y.loai),
    );
    const totNhat = xepLB[0];
    const khoaRN = `${totNhat.bac}|${totNhat.loai}`;
    let mucRN = demRoiNhau.get(khoaRN);
    if (!mucRN) {
      mucRN = { bacTotNhat: totNhat.bac, loaiUuTien: totNhat.loai, soCanhDo: 0, soCa: 0 };
      demRoiNhau.set(khoaRN, mucRN);
    }
    mucRN.soCanhDo += 1;
    mucRN.soCa += soCa;

    dsDaCo.push({
      cap,
      soCa,
      bacTotNhat: totNhat.bac,
      loaiUuTien: totNhat.loai,
      cacLoaiBac: xepLB.map((x) => `${x.loai}(b${x.bac})`),
    });
  }

  const theoLoaiBac = [...demLoaiBac.values()].sort(
    (x, y) => (hangBac(x.bac) - hangBac(y.bac)) || (hangLoai(x.loai) - hangLoai(y.loai)) || soSanhChuoi(x.loai, y.loai),
  );
  const phanLoaiRoiNhau = [...demRoiNhau.values()].sort(
    (x, y) => (hangBac(x.bacTotNhat) - hangBac(y.bacTotNhat))
      || (hangLoai(x.loaiUuTien) - hangLoai(y.loaiUuTien))
      || soSanhChuoi(x.loaiUuTien, y.loaiUuTien),
  );
  daCo.topCap = dsDaCo.slice(0, 15);
  chuaCo.topCap = dsChuaCo.slice(0, 15);

  return {
    tongCapThieu: mapThieu.size,
    tongCaChuaTach: daCo.soCa + chuaCo.soCa,
    daCoCanh: { ...daCo, theoLoaiBac, phanLoaiRoiNhau },
    chuaCoCanh: chuaCo,
  };
}

// ── Chẩn đoán ưu tiên đầu đọc Phần A (chỉ đọc) ───────────────────────────────────────────────────────
function quetTapJsonDeQuy(thuMuc) {
  const ra = [];
  if (!fs.existsSync(thuMuc)) return ra;
  const di = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => soSanhChuoi(a.name, b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) di(p);
      else if (e.name.endsWith('.json')) ra.push(p);
    }
  };
  di(thuMuc);
  return ra;
}

function docCapLopDiBang(thuMucGoc = GOC) {
  const tapTach = new Set();
  const tapCungCau = new Set();
  const gocLdb = path.join(thuMucGoc, 'data/ho-so-ma/lop-di-bang');
  if (!fs.existsSync(gocLdb)) return { tapTach, tapCungCau };
  for (const ten of fs.readdirSync(gocLdb).sort()) {
    const p = path.join(gocLdb, ten, 'cau-khach.jsonl');
    if (!fs.existsSync(p)) continue;
    const dong = fs.readFileSync(p, 'utf8').split(/\r?\n/).filter((l) => l.trim());
    for (const l of dong) {
      let obj;
      try { obj = JSON.parse(l); } catch { continue; }
      const lcs = Array.isArray(obj.luaChon) ? obj.luaChon : [];
      const theoNhom = new Map();
      for (const lc of lcs) {
        const m = /^bieu:(\d{4})/.exec(String((lc && lc.nut) || ''));
        if (!m) continue;
        const h = m[1];
        const nhan = chuanChu(lc.nhan);
        if (!theoNhom.has(h)) theoNhom.set(h, new Set());
        theoNhom.get(h).add(nhan);
      }
      const dsH = [...theoNhom.keys()].sort();
      for (let i = 0; i < dsH.length; i += 1) {
        for (let j = i + 1; j < dsH.length; j += 1) {
          const cap = `${dsH[i]}|${dsH[j]}`;
          tapCungCau.add(cap);
          const n1 = [...theoNhom.get(dsH[i])];
          const n2 = [...theoNhom.get(dsH[j])];
          const coNhanhKhac = n1.some((x) => !theoNhom.get(dsH[j]).has(x)) || n2.some((y) => !theoNhom.get(dsH[i]).has(y));
          if (coNhanhKhac) tapTach.add(cap);
        }
      }
    }
  }
  return { tapTach, tapCungCau };
}

function docCapBangQuyetDinh(thuMucGoc = GOC) {
  const tap = new Set();
  const themTuTapNhom = (nhomSet) => {
    const ds = [...nhomSet].sort();
    for (let i = 0; i < ds.length; i += 1) {
      for (let j = i + 1; j < ds.length; j += 1) tap.add(`${ds[i]}|${ds[j]}`);
    }
  };
  const ctPath = path.join(thuMucGoc, 'data/conflict-tables.json');
  if (fs.existsSync(ctPath)) {
    try {
      const ct = JSON.parse(fs.readFileSync(ctPath, 'utf8'));
      for (const bang of Object.values(ct.tables || {})) {
        const hs4 = new Set();
        for (const m of Array.isArray(bang.members) ? bang.members : []) {
          const h = chuanNhom4(m);
          if (h) hs4.add(h);
        }
        for (const r of Array.isArray(bang.rules) ? bang.rules : []) {
          const h = chuanNhom4(r && (r.hs || r.hsCode || r.code));
          if (h) hs4.add(h);
        }
        themTuTapNhom(hs4);
      }
    } catch { /* bỏ qua nếu tệp lỗi */ }
  }
  for (const f of quetTapJsonDeQuy(path.join(thuMucGoc, 'data/decision-tables'))) {
    try {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      const hs4 = new Set();
      const hChinh = chuanNhom4(j && j.heading);
      if (hChinh) hs4.add(hChinh);
      for (const m of Array.isArray(j.members) ? j.members : []) {
        const h = chuanNhom4(m);
        if (h) hs4.add(h);
      }
      for (const r of Array.isArray(j.rules) ? j.rules : []) {
        const h = chuanNhom4(r && (r.hs || r.hsCode || r.code));
        if (h) hs4.add(h);
      }
      themTuTapNhom(hs4);
    } catch { /* bỏ qua nếu tệp lỗi */ }
  }
  return tap;
}

function docCapSoTayThamChieu(mapThieu, hamDocSoTay = loadSoTay) {
  const tap = new Set();
  const demSoTay = new Map();
  const lay = (h) => {
    if (!demSoTay.has(h)) {
      let s = null;
      try { s = hamDocSoTay(h); } catch { s = null; }
      demSoTay.set(h, s);
    }
    return demSoTay.get(h);
  };
  const coCauThamChieuChoCap = (chuSo, kia) => {
    const s = lay(chuSo);
    if (!s) return false;
    for (const x of Array.isArray(s.phanBiet) ? s.phanBiet : []) {
      if (!x || !x.hoi) continue;
      if (phanLoaiCau(x.hoi) !== 'THAM_CHIEU') continue;
      const co = nhomTrong(x.neuCo);
      const khong = nhomTrong(x.neuKhong);
      const chieu1 = co.includes(chuSo) && !co.includes(kia) && khong.includes(kia) && !khong.includes(chuSo);
      const chieu2 = co.includes(kia) && !co.includes(chuSo) && khong.includes(chuSo) && !khong.includes(kia);
      if (chieu1 || chieu2) return true;
    }
    for (const x of Array.isArray(s.loaiTru) ? s.loaiTru : []) {
      if (!x || !x.dieuKien) continue;
      if (!nhomTrong(x.sangNhom).includes(kia)) continue;
      if (phanLoaiCau(`Hàng có phải là "${x.dieuKien}" không?`) === 'THAM_CHIEU') return true;
    }
    return false;
  };
  for (const cap of mapThieu.keys()) {
    const [a, b] = cap.split('|');
    if (!a || !b) continue;
    if (coCauThamChieuChoCap(a, b) || coCauThamChieuChoCap(b, a)) tap.add(cap);
  }
  return tap;
}

export function doiChieuNguonPhanA(capThieu, canhNgang = null, tuyChon = {}) {
  const mapThieu = thanhMap(capThieu);
  const dsCanh = canhNgang === null ? dungCanhNgang() : canhNgang;
  const thuMucGoc = tuyChon.thuMucGoc || GOC;
  const hamDocSoTay = tuyChon.loadSoTay || loadSoTay;

  const ldb = tuyChon.capLopDiBang
    ? { tapTach: new Set(tuyChon.capLopDiBang), tapCungCau: new Set(tuyChon.capLopDiBang) }
    : docCapLopDiBang(thuMucGoc);
  const tapBqd = tuyChon.capBangQuyetDinh ? new Set(tuyChon.capBangQuyetDinh) : docCapBangQuyetDinh(thuMucGoc);
  const tapSoTayTC = tuyChon.capSoTayThamChieu ? new Set(tuyChon.capSoTayThamChieu) : docCapSoTayThamChieu(mapThieu, hamDocSoTay);

  const tapC16 = new Set();
  const tapC16Bac1 = new Set();
  for (const e of Array.isArray(dsCanh) ? dsCanh : []) {
    if (!e || e.loai !== 'C16') continue;
    const tuStr = String(e.tu || '');
    const toiStr = String(e.toi || '');
    if (!/^\d{4}/.test(tuStr) || !/^\d{4}/.test(toiStr)) continue;
    const h1 = tuStr.slice(0, 4);
    const h2 = toiStr.slice(0, 4);
    if (h1 === h2) continue;
    const cap = chuanCap(h1, h2);
    tapC16.add(cap);
    if (Number(e.bac) === 1) tapC16Bac1.add(cap);
  }

  let tongCaChuaTach = 0;
  for (const v of mapThieu.values()) tongCaChuaTach += Number(v) || 0;

  const demTap = (ten, tap, ghiChu) => {
    let soCanhDo = 0;
    let soCa = 0;
    const topCap = [];
    for (const [cap, v] of xepCapThieuGiam(mapThieu)) {
      if (!tap.has(cap)) continue;
      soCanhDo += 1;
      soCa += Number(v) || 0;
      if (topCap.length < 10) topCap.push({ cap, soCa: Number(v) || 0 });
    }
    return { ten, soCanhDo, soCa, ghiChu, topCap };
  };

  const chiTiet = {
    LOP_DI_BANG: demTap('LOP_DI_BANG', ldb.tapTach, 'cau-khach.jsonl, 2 nhánh khác nhãn'),
    LOP_DI_BANG_CUNG_CAU: demTap('LOP_DI_BANG_CUNG_CAU', ldb.tapCungCau, 'cau-khach.jsonl, bất kể trùng nhãn'),
    BANG_QUYET_DINH: demTap('BANG_QUYET_DINH', tapBqd, 'conflict-tables.json + decision-tables/'),
    BAN_DO_4SO: demTap('BAN_DO_4SO', tapC16, 'cạnh C16 (mọi bậc)'),
    BAN_DO_4SO_BAC1: demTap('BAN_DO_4SO_BAC1', tapC16Bac1, 'cạnh C16 bậc 1 (DUYET + trích nguyên văn)'),
    SO_TAY_CAU_THAM_CHIEU: demTap('SO_TAY_CAU_THAM_CHIEU', tapSoTayTC, 'câu SO_TAY bị lọc CAU_THAM_CHIEU'),
  };

  const tapHop = new Set([...ldb.tapTach, ...tapBqd, ...tapC16, ...tapSoTayTC]);
  const tapHopBac1 = new Set([...ldb.tapTach, ...tapBqd, ...tapC16Bac1, ...tapSoTayTC]);
  const hopBonNguon = demTap('HOP_BON_NGUON', tapHop, 'Hợp 4 nguồn Phần A (C16 mọi bậc)');
  const hopBonNguonBac1 = demTap('HOP_BON_NGUON_BAC1', tapHopBac1, 'Hợp 4 nguồn Phần A (chỉ C16 bậc 1)');

  const nguon = [
    chiTiet.BAN_DO_4SO,
    chiTiet.SO_TAY_CAU_THAM_CHIEU,
    chiTiet.LOP_DI_BANG,
    chiTiet.BANG_QUYET_DINH,
  ].sort((a, b) => (b.soCa - a.soCa) || (b.soCanhDo - a.soCanhDo) || soSanhChuoi(a.ten, b.ten));

  return {
    tongCapThieu: mapThieu.size,
    tongCaChuaTach,
    nguon,
    chiTiet,
    hopBonNguon,
    hopBonNguonBac1,
  };
}

// ── Mục 3: Gom cụm dễ nhầm bằng BFS tất định ─────────────────────────────────────────────────────────
export function gomCumDeNham(capThieu, canhDo = null, dsK = [3, 5, 10]) {
  const mapThieu = thanhMap(capThieu);
  const mapCanhDo = canhDo ? thanhMap(canhDo) : null;
  const dsCapThieu = [...mapThieu.entries()].map(([cap, v]) => {
    const [a, b] = cap.split('|');
    return { cap, a, b, soCa: Number(v) || 0 };
  });
  const dsCapDaTach = [];
  if (mapCanhDo) {
    for (const [cap, muc] of mapCanhDo.entries()) {
      if (!muc || muc.daCoCauTach !== true) continue;
      const [a, b] = cap.split('|');
      if (a && b && a !== b) dsCapDaTach.push({ cap, a, b });
    }
  }

  const ketQua = {};
  for (const kRaw of dsK) {
    const k = Number(kRaw);
    const ke = new Map();
    const tapDinh = new Set();
    let soCapVuotNguong = 0;
    let soCaVuotNguong = 0;
    for (const item of dsCapThieu) {
      if (item.soCa < k || !item.a || !item.b || item.a === item.b) continue;
      soCapVuotNguong += 1;
      soCaVuotNguong += item.soCa;
      tapDinh.add(item.a);
      tapDinh.add(item.b);
      if (!ke.has(item.a)) ke.set(item.a, []);
      if (!ke.has(item.b)) ke.set(item.b, []);
      ke.get(item.a).push(item.b);
      ke.get(item.b).push(item.a);
    }
    for (const dsKe of ke.values()) dsKe.sort(soSanhChuoi);
    const dinhXep = [...tapDinh].sort(soSanhChuoi);
    const daTham = new Set();
    const dsCum = [];

    for (const batDau of dinhXep) {
      if (daTham.has(batDau)) continue;
      const hang = [batDau];
      daTham.add(batDau);
      let dau = 0;
      const nhom = [];
      while (dau < hang.length) {
        const u = hang[dau];
        dau += 1;
        nhom.push(u);
        for (const w of ke.get(u) || []) {
          if (!daTham.has(w)) {
            daTham.add(w);
            hang.push(w);
          }
        }
      }
      nhom.sort(soSanhChuoi);
      const tapC = new Set(nhom);
      const soNhom = nhom.length;
      let canhVuot = 0;
      let caVuot = 0;
      let canhThieuTrong = 0;
      let caThieuTrong = 0;
      for (const item of dsCapThieu) {
        if (tapC.has(item.a) && tapC.has(item.b)) {
          canhThieuTrong += 1;
          caThieuTrong += item.soCa;
          if (item.soCa >= k) {
            canhVuot += 1;
            caVuot += item.soCa;
          }
        }
      }
      const soCapToHop = (soNhom * (soNhom - 1)) / 2;
      let soCapDaTach = 0;
      for (const dt of dsCapDaTach) {
        if (tapC.has(dt.a) && tapC.has(dt.b)) soCapDaTach += 1;
      }
      dsCum.push({
        nhom,
        soNhom,
        soCanhVuotNguong: canhVuot,
        soCaVuotNguong: caVuot,
        soCanhThieuTrongCum: canhThieuTrong,
        soCaThieuTrongCum: caThieuTrong,
        soCapToHop,
        soCapToHopChuaTach: soCapToHop - soCapDaTach,
      });
    }

    dsCum.sort(
      (x, y) => (y.soCaThieuTrongCum - x.soCaThieuTrongCum)
        || (y.soCaVuotNguong - x.soCaVuotNguong)
        || (y.soNhom - x.soNhom)
        || soSanhChuoi(x.nhom[0], y.nhom[0]),
    );

    const tongCanhThieuTrongCum = dsCum.reduce((s, c) => s + c.soCanhThieuTrongCum, 0);
    const tongCaThieuTrongCum = dsCum.reduce((s, c) => s + c.soCaThieuTrongCum, 0);
    const soNhomTrongCum = dsCum.reduce((s, c) => s + c.soNhom, 0);
    const cumLonNhatSoNhom = dsCum.reduce((m, c) => Math.max(m, c.soNhom), 0);

    ketQua[k] = {
      k,
      soCapVuotNguong,
      soCaVuotNguong,
      soCum: dsCum.length,
      soNhomTrongCum,
      tongCanhThieuTrongCum,
      tongCaThieuTrongCum,
      cumLonNhatSoNhom,
      cum: dsCum,
    };
  }
  return ketQua;
}

// ── Mục 4: Trần lợi ích cụm so với làm từng cặp lẻ cùng chi phí ─────────────────────────────────────
export function doTranLoiIchCum(caTrongN, capThieu, cumTheoK, dsK = [3, 5, 10], dsTopCum = [5, 10, 20]) {
  const dsCa = Array.isArray(caTrongN) ? caTrongN : [];
  const mapThieu = thanhMap(capThieu);
  const xepCap = xepCapThieuGiam(mapThieu);
  const tachHetGoc = dsCa.filter((c) => c && c.daTachHet).length;
  const dsDong = [];

  const layDsCum = (k) => {
    const muc = cumTheoK instanceof Map ? cumTheoK.get(k) : (cumTheoK && cumTheoK[k]);
    if (Array.isArray(muc)) return muc;
    if (muc && Array.isArray(muc.cum)) return muc.cum;
    return [];
  };

  for (const k of dsK) {
    const dsCum = layDsCum(k);
    for (const K of dsTopCum) {
      const soCumThuc = Math.min(Number(K), dsCum.length);
      const topCum = dsCum.slice(0, soCumThuc);

      const nhomSangCum = new Map();
      topCum.forEach((c, idx) => {
        for (const h of c.nhom || []) nhomSangCum.set(h, idx);
      });

      const chiPhiCapDo = topCum.reduce((s, c) => s + (Number(c.soCanhThieuTrongCum) || 0), 0);
      const chiPhiToHopChuaTach = topCum.reduce((s, c) => s + (Number(c.soCapToHopChuaTach) || 0), 0);
      const tongCaThieuTrongTopCum = topCum.reduce((s, c) => s + (Number(c.soCaThieuTrongCum) || 0), 0);

      const mCapDo = Math.min(chiPhiCapDo, xepCap.length);
      const mToHop = Math.min(chiPhiToHopChuaTach, xepCap.length);
      const tapCapDo = new Set(xepCap.slice(0, mCapDo).map(([cap]) => cap));
      const tapToHop = new Set(xepCap.slice(0, mToHop).map(([cap]) => cap));
      const tongCaGiaiQuyetTheoCapDo = xepCap.slice(0, mCapDo).reduce((s, [, v]) => s + v, 0);
      const tongCaGiaiQuyetTheoToHop = xepCap.slice(0, mToHop).reduce((s, [, v]) => s + v, 0);

      let tachHetCum = 0;
      let tachHetCapLeTheoCapDo = 0;
      let tachHetCapLeTheoToHop = 0;

      for (const c of dsCa) {
        if (!c || !Array.isArray(c.doiThu) || c.doiThu.length === 0) continue;
        const chua = Array.isArray(c.capChuaTach) ? c.capChuaTach : [];
        const okCum = chua.every((p) => {
          const [a, b] = String(p).split('|');
          const ia = nhomSangCum.get(a);
          return ia !== undefined && ia === nhomSangCum.get(b);
        });
        if (okCum) tachHetCum += 1;
        if (chua.every((p) => tapCapDo.has(p))) tachHetCapLeTheoCapDo += 1;
        if (chua.every((p) => tapToHop.has(p))) tachHetCapLeTheoToHop += 1;
      }

      dsDong.push({
        k: Number(k),
        topK: Number(K),
        soCumThuc,
        tachHetGoc,
        tachHetCum,
        themCum: tachHetCum - tachHetGoc,
        chiPhiCapDo,
        tachHetCapLeTheoCapDo,
        themCapLeTheoCapDo: tachHetCapLeTheoCapDo - tachHetGoc,
        chenhVsCapDo: tachHetCum - tachHetCapLeTheoCapDo,
        chiPhiToHopChuaTach,
        mCapLeTheoToHop: mToHop,
        tachHetCapLeTheoToHop,
        themCapLeTheoToHop: tachHetCapLeTheoToHop - tachHetGoc,
        chenhVsToHop: tachHetCum - tachHetCapLeTheoToHop,
        tongCaThieuTrongTopCum,
        tongCaGiaiQuyetTheoCapDo,
        tongCaGiaiQuyetTheoToHop,
      });
    }
  }
  return { tachHetGoc, tongCaTrongN: dsCa.length, dong: dsDong };
}

// ── Mục 5: Nạp nguồn trục / khoá tiêu chí có sẵn trong kho và liệt kê 10 cụm lớn nhất ───────────────
export function napNguonTrucKho(canhNgang = null, tuyChon = {}) {
  const thuMucGoc = tuyChon.thuMucGoc || GOC;
  const hamDocSoTay = tuyChon.loadSoTay || loadSoTay;
  const dsCanh = canhNgang === null ? dungCanhNgang() : canhNgang;

  // 1) LOP_DI_BANG: nhom4 -> Set<truc>
  const ldbTheoNhom = new Map();
  const gocLdb = path.join(thuMucGoc, 'data/ho-so-ma/lop-di-bang');
  if (fs.existsSync(gocLdb)) {
    for (const ten of fs.readdirSync(gocLdb).sort()) {
      const p = path.join(gocLdb, ten, 'cau-khach.jsonl');
      if (!fs.existsSync(p)) continue;
      const dong = fs.readFileSync(p, 'utf8').split(/\r?\n/).filter((l) => l.trim());
      for (const l of dong) {
        let obj;
        try { obj = JSON.parse(l); } catch { continue; }
        const truc = sachPhanTram(obj && obj.truc).trim();
        if (!truc) continue;
        const nhoms = new Set();
        const mCha = /^bieu:(\d{4})/.exec(String((obj && obj.nut) || ''));
        if (mCha) nhoms.add(mCha[1]);
        for (const lc of Array.isArray(obj.luaChon) ? obj.luaChon : []) {
          const m = /^bieu:(\d{4})/.exec(String((lc && lc.nut) || ''));
          if (m) nhoms.add(m[1]);
        }
        for (const h of nhoms) {
          if (!ldbTheoNhom.has(h)) ldbTheoNhom.set(h, new Set());
          ldbTheoNhom.get(h).add(truc);
        }
      }
    }
  }

  // 2) RANH_GIOI_PN6: chỉ mục tệp theo nhóm 4 số, đọc lười + đệm theo nhóm
  const rgChiMuc = new Map();
  const gocRg = path.join(thuMucGoc, 'data/ho-so/ranh-gioi');
  if (fs.existsSync(gocRg)) {
    for (const f of fs.readdirSync(gocRg).filter((x) => /^\d{6}\.json$/.test(x)).sort()) {
      const h = f.slice(0, 4);
      if (!rgChiMuc.has(h)) rgChiMuc.set(h, []);
      rgChiMuc.get(h).push(path.join(gocRg, f));
    }
  }
  const rgCache = new Map();
  const layRanhGioiNhom = (h) => {
    if (rgCache.has(h)) return rgCache.get(h);
    const tap = new Set();
    for (const p of rgChiMuc.get(h) || []) {
      let j;
      try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { continue; }
      if (!j || j.trangThai !== 'DUYET') continue;
      for (const n of Array.isArray(j.dieuKienNut) ? j.dieuKienNut : []) {
        if (n && (n.khoa || n.fact)) tap.add(sachPhanTram(n.khoa || n.fact).trim());
        for (const dk of Array.isArray(n && n.dieuKienSo) ? n.dieuKienSo : []) {
          if (dk && (dk.khoa || dk.fact)) tap.add(sachPhanTram(dk.khoa || dk.fact).trim());
        }
      }
      for (const d of Array.isArray(j.dong8) ? j.dong8 : []) {
        for (const dk of Array.isArray(d && d.dieuKienSo) ? d.dieuKienSo : []) {
          if (dk && (dk.khoa || dk.fact)) tap.add(sachPhanTram(dk.khoa || dk.fact).trim());
        }
      }
    }
    tap.delete('');
    rgCache.set(h, tap);
    return tap;
  };

  // 3) BANG_QUYET_DINH: nhom4 -> Set<attribute>
  const bqdTheoNhom = new Map();
  const themBqd = (hs4Set, attrs) => {
    for (const h of hs4Set) {
      if (!bqdTheoNhom.has(h)) bqdTheoNhom.set(h, new Set());
      const t = bqdTheoNhom.get(h);
      for (const a of attrs) if (a) t.add(sachPhanTram(a).trim());
    }
  };
  const ctPath = path.join(thuMucGoc, 'data/conflict-tables.json');
  if (fs.existsSync(ctPath)) {
    try {
      const ct = JSON.parse(fs.readFileSync(ctPath, 'utf8'));
      for (const bang of Object.values(ct.tables || {})) {
        const hs4 = new Set();
        for (const m of Array.isArray(bang.members) ? bang.members : []) {
          const h = chuanNhom4(m);
          if (h) hs4.add(h);
        }
        for (const r of Array.isArray(bang.rules) ? bang.rules : []) {
          const h = chuanNhom4(r && (r.hs || r.hsCode || r.code));
          if (h) hs4.add(h);
        }
        const attrs = (Array.isArray(bang.inputs) ? bang.inputs : [])
          .map((x) => (x && (x.attribute || x.id || x.key || x.fact)) || '')
          .filter(Boolean);
        themBqd(hs4, attrs);
      }
    } catch { /* bỏ qua nếu tệp lỗi */ }
  }
  for (const f of quetTapJsonDeQuy(path.join(thuMucGoc, 'data/decision-tables'))) {
    try {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      const hs4 = new Set();
      const hChinh = chuanNhom4(j && j.heading);
      if (hChinh) hs4.add(hChinh);
      for (const m of Array.isArray(j.members) ? j.members : []) {
        const h = chuanNhom4(m);
        if (h) hs4.add(h);
      }
      for (const r of Array.isArray(j.rules) ? j.rules : []) {
        const h = chuanNhom4(r && (r.hs || r.hsCode || r.code));
        if (h) hs4.add(h);
      }
      const dsInp = Array.isArray(j.inputs) ? j.inputs : (Array.isArray(j.attributes) ? j.attributes : []);
      const attrs = dsInp.map((x) => (x && (x.attribute || x.id || x.key || x.fact)) || '').filter(Boolean);
      themBqd(hs4, attrs);
    } catch { /* bỏ qua nếu tệp lỗi */ }
  }

  // 4) SOI_TRUC & SO_TAY: đệm lười theo nhóm 4 số
  const soiTrucCache = new Map();
  const laySoiTrucNhom = (h) => {
    if (soiTrucCache.has(h)) return soiTrucCache.get(h);
    const tap = new Set();
    const ten = chu(`bieu:${h}`);
    if (ten) {
      const r = rangBuocCuaNhom(ten);
      for (const k of Object.keys((r && r.trangThai) || {})) tap.add(sachPhanTram(k));
      for (const k of Object.keys((r && r.thongSo) || {})) tap.add(sachPhanTram(k));
    }
    soiTrucCache.set(h, tap);
    return tap;
  };

  const soTayCache = new Map();
  const laySoTayNhom = (h) => {
    if (soTayCache.has(h)) return soTayCache.get(h);
    const tap = new Set();
    let s = null;
    try { s = hamDocSoTay(h); } catch { s = null; }
    if (s) {
      for (const x of Array.isArray(s.tieuChi6) ? s.tieuChi6 : []) {
        if (x && x.fact) tap.add(sachPhanTram(x.fact).trim());
      }
      for (const d of Array.isArray(s.dong8) ? s.dong8 : []) {
        if (d && d.fact) tap.add(sachPhanTram(d.fact).trim());
        for (const dk of Array.isArray(d && d.dieuKienSo) ? d.dieuKienSo : []) {
          if (dk && (dk.khoa || dk.fact)) tap.add(sachPhanTram(dk.khoa || dk.fact).trim());
        }
        if (d && d.tieuChi) {
          const dsTc = Array.isArray(d.tieuChi) ? d.tieuChi : [d.tieuChi];
          for (const tc of dsTc) if (tc && tc.fact) tap.add(sachPhanTram(tc.fact).trim());
        }
      }
    }
    tap.delete('');
    soTayCache.set(h, tap);
    return tap;
  };

  // 5) C16: danh sách cạnh C16 giữa hai nhóm 4 số khác nhau
  const canhC16 = [];
  for (const e of Array.isArray(dsCanh) ? dsCanh : []) {
    if (!e || e.loai !== 'C16') continue;
    const tuStr = String(e.tu || '');
    const toiStr = String(e.toi || '');
    if (!/^\d{4}/.test(tuStr) || !/^\d{4}/.test(toiStr)) continue;
    const a = tuStr.slice(0, 4);
    const b = toiStr.slice(0, 4);
    if (a === b) continue;
    const dacDiem = sachPhanTram(e.dacDiem).trim();
    if (!dacDiem) continue;
    canhC16.push({ a, b, dacDiem, bac: Number(e.bac) || 4 });
  }

  return {
    laySoiTrucNhom,
    layLdbNhom: (h) => ldbTheoNhom.get(h) || new Set(),
    laySoTayNhom,
    layRanhGioiNhom,
    layBqdNhom: (h) => bqdTheoNhom.get(h) || new Set(),
    canhC16,
  };
}

function gomTanSuatTruc(nhom, layTap) {
  const dem = new Map();
  for (const h of nhom) {
    for (const k of layTap(h)) {
      if (!k) continue;
      dem.set(k, (dem.get(k) || 0) + 1);
    }
  }
  return [...dem.entries()]
    .sort((a, b) => (b[1] - a[1]) || soSanhChuoi(a[0], b[0]))
    .map(([khoa, soNhomCham]) => ({ khoa: sachPhanTram(khoa), soNhomCham }));
}

export function lietKeMuoiCumLonNhat(dsCum, nguonTrucKho, toiDa = 10) {
  const nguon = nguonTrucKho || napNguonTrucKho();
  const top = (Array.isArray(dsCum) ? dsCum : []).slice(0, Number(toiDa) || 10);
  return top.map((c, idx) => {
    const nhom = [...(c.nhom || [])].sort(soSanhChuoi);
    const tapNhom = new Set(nhom);
    const demC16 = new Map();
    for (const e of nguon.canhC16 || []) {
      if (tapNhom.has(e.a) && tapNhom.has(e.b)) {
        const key = sachPhanTram(e.dacDiem);
        demC16.set(key, (demC16.get(key) || 0) + 1);
      }
    }
    const c16 = [...demC16.entries()]
      .sort((a, b) => (b[1] - a[1]) || soSanhChuoi(a[0], b[0]))
      .map(([dacDiem, soCanh]) => ({ khoa: dacDiem, soCanh }));

    return {
      hang: idx + 1,
      nhom,
      soNhom: c.soNhom,
      soCaThieuTrongCum: c.soCaThieuTrongCum,
      soCaVuotNguong: c.soCaVuotNguong,
      soCanhThieuTrongCum: c.soCanhThieuTrongCum,
      soCapToHop: c.soCapToHop,
      soCapToHopChuaTach: c.soCapToHopChuaTach,
      trucKho: {
        SOI_TRUC: gomTanSuatTruc(nhom, nguon.laySoiTrucNhom),
        LOP_DI_BANG: gomTanSuatTruc(nhom, nguon.layLdbNhom),
        SO_TAY: gomTanSuatTruc(nhom, nguon.laySoTayNhom),
        RANH_GIOI_PN6: gomTanSuatTruc(nhom, nguon.layRanhGioiNhom),
        BANG_QUYET_DINH: gomTanSuatTruc(nhom, nguon.layBqdNhom),
        C16: c16,
      },
    };
  });
}

// ── Tạo báo cáo trọn bộ & định dạng Markdown ─────────────────────────────────────────────────────────
export function taoBaoCaoPhanB(kqDo, { canhNgang = null, dsK = [3, 5, 10], dsTopCum = [5, 10, 20], kCumChinh = 5, nguonTrucKho = null } = {}) {
  const dsCanh = canhNgang === null ? dungCanhNgang() : canhNgang;
  const dsKChuan = [...new Set([...dsK, Number(kCumChinh)].filter((x) => Number.isFinite(x) && x > 0))].sort((a, b) => a - b);
  const muc1 = tongHopCanhDo(kqDo);
  const muc2 = doiChieuBangCanh(kqDo.capThieu, dsCanh);
  const chanDoanPhanA = doiChieuNguonPhanA(kqDo.capThieu, dsCanh);
  const muc3 = gomCumDeNham(kqDo.capThieu, kqDo.canhDo, dsKChuan);
  const muc4 = doTranLoiIchCum(kqDo.caTrongN, kqDo.capThieu, muc3, dsKChuan, dsTopCum);
  const trucKho = nguonTrucKho || napNguonTrucKho(dsCanh);
  const dsKMuc5 = [...new Set([5, 3, Number(kCumChinh)].filter((x) => Number.isFinite(x) && x > 0))];
  const muc5 = {};
  for (const k of dsKMuc5) {
    const dsCum = (muc3[k] && muc3[k].cum) || [];
    muc5[k] = lietKeMuoiCumLonNhat(dsCum, trucKho, 10);
  }
  return {
    tieuDe: 'Thẻ #3010 — Phần B: Gom cặp thiếu câu hỏi S8 thành cụm dễ nhầm và đối chiếu bảng cạnh',
    ghiChuDo: 'Thống kê chỉ đọc trên kho thông báo phân loại (nửa thu sạch, kênh tiền lệ tắt); không ghi data/, không dựng đồ thị mới, không dùng cụm để chọn hay xếp nhóm (Luật L3), không đề xuất chữ câu hỏi mới (Luật L2), 0 lượt LLM.',
    thamSo: { buoc: muc1.buoc, n: muc1.n, nguon: muc1.nguon, kCumChinh: Number(kCumChinh) || 5, dsK: dsKChuan, dsTopCum },
    muc1,
    muc2,
    chanDoanPhanA,
    muc3,
    muc4,
    muc5,
  };
}

function tomTatTruc(ds, toiDa = 10, nhanDem = 'nhóm') {
  if (!ds || ds.length === 0) return '(không có)';
  const hien = ds.slice(0, toiDa).map((x) => {
    const so = x.soNhomCham !== undefined ? x.soNhomCham : x.soCanh;
    return so > 1 ? `${x.khoa} (${so} ${nhanDem})` : x.khoa;
  });
  if (ds.length > toiDa) hien.push(`(+${ds.length - toiDa} mục khác)`);
  return hien.join('; ');
}

export function dinhDangBaoCaoMarkdown(bc) {
  const L = [];
  const m1 = bc.muc1;
  const m2 = bc.muc2;
  const pa = bc.chanDoanPhanA;

  L.push(`# ${bc.tieuDe}`);
  L.push('');
  L.push(`> ${bc.ghiChuDo}`);
  L.push(`> Tham số: bước=${m1.buoc} | N=${m1.n} nhóm đọc đầu | nguồn=${m1.nguon.join(', ')} | ngưỡng k chính=${bc.thamSo.kCumChinh}`);
  L.push('');

  // ── Mục 1 ──
  L.push('## Mục 1 — Tổng hợp cặp cạnh đo (số gốc S8)');
  L.push('');
  L.push('| Chỉ tiêu | Giá trị |');
  L.push('|---|---:|');
  L.push(`| Số ca bộ thử sạch đem đo | ${soViet(m1.ca)} |`);
  L.push(`| Số ca có nhóm đúng trong ${m1.n} nhóm đọc đầu | ${soViet(m1.dungTrongN)} |`);
  L.push(`| Số ca có ít nhất 1 câu dữ kiện hỏi được | ${soViet(m1.coCau)} |`);
  L.push(`| Số ca có câu đụng tới nhóm đúng | ${soViet(m1.coCauDungNhomDung)} |`);
  L.push(`| Cặp có câu tách / tổng lượt cặp (nhóm đúng, đối thủ) | ${soViet(m1.capCoCauTach)} / ${soViet(m1.capDoiThu)} (${tyLePhanTram(m1.capCoCauTach, m1.capDoiThu)}) |`);
  L.push(`| Tổng lượt cặp chưa có câu tách | ${soViet(m1.tongCaChuaTach)} (${tyLePhanTram(m1.tongCaChuaTach, m1.capDoiThu)}) |`);
  L.push(`| Ca tách được nhóm đúng khỏi mọi đối thủ (tách hết gốc) | ${soViet(m1.tachHet)} / ${soViet(m1.dungTrongN)} (${tyLePhanTram(m1.tachHet, m1.dungTrongN)}) |`);
  L.push(`| Số cặp nhóm 4 số phân biệt gặp trong đo | ${soViet(m1.soCapPhanBiet)} |`);
  L.push(`| Số cặp luôn tách được (mọi ca gặp đều tách) | ${soViet(m1.soCapLuonTachDuoc)} |`);
  L.push(`| Số cặp tách một phần (có ca tách, có ca chưa tách) | ${soViet(m1.soCapTachMotPhan)} |`);
  L.push(`| Số cặp chưa tách được ca nào | ${soViet(m1.soCapChuaTachHoanToan)} |`);
  L.push(`| Số cặp nhóm phân biệt có ít nhất 1 ca chưa tách | ${soViet(m1.soCapCoCaChuaTach)} |`);
  L.push(`| Tổng số câu dữ kiện hỏi được (theo nguồn) | ${soViet(m1.tongCauHoiDuoc)} (${JSON.stringify(m1.theoNguon)}) |`);
  L.push(`| Câu bị lọc theo lý do | ${JSON.stringify(m1.biLoc)} |`);
  L.push('');

  // ── Mục 2 ──
  L.push('## Mục 2 — Đối chiếu cặp thiếu với bảng cạnh ngang');
  L.push('');
  L.push('| Phân nhóm | Số cặp thiếu phân biệt | Tỷ lệ cặp | Tổng lượt ca thiếu | Tỷ lệ lượt ca |');
  L.push('|---|---:|---:|---:|---:|');
  L.push(`| 2a. Bảng cạnh ĐÃ CÓ cạnh nối 2 nhóm 4 số | ${soViet(m2.daCoCanh.soCanhDo)} | ${tyLePhanTram(m2.daCoCanh.soCanhDo, m2.tongCapThieu)} | ${soViet(m2.daCoCanh.soCa)} | ${tyLePhanTram(m2.daCoCanh.soCa, m2.tongCaChuaTach)} |`);
  L.push(`| 2b. Bảng cạnh CHƯA CÓ cạnh nào nối 2 nhóm 4 số | ${soViet(m2.chuaCoCanh.soCanhDo)} | ${tyLePhanTram(m2.chuaCoCanh.soCanhDo, m2.tongCapThieu)} | ${soViet(m2.chuaCoCanh.soCa)} | ${tyLePhanTram(m2.chuaCoCanh.soCa, m2.tongCaChuaTach)} |`);
  L.push(`| **Tổng cộng (2a + 2b)** | **${soViet(m2.tongCapThieu)}** | **100,0 phần trăm** | **${soViet(m2.tongCaChuaTach)}** | **100,0 phần trăm** |`);
  L.push('');

  L.push('### 2a.1 — Phân loại rời nhau theo (bậc tin tốt nhất, loại cạnh ưu tiên)');
  L.push('');
  L.push('> Thứ tự ưu tiên: bậc `1 < 2 < 4`, trong cùng bậc `C7 > C5 > LOAI_TRU > C6 > C16 > C17 > C8`. Tổng các dòng khớp trọn vẹn nhóm 2a.');
  L.push('');
  L.push('| Bậc tốt nhất | Loại ưu tiên | Số cặp thiếu | Tổng lượt ca thiếu |');
  L.push('|---:|---|---:|---:|');
  for (const r of m2.daCoCanh.phanLoaiRoiNhau) {
    L.push(`| ${r.bacTotNhat} | ${r.loaiUuTien} | ${soViet(r.soCanhDo)} | ${soViet(r.soCa)} |`);
  }
  L.push(`| **Tổng 2a** | | **${soViet(m2.daCoCanh.soCanhDo)}** | **${soViet(m2.daCoCanh.soCa)}** |`);
  L.push('');

  L.push('### 2a.2 — Thống kê có mặt theo từng cặp (loại cạnh, bậc) (một cặp có thể mang nhiều loại)');
  L.push('');
  L.push('| Loại cạnh | Bậc | Số cặp thiếu có cạnh | Tổng lượt ca thiếu |');
  L.push('|---|---:|---:|---:|');
  for (const r of m2.daCoCanh.theoLoaiBac) {
    L.push(`| ${r.loai} | ${r.bac} | ${soViet(r.soCanhDo)} | ${soViet(r.soCa)} |`);
  }
  L.push('');

  L.push('### 2c — Chẩn đoán ưu tiên đầu đọc Phần A (chỉ đọc)');
  L.push('');
  L.push('| Nguồn Phần A | Số cặp thiếu phủ được | Tỷ lệ cặp thiếu | Tổng lượt ca thiếu phủ được | Tỷ lệ lượt ca thiếu | Ghi chú |');
  L.push('|---|---:|---:|---:|---:|---|');
  const dongPhanA = [
    ...pa.nguon,
    pa.chiTiet.BAN_DO_4SO_BAC1,
    pa.chiTiet.LOP_DI_BANG_CUNG_CAU,
    pa.hopBonNguon,
    pa.hopBonNguonBac1,
  ];
  for (const r of dongPhanA) {
    L.push(`| ${r.ten} | ${soViet(r.soCanhDo)} | ${tyLePhanTram(r.soCanhDo, pa.tongCapThieu)} | ${soViet(r.soCa)} | ${tyLePhanTram(r.soCa, pa.tongCaChuaTach)} | ${r.ghiChu} |`);
  }
  L.push('');
  L.push(`- 15 cặp thiếu lớn nhất thuộc **2a** (đã có cạnh): ${m2.daCoCanh.topCap.map((x) => `${x.cap} (${x.soCa} ca, ${x.loaiUuTien}/b${x.bacTotNhat})`).join(', ') || '(không có)'}`);
  L.push(`- 15 cặp thiếu lớn nhất thuộc **2b** (chưa có cạnh): ${m2.chuaCoCanh.topCap.map((x) => `${x.cap} (${x.soCa} ca)`).join(', ') || '(không có)'}`);
  L.push('');

  // ── Mục 3 ──
  L.push('## Mục 3 — Gom cặp thiếu thành cụm dễ nhầm theo ngưỡng k (BFS tất định, không tự cắt)');
  L.push('');
  L.push('| Ngưỡng k | Cặp đạt ngưỡng | Lượt ca đạt ngưỡng | Số cụm | Tổng nhóm trong cụm | Cụm lớn nhất (nhóm) | Cạnh thiếu nằm trong cụm | Lượt ca thiếu nằm trong cụm |');
  L.push('|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const k of bc.thamSo.dsK) {
    const g = bc.muc3[k];
    if (!g) continue;
    L.push(`| k >= ${k} | ${soViet(g.soCapVuotNguong)} | ${soViet(g.soCaVuotNguong)} | ${soViet(g.soCum)} | ${soViet(g.soNhomTrongCum)} | ${soViet(g.cumLonNhatSoNhom)} | ${soViet(g.tongCanhThieuTrongCum)} (${tyLePhanTram(g.tongCanhThieuTrongCum, m2.tongCapThieu)}) | ${soViet(g.tongCaThieuTrongCum)} (${tyLePhanTram(g.tongCaThieuTrongCum, m2.tongCaChuaTach)}) |`);
  }
  L.push('');

  // ── Mục 4 ──
  L.push('## Mục 4 — Trần lợi ích: làm top K cụm so với làm top M cặp lẻ cùng chi phí');
  L.push('');
  L.push(`> Tách hết gốc: **${soViet(bc.muc4.tachHetGoc)} / ${soViet(bc.muc4.tongCaTrongN)}** ca. Hai mức chi phí cặp lẻ công bằng: (a) \`chiPhiCapDo\` = tổng số cạnh thiếu trong K cụm; (b) \`chiPhiToHopChuaTach\` = tổng số cặp tổ hợp \`n*(n-1)/2\` trừ cặp đã tách hết trong K cụm.`);
  L.push('');
  L.push('| Ngưỡng k | Top K cụm (thực) | Tách hết (Cụm) | Thêm (Cụm) | Chi phí cặp đo | Tách hết (Cặp lẻ theo cặp đo) | Chênh Cụm - Cặp đo | Chi phí tổ hợp chưa tách | Tách hết (Cặp lẻ theo tổ hợp) | Chênh Cụm - Tổ hợp |');
  L.push('|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of bc.muc4.dong) {
    const dau1 = r.chenhVsCapDo > 0 ? '+' : '';
    const dau2 = r.chenhVsToHop > 0 ? '+' : '';
    L.push(`| k >= ${r.k} | ${r.topK} (${r.soCumThuc}) | ${soViet(r.tachHetCum)} | +${soViet(r.themCum)} | ${soViet(r.chiPhiCapDo)} | ${soViet(r.tachHetCapLeTheoCapDo)} (+${soViet(r.themCapLeTheoCapDo)}) | ${dau1}${soViet(r.chenhVsCapDo)} | ${soViet(r.chiPhiToHopChuaTach)} | ${soViet(r.tachHetCapLeTheoToHop)} (+${soViet(r.themCapLeTheoToHop)}) | ${dau2}${soViet(r.chenhVsToHop)} |`);
  }
  L.push('');

  // ── Mục 5 ──
  L.push('## Mục 5 — 10 cụm lớn nhất và trục/khoá tiêu chí đã có sẵn trong kho (không đề xuất chữ câu hỏi mới)');
  L.push('');
  for (const k of Object.keys(bc.muc5).map(Number)) {
    const ds = bc.muc5[k] || [];
    L.push(`### Ngưỡng k >= ${k} (${ds.length} cụm lớn nhất)`);
    L.push('');
    if (ds.length === 0) {
      L.push('_(Không có cụm nào đạt ngưỡng này)_');
      L.push('');
      continue;
    }
    for (const c of ds) {
      L.push(`#### Cụm #${c.hang} (k >= ${k}): ${c.soNhom} nhóm | ${soViet(c.soCaThieuTrongCum)} lượt ca thiếu trong cụm (${soViet(c.soCaVuotNguong)} đạt ngưỡng) | ${soViet(c.soCanhThieuTrongCum)} cạnh thiếu | ${soViet(c.soCapToHopChuaTach)}/${soViet(c.soCapToHop)} cặp tổ hợp chưa tách`);
      L.push(`- **Nhóm (${c.soNhom}):** ${c.nhom.join(', ')}`);
      L.push(`- **SOI_TRUC:** ${tomTatTruc(c.trucKho.SOI_TRUC, 12, 'nhóm')}`);
      L.push(`- **LOP_DI_BANG:** ${tomTatTruc(c.trucKho.LOP_DI_BANG, 10, 'nhóm')}`);
      L.push(`- **SO_TAY:** ${tomTatTruc(c.trucKho.SO_TAY, 12, 'nhóm')}`);
      L.push(`- **RANH_GIOI_PN6:** ${tomTatTruc(c.trucKho.RANH_GIOI_PN6, 12, 'nhóm')}`);
      L.push(`- **BANG_QUYET_DINH:** ${tomTatTruc(c.trucKho.BANG_QUYET_DINH, 12, 'nhóm')}`);
      L.push(`- **C16 (trong cụm):** ${tomTatTruc(c.trucKho.C16, 10, 'cạnh')}`);
      L.push('');
    }
  }

  return sachPhanTram(L.join('\n'));
}

// ── Chạy CLI trực tiếp ───────────────────────────────────────────────────────────────────────────────
const chuanDuongDan = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const laChayTrucTiep = Boolean(process.argv[1]) && chuanDuongDan(process.argv[1]) === chuanDuongDan(fileURLToPath(import.meta.url));

if (laChayTrucTiep) {
  const thamSo = (ten, macDinh) => (process.argv.find((a) => a.startsWith(`--${ten}=`)) || `--${ten}=${macDinh}`).split('=')[1];
  const buoc = Number(thamSo('buoc', 4)) || 4;
  const n = Number(thamSo('n', 5)) || 5;
  const nguon = String(thamSo('nguon', 'SO_TAY,SOI_TRUC')).split(',').map((x) => x.trim()).filter(Boolean);
  const kCumChinh = Number(thamSo('k-cum', 5)) || 5;
  const raJson = process.argv.includes('--json');

  const kqDo = await thuThapCanhDo({ buoc, n, nguon });
  const baoCao = taoBaoCaoPhanB(kqDo, { kCumChinh });
  if (raJson) {
    console.log(sachPhanTram(JSON.stringify(baoCao, null, 2)));
  } else {
    console.log(dinhDangBaoCaoMarkdown(baoCao));
  }
}
