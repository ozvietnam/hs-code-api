// scripts/test-cac-truong-hop.mjs — Kiểm lib/tri-thuc/cac-truong-hop.js (vòng quay lại Bước 0, bảng các trường hợp) và cửa
// GET /api/search?che_do=truong_hop. Tất định, 0 lượt LLM.
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { lapCacTruongHop, cacCachDoc, nhomConLaiCuaChuong, TRAN_KICH_THUOC } = require('../lib/tri-thuc/cac-truong-hop');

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

await test('1b. từ điển Bước 0 khớp một cụm nằm trong tên: thêm một cách đọc TU_DIEN, lời khách vẫn được tìm nguyên văn', () => {
  const ds = cacCachDoc('Khăn lau giày da');
  assert.equal(ds[0].ten, 'NGUYEN_VAN');
  assert.equal(ds[0].cauTim, 'khăn lau giày da');
  const td = ds.find((x) => x.ten === 'TU_DIEN');
  assert.ok(td && /giày/.test(td.cauTim) && td.cauTim !== ds[0].cauTim, JSON.stringify(ds));
  assert.ok(!cacCachDoc('Bộ nồi / thép không gỉ / đồ dùng nhà bếp').some((x) => x.ten === 'TU_DIEN'));
});

await test('1c. tên tiếng Trung: câu của từ điển không làm mất phần chữ đọc được của lời khách', async () => {
  const kq = JSON.stringify(await lapCacTruongHop('高跟鞋面料PU革', { soTraVe: 20 }));
  assert.ok(kq.includes('5903'), 'vải tráng PU làm giày phải còn nhóm 5903');
  assert.ok(kq.includes('640'), 'cách đọc của từ điển vẫn có mặt');
});

await test('1d. năm nhóm đọc đầu (cửa sổ chọn câu hỏi cho khách) xếp theo lời khách; nhóm do từ điển đẩy lên đứng sau, không chiếm chỗ', async () => {
  const td = (await lapCacTruongHop('Bàn chải giày da lộn', { soTraVe: 20 }));
  assert.ok(td.vong.some((v) => v.cachDoc === 'TU_DIEN'), 'ca thử cần từ điển có khớp');
  assert.ok(td.thuTuDoc.slice(0, 5).includes('9603'), `bàn chải phải còn trong năm nhóm đầu: ${td.thuTuDoc.slice(0, 8)}`);
  assert.ok(!td.thuTuDoc.slice(0, 5).includes('6404') && td.thuTuDoc.includes('6404'), `giày do từ điển đưa lên đứng sau: ${td.thuTuDoc.slice(0, 8)}`);
});

const bang5 = (kq) => kq.truongHop.slice(0, 5).map((x) => x.ma4);

await test('1e. tên chung không nói cách dệt: máy không ghi hộ khách một phía, cửa sổ còn cả nhóm dệt kim (61.04) và nhóm dệt thoi (62.04)', async () => {
  for (const ten of ['女式短款半身裙，面料：梭织，聚酯纤维', '女式短款半身裙，面料：针织，聚酯纤维', 'women denim skirt']) {
    const kq = await lapCacTruongHop(ten);
    const cau = (kq.vong.find((v) => v.cachDoc === 'TU_DIEN') || {}).cauTim;
    assert.ok(cau && !/dệt/.test(cau), `${ten}: ${cau}`);
    for (const m of ['6104', '6204']) assert.ok(kq.thuTuDoc.slice(0, 5).includes(m), `${ten} thiếu ${m}: ${kq.thuTuDoc.slice(0, 8)}`);
  }
});

await test('1f. thêm chữ thường gặp sau tên hàng thì nhóm đúng vẫn trong năm dòng đầu của bảng; điểm trong bảng giảm dần', async () => {
  for (const [ten, nhom] of [['Mỏ lết cầm tay', '8204'], ['Nhôm tấm chống trượt', '7606'], ['Dây đai siết inox', '7326'], ['Bốt cổ ngắn nữ da PU', '6402'], ['Giày bảo hộ mũi thép', '6403'], ['Giày bảo hộ mũi thép chống đinh', '6403'], ['Giày bảo hộ mũ da bò, mũi thép', '6403']]) {
    for (const duoi of ['', ' màu đen, hàng mới']) {
      const kq = await lapCacTruongHop(ten + duoi);
      assert.ok(bang5(kq).includes(nhom), `${ten + duoi}: ${bang5(kq)}`);
      assert.ok(kq.truongHop.every((x, i) => !i || x.diem <= kq.truongHop[i - 1].diem), ten + duoi);
    }
  }
  // Tên chung có nguyên văn ở nhiều nhóm của biểu thuế ("vải dệt thoi", "áo sơ mi nam") không nằm trong từ điển: chữ khách viết thêm mới quyết.
  const ao = bang5(await lapCacTruongHop('Áo sơ mi nam dài tay vải kate')).slice(0, 2); assert.ok(ao.includes('6205'), String(ao));
  assert.equal(bang5(await lapCacTruongHop('Vải dệt thoi cotton 120gsm'))[0], '5208');
});

