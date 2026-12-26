#!/usr/bin/env node
// Kiểm bộ hai phiếu đọc thông báo (dựng đầu vào, tự chấm, so hai phiếu), phiếu xác nhận nét cho người soát,
// chốt chặn tên máy trong lời xác nhận, công cụ chạy lại trên tờ khai, và ca thử cổng 10 DÒ dựng từ thông báo.
// Tất định, 0 LLM, không mạng.
// Tệp này không dùng ký tự phần trăm ASCII.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { boKiem, doc, docJson, GOC } from './lib-luat.mjs';
import { taoVao, dieuKienTrenDuong, ngoaiLeBoPhan, docTraLoi, doiTraLoi, taoLoiNhac, CA_BAY, NHOM_THU, TRA_LOI, thongBaoNuaDucConHieuLuc, TRAN_MENH_DE_MOT_LAN } from './ban-chat/doc-thong-bao-gpu.mjs';
import * as caThu from './ban-chat/ca-thu-cong-10-tu-thong-bao.mjs';
import { chamPhieu, trichNamTrongChu, chuanSoNguyenVan } from './ban-chat/tu-cham-phieu-doc-thong-bao.mjs';
import { soMotDieuKien, soMotThongBao, soHaiPhieu, veBaoCao, KET_LUAN_TB, soTuLuot, nenVao, moVao } from './ban-chat/so-hai-phieu-thong-bao.mjs';
import { soanPhieu, vePhieu, NHOM_THU as NHOM_PHIEU } from './ban-chat/phieu-xac-nhan-net.mjs';
import { docToKhai, chayLai } from './ban-chat/chay-lai-to-khai.mjs';
import { dungTheChoNhom } from './ban-chat/kho-the.mjs';

const require = createRequire(import.meta.url);
const { dungThe, veTheNguoiDoc } = require('../lib/ban-chat/the-ban-chat.js');
const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq.js');
const { soTayBlock } = require('../lib/so-tay-gates.js');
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
kiem('điều kiện trên đường: 39262010 có điều kiện bậc 8 số chép đúng câu của sổ tay', dk3926.some((x) => x.bac === 8 && x.ma === '39262010' && x.menhDe.includes('Găng tay') && x.yeuCau === true));
kiem('điều kiện trên đường: không lấy dòng 8 số của mã khác', dk3926.filter((x) => x.bac === 8).every((x) => x.ma === '39262010'));
kiem('điều kiện trên đường: mã không có trong sổ tay thì chỉ còn điều kiện bậc trên', dieuKienTrenDuong(soTay3926, '39269999').every((x) => x.bac !== 8));

const dk3824 = dieuKienTrenDuong(docJson('data/so-tay/3824.json'), '38249970');
const phuDinh = dk3824.find((x) => x.menhDe.includes('la nguyen to hoac hop chat'));
kiem('điều kiện trên đường: điều kiện phủ định của 38.24 thành mệnh đề khẳng định kèm yêu cầu SAI', Boolean(phuDinh) && phuDinh.yeuCau === false && phuDinh.menhDe.startsWith('Hàng thuộc trường hợp:'));
kiem('điều kiện trên đường: dòng "Loại khác" được nói rõ trong mệnh đề', dieuKienTrenDuong(docJson('data/so-tay/3004.json'), '30043290').some((x) => x.loaiKhac && x.menhDe.includes('Loại khác') && x.yeuCau === true));
kiem('đổi trả lời: mệnh đề đúng mà sổ tay đòi đúng thì THOA, đòi sai thì TRAI', doiTraLoi('DUNG', true) === 'THOA' && doiTraLoi('DUNG', false) === 'TRAI');
kiem('đổi trả lời: mệnh đề sai mà sổ tay đòi sai thì THOA, đòi đúng thì TRAI', doiTraLoi('SAI', false) === 'THOA' && doiTraLoi('SAI', true) === 'TRAI');
kiem('đổi trả lời: không nêu giữ nguyên, nhãn lạ không được đoán', doiTraLoi('KHONG_NEU', false) === 'KHONG_NEU' && doiTraLoi('THOA', true) === 'KHONG_HOP_LE');
kiem('ca bẫy: có ca cho điều kiện phủ định với đáp án THOA', CA_BAY.some((b) => b.dieuKien.some((x) => x.yeuCau === false && giong(b.dapAn[x.dk], ['THOA']))));

// ---------- 2. Lời nhắc và đọc câu trả lời ----------
const mau = that[0];
const loiNhac = taoLoiNhac(mau);
kiem('lời nhắc: cấm đề xuất mã, đòi chép nguyên văn, có đủ ba nhãn', loiNhac[0].content.includes('Không đề xuất mã số') && loiNhac[0].content.includes('NGUYÊN VĂN') && TRA_LOI.every((k) => loiNhac[0].content.includes(k)));
kiem('lời nhắc: không gửi cho mô hình biết sổ tay đòi mệnh đề đúng hay sai', !loiNhac[1].content.includes('yeuCau') && !taoLoiNhac(that.find((d) => d.dieuKien.some((x) => x.yeuCau === false))).map((m) => m.content).join(' ').includes('yeuCau'));
kiem('lời nhắc: không gửi mã kết luận như một trường riêng, chỉ gửi chữ thông báo và điều kiện', !loiNhac[1].content.includes('"ma"') && loiNhac[1].content.includes(mau.chu.slice(0, 40)));
const dkMau = mau.dieuKien.map((x) => x.dk);
const traLoi = docTraLoi(`Đây là kết quả: {"danhGia":[{"dk":"${dkMau[0]}","traLoi":"DUNG","trich":"abc  def"},{"dk":"khong-co","traLoi":"DUNG","trich":"x"}]} hết`, mau);
kiem('đọc trả lời: rút được JSON lẫn trong chữ, bỏ điều kiện lạ, đổi sang kết luận theo yêu cầu của sổ tay', traLoi && traLoi[0].traLoi === 'DUNG' && traLoi[0].ketLuan === doiTraLoi('DUNG', mau.dieuKien[0].yeuCau) && traLoi[0].trich === 'abc def' && traLoi.every((x) => dkMau.includes(x.dk)));
kiem('đọc trả lời: điều kiện mô hình bỏ sót được ghi BO_SOT, không tự coi là KHONG_NEU', dkMau.length < 2 || traLoi.slice(1).every((x) => x.ketLuan === 'BO_SOT'));
kiem('đọc trả lời: nhãn lạ thành KHONG_HOP_LE', docTraLoi(`{"danhGia":[{"dk":"${dkMau[0]}","traLoi":"CO_THE","trich":""}]}`, mau)[0].ketLuan === 'KHONG_HOP_LE' && docTraLoi(`{"danhGia":[{"dk":"${dkMau[0]}","ketLuan":"THOA","trich":""}]}`, mau)[0].ketLuan === 'KHONG_HOP_LE');
kiem('đọc trả lời: không phải JSON thì trả null', docTraLoi('xin lỗi tôi không đọc được', mau) === null && docTraLoi('{"khac":1}', mau) === null);

