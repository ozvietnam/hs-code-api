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
const { trichSoHieu, lookup: lookupVanBan, coBangMa, bangCua, evaluateStatusAt, hetHanChuaThay, khoa: plhqKhoa } = require('./plhq-registry');
const { VAN_BAN_IN_DUC_TIEN_NHNN, CAM_NHAP_THUOC_LA_MOI, NGHIA_VU_THEO_VAN_BAN, NGHIA_VU_THEO_MA_HS, trichDanHieuLucChinhSach } = require('./legal-basis');
const { normalizeCondition, mapBlockingLineToProcedureCode: maThuTuc } = require('./policy-procedures');
const { suaLoiGoCs, catTu } = require('./policy-rules');
const { syllables, STOPWORDS } = require('./vi-tokens');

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
    return { boi, tuNgay, ids: thay.map((i) => i.id), daXacNhan: thay.every((i) => i.relation === 'REPLACED') };
  } catch {
    return null;
  }
}
// L1 / #2709 & #3084: 4 công tắc không gọi LLM (doiQuyetDinhLLM: false) mặc định BẬT, giữ nút quay lui off/0/false/no.
const batCanCuDaThay = () => !/^(off|0|false|no)$/i.test(String(process.env.HS_CAN_CU_DA_THAY || '').trim());
const batChinhSachInDucTien = () => !/^(off|0|false|no)$/i.test(String(process.env.HS_CHINH_SACH_IN_DUC_TIEN || '').trim());
const IN_DUC_TIEN_CS_RE = /(?:07\/2023|38\/2018)\/tt-nhnn|co\s+so\s+in,\s*duc\s+tien/;
const HANG_IN_DUC_TIEN_RE = /(?:in|đúc)\s*tiền|giấy\s*in\s*tiền|mực\s*in\s*tiền|phôi\s*(?:kim\s*loại\s*)?đúc\s*tiền|cơ\s*sở\s*in\s*,?\s*đúc\s*tiền|ngân\s*hàng\s*nhà\s*nước|\bnhnn\b/iu;
/** Cột cs của Biểu gõ "TB y tế QSD cấp NK", nghĩa là CẤM nhập thiết bị y tế đã qua sử dụng; đọc nguyên văn thì hiểu ngược. */
const CS_Y_TE_CU_RE = /^TB\s+y\s+tế\s+QSD\s+cấp\s+NK/iu;
const TRAN_CAU = 200; // trợ lý của Cổng cắt `text` và `reasonVi` ở 200 ký tự
/** Mọi chữ hàng của bảng gộp vào dòng, để `inChuBang` kể ở cửa ra. Khoá Symbol nên không ra JSON. */
const CHU_BANG = Symbol('chu bang');
/** Dòng nói về nghĩa vụ có thể có mà máy chưa kết luận được cho mã. Chỉ cửa cho người đọc dùng, để mã thôi hiện như không có chính sách. */
const CHUA_KET_LUAN = Symbol('chua ket luan');
/** Chữ gốc của dòng lấy từ cột cs, để `doiChieuCotCs` biết dòng ấy dẫn văn bản nào. */
const TU_CS = Symbol('tu cs');
/** Trên kết quả của `classifyPolicy`: các dòng cột cs dẫn văn bản cũ mà bảng mới đã trả lời, không còn in như chưa kiểm. */
const DA_TRA_LOI = Symbol('da tra loi');
const laDongHanNgach = (l) => l.rule === 'TRADE_REMEDY_OR_QUOTA' && /hạn ngạch/iu.test(l.text);
/** Thuế chống bán phá giá, chống trợ cấp, tự vệ: tuỳ nước xuất xứ và nhà sản xuất, mã HS không cho biết. */
const laDongPhongVe = (l) => l.loaiTacDong === 'PHONG_VE_THUONG_MAI' || (l.rule === 'TRADE_REMEDY_OR_QUOTA' && !laDongHanNgach(l));
/** Lệnh cấm nhập khẩu có điều kiện mà máy chưa đối chiếu được với hàng (vd 119/2025/NĐ-CP Chỉ cấm khi dùng HCFC-22). */
const laDongCamCoDieuKien = (l) => l.rule === 'LISTING_CAM_NHAP_KHAU' && /^(?:Có thể: )?[Cc]ấm nhập khẩu có điều kiện(?![\p{L}\p{N}])/u.test(l.text || '');
/** Hoá chất chưa có mã CAS thì chưa đối chiếu được gì; đã có mã CAS thì lib/hoa-chat-nd24.js tự nói dòng nào phải xem. */
const laDongChuaKetLuan = (l) => Boolean(l[CHUA_KET_LUAN]) || l.rule === 'CS_CAN_CU_DA_THAY' || laDongPhongVe(l) || laDongHanNgach(l) || laDongCamCoDieuKien(l) || l.rule === 'CAS_CAN_XAC_MINH_MSDS';
/** Vì sao mã phải có chuyên viên xem, đọc từ các dòng đang bật. Có dòng tuỳ hàng thì câu đó đã bao cả dòng căn cứ cũ. */
function lyDoPhaiXem(lines) {
  const conLai = (Array.isArray(lines) ? lines : []).filter((l) => l.reviewByName && !laDongPhongVe(l) && !laDongHanNgach(l)); const hoaChat = conLai.filter((l) => /^CAS_/.test(l.rule || '')); const canCuCu = conLai.filter((l) => l.rule === 'CS_CAN_CU_DA_THAY');
  return { hoaChat: hoaChat.length > 0, tuyHang: conLai.length > hoaChat.length + canCuCu.length, canCuCu: canCuCu.length > 0 && conLai.length === hoaChat.length + canCuCu.length };
}
/** Dòng sổ ghi "…: Thuế CBPG chính thức đối với thép mạ (…) xuất xứ Trung Quốc (…) và Hàn Quốc (…) từ 14/08/2025": [biện pháp và hàng, các nước]. Không ghi như vậy thì rỗng. */
function bienPhapCuaSo(l) {
  if (l.loaiTacDong !== 'PHONG_VE_THUONG_MAI') return [];
  const chu = String(l.reasonVi).replace(/\([^()]*\)/gu, '').replace(/\s+/gu, ' ').replace(/ ,/g, ','); const moc = chu.indexOf(' xuất xứ '); const bienPhap = chu.slice(chu.lastIndexOf(': ', moc) + 2, moc);
  return moc > 0 && bienPhap.includes('đối với ') ? [bienPhap, chu.slice(moc + 9).split(/ từ \d|[;.]/u)[0]] : [];
}
const haDau = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const hoaDau = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const vietDu = (s) => haDau(s.replace(/CBPG/g, 'chống bán phá giá').replace(/CTC/g, 'chống trợ cấp').replace(/PVTM/g, 'phòng vệ thương mại').trim());
/**
 * Thuế phòng vệ, hạn ngạch của mã, mỗi quyết định một câu, đọc từ MỌI dòng: mã đã chặn vì lý do khác thì thuế vẫn còn đó. Chữ lấy ở dòng của sổ; cột cs chỉ nói thay khi sổ không có quyết định ấy,
 * vì cột cs viết nước bằng mã hai chữ (có chỗ sai: MA là Malaysia) và còn dẫn văn bản hạn ngạch cũ. `dong`: các dòng đã kể, để nơi khác không in lại.
 */
function dongThue(lines) {
  const ds = Array.isArray(lines) ? lines : []; const phongVe = []; const daKe = new Set(); const dongPhongVe = ds.filter(laDongPhongVe); const hanNgachCs = ds.filter(laDongHanNgach);
  for (const l of [...dongPhongVe].sort((a, b) => Boolean(b.soHieu) - Boolean(a.soHieu))) {
    const so = l.soHieu ? [plhqKhoa(l.soHieu)] : trichSoHieu(l.text).map((x) => x.khoa); if (so.some((x) => daKe.has(x))) continue;
    for (const x of so) daKe.add(x);
    const [bienPhap, nuoc] = bienPhapCuaSo(l); phongVe.push(bienPhap ? `${vietDu(bienPhap)} xuất xứ ${nuoc} (${l.soHieu})` : vietDu(l.text));
  }
  const cuaSo = hanNgachCs.length ? ds.filter((l) => l.soHieu && /hạn ngạch thuế quan nhập khẩu/iu.test(l.text)) : [];
  const hanNgach = (cuaSo.length ? cuaSo : hanNgachCs).map((l) => haDau([l.text.replace(/^Có thể:\s*/u, ''), l[CHU_BANG]?.tru].filter(Boolean).join('; ')));
  return { phongVe, hanNgach: [...new Set(hanNgach)], dong: [...dongPhongVe, ...hanNgachCs, ...cuaSo] };
}
const TRICH = 'trích, chưa hết';
const CO_TRU = 'có loại được trừ, phải đối chiếu bảng'; const RE_TRU = /^(?:(?:ngoại\s+|loại\s+)?trừ|không\s+bao\s+gồm|không\s+kể)(?!\p{L})\s*:?\s*/iu;
/**
 * Vế "Trừ …" ở điều kiện của dòng bảng là hàng ĐƯỢC TRỪ. Vế ghi mã HS chỉ nói với mã ấy, mã ghi cuối một chuỗi kể thì nói cho cả chuỗi: không dính mã đang tra thì bỏ.
 * Còn vế không rõ là hàng (ghi chú) thì không tách được, chỉ nói là có. Tên hàng đã nói thì không nhắc lại.
 */
function hangDuocTru(l, hs) {
  const ve = String(l.dieuKien || '').split(';').map((v) => v.trim()); const dau = ve.findIndex((v) => RE_TRU.test(v)); const ten = cacTu((l.tenHang || [l.moTa]).join(' ')).join(' ');
  if (dau < 0 || ten.includes(cacTu(ve[dau]).join(' '))) return '';
  const tru = []; let ma = null; let ro = true;
  for (const v of ve.slice(dau).reverse()) {
    ma = /mã HS:?\s*(\d[\d.,\s]*)/iu.exec(v)?.[1].replace(/\./g, '').match(/\d+/g) || ma;
    if (!ma || ma.some((m) => m.startsWith(hs) || hs.startsWith(m))) { tru.unshift(v.replace(RE_TRU, '')); ro = ro && Boolean(ma || RE_TRU.test(v)); }
    if (RE_TRU.test(v)) ma = null;
  }
  return tru.length ? (ro ? `trừ khi là: ${tru.join('; ')}` : CO_TRU) : '';
}
/**
 * Hàng mà bảng ghi: kể trọn khi vừa `cho` ký tự, không vừa thì chỉ nói bảng kê bao nhiêu mục. Không bao giờ kể một phần: người đọc sẽ tưởng hàng mình ngoài diện.
 * Bảng chỉ có một mục thì không có số để nói, mà một mục có thể gồm nhiều hàng (ống PE, PP, PVC của 39172300): in phần đầu và báo chưa hết ngay trước tên hàng.
 */
