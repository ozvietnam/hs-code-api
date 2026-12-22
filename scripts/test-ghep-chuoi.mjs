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
  const dai = G.chuCuaKhach({ vanBanKhach: [{ luot: 1, vai: 'KHACH', chu: `MO_DAU ${'x '.repeat(5000)}` }, { luot: 2, vai: 'KHACH', chu: 'bổ sung: thép không gỉ CUOI_CUNG' }] });
  kiem('quá trần: giữ lời mở đầu và phần mới nhất, bỏ phần giữa', dai.startsWith('MO_DAU') && dai.endsWith('CUOI_CUNG') && dai.length <= 4000);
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
kiem('mã trùng trong thứ tự đọc được gộp: không mất suất, không chặn việc cô lập', (await luot(s0, ['7210', '7210', '7212', '7212', '7208'])).soCa.ungVien.conSong.join() === '7210,7212,7208');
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
kiem('các nhóm đã loại ở bậc 4 vẫn nằm trong sổ ca kèm căn cứ, mỗi mục ghi bac 4', ['7208', '7209', '7210'].every((m) => r3.soCa.ungVien.biLoai.some((b) => String(b.ma) === m && b.canCuCau.length && b.bac === 4)));
kiem('mọi ứng viên còn sống ở chặng dưới đều thuộc nhóm đã cô lập', r3.soCa.ungVien.conSong.length >= 1 && r3.soCa.ungVien.conSong.every((m) => String(m).replace(/^bieu:/, '').startsWith('7212')));
kiem('CA NGƯỢC: bộ ghép chuỗi không tự chốt; chưa có vết tới bậc 8 thì lối ra không phải CHOT', r3.loiRa.loai !== 'CHOT');
{
  const r = await luot(mo(), ['7212']);
  kiem('chỉ một nhóm đọc đầu: đi thẳng chặng dưới, ghi rõ là không qua loại trừ', r.soCa.ghepChuoi.chang === 'BAC_6_8' && r.soCa.ghepChuoi.coLapBang === 'CHI_MOT_NHOM_DOC_DAU');
}

// ── Tên tiếng Trung: điều Bước 0 đã hiểu được dùng tiếp ở chặng 6 và 8 số ──
{
  // "电源适配器" (bộ đổi nguồn điện) có trong từ điển Bước 0 nhưng chuanHoaB0 của bộ đi bậc không đọc được.
  const r = await luot(mo('电源适配器'), ['8504']);
  const vi = await luot(mo('bộ đổi nguồn điện'), ['8504']);
  kiem('tên tiếng Trung mà Bước 0 đã hiểu: vào được chặng dưới 8504, có vết, hỏi đúng câu như tên tiếng Việt', r.soCa.ghepChuoi.chang === 'BAC_6_8' && r.soCa.vet.length >= 1 && r.soCa.vet[0].chon === 'bieu:8504' && r.soCa.ungVien.conSong.length >= 2 && JSON.stringify(r.loiRa.cauHoi) === JSON.stringify(vi.loiRa.cauHoi));
  const la = await luot(mo('呜噜噜哒哒'), ['8504']);
  kiem('CA NGƯỢC: tên tiếng Trung Bước 0 cũng không hiểu thì vẫn dừng, không có vết', la.soCa.vet.length === 0 && la.loiRa.loai !== 'CHOT');
  let soLanGoi = 0;
  await luot(mo('bộ đổi nguồn điện'), ['8504'], { hieuHangBuoc0: (d) => { soLanGoi += 1; return require('../lib/tri-thuc/buoc-0-hieu-hang.js').hieuHangBuoc0(d); } });
  kiem('CA NGƯỢC: tên tiếng Việt bộ đi bậc đã đọc được thì không hỏi lại Bước 0', soLanGoi === 0);
  // Đo giờ CPU sau khi kho dữ liệu đã nạp: lượt đầu của tiến trình mất nhiều giây để nạp, với câu nào cũng vậy, không phải do độ dài câu.
  await G.chayMotLuotGhepChuoi(mo('ống thép'));
  const c0 = process.cpuUsage();
  const lap = await G.chayMotLuotGhepChuoi(mo('电源适配器 '.repeat(40000)));
  const lapT2 = await luot(mo('电源适配器 '.repeat(40000)), ['8504']);
  const c1 = process.cpuUsage(c0);
  kiem('tên tiếng Trung lặp 40.000 lần: cả đường tìm nhóm lẫn chặng 6 và 8 số dưới 2 giây', (c1.user + c1.system) / 1000 < 2000 && Boolean(lap.loiRa && lapT2.loiRa));
}

// ── Không có ứng viên từ thứ tự đọc ──
{
  const r = await luot(mo('xyz'), []);
  kiem('thứ tự đọc rỗng: giữ hành vi của cầu nối S7, ghi rõ chặng', r.soCa.ghepChuoi.chang === 'BO_DI_BAC_TU_DAU' && ['CHUYEN_GIA', 'DUNG_HOI', 'CO_DIEU_KIEN', 'THU_LAI'].includes(r.loiRa.loai));
  const loi = await G.chayMotLuotGhepChuoi(mo('xyz'), { lapCacTruongHop: async () => { throw new Error('hỏng'); } });
  kiem('phễu ném lỗi: không ném ra ngoài, rơi về cầu nối S7 và GHI LẠI lỗi (không nuốt im lặng)', loi.soCa.ghepChuoi.chang === 'BO_DI_BAC_TU_DAU' && loi.soCa.ghepChuoi.loiBac4 === 'hỏng' && r.soCa.ghepChuoi.loiBac4 === undefined);
}

// ── Dữ kiện bác cả cửa sổ: trượt sang các nhóm kế tiếp ──
{
  // Hai nhóm thép đã phủ mạ đứng đầu; khách nói hàng CHƯA phủ mạ. Cả cửa sổ bị bác: nhóm đúng nằm ngoài, phải lấy nhóm kế tiếp.
  const thuTu = ['7210', '7212', '7208', '7209', '8544'];
  const o = { soNhom: 2 };
  const a = await luot(mo(), thuTu, o);
  kiem('cửa sổ hai nhóm: lượt đầu chỉ có hai nhóm đọc đầu', a.soCa.ungVien.conSong.join() === '7210,7212' && a.soCa.ghepChuoi.soLanTruot === 0);
  const b = await luot(traLoi(a.soCa, 'truc:CHIEU_RONG', 'KHONG_RO', 'Không rõ'), thuTu, o);
  kiem('câu khách đã nói không rõ không bị hỏi lại', b.loiRa.loai !== 'DUNG_HOI' || b.loiRa.cauHoi.every((c) => c.khoa !== 'truc:CHIEU_RONG'));
  // Dựng tình huống bác cả cửa sổ bằng một câu có sẵn của cửa: dùng bốn nhóm thép, trả lời phủ mạ ngược với hai nhóm đứng đầu.
  const c0 = await luot(mo(), ['7210', '7212', '7208', '7209'], { soNhom: 4 });
  const cauPhuMa = c0.soCa.cauCoTheHoi.find((c) => c.khoa === 'truc:PHU_MA');
  kiem('có câu phủ mạ để dựng tình huống', Boolean(cauPhuMa));
  const d = await luot(traLoi(c0.soCa, 'truc:PHU_MA', 'CHUA_PHU_MA', 'Chưa phủ, mạ hoặc tráng'), ['7210', '7212', '8544', '7208'], { soNhom: 2 });
  kiem('không có câu phủ mạ cho đúng hai nhóm đều đã phủ mạ: dữ kiện không khớp câu nào thì không loại gì, không trượt', d.soCa.ghepChuoi.soLanTruot === 0 && d.soCa.ungVien.conSong.join() === '7210,7212');
  // Cửa sổ ba nhóm 72.10, 72.12 (đã phủ mạ) và 72.08 (chưa phủ mạ): trả lời "dưới 600" rồi "chưa phủ mạ" → 72.12 sống nhờ chiều rộng
  // nhưng bị bác vì phủ mạ, 72.08 bị bác vì chiều rộng: cả cửa sổ bị bác, phải trượt sang nhóm kế tiếp.
  let e = await luot(mo(), ['7210', '7212', '7208', '7209', '8544'], { soNhom: 3 });
  e = await luot(traLoi(e.soCa, 'truc:CHIEU_RONG', 'DUOI_600', 'Dưới 600 mm'), ['7210', '7212', '7208', '7209', '8544'], { soNhom: 3 });
  kiem('trả lời "dưới 600": còn 72.12', e.soCa.ghepChuoi.conSongBac4.join() === '7212');
  const f = await luot(traLoi(e.soCa, 'truc:PHU_MA', 'CHUA_PHU_MA', 'Chưa phủ, mạ hoặc tráng'), ['7210', '7212', '7208', '7209', '8544'], { soNhom: 3 });
  kiem('thêm "chưa phủ mạ": mọi nhóm của cửa sổ đầu đều có căn cứ loại; kết quả không phụ thuộc thứ tự áp và không nhóm nào biến mất', ['7210', '7212', '7208'].every((m) => f.soCa.ghepChuoi.conSongBac4.includes(m) || f.soCa.ungVien.biLoai.some((x) => String(x.ma) === m && x.canCuCau.length && x.duKien.length)));
}
{
  // Thứ tự đọc chỉ có hai nhóm đều đã phủ mạ; khách nói chưa phủ mạ nhưng không có câu phủ mạ tách hai nhóm này → không bác được.
  // Dùng cặp có câu tách: 72.08 (chưa phủ mạ) và 72.10 (đã phủ mạ), cửa sổ một nhóm một.
  const thuTu = ['7210', '7208'];
  let a = await luot(mo(), thuTu, { soNhom: 2 });
  a = await luot(traLoi(a.soCa, 'truc:PHU_MA', 'CHUA_PHU_MA', 'Chưa phủ, mạ hoặc tráng'), thuTu, { soNhom: 2 });
  kiem('hai nhóm, trả lời loại một: còn đúng nhóm kia và chuyển chặng dưới', a.soCa.ghepChuoi.chang === 'BAC_6_8' && a.soCa.ghepChuoi.nhom4 === '7208');
}

