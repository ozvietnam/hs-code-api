#!/usr/bin/env node
import './test-isolate-data.mjs';
// Câu hỏi cổng sổ tay gửi KHÁCH phải trả lời được bằng Có / Không; câu cho mô hình giải trình (challenge.questionVi) giữ nguyên.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';

const require = createRequire(import.meta.url);
const { cauHoiChoKhach, cauHoiCacCong, cauHoiSoTay, chuKhach, lamSachCoKiem, kiemBatBien, conDanChieu, giuKhacDich, chuBanGhiSoTay, boDauChuThich } = require('../lib/so-tay-cau-hoi.js');
const { soTayGates } = require('../lib/so-tay-gates.js');

let pass = 0; let fail = 0;
const ca = (ten, dung, them = '') => { if (dung) { pass += 1; console.log(`PASS ${ten}`); } else { fail += 1; console.log(`FAIL ${ten} ${JSON.stringify(them).slice(0, 500)}`); } };
const NOI_BO = /trích nguyên văn|nêu đặc điểm|nêu bằng chứng|hồ sơ ghi|chọn nhóm khác/iu;

const ch = (gate, questionVi, them = {}) => ({ gate, h4: '9031', questionVi, reasonVi: '', ...them });
const LT = (x) => cauHoiChoKhach(ch('SO_TAY_LOAI_TRU', `Hàng có thuộc diện "${x}" không? Nếu có → nhóm 90.32; nếu không → nêu đặc điểm (trích nguyên văn hồ sơ) cho thấy hàng KHÔNG thuộc diện loại trừ này.`));
ca('loại trừ: câu có–không, không nêu nhóm', LT('Cảm biến để điều khiển tự động') === 'Hàng có phải là "Cảm biến để điều khiển tự động" không?', LT('Cảm biến để điều khiển tự động'));
ca('loại trừ: chữ sổ tay dẫn chú giải, nhóm thì bỏ phần dẫn', LT('Cảm biến quang để điều chỉnh hoặc kiểm soát tự động theo Chú giải 7 Chương 90 thuộc nhóm 90.32') === 'Hàng có phải là "Cảm biến quang để điều chỉnh hoặc kiểm soát tự động" không?', LT('Cảm biến quang để điều chỉnh hoặc kiểm soát tự động theo Chú giải 7 Chương 90 thuộc nhóm 90.32'));
ca('ngưỡng: nói ngoại lệ bằng chữ',
  cauHoiChoKhach(ch('SO_TAY_NGUONG', 'Hồ sơ ghi 5, 7 kg — trái ngưỡng <= 3 của nhóm 90.31. Hàng có thuộc ngoại lệ không? Nếu không → chọn nhóm khác.', { reasonVi: 'Điều kiện vào nhóm 90.31: khoi_luong <= 3 kg, hồ sơ ghi 5 kg (ngoại lệ không giới hạn: loại A; loại B).' }))
    === 'Thông số hàng là 5, 7 kg, trong khi loại hàng này phải không quá 3. Hàng có thuộc trường hợp ngoại lệ "loại A; loại B" không?');
ca('ngưỡng giữa hai phân nhóm: hỏi đúng tên hàng và thông số',
  cauHoiChoKhach(ch('SO_TAY_NGUONG', 'Hàng là động cơ một chiều có thông số 500 W (<= 750 W) phải xét phân nhóm 8501.31 (850131), không xếp vào 8501.32? (Có → xét 850131; Không → nêu căn cứ vượt ngưỡng 750 W hoặc thuộc vế khác.)'))
    === 'Hàng có đúng là động cơ một chiều có thông số 500 W không?');
ca('bộ phận: hai chiều đều thành câu có–không, không nêu mã',
  cauHoiChoKhach(ch('SO_TAY_BO_PHAN', 'Hàng là bộ phận rời hay máy/hàng hoàn chỉnh? Nếu là bộ phận → xét dòng 84819021, 84819022 (hoặc nhóm riêng của bộ phận đó theo quy tắc bộ phận).')) === 'Hàng có phải là bộ phận rời (không phải hàng hoàn chỉnh) không?'
  && cauHoiChoKhach(ch('SO_TAY_BO_PHAN', 'Hàng là thiết bị hoàn chỉnh hay bộ phận rời? Nếu hoàn chỉnh → xét 84811011; nếu đúng là phụ tùng/vỏ/thân van rời thì giữ 84819029 và nêu bằng chứng.')) === 'Hàng có phải là thiết bị hoàn chỉnh (không phải bộ phận, phụ tùng rời) không?');
ca('dòng có tên: không nêu số dòng, không giảng về dòng "Loại khác"',
  cauHoiChoKhach(ch('SO_TAY_DONG8', 'Hàng có phải "Bột meslin" (dòng 11010020) không? Dòng "Loại khác" chỉ dùng khi hàng không thoả dòng cụ thể nào.')) === 'Hàng có phải là "Bột meslin" không?');
// Chữ sổ tay → chữ hỏi khách. Dẫn chiếu là lời ghi nguồn cuối vế thì bỏ; dẫn chiếu có từ chi phối đứng trước thì thay số bằng tên hàng của nhóm
// đó lấy từ biểu; không sửa được cho đúng nghĩa thì giữ nguyên chữ gốc.
const LS = (x, tuy) => lamSachCoKiem(x, tuy);
for (const [vao, mau] of [['Máy điện ảnh phóng to thu nhỏ thuộc nhóm 90.10?', /^Máy điện ảnh phóng to thu nhỏ\?$/], ['Dầu thuộc nhóm 15.09', /^Dầu thuộc ‘dầu ô liu/u], ['Các mặt hàng thuộc Chương 64', /^Các mặt hàng thuộc ‘giày/iu],
  ['Hỗn hợp của sản phẩm nhóm 40.01 với nhóm 40.02', /‘cao su tự nhiên[^’]*’ với ‘cao su tổng hợp/iu], ['Tấm, phiến, màng, lá, dải bằng plastic tự dính thuộc nhóm 39.18 hoặc 39.19', /tự dính$/u], ['Hàng có phải là vải dùng để rây sàng bột mì chuyển sang nhóm 59.11 không?', /bột mì không\?$/u],
  ['Hàng là phần vỏ quả, vỏ hạt của cacao?', /^Hàng là phần vỏ quả, vỏ hạt của cacao\?$/], ['Động cơ công suất 20.000 W, loại thông dụng', /^Động cơ công suất 20\.000 W, loại thông dụng$/],
  ['Kính hiển vi (nhóm 90.11 hoặc 90.12)', /^Kính hiển vi$/], ['Vi sinh vật nuôi cấy và các sản phẩm khác thuộc nhóm 30.02', /thuộc ‘vắc xin, độc tố, vi sinh nuôi cấy/u], ['Thuốc thuộc nhóm 30.03 hoặc 30.04', /^Thuốc thuộc ‘thuốc gồm/u],
  ['Dụng cụ bảo vệ bàn chân: bằng plastic → 39.26; bằng cao su xốp gắn trên gạc → 40.14', /^Dụng cụ bảo vệ bàn chân: bằng plastic; bằng cao su xốp gắn trên gạc$/]]) ca(`chữ hỏi khách: "${vao}"`, mau.test(chuKhach(vao)) && !conDanChieu(chuKhach(vao)), chuKhach(vao));
