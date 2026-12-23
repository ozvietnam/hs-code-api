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
const { VAN_BAN_IN_DUC_TIEN_NHNN, trichDanHieuLucChinhSach } = require('./legal-basis');
const { normalizeCondition } = require('./policy-procedures');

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
 * #2776 & #3084: dòng cột cs dẫn căn cứ mà khung KTCN 2026 (lib/policy-regime, data/ktcn-regime-2026.json)
 * hoặc sổ đăng ký cộng đồng (oz-wiki-plhq) ghi đã hết hiệu lực / OUTDATED_BASIS thì không bao giờ
 * được giữ mức BLOCKING — mặc định hạ NOTICE và nêu rõ "cần đối chiếu văn bản thay thế" kèm số hiệu
 * văn bản thay thế nếu có. Nghĩa vụ hiện hành đọc từ bảng danh mục của văn bản mới.
 */
function canCuDaThay(text) {
  try {
    const r = require('./policy-regime').policyBasisReview(text);
    if (!r || r.status !== 'OUTDATED_BASIS') return null;
    const thay = r.items.filter((i) => ['REPLACED', 'LIKELY_REPLACED', 'EXPIRED', 'SUSPENDED'].includes(i.relation));
    if (!thay.length) return null;
    const boi = [...new Set(thay.flatMap((i) => (i.replacedBy || []).map((x) => x.code)).filter(Boolean))];
    const tuNgay = thay.map((i) => i.effectiveFrom).filter(Boolean).sort().pop() || null;
    return { boi, tuNgay, ids: thay.map((i) => i.id) };
  } catch {
    return null;
  }
}
// L1 / #2709 & #3084: 4 công tắc không gọi LLM (doiQuyetDinhLLM: false) mặc định BẬT, giữ nút quay lui off/0/false/no.
const batCanCuDaThay = () => !/^(off|0|false|no)$/i.test(String(process.env.HS_CAN_CU_DA_THAY || '').trim());
const batChinhSachInDucTien = () => !/^(off|0|false|no)$/i.test(String(process.env.HS_CHINH_SACH_IN_DUC_TIEN || '').trim());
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
  if (found.some((d) => d.tinhTrang !== 'HET_HIEU_LUC' && d.tinhTrang !== 'TAM_NGUNG_HIEU_LUC')) return null; // còn dẫn VB đang sống
  return found
    .map((d) => {
      const thay = thayTheToanBoVanBan(d)[0];
      const tt = d.tinhTrang === 'TAM_NGUNG_HIEU_LUC' ? 'đang tạm ngưng hiệu lực' : 'đã hết hiệu lực';
      return `${d.soHieu} ${tt}${d.hetHieuLucTu ? ` từ ${d.hetHieuLucTu}` : ''}${thay ? `, thay bởi ${thay}` : ''}`;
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
  const parts = String(raw)
    .split(/;\s*/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out = [];
  for (const p of parts) {
    // Một số dòng CITES bị đặt dấu ";" giữa hai vế cùng câu trước "(17/2023/TT-BNNPTNT)" → nối lại thành một dòng trọn vẹn.
    if (out.length > 0 && /^thực\s+vật\s+thuộc\s+các\s+phụ\s+lục/iu.test(p) && !/[()]/.test(out[out.length - 1])) {
      out[out.length - 1] = `${out[out.length - 1]}; ${p}`;
    } else {
      out.push(p);
    }
  }
  return out;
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

const BO_PHU_DINH_CU_RE = /(?<![\p{L}\p{N}])(?:chưa\s+qua\s+sử\s+dụng|không\s+(?:phải\s+)?(?:hàng\s+)?(?:đã\s+qua\s+sử\s+dụng|cũ))(?![\p{L}\p{N}])/giu;
const CHI_HANG_CU_RE = /(?<![\p{L}\p{N}])(?:đã\s+qua\s+sử\s+dụng|qua\s+sử\s+dụng|hàng\s+cũ|qsd|dqsd)(?![\p{L}\p{N}])/iu;
const CO_HANG_MOI_RE = /(?<![\p{L}\p{N}])(?:hàng\s+mới|mới\s+100|chưa\s+qua\s+sử\s+dụng|brand[\s-]*new)(?![\p{L}\p{N}])/iu;
const HANG_CU_TEXT_RE = /(?<![\p{L}\p{N}])(?:đã\s+qua\s+sử\s+dụng|qua\s+sử\s+dụng|(?:hàng|xe|máy|thiết\s+bị)\s+cũ|qsd|dqsd|second[\s-]*hand|pre[\s-]*owned|used\s+(?:goods|vehicles?|cars?|trucks?|machin(?:e|es|ery)|equipment))(?![\p{L}\p{N}])/iu;
const COND_CU_EXACT_RE = /^(?:used|old|second[\s-]*hand|pre[\s-]*owned|refurbished|renewed|cu|da\s+qua\s+su\s+dung|qua\s+su\s+dung|qsd|dqsd|hang\s+cu)$/;
const COND_MOI_EXACT_RE = /^(?:new|brand[\s-]*new|unused|moi|moi\s*100|chua\s+qua\s+su\s+dung|hang\s+moi)$/;
const DONG_TAM_NGUNG_TNTX_RE = /(?:tạm\s+ngừng|cấm)\s*(?:hoạt\s+động\s*)?(?:kd\s*|kinh\s+doanh\s*)?(?:tntx|tạm\s+nhập\s*[,–-]?\s*tái\s+xuất)/iu;
const MUC_DICH_TNTX_RE = /(?<![\p{L}\p{N}])(?:tntx|tạm\s+nhập\s*[,–-]?\s*tái\s+xuất|chuyển\s+khẩu)(?![\p{L}\p{N}])/iu;
const UU_TIEN_THU_TUC_CHINH = new Set([
  'LISTING_KIEM_TRA_CHAT_LUONG',
  'LISTING_CONG_BO_HOP_QUY',
  'LISTING_KIEM_TRA_ATTP',
  'LISTING_GIAY_PHEP',
  'LISTING_DANG_KY_LUU_HANH',
  'LISTING_KIEM_DICH_DONG_VAT',
  'LISTING_KIEM_DICH_THUC_VAT',
]);
const LISTING_CHI_HANG_CU = new WeakMap();

function laChuoiChiHangCu(s) {
  const raw = String(s || '').trim();
  if (!raw) return false;
  const sach = raw.replace(BO_PHU_DINH_CU_RE, ' ');
  return CHI_HANG_CU_RE.test(sach) && !CO_HANG_MOI_RE.test(raw);
}

function tinhTrangHangTuText(hangText) {
  const raw = String(hangText || '').trim();
  if (!raw) return 'KHONG_RO';
  const sach = raw.replace(BO_PHU_DINH_CU_RE, ' ');
  const laCu = HANG_CU_TEXT_RE.test(sach);
  const laMoi = CO_HANG_MOI_RE.test(raw);
  if (laCu && !laMoi) return 'CU';
  if (laMoi && !laCu) return 'MOI';
  return laCu ? 'CU' : 'KHONG_RO';
}

function tinhTrangTuThamSo(condition, hangText) {
  const rawCond = String(condition || '').trim();
  if (rawCond) {
    const chuan = normalizeCondition(rawCond);
    if (chuan === 'used') return 'CU';
    if (chuan === 'new') return 'MOI';
    const c = fold(rawCond).replace(/[_-]+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (COND_CU_EXACT_RE.test(c) || tinhTrangHangTuText(rawCond) === 'CU') return 'CU';
    if (COND_MOI_EXACT_RE.test(c) || tinhTrangHangTuText(rawCond) === 'MOI') return 'MOI';
  }
  return tinhTrangHangTuText(hangText);
}

function laDongChiHangCu(line) {
  if (!line) return false;
  if (LISTING_CHI_HANG_CU.get(line)) return true;
  if (line.rule === 'USED_GOODS_ONLY') return true;
  if (laChuoiChiHangCu(line.text)) return true;
  const mDk = /Điều\s+kiện:\s*([^.]+)/iu.exec(String(line.reasonVi || ''));
  if (mDk && laChuoiChiHangCu(mDk[1])) return true;
  return false;
}

function laDongTamNgungTntx(line) {
  if (!line) return false;
  if (line.rule === 'TEMP_IMPORT_REEXPORT') return true;
  return DONG_TAM_NGUNG_TNTX_RE.test(String(line.text || ''))
    || DONG_TAM_NGUNG_TNTX_RE.test(String(line.reasonVi || ''));
}

function sapXepPolicyLinesTheoTinhTrang(lines, hangText = '', { condition = null, importPurpose = null } = {}) {
  if (!Array.isArray(lines) || lines.length < 2) return lines;
  const tinhTrang = tinhTrangTuThamSo(condition, hangText);
  const laNhapTntx = MUC_DICH_TNTX_RE.test(String(importPurpose || ''))
    || MUC_DICH_TNTX_RE.test(String(hangText || ''));
  const bacCua = (chiHangCu, chiTntx) => {
    if (laNhapTntx) {
      if (tinhTrang === 'CU') return chiHangCu ? 0 : (chiTntx ? 0 : 1);
      return chiHangCu ? 1 : 0;
    }
    if (chiTntx) return 2;
    if (tinhTrang === 'CU') return chiHangCu ? 0 : 1;
    return chiHangCu ? 1 : 0;
  };
  const out = [...lines];
  for (const lv of ['BLOCKING', 'NOTICE', 'INFO']) {
    const idxList = [];
    for (let i = 0; i < out.length; i += 1) {
      if (out[i]?.level === lv) idxList.push(i);
    }
    if (idxList.length < 2) continue;
    const items = idxList.map((idx, pos) => {
      const line = out[idx];
      const chiHangCu = laDongChiHangCu(line);
      const chiTntx = laDongTamNgungTntx(line);
      return { line, pos, chiHangCu, chiTntx, bac: bacCua(chiHangCu, chiTntx) };
    });
    const soBac = new Set(items.map((x) => x.bac)).size;
    if (soBac < 2) continue;
    items.sort((a, b) => {
      if (a.bac !== b.bac) return a.bac - b.bac;
      if (a.bac === 0 && tinhTrang !== 'CU') {
        const pa = !a.chiHangCu && !a.chiTntx && UU_TIEN_THU_TUC_CHINH.has(a.line?.rule) ? 0 : 1;
        const pb = !b.chiHangCu && !b.chiTntx && UU_TIEN_THU_TUC_CHINH.has(b.line?.rule) ? 0 : 1;
        if (pa !== pb) return pa - pb;
      }
      return a.pos - b.pos;
    });
    for (let j = 0; j < idxList.length; j += 1) {
      out[idxList[j]] = items[j].line;
    }
  }
  return out;
}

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
/** Chương của mã mang đúng tên "Dược phẩm" trong cây biểu thuế: hàng đã được phân loại là dược phẩm, tên hàng không hạ được dòng của bảng dược. */
function thuocChuongDuocPham(hs) {
  try {
    const T = require('./hs-tree.js');
    return /^\s*dược\s*phẩm\s*$/iu.test(T.nodeOf(String(hs || '').slice(0, 2))?.tenVi || '');
  } catch { return false; }
}
// L1 / #2517, #2794 & #3084: 2 công tắc nhận diện/hạ mô tả hẹp mặc định BẬT (tắt quay lui bằng off/0/false/no).
const batNhanThietBiYTe = () => !/^(off|0|false|no)$/i.test(String(process.env.HS_NHAN_THIET_BI_Y_TE || '').trim());
const batChinhSachMoTaHep = () => !/^(off|0|false|no)$/i.test(String(process.env.HS_CHINH_SACH_MO_TA_HEP || '').trim());
const KHOA_TT_BCA_125 = plhqKhoa('125/2026/TT-BCA');
const KHOA_ATTP_15 = plhqKhoa('15/2024/TT-BYT');
const KHOA_TBYT_19 = plhqKhoa('19/2024/TT-BYT');
const KHOA_HOP_QUY_33 = plhqKhoa('33/2026/TT-BCT');
const KHOA_DUOC_09 = plhqKhoa('09/2024/TT-BYT');
const KHOA_TT_BXD_41 = plhqKhoa('41/2026/TT-BXD');
const KHOA_MAT_MA_211 = plhqKhoa('211/2025/NĐ-CP');
const KHOA_CITES_17 = plhqKhoa('17/2023/TT-BNNPTNT');
const PCCC_RE = /báo\s*cháy|chữa\s*cháy|dập\s*lửa|chữa\s*lửa|\bpccc\b|phòng\s*cháy|cứu\s*nạn|cứu\s*hộ|vòi\s*rồng|bình\s*bọt|đầu\s*báo\s*khói|đầu\s*báo\s*nhiệt|chuông\s*báo\s*cháy|đèn\s*chỉ\s*dẫn\s*thoát\s*nạn|đèn\s*chiếu\s*sáng\s*sự\s*cố/iu;
// Ký hiệu phòng nổ chuẩn quốc tế (ATEX / IECEx / Ex d, Ex e, Ex ia, Ex m, Ex nA, Ex o, Ex p, Ex q, Ex t...) — không bắt nhầm model đuôi "-EX" (FX3U-EX), "Ex-Works" hay từ viết tắt "EXT"/"EXP"/"EXM".
const PHONG_NO_RE = /phòng\s*nổ|chống\s*(?:cháy\s*)?nổ|an\s*toàn\s*nổ|\b(?:atex|iecex)\b|(?<![-\p{L}\p{N}])ex(?:\s+(?:d|e|i[abc]?|m|n[aclr]?|o|p[xyz]?|q|t[abc]?)|(?:d|i[abc]|n[aclr]|p[xyz]|t[abc]))(?![-\p{L}\p{N}])/iu;
const THUC_PHAM_RE = /thực\s*phẩm|phụ\s*gia\s*thực\s*phẩm|đồ\s*ăn|\bbánh\b|\bkẹo\b|gia\s*vị|\bins\s*\d{3,4}[a-z]?\b|đồ\s*uống|nước\s*giải\s*khát/iu;
const THUC_PHAM_TIEP_XUC_RE = /thực\s*phẩm|phụ\s*gia\s*thực\s*phẩm|tiếp\s*xúc\s*(?:trực\s*tiếp\s*)?(?:với\s*)?thực\s*phẩm|đựng\s*thực\s*phẩm|chứa\s*thực\s*phẩm|bao\s*(?:gói|bì)\s*thực\s*phẩm|hộp\s*cơm|\bins\s*\d{3,4}[a-z]?\b/iu;
const DUOC_RE = /dược\s*(?:phẩm|chất)|nguyên\s*liệu\s*làm\s*thuốc|\bthuốc\b|bán\s*thành\s*phẩm\s*thuốc|làm\s*thuốc|alkaloid|ephedrin/iu;
const DUOC_LIEU_RE = /dược\s*(?:liệu|phẩm)|làm\s*thuốc|\bthuốc\b|vị\s*thuốc|đông\s*y|y\s*học\s*cổ\s*truyền|trần\s*bì|địa\s*long|thủy\s*điệt|miết\s*giáp|cá\s*ngựa|cóc\s*khô/iu;
const Y_TE_MO_RONG_RE = /lọc\s*thận|thẩm\s*phân|\btbyt\b/iu;
const CAP_THOAT_NUOC_BXD_RE = /cấp\s*nước|thoát\s*nước|công\s*trình\s*dẫn\s*nước/iu;
const CAP_THOAT_NUOC_HANG_RE = /cấp\s*(?:thoát\s*)?nước|thoát\s*nước|công\s*trình\s*dẫn\s*nước|dẫn\s*nước\s*(?:sạch|sinh\s*hoạt|đô\s*thị|cấp)|hạ\s*tầng\s*cấp\s*nước/iu;
const MAT_MA_HANG_RE = /mật\s*mã|mã\s*h[oó]a|giải\s*mã|ký\s*số|\b(?:ipsec|ssl|tls)\s*vpn\b|bảo\s*mật\s*luồng/iu;
const ATTT_MANG_RE = /an\s*toàn\s*thông\s*tin|tường\s*lửa|\bfirewall\b|\bwaf\b|network\s*access\s*control|\bnac\b|kiểm\s*soát\s*truy\s*cập\s*mạng|lỗ\s*hổng/iu;
// ── Đọc điều kiện từ DỮ LIỆU của bảng và đọc CÔNG DỤNG từ tên hàng (#3229) ────────────────────────────────────────────────────────
// Nguyên tắc: tên hàng im lặng thì giữ mức chặn và ghi "chưa kiểm"; chỉ hạ khi dòng bảng hoặc chữ trong tên hàng cho căn cứ, và ghi căn cứ ra.
// Bảng theo CÔNG DỤNG: dòng bảng tự ghi "hàng đa mục đích chỉ áp luật dược khi làm thuốc/nguyên liệu làm thuốc, mục đích khác áp pháp luật liên quan".
const DK_DA_MUC_DICH_RE = /hàng\s+đa\s+mục\s+đích\s+chỉ\s+áp[^;.]*?\skhi\s+([^,;.()]+)/iu;
const DK_LOAI_TRU_TA_DUOC_RE = /không\s+áp(?:\s+dụng)?\s+với\s+tá\s+dược[^;.(]*/iu;
// Bảng tự ghi là bảng đối chiếu mã, không đặt giấy phép (17/2023/TT-BNNPTNT: "tự Thông tư không đặt thêm giấy phép mới").
const DK_KHONG_DAT_GIAY_PHEP_RE = /không\s+đặt\s+thêm\s+giấy\s+phép/iu;
// Bảng suy ra từ bảng khác: "mã suy ra từ Danh mục 11 của 09/2024/TT-BYT".
const DK_SUY_RA_TU_RE = /mã\s+suy\s+ra\s+từ\s+(?:Danh\s+mục|Phụ\s+lục)\s+(\d+)\s+của\s+(\S+)/iu;
// Thuốc phải kiểm soát đặc biệt (Luật Dược): dòng cột chính sách nêu các loại này thì không bao giờ hạ theo tên hàng hay theo mô tả hẹp.
const KIEM_SOAT_DAC_BIET_RE = /gây\s+nghiện|hướng\s+thần|tiền\s+chất|(?<![\p{L}])độc(?![\p{L}])|phóng\s+xạ|(?<![\p{L}])cấm(?![\p{L}])/iu;
// Động vật sống (Chương 1): hàng là chính con vật, chỉ còn thiếu tên loài, nên dòng CITES giữ mức chặn như bản đang chạy và ghi rõ là chưa kiểm.
const CHUONG_DONG_VAT_SONG = '01';
// Bảng liệt kê từ ngần này loại sản phẩm trở lên cho một mã thì coi là bảng rộng: im lặng không hạ.
const NGUONG_BANG_RONG = 15;
// Vốn từ về CÔNG DỤNG và CẤP CHẤT LƯỢNG (không phải tên sản phẩm). Thiếu từ ở đây thì dòng chỉ giữ mức chặn.
const DAU_HIEU_LAM_THUOC_RE = /(?<![\p{L}\p{N}])(?:thuốc|thuoc|dược|duoc|y\s+tế|pharma\w*|medicin\w*|medical|drug|api|gmp|ph\.?\s?eur)(?![\p{L}\p{N}])|[药藥]/iu;
const CAP_DUOC_DIEN_RE = /(?<![\p{L}\p{N}])(?:USP|BP|EP|JP|CP|ChP|DĐVN|DDVN)(?![\p{L}])/u;
const TA_DUOC_RE = /(?<![\p{L}])(?:tá\s+dược|ta\s+duoc|excipients?|vỏ\s+nang|vo\s+nang)(?![\p{L}])|[辅輔]料/giu;
// Đọc trên tên đã bỏ dấu. "kỹ thuật" đứng sau "tiêu chuẩn", "thông số"… là tài liệu, không phải cấp hàng.
const CONG_DUNG_KHAC_RE = /(?<![a-z])(?:cong nghiep|industrial|technical grade|tech grade|(?<!tieu chuan |quy chuan |thong so |yeu cau |tai lieu |ho so |dac tinh )ky thuat|thuc pham|food grade|food additive|feed grade|thuc an chan nuoi|my pham|cosmetic\w*|phan bon|fertili[sz]er\w*|xu ly nuoc|loc nuoc|water treatment|tay rua|chat tay|detergent\w*|xay dung|det nhuom|gom su|luyen kim|thi nghiem|reagent\w*)(?![a-z])|工业|工業|食品|饲料|飼料|化妆品|试剂|肥料|水处理/gu;
// Chữ phủ định ngay trước cụm từ ("không dùng cho công nghiệp", "non-industrial") thì cụm từ đó không làm căn cứ.
const PHU_DINH_TRUOC_RE = /(?:^|[^a-z])(?:khong|ko|chua|chang|not|non|no)(?:[\s-]+[a-z]+){0,3}[\s-]*$|[非不无無]\s*$/u;
const dauDe = (moTa) => String(moTa || '').split(/\s+—\s+/u)[0].trim();
const soCuaPhuLuc = (pl) => (String(pl || '').match(/(\d+)\s*$/u) || [])[1] || null;
/** Số phụ lục / danh mục dòng cột chính sách dẫn ngay sau số hiệu ("09/2024/TT-BYT-DM7" → "7"); không ghi thì null. */
function phuLucDuocDan(text, raw) {
  const t = String(text || '');
  const i = raw ? t.indexOf(raw) : -1;
  if (i < 0) return null;
  const m = t.slice(i + raw.length).match(/^\s*-\s*(?:DM|PL)\s*(\d+)/iu);
  return m ? m[1] : null;
}
/** Cụm từ đầu tiên của `re` (cờ g) trong `chuoi` mà không bị phủ định ngay trước; trả đúng chữ ở `goc` (cùng vị trí); không có thì null. */
function timKhongPhuDinh(chuoi, re, goc = chuoi) {
  const f = fold(chuoi);
  for (const m of String(chuoi).matchAll(re)) {
    if (!PHU_DINH_TRUOC_RE.test(f.slice(Math.max(0, m.index - 40), m.index))) return String(goc).slice(m.index, m.index + m[0].length) || m[0];
  }
  return null;
}
/**
 * Đọc tên hàng (kèm công dụng bên gọi gửi) theo vốn từ công dụng và cấp chất lượng. Không kết luận gì về hàng: chỉ trả CHỮ làm căn cứ.
 * → { coTen, taDuoc, dauHieuThuoc, congDungKhac } (mỗi trường là cụm từ tìm thấy hoặc null).
 */
let _docTenGanNhat = null; // một tên hàng được đọc nhiều lần trong một lượt tra: nhớ kết quả của tên gần nhất
function docCongDungTuTen(hangText) {
  const t = String(hangText || '').normalize('NFC').trim();
  if (!t) return { coTen: false, taDuoc: null, dauHieuThuoc: null, congDungKhac: null };
  if (_docTenGanNhat && _docTenGanNhat.t === t) return _docTenGanNhat.kq;
  const taDuoc = timKhongPhuDinh(t, TA_DUOC_RE);
  const boTaDuoc = t.replace(TA_DUOC_RE, ' ');
  const dauHieuThuoc = (boTaDuoc.match(DAU_HIEU_LAM_THUOC_RE) || boTaDuoc.match(CAP_DUOC_DIEN_RE) || [null])[0];
  const f = fold(t);
  const congDungKhac = timKhongPhuDinh(f, CONG_DUNG_KHAC_RE, f.length === t.length ? t : f);
  const kq = { coTen: true, taDuoc, dauHieuThuoc, congDungKhac };
  _docTenGanNhat = { t, kq };
  return kq;
}
/** Tên chất / vị thuốc ghi ở các dòng bảng (phần đầu tiêu đề, kèm tên trong ngoặc) mà tên hàng nhắc tới nguyên từ; không có thì null. */
function chatTrongBangTrungTen(dong, hangText) {
  const f = fold(hangText);
  if (!f.trim()) return null;
  for (const l of dong) {
    for (const mt of (Array.isArray(l.moTaDayDu) && l.moTaDayDu.length ? l.moTaDayDu : (Array.isArray(l.moTaMau) && l.moTaMau.length ? l.moTaMau : [l.moTa]))) {
      const dau = dauDe(mt);
      for (const ten of [dau.replace(/\([^()]*\)/g, ' '), ...[...dau.matchAll(/\(([^()]+)\)/g)].map((m) => m[1])]) {
        const k = fold(ten).replace(/\s+/g, ' ').trim();
        if (k.length < 3) continue;
        const i = f.indexOf(k);
        if (i >= 0 && !/[a-z0-9]/.test(f[i - 1] || ' ') && !/[a-z0-9]/.test(f[i + k.length] || ' ')) return ten.replace(/\s+/g, ' ').trim();
      }
    }
  }
  return null;
}
const KHONG_THUOC_DIEN = /không (?:thuộc|nằm trong|phải)[^,.;]*/giu;
const CITES_HANG_RE = /\bcites\b|nguy\s*cấp|quý\s*hiếm|hoang\s*dã|phụ\s*lục\s*(?:i|ii|iii|1|2|3)\b|gỗ\s*(?:trắc|hương|cẩm\s*lai|sưa|gụ)|ngà\s*voi|sừng\s*tê\s*giác/iu;

const STOP_SO_MO_TA = new Set([
  'va', 'hoac', 'cua', 'cho', 'trong', 'ngoai', 'tren', 'duoi', 'theo', 'gom', 'bao', 'cac', 'loai', 'khac',
  'dung', 'co', 'khong', 'da', 'chua', 'duoc', 'lam', 'bang', 'tu', 'den', 'voi', 'nhu', 'hay', 'ke',
  'ca', 'tru', 'phan', 'nhom', 'chuong', 'muc', 'danh', 'hang', 'hoa', 'san', 'pham', 'thiet',
  'bi', 'may', 'moc', 'chi', 'tiet', 'bo', 'phuong', 'tien', 'vat', 'lieu', 'chat', 'che', 'dang', 'hinh',
  'kieu', 'he', 'thong', 'cong', 'nghiep', 'thuong', 'mai', 'nhap', 'khau', 'xuat', 'quan', 'ly', 'nha',
  'sen', 'mot', 'hai', 'ba', 'bon', 'nam', 'sau', 'bay', 'tam', 'chin', 'muoi',
  'dau', 'binh', 'tam', 'cay', 'hop', 'ong', 'day', 'tui', 'chai', 'thung', 'cuon', 'soi', 'hat', 'bot',
  'nguoi', 'lao', 'dong', 'ca', 'nhan', 'tong', 'hop', 'kim', 'dien', 'tu', 'khi',
  'vuot', 'qua', 'tro', 'len', 'nho', 'hon', 'lon', 'hoat', 'chuc', 'nang', 'lap', 'dat', 'tuong', 'dinh', 'di', 'thong',
  'ham', 'luong', 'tinh', 'the', 'tich', 'hinh', 'thuc', 'nhung', 'ma', 'chuyen', 'phuc', 'vu', 'su',
]);

const CHUAN_HOA_DONG_NGHIA = [
  [/[a-z0-9-]*ephedr[a-z]*/g, 'ephedra ephedrin'],
  [/\bden\s+led\s+thong\s+dung(?:\s+(?:co\s+dinh|lap\s+chim|di\s+dong))+\b/g, 'den led'],
  [/\b(?:phuong\s+tien|thiet\s+bi)\s+bao\s+ve\s+co\s+quan\s+ho\s+hap(?:\s+cho\s+nguoi\s+lao\s+dong)?\b/g, 'thiet bi tho'],
  [/\bbo\s+loc(?:\s+bui)?\b|\bphin\s+loc\b/g, 'phin loc'],
  [/\b(?:ban\s+)?mat\s+na\s+phong\s+(?:doc|khi)\b/g, 'mat na phong khi'],
];

const DONG_NGHIA_MO_TA = [
  [/\b(?:sulfuric|sulphuric|sunfuric)\b/g, 'sulfuric sulphuric sunfuric'],
  [/\b(?:hydrochloric|clohydric)\b|\bhydro\s+clorua\b/g, 'hydrochloric hydro clorua clohydric'],
  [/\b(?:permanganate|permanganat)\b/g, 'permanganate permanganat'],
  [/\b(?:potassium|kali)\b/g, 'potassium kali'],
  [/\b(?:sodium|natri)\b/g, 'sodium natri'],
  [/\b(?:hydroxide|hydroxit)\b/g, 'hydroxide hydroxit'],
  [/\b(?:ammonia|amoniac)\b/g, 'ammonia amoniac'],
  [/\b(?:acetone|axeton)\b/g, 'acetone axeton'],
  [/\b(?:toluene|toluen)\b/g, 'toluene toluen'],
  [/\b(?:benzaldehyde|benzaldehyt)\b/g, 'benzaldehyde benzaldehyt'],
  [/\b(?:butanone|butanon)\b/g, 'butanone butanon'],
  [/\b(?:phenylacetone|phenylaxeton|1-phenyl-2-propanone)\b/g, 'phenylacetone phenylaxeton'],
  [/\b(?:formic|formate)\b/g, 'formic formate'],
  [/\bacetic\s+anhydride\b|\banhydrit\s+axetic\b/g, 'acetic anhydride anhydrit axetic'],
  [/\b(?:phenylacetic|phenylaxetic)\b/g, 'phenylacetic phenylaxetic'],
  [/\b(?:chua\s+chay|dap\s+lua|cuu\s+hoa)\b/g, 'chua chay dap lua cuu hoa'],
  [/\b(?:bao\s+ve\s+tay|gang\s+tay\s+bao\s+ho)\b/g, 'bao ve tay gang tay bao ho'],
  [/\b(?:dai\s+an\s+toan|chong\s+roi\s+nga)\b/g, 'dai an toan chong roi nga'],
  [/\b(?:khuyet\s+tat|tan\s+tat)\b/g, 'khuyet tat tan tat'],
  [/\bmoto\b|\bmo\s+to\b/g, 'moto mo to'],
  [/\b(?:pectic|pectin)\b/g, 'pectin pectic'],
  [/\b(?:agar|aga)\b/g, 'agar aga'],
  [/\b(?:guar|gua)\b/g, 'guar gua'],
  [/\b(?:den|bong)\s+tuyp\s+led\b/g, 'bong den led hai dau duoc thiet ke thay the huynh quang ong thang'],
];

const BO_SUNG_HEP_RE = /phòng\s*nổ|chống\s*(?:cháy\s*)?nổ|an\s*toàn\s*nổ|\b(?:atex|iecex)\b|cấp\s*nước|thoát\s*nước|công\s*trình\s*dẫn\s*nước|báo\s*cháy|chữa\s*cháy|cứu\s*nạn|cứu\s*hộ|mật\s*mã|an\s*toàn\s*thông\s*tin|tàu\s*bay|hành\s*trình|người\s*lái\s*xe|tiếp\s*xúc\s*trực\s*tiếp\s*với\s*thực\s*phẩm|trong\s*gia\s*đình|(?:dùng\s*cho|sử\s*dụng\s*trong)\s*mỏ\s*hầm\s*lò|sản\s*xuất\s*thuốc\s*nổ|sạc\s*không\s*dây|bê\s*tông\s*khí\s*chưng\s*áp|kết\s*nối\s*adp|thùng\s*carton|công\s*đoạn\s*chế\s*biến|cột\s*chống\s*thủy\s*lực|nước\s*nóng\s*cấp\s*i|sản\s*xuất\s*xi\s*măng/iu;

function luocChuThichPhu(s) {
  let out = String(s || '');
  for (let i = 0; i < 4; i += 1) {
    const next = out.replace(/\((?:trừ|không bao gồm|ngoại trừ|gồm|bao gồm|ví dụ|kể cả|tên\s+khoa\s+học|tên\s+tiếng\s+anh|cas)[^()]*\)/giu, ' ');
    if (next === out) break;
    out = next;
  }
  return out
    .replace(/\((?:trừ|không bao gồm|ngoại trừ|gồm|bao gồm|ví dụ|kể cả|tên\s+khoa\s+học|tên\s+tiếng\s+anh|cas)\b.*/giu, ' ')
    .replace(/\b(?:quốc\s+gia|quy\s+định|tiêu\s+chuẩn|kỹ\s+thuật|phụ\s+lục|việt\s+nam|dòng\s+điện\s+danh\s+định)\b/giu, ' ')
    .replace(/\bCAS\s*:\s*[0-9-]+\b/gi, ' ')
    .replace(/\bINS\s*\d+[a-z0-9()]*\s*:?/gi, ' ');
}

function moRongDongNghia(s) {
  let t = fold(s);
  for (const [re, rep] of CHUAN_HOA_DONG_NGHIA) t = t.replace(re, rep);
  for (const [re, rep] of DONG_NGHIA_MO_TA) t = t.replace(re, (m) => `${m} ${rep}`);
  return t;
}

function tachTuThucChat(s) {
  const t = moRongDongNghia(luocChuThichPhu(s));
  return [...new Set((t.match(/[a-z]{3,}/g) || []).filter((w) => !STOP_SO_MO_TA.has(w)))];
}

const _cayBieuCache = new Map();
function thongTinCayBieu(hs) {
  const ma = String(hs || '');
  if (_cayBieuCache.has(ma)) return _cayBieuCache.get(ma);
  let tenVi = '';
  const dsVi = [];
  const dsFull = [];
  try {
    const T = require('./hs-tree.js');
    const n0 = T.nodeOf(ma);
    tenVi = String(n0?.tenVi || '');
    let id = ma;
    for (let i = 0; id && i < 10; i += 1) {
      const n = T.nodeOf(id);
      if (n) {
        dsVi.push(n.tenVi || '');
        dsFull.push(n.tenVi || '', n.tenEn || '');
      }
      id = T.chaTang(id);
    }
  } catch { /* bỏ qua khi thiếu cây */ }
  const treeVi = dsVi.join(' | ');
  const treeTxt = moRongDongNghia(dsFull.join(' | '));
  const treeSet = new Set(treeTxt.match(/[a-z]{2,}/g) || []);
  const vnClean = tenVi.replace(/^[-\s–]+/, '').replace(/\s*\(SEN\)\s*/gi, '').replace(/\s*[:：.]\s*$/, '').trim();
  const res = {
    residual: /^(?:loại\s+)?khác$/iu.test(vnClean),
    tenVi,
    treeVi,
    treeTxt,
    treeSet,
    vnToks: tachTuThucChat(vnClean),
  };
  _cayBieuCache.set(ma, res);
  return res;
}

function laMoTaDanhMucHep(l, ma, info) {
  const moTa = String(l.moTa || '').trim();
  const dk = String(l.dieuKien || '').trim();
  const ch = Number(String(ma || '').slice(0, 2));
  // Bảo toàn 100 phần trăm dòng biểu tên riêng: chỉ xét hạ mô tả hẹp trên dòng chung ("Loại khác"/"Khác").
  if (!info.residual) return null;
  if (/^\s*thiết\s+bị\s+y\s+tế(?![\p{L}])/iu.test(dk)) {
    return !Y_TE.test(info.treeVi) && !Y_TE_MO_RONG_RE.test(info.treeVi) ? 'y_te' : null;
  }
  if (/mật\s*mã/iu.test(dk) && !/mat\s+ma/.test(info.treeTxt)) return 'mat_ma';
  if (/an\s*toàn\s*thông\s*tin\s*mạng/iu.test(dk) && !/an\s+toan\s+thong\s+tin/.test(info.treeTxt)) return 'attt_mang';
  if (/^dược\s*liệu\b/iu.test(dk) && !/duoc|thuoc|tran\s+bi/.test(info.treeTxt)) return 'duoc_lieu';
  if (
    (l.loaiTacDong === 'KIEM_TRA_ATTP' || /tiếp\s+xúc\s+trực\s+tiếp\s+với\s+thực\s+phẩm/iu.test(moTa))
    && !(ch >= 2 && ch <= 24)
    && ch !== 35
    && !/thuc\s+pham|phu\s+gia\s+thuc\s+pham/.test(info.treeTxt)
  ) {
    return 'thuc_pham';
  }
  if (!laMoTaCuThe(moTa)) return null;
  // "Vàng dưới dạng khối, thỏi, hạt, miếng và các loại vàng khác, ngoại trừ …" (47/2018/TT-NHNN): bảng gom hết phần còn lại, không phải mô tả hẹp.
  if (/(?:và|hoặc)\s+các\s+loại\s+(?:[\p{L}]+\s+){0,4}khác(?![\p{L}])/iu.test(moTa)) return null;
  const cleaned = luocChuThichPhu(moTa);
  const headNoParen = cleaned.replace(/\([^()]*\)/g, ' ').trim();
  const headAll = (moRongDongNghia(headNoParen).match(/[a-z]{2,}/g) || []).filter((w) => !/^(?:loai|khac|cac)$/.test(w));
  if (!headNoParen.includes(':') && !BO_SUNG_HEP_RE.test(cleaned) && headAll.length > 0 && headAll.every((w) => info.treeSet.has(w))) {
    return null;
  }
  const afterColon = cleaned.includes(':') ? cleaned.split(':').slice(1).join(':') : cleaned;
  const target = tachTuThucChat(afterColon).length > 0 ? afterColon : cleaned;
  const rawClauses = target.split(/\s*;\s*/);
  const clauses = rawClauses.map(tachTuThucChat).filter((a) => a.length > 0);
  if (!clauses.length) return null;
  const uncoveredByClause = clauses.map((c) => c.filter((w) => !info.treeSet.has(w)));
  if (uncoveredByClause.some((u) => u.length === 0)) return null;
  return { loai: 'mo_ta_hep', uncoveredByClause };
}

function khopMoTaDanhMucHep(l, loaiHep, hangText, info) {
  const hang = String(hangText || '').trim();
  if (!hang) return false;
  const moTa = String(l.moTa || '');
  const khoaVb = plhqKhoa(l.soHieu);

  if (loaiHep === 'y_te') return Y_TE.test(hang) || Y_TE_MO_RONG_RE.test(hang);
  if (loaiHep === 'mat_ma') return MAT_MA_HANG_RE.test(hang);
  if (loaiHep === 'attt_mang') return ATTT_MANG_RE.test(hang);
  if (loaiHep === 'duoc_lieu') {
    const kwMatch = trichTuKhoaMoTaHep(l).some((kw) => !info.treeSet.has(fold(kw)) && khopTuKhoa(hang, kw));
    return DUOC_LIEU_RE.test(hang) || kwMatch;
  }
  if (loaiHep === 'thuc_pham') {
    const kwMatch = Number.isFinite(l.soDong) && l.soDong <= 3
      && trichTuKhoaMoTaHep(l).some((kw) => !info.treeSet.has(fold(kw)) && khopTuKhoa(hang, kw));
    return THUC_PHAM_TIEP_XUC_RE.test(hang) || kwMatch;
  }

  // Các miền chuyên dụng đã khóa biên chống bắt nhầm model / Incoterms / từ viết tắt:
  if (PHONG_NO_RE.test(moTa)) return PHONG_NO_RE.test(hang);
  if (khoaVb === KHOA_TT_BCA_125 && PCCC_RE.test(moTa)) return PCCC_RE.test(hang);
  if (khoaVb === KHOA_TT_BXD_41 && CAP_THOAT_NUOC_BXD_RE.test(moTa)) return CAP_THOAT_NUOC_HANG_RE.test(hang);
  if (khoaVb === KHOA_DUOC_09) {
    return DUOC_RE.test(hang) || trichTuKhoaMoTaHep(l).some((kw) => !info.treeSet.has(fold(kw)) && khopTuKhoa(hang, kw));
  }

  // Đối chiếu từ khóa ví dụ hoặc tập từ thu hẹp tổng quát so với cây biểu thuế:
  const hangToks = new Set(tachTuThucChat(hang));
  const hangFold = fold(hang);
  if (Number.isFinite(l.soDong) && l.soDong <= 3) {
    const kws = trichTuKhoaMoTaHep(l).filter((kw) => {
      const k = fold(kw);
      return k.length >= 2 && ![...info.treeSet].includes(k) && !info.treeTxt.includes(k);
    });
    if (kws.some((kw) => khopTuKhoa(hang, kw))) return true;
  }
  const uncoveredByClause = Array.isArray(loaiHep?.uncoveredByClause) ? loaiHep.uncoveredByClause : [];
  for (const u of uncoveredByClause) {
    if (!u.length) continue;
    const hit = u.filter((w) => hangToks.has(w) || hangFold.includes(w)).length;
    const req = u.length <= 2 ? u.length : Math.max(2, Math.ceil((u.length * 2) / 3));
    if (hit >= req) return true;
  }
  const dsMau = Array.isArray(l.moTaMau) && l.moTaMau.length ? l.moTaMau : [];
  for (const mt of dsMau) {
    if (!mt || mt === moTa || !laMoTaCuThe(mt)) continue;
    const cl = luocChuThichPhu(mt);
    const body = cl.includes(':') ? cl.split(':').slice(1).join(':') : cl;
    const tgt = tachTuThucChat(body).length > 0 ? body : cl;
    for (const part of tgt.split(/\s*;\s*/)) {
      const u = tachTuThucChat(part).filter((w) => !info.treeSet.has(w));
      if (!u.length) continue;
      const hit = u.filter((w) => hangToks.has(w) || hangFold.includes(w)).length;
      const req = u.length <= 2 ? u.length : Math.max(2, Math.ceil((u.length * 2) / 3));
      if (hit >= req) return true;
    }
  }
  return false;
}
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
function phanTichMoTaHep(l, hangText, { tongSoDong = 1 } = {}) {
  if (!l?.match || l.match.level !== 'HS8') return null;
  const ma = l.match.code || l.hs;
  const info = thongTinCayBieu(ma);
  const moTa = String(l.moTa || '').trim();
  const dk = String(l.dieuKien || '').trim();
  const loaiHep = laMoTaDanhMucHep(l, ma, info);
  if (!loaiHep) return null;
  const bangRong = tongSoDong >= NGUONG_BANG_RONG;
  if (bangRong && typeof loaiHep === 'object' && loaiHep.loai === 'mo_ta_hep') return null;
  if (loaiHep === 'y_te' && !batNhanThietBiYTe()) return null;
  if (loaiHep !== 'y_te' && !batChinhSachMoTaHep()) return null;

  const hang = String(hangText || '').trim();
  // Bảng rộng: so tên hàng với TỪNG tiêu đề dòng của bảng cho mã này, không chỉ dòng đầu hay ba mô tả mẫu của mục gộp. Bảng hẹp giữ cách khớp sẵn có.
  // Ba loại dưới đây chỉ đọc tên hàng (không tuỳ dòng bảng): một tên hàng chỉ cần đọc một lần cho mỗi loại.
  const chiDocTen = loaiHep === 'y_te' || loaiHep === 'mat_ma' || loaiHep === 'attt_mang';
  const khopSan = () => { const bo = tuCuaTen(hang).theoLoai; if (!bo.has(loaiHep)) bo.set(loaiHep, khopMoTaDanhMucHep(l, loaiHep, hang, info)); return bo.get(loaiHep); };
  const khopTen = hang ? ((chiDocTen ? khopSan() : khopMoTaDanhMucHep(l, loaiHep, hang, info)) || (bangRong && Boolean(khopTieuDeDong(l, hang, info)))) : false;
  // Bảng rộng (từ NGUONG_BANG_RONG loại sản phẩm cho mã này): tên hàng im lặng thì không hạ, giữ mức chặn và ghi chưa kiểm. Tên chỉ gồm chữ của
  // dòng biểu thuế hoặc chữ về tình trạng ("đã qua sử dụng") không nói hàng là gì, cũng là im lặng.
  const tenIm = !hang || !tuCuaTen(hang).noiHang.some((w) => !info.treeSet.has(w));
  const giuChanKhiImLang = bangRong && tenIm && !khopTen;
  const khopHang = khopTen || giuChanKhiImLang;
  // Bảng rộng mà tên không khớp dòng nào: chỉ nói được "chưa kiểm, tên không khớp mô tả nào", không nói "không áp dụng".
  const trangThaiDoiChieu = !hang ? 'CHUA_KIEM' : (khopTen ? 'DA_KIEM_KHOP' : (bangRong ? 'CHUA_KIEM' : 'DA_KIEM_KHONG_AP_DUNG'));
  const khoaVb = plhqKhoa(l.soHieu);

  let nhom = typeof loaiHep === 'string' ? loaiHep : 'mo_ta_hep';
  const canDoiChieuTenHang = true;
  if (nhom === 'mo_ta_hep') {
    if (khoaVb === KHOA_TT_BCA_125 && PCCC_RE.test(moTa)) nhom = 'pccc';
    else if (PHONG_NO_RE.test(moTa)) nhom = 'phong_no';
    else if (khoaVb === KHOA_TT_BXD_41 && CAP_THOAT_NUOC_BXD_RE.test(moTa)) nhom = 'cap_thoat_nuoc_bxd';
    else if (khoaVb === KHOA_DUOC_09) nhom = 'duoc_vi_du_hep';
  }
  return {
    nhom,
    ma,
    moTa: moTa || dk,
    khopHang,
    doiChieuTenHang: trangThaiDoiChieu,
    canDoiChieuTenHang,
    ...(giuChanKhiImLang ? { giuChanKhiImLang: true } : {}),
    ...(bangRong && !tenIm && !khopTen ? { khongKhopDongNao: true } : {}),
  };
}

const TU_TAT_CHUNG = new Set(['sen', 'cas', 'ins', 'hs', 'qcvn', 'tcvn', 'iso', 'iec', 'vn']);
// Chữ về tình trạng, xuất xứ, thương mại: không nói hàng là gì, nên không tính là "có tên hàng" khi xét bảng rộng.
const CHU_TINH_TRANG_RE = /(?:hàng\s+)?(?:mới|moi)(?:\s*100\s*\u0025?)?|brand[\s-]*new|new\s*100\s*\u0025?|(?:đã\s+|da\s+)?qua\s+(?:sử\s+dụng|su\s+dung)|second[\s-]*hand|tân\s+trang|refurbished|nguyên\s+chiếc|chính\s+hãng|nhập\s+khẩu|xuất\s+xứ|sản\s+xuất(?:\s+tại|\s+năm)?/giu;
const TU_KHONG_NOI_HANG = new Set(['moi', 'new', 'used', 'brand', 'nguyen', 'chiec', 'cai', 'chinh', 'hieu', 'nhan', 'model', 'trung', 'quoc', 'china', 'viet', 'made', 'xuat', 'hang', 'nam']);
let _tuTenGanNhat = null; // như _docTenGanNhat: tách từ của một tên hàng chỉ làm một lần
/** Từ của tên hàng: `tuTen` (mọi từ, đã bỏ dấu), `thucChat` (từ thực chất), `noiHang` (từ thực chất sau khi bỏ chữ về tình trạng, xuất xứ). */
function tuCuaTen(hang) {
  if (_tuTenGanNhat && _tuTenGanNhat.hang === hang) return _tuTenGanNhat.kq;
  const kq = {
    tuTen: new Set(fold(hang).match(/[a-z0-9]{2,}/g) || []),
    thucChat: tachTuThucChat(hang),
    noiHang: tachTuThucChat(hang.replace(CHU_TINH_TRANG_RE, ' ')).filter((w) => !TU_KHONG_NOI_HANG.has(w)),
    theoLoai: new Map(),
  };
  _tuTenGanNhat = { hang, kq };
  return kq;
}
/**
 * Tên hàng khớp tiêu đề của MỘT dòng bất kỳ của bảng cho mã này → trả tiêu đề đó, không thì null. Hai cách khớp, đều đọc từ chính tiêu đề dòng:
 *  (a) tên viết tắt ghi trong ngoặc của tiêu đề ("(IPS/IDS)", "(SIEM)", "(DDoS Prevention)") xuất hiện nguyên từ trong tên hàng;
 *  (b) mọi từ riêng của tên hàng (từ hai từ trở lên, đã bỏ từ của cây biểu thuế) đều nằm trong tiêu đề.
 */
function khopTieuDeDong(l, hangText, info) {
  const hang = String(hangText || '').trim();
  if (!hang) return null;
  const { tuTen, thucChat } = tuCuaTen(hang);
  const tuRieng = thucChat.filter((w) => !info.treeSet.has(w));
  const ds = Array.isArray(l.moTaDayDu) && l.moTaDayDu.length ? l.moTaDayDu : (Array.isArray(l.moTaMau) && l.moTaMau.length ? l.moTaMau : [l.moTa]);
  for (const mt of ds) {
    const tieuDe = luocChuThichPhu(String(mt || ''));
    if (!tieuDe.trim()) continue;
    for (const ngoac of tieuDe.matchAll(/\(([^()]+)\)/g)) {
      for (const tu of ngoac[1].split(/[^\p{L}\p{N}]+/u)) {
        if (tu.length >= 2 && tu.length <= 8 && (tu.match(/\p{Lu}/gu) || []).length >= 2 && !TU_TAT_CHUNG.has(fold(tu)) && tuTen.has(fold(tu))) return String(mt);
      }
    }
    if (tuRieng.length >= 2) {
      const tuDong = new Set(tachTuThucChat(tieuDe));
      if (tuRieng.every((w) => tuDong.has(w))) return String(mt);
    }
  }
  return null;
}

/**
 * Dòng bảng ghi "mã suy ra từ Danh mục N của <văn bản>" mà các dòng gốc của mã (đúng danh mục đó) tự ghi áp theo CÔNG DỤNG → trả điều kiện của bảng gốc.
 * Không suy ra, hoặc bảng gốc không ghi điều kiện theo công dụng → null (xử lý như bảng thường).
 */
function dieuKienBangGocTheoCongDung(l, all) {
  const m = String(l?.dieuKien || '').match(DK_SUY_RA_TU_RE);
  if (!m) return null;
  const khoaGoc = trichSoHieu(m[2])[0]?.khoa;
  if (!khoaGoc) return null;
  const cuaGoc = (all || []).filter((x) => x && x.active !== false && plhqKhoa(x.soHieu) === khoaGoc);
  const goc = cuaGoc.filter((x) => soCuaPhuLuc(x.phuLuc) === m[1]);
  const dk = goc.map((x) => String(x.dieuKien || '').match(DK_DA_MUC_DICH_RE));
  // `phuLucKhac`: bảng gốc còn ghi mã ở phụ lục khác với phụ lục được suy ra → tên hàng không hạ được (như ở dòng cột chính sách).
  return goc.length && dk.every(Boolean) ? { dkBang: String(dk[0][1]).trim(), soHieuGoc: goc[0].soHieu, phuLucKhac: goc.length !== cuaGoc.length } : null;
}

/** listingLines(listings, { hangText, condition, importPurpose }) — hangText = tên hàng + công dụng bên gọi gửi (tuỳ chọn). */
/**
 * Ý đầu của điều kiện ("Chỉ áp khi XUẤT KHẨU …"), để dòng "Danh mục liên quan" nói được liên quan chuyện gì. Lời ghi về cách chép bảng thì bỏ.
 * Lời mở "mặt hàng / hàng hóa / sản phẩm thuộc danh mục" cũng bỏ: dòng đã mở bằng chữ "Danh mục liên quan".
 */
function yChinhDieuKien(cond) {
  const y = String(cond || '').split(';')[0].split(/\s+theo\s+Điều\s/u)[0].trim()
    .replace(/^(?:mặt\s+hàng|hàng\s+(?:hóa|hoá)|sản\s+phẩm)\s+thuộc\s+danh\s+mục\s+/iu, '');
  if (!y || /^(?:cột|mã in|bản gốc|nguyên văn|mã hs chi tiết|trừ)/iu.test(y)) return '';
  const gon = y.length > 125 ? `${y.slice(0, 125).replace(/\s+\S*$/u, '')}…` : y;
  return `${gon.charAt(0).toLowerCase()}${gon.slice(1)}${(gon.match(/\(/g) || []).length > (gon.match(/\)/g) || []).length ? ')' : ''}`;
}
function listingLines(listings, { hangText = '', condition = null, importPurpose = null } = {}) {
  const out = [];
  const seen = new Set();
  const all = Array.isArray(listings) ? listings : [];
  // Cùng văn bản + cùng loại thủ tục đã khớp đúng 8 số → bỏ dòng khớp theo nhóm (trùng ý).
  const exact = new Set(all.filter((l) => l && l.active !== false && l.match?.level === 'HS8').map((l) => `${l.soHieu}|${l.loaiTacDong}`));
  const tongSoDongTheoVb = new Map();
  for (const l of all) {
    if (!l || l.active === false || l.match?.level !== 'HS8') continue;
    const kvb = `${l.soHieu}|${l.loaiTacDong}`;
    tongSoDongTheoVb.set(kvb, (tongSoDongTheoVb.get(kvb) || 0) + (Number.isFinite(l.soDong) ? l.soDong : 1));
  }
  // Gom đủ mọi mô tả cụ thể theo đúng key khử trùng để không cắt cụt khi 1 văn bản có nhiều dòng trên cùng mã HS8.
  const moTaTheoKey = new Map();
  const trangThaiTheoKey = new Map();
  const batMoTaHep = batChinhSachMoTaHep();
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
    const tongSoDong = tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) || 1;
    const hepInfo = rule.level === 'BLOCKING' ? phanTichMoTaHep(l, hangText, { tongSoDong }) : null;
    const haDoHep = Boolean(hepInfo && !hepInfo.khopHang);
    const loaiNhan = camCoDieuKien ? cond : hanNgach ? 'hn' : haDoHep ? `mh:${hepInfo.nhom}` : '';
    const key = `${l.soHieu}|${l.loaiTacDong}|${l.mucRuiRo || ''}|${l.match?.level === 'HS8' ? 8 : 'p'}|${loaiNhan}`;
    if (hepInfo) {
      const prevSt = trangThaiTheoKey.get(key);
      if (hepInfo.khopHang || !prevSt) trangThaiTheoKey.set(key, hepInfo.doiChieuTenHang);
    }
    if (!batMoTaHep && !(hepInfo?.nhom === 'y_te')) continue;
    const maHs8 = l.match?.level === 'HS8' ? (l.match.code || l.hs) : null;
    const infoMa = maHs8 ? thongTinCayBieu(maHs8) : null;
    const coMoTaMau = Array.isArray(l.moTaMau) && l.moTaMau.length > 0;
    const danhSachMau = (maHs8 && (infoMa?.residual || hepInfo))
      ? (coMoTaMau ? l.moTaMau : [hepInfo?.moTa || l.moTa])
        .map((m) => String(m || '').trim())
        .filter(laMoTaCuThe)
      : [];
    const biCat = maHs8 && (infoMa?.residual || hepInfo)
      && coMoTaMau && l.moTaMau.length >= 3 && (l.soDong || 1) > l.moTaMau.length
      ? (l.soDong - l.moTaMau.length)
      : 0;
    if (danhSachMau.length || biCat > 0) {
      if (!moTaTheoKey.has(key)) moTaTheoKey.set(key, { moTas: new Set(), anThem: 0 });
      const bucket = moTaTheoKey.get(key);
      for (const mt of danhSachMau) bucket.moTas.add(mt);
      bucket.anThem += biCat;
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
    const tamNgungTntx = (laCam && TAM_NGUNG_TNTX.test(`${l.ten || ''} ${cond}`))
      || (l.loaiTacDong === 'KHAC' && TAM_NGUNG_TNTX.test(cond));
    // Cấm nhập chỉ cho hàng ĐÃ QUA SỬ DỤNG → NOTICE + nhãn nói rõ phạm vi (tránh khách đọc thành lệnh cấm hàng mới).
    const camChiQsd = laCam && !tamNgungTntx && /qua s[uử] d[uụ]ng|QSD/i.test(cond);
    // Lệnh cấm chỉ cho một loại trong mã ("Chỉ áp dụng đối với kim cương thô xung đột") → Lưu ý kèm điều kiện, không chặn cả mã.
    const camCoDieuKien = laCam && !camChiQsd && !tamNgungTntx && /^\s*chỉ\s+(?:áp\s+dụng|cấm)\s/iu.test(cond);
    // Hạn ngạch thuế quan: ngoài hạn ngạch vẫn nhập được (thuế khác) → không phải "phải có giấy phép".
    const hanNgach = l.loaiTacDong === 'GIAY_PHEP' && /^\s*hạn\s+ngạch\s+thuế\s+quan/iu.test(cond);
    const tongSoDong = tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) || 1;
    const hepInfo = level === 'BLOCKING' ? phanTichMoTaHep(l, hangText, { tongSoDong }) : null;
    const haDoHep = Boolean(hepInfo && !hepInfo.khopHang);
    const yTeCoDieuKien = Boolean(haDoHep && hepInfo.nhom === 'y_te');
    if (tamNgungTntx) level = 'INFO';
    else if (camChiQsd || camCoDieuKien || hanNgach || haDoHep) level = 'NOTICE';
    // Khớp theo NHÓM 4/6 số (bảng ghi tiền tố) → chưa chắc mã 8 số này thuộc diện → Lưu ý, không bật cờ đỏ.
    const prefixOnly = l.match?.level && l.match.level !== 'HS8';
    if (level === 'BLOCKING' && prefixOnly) level = 'NOTICE';
    // Bảng suy ra từ bảng theo công dụng: im lặng giữ mức chặn; chỉ hạ khi tên hàng nêu rõ công dụng hoặc cấp khác và không có dấu hiệu làm thuốc.
    const bangGoc = level === 'BLOCKING' && batMoTaHep ? dieuKienBangGocTheoCongDung(l, all) : null;
    const docTen = bangGoc ? docCongDungTuTen(hangText) : null;
    const haTheoCongDung = Boolean(bangGoc && !bangGoc.phuLucKhac && docTen.congDungKhac && !docTen.dauHieuThuoc && !docTen.taDuoc && !thuocChuongDuocPham(l.match?.code || l.hs));
    if (haTheoCongDung) level = 'NOTICE';
    const loaiNhan = camCoDieuKien ? cond : hanNgach ? 'hn' : haDoHep ? `mh:${hepInfo.nhom}` : haTheoCongDung ? 'cd' : '';
    const key = `${l.soHieu}|${l.loaiTacDong}|${l.mucRuiRo || ''}|${l.match?.level === 'HS8' ? 8 : 'p'}|${loaiNhan}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const bucketMoTa = (batMoTaHep || hepInfo?.nhom === 'y_te') ? moTaTheoKey.get(key) : null;
    const maHs8 = l.match?.level === 'HS8' ? (l.match.code || l.hs) : null;
    const dieuKienMoTa = (batMoTaHep || hepInfo?.nhom === 'y_te')
      ? (ghepMoTa(bucketMoTa?.moTas, bucketMoTa?.anThem) || hepInfo?.moTa || (maHs8 && laDongChung(maHs8) && laMoTaCuThe(l.moTa) ? String(l.moTa).trim() : null))
      : null;
    const doiChieuTenHang = trangThaiTheoKey.get(key) || hepInfo?.doiChieuTenHang || (bangGoc ? 'CHUA_KIEM' : null);
    const moTaTrongNhan = String(dieuKienMoTa || hepInfo?.moTa || l.moTa || '').trim().slice(0, 220);

    const label = camChiQsd ? `${rule.label} hàng đã qua sử dụng`
      : tamNgungTntx ? 'Tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu'
        : camCoDieuKien ? `Cấm nhập khẩu có điều kiện (${cond.trim().slice(0, 120)})`
          : hanNgach ? 'Thuộc diện hạn ngạch thuế quan nhập khẩu'
            : yTeCoDieuKien ? `${rule.label} nếu hàng là thiết bị y tế (chỉ khi hàng là: ${moTaTrongNhan})`
              : haDoHep ? `${rule.label} (chỉ khi hàng là: ${moTaTrongNhan})`
                : haTheoCongDung ? `${rule.label} (chỉ khi hàng dùng ${bangGoc.dkBang}; tên hàng ghi "${docTen.congDungKhac}")`
                  : rule.label;
    const parts = [
      (prefixOnly && (rule.level === 'BLOCKING' || tamNgungTntx)) || haDoHep || haTheoCongDung ? `Có thể: ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label,
      l.mucRuiRo ? `(${RISK_VI[l.mucRuiRo] || l.mucRuiRo})` : null,
      `— ${l.soHieu}`,
    ].filter(Boolean);
    const vietGi = l.loaiTacDong === 'KHAC' && !tamNgungTntx ? yChinhDieuKien(cond) : '';
    const item = {
      text: `${parts.join(' ')}${vietGi ? `: ${vietGi}` : ''}`,
      level,
      rule: `LISTING_${l.loaiTacDong}`,
      soHieu: l.soHieu,
      loaiTacDong: l.loaiTacDong,
      ...(dieuKienMoTa ? { dieuKienMoTa } : {}),
      ...(doiChieuTenHang ? { doiChieuTenHang } : {}),
      ...(haDoHep && hepInfo?.canDoiChieuTenHang ? { canDoiChieuTenHang: true } : {}),
      reasonVi: [
        prefixOnly
          ? `Bảng danh mục ${l.soHieu} ghi theo nhóm ${l.match.code} (${l.match.level}) — mã này CÓ THỂ thuộc diện, NV đối chiếu mô tả "${String(l.moTa || '').slice(0, 120)}".`
          : `Mã nằm trong bảng danh mục ${l.soHieu} (khớp đúng 8 số)${l.phuLuc ? `, ${l.phuLuc}` : ''}.`,
        cond ? `Điều kiện: ${cond}.` : null,
        haDoHep ? `Mô tả danh mục ${l.soHieu} hẹp hơn dòng biểu thuế ${hepInfo.ma} — chỉ áp dụng khi hàng là: "${dieuKienMoTa || hepInfo.moTa}". Đối chiếu L6: ${doiChieuTenHang}.` : null,
        hepInfo?.khongKhopDongNao ? 'Tên hàng không khớp mô tả nào trong danh mục; chưa kiểm hàng thật nên không ghi "không áp dụng".' : null,
        hepInfo?.giuChanKhiImLang ? `Danh mục ${l.soHieu} liệt kê ${tongSoDong} loại sản phẩm cho mã này; chưa có tên hàng nên giữ mức chặn, chưa kiểm.` : null,
        bangGoc ? `Mã suy ra từ ${bangGoc.soHieuGoc}, bảng đó ghi: hàng đa mục đích chỉ áp khi ${bangGoc.dkBang}. ${haTheoCongDung ? `Hạ xuống lưu ý vì tên hàng ghi "${docTen.congDungKhac}"; chưa kiểm hàng thật.` : 'Giữ mức chặn; chưa kiểm được công dụng từ tên hàng.'}` : null,
        l.table && l.table.verified === false ? 'Bảng trích chưa xác minh với bản gốc — NV kiểm lại.' : null,
      ].filter(Boolean).join(' '),
      source: 'oz-wiki-plhq',
      flag: level === 'BLOCKING' ? rule.flag : null,
    };
    const chiHangCu = camChiQsd
      || laChuoiChiHangCu(cond)
      || laChuoiChiHangCu(label)
      || (!cond && laChuoiChiHangCu(l.moTa) && !/(?<![\p{L}\p{N}])trừ(?![\p{L}\p{N}])[^;.]*(?:qua\s+sử\s+dụng|hàng\s+cũ|qsd)/iu.test(String(l.moTa || '')));
    if (chiHangCu) LISTING_CHI_HANG_CU.set(item, true);
    out.push(item);
  }
  return sapXepPolicyLinesTheoTinhTrang(out, hangText, { condition, importPurpose });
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
 * Dòng cột chính sách dẫn văn bản mà mọi dòng bảng của mã (đúng phụ lục được dẫn) đều thuộc loại KHAC:
 *  - dòng bảng tự ghi áp theo CÔNG DỤNG ("hàng đa mục đích chỉ áp … khi làm thuốc/nguyên liệu làm thuốc"): tên hàng im lặng thì GIỮ mức chặn, ghi
 *    điều kiện và "chưa kiểm"; chỉ hạ khi tên nêu rõ công dụng hoặc cấp khác (và không có dấu hiệu làm thuốc), hoặc khi tên ghi tá dược mà dòng
 *    bảng ghi "Không áp với tá dược". Dòng nêu thuốc phải kiểm soát đặc biệt thì không hạ theo tên.
 *  - 09/2024/TT-BYT ghi một đến ba chất trên dòng biểu "Loại khác": lưu ý kèm tên chất (hành vi sẵn có), nay tính theo đúng phụ lục được dẫn.
 * Tên hàng không đủ để ghi "đã kiểm": trạng thái luôn là CHUA_KIEM, căn cứ ghi ở chữ dòng và reasonVi. Trả null khi không thuộc hai trường hợp trên.
 */
function xetBangTheoCongDung({ text, base, listings, hangText, maHs }) {
  const cites = trichSoHieu(text);
  if (!cites.length) return null;
  const hoatDong = (listings || []).filter((l) => l && l.active !== false);
  const dong = [];
  // Phụ lục của bảng mà mã có dòng nhưng dòng cột chính sách này không dẫn tới (vd cột chính sách chỉ dẫn Danh mục 7 trong khi bảng còn ghi mã ở
  // Danh mục 2, 3: thuốc gây nghiện, hướng thần). Có phụ lục như vậy thì tên hàng không hạ được dòng này.
  const phuLucKhac = new Set();
  for (const c of cites) {
    const cuaVb = hoatDong.filter((l) => plhqKhoa(l.soHieu) === c.khoa);
    if (!cuaVb.length || cuaVb.some((l) => l.loaiTacDong !== 'KHAC')) return null;
    const pl = phuLucDuocDan(text, c.raw);
    const dungPl = pl ? cuaVb.filter((l) => soCuaPhuLuc(l.phuLuc) === pl) : cuaVb;
    const cacPl = [...new Set(cuaVb.map((l) => String(l.phuLuc || '').trim()))];
    if (pl) for (const l of cuaVb) { if (soCuaPhuLuc(l.phuLuc) !== pl) phuLucKhac.add(String(l.phuLuc || 'phụ lục khác').trim()); }
    else if (cacPl.length > 1) for (const x of cacPl) phuLucKhac.add(x || 'phụ lục khác');
    dong.push(...(dungPl.length ? dungPl : cuaVb));
  }
  const dieuKienDaMucDich = dong.map((l) => String(l.dieuKien || '').match(DK_DA_MUC_DICH_RE));
  const theoCongDung = dieuKienDaMucDich.every(Boolean);
  const dacBiet = KIEM_SOAT_DAC_BIET_RE.test(text);
  const tieuDe = dong.flatMap((l) => (Array.isArray(l.moTaDayDu) && l.moTaDayDu.length ? l.moTaDayDu : (Array.isArray(l.moTaMau) && l.moTaMau.length ? l.moTaMau : [l.moTa])))
    .map((x) => String(x || '').trim()).filter(Boolean).filter((x, i, m) => m.indexOf(x) === i);
  const tongDong = dong.reduce((n, l) => n + (Number.isFinite(l.soDong) ? l.soDong : 1), 0);
  const hep = cites.every((c) => c.khoa === KHOA_DUOC_09) && dong.every((l) => l.match?.level === 'HS8') && laDongChung(maHs)
    && tongDong >= 1 && tongDong <= 3 && tieuDe.length > 0 && dong.every((l) => laMoTaCuThe(dauDe(l.moTa))) && !DUOC_RE.test(tenToTien(maHs));
  if (!theoCongDung && !hep) return null;

  const doc = docCongDungTuTen(hangText);
  const trungChat = doc.coTen ? chatTrongBangTrungTen(dong, hangText) : null;
  const soHieuBang = dong.map((l) => l.soHieu).filter((x, i, m) => m.indexOf(x) === i).join(', ');
  const luuYTheoChat = () => {
    const dieuKienMoTa = ghepMoTa(new Set(tieuDe));
    return {
      ...base,
      level: 'NOTICE',
      rule: 'CS_THEO_MO_TA_HEP',
      dieuKienMoTa,
      doiChieuTenHang: 'CHUA_KIEM',
      canDoiChieuTenHang: true,
      text: `${text} — cần đối chiếu tên hàng; chỉ khi hàng là: ${dieuKienMoTa}`,
      reasonVi: `Bảng ${soHieuBang} chỉ ghi "${dieuKienMoTa}" trên dòng biểu "Loại khác" này. ${doc.coTen ? 'Tên hàng không nhắc chất đó và không có dấu hiệu làm thuốc' : 'Chưa có tên hàng'} nên chưa kiểm.`,
    };
  };
  if (!theoCongDung) {
    // Dòng bảng không ghi điều kiện theo công dụng: giữ đúng hành vi sẵn có của mô tả hẹp.
    return doc.dauHieuThuoc || trungChat ? null : luuYTheoChat();
  }

  const dkBang = String(dieuKienDaMucDich[0][1]).trim();
  const dk = `hàng dùng ${dkBang}`;
  const chan = (lyDo) => ({
    ...base,
    dieuKienMoTa: dk,
    doiChieuTenHang: 'CHUA_KIEM',
    canDoiChieuTenHang: true,
    text: `${text} — áp dụng khi ${dk}; ${lyDo}`,
    reasonVi: `${soHieuBang} ghi: hàng đa mục đích chỉ áp khi ${dkBang}, mục đích khác theo pháp luật liên quan. Giữ mức chặn: ${lyDo}; chưa kiểm được công dụng từ tên hàng.`,
  });
  const ha = (canCu) => ({
    ...base,
    level: 'NOTICE',
    rule: 'CS_THEO_MO_TA_HEP',
    dieuKienMoTa: dk,
    doiChieuTenHang: 'CHUA_KIEM',
    canDoiChieuTenHang: true,
    text: `${text} — cần đối chiếu tên hàng; chỉ khi ${dk}; ${canCu}`,
    reasonVi: `${soHieuBang} ghi: hàng đa mục đích chỉ áp khi ${dkBang}, mục đích khác theo pháp luật liên quan. Hạ xuống lưu ý vì ${canCu}; chưa kiểm hàng thật.`,
  });
  // Ba trường hợp tên hàng không hạ được, dù ghi công dụng khác hay ghi tá dược: dòng nêu thuốc phải kiểm soát đặc biệt; bảng còn ghi mã ở phụ lục mà
  // dòng này không dẫn tới; mã nằm trong chương "Dược phẩm" của biểu thuế.
  const khongHaTheoTen = dacBiet ? 'dòng thuộc diện kiểm soát đặc biệt'
    : phuLucKhac.size ? `bảng còn ghi mã này ở ${[...phuLucKhac].sort().join(', ')}`
      : thuocChuongDuocPham(maHs) ? 'mã thuộc chương "Dược phẩm" của biểu thuế' : null;
  const loaiTruTaDuoc = dong.map((l) => (String(l.dieuKien || '').match(DK_LOAI_TRU_TA_DUOC_RE) || [null])[0]);
  if (!khongHaTheoTen && doc.taDuoc && loaiTruTaDuoc.every(Boolean)) return ha(`tên hàng ghi "${doc.taDuoc}", bảng ghi "${loaiTruTaDuoc[0].trim()}"`);
  if (doc.dauHieuThuoc) return chan(`tên hàng có chữ "${doc.dauHieuThuoc}"`);
  // Tá dược là hàng của ngành dược: không có câu loại trừ trong dữ liệu của dòng bảng thì giữ mức chặn.
  if (doc.taDuoc) return chan(`tên hàng ghi "${doc.taDuoc}", ${khongHaTheoTen || 'dòng bảng của mã này không ghi loại trừ tá dược'}`);
  if (trungChat && !doc.congDungKhac) return chan(`tên hàng trùng "${trungChat}" ghi trong bảng`);
  if (doc.congDungKhac) return khongHaTheoTen ? chan(`tên hàng ghi "${doc.congDungKhac}" nhưng ${khongHaTheoTen}`) : ha(`tên hàng ghi "${doc.congDungKhac}"`);
  if (hep) return luuYTheoChat();
  return chan(doc.coTen ? 'tên hàng chưa nêu công dụng' : 'chưa rõ công dụng');
}

/**
 * classifyPolicy(rawCs, warnings, listings, nameMatches, opts) → { policyLines:[{text, level, rule, reasonVi}], policyLevel, hasActionablePolicy, reviewByName }
 * listings = hsListings (bảng danh mục oz-wiki-plhq) — đứng TRƯỚC các dòng cột cs.
 * nameMatches = matchPolicyByName (cờ theo tên) — đứng SAU bảng danh mục, trước cột cs.
 * opts.hs = mã HS 8 số (tuỳ chọn, truyền từ mapTaxRecord để đối chiếu bảng điều kiện của văn bản cột cs).
 */
function classifyPolicy(rawCs, warnings, listings = [], nameMatches = [], opts = {}) {
  const kd = opts.kdtv && opts.kdtv.thuocDien === false ? opts.kdtv : null;
  const tenKdtv = (loai) => (loai === 'KIEM_DICH_DONG_VAT' ? 'kiểm dịch động vật' : 'kiểm dịch thực vật');
  const byName = nameLines(nameMatches);
  const hangText = opts.hangText || '';
  const condition = opts.condition ?? opts.tinhTrang ?? null;
  const importPurpose = opts.importPurpose || null;
  const maHs = String(opts.hs || '').replace(/\D/g, '');
  const infoHs = maHs.length === 8 ? thongTinCayBieu(maHs) : null;
  const canCuHieuLucCs = trichDanHieuLucChinhSach();

  const moTaHepTheoSoHieu = new Map();
  const viDuHepCanDoiChieu = new Set();
  const bangRongKhongKhop = new Set();
  const bangRongGiuChan = new Set();
  const dsListingDaXuLy = listingLines(listings, { hangText, condition, importPurpose });
  if (batChinhSachMoTaHep() && Array.isArray(listings)) {
    const tongSoDongTheoVb = new Map();
    for (const l of listings) {
      if (!l || l.active === false || l.match?.level !== 'HS8') continue;
      const kvb = `${l.soHieu}|${l.loaiTacDong}`;
      tongSoDongTheoVb.set(kvb, (tongSoDongTheoVb.get(kvb) || 0) + (Number.isFinite(l.soDong) ? l.soDong : 1));
    }
    const conBlocking = new Set();
    for (const l of listings) {
      if (!l || l.active === false) continue;
      const rule = LISTING_RULES[l.loaiTacDong];
      const k = plhqKhoa(l.soHieu);
      // Dòng 09/2024/TT-BYT (loại KHAC) xét ở từng dòng cột chính sách, theo đúng phụ lục được dẫn (xetBangTheoCongDung).
      if (!rule || rule.level !== 'BLOCKING') continue;
      const tongSoDong = tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) || 1;
      const mh = phanTichMoTaHep(l, hangText, { tongSoDong });
      if (mh && !mh.khopHang) {
        if (!moTaHepTheoSoHieu.has(k)) moTaHepTheoSoHieu.set(k, new Set());
        moTaHepTheoSoHieu.get(k).add(mh.moTa);
        if (mh.canDoiChieuTenHang) viDuHepCanDoiChieu.add(k);
        if (mh.khongKhopDongNao) bangRongKhongKhop.add(k);
      } else {
        conBlocking.add(k);
        if (mh && mh.giuChanKhiImLang) bangRongGiuChan.add(k);
      }
    }
    for (const k of conBlocking) {
      moTaHepTheoSoHieu.delete(k);
      viDuHepCanDoiChieu.delete(k);
    }
  }

  const csHangState = String(hangText || '').trim() ? 'DA_KIEM_KHONG_AP_DUNG' : 'CHUA_KIEM';
  const rawPolicyLines = [
    ...dsListingDaXuLy.map((srcLine) => {
      const { flag, ...line } = srcLine;
      const mapped = (kd && line.soHieu === kd.canCu.soHieu && String(line.loaiTacDong || '').startsWith('KIEM_DICH'))
        ? {
          ...line,
          level: 'INFO',
          rule: 'LISTING_KDTV_SOAT_BANG',
          text: `Không thuộc diện ${tenKdtv(line.loaiTacDong)} — ${line.soHieu} liệt kê từng dòng, không có nhóm ${String(kd.maHs || '').slice(0, 6)}`,
          reasonVi: kd.lyDoVi,
        }
        : line;
      if (LISTING_CHI_HANG_CU.get(srcLine)) LISTING_CHI_HANG_CU.set(mapped, true);
      return mapped;
    }),
    ...byName,
    // Cột cs có dòng lặp nguyên văn (vd 33049920 "Mỹ phẩm XK, NK…" 2 lần) → giữ một.
    ...[...new Set(splitPolicyText(rawCs).map((t) => t.replace(/\*+$/, '').trim()))].map((rawText) => {
      const text = suaCoSo(rawText);
      const base = { text, ...levelOfLine(text) };
      if (kd && /kiem dich/.test(fold(text)) && /01\/2024\/tt-bnnptnt/.test(fold(text))) {
        return { ...base, level: 'INFO', rule: 'KDTV_SOAT_BANG', reasonVi: kd.lyDoVi };
      }
      // #3233: áp cho mọi mức dòng cột cs (kể cả NOTICE/INFO như 23/2019/QĐ-TTg, 01/2021/TT-BLĐTBXH, 04/2021/TT-BXD, 69/2018/NĐ-CP)
      // khi toàn bộ văn bản dẫn đã hết/tạm ngưng hiệu lực trong sổ tay oz-wiki-plhq.
      const ghiHet = csVanBanHetHieuLuc(text);
      if (ghiHet) {
        return {
          ...base,
          level: 'INFO',
          rule: 'CS_VB_HET_HIEU_LUC',
          canCuPhapLyCs: canCuHieuLucCs.tham_chieu,
          text: `${text} — ${ghiHet} (cần đối chiếu văn bản thay thế; theo sổ tay oz-wiki)`,
          reasonVi: `Văn bản được cột cs của biểu thuế trích dẫn đã hết hiệu lực: ${ghiHet}. Cần đối chiếu văn bản thay thế (${canCuHieuLucCs.tham_chieu}).`,
        };
      }
      if (base.level === 'BLOCKING' && batCanCuDaThay()) {
        const thay = canCuDaThay(text);
        if (thay) {
          const thayStr = thay.boi.length ? thay.boi.join(', ') : '';
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_CAN_CU_DA_THAY',
            canCuPhapLyCs: canCuHieuLucCs.tham_chieu,
            text: `Căn cứ cũ${thay.tuNgay ? `, đã được thay từ ${ngayVN(thay.tuNgay)}` : ''}${thayStr ? ` bởi ${thayStr}` : ''} — cần đối chiếu văn bản thay thế${thayStr ? `: ${thayStr}` : ''}: ${text}`,
            reasonVi: `Cột cs của biểu thuế còn dẫn căn cứ cũ hoặc đã được thay${thayStr ? ` bằng ${thayStr}` : ''}. Cần đối chiếu văn bản thay thế trước khi làm thủ tục (${canCuHieuLucCs.tham_chieu}).`,
            canCuDaThay: thay,
          };
        }
      }
      if (base.level === 'BLOCKING' && batChinhSachInDucTien() && IN_DUC_TIEN_CS_RE.test(fold(text))) {
        if (opts.hangText && HANG_IN_DUC_TIEN_RE.test(String(opts.hangText))) {
          return { ...base, doiChieuTenHang: 'DA_KIEM_KHOP' };
        }
        return {
          ...base,
          level: 'INFO',
          rule: 'CS_CO_SO_IN_DUC_TIEN',
          doiChieuTenHang: csHangState,
          dieuKienMoTa: VAN_BAN_IN_DUC_TIEN_NHNN.phamViVi,
          text: `${text} — chỉ khi hàng là: ${VAN_BAN_IN_DUC_TIEN_NHNN.phamViVi}`,
          reasonVi: `Thông tư ${VAN_BAN_IN_DUC_TIEN_NHNN.soHieu} (sửa đổi TT ${VAN_BAN_IN_DUC_TIEN_NHNN.suaDoi}) chỉ áp dụng cho ${VAN_BAN_IN_DUC_TIEN_NHNN.phamViVi}. Hàng hóa thương mại thông thường không thuộc diện phải xin giấy phép NHNN.`,
        };
      }
      if (base.rule === 'CONTROL' && base.level === 'BLOCKING' && batChinhSachMoTaHep() && infoHs) {
        const theoCongDung = xetBangTheoCongDung({ text, base, listings, hangText, maHs });
        if (theoCongDung) return theoCongDung;
      }
      if (base.level === 'BLOCKING' && batChinhSachMoTaHep() && moTaHepTheoSoHieu.size > 0) {
        const cites = trichSoHieu(text);
        if (cites.length > 0 && cites.every((c) => moTaHepTheoSoHieu.has(c.khoa))) {
          const tapMoTa = new Set();
          for (const c of cites) {
            for (const mt of (moTaHepTheoSoHieu.get(c.khoa) || [])) tapMoTa.add(mt);
          }
          const dieuKienMoTa = ghepMoTa(tapMoTa);
          const canDoiChieu = true;
          // Bảng rộng mà tên hàng không khớp dòng nào: chưa kiểm hàng thật, không ghi "không áp dụng".
          const khongKhop = cites.some((c) => bangRongKhongKhop.has(c.khoa));
          const trangThai = khongKhop ? 'CHUA_KIEM' : csHangState;
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_THEO_MO_TA_HEP',
            dieuKienMoTa,
            doiChieuTenHang: trangThai,
            canDoiChieuTenHang: true,
            text: `${text} — ${canDoiChieu ? 'cần đối chiếu tên hàng; ' : ''}chỉ khi hàng là: ${dieuKienMoTa}`,
            reasonVi: khongKhop
              ? `Bảng danh mục liệt kê nhiều loại sản phẩm cho mã này ("${dieuKienMoTa}"). Tên hàng không khớp mô tả nào trong danh mục; chưa kiểm hàng thật.`
              : `Bảng danh mục trên mã này chỉ áp dụng cho mô tả chuyên dụng hẹp ("${dieuKienMoTa}"). Hàng công nghiệp/thương mại thông thường không thuộc diện; đối chiếu L6: ${csHangState}.`,
          };
        }
      }
      if (base.rule === 'CONTROL' && base.level === 'BLOCKING' && batChinhSachMoTaHep() && infoHs && !IN_DUC_TIEN_CS_RE.test(fold(text))) {
        const cites = trichSoHieu(text);
        if (cites.some((c) => c.khoa === KHOA_MAT_MA_211)) {
          if (hangText && MAT_MA_HANG_RE.test(String(hangText))) {
            return { ...base, doiChieuTenHang: 'DA_KIEM_KHOP' };
          }
          if (!/mat\s+ma/.test(infoHs.treeTxt)) {
            const dkMatMa = 'Sản phẩm mật mã dân sự có chức năng mã hóa/giải mã, ký số theo 211/2025/NĐ-CP';
            return {
              ...base,
              level: 'NOTICE',
              rule: 'CS_THEO_MO_TA_HEP',
              dieuKienMoTa: dkMatMa,
              doiChieuTenHang: csHangState,
              text: `${text} — chỉ khi hàng là: ${dkMatMa}`,
              reasonVi: `Nghị định 211/2025/NĐ-CP chỉ áp dụng đối với sản phẩm mật mã dân sự; chưa khẳng định cần giấy phép với hàng mạng/in thông thường (đối chiếu L6: ${csHangState}).`,
            };
          }
        }
        const citesConBang = cites.filter((c) => coBangMa(c.khoa));
        if (cites.length === 0 || citesConBang.length === 0) {
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_CHUA_DOI_CHIEU_DIEU_KIEN',
            doiChieuTenHang: 'CHUA_CO_BANG_DIEU_KIEN',
            canCuPhapLyCs: canCuHieuLucCs.tham_chieu,
            text: `${text} — chưa đối chiếu điều kiện áp dụng (không khẳng định cần giấy phép)`,
            reasonVi: `Sổ đăng ký chưa có bảng mã điều kiện chi tiết cho văn bản dẫn trên dòng cột cs này (${canCuHieuLucCs.tham_chieu}); không khẳng định hàng phải xin giấy phép hay KTCN nếu chưa đối chiếu văn bản gốc.`,
          };
        }
        // Tất cả hoặc một số văn bản được dẫn có bảng danh mục: kiểm xem mã này có dòng áp dụng trên bảng đó không.
        const activeListings = (listings || []).filter((l) => l && l.active !== false);
        const coDongTrongBang = citesConBang.some((c) => activeListings.some((l) => plhqKhoa(l.soHieu) === c.khoa));
        // Bảng theo LOÀI (17/2023/TT-BNNPTNT): mọi dòng bảng của mã tự ghi "tự Thông tư không đặt thêm giấy phép mới", việc cấp phép theo loài. Có mã trong
        // bảng chưa nói hàng thuộc loài nào: lưu ý kèm điều kiện ghi ở bảng; tên hàng nêu loài nguy cấp, Phụ lục CITES thì chặn. Động vật sống (Chương 1)
        // giữ mức chặn dù tên hàng nói gì, như bản đang chạy. Tên hàng không đủ để ghi "đã kiểm": trạng thái luôn là chưa kiểm, kèm căn cứ.
        const dongDan = activeListings.filter((l) => cites.some((c) => c.khoa === plhqKhoa(l.soHieu)));
        if (coDongTrongBang && dongDan.every((l) => l.loaiTacDong === 'KHAC' && DK_KHONG_DAT_GIAY_PHEP_RE.test(l.dieuKien || ''))) {
          const dieuKienHang = (dongDan.map((l) => (String(l.dieuKien || '').match(/\(([^()]*mẫu\s+vật[^()]*)\)/iu) || [])[1]).find(Boolean) || 'mẫu vật của loài thuộc Phụ lục CITES').trim();
          const soHieuBang = dongDan.map((l) => l.soHieu).filter((x, i, m) => m.indexOf(x) === i).join(', ');
          const chuLoai = (String(hangText || '').replace(KHONG_THUOC_DIEN, ' ').match(CITES_HANG_RE) || [null])[0];
          if (String(maHs || '').startsWith(CHUONG_DONG_VAT_SONG)) {
            return { ...base, doiChieuTenHang: 'CHUA_KIEM', canDoiChieuTenHang: true, dieuKienMoTa: dieuKienHang, reasonVi: `Mã thuộc Chương 1 (động vật sống): hàng là chính con vật, chỉ còn thiếu tên loài. ${soHieuBang} là bảng đối chiếu mã theo loài. Giữ mức chặn; chưa kiểm được loài.` };
          }
          if (chuLoai) {
            return { ...base, doiChieuTenHang: 'CHUA_KIEM', canDoiChieuTenHang: true, dieuKienMoTa: dieuKienHang, reasonVi: `Tên hàng có chữ "${chuLoai}"; ${soHieuBang} là bảng đối chiếu mã theo loài. Giữ mức chặn; chưa kiểm được loài từ tên hàng.` };
          }
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_THEO_MO_TA_HEP',
            dieuKienMoTa: dieuKienHang,
            doiChieuTenHang: 'CHUA_KIEM',
            canDoiChieuTenHang: true,
            text: `${text} — cần đối chiếu tên hàng; chỉ khi hàng là: ${dieuKienHang}`,
            reasonVi: `${soHieuBang} tự ghi là bảng đối chiếu mã, không đặt thêm giấy phép; nghĩa vụ chỉ phát sinh khi hàng là ${dieuKienHang}. Tên hàng chưa nêu loài nên chưa kiểm.`,
          };
        }
        if (!coDongTrongBang) {
          // Vd: dòng cs dẫn 17/2023/TT-BNNPTNT (CITES) cho mã nông sản/thịt/gỗ thông thường không nằm trong phụ lục CITES theo mã HS.
          const laCites = cites.some((c) => c.khoa === KHOA_CITES_17) || /\bcites\b/iu.test(text);
          if (laCites && hangText && CITES_HANG_RE.test(String(hangText))) {
            return { ...base, doiChieuTenHang: 'DA_KIEM_KHOP' };
          }
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_CHUA_DOI_CHIEU_DIEU_KIEN',
            doiChieuTenHang: laCites ? csHangState : 'CHUA_CO_BANG_DIEU_KIEN',
            canCuPhapLyCs: canCuHieuLucCs.tham_chieu,
            text: `${text} — chưa đối chiếu điều kiện áp dụng (không thấy mã trong bảng danh mục hiệu lực của văn bản dẫn)`,
            reasonVi: `Văn bản ${citesConBang.map((c) => c.raw).join(', ')} đã có bảng mã trong sổ đăng ký nhưng không ghi mã ${maHs} ở dạng áp dụng toàn mã; cần đối chiếu đúng tên hàng/loài trước khi kết luận.`,
          };
        }
      }
      // Bảng rộng giữ mức chặn vì tên hàng im lặng: dòng cột chính sách dẫn cùng văn bản cũng ghi rõ là chưa kiểm.
      if (base.level === 'BLOCKING' && bangRongGiuChan.size > 0 && trichSoHieu(text).some((c) => bangRongGiuChan.has(c.khoa))) {
        return { ...base, doiChieuTenHang: 'CHUA_KIEM', canDoiChieuTenHang: true, reasonVi: `${base.reasonVi ? `${base.reasonVi} ` : ''}Bảng danh mục liệt kê nhiều loại sản phẩm cho mã này; chưa có tên hàng nên giữ mức chặn, chưa kiểm.` };
      }
      return base;
    }),
  ];
  const policyLines = sapXepPolicyLinesTheoTinhTrang(rawPolicyLines, hangText, { condition, importPurpose });
  let level = policyLines.reduce((acc, l) => (RANK[l.level] > RANK[acc] ? l.level : acc), 'NONE');
  // Cờ trong warnings CHỈ nâng mức khi đến từ bảng danh mục (listingDerived). Cờ do AI bóc chưa soát
  // không tự tạo BLOCKING (tax-mapper gỡ cờ không căn cứ).
  const w = warnings || {};
  if (w.listingDerived && (w.requiresLicense || w.requiresInspection || w.requiresQuarantine || w.dualUseControl)) level = 'BLOCKING';
  const reviewByName = byName.length > 0;
  return { policyLines, policyLevel: level, hasActionablePolicy: level === 'BLOCKING' || reviewByName, reviewByName };
}

module.exports = { classifyPolicy, levelOfLine, splitPolicyText, listingLines, nameLines, sapXepPolicyLinesTheoTinhTrang, thayTheToanBoVanBan, yChinhDieuKien, RULES, LISTING_RULES };