function keHang(ten, cho, dau = 'bảng ghi cho') {
  const dem = `bảng kê ${ten.length} mục, đối chiếu tên hàng`;
  const du = `${dau}: ${ten.join('; ')}`;
  if (du.length <= Math.max(cho, dem.length)) return du;
  return ten.length > 1 ? dem : `${dau} (${TRICH}): ${catTu(ten[0], Math.max(cho - dau.length - 21, 60))}`;
}
/** Tên hàng của bảng cho nơi có đủ chỗ: số mục đứng đầu vì bên nhận hay cắt đuôi. */
const keMuc = (ten) => `${ten.length > 1 ? `${ten.length} mục: ` : ''}${ghepMoTa(ten)}`;
/** Vế nói bảng ghi cho hàng nào, trừ hàng nào, để nối vào câu của dòng; câu đã có thì rỗng. */
function hangCuaBang(l) {
  const chu = l?.[CHU_BANG]; const ten = chu?.ten.length ? keMuc(chu.ten) : l?.dieuKienMoTa;
  return [ten && !l.text.includes(ten) ? `${chu?.dau || 'bảng ghi cho'}: ${ten}` : '', chu?.tru].filter(Boolean).join('; ');
}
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
// #3229: văn bản đã qua ngày hết hiệu lực mà sổ chưa có bảng mã của văn bản thay thì chưa có căn cứ để bỏ nghĩa vụ. Dòng bắt buộc của nó tính như còn áp dụng, câu ra kèm `cauHetHan`.
const cauHetHan = ({ ngay, boi, quanHe, phan, cho, thieuMa }) => {
  const het = `${phan || 'văn bản'} ghi hết hiệu lực${ngay ? ` từ ${ngayVN(ngay)}` : ''}`;
  const lyDo = !boi ? `${het}, sổ chưa có văn bản thay`
    : thieuMa ? `${boi} đã thay phần này nhưng bảng mới không ghi mã này`
      : cho ? `${het}, văn bản thay ${boi} hiện không có hiệu lực`
        : `${phan || 'văn bản'} đã ${quanHe === 'bai_bo' ? `bị ${boi} bãi bỏ` : `được ${boi} thay thế`}, sổ chưa có bảng mã của văn bản đó`;
  return `${lyDo}; phải kiểm lại trước khi nhập`;
};
const laDongBatBuoc = (l) => LISTING_RULES[l?.loaiTacDong]?.level === 'BLOCKING';
/** `rawCs`: cột cs của mã. Cột này dẫn chính văn bản đó mà chỉ nói xuất khẩu ("Mã HS thóc, gạo XK") thì dòng bảng không phải nghĩa vụ nhập khẩu: để rơi. */
function giuDongHetHan(ds, rawCs = '') {
  const cot = splitPolicyText(rawCs).map((t) => ({ vb: trichSoHieu(t).map((c) => c.khoa), xuat: levelOfLine(t).rule === 'EXPORT_ONLY' }));
  return (Array.isArray(ds) ? ds : []).map((l) => {
    if (!l?.hetHanChuaThay || !laDongBatBuoc(l)) return l;
    const cung = cot.filter((c) => c.vb.includes(plhqKhoa(l.soHieu)));
    // Mã đã có dòng cùng loại đang áp dụng của văn bản khác thì dòng cũ không nói thêm gì.
    const daCo = l.hetHanChuaThay.thieuMa && ds.some((x) => x.active !== false && x.loaiTacDong === l.loaiTacDong && x.soHieu !== l.soHieu);
    return daCo || (cung.length && cung.every((c) => c.xuat)) ? { ...l, hetHanChuaThay: null } : { ...l, active: true };
  });
}
/** Như trên cho dòng cột cs: null khi còn dẫn văn bản đang sống, hoặc khi mọi dòng bảng của mã này đã có bảng mã khác thay. */
function csHetHanChuaThay(text, listings) {
  let kq = null;
  for (const { khoa } of trichSoHieu(text)) {
    const d = lookupVanBan(khoa);
    const han = d && hetHanChuaThay(khoa);
    if (d && !han && !['HET_HIEU_LUC', 'TAM_NGUNG_HIEU_LUC'].includes(d.tinhTrang)) return null;
    const dong = listings.filter((l) => laDongBatBuoc(l) && plhqKhoa(l.soHieu) === khoa).map((l) => ({ ...l, hetHanChuaThay: l.hetHanChuaThay?.thieuMa ? null : l.hetHanChuaThay }));
    if (han) kq ||= dong.length ? dong.find((l) => l.hetHanChuaThay)?.hetHanChuaThay : han;
  }
  return kq;
}
const TAM_NGUNG_TNTX = /(?<![\p{L}\p{N}])(?:tạm\s+ngừng|cấm)\s+(?:hoạt\s+động\s+)?kinh\s+doanh\s+tạm\s+nhập/iu;
const CAM_KINH_DOANH_TNTX = /(?<![\p{L}\p{N}])cấm\s+(?:hoạt\s+động\s+)?kinh\s+doanh\s+tạm\s+nhập/iu;
const CO_CAM_NK_RE = /(?<![\p{L}\p{N}])cấm\s+nhập\s+khẩu(?![\p{L}\p{N}])/iu;
const PHU_DINH_TRUOC_RE = /(?:^|[\s,.;:()–-])(?:không(?:\s+(?:bị|thuộc\s+diện|phải|còn|áp\s+dụng(?:\s+lệnh)?))?|chưa|miễn)\s*$/iu;

function coCumKhongPhuDinh(text, re) {
  const s = String(text || '');
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let m;
  while ((m = g.exec(s)) !== null) {
    const truoc = s.slice(Math.max(0, m.index - 40), m.index);
    if (!PHU_DINH_TRUOC_RE.test(truoc)) return true;
  }
  return false;
}

const CHI_CAM_SAU_RE = /([;.:])\s*(chỉ\s+(?:áp\s+dụng|cấm)\s+(.+))/iu;
const CAM_DAU_RE = /^\s*(chỉ\s+(?:áp\s+dụng|cấm)\s+.+)/iu;
const BO_NGOAC_DAN_CHIEU_RE = /(?:^|(?<!\s))\s*\([^()]*(?:Mục|Phụ lục|Khoản|Điều|NĐ|TT-|QĐ-|đối chiếu)[^()]*\)\s*$/iu;

/** Tách điều kiện thu hẹp phạm vi cấm ("Chỉ cấm…" / "Chỉ áp dụng…") ở đầu câu hoặc sau dấu `;` `.` `:`. */
function tachDieuKienChiCam(cond, { prefixOnly = false } = {}) {
  const mDau = CAM_DAU_RE.exec(cond);
  if (mDau) {
    return { camCoDieuKien: true, camDau: true, camSau: false, phamViCam: '', cauDieuKien: mDau[1].trim() };
  }
  const mSau = CHI_CAM_SAU_RE.exec(cond);
  if (!mSau) return { camCoDieuKien: false, camDau: false, camSau: false, phamViCam: '', cauDieuKien: '' };
  const sep = mSau[1];
  const cauDayDu = mSau[2].trim();
  if (sep === ':') {
    return { camCoDieuKien: true, camDau: true, camSau: false, phamViCam: '', cauDieuKien: cauDayDu };
  }
  const mLoai = /^chỉ\s+(?:áp\s+dụng|cấm)\s+(?:(?:đối\s+với|cho)\s+)?(.+)/iu.exec(cauDayDu);
  const phanLoai = String(mLoai?.[1] || '').replace(BO_NGOAC_DAN_CHIEU_RE, '').trim();
  const laMenhDe = /^(?:khi|nếu|trường\s+hợp|sản\s+xuất|nhập\s+khẩu)(?![\p{L}\p{N}])/iu.test(phanLoai);
  if (!laMenhDe) {
    if (prefixOnly) return { camCoDieuKien: false, camDau: false, camSau: false, phamViCam: '', cauDieuKien: '' };
    return { camCoDieuKien: true, camDau: false, camSau: true, phamViCam: phanLoai, cauDieuKien: '' };
  }
  return { camCoDieuKien: true, camDau: true, camSau: false, phamViCam: '', cauDieuKien: cauDayDu };
}

