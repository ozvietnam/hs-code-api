// lib/tri-thuc/bo-di-bac/nen-tang.js — Hằng số, tiện ích chuẩn hóa, phủ từ điển chương và bộ nạp adapter S1/S1b/Phễu/S5.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { chu } = require('../ghim-toa-do');

const PHIEN_BAN_H4 = 'h4-bo-di-bac-1.0';
const THU_MUC_THUC_THE = path.join(__dirname, '..', '..', '..', 'data', 'thuc-the');
const TEP_TIEN_LE = path.join(__dirname, '..', '..', '..', 'data', 'precedents.json');
const SO_BUOC_TOI_DA = 12;

const TRANG_THAI_H4 = Object.freeze({
  CHOT: 'CHOT',
  DUNG_HOI: 'DUNG_HOI',
  TACH_DONG: 'TACH_DONG',
  CHUA_PHU_TU_DIEN: 'CHUA_PHU_TU_DIEN',
  CHUA_DU_CAN_CU: 'CHUA_DU_CAN_CU',
});

const RE_PHAN_TRAM = new RegExp('\\u0025', 'g');
const RE_TOA_DO_LUAT = /^(?:bieu|chuong|phan|qt|gir|nhom|pn|sen|wco|en):/i;

function laToaDoLuat(id) {
  return RE_TOA_DO_LUAT.test(String(id || '').trim());
}

let _cacheChuongPhu = null;

function lamSachPhanTram(val, nguCanh = null) {
  if (typeof val === 'string') return val.replace(RE_PHAN_TRAM, ' phần trăm');
  if (Array.isArray(val)) return val.map((x) => lamSachPhanTram(x));
  if (val && typeof val === 'object') {
    const out = {};
    if (nguCanh === 'CHU_LUAT_MAP') {
      for (const [k, v] of Object.entries(val)) {
        out[k] = typeof v === 'string' && laToaDoLuat(k) ? v : lamSachPhanTram(v);
      }
      return out;
    }
    const coToaDo = laToaDoLuat(val.id ?? val.idCau ?? val.nut);
    for (const [k, v] of Object.entries(val)) {
      if (k === 'chuLuat' && v && typeof v === 'object' && !Array.isArray(v)) {
        out[k] = lamSachPhanTram(v, 'CHU_LUAT_MAP');
      } else if (typeof v === 'string' && (k === 'nguyenVan' || (coToaDo && (k === 'cau' || k === 'trich')))) {
        out[k] = v;
      } else {
        out[k] = lamSachPhanTram(v);
      }
    }
    return out;
  }
  return val;
}

