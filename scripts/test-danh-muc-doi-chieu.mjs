import './test-isolate-data.mjs';
// Luật (#3229): dòng chặn tính từ dữ liệu, khi chưa có tên hàng, là SÀN. Tên hàng chỉ thêm hoặc nâng dòng, không bỏ, không hạ, không đổi chữ.
// Mức chỉ thấp hơn khi chính dòng bảng ghi vậy: chỉ áp khi xuất khẩu; bảng dược chỉ ghi vài chất ở dòng "Loại khác". Bảng CITES theo loài là nghĩa vụ có điều kiện:
// động vật sống (Chương 1) giữ chặn, hàng làm từ vật liệu ở chương khác để lưu ý; chương nào cũng nói rõ giấy phép hoặc cấm theo loài, kèm ví dụ.
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-danh-muc-doi-chieu');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { taxData } = require('../lib/data.js');
const { hsListings } = require('../lib/plhq-registry.js');
const { classifyPolicy, listingLines } = require('../lib/policy-levels.js');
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
kiem('ví dụ loài lấy tên Việt trong bảng, tối đa ba, bỏ tên bị cắt', /ví dụ Các loài thuộc bộ Linh trưởng Primates, Khỉ rú pa-li, Khỉ rú trung mỹ;/.test(dong('01061100', CITES).text) && /ví dụ Các loài thuộc bộ Cá sấu, Các loài thuộc giống Salvator, Cá sấu trung quốc;/.test(dong('42022100', CITES).text) && /ví dụ Voi châu phi;/.test(dong('96011010', CITES).text) && !/, Colombia,/.test(dong('03019949', CITES).text), dong('42022100', CITES).text);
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

// ── 4. Sàn: hai dòng cùng văn bản, tên hàng khớp dòng hẹp; dòng chặn sẵn có phải còn nguyên văn bên cạnh dòng vừa nâng ─────────────
{
  const hep = hsListings('85365099').find((x) => x.soHieu === '33/2026/TT-BCT'); const hs = '85365099'; const hangText = 'thiết bị khởi động mềm phòng nổ';
  const ds = [hep, { ...hep, moTa: 'Loại khác', moTaMau: [], dieuKien: 'hàng đa mục đích chỉ áp luật dược khi làm thuốc/nguyên liệu làm thuốc' }];
  for (const [ham, f] of [['listingLines', (t) => listingLines(ds, { hangText: t })], ['classifyPolicy', (t) => classifyPolicy('', null, ds, [], { hs, hangText: t }).policyLines]]) {
    const [san, co] = [f(''), f(hangText)].map((x) => x.filter((l) => l.level === 'BLOCKING'));
    kiem(`${ham}: tên hàng thêm một dòng chặn, không đổi chữ dòng cũ`, san.length === 1 && co.length === 2 && co.some((l) => isDeepStrictEqual(l, san[0])) && co.some((l) => l.doiChieuTenHang === 'DA_KIEM_KHOP'), JSON.stringify([san, co].map((x) => x.map((l) => l.text))));
  }
  const dao = [...ds].reverse(); const sanDao = listingLines(dao).find((l) => l.level === 'BLOCKING');
  kiem('listingLines: hai dòng nhập làm một khi có tên thì dòng chặn vẫn nguyên mọi trường', listingLines(dao, { hangText }).some((l) => isDeepStrictEqual(l, sanDao)), JSON.stringify(listingLines(dao, { hangText })));
  process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
  kiem('HS_CHINH_SACH_MO_TA_HEP=off: chữ dòng bảng như cũ, không kèm điều kiện', dong('84714990', /10\/2022\/TT-BTTTT/).text === 'Phải có giấy phép nhập khẩu — 10/2022/TT-BTTTT', dong('84714990', /10\/2022\/TT-BTTTT/).text);
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
}

// ── 5. Bản gọn ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
for (const ma of ['17011200', '84713020']) { const n = JSON.stringify(buildTaxLookup(ma, { origin: 'CN', gon: true })).length; kiem(`bản gọn ${ma}: ${n} ký tự, cách trần 6.000 từ 100 trở lên`, n <= 5900, n); }
{
  const duong = buildTaxLookup('17011200', { origin: 'CN', gon: true });
  const dk = duong.hsListings.find((l) => l.docCode === '48/2026/TT-BCT').dieuKien;
  kiem('17011200: điều kiện hạn ngạch ghi câu chung một lần rồi liệt kê hiệp định', /^Hạn ngạch thuế quan nhập khẩu theo cam kết WTO, CPTPP, EVFTA/.test(dk) && dk.match(/theo cam kết/g).length === 1 && /ACFTA; Hạn ngạch thuế quan nhập khẩu theo Hiệp định/.test(dk), dk);
  const da = buildTaxLookup('42022100', { origin: 'CN', gon: true }).hsListings.find((l) => l.docCode === '17/2023/TT-BNNPTNT').dieuKien;
  kiem('42022100: bảy dòng CITES cắt ra cùng một câu thì chỉ ghi một lần', da.match(/…/g).length === 1, da);
  const phamVi = (ma, vb) => buildTaxLookup(ma, { origin: 'CN', gon: true }).legalDocs.find((d) => d.code === vb)?.partialRepeals?.map((p) => p.scopeVi);
  kiem('01061900 (trên 8 văn bản): câu bãi bỏ của 01/2024/TT-BNNPTNT còn trọn, không cắt giữa câu', /tại Phụ lục II và Phụ lục III$/.test(phamVi('01061900', '01/2024/TT-BNNPTNT')?.[0] || ''), JSON.stringify(phamVi('01061900', '01/2024/TT-BNNPTNT')));
  kiem('84713020: phạm vi dài chỉ bỏ phần trong ngoặc', isDeepStrictEqual(phamVi('84713020', '08/2023/TT-BCT'), ['Phụ lục IV…', 'khoản 1 Điều 1 và Phụ lục I…']) && phamVi('04011010', '1182/QĐ-BCT').includes('Khoản 1 Điều 2 và Phụ lục 2 (danh mục ATTP)') && phamVi('84433111', '22/2018/TT-BTTTT').includes('Sửa đổi tên và đoạn đầu Điều 1…'), JSON.stringify(phamVi('84713020', '08/2023/TT-BCT')));
}

// ── 6. Tên hàng dài: dưới 2 giây ─────────────────────────────────────────────────────────────────────────────────────────────────
for (const [ma, cum] of [['84714990', 'non-'], ['29394900', 'ephedr'], ['42022100', 'công nghiệp '], ['28012000', 'không ']]) {
  const t0 = Date.now(); tra(ma, cum.repeat(40000)); const ms = Date.now() - t0; kiem(`${ma}: 40.000 lần "${cum.trim()}" (${ms} ms)`, ms < 2000, ms);
}
xong();
