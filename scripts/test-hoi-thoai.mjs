import './test-isolate-data.mjs';
// scripts/test-hoi-thoai.mjs — Kiểm lib/tri-thuc/hoi-thoai.js (khế ước S7, ADR-0018): sổ ca, bằng chứng của dữ kiện, luật dừng.
// Bộ ca mẫu của khế ước do scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs chấm; tệp này kiểm phần hành vi mà ca mẫu không phủ:
// nhận lượt, sổ đếm lượt hỏi, thứ tự câu, các nhánh phụ của luật dừng, không sửa đầu vào, chịu tải. Tất định, 0 lượt LLM.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const H = require('../lib/tri-thuc/hoi-thoai');
const mau = require('../docs/hop-dong/mau/s7-tang-hoi-thoai.json').mau;
const ca = (id) => JSON.parse(JSON.stringify(mau.find((m) => m.id === id)));

let passed = 0; let failed = 0;
function test(ten, fn) {
  try { fn(); passed += 1; console.log(`PASS ${ten}`); } catch (e) { failed += 1; console.log(`FAIL ${ten}: ${String(e && e.message).slice(0, 400)}`); }
}

test('1. moSoCa: sổ ca rỗng đúng khuôn; kênh lạ, người trả lời lạ, thiếu lời khách thì ném lỗi', () => {
  const s = H.moSoCa({ maLuot: 'L1', kenh: 'CONG_MCP', nguoiTraLoi: 'LLM_CUA_KHACH', loiKhach: '  Bóng đèn LED 9W  ' });
  assert.equal(s.phienBan, 's7-so-ca@1');
  assert.deepEqual(s.vanBanKhach, [{ luot: 1, vai: 'KHACH', chu: 'Bóng đèn LED 9W' }]);
  assert.deepEqual(s.luotHoi, { daHoi: 0, tranLuot: 4, cauDaHoi: [], cauKhongRo: [] });
  assert.equal(H.TRAN_LUOT_HOI, 4, 'CEO quyết 13/12/2026: tối đa 4 lượt hỏi');
  assert.deepEqual([s.duKien, s.ungVien.conSong, s.cauCoTheHoi, s.vet, s.bacDaChungMinh], [[], [], [], [], null]);
  assert.throws(() => H.moSoCa({ kenh: 'FAX', nguoiTraLoi: 'NGUOI', loiKhach: 'a' }));
  assert.throws(() => H.moSoCa({ kenh: 'ERP', nguoiTraLoi: 'AI_LA', loiKhach: 'a' }));
  assert.throws(() => H.moSoCa({ kenh: 'ERP', nguoiTraLoi: 'NGUOI', loiKhach: '   ' }));
});

test('2. kiemBangChung: lời trích phải nằm nguyên văn trong lời khách, đúng lượt; không phân biệt hoa thường và khoảng trắng', () => {
  const s = H.moSoCa({ kenh: 'TRO_LY', nguoiTraLoi: 'LLM_NHA', loiKhach: 'Động cơ 3 pha,  công suất 15 kW' });
  const bc = (trich, them = {}) => ({ khoa: 'congSuat', giaTri: 'TREN_1_KW', bangChung: { loai: 'LOI_KHACH', trich, ...them } });
  assert.equal(H.kiemBangChung(s, bc('CÔNG SUẤT 15 kw')).hopLe, true);
  assert.equal(H.kiemBangChung(s, bc('công suất 15 kW', { luot: 1 })).hopLe, true);
  const sai = H.kiemBangChung(s, bc('công suất 22 kW'));
  assert.deepEqual([sai.hopLe, sai.giaTri, sai.giaTriGui, sai.biDoiKhongRo, sai.lyDoKhongHopLe], [false, 'KHONG_RO', 'TREN_1_KW', true, 'TRICH_KHONG_CO_TRONG_LOI_KHACH']);
  assert.equal(H.kiemBangChung(s, bc('công suất 15 kW', { luot: 2 })).hopLe, false, 'sai lượt');
  assert.equal(H.kiemBangChung(s, bc('k')).hopLe, false, 'lời trích một ký tự');
  assert.equal(H.kiemBangChung(s, { khoa: 'congSuat', giaTri: 'TREN_1_KW' }).lyDoKhongHopLe, 'THIEU_BANG_CHUNG');
});