{
  // Trượt thật: cửa sổ hai nhóm 72.10 và 72.08; "chưa phủ mạ" loại 72.10, rồi câu sổ tay trả lời "có tráng mạ" bác nốt 72.08.
  const tl = (r, khoa, gt, chu) => traLoi(r.soCa, khoa, gt, chu);
  const chay = async (thuTu) => {
    let r = await luot(mo('Thép cán phẳng'), thuTu, { soNhom: 2 });
    r = await luot(tl(r, 'truc:PHU_MA', 'CHUA_PHU_MA', 'Chưa phủ, mạ hoặc tráng'), thuTu, { soNhom: 2 });
    return luot(tl(r, 'phanBietNhom:7208|7210:c3ca353c', 'CO', 'Có'), thuTu, { soNhom: 2 });
  };
  const r = await chay(['7210', '7208', '8544', '4901']);
  kiem('dữ kiện bác cả cửa sổ: trượt một lần sang hai nhóm kế tiếp', r.soCa.ghepChuoi.soLanTruot === 1 && r.soCa.ghepChuoi.docDau.join() === '7210,7208,8544,4901' && r.soCa.ungVien.conSong.join() === '8544,4901');
  kiem('hai nhóm của cửa sổ trước nằm trong phần bị loại, có căn cứ, khoá dữ kiện và bac 4', ['7210', '7208'].every((m) => r.soCa.ungVien.biLoai.some((x) => String(x.ma) === m && x.canCuCau.length && x.duKien.length === 1 && x.bac === 4)));
  const het = await chay(['7210', '7208']);
  kiem('bác cả cửa sổ mà thứ tự đọc đã hết: chặng HET_UNG_VIEN, chuyển chuyên gia, không còn nhóm sống', het.soCa.ghepChuoi.chang === 'HET_UNG_VIEN' && het.soCa.ungVien.conSong.length === 0 && het.loiRa.loai === 'CHUYEN_GIA' && het.loiRa.lyDo === 'KHONG_UNG_VIEN');
}

// ── G8: không hỏi lại cùng một câu ──
// Ca thật trên chatbot 14/12/2026: "máy khoan cầm tay" bị hỏi ba lần cùng một ý, mỗi lần bằng chữ của một chú giải khác nhau.
{
  const KHOAN = ['8467', '8465', '8459', '8464', '8205'];
  const A = 'phanBietNhom:8465|8467:882d274e'; // "Dụng cụ cầm tay hoạt động bằng khí nén, thủy lực hoặc gắn động cơ dùng hoặc không dùng điện"
  const CUNG_CHU = ['phanBietNhom:8459|8467:5ea6ff94', 'phanBietNhom:8464|8467:41e4a917']; // cùng mô tả, chép trong chú giải 84.59 và 84.64
  const KHAC_CHU = 'phanBietNhom:8205|8467:fbfb7104'; // mô tả khác chữ của chính nhóm 84.67, trong chú giải 82.05
  kiem('độ giống chữ: trùng nguyên văn là 1, khác dấu thanh ("thuỷ" và "thủy") vẫn là một từ, câu khác nghĩa thì thấp',
    G.doGiongChu('Dụng cụ cầm tay thủy lực', 'dụng cụ cầm tay THUỶ lực') === 1 && G.doGiongChu('Tinh dầu mù tạt', 'Tinh dầu') < G.NGUONG_CUNG_CAU && G.doGiongChu('', 'a') === 0 && G.doGiongChu(null, null) === 0);
  {
    const t0 = Date.now();
    G.doGiongChu('dụng cụ '.repeat(40000), 'cầm tay '.repeat(40000));
    kiem('độ giống chữ trên hai câu 40.000 từ lặp: dưới 2 giây', Date.now() - t0 < 2000);
  }
  const r0 = await luot(mo('Máy khoan cầm tay'), KHOAN);
  const hoi0 = r0.loiRa.cauHoi.map((c) => c.khoa);
  kiem('lượt đầu: trong danh sách hỏi không có hai câu cùng chữ; câu bị bỏ được ghi kèm lý do',
    hoi0.includes(A) && !CUNG_CHU.some((k) => hoi0.includes(k)) && CUNG_CHU.every((k) => r0.soCa.ghepChuoi.cauBoQua.some((x) => x.khoa === k && x.lyDo === 'CUNG_CAU_TRONG_DANH_SACH' && x.tuKhoa === A)));
  const rCo = await luot(traLoi(r0.soCa, A, 'CO', 'Có'), KHOAN);
  kiem('khách trả lời "Có" một lần: ba nhóm có cùng mô tả trong chú giải đều bị loại, 84.67 còn lại', rCo.soCa.ungVien.conSong.join() === '8467,8205' && ['8465', '8459', '8464'].every((m) => rCo.soCa.ungVien.biLoai.some((b) => String(b.ma) === m)));
  kiem('phép loại suy từ câu cùng chữ ghi khoá của câu khách ĐÃ trả lời, ghi rõ áp cho câu nào, và có căn cứ của chính câu đó',
    CUNG_CHU.every((k) => rCo.soCa.ungVien.biLoai.some((b) => b.cungCau === k && b.duKien.join() === A && b.canCuCau.length && b.bac === 4)));
  kiem('đã nhận "Có" cho một mô tả của 84.67: câu nhận diện khác chữ về 84.67 không hỏi nữa, hai nhóm của câu đó cùng ở lại',
    rCo.loiRa.loai !== 'DUNG_HOI' && rCo.soCa.ghepChuoi.cauBoQua.some((x) => x.khoa === KHAC_CHU && x.lyDo === 'DA_NHAN_DIEN_NHOM' && x.nhom === '8467'));
  const rKr = await luot(traLoi(r0.soCa, A, 'KHONG_RO', 'Không rõ'), KHOAN);
  const hoiKr = rKr.loiRa.cauHoi.map((c) => c.khoa);
  kiem('khách không rõ: không nhóm nào bị loại, câu cùng chữ không bị hỏi lại, câu khác chữ vẫn được hỏi',
    rKr.soCa.ungVien.biLoai.length === 0 && !CUNG_CHU.some((k) => hoiKr.includes(k)) && hoiKr.includes(KHAC_CHU) && CUNG_CHU.every((k) => rKr.soCa.ghepChuoi.cauBoQua.some((x) => x.khoa === k && x.lyDo === 'CUNG_CAU_DA_HOI')));
  const rKhong = await luot(traLoi(r0.soCa, A, 'KHONG', 'Không'), KHOAN);
  // Câu này có gốc là câu loại trừ của chú giải nên là câu MỘT CHIỀU (cửa S8): "Không" không loại nhóm nào. Trước 14/12/2026 nhánh
  // "Không" loại 84.67; đo với mô hình thật (thẻ #3057) cho thấy chính phép suy đó làm rơi nhóm đúng.
  kiem('khách trả lời "Không" cho câu một chiều: không nhóm nào bị loại; các câu cùng chữ không còn được hỏi', rKhong.soCa.ungVien.biLoai.length === 0 && rKhong.soCa.ungVien.conSong.includes('8467') && !CUNG_CHU.some((k) => (rKhong.loiRa.cauHoi || []).map((c) => c.khoa).includes(k)));
  kiem('CA NGƯỢC: dữ kiện có bằng chứng không đứng được thì không suy ra gì cho câu cùng chữ',
    (await luot(nhanTraLoi(r0.soCa, { loiKhach: 'ừ', duKien: [{ khoa: A, giaTri: 'CO', bangChung: { loai: 'LOI_KHACH', trich: 'chữ khách không hề nói' } }] }), KHOAN)).soCa.ungVien.biLoai.length === 0);
  // suyTuCauDaHoi: hai câu cùng chữ đã hỏi mà trả lời trái nhau thì không áp gì, và câu thứ ba cũng không hỏi.
  const c3 = (khoa) => ({ khoa, noiDung: 'Hàng có phải là "dụng cụ cầm tay gắn động cơ điện" không?', luaChon: [{ value: 'CO', giu: ['8467'] }, { value: 'KHONG', giu: ['8459'] }] });
  const s = G.suyTuCauDaHoi([c3('a'), c3('b'), c3('c')], new Map([['a', 'CO'], ['b', 'KHONG']]), new Set(['a', 'b']));
  kiem('hai câu cùng chữ đã hỏi có câu trả lời trái nhau: câu thứ ba nhận "không rõ" (không áp, không hỏi)', s.get('c').giaTri === 'KHONG_RO' && !s.has('a') && !s.has('b'));
  // Điều kiện an toàn "cùng chiều trên một nhóm chung".
  const q = (khoa, noiDung, co, khong) => ({ khoa, noiDung, luaChon: [{ value: 'CO', giu: [co] }, { value: 'KHONG', giu: [khong] }] });
  kiem('cùng chữ nhưng TRÁI CHIỀU trên nhóm chung (câu này Có giữ 1602, câu kia Không giữ 1602): không phải cùng một câu',
    G.cungMotCau(q('a', 'Hàng đã được nấu chín chưa?', '1602', '0210'), q('b', 'Hàng chưa được nấu chín?', '0207', '1602')) === 0 && G.suyTuCauDaHoi([q('a', 'Hàng đã được nấu chín chưa?', '1602', '0210'), q('b', 'Hàng chưa được nấu chín?', '0207', '1602')], new Map([['a', 'CO']]), new Set(['a'])).size === 0);
  kiem('cùng chữ nhưng KHÔNG có nhóm chung nào được giữ bởi cùng một lựa chọn: không phải cùng một câu', G.cungMotCau(q('a', 'Hàng đã lên men chưa?', '0403', '0402'), q('b', 'Hàng đã lên men chưa?', '2206', '2202')) === 0);
  kiem('cùng chiều trên nhóm chung và chữ gần như trùng: là cùng một câu, kể cả khi nhóm còn lại khác nhau',
    G.cungMotCau(q('a', 'Sữa hoặc kem đã được làm đông, lên men hoặc axit hoá?', '0403', '0402'), q('b', 'Sữa và kem này đã được làm đông, được lên men hoặc được axit hoá?', '0403', '0401')) >= G.NGUONG_CUNG_CAU);
  kiem('áp câu trả lời cho câu cùng chữ không bao giờ loại nhóm mà chính câu trả lời đó vừa giữ', (() => {
    const a = q('a', 'Sữa đã lên men chưa?', '0403', '0402'); const b = q('b', 'Sữa đã lên men chưa?', '0403', '0401');
    return ['CO', 'KHONG'].every((v) => { const s2 = G.suyTuCauDaHoi([a, b], new Map([['a', v]]), new Set(['a'])).get('b'); const giuA = a.luaChon.find((o) => o.value === v).giu[0]; const giuB = b.luaChon.find((o) => o.value === s2.giaTri).giu; return s2.giaTri === v && (giuA !== '0403' || giuB.includes('0403')); });
  })());
  kiem('câu không phải Có / Không không tham gia suy', G.suyTuCauDaHoi([{ khoa: 'x', noiDung: 'Chiều rộng?', luaChon: [{ value: 'DUOI_600' }, { value: 'TU_600' }] }, { khoa: 'y', noiDung: 'Chiều rộng?', luaChon: [{ value: 'DUOI_600' }, { value: 'TU_600' }] }], new Map([['x', 'DUOI_600']]), new Set(['x'])).size === 0);
  kiem('nhomNhanDien: chỉ nhận câu Có / Không dạng "Hàng có phải là "…" không?" có nhánh Có giữ đúng một nhóm', G.nhomNhanDien(c3('a')) === '8467' && G.nhomNhanDien({ ...c3('a'), noiDung: 'Máy có đặt trên sàn không?' }) === null && G.nhomNhanDien(null) === null);
  // Kênh gọi từ chối câu: câu không vào danh sách hỏi và được ghi lý do.
  const rLoc = await luot(mo('Máy khoan cầm tay'), KHOAN, { locCauHoi: (c) => (c.khoa === A ? 'QUA_DAI_CHO_KENH' : null) });
  kiem('kênh gọi từ chối một câu: câu đó không được hỏi, có ghi lý do', !rLoc.loiRa.cauHoi.some((c) => c.khoa === A) && rLoc.soCa.ghepChuoi.cauBoQua.some((x) => x.khoa === A && x.lyDo === 'QUA_DAI_CHO_KENH'));
}

