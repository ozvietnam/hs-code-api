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
  const { cauChonPhanNhom, cauChonCon } = require('../lib/so-tay-cau-hoi'); const { giuPhanNhomLuotTruoc, luaChonCuaKhach, traiLuaChon, cauChonDaHoiCuaTen, ghiNhoLuotHoi, layNhoLuotHoi, taoKhoaLuot, _xoaBoNhoChoTest } = require('../lib/doc-tra-loi-bo-sung');
  const NUNG = 'phanNhom6:26011'; const CON_LAI = 'Loại khác (không thuộc các loại trên)';
  const f = (key, valueVi) => ({ key, valueVi }); const cau = (factKey, options) => ({ factKey, options }); const cay = (id) => cau(`${id.length < 6 ? 'phanNhom6' : 'chonDong8'}:${id}`, cauChonCon(id).options);
  const HOI = [cay('26011')]; const HAT = [cau('cỡ hạt', ['Dưới 15 cm', 'Từ 15 cm trở lên', 'Chưa rõ'])];
  // Mặc định coi như máy nhớ đã hỏi các câu trong facts[] cho đúng tên hàng này.
  const docNho = (daHoi, facts, ...luot) => luaChonCuaKhach({ facts }, luot.map(([dap]) => dap), luot.map(([, questions]) => questions && { questions }), daHoi);
  const doc = (facts, ...luot) => docNho(facts.map((x) => cau(x.key)), facts, ...luot);
  for (const [ten, lc, ma, sang] of [
    ['chọn "Chưa nung kết", còn hai dòng: về 6 số để hỏi tiếp', doc([f(NUNG, 'Chưa nung kết')]), '26011290', '260111'],
    ['gửi lựa chọn bằng chữ thường', doc([f(NUNG, 'chưa nung kết')]), '26011290', '260111'],
    ['đáp đúng bằng lựa chọn', doc([], ['Dạ chưa nung  kết ạ.', HOI]), '260112', '260111'],
    ['chọn, lượt sau chọn tiếp ở câu khác', doc([], ['Chưa nung kết', HOI], ['Dưới 15 cm', HAT]), '26011290', '260111'],
    ['kể tự do trước, chọn sau', doc([], ['hàng của Úc', HOI], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['"Chưa rõ" trước, chọn sau', doc([], ['Chưa rõ', HOI], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['lời đáp "Không" cho dòng AI chọn gửi sau lựa chọn trong facts[]: vẫn theo lựa chọn', doc([f(NUNG, 'Chưa nung kết'), f('laDong:26011210', 'Không')]), '26011210', '260111'],
    ['chọn rồi chọn lại ở lượt sau: lấy lượt sau', doc([], ['Đã nung kết', HOI], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['chọn, "Chưa rõ", rồi chọn lại', doc([], ['Đã nung kết', HOI], ['Chưa rõ', HOI], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['facts[] của tên hàng cũ, nay chọn khác ở lời đáp: theo lời đáp', docNho([], [f(NUNG, 'Đã nung kết')], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['facts[] "Chưa rõ" của tên hàng cũ không cản lời đáp mới', docNho([], [f(NUNG, 'Chưa rõ')], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['facts[] của tên hàng cũ ở câu khác không cản lựa chọn mới', docNho([cay('2601')], [f(NUNG, 'Chưa nung kết'), f('phanNhom6:2601', 'Pirit sắt đã nung')]), '26011290', '26012000'],
    ['facts[] của tên hàng cũ không thu hẹp mã đổi sang', docNho([cay('2601')], [f('phanNhom6:2601', 'Quặng sắt và tinh quặng sắt, trừ pirit sắt đã nung'), f(NUNG, 'Chưa nung kết')]), '26012000', null],
    ['chọn "Loại khác" qua facts[], máy nhớ những dòng đã nêu', docNho([cay('260111')], [f('chonDong8:260111', CON_LAI)]), '26011110', '26011190'],
    ['gửi kèm lời đáp "Không" cho một dòng: lời đáp đó không thu hẹp mã đổi sang', doc([f('laDong:26011110', 'Không'), f(NUNG, 'Chưa nung kết')]), '26011290', '260111'],
    ['gửi cả facts[] lẫn lời đáp giống nhau', doc([f(NUNG, 'Chưa nung kết')], ['Chưa nung kết', HOI]), '26011290', '260111'],
    ['chọn ở hai tầng cùng một nhánh', doc([f('phanNhom6:2601', 'Quặng sắt và tinh quặng sắt, trừ pirit sắt đã nung'), f(NUNG, 'Chưa nung kết')]), '26012000', '260111'],
    ['đáp "Không" cho dòng AI chọn, và đã chọn nhánh kia: theo lựa chọn', doc([f('laDong:26011210', 'Không'), f(NUNG, 'Chưa nung kết')]), '26011210', '260111'],
    ['chọn "Tấm trải sàn" ở câu dòng, còn hai dòng: không lùi về đúng câu vừa hỏi', doc([f('chonDong8:391810', 'Tấm trải sàn')]), '39181090', null],
    ['đáp "Không" cho đúng dòng đó: chỉ báo người', doc([f('laDong:64041120', 'Không')]), '64041120', null],
    ['đáp "Không" cho nút 7 số chứa dòng đó: chỉ báo người', doc([f('la_3918101', 'Không'), f('laDong:39181011', 'Có')]), '39181011', null],
    ['đáp "Không" cho nút 7 số của nhóm 98.49', doc([f('la_9849121', 'Không')]), '98491211', null],
    ['chọn "Loại khác", biết những dòng đã nêu', doc([], [CON_LAI, [cay('260111')]]), '26011110', '26011190'],
    ['chọn dòng có nhiều phân nhóm: giữ mã, báo người', doc([f('phanNhom6:7318', 'Các sản phẩm đã được ren')]), '73182100', null],
    ['chọn ở hai tầng, tầng trên đã sang nhánh khác', doc([f('phanNhom6:2601', 'Pirit sắt đã nung'), f(NUNG, 'Chưa nung kết')]), '26011110', '26012000'],
  ]) { const k = traiLuaChon(ma, lc); check(`khách ${ten}: ${ma} → ${sang}`, k?.sang === sang && k.reasonVi.includes(ma), JSON.stringify([lc, k])); }
  for (const [ten, lc, ma] of [
    ['mã đúng dòng đã chọn', doc([f(NUNG, 'Chưa nung kết')]), '26011110'], ['mã ở nhóm khác', doc([f(NUNG, 'Chưa nung kết')]), '72031000'], ['"Chưa rõ"', doc([f(NUNG, 'Chưa rõ')]), '26011290'],
    ['hai lựa chọn khác nhau cho một câu', doc([f(NUNG, 'Chưa nung kết'), f(NUNG, 'Đã nung kết'), f(NUNG, 'Chưa nung kết')]), '26011290'], ['đã chọn rồi lại "Chưa rõ"', doc([], ['Chưa nung kết', HOI], ['Chưa rõ', HOI]), '26011290'],
    ['"Loại khác" mà không biết đã nêu những dòng nào', doc([f('chonDong8:260111', CON_LAI), f('laDong:26011110', 'Chưa rõ')]), '26011110'], ['gửi chữ "Loại khác" không có trong lựa chọn', doc([f('chonDong8:260111', 'Loại khác')]), '26011110'],
    ['"Loại khác" rồi lại chọn dòng có tên', doc([f('chonDong8:260111', CON_LAI), f('chonDong8:260111', 'Hematite và tinh quặng hematite')]), '26011190'],
    ['chọn lại ở lượt sau, mã theo lượt sau', doc([], ['Đã nung kết', HOI], ['Chưa nung kết', HOI]), '26011190'], ['facts[] và lời đáp trái nhau', doc([f(NUNG, 'Đã nung kết')], ['Chưa nung kết', HOI]), '26011190'],
    ['"Chưa rõ" của tên hàng cũ', docNho([], [f(NUNG, 'Chưa rõ')]), '26011290'],
    // Câu "có phải … không" chỉ nêu tên dòng, không nêu dòng cha: "Có" không cho biết là nhánh nào.
    ['đáp "Có" cho "Dạng tấm rời để ghép", mã ngoài "Tấm trải sàn"', doc([f('la_3918101', 'Không'), f('laDong:39181011', 'Có')]), '39181090'], ['đáp "Có" cho dòng máy tính xách tay, mã ngoài "Bộ pin"', doc([f('la_8507603', 'Không'), f('laDong:85076031', 'Có')]), '85076090'],
    ['đáp "Không", "Có", "Không" cho cùng một dòng', doc(['Không', 'Có', 'Không'].map((x) => f('laDong:26011110', x))), '26011110'], ['đáp "Không" cho nút 7 số mà mã không nằm dưới, dù trùng tiền tố', doc([f('la_9849121', 'Không')]), '98491210'],
    // Tên lựa chọn lặp lại dưới "Loại khác", hoặc hai kiểu "Loại khác" trong một câu: khách nói đúng về cả hai nhánh.
    ['chọn tên có ở cả nhánh khác', doc([f('chonDong8:840734', 'Dùng cho xe thuộc nhóm 87.11')]), '84073493'], ['chọn "Loại khác" khi câu còn một kiểu "Loại khác, cùng dãy …"', doc([], [CON_LAI, [cay('8523')]]), '85235910'], ['câu có hai lựa chọn trùng chữ', doc([], ['Chưa nung kết', [cau(NUNG, ['Chưa nung kết', 'Chưa nung kết.'])]]), '26011290'],
    ['chọn nằm giữa hai lời kể tự do', doc([], ['hàng của Úc', HOI], ['Đã nung kết', HOI], ['tôi nhầm', HAT]), '26011190'],
    // Bất cứ lời kể tự do nào sau lựa chọn, kể cả vô hại, đều làm máy thôi dựa vào lựa chọn đó.
    ...['Xin lỗi tôi nhầm, hàng chưa nung kết', 'Quặng chưa qua nung kết', 'hàm lượng sắt 62', 'Dưới 15 cm; chưa nung kết'].map((loi) => [`lượt sau kể "${loi}"`, doc([], ['Đã nung kết', HOI], [loi, HAT]), '26011190']),
    ['lượt sau máy không còn nhớ đã hỏi gì', doc([], ['Đã nung kết', HOI], ['Dưới 15 cm', null]), '26011190'], ['facts[] kèm lời kể tự do', doc([f(NUNG, 'Đã nung kết')], ['chưa nung kết mà', HOI]), '26011190'],
    // Câu có chữ của lựa chọn mà không phải là chọn.
    ...['không phải đã nung kết', 'Đã nung kết: không', 'Đã nung kết; Dưới 15 cm', 'Đã nung kết hay chưa thì chưa biết', `Đã nung kết${' '.repeat(700)}thì không`].map((loi) => [`đáp "${loi.slice(0, 40)}"`, doc([], [loi, [...HOI, ...HAT]]), '26011190']),
    ['lời đáp khớp hai câu cùng lượt', doc([], [CON_LAI, [cay('260111'), cay('732690')]]), '26011110'],
  ]) check(`khách đã chọn dòng, im lặng khi ${ten}`, traiLuaChon(ma, lc) === null, JSON.stringify([lc, traiLuaChon(ma, lc)]));
  // Lựa chọn chỉ có hiệu lực cho đúng tên hàng đã được hỏi: máy không nhớ đã hỏi thì không đổi mã, chỉ báo người.
  for (const [ma, facts] of [['26011290', [f(NUNG, 'Chưa nung kết')]], ['74102200', [f('phanNhom6:7410', 'Chưa được bồi')]], ['40114000', [f('phanNhom6:4011', cauChonCon('4011').options.find((o) => /ô tô con/.test(o)))]]]) {
    const k = traiLuaChon(ma, docNho([], facts)); check(`lựa chọn không phải cho tên hàng này, ${ma}: không đổi mã, báo người`, k && !k.sang && !k.doiUng && /không nhớ đã hỏi/.test(k.reasonVi), JSON.stringify(k));
  }
  // Bộ nhớ: khách gửi facts[] thì tên hàng giữ nguyên, câu đã hỏi ở lượt trước không được mất khi máy hỏi câu mới; đổi tên hàng thì không còn.
  {
    const khoa = (tenHang) => taoKhoaLuot({ kenhGoi: 'cong-oz', tenHang }); const hoi = (questions) => ({ status: 'NEED_FACTS', results: [{ hs: '260111' }], nextAction: { questions } });
    _xoaBoNhoChoTest(); ghiNhoLuotHoi(khoa('Quặng sắt'), hoi([cay('26011'), cau('dungCho', null)])); ghiNhoLuotHoi(khoa('Quặng  SẮT'), hoi([cay('260111')]));
    const con = cauChonDaHoiCuaTen([null, layNhoLuotHoi(khoa('quặng sắt'))]); check('nhớ câu chọn đã hỏi qua nhiều lượt của cùng tên hàng', con.map((q) => q.factKey).join() === `${NUNG},chonDong8:260111` && con[0].options.includes('Chưa nung kết'), JSON.stringify(con));
    check('tên hàng khác thì không nhớ', cauChonDaHoiCuaTen([layNhoLuotHoi(khoa('Quặng sắt đã nung kết'))]).length === 0); _xoaBoNhoChoTest();
  }
  // Giữ phân nhóm lượt trước: chỉ khi lời đáp cuối trả lời câu về một dòng của chính phân nhóm đó, dù AI trả 6 hay 8 số.
  const laDong = (ma) => ({ khoa: `la_${ma}`, factKey: `laDong:${ma}`, options: ['Có', 'Không', 'Chưa rõ'] }); const chonDong = (pn6) => ({ khoa: `chon_dong_${pn6}`, ...cay(pn6) });
  for (const [ten, prev, cau1, dap, curHs, giu] of [
    ['đáp "Không" cho câu về dòng', '640411', laDong('64041110'), 'Không', '640419', true], ['như trên, AI ra 8 số', '640411', laDong('64041110'), 'Không', '64041990', true],
    ['chọn "Loại khác" ở câu chọn dòng, AI ra ngoài', '392620', chonDong('392620'), CON_LAI, '39269082', true], ['chọn đúng một nhãn ở câu chọn dòng', '392620', chonDong('392620'), cauChonCon('392620').options[0], '39269082', true],
    ['kể điều khác, AI ra 8 số (#2957)', '730719', cau('dungCho', null), 'thép carbon tiện không đúc', '73079910', false], ['kể điều khác, AI dừng ở 6 số (#2957)', '730719', cau('dungCho', null), 'thép carbon tiện không đúc', '730799', false],
    ['đáp câu về dòng của phân nhóm khác', '640411', laDong('64041910'), 'Không', '640419', false], ['"Loại khác" là lựa chọn của cả câu phân nhóm lẫn câu dòng', '960810', [cay('9608'), chonDong('960810')], CON_LAI, '96089190', false],
    ['máy không nhớ lượt vừa rồi', '640411', null, 'Không. Nam', '640419', false],
  ]) {
    const g = giuPhanNhomLuotTruoc({ lichSuLuot: [cau1 && { status: 'NEED_FACTS', hs: prev, questions: [cau1].flat() }], curHs, productText: `hàng mẫu | Bổ sung: ${dap}`, boSungList: [dap] });
    check(`giữ phân nhóm lượt trước, ${ten}: ${giu ? `giữ ${prev}` : `theo AI ${curHs}`}`, giu ? g?.prevHs6 === prev : g === null, JSON.stringify(g));
  }
  check('giữ phân nhóm lượt trước: xét đúng lượt mà lời đáp cuối trả lời, không phải lượt đầu', giuPhanNhomLuotTruoc({ lichSuLuot: [['640419', laDong('64041910')], ['640411', laDong('64041110')]].map(([hs, q]) => ({ status: 'NEED_FACTS', hs, questions: [q] })), curHs: '64041990', productText: 'giày', boSungList: ['Không', 'Không'] })?.prevHs6 === '640411');
  check('giữ phân nhóm lượt trước: lời đáp trước đọc được mà lời đáp cuối kể điều khác thì theo AI', giuPhanNhomLuotTruoc({ lichSuLuot: [laDong('64041120'), laDong('64041110')].map((q) => ({ status: 'NEED_FACTS', hs: '640411', questions: [q] })), curHs: '64041990', productText: 'giày', boSungList: ['Không', 'hàng mới, xuất xứ Trung Quốc'] }) === null);
  // Lời tả hàng nay đã nói ngược mọi dòng còn lại (khách đổi tên hàng, lựa chọn là của lần trước): không đổi mã; tả không ngược thì vẫn đổi.
  for (const [loi, sang] of [['Quặng sắt đã nung kết dạng viên', null], ['Quặng sắt dạng viên', '260111']]) check(`khách đã chọn dòng, nay tả "${loi}": → ${sang}`, traiLuaChon('26011290', doc([f(NUNG, 'Chưa nung kết')]), loi)?.sang === sang);
  // Dòng đối ứng đọc từ chính lựa chọn; lời tả gọi tên lựa chọn khác của câu đó thì không đổi mã nữa. Gọi cả hai tên thì tên dài hơn mới tính.
  check('khách đã chọn dòng: có dòng đối ứng', traiLuaChon('74102200', doc([f('phanNhom6:7410', 'Chưa được bồi')]))?.doiUng === '74101200' && traiLuaChon('26011290', doc([f(NUNG, 'Chưa nung kết')]), 'đã nung kết')?.doiUng === null);
  const chonCua = (id, re) => doc([f(`phanNhom6:${id}`, cauChonCon(id).options.find((o) => re.test(o)))]);
  for (const [id, re, ma, loi, doi] of [['4011', /ô tô con/, '40114000', 'Lốp cao su mới dùng cho xe mô tô', false], ['4011', /ô tô con/, '40114000', 'Lốp cao su mới cỡ 205/55R16', true], ['8450', /^Bộ phận/, '84501110', 'Máy giặt sấy cửa trước 9 kg', false],
    ['8450', /^Bộ phận/, '84501110', 'Bộ phận máy giặt', true], ['85021', /^Công suất trên 75/, '85021390', 'Máy phát điện công suất trên 75 kVA', true], ['20091', /^Đông lạnh/, '20091200', 'Nước cam không đông lạnh', false], ['20091', /^Không đông lạnh/, '20091100', 'Nước cam không đông lạnh', true],
    ['9613', /không thể nạp/, '96132010', 'Hộp quẹt và các bật lửa khác', true], ['9613', /không thể nạp/, '96138010', 'Bật lửa khác', false]]) {
    const lc = chonCua(id, re); const k = traiLuaChon(ma, lc, loi); check(`khách đã chọn "${lc[0]?.dap.slice(0, 30)}", nay tả "${loi}": ${doi ? 'vẫn đổi' : 'không đổi'} ${ma}`, k !== null && Boolean(k.sang || k.doiUng) === doi, JSON.stringify([k, traiLuaChon(ma, lc)]));
  }
  check('khách đã chọn dòng, lời tả chỉ ngược một trong các dòng còn lại: vẫn đổi', traiLuaChon('84212211', doc([f('phanNhom6:84212', 'Để lọc hoặc tinh chế nước')]), 'Bình lọc quay tay, không dùng điện')?.sang === '842121');
  // Mọi dòng 8 số lần lượt là đáp án đúng, khách đáp thật cả các câu "có phải … không" của phân nhóm theo mọi tên trên đường đi: không mã đúng nào bị báo,
  // không mã nào bị đổi, mã sai chỉ bị báo khi nằm dưới dòng khách đã đáp "Không".
  {
    const T = require('../lib/hs-tree'); const gon = (t) => String(t || '').replace(/^[-\s–]+|\s*\((?:SEN|\*)\)|[:.\s]+$/gu, '').toLowerCase(); const d = { dapAn: 0, oan: 0, doi: 0, sai: 0, baoSai: 0 };
    const di = (id, duong) => T.nodeOf(id).children.flatMap((c) => { const x = [...duong, c]; return T.nodeOf(c).children.length ? di(c, x) : [x]; });
    for (const pn6 of new Set(T.tree().codes.map((m) => m.slice(0, 6)))) {
      const ds = T.nodeOf(pn6)?.children.length ? di(pn6, []) : []; const hoi = [...new Set(ds.flat())].filter((x) => /^\d{7,8}$/.test(x) && gon(T.nodeOf(x).tenVi));
      for (const dung of ds) {
        const ten = dung.map((x) => gon(T.nodeOf(x).tenVi)); const khong = hoi.filter((x) => !ten.includes(gon(T.nodeOf(x).tenVi)));
        const lc = doc(hoi.map((x) => f(x.length === 8 ? `laDong:${x}` : `la_${x}`, khong.includes(x) ? 'Không' : 'Có'))); d.dapAn += 1;
        for (const kia of ds) { const k = traiLuaChon(kia.at(-1), lc); if (k?.sang) d.doi += 1; if (kia === dung) d.oan += k ? 1 : 0; else { d.sai += 1; if (Boolean(k) !== kia.some((x) => khong.includes(x))) d.baoSai += 1; } }
      }
    }
    check(`câu "có phải … không", mọi dòng là đáp án: ${JSON.stringify(d)}`, d.dapAn > 8000 && d.sai > 70000 && !d.oan && !d.doi && !d.baoSai);
  }
  // Quét câu chọn phân nhóm của 150 nhóm rải đều: mã nào cũng có lựa chọn nhận nó (hơn một chỉ khi tên lặp lại), mã đổi sang nằm trong lựa chọn, bước "giữ phân nhóm lượt trước" không lật lại.
  const pn = {}; for (const ma of Object.keys(JSON.parse(readFileSync(new URL('../data/tax.json', import.meta.url), 'utf8')))) if (ma.length === 8) (pn[ma.slice(0, 4)] ||= []).push(ma);
  const nhom = Object.keys(pn).filter((h) => pn[h].some((m) => m.slice(0, 6) !== pn[h][0].slice(0, 6))).filter((_, i) => i / 6 === Math.floor(i / 6));
  const dem = { luot: 0, lech: 0, trung: 0, ngoai: 0, lat: 0 };
  for (const h of nhom) {
    const P = pn[h][0].slice(0, 6); const c = cauChonPhanNhom(h, { dau: P, khac: [pn[h].find((m) => !m.startsWith(P))] }); if (!c) continue;
    const luot = { status: 'NEED_FACTS', hs: P, questions: [cau(`phanNhom6:${c.nut}`, c.options)] }; const chon = c.options.slice(0, -1).map((o) => [o, luaChonCuaKhach({}, [o], [luot])]);
    for (const m of pn[h].filter((x) => x.startsWith(c.nut))) {
      const trai = chon.map(([, lc]) => traiLuaChon(m, lc)); dem.luot += trai.length; const nhan = trai.filter((k) => !k).length; if (!nhan) dem.lech += 1; if (nhan > 1) dem.trung += 1;
      trai.forEach((k, i) => { if (k?.sang && traiLuaChon(k.sang, chon[i][1])) dem.ngoai += 1; });
    }
    for (const [o, lc] of chon) {
      const cur = lc[0]?.la[0]; if (!cur || !traiLuaChon(P, lc)) continue;
      const g = giuPhanNhomLuotTruoc({ lichSuLuot: [luot], curHs: cur.slice(0, 6), productText: o, boSungList: [o] }); if (g) dem.lat += 1;
    }
  }
  check(`khách đã chọn dòng, quét ${nhom.length} nhóm: ${JSON.stringify(dem)}`, dem.luot > 4000 && !dem.trung && !dem.lech && !dem.ngoai && !dem.lat);
  const t0 = Date.now(); for (const w of ['chưa nung kết ', ' ạ', '...', ' ']) { doc([f(NUNG, `${w.repeat(40000)}x`)], [`${w.repeat(40000)}x`, HOI]); traiLuaChon('40114000', chonCua('4011', /ô tô con/), w.repeat(40000)); }
  const { productHead } = require('../lib/so-tay-gates'); productHead('loại khác (không thuộc '.repeat(40000)); check('danh từ đầu của tên hàng: bỏ phần trong ngoặc, ngoặc không đóng thì giữ', [productHead('Van (mới) bi'), productHead('Van bi (mới')].map((x) => x.join(' ')).join('|') === 'van bi|van bi mới');
  check('khách đã chọn dòng: các kiểu 40.000 cụm lặp dưới 2 giây', Date.now() - t0 < 2000);
}
for (const w of ['chưa nung kết ', 'nung ', 'không dùng điện ', '220v ', 'nung kết: không ', 'a: ', 'nung kết? ']) {
  const t0 = Date.now(); dongNguocLoiKhach('26011290', w.repeat(40000)); dongNguocLoiKhach('84212122', w.repeat(40000));
  check(`dòng ngược lời khách: 40.000 cụm "${w}" dưới 2 giây`, Date.now() - t0 < 2000);
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