// ---------- 3. Tự chấm ----------
const CHU = 'Mặt hàng: Găng tay bằng nhựa PVC, dùng một lần. Thành phần: 100 phần trăm PVC.';
kiem('trích nguyên văn: khớp khi khác hoa thường, khoảng trắng và dấu câu hai đầu', trichNamTrongChu('  "găng tay  bằng nhựa PVC,"', CHU));
kiem('trích nguyên văn: câu diễn lại ý thì không được nhận', !trichNamTrongChu('găng tay làm từ nhựa PVC', CHU));
kiem('trích nguyên văn: câu trích quá ngắn hoặc rỗng không được tính là chứng', !trichNamTrongChu('PVC', CHU) && !trichNamTrongChu('', CHU));
kiem('trích nguyên văn: khác kiểu ngoặc và dấu gạch vẫn là nguyên văn, vì chữ và số giữ nguyên', trichNamTrongChu('mã số 3004.32.90 "- - - Loại khác"', 'thuộc mã số 3004.32.90 “- - - Loại khác” tại Danh mục'));
kiem('trích nguyên văn: cắt giữa chừng một từ thì không được nhận', !trichNamTrongChu('ăng tay bằng nhự', CHU));
kiem('trích nguyên văn: đổi một con số thì không được nhận', !trichNamTrongChu('mã số 3004.32.10 Loại khác', 'thuộc mã số 3004.32.90 “- - - Loại khác”'));
kiem('chuẩn hoá: gộp khoảng trắng và hạ chữ thường', chuanSoNguyenVan(' A  B\nC ') === 'a b c');
const vaoBay = CA_BAY.map((b) => ({ id: b.id, soTb: null, chu: b.chu, dieuKien: b.dieuKien }));
const traDung = CA_BAY.map((b) => ({ id: b.id, danhGia: b.dieuKien.map((x) => ({ dk: x.dk, ketLuan: b.dapAn[x.dk][0], trich: b.dapAn[x.dk][0] === 'KHONG_NEU' ? '' : b.chu.split(' ').slice(2, 6).join(' ') })) }));
const chamDung = chamPhieu(vaoBay, traDung);
kiem('tự chấm: phiếu trả đúng mọi ca bẫy với câu trích nguyên văn thì đạt', chamDung.loi.length === 0 && chamDung.bay.every((b) => b.dung), JSON.stringify(chamDung.loi));
const traSai = JSON.parse(JSON.stringify(traDung)); traSai[0].danhGia[0].ketLuan = 'TRAI';
kiem('tự chấm: sai một ca bẫy thì trượt', chamPhieu(vaoBay, traSai).loi.some((l) => l.startsWith('ca bẫy')));
kiem('tự chấm: thiếu quá một phần mười số dòng thì trượt', chamPhieu(vaoBay, traDung.slice(0, 2)).loi.some((l) => l.startsWith('thiếu')));
const traBia = JSON.parse(JSON.stringify(traDung)); for (const t of traBia) for (const g of t.danhGia) if (g.trich) g.trich = 'câu này không có trong thông báo';
kiem('tự chấm: câu trích bịa thì trượt', chamPhieu(vaoBay, traBia).loi.some((l) => l.startsWith('câu trích')));
kiem('tự chấm: dòng báo lỗi không được tính là đã đọc', chamPhieu(vaoBay, [{ id: 'bay:1', loi: 'HTTP 500' }]).soDoc === 0);

// ---------- 4. So hai phiếu ----------
const DK = { dk: 'x#8.0', bac: 8, menhDe: 'Hàng thoả điều kiện: tên loại hàng: Găng tay', yeuCau: true, loaiKhac: false };
const p = (ketLuan, trich = '') => ({ dk: DK.dk, ketLuan, trich });
kiem('so: hai phiếu cùng THOA với câu trích nguyên văn thì nhận THOA', soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), p('THOA', 'găng tay bằng nhựa')).chot === 'THOA');
kiem('so: hai phiếu khác nhãn thì lệch phiếu, không chọn bên nào', soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), p('KHONG_NEU')).lyDo === 'HAI_PHIEU_KHAC_NHAN');
kiem('so: cùng nhãn nhưng một câu trích không nguyên văn thì lệch phiếu', soMotDieuKien(DK, CHU, p('TRAI', 'Găng tay bằng nhựa PVC'), p('TRAI', 'không phải găng tay')).lyDo === 'TRICH_KHONG_NGUYEN_VAN');
kiem('so: cả hai KHONG_NEU thì nhận KHONG_NEU', soMotDieuKien(DK, CHU, p('KHONG_NEU'), p('KHONG_NEU')).chot === 'KHONG_NEU');
kiem('so: thiếu một phiếu hoặc nhãn bỏ sót thì lệch phiếu', soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), undefined).chot === 'LECH_PHIEU' && soMotDieuKien(DK, CHU, p('BO_SOT'), p('BO_SOT')).lyDo === 'NHAN_KHONG_HOP_LE');
const CHU_KL = 'Mặt hàng găng tay. Thuộc nhóm 39.26, mã số 3926.20.10 “- - Găng tay” tại Danh mục.';
const chungKl = soMotDieuKien(DK, CHU_KL, p('THOA', 'mã số 3926.20.10 "- - Găng tay"'), p('THOA', 'mã số 3926.20.10'));
kiem('so: chứng chỉ là câu kết luận của thông báo thì vẫn nhận nhưng bị đánh dấu là chứng yếu', chungKl.chot === 'THOA' && chungKl.chungLaCauKetLuan === true && soMotDieuKien(DK, CHU, p('THOA', 'Găng tay bằng nhựa PVC'), p('THOA', 'găng tay bằng nhựa')).chungLaCauKetLuan === false);
const D2 = { id: 'a|1', soTb: '1/TB-TCHQ', ngay: '2024-01-01', nhom: '3926', ma: '39262010', chu: CHU, dieuKien: [DK, { dk: 'x#4.0', bac: 4, menhDe: 'Hàng thuộc trường hợp: bang plastic', yeuCau: true, loaiKhac: false }] };
const ph = (a, b) => ({ id: D2.id, danhGia: [{ dk: 'x#8.0', ketLuan: a[0], trich: a[1] || '' }, { dk: 'x#4.0', ketLuan: b[0], trich: b[1] || '' }] });
const T = 'Găng tay bằng nhựa PVC';
kiem('so thông báo: có điều kiện TRAI được nhận thì LECH_SO_TAY dù điều kiện khác còn lệch phiếu', soMotThongBao(D2, ph(['TRAI', T], ['THOA', T]), ph(['TRAI', T], ['KHONG_NEU'])).ketLuan === 'LECH_SO_TAY');
kiem('so thông báo: mọi điều kiện THOA thì KHOP_DU', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), ph(['THOA', T], ['THOA', T])).ketLuan === 'KHOP_DU');
kiem('so thông báo: có THOA, còn lại không nêu thì KHOP_MOT_PHAN', soMotThongBao(D2, ph(['THOA', T], ['KHONG_NEU']), ph(['THOA', T], ['KHONG_NEU'])).ketLuan === 'KHOP_MOT_PHAN');
kiem('so thông báo: còn lệch phiếu và không có TRAI thì CHUA_KET_LUAN, không tính là khớp', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), ph(['THOA', T], ['KHONG_NEU'])).ketLuan === 'CHUA_KET_LUAN');
const motTrai = soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), ph(['THOA', T], ['TRAI', T]));
kiem('so thông báo: một phiếu nói thoả, phiếu kia nói trái thì MOT_PHIEU_NOI_TRAI, chưa phải lệch sổ tay', motTrai.ketLuan === 'MOT_PHIEU_NOI_TRAI' && motTrai.dieuKien.some((x) => x.chot === 'LECH_PHIEU' && x.coPhieuNoiTrai === true && x.trich.length === 2));
kiem('so thông báo: một phiếu nói không nêu, phiếu kia nói trái cũng là MOT_PHIEU_NOI_TRAI', soMotThongBao(D2, ph(['THOA', T], ['KHONG_NEU']), ph(['THOA', T], ['TRAI', T])).ketLuan === 'MOT_PHIEU_NOI_TRAI');
kiem('so thông báo: cặp (thoả, không nêu) không bị coi là có phiếu nói trái', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), ph(['THOA', T], ['KHONG_NEU'])).dieuKien.every((x) => x.coPhieuNoiTrai !== true));
kiem('so thông báo: thiếu hẳn một phiếu thì THIEU_PHIEU', soMotThongBao(D2, ph(['THOA', T], ['THOA', T]), { id: D2.id, loi: 'HTTP 500' }).ketLuan === 'THIEU_PHIEU');
const kq = soHaiPhieu([D2, { id: 'bay:1', soTb: null, chu: '', dieuKien: [] }], [{ ...ph(['TRAI', T], ['THOA', T]), moHinh: 'a' }], [{ ...ph(['TRAI', T], ['THOA', T]), moHinh: 'b' }]);
kiem('so: ca bẫy không được đếm vào số thông báo', kq.soThongBao === 1 && kq.tong.LECH_SO_TAY === 1 && KET_LUAN_TB.every((k) => typeof kq.tong[k] === 'number'));
const baoCao = veBaoCao(kq);
kiem('báo cáo: nêu số thông báo lệch, chép hai câu trích, nói sổ tay đòi mệnh đề đúng hay sai, không dùng ký tự phần trăm', baoCao.includes('1/TB-TCHQ') && baoCao.includes(`Phiếu 1 trích: "${T}"`) && baoCao.includes('phải ĐÚNG') && baoCao.includes('chứng yếu') && !baoCao.includes(PT));

