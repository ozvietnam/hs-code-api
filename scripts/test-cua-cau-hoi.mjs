import './test-isolate-data.mjs';
// Test đơn vị cho cửa hợp nhất câu hỏi (lib/tri-thuc/cua-cau-hoi.js, khế ước S8). Chỉ đọc, 0 lượt LLM, không mạng.
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-cua-cau-hoi');
const C = require('../lib/tri-thuc/cua-cau-hoi.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');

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
kiem('câu hai vế không có dấu phẩy ("Là A hay B?") với lựa chọn Có / Không cũng bị lọc [chatbot thật 14/12/2026: bóng đèn LED]',
  C.laCauHaiVe(cau({ noiDung: 'Là bóng đèn (dây tóc, phóng điện, hồ quang, pha hàn kín) hay nguồn sáng đi-ốt phát quang (LED)?' })) && C.laCauHaiVe(cau({ noiDung: 'Hàng có chứa lá thuốc lá hay chỉ làm từ chất thay thế lá thuốc lá?' })));
kiem('CA NGƯỢC: câu có-không thật có chữ "hay" (kết bằng "không?", "chưa?" hoặc mở bằng "có phải") không bị lọc nhầm',
  !C.laCauHaiVe(cau({ noiDung: 'Hàng là vỏ gươm hay bao súng không?' })) && !C.laCauHaiVe(cau({ noiDung: 'Hàng đã tẩm thuốc hay đóng gói để bán lẻ chưa?' })) && !C.laCauHaiVe(cau({ noiDung: 'Hàng hoá có phải là khẩu trang phẫu thuật hay mặt nạ dệt thuộc nhóm 63.07?' })) && !C.laCauHaiVe(cau({ noiDung: 'Là đèn được nối với một bộ gá cố định?' })));
{
  const t0 = Date.now();
  C.laCauHaiVe(cau({ noiDung: `${'hay '.repeat(40000)}?` }));
  kiem('khuôn câu hai vế trên chữ 40.000 từ lặp: dưới 2 giây', Date.now() - t0 < 2000);
}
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
// ── Ô lối ra: câu chọn ô mà còn nhóm sống nằm ngoài câu (máy thật 24/12/2026: túi nhựa bị hỏi "nhựa ở dạng nào", không ô nào đúng) ──
{
  const LR = C.GIA_TRI_LOI_RA;
  const hoi = (ungVien, khoa) => C.hopNhatCauHoi({ ungVien, moTa: 'hàng thử' }).cauCoTheHoi.find((c) => c.khoa === khoa);
  const TUI = ['3923', '3919', '3907', '3920', '3924'];
  const q = hoi(TUI, 'truc:DANG_NHUA_CH39');
  kiem('túi nhựa 39.23 / 39.24 nằm ngoài trục dạng nhựa: câu có đúng một ô lối ra, đứng cuối; các ô cũ và phạm vi của câu không đổi',
    q && q.luaChon.map((o) => o.value).join() === `NGUYEN_SINH_NHUA,THANH_ONG_TAM_MANG_NHUA,${LR}` && q.luaChon.at(-1).labelVi === C.NHAN_LOI_RA
    && q.luaChon[0].giu.join() === '3907' && q.luaChon[1].giu.join() === '3919,3920' && q.ungVienPhanBiet.join() === '3907,3919,3920', JSON.stringify(q && q.luaChon));
  kiem('chọn ô lối ra không loại nhóm nào; CA NGƯỢC: chọn ô có trạng thái thì vẫn loại như trước',
    C.apDungTraLoi(TUI, q, LR).biLoai.length === 0 && C.apDungTraLoi(TUI, q, LR).conSong.join() === TUI.join() && C.apDungTraLoi(TUI, q, 'NGUYEN_SINH_NHUA').conSong.join() === '3923,3907,3924');
  const { traLoiTienTri } = require('../lib/tri-thuc/khach-gia-lap.js');
  const chonCua = (maDung) => traLoiTienTri([q], { maDung }).duKien[0].giaTri;
  kiem('khách giả lập biết mã đúng: túi nhựa chọn ô lối ra, băng dính vẫn chọn đúng ô của nó, không biết mã thì không rõ',
    chonCua('3923') === LR && chonCua('3919') === 'THANH_ONG_TAM_MANG_NHUA' && chonCua('') === 'KHONG_RO');
  const nho = hoi(['0806', '0710', '2008'], 'truc:BAO_QUAN');
  kiem('nho khô (08.06 "tươi hoặc khô") bị hỏi "tươi hay đông lạnh": chọn ô lối ra thì 08.06 vẫn sống', nho && C.apDungTraLoi(['0806', '0710', '2008'], nho, LR).conSong.includes('0806'), JSON.stringify(nho && nho.luaChon));
  kiem('cùng luật cho nguồn khác: bảng quyết định hỏi "lưu trữ hay biến đổi" khi còn 84.71 ở ngoài cũng có ô lối ra', (hoi(['8504', '8507', '8471'], 'bangQuyetDinh:CF-storage-vs-converter:energyFunction') || { luaChon: [] }).luaChon.at(-1)?.value === LR);
  const o3 = (luaChon) => C.gopCau([cau({ noiDung: 'Hàng thuộc loại nào?', luaChon })], { ungVien: UV }).cauCoTheHoi[0].luaChon;
  const hai = (v1, l1, v2, l2) => [{ value: v1, labelVi: l1, giu: ['0403'] }, { value: v2, labelVi: l2, giu: ['0401'] }];
  kiem('CA NGƯỢC: không thêm khi mọi nhóm sống đều trong câu, câu Có / Không, câu đã có ô "Khác", câu khoảng số; câu hai nhãn thường thì có',
    hoi(['3907', '3919', '3920'], 'truc:DANG_NHUA_CH39').luaChon.every((o) => o.value !== LR)
    && [hai('CO', 'Có', 'KHONG', 'Không'), hai('A', 'Loại A', 'KHAC', 'Khác (không thuộc các loại trên)'), hai('DUOI_3', 'Dưới 3 mm', 'TU_3', 'Từ 3 mm trở lên')].every((lc) => o3(lc).length === 2)
    && o3(hai('A', 'Loại A', 'B', 'Loại B')).at(-1).value === LR);
}
// ── Đồng bộ nhãn S8 cho trục DONG_GOI_BAN_LE (#2989) ──
{
  const VAI_TRO_S8 = ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'];
  const HINH_THUC_S8 = ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'];
  const LY_DO_S8 = ['CAU_THAM_CHIEU', 'CAU_HAI_VE', 'NGUON_CHUA_DUYET', 'THIEU_CAN_CU', 'THIEU_VAI_TRO', 'KHONG_TACH_UNG_VIEN', 'TRUNG_CAU', 'KHONG_RO_NHANH', 'CHUA_HO_TRO_DANG_CAU', 'TRUC_CHI_HOI', 'NGUONG_KHAC_QUY_UOC', 'THIEU_KHOA_HOAC_CHU', 'DAU_DOC_LOI'];
  const kiemCauHoiS8 = (kq, ungVien) => {
    const loi = [];
    const ds = Array.isArray(kq.cauCoTheHoi) ? kq.cauCoTheHoi : [];
    if (new Set(ds.map((c) => c.khoa)).size !== ds.length) loi.push('TRUNG_KHOA');
    ds.forEach((c, i) => {
      if (c.uuTien !== i + 1) loi.push('THU_TU_SAI');
      if (/→/u.test(String(c.noiDung))) loi.push('GOI_Y_NHANH_TRONG_CAU');
      if (c.loaiCau !== 'DU_KIEN' || C.phanLoaiCau(c.noiDung) !== 'DU_KIEN') loi.push('CAU_THAM_CHIEU_LOT');
      if (!C.DO_TIN_DUOC_HOI.includes(c.doTin)) loi.push('NGUON_CHUA_DUYET_LOT');
      if (!Array.isArray(c.canCuCau) || !c.canCuCau.length || c.canCuCau.some((x) => !String((x && x.trich) || '').trim())) loi.push('THIEU_CAN_CU');
      if (!VAI_TRO_S8.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC_S8.includes(c.hinhThucThuThap)) loi.push('THIEU_VAI_TRO');
      if (!C.cauTachDuoc(c, ungVien)) loi.push('KHONG_TACH_UNG_VIEN');
      if (c.nguon === 'SOI_TRUC' && (c.canCuCau || []).some((x) => chu(x.idCau) !== x.trich)) loi.push('CAN_CU_KHONG_GHIM');
    });
    if ((kq.biLoc || []).some((b) => !LY_DO_S8.includes(b.lyDo))) loi.push('LY_DO_LOC_LA');
    return loi;
  };
  for (const [cap, chuaMa, daMa] of [[['5205', '5207'], '5205', '5207'], [['5402', '5406'], '5402', '5406'], [['5509', '5511'], '5509', '5511'], [['5106', '5109'], '5106', '5109']]) {
    const r = C.hopNhatCauHoi({ ungVien: cap, moTa: 'Sợi dệt' });
    const q = r.cauCoTheHoi.find((c) => c.khoa === 'truc:DONG_GOI_BAN_LE');
    const optChua = q && q.luaChon.find((o) => o.value === 'CHUA_DONG_GOI_BAN_LE');
    const optDa = q && q.luaChon.find((o) => o.value === 'DA_DONG_GOI_BAN_LE');
    const vp = kiemCauHoiS8(r, cap);
    kiem(`truc:DONG_GOI_BAN_LE trên ${cap.join('/')}: nhãn tiếng Việt chuẩn, tách đúng nhánh và đạt kiemCauHoi 0 vi phạm`,
      Boolean(q) && q.nguon === 'SOI_TRUC' && q.doTin === 'LUAT_SUY'
      && optChua && optChua.labelVi === 'Chưa đóng gói để bán lẻ' && optChua.giu.join() === chuaMa
      && optDa && optDa.labelVi === 'Đã đóng gói để bán lẻ' && optDa.giu.join() === daMa
      && vp.length === 0,
      vp.join(', '));
    const apChua = C.apDungTraLoi(cap, q, 'CHUA_DONG_GOI_BAN_LE');
    const apDa = C.apDungTraLoi(cap, q, 'DA_DONG_GOI_BAN_LE');
    kiem(`truc:DONG_GOI_BAN_LE trên ${cap.join('/')}: áp câu trả lời giữ đúng nhóm`,
      apChua.conSong.join() === chuaMa && apChua.biLoai.map((b) => b.ma).join() === daMa
      && apDa.conSong.join() === daMa && apDa.biLoai.map((b) => b.ma).join() === chuaMa);
  }
  for (const [cap, chuaMa, daMa] of [[['5101', '5105'], '5101', '5105'], [['5102', '5105'], '5102', '5105'], [['5201', '5203'], '5201', '5203'], [['5503', '5506'], '5503', '5506'], [['5504', '5507'], '5504', '5507']]) {
    const r = C.hopNhatCauHoi({ ungVien: cap, moTa: 'Xơ dệt' });
    const q = r.cauCoTheHoi.find((c) => c.khoa === 'truc:CHAI_XO');
    const optChua = q && q.luaChon.find((o) => o.value === 'CHUA_CHAI');
    const optDa = q && q.luaChon.find((o) => o.value === 'DA_CHAI');
    const vp = kiemCauHoiS8(r, cap);
    kiem(`truc:CHAI_XO trên ${cap.join('/')}: nhãn tiếng Việt chuẩn, tách đúng nhánh và đạt kiemCauHoi 0 vi phạm`,
      Boolean(q) && q.nguon === 'SOI_TRUC' && q.doTin === 'LUAT_SUY'
      && optChua && optChua.labelVi === 'Chưa chải thô hoặc chải kỹ' && optChua.giu.join() === chuaMa
      && optDa && optDa.labelVi === 'Đã chải thô hoặc chải kỹ' && optDa.giu.join() === daMa
      && vp.length === 0,
      vp.join(', '));
    const apChua = C.apDungTraLoi(cap, q, 'CHUA_CHAI');
    const apDa = C.apDungTraLoi(cap, q, 'DA_CHAI');
    kiem(`truc:CHAI_XO trên ${cap.join('/')}: áp câu trả lời giữ đúng nhóm`,
      apChua.conSong.join() === chuaMa && apChua.biLoai.map((b) => b.ma).join() === daMa
      && apDa.conSong.join() === daMa && apDa.biLoai.map((b) => b.ma).join() === chuaMa);
  }
  {
    const rMc = C.hopNhatCauHoi({ ungVien: ['3916', '5404'], moTa: 'Sợi monofilament', nguon: ['SOI_TRUC'] });
    const vpMc = kiemCauHoiS8(rMc, ['3916', '5404']);
    kiem('SOI_TRUC S8 trên 3916/5404 (KICH_THUOC_MAT_CAT): đạt kiemCauHoi 0 vi phạm và không sinh câu rác khi chỉ 1 nhóm ràng',
      vpMc.length === 0 && rMc.cauCoTheHoi.length === 0, vpMc.join(', '));
    const rDay = C.hopNhatCauHoi({ ungVien: ['7606', '7607'], moTa: 'Nhôm lá mỏng', nguon: ['SOI_TRUC'] });
    const vpDay = kiemCauHoiS8(rDay, ['7606', '7607']);
    kiem('SOI_TRUC S8 trên 7606/7607 (CHIEU_DAY): đạt kiemCauHoi 0 vi phạm và ghi rõ lý do lọc NGUONG_KHAC_QUY_UOC trong biLoc',
      vpDay.length === 0 && rDay.biLoc.some((b) => b.khoa === 'truc:CHIEU_DAY' && b.nguon === 'SOI_TRUC' && b.lyDo === 'NGUONG_KHAC_QUY_UOC'),
      `${vpDay.join(', ')} | ${JSON.stringify(rDay.biLoc)}`);
    const rOng = C.hopNhatCauHoi({ ungVien: ['7304', '7306'], moTa: 'Ống thép', nguon: ['SOI_TRUC'] });
    const vpOng = kiemCauHoiS8(rOng, ['7304', '7306']);
    kiem('SOI_TRUC S8 trên 7304/7306 (MOI_NOI_ONG): đạt kiemCauHoi 0 vi phạm và không sinh câu rác khi chỉ 1 nhóm ràng',
      vpOng.length === 0 && rOng.cauCoTheHoi.length === 0, vpOng.join(', '));
  }
  for (const [cap, filMa, stpMa] of [[['5401', '5508'], '5401', '5508'], [['5402', '5509'], '5402', '5509'], [['5407', '5512'], '5407', '5512']]) {
    const r = C.hopNhatCauHoi({ ungVien: cap, moTa: 'Sản phẩm dệt nhân tạo', nguon: ['SOI_TRUC'] });
    const q = r.cauCoTheHoi.find((c) => c.khoa === 'truc:FILAMENT_HAY_STAPLE');
    const optFil = q && q.luaChon.find((o) => o.value === 'SOI_FILAMENT');
    const optStp = q && q.luaChon.find((o) => o.value === 'XO_STAPLE');
    const vp = kiemCauHoiS8(r, cap);
    kiem(`truc:FILAMENT_HAY_STAPLE trên ${cap.join('/')}: nhãn tiếng Việt chuẩn, tách đúng nhánh và đạt kiemCauHoi 0 vi phạm`,
      Boolean(q) && q.nguon === 'SOI_TRUC' && q.doTin === 'LUAT_SUY'
      && optFil && optFil.labelVi === 'Sợi filament' && optFil.giu.join() === filMa
      && optStp && optStp.labelVi === 'Xơ staple' && optStp.giu.join() === stpMa
      && vp.length === 0,
      vp.join(', '));
    const apFil = C.apDungTraLoi(cap, q, 'SOI_FILAMENT');
    const apStp = C.apDungTraLoi(cap, q, 'XO_STAPLE');
    kiem(`truc:FILAMENT_HAY_STAPLE trên ${cap.join('/')}: áp câu trả lời giữ đúng nhóm`,
      apFil.conSong.join() === filMa && apFil.biLoai.map((b) => b.ma).join() === stpMa
      && apStp.conSong.join() === stpMa && apStp.biLoai.map((b) => b.ma).join() === filMa);
  }
  for (const [cap, thMa, ttMa] of [[['5402', '5403'], '5402', '5403'], [['5404', '5405'], '5404', '5405'], [['5407', '5408'], '5407', '5408'], [['5501', '5502'], '5501', '5502'], [['5503', '5504'], '5503', '5504'], [['5512', '5516'], '5512', '5516']]) {
    const r = C.hopNhatCauHoi({ ungVien: cap, moTa: 'Sản phẩm xơ sợi nhân tạo', nguon: ['SOI_TRUC'] });
    const q = r.cauCoTheHoi.find((c) => c.khoa === 'truc:NGUON_XO_NHAN_TAO');
    const optTh = q && q.luaChon.find((o) => o.value === 'XO_TONG_HOP');
    const optTt = q && q.luaChon.find((o) => o.value === 'XO_TAI_TAO');
    const vp = kiemCauHoiS8(r, cap);
    kiem(`truc:NGUON_XO_NHAN_TAO trên ${cap.join('/')}: nhãn S8 sạch (0 mã HS, đơn câu DU_KIEN, không hai vế), tách đúng nhánh và đạt kiemCauHoi 0 vi phạm`,
      Boolean(q) && q.nguon === 'SOI_TRUC' && q.doTin === 'LUAT_SUY'
      && C.phanLoaiCau(q.noiDung) === 'DU_KIEN' && !/\d{2}\.?\d{2}/.test(q.noiDung)
      && !C.laCauHaiVe(q) && !C.laCauHaiVe({ noiDung: q.noiDung, luaChon: [{ value: 'CO' }, { value: 'KHONG' }] })
      && optTh && optTh.labelVi === 'Xơ sợi tổng hợp' && optTh.giu.join() === thMa
      && optTt && optTt.labelVi === 'Xơ sợi tái tạo' && optTt.giu.join() === ttMa
      && vp.length === 0,
      vp.join(', '));
    const apTh = C.apDungTraLoi(cap, q, 'XO_TONG_HOP');
    const apTt = C.apDungTraLoi(cap, q, 'XO_TAI_TAO');
    kiem(`truc:NGUON_XO_NHAN_TAO trên ${cap.join('/')}: áp câu trả lời giữ đúng nhóm`,
      apTh.conSong.join() === thMa && apTh.biLoai.map((b) => b.ma).join() === ttMa
      && apTt.conSong.join() === ttMa && apTt.biLoai.map((b) => b.ma).join() === thMa);
  }
  {
    const r6212 = C.hopNhatCauHoi({ ungVien: ['6212', '5208'], moTa: 'Áo nịt ngực', nguon: ['SOI_TRUC'] });
    const vp6212 = kiemCauHoiS8(r6212, ['6212', '5208']);
    kiem('SOI_TRUC S8 hồi quy 62.12/52.08: không còn sinh câu rác KIEU_DET khi 62.12 không ràng dệt kim và đạt 0 vi phạm S8',
      vp6212.length === 0 && !r6212.cauCoTheHoi.some((c) => c.khoa === 'truc:KIEU_DET'),
      vp6212.join(', '));
  }
  {
    const uvThuoc = ['3003', '3004'];
    const rawThuoc = C.dauDocSoiTruc({ ungVien: uvThuoc });
    const qRawThuoc = rawThuoc.cau.find((c) => c.khoa === 'truc:DONG_GOI_THUOC');
    const rThuoc = C.hopNhatCauHoi({ ungVien: uvThuoc, moTa: 'Thuốc thú y chứa kháng sinh', nguon: ['SOI_TRUC'] });
    const qThuoc = rThuoc.cauCoTheHoi.find((c) => c.khoa === 'truc:DONG_GOI_THUOC');
    const optChua = qThuoc && qThuoc.luaChon.find((o) => o.value === 'CHUA_CHIA_LIEU_BAN_LE');
    const optDa = qThuoc && qThuoc.luaChon.find((o) => o.value === 'DA_CHIA_LIEU_BAN_LE');
    const vpThuoc = kiemCauHoiS8(rThuoc, uvThuoc);
    kiem('truc:DONG_GOI_THUOC trên 3003/3004: dauDocSoiTruc sinh câu LUAT_SUY, 0 mã HS, DU_KIEN, không hai vế, căn cứ nguyên văn và 0 vi phạm S8',
      Boolean(qRawThuoc) && Boolean(qThuoc) && qThuoc.nguon === 'SOI_TRUC' && qThuoc.doTin === 'LUAT_SUY'
      && C.phanLoaiCau(qThuoc.noiDung) === 'DU_KIEN' && !/\d{2}\.?\d{2}/.test(qThuoc.noiDung)
      && !C.laCauHaiVe(qThuoc) && !C.laCauHaiVe({ noiDung: qThuoc.noiDung, luaChon: [{ value: 'CO' }, { value: 'KHONG' }] })
      && qThuoc.canCuCau.length === 2 && qThuoc.canCuCau.every((x) => chu(x.idCau) === x.trich)
      && optChua && optChua.labelVi === 'Chưa đóng gói theo liều lượng hoặc bán lẻ' && optChua.giu.join() === '3003'
      && optDa && optDa.labelVi === 'Đã đóng gói theo liều lượng hoặc bán lẻ' && optDa.giu.join() === '3004'
      && vpThuoc.length === 0,
      vpThuoc.join(', '));
    const apChua = C.apDungTraLoi(['3003', '3004', '3005'], qThuoc, 'CHUA_CHIA_LIEU_BAN_LE');
    const apDa = C.apDungTraLoi(['3003', '3004', '3005'], qThuoc, 'DA_CHIA_LIEU_BAN_LE');
    kiem('truc:DONG_GOI_THUOC: apDungTraLoi loại đúng nhánh đối nghịch và giữ nguyên mã ngoài phạm vi (30.05)',
      apChua.conSong.join() === '3003,3005' && apChua.biLoai.map((b) => b.ma).join() === '3004'
      && apDa.conSong.join() === '3004,3005' && apDa.biLoai.map((b) => b.ma).join() === '3003');
  }
  {
    const uvGiay = ['4804', '4805', '4810'];
    const rawGiay = C.dauDocSoiTruc({ ungVien: uvGiay });
    const qRawGiay = rawGiay.cau.find((c) => c.khoa === 'truc:TRANG_GIAY_VO_CO');
    const rGiay = C.hopNhatCauHoi({ ungVien: uvGiay, moTa: 'Giấy và bìa dạng cuộn', nguon: ['SOI_TRUC'] });
    const qGiay = rGiay.cauCoTheHoi.find((c) => c.khoa === 'truc:TRANG_GIAY_VO_CO');
    const optKhong = qGiay && qGiay.luaChon.find((o) => o.value === 'KHONG_TRANG_GIAY');
    const optVoCo = qGiay && qGiay.luaChon.find((o) => o.value === 'DA_TRANG_VO_CO');
    const vpGiay = kiemCauHoiS8(rGiay, uvGiay);
    kiem('truc:TRANG_GIAY_VO_CO trên 4804/4805/4810: dauDocSoiTruc sinh câu LUAT_SUY, 0 mã HS, DU_KIEN, không hai vế, căn cứ nguyên văn và 0 vi phạm S8',
      Boolean(qRawGiay) && Boolean(qGiay) && qGiay.nguon === 'SOI_TRUC' && qGiay.doTin === 'LUAT_SUY'
      && C.phanLoaiCau(qGiay.noiDung) === 'DU_KIEN' && !/\d{2}\.?\d{2}/.test(qGiay.noiDung)
      && !C.laCauHaiVe(qGiay) && !C.laCauHaiVe({ noiDung: qGiay.noiDung, luaChon: [{ value: 'CO' }, { value: 'KHONG' }] })
      && qGiay.canCuCau.length === 3 && qGiay.canCuCau.every((x) => chu(x.idCau) === x.trich)
      && optKhong && optKhong.labelVi === 'Giấy, bìa không tráng' && optKhong.giu.join() === '4804,4805'
      && optVoCo && optVoCo.labelVi === 'Giấy, bìa đã tráng cao lanh hoặc chất vô cơ' && optVoCo.giu.join() === '4810'
      && vpGiay.length === 0,
      vpGiay.join(', '));
    const apKhong = C.apDungTraLoi(['4804', '4805', '4810', '4811'], qGiay, 'KHONG_TRANG_GIAY');
    const apVoCo = C.apDungTraLoi(['4804', '4805', '4810', '4811'], qGiay, 'DA_TRANG_VO_CO');
    kiem('truc:TRANG_GIAY_VO_CO: apDungTraLoi loại đúng nhánh đối nghịch và giữ nguyên mã ngoài phạm vi (48.11)',
      apKhong.conSong.join() === '4804,4805,4811' && apKhong.biLoai.map((b) => b.ma).join() === '4810'
      && apVoCo.conSong.join() === '4810,4811' && apVoCo.biLoai.map((b) => b.ma).join() === '4804,4805');
  }
  {
    const uvCaoSu = ['4005', '4006', '4008', '4016'];
    const rawCaoSu = C.dauDocSoiTruc({ ungVien: uvCaoSu });
    const qRawCaoSu = rawCaoSu.cau.find((c) => c.khoa === 'truc:LUU_HOA_CAO_SU');
    const rCaoSu = C.hopNhatCauHoi({ ungVien: uvCaoSu, moTa: 'Tấm và vòng đệm cao su', nguon: ['SOI_TRUC'] });
    const qCaoSu = rCaoSu.cauCoTheHoi.find((c) => c.khoa === 'truc:LUU_HOA_CAO_SU');
    const optChua = qCaoSu && qCaoSu.luaChon.find((o) => o.value === 'CHUA_LUU_HOA');
    const optDa = qCaoSu && qCaoSu.luaChon.find((o) => o.value === 'DA_LUU_HOA');
    const vpCaoSu = kiemCauHoiS8(rCaoSu, uvCaoSu);
    kiem('truc:LUU_HOA_CAO_SU trên 4005/4006/4008/4016: dauDocSoiTruc sinh câu LUAT_SUY, 0 mã HS, DU_KIEN, không hai vế, nhãn chuẩn, căn cứ nguyên văn và 0 vi phạm S8',
      Boolean(qRawCaoSu) && Boolean(qCaoSu) && qCaoSu.nguon === 'SOI_TRUC' && qCaoSu.doTin === 'LUAT_SUY'
      && C.phanLoaiCau(qCaoSu.noiDung) === 'DU_KIEN' && !/\d{2}\.?\d{2}/.test(qCaoSu.noiDung)
      && !C.laCauHaiVe(qCaoSu)
      && qCaoSu.canCuCau.length === 4 && qCaoSu.canCuCau.every((x) => chu(x.idCau) === x.trich)
      && optChua && optChua.labelVi === 'Cao su chưa lưu hóa' && optChua.giu.join() === '4005,4006'
      && optDa && optDa.labelVi === 'Cao su đã lưu hóa (trừ cao su cứng)' && optDa.giu.join() === '4008,4016'
      && vpCaoSu.length === 0,
      vpCaoSu.join(', '));
    const apChua = C.apDungTraLoi(['4005', '4006', '4008', '4016', '4017'], qCaoSu, 'CHUA_LUU_HOA');
    const apDa = C.apDungTraLoi(['4005', '4006', '4008', '4016', '4017'], qCaoSu, 'DA_LUU_HOA');
    kiem('truc:LUU_HOA_CAO_SU: apDungTraLoi loại đúng nhánh đối nghịch và giữ nguyên mã ngoài phạm vi (40.17)',
      apChua.conSong.join() === '4005,4006,4017' && apChua.biLoai.map((b) => b.ma).join() === '4008,4016'
      && apDa.conSong.join() === '4008,4016,4017' && apDa.biLoai.map((b) => b.ma).join() === '4005,4006');
  }
  {
    const uvDa = ['4101', '4102', '4104', '4107', '4114'];
    const rawDa = C.dauDocSoiTruc({ ungVien: uvDa });
    const qRawDa = rawDa.cau.find((c) => c.khoa === 'truc:THUOC_DA');
    const rDa = C.hopNhatCauHoi({ ungVien: uvDa, moTa: 'Da động vật họ trâu bò', nguon: ['SOI_TRUC'] });
    const qDa = rDa.cauCoTheHoi.find((c) => c.khoa === 'truc:THUOC_DA');
    const optSong = qDa && qDa.luaChon.find((o) => o.value === 'DA_SONG_CHUA_THUOC');
    const optThuoc = qDa && qDa.luaChon.find((o) => o.value === 'DA_DA_THUOC');
    const vpDa = kiemCauHoiS8(rDa, uvDa);
    kiem('truc:THUOC_DA trên 4101/4102/4104/4107/4114: dauDocSoiTruc sinh câu LUAT_SUY, 0 mã HS, DU_KIEN, không hai vế, nhãn chuẩn, căn cứ nguyên văn và 0 vi phạm S8',
      Boolean(qRawDa) && Boolean(qDa) && qDa.nguon === 'SOI_TRUC' && qDa.doTin === 'LUAT_SUY'
      && C.phanLoaiCau(qDa.noiDung) === 'DU_KIEN' && !/\d{2}\.?\d{2}/.test(qDa.noiDung)
      && !C.laCauHaiVe(qDa)
      && qDa.canCuCau.length === 5 && qDa.canCuCau.every((x) => chu(x.idCau) === x.trich)
      && optSong && optSong.labelVi === 'Da sống (chưa thuộc)' && optSong.giu.join() === '4101,4102'
      && optThuoc && optThuoc.labelVi === 'Da đã thuộc hoặc da mộc' && optThuoc.giu.join() === '4104,4107,4114'
      && vpDa.length === 0,
      vpDa.join(', '));
    const apSong = C.apDungTraLoi(['4101', '4102', '4104', '4107', '4114', '4115'], qDa, 'DA_SONG_CHUA_THUOC');
    const apThuoc = C.apDungTraLoi(['4101', '4102', '4104', '4107', '4114', '4115'], qDa, 'DA_DA_THUOC');
    kiem('truc:THUOC_DA: apDungTraLoi loại đúng nhánh đối nghịch và giữ nguyên mã ngoài phạm vi (41.15)',
      apSong.conSong.join() === '4101,4102,4115' && apSong.biLoai.map((b) => b.ma).join() === '4104,4107,4114'
      && apThuoc.conSong.join() === '4104,4107,4114,4115' && apThuoc.biLoai.map((b) => b.ma).join() === '4101,4102');
  }
  {
    const { DAI_CAU_KENH } = require('../lib/tri-thuc/noi-ghep-chuoi.js');
    const chuGui = (c) => `${String(c.noiDung).trim()} (${(c.luaChon || []).map((o) => String(o.labelVi || o.value)).filter(Boolean).join(' / ')})`;
    const uvNhua = ['3901', '3907', '3915', '3919', '3920'];
    const rawNhua = C.dauDocSoiTruc({ ungVien: uvNhua });
    const qRawNhua = rawNhua.cau.find((c) => c.khoa === 'truc:DANG_NHUA_CH39');
    const rNhua = C.hopNhatCauHoi({ ungVien: uvNhua, moTa: 'Polyme plastic công nghiệp', nguon: ['SOI_TRUC'] });
    const qNhua = rNhua.cauCoTheHoi.find((c) => c.khoa === 'truc:DANG_NHUA_CH39');
    const optNS = qNhua && qNhua.luaChon.find((o) => o.value === 'NGUYEN_SINH_NHUA');
    const optPL = qNhua && qNhua.luaChon.find((o) => o.value === 'PHE_LIEU_NHUA');
    const optBTP = qNhua && qNhua.luaChon.find((o) => o.value === 'THANH_ONG_TAM_MANG_NHUA');
    const vpNhua = kiemCauHoiS8(rNhua, uvNhua);
    kiem('truc:DANG_NHUA_CH39 trên 3901/3907/3915/3919/3920: sinh câu LUAT_SUY 3 lựa chọn, 0 mã HS, DU_KIEN, chuCauGui <= DAI_CAU_KENH, nhãn chuẩn, căn cứ nguyên văn và 0 vi phạm S8',
      Boolean(qRawNhua) && Boolean(qNhua) && qNhua.nguon === 'SOI_TRUC' && qNhua.doTin === 'LUAT_SUY'
      && C.phanLoaiCau(qNhua.noiDung) === 'DU_KIEN' && !/\d{2}\.?\d{2}/.test(qNhua.noiDung)
      && !C.laCauHaiVe(qNhua)
      && chuGui(qNhua).length <= DAI_CAU_KENH
      && qNhua.canCuCau.length === 5 && qNhua.canCuCau.every((x) => chu(x.idCau) === x.trich)
      && optNS && optNS.labelVi === 'Dạng nguyên sinh (hạt, bột, lỏng)' && optNS.giu.join() === '3901,3907'
      && optPL && optPL.labelVi === 'Phế liệu, mẩu vụn plastic' && optPL.giu.join() === '3915'
      && optBTP && optBTP.labelVi === 'Thanh, ống, phụ kiện ống, tấm, màng, dải' && optBTP.giu.join() === '3919,3920'
      && vpNhua.length === 0,
      `len=${qNhua ? chuGui(qNhua).length : -1}/${DAI_CAU_KENH} | ${vpNhua.join(', ')}`);
    const apNS = C.apDungTraLoi(['3901', '3907', '3915', '3919', '3920', '3926'], qNhua, 'NGUYEN_SINH_NHUA');
    const apPL = C.apDungTraLoi(['3901', '3907', '3915', '3919', '3920', '3926'], qNhua, 'PHE_LIEU_NHUA');
    const apBTP = C.apDungTraLoi(['3901', '3907', '3915', '3919', '3920', '3926'], qNhua, 'THANH_ONG_TAM_MANG_NHUA');
    kiem('truc:DANG_NHUA_CH39: apDungTraLoi loại đúng các nhánh đối nghịch và luôn giữ nguyên mã thành phẩm ngoài phạm vi (39.26)',
      apNS.conSong.join() === '3901,3907,3926' && apNS.biLoai.map((b) => b.ma).join() === '3915,3919,3920'
      && apPL.conSong.join() === '3915,3926' && apPL.biLoai.map((b) => b.ma).join() === '3901,3907,3919,3920'
      && apBTP.conSong.join() === '3919,3920,3926' && apBTP.biLoai.map((b) => b.ma).join() === '3901,3907,3915');
    // Kiểm đầu đọc S8 với CACH_DIEN_DAY_CAP: chỉ nhóm chưa cách điện bị ràng (tương tự MOI_NOI_ONG) nên lọc sạch KHONG_TACH_UNG_VIEN, 0 vi phạm S8 và nhãn tiếng Việt chuẩn.
    const uvCap = ['7312', '7413', '7614', '8544'];
    const rawCap = C.dauDocSoiTruc({ ungVien: uvCap });
    const qRawCap = rawCap.cau.find((c) => c.khoa === 'truc:CACH_DIEN_DAY_CAP');
    const rCap = C.hopNhatCauHoi({ ungVien: uvCap, moTa: 'Dây cáp kim loại', nguon: ['SOI_TRUC'] });
    const vpCap = kiemCauHoiS8(rCap, uvCap);
    kiem('truc:CACH_DIEN_DAY_CAP trên 7312/7413/7614/8544: nhãn CHUA_CACH_DIEN tiếng Việt chuẩn, lọc KHONG_TACH_UNG_VIEN sạch và 0 vi phạm S8',
      Boolean(qRawCap) && qRawCap.luaChon.length === 1
      && qRawCap.luaChon[0].labelVi === 'Dây, cáp kim loại chưa cách điện'
      && !rCap.cauCoTheHoi.some((c) => c.khoa === 'truc:CACH_DIEN_DAY_CAP')
      && rCap.biLoc.some((b) => b.khoa === 'truc:CACH_DIEN_DAY_CAP' && b.lyDo === 'KHONG_TACH_UNG_VIEN')
      && vpCap.length === 0,
      vpCap.join(', '));
  }
}
kiem('tập ứng viên rỗng, một mã, hoặc mã lạ: trả danh sách rỗng, không ném lỗi', [[], ['7210'], ['0000', '9999'], null].every((uv) => C.hopNhatCauHoi({ ungVien: uv, moTa: '' }).cauCoTheHoi.length === 0));
kiem('tên đầu đọc lạ bị bỏ qua', C.hopNhatCauHoi({ ungVien: ['7210', '7212'], nguon: ['KHONG_CO'] }).cauCoTheHoi.length === 0);
kiem('chạy lại cho cùng kết quả', JSON.stringify(C.hopNhatCauHoi({ ungVien: ['3926', '4016', '8487'], moTa: 'Gioăng cao su' })) === JSON.stringify(C.hopNhatCauHoi({ ungVien: ['3926', '4016', '8487'], moTa: 'Gioăng cao su' })));

