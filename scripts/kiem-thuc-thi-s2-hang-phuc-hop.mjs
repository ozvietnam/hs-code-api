#!/usr/bin/env node
// scripts/kiem-thuc-thi-s2-hang-phuc-hop.mjs — Cổng kiểm đơn vị cho Mũi S2:
//   - Vệ sinh tệp (0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 LLM, 0 mạng, 0 rò nhãn GIR tự do, không nối đường khách)
//   - Công tắc triển khai chữ thường CO_TRIEN_KHAI (mặc định TẮT, từ chối khóa viết hoa kể cả trên process.env Windows)
//   - Đối chiếu toàn bộ 6 ca mẫu (khớp girApDung, basis RULE_TABLE, ghim nguyên văn, đồng bộ evidence.idCau -> trichDan)
//   - Toàn bộ ca biên, ca âm và ca kiểm toán P1..P12 + đầu vào rỗng {} + bất biến trạng thái CHOT/DUNG_HOI.
// Không LLM, không mạng, không ghi data/.

import { createRequire } from 'node:module';
import { boKiem, baoDong, baoDongBo, co, doc, docJson, tepMa } from './lib-luat.mjs';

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
  const bd = baoDongBo(t, (tu, den) => ((tu === 'api/classify.js' || tu === 'api/suggest.js') && den === 'lib/tri-thuc/bong-pheu-h4.js') || (tu === 'api/classify.js' && den === 'lib/tri-thuc/noi-ghep-chuoi.js'));
  return bd.has(TEP_HPH) || bd.has(TEP_MC);
});
kiem('an toàn L1: không đường khách nào nạp hai mô-đun S2', duongKhachNapS2.length === 0, duongKhachNapS2.join(', '));
// ADR-0021: cạnh api/classify.js → lib/tri-thuc/noi-ghep-chuoi.js được miễn ở trên vì đầu nối đứng sau cờ HS_GHEP_CHUOI mặc định TẮT.
kiem('an toàn L1: đầu nối ghép chuỗi (cạnh được miễn) mặc định tắt trong bảng cờ', docJson('data/luat/bang-co.json').co.some((c) => c.ten === 'HS_GHEP_CHUOI' && c.macDinhBat === false && c.doiQuyetDinhLLM === true));

const loiDongCoNapS2 = ['lib/classify.js', 'lib/engine-loop.js', 'lib/llm-tier.js', 'lib/llm.mjs'].filter((t) => {
  const bd = baoDong(t);
  return bd.has(TEP_HPH) || bd.has(TEP_MC);
});
kiem('an toàn L1: lõi động cơ có 0 bao đóng tới hai mô-đun S2', loiDongCoNapS2.length === 0, loiDongCoNapS2.join(', '));

// ── 2. Công tắc triển khai chữ thường CO_TRIEN_KHAI & thử thật trên process.env Windows ───────────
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
kiem('công tắc: từ chối tuyệt đối khóa viết hoa trên object thường',
  dangBatHangPhucHop({ [khoaVietHoa]: '1' }) === false
  && dangBatHangPhucHop({ [khoaVietHoa]: 'true' }) === false
  && dangBatHangPhucHop({ [khoaVietHoa]: 'on' }) === false);
kiem('công tắc: chỉ BẬT khi khóa chữ thường là 1/on/true',
  dangBatHangPhucHop({ [CO_TRIEN_KHAI]: '1' }) === true
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: 'on' }) === true
  && dangBatHangPhucHop({ [CO_TRIEN_KHAI]: 'true' }) === true);