test('3. kiemBangChung: KHONG_RO không cần bằng chứng; LUA_CHON chỉ cho người; TIEN_TRI chỉ cho khách giả lập; MAY_SUY cần quy tắc và lời trích', () => {
  const llm = H.moSoCa({ kenh: 'CONG_MCP', nguoiTraLoi: 'LLM_CUA_KHACH', loiKhach: 'Thép cuộn chiều rộng 1200 mm' });
  const nguoi = H.moSoCa({ kenh: 'ERP', nguoiTraLoi: 'NGUOI', loiKhach: 'Thép cuộn' });
  const gia = H.moSoCa({ kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Thép cuộn' });
  assert.deepEqual(H.kiemBangChung(llm, { khoa: 'k', giaTri: 'KHONG_RO' }), { khoa: 'k', giaTri: 'KHONG_RO', bangChung: {}, hopLe: true, biDoiKhongRo: false, lyDoKhongHopLe: null });
  const chon = { khoa: 'k', giaTri: 'A', bangChung: { loai: 'LUA_CHON', khoaCau: 'k', value: 'A' } };
  assert.equal(H.kiemBangChung(nguoi, chon).hopLe, true);
  assert.equal(H.kiemBangChung(llm, chon).hopLe, false, 'chatbot không được dùng LUA_CHON');
  const tt = { khoa: 'k', giaTri: 'A', bangChung: { loai: 'TIEN_TRI' } };
  assert.equal(H.kiemBangChung(gia, tt).hopLe, true);
  assert.equal(H.kiemBangChung(nguoi, tt).hopLe, false);
  assert.equal(H.kiemBangChung(llm, { khoa: 'k', giaTri: 'A', bangChung: { loai: 'MAY_SUY', trich: 'chiều rộng 1200 mm', quyTac: 'soi-truc:CHIEU_RONG' } }).hopLe, true);
  assert.equal(H.kiemBangChung(llm, { khoa: 'k', giaTri: 'A', bangChung: { loai: 'MAY_SUY', trich: 'chiều rộng 1200 mm' } }).hopLe, false, 'thiếu quy tắc');
  assert.equal(H.kiemBangChung(llm, { khoa: 'k', giaTri: 'A', bangChung: { loai: 'TAI_LIEU', trich: 'chiều rộng 1200 mm' } }).hopLe, false, 'lời khách không phải tài liệu');
});

test('4. nhanTraLoi: trả sổ ca mới, không sửa sổ ca cũ; lời khách chỉ thêm; lượt trả lời hợp lệ tính một lượt hỏi', () => {
  const s0 = ca('s7-01').dauVao.soCa;
  const truoc = JSON.stringify(s0);
  const s1 = H.nhanTraLoi(s0, { loiKhach: 'Đuôi xoáy E27', duKien: [{ khoa: 'chonDong8:853952', giaTri: 'REN_XOAY', bangChung: { loai: 'LOI_KHACH', luot: 2, trich: 'đuôi xoáy' } }] });
  assert.equal(JSON.stringify(s0), truoc, 'sổ ca cũ bị sửa');
  assert.deepEqual(s1.vanBanKhach[1], { luot: 2, vai: 'KHACH', chu: 'Đuôi xoáy E27', traLoiCho: ['chonDong8:853952'] });
  assert.equal(s1.vanBanKhach[0].chu, s0.vanBanKhach[0].chu);
  assert.deepEqual([s1.duKien[0].hopLe, s1.duKien[0].giaTri], [true, 'REN_XOAY']);
  assert.deepEqual(s1.luotHoi, { daHoi: 1, tranLuot: 4, cauDaHoi: ['chonDong8:853952'], cauKhongRo: [] });
});

test('5. nhanTraLoi: lượt mà bằng chứng bị bác không tính vào số lượt hỏi; trả lời không rõ thì tính và ghi vào cauKhongRo; trả lời được sau đó thì gỡ khỏi cauKhongRo', () => {
  const s0 = ca('s7-01').dauVao.soCa;
  const K = 'chonDong8:853952';
  const bac = H.nhanTraLoi(s0, { duKien: [{ khoa: K, giaTri: 'REN_XOAY', bangChung: { loai: 'LOI_KHACH', trich: 'đuôi xoáy E27' } }] });
  assert.deepEqual([bac.luotHoi.daHoi, bac.duKien[0].biDoiKhongRo, bac.luotHoi.cauKhongRo.length, bac.luotHoi.luotMienTinh], [0, true, 0, 1]);
  assert.equal(H.quyetLoiRa(bac).loai, 'DUNG_HOI', 'bằng chứng bị bác thì vẫn hỏi lại được câu đó');
  // Hỏi lại rồi mà bằng chứng vẫn bị bác: câu đó thành "không rõ", tính lượt, không hỏi nữa (không treo ca vì hỏi mãi một câu).
  const bac2 = H.nhanTraLoi(bac, { duKien: [{ khoa: K, giaTri: 'REN_XOAY', bangChung: { loai: 'LOI_KHACH', trich: 'đuôi xoáy E27' } }] });
  assert.deepEqual([bac2.luotHoi.daHoi, bac2.luotHoi.cauKhongRo, bac2.duKien[1].hopLe, bac2.duKien[1].biDoiKhongRo, bac2.duKien[1].hetLanHoiLai], [1, [K], false, true, true]);
  assert.ok(!(H.quyetLoiRa(bac2).cauHoi || []).some((c) => c.khoa === K), 'sau lần hỏi lại, câu có bằng chứng bị bác hai lần không được hỏi nữa');
  assert.notEqual(H.quyetLoiRa(bac2).loai, 'CHOT', 'dữ kiện bị bác không bao giờ dẫn tới chốt');
  assert.equal(bac.duKien[0].hetLanHoiLai, undefined, 'lần bị bác đầu tiên không bị đánh dấu hết lần hỏi lại');
  // Trả lời đứng được sau khi đã hết lần hỏi lại vẫn được nhận và gỡ câu khỏi danh sách không rõ.
  const sua = H.nhanTraLoi(bac2, { loiKhach: 'đuôi xoáy', duKien: [{ khoa: K, giaTri: 'REN_XOAY', bangChung: { loai: 'LOI_KHACH', trich: 'đuôi xoáy' } }] });
  assert.deepEqual([sua.luotHoi.daHoi, sua.luotHoi.cauKhongRo], [2, []]);
  // Hai câu khác nhau, mỗi câu bị bác một lần: chưa câu nào hết lần hỏi lại.
  // Câu KHÁC bị bác lần đầu ở một lượt sau: câu đó chưa hết lần hỏi lại, nhưng ca đã dùng hết lượt miễn tính nên lượt này được tính.
  const haiCau = H.nhanTraLoi(bac, { duKien: [{ khoa: 'cauKhac', giaTri: 'X', bangChung: { loai: 'LOI_KHACH', trich: 'không có trong lời khách' } }] });
  assert.deepEqual([haiCau.luotHoi.daHoi, haiCau.luotHoi.cauKhongRo, haiCau.luotHoi.luotMienTinh], [1, [], 1]);
  // Số lượt của một ca có trần: người trả lời trích sai mãi thì sau tranLuot cộng một lượt là hết lượt hỏi, không treo.
  let lap = s0; let soLuot = 0;
  for (; soLuot < 20 && lap.luotHoi.daHoi < lap.luotHoi.tranLuot; soLuot += 1) lap = H.nhanTraLoi(lap, { duKien: [{ khoa: `cau-${soLuot}`, giaTri: 'X', bangChung: { loai: 'LOI_KHACH', trich: 'không có trong lời khách' } }] });
  assert.equal(soLuot, lap.luotHoi.tranLuot + H.TRAN_LUOT_MIEN_TINH, 'trích sai mãi: số lượt bằng trần lượt hỏi cộng số lượt miễn tính');
  // Ca không có dữ kiện nào bị bác thì sổ ca không có trường luotMienTinh.
  assert.equal('luotMienTinh' in H.nhanTraLoi(s0, { loiKhach: 'Tôi không biết', duKien: [{ khoa: K, giaTri: 'KHONG_RO' }] }).luotHoi, false);
  const khongRo = H.nhanTraLoi(s0, { loiKhach: 'Tôi không biết', duKien: [{ khoa: K, giaTri: 'KHONG_RO' }] });
  assert.deepEqual([khongRo.luotHoi.daHoi, khongRo.luotHoi.cauKhongRo], [1, [K]]);
  const sau = H.nhanTraLoi(khongRo, { loiKhach: 'À, đuôi xoáy', duKien: [{ khoa: K, giaTri: 'REN_XOAY', bangChung: { loai: 'LOI_KHACH', trich: 'đuôi xoáy' } }] });
  assert.deepEqual([sau.luotHoi.daHoi, sau.luotHoi.cauKhongRo], [2, []]);
});

test('6. Đi trọn một ca: hỏi một câu, khách trả lời có lời trích, bên gọi cập nhật ứng viên và vết, lượt hai chốt', () => {
  const dau = ca('s7-01').dauVao.soCa;
  const cuoi = ca('s7-02').dauVao.soCa;
  const l1 = H.quyetLoiRa(dau);
  assert.deepEqual([l1.loai, l1.cauHoi.map((c) => c.khoa)], ['DUNG_HOI', ['chonDong8:853952']]);
  const s2 = H.nhanTraLoi(dau, { loiKhach: 'Đuôi xoáy E27, vặn vào đui đèn', duKien: [{ khoa: 'chonDong8:853952', giaTri: 'REN_XOAY', bangChung: { loai: 'LOI_KHACH', luot: 2, trich: 'Đuôi xoáy E27' } }] });
  assert.equal(H.quyetLoiRa(s2).loai, 'CO_DIEU_KIEN', 'bên gọi chưa cập nhật ứng viên: không còn câu để hỏi nên trả lời có điều kiện, chưa được chốt');
  s2.ungVien = cuoi.ungVien; s2.vet = cuoi.vet; s2.bacDaChungMinh = 8; // việc của bộ đi bậc
  assert.deepEqual(H.quyetLoiRa(s2), { loai: 'CHOT', maChot: '85395210' });
});

test('7. Hết lượt hỏi thì không bao giờ hỏi nữa; khách không rõ khi còn lượt thì lý do là NGUOI_TRA_LOI_KHONG_RO; bảng rẽ nhánh phủ mọi ứng viên', () => {
  const s = ca('s7-01').dauVao.soCa;
  s.luotHoi.daHoi = 3;
  assert.equal(H.quyetLoiRa(s).loai, 'DUNG_HOI', 'lượt thứ tư vẫn được hỏi');
  s.luotHoi.daHoi = 4;
  const het = H.quyetLoiRa(s);
  assert.deepEqual([het.loai, het.lyDo, het.dapAnDieuKien.map((n) => n.ma).sort()], ['CO_DIEU_KIEN', 'HET_LUOT_HOI', ['85395210', '85395290']]);
  const kr = ca('s7-01').dauVao.soCa;
  kr.luotHoi = { daHoi: 1, tranLuot: 4, cauDaHoi: ['chonDong8:853952'], cauKhongRo: ['chonDong8:853952'] };
  const r = H.quyetLoiRa(kr);
  assert.deepEqual([r.loai, r.lyDo], ['CO_DIEU_KIEN', 'NGUOI_TRA_LOI_KHONG_RO']);
  assert.deepEqual(r.cauChuyenVai, [{ khoa: 'chonDong8:853952', vaiTroNguoiTraLoi: 'CHUYEN_VIEN_XNK', vaiTroGoc: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM' }]);
  assert.deepEqual(r.goiYTiepTheo, { hanhDong: 'HOI_CHUYEN_GIA_OZ', chuHienThi: 'Hỏi chuyên gia OZ' }, 'khách không rõ thì gợi ý hỏi chuyên gia OZ');
  assert.ok(r.dapAnDieuKien.every((n) => !('macDinh' in n) && !('chonSan' in n)), 'không chọn sẵn nhánh nào');
  // ứng viên không có câu hỏi nào phân biệt vẫn phải có nhánh
  const le = ca('s7-01').dauVao.soCa;
  le.ungVien.conSong.push('85395100'); le.luotHoi.daHoi = 4;
  const r2 = H.quyetLoiRa(le);
  assert.ok(r2.dapAnDieuKien.some((n) => n.ma === '85395100' && n.neu[0].giaTri === 'CHUA_PHAN_BIET'), 'ứng viên 85395100 bị rơi khỏi bảng rẽ nhánh');
  assert.equal(H.quyetLoiRa({ ...ca('s7-01').dauVao.soCa, cauCoTheHoi: [] }).lyDo, 'KHONG_CON_CAU_HOI');
});

test('8. Câu không được phép bị lọc: câu tham chiếu, câu không căn cứ, câu không tách ứng viên, câu ngoài ứng viên, câu thiếu vai', () => {
  const goc = ca('s7-01').dauVao.soCa;
  const q = goc.cauCoTheHoi[0];
  const thu = (sua) => { const s = JSON.parse(JSON.stringify(goc)); sua(s.cauCoTheHoi[0]); return H.quyetLoiRa(s); };
  assert.equal(thu((c) => { c.loaiCau = 'THAM_CHIEU'; }).loai, 'CO_DIEU_KIEN');
  assert.equal(thu((c) => { c.canCuCau = []; }).loai, 'CO_DIEU_KIEN');
  assert.equal(thu((c) => { for (const o of c.luaChon) o.giu = [...q.ungVienPhanBiet]; }).loai, 'CO_DIEU_KIEN');
  assert.equal(thu((c) => { c.ungVienPhanBiet = ['84131100', '84132000']; }).loai, 'CO_DIEU_KIEN');
  assert.equal(thu((c) => { delete c.vaiTroNguoiTraLoi; }).loai, 'CO_DIEU_KIEN');
  assert.equal(thu(() => {}).loai, 'DUNG_HOI');
  for (const r of [thu((c) => { c.loaiCau = 'THAM_CHIEU'; }), thu((c) => { c.canCuCau = []; })]) assert.deepEqual(r.dapAnDieuKien.map((n) => n.ma).sort(), ['85395210', '85395290'], 'lọc câu không được làm rơi ứng viên');
});

test('9. Thứ tự và trần: bậc thấp trước, rồi theo uuTien, rồi theo thứ tự đưa vào; tối đa ba câu một lượt', () => {
  const s = ca('s7-01').dauVao.soCa;
  const q = s.cauCoTheHoi[0];
  const tao = (khoa, pb, them = {}) => ({ ...JSON.parse(JSON.stringify(q)), khoa, ungVienPhanBiet: pb, luaChon: pb.map((m, i) => ({ value: `V${i}`, labelVi: `Lựa chọn ${i}`, giu: [m] })), ...them });
  s.ungVien.conSong = ['85395210', '85395290', '85395100'];
  s.cauCoTheHoi = [tao('dong8-a', ['85395210', '85395290'], { uuTien: 2 }), tao('dong8-b', ['85395210', '85395290'], { uuTien: 1 }), tao('pn6', ['853951', '853952']), tao('dong8-c', ['85395210', '85395290']), tao('dong8-d', ['85395210', '85395290'], { uuTien: 3 })];
  const r = H.quyetLoiRa(s);
  assert.deepEqual([r.loai, r.cauHoi.map((c) => c.khoa)], ['DUNG_HOI', ['pn6', 'dong8-b', 'dong8-a']]);
  assert.equal(H.TRAN_CAU_MOI_LUOT, 3);
});

test('10. Các nhánh phụ: lỗi động cơ thì THU_LAI; hết ứng viên thì chuyển chuyên gia; còn một ứng viên mà vết chưa đạt thì chưa được chốt', () => {
  const s = ca('s7-01').dauVao.soCa;
  assert.deepEqual(H.quyetLoiRa({ ...s, loiDongCo: 'ENGINE_TIMEOUT' }), { loai: 'THU_LAI', lyDo: 'ENGINE_TIMEOUT' });
  assert.deepEqual(H.quyetLoiRa({ ...s, ungVien: { bac: 4, conSong: [], biLoai: [] } }), { loai: 'CHUYEN_GIA', lyDo: 'KHONG_UNG_VIEN' });
  for (const [tt, lyDo] of [['TACH_DONG', 'HANG_PHUC_HOP_TACH_DONG'], ['CHUA_PHU_TU_DIEN', 'CHUA_PHU_TU_DIEN'], ['CHUA_DU_CAN_CU', 'CHUA_DU_CAN_CU']]) assert.deepEqual(H.quyetLoiRa({ ...s, trangThaiBoDiBac: tt }), { loai: 'CHUYEN_GIA', lyDo });
  const chot = ca('s7-02').dauVao.soCa;
  assert.equal(H.quyetLoiRa(chot).loai, 'CHOT');
  assert.deepEqual(H.quyetLoiRa({ ...chot, vet: chot.vet.slice(0, 3) }), { loai: 'CHUYEN_GIA', lyDo: 'CHUA_DU_CAN_CU' }, 'vết mới tới bậc 6');
  assert.deepEqual(H.quyetLoiRa({ ...chot, vet: [] }), { loai: 'CHUYEN_GIA', lyDo: 'CHUA_DU_CAN_CU' });
  const mat = JSON.parse(JSON.stringify(chot)); mat.duKien[0].bangChung.trich = 'chân ghim G4';
  assert.deepEqual(H.quyetLoiRa(mat), { loai: 'CHUYEN_GIA', lyDo: 'CHUA_DU_CAN_CU' }, 'dữ kiện dùng để loại không còn đứng được thì không được chốt');
});

test('10b. Luật R1c (tiền lệ lệch mã): bộ đi bậc tới lá 8 số theo luật nhưng có thông báo cùng tên khác mã thì ra mã có điều kiện nhiều dòng, không chốt, không một dòng', () => {
  const chot = ca('s7-02').dauVao.soCa;
  const maLuat = chot.ungVien.conSong[0];
  const tl = { maTheoLuat: maLuat, phuongAn: [{ ma: '85423900', soTb: '1234/TB-TCHQ', tenHang: 'Vi mạch điều khiển' }] };
  const s = { ...chot, trangThaiBoDiBac: 'TIEN_LE_LECH_MA', tienLeLech: tl, ungVien: { bac: 8, conSong: [maLuat, '85423900'], biLoai: [] } };
  const lr = H.quyetLoiRa(s);
  assert.equal(lr.loai, 'CO_DIEU_KIEN');
  assert.equal(lr.lyDo, 'TIEN_LE_LECH_MA');
  assert.deepEqual(lr.dapAnDieuKien.map((n) => n.ma), [maLuat, '85423900']);
  assert.equal(lr.dapAnDieuKien[0].neu[0].giaTri, 'THEO_LUAT');
  assert.ok(lr.dapAnDieuKien[0].canCuCau.length >= 1 && lr.dapAnDieuKien[0].canCuCau.every((c) => /^bieu:/.test(c.idCau)), 'dòng theo luật dẫn vết biểu thuế');
  assert.deepEqual(lr.dapAnDieuKien[1].canCuCau, [{ idCau: 'tb:1234/TB-TCHQ', nguyenVan: 'Vi mạch điều khiển' }]);
  assert.ok(!lr.maChot && lr.dapAnDieuKien.every((n) => !n.macDinh && !n.chonSan), 'không chọn sẵn nhánh nào');
  assert.equal(lr.goiYTiepTheo.hanhDong, 'HOI_CHUYEN_GIA_OZ');
  // Thiếu phương án hay chỉ còn một ứng viên thì không dùng R1c: rơi về đường cũ.
  assert.notEqual(H.quyetLoiRa({ ...s, tienLeLech: null }).lyDo, 'TIEN_LE_LECH_MA');
  assert.notEqual(H.quyetLoiRa({ ...s, ungVien: { bac: 8, conSong: [maLuat], biLoai: [] } }).lyDo, 'TIEN_LE_LECH_MA');
});

test('11. Mâu thuẫn: hỏi đúng một câu xác nhận trên khoá trái nhau; hết lượt hoặc không có câu để hỏi thì chuyển chuyên gia; quyetLoiRa không sửa đầu vào', () => {
  const s = ca('s7-05').dauVao.soCa;
  const truoc = JSON.stringify(s);
  const r = H.quyetLoiRa(s);
  assert.deepEqual([r.loai, r.cauHoi.length, r.cauHoi[0].khoa, r.cauHoi[0].xacNhanMauThuan], ['DUNG_HOI', 1, 'truc:CHIEU_RONG', true]);
  assert.equal(JSON.stringify(s), truoc);
  assert.deepEqual(H.quyetLoiRa({ ...s, luotHoi: { ...s.luotHoi, daHoi: 4 } }), { loai: 'CHUYEN_GIA', lyDo: 'MAU_THUAN_DU_KIEN' });
  assert.deepEqual(H.quyetLoiRa({ ...s, cauCoTheHoi: [] }), { loai: 'CHUYEN_GIA', lyDo: 'MAU_THUAN_DU_KIEN' });
});

test('12. Chống treo máy: lời khách 40.000 từ lặp vẫn mở sổ, nhận lượt, kiểm bằng chứng và quyết lối ra dưới 2 giây (luật 9 quy tắc 6b)', () => {
  for (const tu of ['thép ', 'chiều rộng 12 mm ', '  \t ', 'a\n']) {
    const dai = tu.repeat(40000);
    const t0 = Date.now();
    const s = H.moSoCa({ kenh: 'CONG_MCP', nguoiTraLoi: 'LLM_CUA_KHACH', loiKhach: `Bóng đèn ${dai}` });
    const s2 = H.nhanTraLoi(s, { loiKhach: dai, duKien: [{ khoa: 'k', giaTri: 'A', bangChung: { loai: 'LOI_KHACH', trich: dai.slice(0, 5000) } }] });
    H.quyetLoiRa(s2);
    assert.ok(s.vanBanKhach[0].chu.length <= 20000, 'lời khách phải được cắt');
    assert.ok(Date.now() - t0 < 2000, `chậm với "${JSON.stringify(tu)}": ${Date.now() - t0} ms`);
  }
});

console.log(`test-hoi-thoai: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