// ── Năm đầu đọc mở rộng (thẻ #3010) ──

// 1) LOP_DI_BANG: giải nút :td*, gom trùng nhan, cấp 4/6/8 số
{
  const { giaiNut, khoaBanGhi, docCauKhachChuong } = require('../lib/tri-thuc/dau-doc-cau-hoi/lop-di-bang.js');
  const td = giaiNut('bieu:1511903:td1');
  kiem('LOP_DI_BANG: giải nút :td* qua bieu.jsonl ra đúng tập mã thuần số con cháu', JSON.stringify(td) === JSON.stringify(['15119031', '15119032']));
  kiem('LOP_DI_BANG: nút :td* không tồn tại trả mảng rỗng', giaiNut('bieu:999999:td99').length === 0);

  const r4 = C.hopNhatCauHoi({ ungVien: ['3901', '3902', '3903'], moTa: 'Hạt nhựa', nguon: ['LOP_DI_BANG'] });
  kiem('LOP_DI_BANG bậc 4 số: câu chuong:39 tách 3901, 3902, 3903 đúng nhánh', r4.cauCoTheHoi.length === 1 && r4.cauCoTheHoi[0].nguon === 'LOP_DI_BANG' && r4.cauCoTheHoi[0].luaChon.length === 3);

  // Kiểm tra gom lựa chọn trùng nhan: chọn một bản ghi thật có 2 luaChon trùng nhan
  let capTrung = null;
  for (const ch of ['39', '84', '85']) {
    for (const r of docCauKhachChuong(ch)) {
      const seen = new Map();
      for (const lc of r.luaChon || []) {
        const nhan = String(lc.nhan || '').trim();
        const ma = giaiNut(lc.nut);
        if (!ma.length) continue;
        if (seen.has(nhan)) {
          const khac = (r.luaChon || []).find((x) => String(x.nhan || '').trim() !== nhan && giaiNut(x.nut).length > 0);
          if (khac) { capTrung = { r, a: seen.get(nhan)[0], b: ma[0], c: giaiNut(khac.nut)[0], nhan }; break; }
        } else seen.set(nhan, ma);
      }
      if (capTrung) break;
    }
    if (capTrung) break;
  }
  if (capTrung) {
    const rt = C.dauDocLopDiBang({ ungVien: [capTrung.a, capTrung.b, capTrung.c] });
    const q = rt.cau.find((x) => x.khoa === khoaBanGhi(capTrung.r));
    const optTrung = q && q.luaChon.find((o) => o.labelVi === capTrung.nhan);
    kiem('LOP_DI_BANG: gom hai luaChon trùng nhan vào cùng một lựa chọn chứa cả hai mã', Boolean(optTrung) && optTrung.giu.includes(capTrung.a) && optTrung.giu.includes(capTrung.b));
  }
}

