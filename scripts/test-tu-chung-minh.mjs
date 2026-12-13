// scripts/test-tu-chung-minh.mjs — Kiểm lib/tri-thuc/tu-chung-minh.js (tự chứng minh ở bậc 4, bảng bộ phận theo bậc)
// và tuỳ chọn opts.tuChungMinh của bộ đi bậc. Tất định, 0 lượt LLM.
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const M = require('../lib/tri-thuc/tu-chung-minh');
const { diBacPhanLoai } = require('../lib/tri-thuc/bo-di-bac');

let passed = 0; let failed = 0;
async function test(ten, fn) {
  try { await fn(); passed += 1; console.log(`PASS ${ten}`); } catch (e) { failed += 1; console.log(`FAIL ${ten}: ${e.message}`); }
}
// Thực thể giả theo đúng dạng của lib/tri-thuc/thuc-the.js#cuaVaoMoRong: mỗi thực thể có khop[{ten, kieuKhop, lop}] và thuoc[{nut}].
const thucThe = (ten, kieuKhop, nut, them = {}) => ({ id: `gia:${ten}`, ten, khop: [{ ten, kieuKhop, lop: 'LUAT', laTenChinh: true }], thuoc: nut.map((n) => ({ nut: n, cau: `${n}#1` })), ...them });
const giaTra = (bang) => async (q) => ({ thucThe: bang[q] || [] });

await test('1. Bảng bộ phận: 8431 nhận bộ phận của máy nhóm 84.25 đến 84.30, trích nguyên văn', () => {
  const noi = M.noiNhanBoPhanCuaMayChu('8429');
  const n8431 = noi.find((x) => x.ma4 === '8431');
  assert.ok(n8431, 'phải có 8431');
  assert.match(n8431.trich, /84\.29/);
  assert.equal(noi.some((x) => x.ma4 === '8409'), false, '8409 chỉ cho động cơ 84.07, 84.08: không nhận bộ phận máy 84.29');
});

await test('2. Bảng bộ phận: 8503 cho 85.01, 8538 cho 85.36, 8708 cho 87.03; nhóm máy có nút "Bộ phận" tự nhận (8414)', () => {
  assert.ok(M.noiNhanBoPhanCuaMayChu('8501').some((x) => x.ma4 === '8503'));
  assert.ok(M.noiNhanBoPhanCuaMayChu('8536').some((x) => x.ma4 === '8538'));
  assert.ok(M.noiNhanBoPhanCuaMayChu('8703').some((x) => x.ma4 === '8708'));
  const n8414 = M.noiNhanBoPhanCuaMayChu('8414').find((x) => x.ma4 === '8414');
  assert.ok(n8414 && /^bieu:841490/.test(n8414.nut));
  assert.equal(M.noiNhanBoPhanCuaMayChu('8703').some((x) => x.ma4.startsWith('98')), false, 'không kéo Chương 98');
});

await test('3. Bảng bộ phận có mặt ở mọi bậc 4, 5, 6, 7, 8 số và mục nào cũng có trích', () => {
  const cm = M.chiMucBoPhan();
  const bac = new Set(cm.muc.map((x) => x.ma.length));
  for (const b of [4, 5, 6, 7, 8]) assert.ok(bac.has(b), `thiếu bậc ${b}`);
  assert.ok(cm.muc.every((x) => typeof x.trich === 'string' && x.trich.length > 0));
});

await test('4. rutNhomMayChuNeuRo: đọc dải "từ ... đến", danh sách "hoặc", bỏ phần sau chữ "trừ"', () => {
  assert.deepEqual(M.rutNhomMayChuNeuRo('Các bộ phận dùng cho các loại máy thuộc các nhóm từ 84.25 đến 84.27'), ['8425', '8426', '8427']);
  assert.deepEqual(M.rutNhomMayChuNeuRo('Bộ phận dùng với thiết bị thuộc nhóm 85.35, 85.36 hoặc 85.37.'), ['8535', '8536', '8537']);
  assert.deepEqual(M.rutNhomMayChuNeuRo('Ghế ngồi (trừ các loại thuộc nhóm 94.02), và bộ phận của chúng'), []);
});

await test('5. tachBanChat: tách tên hàng; chỉ coi là bộ phận khi mô tả nói rõ "bộ phận / linh kiện / phụ tùng"', () => {
  assert.deepEqual(M.tachBanChat('Chân tăng chỉnh độ cao / thép hợp kim / bộ phận của máy khắc gỗ CNC'), { tenChinh: 'chân tăng chỉnh độ cao', laBoPhan: true, mayChu: 'máy khắc gỗ cnc' });
  const banh = M.tachBanChat('Bánh sao / Thép không gỉ / Máy xúc đào');
  assert.equal(banh.tenChinh, 'bánh sao'); assert.equal(banh.laBoPhan, false, 'chỉ nêu tên máy thì chưa đủ để coi là bộ phận');
  const dau = M.tachBanChat('Dầu bôi trơn cho động cơ máy bay, hàm lượng dầu mỏ trên 70');
  assert.equal(dau.tenChinh, 'dầu bôi trơn'); assert.equal(dau.laBoPhan, false, 'dầu dùng cho động cơ không phải bộ phận');
  assert.equal(M.tachBanChat('Áo khoác ngoài nam / vải dệt thoi từ sợi nhân tạo / nam').tenChinh, 'áo khoác ngoài nam');
  assert.equal(M.tachBanChat('厨房冷水水龙头').tenChinh, null, 'chữ Hán: để Bước 0 lo');
});

