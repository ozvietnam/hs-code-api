/**
 * Mã mà TÊN trong Biểu nói cả mã là hàng đã qua sử dụng (quần áo cũ, lốp cũ, bao đay cũ). Đọc từ tên dòng, tên phân nhóm, tên nhóm; không liệt kê mã HS.
 *
 * VÌ SAO (#3229): lệnh cấm "chỉ hàng đã qua sử dụng" để ở mức Lưu ý là đúng với mã có cả hàng mới. Với mã chỉ gồm hàng cũ thì lệnh ấy áp cho cả mã, mà ERP lại hiện xanh. Lốp cũ, bao đay cũ
 * thì không có dòng nào.
 *
 * Mức, chỉ ở cửa cho người đọc:
 * - Cấm (chặn): bảng danh mục cấm hàng đã qua sử dụng và ghi mã này (lib/policy-levels.js, listingLines); hoặc hàng là phụ tùng của mô tô, xe đạp, 48/2026/TT-BCT cấm dù bảng không ghi mã.
 * - Có thể (chuyên viên kiểm): không bảng nào ghi. Theo Điều 5 khoản 2 292/2026/NĐ-CP, hàng cấm phải có mã trong danh mục của Bộ, nên chưa đủ căn cứ để nói cấm.
 */
const { HANG_CU: H } = require('./legal-basis');
const { evaluateStatusAt } = require('./plhq-registry');

/** Vế nói hàng đã qua sử dụng, không kèm lựa chọn khác: "đã qua sử dụng hoặc mới", "đã qua sử dụng hoặc đắp lại" thì mã còn loại hàng khác. */
const VE_HANG_CU = /(?<!hoặc )đã qua sử dụng(?! hoặc)/iu;
const XE_CAM_48 = /(?<!\p{L})xe (?:mô ?tô|gắn máy|đạp)(?!\p{L})/iu;

/** `cay`: tên từ dòng lên tới nhóm, chương, phần (thongTinCayBieu(hs).treeVi). Trả tên mà MỌI vế đều nói hàng cũ, không có thì null: tên chương 63 chỉ có một vế nói hàng cũ nên không tính. */
const tenHangCu = (cay) => cay.find((ten) => ten.split(';').every((ve) => VE_HANG_CU.test(ve))) || null;

/** Mã hàng cũ mà chưa bảng nào cấm, cùng dạng với matchPolicyByName để đi chung một đường in. */
function matchHangCu({ hs, cay, listings }) {
  const ten = tenHangCu(cay); if (!ten || listings.some((l) => l?.active !== false && l.loaiTacDong === 'CAM_NHAP_KHAU')) return [];
  const chung = { source: 'name', matchedIn: 'tariffNameVi', ruleId: 'hang-cu', loaiTacDong: 'CAM_NHAP_KHAU', nguon: `Biểu thuế, mã ${hs}`, ten, ghiChu: H.ngoaiLe };
  const muc = XE_CAM_48.test(cay.join('; ')) && evaluateStatusAt(H.phuTungXe.soHieu)?.active ? H.phuTungXe : H.chuaCoMa;
  return [{ ...chung, level: muc === H.phuTungXe ? 'BLOCKING' : 'REVIEW', soHieu: muc.soHieu, coQuan: muc.coQuan, cauVi: muc.cau, canCu: muc.canCu, lyDo: H.lyDo, trich: muc.dieuKhoan.map((d) => `${d.viTri} ${d.vanBan}: "${d.trich}"`).join(' ') }];
}

const CAM_CA_MA = `${H.lyDo}, nên lệnh cấm áp cho cả mã. ${H.ngoaiLe}`;

module.exports = { tenHangCu, matchHangCu, CAM_CA_MA };
