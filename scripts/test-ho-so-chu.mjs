import './test-isolate-data.mjs';
// scripts/test-ho-so-chu.mjs — Cổng của "hồ sơ chữ" (lib/tri-thuc/ho-so-chu.js): lớp hiểu mô tả theo chương và nhóm.
//   1. Chỉ mục chấm đúng trên ví dụ nhỏ, tất định.
//   2. CHỐNG RÒ: thông báo nửa THU và bản ghi hỏng không bao giờ được nạp vào hồ sơ.
//   3. Hồ sơ thật: chữ luật kéo mô tả về đúng chương dù không có cụm nào trùng trọn tên nhóm.
//   4. Nối vào bảng các trường hợp: thêm nhomTheoHoSo và chuongGiu, không trùng tầng, dưới trần, hồ sơ hỏng không làm hỏng bảng.
// Chỉ đọc, 0 lượt LLM, không mạng.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const H = require('../lib/tri-thuc/ho-so-chu');
const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq');
const { lapCacTruongHop, TRAN_KICH_THUOC } = require('../lib/tri-thuc/cac-truong-hop');

let passed = 0;
let failed = 0;
async function test(ten, fn) {
  try { await fn(); passed += 1; console.log(`PASS ${ten}`); } catch (e) { failed += 1; console.log(`FAIL ${ten} — ${String(e && e.message || e).slice(0, 400)}`); }
}

await test('1. Chỉ mục: tài liệu chứa cụm hiếm của câu hỏi đứng đầu; cụm ai cũng có thì không quyết; không khớp gì thì rỗng', () => {
  const cm = H.taoChiMuc();
  cm.them('A', 'thép cán phẳng không hợp kim dạng cuộn');
  cm.them('B', 'vải dệt thoi từ bông dạng cuộn');
  cm.them('C', 'pho mát và curd dạng cuộn');
  assert.equal(cm.cham('vải bông dệt thoi', 3)[0].ma, 'B');
  assert.equal(cm.cham('thép không hợp kim', 3)[0].ma, 'A');
  assert.deepEqual(cm.cham('xyz không có chữ nào', 3).filter((x) => x.ma === 'C'), []);
  assert.deepEqual(cm.cham('qwerty', 3), []);
  assert.deepEqual(cm.cham('vải bông dệt thoi', 3), cm.cham('vải bông dệt thoi', 3), 'tất định');
});

await test('1b. Hai chỉ mục dùng chung từ điển cho kết quả như hai chỉ mục riêng', () => {
  const nap = (cm, ds) => { for (const [ma, chu, he] of ds) cm.them(ma, chu, he); return cm; };
  const X = [['01', 'ngựa sống để nhân giống', 3], ['01', 'ngựa đua', 1 / 3], ['02', 'thịt ngựa tươi', 1]];
  const Y = [['0101', 'ngựa sống', 3], ['0205', 'thịt ngựa, lừa, la tươi ướp lạnh', 1], ['0205', 'thịt ngựa', 2], ['0101', 'thịt', 1]];
  const chung = new Map();
  const cap = [nap(H.taoChiMuc(chung), X), nap(H.taoChiMuc(chung), Y)];
  const rieng = [nap(H.taoChiMuc(), X), nap(H.taoChiMuc(), Y)];
  for (const k of [0, 1]) {
    for (const t of ['thịt ngựa', 'ngựa sống nhân giống', 'ướp lạnh', 'la']) assert.deepEqual(cap[k].cham(t), rieng[k].cham(t), t);
    const [a, b] = [cap[k].xuat(), rieng[k].xuat()];
    assert.deepEqual([...a.cum], [...b.cum]);
    assert.deepEqual([a.ma, a.dai, a.daiTb, cap[k].soCum()], [b.ma, b.dai, b.daiTb, rieng[k].soCum()]);
  }
  assert.deepEqual(cap[1].cham('đua'), [], 'cụm chỉ có ở chỉ mục kia');
});