// ---------- 5. Phiếu xác nhận nét ----------
kiem('phiếu nét: mặc định là 5 nhóm thử', giong(NHOM_PHIEU, NHOM_THU));
for (const nhom of NHOM_PHIEU) {
  const phieu = soanPhieu(nhom); const the = dungTheChoNhom(nhom);
  kiem(`phiếu nét ${nhom}: chỉ nêu đúng những nét thẻ ghi máy chưa thấy`, giong(phieu.net.map((n) => n.id), the.netChuaThay));
  const chu = vePhieu(phieu);
  const tep = path.join(GOC, 'docs/giao-viec/so-tay/xac-nhan-net', `${nhom}.md`);
  kiem(`phiếu nét ${nhom}: bản trong kho trùng bản máy soạn lại`, fs.existsSync(tep) && fs.readFileSync(tep, 'utf8') === chu);
  kiem(`phiếu nét ${nhom}: nói rõ máy không ký thay, có ba lựa chọn cho mỗi nét, chép tên nhóm nguyên văn`, chu.includes('Máy không ký thay') && chu.split('- [ ]').length - 1 === phieu.net.length * 3 && chu.includes(the.tenNhom.nguyenVan));
  kiem(`phiếu nét ${nhom}: nét đã ký thì phiếu nêu tên người soát và ngày, không hỏi lại`, phieu.daXacNhan.every((n) => the.net[n.id].trangThai === 'KHONG_DUNG' && chu.includes(`Người soát ${n.nguoiSoat} xác nhận ngày ${n.ngay}`) && !phieu.net.some((x) => x.id === n.id)));
  if (phieu.net.length === 0) { kiem(`phiếu nét ${nhom}: hết nét cần hỏi thì không in mẫu ghi`, !chu.includes('```json')); continue; }
  const mauJson = JSON.parse(chu.split('```json')[1].split('```')[0]);
  kiem(`phiếu nét ${nhom}: mẫu ghi là JSON hợp lệ, để trống tên và ngày cho người soát điền`, giong(Object.keys(mauJson[nhom]), the.netChuaThay) && Object.values(mauJson[nhom]).every((x) => x.nguoiSoat.startsWith('<') && x.ngay.startsWith('<')));
}
kiem('phiếu nét: nhóm chưa có sổ tay thì trả null', soanPhieu('0000') === null);
const xacNhan = docJson('data/ban-chat/ghi-de-tay.json').xacNhanKhongDung;
// Chốt danh sách đã ký: thêm, bớt hay đổi một lời xác nhận đều phải sửa dòng này, để không ai (nhất là máy) ghi thêm mà không bị nhìn thấy.
const DA_KY = ['2106.lamViec', '3004.cheBien', '3004.lamViec', '3824.lamViec', '3926.cheBien', '8517.chatLieu', '8517.cheBien'];
const trongKho = Object.entries(xacNhan).flatMap(([n, x]) => Object.keys(x).map((id) => `${n}.${id}`)).sort();
const kyRieng = Object.entries(xacNhan).flatMap(([n, x]) => Object.entries(x).filter(([, v]) => !v.theo).map(([id]) => `${n}.${id}`)).sort();
kiem('phiếu nét: kho có đúng 7 lời "không dùng" CEO ký riêng từng ô ngày 24/12/2026, không thêm lời nào', giong(kyRieng, DA_KY) && DA_KY.every((k) => { const [n, id] = k.split('.'); return xacNhan[n][id].nguoiSoat === 'CEO' && xacNhan[n][id].ngay === '2026-12-24'; }), kyRieng.join(', '));
// Ký theo cụm: phải trùng từng ô với phiếu, và mã băm của toàn bộ lời ký bị chốt ở đây để sửa cả hai tệp cùng lúc vẫn bị nhìn thấy.
const bamKy = (d) => crypto.createHash('sha256').update(Object.entries(d).flatMap(([n, x]) => Object.entries(x).map(([id, v]) => `${n}.${id}.${v.nguoiSoat}.${v.ngay}.${v.theo || ''}`)).sort().join('\n')).digest('hex').slice(0, 16);
const namPhieu = ['', '-2', '-3', '-4', '-5'].map((x) => docJson(`docs/giao-viec/so-tay/xac-nhan-net/cum-khong-dung${x}.json`));
const phieuCum = namPhieu[0];
const oCum = namPhieu.flatMap((p) => p.cum.flatMap((c) => c.nhom.map((n) => `${n}.${c.net}.cum:${c.ma}`))).sort();
const kyCum = Object.entries(xacNhan).flatMap(([n, x]) => Object.entries(x).filter(([, v]) => v.theo).map(([id, v]) => `${n}.${id}.${v.theo}`)).sort();
kiem('phiếu nét: 2.462 lời ký theo cụm trùng từng ô với năm phiếu CEO ký ngày 26/12/2026 (1.528 + 396 + 469 + 50 + 19)', oCum.length === 2462 && giong(oCum, kyCum) && namPhieu.every((p) => p.trangThai === 'DA_KY') && trongKho.length === 2469);
kiem('phiếu nét: toàn bộ lời "không dùng" đúng mã băm đã chốt', bamKy(xacNhan) === '53be172b6805c688', bamKy(xacNhan));
kiem('phiếu nét: cả 2.469 lời đều có hiệu lực trên thẻ', trongKho.every((k) => { const [n, id] = k.split('.'); return dungTheChoNhom(n).net[id].trangThai === 'KHONG_DUNG'; }));
kiem('phiếu nét: cả 7 lời đều có hiệu lực trên thẻ (không lời nào bị máy đã thấy "Có" gạt đi)', DA_KY.every((k) => { const [n, id] = k.split('.'); return dungTheChoNhom(n).net[id].trangThai === 'KHONG_DUNG'; }));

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

