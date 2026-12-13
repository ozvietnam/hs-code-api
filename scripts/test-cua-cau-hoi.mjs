import './test-isolate-data.mjs';
// Test đơn vị cho cửa hợp nhất câu hỏi (lib/tri-thuc/cua-cau-hoi.js, khế ước S8). Chỉ đọc, 0 lượt LLM, không mạng.
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-cua-cau-hoi');
const C = require('../lib/tri-thuc/cua-cau-hoi.js');

const cau = (o = {}) => ({
  khoa: 'k1', nguon: 'SO_TAY', doTin: 'NGUOI_DUYET', noiDung: 'Hàng đã được lên men chưa?', ungVienPhanBiet: ['0401', '0403'],
  luaChon: [{ value: 'CO', labelVi: 'Có', giu: ['0403'] }, { value: 'KHONG', labelVi: 'Không', giu: ['0401'] }],
  canCuCau: [{ nguon: 'so-tay.0403', trich: 'đã lên men' }], vaiTroNguoiTraLoi: 'KHACH_MUA', hinhThucThuThap: 'CHON_1_CHAM', ...o,
});
const UV = ['0401', '0403', '0402'];
const lyDo = (r) => r.biLoc.map((b) => b.lyDo);

// ── Phân loại câu ──
kiem('câu gọi tới nhóm là câu tham chiếu', C.phanLoaiCau('Hàng có thuộc nhóm 32.08 không?') === 'THAM_CHIEU');
kiem('câu gọi tới dải nhóm là câu tham chiếu', C.phanLoaiCau('Hàng thuộc các nhóm từ 04.01 đến 04.04?') === 'THAM_CHIEU');
kiem('câu gọi tới chương, phần viết hoa, chú giải là câu tham chiếu', ['Vải thuộc Chương 59?', 'Máy thuộc Phần XVI?', 'Có thoả chú giải 2?'].every((t) => C.phanLoaiCau(t) === 'THAM_CHIEU'));
kiem('chữ "thành phần vi sinh" không bị nhận nhầm là câu gọi tới Phần', C.phanLoaiCau('Thành phần vi sinh vật có lợi là gì?') === 'DU_KIEN');
kiem('câu về số đo không bị nhận nhầm', C.phanLoaiCau('Chiều rộng của hàng là bao nhiêu mm?') === 'DU_KIEN');
kiem('đầu vào rỗng hoặc không phải chuỗi không ném lỗi', C.phanLoaiCau(null) === 'DU_KIEN' && C.phanLoaiCau(undefined) === 'DU_KIEN' && C.phanLoaiCau(12) === 'DU_KIEN');

// ── Tách được ứng viên ──
kiem('câu hai nhánh giữ hai mã khác nhau thì tách được', C.cauTachDuoc(cau(), UV));
kiem('mọi lựa chọn giữ cùng một tập thì không tách được', !C.cauTachDuoc(cau({ luaChon: [{ value: 'CO', giu: ['0401', '0403'] }, { value: 'KHONG', giu: ['0401', '0403'] }] }), UV));
kiem('lựa chọn không giữ mã nào thì không tách được', !C.cauTachDuoc(cau({ luaChon: [{ value: 'CO', giu: ['0403'] }, { value: 'KHONG', giu: [] }] }), UV));
kiem('lựa chọn giữ mã ngoài phạm vi của câu thì không tách được', !C.cauTachDuoc(cau({ luaChon: [{ value: 'CO', giu: ['0403'] }, { value: 'KHONG', giu: ['9999'] }] }), UV));
kiem('có mã không lựa chọn nào giữ thì không tách được', !C.cauTachDuoc(cau({ ungVienPhanBiet: ['0401', '0402', '0403'] }), UV));
kiem('mã của câu không còn sống thì không tách được', !C.cauTachDuoc(cau(), ['0403', '0402']));
kiem('ứng viên 8 số vẫn khớp câu 4 số theo tiền tố', C.cauTachDuoc(cau(), ['04011010', '04032011']));

