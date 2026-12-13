// lib/tri-thuc/so-vong.js — Vòng học tự động, nhịp 1 "GHI" (#2988).
//
// Sau mỗi vòng trả lời của đường không LLM (Bước 0 đọc mô tả theo nhiều cách -> phễu -> bảng các trường hợp), ghi MỘT dòng
// "sổ vòng" để ban đêm gom lại (lib/tri-thuc/gom-so-vong.js) thành: (a) đầu vào cho lò Ngủ đêm đúc tên bổ trợ, (b) bảng xếp
// hạng lỗ hổng cho biết kho đang thiếu gì. Không có sổ này thì hệ thống không tự biết mình hỏng ở đâu.
//
// Luật ghi:
//   - Chỉ ghi khi bật cờ HS_SO_VONG (mặc định TẮT, khai trong data/luat/bang-co.json). Tắt cờ thì không chạm đĩa.
//   - Chữ khách gõ chỉ lưu khi lượt đó ĐỒNG Ý chia sẻ (X-OZ-Chia-Se: 1, lib/share-consent.js, #261). Không đồng ý: vẫn ghi
//     dòng kỹ thuật (số cách đọc, nhóm ứng viên, tín hiệu thiếu) nhưng KHÔNG có chữ.
//   - Chữ được che trước khi ghi: số điện thoại, thư điện tử, mã số thuế, IP nội bộ (cheThongTin) và thêm số tờ khai, số
//     hoá đơn / hợp đồng / lô, đơn giá, trị giá, số lượng. Dữ kiện kỹ thuật của hàng (25 kg/can, 220 V) được giữ.
//   - Ghi qua lib/data-paths.js (HS_DATA_DIR); hạn lưu theo docs/retention-log.md (scripts/prune-runtime-logs.mjs).
//   - Ghi là việc phụ: lỗi ghi không bao giờ làm hỏng câu trả lời cho khách.
// Không LLM, không mạng, không đổi câu trả lời.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { dataPath } = require('../data-paths');
const { isChiaSe, maLuotHienTai } = require('../share-consent');
const { cheThongTin } = require('./ghim-toa-do');

const PHIEN_BAN = 'so-vong@1';
const TEN_TEP = 'so-vong.jsonl';
const DAI_MO_TA = 300;

function coBat(env = process.env) {
  if (env && env !== process.env) {
    return ['on', '1', 'true', 'yes'].includes(String(env.HS_SO_VONG || '').trim().toLowerCase());
  }
  return ['on', '1', 'true', 'yes'].includes(String(process.env.HS_SO_VONG || '').trim().toLowerCase());
}

