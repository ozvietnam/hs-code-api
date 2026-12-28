// Test cờ chính sách THEO TÊN (lib/policy-name-match.js + nameListings + nối /api/tax) — CEO 08/10/2026:
// "hàng có chính sách, dò theo tên gọi và chức năng chính mà không được gắn cờ để nhân viên kiểm tra lại?"
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { matchPolicyByName, loadRules } = require('../lib/policy-name-match');
const { nameListings, hsListings, bangCua, allDocuments, phuLucDaBo, lookup: lookupRegistry } = require('../lib/plhq-registry');
const { classifyPolicy, dongThue, inChuBang, listingLines } = require('../lib/policy-levels');
const { mapTaxLookup } = require('../lib/tax-mapper');
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup');
const { keywords, normalizeVi } = require('../lib/vi-tokens');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

// 1. Ca thật: 9004.90.10 tên dòng "Kính thuốc" → REVIEW theo 05/2022/TT-BYT, căn cứ ghi rõ.
const kt = matchPolicyByName({ hs: '90049010', tariffNameVi: '- - Kính thuốc' });
check('9004.90.10 "Kính thuốc" → REVIEW 05/2022/TT-BYT', kt.length === 1 && kt[0].level === 'REVIEW' && kt[0].soHieu === '05/2022/TT-BYT' && kt[0].source === 'name', JSON.stringify(kt));
check('căn cứ: "kính thuốc" khớp tên dòng biểu thuế', kt[0]?.canCu === '"kính thuốc" khớp tên dòng biểu thuế' && kt[0]?.nguon === '05/2022/TT-BYT Điều 6 mục 43');

// 2. Chương 70 "kính nổi" / "kính mắt" → KHÔNG (lọc chương).
check('7005 "kính nổi" chương 70 → không', matchPolicyByName({ hs: '70051010', tariffNameVi: 'Kính nổi', productNameVi: 'kính nổi trong' }).length === 0);
check('chương 70 dù tên hàng "kính mắt" → không (chapters của luật)', matchPolicyByName({ hs: '70051010', productNameVi: 'kính mắt' }).length === 0);

// 3. Tên hàng "kính lão" + hs 9004 → có; tên hàng ưu tiên hơn tên dòng biểu thuế trong căn cứ.
const kl = matchPolicyByName({ hs: '90049010', tariffNameVi: '- - Kính thuốc', productNameVi: 'Kính lão chống ánh sáng xanh' });
check('tên hàng "kính lão" + hs 9004 → có, căn cứ theo tên hàng', kl.length === 1 && kl[0].canCu === '"kính lão" khớp tên hàng' && kl[0].matchedIn === 'productNameVi');
check('công dụng cũng khớp được', matchPolicyByName({ hs: '90049090', tariffNameVi: 'Loại khác', purposeVi: 'đeo mắt, kính cận cho học sinh' })[0]?.matchedIn === 'purposeVi');

// 4. Stopword + chuẩn hoá.
check('keywords: bỏ stopword, token ≥ 3 ký tự, bỏ dấu câu, giữ dấu tiếng Việt', JSON.stringify(keywords('Kính mắt, kính áp tròng (cận, viễn, loạn) và dung dịch của kính')) === JSON.stringify(['kính', 'mắt', 'tròng', 'cận', 'viễn', 'loạn', 'dung', 'dịch']));
check('normalizeVi: NFD → NFC, thường, bỏ dấu câu', normalizeVi('KÍNH  thuốc!') === 'kính thuốc' && normalizeVi('kính') === 'kính');
check('"kính" rời không khớp cụm "kính mắt" (khớp theo cụm liền)', matchPolicyByName({ hs: '90049090', productNameVi: 'kính của mắt' }).length === 0);

// 5. Dòng hs:null từ plhq-hs-index → vào chỉ mục tên và khớp được.
const nl = nameListings();
check('nameListings: dòng hs:null gom vào chỉ mục (24/2026/TT-BYT thiết bị y tế)', nl.entries.some((e) => e.soHieu === '24/2026/TT-BYT' && /thiết bị y tế/.test(e.moTa)) && nl.byToken.has('thực'));
const tb = matchPolicyByName({ hs: '90189000', productNameVi: 'sản phẩm, hàng hóa là thiết bị y tế' });
check('khớp dòng không mã của sổ cộng đồng (không lọc chương)', tb.some((m) => m.soHieu === '24/2026/TT-BYT' && m.ruleId === null));
check('vế đơn âm tiết "Thuốc" (28/2026) KHÔNG bắt "Kính thuốc"', !kt.some((m) => m.soHieu === '28/2026/TT-BYT'));
check('vế bổ nghĩa đuôi ("… ngành, lĩnh vực.") không thành cụm: 8522.90.30 "lĩnh vực điện ảnh" → không', matchPolicyByName({ hs: '85229030', tariffNameVi: 'Tấm mạch in đã lắp ráp dùng cho máy ghi hoặc tái tạo âm thanh dùng trong lĩnh vực điện ảnh' }).length === 0);
check('"Thuốc hướng thần" vẫn khớp 28/2026/TT-BYT', matchPolicyByName({ hs: '30049099', productNameVi: 'Thuốc hướng thần' }).some((m) => m.soHieu === '28/2026/TT-BYT'));

// 6. 8536 ổ cắm → không ảnh hưởng (kết quả cũ giữ nguyên).
const sock = mapTaxLookup('85366932');
check('8536.69.32: không cờ theo tên, giữ INFO như cũ', sock.reviewByName === false && sock.hasActionablePolicy === false && sock.policyLevel === 'INFO' && !('policyByName' in sock));
check('đầu vào rỗng → []', matchPolicyByName({}).length === 0 && matchPolicyByName({ hs: '9004' }).length === 0);

// 7. Thang mức: NOTICE + reviewByName + hasActionablePolicy=true, dòng "chuyên viên kiểm".
const c = classifyPolicy('', null, [], kt);
check('classifyPolicy: cờ theo tên → NOTICE, reviewByName, hasActionablePolicy', c.policyLevel === 'NOTICE' && c.reviewByName === true && c.hasActionablePolicy === true);
check('policyLines có dòng "Có thể thuộc quản lý Bộ Y tế theo 05/2022/TT-BYT … chuyên viên kiểm"', /^Có thể thuộc quản lý Bộ Y tế theo 05\/2022\/TT-BYT — "kính thuốc" khớp tên dòng biểu thuế — chuyên viên kiểm$/.test(c.policyLines[0]?.text) && c.policyLines[0].reviewByName === true);
check('không cờ theo tên → reviewByName=false, hasActionablePolicy như cũ', classifyPolicy('', null, [], []).reviewByName === false && classifyPolicy('', null, [], []).hasActionablePolicy === false);

// 7b. Dòng Lưu ý chỉ áp dụng khi hàng thoả điều kiện ghi ở dòng: cũng phải có người xem, ở cấp câu trả lời và ở chính dòng đó.
for (const [hs, dieuKien] of [['85371099', /chỉ khi hàng là: Tủ trung tâm báo cháy/], ['85044090', /chỉ khi hàng là: Thiết bị sạc không dây/], ['85014019', /chỉ khi hàng là: Động cơ điện phòng nổ/], ['85258990', /bảng kê 7 mục, đối chiếu tên hàng, ví dụ: Thiết bị giám sát hành trình/]]) {
  for (const name of [undefined, 'hàng công nghiệp thường']) {
    const r = buildTaxLookup(hs, { name });
    check(`${hs}${name ? ' có tên hàng' : ''}: NOTICE, chuyên viên phải xem, dòng nêu thẳng điều kiện`, r.policyLevel === 'NOTICE' && r.reviewByName === true && r.hasActionablePolicy === true && r.policyLines.some((l) => l.reviewByName && dieuKien.test(l.text)), JSON.stringify(r.policyLines.map((l) => [l.reviewByName, l.text])));
  }
}
for (const [hs, ten] of [['24022090', 'thuốc lá điếu, 37/2013/TT-BCT'], ['84231010', 'cân, 2284/QĐ-BKHCN']]) {
  const r = buildTaxLookup(hs, {});
  check(`${hs} (${ten}): dòng ghi "chưa đối chiếu điều kiện áp dụng" thì chuyên viên phải xem, không hiện như không có chính sách`, r.policyLevel === 'NOTICE' && r.hasActionablePolicy === true && r.policyLines.some((l) => l.reviewByName && /chưa đối chiếu điều kiện áp dụng/.test(l.text)), JSON.stringify(r.policyLines.map((l) => [l.reviewByName, l.text])));
}
check('CA NGƯỢC dòng căn cứ cũ, dòng ghi theo nhóm 8501 của 85014019: không bật ở dòng', mapTaxLookup('85014019').policyLines.filter((l) => l.rule === 'CS_CAN_CU_DA_THAY' || l.soHieu === '49/2026/TT-BXD').every((l) => !l.reviewByName));
for (const [hs, vi] of [['84159019', 'cấm hàng đã qua sử dụng, kể cả khi bảng mô tả hẹp hơn dòng biểu'], ['96170010', 'cấm hàng đã qua sử dụng, tạm nhập tái xuất']]) {
  const r = mapTaxLookup(hs);
  check(`CA NGƯỢC ${hs} (${vi}): lưu ý chung, không bật`, r.policyLevel === 'NOTICE' && r.policyLines.some((l) => /qua sử dụng|QSD/.test(l.text)) && r.reviewByName === false && r.hasActionablePolicy === false && !r.policyLines.some((l) => l.reviewByName), JSON.stringify(r.policyLines.map((l) => l.text)));
}
const chan = mapTaxLookup('94052190');
check('CA NGƯỢC 94052190 đã có dòng chặn: giữ nguyên, dòng tuỳ hàng không bật thêm', chan.policyLevel === 'BLOCKING' && chan.reviewByName === false && chan.policyLines.some((l) => l.level === 'NOTICE' && l.canDoiChieuTenHang));
const cas = buildTaxLookup('28139000', { name: 'Carbon disulfide CAS 75-15-0' });
check('CA NGƯỢC 28139000 bị chặn vì số CAS trong tên hàng: dòng tuỳ hàng thôi mang cờ', cas.policyLevel === 'BLOCKING' && cas.hasActionablePolicy === true && cas.reviewByName === false && !cas.policyLines.some((l) => l.reviewByName) && buildTaxLookup('28139000', {}).reviewByName === true);
// 7c. Câu tóm tắt do AI viết theo mã không được nói chắc hơn dòng chính sách; mã đã chặn và câu ghép từ văn bản thì giữ.
const tomTat = (hs, o = {}) => traThueChoNguoiDoc(hs, o).warnings?.summary || '';
check('85371099, 85044090, 68029190: tóm tắt nói tuỳ loại hàng, không nói "bắt buộc", "chịu kiểm tra", không dẫn văn bản hết hiệu lực', ['85371099', '85044090', '68029190'].every((hs) => /^Có chính sách chỉ áp dụng khi đúng loại hàng/.test(tomTat(hs)) && !/bắt buộc|chịu kiểm tra|10\/2024\/TT-BXD/.test(tomTat(hs))));
check('CA NGƯỢC tóm tắt giữ nguyên ở mã đã chặn (01012100) và câu ghép từ văn bản (38249999)', /kiểm dịch/.test(tomTat('01012100')) && /26\/2026\/NĐ-CP/.test(tomTat('38249999')));