await test('6. hangKhop: chỉ tính khi tên hàng đứng ở vị trí chính của tên thực thể / câu luật', () => {
  const k = (ten, kieuKhop, them = {}) => ({ ten, kieuKhop, lop: 'LUAT', ...them });
  assert.equal(M.hangKhop(k('Đồng hồ đeo tay', 'TRUNG'), 'đồng hồ đeo tay').hang, 'MANH');
  assert.equal(M.hangKhop(k('Kéo cắt', 'NAM_TRONG_CAU'), 'kéo cắt tỉa lông mũi').hang, 'DAU', 'tên thực thể là phần đầu của tên hàng');
  assert.equal(M.hangKhop(k('Bộ điều khiển', 'NAM_TRONG_CAU'), 'vỏ khung bộ điều khiển'), null, 'tên thực thể ở đuôi tên hàng: không tính');
  assert.equal(M.hangKhop(k('Xe máy điện', 'NAM_TRONG_CAU'), 'bộ chống trộm xe máy điện'), null);
  assert.equal(M.hangKhop(k('Đồng hồ đeo tay, đồng hồ bỏ túi và các loại đồng hồ cá nhân khác > Loại khác', 'CHUA_CUM'), 'đồng hồ đeo tay').doan, 0, 'trọn một mục liệt kê, ở đoạn cấp nhóm');
  assert.equal(M.hangKhop(k('Móc cài, khóa có chốt, bằng kim loại cơ bản, dùng cho quần áo, giày dép, đồng hồ đeo tay, sách', 'CHUA_CUM'), 'đồng hồ đeo tay'), null, 'đứng sau "dùng cho": không tính');
  assert.equal(M.hangKhop(k('Thùng rác có nắp', 'CHUA_CUM'), 'thùng rác'), null, 'thực thể là loại hẹp hơn: không tính');
  assert.equal(M.hangKhop(k('Thép không gỉ ở dạng thỏi đúc; bán thành phẩm của thép không gỉ', 'CHUA_CUM'), 'bán thành phẩm'), null);
  assert.equal(M.hangKhop(k('Kéo', 'TRUNG', { vaCham: true }), 'kéo'), null, 'tên va chạm: không tính');
});

await test('7. Bằng chứng theo tên CHỈ GHI NHẬN: nhóm không có bằng chứng KHÔNG bị loại', async () => {
  const tra = giaTra({ 'kéo cắt': [thucThe('Kéo cắt', 'TRUNG', ['bieu:8213', 'bieu:82130000'])] });
  const kq = await M.chungMinhRo({ ungVien4: ['8213', '8201', '1701'], tenHang: 'Kéo cắt', timThucThe: tra });
  assert.deepEqual(kq.conLai, ['8213', '8201', '1701'], 'không loại nhóm nào vì thiếu bằng chứng tên');
  assert.deepEqual(kq.biLoai, []);
  assert.equal(kq.apDung, false);
  assert.deepEqual(kq.coBangChung, ['8213']);
  assert.equal(kq.bangChung['8213'].hang, 'MANH');
  assert.equal(kq.bangChung['8213'].sau, 8);
});

await test('8. Phản chứng vật liệu: hàng nhựa thì loại nhóm mà tên nhóm ghi "bằng sắt hoặc thép" / "bằng gỗ", kèm trích', async () => {
  const kq = await M.chungMinhRo({ ungVien4: ['7326', '3926', '4421', '8543'], tenHang: 'Bẫy chuột / Nhựa / Bẫy chuột', timThucThe: giaTra({}) });
  assert.equal(kq.apDung, true);
  assert.deepEqual(kq.conLai, ['3926', '8543']);
  assert.deepEqual(kq.biLoai.map((x) => x.ma4).sort(), ['4421', '7326']);
  assert.ok(kq.biLoai.every((x) => x.buoc === 0 && /bằng/.test(x.trich) && /^bieu:\d{4}$/.test(x.cau)));
});

