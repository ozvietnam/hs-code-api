import './test-isolate-data.mjs';
// Cổng máy khế ước S7 — tầng hội thoại (docs/hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md, ADR-0018).
//  - Chặng 1 (luôn chạy, 0 LLM): luật sắt nội dung của các tệp S7; bộ ca mẫu khớp kho luật thật (mã có trong biểu thuế, câu luật
//    khớp nguyên văn, vết qua kiemVet thật); BỘ KIỂM BẤT BIẾN `kiemLoiRa` chấm từng ca mẫu (0 vi phạm) và chấm từng ca phản chứng
//    (phải bắt đúng mã vi phạm đã khai). Bộ kiểm bất biến là bản viết bằng mã của luật dừng, hỏi, chốt trong khế ước.
//  - Chặng 2 (tự bật khi có lib/tri-thuc/hoi-thoai.js): gọi quyetLoiRa thật trên từng sổ ca mẫu, so lối ra với kỳ vọng và cho
//    chính đầu ra đó qua kiemLoiRa.
// Chỉ đọc, không mạng, không ghi vào data/ thật.
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s7-tang-hoi-thoai');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { STATUS_MAP } = require('../lib/legal-basis.js');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const TEP_KHE_UOC = 'docs/hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md';
const TEP_MAU = 'docs/hop-dong/mau/s7-tang-hoi-thoai.json';
const TEP_PHIEU = 'docs/giao-viec/mui-s7-tang-hoi-thoai.md';
const TEP_ADR = 'docs/decisions/0018-tang-hoi-thoai-so-ca-dung-hoi-chot.md';
const TEP_THUOC_DO = 'docs/van-hanh/thuoc-do-hoi-thoai.md';
const TEP_MO_DUN = 'lib/tri-thuc/hoi-thoai.js';
const TEP_S7 = [TEP_KHE_UOC, TEP_MAU, TEP_PHIEU, TEP_ADR, TEP_THUOC_DO, 'scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs'];

// ── Từ vựng của khế ước (mục 3 và 4 của khế ước) ───────────────────────────────────────────────────────
const LOI_RA = ['CHOT', 'DUNG_HOI', 'CO_DIEU_KIEN', 'CHUYEN_GIA', 'THU_LAI'];
const STATUS_THEO_LOI_RA = { CHOT: 'RESOLVED_BY_TABLE', DUNG_HOI: 'NEED_FACTS', CO_DIEU_KIEN: 'NEED_FACTS', CHUYEN_GIA: 'NEEDS_EXPERT', THU_LAI: 'NEEDS_EXPERT' };
const LY_DO_CO_DIEU_KIEN = ['HET_LUOT_HOI', 'NGUOI_TRA_LOI_KHONG_RO', 'KHONG_CON_CAU_HOI', 'TIEN_LE_LECH_MA'];
const LY_DO_CHUYEN_GIA = ['MAU_THUAN_DU_KIEN', 'HANG_PHUC_HOP_TACH_DONG', 'CHUA_PHU_TU_DIEN', 'CHUA_DU_CAN_CU', 'KHONG_UNG_VIEN'];
const TRANG_THAI_BO_DI_BAC_PHAI_CHUYEN = { TACH_DONG: 'HANG_PHUC_HOP_TACH_DONG', CHUA_PHU_TU_DIEN: 'CHUA_PHU_TU_DIEN', CHUA_DU_CAN_CU: 'CHUA_DU_CAN_CU' };
const VAI_TRO = ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'];
const HINH_THUC = ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'];
const NGUOI_TRA_LOI = ['LLM_CUA_KHACH', 'LLM_NHA', 'NGUOI', 'KHACH_GIA_LAP'];
const KENH = ['CONG_MCP', 'TRO_LY', 'ZALO', 'ERP'];
const LOAI_BANG_CHUNG = ['LOI_KHACH', 'TAI_LIEU', 'MAY_SUY', 'LUA_CHON', 'TIEN_TRI'];
const HIEN_THI = {
  CHOT: 'Mã đã chốt (chờ người khai xác nhận)',
  BAC_6: 'Dự kiến mã 8 số — chưa chốt',
  DU_KIEN: 'Dự kiến — chưa chốt',
  CHUYEN_GIA: ['Chưa xác định được mã — cần chuyên viên / thử lại', 'Tách dòng khai riêng — chờ người khai kiểm tra'],
};