/** Tách dòng tạm ngừng / cấm kinh doanh tạm nhập tái xuất (chặn TNTX, không hạ dòng có "cấm nhập khẩu"). */
function phanLoaiTntxListing(l, cond) {
  const hay = l.loaiTacDong === 'CAM_NHAP_KHAU' ? `${l.ten || ''} ${cond}` : (l.loaiTacDong === 'KHAC' ? cond : '');
  if (!hay) return { tamNgungTntx: false, camKdTntx: false, phamViTntx: '' };
  if (l.loaiTacDong === 'CAM_NHAP_KHAU' && coCumKhongPhuDinh(cond || l.ten || '', CO_CAM_NK_RE)) {
    return { tamNgungTntx: false, camKdTntx: false, phamViTntx: '' };
  }
  const tamNgungTntx = coCumKhongPhuDinh(hay, TAM_NGUNG_TNTX);
  const camKdTntx = tamNgungTntx && coCumKhongPhuDinh(hay, CAM_KINH_DOANH_TNTX);
  const mSau = camKdTntx ? CHI_CAM_SAU_RE.exec(cond) : null;
  const phamViTntx = mSau
    ? String(mSau[3] || '')
      .replace(/^(?:đối\s+với|cho)\s+/iu, '')
      .replace(/(?:^|(?<!\s))\s*\((?:tên\s+hóa\s+học|công\s+thức|xem\s+mục|Mục|Phụ\s+lục|Khoản|Điều|NĐ|TT-|QĐ-|đối\s+chiếu).*$/iu, '')
      .trim()
    : '';
  return { tamNgungTntx, camKdTntx, phamViTntx };
}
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
const CITES_HANG_RE = /\bcites\b|nguy\s*cấp|quý\s*hiếm|hoang\s*dã|phụ\s*lục\s*(?:i|ii|iii|1|2|3)\b|gỗ\s*(?:trắc|hương|cẩm\s*lai|sưa|gụ)|ngà\s*voi|sừng\s*tê\s*giác/iu;

// Điều kiện đọc từ chữ của chính dòng bảng (#3229).
const DIEU_KIEN_BANG_RE = /hàng\s+đa\s+mục\s+đích\s+chỉ\s+áp\s+luật\s+dược\s+khi\s+(làm\s+thuốc\/nguyên\s+liệu\s+làm\s+thuốc)|^(dược\s+liệu)\s+—|chức\s+năng\s+(an\s+toàn\s+thông\s+tin\s+mạng)|chỉ\s+áp\s+(?:khi|với)\s+([^;]*thực\s+phẩm[^;]*)/iu;
/** Điều kiện áp dụng do dòng bảng tự ghi; không ghi thì null. */
const dieuKienCuaDong = (l) => (String(l?.dieuKien || '').match(DIEU_KIEN_BANG_RE) || []).slice(1).find(Boolean)?.toLowerCase() || null;
/** Tên ghi ở các dòng bảng, bỏ phần dạng bào chế đứng sau " — ". */
const tenTrongBang = (l) => (l.moTaMau?.length ? l.moTaMau : [l.moTa]).map((m) => String(m || '').split(' — ')[0].trim());

/** Dòng bảng mã theo loài (17/2023/TT-BNNPTNT) ghi "việc cấm … nhập khẩu thương mại hoặc cấp giấy phép CITES áp dụng theo <văn bản>" → văn bản đó; không phải thì null. */
const vanBanCites = (l) => (String(l?.dieuKien || '').match(/nhập\s+khẩu\s+thương\s+mại\s+hoặc\s+cấp\s+giấy\s+phép\s+CITES\s+áp\s+dụng\s+theo\s+(\S+)/iu) || [])[1] || null;
// Chương 1: hàng là chính con vật nên phải biết loài trước khi nhập, giữ mức chặn. Chương khác loài chỉ là đặc điểm của vật liệu (ghế gỗ, túi da): lưu ý, trừ khi chính dòng Biểu nêu đích danh chi/loài mà bảng CITES ghi (cả mã thuộc loài/chi đó).
const mucCites = (hs, citesCaMa = null) => (String(hs || '').startsWith('01') || citesCaMa ? 'BLOCKING' : 'NOTICE');

const _citesGioiHanRe = /chỉ\s+áp\s+dụng\s+đối\s+với|ngoài\s+phạm\s+vi\s+CITES|\([^)]*(?:Nga|Nepal|Ecuador|Pakistan|Brazil|Peru|Bolivia|Chile|Colombia|quần\s*thể)/iu;
/** Nếu tên dòng Biểu (từ cấp 4 số trở xuống) nêu đích danh một loài hoặc cả chi mà bảng 17/2023/TT-BNNPTNT áp CITES không giới hạn xuất xứ → tên chi/loài khớp; ngược lại null. */
function caMaLaLoaiCites(hs, listings) {
  const ma = String(hs || '');
  const list = (Array.isArray(listings) ? listings : []).filter(
    (l) => l && l.active !== false && (!l.match?.level || l.match.level === 'HS8') && vanBanCites(l) && /\bcites\b/iu.test(l.nhom || ''),
  );
  if (!ma || !list.length) return null;
  let treeHeading = '';
  try {
    const T = require('./hs-tree.js');
    const arr = [];
    for (let id = ma, i = 0; id && id.length >= 4 && i < 10; i += 1) {
      const n = T.nodeOf(id);
      if (n?.tenVi) arr.push(n.tenVi);
      id = T.chaTang(id);
    }
    treeHeading = arr.join(' | ');
  } catch { return null; }
  if (!treeHeading) return null;
  const gens = [...new Set([...treeHeading.matchAll(/\b([A-Z][a-z]{2,})\s+spp\.?/g)].map((m) => m[1]))];
  const species = [...new Set([...treeHeading.matchAll(/\b([A-Z][a-z]{2,})\s+([a-z]{3,})\b/g)].filter((m) => m[2] !== 'spp').map((m) => m[0]))];
  if (!gens.length && !species.length) return null;
  for (const l of list) {
    const right = String(l.moTa || '').split('—')[1] || '';
    if (!right || _citesGioiHanRe.test(right)) continue;
    const hitSp = species.find((sp) => new RegExp(`\\b${sp}\\b`, 'i').test(right));
    if (hitSp) return hitSp;
    const rightBinomials = [...new Set([...right.matchAll(/\b([A-Z][a-z]{2,}\s+[a-z]{3,})\b/g)].map((m) => m[1]).filter((x) => !x.endsWith(' spp')))];
    const hitGen = gens.find((g) => (
      new RegExp(`\\b${g}\\s+spp\\.`, 'i').test(right)
      || (rightBinomials.length >= 2 && rightBinomials.every((b) => b.startsWith(`${g} `)))
    ));
    if (hitGen) return `${hitGen} spp.`;
  }
  return null;
}

const boThuocNhuom = (s) => String(s || '').replace(/thuốc\s+(?:nhuộm|màu|nổ|trừ|thử)/giu, ' ');
const LAM_THUOC_RE = new RegExp(`${DUOC_RE.source}|dược\\s*(?:dụng|điển)|\\b(?:usp|pharma[a-z]*)\\b`, 'iu');
const LAM_THUC_PHAM_RE = new RegExp(`${THUC_PHAM_RE.source}|${THUC_PHAM_TIEP_XUC_RE.source}|\\bfood\\b|\\be\\d{3}[a-z]?\\b`, 'iu');
// Cách khách nói làm thuốc, làm thực phẩm, so trên chữ đã bỏ dấu nên khách gõ không dấu cũng nhận. Không có "duoc dung": "được dùng" bỏ dấu cũng ra vậy.
const KHAI_LAM_THUOC_RE = /\bduoc\s+(?:pham|chat|lieu|dien)\b|\b(?:nguyen\s+lieu|nha\s+may|ta)\s+duoc\b|\b(?:lam|san\s+xuat|bao\s+che)\s+thuoc\b(?!\s+(?:nhuom|mau|no|tru|thu(?!\s+y)|la|bvtv|bao\s+ve))|\by\s+te\b|\bbenh\s+vien\b|\b(?:usp|bp|jp|ep|chp)\s*(?:\d{2,4}|grade)\b|\bph\.?\s*eur\b|\bexcipients?\b|\bmedicin|\bapi\b|[药藥]/u;
const KHAI_LAM_THUC_PHAM_RE = /\bthuc\s+pham\b|\blam\s+banh\b|\bdo\s+uong\b|\bnuoc\s+(?:uong|mam|giai\s+khat)\b|\bche\s+bien\s+(?:thit|ca|sua)\b|\b(?:xuc\s+xich|lap\s+xuong|gio\s+(?:cha|lua)|thit\s+nguoi)\b|\bsan\s+xuat\s+(?:sua|bia|banh|mi)\b|\bnha\s+may\s+bia\b|\btay\s+trang\s+duong\b|\bedible\b|\bfcc\b|食/u;
/** Tên hàng có đủ chữ của một chất bảng ghi đích danh, và chất đó hẹp hơn dòng Biểu (Simethicone trong dòng "Dạng phân tán"). */
function laChatTrongBang(dong, hang, info) {
  const h = moRongDongNghia(hang).replace(/\bmethylene?\s+blue\b/g, 'xanh methylen');
  return dong.some((l) => tenTrongBang(l).some((ten) => {
    const tu = (fold(ten.replace(/\([^()]*\)/g, ' ')).match(/[a-z]{3,}/g) || []).map((w) => w.replace(/e$/, ''));
    return tu.some((w) => !info.treeTxt.includes(w)) && tu.every((w) => h.includes(w));
  }));
}
/**
 * Mức của dòng mà các dòng bảng (`dong`) đều ghi chỉ áp khi làm thuốc, dược liệu hay thực phẩm (`dk`). Hoá chất, khoáng vật, nhựa dùng được nhiều việc (iot, soda, than hoạt tính):
 * mã không cho biết hàng dùng để làm gì, nên là lưu ý phải hỏi. Vẫn chặn khi:
 * - chương 1–24, 29, 30 (nông sản, thực phẩm, hoạt chất, thuốc), dòng "Loại khác", dụng cụ đựng thực phẩm;
 * - Danh mục 1–6 của 09/2024/TT-BYT (chất độc, gây nghiện, hướng thần, tiền chất, chất cấm, phóng xạ);
 * - dòng Biểu hoặc tên hàng đã nói công dụng đó, hoặc tên hàng là chất bảng ghi đích danh. Chương 25–31 dòng Biểu chính là chất đó, tên chất không nói được công dụng.
 */
function mucTheoCongDung(dong, hs, dk, chuCs, hang) {
  const ch = Number(String(hs || '').slice(0, 2));
  const lam = /thực phẩm/u.test(dk) ? LAM_THUC_PHAM_RE : dk === 'dược liệu' ? DUOC_LIEU_RE : LAM_THUOC_RE;
  if (!/làm thuốc|dược liệu|làm thực phẩm/u.test(dk) || ch < 25 || ch === 29 || ch === 30 || laDongChung(hs)) return 'BLOCKING';
  if (/09\/2024\/TT-BYT-DM[1-6](?!\d)/u.test(chuCs) || dong.some((l) => /^Danh mục [1-6]$/u.test(l.phuLuc || ''))) return 'BLOCKING';
  const info = thongTinCayBieu(hs);
  if ([info.treeVi, hang].some((s) => lam.test(boThuocNhuom(s)))) return 'BLOCKING';
  if ((/thực phẩm/u.test(dk) ? KHAI_LAM_THUC_PHAM_RE : KHAI_LAM_THUOC_RE).test(fold(hang))) return 'BLOCKING';
  return hang && !/thực phẩm/u.test(dk) && (ch > 31 || dk === 'dược liệu') && laChatTrongBang(dong, hang, info) ? 'BLOCKING' : 'NOTICE';
}
const HOI_CONG_DUNG = 'cần biết hàng dùng để làm gì';
const canBietCongDung = (dk) => `${HOI_CONG_DUNG}, chỉ khi hàng ${dk === 'dược liệu' ? 'làm dược liệu' : dk}`;
/**
 * Tối đa ba tên loài tiếng Việt ghi ở các dòng bảng: "… gồm: Latin (tên Việt); …" hoặc "Loài: Latin/tên Việt (phạm vi)"; tên cả bộ, họ, giống ("Các loài…") đứng trước.
 * Phạm vi nước, câu "chỉ áp dụng…" sau tên được giữ nguyên; bảng cắt mất câu đó ("Các loài thuộc bộ Vẹt…") thì nói là có điều kiện ghi ở bảng. Chỉ bỏ câu "trừ các loài ở
 * Phụ lục I": loài đó vẫn thuộc CITES, ở dòng khác của bảng.
 */
function loaiViDu(dong) {
  const ten = dong.flatMap((l) => {
    const m = String(l.moTa || '').match(/(Loài|gồm):\s*(.+)$/u);
    if (!m) return [];
    if (m[1] === 'Loài') return [(m[2].match(/(?:[^/()]|\((?:[^()]|\([^()]*\))*\))+$/u) || [''])[0].replace(/\s*\(trừ (?![^()]*không)[^()]*\)/iu, '').replace(/…$/u, ' (kèm điều kiện ghi ở bảng)')];
    return m[2].split(/;\s*/).map((x) => (x.match(/\(((?:[^()]|\([^()]*\))*)\)$/u) || [])[1]);
  });
  const rong = (x) => (/^(?:tất cả )?các loài/iu.test(x) ? 0 : 1);
  const ds = [...new Set(ten.filter((x) => /[à-ỹđ]/iu.test(x || '') && !x.includes('…')).map((x) => x.trim()))];
  // Cùng tên mà có dòng ghi phạm vi thì lấy dòng ghi phạm vi.
  return ds.filter((x) => !ds.some((y) => y.startsWith(`${x} (`))).sort((a, b) => rong(a) - rong(b)).slice(0, 3).join(', ');
}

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
  // Sạc Qi, MagSafe, wireless, cảm ứng là sạc không dây. "Bộ sạc cho loa wireless", "củ sạc nhanh màn hình cảm ứng" thì không: chữ đó nói về món khác.
  [/\bsac(?:[^a-z0-9;]+[a-z0-9]+){0,8}?[^a-z0-9;]+(?:qi\d*|magsafe)\b|\b(?:qi\d*|magsafe)(?:[^a-z0-9;]+[a-z0-9]+){0,4}?[^a-z0-9;]+sac\b/g, 'khong day'],
  [/\bsac(?:[^a-z0-9;]+(?!cho\b|cua\b|man\b|den\b|loa\b|chuot\b|kem\b)[a-z0-9]+){0,6}?[^a-z0-9;]+(?:wireless|cam\s+ung|khong-day|ko\s+day|k\s+day)\b/g, 'khong day'],
  [/\bromooc\b|\bro-mooc\b/g, 'ro mooc'],
  [/\bbon\s+tieu\b/g, 'nu'],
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
  // "… và các loại vàng khác": bảng gom hết phần còn lại, không phải mô tả hẹp.
  if (!laMoTaCuThe(moTa) || /\svà\s+các\s+loại\s+\p{L}+\s+khác(?!\p{L})/iu.test(moTa)) return null;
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
  if (clauses.some((c) => c.every((w) => info.treeSet.has(w)))) return null;
  return { loai: 'mo_ta_hep', cacVe: rawClauses };
}