// 2) RANH_GIOI_PN6: bậc 8 số CLAUDE_DUYET đi qua, MAY_KIEM bị lọc NGUON_CHUA_DUYET, ngưỡng hỗn hợp bị lọc NGUONG_KHAC_QUY_UOC
{
  const rOk = C.hopNhatCauHoi({ ungVien: ['85444294', '85444295', '85444296'], moTa: 'Cáp điện có đầu nối', nguon: ['RANH_GIOI_PN6'] });
  const qDk = rOk.cauCoTheHoi.find((q) => q.khoa === 'ranhGioiPn6:854442:duongKinhLoi');
  kiem('RANH_GIOI_PN6: hồ sơ CLAUDE_DUYET 854442 sinh câu đường kính lõi 3 khoảng tách dòng 8 số', Boolean(qDk) && qDk.doTin === 'CLAUDE_DUYET' && qDk.luaChon.length === 3 && qDk.luaChon.find((o) => o.value === 'TREN_19,5').giu.join() === '85444296');

  const rMayKiem = C.hopNhatCauHoi({ ungVien: ['85433020', '85433091', '85433099'], moTa: 'Máy mạ điện', nguon: ['RANH_GIOI_PN6'] });
  kiem('RANH_GIOI_PN6: tệp MAY_KIEM (854330) giữ nguyên nhãn để cửa lọc NGUON_CHUA_DUYET', rMayKiem.cauCoTheHoi.length === 0 && (rMayKiem.thongKe.biLocTheoLyDo.NGUON_CHUA_DUYET || 0) >= 1);

  const rMixed = C.hopNhatCauHoi({ ungVien: ['48239010', '48239020', '48239099'], moTa: 'Giấy cắt theo kích thước', nguon: ['RANH_GIOI_PN6'] });
  kiem('RANH_GIOI_PN6: mốc ngưỡng lẫn <= và >= (482390) bị lọc NGUONG_KHAC_QUY_UOC', (rMixed.thongKe.biLocTheoLyDo.NGUONG_KHAC_QUY_UOC || 0) >= 1);
}

