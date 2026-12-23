import './test-isolate-data.mjs';
// scripts/test-so-vong.mjs — Cổng của vòng học tự động (#2988): nhịp GHI (lib/tri-thuc/so-vong.js) và nhịp GOM
// (lib/tri-thuc/gom-so-vong.js).
//   1. Cờ HS_SO_VONG tắt: không chạm đĩa. Bật: mỗi vòng đúng một dòng. Câu trả lời cho khách không đổi một byte.
//   2. Không đồng ý chia sẻ: không có chữ khách. Đồng ý: chữ đã che số điện thoại, thư điện tử, mã số thuế, số tờ khai,
//      số chứng từ, giá, số lượng; dữ kiện kỹ thuật của hàng được giữ.
//   3. Gom ra đúng khuôn đầu vào của lò Ngủ đêm và ra bảng lỗ hổng; phản hồi sửa mã đi kèm làm gợi ý.
// Chỉ ghi vào thư mục tạm, 0 lượt LLM, không mạng.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { dataPath } = require('../lib/data-paths');
const { runWithConsent } = require('../lib/share-consent');
const SV = require('../lib/tri-thuc/so-vong');
const { ganHoiDapPhanVai } = require('../lib/tri-thuc/noi-s5-hoi-dap');
const { gomSoVong } = require('../lib/tri-thuc/gom-so-vong');
const { chuanHoaMucVao, kiemBatBienNguDem } = require('../lib/tri-thuc/ngu-dem');
const handler = require('../api/search.js');
const feedbackHandler = require('../api/feedback.js');
const { FEEDBACK_PATH } = require('../lib/feedback-store');

