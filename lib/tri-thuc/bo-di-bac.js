// lib/tri-thuc/bo-di-bac.js — Chặng Đ1 Trục chính H4 (ADR-0004, ADR-0013, ADR-0014):
// Bộ đi bậc từng cấp 4 -> 6 -> :tdN -> 8 theo Quy tắc 1 & Quy tắc 6, cắm Cửa A/B/C và 6 mũi S1..S6.
// - Không sửa đường khách (api/, lib/engine-loop.js); bật cuốn chiếu trên đường khách là việc của mốc H5.
// - Mặc định dùng gói đủ (goiBac({ ..., du: true })) để giữ trọn nguyên văn điều kiện anh em, điểm mơ hồ và dẫn chiếu.
// - Mọi kết luận 8 số đều phải qua cổng Cửa C (kiemVet.dat === true) và kiểm neo bậc + hàng rào Chương 98;
//   nếu không đạt thì hạ cấp bắt buộc (CHUA_DU_CAN_CU), tuyệt đối không chốt giả.
// - Tiền lệ TB-TCHQ (Hướng F) chỉ đối chiếu ở cuối: lệch mã thì gắn reviewNeeded=true, tuyệt đối không đổi mã theo tờ khai.
// - Chương chưa có từ điển tên thị trường (nguon: "thi-truong:...") trả rõ CHUA_PHU_TU_DIEN để động cơ cũ tiếp quản.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { timTriThuc } = require('./cua-vao-cong');
const { goiBac } = require('./goi-bac');
const { kiemVet } = require('./kiem-vet');
const { thongTinNutBieu, chuanMaBieu, chuanMaNut, laConChauBieu } = require('./bac-bieu');
const { chu, ghim } = require('./ghim-toa-do');
const { loaiTruRa, tapSoat } = require('./loai-tru');
const { phanRaHangPhucHop, nhanDienCauTruc, CAU_TRUC_LO_HANG } = require('./hang-phuc-hop');
const { timDongThamChieuMayChu, phanLoaiMayChuMucX, xacDinhMayChuBoPhan } = require('./may-chu-bo-phan');
const { kiemKhungChuong98, dinhTuyenDuong, LOAI_TUYEN } = require('./dinh-tuyen-loai-khac');
const { tinhTrongSoRuiRo } = require('./trong-so-rui-ro');
const { dungGoiBaoVeToKhai } = require('./goi-bao-ve-to-khai');

const PHIEN_BAN_H4 = 'h4-bo-di-bac-1.0';
const THU_MUC_THUC_THE = path.join(__dirname, '..', '..', 'data', 'thuc-the');
const TEP_TIEN_LE = path.join(__dirname, '..', '..', 'data', 'precedents.json');
const SO_BUOC_TOI_DA = 12;

const TRANG_THAI_H4 = Object.freeze({
  CHOT: 'CHOT',
  DUNG_HOI: 'DUNG_HOI',
  TACH_DONG: 'TACH_DONG',
  CHUA_PHU_TU_DIEN: 'CHUA_PHU_TU_DIEN',
  CHUA_DU_CAN_CU: 'CHUA_DU_CAN_CU',
});

const RE_PHAN_TRAM = new RegExp('\\u0025', 'g');

let _cacheChuongPhu = null;
let _cacheTienLe = null;

function lamSachPhanTram(val) {
  if (typeof val === 'string') return val.replace(RE_PHAN_TRAM, ' phần trăm');
  if (Array.isArray(val)) return val.map(lamSachPhanTram);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = lamSachPhanTram(v);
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
  const p = path.join(__dirname, 'dinh-danh-b0.js');
  if (!fs.existsSync(p)) return null;
  try {
    const mod = require('./dinh-danh-b0');
    return typeof mod.chuanHoaB0 === 'function' ? mod.chuanHoaB0 : null;
  } catch {
    return null;
  }
}

/** Nạp adapter cổng bản chất S1b: ưu tiên opts.hieuHangBuoc0 / opts.danhGiaDuBanChatB0, rồi ./buoc-0-hieu-hang, rồi ./cong-ban-chat-b0. */
function napCongBanChatS1b(opts = {}) {
  if (typeof opts.hieuHangBuoc0 === 'function') return opts.hieuHangBuoc0;
  if (typeof opts.danhGiaDuBanChatB0 === 'function') return opts.danhGiaDuBanChatB0;
  const pBuoc0 = path.join(__dirname, 'buoc-0-hieu-hang.js');
  if (fs.existsSync(pBuoc0)) {
    try {
      const mod0 = require('./buoc-0-hieu-hang');
      if (typeof mod0.hieuHangBuoc0 === 'function') return mod0.hieuHangBuoc0;
      if (typeof mod0.danhGiaDuBanChatB0 === 'function') return mod0.danhGiaDuBanChatB0;
    } catch {
      /* bỏ qua nếu mô-đun bước 0 lỗi */
    }
  }
  const p = path.join(__dirname, 'cong-ban-chat-b0.js');
  if (!fs.existsSync(p)) return null;
  try {
    const mod = require('./cong-ban-chat-b0');
    return typeof mod.danhGiaDuBanChatB0 === 'function' ? mod.danhGiaDuBanChatB0 : null;
  } catch {
    return null;
  }
}

