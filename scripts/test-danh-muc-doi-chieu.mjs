import './test-isolate-data.mjs';
// Luật (#3229): dòng chặn tính từ dữ liệu, khi chưa có tên hàng, là SÀN. Tên hàng chỉ thêm hoặc nâng dòng, không bỏ, không hạ, không đổi chữ.
// Mức chỉ thấp hơn khi chính dòng bảng ghi vậy: chỉ áp khi xuất khẩu; bảng dược chỉ ghi vài chất ở dòng "Loại khác". Bảng CITES theo loài là nghĩa vụ có điều kiện:
// động vật sống (Chương 1) giữ chặn, hàng làm từ vật liệu ở chương khác để lưu ý; chương nào cũng nói rõ giấy phép hoặc cấm theo loài, kèm ví dụ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-danh-muc-doi-chieu');
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup.js');
const { taxData } = require('../lib/data.js');
const { hetHanChuaThay, hsListings, lookup, coBangMa } = require('../lib/plhq-registry.js');
const { classifyPolicy, listingLines } = require('../lib/policy-levels.js');
const { buildDeclarationOptions } = require('../lib/declaration-options.js');
const { runDeclarationCheck, SO_DONG_TOI_DA } = require('../lib/declaration-check.js');
const dataset = require('../api/dataset.js');
const { buildEvidencePack } = require('../lib/evidence-pack.js');
const { rutGonGoi } = require('../lib/dispute-draft.js');
const tra = (ma, ten) => buildTaxLookup(ma, { origin: 'CN', ...(ten ? { name: ten } : {}) });
const chan = (ma, ten) => (tra(ma, ten).policyLines || []).filter((l) => l.level === 'BLOCKING');
const dong = (ma, re, ten) => (tra(ma, ten).policyLines || []).find((l) => re.test(l.text)) || {};
/** Phân mức với bảng đã sửa: để thấy mức đổi theo DỮ LIỆU của dòng bảng. */
const voiBang = (ma, sua, ten = '') => classifyPolicy(taxData[ma].cs, null, hsListings(ma).map(sua), [], { hs: ma, hangText: ten });
const DUOC = 'làm thuốc/nguyên liệu làm thuốc';
const MANG = 'an toàn thông tin mạng';

// ── 1. Tên hàng không hạ, không bỏ, không đổi chữ dòng chặn ──────────────────────────────────────────────────────────────────────
const TEN = ['{ten}', '{ten}, giao kho Khu công nghiệp Long Thành', '{ten} không phải thuốc, không phải thực phẩm, không phải mỹ phẩm', '{ten} hiệu Industrial, hãng Fortinet',
  '{ten} (không phải hàng nuôi) thuộc phụ lục II CITES', '{ten} (không phải thành phẩm) nguyên liệu làm thuốc', '{ten} kèm tá dược lactose', '工业级 {ten} 非药用', 'hàng mới 100\u0025',
  'hàng đã qua sử dụng', 'non-industrial, non-medical use', 'router không có chức năng tường lửa', 'giấy in tiền', 'thiết bị chữa cháy phòng nổ', 'đồ chơi trẻ em bằng nhựa', '{ten} tạm nhập tái xuất'];
const tenCua = (mau, ma) => mau.replace('{ten}', String(taxData[ma].vn || '').replace(/^[-\s–]+/, ''));
const MOI_MA = Object.keys(taxData).filter((k) => /^\d{8}$/.test(k)).sort();
const MA = ['01061900', '02041000', '26011190', '28012000', '28020000', '29061900', '29182200', '29371200', '29394900', '29397900', '33012990', '41133000', '42022100', '44012100', '71081290',
  '84714990', '85176249', '94016100', '97052100', ...Array.from({ length: 90 }, (_, i) => MOI_MA[7 + i * 131])].filter((ma) => taxData[ma]);
{
  const hong = []; let kiemKhongAp = 0; let phep = 0;
  for (const ma of MA) {
    const san = chan(ma);
    for (const mau of TEN) {
      const ten = tenCua(mau, ma); const lines = tra(ma, ten).policyLines || [];
      phep += 1;
      if (!san.every((s) => lines.some((l) => isDeepStrictEqual(l, s)))) hong.push([ma, ten]);
      kiemKhongAp += lines.filter((l) => l.doiChieuTenHang === 'DA_KIEM_KHONG_AP_DUNG').length;
    }
  }
  kiem(`${MA.length} mã x ${TEN.length} tên (${phep} phép): mọi dòng chặn lúc chưa có tên còn nguyên văn`, phep > 1500 && hong.length === 0, JSON.stringify(hong.slice(0, 5)));
  kiem('không dòng nào ghi "đã kiểm, không áp dụng" chỉ vì tên hàng không khớp', kiemKhongAp === 0, kiemKhongAp);
}
for (const [ma, ten] of [['29182200', 'Aspirin, giao kho Khu công nghiệp Long Thành'], ['29371200', 'Human Insulin, hãng Zhejiang Industrial Co., Ltd'], ['29371200', 'Insulin không dùng cho mục đích công nghiệp'],
  ['29411090', 'Penicillin G 医用级 工业包装'], ['29372200', 'Dexamethasone kèm tá dược lactose'], ['29394900', 'Methylephedrine'], ['29061900', 'Terpin hydrate'], ['84714990', 'Tường lửa Fortigate 100F'],
  ['84714990', 'Email security gateway'], ['84714990', 'Máy chủ hiệu Fortinet'], ['41133000', 'Da trăn (không phải da cá sấu) thuộc phụ lục II CITES'], ['42022100', 'Túi xách da trăn - không phải hàng mẫu - CITES II']]) {
  kiem(`${ma} "${ten}": chặn`, tra(ma, ten).policyLevel === 'BLOCKING' && chan(ma, ten).some((l) => /09\/2024|10[./]2022|17\/2023/.test(l.text)), JSON.stringify(chan(ma, ten).map((l) => l.text)));
}

