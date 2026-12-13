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
const { dataPath } = require('../data-paths');
const { isChiaSe, maLuotHienTai } = require('../share-consent');
const { cheThongTin } = require('./ghim-toa-do');

const PHIEN_BAN = 'so-vong@1';
const TEN_TEP = 'so-vong.jsonl';
const DAI_MO_TA = 300;

function coBat() {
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

module.exports = { PHIEN_BAN, TEN_TEP, coBat, cheChuKhach, tinHieuThieu, taoDongSoVong, ghiSoVong, docSoVong };