/**
 * Tên hàng có chữ phân biệt của một vế điều kiện không. Chữ phân biệt: chữ của vế mà tên dòng biểu và các dòng cha không có, trừ chữ chung (STOP_SO_MO_TA).
 * Vế chỉ còn một chữ như thế ("sạc" của "Thiết bị sạc không dây", "dán" của "Keo dán gỗ") thì phần bị bỏ đứng ngay sau nó tới hết vế mới là chỗ phân biệt: tên hàng
 * phải có cả phần đó. Tên khoa học, tên thương phẩm dài hơn âm tiết dài nhất của tiếng Việt (nghiêng, 7 chữ cái) thì một mình đã đủ.
 * Tên hàng đi vào bằng `hang`: { chu: đã bỏ dấu, rong: thêm tên gọi khác, tu: tập từ }. Dò nằm giữa chữ thì chỉ dò `chu`: "hydroxit" có thêm "hydroxide", dò `rong` là khớp nhầm.
 */
function khopVe(ve, hang, info) {
  const u = tachTuThucChat(ve).filter((w) => !info.treeSet.has(w));
  if (!u.length) return false;
  if (u.length > 1) return u.filter((w) => hang.tu.has(w) || hang.chu.includes(w)).length >= (u.length === 2 ? 2 : Math.max(2, Math.ceil((u.length * 2) / 3)));
  const co = (chu) => new RegExp(`(?<![a-z])${chu.replace(/ /g, '\\s+')}s?(?![a-z])`).test(hang.rong);
  if (!co(u[0])) return false;
  const sau = u[0].length > 7 ? null : new RegExp(`(?<![a-z])${u[0]}((?:\\s+[a-z]+){1,3})\\s*(?:$|[^\\sa-z0-9])`).exec(fold(luocChuThichPhu(ve)));
  const duoi = sau ? sau[1].trim().split(/\s+/) : [];
  return !duoi.length || duoi.some((w) => info.treeSet.has(w)) || co(duoi.join(' '));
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
  const tenHang = { chu: fold(hang), rong: moRongDongNghia(hang), tu: new Set(tachTuThucChat(hang)) };
  if (Number.isFinite(l.soDong) && l.soDong <= 3) {
    const kws = trichTuKhoaMoTaHep(l).filter((kw) => {
      const k = fold(kw);
      return k.length >= 2 && ![...info.treeSet].includes(k) && !info.treeTxt.includes(k);
    });
    if (kws.some((kw) => khopTuKhoa(hang, kw))) return true;
  }
  if ((loaiHep?.cacVe || []).some((ve) => khopVe(ve, tenHang, info))) return true;
  return (Array.isArray(l.moTaMau) ? l.moTaMau : []).filter((mt) => mt && mt !== moTa && laMoTaCuThe(mt)).some((mt) => {
    const cl = luocChuThichPhu(mt);
    const body = cl.includes(':') ? cl.split(':').slice(1).join(':') : cl;
    return (tachTuThucChat(body).length > 0 ? body : cl).split(/\s*;\s*/).some((ve) => khopVe(ve, tenHang, info));
  });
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
  if (tongSoDong >= 15 && (loaiHep === 'attt_mang' || loaiHep.loai === 'mo_ta_hep')) return null;
  if (loaiHep === 'y_te' && !batNhanThietBiYTe()) return null;
  if (loaiHep !== 'y_te' && !batChinhSachMoTaHep()) return null;

  const hang = String(hangText || '').trim();
  const khopHang = hang ? khopMoTaDanhMucHep(l, loaiHep, hang, info) : false;
  const trangThaiDoiChieu = khopHang ? 'DA_KIEM_KHOP' : 'CHUA_KIEM'; // tên không khớp chưa phải là đã kiểm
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
  };
}

/** Bảng chỉ chép lại chữ của biểu thuế (tên dòng, tên nhóm và các bậc giữa): lấy đi đủ số từ của các nút trên đường dẫn của mã thì mục nào cũng hết chữ. Không xét thứ tự từ vì bảng bóc từ PDF hay lộn dòng. */
const cacTu = (s) => s.normalize('NFKC').toLowerCase().replace(/\((?:sen|\d)\)/g, ' ').match(/[\p{L}\p{N}]+/gu) || [];
function chiChepBieu(ten, ma) {
  const nut = thongTinCayBieu(ma).treeVi.split(' | ').map(cacTu).sort((a, b) => b.length - a.length);
  return ten.every((chu) => {
    let con = cacTu(chu);
    for (const n of nut) {
      const thu = [...con];
      if (n.every((tu) => thu.includes(tu) && thu.splice(thu.indexOf(tu), 1))) con = thu;
    }
    return !con.length;
  });
}