// ── Hết câu để hỏi ──
{
  const r = await luot(mo('Động cơ và sách'), ['8501', '4901']);
  kiem('hai nhóm không có câu phân biệt: trả lời có điều kiện, bảng có đủ cả hai nhóm, không treo', r.loiRa.loai === 'CO_DIEU_KIEN' && ['8501', '4901'].every((m) => r.loiRa.dapAnDieuKien.some((n) => String(n.ma) === m)));
}

// ── G10, G11: câu nhận dạng nhóm và luật không chốt khi nhóm do khách nhận dạng (opts.nhanDangNhom, mặc định tắt) ──
{
  const ND = require('../lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js');
  const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi.js');
  const PHOT = ['8484', '4016', '8487', '8482', '8422', '8479', '8451'];
  const K1 = ND.khoaNhanDang(PHOT.slice(0, 5));
  const K2 = ND.khoaNhanDang(PHOT.slice(5));
  const bat = (soCa, thuTu = PHOT) => luot(soCa, thuTu, { nhanDangNhom: true });
  const p0 = mo('Phốt làm kín dầu NOK');

  // Mặc định tắt: không có gì đổi.
  const tat = await luot(p0, PHOT);
  kiem('tắt (mặc định): không hỏi câu nhận dạng, sổ ca không ghi nhóm chờ xét', !tat.loiRa.cauHoi?.some((c) => c.nguon === ND.NGUON) && !('choXet' in tat.soCa.ghepChuoi) && !('hoiNhanDang' in tat.soCa.ghepChuoi));

  // Đầu đọc.
  const q = ND.dauDocNhanDangNhom({ cuaSo: PHOT.slice(0, 5), conLai: PHOT.slice(5) }).cau[0];
  kiem('đầu đọc: một lựa chọn cho mỗi nhóm của cửa sổ, nhãn là chữ nhóm trong biểu thuế, lựa chọn cuối giữ đúng nhóm chờ xét', q.luaChon.length === 6 && PHOT.slice(0, 5).every((m, i) => q.luaChon[i].value === `NHOM_${m}` && q.luaChon[i].giu.join() === m && q.luaChon[i].labelVi === ND.chuNhom(m) && q.luaChon[i].labelVi.length > 10) && q.luaChon[5].value === ND.KHONG_MO_TA_NAO && q.luaChon[5].giu.join() === '8479,8451');
  kiem('đầu đọc: chữ câu là câu dữ kiện theo cửa S8 và không nhắc số nhóm; căn cứ là dòng biểu thuế của từng nhóm', phanLoaiCau(q.noiDung) === 'DU_KIEN' && ![...q.noiDung].some((ch) => ch >= '0' && ch <= '9') && q.canCuCau.length === 5 && q.canCuCau.every((x, i) => x.idCau === `bieu:${PHOT[i]}` && x.trich === ND.chuNhom(PHOT[i])));
  kiem('đầu đọc: hết nhóm chờ xét thì lựa chọn không mô tả nào giữ rỗng', ND.dauDocNhanDangNhom({ cuaSo: ['8479', '8451'], conLai: [] }).cau[0].luaChon.at(-1).giu.length === 0);
  kiem('đầu đọc: chỉ một nhóm và không có nhóm chờ xét thì không dựng câu; nhóm không có chữ trong biểu thuế thì không dựng câu', ND.dauDocNhanDangNhom({ cuaSo: ['8484'], conLai: [] }).cau.length === 0 && ND.dauDocNhanDangNhom({ cuaSo: ['8484', '0000'], conLai: [] }).biLoc[0].lyDo === 'KHONG_CO_CHU_NHOM');
  kiem('khoá và giá trị: nhận đúng dạng, từ chối dạng lạ', ND.laKhoaNhanDang(K1) && !ND.laKhoaNhanDang('nhanDangNhom:84x4') && !ND.laKhoaNhanDang('truc:CHIEU_RONG') && !ND.laKhoaNhanDang(null) && ND.nhomCuaGiaTri('NHOM_8484') === '8484' && ND.nhomCuaGiaTri('KHONG_MO_TA_NAO') === null && ND.nhomCuaGiaTri('NHOM_84') === null);
  {
    const t0 = Date.now();
    const dai = `nhanDangNhom:${'8484|'.repeat(40000)}`;
    kiem('khoá 40.000 nhóm lặp: dưới 2 giây và bị từ chối vì quá dài', ND.laKhoaNhanDang(dai) === false && ND.nhomCuaGiaTri(`NHOM_${'1'.repeat(40000)}`) === null && Date.now() - t0 < 2000);
  }

  // Lượt đầu.
  const truocP = JSON.stringify(p0);
  const a1 = await bat(p0);
  kiem('bật, lượt đầu: máy hỏi đúng một câu, là câu nhận dạng của cửa sổ', a1.loiRa.loai === 'DUNG_HOI' && a1.loiRa.cauHoi.length === 1 && a1.loiRa.cauHoi[0].khoa === K1 && a1.soCa.ghepChuoi.hoiNhanDang === K1 && a1.soCa.ghepChuoi.chang === 'BAC_4');
  kiem('bật, lượt đầu: sổ ca ghi nhóm chờ xét; ứng viên còn sống vẫn là cửa sổ', a1.soCa.ghepChuoi.choXet.join() === '8479,8451' && a1.soCa.ungVien.conSong.join() === PHOT.slice(0, 5).join());
  kiem('bật: không sửa sổ ca đầu vào, chạy lại cho cùng kết quả', JSON.stringify(p0) === truocP && JSON.stringify(await bat(p0)) === JSON.stringify(a1));
  kiem('bật, thứ tự đọc chỉ có một nhóm: không có gì để chọn, không hỏi câu nhận dạng', !(await bat(p0, ['8484'])).loiRa.cauHoi?.some((c) => c.nguon === ND.NGUON));

  // Khách chọn một nhóm.
  const b1 = await bat(traLoi(a1.soCa, K1, 'NHOM_8484', 'Mô tả thứ nhất'));
  kiem('khách chọn một nhóm: sang chặng 6 và 8 số từ nhóm đó, ghi cô lập bằng khách nhận dạng', b1.soCa.ghepChuoi.chang === 'BAC_6_8' && b1.soCa.ghepChuoi.nhom4 === '8484' && b1.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG');
  kiem('khách chọn một nhóm: bốn nhóm còn lại của cửa sổ bị loại, căn cứ là chữ của nhóm được chọn, dữ kiện là khoá của câu', ['4016', '8487', '8482', '8422'].every((m) => b1.soCa.ungVien.biLoai.some((x) => x.ma === m && x.bac === 4 && x.duKien.join() === K1 && x.canCuCau.length === 1 && x.canCuCau[0].idCau === 'bieu:8484')));
  kiem('khách chọn một nhóm: nhóm chờ xét không bị ghi là đã loại', !b1.soCa.ungVien.biLoai.some((x) => ['8479', '8451'].includes(String(x.ma))));
  kiem('khách chọn một nhóm: câu nhận dạng không được hỏi lại', !b1.loiRa.cauHoi?.some((c) => c.nguon === ND.NGUON));

  // G11.
  const b2 = await bat(traLoi(b1.soCa, 'chon_duoi_bieu_8484', 'bieu:848420', 'Dòng thứ hai'));
  kiem('G11: vết tới bậc 8 sau khi khách chọn nhóm thì KHÔNG chốt, trả một mã kèm điều kiện', b2.loiRa.loai === 'CO_DIEU_KIEN' && b2.loiRa.lyDo === 'NHOM_DO_KHACH_NHAN_DANG' && b2.loiRa.dapAnDieuKien.length === 1 && b2.loiRa.dapAnDieuKien[0].ma === '84842000' && b2.soCa.ghepChuoi.haChot === 'NHOM_DO_KHACH_NHAN_DANG');
  kiem('G11: điều kiện ghi khoá câu nhận dạng, lựa chọn của khách và chữ của nhóm; căn cứ là dòng biểu thuế của nhóm; có gợi ý hỏi chuyên gia', b2.loiRa.dapAnDieuKien[0].neu[0].khoa === K1 && b2.loiRa.dapAnDieuKien[0].neu[0].giaTri === 'NHOM_8484' && b2.loiRa.dapAnDieuKien[0].neu[0].dienGiai === ND.chuNhom('8484') && b2.loiRa.dapAnDieuKien[0].canCuCau[0].idCau === 'bieu:8484' && b2.loiRa.goiYTiepTheo.hanhDong === 'HOI_CHUYEN_GIA_OZ');
  kiem('G11: ca đi qua bậc nhóm nên sổ ca vẫn ghi đủ cửa sổ và cách cô lập', b2.soCa.ghepChuoi.chang === 'BAC_6_8' && b2.soCa.ghepChuoi.docDau.join() === PHOT.slice(0, 5).join() && b2.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG');
  {
    // Cùng các câu trả lời nhưng tắt tuỳ chọn: dữ kiện nhận dạng không được áp, máy không chốt nhờ nó và không hạ lối ra.
    const kTat = await luot(b2.soCa, PHOT);
    kiem('tắt: dữ kiện nhận dạng trong sổ ca không được áp ở bậc nhóm', kTat.soCa.ghepChuoi.coLapBang !== 'KHACH_NHAN_DANG' && !('haChot' in kTat.soCa.ghepChuoi));
  }
  {
    const chot = { soCa: b2.soCa, loiRa: { loai: 'CHOT', maChot: '84842000' }, ketQuaBoDiBac: null };
    const truocChot = JSON.stringify(chot);
    const ha = G.haChotKhiKhachNhanDang(chot);
    kiem('haChotKhiKhachNhanDang: mã chốt thuộc nhóm khách đã chọn thì hạ thành có điều kiện; không sửa đầu vào', ha.loiRa.loai === 'CO_DIEU_KIEN' && ha.loiRa.dapAnDieuKien[0].ma === '84842000' && JSON.stringify(chot) === truocChot);
    const lech = G.haChotKhiKhachNhanDang({ ...chot, loiRa: { loai: 'CHOT', maChot: '40169390' } });
    kiem('haChotKhiKhachNhanDang: mã chốt nằm ngoài nhóm khách đã chọn là hai nguồn trái nhau, chuyển chuyên gia', lech.loiRa.loai === 'CHUYEN_GIA' && lech.loiRa.lyDo === 'MAU_THUAN_NHAN_DANG_NHOM' && lech.soCa.ghepChuoi.haChot === 'MAU_THUAN_NHAN_DANG_NHOM');
    const khongND = { soCa: a1.soCa, loiRa: { loai: 'CHOT', maChot: '84842000' }, ketQuaBoDiBac: null };
    kiem('haChotKhiKhachNhanDang: ca không có lựa chọn nhận dạng thì lối ra chốt giữ nguyên; lối ra khác chốt giữ nguyên', G.haChotKhiKhachNhanDang(khongND) === khongND && G.haChotKhiKhachNhanDang(b1) === b1);
    const chiKhong = traLoi(a1.soCa, K1, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO);
    const haKhong = G.haChotKhiKhachNhanDang({ soCa: chiKhong, loiRa: { loai: 'CHOT', maChot: '84798900' } });
    kiem('haChotKhiKhachNhanDang: khách chỉ mới nói không mô tả nào thì mã chốt cũng bị hạ, điều kiện là chữ của nhóm chứa mã', haKhong.loiRa.loai === 'CO_DIEU_KIEN' && haKhong.loiRa.dapAnDieuKien[0].ma === '84798900' && haKhong.loiRa.dapAnDieuKien[0].neu[0].khoa === K1 && haKhong.loiRa.dapAnDieuKien[0].neu[0].giaTri === ND.KHONG_MO_TA_NAO && haKhong.loiRa.dapAnDieuKien[0].neu[0].dienGiai === ND.chuNhom('8479') && haKhong.loiRa.dapAnDieuKien[0].canCuCau[0].idCau === 'bieu:8479');
    const kr = traLoi(a1.soCa, K1, 'KHONG_RO', 'Không rõ');
    kiem('haChotKhiKhachNhanDang: câu nhận dạng khách trả lời không rõ không tính là đã chọn nhóm', G.haChotKhiKhachNhanDang({ soCa: kr, loiRa: { loai: 'CHOT', maChot: '84842000' } }).loiRa.loai === 'CHOT');
  }

  // Khách nói không mô tả nào.
  const c1 = await bat(traLoi(a1.soCa, K1, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO));
  kiem('không mô tả nào: cả cửa sổ bị loại, mỗi nhóm bằng chính chữ của nó, và cửa sổ trượt một lần', c1.soCa.ghepChuoi.soLanTruot === 1 && c1.soCa.ungVien.conSong.join() === '8479,8451' && PHOT.slice(0, 5).every((m) => c1.soCa.ungVien.biLoai.some((x) => x.ma === m && x.duKien.join() === K1 && x.canCuCau[0].idCau === `bieu:${m}`)));
  kiem('không mô tả nào: các nhóm đã vào cửa sổ giữ nguyên ở đầu, máy hỏi câu nhận dạng của cửa sổ mới', c1.soCa.ghepChuoi.docDau.join() === PHOT.join() && c1.loiRa.loai === 'DUNG_HOI' && c1.loiRa.cauHoi.length === 1 && c1.loiRa.cauHoi[0].khoa === K2 && c1.soCa.ghepChuoi.choXet.length === 0);
  const c2 = await bat(traLoi(c1.soCa, K2, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO));
  kiem('không mô tả nào tới hết thứ tự đọc: hết ứng viên, chuyển chuyên gia, không giả vờ còn nhóm', c2.soCa.ghepChuoi.chang === 'HET_UNG_VIEN' && c2.soCa.ungVien.conSong.length === 0 && c2.loiRa.loai === 'CHUYEN_GIA' && c2.soCa.ungVien.biLoai.length === PHOT.length);
  {
    // Thứ tự đọc sáu nhóm: khách gạt năm nhóm đầu thì còn đúng một nhóm, không có gì để hỏi nhận dạng. Nhóm đó KHÔNG được chốt.
    const sau = PHOT.slice(0, 6);
    const r1 = await bat(p0, sau);
    const r2 = await bat(traLoi(r1.soCa, K1, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO), sau);
    kiem('không mô tả nào, còn đúng một nhóm chờ xét: nhóm đó đi tiếp nhưng lối ra không bao giờ là chốt', r1.loiRa.cauHoi[0].luaChon.at(-1).giu.join() === '8479' && r2.soCa.ghepChuoi.nhom4 === '8479' && r2.loiRa.loai !== 'CHOT');
  }
  const c3 = await bat(traLoi(c1.soCa, K2, 'NHOM_8451', 'Mô tả thứ hai'));
  kiem('chọn nhóm ở cửa sổ thứ hai: nhóm đó được cô lập, cả cửa sổ đầu vẫn nằm trong phần bị loại', c3.soCa.ghepChuoi.nhom4 === '8451' && c3.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG' && [...PHOT.slice(0, 5), '8479'].every((m) => c3.soCa.ungVien.biLoai.some((x) => x.ma === m)));

  // Một dữ kiện có sẵn đã loại bớt nhóm của cửa sổ trước khi câu nhận dạng được hỏi (người soát độc lập bắt được, PR #3096).
  {
    const KS8 = 'phanBietNhom:8484|8487:2c493418';
    const coSan = traLoi(p0, KS8, 'CO', 'Có');
    const e1 = await bat(coSan);
    const q1 = e1.loiRa.cauHoi[0];
    kiem('dữ kiện có sẵn đã loại một nhóm của cửa sổ: câu nhận dạng chỉ đưa các nhóm còn sống, khoá vẫn theo cả cửa sổ', e1.soCa.ungVien.conSong.join() === '4016,8487,8482,8422' && e1.loiRa.cauHoi.length === 1 && q1.khoa === K1 && q1.luaChon.map((o) => o.value).join() === 'NHOM_4016,NHOM_8487,NHOM_8482,NHOM_8422,KHONG_MO_TA_NAO' && q1.canCuCau.length === 4 && !q1.ungVienPhanBiet.includes('8484') && q1.luaChon.at(-1).giu.join() === '8479,8451');
    const e2 = await bat(traLoi(e1.soCa, K1, 'NHOM_4016', 'Mô tả thứ nhất'));
    kiem('chọn một nhóm còn sống: nhóm đó được cô lập, nhóm đã bị dữ kiện kia loại vẫn nằm trong phần bị loại', e2.soCa.ghepChuoi.nhom4 === '4016' && e2.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG' && ['8484', '8487', '8482', '8422'].every((m) => e2.soCa.ungVien.biLoai.some((x) => x.ma === m)));
    const e3 = await bat(traLoi(e1.soCa, K1, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO));
    kiem('không mô tả nào ở câu đã thu hẹp: cả năm nhóm của cửa sổ nằm trong phần bị loại, cửa sổ trượt', e3.soCa.ghepChuoi.soLanTruot === 1 && e3.soCa.ungVien.conSong.join() === '8479,8451' && PHOT.slice(0, 5).every((m) => e3.soCa.ungVien.biLoai.some((x) => x.ma === m)));
    const e4 = await bat(traLoi(e1.soCa, K1, 'NHOM_8484', 'x'));
    kiem('chọn đúng nhóm mà dữ kiện kia đã loại: hai dữ kiện trái nhau, không áp lựa chọn, chuyển chuyên gia', e4.loiRa.loai === 'CHUYEN_GIA' && e4.loiRa.lyDo === 'MAU_THUAN_NHAN_DANG_NHOM' && e4.soCa.ghepChuoi.mauThuanNhanDang === K1 && e4.soCa.ghepChuoi.chang === 'BAC_4' && e4.soCa.ungVien.conSong.join() === '4016,8487,8482,8422' && e4.soCa.ghepChuoi.coLapBang === undefined);
    // Thứ tự nhận hai câu trả lời không đổi kết quả (G6): chọn 8484 trước, dữ kiện loại 8484 đến sau.
    const e5 = await bat(traLoi(traLoi(a1.soCa, K1, 'NHOM_8484', 'x'), KS8, 'CO', 'Có'));
    kiem('đảo thứ tự hai dữ kiện trái nhau vẫn ra chuyển chuyên gia', e5.loiRa.loai === 'CHUYEN_GIA' && e5.loiRa.lyDo === 'MAU_THUAN_NHAN_DANG_NHOM');
    // Ba đường lọt người soát độc lập bắt được ở vòng soát thứ hai (PR #3096): phép kiểm mâu thuẫn phải dùng ĐÚNG đường thường.
    {
      // (1) Nhóm khách chọn bị loại qua phép suy từ câu cùng chữ (G8), không phải bởi câu trả lời trực tiếp.
      const KHOAN = ['8467', '8465', '8459', '8464', '8205'];
      let k = mo('Máy khoan cầm tay');
      k = traLoi(k, ND.khoaNhanDang(KHOAN), 'NHOM_8459', 'x');
      k = traLoi(k, 'phanBietNhom:8465|8467:882d274e', 'CO', 'Có');
      const thuong = await luot(k, KHOAN); // đường thường, tắt nhận dạng: 8459 phải bị loại thì ca kiểm này mới có nghĩa
      const r = await bat(k, KHOAN);
      kiem('mâu thuẫn qua câu cùng chữ (G8): nhóm khách chọn đã bị phép suy loại thì chuyển chuyên gia, không đi tiếp từ nhóm đó', !thuong.soCa.ghepChuoi.conSongBac4.includes('8459') && r.loiRa.loai === 'CHUYEN_GIA' && r.loiRa.lyDo === 'MAU_THUAN_NHAN_DANG_NHOM' && r.soCa.ghepChuoi.nhom4 === undefined && JSON.stringify(r.soCa.ghepChuoi.conSongBac4) === JSON.stringify(thuong.soCa.ghepChuoi.conSongBac4));
    }
    {
      // (2) Nhóm khách chọn nằm trong cửa sổ bị một dữ kiện bác (đường thường không còn giữ nhóm đó).
      const T = ['7208', '7210', '7209', '7212'];
      let k = mo('thép');
      k = traLoi(k, 'phanBietNhom:7208|7210:c3ca353c', 'CO', 'Có');
      k = traLoi(k, 'truc:PHU_MA', 'DA_PHU_MA', 'Đã phủ, mạ hoặc tráng');
      k = traLoi(k, ND.khoaNhanDang(['7208', '7210']), 'NHOM_7208', 'x');
      const thuong = await luot(k, T, { soNhom: 2 });
      const r = await luot(k, T, { soNhom: 2, nhanDangNhom: true });
      kiem('mâu thuẫn khi dữ kiện khác bác nhóm khách chọn: chuyển chuyên gia, ứng viên còn sống đúng như đường thường', !thuong.soCa.ghepChuoi.conSongBac4.includes('7208') && r.loiRa.loai === 'CHUYEN_GIA' && r.loiRa.lyDo === 'MAU_THUAN_NHAN_DANG_NHOM' && r.soCa.ghepChuoi.chang === 'BAC_4' && JSON.stringify(r.soCa.ghepChuoi.conSongBac4) === JSON.stringify(thuong.soCa.ghepChuoi.conSongBac4));
    }
    {
      // (3) Bộ đi bậc tự chốt ở bước 0 nhờ dữ kiện chọn nhánh, nhưng nhóm khách chọn trái với một dữ kiện khác: mâu thuẫn đi trước.
      let k = traLoi(a1.soCa, K1, 'NHOM_8484', 'Mô tả thứ nhất');
      k = traLoi(k, 'chon_duoi_bieu_8484', 'bieu:848420', 'Dòng thứ hai');
      const truocMT = await bat(k);
      k = traLoi(k, KS8, 'CO', 'Có');
      const r = await bat(k);
      kiem('mâu thuẫn đi trước cả khi bộ đi bậc tự chốt được ở bước 0: không trả một mã kèm điều kiện, chuyển chuyên gia', truocMT.loiRa.lyDo === 'NHOM_DO_KHACH_NHAN_DANG' && r.loiRa.loai === 'CHUYEN_GIA' && r.loiRa.lyDo === 'MAU_THUAN_NHAN_DANG_NHOM' && r.soCa.ghepChuoi.chang === 'BAC_4');
    }
    // Dữ kiện có sẵn KHÔNG loại nhóm khách chọn thì lựa chọn được áp như thường.
    const e6 = await bat(traLoi(traLoi(a1.soCa, K1, 'NHOM_8487', 'x'), KS8, 'CO', 'Có'));
    kiem('dữ kiện kia giữ nhóm khách chọn: không mâu thuẫn, lựa chọn được áp', e6.soCa.ghepChuoi.nhom4 === '8487' && e6.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG' && e6.loiRa.lyDo !== 'MAU_THUAN_NHAN_DANG_NHOM');
  }

  // Khách không rõ.
  const d1 = await bat(traLoi(a1.soCa, K1, 'KHONG_RO', 'Không rõ'));
  kiem('không rõ: câu nhận dạng không được hỏi lại, cửa sổ đứng yên, máy quay về câu loại trừ hoặc trả lời có điều kiện', !d1.loiRa.cauHoi?.some((c) => c.nguon === ND.NGUON) && d1.soCa.ghepChuoi.soLanTruot === 0 && d1.soCa.ungVien.conSong.join() === PHOT.slice(0, 5).join() && ['DUNG_HOI', 'CO_DIEU_KIEN'].includes(d1.loiRa.loai));

  // Trần lượt hỏi của S7 vẫn áp.
  {
    const het = JSON.parse(JSON.stringify(p0));
    het.luotHoi.daHoi = het.luotHoi.tranLuot;
    const r = await bat(het);
    kiem('hết lượt hỏi: không hỏi câu nhận dạng', r.loiRa.loai !== 'DUNG_HOI');
  }
  // Giá trị lạ cho câu nhận dạng: không áp gì.
  {
    const la = await bat(traLoi(a1.soCa, K1, 'NHOM_9999', 'x'));
    kiem('giá trị trả lời không thuộc các lựa chọn: không loại nhóm nào, không trượt', la.soCa.ungVien.biLoai.length === 0 && la.soCa.ghepChuoi.soLanTruot === 0);
  }
}

// ── G12: câu hỏi mở của Bước 0 khi khách không nhận ra mô tả nào (opts.hoiMoBuoc0, mặc định tắt) ──
{
  const ND = require('../lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js');
  const KG = require('../lib/tri-thuc/khach-gia-lap.js');
  const THEP2 = ['8484', '4016', '8487', '8482', '8422', '8479', '8451'];
  const KM = ND.khoaNhanDang(THEP2.slice(0, 5));
  const lapDynamic = async (chu) => ({
    thuTuDoc: String(chu).includes('thép') ? ['8484', '7212', '7210', '7208', '7209', '8544'] : THEP2,
  });
  const m0 = mo('MKH 10003');

  // Mặc định tắt hoiMoBuoc0: vẫn trượt sang cửa sổ kế tiếp, không hỏi câu mở.
  const tat1 = await luot(m0, THEP2, { nhanDangNhom: true });
  const tat2 = await luot(traLoi(tat1.soCa, KM, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO), THEP2, { nhanDangNhom: true });
  kiem('tắt hoiMoBuoc0 (mặc định): không hỏi câu mở, trượt sang câu nhận dạng cửa sổ kế tiếp', tat2.loiRa.loai === 'DUNG_HOI' && tat2.loiRa.cauHoi[0].khoa === ND.khoaNhanDang(['8479', '8451']));

  // Phương án (a): hỏi nhận dạng đầu -> khách không mô tả nào -> hỏi đúng một mình câu mở Bước 0 với nguyên văn Luật L2.
  const giaB0 = () => ({
    cauHoiMoCua4So: [{
      mucTieuBac: 0,
      noiDung: 'Hỏi nguyên văn từ Bước 0 về chất liệu và công dụng?',
      vaiTroNguoiTraLoi: 'NHA_CUNG_CAP',
      hinhThucThuThap: 'CHUP_TEM_NHAN',
      canCuCau: [{ idCau: 'gir:1#1', nguon: 'gir:1#1' }],
    }],
  });
  const a2 = await G.chayMotLuotGhepChuoi(
    traLoi(tat1.soCa, KM, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO),
    { lapCacTruongHop: lapDynamic, nhanDangNhom: true, hoiMoBuoc0: true, hieuHangBuoc0: giaB0 },
  );
  const qMo = a2.loiRa.cauHoi[0];
  kiem('G12: sau không mô tả nào ở cửa sổ đầu, hỏi đúng một mình câu mở và giữ nguyên văn Bước 0 (Luật L2)',
    a2.loiRa.loai === 'DUNG_HOI' && a2.loiRa.cauHoi.length === 1 && qMo.khoa === G.KHOA_HOI_MO_BUOC_0 && qMo.nguon === G.NGUON_HOI_MO_BUOC_0
    && qMo.noiDung === 'Hỏi nguyên văn từ Bước 0 về chất liệu và công dụng?' && qMo.vaiTroNguoiTraLoi === 'NHA_CUNG_CAP' && qMo.hinhThucThuThap === 'CHUP_TEM_NHAN' && a2.soCa.ghepChuoi.hoiMoBuoc0 === G.KHOA_HOI_MO_BUOC_0);

  // Khách trả lời "không rõ" ở câu nhận dạng đầu cũng kích hoạt câu mở Bước 0.
  const a2Kr = await G.chayMotLuotGhepChuoi(
    traLoi(tat1.soCa, KM, 'KHONG_RO', 'Không rõ'),
    { lapCacTruongHop: lapDynamic, nhanDangNhom: true, hoiMoBuoc0: true, hieuHangBuoc0: giaB0 },
  );
  kiem('G12: sau không rõ ở cửa sổ đầu cũng hỏi câu mở Bước 0', a2Kr.loiRa.loai === 'DUNG_HOI' && a2Kr.loiRa.cauHoi.length === 1 && a2Kr.loiRa.cauHoi[0].khoa === G.KHOA_HOI_MO_BUOC_0);

  // Trả lời câu mở có từ mới: chuCuaKhach thêm phần mới, thứ tự đọc tính lại nhưng nhóm 8484 đã gạt trước đó vẫn bị loại.
  const sSauMo = nhanTraLoi(a2.soCa, {
    loiKhach: 'thép không hợp kim cán phẳng',
    duKien: [{ khoa: G.KHOA_HOI_MO_BUOC_0, giaTri: 'DA_MO_TA', bangChung: { loai: 'LOI_KHACH', trich: 'thép không hợp kim cán phẳng' } }],
  });
  const a3 = await G.chayMotLuotGhepChuoi(sSauMo, { lapCacTruongHop: lapDynamic, nhanDangNhom: true, hoiMoBuoc0: true, hieuHangBuoc0: giaB0 });
  kiem('G12: sau câu mở có từ mới, thứ tự đọc tính lại, 8484 đã gạt vẫn bị loại và hỏi nhận dạng cửa sổ mới',
    a3.loiRa.loai === 'DUNG_HOI' && a3.loiRa.cauHoi.length === 1 && a3.loiRa.cauHoi[0].khoa === ND.khoaNhanDang(['7212', '7210', '7208', '7209', '8544'])
    && a3.soCa.ungVien.biLoai.some((x) => String(x.ma) === '8484' && x.duKien.includes(KM) && x.canCuCau.length === 1));

  // Trả lời câu mở KHÔNG thêm từ có nghĩa mới (chỉ lặp từ nối/nhãn/mã): chuCuaKhach giữ nguyên, không hỏi lại câu mở.
  const sKhongThemTu = nhanTraLoi(a2.soCa, {
    loiKhach: 'mã MKH 10003 của mẫu',
    duKien: [{ khoa: G.KHOA_HOI_MO_BUOC_0, giaTri: 'DA_MO_TA', bangChung: { loai: 'LOI_KHACH', trich: 'mã MKH 10003 của mẫu' } }],
  });
  kiem('G12: câu trả lời mở không thêm từ có nghĩa mới không đổi chuCuaKhach', G.chuCuaKhach(sKhongThemTu) === 'MKH 10003');
  const a3KhongTu = await G.chayMotLuotGhepChuoi(sKhongThemTu, { lapCacTruongHop: lapDynamic, nhanDangNhom: true, hoiMoBuoc0: true });
  kiem('G12: không thêm từ mới và đã hỏi câu mở thì không hỏi lại, đi tiếp đường cũ',
    a3KhongTu.loiRa.loai === 'DUNG_HOI' && a3KhongTu.loiRa.cauHoi[0].khoa === ND.khoaNhanDang(['8479', '8451']));

  // Rủi ro 1 (quy tắc 6b): lời trả lời câu mở 40.000 từ lặp giữ trần <= 4000 và chạy dưới 2 giây.
  {
    const t0 = Date.now();
    const s40k = nhanTraLoi(a2.soCa, {
      loiKhach: 'thép '.repeat(40000),
      duKien: [{ khoa: G.KHOA_HOI_MO_BUOC_0, giaTri: 'DA_MO_TA', bangChung: { loai: 'LOI_KHACH', trich: 'thép' } }],
    });
    const chu40k = G.chuCuaKhach(s40k);
    const r40k = await G.chayMotLuotGhepChuoi(s40k, { lapCacTruongHop: lapDynamic, nhanDangNhom: true, hoiMoBuoc0: true });
    kiem('G12 hiệu năng 40.000 từ lặp ở câu mở: giữ trần 4.000 ký tự và xong dưới 2 giây',
      chu40k.length <= 4000 && Date.now() - t0 < 2000 && r40k.loiRa.loai === 'DUNG_HOI');
  }

  // Phương án (b): hỏi mở ngay ở lượt đầu khi lời mở đầu có dưới 3 từ có nghĩa.
  const b1 = await G.chayMotLuotGhepChuoi(m0, { lapCacTruongHop: async () => ({ thuTuDoc: [] }), nhanDangNhom: true, hoiMoBuoc0: true, hoiMoNgayKhiKhongNghia: true, hieuHangBuoc0: giaB0 });
  kiem('G12 phương án (b): mở đầu vô nghĩa (< 3 từ có nghĩa) hỏi ngay câu mở ở lượt 1 kể cả khi thứ tự đọc rỗng',
    G.laMoDauKhongNghia('MKH 10003') === true && G.laMoDauKhongNghia('Máy bơm nước ly tâm') === false
    && b1.loiRa.loai === 'DUNG_HOI' && b1.loiRa.cauHoi.length === 1 && b1.loiRa.cauHoi[0].khoa === G.KHOA_HOI_MO_BUOC_0);

  // Bảo vệ G12 khi đi tới CHOT sau câu mở (không qua lựa chọn nhóm): haChotKhiKhachNhanDang hạ thành CO_DIEU_KIEN.
  {
    const sChiMo = nhanTraLoi(m0, {
      loiKhach: 'thép cán phẳng',
      duKien: [{ khoa: G.KHOA_HOI_MO_BUOC_0, giaTri: 'DA_MO_TA', bangChung: { loai: 'LOI_KHACH', trich: 'thép cán phẳng' } }],
    });
    const haMo = G.haChotKhiKhachNhanDang({ soCa: sChiMo, loiRa: { loai: 'CHOT', maChot: '72123010' } });
    kiem('G12: lối ra CHOT sau câu mở Bước 0 bị hạ thành CO_DIEU_KIEN',
      haMo.loiRa.loai === 'CO_DIEU_KIEN' && haMo.loiRa.lyDo === 'NHOM_DO_KHACH_NHAN_DANG' && haMo.loiRa.dapAnDieuKien[0].ma === '72123010');
  }

  // Người trả lời giả lập biết trả lời câu mở.
  {
    const ansTt = await KG.taoNguoiTraLoiGiaLap({ nguoi: 'TIEN_TRI' })([qMo], { maDung: '72123010', ten: 'Thép lá cán phẳng mạ kẽm' });
    const ansIl = await KG.taoNguoiTraLoiGiaLap({ nguoi: 'IM_LANG' })([qMo], {});
    const ansMh = await KG.taoNguoiTraLoiGiaLap({
      nguoi: 'MO_HINH',
      goiMoHinh: async () => JSON.stringify({ traLoi: [{ khoa: qMo.khoa, giaTri: 'Thép lá mạ kẽm để lợp mái', trich: 'Thép lá mạ kẽm' }] }),
    })([qMo], { hoSoThat: 'Hồ sơ kỹ thuật: Thép lá mạ kẽm dùng lợp mái.' });
    kiem('khách giả lập câu mở: TIEN_TRI trả mô tả đầy đủ, IM_LANG trả không rõ, MO_HINH trích hồ sơ thật',
      ansTt.cauBay.length === 0 && ansTt.loiKhach === 'Thép lá cán phẳng mạ kẽm' && ansTt.duKien[0].giaTri === 'DA_MO_TA'
      && ansIl.duKien[0].giaTri === 'KHONG_RO'
      && ansMh.duKien[0].giaTri === 'DA_MO_TA' && ansMh.duKien[0].bangChung.loai === 'TAI_LIEU' && ansMh.loiKhach.includes('Thép lá'));
  }

  // Việc F (#3116, CEO 15/12/2026): mienLuotHoiMo miễn tính lượt cho câu mở Bước 0; tắt thì tăng daHoi như cũ; không có câu mở thì giữ trần 4 câu.
  {
    const a2Mien = await G.chayMotLuotGhepChuoi(
      traLoi(tat1.soCa, KM, ND.KHONG_MO_TA_NAO, ND.NHAN_KHONG_MO_TA_NAO),
      { lapCacTruongHop: lapDynamic, nhanDangNhom: true, hoiMoBuoc0: true, mienLuotHoiMo: true, hieuHangBuoc0: giaB0 },
    );
    kiem('Việc F: lượt hỏi mở đánh dấu ghepChuoi.mienLuotHoiMo = true khi bật mienLuotHoiMo',
      a2Mien.soCa.ghepChuoi.mienLuotHoiMo === true && a2Mien.soCa.luotHoi.daHoi === 1 && a2Mien.soCa.luotHoi.tranLuot === 4);

    const sSauMoMien = nhanTraLoi(a2Mien.soCa, {
      loiKhach: 'thép không hợp kim cán phẳng',
      duKien: [{ khoa: G.KHOA_HOI_MO_BUOC_0, giaTri: 'DA_MO_TA', bangChung: { loai: 'LOI_KHACH', trich: 'thép không hợp kim cán phẳng' } }],
    });
    kiem('Việc F: trả lời câu mở không tăng luotHoi.daHoi, giữ nguyên tranLuot = 4, đặt daMienLuotHoiMo = true',
      sSauMoMien.luotHoi.daHoi === 1 && sSauMoMien.luotHoi.tranLuot === 4 && sSauMoMien.luotHoi.daMienLuotHoiMo === true && sSauMoMien.luotHoi.cauDaHoi.includes(G.KHOA_HOI_MO_BUOC_0));

    // Hỏi đủ 4 câu tính lượt (1 nhanDang đầu + câu mở miễn + 3 câu nữa = 5 câu hỏi tất cả), tới daHoi === 4 thì dừng HET_LUOT_HOI.
    const thuTuDai = ['8484', '7212', '7210', '7208', '7209', '8544', '8479', '8451', '8414', '8413', '8419', '8421', '8481', '8483', '8501', '8504', '8536', '8537', '8543', '7308', '7318', '7326', '3919', '3920', '3921', '3926'];
    const lapDynamicDai = async () => ({ thuTuDoc: thuTuDai });
    let ca5 = await G.chayMotLuotGhepChuoi(sSauMoMien, { lapCacTruongHop: lapDynamicDai, nhanDangNhom: true, hoiMoBuoc0: true, mienLuotHoiMo: true, hieuHangBuoc0: giaB0 });
    let soCauDaTraLoi = 2; // 1 nhận dạng + 1 câu mở
    for (let step = 0; step < 5 && ca5.loiRa.loai === 'DUNG_HOI'; step += 1) {
      const q = ca5.loiRa.cauHoi[0];
      const oLast = q.luaChon[q.luaChon.length - 1];
      const sau = nhanTraLoi(ca5.soCa, {
        loiKhach: oLast.labelVi || 'Không',
        duKien: [{ khoa: q.khoa, giaTri: String(oLast.value), bangChung: { loai: 'TIEN_TRI' } }],
      });
      soCauDaTraLoi += 1;
      ca5 = await G.chayMotLuotGhepChuoi(sau, { lapCacTruongHop: lapDynamicDai, nhanDangNhom: true, hoiMoBuoc0: true, mienLuotHoiMo: true, hieuHangBuoc0: giaB0 });
    }
    kiem('Việc F: câu thứ 5 được hỏi khi đã có câu mở, dừng khi daHoi === 4 (tổng 5 lượt trả lời)',
      soCauDaTraLoi === 5 && ca5.soCa.luotHoi.daHoi === 4 && ca5.soCa.luotHoi.tranLuot === 4 && ca5.loiRa.loai === 'CO_DIEU_KIEN' && ca5.loiRa.lyDo === 'HET_LUOT_HOI');

    // Tắt mienLuotHoiMo (mặc định): câu mở vẫn tăng daHoi lên 2.
    const sSauMoMacDinh = nhanTraLoi(a2.soCa, {
      loiKhach: 'thép không hợp kim cán phẳng',
      duKien: [{ khoa: G.KHOA_HOI_MO_BUOC_0, giaTri: 'DA_MO_TA', bangChung: { loai: 'LOI_KHACH', trich: 'thép không hợp kim cán phẳng' } }],
    });
    kiem('Việc F: mặc định tắt thì trả lời câu mở vẫn cộng daHoi = 2 như main',
      sSauMoMacDinh.luotHoi.daHoi === 2 && !sSauMoMacDinh.luotHoi.daMienLuotHoiMo);

    // Bật mienLuotHoiMo nhưng ca KHÔNG có câu mở (tắt hoiMoBuoc0): dừng ở đúng 4 lượt, không có câu thứ 5.
    const lapDai = async () => ({ thuTuDoc: thuTuDai.slice(1) });
    let ca4 = await G.chayMotLuotGhepChuoi(m0, { lapCacTruongHop: lapDai, nhanDangNhom: true, hoiMoBuoc0: false, mienLuotHoiMo: true });
    let demKhongMo = 0;
    for (let step = 0; step < 6 && ca4.loiRa.loai === 'DUNG_HOI'; step += 1) {
      const q = ca4.loiRa.cauHoi[0];
      const oLast = q.luaChon[q.luaChon.length - 1];
      const sau = nhanTraLoi(ca4.soCa, {
        loiKhach: oLast.labelVi || 'Không',
        duKien: [{ khoa: q.khoa, giaTri: String(oLast.value), bangChung: { loai: 'TIEN_TRI' } }],
      });
      demKhongMo += 1;
      ca4 = await G.chayMotLuotGhepChuoi(sau, { lapCacTruongHop: lapDai, nhanDangNhom: true, hoiMoBuoc0: false, mienLuotHoiMo: true });
    }
    kiem('Việc F: không có câu mở (tắt hoiMoBuoc0 dù mienLuotHoiMo=true) chỉ hỏi tối đa 4 câu, không có câu thứ 5',
      demKhongMo === 4 && ca4.soCa.luotHoi.daHoi === 4 && !ca4.soCa.luotHoi.daMienLuotHoiMo && ca4.loiRa.loai === 'CO_DIEU_KIEN' && ca4.loiRa.lyDo === 'HET_LUOT_HOI');
  }

  // 13. Việc C (#3116): xacNhanMotNhom (mặc định tắt; bật thì 1 nhóm duy nhất cũng hỏi nhận dạng và không CHOT khi chưa xác nhận).
  {
    const lapMotNhom2710 = async () => ({ thuTuDoc: ['2710'] });
    const m1 = moSoCa({ maLuot: 'gc-vc-1', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Purolan BHT' });

    // Tắt xacNhanMotNhom (mặc định): 1 nhóm đi thẳng BAC_6_8 như main.
    const rMacDinh = await G.chayMotLuotGhepChuoi(m1, { lapCacTruongHop: lapMotNhom2710, nhanDangNhom: true });
    kiem('Việc C: tắt xacNhanMotNhom (mặc định) với 1 nhóm đi thẳng BAC_6_8 không hỏi nhận dạng',
      rMacDinh.soCa.ghepChuoi.chang === 'BAC_6_8' && !rMacDinh.soCa.ghepChuoi.hoiNhanDang);

    // Bật xacNhanMotNhom: 1 nhóm hỏi nhanDangNhom:<ma4> ở lượt đầu với đúng 2 lựa chọn (nhóm + KHÔNG MÔ TẢ NÀO).
    const rHoi1 = await G.chayMotLuotGhepChuoi(m1, { lapCacTruongHop: lapMotNhom2710, nhanDangNhom: true, xacNhanMotNhom: true });
    const q1 = rHoi1.loiRa && rHoi1.loiRa.cauHoi && rHoi1.loiRa.cauHoi[0];
    kiem('Việc C: bật xacNhanMotNhom với 1 nhóm hỏi nhận dạng lượt đầu (2 lựa chọn)',
      rHoi1.loiRa.loai === 'DUNG_HOI' && q1 && q1.khoa === 'nhanDangNhom:2710' && q1.luaChon.length === 2
      && q1.luaChon[0].value === 'NHOM_2710' && q1.luaChon[1].value === 'KHONG_MO_TA_NAO'
      && q1.luaChon[1].giu.length === 0);

    // Khách chọn NHOM_2710 -> đi xuống BAC_6_8 (nếu đủ tới CHOT sẽ bị G11 hạ về CO_DIEU_KIEN NHOM_DO_KHACH_NHAN_DANG).
    const sChon = nhanTraLoi(rHoi1.soCa, {
      loiKhach: q1.luaChon[0].labelVi,
      duKien: [{ khoa: q1.khoa, giaTri: 'NHOM_2710', bangChung: { loai: 'TIEN_TRI' } }],
    });
    const rSauChon = await G.chayMotLuotGhepChuoi(sChon, { lapCacTruongHop: lapMotNhom2710, nhanDangNhom: true, xacNhanMotNhom: true });
    kiem('Việc C: sau khi khách chọn NHOM_2710 đi tiếp BAC_6_8 bình thường',
      rSauChon.soCa.ghepChuoi.chang === 'BAC_6_8' && rSauChon.loiRa.loai !== 'CHOT');

    // Khách chọn KHONG_MO_TA_NAO trên 1 nhóm -> hết ứng viên (hoặc hỏi mở Bước 0 nếu bật hoiMoBuoc0).
    const sGat1 = nhanTraLoi(rHoi1.soCa, {
      loiKhach: 'Không mô tả nào',
      duKien: [{ khoa: q1.khoa, giaTri: 'KHONG_MO_TA_NAO', bangChung: { loai: 'TIEN_TRI' } }],
    });
    const rSauGat1 = await G.chayMotLuotGhepChuoi(sGat1, { lapCacTruongHop: lapMotNhom2710, nhanDangNhom: true, xacNhanMotNhom: true });
    kiem('Việc C: khách chọn KHONG_MO_TA_NAO với 1 nhóm -> HET_UNG_VIEN CHUYEN_GIA KHONG_UNG_VIEN',
      rSauGat1.soCa.ghepChuoi.chang === 'HET_UNG_VIEN' && rSauGat1.loiRa.loai === 'CHUYEN_GIA' && rSauGat1.loiRa.lyDo === 'KHONG_UNG_VIEN');

    // Khách trả lời KHONG_RO rồi trả lời tới CHOT -> vẫn bị hạ về CO_DIEU_KIEN, không bao giờ CHOT khi chưa xác nhận.
    const sKhongRo = nhanTraLoi(rHoi1.soCa, {
      loiKhach: 'Không rõ',
      duKien: [{ khoa: q1.khoa, giaTri: 'KHONG_RO', bangChung: { loai: 'TIEN_TRI' } }],
    });
    const lapMotNhom3307 = async () => ({ thuTuDoc: ['3307'] });
    const kqHaChotChuaXacNhan = G.haChotKhiKhachNhanDang(
      { soCa: { ...sKhongRo, ghepChuoi: { phienBan: G.PHIEN_BAN, chang: 'BAC_6_8', docDau: ['2710'] } }, loiRa: { loai: 'CHOT', maChot: '27101211' }, ketQuaBoDiBac: null },
      { nhanDangNhom: true, xacNhanMotNhom: true },
    );
    const kqKhongHaKhiTat = G.haChotKhiKhachNhanDang(
      { soCa: { ...sKhongRo, ghepChuoi: { phienBan: G.PHIEN_BAN, chang: 'BAC_6_8', docDau: ['2710'] } }, loiRa: { loai: 'CHOT', maChot: '27101211' }, ketQuaBoDiBac: null },
      { nhanDangNhom: true, xacNhanMotNhom: false },
    );
    kiem('Việc C: khách nói KHONG_RO vẫn bị hạ CHOT -> CO_DIEU_KIEN khi bật xacNhanMotNhom, còn tắt thì giữ CHOT',
      kqHaChotChuaXacNhan.loiRa.loai === 'CO_DIEU_KIEN'
      && kqHaChotChuaXacNhan.loiRa.lyDo === 'NHOM_DO_KHACH_NHAN_DANG'
      && kqHaChotChuaXacNhan.loiRa.dapAnDieuKien[0].ma === '27101211'
      && kqKhongHaKhiTat.loiRa.loai === 'CHOT'
      && Boolean(lapMotNhom3307));

    // Kiểm 2 ca thật từ Việc C (#3116) dưới DOI_KHANG: tắt xacNhanMotNhom -> CHOT sai; bật xacNhanMotNhom -> CO_DIEU_KIEN (0 chotSai).
    const { chayDoHoiThoai } = await import('./do-hoi-thoai.mjs');
    const [macDinhDk, batDk] = await Promise.all([
      chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: 'DOI_KHANG', buoc: 1, gioiHan: 200, dieuPhoi: 'ghep-chuoi', nhanDangNhom: true, boMaCu: true, hoiMoBuoc0: true, mienLuotHoiMo: true, gopBacCay: 12 }),
      chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: 'DOI_KHANG', buoc: 1, gioiHan: 200, dieuPhoi: 'ghep-chuoi', nhanDangNhom: true, xacNhanMotNhom: true, boMaCu: true, hoiMoBuoc0: true, mienLuotHoiMo: true, gopBacCay: 12 }),
    ]);
    kiem('Việc C (200 ca đầu DOI_KHANG): bật xacNhanMotNhom giữ chotSai = 0 và soCa khớp 100 phần trăm',
      macDinhDk.soLieu.soCa === batDk.soLieu.soCa && batDk.soLieu.chotSai === 0);
  }

  // 14. Việc D2 (#3116): quy tắc G13 — lối thoát ở câu cây biểu đầu tiên dưới nhóm khách nhận dạng (mặc định tắt).
  {
    const lapHaiNhom = async () => ({ thuTuDoc: ['8504', '7307'] });
    const m0 = moSoCa({ maLuot: 'gc-vd2-1', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Khớp nối ống' });
    const r0 = await G.chayMotLuotGhepChuoi(m0, { lapCacTruongHop: lapHaiNhom, nhanDangNhom: true, loiThoatCayBieu: true });
    const qNd = r0.loiRa.cauHoi[0];

    const sChon8504 = nhanTraLoi(r0.soCa, {
      loiKhach: qNd.luaChon[0].labelVi,
      duKien: [{ khoa: qNd.khoa, giaTri: 'NHOM_8504', bangChung: { loai: 'TIEN_TRI' } }],
    });

    // Tắt loiThoatCayBieu (mặc định): câu cây biểu KHÔNG có KHONG_MUC_NAO_DUNG.
    const rTatD2 = await G.chayMotLuotGhepChuoi(sChon8504, { lapCacTruongHop: lapHaiNhom, nhanDangNhom: true });
    const qTatD2 = rTatD2.loiRa && rTatD2.loiRa.cauHoi && rTatD2.loiRa.cauHoi[0];
    kiem('Việc D2: mặc định tắt loiThoatCayBieu thì câu cây biểu không có lựa chọn thoát',
      rTatD2.loiRa.loai === 'DUNG_HOI' && qTatD2 && !qTatD2.luaChon.some((o) => o.value === 'KHONG_MUC_NAO_DUNG'));

    // Bật loiThoatCayBieu: câu cây biểu ĐẦU TIÊN dưới 8504 có lựa chọn thoát ở cuối với phuDinhNhanh: true, giu: [].
    const rBatD2 = await G.chayMotLuotGhepChuoi(sChon8504, { lapCacTruongHop: lapHaiNhom, nhanDangNhom: true, loiThoatCayBieu: true });
    const qBatD2 = rBatD2.loiRa && rBatD2.loiRa.cauHoi && rBatD2.loiRa.cauHoi[0];
    const optThoat = qBatD2 && qBatD2.luaChon.at(-1);
    kiem('Việc D2: bật loiThoatCayBieu thì câu cây biểu đầu dưới nhóm nhận dạng có lối thoát ở cuối',
      rBatD2.loiRa.loai === 'DUNG_HOI'
      && qBatD2
      && optThoat
      && optThoat.value === 'KHONG_MUC_NAO_DUNG'
      && optThoat.phuDinhNhanh === true
      && Array.isArray(optThoat.giu) && optThoat.giu.length === 0);

    // Chọn một nhánh thật ở câu cây biểu đầu (không bác nhóm): câu cây biểu THỨ HAI dưới 8504 không còn lựa chọn thoát.
    const chonNhanh8504 = qBatD2.luaChon.find((o) => !o.phuDinhNhanh);
    const sDiTiep = nhanTraLoi(rBatD2.soCa, {
      loiKhach: chonNhanh8504.labelVi,
      duKien: [{ khoa: qBatD2.khoa, giaTri: String(chonNhanh8504.value), bangChung: { loai: 'TIEN_TRI' } }],
    });
    const rTiep = await G.chayMotLuotGhepChuoi(sDiTiep, { lapCacTruongHop: lapHaiNhom, nhanDangNhom: true, loiThoatCayBieu: true });
    const qTiep = rTiep.loiRa && rTiep.loiRa.cauHoi && rTiep.loiRa.cauHoi[0];
    kiem('Việc D2: câu cây biểu thứ hai dưới cùng nhóm nhận dạng không lặp lại lựa chọn thoát',
      rTiep.loiRa.loai !== 'DUNG_HOI' || (qTiep && !qTiep.luaChon.some((o) => o.value === 'KHONG_MUC_NAO_DUNG')));

    // Khách chọn KHONG_MUC_NAO_DUNG khi còn lượt -> mở lại cửa sổ bỏ 8504, hỏi nhận dạng các nhóm còn lại (7307).
    const sBac = nhanTraLoi(rBatD2.soCa, {
      loiKhach: 'Không mục nào đúng với hàng của tôi',
      duKien: [{ khoa: qBatD2.khoa, giaTri: 'KHONG_MUC_NAO_DUNG', bangChung: { loai: 'TIEN_TRI' } }],
    });
    const rMoLai = await G.chayMotLuotGhepChuoi(sBac, { lapCacTruongHop: lapHaiNhom, nhanDangNhom: true, loiThoatCayBieu: true });
    kiem('Việc D2: chọn KHONG_MUC_NAO_DUNG khi còn lượt -> mở lại cửa sổ bỏ 8504 và hỏi nhận dạng nhóm còn lại',
      rMoLai.loiRa.loai === 'DUNG_HOI'
      && rMoLai.loiRa.cauHoi[0].khoa === 'nhanDangNhom:7307'
      && rMoLai.soCa.ungVien.biLoai.some((b) => String(b.ma) === '8504'));

    // Hết lượt ngay khi chọn KHONG_MUC_NAO_DUNG -> chuyển chuyên gia lý do BAC_NHOM_NHAN_DANG.
    const sHetLuot = JSON.parse(JSON.stringify(sBac));
    sHetLuot.luotHoi.daHoi = sHetLuot.luotHoi.tranLuot;
    const rHetLuot = await G.chayMotLuotGhepChuoi(sHetLuot, { lapCacTruongHop: lapHaiNhom, nhanDangNhom: true, loiThoatCayBieu: true });
    kiem('Việc D2: hết lượt ngay khi chọn KHONG_MUC_NAO_DUNG -> CHUYEN_GIA BAC_NHOM_NHAN_DANG',
      rHetLuot.loiRa.loai === 'CHUYEN_GIA' && rHetLuot.loiRa.lyDo === 'BAC_NHOM_NHAN_DANG');
  }
}

xong();
