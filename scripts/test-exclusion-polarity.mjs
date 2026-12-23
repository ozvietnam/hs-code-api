// "trừ <vật liệu>" trong nhãn dòng biểu thuế (06/10/2026): bắt mâu thuẫn cứng + KHÔNG bắt nhầm mã đúng
// trên toàn bộ tờ khai thật (đo lúc viết: 0/5.152 — test đỏ nếu dữ liệu/quy tắc đổi làm bắt nhầm).
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { checkPolarity, exclusionConflicts } = require('../lib/subheading-check');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };
check('"trừ plastic" + nhựa PLA → mâu thuẫn', !checkPolarity('95030050', 'đồ chơi in 3D chất liệu nhựa PLA').ok);
check('"trừ plastic" + 塑料 → mâu thuẫn', !checkPolarity('95030050', '材质: 塑料').ok);
check('"trừ plastic" + gỗ → không mâu thuẫn', checkPolarity('95030050', 'đồ chơi xếp hình bằng gỗ').ok);
check('"trừ <loại hàng>" không áp (đi-ốt)', exclusionConflicts('85411000', 'Đi ốt dán ES1J 1000V').length === 0);
const gold = readFileSync(new URL('../data/oz-gold-final.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const fp = gold.filter((g) => { const hs = String(g.hsCode).replace(/\D/g, ''); return hs.length === 8 && [g.sampleDesc, g.tenHang].some((t) => t && exclusionConflicts(hs, t).length); });
check(`tờ khai thật: mã ĐÚNG không bị "trừ X" bắt nhầm (${fp.length}/${gold.length})`, fp.length === 0, JSON.stringify(fp.slice(0, 3).map((g) => [g.hsCode, String(g.sampleDesc).slice(0, 60)])));
// Dòng nói ngược lời khách, đọc cả các dòng cha (lib/dong-nguoc-loi-khach.js). Ca đầu là lượt đo máy thật 23/12/2026.
const { dongNguocLoiKhach } = require('../lib/dong-nguoc-loi-khach');
for (const [ma, cau, sang] of [
  ['26011290', 'Quặng sắt chưa qua nung kết có thành phần chính là khoáng Goethite, cỡ hạt không quá 15 cm', '26011190'],
  ['26011290', 'Quặng sắt chưa nung kết - có phải kiểm dịch không?', '26011190'],
  ['26011290', 'Chưa nung kết (chứng từ từ TQ?)', '26011190'],
  ['26011290', 'Quặng sắt chưa tuyển chưa nung kết, giao 1.000 tấn', '26011190'],
  ['84212122', 'Bình lọc nước 1.000 lít/giờ quay tay', '84212123'],
  ['84212122', 'Bình lọc nước ko dùng điện', '84212123'],
  ['26011290', 'Quặng sắt không phải loại đã nung kết', '26011190'],
  ['26011290', 'Quặng sắt. Nung kết: không', '26011190'],
  ['26011290', 'Quặng sắt đã nghiền chưa nung kết', '26011190'],
  ['69072123', 'Gạch chưa qua tráng men', '69072121'],
]) {
  const k = dongNguocLoiKhach(ma, cau);
  check(`dòng ngược lời khách: ${ma} "${cau.slice(0, 40)}" → ${sang}`, k?.sang === sang, JSON.stringify(k));
}
for (const [ma, cau, vi] of [
  ['26011290', 'Quặng sắt đã nung kết', 'thuận chiều'],
  ['26011290', 'Quặng sắt cỡ hạt dưới 10 mm', 'khách không nói'],
  ['26011290', 'Quặng sắt gồm phần đã nung kết và phần chưa nung kết', 'nói cả hai chiều'],
  ['84212123', 'Bình lọc nước vỏ thép không gỉ', '"không gỉ" không phải phủ định'],
  ['73181510', 'Bu lông thép có ren', 'không có cặp ngược'],
  ['84149041', 'Cánh gạt cacbon của máy bơm hút chân không hoạt động bằng điện', '"chân không" không phải phủ định'],
  ['73239110', 'Chảo bằng gang đúc chưa tráng men', 'chữ "chưa" nằm giữa cụm'],
  ['', 'gì đó', 'mã rỗng'],
  ['84212123', 'Đèn LED không dùng pin', '"không dùng pin" là phủ định'],
  ['84212123', 'Bình lọc nước không có động cơ điện', '"không có động cơ điện" là phủ định'],
  ['84212123', 'Bình lọc nước không motor, vận hành cơ học', '"không motor" là phủ định'],
  ['84212122', 'Bình lọc nước loại điện phân không có motor', 'không có motor chưa phải là không dùng điện'],
  ['84212122', 'Bình lọc nước dùng điện, van xả vận hành bằng tay', 'khách nói cả điện lẫn tay'],
  ['84212122', 'Bình lọc nước có hoặc không hoạt động bằng điện', 'khách để ngỏ "có hoặc không"'],
  ['26011290', 'Quặng sắt đã hoặc chưa nung kết', 'khách để ngỏ "đã hoặc chưa"'],
  ['26011290', 'Quặng sắt chưa tuyển đã nung kết', 'chữ "đã" đứng gần cụm hơn chữ "chưa"'],
  ['18063200', 'Sô cô la có hạnh nhân', '"hạnh nhân" không phải "nhân"'],
  ['29012100', 'Khí ethylene có model no 123', '"no" là số hiệu'],
  ['70099100', 'Kính gương chưa có khung', '"chưa có" là phủ định'],
  // Chữ phủ định của điều KHÁC đứng trước (mac-agy vòng 2): chỉ chữ đứng liền cụm mới nói về cụm đó.
  ['19053120', 'Bánh quy không đường chứa ca cao', '"không đường" không phải "không ca cao"'],
  ['19012020', 'Bột làm bánh không đường chứa ca cao', '"không đường" không phải "không ca cao"'],
  ['69072123', 'Gạch gốm không thấm nước tráng men', '"không thấm nước" không phải "không tráng men"'],
  ['08013200', 'Hạt điều không muối bóc vỏ', '"không muối" không phải "chưa bóc vỏ"'],
  ['52052100', 'Sợi bông đơn không nhuộm làm từ xơ chải kỹ', '"không nhuộm" không phải "không chải kỹ"'],
  ['40081110', 'Tấm đệm không chứa amiăng từ cao su xốp', '"không chứa amiăng" không phải "không xốp"'],
  ['73239200', 'Chảo gang thép không rỉ tráng men', '"không rỉ" không phải phủ định'],
  ['26011290', 'Hàng không phải hàng mẫu đã nung kết', '"không phải" nói về hàng mẫu'],
  ['52082100', 'Vải dệt thoi không phải dệt kim đã tẩy trắng', '"không phải" nói về dệt kim'],
  ['84149041', 'Cánh gạt cacbon (không dùng điện) dùng cho bơm chân không', 'phụ tùng không dùng điện, máy chủ thì chưa rõ'],
  ['84379019', 'Bánh răng thép không dùng điện của máy xát gạo', 'phụ tùng không dùng điện, máy chủ thì chưa rõ'],
  ['26011290', 'Quặng sắt chưa tuyển đã hoặc chưa đóng bao, nung kết', 'cụm để ngỏ không làm dính hai vế'],
  ['69072123', 'Gạch chưa mài cạnh có hoặc không vát mép, tráng men', 'cụm để ngỏ không làm dính hai vế'],
  ['29012100', 'Khí ethylene có no 123', '"no" đứng trước số là số hiệu'],
  ['26011290', 'Quặng sắt đã nung kết chưa', 'câu hỏi'],
  ['26011190', 'Quặng sắt dùng để nung kết', 'việc sẽ làm, chưa làm'],
  ['26011190', 'Quặng sắt trước khi nung kết', 'việc sẽ làm, chưa làm'],
  ['69072121', 'Gạch không có lớp tráng men', 'chữ phủ định đứng xa cụm thì coi là chưa rõ'],
  ['84249023', 'Cần nối dài bằng inox không dùng điện dùng cho máy phun rửa áp lực cao', 'phụ tùng của máy phun, máy chủ thì chưa rõ'],
  ['84249023', 'Đầu vòi phun bằng nhựa (không dùng điện) dùng cho bình phun thuốc trừ sâu đeo vai', 'phụ tùng của máy phun, máy chủ thì chưa rõ'],
  ['84249021', 'Vòi phun không dùng điện của súng phun sơn', 'phụ tùng của súng phun, máy chủ thì chưa rõ'],
  ['26011190', 'Quặng sắt đã nung kết ở lò chưa?', 'câu hỏi có chữ chen giữa'],
  ['26011190', 'Quặng sắt đã nung kết ở lò quay?', 'câu hỏi'],
  ['84212123', 'Bình lọc nước, máy có dùng điện không?', 'câu hỏi về điện'],
  ['26011190', 'Quặng sắt chưa chắc đã nung kết', 'chưa chắc'],
  ['26011190', 'Quặng sắt không hẳn đã nung kết', 'không hẳn'],
  ['26011190', 'Quặng sắt thay vì đã nung kết', 'thay vì'],
]) check(`dòng ngược lời khách, im lặng khi ${vi}`, dongNguocLoiKhach(ma, cau) === null, JSON.stringify(dongNguocLoiKhach(ma, cau)));
// Khách KHẲNG ĐỊNH điều trái với dòng: báo người xem, không tự đổi mã (đổi nhầm một mã đang đúng nặng hơn bỏ sót).
for (const [ma, cau] of [['26011190', 'Quặng sắt đã nung kết dạng viên'], ['26011190', 'Quặng sắt. Nung kết: có'], ['94029013', 'Bàn mổ chạy điện 220V'], ['94029013', 'Bàn mổ chạy bằng điện']]) {
  const k = dongNguocLoiKhach(ma, cau); check(`dòng ngược lời khách, khách khẳng định "${cau}": báo, không đổi mã`, k && k.sang === null && /Khách nói rõ/.test(k.reasonVi), JSON.stringify(k));
}
// Còn ngờ, còn điều kiện, hỏi đuôi, tên trường đứng trơ: im lặng (mac-agy vòng 4).
for (const [ma, ds] of [['26011190', ['Quặng sắt chưa chắc chắn đã nung kết', 'Quặng sắt không rõ đã nung kết', 'Quặng sắt không biết đã nung kết', 'Quặng sắt có vẻ đã nung kết', 'Quặng sắt nghi ngờ đã nung kết', 'Quặng sắt có lẽ đã nung kết',
  'Quặng sắt nếu đã nung kết', 'Quặng sắt khi đã nung kết', 'Quặng sắt đã nung kết, đúng không?', 'Nung kết: không rõ', 'Nung kết: ?', 'Quặng sắt nung kết']],
['26011290', ['Quặng sắt có thể chưa nung kết', 'Quặng sắt nếu chưa nung kết', 'Quặng sắt không phải chưa nung kết', 'Quặng sắt chưa nung kết, đúng không?', 'Hình như chưa nung kết']],
['84249023', ['Đầu vòi phun bằng nhựa (không hoạt động bằng điện) dùng cho súng phun sơn chạy điện 220V']]]) for (const cau of ds) check(`dòng ngược lời khách, im lặng khi chưa chắc: "${cau}"`, dongNguocLoiKhach(ma, cau) === null, JSON.stringify(dongNguocLoiKhach(ma, cau)));
check('"Bộ phận trao đổi nhiệt" là cả thiết bị, không phải dòng phụ tùng', dongNguocLoiKhach('84195091', 'Bộ trao đổi nhiệt, không dùng điện')?.sang === '84195092');
{
  // Thông số gửi kiểu nào cũng phải giữ được chữ "không": rơi mất là hiểu ngược.
  const { loiKhachTrongHoSo } = require('../lib/dong-nguoc-loi-khach');
  for (const them of [{ specs: [{ ten: 'Nung kết', giaTri: false }] }, { specs: { 'Nung kết': false } }, { specs: [{ id: '7', stt: '1', ten: 'Nung kết', giaTri: 'không' }] }, { specs: [{ label: 'Nung kết', note: 'mẫu mới', value: 'không' }] },
    { specs: [{ loai: 'kỹ thuật', ten: 'Nung kết', giaTri: 'không' }] }, { specs: [{ ten: 'Nung kết', giaTri: 'không', ghiChu: null }] }, { facts: [{ attribute: 'sintered', labelVi: 'Nung kết', valueVi: 'không' }] }, { specs: [{ ten: 'Nung kết', giaTri: { value: 'không' } }] }, { specs: { 'Nung kết': [{ value: 'không' }] } }, { specs: [{ ten: 'Nung kết', giaTri: null, value: 'không' }] }, { specs: { 'Nung kết': { giaTri: 'không' } } },
    { specs: { 'Kỹ thuật': { 'Nung kết': 'không' } } }, { specs: [{ attributeName: 'Nung kết', attributeValue: 'không' }] }, { specs: { ten: 'Nung kết', values: ['không'] } }, { specs: ['Nung kết: không'] }]) {
    const chu = loiKhachTrongHoSo({ tenHang: 'Quặng sắt', ...them });
    check(`thông số ${JSON.stringify(them)}: mã đúng giữ nguyên, mã ngược đổi đúng`, dongNguocLoiKhach('26011190', chu) === null && dongNguocLoiKhach('26011290', chu)?.sang === '26011190', chu);
  }
}
// Lời ngờ, dấu hỏi, giá trị bỏ trống đứng SAU điều vừa nói cũng làm điều đó thành chưa rõ; cụm chép đúng tên dòng biểu thuế không phải lời khẳng định.
for (const [ma, ds] of [['84212123', ['Hoạt động bằng điện', 'Hoạt động bằng điện: không rõ', 'Hoạt động bằng điện: ?', 'Hoạt động bằng điện: chưa chắc', 'Hoạt động bằng điện: không?']], ['84212122', ['Bình lọc nước không hoạt động bằng điện: ?', 'Bình lọc nước (không hoạt động bằng điện: không rõ)']],
  ['26011290', ['Quặng sắt chưa nung kết: ?', 'Quặng sắt chưa nung kết: không?', 'Quặng sắt. Chưa nung kết: không rõ', 'Quặng sắt chưa nung kết (không rõ)', 'Quặng sắt chưa nung kết - ?', 'Quặng sắt chưa nung kết (?)', 'Quặng sắt chưa nung kết, chưa chắc', 'Có thể: chưa nung kết', 'Nung kết: chưa xác định', 'Nung kết: có thể không', 'Nung kết: n/a', 'Nung kết:', 'Nung kết: không / có', 'Nung kết: không, đúng không?']]]) for (const cau of ds) check(`dòng ngược lời khách: "${cau}" là chưa nói rõ, im lặng`, dongNguocLoiKhach(ma, cau) === null, JSON.stringify(dongNguocLoiKhach(ma, cau)));
for (const cau of ['Nung kết: không', 'Quặng sắt. Nung kết: chưa', 'Mô tả: quặng sắt chưa nung kết', 'Tên hàng: quặng sắt; trạng thái: chưa nung kết; xuất xứ: ?', 'Quặng sắt chưa nung kết (hàng rời)', 'Quặng sắt chưa nung kết - hàng mới', 'Quặng sắt chưa nung kết. Giá bao nhiêu?']) check(`dòng ngược lời khách: "${cau}" là phủ định rõ`, dongNguocLoiKhach('26011290', cau)?.sang === '26011190');
// Hai thuộc tính ghép trong một nhóm: không được đổi sang mã trái thuộc tính còn lại.
for (const [ma, cau, sai] of [
  ['09011290', 'Cà phê đã rang, đã khử chất caffeine', '09012119'],
  ['40094190', 'ống cao su chưa gia cố hoặc kết hợp với vật liệu, không kèm phụ kiện', '40091290'],
  ['57024190', 'thảm từ lông cừu có cấu tạo nổi vòng chưa hoàn thiện', '57023990'],
]) check(`dòng ngược lời khách: "${cau.slice(0, 40)}" không đổi sang ${sai}`, dongNguocLoiKhach(ma, cau)?.sang !== sai, JSON.stringify(dongNguocLoiKhach(ma, cau)));
check('dòng ngược lời khách: thảm không nổi vòng, đã hoàn thiện không bị nói là "có nổi vòng, chưa hoàn thiện"', !/có cấu tạo nổi vòng, chưa hoàn thiện/.test(dongNguocLoiKhach('57024110', 'Thảm không có cấu tạo nổi vòng đã hoàn thiện')?.reasonVi || ''));
{
  const tb = readFileSync(new URL('../data/precedents.json', import.meta.url), 'utf8');
  const ds = Object.values(JSON.parse(tb)).flat().filter((r) => r && r.outcome).map((r) => [String(r.outcome).replace(/\D/g, ''), `${r.productName || ''} ; ${r.productDescription || r.description || ''}`])
    .concat(gold.map((g) => [String(g.hsCode).replace(/\D/g, ''), g.sampleDesc || g.tenHang || '']));
  // Ba tờ khai thật tự khai ngược: máy 220 V và 380 V khai dòng "không hoạt động bằng điện", súng phun "không hoạt động bằng điện" khai dòng chạy điện.
  const KHAI_SAI = new Set(['84481920', '84198120', '84242019']);
  const bat = ds.filter(([ma, cau]) => dongNguocLoiKhach(ma, cau)); const oan = bat.filter(([ma]) => !KHAI_SAI.has(ma));
  check('dòng ngược lời khách: bắt đúng ba tờ khai tự khai ngược', bat.length === 3 && new Set(bat.map(([ma]) => ma)).size === 3, JSON.stringify(bat.map(([ma]) => ma)));
  check(`dòng ngược lời khách: ${ds.length} mô tả có mã đúng, không ca nào bị bắt oan (${oan.length})`, ds.length > 9000 && oan.length === 0, JSON.stringify(oan.slice(0, 9)));
  // Chiều ngược lại: gán mọi mã sai cùng nhóm cho từng mô tả, đếm xem phép kiểm bắt được bao nhiêu và có dòng thay bao nhiêu.
  const cungNhom = {};
  for (const ma of Object.keys(JSON.parse(readFileSync(new URL('../data/tax.json', import.meta.url), 'utf8')))) if (ma.length === 8) (cungNhom[ma.slice(0, 4)] ||= []).push(ma);
  const sai = [...new Set(ds.map((d) => d.join('|')))].map((x) => [x.slice(0, 8), x.slice(9)]).filter(([ma]) => ma.length === 8)
    .flatMap(([ma, cau]) => (cungNhom[ma.slice(0, 4)] || []).filter((m) => m !== ma).map((m) => dongNguocLoiKhach(m, cau))).filter(Boolean);
  check(`dòng ngược lời khách: gán mã sai cùng nhóm thì bắt được ${sai.length} lượt, ${sai.filter((k) => k.sang).length} lượt có dòng thay`, sai.length > 500);
}
{
  const { cungChuyen } = require('../lib/dong-nguoc-loi-khach'); const DIEN = ['hoạt', 'động', 'bằng', 'điện'];
  for (const cau of ['Nguồn cấp điện của máy là gì?', 'Máy có dùng điện hay quay tay?', 'Máy chạy bằng điện hay bằng tay?']) check(`câu hỏi cùng chuyện dùng điện: "${cau}"`, cungChuyen(DIEN, cau));
  for (const cau of ['Điện trở cách điện bao nhiêu?', 'Dung tích bao nhiêu lít?']) check(`câu hỏi chuyện khác: "${cau}"`, !cungChuyen(DIEN, cau));
  for (const [loi, cau, mong] of [[['no'], 'Hàm lượng ethanol bao nhiêu?', false], [['no'], 'Vỏ bằng thép inox không?', false], [['ren'], 'Chất liệu styrene hay polypropylene?', false], [['nhân'], 'Có chứa hạnh nhân không?', false], [['phủ'], 'Lớp phủ màu gì?', false], [['ren'], 'Bu lông có ren không?', true]]) check(`câu hỏi "${cau}" ${mong ? 'cùng' : 'khác'} chuyện "${loi}"`, cungChuyen(loi, cau) === mong);
}
// Khách đã chọn một dòng khi trả lời câu hỏi của máy: mã cuối phải nằm dưới dòng đó (máy thật 23/12/2026: chọn "Chưa nung kết", máy trả 2601.12.90, tin cậy 95).
{
  const { cauChonPhanNhom, cauChonCon } = require('../lib/so-tay-cau-hoi'); const { giuPhanNhomLuotTruoc, luaChonCuaKhach, traiLuaChon } = require('../lib/doc-tra-loi-bo-sung');
  const cau = cauChonPhanNhom('2601', { dau: '260111', khac: ['260112'] }); const khoa = `phanNhom6:${cau.nut}`;
  const luot = [{ status: 'NEED_FACTS', hs: '260112', questions: [{ khoa: `phan_nhom_${cau.nut}`, factKey: khoa, options: cau.options }] }];
  const doc = (facts, bs = [], ls = []) => luaChonCuaKhach({ facts }, bs, ls); const f = (key, valueVi) => ({ key, labelVi: cau.questionVi, valueVi });
  const moiCau = (h, ma) => [{ questions: [h, ma.slice(0, 5), ma.slice(0, 6)].flatMap((id) => ['phanNhom6', 'chonDong8'].map((k) => ({ factKey: `${k}:${id}`, options: cauChonCon(id)?.options }))) }];
  for (const [ten, lc, ma, sang] of [
    ['chọn "Chưa nung kết", hai nhánh chia dòng giống nhau', doc([f(khoa, 'Chưa nung kết')]), '26011290', '26011190'],
    ['trả lời sau "Bổ sung" đúng bằng lựa chọn', doc([], ['Dạ chưa nung kết ạ.'], luot), '26011290', '26011190'],
    ['chọn ở lượt đầu, lượt sau kể thêm chuyện khác', doc([], ['Chưa nung kết', 'Hàm lượng sắt 62, cỡ lớn, giấy nhám kèm theo'], [...luot, { questions: [] }]), '26011290', '26011190'],
    ['chọn ở lượt đầu, lượt sau chọn tiếp ở câu khác', doc([], ['Chưa nung kết', 'Đã nung kết'], [...luot, { questions: [{ factKey: 'x', options: ['Đã nung kết', 'Chưa rõ'] }] }]), '26011290', '26011190'],
    ['chọn "Loại khác" và máy còn nhớ những dòng đã nêu', doc([f('chonDong8:260111', 'Loại khác (không thuộc các loại trên)')], [], moiCau('2601', '260111')), '26011110', '26011190'],
    ['chọn "Chưa nung kết", máy mới có mã 6 số', doc([f(khoa, 'Chưa nung kết')]), '260112', '260111'],
    ['trả lời "Không" cho một dòng, còn đúng một dòng', doc([f('laDong:26011110', 'Không')]), '26011110', '26011190'],
    ['trả lời "Không" cho một dòng, còn nhiều dòng', doc([f('laDong:64041120', 'Không')]), '64041120', '640411'],
  ]) { const k = traiLuaChon(ma, lc); check(`khách ${ten}: ${ma} → ${sang}`, k?.sang === sang && k.reasonVi.includes(ma), JSON.stringify([lc, k])); }
  for (const [ten, lc, ma] of [
    ['mã đúng dòng đã chọn', doc([f(khoa, 'Chưa nung kết')]), '26011110'], ['"Chưa rõ"', doc([f(khoa, 'Chưa rõ')]), '26011290'],
    ['mã ở nhóm khác', doc([f(khoa, 'Chưa nung kết')]), '72031000'], ['hai lần trả lời khác nhau', doc([f(khoa, 'Chưa nung kết'), f(khoa, 'Đã nung kết')]), '26011290'],
    ['"không phải đã nung kết" không phải là chọn "Đã nung kết"', doc([], ['không phải đã nung kết'], luot), '26011190'],
    // Câu kể tự do có chữ của một lựa chọn mà không phải là chọn; khách nói lại ở lượt sau.
    ...[['2918', '29181590', 'Muối natri của axit citric'], ['2918', '29181590', 'trinatri citrat, muối của axit citric'], ['2601', '26011190', 'Đã nung kết: không'], ['2601', '26011190', 'Đã nung kết thì không phải ạ'],
      ['2601', '26011190', 'Đã nung kết hay chưa thì mình chưa biết'], ['7318', '73181590', 'Không phải vít đầu vuông, đai ốc'], ['7318', '73181590', 'Không phải: vít đầu vuông; đai ốc'], ['7318', '73181590', 'Đai ốc; vít đầu vuông: đều không phải'], ['7318', '73181590', 'Hàng không phải:\n1. Đai ốc'],
      ['7318', '73181590', '1. chưa biết; 2. Loại khác (không thuộc các loại trên)'], ['2601', '26011190', 'Đã nung kết; à nhầm, chưa nung kết'], ['7009', '70099100', 'Hàng thuộc loại nào? Chưa có khung; Có khung.\nTrả lời: Chưa có khung'], ['6815', '68151200', 'vải dệt thoi từ xơ carbon'],
    ].map(([h, ma, loi]) => { const cq = moiCau(h, ma); return [`khách kể "${loi}"`, doc([], [loi], cq), ma]; }),
    ['lượt sau khách nói lại', doc([], ['Đã nung kết', 'Xin lỗi tôi nhầm, hàng chưa nung kết'], [...luot, { questions: [] }]), '26011190'],
    ['lượt sau khách nói lại bằng chữ khác', doc([], ['Đã nung kết', 'Quặng chưa qua nung kết'], [...luot, { questions: [] }]), '26011190'],
    ['lượt sau khách nói lại, gõ không dấu', doc([], ['Đã nung kết', 'Xin loi toi nham, hang chua nung ket'], [...luot, { questions: [] }]), '26011190'],
    ['một câu trả lời khớp lựa chọn của hai câu hỏi cùng lượt', doc([], ['Loại khác (không thuộc các loại trên)'], [{ questions: [...moiCau('7318', '73181590')[0].questions, { factKey: 'chonDong8:732690', options: ['Loại khác (không thuộc các loại trên)', 'Chưa rõ'] }] }]), '73181590'],
    ['lượt sau khách kể khác, không nói "nhầm"', doc([], ['Đã nung kết', 'Quặng này chưa nung kết, magnetite'], [...luot, { questions: [] }]), '26011190'],
    ['chọn qua facts rồi nói lại', doc([f(khoa, 'Đã nung kết')], ['Tôi nhầm, chưa nung kết'], luot), '26011190'],
    ['"Loại khác" mà không biết đã nêu những dòng nào', doc([f('chonDong8:260111', 'Loại khác (không thuộc các loại trên)')]), '26011110'],
  ]) check(`khách đã chọn dòng, im lặng khi ${ten}`, traiLuaChon(ma, lc) === null, JSON.stringify([lc, traiLuaChon(ma, lc)]));
  // Quét câu chọn phân nhóm của 150 nhóm rải đều: không báo oan mã đúng, mã đổi sang luôn nằm trong dòng khách chọn, và bước "giữ phân nhóm lượt trước"
  // (lật 12.326 trên 22.184 lượt khách chọn phân nhóm khác) luôn bị chặn.
  const pn = {}; for (const ma of Object.keys(JSON.parse(readFileSync(new URL('../data/tax.json', import.meta.url), 'utf8')))) if (ma.length === 8) ((pn[ma.slice(0, 4)] ||= new Set()).add(ma.slice(0, 6)));
  const nhom = Object.keys(pn).filter((h) => pn[h].size > 1).filter((_, i, a) => { const b = Math.ceil(a.length / 150); return i - b * Math.floor(i / b) === 0; });
  const dem = { luot: 0, oan: 0, sai: 0, lat: 0, lot: 0 };
  for (const h of nhom) {
    const [P, Q] = [...pn[h]]; const c = cauChonPhanNhom(h, { dau: P, khac: [Q] }); if (!c) continue;
    const ls = [{ status: 'NEED_FACTS', hs: P, questions: [{ khoa: `phan_nhom_${c.nut}`, factKey: `phanNhom6:${c.nut}`, options: c.options }] }];
    const mo = c.options.slice(0, -1).map((o) => luaChonCuaKhach({}, [o], ls)); const moiMa = [...new Set(mo.flatMap((x) => x[0]?.la || []))];
    c.options.slice(0, -1).forEach((o, i) => {
      const la = mo[i][0]?.la; if (!la) { dem.lot += 1; return; }
      for (const m of moiMa) { dem.luot += 1; const k = traiLuaChon(m, mo[i]); if (la.includes(m) ? k : !k) dem.oan += 1; if (k?.sang && !la.some((x) => x.startsWith(k.sang))) dem.sai += 1; }
      if (la.some((m) => m.startsWith(P))) return;
      const g = giuPhanNhomLuotTruoc({ lichSuLuot: ls, curHs: la[0], productText: o, boSungList: [o] });
      if (g) { dem.lat += 1; if (!traiLuaChon(g.prevHs6, mo[i])) dem.lot += 1; }
    });
  }
  check(`khách đã chọn dòng, quét ${nhom.length} nhóm: ${JSON.stringify(dem)}`, dem.luot > 4000 && dem.lat > 100 && !dem.oan && !dem.sai && !dem.lot);
  const t0 = Date.now(); doc([], ['chưa nung kết '.repeat(40000)], luot); check('khách đã chọn dòng: 40.000 cụm lặp dưới 2 giây', Date.now() - t0 < 2000);
}
for (const w of ['chưa nung kết ', 'nung ', 'không dùng điện ', '220v ', 'nung kết: không ', 'a: ', 'nung kết? ']) {
  const t0 = Date.now(); dongNguocLoiKhach('26011290', w.repeat(40000)); dongNguocLoiKhach('84212122', w.repeat(40000));
  check(`dòng ngược lời khách: 40.000 cụm "${w}" dưới 2 giây`, Date.now() - t0 < 2000);
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
