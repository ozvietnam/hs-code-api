import './test-isolate-data.mjs';
// scripts/test-so-vong.mjs — Cổng của vòng học tự động (#2988): nhịp GHI (lib/tri-thuc/so-vong.js) và nhịp GOM
// (lib/tri-thuc/gom-so-vong.js).
//   1. Cờ HS_SO_VONG tắt: không chạm đĩa. Bật: mỗi vòng đúng một dòng. Câu trả lời cho khách không đổi một byte.
//   2. Không đồng ý chia sẻ: không có chữ khách. Đồng ý: chữ đã che số điện thoại, thư điện tử, mã số thuế, số tờ khai,
//      số chứng từ, giá, số lượng; dữ kiện kỹ thuật của hàng được giữ.
//   3. Gom ra đúng khuôn đầu vào của lò Ngủ đêm và ra bảng lỗ hổng; phản hồi sửa mã đi kèm làm gợi ý.
// Chỉ ghi vào thư mục tạm, 0 lượt LLM, không mạng.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { dataPath } = require('../lib/data-paths');
const { runWithConsent } = require('../lib/share-consent');
const SV = require('../lib/tri-thuc/so-vong');
const { gomSoVong } = require('../lib/tri-thuc/gom-so-vong');
const { chuanHoaMucVao } = require('../lib/tri-thuc/ngu-dem');
const handler = require('../api/search.js');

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

delete process.env.HS_SO_VONG;
console.log(`test-so-vong: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