/** Nạp adapter phễu hợp nhất 7 kênh: ưu tiên opts.hopNhatUngVien4So, hoặc ./hop-nhat-ung-vien. */
function napPheuHopNhat(opts = {}) {
  if (typeof opts.hopNhatUngVien4So === 'function') return opts.hopNhatUngVien4So;
  const p = path.join(__dirname, 'hop-nhat-ung-vien.js');
  if (!fs.existsSync(p)) return null;
  try {
    const mod = require('./hop-nhat-ung-vien');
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
  const p = path.join(__dirname, 'phan-vai-cau-hoi.js');
  if (!fs.existsSync(p)) return tuOpts;
  try {
    const mod = require('./phan-vai-cau-hoi');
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

/**
 * Lần ngược cây cha thực của data/luat-goc/bieu.jsonl từ nút đích về tới nhóm 4 số.
 * Bảo toàn mọi nút trung gian 5/6/7 số và mọi tầng tiêu đề quốc gia :tdN.
 * @param {string} maHoacId
 * @returns {string[]} danh sách id `bieu:...` từ bậc 4 xuống đích
 */
function chuoiNutTuBac4(maHoacId) {
  const ma = chuanMaNut(maHoacId);
  if (!ma) return [];
  const dichId = `bieu:${ma}`;
  if (chu(dichId) == null) return [];
  const ds = [];
  let cur = dichId;
  let dem = 0;
  while (cur && dem < 16) {
    if (chu(cur) != null) ds.push(cur);
    if (/^bieu:\d{4}$/.test(cur)) break;
    const info = thongTinNutBieu(cur);
    if (!info || !info.cha) break;
    cur = info.cha;
    dem += 1;
  }
  ds.reverse();
  if (!ds.length || !/^bieu:\d{4}$/.test(ds[0])) return [];
  return ds;
}

/** Chuẩn hóa cấp bậc số (4 | 6 | 7 | 8) cho một nút biểu (kể cả :tdN). */
function bacCuaNut(nutId) {
  const ma = chuanMaBieu(nutId);
  if (!ma) return null;
  if (ma.includes(':td')) return 7;
  if (ma.length <= 4) return 4;
  if (ma.length <= 6) return 6;
  if (ma.length === 7) return 7;
  return 8;
}

/** Tạo danh sách trích dẫn nguyên văn hợp lệ cho bước bậc 4 (kèm ít nhất 1 câu loại trừ đã soát nếu nhóm có tapSoat). */
function layTrichBac4(ma4, trichUuTien = []) {
  const id4 = `bieu:${ma4}`;
  const ra = [];
  const daCo = new Set();
  const them = (id, cauTxt) => {
    const k = String(id || '').trim();
    const txt = String(cauTxt ?? '').trim();
    if (!k || !txt || daCo.has(k)) return false;
    const g = ghim(k, txt);
    if (!g.ok) return false;
    daCo.add(k);
    ra.push({ id: k, cau: txt });
    return true;
  };

  if (chu(id4) != null) them(id4, chu(id4));

  const tap = tapSoat(ma4);
  let daCoLoaiTru = false;
  for (const t of Array.isArray(trichUuTien) ? trichUuTien : []) {
    const id = String(t?.id || '').trim();
    const txt = String(t?.cau || '').trim() || (chu(id) || '');
    if (!id || !txt) continue;
    const g = ghim(id, txt);
    if (!g.ok) continue;
    const chamTap = tap.size > 0 && (id.includes('#')
      ? tap.has(id)
      : (g.cau && g.cau.length ? g.cau.some((c) => tap.has(c)) : tap.has(id)));
    if (chamTap) {
      them(id, txt);
      daCoLoaiTru = true;
      break;
    }
  }

  if (tap.size > 0 && !daCoLoaiTru) {
    const uuTien = loaiTruRa(ma4).map((x) => x.id);
    for (const id of [...uuTien, ...tap]) {
      const txt = chu(id);
      if (!txt) continue;
      if (them(id, txt)) {
        daCoLoaiTru = true;
        break;
      }
    }
  }

  return ra;
}

/** Tạo danh sách trích dẫn nguyên văn cho bước bậc > 4 (nếu là nút Loại khác thì đính đủ phamViTru). */
function layTrichBuocDuoi(nutId, trichUuTien = []) {
  const ma = chuanMaNut(nutId);
  if (!ma) return [];
  const id = `bieu:${ma}`;
  const ra = [];
  const daCo = new Set();
  const them = (kId, txt) => {
    const k = String(kId || '').trim();
    const c = String(txt ?? '').trim();
    if (!k || !c || daCo.has(k)) return;
    if (!ghim(k, c).ok) return;
    daCo.add(k);
    ra.push({ id: k, cau: c });
  };

  if (chu(id) != null) them(id, chu(id));
  const info = thongTinNutBieu(id);
  if (info && info.loaiKhac && Array.isArray(info.phamViTru)) {
    for (const sId of info.phamViTru) {
      const c = chu(sId);
      if (c != null) them(sId, c);
    }
  }
  for (const t of Array.isArray(trichUuTien) ? trichUuTien : []) {
    const tId = String(t?.id || '').trim();
    const tCau = String(t?.cau || '').trim();
    if (tId && tCau) them(tId, tCau);
  }
  return ra;
}

/**
 * Dựng vết đầy đủ liền mạch từ bậc 4 xuống nút đích (xuyên cả 5/7 số và :tdN) kèm trích dẫn nguyên văn.
 * @param {string} maDich
 * @param {{ trichUuTien?: Array<{id: string, cau: string}> }} [tuyChon]
 */
function xayVetDayDuTuMa(maDich, tuyChon = {}) {
  const chuoi = chuoiNutTuBac4(maDich);
  if (!chuoi.length) return [];
  const uuTien = Array.isArray(tuyChon.trichUuTien) ? tuyChon.trichUuTien : [];
  return chuoi.map((nutId, idx) => {
    const ma = chuanMaBieu(nutId);
    const bac = bacCuaNut(nutId);
    const trich = idx === 0
      ? layTrichBac4(ma, uuTien)
      : layTrichBuocDuoi(nutId, uuTien.filter((t) => String(t?.id || '').startsWith(nutId)));
    return { bac, chon: nutId, trich };
  });
}

/** Kiểm tra mô tả/dữ kiện có mâu thuẫn trực diện với giả định (giaDinh) của kết luận 1 lượt Cửa A hay không. */
function laMauThuanGiaDinh(giaDinh = [], moTaDayDu = '', duKien = {}) {
  if (!Array.isArray(giaDinh) || !giaDinh.length) return false;
  const gd = boDauThuong(giaDinh.join(' '));
  const mt = boDauThuong(`${moTaDayDu} ${duKien.vatLieu || ''} ${duKien.chatLieu || ''}`);
  if (!mt) return false;
  if (/(plastic|nhua)/.test(gd)) {
    const mtKhangDinh = mt.replace(/\bkhong\s+(?:dung|phai|bang|lam bang|chua)\s+(?:nhua|plastic)\b/g, ' ');
    const laVatLieuKhac = /\b(kim loai|thep khong gi|inox|thep|sat|dong|nhom|go|thuy tinh|gom|su|vai|da that|cao su)\b/.test(mtKhangDinh);
    const coNhua = /\b(plastic|nhua|pvc|abs|pp|pe|pet|acrylic)\b/.test(mtKhangDinh);
    if (laVatLieuKhac && !coNhua) return true;
  }
  if (/(kim loai|thep|sat)/.test(gd) && /\b(bang nhua|bang plastic|bang go|bang thuy tinh)\b/.test(mt)) {
    return true;
  }
  return false;
}

/** Chuẩn hóa đối tượng mayChu cho S2 (may-chu-bo-phan.js). */
function chuanHoaMayChuChoS2(dauVao = {}) {
  const mc = dauVao.mayChu || dauVao.duKien?.mayChu || null;
  if (!mc || typeof mc !== 'object') return null;
  const maSo = chiChuSo(mc.ma8 || mc.phanNhom || mc.maHs || mc.nhom || '');
  return {
    ten: mc.ten || mc.tenHang || '',
    nhom: mc.nhom || (maSo.length >= 4 ? maSo.slice(0, 4) : null),
    phanNhom: mc.phanNhom || (maSo.length >= 6 ? maSo.slice(0, 6) : null),
    ma8: mc.ma8 || (maSo.length >= 8 ? maSo.slice(0, 8) : null),
    duKien: mc.duKien || {},
  };
}

/** Trích các nhóm 4 số ứng viên từ kết quả Cửa A (timTriThuc), đã khử trùng và giữ thứ tự ưu tiên. */
function tachUngVien4TuCuaA(cuaA) {
  const ds = [];
  const them = (id) => {
    const m4 = rutMaNhom4TuId(id);
    if (m4 && !ds.includes(m4)) ds.push(m4);
  };
  if (cuaA?.ketLuan?.ma) them(cuaA.ketLuan.ma);
  if (cuaA?.hoiKhach?.ungVien) cuaA.hoiKhach.ungVien.forEach(them);
  for (const e of cuaA?.thucThe || []) {
    if (e.chot?.ma) them(e.chot.ma);
    for (const t of e.thuoc || []) them(t.nut);
  }
  for (const c of cuaA?.cau || []) them(c.nut || c.id);
  return ds;
}

/** Trích các chương 2 số chạm được từ Cửa A, chuongDuKien và ungVien4 truyền tường minh. */
function tachChuongTuCuaA(cuaA, chuongDuKien = null, ungVien4Truyen = []) {
  const ds = [];
  const them = (v) => {
    const ch = chuanChuong2(v);
    if (ch && !ds.includes(ch)) ds.push(ch);
  };
  if (chuongDuKien) them(chuongDuKien);
  for (const u of Array.isArray(ungVien4Truyen) ? ungVien4Truyen : []) them(rutChuong2TuId(u));
  for (const m4 of tachUngVien4TuCuaA(cuaA)) them(m4.slice(0, 2));
  for (const c of cuaA?.cau || []) {
    const ch = rutChuong2TuId(c.nut || c.id);
    if (ch) them(ch);
  }
  return ds;
}

/**
 * Dựng câu hỏi có căn cứ từ diemMoHo (hỗ trợ cả string lẫn array từ goi-bac.js), cuaA.hoiKhach (nếu đúng bậc)
 * hoặc từ danh sách lựa chọn cùng cấp của goiBac.
 */
function dungCauHoiTuGoi(goi, lyDoThem = '', cuaA = null) {
  const luaChon = Array.isArray(goi?.luaChon) ? goi.luaChon : [];

  // Ưu tiên câu hỏi chuẩn từ Cửa A khi đúng bậc 6 của nhóm mà Cửa A yêu cầu hỏi (vd "Máy cưa xích" dưới bieu:8467)
  if (
    cuaA?.hoiKhach
    && Array.isArray(cuaA.hoiKhach.cauHoi)
    && cuaA.hoiKhach.cauHoi.length > 0
    && goi?.nut
    && (cuaA.hoiKhach.ungVien || []).some((u) => u === goi.nut)
  ) {
    return cuaA.hoiKhach.cauHoi.slice(0, 2).map((cau, i) => ({
      khoa: `cuaA_bac${cuaA.hoiKhach.bac || 6}_${i + 1}`,
      noiDung: lamSachPhanTram(cau),
      luaChon: luaChon.slice(0, 6).map((l) => ({ value: l.id, labelVi: String(l.chu || l.id).slice(0, 90) })),
      canCuCau: luaChon.slice(0, 4).filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
    }));
  }

  // Hỗ trợ cả m.hoiKhach dạng string (goi-bac.js#L373, L402) và dạng mảng
  const moHoHoi = (Array.isArray(goi?.diemMoHo) ? goi.diemMoHo : [])
    .map((m) => {
      if (!m || !/CHƯA ĐỦ DỮ KIỆN/i.test(String(m.ketLuan || ''))) return null;
      const cau = Array.isArray(m.hoiKhach)
        ? String(m.hoiKhach[0] || '').trim()
        : (typeof m.hoiKhach === 'string' ? m.hoiKhach.trim() : '');
      return cau ? { m, cau } : null;
    })
    .filter(Boolean)
    .slice(0, 3);
  if (moHoHoi.length) {
    return moHoHoi.map(({ m, cau }, i) => ({
      khoa: `moHo_${m.id || i + 1}`,
      noiDung: lamSachPhanTram(cau),
      canCuCau: Object.keys(m.luat || {}).filter((id) => chu(id) != null).slice(0, 3).map((idCau) => ({ idCau })),
    }));
  }

  const tenNhanh = luaChon
    .slice(0, 4)
    .map((l) => `${l.id.replace(/^bieu:/, '')} (${String(l.chu || '').replace(/^[-\s]+/, '').slice(0, 60)})`)
    .join('; ');
  const cau = lyDoThem
    ? `${lyDoThem} Cần xác nhận hàng thuộc nhánh nào dưới ${goi?.nut || 'bậc 4'}: ${tenNhanh}?`
    : `Cần bổ sung dữ kiện kỹ thuật (công dụng, vật liệu hoặc thông số) để chọn đúng một nhánh dưới ${goi?.nut || 'bậc 4'}: ${tenNhanh}?`;
  return [{
    khoa: `chon_duoi_${String(goi?.nut || 'bac4').replace(/[^a-zA-Z0-9_]/g, '_')}`,
    noiDung: lamSachPhanTram(cau),
    luaChon: luaChon.slice(0, 6).map((l) => ({ value: l.id, labelVi: String(l.chu || l.id).slice(0, 90) })),
    canCuCau: luaChon.slice(0, 4).filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
  }];
}

/** Chuẩn hóa nhánh con trực tiếp trong goi.luaChon dẫn tới mã mục tiêu (trùng khớp hoặc là tổ tiên thực trên cây biểu). */
function timNhanhDanToi(luaChon, maMucTieu) {
  const ma = chuanMaNut(maMucTieu);
  if (!ma) return null;
  const dichId = `bieu:${ma}`;
  for (const l of luaChon || []) {
    if (l.id === dichId) return l.id;
  }
  for (const l of luaChon || []) {
    if (laConChauBieu(l.id, dichId)) return l.id;
  }
  return null;
}

/**
 * Bộ kiểm an toàn khóa neo bậc (T2/T3) và hàng rào Chương 98 trên toàn bộ vết (chống LLM / SUA_VET lách rào).
 */
function kiemNeoVaChuong98(vetKiem = [], { ungVien4 = [], nhom4DauVao = null, phanNhom6DauVao = null, hoiChuong98 = false, query = '' } = {}) {
  if (!Array.isArray(vetKiem) || vetKiem.length === 0) return { ok: true };
  for (const buoc of vetKiem) {
    const ma = chuanMaBieu(buoc?.chon);
    if (!ma) return { ok: false, lyDo: `Nút vết không hợp lệ (${buoc?.chon || 'trống'}).` };
    const maSo = ma.replace(/:td\d+/g, '');
    const loc98 = kiemKhungChuong98([maSo], { query, hoiChuong98 });
    if (loc98.removed > 0) {
      return { ok: false, lyDo: `Vi phạm hàng rào Chương 98 tại nút ${buoc.chon} khi khách không yêu cầu Chương 98.` };
    }
  }
  const nhomDau = rutMaNhom4TuId(vetKiem[0]?.chon);
  if (!nhomDau) return { ok: false, lyDo: 'Bước đầu của vết không phải nhóm 4 số.' };
  if (nhom4DauVao && nhomDau !== nhom4DauVao.slice(0, 4)) {
    return { ok: false, lyDo: `Vết lệch neo nhóm 4 số (${nhomDau} khác ${nhom4DauVao.slice(0, 4)}).` };
  }
  if (ungVien4.length > 0 && !ungVien4.includes(nhomDau)) {
    return { ok: false, lyDo: `Nhóm 4 số ${nhomDau} nằm ngoài tập ứng viên hợp lệ (${ungVien4.join(', ')}).` };
  }
  if (phanNhom6DauVao) {
    const pn6 = phanNhom6DauVao.slice(0, 6);
    const diQuaPn6 = vetKiem.some((b) => {
      const m = chuanMaBieu(b?.chon) || '';
      return m === phanNhom6DauVao || m.replace(/:td\d+/g, '').startsWith(pn6);
    });
    if (!diQuaPn6) {
      return { ok: false, lyDo: `Vết lệch neo phân nhóm 6 số ${phanNhom6DauVao}.` };
    }
  }
  return { ok: true };
}

/**
 * Bộ chọn bước tất định (0 gọi mạng, 0 đoán bừa) — dùng mặc định cho T2, T3 và ca T1 đủ dữ kiện.
 * Bảo đảm chạy lặp nhiều lượt cho kết quả giống nhau từng byte.
 */
async function chonBuocTatDinh(goi, nguCanh = {}) {
  const dauVao = nguCanh.dauVao || {};
  const duKien = dauVao.duKien || {};
  const moTaTongHop = `${dauVao.tenHang || ''} ${dauVao.moTa || ''}`.trim();
  const moTaNorm = boDauThuong(moTaTongHop);
  const luaChon = Array.isArray(goi?.luaChon) ? goi.luaChon : [];

  if (goi?.la === true || luaChon.length === 0) {
    return { quyetDinh: 'KET_THUC', lyDo: 'Đã tới nút lá.' };
  }

  // 1. Bậc 4 (Quy tắc 1)
  if (goi.bac === '4 số') {
    const loc98 = kiemKhungChuong98(
      luaChon.map((l) => l.id.replace(/^bieu:/, '')),
      { query: moTaTongHop, hoiChuong98: dauVao.hoiChuong98 === true },
    );
    const hopLe = loc98.items.map((x) => `bieu:${x.hs.slice(0, 4)}`);
    const dsChon = luaChon.filter((l) => hopLe.includes(l.id));
    if (!dsChon.length) {
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: dungCauHoiTuGoi(goi, 'Không còn nhóm 4 số hợp lệ ngoài hàng rào Chương 98.'),
        thieu: ['xac_nhan_nhom_4_so'],
        lyDo: 'Mọi ứng viên đều thuộc Chương 98 khi khách không yêu cầu Chương 98.',
      };
    }

    const nhomCoDinh = chuanMaNut(nguCanh.nhom4CoDinh || duKien.nhom4 || '');
    if (nhomCoDinh && nhomCoDinh.length === 4) {
      const id = `bieu:${nhomCoDinh}`;
      if (dsChon.some((l) => l.id === id)) {
        return {
          quyetDinh: 'CHON',
          chon: id,
          trich: layTrichBac4(nhomCoDinh, nguCanh.trichUuTienBac4),
          lyDo: `Chọn nhóm 4 số ${nhomCoDinh} theo dữ kiện đầu vào và đã soát câu loại trừ.`,
        };
      }
    }

    const hoiCuaABac4 = nguCanh.cuaA?.hoiKhach && Number(nguCanh.cuaA.hoiKhach.bac) <= 4;
    if (dsChon.length === 1 && !hoiCuaABac4) {
      const ma4 = dsChon[0].id.replace(/^bieu:/, '');
      return {
        quyetDinh: 'CHON',
        chon: dsChon[0].id,
        trich: layTrichBac4(ma4, nguCanh.trichUuTienBac4),
        lyDo: `Chỉ có duy nhất một nhóm ứng viên hợp lệ (${ma4}) sau khi soát loại trừ.`,
      };
    }

    // Cửa A có hoiKhach ở bậc >= 6 chỉ trỏ duy nhất một nhóm 4 số (vd "Máy cưa xích" -> bieu:8467, hỏi bậc 6)
    const hoiCuaABac6 = nguCanh.cuaA?.hoiKhach && Number(nguCanh.cuaA.hoiKhach.bac) >= 6;
    if (hoiCuaABac6) {
      const dsNhomHoi = [...new Set((nguCanh.cuaA.hoiKhach.ungVien || [])
        .map(rutMaNhom4TuId)
        .filter((m4) => m4 && dsChon.some((l) => l.id === `bieu:${m4}`)))];
      if (dsNhomHoi.length === 1) {
        const ma4 = dsNhomHoi[0];
        return {
          quyetDinh: 'CHON',
          chon: `bieu:${ma4}`,
          trich: layTrichBac4(ma4, nguCanh.trichUuTienBac4),
          lyDo: `Cửa A đã khoanh duy nhất nhóm ${ma4} và yêu cầu hỏi tiếp ở bậc ${nguCanh.cuaA.hoiKhach.bac}.`,
        };
      }
    }

    const dsNhomThucTheToanCuc = [...new Set((nguCanh.cuaA?.thucThe || [])
      .filter((e) => e.timBang !== 'nghia' && !e.vaCham)
      .flatMap((e) => (e.thuoc || []).map((t) => rutMaNhom4TuId(t.nut)))
      .filter(Boolean))];
    const dsNhomThucThe = dsNhomThucTheToanCuc
      .filter((m4) => dsChon.some((l) => l.id === `bieu:${m4}`));
    if (dsNhomThucTheToanCuc.length === 1 && dsNhomThucThe.length === 1 && !hoiCuaABac4) {
      const ma4 = dsNhomThucThe[0];
      return {
        quyetDinh: 'CHON',
        chon: `bieu:${ma4}`,
        trich: layTrichBac4(ma4, nguCanh.trichUuTienBac4),
        lyDo: `Các thực thể khớp luật hội tụ vào duy nhất nhóm ${ma4}.`,
      };
    }

    return {
      quyetDinh: 'DUNG_HOI',
      cauHoi: nguCanh.cuaA?.hoiKhach?.cauHoi?.length
        ? nguCanh.cuaA.hoiKhach.cauHoi.map((c, i) => ({
            khoa: `cuaA_bac4_${i + 1}`,
            noiDung: c,
            canCuCau: dsChon.map((l) => ({ idCau: l.id })),
          }))
        : dungCauHoiTuGoi(goi, 'Còn nhiều nhóm 4 số cạnh tranh, cần dữ kiện phân biệt theo Quy tắc 1.'),
      thieu: nguCanh.cuaA?.hoiKhach?.thieu || ['phan_biet_nhom_4_so'],
      lyDo: 'Nhiều nhóm 4 số ứng viên chưa đủ căn cứ loại trừ tất định.',
    };
  }

  // 2. Bậc > 4 (4 -> 6 -> :tdN -> 8)
  // 2a. Nếu chỉ có duy nhất 1 nhánh con trực tiếp
  if (luaChon.length === 1) {
    return {
      quyetDinh: 'CHON',
      chon: luaChon[0].id,
      trich: layTrichBuocDuoi(luaChon[0].id),
      lyDo: `Nút ${goi.nut} chỉ có một nhánh con duy nhất.`,
    };
  }

  // 2b. Nếu dữ kiện có chỉ định tường minh đường chọn (duKien.chonNut hoặc mảng duKien.chonCacNut)
  const dsChonTuongMinh = [
    ...(Array.isArray(duKien.chonCacNut) ? duKien.chonCacNut : []),
    ...(duKien.chonNut ? [duKien.chonNut] : []),
  ];
  for (const nutMucTieu of dsChonTuongMinh) {
    const nhanh = timNhanhDanToi(luaChon, nutMucTieu);
    if (nhanh) {
      return {
        quyetDinh: 'CHON',
        chon: nhanh,
        trich: layTrichBuocDuoi(nhanh),
        lyDo: `Khớp lựa chọn tường minh từ dữ kiện đã xác minh (${nhanh}).`,
      };
    }
  }

  const nhom4 = rutMaNhom4TuId(goi.nut);
  const maNutHienTai = chuanMaBieu(goi.nut) || '';

  // 2c. Cắm S2 (máy chủ — bộ phận "của hàng hóa thuộc phân nhóm X")
  const dongThamChieu = timDongThamChieuMayChu(maNutHienTai.replace(/:td\d+/g, ''));
  if (dongThamChieu.length > 0) {
    const mayChuS2 = chuanHoaMayChuChoS2(dauVao);
    const maMayChuSo = chiChuSo(mayChuS2?.ma8 || mayChuS2?.phanNhom || mayChuS2?.nhom || '');
    const dongPhuHop = maMayChuSo
      ? dongThamChieu.filter((d) => d.maMayChuDich.some((x) => x.startsWith(maMayChuSo) || maMayChuSo.startsWith(x)))
      : [];

    if (mayChuS2 && (mayChuS2.ma8 || mayChuS2.phanNhom || mayChuS2.nhom || mayChuS2.ten)) {
      const kqMayChu = phanLoaiMayChuMucX(mayChuS2, dongPhuHop.length ? dongPhuHop : dongThamChieu, {
        ...dauVao,
        mayChu: mayChuS2,
        duKienBoSung: duKien,
      });
      // Đọc đúng trường maBoPhan8 từ lib/tri-thuc/may-chu-bo-phan.js#phanLoaiMayChuMucX
      const maBoPhan8 = kqMayChu?.maBoPhan8 || null;
      if (maBoPhan8) {
        const nhanh = timNhanhDanToi(luaChon, maBoPhan8);
        if (nhanh) {
          return {
            quyetDinh: 'CHON',
            chon: nhanh,
            trich: layTrichBuocDuoi(nhanh),
            lyDo: `Phân loại đệ quy máy chủ (S2) xác định máy chủ ${kqMayChu.maMayChuMucX || maMayChuSo} dẫn tới ${maBoPhan8}.`,
          };
        }
      }
      if (dongPhuHop.length > 0) {
        const tapNhanh = [...new Set(dongPhuHop.map((d) => timNhanhDanToi(luaChon, d.ma8)).filter(Boolean))];
        if (tapNhanh.length === 1) {
          return {
            quyetDinh: 'CHON',
            chon: tapNhanh[0],
            trich: layTrichBuocDuoi(tapNhanh[0]),
            lyDo: `Dòng tham chiếu máy chủ (${maMayChuSo}) hội tụ duy nhất vào nhánh ${tapNhanh[0]}.`,
          };
        }
      }
      // Trả thẳng câu hỏi đệ quy của S2 ngay cả khi dongPhuHop rỗng (vd mayChu chỉ có { ten: 'Vận thăng' })
      if (kqMayChu && kqMayChu.trangThai === 'DUNG_HOI' && kqMayChu.cauHoi) {
        return {
          quyetDinh: 'DUNG_HOI',
          cauHoi: [{
            khoa: kqMayChu.cauHoi.khoa || 'mayChuMucX',
            noiDung: kqMayChu.cauHoi.noiDung,
            luaChon: kqMayChu.cauHoi.luaChon,
            canCuCau: luaChon.slice(0, 4).filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
          }],
          thieu: [kqMayChu.cauHoi.khoa || 'ma_may_chu_muc_x'],
          lyDo: 'Cần xác định phân nhóm/mã máy chủ trước khi chọn dòng bộ phận phụ thuộc.',
        };
      }
    } else if (
      luaChon.some((l) => /cua hang hoa thuoc (?:phan nhom|nhom)/i.test(boDauThuong(l.chu || '')))
      && /(bo phan|con lan|linh kien|phu tung|chuyen dung cho)/.test(moTaNorm)
    ) {
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: [{
          khoa: 'mayChu',
          noiDung: `Bộ phận này dùng chuyên cho máy chủ thuộc phân nhóm/mã HS nào để chọn đúng nhánh dưới ${goi.nut}?`,
          canCuCau: luaChon.slice(0, 4).filter((l) => chu(l.id) != null).map((l) => ({ idCau: l.id })),
        }],
        thieu: ['thong_tin_may_chu_muc_x'],
        lyDo: 'Có nhánh tham chiếu máy chủ nhưng thiếu dữ kiện xác định máy chủ.',
      };
    }
  }

  // 2d. Cắm S3 (định tuyến Loại khác & tiêu đề quốc gia :tdN cho nhóm 8481, 8414 bộ phận quạt)
  const la8481ChuyenSau = nhom4 === '8481'
    && (goi.nut === 'bieu:8481' || maNutHienTai.startsWith('848120') || maNutHienTai.startsWith('848180'));
  const la8414BoPhanQuat = nhom4 === '8414'
    && (goi.nut === 'bieu:8414' || maNutHienTai.startsWith('841490'))
    && (duKien.laBoPhanQuat === true || /(?:canh quat|bo canh quat|bo phan.*quat)/.test(moTaNorm));

  if (la8481ChuyenSau || la8414BoPhanQuat) {
    const kqS3 = dinhTuyenDuong({
      nutBatDau: la8414BoPhanQuat ? '' : goi.nut,
      idNguon: la8414BoPhanQuat ? 'nhom:8414:ct:14' : goi.nut,
      moTa: moTaTongHop,
      duKien,
      hoiChuong98: dauVao.hoiChuong98 === true,
    });
    if (kqS3 && (kqS3.loaiTuyen === LOAI_TUYEN.VE_DONG_CO_TEN || kqS3.loaiTuyen === LOAI_TUYEN.VE_LOAI_KHAC) && kqS3.maDich) {
      const nhanh = timNhanhDanToi(luaChon, kqS3.maDich);
      if (nhanh) {
        return {
          quyetDinh: 'CHON',
          chon: nhanh,
          trich: layTrichBuocDuoi(nhanh),
          lyDo: `Định tuyến S3 (${kqS3.loaiTuyen}) dẫn xuyên bậc tới ${kqS3.maDich}.`,
        };
      }
    }
    if (goi.nut === 'bieu:8481') {
      const khongPhai848120 = duKien.truyenDongThuyLucKhiNen === false
        || (/(dong mo (?:duong )?ong nuoc|luu chat thong thuong|voi nuoc|cap nuoc)/.test(moTaNorm)
          && !/truyen dong (?:dau )?(?:thuy luc|khi nen)/.test(moTaNorm));
      const laVanChuyenBiet = /(van giam ap|van mot chieu|van kiem tra|van an toan|van xa ap|bo phan cua van)/.test(moTaNorm);
      if (khongPhai848120 && !laVanChuyenBiet) {
        const nhanh80 = luaChon.find((l) => l.id === 'bieu:848180');
        if (nhanh80) {
          return {
            quyetDinh: 'CHON',
            chon: nhanh80.id,
            trich: layTrichBuocDuoi(nhanh80.id),
            lyDo: 'Đã loại trừ 8481.20 (không phải truyền động thủy lực/khí nén) và các phân nhóm 8481.10/30/40/90 -> vào bieu:848180.',
          };
        }
      }
    }
    if (goi.nut === 'bieu:8414' && la8414BoPhanQuat) {
      const nhanh90 = luaChon.find((l) => l.id === 'bieu:841490');
      if (nhanh90) {
        return {
          quyetDinh: 'CHON',
          chon: nhanh90.id,
          trich: layTrichBuocDuoi(nhanh90.id),
          lyDo: 'Bộ phận của quạt thuộc nhóm 84.14 -> bieu:841490.',
        };
      }
    }
    if (kqS3 && kqS3.loaiTuyen === LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN) {
      const cauS3 = (kqS3.dieuKienPhanTach || []).join(' ');
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: dungCauHoiTuGoi(goi, cauS3, nguCanh.cuaA),
        thieu: kqS3.duKienConThieu || ['bo_sung_du_kien_s3'],
        lyDo: cauS3 || 'S3 yêu cầu bổ sung dữ kiện phân tách nhánh trước khi đi tiếp.',
      };
    }
  }

  // 2e. Quy tắc 6 chung (nhóm 84.67, 39.26, ...): đối chiếu nhánh cụ thể trước "Loại khác"
  if (goi.nut === 'bieu:8467') {
    const laKhiNen = duKien.loaiDongCo === 'khi_nen' || /khi nen/.test(moTaNorm);
    const laDien = duKien.loaiDongCo === 'dien' || /(dong co dien|chay dien|pin sac|dung dien)/.test(moTaNorm);
    const laXang = duKien.loaiDongCo === 'xang' || duKien.loaiDongCo === 'dot_trong' || /(chay xang|dong co dot trong|khong dung dien)/.test(moTaNorm);
    const dem = [laKhiNen, laDien, laXang].filter(Boolean).length;
    if (dem === 1) {
      const dich = laKhiNen ? 'bieu:84671' : laDien ? 'bieu:84672' : 'bieu:84678';
      const nhanh = luaChon.find((l) => l.id === dich);
      if (nhanh) {
        return {
          quyetDinh: 'CHON',
          chon: nhanh.id,
          trich: layTrichBuocDuoi(nhanh.id),
          lyDo: `Xác định loại động cơ của dụng cụ cầm tay 84.67 -> ${nhanh.id}.`,
        };
      }
    }
  }

  const nhanhLoaiKhac = luaChon.filter((l) => thongTinNutBieu(l.id)?.loaiKhac === true);
  if (duKien.loaiTruTatCaAnhEm === true && nhanhLoaiKhac.length === 1) {
    const lk = nhanhLoaiKhac[0];
    return {
      quyetDinh: 'CHON',
      chon: lk.id,
      trich: layTrichBuocDuoi(lk.id),
      lyDo: `Dữ kiện đã xác nhận loại trừ toàn bộ các dòng anh em cụ thể -> vào ${lk.id} kèm trích đầy đủ phamViTru.`,
    };
  }

  // Không đủ căn cứ tất định -> DỪNG HỎI đúng bậc (ưu tiên câu hỏi Cửa A / diemMoHo; cấm đoán bừa)
  return {
    quyetDinh: 'DUNG_HOI',
    cauHoi: dungCauHoiTuGoi(goi, '', nguCanh.cuaA),
    thieu: [`du_kien_phan_nhanh_duoi_${maNutHienTai}`],
    lyDo: `Thiếu dữ kiện để phân biệt các dòng cùng cấp dưới ${goi.nut}.`,
  };
}

