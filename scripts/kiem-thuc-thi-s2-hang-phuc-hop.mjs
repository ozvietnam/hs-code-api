#!/usr/bin/env node
// scripts/kiem-thuc-thi-s2-hang-phuc-hop.mjs — Cổng kiểm đơn vị cho Mũi S2:
//   - Vệ sinh tệp (0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 LLM, 0 mạng, 0 rò nhãn GIR tự do, không nối đường khách)
//   - Công tắc triển khai chữ thường CO_TRIEN_KHAI (mặc định TẮT, từ chối khóa viết hoa)
//   - Đối chiếu toàn bộ 6 ca mẫu (khớp chính xác girApDung, basis RULE_TABLE, ghim nguyên văn 100 phần 100)
//   - Các ca biên & ca âm ngoài 6 ca mẫu:
//     * hàng đơn lẻ DON_LE (chỉ Quy tắc 1 + 6, cấm 2a/3/5)
//     * tổ hợp máy Phần XVI (Chú giải 4 & Chú giải 3, cấm Quy tắc 3)
//     * bộ bán lẻ thiếu điều kiện đóng gói / nhu cầu -> TACH_DONG hoặc DUNG_HOI
//     * hàng tháo rời thiếu đặc trưng cơ bản -> DUNG_HOI; linh kiện dự phòng -> tách dòng
//     * đa chức năng + bao bì nổi trội / dùng lặp lại -> tách riêng theo Quy tắc 5(a)/5(b)
//     * đệ quy máy chủ B6 (8431.31, 8450.90) + thứ tự Chú giải 2 Phần XVI (1 -> 2a -> 2b -> 2c) + rào camMa8.
// Không LLM, không mạng, không ghi data/.

import { createRequire } from 'node:module';
import { boKiem, baoDong, co, doc, docJson, tepMa } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-thuc-thi-s2-hang-phuc-hop');