// Khuôn che thêm cho chữ khách. Mọi lượng từ có trần độ dài, không lồng nhau (quy tắc 6b).
const CHE_THEM = [
  [/\b\d{11,12}\b/g, '[DA_CHE_SO_TO_KHAI]'],
  [/(?:invoice|hoá đơn|hóa đơn|hợp đồng|contract|số lô|lot no|p\/o|po no|vận đơn|bill no)\s{0,3}(?:no\.?|số)?\s{0,3}[:#]?\s{0,3}[A-Za-z0-9][A-Za-z0-9/.-]{3,30}/giu, '[DA_CHE_SO_CHUNG_TU]'],
  [/(?:đơn giá|trị giá|giá trị|giá)\s{0,3}[:=]?\s{0,3}\d[\d.,]{0,20}\s{0,2}(?:usd|vnd|vnđ|đồng|cny|rmb|eur|jpy|\$)?/giu, '[DA_CHE_GIA]'],
  [/\d[\d.,]{0,20}\s{0,2}(?:usd|vnd|vnđ|cny|rmb|eur|jpy)\b/giu, '[DA_CHE_GIA]'],
  [/số lượng\s{0,3}[:=]?\s{0,3}\d[\d.,]{0,20}\s{0,2}[\p{L}]{0,8}/giu, '[DA_CHE_SO_LUONG]'],
];

/** Che thông tin riêng trong chữ khách trước khi ghi sổ. */
function cheChuKhach(chu) {
  let s = cheThongTin(String(chu == null ? '' : chu).normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 2000));
  for (const [khuon, thay] of CHE_THEM) s = s.replace(khuon, thay);
  return s.slice(0, DAI_MO_TA);
}

/**
 * Tín hiệu thiếu do máy tự gắn từ kết quả lapCacTruongHop (không cần đáp án đúng):
 *   KHONG_UNG_VIEN        : không cách đọc nào ra nhóm;
 *   KHONG_TEN_KHOP_KHO    : không nhóm nào trong danh sách có bằng chứng tên trong kho thực thể (thiếu cầu nối tên -> luật);
 *   DANH_SACH_BI_CAT      : số nhóm tìm thấy nhiều hơn số nhóm trả về (nhóm đúng có thể nằm ngoài danh sách);
 *   CAC_CACH_DOC_LECH     : có từ 3 cách đọc mà nhóm đứng đầu chỉ được một cách đọc tìm ra;
 *   CO_NHOM_BI_BAC        : có nhóm bị bác vì trái vật liệu hoặc trái trục khách nói rõ (để soát bác nhầm);
 *   THIEU_DU_KIEN_TRUC    : các nhóm đứng đầu khác nhau ở một trục luật (cách cán, phủ mạ, kiểu dệt, chiều rộng…) mà mô tả
 *                           chưa nói: máy đã sinh câu hỏi cho khách (#2989).
 */
function tinHieuThieu(kq) {
  const k = kq || {};
  const th = Array.isArray(k.truongHop) ? k.truongHop : [];
  const tk = k.thongKe || {};
  const ra = [];
  if (!th.length) ra.push('KHONG_UNG_VIEN');
  else if (!th.some((x) => x && x.bangChungTen)) ra.push('KHONG_TEN_KHOP_KHO');
  if (Number(tk.soNhomDaThay) > Number(tk.soNhomTraVe)) ra.push('DANH_SACH_BI_CAT');
  if (th.length && Number(tk.soCachDoc) >= 3 && Number(th[0].soCachDoc) <= 1) ra.push('CAC_CACH_DOC_LECH');
  if (Array.isArray(k.biBac) && k.biBac.length) ra.push('CO_NHOM_BI_BAC');
  if (Array.isArray(k.cauHoiTruc) && k.cauHoiTruc.length) ra.push('THIEU_DU_KIEN_TRUC');
  return ra;
}

/**
 * Dựng một dòng sổ vòng từ kết quả một vòng. Hàm thuần (không đọc cờ đồng ý, không ghi).
 *   dongY = true mới kèm chữ khách (đã che) và mã lượt.
 */
function taoDongSoVong({ duong, moTa, ketQua, ms = null, dongY = false, maLuot = null, luc = null } = {}) {
  const k = ketQua || {};
  const th = Array.isArray(k.truongHop) ? k.truongHop : [];
  const dong = {
    ts: luc || new Date().toISOString(),
    phienBan: PHIEN_BAN,
    duong: String(duong || '').slice(0, 80),
    ...(Number.isFinite(ms) ? { ms } : {}),
    coChu: false,
    cachDoc: (Array.isArray(k.vong) ? k.vong : []).slice(0, 10).map((v) => ({ ten: String(v.cachDoc || '').slice(0, 20), soNhom: Number(v.soNhom) || 0 })),
    ungVien: th.slice(0, 20).map((x) => ({ ma4: String(x.ma4), soCachDoc: Number(x.soCachDoc) || 0, coTen: Boolean(x.bangChungTen) })),
    biBac: (Array.isArray(k.biBac) ? k.biBac : []).slice(0, 20).map((x) => String(x.ma4)),
    laBoPhan: Boolean(k.banChat && k.banChat.laBoPhan),
    trucHoi: (Array.isArray(k.cauHoiTruc) ? k.cauHoiTruc : []).slice(0, 6).map((c) => String(c.truc).slice(0, 30)),
    tinHieu: tinHieuThieu(k),
  };
  if (dongY) {
    const chu = cheChuKhach(moTa);
    if (chu.length >= 2) { dong.coChu = true; dong.moTa = chu; }
    if (maLuot) dong.maLuot = String(maLuot).slice(0, 40);
  }
  return dong;
}

/** Ghi một vòng nếu cờ bật. Trả true khi đã ghi. Không bao giờ ném lỗi ra ngoài. */
function ghiSoVong({ duong, moTa, ketQua, ms = null } = {}) {
  if (!coBat()) return false;
  try {
    const dongY = isChiaSe();
    const dong = taoDongSoVong({ duong, moTa, ketQua, ms, dongY, maLuot: dongY ? maLuotHienTai() : null });
    fs.appendFileSync(dataPath(TEN_TEP), `${JSON.stringify(dong)}\n`, { flag: 'a' });
    return true;
  } catch {
    return false; // ổ chỉ đọc, đầy đĩa: bỏ qua, không làm hỏng câu trả lời
  }
}

const VAI_TRO_HOP_LE = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_HOP_LE = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO']);
const RE_KHOA_KY_THUAT = /^[A-Za-z][A-Za-z0-9_.:|-]{0,79}$/;
const RE_CAN_CU_KY_THUAT = /^[A-Za-z][A-Za-z0-9_.:|#/-]{0,79}$/;
const RE_CHUOI_SO_DAI = /\d{9,}/;

function chuanKhoaKyThuat(raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s || !RE_KHOA_KY_THUAT.test(s) || RE_CHUOI_SO_DAI.test(s)) return null;
  return s;
}

function chuanKhoaCau(q) {
  if (!q || typeof q !== 'object') return chuanKhoaKyThuat(q);
  for (const cand of [q.factKey, q.attribute, q.khoa, q.key]) {
    const hopLe = chuanKhoaKyThuat(cand);
    if (hopLe) return hopLe;
  }
  return null;
}

function chuanVaiTroCau(q) {
  const v = String(q?.vaiTroNguoiTraLoi || q?.vaiTro || '').trim();
  return VAI_TRO_HOP_LE.has(v) ? v : null;
}

function chuanHinhThucCau(q) {
  const h = String(q?.hinhThucThuThap || q?.hinhThuc || '').trim();
  return HINH_THUC_HOP_LE.has(h) ? h : null;
}

function rutCanCuIdCau(q) {
  const ra = [];
  const daCo = new Set();
  const them = (v) => {
    if (v == null) return;
    const s = String(v).trim();
    if (!s || !RE_CAN_CU_KY_THUAT.test(s) || RE_CHUOI_SO_DAI.test(s) || daCo.has(s)) return;
    daCo.add(s);
    ra.push(s);
  };
  if (Array.isArray(q?.canCuCau)) {
    for (const c of q.canCuCau) {
      if (c && typeof c === 'object') them(c.idCau || c.id);
      else if (typeof c === 'string') them(c);
      if (ra.length >= 6) break;
    }
  }
  if (!ra.length && q?.nguon) {
    if (Array.isArray(q.nguon)) {
      for (const n of q.nguon) { them(n); if (ra.length >= 6) break; }
    } else if (typeof q.nguon === 'string') {
      them(q.nguon);
    }
  }
  if (!ra.length && q?.idCau) them(q.idCau);
  return ra;
}

function rutCacTraLoi(nguon) {
  const ra = [];
  if (!nguon) return ra;
  if (Array.isArray(nguon)) {
    for (const item of nguon) {
      if (!item || typeof item !== 'object') continue;
      const fk = chuanKhoaCau(item);
      if (!fk) continue;
      const val = item.valueVi ?? item.traLoi ?? item.answer ?? item.value ?? item.giaTri;
      if (val === undefined || val === null || String(val).trim() === '') continue;
      ra.push({ factKey: fk, giaTri: String(val) });
      if (ra.length >= 20) break;
    }
    return ra;
  }
  if (typeof nguon === 'object') {
    for (const [k, v] of Object.entries(nguon)) {
      const fk = chuanKhoaKyThuat(k);
      if (!fk) continue;
      const val = v && typeof v === 'object' && !Array.isArray(v)
        ? (v.valueVi ?? v.traLoi ?? v.answer ?? v.value ?? v.giaTri)
        : v;
      if (val === undefined || val === null || String(val).trim() === '') continue;
      ra.push({ factKey: fk, giaTri: String(val) });
      if (ra.length >= 20) break;
    }
  }
  return ra;
}

function rutUngVien4SoHoiDap(phanHoi) {
  const ds = [
    ...(Array.isArray(phanHoi?.results) ? phanHoi.results : []),
    ...(Array.isArray(phanHoi?.suggestions) ? phanHoi.suggestions : []),
  ];
  const ra = [];
  const daCo = new Set();
  for (const r of ds) {
    const ma = String(r?.hs || r?.hsCode || r?.maHs || r?.ma4 || '').replace(/\D/g, '');
    const ma4 = ma.slice(0, 4);
    if (!/^\d{4}$/.test(ma4) || daCo.has(ma4)) continue;
    daCo.add(ma4);
    ra.push({ ma4 });
    if (ra.length >= 10) break;
  }
  return ra;
}

function rutMaDau8SoHoiDap(phanHoi) {
  const dau = (Array.isArray(phanHoi?.results) && phanHoi.results[0])
    || (Array.isArray(phanHoi?.suggestions) && phanHoi.suggestions[0])
    || null;
  if (!dau) return null;
  const ma = String(dau.hs || dau.hsCode || dau.maHs || '').replace(/\D/g, '');
  return /^\d{8}$/.test(ma) ? ma : null;
}

/**
 * Dựng một dòng sổ vòng cho đường hỏi-đáp S5 (/api/classify, /api/suggest). Hàm thuần.
 *   dongY = false: chỉ ghi siêu dữ liệu kỹ thuật (status, bacDaChungMinh, maChot, ungVien, khóa câu hỏi/trả lời, tín hiệu).
 *   dongY = true : bổ sung moTa, maLuot và hoiDap đã che sạch thông tin riêng qua cheChuKhach.
 */
function taoDongSoVongHoiDap({
  duong,
  kenh,
  phanHoi,
  cauHoiDaGan = null,
  ketQuaBac = null,
  moTa = null,
  daTraLoi = null,
  dongY = false,
  maLuot = null,
  luc = null,
} = {}) {
  const ph = phanHoi && typeof phanHoi === 'object' ? phanHoi : {};
  const status = ph.status ? String(ph.status).trim().slice(0, 40) : null;
  const bacDaChungMinh = ketQuaBac?.bacDaChungMinh ?? null;
  const maChot = Boolean(ketQuaBac?.maChot);
  const ungVien = rutUngVien4SoHoiDap(ph);
  const dsCauGoc = Array.isArray(cauHoiDaGan)
    ? cauHoiDaGan
    : (Array.isArray(ph?.nextAction?.questions) ? ph.nextAction.questions : []);
  const cauHoiHoiKhach = dsCauGoc.slice(0, 10).map((q) => ({
    factKey: chuanKhoaCau(q),
    vaiTro: chuanVaiTroCau(q),
    hinhThuc: chuanHinhThucCau(q),
    canCu: rutCanCuIdCau(q),
  }));
  const dsTraLoi = rutCacTraLoi(daTraLoi || ph?.attrs?.facts);
  const khoaDaTraLoi = [];
  const daCoKhoa = new Set();
  for (const item of dsTraLoi) {
    if (daCoKhoa.has(item.factKey)) continue;
    daCoKhoa.add(item.factKey);
    khoaDaTraLoi.push(item.factKey);
    if (khoaDaTraLoi.length >= 20) break;
  }

  const tinHieu = [];
  if (!ungVien.length) tinHieu.push('KHONG_UNG_VIEN');
  if (cauHoiHoiKhach.length > 0 || status === 'NEED_FACTS') tinHieu.push('PHAI_HOI_LAI_KHACH');
  if (bacDaChungMinh != null && bacDaChungMinh < 8) tinHieu.push('DUNG_TRUOC_8_SO');

  const maDau8 = maChot ? rutMaDau8SoHoiDap(ph) : null;
  const dong = {
    ts: luc || new Date().toISOString(),
    phienBan: PHIEN_BAN,
    loaiVong: 'HOI_DAP_S5',
    duong: String(duong || (kenh === 'suggest' ? '/api/suggest' : '/api/classify')).slice(0, 80),
    coChu: false,
    status,
    bacDaChungMinh,
    maChot,
    ungVien,
    cauHoiHoiKhach,
    khoaDaTraLoi,
    ...(maDau8 ? { maCuoi: maDau8, nguonXacNhan: 'KIEM_VET_DAT' } : {}),
    tinHieu,
  };

  if (dongY === true) {
    const moTaGoc = moTa
      || ph?.attrs?.tenHang
      || ph?.attrs?.name
      || ph?.attrs?.productName
      || ph?.attrs?.nameVi
      || ph?.dossier?.product?.nameVi
      || ph?.queryUnderstanding?.productFactsVi?.tenHangVi
      || ph?.queryUnderstanding?.searchTextVi
      || null;
    if (moTaGoc) {
      const chu = cheChuKhach(moTaGoc);
      if (chu.length >= 2) {
        dong.coChu = true;
        dong.moTa = chu;
      }
    }
    const mlGoc = maLuot || ph?.maLuot || ph?.turnId || null;
    if (mlGoc) {
      const ml = String(mlGoc).trim().slice(0, 64);
      if (ml) dong.maLuot = ml;
    }

    const traLoiTheoKhoa = new Map();
    for (const item of dsTraLoi) {
      if (!traLoiTheoKhoa.has(item.factKey)) traLoiTheoKhoa.set(item.factKey, item.giaTri);
    }
    const daGhep = new Set();
    const hoiDap = [];
    for (const q of dsCauGoc.slice(0, 10)) {
      const fk = chuanKhoaCau(q);
      const dsKhoaThu = [q?.factKey, q?.attribute, q?.khoa, q?.key]
        .map((x) => chuanKhoaKyThuat(x))
        .filter(Boolean);
      let traLoiGoc = null;
      for (const kt of dsKhoaThu) {
        if (traLoiTheoKhoa.has(kt)) {
          traLoiGoc = traLoiTheoKhoa.get(kt);
          daGhep.add(kt);
          break;
        }
      }
      const cauHoiSach = cheChuKhach(q?.questionVi || q?.cauHoi || q?.text || q?.noiDung || '').slice(0, 160);
      const traLoiSach = traLoiGoc != null ? cheChuKhach(traLoiGoc).slice(0, 160) : '';
      hoiDap.push({
        factKey: fk,
        cauHoi: cauHoiSach,
        ...(traLoiSach ? { traLoi: traLoiSach } : {}),
      });
    }
    for (const item of dsTraLoi) {
      if (hoiDap.length >= 10) break;
      if (daGhep.has(item.factKey)) continue;
      const traLoiSach = cheChuKhach(item.giaTri).slice(0, 160);
      if (!traLoiSach) continue;
      daGhep.add(item.factKey);
      hoiDap.push({ factKey: item.factKey, traLoi: traLoiSach });
    }
    dong.hoiDap = hoiDap;
  }

  return dong;
}

/** Ghi một vòng hỏi-đáp S5 nếu bật cờ HS_SO_VONG. Fail-open, không bao giờ ném lỗi ra ngoài. */
function ghiSoVongHoiDap({
  duong,
  kenh,
  phanHoi,
  cauHoiDaGan = null,
  ketQuaBac = null,
  moTa = null,
  daTraLoi = null,
  env = process.env,
  tepSoVong = null,
} = {}) {
  if (!coBat(env)) return false;
  try {
    const dongY = isChiaSe();
    const dong = taoDongSoVongHoiDap({
      duong,
      kenh,
      phanHoi,
      cauHoiDaGan,
      ketQuaBac,
      moTa,
      daTraLoi,
      dongY,
      maLuot: dongY ? (maLuotHienTai() || phanHoi?.maLuot || phanHoi?.turnId || null) : null,
    });
    const dich = tepSoVong || dataPath(TEN_TEP);
    fs.mkdirSync(path.dirname(dich), { recursive: true });
    fs.appendFileSync(dich, `${JSON.stringify(dong)}\n`, { flag: 'a' });
    return true;
  } catch {
    return false;
  }
}

/** Đọc sổ vòng (bỏ dòng hỏng). Không có tệp thì trả []. */
function docSoVong(tep = dataPath(TEN_TEP)) {
  if (!fs.existsSync(tep)) return [];
  const ra = [];
  for (const d of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!d.trim()) continue;
    try { const o = JSON.parse(d); if (o && o.phienBan === PHIEN_BAN) ra.push(o); } catch { /* bỏ dòng hỏng */ }
  }
  return ra;
}

module.exports = {
  PHIEN_BAN,
  TEN_TEP,
  coBat,
  cheChuKhach,
  tinHieuThieu,
  taoDongSoVong,
  ghiSoVong,
  taoDongSoVongHoiDap,
  ghiSoVongHoiDap,
  docSoVong,
};
