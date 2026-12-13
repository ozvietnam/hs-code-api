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
const thucThe = (ten, nut, them = {}) => ({ ten, thuoc: nut.map((n) => ({ nut: n, cau: `${n}#1` })), ...them });
const giaTim = (bang) => async (q) => ({ thucThe: bang[q] || [] });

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

await test('5. tachBanChat: tách tên hàng, bộ phận và máy chủ; không lấy ô vật liệu hay ô công dụng làm tên', () => {
  assert.deepEqual(M.tachBanChat('Bánh sao / Thép không gỉ / Máy xúc đào'), { tenChinh: 'bánh sao', laBoPhan: true, mayChu: 'máy xúc đào' });
  assert.deepEqual(M.tachBanChat('Chân tăng chỉnh độ cao / thép hợp kim / bộ phận của máy khắc gỗ CNC'), { tenChinh: 'chân tăng chỉnh độ cao', laBoPhan: true, mayChu: 'máy khắc gỗ cnc' });
  const keo = M.tachBanChat('Kéo cắt tỉa lông mũi / sắt mạ / dùng trong gia đình');
  assert.equal(keo.tenChinh, 'kéo cắt tỉa lông mũi'); assert.equal(keo.laBoPhan, false); assert.equal(keo.mayChu, null);
  assert.equal(M.tachBanChat('Áo khoác ngoài nam / vải dệt thoi từ sợi nhân tạo / nam').tenChinh, 'áo khoác ngoài nam');
  assert.equal(M.tachBanChat('厨房冷水水龙头').tenChinh, null, 'chữ Hán: để Bước 0 lo');
});

await test('6. Luật 1: nhóm không có câu luật gọi tên hàng thì bị loại', async () => {
  const kq = await M.chungMinhRo({ ungVien4: ['8213', '8201', '1701'], tenHang: 'Kéo cắt', timTriThuc: giaTim({ 'kéo cắt': [thucThe('Kéo', ['bieu:8213'])] }) });
  assert.equal(kq.apDung, true);
  assert.deepEqual(kq.conLai, ['8213']);
  assert.deepEqual(kq.biLoai.map((x) => [x.ma4, x.buoc]), [['8201', 1], ['1701', 1]]);
  assert.equal(kq.bangChung['8213'].loai, 'TEN_HANG');
});

await test('7. Luật 2: nhiều nhóm cùng có bằng chứng thì đi thêm một bước, nhóm mất bằng chứng bị loại', async () => {
  const tim = giaTim({ 'kéo cắt': [thucThe('Kéo', ['bieu:8213', 'bieu:82130000']), thucThe('Kéo tỉa', ['bieu:8201'])] });
  const kq = await M.chungMinhRo({ ungVien4: ['8201', '8213', '1701'], tenHang: 'Kéo cắt', timTriThuc: tim });
  assert.deepEqual(kq.conLai, ['8213']);
  assert.deepEqual(kq.biLoai.find((x) => x.ma4 === '8201').buoc, 2);
});

await test('8. Ca ngược: không nhóm nào có bằng chứng thì giữ nguyên rổ; mọi nhóm đều chỉ có bằng chứng bậc 4 thì không loại ở bước 2', async () => {
  const khong = await M.chungMinhRo({ ungVien4: ['8213', '8201'], tenHang: 'Vật lạ', timTriThuc: giaTim({}) });
  assert.equal(khong.apDung, false); assert.deepEqual(khong.conLai, ['8213', '8201']); assert.deepEqual(khong.biLoai, []);
  const ngang = await M.chungMinhRo({ ungVien4: ['8213', '8201'], tenHang: 'Kéo cắt', timTriThuc: giaTim({ 'kéo cắt': [thucThe('A', ['bieu:8213']), thucThe('B', ['bieu:8201'])] }) });
  assert.deepEqual(ngang.conLai, ['8213', '8201']);
});

await test('9. Bằng chứng khớp nghĩa hoặc tên va chạm không được tính', async () => {
  const tim = giaTim({ 'kéo cắt': [thucThe('Kéo', ['bieu:8213'], { timBang: 'nghia' }), thucThe('Kéo', ['bieu:8201'], { vaCham: true })] });
  const kq = await M.chungMinhRo({ ungVien4: ['8213', '8201'], tenHang: 'Kéo cắt', timTriThuc: tim });
  assert.equal(kq.apDung, false);
});

await test('10. Luật 3 (bộ phận): tên máy chủ không là bằng chứng cho hàng; nơi nhận bộ phận lấy từ lời văn Biểu thuế', async () => {
  const tim = giaTim({ 'bánh sao': [thucThe('Bánh xích', ['bieu:8483', 'bieu:848390'])], 'máy xúc đào': [thucThe('Máy xúc', ['bieu:8429', 'bieu:842952'])] });
  const kq = await M.chungMinhRo({ ungVien4: ['8429', '8483', '1701'], tenHang: 'Bánh sao / Thép không gỉ / Máy xúc đào', timTriThuc: tim });
  assert.equal(kq.banChat.laBoPhan, true);
  assert.equal(kq.conLai.includes('8429'), false, 'nhóm máy chủ 8429 không có nút bộ phận: không phải bằng chứng cho bánh sao');
  assert.ok(kq.conLai.includes('8483'), 'bằng chứng theo tên hàng vẫn giữ');
  assert.ok(kq.conLai.includes('8431'), '8431 được thêm theo lời văn "Của máy thuộc nhóm 84.26, 84.29 hoặc 84.30"');
  assert.equal(kq.bangChung['8431'].loai, 'BO_PHAN_THEO_MAY_CHU');
  assert.equal(kq.bangChung['8431'].nhomMayChu, '8429');
  assert.ok(kq.themTuLuatBoPhan.includes('8431'));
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

await test('12. Bộ đi bậc: bật tuỳ chọn thì ca kéo cắt qua được bậc 4 về 8213, vết có trích và kiemVet đạt', async () => {
  const kq = await diBacPhanLoai(
    { tenHang: 'Kéo cắt tỉa lông mũi / sắt mạ / dùng trong gia đình' },
    { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false, kemGoiBaoVe: false, tuChungMinh: true },
  );
  assert.equal(kq.ketQuaTuChungMinh.apDung, true);
  assert.deepEqual(kq.ketQuaTuChungMinh.conLai, ['8213']);
  assert.equal(kq.nutHienTai, 'bieu:8213');
  assert.equal(kq.bacDaChungMinh, 4);
  assert.equal(kq.maChot, null, 'tự chứng minh không chốt mã');
  assert.equal(kq.vet[0].chon, 'bieu:8213');
  assert.equal(kq.kiemVet.dat, true);
});

await test('13. Chống treo máy: mô tả 40.000 từ lặp vẫn tách xong dưới 2 giây (luật 9 quy tắc 6b)', () => {
  for (const tu of ['của máy ', 'bộ phận ', 'dùng cho ', 'nhóm 84.25 đến ', 'a / ']) {
    const dai = tu.repeat(40000);
    const t0 = Date.now();
    M.tachBanChat(dai);
    M.tachBanChat(`Bánh sao / ${dai} / ${dai}`);
    M.rutNhomMayChuNeuRo(dai);
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `cụm "${tu.trim()}" mất ${ms} ms`);
  }
});

console.log(`test-tu-chung-minh: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
