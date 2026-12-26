#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * #3229 — Tên dòng Biểu là một chất ở Phụ lục II, III của 24/2026/NĐ-CP thì nghĩa vụ của chất ấy áp cho mã.
 * Danh sách vàng: tests/fixtures/hoa-chat-ten-dong.json, đối chiếu tay với Công báo số 77 ngày 26/12/2026. Tất định, 0 lượt AI.
 * Phần 9: bảng khí lạnh, chất làm suy giảm tầng ô-dôn đối chiếu từng mã với bản trích 06/2022/NĐ-CP, 01/2022/TT-BTNMT ở tests/fixtures/legal.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
console.warn = () => {};
const { chatTheoTenDong, matchHoaChatTheoTenDong, doiChieuHoChat } = require('../lib/hoa-chat-ten-dong');
const { traCuuCas, danhGiaChinhSachHoaChat, danhMucNd24, bangChatKiemSoat } = require('../lib/hoa-chat-nd24');
const { thongTinCayBieu } = require('../lib/policy-levels');
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup');
const { taxData } = require('../lib/data');

let dat = 0; let hong = 0;
const kiem = (ten, dung, them) => { if (dung) { dat += 1; console.log(`PASS ${ten}`); } else { hong += 1; console.log(`FAIL ${ten}`, them === undefined ? '' : String(typeof them === 'string' ? them : JSON.stringify(them)).slice(0, 700)); } };
const MOI_MA = Object.keys(taxData).filter((k) => /^\d{8}$/.test(k)).sort();
const cay = (hs) => thongTinCayBieu(hs).treeVi.split(' | ');
const vang = JSON.parse(fs.readFileSync(new URL('../tests/fixtures/hoa-chat-ten-dong.json', import.meta.url), 'utf8')).ma;
const doc = (hs, them = {}) => traThueChoNguoiDoc(hs, { origin: 'CN', ...them });
const hoaChat = (t) => t.policyLines.filter((l) => /\(Phụ lục III?, [^)]*STT \d[^)]*24\/2026\/NĐ-CP\)/.test(l.text));

// ── 1. Toàn biểu khớp đúng danh sách vàng ────────────────────────────────────────────────────────────────────
{
  const loai = (k) => (k.du ? 'DU' : k.chat.some((r) => r.phuLuc === 'III') ? 'MOT_PHAN' : 'PHU_LUC_II');
  const ma = (r) => `${r.phuLuc}${r.nhom ? `.${r.nhom}` : ""} ${r.stt}${r.cas ? ` ${r.cas}` : ""}`;
  const that = Object.fromEntries(MOI_MA.map((hs) => [hs, chatTheoTenDong(hs, cay(hs))]).filter(([, k]) => k.chat.length).map(([hs, k]) => [hs, `${loai(k)}: ${k.chat.map(ma).join(', ')}`]));
  const lech = [...new Set([...Object.keys(that), ...Object.keys(vang)])].filter((hs) => that[hs] !== vang[hs]).map((hs) => [hs, vang[hs] || 'không', that[hs] || 'không']);
  kiem(`${Object.keys(vang).length} mã có tên chất, đúng chất, đúng diện như danh sách vàng`, Object.keys(vang).length > 250 && lech.length === 0, lech);
}

// ── 2. Mức và câu in ở cửa ra cho người đọc và ở các bước trong máy ──────────────────────────────────────────
{
  const du = Object.keys(vang).filter((hs) => vang[hs].startsWith('DU')); const conLai = Object.keys(vang).filter((hs) => !vang[hs].startsWith('DU'));
  const loi = du.filter((hs) => { const t = doc(hs); return t.policyLevel !== 'BLOCKING' || !t.warnings.requiresLicense || !t.hasActionablePolicy; });
  kiem(`${du.length} dòng mọi chất đều thuộc Phụ lục III: chặn, có cờ giấy phép`, du.length > 100 && loi.length === 0, loi);
  const thieuCo = du.filter((hs) => !doc(hs).hasPolicyWarning); kiem('mã phải xin phép thì bật cả hasPolicyWarning (ERP mở khung cảnh báo thủ tục theo trường này)', thieuCo.length === 0, thieuCo);
  const xanh = conLai.filter((hs) => { const t = doc(hs); return t.policyLevel !== 'BLOCKING' && !(t.policyLevel === 'NOTICE' && t.reviewByName && !t.warnings?.requiresLicense); });
  kiem(`${conLai.length} dòng còn lại: đã chặn vì văn bản khác, hoặc chuyên viên kiểm mà không bật cờ giấy phép`, xanh.length === 0, xanh);
  const trongMay = Object.keys(vang).filter((hs) => buildTaxLookup(hs, { origin: 'CN' }).policyLines.some((l) => l.source === 'name' && /24\/2026\/NĐ-CP/.test(l.text)));
  kiem('các bước trong máy, lời nhắc AI giữ chữ cũ: không dòng hoá chất nào theo tên', trongMay.length === 0, trongMay);

  const m = hoaChat(doc('29051100'))[0]; const chu = (x) => m.text.includes(x);
  kiem('29051100 metanol: câu in nêu chất, chỗ dẫn, tự dùng cũng phải có, nơi cấp, hạn, ngoại lệ, điều luật', ['Metanol (CAS 67-56-1)', 'Phụ lục III, nhóm 1, STT 108, 24/2026/NĐ-CP', 'tự dùng', 'Cục Hóa chất', 'điều kiện để thông quan', '06 tháng', 'dưới 1 phần trăm', 'nằm trong thành phẩm', 'Điều 14 khoản 2', 'Điều 21 khoản 2, 6 26/2026/NĐ-CP', 'Điều 12 khoản 3, 4 69/2025/QH15'].every(chu) && !/hàng mẫu|mục C/.test(m.text), m.text);
  const e = hoaChat(doc('29101000'))[0].text; kiem('29101000 etylen oxit, nhóm 2: UBND cấp tỉnh, miễn dưới 5 phần trăm', /UBND cấp tỉnh/.test(e) && /dưới 5 phần trăm/.test(e), e);
  const s = doc('29051100').warnings.summary; kiem('29051100: tóm tắt nói phải xin phép trước, không nói ngược là chưa kết luận được từ mã', s.startsWith('Phải có Giấy phép nhập khẩu') && !/không kết luận chỉ từ mã/.test(s), s);
  const p = doc('29351000').warnings; kiem('29351000: chặn vì tên chất thì cờ kiểm tra do AI bóc không có căn cứ vẫn bị gỡ', p.requiresLicense && !p.requiresInspection && p.flagsWithoutBasis.includes('requiresInspection'), p);
  const khaiBao = du.filter((hs) => { const t = doc(hs); return t.policyLines.some((l) => l.rule === 'CHEMICAL_DECLARATION') || /Khai báo HC NK/.test(t.warnings.summary); }); kiem('phải có giấy phép nhập khẩu thì không in thêm "phải khai báo hoá chất" (Điều 6 khoản 7 điểm a)', khaiBao.length === 0, khaiBao);
  const co = (hs, ...cau) => { const t = hoaChat(doc(hs)).map((l) => l.text).join(' '); kiem(`${hs}: ${cau.join('; ')}`, cau.every((x) => t.includes(x)), t); };
  co('38249200', 'Phải có Giấy phép', 'nhóm 1, STT 26'); co('38249100', 'Phải có Giấy phép', 'nhóm 1, STT 26'); co('38273200', 'Clo diflo metan (R-22) (CAS 75-45-6)', 'từ 1 phần trăm'); co('28415000', 'peroxocromat thì xét riêng'); co('29039100', 'Clobenzen (CAS 108-90-7)', 'STT 199'); co('38272000', 'Halon-1211', 'khi trên 5 phần trăm');
  co('29061200', 'Metyl xyclo hexanol', 'chất khác trong dòng thì xét riêng', 'không cần giấy chứng nhận, chỉ phải công bố mục đích'); co('29214300', 'STT 143, 144, 145, 66, 67'); co('32062010', 'STT 38, 41'); co('28372000', 'Các hợp chất xyanua', 'STT 40');
  kiem('27071000 benzen: tóm tắt nêu giấy phép hoá chất, không bỏ nghĩa vụ có sẵn ở cột chính sách', /^Phải có Giấy phép nhập khẩu.*2711\/QĐ-BKHCN 2022/.test(doc('27071000').warnings.summary));
  const c = hoaChat(doc('38248100'))[0].text; kiem('38248100 chế phẩm chứa etylen oxit: hỏi hàm lượng', /^Hàng có từ 5 phần trăm khối lượng trở lên/.test(c), c);
  const dai = Object.keys(vang).filter((hs) => /III\./.test(vang[hs]) && hoaChat(doc(hs)).some((l) => /Phụ lục III,/.test(l.text) && !/phải có Giấy phép nhập khẩu/i.test(l.text.slice(0, 120)))); kiem('mọi dòng Phụ lục III: nghĩa vụ đứng trước tên chất, 120 chữ đầu đã đủ nghĩa', dai.length === 0, dai);
  co('29333930', 'STT 124'); co('29163920', 'Phenylacetic acid (CAS 103-82-2), gồm cả muối, este, đồng phân');
  const k = hoaChat(doc('78011000'))[0]; kiem('78011000 chì tinh luyện: chuyên viên kiểm, nói Biểu xếp là kim loại', k.level === 'NOTICE' && /kim loại chưa gia công/.test(k.text), k);
}