// ── Gộp, lọc ──
{
  const r = C.gopCau([cau()], { ungVien: UV });
  kiem('câu hợp lệ đi qua, uuTien bằng 1, loại câu là dữ kiện', r.cauCoTheHoi.length === 1 && r.cauCoTheHoi[0].uuTien === 1 && r.cauCoTheHoi[0].loaiCau === 'DU_KIEN' && r.biLoc.length === 0);
}
kiem('câu tham chiếu bị lọc', lyDo(C.gopCau([cau({ noiDung: 'Hàng thuộc nhóm 04.03?' })], { ungVien: UV })).join() === 'CAU_THAM_CHIEU');
kiem('câu hai vế với lựa chọn Có / Không bị lọc', lyDo(C.gopCau([cau({ noiDung: 'Hàng là dụng cụ cầm tay, hay là máy đặt trên sàn?' })], { ungVien: UV })).join() === 'CAU_HAI_VE' && lyDo(C.gopCau([cau({ noiDung: 'Hàng dệt kim hay là dệt thoi?' })], { ungVien: UV })).join() === 'CAU_HAI_VE');
kiem('CA NGƯỢC: "một hay nhiều" và câu hai vế có lựa chọn riêng cho từng vế không bị lọc nhầm', C.gopCau([cau({ noiDung: 'Có thay một hay nhiều thành phần tự nhiên không?' })], { ungVien: UV }).cauCoTheHoi.length === 1 && !C.laCauHaiVe({ noiDung: 'Hàng được cán nóng, hay là cán nguội?', luaChon: [{ value: 'CAN_NONG' }, { value: 'CAN_NGUOI' }] }) && !C.laCauHaiVe(null));
kiem('câu nguồn chưa duyệt bị lọc', lyDo(C.gopCau([cau({ doTin: 'AI_NHAP' })], { ungVien: UV })).join() === 'NGUON_CHUA_DUYET');
kiem('câu nhãn độ tin lạ bị lọc như chưa duyệt', lyDo(C.gopCau([cau({ doTin: 'TU_DAT' })], { ungVien: UV })).join() === 'NGUON_CHUA_DUYET');
kiem('câu thiếu căn cứ bị lọc', lyDo(C.gopCau([cau({ canCuCau: [] })], { ungVien: UV })).join() === 'THIEU_CAN_CU' && lyDo(C.gopCau([cau({ canCuCau: [{ nguon: 'x', trich: ' ' }] })], { ungVien: UV })).join() === 'THIEU_CAN_CU');
kiem('câu thiếu vai người trả lời bị lọc', lyDo(C.gopCau([cau({ vaiTroNguoiTraLoi: undefined })], { ungVien: UV })).join() === 'THIEU_VAI_TRO');
kiem('câu không tách được bị lọc', lyDo(C.gopCau([cau()], { ungVien: ['0403'] })).join() === 'KHONG_TACH_UNG_VIEN');
kiem('câu thiếu khoá hoặc chữ bị lọc, phần tử rỗng không ném lỗi', lyDo(C.gopCau([cau({ khoa: '' }), cau({ noiDung: '  ' }), null], { ungVien: UV })).join() === 'THIEU_KHOA_HOAC_CHU,THIEU_KHOA_HOAC_CHU,THIEU_KHOA_HOAC_CHU');
{
  const a = cau({ khoa: 'a', doTin: 'AI_DA_KIEM', noiDung: 'Hàng đã được lên men chưa ?', canCuCau: [{ nguon: 'n1', trich: 't1' }] });
  const b = cau({ khoa: 'b', doTin: 'NGUOI_DUYET', noiDung: 'hàng đã được LÊN MEN chưa', canCuCau: [{ nguon: 'n2', trich: 't2' }] });
  const r = C.gopCau([a, b], { ungVien: UV });
  kiem('hai câu cùng cặp mã, cùng chữ sau chuẩn hoá: giữ câu tin hơn, gộp căn cứ', r.cauCoTheHoi.length === 1 && r.cauCoTheHoi[0].khoa === 'b' && r.cauCoTheHoi[0].canCuCau.length === 2 && lyDo(r).join() === 'TRUNG_CAU' && r.biLoc[0].gopVao === 'b');
  kiem('gộp không sửa câu đầu vào', a.canCuCau.length === 1 && b.canCuCau.length === 1);
}
{
  const r = C.gopCau([cau({ khoa: 'a' }), cau({ khoa: 'b', noiDung: 'Có thay thành phần tự nhiên của sữa bằng chất khác không?' })], { ungVien: UV });
  kiem('hai câu khác chữ trên cùng một cặp mã là hai dữ kiện, không gộp', r.cauCoTheHoi.length === 2 && r.biLoc.length === 0);
}
{
  const xa = cau({ khoa: 'xa', ungVienPhanBiet: ['0402', '0403'], luaChon: [{ value: 'CO', giu: ['0403'] }, { value: 'KHONG', giu: ['0402'] }], noiDung: 'Hàng đã cô đặc chưa?' });
  const gan = cau({ khoa: 'gan' });
  const sau = cau({ khoa: 'sau', ungVienPhanBiet: ['040110', '040120'], luaChon: [{ value: 'CO', giu: ['040110'] }, { value: 'KHONG', giu: ['040120'] }], noiDung: 'Hàm lượng chất béo không quá một phần trăm?' });
  const r = C.gopCau([sau, xa, gan], { ungVien: UV });
  kiem('xếp: câu bậc 4 số trước câu bậc 6 số; câu đụng tới hai mã đứng đầu trước', r.cauCoTheHoi.map((c) => c.khoa).join() === 'gan,xa,sau' && r.cauCoTheHoi.map((c) => c.uuTien).join() === '1,2,3');
  kiem('thống kê: số câu vào bằng số câu hỏi được cộng số câu bị lọc', r.thongKe.soCauVao === r.cauCoTheHoi.length + r.biLoc.length);
}