// ---------- 9. Thông báo đã bị thay thế không được dùng để đúc ----------
const tbGoc = fs.readFileSync(path.join(GOC, 'data/luat-goc/thong-bao.jsonl'), 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));
const soBiThay = new Set(tbGoc.filter((t) => Array.isArray(t.biThay) && t.biThay.length > 0).map((t) => t.so));
kiem('thay thế: kho luật gốc có thông báo mang ô biThay', soBiThay.size > 0, `${soBiThay.size}`);
kiem('thay thế: đầu vào hai phiếu không chứa thông báo nào đã bị thay thế', that.every((d) => !soBiThay.has(d.soTb)) && boQua.daBiThayThe > 0, `${boQua.daBiThayThe}`);
const hl8517 = thongBaoNuaDucConHieuLuc('8517');
kiem('thay thế: 18172/TB-CHQ (đã bị 19758/TB-CHQ thay) không còn trong danh sách đúc của nhóm 8517', soBiThay.has('18172/TB-CHQ') && hl8517.ds.every((t) => t.so !== '18172/TB-CHQ') && hl8517.boQua.daBiThayThe >= 1);
kiem('thay thế: danh sách đúc chỉ gồm nửa đúc, mã đủ 8 số', hl8517.ds.length > 0 && hl8517.ds.every((t) => nuaCuaSo(t.so) !== 'THU' && /^\d{8}$/.test(t.ma)));
kiem('hỏi theo lô: trần mệnh đề mỗi lần gọi là số nguyên dương nhỏ hơn trần điều kiện của ca thử cổng 10', Number.isInteger(TRAN_MENH_DE_MOT_LAN) && TRAN_MENH_DE_MOT_LAN > 0 && TRAN_MENH_DE_MOT_LAN <= 24);

// ---------- 10. Bảng gộp theo từng điều kiện ----------
const vaoGop = [1, 2, 3].map((i) => ({ id: `G${i}|39262010`, soTb: `G${i}`, ngay: '2024-01-01', nhom: '3926', ma: '39262010', chu: 'Găng tay bằng nhựa PVC dùng một lần, dạng cuộn.', dieuKien: [{ dk: '3926#4.9', bac: 4, ma: '3926', menhDe: 'Hàng làm bằng plastic', yeuCau: true }] }));
const phGop = (nhan) => vaoGop.map((d, i) => ({ id: d.id, moHinh: 'thu', danhGia: [{ dk: '3926#4.9', ketLuan: nhan[i], trich: 'Găng tay bằng nhựa PVC' }] }));
const kqGop = soHaiPhieu(vaoGop, phGop(['THOA', 'THOA', 'TRAI']), phGop(['THOA', 'TRAI', 'TRAI']));
const dongGop = (kqGop.theoDieuKien || []).find((x) => x.dk === '3926#4.9');
kiem('gộp theo điều kiện: một điều kiện lặp ở ba thông báo được gộp thành một dòng đủ bốn ô đếm', Boolean(dongGop) && dongGop.THOA === 1 && dongGop.TRAI === 1 && dongGop.LECH_PHIEU === 1 && dongGop.KHONG_NEU === 0 && dongGop.nhom === '3926');
const mdGop = veBaoCao(kqGop, 'Câu ghi chú thử.');
kiem('gộp theo điều kiện: báo cáo có bảng điều kiện và chép câu ghi chú lên đầu', mdGop.includes('## Điều kiện hai phiếu hay lệch nhau hoặc bị thông báo nói ngược') && mdGop.includes('`3926#4.9`') && mdGop.includes('Câu ghi chú thử.'));
kiem('gộp theo điều kiện: không ghi chú thì báo cáo không có dòng thừa', !veBaoCao(kqGop).includes('Câu ghi chú thử.'));

// ---------- 10b. Báo cáo lưu trong kho tái lập được từ đầu vào và hai phiếu đã lưu của lượt ----------
// Đầu vào của lượt được lưu dạng nén ngay trong thư mục kết quả, nên kho có thêm thông báo hay sổ tay được sửa về sau
// cũng không làm đổi báo cáo của lượt này.
const THU_MUC_LUOT_1 = 'docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-1';
const tepLuot = (ten) => path.join(GOC, THU_MUC_LUOT_1, ten);
const nenHienTai = nenVao(dong);
kiem('nén đầu vào: nén rồi mở lại ra đúng đầu vào ban đầu, kể cả chữ thông báo lấy lại từ kho', giong(await moVao(nenHienTai), that));
kiem('nén đầu vào: tệp nén không chứa chữ thông báo', !JSON.stringify(nenHienTai).includes(that[0].chu.slice(0, 60)) && nenHienTai.thongBao.every((t) => t.chu === undefined && Array.isArray(t.dk)));
kiem('nén đầu vào: hai nội dung khác nhau cho cùng một mã mệnh đề thì dừng hẳn', (() => { try { nenVao([{ ...that[0], dieuKien: [{ dk: 'k', menhDe: 'a' }] }, { ...that[1], dieuKien: [{ dk: 'k', menhDe: 'b' }] }]); return false; } catch (e) { return /không nén được/.test(e.message); } })());
kiem('nén đầu vào: thông báo không còn trong kho luật gốc thì dừng hẳn, không dựng báo cáo thiếu', await moVao({ dieuKien: {}, thongBao: [{ id: 'x', soTb: '0/TB-KHONG-CO', ma: '00000000', dk: [] }] }).then(() => false, (e) => /không còn thấy chữ/.test(e.message)));
const luotSoTay = await soTuLuot(tepLuot('so-tay-vao.json'), tepLuot('so-tay-phieu-1.jsonl'), tepLuot('so-tay-phieu-2.jsonl'));
kiem('báo cáo sổ tay: tệp trong kho trùng từng chữ với bản máy dựng lại từ đầu vào và hai phiếu đã lưu', luotSoTay.baoCao === doc(`${THU_MUC_LUOT_1}/so-tay-bao-cao.md`));
kiem('báo cáo sổ tay: hai phiếu do hai mô hình khác nhau đọc', luotSoTay.kq.moHinh.length === 2 && luotSoTay.kq.moHinh[0] && luotSoTay.kq.moHinh[1] && luotSoTay.kq.moHinh[0] !== luotSoTay.kq.moHinh[1], luotSoTay.kq.moHinh.join(' / '));
kiem('báo cáo sổ tay: phủ đủ mọi thông báo của lượt, không thiếu phiếu nào', luotSoTay.kq.soThongBao === luotSoTay.dong.length && luotSoTay.dong.length > 0 && luotSoTay.kq.tong.THIEU_PHIEU === 0 && KET_LUAN_TB.reduce((t, k) => t + luotSoTay.kq.tong[k], 0) === luotSoTay.dong.length, `${luotSoTay.dong.length}`);
kiem('báo cáo sổ tay: lượt chỉ dùng thông báo nửa đúc của các nhóm thử', luotSoTay.dong.every((d) => nuaCuaSo(d.soTb) !== 'THU' && NHOM_THU.includes(d.nhom)));
kiem('báo cáo sổ tay: mọi điều kiện trái được nhận đều kèm hai câu trích nguyên văn', luotSoTay.kq.thongBao.flatMap((t) => t.dieuKien.filter((x) => x.chot === 'TRAI').map((x) => [t, x])).every(([t, x]) => x.trich.length === 2 && x.trich.every((c) => trichNamTrongChu(c, luotSoTay.dong.find((d) => d.id === t.id).chu))));