// 3) SO_TAY_BAC_SAU: bậc 6 số (tieuChi6 tu-vung + FACT_LABELS cũ) và bậc 8 số thuần sổ tay (không trộn ranh-gioi)
{
  const r6Tv = C.hopNhatCauHoi({ ungVien: ['850110', '850120', '850131'], moTa: 'Động cơ điện', nguon: ['SO_TAY_BAC_SAU'] });
  const qCs = r6Tv.cauCoTheHoi.find((q) => q.khoa === 'soTayTieuChi6:8501:congSuat');
  kiem('SO_TAY_BAC_SAU tieuChi6 (tu-vung): tách 850110/850120/850131 theo công suất', Boolean(qCs) && qCs.luaChon.find((o) => o.value === 'TREN_750').giu.join() === '850120');

  const r6Cu = C.hopNhatCauHoi({ ungVien: ['010391', '010392'], moTa: 'Lợn sống', nguon: ['SO_TAY_BAC_SAU'] });
  kiem('SO_TAY_BAC_SAU tieuChi6 (FACT_LABELS cũ): 010391/010392 sinh câu Khối lượng (kg)?', r6Cu.cauCoTheHoi.length === 1 && r6Cu.cauCoTheHoi[0].noiDung === 'Khối lượng (kg)?' && r6Cu.cauCoTheHoi[0].luaChon.find((o) => o.value === 'DUOI_50').giu.join() === '010391');

  const r8 = C.hopNhatCauHoi({ ungVien: ['01013010', '01013090'], moTa: 'Lừa sống', nguon: ['SO_TAY_BAC_SAU'] });
  kiem('SO_TAY_BAC_SAU dong8: tách 01013010/01013090 bằng dữ liệu thuần của sổ tay', r8.cauCoTheHoi.length === 1 && r8.cauCoTheHoi[0].khoa === 'soTayDong8:010130:dungLamGiong' && r8.cauCoTheHoi[0].luaChon.find((o) => o.value === 'CO').giu.join() === '01013010');

  const r4No = C.dauDocSoTayBacSau({ ungVien: ['8501', '8502'], moTa: 'Động cơ' });
  kiem('SO_TAY_BAC_SAU: ứng viên 4 số không sinh rác câu 6/8 số', r4No.cau.length === 0 && r4No.biLoc.length === 0);
}

