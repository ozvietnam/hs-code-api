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
  kiem('khách trả lời "Không": 84.67 bị loại bằng chính câu đó; các câu cùng chữ không còn được hỏi', rKhong.soCa.ungVien.biLoai.some((b) => String(b.ma) === '8467' && b.duKien.join() === A) && !CUNG_CHU.some((k) => (rKhong.loiRa.cauHoi || []).map((c) => c.khoa).includes(k)));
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

xong();
