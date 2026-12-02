#!/usr/bin/env node
// scripts/test-tri-thuc-tim-theo-nghia.mjs — M-88: cổng riêng cho cửa vào TÌM THEO NGHĨA của lớp thực thể.
// Luật cứng: (1) ketLuan KHÔNG BAO GIỜ sinh từ thực thể tìm bằng nghĩa — thực thể nghĩa chỉ là cửa vào;
// (2) canCu/chot lấy nguyên văn từ chữ luật; (3) cờ TẮT thì đầu ra khớp TỪNG BYTE với trước;
// (4) lỗi mô hình / thiếu chỉ mục → quay về khớp chữ.
// Chạy ngoại tuyến, KHÔNG cần mô hình (dùng đường khâu tiêm sẵn) — chạy được trên CI.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { timTriThuc } = require('../lib/tri-thuc/cua-vao-cong.js');
const { cuaVaoMoRong } = require('../lib/tri-thuc/thuc-the.js');
const { ghim, chu } = require('../lib/tri-thuc/ghim-toa-do.js');

let dat = 0; let truot = 0;
const ca = (ten, ok, chiTiet = '') => { if (ok) { dat += 1; console.log(`PASS ${ten}`); } else { truot += 1; console.error(`TRUOT ${ten}${chiTiet ? `: ${chiTiet}` : ''}`); } };

// CỜ MẶC ĐỊNH PHẢI TẮT — dù có bị set trong môi trường thì bài kiểm vẫn kiểm trạng thái TẮT.
delete process.env.TRI_THUC_THEO_NGHIA;
delete process.env.HS_TRI_THUC_THEO_NGHIA;

// ---------- 1. Cờ tắt: đầu ra khớp TỪNG BYTE với tệp chuẩn (lấy từ mã origin/main) ----------
// M-88 lô 3 (QT 01/12): so trên THƯ MỤC CỐ ĐỊNH chỉ có data/thuc-the/39.jsonl (12 câu chuẩn đều là hàng Ch.39).
// Bất biến cần giữ là MÃ khi cờ tắt; trước đây so trên cả kho nên lô nào thêm chương cũng lệch (#2592, #2599, lô 3 "bao cao su"
// có thêm 4014.10). Nay thêm chương khác không làm lệch; đổi mã đường cờ tắt hoặc đổi dữ liệu Ch.39 thì lệch → phải soát.
// Lấy lại tệp chuẩn (chỉ sau khi đã soát từng câu đổi là đúng luật): node scripts/test-tri-thuc-tim-theo-nghia.mjs --ghi-chuan
const tepChuan = path.join(REPO, 'scripts', 'ca-do', 'tri-thuc-cua-vao-flag-off.json');
const chuan = JSON.parse(fs.readFileSync(tepChuan, 'utf8'));
const thuMucChuan = fs.mkdtempSync(path.join(os.tmpdir(), 'co-tat-39-'));
fs.copyFileSync(path.join(REPO, 'data', 'thuc-the', '39.jsonl'), path.join(thuMucChuan, '39.jsonl'));
let lech = [];
for (const m of chuan.mau) {
  const ra = JSON.stringify(await timTriThuc(m.cau, { thuMuc: thuMucChuan }));
  if (ra !== m.ra) { lech.push(m.cau); m.ra = ra; }
}
fs.rmSync(thuMucChuan, { recursive: true, force: true });
if (process.argv.includes('--ghi-chuan')) {
  fs.writeFileSync(tepChuan, JSON.stringify(chuan, null, 1) + '\n');
  console.log(`--ghi-chuan: đã ghi lại tệp chuẩn (${lech.length} câu đổi: ${lech.join(' | ') || 'không'})`);
}
ca(`cờ tắt: 12 câu khớp từng byte với tệp chuẩn (${chuan.mau.length} câu)`, lech.length === 0, lech.join(' | '));

// ---------- 2. Cờ tắt: KHÔNG có trường mới (timBang/diem) ----------
const raMacDinh = await timTriThuc('móng tay giả');
const coTruongMoi = JSON.stringify(raMacDinh).includes('timBang') || JSON.stringify(raMacDinh).includes('"diem"');
ca('cờ tắt: đầu ra không có trường timBang/diem', !coTruongMoi);

