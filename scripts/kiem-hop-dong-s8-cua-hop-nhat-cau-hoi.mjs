import './test-isolate-data.mjs';
// Cổng máy khế ước S8 — cửa hợp nhất câu hỏi phân biệt (docs/hop-dong/s8-cua-hop-nhat-cau-hoi.md, ADR-0019).
//  - Chặng 1: luật sắt nội dung của các tệp S8; tệp mẫu đủ ca.
//  - Chặng 2: chạy cửa thật (lib/tri-thuc/cua-cau-hoi.js) trên từng ca mẫu, so với bản chụp kỳ vọng, và cho đầu ra thật qua BỘ KIỂM
//    BẤT BIẾN (`kiemCauHoi`, `kiemApDung`). Câu của nguồn SOI_TRUC phải ghim đúng chữ tên nhóm trong kho luật; câu của SO_TAY và bốn
//    nguồn mở rộng (`LOP_DI_BANG`, `RANH_GIOI_PN6`, `SO_TAY_BAC_SAU`, `BANG_QUYET_DINH`) phải khớp nhánh với dữ liệu gốc.
//  - Chặng 3: phản chứng — cố ý làm sai đầu ra, bộ kiểm phải bắt đúng mã vi phạm.
// Chỉ đọc, 0 lượt LLM, không mạng.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s8-cua-hop-nhat-cau-hoi');
const C = require('../lib/tri-thuc/cua-cau-hoi.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { loadSoTay, loadRanhGioiDuyet, khoaCuaFact } = require('../lib/so-tay-gates.js');
const { sourcesFor, quoteInSource, squash } = require('../lib/so-tay.js');
const { FACT_LABELS } = require('../lib/so-tay-cau-hoi.js');
const { rangBuocCuaNhom } = require('../lib/tri-thuc/soi-truc.js');
const DK = require('../lib/dieu-kien-so.js');
const TV = require('../lib/tu-vung.js');
const DT = require('../lib/decision-tables.js');
const { boQuyDoiCu } = require('../lib/tri-thuc/dau-doc-cau-hoi/so-tay-bac-sau.js');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TEP_KHE_UOC = 'docs/hop-dong/s8-cua-hop-nhat-cau-hoi.md';
const TEP_MAU = 'docs/hop-dong/mau/s8-cua-hop-nhat-cau-hoi.json';
const TEP_PHIEU = 'docs/giao-viec/mui-s8-cua-hop-nhat-cau-hoi.md';
const TEP_ADR = 'docs/decisions/0019-cua-hop-nhat-cau-hoi.md';
const TEP_S8 = [
  TEP_KHE_UOC,
  TEP_MAU,
  TEP_PHIEU,
  TEP_ADR,
  'scripts/kiem-hop-dong-s8-cua-hop-nhat-cau-hoi.mjs',
  'scripts/do-phu-cau-hoi.mjs',
  'lib/tri-thuc/cua-cau-hoi.js',
  'lib/tri-thuc/dau-doc-cau-hoi/lop-di-bang.js',
  'lib/tri-thuc/dau-doc-cau-hoi/ranh-gioi-pn6.js',
  'lib/tri-thuc/dau-doc-cau-hoi/so-tay-bac-sau.js',
  'lib/tri-thuc/dau-doc-cau-hoi/bang-quyet-dinh.js',
  'lib/tri-thuc/dau-doc-cau-hoi/ban-do-4so.js',
];
const LY_DO_LOC = ['CAU_THAM_CHIEU', 'CAU_HAI_VE', 'NGUON_CHUA_DUYET', 'THIEU_CAN_CU', 'THIEU_VAI_TRO', 'KHONG_TACH_UNG_VIEN', 'TRUNG_CAU', 'KHONG_RO_NHANH', 'CHUA_HO_TRO_DANG_CAU', 'TRUC_CHI_HOI', 'NGUONG_KHAC_QUY_UOC', 'THIEU_KHOA_HOAC_CHU', 'DAU_DOC_LOI'];
const LY_DO_DAU_DOC = ['KHONG_RO_NHANH', 'CHUA_HO_TRO_DANG_CAU', 'TRUC_CHI_HOI', 'NGUONG_KHAC_QUY_UOC', 'DAU_DOC_LOI'];
const VAI_TRO = ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'];
const HINH_THUC = ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'];
const MA_VI_PHAM = ['GOI_Y_NHANH_TRONG_CAU', 'CAU_THAM_CHIEU_LOT', 'NGUON_CHUA_DUYET_LOT', 'KHONG_TACH_UNG_VIEN', 'THU_TU_SAI', 'THIEU_CAN_CU', 'THIEU_VAI_TRO', 'TRUNG_KHOA', 'CAN_CU_KHONG_GHIM', 'GIU_TRAI_CHU_LUAT', 'NHANH_KHONG_KHOP_SO_TAY', 'HAI_CHIEU_THIEU_CAN_CU_KHONG', 'LY_DO_LOC_LA', 'MAT_UNG_VIEN', 'LOAI_NGOAI_PHAM_VI', 'LOAI_THIEU_CAN_CU', 'LOAI_SACH_UNG_VIEN', 'KHONG_RO_MA_VAN_LOAI', 'LOI_RA_SAI'];
const sao = (o) => JSON.parse(JSON.stringify(o));
const nhomTrong = (v) => [...new Set(String(v || '').match(/\d{2}\.?\d{2}/g) || [])].map((x) => x.replace(/\D/g, '').slice(0, 4));
const so = (x) => String(x == null ? '' : x).replace(/\D/g, '');
const cungNhanh = (a, b) => Boolean(a) && Boolean(b) && (a.startsWith(b) || b.startsWith(a));
const bam8 = (s) => createHash('sha256').update(String(s || '')).digest('hex').slice(0, 8);
const mangBang = (a, b) => JSON.stringify([...a].map(String).sort()) === JSON.stringify([...b].map(String).sort());

const _srcSoTayCache = new Map();
function layNguonSoTay(h4) {
  if (!_srcSoTayCache.has(h4)) _srcSoTayCache.set(h4, sourcesFor(h4));
  return _srcSoTayCache.get(h4);
}
function kiemCanCuKhongSoTay(x, dsNhom = []) {
  if (!x || x.haiChieu !== true) return 'hai-chieu-khong-true';
  const nk = String(x.nguonKhong || '').trim();
  const tk = String(x.trichKhong || '').trim();
  if (!nk) return 'thieu-nguon-khong';
  if (!tk || tk.length > 600) return 'thieu-hoac-dai-trich-khong';
  if (/^bieu:\d{4}$/.test(nk)) {
    const van = chu(nk);
    if (!van) return `nguon-khong-khong-ton-tai:${nk}`;
    return quoteInSource(tk, squash(van)) ? null : 'trich-khong-khong-nguyen-van';
  }
  const tapNhom = new Set((dsNhom || []).map((m) => so(m).slice(0, 4)).filter((m) => m.length === 4));
  const mNhom = /^(?:nhom|tax\.|wco\.|sen\.)(\d{4})/.exec(nk);
  if (mNhom) tapNhom.add(mNhom[1]);
  for (const h4 of tapNhom) {
    const src = layNguonSoTay(h4);
    if (nk in src) return quoteInSource(tk, squash(src[nk])) ? null : 'trich-khong-khong-nguyen-van';
  }
  return `nguon-khong-khong-hop-le:${nk}`;
}

// ── Đọc độc lập dữ liệu gốc cho kiểm chứng nhánh các nguồn mới ────────────────────────────────────────────
let _bieuConCache = null;
function bieuConGoc() {
  if (_bieuConCache) return _bieuConCache;
  const m = new Map();
  for (const dong of doc('data/luat-goc/bieu.jsonl').split('\n')) {
    if (!dong.trim()) continue;
    const o = JSON.parse(dong);
    if (!o || !o.id || !o.cha) continue;
    if (!m.has(o.cha)) m.set(o.cha, []);
    m.get(o.cha).push(o.id);
  }
  _bieuConCache = m;
  return m;
}
function giaiNutGoc(nut) {
  const s = String(nut || '').trim();
  const mSo = /^bieu:(\d{4,8})$/.exec(s);
  if (mSo) return [mSo[1]];
  if (!/^bieu:\d{4,8}(?::td\d+)+$/.test(s)) return [];
  const con = bieuConGoc();
  const q = [s];
  const da = new Set([s]);
  const ra = [];
  while (q.length) {
    const cur = q.shift();
    for (const k of con.get(cur) || []) {
      if (da.has(k)) continue;
      da.add(k);
      const mk = /^bieu:(\d{4,8})$/.exec(k);
      if (mk) ra.push(mk[1]);
      else q.push(k);
    }
  }
  return [...new Set(ra)].sort();
}
const _ldbCache = new Map();
function banGhiLdb(ch) {
  if (_ldbCache.has(ch)) return _ldbCache.get(ch);
  const rel = `data/ho-so-ma/lop-di-bang/${ch}/cau-khach.jsonl`;
  const ds = co(rel) ? doc(rel).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : [];
  _ldbCache.set(ch, ds);
  return ds;
}
let _conflictTablesCache = null;
function bangXungDotGoc() {
  if (!_conflictTablesCache) _conflictTablesCache = docJson('data/conflict-tables.json').tables || {};
  return _conflictTablesCache;
}

function giaiKhoangTuValue(val) {
  const s = String(val || '');
  const toN = (x) => Number(String(x).replace(',', '.'));
  let m = /^(TU|TREN)_(-?\d+(?:,\d+)?)_(DEN|DEN_DUOI)_(-?\d+(?:,\d+)?)$/.exec(s);
  if (m) {
    const lo = toN(m[2]);
    const hi = toN(m[4]);
    return { lo, loIn: m[1] === 'TU', hi, hiIn: m[3] === 'DEN', op: null, giaTri: (lo + hi) / 2 };
  }
  m = /^KHONG_QUA_(-?\d+(?:,\d+)?)$/.exec(s);
  if (m) { const x = toN(m[1]); return { lo: -Infinity, loIn: false, hi: x, hiIn: true, op: '<=', giaTri: x }; }
  m = /^DUOI_(-?\d+(?:,\d+)?)$/.exec(s);
  if (m) { const x = toN(m[1]); return { lo: -Infinity, loIn: false, hi: x, hiIn: false, op: '<', giaTri: x }; }
  m = /^TREN_(-?\d+(?:,\d+)?)$/.exec(s);
  if (m) { const x = toN(m[1]); return { lo: x, loIn: false, hi: Infinity, hiIn: false, op: '>', giaTri: x }; }
  m = /^TU_(-?\d+(?:,\d+)?)$/.exec(s);
  if (m) { const x = toN(m[1]); return { lo: x, loIn: true, hi: Infinity, hiIn: false, op: '>=', giaTri: x }; }
  return null;
}

function roiNhauKhoang(a, b) {
  const truoc = (x, y) => x.hi < y.lo || (x.hi === y.lo && !(x.hiIn && y.loIn));
  return truoc(a, b) || truoc(b, a);
}
function conCuaKhoang(a, b) {
  const loOk = a.lo > b.lo || (a.lo === b.lo && (!a.loIn || b.loIn));
  const hiOk = a.hi < b.hi || (a.hi === b.hi && (!a.hiIn || b.hiIn));
  return loOk && hiOk;
}
function khoangOp(op, v) {
  if (op === '<=') return { lo: -Infinity, loIn: false, hi: v, hiIn: true };
  if (op === '<') return { lo: -Infinity, loIn: false, hi: v, hiIn: false };
  if (op === '>=') return { lo: v, loIn: true, hi: Infinity, hiIn: false };
  if (op === '>') return { lo: v, loIn: false, hi: Infinity, hiIn: false };
  return { lo: v, loIn: true, hi: v, hiIn: true };
}

function duKienTuLuaChonTV(fact, k, val, viTriMacDinh) {
  if (k.kieu === 'CO_KHONG') {
    if (val === 'CO') return { fact, giaTri: true, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' };
    if (val === 'KHONG') return { fact, giaTri: false, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' };
    return null;
  }
  if (k.kieu === 'LIET_KE') {
    return { fact, giaTri: val === 'KHAC' ? DK.NGOAI_LIET_KE : val, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' };
  }
  if (k.kieu === 'CHAT_LIEU_THEO_VI_TRI') {
    const s = String(val || '');
    const i = s.indexOf(':');
    const vt = i > 0 ? s.slice(0, i) : (viTriMacDinh || 'CHINH');
    const cl = i > 0 ? s.slice(i + 1) : s;
    return { fact, giaTri: [{ viTri: vt, chatLieu: cl === 'KHAC' ? '__KHAC__' : cl }], nguon: 'KHACH_KHAI', trangThai: 'DA_CO' };
  }
  if (k.kieu === 'SO') {
    const kh = giaiKhoangTuValue(val);
    if (!kh) return null;
    return { fact, giaTri: kh.giaTri, donVi: k.donViChuan, ...(kh.op ? { op: kh.op } : {}), nguon: 'KHACH_KHAI', trangThai: 'DA_CO' };
  }
  return null;
}

function kiemNhanhLopDiBang(c) {
  const m = /^lopDiBang:(.+):([0-9a-f]{8})$/.exec(String(c.khoa || ''));
  if (!m) return false;
  const nut = m[1];
  const pb = (c.ungVienPhanBiet || []).map(String);
  const chs = [...new Set(pb.map((u) => u.slice(0, 2)))];
  let goc = null;
  for (const ch of chs) {
    for (const r of banGhiLdb(ch)) {
      if (r.nut === nut && `lopDiBang:${r.nut}:${bam8(`${r.truc || ''}|${r.cau || ''}`)}` === c.khoa) {
        goc = r;
        break;
      }
    }
    if (goc) break;
  }
  if (!goc) return false;
  const theoNhan = new Map();
  for (const lc of goc.luaChon || []) {
    const prefs = giaiNutGoc(lc && lc.nut);
    if (!prefs.length) return false;
    const khop = pb.filter((u) => prefs.some((p) => u.startsWith(p)));
    if (!khop.length) continue;
    const nhan = String((lc && lc.nhan) || '').trim();
    if (!theoNhan.has(nhan)) theoNhan.set(nhan, new Set());
    for (const u of khop) theoNhan.get(nhan).add(u);
  }
  return (c.luaChon || []).every((o) => {
    const tap = theoNhan.get(String(o.labelVi || '').trim());
    return Boolean(tap) && mangBang([...tap], o.giu || []);
  });
}

function kiemNhanhDong8Goc(c, soTayObj, fact, viTriOpt) {
  const pb = (c.ungVienPhanBiet || []).map(String);
  let k = null;
  try { k = TV.layKhoa(fact); } catch { k = null; }
  if (!k) return false;
  let viTriMacDinh = viTriOpt || 'CHINH';
  if (k.kieu === 'CHAT_LIEU_THEO_VI_TRI' && !viTriOpt) {
    const vts = new Set();
    for (const hs of pb) {
      for (const g of DK.duongDiDong8(hs, { soTay: soTayObj }).nhom || []) {
        for (const dk of DK.traiPhang(g.dieuKien || [])) if (dk && dk.fact === fact) vts.add(dk.viTri || 'CHINH');
      }
    }
    if (vts.size === 1) viTriMacDinh = [...vts][0];
  }
  for (const o of c.luaChon || []) {
    const dk = duKienTuLuaChonTV(fact, k, o.value, viTriMacDinh);
    if (!dk) return false;
    const kyVong = pb.filter((hs) => {
      const r = DK.doiChieuDong8(hs, [dk], { soTay: soTayObj });
      return !(r.ketQua === 'MAU_THUAN' && r.coCanCuTatDinh === true);
    });
    if (!mangBang(kyVong, o.giu || [])) return false;
  }
  return true;
}

function kiemNhanhRanhGioiPn6(c) {
  const m = /^ranhGioiPn6:(\d{6}):([^:]+)(?::([^:]+))?$/.exec(String(c.khoa || ''));
  if (!m) return false;
  const [, pn6, fact, viTriOpt] = m;
  const rg = loadRanhGioiDuyet(pn6);
  if (!rg) return false;
  const soTayObj = rg.nhom ? rg : { ...rg, nhom: pn6.slice(0, 4) };
  return kiemNhanhDong8Goc(c, soTayObj, fact, viTriOpt);
}

function kiemNhanhSoTayBacSau(c) {
  const pb = (c.ungVienPhanBiet || []).map(String);
  const m6 = /^soTayTieuChi6:(\d{4}):([^:]+)(?::([^:]+))?$/.exec(String(c.khoa || ''));
  if (m6) {
    const [, h4, fact, viTriOpt] = m6;
    const s = loadSoTay(h4);
    if (!s || !Array.isArray(s.tieuChi6)) return false;
    const byPn6 = new Map();
    const allConds = [];
    for (const tc of s.tieuChi6) {
      if (!tc || tc.chuaSoHoa || tc.fact !== fact) continue;
      const p6 = so(tc.hs6).slice(0, 6);
      if (!pb.includes(p6)) continue;
      allConds.push(tc);
      if (!byPn6.has(p6)) byPn6.set(p6, []);
      byPn6.get(p6).push(tc);
    }
    if (!allConds.length) return false;
    let k = null;
    try { k = TV.layKhoa(fact); } catch { k = null; }
    if (k) {
      let viTriMacDinh = viTriOpt || 'CHINH';
      if (k.kieu === 'CHAT_LIEU_THEO_VI_TRI' && !viTriOpt) {
        const vts = new Set(allConds.map((x) => x.viTri || 'CHINH'));
        if (vts.size === 1) viTriMacDinh = [...vts][0];
      }
      for (const o of c.luaChon || []) {
        const dk = duKienTuLuaChonTV(fact, k, o.value, viTriMacDinh);
        if (!dk) return false;
        const kyVong = pb.filter((p6) => {
          const ds = byPn6.get(p6);
          if (!ds || !ds.length) return true;
          return !ds.some((cc) => {
            const r = DK.danhGiaDieuKien(cc, dk);
            return r.trangThai === 'TRAI' && r.tatDinh === true;
          });
        });
        if (!mangBang(kyVong, o.giu || [])) return false;
      }
      return true;
    }
    if (!FACT_LABELS[khoaCuaFact(fact) || fact]) return false;
    const qd = boQuyDoiCu(allConds);
    if (!qd) return false;
    for (const o of c.luaChon || []) {
      const kh = giaiKhoangTuValue(o.value);
      if (!kh) return false;
      const kyVong = pb.filter((p6) => {
        const ds = byPn6.get(p6);
        if (!ds || !ds.length) return true;
        return !ds.some((cc) => {
          const v = qd.quyDoi(cc.value, cc.donVi);
          if (v == null || !Number.isFinite(v)) return false;
          const ci = khoangOp(cc.op, v);
          const tt = conCuaKhoang(kh, ci) ? 'THOA' : roiNhauKhoang(kh, ci) ? 'TRAI' : 'CHUA_BIET';
          return (cc.chieu === 'PHAI_KHONG' ? (tt === 'THOA' ? 'TRAI' : tt === 'TRAI' ? 'THOA' : tt) : tt) === 'TRAI';
        });
      });
      if (!mangBang(kyVong, o.giu || [])) return false;
    }
    return true;
  }
  const m8 = /^soTayDong8:(\d{6}):([^:]+)(?::([^:]+))?$/.exec(String(c.khoa || ''));
  if (m8) {
    const [, pn6, fact, viTriOpt] = m8;
    const s = loadSoTay(pn6.slice(0, 4));
    if (!s || !Array.isArray(s.dong8)) return false;
    const soTayThuan = { nhom: s.nhom, dong8: s.dong8, dieuKienNut: s.dieuKienNut || [] };
    return kiemNhanhDong8Goc(c, soTayThuan, fact, viTriOpt);
  }
  return false;
}

function kiemNhanhBangQuyetDinh(c) {
  const m = /^bangQuyetDinh:([^:]+):([^:]+)$/.exec(String(c.khoa || ''));
  if (!m) return false;
  const [, idBang, attr] = m;
  const table = bangXungDotGoc()[idBang] || DT.loadTable(idBang);
  if (!table || !Array.isArray(table.rules)) return false;
  const pb = (c.ungVienPhanBiet || []).map(String);
  const rulesKhop = table.rules
    .map((r) => ({ rule: r, hitU: pb.filter((u) => cungNhanh(so(r && r.hs), u)) }))
    .filter((x) => x.hitU.length > 0);
  if (!rulesKhop.length) return false;
  for (const o of c.luaChon || []) {
    const kh = giaiKhoangTuValue(o.value);
    const tap = new Set();
    for (const { rule, hitU } of rulesKhop) {
      const hasAttr = rule.when && Object.prototype.hasOwnProperty.call(rule.when, attr);
      let ok = true;
      if (hasAttr) {
        const cond = rule.when[attr];
        if (typeof cond === 'string') ok = cond === o.value;
        else if (cond && Array.isArray(cond.in)) ok = cond.in.map(String).includes(String(o.value));
        else if (cond && typeof cond === 'object' && kh) {
          let lo = -Infinity; let loIn = false; let hi = Infinity; let hiIn = false;
          if (typeof cond.gte === 'number') { lo = cond.gte; loIn = true; }
          if (typeof cond.gt === 'number') { lo = cond.gt; loIn = false; }
          if (typeof cond.lte === 'number') { hi = cond.lte; hiIn = true; }
          if (typeof cond.lt === 'number') { hi = cond.lt; hiIn = false; }
          if (roiNhauKhoang(kh, { lo, loIn, hi, hiIn })) ok = false;
        }
      }
      if (ok) for (const u of hitU) tap.add(u);
    }
    if (!mangBang([...tap], o.giu || [])) return false;
  }
  return true;
}

/** BỘ KIỂM BẤT BIẾN cho danh sách câu hỏi mà cửa trả ra. Trả mảng mã vi phạm (rỗng = hợp lệ). */
function kiemCauHoi(kq, ungVien) {
  const loi = [];
  const them = (ma) => { if (!loi.includes(ma)) loi.push(ma); };
  const ds = Array.isArray(kq.cauCoTheHoi) ? kq.cauCoTheHoi : [];
  if (new Set(ds.map((c) => c.khoa)).size !== ds.length) them('TRUNG_KHOA');
  ds.forEach((c, i) => {
    if (c.uuTien !== i + 1) them('THU_TU_SAI');
    if (/→/u.test(String(c.noiDung))) them('GOI_Y_NHANH_TRONG_CAU');
    if (c.loaiCau !== 'DU_KIEN' || C.phanLoaiCau(c.noiDung) !== 'DU_KIEN') them('CAU_THAM_CHIEU_LOT');
    if (!C.DO_TIN_DUOC_HOI.includes(c.doTin)) them('NGUON_CHUA_DUYET_LOT');
    if (!Array.isArray(c.canCuCau) || !c.canCuCau.length || c.canCuCau.some((x) => !String((x && x.trich) || '').trim())) them('THIEU_CAN_CU');
    if (!VAI_TRO.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC.includes(c.hinhThucThuThap)) them('THIEU_VAI_TRO');
    if (!C.cauTachDuoc(c, ungVien)) them('KHONG_TACH_UNG_VIEN');
    if (c.nguon === 'SOI_TRUC') {
      // căn cứ phải là đúng chữ tên nhóm; lựa chọn về ngưỡng phải khớp ngưỡng đọc được từ chính chữ đó
      if ((c.canCuCau || []).some((x) => chu(x.idCau) !== x.trich)) them('CAN_CU_KHONG_GHIM');
      for (const o of c.luaChon || []) {
        const m = /^DUOI_(\d+(?:,\d+)?)$/.exec(String(o.value));
        if (!m) continue;
        const nguong = Number(m[1].replace(',', '.'));
        const tenTruc = String(c.khoa).replace(/^truc:/, '');
        for (const ma of o.giu || []) {
          const r = (rangBuocCuaNhom(chu(`bieu:${ma}`)).thongSo || {})[tenTruc];
          if (r && (r.khoang || []).every((k) => k.min != null && Number.isFinite(k.min) && k.min >= nguong)) them('GIU_TRAI_CHU_LUAT');
        }
      }
    }
    if (c.nguon === 'SO_TAY') {
      // tìm lại bản ghi gốc trong sổ tay theo khoá (băm của nguồn và lời trích); nhánh có/không phải khớp bản ghi đó
      const [a, b] = c.ungVienPhanBiet || [];
      const co2 = ((c.luaChon || []).find((o) => o.value === 'CO') || {}).giu || [];
      const khong2 = ((c.luaChon || []).find((o) => o.value === 'KHONG') || {}).giu || [];
      const khoaCua = (nguon, trich) => `phanBietNhom:${[a, b].sort().join('|')}:${createHash('sha256').update(`${nguon}|${trich}`).digest('hex').slice(0, 8)}`;
      let khop = false;
      // Câu MỘT CHIỀU (gốc là câu loại trừ của chú giải: bản ghi loaiTru, hoặc phanBiet chép lại một bản ghi loaiTru cùng khoá):
      // nhánh Có giữ đúng nhóm đích, nhánh Không phải giữ CẢ HAI nhóm và câu phải mang `motChieu: true`. Cổng tự tính, không gọi mô-đun.
      const caHai = [a, b].map(String).sort().join();
      const khongGiuCaHai = khong2.map(String).sort().join() === caHai && co2.length === 1;
      for (const [chuSo, kia] of [[a, b], [b, a]]) {
        const s = loadSoTay(chuSo);
        if (!s) continue;
        const khoaLoaiTru = new Set();
        for (const x of s.loaiTru || []) {
          if (!x || !x.dieuKien || !nhomTrong(x.sangNhom).includes(kia)) continue;
          const cc = x.canCuLoaiTru && x.canCuLoaiTru.trich ? x.canCuLoaiTru : x;
          khoaLoaiTru.add(khoaCua(cc.nguon || `so-tay.${chuSo}`, cc.trich || x.dieuKien));
        }
        for (const x of s.phanBiet || []) {
          if (!x || !x.hoi || khoaCua(x.nguon || `so-tay.${chuSo}`, x.trich || x.hoi) !== c.khoa || !nhomTrong(x.neuCo).includes(co2[0])) continue;
          if (x.haiChieu === true) {
            const hopLeKhong = kiemCanCuKhongSoTay(x, [chuSo, kia]) === null;
            if (!hopLeKhong) {
              if (khongGiuCaHai && c.motChieu === true) khop = true;
              else { khop = true; them('HAI_CHIEU_THIEU_CAN_CU_KHONG'); }
            } else if (khong2.length === 1 && nhomTrong(x.neuKhong).includes(khong2[0]) && c.motChieu !== true) {
              khop = true;
              const duHaiTrich = Array.isArray(c.canCuCau)
                && c.canCuCau.length >= 2
                && c.canCuCau.some((cc) => cc && cc.nguon === String(x.nguonKhong) && cc.trich === String(x.trichKhong));
              if (!duHaiTrich) them('HAI_CHIEU_THIEU_CAN_CU_KHONG');
            }
          } else if (khoaLoaiTru.has(c.khoa)) {
            if (khongGiuCaHai && c.motChieu === true) khop = true;
          } else if (khong2.length === 1 && nhomTrong(x.neuKhong).includes(khong2[0]) && c.motChieu !== true) {
            khop = true;
          }
        }
        if (khoaLoaiTru.has(c.khoa) && co2[0] === kia && khongGiuCaHai && c.motChieu === true) khop = true;
      }
      if (!khop) them('NHANH_KHONG_KHOP_SO_TAY');
    }
    // Ô lối ra (khế ước mục 3.1): câu chọn ô mà còn mã sống nằm ngoài câu phải kết bằng đúng một ô giữ mọi mã của câu; câu khác thì không
    // có ô này. Cổng tự tính, không gọi mô-đun.
    const lc = c.luaChon || [];
    const loiRa = lc.filter((o) => String(o.value) === '__KHAC__');
    const coSan = lc.some((o) => /(?:^|:)KHAC$/.test(String(o.value)) || String(o.labelVi).trim().toLowerCase() === 'không') || lc.every((o) => giaiKhoangTuValue(o.value));
    const can = !coSan && ungVien.map(so).some((u) => !(c.ungVienPhanBiet || []).some((m) => cungNhanh(u, String(m))));
    if (loiRa.length !== (can ? 1 : 0) || (can && (lc.at(-1) !== loiRa[0] || !mangBang(loiRa[0].giu || [], c.ungVienPhanBiet)))) them('LOI_RA_SAI');
    const cGoc = { ...c, luaChon: lc.filter((o) => !loiRa.includes(o)) }; // nhánh của nguồn: bỏ ô lối ra do cửa thêm
    if (c.nguon === 'LOP_DI_BANG' && !kiemNhanhLopDiBang(cGoc)) them('NHANH_KHONG_KHOP_NGUON');
    if (c.nguon === 'RANH_GIOI_PN6' && !kiemNhanhRanhGioiPn6(cGoc)) them('NHANH_KHONG_KHOP_NGUON');
    if (c.nguon === 'SO_TAY_BAC_SAU' && !kiemNhanhSoTayBacSau(cGoc)) them('NHANH_KHONG_KHOP_NGUON');
    if (c.nguon === 'BANG_QUYET_DINH' && !kiemNhanhBangQuyetDinh(cGoc)) them('NHANH_KHONG_KHOP_NGUON');
  });
  for (const b of (kq.biLoc || [])) if (!LY_DO_LOC.includes(b.lyDo)) them('LY_DO_LOC_LA');
  return loi;
}

/** BỘ KIỂM BẤT BIẾN cho phép áp câu trả lời. */
function kiemApDung(dauVao, kq) {
  const loi = [];
  const song = dauVao.conSong.map(String);
  const chon = (dauVao.cau.luaChon || []).find((o) => String(o.value) === String(dauVao.giaTri));
  const giu = chon ? chon.giu.map(String) : [];
  const bo = (dauVao.cau.ungVienPhanBiet || []).map(String).filter((m) => !giu.includes(m));
  const ra = [...(kq.conSong || []), ...(kq.biLoai || []).map((b) => b.ma)].map(String);
  if (ra.length !== song.length || !song.every((m) => ra.includes(m))) loi.push('MAT_UNG_VIEN');
  if ((kq.biLoai || []).some((b) => !bo.some((x) => String(b.ma).startsWith(x)))) loi.push('LOAI_NGOAI_PHAM_VI');
  if ((kq.biLoai || []).some((b) => !Array.isArray(b.canCuCau) || !b.canCuCau.length || !(b.duKien || []).includes(dauVao.cau.khoa))) loi.push('LOAI_THIEU_CAN_CU');
  if (!(kq.conSong || []).length) loi.push('LOAI_SACH_UNG_VIEN');
  if ((String(dauVao.giaTri) === 'KHONG_RO' || !chon) && (kq.biLoai || []).length) loi.push('KHONG_RO_MA_VAN_LOAI');
  return loi;
}

// ── Chặng 1: luật sắt nội dung ──────────────────────────────────────────────────────────────────────────
const bangCoRaw = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([...(bangCoRaw.co || []).map((c) => c.ten), ...Object.keys(bangCoRaw.tenNgoaiMa?.ten || {})]);
for (const tep of TEP_S8) {
  kiem(`tệp ${tep} tồn tại`, co(tep));
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  kiem(`tệp ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...new Set([...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)].map((m) => m[0]).filter((c) => !tapCoHopLe.has(c)))];
  kiem(`tệp ${tep} không chứa cờ viết hoa lạ chưa khai báo`, coLa.length === 0, JSON.stringify(coLa));
}
const kheUoc = co(TEP_KHE_UOC) ? doc(TEP_KHE_UOC) : '';
const phieu = co(TEP_PHIEU) ? doc(TEP_PHIEU) : '';
const adr = co(TEP_ADR) ? doc(TEP_ADR) : '';
const tepMau = docJson(TEP_MAU);
const mau = Array.isArray(tepMau.mau) ? tepMau.mau : [];
const phanChung = Array.isArray(tepMau.phanChung) ? tepMau.phanChung : [];
kiem('khế ước nêu mô-đun, bốn hàm chính và cờ dự kiến chữ thường', ['lib/tri-thuc/cua-cau-hoi.js', 'hopNhatCauHoi', 'gopCau', 'apDungTraLoi', 'phanLoaiCau', 'hs_cua_cau_hoi'].every((t) => kheUoc.includes(t)));
kiem('khế ước nêu mọi lý do lọc mà cửa dùng', LY_DO_LOC.every((t) => kheUoc.includes(t)), JSON.stringify(LY_DO_LOC.filter((t) => !kheUoc.includes(t))));
kiem('khế ước nêu mọi mã vi phạm dùng trong ca phản chứng', phanChung.every((p) => kheUoc.includes(p.viPham)), JSON.stringify(phanChung.filter((p) => !kheUoc.includes(p.viPham)).map((p) => p.viPham)));
kiem('khế ước liệt kê tài sản bắt buộc tái sử dụng', ['lib/hop-dong-cau-hoi.js', 'cauPhanBietUngVien', 'lib/so-tay-gates.js', 'lib/tri-thuc/soi-truc.js', 'lib/tri-thuc/hoi-thoai.js', 'lib/tri-thuc/phan-vai-cau-hoi.js'].every((t) => kheUoc.includes(t)));
kiem('phiếu giao việc đủ Phiếu việc 6 dòng ADR-0036, Khuôn lệnh 6 mục OZV-810 và nhắc danh-sach-test.txt', ['ADR-0036', 'OZV-810', 'lib/tri-thuc/cua-cau-hoi.js', 'scripts/danh-sach-test.txt', 'scripts/do-phu-cau-hoi.mjs'].every((t) => phieu.includes(t)));
{
  const thuMucSoTay = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'so-tay');
  const tepSoTay = fs.readdirSync(thuMucSoTay).filter((f) => /^\d{4}\.json$/.test(f)).sort();
  let soHaiChieu = 0;
  const loiHaiChieu = [];
  for (const f of tepSoTay) {
    const chuSo = f.slice(0, 4);
    const st = loadSoTay(chuSo);
    for (const x of (st && st.phanBiet) || []) {
      if (!x || x.haiChieu === undefined) continue;
      soHaiChieu += 1;
      const dsNhom = [chuSo, ...nhomTrong(x.neuCo), ...nhomTrong(x.neuKhong)];
      const k = kiemCanCuKhongSoTay(x, dsNhom);
      if (k) loiHaiChieu.push(`${chuSo}:${x.neuCo}->${x.neuKhong}:${k}`);
    }
  }
  kiem('mọi bản ghi sổ tay khai haiChieu đều có nguonKhong và trichKhong nguyên văn hợp lệ', soHaiChieu === 28 && loiHaiChieu.length === 0, JSON.stringify({ soHaiChieu, loiHaiChieu }));
  kiem(
    'cổng kiemCanCuKhongSoTay bắt được bản ghi khai haiChieu thiếu trichKhong, thiếu nguonKhong, sai nguyên văn hoặc haiChieu false',
    kiemCanCuKhongSoTay({ haiChieu: true, nguonKhong: 'bieu:0403' }, ['0401', '0403']) === 'thieu-hoac-dai-trich-khong'
      && kiemCanCuKhongSoTay({ haiChieu: true, trichKhong: 'abc' }, ['0401', '0403']) === 'thieu-nguon-khong'
      && kiemCanCuKhongSoTay({ haiChieu: true, nguonKhong: 'bieu:0403', trichKhong: 'lời trích bịa hoàn toàn không có thật' }, ['0401', '0403']) === 'trich-khong-khong-nguyen-van'
      && kiemCanCuKhongSoTay({ haiChieu: false, nguonKhong: 'bieu:0403', trichKhong: 'Sữa chua' }, ['0401', '0403']) === 'hai-chieu-khong-true',
  );
}
kiem('ADR-0019 trỏ tới khế ước và ghi số đo độ phủ', [TEP_KHE_UOC, 'scripts/do-phu-cau-hoi.mjs', '8.144'].every((t) => adr.includes(t)));
kiem('tệp mẫu có ít nhất 15 ca, mã không trùng, đủ ba loại ca', mau.length >= 15 && new Set(mau.map((m) => m.id)).size === mau.length && ['HOP_NHAT', 'AP_DUNG', 'GOP'].every((l) => mau.some((m) => m.loai === l)));

// ── Chặng 2: chạy cửa thật trên ca mẫu ──────────────────────────────────────────────────────────────────
const chay = (m) => (m.loai === 'HOP_NHAT' ? C.hopNhatCauHoi(sao(m.dauVao)) : m.loai === 'GOP' ? C.gopCau(sao(m.dauVao.cau), { ungVien: m.dauVao.ungVien }) : C.apDungTraLoi(sao(m.dauVao.conSong), sao(m.dauVao.cau), m.dauVao.giaTri));
for (const m of mau) {
  const truoc = JSON.stringify(m.dauVao);
  const kq = chay(m);
  kiem(`mẫu ${m.id}: cửa không sửa đầu vào và cho kết quả như nhau khi chạy lại`, JSON.stringify(m.dauVao) === truoc && JSON.stringify(chay(m)) === JSON.stringify(kq));
  if (m.loai === 'HOP_NHAT') {
    const tom = { cau: kq.cauCoTheHoi.map((c) => ({ khoa: c.khoa, nguon: c.nguon, doTin: c.doTin, noiDung: c.noiDung, giu: Object.fromEntries(c.luaChon.map((o) => [o.value, o.giu])) })), biLocTheoLyDo: kq.thongKe.biLocTheoLyDo };
    kiem(`mẫu ${m.id}: ${kq.cauCoTheHoi.length} câu hỏi được và phần bị lọc khớp bản chụp kỳ vọng`, JSON.stringify(tom) === JSON.stringify(m.kyVong), JSON.stringify(tom).slice(0, 300));
    const viPham = kiemCauHoi(kq, m.dauVao.ungVien);
    kiem(`mẫu ${m.id}: đầu ra thật qua bộ kiểm bất biến (0 vi phạm)`, viPham.length === 0, viPham.join(', '));
    kiem(`mẫu ${m.id}: mọi câu bị lọc đều mang một lý do có trong bảng`, kq.biLoc.every((b) => LY_DO_LOC.includes(b.lyDo)));
    kiem(`mẫu ${m.id}: không câu nào biến mất (số câu vào khâu gộp = số câu hỏi được + số câu bị lọc ở khâu gộp)`, kq.thongKe.soCauVao === kq.cauCoTheHoi.length + kq.biLoc.filter((b) => !LY_DO_DAU_DOC.includes(b.lyDo)).length, `vào ${kq.thongKe.soCauVao}, hỏi được ${kq.cauCoTheHoi.length}`);
  } else if (m.loai === 'GOP') {
    const tom = { khoa: kq.cauCoTheHoi.map((c) => c.khoa), doTin: kq.cauCoTheHoi.map((c) => c.doTin), soCanCu: kq.cauCoTheHoi.map((c) => c.canCuCau.length), biLoc: kq.biLoc.map((b) => ({ khoa: b.khoa, lyDo: b.lyDo })) };
    kiem(`mẫu ${m.id}: kết quả gộp khớp kỳ vọng`, JSON.stringify(tom) === JSON.stringify(m.kyVong), JSON.stringify(tom).slice(0, 300));
    kiem(`mẫu ${m.id}: số câu vào bằng số câu hỏi được cộng số câu bị lọc`, m.dauVao.cau.length === kq.cauCoTheHoi.length + kq.biLoc.length);
  } else {
    kiem(`mẫu ${m.id}: kết quả áp câu trả lời khớp kỳ vọng`, JSON.stringify(kq) === JSON.stringify(m.kyVong), JSON.stringify(kq).slice(0, 300));
    const viPham = kiemApDung(m.dauVao, kq);
    kiem(`mẫu ${m.id}: qua bộ kiểm bất biến của phép áp (0 vi phạm)`, viPham.length === 0, viPham.join(', '));
  }
}
kiem('s8-01 và s8-03: có câu tham chiếu bị lọc, đúng lý do', ['s8-01', 's8-03'].every((id) => (mau.find((m) => m.id === id).kyVong.biLocTheoLyDo.CAU_THAM_CHIEU || 0) >= 1));
kiem('s8-02: ba trục thành ba câu, hai trục chỉ hỏi bị lọc', mau.find((m) => m.id === 's8-02').kyVong.cau.filter((c) => c.nguon === 'SOI_TRUC').length === 3 && mau.find((m) => m.id === 's8-02').kyVong.biLocTheoLyDo.TRUC_CHI_HOI === 2);
kiem('phân loại câu: câu gọi nhóm, chương, phần, mã, chú giải là tham chiếu; câu về đặc tính là dữ kiện',
  ['Hàng hoá có phải là sơn thuộc nhóm 32.08?', 'Hàng có thuộc các nhóm từ 04.01 đến 04.04 không?', 'Có phải vải thuộc Chương 59?', 'Hàng thuộc Phần XVI?', 'Có thoả Chú giải 2 không?', 'Hàng mang mã 8501 phải không?'].every((t) => C.phanLoaiCau(t) === 'THAM_CHIEU')
  && ['Vải dệt kim sợi dọc có tạo vòng lông?', 'Chiều rộng của hàng là bao nhiêu mm?', 'Thành phần vi sinh vật có lợi là gì?', 'Hàng là dải cách điện?'].every((t) => C.phanLoaiCau(t) === 'DU_KIEN'));
{
  const dai = 'nhóm 3 '.repeat(40000);
  const t0 = Date.now();
  C.phanLoaiCau(dai); C.gopCau([{ khoa: 'k', nguon: 'SO_TAY', doTin: 'AI_DA_KIEM', noiDung: dai, ungVienPhanBiet: ['7210', '7212'], luaChon: [{ value: 'CO', labelVi: 'Có', giu: ['7210'] }, { value: 'KHONG', labelVi: 'Không', giu: ['7212'] }], canCuCau: [{ nguon: 'x', trich: 'y' }], vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM' }], { ungVien: ['7210', '7212'] });
  C.hopNhatCauHoi({ ungVien: ['7210', '7212', '8504', '8507', '3901', '3902'], moTa: 'thép '.repeat(40000) });
  kiem('chịu tải: chữ 40.000 từ lặp xử lý dưới 2 giây trên đủ 7 đầu đọc (luật 9 quy tắc 6b)', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

// ── Chặng 3: phản chứng ─────────────────────────────────────────────────────────────────────────────────
const SUA = {
  'pc-01': (kq) => { kq.cauCoTheHoi[0].noiDung += ' (có → nhóm 40.16; không → nhóm 39.26)'; },
  'pc-02': (kq) => { kq.cauCoTheHoi[0].noiDung = 'Hàng hoá có phải là sơn thuộc nhóm 32.08?'; },
  'pc-03': (kq) => { kq.cauCoTheHoi[0].doTin = 'AI_NHAP'; },
  'pc-04': (kq) => { for (const o of kq.cauCoTheHoi[0].luaChon) o.giu = [...kq.cauCoTheHoi[0].ungVienPhanBiet]; },
  'pc-05': (kq) => { [kq.cauCoTheHoi[0], kq.cauCoTheHoi[1]] = [kq.cauCoTheHoi[1], kq.cauCoTheHoi[0]]; },
  'pc-06': (kq) => { kq.cauCoTheHoi[0].canCuCau = []; },
  'pc-07': (kq) => { kq.conSong = kq.conSong.filter((m) => m !== '8544'); kq.biLoai.push({ ma: '8544', canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:CHIEU_RONG'] }); },
  'pc-08': (kq) => { kq.biLoai = kq.biLoai.filter((b) => b.ma !== '7208'); },
  'pc-09': (kq) => { const c = kq.cauCoTheHoi.find((x) => x.khoa === 'truc:CHIEU_RONG'); c.luaChon.find((o) => o.value === 'DUOI_600').giu.push('7210'); c.luaChon.find((o) => o.value === 'TU_600').giu = c.luaChon.find((o) => o.value === 'TU_600').giu.filter((m) => m !== '7210'); },
  'pc-10': (kq) => { delete kq.cauCoTheHoi[0].vaiTroNguoiTraLoi; },
  'pc-11': (kq) => { kq.cauCoTheHoi[1].khoa = kq.cauCoTheHoi[0].khoa; },
  'pc-12': (kq) => { kq.cauCoTheHoi.find((x) => x.nguon === 'SOI_TRUC').canCuCau[0].trich += ' x'; },
  'pc-13': (kq) => { const c = kq.cauCoTheHoi.find((x) => x.nguon === 'SO_TAY'); const [a, b] = c.luaChon; [a.giu, b.giu] = [b.giu, a.giu]; },
  'pc-14': (kq) => { kq.biLoc[0].lyDo = 'TU_DAT'; },
  'pc-15': (kq) => { kq.biLoai[0].canCuCau = []; },
  'pc-16': (kq) => { kq.biLoai.push(...kq.conSong.map((ma) => ({ ma, canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:CHIEU_RONG'] }))); kq.conSong = []; },
  'pc-17': (kq) => { const ma = kq.conSong.pop(); kq.biLoai.push({ ma, canCuCau: [{ nguon: 'x', trich: 'y' }], duKien: ['truc:CHIEU_RONG'] }); },
  'pc-18': (kq) => {
    const c = kq.cauCoTheHoi.find((x) => x.nguon === 'LOP_DI_BANG');
    const a = c.luaChon.find((o) => o.value === 'LC_1');
    const b = c.luaChon.find((o) => o.value === 'LC_2');
    [a.giu, b.giu] = [b.giu, a.giu];
  },
  'pc-19': (kq) => {
    const c = kq.cauCoTheHoi.find((x) => x.nguon === 'RANH_GIOI_PN6');
    const a = c.luaChon.find((o) => o.value === 'CO');
    const b = c.luaChon.find((o) => o.value === 'KHONG');
    [a.giu, b.giu] = [b.giu, a.giu];
  },
  'pc-20': (kq) => {
    const c = kq.cauCoTheHoi.find((x) => x.khoa === 'soTayTieuChi6:8501:congSuat');
    const a = c.luaChon.find((o) => o.value === 'KHONG_QUA_37,5');
    const b = c.luaChon.find((o) => o.value === 'TREN_750');
    [a.giu, b.giu] = [b.giu, a.giu];
  },
  'pc-21': (kq) => {
    const c = kq.cauCoTheHoi.find((x) => x.khoa === 'bangQuyetDinh:CF-storage-vs-converter:energyFunction');
    const a = c.luaChon.find((o) => o.value === 'store');
    const b = c.luaChon.find((o) => o.value === 'convert');
    [a.giu, b.giu] = [b.giu, a.giu];
  },
  'pc-22': (kq) => {
    const bd = C.dauDocBanDo4So({ ungVien: ['2507', '2508'], moTa: 'Đất sét tự nhiên' }).cau[0];
    kq.cauCoTheHoi.push({ ...bd, loaiCau: 'DU_KIEN', uuTien: kq.cauCoTheHoi.length + 1 });
  },
  'pc-23': (kq) => {
    const c = kq.cauCoTheHoi.find((x) => x.khoa === 'phanBietNhom:2504|2803:fb147931');
    c.canCuCau = c.canCuCau.slice(0, 1);
  },
  'pc-24': (kq) => { const c = kq.cauCoTheHoi.find((x) => x.khoa === 'truc:CACH_CAN'); c.luaChon = c.luaChon.filter((o) => o.value !== '__KHAC__'); },
  'pc-25': (kq) => { const c = kq.cauCoTheHoi.find((x) => x.khoa === 'truc:CACH_CAN'); c.luaChon.find((o) => o.value === '__KHAC__').giu = ['7208']; },
};
kiem('có ít nhất 13 ca phản chứng, ca nào cũng có hàm sửa trong cổng', phanChung.length >= 13 && phanChung.every((p) => typeof SUA[p.id] === 'function'));
kiem('mỗi mã vi phạm của hai bộ kiểm bất biến có ít nhất một ca phản chứng', MA_VI_PHAM.every((ma) => phanChung.some((p) => p.viPham === ma)), MA_VI_PHAM.filter((ma) => !phanChung.some((p) => p.viPham === ma)).join(', '));
kiem('khế ước mục 8 liệt kê đúng các mã vi phạm đó', MA_VI_PHAM.every((ma) => kheUoc.includes(`\`${ma}\``)));
for (const p of phanChung) {
  const goc = mau.find((m) => m.id === p.tuCa);
  if (!goc || typeof SUA[p.id] !== 'function') { kiem(`phản chứng ${p.id}: có ca gốc và hàm sửa`, false); continue; }
  const kq = sao(chay(goc));
  SUA[p.id](kq);
  const viPham = goc.loai === 'AP_DUNG' ? kiemApDung(goc.dauVao, kq) : kiemCauHoi(kq, goc.dauVao.ungVien);
  kiem(`phản chứng ${p.id} (${p.sua}): bộ kiểm bắt được ${p.viPham}`, viPham.includes(p.viPham), `bắt được: ${viPham.join(', ') || '(không gì)'}`);
}

xong();