// ---------- 11. Ca thử cổng 10 DÒ dựng từ thông báo ----------
const coBang = caThu.nhomCoBang();
kiem('ca thử cổng 10: chỉ làm nhóm đã có bảng anh em, nhóm chưa có được nêu tên chứ không lặng lẽ bỏ', coBang.length > 0 && coBang.every((n) => NHOM_THU.includes(n)) && coBang.includes('3926'), coBang.join(','));
const vao10 = caThu.taoVao();
const that10 = vao10.dong.filter((d) => d.soTb);
kiem('ca thử cổng 10: nhóm chưa có bảng nằm trong danh sách bỏ qua', giong([...vao10.boQua.nhomChuaCoBang].sort(), NHOM_THU.filter((n) => !coBang.includes(n)).sort()));
kiem('ca thử cổng 10: đầu vào chỉ gồm thông báo nửa đúc còn hiệu lực của nhóm có bảng', that10.length > 0 && that10.every((d) => coBang.includes(d.nhom) && nuaCuaSo(d.soTb) !== 'THU' && !soBiThay.has(d.soTb)));
kiem('ca thử cổng 10: mỗi câu hỏi mang mã điều kiện của hồ sơ mã và chép câu hỏi của bảng', that10.every((d) => d.dieuKien.length > 0 && d.dieuKien.every((x) => x.dk.startsWith(`hs:bieu:${d.nhom}`) && x.menhDe.startsWith('Câu trả lời là CÓ cho câu hỏi sau về hàng:') && x.yeuCau === true)));
kiem('ca thử cổng 10: dựng hai lần ra cùng kết quả, kèm đủ ca bẫy', giong(vao10.dong, caThu.taoVao().dong) && CA_BAY.every((b) => vao10.dong.some((d) => d.id === b.id)));
const goc10 = that10.find((d) => d.dieuKien.length >= 3);
const d10 = { ...goc10, dieuKien: goc10.dieuKien.slice(0, 3) };
const [k1, k2, k3] = d10.dieuKien;
const cau = d10.chu.split(" ").slice(0, 8).join(" ");
const phieu10 = (nhan) => [{ id: d10.id, moHinh: 'thu', danhGia: [{ dk: k1.dk, ketLuan: nhan[0], trich: cau }, { dk: k2.dk, ketLuan: nhan[1], trich: cau }, { dk: k3.dk, ketLuan: nhan[2], trich: cau }] }];
const ca10 = caThu.dungCaThu([d10], phieu10(['THOA', 'TRAI', 'THOA']), phieu10(['THOA', 'TRAI', 'TRAI']))[0];
kiem('ca thử cổng 10: hai phiếu cùng nói có thì gán true, cùng nói không thì gán false, lệch nhau thì để trống', ca10.viDu.ganDieuKien[k1.dk] === true && ca10.viDu.ganDieuKien[k2.dk] === false && !(k3.dk in ca10.viDu.ganDieuKien) && ca10.soLechPhieu === 1);
kiem('ca thử cổng 10: ca thử mang đúng khuôn của cổng 10 (trich, cha, ganDieuKien, dich)', ca10.viDu.cha === `bieu:${d10.nhom}` && ca10.viDu.dich === `bieu:${d10.ma}` && ca10.viDu.trich === `tb:${d10.id}` && ca10.thieuPhieu === false);
kiem('ca thử cổng 10: thiếu một phiếu thì đánh dấu thiếu phiếu, không gán gì', (() => { const c = caThu.dungCaThu([d10], phieu10(['THOA', 'TRAI', 'THOA']), [])[0]; return c.thieuPhieu === true && Object.keys(c.viDu.ganDieuKien).length === 0; })());
kiem('ca thử cổng 10: đọc dòng lỗi rẽ nhánh thành thiếu dữ kiện kèm danh sách điều kiện', giong(caThu.docLoiCong10('ví dụ "tb:x" → kỳ vọng bieu:39269099, bảng trả RE_NHANH (hs:bieu:392610:8101, hs:bieu:3926:8101)'), { ketQua: 'THIEU_DU_KIEN', thieu: ['hs:bieu:392610:8101', 'hs:bieu:3926:8101'] }));
kiem('ca thử cổng 10: đọc dòng lỗi tới mã khác thành lệch đích', giong(caThu.docLoiCong10('ví dụ "tb:x" → kỳ vọng bieu:39269099, bảng trả DICH (bieu:39262010)'), { ketQua: 'LECH_DICH', bangTra: 'bieu:39262010' }));
kiem('ca thử cổng 10: dòng lỗi lạ không bị đoán thành đạt', caThu.docLoiCong10('câu gì đó khác').ketQua === 'KHAC' && caThu.docLoiCong10('bảng trả CHONG_LAP (a, b)').ketQua === 'CHONG_LAP');
// Báo cáo của lượt dựng từ đầu vào, hai phiếu và kết quả dò bảng đã lưu: bảng anh em sau này được sửa cũng không làm đổi nó.
const luot10 = await caThu.caThuTuLuot(tepLuot('cong-10-vao.json'), tepLuot('cong-10-phieu-1.jsonl'), tepLuot('cong-10-phieu-2.jsonl'));
const ketQuaLuu = docJson(`${THU_MUC_LUOT_1}/cong-10-ket-qua.json`);
const doLuu = caThu.ghepKetQua(luot10.caThu, ketQuaLuu);
kiem('báo cáo cổng 10: phủ đủ mọi thông báo của lượt, hai mô hình khác nhau, không thiếu phiếu', doLuu.length > 0 && luot10.moHinh[0] !== luot10.moHinh[1] && doLuu.every((x) => x.ketQua !== 'THIEU_PHIEU' && caThu.KET_QUA_DO.includes(x.ketQua)), `${doLuu.length}`);
kiem('báo cáo cổng 10: tệp trong kho trùng từng chữ với bản máy dựng lại từ các tệp đã lưu của lượt', caThu.veBaoCao(doLuu, luot10.moHinh, luot10.boQua, luot10.hoi) === doc(`${THU_MUC_LUOT_1}/cong-10-bao-cao.md`));
kiem('báo cáo cổng 10: kết quả dò bảng nén lại trùng tệp đã lưu; danh sách lệch thì dừng hẳn', giong(caThu.nenKetQua(doLuu), ketQuaLuu) && (() => { try { caThu.ghepKetQua(luot10.caThu.slice(1), ketQuaLuu); return false; } catch (e) { return /không khớp danh sách/.test(e.message); } })());
const viDuKho = caThu.viDuDat(doLuu);
const tepViDu = fs.readdirSync(path.join(GOC, THU_MUC_LUOT_1, 'vi-du')).sort();
kiem('báo cáo cổng 10: thư mục ca thử đạt trong kho trùng bản máy dựng lại, không thừa không thiếu tệp', tepViDu.length > 0 && giong(tepViDu, Object.keys(viDuKho).sort().map((n) => `${n}.jsonl`)) && tepViDu.every((t) => doc(`${THU_MUC_LUOT_1}/vi-du/${t}`) === viDuKho[t.replace('.jsonl', '')]), tepViDu.join(','));
const caDat = doLuu.filter((x) => x.ketQua === 'DUNG_DICH');
kiem('báo cáo cổng 10: mỗi ca thử đạt chỉ mang câu trả lời mà cả hai phiếu cùng trích nguyên văn', caDat.length > 0 && caDat.every((x) => x.soDaGan === Object.keys(x.viDu.ganDieuKien).length && x.soDaGan > 0));
kiem('báo cáo cổng 10: ca bảng đẩy ra ngoài nhóm được nêu kèm tên thông báo', doLuu.filter((x) => x.ketQua === 'NGOAI_PHAM_VI').every((x) => doc(`${THU_MUC_LUOT_1}/cong-10-bao-cao.md`).includes(`**${x.soTb}**`)));
// Một lần gọi bảng đang có trong kho cho các ca thử đạt đã lưu và hai ca dựng tay (nạp bảng tốn thời gian).
const tay = [{ ...ca10, id: 'tay-rong', soTb: 'TAY-1', viDu: { ...ca10.viDu, trich: 'tb:tay-rong', ganDieuKien: {} } }, { ...ca10, id: 'tay-thieu', soTb: 'TAY-2', thieuPhieu: true, viDu: { ...ca10.viDu, trich: 'tb:tay-thieu' } }];
const doSong = await caThu.doQuaBang([...caDat.map((x) => ({ id: x.id, soTb: x.soTb, nhom: x.nhom, ma: x.ma, thieuPhieu: false, viDu: x.viDu })), ...tay]);
const do10 = doSong.filter((x) => String(x.id).startsWith('tay-'));
const hong = doSong.filter((x) => !String(x.id).startsWith('tay-') && x.ketQua !== 'DUNG_DICH');
kiem(`ca thử cổng 10 đã lưu vẫn tới đúng mã trên bảng anh em hiện tại (hỏng thì sửa bảng hoặc chạy lại lượt, xem ${THU_MUC_LUOT_1}/README.md)`, hong.length === 0, hong.map((x) => `${x.soTb}:${x.ketQua}`).join(', '));
kiem('ca thử cổng 10: ca không gán dữ kiện nào thì bảng dừng lại hỏi, không tự đi tới mã', do10[0].ketQua === 'THIEU_DU_KIEN' && Array.isArray(do10[0].thieu) && do10[0].thieu.length > 0, do10[0].ketQua);
kiem('ca thử cổng 10: ca thiếu phiếu không được cho chạy qua bảng', do10[1].ketQua === 'THIEU_PHIEU');
kiem('ca thử cổng 10: hai ca trùng trich thì dừng hẳn, không ghép bừa với dòng lỗi', await caThu.doQuaBang([tay[0], { ...tay[0], id: 'tay-trung' }]).then(() => false, (e) => /trùng trich/.test(e.message)));
kiem('ca thử cổng 10: báo cáo nêu nhóm chưa có bảng là chưa làm được', caThu.veBaoCao(do10, ['a', 'b'], { nhomChuaCoBang: ['2106'] }).includes('CHƯA làm được') && caThu.KET_QUA_DO.includes('DUNG_DICH'));
kiem('scripts/ban-chat/ca-thu-cong-10-tu-thong-bao.mjs: không có ký tự phần trăm', !doc('scripts/ban-chat/ca-thu-cong-10-tu-thong-bao.mjs').includes(PT));

