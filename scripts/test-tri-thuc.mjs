// scripts/test-tri-thuc.mjs — Móng v2 (ADR-0013): ca tay ghi trong docs/mong-v2/nhat-ky-khoan-c39.md. Mỗi lõi có ca ngược.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
const require = createRequire(import.meta.url);
const g = require('../lib/tri-thuc/ghim-toa-do.js');
const c = require('../lib/tri-thuc/chi-muc.js');
let dat = 0, truot = 0;
const ca = (ten, ok) => { if (ok) dat++; else { truot++; console.error('TRUOT', ten); } };

// Lõi 1 — ghim toạ độ (ca móng tay giả + ca ngược)
ca('ghim 33.04(c)', g.ghim('nhom:3304:ct:12', '(c) Móng tay nhân tạo (bằng plastic, nhóm 39.26;').ok);
ca('ghim 39.26(13) theo câu', g.ghim('nhom:3926:ct:16#1', '(13) Móng tay nhân tạo.').ok);
ca('ghim WCO 3926.90/13', g.ghim('wco:392690:13', 'Artificial fingernails of plastics, also known as').ok);
ca('ghim nới khoảng trắng', g.ghim('nhom:3926:ct:16', '(13)  Móng tay\nnhân tạo.').ok);
ca('NGUOC: dán chữ EN vào trích', !g.ghim('bieu:392690', '- Loại khác:  (EN: other)').ok);
ca('NGUOC: trích bịa', !g.ghim('nhom:3926:ct:16', '(13) Móng tay giả.').ok);
ca('NGUOC: nút không có', g.ghim('nhom:9999:ct:1', 'bất kỳ').lyDo === 'KHONG_CO_NUT');
const r = g.ghim('nhom:3926:ct:16#1', '(13) Móng tay nhân tạo.');
ca('toạ độ trả về đúng nguyên văn', r.nguyenVan === '(13) Móng tay nhân tạo' && r.cau.includes('nhom:3926:ct:16#1'));
// Tên tiếng Anh chính thức của biểu song ngữ (bước 4b): id "en:<mã>", lớp LUAT_EN
const en = g.ghim("en:39269099", "Plastics; other articles n.e.c. in chapter 39");
ca("ghim en:39269099 vào tên tiếng Anh của biểu (LUAT_EN)", en.ok && en.lop === "LUAT_EN" && g.chu("en:39269099") === "Plastics; other articles n.e.c. in chapter 39");
ca("NGUOC: tên tiếng Anh bịa bị chặn", g.ghim("en:39269099", "Plastics; artificial fingernails").lyDo === "KHONG_NGUYEN_VAN");
const che = g.cheThongTin('0972 433 318, ceo@vd.com, MST: 0101234567, 192.168.1.131');
ca('che thông tin riêng', !/0972|ceo@|0101234567|192\.168/.test(che));

// Hướng A — tìm chữ trên câu luật (FTS5)
const ids = (q) => c.timCau(q).map((x) => x.id);
ca('A: "móng tay nhân tạo" ra đúng 2 câu quyết định', JSON.stringify(ids('móng tay nhân tạo').sort()) === JSON.stringify(['nhom:3304:ct:12#1', 'nhom:3926:ct:16#1']));
ca('A: "false nails" ra WCO 3926.90/13 (lớp OCR)', c.timCau('false nails').some((x) => x.id === 'wco:392690:13#1' && x.lop === 'HUONG_DAN_OCR'));
ca('A NGUOC: "móng tay giả" không có cụm trong luật thì rỗng, không trả nhiễu', ids('móng tay giả').length === 0);
ca('A: "ống tiêm" có mục (11) của 39.26', ids('ống tiêm').includes('nhom:3926:ct:14#7'));
ca('A: không trả thông báo phân loại (tiền lệ) làm cửa vào', !c.timCau('ống tiêm', { gioiHan: 50 }).some((x) => x.kho === 'tb'));

// M-87 — bước cụm con (chỉ khi người gọi bật cumCon; mặc định giữ như cũ cho lien-tuong)
const cc = (q, o = {}) => c.timCau(q, { cumCon: true, ...o });
ca('M87 A: mặc định (cumCon tắt) "băng tự dính bằng plastic" vẫn đi RAI_TU như cũ', c.timCau('băng tự dính bằng plastic').every((x) => x.kieuKhop === 'RAI_TU'));
const b1 = cc('băng tự dính bằng plastic');
ca('M87 A: bật cumCon → câu đầu là bieu:3919, kieuKhop CUM_CON, cumKhop là cụm dài nhất khớp được; không còn RAI_TU',
  b1[0]?.nut === 'bieu:3919' && b1[0].kieuKhop === 'CUM_CON' && b1[0].cumKhop === 'tự dính bằng plastic' && !b1.some((x) => x.kieuKhop === 'RAI_TU'));