let dat = 0;
let hong = 0;
function kiem(ten, dk, chiTiet = '') {
  if (dk) { dat += 1; console.log(`PASS ${ten}`); } else { hong += 1; console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`); }
  return Boolean(dk);
}
const TEP = dataPath(SV.TEN_TEP);
const docDong = () => (fs.existsSync(TEP) ? fs.readFileSync(TEP, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const goi = (q, ctx) => runWithConsent(ctx, () => new Promise((xong) => {
  const res = { _ma: 200, setHeader() {}, getHeader() {}, status(m) { this._ma = m; return this; }, json(o) { xong({ ma: this._ma, than: JSON.stringify(o) }); }, end() { xong({ ma: this._ma, than: '' }); } };
  handler({ method: 'GET', query: { q, che_do: 'truong_hop' }, headers: {}, url: '/api/search' }, res);
}));
const DONG_Y = { chiaSe: true, maLuot: 'luot-thu-001' };
const KHONG = { chiaSe: false, maLuot: 'luot-thu-002' };
const CAU = 'Bẫy chuột / Nhựa / Bẫy chuột, liên hệ 0912 345 678, a@b.vn, MST 0101234567, tờ khai 106123456789, invoice no: INV-2026/001, đơn giá 12.5 USD, số lượng: 300 cái, loại 25kg/thùng 220V';

// ── 1. Cờ tắt / bật ────────────────────────────────────────────────────────────────────────────────────────────
delete process.env.HS_SO_VONG;
const tat = await goi(CAU, DONG_Y);
kiem('cờ tắt (mặc định): không ghi tệp nào', tat.ma === 200 && !fs.existsSync(TEP) && SV.coBat() === false);
process.env.HS_SO_VONG = 'on';
const bat = await goi(CAU, DONG_Y);
const d1 = docDong();
kiem('cờ bật: một vòng ghi đúng một dòng', bat.ma === 200 && d1.length === 1 && SV.coBat() === true, `số dòng ${d1.length}`);
// kichThuoc và thời gian không đổi theo cờ: thân trả lời phải giống hệt
kiem('bật cờ không đổi câu trả lời cho khách (giống từng byte)', bat.than === tat.than, `tắt ${tat.than.length} byte, bật ${bat.than.length} byte`);
const o = d1[0] || {};
kiem('dòng sổ có đủ phần máy đọc: phiên bản, đường, các cách đọc, nhóm ứng viên, tín hiệu',
  o.phienBan === 'so-vong@1' && o.duong === '/api/search?che_do=truong_hop' && Array.isArray(o.cachDoc) && o.cachDoc.length >= 1
  && Array.isArray(o.ungVien) && o.ungVien.length >= 1 && o.ungVien.every((u) => /^\d{4}$/.test(u.ma4)) && Array.isArray(o.tinHieu) && typeof o.ts === 'string',
  JSON.stringify(o).slice(0, 300));

// ── 2. Quyền riêng tư ──────────────────────────────────────────────────────────────────────────────────────────
kiem('đồng ý chia sẻ: có chữ khách và mã lượt', o.coChu === true && typeof o.moTa === 'string' && o.maLuot === 'luot-thu-001');
const lo = ['0912', '345 678', 'a@b.vn', '0101234567', '106123456789', 'INV-2026', '12.5 USD', '300 cái'].filter((x) => String(o.moTa).includes(x));
kiem('chữ khách đã che: số điện thoại, thư điện tử, mã số thuế, số tờ khai, số chứng từ, giá, số lượng', lo.length === 0, `còn lộ: ${lo.join(' | ')} — ${o.moTa}`);
kiem('dữ kiện kỹ thuật của hàng được giữ (tên hàng, vật liệu, quy cách, điện áp)',
  ['Bẫy chuột', 'Nhựa', '25kg/thùng', '220V'].every((x) => String(o.moTa).includes(x)), o.moTa);
await goi(CAU, KHONG);
const o2 = docDong()[1] || {};
kiem('KHÔNG đồng ý: vẫn có dòng kỹ thuật nhưng không chữ khách, không mã lượt',
  o2.coChu === false && !('moTa' in o2) && !('maLuot' in o2) && Array.isArray(o2.ungVien) && o2.ungVien.length >= 1 && !JSON.stringify(o2).includes('Bẫy'),
  JSON.stringify(o2).slice(0, 200));
kiem('che từng loại riêng lẻ',
  SV.cheChuKhach('gọi 0987654321') === 'gọi [DA_CHE_SDT]'
  && SV.cheChuKhach('tk 106123456789 mở ngày').includes('[DA_CHE_SO_TO_KHAI]')
  && SV.cheChuKhach('hợp đồng số: HD-77/2026 ký').includes('[DA_CHE_SO_CHUNG_TU]')
  && SV.cheChuKhach('trị giá 1.200.000 vnđ').includes('[DA_CHE_GIA]') && !SV.cheChuKhach('trị giá 1.200.000 vnđ').includes('1.200')
  && SV.cheChuKhach('số lượng 5000 chiếc').includes('[DA_CHE_SO_LUONG]')
  && SV.cheChuKhach('máy bơm 1,5 kW 220V lưu lượng 30 m3/h') === 'máy bơm 1,5 kW 220V lưu lượng 30 m3/h');
kiem('chữ ghi ra không quá 300 ký tự', SV.cheChuKhach('máy bơm '.repeat(200)).length <= 300);

// ── 3. Tín hiệu thiếu ──────────────────────────────────────────────────────────────────────────────────────────
kiem('tín hiệu: không ứng viên / không tên khớp kho / danh sách bị cắt / các cách đọc lệch / có nhóm bị bác',
  JSON.stringify(SV.tinHieuThieu({ truongHop: [], thongKe: {} })) === JSON.stringify(['KHONG_UNG_VIEN'])
  && SV.tinHieuThieu({ truongHop: [{ ma4: '3926', soCachDoc: 1 }], thongKe: { soCachDoc: 4, soNhomDaThay: 30, soNhomTraVe: 20 }, biBac: [{ ma4: '7326' }] }).join() === 'KHONG_TEN_KHOP_KHO,DANH_SACH_BI_CAT,CAC_CACH_DOC_LECH,CO_NHOM_BI_BAC'
  && SV.tinHieuThieu({ truongHop: [{ ma4: '3926', soCachDoc: 3, bangChungTen: {} }], thongKe: { soCachDoc: 4, soNhomDaThay: 5, soNhomTraVe: 5 } }).length === 0);

// ── 4. Phát lại nhiều vòng rồi gom ────────────────────────────────────────────────────────────────────────────
fs.rmSync(TEP, { force: true });
const PHAT_LAI = ['Bẫy chuột / Nhựa / Bẫy chuột', 'Máy bơm nước ly tâm dùng điện 1,5 kW', 'Bẫy chuột / Nhựa / Bẫy chuột', 'Zxqwv Kplmt 9000 chất phụ gia lạ', 'Vải dệt kim đan dọc 100 phần trăm polyester', 'Zxqwv Kplmt 9000 chất phụ gia lạ'];
for (const c of PHAT_LAI) await goi(c, DONG_Y);
await goi('Dầu hạnh nhân nguyên chất', KHONG);
const ds = SV.docSoVong();
kiem(`phát lại ${PHAT_LAI.length + 1} vòng: sổ có đúng ${PHAT_LAI.length + 1} dòng, một dòng không chữ`, ds.length === PHAT_LAI.length + 1 && ds.filter((d) => !d.coChu).length === 1, `số dòng ${ds.length}`);
const phanHoi = [
  { correctedHsCode: '8413.70.11', hsCodeAtTime: '84137019', input: { nameVi: 'Máy bơm nước ly tâm dùng điện 1,5 kW' } },
  { correctedHsCode: '39269099', input: { nameVi: 'Móc treo nhựa, gọi 0912345678' } },
  { correctedHsCode: 'abc', input: { nameVi: 'bỏ qua vì mã hỏng' } },
];
const g = gomSoVong(ds, { phanHoi });
kiem('gom: đếm đúng số vòng, số vòng có chữ, số mô tả khác nhau',
  g.thongKe.soVong === 7 && g.thongKe.coChu === 6 && g.thongKe.khongChu === 1 && g.thongKe.moTaKhacNhau === 4 && g.thongKe.tuPhanHoi === 1, JSON.stringify(g.thongKe));
kiem('hàng chờ Ngủ đêm đúng khuôn { id, tenHang, goiYChuyenGia? } và được chuanHoaMucVao của lò nhận nguyên',
  g.hangChoNguDem.length === 5 && g.hangChoNguDem.every((x, i) => { const c = chuanHoaMucVao(x, i); return c && c.id === x.id && c.tenHang === x.tenHang && Object.keys(x).every((k) => ['id', 'tenHang', 'goiYChuyenGia'].includes(k)); })
  && new Set(g.hangChoNguDem.map((x) => x.id)).size === 5, JSON.stringify(g.hangChoNguDem).slice(0, 300));
kiem('phản hồi sửa mã đi kèm làm gợi ý, mã hỏng bị bỏ, chữ trong phản hồi cũng được che',
  g.hangChoNguDem.find((x) => x.tenHang.startsWith('Máy bơm nước'))?.goiYChuyenGia === '84137011'
  && g.hangChoNguDem.some((x) => x.id.startsWith('ph-') && x.goiYChuyenGia === '39269099' && !x.tenHang.includes('0912'))
  && !g.hangChoNguDem.some((x) => x.tenHang.includes('mã hỏng')));
const tongTinHieu = Object.values(g.bangLoHong.theoTinHieu).reduce((a, b) => a + b, 0);
kiem('bảng lỗ hổng: có đếm theo tín hiệu, theo chương, và mô tả lạ lặp lại đứng trong danh sách thiếu cầu nối',
  tongTinHieu >= 1 && g.bangLoHong.theoChuong.length >= 1 && g.bangLoHong.theoChuong.reduce((a, c) => a + c.soVong, 0) === 7
  && g.bangLoHong.thieuCauNoi.some((x) => x.tenHang.startsWith('Zxqwv') && x.soLan === 2), JSON.stringify(g.bangLoHong).slice(0, 400));
kiem('mô tả không đồng ý chia sẻ không xuất hiện ở đâu trong kết quả gom', !JSON.stringify(g).includes('hạnh nhân'));
kiem('gom là hàm tất định', JSON.stringify(gomSoVong(ds, { phanHoi })) === JSON.stringify(g));

// ── 5. Lỗi ghi không làm hỏng câu trả lời ──────────────────────────────────────────────────────────────────────
fs.rmSync(TEP, { force: true });
fs.mkdirSync(TEP); // tệp sổ bị chiếm bởi một thư mục: appendFileSync sẽ ném lỗi
const loi = await goi('Bẫy chuột / Nhựa / Bẫy chuột', DONG_Y);
kiem('ghi sổ hỏng thì khách vẫn nhận câu trả lời 200, hàm ghi trả false chứ không ném lỗi',
  loi.ma === 200 && loi.than.includes('truong_hop') && SV.ghiSoVong({ duong: 'x', moTa: 'y', ketQua: {} }) === false);
fs.rmSync(TEP, { recursive: true, force: true });

// ── 6. Hạn lưu và chịu tải ────────────────────────────────────────────────────────────────────────────────────
kiem('script cắt nhật ký theo hạn lưu có tệp sổ vòng', fs.readFileSync(path.join(GOC, 'scripts/prune-runtime-logs.mjs'), 'utf8').includes("prune('so-vong.jsonl'"));
for (const [nhan, tu] of [['chữ thường', 'bơm '], ['gần giống giá', 'giá 1.2 '], ['gần giống chứng từ', 'invoice no '], ['toàn chữ số', '123456789 ']]) {
  const t0 = Date.now();
  SV.cheChuKhach(tu.repeat(40000));
  SV.taoDongSoVong({ duong: 'x', moTa: tu.repeat(40000), ketQua: {}, dongY: true });
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp (${nhan}) che dưới 2 giây`, ms < 2000, `${ms} ms`);
}