// 4) BANG_QUYET_DINH: conflict-tables (requireAny/requireAlsoAny) và decision-tables (verified: true vs false)
{
  const rCf = C.hopNhatCauHoi({ ungVien: ['8504', '8506', '8507'], moTa: 'Pin sạc dự phòng', nguon: ['BANG_QUYET_DINH'] });
  kiem('BANG_QUYET_DINH conflict-table verified:true: sinh câu NGUOI_DUYET tách 8504/8506/8507', rCf.cauCoTheHoi.length === 2 && rCf.cauCoTheHoi.every((q) => q.doTin === 'NGUOI_DUYET'));

  const rReqMiss = C.hopNhatCauHoi({ ungVien: ['8414', '8419'], moTa: 'Quạt thông gió dân dụng', nguon: ['BANG_QUYET_DINH'] });
  const rReqHit = C.hopNhatCauHoi({ ungVien: ['8414', '8419'], moTa: 'Cánh quạt tháp giải nhiệt', nguon: ['BANG_QUYET_DINH'] });
  kiem('BANG_QUYET_DINH requireAny/requireAlsoAny: không khớp mô tả thì không bật; khớp đủ mới bật', rReqMiss.cauCoTheHoi.length === 0 && rReqHit.cauCoTheHoi.length === 1 && rReqHit.cauCoTheHoi[0].khoa === 'bangQuyetDinh:CF-cooling-tower-fan-blade:coolingTowerFanImport');

  const rDtVer = C.hopNhatCauHoi({ ungVien: ['85361011', '85361012', '85362011'], moTa: 'Thiết bị đóng ngắt', nguon: ['BANG_QUYET_DINH'] });
  kiem('BANG_QUYET_DINH decision-table verified:true (8536): sinh câu NGUOI_DUYET cả enum lẫn khoảng số', rDtVer.cauCoTheHoi.length >= 2 && rDtVer.cauCoTheHoi.every((q) => q.doTin === 'NGUOI_DUYET') && rDtVer.cauCoTheHoi.some((q) => q.khoa === 'bangQuyetDinh:8536:currentA'));

  const rDtUnver = C.hopNhatCauHoi({ ungVien: ['72082500', '72082600'], moTa: 'Thép cán nóng', nguon: ['BANG_QUYET_DINH'] });
  kiem('BANG_QUYET_DINH decision-table verified:false (7208): giữ AI_NHAP nên bị lọc NGUON_CHUA_DUYET', rDtUnver.cauCoTheHoi.length === 0 && (rDtUnver.thongKe.biLocTheoLyDo.NGUON_CHUA_DUYET || 0) >= 1);
}

// 5) BAN_DO_4SO: giữ AI_NHAP để bị lọc NGUON_CHUA_DUYET, đúng nhánh NEU/CON_NEU
{
  const rawBd = C.dauDocBanDo4So({ ungVien: ['2507', '2508'], moTa: 'Đất sét' });
  kiem('BAN_DO_4SO: đọc cạnh 2508->2507 đủ nhánh NEU/CON_NEU và giữ doTin AI_NHAP', rawBd.cau.length === 1 && rawBd.cau[0].doTin === 'AI_NHAP' && rawBd.cau[0].luaChon.length === 2);
  const gBd = C.hopNhatCauHoi({ ungVien: ['2507', '2508'], moTa: 'Đất sét', nguon: ['BAN_DO_4SO'] });
  kiem('BAN_DO_4SO qua cửa: AI_NHAP không lọt vào danh sách hỏi và được đếm NGUON_CHUA_DUYET', gBd.cauCoTheHoi.length === 0 && gBd.thongKe.biLocTheoLyDo.NGUON_CHUA_DUYET === 1);
}