/** Tách JSON an toàn từ phản hồi chuỗi hoặc đối tượng của mô hình LLM. */
function phanTichJsonLlm(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw ?? '').trim();
  if (!s) return null;
  const khoi = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  const chuoi = khoi ? khoi[1].trim() : s;
  try {
    return JSON.parse(chuoi);
  } catch {
    const i1 = chuoi.indexOf('{');
    const i2 = chuoi.lastIndexOf('}');
    if (i1 >= 0 && i2 > i1) {
      try { return JSON.parse(chuoi.slice(i1, i2 + 1)); } catch { return null; }
    }
    return null;
  }
}

/**
 * Tạo bộ chọn bước gắn mô hình MiniMax 3.1 Flash (hoặc mọi bộ gọi LLM JSON được tiêm qua goiLlmJson).
 * Không sửa lib/llm.mjs; tách biệt hoàn toàn lớp gọi mô hình khỏi lõi đi bậc.
 * @param {(tinNhan: Array<{role: string, content: string}>, opts?: object) => Promise<string|object>} goiLlmJson
 * @param {{ moHinh?: string, nhietDo?: number }} [tuyChon]
 */
function taoBoChonMiniMax(goiLlmJson, tuyChon = {}) {
  if (typeof goiLlmJson !== 'function') {
    throw new TypeError('taoBoChonMiniMax yêu cầu tham số goiLlmJson là một hàm.');
  }
  const moHinh = tuyChon.moHinh || 'minimax-m2.5';
  const nhietDo = tuyChon.nhietDo ?? 0;

  return async function chonBuocMiniMax(goi, nguCanh = {}) {
    const heThong = [
      'Bạn là chuyên gia phân loại mã HS Việt Nam theo 6 Quy tắc chung (ADR-0004).',
      'Chỉ trả về duy nhất một đối tượng JSON hợp lệ, không thêm chữ ngoài JSON.',
      'Tại mỗi bậc, chỉ được chọn một id nằm trong luaChon, trích NGUYÊN VĂN chữ luật kèm id (không diễn giải lại).',
      'Bậc 4 phải trích kèm ít nhất một câu loại trừ đã soát; chọn dòng Loại khác phải trích nguyên văn đủ mọi dòng anh em trong phamViTru.',
      'Nếu thiếu dữ kiện để phân biệt các dòng cùng cấp, trả quyetDinh="DUNG_HOI" kèm cauHoi[] có căn cứ, tuyệt đối không đoán bừa.',
    ].join(' ');

    const payloadNguoiDung = nguCanh.cheDo === 'SUA_VET'
      ? {
          nhiemVu: 'SUA_VET',
          moTaHang: `${nguCanh.dauVao?.tenHang || ''} ${nguCanh.dauVao?.moTa || ''}`.trim(),
          vetHienTai: nguCanh.vetHienTai,
          loiKiemVet: {
            goiY: nguCanh.ketQuaKiemVet?.goiY,
            chuLuat: nguCanh.ketQuaKiemVet?.chuLuat,
            vet: nguCanh.ketQuaKiemVet?.vet,
          },
          yeuCau: 'Trả JSON { "vet": [...] } đã sửa đúng các nút trung gian hoặc câu trích nguyên văn từ chuLuat, không bịa chữ.',
        }
      : {
          nhiemVu: 'CHON_BUOC',
          moTaHang: `${nguCanh.dauVao?.tenHang || ''} ${nguCanh.dauVao?.moTa || ''}`.trim(),
          duKien: nguCanh.dauVao?.duKien || {},
          goiBac: goi,
          yeuCau: 'Trả JSON { "quyetDinh": "CHON"|"DUNG_HOI", "chon"?: "bieu:...", "trich"?: [{"id","cau"}], "cauHoi"?: [...], "thieu"?: [...], "lyDo"?: "..." }.',
        };

    const raw = await goiLlmJson(
      [
        { role: 'system', content: heThong },
        { role: 'user', content: JSON.stringify(payloadNguoiDung) },
      ],
      { moHinh, nhietDo, json: true },
    );
    const parsed = phanTichJsonLlm(raw);
    if (!parsed || typeof parsed !== 'object') {
      return {
        quyetDinh: 'DUNG_HOI',
        cauHoi: dungCauHoiTuGoi(goi, 'Mô hình không trả về JSON hợp lệ ở bậc này.'),
        thieu: ['phan_hoi_llm_khong_hop_le'],
        lyDo: 'Phản hồi LLM không phân tích được JSON.',
      };
    }
    return parsed;
  };
}

