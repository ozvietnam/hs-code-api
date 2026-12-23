#!/usr/bin/env node
// Kiểm bộ hai phiếu đọc thông báo (dựng đầu vào, tự chấm, so hai phiếu), phiếu xác nhận nét cho người soát,
// chốt chặn tên máy trong lời xác nhận, và công cụ chạy lại trên tờ khai. Tất định, 0 LLM, không mạng.
// Tệp này không dùng ký tự phần trăm ASCII.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { boKiem, doc, docJson, GOC } from './lib-luat.mjs';
import { taoVao, dieuKienTrenDuong, docTraLoi, taoLoiNhac, CA_BAY, NHOM_THU, KET_LUAN } from './ban-chat/doc-thong-bao-gpu.mjs';
import { chamPhieu, trichNamTrongChu, chuanSoNguyenVan } from './ban-chat/tu-cham-phieu-doc-thong-bao.mjs';
import { soMotDieuKien, soMotThongBao, soHaiPhieu, veBaoCao, KET_LUAN_TB } from './ban-chat/so-hai-phieu-thong-bao.mjs';
import { soanPhieu, vePhieu, NHOM_THU as NHOM_PHIEU } from './ban-chat/phieu-xac-nhan-net.mjs';
import { docToKhai, chayLai } from './ban-chat/chay-lai-to-khai.mjs';
import { dungTheChoNhom } from './ban-chat/kho-the.mjs';

const require = createRequire(import.meta.url);
const { dungThe } = require('../lib/ban-chat/the-ban-chat.js');
const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq.js');
const { kiem, xong } = boKiem('test-ban-chat-hai-phieu-va-phieu-net');
const giong = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PT = String.fromCharCode(37);

// ---------- 1. Dựng đầu vào ----------
const { dong, boQua } = taoVao();
const that = dong.filter((d) => d.soTb);
kiem('đầu vào: có thông báo của đủ 5 nhóm thử', NHOM_THU.every((n) => that.some((d) => d.nhom === n)), `${that.length}`);
kiem('đầu vào: không có thông báo nửa thử nào lọt vào', that.every((d) => nuaCuaSo(d.soTb) !== 'THU') && boQua.nuaThu > 0);
kiem('đầu vào: mọi thông báo có mã 8 số, có chữ và có ít nhất một điều kiện trên đường', that.every((d) => /^\d{8}$/.test(d.ma) && d.chu.length > 20 && d.dieuKien.length > 0));
kiem('đầu vào: id không trùng', new Set(dong.map((d) => d.id)).size === dong.length);
kiem('đầu vào: kèm đủ ca bẫy và ca bẫy không mang số thông báo', CA_BAY.every((b) => dong.some((d) => d.id === b.id && d.soTb === null)));
kiem('đầu vào: dựng hai lần ra cùng kết quả', giong(dong, taoVao().dong));
kiem('đầu vào: mã điều kiện trong một thông báo không trùng nhau', that.every((d) => new Set(d.dieuKien.map((x) => x.dk)).size === d.dieuKien.length));
const soTay3926 = docJson('data/so-tay/3926.json');
const dk3926 = dieuKienTrenDuong(soTay3926, '39262010');
kiem('điều kiện trên đường: 39262010 có điều kiện bậc 8 số chép đúng câu của sổ tay', dk3926.some((x) => x.bac === 8 && x.ma === '39262010' && x.cau.includes('Găng tay')));
kiem('điều kiện trên đường: không lấy dòng 8 số của mã khác', dk3926.filter((x) => x.bac === 8).every((x) => x.ma === '39262010'));
kiem('điều kiện trên đường: mã không có trong sổ tay thì chỉ còn điều kiện bậc trên', dieuKienTrenDuong(soTay3926, '39269999').every((x) => x.bac !== 8));