// ── 3. Sổ đã nói giấy phép thì không nói lại; khách ghi số CAS thì phần đối chiếu CAS nói thay ───────────────
{
  kiem('axeton, kali permanganat (28/2026), phospho pentaclorua (33/2024): đã có cờ giấy phép nên không in lặp', ['29141100', '28416100', '28121400'].every((hs) => { const t = doc(hs); return t.warnings.requiresLicense && hoaChat(t).length === 0; }));
  kiem('28111200 hydro xyanua: sổ mới nói "có thể", nên thêm dòng và cờ', hoaChat(doc('28111200')).length === 1 && doc('28111200').warnings.requiresLicense);
  const t = doc('29051100', { cas: '67-56-1' }); kiem('29051100 kèm CAS: chỉ dòng đối chiếu CAS, không hai dòng giấy phép', t.policyLevel === 'BLOCKING' && hoaChat(t).filter((l) => !/^CAS_/.test(l.rule)).length === 0 && t.policyLines.filter((l) => l.level === 'BLOCKING').length === 1, t.policyLines);
  const khai = (hs, cas) => doc(hs, { cas }).policyLines.filter((l) => /^CHEMICAL_DECLARATION|^CAS_ND26_KHAI_BAO/.test(l.rule)).length;
  kiem('kèm CAS: phải khai báo thì một dòng, phải xin phép thì không dòng nào', khai('28011000', '7782-50-5') === 1 && khai('29039900', '100-44-7') === 0, [khai('28011000', '7782-50-5'), khai('29039900', '100-44-7')]);
}

// ── 4. Khớp chặt: tên dựng sẵn ──────────────────────────────────────────────────────────────────────────────
{
  const ten = (hs, ...c) => { const k = chatTheoTenDong(hs, c); return `${k.du ? 'DU' : k.kin ? 'KIN' : 'HO'} ${[...new Set(k.chat.map((r) => r.tenVi))].join(', ')}`.trim(); };
  for (const [hs, cayTen, mong] of [
    ['28270000', ['Clorua'], 'HO Nhôm clorua, Đồng (I) clorua, Đồng (II) clorua, Sắt (III) clorua, Kẽm clorua, Cadimi clorua, Coban diclorua'], ['28010000', ['Clo'], 'KIN Clo'], ['28080000', ['Axit nitric; axit sulphonitric'], 'HO Axit nitric'],
    ['29050000', ['Metanol'], 'DU Metanol'], ['29050000', ['Metanol và etanol'], 'HO Metanol'], ['29050000', ['Loại khác', 'Metanol và etanol'], 'HO'], ['29050000', ['Loại khác', 'Metanol'], 'DU Metanol'], ['29050000', ['Dạng lỏng', 'Metanol'], 'DU Metanol'],
    ['29210000', ['Các dẫn xuất của metanol'], 'HO'], ['29070000', ['Phenol và muối của nó'], 'HO Phenol'], ['29160000', ['Axit phenylaxetic và muối của nó'], 'DU Phenylacetic acid'], ['29030000', ['Loại khác, perhalogen hóa chỉ với flo và clo'], 'HO'],
    ['28240000', ['Chì monoxit'], 'DU Chì và các hợp chất của chì'], ['28240000', ['Chỉ thị màu'], 'HO'], ['29310000', ['N-(phosphonomethyl) glycine'], 'HO'], ['29090000', ['Dietyl ete'], 'DU Ethyl ether'], ['29180000', ['Axit tartaric'], 'DU Tartaric acid và đồng phân'], ['28520000', ['Loại khác', 'Loại khác', 'Các hợp chất vô cơ hoặc hữu cơ của thủy ngân, đã hoặc chưa xác định'], 'DU Thủy ngân và các hợp chất của thủy ngân'],
    ['28370000', ['Của natri', 'Xyanua và xyanua oxit'], 'DU Các hợp chất xyanua'], ['28370000', ['Xyanua phức'], 'HO'], ['28100000', ['Oxit bo'], 'HO Diboron trioxist'], ['28140000', ['Dạng dung dịch nước', 'Amoniac, dạng khan hoặc dạng dung dịch nước'], 'HO'],
    ['39040000', ['Poly (vinyl clorua)'], 'HO'], ['85350000', ['Cầu chì'], 'HO'], ['98340000', ['Cầu chì'], 'HO'], ['38089000', ['Chứa DDT (clofenotane)'], 'HO'], ['78060000', ['Các sản phẩm khác bằng chì'], 'HO'],
    ['29220000', ['2-(N,N-Dimethylamino)ethanol'], 'HO'], ['29220000', ['2-(N,N-Diisopropylamino)ethanol'], 'DU Các hợp chất N,N-Dialkyl (Me, Et, n-Pr hoặc i-Pr) aminoethane-2-ol và các muối proton hóa tương ứng'],
  ]) kiem(`"${cayTen.join('" thuộc "')}": ${mong}`, ten(hs, ...cayTen) === mong, ten(hs, ...cayTen));
}