const chuanHoa = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const cungNhanh = (a, b) => String(a).startsWith(String(b)) || String(b).startsWith(String(a));

/** Bằng chứng của một dữ kiện có đứng được không (mục 5 của khế ước). */
function kiemBangChungMau(soCa, duKien) {
  const bc = duKien.bangChung || {};
  const cacLuot = Array.isArray(soCa.vanBanKhach) ? soCa.vanBanKhach : [];
  const chuCua = (vai) => cacLuot.filter((l) => (vai ? l.vai === vai : true) && (bc.luot == null || l.luot === bc.luot)).map((l) => chuanHoa(l.chu)).join('\n');
  const trich = chuanHoa(bc.trich);
  if (bc.loai === 'LOI_KHACH') return trich.length >= 2 && chuCua('KHACH').includes(trich);
  if (bc.loai === 'TAI_LIEU') return trich.length >= 2 && chuCua('TAI_LIEU').includes(trich);
  if (bc.loai === 'MAY_SUY') return Boolean(bc.quyTac) && trich.length >= 2 && chuCua(null).includes(trich);
  if (bc.loai === 'LUA_CHON') return soCa.nguoiTraLoi === 'NGUOI' && Boolean(bc.khoaCau) && Boolean(bc.value);
  if (bc.loai === 'TIEN_TRI') return soCa.nguoiTraLoi === 'KHACH_GIA_LAP';
  return false;
}

/** Bậc cao nhất mà vết của sổ ca đã đạt qua kiemVet thật; vết rỗng hoặc không đạt thì 0. */
function bacCuaVet(soCa) {
  const vet = Array.isArray(soCa.vet) ? soCa.vet : [];
  if (!vet.length) return { bac: 0, dat: false, nutCuoi: null };
  const kv = kiemVet({ vet });
  return { bac: kv.dat === true ? Math.max(...vet.map((b) => Number(b.bac) || 0)) : 0, dat: kv.dat === true, nutCuoi: vet[vet.length - 1].chon };
}

/**
 * BỘ KIỂM BẤT BIẾN của khế ước S7. Nhận một ca { dauVao: { soCa }, kyVong: { loiRa, status, trangThaiPhapLy, bacDaChungMinh,
 * hienThiBatBuoc } }, trả mảng mã vi phạm (rỗng = hợp lệ). Thuần, 0 LLM.
 */
