// Bộ tìm của /api/search: bộ tìm trong biểu thuế (lib/search-utils.js) xếp lại theo hồ sơ chữ của từng nhóm (lib/tri-thuc/ho-so-chu.js: chữ luật, từ
// điển, nửa kho thông báo phân loại). Tất định, 0 LLM.
//
// Vì sao: bộ tìm trong biểu thuế bỏ dấu rồi so từng mẩu chữ với MỘT dòng, nên "bạt che" ra cá hồi, "bép" ra khăn nhà bếp; dòng "Loại khác" thì không có
// chữ nào để khớp. Hồ sơ chữ gom mọi chữ của cả nhóm và giữ dấu. Đo trên 2.152 thông báo chưa từng nạp: xem PR của tệp này.
const { taxData } = require('./data');
const { duongDanNguyenVan } = require('./hs-breadcrumb');
const { searchCandidates, DECISION_BOOST, NARROW_BOOST } = require('./search-utils');
const { LOW_CONFIDENCE_THRESHOLD } = require('./search-low-confidence');
const { isChapter98, userAskedForChapter98 } = require('./chapter98');
const { tenZhOf } = require('./bieu-thue-zh');

const DIEM_TOI_THIEU = 15; // dưới mức này nhóm đứng đầu hồ sơ gần như luôn sai ("đẹp quá" 9, "hàng tốt giá rẻ" 10)
const SO_NEN = 20; // xếp lại trên chừng này dòng của bộ tìm cũ dù bên gọi xin ít hơn, để limit không đổi thứ tự
const SO_NHOM = 8;
const SO_DONG = 3; // số dòng 8 số đưa thêm cho mỗi nhóm chưa có trong kết quả
const RE_CO_DAU = /[\u0300-\u036fđ]/iu;
const tach = (s) => String(s || '').normalize('NFC').toLowerCase().match(/[\p{L}\d]+/gu) || [];

/**
 * Điểm cộng cho nhóm đứng đầu hồ sơ, theo độ gần. Điểm khớp trọn tên của bộ tìm cũ nằm trong khoảng 150 đến 700. Câu tới ba từ mà bộ tìm cũ đã khớp
 * chắc ("bếp từ", "quạt điện") thì hồ sơ chỉ góp một phần: câu quá ngắn, một từ chung như "điện" đủ kéo sang nhóm khác.
 */
const diemCong = (gan, soTu, diemCu) => Math.min(700, 8 * gan) * (soTu <= 3 && diemCu >= 140 ? 0.3 : 1);

let theoNhom = null;
/** Các dòng 8 số của một nhóm, dòng có nhiều chữ của câu hỏi trên đường dẫn đứng trước. */
function dongHopNhat(nhom, tu, csOnly) {
  if (!theoNhom) { theoNhom = new Map(); for (const hs of Object.keys(taxData)) { const k = hs.slice(0, 4); if (!theoNhom.has(k)) theoNhom.set(k, []); theoNhom.get(k).push(hs); } }
  return (theoNhom.get(nhom) || []).filter((hs) => !csOnly || taxData[hs].cs).map((hs) => {
    const chu = new Set(tach([...(duongDanNguyenVan(hs)?.vi || []).slice(1), taxData[hs].vn].join(' ')));
    return { hs, khop: tu.filter((w) => chu.has(w)).length };
  }).sort((a, b) => (b.khop - a.khop) || (a.hs < b.hs ? -1 : 1)).slice(0, SO_DONG);
}

/**
 * Cùng dạng kết quả với `searchCandidates`. Trả đúng kết quả của bộ tìm cũ khi câu không dấu, có chữ Hán, là mã số, trúng từ điển tên thương mại đã
 * duyệt tay (kể cả các mã từ điển đó loại), hoặc hồ sơ không đủ gần.
 */
