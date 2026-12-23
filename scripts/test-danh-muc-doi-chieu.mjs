import './test-isolate-data.mjs';
// Nguyên tắc (#3229): tên hàng im lặng thì GIỮ mức chặn và ghi "chưa kiểm"; chỉ hạ khi DỮ LIỆU của bảng hoặc CHỮ trong tên hàng cho căn cứ, và ghi căn cứ.
//  1. Bảng không phải hạn chế nhập khẩu (dữ liệu: loại KHAC, "Chỉ áp khi XUẤT KHẨU"): hạ.
//  2. Bảng theo CÔNG DỤNG (09/2024/TT-BYT, dòng bảng tự ghi "hàng đa mục đích chỉ áp … khi làm thuốc…") và bảng suy ra từ nó (26/2026/TT-BYT).
//  3. Bảng theo LOẠI SẢN PHẨM (10/2022/TT-BTTTT): so tên với TỪNG tiêu đề dòng.
//  4. Bảng theo LOÀI (17/2023/TT-BNNPTNT), dòng bảng gom phần còn lại (vàng), bản gọn, chống ReDoS.
// Mỗi luật có ca bắt được khi đổi luật (ngưỡng bảng rộng, phụ lục được dẫn, điều kiện đọc từ dữ liệu, kiểm soát đặc biệt, phủ định, Chương 1, dòng vàng).
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-danh-muc-doi-chieu');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { taxData } = require('../lib/data.js');
const { classifyPolicy, yChinhDieuKien } = require('../lib/policy-levels.js');
const { mapTaxPayloadGon } = require('../lib/tax-mapper.js');
const tra = (ma, ten) => buildTaxLookup(ma, { origin: 'CN', ...(ten ? { name: ten } : {}) });
const dong = (ma, re, ten) => (tra(ma, ten).policyLines || []).filter((l) => re.test(l.text));
const cs = (ma, re, ten) => dong(ma, re, ten).find((l) => !l.soHieu) || {};
const DM = (n) => new RegExp(`09/2024/TT-BYT-DM${n}\\)`);
const DA_KIEM = /^DA_KIEM/;

// ── 1. Bảng không phải hạn chế nhập khẩu: lý do hạ nằm ở dữ liệu của bảng ──────────────────────────────────────────────────────────
kiem('cát, cao lanh: 11/2026/TT-BXD loại KHAC, "chỉ áp khi XUẤT KHẨU"; không còn dòng đòi giấy phép nhập, mức mã là lưu ý',
  ['25051000', '25070000'].every((ma) => { const l = dong(ma, /^Danh mục liên quan — 11\/2026\/TT-BXD|giấy phép nhập khẩu/); return l.length && l.every((x) => x.level === 'INFO' && /chỉ áp khi XUẤT KHẨU/.test(x.text)) && tra(ma).policyLevel === 'NOTICE'; }),
  JSON.stringify(dong('25051000', /11\/2026/)));