const NGHIA_VU_KHAC_RE = /^(?:(?:mặt )?hàng(?: h[oó]a| nhập khẩu)* (?:phải|thuộc danh mục|được nhập khẩu) |chỉ áp khi xuất khẩu)/iu;
/** Câu nghĩa vụ mà mọi mục của một văn bản cùng ghi ở điều kiện ("hàng nhập khẩu phải làm thủ tục hải quan tại cửa khẩu nhập"). Các mục ghi khác nhau, hoặc có mục không ghi, thì rỗng. */
function cauNghiaVu(muc) {
  const cau = new Set(muc.map((l) => (String(l.dieuKien || '').split(/;\s*/).find((v) => NGHIA_VU_KHAC_RE.test(v)) || '').split(/ theo Điều | \(|: /)[0]));
  return cau.size === 1 ? [...cau][0] : '';
}
/** listingLines(listings, { hangText, condition, importPurpose }) — hangText = tên hàng + công dụng bên gọi gửi (tuỳ chọn). */
function listingLines(listings, { hangText = '', condition = null, importPurpose = null, choNguoiDoc = false, hs = '' } = {}) {
  const out = [];
  const seen = new Set();
  const chuBang = new Map(); // khoá dòng → chữ hàng của mọi mục bảng gộp vào dòng đó, kể cả "Loại khác"
  const truBang = new Map(); // khoá dòng → hàng được trừ, của từng mục bảng
  const all = giuDongHetHan(listings);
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
    const { tamNgungTntx, camKdTntx, phamViTntx } = phanLoaiTntxListing(l, cond);
    const camChiQsd = laCam && !tamNgungTntx && /qua s[uử] d[uụ]ng|QSD/i.test(cond);
    const prefixOnly = Boolean(l.match?.level && l.match.level !== 'HS8');
    const { camCoDieuKien } = laCam && !camChiQsd && !tamNgungTntx
      ? tachDieuKienChiCam(cond, { prefixOnly })
      : { camCoDieuKien: false };
    const hanNgach = l.loaiTacDong === 'GIAY_PHEP' && /^\s*hạn\s+ngạch\s+thuế\s+quan/iu.test(cond);
    const tongSoDong = tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) || 1;
    const hepInfo = rule.level === 'BLOCKING' ? phanTichMoTaHep(l, hangText, { tongSoDong }) : null;
    const haDoHep = Boolean(hepInfo && !hepInfo.khopHang);
    const loaiNhan = camCoDieuKien ? cond : camKdTntx && phamViTntx ? phamViTntx : hanNgach ? 'hn' : haDoHep ? `mh:${hepInfo.nhom}` : '';
    const key = `${l.soHieu}|${l.loaiTacDong}|${l.mucRuiRo || ''}|${l.anhXaThamKhao ? 'm' : l.match?.level === 'HS8' ? 8 : 'p'}|${loaiNhan}`;
    if (hepInfo) {
      const prevSt = trangThaiTheoKey.get(key);
      if (hepInfo.khopHang || !prevSt) trangThaiTheoKey.set(key, hepInfo.doiChieuTenHang);
    }
    chuBang.set(key, new Set([...(chuBang.get(key) || []), ...(l.tenHang || [l.moTa]).map((m) => String(m || '').trim()).filter(Boolean)]));
    truBang.set(key, [...(truBang.get(key) || []), hangDuocTru(l, hs)]);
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
    // Văn bản chỉ TẠM NGỪNG hoặc CẤM kinh doanh tạm nhập – tái xuất – chuyển khẩu (vd 18/2024/TT-BCT, 41/2026/TT-BCT,
    // NĐ 292/2026/NĐ-CP Phụ lục V) KHÔNG cấm nhập khẩu để dùng trong nước → không được hiện "Cấm nhập khẩu", giữ mức INFO.
    const { tamNgungTntx, camKdTntx, phamViTntx } = phanLoaiTntxListing(l, cond);
    // Cấm nhập chỉ cho hàng ĐÃ QUA SỬ DỤNG → NOTICE + nhãn nói rõ phạm vi (tránh khách đọc thành lệnh cấm hàng mới).
    const camChiQsd = laCam && !tamNgungTntx && /qua s[uử] d[uụ]ng|QSD/i.test(cond);
    // Lệnh cấm chỉ cho một loại trong mã ("Chỉ áp dụng…", "Chỉ cấm khi…" hoặc sau `;` `.` `:`) → Lưu ý kèm điều kiện, không chặn cả mã.
    const prefixOnly = Boolean(l.match?.level && l.match.level !== 'HS8');
    const { camCoDieuKien, camDau, camSau, phamViCam, cauDieuKien } = laCam && !camChiQsd && !tamNgungTntx
      ? tachDieuKienChiCam(cond, { prefixOnly })
      : { camCoDieuKien: false, camDau: false, camSau: false, phamViCam: '', cauDieuKien: '' };
    // Hạn ngạch thuế quan: ngoài hạn ngạch vẫn nhập được (thuế khác) → không phải "phải có giấy phép".
    const hanNgach = l.loaiTacDong === 'GIAY_PHEP' && /^\s*hạn\s+ngạch\s+thuế\s+quan/iu.test(cond);
    const tongSoDong = tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) || 1;
    // Bảng "Danh mục liên quan" có ghi nghĩa vụ thành câu thì cửa cho người đọc nói câu đó. Nghĩa vụ phải làm mà bảng chỉ ghi theo tên hàng thì chuyên viên phải xem.
    const nghiaVu = choNguoiDoc && l.loaiTacDong === 'KHAC' ? cauNghiaVu(all.filter((x) => x && x.active !== false && x.loaiTacDong === 'KHAC' && x.soHieu === l.soHieu)) : '';
    const mucNghiaVu = /^(?:mặt )?hàng /iu.test(nghiaVu) && levelOfLine(nghiaVu).level;
    if (mucNghiaVu) level = mucNghiaVu === 'BLOCKING' ? 'NOTICE' : mucNghiaVu;
    const hepInfo = level === 'BLOCKING' ? phanTichMoTaHep(l, hangText, { tongSoDong }) : null;
    const haDoHep = Boolean(hepInfo && !hepInfo.khopHang);
    const yTeCoDieuKien = Boolean(haDoHep && hepInfo.nhom === 'y_te');
    if (tamNgungTntx) level = 'INFO';
    else if (camChiQsd || camCoDieuKien || hanNgach || haDoHep) level = 'NOTICE';
    const cites = vanBanCites(l);
    const citesCaMa = cites && choNguoiDoc ? caMaLaLoaiCites(l.match?.code || l.hs || hs, [l]) : null;
    if (cites) level = mucCites(l.match?.code || l.hs, citesCaMa);
    // Khớp theo NHÓM 4/6 số (bảng ghi tiền tố) hoặc ánh xạ tham khảo BO_TRO từ mã biểu cũ → chưa chắc mã 8 số này thuộc diện → Lưu ý, không bật cờ đỏ.
    const thamKhaoMaCu = Boolean(l.anhXaThamKhao);
    const chuaChacMa = Boolean(level === 'BLOCKING' && (prefixOnly || thamKhaoMaCu));
    if (chuaChacMa) level = 'NOTICE';
    const loaiNhan = camCoDieuKien ? cond : camKdTntx && phamViTntx ? phamViTntx : hanNgach ? 'hn' : haDoHep ? `mh:${hepInfo.nhom}` : '';
    const key = `${l.soHieu}|${l.loaiTacDong}|${l.mucRuiRo || ''}|${thamKhaoMaCu ? 'm' : l.match?.level === 'HS8' ? 8 : 'p'}|${loaiNhan}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const bucketMoTa = (batMoTaHep || hepInfo?.nhom === 'y_te') ? moTaTheoKey.get(key) : null;
    const maHs8 = l.match?.level === 'HS8' ? (l.match.code || l.hs) : null;
    const viDu = cites && !citesCaMa ? loaiViDu(all.filter((x) => x && x.active !== false && x.soHieu === l.soHieu)) : '';
    const dieuKienMoTa = cites
      ? (citesCaMa ? null : `hàng là, hoặc làm từ, loài ghi trong bảng${viDu ? `, ví dụ ${viDu}` : ''}`)
      : camSau ? phamViCam
        : (batMoTaHep || hepInfo?.nhom === 'y_te')
          ? (ghepMoTa(bucketMoTa?.moTas, bucketMoTa?.anThem) || hepInfo?.moTa || (maHs8 && laDongChung(maHs8) && laMoTaCuThe(l.moTa) ? String(l.moTa).trim() : null))
          : null;
    const dkBang = level === 'BLOCKING' && batMoTaHep ? dieuKienCuaDong(l) : null;
    if (dkBang && choNguoiDoc) level = mucTheoCongDung([l], l.match?.code || l.hs, dkBang, '', hangText);
    const hoiCongDung = dkBang && level === 'NOTICE';
    const doiChieuTenHang = l.hetHanChuaThay ? 'CHUA_KIEM' : trangThaiTheoKey.get(key) || hepInfo?.doiChieuTenHang || (dkBang || (cites && !citesCaMa) || camSau ? 'CHUA_KIEM' : null);
    const hangTrongBang = [...chuBang.get(key)];
    // Một mục không trừ gì thì mã vẫn thuộc diện theo mục đó. Các mục cùng trừ một thứ mà chép hơi khác nhau ("lên men...", "lên men…") thì là một.
    const cacTru = truBang.get(key); const tru = cacTru.every(Boolean) && (new Set(cacTru.map((v) => cacTu(v).sort().join())).size === 1 ? cacTru[0] : CO_TRU);
    const soMuc = hangTrongBang.length;
    const neuBang = batMoTaHep && soMuc > 0 && !chiChepBieu(hangTrongBang, l.match?.code || l.hs);

    const nhan = (chiKhi) => (cites
      ? (citesCaMa ? `Phải có giấy phép CITES (hoặc bị cấm) — cả mã thuộc ${citesCaMa}` : `Phải có giấy phép CITES (hoặc bị cấm) nếu ${dieuKienMoTa}; chưa kiểm loài`)
      : camChiQsd ? `${rule.label} hàng đã qua sử dụng`
      : camKdTntx ? (phamViTntx ? `Cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu (chỉ áp dụng đối với ${catTu(phamViTntx, 120)})` : 'Cấm kinh doanh tạm nhập, tái xuất, chuyển khẩu')
        : tamNgungTntx ? 'Tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu'
        : camSau ? `Cấm nhập khẩu (chỉ khi hàng là ${catTu(phamViCam, 120)})`
          : camDau ? `Cấm nhập khẩu có điều kiện (${catTu(cauDieuKien, 120)})`
            : hanNgach ? 'Thuộc diện hạn ngạch thuế quan nhập khẩu'
              : yTeCoDieuKien ? `${rule.label} nếu hàng là thiết bị y tế (${chiKhi})`
                : haDoHep ? `${rule.label} (${chiKhi})`
                  : nghiaVu ? hoaDau(nghiaVu)
                  : dkBang ? `${rule.label} (${hoiCongDung ? canBietCongDung(dkBang) : `chỉ khi hàng thuộc diện: ${dkBang}`})`
                    : rule.label);
    const cau = (label) => [
      ((prefixOnly || thamKhaoMaCu) && (rule.level === 'BLOCKING' || tamNgungTntx || (nghiaVu && level === 'NOTICE'))) || mucNghiaVu === 'BLOCKING' || haDoHep || hoiCongDung || camSau ? `Có thể: ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label,
      l.mucRuiRo ? `(${RISK_VI[l.mucRuiRo] || l.mucRuiRo})` : null,
      `— ${l.soHieu}${cites ? `, ${cites}` : ''}${l.hetHanChuaThay ? `, ${cauHetHan(l.hetHanChuaThay)}` : ''}`,
    ].filter(Boolean).join(' ');
    const hangHep = String(dieuKienMoTa || hepInfo?.moTa || l.moTa || '').trim();
    const label = nhan(`chỉ khi hàng là: ${hangHep}`);
    // Nhiều mục thì không kể hết được: nói số mục, kèm một mục làm ví dụ để nhìn là biết bảng nói về loại hàng nào.
    const nhanGon = () => {
      const dau = soMuc > 1 ? `chỉ khi hàng thuộc bảng kê ${soMuc} mục, đối chiếu tên hàng, ví dụ: ` : `chỉ khi hàng là (${TRICH}): `;
      return dau + catTu(soMuc > 1 ? [...(bucketMoTa?.moTas || []), ...hangTrongBang][0] : hangHep, Math.max(TRAN_CAU - cau(nhan(`${dau}…`)).length, soMuc > 1 ? 40 : 60));
    };
    const cauGoc = `Bảng danh mục ${l.soHieu} ghi theo nhóm ${l.match?.code} (${l.match?.level}) — mã này CÓ THỂ thuộc diện, `;
    const chiHangCu = camChiQsd
      || laChuoiChiHangCu(cond)
      || laChuoiChiHangCu(label)
      || (!cond && laChuoiChiHangCu(l.moTa) && !/(?<![\p{L}\p{N}])trừ(?![\p{L}\p{N}])[^;.]*(?:qua\s+sử\s+dụng|hàng\s+cũ|qsd)/iu.test(String(l.moTa || '')));
    const item = {
      text: haDoHep && cau(label).length > TRAN_CAU ? cau(nhan(nhanGon())) : cau(label),
      level,
      rule: `LISTING_${l.loaiTacDong}`,
      soHieu: l.soHieu,
      loaiTacDong: l.loaiTacDong,
      ...(dieuKienMoTa || neuBang || dkBang ? { dieuKienMoTa: dieuKienMoTa || (neuBang ? keMuc(hangTrongBang) : dkBang) } : {}),
      ...((tru || (neuBang && !haDoHep)) && !cites ? { [CHU_BANG]: { ten: neuBang && !haDoHep ? hangTrongBang.map((t) => t.replace(/^\d+\.\s+(?!.*\s\d+\.\s)/su, '')) : [], tru, them: neuBang && !haDoHep && !dieuKienMoTa } } : {}),
      ...(doiChieuTenHang ? { doiChieuTenHang } : {}),
      ...((haDoHep && !chiHangCu) || dkBang || (cites && !citesCaMa) || camSau ? { canDoiChieuTenHang: true } : {}), // hàng cũ hay mới là lưu ý chung, không phải điều kiện của món hàng
      reasonVi: [
        prefixOnly
          ? `${cauGoc}${keHang(hangTrongBang, TRAN_CAU - cauGoc.length - 1)}.`
          : thamKhaoMaCu
            ? `Bảng danh mục ${l.soHieu} ghi theo mã biểu cũ ${l.anhXaTuMaCu} (đối chiếu bổ trợ sang ${l.match?.code}); cần kiểm tra lại văn bản gốc trước khi áp dụng.`
            : l.anhXaTuMaCu
              ? `Mã nằm trong bảng danh mục ${l.soHieu} (mã biểu cũ ${l.anhXaTuMaCu} tách EN2022 sang ${l.match?.code})${l.phuLuc ? `, ${l.phuLuc}` : ''}.`
              : `Mã nằm trong bảng danh mục ${l.soHieu} (khớp đúng 8 số)${l.phuLuc ? `, ${l.phuLuc}` : ''}.`,
        cond ? `Điều kiện: ${cond}.` : null,
        haDoHep ? `Mô tả danh mục ${l.soHieu} hẹp hơn dòng biểu thuế ${hepInfo.ma} — chỉ áp dụng khi hàng là: "${dieuKienMoTa || hepInfo.moTa}". Đối chiếu L6: ${doiChieuTenHang}.` : null,
        l.table && l.table.verified === false ? 'Bảng trích chưa xác minh với bản gốc — NV kiểm lại.' : null,
      ].filter(Boolean).join(' '),
      source: 'oz-wiki-plhq',
      flag: level === 'BLOCKING' ? rule.flag : null,
    };
    if (chiHangCu) LISTING_CHI_HANG_CU.set(item, true);
    else if (chuaChacMa || mucNghiaVu === 'BLOCKING') item[CHUA_KET_LUAN] = true;
    out.push(item);
  }
  const dong = sapXepPolicyLinesTheoTinhTrang(out, hangText, { condition, importPurpose });
  return hangText ? giuSanChan(listingLines(listings, { condition, importPurpose, choNguoiDoc, hs }), dong) : dong;
}

/**
 * Câu cho người đọc: dòng lấy từ bảng danh mục nói luôn bảng ghi cho hàng nào. Chỉ gọi ở cửa ra của khách: câu gốc còn dùng để khớp thủ tục,
 * khớp "đã qua sử dụng" (lib/declaration-check.js) và đi vào lời nhắc AI của /api/describe qua `warnings.summary`.
 */
function inChuBang(lines, chiDem = false) {
  // Dòng "Có thể" của bảng ghi theo nhóm: tên hàng ở bảng chính là điều kiện, nên nói "chỉ khi là: Máy bơm chữa cháy các loại".
  // `chiDem`: bản gọn hết chỗ. Bảng nhiều mục thì nói số mục; bảng một mục thì tên hàng đã nằm ở `hsListings`, câu không nhắc lại.
  return (Array.isArray(lines) ? lines : []).map((l) => {
    const chu = l?.[CHU_BANG]; if (!chu) return l;
    const [bienPhap, nuoc] = bienPhapCuaSo(l); const duoi = ` xuất xứ ${nuoc} — ${l.soHieu}`;
    const cau = bienPhap ? hoaDau(catTu(vietDu(bienPhap), TRAN_CAU - duoi.length - 1)) + duoi : chu.ten.length > (chiDem && !chu.dau ? 1 : 0) ? `${l.text}; ${keHang(chu.ten, chiDem ? 0 : TRAN_CAU - l.text.length - 2, chu.dau || (l[CHUA_KET_LUAN] ? 'chỉ khi là' : undefined))}` : l.text;
    return { ...l, text: (chu.tru && !chiDem && [chu.tru, CO_TRU].map((v) => `${cau}; ${v}`).find((v) => v.length <= TRAN_CAU)) || cau };
  });
}

