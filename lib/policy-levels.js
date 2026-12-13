// lib/policy-levels.js — gắn MỨC cho từng dòng chính sách trong cột `cs` của biểu thuế.
//
// VÌ SAO (CEO 05/10/2026): ERP bật cờ "có chính sách" hễ cột `cs` có chữ. Dòng "Hàng hóa
// được nhập khẩu dưới hình thức mua bán, trao đổi của cư dân biên giới (42/2019/TT-BCT &
// 34/2025/TT-BCT)" được trích ở ~3.300 mã — nó chỉ là danh mục hàng cư dân biên giới được
// trao đổi, không ràng buộc nhập khẩu thương mại → cảnh báo giả, người dùng mất tin.
//
// 3 mức:
//   BLOCKING — phải làm thủ tục trước/khi thông quan (giấy phép, KTCN/hợp quy, kiểm dịch,
//              cấm nhập, mật mã…). Bật cờ đỏ.
//   NOTICE   — chỉ áp trong tình huống riêng (hàng ĐÃ QUA SỬ DỤNG, tạm nhập tái xuất…) hoặc
//              dòng chưa phân loại được. Hiện, không bật cờ đỏ.
//   INFO     — văn bản liên quan nhưng không ràng buộc nhập khẩu thương mại. Không bật cờ.
// Dòng không khớp luật nào → NOTICE (sai an toàn: vẫn hiện cho người xem).
// Module KHÔNG đổi dữ liệu nguồn — chỉ phân loại để bên dùng hiển thị đúng mức.

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

// Sổ tay oz-wiki-plhq (data/plhq-registry.json): đối chiếu hiệu lực văn bản được cột cs trích dẫn.
const { trichSoHieu, lookup: lookupVanBan, coBangMa, khoa: plhqKhoa } = require('./plhq-registry');

/**
 * Cột cs của biểu thuế trích dẫn văn bản theo thời điểm phát hành biểu — nhiều dòng dẫn văn bản
 * đã bị THAY THẾ từ 01/7/2026 (khung NĐ 37/2026 đổi toàn bộ danh mục KTCN). Dòng cs mà mọi văn
 * bản được dẫn đều hết hiệu lực toàn bộ theo sổ tay thì trả về ghi chú thay thế để hạ INFO —
 * không treo cờ đỏ theo luật chết khiến khách làm hồ sơ thừa. Ca thật 05/11/2026 (#1143):
 * 90049050 "(01/2021/TT-BLĐTBXH)" — bị 16/2026/TT-BNV thay, bảng mới không còn kính bảo hộ;
 * 90278990 "(29/2025/TT-BKHCN-PL1)" — đã gộp vào 36/2026/TT-BKHCN.
 * HET_HIEU_LUC_MOT_PHAN không hạ — dòng vẫn còn phần sống.
 */
/**
 * #2776 (CUS 07/12, 94052190): dòng cột cs dẫn căn cứ mà khung KTCN 2026 (lib/policy-regime, data/ktcn-regime-2026.json) ghi
 * ĐÃ ĐƯỢC THAY và đã tới ngày hiệu lực (vd 1182/QĐ-BCT PL1 "nhóm 2" → 33/2026/TT-BCT; 367/QĐ-BKHCN → 36/2026/TT-BKHCN) vẫn
 * mang BLOCKING, mâu thuẫn với policyBasisReview của chính phản hồi. Chỉ trả kết quả khi MỌI văn bản thay thế đều "phủ" mã:
 *   - mã nằm trong bảng của văn bản mới (`listings` của chính mã) ⇒ nghĩa vụ hiện hành đã có dòng riêng của văn bản mới; hoặc
 *   - mã KHÔNG nằm trong bảng mới VÀ bảng mới đã đối chiếu bản gốc (table.verified) ⇒ nghĩa vụ cũ thật sự không còn.
 * Bảng mới chưa nạp, hoặc chưa đối chiếu mà mã vắng mặt ⇒ null (giữ nguyên mức cũ — chiều an toàn: không làm mất nghĩa vụ).
 */
function canCuDaThay(text, listings = []) {
  try {
    const r = require('./policy-regime').policyBasisReview(text, { registry: null });
    if (!r || r.status !== 'OUTDATED_BASIS') return null;
    const thay = r.items.filter((i) => i.relation === 'REPLACED' || i.relation === 'LIKELY_REPLACED');
    if (!thay.length) return null;
    const boi = [...new Set(thay.flatMap((i) => (i.replacedBy || []).map((x) => x.code)).filter(Boolean))];
    const trongBangMoi = (c) => (listings || []).some((l) => l && l.active !== false && l.match?.level === 'HS8' && plhqKhoa(l.soHieu) === plhqKhoa(c));
    if (!boi.length || !boi.every((c) => trongBangMoi(c) || coBangMa(c, { daDoiChieu: true }))) return null;
    const tuNgay = thay.map((i) => i.effectiveFrom).filter(Boolean).sort().pop() || null;
    return { boi, tuNgay, ids: thay.map((i) => i.id) };
  } catch {
    return null;
  }
}
// L1 / chuẩn soát QT 05/12 (#2709): đổi mức chính sách khách thấy ⇒ sau cờ, mặc định TẮT (tắt = như main).
const batCanCuDaThay = () => /^(on|1|true|yes)$/i.test(String(process.env.HS_CAN_CU_DA_THAY || '').trim());
// L1 / chuẩn soát QT 05/12 (#2709, #2784): đổi mức chính sách khách thấy ⇒ sau cờ, mặc định TẮT (tắt = như main).
const batChinhSachInDucTien = () => /^(on|1|true|yes)$/i.test(String(process.env.HS_CHINH_SACH_IN_DUC_TIEN || '').trim());
const IN_DUC_TIEN_CS_RE = /(?:07\/2023|38\/2018)\/tt-nhnn|co\s+so\s+in,\s*duc\s+tien/;
const HANG_IN_DUC_TIEN_RE = /(?:in|đúc)\s*tiền|giấy\s*in\s*tiền|mực\s*in\s*tiền|phôi\s*(?:kim\s*loại\s*)?đúc\s*tiền|cơ\s*sở\s*in\s*,?\s*đúc\s*tiền|ngân\s*hàng\s*nhà\s*nước|\bnhnn\b/iu;
const suaCoSo = (s) => String(s || '').replace(/cơ\s+sỏ/giu, (m) => (m[0] === 'C' ? 'Cơ sở' : 'cơ sở'));
const ngayVN = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? String(iso).split('-').reverse().join('/') : String(iso || ''));

