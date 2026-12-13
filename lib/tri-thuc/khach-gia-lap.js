// lib/tri-thuc/khach-gia-lap.js — Ba người trả lời giả lập cho thước đo hội thoại S7 (docs/van-hanh/thuoc-do-hoi-thoai.md):
//   - IM_LANG   : luôn trả lời KHONG_RO (đo sàn an toàn);
//   - TIEN_TRI  : chọn lựa chọn mà giu[] chứa mã đúng theo tiền tố/cây biểu (đo trần chất lượng máy hỏi);
//   - MO_HINH   : chỉ đọc hoSoThat và cauHoi, trả lựa chọn hoặc KHONG_RO kèm trich nguyên văn từ hoSoThat.
// Thuần, không chứa ký tự phần trăm ASCII, không gọi mạng trực tiếp (nhận goiMoHinh qua tham số).
'use strict';

const { laConChauBieu } = require('./bac-bieu');
const { chu } = require('./ghim-toa-do');

const NGUOI_GIA_LAP = Object.freeze({
  IM_LANG: 'IM_LANG',
  TIEN_TRI: 'TIEN_TRI',
  MO_HINH: 'MO_HINH',
});

const HUONG_DAN_MO_HINH = [
  'Bạn là người trả lời câu hỏi dữ kiện về một mặt hàng xuất nhập khẩu.',
  'Chỉ đọc phần mô tả kỹ thuật (hoSoThat) và danh sách câu hỏi (cauHoi).',
  'Với mỗi câu hỏi, chọn đúng một value trong luaChon nếu mô tả kỹ thuật có căn cứ rõ ràng, hoặc trả KHONG_RO nếu không đủ thông tin.',
  'Khi chọn một value khác KHONG_RO, trường trich PHẢI chép nguyên văn một đoạn ngắn có thật trong hoSoThat làm bằng chứng.',
  'Chỉ trả về một đối tượng JSON duy nhất: { "traLoi": [{ "khoa": "...", "giaTri": "...", "trich": "..." }] }.',
].join(' ');

const mang = (x) => (Array.isArray(x) ? x : []);
const boTd = (ma) => String(ma || '').replace(/:td\d+/g, '');

/** Kiểm tra một mã đích `maDung` có thuộc tập `giu[]` của một lựa chọn hay không (hỗ trợ :tdN qua cây biểu). */
function khopMaTrongGiu(maDung, giu = []) {
  const dich = String(maDung || '').trim();
  if (!dich) return false;
  const coDichTrongBieu = chu(`bieu:${dich}`) != null;

  for (const raw of mang(giu)) {
    const m = String(raw || '').trim();
    if (!m) continue;
    if (m === dich) return true;
    if (m.includes(':td')) {
      if (coDichTrongBieu) {
        if (laConChauBieu(`bieu:${m}`, `bieu:${dich}`)) return true;
      } else {
        const mSo = boTd(m);
        if (mSo && (dich.startsWith(mSo) || mSo.startsWith(dich))) return true;
      }
      continue;
    }
    const dichSo = boTd(dich);
    if (dichSo.startsWith(m) || m.startsWith(dichSo)) return true;
  }
  return false;
}

/** Người trả lời IM_LANG: luôn trả lời KHONG_RO với mọi câu hỏi. */
function traLoiImLang(cauHoi = []) {
  const duKien = [];
  for (const c of mang(cauHoi)) {
    if (!c || !c.khoa) continue;
    duKien.push({ khoa: c.khoa, giaTri: 'KHONG_RO', bangChung: { loai: 'TIEN_TRI' } });
  }
  return { loiKhach: 'Không rõ', duKien, cauBay: [] };
}

/**
 * Người trả lời TIEN_TRI: chọn lựa chọn mà giu[] chứa mã đúng.
 * Nếu không có lựa chọn nào giữ mã đúng -> trả KHONG_RO và ghi lại vào cauBay[].
 */
function traLoiTienTri(cauHoi = [], { maDung } = {}) {
  const duKien = [];
  const cauBay = [];
  const nhanChon = [];

  for (const c of mang(cauHoi)) {
    if (!c || !c.khoa) continue;
    const dsChon = mang(c.luaChon);
    const khop = dsChon.filter((o) => khopMaTrongGiu(maDung, o?.giu));
    if (khop.length === 1) {
      duKien.push({ khoa: c.khoa, giaTri: String(khop[0].value), bangChung: { loai: 'TIEN_TRI' } });
      if (khop[0].labelVi) nhanChon.push(String(khop[0].labelVi));
    } else {
      duKien.push({ khoa: c.khoa, giaTri: 'KHONG_RO', bangChung: { loai: 'TIEN_TRI' } });
      if (khop.length === 0) cauBay.push(c.khoa);
    }
  }

  return {
    loiKhach: nhanChon.length ? nhanChon.join(' ; ') : 'Không rõ',
    duKien,
    cauBay,
  };
}