/**
 * Sàn: mọi dòng chặn tính từ dữ liệu, khi chưa có tên hàng, giữ nguyên văn. Tên hàng chỉ thêm hoặc nâng dòng (#3229). Tên khớp một mục hẹp thì mục đó
 * nhập vào dòng chặn: danh sách hàng để kể lấy của lượt có tên, không thì câu kể thiếu đúng món khách hỏi.
 */
function giuSanChan(san, theoTen) {
  const con = san.filter((l) => l.level === 'BLOCKING');
  const dong = theoTen.map((l) => {
    const i = con.findIndex((x) => x.rule === l.rule && x.text === l.text);
    if (i < 0) return l;
    const [giu] = con.splice(i, 1);
    // Món khách hỏi đứng đầu để bên nhận cắt đuôi không mất. Dòng giữ không có chữ bảng là áp cho cả mã: thêm tên hàng vào sẽ thành hẹp hơn bảng.
    if (l[CHU_BANG]?.ten.length && giu[CHU_BANG]?.ten.length) giu[CHU_BANG] = { ...giu[CHU_BANG], ten: [...new Set([...l[CHU_BANG].ten, ...giu[CHU_BANG].ten])] };
    return giu;
  });
  return [...con, ...dong];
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
/** Tên loại giấy phép của một dòng luật bật cờ `requiresLicense`: dòng tự ghi `loaiGiay`, không thì theo loại tác động; kèm số hiệu văn bản. */
const loaiGiayPhepCuaDong = (l) => { const ten = l.loaiGiay || LISTING_RULES[l.loaiTacDong].label.replace(/^Phải có /, ''); return `${ten[0].toUpperCase()}${ten.slice(1)} (${l.soHieu})`; };
function nameLines(nameMatches) {
  const out = [];
  for (const m of Array.isArray(nameMatches) ? nameMatches : []) {
    if (!m || !m.soHieu) continue;
    const rule = LISTING_RULES[m.loaiTacDong];
    const thuTuc = rule && rule.level === 'BLOCKING' ? ` (${rule.label.toLowerCase()})` : '';
    if (m.level === 'BLOCKING') {
      out.push({
        text: `${m.cauVi} — ${m.canCu}`, level: 'BLOCKING', rule: m.rule || `LISTING_${m.loaiTacDong}`, flag: rule?.flag || null, soHieu: m.soHieu, loaiTacDong: m.loaiTacDong, source: 'name', ...(m.loaiGiay ? { loaiGiay: m.loaiGiay } : {}),
        reasonVi: [`${m.lyDo || 'Chính tên dòng biểu là hàng trong danh mục, văn bản không in mã HS'}: ${m.nguon}${m.ten ? ` — "${String(m.ten).slice(0, 120)}"` : ''}.`, m.ghiChu, m.trich].filter(Boolean).join(' '),
      });
      continue;
    }
    out.push({
      // cauVi: luật tự ghi câu khi chính dòng biểu là hàng trong danh mục, nói "có thể thuộc quản lý" là nói nhẹ đi.
      text: `${m.cauVi || `Có thể thuộc quản lý ${CO_QUAN_VI[m.coQuan] || m.coQuan || 'chuyên ngành'} theo ${m.soHieu}${thuTuc}`} — ${m.canCu} — chuyên viên kiểm`,
      level: 'NOTICE',
      rule: m.rule || `NAME_${m.loaiTacDong || 'KHAC'}`,
      reasonVi: [
        `${m.lyDo || 'Khớp theo tên gọi (không có bảng mã HS để đối chiếu)'}: ${m.nguon || m.soHieu}${m.ten ? ` — "${String(m.ten).slice(0, 120)}"` : ''}.`,
        m.ghiChu || null, m.trich || null,
      ].filter(Boolean).join(' '),
      source: 'name',
      reviewByName: true,
    });
  }
  return out;
}

/**
 * Bảng không ghi mã này nhưng còn ghi hàng cùng loại ở mã khác cùng chương (giày an toàn, gạch, kính): danh mục quản theo tên hàng, vắng mã chưa phải là hết nghĩa vụ. Cùng loại là cùng
 * phân nhóm 6 số (dây đai an toàn 63079061 với "Loại khác" 63079090), hoặc một món của bảng mở đầu bằng cùng một chữ với tên dòng, tên nhóm nào đó của mã trong Biểu. Tên chương, tên
 * phần quá chung nên không so.
 * Trả mỗi loại nghĩa vụ một mục, tên lấy ở các dòng cùng nhóm 4 số nếu có, không thì ở các dòng cùng loại. Nhiều tên thì lấy phần đứng đầu của từng tên, và chỉ giữ điều kiện khi các dòng ghi
 * giống nhau: vế trừ của món này không được trừ hộ món kia.
 */
const TU_DAU_CHUNG = new Set(['máy', 'thiết']); // Chữ quá chung ("Máy...", "Thiết bị...") kéo nhầm Thang máy / Thiết bị nâng 8428 sang 8421.39, 8479.89.
function hangCungLoai(bang, hs) {
  const dau = (ds) => ds.map((m) => syllables(m)[0]).filter((t) => t && !STOPWORDS.has(t) && !TU_DAU_CHUNG.has(t)); const cua = new Set(dau(thongTinCayBieu(hs).treeVi.split(' | ').slice(0, -2)));
  const cungLoai = bang.dong.filter((r) => r.hs.startsWith(hs.slice(0, 6)) || r.hs.startsWith(hs.slice(0, 2)) && dau(String(r.moTa || '').replace(/\([^()]*\)/g, ' ').split(/[:;]|\s[-–]/u)).some((t) => cua.has(t)));
  if (!cungLoai.length) return [];
  const cungNhom = [...cungLoai, ...bang.dong].filter((r) => r.moTa && r.hs.startsWith(hs.slice(0, 4))); const ds = cungNhom.length ? cungNhom : cungLoai; // dòng cùng loại đứng trước để câu bị cắt không mất
  return [...new Set(ds.map((r) => r.loaiTacDong))].map((loaiTacDong) => {
    const dong = ds.filter((r) => r.loaiTacDong === loaiTacDong); const khac = (o) => [...new Set(dong.map((r) => r[o]))]; const ten = khac('moTa'); const dk = khac('dieuKien');
    return { loaiTacDong, active: true, match: { level: 'HS2', code: hs.slice(0, 2) }, moTa: ten.length > 1 ? [...new Set(ten.map((t) => t.split(':')[0]))].join('; ') : ten[0], dieuKien: dk.length > 1 ? null : dk[0] };
  });
}
/** Bảng chỉ ghi một loại nghĩa vụ (hợp quy, chất lượng, an toàn thực phẩm cùng cờ nên tính là một). Nhiều loại thì không biết dòng cột cs nói loại nào. */
const motNghiaVu = (bang) => new Set((bang?.dong || []).map((r) => LISTING_RULES[r.loaiTacDong]?.flag || r.loaiTacDong)).size === 1;

/**
 * Cửa cho người đọc: cột cs của Biểu dẫn văn bản, sổ có bảng mã của chính văn bản ấy hoặc của văn bản thay nó. Bảng nói rồi thì dòng cột cs không nói lại (L6: chưa kiểm khác đã kiểm, không có).
 * 1. Sổ có dòng của một văn bản nói thay, mức không nhẹ hơn, cùng thủ tục → bỏ dòng cột cs. Dòng dẫn văn bản cũ thì khỏi so thủ tục: chữ cũ gọi tên khác ("nhóm 2") cho cùng một danh mục.
 *    Chính văn bản cũ chỉ nói thay được khi sổ ghi còn hiệu lực trọn vẹn (1182/QĐ-BCT hết một phần, chưa rõ phụ lục 1 còn hay không).
 * 2. Văn bản thay đã xác nhận, bảng đã đối chiếu không ghi mã → "Đã đối chiếu: … không ghi mã này"; bảng còn ghi hàng cùng loại ở mã khác thì nói như dòng "Có thể" của bảng ghi theo nhóm, kèm tên hàng.
 * 3. Mới đoán là đã thay (sổ chưa ghi) → chưa kiểm, và không nói là đã được thay.
 * Các trường hợp khác giữ nguyên dòng. `daTraLoi`: các dòng dẫn văn bản cũ đã xử ở 1 và 2.
 */
function doiChieuCotCs(lines, hs, phaiXem) {
  const daTraLoi = [];
  const con = lines.flatMap((l) => {
    const chu = l[TU_CS]; if (!chu) return [l];
    const cu = /^CS_(?:VB_HET_HIEU_LUC|CAN_CU_DA_THAY)$/.test(l.rule) ? canCuDaThay(chu) : null; const boi = cu?.boi || []; const dan = trichSoHieu(chu);
    const noiThay = new Set([...dan.map((c) => c.khoa).filter((k) => !cu || evaluateStatusAt(k)?.tinhTrang === 'CON_HIEU_LUC'), ...boi.map(plhqKhoa)].filter((k) => motNghiaVu(bangCua(k))));
    const cuaSo = lines.filter((x) => x.soHieu && noiThay.has(plhqKhoa(x.soHieu)));
    if (cuaSo.some((x) => RANK[x.level] >= RANK[l.level] && (cu || l.level === 'INFO' || maThuTuc(x) === maThuTuc(l)) && (x.level === 'BLOCKING' || !phaiXem(l) || phaiXem(x)))) { if (cu) daTraLoi.push(l); return []; }
    if (!boi.length || cuaSo.length || !boi.every((b) => noiThay.has(plhqKhoa(b)) && bangCua(b).daDoiChieu)) return [l];
    const moi = boi.join(', ');
    if (!cu.daXacNhan) {
      const { canCuDaThay: _, ...conLai } = l;
      return [{ ...conLai, text: `Chưa kiểm: ${chu}; chưa rõ danh mục này còn áp dụng không, ${moi} cùng lĩnh vực không ghi mã này`, reasonVi: `Chưa có căn cứ để nói danh mục Biểu dẫn đã được thay hay còn áp dụng. Bảng mã của ${moi} đã đối chiếu bản gốc, không có mã này. Phải kiểm lại trước khi làm thủ tục.` }];
    }
    daTraLoi.push(l);
    const cungLoai = levelOfLine(chu).level !== 'BLOCKING' ? [] : listingLines(boi.flatMap((b) => hangCungLoai(bangCua(b), hs).map((r) => ({ ...r, soHieu: b }))), { choNguoiDoc: true, hs });
    if (cungLoai.length) { // bỏ `loaiTacDong`: thẻ thủ tục (theoMucRuiRo) chỉ dựng theo dòng bảng có ghi mã này
      return cungLoai.map(({ flag, loaiTacDong, ...x }) => ({ ...x, [CHU_BANG]: { ten: [], ...x[CHU_BANG], dau: 'chỉ khi là hàng mà bảng ghi ở mã khác, như' }, reasonVi: `Bảng mã của ${x.soHieu} đã đối chiếu bản gốc, không có mã này nhưng ghi hàng cùng loại ở mã khác. Phải đối chiếu tên hàng với danh mục.` }));
    }
    return [{ [TU_CS]: chu, text: `Đã đối chiếu: ${moi} (thay ${dan.map((c) => lookupVanBan(c.khoa)?.soHieu || c.raw).join(', ')}) không ghi mã này`, level: 'INFO', rule: 'CS_DA_DOI_CHIEU', reasonVi: `Bảng mã của ${moi} đã đối chiếu bản gốc, không có mã này. Chỉ nói về văn bản này; hàng vẫn có thể thuộc danh mục của bộ khác.` }];
  });
  return { con, daTraLoi };
}

/**
 * classifyPolicy(rawCs, warnings, listings, nameMatches, opts) → { policyLines:[{text, level, rule, reasonVi}], policyLevel, hasActionablePolicy, reviewByName }
 * reviewByName = có dòng cần chuyên viên xem: khớp theo tên, hoặc (khi mã chưa bị chặn) dòng Lưu ý chỉ áp dụng khi hàng thoả điều kiện ghi ở dòng, hay chưa đối chiếu được điều kiện.
 *   Ở cửa cho người đọc còn có: dòng "Có thể" của bảng ghi theo nhóm 4, 6 số, dòng căn cứ cũ mà bảng mới chưa trả lời, dòng phòng vệ thương mại, dòng hạn ngạch ở cột cs, dòng cấm nhập khẩu có điều kiện chưa đối chiếu được.
 * listings = hsListings (bảng danh mục oz-wiki-plhq) — đứng TRƯỚC các dòng cột cs.
 * nameMatches = matchPolicyByName (cờ theo tên) — đứng SAU bảng danh mục, trước cột cs.
 * opts.choNguoiDoc = cửa ra cho người đọc: dòng chỉ áp khi làm thuốc, dược liệu, thực phẩm thì xét công dụng (mucTheoCongDung), văn bản đã đọc bản gốc mà sổ chưa có bảng mã thì nói đúng
 *   nghĩa vụ (NGHIA_VU_THEO_VAN_BAN). Không đặt thì như cũ: các bước trong máy và lời nhắc AI không đổi.
 * opts.hs = mã HS 8 số (tuỳ chọn, truyền từ mapTaxRecord để đối chiếu bảng điều kiện của văn bản cột cs).
 */
function classifyPolicy(rawCs, warnings, listings = [], nameMatches = [], opts = {}) {
  const kd = opts.kdtv && opts.kdtv.thuocDien === false ? opts.kdtv : null;
  const tenKdtv = (loai) => (loai === 'KIEM_DICH_DONG_VAT' ? 'kiểm dịch động vật' : 'kiểm dịch thực vật');
  const byName = nameLines(nameMatches).map(({ flag, loaiGiay, ...l }) => l);
  const hangText = opts.hangText || '';
  const condition = opts.condition ?? opts.tinhTrang ?? null;
  const importPurpose = opts.importPurpose || null;
  const maHs = String(opts.hs || '').replace(/\D/g, '');
  const infoHs = maHs.length === 8 ? thongTinCayBieu(maHs) : null;
  const canCuHieuLucCs = trichDanHieuLucChinhSach();
  listings = giuDongHetHan(listings, rawCs);

  const moTaHepTheoSoHieu = new Map();
  const viDuHepCanDoiChieu = new Set();
  const dsListingDaXuLy = listingLines(listings, { hangText, condition, importPurpose, choNguoiDoc: opts.choNguoiDoc, hs: maHs });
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
      if (l.loaiTacDong === 'KHAC' && k === KHOA_DUOC_09 && l.match?.level === 'HS8') {
        const ma = l.match.code || l.hs;
        const ten = tenTrongBang(l);
        // Đếm dòng của mã ở mọi danh mục của văn bản: danh mục này ít dòng mà danh mục khác nhiều dòng thì không phải bảng hẹp.
        if (laDongChung(ma) && tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) <= 3 && laMoTaCuThe(ten[0])) {
          const toTien = tenToTien(ma);
          const hang = String(hangText || '');
          const tuKhoa = trichTuKhoaMoTaHep({ moTaMau: ten });
          const trungHang = hang && (DUOC_RE.test(hang) || tuKhoa.some((kw) => khopTuKhoa(hang, kw)));
          if (!DUOC_RE.test(toTien) && !trungHang) {
            if (!moTaHepTheoSoHieu.has(k)) moTaHepTheoSoHieu.set(k, new Set());
            for (const t of ten.filter(laMoTaCuThe)) moTaHepTheoSoHieu.get(k).add(t);
            viDuHepCanDoiChieu.add(k);
          }
        }
        continue;
      }
      if (!rule || rule.level !== 'BLOCKING') continue;
      const tongSoDong = tongSoDongTheoVb.get(`${l.soHieu}|${l.loaiTacDong}`) || 1;
      const mh = phanTichMoTaHep(l, hangText, { tongSoDong });
      if (mh && !mh.khopHang) {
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

  const { soHieu: vbCam, viTri, hangVi, maHs6 } = CAM_NHAP_THUOC_LA_MOI;
  const camTheoTenBieu = maHs6.includes(maHs.slice(0, 6)) && !dsListingDaXuLy.some((l) => l.loaiTacDong === 'CAM_NHAP_KHAU' && l.level === 'BLOCKING');
  const nghiaVuTheoMa = opts.choNguoiDoc
    ? NGHIA_VU_THEO_MA_HS.filter((m) => {
      if (!m.maHs.includes(maHs)) return false;
      const tinhTrang = evaluateStatusAt(plhqKhoa(m.soHieu), opts.asOf ? { asOf: opts.asOf } : undefined)?.tinhTrang;
      return !['HET_HIEU_LUC', 'TAM_NGUNG_HIEU_LUC', 'CHUA_CO_HIEU_LUC'].includes(tinhTrang)
        && !dsListingDaXuLy.some((l) => plhqKhoa(l.soHieu) === plhqKhoa(m.soHieu));
    })
    : [];

  // Đã có dòng bảng nói rõ "cấm nhập khẩu hàng đã qua sử dụng" thì bỏ dòng thô đọc ngược.
  const boYTeCu = dsListingDaXuLy.some((l) => l.loaiTacDong === 'CAM_NHAP_KHAU' && LISTING_CHI_HANG_CU.get(l));
  const hanDongCs = [];
  const rawPolicyLines = [
    ...(camTheoTenBieu ? [{
      text: `Cấm nhập khẩu nếu hàng là ${hangVi} — ${vbCam}, ${viTri}`,
      level: 'BLOCKING',
      rule: 'LISTING_CAM_NHAP_KHAU',
      soHieu: vbCam,
      loaiTacDong: 'CAM_NHAP_KHAU',
      dieuKienMoTa: hangVi,
      doiChieuTenHang: 'CHUA_KIEM',
      canDoiChieuTenHang: true,
      reasonVi: `${vbCam}, ${viTri} cấm nhập khẩu ${hangVi}; dòng Biểu của mã này gồm loại hàng đó, có thể gồm cả hàng khác. Sổ chưa có bảng mã nên ghi chưa kiểm.`,
    }] : []),
    ...dsListingDaXuLy.map((srcLine) => {
      const { flag, ...line } = srcLine;
      const mapped = (kd && line.soHieu === kd.canCu.soHieu && String(line.loaiTacDong || '').startsWith('KIEM_DICH'))
        ? {
          ...line,
          ...(line[CHU_BANG]?.them ? { dieuKienMoTa: undefined } : {}),
          [CHU_BANG]: undefined,
          level: 'INFO',
          rule: 'LISTING_KDTV_SOAT_BANG',
          text: `Không thuộc diện ${tenKdtv(line.loaiTacDong)} — ${line.soHieu} liệt kê từng dòng, không có nhóm ${String(kd.maHs || '').slice(0, 6)}`,
          reasonVi: kd.lyDoVi,
        }
        : line;
      if (LISTING_CHI_HANG_CU.get(srcLine)) LISTING_CHI_HANG_CU.set(mapped, true);
      return mapped;
    }),
    ...nghiaVuTheoMa.map((m) => ({
      text: m.text,
      level: 'BLOCKING',
      rule: m.rule,
      soHieu: m.soHieu,
      ...(m.dieuKien ? { dieuKienMoTa: m.dieuKien } : {}),
      ...(m.canDoiChieuTenHang ? { doiChieuTenHang: 'CHUA_KIEM', canDoiChieuTenHang: true } : { canDoiChieuTenHang: false }),
      reasonVi: m.reasonVi,
    })),
    ...byName,
    // Cột cs có dòng lặp nguyên văn (vd 33049920 "Mỹ phẩm XK, NK…" 2 lần) → giữ một.
    ...[...new Set(splitPolicyText(rawCs).map((t) => t.replace(/\*+$/, '').trim()))].filter((t) => !(boYTeCu && CS_Y_TE_CU_RE.test(t))).map((rawText, i) => {
      const text = suaLoiGoCs(rawText);
      const base = { [TU_CS]: text, text, ...levelOfLine(text) };
      if (kd && /kiem dich/.test(fold(text)) && /01\/2024\/tt-bnnptnt/.test(fold(text))) {
        return { ...base, level: 'INFO', rule: 'KDTV_SOAT_BANG', reasonVi: kd.lyDoVi };
      }
      // #3233: áp cho mọi mức dòng cột cs (kể cả NOTICE/INFO như 23/2019/QĐ-TTg, 01/2021/TT-BLĐTBXH, 04/2021/TT-BXD, 69/2018/NĐ-CP)
      // khi toàn bộ văn bản dẫn đã hết/tạm ngưng hiệu lực trong sổ tay oz-wiki-plhq.
      hanDongCs[i] = base.level === 'BLOCKING' ? csHetHanChuaThay(text, listings) : null;
      const ghiHet = hanDongCs[i] ? null : csVanBanHetHieuLuc(text);
      if (ghiHet) {
        return {
          ...base,
          level: 'INFO',
          rule: 'CS_VB_HET_HIEU_LUC',
          canCuPhapLyCs: canCuHieuLucCs.tham_chieu,
          text: `${text} — ${ghiHet} (cần đối chiếu văn bản thay thế)`,
          reasonVi: `Văn bản được cột cs của biểu thuế trích dẫn đã hết hiệu lực: ${ghiHet}. Cần đối chiếu văn bản thay thế (${canCuHieuLucCs.tham_chieu}).`,
        };
      }
      if (base.level === 'BLOCKING' && !hanDongCs[i] && batCanCuDaThay()) {
        const cu = canCuDaThay(text);
        if (cu) {
          const { daXacNhan, ...thay } = cu;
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
          doiChieuTenHang: 'CHUA_KIEM',
          dieuKienMoTa: VAN_BAN_IN_DUC_TIEN_NHNN.phamViVi,
          text: `${text} — chỉ khi hàng là: ${VAN_BAN_IN_DUC_TIEN_NHNN.phamViVi}`,
          reasonVi: `Thông tư ${VAN_BAN_IN_DUC_TIEN_NHNN.soHieu} (sửa đổi TT ${VAN_BAN_IN_DUC_TIEN_NHNN.suaDoi}) chỉ áp dụng cho ${VAN_BAN_IN_DUC_TIEN_NHNN.phamViVi}. Hàng hóa thương mại thông thường không thuộc diện phải xin giấy phép NHNN.`,
        };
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
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_THEO_MO_TA_HEP',
            dieuKienMoTa,
            doiChieuTenHang: 'CHUA_KIEM',
            canDoiChieuTenHang: true,
            text: `${text} — ${canDoiChieu ? 'cần đối chiếu tên hàng; ' : ''}chỉ khi hàng là: ${dieuKienMoTa}`,
            reasonVi: `Bảng danh mục trên mã này chỉ áp dụng cho mô tả chuyên dụng hẹp ("${dieuKienMoTa}"). Hàng công nghiệp/thương mại thông thường không thuộc diện; đối chiếu L6: CHUA_KIEM.`,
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
              doiChieuTenHang: 'CHUA_KIEM',
              canDoiChieuTenHang: true,
              text: `${text} — chỉ khi hàng là: ${dkMatMa}`,
              reasonVi: `Nghị định 211/2025/NĐ-CP chỉ áp dụng đối với sản phẩm mật mã dân sự; chưa khẳng định cần giấy phép với hàng mạng/in thông thường (đối chiếu L6: CHUA_KIEM).`,
            };
          }
        }
        const citesConBang = cites.filter((c) => coBangMa(c.khoa));
        if (cites.length === 0 || citesConBang.length === 0) {
          const daDoc = opts.choNguoiDoc && !hanDongCs[i] && NGHIA_VU_THEO_VAN_BAN.find((v) => cites.some((c) => c.khoa === plhqKhoa(v.soHieu)));
          if (daDoc) return { ...base, rule: 'NGHIA_VU_THEO_VAN_BAN', text: `${daDoc.cau} — ${daDoc.thamChieu}; ${daDoc.ngoaiTru}`, reasonVi: daDoc.dieuKhoan.map((d) => d.trich).join(' ') };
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
        const rawDongDan = activeListings.filter((l) => citesConBang.some((c) => plhqKhoa(l.soHieu) === c.khoa));
        // Dòng kiểm dịch (M1/M9) chỉ đối chiếu với dòng quy định cụ thể, tránh dòng KHAC (vd M14/M16 ở 01/2024/TT-BNNPTNT trên 11090000) kéo oan lên BLOCKING (#3229).
        const dongDan = /kiểm\s*dịch/iu.test(text)
          ? rawDongDan.filter((l) => l.loaiTacDong !== 'KHAC')
          : rawDongDan;
        const cites85 = dongDan.length > 0 && dongDan.every(vanBanCites) ? vanBanCites(dongDan[0]) : null;
        if (!dongDan.length || cites85) {
          // Vd: dòng cs dẫn 17/2023/TT-BNNPTNT (CITES) cho mã nông sản/thịt/gỗ thông thường không nằm trong phụ lục CITES theo mã HS.
          const laCites = cites.some((c) => c.khoa === KHOA_CITES_17) || /\bcites\b/iu.test(text);
          const citesCaMa = cites85 && opts.choNguoiDoc ? caMaLaLoaiCites(maHs, dongDan) : null;
          const muc = cites85 ? mucCites(maHs, citesCaMa) : 'NOTICE';
          if (laCites && muc === 'NOTICE' && hangText && CITES_HANG_RE.test(String(hangText))) {
            return { ...base, doiChieuTenHang: 'DA_KIEM_KHOP' };
          }
          if (cites85 && citesCaMa) {
            return {
              ...base,
              level: 'BLOCKING',
              text: `${text} — cả mã thuộc ${citesCaMa} (${cites85})`,
              reasonVi: `${dongDan[0].soHieu} dẫn ${cites85}; tên dòng Biểu nêu đích danh ${citesCaMa} thuộc bảng loài này nên áp dụng cho cả mã.`,
            };
          }
          if (cites85) {
            return {
              ...base,
              level: muc,
              rule: muc === 'BLOCKING' ? base.rule : 'CS_CHUA_DOI_CHIEU_DIEU_KIEN',
              doiChieuTenHang: 'CHUA_KIEM',
              canDoiChieuTenHang: true,
              text: `${text} — chỉ khi hàng là, hoặc làm từ, loài ghi trong bảng; chưa kiểm loài`,
              reasonVi: `${dongDan[0].soHieu} là bảng mã theo loài: việc cấm nhập khẩu thương mại hoặc cấp giấy phép CITES áp dụng theo ${cites85} với đúng loài ghi trong bảng. Chưa kiểm loài.`,
            };
          }
          // Kiểm dịch áp theo mã hàng. Bảng trích 01/2024/TT-BNNPTNT chưa đối chiếu xong: phần động vật rơi dòng (thiếu thịt cừu 02041000), nên không thấy mã ở đó chưa phải là được miễn.
          // Phần thực vật (Mục 9) đã so với bản gốc, đủ dòng: vắng mã là không ghi.
          if (/động\s*vật[^;]*kiểm\s*dịch/iu.test(text) && citesConBang.some((c) => !coBangMa(c.khoa, { daDoiChieu: true }))) {
            return { ...base, reasonVi: `${base.reasonVi} Bảng mã của văn bản này trong sổ đăng ký chưa đối chiếu bản gốc và không có dòng cho mã ${maHs}: kiểm lại với văn bản.` };
          }
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_CHUA_DOI_CHIEU_DIEU_KIEN',
            doiChieuTenHang: laCites ? 'CHUA_KIEM' : 'CHUA_CO_BANG_DIEU_KIEN',
            canCuPhapLyCs: canCuHieuLucCs.tham_chieu,
            text: `${text} — chưa đối chiếu điều kiện áp dụng (không thấy mã trong bảng danh mục hiệu lực của văn bản dẫn)`,
            reasonVi: `Văn bản ${citesConBang.map((c) => c.raw).join(', ')} đã có bảng mã trong sổ đăng ký nhưng không ghi mã ${maHs} ở dạng áp dụng toàn mã; cần đối chiếu đúng tên hàng/loài trước khi kết luận.`,
          };
        }
        // M15 (01/2024/TT-BNNPTNT): bảng KHAC ghi "Cấm sử dụng trong thức ăn chăn nuôi/thủy sản (không phải cấm XNK chung cho ngành khác)".
        // Chỉ cấm theo công dụng TACN — hạ về NOTICE (CS_THEO_MO_TA_HEP) thay vì đẩy hóa chất/phẩm nhuộm lên BLOCKING (#3229).
        const dongCamTacn = dongDan.find((l) => /không\s+phải\s+cấm\s+xnk\s+chung|cấm\s+sử\s+dụng\s+trong\s+thức\s+ăn/iu.test(String(l.dieuKien || '')));
        if (dongCamTacn && /cấm\s*sd\s*trong\s*tacn|01\/2024\/tt-bnnptnt\s+m15\b/iu.test(text)) {
          const dkTacn = String(dongCamTacn.dieuKien).trim();
          if (hangText && /thức\s*ăn\s*(?:chăn\s*nuôi|thủy\s*sản)|(?<![\p{L}\p{N}])tacn(?![\p{L}\p{N}])/iu.test(String(hangText))) {
            return { ...base, dieuKienMoTa: dkTacn, doiChieuTenHang: 'DA_KIEM_KHOP' };
          }
          return {
            ...base,
            level: 'NOTICE',
            rule: 'CS_THEO_MO_TA_HEP',
            dieuKienMoTa: dkTacn,
            doiChieuTenHang: 'CHUA_KIEM',
            canDoiChieuTenHang: true,
            text: `${text} — chỉ khi hàng dùng trong thức ăn chăn nuôi/thủy sản (${dkTacn})`,
            reasonVi: `Bảng danh mục của ${citesConBang.map((c) => c.raw).join(', ')} ghi: "${dkTacn}". Hàng hóa nhập khẩu cho ngành khác không thuộc diện cấm này; đối chiếu L6: CHUA_KIEM.`,
          };
        }
        const dkBang = dongDan.every(dieuKienCuaDong) ? dieuKienCuaDong(dongDan[0]) : null;
        if (dkBang) {
          const muc = opts.choNguoiDoc ? mucTheoCongDung(dongDan, maHs, dkBang, text, hangText) : 'BLOCKING';
          return {
            ...base,
            level: muc,
            dieuKienMoTa: dkBang,
            doiChieuTenHang: 'CHUA_KIEM',
            canDoiChieuTenHang: true,
            text: `${text} — ${muc === 'NOTICE' ? canBietCongDung(dkBang) : `chỉ khi hàng thuộc diện: ${dkBang}`}`,
            reasonVi: `${dongDan[0].soHieu} ghi chỉ áp khi hàng thuộc diện "${dkBang}". ${muc === 'NOTICE' ? 'Mã này còn hàng dùng việc khác: hỏi hàng dùng để làm gì rồi mới kết luận.' : 'Giữ mức chặn; tên hàng không đủ để kết luận nên ghi chưa kiểm.'}`,
          };
        }
      }
      return base;
    }).map((l, i) => (hanDongCs[i] ? { ...l, text: `${l.text} — ${cauHetHan(hanDongCs[i])}`, doiChieuTenHang: 'CHUA_KIEM' } : l)),
  ];
  const dongTheoTen = sapXepPolicyLinesTheoTinhTrang(rawPolicyLines, hangText, { condition, importPurpose });
  let policyLines = hangText ? giuSanChan(classifyPolicy(rawCs, null, listings, [], { ...opts, hangText: '' }).policyLines, dongTheoTen) : dongTheoTen;
  // Mã chưa có dòng chặn: dòng Lưu ý chỉ áp dụng khi hàng thoả điều kiện ghi ở dòng, hoặc dòng máy ghi là chưa đối chiếu được điều kiện, thì chuyên viên phải xem như dòng khớp
  // theo tên: "chưa kiểm" không phải là "không có chính sách". Mã đã chặn giữ nguyên.
  // Cửa cho người đọc thêm dòng "Có thể" của bảng ghi theo nhóm 4, 6 số, dòng căn cứ cũ chưa có bảng mới trả lời, dòng phòng vệ thương mại, hạn ngạch ở cột cs và lệnh cấm nhập khẩu có điều kiện chưa đối chiếu được.
  const phaiXem = (l) => l.canDoiChieuTenHang || l.rule === 'CS_CHUA_DOI_CHIEU_DIEU_KIEN' || (opts.choNguoiDoc && laDongChuaKetLuan(l));
  const { con, daTraLoi } = opts.choNguoiDoc ? doiChieuCotCs(policyLines, maHs, phaiXem) : { con: policyLines };
  policyLines = con;
  let level = policyLines.reduce((acc, l) => (RANK[l.level] > RANK[acc] ? l.level : acc), 'NONE');
  // Cờ trong warnings CHỈ nâng mức khi đến từ bảng danh mục (listingDerived). Cờ do AI bóc chưa soát
  // không tự tạo BLOCKING (tax-mapper gỡ cờ không căn cứ).
  const w = warnings || {};
  if (w.listingDerived && (w.requiresLicense || w.requiresInspection || w.requiresQuarantine || w.dualUseControl)) level = 'BLOCKING';
  if (level !== 'BLOCKING') policyLines = policyLines.map((l) => (l.level === 'NOTICE' && phaiXem(l) ? { ...l, reviewByName: true } : l));
  const reviewByName = policyLines.some((l) => l.reviewByName);
  return { policyLines, policyLevel: level, hasActionablePolicy: level === 'BLOCKING' || reviewByName, reviewByName, ...(daTraLoi?.length ? { [DA_TRA_LOI]: daTraLoi } : {}) };
}

module.exports = { classifyPolicy, caMaLaLoaiCites, laDongChuaKetLuan, lyDoPhaiXem, dongThue, thongTinCayBieu, levelOfLine, splitPolicyText, listingLines, giuDongHetHan, nameLines, loaiGiayPhepCuaDong, sapXepPolicyLinesTheoTinhTrang, inChuBang, hangCuaBang, CHU_BANG, TU_CS, DA_TRA_LOI, suaLoiGoCs, thayTheToanBoVanBan, RULES, LISTING_RULES };