// ---------- Lượt 2: nhóm 85.17 sau khi bảng và sổ tay có vế cho bộ phận ----------
const THU_MUC_LUOT_2 = 'docs/giao-viec/so-tay/tien-le-lech/hai-phieu-luot-2-8517';
const BO_PHAN_8517 = ['4475/TB-TCHQ', '4707/TB-TCHQ', '5876/TB-TCHQ'];
const dk8517 = dieuKienTrenDuong(docJson('data/so-tay/8517.json'), '85177921');
const phuNt = dk8517.filter((x) => x.ngoaiLeCua);
kiem('ngoại lệ: điều kiện sổ tay có ngoại lệ thì kèm một mệnh đề hỏi riêng ngoại lệ, trỏ về điều kiện chính', phuNt.length > 0 && phuNt.every((x) => x.dk === `${x.ngoaiLeCua}~nt` && dk8517.some((y) => y.dk === x.ngoaiLeCua)));
kiem('ngoại lệ: bộ phận của hàng nhóm 85.17 nằm trong mệnh đề ngoại lệ của điều kiện vào nhóm', phuNt.some((x) => x.bac === 4 && x.menhDe.includes('bộ phận phù hợp để chỉ sử dụng hoặc chủ yếu sử dụng')));
const vaoL2 = docJson(`${THU_MUC_LUOT_2}/so-tay-vao.json`);
// Bỏ nhãn trục khi so: nhãn là chỗ xếp của kho hôm nay, không nằm trong câu đã hỏi mô hình, và được phép đổi khi có người xếp lại.
const boNhanTruc = (x) => x && ({ ...x, chiTiet: (x.chiTiet || []).map(({ truc, ...con }) => con) });
kiem('ngoại lệ: mệnh đề dựng từ mục boPhan trùng từng chữ với mệnh đề đã hỏi hai mô hình ở lượt 2', dk8517.every((x) => giong(boNhanTruc(vaoL2.dieuKien[x.dk]), boNhanTruc(x))));
const daDu = NHOM_THU.filter((n) => { const t = dungTheChoNhom(n); return t.netChuaThay.length === 0 && t.chuaXep === 0; }).sort();
kiem('thẻ đầy đủ: cả 5 nhóm thử đã đủ 5 nét và hết điều kiện chưa xếp', giong(daDu, [...NHOM_THU].sort()), daDu.join(', '));

// ---------- Lời "có dùng, máy sót" ----------
const coDungKho = docJson('data/ban-chat/ghi-de-tay.json').xacNhanCoDung;
const coO = (loc) => Object.entries(coDungKho).flatMap(([n, x]) => Object.entries(x).filter(([, v]) => loc(v)).map(([id]) => `${n}.${id}`)).sort();
kiem('có dùng: kho có đúng 1 lời CEO chỉ ra riêng, nét lamViec của 3926 ở dòng 39269020', giong(coO((v) => !v.theo), ['3926.lamViec']) && coDungKho['3926'].lamViec.nguoiSoat === 'CEO');
kiem('có dùng: 164 nhóm theo định nghĩa tên chất, tên loài là chất liệu, trùng danh sách trong phiếu, đúng mã băm đã chốt',
  phieuCum.dinhNghiaTenChatTenLoai.length === 164 && giong(coO((v) => v.theo === 'dinh-nghia:ten-chat-ten-loai'), phieuCum.dinhNghiaTenChatTenLoai.map((n) => `${n}.chatLieu`).sort()) && coO(() => true).length === 245 && bamKy(coDungKho) === '950e7fb1fb6b2f1e', bamKy(coDungKho));
