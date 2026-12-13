import './test-isolate-data.mjs';
// scripts/test-bo-thu-sach.mjs — Cổng của bộ thử sạch (#2986).
//   1. Quy tắc chia đôi kho thông báo phân loại (nửa DUC / nửa THU) không tự đổi.
//   2. Bộ ca thử lấy ra là sạch: đúng nửa THU, không bản ghi hỏng, không trùng mô tả với nửa DUC.
//   3. CHỐNG RÒ: kho thực thể (data/thuc-the/) và từ điển Bước 0 (data/buoc-0/tu-dien/) không được dẫn một thông báo
//      thuộc nửa THU. Ai đúc từ thông báo (#2987) phải ghi số thông báo hoặc nút "tb:…" làm căn cứ; cổng này soát chỗ đó.
// Chỉ đọc, 0 lượt LLM, không mạng.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const M = require('../lib/tri-thuc/chia-doi-tb-tchq');

let dat = 0;
let hong = 0;
function kiem(ten, dk, chiTiet = '') {
  if (dk) { dat += 1; console.log(`PASS ${ten}`); } else { hong += 1; console.log(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`); }
  return Boolean(dk);
}
const docJson = (p) => JSON.parse(fs.readFileSync(path.join(GOC, p), 'utf8'));

// ── 1. Quy tắc chia ────────────────────────────────────────────────────────────────────────────────────────────
const GHIM = {
  '651/TB-TCHQ': 'THU', '7297/TB-TCHQ': 'DUC', '6523/TCHQ-TXNK': 'DUC', '356/TB-CHQ': 'THU',
  '1713/TB-TCHQ': 'DUC', '3236/TB-TCHQ': 'THU', '624/TCHQ-TXNK': 'DUC',
};
kiem('quy tắc chia không đổi: 7 số thông báo ghim vẫn ở đúng nửa',
  Object.entries(GHIM).every(([so, nua]) => M.nuaCuaSo(so) === nua),
  JSON.stringify(Object.fromEntries(Object.keys(GHIM).map((so) => [so, M.nuaCuaSo(so)]))));
kiem('cùng một số viết khác kiểu (khoảng trắng, chữ thường) vẫn cùng nửa',
  M.nuaCuaSo(' 651 / tb-tchq ') === M.nuaCuaSo('651/TB-TCHQ') && M.chuanSoThongBao(' 651 / tb-tchq ') === '651/TB-TCHQ');
kiem('không có số thì không thuộc nửa nào', M.nuaCuaSo('') === null && M.nuaCuaSo(null) === null && M.nuaCuaSo('   ') === null);

const bo50 = docJson('tests/bo-50-ca-tb-tchq.json');
const so50 = [...new Set(bo50.cases.map((c) => M.chuanSoThongBao(c.nguon && c.nguon.soHieu)).filter(Boolean))].sort();
kiem('danh sách ép nửa THU khớp đúng số văn bản của bộ 50 ca',
  JSON.stringify(so50) === JSON.stringify([...M.EP_NUA_THU].map(M.chuanSoThongBao).sort()),
  `bộ 50 ca có ${so50.length} số, mô-đun ghi ${M.EP_NUA_THU.length}`);
kiem('mọi số văn bản của bộ 50 ca thuộc nửa THU', so50.every((so) => M.nuaCuaSo(so) === 'THU'));

// ── 2. Bản ghi hỏng ─────────────────────────────────────────────────────────────────────────────────────────────
const bg = (o) => ({ tbTchqNumber: '1/TB-TCHQ', sourceType: 'TB-TCHQ', productName: 'Máy bơm nước ly tâm dùng điện', ...o });
kiem('bản ghi có mô tả thật thì dùng được', M.lyDoBanGhiHong(bg({})) === null);
kiem('nhận đủ 5 lý do hỏng',
  M.lyDoBanGhiHong(bg({ tbTchqNumber: '' })) === 'KHONG_SO'
  && M.lyDoBanGhiHong(bg({ sourceType: 'CBP-CROSS-RULING', country: 'US' })) === 'NUOC_NGOAI'
  && M.lyDoBanGhiHong(bg({ productName: 'CBP CROSS M82908: The tariff classification of drink mixes' })) === 'NUOC_NGOAI'
  && M.lyDoBanGhiHong(bg({ productName: '  ' })) === 'TRONG'
  && M.lyDoBanGhiHong(bg({ productName: '[SKIP: theo phụ lục đính kèm - không có data mô tả]' })) === 'KHONG_MO_TA'
  && M.lyDoBanGhiHong(bg({ productName: 'Hàng hóa thuộc nhóm 2008 - xem TB-TCHQ 1713/TB-TCHQ để biết chi tiết kỹ thuật' })) === 'KHONG_MO_TA'
  && M.lyDoBanGhiHong(bg({ productName: '(Chi tiết theo phụ lục đính kèm) - (Chi tiết theo phụ lục đính kèm)' })) === 'KHONG_MO_TA'
  && M.lyDoBanGhiHong(bg({ productName: 'Theo phụ lục đính kèm. - Theo phụ lục đính kèm.' })) === 'KHONG_MO_TA'
  && M.lyDoBanGhiHong(bg({ productName: '5, 8 của tờ khai (chi tiết theo phụ lục đính kèm) - (Chi tiết theo phụ lục đính kèm)' })) === 'KHONG_MO_TA'
  && M.lyDoBanGhiHong(bg({ productName: 'Thông báo 2415/TB-TCHQ 2022 kết quả xác định trước mã số đối với Hershey kisses cookies | HSTC' })) === 'TIEU_DE_VAN_BAN');
kiem('mô tả thật có nhắc "phụ lục" hoặc "thông báo" ở giữa câu không bị coi là hỏng',
  M.lyDoBanGhiHong(bg({ productName: 'Máy ép nhựa, thông số theo phụ lục đính kèm hợp đồng, công suất 15 kW' })) === null
  && M.lyDoBanGhiHong(bg({ productName: 'Thiết bị phát thông báo khẩn cấp dùng trong toà nhà' })) === null);

// ── 3. Bộ ca thử lấy từ kho thật ──────────────────────────────────────────────────────────────────────────────
const kho = docJson('data/precedents.json');
const r = M.phanLoaiKho(kho);
const tk = r.thongKe;
console.log(`    kho: ${tk.banGhi} bản ghi, ${tk.soThongBao} số thông báo | nửa DUC ${tk.nuaDuc} bản ghi, nửa THU ${tk.nuaThu} bản ghi | hỏng ${JSON.stringify(tk.hong)} | THU trùng mô tả nửa DUC ${tk.thuTrungTenNuaDuc} | ca thử sạch ${tk.caThuSach}`);
const soKho = new Map();
for (const k of Object.keys(kho)) for (const o of kho[k]) { const so = M.chuanSoThongBao(o.tbTchqNumber); if (so) soKho.set(so, M.nuaCuaSo(so)); }
const soDuc = [...soKho.values()].filter((x) => x === 'DUC').length;
const soThu = soKho.size - soDuc;
kiem('hai nửa cân nhau: không nửa nào quá 6 phần 10 số thông báo', soDuc * 10 <= soKho.size * 6 && soThu * 10 <= soKho.size * 6, `DUC ${soDuc}, THU ${soThu}`);
kiem('bộ ca thử sạch có ca, mọi ca thuộc nửa THU, có mô tả và có nhóm 4 số đúng',
  r.ca.length > 0 && r.ca.every((c) => M.nuaCuaSo(c.so) === 'THU' && c.ten.length >= 8 && c.nhomDung.length > 0 && c.nhomDung.every((n) => /^\d{4}$/.test(n))));
kiem('id ca không trùng nhau', new Set(r.ca.map((c) => c.id)).size === r.ca.length);
kiem('chạy lại cho đúng cùng một bộ ca, cùng thứ tự', JSON.stringify(M.phanLoaiKho(kho).ca.map((c) => c.id)) === JSON.stringify(r.ca.map((c) => c.id)));
const tenDuc = new Set();
for (const k of Object.keys(kho)) for (const o of kho[k]) if (M.nuaCuaSo(o.tbTchqNumber) === 'DUC' && !M.lyDoBanGhiHong(o)) tenDuc.add(String(o.productName).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim());
kiem('không ca thử nào trùng nguyên văn mô tả với một bản ghi nửa DUC',
  r.ca.every((c) => !tenDuc.has(c.ten.toLowerCase())));
const khoGia = {
  84131100: [
    { tbTchqNumber: '7297/TB-TCHQ', sourceType: 'TB-TCHQ', productName: 'Bơm nhiên liệu dùng cho trạm xăng' },
    { tbTchqNumber: '651/TB-TCHQ', sourceType: 'TB-TCHQ', productName: 'Bơm nhiên liệu dùng cho trạm xăng' },
    { tbTchqNumber: '651/TB-TCHQ', sourceType: 'TB-TCHQ', productName: 'Bơm dầu bôi trơn có đồng hồ đo' },
    { tbTchqNumber: '3236/TB-TCHQ', sourceType: 'TB-TCHQ', productName: '[SKIP: theo phụ lục đính kèm - không có data mô tả]' },
  ],
  8413: [{ tbTchqNumber: '651/TB-TCHQ', sourceType: 'TB-TCHQ', productName: 'Bơm dầu bôi trơn có đồng hồ đo' }],
  9026: [{ tbTchqNumber: '651/TB-TCHQ', sourceType: 'TB-TCHQ', productName: 'Bơm dầu bôi trơn có đồng hồ đo' }],
};
const rg = M.phanLoaiKho(khoGia);
kiem('kho giả: ca trùng mô tả nửa DUC bị bỏ, bản ghi hỏng bị bỏ, cùng ca dưới nhiều khoá gộp thành một ca với đủ nhóm đúng',
  rg.ca.length === 1 && rg.ca[0].so === '651/TB-TCHQ' && JSON.stringify(rg.ca[0].nhomDung) === JSON.stringify(['8413', '9026'])
  && rg.thongKe.thuTrungTenNuaDuc === 1 && rg.thongKe.hong.KHONG_MO_TA === 1,
  JSON.stringify(rg));

// ── 4. Cổng chống rò trên kho đúc ──────────────────────────────────────────────────────────────────────────────
const soThuocKho = new Set(soKho.keys());
const nutSangSo = new Map();
for (const dong of fs.readFileSync(path.join(GOC, 'data/luat-goc/thong-bao.jsonl'), 'utf8').split('\n')) {
  if (!dong.trim()) continue;
  const o = JSON.parse(dong);
  if (o.id && o.so) { nutSangSo.set(o.id, o.so); soThuocKho.add(M.chuanSoThongBao(o.so)); }
}
kiem('hàm soát bắt được dẫn chiếu nửa THU viết bằng số lẫn bằng nút tb:, và bỏ qua nửa DUC, số văn bản không thuộc kho',
  JSON.stringify(M.timDanNuaThu('căn cứ 651/TB-TCHQ; xem thêm 7297/TB-TCHQ; thông tư 31/2022/TT-BTC', { soThuocKho, nutSangSo })) === JSON.stringify(['651/TB-TCHQ'])
  && JSON.stringify(M.timDanNuaThu('{"canCu":"tb:651-2016:02023000"}', { soThuocKho, nutSangSo })) === JSON.stringify(['651/TB-TCHQ'])
  && M.timDanNuaThu('{"canCu":"bieu:8413"}', { soThuocKho, nutSangSo }).length === 0);

function lietKeTep(thuMuc) {
  const ra = [];
  const goc = path.join(GOC, thuMuc);
  if (!fs.existsSync(goc)) return ra;
  for (const e of fs.readdirSync(goc, { withFileTypes: true })) {
    const p = path.join(thuMuc, e.name);
    if (e.isDirectory()) ra.push(...lietKeTep(p));
    else if (/\.(jsonl|json)$/.test(e.name)) ra.push(p);
  }
  return ra.sort();
}
const viPham = [];
let soTepSoat = 0;
for (const thuMuc of ['data/thuc-the', 'data/buoc-0/tu-dien']) {
  for (const tep of lietKeTep(thuMuc)) {
    soTepSoat += 1;
    const dan = M.timDanNuaThu(fs.readFileSync(path.join(GOC, tep), 'utf8'), { soThuocKho, nutSangSo });
    if (dan.length) viPham.push(`${tep}: ${dan.slice(0, 5).join(', ')}${dan.length > 5 ? ` … (${dan.length} số)` : ''}`);
  }
}
kiem(`CHỐNG RÒ: ${soTepSoat} tệp của data/thuc-the/ và data/buoc-0/tu-dien/ không dẫn thông báo nào thuộc nửa THU`,
  soTepSoat > 0 && viPham.length === 0, viPham.slice(0, 10).join(' | '));

// ── 5. Chịu tải (quy tắc 6b): chữ rất dài không làm treo các khuôn ──────────────────────────────────────────────
for (const [nhan, tu] of [['chữ thường', 'bơm '], ['gần giống số thông báo', '123/TB-T '], ['gần giống khuôn phụ lục', '(chi tiết theo phụ lục ']]) {
  const dai = tu.repeat(40000);
  const t0 = Date.now();
  M.rutSoThongBao(dai);
  M.timDanNuaThu(dai, { soThuocKho, nutSangSo });
  M.lyDoBanGhiHong(bg({ productName: dai }));
  const ms = Date.now() - t0;
  kiem(`40.000 từ lặp (${nhan}) xử lý dưới 2 giây`, ms < 2000, `${ms} ms`);
}

console.log(`test-bo-thu-sach: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