// ---------- 2. Lời nhắc và đọc câu trả lời ----------
const mau = that[0];
const loiNhac = taoLoiNhac(mau);
kiem('lời nhắc: cấm đề xuất mã, đòi chép nguyên văn, có đủ ba nhãn', loiNhac[0].content.includes('Không đề xuất mã số') && loiNhac[0].content.includes('NGUYÊN VĂN') && KET_LUAN.every((k) => loiNhac[0].content.includes(k)));
kiem('lời nhắc: không gửi mã kết luận như một trường riêng, chỉ gửi chữ thông báo và điều kiện', !loiNhac[1].content.includes('"ma"') && loiNhac[1].content.includes(mau.chu.slice(0, 40)));
const dkMau = mau.dieuKien.map((x) => x.dk);
const traLoi = docTraLoi(`Đây là kết quả: {"danhGia":[{"dk":"${dkMau[0]}","ketLuan":"THOA","trich":"abc  def"},{"dk":"khong-co","ketLuan":"THOA","trich":"x"}]} hết`, mau);
kiem('đọc trả lời: rút được JSON lẫn trong chữ, bỏ điều kiện lạ', traLoi && traLoi[0].ketLuan === 'THOA' && traLoi[0].trich === 'abc def' && traLoi.every((x) => dkMau.includes(x.dk)));
kiem('đọc trả lời: điều kiện mô hình bỏ sót được ghi BO_SOT, không tự coi là KHONG_NEU', dkMau.length < 2 || traLoi.slice(1).every((x) => x.ketLuan === 'BO_SOT'));
kiem('đọc trả lời: nhãn lạ thành KHONG_HOP_LE', docTraLoi(`{"danhGia":[{"dk":"${dkMau[0]}","ketLuan":"CO_THE","trich":""}]}`, mau)[0].ketLuan === 'KHONG_HOP_LE');
kiem('đọc trả lời: không phải JSON thì trả null', docTraLoi('xin lỗi tôi không đọc được', mau) === null && docTraLoi('{"khac":1}', mau) === null);

// ---------- 3. Tự chấm ----------
const CHU = 'Mặt hàng: Găng tay bằng nhựa PVC, dùng một lần. Thành phần: 100 phần trăm PVC.';
kiem('trích nguyên văn: khớp khi khác hoa thường, khoảng trắng và dấu câu hai đầu', trichNamTrongChu('  "găng tay  bằng nhựa PVC,"', CHU));
kiem('trích nguyên văn: câu diễn lại ý thì không được nhận', !trichNamTrongChu('găng tay làm từ nhựa PVC', CHU));
kiem('trích nguyên văn: câu trích quá ngắn hoặc rỗng không được tính là chứng', !trichNamTrongChu('PVC', CHU) && !trichNamTrongChu('', CHU));
kiem('chuẩn hoá: gộp khoảng trắng và hạ chữ thường', chuanSoNguyenVan(' A  B\nC ') === 'a b c');
const vaoBay = CA_BAY.map((b) => ({ id: b.id, soTb: null, chu: b.chu, dieuKien: b.dieuKien }));
const traDung = CA_BAY.map((b) => ({ id: b.id, danhGia: b.dieuKien.map((x) => ({ dk: x.dk, ketLuan: b.dapAn[x.dk][0], trich: b.dapAn[x.dk][0] === 'KHONG_NEU' ? '' : b.chu.slice(10, 40) })) }));
const chamDung = chamPhieu(vaoBay, traDung);
kiem('tự chấm: phiếu trả đúng mọi ca bẫy với câu trích nguyên văn thì đạt', chamDung.loi.length === 0 && chamDung.bay.every((b) => b.dung), JSON.stringify(chamDung.loi));
const traSai = JSON.parse(JSON.stringify(traDung)); traSai[0].danhGia[0].ketLuan = 'TRAI';
kiem('tự chấm: sai một ca bẫy thì trượt', chamPhieu(vaoBay, traSai).loi.some((l) => l.startsWith('ca bẫy')));
kiem('tự chấm: thiếu quá một phần mười số dòng thì trượt', chamPhieu(vaoBay, traDung.slice(0, 2)).loi.some((l) => l.startsWith('thiếu')));
const traBia = JSON.parse(JSON.stringify(traDung)); for (const t of traBia) for (const g of t.danhGia) if (g.trich) g.trich = 'câu này không có trong thông báo';
kiem('tự chấm: câu trích bịa thì trượt', chamPhieu(vaoBay, traBia).loi.some((l) => l.startsWith('câu trích')));
kiem('tự chấm: dòng báo lỗi không được tính là đã đọc', chamPhieu(vaoBay, [{ id: 'bay:1', loi: 'HTTP 500' }]).soDoc === 0);