// ── 7. Mục 2 (#2988): ghi hỏi-đáp S5 (HOI_DAP_S5) qua noi-s5-hoi-dap sau cờ HS_SO_VONG ─────────────────────────
const mauS5 = JSON.parse(fs.readFileSync(path.join(GOC, 'docs/hop-dong/mau/s5-hoi-dap-khep-vong.json'), 'utf8')).mau;
const caS502 = mauS5.find((x) => x.id === 's5-02');
const caS505 = mauS5.find((x) => x.id === 's5-05');
const caS506 = mauS5.find((x) => x.id === 's5-06');

const thuMucS5 = fs.mkdtempSync(path.join(os.tmpdir(), 'so-vong-s5-'));
try {
  const tepS5 = path.join(thuMucS5, 'so-vong-s5.jsonl');
  const phanHoiS5 = {
    status: caS502.dauVao.status,
    results: caS502.dauVao.results,
    review: caS502.dauVao.review,
    vetDaKiem: caS502.dauVao.vetDaKiem,
    attrs: {
      productName: 'Động cơ bước 57CM22C 24VDC, liên hệ 0912 345 678, a@b.vn, MST 0101234567, tờ khai 106123456789, invoice no: INV-2026/002, đơn giá 18 USD, số lượng: 50 cái',
      facts: [
        { factKey: 'cong_suat_dinh_muc_watts', value: '35W, đơn giá 18 USD, gọi 0987654321' },
        { factKey: 'dien_ap_nguon', value: '24VDC, tờ khai 106123456789' },
      ],
    },
    nextAction: {
      type: 'ASK_USER',
      questions: [{ ...caS502.dauVao.question }],
    },
  };
  const gocJsonS5 = JSON.stringify(phanHoiS5);

  // 7.1 HS_SO_VONG tắt + HS_HOI_DAP_PHAN_VAI tắt: trả nguyên tham chiếu, không tạo tệp
  const raTat = runWithConsent({ chiaSe: true, maLuot: 'luot-s5-tat' }, () => ganHoiDapPhanVai(phanHoiS5, {
    kenh: 'classify',
    tepSoVong: tepS5,
    env: { HS_SO_VONG: 'off', HS_HOI_DAP_PHAN_VAI: 'off' },
  }));
  kiem('S5 cờ tắt + HS_SO_VONG tắt: trả nguyên tham chiếu, không tạo tệp sổ vòng',
    raTat === phanHoiS5 && JSON.stringify(raTat) === gocJsonS5 && !fs.existsSync(tepS5));

  // 7.2 HS_SO_VONG=on + HS_HOI_DAP_PHAN_VAI=off + đồng ý chia sẻ: ghi 1 dòng HOI_DAP_S5, trả nguyên tham chiếu 0 đổi byte
  const raBatDongY = runWithConsent({ chiaSe: true, maLuot: 'luot-s5-01' }, () => ganHoiDapPhanVai(phanHoiS5, {
    kenh: 'classify',
    tepSoVong: tepS5,
    env: { HS_SO_VONG: 'on', HS_HOI_DAP_PHAN_VAI: 'off' },
  }));
  const dongS5 = SV.docSoVong(tepS5);
  const dS5DongY = dongS5[0] || {};
  kiem('S5 HS_SO_VONG=on + HS_HOI_DAP_PHAN_VAI=off: ghi đúng 1 dòng HOI_DAP_S5, trả nguyên tham chiếu (0 đổi byte)',
    raBatDongY === phanHoiS5 && JSON.stringify(raBatDongY) === gocJsonS5
    && dongS5.length === 1 && dS5DongY.loaiVong === 'HOI_DAP_S5' && dS5DongY.duong === '/api/classify',
    JSON.stringify({ len: dongS5.length, loai: dS5DongY.loaiVong }));

  const chuoiDongY = JSON.stringify(dS5DongY);
  const loS5 = ['0912', '345 678', '0987654321', 'a@b.vn', '0101234567', '106123456789', 'INV-2026', '18 USD', '50 cái']
    .filter((x) => chuoiDongY.includes(x));
  kiem('S5 đồng ý chia sẻ: có moTa, maLuot, hoiDap đã che sạch PII nhưng giữ dữ kiện kỹ thuật và đủ siêu dữ liệu S5',
    dS5DongY.coChu === true
    && dS5DongY.maLuot === 'luot-s5-01'
    && String(dS5DongY.moTa).includes('Động cơ bước 57CM22C 24VDC')
    && Array.isArray(dS5DongY.hoiDap) && dS5DongY.hoiDap.length === 2
    && dS5DongY.hoiDap[0].factKey === 'cong_suat_dinh_muc_watts'
    && String(dS5DongY.hoiDap[0].traLoi).includes('35W')
    && String(dS5DongY.hoiDap[1].traLoi).includes('24VDC')
    && loS5.length === 0
    && dS5DongY.bacDaChungMinh === 4 && dS5DongY.maChot === false
    && dS5DongY.cauHoiHoiKhach[0]?.vaiTro === 'NHA_CUNG_CAP'
    && dS5DongY.cauHoiHoiKhach[0]?.hinhThuc === 'CHUP_TEM_NHAN'
    && dS5DongY.cauHoiHoiKhach[0]?.canCu?.includes('bieu:850110#1')
    && dS5DongY.tinHieu.includes('PHAI_HOI_LAI_KHACH') && dS5DongY.tinHieu.includes('DUNG_TRUOC_8_SO'),
    `lo=${loS5.join('|')} dong=${chuoiDongY.slice(0, 350)}`);

  // 7.3 KHÔNG đồng ý chia sẻ: 0 chữ khách, 0 maLuot, 0 hoiDap, vẫn đủ khóa kỹ thuật & tín hiệu
  runWithConsent({ chiaSe: false, maLuot: 'luot-s5-khong-chia-se' }, () => ganHoiDapPhanVai(phanHoiS5, {
    kenh: 'suggest',
    tepSoVong: tepS5,
    env: { HS_SO_VONG: 'on', HS_HOI_DAP_PHAN_VAI: 'off' },
  }));
  const dS5Khong = SV.docSoVong(tepS5)[1] || {};
  const chuoiKhong = JSON.stringify(dS5Khong);
  kiem('S5 KHÔNG đồng ý chia sẻ: coChu=false, 0 moTa/maLuot/hoiDap/chữ khách, vẫn có cauHoiHoiKhach & khoaDaTraLoi & tín hiệu',
    dS5Khong.coChu === false
    && dS5Khong.duong === '/api/suggest'
    && !('moTa' in dS5Khong) && !('maLuot' in dS5Khong) && !('hoiDap' in dS5Khong)
    && !chuoiKhong.includes('57CM22C') && !chuoiKhong.includes('35W') && !chuoiKhong.includes('0912') && !chuoiKhong.includes('luot-s5-khong-chia-se')
    && dS5Khong.cauHoiHoiKhach[0]?.factKey === 'cong_suat_dinh_muc_watts'
    && dS5Khong.cauHoiHoiKhach[0]?.vaiTro === 'NHA_CUNG_CAP'
    && dS5Khong.khoaDaTraLoi.includes('cong_suat_dinh_muc_watts')
    && dS5Khong.khoaDaTraLoi.includes('dien_ap_nguon')
    && dS5Khong.tinHieu.includes('PHAI_HOI_LAI_KHACH'),
    chuoiKhong.slice(0, 300));

  // 7.4 Ca chốt 8 số đạt kiểm vết: ghi maCuoi + nguonXacNhan=KIEM_VET_DAT, không gắn DUNG_TRUOC_8_SO
  const phanHoiChot8 = {
    status: 'RESOLVED_BY_TABLE',
    results: [{ hs: '84818099', hsLevel: 8, duKien: false }],
    review: { needed: false, reasons: [] },
    vetDaKiem: { dat: true, bacCaoNhatDat: 8 },
  };
  const dChot8 = SV.taoDongSoVongHoiDap({
    kenh: 'classify',
    phanHoi: phanHoiChot8,
    ketQuaBac: { bacDaChungMinh: 8, maChot: true },
    dongY: false,
  });
  kiem('S5 ca chốt 8 số đạt kiểm vết: ghi maCuoi=84818099, nguonXacNhan=KIEM_VET_DAT, không gắn DUNG_TRUOC_8_SO',
    dChot8.maChot === true && dChot8.maCuoi === '84818099' && dChot8.nguonXacNhan === 'KIEM_VET_DAT' && !dChot8.tinHieu.includes('DUNG_TRUOC_8_SO'),
    JSON.stringify(dChot8));

  // 7.5 Fail-open khi đường dẫn sổ vòng bị thư mục chiếm
  const tepBiChiem = path.join(thuMucS5, 'bi-chiem');
  fs.mkdirSync(tepBiChiem);
  const kqGhiLoi = SV.ghiSoVongHoiDap({ kenh: 'classify', phanHoi: phanHoiS5, env: { HS_SO_VONG: 'on' }, tepSoVong: tepBiChiem });
  const raFailOpen = runWithConsent({ chiaSe: true, maLuot: 'luot-fail-open' }, () => ganHoiDapPhanVai(phanHoiS5, {
    kenh: 'classify',
    tepSoVong: tepBiChiem,
    env: { HS_SO_VONG: 'on', HS_HOI_DAP_PHAN_VAI: 'off' },
  }));
  kiem('S5 lỗi ghi (bị thư mục chiếm): fail-open trả false và ganHoiDapPhanVai vẫn trả phản hồi nguyên vẹn',
    kqGhiLoi === false && raFailOpen === phanHoiS5 && JSON.stringify(raFailOpen) === gocJsonS5);

  // 7.6 HS_SO_VONG=on đồng thời với HS_HOI_DAP_PHAN_VAI=on: vẫn ghi sổ vòng và trả bản sao đủ trường S5 không đột biến gốc
  const tepS5On = path.join(thuMucS5, 'so-vong-s5-on.jsonl');
  const raBatCaHai = runWithConsent({ chiaSe: true, maLuot: 'luot-s5-on' }, () => ganHoiDapPhanVai(phanHoiS5, {
    kenh: 'classify',
    tepSoVong: tepS5On,
    env: { HS_SO_VONG: 'on', HS_HOI_DAP_PHAN_VAI: 'on' },
  }));
  const dongS5On = SV.docSoVong(tepS5On);
  kiem('S5 HS_SO_VONG=on + HS_HOI_DAP_PHAN_VAI=on: ghi đủ dòng HOI_DAP_S5 và trả bản sao gắn trường S5 không đột biến gốc',
    raBatCaHai !== phanHoiS5 && JSON.stringify(phanHoiS5) === gocJsonS5
    && raBatCaHai.bacDaChungMinh === 4 && raBatCaHai.nextAction.questions[0].vaiTroNguoiTraLoi === 'NHA_CUNG_CAP'
    && dongS5On.length === 1 && dongS5On[0].maLuot === 'luot-s5-on');

  // ── 8. Mục 3 (#2988): api/feedback.js lưu maLuot + gomSoVong nối maLuot, thuNhanCaDaSoat, cauHoiThuongHoi ────
  const cuToken = process.env.HS_API_TOKEN;
  process.env.HS_API_TOKEN = 'test-so-vong-fb-token';
  try {
    let maFb = 0;
    let bodyFb = null;
    const resFb = {
      setHeader() {},
      status(c) { maFb = c; return this; },
      json(o) { bodyFb = o; return this; },
      end() { return this; },
    };
    await feedbackHandler({
      method: 'POST',
      url: '/api/feedback',
      query: {},
      headers: { authorization: 'Bearer test-so-vong-fb-token' },
      body: {
        feedbackType: 'correction',
        maLuot: 'luot-fb-99',
        hsCodeAtTime: '85013170',
        correctedHsCode: '8501.10.59',
      },
    }, resFb);
    const dongFbCuoi = fs.existsSync(FEEDBACK_PATH)
      ? JSON.parse(fs.readFileSync(FEEDBACK_PATH, 'utf8').trim().split('\n').pop())
      : null;
    kiem('api/feedback.js POST lưu đúng maLuot=luot-fb-99 và trả 200',
      maFb === 200 && bodyFb?.ok === true && dongFbCuoi?.maLuot === 'luot-fb-99' && dongFbCuoi?.correctedHsCode === '85011059',
      JSON.stringify({ maFb, bodyFb, dongFbCuoi }));
  } finally {
    if (cuToken === undefined) delete process.env.HS_API_TOKEN;
    else process.env.HS_API_TOKEN = cuToken;
  }

  const dongNoiMaLuot = [
    SV.taoDongSoVongHoiDap({
      kenh: 'classify',
      phanHoi: phanHoiS5,
      cauHoiDaGan: [{ factKey: 'cong_suat_dinh_muc_watts', vaiTroNguoiTraLoi: 'NHA_CUNG_CAP', hinhThucThuThap: 'CHUP_TEM_NHAN', canCuCau: [{ idCau: 'bieu:850110#1' }], questionVi: 'Công suất định mức là bao nhiêu W?' }],
      ketQuaBac: { bacDaChungMinh: 4, maChot: false },
      moTa: 'Động cơ bước 57CM22C trục 8mm',
      dongY: true,
      maLuot: 'luot-fb-99',
      luc: '2026-12-13T10:00:00.000Z',
    }),
    SV.taoDongSoVongHoiDap({
      kenh: 'classify',
      phanHoi: phanHoiS5,
      cauHoiDaGan: [
        { factKey: 'cong_suat_dinh_muc_watts', vaiTroNguoiTraLoi: 'NHA_CUNG_CAP', hinhThucThuThap: 'CHUP_TEM_NHAN', canCuCau: [{ idCau: 'bieu:850110#1' }], questionVi: 'Công suất định mức?' },
        { factKey: 'muc_dich_su_dung', vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM', canCuCau: [{ idCau: 'bieu:8501#1' }], questionVi: 'Dùng cho gia dụng hay công nghiệp?' },
      ],
      ketQuaBac: { bacDaChungMinh: 4, maChot: false },
      dongY: false,
      luc: '2026-12-13T10:01:00.000Z',
    }),
  ];
  const gMaLuot = gomSoVong(dongNoiMaLuot, {
    phanHoi: [{ maLuot: 'luot-fb-99', correctedHsCode: '85011059' }],
    ngay: '2026-12-13',
  });
  kiem('gomSoVong nối phản hồi chỉ có maLuot vào sv-... làm goiYChuyenGia (không vào hangDaXacNhan)',
    gMaLuot.thongKe.noiTheoMaLuot === 1
    && gMaLuot.hangChoNguDem.length === 1
    && gMaLuot.hangChoNguDem[0].id.startsWith('sv-')
    && gMaLuot.hangChoNguDem[0].goiYChuyenGia === '85011059'
    && gMaLuot.hangDaXacNhan.length === 0,
    JSON.stringify({ tk: gMaLuot.thongKe, hc: gMaLuot.hangChoNguDem, xn: gMaLuot.hangDaXacNhan.length }));

  kiem('bangLoHong.cauHoiThuongHoi tổng hợp đúng số lần hỏi từng factKey (không đếm đúp)',
    gMaLuot.bangLoHong.cauHoiThuongHoi.length === 2
    && gMaLuot.bangLoHong.cauHoiThuongHoi[0].factKey === 'cong_suat_dinh_muc_watts'
    && gMaLuot.bangLoHong.cauHoiThuongHoi[0].soLan === 2
    && gMaLuot.bangLoHong.cauHoiThuongHoi[1].factKey === 'muc_dich_su_dung'
    && gMaLuot.bangLoHong.cauHoiThuongHoi[1].soLan === 1,
    JSON.stringify(gMaLuot.bangLoHong.cauHoiThuongHoi));

  const gCaSoat = gomSoVong(dongNoiMaLuot, {
    caDaSoat: [
      caS505.dauVao,
      caS506.dauVao,
      { ...caS505.dauVao, id: 'ca-sai-ma', maHsChot: '99999999' },
    ],
    ngay: '2026-12-13',
  });
  const bbCaSoat = kiemBatBienNguDem({ boSung: gCaSoat.hangDaXacNhan });
  kiem('gomSoVong thuNhanCaDaSoat: ca hợp lệ vào hangDaXacNhan (BO_TRO, 0 ghi đè M-82), ca thiếu vết / sai mã bị chặn',
    gCaSoat.thongKe.caDaSoatDat === 1
    && gCaSoat.thongKe.caDaSoatTuChoi === 2
    && gCaSoat.hangDaXacNhan.length === 1
    && gCaSoat.hangDaXacNhan[0].tenKhacBoSung?.lop === 'BO_TRO'
    && bbCaSoat.hopLe === true && bbCaSoat.soGhiDeKetLuan === 0
    && gCaSoat.hangChoNguDem.some((x) => x.id.startsWith('cds-') && x.goiYChuyenGia === '84818099'),
    JSON.stringify({ tk: gCaSoat.thongKe, bb: bbCaSoat, ids: gCaSoat.hangChoNguDem.map((x) => x.id) }));

  const gCaTrungSv = gomSoVong([
    SV.taoDongSoVongHoiDap({
      kenh: 'classify',
      phanHoi: phanHoiS5,
      ketQuaBac: { bacDaChungMinh: 4, maChot: false },
      moTa: caS505.dauVao.tenHang,
      dongY: true,
      maLuot: 'luot-trung-cds',
      luc: '2026-12-13T10:05:00.000Z',
    }),
  ], { caDaSoat: [caS505.dauVao], ngay: '2026-12-13' });
  kiem('gomSoVong caDaSoat trùng tên sv-...: gắn goiYChuyenGia lên mục sv-... cũ, không đẻ thêm bản trùng cds-...',
    gCaTrungSv.hangChoNguDem.length === 1
    && gCaTrungSv.hangChoNguDem[0].id.startsWith('sv-')
    && gCaTrungSv.hangChoNguDem[0].goiYChuyenGia === '84818099'
    && gCaTrungSv.hangDaXacNhan.length === 1,
    JSON.stringify(gCaTrungSv.hangChoNguDem));

  // Phản hồi "máy đúng" (agrees = true): không căn cứ thì chỉ là gợi ý; đủ căn cứ thì qua đúng cổng của ca đã soát và vào lò đúc.
  const phDongY = (them) => ({ feedbackId: 'fb-1', agrees: true, hsCodeAtTime: '84818099', input: { nameVi: caS505.dauVao.tenHang, facts: [{ key: 'vatLieu', valueVi: 'đồng thau' }] }, status: 'pending', ...them });
  const canCuDu = { canCuCau: caS505.dauVao.canCuCau, vetKiemTra: caS505.dauVao.vetKiemTra };
  const gPh = (them) => gomSoVong([], { phanHoi: [phDongY(them)], ngay: '2026-12-13' });
  const gTron = gPh({});
  const gDu = gPh({ ...canCuDu, chosenBy: 'u1' });
  const gKhongNguoi = gPh(canCuDu);
  const gBacBo = gPh({ ...canCuDu, chosenBy: 'u1', status: 'rejected' });
  const gKhongDongY = gPh({ agrees: false });
  const gMa6 = gPh({ hsCodeAtTime: '848180' });
  const gSua = gPh({ ...canCuDu, chosenBy: 'u1', correctedHsCode: '84818099', hsCodeAtTime: '73269099' });
  kiem('gomSoVong agrees = true: vào hàng học với mã máy đã đưa; đủ canCuCau và vetKiemTra thì thành ca chờ đúc',
    gTron.hangChoNguDem.length === 1 && gTron.hangChoNguDem[0].goiYChuyenGia === '84818099' && gTron.caChoDuc.length === 0
    && gDu.caChoDuc.length === 1 && gDu.caChoDuc[0].maHsChot === '84818099' && gDu.caChoDuc[0].vaiTroNguoiChot === 'CHUYEN_VIEN_XNK'
    && gDu.caChoDuc[0].nguon === 'phan-hoi:fb-1' && gDu.caChoDuc[0].duKien[0].giaTri === 'đồng thau' && !gDu.caChoDuc[0].duKienDayDu
    && gSua.caChoDuc.length === 1 && gSua.caChoDuc[0].maHsChot === '84818099',
    JSON.stringify({ gTron: gTron.hangChoNguDem, gDu: gDu.thongKe }).slice(0, 400));
  kiem('NGUOC gomSoVong phản hồi: chưa ai chốt thì không có người chốt, bị bác thì bỏ, agrees = false hoặc mã 6 số thì không học',
    gKhongNguoi.caChoDuc.length === 1 && gKhongNguoi.caChoDuc[0].vaiTroNguoiChot === null
    && gBacBo.caChoDuc.length === 0
    && gKhongDongY.hangChoNguDem.length === 0 && gMa6.hangChoNguDem.length === 0,
    JSON.stringify({ bb: gBacBo.thongKe, kd: gKhongDongY.hangChoNguDem }).slice(0, 300));

  // ── 9. Mục 5 (#2988): nối sổ bóng 5 đạo Cloudflare + chạy thật CLI scripts/tri-thuc/gom-so-vong.mjs ──────────
  const bong5DaoMau = [
    {
      id: 'cf-lech-01',
      tenHang: 'Máy bơm chìm nước thải 1,5kW 220V, liên hệ 0912345678, MST 0101234567, tờ khai 106123456789, giá 250 USD',
      ketQuaDoiChung: 'SAI_LECH_RO',
      lyDoHangCho: 'SAI_LECH_RO',
      maHsOrigin: '84137090',
    },
    {
      ...caS505.dauVao,
      id: 'cf-du-chung-cu-01',
      ketQuaDoiChung: 'KHOP_ORIGIN',
    },
    {
      id: 'cf-truot-vet-01',
      tenHang: 'Cảm biến tiệm cận điện cảm M12 24VDC',
      ketQuaDoiChung: 'CHUA_CO_DAP_AN_ORIGIN',
      maHsChot: '85365099',
      canCuCau: [{ idCau: 'bieu:8536#1' }],
      vetKiemTra: { vet: [{ bac: 4, chon: 'bieu:8536', trich: [] }] },
    },
  ];
  const gCf = gomSoVong([], { bong5Dao: bong5DaoMau, ngay: '2026-12-13' });
  const mucCfLech = gCf.hangChoNguDem.find((x) => x.tenHang.includes('Máy bơm chìm nước thải'));
  const chuanCf = mucCfLech ? chuanHoaMucVao(mucCfLech, 0) : null;
  const bbCf = kiemBatBienNguDem({ boSung: gCf.hangDaXacNhan });
  kiem('gomSoVong bong5Dao: che PII bản ghi SAI_LECH_RO vào cf- qua chuanHoaMucVao, bản ghi đủ chứng cứ vào hangDaXacNhan',
    gCf.thongKe.tuBong5Dao === 2
    && gCf.thongKe.caDaSoatDat === 1
    && gCf.hangDaXacNhan.length === 1
    && bbCf.hopLe === true && bbCf.soGhiDeKetLuan === 0
    && gCf.bangLoHong.theoTinHieu.CF_SAI_LECH_RO === 1
    && gCf.bangLoHong.theoTinHieu.CF_THIEU_HOAC_SAI_CHUNG_CU === 1
    && Boolean(mucCfLech) && mucCfLech.id.startsWith('cf-') && mucCfLech.goiYChuyenGia === '84137090'
    && !mucCfLech.tenHang.includes('0912345678') && !mucCfLech.tenHang.includes('0101234567')
    && !mucCfLech.tenHang.includes('106123456789') && !mucCfLech.tenHang.includes('250 USD')
    && chuanCf && chuanCf.id === mucCfLech.id && chuanCf.tenHang === mucCfLech.tenHang,
    JSON.stringify({ tk: gCf.thongKe, th: gCf.bangLoHong.theoTinHieu, mucCfLech }));

  // 9.2 Chạy thật CLI scripts/tri-thuc/gom-so-vong.mjs với đủ 4 tệp đầu vào
  const tepCliVao = path.join(thuMucS5, 'cli-so-vong.jsonl');
  const tepCliPhanHoi = path.join(thuMucS5, 'cli-feedback.jsonl');
  const tepCliCaSoat = path.join(thuMucS5, 'cli-ca-da-soat.jsonl');
  const tepCliBongCf = path.join(thuMucS5, 'cli-bong-cf.jsonl');
  const thuMucCliRa = path.join(thuMucS5, 'cli-ra');

  fs.writeFileSync(tepCliVao, `${dongNoiMaLuot.map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  fs.writeFileSync(tepCliPhanHoi, `${JSON.stringify({ maLuot: 'luot-fb-99', correctedHsCode: '85011059' })}\n`, 'utf8');
  fs.writeFileSync(tepCliCaSoat, `${[caS505.dauVao, caS506.dauVao].map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');
  fs.writeFileSync(tepCliBongCf, `${[bong5DaoMau[0]].map((x) => JSON.stringify(x)).join('\n')}\n`, 'utf8');

  const cli = spawnSync(process.execPath, [
    path.join(GOC, 'scripts/tri-thuc/gom-so-vong.mjs'),
    '--vao', tepCliVao,
    '--phan-hoi', tepCliPhanHoi,
    '--ca-da-soat', tepCliCaSoat,
    '--bong-cf', tepCliBongCf,
    '--ra', thuMucCliRa,
  ], { cwd: GOC, encoding: 'utf8' });

  const tepRaNguDem = path.join(thuMucCliRa, 'vao-ngu-dem.jsonl');
  const tepRaLoHong = path.join(thuMucCliRa, 'bang-lo-hong.json');
  const tepRaBoTro = path.join(thuMucCliRa, 'da-xac-nhan-bo-tro.jsonl');
  const dongRaNguDem = fs.existsSync(tepRaNguDem) ? fs.readFileSync(tepRaNguDem, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const jsonRaLoHong = fs.existsSync(tepRaLoHong) ? JSON.parse(fs.readFileSync(tepRaLoHong, 'utf8')) : null;
  const dongRaBoTro = fs.existsSync(tepRaBoTro) ? fs.readFileSync(tepRaBoTro, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const dongStdout = (cli.stdout || '').trim().split('\n')[0] || '{}';
  let tkStdout = null;
  try { tkStdout = JSON.parse(dongStdout); } catch { /* ignore */ }
  const bbCli = kiemBatBienNguDem({ boSung: dongRaBoTro });
  const noiDungRaTong = [
    fs.existsSync(tepRaNguDem) ? fs.readFileSync(tepRaNguDem, 'utf8') : '',
    fs.existsSync(tepRaLoHong) ? fs.readFileSync(tepRaLoHong, 'utf8') : '',
    fs.existsSync(tepRaBoTro) ? fs.readFileSync(tepRaBoTro, 'utf8') : '',
  ].join('\n');

  kiem('CLI gom-so-vong.mjs: EXIT=0, xuất đủ 3 tệp (vao-ngu-dem, bang-lo-hong, da-xac-nhan-bo-tro), 0 PII, 0 ghi đè M-82',
    cli.status === 0
    && fs.existsSync(tepRaNguDem) && fs.existsSync(tepRaLoHong) && fs.existsSync(tepRaBoTro)
    && dongRaNguDem.length === 3
    && dongRaBoTro.length === 1 && bbCli.hopLe === true && bbCli.soGhiDeKetLuan === 0
    && tkStdout?.noiTheoMaLuot === 1 && tkStdout?.caDaSoatDat === 1 && tkStdout?.caDaSoatTuChoi === 1
    && tkStdout?.tuBong5Dao === 1 && tkStdout?.daXacNhanBoTro === 1 && tkStdout?.vaoNguDem === 3
    && jsonRaLoHong?.cauHoiThuongHoi?.[0]?.factKey === 'cong_suat_dinh_muc_watts'
    && jsonRaLoHong?.theoTinHieu?.CF_SAI_LECH_RO === 1
    && !noiDungRaTong.includes('0912345678') && !noiDungRaTong.includes('0101234567') && !noiDungRaTong.includes('106123456789'),
    JSON.stringify({ status: cli.status, stderr: cli.stderr, tkStdout, nd: dongRaNguDem.length, bt: dongRaBoTro.length }));

  // ── 10. Hồi quy soát vòng 1: khuôn thật api/classify (attrs.tenHang), chặn PII khóa tự do (#261), cauHoiThuongHoi & cạnh biên
  const phClassifyThat = {
    status: 'NEED_FACTS',
    results: caS502.dauVao.results,
    vetDaKiem: caS502.dauVao.vetDaKiem,
    attrs: {
      tenHang: 'Động cơ bước 57CM22C trục 8mm, SĐT 0912345678',
      facts: [{ key: 'cong_suat_dinh_muc_watts', valueVi: '35W' }],
    },
    nextAction: { type: 'ASK_USER', questions: [{ ...caS502.dauVao.question }] },
  };
  const dClassifyThat = SV.taoDongSoVongHoiDap({
    kenh: 'classify',
    phanHoi: phClassifyThat,
    ketQuaBac: { bacDaChungMinh: 4, maChot: false },
    dongY: true,
    maLuot: 'luot-classify-that-01',
    luc: '2026-12-13T11:00:00.000Z',
  });
  const gClassifyThat = gomSoVong([dClassifyThat], {
    phanHoi: [{ maLuot: 'luot-classify-that-01', correctedHsCode: '85011059' }],
    ngay: '2026-12-13',
  });
  const dSuggestFallback = SV.taoDongSoVongHoiDap({
    kenh: 'suggest',
    phanHoi: {
      status: 'REVIEW',
      suggestions: [{ hsCode: '85167990' }],
      queryUnderstanding: { productFactsVi: { tenHangVi: 'Máy sấy sinh tố 350W' } },
    },
    dongY: true,
    maLuot: 'luot-suggest-fb-01',
  });
  kiem('S5 khuôn thật api/classify (attrs.tenHang) & fallback suggest: coChu=true, che PII, nối maLuot trong gomSoVong',
    dClassifyThat.coChu === true
    && String(dClassifyThat.moTa).includes('Động cơ bước 57CM22C trục 8mm')
    && !String(dClassifyThat.moTa).includes('0912345678')
    && gClassifyThat.thongKe.noiTheoMaLuot === 1
    && gClassifyThat.hangChoNguDem[0]?.goiYChuyenGia === '85011059'
    && dSuggestFallback.coChu === true && dSuggestFallback.moTa === 'Máy sấy sinh tố 350W',
    JSON.stringify({ dClassifyThat, tk: gClassifyThat.thongKe, dSuggestFallback }));

  const dChanPii261 = SV.taoDongSoVongHoiDap({
    kenh: 'classify',
    phanHoi: {
      status: 'NEED_FACTS',
      results: caS502.dauVao.results,
      attrs: {
        tenHang: 'Công ty TNHH ABC bí mật 0912345678',
        facts: [
          { key: 'Công ty TNHH ABC SĐT 0912345678 MST 0101234567', valueVi: 'Có' },
          { key: 'a@b.vn', valueVi: '1' },
          { key: 'id_0912345678', valueVi: '1' },
          { key: 'cong_suat_dinh_muc_watts', valueVi: '35W' },
        ],
      },
    },
    cauHoiDaGan: [{
      factKey: 'Tên khách Công ty ABC 0912345678',
      vaiTroNguoiTraLoi: 'KHACH_LA_0912345678',
      hinhThucThuThap: 'GUI_ZALO_0912345678',
      canCuCau: [
        { idCau: 'Công ty ABC MST 0101234567' },
        { idCau: 'tk:106123456789' },
        { idCau: 'bieu:850110#1' },
      ],
    }],
    dongY: false,
  });
  const dChanPiiObj = SV.taoDongSoVongHoiDap({
    kenh: 'classify',
    phanHoi: { status: 'NEED_FACTS', results: caS502.dauVao.results },
    daTraLoi: { 'Công ty XYZ 0987654321': 'Có', 'a@b.vn': '1', dien_ap_nguon: '24VDC' },
    dongY: false,
  });
  const chuoi261 = `${JSON.stringify(dChanPii261)} ${JSON.stringify(dChanPiiObj)}`;
  kiem('S5 phủ định #261 (dongY=false): khóa chuanKhoaCau & danh sách trắng vaiTro/hinhThuc/canCu, 0 rò PII trong toàn dòng JSON',
    JSON.stringify(dChanPii261.khoaDaTraLoi) === JSON.stringify(['cong_suat_dinh_muc_watts'])
    && JSON.stringify(dChanPiiObj.khoaDaTraLoi) === JSON.stringify(['dien_ap_nguon'])
    && dChanPii261.cauHoiHoiKhach[0]?.factKey === null
    && dChanPii261.cauHoiHoiKhach[0]?.vaiTro === null
    && dChanPii261.cauHoiHoiKhach[0]?.hinhThuc === null
    && JSON.stringify(dChanPii261.cauHoiHoiKhach[0]?.canCu) === JSON.stringify(['bieu:850110#1'])
    && ['0912345678', '0987654321', '0101234567', '106123456789', 'a@b.vn', 'Công ty', 'ABC', 'XYZ', 'KHACH_LA', 'GUI_ZALO'].every((x) => !chuoi261.includes(x)),
    chuoi261.slice(0, 350));

  const dChotCoFactsDongY = SV.taoDongSoVongHoiDap({
    kenh: 'classify',
    phanHoi: {
      ...phanHoiChot8,
      attrs: { tenHang: 'Van điện từ 6V', facts: [{ key: 'dien_ap_nguon', valueVi: '6V' }] },
    },
    ketQuaBac: { bacDaChungMinh: 8, maChot: true },
    dongY: true,
    maLuot: 'luot-chot-facts-1',
  });
  const dChotCoFactsKhong = SV.taoDongSoVongHoiDap({
    kenh: 'classify',
    phanHoi: {
      ...phanHoiChot8,
      attrs: { tenHang: 'Van điện từ 6V', facts: [{ key: 'dien_ap_nguon', valueVi: '6V' }] },
    },
    ketQuaBac: { bacDaChungMinh: 8, maChot: true },
    dongY: false,
  });
  const gKhongHoiDongY = gomSoVong([dChotCoFactsDongY], { ngay: '2026-12-13' });
  const gKhongHoiKhong = gomSoVong([dChotCoFactsKhong], { ngay: '2026-12-13' });
  kiem('gomSoVong cauHoiThuongHoi: lượt không hỏi câu nào (cauHoiHoiKhach=[]) kèm facts trả lời sẵn ra [] ở cả dongY=true/false',
    dChotCoFactsDongY.hoiDap.length === 1
    && !('cauHoi' in dChotCoFactsDongY.hoiDap[0])
    && gKhongHoiDongY.bangLoHong.cauHoiThuongHoi.length === 0
    && gKhongHoiKhong.bangLoHong.cauHoiThuongHoi.length === 0,
    JSON.stringify({ y: gKhongHoiDongY.bangLoHong.cauHoiThuongHoi, n: gKhongHoiKhong.bangLoHong.cauHoiThuongHoi }));

  const gCanhBien = gomSoVong([], {
    caDaSoat: [{ ...caS505.dauVao, tenHang: '   ', moTaHang: caS505.dauVao.tenHang }],
    bong5Dao: [{ id: 'cf-dau-gach', tenHang: 'Cảm biến quang 24VDC', lyDoHangCho: '---' }],
    ngay: '2026-12-13',
  });
  kiem('gomSoVong cạnh biên: caDaSoat tenHang khoảng trắng rơi về moTaHang; lyDoHangCho toàn dấu gạch không ra CF__',
    gCanhBien.thongKe.caDaSoatDat === 1
    && gCanhBien.hangDaXacNhan.length === 1
    && gCanhBien.bangLoHong.theoTinHieu.CF_THIEU_CHUNG_CU_KIEM_VET === 1
    && !('CF__' in gCanhBien.bangLoHong.theoTinHieu)
    && !('CF_' in gCanhBien.bangLoHong.theoTinHieu),
    JSON.stringify({ tk: gCanhBien.thongKe, th: gCanhBien.bangLoHong.theoTinHieu }));
} finally {
  fs.rmSync(thuMucS5, { recursive: true, force: true });
}

delete process.env.HS_SO_VONG;
console.log(`test-so-vong: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
