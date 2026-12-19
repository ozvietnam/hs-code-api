// scripts/sinh-du-lieu-day-cau-mo-buoc-0.mjs — Sinh bộ dữ liệu huấn luyện tất định cho câu mở Bước 0 hoiMoBuoc0 (#3099).
// Không gọi mạng, không dùng dữ liệu khách hàng thật, chỉ đọc tiền lệ nửa DUC, khử trùng cụm theo nguonId/Jaccard, kiểm lọt 0 với 1.815 ca.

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
const { hieuHangBuoc0 } = require('../lib/tri-thuc/buoc-0-hieu-hang');
const { KHOA_HOI_MO_BUOC_0, NGUON_HOI_MO_BUOC_0, laMoDauKhongNghia } = require('../lib/tri-thuc/ghep-chuoi');
const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi');

const VAI_TRO_HOP_LE_MO = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_HOP_LE_MO = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'NHAP_THONG_SO_SO', 'TAI_MSDS_CATALOG']);

// Pha trộn lời mở đầu Phương án B (<3 từ có nghĩa) và các lời mở đầu thiếu chất liệu/công dụng để phủ đa dạng câu hỏi Bước 0
const MO_DAU_THIEU_DU_KIEN = [
  'Hàng mẫu',
  'Linh kiện',
  'Phụ tùng',
  'Sản phẩm mới',
  'Mặt hàng mới',
  'Hàng hóa nhập khẩu',
  'Vật tư công nghiệp',
  'Sản phẩm chưa rõ chất liệu và công dụng',
];

const KHUON_STUB_THIEU_THONG_TIN = [
  (k, n) => `Mục hàng mã SP-${k} số lượng ${n} đơn vị, chưa rõ đặc tính.`,
  (k, n) => `Ký hiệu tham chiếu M-${k} ghi nhận ${n} khoản, chưa có mô tả chi tiết.`,
  (k, n) => `Số hiệu chứng từ CT-${k} gồm ${n} mục kê khai, chờ bổ sung thông tin.`,
  (k, n) => `Lô đối chiếu ĐC-${k} có ${n} dòng dữ liệu, hiện chưa nêu chủng loại.`,
];

const RE_LOI_CHUA_TACH = /(?:chưa tách được mô tả|không có (?:data|dữ liệu|thông tin) mô tả|hàng hóa theo thông báo)/iu;
const RE_TIEN_TO_THU_TUC = /^(?:theo hồ sơ xác định trước mã số[^:]*:\s*|thông tin mặt hàng như sau\s*:\s*|\d+\.\s*tóm tắt mô tả(?:\s+hàng hóa)?[^:]*:\s*|tóm tắt mô tả(?:\s+hàng hóa)?[^:]*:\s*|[-–—]\s*thành phần,?\s*cấu tạo\s*:\s*|[-–—]\s*công dụng\s*:\s*)+/iu;
const RE_MO_DAU_THU_TUC_HOAC_CUT = /^(?:theo hồ sơ|\d+\.\s*tóm tắt|thông tin mặt hàng|hàng hóa theo thông báo)/iu;
const RE_DUOI_CUT = /(?:gồm(?:\s+có)?|như\s+sau|cấu\s+tạo\s+gồm|bằng|gắn|dùng\s+cho|của|từ|với|theo|hoặc|và)$/iu;

function mod(a, b) {
  if (!b || b <= 0) return 0;
  return a - Math.floor(a / b) * b;
}

function chiSoBam(khoa, tran) {
  if (!tran || tran <= 0) return 0;
  return mod(parseInt(sha256Hex(khoa).slice(0, 8), 16), tran);
}

function tapTuCoNghiaDonGian(chuoi) {
  const sach = String(chuoi == null ? '' : chuoi).normalize('NFC').toLowerCase().trim();
  const tokens = sach.match(/[\p{L}\p{N}]+/gu) || [];
  const ra = new Set();
  for (const t of tokens) {
    if (/^\p{L}{2,}$/u.test(t) || /[\u3400-\u9fff\uf900-\ufaff]/.test(t)) ra.add(t);
  }
  return ra;
}