function thayTheToanBoVanBan(d) {
  if (!d) return [];
  if (Array.isArray(d.biThayTheBoi) && d.biThayTheBoi.length > 0) return d.biThayTheBoi;
  const baiBo = Array.isArray(d.biBaiBoBoi) ? d.biBaiBoBoi : [];
  if (!baiBo.length) return [];
  const quanHe = Array.isArray(d.quanHeNguoc?.bi_bai_bo_boi) ? d.quanHeNguoc.bi_bai_bo_boi : [];
  if (!quanHe.length) return baiBo;
  const danhSachToanBo = quanHe
    .filter((q) => q && (!q.pham_vi || /^toàn\s*bộ$/iu.test(String(q.pham_vi).trim())))
    .map((q) => q.tu || q.so_hieu)
    .filter(Boolean);
  if (!danhSachToanBo.length) return [];
  const choPhep = new Set(danhSachToanBo.map((x) => plhqKhoa(x)));
  return baiBo.filter((x) => choPhep.has(plhqKhoa(x)));
}

function csVanBanHetHieuLuc(text) {
  const cites = trichSoHieu(text);
  if (!cites.length) return null;
  const found = cites.map((c) => lookupVanBan(c.khoa)).filter(Boolean);
  if (!found.length) return null; // registry chưa biết văn bản này → giữ nguyên mức
  if (found.some((d) => d.tinhTrang !== 'HET_HIEU_LUC')) return null; // còn dẫn VB đang sống
  return found
    .map((d) => {
      const thay = thayTheToanBoVanBan(d)[0];
      return `${d.soHieu} đã hết hiệu lực${d.hetHieuLucTu ? ` từ ${d.hetHieuLucTu}` : ''}${thay ? `, thay bởi ${thay}` : ''}`;
    })
    .join('; ');
}

// Thứ tự quan trọng: luật đầu tiên khớp thắng.
const RULES = [
  {
    id: 'BORDER_RESIDENT_LIST',
    level: 'INFO',
    re: /cu dan bien gioi|02\/2018\/tt-bct|34\/2025\/tt-bct/,
    reasonVi: 'Danh mục hàng cư dân biên giới được mua bán, trao đổi — không áp cho nhập khẩu thương mại của doanh nghiệp.',
  },
  {
    id: 'CONTROL_REDUCED',
    level: 'INFO',
    // "phải/không phải KTNN" là dòng lưỡng nghĩa → không coi là miễn.
    test: (t) => /cat giam kiem tra|khong phai ktnn|khong phai kiem tra/.test(t) && !/phai\/khong phai/.test(t),
    reasonVi: 'Danh mục đã được cắt giảm / miễn kiểm tra chuyên ngành.',
  },
  {
    id: 'EXPORT_ONLY',
    level: 'INFO',
    // Dòng nói về XK mà không nhắc NK/nhập.
    test: (t) => /\bxk\b|xuat khau/.test(t) && !/\bnk\b|nhap khau|nhap\b/.test(t),
    reasonVi: 'Chỉ áp cho hàng xuất khẩu.',
  },
  {
    id: 'USED_GOODS_ONLY',
    level: 'NOTICE',
    re: /\bqsd\b|dqsd|da qua su dung|qua su dung/,
    reasonVi: 'Chỉ áp cho hàng ĐÃ QUA SỬ DỤNG (cấm nhập). Hàng mới 100% không thuộc diện này.',
  },
  {
    id: 'TEMP_IMPORT_REEXPORT',
    level: 'NOTICE',
    re: /tntx|tam nhap tai xuat|chuyen khau/,
    reasonVi: 'Chỉ áp khi kinh doanh tạm nhập tái xuất / chuyển khẩu.',
  },
  {
    id: 'SECONDARY_BORDER_GATE',
    level: 'NOTICE',
    re: /cua khau phu|loi mo bien gioi/,
    reasonVi: 'Chỉ áp khi mua bán qua cửa khẩu phụ, lối mở biên giới.',
  },
  {
    id: 'CUSTOMS_AT_BORDER_GATE',
    level: 'NOTICE',
    re: /thu tuc hq tai ck nhap|23\/2019\/qd-ttg/,
    reasonVi: 'Phải làm thủ tục hải quan tại cửa khẩu nhập (không chuyển cửa khẩu về nội địa).',
  },
  {
    id: 'TRADE_REMEDY_OR_QUOTA',
    level: 'NOTICE',
    re: /cbpg|chong ban pha gia|tu ve|chong lan tranh|han ngach/,
    reasonVi: 'Có thể phải nộp thuế phòng vệ thương mại / áp hạn ngạch — kiểm tra xuất xứ và nhà sản xuất.',
  },
  {
    id: 'REPORTING_REGIME',
    level: 'INFO',
    re: /che do bao cao|^\s*\(?42\/2019\/tt-bct\)?\s*$/,
    reasonVi: 'Quy định về chế độ báo cáo — không phải điều kiện nhập khẩu.',
  },
  // Biểu thuế 2026.04.05 (cột Chính sách mặt hàng, cập nhật 17/10/2026) — các dòng mới:
  {
    id: 'VAT_RESOURCE_LIST',
    level: 'INFO',
    // Phụ lục I/II NĐ 181/2025/NĐ-CP (quy định chi tiết Luật Thuế GTGT): tài nguyên, khoáng sản khai thác chưa/đã chế biến.
    re: /\btnks\b|181\/2025\/nd-cp/,
    reasonVi: 'Danh mục tài nguyên, khoáng sản theo Phụ lục NĐ 181/2025/NĐ-CP (thuế GTGT) — ảnh hưởng cách tính thuế GTGT, không phải thủ tục quản lý chuyên ngành.',
  },
  {
    id: 'EXPORT_MINERAL_LIST',
    level: 'INFO',
    // 04/2021/TT-BXD (xuất khẩu khoáng sản làm VLXD); 23/2021 + 45/2023/TT-BCT (chủng loại, tiêu chuẩn khoáng sản xuất khẩu).
    re: /khoang san lam vlxd|04\/2021\/tt-bxd|khoang san xk|45\/202[34]\/tt-bct|23\/2021\/tt-bct/,
    reasonVi: 'Danh mục / tiêu chuẩn khoáng sản xuất khẩu (Bộ Xây dựng, Bộ Công Thương) — áp cho hàng xuất khẩu.',
  },
  {
    id: 'CHEMICAL_BANNED',
    level: 'BLOCKING',
    re: /cam dtkd|cam dau tu kinh doanh/,
    reasonVi: 'Hóa chất thuộc danh mục cấm đầu tư kinh doanh theo Luật Đầu tư — thuộc diện cấm, kiểm tra kỹ trước khi nhận hàng.',
  },
  {
    id: 'CHEMICAL_DECLARATION',
    level: 'BLOCKING',
    re: /khai bao hc\b|khai bao hoa chat|ctt 1cqg|mot cua quoc gia/,
    reasonVi: 'Phải khai báo hóa chất nhập khẩu qua Cổng thông tin một cửa quốc gia trước khi thông quan.',
  },
  {
    id: 'CONTROL',
    level: 'BLOCKING',
    re: /giay phep|kiem tra|ktnn|kiem dich|hop quy|cong bo|chung nhan|nhom 2|cam nhap|cam nk|cam xk, nk|cam xk nk|mat ma|ktcn|an toan|thuc pham|phu gia|attp|thuoc|duoc|my pham|cites|nguy cap|quy hiem|tien chat|hoa chat|vat lieu no|phong xa|luong dung|xang dau|phe lieu|giong|xuat ban pham|linh vuc in|dang ky|quan ly chat luong|chi dinh|che pham|vac xin|kim cuong|^vang\b/,
    reasonVi: 'Thủ tục quản lý chuyên ngành — cần làm trước hoặc khi thông quan.',
  },
];