// Thử trực tiếp trên process.env (kiểm phòng bẫy không phân biệt hoa/thường trên Windows)
const coThuongCu = Object.keys(process.env).includes(CO_TRIEN_KHAI) ? process.env[CO_TRIEN_KHAI] : undefined;
const coHoaCu = Object.keys(process.env).includes(khoaVietHoa) ? process.env[khoaVietHoa] : undefined;
try {
  delete process.env[CO_TRIEN_KHAI];
  delete process.env[khoaVietHoa];
  process.env[khoaVietHoa] = '1';
  const ketQuaHoaTrenProcessEnv = dangBatHangPhucHop(process.env);
  delete process.env[khoaVietHoa];
  process.env[CO_TRIEN_KHAI] = '1';
  const ketQuaThuongTrenProcessEnv = dangBatHangPhucHop(process.env);
  kiem('công tắc Windows process.env: khóa viết hoa trả false, khóa chữ thường trả true',
    ketQuaHoaTrenProcessEnv === false && ketQuaThuongTrenProcessEnv === true,
    JSON.stringify({ ketQuaHoaTrenProcessEnv, ketQuaThuongTrenProcessEnv }));
} finally {
  delete process.env[CO_TRIEN_KHAI];
  delete process.env[khoaVietHoa];
  if (coThuongCu !== undefined) process.env[CO_TRIEN_KHAI] = coThuongCu;
  if (coHoaCu !== undefined) process.env[khoaVietHoa] = coHoaCu;
}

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

// Hàm kiểm bất biến cứng cho mọi đầu ra của S2
const layRules = (kq) => (kq?.gir?.determinations || []).map((d) => d.ruleKey);
const moiTrichHopLe = (kq) => Array.isArray(kq?.trichDan)
  && kq.trichDan.length > 0
  && kq.trichDan.every((t) => Boolean(ghim(t.idCau, t.nguyenVan)?.ok));
const datBatBienCung = (kq) => {
  if (!kq || typeof kq !== 'object') return false;
  if (kq.trangThai === 'CHOT' && !(typeof kq.ma8 === 'string' && /^\d{8}$/.test(kq.ma8))) return false;
  if (kq.trangThai === 'DUNG_HOI' && (kq.ma8 !== null || !kq.cauHoi?.khoa || !kq.cauHoi?.dieuKienLuat)) return false;
  const tapIdTrich = new Set((kq.trichDan || []).map((t) => t.idCau));
  const dets = kq.gir?.determinations || [];
  if (!dets.length) return false;
  for (const d of dets) {
    if (d.basis !== 'RULE_TABLE' && d.basis !== 'DETERMINISTIC') return false;
    if (!d.evidence) return false;
    if (d.evidence.idCau && !tapIdTrich.has(d.evidence.idCau)) return false;
  }
  return moiTrichHopLe(kq);
};

// ── 3. Đối chiếu sâu 6 ca mẫu (gồm P12: s2-06 có gir:1 trong trichDan[]) ──────────────────────────
const tapMau = docJson('docs/hop-dong/mau/s2-hang-phuc-hop.json');
for (const ca of tapMau.caMau) {
  const kv = ca.kyVong;
  const kq = phanRaHangPhucHop(ca.dauVao);
  kiem(`ca mẫu ${ca.id}: phanRaHangPhucHop đúng cauTruc=${kv.cauTruc}, trangThai=${kv.trangThai}`,
    kq.cauTruc === kv.cauTruc && kq.trangThai === kv.trangThai,
    `${kq.cauTruc}:${kq.trangThai}`);
  kiem(`ca mẫu ${ca.id}: khớp chính xác girApDung=${JSON.stringify(kv.girApDung)}`,
    JSON.stringify(layRules(kq)) === JSON.stringify(kv.girApDung),
    JSON.stringify(layRules(kq)));
  kiem(`ca mẫu ${ca.id}: đạt toàn bộ bất biến cứng và đồng bộ evidence.idCau -> trichDan[]`,
    datBatBienCung(kq));
}
const kqS206 = phanRaHangPhucHop(tapMau.caMau.find((c) => c.id === 's2-06').dauVao);
kiem('P12 (Blocker 4.5): s2-06 có gir:1 được ghim trong trichDan[] khớp evidence.idCau',
  kqS206.trichDan.some((t) => t.idCau === 'gir:1') && datBatBienCung(kqS206));