/** Nạp kho tiền lệ TB-TCHQ (data/precedents.json) có bộ nhớ đệm. */
function napKhoTienLe() {
  if (_cacheTienLe) return _cacheTienLe;
  const ds = [];
  if (fs.existsSync(TEP_TIEN_LE)) {
    try {
      const data = JSON.parse(fs.readFileSync(TEP_TIEN_LE, 'utf8'));
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        for (const [k, arr] of Object.entries(data)) {
          if (!Array.isArray(arr)) continue;
          for (const item of arr) {
            if (!item || typeof item !== 'object') continue;
            const ma = chiChuSo(item.hsCode || item.hs || k);
            const tenHang = item.productName || item.name || '';
            ds.push({
              ma,
              soTb: item.tbTchqNumber || item.number || null,
              tenHang,
              tenNorm: boDauThuong(tenHang),
              tapTu: new Set(tachTuKhoaRanhGioi(tenHang)),
            });
          }
        }
      }
    } catch {
      /* giữ mảng rỗng nếu tệp lỗi */
    }
  }
  _cacheTienLe = ds;
  return _cacheTienLe;
}

/**
 * Hướng F (ADR-0013 điều 5 & H4): đối chiếu tiền lệ TB-TCHQ CHỈ Ở CUỐI sau khi đi bậc theo luật.
 * So khớp từ theo ranh giới từ để tránh dương tính giả; lệch mã -> gắn reviewNeeded=true, TUYỆT ĐỐI KHÔNG ĐỔI MÃ.
 */
function traDoiChieuTienLeCuoi(maChot, dauVao = {}, tuyChon = {}) {
  const maSo = chiChuSo(maChot);
  if (!maSo || maSo.length < 4) {
    return { daDoiChieu: false, khop: true, reviewNeeded: false, canhBao: null, tienLeKhop: [], tienLeKhac: [] };
  }
  const nguon = Array.isArray(tuyChon.tienLeGia)
    ? tuyChon.tienLeGia.map((x) => {
        const tenHang = x.tenHang || x.productName || '';
        return {
          ma: chiChuSo(x.ma || x.hsCode || x.hs || ''),
          soTb: x.soTb || x.tbTchqNumber || null,
          tenHang,
          tenNorm: boDauThuong(tenHang),
          tapTu: new Set(tachTuKhoaRanhGioi(tenHang)),
        };
      })
    : napKhoTienLe();

  const tenTruyVan = boDauThuong(dauVao.tenHang || dauVao.moTa || '');
  const tuKhoa = tachTuKhoaRanhGioi(tenTruyVan).filter((w) => w.length >= 3);
  const reCum = tenTruyVan.length >= 8
    ? new RegExp(`(?:^|[^a-z0-9])${tenTruyVan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`)
    : null;

  const tienLeKhop = [];
  const tienLeKhac = [];

  for (const item of nguon) {
    if (!item.ma) continue;
    const trungMa = item.ma === maSo
      || (item.ma.length >= 6 && maSo.startsWith(item.ma))
      || (maSo.length >= 6 && item.ma.startsWith(maSo));
    if (trungMa) {
      if (tienLeKhop.length < 5) {
        tienLeKhop.push({ ma: item.ma, soTb: item.soTb, tenHang: lamSachPhanTram(item.tenHang.slice(0, 140)) });
      }
      continue;
    }
    if (tenTruyVan.length >= 8 && item.tenNorm) {
      const chuaCum = reCum ? reCum.test(item.tenNorm) : false;
      const demTu = tuKhoa.length >= 4 ? tuKhoa.filter((w) => item.tapTu.has(w)).length : 0;
      const khopTen = chuaCum || (tuKhoa.length >= 5 && demTu >= tuKhoa.length);
      if (khopTen && item.ma.slice(0, 8) !== maSo.slice(0, 8)) {
        if (tienLeKhac.length < 5) {
          tienLeKhac.push({ ma: item.ma, soTb: item.soTb, tenHang: lamSachPhanTram(item.tenHang.slice(0, 140)) });
        }
      }
    }
  }

  // Nếu cùng một số TB-TCHQ đã xác nhận khớp maChot (ví dụ thông báo phân tách hai tình huống nhập rời vs đồng bộ), không coi là lệch
  const tapSoTbKhop = new Set(tienLeKhop.map((x) => x.soTb).filter(Boolean));
  const tienLeLechThuc = tienLeKhac.filter((x) => !x.soTb || !tapSoTbKhop.has(x.soTb));

  if (tienLeLechThuc.length > 0) {
    return {
      daDoiChieu: true,
      khop: false,
      reviewNeeded: true,
      canhBao: `Phát hiện ${tienLeLechThuc.length} tiền lệ TB-TCHQ có mô tả trùng khớp nhưng mang mã khác (${tienLeLechThuc.map((x) => x.ma).join(', ')}); giữ nguyên mã theo luật ${maSo} và yêu cầu soát lại.`,
      tienLeKhop,
      tienLeKhac: tienLeLechThuc,
    };
  }

  return {
    daDoiChieu: true,
    khop: true,
    reviewNeeded: false,
    canhBao: null,
    tienLeKhop,
    tienLeKhac: [],
  };
}

/**
 * Tính bậc đã chứng minh (null | 4 | 6 | 8) tách biệt hoàn toàn khỏi độ dài mã ứng viên (khế ước S5 §4).
 * Chỉ trả 8 khi status hợp đồng đạt RESOLVED_BY_TABLE (0 reviewNeeded, 0 giaDinh), nút cuối 8 số VÀ kiemVet.dat === true.
 */
function tinhBacDaChungMinhH4({
  trangThai,
  statusHopDong = null,
  maChot = null,
  reviewNeeded = false,
  vet = [],
  ketQuaKiemVet = null,
  s5 = {},
}) {
  if (trangThai === TRANG_THAI_H4.CHUA_PHU_TU_DIEN || trangThai === TRANG_THAI_H4.TACH_DONG) {
    return null;
  }
  if (!Array.isArray(vet) || vet.length === 0) return null;

  const dsBuocKiem = Array.isArray(ketQuaKiemVet?.vet) ? ketQuaKiemVet.vet : null;
  let bacCucBo = null;

  for (let i = 0; i < vet.length; i += 1) {
    if (dsBuocKiem) {
      const b = dsBuocKiem[i];
      const buocDat = b
        && b.duongDi?.ok === true
        && (b.trich || []).every((t) => t.ok)
        && (!b.soatLoaiTru || b.soatLoaiTru.ok)
        && (!b.soatLoaiTruAnhEm || b.soatLoaiTruAnhEm.ok);
      if (!buocDat) break;
    } else if (ketQuaKiemVet && ketQuaKiemVet.dat !== true) {
      break;
    }

    const ma = chuanMaBieu(vet[i]?.chon);
    if (!ma) break;
    if (/^\d{4}$/.test(ma)) bacCucBo = Math.max(bacCucBo || 0, 4);
    else if (/^\d{6}$/.test(ma) || (/^\d{6}:td/.test(ma))) bacCucBo = Math.max(bacCucBo || 0, 6);
    else if (/^\d{8}$/.test(ma)) {
      const duDieuKienBac8 = trangThai === TRANG_THAI_H4.CHOT
        && ketQuaKiemVet?.dat === true
        && (statusHopDong === null || statusHopDong === 'RESOLVED_BY_TABLE');
      bacCucBo = duDieuKienBac8 ? 8 : Math.max(bacCucBo || 0, 6);
    }
  }

  // Truyền đầy đủ khuôn S5 (s5-04: status, results, review, vetDaKiem: { dat, bacCaoNhatDat, vet }) để tương thích chéo khi S5 gộp
  if (typeof s5.tinhBacDaChungMinh === 'function' && statusHopDong) {
    try {
      const kqS5 = s5.tinhBacDaChungMinh({
        status: statusHopDong,
        results: maChot ? [{ hs: maChot, hsLevel: String(maChot).length }] : [],
        review: { needed: Boolean(reviewNeeded) },
        vetDaKiem: {
          dat: ketQuaKiemVet?.dat === true,
          bacCaoNhatDat: bacCucBo,
          vet,
        },
        kiemVet: ketQuaKiemVet,
        vet,
      });
      if (kqS5 && (kqS5.bacDaChungMinh === null || [2, 4, 6, 8].includes(kqS5.bacDaChungMinh))) {
        return kqS5.bacDaChungMinh;
      }
    } catch {
      /* rơi về logic tất định cục bộ bên dưới */
    }
  }

  return bacCucBo;
}

/** Ánh xạ trạng thái H4 sang hợp đồng kết quả phân loại chuẩn (docs/hop-dong/ket-qua-phan-loai.md & S5 §4). */
function anhXaHopDongKetQua({
  trangThai,
  maChot,
  vet = [],
  ketQuaKiemVet = null,
  reviewNeeded = false,
  reviewReasons = [],
  giaDinh = [],
  cauHoi = [],
  lyDoDung = null,
  s5 = {},
}) {
  if (trangThai === TRANG_THAI_H4.CHOT && maChot && ketQuaKiemVet?.dat === true) {
    if (!reviewNeeded && giaDinh.length === 0) {
      const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'RESOLVED_BY_TABLE', maChot, reviewNeeded: false, vet, ketQuaKiemVet, s5 });
      return {
        status: 'RESOLVED_BY_TABLE',
        daChot: bac === 8,
        bacDaChungMinh: bac,
        hienThiBatBuoc: 'Mã đã chốt (chờ người khai xác nhận)',
        review: { needed: false, reasons: [] },
        nextAction: { type: 'USER_CONFIRM', optionsHs: [maChot] },
      };
    }
    const reasons = [
      ...reviewReasons,
      ...(giaDinh.length ? [`Cần người khai xác nhận giả định: ${giaDinh.join('; ')}`] : []),
    ];
    const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'REVIEW', maChot, reviewNeeded: true, vet, ketQuaKiemVet, s5 });
    return {
      status: 'REVIEW',
      daChot: false,
      bacDaChungMinh: bac,
      hienThiBatBuoc: 'Dự kiến mã 8 số — chưa chốt',
      review: { needed: true, reasons },
      nextAction: { type: 'USER_CONFIRM', optionsHs: [maChot] },
    };
  }

  if (trangThai === TRANG_THAI_H4.DUNG_HOI) {
    const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'NEED_FACTS', maChot: null, reviewNeeded: false, vet, ketQuaKiemVet, s5 });
    return {
      status: 'NEED_FACTS',
      daChot: false,
      bacDaChungMinh: bac,
      hienThiBatBuoc: bac === 6 ? 'Dự kiến mã 8 số — chưa chốt' : 'Dự kiến — chưa chốt',
      review: { needed: false, reasons: [] },
      nextAction: { type: 'ASK_USER', questions: cauHoi },
    };
  }

  if (trangThai === TRANG_THAI_H4.TACH_DONG) {
    return {
      status: 'NEEDS_EXPERT',
      daChot: false,
      bacDaChungMinh: null,
      hienThiBatBuoc: 'Tách dòng khai riêng — chờ người khai kiểm tra',
      review: { needed: true, reasons: reviewReasons },
      nextAction: { type: 'HUMAN_REVIEW', reasonCode: 'GATE_BLOCKED', reasonVi: lyDoDung || 'Hàng phức hợp phải tách dòng khai riêng theo Quy tắc 1.' },
    };
  }

  const bac = tinhBacDaChungMinhH4({ trangThai, statusHopDong: 'NEEDS_EXPERT', maChot: null, reviewNeeded: true, vet, ketQuaKiemVet, s5 });
  return {
    status: 'NEEDS_EXPERT',
    daChot: false,
    bacDaChungMinh: bac,
    hienThiBatBuoc: 'Chưa xác định được mã — cần chuyên viên / động cơ dự phòng',
    review: { needed: true, reasons: reviewReasons },
    nextAction: {
      type: 'HUMAN_REVIEW',
      reasonCode: 'GATE_BLOCKED',
      reasonVi: lyDoDung || 'Chưa đạt đủ điều kiện kiểm vết luật.',
    },
  };
}

/** Gọi Mũi S4 (lib/tri-thuc/trong-so-rui-ro.js) đúng khế ước tham số (danhSachUngVien 8 số, thongTinHang, coCO). */
async function goiTrongSoRuiRoS4(ma8, { dauVao = {}, duKien = {}, goiCuoi = null, tuyChonS4 = null } = {}) {
  const tapUngVien8 = new Set([ma8]);
  for (const raw of [...(dauVao.danhSachUngVien || []), ...(dauVao.ungVienMa8 || [])]) {
    const so = chiChuSo(raw);
    if (so.length === 8) tapUngVien8.add(so);
  }
  for (const l of goiCuoi?.luaChon || []) {
    const so = chiChuSo(l.id);
    if (so.length === 8) tapUngVien8.add(so);
  }
  return tinhTrongSoRuiRo({
    maChinh: ma8,
    danhSachUngVien: [...tapUngVien8],
    xuatXu: dauVao.xuatXu || 'CN',
    ngayKhai: dauVao.ngayKhai || undefined,
    coCO: dauVao.coCO === true ? true : dauVao.coCO === false ? false : null,
    thongTinHang: {
      tenHang: dauVao.tenHang || '',
      moTa: dauVao.moTa || dauVao.tenHang || '',
      thuocTinh: duKien || {},
    },
    ...(tuyChonS4 ? { tuyChon: tuyChonS4 } : {}),
  });
}