await test('2. Cụm dài nhất hai âm tiết; chữ số và dấu câu không thành cụm', () => {
  assert.deepEqual(H.cacCum('Thép cán nóng 600mm'), ['thép', 'thép cán', 'cán', 'cán nóng', 'nóng', 'nóng mm', 'mm']);
  assert.deepEqual(H.cacCum('12 34, 56'), []);
});

await test('3. CHỐNG RÒ: thông báo nửa THU, bản ghi không số và bản ghi hỏng không được nạp; chỉ nửa DUC được nạp', () => {
  const soDuc = '7297/TB-TCHQ';
  const soThu = '651/TB-TCHQ';
  assert.equal(nuaCuaSo(soDuc), 'DUC');
  assert.equal(nuaCuaSo(soThu), 'THU');
  const kho = {
    84131100: [
      { tbTchqNumber: soDuc, sourceType: 'TB-TCHQ', productName: 'Zzqxduc bơm thử nghiệm nửa đúc' },
      { tbTchqNumber: soThu, sourceType: 'TB-TCHQ', productName: 'Wwkvthu bơm thử nghiệm nửa thử' },
      { tbTchqNumber: '', sourceType: 'TB-TCHQ', productName: 'Ppmjkhongso bơm không có số thông báo' },
      { tbTchqNumber: soDuc, sourceType: 'TB-TCHQ', productName: '[SKIP: theo phụ lục đính kèm - không có data mô tả] Hhgthong' },
    ],
  };
  const hs = H.dungHoSoChu({ nguon: ['TB_NUA_DUC'], khoThongBao: kho });
  assert.equal(hs.thongKe.TB_NUA_DUC, 1);
  assert.equal(hs.chamNhom('zzqxduc', 5)[0].ma4, '8413', 'chữ của nửa DUC phải tìm được');
  assert.deepEqual(hs.chamNhom('wwkvthu', 5), [], 'chữ chỉ có ở nửa THU không được có trong hồ sơ');
  assert.deepEqual(hs.chamNhom('ppmjkhongso', 5), []);
  assert.deepEqual(hs.chamNhom('hhgthong', 5), []);
});

const hs = H.hoSoChu();
await test('4. Hồ sơ thật: đủ chương và nhóm, ba nguồn đều có chữ, không Chương 98', () => {
  const tk = hs.thongKe;
  assert.ok(tk.soChuong >= 95 && tk.soChuong <= 97, `số chương ${tk.soChuong}`);
  assert.ok(tk.soNhom >= 1200, `số nhóm ${tk.soNhom}`);
  assert.ok(tk.LUAT > 40000 && tk.THUC_THE > 20000 && tk.TB_NUA_DUC > 2000 && tk.tbBoViNuaThu > 2000, JSON.stringify(tk));
  assert.ok(!hs.chamChuong('hàng hoá thuộc chương 98 ưu đãi riêng', 97).some((c) => c.ma2 === '98'));
  assert.equal(H.hoSoChu(), hs, 'dựng một lần, dùng lại');
});

await test('5. Hồ sơ thật kéo mô tả về đúng chương: thép, vải dệt kim, đồ uống, dược chất, bơm', () => {
  for (const [moTa, chuong, trongDau] of [
    ['Thép cuộn không hợp kim cán nóng chưa phủ mạ', '72', 1],
    ['Vải dệt kim đan dọc từ sợi filament polyester', '60', 3],
    ['Nước giải khát có ga không cồn đóng lon 330ml', '22', 3],
    ['Máy bơm nước ly tâm dùng điện 1,5 kW', '84', 3],
    ['Thuốc viên nén chứa hoạt chất kháng sinh, đóng vỉ để bán lẻ', '30', 3],
  ]) {
    const xep = hs.chamChuong(moTa, 12).map((c) => c.ma2);
    const h = xep.indexOf(chuong);
    assert.ok(h >= 0 && h < trongDau, `"${moTa}": chương ${chuong} đứng hạng ${h + 1}, cần trong ${trongDau} đầu (${xep.slice(0, 5)})`);
  }
});