// ── 4. Blocker 1 (P1): Đệ quy B6 không chốt mù phân nhóm 6 số khi dòng tham chiếu hẹp hơn (8 số) ───
const p1 = xacDinhMayChuBoPhan({
  tenHang: 'Con lăn thép dùng cho băng tải công nghiệp',
  moTa: 'Con lăn dẫn hướng lắp cho băng tải công nghiệp chở hàng trong nhà máy',
  vatLieu: 'thép',
  mayChu: { ten: 'Băng tải công nghiệp chở hàng trong nhà máy', nhom: '8428', phanNhom: '842839' },
});
kiem('P1 (Blocker 1): 842839 (băng tải công nghiệp) -> DUNG_HOI, cấm chốt 84313910, ungVienMa8 có 84313910 và 84313990',
  p1.trangThai === 'DUNG_HOI'
  && p1.nhom4 === '8431'
  && p1.phanNhom6 === '843139'
  && p1.ma8 === null
  && p1.ungVienMa8.includes('84313910')
  && p1.ungVienMa8.includes('84313990')
  && !layRules(p1).some((r) => r.startsWith('3'))
  && datBatBienCung(p1),
  JSON.stringify({ trangThai: p1.trangThai, ma8: p1.ma8, uv: p1.ungVienMa8, khoa: p1.cauHoi?.khoa }));

// ── 5. Blocker 2 (P2, P2b, P3, 842123, 84313950, 84149021): lọc đúng máy chủ & không gán nhầm pn6 ─
const p2Dong8426 = timDongThamChieuMayChu('8431', '8426');
const p2 = xacDinhMayChuBoPhan({
  tenHang: 'Khung dẫn hướng bằng thép dùng cho cần trục tháp',
  vatLieu: 'thép',
  mayChu: { ten: 'Cần trục tháp', nhom: '8426' },
});
kiem('P2 (Blocker 2): máy chủ 8426 chỉ khớp đúng 84314110/84314910 (0 rò 8425/8428/8430), phanNhom6=null, DUNG_HOI',
  JSON.stringify(p2Dong8426.map((d) => d.ma8)) === JSON.stringify(['84314110', '84314910'])
  && p2.nhom4 === '8431'
  && p2.phanNhom6 === null
  && p2.trangThai === 'DUNG_HOI'
  && JSON.stringify(p2.ungVienMa8) === JSON.stringify(['84314110', '84314910'])
  && datBatBienCung(p2),
  JSON.stringify({ d8426: p2Dong8426.map((d) => d.ma8), pn6: p2.phanNhom6, uv: p2.ungVienMa8 }));

const p2bDong8427 = timDongThamChieuMayChu('8431', '8427');
const p2b = xacDinhMayChuBoPhan({
  tenHang: 'Khung càng nâng bằng thép dùng cho xe nâng hàng',
  vatLieu: 'thép',
  mayChu: { ten: 'Xe nâng hàng', nhom: '8427' },
});
kiem('P2b (Blocker 2): máy chủ 8427 không có dòng tham chiếu -> timDongThamChieuMayChu trả [] (không đổ 8425/8428/8430), KHONG_CAN_DE_QUY_B6',
  p2bDong8427.length === 0
  && p2b.nhom4 === '8431'
  && p2b.phanNhom6 === null
  && p2b.trangThai === 'DUNG_HOI'
  && p2b.truyVetMayChu?.trangThai === 'KHONG_CAN_DE_QUY_B6'
  && datBatBienCung(p2b),
  JSON.stringify({ len: p2bDong8427.length, pn6: p2b.phanNhom6, tv: p2b.truyVetMayChu?.trangThai }));