function demTuMoi(dapAn, moDau) {
  const goc = tapTuCoNghiaDonGian(moDau);
  let dem = 0;
  for (const w of tapTuCoNghiaDonGian(dapAn)) {
    if (!goc.has(w)) dem += 1;
  }
  return dem;
}

function lamSachVanBanMoTa(text) {
  let s = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  let truoc = '';
  while (s !== truoc) {
    truoc = s;
    s = s.replace(RE_TIEN_TO_THU_TUC, '').replace(/^[-\s•]+/, '').trim();
  }
  return s;
}

function layCauHoiMoTuB0(moDau) {
  let b0 = null;
  try {
    b0 = hieuHangBuoc0({ moTaKhach: String(moDau || '') });
  } catch {
    return null;
  }
  const ds = Array.isArray(b0?.cauHoiMoCua4So) ? b0.cauHoiMoCua4So : [];
  const c0 = ds.find(
    (c) => c
      && String(c.noiDung || '').trim()
      && phanLoaiCau(c.noiDung) === 'DU_KIEN'
      && Array.isArray(c.canCuCau)
      && c.canCuCau.length > 0
      && VAI_TRO_HOP_LE_MO.has(c.vaiTroNguoiTraLoi)
      && HINH_THUC_HOP_LE_MO.has(c.hinhThucThuThap),
  );
  if (!c0) return null;
  return {
    khoa: KHOA_HOI_MO_BUOC_0,
    nguon: NGUON_HOI_MO_BUOC_0,
    loaiCau: 'DU_KIEN',
    cauMo: true,
    noiDung: String(c0.noiDung).trim(),
    vaiTroNguoiTraLoi: c0.vaiTroNguoiTraLoi,
    hinhThucThuThap: c0.hinhThucThuThap,
    canCuCau: c0.canCuCau.map((x) => (typeof x === 'string' ? x : { ...x })),
    luaChon: [],
  };
}

/** Tách câu an toàn không cắt ngang số thập phân (0.20mm), số hàng nghìn (1.000) hay số thứ tự (2. ...). */
function tachMenhDeAnToan(text) {
  const s = String(text || '');
  const ketQua = [];
  let batDau = 0;
  let doSauNgoac = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[') { doSauNgoac += 1; continue; }
    if ((ch === ')' || ch === ']') && doSauNgoac > 0) { doSauNgoac -= 1; continue; }
    if (doSauNgoac > 0) continue;
    if (ch !== ';' && ch !== '.') continue;
    const sau = i + 1 < s.length ? s[i + 1] : '';
    if (sau && !/\s/.test(sau)) continue; // Tránh cắt 0.20mm, 1.000kg
    if (ch === '.') {
      const truoc = s.slice(batDau, i).trim();
      if (/(?:^|\s)\d{1,3}$/.test(truoc)) continue; // Tránh tách số thứ tự "2. Tóm tắt"
    }
    const doan = s.slice(batDau, i).replace(/^[-\s]+/, '').trim();
    if (doan) ketQua.push(doan);
    batDau = i + 1;
  }
  const cuoi = s.slice(batDau).replace(/^[-\s]+/, '').trim();
  if (cuoi) ketQua.push(cuoi);
  return ketQua;
}

