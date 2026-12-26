#!/usr/bin/env node
// scripts/test-ban-chat-hai-phieu-net.mjs — kiểm công cụ hai phiếu đọc nét bản chất (doc-net-gpu.mjs, so-hai-phieu-net.mjs). 0 LLM, không mạng.
import assert from 'node:assert/strict';
import { CA_BAY_NET, chiaChuLuat, docTraLoiNet, gopPhan, nhomTheoToKhai, taoDong, taoLoiNhac, taoVao } from './ban-chat/doc-net-gpu.mjs';
import { createRequire } from 'node:module';
import { dungTheChoNhom, cacNhom, netHaiPhieu, xacNhanKhongDung } from './ban-chat/kho-the.mjs';
import { chamPhieuNet, soHaiPhieuNet } from './ban-chat/so-hai-phieu-net.mjs';

const require = createRequire(import.meta.url);
const { timNetTrongTenDong } = require('../lib/ban-chat/net-trong-ten-dong.js');
const { boVeCaHai } = require('../lib/ban-chat/ve-ca-hai.js');
const { dungThe, netDuocHoiTaiBac } = require('../lib/ban-chat/the-ban-chat.js');
let dat = 0; let truot = 0;
const ca = (ten, f) => { try { f(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } };
const CHU = [{ ma: '0001', trich: 'Bơm' }, { ma: '000110', trich: 'Hoạt động bằng điện' }];
const NET = [{ id: 'lamViec', doiChung: null }, { id: 'chatLieu', doiChung: null }];
const tra = (net) => JSON.stringify({ net });

ca('câu trích nằm nguyên văn thì nhận, sai mã thì sửa về dòng chứa nó', () => {
  const k = docTraLoiNet(tra([{ id: 'lamViec', traLoi: 'CO', ma: '9999', truc: 'lamViec.nguonNangLuong', trich: 'bằng điện' }, { id: 'chatLieu', traLoi: 'KHONG' }]), NET, CHU);
  assert.deepEqual(k[0], { id: 'lamViec', traLoi: 'CO', ma: '000110', truc: 'lamViec.nguonNangLuong', trich: 'bằng điện' });
  assert.equal(k[1].traLoi, 'KHONG');
});
ca('câu trích bịa thì không được tính là CÓ', () => {
  assert.equal(docTraLoiNet(tra([{ id: 'chatLieu', traLoi: 'CO', ma: '0001', trich: 'bằng thép' }]), NET, CHU)[1].traLoi, 'CO_KHONG_CHUNG');
});
ca('trục của nét khác thì bỏ trục, không bỏ câu trả lời', () => {
  const k = docTraLoiNet(tra([{ id: 'lamViec', traLoi: 'CO', ma: '000110', truc: 'chatLieu.vatLieu', trich: 'bằng điện' }]), NET, CHU)[0];
  assert.equal(k.traLoi, 'CO'); assert.equal(k.truc, null);
});
ca('mô hình ghi id trục vào ô id thì vẫn nhận về đúng nét; id lạ thì bỏ', () => {
  const k = docTraLoiNet(tra([{ id: 'lamViec.nguonNangLuong', traLoi: 'CO', ma: '000110', trich: 'bằng điện' }, { id: 'la.x', traLoi: 'CO', trich: 'Bơm' }]), NET, CHU);
  assert.equal(k[0].traLoi, 'CO'); assert.equal(k[0].truc, 'lamViec.nguonNangLuong'); assert.equal(k[1].traLoi, 'BO_SOT');
});
ca('nhiều cụm nối bằng chấm phẩy: nhận cụm khớp nguyên văn đầu tiên, không cụm nào khớp thì vẫn thiếu chứng', () => {
  const mot = (trich) => docTraLoiNet(tra([{ id: 'lamViec', traLoi: 'CO', ma: '', trich }]), NET, CHU)[0];
  assert.deepEqual([mot('chạy hơi; bằng điện').traLoi, mot('chạy hơi; bằng điện').trich], ['CO', 'bằng điện']); assert.equal(mot('chạy hơi; bằng gỗ').traLoi, 'CO_KHONG_CHUNG');
});
ca('bỏ sót nét thì ghi BO_SOT, không coi là KHÔNG', () => assert.equal(docTraLoiNet(tra([]), NET, CHU)[0].traLoi, 'BO_SOT'));
ca('chữ không phải JSON thì trả null để gọi lại', () => assert.equal(docTraLoiNet('xin lỗi', NET, CHU), null));
ca('gộp phần: một phần CÓ là CÓ; KHÔNG chỉ khi mọi phần KHÔNG', () => {
  const n = [NET[0]]; const co = [{ id: 'lamViec', traLoi: 'CO', ma: '000110', trich: 'x' }]; const khong = [{ id: 'lamViec', traLoi: 'KHONG' }]; const sot = [{ id: 'lamViec', traLoi: 'BO_SOT' }];
  assert.equal(gopPhan(n, [khong, co])[0].traLoi, 'CO'); assert.equal(gopPhan(n, [khong, khong])[0].traLoi, 'KHONG'); assert.equal(gopPhan(n, [khong, sot])[0].traLoi, 'BO_SOT');
});
ca('chia chữ luật dài không mất dòng nào', () => {
  const ds = Array.from({ length: 50 }, (_, i) => ({ ma: String(i), trich: 'a'.repeat(300) })); const p = chiaChuLuat(ds, 1000);
  assert.ok(p.length > 1); assert.deepEqual(p.flat(), ds);
});
ca('lời nhắc không lộ ô đối chứng', () => {
  const d = taoDong('8517'); assert.ok(d.net.some((n) => n.doiChung === 'KHONG'));
  assert.ok(!JSON.stringify(taoLoiNhac(d.net, d.chuLuat)).includes('doiChung'));
});
ca('nhóm người soát đã ký đủ: đối chứng 3926 cách làm việc là CÓ', () => assert.equal(taoDong('3926').net.find((n) => n.id === 'lamViec').doiChung, 'CO'));
ca('xếp nhóm theo tờ khai: nhiều trước, đủ mọi sổ tay', () => { const x = nhomTheoToKhai(); assert.equal(x.length, 1269); assert.ok(x[0].soToKhai >= x[49].soToKhai); });

const vao = taoVao(['8501']);
const dungHet = vao.map((d) => ({ id: d.id, net: d.net.map((n) => ({ id: n.id, traLoi: n.doiChung || 'KHONG', truc: null })) }));
ca('phiếu đúng hết đối chứng thì đạt', () => assert.deepEqual(chamPhieuNet(vao, dungHet).loi, []));
ca('sai một ca bẫy thì trượt', () => {
  const sai = structuredClone(dungHet); const k = sai.find((x) => x.id === CA_BAY_NET[0].id); k.net[0].traLoi = 'CO';
  assert.ok(chamPhieuNet(vao, sai).loi.some((x) => x.startsWith('ca bẫy')));
});
ca('phiếu rỗng thì trượt', () => assert.ok(chamPhieuNet(vao, []).loi.length >= 1));
ca('so hai phiếu: cùng CÓ, cùng KHÔNG, lệch, thiếu', () => {
  const v = [{ id: 'net:x', nhom: 'x', net: ['a', 'b', 'c', 'd'].map((id) => ({ id, doiChung: null })) }];
  const p = (o) => [{ id: 'net:x', net: Object.entries(o).map(([id, traLoi]) => ({ id, traLoi, truc: 't' })) }];
  const k = soHaiPhieuNet(v, p({ a: 'CO', b: 'KHONG', c: 'CO', d: 'KHONG' }), p({ a: 'CO', b: 'KHONG', c: 'CO_KHONG_CHUNG' }));
  assert.deepEqual(k.o.map((x) => x.ketLuan), ['CO_HAI_PHIEU', 'KHONG_HAI_PHIEU', 'LECH', 'LECH']);
});

// ---- Nét trong tên phân nhóm và dòng thuế ----
const netCua = (t) => t.split('.')[0];
const dongThu = (nhom, ma, chu) => timNetTrongTenDong(nhom, [{ ma, nguyenVan: chu }], netCua);
ca('tên phân nhóm tự nêu nét thì ghi đúng mã, bậc và câu', () => {
  const k = dongThu('7407', '740710', '- Bằng đồng tinh luyện:');
  assert.equal(k.chatLieu[0].ma, '740710'); assert.equal(k.chatLieu[0].bac, 6); assert.equal(k.chatLieu[0].trich, 'Bằng đồng tinh luyện:'); assert.ok(k.cheBien);
});
ca('lời nhắc tới vật khác không tính là nét của món hàng', () => {
  for (const [nhom, ma, chu] of [['4016', '40169320', 'loại dùng cho xe có động cơ'], ['3405', '340520', 'bảo quản đồ nội thất bằng gỗ, sàn gỗ'],
    ['9603', '960321', 'bàn chải dùng cho răng mạ'], ['8519', '85192010', 'Máy ghi hoạt động bằng đồng xu'], ['3204', '320411', 'Thuốc nhuộm phân tán']]) {
    const k = dongThu(nhom, ma, chu); assert.ok(!k.lamViec && !k.chatLieu && !k.cheBien, `${nhom}: ${JSON.stringify(k)}`);
  }
});
ca('sáu ô QT chỉ ra khi soát #3378 không lấy từ tên dòng', () => {
  for (const [n, id] of [['3405', 'chatLieu'], ['7326', 'dang'], ['0813', 'dang'], ['9101', 'dang'], ['8606', 'dang'], ['3825', 'congDung']]) assert.equal(dungTheChoNhom(n).net[id].trongTenDong.length, 0, `${n}.${id}`);
});
ca('mã của nhóm khác hoặc sai dạng thì bỏ', () => assert.deepEqual(timNetTrongTenDong('7407', [{ ma: '740810', nguyenVan: 'Bằng đồng' }, { ma: 'x', nguyenVan: 'Bằng đồng' }, null], netCua), {}));
ca('thẻ 9102: nét cách làm việc thấy từ tên phân nhóm, chỉ hỏi ở bậc 6', () => {
  const t = dungTheChoNhom('9102'); assert.equal(t.net.lamViec.trangThai, 'CO'); assert.equal(t.net.lamViec.bacSomNhat, 6);
  assert.equal(netDuocHoiTaiBac(t, 'lamViec', 6), true); assert.equal(netDuocHoiTaiBac(t, 'lamViec', 4), false);
});
ca('nơi gọi không truyền tên dòng (đường khách) thì thẻ như cũ', () => assert.equal(dungThe('9102', {}, {}).net.lamViec.trangThai, 'CHUA_THAY'));
ca('chữ ký người soát ở 3926 không bị nguồn máy thay', () => assert.ok(dungTheChoNhom('3926').net.lamViec.nguoiSoatThay));
ca('toàn kho: nguồn mới không ngược với ô người soát đã ghi không dùng, chỉ lấp ô trống', () => {
  const ky = xacNhanKhongDung();
  for (const n of cacNhom()) for (const [id, x] of Object.entries(dungTheChoNhom(n).net)) {
    if (x.trongTenDong.length) assert.ok(!x.soDieuKien && !x.trongLoiVanNhom.length && !(ky[n] || {})[id], `${n}.${id}`);
  }
});

const HP = (x, them = {}) => dungThe('9902', {}, { tenNhom: { idNut: 'x', nguyenVan: 'Quả, khô' }, tenDong: [{ ma: '990210', nguyenVan: '- Đã xay' }], haiPhieu: { dang: x }, ...them }).net.dang;
ca('ô hai mô hình thấy: đúng nguyên văn thì là CÓ và chỉ hỏi đúng bậc của mã', () => {
  assert.deepEqual(HP({ truc: 'dang.hinhThai', ma: '990210', trich: 'Đã xay' }).trongHaiPhieu, { truc: 'dang.hinhThai', ma: '990210', bac: 6, trich: 'Đã xay' });
  const t = dungTheChoNhom('0901'); assert.ok(t.net.dang.trongHaiPhieu); assert.equal(netDuocHoiTaiBac(t, 'dang', t.net.dang.trongHaiPhieu.bac), true);
});
ca('ô hai mô hình thấy: chữ không có trong biểu, sai mã, trục của nét khác, hoặc nơi gọi không truyền thì không nhận', () => {
  for (const x of [{ truc: 'dang.hinhThai', ma: '9902', trich: 'Đã xay' }, { truc: 'dang.hinhThai', ma: '9903', trich: 'khô' }, { truc: 'chatLieu.vatLieu', ma: '9902', trich: 'khô' }, null]) assert.equal(HP(x).trangThai, 'CHUA_THAY');
  assert.equal(HP({ truc: 'dang.hinhThai', ma: '9902', trich: 'khô' }, { haiPhieu: undefined }).trangThai, 'CHUA_THAY');
});
ca('toàn kho: mọi ô trong net-hai-phieu.json đều được thẻ nhận, không đụng ô có nguồn khác hay ô người soát đã ký', () => {
  const ky = xacNhanKhongDung(); let so = 0;
  for (const [n, v] of Object.entries(netHaiPhieu())) { const t = dungTheChoNhom(n); for (const id of Object.keys(v)) { so += 1; const x = t.net[id]; assert.ok(x.trongHaiPhieu && !x.soDieuKien && !x.trongLoiVanNhom.length && !x.trongTenDong.length && !x.nguoiSoatThay && !(ky[n] || {})[id], `${n}.${id}`); } }
  assert.ok(so > 600);
});
ca('ô chỉ một mô hình thấy được ghi riêng: có thật trong danh sách, không trùng, không nằm trong danh sách đã bỏ', () => {
  const j = require('../data/ban-chat/net-hai-phieu.json');
  assert.equal(new Set(j.chiMotPhieu).size, j.chiMotPhieu.length); assert.ok(j.chiMotPhieu.length > 0);
  for (const k of j.chiMotPhieu) { const [n, id] = k.split('.'); assert.ok(j.o[n] && j.o[n][id], k); assert.ok(!(j.boSauDocLai[id] || []).includes(n), k); }
});
ca('cụm từ chỉ nằm trong vế "đã hoặc chưa", "có hoặc không" thì không nhận; ngoài vế đó thì vẫn nhận', () => {
  const thu = (ten, trich) => dungThe('9902', {}, { tenNhom: { idNut: 'x', nguyenVan: ten }, haiPhieu: { dang: { truc: 'dang.hinhThai', ma: '9902', trich } } }).net.dang.trangThai;
  for (const [ten, trich] of [['Đậu tương, đã hoặc chưa vỡ mảnh', 'đã hoặc chưa vỡ mảnh'], ['Muối, có hoặc không ở trong dung dịch nước; nước biển', 'trong dung dịch nước'], ['Than non, đã hoặc chưa nghiền thành bột, nhưng chưa đóng bánh', 'nghiền thành bột']]) assert.equal(thu(ten, trich), 'CHUA_THAY', ten);
  for (const [ten, trich] of [['Than non, đã hoặc chưa nghiền thành bột, nhưng chưa đóng bánh', 'chưa đóng bánh'], ['Đá quý, đã hoặc chưa gia công nhưng chưa xâu thành chuỗi', 'chưa xâu thành chuỗi'], ['Thảm, tạo búi, đã hoặc chưa hoàn thiện', 'tạo búi'], ['Dạng tờ đơn, có hoặc không gấp', 'Dạng tờ đơn, có hoặc không gấp']]) assert.equal(thu(ten, trich), 'CO', ten);
});
ca('49 ô bỏ sau khi QT soát #3384 không còn trong kho, và nằm ở danh sách đã bỏ', () => {
  const j = require('../data/ban-chat/net-hai-phieu.json');
  for (const [n, id] of [['1201', 'dang'], ['9111', 'cheBien'], ['8212', 'cheBien'], ['8804', 'lamViec']]) { assert.ok(!(j.o[n] || {})[id], `${n}.${id}`); assert.ok(j.boSauDocLai[id].includes(n), `${n}.${id}`); }
  // hai ô sau đó quay lại, nhưng bằng chú giải Chương chứ không bằng chữ của Biểu
  for (const [n, id] of [['2501', 'dang'], ['8205', 'chatLieu']]) assert.ok(j.o[n][id].chuGiai && j.tuChuGiai.includes(`${n}.${id}`), `${n}.${id}`);
  for (const [id, ds] of Object.entries(j.boSauDocLai)) for (const n of ds) assert.ok(!(j.o[n] || {})[id], `${n}.${id}`);
});
ca('ô dò bằng từ khoá ghi riêng nguồn, có hiệu lực trên thẻ', () => {
  const j = require('../data/ban-chat/net-hai-phieu.json'); assert.equal(j.doTuKhoa.length, 120); assert.equal(new Set(j.doTuKhoa).size, 120);
  for (const k of j.doTuKhoa) { const [n, id] = k.split('.'); assert.ok(dungTheChoNhom(n).net[id].trongHaiPhieu, k); assert.ok(!j.chiMotPhieu.includes(k), k); }
  assert.equal(dungTheChoNhom('7415').net.cheBien.trongHaiPhieu.trich, 'đã được ren');
  // 8713 bỏ vì vế "có hoặc không" ở tên nhóm; dòng 8713.10 thì phân biệt thật
  assert.deepEqual([dungTheChoNhom('8713').net.lamViec.trongHaiPhieu.ma, dungTheChoNhom('8713').net.lamViec.trongHaiPhieu.trich], ['871310', 'không có cơ cấu đẩy cơ khí']);
});
ca('ô lấy từ chú giải Chương: chỉ nhận chữ có trong đúng nút chú giải của Chương đó, hoặc nút tự ghi áp dụng cho toàn bộ Danh mục', () => {
  const cg = { 'chuong:99:cg:1': 'Nhóm 99.02 chỉ gồm quả đã đánh bóng, đã hoặc chưa cắt', 'chuong:98:cg:1': 'Nhóm này gồm quả đã đánh bóng', 'chuong:97:cg:1': 'Trong toàn bộ Danh mục, quả là quả đã đánh bóng' };
  const thu = (x, chuGiai = cg) => HP({ truc: 'dang.hinhThai', ma: '9902', trich: 'đã đánh bóng', chuGiai: 'chuong:99:cg:1', ...x }, { chuGiai });
  assert.deepEqual(thu({}).trongHaiPhieu, { truc: 'dang.hinhThai', ma: '9902', bac: 4, chuGiai: 'chuong:99:cg:1', trich: 'đã đánh bóng' });
  assert.equal(thu({ chuGiai: 'chuong:97:cg:1' }).trangThai, 'CO');
  for (const x of [{ chuGiai: 'chuong:98:cg:1' }, { chuGiai: 'chuong:99:cg:7' }, { chuGiai: '' }, { chuGiai: null }, { trich: 'đã nung' }, { trich: 'đã hoặc chưa cắt' }, { ma: '990210' }]) assert.equal(thu(x).trangThai, 'CHUA_THAY', JSON.stringify(x));
  assert.equal(thu({}, {}).trangThai, 'CHUA_THAY');
  const j = require('../data/ban-chat/net-hai-phieu.json'); assert.equal(j.tuChuGiai.length, 280); assert.equal(new Set([...j.tuChuGiai, ...j.doTuKhoa, ...j.chiMotPhieu]).size, 280 + j.doTuKhoa.length + j.chiMotPhieu.length);
  assert.deepEqual(Object.entries(j.o).flatMap(([n, v]) => Object.entries(v).filter(([, x]) => x.chuGiai).map(([id]) => `${n}.${id}`)).sort(), j.tuChuGiai);
  for (const k of j.tuChuGiai) { const [n, id] = k.split('.'); assert.ok(dungTheChoNhom(n).net[id].trongHaiPhieu.chuGiai, k); }
});
ca('tên dòng thuế: cụm chỉ nằm trong vế "đã hoặc chưa", "có hoặc không" thì không nhận; ngoài vế đó vẫn nhận', () => {
  for (const [n, id] of [['2701', 'cheBien'], ['2932', 'cheBien'], ['9018', 'dang'], ['9507', 'dang']]) assert.equal(dungTheChoNhom(n).net[id].trongTenDong.length, 0, `${n}.${id}`);
  assert.equal(dungTheChoNhom('2702').net.dang.trongHaiPhieu.trich, 'chưa đóng bánh');
  assert.equal(dungTheChoNhom('8903').net.lamViec.trongHaiPhieu.trich, 'có thể bơm hơi');
  assert.equal(boVeCaHai('than, đã hoặc chưa nghiền thành bột, nhưng chưa đóng bánh').includes('nghiền'), false);
  assert.equal(boVeCaHai('than, đã hoặc chưa nghiền nhưng chưa đóng bánh').includes('chưa đóng bánh'), true);
  assert.equal(boVeCaHai('đá phiến, đã hoặc chưa đẽo thô hoặc mới chỉ cắt, bằng cưa').includes('mới chỉ cắt'), true); // giới hạn thật: gia công hơn sang 68.03
});
ca('phiếu lượt 2 và lượt 5 CEO đã ký: ô nào cũng có lời ký đúng cụm; câu hỏi định nghĩa công dụng còn chờ', () => {
  const D = '../docs/giao-viec/so-tay/xac-nhan-net/cum-khong-dung-'; const p = require(`${D}2.json`); const ky = xacNhanKhongDung(); let so = 0;
  for (const x of [p, require(`${D}5.json`)]) {
    assert.equal(x.trangThai, 'DA_KY');
    for (const c of x.cum) for (const n of c.nhom) { so += 1; assert.equal(dungTheChoNhom(n).net[c.net].trangThai, 'KHONG_DUNG', `${n}.${c.net}`); assert.equal(ky[n][c.net].theo, `cum:${c.ma}`, `${n}.${c.net}`); }
  }
  for (const n of p.choDinhNghiaTenHangNoiCongDung) { assert.equal(dungTheChoNhom(n).net.congDung.trangThai, 'CHUA_THAY', n); assert.ok(!p.cum.find((c) => c.net === 'congDung').nhom.includes(n), n); }
  assert.equal(so, 418);
  assert.equal(dungTheChoNhom('2523').net.cheBien.trangThai, 'CO'); // clanhke chưa nghiền ở 2523.10, xi măng là clanhke đã nghiền
});
ca('phiếu ký lượt 3, 4 còn chờ CEO: ô nào cũng đang trống, không trùng ô để riêng, không trùng câu hỏi định nghĩa', () => {
  const D = '../docs/giao-viec/so-tay/xac-nhan-net/'; const p2 = require(`${D}cum-khong-dung-2.json`); const p = require(`${D}cum-khong-dung-3.json`); const p4 = require(`${D}cum-khong-dung-4.json`); const p5 = require(`${D}cum-khong-dung-5.json`); const ky = xacNhanKhongDung();
  assert.equal(p.trangThai, 'CHO_KY'); assert.equal(p4.trangThai, 'CHO_KY');
  const o = (x) => x.cum.flatMap((c) => c.nhom.map((n) => `${n}.${c.net}`)); const moi = [...o(p), ...o(p4)]; const rieng = [...p.deRieng, ...p5.deRieng]; const dinhNghia = p2.choDinhNghiaTenHangNoiCongDung.map((n) => `${n}.congDung`);
  const tat = [...moi, ...dinhNghia, ...rieng]; assert.equal(new Set(tat).size, tat.length);
  for (const k of [...moi, ...rieng]) { const [n, id] = k.split('.'); assert.equal(dungTheChoNhom(n).net[id].trangThai, 'CHUA_THAY', k); assert.ok(!(ky[n] || {})[id], k); }
  assert.deepEqual([o(p).length, o(p4).length, rieng.length], [470, 51, 32]);
  // bốn phần phủ hết mọi ô còn trống của cả kho
  assert.equal(cacNhom().reduce((s, n) => s + Object.values(dungTheChoNhom(n).net).filter((x) => x.trangThai === 'CHUA_THAY').length, 0), tat.length);
  // cụm S chỉ ký được khi nét quy trình của nhóm đó đã có
  for (const n of p.cum.find((c) => c.ma === 'S').nhom) assert.equal(dungTheChoNhom(n).net.cheBien.trangThai, 'CO', n);
});
ca('tên nhóm: vế "đã hoặc chưa", "có hoặc không" không làm thành nét; chữ nằm sau vế vẫn giữ', () => {
  for (const [n, id] of [['3803', 'cheBien'], ['2505', 'cheBien'], ['8207', 'lamViec'], ['8307', 'dang']]) assert.equal(dungTheChoNhom(n).net[id].trongLoiVanNhom.length, 0, `${n}.${id}`);
  assert.ok(dungTheChoNhom('3004').net.congDung.trongLoiVanNhom.some((x) => x.cum.includes('phòng bệnh')));
  assert.ok(dungTheChoNhom('7102').net.congDung.trangThai === 'CO');
});
ca('ô ký theo cụm hoặc theo định nghĩa không làm đáp án mẫu cho mô hình; ô CEO ký riêng thì vẫn làm', () => {
  const ky = xacNhanKhongDung(); let so = 0;
  for (const n of cacNhom()) { const d = taoDong(n); if (!d) continue; for (const x of d.net) if (x.doiChung === 'KHONG') { so += 1; assert.ok(!ky[n][x.id].theo, `${n}.${x.id}`); } }
  assert.equal(so, 7); const d2808 = taoDong('2808'); assert.ok(!d2808 || !d2808.net.some((x) => x.id === 'chatLieu'));
});
ca('ô do mô hình đọc ra không quay lại làm đáp án mẫu cho mô hình', () => {
  for (const [n, v] of Object.entries(netHaiPhieu())) { const d = taoDong(n); if (d) for (const id of Object.keys(v)) assert.ok(!d.net.some((x) => x.id === id), `${n}.${id}`); }
});

console.log(`test-ban-chat-hai-phieu-net: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