// ---------- 3. LUẬT CỨNG: ketLuan không bao giờ sinh từ thực thể tìm bằng nghĩa ----------
// Câu KHÔNG khớp chữ nào ("ống bơm tiêm bằng nhựa") + tiêm một thực thể tìm bằng nghĩa CÓ mã chốt thật
// (39264000 — lấy từ data/thuc-the/39.jsonl) ⇒ thực thể đó đứng đầu danh sách và CÓ chot.
// Nếu mã chốt của thực thể nghĩa được dùng để kết luận thì ketLuan sẽ là 39264000 — cổng phải bắt được điều đó.
const thucTheGia = { id: 'nhom:3926:ct:5#tượng nhỏ và các đồ trang trí khác', ten: 'Tượng nhỏ và các đồ trang trí khác', diem: 0.9, chuong: '39' };
const timGia = async () => [thucTheGia];
const raGia = await timTriThuc('ống bơm tiêm bằng nhựa', { batNghia: true, timNghia: timGia });
const nguya = (raGia.thucThe || []).filter((e) => e.timBang === 'nghia');
ca('thực thể tìm bằng nghĩa có mặt trong kết quả', nguya.length === 1, JSON.stringify(nguya.map((e) => e.id)));
ca('thực thể tìm bằng nghĩa đứng đầu và CÓ mã chốt (tiền đề của luật)', nguya.length === 1 && !!nguya[0].chot, JSON.stringify(nguya[0]?.chot?.ma || null));
ca('LUẬT: ketLuan KHÔNG sinh từ thực thể tìm bằng nghĩa', !raGia.ketLuan, JSON.stringify(raGia.ketLuan || null));
ca('LUẬT: hướng dẫn nói rõ thực thể nghĩa chỉ là cửa vào', /CHỈ LÀ CỬA VÀO/i.test(raGia.huongDan || ''), raGia.huongDan);

// ---------- 4. ketLuan vẫn sinh bình thường khi thực thể đứng đầu là KHỚP CHỮ ----------
const raChu = await timTriThuc('móng tay giả', { batNghia: true, timNghia: async () => [] });
ca('khớp chữ: thực thể đứng đầu vẫn cho ketLuan', !!(raChu.ketLuan && raChu.ketLuan.ma === '39269099'), JSON.stringify(raChu.ketLuan?.ma || null));

// ---------- 5. canCu/chot nguyên văn từ chữ luật ----------
let saiCanCu = [];
for (const e of (raChu.thucThe || [])) {
  for (const t of (e.thuoc || [])) {
    const v = t.nguyenVan || '';
    if (v && !ghim(t.cau, v).ok) saiCanCu.push(`${t.cau}: "${v.slice(0, 40)}"`);
  }
  if (e.chot) for (const c of (e.chot.canCu || [])) {
    const v = c.cau || '';
    if (v && !ghim(c.id, v).ok) saiCanCu.push(`${c.id}: "${v.slice(0, 40)}"`);
  }
}
ca('canCu/chot là nguyên văn từ chữ luật (ghim được)', saiCanCu.length === 0, saiCanCu.join(' | '));

// ---------- 6. Lỗi mô hình / thiếu chỉ mục → quay về khớp chữ ----------
const raLoi = await timTriThuc('móng tay giả', { batNghia: true, timNghia: async () => { throw new Error('khong nap duoc mo hinh'); } });
ca('lỗi mô hình → quay về khớp chữ (không ném lỗi)', !!raLoi && (raLoi.thucThe || []).length > 0);
ca('lỗi mô hình → không có thực thể nghĩa nào', !(raLoi.thucThe || []).some((e) => e.timBang === 'nghia'));
const raThieuChiMuc = await cuaVaoMoRong('móng tay giả', { thuMuc: path.join(REPO, 'data', 'thuc-the', 'KHONG-CO-THU-MUC'), batNghia: true });
ca('thiếu chỉ mục → không thêm thực thể nào, không ném lỗi', Array.isArray(raThieuChiMuc.thucThe));