// ── 5. Dòng còn lẫn muối hay chất khác: khách ghi đúng chất thì chặn, ghi muối hay chất khác thì chuyên viên kiểm ─
for (const [hs, tenHang, muc] of [
  ['29071100', 'Phenol 99 phần trăm', 'BLOCKING'], ['29071100', 'Natri phenolat', 'NOTICE'], ['29071100', 'Muối của phenol', 'NOTICE'], ['29071100', 'Hoá chất công nghiệp', 'NOTICE'], ['28251000', 'Hydrazine monohydrate 80', 'BLOCKING'],
  ['28251000', 'Hydrazin sulphat', 'NOTICE'], ['28013000', 'Khí flo', 'BLOCKING'], ['28013000', 'Brom lỏng', 'NOTICE'], ['28415000', 'Kali dicromat công nghiệp', 'BLOCKING'], ['29173200', 'Dầu hoá dẻo Dioctyl phthalate (DOP)', 'BLOCKING'],
]) { const t = doc(hs, { name: tenHang }); kiem(`${hs} "${tenHang}": ${muc}`, t.policyLevel === muc && Boolean(t.warnings.requiresLicense) === (muc === 'BLOCKING'), t.policyLines); }

// ── 6. Phụ lục II: khai nhập để kinh doanh thì chặn khi dòng hoặc tên hàng đúng là chất ấy; không bật cờ giấy phép nhập khẩu ─
for (const [hs, them, muc] of [['28011000', { importPurpose: 'kinh doanh' }, 'BLOCKING'], ['28011000', { importPurpose: 'tự sử dụng' }, 'NOTICE'], ['28080000', { importPurpose: 'kinh doanh' }, 'NOTICE'], ['28080000', { importPurpose: 'kinh doanh', name: 'Axit nitric 68 phần trăm' }, 'BLOCKING']]) {
  const t = doc(hs, them); kiem(`${hs} ${JSON.stringify(them)}: ${muc}`, t.policyLevel === muc && !t.warnings.requiresLicense, t.policyLines);
}

// ── 7. Bảng khớp Công báo số 77: chất ngoại trừ không nằm ở Phụ lục III, dòng in không có số CAS có mặt ──────
{
  const pl = (cas) => traCuuCas(cas).matches.map((r) => r.phuLuc).filter((x) => x !== 'IV').join();
  kiem('N,N-dimetyl, N,N-dietyl aminoetanol chỉ ở Phụ lục II; Fonofos không ở phụ lục nào', pl('108-01-0') === 'II' && pl('100-37-8') === 'II' && pl('944-22-9') === '', [pl('108-01-0'), pl('100-37-8'), pl('944-22-9')]);
  const b = danhGiaChinhSachHoaChat({ hsCode: '29221990', cas: '108-01-0' }).trackB_danhMucNd24; kiem('khai CAS 108-01-0: thôi bị chặn, chỉ hỏi mục đích nhập', b.customsBlocking === false && b.phuLucApDung === 'II', b);
  const t = doc('29221200', { cas: '100-37-8' }); kiem('29221200 kèm CAS 100-37-8: chỉ phải khai báo, không phải xin phép', !t.warnings.requiresLicense && t.policyLines.filter((l) => l.level === 'BLOCKING').every((l) => /KHAI_BAO/.test(l.rule)), t.policyLines);
  const khongCas = danhMucNd24().filter((r) => r.phuLuc === 'III' && !r.cas).map((r) => `${r.nhom}.${r.stt}`).join(' ');
  kiem('Phụ lục III: 13 dòng in không có số CAS', khongCas === '1.26 1.27 1.28 1.32 1.33 1.34 1.37 1.38 1.39 1.40 1.41 2.45 2.81', khongCas);
}