function splitPolicyText(raw) {
  if (!raw) return [];
  return String(raw)
    .split(/;\s*/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/** levelOfLine(text) → { level, rule, reasonVi } */
function levelOfLine(text) {
  const t = fold(text);
  for (const r of RULES) {
    if (r.test ? r.test(t) : r.re.test(t)) return { level: r.level, rule: r.id, reasonVi: r.reasonVi };
  }
  return { level: 'NOTICE', rule: 'UNCLASSIFIED', reasonVi: 'Chưa phân loại được mức — nhân viên cần đọc nguyên văn.' };
}

const RANK = { NONE: 0, INFO: 1, NOTICE: 2, BLOCKING: 3 };

// Bảng danh mục mã HS của oz-wiki-plhq (hsListings) — nguồn MẠNH hơn cột `cs` của biểu thuế: cột cs
// chưa dẫn văn bản 2026 nào (05/10/2026: 8536.69.99 có trong 36/2026/TT-BKHCN công bố hợp quy mà
// vẫn báo "không có chính sách"). Loại tác động → mức + cờ.
const LISTING_RULES = {
  CONG_BO_HOP_QUY: { level: 'BLOCKING', label: 'Phải công bố hợp quy', flag: 'requiresInspection' },
  KIEM_TRA_CHAT_LUONG: { level: 'BLOCKING', label: 'Phải kiểm tra chất lượng nhà nước', flag: 'requiresInspection' },
  KIEM_TRA_ATTP: { level: 'BLOCKING', label: 'Phải kiểm tra an toàn thực phẩm', flag: 'requiresInspection' },
  KIEM_DICH_DONG_VAT: { level: 'BLOCKING', label: 'Phải kiểm dịch động vật', flag: 'requiresQuarantine' },
  KIEM_DICH_THUC_VAT: { level: 'BLOCKING', label: 'Phải kiểm dịch thực vật', flag: 'requiresQuarantine' },
  GIAY_PHEP: { level: 'BLOCKING', label: 'Phải có giấy phép nhập khẩu', flag: 'requiresLicense' },
  DANG_KY_LUU_HANH: { level: 'BLOCKING', label: 'Phải có đăng ký lưu hành', flag: 'requiresLicense' },
  CAM_NHAP_KHAU: { level: 'BLOCKING', label: 'Cấm nhập khẩu', flag: null },
  PHONG_VE_THUONG_MAI: { level: 'NOTICE', label: 'Biện pháp phòng vệ thương mại', flag: null },
  CAT_GIAM_KIEM_TRA: { level: 'INFO', label: 'Đã cắt giảm kiểm tra chuyên ngành', flag: null },
  CAM_XUAT_KHAU: { level: 'INFO', label: 'Chỉ áp cho xuất khẩu', flag: null },
  KHAC: { level: 'INFO', label: 'Danh mục liên quan', flag: null },
};
const TAM_NGUNG_TNTX = /tạm\s+ngừng\s+(?:hoạt\s+động\s+)?kinh\s+doanh\s+tạm\s+nhập/iu;
const RISK_VI = { CAO: 'rủi ro cao', TRUNG_BINH: 'rủi ro trung bình', THAP: 'rủi ro thấp' };

/**
 * Dòng chính sách rút từ bảng danh mục (chỉ văn bản đang áp dụng). Cấm nhập chỉ cho hàng ĐÃ QUA SỬ
 * DỤNG → NOTICE. Bảng chưa xác minh vẫn bật (sai an toàn) nhưng ghi rõ để NV kiểm.
 */
/**
 * #2517 ca 3: danh mục THIẾT BỊ Y TẾ kèm mã HS (19/2024/TT-BYT, điều kiện dòng bảng ghi "Thiết bị y tế (danh mục mã HS
 * theo …)") gắn vào dòng biểu thuế CHUNG (vd 9405.42.90 "Loại khác" của đèn LED) — thủ tục chỉ áp khi hàng LÀ thiết bị
 * y tế như mô tả của dòng bảng ("Đèn … được thiết kế dùng trong y học"), không áp cho mọi bóng đèn LED dưới mã đó.
 * Dòng biểu + các nút tổ tiên đã mang nghĩa y tế (vd 30.05 băng gạc) ⇒ giữ nguyên. Mô tả hàng (khi bên gọi có) nói y tế
 * ⇒ giữ nguyên. Còn lại ⇒ hạ BLOCKING → NOTICE "Có thể … nếu hàng là thiết bị y tế: <mô tả bảng>".
 */
const Y_TE = /y\s*(?:học|tế)|phẫu\s*thuật|nha\s*khoa|chẩn\s*đoán|xét\s*nghiệm|bệnh\s*viện|bệnh\s*nhân|điều\s*trị|chữa\s*bệnh|phòng\s*mổ|\bmổ\b|x[\s-]*quang|hàn\s*răng|gắn\s*xương|sơ\s*cứu|hậu\s*môn\s*giả|giãn\s*tĩnh\s*mạch|người\s*tàn\s*tật|kính\s*áp\s*tròng|mắt\s*nhân\s*tạo/iu;
// Dòng biểu CHUNG = chính dòng 8 số là "Loại khác"/"Khác" (soát A3 #2709: dòng tên riêng như "Đèn cho phòng mổ", "Xi măng
// hàn răng" là hàng y tế đích danh — không bao giờ hạ, kể cả khi Y_TE chưa phủ từ đó).
const laDongChung = (hs) => {
  try {
    const ten = String(require('./hs-tree.js').nodeOf(String(hs || ''))?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：.]\s*$/, '').trim();
    return /^(?:loại\s+)?khác$/iu.test(ten);
  } catch { return false; }
};
function tenToTien(hs) {
  try {
    const T = require('./hs-tree.js');
    const s = []; let id = String(hs || '');
    for (let i = 0; id && i < 10; i += 1) { s.push(T.nodeOf(id)?.tenVi || ''); id = T.chaTang(id); }
    return s.join(' | ');
  } catch { return ''; }
}
// L1 / soát QT 05/12: đổi mức chính sách khách thấy ⇒ sau cờ HS_NHAN_THIET_BI_Y_TE (mặc định TẮT; tắt = như main).
const batNhanThietBiYTe = () => /^(on|1|true|yes)$/i.test(String(process.env.HS_NHAN_THIET_BI_Y_TE || '').trim());
// L1 / chuẩn soát QT 05/12 (#2709, #2794 mục 2): hạ mức dòng danh mục mô tả chuyên dụng hẹp trên dòng "Loại khác" ⇒ sau cờ mặc định TẮT (tắt = như main).
const batChinhSachMoTaHep = () => /^(on|1|true|yes)$/i.test(String(process.env.HS_CHINH_SACH_MO_TA_HEP || '').trim());
const KHOA_TT_BCA_125 = plhqKhoa('125/2026/TT-BCA');
const KHOA_ATTP_15 = plhqKhoa('15/2024/TT-BYT');
const KHOA_TBYT_19 = plhqKhoa('19/2024/TT-BYT');
const KHOA_HOP_QUY_33 = plhqKhoa('33/2026/TT-BCT');
const KHOA_DUOC_09 = plhqKhoa('09/2024/TT-BYT');
const KHOA_TT_BXD_41 = plhqKhoa('41/2026/TT-BXD');
const PCCC_RE = /báo\s*cháy|chữa\s*cháy|dập\s*lửa|chữa\s*lửa|\bpccc\b|phòng\s*cháy|cứu\s*nạn|cứu\s*hộ|vòi\s*rồng|bình\s*bọt|đầu\s*báo\s*khói|đầu\s*báo\s*nhiệt|chuông\s*báo\s*cháy|đèn\s*chỉ\s*dẫn\s*thoát\s*nạn|đèn\s*chiếu\s*sáng\s*sự\s*cố/iu;
// Ký hiệu phòng nổ chuẩn quốc tế (ATEX / IECEx / Ex d, Ex e, Ex ia, Ex m, Ex nA, Ex o, Ex p, Ex q, Ex t...) — không bắt nhầm model đuôi "-EX" (FX3U-EX), "Ex-Works" hay từ viết tắt "EXT"/"EXP"/"EXM".
const PHONG_NO_RE = /phòng\s*nổ|chống\s*(?:cháy\s*)?nổ|an\s*toàn\s*nổ|\b(?:atex|iecex)\b|(?<![-\p{L}\p{N}])ex(?:\s+(?:d|e|i[abc]?|m|n[aclr]?|o|p[xyz]?|q|t[abc]?)|(?:d|i[abc]|n[aclr]|p[xyz]|t[abc]))(?![-\p{L}\p{N}])/iu;
const THUC_PHAM_RE = /thực\s*phẩm|phụ\s*gia\s*thực\s*phẩm|đồ\s*ăn|\bbánh\b|\bkẹo\b|gia\s*vị|\bins\s*\d{3,4}[a-z]?\b|đồ\s*uống|nước\s*giải\s*khát/iu;
const DUOC_RE = /dược\s*(?:phẩm|chất)|nguyên\s*liệu\s*làm\s*thuốc|\bthuốc\b|bán\s*thành\s*phẩm\s*thuốc|làm\s*thuốc/iu;
const Y_TE_MO_RONG_RE = /lọc\s*thận|thẩm\s*phân|\btbyt\b/iu;
const CAP_THOAT_NUOC_BXD_RE = /cấp\s*nước|thoát\s*nước|công\s*trình\s*dẫn\s*nước/iu;
const CAP_THOAT_NUOC_HANG_RE = /cấp\s*(?:thoát\s*)?nước|thoát\s*nước|công\s*trình\s*dẫn\s*nước|dẫn\s*nước\s*(?:sạch|sinh\s*hoạt|đô\s*thị|cấp)|hạ\s*tầng\s*cấp\s*nước/iu;
const laMoTaCuThe = (s) => {
  const t = String(s || '').trim();
  return Boolean(t) && !/(?:^|[-–:\s])(?:loại\s+)?khác\s*[:.]?$/iu.test(t);
};
function ghepMoTa(tapMoTa, anThem = 0) {
  const ds = [...(tapMoTa || [])].filter(Boolean);
  if (!ds.length) return null;
  const tongThem = Math.max(0, ds.length - 3) + (anThem > 0 ? anThem : 0);
  if (tongThem <= 0) return ds.join('; ');
  return `${ds.slice(0, 3).join('; ')} (+${tongThem} mô tả/dòng khác trong bảng)`;
}
function trichTuKhoaMoTaHep(l) {
  const dsRaw = Array.isArray(l?.moTaMau) && l.moTaMau.length ? l.moTaMau : [l?.moTa];
  const out = new Set();
  for (const raw of dsRaw) {
    const s = String(raw || '').trim();
    if (!laMoTaCuThe(s)) continue;
    for (const seg of s.split(/\s*;\s*/)) {
      const p0 = seg.split('(')[0].replace(/^ins\s*\d{3,4}[a-z]?\s*:\s*/iu, '').trim();
      if (p0.length >= 4 && !/^(?:hỗn\s*hợp|sản\s*phẩm|loại|bột|dung\s*dịch)$/iu.test(p0)) {
        out.add(p0.slice(0, 60));
      }
      for (const m of seg.matchAll(/\(([A-Z0-9-]{2,10})\)/g)) out.add(m[1]);
      for (const m of seg.matchAll(/\b(INS\s*\d{3,4}[a-z]?)\b/gi)) out.add(m[1]);
    }
  }
  return [...out];
}
function khopTuKhoa(vanBan, kw) {
  const t = fold(vanBan);
  const k = fold(kw);
  if (!t || !k) return false;
  if (/^[a-z0-9-]{2,10}$/.test(k)) {
    const re = new RegExp(`(?<![a-z0-9])${k.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}(?![a-z0-9])`, 'i');
    return re.test(t);
  }
  return t.includes(k);
}
function moTaChuyenDungHep(l, hangText) {
  if (!batChinhSachMoTaHep()) return null;
  if (!l?.match || l.match.level !== 'HS8') return null;
  const ma = l.match.code || l.hs;
  if (!laDongChung(ma)) return null; // dòng có tên riêng ⇒ không bao giờ hạ
  const moTa = String(l.moTa || '').trim();
  if (!laMoTaCuThe(moTa)) return null;
  const toTien = tenToTien(ma);
  const hang = String(hangText || '');
  const khoaVb = plhqKhoa(l.soHieu);

  // Nhánh 1: PCCC/CNCH (125/2026/TT-BCA) — khớp mẫu PCCC thì tự kết thúc tại đây, tuyệt đối không rơi xuyên xuống nhánh khác.
  if (khoaVb === KHOA_TT_BCA_125 && PCCC_RE.test(moTa)) {
    if (!PCCC_RE.test(toTien) && !(hang && PCCC_RE.test(hang))) {
      return { nhom: 'pccc', nhanDieuKien: 'thuộc danh mục phương tiện PCCC/CNCH', moTa, ma };
    }
    return null;
  }

  // Nhánh 2: thiết bị phòng nổ — khớp mẫu phòng nổ thì tự kết thúc tại đây, tuyệt đối không rơi xuyên xuống nhánh khác.
  if (PHONG_NO_RE.test(moTa)) {
    if (!PHONG_NO_RE.test(toTien) && !(hang && PHONG_NO_RE.test(hang))) {
      return { nhom: 'phong_no', nhanDieuKien: 'là thiết bị phòng nổ', moTa, ma };
    }
    return null;
  }

  // Nhánh 2b (#2957 Mục 5): 41/2026/TT-BXD ống/phụ tùng cấp thoát nước & công trình dẫn nước trên dòng chung "Loại khác" — tự kết thúc tại đây.
  if (khoaVb === KHOA_TT_BXD_41 && CAP_THOAT_NUOC_BXD_RE.test(moTa)) {
    if (!CAP_THOAT_NUOC_HANG_RE.test(toTien) && !(hang && CAP_THOAT_NUOC_HANG_RE.test(hang))) {
      return {
        nhom: 'cap_thoat_nuoc_bxd',
        nhanDieuKien: 'là ống/phụ tùng dùng cho hệ thống cấp thoát nước hoặc công trình dẫn nước (41/2026/TT-BXD)',
        moTa,
        ma,
      };
    }
    return null;
  }

  // Nhánh 3 (#2914 Mục 5): chỉ khoanh đúng danh mục ví dụ hẹp (soDong tường minh 1..3 trên dòng chung "Loại khác")
  // thuộc 3 nhóm: ATTP 15/2024/TT-BYT, TBYT 19/2024/TT-BYT, hoặc hợp quy 33/2026/TT-BCT đơn chất (soDong === 1) trên Chương 38.
  if (!Number.isFinite(l.soDong) || l.soDong < 1 || l.soDong > 3) return null;
  const tuKhoaMau = trichTuKhoaMoTaHep(l);
  if (hang && tuKhoaMau.some((kw) => khopTuKhoa(hang, kw))) return null;

  if (khoaVb === KHOA_ATTP_15 && l.loaiTacDong === 'KIEM_TRA_ATTP') {
    if (!THUC_PHAM_RE.test(toTien) && !(hang && THUC_PHAM_RE.test(hang))) {
      return { nhom: 'attp_vi_du_hep', nhanDieuKien: 'là thực phẩm/phụ gia thực phẩm thuộc danh mục ví dụ (cần đối chiếu tên hàng)', moTa, ma, canDoiChieuTenHang: true };
    }
    return null;
  }
  if (khoaVb === KHOA_TBYT_19 && l.loaiTacDong === 'DANG_KY_LUU_HANH') {
    const laYTe = Y_TE.test(toTien) || Y_TE_MO_RONG_RE.test(toTien);
    const hangYTe = hang && (Y_TE.test(hang) || Y_TE_MO_RONG_RE.test(hang));
    if (!laYTe && !hangYTe) {
      return { nhom: 'tbyt_vi_du_hep', nhanDieuKien: 'là thiết bị y tế/lọc thận thuộc danh mục ví dụ (cần đối chiếu tên hàng)', moTa, ma, canDoiChieuTenHang: true };
    }
    return null;
  }
  if (
    khoaVb === KHOA_HOP_QUY_33
    && l.loaiTacDong === 'CONG_BO_HOP_QUY'
    && l.soDong === 1
    && String(ma).startsWith('38')
    && tuKhoaMau.length > 0
    && !tuKhoaMau.some((kw) => khopTuKhoa(toTien, kw))
  ) {
    return { nhom: 'danh_muc_vi_du_hep', nhanDieuKien: 'trùng đúng mặt hàng trong danh mục ví dụ (cần đối chiếu tên hàng)', moTa, ma, canDoiChieuTenHang: true };
  }
  return null;
}
function chiApNeuLaThietBiYTe(l, hangText) {
  if (!batNhanThietBiYTe()) return false;
  if (!/^\s*thiết\s+bị\s+y\s+tế(?![\p{L}])/iu.test(String(l?.dieuKien || ''))) return false;
  if (!l?.match || l.match.level !== 'HS8') return false;
  const ma = l.match.code || l.hs;
  if (!laDongChung(ma)) return false; // dòng có tên riêng ⇒ không phải dòng chung, giữ nguyên
  if (Y_TE.test(tenToTien(ma))) return false; // dòng/nhóm biểu đã là hàng y tế
  if (hangText && Y_TE.test(String(hangText))) return false; // bên gọi nói rõ hàng y tế
  return true;
}

/** listingLines(listings, { hangText }) — hangText = tên hàng + công dụng bên gọi gửi (tuỳ chọn). */
function listingLines(listings, { hangText = '' } = {}) {
  const out = [];
  const seen = new Set();
  const all = Array.isArray(listings) ? listings : [];
  // Cùng văn bản + cùng loại thủ tục đã khớp đúng 8 số → bỏ dòng khớp theo nhóm (trùng ý).
  const exact = new Set(all.filter((l) => l && l.active !== false && l.match?.level === 'HS8').map((l) => `${l.soHieu}|${l.loaiTacDong}`));
  // Khi bật HS_CHINH_SACH_MO_TA_HEP: gom đủ mọi mô tả cụ thể theo đúng key khử trùng để không cắt cụt khi 1 văn bản có nhiều dòng trên cùng mã HS8.
  const moTaTheoKey = new Map();
  const batMoTaHep = batChinhSachMoTaHep();
  if (batMoTaHep) {
    for (const l of all) {
      if (!l || l.active === false) continue;
      if (l.match?.level && l.match.level !== 'HS8' && exact.has(`${l.soHieu}|${l.loaiTacDong}`)) continue;
      const rule = LISTING_RULES[l.loaiTacDong];
      if (!rule) continue;
      const cond = String(l.dieuKien || '');
      const laCam = l.loaiTacDong === 'CAM_NHAP_KHAU';
      const tamNgungTntx = (laCam && TAM_NGUNG_TNTX.test(`${l.ten || ''} ${cond}`))
        || (l.loaiTacDong === 'KHAC' && TAM_NGUNG_TNTX.test(cond));
      const camChiQsd = laCam && !tamNgungTntx && /qua s[uử] d[uụ]ng|QSD/i.test(cond);
      const camCoDieuKien = laCam && !camChiQsd && !tamNgungTntx && /^\s*chỉ\s+(?:áp\s+dụng|cấm)\s/iu.test(cond);
      const hanNgach = l.loaiTacDong === 'GIAY_PHEP' && /^\s*hạn\s+ngạch\s+thuế\s+quan/iu.test(cond);
      const yTeCoDieuKien = rule.level === 'BLOCKING' && chiApNeuLaThietBiYTe(l, hangText);
      const moTaHep = rule.level === 'BLOCKING' && !yTeCoDieuKien ? moTaChuyenDungHep(l, hangText) : null;
      const loaiNhan = camCoDieuKien ? cond : hanNgach ? 'hn' : yTeCoDieuKien ? 'yte' : moTaHep ? `mh:${moTaHep.nhom}` : '';
      const key = `${l.soHieu}|${l.loaiTacDong}|${l.mucRuiRo || ''}|${l.match?.level === 'HS8' ? 8 : 'p'}|${loaiNhan}`;
      const maHs8 = l.match?.level === 'HS8' ? (l.match.code || l.hs) : null;
      const danhSachMau = moTaHep?.moTa
        ? [moTaHep.moTa]
        : (maHs8 && laDongChung(maHs8)
          ? (Array.isArray(l.moTaMau) && l.moTaMau.length ? l.moTaMau : [l.moTa])
            .map((m) => String(m || '').trim())
            .filter(laMoTaCuThe)
          : []);
      const biCat = !moTaHep?.moTa && maHs8 && laDongChung(maHs8)
        && Array.isArray(l.moTaMau) && l.moTaMau.length >= 3 && (l.soDong || 1) > l.moTaMau.length
        ? (l.soDong - l.moTaMau.length)
        : 0;
      if (danhSachMau.length || biCat > 0) {
        if (!moTaTheoKey.has(key)) moTaTheoKey.set(key, { moTas: new Set(), anThem: 0 });
        const bucket = moTaTheoKey.get(key);
        for (const mt of danhSachMau) bucket.moTas.add(mt);
        bucket.anThem += biCat;
      }
    }
  }
  for (const l of all) {
    if (!l || l.active === false) continue;
    if (l.match?.level && l.match.level !== 'HS8' && exact.has(`${l.soHieu}|${l.loaiTacDong}`)) continue;
    const rule = LISTING_RULES[l.loaiTacDong];
    if (!rule) continue;
    let level = rule.level;
    const cond = String(l.dieuKien || '');
    const laCam = l.loaiTacDong === 'CAM_NHAP_KHAU';
    // Văn bản chỉ TẠM NGỪNG kinh doanh tạm nhập – tái xuất – chuyển khẩu (vd 18/2024/TT-BCT: phế liệu) KHÔNG cấm nhập
    // khẩu để dùng trong nước → không được hiện "Cấm nhập khẩu", dù bảng nguồn ghi CAM_NHAP_KHAU.
    // Nguồn sửa bảng sang loại KHAC (oz-wiki-plhq#751) vẫn giữ nhãn này; với KHAC chỉ tin điều
    // kiện của chính dòng, không suy từ tên văn bản (một văn bản có thể có nhiều phụ lục khác nhau).
    const tamNgungTntx = (laCam && TAM_NGUNG_TNTX.test(`${l.ten || ''} ${cond}`))
      || (l.loaiTacDong === 'KHAC' && TAM_NGUNG_TNTX.test(cond));
    // Cấm nhập chỉ cho hàng ĐÃ QUA SỬ DỤNG → NOTICE + nhãn nói rõ phạm vi (tránh khách đọc thành lệnh cấm hàng mới).
    const camChiQsd = laCam && !tamNgungTntx && /qua s[uử] d[uụ]ng|QSD/i.test(cond);
    // Lệnh cấm chỉ cho một loại trong mã ("Chỉ áp dụng đối với kim cương thô xung đột") → Lưu ý kèm điều kiện, không chặn cả mã.
    const camCoDieuKien = laCam && !camChiQsd && !tamNgungTntx && /^\s*chỉ\s+(?:áp\s+dụng|cấm)\s/iu.test(cond);
    // Hạn ngạch thuế quan: ngoài hạn ngạch vẫn nhập được (thuế khác) → không phải "phải có giấy phép".
    const hanNgach = l.loaiTacDong === 'GIAY_PHEP' && /^\s*hạn\s+ngạch\s+thuế\s+quan/iu.test(cond);
    const yTeCoDieuKien = level === 'BLOCKING' && chiApNeuLaThietBiYTe(l, hangText);
    const moTaHep = level === 'BLOCKING' && !yTeCoDieuKien ? moTaChuyenDungHep(l, hangText) : null;
    if (tamNgungTntx) level = 'INFO';
    else if (camChiQsd || camCoDieuKien || hanNgach || yTeCoDieuKien || moTaHep) level = 'NOTICE';
    // Khớp theo NHÓM 4/6 số (bảng ghi tiền tố) → chưa chắc mã 8 số này thuộc diện (vd cả nhóm gỗ 4408
    // bị gắn giấy phép, thực tế chỉ vài loài) → Lưu ý, không bật cờ đỏ. Chỉ khớp đúng 8 số mới Bắt buộc.
    const prefixOnly = l.match?.level && l.match.level !== 'HS8';
    if (level === 'BLOCKING' && prefixOnly) level = 'NOTICE';
    const loaiNhan = camCoDieuKien ? cond : hanNgach ? 'hn' : yTeCoDieuKien ? 'yte' : moTaHep ? `mh:${moTaHep.nhom}` : '';
    const key = `${l.soHieu}|${l.loaiTacDong}|${l.mucRuiRo || ''}|${l.match?.level === 'HS8' ? 8 : 'p'}|${loaiNhan}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = camChiQsd ? `${rule.label} hàng đã qua sử dụng`
      : tamNgungTntx ? 'Tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu'
        : camCoDieuKien ? `Cấm nhập khẩu có điều kiện (${cond.trim().slice(0, 120)})`
          : hanNgach ? 'Thuộc diện hạn ngạch thuế quan nhập khẩu'
            : yTeCoDieuKien ? `${rule.label} nếu hàng là thiết bị y tế (${String(l.moTa || '').trim().slice(0, 100)})`
              : moTaHep ? `${rule.label} nếu hàng ${moTaHep.nhanDieuKien} (${moTaHep.moTa.slice(0, 100)})`
                : rule.label;
    const parts = [(prefixOnly && (rule.level === 'BLOCKING' || tamNgungTntx)) || yTeCoDieuKien || moTaHep ? `Có thể: ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label, l.mucRuiRo ? `(${RISK_VI[l.mucRuiRo] || l.mucRuiRo})` : null, `— ${l.soHieu}`].filter(Boolean);
    const maHs8 = l.match?.level === 'HS8' ? (l.match.code || l.hs) : null;
    const bucketMoTa = batMoTaHep ? moTaTheoKey.get(key) : null;
    const dieuKienMoTa = batMoTaHep
      ? (ghepMoTa(bucketMoTa?.moTas, bucketMoTa?.anThem) || moTaHep?.moTa || (maHs8 && laDongChung(maHs8) && laMoTaCuThe(l.moTa) ? String(l.moTa).trim() : null))
      : null;
    out.push({
      text: parts.join(' '),
      level,
      rule: `LISTING_${l.loaiTacDong}`,
      soHieu: l.soHieu,
      loaiTacDong: l.loaiTacDong,
      ...(dieuKienMoTa ? { dieuKienMoTa } : {}),
      ...(moTaHep?.canDoiChieuTenHang ? { canDoiChieuTenHang: true } : {}),
      reasonVi: [
        prefixOnly
          ? `Bảng danh mục ${l.soHieu} ghi theo nhóm ${l.match.code} (${l.match.level}) — mã này CÓ THỂ thuộc diện, NV đối chiếu mô tả "${String(l.moTa || '').slice(0, 80)}".`
          : `Mã nằm trong bảng danh mục ${l.soHieu} (khớp đúng 8 số)${l.phuLuc ? `, ${l.phuLuc}` : ''}.`,
        cond ? `Điều kiện: ${cond}.` : null,
        yTeCoDieuKien ? `Dòng biểu thuế ${l.match.code} là dòng chung, không riêng hàng y tế — chỉ áp khi hàng là thiết bị y tế như mô tả bảng; hàng thông thường (vd đèn chiếu sáng dân dụng) không thuộc diện. NV đối chiếu công dụng.` : null,
        moTaHep ? `Dòng biểu thuế ${moTaHep.ma} là dòng chung "Loại khác" — bảng danh mục ${l.soHieu} chỉ áp dụng khi hàng có mô tả "${moTaHep.moTa}". Hàng công nghiệp/thương mại thông thường không thuộc diện; NV đối chiếu mô tả thực tế.` : null,
        l.table && l.table.verified === false ? 'Bảng trích chưa xác minh với bản gốc — NV kiểm lại.' : null,
      ].filter(Boolean).join(' '),
      source: 'oz-wiki-plhq',
      flag: level === 'BLOCKING' ? rule.flag : null,
    });
  }
  return out;
}