const p3 = xacDinhMayChuBoPhan({
  tenHang: 'Tấm dẫn hướng bằng thép dùng cho máy nâng hạ',
  vatLieu: 'thép',
  mayChu: { ten: 'Máy nâng hạ công nghiệp', nhom: '8428' },
});
kiem('P3 (Blocker 2): mới biết nhom=8428 (trải 843131 + 843139) -> phanNhom6=null, KHÔNG kích nhầm mayChu_choNguoi',
  p3.trangThai === 'DUNG_HOI'
  && p3.nhom4 === '8431'
  && p3.phanNhom6 === null
  && p3.ma8 === null
  && p3.cauHoi?.khoa === 'mayChu_maMucX'
  && p3.ungVienMa8.includes('84313110')
  && p3.ungVienMa8.includes('84313910')
  && p3.ungVienMa8.includes('84313950')
  && p3.ungVienMa8.includes('84313990')
  && datBatBienCung(p3),
  JSON.stringify({ pn6: p3.phanNhom6, khoa: p3.cauHoi?.khoa, uv: p3.ungVienMa8 }));

const kq842123 = xacDinhMayChuBoPhan({
  tenHang: 'Lõi lọc thay thế dùng cho thiết bị lọc dầu',
  mayChu: { ten: 'Bộ lọc dầu động cơ đốt trong', nhom: '8421', phanNhom: '842123' },
});
const dong8414 = timDongThamChieuMayChu('8414', '8415');
kiem('Blocker 2 mẫu mở rộng: 842123 phủ đủ 84219921 và 84219929; 84149021 nhận nhóm 84.15',
  kq842123.trangThai === 'DUNG_HOI'
  && kq842123.phanNhom6 === '842199'
  && kq842123.ungVienMa8.includes('84219921')
  && kq842123.ungVienMa8.includes('84219929')
  && dong8414.some((d) => d.ma8 === '84149021')
  && datBatBienCung(kq842123),
  JSON.stringify({ uv8421: kq842123.ungVienMa8, d8414: dong8414.map((d) => d.ma8) }));

// ── 6. Blocker 3 (P4, P5, P10, {}): bất biến cứng khi camMa8 chặn hoặc đầu vào rỗng ───────────────
const p4 = xacDinhMayChuBoPhan(
  {
    tenHang: 'Con lăn dẫn hướng bằng thép dùng cho vận thăng nâng',
    vatLieu: 'thép',
    mayChu: { ten: 'Vận thăng nâng', nhom: '8428', phanNhom: '842810', duKien: { choNguoi: false } },
  },
  { camMa8: ['84313110'] },
);
kiem('P4 (Blocker 3): camMa8=[84313110] -> DUNG_HOI, cauHoi khác null, truyVetMayChu đồng bộ DUNG_HOI, không chuỗi null',
  p4.trangThai === 'DUNG_HOI'
  && p4.ma8 === null
  && Boolean(p4.cauHoi?.khoa && p4.cauHoi?.dieuKienLuat)
  && p4.truyVetMayChu?.trangThai === 'DUNG_HOI'
  && !String(p4.lyDo || '').includes('null')
  && datBatBienCung(p4),
  JSON.stringify({ trangThai: p4.trangThai, tv: p4.truyVetMayChu?.trangThai, lyDo: p4.lyDo }));

const p5 = xacDinhMayChuBoPhan(
  tapMau.caMau.find((c) => c.id === 's2-02').dauVao,
  { camMa8: ['84145949'] },
);
kiem('P5 (Blocker 3): camMa8=[84145949] -> hạ về DUNG_HOI với ma8=null và cauHoi đầy đủ',
  p5.trangThai === 'DUNG_HOI'
  && p5.ma8 === null
  && Boolean(p5.cauHoi?.khoa && p5.cauHoi?.dieuKienLuat)
  && datBatBienCung(p5));

const p10 = phanRaHangPhucHop(
  tapMau.caMau.find((c) => c.id === 's2-03').dauVao,
  { camMa8: ['39249090'] },
);
kiem('P10 (Blocker 3): camMa8=[39249090] trên bộ bán lẻ -> hạ về DUNG_HOI với ma8=null và cauHoi đầy đủ',
  p10.trangThai === 'DUNG_HOI'
  && p10.ma8 === null
  && Boolean(p10.cauHoi?.khoa && p10.cauHoi?.dieuKienLuat)
  && datBatBienCung(p10));