await test('1g. tên viết hoa đọc như viết thường; tên mở đầu bằng một cụm của từ điển vẫn theo lời khách; tên tiếng Trung thì câu từ điển là bản dịch', async () => {
  const [thuong, hoa] = [await lapCacTruongHop('giày bảo hộ mũi thép'), await lapCacTruongHop('GIÀY BẢO HỘ MŨI THÉP')];
  assert.deepEqual([bang5(hoa), hoa.thuTuDoc], [bang5(thuong), thuong.thuTuDoc]);
  assert.equal((await lapCacTruongHop('Claw hammer toy for kids')).thuTuDoc[0], '9503');
  // Khách chỉ gõ chữ Hán: câu của từ điển phải tới cả phễu (vợt cầu lông còn 95.03) lẫn hồ sơ chữ (váy nữ: cả cửa sổ là quần áo).
  const vot = (await lapCacTruongHop('羽毛球拍')).thuTuDoc.slice(0, 5);
  assert.ok(vot[0] === '9506' && vot.includes('9503'), String(vot));
  const vay = (await lapCacTruongHop('女士针织连衣裙')).thuTuDoc.slice(0, 5);
  assert.ok(vay[0] === '6104' && vay.every((m) => /^6[12]/.test(m)), String(vay));
  // Bỏ chữ chỉ cách dệt khỏi mục thì mục vẫn phải đúng món: áo len cài khuy, đồ lót giữ nhiệt, quần gen.
  for (const [ten, nhom] of [['羊绒开衫', '6110'], ['保暖内衣套装', '6107'], ['高腰塑身收腹裤', '6212']]) assert.equal(bang5(await lapCacTruongHop(ten))[0], nhom, ten);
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
  // Nhóm phễu đã thấy mà trái vật liệu (không có khoá `tu`); nhóm còn lại và nhóm theo hồ sơ bị bác mang khoá `tu`.
  assert.deepEqual(nhua.biBac.filter((x) => !x.tu).map((x) => x.ma4).sort(), ['4421', '7326']);
  assert.ok(nhua.biBac.filter((x) => x.tu).every((x) => ['NHOM_CON_LAI', 'HO_SO', 'VE', 'LUAT_CHUONG'].includes(x.tu) && x.lyDo));
  assert.ok(nhua.biBac.every((x) => /^bieu:\d{4}$/.test(x.cau)));
  assert.deepEqual(nhua.truongHop.map((x) => x.ma4), ['3926']);
  const haiVatLieu = await lapCacTruongHop('Bộ nồi / thép không gỉ, tay cầm nhựa / đồ dùng nhà bếp', { timRo: async () => ['7323', '3924'], timThucThe: khongThucThe });
  assert.deepEqual(haiVatLieu.biBac.filter((x) => !x.tu), []);
  assert.ok(!haiVatLieu.biBac.some((x) => ['7323', '3924'].includes(x.ma4)), 'hàng hai vật liệu: nhóm của cả hai vật liệu đều không bị bác');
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

await test('12. Nhóm "còn lại" của chương rút từ chữ tên nhóm: 21.06, 38.24, 73.26, 84.79, 85.43, 39.26; Chương 98 không có', () => {
  for (const [ch, ma] of [['21', '2106'], ['38', '3824'], ['73', '7326'], ['84', '8479'], ['85', '8543'], ['39', '3926']]) {
    assert.ok(nhomConLaiCuaChuong(ch).includes(ma), `chương ${ch} thiếu ${ma}: ${nhomConLaiCuaChuong(ch)}`);
  }
  assert.deepEqual(nhomConLaiCuaChuong('98'), []);
  assert.deepEqual(nhomConLaiCuaChuong(21), nhomConLaiCuaChuong('21'), 'nhận cả số lẫn chuỗi');
  assert.ok(nhomConLaiCuaChuong('73').every((m) => /^73\d{2}$/.test(m)));
});

await test('13. Lưới giữ: nhóm đã thấy, nhóm còn lại của chương có mặt, nhóm theo hồ sơ chữ, chương cần giữ; không trùng, không mất, dưới trần', async () => {
  for (const q of ['Chất phụ gia ADDICTIVE TI dùng trong sản xuất nhựa', 'Bẫy chuột / Nhựa / Bẫy chuột', 'Thực phẩm bảo vệ sức khỏe dạng viên nang']) {
    const r = await lapCacTruongHop(q);
    const t1 = r.truongHop.map((x) => x.ma4);
    assert.ok(Array.isArray(r.nhomDaThay) && Array.isArray(r.nhomConLai) && Array.isArray(r.chuongGiu), 'đủ ba khoá lưới');
    assert.ok(Array.isArray(r.nhomTheoHoSo), 'có khoá nhomTheoHoSo');
    const tat = [...t1, ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe];
    assert.equal(new Set(tat).size, tat.length, `${q}: một nhóm nằm ở hai tầng`);
    assert.ok(tat.every((m) => /^\d{4}$/.test(m)));
    const bac = new Set(r.biBac.map((x) => x.ma4));
    assert.ok(tat.every((m) => !bac.has(m)), 'nhóm đã bị bác không nằm trong lưới');
    // mọi nhóm phễu đã thấy đều còn ở tầng 1, ở nhomDaThay, hoặc ở biBac: không nhóm nào biến mất
    assert.equal(t1.length + r.nhomDaThay.length + r.biBac.filter((x) => !x.tu).length, r.thongKe.soNhomDaThay, `${q}: có nhóm đã thấy bị rơi`);
    assert.ok(Array.isArray(r.nhomTheoVe) && r.thongKe.soNhomTheoVe === r.nhomTheoVe.length, 'có khoá nhomTheoVe');
    // nhóm còn lại đúng là của các chương có mặt ở tầng 1
    const chuongT1 = new Set(t1.map((m) => m.slice(0, 2)));
    assert.ok(r.nhomConLai.every((m) => chuongT1.has(m.slice(0, 2)) && nhomConLaiCuaChuong(m.slice(0, 2)).includes(m)));
    for (const c of chuongT1) for (const m of nhomConLaiCuaChuong(c)) assert.ok(tat.includes(m) || bac.has(m), `${q}: nhóm còn lại ${m} của chương ${c} không được giữ`);
    // chương: phần đầu theo hồ sơ chữ (giảm dần theo diemHoSo), phần sau là chương chỉ phễu thấy (giảm dần theo diem); phủ mọi chương của nhóm đã thấy
    const dauHs = r.chuongGiu.filter((c) => typeof c.diemHoSo === 'number');
    const sauPheu = r.chuongGiu.filter((c) => typeof c.diemHoSo !== 'number' && c.tu !== 'VE' && c.tu !== 'LOAI_SANG');
    const cuoiVe = r.chuongGiu.filter((c) => c.tu === 'VE');
    const cuoiLuat = r.chuongGiu.filter((c) => c.tu === 'LOAI_SANG');
    assert.deepEqual(r.chuongGiu, [...dauHs, ...sauPheu, ...cuoiVe, ...cuoiLuat], 'chương theo hồ sơ đứng trước, chương từng vế và chương loại trừ đứng cuối');
    assert.ok(dauHs.every((c, i) => i === 0 || dauHs[i - 1].diemHoSo >= c.diemHoSo) && sauPheu.every((c, i) => i === 0 || sauPheu[i - 1].diem >= c.diem));
    const chuongGiu = new Set(r.chuongGiu.map((c) => c.ma2));
    assert.ok([...t1, ...r.nhomDaThay].every((m) => chuongGiu.has(m.slice(0, 2))));
    assert.equal(r.thongKe.soNhomGiu, tat.length);
    assert.ok(r.kichThuoc <= TRAN_KICH_THUOC, `${q}: gói ${r.kichThuoc} byte vượt trần`);
    assert.ok(r.huongDan.includes('nhomConLai'));
  }
});

await test('14. Hàng hoá chất gọi theo công dụng: nhóm còn lại 38.24 luôn được giữ khi Chương 38 có mặt', async () => {
  const r = await lapCacTruongHop('Chế phẩm chống ăn mòn dùng cho hệ thống làm mát, dạng lỏng');
  const tat = [...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai];
  assert.ok(r.truongHop.some((x) => x.ma4.startsWith('38')), 'tiền đề: Chương 38 có mặt ở tầng 1');
  assert.ok(tat.includes('3824'), `3824 không được giữ: ${tat.join(',')}`);
});

await test('15. Gói không vượt trần 8 KB kể cả khi rất nhiều nhóm bị bác và mô tả rất dài; không nhóm nào rơi khỏi lưới', async () => {
  // Hàng ghi rõ vật liệu nhựa mà phễu trả toàn nhóm kim loại, gỗ, giấy: gần như cả rổ sang phần bị bác.
  const nhieu = ['7326', '7323', '7318', '7308', '7310', '7315', '7325', '7616', '7615', '7610', '7419', '7418', '4421', '4419', '4420', '4418', '4823', '4819', '7013', '7020', '6914', '6912', '4016', '8302', '8306', '8309', '3926', '3924', '3923', '3925'];
  const moTa = `Khay đựng đồ / Nhựa / ${'dùng trong nhà bếp, loại có nắp, nhiều ngăn, màu trắng, '.repeat(20)}`;
  const r = await lapCacTruongHop(moTa, { timRo: async () => nhieu, timThucThe: khongThucThe });
  assert.ok(r.kichThuoc <= TRAN_KICH_THUOC, `gói ${r.kichThuoc} byte`);
  assert.equal(r.kichThuoc, Buffer.byteLength(JSON.stringify(r)) - Buffer.byteLength(`,"kichThuoc":${r.kichThuoc}`), 'kichThuoc là cỡ gói trước khi gắn chính nó');
  const giu = new Set([...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe, ...r.biBac.map((x) => x.ma4)]);
  for (const m of nhieu) assert.ok(giu.has(m), `nhóm ${m} biến mất khỏi cả lưới lẫn phần bị bác`);
  assert.ok(r.biBac.length >= 10, 'tiền đề: nhiều nhóm bị bác');
  assert.ok(r.biBac.every((x) => x.ma4 && x.lyDo));
  assert.equal(r.thongKe.soNhomTraVe, r.truongHop.length);
});

await test('16. Thứ tự đọc (chương trước, nhóm sau): thuTuDoc không trùng, nằm trọn trong lưới, không chứa nhóm bị bác; nhóm đầu bảng luôn trong 3 nhóm đọc đầu', async () => {
  for (const q of ['Bẫy chuột / Nhựa / Bẫy chuột', 'Thức ăn bổ sung cho lợn - premix vitamin', 'Vải dệt kim từ polyester, định lượng 180 g/m2']) {
    const r = await lapCacTruongHop(q);
    const luoi = [...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe];
    assert.ok(Array.isArray(r.thuTuDoc) && r.thuTuDoc.length > 0 && r.thuTuDoc.length <= 40, `${q}: thuTuDoc dài ${r.thuTuDoc && r.thuTuDoc.length}`);
    assert.equal(r.thuTuDoc.length, Math.min(40, luoi.length), `${q}: thuTuDoc phải lấy đủ 40 nhóm khi lưới còn nhóm`);
    assert.equal(new Set(r.thuTuDoc).size, r.thuTuDoc.length, `${q}: thuTuDoc trùng nhóm`);
    assert.ok(r.thuTuDoc.every((m) => luoi.includes(m)), `${q}: thuTuDoc có nhóm ngoài lưới`);
    const bac = new Set(r.biBac.map((x) => x.ma4));
    assert.ok(r.thuTuDoc.every((m) => !bac.has(m)), `${q}: thuTuDoc có nhóm đã bị bác`);
    assert.ok(r.thuTuDoc.slice(0, 3).includes(r.truongHop[0].ma4), `${q}: nhóm đầu bảng ${r.truongHop[0].ma4} bị đẩy ra ngoài 3 nhóm đọc đầu`);
    assert.deepEqual(r.nhomDocDau.map((x) => x.ma4), r.thuTuDoc.slice(0, 5));
    assert.ok(r.huongDan.includes('thuTuDoc'));
    assert.ok(r.kichThuoc <= TRAN_KICH_THUOC);
  }
});

await test('17. Thứ tự đọc xen đúng mẫu hai nhóm hồ sơ chữ, một nhóm phễu; hồ sơ chữ không chấm được thì đi theo thứ tự phễu', async () => {
  const { hoSoChu } = require('../lib/tri-thuc/ho-so-chu');
  const q = 'Bẫy chuột bằng nhựa';
  const pheu = ['8543', '4202', '3926', '9603', '7326'];
  const r = await lapCacTruongHop(q, { timRo: async () => pheu, timThucThe: khongThucThe });
  const luoi = new Set([...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe]);
  const hoSo = hoSoChu().chamNhomTheoChuong(q, 5000).map((x) => x.ma4).filter((m) => luoi.has(m));
  const bang = r.truongHop.map((x) => x.ma4);
  // dựng lại thứ tự theo định nghĩa: HO_SO, HO_SO, PHEU, lặp lại, bỏ nhóm đã xếp
  const mong = []; const da = new Set(); const vt = { h: 0, p: 0 };
  for (let b = 0; mong.length < 9; b += 1) {
    const laPheu = b % 3 === 2; const ds = laPheu ? bang : hoSo; const k = laPheu ? 'p' : 'h';
    while (vt[k] < ds.length && da.has(ds[vt[k]])) vt[k] += 1;
    if (vt[k] < ds.length) { mong.push(ds[vt[k]]); da.add(ds[vt[k]]); }
    if (vt.h >= hoSo.length && vt.p >= bang.length) break;
  }
  assert.deepEqual(r.thuTuDoc.slice(0, mong.length), mong);
  assert.ok(!r.thuTuDoc.includes('7326'), '7326 trái vật liệu nhựa, đã bị bác thì không được vào thứ tự đọc');
  // mô tả không có chữ nào hồ sơ chấm được: thứ tự đọc là thứ tự phễu rồi tới phần còn lại của lưới
  const r2 = await lapCacTruongHop('qwzxk', { timRo: async () => ['8543', '4202', '3926'], timThucThe: khongThucThe });
  assert.deepEqual(r2.thuTuDoc.slice(0, 3), r2.truongHop.map((x) => x.ma4).slice(0, 3));
});

// Vải ghi rõ dệt thoi: mọi nhóm của Chương 60 (vải dệt kim hoặc móc) đều trái trục kiểu dệt.
const CA_BAC_CHUONG = [{ moTa: 'Vải dệt thoi từ sợi len lông cừu chải thô, thành phần lông cừu pha nylon, dạng cuộn', chuong: '60' }];
await test('18. Lọc chương: chương bị bác không còn trong chuongGiu, không có nhóm nào trong lưới, có lý do; không dữ kiện thì không bác chương nào', async () => {
  const { moiNhomCuaChuong } = require('../lib/tri-thuc/cac-truong-hop');
  assert.ok(moiNhomCuaChuong('73').includes('7326') && moiNhomCuaChuong('73').every((m) => /^73\d{2}$/.test(m)));
  assert.deepEqual(moiNhomCuaChuong('98'), []);
  for (const q of CA_BAC_CHUONG) {
    const r = await lapCacTruongHop(q.moTa);
    assert.ok(r.chuongBiBac.some((c) => c.ma2 === q.chuong), `${q.moTa}: mong chương ${q.chuong} bị bác, có ${JSON.stringify(r.chuongBiBac)}`);
    const giu = new Set(r.chuongGiu.map((c) => c.ma2));
    const luoi = [...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe];
    for (const c of r.chuongBiBac) {
      assert.ok(!giu.has(c.ma2), `chương ${c.ma2} vừa bị bác vừa được giữ`);
      assert.ok(luoi.every((m) => m.slice(0, 2) !== c.ma2), `chương ${c.ma2} bị bác mà còn nhóm trong lưới`);
      assert.ok(/^(?:MOI_NHOM_TRAI_|LOAI_TRU_CHU_GIAI)/.test(c.lyDo) && c.soNhom === moiNhomCuaChuong(c.ma2).length);
    }
    assert.equal(r.thongKe.soChuongBiBac, r.chuongBiBac.length);
  }
  const r0 = await lapCacTruongHop('Chất phụ gia dùng trong sản xuất');
  assert.deepEqual(r0.chuongBiBac, [], 'mô tả không nêu vật liệu, không nêu trục thì không chương nào bị bác');
});

await test('19. Đọc từng vế: cắt mô tả theo dấu câu; vế một từ hoặc quá ngắn bị bỏ; không trùng; tối đa 40 vế; 40.000 từ lặp dưới 2 giây', () => {
  const { tachVe } = require('../lib/tri-thuc/cac-truong-hop');
  assert.deepEqual(tachVe('Sản phẩm có cấu tạo gồm: lớp bề mặt từ sợi PVC; lớp đế PVC (dùng làm thảm chùi chân). Mới'), ['sản phẩm có cấu tạo gồm', 'lớp bề mặt từ sợi pvc', 'lớp đế pvc', 'dùng làm thảm chùi chân']);
  assert.deepEqual(tachVe('Bẫy chuột - bằng nhựa, bằng nhựa'), ['bẫy chuột', 'bằng nhựa']);
  assert.deepEqual(tachVe(''), []);
  assert.deepEqual(tachVe(null), []);
  assert.equal(tachVe(Array.from({ length: 100 }, (_, i) => `vế số ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))} thử`).join(', ')).length, 40);
  for (const tu of ['thép ', 'a, b c; ', '( - ) ', 'vế một. ']) {
    const t0 = Date.now();
    tachVe(tu.repeat(40000));
    assert.ok(Date.now() - t0 < 2000, `tachVe chậm với "${tu}"`);
  }
});

await test('20. Đọc từng vế nối vào lưới: tên hàng chỉ chiếm một vế trong đoạn mô tả dài bị chữ thành phần lấn át; chấm cả đoạn thì trượt, chấm từng vế thì nhóm và chương của nó vào lưới', async () => {
  const nhieu = 'Hồ sơ gồm kết quả phân tích thành phần hóa học, hàm lượng axit béo tự do, chỉ số iốt, chỉ số xà phòng hóa, độ ẩm và tạp chất, điểm nóng chảy, tỷ trọng ở hai mươi độ, hàm lượng este metyl, hàm lượng glycerol tự do, kim loại nặng chì và cadimi, dư lượng dung môi, vi sinh vật hiếu khí, nấm men và nấm mốc, quy trình sản xuất gồm ép, lọc, tẩy màu, khử mùi, tinh luyện, đóng phuy thép hai trăm lít, bảo quản nơi khô mát';
  const r = await lapCacTruongHop(`${nhieu}, dùng làm ô che mưa cầm tay`, { timRo: async () => ['1516'], timThucThe: khongThucThe });
  const truoc = [...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo];
  assert.ok(!truoc.includes('6601'), 'tiền đề: chấm cả đoạn thì 66.01 (ô và dù) không vào bốn tầng trước');
  assert.ok(r.nhomTheoVe.includes('6601'), `66.01 phải vào lưới nhờ vế "dùng làm ô che mưa cầm tay"; nhomTheoVe = ${r.nhomTheoVe.join(',')}`);
  assert.deepEqual(r.chuongGiu.find((c) => c.ma2 === '66'), { ma2: '66', tu: 'VE' }, 'chương 66 được giữ, ghi rõ là do đọc từng vế');
  const luoi = [...truoc, ...r.nhomTheoVe];
  assert.equal(new Set(luoi).size, luoi.length, 'nhóm theo vế trùng với tầng khác');
  const bac = new Set(r.biBac.map((x) => x.ma4));
  assert.ok(r.nhomTheoVe.every((m) => /^\d{4}$/.test(m) && !bac.has(m)));
  assert.equal(r.thongKe.soNhomGiu, luoi.length);
  assert.equal(r.thongKe.soNhomTheoVe, r.nhomTheoVe.length);
  assert.ok(r.huongDan.includes('nhomTheoVe'));
  assert.ok(r.kichThuoc <= TRAN_KICH_THUOC);
});

await test('21. Kịch bản đo: bộ kiểm chéo nua-duc chỉ chạy khi gọi rõ, chỉ in phần phép bác, thoát mã 0 khi không bác nhầm; bộ lạ thoát mã 2', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const kichBan = fileURLToPath(new URL('./do-cac-truong-hop.mjs', import.meta.url));
  const chay = (...thamSo) => spawnSync(process.execPath, [kichBan, ...thamSo], { encoding: 'utf8', timeout: 240000 });
  const r = chay('--bo=nua-duc', '--buoc=300');
  assert.equal(r.status, 0, `mã thoát ${r.status}: ${String(r.stdout).slice(-300)}`);
  assert.match(r.stdout, /\[nua-duc\] \d+ bản ghi lành của nửa DUC/);
  assert.match(r.stdout, /KIỂM CHÉO PHÉP BÁC/);
  assert.match(r.stdout, /BI_BAC_NHAM: 0 ca \| BAC_NHAM_CHUONG: 0 ca/);
  assert.ok(!/một cách đọc|KHÔNG LỌT|THỨ TỰ ĐỌC/.test(r.stdout), 'bộ nua-duc không được in số có mặt, đứng đầu, không lọt');
  const la = chay('--bo=khong-co');
  assert.equal(la.status, 2);
  assert.match(la.stderr, /nua-duc/);
});

await test('22. Hạng mục 2: cauHoiTruc xét 5 nhóm đầu thuTuDoc và sinh canhBaoChuong đúng trích dẫn dưới trần 8 KB', async () => {
  const { soiTruc } = require('../lib/tri-thuc/soi-truc');
  const { chu } = require('../lib/tri-thuc/ghim-toa-do');
  const r = await lapCacTruongHop('Thép cuộn không hợp kim cán nóng, chưa dát phủ');
  const top5Doc = r.thuTuDoc.slice(0, 5).map((ma4) => ({ ma4, ten: chu(`bieu:${ma4}`) })).filter((u) => u.ten != null);
  const kyVongHoi = soiTruc(top5Doc, 'Thép cuộn không hợp kim cán nóng, chưa dát phủ').cauHoi.slice(0, 4).map((c) => c.truc);
  assert.deepEqual(r.cauHoiTruc.map((c) => c.truc), kyVongHoi.slice(0, r.cauHoiTruc.length), 'cauHoiTruc phải lấy theo 5 nhóm đầu thuTuDoc');
  const rCb = await lapCacTruongHop('Tấm plastic đã in hoa văn, ký tự trang trí làm tranh ảnh quảng cáo');
  assert.ok(Array.isArray(rCb.canhBaoChuong) && rCb.canhBaoChuong.length >= 1, 'phải có cảnh báo/định nghĩa cấp chương');
  assert.ok(rCb.kichThuoc <= TRAN_KICH_THUOC);
});

await test('23. Giữ chỗ đa cách đọc (#2990): nhóm đầu các cách đọc phụ vào truongHop mà không mất 10 nhóm đầu NGUYEN_VAN', async () => {
  const nv = Array.from({ length: 10 }, (_, k) => String(8201 + k));
  const chung = Array.from({ length: 12 }, (_, k) => String(7301 + k));
  const rieng = [['8401', ...chung], ['8501', ...chung], ['7601', ...chung]];
  let i = 0;
  const kq = await lapCacTruongHop('Bộ nồi / thép không gỉ / đồ dùng nhà bếp', {
    timRo: async () => (i === 0 ? (i += 1, nv) : rieng[(i += 1) - 2] || chung),
    timThucThe: khongThucThe,
  });
  const tra = kq.truongHop.map((x) => x.ma4);
  assert.ok(nv.every((m) => tra.includes(m)), `mất nhóm NGUYEN_VAN: ${nv.filter((m) => !tra.includes(m)).join(',')}`);
  for (const m of ['8401', '8501', '7601']) {
    assert.ok(tra.includes(m), `nhóm đầu cách đọc phụ ${m} không được giữ vào truongHop`);
  }
  assert.ok(tra.length <= 20);
  assert.ok(Buffer.byteLength(JSON.stringify(kq)) <= TRAN_KICH_THUOC);
});

await test('24. Cầu nối kho thực thể đa cách đọc (#2990): đọc BAN_CHAT/TEN_KHAC, thưởng điểm, thêm vòng THUC_THE và cứu ca thật 1515/7212', async () => {
  const nv = Array.from({ length: 12 }, (_, k) => String(8401 + k));
  const phu = [...Array.from({ length: 12 }, (_, k) => String(7301 + k)), '1515', '1511'];
  let luot = 0;
  const timThucThe = async (q) => {
    if (q === 'este của các axit béo với glycerol') {
      return {
        thucThe: [
          { id: 'e1', ten: 'Este của các axit béo với glycerol', khop: [{ ten: 'Este của các axit béo với glycerol', kieuKhop: 'TRUNG' }], thuoc: [{ nut: 'bieu:15159091' }, { nut: 'bieu:15219010' }] },
        ],
      };
    }
    if (q === 'chiết xuất từ dầu cọ') {
      return {
        thucThe: [
          { id: 'e2', ten: 'Chiết xuất từ dầu cọ', khop: [{ ten: 'Chiết xuất từ dầu cọ', kieuKhop: 'NAM_TRONG_CAU' }], thuoc: [{ nut: 'bieu:15111000' }] },
        ],
      };
    }
    return { thucThe: [] };
  };
  const kq = await lapCacTruongHop('Sáp thực vật (chiết xuất từ dầu cọ) — este của các axit béo với glycerol, dạng rắn', {
    timRo: async () => (luot++ === 0 ? nv : phu),
    timThucThe,
  });
  const vTt = kq.vong.find((v) => v.cachDoc === 'THUC_THE');
  assert.ok(vTt && vTt.soNhom >= 1 && (!vTt.nhomMoi || vTt.nhomMoi.includes('1521')), 'nhóm kho thực thể chưa có ở phễu phải vào vòng THUC_THE');
  const m1515 = kq.truongHop.find((x) => x.ma4 === '1515');
  const m1511 = kq.truongHop.find((x) => x.ma4 === '1511');
  const m1521 = kq.truongHop.find((x) => x.ma4 === '1521');
  assert.ok(m1515 && m1515.bangChungTen && m1515.bangChungTen.hang === 'MANH', '1515 phải có bangChungTen MANH và vào truongHop');
  assert.ok(m1511 && m1511.bangChungTen && m1511.bangChungTen.hang === 'DAU', '1511 phải có bangChungTen DAU và vào truongHop');
  assert.ok(m1521 && m1521.bangChungTen && m1521.bangChungTen.hang === 'MANH', '1521 từ THUC_THE phải vào truongHop');
  assert.ok(!nv.includes('1521') && !phu.includes('1521'), 'tiền đề: 1521 không có ở phễu mà chỉ đến từ THUC_THE');
  assert.ok(m1515.diem > m1511.diem, 'thưởng MANH (0.22) phải cao hơn thưởng DAU (0.14) khi cùng hạng phễu');
  assert.equal(kq.truongHop.length + kq.nhomDaThay.length + kq.biBac.filter((x) => !x.tu).length, kq.thongKe.soNhomDaThay, 'không làm rơi nhóm khỏi thống kê lưới');
  // Ca thật từ #2990 (tắt kênh tiền lệ để đo sạch): 1515 và 7212 đều vào trang 1 và dưới trần 8 KB.
  const r1515 = await lapCacTruongHop('Dầu Quả bơ: đóng gói 25kg/can; sử dụng nguyên liệu sản xuất mỹ phẩm — Dầu hạt bơ chưa tinh chế (dầu thô)', { boKenh: ['K_TIEN_LE'] });
  assert.ok(r1515.truongHop.some((x) => x.ma4 === '1515'), 'ca thật dầu hạt bơ phải giữ 1515 trong truongHop');
  assert.ok(Buffer.byteLength(JSON.stringify(r1515)) <= TRAN_KICH_THUOC);
  const r7212 = await lapCacTruongHop('Thép cuộn hợp kim Posmac 400 chưa được gia công quá mức cán nóng, dạng dải được cán phẳng, chiều rộng 260mm, dày 2.8 mm — Thép không hợp kim cán phẳng (hàm lượng carbon dưới 0,6 phần trăm tính theo trọng lượng), không lượn sóng, dạng đai và dải được cuộn, chiều dày 2,8mm, chiều rộng 260mm, được mạ hợp kim kẽm-nhôm-magnesi bằng phương pháp nhúng nóng', { boKenh: ['K_TIEN_LE'] });
  assert.ok(r7212.truongHop.some((x) => x.ma4 === '7212'), 'ca thật thép dải mạ phải giữ 7212 trong truongHop');
  assert.ok(Buffer.byteLength(JSON.stringify(r7212)) <= TRAN_KICH_THUOC);
});

await test('25. Phân trang lapCacTruongHop (#2990): trang 1, 2, 3 rời nhau, hợp đủ nhóm chưa bị bác, trang vượt tongTrang trả rỗng', async () => {
  const ro = Array.from({ length: 45 }, (_, k) => String(8401 + k));
  const optsChung = {
    timRo: async () => ro,
    timThucThe: khongThucThe,
    soTraVe: 20,
  };
  const p1 = await lapCacTruongHop('Bơm ly tâm dùng trong công nghiệp', { ...optsChung, trang: 1 });
  const p2 = await lapCacTruongHop('Bơm ly tâm dùng trong công nghiệp', { ...optsChung, trang: 2 });
  const p3 = await lapCacTruongHop('Bơm ly tâm dùng trong công nghiệp', { ...optsChung, trang: 3 });
  const p4 = await lapCacTruongHop('Bơm ly tâm dùng trong công nghiệp', { ...optsChung, trang: 4 });
  assert.equal(p1.thongKe.trang, 1);
  assert.equal(p1.thongKe.tongTrang, 3);
  assert.equal(p1.thongKe.conTrangSau, true);
  assert.equal(p2.thongKe.trang, 2);
  assert.equal(p2.thongKe.conTrangSau, true);
  assert.equal(p3.thongKe.trang, 3);
  assert.equal(p3.thongKe.conTrangSau, false);
  assert.equal(p4.thongKe.trang, 4);
  assert.equal(p4.thongKe.conTrangSau, false);
  assert.deepEqual(p4.truongHop, []);
  assert.deepEqual(p4.nhomDaThay, []);
  const m1 = p1.truongHop.map((x) => x.ma4);
  const m2 = p2.truongHop.map((x) => x.ma4);
  const m3 = p3.truongHop.map((x) => x.ma4);
  assert.equal(m1.length, 20);
  assert.equal(m2.length, 20);
  assert.equal(m3.length, 5);
  assert.equal(p1.nhomDaThay.length, 25);
  assert.equal(p2.nhomDaThay.length, 5);
  assert.equal(p3.nhomDaThay.length, 0);
  const hop = [...m1, ...m2, ...m3];
  assert.equal(new Set(hop).size, 45, 'các trang phải hoàn toàn rời nhau');
  assert.deepEqual([...hop].sort(), [...ro].sort(), 'hợp các trang phải khớp trọn 45 nhóm chưa bị bác');
  for (const r of [p1, p2, p3, p4]) {
    assert.ok(r.kichThuoc <= TRAN_KICH_THUOC, `kichThuoc ${r.kichThuoc} vượt trần`);
    assert.ok(Buffer.byteLength(JSON.stringify(r)) <= TRAN_KICH_THUOC, 'tổng JSON sau khi gắn kichThuoc vượt trần 8 KB');
  }
});

await test('26. Phân trang qua GET /api/search?che_do=truong_hop&trang=2 (#2990) và HS_SO_VONG không ghi trùng trang 2', async () => {
  const fs = await import('node:fs');
  const handler = require('../api/search.js');
  const { dataPath } = require('../lib/data-paths');
  const SV = require('../lib/tri-thuc/so-vong');
  const tep = dataPath(SV.TEN_TEP);
  const goi = (query) => new Promise((xong) => {
    const res = { _ma: 200, setHeader() {}, getHeader() {}, status(m) { this._ma = m; return this; }, json(o) { xong({ ma: this._ma, than: o }); }, end() { xong({ ma: this._ma, than: null }); } };
    handler({ method: 'GET', query, headers: {}, url: '/api/search' }, res);
  });
  const q = 'Thép cuộn không hợp kim cán nóng, dạng dải, chiều rộng 260mm, dùng trong sản xuất cơ khí';
  fs.rmSync(tep, { force: true });
  process.env.HS_SO_VONG = 'on';
  try {
    const p1 = await goi({ q, che_do: 'truong_hop' });
    assert.equal(p1.ma, 200);
    assert.equal(p1.than.thongKe.trang, 1);
    assert.ok(p1.than.thongKe.tongTrang >= 2, `cần ít nhất 2 trang, nhận ${p1.than.thongKe.tongTrang}`);
    assert.equal(p1.than.thongKe.conTrangSau, true);
    assert.ok(Buffer.byteLength(JSON.stringify(p1.than)) <= TRAN_KICH_THUOC);
    assert.equal(SV.docSoVong().length, 1, 'trang 1 phải ghi đúng 1 dòng sổ vòng');

    const p2 = await goi({ q, che_do: 'truong_hop', trang: '2' });
    assert.equal(p2.ma, 200);
    assert.equal(p2.than.thongKe.trang, 2);
    assert.ok(p2.than.truongHop.length >= 1, 'trang 2 phải có nhóm tiếp theo');
    assert.ok(Buffer.byteLength(JSON.stringify(p2.than)) <= TRAN_KICH_THUOC);
    const set1 = new Set(p1.than.truongHop.map((x) => x.ma4));
    assert.ok(p2.than.truongHop.every((x) => !set1.has(x.ma4)), 'trang 2 không được lặp nhóm của trang 1');
    assert.equal(SV.docSoVong().length, 1, 'gọi trang 2 không được ghi trùng vào sổ vòng');

    const pVuot = await goi({ q, che_do: 'truong_hop', trang: '99' });
    assert.equal(pVuot.ma, 200);
    assert.deepEqual(pVuot.than.truongHop, []);
    assert.equal(pVuot.than.thongKe.conTrangSau, false);
    assert.equal(SV.docSoVong().length, 1, 'gọi trang vượt tongTrang không ghi thêm sổ vòng');
  } finally {
    delete process.env.HS_SO_VONG;
    fs.rmSync(tep, { force: true });
  }
});

console.log(`test-cac-truong-hop: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