const TEP_HPH = 'lib/tri-thuc/hang-phuc-hop.js';
const TEP_MC = 'lib/tri-thuc/may-chu-bo-phan.js';
const TEP_KIEM = 'scripts/kiem-thuc-thi-s2-hang-phuc-hop.mjs';

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_CHU_HOA = new RegExp('\\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\\b', 'g');
const RE_LLM = /\b(?:callLLM|callLlm|callLLMJson|SYSTEM_[A-Z0-9_]+)\b|['"`][^'"`]*lib\/llm/;
const RE_MANG = /\b(?:fetch\s*\(|https?\.request\s*\(|axios\b)/;
const RE_GIR_TU_DO = /['"`][^'"`]*GIR[- ]?\d/;
const RE_QUESTION_VI = /\bquestionVi\s*:/;

const bangCo = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

// ── 1. Vệ sinh tệp, an toàn L1 và không nối đường khách ────────────────────────────────────────────
for (const tep of [TEP_HPH, TEP_MC, TEP_KIEM]) {
  kiem(`vệ sinh: tồn tại ${tep}`, co(tep));
  const noiDung = doc(tep);
  kiem(`vệ sinh: ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...noiDung.matchAll(RE_CO_CHU_HOA)]
    .map((m) => m[0])
    .filter((ten) => !tapCoHopLe.has(ten));
  kiem(`vệ sinh: ${tep} không chứa cờ chữ hoa lạ`, coLa.length === 0, coLa.join(', '));
}

for (const tep of [TEP_HPH, TEP_MC]) {
  const ma = doc(tep).split('\n').filter((l) => !/^\s*(?:\/\/|\*|\/\*)/.test(l)).join('\n');
  kiem(`an toàn L1: ${tep} không gọi LLM và không có hằng prompt`, !RE_LLM.test(ma));
  kiem(`an toàn L1: ${tep} không gọi mạng`, !RE_MANG.test(ma));
  kiem(`luật bất biến 6: ${tep} không tự gắn chuỗi nhãn GIR tự do`, !RE_GIR_TU_DO.test(ma));
  kiem(`luật L2: ${tep} không dựng trường questionVi ngoài lõi`, !RE_QUESTION_VI.test(ma));
}

const duongKhach = [...tepMa('api'), 'lib/classify.js', 'lib/engine-loop.js', 'lib/llm-tier.js', 'lib/llm.mjs'];
const duongKhachNapS2 = duongKhach.filter((t) => {
  const bd = baoDong(t);
  return bd.has(TEP_HPH) || bd.has(TEP_MC);
});
kiem('an toàn L1: không đường khách nào nạp hai mô-đun S2', duongKhachNapS2.length === 0, duongKhachNapS2.join(', '));

// ── 2. Công tắc triển khai chữ thường CO_TRIEN_KHAI & từ chối khóa viết hoa ────────────────────────
const {
  CO_TRIEN_KHAI,
  CAU_TRUC_LO_HANG,
  dangBatHangPhucHop,
  phanRaHangPhucHop,
} = require('../lib/tri-thuc/hang-phuc-hop.js');
const {
  xacDinhMayChuBoPhan,
  timDongThamChieuMayChu,
} = require('../lib/tri-thuc/may-chu-bo-phan.js');
const { ghim } = require('../lib/tri-thuc/ghim-toa-do.js');

const khoaVietHoa = CO_TRIEN_KHAI.toUpperCase();
kiem('công tắc: CO_TRIEN_KHAI đúng tên chữ thường hs_goi_bac_hang_phuc_hop', CO_TRIEN_KHAI === 'hs_goi_bac_hang_phuc_hop');
kiem('công tắc: mặc định TẮT khi môi trường trống hoặc giá trị tắt',
  dangBatHangPhucHop({}) === false
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: '' }) === false
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: '0' }) === false
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: 'off' }) === false
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: 'false' }) === false);
kiem('công tắc: từ chối tuyệt đối khóa viết hoa (không dùng toUpperCase)',
  dangBatHangPhucHop({ [khoaVietHoa]: '1' }) === false
  && dangBatHangPhucHop({ [khoaVietHoa]: 'true' }) === false
  && dangBatHangPhucHop({ [khoaVietHoa]: 'on' }) === false);
kiem('công tắc: chỉ BẬT khi khóa chữ thường là 1/on/true',
  dangBatHangPhucHop({ [CO_TRIEN_KHAI]: '1' }) === true
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: 'on' }) === true
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: 'true' }) === true);

const DU_6_CAU_TRUC = [
  'DON_LE',
  'BO_BAN_LE',
  'TO_HOP_LIEN_HOP',
  'DA_CHUC_NANG',
  'THAO_ROI_DONG_BO',
  'BO_PHAN_PHU_THUOC_MAY_CHU',
];
kiem('hằng CAU_TRUC_LO_HANG đủ 6 mã cấu trúc hợp đồng',
  DU_6_CAU_TRUC.every((k) => CAU_TRUC_LO_HANG[k] === k));

// ── 3. Đối chiếu sâu 6 ca mẫu: khớp girApDung, basis RULE_TABLE, ghim tọa độ, ủy quyền ─────────────
const tapMau = docJson('docs/hop-dong/mau/s2-hang-phuc-hop.json');
const layRules = (kq) => (kq?.gir?.determinations || []).map((d) => d.ruleKey);
const moiTrichHopLe = (kq) => Array.isArray(kq?.trichDan)
  && kq.trichDan.length > 0
  && kq.trichDan.every((t) => Boolean(ghim(t.idCau, t.nguyenVan)?.ok));

for (const ca of tapMau.caMau) {
  const kv = ca.kyVong;
  const kq = phanRaHangPhucHop(ca.dauVao);
  kiem(`ca mẫu ${ca.id}: phanRaHangPhucHop trả đúng cauTruc=${kv.cauTruc} và trangThai=${kv.trangThai}`,
    kq.cauTruc === kv.cauTruc && kq.trangThai === kv.trangThai,
    `${kq.cauTruc}:${kq.trangThai}`);
  kiem(`ca mẫu ${ca.id}: khớp chính xác tập girApDung=${JSON.stringify(kv.girApDung)}`,
    JSON.stringify(layRules(kq)) === JSON.stringify(kv.girApDung),
    JSON.stringify(layRules(kq)));
  kiem(`ca mẫu ${ca.id}: mọi trích dẫn đều basis=RULE_TABLE và ghim nguyên văn ok`,
    kq.gir.determinations.every((d) => d.basis === 'RULE_TABLE' && d.evidence != null)
    && moiTrichHopLe(kq));
}

// ── 4. Ca biên: Hàng đơn lẻ DON_LE (cấm Quy tắc 2a/3/5) ───────────────────────────────────────────
const donLeBatSen = phanRaHangPhucHop({
  tenHang: 'Bát sen nhựa ABS đơn lẻ',
  moTa: 'Bát sen tắm bằng nhựa ABS bán rời, không kèm dây vòi hay van chia nước',
  vatLieu: 'nhựa ABS',
  thanhPhan: [{ ten: 'Bát sen nhựa ABS', nhomDuKien: '3924', laBaoBi: false }],
  dongGoiBanLe: false,
  dongBoThaoRoi: false,
});
kiem('ca biên DON_LE: bát sen đơn lẻ -> CHOT 39249090, chỉ phát Quy tắc 1 và 6 (cấm 2a/3/5)',
  donLeBatSen.cauTruc === 'DON_LE'
  && donLeBatSen.trangThai === 'CHOT'
  && donLeBatSen.nhom4 === '3924'
  && donLeBatSen.ma8 === '39249090'
  && JSON.stringify(layRules(donLeBatSen)) === JSON.stringify(['1', '6'])
  && moiTrichHopLe(donLeBatSen),
  JSON.stringify({ ct: donLeBatSen.cauTruc, ma8: donLeBatSen.ma8, gir: layRules(donLeBatSen) }));

const donLeApSuat = phanRaHangPhucHop({
  tenHang: 'Đồng hồ đo áp suất lốp xe ô tô',
  moTa: 'Thiết bị đo áp suất lốp đơn lẻ sử dụng cho xe có động cơ',
  thanhPhan: [{ ten: 'Đồng hồ đo áp suất lốp ô tô', nhomDuKien: '9026', laBaoBi: false }],
  dongGoiBanLe: false,
  dongBoThaoRoi: false,
});
kiem('ca biên DON_LE: đồng hồ đo áp suất lốp đơn lẻ -> CHOT 90262050, cấm Quy tắc 3/5',
  donLeApSuat.cauTruc === 'DON_LE'
  && donLeApSuat.trangThai === 'CHOT'
  && donLeApSuat.ma8 === '90262050'
  && !layRules(donLeApSuat).some((r) => ['2a', '3a', '3b', '3c', '5'].includes(r))
  && moiTrichHopLe(donLeApSuat));

// ── 5. Ca biên & ca âm: Tổ hợp máy Phần XVI (cấm Quy tắc 3 tuyệt đối) ──────────────────────────────
const toHopKhongDien = phanRaHangPhucHop({
  tenHang: 'Dây chuyền phun sơn thủ công không hoạt động bằng điện',
  moTa: 'Tổ hợp buồng phun sơn và khung băng chuyền liên kết bằng ống khí nén để phun sơn, không hoạt động bằng điện',
  thanhPhan: [
    { ten: 'Băng chuyền con lăn', vaiTro: 'BO_PHAN_LIEN_KET', nhomDuKien: '8428', laBaoBi: false },
    { ten: 'Buồng phun sơn khí nén', vaiTro: 'CHUC_NANG_XAC_DINH', nhomDuKien: '8424', laBaoBi: false },
  ],
  lienKetBangOngCap: true,
  motChucNangRo: true,
  duKienBoSung: { hoatDongBangDien: false },
});
kiem('ca biên TO_HOP_LIEN_HOP: Chú giải 4 không hoạt động bằng điện -> CHOT 84248990, cấm Quy tắc 3',
  toHopKhongDien.cauTruc === 'TO_HOP_LIEN_HOP'
  && toHopKhongDien.trangThai === 'CHOT'
  && toHopKhongDien.ma8 === '84248990'
  && !layRules(toHopKhongDien).some((r) => r.startsWith('3'))
  && moiTrichHopLe(toHopKhongDien));

const toHopCg3ThieuChucNangChinh = phanRaHangPhucHop({
  tenHang: 'Máy liên hợp sấy và đóng gói công nghiệp',
  moTa: 'Máy liên hợp ghép hai máy thực hiện hai chức năng bổ trợ nhưng chưa rõ chức năng chính',
  thanhPhan: [
    { ten: 'Cụm sấy nhiệt', vaiTro: 'MAY_LIEN_HOP', nhomDuKien: '8419', laBaoBi: false },
    { ten: 'Cụm đóng gói', vaiTro: 'MAY_LIEN_HOP', nhomDuKien: '8422', laBaoBi: false },
  ],
  lienKetBangOngCap: true,
  motChucNangRo: false,
  dongGoiBanLe: false,
});
kiem('ca âm TO_HOP_LIEN_HOP: Chú giải 3 thiếu chức năng chính -> DUNG_HOI, ma8=null, cấm Quy tắc 3',
  toHopCg3ThieuChucNangChinh.cauTruc === 'TO_HOP_LIEN_HOP'
  && toHopCg3ThieuChucNangChinh.trangThai === 'DUNG_HOI'
  && toHopCg3ThieuChucNangChinh.ma8 === null
  && toHopCg3ThieuChucNangChinh.cauHoi?.khoa === 'chucNangChinh'
  && !layRules(toHopCg3ThieuChucNangChinh).some((r) => r.startsWith('3'))
  && moiTrichHopLe(toHopCg3ThieuChucNangChinh));

// ── 6. Ca biên & ca âm: Bộ bán lẻ (TACH_DONG khi không đóng gói chung, DUNG_HOI khi thiếu) ─────────
const boTachDong = phanRaHangPhucHop({
  tenHang: 'Bát sen nhựa ABS và van chia nước nhập rời từng thùng',
  moTa: 'Hàng nhập rời chưa đóng gói bán lẻ chung',
  thanhPhan: [
    { ten: 'Bát sen nhựa ABS', vaiTro: 'DAC_TRUNG_CO_BAN', nhomDuKien: '3924', laBaoBi: false },
    { ten: 'Van chia nước kim loại', vaiTro: 'PHU_KIEN_BO', nhomDuKien: '8481', laBaoBi: false },
  ],
  dongGoiBanLe: false,
  dongBoThaoRoi: false,
});
kiem('ca âm BO_BAN_LE: dongGoiBanLe=false -> TACH_DONG, ma8=null, đủ 2 dòng khai riêng, cấm Quy tắc 3b',
  boTachDong.cauTruc === 'BO_BAN_LE'
  && boTachDong.trangThai === 'TACH_DONG'
  && boTachDong.ma8 === null
  && boTachDong.dongKhaiRieng.length === 2
  && boTachDong.dongKhaiRieng.some((d) => d.ma8 === '39249090')
  && boTachDong.dongKhaiRieng.some((d) => d.ma8 === '84818099')
  && !layRules(boTachDong).includes('3b')
  && moiTrichHopLe(boTachDong));

const boThieuDongGoi = phanRaHangPhucHop({
  tenHang: 'Bát sen nhựa ABS kèm van chia nước chưa rõ quy cách đóng gói',
  moTa: 'Gồm bát sen nhựa ABS và van chia nước',
  thanhPhan: [
    { ten: 'Bát sen nhựa ABS', vaiTro: 'DAC_TRUNG_CO_BAN', nhomDuKien: '3924', laBaoBi: false },
    { ten: 'Van chia nước kim loại', vaiTro: 'PHU_KIEN_BO', nhomDuKien: '8481', laBaoBi: false },
  ],
  dongGoiBanLe: null,
  dongBoThaoRoi: false,
});
kiem('ca biên BO_BAN_LE: dongGoiBanLe=null -> DUNG_HOI câu hỏi dongGoiBanLe, ma8=null',
  boThieuDongGoi.cauTruc === 'BO_BAN_LE'
  && boThieuDongGoi.trangThai === 'DUNG_HOI'
  && boThieuDongGoi.ma8 === null
  && boThieuDongGoi.cauHoi?.khoa === 'dongGoiBanLe'
  && !layRules(boThieuDongGoi).includes('3b'));

const boCoMonNgoaiBo = phanRaHangPhucHop({
  tenHang: 'Bộ vòi sen bán lẻ kèm quà tặng khăn mặt ngoài bộ',
  moTa: 'Bộ vòi sen đóng hộp bán lẻ gồm bát sen nhựa ABS, van chia nước và khăn tặng rời',
  thanhPhan: [
    { ten: 'Bát sen nhựa ABS', vaiTro: 'DAC_TRUNG_CO_BAN', nhomDuKien: '3924', laBaoBi: false },
    { ten: 'Van chia nước', vaiTro: 'PHU_KIEN_BO', nhomDuKien: '8481', laBaoBi: false },
    { ten: 'Khăn mặt tặng kèm ngoài bộ', vaiTro: 'MON_PHU_NGOAI_BO', nhomDuKien: '6302', laBaoBi: false },
  ],
  dongGoiBanLe: true,
  dongBoThaoRoi: false,
});
kiem('ca biên BO_BAN_LE: món phụ ngoài bộ được tách vào dongKhaiRieng trong khi bộ chính chốt 39249090',
  boCoMonNgoaiBo.trangThai === 'CHOT'
  && boCoMonNgoaiBo.ma8 === '39249090'
  && boCoMonNgoaiBo.dongKhaiRieng.length === 1
  && boCoMonNgoaiBo.dongKhaiRieng[0].nhomDuKien === '6302');

// ── 7. Ca biên & ca âm: Hàng tháo rời đồng bộ (thiếu đặc trưng cơ bản -> DUNG_HOI; dự phòng -> tách) ──
const thaoRoiThieuDacTrungNull = phanRaHangPhucHop({
  tenHang: 'Linh kiện vỏ tủ điện tháo rời chưa rõ mức đồng bộ',
  moTa: 'Một số tấm vỏ tủ phân phối điện chưa lắp ráp',
  thanhPhan: [
    { ten: 'Tấm vỏ khung tủ', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8538', laBaoBi: false },
  ],
  dongGoiBanLe: false,
  dongBoThaoRoi: true,
});
kiem('ca âm THAO_ROI_DONG_BO: chưa rõ đặc trưng cơ bản -> DUNG_HOI coDacTrungCoBanHoanChinh, ma8=null',
  thaoRoiThieuDacTrungNull.cauTruc === 'THAO_ROI_DONG_BO'
  && thaoRoiThieuDacTrungNull.trangThai === 'DUNG_HOI'
  && thaoRoiThieuDacTrungNull.ma8 === null
  && thaoRoiThieuDacTrungNull.cauHoi?.khoa === 'coDacTrungCoBanHoanChinh'
  && !layRules(thaoRoiThieuDacTrungNull).some((r) => r.startsWith('3'))
  && moiTrichHopLe(thaoRoiThieuDacTrungNull));

const thaoRoiKhongCoDacTrung = phanRaHangPhucHop({
  tenHang: 'Tấm thép lẻ chưa đủ đặc trưng cơ bản của vỏ tủ điện',
  moTa: 'Chỉ có một vài tấm vỏ rời, chưa có đặc trưng cơ bản của tủ hoàn chỉnh',
  thanhPhan: [
    { ten: 'Tấm vỏ lẻ', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8538', laBaoBi: false },
  ],
  dongGoiBanLe: false,
  dongBoThaoRoi: true,
  coDacTrungCoBanHoanChinh: false,
});
kiem('ca âm THAO_ROI_DONG_BO: coDacTrungCoBanHoanChinh=false -> DUNG_HOI và không phát Quy tắc 2a',
  thaoRoiKhongCoDacTrung.cauTruc === 'THAO_ROI_DONG_BO'
  && thaoRoiKhongCoDacTrung.trangThai === 'DUNG_HOI'
  && thaoRoiKhongCoDacTrung.ma8 === null
  && !layRules(thaoRoiKhongCoDacTrung).includes('2a'));

const thaoRoiTrungApVaDuPhong = phanRaHangPhucHop({
  tenHang: 'Tủ vỏ phân phối điện trung áp mô-đun tháo rời đồng bộ kèm linh kiện dự phòng',
  moTa: 'Tủ vỏ phân phối điện dùng cho điện áp trên 1.000 V xuất trình ở dạng mô-đun chưa lắp ráp đồng bộ',
  thanhPhan: [
    { ten: 'Bộ khung vỏ tủ đồng bộ', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8538', laBaoBi: false },
    { ten: 'Thanh cái dự phòng dư thừa', vaiTro: 'LINH_KIEN_DU_PHONG', nhomDuKien: '8538', laBaoBi: false },
  ],
  dongGoiBanLe: false,
  dongBoThaoRoi: true,
  coDacTrungCoBanHoanChinh: true,
  duKienBoSung: { dienApKhongQua1000V: false },
});
kiem('ca biên THAO_ROI_DONG_BO: điện áp > 1.000V -> 85381029 và tách linh kiện dự phòng vào dongKhaiRieng',
  thaoRoiTrungApVaDuPhong.trangThai === 'CHOT'
  && thaoRoiTrungApVaDuPhong.ma8 === '85381029'
  && thaoRoiTrungApVaDuPhong.dongKhaiRieng.length === 1
  && JSON.stringify(layRules(thaoRoiTrungApVaDuPhong)) === JSON.stringify(['1', '2a', '6']));

// ── 8. Ca biên: Đa chức năng (Quy tắc 3c + bao bì nổi trội / dùng lặp lại Quy tắc 5) ───────────────
const daChucNangBaoBiNoiTroi = phanRaHangPhucHop({
  tenHang: 'Bộ dụng cụ khẩn cấp kèm vali da cao cấp nổi trội hơn hàng',
  moTa: 'Bộ đóng bán lẻ nhiều món ngang bằng không phân định theo Quy tắc 3(a)/3(b), kèm vali chuyên dùng nổi trội hơn hàng chứa đựng',
  thanhPhan: [
    { ten: 'Vali da cao cấp', vaiTro: 'BAO_BI_CHUYEN_DUNG', nhomDuKien: '4202', laBaoBi: true, noiTroiHonHang: true },
    { ten: 'Dây cáp kích bình', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '8544', laBaoBi: false },
    { ten: 'Đồng hồ đo áp suất lốp ô tô', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '9026', laBaoBi: false },
  ],
  dongGoiBanLe: true,
  khongXacDinhDacTrungCoBan3b: true,
});
kiem('ca biên DA_CHUC_NANG: bao bì nổi trội bị tách vào dongKhaiRieng và không gộp theo Quy tắc 5',
  daChucNangBaoBiNoiTroi.cauTruc === 'DA_CHUC_NANG'
  && daChucNangBaoBiNoiTroi.trangThai === 'CHOT'
  && daChucNangBaoBiNoiTroi.ma8 === '90262050'
  && daChucNangBaoBiNoiTroi.dongKhaiRieng.length === 1
  && daChucNangBaoBiNoiTroi.dongKhaiRieng[0].nhomDuKien === '4202'
  && !layRules(daChucNangBaoBiNoiTroi).includes('5')
  && layRules(daChucNangBaoBiNoiTroi).includes('3c'));

// ── 9. Ca biên & ca âm: Đệ quy máy chủ B6 & thứ tự Chú giải 2 Phần XVI ────────────────────────────
const boPhan1g = xacDinhMayChuBoPhan({
  tenHang: 'Bu lông thép công dụng chung dùng cho vận thăng nâng',
  vatLieu: 'thép',
  mayChu: { ten: 'Vận thăng nâng', nhom: '8428', phanNhom: '842810' },
});
kiem('thứ tự CG2 bước 1: bu lông công dụng chung -> LOAI_TRU_CHU_GIAI_1 (7318, không vào 8431, cấm Quy tắc 3)',
  boPhan1g.buocChuGiai2 === 'LOAI_TRU_CHU_GIAI_1'
  && boPhan1g.nhom4 === '7318'
  && !layRules(boPhan1g).some((r) => r.startsWith('3'))
  && boPhan1g.trichDan.some((t) => t.idCau === 'phan:XV:cg:2')
  && moiTrichHopLe(boPhan1g));

const quatKhongThanhPhan = xacDinhMayChuBoPhan({
  tenHang: 'Quạt giải nhiệt máy biến áp GFDD470-150',
  moTa: 'Quạt làm mát công suất không quá 125 kW, không có lưới bảo vệ, không phải quạt phòng nổ hầm lò',
  mayChu: { ten: 'Máy biến áp lực', nhom: '8504', phanNhom: '850423' },
});
kiem('thứ tự CG2 bước 2(a): quạt giải nhiệt MBA dù không truyền thanhPhan vẫn giữ 84145949, chặn 85049090',
  quatKhongThanhPhan.buocChuGiai2 === '2a_DINH_DANH_RIENG'
  && quatKhongThanhPhan.trangThai === 'CHOT'
  && quatKhongThanhPhan.ma8 === '84145949'
  && !layRules(quatKhongThanhPhan).some((r) => r.startsWith('3')));

const quatThieuThongSo = xacDinhMayChuBoPhan({
  tenHang: 'Quạt giải nhiệt máy biến áp',
  moTa: 'Quạt làm mát gắn máy biến áp chưa rõ công suất và lưới bảo vệ',
  mayChu: { ten: 'Máy biến áp lực', nhom: '8504' },
});
kiem('ca âm CG2 bước 2(a): quạt 8414.59 thiếu công suất/lưới bảo vệ -> DUNG_HOI, ma8=null (không đoán mù)',
  quatThieuThongSo.trangThai === 'DUNG_HOI'
  && quatThieuThongSo.nhom4 === '8414'
  && quatThieuThongSo.phanNhom6 === '841459'
  && quatThieuThongSo.ma8 === null
  && Boolean(quatThieuThongSo.cauHoi?.khoa));

const bacTrucThieuQuay = xacDinhMayChuBoPhan({
  tenHang: 'Bạc trục ty máy khoan',
  mayChu: { ten: 'Máy khoan', nhom: '8430' },
});
kiem('ca âm CG2: bạc trục thiếu trucQuay -> DUNG_HOI câu hỏi trucQuay, ma8=null, cấm Quy tắc 3',
  bacTrucThieuQuay.trangThai === 'DUNG_HOI'
  && bacTrucThieuQuay.ma8 === null
  && bacTrucThieuQuay.cauHoi?.khoa === 'trucQuay'
  && !layRules(bacTrucThieuQuay).some((r) => r.startsWith('3')));

const b6QuaDuKienBoSung = xacDinhMayChuBoPhan({
  tenHang: 'Con lăn dẫn hướng bằng thép dùng cho vận thăng nâng',
  vatLieu: 'thép',
  mayChu: { ten: 'Vận thăng nâng', nhom: '8428', phanNhom: '842810', duKien: {} },
  duKienBoSung: { mayChu_choNguoi: true },
});
kiem('B6 đệ quy: trả lời câu hỏi mayChu_choNguoi=true qua duKienBoSung -> CHOT 84313120',
  b6QuaDuKienBoSung.trangThai === 'CHOT'
  && b6QuaDuKienBoSung.ma8 === '84313120'
  && b6QuaDuKienBoSung.truyVetMayChu?.maMayChuMucX === '84281031');

const b6BiChanCamMa8 = xacDinhMayChuBoPhan(
  {
    tenHang: 'Con lăn dẫn hướng bằng thép dùng cho vận thăng nâng',
    vatLieu: 'thép',
    mayChu: { ten: 'Vận thăng nâng', nhom: '8428', phanNhom: '842810', duKien: { choNguoi: false } },
  },
  { camMa8: ['84313110'] },
);
kiem('rào camMa8: không bao giờ trả mã nằm trong camMa8',
  b6BiChanCamMa8.ma8 !== '84313110' && b6BiChanCamMa8.trangThai === 'DUNG_HOI');

// Kiểm chứng đệ quy máy chủ B6 tổng quát trên nhóm khác ngoài 6 ca mẫu (8450.90 máy giặt)
const dong8450 = timDongThamChieuMayChu('8450');
const b6MayGiatThieu = xacDinhMayChuBoPhan({
  tenHang: 'Lồng giặt thép dùng cho máy giặt',
  vatLieu: 'thép',
  mayChu: { ten: 'Máy giặt', nhom: '8450' },
});
const b6MayGiatTren10Kg = xacDinhMayChuBoPhan({
  tenHang: 'Lồng giặt thép dùng cho máy giặt',
  vatLieu: 'thép',
  mayChu: { ten: 'Máy giặt công nghiệp trên 10 kg', nhom: '8450', phanNhom: '845020' },
});
kiem('B6 tổng quát ngoài 6 ca mẫu (8450.90): thiếu phân nhóm máy chủ -> DUNG_HOI; có 845020 -> CHOT 84509010',
  dong8450.length >= 2
  && b6MayGiatThieu.trangThai === 'DUNG_HOI'
  && b6MayGiatThieu.phanNhom6 === '845090'
  && b6MayGiatThieu.ma8 === null
  && b6MayGiatTren10Kg.trangThai === 'CHOT'
  && b6MayGiatTren10Kg.ma8 === '84509010'
  && !layRules(b6MayGiatTren10Kg).some((r) => r.startsWith('3'))
  && moiTrichHopLe(b6MayGiatTren10Kg));

const boPhan2cThieuDien = xacDinhMayChuBoPhan({
  tenHang: 'Linh kiện dùng chung cho nhiều loại máy khác nhau',
  duKienBoSung: { nhieuLoaiMay: true },
});
const boPhan2cCoKhi = xacDinhMayChuBoPhan({
  tenHang: 'Linh kiện dùng chung cho nhiều loại máy khác nhau',
  duKienBoSung: { nhieuLoaiMay: true, dungDien: false },
});
kiem('thứ tự CG2 bước 2(c): thiếu dungDien -> DUNG_HOI; không điện -> CHOT 8487, cấm Quy tắc 3',
  boPhan2cThieuDien.trangThai === 'DUNG_HOI'
  && boPhan2cThieuDien.cauHoi?.khoa === 'dungDien'
  && boPhan2cCoKhi.trangThai === 'CHOT'
  && boPhan2cCoKhi.nhom4 === '8487'
  && !layRules(boPhan2cCoKhi).some((r) => r.startsWith('3')));

xong();