await test('9. Phản chứng vật liệu, các ca ngược: không nói rõ vật liệu, hàng nhiều vật liệu, vật liệu dễ nhầm, mô tả còn nêu thành phần', async () => {
  const ro = ['7326', '3926', '4421'];
  const chay = async (ten) => (await M.chungMinhRo({ ungVien4: ro, tenHang: ten, timThucThe: giaTra({}) })).biLoai.map((x) => x.ma4);
  assert.deepEqual(await chay('Bẫy chuột / None / Bẫy chuột'), [], 'không nói vật liệu thì không loại');
  assert.deepEqual(await chay('Bộ nồi / thép không gỉ, tay cầm nhựa / đồ dùng nhà bếp'), ['4421'], 'thép + nhựa: chỉ loại nhóm gỗ');
  assert.deepEqual(await chay('Gặm nướu cho trẻ em / cao su silicone / trẻ mọc răng'), [], 'silicone dễ nhầm họ: không loại');
  assert.deepEqual(await chay('Sào rút / sợi thủy tinh / hái hoa quả'), [], 'sợi thủy tinh dễ nhầm họ: không loại');
  assert.deepEqual(await chay('Miếng đệm bằng vải không dệt, mã 3970K — sản phẩm đi từ polydimethylsiloxane, loại xốp'), [], 'mô tả còn nêu chất cấu tạo: để người đọc');
  assert.equal(M.traiVatLieu('9002', new Set(['NHOM'])), null, '9002 ghi "bằng vật liệu bất kỳ ... trừ loại bằng thủy tinh": không ràng buộc vật liệu');
  assert.equal(M.traiVatLieu('8481', new Set(['NHUA'])), null, 'tên nhóm không nêu vật liệu thì không bác');
});

await test('10. Hàng nói rõ là bộ phận: thêm nơi nhận bộ phận theo lời văn Biểu thuế, không loại nhóm nào', async () => {
  const tra = giaTra({ 'máy xúc đào': [thucThe('Máy xúc đào', 'TRUNG', ['bieu:8429', 'bieu:842952'])] });
  const kq = await M.chungMinhRo({ ungVien4: ['8429', '8483', '1701'], tenHang: 'Bánh sao / Thép không gỉ / phụ tùng máy xúc đào', timThucThe: tra });
  assert.equal(kq.banChat.laBoPhan, true);
  assert.equal(kq.banChat.mayChu, 'máy xúc đào');
  assert.ok(kq.conLai.includes('8431'), '8431 được thêm theo lời văn "Của máy thuộc nhóm 84.26, 84.29 hoặc 84.30"');
  assert.ok(['8429', '8483', '1701'].every((m) => kq.conLai.includes(m)), 'không loại nhóm nào');
  assert.equal(kq.bangChung['8431'].loai, 'BO_PHAN_THEO_MAY_CHU');
  assert.equal(kq.bangChung['8431'].nhomMayChu, '8429');
});

await test('11. Bộ đi bậc: tắt tuỳ chọn thì kết quả y như cũ (không có khoá ketQuaTuChungMinh)', async () => {
  const ten = 'Kéo cắt tỉa lông mũi / sắt mạ / dùng trong gia đình';
  const o = { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false };
  const tat = await diBacPhanLoai({ tenHang: ten }, o);
  const tatRo = await diBacPhanLoai({ tenHang: ten }, { ...o, tuChungMinh: false });
  assert.equal(Object.hasOwn(tat, 'ketQuaTuChungMinh'), false);
  assert.equal(JSON.stringify(tat), JSON.stringify(tatRo));
  assert.equal(tat.lyDoDung, 'DUNG_HOI_DAU_BANG_BAC_4');
});

await test('12. Bộ đi bậc: bật tuỳ chọn thì chỉ nhóm trái vật liệu bị loại, nhóm đúng vẫn còn, không chốt mã', async () => {
  const o = { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false };
  const tat = await diBacPhanLoai({ tenHang: 'Bẫy chuột / Nhựa / Bẫy chuột' }, o);
  const bat = await diBacPhanLoai({ tenHang: 'Bẫy chuột / Nhựa / Bẫy chuột' }, { ...o, tuChungMinh: true });
  const cm = bat.ketQuaTuChungMinh;
  assert.equal(cm.apDung, true);
  assert.ok(cm.biLoai.length >= 1 && cm.biLoai.every((x) => x.buoc === 0), 'chỉ loại bằng phản chứng vật liệu');
  assert.ok(cm.biLoai.some((x) => x.ma4 === '7326'), 'nhóm sắt thép 7326 bị loại vì hàng bằng nhựa');
  assert.ok(cm.conLai.includes('3926'), 'nhóm đúng 3926 vẫn còn');
  assert.equal(cm.conLai.length + cm.biLoai.length, cm.roTruoc.length);
  assert.ok((bat.ungVienConSong || []).length < (tat.ungVienConSong || []).length, 'danh sách còn sống ngắn lại');
  assert.ok((bat.ungVienConSong || []).includes('3926'));
  assert.equal(bat.maChot, null, 'không chốt mã');
});

await test('13. Chống treo máy: mô tả 40.000 từ lặp vẫn tách xong dưới 2 giây (luật 9 quy tắc 6b)', () => {
  for (const tu of ['của máy ', 'bộ phận ', 'dùng cho ', 'nhóm 84.25 đến ', 'a / ']) {
    const dai = tu.repeat(40000);
    const t0 = Date.now();
    M.tachBanChat(dai);
    M.tachBanChat(`Bánh sao / ${dai} / ${dai}`);
    M.vatLieuNoiRo(`Bánh sao bằng ${dai}`);
    M.hangKhop({ ten: dai, kieuKhop: 'CHUA_CUM' }, tu.trim());
    M.rutNhomMayChuNeuRo(dai);
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `cụm "${tu.trim()}" mất ${ms} ms`);
  }
});

console.log(`test-tu-chung-minh: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