function timTheoHoSo(q, { gioiHan = 20, csOnly = false, facts = null, giuChuong98 = false } = {}) {
  const cu = searchCandidates(q, { topCandidates: gioiHan, csOnly, facts });
  if (cu.tradeTermMatches?.length || !RE_CO_DAU.test(String(q).normalize('NFD')) || /\p{Script=Han}/u.test(q) || /^\s*\d{4}/.test(q)) return cu;
  const hoSo = require('./tri-thuc/ho-so-chu').hoSoChu();
  const gan = hoSo.chamNhom(q, 1)[0]?.diem || 0;
  if (gan < DIEM_TOI_THIEU) return cu;

  const nen = gioiHan >= SO_NEN ? cu : searchCandidates(q, { topCandidates: SO_NEN, csOnly, facts });
  const diemCu = nen[0]?.score || 0;
  const tu = [...new Set(tach(q))];
  const cong = diemCong(gan, tu.length, diemCu);
  const nhom = hoSo.chamNhomTheoChuong(q, 40);
  const he = new Map(nhom.map((x) => [x.ma4, x.diem / nhom[0].diem]));
  const heCua = (c) => he.get(c.hsCode.slice(0, 4)) || 0;
  // Bộ tìm cũ không đủ chắc thì các dòng của nó là mẩu chữ rời: bỏ hẳn, chỉ giữ nhóm theo hồ sơ.
  const goc = diemCu < LOW_CONFIDENCE_THRESHOLD ? [] : nen;
  // Bảng quyết định chỉ cộng điểm cho nhóm mà bộ tìm cũ cho đứng đầu. Hồ sơ thấy nhóm đó xa món hàng thì bỏ phần cộng ấy.
  const thuongBang = (c) => {
    const d = heCua(c) < 0.15 && (nen.decisions || []).find((x) => c.hsCode.startsWith(x.heading));
    if (!d) return 0;
    return c.decision ? DECISION_BOOST : (d.narrowed || []).includes(c.hsCode) ? NARROW_BOOST : 0;
  };
  const ra = goc.map((c) => ({ ...c, score: c.score - thuongBang(c) + cong * (c.aliasMatch ? 1 : heCua(c)) }));
  const coRoi = new Set(goc.map((c) => c.hsCode.slice(0, 4)));
  for (const { ma4 } of nhom.slice(0, SO_NHOM)) {
    if (coRoi.has(ma4)) continue;
    for (const { hs, khop } of dongHopNhat(ma4, tu, csOnly)) {
      const d = taxData[hs];
      ra.push({ hsCode: hs, nameVi: d.vn || '', score: cong * he.get(ma4) + khop, source: 'ho-so-chu', nameZh: tenZhOf(hs) || null, policyByHs: d.cs || null, hasPolicyWarning: Boolean(d.cs) });
    }
  }
  // Mã Chương 98 để sau: /api/search lọc chúng SAU khi cắt theo limit, để đầu thì limit nhỏ chỉ còn mã Chương 98.
  const lui = giuChuong98 || userAskedForChapter98(q) ? () => 0 : (c) => (isChapter98(c.hsCode) ? 1 : 0);
  const xep = ra.filter((c) => c.score >= LOW_CONFIDENCE_THRESHOLD || heCua(c) >= 0.15)
    .sort((a, b) => (lui(a) - lui(b)) || (b.score - a.score)).slice(0, gioiHan);
  // Phần giải trình (parsedQuery, decisions…) gắn trên mảng của bộ tìm cũ. Bảng quyết định của nhóm không còn đứng đầu thì bỏ, kẻo hỏi khách sang nhóm khác.
  Object.assign(xep, Object.fromEntries(Object.entries(nen).filter(([k]) => !/^\d+$/.test(k))));
  if (xep.decisions && xep.decisions.some((d) => d.heading !== xep[0]?.hsCode.slice(0, 4))) {
    delete xep.decisions;
    for (const c of xep) delete c.decision;
  }
  return xep;
}

module.exports = { timTheoHoSo, DIEM_TOI_THIEU };