// ---------- 4. So hai phiếu ----------
const DK = { dk: 'x#8.0', bac: 8, cau: 'tên loại hàng: Găng tay', loaiKhac: false };
const p = (ketLuan, trich = '') => ({ dk: DK.dk, ketLuan, trich });
kiem('so: hai phiếu cùng THOA với câu trích nguyên văn thì nhận THOA', soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), p('THOA', 'găng tay bằng nhựa')).chot === 'THOA');
kiem('so: hai phiếu khác nhãn thì lệch phiếu, không chọn bên nào', soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), p('KHONG_NEU')).lyDo === 'HAI_PHIEU_KHAC_NHAN');
kiem('so: cùng nhãn nhưng một câu trích không nguyên văn thì lệch phiếu', soMotDieuKien(DK, CHU, p('TRAI', 'Găng tay bằng nhựa PVC'), p('TRAI', 'không phải găng tay')).lyDo === 'TRICH_KHONG_NGUYEN_VAN');
kiem('so: cả hai KHONG_NEU thì nhận KHONG_NEU', soMotDieuKien(DK, CHU, p('KHONG_NEU'), p('KHONG_NEU')).chot === 'KHONG_NEU');
kiem('so: thiếu một phiếu hoặc nhãn bỏ sót thì lệch phiếu', soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), undefined).chot === 'LECH_PHIEU' && soMotDieuKien(DK, CHU, p('BO_SOT'), p('BO_SOT')).lyDo === 'NHAN_KHONG_HOP_LE');
const D2 = { id: 'a|1', soTb: '1/TB-TCHQ', ngay: '2024-01-01', nhom: '3926', ma: '39262010', chu: CHU, dieuKien: [DK, { dk: 'x#4.0', bac: 4, cau: 'bằng plastic', loaiKhac: false }] };
const ph = (a, b) => ({ id: D2.id, danhGia: [{ dk: 'x#8.0', ketLuan: a[0], trich: a[1] || '' }, { dk: 'x#4.0', ketLuan: b[0], trich: b[1] || '' }] });
const T = 'Găng tay bằng nhựa PVC';
kiem('so thông báo: có điều kiện TRAI được nhận thì LECH_SO_TAY dù điều kiện khác còn lệch phiếu', soMotThongBao(D2, ph(['TRAI', T], ['THOA', T]), ph(['TRAI', T], ['KHONG_NEU'])).ketLuan === 'LECH_SO_TAY');
kiem('so thông báo: mọi điều kiện THOA thì KHOP_DU', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), ph(['THOA', T], ['THOA', T])).ketLuan === 'KHOP_DU');
kiem('so thông báo: có THOA, còn lại không nêu thì KHOP_MOT_PHAN', soMotThongBao(D2, ph(['THOA', T], ['KHONG_NEU']), ph(['THOA', T], ['KHONG_NEU'])).ketLuan === 'KHOP_MOT_PHAN');
kiem('so thông báo: còn lệch phiếu và không có TRAI thì CHUA_KET_LUAN, không tính là khớp', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), ph(['THOA', T], ['KHONG_NEU'])).ketLuan === 'CHUA_KET_LUAN');
kiem('so thông báo: thiếu hẳn một phiếu thì THIEU_PHIEU', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), { id: D2.id, loi: 'HTTP 500' }).ketLuan === 'THIEU_PHIEU');
const kq = soHaiPhieu([D2, { id: 'bay:1', soTb: null, chu: '', dieuKien: [] }], [{ ...ph(['TRAI', T], ['THOA', T]), moHinh: 'a' }], [{ ...ph(['TRAI', T], ['THOA', T]), moHinh: 'b' }]);
kiem('so: ca bẫy không được đếm vào số thông báo', kq.soThongBao === 1 && kq.tong.LECH_SO_TAY === 1 && KET_LUAN_TB.every((k) => typeof kq.tong[k] === 'number'));
const baoCao = veBaoCao(kq);
kiem('báo cáo: nêu số thông báo lệch, chép hai câu trích và không dùng ký tự phần trăm', baoCao.includes('1/TB-TCHQ') && baoCao.includes(`Phiếu 1 trích: "${T}"`) && !baoCao.includes(PT));