// 7d. Cửa cho người đọc: dòng nói về nghĩa vụ CÓ THỂ có mà máy chưa kết luận được thì chuyên viên phải xem (bảng ghi theo nhóm 4, 6 số; căn cứ cũ chưa có bảng mới trả lời).
for (const [hs, ten, dong] of [
  ['87032354', 'ô tô con', /^Có thể: phải kiểm tra chất lượng nhà nước \(rủi ro cao\) — 49\/2026\/TT-BXD/], ['87042129', 'ô tô tải', /^Có thể: phải kiểm tra chất lượng .*49\/2026/], ['87112096', 'xe máy', /^Có thể: phải kiểm tra chất lượng .*49\/2026/],
  ['40112011', 'lốp ô tô tải', /^Có thể: phải kiểm tra chất lượng .*49\/2026/], ['02109290', 'thịt muối hoặc hun khói (01/2024 nhóm 0210)', /^Có thể: phải kiểm tra an toàn thực phẩm .*01\/2024\/TT-BNNPTNT/], ['94059210', 'bộ phận đèn, bảng 33/2026 không ghi mã', /^Chưa kiểm: .*1182\/QĐ-BCT.*33\/2026\/TT-BCT cùng lĩnh vực không ghi mã này$/],
  ['84181039', 'tủ lạnh, 1725/QĐ-BCT còn hiệu lực', /^Có thể: mặt hàng thuộc danh mục kiểm tra hiệu suất năng lượng và dán nhãn năng lượng — 1725\/QĐ-BCT$/],
  ['22021020', 'nước tăng lực, 28/2026 không ghi mã nhưng còn ghi nước ngọt ở mã khác', /^Có thể: phải kiểm tra an toàn thực phẩm — 28\/2026\/TT-BCT; chỉ khi là hàng mà bảng ghi ở mã khác, như \(trích, chưa hết\): Nước, kể cả nước khoáng và nước có ga, đã pha thêm đường/]]) {
  for (const name of [undefined, 'hàng công nghiệp thường']) {
    const r = traThueChoNguoiDoc(hs, { name }); const w = r.warnings || {};
    check(`${hs} (${ten})${name ? ' có tên hàng' : ''}: chuyên viên phải xem, mức vẫn là lưu ý, không bật cờ bắt buộc`, r.policyLevel === 'NOTICE' && r.reviewByName === true && r.hasActionablePolicy === true && r.policyLines.some((l) => l.reviewByName && dong.test(l.text))
      && !w.requiresLicense && !w.requiresInspection && !w.requiresQuarantine, JSON.stringify(r.policyLines.map((l) => [l.reviewByName, l.text])));
  }
}
for (const [hs, vi, dong] of [['39181011', 'bảng theo nhóm chỉ cấm hàng đã qua sử dụng, tạm nhập tái xuất', /^Có thể: cấm nhập khẩu hàng đã qua sử dụng/], ['96170010', 'chỉ có dòng hàng đã qua sử dụng', /đã qua sử dụng/], ['68021000', 'chỉ có dòng khoáng sản xuất khẩu', /04\/2021\/TT-BXD/],
  ['73069011', '49/2026/TT-BXD đã xác nhận thay, bảng đã đối chiếu không ghi mã', /^Đã đối chiếu: 49\/2026\/TT-BXD \(thay 12\/2022\/TT-BGTVT, 62\/2024\/TT-BGTVT\) không ghi mã này$/]]) {
  const r = traThueChoNguoiDoc(hs);
  check(`CA NGƯỢC ${hs} (${vi}): không bật`, r.policyLines.some((l) => dong.test(l.text)) && r.reviewByName === false && r.hasActionablePolicy === false && !r.policyLines.some((l) => l.reviewByName), JSON.stringify(r.policyLines.map((l) => [l.reviewByName, l.text])));
}
const xe = traThueChoNguoiDoc('87032354').policyLines;
check('CA NGƯỢC 87032354: hạn ngạch ô tô cũ, thủ tục cửa khẩu nhập không bật ở dòng', xe.some((l) => /hạn ngạch/.test(l.text)) && xe.some((l) => /cửa khẩu nhập/.test(l.text)) && xe.filter((l) => !/^Có thể: phải kiểm tra chất lượng/.test(l.text)).every((l) => !l.reviewByName));
check('CA NGƯỢC 73084090: 33/2026/TT-BCT đã có dòng riêng nói thay thì dòng căn cứ cũ không bật', traThueChoNguoiDoc('73084090').policyLines.filter((l) => l.rule === 'CS_CAN_CU_DA_THAY').every((l) => !l.reviewByName) && traThueChoNguoiDoc('73084090').policyLines.some((l) => l.soHieu === '33/2026/TT-BCT' && l.reviewByName));
{ // Bảng của văn bản thay chưa đối chiếu bản gốc thì vắng mã chưa phải là đã kiểm.
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'bang-moi-')); const chiMuc = JSON.parse(fs.readFileSync(new URL('../data/plhq-hs-index.json', import.meta.url), 'utf8'));
  for (const d of chiMuc.documents) if (d.soHieu === '28/2026/TT-BCT') d.table.verified = false;
  fs.writeFileSync(path.join(thuMuc, 'plhq-hs-index.json'), JSON.stringify(chiMuc));
  const ra = spawnSync(process.execPath, ['-e', "const t = require('./lib/tax-lookup').traThueChoNguoiDoc('22021020'); console.log(JSON.stringify([t.reviewByName, t.policyLines.map((l) => l.text)]))"], { cwd: new URL('..', import.meta.url), env: { ...process.env, HS_DATA_DIR: thuMuc }, encoding: 'utf8' });
  fs.rmSync(thuMuc, { recursive: true, force: true });
  check('22021020 khi bảng 28/2026/TT-BCT chưa đối chiếu bản gốc: chuyên viên phải xem', /^\[true,\["Căn cứ cũ/.test(ra.stdout.trim().split('\n').at(-1)), `${ra.stdout}${ra.stderr}`.slice(-300));
}
const cau = traThueChoNguoiDoc('84264100').policyLines;
check('CA NGƯỢC 84264100 đã có dòng chặn: dòng "Có thể" theo nhóm không bật thêm', cau.some((l) => l.level === 'BLOCKING') && cau.some((l) => /^Có thể: phải công bố hợp quy/.test(l.text)) && !cau.some((l) => l.reviewByName));
check('các bước trong máy và lời nhắc AI không đổi: 87032354, 94059210 không bật khi không phải cửa cho người đọc', ['87032354', '94059210'].every((hs) => buildTaxLookup(hs, {}).reviewByName === false && mapTaxLookup(hs).reviewByName === false));
// Dựng sẵn từng loại dòng bảng ghi theo nhóm 4 số: chỉ loại nghĩa vụ của hàng nhập, hàng mới mới bật.
const theoNhom = (l, cua = true) => classifyPolicy('', null, [{ hs: '9999', soHieu: '1/2099/TT-BCT', active: true, match: { level: 'HS4', code: '9999' }, moTa: 'Hàng A', soDong: 1, dieuKien: '', ...l }], [], { hs: '99990000', choNguoiDoc: cua });
const QSD = 'Chỉ áp dụng đối với hàng tiêu dùng đã qua sử dụng';
for (const [l, bat] of [[{ loaiTacDong: 'KIEM_TRA_CHAT_LUONG' }, true], [{ loaiTacDong: 'GIAY_PHEP' }, true], [{ loaiTacDong: 'KIEM_DICH_THUC_VAT' }, true], [{ loaiTacDong: 'CAM_NHAP_KHAU' }, true],
  [{ loaiTacDong: 'CAM_NHAP_KHAU', dieuKien: QSD }, false], [{ loaiTacDong: 'KIEM_TRA_CHAT_LUONG', dieuKien: QSD }, false], [{ loaiTacDong: 'GIAY_PHEP', dieuKien: `Hạn ngạch thuế quan nhập khẩu theo cam kết CPTPP; ${QSD}` }, false], [{ loaiTacDong: 'CAM_XUAT_KHAU' }, false],
  [{ loaiTacDong: 'KHAC', dieuKien: 'tạm ngừng kinh doanh tạm nhập, tái xuất' }, false], [{ loaiTacDong: 'KIEM_TRA_CHAT_LUONG', active: false }, false]]) {
  const r = theoNhom(l);
  check(`bảng ghi theo nhóm, ${l.loaiTacDong}${l.dieuKien ? ` "${l.dieuKien.slice(0, 40)}"` : ''}${l.active === false ? ' hết áp dụng' : ''}: ${bat ? 'bật' : 'không bật'}`, r.reviewByName === bat && r.hasActionablePolicy === bat && r.policyLevel !== 'BLOCKING' && !theoNhom(l, false).reviewByName, JSON.stringify(r));
}
check('tóm tắt: chỉ có căn cứ cũ thì nói đúng lý do, có dòng tuỳ hàng thì giữ câu tuỳ hàng', /^Chưa rõ danh mục Biểu thuế dẫn cho mã này còn áp dụng không/.test(tomTat('94059210')) && /^Có chính sách chỉ áp dụng khi đúng loại hàng/.test(tomTat('87032354')) && /^Có chính sách chỉ áp dụng khi đúng loại hàng/.test(tomTat('85013221')));

// 7e. Cũng nguyên tắc ấy: thuế phòng vệ thương mại tuỳ nước xuất xứ và nhà sản xuất; hoá chất chưa có mã CAS, hàm lượng, mục đích nhập.
for (const hs of ['72091610', '72104111', '76041010', '54023310', '94013900']) {
  const r = traThueChoNguoiDoc(hs); const w = r.warnings || {}; const dong = r.policyLines.filter((l) => l.loaiTacDong === 'PHONG_VE_THUONG_MAI'); const so = dong[0]?.soHieu;
  check(`${hs}: chuyên viên phải xem; tóm tắt nói có thể phải nộp thuế, tuỳ nước xuất xứ và nhà sản xuất, dẫn đúng quyết định của dòng`, r.policyLevel === 'NOTICE' && r.reviewByName === true && r.hasActionablePolicy === true && dong.every((l) => l.reviewByName && / xuất xứ \p{Lu}/u.test(l.text))
    && so && /^Có thể phải nộp thuế phòng vệ thương mại .*tuỳ nước xuất xứ và nhà sản xuất: [^:]*thuế chống bán phá giá [^:]* xuất xứ (?:Trung Quốc|Hàn Quốc)/.test(w.summary) && !/\b[A-Z]{2}\b(?! )/.test(w.summary.replace(/QĐ-BCT/g, '')) && w.summary.includes(so) && /chuyên viên kiểm\.$/.test(w.summary) && !w.requiresLicense && !w.requiresInspection, JSON.stringify([w.summary, r.policyLines.map((l) => [l.reviewByName, l.text])]));
}
const cuaDoc = (cs, bang = [], them = {}) => classifyPolicy(cs, null, bang, [], { hs: '99990000', choNguoiDoc: true, ...them });
{ // #3229: 84152010 (và lệnh cấm nhập khẩu có điều kiện chưa đối chiếu được với hàng) phải là "Cần chuyên viên kiểm" ở cửa cho người đọc; mã đã chặn (71021000, 84151020) và đường trong máy giữ nguyên.
  const dk119 = 'Danh mục số 01 Phụ lục VI NĐ 06/2022/NĐ-CP (bổ sung bởi NĐ 119/2025/NĐ-CP): Chỉ cấm khi sản phẩm sử dụng hoặc có chứa chất HCFC-22';
  const camDk = cuaDoc('', [{ hs: '84152010', soHieu: '119/2025/NĐ-CP', active: true, match: { level: 'HS8', code: '84152010' }, loaiTacDong: 'CAM_NHAP_KHAU', moTa: 'Loại dùng trong xe có động cơ', soDong: 1, dieuKien: dk119 }]);
  const camDkMay = cuaDoc('', [{ hs: '84152010', soHieu: '119/2025/NĐ-CP', active: true, match: { level: 'HS8', code: '84152010' }, loaiTacDong: 'CAM_NHAP_KHAU', moTa: 'Loại dùng trong xe có động cơ', soDong: 1, dieuKien: dk119 }], { choNguoiDoc: false });
  check(
    'cấm nhập khẩu có điều kiện (119/2025/NĐ-CP): cửa cho người đọc bật chuyên viên kiểm, các bước trong máy không đổi',
    camDk.policyLevel === 'NOTICE' && camDk.reviewByName === true && camDk.hasActionablePolicy === true && camDk.policyLines[0]?.reviewByName === true && camDkMay.reviewByName === false && camDkMay.hasActionablePolicy === false,
    JSON.stringify({ camDk, camDkMay }),
  );
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'cam-dk-'));
  const chiMuc = JSON.parse(fs.readFileSync(new URL('../data/plhq-hs-index.json', import.meta.url), 'utf8'));
  if (!(chiMuc.documents || []).some((d) => d.soHieu === '119/2025/NĐ-CP')) {
    chiMuc.documents.push({
      soHieu: '119/2025/NĐ-CP',
      ten: 'Nghị định sửa đổi NĐ 06/2022/NĐ-CP',
      tinhTrang: 'CON_HIEU_LUC',
      hieuLucTu: '2025-06-09',
      hetHieuLucTu: null,
      hieuLucDaDoiChieu: true,
      table: { file: 'danh-muc/119-2025-nd-cp.csv', verified: true, phienBanAhtn: 'AHTN_2022' },
      slug: '119-2025-nd-cp',
      rows: [
        { hs: '84152010', moTa: 'Máy điều hoà không khí dùng cho người trong xe có động cơ', loaiTacDong: 'CAM_NHAP_KHAU', mucRuiRo: null, dieuKien: dk119 },
        { hs: '84151020', moTa: 'Máy điều hoà không khí', loaiTacDong: 'CAM_NHAP_KHAU', mucRuiRo: null, dieuKien: dk119 },
      ],
    });
  }
  fs.writeFileSync(path.join(thuMuc, 'plhq-hs-index.json'), JSON.stringify(chiMuc));
  const script = `
    const { traThueChoNguoiDoc, buildTaxLookup } = require('./lib/tax-lookup');
    const rFull = traThueChoNguoiDoc('84152010');
    const rGon = traThueChoNguoiDoc('84152010', { gon: true });
    const rMay = buildTaxLookup('84152010', {});
    const r1020 = traThueChoNguoiDoc('84151020');
    const r7102 = traThueChoNguoiDoc('71021000');
    console.log(JSON.stringify({
      rFull: { policyLevel: rFull.policyLevel, reviewByName: rFull.reviewByName, hasActionablePolicy: rFull.hasActionablePolicy, summary: rFull.warnings?.summary, camRev: rFull.policyLines?.find((l) => l.soHieu === '119/2025/NĐ-CP')?.reviewByName },
      rGon: { policyLevel: rGon.policyLevel, hasActionablePolicy: rGon.hasActionablePolicy, camRev: rGon.policyLines?.find((l) => l.rule === 'LISTING_CAM_NHAP_KHAU' && /có điều kiện/.test(l.text))?.reviewByName },
      rMay: { policyLevel: rMay.policyLevel, reviewByName: rMay.reviewByName, hasActionablePolicy: rMay.hasActionablePolicy },
      r1020: { policyLevel: r1020.policyLevel, cam119Rev: Boolean(r1020.policyLines?.find((l) => l.soHieu === '119/2025/NĐ-CP')?.reviewByName) },
      r7102: { policyLevel: r7102.policyLevel, reviewByName: r7102.reviewByName },
    }));
  `;
  const ra = spawnSync(process.execPath, ['-e', script], { cwd: new URL('..', import.meta.url), env: { ...process.env, HS_DATA_DIR: thuMuc }, encoding: 'utf8' });
  fs.rmSync(thuMuc, { recursive: true, force: true });
  const kq119 = JSON.parse(ra.stdout.trim().split('\n').at(-1) || '{}');
  check(
    '84152010 nạp 119/2025/NĐ-CP: /api/tax (đủ & gọn) bật chuyên viên kiểm, tóm tắt nói cần chuyên viên kiểm; trong máy và 84151020, 71021000 giữ nguyên',
    kq119.rFull?.policyLevel === 'NOTICE' && kq119.rFull?.reviewByName === true && kq119.rFull?.hasActionablePolicy === true && kq119.rFull?.camRev === true
      && /^Có chính sách chỉ áp dụng khi đúng loại hàng.*cần chuyên viên kiểm\.$/.test(kq119.rFull?.summary || '')
      && kq119.rGon?.policyLevel === 'NOTICE' && kq119.rGon?.hasActionablePolicy === true && kq119.rGon?.camRev === true
      && kq119.rMay?.reviewByName === false && kq119.rMay?.hasActionablePolicy === false
      && kq119.r1020?.policyLevel === 'BLOCKING' && kq119.r1020?.cam119Rev === false
      && kq119.r7102?.policyLevel === 'BLOCKING' && kq119.r7102?.reviewByName === false,
    `${ra.stdout}${ra.stderr}`.slice(-500),
  );
}
const pv = cuaDoc('Áp thuế CBPG Hàng A (XX) (9999/QĐ-BCT-2099)');
check('dòng thuế chống bán phá giá bất kỳ ở cột cs: bật ở cửa cho người đọc, các bước trong máy không bật', pv.reviewByName === true && pv.policyLevel === 'NOTICE' && cuaDoc('Áp thuế CBPG Hàng A (XX) (9999/QĐ-BCT-2099)', [], { choNguoiDoc: false }).reviewByName === false);
check('CA NGƯỢC quyết định phòng vệ sổ ghi đã hết hiệu lực (662/QĐ-BCT): nói theo sổ, không bật', cuaDoc('Áp thuế CBPG Đường (662/QĐ-BCT)').policyLines.every((l) => l.rule === 'CS_VB_HET_HIEU_LUC' && l.level === 'INFO' && !l.reviewByName));
check('CA NGƯỢC 17011300 đã có dòng chặn: dòng thuế phòng vệ, hạn ngạch không bật thêm', traThueChoNguoiDoc('17011300').policyLevel === 'BLOCKING' && !traThueChoNguoiDoc('17011300').policyLines.some((l) => l.reviewByName));
{ // Mỗi quyết định kể đúng một lần, đủ cả hai nguồn; nước lấy ở dòng của sổ, in tên tiếng Việt.
  const cau = (hs) => traThueChoNguoiDoc(hs).warnings.summary; const thieu = [['72259990', ['1959', '2310', '2822', '3176']], ['72269919', ['2310', '2822']], ['72269999', ['2310', '2822']]].filter(([hs, so]) => (cau(hs).match(/\d+(?=\/QĐ-BCT)/g) || []).sort().join() !== so.join());
  check('72259990, 72269919, 72269999: tóm tắt kể đủ mọi quyết định phòng vệ, mỗi quyết định một lần', !thieu.length, JSON.stringify(thieu.map(([hs]) => cau(hs))));
  const soi = traThueChoNguoiDoc('54023310'); const chu = [soi.warnings.summary, soi.policyLines.find((l) => l.soHieu === '2652/QĐ-BCT').text];
  check('54023310: cột cs ghi "IN, ID, MA, CN" → in "Trung Quốc, Malaysia, Indonesia và Ấn Độ" theo sổ, ở cả tóm tắt lẫn dòng', chu.every((c) => c.includes('Trung Quốc, Malaysia, Indonesia và Ấn Độ') && !/\bMA\b/.test(c)), JSON.stringify(chu));
  check('quyết định chỉ có ở cột cs thì vẫn kể, theo chữ của cột', cuaDoc('Áp thuế CBPG Hàng A (XX) (9999/QĐ-BCT-2099)').policyLines.length === 1 && dongThue(cuaDoc('Áp thuế CBPG Hàng A (XX) (9999/QĐ-BCT-2099)').policyLines).phongVe[0] === 'áp thuế chống bán phá giá Hàng A (XX) (9999/QĐ-BCT-2099)');
  const muoi = traThueChoNguoiDoc('25010050');
  check('25010050 hạn ngạch: dòng cột cs bật cho chuyên viên xem, tóm tắt dẫn 48/2026/TT-BCT, không dẫn văn bản cũ', muoi.policyLines.some((l) => l.rule === 'TRADE_REMEDY_OR_QUOTA' && l.reviewByName) && muoi.warnings.summary.startsWith('Có thể thuộc diện hạn ngạch thuế quan nhập khẩu — 48/2026/TT-BCT.') && !/12\/2018/.test(muoi.warnings.summary), muoi.warnings.summary);
}
{ // Vế "Trừ …" ở điều kiện của bảng là hàng ĐƯỢC TRỪ: in "trừ khi là", không bao giờ in thành điều kiện áp dụng.
  const duoiDong = (hs, vb, tra = traThueChoNguoiDoc) => tra(hs).policyLines.find((l) => l.text.includes(`— ${vb}`)).text.split(`— ${vb}`)[1];
  const sai = [
    ['09022010', '01/2024/TT-BNNPTNT', '; trừ khi là: loại đã được chế biến và đóng gói trong bao bì có ghi nhãn'], ['09061100', '01/2024/TT-BNNPTNT', '; trừ khi là: dạng đã được nghiền thành bột và được đóng gói trong bao bì kín có ghi nhãn'],
    ['44032110', '01/2024/TT-BNNPTNT', '; trừ khi là: gỗ đã xử lý bằng sơn, chất creozot hoặc chất bảo quản khác'], ['69072193', '41/2026/TT-BXD', '; bảng ghi cho: Gạch gốm ốp lát; trừ khi là: sản phẩm sản xuất, chế tạo riêng cho công trình'],
    ['68029200', '41/2026/TT-BXD', '; chỉ khi là: Đá ốp lát: Đá ốp lát tự nhiên; Đá ốp lát nhân tạo; trừ khi là: sản phẩm sản xuất, chế tạo riêng cho công trình'], ['08140000', '01/2024/TT-BNNPTNT', '; có loại được trừ, phải đối chiếu bảng'],
    ['04071110', '48/2026/TT-BCT', '; trừ khi là: trứng đã thụ tinh để ấp (mã HS: 0407.11, 0407.19)'], ['24011010', '48/2026/TT-BCT', ''],
    ['04072100', '48/2026/TT-BCT', ''], ['61012000', '48/2026/TT-BCT', '; bảng ghi cho: Toàn bộ chương 61 (nhóm 61.01)'], ['64011000', '48/2026/TT-BCT', '; bảng ghi cho: Toàn bộ chương 64 (nhóm 64.01)'], ['39261000', '48/2026/TT-BCT', ''],
    ['61151010', '48/2026/TT-BCT', '; trừ khi là: tất, vớ dùng cho người giãn tĩnh mạch, từ sợi tổng hợp (mã HS: 6115.10.10)'], ['39269099', '48/2026/TT-BCT', '; trừ khi là: đinh phản quang bằng nhựa (mã HS: 3926.90.99)'],
  ].filter(([hs, vb, mong]) => !duoiDong(hs, vb).endsWith(mong) || (!mong && duoiDong(hs, vb)));
  check('chè, quế, gỗ tròn, gạch, đá (nối từ mã biểu cũ), vỏ quả, trứng ấp: in đúng hàng được trừ; vế trừ ghi mã HS khác mã đang tra, thuốc lá chỉ một vài cam kết trừ thì không in', !sai.length, JSON.stringify(sai.map(([hs, vb]) => [hs, duoiDong(hs, vb)])));
  check('các bước trong máy giữ câu gốc: 09022010, 69072193', !/trừ khi là/.test(duoiDong('09022010', '01/2024/TT-BNNPTNT', buildTaxLookup) + duoiDong('69072193', '41/2026/TT-BXD', buildTaxLookup)));
  const VB = '9999/2099/TT-ABC'; const muc = (them) => ({ soHieu: VB, active: true, match: { level: 'HS4', code: '0902' }, loaiTacDong: 'KIEM_DICH_THUC_VAT', soDong: 1, table: { verified: true }, moTa: 'Chè, đã hoặc chưa pha hương liệu', dieuKien: null, ...them });
  const duoi = (...ds) => inChuBang(classifyPolicy('', null, ds.map(muc), [], { hs: '09024010', choNguoiDoc: true }).policyLines)[0].text.split(VB)[1];
  const ca = [
    ['vế trừ đứng sau vế khác', [{ dieuKien: 'QCVN 1:2099; ngoại trừ: chè túi lọc; không bao gồm chè dây' }], '; trừ khi là: chè túi lọc; chè dây'],
    ['sau vế trừ còn vế khác', [{ dieuKien: 'Trừ chè túi lọc; chè dây' }], '; có loại được trừ, phải đối chiếu bảng'],
    ['tên hàng đã nói, chỉ khác dấu', [{ moTa: 'Chè xanh (Trừ chè túi lọc, gói nhỏ)', dieuKien: 'QCVN 1:2099; trừ: chè túi lọc gói nhỏ' }], '; chỉ khi là: Chè xanh (Trừ chè túi lọc, gói nhỏ)'],
    ['hai mục cùng trừ một thứ, chép hơi khác', [{ dieuKien: 'Trừ chè đã chế biến (sấy, ướp...)' }, { phuLuc: 'II', dieuKien: 'Trừ chè đã chế biến (sấy, ướp…)' }], '; trừ khi là: chè đã chế biến (sấy, ướp...)'],
    ['hai mục trừ hai thứ', [{ dieuKien: 'Trừ chè túi lọc' }, { phuLuc: 'II', dieuKien: 'Trừ chè dây' }], '; có loại được trừ, phải đối chiếu bảng'],
    ['một mục không trừ gì', [{ dieuKien: 'Trừ chè túi lọc' }, { phuLuc: 'II' }], ''],
    ['vế trừ ghi mã HS khác, mã ở cuối chuỗi kể', [{ dieuKien: 'Trừ chè túi lọc; chè dây (mã HS: 09.03, 0902.10)' }], ''],
    ['mã HS của chữ Trừ sau không lan lên chữ Trừ trước', [{ dieuKien: 'Trừ chè túi lọc; trừ chè dây (mã HS: 2106.90)' }], '; trừ khi là: chè túi lọc'],
    ['chỉ vài vế dính mã đang tra', [{ dieuKien: 'Trừ chè vàng (mã HS: 0902.10.10); chè dây; chè đen vụn (mã HS: 0902.40); chè hoa (mã HS: 2106.90)' }], '; trừ khi là: chè dây; chè đen vụn (mã HS: 0902.40)'],
    ['số thứ tự đứng đầu tên hàng', [{ moTa: '12. Chè vàng' }], '; chỉ khi là: Chè vàng'], ['tên hàng tự kể 1., 2. thì giữ', [{ moTa: '1. Chè vàng 2. Chè dây' }], '; chỉ khi là: 1. Chè vàng 2. Chè dây'],
    ['vế trừ quá dài', [{ dieuKien: `Trừ ${'chè túi lọc, '.repeat(20)}` }], '; có loại được trừ, phải đối chiếu bảng'],
    ['chữ "trừ" không đứng đầu vế', [{ dieuKien: 'Áp dụng cho mọi loại trừ chè túi lọc' }], ''],
  ].filter(([, ds, mong]) => duoi(...ds) !== mong);
  check('quy tắc đọc vế trừ, văn bản bất kỳ', !ca.length, JSON.stringify(ca.map(([ten, ds]) => [ten, duoi(...ds)])));
  const [theoTen] = inChuBang(listingLines([muc({ match: { level: 'HS8', code: '09024010' }, dieuKien: 'Trừ chè dây (mã HS: 2106.90)' })], { hs: '09024010', choNguoiDoc: true, hangText: 'chè lá' }));
  check('khách có ghi tên hàng: dòng chặn vẫn lọc vế trừ theo mã đang tra', theoTen.level === 'BLOCKING' && !/trừ/.test(theoTen.text), theoTen.text);
  const dai = ['; trừ', ' trừ', ';', ' ', ' mã HS: 1.1', '1.'].map((x) => { const luc = Date.now(); duoi({ dieuKien: `Trừ${x.repeat(40000)}` }); return Date.now() - luc; });
  check('ReDoS: điều kiện dài 40.000 từ lặp, mỗi ca dưới 2 giây', dai.every((ms) => ms < 2000), JSON.stringify(dai));
}
const hoaChat = (o) => { const r = traThueChoNguoiDoc('32129011', o); return [r.reviewByName, r.hasActionablePolicy, r.policyLines.find((l) => /^CAS_/.test(l.rule))?.rule]; };
check('32129011, 38180000 chưa có mã CAS; có CAS mà thiếu mục đích nhập: chuyên viên phải xem', JSON.stringify([hoaChat({}), hoaChat({ cas: '7429-90-5:65' })]) === JSON.stringify([[true, true, 'CAS_CAN_XAC_MINH_MSDS'], [true, true, 'CAS_ND24_PL2_CAN_MUC_DICH']]) && traThueChoNguoiDoc('38180000').reviewByName === true, JSON.stringify([hoaChat({}), hoaChat({ cas: '7429-90-5:65' })]));
check('CA NGƯỢC 32129011 có mã CAS và hàm lượng dưới ngưỡng: đã kết luận được, không bật', hoaChat({ cas: '7429-90-5:0.05' })[0] === false, JSON.stringify(hoaChat({ cas: '7429-90-5:0.05' })));
const cauNhom = (hs, vb) => traThueChoNguoiDoc(hs).policyLines.find((l) => l.soHieu === vb && /^Có thể: phải/.test(l.text))?.text || '';
check('bảng ghi theo nhóm nêu một món: câu nói đúng điều kiện "chỉ khi là"; mã đã khớp đủ 8 số vẫn "bảng ghi cho"', [['84137042', '125/2026/TT-BCA', 'Máy bơm chữa cháy các loại'], ['84818059', '125/2026/TT-BCA', 'Trụ nước chữa cháy'], ['84795000', '49/2026/TT-BXD', 'Xe thi công mặt đường']]
  .every(([hs, vb, mon]) => cauNhom(hs, vb).endsWith(`— ${vb}; chỉ khi là: ${mon}`)) && traThueChoNguoiDoc('84131910').policyLines.some((l) => l.text.endsWith('; bảng ghi cho: Máy bơm chữa cháy các loại')), cauNhom('84137042', '125/2026/TT-BCA'));