function kiemLoiRa(ca) {
  const loi = [];
  const them = (ma) => { if (!loi.includes(ma)) loi.push(ma); };
  const soCa = (ca.dauVao || {}).soCa || {};
  const kv = ca.kyVong || {};
  const lr = kv.loiRa || {};
  const lh = soCa.luotHoi || {};
  const tranLuot = Number(lh.tranLuot) || 0;
  const uv = soCa.ungVien || {};
  const conSong = Array.isArray(uv.conSong) ? uv.conSong.map(String) : [];
  const duKien = Array.isArray(soCa.duKien) ? soCa.duKien : [];

  if (!KENH.includes(soCa.kenh) || !NGUOI_TRA_LOI.includes(soCa.nguoiTraLoi)) them('SO_CA_THIEU_KENH_HOAC_NGUOI_TRA_LOI');

  // (A) Bằng chứng của dữ kiện.
  const hopLeThat = new Map(); // khoá -> tập giá trị có bằng chứng đứng được
  for (const d of duKien) {
    if (!LOAI_BANG_CHUNG.includes((d.bangChung || {}).loai)) them('BANG_CHUNG_LOAI_LA');
    if (d.giaTri === 'KHONG_RO') continue;
    const dung = kiemBangChungMau(soCa, d);
    if (d.hopLe === true && !dung) them('BANG_CHUNG_KHONG_CO_TRONG_LOI_KHACH');
    if (d.hopLe !== true) { them('DU_KIEN_KHONG_HOP_LE_CON_GIA_TRI'); continue; }
    if (dung) { if (!hopLeThat.has(d.khoa)) hopLeThat.set(d.khoa, new Set()); hopLeThat.get(d.khoa).add(String(d.giaTri)); }
  }
  const mauThuan = [...hopLeThat.entries()].filter(([, gt]) => gt.size > 1).map(([k]) => k);

  // (B) Ứng viên bị loại phải có câu luật; loại nhờ dữ kiện thì dữ kiện phải đứng được.
  for (const b of (Array.isArray(uv.biLoai) ? uv.biLoai : [])) {
    if (!Array.isArray(b.canCuCau) || !b.canCuCau.length) them('LOAI_KHONG_CAN_CU');
    for (const k of (b.duKien || [])) if (!hopLeThat.has(k)) them('LOAI_BANG_DU_KIEN_KHONG_HOP_LE');
    if ((b.duKien || []).some((k) => mauThuan.includes(k))) them('LOAI_BANG_DU_KIEN_MAU_THUAN');
  }

  // (C) Lối ra hợp lệ và không đè lên trạng thái của bộ đi bậc.
  if (!LOI_RA.includes(lr.loai)) { them('LOI_RA_LA'); return loi; }
  const phaiChuyen = TRANG_THAI_BO_DI_BAC_PHAI_CHUYEN[soCa.trangThaiBoDiBac];
  if (phaiChuyen && lr.loai !== 'CHUYEN_GIA') them('DE_TRANG_THAI_BO_DI_BAC');

  const vet = bacCuaVet(soCa);

  if (lr.loai === 'CHOT') {
    if (Number(uv.bac) !== 8 || conSong.length !== 1) them('CHOT_CON_NHIEU_UNG_VIEN');
    else if (String(lr.maChot) !== conSong[0]) them('CHOT_SAI_MA');
    if (mauThuan.length) them('CHOT_KHI_MAU_THUAN');
    if (!vet.dat || vet.bac !== 8 || vet.nutCuoi !== `bieu:${lr.maChot}`) them('CHOT_VET_KHONG_DAT');
  }

  if (lr.loai === 'DUNG_HOI') {
    const cau = Array.isArray(lr.cauHoi) ? lr.cauHoi : [];
    if (Number(lh.daHoi) >= tranLuot) them('HOI_QUA_TRAN_LUOT');
    if (cau.length < 1 || cau.length > 3) them('QUA_TRAN_CAU_MOI_LUOT');
    for (const c of cau) {
      if (c.loaiCau !== 'DU_KIEN') them('CAU_THAM_CHIEU');
      if (!Array.isArray(c.canCuCau) || !c.canCuCau.length) them('CAU_KHONG_CAN_CU');
      if (!VAI_TRO.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC.includes(c.hinhThucThuThap)) them('THIEU_VAI_TRO');
      if (hopLeThat.has(c.khoa) && !(c.xacNhanMauThuan === true && mauThuan.includes(c.khoa))) them('HOI_LAI_DIEU_DA_CO');
      if ((lh.cauKhongRo || []).includes(c.khoa)) them('HOI_LAI_CAU_DA_KHONG_RO');
      const pb = Array.isArray(c.ungVienPhanBiet) ? c.ungVienPhanBiet.map(String) : [];
      if (pb.length < 2 || !pb.every((m) => conSong.some((s) => cungNhanh(m, s)))) them('CAU_NGOAI_UNG_VIEN');
      const lc = Array.isArray(c.luaChon) ? c.luaChon : [];
      const phuDinh = lc.filter((o) => o && o.phuDinhNhanh === true);
      if (phuDinh.length > 1 || (phuDinh.length === 1 && (lc[lc.length - 1] !== phuDinh[0] || (Array.isArray(phuDinh[0].giu) ? phuDinh[0].giu.length : 0) !== 0))) {
        them('CAU_KHONG_TACH_UNG_VIEN');
      }
      const thuong = lc.filter((o) => !(o && o.phuDinhNhanh === true));
      const giu = thuong.map((o) => (Array.isArray(o.giu) ? o.giu.map(String).sort() : []));
      if (thuong.length < 2 || giu.some((g) => !g.length || !g.every((m) => pb.includes(m)))) them('LUA_CHON_NGOAI_UNG_VIEN');
      if (!pb.every((m) => giu.some((g) => g.includes(m)))) them('LUA_CHON_LAM_LOT_UNG_VIEN');
      if (new Set(giu.map((g) => g.join('|'))).size < 2) them('CAU_KHONG_TACH_UNG_VIEN');
    }
    if (mauThuan.length && !cau.some((c) => c.xacNhanMauThuan === true && mauThuan.includes(c.khoa))) them('MAU_THUAN_KHONG_HOI_XAC_NHAN');
  }

  if (lr.loai === 'CO_DIEU_KIEN') {
    if (mauThuan.length) them('CO_DIEU_KIEN_CHE_MAU_THUAN');
    if (!LY_DO_CO_DIEU_KIEN.includes(lr.lyDo)) them('LY_DO_LA');
    if (lr.lyDo === 'HET_LUOT_HOI' && Number(lh.daHoi) < tranLuot) them('CO_DIEU_KIEN_KHI_CON_LUOT');
    if (conSong.length < 2) them('CO_DIEU_KIEN_KHI_CHI_MOT_UNG_VIEN');
    const nhanh = Array.isArray(lr.dapAnDieuKien) ? lr.dapAnDieuKien : [];
    if (!conSong.every((s) => nhanh.some((n) => cungNhanh(String(n.ma), s)))) them('DIEU_KIEN_LAM_LOT_UNG_VIEN');
    for (const n of nhanh) {
      if (!conSong.some((s) => cungNhanh(String(n.ma), s))) them('NHANH_NGOAI_UNG_VIEN');
      if (!Array.isArray(n.neu) || !n.neu.length || n.neu.some((x) => !x.khoa || !x.giaTri)) them('NHANH_THIEU_DIEU_KIEN');
      if (!Array.isArray(n.canCuCau) || !n.canCuCau.length) them('NHANH_KHONG_CAN_CU');
    }
    for (const c of (lr.cauChuyenVai || [])) if (!VAI_TRO.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC.includes(c.hinhThucThuThap)) them('THIEU_VAI_TRO');
    // CEO 13/12/2026: khách không rõ thì gợi ý "Hỏi chuyên gia OZ"; câu còn thiếu chuyển cho chuyên viên; không chọn sẵn nhánh nào.
    const gy = lr.goiYTiepTheo || {};
    if (gy.hanhDong !== 'HOI_CHUYEN_GIA_OZ' || gy.chuHienThi !== 'Hỏi chuyên gia OZ' || (lr.cauChuyenVai || []).some((c) => c.vaiTroNguoiTraLoi !== 'CHUYEN_VIEN_XNK')) them('THIEU_GOI_Y_CHUYEN_GIA');
    if (nhanh.some((n) => n.macDinh === true || n.chonSan === true)) them('NHANH_CHON_SAN');
  }

  if (lr.loai === 'CHUYEN_GIA') {
    if (!LY_DO_CHUYEN_GIA.includes(lr.lyDo)) them('LY_DO_LA');
    if (lr.lyDo === 'MAU_THUAN_DU_KIEN' && !mauThuan.length) them('LY_DO_KHONG_KHOP');
    if (phaiChuyen && lr.lyDo !== phaiChuyen) them('LY_DO_KHONG_KHOP');
    if (lr.maChot) them('CHUYEN_GIA_CO_MA_CHOT');
  }

  // (D) Ánh xạ sang hợp đồng kết quả và nhãn hiển thị (không định nghĩa lại: dùng STATUS_MAP và nhãn của S5).
  if (kv.status !== STATUS_THEO_LOI_RA[lr.loai]) them('ANH_XA_STATUS_SAI');
  if (STATUS_MAP[kv.status] !== kv.trangThaiPhapLy) them('ANH_XA_PHAP_LY_SAI');
  const bac = kv.bacDaChungMinh;
  if (![null, 2, 4, 6, 8].includes(bac)) them('BAC_LA');
  if ((Number(bac) || 0) > 2 && (Number(bac) || 0) > vet.bac) them('BAC_VUOT_VET');
  if (lr.loai === 'CHOT' && bac !== 8) them('BAC_VUOT_VET');
  const hienThiDung = lr.loai === 'CHOT' ? kv.hienThiBatBuoc === HIEN_THI.CHOT
    : lr.loai === 'CHUYEN_GIA' || lr.loai === 'THU_LAI' ? HIEN_THI.CHUYEN_GIA.includes(kv.hienThiBatBuoc)
      : kv.hienThiBatBuoc === (bac === 6 ? HIEN_THI.BAC_6 : HIEN_THI.DU_KIEN);
  if (!hienThiDung) them('HIEN_THI_SAI');
  return loi;
}