await test('6. Hồ sơ nhóm: nhóm đúng nằm trong 40 nhóm đầu với mô tả không trùng trọn tên nhóm', () => {
  for (const [moTa, nhom] of [['Thép cuộn không hợp kim cán nóng chưa phủ mạ rộng 1200 mm', '7208'], ['Nước giải khát có ga không cồn đóng lon', '2202'], ['Máy bơm nước ly tâm dùng điện', '8413']]) {
    assert.ok(hs.chamNhom(moTa, 40).some((x) => x.ma4 === nhom), `"${moTa}" không ra ${nhom}`);
  }
  assert.ok(hs.chamNhom('thép', 1000).every((x, i, a) => i === 0 || a[i - 1].diem >= x.diem), 'xếp giảm dần');
});

await test('7. Nối vào bảng các trường hợp: nhomTheoHoSo không trùng tầng khác, chương theo hồ sơ đứng trước, gói dưới trần', async () => {
  for (const q of ['Thực phẩm bảo vệ sức khỏe Collagen dạng lỏng uống liền, chai 50ml', 'Moxifloxacin hydrochloride nguyên liệu sản xuất thuốc', 'Bẫy chuột / Nhựa / Bẫy chuột']) {
    const r = await lapCacTruongHop(q);
    const tat = [...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe];
    assert.ok(r.nhomTheoHoSo.length >= 1, `${q}: không có nhóm theo hồ sơ`);
    assert.equal(new Set(tat).size, tat.length, `${q}: một nhóm nằm ở hai tầng`);
    const bac = new Set(r.biBac.map((x) => x.ma4));
    assert.ok(tat.every((m) => /^\d{4}$/.test(m) && !bac.has(m)));
    assert.equal(r.thongKe.soNhomGiu, tat.length);
    assert.equal(r.thongKe.soNhomTheoHoSo, r.nhomTheoHoSo.length);
    assert.ok(r.chuongGiu.length >= 12 && r.chuongGiu.slice(0, 12).every((c) => typeof c.diemHoSo === 'number'), 'chương theo hồ sơ đứng trước');
    assert.equal(new Set(r.chuongGiu.map((c) => c.ma2)).size, r.chuongGiu.length, 'chương không lặp');
    assert.ok(r.kichThuoc <= TRAN_KICH_THUOC, `${q}: gói ${r.kichThuoc} byte`);
    assert.ok(r.huongDan.includes('nhomTheoHoSo'));
  }
});

await test('8. Đồ uống khai theo công dụng: Chương 22 nằm trong 3 chương đầu của lưới và 22.02 được giữ', async () => {
  const r = await lapCacTruongHop('Thực phẩm bảo vệ sức khỏe Collagen dạng lỏng uống liền, chai 50ml');
  assert.ok(r.chuongGiu.slice(0, 3).some((c) => c.ma2 === '22'), r.chuongGiu.slice(0, 5).map((c) => c.ma2).join());
  assert.ok([...r.truongHop.map((x) => x.ma4), ...r.nhomDaThay, ...r.nhomConLai, ...r.nhomTheoHoSo, ...r.nhomTheoVe].includes('2202'));
});

await test('9. Chịu tải: mô tả 40.000 từ lặp chấm dưới 2 giây (quy tắc 6b)', () => {
  for (const tu of ['thép ', 'vải dệt ', 'a b ', '12 ']) {
    const t0 = Date.now();
    hs.chamChuong(tu.repeat(40000), 12);
    hs.chamNhom(tu.repeat(40000), 40);
    H.cacCum(tu.repeat(40000));
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `"${tu.trim()}" mất ${ms} ms`);
  }
});