ca('M87 A: cả cụm khớp thì vẫn CUM, không sinh cụm con', cc('móng tay nhân tạo').every((x) => x.kieuKhop === 'CUM'));
const b2 = cc('Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC', { gioiHan: 10 });
ca('M87 A: câu mô tả dài → ≤ gioiHan câu, có bieu:3919 từ "tự dính", mọi cumKhop nằm nguyên trong câu khách, không vượt dấu phẩy',
  b2.length > 0 && b2.length <= 10 && b2.some((x) => x.nut === 'bieu:3919' && x.cumKhop === 'tự dính')
  && b2.every((x) => x.kieuKhop === 'CUM_CON' && 'Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC'.includes(x.cumKhop) && !x.cumKhop.includes(',')));
const cumCon = c.cacCumCon('Con lăn PU 32x13x645x685mm, dài 2 m, 400 x 20 mm').map((x) => x.cumKhop);
ca('M87 A NGUOC: cụm con 2–6 âm tiết, bỏ cụm toàn số/kích thước ("2 m", "400 x 20 mm"), không tách lẻ từ đơn',
  cumCon.includes('Con lăn') && cumCon.includes('Con lăn PU') && !cumCon.includes('2 m') && !cumCon.includes('400 x 20 mm') && !cumCon.includes('400 x')
  && cumCon.every((x) => { const n = x.split(/\s+/).length; return n >= 2 && n <= 6; }), cumCon);
const b3 = cc('Dây thun chất liệu nhựa TPU, dùng để cột sản phẩm');
ca('M87 A NGUOC: cụm quá phổ biến (hơn 1% số câu luật: "dùng để", "sản phẩm") không làm mỏ neo', !b3.some((x) => ['dùng để', 'sản phẩm'].includes(x.cumKhop)));
ca('M87 A NGUOC: cụm con không trả thông báo phân loại (tiền lệ)', !cc('ống bơm tiêm bằng nhựa dùng một lần', { gioiHan: 50 }).some((x) => x.kho === 'tb'));

// #1830 P1a — hồi quy SHA-256 lạnh vs ấm, cô lập đột biến, datLai() và tốc độ ấm
const bam = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const boMauP1a = [
  ['móng tay nhân tạo', {}],
  ['móng tay nhân tạo', { cumCon: true }],
  ['false nails', {}],
  ['móng tay giả', {}],
  ['móng tay giả', { cumCon: true }],
  ['băng tự dính bằng plastic', {}],
  ['băng tự dính bằng plastic', { cumCon: true }],
  ['Băng Tự Dính Bằng Plastic', { cumCon: true }],
  ['băng "tự dính" bằng plastic', { cumCon: true }],
  ['máy AND bơm OR nước NEAR * -loại', { cumCon: true }],
  ['AND OR NEAR * -', { cumCon: true }],
  ['Con lăn PU 400x20mm dài 2 m', { cumCon: true }],
  ['băng tự dính bằng plastic', { cumCon: true, moiCum: 1, tiLePhoBien: 0.005, tranCum: 5, gioiHan: 4 }],
  ['băng tự dính bằng plastic', { cumCon: true, moiCum: 5, tiLePhoBien: 0.05, tranCum: 50, gioiHan: 15 }],
  ['ống tiêm', { gioiHan: 0 }],
  ['ống tiêm', { gioiHan: -1 }],
  ['băng tự dính bằng plastic', { gioiHan: -2, cumCon: true }],
  ['ống tiêm', { gioiHan: NaN }],
  ['băng tự dính bằng plastic', { gioiHan: NaN, cumCon: true }],
  ['băng tự dính bằng plastic', { gioiHan: Infinity, cumCon: true }],
  ['băng tự dính bằng plastic', { cumCon: true, khoaLa: 1 }],
  [null, {}],
  [undefined, {}],
  [123, {}],
  ['', {}],
  ['a', {}],
];

c.datLai();
const bamLanh = boMauP1a.map(([q, o]) => bam(c.timCau(q, o)));
const bamAm = boMauP1a.map(([q, o]) => bam(c.timCau(q, o)));
ca('P1a: SHA-256 lạnh vs ấm khớp 100 phần trăm trên đủ dạng câu và tùy chọn',
  bamLanh.every((h, i) => h === bamAm[i]));
ca('P1a: biên gioiHan NaN không đụng khóa đệm với Infinity',
  c.timCau('băng tự dính bằng plastic', { gioiHan: NaN, cumCon: true }).length === 0
  && c.timCau('băng tự dính bằng plastic', { gioiHan: Infinity, cumCon: true }).length > 0);
