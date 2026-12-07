#!/usr/bin/env node
// Cổng kiểm đơn vị thực thi Mũi S6 (lib/tri-thuc/goi-bao-ve-to-khai.js):
// Kiểm vệ sinh nguồn (0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 LLM), khóa cờ chữ thường,
// và toàn bộ ca biên / ca âm ngoài 7 ca mẫu khế ước.
import { createRequire } from 'node:module';
import { boKiem, co, doc, docJson } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-thuc-thi-s6-bao-ve-ecus-ktstq');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_VIET_HOA = /\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g;
const RE_NGHI_LLM = /\b(?:llm-tier|lib\/llm(?:\.m?js)?|engine-loop|callLlm|fetch\s*\(|openai|anthropic|gemini)\b/i;

const TEP_MODULE = 'lib/tri-thuc/goi-bao-ve-to-khai.js';
const TEP_CONG_NAY = 'scripts/kiem-thuc-thi-s6-bao-ve-ecus-ktstq.mjs';

const bangCoRaw = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([
  ...(bangCoRaw.co || []).map((c) => c.ten),
  ...Object.keys(bangCoRaw.tenNgoaiMa?.ten || {}),
]);

// ── 1. Vệ sinh mã nguồn: 0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 LLM/mạng ─────────────────────────────────
for (const tep of [TEP_MODULE, TEP_CONG_NAY]) {
  kiem(`tệp ${tep} tồn tại`, co(tep));
  const noiDung = doc(tep);
  kiem(`tệp ${tep} chứa 0 ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coTim = [...noiDung.matchAll(RE_CO_VIET_HOA)].map((m) => m[0]);
  const coLa = [...new Set(coTim.filter((c) => !tapCoHopLe.has(c)))];
  kiem(`tệp ${tep} chứa 0 cờ viết hoa lạ`, coLa.length === 0, JSON.stringify(coLa));
}
const maModule = doc(TEP_MODULE);
kiem('module S6 thuần tất định: 0 gọi LLM, 0 mạng, không dùng toUpperCase cho cờ',
  !RE_NGHI_LLM.test(maModule) && !maModule.includes('toUpperCase('));

const {
  CO_TRIEN_KHAI,
  ECUS_MAX_LENGTH,
  TRANG_THAI_BAO_VE,
  dangBatGoiBaoVeEcus,
  kiemDieuKienTrenEcus,
  dungGoiBaoVeToKhai,
} = require(`../${TEP_MODULE}`);

// ── 2. Cờ triển khai chữ thường mặc định tắt & từ chối khóa viết hoa ─────────────────────────────────────
const khoaVietHoa = CO_TRIEN_KHAI.toUpperCase();
kiem('CO_TRIEN_KHAI đúng tên chữ thường hs_goi_bao_ve_ecus', CO_TRIEN_KHAI === 'hs_goi_bao_ve_ecus');
kiem('dangBatGoiBaoVeEcus mặc định tắt khi env rỗng hoặc không truyền',
  dangBatGoiBaoVeEcus({}) === false && dangBatGoiBaoVeEcus(undefined) === false);
kiem('dangBatGoiBaoVeEcus từ chối khóa viết hoa và các giá trị tắt',
  dangBatGoiBaoVeEcus({ [khoaVietHoa]: '1' }) === false
  && dangBatGoiBaoVeEcus({ [khoaVietHoa]: 'true' }) === false
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: '0' }) === false
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: 'false' }) === false
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: 'off' }) === false
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: '' }) === false);
kiem('dangBatGoiBaoVeEcus chỉ bật khi đúng khóa chữ thường mang giá trị bật',
  dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: '1' }) === true
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: 'true' }) === true
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: 'on' }) === true
  && dangBatGoiBaoVeEcus({ [CO_TRIEN_KHAI]: true }) === true);

// Nạp bộ mẫu chuẩn làm gốc để tạo các biến thể biên / ca âm sạch dữ liệu
const boMau = docJson('docs/hop-dong/mau/s6-bao-ve-ecus-ktstq.json').mau;
const layMau = (id) => structuredClone(boMau.find((m) => m.id === id).dauVao);

// ── 3. Tự gọi buildEcus khi không truyền moTa200KyTu ─────────────────────────────────────────────────────
const s601KhongMoTa = layMau('s6-01');
delete s601KhongMoTa.moTa200KyTu;
const kq01TuDong = dungGoiBaoVeToKhai(s601KhongMoTa);
kiem('tự gọi buildEcus khi thiếu moTa200KyTu (s6-01): ra SAN_SANG_KHAI, khớp mô tả 151 ký tự',
  kq01TuDong.trangThaiBaoVe === TRANG_THAI_BAO_VE.SAN_SANG_KHAI
  && kq01TuDong.moTa200KyTu === layMau('s6-01').moTa200KyTu
  && kq01TuDong.doDaiMoTa === 151
  && kq01TuDong.coTrienKhai === CO_TRIEN_KHAI
  && kq01TuDong.khongDungLlm === true);

const s602KhongMoTa = layMau('s6-02');
delete s602KhongMoTa.moTa200KyTu;
const kq02TuDong = dungGoiBaoVeToKhai(s602KhongMoTa);
kiem('tự gọi buildEcus khi thiếu moTa200KyTu (s6-02): phát hiện rơi công suất 15 kW và 3 pha',
  kq02TuDong.trangThaiBaoVe === TRANG_THAI_BAO_VE.THIEU_CHU_TREN_ECUS
  && kq02TuDong.dieuKienBiRoi.includes('công suất 15 kW')
  && kq02TuDong.dieuKienBiRoi.includes('3 pha')
  && kq02TuDong.doDaiMoTa <= ECUS_MAX_LENGTH);

const s601KhongTinhTrang = layMau('s6-01');
delete s601KhongTinhTrang.moTa200KyTu;
delete s601KhongTinhTrang.attrs.tinhTrang;
const kq01KhongTinhTrang = dungGoiBaoVeToKhai(s601KhongTinhTrang);
kiem('attrs thiếu tinhTrang không rò ký tự phần trăm vào mô tả ECUS tự dựng',
  kq01KhongTinhTrang.trangThaiBaoVe === TRANG_THAI_BAO_VE.SAN_SANG_KHAI
  && !JSON.stringify(kq01KhongTinhTrang).includes(KY_TU_PHAN_TRAM));

const s601CoPhanTramVao = layMau('s6-01');
s601CoPhanTramVao.attrs.tinhTrang = `Mới 100${KY_TU_PHAN_TRAM}`;
s601CoPhanTramVao.moTa200KyTu = `${s601CoPhanTramVao.moTa200KyTu.replace('Mới chưa qua sử dụng', `Mới 100${KY_TU_PHAN_TRAM}`)}`;
const kq01Sach = dungGoiBaoVeToKhai(s601CoPhanTramVao);
kiem('đầu vào lỡ chứa ký tự phần trăm vẫn được làm sạch 0 ký tự phần trăm ở đầu ra',
  !JSON.stringify(kq01Sach).includes(KY_TU_PHAN_TRAM)
  && kq01Sach.moTa200KyTu.includes('phần trăm'));

// ── 4. Khóa 1 — Ca âm chứng cứ chốt mã, cờ cảnh báo, kiểm vết & câu trích giả ───────────────────────────
const bangStatusChan = [
  ['REVIEW', 'CHUA_CHOT_CAN_XAC_NHAN'],
  ['NEED_FACTS', 'THIEU_DU_KIEN'],
  ['NEEDS_EXPERT', 'CHUA_XAC_DINH_DUOC'],
  ['NO_CANDIDATES', 'CHUA_XAC_DINH_DUOC'],
];
for (const [st, phapLy] of bangStatusChan) {
  const ca = layMau('s6-01');
  ca.statusPhanLoai = st;
  const kq = dungGoiBaoVeToKhai(ca);
  kiem(`Khóa 1 chặn statusPhanLoai=${st} -> CHUA_DU_CHUNG_CU_CHOT (${phapLy})`,
    kq.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
    && kq.trangThaiPhapLy === phapLy
    && kq.lyDoChan.length > 0);
}

for (const tenCo of ['duKien', 'reviewNeeded', 'degraded']) {
  const ca = layMau('s6-01');
  ca[tenCo] = true;
  const kq = dungGoiBaoVeToKhai(ca);
  kiem(`Khóa 1 chặn cờ chưa chắc chắn ${tenCo}=true`,
    kq.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
    && kq.lyDoChan.some((l) => l.includes(tenCo)));
}

// Vết bỏ qua bậc trung gian (BO_QUA_BAC): s6-01 bỏ bước bieu:8413704
const caVetBoBac = layMau('s6-01');
caVetBoBac.vet = caVetBoBac.vet.filter((b) => b.chon !== 'bieu:8413704');
const kqVetBoBac = dungGoiBaoVeToKhai(caVetBoBac);
kiem('Khóa 1 chặn vết bỏ qua bậc trung gian (kiemVet phát hiện BO_QUA_BAC)',
  kqVetBoBac.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
  && kqVetBoBac.lyDoChan.some((l) => l.includes('BO_QUA_BAC')));

// Vết có câu trích bị sửa sai chữ
const caVetSuaChu = layMau('s6-01');
caVetSuaChu.vet[3].trich[0].cau = '- - - Với đường kính cửa hút không quá 999 mm, hoạt động bằng điện';
const kqVetSuaChu = dungGoiBaoVeToKhai(caVetSuaChu);
kiem('Khóa 1 chặn vết có câu trích không nguyên văn',
  kqVetSuaChu.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
  && kqVetSuaChu.lyDoChan.some((l) => l.includes('KHONG_NGUYEN_VAN')));

// Vết kết thúc ở mã khác maHs
const caVetLechMa = layMau('s6-01');
caVetLechMa.maHs = '84137049';
const kqVetLechMa = dungGoiBaoVeToKhai(caVetLechMa);
kiem('Khóa 1 chặn vết kết thúc không khớp maHs',
  kqVetLechMa.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
  && kqVetLechMa.lyDoChan.some((l) => l.includes('không khớp mã HS')));

// chuoiIdCau giả / lệch nguyên văn dù kiemVetDat=true
const caCauGia = layMau('s6-01');
caCauGia.chuoiIdCau[0].nguyenVan = 'Câu luật tự bịa không có trong data/luat-goc';
const kqCauGia = dungGoiBaoVeToKhai(caCauGia);
kiem('Khóa 1 chặn chuoiIdCau giả không khớp chu(idCau)',
  kqCauGia.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
  && kqCauGia.hoSoKtstq.chuoiIdCau[0].khopNguyenVan === false
  && kqCauGia.lyDoChan.some((l) => l.includes('bieu:8413#1')));

// chuoiIdCau rỗng khi kiemVetDat=true
const caCauRong = layMau('s6-01');
caCauRong.chuoiIdCau = [];
const kqCauRong = dungGoiBaoVeToKhai(caCauRong);
kiem('Khóa 1 chặn chuoiIdCau rỗng theo ADR-0004',
  kqCauRong.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT);

// Mã HS không có trong tax.json và ngày lịch không tồn tại
const caMaLa = layMau('s6-01');
caMaLa.maHs = '99999999';
delete caMaLa.vet;
const kqMaLa = dungGoiBaoVeToKhai(caMaLa);
kiem('Khóa 1 chặn mã HS không tồn tại trong data/tax.json',
  kqMaLa.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT);

const caNgaySai = layMau('s6-01');
caNgaySai.ngayDangKyToKhai = '2026-02-31';
const kqNgaySai = dungGoiBaoVeToKhai(caNgaySai);
kiem('Khóa 1 chặn ngày đăng ký tờ khai không hợp lệ (2026-02-31)',
  kqNgaySai.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT);

// Thứ tự ưu tiên: vừa lỗi Khóa 1 vừa rơi điều kiện ECUS -> phải trả CHUA_DU_CHUNG_CU_CHOT và vẫn báo dieuKienBiRoi
const caHaiKhoa = layMau('s6-02');
caHaiKhoa.degraded = true;
const kqHaiKhoa = dungGoiBaoVeToKhai(caHaiKhoa);
kiem('ưu tiên Khóa 1 thắng Khóa 2 nhưng vẫn giữ danh sách dieuKienBiRoi để chuẩn bị',
  kqHaiKhoa.trangThaiBaoVe === TRANG_THAI_BAO_VE.CHUA_DU_CHUNG_CU_CHOT
  && kqHaiKhoa.dieuKienBiRoi.length === 2);

// ── 5. Khóa 2 — Chuẩn hóa Unicode NFC, số–đơn vị, ngưỡng số <= / < / >= / > và giới hạn 200 ký tự ────────
const kqDonVi = kiemDieuKienTrenEcus(
  'Động cơ điện xoay chiều công suất 15kW, 3pha, 380V; xuất xứ Trung Quốc; Mới chưa qua sử dụng',
  ['công suất 15 kW', '3 pha'],
);
kiem('Khóa 2 chuẩn hóa khoảng trắng số–đơn vị: 15kW == 15 kW và 3pha == 3 pha',
  kqDonVi.dat === true && kqDonVi.dieuKienBiRoi.length === 0);

const kqNfd = kiemDieuKienTrenEcus(
  'Máy bơm nước hoạt động bằng điện, đường kính cửa hút 100 mm'.normalize('NFD'),
  ['hoạt động bằng điện'.normalize('NFC'), 'đường kính cửa hút <= 200 mm'.normalize('NFC')],
);
kiem('Khóa 2 chuẩn hóa Unicode NFD khớp NFC', kqNfd.dat === true && kqNfd.dieuKienBiRoi.length === 0);

// Vượt ngưỡng số: 250 mm > 200 mm -> THIEU_CHU_TREN_ECUS
const caVuotNguong = layMau('s6-01');
caVuotNguong.moTa200KyTu = caVuotNguong.moTa200KyTu.replace('100 mm', '250 mm');
const kqVuotNguong = dungGoiBaoVeToKhai(caVuotNguong);
kiem('Khóa 2 chặn ngưỡng số thất bại: 250 mm không thỏa đường kính cửa hút <= 200 mm',
  kqVuotNguong.trangThaiBaoVe === TRANG_THAI_BAO_VE.THIEU_CHU_TREN_ECUS
  && kqVuotNguong.dieuKienBiRoi.length === 1
  && kqVuotNguong.dieuKienBiRoi[0] === 'đường kính cửa hút <= 200 mm');

// Biên đúng toán tử <=, <, >=, >, khác đơn vị và đảo chiều toán tử
kiem('Khóa 2 biên <= đạt tại 200 mm và < thất bại tại 200 mm nhưng đạt tại 199 mm',
  kiemDieuKienTrenEcus('Bơm nước đường kính cửa hút 200 mm', ['đường kính cửa hút <= 200 mm']).dat === true
  && kiemDieuKienTrenEcus('Bơm nước đường kính cửa hút 200 mm', ['đường kính cửa hút < 200 mm']).dat === false
  && kiemDieuKienTrenEcus('Bơm nước đường kính cửa hút 199 mm', ['đường kính cửa hút < 200 mm']).dat === true);

kiem('Khóa 2 biên >= và > với chuẩn số–đơn vị 15kW / 16kW',
  kiemDieuKienTrenEcus('Động cơ công suất 15kW', ['công suất >= 15 kW']).dat === true
  && kiemDieuKienTrenEcus('Động cơ công suất 15kW', ['công suất > 15 kW']).dat === false
  && kiemDieuKienTrenEcus('Động cơ công suất 16kW', ['công suất > 15 kW']).dat === true
  && kiemDieuKienTrenEcus('Động cơ công suất 11kW', ['công suất >= 15 kW']).dat === false);

kiem('Khóa 2 từ chối lệch đơn vị (100 cm khác mm) và từ chối ngược chiều (> 200 mm khác <= 200 mm)',
  kiemDieuKienTrenEcus('Bơm nước đường kính cửa hút 100 cm', ['đường kính cửa hút <= 200 mm']).dat === false
  && kiemDieuKienTrenEcus('Bơm nước đường kính cửa hút > 200 mm', ['đường kính cửa hút <= 200 mm']).dat === false);

kiem('Khóa 2 không khớp nhầm chuỗi số con (115 kW không khớp 15 kW)',
  kiemDieuKienTrenEcus('Động cơ công suất 115 kW', ['15 kW']).dat === false);

// Vượt 200 ký tự trên chuỗi truyền tay
const caDaiHon200 = layMau('s6-01');
caDaiHon200.moTa200KyTu = `${caDaiHon200.moTa200KyTu}; ghi chú bổ sung rất dài để cố tình vượt ngưỡng hai trăm ký tự của hệ thống khai báo hải quan điện tử`;
const kqDaiHon200 = dungGoiBaoVeToKhai(caDaiHon200);
kiem('Khóa 2 chặn moTa200KyTu vượt 200 ký tự bằng THIEU_CHU_TREN_ECUS',
  kqDaiHon200.doDaiMoTa > ECUS_MAX_LENGTH
  && kqDaiHon200.trangThaiBaoVe === TRANG_THAI_BAO_VE.THIEU_CHU_TREN_ECUS
  && kqDaiHon200.lyDoChan.some((l) => l.includes('200')));

// ── 6. Khóa 3 — Mốc thuế 2026-12-31 vs 2027-01-01, máy chủ tự động từ tax.json, 0 phần trăm & sha256 ────
const kq05Truoc = dungGoiBaoVeToKhai(layMau('s6-05'));
const kq05Sau = dungGoiBaoVeToKhai(layMau('s6-05-sau'));
kiem('Khóa 3 mốc 2026-12-31 (s6-05): đủ vatApDung=8, mfnApDung=0, DANG_AP_DUNG, canCuVat & canCuMfn',
  kq05Truoc.hoSoKtstq.thueTaiNgayKhai.vatApDung === '8'
  && kq05Truoc.hoSoKtstq.thueTaiNgayKhai.mfnApDung === '0'
  && kq05Truoc.hoSoKtstq.thueTaiNgayKhai.mfnTemporaryStatus === 'DANG_AP_DUNG'
  && String(kq05Truoc.hoSoKtstq.thueTaiNgayKhai.canCuVat || '').includes('174/2025/NĐ-CP')
  && String(kq05Truoc.hoSoKtstq.thueTaiNgayKhai.canCuMfn || '').includes('43/2026/NQ-CP'));

kiem('Khóa 3 mốc 2027-01-01 (s6-05-sau): tự lật vatApDung=10, mfnApDung=3, HET_HAN, conHieuLucUuDai=false',
  kq05Sau.hoSoKtstq.thueTaiNgayKhai.vatApDung === '10'
  && kq05Sau.hoSoKtstq.thueTaiNgayKhai.mfnApDung === '3'
  && kq05Sau.hoSoKtstq.thueTaiNgayKhai.mfnTemporaryStatus === 'HET_HAN'
  && kq05Sau.hoSoKtstq.thueTaiNgayKhai.conHieuLucUuDai === false);

// 84313120 không truyền mayChuBatBuoc vẫn tự chèn chứng từ máy chủ nhờ tên dòng tax.json
const ca8431KhongMayChu = layMau('s6-06');
delete ca8431KhongMayChu.mayChuBatBuoc;
const kq8431KhongMayChu = dungGoiBaoVeToKhai(ca8431KhongMayChu);
kiem('Khóa 3 tự phát hiện dòng "Của hàng hóa thuộc phân nhóm" trong tax.json để đòi chứng từ máy chủ',
  kq8431KhongMayChu.trangThaiBaoVe === TRANG_THAI_BAO_VE.SAN_SANG_KHAI
  && JSON.stringify(kq8431KhongMayChu.hoSoKtstq.hoSoLuu5Nam).includes('8428.10.31'));

// Toàn bộ 7 ca mẫu đều có 0 ký tự phần trăm trong toàn bộ JSON đầu ra
for (const m of boMau) {
  const kq = dungGoiBaoVeToKhai(m.dauVao);
  const chuoiJson = JSON.stringify(kq);
  kiem(`đầu ra [${m.id}] có 0 ký tự phần trăm trên toàn bộ chuỗi JSON`, !chuoiJson.includes(KY_TU_PHAN_TRAM));
}

// sha256 tất định giữa 2 lần chạy và nhạy cảm với ngày đăng ký tờ khai
const kqLan1 = dungGoiBaoVeToKhai(layMau('s6-01'));
const caDoiThuTuKhoa = Object.fromEntries(Object.entries(layMau('s6-01')).reverse());
const kqLan2 = dungGoiBaoVeToKhai(caDoiThuTuKhoa);
kiem('maBamNoiDung (sha256) tất định tuyệt đối giữa 2 lần chạy và không phụ thuộc thứ tự khóa đầu vào',
  /^[0-9a-f]{64}$/.test(kqLan1.hoSoKtstq.maBamNoiDung)
  && kqLan1.hoSoKtstq.maBamNoiDung === kqLan2.hoSoKtstq.maBamNoiDung);

kiem('maBamNoiDung thay đổi khi đổi ngày đăng ký tờ khai (2026-12-31 khác 2027-01-01)',
  kq05Truoc.hoSoKtstq.maBamNoiDung !== kq05Sau.hoSoKtstq.maBamNoiDung);

xong();