/** Tìm ranh giới ` - ` / ` – ` / ` — ` / `: ` đầu tiên nằm ngoài ngoặc đơn/vuông. */
function tachDoiMoDauVaSau(text) {
  const s = String(text || '');
  let doSau = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(' || ch === '[') { doSau += 1; continue; }
    if ((ch === ')' || ch === ']') && doSau > 0) { doSau -= 1; continue; }
    if (doSau > 0) continue;
    if (ch === ':' && i + 1 < s.length && /\s/.test(s[i + 1])) {
      const mSp = /^:\s+/.exec(s.slice(i));
      if (mSp) return { truoc: s.slice(0, i), sau: s.slice(i + mSp[0].length) };
    }
    if (/\s/.test(ch)) {
      const mDash = /^\s[-–—]\s/.exec(s.slice(i));
      if (mDash) return { truoc: s.slice(0, i), sau: s.slice(i + mDash[0].length) };
    }
  }
  return null;
}

/** Đóng/lùi trước dấu ngoặc '(' hoặc '[' chưa đóng và cắt đúng ranh giới tự nhiên, không cắt số thập phân. */
function catGonRanhGioiAnToan(text, maxLen) {
  const s = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s) return '';

  const layViTriNgoacMoThua = (str) => {
    const stack = [];
    for (let i = 0; i < str.length; i += 1) {
      if (str[i] === '(' || str[i] === '[') stack.push(i);
      else if (str[i] === ')' || str[i] === ']') {
        if (stack.length === 0) return -2; // Dư ngoặc đóng trong chuỗi
        stack.pop();
      }
    }
    return stack.length > 0 ? stack[0] : -1;
  };

  let ket = s;
  if (s.length > maxLen) {
    const cat = s.slice(0, maxLen);
    let diemCat = -1;
    let doSau = 0;
    for (let i = 0; i < cat.length - 1; i += 1) {
      const c = cat[i];
      if (c === '(' || c === '[') doSau += 1;
      else if ((c === ')' || c === ']') && doSau > 0) doSau -= 1;
      if (doSau > 0) continue;
      if ((c === ';' || c === '.' || c === ',') && cat[i + 1] === ' ') {
        if (c === '.' && /\d$/.test(cat.slice(0, i))) continue;
        if (i >= Math.floor(maxLen * 0.35)) diemCat = i;
      }
    }
    if (diemCat < 0) {
      const sp = cat.lastIndexOf(' ');
      if (sp >= 15) diemCat = sp;
    }
    ket = diemCat >= 15 ? cat.slice(0, diemCat) : cat;
  }

  const ngoacThua = layViTriNgoacMoThua(ket);
  if (ngoacThua === -2) return '';
  if (ngoacThua >= 12) {
    ket = ket.slice(0, ngoacThua);
  } else if (ngoacThua >= 0) {
    return '';
  }

  ket = ket.replace(/[,;:\-\s]+$/, '').trim();
  return layViTriNgoacMoThua(ket) === -1 ? ket : '';
}

function chonTrichNguyenVan(hoSoThat, moDau) {
  const s = String(hoSoThat || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length < 15 || RE_LOI_CHUA_TACH.test(s)) return '';
  const cacMenhDe = tachMenhDeAnToan(s).filter((x) => x.length >= 15);
  for (const md of cacMenhDe) {
    const sach = catGonRanhGioiAnToan(md, 130);
    if (
      sach.length >= 15
      && s.includes(sach)
      && demTuMoi(sach, moDau) >= 2
      && !laMoDauKhongNghia(sach)
      && !RE_TIEN_TO_THU_TUC.test(sach)
    ) {
      return sach;
    }
  }
  const cat = catGonRanhGioiAnToan(s.replace(/^[-\s]+/, ''), 120);
  if (cat.length >= 15 && s.includes(cat) && demTuMoi(cat, moDau) >= 1 && !RE_TIEN_TO_THU_TUC.test(cat)) {
    return cat;
  }
  return '';
}

function rutDapAnTuHoSo(hoSoThat, moDau) {
  const sach = lamSachVanBanMoTa(hoSoThat);
  if (sach.length < 15 || RE_LOI_CHUA_TACH.test(sach)) return '';
  const dapAn = catGonRanhGioiAnToan(sach, 200);
  if (dapAn.length < 15 || dapAn === 'KHONG_RO' || laMoDauKhongNghia(dapAn)) return '';
  if (demTuMoi(dapAn, moDau) < 2) return '';
  return dapAn;
}

function hoSoTraLoiDuocCauHoi(noiDungCau, b0Sau) {
  const net = b0Sau?.bonNetHinhDung || {};
  const qLower = String(noiDungCau || '').toLowerCase();
  if (qLower.includes('bộ phận/bo mạch') || qLower.includes('bộ phận/linh kiện')) {
    return !b0Sau?.laBoPhanRoi && Boolean(net.congDung || net.cachLamViec);
  }
  if (qLower.includes('chất liệu cấu thành chính') || qLower.includes('làm từ chất liệu chính nào')) {
    return Boolean(net.chatLieu);
  }
  if (qLower.includes('dùng cho công dụng gì') || qLower.includes('mục đích sử dụng chính')) {
    return Boolean(net.congDung || net.cachLamViec || b0Sau?.veDuocSanPham);
  }
  return Boolean(
    net.chatLieu || net.dangTonTaiKichThuoc || net.congDung || net.cachLamViec || b0Sau?.veDuocSanPham || b0Sau?.choPhepTimUngVien,
  );
}