function boDauThuong(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function chiChuSo(v) {
  return String(v ?? '').replace(/\D/g, '');
}

function chuanChuong2(v) {
  const so = chiChuSo(v);
  if (so.length < 1) return null;
  if (so.length === 1) return `0${so}`;
  return so.slice(0, 2);
}

function rutMaNhom4TuId(id) {
  const raw = String(id ?? '').trim();
  if (!raw) return null;
  const m = /^(?:bieu|nhom|pn|sen|wco|en):(\d{4})/.exec(raw);
  if (m) return m[1];
  if (raw.includes(':')) return null;
  const so = chiChuSo(raw);
  return so.length >= 4 ? so.slice(0, 4) : null;
}

function rutChuong2TuId(id) {
  const raw = String(id ?? '').trim();
  const mCh = /^chuong:(\d{2})/.exec(raw);
  if (mCh) return mCh[1];
  const m4 = rutMaNhom4TuId(raw);
  return m4 ? m4.slice(0, 2) : null;
}

function tachTuKhoaRanhGioi(s) {
  return [...new Set(boDauThuong(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 2))];
}

/**
 * Quét thư mục data/thuc-the/<ch>.jsonl để xác định tập chương đã có từ điển tên thị trường (nguon bắt đầu bằng "thi-truong:").
 * @returns {string[]} danh sách mã chương 2 chữ số đã sắp xếp
 */
function danhSachChuongDaPhuTuDien() {
  if (_cacheChuongPhu) return [..._cacheChuongPhu].sort();
  const tap = new Set();
  if (fs.existsSync(THU_MUC_THUC_THE)) {
    const files = fs.readdirSync(THU_MUC_THUC_THE).filter((f) => /^\d{2}\.jsonl$/.test(f)).sort();
    for (const f of files) {
      const ch = f.slice(0, 2);
      const raw = fs.readFileSync(path.join(THU_MUC_THUC_THE, f), 'utf8');
      if (raw.includes('"nguon":"thi-truong:') || raw.includes('"nguon": "thi-truong:')) {
        tap.add(ch);
      }
    }
  }
  _cacheChuongPhu = tap;
  return [...tap].sort();
}

/**
 * Kiểm tra một chương 2 số (hoặc mã HS 4..8 số) đã có từ điển tên thị trường hay chưa.
 * @param {string|number} chuongHoacMa
 * @returns {boolean}
 */
function kiemPhuTuDienChuong(chuongHoacMa) {
  const ch = chuanChuong2(chuongHoacMa);
  if (!ch) return false;
  if (!_cacheChuongPhu) danhSachChuongDaPhuTuDien();
  return _cacheChuongPhu.has(ch);
}

/** Nạp adapter B0 (S1) tùy chọn: ưu tiên opts.chuanHoaB0, hoặc lib/tri-thuc/dinh-danh-b0.js nếu đã được gộp. */
function napBoChuanHoaB0(opts = {}) {
  if (typeof opts.chuanHoaB0 === 'function') return opts.chuanHoaB0;
  if (opts.dungB0 === false) return null;
  const p = path.join(__dirname, '..', 'dinh-danh-b0.js');
  if (!fs.existsSync(p)) return null;
  try {
    const mod = require('../dinh-danh-b0');
    return typeof mod.chuanHoaB0 === 'function' ? mod.chuanHoaB0 : null;
  } catch {
    return null;
  }
}

/** Nạp adapter cổng bản chất S1b: ưu tiên opts.hieuHangBuoc0 / opts.danhGiaDuBanChatB0, rồi ./buoc-0-hieu-hang, rồi ./cong-ban-chat-b0. */
function napCongBanChatS1b(opts = {}) {
  if (typeof opts.hieuHangBuoc0 === 'function') return opts.hieuHangBuoc0;
  if (typeof opts.danhGiaDuBanChatB0 === 'function') return opts.danhGiaDuBanChatB0;
  const pBuoc0 = path.join(__dirname, '..', 'buoc-0-hieu-hang.js');
  if (fs.existsSync(pBuoc0)) {
    try {
      const mod0 = require('../buoc-0-hieu-hang');
      if (typeof mod0.hieuHangBuoc0 === 'function') return mod0.hieuHangBuoc0;
      if (typeof mod0.danhGiaDuBanChatB0 === 'function') return mod0.danhGiaDuBanChatB0;
    } catch {
      /* bỏ qua nếu mô-đun bước 0 lỗi */
    }
  }
  const p = path.join(__dirname, '..', 'cong-ban-chat-b0.js');
  if (!fs.existsSync(p)) return null;
  try {
    const mod = require('../cong-ban-chat-b0');
    return typeof mod.danhGiaDuBanChatB0 === 'function' ? mod.danhGiaDuBanChatB0 : null;
  } catch {
    return null;
  }
}

/** Nạp adapter phễu hợp nhất 7 kênh: ưu tiên opts.hopNhatUngVien4So, hoặc ./hop-nhat-ung-vien. */
function napPheuHopNhat(opts = {}) {
  if (typeof opts.hopNhatUngVien4So === 'function') return opts.hopNhatUngVien4So;
  const p = path.join(__dirname, '..', 'hop-nhat-ung-vien.js');
  if (!fs.existsSync(p)) return null;
  try {
    const mod = require('../hop-nhat-ung-vien');
    return typeof mod.hopNhatUngVien4So === 'function' ? mod.hopNhatUngVien4So : null;
  } catch {
    return null;
  }
}

/**
 * Chia danh sách mã nhóm 4 số hợp lệ thành các bảng tối đa 5 nhóm, giữ nguyên thứ tự và khử trùng.
 * Hàm thuần túy: không đột biến đầu vào, không gọi mạng hay LLM.
 * @param {Array<string|object>} [dsMa4=[]]
 * @param {number} [kichThuocBang=5]
 * @returns {string[][]}
 */
function chiaBangDauBac4(dsMa4 = [], kichThuocBang = 5) {
  const so = Number(kichThuocBang);
  const kichThuoc = Number.isInteger(so) && so >= 1 ? Math.min(so, 5) : 5;
  const hopLe = [];
  const daCo = new Set();
  for (const item of Array.isArray(dsMa4) ? dsMa4 : []) {
    const raw = item && typeof item === 'object' ? (item.ma4 ?? item.hs ?? item.id) : item;
    const ma4 = rutMaNhom4TuId(raw);
    if (!ma4 || !/^\d{4}$/.test(ma4) || daCo.has(ma4)) continue;
    if (chu(`bieu:${ma4}`) == null) continue;
    daCo.add(ma4);
    hopLe.push(ma4);
  }
  const cacBang = [];
  for (let i = 0; i < hopLe.length; i += kichThuoc) {
    cacBang.push(hopLe.slice(i, i + kichThuoc));
  }
  return cacBang;
}

/** Nạp adapter S5 (phan-vai-cau-hoi.js) tùy chọn nếu đã có trên kho hoặc được tiêm qua opts. */
function napPhanVaiS5(opts = {}) {
  const tuOpts = {
    ganVaiTroCauHoi: typeof opts.ganVaiTroCauHoi === 'function' ? opts.ganVaiTroCauHoi : null,
    tinhBacDaChungMinh: typeof opts.tinhBacDaChungMinh === 'function' ? opts.tinhBacDaChungMinh : null,
  };
  if (tuOpts.ganVaiTroCauHoi || tuOpts.tinhBacDaChungMinh) return tuOpts;
  const p = path.join(__dirname, '..', 'phan-vai-cau-hoi.js');
  if (!fs.existsSync(p)) return tuOpts;
  try {
    const mod = require('../phan-vai-cau-hoi');
    return {
      ganVaiTroCauHoi: typeof mod.ganVaiTroCauHoi === 'function' ? mod.ganVaiTroCauHoi : null,
      tinhBacDaChungMinh: typeof mod.tinhBacDaChungMinh === 'function' ? mod.tinhBacDaChungMinh : null,
    };
  } catch {
    return tuOpts;
  }
}

/** Loại bỏ đệ quy trường `questionVi` (chuyển sang `noiDung` nếu chưa có) để không lọt ra đầu ra lib/tri-thuc/. */
function loaiBoQuestionVi(val) {
  if (Array.isArray(val)) return val.map(loaiBoQuestionVi);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === 'questionVi') {
        if (out.noiDung == null && val.noiDung == null && val.cauHoi == null) {
          out.noiDung = v;
        }
        continue;
      }
      out[k] = loaiBoQuestionVi(v);
    }
    return out;
  }
  return val;
}