await test('10. Chương trước, nhóm sau (dạng mềm): điểm nhóm nhân với điểm chương; chương gần hơn kéo nhóm của nó lên; tất định, giảm dần', () => {
  // Hai nhóm có chữ giống hệt nhau; chương 11 có thêm chú giải chương nói đúng chữ của câu hỏi, chương 22 thì không.
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'hsc-'));
  fs.mkdirSync(path.join(thuMuc, 'luat-goc'));
  const dong = (ds) => ds.map((o) => JSON.stringify(o)).join('\n') + '\n';
  fs.writeFileSync(path.join(thuMuc, 'luat-goc', 'bieu.jsonl'), dong([{ id: 'bieu:2201', nguyenVan: 'bột mì zzkq' }, { id: 'bieu:1101', nguyenVan: 'bột mì zzkq' }, { id: 'bieu:1102', nguyenVan: 'bột ngô' }, { id: 'bieu:3301', nguyenVan: 'tinh dầu' }]));
  fs.writeFileSync(path.join(thuMuc, 'luat-goc', 'chuong.jsonl'), dong([{ id: 'chuong:11', nguyenVan: 'chương này gồm sản phẩm xay xát zzkq từ ngũ cốc' }, { id: 'chuong:22', nguyenVan: 'đồ uống và rượu' }, { id: 'chuong:33', nguyenVan: 'tinh dầu và nước hoa' }]));
  const nho = H.dungHoSoChu({ thuMucData: thuMuc, nguon: ['LUAT'] });
  const phang = nho.chamNhom('bột mì zzkq xay xát', 5);
  assert.equal(phang[0].diem, phang[1].diem, 'tiền đề: xếp phẳng thì hai nhóm bằng điểm');
  const mem = nho.chamNhomTheoChuong('bột mì zzkq xay xát', 5);
  assert.equal(mem[0].ma4, '1101', 'chương 11 gần mô tả hơn nên 11.01 đứng trên 22.01');
  assert.ok(mem.some((x) => x.ma4 === '2201'), 'nhóm của chương xa vẫn còn, không bị loại cứng');
  assert.ok(mem.every((x, i) => i === 0 || mem[i - 1].diem >= x.diem), 'giảm dần');
  assert.deepEqual(mem, nho.chamNhomTheoChuong('bột mì zzkq xay xát', 5), 'tất định');
  assert.equal(nho.chamNhomTheoChuong('bột mì zzkq xay xát', 1).length, 1);
  assert.deepEqual(nho.chamNhomTheoChuong('qwerty', 5), []);
  fs.rmSync(thuMuc, { recursive: true, force: true });
});

await test('11. Hồ sơ thật: xếp có tính điểm chương trả đủ số nhóm yêu cầu, mã hợp lệ, không trùng', () => {
  const ds = hs.chamNhomTheoChuong('Thức ăn bổ sung cho lợn dạng bột premix vitamin', 60);
  assert.equal(ds.length, 60);
  assert.equal(new Set(ds.map((x) => x.ma4)).size, 60);
  assert.ok(ds.every((x) => /^\d{4}$/.test(x.ma4) && !x.ma4.startsWith('98') && x.diem > 0));
  assert.equal(ds[0].ma4, '2309');
});

await test('12. Nạp chú giải Phần (phan.jsonl) theo BANG_PHAN_CHUONG: vào hồ sơ chương, không vào nhóm, loại trừ 77 và 98', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'hsc-phan-'));
  fs.mkdirSync(path.join(thuMuc, 'luat-goc'));
  const dong = (ds) => ds.map((o) => JSON.stringify(o)).join('\n') + '\n';
  fs.writeFileSync(path.join(thuMuc, 'luat-goc', 'bieu.jsonl'), dong([
    { id: 'bieu:8413', nguyenVan: 'máy bơm chất lỏng' },
    { id: 'bieu:8501', nguyenVan: 'động cơ điện' },
    { id: 'bieu:7326', nguyenVan: 'sản phẩm sắt thép' },
  ]));
  fs.writeFileSync(path.join(thuMuc, 'luat-goc', 'phan.jsonl'), dong([
    { id: 'phan:XVI:cg:2', nguyenVan: 'chú giải phần mười sáu zzkqphan bo phan may' },
    { id: 'phan:XXII:cg:1', nguyenVan: 'chương 98 ưu đãi zzkq98' },
  ]));
  const nho = H.dungHoSoChu({ thuMucData: thuMuc, nguon: ['LUAT'] });
  const ch = nho.chamChuong('zzkqphan bo phan may', 5).map((x) => x.ma2);
  assert.ok(ch.includes('84') && ch.includes('85'), `phải kéo cả Ch.84 và Ch.85 theo Phần XVI: ${ch.join(',')}`);
  assert.ok(!ch.includes('73'), 'không kéo chương ngoài phần');
  assert.deepEqual(nho.chamNhom('zzkqphan bo phan may', 5), [], 'chú giải phần chỉ vào hồ sơ chương, không vào nhóm');
  assert.deepEqual(nho.chamChuong('zzkq98', 5), [], 'không nạp chương 77/98');
  fs.rmSync(thuMuc, { recursive: true, force: true });
});