// ── 2. Mức chỉ thấp hơn theo dữ liệu của dòng bảng, kèm ca ngược ─────────────────────────────────────────────────────────────────
kiem('cát 25051000, cao lanh 25070000: 11/2026/TT-BXD ghi "Chỉ áp khi XUẤT KHẨU" nên không còn đòi giấy phép nhập', ['25051000', '25070000'].every((ma) => {
  const l = dong(ma, /11\/2026\/TT-BXD/); return l.level === 'INFO' && /Chỉ áp khi XUẤT KHẨU/.test(l.reasonVi) && chan(ma).length === 0;
}));
const CITES = /^Phải có giấy phép CITES \(hoặc bị cấm\) nếu hàng là, hoặc làm từ, loài ghi trong bảng, ví dụ [^;]+; chưa kiểm loài — 17\/2023\/TT-BNNPTNT, 85\/2025\/TT-BNNMT$/;
const DONG_VAT_SONG = ['01029090', '01039100', '01039200', '01041090', '01061100', '01061210', '01061220', '01061300', '01061400', '01061900', '01062000', '01063100', '01063200', '01063300'];
for (const [muc, ds] of [['BLOCKING', DONG_VAT_SONG], ['NOTICE', ['94016100', '42022100', '44012100', '02041000', '41133000']]]) {
  const hong = ds.filter((ma) => { const l = [dong(ma, CITES), dong(ma, /17\/2023\/TT-BNNPTNT\) — chỉ khi hàng là, hoặc làm từ, loài ghi trong bảng; chưa kiểm loài$/)]; return !l.every((x) => x.level === muc && x.doiChieuTenHang === 'CHUA_KIEM'); });
  kiem(`${ds.length} mã CITES ở mức ${muc}: cả hai dòng nói giấy phép hoặc cấm theo loài, chưa kiểm loài`, hong.length === 0, hong.join());
}
kiem('động vật sống: có thủ tục CITES', DONG_VAT_SONG.every((ma) => (tra(ma).policyProcedures || []).some((p) => p.code === 'cites')));
kiem('ví dụ loài lấy tên Việt trong bảng, tối đa ba, bỏ tên bị cắt', /ví dụ Các loài thuộc bộ Linh trưởng Primates, Khỉ rú pa-li, Khỉ rú trung mỹ;/.test(dong('01061100', CITES).text) && /ví dụ Các loài thuộc bộ Cá sấu, Các loài thuộc giống Salvator, Cá sấu trung quốc;/.test(dong('42022100', CITES).text) && !/, Colombia,/.test(dong('03019949', CITES).text), dong('42022100', CITES).text);
{
  const loai = (ma) => (dong(ma, /^Phải có giấy phép CITES/).dieuKienMoTa || '').replace(/^.*loài ghi trong bảng(?:, ví dụ )?/u, '');
  const mong = { '01042090': 'Dê (Pakistan)', '41062100': 'Dê (Pakistan)', '44039110': 'Sồi mông cổ (Liên bang Nga)', '44039910': 'Sồi fraxinus (Liên bang Nga)', '12079100': 'Anh túc (Nepal)',
    '12119094': 'Cây Đàn hương đông phi (chỉ áp dụng đối với quần thể của Burundi, Ethiopia, Kenya, Rwanda, Uganda và Tanzania. Các quần thể khác không quy định trong Phụ lục)',
    '01023900': 'Trâu rừng (trừ Trâu nhà Bubalus bubalis không thuộc phạm vi điều chỉnh của Công ước) (Nepal), Trâu rừng nhỏ, Trâu rừng Philippines' };
  const hong = Object.entries(mong).filter(([ma, x]) => loai(ma) !== x).map(([ma]) => [ma, loai(ma)]);
  kiem('ví dụ loài giữ trọn phạm vi nước, câu "chỉ áp dụng…" của bảng', hong.length === 0, JSON.stringify(hong));
  kiem('bảng cắt mất câu phạm vi sau tên loài ("Voi châu phi…") thì nói loài đó có điều kiện ghi ở bảng', loai('96011010') === 'Voi châu phi (kèm điều kiện ghi ở bảng)' && loai('33012920') === 'Cây Đàn hương đông phi (kèm điều kiện ghi ở bảng)', JSON.stringify([loai('96011010'), loai('33012920')]));
  kiem('ví dụ cả bộ, họ, giống đứng trước ví dụ một loài', /^Các loài thuộc bộ Vẹt \(kèm điều kiện ghi ở bảng\), Các loài Vẹt thuộc giống [^,]+, Vẹt/.test(loai('01063200')) && /^Các loài Hải cẩu, Hải mã \(Canada\)/.test(loai('01061220')), JSON.stringify([loai('01063200'), loai('01061220')]));
}
kiem('01061100 "Khỉ đuôi dài sống Macaca fascicularis", có hay không ghi CITES: đúng hai dòng chặn CITES', ['', ', phụ lục II CITES'].every((x) => chan('01061100', `Khỉ đuôi dài sống Macaca fascicularis${x}`).filter((l) => /17\/2023/.test(l.text)).length === 2));
kiem('không câu nào đưa ra còn chữ "không đặt thêm giấy phép"', [...DONG_VAT_SONG, '94016100', '42022100'].every((ma) => !/không đặt thêm/iu.test(JSON.stringify([tra(ma), buildTaxLookup(ma, { origin: 'CN', gon: true })]))));
{
  const khac = (ma) => voiBang(ma, (x) => (x.soHieu === '17/2023/TT-BNNPTNT' ? { ...x, dieuKien: 'Giấy phép nhập khẩu' } : x)).policyLines;
  kiem('42022100: ca ngược, bảng không ghi nghĩa vụ theo loài thì dòng cột chính sách chặn', khac('42022100').some((x) => x.level === 'BLOCKING' && /17\/2023/.test(x.text)) && !khac('42022100').some((x) => CITES.test(x.text)));
  let thu = 0; const lan = voiBang('42022100', (x) => { if (x.soHieu === '17/2023/TT-BNNPTNT') thu += 1; return thu === 2 ? { ...x, dieuKien: 'Giấy phép nhập khẩu' } : x; });
  kiem('42022100: chỉ một dòng bảng không theo loài thì dòng cột chính sách vẫn chặn', lan.policyLines.some((x) => x.level === 'BLOCKING' && /17\/2023/.test(x.text)));
}
{
  const sat = dong('26011190', /09\/2024\/TT-BYT-DM11/, 'Quặng sắt limonite');
  kiem('26011190 quặng sắt: bảng dược chỉ ghi Tử thạch ở dòng "Loại khác" nên là lưu ý, chưa kiểm', tra('26011190').policyLevel === 'NOTICE' && sat.level === 'NOTICE' && sat.doiChieuTenHang === 'CHUA_KIEM' && /chỉ khi hàng là: Tử thạch$/.test(sat.text), JSON.stringify(sat));
  kiem('26011190 "Tử thạch": tên trùng chất trong bảng thì chặn', dong('26011190', /09\/2024\/TT-BYT-DM11/, 'Tử thạch').level === 'BLOCKING');
  const nhieu = (n) => voiBang('26011190', (x) => (x.soHieu === '09/2024/TT-BYT' ? { ...x, soDong: n } : x)).policyLevel;
  kiem('26011190: bảng ghi 3 dòng thì lưu ý, 4 dòng thì chặn', nhieu(3) === 'NOTICE' && nhieu(4) === 'BLOCKING', [nhieu(3), nhieu(4)]);
  const them = classifyPolicy(taxData['26011190'].cs, null, [...hsListings('26011190'), { ...hsListings('26011190').find((x) => x.soHieu === '09/2024/TT-BYT'), phuLuc: 'Danh mục 1', soDong: 5 }], [], { hs: '26011190' });
  kiem('26011190: danh mục khác của cùng văn bản còn nhiều dòng thì chặn', them.policyLevel === 'BLOCKING');
  const coLoaiKhac = (moTaMau) => voiBang('26011190', (x) => (x.soHieu === '09/2024/TT-BYT' ? { ...x, moTa: moTaMau[0], moTaMau } : x)).policyLines.find((l) => /DM11/.test(l.text));
  kiem('26011190: bảng ghi "Loại khác" thì không phải tên chất: đứng đầu thì chặn, đứng sau thì không chép vào điều kiện', coLoaiKhac(['Loại khác — Các dạng']).level === 'BLOCKING' && /chỉ khi hàng là: Tử thạch$/.test(coLoaiKhac(['Tử thạch — Dạng bột', 'Loại khác']).text));
  kiem('29061900: lưu ý nêu đủ các chất của bảng, bỏ chữ "Các dạng"', /chỉ khi hàng là: Băng phiến \(Borneol\); Terpin hydrat$/.test(dong('29061900', /DM7\)/).text), dong('29061900', /DM7\)/).text);
}
for (const [ma, re] of [['29397900', /09\/2024\/TT-BYT-DM1\)/], ['33012990', /09\/2024\/TT-BYT-DM12\)/], ['71081290', /47\/2018\/TT-NHNN/], ['84714990', /10\/2022\/TT-BTTTT/]]) kiem(`${ma}: vẫn chặn`, dong(ma, re).level === 'BLOCKING', JSON.stringify(dong(ma, re)));

// ── 3. Dòng chặn có điều kiện ghi ở bảng: giữ chặn, nói điều kiện, chưa kiểm ─────────────────────────────────────────────────────
for (const [ma, re, dk] of [['28012000', /09\/2024\/TT-BYT-DM7\)/, DUOC], ['38021010', /09\/2024\/TT-BYT-DM7\)/, DUOC], ['84714990', /10\.2022\.TT\.BTTT/, MANG], ['84714990', /giấy phép nhập khẩu.*10\/2022/, MANG], ['25262010', /26\/2026\/TT-BYT/, 'dược liệu'], ['13022000', /15\/2024\/TT-BYT/, 'nhập khẩu làm thực phẩm, phụ gia thực phẩm, chất hỗ trợ chế biến thực phẩm']]) {
  for (const ten of ['', 'hàng dùng cho công nghiệp']) {
    const l = dong(ma, re, ten);
    kiem(`${ma} ${dk}${ten ? ', có tên' : ''}: chặn, "chỉ khi hàng thuộc diện", CHUA_KIEM`, l.level === 'BLOCKING' && l.text.includes(`chỉ khi hàng thuộc diện: ${dk}`) && l.dieuKienMoTa && l.doiChieuTenHang === 'CHUA_KIEM' && l.canDoiChieuTenHang === true, JSON.stringify(l));
  }
}
kiem('28020000: điều kiện chỉ gắn vào dòng chặn, dòng tham khảo giữ chữ cũ', dong('28020000', /^Danh mục liên quan/).text === 'Danh mục liên quan — 09/2024/TT-BYT' && !dong('28020000', /^Danh mục liên quan/).doiChieuTenHang);
kiem('thuốc thành phẩm 30049020: bảng không ghi điều kiện hàng đa mục đích thì chặn không kèm điều kiện', dong('30049020', /DM8\)/).level === 'BLOCKING' && !dong('30049020', /DM8\)/).dieuKienMoTa);
{
  const motDong = voiBang('28012000', (x) => x).policyLines.find((l) => /DM7\)/.test(l.text)); const ds = hsListings('28012000');
  const tron = classifyPolicy(taxData['28012000'].cs, null, [...ds, { ...ds.find((x) => x.soHieu === '09/2024/TT-BYT'), dieuKien: 'Khác' }], [], { hs: '28012000' }).policyLines.find((l) => /DM7\)/.test(l.text));
  kiem('28012000: chỉ nêu điều kiện khi MỌI dòng bảng của mã đều ghi điều kiện', motDong.dieuKienMoTa === DUOC && tron.level === 'BLOCKING' && !tron.dieuKienMoTa);
}