/**
 * Chuẩn hóa một câu hỏi đơn lẻ theo khế ước nội bộ lib/tri-thuc/ ({ khoa, noiDung, luaChon, canCuCau, vaiTroNguoiTraLoi, hinhThucThuThap }).
 * Không dùng trường `questionVi` trong lib/tri-thuc/ để giữ xanh cổng L2 (test-cau-hoi-co-can-cu.mjs).
 */
function ganVaiTroMotCauMacDinh(q, idx = 0) {
  const obj = typeof q === 'string' ? { khoa: `duKien_${idx + 1}`, noiDung: q } : { ...(q || {}) };
  const noiDung = lamSachPhanTram(String(obj.noiDung || obj.cauHoi || obj.questionVi || '').trim());
  const khoa = String(obj.khoa || `duKien_${idx + 1}`);
  const text = boDauThuong(`${noiDung} ${khoa}`);
  let vaiTroNguoiTraLoi = obj.vaiTroNguoiTraLoi || 'KHACH_MUA';
  let hinhThucThuThap = obj.hinhThucThuThap || 'CHON_1_CHAM';
  if (!obj.vaiTroNguoiTraLoi) {
    if (/(cong suat|dien ap|duong kinh|khoi luong|vat lieu|chat lieu|thanh phan|tem nhan|model|thong so|cas|tinh khiet)/.test(text)) {
      vaiTroNguoiTraLoi = 'NHA_CUNG_CAP';
      hinhThucThuThap = /(cong suat|dien ap|duong kinh|khoi luong)/.test(text) ? 'NHAP_THONG_SO_SO' : 'CHUP_TEM_NHAN';
    } else if (/(chu giai|bo phan|may chu|ranh gioi|chuc nang chinh|mau thuan|catalog)/.test(text)) {
      vaiTroNguoiTraLoi = 'CHUYEN_VIEN_XNK';
      hinhThucThuThap = 'TAI_MSDS_CATALOG';
    }
  }
  const canCuCau = Array.isArray(obj.canCuCau) && obj.canCuCau.length
    ? obj.canCuCau
    : (Array.isArray(obj.canCu) && obj.canCu.length
        ? obj.canCu.map((id) => (typeof id === 'string' ? { idCau: id } : id))
        : []);
  return {
    khoa,
    noiDung,
    ...(Array.isArray(obj.luaChon) && obj.luaChon.length ? { luaChon: obj.luaChon } : {}),
    vaiTroNguoiTraLoi,
    hinhThucThuThap,
    canCuCau,
  };
}