const CO_QUAN_VI = {
  BYT: 'Bộ Y tế', BCT: 'Bộ Công Thương', BKHCN: 'Bộ KH&CN', BXD: 'Bộ Xây dựng', BNV: 'Bộ Nội vụ',
  BNNMT: 'Bộ NN&MT', BNNPTNT: 'Bộ NN&PTNT', BCA: 'Bộ Công an', BQP: 'Bộ Quốc phòng', BTTTT: 'Bộ TT&TT', BGTVT: 'Bộ GTVT',
};

/**
 * Dòng chính sách khớp THEO TÊN (lib/policy-name-match.js) — văn bản không có bảng mã HS nên không
 * khẳng định được mã này thuộc diện; mức NOTICE (thang có sẵn, không thêm bậc) + reviewByName để ERP
 * hiện "chuyên viên kiểm" thay vì cờ đỏ hay "Chưa thấy chính sách riêng".
 */
function nameLines(nameMatches) {
  const out = [];
  for (const m of Array.isArray(nameMatches) ? nameMatches : []) {
    if (!m || !m.soHieu) continue;
    const rule = LISTING_RULES[m.loaiTacDong];
    const thuTuc = rule && rule.level === 'BLOCKING' ? ` (${rule.label.toLowerCase()})` : '';
    out.push({
      text: `Có thể thuộc quản lý ${CO_QUAN_VI[m.coQuan] || m.coQuan || 'chuyên ngành'} theo ${m.soHieu}${thuTuc} — ${m.canCu} — chuyên viên kiểm`,
      level: 'NOTICE',
      rule: `NAME_${m.loaiTacDong || 'KHAC'}`,
      reasonVi: [
        `Khớp theo tên gọi (không có bảng mã HS để đối chiếu): ${m.nguon || m.soHieu}${m.ten ? ` — "${String(m.ten).slice(0, 120)}"` : ''}.`,
        m.ghiChu || null,
      ].filter(Boolean).join(' '),
      source: 'name',
      reviewByName: true,
    });
  }
  return out;
}