// ---------- 7. Chỉ mục e5: đúng cấu hình, vector chuẩn hoá, tất định ----------
const idx = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'thuc-the', '39.e5.json'), 'utf8'));
ca('chỉ mục e5: mô hình Xenova/multilingual-e5-small, dtype q8', idx.moHinh === 'Xenova/multilingual-e5-small' && idx.dtype === 'q8', JSON.stringify([idx.moHinh, idx.dtype]));
ca('chỉ mục e5: pooling mean + normalize', idx.pooling === 'mean' && idx.normalize === true);
ca('chỉ mục e5: chiều 384', idx.chieu === 384, String(idx.chieu));
let lechNorm = 0; let soVec = 0;
for (const [, phan] of Object.entries(idx.the || {})) for (const v of (phan.vec || [])) {
  soVec += 1;
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  if (Math.abs(n - 1) > 0.02) lechNorm += 1;
}
ca(`chỉ mục e5: ${soVec} vector đều chuẩn hoá (|norm-1| ≤ 0,02)`, lechNorm === 0, `${lechNorm} lệch`);
const tenCo = Object.values(idx.the || {}).some((p) => (p.ten || []).length > 0);
ca('chỉ mục e5: có tên của thực thể (ten + tenKhac)', tenCo);

// ---------- 8. Câu hỏi được nhúng MỘT lần (không nhúng hai lần) ----------
// Bộ đếm đưa vào qua đường khâu tiêm `embedder` — không cần mô hình thật.
let soNhung = 0;
const demNhung = async () => { soNhung += 1; return new Array(384).fill(0.01); };
await cuaVaoMoRong('móng tay giả', { batNghia: true, embedder: demNhung });
ca('câu hỏi chỉ được nhúng MỘT lần', soNhung === 1, `nhúng ${soNhung} lần`);

// ---------- 9. Thực thể nghĩa được tra ở tệp .jsonl của CHÍNH NÓ ----------
// Thư mục giả có chương 39 và 40; thực thể nghĩa thuộc chương 40 → phải lấy thuoc/chot của chương 40.
const thuMucGia = fs.mkdtempSync(path.join(os.tmpdir(), 'm88-chuong-'));
const banGhiGia = (id, ten, nut) => JSON.stringify({
  id, ten, ngon: 'vi', nguon: `nhom:${nut}:ct:1`, quyTacTen: 'LUAT',
  dinhNghia: [`nhom:${nut}:ct:1#dinh-nghia`],
  thuoc: [{ nut: `bieu:${nut}`, cau: `nhom:${nut}:ct:1#dinh-nghia`, dieuKien: null }],
  tenKhac: [], chot: { ma: `${nut}9999` }, ghep: null,
});
fs.writeFileSync(path.join(thuMucGia, '39.jsonl'), banGhiGia('nhom:3900:ct:1#a', 'A', '3900'));
fs.writeFileSync(path.join(thuMucGia, '40.jsonl'), banGhiGia('nhom:4000:ct:1#b', 'B', '4000'));
const raChuong = await cuaVaoMoRong('cau hoi khong khop chu nao', {
  thuMuc: thuMucGia, batNghia: true,
  timNghia: async () => [{ id: 'nhom:4000:ct:1#b', ten: 'B', diem: 0.9, timBang: 'nghia', chuong: '40' }],
});
const eChuong = (raChuong.thucThe || [])[0];
ca('thực thể nghĩa của chương 40 lấy đúng thuoc/chot của chương 40',
  !!eChuong && eChuong.thuoc?.length === 1 && eChuong.thuoc[0].nut === 'bieu:4000' && eChuong.chot?.ma === '40009999',
  JSON.stringify({ thuoc: eChuong?.thuoc?.[0]?.nut || null, chot: eChuong?.chot?.ma || null }));
fs.rmSync(thuMucGia, { recursive: true, force: true });

console.log(`test-tri-thuc-tim-theo-nghia: ${dat}/${dat + truot} ca dat`);
process.exit(truot ? 1 : 0);
