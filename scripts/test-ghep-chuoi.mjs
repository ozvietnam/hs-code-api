import './test-isolate-data.mjs';
// Test đơn vị cho bộ ghép chuỗi (lib/tri-thuc/ghep-chuoi.js, khế ước S9). Không LLM, không mạng.
// Phần "luật" dùng thứ tự đọc GIẢ (tiêm qua opts.lapCacTruongHop) để không phụ thuộc phễu; câu hỏi lấy từ cửa S8 thật trên bốn nhóm
// thép cán phẳng (trục chiều rộng, phủ mạ, cách cán đọc từ chữ tên nhóm trong biểu thuế).
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-ghep-chuoi');
const G = require('../lib/tri-thuc/ghep-chuoi.js');
const { moSoCa, nhanTraLoi } = require('../lib/tri-thuc/hoi-thoai.js');

const THEP = ['7210', '7212', '7208', '7209'];
const gia = (thuTuDoc) => async () => ({ thuTuDoc });
const mo = (loiKhach = 'Thép không hợp kim cán phẳng') => moSoCa({ maLuot: 't', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach });
const traLoi = (soCa, khoa, giaTri, chu) => nhanTraLoi(soCa, { loiKhach: chu, duKien: [{ khoa, giaTri, bangChung: { loai: 'TIEN_TRI' } }] });
const luot = (soCa, thuTuDoc = THEP, them = {}) => G.chayMotLuotGhepChuoi(soCa, { lapCacTruongHop: gia(thuTuDoc), ...them });

// ── Chữ dùng để tìm ứng viên ──
kiem('chữ tìm ứng viên gồm lời mô tả và tài liệu, không gồm lượt trả lời câu đóng', G.chuCuaKhach({ vanBanKhach: [{ luot: 1, vai: 'KHACH', chu: 'thép cuộn' }, { luot: 2, vai: 'KHACH', chu: 'Có', traLoiCho: ['k'] }, { luot: 3, vai: 'TAI_LIEU', chu: 'mạ kẽm' }] }) === 'thép cuộn ; mạ kẽm');
kiem('sổ ca rỗng hoặc hỏng không ném lỗi', G.chuCuaKhach(null) === '' && G.chuCuaKhach({ vanBanKhach: [null, {}] }) === '');
{
  const t0 = Date.now();
  G.chuCuaKhach({ vanBanKhach: [{ luot: 1, vai: 'KHACH', chu: 'không rõ '.repeat(40000) }] });
  kiem('chữ 40.000 từ lặp: dưới 2 giây và bị cắt ở trần', Date.now() - t0 < 2000 && G.chuCuaKhach({ vanBanKhach: [{ luot: 1, vai: 'KHACH', chu: 'a '.repeat(40000) }] }).length <= 4000);
}

// ── Lượt đầu: chưa có dữ kiện ──
const s0 = mo();
const truoc = JSON.stringify(s0);
const r1 = await luot(s0);
kiem('lượt đầu: ứng viên bậc 4 đúng bằng các nhóm đọc đầu, theo đúng thứ tự', r1.soCa.ungVien.bac === 4 && r1.soCa.ungVien.conSong.join() === THEP.join() && r1.soCa.ungVien.biLoai.length === 0);
kiem('lượt đầu: máy dừng hỏi, tối đa ba câu, câu nào cũng là câu dữ kiện có lựa chọn ghi giu', r1.loiRa.loai === 'DUNG_HOI' && r1.loiRa.cauHoi.length >= 1 && r1.loiRa.cauHoi.length <= 3 && r1.loiRa.cauHoi.every((c) => c.loaiCau === 'DU_KIEN' && c.luaChon.every((o) => Array.isArray(o.giu) && o.giu.length)));
kiem('lượt đầu: ghi vết ghép chuỗi ở chặng bậc 4', r1.soCa.ghepChuoi.chang === 'BAC_4' && r1.soCa.ghepChuoi.docDau.join() === THEP.join());
kiem('không sửa sổ ca đầu vào', JSON.stringify(s0) === truoc);
kiem('chạy lại cho cùng kết quả', JSON.stringify(await luot(s0)) === JSON.stringify(r1));
kiem('chỉ lấy số nhóm đọc đầu theo trần: nhóm thứ sáu trở đi không vào ứng viên', (await luot(s0, [...THEP, '8544', '7226', '7228'])).soCa.ungVien.conSong.length === G.SO_NHOM_HOI);
kiem('mã không phải bốn chữ số trong thứ tự đọc bị bỏ', (await luot(s0, ['7210', '72', 'abcd', '7212'])).soCa.ungVien.conSong.join() === '7210,7212');