/**
 * classifyPolicy(rawCs, warnings, listings, nameMatches, opts) → { policyLines:[{text, level, rule, reasonVi}], policyLevel, hasActionablePolicy, reviewByName }
 * listings = hsListings (bảng danh mục oz-wiki-plhq) — đứng TRƯỚC các dòng cột cs.
 * nameMatches = matchPolicyByName (cờ theo tên) — đứng SAU bảng danh mục, trước cột cs.
 * opts.kdtv = khối soát bảng từ lib/kdtv-010124.js (#494): cột cs dẫn TT 01/2024/TT-BNNPTNT
 * cho diện kiểm dịch theo cả nhóm 4 số, nhưng bảng của chính văn bản đó liệt kê TỪNG DÒNG
 * và không có nhóm của mã này → hạ dòng cs + dòng listing kiểm dịch xuống INFO kèm lý do,
 * không để cờ KDTV sai chiều bật mức BLOCKING.
 * Cờ trong warnings (giấy phép/KTCN/kiểm dịch/lưỡng dụng) luôn nâng lên BLOCKING — chúng là
 * kết luận đã soát (policy-rules.js), mạnh hơn khớp chữ.
 * hasActionablePolicy = BLOCKING HOẶC có cờ theo tên (CEO 08/10: hàng dò theo tên cũng phải được gắn cờ
 * để NV kiểm) — bên dùng phân biệt hai trường hợp bằng reviewByName / policyLevel.
 */
