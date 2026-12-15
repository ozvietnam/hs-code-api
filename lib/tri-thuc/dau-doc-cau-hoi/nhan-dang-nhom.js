// lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js — Câu NHẬN DẠNG NHÓM của bộ ghép chuỗi (khế ước S9, quy tắc G10; ADR-0021).
//
// Vì sao có: ở bậc nhóm 4 số, mọi câu của cửa S8 là câu LOẠI TRỪ TỪNG CẶP. Đo chính thức 14/12/2026 (1.815 ca, khách trả lời hoàn
// hảo): nhóm đúng nằm trong 5 nhóm đọc đầu ở 1.238 ca nhưng hỏi hết câu chỉ 29 ca thu về một nhóm; 295 ca nhóm đúng đứng thứ 6
// tới 40 mất hẳn vì không có câu nào cho khách nói "không cái nào trong số này". Thiếu MỘT câu hỏi thẳng: hàng là gì.
//
// Đầu đọc dựng đúng một câu chọn một cho CỬA SỔ đang xét:
//   - mỗi nhóm của cửa sổ là một lựa chọn; nhãn là NGUYÊN VĂN chữ của nhóm trong biểu thuế (Quy tắc 1: phân loại theo nội dung
//     của nhóm). Đầu đọc không tự viết nội dung pháp lý và không nhắc số nhóm trong chữ gửi khách;
//   - lựa chọn cuối "Không mô tả nào ở trên đúng" giữ các nhóm CHỜ XÉT (phần còn lại của thứ tự đọc). Hết nhóm chờ xét thì lựa
//     chọn này giữ rỗng: khách chọn nó nghĩa là hàng nằm ngoài mọi ứng viên máy tìm được.
// Câu này KHÔNG đi qua bộ mặc định của cửa S8 (cửa không biết thứ tự đọc); bộ ghép chuỗi gọi thẳng khi tuỳ chọn `nhanDangNhom` bật.
// Thuần tất định, 0 lượt LLM, không ghi.
'use strict';

const { chu } = require('../ghim-toa-do');

const NGUON = 'NHAN_DANG_NHOM';
const KHONG_MO_TA_NAO = 'KHONG_MO_TA_NAO';
const CHU_CAU = 'Mô tả nào dưới đây đúng với hàng của anh/chị?';
const NHAN_KHONG_MO_TA_NAO = 'Không mô tả nào ở trên đúng';
const TIEN_TO_KHOA = 'nhanDangNhom:';

const mang = (x) => (Array.isArray(x) ? x : []);
const laNhom = (m) => typeof m === 'string' && m.length === 4 && [...m].every((ch) => ch >= '0' && ch <= '9');

/** Khoá của câu nhận dạng cho một cửa sổ: ghi rõ các nhóm của cửa sổ theo thứ tự đọc. */
const khoaNhanDang = (cuaSo) => `${TIEN_TO_KHOA}${mang(cuaSo).join('|')}`;
/** Khoá này có phải khoá của một câu nhận dạng nhóm không. Không dùng biểu thức chính quy: khoá đi kèm dữ kiện của khách. */
function laKhoaNhanDang(khoa) {
  const s = String(khoa == null ? '' : khoa);
  if (!s.startsWith(TIEN_TO_KHOA) || s.length > TIEN_TO_KHOA.length + 5 * 64) return false;
  const ds = s.slice(TIEN_TO_KHOA.length).split('|');
  return ds.length >= 1 && ds.every(laNhom);
}
const giaTriNhom = (h4) => `NHOM_${h4}`;
/** Nhóm mà một giá trị trả lời chỉ tới ("NHOM_8516" → "8516"); null khi giá trị không phải một lựa chọn nhóm. */
function nhomCuaGiaTri(giaTri) {
  const s = String(giaTri == null ? '' : giaTri);
  return s.startsWith('NHOM_') && laNhom(s.slice(5)) ? s.slice(5) : null;
}
/** Chữ của nhóm trong biểu thuế; chuỗi rỗng khi không có. */
function chuNhom(h4) {
  try { const t = chu(`bieu:${h4}`); return typeof t === 'string' ? t.trim() : ''; } catch { return ''; }
}

/**
 * Dựng câu nhận dạng cho một cửa sổ.
 *   cuaSo      : các nhóm 4 số đang xét, theo thứ tự đọc
 *   conLai     : các nhóm chờ xét (phần còn lại của thứ tự đọc), theo thứ tự đọc
 *   choMotNhom : true thì vẫn dựng câu hỏi xác nhận ngay cả khi tổng cộng chỉ có 1 nhóm (Việc C #3116)
 * Trả { cau: [câu] | [], biLoc: [{ khoa, nguon, lyDo }] }. Không dựng câu khi cửa sổ có nhóm không có chữ trong biểu thuế, hoặc
 * khi cả cửa sổ lẫn phần chờ xét cộng lại chỉ có một nhóm (trừ khi choMotNhom bật).
 */
function dauDocNhanDangNhom({ cuaSo = [], conLai = [], choMotNhom = false } = {}) {
  const cs = [...new Set(mang(cuaSo).map(String).filter(laNhom))];
  const cl = [...new Set(mang(conLai).map(String).filter(laNhom))].filter((m) => !cs.includes(m));
  const khoa = khoaNhanDang(cs);
  if (!cs.length || (!choMotNhom && cs.length + cl.length < 2)) return { cau: [], biLoc: [{ khoa, nguon: NGUON, lyDo: 'KHONG_DU_LUA_CHON' }] };
  const coChu = cs.map((m) => ({ m, t: chuNhom(m) }));
  if (coChu.some((x) => !x.t)) return { cau: [], biLoc: [{ khoa, nguon: NGUON, lyDo: 'KHONG_CO_CHU_NHOM' }] };
  return {
    cau: [{
      khoa,
      nguon: NGUON,
      doTin: 'LUAT_SUY',
      loaiCau: 'DU_KIEN',
      noiDung: CHU_CAU,
      ungVienPhanBiet: [...cs, ...cl].sort(),
      luaChon: [
        ...coChu.map((x) => ({ value: giaTriNhom(x.m), labelVi: x.t, giu: [x.m] })),
        { value: KHONG_MO_TA_NAO, labelVi: NHAN_KHONG_MO_TA_NAO, giu: [...cl] },
      ],
      canCuCau: coChu.map((x) => ({ idCau: `bieu:${x.m}`, nguon: `bieu:${x.m}`, trich: x.t })),
      vaiTroNguoiTraLoi: 'KHACH_MUA',
      hinhThucThuThap: 'CHON_1_CHAM',
    }],
    biLoc: [],
  };
}

module.exports = { NGUON, KHONG_MO_TA_NAO, CHU_CAU, NHAN_KHONG_MO_TA_NAO, khoaNhanDang, laKhoaNhanDang, giaTriNhom, nhomCuaGiaTri, chuNhom, dauDocNhanDangNhom };
