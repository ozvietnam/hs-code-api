import './test-isolate-data.mjs';
// Test G14 của bộ ghép chuỗi (lib/tri-thuc/ghep-chuoi.js, opts.xacNhanLechChuong, mặc định TẮT; #3057).
// Khách chọn ở câu nhận dạng G10 một nhóm KHÁC CHƯƠNG với nhóm đứng đầu cửa sổ: máy hỏi lại một câu nhận dạng chỉ gồm hai nhóm đó
// trước khi đi theo. Thứ tự đọc GIẢ (tiêm qua opts.lapCacTruongHop), không LLM, không mạng.
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-ghep-chuoi-g14');
const G = require('../lib/tri-thuc/ghep-chuoi.js');
const ND = require('../lib/tri-thuc/dau-doc-cau-hoi/nhan-dang-nhom.js');
const { moSoCa, nhanTraLoi } = require('../lib/tri-thuc/hoi-thoai.js');

// Cửa sổ 5 nhóm: 8484 (chương 84) đứng đầu; 4016 (chương 40) khác chương; 8487 cùng chương với nhóm đầu.
const PHOT = ['8484', '4016', '8487', '8482', '8422', '8479', '8451'];
const K1 = ND.khoaNhanDang(PHOT.slice(0, 5));
const K2 = ND.khoaNhanDang(['8484', '4016']);
const gia = (thuTuDoc) => async () => ({ thuTuDoc });
const mo = () => moSoCa({ maLuot: 't', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Phốt làm kín dầu NOK' });
const traLoi = (soCa, khoa, giaTri, chu) => nhanTraLoi(soCa, { loiKhach: chu, duKien: [{ khoa, giaTri, bangChung: { loai: 'TIEN_TRI' } }] });
const BAT = { nhanDangNhom: true, xacNhanLechChuong: true };
const TAT = { nhanDangNhom: true };
const luot = (soCa, them) => G.chayMotLuotGhepChuoi(soCa, { lapCacTruongHop: gia(PHOT), ...them });

const a1 = await luot(mo(), BAT);
kiem('lượt đầu như G10: hỏi câu nhận dạng của cả cửa sổ', a1.loiRa.loai === 'DUNG_HOI' && a1.loiRa.cauHoi.length === 1 && a1.loiRa.cauHoi[0].khoa === K1);
const chon4016 = traLoi(a1.soCa, K1, 'NHOM_4016', 'Mô tả thứ hai');

// Tắt: đi theo ngay như main.
const tat = await luot(chon4016, TAT);
kiem('tắt (mặc định): khách chọn nhóm khác chương thì máy đi theo ngay, không hỏi lại', tat.soCa.ghepChuoi.nhom4 === '4016' && tat.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG' && !tat.loiRa.cauHoi?.some((c) => c.lyDoHoi === G.LY_DO_XAC_NHAN_LECH_CHUONG));

// Bật: hỏi lại một câu hai lựa chọn.
const b1 = await luot(chon4016, BAT);
const q2 = b1.loiRa.cauHoi?.[0];
kiem('bật: khách chọn nhóm khác chương với nhóm đầu thì máy hỏi đúng một câu xác nhận, chưa sang bậc 6/8', b1.loiRa.loai === 'DUNG_HOI' && b1.loiRa.cauHoi.length === 1 && q2.khoa === K2 && q2.lyDoHoi === G.LY_DO_XAC_NHAN_LECH_CHUONG && b1.soCa.ghepChuoi.chang === 'BAC_4');
kiem('câu xác nhận: hai lựa chọn nhóm (nhóm đầu trước) là chữ nguyên văn biểu thuế, cộng lựa chọn không mô tả nào giữ các nhóm còn lại', q2.luaChon.length === 3 && q2.luaChon[0].value === 'NHOM_8484' && q2.luaChon[1].value === 'NHOM_4016' && q2.luaChon[0].labelVi === ND.chuNhom('8484') && q2.luaChon[2].value === ND.KHONG_MO_TA_NAO && ['8487', '8482', '8422', '8479', '8451'].every((m) => q2.luaChon[2].giu.includes(m)) && q2.canCuCau.length === 2);
kiem('câu xác nhận: là câu dữ kiện, không nhắc số nhóm', q2.loaiCau === 'DU_KIEN' && ![...q2.noiDung].some((ch) => ch >= '0' && ch <= '9'));

// Câu xác nhận không tính vào trần lượt hỏi (tối đa 2 lần một ca); câu nhận dạng thường vẫn tính.
{
  const truocLuot = b1.soCa.luotHoi.daHoi;
  const sau = traLoi(b1.soCa, K2, 'NHOM_4016', 'Mô tả thứ hai');
  kiem('câu xác nhận được đánh dấu miễn tính lượt; trả lời nó không tăng số lượt, ghi soMienXacNhan và gỡ dấu', b1.soCa.ghepChuoi.mienLuotXacNhan === K2 && sau.luotHoi.daHoi === truocLuot && sau.luotHoi.soMienXacNhan === 1 && !('mienLuotXacNhan' in sau.ghepChuoi));
  kiem('câu nhận dạng thường không được đánh dấu miễn và vẫn tính một lượt', !('mienLuotXacNhan' in a1.soCa.ghepChuoi) && chon4016.luotHoi.daHoi === a1.soCa.luotHoi.daHoi + 1);
  const daHet = { ...b1.soCa, luotHoi: { ...b1.soCa.luotHoi, soMienXacNhan: 2 } };
  kiem('đã miễn đủ 2 lần trong ca thì câu xác nhận tiếp theo tính lượt như thường', traLoi(daHet, K2, 'NHOM_4016', 'x').luotHoi.daHoi === truocLuot + 1);
}

// Khách giữ lựa chọn cũ.
const giu = await luot(traLoi(b1.soCa, K2, 'NHOM_4016', 'Mô tả thứ hai'), BAT);
kiem('khách giữ lựa chọn cũ: đi theo nhóm đó như G10, các nhóm khác của cửa sổ bị loại bằng chữ nhóm được chọn', giu.soCa.ghepChuoi.nhom4 === '4016' && giu.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG' && ['8484', '8487', '8482', '8422'].every((m) => giu.soCa.ungVien.biLoai.some((x) => x.ma === m && x.canCuCau.some((c) => c.idCau === 'bieu:4016'))));

// Khách đổi sang nhóm đầu.
const doi = await luot(traLoi(b1.soCa, K2, 'NHOM_8484', 'Mô tả thứ nhất'), BAT);
kiem('khách đổi sang nhóm đầu: đi theo nhóm đầu, căn cứ và dữ kiện là câu xác nhận', doi.soCa.ghepChuoi.nhom4 === '8484' && doi.soCa.ghepChuoi.coLapBang === 'KHACH_NHAN_DANG' && ['4016', '8487', '8482', '8422'].every((m) => doi.soCa.ungVien.biLoai.some((x) => x.ma === m && x.duKien.join() === K2 && x.canCuCau.some((c) => c.idCau === 'bieu:8484'))));

// Khách nói không mô tả nào.
const khong = await luot(traLoi(b1.soCa, K2, ND.KHONG_MO_TA_NAO, 'Không mô tả nào ở trên đúng'), BAT);
const qCon = khong.loiRa.cauHoi?.[0];
kiem('khách nói không mô tả nào: cả hai nhóm bị loại bằng câu xác nhận, máy hỏi nhận dạng trên phần còn lại của cửa sổ', ['8484', '4016'].every((m) => khong.soCa.ungVien.biLoai.some((x) => x.ma === m && x.duKien.join() === K2)) && qCon && ND.laKhoaNhanDang(qCon.khoa) && !qCon.khoa.includes('8484') && !qCon.khoa.includes('4016') && qCon.khoa.includes('8487'));

// Khách không rõ ở câu xác nhận: giữ lựa chọn cũ, không hỏi lại.
{
  const daHoi = b1.soCa;
  const khongRo = nhanTraLoi(daHoi, { loiKhach: 'không rõ', duKien: [{ khoa: K2, giaTri: 'KHONG_RO', bangChung: { loai: 'TIEN_TRI' } }] });
  const r = await luot(khongRo, BAT);
  kiem('khách không rõ ở câu xác nhận: giữ lựa chọn cũ, không hỏi lại câu xác nhận', r.soCa.ghepChuoi.nhom4 === '4016' && !r.loiRa.cauHoi?.some((c) => c.khoa === K2));
}

// Cùng chương với nhóm đầu: không hỏi lại.
const cungChuong = await luot(traLoi(a1.soCa, K1, 'NHOM_8487', 'Mô tả thứ ba'), BAT);
kiem('khách chọn nhóm cùng chương với nhóm đầu: đi theo ngay, không hỏi lại', cungChuong.soCa.ghepChuoi.nhom4 === '8487' && !cungChuong.loiRa.cauHoi?.some((c) => c.lyDoHoi === G.LY_DO_XAC_NHAN_LECH_CHUONG));

// Khách chọn đúng nhóm đầu: không hỏi lại.
const dau = await luot(traLoi(a1.soCa, K1, 'NHOM_8484', 'Mô tả thứ nhất'), BAT);
kiem('khách chọn đúng nhóm đầu: đi theo ngay, không hỏi lại', dau.soCa.ghepChuoi.nhom4 === '8484' && !dau.loiRa.cauHoi?.some((c) => c.lyDoHoi === G.LY_DO_XAC_NHAN_LECH_CHUONG));

// Không sửa đầu vào, chạy lại cùng kết quả.
{
  const truoc = JSON.stringify(chon4016);
  const lai = await luot(chon4016, BAT);
  kiem('không sửa sổ ca đầu vào, chạy lại cho cùng kết quả', JSON.stringify(chon4016) === truoc && JSON.stringify(lai) === JSON.stringify(b1));
}

xong();