kiem('có dùng: cả 164 nhóm có hiệu lực ở bậc 4, mặt người đọc nói là theo định nghĩa', phieuCum.dinhNghiaTenChatTenLoai.every((n) => { const x = dungTheChoNhom(n).net.chatLieu; return x.trangThai === 'CO' && x.nguoiSoatThay.bac === 4; }) && veTheNguoiDoc(dungTheChoNhom('2808')).includes('Có (theo định nghĩa CEO chốt ngày 2026-12-26)'));
const tenCongDung = namPhieu[1].dinhNghiaTenHangNoiCongDung;
kiem('có dùng: 80 nhóm theo định nghĩa tên hàng nói luôn công dụng, trùng danh sách trong phiếu, đều có hiệu lực', tenCongDung.length === 80 && giong(coO((v) => v.theo === 'dinh-nghia:ten-hang-noi-cong-dung'), tenCongDung.map((n) => `${n}.congDung`).sort()) && tenCongDung.every((n) => dungTheChoNhom(n).net.congDung.trangThai === 'CO'));
kiem('có dùng: mã 4 số chỉ nhận khi cụm từ có trong tên nhóm', ['Quả, khô', 'Quả, tươi'].map((ten) => dungThe('9902', {}, { tenNhom: { idNut: 'x', nguyenVan: ten }, xacNhanCoDung: { dang: { truc: 'dang.hinhThai', ma: '9902', trich: 'khô', nguoiSoat: 'A', ngay: '2026-12-26' } } }).net.dang.trangThai).join() === 'CO,CHUA_THAY');
kiem('ký theo cụm: mặt người đọc nói rõ là ký theo cụm', veTheNguoiDoc(dungTheChoNhom('0101')).includes('Không dùng (người soát CEO xác nhận ngày 2026-12-26, ký theo cụm A)'));
const the3926 = dungTheChoNhom('3926');
kiem('có dùng: thẻ 3926 ghi CO ở bậc 8, nêu trục và cụm từ, không cộng thêm điều kiện', the3926.net.lamViec.trangThai === 'CO' && the3926.net.lamViec.bacSomNhat === 8 && the3926.net.lamViec.soDieuKien === 0 && the3926.net.lamViec.nguoiSoatThay.trich === 'kéo bằng tay' && the3926.netDung.includes('lamViec'));
const { netDuocHoiTaiBac } = require('../lib/ban-chat/the-ban-chat.js');
const { trucNhomDung } = require('../lib/ban-chat/luat-dung-thong-bao.js');
kiem('có dùng: nét chỉ được hỏi ở bậc 8, và trục vào danh sách trục nhóm dùng', netDuocHoiTaiBac(the3926, 'lamViec', 8) && !netDuocHoiTaiBac(the3926, 'lamViec', 4) && !netDuocHoiTaiBac(the3926, 'lamViec', 6) && trucNhomDung(the3926).includes('lamViec.nguonNangLuong'));
const thuCo = (doi, khong) => dungThe('3926', soTay3926, { xacNhanCoDung: { lamViec: { ...coDungKho['3926'].lamViec, ...doi } }, xacNhanKhongDung: khong || {} }).net.lamViec.trangThai;
for (const [ten, doi] of [['cụm từ không có trong ô trích', { trich: 'chạy bằng điện' }], ['trục thuộc nét khác', { truc: 'congDung.dungCho' }], ['trục không có thật', { truc: 'lamViec.xyz' }], ['mã ngoài nhóm', { ma: '84145110' }],
  ['mã khác dòng có cụm từ', { ma: '39269010' }], ['tên máy ký', { nguoiSoat: 'Claude' }], ['thiếu ngày', { ngay: '' }], ['thiếu cụm từ', { trich: '' }]]) kiem(`có dùng: ${ten} thì lời không có giá trị`, thuCo(doi) === 'CHUA_THAY');
kiem('có dùng: có chữ luật chỉ ra thì thắng lời "không dùng"', thuCo({}, { lamViec: { nguoiSoat: 'A', ngay: '2026-12-24' } }) === 'CO');
kiem('ngoại lệ: sổ tay không nói bộ phận ở lại nhóm thì không tự thêm ngoại lệ', ngoaiLeBoPhan({ boPhan: { quyTac: 'Chú giải 2(b)', tomTat: 'Bộ phận được phân loại vào nhóm 84.73.' } }, '8471').length === 0 && ngoaiLeBoPhan({}, '8517').length === 0);
// Ca QT nêu ở #3317: khối sổ tay gửi mô hình không được nói bộ phận bị trừ khỏi nhóm, và phải còn dòng Bộ phận.
for (const [ten, lines] of [['không chọn dòng', null], ['ba dòng QT thử', ['85177921', '85177929', '85171300']]]) {
  const khoi = soTayBlock('8517', { lines });
  kiem(`khối sổ tay 8517 gửi mô hình (${ten}): không có chữ "trừ: bộ phận", còn dòng "Bộ phận"`, !khoi.includes('trừ: bộ phận') && khoi.includes('Bộ phận: ') && khoi.includes('được phân loại vào nhóm 85.17'), khoi.slice(0, 400));
}
const chuNt = 'Tấm chắn bằng thép chỉ dùng lắp trên bản mạch điện thoại di động';
const dongNt = { id: 'nt', soTb: 'NT-1', ngay: '2024-01-01', nhom: '8517', ma: '85177921', chu: chuNt, dieuKien: [
  { dk: 'a', bac: 4, ma: '8517', menhDe: 'Hàng là thiết bị truyền nhận', yeuCau: true, loaiKhac: false },
  { dk: 'a~nt', bac: 4, ma: '8517', menhDe: 'Hàng là bộ phận', yeuCau: true, loaiKhac: false, ngoaiLeCua: 'a' },
] };
const traNt = (chinh, phu) => ({ id: 'nt', moHinh: 'thu', danhGia: [{ dk: 'a', ketLuan: chinh, trich: 'Tấm chắn bằng thép' }, { dk: 'a~nt', ketLuan: phu, trich: 'chỉ dùng lắp trên bản mạch điện thoại di động' }] });
const soNt = (p1, p2) => soMotThongBao(dongNt, p1, p2).dieuKien;
const nt1 = soNt(traNt('TRAI', 'THOA'), traNt('TRAI', 'THOA'));
kiem('ngoại lệ: trái điều kiện chính nhưng cả hai phiếu thấy ngoại lệ thì điều kiện thoả, ghi rõ là nhờ ngoại lệ', nt1.length === 1 && nt1[0].chot === 'THOA' && nt1[0].thoaNhoNgoaiLe === true && nt1[0].chotTruocNgoaiLe === 'TRAI');
const nt2 = soNt(traNt('TRAI', 'THOA'), traNt('TRAI', 'TRAI'));
kiem('ngoại lệ: chỉ một phiếu thấy ngoại lệ thì không cứu điều kiện chính', nt2.length === 1 && nt2[0].chot === 'TRAI' && !nt2[0].thoaNhoNgoaiLe);
const nt3 = soNt(traNt('TRAI', 'TRAI'), traNt('TRAI', 'TRAI'));
kiem('ngoại lệ: hàng không thuộc ngoại lệ thì điều kiện chính vẫn trái', nt3[0].chot === 'TRAI');
kiem('ngoại lệ: có ca bẫy hỏi ngoại lệ', CA_BAY.some((b) => JSON.stringify(b).includes('~nt')));