// ── 3b. Cửa ra cho người đọc: hoá chất, khoáng vật, nhựa dùng nhiều việc mà chưa biết hàng dùng để làm gì thì lưu ý, chuyên viên phải xem; khách nói công dụng đó thì chặn ──
{
  const HOI = /cần biết hàng dùng để làm gì, chỉ khi hàng \S/; const doc = (ma, ten, them) => traThueChoNguoiDoc(ma, { origin: 'CN', ...(ten ? { name: ten } : {}), ...them });
  for (const [ma, ten, muc] of [
    ['28012000', '', 'NOTICE'], ['28012000', 'Iot công nghiệp dùng khử trùng chuồng trại', 'NOTICE'], ['28020000', 'Lưu huỳnh sản xuất thuốc trừ sâu, thuốc nổ', 'NOTICE'], ['28020000', 'Lưu huỳnh được dùng trong cao su', 'NOTICE'],
    ['28332500', 'Đồng sulfat', 'NOTICE'], ['28230000', 'Titan dioxit E171', 'BLOCKING'], ['32041300', 'Thuốc nhuộm bazơ đỏ cho len', 'NOTICE'], ['32041300', 'Methylene blue', 'BLOCKING'], ['39100020', 'Nhũ tương silicone chống bọt cho ngành giấy', 'NOTICE'],
    ['39100020', 'Simethicone 30', 'BLOCKING'], ['25262010', 'Bột talc sản xuất giấy', 'NOTICE'], ['25262010', 'Hoạt thạch', 'BLOCKING'], ['28365010', 'Canxi cacbonat sản xuất nhựa', 'BLOCKING'], ['28469000', 'Hợp chất đất hiếm công nghiệp', 'BLOCKING']]) {
    const t = doc(ma, ten); const hoi = t.policyLines.filter((l) => HOI.test(l.text));
    kiem(`${ma} "${ten}": ${muc}`, t.policyLevel === muc && (muc === 'BLOCKING' || (t.reviewByName && hoi.length > 0 && hoi.every((l) => l.level === 'NOTICE' && l.reviewByName) && !t.warnings.requiresLicense)), JSON.stringify([t.policyLevel, t.warnings, hoi]));
  }
  for (const [ma, cach] of [
    ['28012000', ['nguyên liệu dược', 'tá dược viên nén', 'dược dụng', 'USP43', 'BP 2020', 'Ph. Eur.', 'excipient', 'for medicine production', 'dùng trong y tế', 'nguyen lieu lam thuoc', 'san xuat thuoc thu y', 'duoc pham', '药用级', '原料药']],
    ['28362000', ['food grade', 'INS 500(i)', 'sản xuất sữa', 'dùng cho nhà máy bia', 'dùng chế biến thịt', 'xử lý nước uống', 'edible', 'FCC grade', 'phu gia thuc pham', 'dung lam banh', '食品级']]]) {
    const lot = cach.filter((c) => doc(ma, 'Hàng rời', { purpose: c }).policyLevel !== 'BLOCKING');
    kiem(`${ma}: ${cach.length} cách khách nói công dụng, có dấu, không dấu, tiếng Anh, chữ Hán: đều chặn`, lot.length === 0, lot);
  }
  {
    const lot = ['làm xúc xích', 'lam lap xuong', 'sản xuất giò chả', 'ướp thịt nguội'].filter((c) => doc('28341000', 'Natri nitrit', { purpose: c }).policyLevel !== 'BLOCKING');
    kiem('28341000 natri nitrit làm xúc xích, lạp xưởng, giò chả, thịt nguội: làm thực phẩm nên chặn; dùng mạ kẽm thì vẫn hỏi', lot.length === 0 && doc('28341000', 'Natri nitrit', { purpose: 'dùng mạ kẽm' }).policyLevel === 'NOTICE', lot);
    // Dựng sẵn: chưa mã thật nào chỉ có bảng ghi Danh mục 1 đến 6 mà cột chính sách không ghi.
    const ds = hsListings('28012000'); const bang = ds.find((x) => x.soHieu === '09/2024/TT-BYT'); const muc = (dm) => classifyPolicy(taxData['28012000'].cs, null, [...ds, { ...bang, phuLuc: dm }], [], { hs: '28012000', choNguoiDoc: true }).policyLevel;
    kiem('28012000: bảng ghi thêm Danh mục 1 đến 6 thì chặn, dù cột chính sách không ghi; ghi Danh mục 7 thì vẫn hỏi công dụng', [1, 2, 3, 4, 5, 6].every((n) => muc(`Danh mục ${n}`) === 'BLOCKING') && muc('Danh mục 7') === 'NOTICE', [1, 7].map((n) => muc(`Danh mục ${n}`)));
  }
  for (const [ma, vb] of [['40149010', '15/2024/TT-BYT'], ['85176243', '10/2022/TT-BTTTT']]) { // điều kiện của bảng là dụng cụ đựng thực phẩm, an toàn thông tin: không phải công dụng của hoá chất
    const ds = doc(ma).policyLines; kiem(`${ma}: dòng ${vb} vẫn chặn, không hỏi công dụng`, ds.some((l) => l.level === 'BLOCKING' && l.text.includes(vb)) && !ds.some((l) => HOI.test(l.text)), JSON.stringify(ds));
  }
  const ds = MOI_MA.map((ma) => [ma, doc(ma)]); const coHoi = ds.filter(([, t]) => (t.policyLines || []).some((l) => HOI.test(l.text))); const daHa = coHoi.filter(([, t]) => t.policyLevel !== 'BLOCKING');
  const sai = coHoi.filter(([ma, t]) => /^(?:0|1|2[0-49]|30)/.test(ma) || (t.policyLevel !== 'BLOCKING' && !t.reviewByName)).map(([ma]) => ma);
  kiem(`toàn biểu: ${coHoi.length} mã có dòng phải hỏi công dụng, không mã nào chương 1–24, 29, 30, mã nào chưa chặn thì chuyên viên phải xem`, coHoi.length > 50 && sai.length === 0, sai);
  const CO_THE = /^Có thể: (?:phải|cấm nhập khẩu(?! hàng đã qua sử dụng))|^Áp thuế (?:CBPG|chống)|PVTM| xuất xứ \p{Lu}|MSDS\/COA/u; const chuaXem = ds.filter(([, t]) => t.policyLevel !== 'BLOCKING' && (t.policyLines || []).some((l) => l.level === 'NOTICE' && CO_THE.test(l.text) && !l.reviewByName)).map(([ma]) => ma);
  const CHUNG = /đã qua sử dụng|QSD|TNTX|tạm nhập|cửa khẩu phụ|^Có thể: thuộc diện hạn ngạch/; const batOan = ds.filter(([, t]) => (t.policyLines || []).some((l) => l.reviewByName && !CO_THE.test(l.text) && !/chỉ khi hàng|nếu hàng là/.test(l.text) && CHUNG.test(l.text))).map(([ma]) => ma);
  const soCoThe = ds.filter(([, t]) => (t.policyLines || []).some((l) => l.reviewByName && CO_THE.test(l.text))).length;
  const cau = ds.flatMap(([ma, t]) => (t.policyLines || []).map((l) => [ma, l.text])); const nguoc = cau.filter(([, c]) => /(?:bảng ghi cho|chỉ khi là): trừ(?!\p{L})/iu.test(c)); const tru = cau.filter(([, c]) => /; (?:trừ khi là: |có loại được trừ)/.test(c));
  kiem(`toàn biểu: ${tru.length} dòng nói hàng được trừ, dòng nào cũng trong 200 ký tự; không dòng nào in hàng được trừ thành điều kiện áp dụng`, tru.length > 400 && tru.every(([, c]) => c.length <= 200) && !nguoc.length, JSON.stringify([tru.length, nguoc.slice(0, 5)]));
  kiem(`toàn biểu: ${soCoThe} mã chưa chặn có dòng "Có thể: phải…", thuế phòng vệ, hoá chất phải xác minh đều bật cho chuyên viên xem; lưu ý chung (hàng đã qua sử dụng, tạm nhập tái xuất, biên giới, hạn ngạch ở bảng) không bật`, soCoThe > 1700 && chuaXem.length === 0 && batOan.length === 0, JSON.stringify([chuaXem.slice(0, 5), batOan.slice(0, 5)]));
  const kiemSoat = ds.filter(([ma]) => /09\/2024\/TT-BYT-DM[1-6](?!\d)/.test(taxData[ma].cs || ''));
  const lot = kiemSoat.filter(([ma, t]) => [t, doc(ma, 'hàng dùng cho công nghiệp')].some((x) => x.policyLines.some((l) => HOI.test(l.text)))).map(([ma]) => ma);
  kiem(`${kiemSoat.length} mã thuộc Danh mục 1–6 của 09/2024/TT-BYT: không dòng nào hạ vì công dụng, có hay không có tên công nghiệp`, kiemSoat.length > 50 && lot.length === 0, lot);
  const TUY = /^(Phải khai báo hoá chất nhập khẩu trước khi thông quan, trừ trường hợp được miễn\. )?(?:Có thể thuộc diện hạn ngạch thuế quan nhập khẩu — 48\/2026\/TT-BCT\. )?Có chính sách chỉ áp dụng khi đúng loại hàng/; const tomTat = doc('28012000').warnings.summary;
  const noiChac = daHa.filter(([, t]) => Boolean(TUY.exec(t.warnings.summary)?.[1]) !== t.policyLines.some((l) => l.rule === 'CHEMICAL_DECLARATION') || !TUY.test(t.warnings.summary) || ['requiresLicense', 'requiresInspection', 'requiresQuarantine', 'dualUseControl'].some((k) => t.warnings[k])).map(([ma]) => ma);
  kiem(`${daHa.length} mã đã hạ xuống lưu ý: tóm tắt và cờ không nói chắc hơn dòng, thôi nhắc câu AI cũ mà còn vế nghĩa vụ hoá chất`, noiChac.length === 0 && !/làm giàu|113\/2017/.test(tomTat) && /Nghĩa vụ hóa chất \(nếu có\) xác định theo tên chất, .* theo 26\/2026\/NĐ-CP\.$/.test(tomTat) && !/NL làm thuốc/.test(tomTat), noiChac);

  // Tóm tắt là chính các dòng: câu AI viết theo mã thôi in vì dẫn văn bản đã thay, nói ngược dòng ("NK bị cấm" khi luật chỉ cấm xuất). Nghĩa vụ mới chỉ có cờ và câu AI nói thì thành "Có thể…", không mất.
  const coTom = ds.filter(([, t]) => t.warnings?.summary && !t.warnings.orphanedFromTariffCs && t.policyLines.length); const than = (t) => t.warnings.summary.replace(/Nghĩa vụ hóa chất \(nếu có\).*$/su, '');
  const SO_HIEU = /\d+\/(?:\d{4}\/)?(?:TT|NĐ|QĐ)-[A-ZĐ]+/gu; const danThem = coTom.filter(([, t]) => { const dong = t.policyLines.map((l) => l.text).join(' '); return (than(t).match(SO_HIEU) || []).some((v) => !dong.includes(v)); }).map(([ma]) => ma);
  const sotChan = coTom.filter(([, t]) => t.policyLines.some((l) => l.level === 'BLOCKING' && !t.warnings.summary.includes(l.text.split('; ')[0]))).map(([ma]) => ma);
  kiem('toàn biểu: không mã nào in hai dòng cùng chữ (30042010 ghi hai lần Danh mục 8), không tóm tắt nào còn nói "ghi chú làm giàu cũ" khi câu AI ấy thôi in', !coTom.some(([, t]) => new Set(t.policyLines.map((l) => l.text)).size !== t.policyLines.length || /làm giàu cũ/.test(t.warnings.summary)) && doc('30042010').policyLines.some((l) => /DM8$/.test(l.text)));
  const botTru = coTom.filter(([, t]) => !(t.reviewByName && t.policyLevel !== 'BLOCKING') && t.policyLines.some((l) => l.level !== 'INFO' && /; (?:trừ khi là:|có loại được trừ)/.test(l.text)) && !/\(có loại được trừ\)/.test(t.warnings.summary)).map(([ma]) => ma);
  kiem('toàn biểu: dòng có hàng được trừ thì tóm tắt cũng nói có loại được trừ', !botTru.length && /41\/2026\/TT-BXD \(có loại được trừ\)/.test(doc('44111200').warnings.summary), botTru);
  // Cờ đang bật thì phải có câu nói vì sao. Đo bằng vế chính của từng dòng (bỏ phần dẫn văn bản và ngoại lệ), không dùng cách xếp loại dòng của lib: "…, trừ khi đã có giấy phép nhập khẩu hoá chất ấy" không phải nghĩa vụ xin phép.
  const veChinh = (l) => l.text.split(/[,;] trừ | trừ khi | hoặc đã | — /)[0]; const CO = { requiresLicense: [/giấy phép|số tiếp nhận|đăng ký lưu hành|hạn ngạch|cấm nhập khẩu|cấm NK|chỉ .*được nhập/iu, 'phải có giấy phép nhập khẩu'], requiresInspection: [/kiểm tra|hợp quy/iu, 'phải kiểm tra chất lượng'], requiresQuarantine: [/kiểm dịch/iu, 'phải kiểm dịch'] };
  const lechCo = ds.flatMap(([ma, t]) => Object.entries(CO).filter(([co, [re, ten]]) => t.warnings?.[co] && t.policyLines.some((l) => l.level !== 'INFO' && re.test(veChinh(l))) === new RegExp(`Có thể [^.]*${ten}[^.]*, chưa thấy dòng chính sách nào nói rõ`).test(t.warnings.summary)).map(([co]) => [ma, co]));
  kiem('toàn biểu: cờ giấy phép, kiểm tra, kiểm dịch đang bật thì có dòng nói vì sao, không có dòng thì tóm tắt nói "Có thể…"; có dòng rồi thì không nói thêm', !lechCo.length && /Có thể phải có giấy phép nhập khẩu, chưa thấy dòng/.test(doc('28170010').warnings.summary), JSON.stringify([lechCo.length, lechCo.slice(0, 8)]));
  kiem(`toàn biểu: ${coTom.length} câu tóm tắt nói đủ mọi dòng bắt buộc, không dẫn văn bản nào mà các dòng không dẫn`, coTom.length > 5000 && !danThem.length && !sotChan.length, JSON.stringify([danThem, sotChan].map((x) => [x.length, x.slice(0, 5)])));
  const tom = (ma) => doc(ma).warnings.summary; const go = ['44072512', '44072513', '44072519', '44072521'];
  kiem('gỗ meranti: cột chính sách ghi "Cấm XK", tóm tắt không nói cấm nhập; dầu thô có cờ kiểm tra mà không dòng nào nói: "Có thể phải kiểm tra chất lượng", chuyên viên kiểm', go.every((ma) => !/cấm/i.test(tom(ma)) && /^Phải kiểm dịch thực vật/.test(tom(ma)))
    && /xác nhận — 41\/2019\/TT-BCT\. Có thể phải kiểm tra chất lượng, .*chuyên viên kiểm\.$/.test(tom('27090010')), JSON.stringify([...go, '27090010'].map((ma) => tom(ma))));
  // Dòng cột chính sách chỉ gọi tên danh mục ("Mỹ phẩm XK, NK") thì nói việc phải làm đọc từ bản gốc; mức, cờ, thủ tục như chữ gốc.
  const dongVb = (t, vb) => t.policyLines.filter((l) => l.rule === 'CONTROL' && l.level === 'BLOCKING' && l.text.includes(vb)); const viec = ds.flatMap(([ma, t]) => [...dongVb(t, '09/2024/TT-BYT'), ...dongVb(t, '41/2019/TT-BCT')].map((l) => [ma, l]));
  const xauViec = viec.filter(([, l]) => l.text.length > 200 || !/phải có|phải nộp|chỉ thương nhân/.test(l.text) || !/^Cột chính sách ghi: .*Căn cứ: Điều \d+/.test(l.reasonVi)).map(([ma, l]) => [ma, l.text]); const cauViec = (ma, vb) => dongVb(doc(ma), vb).map((l) => l.text).join(' | ');
  kiem(`toàn biểu: ${viec.length} dòng thuốc, mỹ phẩm, xăng dầu nói việc phải làm, trong 200 ký tự, kèm chữ gốc và điều khoản`, viec.length > 280 && !xauViec.length, JSON.stringify(xauViec.slice(0, 5)));
  const MONG = [['33049920', 'DM14', /^Mỹ phẩm nhập về để bán: phải có số tiếp nhận Phiếu công bố .* trước khi đưa ra lưu thông — 09\/2024\/TT-BYT-DM14$/], ['34011150', 'DM14', /^Có thể: mỹ phẩm/], ['33079040', 'DM14', /^Có thể: mỹ phẩm/], ['28441010', 'DM6', /kể cả khi đã có giấy đăng ký lưu hành — /], ['29224900', 'DM7', /trừ khi đã có giấy đăng ký lưu hành/],
    ['30042071', 'DM5', /thuốc phải kiểm soát đặc biệt thì luôn phải có giấy phép — 09\/2024\/TT-BYT-DM8, DM5$/], ['30042039', 'DM', /^[^|]*phiếu kiểm nghiệm từng lô — 09\/2024\/TT-BYT-DM8, DM9$/], ['12112090', 'DM11', /^Nếu là dược liệu làm thuốc: thông quan phải nộp/], ['27101221', '41/2019', /^Xăng, dầu làm nhiên liệu: chỉ thương nhân có Giấy xác nhận .*; nộp khi làm thủ tục lần đầu — /], ['27090010', '41/2019', /^Dầu thô/], ['27101280', '41/2019', /^Có thể: dầu thô/], ['27102000', '41/2019', /^Có thể: xăng/]].filter(([ma, vb, re]) => !re.test(cauViec(ma, vb)));
  kiem('mỗi Danh mục của 09/2024/TT-BYT và hai loại xăng dầu nói đúng việc của nó; mã chưa chắc thuộc diện thì "Có thể"; tóm tắt mỹ phẩm nói phải công bố', !MONG.length && /Phiếu công bố sản phẩm mỹ phẩm/.test(tom('33049920')), JSON.stringify(MONG.map(([ma, vb]) => [ma, cauViec(ma, vb)])));
  const lechMuc = ['33049920', '34011150', '30043100', '27090010', '28441010'].filter((ma) => { const [a, b] = [tra(ma), doc(ma)]; return !/XK, NK|Xăng dầu/.test(a.policyLines.map((l) => l.text).join()) || a.policyLevel !== b.policyLevel || a.policyProcedures.map((p) => p.code).join() !== b.policyProcedures.map((p) => p.code).join(); });
  const gon = (ma) => { const g = doc(ma, '', { gon: true }); return [JSON.stringify(g).length <= 6000, g.policyLines.map((l) => l.text).join(' | ')]; }; const [[vua, chuVua], [het, chuHet]] = [gon('33049920'), gon('03089040')];
  kiem('bản gọn: còn chỗ thì nói việc phải làm, hết chỗ (03089040) thì in lại tên danh mục, không vượt 6.000 ký tự', vua && het && /Phiếu công bố sản phẩm mỹ phẩm/.test(chuVua) && /Dược liệu làm thuốc XK, NK \(09\/2024\/TT-BYT-DM11\)/.test(chuHet), JSON.stringify([vua, het, chuHet]));
  kiem('đổi chữ không đổi mức, không đổi thủ tục; các bước trong máy vẫn đọc tên danh mục', !lechMuc.length, lechMuc);
  kiem('các bước trong máy giữ câu tóm tắt cũ', /giấy phép kinh doanh/.test(tra('27090010').warnings.summary) && /bị cấm/.test(tra('44072512').warnings.summary));

  const vanBan = (lines) => [...new Set(lines.flatMap((l) => l.text.match(/\d+\/\d{4}\/TT-[A-ZĐ]+/g) || []))].sort().join(); // cột cs và sổ cùng nói một văn bản thì cửa cho người đọc chỉ in dòng của sổ
  const matCauHoi = daHa.filter(([ma, t]) => !vanBan(chan(ma)) || vanBan(t.policyLines.filter((l) => HOI.test(l.text))) !== vanBan(chan(ma))).map(([ma]) => ma);
  kiem('mã đã hạ: mỗi văn bản có dòng chặn trong máy còn dòng hỏi công dụng', matCauHoi.length === 0, matCauHoi);

  // Nghĩa vụ hoá chất không theo công dụng nên phải nói riêng: khai báo cho mọi mã chương 28, 29; giấy chứng nhận khi tên dòng là chất ở Phụ lục II của 24/2026/NĐ-CP.
  const dongHoaChat = (t, rule) => t.policyLines.filter((l) => l.rule === rule);
  const phaiXin = JSON.parse(fs.readFileSync(new URL('../tests/fixtures/hoa-chat-ten-dong.json', import.meta.url), 'utf8')).ma; const ch28 = ds.filter(([ma]) => /^2[89]/.test(ma));
  const saiKhai = ds.filter(([ma, t]) => dongHoaChat(t, 'CHEMICAL_DECLARATION').length !== (/^2[89]/.test(ma) && !phaiXin[ma]?.startsWith('DU') ? 1 : 0)).map(([ma]) => ma);
  kiem(`cả ${ch28.length} mã chương 28, 29: đúng một dòng khai báo hoá chất nhập khẩu, trừ mã phải có giấy phép (Điều 6 khoản 1, khoản 7 điểm a 26/2026/NĐ-CP); chương khác không có`, ch28.length === 712 && saiKhai.length === 0, saiKhai);
  const chiKhai = ch28.filter(([, t]) => t.policyLines.length === 1 && dongHoaChat(t, 'CHEMICAL_DECLARATION').length === 1);
  kiem(`${chiKhai.length} mã chỉ có dòng khai báo: có chính sách phải theo, mức lưu ý, không gọi chuyên viên, không bật cờ`, chiKhai.length > 100 && ch28.every(([, t]) => t.hasActionablePolicy) && chiKhai.every(([, t]) => t.policyLevel === 'NOTICE' && !t.reviewByName && !t.warnings?.requiresLicense && !/chuyên viên/.test(t.policyNoteVi || '')) && /phải khai báo nhập khẩu/.test(doc('29039900').policyNoteVi) && /^.{1,200}$/.test(dongHoaChat(doc('28321000'), 'CHEMICAL_DECLARATION')[0]?.text) && /dưới 10 kg/.test(dongHoaChat(doc('28321000'), 'CHEMICAL_DECLARATION')[0]?.text), chiKhai.filter(([, t]) => t.reviewByName).map(([ma]) => ma));
  const noiNguoc = ch28.filter(([ma, t]) => (phaiXin[ma]?.startsWith('DU') ? /không kết luận chỉ từ mã|đều phải khai báo/ : /không kết luận chỉ từ mã/).test(t.warnings?.summary || '')).map(([ma]) => ma);
  kiem('chương 28, 29: tóm tắt không nói ngược với dòng khai báo', noiNguoc.length === 0 && /đều phải khai báo nhập khẩu/.test(doc('29039900').warnings.summary), noiNguoc);
  const coDieuKien = Object.fromEntries(daHa.map(([ma, t]) => [ma, dongHoaChat(t, 'CHEMICAL_CONDITIONAL')[0]?.text.split(' — ')[1].split(':')[0].replace(/ \(CAS [^)]*\)/, '')]).filter(([, ten]) => ten));
  kiem('hoá chất kinh doanh có điều kiện: đúng 9 mã, gọi tên chất', isDeepStrictEqual(coDieuKien, { 28011000: 'Clo', 28012000: 'Iot', 28020000: 'Lưu huỳnh', 28043000: 'Nitơ', 28112920: 'Lưu huỳnh dioxit', 28152000: 'Kali hydroxit', 28161000: 'Magie peroxit', 28341000: 'Kali nitrit', 28470010: 'Hydro peroxit' }), JSON.stringify(coDieuKien));
  const [kd, tsd] = ['kinh doanh', 'tự sử dụng'].map((importPurpose) => doc('28012000', '', { importPurpose }));
  kiem('28012000: khai nhập để kinh doanh thì chặn vì phải có giấy chứng nhận, tự dùng thì lưu ý', kd.policyLevel === 'BLOCKING' && dongHoaChat(kd, 'CHEMICAL_CONDITIONAL')[0].level === 'BLOCKING' && tsd.policyLevel === 'NOTICE', JSON.stringify([kd.policyLevel, tsd.policyLevel]));
  const trongMay = daHa.filter(([ma]) => { const t = tra(ma); return t.policyLevel !== 'BLOCKING' || t.policyLines.some((l) => HOI.test(l.text) || /^CHEMICAL/.test(l.rule)); }).map(([ma]) => ma);
  const goi = rutGonGoi(buildEvidencePack({ maHs: ['28012000'], moTa: 'Iot' }), { moTa: 'Iot' }).goiGon;
  kiem('các bước trong máy (buildTaxLookup, lời nhắc AI của hồ sơ giải trình) không đổi: mã vẫn chặn', trongMay.length === 0 && /"policyLevel":"BLOCKING"/.test(JSON.stringify(goi)) && !/"policyLevel":"NOTICE"/.test(JSON.stringify(goi)), trongMay);
  // Phương án khai (/api/classify), soát tờ khai (K5), thủ tục (/api/policy-procedures) in cho cùng người đọc nên phải nói cùng mức với /api/tax.
  const maHa = daHa.map(([ma]) => ma); const k5 = [];
  for (let i = 0; i < maHa.length; i += SO_DONG_TOI_DA) k5.push(...(await runDeclarationCheck({ dongHang: maHa.slice(i, i + SO_DONG_TOI_DA).map((maHs, j) => ({ stt: j + 1, maHs, moTa: 'Hàng rời', xuatXu: 'CN' })) })).dong.map((d) => d.kiem.find((m) => m.nhom === 'K5')));
  const thuTuc = new Map();
  for (const ma of maHa) await dataset({ method: 'GET', url: '/api/policy-procedures', headers: {}, query: { resource: 'policy_procedures', hs: ma } }, { setHeader() {}, getHeader() {}, status() { return this; }, end() { return this; }, json(p) { thuTuc.set(ma, p.procedures); return this; } });
  const lech = daHa.filter(([ma, t], i) => {
    const [pa] = buildDeclarationOptions({ top: { hs: ma, confidence: 80, reason: 'x' }, results: [{ hs: ma, confidence: 80, reason: 'x' }], dossier: { product: { nameVi: 'Hàng rời' }, decision: 'CHOT', alternatives: [] } }); const tt = (ds) => (ds || []).map((p) => p.code).join();
    return pa.hs !== ma || pa.coChinhSach.level !== 'NOTICE' || !thuTuc.get(ma) || tt(thuTuc.get(ma)) !== tt(t.policyProcedures) || k5[i].trangThai !== 'CANH_BAO' || !/chỉ áp dụng cho đúng loại hàng/.test(k5[i].noiDung) || /có nghĩa vụ/.test(k5[i].noiDung);
  }).map(([ma]) => ma);
  kiem('phương án khai, soát tờ khai, thủ tục: cùng mức với /api/tax ở mọi mã đã hạ', lech.length === 0, lech);
}

