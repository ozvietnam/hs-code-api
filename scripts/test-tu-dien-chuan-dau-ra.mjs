#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-tu-dien-chuan-dau-ra.mjs — Kiểm chứng vòng P2:
 * Đúc từ điển chuẩn ở cuối chuỗi (Tìm kiếm -> Đi bậc & Phản biện -> So sánh & kiemVet)
 * và Cửa tắt đầu chuỗi có kiểm lại điều kiện bắt buộc + hiệu lực luật sống.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const {
  TRANG_THAI_DUC,
  TRANG_THAI_TRA,
  ducMucTuDienChuan,
  traCuaTatTuDienChuan,
} = require(path.join(GOC, 'lib/tri-thuc/tu-dien-chuan-dau-ra.js'));
const { chu } = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));
const { thongTinNutBieu } = require(path.join(GOC, 'lib/tri-thuc/bac-bieu.js'));

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const trichAnhEm = (id) => (thongTinNutBieu(id)?.phamViTru || []).map((sId) => ({ id: sId, cau: chu(sId) }));

let dat = 0;
let sai = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) {
    dat += 1;
    console.log(`PASS ${ten}${chiTiet ? ` (${chiTiet})` : ''}`);
  } else {
    sai += 1;
    console.error(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

const vetMongTay = {
  vet: [
    {
      bac: '4 số',
      chon: 'bieu:3926',
      trich: [
        { id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' },
        { id: 'nhom:3926:ct:16#1', cau: 'Móng tay nhân tạo' },
        { id: 'nhom:3304:ct:12#1', cau: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
      ],
    },
    { bac: '6 số', chon: 'bieu:392690', trich: [{ id: 'bieu:392690', cau: '- Loại khác:' }, ...trichAnhEm('bieu:392690')] },
    { bac: '7 số', chon: 'bieu:3926909', trich: [...trichAnhEm('bieu:3926909')] },
    {
      bac: '8 số',
      chon: 'bieu:39269099',
      trich: [
        { id: 'bieu:39269099', cau: 'Loại khác' },
        { id: 'en:39269099', cau: 'Plastics; other articles n.e.c. in chapter 39' },
        ...trichAnhEm('bieu:39269099'),
      ],
    },
  ],
};

const vetDongCoBuoc = {
  vet: [
    {
      bac: '4 số',
      chon: 'bieu:8501',
      trich: [
        { id: 'bieu:8501', cau: 'Động cơ điện và máy phát điện (trừ tổ máy phát điện)' },
        { id: 'phan:XVI:cg:1:a', cau: 'bằng plastic thuộc Chương 39' },
      ],
    },
    { bac: '6 số', chon: 'bieu:850110', trich: [{ id: 'bieu:850110', cau: '- Động cơ có công suất không quá 37,5 W:' }] },
    { bac: 'tiêu đề', chon: 'bieu:850110:td1', trich: [{ id: 'bieu:850110:td1', cau: '- - Động cơ một chiều:' }] },
    { bac: '7 số', chon: 'bieu:8501102', trich: [{ id: 'bieu:8501102', cau: '- - - Động cơ bước:' }] },
    {
      bac: '8 số',
      chon: 'bieu:85011029',
      trich: [
        { id: 'bieu:85011029', cau: '- - - - Loại khác' },
        { id: 'en:85011029', cau: 'Electric motors; of an output not exceeding 37.5W' },
        ...trichAnhEm('bieu:85011029'),
      ],
    },
  ],
};

const dauVaoMongTayChuan = {
  id: 'tdc-mong-tay-gia',
  tenHang: 'Móng tay giả bằng nhựa',
  tenBanChatVi: 'Móng tay nhân tạo bằng plastic',
  cumDinhDanh: ['móng tay giả', 'móng tay nhân tạo', 'plastic artificial nails'],
  laBoPhan: false,
  soNhomUngVien: 5,
  daDoiChieuDoiThu: true,
  conTranhChapChuaGiai: false,
  cauHoiConThieu: [],
  maHsChot: '39269099',
  dieuKienBatBuoc: [
    {
      khoa: 'material',
      toanTu: 'eq',
      giaTri: 'plastic',
      cauHoiVi: 'Móng tay giả này làm bằng chất liệu gì (plastic/nhựa hay chất liệu khác)?',
      idCau: 'nhom:3304:ct:12#1',
    },
  ],
  canCuCau: [
    { idCau: 'nhom:3926:ct:16#1', trich: 'Móng tay nhân tạo' },
    { idCau: 'nhom:3304:ct:12#1', trich: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' },
  ],
  vetKiemTra: vetMongTay,
};

// 1. Ca đủ 3 chặng -> DA_DUC_CHUAN
const kqDuc1 = ducMucTuDienChuan(dauVaoMongTayChuan, { ngay: '2026-12-09' });
check(
  'TDC.01 Đủ 3 chặng (Tìm kiếm -> Phản biện/kiemVet -> So sánh) -> DA_DUC_CHUAN',
  kqDuc1.trangThai === TRANG_THAI_DUC.DA_DUC_CHUAN
    && kqDuc1.mucChuan?.maHsChot === '39269099'
    && /^[a-f0-9]{64}$/.test(kqDuc1.mucChuan?.vanTayLuat || ''),
);

// 2. Ca 2 đúc động cơ bước <= 37.5W (tọa độ thật 85011029)
const kqDuc2 = ducMucTuDienChuan({
  id: 'tdc-dong-co-buoc-37w',
  tenHang: 'Động cơ bước một chiều công suất nhỏ',
  tenBanChatVi: 'Động cơ bước một chiều công suất không quá 37,5 W',
  cumDinhDanh: ['động cơ bước một chiều', 'động cơ bước'],
  laBoPhan: false,
  soNhomUngVien: 4,
  daDoiChieuDoiThu: true,
  conTranhChapChuaGiai: false,
  cauHoiConThieu: [],
  maHsChot: '85011029',
  dieuKienBatBuoc: [
    {
      khoa: 'powerW',
      toanTu: 'lte',
      giaTri: 37.5,
      donVi: 'W',
      cauHoiVi: 'Động cơ bước này có công suất định mức bao nhiêu W?',
      idCau: 'bieu:850110',
    },
    {
      khoa: 'apDungChoNhomLoaiTru',
      toanTu: 'eq',
      giaTri: 'khong',
      cauHoiVi: 'Động cơ có dùng riêng cho xe cơ giới hoặc máy thuộc 84.15/84.18/84.50/85.09/85.16 không?',
      idCau: 'bieu:85011029',
    },
  ],
  canCuCau: [
    { idCau: 'bieu:850110', trich: '- Động cơ có công suất không quá 37,5 W:' },
    { idCau: 'bieu:8501102', trich: '- - - Động cơ bước:' },
  ],
  vetKiemTra: vetDongCoBuoc,
}, { ngay: '2026-12-09' });
check(
  'TDC.02 Đúc động cơ bước 85011029 đủ 3 chặng và kiểm vết thật',
  kqDuc2.trangThai === TRANG_THAI_DUC.DA_DUC_CHUAN && kqDuc2.mucChuan?.maHsChot === '85011029',
  kqDuc2.lyDoTuChoi.join(','),
);

const khoChuan = [kqDuc1.mucChuan, kqDuc2.mucChuan];

// 3. Lần sau gặp lại đúng sản phẩm + đủ điều kiện -> đi thẳng cửa tắt (< 50 ms)
const t0 = performance.now();
const kqTra1 = traCuaTatTuDienChuan({
  moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, khoChuan);
const dtMs = performance.now() - t0;
check(
  'TDC.03 Lần sau gặp lại đi thẳng cửa tắt TRUNG_TU_DIEN_CHUAN (< 50 ms)',
  kqTra1.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
    && kqTra1.maHsChot === '39269099'
    && kqTra1.bacDaChungMinh === 8
    && kqTra1.kiemVetDat === true
    && kqTra1.boQuaChuoiTimKiemPhanBien === true
    && dtMs < 50,
  `${dtMs.toFixed(2)} ms`,
);

// 4. Lệch điều kiện (nhựa vs kim loại / > 37.5W) -> LECH_DIEU_KIEN, không ép mã sai
const kqLech = traCuaTatTuDienChuan({
  moTaKhach: 'Động cơ bước một chiều 120W dùng cho máy CNC',
  thuocTinhDaXacMinh: { powerW: '120 W', apDungChoNhomLoaiTru: 'khong' },
}, khoChuan);
check(
  'TDC.04 Vượt ngưỡng 37.5W (120W) -> LECH_DIEU_KIEN, không ép sang 85011029',
  kqLech.trangThai === TRANG_THAI_TRA.LECH_DIEU_KIEN && kqLech.boQuaChuoiTimKiemPhanBien === false,
);

// 5. Thiếu thông số ngưỡng -> CAN_HOI_NGAY_TU_TU_DIEN_CHUAN (0 LLM, hỏi đúng trường thiếu)
const kqThieu = traCuaTatTuDienChuan({
  moTaKhach: 'Động cơ bước một chiều model 57CM22C',
  thuocTinhDaXacMinh: { apDungChoNhomLoaiTru: 'khong' },
}, khoChuan);
check(
  'TDC.05 Thiếu công suất -> CAN_HOI_NGAY_TU_TU_DIEN_CHUAN hỏi đúng powerW',
  kqThieu.trangThai === TRANG_THAI_TRA.CAN_HOI_NGAY_TU_TU_DIEN_CHUAN
    && kqThieu.thuocTinhThieu?.includes('powerW')
    && kqThieu.boQuaChuoiTimKiemPhanBien === false
    && kqThieu.cauHoiThieu?.[0]?.idCau === 'bieu:850110',
);

// 6. Phụ tùng / túi / dũa / bảng mạch rời KHÔNG được bị bắt nhầm vào sản phẩm nguyên chiếc
const kqBoPhan = traCuaTatTuDienChuan({
  moTaKhach: 'Bảng mạch điều khiển động cơ bước thay thế',
  thuocTinhDaXacMinh: { powerW: 24, apDungChoNhomLoaiTru: 'khong' },
}, khoChuan);
const kqDua = traCuaTatTuDienChuan({
  moTaKhach: 'Dũa móng tay giả bằng giấy nhám',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, khoChuan);
check(
  'TDC.06 Chặn phụ tùng/dũa rời không bị cướp bởi mục nguyên chiếc (BI_CHAN_LOAI_TRU)',
  kqBoPhan.trangThai === TRANG_THAI_TRA.BI_CHAN_LOAI_TRU
    && kqDua.trangThai === TRANG_THAI_TRA.BI_CHAN_LOAI_TRU,
);

// 7. Ngược khi đúc: thiếu kiemVet / còn câu hỏi treo / chưa qua chặng so sánh / phi hàng hóa -> TU_CHOI_DUC
const thieuVet = ducMucTuDienChuan({ ...dauVaoMongTayChuan, vetKiemTra: { vet: [{ chon: 'bieu:3926', trich: [] }] } });
const conCauHoi = ducMucTuDienChuan({ ...dauVaoMongTayChuan, cauHoiConThieu: ['Thieu chat lieu'] });
const chuaSoSanh = ducMucTuDienChuan({ ...dauVaoMongTayChuan, daDoiChieuDoiThu: false });
const phiHangHoa = ducMucTuDienChuan({ ...dauVaoMongTayChuan, tenHang: 'Voucher giam gia 100k', laPhiHangHoa: true });
check(
  'TDC.07 Chặn đúc khi thiếu kiemVet / còn câu hỏi / chưa so sánh / phi hàng hóa',
  thieuVet.trangThai === TRANG_THAI_DUC.TU_CHOI_DUC
    && conCauHoi.trangThai === TRANG_THAI_DUC.TU_CHOI_DUC
    && chuaSoSanh.trangThai === TRANG_THAI_DUC.TU_CHOI_DUC
    && phiHangHoa.trangThai === TRANG_THAI_DUC.TU_CHOI_DUC,
);

// 8. Ngược khi đúc: câu trích trong canCuCau không có nguyên văn trong luật -> KHONG_GHIM_DUOC -> TU_CHOI_DUC
const saiTrich = ducMucTuDienChuan({
  ...dauVaoMongTayChuan,
  canCuCau: [{ idCau: 'nhom:3926:ct:16#1', trich: 'Cau bia dat khong co trong luat' }],
});
check(
  'TDC.08 Từ chối đúc nếu canCuCau không ghim nguyên văn được trong data/luat-goc',
  saiTrich.trangThai === TRANG_THAI_DUC.TU_CHOI_DUC
    && saiTrich.lyDoTuChoi.some((x) => x.startsWith('KHONG_GHIM_DUOC')),
);

// 9. Thay đổi Biểu thuế / chữ luật -> tự vô hiệu bản ghi chuẩn (HET_HIEU_LUC_LUAT)
const taxSua = {
  '39269099': {
    hs: '39269099',
    vn: '- - - Loại khác (đã sửa tên biểu thuế)',
    en: 'Plastics; other articles n.e.c. in chapter 39',
  },
};
const kqHetHanTax = traCuaTatTuDienChuan(
  { moTaKhach: 'Móng tay giả', thuocTinhDaXacMinh: { material: 'plastic' } },
  khoChuan,
  { taxMap: taxSua },
);
check(
  'TDC.09 Biểu thuế đổi tên dòng -> tự vô hiệu mục cũ (HET_HIEU_LUC_LUAT)',
  kqHetHanTax.trangThai === TRANG_THAI_TRA.HET_HIEU_LUC_LUAT
    && kqHetHanTax.lyDo.includes('VAN_TAY_LUAT_THAY_DOI'),
);

// 10. Đổi nội dung câu luật trong thư mục luật giả lập -> HET_HIEU_LUC_LUAT
const tmpLuat = fs.mkdtempSync(path.join(os.tmpdir(), 'luat-tdc-'));
try {
  fs.mkdirSync(path.join(tmpLuat, 'cau'), { recursive: true });
  fs.writeFileSync(path.join(tmpLuat, 'cau', '39.jsonl'), `${JSON.stringify({ id: 'nhom:3926:ct:16#1', chu: 'Móng tay nhân tạo đã chuyển nhóm khác' })}\n`, 'utf8');
  fs.writeFileSync(path.join(tmpLuat, 'cau', '33.jsonl'), `${JSON.stringify({ id: 'nhom:3304:ct:12#1', chu: '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26' })}\n`, 'utf8');
  const kqHetHanLuat = traCuaTatTuDienChuan(
    { moTaKhach: 'Móng tay giả', thuocTinhDaXacMinh: { material: 'plastic' } },
    khoChuan,
    { thuMucLuat: tmpLuat },
  );
  check(
    'TDC.10 Nội dung câu luật đổi -> tự phát hiện HET_HIEU_LUC_LUAT',
    kqHetHanLuat.trangThai === TRANG_THAI_TRA.HET_HIEU_LUC_LUAT,
  );
} finally {
  fs.rmSync(tmpLuat, { recursive: true, force: true });
}

// 11. Ẩn danh hóa PII trong tenHang khi đúc
const kqPii = ducMucTuDienChuan({
  ...dauVaoMongTayChuan,
  tenHang: 'Móng tay giả LH 0900000001 test@example.com MST 0100000001',
});
check(
  'TDC.11 Che sạch SĐT/email/MST khi đúc từ điển chuẩn',
  kqPii.trangThai === TRANG_THAI_DUC.DA_DUC_CHUAN
    && !/0900000001|test@example|0100000001/.test(JSON.stringify(kqPii.mucChuan)),
);

// 12. Vệ sinh: 0 ký tự phần trăm ASCII trong mã nguồn và tệp test
const srcMod = fs.readFileSync(path.join(GOC, 'lib/tri-thuc/tu-dien-chuan-dau-ra.js'), 'utf8');
const srcTest = fs.readFileSync(__filename, 'utf8');
check(
  'TDC.12 Không chứa ký tự phần trăm ASCII trong module và test',
  !srcMod.includes(KY_TU_PHAN_TRAM) && !srcTest.includes(KY_TU_PHAN_TRAM),
);

// 13. Hiệu năng cửa tắt (100 lượt < 150 ms) và tính trung thực khi vết kiểm tra bị sửa
const t100Start = performance.now();
let dung100 = true;
for (let i = 0; i < 100; i += 1) {
  const kqLap = traCuaTatTuDienChuan({
    moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
    thuocTinhDaXacMinh: { material: 'plastic' },
  }, khoChuan);
  if (
    kqLap.trangThai !== TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
    || kqLap.maHsChot !== '39269099'
    || kqLap.boQuaChuoiTimKiemPhanBien !== true
  ) {
    dung100 = false;
    break;
  }
}
const dt100Ms = performance.now() - t100Start;

const mucVetBiSua = JSON.parse(JSON.stringify(kqDuc1.mucChuan));
const buocCuoiSua = mucVetBiSua.vetKiemTra.vet[mucVetBiSua.vetKiemTra.vet.length - 1];
buocCuoiSua.chon = 'bieu:39269090';
const kqVetBiSua = traCuaTatTuDienChuan({
  moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, [mucVetBiSua]);

check(
  'TDC.13 Tối ưu 100 lượt cửa tắt (< 150 ms) và vẫn bắt vết bị sửa (HET_HIEU_LUC_LUAT)',
  dung100
    && dt100Ms < 150
    && kqVetBiSua.trangThai === TRANG_THAI_TRA.HET_HIEU_LUC_LUAT
    && Array.isArray(kqVetBiSua.lyDo)
    && kqVetBiSua.lyDo.includes('KIEM_VET_SONG_KHONG_DAT')
    && kqVetBiSua.boQuaChuoiTimKiemPhanBien === false,
  `100 lượt=${dt100Ms.toFixed(2)} ms; lyDo=${(kqVetBiSua.lyDo || []).join(',')}`,
);

// 14. An toàn tuần tự hóa khóa vết: tham chiếu vòng tròn, BigInt, Function, Symbol không ném TypeError
const mucVetVongTron = JSON.parse(JSON.stringify(kqDuc1.mucChuan));
mucVetVongTron.vetKiemTra.self = mucVetVongTron.vetKiemTra;
const kqVetVongTron = traCuaTatTuDienChuan({
  moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, [mucVetVongTron]);

const mucVetBigInt = JSON.parse(JSON.stringify(kqDuc1.mucChuan));
mucVetBigInt.vetKiemTra.soLon = 1n;
const kqVetBigInt = traCuaTatTuDienChuan({
  moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, [mucVetBigInt]);

const mucVetHam = { ...JSON.parse(JSON.stringify(kqDuc1.mucChuan)), vetKiemTra: () => {} };
const kqVetHam = traCuaTatTuDienChuan({
  moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, [mucVetHam]);

const mucVetSymbol = { ...JSON.parse(JSON.stringify(kqDuc1.mucChuan)), vetKiemTra: Symbol('vet') };
const kqVetSymbol = traCuaTatTuDienChuan({
  moTaKhach: 'Móng tay giả đính sẵn hộp 24 cái (chất liệu nhựa)',
  thuocTinhDaXacMinh: { material: 'plastic' },
}, [mucVetSymbol]);

const vetVongTronDuc = JSON.parse(JSON.stringify(vetMongTay));
vetVongTronDuc.self = vetVongTronDuc;
const kqDucVongTron = ducMucTuDienChuan({ ...dauVaoMongTayChuan, vetKiemTra: vetVongTronDuc }, { ngay: '2026-12-09' });

check(
  'TDC.14 Vết vòng tròn/BigInt/Function/Symbol xử lý sạch không ném TypeError',
  kqVetVongTron.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
    && kqVetVongTron.maHsChot === '39269099'
    && kqVetBigInt.trangThai === TRANG_THAI_TRA.TRUNG_TU_DIEN_CHUAN
    && kqVetBigInt.maHsChot === '39269099'
    && kqVetHam.trangThai === TRANG_THAI_TRA.HET_HIEU_LUC_LUAT
    && Array.isArray(kqVetHam.lyDo)
    && kqVetHam.lyDo.includes('KIEM_VET_SONG_KHONG_DAT')
    && kqVetSymbol.trangThai === TRANG_THAI_TRA.HET_HIEU_LUC_LUAT
    && Array.isArray(kqVetSymbol.lyDo)
    && kqVetSymbol.lyDo.includes('KIEM_VET_SONG_KHONG_DAT')
    && kqDucVongTron.trangThai === TRANG_THAI_DUC.DA_DUC_CHUAN,
  `vongTron=${kqVetVongTron.trangThai}; bigInt=${kqVetBigInt.trangThai}; ham=${kqVetHam.trangThai}; symbol=${kqVetSymbol.trangThai}`,
);

// Điều kiện của mục dựng từ chính vết: mỗi bước rẽ một điều kiện, dữ kiện nào lời gốc không nói thì là TRA_LOI.
{
  const { dungDieuKienTuVet, rutTenNgan, loiKhachDaNoi, chuanKhoa } = require(path.join(GOC, 'lib/tri-thuc/tu-dien-chuan-dau-ra.js'));
  const vet = ['bieu:8207', 'bieu:820730', 'bieu:82073000'].map((chon) => ({ chon, trich: [] }));
  const moTa = 'Dụng cụ dập tạo lỗ tròn, lắp trong máy dập nguội';
  const duKien = [
    { khoa: 'chon_duoi_bieu_8207', giaTri: 'bieu:820730', bangChung: { loai: 'LOI_KHACH', trich: 'Dụng cụ dập' } },
    { khoa: 'vatLieu', giaTri: 'thép gió' },
    { khoa: 'cachLap', giaTri: 'lắp trong máy dập nguội' },
    { khoa: 'congSuat', giaTri: 'KHONG_RO' },
  ];
  const tom = (ds) => ds.map((d) => `${d.khoa}=${d.nguonDuKien}`).join(' ');
  const du = dungDieuKienTuVet({ vet, duKien, duKienDayDu: true, moTa });
  const khongDu = dungDieuKienTuVet({ vet, duKien, moTa });
  check('Điều kiện từ vết: bước không rẽ thì bỏ, lời gốc nói rồi thì MO_TA, dữ kiện thêm thì TRA_LOI; không cam đoan kê đủ thì bước trống cũng là TRA_LOI',
    tom(du) === 'nhomHang4So=MO_TA chon_duoi_bieu_8207=MO_TA vatLieu=TRA_LOI'
    && tom(khongDu) === 'nhomHang4So=TRA_LOI chon_duoi_bieu_8207=MO_TA vatLieu=TRA_LOI'
    && du.every((d) => d.khoa === 'vatLieu' || /^bieu:/.test(d.idCau)),
    `du: ${tom(du)}; khongDu: ${tom(khongDu)}`);

  const muc = { khoaChuan: chuanKhoa(moTa) };
  const dkMoTa = du[1];
  check('Lời khách đã nói: nhắc đúng đoạn căn cứ hoặc cả câu gốc thì tính; nói ngược hoặc dữ kiện TRA_LOI thì không',
    loiKhachDaNoi(dkMoTa, muc, chuanKhoa('dụng cụ dập lỗ')) === true
    && loiKhachDaNoi(du[0], muc, chuanKhoa(moTa)) === true
    && loiKhachDaNoi(du[0], muc, chuanKhoa('dụng cụ dập')) === false
    && loiKhachDaNoi(dkMoTa, muc, chuanKhoa('không phải dụng cụ dập')) === false
    && loiKhachDaNoi(du[2], muc, chuanKhoa(`${moTa} thép gió`)) === false);

  const ten = rutTenNgan('Máy sưởi nhà tắm có chức năng thông gió, công suất 1500W, dùng trong gia đình');
  check('Tên ngắn nằm nguyên văn trong lời gốc và ngắn hơn lời gốc; câu không ra tên thì null',
    Boolean(ten) && chuanKhoa('Máy sưởi nhà tắm có chức năng thông gió, công suất 1500W').startsWith(ten) && rutTenNgan('') === null, `ten=${ten}`);

  // Chữ khách dài và lặp không được làm chậm (rutTenNgan và loiKhachDaNoi chạy trên lời mô tả).
  const dai = 'dụng cụ dập '.repeat(13500);
  const t0 = Date.now();
  loiKhachDaNoi(dkMoTa, muc, chuanKhoa(dai));
  dungDieuKienTuVet({ vet, duKien, moTa: dai });
  const ms = Date.now() - t0;
  check('Lời mô tả khoảng 40000 từ lặp: dựng điều kiện và so lời khách dưới 2 giây', ms < 2000, `ms=${ms}`);
}

console.log(`test-tu-dien-chuan-dau-ra: ${dat} passed, ${sai} failed`);
process.exit(sai === 0 ? 0 : 1);