// ── Chặng 1A: luật sắt nội dung ────────────────────────────────────────────────────────────────────────
const bangCoRaw = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([...(bangCoRaw.co || []).map((c) => c.ten), ...Object.keys(bangCoRaw.tenNgoaiMa?.ten || {})]);
kiem('tapCoHopLe đọc đúng danh sách cờ thật (chứa HS_ACCESS_LOG)', tapCoHopLe.has('HS_ACCESS_LOG'));
for (const tep of TEP_S7) {
  kiem(`tệp ${tep} tồn tại`, co(tep));
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  kiem(`tệp ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...new Set([...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)].map((m) => m[0]).filter((c) => !tapCoHopLe.has(c)))];
  kiem(`tệp ${tep} không chứa cờ viết hoa lạ chưa khai báo`, coLa.length === 0, JSON.stringify(coLa));
}

const kheUoc = co(TEP_KHE_UOC) ? doc(TEP_KHE_UOC) : '';
const phieu = co(TEP_PHIEU) ? doc(TEP_PHIEU) : '';
const adr = co(TEP_ADR) ? doc(TEP_ADR) : '';
const thuocDo = co(TEP_THUOC_DO) ? doc(TEP_THUOC_DO) : '';
kiem('khế ước nêu mô-đun lib/tri-thuc/hoi-thoai.js và bốn hàm moSoCa, nhanTraLoi, quyetLoiRa, kiemBangChung',
  [TEP_MO_DUN, 'moSoCa', 'nhanTraLoi', 'quyetLoiRa', 'kiemBangChung'].every((t) => kheUoc.includes(t)));
kiem('khế ước nêu đủ năm lối ra và cờ dự kiến chữ thường hs_tang_hoi_thoai', LOI_RA.every((t) => kheUoc.includes(t)) && kheUoc.includes('hs_tang_hoi_thoai'));
kiem('khế ước nêu đủ bốn vai người trả lời và năm loại bằng chứng', NGUOI_TRA_LOI.every((t) => kheUoc.includes(t)) && LOAI_BANG_CHUNG.every((t) => kheUoc.includes(t)));
kiem('khế ước liệt kê tài sản bắt buộc tái sử dụng',
  ['lib/tri-thuc/bo-di-bac', 'anhXaHopDongKetQua', 'lib/hop-dong-cau-hoi.js', 'lib/facts-khach.js', 'lib/tri-thuc/phan-vai-cau-hoi.js', 'lib/tri-thuc/kiem-vet.js', 'lib/legal-basis.js', 'kiemHopLeBangChung'].every((t) => kheUoc.includes(t)));
kiem('khế ước nêu mọi mã vi phạm mà cổng dùng trong ca phản chứng', (docJson(TEP_MAU).phanChung || []).every((p) => kheUoc.includes(p.viPham)), JSON.stringify((docJson(TEP_MAU).phanChung || []).filter((p) => !kheUoc.includes(p.viPham)).map((p) => p.viPham)));
kiem('phiếu giao việc đủ Phiếu việc 6 dòng ADR-0036, Khuôn lệnh 6 mục OZV-810, tên mô-đun và nhắc danh-sach-test.txt',
  ['ADR-0036', 'OZV-810', TEP_MO_DUN, 'scripts/danh-sach-test.txt', 'scripts/do-hoi-thoai.mjs'].every((t) => phieu.includes(t)));
kiem('ADR-0018 trỏ tới khế ước, thước đo và ghi năm điểm CEO đã quyết ngày 13/12/2026', [TEP_KHE_UOC, TEP_THUOC_DO, 'CEO đã quyết', 'Hỏi chuyên gia OZ'].every((t) => adr.includes(t)));
kiem('đặc tả thước đo nêu ba người trả lời giả lập và các số phải bằng 0',
  ['IM_LANG', 'TIEN_TRI', 'MO_HINH', 'chotSai', 'treo', 'cauThamChieu', 'duKienKhongBangChung', 'scripts/do-hoi-thoai.mjs', 'MiniMax', 'Gemini Flash', '5060 Ti'].every((t) => thuocDo.includes(t)));

// ── Chặng 1B: bộ ca mẫu khớp kho luật thật ─────────────────────────────────────────────────────────────
const tepMau = docJson(TEP_MAU);
const mau = Array.isArray(tepMau.mau) ? tepMau.mau : [];
const phanChung = Array.isArray(tepMau.phanChung) ? tepMau.phanChung : [];
kiem('tệp mẫu có ít nhất 6 ca, mã ca không trùng, đủ s7-01 đến s7-09',
  mau.length >= 6 && new Set(mau.map((m) => m.id)).size === mau.length && ['s7-01', 's7-02', 's7-03', 's7-04', 's7-05', 's7-06', 's7-07', 's7-08', 's7-09'].every((id) => mau.some((m) => m.id === id)));
kiem('bộ mẫu phủ đủ bốn lối ra nghiệp vụ', ['CHOT', 'DUNG_HOI', 'CO_DIEU_KIEN', 'CHUYEN_GIA'].every((l) => mau.some((m) => m.kyVong.loiRa.loai === l)));
kiem('trần lượt hỏi và trần câu mỗi lượt của tệp mẫu khớp khế ước (4 lượt theo CEO 13/12/2026, 3 câu)', tepMau.tranLuotHoi === 4 && tepMau.tranCauMoiLuot === 3 && kheUoc.includes('mặc định `4`') && mau.every((m) => m.dauVao.soCa.luotHoi.tranLuot === 4));

const taxData = docJson('data/tax.json');
const gomTheoKhoa = (o, dung, ra = []) => { if (Array.isArray(o)) o.forEach((x) => gomTheoKhoa(x, dung, ra)); else if (o && typeof o === 'object') { if (dung(o)) ra.push(o); Object.values(o).forEach((x) => gomTheoKhoa(x, dung, ra)); } return ra; };
for (const m of mau) {
  const cauLuat = gomTheoKhoa(m, (o) => typeof o.idCau === 'string' && 'nguyenVan' in o);
  kiem(`mẫu ${m.id}: ${cauLuat.length} câu luật đều khớp nguyên văn data/luat-goc`, cauLuat.every((c) => chu(c.idCau) === c.nguyenVan), JSON.stringify(cauLuat.filter((c) => chu(c.idCau) !== c.nguyenVan).map((c) => c.idCau)));
  const soCa = m.dauVao.soCa;
  const lr = m.kyVong.loiRa;
  const ma = new Set([...(soCa.ungVien.conSong || []), ...(soCa.ungVien.biLoai || []).map((b) => b.ma), ...(lr.maChot ? [lr.maChot] : []),
    ...(lr.cauHoi || []).flatMap((c) => [...(c.ungVienPhanBiet || []), ...(c.luaChon || []).flatMap((o) => o.giu || [])]), ...(lr.dapAnDieuKien || []).map((n) => n.ma)].map(String));
  kiem(`mẫu ${m.id}: mọi mã (${ma.size}) có nút trong biểu thuế; mã 8 số có trong data/tax.json`, [...ma].every((x) => chu(`bieu:${x}`) != null && (x.length !== 8 || Boolean(taxData[x]))), JSON.stringify([...ma].filter((x) => chu(`bieu:${x}`) == null || (x.length === 8 && !taxData[x]))));
  if ((soCa.vet || []).length) {
    const kq = kiemVet({ vet: soCa.vet });
    kiem(`mẫu ${m.id}: vết ${soCa.vet.length} bước qua kiemVet thật (dat=true, sai=0)`, kq.dat === true && kq.sai === 0, JSON.stringify(kq.goiY || {}).slice(0, 200));
  }
  kiem(`mẫu ${m.id}: lời khách chỉ thêm, số lượt tăng dần từ 1`, soCa.vanBanKhach.every((l, i) => l.luot === i + 1 && ['KHACH', 'TAI_LIEU'].includes(l.vai) && String(l.chu).trim().length > 0));
  kiem(`mẫu ${m.id}: STATUS_MAP khớp kyVong.trangThaiPhapLy`, STATUS_MAP[m.kyVong.status] === m.kyVong.trangThaiPhapLy);
  const viPham = kiemLoiRa(m);
  kiem(`mẫu ${m.id}: lối ra ${lr.loai} qua bộ kiểm bất biến (0 vi phạm)`, viPham.length === 0, viPham.join(', '));
}

// ── Chặng 1C: phản chứng — cố ý làm sai từng ca, bộ kiểm phải bắt đúng mã vi phạm ──────────────────────
const sao = (o) => JSON.parse(JSON.stringify(o));
const SUA = {
  'pc-01': (c) => { c.dauVao.soCa.ungVien.conSong.push('85395290'); },
  'pc-02': (c) => { c.dauVao.soCa.duKien[0].hopLe = false; },
  'pc-03': (c) => { c.kyVong.loiRa.cauHoi[0].loaiCau = 'THAM_CHIEU'; },
  'pc-04': (c) => { c.kyVong.loiRa.dapAnDieuKien = c.kyVong.loiRa.dapAnDieuKien.filter((n) => n.ma !== '7212'); },
  'pc-05': (c) => { c.dauVao.soCa.luotHoi.daHoi = c.dauVao.soCa.luotHoi.tranLuot; },
  'pc-06': (c) => { c.dauVao.soCa.duKien[0].hopLe = true; c.dauVao.soCa.duKien[0].giaTri = 'REN_XOAY'; },
  'pc-07': (c) => { for (const o of c.kyVong.loiRa.cauHoi[0].luaChon) o.giu = ['85395210', '85395290']; },
  'pc-08': (c) => { const q = sao(c.kyVong.loiRa.cauHoi[0]); q.khoa = 'congSuat'; c.kyVong.loiRa.cauHoi.push(q); },
  'pc-09': (c) => { c.kyVong.status = 'REVIEW'; c.kyVong.trangThaiPhapLy = STATUS_MAP.REVIEW; },
  'pc-10': (c) => { c.kyVong.loiRa = { loai: 'CO_DIEU_KIEN', lyDo: 'NGUOI_TRA_LOI_KHONG_RO', dapAnDieuKien: [{ neu: [{ khoa: 'truc:CHIEU_RONG', giaTri: 'TU_600_MM' }], ma: '7210', canCuCau: [{ idCau: 'bieu:7210' }] }, { neu: [{ khoa: 'truc:CHIEU_RONG', giaTri: 'DUOI_600_MM' }], ma: '7212', canCuCau: [{ idCau: 'bieu:7212' }] }] }; c.kyVong.status = 'NEED_FACTS'; c.kyVong.trangThaiPhapLy = STATUS_MAP.NEED_FACTS; c.kyVong.hienThiBatBuoc = HIEN_THI.DU_KIEN; },
  'pc-11': (c) => { const q = c.kyVong.loiRa.cauHoi[0]; c.kyVong.loiRa.cauHoi = [q, sao(q), sao(q), sao(q)]; },
  'pc-12': (c) => { c.kyVong.bacDaChungMinh = 4; },
  'pc-13': (c) => { delete c.kyVong.loiRa.goiYTiepTheo; },
  'pc-14': (c) => { c.kyVong.loiRa.dapAnDieuKien[0].macDinh = true; },
};
kiem('có ít nhất 10 ca phản chứng, mã không trùng, ca nào cũng có hàm sửa trong cổng', phanChung.length >= 10 && new Set(phanChung.map((p) => p.id)).size === phanChung.length && phanChung.every((p) => typeof SUA[p.id] === 'function'), JSON.stringify(phanChung.filter((p) => typeof SUA[p.id] !== 'function').map((p) => p.id)));
for (const p of phanChung) {
  const goc = mau.find((m) => m.id === p.tuCa);
  if (!goc || typeof SUA[p.id] !== 'function') { kiem(`phản chứng ${p.id}: có ca gốc ${p.tuCa} và hàm sửa`, false); continue; }
  const banSai = sao(goc);
  SUA[p.id](banSai);
  const viPham = kiemLoiRa(banSai);
  kiem(`phản chứng ${p.id} (${p.sua}): bộ kiểm bắt được ${p.viPham}`, viPham.includes(p.viPham), `bắt được: ${viPham.join(', ') || '(không gì)'}`);
}
kiem('các ca gốc không bị hàm sửa làm bẩn (chấm lại vẫn 0 vi phạm)', mau.every((m) => kiemLoiRa(m).length === 0));

// ── Chặng 2: tự bật khi mô-đun thật có mặt ─────────────────────────────────────────────────────────────
if (co(TEP_MO_DUN)) {
  const M = require(`../${TEP_MO_DUN}`);
  kiem('mô-đun xuất đủ moSoCa, nhanTraLoi, quyetLoiRa, kiemBangChung', ['moSoCa', 'nhanTraLoi', 'quyetLoiRa', 'kiemBangChung'].every((t) => typeof M[t] === 'function'));
  for (const m of mau) {
    const vao = sao(m.dauVao.soCa);
    const truoc = JSON.stringify(vao);
    const lr = M.quyetLoiRa(vao);
    const kvM = m.kyVong.loiRa;
    kiem(`chặng 2 — ${m.id}: quyetLoiRa không sửa sổ ca đầu vào`, JSON.stringify(vao) === truoc);
    kiem(`chặng 2 — ${m.id}: lối ra ${lr && lr.loai} khớp kỳ vọng ${kvM.loai}`, Boolean(lr) && lr.loai === kvM.loai);
    if (!lr || lr.loai !== kvM.loai) continue;
    if (kvM.loai === 'CHOT') kiem(`chặng 2 — ${m.id}: mã chốt ${lr.maChot}`, String(lr.maChot) === String(kvM.maChot));
    if (kvM.loai === 'DUNG_HOI') kiem(`chặng 2 — ${m.id}: hỏi đúng các khoá ${kvM.cauHoi.map((c) => c.khoa).join(', ')}`, JSON.stringify((lr.cauHoi || []).map((c) => c.khoa).sort()) === JSON.stringify(kvM.cauHoi.map((c) => c.khoa).sort()));
    if (kvM.loai === 'CO_DIEU_KIEN') kiem(`chặng 2 — ${m.id}: bảng rẽ nhánh phủ đúng các mã`, JSON.stringify((lr.dapAnDieuKien || []).map((n) => String(n.ma)).sort()) === JSON.stringify(kvM.dapAnDieuKien.map((n) => String(n.ma)).sort()));
    if (kvM.loai === 'CO_DIEU_KIEN') kiem(`chặng 2 — ${m.id}: có gợi ý hỏi chuyên gia OZ, câu còn thiếu chuyển cho chuyên viên`, (lr.goiYTiepTheo || {}).hanhDong === 'HOI_CHUYEN_GIA_OZ' && (lr.cauChuyenVai || []).every((c) => c.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK'));
    if (kvM.loai === 'CHUYEN_GIA') kiem(`chặng 2 — ${m.id}: lý do ${lr.lyDo}`, lr.lyDo === kvM.lyDo);
    const viPham = kiemLoiRa({ dauVao: m.dauVao, kyVong: { ...m.kyVong, loiRa: lr } });
    kiem(`chặng 2 — ${m.id}: đầu ra thật qua bộ kiểm bất biến`, viPham.length === 0, viPham.join(', '));
  }
  const s703 = mau.find((m) => m.id === 's7-03').dauVao.soCa;
  const kq = M.kiemBangChung(s703, { khoa: s703.duKien[0].khoa, giaTri: s703.duKien[0].giaTriGui, bangChung: s703.duKien[0].bangChung });
  kiem('chặng 2 — s7-03: kiemBangChung đổi dữ kiện không có trong lời khách thành KHONG_RO', Boolean(kq) && kq.hopLe === false && kq.giaTri === 'KHONG_RO' && kq.biDoiKhongRo === true);
} else {
  console.log(`[kiem-hop-dong-s7] chặng 2 CHUA_CHAY: chưa có ${TEP_MO_DUN} (bật tự động khi PR thi công thêm mô-đun)`);
}

xong();