/**
 * Gắn vai trò người trả lời cho danh sách câu hỏi, tuân thủ đúng chữ ký khế ước S5:
 * ganVaiTroCauHoi(questionSingle, context) gọi cho TỪNG câu hỏi đơn lẻ (scripts/kiem-hop-dong-s5-hoi-dap-khep-vong.mjs#L167).
 */
function ganVaiTroDanhSachCauHoi(dsCauHoi = [], s5 = {}, nguCanhS5 = {}) {
  const arr = Array.isArray(dsCauHoi) ? dsCauHoi : (dsCauHoi ? [dsCauHoi] : []);
  return arr.map((item, idx) => {
    const chuan = ganVaiTroMotCauMacDinh(item, idx);
    if (typeof s5.ganVaiTroCauHoi === 'function') {
      try {
        const kq = s5.ganVaiTroCauHoi(chuan, nguCanhS5);
        if (kq && typeof kq === 'object' && !Array.isArray(kq)) {
          return {
            ...chuan,
            vaiTroNguoiTraLoi: kq.vaiTroNguoiTraLoi || chuan.vaiTroNguoiTraLoi,
            hinhThucThuThap: kq.hinhThucThuThap || chuan.hinhThucThuThap,
            canCuCau: Array.isArray(kq.canCuCau) && kq.canCuCau.length ? kq.canCuCau : chuan.canCuCau,
          };
        }
      } catch {
        return chuan;
      }
    }
    return chuan;
  });
}

const chuanHoaCauHoiBuoc0 = (kqCong) => {
  const nguon = Array.isArray(kqCong?.cauHoiBoSung) && kqCong.cauHoiBoSung.length
    ? kqCong.cauHoiBoSung
    : (Array.isArray(kqCong?.cauHoiMoCua4So) && kqCong.cauHoiMoCua4So.length
        ? kqCong.cauHoiMoCua4So
        : (Array.isArray(kqCong?.cauHoi) ? kqCong.cauHoi : []));
  const ds = nguon.map((q, i) => {
    if (typeof q === 'string') return { khoa: `buoc0_${i + 1}`, noiDung: q, canCuCau: [] };
    const o = q && typeof q === 'object' ? q : {};
    const vanBan = String(o.noiDung || o.cauHoi || o.questionVi || '').trim();
    return {
      khoa: o.khoa || `buoc0_${i + 1}`,
      noiDung: vanBan,
      ...(Array.isArray(o.luaChon) && o.luaChon.length ? { luaChon: o.luaChon } : {}),
      ...(o.vaiTroNguoiTraLoi ? { vaiTroNguoiTraLoi: o.vaiTroNguoiTraLoi } : {}),
      ...(o.hinhThucThuThap ? { hinhThucThuThap: o.hinhThucThuThap } : {}),
      canCuCau: Array.isArray(o.canCuCau) ? o.canCuCau : [],
    };
  }).filter((c) => c.noiDung);
  return ds.length ? ds : [{
    khoa: 'buoc0_ban_chat_1',
    noiDung: 'Mặt hàng này là sản phẩm gì (chất liệu, hình thái hoặc nguyên lý làm việc) và dùng vào công dụng gì cụ thể?',
    vaiTroNguoiTraLoi: 'KHACH_MUA',
    hinhThucThuThap: 'CHON_1_CHAM',
    canCuCau: [{ idCau: 'gir:1#1' }],
  }];
};

module.exports = {
  PHIEN_BAN_H4,
  THU_MUC_THUC_THE,
  TEP_TIEN_LE,
  SO_BUOC_TOI_DA,
  TRANG_THAI_H4,
  RE_PHAN_TRAM,
  laToaDoLuat,
  lamSachPhanTram,
  boDauThuong,
  chiChuSo,
  chuanChuong2,
  rutMaNhom4TuId,
  rutChuong2TuId,
  tachTuKhoaRanhGioi,
  danhSachChuongDaPhuTuDien,
  kiemPhuTuDienChuong,
  napBoChuanHoaB0,
  napCongBanChatS1b,
  napPheuHopNhat,
  chiaBangDauBac4,
  napPhanVaiS5,
  loaiBoQuestionVi,
  ganVaiTroMotCauMacDinh,
  ganVaiTroDanhSachCauHoi,
  chuanHoaCauHoiBuoc0,
};