await test('13. #3228: câu đem chấm bỏ số đo; chữ Hán chấm bằng câu Bước 0 đã hiểu, chưa hiểu thì không chấm', () => {
  const { boSoDo } = require('../lib/tri-thuc/bo-khuon-mau');
  const { hieuHangBuoc0 } = require('../lib/tri-thuc/buoc-0-hieu-hang');
  for (const [vao, ra] of [
    ['thớt gỗ 30 x 40 cm', 'thớt gỗ'], ['kệ sắt 80x30x120 cm nặng 5 kg', 'kệ sắt nặng'], ['bóng đèn 12W 220V', 'bóng đèn'],
    ['thép cuộn 1.250mm x 2,0 mm', 'thép cuộn'], ['ống φ21mm', 'ống'], ['sữa 2l', 'sữa'],
    // không phải số đo: giữ nguyên
    ['2 một', '2 một'], ['20 màu', '20 màu'], ['5 cái áo', '5 cái áo'], ['máy in 3D', 'máy in 3D'], ['ren 1/2 inch', 'ren 1/2 inch'], ['lọc G4', 'lọc G4'],
    ['Cà phê 3 in 1', 'Cà phê 3 in 1'], ['Màn hình TV 4K', 'Màn hình TV 4K'], ['Áo ngực 36C', 'Áo ngực 36C'],
    // đơn vị ghép và số mũ đi trọn, không để sót "mm2", "/m2"
    ['Dây điện 2x1.5mm2', 'Dây điện'], ['Vải cotton 180 gsm 100g/m2', 'Vải cotton'], ['động cơ 7.5kW/380V/50Hz', 'động cơ'],
  ]) assert.equal(boSoDo(vao), ra, vao);
  assert.equal(hieuHangBuoc0({ moTaKhach: 'kệ sắt 80x30x120 cm nặng 5 kg' }).cauTruyVanCuaA, 'kệ sắt nặng', 'kích thước bị nhận là mã hiệu vẫn không để sót "cm"');
  assert.equal(H.cauChamHoSo('新款塑料扎带 0.07*28cm', 'khóa móc chốt bằng plastic'), 'khóa móc chốt bằng plastic');
  assert.equal(H.cauChamHoSo('LCC VN品牌 LED摇头灯7R版 230W LCC-B2307R', 'lcc vn品牌 led摇头灯7r版 230w lcc-b2307r'), 'LED', 'tên tiếng Trung chưa hiểu: chỉ giữ từ Latinh tả hàng, bỏ nhãn hiệu, mã hiệu và mảnh vụn');
  for (const [vao, ra] of [['IC 芯片', 'IC'], ['PE 塑料袋', 'PE'], ['USB-C 转接头', 'USB-C'], ['X-ray 工业检测机', 'X-ray'], ['TV 55 寸', 'TV'], ['PVC 胶带 48mm*50m', 'PVC']]) {
    assert.equal(H.cauChamHoSo(vao, vao.toLowerCase()), ra, vao);
  }
  for (const [vao, ra] of [['Phim cách nhiệt ô tô 3M品牌', 'Phim cách nhiệt ô tô'], ['Vải không dệt PP SMS品牌', 'Vải không dệt PP'], ['LED spotlight Philips品牌', 'LED spotlight'], ['Bơm nước công nghiệp OEM品牌', 'Bơm nước công nghiệp'],
    ['Áo sơ mi nam 100\u0025 cotton Zara品牌', 'Áo sơ mi nam 100\u0025 cotton'], ['PVC牌', 'PVC'], ['Apple牌 手机', ''], ['pH 试纸', 'pH']]) {
    assert.equal(H.cauChamHoSo(vao, vao.toLowerCase()).trim(), ra, `chỉ bỏ tên riêng ngay trước chữ nhãn hiệu: ${vao}`);
  }
  assert.equal(H.cauChamHoSo('鼠标垫 90*40cm', '鼠标垫 90*40cm'), '');
  assert.equal(H.cauChamHoSo('Thép không gỉ 304 (进口)', 'thép không gỉ 304 (进口)'), 'Thép không gỉ 304 ( )', 'tên tiếng Việt kèm chú thích chữ Hán vẫn chấm phần tiếng Việt');
  assert.equal(H.cauChamHoSo(`Bơm nước ${'công nghiệp '.repeat(12)}进口`, `bơm nước ${'công nghiệp '.repeat(12)}`.slice(0, 120)).startsWith('Bơm nước'), true, 'chữ Hán nằm sau chỗ cắt 120 ký tự');
  assert.equal(H.cauChamHoSo('30 x 40 cm'), '30 x 40 cm', 'bỏ hết chữ thì giữ nguyên câu');
  for (const w of ['30 x 40 cm ', '1', '1.', '1 x ', '5 kg ', 'LCC ', 'a-', 'A1 ', 'LCC牌']) {
    const chuoi = `汉${w.repeat(40000)}品牌`; const t0 = Date.now(); boSoDo(chuoi); H.cauChamHoSo(chuoi);
    assert.ok(Date.now() - t0 < 2000, `chuỗi lặp 40.000 lần "${w}" quá 2 giây`);
  }
});

