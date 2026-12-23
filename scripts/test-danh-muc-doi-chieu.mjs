import './test-isolate-data.mjs';
// Văn bản chỉ là danh mục ĐỐI CHIẾU mã, "tự nó không phải giấy phép" (09/2024/TT-BYT, 17/2023/TT-BNNPTNT): có mã trong bảng chưa phải là bị chặn.
// Trước đây 80 mã có dòng báo chặn vì vậy; nhận thẳng bản sổ 23/12/2026 thì 173 mã nữa nhảy lên chặn, trong đó có quặng sắt ("Dược liệu làm thuốc": Tử thạch).
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-danh-muc-doi-chieu');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { taxData } = require('../lib/data.js');
const { classifyPolicy } = require('../lib/policy-levels.js');
const dong = (ma, re) => (buildTaxLookup(ma, { origin: 'CN' }).policyLines || []).filter((l) => re.test(l.text));
const CS = (l) => ['CONTROL', 'CS_THEO_MO_TA_HEP'].includes(l.rule);

for (const [ma, ten, re, dk] of [
  ['26011190', 'quặng sắt', /09\/2024\/TT-BYT/, /Tử thạch|nguyên liệu làm thuốc/], ['28012000', 'iot', /09\/2024\/TT-BYT/, /nguyên liệu làm thuốc/], ['28020000', 'lưu huỳnh', /09\/2024\/TT-BYT/, /nguyên liệu làm thuốc/],
  ['42029190', 'túi mặt ngoài bằng da', /17\/2023\/TT-BNNPTNT/, /CITES/], ['94016100', 'ghế khung gỗ', /17\/2023\/TT-BNNPTNT/, /CITES/],
]) {
  const l = dong(ma, re).filter(CS);
  kiem(`${ma} ${ten}: nhắc kèm điều kiện, không báo chặn`, l.length > 0 && l.every((x) => x.level === 'NOTICE' && dk.test(x.text) && /chỉ khi hàng là/.test(x.text)), JSON.stringify(l));
}
for (const [ma, ten] of [['30049049', 'thuốc'], ['33049100', 'mỹ phẩm'], ['29391190', 'dược chất gây nghiện'], ['29371200', 'insulin'], ['29411011', 'amoxicillin'], ['29182200', 'aspirin'],
  ['29349100', 'chất hướng thần nêu tên INN'], ['29397900', 'alkaloit độc'], ['29349990', 'mã gom hơn một trăm hoạt chất'], ['29341000', 'famotidin, meloxicam']]) {
  const l = dong(ma, /09\/2024\/TT-BYT/).filter(CS);
  kiem(`CA NGƯỢC ${ma} ${ten}: vẫn báo chặn`, l.some((x) => x.level === 'BLOCKING'), JSON.stringify(l));
}
{
  // Khách nói rõ là hàng thuộc diện thì vẫn báo chặn.
  const bang = (ma, soHieu, dieuKien) => [{ hs: ma, soHieu, loaiTacDong: 'KHAC', dieuKien, moTa: 'x', active: true, match: { level: 'HS8', code: ma } }];
  const cites = 'HH là mẫu vật thực vật rừng nguy cấp, quý hiếm; thực vật thuộc các phụ lục CITES (17/2023/TT-BNNPTNT)';
  const xet = (hangText) => classifyPolicy(cites, {}, bang('94016100', '17/2023/TT-BNNPTNT', 'Bảng đối chiếu mã HS Mục II'), [], { hs: '94016100', hangText }).policyLines.find((l) => l.text.startsWith(cites));
  kiem('ghế gỗ trắc thuộc Phụ lục CITES: báo chặn; ghế gỗ thông: nhắc kèm điều kiện', xet('Ghế gỗ trắc thuộc phụ lục II CITES')?.level === 'BLOCKING' && xet('Ghế gỗ thông nhồi đệm')?.level === 'NOTICE', JSON.stringify([xet('Ghế gỗ trắc thuộc phụ lục II CITES'), xet('Ghế gỗ thông nhồi đệm')]));
}
{
  // Động vật sống thuộc loài CITES giữ mức chặn; cafein còn là phụ gia đồ uống nên chỉ lưu ý. Tên hàng không nói tới thì "chưa kiểm", không phải "đã kiểm, không thuộc".
  const cs = (ma, ten) => (buildTaxLookup(ma, { origin: 'CN', name: ten }).policyLines || []).find((l) => !l.soHieu && /09\/2024\/TT-BYT|17\/2023\/TT-BNNPTNT/.test(l.text)) || {};
  for (const [ma, ten] of [['01061100', 'Khỉ đuôi dài sống'], ['01062000', 'Trăn sống Python molurus']]) kiem(`CA NGƯỢC ${ma} ${ten}: diện CITES vẫn báo chặn`, cs(ma, ten).level === 'BLOCKING', JSON.stringify(cs(ma, ten)));
  for (const [ma, ten, muc, doiChieu] of [
    ['28012000', 'Iod nguyên liệu dược', 'BLOCKING', 'DA_KIEM_KHOP'], ['28012000', 'iod nguyen lieu lam thuoc', 'BLOCKING', 'DA_KIEM_KHOP'], ['29054400', 'Sorbitol USP', 'BLOCKING', 'DA_KIEM_KHOP'],
    ['28012000', 'Iod công nghiệp', 'NOTICE', 'CHUA_KIEM'], ['28012000', 'Iod không dùng làm thuốc', 'NOTICE', 'CHUA_KIEM'], ['28332500', 'Đồng sulfat làm thuốc trừ nấm', 'NOTICE', 'CHUA_KIEM'], ['29393000', 'Cafein pha đồ uống', 'NOTICE', 'CHUA_KIEM'],
    ['94016100', 'Ghế gỗ không thuộc phụ lục CITES', 'NOTICE', 'CHUA_KIEM'], ['01012900', 'Ngựa đua', 'NOTICE', 'CHUA_KIEM'],
    // Bỏ dấu rồi mới so thì "được dùng" thành "dược dụng", "thuộc" thành "thuốc".
    ['28182000', 'Nhôm oxit được dùng làm hạt mài', 'NOTICE', 'CHUA_KIEM'], ['28100020', 'Axit boric thuộc loại kỹ thuật cho gốm', 'NOTICE', 'CHUA_KIEM'], ['39039030', 'Polystyren để ép phun', 'NOTICE', 'CHUA_KIEM'],
    ['38021010', 'Than hoạt tính dạng viên nén lọc nước', 'NOTICE', 'CHUA_KIEM'], ['34024100', 'Hoạt chất bề mặt cation cho dệt nhuộm', 'NOTICE', 'CHUA_KIEM'], ['28100020', 'axit boric duoc dung lam gom', 'NOTICE', 'CHUA_KIEM'],
    ['29182100', 'Axit salicylic không được tiệt trùng dùng làm thuốc', 'BLOCKING', 'DA_KIEM_KHOP'],
  ]) { const l = cs(ma, ten); kiem(`${ma} "${ten}": ${muc}, ${doiChieu}`, l.level === muc && l.doiChieuTenHang === doiChieu, JSON.stringify(l)); }
  const t0 = Date.now(); for (const x of ['khong lam thuoc ', 'khong ', 'thuoc tru ', 'nguyen lieu ']) cs('28012000', x.repeat(40000)); kiem('tên hàng 40.000 cụm lặp dưới 2 giây mỗi mẫu', Date.now() - t0 < 8000, Date.now() - t0);
}
kiem('cát, cao lanh nhập khẩu: 11/2026/TT-BXD chỉ áp khi xuất khẩu, không đòi giấy phép nhập', ['25051000', '25070000'].every((ma) => { const l = dong(ma, /^Danh mục liên quan — 11\/2026\/TT-BXD|giấy phép nhập khẩu/); return l.length && l.every((x) => x.level === 'INFO' && /chỉ áp khi XUẤT KHẨU/.test(x.text)); }), JSON.stringify(dong('25051000', /11\/2026/)));
{
  const mo = Object.keys(taxData).filter((m) => /^\d{7}[05]$/.test(m)).flatMap((m) => dong(m, /^Danh mục liên quan/)); const coY = mo.filter((l) => /: \S/.test(l.text));
  kiem(`dòng "Danh mục liên quan" nói rõ liên quan chuyện gì (${coY.length}/${mo.length})`, coY.length > mo.length * 0.8 && !mo.some((l) => /\($|: (?:cột|trừ|bản gốc)/i.test(l.text)));
  kiem('dòng CITES giữ số phụ lục', mo.filter((l) => /17\/2023.*Mục I{1,2} /.test(l.text)).every((l) => /thuộc I{1,3}[AB]?\b/.test(l.text)));
}
xong();