// ── 8. Chì, asen, thuỷ ngân, crom VI, xyanua, alkyl phosphonat in theo họ, không có số CAS: đối chiếu bằng tên, chưa rõ thì chuyên viên kiểm ─
{
  const muc = (t) => (t.warnings?.requiresLicense ? 'phép' : t.reviewByName && t.policyLevel !== 'BLOCKING' ? 'chuyên viên' : 'khác');
  const chu = (t) => t.policyLines.map((l) => l.text).join(' '); const SAI = /không nằm trong cả 4 Phụ lục|không phát sinh yêu cầu giấy phép/; const khai = (t) => t.policyLines.some((l) => l.rule === 'CAS_ND26_KHAI_BAO_NSW');
  for (const [hs, ten, cas, ho, chiCas] of [
    ['28342990', 'Chì nitrat', '10099-74-8', 41, 'chuyên viên'], ['28273990', 'Chì clorua', '7758-95-4', 41, 'chuyên viên'], ['28112990', 'Asen trioxit', '1327-53-3', 37, 'phép'], ['28111990', 'Axit asenic', '7778-39-4', 37, 'chuyên viên'],
    ['29152990', 'Lead acetate trihydrate', '301-04-2', 41, 'chuyên viên'], ['28416900', 'Kẽm cromat', '13530-65-9', 38, 'chuyên viên'], ['28433000', 'Kali vàng xyanua', '13967-50-5', 40, 'chuyên viên'], ['29319090', 'Axit cacodylic', '75-60-5', 37, 'phép'],
  ]) {
    const [a, b, c] = [{ cas }, { name: `${ten}, số CAS ${cas}, hàng mới` }, { cas, name: ten }].map((x) => doc(hs, x)); const dung = (t) => muc(t) === 'phép' && !khai(t) && chu(t).includes(`Phụ lục III nhóm 1 STT ${ho}`);
    kiem(`${hs} ${ten} ${cas}: ghi tên thì phải xin phép; chỉ có số CAS thì ${chiCas}`, dung(b) && dung(c) && muc(a) === chiCas && (chiCas === 'phép' || (/Số CAS .* không in trong Phụ lục III.*phải đối chiếu tên/.test(chu(a)) && khai(a))) && ![a, b, c].some((t) => SAI.test(chu(t))), [a, b, c].map((t) => [muc(t), chu(t).slice(-300)]));
  }
  const cau = chu(doc('28342990', { cas: '10099-74-8' })); const thieu = danhMucNd24().filter((r) => r.tenHo && !cau.includes(r.tenHo)); kiem('câu nhắc nêu đủ các họ của bảng', thieu.length === 0 && danhMucNd24().filter((r) => r.tenHo).length === 12, thieu.map((r) => r.tenHo));
  const cn = doc('28371100', { cas: '143-33-9' }); kiem('28371100 kèm CAS natri xyanua: một dòng giấy phép, không bảo ngoài danh mục, không bảo phải khai báo', muc(cn) === 'phép' && !khai(cn) && !SAI.test(chu(cn)) && cn.policyLines.filter((l) => l.level === 'BLOCKING').length === 1, chu(cn));
  const la = doc('29051100', { cas: '999-99-4' }); kiem('29051100 kèm số CAS lạ: tên dòng là metanol nên vẫn phải xin phép, không bảo phải khai báo', muc(la) === 'phép' && !khai(la), chu(la));
  const nuoc2 = doc('29051100', { cas: '67-56-1;7732-18-5' }); kiem('29051100 metanol và nước, không ghi hàm lượng: vẫn phải xin phép', muc(nuoc2) === 'phép' && !khai(nuoc2), chu(nuoc2));
  // Ca ngược: cờ giấy phép do AI bóc không có căn cứ vẫn bị gỡ; tên rõ là chất khác thì không gọi chuyên viên vì các họ này.
  for (const [ten, hs, them] of [['iốt tự dùng', '28012000', { cas: '7553-56-2', importPurpose: 'tự sử dụng' }], ['nước', '28012000', { cas: '7732-18-5' }], ['magie clorua', '28273990', { cas: '7791-18-6', name: 'Magie clorua' }], ['trùng tên dòng Biểu', '29181400', { cas: '77-92-9', name: 'Axit citric khan' }]]) {
    const t = doc(hs, them); kiem(`${hs} ${ten}: gỡ cờ giấy phép không có căn cứ, không bắt đối chiếu họ chất`, !t.warnings?.requiresLicense && !t.policyLines.some((l) => l.rule === 'CAS_ND24_PL3_DOI_CHIEU_HO'), t.policyLines);
  }
  const bac = (t) => (t.warnings?.requiresLicense ? 4 : t.warnings?.requiresInspection || t.warnings?.requiresQuarantine ? 3 : t.reviewByName && t.policyLevel !== 'BLOCKING' ? 2 : t.hasActionablePolicy ? 1 : 0);
  const tut = MOI_MA.filter((hs) => /^2[89]/.test(hs)).filter((hs) => { const goc = bac(doc(hs)); return ['999-99-4', '7732-18-5', '7553-56-2'].some((cas) => bac(doc(hs, { cas })) < goc); }); kiem('mọi mã chương 28, 29: ghi thêm số CAS lạ, số CAS của nước hay của iốt không làm mã hiện thấp hơn khi không ghi', tut.length === 0, tut);
  for (const [ten, hs, them, mong] of [['tên nói không chì', '32074000', { cas: '65997-18-4:90', name: 'Frit thủy tinh không chì' }, 'chuyên viên'], ['tên có số La Mã trong ngoặc', '28342990', { name: 'Lead(II) nitrate, CAS 10099-74-8' }, 'phép'], ['họ chất ở đoạn sau', '28276000', { name: 'Kali iodua, chì iodua', cas: '10101-63-0' }, 'chuyên viên'], ['họ chất ở đoạn sau, không ghi số CAS', '28402000', { name: 'Borat khác, chì borat' }, 'chuyên viên'],
    ['muối phức xyanua', '28433000', { name: 'Kali dixyanoaurat', cas: '13967-50-5' }, 'chuyên viên'], ['natri arsanilat', '29319090', { name: 'Natri arsanilat', cas: '127-85-5' }, 'phép'], ['ATMP: nhóm metylen gắn với nitơ, không phải alkyl phosphonat', '38099190', { cas: '6419-19-8:50', name: 'Axit aminotris metylphosphonic' }, 'chuyên viên'], ['tên nói có chì', '32074000', { cas: '65997-18-4:90', name: 'Frit thủy tinh có chì' }, 'phép'], ['tên không nói ra chất', '28342990', { cas: '10099-74-8', name: 'Hoá chất công nghiệp dạng bột' }, 'chuyên viên'],
    ['iốt chưa rõ mục đích', '28012000', { cas: '7553-56-2' }, 'chuyên viên'], ['chế phẩm chì nitrat 10 phần trăm', '38249999', { cas: '10099-74-8:10', name: 'Hỗn hợp chì nitrat' }, 'phép'], ['chế phẩm hai số CAS lạ', '38249999', { cas: '10099-74-8:10;9003-01-4:90', name: 'Hỗn hợp chì nitrat' }, 'chuyên viên']]) {
    const t = doc(hs, them); kiem(`${hs} ${ten}: ${mong}`, muc(t) === mong && (mong === 'phép' || !t.warnings?.requiresLicense), [muc(t), t.policyLines]);
  }
  // Chỉ ghi tên, không ghi số CAS: ở chương 28, 29 tên là đủ; chế phẩm, bột màu thì còn hỏi hàm lượng.
  for (const [hs, name, mong, co] of [['28342990', 'Chì nitrat', 'phép', true], ['28269000', 'Lead fluoride', 'phép', true], ['32064990', 'Bột màu chì cromat', 'chuyên viên', true], ['28342990', 'Muối nitrat không chứa chì', 'chuyên viên', false], ['28273990', 'Magie clorua', 'chuyên viên', false]]) {
    const t = doc(hs, { name }); kiem(`${hs} chỉ ghi tên "${name}": ${mong}`, muc(t) === mong && (hoaChat(t).length > 0) === co, [muc(t), hoaChat(t)]);
  }
  // Chữ trùng âm và chỉ tiêu tạp chất không phải tên hàng.
  for (const [hs, name] of [['38011000', 'Than chì nhân tạo 99\u0025, CAS 7782-42-5'], ['29181400', 'Axit citric, asen dưới 1 ppm, chì dưới 0,5 ppm, CAS 77-92-9'], ['29181400', 'Citric acid, heavy metals (lead) max 0.5 ppm, CAS 77-92-9'], ['28182000', 'Nhôm oxit, hàm lượng chì dưới 10ppm, CAS 1344-28-1'], ['28182000', 'Nhôm oxit hàm lượng chì dưới 10ppm, CAS 1344-28-1'],
    ['28170010', 'Kẽm oxit chứa 0,1\u0025 chì, CAS 999-99-4'], ['29333990', 'Crom vi lượng, CAS 14639-25-9'], ['29349990', 'Asenapine maleate, CAS 85650-56-2'], ['38249999', 'Axit aminotris metylphosphonic, CAS 6419-19-8']]) {
    const t = doc(hs, { name }); kiem(`"${name}": không đòi giấy phép vì tên họ chất`, !t.policyLines.some((l) => l.rule === 'CAS_ND24_PL3_GIAY_PHEP_NK'), t.policyLines);
  }
  const the = [['28342990', { cas: '10099-74-8' }], ['28012000', { cas: '7553-56-2' }], ['28012000', { cas: '7732-18-5' }]].map(([hs, x]) => doc(hs, x)); kiem('còn điều chuyên viên phải xem: dòng khai báo vẫn ở mức chặn, thẻ thủ tục khai báo hoá chất vẫn có', the.every((t) => t.policyLevel === 'NOTICE' && t.policyLines.some((l) => l.rule === 'CAS_ND26_KHAI_BAO_NSW' && l.level === 'BLOCKING') && t.policyProcedures.some((x) => x.code === 'hoa-chat')), the.map((t) => [t.policyLevel, t.policyProcedures?.map((x) => x.code)]));
  // Tên ở ô thành phần đọc như tên hàng.
  for (const [hs, x, mong] of [['28182000', { name: 'Axit citric, asen dưới 1 ppm', cas: '77-92-9' }, 'chuyên viên'], ['38011000', { name: 'Than chì', cas: '7782-42-5', weightPercent: 99 }, 'chuyên viên'], ['28342990', { name: 'Chì nitrat 99 phần trăm', cas: '10099-74-8' }, 'phép'], ['28342990', { name: 'Phụ gia, chì nitrat', cas: '10099-74-8' }, 'chuyên viên'], ['28276000', { name: 'Kali iodua, chì iodua', cas: '10101-63-0' }, 'chuyên viên']]) {
    const t = doc(hs, { ingredients: [x] }); kiem(`${hs} ô thành phần "${x.name}": ${mong}`, muc(t) === mong, [muc(t), t.policyLines]);
  }
  const dai = doc('28342990', { ingredients: [{ name: `${'Axit citric '.repeat(14)}asen trioxit`, cas: '999-99-4' }] }); kiem('ô thành phần dài hơn 160 chữ: đối chiếu đọc hết tên, chỗ in ra vẫn cắt còn 160', muc(dai) === 'phép' && dai.nghiaVuHoaChat.casDaTra[0].name.length === 160, [muc(dai), dai.nghiaVuHoaChat.casDaTra]);
  const haiChat = doc('28342990', { name: 'Chì nitrat', ingredients: [{ name: 'Natri xitrat', cas: '68-04-2', weightPercent: 60 }, { cas: '10099-74-8', weightPercent: 40 }] }); kiem('thành phần đã rõ tên là chất khác thì không bị gọi là hợp chất của chì', /CAS 10099-74-8 \(Chì/.test(chu(haiChat)) && !/CAS 68-04-2 \(Chì/.test(chu(haiChat)), chu(haiChat));
  const doiChieu = (hs, x) => { const t = doc(hs, x); return t.policyLines.some((l) => l.rule === 'CAS_ND24_PL3_DOI_CHIEU_HO' || /Phụ lục III, nhóm/.test(l.text)); };
  kiem('thành phần chỉ ghi "Phụ gia", tên hàng rõ: vẫn phải đối chiếu', doiChieu('28273990', { name: 'Magie clorua', ingredients: [{ name: 'Phụ gia', cas: '999-99-4' }] }));
  kiem('"arsan" là gốc của họ asen: phải đối chiếu; chỉ tiêu tạp chất ở đoạn sau thì không', doiChieu('29319090', { name: 'Natri arsanilat', cas: '127-85-5' }) && !doiChieu('28273990', { name: 'Magie clorua, asen dưới 1 ppm', cas: '7791-18-6' }));
  // Chất nghị định in ở phần "Ngoại trừ": dòng "Hóa chất Bảng 2" ở cột chính sách không áp, dòng khai báo giữ. Ghi chất khác, hay không ghi số CAS thì như cũ.
  const xinTheoBang = (t) => t.policyLines.some((l) => l.level !== 'INFO' && /Hóa chất Bảng|33\/2024/.test(l.text)); const coKhai = (t) => ['CHEMICAL_DECLARATION', 'CAS_ND26_KHAI_BAO_NSW'].every((x) => t.policyLines.some((l) => l.rule === x));
  for (const [hs, x, bo] of [['29221990', { cas: '108-01-0' }, true], ['29221990', { cas: '100-37-8', importPurpose: 'tự sử dụng' }, true], ['29221920', { cas: '108-01-0', importPurpose: 'tự sử dụng' }, true], ['29221990', { name: '2-(N,N-Dimethylamino)ethanol, CAS 108-01-0' }, true], ['29221990', {}, false], ['29221990', { cas: '102-71-6' }, false], ['29221990', { cas: '108-01-0;102-71-6' }, false], ['29221990', { cas: '108-01-0;999-99-4' }, false]]) {
    const t = doc(hs, x); kiem(`${hs} ${JSON.stringify(x)}: ${bo ? 'dòng "Hóa chất Bảng 2" chỉ còn là thông tin, vẫn phải khai báo' : 'giữ dòng "Hóa chất Bảng 2"'}`, bo ? !xinTheoBang(t) && coKhai(t) && t.policyLines.some((l) => /Ngoại trừ.*nhóm 1, STT 33/.test(l.text)) : muc(t) === 'phép' && xinTheoBang(t), [muc(t), t.policyLines.map((l) => [l.level, l.text.slice(0, 80)])]);
  }
  // Dòng của văn bản khác không đổi: 29221990 còn dòng nguyên liệu làm thuốc nên vẫn phải xin phép; 29221920 không có dòng nào khác nên thôi bị chặn.
  const thuoc = doc('29221990', { cas: '108-01-0' }); kiem('29221990 kèm 108-01-0: dòng nguyên liệu làm thuốc giữ mức chặn, mã vẫn phải xin phép', muc(thuoc) === 'phép' && !/Hóa chất Bảng/.test(thuoc.warnings.summary) && /NL làm thuốc/.test(thuoc.warnings.summary) && thuoc.policyLines.some((l) => l.level === 'BLOCKING' && /09\/2024\/TT-BYT-DM7/.test(l.text)), thuoc.policyLines);
  const chiBang = doc('29221920', { cas: '108-01-0', importPurpose: 'tự sử dụng' }); kiem('29221920 kèm 108-01-0, tự dùng: hết căn cứ nên gỡ cờ giấy phép', !chiBang.warnings.requiresLicense && chiBang.hasActionablePolicy, chiBang.policyLines);
  const chuaRoMucDich = doc('29221920', { cas: '108-01-0' }); kiem('29221920 kèm 108-01-0, chưa rõ mục đích nhập: chuyên viên kiểm', muc(chuaRoMucDich) === 'chuyên viên', chuaRoMucDich.policyLines);
  // Miễn theo dòng có câu "Ngoại trừ", không theo số Bảng, và chỉ khi mọi thành phần đều là chất được ngoại trừ.
  const conXin = (hs, x) => { const t = doc(hs, x); return muc(t) === 'phép' && t.policyLines.some((l) => l.level === 'BLOCKING' && /Hóa chất Bảng/.test(l.text)); };
  const traiDong = [['28121900', '108-01-0'], ['29035900', '100-37-8'], ['29051900', '108-01-0'], ['29315400', '944-22-9'], ['29314990', '944-22-9'], ['29309090', '944-22-9']].filter(([hs, cas]) => { const bangXin = (t) => t.policyLines.filter((l) => l.level === 'BLOCKING' && /Hóa chất Bảng/.test(l.text)).length; const t = doc(hs, { cas }); return muc(t) !== 'phép' || bangXin(t) !== bangXin(doc(hs)); }); kiem('28121900 kèm 108-01-0 và các mã "Hóa chất Bảng …" của chất khác: giữ giấy phép', traiDong.length === 0, traiDong);
  const tenPl3 = [...new Set(danhMucNd24().filter((r) => r.phuLuc === 'III').flatMap((r) => [r.tenVi, r.tenEnIupac, r.tenIn, ...(r.tenKhac || [])]).filter(Boolean))];
  const lot = tenPl3.flatMap((name) => [{ ingredients: [{ cas: '108-01-0' }, { name }] }, { name, cas: '108-01-0' }]).filter((x) => !conXin('29221920', x)); kiem(`29221920 kèm 108-01-0 và ${tenPl3.length} tên chất Phụ lục III, ghi ở ô thành phần hay ở tên hàng trái số CAS: giữ giấy phép`, tenPl3.length > 400 && lot.length === 0, lot);
  for (const [ten, x, giu] of [['thành phần chỉ có tên', { ingredients: [{ cas: '108-01-0' }, { name: 'Phụ gia' }] }, true], ['hỗn hợp', { name: 'Hỗn hợp DMAE và N,N-diisopropylaminoetanol', cas: '108-01-0' }, true], ['hỗn hợp chưa kê đủ', { name: 'DMAE mixture', cas: '108-01-0' }, true],
    ['pha nước, kê đủ', { ingredients: [{ cas: '108-01-0', name: 'Dimethylaminoethanol 99 phần trăm' }, { name: 'Nước cất' }, { cas: '7732-18-5' }] }, false], ['hai chất cùng được ngoại trừ', { cas: '108-01-0;100-37-8', name: 'Dimetylaminoetanol, dietylaminoetanol' }, false]]) kiem(`29221920 ${ten}: ${giu ? 'giữ' : 'thôi đòi'} giấy phép vì "Hóa chất Bảng 2"`, conXin('29221920', x) === giu && (giu || muc(doc('29221920', x)) !== 'phép'), doc('29221920', x).policyLines);
  const thieuCanCu = danhMucNd24().filter((r) => r.mauTru && !r.canCuTru); kiem('chữ bỏ ra khỏi một họ chất đều ghi căn cứ ở bảng', thieuCanCu.length === 0 && danhMucNd24().filter((r) => r.mauTru).length === 4, thieuCanCu.map((r) => r.stt));
  const may = buildTaxLookup('28342990', { origin: 'CN', name: 'Chì nitrat, số CAS 10099-74-8' }).policyLines; kiem('các bước trong máy giữ chữ cũ cả khi tên có số CAS', may.some((l) => l.rule === 'CAS_ND24_KHONG_THUOC_DANH_MUC') && !may.some((l) => /theo họ chất|STT 41/.test(l.text)), may);
}

// ── 9. Khí lạnh, chất làm suy giảm tầng ô-dôn: văn bản in sẵn mã HS nên nối theo mã ─────────────────────────────
{
  const vanBan = (ten) => fs.readFileSync(new URL(`../tests/fixtures/legal/${ten}`, import.meta.url), 'utf8'); const bang = bangChatKiemSoat().dong;
  const tt = vanBan('tt01-2022-vbhn-trich.txt'); const cat = tt.search(/^\s*Phụ lục III\.3\s*$/m); const nd = vanBan('nd06-2022-vbhn-112-2026-trich.txt').normalize('NFC');
  // Bốn mã 84 chỉ in ở mục C của Danh mục số 01: thiết bị dùng đúng một chất.
  const in3 = { 'III.2': tt.slice(tt.search(/^\s*Phụ lục III\.2\s*$/m), cat), 'III.3': tt.slice(cat), DM01: nd.slice(nd.indexOf('DANH MỤC CẤM SẢN XUẤT')) };
  for (const [cho, chu] of Object.entries(in3)) {
    const trongVanBan = [...new Set(chu.match(/\b(?:2903|3827|84\d\d)\.\d{2}(?:\.\d{2})?\b/g))].sort(); const trongBang = [...new Set(bang.filter((r) => r.cho === cho && !r.khongIn).map((r) => r.ma))].sort();
    kiem(`${cho}: ${trongVanBan.length} mã văn bản in, bảng ghi đúng từng mã, không thừa không thiếu`, trongVanBan.length > 6 && trongVanBan.join() === trongBang.join(), [trongVanBan, trongBang]);
  }
  kiem('mã ghi "không in" thì đúng là không có trong ba danh mục', bang.filter((r) => r.khongIn).every((r) => r.xem && !Object.values(in3).some((x) => x.includes(r.ma))));
  kiem('mọi mã của bảng có trong Biểu', bang.every((r) => MOI_MA.some((hs) => hs.startsWith(r.ma.replace(/\./g, '')))));
  const dong = (t) => t.policyLines.filter((l) => l.source === 'name' && l.soHieu === '06/2022/NĐ-CP' || /06\/2022\/NĐ-CP/.test(l.text));
  const trongDien = new Set(bang.filter((r) => !r.gas).flatMap((r) => MOI_MA.filter((hs) => hs.startsWith(r.ma.replace(/\./g, ''))))); const theoMa = new Map([...trongDien].map((hs) => [hs, doc(hs)]));
  const ngoai = MOI_MA.filter((hs) => /^(?:2903|3808|3824|3825|3827|8414|8415|8418|8424)/.test(hs) && !trongDien.has(hs) && !bang.some((r) => r.gas && r.ma.replace(/\./g, '') === hs)).filter((hs) => dong(doc(hs)).length); kiem('tủ lạnh, máy lạnh ngoài mục C, HFO, mã khác của 29.03 và 38.27: không dòng nào', trongDien.size === 44 && ngoai.length === 0, [trongDien.size, ngoai]);
  const lechMuc = [...theoMa].filter(([hs, t]) => { const r = bang.filter((x) => hs.startsWith(x.ma.replace(/\./g, ''))); const chan = r.filter((x) => !x.xem); const phep = chan.some((x) => x.nghiaVu !== 'CAM');
    return dong(t).length !== r.length || (chan.length ? t.policyLevel !== 'BLOCKING' || !t.hasPolicyWarning || Boolean(t.warnings?.requiresLicense) !== phep : t.policyLevel !== 'NOTICE' || !t.reviewByName || t.warnings?.requiresLicense); });
  kiem(`${theoMa.size} mã: đúng số dòng, đúng mức; hạn ngạch và giấy phép bật cờ, lệnh cấm chặn mà không bật cờ giấy phép, dòng rộng hơn danh mục thì chuyên viên kiểm`, lechMuc.length === 0, lechMuc.map(([hs]) => hs));
  const chu = (hs) => dong(theoMa.get(hs)).map((l) => l.text).join(' | '); const co = (hs, ...cau) => kiem(`${hs}: ${cau.join('; ')}`, cau.every((x) => chu(hs).includes(x)), chu(hs));
  co('29034500', 'Phải được phân bổ hạn ngạch nhập khẩu trong năm;', 'HFC-134a', 'mã 2903.45.00, Phụ lục III.3 01/2022/TT-BTNMT', 'Bộ Nông nghiệp và Môi trường', 'Điều 26 khoản 5 06/2022/NĐ-CP'); co('29037200', 'HCFC-123', 'Phụ lục III.2'); co('38276110', 'R-404A'); co('38276900', 'hạn ngạch');
  co('29037300', 'Cấm nhập khẩu nếu hàng là HCFC-141b', 'hạn ngạch nhập khẩu trong năm nếu hàng là HCFC-141, không phải HCFC-141b'); co('29037100', 'Cấm nhập khẩu nếu hàng là HCFC-22 để sản xuất xốp XPS'); co('38273200', 'Cấm nhập khẩu nếu hàng là HCFC-141b trộn sẵn trong polyol'); co('29036100', 'Phải có giấy phép nhập khẩu do Bộ Nông nghiệp và Môi trường cấp', 'khử trùng và kiểm dịch', 'Điều 22 khoản 4, Điều 29 khoản 1 06/2022/NĐ-CP');
  co('29037700', 'Cấm nhập khẩu — CFC', 'Danh mục số 01 Phụ lục VI', 'phòng thí nghiệm', 'Điều 22 khoản 5'); co('29037600', 'Halon-1301', 'hàng không'); co('38271190', 'Cấm nhập khẩu — hỗn hợp có CFC', 'tạp chất vết'); co('29034900', 'nếu hàng là chất HFC nguyên chất khác', 'chuyên viên kiểm'); co('38276190', 'danh mục không in mã 3827.61.90', 'chuyên viên kiểm');
  const tomTat = [['29034500', /^Phải được phân bổ hạn ngạch/], ['29037700', /^Cấm nhập khẩu — CFC/], ['29037300', /^Cấm nhập khẩu nếu hàng là HCFC-141b/], ['38271400', /^Cấm nhập khẩu — hỗn hợp có metyl cloroform/]].filter(([hs, re]) => { const s = theoMa.get(hs).warnings?.summary || ''; return !re.test(s) || /có phải xin giấy phép/.test(s); }); kiem('câu tóm tắt nói lệnh cấm, hạn ngạch trước, không nói ngược là chưa biết có phải xin phép', tomTat.length === 0, tomTat.map(([hs]) => [hs, theoMa.get(hs).warnings?.summary]));
  // Sổ có dòng đúng mã của văn bản nào thì phần của văn bản ấy ở bảng này tự nhường, không in lặp.
  const nhuong = (hs, ...vb) => matchHoaChatTheoTenDong({ hs, cay: cay(hs), soCoBang: new Set(vb) }).filter((m) => m.ruleId === 'chat-kiem-soat').map((m) => m.loaiTacDong).join();
  kiem('sổ có bảng mã thì bảng tự nhường theo từng văn bản', nhuong('29037300') === 'CAM_NHAP_KHAU,GIAY_PHEP' && nhuong('29037300', '01/2022/TT-BTNMT') === 'CAM_NHAP_KHAU' && nhuong('29037300', '06/2022/NĐ-CP') === 'GIAY_PHEP' && nhuong('29034500', '01/2022/TT-BTNMT') === '' && nhuong('29034500', '24/2026/NĐ-CP') === 'GIAY_PHEP');
  // Hạn ngạch là nghĩa vụ khác với khai báo và giấy phép hoá chất của 26/2026/NĐ-CP: khách ghi số CAS thì vẫn còn, dòng khai báo vẫn còn.
  for (const [hs, cas] of [['29034500', '811-97-2'], ['29034200', '75-10-5'], ['29037100', '75-45-6'], ['29036100', '74-83-9']]) { const t = doc(hs, { cas }); kiem(`${hs} kèm số CAS ${cas}: vẫn đủ dòng, vẫn bật cờ`, dong(t).length === dong(theoMa.get(hs)).length && t.warnings.requiresLicense, t.policyLines); }
  kiem('29034500: vẫn phải khai báo hoá chất, chỉ một dòng', theoMa.get('29034500').policyLines.filter((l) => l.rule === 'CHEMICAL_DECLARATION').length === 1);
  const the = [...theoMa].filter(([, t]) => t.policyLevel === 'BLOCKING').filter(([hs, t]) => t.legalDocs.find((d) => d.code === '06/2022/NĐ-CP')?.titleVi !== 'Quy định giảm nhẹ phát thải khí nhà kính và bảo vệ tầng ô-dôn' || t.policyProcedures.some((p) => p.code === 'gp-nk') || !t.policyProcedures.some((p) => /^(?:giay-phep-nhap-khau|cam-nhap-khau)$/.test(p.code)) || (t.warnings?.licenseTypes || []).some((x) => !/^(?:Hạn ngạch nhập khẩu chất được kiểm soát|Giấy phép nhập khẩu(?: hoá chất cần kiểm soát đặc biệt)?) \((?:06\/2022|24\/2026)\/NĐ-CP\)$/.test(x)));
  kiem('gói văn bản ghi đúng tên nghị định; thủ tục không chỉ sang Cục Xuất nhập khẩu; loại giấy phép lấy từ dòng luật', the.length === 0, the.map(([hs, t]) => [hs, t.policyProcedures.map((p) => p.code), t.warnings?.licenseTypes]));
  kiem('lời giải thích ghi tên nghị định, rồi trích nguyên văn điều luật', /Văn bản in mã này trong danh mục.* — "Quy định giảm nhẹ phát thải khí nhà kính và bảo vệ tầng ô-dôn"\. Điều 26 khoản 5 06\/2022\/NĐ-CP: "Thông báo phân bổ, điều chỉnh, bổ sung hạn ngạch nhập khẩu là cơ sở để cơ quan hải quan/.test(dong(theoMa.get('29034500'))[0].reasonVi), dong(theoMa.get('29034500'))[0].reasonVi);
  // Thiết bị in ở mục C: chỉ cấm khi dùng đúng chất ấy. Khách không ghi thì chuyên viên kiểm, ghi rõ chất khác thì chỉ là thông tin; nhãn sẵn có của mã giữ nguyên.
  const thietBi = bang.filter((r) => r.gas).map((r) => r.ma.replace(/\./g, '')); kiem('mục C có đúng bốn mã thiết bị', thietBi.join() === '84151020,84151030,84152010,84241090', thietBi);
  const gasCua = (hs, x) => { const d = dong(doc(hs, x)); return d.length === 1 ? { BLOCKING: 'cấm', NOTICE: d[0].reviewByName ? 'chuyên viên' : '?', INFO: 'thông tin' }[d[0].level] : d.length; };
  for (const [hs, x, mong] of [['84151020', {}, 'chuyên viên'], ['84152010', {}, 'chuyên viên'], ['84241090', {}, 'chuyên viên'], ['84151020', { name: 'Máy điều hòa không khí treo tường 12000 BTU' }, 'chuyên viên'],
    ['84151020', { name: 'Máy điều hòa không khí treo tường, gas R-22' }, 'cấm'], ['84151030', { name: 'Điều hòa non-inverter 24000 BTU R22' }, 'cấm'], ['84152010', { name: 'Máy điều hòa ô tô', purpose: 'dùng môi chất HCFC-22' }, 'cấm'], ['84241090', { name: 'Bình chữa cháy khí HFC-23' }, 'cấm'], ['84241090', { name: 'Bình chữa cháy FE-13' }, 'cấm'],
    ['84151020', { name: 'Máy điều hòa không khí non-inverter R32' }, 'thông tin'], ['84151020', { name: 'Điều hòa có bộ phận thay đổi nhiệt độ, gas R-410A' }, 'thông tin'], ['84152010', { name: 'Máy điều hòa ô tô gas lạnh 134a' }, 'thông tin'], ['84241090', { name: 'Bình chữa cháy bột ABC 4 kg' }, 'thông tin'], ['84241090', { name: 'Bình chữa cháy khí CO2' }, 'thông tin'], ['84241090', { name: 'Hệ thống chữa cháy FM-200 (HFC-227ea)' }, 'thông tin'],
    ['84151020', { name: 'Máy điều hòa không dùng R22' }, 'chuyên viên'], ['84151020', { name: 'Máy điều hòa R32 thay thế máy R22' }, 'chuyên viên'], ['84151020', { name: 'Máy điều hòa dùng được R22 và R410A' }, 'chuyên viên'], ['84151020', { name: 'Máy điều hòa model AR22-B' }, 'chuyên viên'], ['84241090', { name: 'Bình chữa cháy khí sạch' }, 'chuyên viên'], ['84241090', { name: 'Bình chữa cháy HFC-23 đẩy bằng CO2' }, 'chuyên viên']]) kiem(`${hs} ${x.name || 'không ghi tên'}${x.purpose ? `, ${x.purpose}` : ''}: ${mong}`, gasCua(hs, x) === mong, gasCua(hs, x));
  const co4 = (t) => ['requiresLicense', 'requiresInspection', 'requiresQuarantine', 'dualUseControl'].map((k) => Boolean(t.warnings?.[k])).join();
  const nhe = thietBi.filter((hs) => [{}, { name: 'gas R-22, HFC-23' }, { name: 'gas R-32, khí CO2' }].some((x) => co4(doc(hs, x)) !== co4(buildTaxLookup(hs, { origin: 'CN', ...x })))); kiem('bốn mã thiết bị: cờ kiểm tra, hợp quy sẵn có giữ nguyên dù khách ghi gas gì', nhe.length === 0 && doc('84151020').policyLevel === 'BLOCKING' && doc('84241090').warnings.requiresInspection, nhe);
  kiem('câu dòng thiết bị nói rõ điều kiện và phần không bị cấm', /^Cấm nhập khẩu nếu hàng là máy điều hoà không khí dùng HCFC-22 \(gas R-22\).*hàng dùng chất khác thì không thuộc lệnh cấm này.*Điều 22 khoản 5 06\/2022\/NĐ-CP/.test(dong(doc('84151020'))[0].text) && /không áp cho hàng ghi rõ dùng chất khác/.test(dong(doc('84151020', { name: 'gas R32' }))[0].text));
  const may = [...trongDien, ...thietBi].filter((hs) => dong(buildTaxLookup(hs, { origin: 'CN' })).length); kiem('các bước trong máy, lời nhắc AI giữ chữ cũ: không dòng nào', may.length === 0, may);
}

// ── 10. Gói văn bản ghi tên của chính văn bản, không ghi câu trích hay tên chất ─────────────────────────────────
{
  const { lookup } = require('../lib/plhq-registry'); const { matchPolicyByName } = require('../lib/policy-name-match');
  const coDongTen = MOI_MA.filter((hs) => vang[hs] || matchPolicyByName({ hs, tariffNameVi: taxData[hs].vn }).length || /^(?:2903|3827|8415|842410)/.test(hs)); const tenSai = []; let soVanBan = 0;
  for (const hs of coDongTen) for (const x of [{}, { gon: true }]) { const t = doc(hs, x); for (const m of t.policyByName || []) { const so = m.soHieu || m.docCode; const d = (t.legalDocs || []).find((y) => y.code === so); const ten = lookup(so)?.ten; if (!d || !ten || (x.gon && !d.titleVi)) continue; soVanBan += 1; if (x.gon ? !ten.startsWith(String(d.titleVi).replace(/…$/, '').trimEnd()) : d.titleVi !== ten) tenSai.push([hs, so, d.titleVi]); } }
  kiem(`${coDongTen.length} mã có dòng khớp theo tên, bản đủ và bản gọn: tên văn bản đúng như sổ`, coDongTen.length > 300 && soVanBan > 400 && tenSai.length === 0, [coDongTen.length, soVanBan, tenSai.length, tenSai.slice(0, 5)]);
  kiem('29051100: gói văn bản ghi tên nghị định, câu luật vẫn nằm ở lời giải thích', doc('29051100').legalDocs.find((d) => d.code === '24/2026/NĐ-CP').titleVi === 'Quy định các danh mục hoá chất thuộc phạm vi điều chỉnh của Luật Hoá chất' && /phải có Giấy phép/.test(hoaChat(doc('29051100'))[0].reasonVi));
}

// ── 11. Cột chính sách trống: loại giấy phép và lý do thủ tục lấy từ dòng luật, không lấy chữ AI ghi cho mã ───────
{
  const { getEnrichedForHs } = require('../lib/enriched-data');
  const trong = MOI_MA.filter((hs) => !String(taxData[hs].cs || '').trim() && getEnrichedForHs(hs)?.warnings); const chuAi = (hs) => { const w = getEnrichedForHs(hs).warnings; return new Set([...(w.licenseTypes || []), ...(w.inspectionTypes || [])]); };
  const ro = trong.filter((hs) => { const ai = chuAi(hs); return [{}, { gon: true }].some((x) => { const t = doc(hs, x); return [...(t.warnings?.licenseTypes || []), ...(t.policyProcedures || []).map((p) => p.matchedRaw)].some((c) => ai.has(c)); }); });
  kiem(`${trong.length} mã cột chính sách trống mà có chữ AI: bản đủ, bản gọn không in loại giấy phép hay lý do thủ tục do AI ghi`, trong.length > 300 && ro.length === 0, [trong.length, ro.length, ro.slice(0, 5)]);
  const khongSoHieu = trong.filter((hs) => (doc(hs).warnings?.licenseTypes || []).some((x) => !/ \(\S+\/\S+\)$/.test(x))); kiem('loại giấy phép nào cũng kèm số hiệu văn bản', khongSoHieu.length === 0, khongSoHieu.map((hs) => [hs, doc(hs).warnings.licenseTypes]));
  const loai = (hs, x) => (doc(hs, x).warnings?.licenseTypes || []).join('; ');
  for (const [hs, x, mong] of [['29101000', {}, 'Giấy phép nhập khẩu hoá chất cần kiểm soát đặc biệt (24/2026/NĐ-CP)'], ['29101000', { cas: '75-21-8' }, 'Giấy phép nhập khẩu hoá chất cần kiểm soát đặc biệt (24/2026/NĐ-CP)'], ['29034500', {}, 'Hạn ngạch nhập khẩu chất được kiểm soát (06/2022/NĐ-CP)'], ['29036100', {}, 'Giấy phép nhập khẩu (06/2022/NĐ-CP)'],
    ['29037100', {}, 'Hạn ngạch nhập khẩu chất được kiểm soát (06/2022/NĐ-CP); Giấy phép nhập khẩu hoá chất cần kiểm soát đặc biệt (24/2026/NĐ-CP)'], ['28070010', {}, 'Giấy phép nhập khẩu (28/2026/NĐ-CP)'], ['29037700', {}, '']]) kiem(`${hs}${x.cas ? ` kèm CAS ${x.cas}` : ''}: loại giấy phép ${mong || 'không có'}`, loai(hs, x) === mong, loai(hs, x));
  kiem('29034500: lý do thủ tục hoá chất là câu khai báo của luật', /^Phải khai báo hoá chất nhập khẩu/.test(doc('29034500').policyProcedures.find((p) => p.code === 'hoa-chat').matchedRaw));
  const coCot = MOI_MA.filter((hs) => String(taxData[hs].cs || '').trim() && getEnrichedForHs(hs)?.warnings?.licenseTypes?.length).map((hs) => [hs, doc(hs).warnings?.licenseTypes || []]).filter(([, ds]) => ds.length); const doiCot = coCot.filter(([hs, ds]) => ds.some((x) => !chuAi(hs).has(x)));
  kiem(`${coCot.length} mã có chữ ở cột chính sách: loại giấy phép rút từ cột ấy giữ nguyên`, coCot.length > 500 && doiCot.length === 0, doiCot);
}

// ── 12. Chữ khách dài không làm máy đứng ──────────────────────────────────────────────────────────────────────
for (const [ten, tu] of [['từ lặp', 'phenol '], ['gas', 'r 22 thay '], ['một từ dài', 'a'], ['chữ có gốc muối', 'clorua '], ['ngoặc', 'phenol ( ']]) {
  const dai = tu.repeat(40000); const luc = performance.now(); matchHoaChatTheoTenDong({ hs: '29071100', cay: cay('29071100'), tenHang: dai }); matchHoaChatTheoTenDong({ hs: '84151020', cay: cay('84151020'), tenHang: dai }); doiChieuHoChat({ hs: '28342990', cay: cay('28342990'), tenHang: dai }).tim([{ cas: '999-99-4', matches: [] }]); const ms = performance.now() - luc;
  kiem(`tên hàng 40.000 lần "${tu.trim()}" (${ten}): ${Math.round(ms)} ms`, ms < 2000);
}

console.log(`test-hoa-chat-ten-dong: ${dat} passed, ${hong} failed`);
process.exit(hong ? 1 : 0);