await test('14. #3228: thêm số đo vào tên hàng không đổi nhóm đứng đầu thứ tự đọc', async () => {
  const { lapCacTruongHop } = require('../lib/tri-thuc/cac-truong-hop');
  const dau = async (t) => (await lapCacTruongHop(t, { boKenh: ['K_TIEN_LE'] })).thuTuDoc[0];
  const lech = [];
  for (const t of ['thớt gỗ', 'kệ sắt', 'dây thép', 'ống nhựa', 'gương treo tường', 'giỏ mây']) {
    const goc = await dau(t);
    for (const v of [' 30 x 40 cm', ' 5 kg', ' 1.2m', ' 220V 50W']) { const m = await dau(t + v); if (m !== goc) lech.push(`${t}${v}: ${goc} → ${m}`); }
  }
  assert.deepEqual(lech, []);
  assert.equal(await dau('thớt gỗ 30 x 40 cm'), '4419');
  const thuTu = async (t) => (await lapCacTruongHop(t, { boKenh: ['K_TIEN_LE'] })).thuTuDoc;
  assert.deepEqual(await thuTu('鼠标垫 90*40cm'), [], 'tên tiếng Trung chưa hiểu, không còn chữ nào chấm được thì không đưa nhóm nào, để hỏi khách hàng là gì');
  assert.equal((await thuTu('LCC VN品牌 LED摇头灯7R版 230W舞台灯光摇头染色灯LCC-B2307R'))[0], '9405');
  assert.ok((await thuTu('LED 灯管')).slice(0, 3).includes('8539'));
  for (const [t, n] of [['IC 芯片', '8542'], ['USB-C 转接头', '8544'], ['X-ray 工业检测机', '9022'], ['Wi-Fi 路由器', '8517']]) assert.equal((await thuTu(t))[0], n, t);
  assert.ok((await thuTu('Thép không gỉ 304 (进口)')).slice(0, 10).includes('7220'));
});

console.log(`test-ho-so-chu: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