const kqRong = phanRaHangPhucHop({});
kiem('Blocker 3: phanRaHangPhucHop({}) đầu vào rỗng -> bắt buộc DUNG_HOI kèm cauHoi, cấm CHOT',
  kqRong.trangThai === 'DUNG_HOI'
  && kqRong.nhom4 === null
  && kqRong.ma8 === null
  && Boolean(kqRong.cauHoi?.khoa && kqRong.cauHoi?.dieuKienLuat)
  && datBatBienCung(kqRong));

// ── 7. Blocker 4 (P6, P7, P8, P9, P11): 5 ca pháp lý & cấu trúc ──────────────────────────────────
const p6 = phanRaHangPhucHop({
  tenHang: 'Máy bơm ly tâm công nghiệp tháo rời đồng bộ SKD',
  moTa: 'Máy bơm nước ly tâm hoàn chỉnh xuất trình ở dạng tháo rời đồng bộ để vận chuyển',
  thanhPhan: [
    { ten: 'Thân bơm và bánh công tác', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8413', laBaoBi: false },
    { ten: 'Động cơ dẫn động đồng bộ', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8413', laBaoBi: false },
  ],
  dongGoiBanLe: false,
  dongBoThaoRoi: true,
  coDacTrungCoBanHoanChinh: true,
});
kiem('P6 (Blocker 4.1): máy bơm hoàn chỉnh 8413 tháo rời đồng bộ KHÔNG trích phan:XVI:cg:2:b (dùng gir:1 + gir:2:a)',
  p6.cauTruc === 'THAO_ROI_DONG_BO'
  && p6.nhom4 === '8413'
  && !p6.trichDan.some((t) => t.idCau === 'phan:XVI:cg:2:b')
  && p6.trichDan.some((t) => t.idCau === 'gir:1')
  && p6.trichDan.some((t) => t.idCau === 'gir:2:a')
  && datBatBienCung(p6),
  JSON.stringify(p6.trichDan.map((t) => t.idCau)));

const p7 = phanRaHangPhucHop({
  tenHang: 'Lô cáp kích bình và đồng hồ đo áp suất lốp ô tô',
  moTa: 'Hai sản phẩm ngang bằng không xác định đặc trưng cơ bản, chưa rõ đóng gói bán lẻ hay không',
  thanhPhan: [
    { ten: 'Cáp kích bình ắc quy', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '8544', laBaoBi: false },
    { ten: 'Đồng hồ đo áp suất lốp ô tô', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '9026', laBaoBi: false },
  ],
  dongGoiBanLe: null,
  khongXacDinhDacTrungCoBan3b: true,
});
kiem('P7 (Blocker 4.2): DA_CHUC_NANG với dongGoiBanLe=null -> DUNG_HOI, không phát Quy tắc 3c mù',
  p7.cauTruc === 'DA_CHUC_NANG'
  && p7.trangThai === 'DUNG_HOI'
  && p7.ma8 === null
  && p7.cauHoi?.khoa === 'dongGoiBanLe'
  && !layRules(p7).includes('3c')
  && datBatBienCung(p7));

const p8 = phanRaHangPhucHop({
  tenHang: 'Bộ hai đồng hồ đo áp suất lốp xe ô tô đóng bán lẻ',
  moTa: 'Hai đồng hồ đo áp suất đều thuộc nhóm 9026 đóng chung hộp bán lẻ',
  thanhPhan: [
    { ten: 'Đồng hồ đo áp suất lốp xe ô tô loại cơ', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '9026', laBaoBi: false },
    { ten: 'Đồng hồ đo áp suất lốp xe ô tô loại điện tử', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '9026', laBaoBi: false },
  ],
  dongGoiBanLe: true,
  khongXacDinhDacTrungCoBan3b: true,
});
kiem('P8 (Blocker 4.2): 2 món CÙNG nhóm 9026 -> KHÔNG phát Quy tắc 3c (dùng Quy tắc 1 + 6)',
  p8.nhom4 === '9026'
  && !layRules(p8).includes('3c')
  && layRules(p8).includes('1')
  && datBatBienCung(p8),
  JSON.stringify({ gir: layRules(p8), ma8: p8.ma8 }));

const p8b = phanRaHangPhucHop({
  tenHang: 'Bộ dụng cụ đóng gói bán lẻ gồm đèn pin và đồng hồ đo áp suất',
  moTa: 'Đóng hộp bán lẻ gồm hai sản phẩm khác nhóm nhưng chưa đánh giá 3(a)/3(b)',
  thanhPhan: [
    { ten: 'Đèn đội đầu dùng pin', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '8513', laBaoBi: false },
    { ten: 'Đồng hồ đo áp suất lốp ô tô', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '9026', laBaoBi: false },
  ],
  dongGoiBanLe: true,
});
kiem('Blocker 4.2: DA_CHUC_NANG chưa xác nhận loại trừ 3(a)/3(b) -> DUNG_HOI, không nhảy thẳng Quy tắc 3c',
  p8b.trangThai === 'DUNG_HOI'
  && p8b.cauHoi?.khoa === 'xacNhanLoaiTru3ab'
  && !layRules(p8b).includes('3c')
  && datBatBienCung(p8b));

const p9 = phanRaHangPhucHop({
  tenHang: 'Thớt nhựa nhà bếp',
  moTa: 'Thớt cắt thực phẩm bằng nhựa dùng trong nhà bếp gia đình',
  thanhPhan: [{ ten: 'Thớt nhựa nhà bếp', nhomDuKien: '3924', laBaoBi: false }],
  dongGoiBanLe: false,
  dongBoThaoRoi: false,
});
kiem('P9 (Blocker 4.4): Thớt nhựa nhà bếp thuộc 3924.10 -> DUNG_HOI chất liệu melamin, CẤM chốt nhầm 39249090',
  p9.nhom4 === '3924'
  && p9.phanNhom6 === '392410'
  && p9.trangThai === 'DUNG_HOI'
  && p9.ma8 !== '39249090'
  && p9.cauHoi?.khoa === 'vatLieu392410'
  && datBatBienCung(p9),
  JSON.stringify({ pn6: p9.phanNhom6, ma8: p9.ma8, khoa: p9.cauHoi?.khoa }));

const p11 = phanRaHangPhucHop({
  tenHang: 'Con lăn dẫn hướng bằng thép chưa lắp ráp vào vận thăng nâng',
  moTa: 'Con lăn thép tháo rời để thay thế cho vận thăng nâng nhóm 8428.10',
  vatLieu: 'thép',
  mayChu: { ten: 'Vận thăng nâng', nhom: '8428', phanNhom: '842810', duKien: { choNguoi: null } },
  dongGoiBanLe: false,
  dongBoThaoRoi: false,
});
kiem('P11 (Blocker 4.3): dongBoThaoRoi=false không suy diễn THAO_ROI_DONG_BO -> giữ BO_PHAN_PHU_THUOC_MAY_CHU',
  p11.cauTruc === 'BO_PHAN_PHU_THUOC_MAY_CHU'
  && p11.nhom4 === '8431'
  && p11.phanNhom6 === '843131'
  && p11.trangThai === 'DUNG_HOI'
  && datBatBienCung(p11));

// ── 8. Các ca biên khác (DON_LE, tổ hợp máy, bộ bán lẻ, tháo rời, bao bì, CG2 1/2a/2b/2c, parser số) ──
const donLeBatSen = phanRaHangPhucHop({
  tenHang: 'Bát sen nhựa ABS đơn lẻ',
  moTa: 'Bát sen tắm bằng nhựa ABS bán rời, không kèm dây vòi hay van chia nước',
  thanhPhan: [{ ten: 'Bát sen nhựa ABS', nhomDuKien: '3924', laBaoBi: false }],
  dongGoiBanLe: false,
  dongBoThaoRoi: false,
});
kiem('ca biên DON_LE: bát sen đơn lẻ -> CHOT 39249090, chỉ phát Quy tắc 1 và 6 (cấm 2a/3/5)',
  donLeBatSen.cauTruc === 'DON_LE'
  && donLeBatSen.trangThai === 'CHOT'
  && donLeBatSen.ma8 === '39249090'
  && JSON.stringify(layRules(donLeBatSen)) === JSON.stringify(['1', '6'])
  && datBatBienCung(donLeBatSen));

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
kiem('ca âm TO_HOP_LIEN_HOP: Chú giải 3 thiếu chức năng chính -> DUNG_HOI, cấm Quy tắc 3',
  toHopCg3ThieuChucNangChinh.cauTruc === 'TO_HOP_LIEN_HOP'
  && toHopCg3ThieuChucNangChinh.trangThai === 'DUNG_HOI'
  && toHopCg3ThieuChucNangChinh.cauHoi?.khoa === 'chucNangChinh'
  && !layRules(toHopCg3ThieuChucNangChinh).some((r) => r.startsWith('3'))
  && datBatBienCung(toHopCg3ThieuChucNangChinh));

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
kiem('ca âm BO_BAN_LE: dongGoiBanLe=false -> TACH_DONG, đủ 2 dòng khai riêng, cấm Quy tắc 3b',
  boTachDong.trangThai === 'TACH_DONG'
  && boTachDong.dongKhaiRieng.length === 2
  && boTachDong.dongKhaiRieng.some((d) => d.ma8 === '39249090')
  && boTachDong.dongKhaiRieng.some((d) => d.ma8 === '84818099')
  && !layRules(boTachDong).includes('3b')
  && datBatBienCung(boTachDong));

const thaoRoiThieuDacTrung = phanRaHangPhucHop({
  tenHang: 'Linh kiện vỏ tủ điện tháo rời chưa rõ mức đồng bộ',
  moTa: 'Một số tấm vỏ tủ phân phối điện chưa lắp ráp',
  thanhPhan: [{ ten: 'Tấm vỏ khung tủ', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8538', laBaoBi: false }],
  dongGoiBanLe: false,
  dongBoThaoRoi: true,
});
kiem('ca âm THAO_ROI_DONG_BO: thiếu đặc trưng cơ bản -> DUNG_HOI, cấm Quy tắc 3',
  thaoRoiThieuDacTrung.cauTruc === 'THAO_ROI_DONG_BO'
  && thaoRoiThieuDacTrung.trangThai === 'DUNG_HOI'
  && thaoRoiThieuDacTrung.cauHoi?.khoa === 'coDacTrungCoBanHoanChinh'
  && !layRules(thaoRoiThieuDacTrung).some((r) => r.startsWith('3'))
  && datBatBienCung(thaoRoiThieuDacTrung));

const daChucNangBaoBiNoiTroi = phanRaHangPhucHop({
  tenHang: 'Bộ dụng cụ khẩn cấp kèm vali da cao cấp nổi trội hơn hàng',
  moTa: 'Bộ đóng bán lẻ nhiều món ngang bằng không phân định theo Quy tắc 3(a)/3(b)',
  thanhPhan: [
    { ten: 'Vali da cao cấp', vaiTro: 'BAO_BI_CHUYEN_DUNG', nhomDuKien: '4202', laBaoBi: true, noiTroiHonHang: true },
    { ten: 'Dây cáp kích bình', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '8544', laBaoBi: false },
    { ten: 'Đồng hồ đo áp suất lốp ô tô', vaiTro: 'THANH_PHAN_NGANG_BANG', nhomDuKien: '9026', laBaoBi: false },
  ],
  dongGoiBanLe: true,
  khongXacDinhDacTrungCoBan3b: true,
});
kiem('ca biên DA_CHUC_NANG: bao bì nổi trội tách vào dongKhaiRieng, không gộp theo Quy tắc 5',
  daChucNangBaoBiNoiTroi.trangThai === 'CHOT'
  && daChucNangBaoBiNoiTroi.ma8 === '90262050'
  && daChucNangBaoBiNoiTroi.dongKhaiRieng.length === 1
  && !layRules(daChucNangBaoBiNoiTroi).includes('5')
  && datBatBienCung(daChucNangBaoBiNoiTroi));

const quatParserSo = xacDinhMayChuBoPhan({
  tenHang: 'Quạt giải nhiệt máy biến áp',
  moTa: 'Quạt điện công suất 150 kW, có lưới bảo vệ, không phải quạt phòng nổ hầm lò',
  mayChu: { ten: 'Máy biến áp lực', nhom: '8504' },
});
const tuDienParserSo = phanRaHangPhucHop({
  tenHang: 'Tủ vỏ phân phối điện mô-đun tháo rời đồng bộ',
  moTa: 'Tủ vỏ phân phối điện chưa lắp đặt thiết bị đóng cắt, dùng cho điện áp 24 kV',
  thanhPhan: [{ ten: 'Bộ khung vỏ đồng bộ', vaiTro: 'THANH_PHAN_DONG_BO', nhomDuKien: '8538', laBaoBi: false }],
  dongGoiBanLe: false,
  dongBoThaoRoi: true,
  coDacTrungCoBanHoanChinh: true,
});
kiem('parser số học: quạt 150 kW có lưới bảo vệ -> 84145991; vỏ tủ 24 kV -> 85381029',
  quatParserSo.trangThai === 'CHOT' && quatParserSo.ma8 === '84145991'
  && tuDienParserSo.trangThai === 'CHOT' && tuDienParserSo.ma8 === '85381029'
  && datBatBienCung(quatParserSo) && datBatBienCung(tuDienParserSo));

const boPhan1g = xacDinhMayChuBoPhan({
  tenHang: 'Bu lông thép công dụng chung dùng cho vận thăng nâng',
  vatLieu: 'thép',
  mayChu: { ten: 'Vận thăng nâng', nhom: '8428', phanNhom: '842810' },
});
const b6MayGiatTren10Kg = xacDinhMayChuBoPhan({
  tenHang: 'Lồng giặt thép dùng cho máy giặt',
  vatLieu: 'thép',
  mayChu: { ten: 'Máy giặt công nghiệp trên 10 kg', nhom: '8450', phanNhom: '845020' },
});
const boPhan2cCoKhi = xacDinhMayChuBoPhan({
  tenHang: 'Linh kiện dùng chung cho nhiều loại máy khác nhau',
  duKienBoSung: { nhieuLoaiMay: true, dungDien: false },
});
kiem('thứ tự CG2 (1 -> 2b phủ trọn 845020 -> 2c 8487): đúng nhóm, bất biến cứng và cấm Quy tắc 3',
  boPhan1g.buocChuGiai2 === 'LOAI_TRU_CHU_GIAI_1' && boPhan1g.nhom4 === '7318' && datBatBienCung(boPhan1g)
  && b6MayGiatTren10Kg.trangThai === 'CHOT' && b6MayGiatTren10Kg.ma8 === '84509010' && datBatBienCung(b6MayGiatTren10Kg)
  && boPhan2cCoKhi.buocChuGiai2 === '2c_BO_PHAN_CON_LAI' && boPhan2cCoKhi.nhom4 === '8487' && boPhan2cCoKhi.trangThai === 'DUNG_HOI' && datBatBienCung(boPhan2cCoKhi)
  && ![boPhan1g, b6MayGiatTren10Kg, boPhan2cCoKhi].some((x) => layRules(x).some((r) => r.startsWith('3'))));

xong();
