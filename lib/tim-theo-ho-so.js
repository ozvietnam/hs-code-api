// Xếp lại kết quả /api/search theo hồ sơ chữ của từng nhóm (lib/tri-thuc/ho-so-chu.js: chữ luật, từ điển, nửa kho thông báo phân loại). Tất định, 0 LLM.
//
// Vì sao: bộ tìm trong biểu thuế bỏ dấu rồi so từng mẩu chữ với MỘT dòng, nên "bạt che" ra cá hồi, "bép" ra khăn nhà bếp; dòng "Loại khác" thì không có
// chữ nào để khớp. Hồ sơ chữ gom mọi chữ của cả nhóm và giữ dấu. Đo trên 2.152 thông báo chưa từng nạp: xem PR của tệp này.
const { taxData } = require('./data');
const { duongDanNguyenVan } = require('./hs-breadcrumb');
const { LOW_CONFIDENCE_THRESHOLD } = require('./search-low-confidence');

const DIEM_TOI_THIEU = 15; // dưới mức này nhóm đứng đầu gần như luôn sai ("đẹp quá" 9, "hàng tốt giá rẻ" 10)
// Điểm cộng cho nhóm đứng đầu hồ sơ, theo độ gần: câu ngắn quen thuộc (hồ sơ 25 đến 40 điểm) thì bộ tìm cũ và từ điển tên thương mại vẫn dẫn, câu dài thì
// hồ sơ dẫn. Điểm khớp trọn tên của bộ tìm cũ nằm trong khoảng 150 đến 700.
const cong = (diem) => Math.min(700, 8 * diem);
const SO_NHOM = 8;
const SO_DONG = 3; // số dòng 8 số đưa thêm cho mỗi nhóm chưa có trong kết quả
const RE_CO_DAU = /[\u0300-\u036fđ]/iu;
const tach = (s) => String(s || '').normalize('NFC').toLowerCase().match(/[\p{L}\d]+/gu) || [];

let theoNhom = null;
/** Các dòng 8 số của một nhóm, dòng có nhiều chữ của câu hỏi trên đường dẫn đứng trước. */
function dongHopNhat(nhom, tu, csOnly) {
  if (!theoNhom) { theoNhom = new Map(); for (const hs of Object.keys(taxData)) { const k = hs.slice(0, 4); if (!theoNhom.has(k)) theoNhom.set(k, []); theoNhom.get(k).push(hs); } }
  return (theoNhom.get(nhom) || []).filter((hs) => !csOnly || taxData[hs].cs).map((hs) => {
    const chu = new Set(tach([...(duongDanNguyenVan(hs)?.vi || []).slice(1), taxData[hs].vn].join(' ')));
    return { hs, khop: tu.filter((w) => chu.has(w)).length };
  }).sort((a, b) => (b.khop - a.khop) || (a.hs < b.hs ? -1 : 1)).slice(0, SO_DONG);
}

/** Trả danh sách ứng viên đã xếp lại; câu không dấu, câu chữ Hán, câu trúng từ điển tên thương mại, hoặc hồ sơ không đủ gần thì trả nguyên danh sách cũ. */
function xepTheoHoSo(q, ungVien, { gioiHan = 10, csOnly = false } = {}) {
  if (ungVien.tradeTermMatches?.length) return ungVien; // từ điển tên thương mại đã duyệt tay: giữ nguyên, kể cả các mã nó loại
  if (!RE_CO_DAU.test(String(q).normalize('NFD')) || /\p{Script=Han}/u.test(q) || /^\s*\d{4}/.test(q)) return ungVien;
  const hoSo = require('./tri-thuc/ho-so-chu').hoSoChu();
  const gan = hoSo.chamNhom(q, 1)[0]?.diem || 0;
  if (gan < DIEM_TOI_THIEU) return ungVien;
  const heNhom = cong(gan);
  const nhom = hoSo.chamNhomTheoChuong(q, 40);
  const he = new Map(nhom.map((x) => [x.ma4, x.diem / nhom[0].diem]));
  const tu = [...new Set(tach(q))];
  const ra = ungVien.map((c) => ({ ...c, score: c.score + heNhom * ((c.aliasMatch || c.decision) ? 1 : he.get(c.hsCode.slice(0, 4)) || 0) }));
  const coRoi = new Set(ungVien.map((c) => c.hsCode.slice(0, 4)));
  for (const { ma4 } of nhom.slice(0, SO_NHOM)) {
    if (coRoi.has(ma4)) continue;
    for (const { hs, khop } of dongHopNhat(ma4, tu, csOnly)) {
      const d = taxData[hs];
      ra.push({ hsCode: hs, nameVi: d.vn || '', score: heNhom * he.get(ma4) + 10 * khop, source: 'ho-so-chu', policyByHs: d.cs || null, hasPolicyWarning: Boolean(d.cs) });
    }
  }
  const xep = ra.filter((c) => c.score >= LOW_CONFIDENCE_THRESHOLD || (he.get(c.hsCode.slice(0, 4)) || 0) >= 0.15) // mẩu chữ rời của bộ tìm cũ không theo lên cùng nhóm đúng
    .sort((a, b) => b.score - a.score);
  // Mảng của bộ tìm mang theo phần giải trình (parsedQuery, decisions…): giữ nguyên.
  return Object.assign(xep.slice(0, gioiHan), Object.fromEntries(Object.entries(ungVien).filter(([k]) => !/^\d+$/.test(k))));
}

module.exports = { xepTheoHoSo, DIEM_TOI_THIEU };