/** Gọi Mũi S6 (lib/tri-thuc/goi-bao-ve-to-khai.js) đủ 3 khóa (statusPhanLoai, kiemVetDat, vet, chuoiIdCau [{idCau,bac,nguyenVan}], attrs). */
function goiBaoVeS6(ma8, { dauVao = {}, duKien = {}, hopDong, kv, vet = [], reviewNeeded = false } = {}) {
  const daCoId = new Set();
  const chuoiIdCau = [];
  for (const b of vet || []) {
    for (const t of b.trich || []) {
      const idCau = String(t?.id || '').trim();
      const nguyenVan = idCau ? chu(idCau) : null;
      if (!idCau || nguyenVan == null || daCoId.has(idCau)) continue;
      daCoId.add(idCau);
      chuoiIdCau.push({ idCau, bac: b.bac ?? null, nguyenVan });
    }
  }
  const attrs = {
    tenHang: dauVao.tenHang || dauVao.moTa || '',
    congDung: dauVao.moTa || dauVao.tenHang || '',
    ...(duKien.vatLieu || duKien.chatLieu ? { chatLieu: duKien.vatLieu || duKien.chatLieu } : {}),
    origin: dauVao.xuatXu || 'CN',
    tinhTrang: 'Mới chưa qua sử dụng',
    ...(dauVao.attrs && typeof dauVao.attrs === 'object' ? dauVao.attrs : {}),
  };
  return dungGoiBaoVeToKhai({
    maHs: ma8,
    statusPhanLoai: hopDong.status,
    kiemVetDat: kv?.dat === true,
    duKien: false,
    reviewNeeded: Boolean(reviewNeeded),
    degraded: false,
    ngayDangKyToKhai: dauVao.ngayKhai || '2026-12-07',
    attrs,
    ...(dauVao.moTa200KyTu ? { moTa200KyTu: dauVao.moTa200KyTu } : {}),
    dieuKienQuyetDinh: Array.isArray(dauVao.dieuKienQuyetDinh) ? dauVao.dieuKienQuyetDinh : [],
    vet,
    chuoiIdCau,
  });
}

/**
 * Thực thi bộ đi bậc H4 đầy đủ: B0 (S1) -> S2 -> Cửa A -> Bậc 4 -> Bậc 6..8 (:tdN) -> Cửa C (kiemVet + 1 vòng sửa) -> Tiền lệ (F) + S4 + S6.
 * @param {object} dauVao
 * @param {object} [opts]
 */