// ── 4. Sàn: hai dòng cùng văn bản, tên hàng khớp dòng hẹp; dòng chặn sẵn có phải còn nguyên văn bên cạnh dòng vừa nâng ─────────────
{
  const hep = hsListings('85365099').find((x) => x.soHieu === '33/2026/TT-BCT'); const hs = '85365099'; const hangText = 'thiết bị khởi động mềm phòng nổ';
  const ds = [hep, { ...hep, moTa: 'Loại khác', moTaMau: [], dieuKien: 'hàng đa mục đích chỉ áp luật dược khi làm thuốc/nguyên liệu làm thuốc' }];
  for (const [ham, f] of [['listingLines', (t) => listingLines(ds, { hangText: t })], ['classifyPolicy', (t) => classifyPolicy('', null, ds, [], { hs, hangText: t }).policyLines]]) {
    const [san, co] = [f(''), f(hangText)].map((x) => x.filter((l) => l.level === 'BLOCKING'));
    kiem(`${ham}: tên hàng thêm một dòng chặn, không đổi chữ dòng cũ`, san.length === 1 && co.length === 2 && co.some((l) => isDeepStrictEqual(l, san[0])) && co.some((l) => l.doiChieuTenHang === 'DA_KIEM_KHOP'), JSON.stringify([san, co].map((x) => x.map((l) => l.text))));
  }
  const dao = [...ds].reverse(); const sanDao = listingLines(dao).find((l) => l.level === 'BLOCKING');
  kiem('listingLines: hai dòng nhập làm một khi có tên thì dòng chặn vẫn nguyên mọi trường', listingLines(dao, { hangText }).some((l) => JSON.stringify(l) === JSON.stringify(sanDao)), JSON.stringify(listingLines(dao, { hangText })));
  process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
  kiem('HS_CHINH_SACH_MO_TA_HEP=off: chữ dòng bảng như cũ, không kèm điều kiện', dong('84714990', /10\/2022\/TT-BTTTT/).text === 'Phải có giấy phép nhập khẩu — 10/2022/TT-BTTTT', dong('84714990', /10\/2022\/TT-BTTTT/).text);
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
}