ca('P1a: biên cum null/rỗng/1 ký tự trả rỗng, số 123 vẫn tìm bình thường',
  c.timCau(null).length === 0 && c.timCau('').length === 0 && c.timCau('a').length === 0 && c.timCau(123).length > 0);

// Kiểm khớp lạnh vs đệm cụm con (_demCumDem/_demCumLay) khi _demTimCau chưa có khóa
const qCumDai = 'Băng keo phụ trợ dạng cuộn, màng nhựa PVC tự dính, dùng dán bàn hút chân không máy CNC';
c.datLai();
const bamCumLanh = bam(c.timCau(qCumDai, { gioiHan: 8, cumCon: true }));
c.datLai();
c.timCau(qCumDai, { gioiHan: 20, cumCon: true, moiCum: 1 });
const bamCumQuaDemCon = bam(c.timCau(qCumDai, { gioiHan: 8, cumCon: true }));
ca('P1a: đệm cụm con (_demCumDem/_demCumLay) khớp SHA-256 lạnh 100 phần trăm', bamCumLanh === bamCumQuaDemCon);

// Cô lập đột biến trên cả lượt ghi đệm đầu tiên lẫn lượt đọc từ đệm
const mauDotBienCumCon = c.timCau('băng tự dính bằng plastic', { cumCon: true });
const hGocCumCon = bam(mauDotBienCumCon);
mauDotBienCumCon[0].id = 'GIA';
mauDotBienCumCon.push({ id: 'THEM' });
const sauDotBien1 = c.timCau('băng tự dính bằng plastic', { cumCon: true });
const okDotBien1 = bam(sauDotBien1) === hGocCumCon;
sauDotBien1[0].id = 'GIA_2';
sauDotBien1.push({ id: 'THEM_2' });
const sauDotBien2 = c.timCau('băng tự dính bằng plastic', { cumCon: true });
const mauDotBienCum = c.timCau('móng tay nhân tạo');
const hGocCum = bam(mauDotBienCum);
mauDotBienCum[0].id = 'GIA';
mauDotBienCum.push({ id: 'THEM' });
const sauDotBienCum = c.timCau('móng tay nhân tạo');
const mauRong = c.timCau('móng tay giả');
mauRong.push({ id: 'THEM' });
ca('P1a: cô lập đột biến 100 phần trăm cho CUM_CON, CUM và kết quả rỗng',
  okDotBien1 && bam(sauDotBien2) === hGocCumCon && bam(sauDotBienCum) === hGocCum && c.timCau('móng tay giả').length === 0);

// Kiểm thuộc tính ẩn không liệt kê, trần đệm FIFO và datLai() làm sạch DB + toàn bộ đệm
const dbTruoc = c.dung();
const khoaAn = ['soCau', '_stmtChay', '_stmtDem', '_stmtLay', '_tuVung', '_demCumDem', '_demCumLay', '_demTimCau'];
const khongLietKe = khoaAn.every((k) => !Object.keys(dbTruoc).includes(k) && Object.prototype.hasOwnProperty.call(dbTruoc, k));
const coDemTruoc = dbTruoc._tuVung instanceof Map && dbTruoc._tuVung.size > 1000
  && dbTruoc._demTimCau.size > 0 && dbTruoc._demCumDem.size > 0 && dbTruoc._demCumLay.size > 0;
for (let i = 0; i < 530; i += 1) c.timCau(`zzkhongco${i}`);
const tranFifoOk = dbTruoc._demTimCau.size === 512;
c.datLai();
const dbSau = c.dung();
ca('P1a: datLai() dựng DB mới, xóa sạch đệm nội bộ không liệt kê và giữ trần FIFO 512',
  khongLietKe && coDemTruoc && tranFifoOk && dbSau !== dbTruoc
  && dbSau._tuVung instanceof Map && dbSau._tuVung.size === dbTruoc._tuVung.size
  && dbSau._demTimCau.size === 0 && dbSau._demCumDem.size === 0 && dbSau._demCumLay.size === 0);

// Kiểm tốc độ ấm: 20 lượt timCau(q, { gioiHan: 8, cumCon: true }) sau làm ấm < 100 ms
c.timCau(qCumDai, { gioiHan: 8, cumCon: true });
const tAm0 = performance.now();
for (let i = 0; i < 20; i += 1) c.timCau(qCumDai, { gioiHan: 8, cumCon: true });
const msAm20 = performance.now() - tAm0;
ca(`P1a: 20 lượt timCau ấm dưới 100 ms (${msAm20.toFixed(2)} ms)`, msAm20 < 100);

console.log(`test-tri-thuc: ${dat}/${dat + truot} ca dat`);
process.exit(truot ? 1 : 0);