async function diBacPhanLoai(dauVao = {}, opts = {}) {
  const tenHang = String(dauVao.tenHang ?? '').trim();
  const moTa = String(dauVao.moTa ?? '').trim();
  const duKienGoc = (dauVao.duKien && typeof dauVao.duKien === 'object') ? dauVao.duKien : {};
  const goiDu = opts.goiDu !== false;
  const maxSuaVet = Number.isInteger(opts.maxSuaVet) && opts.maxSuaVet >= 0 ? opts.maxSuaVet : 1;
  const chonBuoc = typeof opts.chonBuoc === 'function' ? opts.chonBuoc : chonBuocTatDinh;
  const laBoChonTuyBien = typeof opts.chonBuoc === 'function';
  const s5 = napPhanVaiS5(opts);
  const phanVai = (ds) => ganVaiTroDanhSachCauHoi(ds, s5, { tenHang, moTa, dauVao });

  const dungPheu7Kenh = opts.dungPheu7Kenh === true;
  const dauBangBac4 = opts.dauBangBac4 === true;
  const gioiHanUngVien4 = Number.isInteger(Number(opts.gioiHanUngVien4)) && Number(opts.gioiHanUngVien4) >= 1
    ? Math.floor(Number(opts.gioiHanUngVien4))
    : 15;

  const phanNhom6DauVao = chuanMaNut(dauVao.phanNhom6DauVao || '');
  const nhom4DauVao = chuanMaNut(dauVao.nhom4DauVao || (phanNhom6DauVao ? phanNhom6DauVao.slice(0, 4) : ''));
  const cheDoBac = phanNhom6DauVao && phanNhom6DauVao.length >= 6
    ? 'T3'
    : (nhom4DauVao && nhom4DauVao.length === 4 ? 'T2' : 'T1');

  let truyVan = tenHang || moTa;
  let ketQuaB0 = null;
  let ketQuaCongB0 = null;
  let pheu = null;
  let duKienNoiBo = { ...duKienGoc };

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

  // 1. Bước B0 (S1 optional hook) + Cổng bản chất S1b & Phễu 7 kênh (khi bật ở T1)
  const boB0 = napBoChuanHoaB0(opts);
  const congBanChatS1b = dungPheu7Kenh && cheDoBac === 'T1' ? napCongBanChatS1b(opts) : null;
  if (boB0) {
    ketQuaB0 = await boB0({
      moTaKhach: `${tenHang} ${moTa}`.trim(),
      dinhDanhSan: dauVao.dinhDanhSan || null,
      thongSoZh: dauVao.thongSoZh || null,
      duLieuHoaChat: dauVao.duLieuHoaChat || null,
      tepAnhTemMay: dauVao.tepAnhTemMay || null,
    });
    const phaiDungB0Ngay = ketQuaB0
      && (ketQuaB0.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL'
        || (ketQuaB0.trangThaiB0 === 'THIEU_DU_KIEN_B0' && !congBanChatS1b));
    if (phaiDungB0Ngay) {
      const cauHoiB0 = phanVai(
        ketQuaB0.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL'
          ? (ketQuaB0.mauThuan || []).map((m, i) => ({
              khoa: m.truong || `mauThuanB0_${i + 1}`,
              noiDung: m.goiYCanXacNhan || `Phát hiện mâu thuẫn giữa mô tả (${m.loiKhach}) và mã hiệu (${m.bangChungModel}); vui lòng xác nhận bản chất hàng thật.`,
              vaiTroNguoiTraLoi: 'CHUYEN_VIEN_XNK',
              hinhThucThuThap: 'TAI_MSDS_CATALOG',
              canCuCau: [],
            }))
          : (ketQuaB0.thieuDuKienB0 || []).map((q, i) => ({
              khoa: `thieuB0_${i + 1}`,
              noiDung: q,
              canCuCau: [],
            })),
      );
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        maChot: null,
        cauHoi: cauHoiB0,
        lyDoDung: ketQuaB0.trangThaiB0,
        s5,
      });
      return lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        lyDoDung: ketQuaB0.trangThaiB0,
        canFallbackDongCoCu: false,
        daChot: false,
        maChot: null,
        bacDaChungMinh: hopDong.bacDaChungMinh,
        ketQuaB0,
        mauThuan: ketQuaB0.mauThuan || [],
        cauHoi: cauHoiB0,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      });
    }
    if (ketQuaB0 && ketQuaB0.trangThaiB0 === 'DU_DINH_DANH') {
      if (ketQuaB0.cauTruyVanCuaA) truyVan = ketQuaB0.cauTruyVanCuaA;
      if (ketQuaB0.thuocTinhDaXacMinh && typeof ketQuaB0.thuocTinhDaXacMinh === 'object') {
        duKienNoiBo = { ...ketQuaB0.thuocTinhDaXacMinh, ...duKienNoiBo };
      }
    }
  }

  if (dungPheu7Kenh && cheDoBac === 'T1') {
    if (congBanChatS1b) {
      ketQuaCongB0 = loaiBoQuestionVi(await congBanChatS1b({
        ...dauVao,
        moTaKhach: `${tenHang} ${moTa}`.trim(),
        ...(ketQuaB0 ? { ketQuaB0 } : {}),
      }));
      if (ketQuaCongB0 && (ketQuaCongB0.tranBacChoPhep === 0 || ketQuaCongB0.choPhepTimUngVien === false)) {
        const cauHoiS1b = phanVai(chuanHoaCauHoiBuoc0(ketQuaCongB0));
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          maChot: null,
          cauHoi: cauHoiS1b,
          lyDoDung: 'THIEU_BAN_CHAT_BUOC_0',
          s5,
        });
        return lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          lyDoDung: 'THIEU_BAN_CHAT_BUOC_0',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          ...(ketQuaB0 ? { ketQuaB0 } : {}),
          ketQuaCongB0,
          cauHoi: cauHoiS1b,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        });
      }
      if (typeof ketQuaCongB0?.cauTruyVanCuaA === 'string' && ketQuaCongB0.cauTruyVanCuaA.trim().length >= 2) {
        truyVan = ketQuaCongB0.cauTruyVanCuaA.trim();
      }
      if (ketQuaCongB0?.thuocTinhDaXacMinh && typeof ketQuaCongB0.thuocTinhDaXacMinh === 'object') {
        duKienNoiBo = { ...ketQuaCongB0.thuocTinhDaXacMinh, ...duKienNoiBo };
      }
    }

    const pheuFn = napPheuHopNhat(opts);
    if (pheuFn) {
      pheu = await pheuFn({ truyVan, ketQuaCongB0, gioiHanNhom: gioiHanUngVien4 });
    }
    if (ketQuaCongB0 && ketQuaCongB0.tranBacChoPhep === 2) {
      const pheuUngVien4 = (pheu?.ungVien4So || [])
        .map((u) => (typeof u === 'string' ? u : u?.ma4))
        .filter(Boolean);
      const cauHoiTran2 = phanVai(chuanHoaCauHoiBuoc0(ketQuaCongB0));
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        maChot: null,
        cauHoi: cauHoiTran2,
        lyDoDung: 'DUNG_TRAN_2_SO_BUOC_0',
        s5,
      });
      return lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        lyDoDung: 'DUNG_TRAN_2_SO_BUOC_0',
        canFallbackDongCoCu: false,
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        pheuUngVien4,
        ...(ketQuaB0 ? { ketQuaB0 } : {}),
        ketQuaCongB0,
        ...(pheu ? { ketQuaPheu: pheu } : {}),
        cauHoi: cauHoiTran2,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      });
    }
  }

  // 2. Bước S2 Hàng phức hợp & Bộ phận phụ thuộc máy chủ (Chú giải 2 Phần XVI)
  let ketQuaS2 = null;
  let nhom4TuS2 = null;
  const laHangPhucHop = (Array.isArray(dauVao.thanhPhan) && dauVao.thanhPhan.length > 1)
    || dauVao.dongGoiBanLe === true
    || dauVao.dongBoThaoRoi === true
    || dauVao.daChucNang === true;
  if (laHangPhucHop && opts.boQuaS2PhucHop !== true) {
    const cauTruc = nhanDienCauTruc(dauVao);
    if (cauTruc !== CAU_TRUC_LO_HANG.DON_LE) {
      const kqS2 = phanRaHangPhucHop(dauVao, { boQuaCo: true });
      ketQuaS2 = kqS2;
      if (kqS2.trangThai === 'TACH_DONG') {
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.TACH_DONG,
          maChot: null,
          reviewNeeded: true,
          reviewReasons: [`Hàng phức hợp (${kqS2.cauTruc}) cần tách ${kqS2.dongKhaiRieng.length} dòng khai riêng.`],
          lyDoDung: 'TACH_DONG_THEO_S2',
          s5,
        });
        return lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.TACH_DONG,
          lyDoDung: 'TACH_DONG_THEO_S2',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          ketQuaS2: kqS2,
          dongKhaiRieng: kqS2.dongKhaiRieng,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        });
      }
      if (kqS2.trangThai === 'DUNG_HOI') {
        const dsCauS2 = Array.isArray(kqS2.cauHoi) ? kqS2.cauHoi : (kqS2.cauHoi ? [kqS2.cauHoi] : []);
        const cauHoiS2 = phanVai(dsCauS2.map((c, i) => ({
          khoa: c.khoa || `s2_${i + 1}`,
          noiDung: c.noiDung || String(c),
          luaChon: c.luaChon,
          canCuCau: (kqS2.trichDan || kqS2.trichDanLuat || []).map((t) => ({ idCau: t.idCau })).filter((t) => t.idCau),
        })));
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          maChot: null,
          cauHoi: cauHoiS2,
          lyDoDung: 'THIEU_DU_KIEN_S2',
          s5,
        });
        return lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          lyDoDung: 'THIEU_DU_KIEN_S2',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          ketQuaS2: kqS2,
          cauHoi: cauHoiS2,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        });
      }
      if (kqS2.trangThai === 'CHOT' || kqS2.trangThai === 'GOP_MOT_MA') {
        if (kqS2.thanhPhanChinh?.ten) truyVan = kqS2.thanhPhanChinh.ten;
        if (kqS2.nhom4) nhom4TuS2 = chuanMaNut(kqS2.nhom4);
        if (kqS2.ma8) duKienNoiBo = { ...duKienNoiBo, chonNut: duKienNoiBo.chonNut || kqS2.ma8 };
      }
    }
  } else if (cheDoBac === 'T1' && chuanHoaMayChuChoS2(dauVao) && opts.boQuaS2PhucHop !== true) {
    // Bộ phận đơn lẻ có máy chủ ở T1: gọi xacDinhMayChuBoPhan theo Chú giải 2 Phần XVI (2a -> 2b -> 2c)
    const mayChuS2 = chuanHoaMayChuChoS2(dauVao);
    const kqBp = xacDinhMayChuBoPhan({ ...dauVao, mayChu: mayChuS2, duKienBoSung: duKienNoiBo }, { boQuaCo: true });
    ketQuaS2 = kqBp;
    if (kqBp && kqBp.trangThai === 'CHOT' && kqBp.nhom4) {
      nhom4TuS2 = chuanMaNut(kqBp.nhom4);
      if (kqBp.ma8) duKienNoiBo = { ...duKienNoiBo, chonNut: duKienNoiBo.chonNut || kqBp.ma8 };
    } else if (kqBp && kqBp.trangThai === 'DUNG_HOI' && kqBp.cauHoi) {
      const dsCauBp = Array.isArray(kqBp.cauHoi) ? kqBp.cauHoi : [kqBp.cauHoi];
      const cauHoiBp = phanVai(dsCauBp.map((c, i) => ({
        khoa: c.khoa || `s2_bp_${i + 1}`,
        noiDung: c.noiDung || String(c),
        luaChon: c.luaChon,
        canCuCau: (kqBp.trichDan || []).map((t) => ({ idCau: t.idCau })).filter((t) => t.idCau),
      })));
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        maChot: null,
        cauHoi: cauHoiBp,
        lyDoDung: 'THIEU_DU_KIEN_MAY_CHU_S2',
        s5,
      });
      return lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        lyDoDung: 'THIEU_DU_KIEN_MAY_CHU_S2',
        canFallbackDongCoCu: false,
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        ketQuaS2: kqBp,
        cauHoi: cauHoiBp,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      });
    }
  }
  const dauVaoBuoc = { ...dauVao, duKien: duKienNoiBo };

  const pheuMa4HopLe = (pheu?.ungVien4So || [])
    .map((u) => rutMaNhom4TuId(u && typeof u === 'object' ? (u.ma4 ?? u.hs ?? u.id) : u))
    .filter((m) => m && chu(`bieu:${m}`) != null);

  // 3. Cửa A & kiểm độ phủ từ điển chương (chỉ áp ở T1 khi không đưa sẵn nhóm/phân nhóm)
  let cuaA = null;
  if (cheDoBac === 'T1') {
    if (dauVao.chuongDuKien && !kiemPhuTuDienChuong(dauVao.chuongDuKien)) {
      const ch2 = chuanChuong2(dauVao.chuongDuKien);
      const lyDo = `Chương ${ch2} chưa có từ điển tên thị trường; trả rõ chưa phủ để động cơ cũ xử lý.`;
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        maChot: null,
        reviewNeeded: true,
        reviewReasons: [lyDo],
        lyDoDung: lyDo,
        s5,
      });
      return lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        lyDoDung: lyDo,
        canFallbackDongCoCu: true,
        chuongChuaPhu: [ch2],
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      });
    }

    const goiTimTriThuc = typeof opts.timTriThuc === 'function' ? opts.timTriThuc : timTriThuc;
    cuaA = await goiTimTriThuc(truyVan);
    const chuongCham = tachChuongTuCuaA(
      cuaA,
      dauVao.chuongDuKien || (nhom4TuS2 ? nhom4TuS2.slice(0, 2) : null),
      dauVao.ungVien4 || [],
    );
    const coThucTheThiTruong = (cuaA.thucThe || []).some((e) => String(e.id || '').startsWith('thi-truong:'));
    const chuongChuaPhu = chuongCham.filter((ch) => !kiemPhuTuDienChuong(ch));
    const tatCaChuongChuaPhu = chuongCham.length > 0 && chuongChuaPhu.length === chuongCham.length;
    const boQuaThieuThiTruongViPheu = dungPheu7Kenh && pheuMa4HopLe.length > 0;
    if (!nhom4TuS2 && !coThucTheThiTruong && !boQuaThieuThiTruongViPheu && (tatCaChuongChuaPhu || (chuongCham.length === 0 && !cuaA.ketLuan))) {
      const lyDo = chuongChuaPhu.length
        ? `Các chương chạm được (${chuongChuaPhu.join(', ')}) chưa phủ từ điển tên thị trường; chuyển động cơ cũ trả lời.`
        : 'Cửa A chưa có từ điển tên thị trường khớp mô tả; chuyển động cơ cũ trả lời.';
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        maChot: null,
        reviewNeeded: true,
        reviewReasons: [lyDo],
        lyDoDung: lyDo,
        s5,
      });
      return lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        lyDoDung: lyDo,
        canFallbackDongCoCu: true,
        chuongChuaPhu,
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        cuaA: { kichThuoc: cuaA.kichThuoc, soThucThe: (cuaA.thucThe || []).length, soCau: (cuaA.cau || []).length },
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      });
    }

    // 3b. Đường 1 lượt từ Cửa A (chặn khi S2 đã khóa nhom4TuS2, hoặc khi bật phễu 7 kênh mà B0 < 8 hoặc phễu có nhóm khác)
    const tranB0 = ketQuaCongB0?.tranBacChoPhep ?? 8;
    const maKL4 = chiChuSo(cuaA?.ketLuan?.ma).slice(0, 4);
    const pheuCoNhomKhac = dungPheu7Kenh && maKL4.length === 4 && pheuMa4HopLe.some((m4) => m4 !== maKL4);
    const chanMotLuotViPheuHoacB0 = dungPheu7Kenh && (tranB0 < 8 || pheuCoNhomKhac);
    if (
      !nhom4TuS2
      && cuaA.ketLuan
      && cuaA.ketLuan.ma
      && opts.boQuaKetLuanCuaA !== true
      && !laBoChonTuyBien
      && !chanMotLuotViPheuHoacB0
    ) {
      const maKL = chiChuSo(cuaA.ketLuan.ma);
      const mauThuanGD = laMauThuanGiaDinh(cuaA.ketLuan.giaDinh, `${tenHang} ${moTa}`, duKienNoiBo);
      const phuThuocMayChu = timDongThamChieuMayChu(maKL).length > 0 && !chuanHoaMayChuChoS2(dauVao);
      if (!mauThuanGD && !phuThuocMayChu && /^\d{8}$/.test(maKL)) {
        const vet1Luot = xayVetDayDuTuMa(maKL, { trichUuTien: cuaA.ketLuan.canCu || [] });
        const kv1 = kiemVet({ vet: vet1Luot });
        if (kv1.dat === true) {
          const doiChieuTienLe = traDoiChieuTienLeCuoi(maKL, dauVao, opts);
          const giaDinh = Array.isArray(cuaA.ketLuan.giaDinh) ? cuaA.ketLuan.giaDinh : [];
          let reviewNeeded = doiChieuTienLe.reviewNeeded === true;
          const reviewReasons = doiChieuTienLe.canhBao ? [doiChieuTienLe.canhBao] : [];
          const ruiRoHaiQuan = opts.kemRuiRo !== false
            ? await goiTrongSoRuiRoS4(maKL, { dauVao, duKien: duKienNoiBo, tuyChonS4: opts.tuyChonS4 })
            : null;
          if (ruiRoHaiQuan?.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT') {
            reviewNeeded = true;
            reviewReasons.push(ruiRoHaiQuan.loiKhuyenNghiepVu || 'Ma trận rủi ro S4 yêu cầu soát lại, không tự chốt.');
          }
          const hopDong = anhXaHopDongKetQua({
            trangThai: TRANG_THAI_H4.CHOT,
            maChot: maKL,
            vet: vet1Luot,
            ketQuaKiemVet: kv1,
            reviewNeeded,
            reviewReasons,
            giaDinh,
            s5,
          });
          const goiBaoVe = opts.kemGoiBaoVe === true
            ? goiBaoVeS6(maKL, { dauVao, duKien: duKienNoiBo, hopDong, kv: kv1, vet: vet1Luot, reviewNeeded: hopDong.review.needed })
            : null;
          return lamSachPhanTram({
            phienBan: PHIEN_BAN_H4,
            cheDoBac,
            nguonQuyetDinh: 'CUA_A_MOT_LUOT_DA_KIEM_VET',
            trangThai: TRANG_THAI_H4.CHOT,
            canFallbackDongCoCu: false,
            daChot: hopDong.daChot,
            maChot: maKL,
            bacDaChungMinh: hopDong.bacDaChungMinh,
            giaDinh,
            cauHoi: [],
            vet: vet1Luot,
            kiemVet: kv1,
            doiChieuTienLe,
            ruiRoHaiQuan,
            goiBaoVe,
            ...(ketQuaS2 ? { ketQuaS2 } : {}),
            nhatKyGoi: [],
            hopDongKetQua: hopDong,
          });
        }
      }
      if (mauThuanGD) {
        const cauHoiGD = phanVai([{
          khoa: 'xacNhanGiaDinhVatLieu',
          noiDung: `Mô tả hàng khác với giả định của mã ${maKL} (${(cuaA.ketLuan.giaDinh || []).join('; ')}). Vui lòng xác nhận vật liệu và công dụng thực tế để phân loại đúng nhóm 4 số.`,
          vaiTroNguoiTraLoi: 'NHA_CUNG_CAP',
          hinhThucThuThap: 'CHUP_TEM_NHAN',
          canCuCau: [{ idCau: `bieu:${maKL.slice(0, 4)}` }],
        }]);
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          maChot: null,
          cauHoi: cauHoiGD,
          lyDoDung: 'MAU_THUAN_GIA_DINH_CUA_A',
          s5,
        });
        return lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          lyDoDung: 'MAU_THUAN_GIA_DINH_CUA_A',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          cauHoi: cauHoiGD,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        });
      }
    }
  }

  // 4. Chuẩn bị danh sách ứng viên bậc 4 (Quy tắc 1) & hàng rào Chương 98
  let ungVien4Goc = [];
  if (nhom4DauVao) {
    ungVien4Goc = [nhom4DauVao.slice(0, 4)];
  } else if (nhom4TuS2) {
    ungVien4Goc = [nhom4TuS2.slice(0, 4)];
  } else if (Array.isArray(dauVao.ungVien4) && dauVao.ungVien4.length) {
    ungVien4Goc = [...new Set(dauVao.ungVien4.map(rutMaNhom4TuId).filter(Boolean))];
  } else if (cuaA) {
    ungVien4Goc = tachUngVien4TuCuaA(cuaA);
  }

  if (dungPheu7Kenh && cheDoBac === 'T1' && !nhom4TuS2 && pheuMa4HopLe.length > 0) {
    ungVien4Goc = [...new Set([...pheuMa4HopLe, ...ungVien4Goc])];
  }

  const loc98Dau = kiemKhungChuong98(ungVien4Goc, {
    query: `${tenHang} ${moTa}`.trim(),
    hoiChuong98: dauVao.hoiChuong98 === true,
  });
  const gioiHanCat = (dungPheu7Kenh || dauBangBac4) ? gioiHanUngVien4 : 5;
  const ungVien4 = [...new Set(loc98Dau.items.map((x) => x.hs.slice(0, 4)).filter((m) => chu(`bieu:${m}`) != null))].slice(0, gioiHanCat);

  if (!ungVien4.length) {
    const lyDo = 'Không có nhóm 4 số ứng viên hợp lệ trong Biểu thuế.';
    const hopDong = anhXaHopDongKetQua({
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      maChot: null,
      reviewNeeded: true,
      reviewReasons: [lyDo],
      lyDoDung: lyDo,
      s5,
    });
    return lamSachPhanTram({
      phienBan: PHIEN_BAN_H4,
      cheDoBac,
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      lyDoDung: lyDo,
      canFallbackDongCoCu: true,
      daChot: false,
      maChot: null,
      bacDaChungMinh: null,
      hangRaoChuong98: loc98Dau,
      vet: [],
      kiemVet: null,
      nhatKyGoi: [],
      hopDongKetQua: hopDong,
    });
  }

  // 5. Đi từng bậc 4 -> 6 -> :tdN -> 8 qua goiBac + chonBuoc
  const vet = [];
  const nhatKyGoi = [];
  let dungHoi = null;
  let loiHeThong = null;
  let goiCuoi = null;
  let nutHienTai = null;

  if (cheDoBac === 'T3') {
    const vetTienTo = xayVetDayDuTuMa(phanNhom6DauVao);
    if (!vetTienTo.length) {
      loiHeThong = `Phân nhóm đầu vào bieu:${phanNhom6DauVao} không tồn tại trong Biểu thuế.`;
    } else {
      for (const b of vetTienTo) vet.push(b);
      nutHienTai = `bieu:${phanNhom6DauVao}`;
    }
  } else if ((dungPheu7Kenh || dauBangBac4) && ungVien4.length > 5) {
    const cacBang = chiaBangDauBac4(ungVien4, 5);
    const dsThangBang = [];
    const dsDungHoiBang = [];

    for (let idxBang = 0; idxBang < cacBang.length; idxBang += 1) {
      const bang = cacBang[idxBang];
      const goiBang = goiBac({ ungVien: bang, q: truyVan, du: goiDu });
      if (goiBang.loi) {
        loiHeThong = `goiBac bậc 4 bảng ${idxBang + 1} lỗi: ${goiBang.loi.join('; ')}`;
        break;
      }
      goiCuoi = goiBang;
      const chonBang = await chonBuoc(goiBang, {
        buoc: nhatKyGoi.length + 1,
        bac: 4,
        vongBang: idxBang + 1,
        tongBang: cacBang.length,
        vongDauBang: 'VONG_LOAI',
        dauVao: dauVaoBuoc,
        cuaA,
        nhom4CoDinh: nhom4DauVao || nhom4TuS2 || null,
        vetHienTai: vet,
      });
      nhatKyGoi.push({
        buoc: nhatKyGoi.length + 1,
        bac: '4 số',
        vongBang: idxBang + 1,
        tongBang: cacBang.length,
        nut: null,
        kichThuoc: goiBang.kichThuoc,
        soLuaChon: (goiBang.luaChon || []).length,
        quyetDinh: chonBang?.quyetDinh || 'DUNG_HOI',
        chon: chonBang?.chon || null,
      });
      if (chonBang && chonBang.quyetDinh === 'CHON' && chonBang.chon) {
        const kiemBang = kiemNeoVaChuong98([{ chon: chonBang.chon }], {
          ungVien4: bang,
          nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
          hoiChuong98: dauVao.hoiChuong98 === true,
          query: `${tenHang} ${moTa}`.trim(),
        });
        if (!kiemBang.ok) {
          loiHeThong = kiemBang.lyDo;
          break;
        }
        dsThangBang.push({
          chon: chonBang.chon,
          ma4: rutMaNhom4TuId(chonBang.chon),
          trich: chonBang.trich,
        });
      } else {
        dsDungHoiBang.push({
          bang,
          goiBang,
          chonBang: chonBang || {},
        });
      }
    }

    if (!loiHeThong) {
      const dsNhatBang = [...new Set(dsThangBang.map((w) => w.ma4).filter(Boolean))];
      if (dsDungHoiBang.length > 0) {
        const cacNhomBangKet = [...new Set(dsDungHoiBang
          .flatMap((x) => x.bang)
          .filter((m4) => m4 && !dsNhatBang.includes(m4)))];
        const ungVienConSong = [...new Set([...dsNhatBang, ...cacNhomBangKet])];
        const tranLuaChonBac4 = Math.max(6, dsNhatBang.length + 4);
        const taoMucLuaChonBac4 = (ma4) => {
          const id = `bieu:${ma4}`;
          return {
            value: id,
            labelVi: String(chu(id) || ma4).slice(0, 90),
          };
        };
        const luaChonNhatBang = dsNhatBang.map(taoMucLuaChonBac4);
        const luaChonBac4DayDu = ungVienConSong
          .slice(0, tranLuaChonBac4)
          .map(taoMucLuaChonBac4);

        const dsCauGom = [];
        const daNoiDung = new Set();
        for (const item of dsDungHoiBang) {
          const rawCau = Array.isArray(item.chonBang?.cauHoi) && item.chonBang.cauHoi.length
            ? item.chonBang.cauHoi
            : dungCauHoiTuGoi(
                item.goiBang || goiCuoi,
                `Còn các nhóm ứng viên chưa loại trừ được (${item.bang.join(', ')}).`,
                cuaA,
              );
          for (const c of rawCau) {
            const txt = String(c?.noiDung || c?.cauHoi || c || '').trim();
            if (!txt || daNoiDung.has(txt)) continue;
            daNoiDung.add(txt);
            dsCauGom.push(c);
          }
        }

        const laCauDuPhongChonDuoi = (c) => Boolean(
          c && typeof c === 'object' && String(c.khoa || '').startsWith('chon_duoi_'),
        );
        const dsCauChuyenBiet = dsCauGom.filter((c) => !laCauDuPhongChonDuoi(c));
        const dsCauDuPhong = dsCauGom.filter(laCauDuPhongChonDuoi);

        const taoCauHopNhatBac4 = () => {
          const tenNhanh = ungVienConSong
            .slice(0, Math.max(4, dsNhatBang.length + 2))
            .map((ma4) => {
              const id = `bieu:${ma4}`;
              const ten = String(chu(id) || '').replace(/^[-\s]+/, '').slice(0, 60);
              return ten ? `${ma4} (${ten})` : ma4;
            })
            .join('; ');
          const noiDung = dsNhatBang.length > 0 && cacNhomBangKet.length > 0
            ? `Các nhóm đã thắng bảng (${dsNhatBang.join(', ')}) cùng các nhóm còn sống ở bảng chưa loại trừ được (${cacNhomBangKet.join(', ')}). Cần xác nhận hàng thuộc nhóm 4 số nào: ${tenNhanh}?`
            : `Còn nhiều nhóm 4 số còn sống qua các bảng đấu loại (${ungVienConSong.join(', ')}). Cần xác nhận hàng thuộc nhóm 4 số nào: ${tenNhanh}?`;
          const canCuCau = ungVienConSong
            .slice(0, tranLuaChonBac4)
            .map((ma4) => `bieu:${ma4}`)
            .filter((id) => chu(id) != null)
            .map((idCau) => ({ idCau }));
          return {
            khoa: 'chon_duoi_bac4_hop_nhat',
            noiDung: lamSachPhanTram(noiDung),
            luaChon: luaChonBac4DayDu,
            canCuCau,
          };
        };

        const cauHoiCuoi = [...dsCauChuyenBiet];
        if (dsCauDuPhong.length > 0 || cauHoiCuoi.length === 0) {
          cauHoiCuoi.push(taoCauHopNhatBac4());
        }

        if (cauHoiCuoi.length > 0 && dsNhatBang.length > 0) {
          const cau0 = typeof cauHoiCuoi[0] === 'string'
            ? { khoa: 'duKien_1', noiDung: cauHoiCuoi[0] }
            : { ...cauHoiCuoi[0] };
          const luaHienTai = Array.isArray(cau0.luaChon) ? cau0.luaChon : [];
          const nguonGhep = luaHienTai.length > 0
            ? [...luaChonNhatBang, ...luaHienTai]
            : luaChonBac4DayDu;
          const daValue = new Set();
          const luaHopNhat = [];
          for (const opt of nguonGhep) {
            const key = String(opt?.value ?? opt?.labelVi ?? opt ?? '').trim();
            if (!key || daValue.has(key)) continue;
            daValue.add(key);
            luaHopNhat.push(opt);
          }
          const tranCau0 = Math.max(tranLuaChonBac4, luaHienTai.length);
          cau0.luaChon = luaHopNhat.slice(0, tranCau0);
          cauHoiCuoi[0] = cau0;
        }

        const dsThieu = [...new Set(dsDungHoiBang.flatMap((x) => (Array.isArray(x.chonBang?.thieu) ? x.chonBang.thieu : [])).filter(Boolean))];
        dungHoi = {
          cauHoi: phanVai(cauHoiCuoi),
          thieu: dsThieu.length ? dsThieu : ['xac_nhan_nhom_4_so'],
          lyDo: 'DUNG_HOI_DAU_BANG_BAC_4',
          ungVienConSong,
        };
      } else if (dsNhatBang.length >= 2) {
        const goiCk = goiBac({ ungVien: dsNhatBang, q: truyVan, du: goiDu });
        if (goiCk.loi) {
          loiHeThong = `goiBac vòng chung kết bậc 4 lỗi: ${goiCk.loi.join('; ')}`;
        } else {
          goiCuoi = goiCk;
          const chonCk = await chonBuoc(goiCk, {
            buoc: nhatKyGoi.length + 1,
            bac: 4,
            vongBang: 'CHUNG_KET',
            tongBang: cacBang.length,
            vongDauBang: 'CHUNG_KET',
            dauVao: dauVaoBuoc,
            cuaA,
            nhom4CoDinh: nhom4DauVao || nhom4TuS2 || null,
            vetHienTai: vet,
          });
          nhatKyGoi.push({
            buoc: nhatKyGoi.length + 1,
            bac: '4 số',
            vongBang: 'CHUNG_KET',
            tongBang: cacBang.length,
            nut: null,
            kichThuoc: goiCk.kichThuoc,
            soLuaChon: (goiCk.luaChon || []).length,
            quyetDinh: chonCk?.quyetDinh || 'DUNG_HOI',
            chon: chonCk?.chon || null,
          });
          if (!chonCk || chonCk.quyetDinh !== 'CHON' || !chonCk.chon) {
            dungHoi = {
              cauHoi: phanVai(chonCk?.cauHoi || dungCauHoiTuGoi(goiCk, '', cuaA)),
              thieu: chonCk?.thieu || ['xac_nhan_nhom_4_so'],
              lyDo: chonCk?.lyDo || 'Dừng hỏi ở vòng chung kết bậc 4 số.',
            };
          } else {
            const kiemCk = kiemNeoVaChuong98([{ chon: chonCk.chon }], {
              ungVien4: dsNhatBang,
              nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
              hoiChuong98: dauVao.hoiChuong98 === true,
              query: `${tenHang} ${moTa}`.trim(),
            });
            if (!kiemCk.ok) {
              loiHeThong = kiemCk.lyDo;
            } else {
              const trich4 = Array.isArray(chonCk.trich) && chonCk.trich.length
                ? chonCk.trich
                : (laBoChonTuyBien ? [] : layTrichBac4(chuanMaBieu(chonCk.chon)));
              vet.push({ bac: 4, chon: chonCk.chon, trich: trich4 });
              nutHienTai = chonCk.chon;
            }
          }
        }
      } else if (dsNhatBang.length === 1) {
        const thang = dsThangBang[0];
        const trich4 = Array.isArray(thang.trich) && thang.trich.length
          ? thang.trich
          : (laBoChonTuyBien ? [] : layTrichBac4(chuanMaBieu(thang.chon)));
        vet.push({ bac: 4, chon: thang.chon, trich: trich4 });
        nutHienTai = thang.chon;
      } else {
        dungHoi = {
          cauHoi: phanVai(dungCauHoiTuGoi(goiCuoi, 'Còn nhiều nhóm 4 số cạnh tranh qua các bảng đấu loại.', cuaA)),
          thieu: ['xac_nhan_nhom_4_so'],
          lyDo: 'DUNG_HOI_DAU_BANG_BAC_4',
        };
      }
    }
  } else {
    const goi4 = goiBac({ ungVien: ungVien4, q: truyVan, du: goiDu });
    if (goi4.loi) {
      loiHeThong = `goiBac bậc 4 lỗi: ${goi4.loi.join('; ')}`;
    } else {
      goiCuoi = goi4;
      const chon4 = await chonBuoc(goi4, {
        buoc: 1,
        bac: 4,
        dauVao: dauVaoBuoc,
        cuaA,
        nhom4CoDinh: nhom4DauVao || nhom4TuS2 || null,
        vetHienTai: vet,
      });
      nhatKyGoi.push({
        buoc: 1,
        bac: '4 số',
        nut: null,
        kichThuoc: goi4.kichThuoc,
        soLuaChon: (goi4.luaChon || []).length,
        quyetDinh: chon4?.quyetDinh || 'DUNG_HOI',
        chon: chon4?.chon || null,
      });

      if (!chon4 || chon4.quyetDinh !== 'CHON' || !chon4.chon) {
        dungHoi = {
          cauHoi: phanVai(chon4?.cauHoi || dungCauHoiTuGoi(goi4, '', cuaA)),
          thieu: chon4?.thieu || ['xac_nhan_nhom_4_so'],
          lyDo: chon4?.lyDo || 'Dừng hỏi ở bậc 4 số.',
        };
      } else {
        // Kiểm neo bậc 4 & hàng rào Chương 98 ngay khi bộ chọn trả lựa chọn
        const kiem4 = kiemNeoVaChuong98([{ chon: chon4.chon }], {
          ungVien4,
          nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
          hoiChuong98: dauVao.hoiChuong98 === true,
          query: `${tenHang} ${moTa}`.trim(),
        });
        if (!kiem4.ok) {
          loiHeThong = kiem4.lyDo;
        } else {
          const trich4 = Array.isArray(chon4.trich) && chon4.trich.length
            ? chon4.trich
            : (laBoChonTuyBien ? [] : layTrichBac4(chuanMaBieu(chon4.chon)));
          vet.push({ bac: 4, chon: chon4.chon, trich: trich4 });
          nutHienTai = chon4.chon;
        }
      }
    }
  }

  // Trần bậc 4 của cổng bản chất S1b: bắt buộc dừng ở bậc 4, giữ nguyên vết bậc 4 đã chọn, không đi sâu 6 -> 8
  if (
    dungPheu7Kenh
    && !dungHoi
    && !loiHeThong
    && nutHienTai
    && ketQuaCongB0
    && ketQuaCongB0.tranBacChoPhep === 4
  ) {
    const goi4Con = goiBac({ nut: nutHienTai, q: truyVan, du: goiDu });
    if (goi4Con.loi) {
      loiHeThong = `goiBac(${nutHienTai}) lỗi: ${goi4Con.loi.join('; ')}`;
    } else {
      goiCuoi = goi4Con;
      const cauHoiNhanhCon = !goi4Con.la && Array.isArray(goi4Con.luaChon) && goi4Con.luaChon.length
        ? dungCauHoiTuGoi(goi4Con, '', cuaA)
        : [];
      const cauHoiB0 = chuanHoaCauHoiBuoc0(ketQuaCongB0);
      const daNoiDung = new Set();
      const dsCauKetHop = [];
      for (const c of [...cauHoiNhanhCon, ...cauHoiB0]) {
        const txt = String(c?.noiDung || '').trim();
        if (!txt || daNoiDung.has(txt)) continue;
        daNoiDung.add(txt);
        dsCauKetHop.push(c);
      }
      dungHoi = {
        cauHoi: phanVai(dsCauKetHop),
        thieu: ['vuot_tran_bac_4_buoc_0'],
        lyDo: 'DUNG_TRAN_4_SO_BUOC_0',
      };
    }
  }

  // Vòng lặp đi sâu dưới bậc 4 (4 -> 6 -> :tdN -> 8)
  let demBuoc = 0;
  while (!dungHoi && !loiHeThong && nutHienTai && demBuoc < SO_BUOC_TOI_DA) {
    demBuoc += 1;
    const goi = goiBac({ nut: nutHienTai, q: truyVan, du: goiDu });
    if (goi.loi) {
      // Lỗi nút không tồn tại -> hạ cấp CHUA_DU_CAN_CU / NEEDS_EXPERT (tuyệt đối không trả NEED_FACTS rỗng câu hỏi)
      loiHeThong = `goiBac(${nutHienTai}) lỗi: ${goi.loi.join('; ')}`;
      break;
    }
    goiCuoi = goi;
    if (goi.la === true || !goi.luaChon || goi.luaChon.length === 0) {
      nhatKyGoi.push({
        buoc: nhatKyGoi.length + 1,
        bac: goi.bac,
        nut: goi.nut,
        kichThuoc: goi.kichThuoc,
        soLuaChon: 0,
        quyetDinh: 'NUT_LA',
        chon: nutHienTai,
      });
      break;
    }

    const qBuoc = await chonBuoc(goi, {
      buoc: nhatKyGoi.length + 1,
      bac: bacCuaNut(nutHienTai),
      nutHienTai,
      dauVao: dauVaoBuoc,
      cuaA,
      vetHienTai: vet,
    });
    nhatKyGoi.push({
      buoc: nhatKyGoi.length + 1,
      bac: goi.bac,
      nut: goi.nut,
      kichThuoc: goi.kichThuoc,
      soLuaChon: goi.luaChon.length,
      quyetDinh: qBuoc?.quyetDinh || 'DUNG_HOI',
      chon: qBuoc?.chon || null,
    });

    if (!qBuoc || qBuoc.quyetDinh === 'KET_THUC') break;
    if (qBuoc.quyetDinh !== 'CHON' || !qBuoc.chon) {
      dungHoi = {
        cauHoi: phanVai(qBuoc?.cauHoi || dungCauHoiTuGoi(goi, '', cuaA)),
        thieu: qBuoc?.thieu || [`du_kien_duoi_${chuanMaBieu(nutHienTai)}`],
        lyDo: qBuoc?.lyDo || `Dừng hỏi dưới nút ${nutHienTai}.`,
      };
      break;
    }

    const chonTiep = qBuoc.chon;
    const maTiep = chuanMaBieu(chonTiep);
    if (!maTiep || kiemKhungChuong98([maTiep.replace(/:td\d+/g, '')], { query: `${tenHang} ${moTa}`.trim(), hoiChuong98: dauVao.hoiChuong98 === true }).removed > 0) {
      loiHeThong = `Lựa chọn ${chonTiep} vi phạm hàng rào Chương 98 hoặc không phải nút biểu hợp lệ.`;
      break;
    }
    const trichBuoc = Array.isArray(qBuoc.trich) && qBuoc.trich.length
      ? qBuoc.trich
      : (laBoChonTuyBien ? [] : layTrichBuocDuoi(chonTiep));
    vet.push({ bac: bacCuaNut(chonTiep), chon: chonTiep, trich: trichBuoc });
    nutHienTai = chonTiep;
  }

  // 6. Cổng Cửa C (kiemVet) + tối đa 1 vòng sửa vết (có kiểm chặt neo bậc & Chương 98 trên vết đã sửa!)
  let vetCuoi = vet;
  let kv = vetCuoi.length > 0 ? kiemVet({ vet: vetCuoi }) : null;
  let soLanSuaVet = 0;

  while (!loiHeThong && kv && kv.dat !== true && soLanSuaVet < maxSuaVet && laBoChonTuyBien) {
    soLanSuaVet += 1;
    const phanHoiSua = await chonBuoc(goiCuoi, {
      cheDo: 'SUA_VET',
      lanSua: soLanSuaVet,
      dauVao: dauVaoBuoc,
      cuaA,
      vetHienTai: vetCuoi,
      ketQuaKiemVet: kv,
    });
    if (phanHoiSua && Array.isArray(phanHoiSua.vet) && phanHoiSua.vet.length > 0) {
      const kiemSua = kiemNeoVaChuong98(phanHoiSua.vet, {
        ungVien4,
        nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
        phanNhom6DauVao: phanNhom6DauVao || null,
        hoiChuong98: dauVao.hoiChuong98 === true,
        query: `${tenHang} ${moTa}`.trim(),
      });
      if (!kiemSua.ok) {
        loiHeThong = kiemSua.lyDo;
        break;
      }
      vetCuoi = phanHoiSua.vet;
      kv = kiemVet({ vet: vetCuoi });
    } else {
      break;
    }
  }

  // Kiểm chốt neo bậc & hàng rào Chương 98 trên vetCuoi trước khi kết luận
  if (!loiHeThong && vetCuoi.length > 0) {
    const kiemChot = kiemNeoVaChuong98(vetCuoi, {
      ungVien4,
      nhom4DauVao: nhom4DauVao || nhom4TuS2 || null,
      phanNhom6DauVao: phanNhom6DauVao || null,
      hoiChuong98: dauVao.hoiChuong98 === true,
      query: `${tenHang} ${moTa}`.trim(),
    });
    if (!kiemChot.ok) loiHeThong = kiemChot.lyDo;
  }

  // 7. Kết luận trạng thái, bậc đã chứng minh, đối chiếu tiền lệ (F), rủi ro (S4), gói bảo vệ (S6)
  const nutCuoi = vetCuoi.length ? vetCuoi[vetCuoi.length - 1].chon : null;
  const maCuoi = chuanMaBieu(nutCuoi);
  const daToiLa8 = Boolean(maCuoi && /^\d{8}$/.test(maCuoi));

  if (dungHoi && !loiHeThong) {
    const hopDong = anhXaHopDongKetQua({
      trangThai: TRANG_THAI_H4.DUNG_HOI,
      maChot: null,
      vet: vetCuoi,
      ketQuaKiemVet: kv,
      cauHoi: dungHoi.cauHoi,
      lyDoDung: dungHoi.lyDo,
      s5,
    });
    return lamSachPhanTram({
      phienBan: PHIEN_BAN_H4,
      cheDoBac,
      trangThai: TRANG_THAI_H4.DUNG_HOI,
      lyDoDung: dungHoi.lyDo,
      canFallbackDongCoCu: false,
      daChot: false,
      maChot: null,
      nutHienTai,
      bacDaChungMinh: hopDong.bacDaChungMinh,
      cauHoi: dungHoi.cauHoi,
      thieu: dungHoi.thieu,
      ...(dungHoi.ungVienConSong ? { ungVienConSong: dungHoi.ungVienConSong } : {}),
      ...(ketQuaCongB0 ? { ketQuaCongB0 } : {}),
      ...(pheu ? { ketQuaPheu: pheu } : {}),
      vet: vetCuoi,
      kiemVet: kv,
      soLanSuaVet,
      hangRaoChuong98: loc98Dau,
      nhatKyGoi,
      hopDongKetQua: hopDong,
    });
  }

  if (loiHeThong || !daToiLa8 || !kv || kv.dat !== true) {
    const lyDo = loiHeThong
      || (!daToiLa8
        ? `Chưa đi tới mã lá 8 số (đang dừng ở ${nutCuoi || 'trống'}).`
        : `Không đạt cổng kiểm vết Cửa C (${Object.keys(kv.goiY || {}).join(', ') || 'sai trích dẫn'}).`);
    const hopDong = anhXaHopDongKetQua({
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      maChot: null,
      vet: loiHeThong ? [] : vetCuoi,
      ketQuaKiemVet: loiHeThong ? null : kv,
      reviewNeeded: true,
      reviewReasons: [lyDo],
      lyDoDung: lyDo,
      s5,
    });
    return lamSachPhanTram({
      phienBan: PHIEN_BAN_H4,
      cheDoBac,
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      lyDoDung: lyDo,
      canFallbackDongCoCu: false,
      daChot: false,
      maChot: null,
      maDeXuatChuaDatVet: !loiHeThong && daToiLa8 ? maCuoi : null,
      bacDaChungMinh: hopDong.bacDaChungMinh,
      cauHoi: [],
      vet: vetCuoi,
      kiemVet: kv,
      soLanSuaVet,
      hangRaoChuong98: loc98Dau,
      nhatKyGoi,
      hopDongKetQua: hopDong,
    });
  }

  // Đạt trọn vẹn 8 số + kiemVet.dat === true -> Hướng F tiền lệ + S4 (trước hopDong để hạ REVIEW khi rủi ro cao) + S6 (sau hopDong)
  const doiChieuTienLe = traDoiChieuTienLeCuoi(maCuoi, dauVao, opts);
  let reviewNeeded = doiChieuTienLe.reviewNeeded === true;
  const reviewReasons = doiChieuTienLe.canhBao ? [doiChieuTienLe.canhBao] : [];

  const ruiRoHaiQuan = opts.kemRuiRo !== false
    ? await goiTrongSoRuiRoS4(maCuoi, { dauVao, duKien: duKienNoiBo, goiCuoi, tuyChonS4: opts.tuyChonS4 })
    : null;
  if (ruiRoHaiQuan?.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT') {
    reviewNeeded = true;
    reviewReasons.push(ruiRoHaiQuan.loiKhuyenNghiepVu || 'Ma trận rủi ro S4 yêu cầu soát lại, không tự chốt.');
  }

  const hopDong = anhXaHopDongKetQua({
    trangThai: TRANG_THAI_H4.CHOT,
    maChot: maCuoi,
    vet: vetCuoi,
    ketQuaKiemVet: kv,
    reviewNeeded,
    reviewReasons,
    giaDinh: [],
    s5,
  });

  const goiBaoVe = opts.kemGoiBaoVe === true
    ? goiBaoVeS6(maCuoi, { dauVao, duKien: duKienNoiBo, hopDong, kv, vet: vetCuoi, reviewNeeded: hopDong.review.needed })
    : null;

  return lamSachPhanTram({
    phienBan: PHIEN_BAN_H4,
    cheDoBac,
    nguonQuyetDinh: laBoChonTuyBien ? 'BO_DI_BAC_LLM_DA_KIEM_VET' : 'BO_DI_BAC_TAT_DINH_DA_KIEM_VET',
    trangThai: TRANG_THAI_H4.CHOT,
    canFallbackDongCoCu: false,
    daChot: hopDong.daChot,
    maChot: maCuoi,
    bacDaChungMinh: hopDong.bacDaChungMinh,
    giaDinh: [],
    cauHoi: [],
    vet: vetCuoi,
    kiemVet: kv,
    soLanSuaVet,
    doiChieuTienLe,
    ruiRoHaiQuan,
    goiBaoVe,
    ...(ketQuaS2 ? { ketQuaS2 } : {}),
    hangRaoChuong98: loc98Dau,
    nhatKyGoi,
    hopDongKetQua: hopDong,
  });
}