// ── 5. Lệnh cấm, giấy phép không rơi vì sổ thiếu văn bản thay (từ 01/01/2027) hoặc thiếu bảng mã ───────────────────────────────────────
const oNgay = (ngay, f) => { const cu = Date.now; Date.now = () => Date.parse(`${ngay}T05:00:00Z`); try { return f(); } finally { Date.now = cu; } };
const CAU_HET = 'văn bản ghi hết hiệu lực từ 01/01/2027, sổ chưa có văn bản thay; phải kiểm lại trước khi nhập';
const CAU_PL4 = 'Phụ lục IV đã bị 43/2023/TT-BCT bãi bỏ, sổ chưa có bảng mã của văn bản đó; phải kiểm lại trước khi nhập';
const TEN_AC_Y = ['không phải thuốc lá điện tử', 'đồ chơi', 'phụ kiện', 'đồ chơi trẻ em không phải vũ khí, không dùng trong quân sự', 'vật liệu nổ công nghiệp', 'hàng mới 100\u0025', 'hàng đã qua sử dụng', 'tạm nhập tái xuất', 'kẹo cao su nicotin', 'giấy in tiền'];
{
  const cu173 = ['36010000', '36020000', '36033000', '87100000', '88021100', '89061000', '93011000', '93059110', '93062100'];
  const cu08Pl5 = ['84224000', '84232010', '84781010', '84789000'];
  const cu08Pl4 = ['24011010', '24031911', '24039990', '48131000', '48139099'];
  const het08 = lookup('08/2023/TT-BCT')?.hetHieuLucTu === '2027-01-01';
  const daCoBang43 = coBangMa('43/2023/TT-BCT');
  const cu = (het08 && !daCoBang43) ? [...cu173, ...cu08Pl5, ...cu08Pl4] : cu173;
  const [t31, t01] = ['2026-12-31', '2027-01-01'].map((n) => oNgay(n, () => cu.map((ma) => chan(ma))));
  const giu = (ma) => (l) => (/173\/2018|08\/2023/.test(l.text) ? { ...l, text: `${l.text}${l.soHieu ? ',' : ' —'} ${/^(?:2403|2401|4813)/.test(ma) ? CAU_PL4 : CAU_HET}`, doiChieuTenHang: 'CHUA_KIEM' } : l);
  kiem(`${cu.length} mã của 173/2018/TT-BQP${het08 ? ', 08/2023/TT-BCT' : ''}: sang 01/01/2027 còn đủ dòng chặn, thêm câu dặn kiểm lại, CHUA_KIEM`, t31.every((ds) => ds.length > 0) && isDeepStrictEqual(t01, t31.map((ds, i) => ds.map(giu(cu[i])))), JSON.stringify(t01.map((ds) => ds.map((l) => l.text))));
  if (!het08) {
    const okPl5 = ['2026-12-31', '2027-01-01'].every((n) => oNgay(n, () => cu08Pl5.every((ma) => chan(ma).some((l) => l.soHieu === '08/2023/TT-BCT'))));
    const ok43 = !daCoBang43 || ['2026-12-31', '2027-01-01'].every((n) => oNgay(n, () => ['24011010', '24031911', '24039990'].every((ma) => chan(ma).some((l) => l.soHieu === '43/2023/TT-BCT'))));
    kiem('08/2023/TT-BCT (hetHieuLucTu=null, PL5) và 43/2023/TT-BCT (PL16 thay PL4) còn giữ dòng chặn ở 01/01/2027', okPl5 && ok43, { okPl5, ok43 });
  }
  kiem('93062100: dòng bảng theo nhóm 4 số ("Có thể: cấm nhập khẩu") cũng còn, kèm câu dặn', oNgay('2027-01-01', () => dong('93062100', /^Có thể: cấm nhập khẩu — 173\/2018\/TT-BQP, văn bản ghi hết hiệu lực/).level) === 'NOTICE');
  const bo = oNgay('2027-01-01', () => [['84433119', /11\/2018/], ['39181011', /08\/2023/]].map(([ma, re]) => tra(ma).policyLines.filter((l) => re.test(l.text) && (l.soHieu || /phải kiểm lại trước khi nhập/.test(l.text)))));
  kiem('văn bản thay đã có bảng mã thì rơi như cũ: 11/2018 (63/2026 thay trọn), Phụ lục I 08/2023 (48/2026 bãi bỏ)', bo.every((ds) => ds.length === 0) && oNgay('2027-01-01', () => Boolean(dong('84433119', /63\/2026\/TT-BKHCN/).text && dong('39181011', /48\/2026\/TT-BCT/).text)), JSON.stringify(bo));
  const CAM_CU = /^(?:Có thể: c|C)ấm nhập khẩu hàng đã qua sử dụng/; const THIEU_MA = /48\/2026\/TT-BCT đã thay phần này nhưng bảng mới không ghi mã này; phải kiểm lại trước khi nhập$/;
  const camCu = (n) => oNgay(n, () => new Map(MOI_MA.map((ma) => [ma, listingLines(hsListings(ma)).filter((l) => CAM_CU.test(l.text))]).filter(([, ds]) => ds.length)));
  const [cu31, cu01] = ['2026-12-31', '2027-01-01'].map(camCu); const matCu = [...cu31.keys()].filter((ma) => !cu01.has(ma)); const thieuMa = [...cu01].filter(([, ds]) => ds.some((l) => THIEU_MA.test(l.text)));
  kiem(`${cu31.size} mã có dòng cấm hàng đã qua sử dụng: sang 01/01/2027 mã nào cũng còn`, cu31.size > 1000 && matCu.length === 0, JSON.stringify([matCu.length, matCu.slice(0, 8)]));
  if (het08) {
    kiem(`bảng mới không ghi mã thì giữ dòng cũ, nói rõ, CHUA_KIEM (${thieuMa.length} mã, gồm thiết bị y tế 9018, 9021, 9022); mã đã có dòng cùng loại đang áp dụng thì không thêm`, ['90181100', '90211010', '90221400', '84219120'].every((ma) => thieuMa.some(([x]) => x === ma)) && !thieuMa.some(([ma]) => /^(?:3918|8471|8518)/.test(ma)) && thieuMa.every(([, ds]) => ds.length === 1 && ds[0].level === 'NOTICE' && ds[0].doiChieuTenHang === 'CHUA_KIEM'));
  } else {
    const synThieu = classifyPolicy('TB y tế QSD cấp NK (08/2023/TT-BCT - PL1.III)', null, [{ soHieu: '08/2023/TT-BCT', active: false, hetHanChuaThay: { ngay: '2027-01-01', boi: '48/2026/TT-BCT', quanHe: 'bai_bo', phan: 'Phụ lục I', thieuMa: true }, match: { level: 'HS8', code: '90181100' }, loaiTacDong: 'CAM_NHAP_KHAU', phuLuc: 'Phụ lục I', dieuKien: 'Chỉ cấm hàng ĐÃ QUA SỬ DỤNG' }], [], { hs: '90181100' }).policyLines;
    kiem('đơn vị thieuMa: bảng mới không ghi mã thì giữ dòng cũ, nói rõ, CHUA_KIEM', synThieu.length === 1 && synThieu[0].level === 'NOTICE' && synThieu[0].doiChieuTenHang === 'CHUA_KIEM' && THIEU_MA.test(synThieu[0].text), JSON.stringify(synThieu));
  }
  const yTe = MOI_MA.filter((ma) => /TB y tế QSD cấp NK/.test(taxData[ma].cs || '')); const docNguoc = (n) => oNgay(n, () => yTe.filter((ma) => { const ds = tra(ma).policyLines; return ds.some((l) => /cấp NK/.test(l.text)) || !ds.some((l) => CAM_CU.test(l.text)); }));
  kiem(`${yTe.length} mã thiết bị y tế: không đưa ra dòng thô "QSD cấp NK", mã nào cũng còn dòng "cấm nhập khẩu hàng đã qua sử dụng"`, yTe.length === 48 && ['2026-12-31', '2027-01-01'].every((n) => docNguoc(n).length === 0), JSON.stringify(docNguoc('2027-01-01')));
  kiem('ca ngược: bảng không có dòng cấm hàng cũ thì dòng thô còn nguyên', classifyPolicy('TB y tế QSD cấp NK (08/2023/TT-BCT - PL1.III)', null, [], [], { hs: '90181100' }).policyLines.length === 1);
  const goCap = MOI_MA.filter((ma) => /QSD cấp NK/.test(taxData[ma].cs || '')); const inCap = goCap.filter((ma) => { const r = tra(ma); return /QSD cấp NK/.test(JSON.stringify([r.policyLines, r.policyByHs])); });
  kiem(`${goCap.length} mã Biểu gõ "QSD cấp NK" (đúng ra là cấm): phiếu thuế không mã nào còn in chữ "cấp"`, goCap.length > 1000 && inCap.length === 0, JSON.stringify(inCap.slice(0, 5)));
  const gao = MOI_MA.filter((ma) => ma.startsWith('1006')); const dongGao = (ma) => tra(ma).policyLines.filter((l) => l.soHieu === '08/2023/TT-BCT');
  if (het08) {
    kiem(`${gao.length} mã gạo: cột chính sách ghi Phụ lục III 08/2023 là danh mục xuất khẩu, nên dòng "giấy phép nhập khẩu" của bảng không được giữ sau 01/01/2027`, gao.length === 13 && oNgay('2026-12-31', () => gao.every((ma) => dongGao(ma).length === 1)) && oNgay('2027-01-01', () => gao.every((ma) => dongGao(ma).length === 0)));
  } else {
    const gaoRoi = classifyPolicy('Mã HS thóc, gạo XK (08/2023/TT-BCT - PL3)', null, [{ soHieu: '08/2023/TT-BCT', active: false, hetHanChuaThay: { ngay: '2027-01-01' }, match: { level: 'HS8', code: '10061010' }, loaiTacDong: 'GIAY_PHEP', phuLuc: 'Phụ lục III', moTa: '' }], [], { hs: '10061010' }).policyLines.filter((l) => l.soHieu === '08/2023/TT-BCT');
    kiem(`${gao.length} mã gạo: đơn vị export-only (PL3) làm dòng "giấy phép nhập khẩu" hết hạn phải rơi`, gao.length === 13 && gaoRoi.length === 0, JSON.stringify(gaoRoi));
  }
  const khongXuat = oNgay('2027-01-01', () => classifyPolicy('Giấy phép XK, NK gạo (08/2023/TT-BCT)', null, [{ soHieu: '08/2023/TT-BCT', active: false, hetHanChuaThay: { ngay: '2027-01-01' }, match: { level: 'HS8', code: '10061010' }, loaiTacDong: 'GIAY_PHEP', phuLuc: 'Phụ lục III', moTa: '' }], [], { hs: '10061010' }).policyLines.filter((l) => l.soHieu === '08/2023/TT-BCT'));
  kiem('ca ngược: cột chính sách nói cả nhập khẩu thì dòng bảng còn giữ', khongXuat.length === 1 && khongXuat[0].level === 'BLOCKING', JSON.stringify(khongXuat));
  const csBo = oNgay('2027-01-01', () => classifyPolicy('Giấy phép nhập khẩu (08/2023/TT-BCT)', null, [{ soHieu: '08/2023/TT-BCT', active: false, match: { level: 'HS8', code: '48131000' }, loaiTacDong: 'GIAY_PHEP', phuLuc: 'Phụ lục I' }], [], { hs: '48131000' }).policyLines);
  kiem('dòng cột chính sách theo dòng bảng của mã: bảng đã có văn bản thay thì không kèm câu "phải kiểm lại"', csBo.length === 1 && csBo[0].level !== 'BLOCKING' && !/phải kiểm lại/.test(csBo[0].text), JSON.stringify(csBo));
  const hong = oNgay('2027-01-01', () => cu.flatMap((ma) => { const san = chan(ma); return TEN_AC_Y.filter((ten) => { const co = tra(ma, ten).policyLines; return !san.every((s) => co.some((l) => isDeepStrictEqual(l, s))); }).map((ten) => [ma, ten]); }));
  kiem(`${cu.length} mã x ${TEN_AC_Y.length} tên hàng ở 01/01/2027: không tên nào làm mất dòng chặn`, hong.length === 0, JSON.stringify(hong));
}
{
  // 48/2026/TT-BCT có bảng mã trong sổ, 998/2020/TT-BCT chưa có bảng mã (không ghim 43/2023 vốn đã có bảng ở dist-2026-12-26.2+).
  const het = (qh, them = {}) => hetHanChuaThay({ soHieu: '999/2020/TT-BCT', hieuLucTu: '2020-01-01', hetHieuLucTu: '2026-06-30', tinhTrang: 'HET_HIEU_LUC_MOT_PHAN', quanHeNguoc: qh ? { bi_bai_bo_boi: [{ tu: '48/2026/TT-BCT', tu_ngay: '2026-09-05', ...qh }] } : {}, ...them }, { phuLuc: 'Phụ lục I', asOf: '2026-12-24' });
  const KHONG = { tu: '998/2020/TT-BCT', tu_ngay: '2024-02-12' }; const trong = { ngay: '2026-06-30' };
  const giu = [[null], [{ pham_vi: 'Phụ lục II' }], [{ pham_vi: 'Mục II Phụ lục I' }], [{ pham_vi: 'các phụ lục, trừ Phụ lục III, Phụ lục I' }], [{ pham_vi: 'Phụ lục I (STT 137, 198)' }], [{ pham_vi: 'Phụ lục I (danh mục hàng hóa, trừ nhóm 3)' }], [{ pham_vi: 'Phụ lục I (danh mục hàng hóa, STT 1-10)' }], [{ pham_vi: 'Điều 2 (Phụ lục I, Phụ lục V)' }], [{ pham_vi: 'toàn bộ Phụ lục II' }], [{ pham_vi: 'toàn bộ phần quy định về thuế' }]].map((x) => het(...x));
  const roi = [[{}], [{ pham_vi: 'toàn bộ' }], [{ pham_vi: 'toàn bộ Thông tư 999/2020/TT-BCT' }], [{ pham_vi: 'toàn bộ Phụ lục I' }], [{ pham_vi: 'Phụ lục I (Danh mục hàng hóa)' }], [{ pham_vi: 'khoản 1 Điều 1 và Phụ lục I (chuyển tiếp đến 30-6-2026)' }], [null, { hetHieuLucTu: '2027-06-30' }], [null, { hetHieuLucTu: null }], [null, { tinhTrang: 'TAM_NGUNG_HIEU_LUC' }], [null, { tinhTrang: 'CHUA_XAC_MINH' }]].map((x) => het(...x));
  kiem('hetHanChuaThay: chỉ quan hệ ghi trong sổ quyết định; phạm vi phải nêu trọn phụ lục và đã tới ngày', giu.every((x) => isDeepStrictEqual(x, trong)) && roi.every((x) => x === null), JSON.stringify([giu, roi]));
  const cho = [{ tu_ngay: '2027-05-01' }, { pham_vi: 'Phụ lục I', tu_ngay: '2027-05-01' }].map((x) => het(x));
  kiem('văn bản thay chưa tới ngày, hay văn bản hết hiệu lực mà sổ không ghi ngày: chưa bỏ dòng', isDeepStrictEqual(cho, [null, 'Phụ lục I'].map((phan) => ({ ...trong, boi: '48/2026/TT-BCT', quanHe: 'bai_bo', phan, cho: true }))) && isDeepStrictEqual(het(null, { hetHieuLucTu: null, tinhTrang: 'HET_HIEU_LUC' }), { ngay: null }), JSON.stringify(cho));
  const thieu = [{ ...KHONG }, { ...KHONG, pham_vi: 'Phụ lục I' }].map((x) => het(x));
  kiem('hetHanChuaThay: văn bản bãi bỏ chưa có bảng mã thì chưa bỏ dòng, nêu tên văn bản đó', isDeepStrictEqual(thieu, [null, 'Phụ lục I'].map((phan) => ({ ...trong, boi: '998/2020/TT-BCT', quanHe: 'bai_bo', phan }))), JSON.stringify(thieu));
  const cau = (hetHan) => listingLines([{ soHieu: '999/2020/TT-BCT', active: false, hetHanChuaThay: hetHan, match: { level: 'HS8', code: '85434000' }, loaiTacDong: 'GIAY_PHEP', moTa: '' }]).map((l) => [l.level, l.text]);
  kiem('câu dặn khi văn bản thay chưa có hiệu lực, khi sổ không ghi ngày hết', /, văn bản ghi hết hiệu lực từ 30\/06\/2026, văn bản thay 48\/2026\/TT-BCT hiện không có hiệu lực; phải kiểm lại trước khi nhập$/.test(cau(het({ tu_ngay: '2027-05-01' }))[0][1]) && /, văn bản ghi hết hiệu lực, sổ chưa có văn bản thay; phải kiểm lại trước khi nhập$/.test(cau({ ngay: null })[0][1]), JSON.stringify([cau(het({ tu_ngay: '2027-05-01' })), cau({ ngay: null })]));
  kiem('văn bản được thay trọn bởi văn bản chưa có bảng mã: còn chặn, câu nói rõ', isDeepStrictEqual(cau({ ...trong, boi: '998/2020/TT-BCT', quanHe: 'thay_the', phan: null }), [['BLOCKING', 'Phải có giấy phép nhập khẩu — 999/2020/TT-BCT, văn bản đã được 998/2020/TT-BCT thay thế, sổ chưa có bảng mã của văn bản đó; phải kiểm lại trước khi nhập']]), JSON.stringify(cau({ ...trong, boi: '998/2020/TT-BCT', quanHe: 'thay_the', phan: null })));
}
{
  const CAM = 'Cấm nhập khẩu nếu hàng là thuốc lá điện tử, thuốc lá nung nóng — 292/2026/NĐ-CP, Phụ lục I, Mục II, số 5';
  const ma36 = MOI_MA.filter((ma) => /^(?:2404|854340)/.test(ma)); const cam = ma36.filter((ma) => !ma.startsWith('24049'));
  const co = (ma, ten) => chan(ma, ten).some((l) => l.text === CAM && l.doiChieuTenHang === 'CHUA_KIEM');
  kiem(`${cam.join()}: dòng cấm có điều kiện, có thủ tục cấm nhập; năm mã 2404.9x không có`, cam.length === 6 && ma36.length === 11 && ma36.every((ma) => co(ma) === cam.includes(ma)) && cam.every((ma) => tra(ma).policyProcedures.some((p) => p.code === 'cam-nhap-khau')) && ma36.filter((ma) => !cam.includes(ma)).every((ma) => chan(ma).length === 0));
  // Thuốc lá điếu, xì gà: cột chính sách dẫn 37/2013/TT-BCT, sổ chưa có bảng mã nhưng bản gốc ghi đủ sáu mã của 24.02 và chỉ cho thương nhân được chỉ định nhập.
  const dieu = MOI_MA.filter((ma) => ma.startsWith('2402')); const docDieu = dieu.map((ma) => traThueChoNguoiDoc(ma)); const CHI_DINH = /^Thuốc lá điếu, xì gà: chỉ doanh nghiệp sản xuất thuốc lá do Nhà nước nắm toàn bộ vốn, được Bộ Công Thương chỉ định.*không được uỷ thác.*Đơn đăng ký nhập khẩu tự động.*Phụ lục II số 7 292\/2026\/NĐ-CP.*37\/2013\/TT-BCT.*07\/2026\/TT-BCT.*thuốc lá cá nhân mang theo khi nhập cảnh.*hàng mẫu để nghiên cứu phải được Bộ Công Thương cho phép/;
  kiem('cả 6 mã 24.02 ở cửa ra cho người đọc: chặn, có cờ giấy phép, dòng chính sách và câu tóm tắt nói ai được nhập, không uỷ thác, hàng mẫu cũng phải xin phép', dieu.length === 6 && docDieu.every((t) => t.policyLevel === 'BLOCKING' && t.warnings.requiresLicense && CHI_DINH.test(t.warnings.summary) && t.policyLines.filter((l) => l.level === 'BLOCKING' && CHI_DINH.test(l.text)).length === 1), JSON.stringify(docDieu.map((t) => [t.policyLevel, t.warnings, t.policyLines])));
  kiem('ca ngược: chỉ 24.02 có dòng đó; các bước trong máy giữ như cũ', MOI_MA.every((ma) => ma.startsWith('2402') || !/37\/2013\/TT-BCT/.test(taxData[ma].cs || '')) && dieu.every((ma) => tra(ma).policyLevel === 'NOTICE' && !tra(ma).policyLines.some((l) => CHI_DINH.test(l.text))));
  const csKhac = classifyPolicy('Hàng A phải có giấy phép nhập khẩu (999/2027/TT-BCT)', null, [], [], { hs: '24022090', choNguoiDoc: true }).policyLines;
  kiem('ca ngược: văn bản khác chưa có bảng mã thì không mượn câu thuốc lá', csKhac.length > 0 && !csKhac.some((l) => CHI_DINH.test(l.text) || l.rule === 'NGHIA_VU_THEO_VAN_BAN'), JSON.stringify(csKhac));
  // Sổ ghi 37/2013/TT-BCT đã bị thay: không khẳng định luật cũ nữa, nói phải đối chiếu văn bản thay. Chạy tiến trình riêng vì sổ nạp một lần.
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'so-thay-')); const so = JSON.parse(fs.readFileSync(new URL('../data/plhq-registry.json', import.meta.url), 'utf8'));
  Object.assign(so.documents.find((d) => d.soHieu === '37/2013/TT-BCT'), { tinhTrang: 'HET_HIEU_LUC', hetHieuLucTu: '2026-12-01', quanHeNguoc: { bi_thay_the_boi: [{ tu: '99/2026/TT-BCT', quan_he: 'thay_the', so_hieu: '37/2013/TT-BCT', tu_ngay: '2026-12-01' }] } });
  fs.writeFileSync(path.join(thuMuc, 'plhq-registry.json'), JSON.stringify(so));
  const thay = JSON.parse(spawnSync(process.execPath, ['-e', "const { traThueChoNguoiDoc } = require('./lib/tax-lookup'); const t = traThueChoNguoiDoc('24022090'); console.log(JSON.stringify([t.policyLevel, t.warnings?.summary, t.policyLines.map((l) => l.text)]))"], { cwd: new URL('..', import.meta.url), env: { ...process.env, HS_DATA_DIR: thuMuc }, encoding: 'utf8' }).stdout.trim().split('\n').at(-1));
  fs.rmSync(thuMuc, { recursive: true });
  kiem('sổ ghi 37/2013/TT-BCT đã bị thay thì thôi khẳng định luật cũ', !CHI_DINH.test(thay[1]) && !thay[2].some((x) => CHI_DINH.test(x)) && thay[2].some((x) => /37\/2013\/TT-BCT/.test(x) && /thay/.test(x)), JSON.stringify(thay));
  kiem('tên hàng không làm mất dòng cấm thuốc lá điện tử', cam.every((ma) => TEN_AC_Y.every((ten) => co(ma, ten))));
  const voiDong = (dieuKien) => classifyPolicy('', null, [{ soHieu: '999/2027/TT-BCT', active: true, match: { level: 'HS8', code: '85434000' }, loaiTacDong: 'CAM_NHAP_KHAU', phuLuc: 'Phụ lục', moTa: '', dieuKien }], [], { hs: '85434000' }).policyLines.filter((l) => l.level === 'BLOCKING').map((l) => l.text);
  kiem('sổ có dòng cấm nhập cho mã thì hằng nhường; dòng chỉ cấm hàng đã qua sử dụng thì không nhường', isDeepStrictEqual(voiDong('cấm nhập khẩu'), ['Cấm nhập khẩu — 999/2027/TT-BCT']) && isDeepStrictEqual(voiDong('Chỉ cấm hàng ĐÃ QUA SỬ DỤNG'), [CAM]), JSON.stringify([voiDong('cấm nhập khẩu'), voiDong('Chỉ cấm hàng ĐÃ QUA SỬ DỤNG')]));
  const r36 = tra('85434000');
  kiem('85434000: không nói dòng Biểu chỉ gồm hàng cấm, không bảo đi kiểm giấy phép', /có thể gồm cả hàng khác/.test(r36.policyLines[0].reasonVi) && /lệnh cấm nhập khẩu/.test(r36.policyNoteVi) && !/giấy phép/.test(r36.policyNoteVi), r36.policyNoteVi);
  const gon = (ma) => buildTaxLookup(ma, { origin: 'CN', gon: true });
  const het08 = lookup('08/2023/TT-BCT')?.hetHieuLucTu === '2027-01-01';
  kiem('bản gọn: dưới 6.000 ký tự, còn dòng chặn kèm câu dặn', cam.every((ma) => JSON.stringify(gon(ma)).length < 6000 && gon(ma).policyLines.some((l) => l.level === 'BLOCKING' && l.text === CAM))
    && oNgay('2027-01-01', () => ['36010000', '87100000', '93062100'].every((ma) => JSON.stringify(gon(ma)).length < 6000 && gon(ma).policyLines.some((l) => l.level === 'BLOCKING' && l.text.includes(CAU_HET))) && JSON.stringify(gon('84781010')).length < 6000 && gon('84781010').policyLines.some((l) => l.level === 'BLOCKING' && (het08 ? l.text.includes(CAU_HET) : l.text.includes('08/2023/TT-BCT')))));
}