// ---------- 5. Phiếu xác nhận nét ----------
kiem('phiếu nét: mặc định là 5 nhóm thử', giong(NHOM_PHIEU, NHOM_THU));
for (const nhom of NHOM_PHIEU) {
  const phieu = soanPhieu(nhom); const the = dungTheChoNhom(nhom);
  kiem(`phiếu nét ${nhom}: chỉ nêu đúng những nét thẻ ghi máy chưa thấy`, giong(phieu.net.map((n) => n.id), the.netChuaThay));
  const chu = vePhieu(phieu);
  const tep = path.join(GOC, 'docs/giao-viec/so-tay/xac-nhan-net', `${nhom}.md`);
  kiem(`phiếu nét ${nhom}: bản trong kho trùng bản máy soạn lại`, fs.existsSync(tep) && fs.readFileSync(tep, 'utf8') === chu);
  kiem(`phiếu nét ${nhom}: nói rõ máy không ký thay, có ba lựa chọn cho mỗi nét, chép tên nhóm nguyên văn`, chu.includes('Máy không ký thay') && chu.split('- [ ]').length - 1 === phieu.net.length * 3 && chu.includes(the.tenNhom.nguyenVan));
  const mauJson = JSON.parse(chu.split('```json')[1].split('```')[0]);
  kiem(`phiếu nét ${nhom}: mẫu ghi là JSON hợp lệ, để trống tên và ngày cho người soát điền`, giong(Object.keys(mauJson[nhom]), the.netChuaThay) && Object.values(mauJson[nhom]).every((x) => x.nguoiSoat.startsWith('<') && x.ngay.startsWith('<')));
}
kiem('phiếu nét: nhóm chưa có sổ tay thì trả null', soanPhieu('0000') === null);
const xacNhan = docJson('data/ban-chat/ghi-de-tay.json').xacNhanKhongDung;
kiem('phiếu nét: kho chưa có lời xác nhận nào do máy ghi sẵn cho 5 nhóm thử', NHOM_PHIEU.every((n) => !xacNhan[n]));

// ---------- 6. Chốt chặn tên máy trong lời xác nhận ----------
const dungVoi = (nguoiSoat) => dungThe('3926', soTay3926, { tenNhom: { idNut: 'bieu:3926', nguyenVan: 'Các sản phẩm khác bằng plastic' }, xacNhanKhongDung: { cheBien: { nguoiSoat, ngay: '2026-12-24' } } }).net.cheBien.trangThai;
kiem('lời xác nhận: tên người thật được nhận', dungVoi('Nguyễn Văn A') === 'KHONG_DUNG');
for (const ten of ['Claude', 'claude-fable', 'GPT-5', 'gemma4:31b', 'qwen4', 'AI', 'Máy soát tự động', 'bot QT', 'mô hình lớn']) {
  kiem(`lời xác nhận: tên "${ten}" không được nhận, nét giữ CHUA_THAY`, dungVoi(ten) === 'CHUA_THAY');
}
kiem('lời xác nhận: tên người có chữ "ai" nằm trong từ khác vẫn được nhận', dungVoi('Trần Thị Mai') === 'KHONG_DUNG' && dungVoi('Lê Hải') === 'KHONG_DUNG');

// ---------- 7. Chạy lại trên tờ khai (mẫu nhỏ) ----------
const toKhai = docToKhai();
kiem('chạy lại: đọc được kho tờ khai, mọi dòng có mã 8 số và mô tả', toKhai.length > 5000 && toKhai.every((x) => /^\d{8}$/.test(x.ma) && x.moTa.length >= 8), `${toKhai.length}`);
const truoc = { a: process.env.HS_THE_BAN_CHAT, b: process.env.HS_LOC_TB_THAY_THE };
const lai = chayLai(toKhai.slice(0, 25));
kiem('chạy lại: trả đủ ba cấu hình và danh sách', lai.soToKhai === 25 && lai.tat && lai.locThayThe && lai.batDayDu && Array.isArray(lai.batSoat) && Array.isArray(lai.canhBao));
kiem('chạy lại: bật công tắc thì mọi tờ khai có trường nét thứ năm, tắt thì không đổi cổng bước 0', lai.batDayDu.coNetThuNam === 25 && lai.locThayThe.soCaDoiB0 === 0);
kiem('chạy lại: trả công tắc về như trước khi chạy', process.env.HS_THE_BAN_CHAT === truoc.a && process.env.HS_LOC_TB_THAY_THE === truoc.b);
kiem('chạy lại: mã nguồn nói rõ đây không phải chạy bóng trên lưu lượng thật', doc('scripts/ban-chat/chay-lai-to-khai.mjs').includes('KHÔNG phải chạy bóng'));

// ---------- 8. Các tệp mới không dùng ký tự phần trăm ----------
for (const tep of ['scripts/ban-chat/doc-thong-bao-gpu.mjs', 'scripts/ban-chat/tu-cham-phieu-doc-thong-bao.mjs', 'scripts/ban-chat/so-hai-phieu-thong-bao.mjs', 'scripts/ban-chat/phieu-xac-nhan-net.mjs', 'scripts/ban-chat/chay-lai-to-khai.mjs', 'scripts/test-ban-chat-hai-phieu-va-phieu-net.mjs']) {
  kiem(`${tep}: không có ký tự phần trăm`, !doc(tep).includes(PT));
}

xong();