/** Tạo chữ ký sha256 ổn định của một lượt chạy H4 để kiểm định 3 lượt chạy khớp nhau. */
function chuKyKetQuaH4(kq) {
  const chuan = {
    trangThai: kq.trangThai,
    maChot: kq.maChot,
    bacDaChungMinh: kq.bacDaChungMinh,
    vetChon: (kq.vet || []).map((v) => v.chon),
    kiemVetDat: kq.kiemVet ? kq.kiemVet.dat : null,
    cauHoi: (kq.cauHoi || []).map((c) => c.noiDung),
    canFallbackDongCoCu: Boolean(kq.canFallbackDongCoCu),
  };
  return crypto.createHash('sha256').update(JSON.stringify(chuan)).digest('hex').slice(0, 16);
}

/**
 * Chấm một ca so với kỳ vọng bậc thang ADR-0004 (T1 / T2 / T3).
 */
function chamMotCaH4(ca, kq) {
  const kv = ca.kyVong || {};
  const lyDoSai = [];

  if (kv.trangThai && kq.trangThai !== kv.trangThai) {
    lyDoSai.push(`trangThai thực tế=${kq.trangThai} khác kỳ vọng=${kv.trangThai}`);
  }
  if (kv.maChot && kq.maChot !== kv.maChot) {
    lyDoSai.push(`maChot thực tế=${kq.maChot} khác kỳ vọng=${kv.maChot}`);
  }
  if (kv.phanNhom6) {
    const chonVet = (kq.vet || []).map((v) => chuanMaBieu(v.chon));
    const datPn6 = (kq.maChot && kq.maChot.startsWith(kv.phanNhom6))
      || chonVet.some((m) => m && m.startsWith(kv.phanNhom6));
    if (!datPn6) lyDoSai.push(`không đi qua phân nhóm 6 số ${kv.phanNhom6}`);
  }
  if (kv.bacDaChungMinh !== undefined && kq.bacDaChungMinh !== kv.bacDaChungMinh) {
    lyDoSai.push(`bacDaChungMinh thực tế=${kq.bacDaChungMinh} khác kỳ vọng=${kv.bacDaChungMinh}`);
  }
  if (kq.trangThai === TRANG_THAI_H4.CHOT && kq.kiemVet?.dat !== true) {
    lyDoSai.push('báo CHOT nhưng kiemVet.dat !== true');
  }
  if (kv.yeuCauXuyenTd === true) {
    const coTd = (kq.vet || []).some((v) => /:td\d+/.test(String(v.chon || '')));
    if (!coTd) lyDoSai.push('vết không đi qua nút tiêu đề quốc gia :tdN');
  }
  if (kv.canFallbackDongCoCu === true && kq.canFallbackDongCoCu !== true) {
    lyDoSai.push('thiếu cờ canFallbackDongCoCu=true cho chương chưa phủ từ điển');
  }

  return {
    dat: lyDoSai.length === 0,
    ketLuan: lyDoSai.length === 0 ? 'DUNG' : 'SAI',
    lyDoSai,
  };
}