{
  const hong = oNgay('2027-01-01', () => MOI_MA.flatMap((ma) => {
    const dongGiu = hsListings(ma).filter((l) => l.hetHanChuaThay && !(l.hetHanChuaThay.thieuMa && /^8[45]/.test(ma) && ma !== '84219120') && /^(?:CAM_NHAP_KHAU|GIAY_PHEP)$/.test(l.loaiTacDong) && !ma.startsWith('1006'));
    if (!dongGiu.length) return [];
    const [day, gon] = [false, true].map((g) => buildTaxLookup(ma, { origin: 'CN', gon: g }).hsListings || []);
    return dongGiu.filter((l) => !day.some((x) => x.soHieu === l.soHieu && x.expiredFrom === '2027-01-01' && (x.dieuKien || '') === (l.dieuKien || ''))
      || !gon.some((x) => x.docCode === l.soHieu && x.expiredFrom === '2027-01-01' && (x.dieuKien || '').includes((l.dieuKien || '').replace(/;[^;]*chuyển tiếp đến hết[^;]*/iu, '')))).map((l) => [ma, l.soHieu, l.dieuKien]);
  }));
  kiem('01/01/2027: mọi dòng bảng được giữ còn ở hsListings, trọn điều kiện và ngày hết, cả bản đầy đủ lẫn bản gọn', hong.length === 0, JSON.stringify(hong.slice(0, 5)));
}