function thuThapTienLeDuc(precedentsRaw, chiMucBoThu, gioiHan = 0) {
  const theoMoTa = new Map();
  // Sắp xếp khóa ưu tiên mã 8 số lên trước mã 6/4 số, loại Chương 98
  const khoaList = Object.keys(precedentsRaw || {})
    .filter((k) => !k.startsWith('98'))
    .sort((a, b) => ((b.length === 8 ? 1 : 0) - (a.length === 8 ? 1 : 0)) || a.localeCompare(b));

  for (const maKhoa of khoaList) {
    const arr = precedentsRaw[maKhoa];
    if (!Array.isArray(arr)) continue;
    const maDung = /^\d{8}$/.test(maKhoa) ? maKhoa : null;
    for (const o of arr) {
      if (!o || lyDoBanGhiHong(o)) continue;
      const so = chuanSoThongBao(o.tbTchqNumber);
      if (!so || nuaCuaSo(so) !== 'DUC') continue;
      const productName = lamSachVanBanMoTa(o.productName);
      if (productName.length < 20 || RE_LOI_CHUA_TACH.test(productName)) continue;
      const canonicalKey = khongDau(productName);
      if (!canonicalKey) continue;
      const nguonId = `tb:${so}`;
      if (kiemBanGhiLotBoThu({ id: nguonId, nguonId, moTa: productName }, chiMucBoThu)) continue;
      if (!theoMoTa.has(canonicalKey)) {
        theoMoTa.set(canonicalKey, {
          nguonId,
          productName,
          maDung,
          nhomDung: /^\d{4,8}$/.test(maKhoa) ? maKhoa.slice(0, 4) : null,
          canonicalKey,
        });
      }
    }
  }
  const ds = [...theoMoTa.values()].sort((a, b) => (
    a.nguonId.localeCompare(b.nguonId) || a.canonicalKey.localeCompare(b.canonicalKey)
  ));
  return gioiHan > 0 ? ds.slice(0, gioiHan) : ds;
}