/**
 * Đo bậc thang T1 / T2 / T3 theo cổng mở Chặng Đ1 H4:
 * - Chạy lặp mỗi ca `soLuot` lần (mặc định 3) và kiểm chữ ký khớp 100 phần trăm qua cả 3 lượt.
 * - Đích mở cổng: T2.sai === 0, T3.sai === 0, T1.sai === 0 và khopBaLuotTatCa === true.
 * @param {Array<{id: string, tang: 'T1'|'T2'|'T3', dauVao: object, kyVong: object}>} boCa
 * @param {{ soLuot?: number, chonBuoc?: Function, goiDu?: boolean, kemRuiRo?: boolean }} [opts]
 */
async function doBacThangH4(boCa = [], opts = {}) {
  const soLuot = Number.isInteger(opts.soLuot) && opts.soLuot >= 1 ? opts.soLuot : 3;
  const thongKe = {
    T1: { tong: 0, dung: 0, sai: 0 },
    T2: { tong: 0, dung: 0, sai: 0 },
    T3: { tong: 0, dung: 0, sai: 0 },
  };
  const chiTiet = [];
  let khopBaLuotTatCa = true;

  for (const ca of boCa) {
    const tang = ['T1', 'T2', 'T3'].includes(ca.tang) ? ca.tang : 'T1';
    const chuKyDs = [];
    let kqDau = null;

    for (let luot = 0; luot < soLuot; luot += 1) {
      const kq = await diBacPhanLoai(ca.dauVao, {
        chonBuoc: opts.chonBuoc,
        goiDu: opts.goiDu !== false,
        kemRuiRo: opts.kemRuiRo === true,
        kemGoiBaoVe: false,
      });
      if (luot === 0) kqDau = kq;
      chuKyDs.push(chuKyKetQuaH4(kq));
    }

    const khopLuot = new Set(chuKyDs).size === 1;
    if (!khopLuot) khopBaLuotTatCa = false;

    const cham = chamMotCaH4(ca, kqDau);
    thongKe[tang].tong += 1;
    if (cham.dat && khopLuot) thongKe[tang].dung += 1;
    else thongKe[tang].sai += 1;

    chiTiet.push({
      id: ca.id,
      tang,
      ketLuan: cham.dat && khopLuot ? 'DUNG' : 'SAI',
      trangThai: kqDau.trangThai,
      maChot: kqDau.maChot,
      bacDaChungMinh: kqDau.bacDaChungMinh,
      kiemVetDat: kqDau.kiemVet ? kqDau.kiemVet.dat : null,
      soBuocVet: (kqDau.vet || []).length,
      vetChon: (kqDau.vet || []).map((v) => v.chon),
      khopLuot,
      soLuot,
      chuKy: chuKyDs[0],
      lyDoSai: khopLuot ? cham.lyDoSai : [...cham.lyDoSai, 'chữ ký giữa các lượt chạy không khớp nhau'],
    });
  }

  const datCongH4 = thongKe.T1.sai === 0
    && thongKe.T2.sai === 0
    && thongKe.T3.sai === 0
    && khopBaLuotTatCa;

  return lamSachPhanTram({
    phienBan: PHIEN_BAN_H4,
    soLuotMoiCa: soLuot,
    tongCa: boCa.length,
    thongKe,
    khopBaLuotTatCa,
    datCongH4,
    chiTiet,
  });
}

/**
 * Làm ấm bộ nhớ đệm tĩnh của Bộ đi bậc H4 (96 tệp data/thuc-the, kho tiền lệ precedents.json và gói bậc mẫu)
 * trong bộ nhớ (0 ghi đĩa, 0 mạng, 0 LLM).
 */
function lamNongBoDiBac() {
  danhSachChuongDaPhuTuDien();
  napKhoTienLe();
  try {
    goiBac('bieu:3926', { du: true });
  } catch {
    /* bỏ qua nếu môi trường test thiếu bảng phụ */
  }
  return true;
}

module.exports = {
  PHIEN_BAN_H4,
  TRANG_THAI_H4,
  danhSachChuongDaPhuTuDien,
  kiemPhuTuDienChuong,
  napCongBanChatS1b,
  napPheuHopNhat,
  chiaBangDauBac4,
  chuoiNutTuBac4,
  xayVetDayDuTuMa,
  chonBuocTatDinh,
  taoBoChonMiniMax,
  traDoiChieuTienLeCuoi,
  tinhBacDaChungMinhH4,
  chuKyKetQuaH4,
  diBacPhanLoai,
  doBacThangH4,
  lamNongBoDiBac,
};