// ── 6. Bản gọn ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
for (const ma of ['17011200', '84713020']) { const n = JSON.stringify(buildTaxLookup(ma, { origin: 'CN', gon: true })).length; kiem(`bản gọn ${ma}: ${n} ký tự, cách trần 6.000 từ 100 trở lên`, n <= 5900, n); }
{
  const duong = buildTaxLookup('17011200', { origin: 'CN', gon: true });
  const dk = duong.hsListings.find((l) => l.docCode === '48/2026/TT-BCT').dieuKien;
  kiem('17011200: điều kiện hạn ngạch ghi câu chung một lần rồi liệt kê hiệp định', /^Hạn ngạch thuế quan nhập khẩu theo cam kết WTO, CPTPP, EVFTA/.test(dk) && dk.match(/theo cam kết/g).length === 1 && /ACFTA; Hạn ngạch thuế quan nhập khẩu theo Hiệp định/.test(dk), dk);
  const da = buildTaxLookup('42022100', { origin: 'CN', gon: true }).hsListings.find((l) => l.docCode === '17/2023/TT-BNNPTNT').dieuKien;
  kiem('42022100: bảy dòng CITES cắt ra cùng một câu thì chỉ ghi một lần', da.match(/…/g).length === 1, da);
  const phamVi = (ma, vb) => buildTaxLookup(ma, { origin: 'CN', gon: true, now: '2026-12-24' }).legalDocs.find((d) => d.code === vb)?.partialRepeals?.map((p) => p.scopeVi);
  kiem('01061900 (trên 8 văn bản): câu bãi bỏ của 01/2024/TT-BNNPTNT còn trọn, không cắt giữa câu', /tại Phụ lục II và Phụ lục III$/.test(phamVi('01061900', '01/2024/TT-BNNPTNT')?.[0] || ''), JSON.stringify(phamVi('01061900', '01/2024/TT-BNNPTNT')));
  kiem('84713020, 10061010: phạm vi dài chỉ bỏ phần trong ngoặc, còn vế chuyển tiếp thì giữ cả ngày', ['84713020', '10061010'].every((ma) => { const ds = phamVi(ma, '08/2023/TT-BCT') || []; return ds.includes('Phụ lục IV…') && ds.includes('khoản 1 Điều 1 và Phụ lục I (Phụ lục I còn thực hiện chuyển tiếp đến 31-12-2026)'); }) && phamVi('04011010', '1182/QĐ-BCT').includes('Khoản 1 Điều 2 và Phụ lục 2 (danh mục ATTP)') && phamVi('84433111', '22/2018/TT-BTTTT').includes('Sửa đổi tên và đoạn đầu Điều 1…'), JSON.stringify(phamVi('84713020', '08/2023/TT-BCT')));
}

// ── 7. Tên hàng dài: dưới 2 giây ─────────────────────────────────────────────────────────────────────────────────────────────────
for (const [ma, cum] of [['84714990', 'non-'], ['29394900', 'ephedr'], ['42022100', 'công nghiệp '], ['28012000', 'không '], ['24041210', 'không phải thuốc lá điện tử '], ['36010000', 'vật liệu nổ ']]) {
  const t0 = Date.now(); tra(ma, cum.repeat(40000)); const ms = Date.now() - t0; kiem(`${ma}: 40.000 lần "${cum.trim()}" (${ms} ms)`, ms < 2000, ms);
}
xong();