/** Gom cụm chống rò giữa train/val/holdout theo nguonId, tiền tố 48 ký tự đầu, dapAn/trich trùng và Jaccard moTa >= 0.65. */
function ganPhanTheoCum(banGhiDuong) {
  const n = banGhiDuong.length;
  const cha = Array.from({ length: n }, (_, i) => i);
  const tim = (x) => {
    let r = x;
    while (cha[r] !== r) r = cha[r];
    let cur = x;
    while (cur !== r) { const nx = cha[cur]; cha[cur] = r; cur = nx; }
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

  const tokenSets = [];
  const nguocToken = new Map();
  for (let i = 0; i < n; i += 1) {
    const r = banGhiDuong[i];
    const mk = khongDau(r.moTa);
    noiKhoa(`id:${r.nguonId}`, i);
    noiKhoa(`mk:${mk}`, i);
    if (mk.length >= 24) noiKhoa(`p48:${mk.slice(0, 48)}`, i);
    const dk = khongDau(r.dapAn);
    if (dk) noiKhoa(`dap:${dk}`, i);
    const tk = khongDau(r.trich);
    if (tk) noiKhoa(`tr:${tk}`, i);

    const tokens = new Set(mk.split(/[^a-z0-9]+/).filter((t) => t.length >= 3));
    tokenSets.push(tokens);
    for (const t of tokens) {
      if (!nguocToken.has(t)) nguocToken.set(t, []);
      nguocToken.get(t).push(i);
    }
  }

  for (let i = 0; i < n; i += 1) {
    const sA = tokenSets[i];
    if (sA.size === 0) continue;
    const minOverlap = Math.ceil((0.65 / 1.65) * sA.size);
    const demChung = new Map();
    // Chỉ cần quét từ ít gặp nhất cho tới đủ điều kiện (nguyên lý pigeonhole hoặc quét hết trừ từ quá phổ biến > 0.35*n)
    const nguongTanSuat = Math.max(400, Math.floor(n * 0.4));
    for (const t of sA) {
      const dsIdx = nguocToken.get(t);
      if (!dsIdx || dsIdx.length > nguongTanSuat) continue;
      for (const j of dsIdx) {
        if (j > i) demChung.set(j, (demChung.get(j) || 0) + 1);
      }
    }
    for (const [j, chung] of demChung.entries()) {
      if (chung < minOverlap || tim(i) === tim(j)) continue;
      const sB = tokenSets[j];
      let exactInter = 0;
      for (const t of sA) if (sB.has(t)) exactInter += 1;
      const hopTap = sA.size + sB.size - exactInter;
      if (hopTap > 0 && exactInter / hopTap >= 0.65) hop(i, j);
    }
  }

  const gocCum = new Map();
  for (let i = 0; i < n; i += 1) {
    const r = tim(i);
    const nid = banGhiDuong[i].nguonId;
    if (!gocCum.has(r) || nid < gocCum.get(r)) gocCum.set(r, nid);
  }
  for (let i = 0; i < n; i += 1) {
    banGhiDuong[i].phan = chonPhanTheoBam(`cum:${gocCum.get(tim(i))}`);
  }
}

function taoBanGhi({ id, nguonDuLieu, nguonId, phienBanDuLieu, moTa, moDauKhach, maDung, nhomDung, cauHoi, dapAn, trich, laDapAnAm, phan }) {
  return {
    id,
    nguon: cauHoi.nguon,
    nguonDuLieu,
    nguonId,
    phienBanDuLieu,
    loaiCau: cauHoi.loaiCau,
    moTa,
    moDauKhach,
    maDung: maDung || null,
    nhomDung: nhomDung || null,
    khoa: cauHoi.khoa,
    cauMo: true,
    noiDung: cauHoi.noiDung,
    vaiTroNguoiTraLoi: cauHoi.vaiTroNguoiTraLoi,
    hinhThucThuThap: cauHoi.hinhThucThuThap,
    canCuCau: cauHoi.canCuCau,
    luaChon: [],
    dapAn,
    trich,
    laDapAnAm,
    phan,
  };
}

export function sinhDuLieuCauMoBuoc0(tuyChon = {}) {
  const kqRa = kiemTraDuongDanRaAnToan(tuyChon.ra || '');
  if (!kqRa.ok) throw new Error(kqRa.lyDo || 'Duong dan --ra khong hop le');
  const outDir = kqRa.absOut;

  const gioiHanTienLe = Number.isFinite(tuyChon.gioiHanTienLe) ? Math.max(0, Math.floor(tuyChon.gioiHanTienLe)) : 0;
  const soMauAm = Number.isFinite(tuyChon.soMauAm) ? Math.max(0, Math.floor(tuyChon.soMauAm)) : 450;

  const precedentsRaw = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
  const phienBanDuLieu = docPhienBanDuLieu();
  const chiMucBoThu = xayChiMucBoThu3099();
  const dsTienLe = thuThapTienLeDuc(precedentsRaw, chiMucBoThu, gioiHanTienLe);

  const banGhiDuong = [];
  const tapSplitKeyDung = new Set(dsTienLe.map((u) => u.canonicalKey));
  const tapNoiDungCau = new Set();

  for (let i = 0; i < dsTienLe.length; i += 1) {
    const uv = dsTienLe[i];
    const hashBase = sha256Hex(`${uv.nguonId}|${uv.canonicalKey}`).slice(0, 16);

    // 1. Trường hợp tách đôi tự nhiên (ngoài ngoặc) có bảo vệ ranh giới và thủ tục
    const capTach = tachDoiMoDauVaSau(uv.productName);
    if (capTach) {
      const truoc = lamSachVanBanMoTa(capTach.truoc);
      const sau = lamSachVanBanMoTa(capTach.sau);
      if (
        truoc.length >= 3
        && !RE_MO_DAU_THU_TUC_HOAC_CUT.test(truoc)
        && !RE_DUOI_CUT.test(truoc)
        && sau.length >= 18
        && !RE_LOI_CHUA_TACH.test(sau)
      ) {
        const cauTach = layCauHoiMoTuB0(truoc);
        if (cauTach) {
          const b0Sau = hieuHangBuoc0({ moTaKhach: sau });
          if (hoSoTraLoiDuocCauHoi(cauTach.noiDung, b0Sau)) {
            const trich = chonTrichNguyenVan(sau, truoc);
            const dapAn = rutDapAnTuHoSo(sau, truoc);
            if (trich && dapAn && !kiemBanGhiLotBoThu({ id: `${uv.nguonId}:m0`, nguonId: uv.nguonId, moTa: sau }, chiMucBoThu)) {
              tapSplitKeyDung.add(khongDau(sau));
              tapNoiDungCau.add(cauTach.noiDung);
              banGhiDuong.push(taoBanGhi({
                id: `tien_le_tach:${hashBase}:m0`,
                nguonDuLieu: 'tien_le_tach',
                nguonId: uv.nguonId,
                phienBanDuLieu,
                moTa: sau,
                moDauKhach: truoc,
                maDung: uv.maDung,
                nhomDung: uv.nhomDung,
                cauHoi: cauTach,
                dapAn,
                trich,
                laDapAnAm: false,
                phan: 'train',
              }));
            }
          }
        }
      }
    }

    // 2. Trường hợp lời mở đầu ngắn/mơ hồ (phương án B <3 từ hoặc thiếu chất liệu/công dụng) trên tiền lệ nửa DUC
    const b0Full = hieuHangBuoc0({ moTaKhach: uv.productName });
    const tuDau = uv.productName.split(/\s+/).slice(0, 2).join(' ').replace(/[,;:\-]+$/, '').trim();
    const ungVienMoDau = [];
    if (tuDau.length >= 3 && tuDau.length < 24 && !RE_DUOI_CUT.test(tuDau)) ungVienMoDau.push(tuDau);
    ungVienMoDau.push(MO_DAU_THIEU_DU_KIEN[chiSoBam(`${uv.canonicalKey}:mo`, MO_DAU_THIEU_DU_KIEN.length)]);
    const moDauChon = ungVienMoDau[chiSoBam(`${uv.canonicalKey}:chon_mo`, ungVienMoDau.length)];

    const cauDayDu = layCauHoiMoTuB0(moDauChon);
    if (cauDayDu && hoSoTraLoiDuocCauHoi(cauDayDu.noiDung, b0Full)) {
      const trich = chonTrichNguyenVan(uv.productName, moDauChon);
      const dapAn = rutDapAnTuHoSo(uv.productName, moDauChon);
      if (trich && dapAn) {
        tapNoiDungCau.add(cauDayDu.noiDung);
        banGhiDuong.push(taoBanGhi({
          id: `tien_le_day_du:${hashBase}:m1`,
          nguonDuLieu: 'tien_le_day_du',
          nguonId: uv.nguonId,
          phienBanDuLieu,
          moTa: uv.productName,
          moDauKhach: moDauChon,
          maDung: uv.maDung,
          nhomDung: uv.nhomDung,
          cauHoi: cauDayDu,
          dapAn,
          trich,
          laDapAnAm: false,
          phan: 'train',
        }));
      }
    }
  }

  // Gom cụm trực tiếp trên tập các mẫu dương sau khi rút gọn để bảo đảm 0 rò nguonId/tiền tố/dapAn/trich/Jaccard >= 0.65
  ganPhanTheoCum(banGhiDuong);
  const banGhi = [...banGhiDuong];

  // 3. Mẫu âm KHONG_RO (chỉ khi hoSoThat thực sự không có thông tin mặt hàng, chất liệu, công dụng)
  let demAm = 0;
  let thuIndex = 0;
  while (demAm < soMauAm && thuIndex < soMauAm * 6) {
    thuIndex += 1;
    const maSo = String(1000 + thuIndex).padStart(4, '0');
    const soLuong = String(2 + mod(thuIndex * 7, 48));
    const khuonFn = KHUON_STUB_THIEU_THONG_TIN[mod(thuIndex, KHUON_STUB_THIEU_THONG_TIN.length)];
    const hoSoAm = khuonFn(maSo, soLuong);
    const keyAm = khongDau(hoSoAm);
    if (!keyAm || tapSplitKeyDung.has(keyAm)) continue;
    if (kiemBanGhiLotBoThu({ id: `stub:${maSo}`, nguonId: `stub:${maSo}`, moTa: hoSoAm }, chiMucBoThu)) continue;

    const b0Am = hieuHangBuoc0({ moTaKhach: hoSoAm });
    const netAm = b0Am?.bonNetHinhDung || {};
    if (b0Am?.veDuocSanPham || netAm.chatLieu || netAm.dangTonTaiKichThuoc || netAm.congDung || netAm.cachLamViec) {
      continue;
    }

    const moDauAm = MO_DAU_THIEU_DU_KIEN[mod(thuIndex, MO_DAU_THIEU_DU_KIEN.length)];
    const cauAm = layCauHoiMoTuB0(moDauAm);
    if (!cauAm) continue;

    tapSplitKeyDung.add(keyAm);
    tapNoiDungCau.add(cauAm.noiDung);
    const phan = chonPhanTheoBam(keyAm);
    const hashAm = sha256Hex(`stub:${maSo}:${keyAm}`).slice(0, 16);
    banGhi.push(taoBanGhi({
      id: `mau_am_thieu_thong_tin:${hashAm}:am`,
      nguonDuLieu: 'mau_am_thieu_thong_tin',
      nguonId: `stub:${maSo}`,
      phienBanDuLieu,
      moTa: hoSoAm,
      moDauKhach: moDauAm,
      maDung: null,
      nhomDung: null,
      cauHoi: cauAm,
      dapAn: 'KHONG_RO',
      trich: '',
      laDapAnAm: true,
      phan,
    }));
    demAm += 1;
  }

  banGhi.sort((a, b) => a.id.localeCompare(b.id));

  const theoPhan = { train: [], val: [], holdout: [] };
  const theoNguonDuLieu = { tien_le_tach: 0, tien_le_day_du: 0, mau_am_thieu_thong_tin: 0 };
  const theoDapAn = { CO_MO_TA: 0, KHONG_RO: 0 };

  for (const r of banGhi) {
    theoPhan[r.phan].push(r);
    theoNguonDuLieu[r.nguonDuLieu] = (theoNguonDuLieu[r.nguonDuLieu] || 0) + 1;
    if (r.laDapAnAm) theoDapAn.KHONG_RO += 1;
    else theoDapAn.CO_MO_TA += 1;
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
    phienBanKichBan: 'sinh-du-lieu-day-cau-mo-buoc-0@1',
    phienBanDuLieu,
    cauHinh: {
      gioiHanTienLe,
      soMauAm,
    },
    ungVienTienLeDuc: dsTienLe.length,
    tongViDu: banGhi.length,
    soMauCauHoiMoKhacNhau: tapNoiDungCau.size,
    theoPhan: {
      train: theoPhan.train.length,
      val: theoPhan.val.length,
      holdout: theoPhan.holdout.length,
    },
    theoNguonDuLieu,
    theoDapAn,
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
    gioiHanTienLe: 0,
    soMauAm: 450,
    json: false,
  };
  for (const a of argv) {
    if (a.startsWith('--ra=')) kq.ra = a.slice('--ra='.length);
    else if (a.startsWith('--gioi-han-tien-le=')) kq.gioiHanTienLe = Number(a.slice('--gioi-han-tien-le='.length));
    else if (a.startsWith('--so-mau-am=')) kq.soMauAm = Number(a.slice('--so-mau-am='.length));
    else if (a === '--json') kq.json = true;
  }
  return kq;
}

function main() {
  const t0 = Date.now();
  const thamSo = docThamSoCli(process.argv.slice(2));
  try {
    const kq = sinhDuLieuCauMoBuoc0(thamSo);
    const out = {
      outDir: kq.outDir,
      elapsedMs: Date.now() - t0,
      manifest: kq.manifest,
    };
    if (thamSo.json) {
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(
        `sinh-du-lieu-day-cau-mo-buoc-0: out=${kq.outDir} tongViDu=${kq.manifest.tongViDu} `
        + `coMoTa=${kq.manifest.theoDapAn.CO_MO_TA} khongRo=${kq.manifest.theoDapAn.KHONG_RO} `
        + `train=${kq.manifest.theoPhan.train} val=${kq.manifest.theoPhan.val} `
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