// ── 2. Bảng theo công dụng ────────────────────────────────────────────────────────────────────────────────────────────────────────
const CHU_DIEU_KIEN = /áp dụng khi hàng dùng làm thuốc\/nguyên liệu làm thuốc/;
for (const [ma, ten] of [['28012000', 'iot'], ['28100020', 'axit boric'], ['38021010', 'than hoạt tính'], ['27121000', 'vazơlin'], ['28020000', 'lưu huỳnh'], ['29145000', 'phenol-xeton']]) {
  const l = cs(ma, DM(7));
  kiem(`${ma} ${ten}, không có tên hàng: giữ mức chặn, chưa kiểm, chữ dòng nêu điều kiện và "chưa rõ công dụng"`,
    l.level === 'BLOCKING' && l.doiChieuTenHang === 'CHUA_KIEM' && CHU_DIEU_KIEN.test(l.text) && /chưa rõ công dụng$/.test(l.text) && tra(ma).policyLevel === 'BLOCKING', JSON.stringify(l));
}
{
  // Dấu hiệu làm thuốc là vốn từ về công dụng và cấp chất lượng: giữ mức chặn, ghi chữ làm căn cứ, không ghi "đã kiểm".
  const dauHieu = ['dược dụng', 'duoc dung', 'nguyên liệu làm thuốc', 'nguyen lieu lam thuoc', 'dược chất', 'duoc chat', 'pharma grade', 'pharmaceutical grade', 'medicinal', 'API', 'drug substance',
    'USP', 'USP43', 'BP2023', 'EP 11.0', 'JP18', 'CP2020', 'DĐVN V', 'Ph. Eur.', 'GMP', '药用级', '原料药', '医药级', 'dùng trong y tế'];
  const hong = dauHieu.map((d) => [d, cs('28012000', DM(7), `Iod ${d}`)]).filter(([, l]) => !(l.level === 'BLOCKING' && l.doiChieuTenHang === 'CHUA_KIEM' && /tên hàng có chữ "/.test(l.text)));
  kiem(`tên hàng có dấu hiệu làm thuốc (${dauHieu.length} cách ghi): giữ mức chặn, chưa kiểm, ghi chữ làm căn cứ`, hong.length === 0, JSON.stringify(hong.map(([d, l]) => [d, l.level, l.text])));
  // Cấp dược điển đọc đúng chữ HOA: "ep" trong tên không dấu là "ép", không phải dược điển châu Âu.
  const epVien = cs('38021010', DM(7), 'than hoat tinh ep vien dung xu ly nuoc'); const epHoa = cs('38021010', DM(7), 'Than hoạt tính EP dùng xử lý nước');
  kiem('38021010 "than hoat tinh ep vien dung xu ly nuoc": lưu ý, căn cứ là "xu ly nuoc"; "Than hoạt tính EP dùng xử lý nước": giữ mức chặn vì chữ "EP"',
    epVien.level === 'NOTICE' && /tên hàng ghi "xu ly nuoc"/.test(epVien.text) && epHoa.level === 'BLOCKING' && /tên hàng có chữ "EP"/.test(epHoa.text), JSON.stringify([epVien.text, epHoa.text]));
  for (const ten of ['Iodine EP grade API', '碘 药用级']) {
    const l = cs('28012000', DM(7), ten);
    kiem(`28012000 "${ten}": chặn`, l.level === 'BLOCKING' && tra('28012000', ten).policyLevel === 'BLOCKING', JSON.stringify(l));
  }
  const nabu = cs('29145000', DM(7), 'Nabumetone');
  kiem('29145000 "Nabumetone" trùng chất ghi ở chính dòng bảng: chặn, ghi tên chất', nabu.level === 'BLOCKING' && /trùng "Nabumetone" ghi trong bảng/.test(nabu.text), JSON.stringify(nabu));
}
for (const [ma, ten, chu] of [
  ['28012000', 'Iod công nghiệp', 'công nghiệp'], ['38021010', 'than hoạt tính xử lý nước', 'xử lý nước'], ['28100020', 'axit boric tẩy rửa', 'tẩy rửa'],
  ['28100020', 'Axit boric thuộc loại kỹ thuật cho gốm', 'kỹ thuật'], ['29182100', 'Axit salicylic dùng cho mỹ phẩm', 'mỹ phẩm'], ['28012000', 'Iodine technical grade', 'technical grade'],
  ['28012000', '碘 工业级', '工业'], ['17023010', 'Glucose food grade', 'food grade'], ['31021000', 'Urê phân bón', 'phân bón'],
]) {
  const l = cs(ma, DM(7), ten);
  kiem(`${ma} "${ten}": hạ xuống lưu ý, chưa kiểm, căn cứ là chữ "${chu}" trong tên`,
    l.level === 'NOTICE' && l.doiChieuTenHang === 'CHUA_KIEM' && l.text.includes(`tên hàng ghi "${chu}"`) && /chỉ khi hàng dùng làm thuốc/.test(l.text), JSON.stringify(l));
}
for (const [ma, ten, vi] of [
  ['28470010', 'Oxy già công nghiệp làm thuốc tẩy trắng bột giấy', 'vừa có "công nghiệp" vừa có "thuốc"'], ['28332940', 'Kẽm sulfat công nghiệp, nguyên liệu thuốc thú y', 'thuốc thú y'],
  ['28012000', 'Iod không thuộc danh mục thuốc', 'câu phủ định có chữ "thuốc"'], ['28012000', 'Iod không dùng cho công nghiệp', '"công nghiệp" bị phủ định'],
  ['28012000', 'Iod non-industrial', '"industrial" bị phủ định'], ['28012000', 'Iod', 'tên không nêu công dụng'], ['28012000', 'Iod theo tiêu chuẩn kỹ thuật nhà sản xuất', '"kỹ thuật" của tài liệu'],
  ['28012000', 'Iod công nghiệp BP2023', 'cấp dược điển đi cùng "công nghiệp"'],
]) {
  const l = cs(ma, DM(7), ten);
  kiem(`CA NGƯỢC ${ma} "${ten}" (${vi}): giữ mức chặn, không ghi "đã kiểm"`, l.level === 'BLOCKING' && l.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(l));
}
{
  // Tá dược: hạ có căn cứ DỮ LIỆU, trích điều kiện của dòng bảng. Bỏ điều kiện đó khỏi dữ liệu thì không hạ.
  const l = cs('34042000', DM(7), 'Polyethylene glycol 4000 tá dược');
  kiem('34042000 "Polyethylene glycol 4000 tá dược": lưu ý, trích "Không áp với tá dược" của dòng bảng', l.level === 'NOTICE' && l.doiChieuTenHang === 'CHUA_KIEM' && /bảng ghi "Không áp với tá dược/.test(l.text), JSON.stringify(l));
  // "excipient", "辅料" là chữ "tá dược" viết bằng tiếng Anh, tiếng Trung: cùng một luật với "tá dược" (hạ khi dòng bảng ghi câu loại trừ).
  for (const ten of ['Macrogol 4000 excipient', '聚乙二醇4000 药用辅料', 'Polyethylene glycol 4000 ta duoc']) {
    const x = cs('34042000', DM(7), ten);
    kiem(`34042000 "${ten}": cùng luật với "tá dược", lưu ý kèm câu loại trừ của dòng bảng`, x.level === 'NOTICE' && /bảng ghi "Không áp với tá dược/.test(x.text) && x.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(x));
  }
  const dk = 'Danh mục đối chiếu mã HS dùng cho người (tự nó không phải giấy phép); hàng đa mục đích chỉ áp luật dược khi làm thuốc/nguyên liệu làm thuốc, mục đích khác áp pháp luật liên quan (k3 Điều 3)';
  const bang = (dieuKien, extra = {}) => [{ hs: '34042000', soHieu: '09/2024/TT-BYT', loaiTacDong: 'KHAC', phuLuc: 'Danh mục 7', dieuKien, moTa: 'Macrogol 4000 — Các dạng', soDong: 1, active: true, match: { level: 'HS8', code: '34042000' }, ...extra }];
  const xet = (ds, hangText, text = 'NL làm thuốc XK, NK là dược chất và BTP thuốc (09/2024/TT-BYT-DM7)') => classifyPolicy(text, {}, ds, [], { hs: '34042000', hangText }).policyLines.find((x) => x.text.startsWith(text));
  kiem('dòng bảng KHÔNG ghi "Không áp với tá dược": tên ghi tá dược vẫn giữ mức chặn và nói rõ vì sao', xet(bang(dk), 'Macrogol 4000 tá dược')?.level === 'BLOCKING' && /không ghi loại trừ tá dược$/.test(xet(bang(dk), 'Macrogol 4000 tá dược').text), JSON.stringify(xet(bang(dk), 'Macrogol 4000 tá dược')));
  kiem('dòng bảng KHÔNG ghi câu loại trừ: "excipient", "tá dược dùng trong công nghiệp" cũng giữ mức chặn (tá dược là hàng của ngành dược)',
    ['Macrogol 4000 excipient', 'Macrogol 4000 tá dược dùng trong công nghiệp', 'Macrogol 辅料'].every((t) => xet(bang(dk), t)?.level === 'BLOCKING'), JSON.stringify(['Macrogol 4000 excipient', 'Macrogol 4000 tá dược dùng trong công nghiệp', 'Macrogol 辅料'].map((t) => xet(bang(dk), t)?.level)));
  kiem('dòng bảng có ghi: hạ', xet(bang(`${dk}. Không áp với tá dược, vỏ nang`), 'Macrogol 4000 tá dược')?.level === 'NOTICE');
  // Điều kiện theo công dụng đọc từ dữ liệu: dòng bảng không ghi "hàng đa mục đích…" thì tên "công nghiệp" không hạ được, chữ dòng giữ nguyên.
  const khongDk = xet(bang('Danh mục đối chiếu mã HS thuốc dùng cho người'), 'Macrogol công nghiệp');
  kiem('dòng bảng không ghi điều kiện theo công dụng: không hạ theo tên, chữ dòng không đổi', khongDk?.level === 'BLOCKING' && !/áp dụng khi|chỉ khi/.test(khongDk.text), JSON.stringify(khongDk));
  kiem('dòng bảng loại khác KHAC (giấy phép thật): không xét theo công dụng', xet(bang(dk, { loaiTacDong: 'GIAY_PHEP' }), 'Macrogol công nghiệp')?.level === 'BLOCKING');
  // MỌI dòng của mã ở phụ lục được dẫn phải ghi điều kiện theo công dụng: chỉ một trong hai dòng ghi thì không hạ theo tên.
  const motNua = xet([...bang(dk), ...bang('Danh mục đối chiếu mã HS thuốc dùng cho người', { moTa: 'Chất thứ hai — Các dạng' })], 'Macrogol công nghiệp');
  kiem('hai dòng cùng Danh mục 7, chỉ một dòng ghi điều kiện theo công dụng: không hạ theo tên, chữ dòng không đổi', motNua?.level === 'BLOCKING' && !/áp dụng khi|chỉ khi/.test(motNua.text), JSON.stringify(motNua));
  // Thuốc phải kiểm soát đặc biệt: không bao giờ hạ theo tên hàng.
  for (const nhan of ['NL làm thuốc XK, NK là dược chất gây nghiện (09/2024/TT-BYT-DM7)', 'NL làm thuốc XK, NK là dược chất hướng thần (09/2024/TT-BYT-DM7)', 'NL làm thuốc XK, NK là tiền chất dùng làm thuốc (09/2024/TT-BYT-DM7)',
    'Thuốc độc, NL độc làm thuốc XK, NK (09/2024/TT-BYT-DM7)', 'NL làm thuốc XK, NK là chất phóng xạ sử dụng trong ngành y tế (09/2024/TT-BYT-DM7)', 'Thuốc, dược chất XK, NK thuộc chất cấm sử dụng trong một số ngành, lĩnh vực (09/2024/TT-BYT-DM7)']) {
    const l = xet(bang(`${dk}. Không áp với tá dược, vỏ nang`), 'Macrogol công nghiệp, tá dược', nhan);
    kiem(`kiểm soát đặc biệt "${nhan.slice(0, 44)}…": tên ghi công nghiệp, tá dược vẫn chặn`, l?.level === 'BLOCKING', JSON.stringify(l));
  }
  const codein = tra('29391190', 'Codein công nghiệp');
  kiem('29391190 "Codein công nghiệp": dòng dược chất gây nghiện và mức mã vẫn chặn', codein.policyLevel === 'BLOCKING' && codein.policyLines.some((x) => /gây nghiện/.test(x.text) && x.level === 'BLOCKING'));
  // Đúng phụ lục được dẫn: dòng cột chính sách dẫn DM7 chỉ đọc điều kiện ở các dòng Danh mục 7 của bảng (dòng Danh mục 1 không ghi điều kiện theo công dụng
  // không làm mất chữ "áp dụng khi…"). Nhưng bảng còn ghi mã ở phụ lục mà dòng này không dẫn tới thì TÊN HÀNG không hạ được: cột chính sách có thể thiếu
  // dòng cho phụ lục đó (29349100 chỉ dẫn DM7 trong khi bảng ghi mã ở Danh mục 2, 3: thuốc gây nghiện, hướng thần).
  const haiPl = [...bang(dk), ...bang(dk, { phuLuc: 'Danh mục 1', moTa: 'Chất khác — Các dạng', dieuKien: 'Danh mục đối chiếu mã HS thuốc dùng cho người' })];
  const imHaiPl = xet(haiPl, ''); const tenHaiPl = xet(haiPl, 'Macrogol công nghiệp');
  kiem('bảng ghi mã ở hai phụ lục, dòng dẫn DM7, không tên: chặn, chữ dòng vẫn nêu điều kiện đọc từ dòng Danh mục 7', imHaiPl?.level === 'BLOCKING' && CHU_DIEU_KIEN.test(imHaiPl.text), JSON.stringify(imHaiPl));
  kiem('bảng ghi mã ở hai phụ lục, dòng dẫn DM7, tên ghi "công nghiệp": KHÔNG hạ, chữ dòng nói rõ bảng còn ghi mã ở Danh mục 1',
    tenHaiPl?.level === 'BLOCKING' && /tên hàng ghi "công nghiệp" nhưng bảng còn ghi mã này ở Danh mục 1$/.test(tenHaiPl.text) && tenHaiPl.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(tenHaiPl));
  kiem('cùng bảng đó, tên ghi tá dược (dòng bảng có câu loại trừ): cũng KHÔNG hạ', xet([...bang(`${dk}. Không áp với tá dược, vỏ nang`), ...bang(dk, { phuLuc: 'Danh mục 2' })], 'Macrogol 4000 tá dược')?.level === 'BLOCKING');
  const khongSoPl = 'NL làm thuốc XK, NK là dược chất và BTP thuốc (09/2024/TT-BYT)';
  kiem('dòng cột chính sách không ghi số phụ lục: bảng ghi mã ở một phụ lục thì tên "công nghiệp" hạ được, ở hai phụ lục thì không',
    xet(bang(dk), 'Macrogol công nghiệp', khongSoPl)?.level === 'NOTICE' && xet([...bang(dk), ...bang(dk, { phuLuc: 'Danh mục 3' })], 'Macrogol công nghiệp', khongSoPl)?.level === 'BLOCKING',
    JSON.stringify([xet(bang(dk), 'Macrogol công nghiệp', khongSoPl)?.level, xet([...bang(dk), ...bang(dk, { phuLuc: 'Danh mục 3' })], 'Macrogol công nghiệp', khongSoPl)?.level]));
  for (const ten of ['Sufentanil dùng trong công nghiệp', 'hóa chất công nghiệp', 'tá dược']) {
    const l = cs('29349100', DM(7), ten);
    kiem(`CA NGƯỢC 29349100 "${ten}" (cột chính sách chỉ dẫn DM7, bảng ghi mã ở Danh mục 1, 2, 3): giữ mức chặn`, l.level === 'BLOCKING' && /Danh mục 1, Danh mục 2, Danh mục 3/.test(l.text) && tra('29349100', ten).policyLevel === 'BLOCKING', JSON.stringify(l));
  }
  // Mã nằm trong chương mang tên "Dược phẩm" của biểu thuế: hàng đã được phân loại là dược phẩm, tên hàng không hạ được.
  for (const [ma, ten] of [['30021300', 'kháng thể dùng trong công nghiệp'], ['30021300', 'tá dược'], ['30012000', 'chiết xuất tuyến dùng cho mỹ phẩm']]) {
    const l = cs(ma, DM(7), ten);
    kiem(`CA NGƯỢC ${ma} "${ten}" (chương Dược phẩm): giữ mức chặn, nói rõ vì sao`, l.level === 'BLOCKING' && /mã thuộc chương "Dược phẩm" của biểu thuế$/.test(l.text) && tra(ma, ten).policyLevel === 'BLOCKING', JSON.stringify(l));
  }
}
for (const [ma, ten, nhan] of [['29397900', 'alkaloit độc: năm chất ở Danh mục 1', DM(1)], ['33012990', 'tinh dầu: sáu dòng ở Danh mục 12, một dòng lạ ở Danh mục 7', DM(12)], ['29339990', 'dị vòng: chín chất độc ở Danh mục 1', DM(1)]]) {
  const l = cs(ma, nhan);
  kiem(`CA NGƯỢC ${ma} (${ten}): xét đúng phụ lục được dẫn, giữ mức chặn`, l.level === 'BLOCKING' && tra(ma).policyLevel === 'BLOCKING', JSON.stringify(l));
}
{
  // Một đến ba chất trên dòng biểu "Loại khác": lưu ý kèm tên chất như trước; tên hàng nhắc đúng chất thì chặn.
  const sat = cs('26011190', DM(11));
  kiem('26011190 quặng sắt, không tên: lưu ý kèm "Tử thạch", mức mã không phải chặn', sat.level === 'NOTICE' && /chỉ khi hàng là: Tử thạch/.test(sat.text) && sat.doiChieuTenHang === 'CHUA_KIEM' && tra('26011190').policyLevel !== 'BLOCKING', JSON.stringify(sat));
  kiem('26011190 "Quặng sắt hàm lượng 62": vẫn lưu ý, chưa kiểm', cs('26011190', DM(11), 'Quặng sắt hàm lượng 62').level === 'NOTICE' && cs('26011190', DM(11), 'Quặng sắt hàm lượng 62').doiChieuTenHang === 'CHUA_KIEM');
  kiem('26011190 "Tử thạch": chặn', cs('26011190', DM(11), 'Tử thạch').level === 'BLOCKING', JSON.stringify(cs('26011190', DM(11), 'Tử thạch')));
  // Ngưỡng "một đến ba chất" tính trên các dòng của phụ lục được dẫn: ba chất thì lưu ý kèm tên chất, bốn chất thì giữ mức chặn.
  const dkCd = 'Danh mục đối chiếu mã HS dùng cho người (tự nó không phải giấy phép); hàng đa mục đích chỉ áp luật dược khi làm thuốc/nguyên liệu làm thuốc, mục đích khác áp pháp luật liên quan (k3 Điều 3)';
  const chat = ['Flutamide', 'Citrulline Maleate', 'Nabumetone', 'Procain hydroclorid'];
  const bangChat = (n, ma = '29241990', khop = { level: 'HS8', code: ma }) => chat.slice(0, n).map((c) => ({ hs: khop.code, soHieu: '09/2024/TT-BYT', loaiTacDong: 'KHAC', phuLuc: 'Danh mục 7', dieuKien: dkCd, moTa: `${c} — Các dạng`, soDong: 1, active: true, match: khop }));
  const nhanDm7 = 'NL làm thuốc XK, NK là dược chất và BTP thuốc (09/2024/TT-BYT-DM7)';
  const mucChat = (n, ma = '29241990', khop) => classifyPolicy(nhanDm7, {}, bangChat(n, ma, khop), [], { hs: ma, hangText: '' }).policyLines.find((x) => x.text.startsWith(nhanDm7));
  kiem('CA NGƯỢC bảng dựng sẵn, hai chất: dòng biểu "Loại khác" nằm dưới nhóm alkaloid (29396900) → giữ mức chặn; dòng bảng chỉ khớp theo nhóm 6 số → giữ mức chặn',
    mucChat(2, '29396900')?.level === 'BLOCKING' && mucChat(2, '29241990', { level: 'HS6', code: '292419' })?.level === 'BLOCKING' && mucChat(2)?.level === 'NOTICE',
    JSON.stringify([mucChat(2, '29396900')?.level, mucChat(2, '29241990', { level: 'HS6', code: '292419' })?.level, mucChat(2)?.level]));
  kiem('bảng dựng sẵn trên dòng "Loại khác" 29241990: ba chất → lưu ý kèm tên chất; bốn chất → giữ mức chặn', mucChat(3)?.level === 'NOTICE' && /chỉ khi hàng là: Flutamide/.test(mucChat(3).text) && mucChat(4)?.level === 'BLOCKING',
    JSON.stringify([mucChat(3)?.level, mucChat(3)?.text, mucChat(4)?.level]));
  kiem('29241990 thật (bốn chất ở Danh mục 7): không tên thì giữ mức chặn', cs('29241990', DM(7)).level === 'BLOCKING' && tra('29241990').policyLevel === 'BLOCKING', JSON.stringify(cs('29241990', DM(7))));
  const dezocin = cs('29222900', DM(2));
  kiem('29222900 một chất gây nghiện trên dòng "Loại khác", không tên: lưu ý kèm tên chất (như bản đang chạy); tên nhắc DEZOCIN thì chặn',
    dezocin.level === 'NOTICE' && /DEZOCIN/.test(dezocin.text) && cs('29222900', DM(2), 'Dezocin').level === 'BLOCKING', JSON.stringify(dezocin));
}
{
  // Thuốc thành phẩm (dòng bảng không ghi "hàng đa mục đích"): chữ dòng và mức như trước, không thêm điều kiện.
  const thuoc = cs('30049099', DM(8));
  kiem('30049099 thuốc thành phẩm: chặn, chữ dòng không thêm điều kiện', thuoc.level === 'BLOCKING' && thuoc.text === 'Thuốc chỉ chứa 01 thành phần dược chất XK, NK (09/2024/TT-BYT-DM8)', JSON.stringify(thuoc));
  for (const [ma, ten] of [['33049100', 'mỹ phẩm'], ['29371200', 'insulin'], ['29411011', 'amoxicillin'], ['29182200', 'aspirin'], ['29349100', 'chất hướng thần'], ['29349990', 'mã gom hơn một trăm hoạt chất'], ['29341000', 'famotidin, meloxicam']]) {
    kiem(`CA NGƯỢC ${ma} ${ten}: vẫn báo chặn`, dong(ma, /09\/2024\/TT-BYT/).some((x) => !x.soHieu && x.level === 'BLOCKING') && tra(ma).policyLevel === 'BLOCKING');
  }
  // Không dòng nào dẫn 09/2024/TT-BYT ghi "đã kiểm" chỉ từ tên hàng.
  const ten = ['Iod', 'Iod công nghiệp', 'Iod dược dụng', 'Iod tá dược', 'thuốc thú y', 'laptop'];
  const sai = ['28012000', '34042000', '29145000', '26011190', '29397900', '38021010'].flatMap((ma) => ten.flatMap((t) => dong(ma, /09\/2024\/TT-BYT-DM/, t).filter((l) => !l.soHieu && DA_KIEM.test(l.doiChieuTenHang || '')).map((l) => [ma, t, l.doiChieuTenHang])));
  kiem('dòng dẫn bảng theo công dụng không bao giờ ghi "đã kiểm" chỉ từ tên hàng', sai.length === 0, JSON.stringify(sai));
}
{
  // Bảng suy ra từ bảng theo công dụng (26/2026/TT-BYT ghi "mã suy ra từ Danh mục 11 của 09/2024/TT-BYT").
  const l26 = (ma, ten) => dong(ma, /26\/2026\/TT-BYT/, ten).find((l) => l.soHieu === '26/2026/TT-BYT') || {};
  kiem('25201000 thạch cao, không tên: "đăng ký lưu hành" giữ mức chặn, chưa kiểm', l26('25201000').level === 'BLOCKING' && l26('25201000').doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(l26('25201000')));
  const xd = l26('25201000', 'Thạch cao xây dựng');
  kiem('25201000 "Thạch cao xây dựng": lưu ý, căn cứ là chữ "xây dựng"', xd.level === 'NOTICE' && /tên hàng ghi "xây dựng"/.test(xd.text) && tra('25201000', 'Thạch cao xây dựng').policyLevel !== 'BLOCKING', JSON.stringify(xd));
  kiem('25262010 "Bột talc công nghiệp": dòng 26/2026/TT-BYT hạ; "Hoạt thạch dược liệu": chặn', l26('25262010', 'Bột talc công nghiệp').level === 'NOTICE' && l26('25262010', 'Hoạt thạch dược liệu').level === 'BLOCKING');
  kiem('CA NGƯỢC 25201000 "Thạch cao công nghiệp dược": có dấu hiệu làm thuốc, giữ mức chặn', l26('25201000', 'Thạch cao công nghiệp dược').level === 'BLOCKING');
  kiem('CA NGƯỢC 25201000 "Thạch cao tá dược", "Thạch cao tá dược dùng trong công nghiệp": tá dược là hàng của ngành dược, dòng suy ra giữ mức chặn',
    l26('25201000', 'Thạch cao tá dược').level === 'BLOCKING' && l26('25201000', 'Thạch cao tá dược dùng trong công nghiệp').level === 'BLOCKING', JSON.stringify(l26('25201000', 'Thạch cao tá dược dùng trong công nghiệp')));
  // Bảng suy ra dựng sẵn: đọc đúng phụ lục gốc được suy ra, và mã thuộc chương "Dược phẩm" thì tên hàng không hạ được.
  const dkGoc = 'Danh mục đối chiếu mã HS dược liệu (tự nó không phải giấy phép); hàng đa mục đích chỉ áp luật dược khi làm thuốc/nguyên liệu làm thuốc, mục đích khác áp pháp luật liên quan (k3 Điều 3)';
  const suyRa = (ma, plGoc = 'Danh mục 11') => [
    { hs: ma, soHieu: '09/2024/TT-BYT', loaiTacDong: 'KHAC', phuLuc: plGoc, dieuKien: dkGoc, moTa: 'Vị thuốc thử — dạng bột', soDong: 1, active: true, match: { level: 'HS8', code: ma } },
    { hs: ma, soHieu: '26/2026/TT-BYT', loaiTacDong: 'DANG_KY_LUU_HANH', phuLuc: 'Phụ lục', dieuKien: 'Dược liệu — mã suy ra từ Danh mục 11 của 09/2024/TT-BYT theo dẫn chiếu tại STT 1 Phụ lục', moTa: 'Vị thuốc thử', soDong: 1, active: true, match: { level: 'HS8', code: ma } },
  ];
  const mucSuyRa = (ma, ten, plGoc) => classifyPolicy('', {}, suyRa(ma, plGoc), [], { hs: ma, hangText: ten }).policyLines.find((l) => l.soHieu === '26/2026/TT-BYT')?.level;
  kiem('bảng suy ra dựng sẵn, tên ghi "mỹ phẩm": mã 25201000 → lưu ý; mã 30012000 (chương Dược phẩm) → giữ mức chặn; bảng gốc chỉ ghi mã ở Danh mục 12 (không phải danh mục được suy ra) → giữ mức chặn',
    mucSuyRa('25201000', 'bột dùng cho mỹ phẩm') === 'NOTICE' && mucSuyRa('30012000', 'bột dùng cho mỹ phẩm') === 'BLOCKING' && mucSuyRa('25201000', 'bột dùng cho mỹ phẩm', 'Danh mục 12') === 'BLOCKING' && mucSuyRa('25201000', '') === 'BLOCKING',
    JSON.stringify([mucSuyRa('25201000', 'bột dùng cho mỹ phẩm'), mucSuyRa('30012000', 'bột dùng cho mỹ phẩm'), mucSuyRa('25201000', 'bột dùng cho mỹ phẩm', 'Danh mục 12'), mucSuyRa('25201000', '')]));
  kiem('CA NGƯỢC 05100000 "xạ hương dùng cho mỹ phẩm" (bảng gốc còn ghi mã ở Danh mục 12 ngoài Danh mục 11 được suy ra): dòng 26/2026/TT-BYT giữ mức chặn',
    l26('05100000', 'xạ hương dùng cho mỹ phẩm').level === 'BLOCKING' && tra('05100000', 'xạ hương dùng cho mỹ phẩm').policyLevel === 'BLOCKING', JSON.stringify(l26('05100000', 'xạ hương dùng cho mỹ phẩm')));
}

// ── 3. Bảng theo loại sản phẩm (10/2022/TT-BTTTT) ─────────────────────────────────────────────────────────────────────────────────
{
  const l10 = (ma, ten) => dong(ma, /10\/2022\/TT-BTTTT|10\.2022\.TT\.BTTT/, ten);
  for (const ma of ['84713090', '84714190', '84714990']) {
    const l = l10(ma);
    kiem(`${ma} không có tên: giữ mức chặn, dòng bảng và dòng cột chính sách đều ghi chưa kiểm`, tra(ma).policyLevel === 'BLOCKING' && l.some((x) => x.soHieu && x.level === 'BLOCKING' && x.doiChieuTenHang === 'CHUA_KIEM') && l.some((x) => !x.soHieu && x.level === 'BLOCKING' && x.doiChieuTenHang === 'CHUA_KIEM'), JSON.stringify(l.map((x) => [x.level, x.rule, x.doiChieuTenHang])));
  }
  for (const ten of ['thiết bị IPS', 'Thiết bị phát hiện và ngăn chặn xâm nhập', 'hệ thống IDS', 'thiết bị chống tấn công DDoS', 'SIEM', 'Thiết bị quản lý sự kiện an ninh SIEM', 'bảo mật VPN IPsec', 'tường lửa', 'thiết bị UTM', 'thiết bị IPS mới 100 phần trăm']) {
    const l = l10('84714990', ten);
    kiem(`84714990 "${ten}": khớp một dòng của bảng, chặn`, tra('84714990', ten).policyLevel === 'BLOCKING' && l.some((x) => x.soHieu && x.level === 'BLOCKING') && l.some((x) => !x.soHieu && x.level === 'BLOCKING'), JSON.stringify(l.map((x) => [x.level, x.rule])));
  }
  for (const [ma, ten] of [['84713090', 'laptop'], ['84713090', 'Máy tính xách tay Dell Latitude'], ['84714990', 'máy tính để bàn'], ['84714990', 'Máy chủ Dell PowerEdge R750']]) {
    const l = l10(ma, ten);
    kiem(`${ma} "${ten}": không khớp dòng nào, lưu ý, ghi chưa kiểm chứ không ghi "không áp dụng"`,
      l.length > 0 && l.every((x) => x.level === 'NOTICE' && x.doiChieuTenHang === 'CHUA_KIEM') && l.some((x) => /không khớp mô tả nào trong danh mục/.test(x.reasonVi || '')), JSON.stringify(l.map((x) => [x.level, x.rule, x.doiChieuTenHang])));
  }
  for (const ten of ['da qua su dung', 'hàng mới, chính hãng, xuất xứ Trung Quốc', 'máy xử lý dữ liệu tự động']) {
    kiem(`CA NGƯỢC 84714990 "${ten}" (tên không nói hàng là gì): coi như im lặng, giữ mức chặn`, tra('84714990', ten).policyLevel === 'BLOCKING');
  }
  // Ngưỡng bảng rộng và việc so với TỪNG dòng, trên bảng dựng sẵn: 15 dòng là rộng, 14 dòng thì không; tên khớp dòng thứ 10 (ngoài ba mô tả mẫu) vẫn chặn.
  const ten = ['Sản phẩm kiểm soát truy cập mạng (NAC)', 'Tường lửa bảo vệ lớp mạng', 'Sản phẩm giám sát mạng', 'Sản phẩm an toàn dữ liệu lưu trữ', 'Sản phẩm chống thất thoát dữ liệu (DLP)', 'Giải pháp điều tra sự cố', 'Sản phẩm an toàn thư điện tử',
    'Sản phẩm rà soát lỗ hổng', 'Sản phẩm an toàn cơ sở dữ liệu', 'Sản phẩm quản lý sự kiện (SIEM)', 'Mạng riêng ảo (VPN)', 'Sản phẩm chống tấn công từ chối dịch vụ (DDoS)', 'Sản phẩm an toàn mạng vạn vật (IoT)', 'Giải pháp thu thập nguy cơ', 'Sản phẩm phát hiện xâm nhập (IPS/IDS)'];
  const bang = (n) => { const l = { hs: '84714990', soHieu: '10/2022/TT-BTTTT', loaiTacDong: 'GIAY_PHEP', phuLuc: 'Phụ lục', dieuKien: 'Chức năng an toàn thông tin mạng', moTa: ten[0], moTaMau: ten.slice(0, 3), soDong: n, active: true, match: { level: 'HS8', code: '84714990' } }; Object.defineProperty(l, 'moTaDayDu', { value: ten.slice(0, n) }); return [l]; };
  const muc = (n, hangText) => classifyPolicy('SP an toàn thông tin mạng NK theo GP (10/2022/TT-BTTTT)', {}, bang(n), [], { hs: '84714990', hangText }).policyLevel;
  kiem('bảng dựng sẵn: 15 loại sản phẩm, không tên → chặn; 14 loại → lưu ý', muc(15, '') === 'BLOCKING' && muc(14, '') === 'NOTICE', JSON.stringify([muc(15, ''), muc(14, '')]));
  kiem('bảng dựng sẵn 15 loại: tên khớp dòng thứ 10 → chặn; tên khớp dòng thứ 15 → chặn; "laptop" → lưu ý', muc(15, 'thiết bị SIEM') === 'BLOCKING' && muc(15, 'thiết bị IDS') === 'BLOCKING' && muc(15, 'laptop') === 'NOTICE', JSON.stringify([muc(15, 'thiết bị SIEM'), muc(15, 'thiết bị IDS'), muc(15, 'laptop')]));
}

// ── 4. Bảng theo loài, dòng bảng gom phần còn lại ─────────────────────────────────────────────────────────────────────────────────
{
  const C = /17\/2023\/TT-BNNPTNT\)/;
  for (const [ma, ten] of [['42029190', 'túi mặt ngoài bằng da'], ['94016100', 'ghế khung gỗ'], ['05071000', 'ngà']]) {
    const l = cs(ma, C);
    kiem(`${ma} ${ten}, không tên: dòng CITES là lưu ý kèm điều kiện ghi ở bảng, chưa kiểm`, l.level === 'NOTICE' && /chỉ khi hàng là: mẫu vật/.test(l.text) && l.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(l));
  }
  const go = cs('94016100', C, 'Ghế gỗ trắc thuộc phụ lục II CITES');
  kiem('94016100 "Ghế gỗ trắc thuộc phụ lục II CITES": chặn, chưa kiểm (không ghi "đã kiểm")', go.level === 'BLOCKING' && go.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(go));
  kiem('94016100 "Ghế gỗ thông", "Ghế gỗ không thuộc phụ lục CITES": lưu ý', cs('94016100', C, 'Ghế gỗ thông nhồi đệm').level === 'NOTICE' && cs('94016100', C, 'Ghế gỗ không thuộc phụ lục CITES').level === 'NOTICE');
  // Động vật sống (Chương 1): giữ mức chặn như bản đang chạy, ghi chưa kiểm; tên hàng không hạ được. Chương khác (thịt, cá, da, gỗ) có mã trong bảng thì chỉ lưu ý.
  for (const [ma, ten] of [['01061100', 'linh trưởng sống'], ['01062000', 'bò sát sống'], ['01029090', 'trâu bò sống loại khác'], ['01039100', 'lợn sống dưới 50 kg'], ['01041090', 'cừu sống loại khác'], ['01012900', 'ngựa sống loại khác']]) {
    const l = cs(ma, C);
    kiem(`CA NGƯỢC ${ma} ${ten} (Chương 1), không tên: dòng CITES vẫn chặn, chưa kiểm`, l.level === 'BLOCKING' && l.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(l));
  }
  kiem('CA NGƯỢC 01029090 "bò thịt giống Brahman": tên không hạ được dòng CITES của động vật sống', cs('01029090', C, 'bò thịt giống Brahman').level === 'BLOCKING');
  for (const [ma, ten] of [['02089090', 'thịt loại khác'], ['03011199', 'cá cảnh nước ngọt'], ['44039990', 'gỗ cây dạng thô']]) {
    const l = cs(ma, C);
    kiem(`${ma} ${ten} (ngoài Chương 1), không tên: dòng CITES là lưu ý, chưa kiểm`, Boolean(l) && l.level === 'NOTICE' && l.doiChieuTenHang === 'CHUA_KIEM', JSON.stringify(l));
  }
  const bang = (dieuKien, loaiTacDong = 'KHAC') => [{ hs: '94016100', soHieu: '17/2023/TT-BNNPTNT', loaiTacDong, dieuKien, moTa: 'x', active: true, match: { level: 'HS8', code: '94016100' } }];
  const nhan = 'HH là mẫu vật thực vật rừng nguy cấp, quý hiếm; thực vật thuộc các phụ lục CITES (17/2023/TT-BNNPTNT)';
  const xet = (ds) => classifyPolicy(nhan, {}, ds, [], { hs: '94016100' }).policyLines.find((l) => l.text.startsWith(nhan));
  kiem('điều kiện đọc từ dữ liệu: dòng bảng ghi "không đặt thêm giấy phép" → lưu ý; không ghi, hoặc không phải loại KHAC → chặn',
    xet(bang('Bảng đối chiếu mã HS Mục II (mẫu vật thực vật rừng); tự Thông tư không đặt thêm giấy phép mới'))?.level === 'NOTICE'
    && xet(bang('Bảng đối chiếu mã HS Mục II'))?.level === 'BLOCKING' && xet(bang('tự Thông tư không đặt thêm giấy phép mới', 'GIAY_PHEP'))?.level === 'BLOCKING');
  const vang = dong('71081290', /47\/2018\/TT-NHNN/);
  kiem('71081290 vàng: dòng bảng gom "và các loại vàng khác" không phải mô tả hẹp, giữ mức chặn', tra('71081290').policyLevel === 'BLOCKING' && vang.length > 0 && vang.every((l) => l.level === 'BLOCKING'), JSON.stringify(vang.map((l) => [l.level, l.text])));
}

// ── Bản gọn và dòng "Danh mục liên quan" ──────────────────────────────────────────────────────────────────────────────────────────
{
  // Điều kiện của dòng bảng mã không bị bỏ ở bản gọn: ý đầu nằm ở dòng "Danh mục liên quan" (chữ dòng y như bản đầy đủ), các ý sau nằm ở `dieuKien` của dòng bảng mã.
  const gon = buildTaxLookup('25161210', { origin: 'CN', gon: true });
  const b = (gon.hsListings || []).find((l) => l.docCode === '11/2026/TT-BXD');
  const dongDa = (gon.policyLines || []).find((l) => /^Danh mục liên quan — 11\/2026\/TT-BXD/.test(l.text));
  kiem('bản gọn 25161210: ý "Chỉ áp khi XUẤT KHẨU" ở dòng chính sách, ý về kích thước khối đá ở `dieuKien` của dòng bảng mã, không ý nào mất',
    /chỉ áp khi XUẤT KHẨU \(nguồn gốc hợp pháp/.test(dongDa?.text || '') && /thành khối \(đá khối\) có thể tích/.test(b?.dieuKien || '') && !/Chỉ áp khi XUẤT KHẨU/.test(b.dieuKien),
    JSON.stringify([dongDa?.text, b]));
  // Dòng chính sách KHÔNG trích ý đầu (ở đây: gỡ phần trích khỏi bản đầy đủ rồi mới rút gọn) thì `dieuKien` phải giữ nguyên từ ý đầu.
  const daKhongTrich = JSON.parse(JSON.stringify(buildTaxLookup('25161210', { origin: 'CN' })));
  for (const l of daKhongTrich.policyLines || []) if (/^Danh mục liên quan — 11\/2026\/TT-BXD/.test(l.text)) l.text = 'Danh mục liên quan — 11/2026/TT-BXD';
  const bKhongTrich = (mapTaxPayloadGon(daKhongTrich).hsListings || []).find((l) => l.docCode === '11/2026/TT-BXD');
  kiem('bản gọn: dòng chính sách không trích ý đầu thì `dieuKien` của dòng bảng mã giữ nguyên từ ý đầu', /^Chỉ áp khi XUẤT KHẨU/.test(bKhongTrich?.dieuKien || ''), JSON.stringify(bKhongTrich));
  // Ý đầu quá dài nên dòng chính sách chỉ trích được một phần (kết bằng "…"): chưa trích trọn thì `dieuKien` giữ nguyên từ ý đầu.
  const daYDai = JSON.parse(JSON.stringify(buildTaxLookup('25161210', { origin: 'CN' })));
  const yDai = 'Chỉ áp khi XUẤT KHẨU khoáng sản làm vật liệu xây dựng đã qua chế biến, có nguồn gốc hợp pháp theo quy định của pháp luật về khoáng sản và pháp luật khác có liên quan; Ý thứ hai của điều kiện';
  for (const l of daYDai.hsListings || []) if (l.soHieu === '11/2026/TT-BXD') l.dieuKien = yDai;
  for (const l of daYDai.policyLines || []) if (/^Danh mục liên quan — 11\/2026\/TT-BXD/.test(l.text)) l.text = `Danh mục liên quan — 11/2026/TT-BXD: ${yChinhDieuKien(yDai)}`;
  const bYDai = (mapTaxPayloadGon(daYDai).hsListings || []).find((l) => l.docCode === '11/2026/TT-BXD');
  kiem('bản gọn: ý đầu chỉ được trích một phần (dòng chính sách kết bằng "…") thì `dieuKien` giữ nguyên từ ý đầu', yChinhDieuKien(yDai).endsWith('…') && /^Chỉ áp khi XUẤT KHẨU khoáng sản/.test(bYDai?.dieuKien || ''), JSON.stringify([yChinhDieuKien(yDai), bYDai]));
  const dayDuDa = buildTaxLookup('25161210', { origin: 'CN' });
  kiem('bản gọn 25161210: chữ từng dòng chính sách trùng bản đầy đủ', (gon.policyLines || []).length > 0 && gon.policyLines.every((l, i) => l.text === dayDuDa.policyLines[i].text));
  const xachTay = (buildTaxLookup('84713020', { origin: 'CN', gon: true }).hsListings || []).find((l) => l.docCode === '1725/QĐ-BCT');
  kiem('bản gọn 84713020: `dieuKien` của 1725/QĐ-BCT ghi ý sau (loại máy, tiêu chuẩn) thay vì chép lại ý đã trích', /^Máy tính xách tay; TCVN 11848/.test(xachTay?.dieuKien || ''), JSON.stringify(xachTay));
  const bienGioi = (buildTaxLookup('85365099', { origin: 'CN', gon: true }).hsListings || []).find((l) => l.docCode === '34/2025/TT-BCT');
  kiem('bản gọn 85365099: điều kiện chỉ có một ý thì `dieuKien` giữ nguyên, không bỏ trường', /cư dân biên giới/.test(bienGioi?.dieuKien || ''), JSON.stringify(bienGioi));
  const dongNangLuong = dong('84713020', /^Danh mục liên quan — 1725/)[0];
  kiem('84713020: dòng "Danh mục liên quan" không lặp chữ "thuộc danh mục"', dongNangLuong?.text === 'Danh mục liên quan — 1725/QĐ-BCT: kiểm tra hiệu suất năng lượng và dán nhãn năng lượng', dongNangLuong?.text);
  const duong = buildTaxLookup('17011200', { origin: 'CN', gon: true }).hsListings || [];
  const k = (l) => [l.docCode, l.appendixVi, l.actionType].join('|');
  kiem('bản gọn 17011200: đã có dòng khớp 8 số thì bỏ dòng khớp nhóm trùng văn bản, phụ lục, thủ tục và không mang điều kiện riêng; dòng có điều kiện riêng thì giữ',
    !duong.some((l) => l.matchLevel !== 'HS8' && !l.dieuKien && !l.itemTextVi && duong.some((m) => m.matchLevel === 'HS8' && k(m) === k(l))) && duong.some((l) => l.matchLevel !== 'HS8' && l.dieuKien), JSON.stringify(duong.map((l) => [l.docCode, l.matchLevel, Boolean(l.dieuKien)])));
  // Dòng khớp nhóm mang điều kiện riêng thì không được bỏ, dù đã có dòng khớp 8 số cùng văn bản, phụ lục, thủ tục.
  const duongDayDu = JSON.parse(JSON.stringify(buildTaxLookup('17011200', { origin: 'CN' })));
  const nhom4 = (duongDayDu.hsListings || []).find((l) => l.soHieu === '01/2024/TT-BNNPTNT' && l.match?.level === 'HS4' && l.phuLuc === 'Phụ lục I' && l.loaiTacDong === 'KIEM_TRA_ATTP');
  if (nhom4) nhom4.dieuKien = 'Chỉ loại dùng làm thực phẩm';
  const gonCoDk = (mapTaxPayloadGon(duongDayDu).hsListings || []).filter((l) => l.docCode === '01/2024/TT-BNNPTNT' && l.matchLevel === 'HS4' && l.appendixVi === 'Phụ lục I');
  kiem('bản gọn: dòng khớp nhóm có điều kiện riêng vẫn giữ khi đã có dòng khớp 8 số trùng văn bản, phụ lục, thủ tục', Boolean(nhom4) && gonCoDk.some((l) => l.dieuKien === 'Chỉ loại dùng làm thực phẩm'), JSON.stringify(gonCoDk));
  // Phần bãi bỏ một phần: phụ lục KHÔNG chứa mã thì chỉ ghi tên phụ lục; phụ lục CÓ chứa mã thì giữ lời ghi trong ngoặc.
  const pr0823 = ((buildTaxLookup('84713020', { origin: 'CN', gon: true }).legalDocs || []).find((d) => d.code === '08/2023/TT-BCT') || {}).partialRepeals || [];
  kiem('bản gọn 84713020 (mã ở Phụ lục I của 08/2023/TT-BCT): phần bãi bỏ Phụ lục IV chỉ ghi "Phụ lục IV"; phần bãi bỏ Phụ lục I giữ lời ghi chuyển tiếp trong ngoặc',
    pr0823.some((x) => x.code === '43/2023/TT-BCT' && x.scopeVi === 'Phụ lục IV') && pr0823.some((x) => x.code === '48/2026/TT-BCT' && /Phụ lục I \(Phụ lục I còn thực hiện chuyển tiếp/.test(x.scopeVi || '')), JSON.stringify(pr0823));
  // Dòng khớp nhóm chỉ bị coi là trùng khi CÙNG phụ lục và CÙNG loại thủ tục với dòng khớp 8 số.
  const gonDoi = (sua) => { const d = JSON.parse(JSON.stringify(buildTaxLookup('17011200', { origin: 'CN' }))); const l = (d.hsListings || []).find((x) => x.soHieu === '01/2024/TT-BNNPTNT' && x.match?.level === 'HS4' && x.phuLuc === 'Phụ lục II'); if (l) sua(l); return mapTaxPayloadGon(d).hsListings || []; };
  kiem('bản gọn: dòng khớp nhóm cùng thủ tục nhưng KHÁC phụ lục với dòng khớp 8 số thì giữ',
    gonDoi((l) => { l.loaiTacDong = 'KIEM_TRA_ATTP'; }).some((l) => l.docCode === '01/2024/TT-BNNPTNT' && l.matchLevel === 'HS4' && l.appendixVi === 'Phụ lục II' && l.actionType === 'KIEM_TRA_ATTP'));
  kiem('bản gọn: dòng khớp nhóm cùng phụ lục nhưng KHÁC thủ tục với dòng khớp 8 số thì giữ',
    gonDoi((l) => { l.phuLuc = 'Phụ lục I'; }).some((l) => l.docCode === '01/2024/TT-BNNPTNT' && l.matchLevel === 'HS4' && l.appendixVi === 'Phụ lục I' && l.actionType === 'KIEM_TRA_CHAT_LUONG'));
  const dayDu = JSON.stringify(buildTaxLookup('84714990', { origin: 'CN' }));
  kiem('danh sách đủ tiêu đề dòng (moTaDayDu) không lọt ra kết quả tra', !dayDu.includes('moTaDayDu'));
  const mo = Object.keys(taxData).filter((m) => /^\d{7}[05]$/.test(m)).flatMap((m) => dong(m, /^Danh mục liên quan/)); const coY = mo.filter((l) => /: \S/.test(l.text));
  kiem(`dòng "Danh mục liên quan" nói rõ liên quan chuyện gì (${coY.length}/${mo.length})`, coY.length > mo.length * 0.8 && !mo.some((l) => /\($|: (?:cột|trừ|bản gốc)/i.test(l.text)));
  kiem('dòng CITES giữ số phụ lục', mo.filter((l) => /17\/2023.*Mục I{1,2} /.test(l.text)).every((l) => /thuộc I{1,3}[AB]?\b/.test(l.text)));
}

// ── Chống ReDoS: mỗi phép dưới 2 giây, kiểm từng phép ─────────────────────────────────────────────────────────────────────────────
for (const [ma, cum] of [['28012000', 'khong lam thuoc '], ['28012000', 'không '], ['28012000', 'công nghiệp '], ['28012000', 'không dùng cho '], ['28012000', 'tá dược '], ['28012000', 'non-'], ['28012000', 'ky thuat '],
  ['94016100', 'không thuộc '], ['84714990', 'thiết bị bảo mật '], ['84714990', '(IPS) '], ['25201000', 'xây dựng không ']]) {
  const t0 = Date.now(); tra(ma, cum.repeat(40000)); const ms = Date.now() - t0;
  kiem(`${ma}: tên hàng 40.000 lần "${cum.trim()}" dưới 2 giây (${ms} ms)`, ms < 2000, ms);
}
xong();