// ── Áp câu trả lời ──
{
  const q = cau();
  const song = ['0401', '0403', '0402', '04031091'];
  const r = C.apDungTraLoi(song, q, 'KHONG');
  kiem('trả lời Không: loại 0403 và mã 8 số dưới nó, giữ 0401 và mã ngoài phạm vi', r.conSong.join() === '0401,0402' && r.biLoai.map((b) => b.ma).join() === '0403,04031091');
  kiem('mã bị loại mang căn cứ của câu và khoá dữ kiện', r.biLoai.every((b) => b.canCuCau.length === 1 && b.duKien.join() === 'k1'));
  kiem('không rõ thì không loại gì', C.apDungTraLoi(song, q, 'KHONG_RO').biLoai.length === 0 && C.apDungTraLoi(song, q, 'KHONG_RO').conSong.length === 4);
  kiem('giá trị lạ thì không loại gì', C.apDungTraLoi(song, q, 'LA').biLoai.length === 0);
  kiem('không bao giờ loại sạch ứng viên', C.apDungTraLoi(['0403'], q, 'KHONG').conSong.join() === '0403' && C.apDungTraLoi(['0403'], q, 'KHONG').biLoai.length === 0);
  kiem('áp câu trả lời không sửa đầu vào', song.length === 4 && q.luaChon[0].giu.join() === '0403');
  kiem('câu rỗng không ném lỗi', C.apDungTraLoi(song, null, 'CO').conSong.length === 4);
}

// ── Cửa trên dữ liệu thật của kho ──
{
  const r = C.hopNhatCauHoi({ ungVien: ['7210', '7212', '7208', '7209'], moTa: 'Thép không hợp kim cán phẳng' });
  const rong = r.cauCoTheHoi.find((c) => c.khoa === 'truc:CHIEU_RONG');
  kiem('thép cán phẳng: có câu chiều rộng, nhánh dưới 600 chỉ giữ 72.12', Boolean(rong) && rong.luaChon.find((o) => o.value === 'DUOI_600').giu.join() === '7212');
  kiem('thép cán phẳng: mọi câu ra khỏi cửa là câu dữ kiện, có căn cứ, nguồn được hỏi', r.cauCoTheHoi.length >= 3 && r.cauCoTheHoi.every((c) => C.phanLoaiCau(c.noiDung) === 'DU_KIEN' && c.canCuCau.length && C.DO_TIN_DUOC_HOI.includes(c.doTin)));
  kiem('thép cán phẳng: không câu nào còn chữ gợi ý nhánh', r.cauCoTheHoi.every((c) => !c.noiDung.includes('→')));
  const ap = C.apDungTraLoi(['7210', '7212', '7208', '7209', '8544'], rong, 'DUOI_600');
  kiem('áp "dưới 600": còn 72.12 và mã ngoài phạm vi', ap.conSong.join() === '7212,8544' && ap.biLoai.length === 3);
}
kiem('tập ứng viên rỗng, một mã, hoặc mã lạ: trả danh sách rỗng, không ném lỗi', [[], ['7210'], ['0000', '9999'], null].every((uv) => C.hopNhatCauHoi({ ungVien: uv, moTa: '' }).cauCoTheHoi.length === 0));
kiem('tên đầu đọc lạ bị bỏ qua', C.hopNhatCauHoi({ ungVien: ['7210', '7212'], nguon: ['KHONG_CO'] }).cauCoTheHoi.length === 0);
kiem('chạy lại cho cùng kết quả', JSON.stringify(C.hopNhatCauHoi({ ungVien: ['3926', '4016', '8487'], moTa: 'Gioăng cao su' })) === JSON.stringify(C.hopNhatCauHoi({ ungVien: ['3926', '4016', '8487'], moTa: 'Gioăng cao su' })));

// ── Chịu tải (Luật 9, quy tắc 6b) ──
for (const [ten, chuDai] of [['"nhóm 3 " lặp', 'nhóm 3 '.repeat(40000)], ['"Phần I " lặp', 'Phần I '.repeat(40000)], ['"(phải → " lặp', '(phải → '.repeat(40000)], ['khoảng trắng', ' '.repeat(200000) + '?']]) {
  const t0 = Date.now();
  C.phanLoaiCau(chuDai);
  C.gopCau([cau({ noiDung: chuDai })], { ungVien: UV });
  C.hopNhatCauHoi({ ungVien: ['3926', '4016'], moTa: chuDai });
  kiem(`chịu tải ${ten}: dưới 2 giây`, Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

xong();