const st2 = await soTuLuot(`${THU_MUC_LUOT_2}/so-tay-vao.json`, `${THU_MUC_LUOT_2}/so-tay-phieu-1.jsonl`, `${THU_MUC_LUOT_2}/so-tay-phieu-2.jsonl`);
kiem('lượt 2 sổ tay: tệp báo cáo trong kho trùng từng chữ với bản dựng lại', st2.baoCao === doc(`${THU_MUC_LUOT_2}/so-tay-bao-cao.md`));
kiem('lượt 2 sổ tay: 14 thông báo, không thông báo nào nói ngược sổ tay', st2.kq.soThongBao === 14 && st2.kq.tong.LECH_SO_TAY === 0 && st2.kq.tong.MOT_PHIEU_NOI_TRAI === 0);
const l2 = await caThu.caThuTuLuot(`${THU_MUC_LUOT_2}/cong-10-vao.json`, `${THU_MUC_LUOT_2}/cong-10-phieu-1.jsonl`, `${THU_MUC_LUOT_2}/cong-10-phieu-2.jsonl`);
const do2 = caThu.ghepKetQua(l2.caThu, docJson(`${THU_MUC_LUOT_2}/cong-10-ket-qua.json`));
kiem('lượt 2 bảng: tệp báo cáo trong kho trùng từng chữ với bản dựng lại', caThu.veBaoCao(do2, l2.moHinh, l2.boQua, l2.hoi) === doc(`${THU_MUC_LUOT_2}/cong-10-bao-cao.md`));

// Chạy qua bảng ĐANG có trong kho: ba thông báo bộ phận và bốn ca dựng tay.
const tayBp = (id, gan) => ({ id, soTb: id, nhom: '8517', ma: '85177921', thieuPhieu: false, viDu: { trich: `tb:${id}`, cha: 'bieu:8517', ganDieuKien: gan, dich: 'bieu:85177921' } });
const D = 'hs:bieu:';
const KHONG_LOAI = { [`${D}8517:8101`]: false, [`${D}8517:8102`]: false, [`${D}8517:8103`]: false, [`${D}8517:8104`]: false, [`${D}8517:8105`]: false };
const song = await caThu.doQuaBang([
  ...l2.caThu.filter((x) => BO_PHAN_8517.includes(x.soTb)),
  tayBp('bp-dien-thoai', { ...KHONG_LOAI, [`${D}8517:8108`]: true, [`${D}8517:8109`]: false, [`${D}8517:8110`]: false, [`${D}8517:8111`]: false }),
  tayBp('bp-loa', { ...KHONG_LOAI, [`${D}8517:8108`]: true, [`${D}8517:8109`]: false, [`${D}8517:8110`]: true, [`${D}8517:8111`]: true }),
  tayBp('bp-hang-khac', { ...KHONG_LOAI, [`${D}8517:8108`]: false, [`${D}8517:8109`]: false }),
]);
const kqSong = Object.fromEntries(song.map((x) => [x.soTb, x.ketQua]));
kiem('bảng 8517: ba thông báo bộ phận 85177921 không còn bị đẩy ra ngoài nhóm', BO_PHAN_8517.every((s) => kqSong[s] === 'DUNG_DICH' || kqSong[s] === 'THIEU_DU_KIEN'), JSON.stringify(kqSong));
kiem('bảng 8517: bộ phận điện thoại qua được cấp nhóm', kqSong['bp-dien-thoai'] === 'DUNG_DICH' || kqSong['bp-dien-thoai'] === 'THIEU_DU_KIEN', kqSong['bp-dien-thoai']);
kiem('bảng 8517: loa điện thoại đã có nhóm riêng 85.18 nên không vào 85.17 (Chú giải 2(a) Phần XVI)', kqSong['bp-loa'] === 'NGOAI_PHAM_VI', kqSong['bp-loa']);
kiem('bảng 8517: hàng không phải thiết bị cũng không phải bộ phận thì vẫn ngoài nhóm', kqSong['bp-hang-khac'] === 'NGOAI_PHAM_VI', kqSong['bp-hang-khac']);

// ---------- Cùng khuôn lỗi ở 84.79, 85.43, 90.31: bảng cấp nhóm phải có vế cho bộ phận ----------
const NHOM_BO_PHAN = {
  8479: { dich: '84799090', may: ['8101', '8102'], loai: ['8103'], boPhan: '8104', rieng: ['8105', '8106', '8107'] },
  8543: { dich: '85439090', may: ['8101', '8102', '8103'], loai: ['8104'], boPhan: '8105', rieng: ['8106', '8107', '8108'] },
  9031: { dich: '90319090', may: ['8102', '8104'], loai: ['8101', '8103'], boPhan: '8105', rieng: ['8106'] },
};
const caNhom = [];
for (const [n, c] of Object.entries(NHOM_BO_PHAN)) {
  const gan = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`${D}${n}:${k}`, v]));
  const nen = gan(Object.fromEntries([...c.may, ...c.loai, ...c.rieng].map((k) => [k, false])));
  const ca = (ten, them) => caNhom.push({ id: `${n}-${ten}`, soTb: `${n}-${ten}`, nhom: n, ma: c.dich, thieuPhieu: false, viDu: { trich: `tb:${n}-${ten}`, cha: `bieu:${n}`, ganDieuKien: { ...nen, ...gan(them) }, dich: `bieu:${c.dich}` } });
  ca('bo-phan', { [c.boPhan]: true });
  ca('co-nhom-rieng', { [c.boPhan]: true, [c.rieng[0]]: true });
  ca('khong-phai', { [c.boPhan]: false });
}
const kqNhom = Object.fromEntries((await caThu.doQuaBang(caNhom)).map((x) => [x.soTb, x.ketQua]));
for (const n of Object.keys(NHOM_BO_PHAN)) {
  kiem(`bảng ${n}: bộ phận dùng cho máy của nhóm không bị đẩy ra ngoài nhóm`, ['DUNG_DICH', 'THIEU_DU_KIEN'].includes(kqNhom[`${n}-bo-phan`]), kqNhom[`${n}-bo-phan`]);
  kiem(`bảng ${n}: bộ phận đã có nhóm riêng thì ra ngoài nhóm`, kqNhom[`${n}-co-nhom-rieng`] === 'NGOAI_PHAM_VI', kqNhom[`${n}-co-nhom-rieng`]);
  kiem(`bảng ${n}: hàng không phải máy cũng không phải bộ phận thì ra ngoài nhóm`, kqNhom[`${n}-khong-phai`] === 'NGOAI_PHAM_VI', kqNhom[`${n}-khong-phai`]);
}

// ---------- Hai ca ngược người soát nêu ở #3308: máy không thấy nét thì không được nói "không dùng" ----------
for (const [n, net] of [['2523', 'cheBien'], ['4407', 'chatLieu']]) {
  kiem(`thẻ ${n}: nét ${net} có chữ trong luật nên thẻ không được ghi KHONG_DUNG khi chưa có người xác nhận`, dungTheChoNhom(n).net[net].trangThai !== 'KHONG_DUNG', dungTheChoNhom(n).net[net].trangThai);
}

xong();