// ── Chịu tải (Luật 9, quy tắc 6b) ──
for (const [ten, chuDai] of [['"nhóm 3 " lặp', 'nhóm 3 '.repeat(40000)], ['"Phần I " lặp', 'Phần I '.repeat(40000)], ['"(phải → " lặp', '(phải → '.repeat(40000)], ['khoảng trắng', ' '.repeat(200000) + '?'], ['"tháp giải nhiệt " lặp', 'tháp giải nhiệt '.repeat(40000)]]) {
  const t0 = Date.now();
  C.phanLoaiCau(chuDai);
  C.gopCau([cau({ noiDung: chuDai })], { ungVien: UV });
  C.hopNhatCauHoi({ ungVien: ['3926', '4016', '8414', '8419', '3901', '3902'], moTa: chuDai });
  C.hopNhatCauHoi({ ungVien: ['85361011', '85361012', '85362011'], moTa: chuDai });
  kiem(`chịu tải ${ten} (đủ 7 đầu đọc): dưới 2 giây`, Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

// ── Câu MỘT CHIỀU của sổ tay (gốc là câu loại trừ của chú giải) ──
{
  // Ca thật của thẻ #3057: "Kẹo mềm Morinaga tổng hợp" (nhóm đúng 17.04). Sổ tay 18.06 ghi "sôcôla trắng thì sang 17.04".
  const r = C.hopNhatCauHoi({ ungVien: ['1704', '2106', '1806', '3302', '4202'], moTa: 'Kẹo mềm Morinaga tổng hợp', nguon: ['SO_TAY'] });
  const q = r.cauCoTheHoi.find((c) => c.khoa === 'phanBietNhom:1704|1806:efb68010');
  const giu = (c, v) => c.luaChon.find((o) => o.value === v).giu.join();
  kiem('câu loại trừ của sổ tay là câu một chiều: Có giữ nhóm đích, Không giữ cả hai nhóm', Boolean(q) && q.motChieu === true && giu(q, 'CO') === '1704' && giu(q, 'KHONG') === '1704,1806');
  kiem('câu một chiều vẫn là câu tách được theo luật của cửa và của S7', C.cauTachDuoc(q, ['1704', '1806']));
  const khong = C.apDungTraLoi(['1704', '2106', '1806'], q, 'KHONG');
  kiem('trả lời Không cho câu một chiều: không loại nhóm nào (kẹo mềm không phải sôcôla trắng nhưng vẫn thuộc 17.04)', khong.conSong.join() === '1704,2106,1806' && khong.biLoai.length === 0);
  const co = C.apDungTraLoi(['1704', '2106', '1806'], q, 'CO');
  kiem('trả lời Có cho câu một chiều: loại nhóm chủ sổ tay, có căn cứ và khoá dữ kiện', co.conSong.join() === '1704,2106' && co.biLoai.length === 1 && co.biLoai[0].ma === '1806' && co.biLoai[0].duKien.join() === q.khoa && co.biLoai[0].canCuCau.length === 1);
  kiem('mọi câu sổ tay của ca này đều là câu một chiều và không câu nào để nhánh Không loại nhóm', r.cauCoTheHoi.length >= 3 && r.cauCoTheHoi.every((c) => c.motChieu === true && c.luaChon.find((o) => o.value === 'KHONG').giu.length === 2 && c.luaChon.find((o) => o.value === 'CO').giu.length === 1));
  // Ca ngược: các nguồn khác không bị đổi (câu trục vẫn hai chiều, không mang cờ một chiều).
  const truc = C.hopNhatCauHoi({ ungVien: ['7210', '7212', '7208', '7209'], moTa: 'Thép không hợp kim cán phẳng', nguon: ['SOI_TRUC'] });
  kiem('câu của nguồn khác không mang cờ một chiều và mỗi lựa chọn (trừ ô lối ra) vẫn loại được nhóm', truc.cauCoTheHoi.length >= 1 && truc.cauCoTheHoi.every((c) => c.motChieu === undefined && c.luaChon.filter((o) => o.value !== C.GIA_TRI_LOI_RA).every((o) => o.giu.length < c.ungVienPhanBiet.length)));
}

// ── Khai hai chiều có căn cứ nhánh "Không" trong sổ tay (thẻ #3109) ──
{
  const giu = (c, v) => c.luaChon.find((o) => o.value === v).giu.join();
  const rGraphit = C.hopNhatCauHoi({ ungVien: ['2803', '2504'], moTa: 'Than chì', nguon: ['SO_TAY'] });
  const qGraphit = rGraphit.cauCoTheHoi.find((c) => c.khoa === 'phanBietNhom:2504|2803:fb147931');
  kiem('#3109: cặp 2504|2803 khai hai chiều hợp lệ: không mang motChieu, KHONG chỉ giữ 2803, canCuCau đủ 2 lời trích',
    Boolean(qGraphit) && qGraphit.motChieu === undefined && giu(qGraphit, 'CO') === '2504' && giu(qGraphit, 'KHONG') === '2803'
    && qGraphit.canCuCau.length === 2 && qGraphit.canCuCau.some((x) => x.nguon === 'bieu:2504'));
  const apGraphitKhong = C.apDungTraLoi(['2803', '2504'], qGraphit, 'KHONG');
  kiem('#3109: áp KHONG cho 2504|2803 loại 2504 kèm đủ 2 căn cứ', apGraphitKhong.conSong.join() === '2803' && apGraphitKhong.biLoai.map((b) => b.ma).join() === '2504' && apGraphitKhong.biLoai[0].canCuCau.length === 2);

  // Rút cờ hai chiều ở 0401|0403 (buttermilk) và 8474|8716 (rơ moóc): trở lại hành vi một chiều an toàn.
  const rSua = C.hopNhatCauHoi({ ungVien: ['0401', '0403'], moTa: 'Buttermilk tươi', nguon: ['SO_TAY'] });
  const qSua = rSua.cauCoTheHoi.find((c) => c.khoa === 'phanBietNhom:0401|0403:aa492ef5');
  kiem('#3109: cặp 0401|0403 đã rút cờ về một chiều: giữ motChieu, KHONG giữ cả 0401 lẫn 0403, canCuCau 1 lời trích',
    Boolean(qSua) && qSua.motChieu === true && giu(qSua, 'CO') === '0403' && giu(qSua, 'KHONG') === '0401,0403' && qSua.canCuCau.length === 1);

  // Ca lỗi: haiChieu true nhưng thiếu trichKhong hoặc nguonKhong thì KHÔNG coi là hai chiều (giữ nguyên hành vi một chiều).
  const { loadSoTay } = require('../lib/so-tay-gates.js');
  const st1806 = loadSoTay('1806');
  const pbGoc = st1806 && Array.isArray(st1806.phanBiet) ? st1806.phanBiet.find((x) => x && /sôcôla trắng/i.test(String(x.trich || x.hoi || ''))) : null;
  if (pbGoc) {
    try {
      pbGoc.haiChieu = true;
      pbGoc.nguonKhong = 'bieu:1704';
      pbGoc.trichKhong = '   ';
      const rThieuTrich = C.hopNhatCauHoi({ ungVien: ['1704', '1806'], moTa: 'Kẹo mềm', nguon: ['SO_TAY'] });
      const qThieuTrich = rThieuTrich.cauCoTheHoi.find((c) => c.khoa === 'phanBietNhom:1704|1806:efb68010');
      kiem('#3109 (CA NGƯỢC): haiChieu true mà thiếu trichKhong vẫn là câu một chiều', Boolean(qThieuTrich) && qThieuTrich.motChieu === true && giu(qThieuTrich, 'KHONG') === '1704,1806' && qThieuTrich.canCuCau.length === 1);

      // Trường hợp trichKhong hợp lệ và trùng với trich (cùng một đoạn nêu cả hai vế).
      pbGoc.nguonKhong = pbGoc.nguon;
      pbGoc.trichKhong = pbGoc.trich;
      const rTrung = C.hopNhatCauHoi({ ungVien: ['1704', '1806'], moTa: 'Kẹo mềm', nguon: ['SO_TAY'] });
      const qTrung = rTrung.cauCoTheHoi.find((c) => c.khoa === 'phanBietNhom:1704|1806:efb68010');
      kiem('#3109: trichKhong có thể trùng trich khi cùng đoạn nêu hai vế; canCuCau mang đủ cả hai', Boolean(qTrung) && qTrung.motChieu === undefined && giu(qTrung, 'KHONG') === '1806' && qTrung.canCuCau.length === 2);
    } finally {
      delete pbGoc.haiChieu;
      delete pbGoc.nguonKhong;
      delete pbGoc.trichKhong;
    }
  }
}

// ── Bảo vệ S8-11: các nhóm cùng dạng nguyên sinh (3901/3902/3903) ghi nhận minh bạch KHONG_TACH_UNG_VIEN (#2989) ──
{
  const rCungDang = C.hopNhatCauHoi({ ungVien: ['3901', '3902', '3903'], moTa: 'Hạt nhựa nguyên sinh' });
  const qDang = rCungDang.cauCoTheHoi.find((c) => c.khoa === 'truc:DANG_NHUA_CH39');
  const locDang = rCungDang.biLoc.find((b) => b.khoa === 'truc:DANG_NHUA_CH39' && b.nguon === 'SOI_TRUC');
  kiem('#2989 (s8-11): 3901/3902/3903 cùng dạng nguyên sinh không lọt truc:DANG_NHUA_CH39 vào cauCoTheHoi mà ghi KHONG_TACH_UNG_VIEN trong biLoc',
    !qDang && Boolean(locDang) && locDang.lyDo === 'KHONG_TACH_UNG_VIEN',
    JSON.stringify({ qDang, locDang, biLocTheoLyDo: rCungDang.thongKe?.biLocTheoLyDo }));
}

// ── #3228: Khoá LIET_KE tách đủ giá trị lá khác giuKhac, không chèn khoá cha thừa & không bơm KHAC ở phân nhóm kín ──
{
  const fs = require('node:fs');
  const path = require('node:path');
  const { fileURLToPath } = require('node:url');
  const { dungLuaChonLietKe } = require('../lib/tri-thuc/dau-doc-cau-hoi/ranh-gioi-pn6.js');
  const { traLoiTienTri } = require('../lib/tri-thuc/khach-gia-lap.js');
  const TV = require('../lib/tu-vung.js');
  const DK = require('../lib/dieu-kien-so.js');
  const { loadSoTay, loadRanhGioiDuyet } = require('../lib/so-tay-gates.js');
  const pn6Cua = (h4) => [...new Set((loadSoTay(h4)?.tieuChi6 || []).map((c) => String(c.hs6 || '').replace(/\D/g, '').slice(0, 6)).filter((m) => m.length === 6))].sort();

  // 1) soTayTieuChi6:8506:loaiPin — đúng 7 lựa chọn (gồm KIEM, KEM_CACBON) + KHAC (850680/850690)
  {
    const uv8506 = pn6Cua('8506');
    const rPin = C.hopNhatCauHoi({ ungVien: uv8506, moTa: 'Pin kiềm khô AA 1,5V', nguon: ['SO_TAY_BAC_SAU'] });
    const qPin = rPin.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8506:loaiPin');
    const valsPin = qPin ? qPin.luaChon.map((o) => o.value) : [];
    const duPin = ['DIOXIT_MANGAN', 'KEM_CACBON', 'KIEM', 'OXIT_THUY_NGAN', 'OXIT_BAC', 'LITI', 'KEM_KHI', 'KHAC'];
    kiem('#3228 soTayTieuChi6:8506:loaiPin: có đúng 7 lựa chọn tách nhánh (gồm KIEM, KEM_CACBON) và KHAC',
      Boolean(qPin) && JSON.stringify(valsPin) === JSON.stringify(duPin),
      JSON.stringify(valsPin));
    const apKiem = C.apDungTraLoi(uv8506, qPin, 'KIEM');
    const apKemC = C.apDungTraLoi(uv8506, qPin, 'KEM_CACBON');
    const apKhacPin = C.apDungTraLoi(uv8506, qPin, 'KHAC');
    const apLiti = C.apDungTraLoi(uv8506, qPin, 'LITI');
    kiem('#3228 8506:loaiPin: chọn KIEM giữ 850610 và loại 850630..850660',
      apKiem.conSong.includes('850610') && ['850630', '850640', '850650', '850660'].every((m) => !apKiem.conSong.includes(m)),
      JSON.stringify(apKiem.conSong));
    kiem('#3228 8506:loaiPin: chọn KEM_CACBON giữ 850610 và loại 850630..850660',
      apKemC.conSong.includes('850610') && ['850630', '850640', '850650', '850660'].every((m) => !apKemC.conSong.includes(m)),
      JSON.stringify(apKemC.conSong));
    kiem('#3228 8506:loaiPin: chọn KHAC thu gọn đúng giuKhac (850680/850690) thay vì giữ cả 6 phân nhóm',
      JSON.stringify(apKhacPin.conSong) === JSON.stringify(['850680', '850690']),
      JSON.stringify(apKhacPin.conSong));
    kiem('#3228 8506:loaiPin (đối chứng): chọn LITI giữ 850650 và loại 850610/30/40/60',
      apLiti.conSong.includes('850650') && ['850610', '850630', '850640', '850660'].every((m) => !apLiti.conSong.includes(m)));
  }

  // 2) Các khoá LIET_KE bậc 6 số: giữ gọn nút khác giuKhac, gom nút trùng giuKhac vào KHAC
  {
    const uv9405 = pn6Cua('9405');
    const r9405 = C.hopNhatCauHoi({ ungVien: uv9405, moTa: 'Đèn chiếu sáng', nguon: ['SO_TAY_BAC_SAU'] });
    const qSang = r9405.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:9405:nguonSang');
    const qNang = r9405.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:9405:nguonNangLuong');
    kiem('#3228 9405:nguonSang: gọn đúng [LED, KHAC], không tạo nút thừa trùng KHAC; chọn KHAC loại nhánh chỉ LED (940511)',
      Boolean(qSang)
      && JSON.stringify(qSang.luaChon.map((o) => o.value)) === JSON.stringify(['LED', 'KHAC'])
      && !C.apDungTraLoi(uv9405, qSang, 'KHAC').conSong.includes('940511')
      && C.apDungTraLoi(uv9405, qSang, 'KHAC').conSong.includes('940519'));
    kiem('#3228 9405:nguonNangLuong: gọn đúng [QUANG_DIEN, KHAC], chọn KHAC loại 940541',
      Boolean(qNang)
      && JSON.stringify(qNang.luaChon.map((o) => o.value)) === JSON.stringify(['QUANG_DIEN', 'KHAC'])
      && !C.apDungTraLoi(uv9405, qNang, 'KHAC').conSong.includes('940541'));

    const uv8419 = pn6Cua('8419');
    const qNl = C.hopNhatCauHoi({ ungVien: uv8419, moTa: 'Bình đun nước nóng', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8419:nhienLieu');
    kiem('#3228 8419:nhienLieu: gọn đúng [GA, KHAC], chọn KHAC loại 841911',
      Boolean(qNl)
      && JSON.stringify(qNl.luaChon.map((o) => o.value)) === JSON.stringify(['GA', 'KHAC'])
      && !C.apDungTraLoi(uv8419, qNl, 'KHAC').conSong.includes('841911'));

    const uv8467 = pn6Cua('8467');
    const qDl = C.hopNhatCauHoi({ ungVien: uv8467, moTa: 'Dụng cụ cầm tay', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8467:nguonDongLuc');
    kiem('#3228 8467:nguonDongLuc: gọn đúng [KHI_NEN, KHAC], chọn KHAC loại 846711/846719 và giữ 846789',
      Boolean(qDl)
      && JSON.stringify(qDl.luaChon.map((o) => o.value)) === JSON.stringify(['KHI_NEN', 'KHAC'])
      && !C.apDungTraLoi(uv8467, qDl, 'KHAC').conSong.includes('846711')
      && C.apDungTraLoi(uv8467, qDl, 'KHAC').conSong.includes('846789'));

    const uv8501S813 = ['850110', '850120', '850131'];
    const q8501 = C.hopNhatCauHoi({ ungVien: uv8501S813, moTa: 'Động cơ điện', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8501:loaiDongDien');
    kiem('#3228 8501:loaiDongDien mẫu s8-13: đúng [MOT_CHIEU, KHAC] (khớp bản chụp s8 gốc)',
      Boolean(q8501)
      && JSON.stringify(q8501.luaChon.map((o) => o.value)) === JSON.stringify(['MOT_CHIEU', 'KHAC']));

    const uv3920 = pn6Cua('3920');
    const q3920 = C.hopNhatCauHoi({ ungVien: uv3920, moTa: 'Tấm nhựa', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:3920:loaiNhuaPolyme');
    kiem('#3228 3920:loaiNhuaPolyme (giaTriCha): đủ 17 giá trị + KHAC, PMMA giữ 392051, PET giữ 392062, KHAC chỉ giữ 392099',
      Boolean(q3920) && q3920.luaChon.length === 18
      && C.apDungTraLoi(uv3920, q3920, 'PMMA').conSong.includes('392051')
      && C.apDungTraLoi(uv3920, q3920, 'PET').conSong.includes('392062')
      && C.apDungTraLoi(uv3920, q3920, 'KHAC').conSong.join() === '392099');

    const uv6109 = pn6Cua('6109');
    const qSoi = C.hopNhatCauHoi({ ungVien: uv6109, moTa: 'Áo thun', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:6109:loaiSoiDet');
    kiem('#3228 6109:loaiSoiDet: gọn đúng [BONG, KHAC], KHAC thu về 610990 (khớp mọi sợi ngoài bông)',
      Boolean(qSoi) && JSON.stringify(qSoi.luaChon.map((o) => o.value)) === JSON.stringify(['BONG', 'KHAC'])
      && C.apDungTraLoi(uv6109, qSoi, 'KHAC').conSong.join() === '610990');

    const uv9401 = pn6Cua('9401');
    const qVl = C.hopNhatCauHoi({ ungVien: uv9401, moTa: 'Ghế ngồi', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:9401:vatLieuKhac');
    kiem('#3228 9401:vatLieuKhac: gọn đúng [SONG_MAY, TRE, LIEU_GAI, KHAC], KHAC loại 940152/940153',
      Boolean(qVl) && JSON.stringify(qVl.luaChon.map((o) => o.value)) === JSON.stringify(['SONG_MAY', 'TRE', 'LIEU_GAI', 'KHAC'])
      && !C.apDungTraLoi(uv9401, qVl, 'KHAC').conSong.includes('940153'));

    const uv3917 = pn6Cua('3917');
    const qPoly = C.hopNhatCauHoi({ ungVien: uv3917, moTa: 'Ống nhựa', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:3917:loaiNhuaPolyme');
    kiem('#3228 3917:loaiNhuaPolyme: gọn đúng [ETYLEN, PROPYLEN, VINYL_CLORUA, KHAC], KHAC giữ 391729 và loại 391721..23',
      Boolean(qPoly) && JSON.stringify(qPoly.luaChon.map((o) => o.value)) === JSON.stringify(['ETYLEN', 'PROPYLEN', 'VINYL_CLORUA', 'KHAC'])
      && C.apDungTraLoi(uv3917, qPoly, 'KHAC').conSong.includes('391729')
      && !C.apDungTraLoi(uv3917, qPoly, 'KHAC').conSong.includes('391721'));
  }

  // 3) Bậc 8 số (RANH_GIOI_PN6 & SO_TAY_BAC_SAU dong8) + 13 phân nhóm kín không chèn cha/không bơm KHAC
  {
    const uv621010 = ['62101011', '62101019', '62101090'];
    const qBh = C.hopNhatCauHoi({ ungVien: uv621010, moTa: 'Quần áo bảo hộ chống cháy', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:621010:tinhNangBaoHo');
    kiem('#3228 ranhGioiPn6:621010:tinhNangBaoHo: tách đúng nhánh con CHONG_CHAY/CHONG_HOA_CHAT_PHONG_XA + cha daNeu + KHAC (gom CHONG_NO)',
      Boolean(qBh)
      && JSON.stringify(qBh.luaChon.map((o) => o.value)) === JSON.stringify(['CHONG_CHAY', 'CHONG_HOA_CHAT_PHONG_XA', 'HOA_CHAT_PHONG_XA_CHONG_CHAY', 'KHAC'])
      && C.apDungTraLoi(uv621010, qBh, 'CHONG_CHAY').conSong.includes('62101011')
      && !C.apDungTraLoi(uv621010, qBh, 'CHONG_CHAY').conSong.includes('62101019')
      && !C.apDungTraLoi(uv621010, qBh, 'KHAC').conSong.includes('62101011'));

    const uv640192 = ['64019210', '64019290'];
    const q640192 = C.hopNhatCauHoi({ ungVien: uv640192, moTa: 'Ủng bảo hộ lao động mũi thép', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:640192:loaiMuiBaoVe');
    kiem('#3228 ranhGioiPn6:640192:loaiMuiBaoVe: gọn đúng [PHI_KIM_LOAI, KHAC], không tạo nút thừa trùng KHAC',
      Boolean(q640192)
      && JSON.stringify(q640192.luaChon.map((o) => o.value)) === JSON.stringify(['PHI_KIM_LOAI', 'KHAC'])
      && C.apDungTraLoi(uv640192, q640192, 'PHI_KIM_LOAI').conSong.join() === '64019210'
      && C.apDungTraLoi(uv640192, q640192, 'KHAC').conSong.join() === '64019290');

    const uv730512 = ['73051210', '73051290'];
    const q730512 = C.hopNhatCauHoi({ ungVien: uv730512, moTa: 'Ống thép hàn chìm xoắn hồ quang', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:730512:phuongPhapHanOngThep');
    kiem('#3228 ranhGioiPn6:730512:phuongPhapHanOngThep: gọn đúng [HAN_DIEN_TRO_ERW, KHAC], chọn KHAC giữ 73051290',
      Boolean(q730512)
      && JSON.stringify(q730512.luaChon.map((o) => o.value)) === JSON.stringify(['HAN_DIEN_TRO_ERW', 'KHAC'])
      && C.apDungTraLoi(uv730512, q730512, 'KHAC').conSong.join() === '73051290');

    const uv030614 = [...new Set((loadRanhGioiDuyet('030614')?.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.length === 8))].sort();
    const q030614 = C.hopNhatCauHoi({ ungVien: uv030614, moTa: 'Cua đông lạnh', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:030614:phuongPhapBaoQuan');
    kiem('#3228 ranhGioiPn6:030614:phuongPhapBaoQuan: gọn đúng [HUN_KHOI, KHAC], không bơm nút thừa trùng KHAC',
      Boolean(q030614)
      && JSON.stringify(q030614.luaChon.map((o) => o.value)) === JSON.stringify(['HUN_KHOI', 'KHAC']));

    const uv310510 = ['31051010', '31051020', '31051090'];
    const q310510 = C.hopNhatCauHoi({ ungVien: uv310510, moTa: 'Phân bón NPK viên đóng gói 5kg', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:310510:soNguyenToCauThanhPhanBon');
    kiem('#3228 ranhGioiPn6:310510:soNguyenToCauThanhPhanBon: đúng [BA, HAI_PHOSPHO_KALI, HAI_HOAC_BA, KHAC]; chọn BA loại 31051090, KHAC loại 31051020',
      Boolean(q310510)
      && JSON.stringify(q310510.luaChon.map((o) => o.value)) === JSON.stringify(['BA', 'HAI_PHOSPHO_KALI', 'HAI_HOAC_BA', 'KHAC'])
      && !C.apDungTraLoi(uv310510, q310510, 'BA').conSong.includes('31051090')
      && !C.apDungTraLoi(uv310510, q310510, 'KHAC').conSong.includes('31051020'));

    const uv580137 = [...new Set((loadRanhGioiDuyet('580137')?.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.length === 8))].sort();
    const q580137 = C.hopNhatCauHoi({ ungVien: uv580137, moTa: 'Vải sợi nổi vòng', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:580137:kieuDet');
    kiem('#3228 ranhGioiPn6:580137:kieuDet: đúng [NOI_VONG_DA_CAT, NOI_VONG_CHUA_CAT], không chèn khoá cha NOI_VONG và không bơm KHAC',
      Boolean(q580137)
      && JSON.stringify(q580137.luaChon.map((o) => o.value)) === JSON.stringify(['NOI_VONG_DA_CAT', 'NOI_VONG_CHUA_CAT']));

    const uv610520 = [...new Set((loadRanhGioiDuyet('610520')?.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.length === 8))].sort();
    const q610520 = C.hopNhatCauHoi({ ungVien: uv610520, moTa: 'Áo sơ mi sợi nhân tạo', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:610520:loaiSoiDet');
    kiem('#3228 ranhGioiPn6:610520:loaiSoiDet: đúng [SOI_TONG_HOP, SOI_TAI_TAO], không chèn khoá cha NHAN_TAO và không bơm KHAC',
      Boolean(q610520)
      && JSON.stringify(q610520.luaChon.map((o) => o.value)) === JSON.stringify(['SOI_TONG_HOP', 'SOI_TAI_TAO']));

    const uv140120 = ['14012010', '14012021', '14012029', '14012030', '14012090'];
    const q1401 = C.hopNhatCauHoi({ ungVien: uv140120, moTa: 'Song mây', nguon: ['SO_TAY_BAC_SAU'] })
      .cauCoTheHoi.find((c) => c.khoa === 'soTayDong8:140120:vatLieuKhac');
    kiem('#3228 soTayDong8:140120:vatLieuKhac: gọn đúng [SONG_MAY, KHAC], KHAC loại 14012030 và giữ 4 dòng còn lại',
      Boolean(q1401) && JSON.stringify(q1401.luaChon.map((o) => o.value)) === JSON.stringify(['SONG_MAY', 'KHAC'])
      && !C.apDungTraLoi(uv140120, q1401, 'KHAC').conSong.includes('14012030'));

    // Toàn bộ 13 phân nhóm kín (nhận xét mac-agy #7973830802 / #7975090569) không bị bơm thừa nút KHAC
    const PHAN_NHOM_KIN_13 = [
      '020760', '030633', '030639', '030742', '030749', '030811',
      '030821', '030830', '080310', '080510', '121229', '580137', '610520',
    ];
    const biBomKhac = [];
    for (const pn6 of PHAN_NHOM_KIN_13) {
      const rg = loadRanhGioiDuyet(pn6);
      const st = loadSoTay(pn6.slice(0, 4));
      const linesRg = rg ? [...new Set((rg.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.length === 8))].sort() : [];
      const linesSt = st ? [...new Set((st.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.startsWith(pn6) && m.length === 8))].sort() : [];
      for (const [src, lines] of [['RANH_GIOI_PN6', linesRg], ['SO_TAY_BAC_SAU', linesSt]]) {
        if (lines.length < 2) continue;
        const raw = src === 'RANH_GIOI_PN6' ? C.dauDocRanhGioiPn6({ ungVien: lines }) : C.dauDocSoTayBacSau({ ungVien: lines });
        for (const q of raw.cau) {
          const fact = q.khoa.split(':')[2];
          let k = null; try { k = TV.layKhoa(fact); } catch { /* bỏ qua */ }
          if (!k || k.kieu !== 'LIET_KE') continue;
          if (q.luaChon.some((o) => o.value === 'KHAC')) biBomKhac.push(`${pn6}:${src}:${fact}`);
        }
      }
    }
    kiem('#3228 13 phân nhóm kín không bị bơm thừa nút KHAC trên cả RANH_GIOI_PN6 lẫn SO_TAY_BAC_SAU',
      biBomKhac.length === 0,
      JSON.stringify(biBomKhac));
  }

  // 4) Kiểm bất biến toàn kho & traLoiTienTri trên đủ >= 1.060 câu LIET_KE (6.326 cặp + 13 phân nhóm kín)
  {
    const PHAN_NHOM_KIN_SET = new Set([
      '020760', '030633', '030639', '030742', '030749', '030811',
      '030821', '030830', '080310', '080510', '121229', '580137', '610520',
    ]);
    const dirSoTay = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'so-tay');
    const tepSoTay = fs.readdirSync(dirSoTay).filter((f) => /^\d{4}\.json$/.test(f)).sort();
    let tongCauLietKe = 0;
    let maxSoNut = 0;
    let tongCap = 0;
    let okTong = 0;
    let bayTong = 0;
    let kinCap = 0;
    let kinOk = 0;
    const viPhamLa = [];
    const viPhamCha = [];

    const thuCondsDong8 = (lines, soTayObj, fact) => {
      const out = [];
      for (const hs of lines) {
        const dd = DK.duongDiDong8(hs, { soTay: soTayObj });
        for (const g of (dd.nhom || [])) {
          if (!g || !g.dieuKien) continue;
          for (const c of DK.traiPhang(g.dieuKien)) {
            if (!c || !c.fact) continue;
            const fc = DK.anhXaCu()[c.fact] || c.fact;
            if (c.fact === fact || fc === fact) out.push(c);
          }
        }
      }
      return out;
    };

    const kiemCau = (q, k, conds, uv, tinhGiuFn, { laKinRg = false } = {}) => {
      tongCauLietKe += 1;
      if (q.luaChon.length > maxSoNut) maxSoNut = q.luaChon.length;
      const tapCha = new Set(Object.keys((k && k.giaTriCha) || {}));
      const daNeu = new Set(
        (conds || [])
          .filter((c) => c && (!c.op || c.op === 'TRONG') && c.chieu !== 'PHAI_KHONG')
          .flatMap((c) => (Array.isArray(c.value) ? c.value : (c.value == null ? [] : [c.value]))),
      );
      const optMap = new Map(q.luaChon.map((o) => [o.value, o.giu]));
      const khac = optMap.get('KHAC');
      for (const v of k.giaTriHopLe) {
        if (tapCha.has(v)) {
          if (!daNeu.has(v) && optMap.has(v)) viPhamCha.push({ khoa: q.khoa, v });
          continue;
        }
        const g = tinhGiuFn(v);
        if (!g.length || optMap.has(v)) continue;
        if (!khac || khac.join() !== g.join()) viPhamLa.push({ khoa: q.khoa, v, g, khac });
      }
      for (const ma of uv) {
        const tr = traLoiTienTri([q], { maDung: ma });
        const giaTri = tr.duKien[0]?.giaTri;
        const dat = Boolean(giaTri && giaTri !== 'KHONG_RO');
        tongCap += 1;
        if (dat) okTong += 1;
        if (tr.cauBay.length > 0) bayTong += 1;
        if (laKinRg) {
          kinCap += 1;
          if (dat) kinOk += 1;
        }
      }
    };

    for (const f of tepSoTay) {
      const s = loadSoTay(f.slice(0, 4));
      if (!s) continue;
      const pn6s = [...new Set((s.tieuChi6 || []).map((c) => String(c.hs6 || '').replace(/\D/g, '').slice(0, 6)).filter((m) => m.length === 6))].sort();
      if (pn6s.length >= 2) {
        for (const q of C.dauDocSoTayBacSau({ ungVien: pn6s }).cau) {
          if (!q.khoa.startsWith('soTayTieuChi6:')) continue;
          const fact = q.khoa.split(':')[2];
          let k = null; try { k = TV.layKhoa(fact); } catch { /* bỏ qua */ }
          if (!k || k.kieu !== 'LIET_KE') continue;
          const conds6 = (s.tieuChi6 || []).filter((c) => c && !c.chuaSoHoa && c.fact === fact && pn6s.includes(String(c.hs6 || '').replace(/\D/g, '').slice(0, 6)));
          const byPn6 = new Map();
          for (const c of conds6) {
            const p6 = String(c.hs6).replace(/\D/g, '').slice(0, 6);
            if (!byPn6.has(p6)) byPn6.set(p6, []);
            byPn6.get(p6).push(c);
          }
          kiemCau(q, k, conds6, pn6s, (v) => pn6s.filter((p6) => {
            const cs = byPn6.get(p6);
            if (!cs || !cs.length) return true;
            return !cs.some((c) => { const r = DK.danhGiaDieuKien(c, { fact, giaTri: v }); return r.trangThai === 'TRAI' && r.tatDinh === true; });
          }).sort());
        }
      }

      const byPn6Dong8 = new Map();
      for (const d of (s.dong8 || [])) {
        const m = String(d.hs || '').replace(/\D/g, '');
        if (m.length !== 8) continue;
        const p6 = m.slice(0, 6);
        if (!byPn6Dong8.has(p6)) byPn6Dong8.set(p6, new Set());
        byPn6Dong8.get(p6).add(m);
      }
      const soTayThuan = { nhom: s.nhom, dong8: s.dong8 || [], dieuKienNut: s.dieuKienNut || [] };
      for (const [p6, set8] of byPn6Dong8) {
        const lines = [...set8].sort();
        if (lines.length < 2) continue;
        for (const q of C.dauDocSoTayBacSau({ ungVien: lines }).cau) {
          if (!q.khoa.startsWith('soTayDong8:')) continue;
          const fact = q.khoa.split(':')[2];
          let k = null; try { k = TV.layKhoa(fact); } catch { /* bỏ qua */ }
          if (!k || k.kieu !== 'LIET_KE') continue;
          kiemCau(q, k, thuCondsDong8(lines, soTayThuan, fact), lines, (v) => lines.filter((hs) => {
            const r = DK.doiChieuDong8(hs, [{ fact, giaTri: v, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }], { soTay: soTayThuan });
            return !(r.ketQua === 'MAU_THUAN' && r.coCanCuTatDinh === true);
          }).sort());
        }
        const rg = loadRanhGioiDuyet(p6);
        if (!rg) continue;
        const linesRg = [...new Set((rg.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.length === 8))].sort();
        if (linesRg.length < 2) continue;
        const soTayRg = rg.nhom ? rg : { ...rg, nhom: p6.slice(0, 4) };
        for (const q of C.dauDocRanhGioiPn6({ ungVien: linesRg }).cau) {
          const fact = q.khoa.split(':')[2];
          let k = null; try { k = TV.layKhoa(fact); } catch { /* bỏ qua */ }
          if (!k || k.kieu !== 'LIET_KE') continue;
          kiemCau(q, k, thuCondsDong8(linesRg, soTayRg, fact), linesRg, (v) => linesRg.filter((hs) => {
            const r = DK.doiChieuDong8(hs, [{ fact, giaTri: v, nguon: 'KHACH_KHAI', trangThai: 'DA_CO' }], { soTay: soTayRg });
            return !(r.ketQua === 'MAU_THUAN' && r.coCanCuTatDinh === true);
          }).sort(), { laKinRg: PHAN_NHOM_KIN_SET.has(p6) });
        }
      }
    }
    kiem(`#3228 bất biến toàn kho (${tongCauLietKe} câu LIET_KE, max ${maxSoNut} nút): mọi lá ẩn có tinhGiu === KHAC.giu (0 vi phạm) và không chèn khoá cha thừa (0 vi phạm)`,
      tongCauLietKe >= 1060 && maxSoNut <= 20 && viPhamLa.length === 0 && viPhamCha.length === 0,
      JSON.stringify({ tongCauLietKe, maxSoNut, viPhamLa: viPhamLa.slice(0, 5), viPhamCha: viPhamCha.slice(0, 5) }));
    kiem(`#3228 traLoiTienTri toàn kho (${tongCap} cặp): đạt ok=${okTong} (>= 3805), bay=${bayTong} (= 0) và 13 phân nhóm kín đạt đúng ${kinOk}/${kinCap} (= 38/41)`,
      tongCap === 6326 && okTong >= 3805 && bayTong === 0 && kinOk === 38 && kinCap === 41,
      JSON.stringify({ tongCap, okTong, bayTong, kinOk, kinCap }));
  }

  // 5) Kiểm đơn vị dungLuaChonLietKe: chặn khoá cha ngoài daNeu, lọc PHAI_KHONG, tự sort giu, không giữ nút trùng giuKhac
  {
    const kCha = {
      khoa: 'testCha',
      kieu: 'LIET_KE',
      giaTriHopLe: ['CHA', 'CON1', 'CON2', 'TRUNG_KHAC'],
      giaTriCha: { CHA: ['CON1', 'CON2'] },
      moTaGiaTri: { CHA: { nhanVi: 'cha' }, CON1: { nhanVi: 'con 1' }, CON2: { nhanVi: 'con 2' }, TRUNG_KHAC: { nhanVi: 'trùng khác' } },
    };
    const lcChuan = dungLuaChonLietKe({
      k: kCha,
      conds: [
        { op: 'TRONG', value: ['CON1'] },
        { op: 'TRONG', chieu: 'PHAI_KHONG', value: ['TRUNG_KHAC'] },
        { op: 'KHAC_TRONG', value: ['CHA'] },
      ],
      tinhGiu: (v) => {
        if (v === 'CON1') return ['222222', '111111'];
        if (v === 'CON2') return ['333333', '111111'];
        if (v === 'CHA') return ['333333', '222222', '111111'];
        return ['999999', '111111'];
      },
    });
    kiem('#3228 dungLuaChonLietKe: chặn khoá cha ngoài daNeu, lọc điều kiện PHAI_KHONG/op lạ, gom nút trùng giuKhac vào KHAC và tự .sort() bản sao giu',
      JSON.stringify(lcChuan.map((o) => o.value)) === JSON.stringify(['CON1', 'CON2', 'KHAC'])
      && JSON.stringify(lcChuan[0].giu) === JSON.stringify(['111111', '222222'])
      && JSON.stringify(lcChuan[2].giu) === JSON.stringify(['111111', '999999']),
      JSON.stringify(lcChuan));

    const lcKin = dungLuaChonLietKe({
      k: kCha,
      conds: [{ op: 'TRONG', value: ['CON1', 'CON2'] }],
      tinhGiu: (v) => (v === 'CON1' ? ['111111'] : v === 'CON2' ? ['222222'] : v === 'CHA' ? ['111111', '222222'] : []),
    });
    kiem('#3228 dungLuaChonLietKe (phân hoạch kín): không chèn khoá cha CHA và không bơm nút KHAC khi giuKhac rỗng',
      JSON.stringify(lcKin.map((o) => o.value)) === JSON.stringify(['CON1', 'CON2']),
      JSON.stringify(lcKin));
  }
}

xong();
