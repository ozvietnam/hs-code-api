// scripts/test-cac-truong-hop.mjs — Kiểm lib/tri-thuc/cac-truong-hop.js (vòng quay lại Bước 0, bảng các trường hợp) và cửa
// GET /api/search?che_do=truong_hop. Tất định, 0 lượt LLM.
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { lapCacTruongHop, cacCachDoc, TRAN_KICH_THUOC } = require('../lib/tri-thuc/cac-truong-hop');

let passed = 0; let failed = 0;
async function test(ten, fn) {
  try { await fn(); passed += 1; console.log(`PASS ${ten}`); } catch (e) { failed += 1; console.log(`FAIL ${ten}: ${e.message}`); }
}
const khongThucThe = async () => ({ thucThe: [] });

await test('1. cacCachDoc khuôn ERP ba ô: nguyên văn, tên khai, tên + công dụng, tên + vật liệu; không trùng câu', () => {
  const ds = cacCachDoc('Bộ nồi / thép không gỉ / đồ dùng nhà bếp');
  assert.deepEqual(ds.map((x) => x.ten), ['NGUYEN_VAN', 'TEN_KHAI', 'CONG_DUNG', 'VAT_LIEU']);
  assert.equal(ds[1].cauTim, 'bộ nồi');
  assert.equal(ds[2].cauTim, 'bộ nồi đồ dùng nhà bếp');
  assert.equal(ds[3].cauTim, 'bộ nồi bằng thép không gỉ');
  assert.equal(new Set(ds.map((x) => x.cauTim)).size, ds.length);
});

await test('2. cacCachDoc mô tả thông báo phân loại: bản chất sau dấu gạch và tên khác trong ngoặc là hai cách đọc riêng', () => {
  const ds = cacCachDoc('Sáp thực vật (chiết xuất từ dầu cọ) — este của các axit béo với glycerol, dạng rắn');
  const theo = Object.fromEntries(ds.map((x) => [x.ten, x.cauTim]));
  assert.equal(theo.TEN_KHAI, 'sáp thực vật');
  assert.equal(theo.BAN_CHAT, 'este của các axit béo với glycerol');
  assert.equal(theo.TEN_KHAC, 'chiết xuất từ dầu cọ');
  assert.ok(ds.length <= 8);
  assert.deepEqual(cacCachDoc(''), []);
});

await test('3. Vòng quay lại Bước 0: mỗi cách đọc là một vòng, vòng nào cũng ghi "chưa quyết, quay lại", trạng thái cuối CHUA_QUYET', async () => {
  const daGoi = [];
  const kq = await lapCacTruongHop('Bộ nồi / thép không gỉ / đồ dùng nhà bếp', { timRo: async (q) => { daGoi.push(q); return ['7323', '7615']; }, timThucThe: khongThucThe });
  assert.equal(kq.trangThai, 'CHUA_QUYET');
  assert.deepEqual(kq.vong.map((v) => v.cachDoc), ['NGUYEN_VAN', 'TEN_KHAI', 'CONG_DUNG', 'VAT_LIEU']);
  assert.ok(kq.vong.every((v) => v.sauVong === 'CHUA_QUYET_QUAY_LAI_BUOC_0'));
  assert.equal(daGoi.length, 4, 'mỗi cách đọc tìm lại một lần');
  assert.deepEqual(kq.vong[0].nhomMoi, ['7323', '7615']);
  assert.deepEqual(kq.vong[1].nhomMoi, []);
});

await test('4. Thống kê: nhóm được nhiều cách đọc cùng tìm ra xếp trên nhóm chỉ một cách đọc thấy, kể cả khi cách đó xếp nó đầu', async () => {
  const bang = { 0: ['1111', '7323'], 1: ['7323', '2222'], 2: ['7323'], 3: ['3333', '7323'] };
  let i = 0;
  const kq = await lapCacTruongHop('Bộ nồi / thép không gỉ / đồ dùng nhà bếp', { timRo: async () => bang[i++], timThucThe: khongThucThe });
  assert.equal(kq.truongHop[0].ma4, '7323');
  assert.equal(kq.truongHop[0].soCachDoc, 4);
  assert.deepEqual(kq.truongHop[0].thay.map((t) => t.hang), [2, 1, 1, 2]);
  assert.equal(kq.thongKe.soCachDoc, 4);
});

await test('5. Không làm mất cái đã có: 10 nhóm đầu của cách đọc thứ nhất luôn có mặt dù 30 nhóm khác được điểm cao hơn', async () => {
  const cu = ['8201', '8202', '8203', '8204', '8205', '8206', '8207', '8208', '8209', '8210'];
  const khac = Array.from({ length: 15 }, (_, k) => String(7301 + k));
  let i = 0;
  const kq = await lapCacTruongHop('Bộ nồi / thép không gỉ / đồ dùng nhà bếp', { timRo: async () => (i++ === 0 ? cu : khac), timThucThe: khongThucThe });
  const tra = kq.truongHop.map((x) => x.ma4);
  assert.ok(cu.every((m) => tra.includes(m)), `thiếu ${cu.filter((m) => !tra.includes(m)).join(',')}`);
  assert.ok(tra.length <= 20);
});