// Vế loại trừ, vế phủ định không bao giờ mất: số nhóm trong đó được thay bằng tên hàng, hoặc cả câu giữ nguyên.
for (const [vao, mau] of [
  ['Hàng hoá có phải là bơm chân không thuộc nhóm 84.14?', /bơm chân không thuộc ‘bơm không khí hoặc bơm chân không/u],
  ['Hàng là gọng kính và bộ phận của gọng kính không thuộc nhóm 90.04 (ví dụ kính đặc biệt bác sĩ nhãn khoa dùng để kiểm tra thị giác)?', /gọng kính không thuộc ‘kính đeo[^’]*’ \(ví dụ kính đặc biệt/u],
  ['Bìa hoặc giấy ráp; mica được bồi giấy hoặc bìa (không kể bìa hoặc giấy tráng phủ với bột mica, vẫn thuộc Chương 48)', /^Bìa hoặc giấy ráp; mica được bồi giấy hoặc bìa \(không kể bìa hoặc giấy tráng phủ với bột mica\)$/],
  ['Máy mài, máy đánh bóng, máy mài sắc dụng cụ (trừ máy mài răng thuộc 84.61)', /\(trừ máy mài răng\)$/],
  ['loại quần áo có thể vừa xếp vào các nhóm khác (trừ 61.11)', /\(trừ ‘quần áo và hàng may mặc phụ trợ dùng cho trẻ em/u],
  ['Sợi filament tổng hợp Polyamide dùng gia công lõi dây câu (loại sợi đơn monofilament dưới 67 decitex hoặc sợi multifilament Nylon chưa đóng gói bán lẻ thuộc nhóm 54.02)', /\(loại sợi đơn monofilament dưới 67 decitex hoặc sợi multifilament Nylon chưa đóng gói bán lẻ\)$/],
  ['Mặt hàng đóng gói hoặc tạo dạng nhất định như mô tả tại nhóm 31.05', /như mô tả tại ‘các mặt hàng của Chương này ở dạng viên/u],
  ['Hàng là thịt hoặc phụ phẩm dạng thịt đã được chế biến, bảo quản bằng phương pháp không nêu trong Chương này?', /bằng phương pháp không nêu trong Chương này\?$/],
  ['(Khi đã nấu, những loại da như vậy được phân loại vào nhóm 16.02)', /những loại da như vậy được phân loại vào ‘thịt/u],
]) ca(`vế loại trừ, phủ định còn nguyên: "${vao.slice(0, 60)}"`, mau.test(chuKhach(vao)) && !/\d{2}\.\d{2}/.test(chuKhach(vao)), chuKhach(vao));
// Đích của bản ghi quyết định dẫn chiếu là lời ghi nguồn (bỏ được) hay là phần mô tả hàng (phải gọi tên).
ca('dẫn chiếu tới đúng nhóm đích đứng cuối câu thì bỏ; tới nhóm khác thì gọi tên', LS('Sơn chống hà cho vỏ tàu thuộc nhóm 32.08', { dich: ['3808', '3208'] }).chu === 'Sơn chống hà cho vỏ tàu'
  && /^Loại dùng cho xe thuộc ‘xe trừ phương tiện/u.test(LS('Loại dùng cho xe thuộc Chương 87', { dich: [] }).chu) && /^Bộ phận dùng cho động cơ thuộc ‘động cơ đốt trong/u.test(LS('Bộ phận dùng cho động cơ thuộc nhóm 84.07', { dich: ['8409'] }).chu), LS('Loại dùng cho xe thuộc Chương 87', { dich: [] }));
ca('danh từ chung cần phần xác định: không bỏ dẫn chiếu đứng sau "các mặt hàng", "sản phẩm" (gọi tên, hoặc giữ nguyên bản gốc)', chuKhach('Các sản phẩm của Chương 39', { dich: ['39'] }) === 'Các sản phẩm của ‘plastic và các sản phẩm bằng plastic’'
  && ['Các mặt hàng thuộc nhóm 95.03 hoặc 95.08, hoặc xe trượt băng, xe trượt tuyết hoặc loại tương tự thuộc nhóm 95.06', 'Sản phẩm thuộc nhóm 39.18', 'Thiết bị thuộc nhóm 85.17'].every((x) => LS(x, { dich: ['9503', '9508', '9506', '3918', '8517'] }).giuGoc && chuKhach(x, { dich: ['9503', '9508', '9506', '3918', '8517'] }) === x), LS('Các sản phẩm của Chương 39', { dich: ['39'] }));
// Dẫn chiếu tới nhóm đích chỉ bỏ được khi là lời ghi nguồn đứng CUỐI vế hoặc cuối ngoặc; đứng giữa vế thì nó đang xác định món hàng: gọi tên.
ca('dẫn chiếu tới nhóm đích đứng giữa vế thì gọi tên, không bỏ', /^Vải thuộc ‘vải dệt đã được ngâm tẩm[^’]*’ dùng làm lớp lót giày, đã tráng phủ plastic$/u.test(chuKhach('Vải thuộc nhóm 59.03 dùng làm lớp lót giày, đã tráng phủ plastic', { dich: ['5903'] }))
  && chuKhach('Ruột (nhóm 42.06) đã làm sạch, ướp muối', { dich: ['4206'] }) === 'Ruột đã làm sạch, ướp muối', chuKhach('Vải thuộc nhóm 59.03 dùng làm lớp lót giày, đã tráng phủ plastic', { dich: ['5903'] }));
// Tên thay cho số phải đáng tin: tiêu đề nhiều vế mà câu chỉ chung một chữ với một vế đứng sau thì không gọi tên (85.36 không phải "đầu nối dùng cho sợi quang" với cảm biến quang).
ca('tên nhóm không đáng tin thì không gọi tên, giữ bản gốc', LS('Cảm biến quang thuộc nhóm 85.36', { dich: ['9031', '8536'] }).giuGoc === true && LS('Tủ đựng thịt (thức ăn) loại nhỏ và các đồ đạc khác thuộc Chương 94', { dich: ['7323'] }).giuGoc === true
  && /thuộc ‘vắc xin, độc tố, vi sinh nuôi cấy/u.test(chuKhach('Vi sinh vật nuôi cấy và các sản phẩm khác thuộc nhóm 30.02')), [LS('Cảm biến quang thuộc nhóm 85.36', { dich: ['9031', '8536'] }), LS('Tủ đựng thịt (thức ăn) loại nhỏ và các đồ đạc khác thuộc Chương 94', { dich: ['7323'] })]);
// Bất biến e: bỏ dẫn chiếu rồi mà câu chỉ còn lặp lại tên của chính nhóm, chương đang xét thì hàng nào của nhóm cũng trả lời Có → gọi tên nhóm kia, hoặc giữ bản gốc.
ca('bất biến e: câu chỉ còn lặp lại tên nhóm đang xét thì không được bỏ dẫn chiếu', LS('quần áo và hàng may mặc phụ trợ thuộc nhóm 39.26', { dich: ['6204', '3926'], nhom: '6204' }).giuGoc === true
  && chuKhach('quần áo và hàng may mặc phụ trợ thuộc nhóm 39.26', { dich: ['3808', '3926'], nhom: '3808' }) === 'quần áo và hàng may mặc phụ trợ'
  && chuKhach('Kẹp uốn tóc, cặp uốn tóc, cuộn uốn tóc và các loại tương tự thuộc nhóm 85.16', { dich: ['9615', '8516'], nhom: '9615' }).endsWith('thuộc ‘dụng cụ nhiệt điện làm tóc và máy sấy làm khô tay’')
  && LS('Máy chiếu hình ảnh thuộc nhóm 90.08', { dich: ['8528', '9008'], nhom: '8528' }).lyDo === 'e:lap-ten-nhom', LS('quần áo và hàng may mặc phụ trợ thuộc nhóm 39.26', { dich: ['6204', '3926'], nhom: '6204' }));
const ONG_DAI = 'Ống thép đúc liền mạch dùng cho đường ống dẫn dầu khí chịu áp lực cao, cán nóng hoặc kéo nguội, đã ren hai đầu hoặc chưa, có mặt cắt ngang hình tròn';
// Khung của kênh: tên hàng làm câu dài hơn khung mà câu gốc vốn ngắn hơn thì dùng câu gốc, không để chữ của câu bị cắt mất.
ca('câu sạch dài hơn câu gốc và không vừa khung của kênh thì giữ bản gốc', LS('Loại dùng cho máy thuộc nhóm 84.29 hoặc 84.30', { dich: [], khung: 140 }).lyDo === 'khung' && LS('Loại dùng cho máy thuộc nhóm 84.29 hoặc 84.30', { dich: [], khung: 140 }).chu === 'Loại dùng cho máy thuộc nhóm 84.29 hoặc 84.30'
  && LS('Loại dùng cho máy thuộc nhóm 84.29 hoặc 84.30', { dich: [] }).doi === true && LS('Dầu thuộc nhóm 15.09', { dich: [], khung: 140 }).doi === true && chuKhach(`${ONG_DAI} thuộc nhóm 73.04`, { dich: ['7304'], khung: 140 }) === ONG_DAI);
// Không sửa được cho đúng nghĩa thì giữ NGUYÊN chữ gốc và báo giuGoc: khoảng nhóm, chú giải có từ chi phối, mục của chú giải chi tiết, nhóm không có tên đáng tin.
for (const vao of ['Hạt và quả có dầu từ nhóm 12.01 đến nhóm 12.07', 'Sorbitol đáp ứng Chú giải 1 Chương 29', 'Xi măng của nhóm 32.14', 'Hàng hoá có phải là cloroparafin lỏng thuộc nhóm 38.24?', 'quần áo làm từ vải thuộc nhóm 56.02, 56.03, 59.03, 59.06 hoặc 59.07', 'Sợi tả ở Phần (I)(B)(4) hay sợi thường?', 'Vải tả ở đoạn (A) (2) hay vải thường?', 'Phong bì chưa dán tem bưu điện (nhóm 4…']) {
  const k = LS(vao); ca(`giữ nguyên bản gốc: "${vao.slice(0, 50)}"`, k.giuGoc === true && k.doi === false && k.chu === vao && Boolean(k.lyDo), k);
}
// Chữ thường của hàng trông giống dẫn chiếu: không đụng.
for (const vao of ['Hỗn hợp có thành phần xi măng poóc lăng', 'Phân bón có thành phần vi lượng', 'Tấm có 2 phần 3 diện tích phủ nhựa', 'Dây cáp loại (2) lõi', 'Động cơ 1905 cc, đời 2009', 'Bộ gồm (1) dao, (2) kéo', 'Máy nén dòng 2020']) ca(`không phải dẫn chiếu: "${vao}"`, chuKhach(vao) === vao && LS(vao).giuGoc === false, chuKhach(vao));
ca('chữ thường trông giống dẫn chiếu đứng cạnh một dẫn chiếu thật: chỉ dẫn chiếu thật được sửa ("thành phần xi măng", "2 phần 3", "dòng 2020")', chuKhach('Hỗn hợp có thành phần xi măng poóc lăng thuộc nhóm 25.23', { dich: ['2523'] }) === 'Hỗn hợp có thành phần xi măng poóc lăng'
  && chuKhach('Tấm có 2 phần 3 diện tích phủ nhựa thuộc nhóm 39.21', { dich: ['3921'] }) === 'Tấm có 2 phần 3 diện tích phủ nhựa' && /^Máy nén dòng 2020 thuộc ‘bơm không khí/u.test(chuKhach('Máy nén dòng 2020 thuộc nhóm 84.14', { dich: ['8414'] })),
  [chuKhach('Hỗn hợp có thành phần xi măng poóc lăng thuộc nhóm 25.23', { dich: ['2523'] }), chuKhach('Tấm có 2 phần 3 diện tích phủ nhựa thuộc nhóm 39.21', { dich: ['3921'] }), chuKhach('Máy nén dòng 2020 thuộc nhóm 84.14', { dich: ['8414'] })]);
ca('số đo và số không phải mã thì giữ, mã đứng cạnh vẫn được sửa', chuKhach('Ống dài 84.15 cm, hàm lượng 99.50 thuộc nhóm 73.04', { dich: ['7304'] }) === 'Ống dài 84.15 cm, hàm lượng 99.50' && chuKhach('Hàng là động cơ 1905 cc thuộc nhóm 84.07?', { dich: [] }).includes('1905 cc thuộc ‘động cơ đốt trong'));
ca('dấu chú thích "(SEN)", "(*)", "(1)" của biểu thì bỏ; số khác trong ngoặc là số của hàng thì giữ', chuKhach('Súp lơ (SEN) (1) hay bông cải?') === 'Súp lơ hay bông cải?' && chuKhach('Dạng uống (*) hoặc tiêm') === 'Dạng uống hoặc tiêm'
  && chuKhach('Súp lơ (1), hộp (12) cây') === 'Súp lơ, hộp (12) cây' && chuKhach('Cáp (2) lõi (SEN)') === 'Cáp (2) lõi');
{
  // Máy kiểm bất biến, thử thẳng bằng chính các câu hỏng đã ra khách ở bản trước (cặp gốc → sạch sai). Mỗi cặp phải bị bắt đúng loại lỗi.
  const HONG = [
    ['a', 'Sợi filament tổng hợp Polyamide dùng gia công lõi dây câu (loại sợi đơn monofilament dưới 67 decitex thuộc nhóm 54.02)', 'Sợi filament tổng hợp Polyamide dùng gia công lõi dây câu'],
    ['a', 'Máy mài, máy đánh bóng (trừ máy mài răng thuộc 84.61)', 'Máy mài, máy đánh bóng'],
    ['a', 'Hàng hoá có phải là bơm chân không thuộc nhóm 84.14?', 'Hàng hoá có phải là bơm chân, loại như ‘bơm không khí hoặc bơm chân không’ không?'],
    ['a', 'Hỗn hợp có thành phần xi măng poóc lăng thuộc nhóm 25.23', 'Hỗn hợp có thành măng poóc lăng'],
    ['a', 'Tấm có 2 phần 3 diện tích phủ nhựa thuộc nhóm 39.21', 'Tấm có 2 diện tích phủ nhựa'],
    ['a', 'Hàng là gọng kính không thuộc nhóm 90.04?', 'Hàng là gọng kính?'],
    ['a', 'Hàng là thịt bảo quản bằng phương pháp không nêu trong Chương này?', 'Hàng là thịt bảo quản bằng phương pháp không?'],
    ['c', 'Hàng là gọng kính và bộ phận của gọng kính không thuộc nhóm 90.04 (ví dụ kính đặc biệt)?', 'Hàng là gọng kính và bộ phận của gọng kính không (ví dụ kính đặc biệt)?'],
    ['c', 'Hàng được đóng gói hoặc tạo dạng quy định tại nhóm 31.05?', 'Hàng được đóng gói hoặc tạo dạng quy định tại?'],
    ['c', 'Mặt hàng (trừ quặng phóng xạ) đáp ứng các mô tả trong nhóm 28.44 hoặc 28.45', 'Mặt hàng (trừ quặng phóng xạ) đáp ứng các mô tả'],
    ['c', 'Hỗn hợp của sản phẩm nhóm 40.01 với nhóm 40.02', 'Hỗn hợp của sản phẩm ‘cao su tự nhiên’ với'],
    ['c', 'Chốt cài phù hợp để sử dụng chủ yếu cho xe cơ giới từ nhóm 87.01 đến 87.05', 'Chốt cài phù hợp để sử dụng chủ yếu cho xe cơ giới từ'],
    ['c', 'Các mặt hàng thuộc nhóm 95.03 hoặc 95.08, hoặc xe trượt băng', 'Các mặt hàng, hoặc xe trượt băng'],
    ['c', 'Giấy vệ sinh đã được cắt theo hình dạng bất kỳ trừ Chú giải 8, và các sản phẩm gia đình khác', 'Giấy vệ sinh đã được cắt theo hình dạng bất kỳ trừ, và các sản phẩm gia đình khác'],
    ['a', '(Khi đã nấu, những loại da như vậy được phân loại vào nhóm 16.02)', '()'],
    ['c', 'Cây muồng: hạt chưa tinh chế. (Cùi cây đã tinh chế được phân loại vào nhóm 13.02)', 'Cây muồng: hạt chưa tinh chế. (Cùi cây đã tinh chế)'],
    ['c', 'Vải thuộc nhóm 59.03 dùng làm lớp lót giày', 'Vải dùng làm lớp lót giày'],
    ['c', 'Vòi (nhóm 84.81), van bằng gốm', 'Vòi (), van bằng gốm'],
    ['c', 'Vòi thuộc nhóm 84.81, van bằng gốm', 'Vòi,, van bằng gốm'],
    ['b', 'Vitamin K6 (heading 29.21) thuộc nhóm 29.36', 'Vitamin K6 (heading 29.21)'],
    ['b', 'Thạch cao (25.20) và chế phẩm (34.07) dùng trong nha khoa', 'Thạch cao (25.20) và chế phẩm dùng trong nha khoa'],
    ['b', 'Để nhân giống (SEN), trừ gà chọi thuộc nhóm 01.05', 'Để nhân giống (SEN), trừ gà chọi'],
  ];
  const sai = HONG.map(([loai, goc, sach]) => [loai, kiemBatBien(goc, sach), sach]).filter(([loai, kq]) => !String(kq).startsWith(loai));
  ca(`máy kiểm bắt đúng loại lỗi của ${HONG.length} câu hỏng mẫu (a: mất chữ, b: còn dẫn chiếu, c: vế cụt)`, sai.length === 0, sai);
  const DUNG = [['Sơn chống hà cho vỏ tàu thuộc nhóm 32.08', 'Sơn chống hà cho vỏ tàu'], ['Kính hiển vi (nhóm 90.11 hoặc 90.12)', 'Kính hiển vi'], ['Vòi, van bằng cao su (nhóm 40.16), gốm (nhóm 69.03 hoặc 69.09), hoặc bằng thuỷ tinh', 'Vòi, van bằng cao su, gốm, hoặc bằng thuỷ tinh'],
    ['Hàng có phải là vải dùng để rây sàng bột mì chuyển sang nhóm 59.11 không?', 'Hàng có phải là vải dùng để rây sàng bột mì không?'], ['Dầu thuộc nhóm 15.09', 'Dầu thuộc ‘dầu ô liu’'], ['Súp lơ (SEN) (1) hay bông cải?', 'Súp lơ hay bông cải?'], ['Ruột (nhóm 42.06) đã làm sạch', 'Ruột đã làm sạch'], ['Vải thuộc nhóm 59.03 dùng làm lót', 'Vải thuộc ‘vải dệt đã tráng plastic’ dùng làm lót']];
  ca('máy kiểm cho qua câu sửa đúng', DUNG.every(([goc, sach]) => kiemBatBien(goc, sach) === null), DUNG.map(([goc, sach]) => kiemBatBien(goc, sach)));
  const haiCau = giuKhacDich([{ questionVi: 'Hàng có phải là "A" không?', cauGoc: 'Hàng có phải là "A thuộc nhóm 32.08" không?' }, { questionVi: 'Hàng có phải là "A" không?', cauGoc: 'Hàng có phải là "A thuộc nhóm 32.09" không?' }, { questionVi: 'Câu khác?', cauGoc: 'Câu khác thuộc nhóm 32.10?' }]);
  const cungGoc = giuKhacDich([{ questionVi: 'Hàng có phải là "A" không?', cauGoc: 'Hàng có phải là "A thuộc nhóm 32.08" không?' }, { questionVi: 'Hàng có phải là "A" không?', cauGoc: 'Hàng có phải là "A thuộc nhóm 32.08" không?' }]);
  ca('bất biến d trong một lượt trả lời: hai câu khác đích trùng chữ thì về chữ gốc, câu không trùng giữ chữ sạch; hai câu vốn trùng nhau từ chữ gốc thì giữ chữ sạch', haiCau[0].questionVi.includes('32.08') && haiCau[1].questionVi.includes('32.09') && haiCau[2].questionVi === 'Câu khác?'
    && cungGoc.every((q) => q.questionVi === 'Hàng có phải là "A" không?'), [haiCau, cungGoc].map((ds) => ds.map((q) => q.questionVi)));
  // Cùng bất biến đó ở cổng loại trừ: hai cổng khác nhóm đích trùng chữ thì dùng câu kiểu cũ có nêu nhóm; cổng không trùng vẫn là câu sạch.
  const cong = (target, dk) => ch('SO_TAY_LOAI_TRU', `Hàng có thuộc diện "${dk}" không? Nếu có → nhóm ${target.slice(0, 2)}.${target.slice(2)}; nếu không → nêu đặc điểm (trích nguyên văn hồ sơ) cho thấy hàng KHÔNG thuộc diện loại trừ này.`, { target });
  const baCong = cauHoiCacCong([cong('3208', 'Sơn chống hà cho vỏ tàu'), cong('3209', 'Sơn chống hà cho vỏ tàu'), cong('8541', 'Điốt phát quang')]);
  ca('bất biến d ở cổng: hai cổng khác đích trùng chữ thì câu nêu rõ nhóm đích; cổng không trùng giữ câu sạch', /\(Có → nhóm 32\.08; Không → vẫn xét nhóm 90\.31\.\)$/u.test(baCong[0]) && /nhóm 32\.09/u.test(baCong[1]) && baCong[0] !== baCong[1] && baCong[2] === 'Hàng có phải là "Điốt phát quang" không?'
    && new Set(cauHoiCacCong([cong('3208', 'Sơn chống hà cho vỏ tàu'), cong('3208', 'Sơn chống hà cho vỏ tàu')])).size === 1, baCong);
}
{
  // Mọi regex và mọi bước dò của phần làm sạch: 40.000 lần lặp, từng mẫu dưới 2 giây (ghi tải máy lúc đo).
  const MAU = ['thuộc nhóm 84.15, ', '(nhóm 84.15 ', 'Chú giải 1 ', 'của nhóm 40.01 với ', '(chú giải 1 ', ' ', '(1) ', '(SEN', '12.34,', 'nhóm 84.15 hoặc ', 'Phần IV ', ' như được nêu thuộc', 'máy thuộc nhóm 84.15 ', '(xem nhóm 84.15) ', 'sản phẩm thuộc nhóm 84.15 và ', 'x thuộc Chương 84 ', 'của của ', 'hoặc nhóm 84.15 ', '84.15-', '‘', '‘a’ ', 'phần xi ', 'không? ', '(SEN) ', 'A (1)'];
  const cham = [];
  for (const x of MAU) { const t0 = Date.now(); lamSachCoKiem(x.repeat(40000), { dich: ['8415'], nhom: '8415', khung: 140 }); kiemBatBien(x.repeat(40000), x.repeat(40000)); kiemBatBien(x.repeat(40000), x.repeat(40000).replace(/ ?(?:thuộc|của) nhóm \d\d\.\d\d/gu, '')); conDanChieu(x.repeat(40000)); boDauChuThich(x.repeat(40000)); const ms = Date.now() - t0; if (ms >= 2000) cham.push([x, ms]); }
  const CONG = [['SO_TAY_NGUONG', `Hàng là ${'x có thông số y (<= z) '.repeat(40000)}`], ['SO_TAY_NGUONG', `Hồ sơ ghi ${'a — trái ngưỡng <= 3 '.repeat(40000)}`], ['SO_TAY_LOAI_TRU', `Hàng có thuộc diện "${'" không? Nếu có '.repeat(40000)}`], ['SO_TAY_DONG8', `Hàng có phải "${'" (dòng 1'.repeat(40000)}`]];
  for (const [gate, questionVi] of CONG) { const t0 = Date.now(); cauHoiChoKhach({ gate, h4: '8501', questionVi, reasonVi: questionVi }); cauHoiCacCong([{ gate, h4: '8501', target: '8502', questionVi }, { gate, h4: '8501', target: '8503', questionVi }]); const ms = Date.now() - t0; if (ms >= 2000) cham.push([gate, ms]); }
  ca(`chuỗi lặp 40.000 lần: ${MAU.length + CONG.length} mẫu, mẫu nào cũng dưới 2 giây (tải máy ${os.loadavg()[0].toFixed(2)})`, cham.length === 0, cham);
}
{
  // Dấu chú thích của biểu thuế không ra khách: "Súp lơ (1) và súp lơ xanh", "Để nhân giống (SEN), trừ gà chọi". Trước đây 298 lựa chọn còn dính.
  const T = require('../lib/hs-tree.js'); const { cauChonCon } = require('../lib/so-tay-cau-hoi.js'); const RE = /\((?:SEN|\*+|\d)\)/iu; const dinh = []; let lua = 0;
  const di = (id) => { const n = T.nodeOf(id); if (!n) return; if (/^\d{4,7}$/.test(String(id)) && n.children?.length > 1) for (const o of cauChonCon(id)?.options || []) { lua += 1; if (RE.test(o)) dinh.push(o); } (n.children || []).forEach(di); };
  for (let c = 1; c <= 97; c += 1) di(String(c).padStart(2, '0'));
  ca(`dấu chú thích của biểu thuế không còn trong lựa chọn (${lua} lựa chọn)`, lua > 15000 && !dinh.length, dinh.slice(0, 5));
  ca('đánh số các ý "(1) … (2) …" thì giữ, kể cả khi câu có dẫn chiếu phải sửa', /\(1\) dao, \(2\) kéo/.test(chuKhach('Bộ gồm (1) dao, (2) kéo')) && chuKhach('Bộ gồm (1) dao, (2) kéo thuộc nhóm 82.11', { dich: ['8211'] }) === 'Bộ gồm (1) dao, (2) kéo'
    && kiemBatBien('Bộ gồm (1) dao, (2) kéo thuộc nhóm 82.11', 'Bộ gồm dao, (2) kéo') === 'a:mat-chu', [chuKhach('Bộ gồm (1) dao, (2) kéo thuộc nhóm 82.11', { dich: ['8211'] }), kiemBatBien('Bộ gồm (1) dao, (2) kéo thuộc nhóm 82.11', 'Bộ gồm dao, (2) kéo')]);
}
ca('CA NGƯỢC: cổng lạ hoặc khuôn câu lạ → giữ nguyên câu cũ',
  cauHoiChoKhach(ch('CONG_LA', 'Câu lạ?')) === 'Câu lạ?' && cauHoiChoKhach(ch('SO_TAY_LOAI_TRU', 'Khuôn khác?')) === 'Khuôn khác?');

{
  // ═══ CỔNG MÁY (#3229) ═══ Quét CẢ data/so-tay qua đúng hàm mà các kênh gửi khách dùng (chuBanGhiSoTay trên bản ghi thật), rồi qua từng kênh thật.
  // Máy dò dưới đây là của riêng tệp kiểm, không mượn máy kiểm trong lib: máy kiểm trong lib hỏng thì cổng này vẫn bắt.
  // Câu không sửa được cho đúng nghĩa thì giữ NGUYÊN BẢN GỐC và được đếm; các con số TRAN_* là TRẦN đo được lúc viết, chỉ được giảm.
  const TRAN_GIU_GOC = 353; //       bản ghi sổ tay giữ nguyên bản gốc (trên 8.949 bản ghi)
  const TRAN_QUA_KHUNG_CONG = 243; // bản ghi loại trừ mà câu sạch dài quá khung 120 ký tự của cổng nên cổng dùng câu gốc
  const TRAN_QUA_KHUNG_390 = 3; //    như trên, khung 390 ký tự của câu phân biệt nhóm
  const TRAN_CONG_KIEU_CU = 36; //   câu cổng phải nêu nhóm đích như trước vì hai cổng khác đích trùng chữ
  const TRAN_API_VE_GOC = 1; //      câu của /api/so-tay-questions quay về chữ gốc vì trùng chữ với câu khác trong cùng lượt
  const TRAN_DONG_GIU_GOC = 35; //   câu có/không về một dòng biểu còn dẫn số (trên các phân nhóm có dòng mang dấu chú thích hoặc dẫn số)
  const { loadSoTay } = require('../lib/so-tay-gates.js'); const H = require('../lib/hoi-theo-so-tay.js'); const HD = require('../lib/hop-dong-cau-hoi.js'); const T = require('../lib/hs-tree.js');
  const gon = (s) => String(s || '').normalize('NFC').replace(/\s+/gu, ' ').trim();
  const cat = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
  const boTen = (chu) => chu.replace(/‘[^’]*(?:’|…|$)/gu, 'X'); // tên hàng thay cho số nằm trong ‘…’
  const DON_VI = '(?:mm|cm|dm|m|km|kg|g|mg|w|kw|v|kv|l|ml|cc|\\u0025|°|độ|lần|micron|decitex|tex|μm|psi|bar|inch)(?![\\p{L}])';
  // b — dấu vết dẫn chiếu biểu thuế còn trong câu.
  const RE_DAN_TU = /(?<![\p{L}])(?:phân nhóm|nhóm|chương|chú giải)\s*(?:\d|[IVX]+(?![\p{L}]))|(?<![\p{L}])Phần\s+[IVX]+(?![\p{L}])|\((?:SEN|\*+)\)/iu;
  const RE_MA = new RegExp(`(?<![\\d.,])(\\d{2})\\.(\\d{2})(?:\\.\\d{2}){0,2}(?![\\d]|[.,]\\d)(?!\\s*${DON_VI})`, 'giu');
  const conDan = (chu) => RE_DAN_TU.test(chu) || [...chu.matchAll(RE_MA)].some((m) => T.nodeOf(m[1] + m[2]));
  // a — chữ nội dung của câu gốc còn đủ, đúng thứ tự. Chỉ được vắng: số mã, chữ gọi dẫn chiếu, từ nối dẫn tới dẫn chiếu. Câu bị kênh cắt "…" thì so phần đầu chung.
  const BO_DUOC = new Set('nhóm phân chương phần chú giải mục mã hs heading dòng sen các này thuộc của về trong theo tại ở vào sang xem vẫn cũng đều sẽ đã thường được loại xếp chuyển đưa dẫn nêu hoặc hay và đến tới từ ví dụ như là có thể'.split(' '));
  const tuNoiDung = (chu) => (boTen(gon(chu)).toLowerCase().replace(/chú giải (?:chi tiết|tổng quát)/gu, 'chú giải').match(/\p{L}[\p{L}\p{M}]*|\d+(?:[.,]\d+)*/gu) || []).filter((w) => !BO_DUOC.has(w) && !/^\d/.test(w) && !/^[ivx]+$/u.test(w) && w.length > 1);
  const matChu = (goc, sach) => { const a = tuNoiDung(goc); const b = tuNoiDung(sach); const n = /…/u.test(sach) || /…/u.test(goc) ? Math.min(a.length, b.length) - 2 : Math.max(a.length, b.length); for (let i = 0; i < n; i += 1) if (a[i] !== b[i]) return true; return false; };
  // Ngoặc mang vế loại trừ ("(trừ …)", "(không kể …)") không được mất.
  const RE_TRU = /(?<![\p{L}])(?:ngoại trừ|loại trừ|trừ|không|chưa|ngoài)(?![\p{L}])/iu;
  const ngoacTru = (chu) => [...boTen(gon(chu)).matchAll(/\(([^()]*)\)/gu)].filter((m) => RE_TRU.test(m[1])).length;
  // c — vế kết thúc bằng từ chức năng trong khi ở câu gốc sau từ đó còn chữ: đếm theo (từ, dấu ngắt vế đứng sau), câu sạch không được nhiều hơn câu gốc.
  const NOI = ['không', 'trừ', 'hoặc', 'và', 'với', 'lần lượt', 'tại', 'ở', 'của', 'theo', 'sang', 'vào', 'từ', 'đến', 'trong', 'như', 'hay', 'là', 'cho', 'bằng', 'nêu', 'ghi', 'xem', 'gồm', 'kể cả', 'thuộc', 'dẫn sang', 'nhắc đến', 'đề cập', 'quy định', 'phân loại', 'xếp', 'đáp ứng', 'mô tả', 'ngoài', 'chưa', 'nhưng', 'mà', 'khi', 'nếu', 'do', 'vì'];
  const RE_CUOI = new RegExp(`(?<![\\p{L}])(${NOI.join('|')})\\s*([,;:()]|[?.…"”]*$)`, 'giu');
  const GHEP = /(?:da thuộc|điện từ|ghi từ|bằng từ|đầu từ|băng từ|đĩa từ|thẻ từ|khóa từ|nhiễm từ|chân không|hàng không|tương tự như|thuộc da|chưa thuộc|đã thuộc|lực từ|có hoặc không|đã hoặc chưa|hay không|hoặc không|hoặc chưa|như vậy|như thế|như trên|ở trên|ở trong|bên trong|bên ngoài|phía trong|trở lên|trở xuống|khác với)$/iu;
  const demCuoi = (chu) => { const d = new Map(); const t = boTen(gon(chu)); for (const m of t.matchAll(RE_CUOI)) { if (GHEP.test(t.slice(0, m.index + m[1].length))) continue; const k = `${m[1].toLowerCase()}${m[2][0] && ',;:()'.includes(m[2][0]) ? m[2][0] : '$'}`; d.set(k, (d.get(k) || 0) + 1); } return d; };
  const veCut = (goc, sach) => { const g = demCuoi(goc); return [...demCuoi(sach)].filter(([k, n]) => n > (g.get(k) || 0)).map(([k]) => k); };
  const HONG = /\(\s*\)|"\s*"|‘\s*’|[,;]\s*[,;]|\(\s*[,;]/u;
  // e — câu đã bỏ dẫn chiếu (không gọi tên) không được chỉ còn lặp lại tên nhóm, chương của chính sổ tay đó.
  const tuTen = (ma) => new Set(String(T.nodeOf(ma)?.tenVi || '').toLowerCase().replace(/\([^()]*\)/gu, ' ').replace(/(?<![\p{L}])(?:ngoại trừ|trừ|không kể)(?![\p{L}])[^;]*/gu, ' ').match(/\p{L}+/gu) || []);
  const NEN = new Set('hàng hoá hóa mặt sản phẩm vật dụng cụ thiết bị đồ các những khác và hoặc có phải món này được thuộc của là'.split(' '));
  const lapTen = (h4, chu) => { const tu = (chu.toLowerCase().replace(/\s*không\s*\?\s*$/u, '').match(/\p{L}+|\d+/gu) || []).filter((w) => w.length > 1 && !NEN.has(w)); const a = tuTen(h4); const b = tuTen(h4.slice(0, 2)); return tu.length > 0 && tu.every((w) => a.has(w) || b.has(w)); };
  const viPham = { a: [], b: [], c: [], d: [], e: [], ngoac: [] };
  const soViPham = () => Object.values(viPham).reduce((t, v) => t + v.length, 0);
  /** Một cặp (gốc, chữ gửi khách) của bất kỳ kênh nào: chữ khác gốc thì phải qua đủ a, b, c. Trả true khi câu còn dẫn chiếu vì giữ nguyên bản gốc. */
  const xetCap = (id, goc, chu) => {
    if (chu === goc) return conDan(goc);
    if (conDan(chu)) viPham.b.push([id, chu]);
    if (matChu(goc, chu)) viPham.a.push([id, chu]);
    if (ngoacTru(chu) !== ngoacTru(goc) && !/…/u.test(chu)) viPham.ngoac.push([id, chu]);
    if (veCut(goc, chu).length || (HONG.test(chu) && !HONG.test(goc))) viPham.c.push([id, veCut(goc, chu), chu]);
    return false;
  };
  // ── 1. Từng bản ghi sổ tay ──
  const giu = []; const bang = new Map(); const dem = { tong: 0, doi: 0, coDan: 0, ngoacTruCoDan: 0 };
  const soTay = new Map(fs.readdirSync('data/so-tay').filter((x) => /^\d{4}\.json$/.test(x)).map((f) => f.slice(0, 4)).sort().map((h4) => [h4, loadSoTay(h4)]).filter(([, s]) => s));
  for (const [h4, s] of soTay) {
    const trong = [];
    const xet = (x, truong, id, dich) => {
      if (!x || !x[truong]) return; dem.tong += 1; const goc = gon(x[truong]); const k = chuBanGhiSoTay(s, x, truong);
      const r = { id, goc, chu: k.chu, giuGoc: Boolean(k.giuGoc), lyDo: k.lyDo || '', dich: String(dich), truong }; bang.set(id, r); trong.push(r);
      if (conDan(goc)) { dem.coDan += 1; if (ngoacTru(goc)) dem.ngoacTruCoDan += 1; }
      if (r.chu !== goc) dem.doi += 1;
      xetCap(id, goc, r.chu);
      if (r.giuGoc && r.chu !== goc) viPham.a.push([id, 'báo giữ nguyên bản gốc mà chữ khác gốc']);
      if (!r.giuGoc && r.chu !== goc && !r.chu.includes('‘') && lapTen(h4, r.chu)) viPham.e.push([id, r.chu]);
      if (r.giuGoc) giu.push(r);
    };
    (s.phanBiet || []).forEach((x, i) => xet(x, 'hoi', `${h4}#pb${i}`, [x.neuCo, x.neuKhong]));
    (s.loaiTru || []).forEach((x, i) => xet(x, 'dieuKien', `${h4}#lt${i}`, [x.sangNhom]));
    // d — trong một sổ tay, hai bản ghi khác đích không được trùng chữ do việc làm sạch gây ra.
    const theo = new Map(); for (const r of trong) { const kk = `${r.truong}|${r.chu.toLowerCase()}`; theo.set(kk, [...(theo.get(kk) || []), r]); }
    for (const nh of theo.values()) if (new Set(nh.map((r) => r.dich)).size > 1 && new Set(nh.map((r) => r.goc.toLowerCase())).size > 1) viPham.d.push(nh.map((r) => r.id));
  }
  ca(`cổng máy, sổ tay: ${dem.tong} bản ghi (${dem.coDan} câu có dẫn chiếu, ${dem.ngoacTruCoDan} câu có ngoặc loại trừ), ${dem.doi} câu được sửa, vi phạm bất biến a, b, c, d, e và mất ngoặc loại trừ = 0`,
    dem.tong > 8500 && dem.coDan > 1500 && dem.ngoacTruCoDan > 100 && dem.doi > 1000 && soViPham() === 0, Object.fromEntries(Object.entries(viPham).map(([k, v]) => [k, v.slice(0, 3)])));
  const theoLyDo = new Map(); for (const r of giu) theoLyDo.set(r.lyDo, [...(theoLyDo.get(r.lyDo) || []), r.id]);
  for (const [lyDo, ids] of theoLyDo) console.log(`  giữ nguyên bản gốc, lý do ${lyDo}: ${ids.length} bản ghi — ${ids.join(' ')}`);
  ca(`cổng máy, sổ tay: ${giu.length} bản ghi giữ nguyên bản gốc (trần ${TRAN_GIU_GOC}, chỉ được giảm)`, giu.length <= TRAN_GIU_GOC && giu.every((r) => r.chu === r.goc && r.lyDo), giu.length);
  const B = (id) => bang.get(id) || {};
  ca('cổng máy, các ca đã hỏng ở bản trước: 39.16 và 54.02 không còn trùng chữ và còn đủ ngoặc; "bơm chân không" còn nguyên; vế phủ định, vế loại trừ còn đủ',
    B('3916#lt1').chu !== B('5402#lt8').chu && /\(loại sợi đơn monofilament dưới 67 decitex[^()]*\)$/u.test(B('3916#lt1').chu) && /\(loại sợi đơn monofilament bằng plastic[^()]*trên 1 mm\)$/u.test(B('5402#lt8').chu)
    && [B('9012#pb0'), B('9033#pb3')].every((r) => /bơm chân không thuộc ‘bơm không khí hoặc bơm chân không/u.test(r.chu)) && B('0206#pb1').chu === B('0206#pb1').goc && /không nêu trong Chương này\?$/u.test(B('0206#pb1').chu)
    && /\(không kể bìa hoặc giấy tráng phủ với bột mica\)$/u.test(B('4811#lt13').chu) && /gọng kính không thuộc ‘kính đeo[^’]*’ \(ví dụ/u.test(B('9003#pb0').chu) && /những loại da như vậy được phân loại vào ‘thịt/u.test(B('4102#lt3').chu)
    && B('8714#lt1').giuGoc === true && B('6204#lt6').giuGoc === true && B('3808#lt5').lyDo === 'd:trung-khac-dich' && B('3808#lt5').chu !== B('3808#lt6').chu,
    ['3916#lt1', '5402#lt8', '9012#pb0', '0206#pb1', '4811#lt13', '9003#pb0', '4102#lt3', '8714#lt1', '6204#lt6', '3808#lt5'].map((id) => [id, B(id).chu, B(id).lyDo]));
  // ── 2. Kênh thật. Mỗi câu kênh gửi ra phải đúng là câu đã kiểm ở bước 1 đặt vào khuôn của kênh (kênh không sửa thêm chữ), hoặc câu gốc. ──
  const nhomTrong = (v) => [...new Set(String(Array.isArray(v) ? v.join(' ') : v || '').match(/\d{2}\.?\d{2}/g) || [])].map((x) => x.replace(/\D/g, '').slice(0, 4));
  const vuaKhung = (r, n) => (r.chu.length > n && r.chu.length > r.goc.length ? r.goc : r.chu); // tên hàng làm câu dài quá khung của kênh thì kênh dùng câu gốc
  const dangCau = (r, n1, n2) => (r.truong === 'hoi' ? [cat(vuaKhung(r, n1), n1), cat(r.goc, n1)] : [`Hàng có phải là "${cat(vuaKhung(r, n2), n2)}" không?`, `Hàng có phải là "${cat(r.goc, n2)}" không?`]);
  const theoNhom = new Map(); for (const r of bang.values()) { const h = r.id.slice(0, 4); theoNhom.set(h, [...(theoNhom.get(h) || []), r]); }
  const dangCua = (hs, n1, n2) => { const sach = new Set(); const goc = new Set(); for (const h of hs) for (const r of theoNhom.get(h) || []) { const [a, b] = dangCau(r, n1, n2); sach.add(a); goc.add(b); } return { sach, goc }; };
  const chuTrung = (chu) => chu.toLowerCase().replace(/[^\p{L}\p{N}‘’]+/gu, ' ').trim(); // hai câu chỉ khác dấu câu thì khách đọc như một câu
  const quaKhung = (n, truong) => [...bang.values()].filter((r) => r.truong === truong && vuaKhung(r, n) !== r.chu).map((r) => r.id);
  // 2a. POST /api/so-tay-questions: cauPhanBietUngVien + ganHopDongSoTay cho mọi cặp (nhóm, nhóm đích) của sổ tay, và các cửa sổ phân nhóm cùng nhóm.
  const api = { goi: 0, cau: 0, coDan: 0, veGoc: [], la: [], trung: [], pn: 0, pnThieu: [] };
  for (const [h4, s] of soTay) {
    const doi = new Set(); for (const x of s.phanBiet || []) for (const b of [...nhomTrong(x.neuCo), ...nhomTrong(x.neuKhong)]) if (b !== h4) doi.add(b);
    for (const x of s.loaiTru || []) for (const b of nhomTrong(x.sangNhom)) if (b !== h4) doi.add(b);
    for (const b of doi) {
      const tho = HD.cauPhanBietUngVien({ ungVien: [h4, b], productText: '' }).questions; const ra = HD.ganHopDongSoTay({ questions: tho }, { code: h4 }).questions; api.goi += 1;
      const { sach, goc } = dangCua([h4, b], 420, 390);
      for (const q of ra) {
        api.cau += 1;
        if ('cauGoc' in q || /^Hàng có phải là "\s*" không\?$/u.test(q.questionVi)) api.la.push([`${h4}|${b}`, q.key, 'lộ cauGoc hoặc ngoặc kép rỗng']);
        if (!String(q.key).startsWith('phan_biet_')) continue;
        if (conDan(q.questionVi)) api.coDan += 1;
        if (!sach.has(q.questionVi)) (goc.has(q.questionVi) ? api.veGoc : api.la).push([`${h4}|${b}`, q.key, q.questionVi.slice(0, 200)]);
      }
      const theo = new Map(); for (const q of tho) theo.set(chuTrung(q.questionVi), [...(theo.get(chuTrung(q.questionVi)) || []), q]);
      for (const nh of theo.values()) if (new Set(nh.map((q) => q.key)).size > 1 && new Set(nh.map((q) => chuTrung(q.cauGoc || q.questionVi))).size > 1) api.trung.push([`${h4}|${b}`, nh.map((q) => q.key)]);
    }
    const pn6 = H.phanNhomCua(h4).map((o) => o.hs6);
    for (let i = 0; i + 1 < pn6.length; i += 4) {
      const uv = pn6.slice(i, i + 5); if (uv.length < 2) continue;
      for (const q of HD.ganHopDongSoTay({ questions: HD.cauPhanBietUngVien({ ungVien: uv, productText: '' }).questions }, { code: h4 }).questions) {
        if (!String(q.key).startsWith('phan_nhom_')) continue; api.pn += 1;
        const thieu = (q.options || []).filter((o) => o !== 'Chưa rõ' && !q.questionVi.includes(o.replace(/…$/u, '')));
        if (thieu.length) api.pnThieu.push([q.key, q.questionVi.slice(0, 160), thieu]);
      }
    }
  }
  ca(`cổng máy, kênh /api/so-tay-questions: ${api.goi} lượt gọi, ${api.cau} câu (${api.coDan} câu còn dẫn chiếu vì giữ bản gốc); câu lạ = 0, câu trùng chữ khác khoá do làm sạch = 0, ${api.veGoc.length} câu quay về chữ gốc trong lượt (trần ${TRAN_API_VE_GOC}); ${api.pn} câu chọn phân nhóm đều nêu đủ lựa chọn của mình`,
    api.goi > 6000 && api.cau > 8000 && !api.la.length && !api.trung.length && api.veGoc.length <= TRAN_API_VE_GOC && api.pn > 1500 && !api.pnThieu.length, { la: api.la.slice(0, 3), trung: api.trung.slice(0, 3), veGoc: api.veGoc.slice(0, 3), pnThieu: api.pnThieu.slice(0, 3) });
  // 2b. Cổng loại trừ: dựng đúng câu mà cổng dựng (soTayGates) cho mọi dòng loại trừ có nhóm đích, rồi qua cauHoiCacCong (hàm mà cauHoiSoTay và động cơ dùng).
  const cong = { cau: 0, coDan: 0, lot: [], giuCu: [], la: [], kieuCu: [], trung: [] };
  for (const [h4, s] of soTay) {
    const nhomDich = [...new Set((s.loaiTru || []).flatMap((it) => String(it.sangNhom).split(/[|,;\s]+/).map((c) => c.replace(/\D/g, '').slice(0, 4))).filter((c) => c.length === 4 && c !== h4))];
    if (!nhomDich.length) continue;
    const chs = (soTayGates({ hs: `${h4}00`, productText: 'hàng', pool: nhomDich.map((c) => ({ h4: c, from: 'test' })) }, { loaiTruRequire: 'pool', dong8: false }).challenges || []).filter((c) => c.gate === 'SO_TAY_LOAI_TRU');
    const cau = cauHoiCacCong(chs); const { sach } = dangCua([h4], 120, 120); const theo = new Map();
    chs.forEach((c, i) => {
      cong.cau += 1; const q = cau[i]; if (conDan(q)) cong.coDan += 1;
      if (/trích nguyên văn hồ sơ|nêu bằng chứng|KHÔNG thuộc diện loại trừ/u.test(q)) cong.lot.push(`${h4}: ${q.slice(0, 160)}`);
      if (q === c.questionVi) cong.giuCu.push(`${h4}: ${q.slice(0, 160)}`);
      if (/ \(Có → nhóm [^)]*; Không → vẫn xét nhóm [^)]*\)$/u.test(q)) cong.kieuCu.push(`${h4}>${c.target}`); else if (!sach.has(q)) cong.la.push([h4, q.slice(0, 200)]);
      theo.set(q, [...(theo.get(q) || []), c.target]);
    });
    for (const [q, d] of theo) if (new Set(d).size > 1) cong.trung.push([h4, q.slice(0, 120), d]);
  }
  const quaKhungCong = quaKhung(120, 'dieuKien');
  console.log(`  cổng loại trừ dùng câu gốc vì câu sạch dài quá khung 120 ký tự: ${quaKhungCong.length} bản ghi — ${quaKhungCong.join(' ')}`);
  console.log(`  cổng loại trừ phải nêu nhóm đích như trước (hai cổng khác đích trùng chữ): ${cong.kieuCu.length} câu — ${cong.kieuCu.join(' ')}`);
  ca(`cổng máy, kênh cổng loại trừ: ${cong.cau} câu của sổ tay thật đều đổi được sang câu khách trả lời được (${cong.coDan} câu còn dẫn chiếu vì giữ bản gốc); chữ nội bộ = 0, câu lạ = 0, hai cổng khác đích trùng chữ = 0; ${cong.kieuCu.length} câu nêu nhóm đích như trước (trần ${TRAN_CONG_KIEU_CU}); ${quaKhungCong.length} bản ghi quá khung (trần ${TRAN_QUA_KHUNG_CONG})`,
    cong.cau > 5000 && !cong.lot.length && !cong.giuCu.length && !cong.la.length && !cong.trung.length && cong.kieuCu.length <= TRAN_CONG_KIEU_CU && quaKhungCong.length <= TRAN_QUA_KHUNG_CONG && quaKhung(390, 'dieuKien').length + quaKhung(420, 'hoi').length <= TRAN_QUA_KHUNG_390,
    { lot: cong.lot.slice(0, 3), giuCu: cong.giuCu.slice(0, 3), la: cong.la.slice(0, 3), trung: cong.trung.slice(0, 3), kieuCu: cong.kieuCu.length, quaKhung: [quaKhungCong.length, quaKhung(390, 'dieuKien').length, quaKhung(420, 'hoi').length] });
  // 2c. Câu phân biệt nhóm của /api/classify (cauPhanBietNhom): gọi hàm thật cho từng bản ghi có nhóm đích; mô tả hàng = chính chữ bản ghi để qua bộ lọc lạc đề.
  const pbn = { goi: 0, cau: 0, la: [], veGoc: [], trung: [] };
  for (const [h4, s] of soTay) {
    const goi = (moTa, dich) => {
      for (const b of new Set(dich)) {
        if (b === h4 || b.length !== 4) continue; pbn.goi += 1; const qs = H.cauPhanBietNhom(h4, [h4, b], moTa, {}); const { sach, goc } = dangCua([h4, b], 420, 390);
        for (const q of qs) { pbn.cau += 1; if (!sach.has(q.questionVi)) (goc.has(q.questionVi) ? pbn.veGoc : pbn.la).push([`${h4}>${b}`, q.key, q.questionVi.slice(0, 160)]); }
        const theo = new Map(); for (const q of qs) theo.set(chuTrung(q.questionVi), [...(theo.get(chuTrung(q.questionVi)) || []), q]);
        for (const nh of theo.values()) if (nh.length > 1 && new Set(nh.map((q) => chuTrung(q.cauGoc))).size > 1) pbn.trung.push([`${h4}>${b}`, nh.map((q) => q.key)]);
      }
    };
    (s.phanBiet || []).forEach((x) => { if (x.hoi) goi(x.hoi, [...nhomTrong(x.neuCo), ...nhomTrong(x.neuKhong)]); });
    (s.loaiTru || []).forEach((x) => { if (x.dieuKien) goi(x.dieuKien, nhomTrong(x.sangNhom)); });
  }
  ca(`cổng máy, kênh câu phân biệt nhóm của /api/classify: ${pbn.goi} lượt gọi, ${pbn.cau} câu; câu lạ = 0, câu trùng chữ khác đích do làm sạch = 0, câu quay về chữ gốc trong lượt = ${pbn.veGoc.length}`,
    pbn.goi > 10000 && pbn.cau > 10000 && !pbn.la.length && !pbn.trung.length && !pbn.veGoc.length, { la: pbn.la.slice(0, 3), trung: pbn.trung.slice(0, 3), veGoc: pbn.veGoc.slice(0, 3) });
  // 2d. Câu có/không về MỘT dòng biểu (cauDong8): mọi phân nhóm có dòng mang dấu chú thích hoặc dẫn số. Cặp (cauGoc, questionVi) của chính kênh qua cùng máy dò.
  const dong = { pn: 0, cau: 0, doi: 0, giu: [], trung: [] }; const truoc = soViPham();
  const laCua = (id) => { const n = T.nodeOf(id); return n?.children?.length ? n.children.flatMap(laCua) : [n]; };
  for (const [h4] of soTay) for (const p of H.phanNhomCua(h4).map((o) => o.hs6)) {
    if (!laCua(p).some((n) => n && conDan(String(n.tenVi || '')))) continue; dong.pn += 1;
    const qs = H.cauDong8({ h4, maXet: p, text: '', ghiPn6: [] }).filter((q) => q.cauGoc); const theo = new Map();
    for (const q of qs) { dong.cau += 1; if (q.questionVi !== q.cauGoc) dong.doi += 1; if (xetCap(`${p}|${q.key}`, gon(q.cauGoc), q.questionVi)) dong.giu.push(q.key); theo.set(chuTrung(q.questionVi), [...(theo.get(chuTrung(q.questionVi)) || []), q]); }
    for (const nh of theo.values()) if (nh.length > 1 && new Set(nh.map((q) => chuTrung(q.cauGoc))).size > 1) dong.trung.push(nh.map((q) => q.key)); // hai dòng khác nhau trùng chữ sau khi làm sạch
  }
  console.log(`  câu có/không về một dòng biểu giữ nguyên bản gốc (còn dẫn số): ${dong.giu.length} câu — ${dong.giu.join(' ')}`);
  ca(`cổng máy, kênh câu có/không về một dòng biểu: ${dong.pn} phân nhóm, ${dong.cau} câu, ${dong.doi} câu được sửa, vi phạm a, b, c = 0, hai dòng khác nhau trùng chữ do làm sạch = ${dong.trung.length}; ${dong.giu.length} câu giữ nguyên bản gốc (trần ${TRAN_DONG_GIU_GOC})`,
    dong.pn > 700 && dong.cau > 200 && dong.doi > 100 && soViPham() === truoc && !dong.trung.length && dong.giu.length <= TRAN_DONG_GIU_GOC, Object.fromEntries(Object.entries(viPham).map(([k, v]) => [k, v.slice(0, 3)])));
}

// Đầu-cuối: câu ra khách của ca cảm biến quang không còn chữ nội bộ; câu cho mô hình vẫn y như cũ.
const text = 'cảm biến quang e3sct11, điện áp 26v, nhận biết vật';
const noiBo = soTayGates({ hs: '90314990', productText: text }).challenges.filter((c) => c.gate === 'SO_TAY_LOAI_TRU');
const khach = cauHoiSoTay({ code: '90314990', productText: text, facts: {} }).questions.filter((q) => q.loai === 'CONG');
ca('ca cảm biến quang: có câu loại trừ ra khách và không câu nào mang chữ nội bộ', noiBo.length > 0 && khach.length > 0 && !khach.some((q) => NOI_BO.test(q.questionVi)), khach.map((q) => q.questionVi));
ca('câu cho mô hình giải trình giữ nguyên (không đổi prompt vòng 2)', noiBo.every((c) => /trích nguyên văn hồ sơ/u.test(c.questionVi)));
// Mã mà câu trả lời phân định đi kèm câu ở ungVienPhanBiet: mã đang xét và nhóm, phân nhóm đích; "8501.10" là phân nhóm 850110, không phải nhóm 01.10.
const dongCo = cauHoiSoTay({ code: '85014019', productText: 'Động cơ xoay chiều một pha 20 W', facts: {} }).questions.filter((q) => q.loai === 'CONG');
ca('câu cổng mang đúng mã đích: cảm biến quang → 9032, 8536; động cơ 20 W → 850110, 850140 (không có "0110", "0140")', JSON.stringify(khach.map((q) => q.ungVienPhanBiet)) === JSON.stringify([['90314990', '9032'], ['90314990', '8536']])
  && JSON.stringify(dongCo.map((q) => q.ungVienPhanBiet)) === JSON.stringify([['85014019', '850110', '850140']]) && dongCo[0].questionVi === 'Hàng có đúng là động cơ có thông số 20 W không?', [khach, dongCo].map((ds) => ds.map((q) => [q.questionVi, q.ungVienPhanBiet])));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