/** Tách JSON an toàn từ chuỗi phản hồi của mô hình (không dùng regex phức tạp). */
function phanTichJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const s = String(raw == null ? '' : raw).slice(0, 50000).trim();
  if (!s) return null;
  try {
    return JSON.parse(s);
  } catch {
    const i1 = s.indexOf('{');
    const i2 = s.lastIndexOf('}');
    if (i1 >= 0 && i2 > i1) {
      try { return JSON.parse(s.slice(i1, i2 + 1)); } catch { return null; }
    }
    return null;
  }
}

/**
 * Người trả lời MO_HINH: chỉ gửi hoSoThat và danh sách cauHoi (không bao giờ gửi maDung hay giu[]).
 * Bằng chứng trả ra dạng TAI_LIEU để đi qua kiemBangChung trên vanBanKhach vai TAI_LIEU.
 */
async function traLoiMoHinh(cauHoi = [], { hoSoThat = '', goiMoHinh } = {}) {
  if (typeof goiMoHinh !== 'function') {
    throw new TypeError('traLoiMoHinh yêu cầu hàm goiMoHinh');
  }
  const dsCau = mang(cauHoi).filter((c) => c && c.khoa);
  if (!dsCau.length) return { taiLieu: String(hoSoThat || ''), duKien: [], cauBay: [] };

  const taiLieu = String(hoSoThat || '').slice(0, 20000).trim();
  const payload = {
    hoSoThat: taiLieu,
    cauHoi: dsCau.map((c) => ({
      khoa: c.khoa,
      noiDung: c.noiDung,
      luaChon: mang(c.luaChon).map((o) => ({ value: o.value, labelVi: o.labelVi })),
    })),
  };

  let parsed = null;
  try {
    const raw = await goiMoHinh([
      { role: 'system', content: HUONG_DAN_MO_HINH },
      { role: 'user', content: JSON.stringify(payload) },
    ]);
    parsed = phanTichJson(raw);
  } catch {
    parsed = null;
  }

  const traLoiMap = new Map();
  for (const item of mang(parsed?.traLoi)) {
    if (item && item.khoa && !traLoiMap.has(String(item.khoa))) {
      traLoiMap.set(String(item.khoa), item);
    }
  }

  const duKien = [];
  for (const c of dsCau) {
    const hopLeGiaTri = new Set(mang(c.luaChon).map((o) => String(o.value)));
    const ans = traLoiMap.get(String(c.khoa));
    const gtRaw = ans ? String(ans.giaTri ?? '').trim() : '';
    const giaTri = gtRaw && hopLeGiaTri.has(gtRaw) ? gtRaw : 'KHONG_RO';
    const trich = giaTri === 'KHONG_RO' ? '' : String(ans?.trich || '').trim();
    duKien.push({
      khoa: c.khoa,
      giaTri,
      bangChung: { loai: 'TAI_LIEU', trich },
    });
  }

  return { taiLieu, duKien, cauBay: [] };
}

/** Tạo bộ trả lời thống nhất theo tên vai trò (IM_LANG | TIEN_TRI | MO_HINH). */
function taoNguoiTraLoiGiaLap({ nguoi = NGUOI_GIA_LAP.IM_LANG, goiMoHinh = null } = {}) {
  const ten = String(nguoi || '').trim();
  if (ten === NGUOI_GIA_LAP.IM_LANG) {
    return async (cauHoi) => traLoiImLang(cauHoi);
  }
  if (ten === NGUOI_GIA_LAP.TIEN_TRI) {
    return async (cauHoi, ca) => traLoiTienTri(cauHoi, { maDung: ca?.maDung });
  }
  if (ten === NGUOI_GIA_LAP.MO_HINH || ten.startsWith(`${NGUOI_GIA_LAP.MO_HINH}:`)) {
    return async (cauHoi, ca) => traLoiMoHinh(cauHoi, { hoSoThat: ca?.hoSoThat || '', goiMoHinh });
  }
  throw new Error(`khach-gia-lap: người trả lời không hợp lệ "${nguoi}"`);
}

module.exports = {
  NGUOI_GIA_LAP,
  HUONG_DAN_MO_HINH,
  khopMaTrongGiu,
  traLoiImLang,
  traLoiTienTri,
  traLoiMoHinh,
  taoNguoiTraLoiGiaLap,
};