await test('6. Nhóm trái vật liệu khách nói rõ được tách ra biBac kèm câu luật; hàng nhiều vật liệu thì không bác', async () => {
  const tim = async () => ['7326', '3926', '4421'];
  const nhua = await lapCacTruongHop('Bẫy chuột / Nhựa / Bẫy chuột', { timRo: tim, timThucThe: khongThucThe });
  assert.deepEqual(nhua.biBac.map((x) => x.ma4).sort(), ['4421', '7326']);
  assert.ok(nhua.biBac.every((x) => /^bieu:\d{4}$/.test(x.cau)));
  assert.deepEqual(nhua.truongHop.map((x) => x.ma4), ['3926']);
  const haiVatLieu = await lapCacTruongHop('Bộ nồi / thép không gỉ, tay cầm nhựa / đồ dùng nhà bếp', { timRo: async () => ['7323', '3924'], timThucThe: khongThucThe });
  assert.deepEqual(haiVatLieu.biBac, []);
});

await test('7. Hàng nói rõ là bộ phận: nơi nhận bộ phận theo lời văn Biểu thuế thành một vòng BO_PHAN, có trích', async () => {
  const timThucThe = async (q) => ({ thucThe: q === 'máy xúc đào' ? [{ id: 'gia', ten: 'Máy xúc đào', khop: [{ ten: 'Máy xúc đào', kieuKhop: 'TRUNG', lop: 'LUAT' }], thuoc: [{ nut: 'bieu:8429' }] }] : [] });
  const kq = await lapCacTruongHop('Bánh sao / Thép không gỉ / phụ tùng máy xúc đào', { timRo: async () => ['8483'], timThucThe });
  const v = kq.vong.find((x) => x.cachDoc === 'BO_PHAN');
  assert.ok(v && v.nhomMoi.includes('8431'));
  const th = kq.truongHop.find((x) => x.ma4 === '8431');
  assert.equal(th.noiNhanBoPhan.nhomMayChu, '8429');
  assert.match(th.noiNhanBoPhan.trich, /84\.29/);
});

await test('8. Gói trả về không vượt trần 8 KB dù rổ rất lớn, và không bớt 10 nhóm đầu của cách đọc thứ nhất', async () => {
  const lon = Array.from({ length: 60 }, (_, k) => String(8401 + k));
  let i = 0;
  const kq = await lapCacTruongHop('Bộ nồi / thép không gỉ / đồ dùng nhà bếp', { timRo: async () => lon.slice(i++ * 10, i * 10 + 15), timThucThe: khongThucThe });
  assert.ok(kq.kichThuoc <= TRAN_KICH_THUOC, `kích thước ${kq.kichThuoc}`);
  const tra = kq.truongHop.map((x) => x.ma4);
  assert.ok(lon.slice(0, 10).every((m) => tra.includes(m)));
});

await test('9. Chạy thật, không LLM: bẫy chuột bằng nhựa ra 3926 đứng đầu, 7326 bị bác, có câu luật gọi tên hàng', async () => {
  const kq = await lapCacTruongHop('Bẫy chuột / Nhựa / Bẫy chuột');
  assert.equal(kq.cheDo, 'truong_hop');
  assert.equal(kq.truongHop[0].ma4, '3926');
  assert.ok(kq.truongHop[0].soCachDoc >= 3);
  assert.ok(kq.biBac.some((x) => x.ma4 === '7326'));
  assert.ok(kq.kichThuoc <= TRAN_KICH_THUOC);
});

await test('10. Cửa GET /api/search?che_do=truong_hop trả bảng các trường hợp; cách gọi cũ không đổi dạng', async () => {
  const handler = require('../api/search.js');
  const goi = (query) => new Promise((xong) => {
    const res = { _ma: 200, setHeader() {}, getHeader() {}, status(m) { this._ma = m; return this; }, json(o) { xong({ ma: this._ma, than: o }); }, end() { xong({ ma: this._ma, than: null }); } };
    handler({ method: 'GET', query, headers: {}, url: '/api/search' }, res);
  });
  const moi = await goi({ q: 'Bẫy chuột / Nhựa / Bẫy chuột', che_do: 'truong_hop' });
  assert.equal(moi.ma, 200);
  assert.equal(moi.than.cheDo, 'truong_hop');
  assert.equal(moi.than.trangThai, 'CHUA_QUYET');
  assert.ok(Array.isArray(moi.than.truongHop) && moi.than.truongHop.length >= 1);
  const cu = await goi({ q: 'bẫy chuột' });
  assert.equal(cu.ma, 200);
  assert.equal(Object.hasOwn(cu.than, 'truongHop'), false, 'cách gọi cũ không có khoá mới');
});

await test('11. Chống treo máy: mô tả 40.000 từ lặp vẫn tách cách đọc dưới 2 giây (luật 9 quy tắc 6b)', () => {
  for (const tu of ['của máy ', 'dùng để ', 'bằng ', '( a, ', ' — ', 'a / ']) {
    const t0 = Date.now();
    cacCachDoc(tu.repeat(40000));
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `cụm "${tu.trim()}" mất ${ms} ms`);
  }
});

console.log(`test-cac-truong-hop: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