function classifyPolicy(rawCs, warnings, listings = [], nameMatches = [], opts = {}) {
  const kd = opts.kdtv && opts.kdtv.thuocDien === false ? opts.kdtv : null;
  const tenKdtv = (loai) => (loai === 'KIEM_DICH_DONG_VAT' ? 'kiểm dịch động vật' : 'kiểm dịch thực vật');
  const byName = nameLines(nameMatches);
  const hangText = opts.hangText || '';
  const moTaHepTheoSoHieu = new Map();
  const viDuHepCanDoiChieu = new Set();
  if (batChinhSachMoTaHep() && Array.isArray(listings)) {
    const conBlocking = new Set();
    for (const l of listings) {
      if (!l || l.active === false) continue;
      const rule = LISTING_RULES[l.loaiTacDong];
      const k = plhqKhoa(l.soHieu);
      if (l.loaiTacDong === 'KHAC' && k === KHOA_DUOC_09 && l.match?.level === 'HS8') {
        const ma = l.match.code || l.hs;
        if (laDongChung(ma) && Number.isFinite(l.soDong) && l.soDong >= 1 && l.soDong <= 3 && laMoTaCuThe(l.moTa)) {
          const toTien = tenToTien(ma);
          const hang = String(hangText || '');
          const tuKhoa = trichTuKhoaMoTaHep(l);
          const trungHang = hang && (DUOC_RE.test(hang) || tuKhoa.some((kw) => khopTuKhoa(hang, kw)));
          if (!DUOC_RE.test(toTien) && !trungHang) {
            if (!moTaHepTheoSoHieu.has(k)) moTaHepTheoSoHieu.set(k, new Set());
            moTaHepTheoSoHieu.get(k).add(String(l.moTa).trim());
            viDuHepCanDoiChieu.add(k);
          }
        }
        continue;
      }
      if (!rule || rule.level !== 'BLOCKING') continue;
      const mh = moTaChuyenDungHep(l, hangText);
      if (mh) {
        if (!moTaHepTheoSoHieu.has(k)) moTaHepTheoSoHieu.set(k, new Set());
        moTaHepTheoSoHieu.get(k).add(mh.moTa);
        if (mh.canDoiChieuTenHang) viDuHepCanDoiChieu.add(k);
      } else {
        conBlocking.add(k);
      }
    }
    for (const k of conBlocking) {
      moTaHepTheoSoHieu.delete(k);
      viDuHepCanDoiChieu.delete(k);
    }
  }
  const policyLines = [
    ...listingLines(listings, { hangText }).map(({ flag, ...line }) => {
      if (kd && line.soHieu === kd.canCu.soHieu && String(line.loaiTacDong || '').startsWith('KIEM_DICH')) {
        return {
          ...line,
          level: 'INFO',
          rule: 'LISTING_KDTV_SOAT_BANG',
          text: `Không thuộc diện ${tenKdtv(line.loaiTacDong)} — ${line.soHieu} liệt kê từng dòng, không có nhóm ${String(kd.maHs || '').slice(0, 6)}`,
          reasonVi: kd.lyDoVi,
        };
      }
      return line;
    }),
    ...byName,
    // Cột cs có dòng lặp nguyên văn (vd 33049920 "Mỹ phẩm XK, NK…" 2 lần) → giữ một.
    ...[...new Set(splitPolicyText(rawCs).map((t) => t.replace(/\*+$/, '').trim()))].map((text) => {
      const base = { text, ...levelOfLine(text) };
      if (kd && /kiem dich/.test(fold(text)) && /01\/2024\/tt-bnnptnt/.test(fold(text))) {
        return { ...base, level: 'INFO', rule: 'KDTV_SOAT_BANG', reasonVi: kd.lyDoVi };
      }
      // #1143: dòng cs dẫn toàn văn bản đã chết theo sổ tay → hạ INFO, kèm ghi chú thay thế.
      if (base.level === 'BLOCKING') {
        const ghiHet = csVanBanHetHieuLuc(text);
        if (ghiHet) {
          return {
            ...base,
            level: 'INFO',
            rule: 'CS_VB_HET_HIEU_LUC',
            text: `${text} — ⚠ ${ghiHet} (theo sổ tay oz-wiki)`,
            reasonVi: `Văn bản được cột cs của biểu thuế trích dẫn đã hết hiệu lực: ${ghiHet}. Đối chiếu văn bản thay thế (và bảng danh mục mới của bộ đó) trước khi làm hồ sơ chuyên ngành.`,
          };
        }
      }
      if (base.level === 'BLOCKING' && batCanCuDaThay()) {
        const thay = canCuDaThay(text, listings);
        if (thay) {
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_CAN_CU_DA_THAY',
            text: `Căn cứ cũ${thay.tuNgay ? `, đã được thay từ ${ngayVN(thay.tuNgay)}` : ''} bởi ${thay.boi.join(', ')}: ${text}`,
            reasonVi: `Cột cs của biểu thuế còn dẫn căn cứ đã được thay bằng ${thay.boi.join(', ')}. Nghĩa vụ hiện hành lấy theo bảng danh mục của văn bản mới (dòng riêng nếu mã có trong bảng); dòng này chỉ để tham chiếu.`,
            canCuDaThay: thay,
          };
        }
      }
      if (base.level === 'BLOCKING' && batChinhSachMoTaHep() && moTaHepTheoSoHieu.size > 0) {
        const cites = trichSoHieu(text);
        if (cites.length > 0 && cites.every((c) => moTaHepTheoSoHieu.has(c.khoa))) {
          const tapMoTa = new Set();
          for (const c of cites) {
            for (const mt of (moTaHepTheoSoHieu.get(c.khoa) || [])) tapMoTa.add(mt);
          }
          const dieuKienMoTa = ghepMoTa(tapMoTa);
          const canDoiChieu = cites.some((c) => viDuHepCanDoiChieu.has(c.khoa));
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_THEO_MO_TA_HEP',
            dieuKienMoTa,
            ...(canDoiChieu ? { canDoiChieuTenHang: true } : {}),
            text: `${text} — ${canDoiChieu ? 'cần đối chiếu tên hàng; ' : ''}chỉ áp dụng khi hàng có mô tả: ${dieuKienMoTa}`,
            reasonVi: `Bảng danh mục trên dòng biểu thuế chung "Loại khác" này chỉ áp dụng cho mô tả chuyên dụng hẹp ("${dieuKienMoTa}"). Hàng công nghiệp/thương mại thông thường không thuộc diện; NV đối chiếu bản chất hàng thực tế.`,
          };
        }
      }
      if (base.level === 'BLOCKING' && batChinhSachInDucTien() && IN_DUC_TIEN_CS_RE.test(fold(text))) {
        const textSach = suaCoSo(text);
        if (opts.hangText && HANG_IN_DUC_TIEN_RE.test(String(opts.hangText))) {
          return { ...base, text: textSach };
        }
        return {
          ...base,
          level: 'INFO',
          rule: 'CS_CO_SO_IN_DUC_TIEN',
          text: `${textSach} — chỉ áp dụng khi là hàng hóa phục vụ in, đúc tiền do cơ sở in, đúc tiền nhập khẩu theo chỉ định của NHNN`,
          reasonVi: 'Thông tư 07/2023/TT-NHNN (sửa đổi TT 38/2018/TT-NHNN, Điều 4) chỉ áp dụng cho hàng hóa chuyên dùng phục vụ hoạt động in, đúc tiền (giấy in tiền polymer, mực in tiền, phôi kim loại đúc tiền, máy móc thiết bị in, đúc tiền) do cơ sở in, đúc tiền nhập khẩu theo văn bản chỉ định của Ngân hàng Nhà nước. Hàng hóa thương mại thông thường không thuộc diện phải xin giấy phép NHNN.',
        };
      }
      return base;
    }),
  ];
  let level = policyLines.reduce((acc, l) => (RANK[l.level] > RANK[acc] ? l.level : acc), 'NONE');
  // Cờ trong warnings CHỈ nâng mức khi đến từ bảng danh mục (listingDerived). Cờ do AI bóc chưa soát
  // không tự tạo BLOCKING (tax-mapper gỡ cờ không căn cứ).
  const w = warnings || {};
  if (w.listingDerived && (w.requiresLicense || w.requiresInspection || w.requiresQuarantine || w.dualUseControl)) level = 'BLOCKING';
  const reviewByName = byName.length > 0;
  return { policyLines, policyLevel: level, hasActionablePolicy: level === 'BLOCKING' || reviewByName, reviewByName };
}

module.exports = { classifyPolicy, levelOfLine, splitPolicyText, listingLines, nameLines, thayTheToanBoVanBan, RULES, LISTING_RULES };
