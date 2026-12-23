'use strict';
/**
 * Mục `tieuChi6` nói về CẢ NHÓM 4 số: câu loại trừ của chú giải ("Nhóm này không bao gồm: … (e) Bàn quay thuộc nhóm 86.08") và điều kiện trích
 * tên nhóm ("… để gia công gỗ, lie, xương"). Hàm thuần, không đọc kho, không nạp lib/do-thi/: bộ chạy cấp 6 số, lưới dòng 8 số và các bên trình
 * bày sổ tay cùng dùng.
 */
const chu = (v) => (typeof v === 'string' ? v.normalize('NFC').trim() : '');
const gon = (s) => chu(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:các|những) /u, '');
const RE_LA_MAY_CO_DAU = /^(?:máy|thiết bị|hệ thống|dây chuyền|dụng cụ|công cụ) /u;

/** Mục PHAI_KHONG / KHONG trích chú giải nhóm hoặc chú giải chương. */
const laTruCuaChuGiai = (x) => Boolean(x) && (x.chieu === 'PHAI_KHONG' || x.op === 'KHONG') && /^(?:nhom\d{4}\.nhom|ch\d{2}\.chuong)$/.test(chu(x.nguon));
/** Mục trích TÊN NHÓM 4 số (`tieuDe.8465`): điều kiện chung của mọi phân nhóm. */
const laDkTenNhom = (x) => Boolean(x) && /^tieuDe\.\d{4}$/.test(chu(x.nguon));

/**
 * Món bị trừ là MỘT VẬT có tên riêng: câu trích mở đầu ngay bằng tên vật ("(e) Bàn quay thuộc nhóm 86.08", "trục cam (nhóm 84.83)"), khác với TÍNH
 * CHẤT gắn vào máy ("Dụng cụ cầm tay", "quy trình công nghệ tia lade"). Vật thì chỉ trừ khi chính món khách khai mang tên đó: "Máy cắt cỏ có lưỡi
 * cắt quay" không phải lưỡi cắt, "Tủ lạnh dùng bộ phận nén" không phải bộ phận nén.
 */
function laTruVat(x) {
  if (!laTruCuaChuGiai(x) || x.op !== 'TEN_LOAI') return false;
  const dau = `${gon(chu(x.trich).replace(/^\((?:[a-z]|ij|\d{1,2})\)\s*/, ''))} `;
  return [x.value].flat().map(gon).some((v) => v && !RE_LA_MAY_CO_DAU.test(`${v} `) && dau.startsWith(`${v} `));
}

const _caNhom = new WeakMap();
/**
 * Bỏ các mục mà MỌI phân nhóm của nhóm cùng mang: chúng nói hàng có thuộc nhóm 4 số không, không tách được phân nhóm nào với phân nhóm nào. Bên đọc
 * để PHÂN BIỆT hoặc trình bày phân nhóm dùng hàm này; phần loại trừ của cả nhóm đã có ở `loaiTru`.
 */
function boMucCaNhom(ds) {
  if (!Array.isArray(ds) || !ds.length) return [];
  if (_caNhom.has(ds)) return _caNhom.get(ds);
  const khoa = (x) => JSON.stringify([x.nguon, x.chieu || '', x.fact, x.op, x.value, x.trich]);
  const chung = (x) => laTruCuaChuGiai(x) || laDkTenNhom(x);
  const pn = new Set(ds.map((x) => x && x.hs6)); const cua = new Map();
  for (const x of ds) if (chung(x)) { const k = khoa(x); if (!cua.has(k)) cua.set(k, new Set()); cua.get(k).add(x.hs6); }
  const kq = pn.size < 2 ? ds : ds.filter((x) => !(chung(x) && cua.get(khoa(x)).size === pn.size));
  _caNhom.set(ds, kq);
  return kq;
}

module.exports = { laTruCuaChuGiai, laDkTenNhom, laTruVat, boMucCaNhom };
