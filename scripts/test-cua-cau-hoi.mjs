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
  kiem('câu của nguồn khác không mang cờ một chiều và mỗi lựa chọn vẫn loại được nhóm', truc.cauCoTheHoi.length >= 1 && truc.cauCoTheHoi.every((c) => c.motChieu === undefined && c.luaChon.every((o) => o.giu.length < c.ungVienPhanBiet.length)));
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

// ── #3228: Khoá LIET_KE đưa đủ giá trị được nhắc trong câu hỏi & KHAC không loại oan khi còn giá trị chưa đưa ra ──
{
  const { giaTriNhacTrongCau, dungLuaChonLietKe } = require('../lib/tri-thuc/dau-doc-cau-hoi/ranh-gioi-pn6.js');
  const TV = require('../lib/tu-vung.js');
  const { loadSoTay } = require('../lib/so-tay-gates.js');
  const pn6Cua = (h4) => [...new Set((loadSoTay(h4)?.tieuChi6 || []).map((c) => String(c.hs6 || '').replace(/\D/g, '').slice(0, 6)).filter((m) => m.length === 6))].sort();

  // 1) soTayTieuChi6:8506:loaiPin — đủ 10 giá trị + KHAC; KIEM/KEM_CACBON giữ 850610 & loại 850630..850660; KHAC giữ đủ pb
  const uv8506 = pn6Cua('8506');
  const rPin = C.hopNhatCauHoi({ ungVien: uv8506, moTa: 'Pin kiềm khô AA 1,5V', nguon: ['SO_TAY_BAC_SAU'] });
  const qPin = rPin.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8506:loaiPin');
  const valsPin = qPin ? qPin.luaChon.map((o) => o.value) : [];
  const duPin = ['DIOXIT_MANGAN', 'KEM_CACBON', 'KIEM', 'OXIT_THUY_NGAN', 'OXIT_BAC', 'LITI', 'KEM_KHI', 'AXIT_CHI', 'NIKEN_CADIMI', 'ION_LITI', 'KHAC'];
  kiem('#3228 soTayTieuChi6:8506:loaiPin: có đủ 10 lựa chọn (gồm KIEM, KEM_CACBON, ION_LITI, AXIT_CHI, NIKEN_CADIMI) và KHAC',
    Boolean(qPin) && duPin.every((v) => valsPin.includes(v)) && valsPin.length === duPin.length,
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
  kiem('#3228 8506:loaiPin: chọn KHAC giữ đủ pb gồm 850610 (còn NIKEN_HYDRUA_KIM_LOAI, SAT_NIKEN chưa đưa ra)',
    JSON.stringify(apKhacPin.conSong) === JSON.stringify(uv8506) && apKhacPin.biLoai.length === 0,
    JSON.stringify(apKhacPin.conSong));
  kiem('#3228 8506:loaiPin (đối chứng): chọn LITI giữ 850650 và loại 850610/30/40/60',
    apLiti.conSong.includes('850650') && ['850610', '850630', '850640', '850660'].every((m) => !apLiti.conSong.includes(m)));

  // 2) Các khoá LIET_KE khác ở bậc 6 số: nhánh conGiaTriChuaDuaRa === false (đủ hết giaTriHopLe → KHAC dùng NGOAI_LIET_KE)
  {
    const uv9405 = pn6Cua('9405');
    const r9405 = C.hopNhatCauHoi({ ungVien: uv9405, moTa: 'Đèn chiếu sáng', nguon: ['SO_TAY_BAC_SAU'] });
    const qSang = r9405.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:9405:nguonSang');
    const qNang = r9405.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:9405:nguonNangLuong');
    kiem('#3228 9405:nguonSang (conGiaTriChuaDuaRa=false): đủ LED/HUYNH_QUANG/HALOGEN/SOI_DOT + KHAC, chọn HUYNH_QUANG/KHAC đều loại nhánh chỉ LED (940511)',
      Boolean(qSang)
      && ['LED', 'HUYNH_QUANG', 'HALOGEN', 'SOI_DOT', 'KHAC'].every((v) => qSang.luaChon.some((o) => o.value === v))
      && !C.apDungTraLoi(uv9405, qSang, 'HUYNH_QUANG').conSong.includes('940511')
      && C.apDungTraLoi(uv9405, qSang, 'HUYNH_QUANG').conSong.includes('940519')
      && !C.apDungTraLoi(uv9405, qSang, 'KHAC').conSong.includes('940511'));
    kiem('#3228 9405:nguonNangLuong (conGiaTriChuaDuaRa=false): đủ PIN_AC_QUY/DIEN_LUOI/QUANG_DIEN + KHAC, chọn DIEN_LUOI loại 940541',
      Boolean(qNang)
      && ['PIN_AC_QUY', 'DIEN_LUOI', 'QUANG_DIEN', 'KHAC'].every((v) => qNang.luaChon.some((o) => o.value === v))
      && !C.apDungTraLoi(uv9405, qNang, 'DIEN_LUOI').conSong.includes('940541')
      && !C.apDungTraLoi(uv9405, qNang, 'KHAC').conSong.includes('940541'));

    const uv8419 = pn6Cua('8419');
    const r8419 = C.hopNhatCauHoi({ ungVien: uv8419, moTa: 'Bình đun nước nóng', nguon: ['SO_TAY_BAC_SAU'] });
    const qNl = r8419.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8419:nhienLieu');
    kiem('#3228 8419:nhienLieu (conGiaTriChuaDuaRa=false): đủ GA/DIEN/DAU/LONG_HOAC_KHI_HOA_LONG + KHAC, chọn DIEN/DAU loại 841911',
      Boolean(qNl)
      && ['GA', 'DIEN', 'DAU', 'LONG_HOAC_KHI_HOA_LONG', 'KHAC'].every((v) => qNl.luaChon.some((o) => o.value === v))
      && !C.apDungTraLoi(uv8419, qNl, 'DIEN').conSong.includes('841911')
      && !C.apDungTraLoi(uv8419, qNl, 'DAU').conSong.includes('841911'));

    const uv8467 = pn6Cua('8467');
    const r8467 = C.hopNhatCauHoi({ ungVien: uv8467, moTa: 'Dụng cụ cầm tay', nguon: ['SO_TAY_BAC_SAU'] });
    const qDl = r8467.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:8467:nguonDongLuc');
    kiem('#3228 8467:nguonDongLuc (conGiaTriChuaDuaRa=false): đủ THUY_LUC/KHI_NEN + KHAC, chọn THUY_LUC loại 846711/846719',
      Boolean(qDl)
      && ['THUY_LUC', 'KHI_NEN', 'KHAC'].every((v) => qDl.luaChon.some((o) => o.value === v))
      && !C.apDungTraLoi(uv8467, qDl, 'THUY_LUC').conSong.includes('846711')
      && C.apDungTraLoi(uv8467, qDl, 'THUY_LUC').conSong.includes('846789'));

    const uv3920 = pn6Cua('3920');
    const r3920 = C.hopNhatCauHoi({ ungVien: uv3920, moTa: 'Tấm nhựa', nguon: ['SO_TAY_BAC_SAU'] });
    const q3920 = r3920.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:3920:loaiNhuaPolyme');
    kiem('#3228 3920:loaiNhuaPolyme (conGiaTriChuaDuaRa=false + giaTriCha): có đủ 17 giá trị + KHAC, PMMA giữ 392051, PET giữ 392062, KHAC chỉ giữ 392099',
      Boolean(q3920) && q3920.luaChon.length === 18
      && C.apDungTraLoi(uv3920, q3920, 'PMMA').conSong.includes('392051')
      && C.apDungTraLoi(uv3920, q3920, 'PET').conSong.includes('392062')
      && C.apDungTraLoi(uv3920, q3920, 'KHAC').conSong.join() === '392099');
  }

  // 3) Các khoá LIET_KE khác ở bậc 6 số: nhánh conGiaTriChuaDuaRa === true (KHAC phải giữ đủ pb)
  {
    const uv6109 = pn6Cua('6109');
    const r6109 = C.hopNhatCauHoi({ ungVien: uv6109, moTa: 'Áo thun', nguon: ['SO_TAY_BAC_SAU'] });
    const qSoi = r6109.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:6109:loaiSoiDet');
    kiem('#3228 6109:loaiSoiDet (conGiaTriChuaDuaRa=true): đủ 6 loại được nhắc, chọn SOI_TONG_HOP/SOI_TAI_TAO giữ 610990, chọn KHAC giữ đủ 610910/610990',
      Boolean(qSoi)
      && ['BONG', 'SOI_THUC_VAT_KHAC', 'LEN_LONG_DONG_VAT_MIN', 'TO_TAM', 'SOI_TONG_HOP', 'SOI_TAI_TAO', 'KHAC'].every((v) => qSoi.luaChon.some((o) => o.value === v))
      && C.apDungTraLoi(uv6109, qSoi, 'SOI_TONG_HOP').conSong.join() === '610990'
      && C.apDungTraLoi(uv6109, qSoi, 'SOI_TAI_TAO').conSong.join() === '610990'
      && JSON.stringify(C.apDungTraLoi(uv6109, qSoi, 'KHAC').conSong) === JSON.stringify(uv6109));

    const uv9401 = pn6Cua('9401');
    const r9401 = C.hopNhatCauHoi({ ungVien: uv9401, moTa: 'Ghế ngồi', nguon: ['SO_TAY_BAC_SAU'] });
    const qVl = r9401.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:9401:vatLieuKhac');
    kiem('#3228 9401:vatLieuKhac (conGiaTriChuaDuaRa=true): đủ 10 vật liệu được nhắc + TRE/LIEU_GAI, chọn KHAC giữ đủ pb',
      Boolean(qVl)
      && ['TITAN', 'SONG_MAY', 'XI_MANG_BE_TONG_DA_NHAN_TAO', 'GIAY_XENLULO', 'TRE', 'LIEU_GAI', 'KHAC'].every((v) => qVl.luaChon.some((o) => o.value === v))
      && JSON.stringify(C.apDungTraLoi(uv9401, qVl, 'KHAC').conSong) === JSON.stringify(uv9401));

    const uv3917 = pn6Cua('3917');
    const r3917 = C.hopNhatCauHoi({ ungVien: uv3917, moTa: 'Ống nhựa', nguon: ['SO_TAY_BAC_SAU'] });
    const qPoly = r3917.cauCoTheHoi.find((c) => c.khoa === 'soTayTieuChi6:3917:loaiNhuaPolyme');
    kiem('#3228 3917:loaiNhuaPolyme (conGiaTriChuaDuaRa=true): đủ 14 polyme được nhắc + KHAC giữ đủ pb',
      Boolean(qPoly)
      && ['ETYLEN', 'PROPYLEN', 'STYREN', 'VINYL_CLORUA', 'ACRYLIC', 'PET', 'PMMA', 'NHUA_PHENOLIC', 'KHAC'].every((v) => qPoly.luaChon.some((o) => o.value === v))
      && JSON.stringify(C.apDungTraLoi(uv3917, qPoly, 'KHAC').conSong) === JSON.stringify(uv3917));
  }

  // 4) Bậc 8 số (RANH_GIOI_PN6 và SO_TAY_BAC_SAU dong8) cho cả 2 nhánh conGiaTriChuaDuaRa
  {
    const uv621010 = ['62101011', '62101019', '62101090'];
    const r621010 = C.hopNhatCauHoi({ ungVien: uv621010, moTa: 'Quần áo bảo hộ chống cháy', nguon: ['RANH_GIOI_PN6'] });
    const qBh = r621010.cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:621010:tinhNangBaoHo');
    kiem('#3228 ranhGioiPn6:621010:tinhNangBaoHo (conGiaTriChuaDuaRa=false): đủ 4 giá trị + KHAC, chọn CHONG_CHAY giữ 62101011 & loại 62101019, chọn KHAC loại 62101011',
      Boolean(qBh)
      && ['CHONG_CHAY', 'CHONG_HOA_CHAT_PHONG_XA', 'CHONG_NO', 'HOA_CHAT_PHONG_XA_CHONG_CHAY', 'KHAC'].every((v) => qBh.luaChon.some((o) => o.value === v))
      && C.apDungTraLoi(uv621010, qBh, 'CHONG_CHAY').conSong.includes('62101011')
      && !C.apDungTraLoi(uv621010, qBh, 'CHONG_CHAY').conSong.includes('62101019')
      && !C.apDungTraLoi(uv621010, qBh, 'KHAC').conSong.includes('62101011'));

    const uv140120 = ['14012010', '14012021', '14012029', '14012030', '14012090'];
    const r140120 = C.hopNhatCauHoi({ ungVien: uv140120, moTa: 'Song mây', nguon: ['SO_TAY_BAC_SAU'] });
    const q1401 = r140120.cauCoTheHoi.find((c) => c.khoa === 'soTayDong8:140120:vatLieuKhac');
    kiem('#3228 soTayDong8:140120:vatLieuKhac (conGiaTriChuaDuaRa=true): có đủ 10 vật liệu được nhắc và KHAC giữ đủ pb gồm 14012030',
      Boolean(q1401)
      && ['TITAN', 'SONG_MAY', 'XI_MANG_BE_TONG_DA_NHAN_TAO', 'GIAY_XENLULO', 'KHAC'].every((v) => q1401.luaChon.some((o) => o.value === v))
      && JSON.stringify(C.apDungTraLoi(uv140120, q1401, 'KHAC').conSong) === JSON.stringify(uv140120));

    // P1-1 hồi quy bậc 8 số: 640192 (loaiMuiBaoVe), 730512 (phuongPhapHanOngThep), 310510 (soNguyenToCauThanhPhanBon)
    const uv640192 = ['64019210', '64019290'];
    const q640192 = C.hopNhatCauHoi({ ungVien: uv640192, moTa: 'Ủng bảo hộ lao động cao su mũi thép', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:640192:loaiMuiBaoVe');
    kiem('#3228 ranhGioiPn6:640192:loaiMuiBaoVe: đủ KIM_LOAI, PHI_KIM_LOAI, KHAC; chọn KIM_LOAI giữ 64019290, KHAC loại 64019210',
      Boolean(q640192)
      && JSON.stringify(q640192.luaChon.map((o) => o.value)) === JSON.stringify(['KIM_LOAI', 'PHI_KIM_LOAI', 'KHAC'])
      && C.apDungTraLoi(uv640192, q640192, 'KIM_LOAI').conSong.join() === '64019290'
      && C.apDungTraLoi(uv640192, q640192, 'PHI_KIM_LOAI').conSong.join() === '64019210'
      && C.apDungTraLoi(uv640192, q640192, 'KHAC').conSong.join() === '64019290');

    const uv730512 = ['73051210', '73051290'];
    const q730512 = C.hopNhatCauHoi({ ungVien: uv730512, moTa: 'Ống thép hàn chìm xoắn hồ quang', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:730512:phuongPhapHanOngThep');
    kiem('#3228 ranhGioiPn6:730512:phuongPhapHanOngThep: đủ HAN_DIEN_TRO_ERW, HAN_HO_QUANG_CHIM_XOAN, KHAC; chọn HAN_HO_QUANG_CHIM_XOAN giữ 73051290',
      Boolean(q730512)
      && JSON.stringify(q730512.luaChon.map((o) => o.value)) === JSON.stringify(['HAN_DIEN_TRO_ERW', 'HAN_HO_QUANG_CHIM_XOAN', 'KHAC'])
      && C.apDungTraLoi(uv730512, q730512, 'HAN_HO_QUANG_CHIM_XOAN').conSong.join() === '73051290'
      && C.apDungTraLoi(uv730512, q730512, 'KHAC').conSong.join() === '73051290');

    const uv310510 = ['31051010', '31051020', '31051090'];
    const q310510 = C.hopNhatCauHoi({ ungVien: uv310510, moTa: 'Phân bón NPK viên đóng gói 5kg', nguon: ['RANH_GIOI_PN6'] })
      .cauCoTheHoi.find((c) => c.khoa === 'ranhGioiPn6:310510:soNguyenToCauThanhPhanBon');
    kiem('#3228 ranhGioiPn6:310510:soNguyenToCauThanhPhanBon: đủ BA, HAI_PHOSPHO_KALI, HAI_HOAC_BA, KHAC; chọn BA loại 31051090, KHAC loại 31051020',
      Boolean(q310510)
      && JSON.stringify(q310510.luaChon.map((o) => o.value)) === JSON.stringify(['BA', 'HAI_PHOSPHO_KALI', 'HAI_HOAC_BA', 'KHAC'])
      && !C.apDungTraLoi(uv310510, q310510, 'BA').conSong.includes('31051090')
      && !C.apDungTraLoi(uv310510, q310510, 'KHAC').conSong.includes('31051020'));

    // P1-2 phản chứng: dangBaoCheThuoc không bắt nhầm UONG_HOAC_MO trên dấu phẩy và có MIENG_DAN_THAM_THAU trên 5 PN6
    const nhacThuoc = giaTriNhacTrongCau(TV.layKhoa('dangBaoCheThuoc'), TV.cauHoiCho('dangBaoCheThuoc', 'vi'));
    kiem('#3228 (P1-2 phản chứng) dangBaoCheThuoc: KHÔNG chứa UONG_HOAC_MO và CÓ chứa MIENG_DAN_THAM_THAU',
      !nhacThuoc.has('UONG_HOAC_MO') && nhacThuoc.has('MIENG_DAN_THAM_THAU')
      && ['DANG_UONG', 'DANG_MO', 'DANG_TIEM', 'DANG_TRUYEN', 'MIENG_DAN_THAM_THAU'].every((v) => nhacThuoc.has(v))
      && nhacThuoc.size === 5,
      [...nhacThuoc]);
    const nhacThuocHoac = giaTriNhacTrongCau(TV.layKhoa('dangBaoCheThuoc'), 'Thuốc ở dạng uống hoặc dạng mỡ hay dạng tiêm?');
    kiem('#3228 (P1-2 đối chứng) dangBaoCheThuoc: khi câu hỏi ghi rõ chữ "hoặc" vẫn nhận UONG_HOAC_MO',
      nhacThuocHoac.has('UONG_HOAC_MO') && nhacThuocHoac.has('DANG_TIEM'),
      [...nhacThuocHoac]);

    const { loadRanhGioiDuyet } = require('../lib/so-tay-gates.js');
    for (const pn6Thuoc of ['300410', '300449', '300450', '300490', '300630']) {
      const rgThuoc = loadRanhGioiDuyet(pn6Thuoc);
      const linesThuoc = [...new Set((rgThuoc?.dong8 || []).map((d) => String(d.hs || '').replace(/\D/g, '')).filter((m) => m.length === 8))].sort();
      const qThuoc = C.hopNhatCauHoi({ ungVien: linesThuoc, moTa: 'Thuốc điều trị', nguon: ['RANH_GIOI_PN6'] })
        .cauCoTheHoi.find((c) => c.khoa === `ranhGioiPn6:${pn6Thuoc}:dangBaoCheThuoc`);
      const valsThuoc = qThuoc ? qThuoc.luaChon.map((o) => o.value) : [];
      kiem(`#3228 (P1-2) ranhGioiPn6:${pn6Thuoc}:dangBaoCheThuoc: không bơm thừa UONG_HOAC_MO và có MIENG_DAN_THAM_THAU`,
        Boolean(qThuoc) && !valsThuoc.includes('UONG_HOAC_MO') && valsThuoc.includes('MIENG_DAN_THAM_THAU'),
        JSON.stringify(valsThuoc));
    }
  }

  // 5) Kiểm quét toàn bộ 89/89 khoá LIET_KE (0 sót trên mọi khoá liệt kê rõ, 0 bắt nhầm trên khoá mở & khoá gộp)
  {
    const KY_VONG_89 = {
      loaiDongDien: ['MOT_CHIEU', 'XOAY_CHIEU'],
      soPha: ['MOT_PHA', 'NHIEU_PHA'],
      kieuDotChay: ['TIA_LUA_DIEN', 'CHAY_NEN'],
      nguonSang: ['LED', 'HUYNH_QUANG', 'HALOGEN', 'SOI_DOT'],
      nguonNangLuong: ['PIN_AC_QUY', 'DIEN_LUOI', 'QUANG_DIEN'],
      cachDieuKhien: ['BANG_TAY', 'DIEN_TU', 'DONG_CO', 'KHI_NEN', 'THUY_LUC', 'NHIET'],
      kieuBom: ['PISTON', 'LY_TAM', 'QUAY', 'TAY'],
      loaiRoLe: ['KY_THUAT_SO', 'BAN_DAN', 'DIEN_TU'],
      loaiCongTac: ['TU_DONG_RO_DIEN_QUA_TAI', 'NGAT_SOC_DONG', 'DIEN_TU_HOAC_BAT_NHANH', 'MANG_DIEN_GIA_DUNG', 'DAO_CHIEU_HOAC_CAU_CHI'],
      loaiPhichOCam: ['PHICH_CAM_DIEN_THOAI', 'TIN_HIEU_HINH_TIENG', 'CAP_DONG_TRUC_MACH_IN', 'THONG_THUONG'],
      phamViSuDung: ['GIA_DINH', 'CONG_NGHIEP', 'CONG_CONG'],
      mauHienThi: ['MAU', 'DON_SAC'],
      kieuDongCoDien: ['BUOC', 'HUONG_TRUC'],
      tinhTrang: ['MOI', 'DA_QUA_SU_DUNG'],
      phuongPhapCheTao: ['DUC', 'REN', 'CAN_NONG', 'CAN_NGUOI', 'KEO', 'DAP', 'HAN', 'EP_PHUN', 'THOI', 'DOT_DAP_KEO_GIAN'],
      phuongThucTruyenDan: ['VO_TUYEN', 'HUU_TUYEN'],
      nhienLieu: ['GA', 'DIEN', 'DAU', 'LONG_HOAC_KHI_HOA_LONG'],
      phuongPhapIn: ['BATIK', 'IN_LUOI', 'IN_KY_THUAT_SO', 'IN_CHUYEN_NHIET'],
      loaiSoiDet: ['BONG', 'SOI_THUC_VAT_KHAC', 'LEN_LONG_DONG_VAT_MIN', 'TO_TAM', 'SOI_TONG_HOP', 'SOI_TAI_TAO'],
      dangNguyenSinh: ['LONG_HOAC_NHAO', 'PHAN_TAN', 'HAT_VIEN_VAY_MANH'],
      heDienHoa: ['KEM_CACBON', 'KIEM'],
      lopMaPhu: ['MA_DONG', 'TRANG_NHUA_FLO', 'TRANG_KEM_CROMAT', 'TRANG_THIEC', 'DONG_THAU', 'NHOM', 'NHOM_KEM', 'KEM_NHOM_MAGIE', 'KEM'],
      phuongPhapBaoQuan: ['SONG', 'TUOI_UOP_LANH', 'DONG_LANH', 'KHO_MUOI', 'HUN_KHOI'],
      dangBaoCheThuoc: ['DANG_UONG', 'DANG_MO', 'DANG_TIEM', 'DANG_TRUYEN', 'MIENG_DAN_THAM_THAU'],
      mucDoTinhCheDau: ['DANG_THO', 'DA_TINH_CHE', 'RBD_NBD'],
      mucDoGiaCongGo: ['XE_DOC_CHUA_GIA_CONG', 'BAO_CHA_NHAM_NOI_DAU'],
      tinhNangBaoHo: ['CHONG_CHAY', 'CHONG_HOA_CHAT_PHONG_XA', 'CHONG_NO'],
      loaiMuiBaoVe: ['KIM_LOAI', 'PHI_KIM_LOAI'],
      tinhTrangTayTrang: ['CHUA_TAY_TRANG', 'DA_TAY_TRANG', 'DA_NHUOM', 'TU_SOI_MAU', 'DA_IN'],
      kieuDet: ['VAN_DIEM', 'VAN_CHEO', 'NOI_VONG_DA_CAT', 'NOI_VONG_CHUA_CAT'],
      kieuXeChoNguoi: [],
      kieuXeChoHang: [],
      loaiBoPhanDongCoPiston: [],
      loaiBienDoiTinhDien: [],
      loaiThietBiBaoDong: [],
      dangTamPhienMang: [],
      dangChePhamDietMuoi: ['HUONG_VONG', 'TAM_DIET_MUOI', 'BOT_LAM_HUONG_VONG'],
      loaiHangDanLat: ['TUI_VALI_DU_LICH', 'GIO_DUNG_CHAI'],
      boPhanThitGiaCam: ['CANH', 'DUI', 'GAN', 'GAN_BEO'],
      soCheTom: [],
      loaiThuocLaNguyenLieu: [],
      dangKhoiHoacTamDa: ['DANG_KHOI', 'DANG_TAM'],
      loaiMiBunMien: ['BUN_MI_GAO', 'MIEN', 'MI_KHAC'],
      loaiSanPhamXiMangSoi: ['ONG_HOAC_ONG_DAN', 'PHU_KIEN_GHEP_NOI', 'SAN_PHAM_XAY_DUNG_KHAC'],
      boPhanGiayDep: ['TAM_LOT_GIAY', 'DE_HOAN_THIEN'],
      dangDaiDaiTamPhoDung: ['DAI_VA_DAI', 'TAM_PHO_DUNG'],
      loaiDoDungGiaDinhSatThep: ['DO_DUNG_NHA_BEP', 'GAT_TAN_THUOC_LA'],
      phuongPhapHanOngThep: ['HAN_DIEN_TRO_ERW', 'HAN_HO_QUANG_CHIM_XOAN'],
      loaiDoChoi: ['BUP_BE', 'XE_DIEN_DUONG_RAY', 'MO_HINH_THU_NHO', 'HINH_CON_VAT', 'DO_CHOI_DO_TRI', 'XEP_KHOI_TAP_NOI'],
      kieuChieuSangDen: ['DEN_PHA', 'DEN_ROI'],
      loaiNoiThatYTe: ['GHE_VE_SINH_NGUOI_BENH', 'BAN_KHAM', 'GIUONG_BENH'],
      loaiCaoSu: ['TU_NHIEN', 'TONG_HOP'],
      hinhDangMatCatNgang: ['TRON', 'VUONG_HOAC_CHU_NHAT', 'HINH_THANG'],
      hopKimNhom: ['AA_5082_HOAC_5182', 'HA_1052_H19_HOAC_HA_1050_H18'],
      loaiPin: ['KEM_CACBON', 'KIEM', 'LITI', 'AXIT_CHI', 'NIKEN_CADIMI', 'ION_LITI'],
      soiChiemTiLeLonHon: [],
      chatNgamTamTrangPhu: ['DAU', 'HOA_CHAT_CHIU_LUA', 'NHUNG_XO_VUN', 'SAP_HAC_IN_BITUM'],
      moiTruongSongCuaCa: ['BIEN', 'NUOC_NGOT'],
      thanhPhanCoBan: ['CA_PHE_RANG_XAY', 'CHIET_XUAT_TINH_CHAT_CO_DAC', 'TINH_BOT', 'GELATIN', 'THACH_CAO_PLASTER'],
      nguonGocSinhVat: ['TU_CA', 'TU_DONG_VAT', 'CHI_TU_THUC_VAT'],
      chuaNguyenLieuThayThe: ['LA_THUOC_LA', 'NICOTIN'],
      nguyenLieuLuyen: ['THAN_DA', 'THAN_NON_HOAC_THAN_BUN'],
      soNguyenToCauThanhPhanBon: ['BA', 'HAI_PHOSPHO_KALI', 'HAI_HOAC_BA'],
      moiTruongPhanTan: ['NUOC', 'KHONG_CHUA_NUOC'],
      honHopHfc: [],
      giaiDoanThuocDa: ['CHUAN_BI_DE_THUOC', 'THUOC_THUC_VAT'],
      kimLoaiCoBanKhac: ['CHI', 'THIEC'],
      congNgheIn: ['IN_PHUN', 'LASER', 'IN_KIM'],
      nguyenLyXuLy: ['QUAY', 'PHUN_PHU', 'TIA_LASER_HOAC_TIA_SANG_KHAC', 'CHUM_TIA_ION_HOI_TU'],
      vatLieuKhac: ['TITAN', 'SONG_MAY', 'XI_MANG_BE_TONG_DA_NHAN_TAO', 'XA_CU_HOAC_DOI_MOI', 'VO_DIEP_GIAY', 'GELATIN', 'VANG_HOAC_MA_VANG', 'VAT_LIEU_DET', 'GIAY_XENLULO', 'CARBON_GRAPHIT'],
      loaiNuocXotGiaVi: ['NUOC_XOT', 'GIA_VI_HON_HOP'],
      kieuTruyenDong: ['DAY_DAI', 'KHOP_NOI_TRUC_TIEP', 'DONG_TRUC_DONG_CO', 'DIEN'],
      soTangBom: ['MOT_TANG', 'NHIEU_TANG'],
      kieuHutBom: ['MOT_CHIEU', 'HAI_CHIEU'],
      huongTrucBom: ['NGANG', 'DOC'],
      loaiPhaChe: ['CHUA_PHA_CHE', 'PHA_ETHANOL', 'PHA_KHAC'],
      thePhanDoan: ['THE_RAN', 'THE_LONG'],
      cachBienDoiDau: ['HYDRO_HOA', 'TAI_ESTE_HOA', 'ESTE_HOA_LIEN_HOP', 'ELAIDIN_HOA'],
      nhomPolyme: ['TRUNG_HOP', 'TRUNG_NGUNG_HOAC_TAI_SAP_XEP'],
      dangSanPhamNhom1518: ['DA_BIEN_DOI_HOA_HOC', 'HON_HOP_KHONG_AN_DUOC'],
      toHopChucNangMayIn: ['IN_COPY', 'IN_COPY_SCAN', 'IN_COPY_FAX', 'IN_COPY_SCAN_FAX'],
      loaiBanhWaffleWafer: ['BANH_WAFFLES', 'BANH_XOP_WAFERS'],
      thanhPhanChiemDaSoKhoiLuong: ['HAT_DIEU_HOAC_QUA_HACH_BRAZIL', 'QUA_HACH_KHAC', 'QUA_CHA_LA', 'BO_CAM_QUYT'],
      loaiDungCuThietBiYTeKhac: ['DEN_SOI_QUANG_DEO_DAU_Y_HOC', 'BO_THEO_DOI_TINH_MACH', 'DUNG_CU_THIET_BI_DIEN_TU'],
      chatLieuLopNgoai: ['GO_TECH', 'GO_KHONG_LA_KIM', 'CA_HAI_LOP_GO_LA_KIM'],
      loaiDauHatCoBabassu: ['DAU_HAT_CO', 'DAU_CO_BA_BA_SU'],
      nguonDongLuc: ['THUY_LUC', 'KHI_NEN'],
      cuaLoaiGiaCam: ['GA_GALLUS_DOMESTICUS', 'VIT_NGAN', 'GIA_CAM_CHIM_KHAC'],
      loaiNhuaPolyme: ['ETYLEN', 'PROPYLEN', 'STYREN', 'VINYL_CLORUA', 'ACRYLIC', 'POLYCARBONAT', 'PET', 'PMMA', 'POLYESTE', 'XENLULO', 'POLY_VINYL_BUTYRAL', 'POLYAMIDE', 'NHUA_AMINO', 'NHUA_PHENOLIC'],
    };
    const tatCaLietKe = TV.taiTuVung().khoa.filter((k) => k && k.kieu === 'LIET_KE');
    const lech89 = [];
    const ngoaiHopLe = [];
    for (const k of tatCaLietKe) {
      const cauVi = TV.cauHoiCho(k.khoa, 'vi') || '';
      const got = [...giaTriNhacTrongCau(k, cauVi)].sort();
      if (got.some((v) => !k.giaTriHopLe.includes(v))) ngoaiHopLe.push(k.khoa);
      if (Object.prototype.hasOwnProperty.call(KY_VONG_89, k.khoa)) {
        const exp = [...KY_VONG_89[k.khoa]].sort();
        if (JSON.stringify(got) !== JSON.stringify(exp)) {
          lech89.push({ khoa: k.khoa, got, exp });
        }
      }
    }
    kiem(`#3228 quét đủ 89/89 khoá LIET_KE trong tu-vung@2: khớp tuyệt đối từng giá trị nhắc (0 sót, 0 bắt nhầm)`,
      tatCaLietKe.length >= 89 && Object.keys(KY_VONG_89).length === 89 && lech89.length === 0 && ngoaiHopLe.length === 0,
      JSON.stringify({ tong: tatCaLietKe.length, lech89, ngoaiHopLe }));

    // Bảo vệ phủ định: "không phải kim loại" không được bắt nhầm KIM_LOAI
    const nhacPhiKl = giaTriNhacTrongCau(TV.layKhoa('loaiMuiBaoVe'), 'Mũi giày làm bằng vật liệu không phải kim loại?');
    kiem('#3228 giaTriNhacTrongCau: phủ định "không phải kim loại" chỉ khớp PHI_KIM_LOAI, không bắt nhầm KIM_LOAI',
      nhacPhiKl.has('PHI_KIM_LOAI') && !nhacPhiKl.has('KIM_LOAI'),
      [...nhacPhiKl]);

    // P2-2: Kiểm tra đệm WeakMap (cô lập đột biến, cô lập đối tượng k, tốc độ 5.000 lượt < 50 ms)
    const kPin = TV.layKhoa('loaiPin');
    const cauPin = TV.cauHoiCho('loaiPin', 'vi');
    const sLan1 = giaTriNhacTrongCau(kPin, cauPin);
    sLan1.add('GIA_MAO');
    const sLan2 = giaTriNhacTrongCau(kPin, cauPin);
    const kPinBanSao = { ...kPin, giaTriHopLe: ['KIEM'] };
    const sBanSao = giaTriNhacTrongCau(kPinBanSao, cauPin);
    const tMemo0 = Date.now();
    for (let i = 0; i < 5000; i += 1) giaTriNhacTrongCau(kPin, cauPin);
    const msMemo = Date.now() - tMemo0;
    kiem(`#3228 (P2-2) đệm WeakMap giaTriNhacTrongCau: không nhiễm đột biến/đối tượng khác và 5.000 lượt < 50 ms (${msMemo} ms)`,
      !sLan2.has('GIA_MAO') && sLan2.has('KIEM') && sBanSao.size === 1 && sBanSao.has('KIEM') && msMemo < 50,
      { sLan2: [...sLan2], sBanSao: [...sBanSao], msMemo });
  }

  // 6) Kiểm đơn vị giaTriNhacTrongCau, dungLuaChonLietKe và chịu tải ReDoS (40.000 từ lặp < 2000 ms)
  {
    const nhacMc = giaTriNhacTrongCau(TV.layKhoa('hinhDangMatCatNgang'), TV.cauHoiCho('hinhDangMatCatNgang', 'vi'));
    kiem('#3228 giaTriNhacTrongCau: hinhDangMatCatNgang khớp TRON, VUONG_HOAC_CHU_NHAT ("vuông/chữ nhật"), HINH_THANG và bỏ qua KHAC_TRON',
      nhacMc.has('TRON') && nhacMc.has('VUONG_HOAC_CHU_NHAT') && nhacMc.has('HINH_THANG') && !nhacMc.has('KHAC_TRON'),
      [...nhacMc]);
    const nhacSoi = giaTriNhacTrongCau(TV.layKhoa('loaiSoiDet'), TV.cauHoiCho('loaiSoiDet', 'vi'));
    kiem('#3228 giaTriNhacTrongCau: loaiSoiDet không nhận nhầm chú thích meta (trừ ramie / chương 54–55)',
      nhacSoi.has('BONG') && nhacSoi.has('SOI_TONG_HOP') && !nhacSoi.has('RAMIE') && !nhacSoi.has('NHAN_TAO'),
      [...nhacSoi]);
    kiem('#3228 giaTriNhacTrongCau: đầu vào null/rỗng không ném lỗi',
      giaTriNhacTrongCau(null, 'x').size === 0 && giaTriNhacTrongCau(TV.layKhoa('loaiPin'), '').size === 0);

    const kGia = {
      khoa: 'giaTest',
      kieu: 'LIET_KE',
      giaTriHopLe: ['A', 'B', 'A_HOAC_B'],
      moTaGiaTri: {
        A: { nhanVi: 'loại A', cachDoc: { vi: ['loại\\s+a'], en: [], zh: [] } },
        B: { nhanVi: 'loại B', cachDoc: { vi: ['loại\\s+b'], en: [], zh: [] } },
        A_HOAC_B: { nhanVi: 'loại A hoặc loại B', cachDoc: { vi: ['loại\\s+a\\s+hoặc\\s+loại\\s+b'], en: [], zh: [] } },
      },
    };
    const nhacGiaPhay = giaTriNhacTrongCau(kGia, 'Chọn loại A, loại B hay loại C?');
    kiem('#3228 (P1-2) giá trị gộp 2 vế con (không cần giaTriCha) không khớp dấu phẩy "," ngăn 2 phương án độc lập',
      nhacGiaPhay.has('A') && nhacGiaPhay.has('B') && !nhacGiaPhay.has('A_HOAC_B'),
      [...nhacGiaPhay]);

    const kDon = {
      khoa: 'giaTestDon',
      kieu: 'LIET_KE',
      giaTriHopLe: ['A', 'B'],
      moTaGiaTri: { A: { nhanVi: 'loại A', cachDoc: { vi: ['loại\\s+a'], en: [], zh: [] } }, B: { nhanVi: 'loại B', cachDoc: { vi: ['loại\\s+b'], en: [], zh: [] } } },
    };
    const lcDu = dungLuaChonLietKe({ k: kDon, noiDung: 'Chọn loại A hay loại B?', conds: [{ value: ['A'] }], pb: ['111111', '222222'], tinhGiu: (v) => (v === 'A' ? ['111111'] : ['222222']) });
    const lcThieu = dungLuaChonLietKe({ k: kDon, noiDung: 'Chọn loại nào?', conds: [{ value: ['A'] }], pb: ['111111', '222222'], tinhGiu: (v) => (v === 'A' ? ['111111'] : ['222222']) });
    kiem('#3228 dungLuaChonLietKe: đủ giaTriHopLe → KHAC dùng NGOAI_LIET_KE; thiếu → KHAC giữ đủ pb',
      lcDu.find((o) => o.value === 'KHAC').giu.join() === '222222'
      && lcThieu.find((o) => o.value === 'KHAC').giu.join() === '111111,222222');

    const mauRedos = [
      ['40.000 từ pin lặp', 'kiềm kẽm-cacbon song/mây polyme '.repeat(10000)],
      ['40.000 ngoặc mở lặp', '(trừ nhóm '.repeat(20000)],
      ['40.000 liên kết đã/chưa lặp', 'sợi nổi vòng đã cắt / chưa cắt '.repeat(6000)],
      ['40.000 dấu phẩy dạng thuốc lặp', '(dạng uống, dạng mỡ, tiêm, truyền) '.repeat(6000)],
    ];
    for (const [ten, chuDai] of mauRedos) {
      const t0 = Date.now();
      for (const fk of ['loaiPin', 'vatLieuKhac', 'loaiNhuaPolyme', 'hinhDangMatCatNgang', 'loaiSoiDet', 'dangBaoCheThuoc', 'kieuDet', 'loaiDoChoi']) {
        giaTriNhacTrongCau(TV.layKhoa(fk), chuDai);
      }
      const ms = Date.now() - t0;
      kiem(`#3228 chịu tải ReDoS giaTriNhacTrongCau (${ten}): dưới 2 giây`, ms < 2000, `${ms} ms`);
    }
  }
}

xong();