// ── Trả lời rồi đi tiếp ──
const s1 = traLoi(r1.soCa, 'truc:PHU_MA', 'DA_PHU_MA', 'Đã phủ, mạ hoặc tráng');
const r2 = await luot(s1);
kiem('trả lời "đã phủ mạ": còn 72.10 và 72.12, hai nhóm kia bị loại kèm căn cứ và khoá dữ kiện', r2.soCa.ungVien.conSong.join() === '7210,7212' && r2.soCa.ungVien.biLoai.map((b) => b.ma).sort().join() === '7208,7209' && r2.soCa.ungVien.biLoai.every((b) => b.canCuCau.length && b.duKien.join() === 'truc:PHU_MA'));
kiem('câu trả lời câu đóng không làm đổi tập nhóm đọc đầu', r2.soCa.ghepChuoi.docDau.join() === THEP.join());
kiem('sau khi loại bớt nhóm, máy hỏi tiếp câu tách các nhóm còn lại (câu chiều rộng dựng lại cho hai nhóm còn sống)', r2.loiRa.loai === 'DUNG_HOI' && r2.loiRa.cauHoi.some((c) => c.khoa === 'truc:CHIEU_RONG' && c.ungVienPhanBiet.join() === '7210,7212'));
kiem('câu đã có dữ kiện không được hỏi lại', r2.loiRa.loai !== 'DUNG_HOI' || r2.loiRa.cauHoi.every((c) => c.khoa !== 'truc:PHU_MA'));
{
  const sKhongRo = traLoi(r1.soCa, 'truc:PHU_MA', 'KHONG_RO', 'Không rõ');
  const r = await luot(sKhongRo);
  kiem('trả lời không rõ: không loại nhóm nào', r.soCa.ungVien.conSong.join() === THEP.join() && r.soCa.ungVien.biLoai.length === 0);
}
{
  const sHong = nhanTraLoi(r1.soCa, { loiKhach: 'đã mạ', duKien: [{ khoa: 'truc:PHU_MA', giaTri: 'DA_PHU_MA', bangChung: { loai: 'LOI_KHACH', trich: 'chữ này khách không hề nói' } }] });
  const r = await luot(sHong);
  kiem('CA NGƯỢC: dữ kiện có bằng chứng không đứng được thì không được dùng để loại nhóm', r.soCa.ungVien.conSong.join() === THEP.join());
}

// ── Còn đúng một nhóm: giao bộ đi bậc đi tiếp ──
const s2 = traLoi(r2.soCa, 'truc:CHIEU_RONG', 'DUOI_600', 'Dưới 600 mm');
const r3 = await luot(s2);
kiem('còn một nhóm: chuyển sang chặng 6 và 8 số với đúng nhóm đó, ghi cách cô lập', r3.soCa.ghepChuoi.chang === 'BAC_6_8' && r3.soCa.ghepChuoi.nhom4 === '7212' && r3.soCa.ghepChuoi.coLapBang === 'LOAI_TRU_TRONG_NHOM_DOC_DAU');
kiem('các nhóm đã loại ở bậc 4 vẫn nằm trong sổ ca kèm căn cứ', ['7208', '7209', '7210'].every((m) => r3.soCa.ungVien.biLoai.some((b) => String(b.ma) === m && b.canCuCau.length)));
kiem('mọi ứng viên còn sống ở chặng dưới đều thuộc nhóm đã cô lập', r3.soCa.ungVien.conSong.length >= 1 && r3.soCa.ungVien.conSong.every((m) => String(m).replace(/^bieu:/, '').startsWith('7212')));
kiem('CA NGƯỢC: bộ ghép chuỗi không tự chốt; chưa có vết tới bậc 8 thì lối ra không phải CHOT', r3.loiRa.loai !== 'CHOT');
{
  const r = await luot(mo(), ['7212']);
  kiem('chỉ một nhóm đọc đầu: đi thẳng chặng dưới, ghi rõ là không qua loại trừ', r.soCa.ghepChuoi.chang === 'BAC_6_8' && r.soCa.ghepChuoi.coLapBang === 'CHI_MOT_NHOM_DOC_DAU');
}

// ── Không có ứng viên từ thứ tự đọc ──
{
  const r = await luot(mo('xyz'), []);
  kiem('thứ tự đọc rỗng: giữ hành vi của cầu nối S7, ghi rõ chặng', r.soCa.ghepChuoi.chang === 'BO_DI_BAC_TU_DAU' && ['CHUYEN_GIA', 'DUNG_HOI', 'CO_DIEU_KIEN', 'THU_LAI'].includes(r.loiRa.loai));
  const loi = await G.chayMotLuotGhepChuoi(mo('xyz'), { lapCacTruongHop: async () => { throw new Error('hỏng'); } });
  kiem('phễu ném lỗi: không ném ra ngoài, rơi về cầu nối S7', loi.soCa.ghepChuoi.chang === 'BO_DI_BAC_TU_DAU');
}

// ── Hết câu để hỏi ──
{
  const r = await luot(mo('Động cơ và sách'), ['8501', '4901']);
  kiem('hai nhóm không có câu phân biệt: trả lời có điều kiện, bảng có đủ cả hai nhóm, không treo', r.loiRa.loai === 'CO_DIEU_KIEN' && ['8501', '4901'].every((m) => r.loiRa.dapAnDieuKien.some((n) => String(n.ma) === m)));
}

xong();