check('các bước trong máy không đổi: 76041010, 32129011', ['76041010', '32129011'].every((hs) => buildTaxLookup(hs, {}).reviewByName === false));
const trangThai = (hs, tra = traThueChoNguoiDoc) => tra(hs, {}).nghiaVuHoaChat?.trangThai;
{ // Chương 28, 29: dòng khai báo áp cho mọi lô, câu tóm tắt không được chỉ nói "tuỳ hàng", "tuỳ mã CAS".
  const KB = 'Phải khai báo hoá chất nhập khẩu trước khi thông quan, trừ trường hợp được miễn. '; const tom = (hs, o) => traThueChoNguoiDoc(hs, o).warnings.summary;
  check('28011000: tóm tắt nói phải khai báo rồi mới nói dòng tuỳ hàng', tom('28011000').startsWith(`${KB}Có chính sách chỉ áp dụng khi đúng loại hàng`), tom('28011000'));
  check('28492000 có số CAS: tóm tắt nói phải khai báo, chỉ giấy phép, giấy chứng nhận mới tuỳ mã CAS', tom('28492000', { cas: '106-99-0' }) === `${KB}Giấy phép, giấy chứng nhận hoá chất tuỳ mã CAS, hàm lượng và mục đích nhập. Máy chưa kết luận được, cần chuyên viên kiểm.`, tom('28492000', { cas: '106-99-0' }));
  const alumin = (netMassKg) => tom('28182000', { cas: '1344-28-1', netMassKg });
  check('28182000 oxit nhôm (CAS 1344-28-1): lô 5 kg được miễn khai báo thì tóm tắt không nói phải khai báo; lô 50 kg thì nói', !/Phải khai báo/.test(alumin(5)) && /chuyên viên kiểm\.$/.test(alumin(5)) && alumin(50).startsWith(KB), JSON.stringify([alumin(5), alumin(50)]));
  check('CA NGƯỢC 38021010, 76041010: không phải chương 28, 29 thì tóm tắt không nói khai báo hoá chất', ['38021010', '76041010'].every((hs) => !/khai báo hoá chất/.test(tom(hs))), [tom('38021010'), tom('76041010')].join(' | '));
}
const [HC_CO, HC_CHUA] = ['29222100', '29336100', '29053900', '32129011', '35071000', '38085210'].reduce(([a, b], hs) => (trangThai(hs) === 'CO_CHINH_SACH_GHI_NHAN_THEO_MA_HS' ? [[...a, hs], b] : [a, [...b, hs]]), [[], []]);
check('trạng thái hoá chất: dòng "có thể" không làm mã thành "có chính sách ghi nhận theo mã"; dòng khai báo của chương 28, 29 và dòng nêu đích danh chất thì có', HC_CO.join() === '29222100,29336100,29053900' && HC_CHUA.every((hs) => /^CHUA_RO/.test(trangThai(hs)) && trangThai(hs) === trangThai(hs, buildTaxLookup)), JSON.stringify([HC_CO, HC_CHUA]));
check('CA NGƯỢC 52029900: dòng thông tin (INFO) không bật, kể cả câu có chữ "Có thể"', traThueChoNguoiDoc('52029900').policyLines.some((l) => l.level === 'INFO' && /^Có thể/.test(l.text)) && traThueChoNguoiDoc('52029900').reviewByName === false && !traThueChoNguoiDoc('52029900').policyLines.some((l) => l.reviewByName));
check('94059210: các bước trong máy vẫn đủ ba trường canCuDaThay', JSON.stringify(Object.keys(buildTaxLookup('94059210', {}).policyLines.find((l) => l.rule === 'CS_CAN_CU_DA_THAY').canCuDaThay)) === '["boi","tuNgay","ids"]');
{ // Dòng của bảng mới chỉ tính là đã trả lời khi còn áp dụng.
  const bang = (active) => [{ hs: '9405', soHieu: '33/2026/TT-BCT', active, match: { level: 'HS4', code: '9405' }, loaiTacDong: 'CONG_BO_HOP_QUY', moTa: 'Hàng A', soDong: 1, dieuKien: '' }];
  const cu = (active) => cuaDoc('Hàng hóa KTCN về chất lượng SP HH nhóm 2 (1182/QĐ-BCT-PL1-2021)', bang(active)).policyLines.find((l) => l.rule === 'CS_CAN_CU_DA_THAY');
  check('căn cứ cũ: dòng 33/2026/TT-BCT đang áp dụng thì nói thay, hết áp dụng thì chuyên viên vẫn phải xem', !cu(true) && cu(false).reviewByName === true, JSON.stringify([cu(true), cu(false)]));
}
{ // 7f. Dòng cột cs mà bảng của sổ đã trả lời (doiChieuCotCs): mỗi nhánh một ca, kèm ca ngược.
  const dong = (hs) => traThueChoNguoiDoc(hs).policyLines.map((l) => l.text); const lan = (hs, re) => dong(hs).filter((t) => re.test(t)).length; const goc = (hs) => mapTaxLookup(hs).policyLines.map((l) => l.text);
  const DOC = [...new Set(['72259990', '64041910', '87021010', '94059210', '84181039', '38086110', '90049050', '39262060', '84158111'])];
  check('72259990: mỗi văn bản nói một lần, còn nước xuất xứ, cả đáp án trong 8 dòng', [/1959\/QĐ-BCT/, /3176\/QĐ-BCT/, /765\/QĐ-BCT/].every((re) => lan('72259990', re) === 1 && goc('72259990').filter((t) => re.test(t)).length === 2) && dong('72259990').length <= 8
    && /^Thuế chống bán phá giá chính thức đối với thép cán nóng độ dày 1,2–25,4 mm, .* xuất xứ Trung Quốc — 1959\/QĐ-BCT$/.test(dong('72259990')[0]), JSON.stringify(dong('72259990')));
  check('87021010: có dòng 49/2026/TT-BXD, 31/2026/QĐ-TTg thì hết dòng dẫn 12/2022, 23/2019; dòng 31/2026 nói luôn nghĩa vụ', !lan('87021010', /12\/2022|23\/2019/) && lan('87021010', /^Có thể: hàng nhập khẩu phải làm thủ tục hải quan tại cửa khẩu nhập — 31\/2026\/QĐ-TTg; bảng ghi cho: Xe ô tô chở người dưới 16 chỗ ngồi$/) === 1, JSON.stringify(dong('87021010')));
  check('CA NGƯỢC 38086110: cùng 16/2024/TT-BYT nhưng khác thủ tục (đăng ký lưu hành, kiểm tra chất lượng) thì giữ cả hai', lan('38086110', /16\/2024\/TT-BYT/) === 2 && traThueChoNguoiDoc('38086110').policyProcedures.some((p) => p.code === 'giay-phep-luu-hanh'), JSON.stringify(dong('38086110')));
  const bang = (soHieu, loaiTacDong, level = 'HS8', dieuKien = '') => ({ hs: '99990000', soHieu, active: true, match: { level, code: level === 'HS8' ? '99990000' : '9999' }, loaiTacDong, moTa: 'Hàng A', soDong: 1, dieuKien });
  const TP = 'Thực phẩm, phụ gia thực phẩm (15/2024/TT-BYT)'; const chu = (cs, ds, them) => cuaDoc(cs, ds, them).policyLines.map((l) => l.text);
  check('dòng cột cs mức chặn: dòng sổ mức chặn cùng văn bản thì nói thay; chỉ có dòng "Có thể" thì giữ', chu(TP, [bang('15/2024/TT-BYT', 'KIEM_TRA_ATTP')]).length === 1 && chu(TP, [bang('15/2024/TT-BYT', 'KIEM_TRA_ATTP', 'HS4')]).includes(TP), JSON.stringify(chu(TP, [bang('15/2024/TT-BYT', 'KIEM_TRA_ATTP', 'HS4')])));
  check('CA NGƯỢC văn bản có bảng nhiều loại nghĩa vụ (01/2024/TT-BNNPTNT): dòng an toàn thực phẩm không nói thay dòng kiểm dịch', chu('Thực vật phải kiểm dịch (01/2024/TT-BNNPTNT M9)', [bang('01/2024/TT-BNNPTNT', 'KIEM_TRA_ATTP')]).length === 2);
  const NHOM2 = 'Hàng hóa KTCN về chất lượng SP HH nhóm 2 (1182/QĐ-BCT-PL1-2021)'; const hangCu = cuaDoc(NHOM2, [bang('33/2026/TT-BCT', 'KIEM_TRA_CHAT_LUONG', 'HS4', QSD)]);
  check('CA NGƯỢC dòng sổ chỉ nói hàng đã qua sử dụng thì không nói thay dòng chưa kiểm của hàng mới', hangCu.reviewByName === true && hangCu.policyLines.some((l) => l.reviewByName && l.text.includes('1182/QĐ-BCT') && !/không ghi mã này/.test(l.text)), JSON.stringify(hangCu.policyLines.map((l) => [l.reviewByName, l.text])));
  const [phongVe] = inChuBang(cuaDoc('', [bang('9999/QĐ-BCT', 'PHONG_VE_THUONG_MAI', 'HS8', `Điều 1: Thuế CBPG chính thức đối với ${'thép tấm '.repeat(30)}xuất xứ Trung Quốc và Hàn Quốc từ 14/08/2025`)]).policyLines);
  check('dòng thuế phòng vệ có tên hàng quá dài: cắt tên hàng, giữ nước xuất xứ và số quyết định trong 200 ký tự', phongVe.text.length <= 200 && /^Thuế chống bán phá giá chính thức đối với thép tấm .*… xuất xứ Trung Quốc và Hàn Quốc — 9999\/QĐ-BCT$/.test(phongVe.text), phongVe.text);
  check('các bước trong máy giữ đủ dòng cột cs', chu(TP, [bang('15/2024/TT-BYT', 'KIEM_TRA_ATTP')], { choNguoiDoc: false }).length === 2);
  // Vắng mã: văn bản thay đã xác nhận.
  const ong = traThueChoNguoiDoc('73069011');
  check('73069011: đã đối chiếu, không ghi mã → một câu, mức INFO; phần soát căn cứ và danh sách văn bản cũng thôi nhắc văn bản cũ', ong.policyLines.at(-1).level === 'INFO' && !ong.policyBasisReview && !ong.policyBasisStatus && mapTaxLookup('73069011').policyBasisStatus === 'OUTDATED_BASIS' && !ong.vanBanQuanLy.some((v) => /12\/2022|62\/2024/.test(v)), JSON.stringify([ong.policyBasisReview, ong.vanBanQuanLy]));
  const KHAC_MA = '; chỉ khi là hàng mà bảng ghi ở mã khác, như'; const cungLoai = [
    ['64041990', `Có thể: phải kiểm tra chất lượng nhà nước — 16/2026/TT-BNV${KHAC_MA}: Phương tiện bảo vệ chân cho người lao động: - Giày hoặc ủng cách điện; - Giày, ủng an toàn.`],
    ['61130030', `Có thể: phải kiểm tra chất lượng nhà nước — 16/2026/TT-BNV${KHAC_MA}: Quần áo chống nhiệt và lửa cho người lao động`],
    ['69041000', `Có thể: phải công bố hợp quy — 41/2026/TT-BXD${KHAC_MA}: Gạch gốm ốp lát; trừ khi là: sản phẩm sản xuất, chế tạo riêng cho công trình`],
    ['70052120', `Có thể: phải kiểm tra chất lượng nhà nước — 41/2026/TT-BXD${KHAC_MA} (trích, chưa hết): Kính xây dựng: Kính nổi; Kính phủ phản quang; Kính phủ bức xạ thấp (Low E);…`],
    ['19019032', `Có thể: phải kiểm tra an toàn thực phẩm — 28/2026/TT-BCT${KHAC_MA} (trích, chưa hết): Chế phẩm thực phẩm từ sản phẩm thuộc các nhóm 04.01 đến 04.04, không chứa ca…`],
    ['68101100', `Có thể: phải công bố hợp quy — 41/2026/TT-BXD${KHAC_MA}: Tấm tường; Đá ốp lát; Sản phẩm bê tông khí chưng áp; Ngói lợp mái; có loại được trừ, phải đối chiếu bảng`],
    ['84251900', `Có thể: phải công bố hợp quy — 16/2026/TT-BNV${KHAC_MA}: Bàn nâng người, sàn nâng người; Pa lăng điện`],
    ['63079090', `Có thể: phải kiểm tra chất lượng nhà nước — 16/2026/TT-BNV${KHAC_MA} (trích, chưa hết): Dây đai an toàn và Hệ thống chống rơi ngã cá nhân cho người lao động (không…`],
    ['87089961', `Có thể: phải kiểm tra chất lượng nhà nước — 49/2026/TT-BXD${KHAC_MA}: Vành hợp kim nhẹ dùng cho xe ô tô; Kính an toàn của xe ô tô`]].filter(([hs, cau]) => { const r = traThueChoNguoiDoc(hs); return !r.policyLines.some((l) => l.text === cau && l.reviewByName && l.level === 'NOTICE') || r.policyBasisReview || /Chưa kiểm/.test(dong(hs)); });
  check('bảng mới không ghi mã nhưng ghi hàng cùng loại ở mã khác: nêu nghĩa vụ và tên hàng trong bảng, chuyên viên xem; cùng phân nhóm 6 số cũng là cùng loại (63079090); tên cùng nhóm 4 số trước, dòng cùng loại đứng đầu, vế trừ của món này không trừ hộ món kia', !cungLoai.length, JSON.stringify(cungLoai.map(([hs]) => [hs, dong(hs)])));
  { // vế trừ của món này không trừ hộ món kia: sửa tạm điều kiện của một mục trong bảng rồi trả lại
    const muc = bangCua('16/2026/TT-BNV').dong.filter((r) => r.hs.startsWith('8425') && r.moTa.startsWith('Bàn nâng')); const goc8425 = muc.map((r) => r.dieuKien); muc.forEach((r) => { r.dieuKien = 'Trừ bàn nâng tay'; }); const sau = dong('84251900'); muc.forEach((r, i) => { r.dieuKien = goc8425[i]; });
    check('84251900: bảng trừ bàn nâng tay thì câu kể cả pa lăng điện không nói có hàng được trừ', muc.length > 0 && sau.some((t) => t.endsWith(`${KHAC_MA}: Bàn nâng người, sàn nâng người; Pa lăng điện`)), JSON.stringify([muc.length, sau])); }
  { // Bỏ chữ đầu quá chung "máy", "thiết" khỏi phép so hàng cùng loại: sáu mã 8421.39, 8479.89 thôi kéo nhầm Thang máy / Thiết bị nâng từ 8428; bảng ghi hai loại nghĩa vụ vẫn tách từng dòng.
    const thieu = ['84213990', '84798910', '84798950', '84798961', '84798969', '84798970'].filter((hs) => lan(hs, /16\/2026.*(?:Thang máy|Thiết bị nâng)/) > 0 || !traThueChoNguoiDoc(hs).policyLines.some((l) => l.level === 'INFO' && /Đã đối chiếu: 16\/2026\/TT-BNV .* không ghi mã này/.test(l.text || '')));
    check('chữ đầu "máy", "thiết" không kéo Thang máy hay Thiết bị nâng vào 84213990, 84798910, 84798950, 84798961, 84798969, 84798970', thieu.length === 0, JSON.stringify({ thieu, d8479: dong('84798910') }));
    const ds16 = bangCua('16/2026/TT-BNV').dong;
    ds16.push({ hs: '64999999', moTa: 'Giày cách điện công nghiệp', loaiTacDong: 'CONG_BO_HOP_QUY', dieuKien: null });
    try {
      check('64041990: bảng ghi hai loại nghĩa vụ thì mỗi loại một dòng, đúng hàng của loại ấy', lan('64041990', /^Có thể: phải kiểm tra chất lượng nhà nước — 16\/2026.*: Phương tiện bảo vệ chân/) === 1 && lan('64041990', /^Có thể: phải công bố hợp quy — 16\/2026.*: Giày cách điện công nghiệp/) === 1, JSON.stringify(dong('64041990')));
    } finally { ds16.pop(); }
  }
  check('61169900 (đã có dòng 33/2026/TT-BCT), 64029990: dòng "bảng ghi ở mã khác" không làm thẻ thủ tục đòi thêm hồ sơ hay thêm bộ', ['61169900', '64029990'].every((hs) => { const the = (r) => JSON.stringify(r.policyProcedures || []); const r = traThueChoNguoiDoc(hs); return r.policyLines.some((l) => l.text.includes(KHAC_MA)) && r.policyProcedures.length > 0 && the(r) === the(buildTaxLookup(hs, {})); }), JSON.stringify(traThueChoNguoiDoc('61169900').policyProcedures?.map((p) => [p.code, p.ministry])));
  check('dòng ấy ở bản gọn vẫn kể tên hàng (hsListings của mã không có), kể cả khi hết chỗ', inChuBang(classifyPolicy(mapTaxLookup('61130030').policyByHs, null, [], [], { hs: '61130030', choNguoiDoc: true }).policyLines, true).some((l) => /như(?: \(trích, chưa hết\))?: Quần áo chống nhiệt/.test(l.text)) && !dong('61130030').some((t) => /flag/.test(t)) && traThueChoNguoiDoc('61130030').policyLines.every((l) => !('flag' in l)));
  { const cu = process.env.HS_CHINH_SACH_MO_TA_HEP; process.env.HS_CHINH_SACH_MO_TA_HEP = 'off'; const tat = dong('64041990'); if (cu === undefined) delete process.env.HS_CHINH_SACH_MO_TA_HEP; else process.env.HS_CHINH_SACH_MO_TA_HEP = cu;
    check('tắt HS_CHINH_SACH_MO_TA_HEP: dòng vẫn ra, không lỗi', tat.some((t) => t.startsWith('Có thể: phải kiểm tra chất lượng nhà nước — 16/2026/TT-BNV')), JSON.stringify(tat)); }
  check('CA NGƯỢC 76110000, 84029090 (danh mục cũ ghi là không phải kiểm tra), 89011010 (bảng mới không có tàu thuyền), 90049050 (không còn kính bảo hộ), 87089911 (bảng mới chỉ còn khung xe máy): không bật', ['76110000', '84029090', '89011010', '90049050', '87089911'].every((hs) => lan(hs, /^Đã đối chiếu: .* không ghi mã này$/) >= 1 && traThueChoNguoiDoc(hs).reviewByName === false), JSON.stringify(dong('76110000')));
  check('87021010 (bỏ dòng cũ), 64041910 (hàng cùng loại ở mã khác): danh sách văn bản quản lý cũng không còn văn bản cũ', ['87021010', '64041910'].every((hs) => !traThueChoNguoiDoc(hs).vanBanQuanLy.some((v) => /^(?:12\/2022|62\/2024|23\/2019|01\/2021)\//.test(v))), JSON.stringify(['87021010', '64041910'].map((hs) => traThueChoNguoiDoc(hs).vanBanQuanLy)));
  // Vắng mã: quan hệ thay mới là suy đoán.
  const den = traThueChoNguoiDoc('94059210');
  check('94059210: sổ chưa ghi 1182/QĐ-BCT phụ lục 1 đã bị thay → không câu nào nói "đã được thay", kể cả phần soát căn cứ', !/đã được thay|thay thế/.test(dong('94059210').join() + den.policyBasisReview.noteVi + den.warnings.summary) && den.policyBasisStatus === 'NEEDS_REVIEW' && mapTaxLookup('94059210').policyBasisStatus === 'OUTDATED_BASIS', JSON.stringify([dong('94059210'), den.policyBasisReview]));
  const chuaRo = ['73110092', '84021110'].map(traThueChoNguoiDoc);
  check('73110092, 84021110: 1182/QĐ-BCT hết hiệu lực một phần thì dòng của chính nó không nói thay được: còn câu chưa rõ danh mục còn áp dụng không, trạng thái NEEDS_REVIEW', chuaRo.every((r) => r.policyLines.some((l) => l.soHieu === '1182/QĐ-BCT') && r.policyLines.some((l) => /^Chưa kiểm: .*1182\/QĐ-BCT-PL1-2021\); chưa rõ danh mục này còn áp dụng không/.test(l.text)) && r.policyBasisStatus === 'NEEDS_REVIEW'), JSON.stringify(chuaRo.map((r) => [r.policyBasisStatus, r.policyLines.map((l) => l.text)])));
  check('CA NGƯỢC 84181039: 1725/QĐ-BCT còn hiệu lực trọn vẹn thì dòng của chính nó nói thay, mỗi văn bản một lần', lan('84181039', /1725\/QĐ-BCT/) === 1 && !lan('84181039', /Chưa kiểm|Căn cứ cũ/) && goc('84181039').some((t) => /^Căn cứ cũ, .*1725\/QĐ-BCT/.test(t)), JSON.stringify(dong('84181039')));
  { const luc = Date.now; Date.now = () => Date.parse('2027-01-01T05:00:00Z'); const bqp = ['36010000', '93011000'].map((hs) => [lan(hs, /173\/2018\/TT-BQP/), lan(hs, /^Cấm nhập khẩu — 173\/2018\/TT-BQP, văn bản ghi hết hiệu lực từ 01\/01\/2027/), goc(hs).filter((t) => /173\/2018/.test(t)).length]); Date.now = luc;
    check('CA NGƯỢC 36010000, 93011000 ngày 01/01/2027: 173/2018/TT-BQP không phải căn cứ đã bị thay, dòng của sổ đã ghi ngày hết hiệu lực thì vẫn nói thay, một lần', bqp.every((x) => x.join() === '1,1,2'), JSON.stringify(bqp)); }
  check('84158111: 292/2026/NĐ-CP nhiều loại nghĩa vụ, chưa biết có nói tới tạm nhập tái xuất có điều kiện hay không → giữ nguyên dòng', lan('84158111', /^Hàng ĐQSD kinh doanh TNTX có ĐK \(69\/2018\/NĐ-CP\) — .*cần đối chiếu văn bản thay thế/) === 1, JSON.stringify(dong('84158111')));
  // "Danh mục liên quan": chỉ nói nghĩa vụ khi mọi mục của văn bản cùng ghi một câu.
  const HQ = 'hàng nhập khẩu phải làm thủ tục hải quan tại cửa khẩu nhập'; const khac = (...dk) => chu('', dk.map((d, i) => ({ ...bang('9999/2099/TT-ABC', 'KHAC', 'HS8', d), phuLuc: `PL${i}` })))[0].split(' — ')[0];
  check('"Danh mục liên quan" nói nghĩa vụ bảng ghi; các mục ghi khác nhau hoặc có mục không ghi thì thôi', khac(`tiền chất thuốc nổ; ${HQ}`, HQ) === 'Hàng nhập khẩu phải làm thủ tục hải quan tại cửa khẩu nhập' && khac('Chỉ áp khi XUẤT KHẨU: gỗ (Điều 2)') === 'Chỉ áp khi XUẤT KHẨU' && khac(HQ, '') === 'Danh mục liên quan' && khac(HQ, 'Chỉ áp khi XUẤT KHẨU') === 'Danh mục liên quan', JSON.stringify([khac(HQ), khac(HQ, '')]));
  check('các bước trong máy vẫn "Danh mục liên quan"; dòng khoáng sản xuất khẩu (26140010) giữ mức INFO', goc('87021010').includes('Danh mục liên quan — 31/2026/QĐ-TTg') && traThueChoNguoiDoc('26140010').policyLines.some((l) => l.level === 'INFO' && /^Chỉ áp khi XUẤT KHẨU khoáng sản đã qua chế biến .* — 45\/2023\/TT-BCT/.test(l.text)), JSON.stringify(dong('26140010')));
  check('mọi câu mới gọn trong 200 ký tự và không mất dòng nào mà không có dòng nói thay', DOC.every((hs) => traThueChoNguoiDoc(hs).policyLines.filter((l) => /^CS_(?:DA_DOI_CHIEU|CAN_CU_DA_THAY)$/.test(l.rule) || l.loaiTacDong === 'PHONG_VE_THUONG_MAI').every((l) => l.text.length <= 200 && l.reasonVi.length > 0) && dong(hs).length > 0));
  const lau = ['hàng ', 'hàng nhập khẩu ', '; hàng', 'giày: ', '(', ' - giày'].map((x) => { const luc = Date.now(); chu(TP, [{ ...bang('9999/2099/TT-ABC', 'KHAC', 'HS8', x.repeat(40000)), moTa: x.repeat(40000) }]); return Date.now() - luc; });
  check('ReDoS: điều kiện, tên hàng dài 40.000 từ lặp, mỗi ca dưới 2 giây', lau.every((ms) => ms < 2000), JSON.stringify(lau));
}
{ // 7g. Cột cs dẫn phụ lục đã bị bỏ trọn của văn bản còn hiệu lực một phần (phuLucDaBo).
  const B = '08/2023/TT-BCT'; const boi = (duoi, asOf = '2027-01-01', dau = '') => phuLucDaBo(`${dau}Hàng A (${B}${duoi})`, { asOf })?.boi?.join() || null; const BCT41 = '41/2026/TT-BCT'; const BCT48 = '48/2026/TT-BCT';
  const viet = [' - PL2', '-PL2', ' PL02', ' - PL2-2023', ' - Phụ lục II', ' Phụ lục 02', ' Phụ lục số 2', ' - PL2.I'].filter((d) => boi(d) !== BCT41);
  check('đọc số phụ lục: PL2, PL02, Phụ lục II, Phụ lục 02, PL2.I là một', !viet.length && phuLucDaBo(`x (${B} - PL2)`)?.phan === 'Phụ lục II', JSON.stringify(viet));
  const im = [[' - PL3'], [' - PL5'], [''], [' - PLIIa'], [' - PL1/PL2'], [' - M2'], [' - PL2', '2026-09-04'], [' - PL2', '2030-01-01'], [' - PL2) và hàng B (12/2018/TT-BCT']].filter((x) => boi(...x));
  check('CA NGƯỢC phụ lục chưa bị bỏ (PL3, PL5), không ghi phụ lục, đuôi chữ, hai phụ lục, trước ngày bãi bỏ, văn bản mới đã hết hiệu lực, dẫn hai văn bản: để yên', !im.length, JSON.stringify(im));
  check('mốc chuyển tiếp: PL1.I, PL1.II còn áp dụng trọn ngày 31/12/2026, hết từ 01/01/2027', [' - PL1.I', ' - PL1.II'].every((d) => boi(d, '2026-12-31') === null && boi(d) === BCT48));
  const canh = allDocuments().find((d) => d.soHieu === B).quanHeNguoc.bi_bai_bo_boi; const c41 = canh.find((e) => e.tu === BCT41); const goc41 = c41.pham_vi; const thu = (v) => { c41.pham_vi = v; const r = boi(' - PL2'); c41.pham_vi = goc41; return r; };
  const la = [...['Phụ lục 02', 'Điều 5; toàn bộ Phụ lục II', 'Phụ lục II (Danh mục hàng tạm ngừng)', 'Phụ lục II (còn chuyển tiếp đến hết ngày 31/12/2026)'].filter((v) => thu(v) !== BCT41),
    ...['các quy định tại Phụ lục I và Phụ lục II', 'một số nội dung, Phụ lục II', 'Mẫu số 02, Phụ lục II', 'Mục 3, Phụ lục II', 'mục III Phụ lục II', 'Phụ lục IIa', 'Phụ lục II phần B', 'Phụ lục II (trừ STT 5)', 'Phụ lục 1-3', 'Phụ lục II.1 và Phụ lục II.4', 'Phụ lục II-A', 'Phụ lục II (chuyển tiếp đến khi có quy định mới)', 'Phụ lục II (chuyển tiếp đến 01-01-2027)'].filter((v) => thu(v))];
  canh.push({ ...c41, tu: BCT48 }); const hai = boi(' - PL2'); canh.pop(); const tu = c41.tu_ngay; c41.tu_ngay = '2027-02-01'; const cho = boi(' - PL2'); c41.tu_ngay = tu;
  check('đọc phạm vi sổ ghi: chỉ nhận khi bỏ trọn phụ lục; chỉ một phần, chuyển tiếp chưa hết hay không ghi ngày, hai văn bản cùng nhận đã bỏ, chưa tới ngày bỏ thì để yên', !la.length && hai === null && cho === null && boi(' - PL2') === BCT41, JSON.stringify([la, hai, cho]));
  const oNgay = (ngay, f) => { const luc = Date.now; Date.now = () => Date.parse(`${ngay}T05:00:00Z`); try { return f(); } finally { Date.now = luc; } }; const dong = (hs, ngay, re, tra = traThueChoNguoiDoc) => oNgay(ngay, () => tra(hs).policyLines.filter((l) => re.test(l.text)).map((l) => l.text));
  const CU = /08\/2023/; const [T31, T01] = ['2026-12-31', '2027-01-01'];
  check('39241010: ngày 31/12/2026 còn dòng cấm hàng cũ theo Phụ lục I, hết dòng Phụ lục II; từ 01/01/2027 hết cả hai, còn dòng của 48/2026 và 41/2026; trong máy giữ đủ', dong('39241010', T31, CU).join() === 'Hàng tiêu dùng QSD cấm NK (08/2023/TT-BCT - PL1.I)' && !dong('39241010', T01, CU).length
    && dong('39241010', T01, /^Có thể: (?:cấm nhập khẩu hàng đã qua sử dụng — 48\/2026|tạm ngừng kinh doanh tạm nhập, tái xuất, chuyển khẩu — 41\/2026)/).length === 2 && dong('39241010', T01, CU, mapTaxLookup).length === 2, JSON.stringify(dong('39241010', T01, /./)));
  check('40161010 (bảng mới không ghi mã): nói đã đối chiếu, kèm phụ lục cũ, không im; hàng cũ còn dặn phụ tùng, bộ phận', dong('40161010', T01, CU).join('|') === 'Đã đối chiếu: 48/2026/TT-BCT (thay Phụ lục I 08/2023/TT-BCT) không ghi mã này|Đã đối chiếu: 41/2026/TT-BCT (thay Phụ lục II 08/2023/TT-BCT) không ghi mã này'
    && oNgay(T01, () => traThueChoNguoiDoc('40161010').policyLines.filter((l) => /Phụ tùng, bộ phận đã qua sử dụng/.test(l.reasonVi)).length) === 1, JSON.stringify(dong('40161010', T01, CU)));
  const giay = traThueChoNguoiDoc('48131000');
  check('48131000: 43/2023/TT-BCT ghi giấy cuốn điếu ở mã khác → vẫn "Có thể: phải có giấy phép", chuyên viên xem; 48139091 có dòng giấy phép thì hết dòng Phụ lục IV', giay.reviewByName === true && giay.policyLines.some((l) => l.reviewByName && /^Có thể: phải có giấy phép nhập khẩu — 43\/2023\/TT-BCT; chỉ khi là hàng mà bảng ghi ở mã khác, như.*: Giấy cuốn điếu/.test(l.text)) && !dong('48139091', T31, CU).length, JSON.stringify(giay.policyLines.map((l) => l.text)));
  const hn = (loaiTacDong, dieuKien, cs = 'Hàng tiêu dùng QSD cấm NK') => oNgay(T01, () => cuaDoc(`${cs} (08/2023/TT-BCT - PL1.I)`, [{ hs: '99990000', soHieu: BCT48, active: true, match: { level: 'HS8', code: '99990000' }, loaiTacDong, moTa: 'Hàng A', soDong: 1, dieuKien }]).policyLines.map((l) => l.text));
  check('CA NGƯỢC dòng hạn ngạch của 48/2026/TT-BCT không nói thay lệnh cấm hàng cũ, cũng không được nói là bảng không ghi mã; dòng cấm hàng cũ thì nói thay', hn('GIAY_PHEP', 'hạn ngạch thuế quan').some((t) => /^Hàng tiêu dùng QSD cấm NK/.test(t)) && hn('CAM_NHAP_KHAU', 'Chỉ áp dụng đối với hàng tiêu dùng đã qua sử dụng').length === 1
    && hn('KIEM_DICH_THUC_VAT', '', 'Hàng phải kiểm tra chất lượng').some((t) => /^Hàng phải kiểm tra chất lượng/.test(t)), JSON.stringify([hn('GIAY_PHEP', 'hạn ngạch thuế quan'), hn('CAM_NHAP_KHAU', 'Chỉ áp dụng đối với hàng tiêu dùng đã qua sử dụng')]));
  check('CA NGƯỢC 84431100 (22/2018/TT-BTTTT, sổ chưa có bảng của văn bản mới), 10063040 (PL3 chưa bị bỏ), 90181100 (thiết bị y tế cũ) không đổi', dong('84431100', T01, /22\/2018/).length === 1 && dong('10063040', T01, /08\/2023/).length > 0 && dong('90181100', T01, /Đã đối chiếu/).length === 0 && dong('90181100', T01, /cấm nhập khẩu hàng đã qua sử dụng — 08\/2023/).length === 1, JSON.stringify([dong('84431100', T01, /22\/2018/), dong('10063040', T01, CU), dong('90181100', T01, /./)]));
  const lau = [' - ', '-PL2 ', 'PL', ' –'].map((x) => { const luc = Date.now(); boi(x.repeat(40000)); return Date.now() - luc; }); check('ReDoS: cột cs dài 40.000 từ lặp sau số hiệu, mỗi ca dưới 2 giây', lau.every((ms) => ms < 2000), JSON.stringify(lau));
}

// 8. /api/tax (tax-mapper + tax-lookup): thiếu name vẫn khớp bằng tên dòng biểu thuế; có name thì dùng.
const t1 = mapTaxLookup('90049010');
// 90049010 giờ có bảng 19/2024/TT-BYT (BLOCKING) — cờ theo tên vẫn phải có như lưới phụ, không đòi mức NOTICE.
check('/api/tax 90049010 không name: reviewByName=true, policyByName từ tên dòng biểu thuế (mức theo bảng mã nếu có)', t1.reviewByName === true && t1.policyByName?.[0]?.matchedIn === 'tariffNameVi' && ['NOTICE', 'BLOCKING'].includes(t1.policyLevel));
const t2 = buildTaxLookup('90049010', { name: 'kính lão chống ánh sáng xanh' });
check('buildTaxLookup(name) → căn cứ theo tên hàng', t2.policyByName?.[0]?.canCu === '"kính lão" khớp tên hàng');
// Cờ AI bóc không căn cứ vẫn bị gỡ dù có cờ theo tên (cờ theo tên chỉ là NV kiểm).
check('ministries 90049010 cộng thêm Bộ Y tế (cơ quan ban hành văn bản khớp), giữ cơ quan theo chương', t1.ministries.some((m) => m.code === 'BYT' && m.fromPolicyDoc) && t1.ministries.some((m) => m.code === 'BKHCN'));
check('ministries 22030091 có BCT (28/2026/TT-BCT), không trùng', mapTaxLookup('22030091').ministries.filter((m) => m.code === 'BCT').length === 1);

// 9. Hồi quy #243: cờ chính sách theo bản chất mặt hàng (xe nâng người, thiết bị áp lực, CCHT, đồ tiếp xúc thực phẩm).
// 9a. Xe nâng người 22 m trên 84289090, 87059090 (bật 16/2026/TT-BNV + BNV qua luật tách riêng) và 84279000 (đã có HS8 16/2026/TT-BNV, không nhân đôi).
const xeNang8428 = buildTaxLookup('84289090', { name: 'Xe nâng người 22 m' });
check(
  '#243 84289090 "Xe nâng người 22 m" bật 16/2026/TT-BNV (BNV) qua bnv-16-2026-xe-nang-nguoi và cộng BNV vào ministries',
  xeNang8428.reviewByName === true
    && xeNang8428.hasActionablePolicy === true
    && xeNang8428.policyByName?.some((m) => m.soHieu === '16/2026/TT-BNV' && m.coQuan === 'BNV' && m.ruleId === 'bnv-16-2026-xe-nang-nguoi')
    && xeNang8428.ministries.some((m) => m.code === 'BNV' && m.fromPolicyDoc),
  JSON.stringify({ reviewByName: xeNang8428.reviewByName, policyByName: xeNang8428.policyByName, ministries: xeNang8428.ministries.map((m) => m.code) }),
);
const xeNang8705 = mapTaxLookup('87059090', { productNameVi: 'Xe nâng người 22 m' });
check(
  '#243 87059090 "Xe nâng người 22 m" bật 16/2026/TT-BNV (BNV) qua bnv-16-2026-xe-nang-nguoi và cộng BNV vào ministries',
  xeNang8705.reviewByName === true
    && xeNang8705.hasActionablePolicy === true
    && xeNang8705.policyByName?.some((m) => m.soHieu === '16/2026/TT-BNV' && m.coQuan === 'BNV' && m.ruleId === 'bnv-16-2026-xe-nang-nguoi')
    && xeNang8705.ministries.some((m) => m.code === 'BNV' && m.fromPolicyDoc),
  JSON.stringify({ reviewByName: xeNang8705.reviewByName, policyByName: xeNang8705.policyByName, ministries: xeNang8705.ministries.map((m) => m.code) }),
);
const xeNangKep8428 = buildTaxLookup('84289090', { name: 'Xe nâng người gắn bình tích áp' });
check(
  '#243 84289090 khớp cả 2 luật 16/2026/TT-BNV (xe nâng người + bình tích áp) vẫn tự khử trùng còn đúng 1 dòng soHieu',
  (xeNangKep8428.policyByName || []).filter((m) => m.soHieu === '16/2026/TT-BNV').length === 1,
  JSON.stringify(xeNangKep8428.policyByName),
);
const xeNang8427 = buildTaxLookup('84279000', { name: 'Xe nâng người 22 m' });
const dongBnv8427 = (xeNang8427.policyLines || []).filter((l) => l.rule !== 'CS_VB_HET_HIEU_LUC' && (l.soHieu === '16/2026/TT-BNV' || String(l.text || '').includes('16/2026/TT-BNV')));
check(
  '#243 84279000 "Xe nâng người 22 m" đã có dòng HS8 16/2026/TT-BNV → không nhân đôi trong policyLines',
  xeNang8427.hsListings?.some((l) => l.active !== false && l.match?.level === 'HS8' && l.soHieu === '16/2026/TT-BNV')
    && !(xeNang8427.policyByName || []).some((m) => m.soHieu === '16/2026/TT-BNV')
    && dongBnv8427.length === 1
    && dongBnv8427[0].source === 'oz-wiki-plhq',
  JSON.stringify({ policyByName: xeNang8427.policyByName, dongBnv8427 }),
);
// Phủ định Chương 87: không báo giả 16/2026/TT-BNV trên dây đai an toàn ô tô (87082100/87082920), xe cần trục khoan (87052000), xe kéo (8701).
const daiAnToan870821MacDinh = buildTaxLookup('87082100');
const daiAnToan870821Ten = buildTaxLookup('87082100', { name: 'dây đai an toàn ghế ô tô' });
const daiAnToan870821LoaiTruMa = buildTaxLookup('87082100', { name: 'dây đai an toàn xe nâng người' });
const daiAnToan870829MacDinh = buildTaxLookup('87082920');
const daiAnToan870829Ten = buildTaxLookup('87082920', { name: 'dây đai an toàn ghế ô tô' });
check(
  '#243 phủ định Ch.87: 87082100 và 87082920 (mặc định biểu thuế + "dây đai an toàn ghế ô tô" + loaiTruMaHs 8708) không gắn 16/2026/TT-BNV',
  ![daiAnToan870821MacDinh, daiAnToan870821Ten, daiAnToan870821LoaiTruMa, daiAnToan870829MacDinh, daiAnToan870829Ten]
    .some((r) => (r.policyByName || []).some((m) => m.soHieu === '16/2026/TT-BNV')),
  JSON.stringify({
    m870821: daiAnToan870821MacDinh.policyByName,
    t870821: daiAnToan870821Ten.policyByName,
    l870821: daiAnToan870821LoaiTruMa.policyByName,
    m870829: daiAnToan870829MacDinh.policyByName,
    t870829: daiAnToan870829Ten.policyByName,
  }),
);
const xeKhoan870520 = buildTaxLookup('87052000');
const xeKeo8701 = buildTaxLookup('87019110', { name: 'xe kéo sân bay' });
check(
  '#243 phủ định Ch.87: 87052000 (xe cần trục khoan) và 87019110 (xe kéo) không báo giả 16/2026/TT-BNV',
  !(xeKhoan870520.policyByName || []).some((m) => m.soHieu === '16/2026/TT-BNV')
    && !(xeKeo8701.policyByName || []).some((m) => m.soHieu === '16/2026/TT-BNV'),
  JSON.stringify({ xeKhoan870520: xeKhoan870520.policyByName, xeKeo8701: xeKeo8701.policyByName }),
);

// 9b. Thiết bị phóng điện cầm tay (công cụ hỗ trợ) trên 93040090 bật 42/2024/QH15 (BCA, GIAY_PHEP) + ministries có BCA.
const ccht9304 = buildTaxLookup('93040090', { name: 'Thiết bị phóng điện cầm tay (công cụ hỗ trợ)' });
check(
  '#243 93040090 "Thiết bị phóng điện cầm tay (công cụ hỗ trợ)" bật 42/2024/QH15 (BCA, GIAY_PHEP) và có BCA trong ministries',
  ccht9304.reviewByName === true
    && ccht9304.policyByName?.some((m) => m.soHieu === '42/2024/QH15' && m.coQuan === 'BCA' && m.loaiTacDong === 'GIAY_PHEP' && m.ruleId === 'qh15-42-2024-vu-khi-cong-cu-ho-tro' && !String(m.ghiChu || '').includes('125/2026/TT-BCA'))
    && ccht9304.ministries.filter((m) => m.code === 'BCA').length === 1,
  JSON.stringify({ policyByName: ccht9304.policyByName, ministries: ccht9304.ministries.map((m) => m.code) }),
);
const ccht8501 = mapTaxLookup('85011021', { productNameVi: 'Thiết bị phóng điện cầm tay (công cụ hỗ trợ)' });
check(
  '#243 85011021 chương 85 chưa có BCA tự cộng thêm BCA (fromPolicyDoc) từ 42/2024/QH15',
  ccht8501.policyByName?.some((m) => m.soHieu === '42/2024/QH15' && m.coQuan === 'BCA' && m.loaiTacDong === 'GIAY_PHEP')
    && ccht8501.ministries.some((m) => m.code === 'BCA' && m.fromPolicyDoc),
  JSON.stringify({ policyByName: ccht8501.policyByName, ministries: ccht8501.ministries.map((m) => m.code) }),
);

// 9c. Bình tích áp khí nén 500L trên mã thật 73110099 và 84798970 (đều có trong data/tax.json) bật 16/2026/TT-BNV qua buildTaxLookup.
const binh7311 = buildTaxLookup('73110099', { name: 'Bình tích áp khí nén 500L' });
const binh8479 = buildTaxLookup('84798970', { name: 'Bình tích áp khí nén 500L' });
check(
  '#243 73110099 và 84798970 "Bình tích áp khí nén 500L" bật 16/2026/TT-BNV (BNV) end-to-end qua buildTaxLookup',
  binh7311.found === true
    && binh7311.reviewByName === true
    && binh7311.policyByName?.some((m) => m.soHieu === '16/2026/TT-BNV' && m.coQuan === 'BNV' && m.cumTu === 'bình tích áp')
    && binh8479.found === true
    && binh8479.reviewByName === true
    && binh8479.policyByName?.some((m) => m.soHieu === '16/2026/TT-BNV' && m.coQuan === 'BNV' && m.cumTu === 'bình tích áp')
    && binh8479.ministries.some((m) => m.code === 'BNV' && m.fromPolicyDoc),
  JSON.stringify({ binh7311: binh7311.policyByName, binh8479: { found: binh8479.found, policyByName: binh8479.policyByName, ministries: binh8479.ministries?.map((m) => m.code) } }),
);

// 9d. Hộp nhựa PP chứa đựng, tiếp xúc trực tiếp thực phẩm trên 39269099 bật 15/2024/TT-BYT; mã đã có HS8 15/2024/TT-BYT (39231090) không sinh dòng đôi.
const hopNhua3926 = buildTaxLookup('39269099', { name: 'Hộp nhựa PP chứa đựng, tiếp xúc trực tiếp thực phẩm' });
check(
  '#243 39269099 "Hộp nhựa PP chứa đựng, tiếp xúc trực tiếp thực phẩm" bật 15/2024/TT-BYT (BYT, KIEM_TRA_ATTP)',
  hopNhua3926.reviewByName === true
    && hopNhua3926.policyByName?.some((m) => m.soHieu === '15/2024/TT-BYT' && m.coQuan === 'BYT' && m.loaiTacDong === 'KIEM_TRA_ATTP' && m.ruleId === 'byt-15-2024-tiep-xuc-thuc-pham')
    && hopNhua3926.ministries.some((m) => m.code === 'BYT' && m.fromPolicyDoc),
  JSON.stringify({ policyByName: hopNhua3926.policyByName, ministries: hopNhua3926.ministries.map((m) => m.code) }),
);
const hopNhua3923 = buildTaxLookup('39231090', { name: 'Hộp nhựa PP chứa đựng, tiếp xúc trực tiếp thực phẩm' });
const dongNameAttp3923 = (hopNhua3923.policyLines || []).filter((l) => l.source === 'name' && String(l.text || '').includes('15/2024/TT-BYT'));
check(
  '#243 39231090 đã có dòng HS8 15/2024/TT-BYT → không sinh dòng đôi từ policyByName',
  hopNhua3923.hsListings?.some((l) => l.active !== false && l.match?.level === 'HS8' && l.soHieu === '15/2024/TT-BYT')
    && !(hopNhua3923.policyByName || []).some((m) => m.soHieu === '15/2024/TT-BYT')
    && dongNameAttp3923.length === 0,
  JSON.stringify({ policyByName: hopNhua3923.policyByName, dongNameAttp3923 }),
);

// 9e. Ca ngược không bắt nhầm + kiểm chứng cụm loại trừ loaiTruCumTu (gồm biến thể dấu cũ "thức ăn thuỷ sản").
check(
  '#243 ca ngược: "súng phun sơn khí nén" (85/93) không bật cờ theo tên',
  matchPolicyByName({ hs: '85081100', productNameVi: 'súng phun sơn khí nén' }).length === 0
    && matchPolicyByName({ hs: '93040090', productNameVi: 'súng phun sơn khí nén' }).length === 0
    && !matchPolicyByName({ hs: '93040090', productNameVi: 'súng phun sơn kèm công cụ hỗ trợ' }).some((m) => m.soHieu === '42/2024/QH15'),
);
check(
  '#243 ca ngược: "súng bắn keo silicon" (85) không bật cờ theo tên',
  matchPolicyByName({ hs: '85167990', productNameVi: 'súng bắn keo silicon' }).length === 0,
);
check(
  '#243 ca ngược: "nồi cơm điện gia dụng" (85) không bật cờ theo tên và cụm loại trừ chặn nồi áp suất điện gia dụng',
  matchPolicyByName({ hs: '85166010', productNameVi: 'nồi cơm điện gia dụng' }).length === 0
    && !matchPolicyByName({ hs: '85166090', productNameVi: 'nồi áp suất điện gia dụng chịu thiết bị áp lực' }).some((m) => m.soHieu === '16/2026/TT-BNV'),
);
check(
  '#243 ca ngược: "thùng nhựa đựng hóa chất công nghiệp" (39) và biến thể "thức ăn thủy sản" / "thức ăn thuỷ sản" không bật 15/2024/TT-BYT',
  matchPolicyByName({ hs: '39269099', productNameVi: 'thùng nhựa đựng hóa chất công nghiệp' }).length === 0
    && !matchPolicyByName({ hs: '39269099', productNameVi: 'bao bì tiếp xúc thực phẩm hoặc đựng hóa chất công nghiệp' }).some((m) => m.soHieu === '15/2024/TT-BYT')
    && !matchPolicyByName({ hs: '39269099', productNameVi: 'bao bì tiếp xúc thực phẩm cho thức ăn thủy sản' }).some((m) => m.soHieu === '15/2024/TT-BYT')
    && !matchPolicyByName({ hs: '39269099', productNameVi: 'bao bì tiếp xúc thực phẩm cho thức ăn thuỷ sản' }).some((m) => m.soHieu === '15/2024/TT-BYT'),
);

// 9f. Mọi soHieu trong data/policy-name-rules.json đều tồn tại và đang hiệu lực trong data/plhq-registry.json.
const tatCaLuatTen = loadRules();
const luatKhongHopLe = tatCaLuatTen
  .map((r) => ({ id: r.id, soHieu: r.soHieu, doc: lookupRegistry(r.soHieu) }))
  .filter(({ doc }) => !doc || !['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(doc.tinhTrang));
check(
  '#243 toàn bộ soHieu trong data/policy-name-rules.json tồn tại và còn hiệu lực trong plhq-registry.json',
  tatCaLuatTen.length >= 10 && luatKhongHopLe.length === 0,
  JSON.stringify(luatKhongHopLe),
);

// 10. 11 mã ma tuý (#3412) & 13021190 đọc từ bảng oz-wiki-plhq 28/2026/NĐ-CP sau khi gỡ 9 luật cauVi tạm; 5 nhóm tiền chất/thuốc giữ khớp theo tên.
const dongMaTuy = (t) => t.policyLines.filter((l) => /28\/2026\/NĐ-CP/.test(l.text || '') && (l.source === 'oz-wiki-plhq' || l.source === 'name'));
const dongMaTuyTheoTen = (t) => t.policyLines.filter((l) => l.source === 'name' && /28\/2026\/NĐ-CP/.test(l.text || ''));
for (const [hs, cumMoTa] of [
  ['12114000', /thuốc phiện/i],
  ['13021110', /thuốc phiện/i],
  ['13021190', /thuốc phiện/i],
  ['29391110', /thuốc phiện/i],
  ['29329500', /tetrahydrocanabinol/i],
  ['29333700', /N-Phenethyl-4-piperidinone|NPP/i],
  ['29221400', /Dextropropoxyphene/i],
  ['29224400', /Tilidine/i],
  ['29394500', /Methamphetamine|Metamfetamine/i],
  ['29395100', /Fenethylline|Fenetylline/i],
  ['29333400', /fentanyl/i],
  ['29349200', /thiofentanyl/i],
]) {
  const t = mapTaxLookup(hs);
  const l = dongMaTuy(t);
  const loaiKhac = hs === '13021190';
  const mucDung = loaiKhac
    ? t.policyLevel === 'NOTICE' && t.reviewByName === true && /^Có thể: phải có giấy phép nhập khẩu .* — 28\/2026\/NĐ-CP$/.test(l[0]?.text || '')
    : t.policyLevel === 'BLOCKING' && t.reviewByName === false && t.warnings.requiresLicense === true && t.warnings.requiresInspection === false
      && l[0]?.text === 'Phải có giấy phép nhập khẩu — 28/2026/NĐ-CP'
      && buildTaxLookup(hs, {}).policyProcedures.some((p) => p.code === 'giay-phep-nhap-khau' && /Giấy phép nhập khẩu/.test(p.label));
  check(
    `${hs}: ${loaiKhac ? 'chuyên viên phải xem' : 'chặn, bật cờ giấy phép'}, dùng bảng oz-wiki-plhq 28/2026/NĐ-CP (không còn luật tạm theo tên)`,
    mucDung && l.length === 1 && l[0].source === 'oz-wiki-plhq' && l[0].rule === 'LISTING_GIAY_PHEP'
      && cumMoTa.test(l[0].dieuKienMoTa || '') && dongMaTuyTheoTen(t).length === 0,
    JSON.stringify([t.policyLevel, t.reviewByName, l]),
  );
}
const trung = Object.values(require('../data/tax.json')).filter((r) => matchPolicyByName({ hs: r.hs, tariffNameVi: r.vn }).some((m) => m.level === 'BLOCKING' && hsListings(r.hs).some((x) => x.soHieu === m.soHieu && x.match?.level === 'HS8'))).map((r) => r.hs);
check('luật tạm theo tên dòng biểu chưa trùng bảng mã của sổ đăng ký (đỏ: sổ đã có dòng thật, xoá luật tương ứng ở policy-name-rules.json)', trung.length === 0, trung.join(', '));
for (const hs of ['29394100', '29391190', '29391900']) check(`CA NGƯỢC ${hs} (ephedrine, codein, morphin): đã chặn theo bảng mã thì giữ nguyên, không thêm dòng theo tên`, mapTaxLookup(hs).policyLevel === 'BLOCKING' && dongMaTuyTheoTen(mapTaxLookup(hs)).length === 0);
for (const [hs, coQuan] of [['30034100', 'Bộ Y tế'], ['30034200', 'Bộ Y tế'], ['30034300', 'Bộ Công an'], ['30044300', 'Bộ Công an'], ['29163920', 'Bộ Công Thương']]) {
  const t = mapTaxLookup(hs);
  check(`${hs}: thuốc có tiền chất, este của tiền chất: chuyên viên phải xem, không chặn cả dòng`, t.policyLevel === 'NOTICE' && t.reviewByName === true && dongMaTuyTheoTen(t).length === 1 && dongMaTuyTheoTen(t)[0].text.startsWith(`Có thể thuộc quản lý ${coQuan} theo 28/2026/NĐ-CP`), JSON.stringify(dongMaTuyTheoTen(t)));
}
for (const hs of ['30044100', '30044200']) check(`CA NGƯỢC ${hs} (thuốc có ephedrine, pseudoephedrine, đã chặn theo văn bản khác): không thêm dòng "có thể"`, mapTaxLookup(hs).policyLevel === 'BLOCKING' && dongMaTuyTheoTen(mapTaxLookup(hs)).length === 0, JSON.stringify(dongMaTuyTheoTen(mapTaxLookup(hs))));
{
  const chan = ['12114000', '13021110', '29221400', '29224400', '29329500', '29333400', '29333700', '29349200', '29391110', '29394500', '29395100'].map((hs) => [hs, traThueChoNguoiDoc(hs), buildTaxLookup(hs)]);
  const nhe = chan.filter(([, doc]) => !['HIGH', 'CRITICAL'].includes(doc.warnings.severity)).map(([hs]) => hs);
  check('chặn bảng giấy phép/cấm nhập: mức nặng cho người đọc ít nhất là HIGH; lời nhắc AI giữ mức cũ', nhe.length === 0 && buildTaxLookup('29394500').warnings.severity === 'MEDIUM', nhe.join());
  check('dòng chính sách không lộ trường nội bộ flag', chan.every(([, ...hai]) => hai.every((t) => t.policyLines.length > 0 && t.policyLines.every((l) => !('flag' in l)))));
}
{
  const l2907 = dongMaTuy(buildTaxLookup('29072990', { name: 'Cannabidiol (CBD) 99 phần trăm, không chứa tetrahydrocannabinol' }));
  const l2939 = dongMaTuy(buildTaxLookup('29394500', { name: 'Hỗn hợp chuẩn metamfetamine và tetrahydrocannabinol' }));
  check('29072990 "không chứa tetrahydrocannabinol": không bật dòng ma tuý 28/2026', l2907.length === 0, l2907);
  check('29394500 "Hỗn hợp chuẩn metamfetamine và tetrahydrocannabinol": vẫn chặn một dòng theo bảng 28/2026, không thêm dòng theo tên', l2939.length === 1 && l2939[0].level === 'BLOCKING' && dongMaTuyTheoTen(buildTaxLookup('29394500', { name: 'Hỗn hợp chuẩn metamfetamine và tetrahydrocannabinol' })).length === 0, l2939);
}
for (const hs of ['13021950', '29333100', '29332100', '12079100']) check(`CA NGƯỢC ${hs} (hàng thường cạnh đó, hạt thuốc phiện): không dính dòng ma tuý`, dongMaTuy(mapTaxLookup(hs)).length === 0);

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
