// Bảng phương án khai (lib/declaration-options.js) — CEO 10/10/2026, ca tấm bảo vệ gầm Leapmotor: động cơ chỉ so
// 8708.29 vs 8708.99, bỏ lỡ đường 7326 (tấm thép định hình). Kiểm: đường vật liệu luôn được LIỆT KÊ kèm rủi ro theo
// Chú giải 2 Phần XV/XVI/XVII, thuế ACFTA tôn trọng loại trừ CN, ≤ 4 phương án, đúng 1 khuyến nghị, hai động cơ không vỡ.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
console.error = () => {}; console.warn = () => {};

const { buildDeclarationOptions, detectMainMaterial, isPartLike, laNhanhMayXeHoanChinh, laTenBoPhanChinh } = require('../lib/declaration-options.js');
const { taxData } = require('../lib/data.js');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };
const kinds = (o) => o.map((x) => `${x.kind}:${x.hs}`).join(' ');
const lastOf = (p) => Object.keys(taxData).filter((k) => k.startsWith(p)).sort().pop();

// Ca Leapmotor: tấm bảo vệ gầm/pin thép mangan dập định hình theo xe → máy chọn 8708.29.99, AI loại 8708.99.99 và 7326.
const TOP = { hs: '87082999', confidence: 82, reason: 'Tấm bảo vệ gầm/pin dập định hình theo xe Leapmotor C11 — bộ phận thân xe nhận dạng được (Chú giải 3 Phần XVII)', gir: 'GIR 1', conditions: [{ fact: 'Dập định hình theo xe, đúng lỗ vít nguyên bản', status: 'MET', evidence: '原车孔位' }, { fact: 'Độ dày tấm', status: 'UNKNOWN', evidence: '' }] };
const RESULTS = [TOP, { hs: '87089999', confidence: null, reason: 'phụ kiện khác của xe', source: 'engine-loop:alt' }];
const DOSSIER = { product: { nameVi: 'tấm bảo vệ gầm và pin xe Leapmotor C11', nameEn: 'battery underbody skid plate', purpose: 'bảo vệ gầm/pin xe điện', material: 'thép mangan dập định hình', form: 'bộ phận' }, decision: 'CHOT', alternatives: [{ hs: '87089999', whyNot: 'không phải phụ kiện khác' }, { hs: '73269099', whyNot: 'Chú giải 2(b) Phần XVII: tấm dập theo xe không phải bộ phận công dụng chung' }], supplier: null, mic: null };

// 1. Thép + bộ phận xe → có 7326.90.99 THEO_VAT_LIEU, rủi ro CAO, căn cứ nhắc Chú giải 2 Phần XVII; mã chọn đứng đầu, khuyến nghị duy nhất
let o = buildDeclarationOptions({ top: TOP, results: RESULTS, dossier: DOSSIER, gathered: { ozPrecedents: [] }, review: { needed: false, reasons: [] }, partTexts: ['零跑C11电池底盘护板'] });
const mat = o.find((x) => x.kind === 'THEO_VAT_LIEU');
check('Leapmotor: có phương án 7326.90.99 theo vật liệu', mat?.hs === '73269099', kinds(o));
check('đường vật liệu: rủi ro CAO + nhắc Chú giải 2 Phần XVII + Phần XV (công dụng chung)', mat?.ruiRo === 'CAO' && /Chú giải 2\(b\)\+3 Phần XVII/.test(mat.ruiRoVi) && /công dụng chung/.test(mat.ruiRoVi) && /Phần XV/.test(mat.dieuKienVi), JSON.stringify(mat));
check('mã chọn đứng đầu, CHON, khuyenNghi duy nhất, rủi ro THAP (CHOT, không cờ)', o[0].kind === 'CHON' && o[0].hs === '87082999' && o[0].khuyenNghi === true && o.filter((x) => x.khuyenNghi).length === 1 && o[0].ruiRo === 'THAP', JSON.stringify(o[0]));
check('mã chọn: điều kiện ghi Đã kiểm + Cần xác nhận, căn cứ không mang quy tắc AI khai (top.gir)', /Đã kiểm: Dập định hình/.test(o[0].dieuKienVi) && /Cần xác nhận: Độ dày/.test(o[0].dieuKienVi) && /^Tấm bảo vệ gầm/.test(o[0].canCuVi));
{
  // #3229: lý do là lời văn của AI. Nhắc quy tắc mà bảng đã duyệt không nêu thì canCuVi phải báo chưa kiểm chứng.
  const canCu = (reason, girRulesApplied) => buildDeclarationOptions({ top: { ...TOP, reason }, girRulesApplied })[0].canCuVi;
  const bang = (ruleKey, rule) => [{ ruleKey, rule, basis: 'RULE_TABLE' }];
  for (const [ten, reason, gir, muon] of [
    ['AI nhắc 3(b), không có căn cứ', 'Kìm theo GIR 3(b) vì lưỡi cắt', [], 'Quy tắc nhắc trong câu do mô hình tự khai — chưa kiểm chứng: Kìm theo GIR 3(b) vì lưỡi cắt'],
    ['viết "Quy tắc 2(a)"', 'Bộ linh kiện theo Quy tắc 2(a)', [], 'Quy tắc nhắc trong câu do mô hình tự khai — chưa kiểm chứng: Bộ linh kiện theo Quy tắc 2(a)'],
    ['bảng nêu 6, AI nhắc 3(b)', 'Kìm theo GIR 3(b)', bang('6', 'GIR 6'), 'GIR 6: Quy tắc khác nhắc trong câu do mô hình tự khai — chưa kiểm chứng: Kìm theo GIR 3(b)'],
    ['CA NGƯỢC: bảng nêu đúng quy tắc trong câu', 'Theo tháp 8419.50.10 (Quy tắc 2a).', bang('2a', 'GIR 2(a)'), 'GIR 2(a): Theo tháp 8419.50.10 (Quy tắc 2a).'],
    ['CA NGƯỢC: chỉ nhắc chú giải', 'Bộ phận theo Chú giải 3(b) Phần XVII', [], 'Bộ phận theo Chú giải 3(b) Phần XVII'],
  ]) check(`canCuVi: ${ten}`, canCu(reason, gir) === muon, canCu(reason, gir));
}
check('8708.99.99 là CUNG_NHOM; AI đã loại 7326 → gộp vào phương án vật liệu (ghiChuVi), không trùng mã', o.some((x) => x.kind === 'CUNG_NHOM' && x.hs === '87089999') && /Chú giải 2\(b\) Phần XVII/.test(mat.ghiChuVi || '') && new Set(o.map((x) => x.hs)).size === o.length, kinds(o));
check('tên tiếng Việt cho dòng "Loại khác" ghép tên nhóm', /Bộ phận và phụ kiện của xe có động cơ.*Loại khác/.test(o[0].nameVi) && /sắt hoặc thép.*Loại khác/.test(mat.nameVi), JSON.stringify([o[0].nameVi, mat.nameVi]));

// 2. Thuế: 8708.29.99 ACFTA "0 (-ID, PH, CN)" → hàng CN KHÔNG được 0%; 7326.90.99 "0 (-KH)" → CN được 0%
check('ACFTA CN bị loại trừ → acftaCn null + ghi chú KHÔNG được hưởng, MFN 15', o[0].thue.acftaCn === null && /KHÔNG được hưởng/.test(o[0].thue.acftaNoteVi) && o[0].thue.mfn === '15', JSON.stringify(o[0].thue));
check('ACFTA CN được hưởng ở 7326 → acftaCn 0, VAT có', mat.thue.acftaCn === 0 && mat.thue.vat, JSON.stringify(mat.thue));
// #1143: 12/2022/TT-BGTVT + 62/2024/TT-BGTVT hết hiệu lực 01/7/2026; khung NĐ 37/2026 với
// TT 49/2026/TT-BXD chỉ giữ các nhóm phụ tùng đích danh (vd vành 8708.70) — "phụ tùng khác"
// 8708.99 không còn KTCL cửa khẩu → dòng cs hạ INFO kèm ghi chú hết hiệu lực.
check('cờ chính sách theo mã: 8708.99.99 mức INFO, nói 49/2026/TT-BXD thay văn bản cũ và không ghi mã này (#1143)', (() => { const x = o.find((y) => y.hs === '87089999'); return x && x.coChinhSach.level === 'INFO' && /^Đã đối chiếu: 49\/2026\/TT-BXD .*không ghi mã này$/.test(x.coChinhSach.lineVi) && /12\/2022\/TT-BGTVT/.test(x.coChinhSach.lineVi); })(), JSON.stringify(o.find((y) => y.hs === '87089999')?.coChinhSach));

// 3. Nhựa + bộ phận máy (Phần XVI) → 3926.90.99, rủi ro CAO nhắc Chú giải 2 Phần XVI
const topMach = lastOf('843149');
o = buildDeclarationOptions({ top: { hs: topMach, confidence: 80, reason: 'bộ phận máy xúc' }, results: [], dossier: { product: { nameVi: 'nắp che bằng nhựa cho máy xúc', material: 'nhựa ABS', form: 'bộ phận' }, decision: 'CHOT' } });
check('nhựa + bộ phận máy → 3926.90.99 THEO_VAT_LIEU, CAO, Chú giải 2 Phần XVI', o.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '39269099' && x.ruiRo === 'CAO' && /Chú giải 2 Phần XVI/.test(x.ruiRoVi)), kinds(o));

// 4. Không có vật liệu → không phương án vật liệu
o = buildDeclarationOptions({ top: TOP, results: RESULTS, dossier: { ...DOSSIER, product: { ...DOSSIER.product, material: '' }, alternatives: [] } });
check('không vật liệu → không THEO_VAT_LIEU', !o.some((x) => x.kind === 'THEO_VAT_LIEU') && o[0].kind === 'CHON', kinds(o));
check('specs làm nguồn dò vật liệu phụ khi product.material trống', buildDeclarationOptions({ top: TOP, results: [], dossier: { ...DOSSIER, product: { ...DOSSIER.product, material: '' }, alternatives: [] }, materialTexts: ['材质: 锰钢; 厚度: 3mm'] }).some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'));

// 5. Hàng hoàn chỉnh (nồi inox 7323) → không phải bộ phận/tấm/vỏ → không đường vật liệu
o = buildDeclarationOptions({ top: { hs: lastOf('732393'), confidence: 85, reason: 'nồi inox' }, results: [], dossier: { product: { nameVi: 'nồi inox 3 đáy', material: 'inox 304', form: 'hoàn chỉnh' }, decision: 'CHOT' } });
check('hàng hoàn chỉnh (nồi inox) → không THEO_VAT_LIEU', !o.some((x) => x.kind === 'THEO_VAT_LIEU'), kinds(o));

// 6. Mã chọn đã là bộ phận công dụng chung (7318 bu lông) → đường vật liệu chính là đường đã chọn
o = buildDeclarationOptions({ top: { hs: lastOf('731815'), confidence: 85, reason: 'bu lông thép' }, results: [], dossier: { product: { nameVi: 'bu lông lục giác dùng cho xe', material: 'thép', form: 'bộ phận' }, decision: 'CHOT' } });
check('mã chọn thuộc nhóm công dụng chung (7318) → không thêm 7326', !o.some((x) => x.kind === 'THEO_VAT_LIEU'), kinds(o));

// 7. ≤ 4 với nhiều nguồn (NCC khác nhóm + made-in-china + tiền lệ Oz + 2 mã AI) — mã chọn + vật liệu được giữ, không trùng mã
o = buildDeclarationOptions({
  top: TOP, results: RESULTS,
  dossier: { ...DOSSIER, alternatives: [{ hs: '87089999', whyNot: 'x' }, { hs: '87089970', whyNot: 'khung giá đỡ động cơ' }], supplier: { code: '8302300000', hs6: '830230', heading4: '8302', source: 'made-in-china', agree: 'DIFF' }, mic: { query: 'skid plate', consensus: { heading4: '7326', shops: 2 }, pages: [{ shop: 'a', hsCode: '7326909000' }, { shop: 'b', hsCode: '7326909000' }] } },
  gathered: { ozPrecedents: [{ hs: '76169990', name: 'Tấm ốp gầm nhôm', oz: 4, cov: 80 }] },
});
check('≤ 4 phương án, hs không trùng, CHON đầu, THEO_VAT_LIEU còn, có KHAC', o.length === 4 && new Set(o.map((x) => x.hs)).size === 4 && o[0].kind === 'CHON' && o.some((x) => x.kind === 'THEO_VAT_LIEU') && o.some((x) => x.kind === 'KHAC'), kinds(o));
check('NCC khác nhóm → KHAC 8302 nêu "Nhà cung cấp tự khai"', o.some((x) => x.kind === 'KHAC' && x.hs.startsWith('8302') && /Nhà cung cấp tự khai HS 830230/.test(x.canCuVi)), kinds(o));

// 8. Mã chọn 6 số / DE_XUAT / có cờ review → rủi ro mã chọn tăng
o = buildDeclarationOptions({ top: { hs: '870829', confidence: 60, reason: 'chưa tới dòng' }, results: [], dossier: { product: {}, decision: 'HOI' } });
check('mã 6 số → CHON rủi ro CAO, thuế trống kèm ghi chú', o[0].ruiRo === 'CAO' && o[0].thue.mfn === null && /6 số|8 số/.test(o[0].thue.acftaNoteVi), JSON.stringify(o[0]));
o = buildDeclarationOptions({ top: TOP, results: [], dossier: { product: {}, decision: 'DE_XUAT' }, review: { needed: true, reasons: ['Tiền lệ Oz xếp nhóm 7326'] } });
check('có cờ review → CHON rủi ro VUA nêu lý do cờ', o[0].ruiRo === 'VUA' && /Tiền lệ Oz/.test(o[0].ruiRoVi), JSON.stringify(o[0].ruiRoVi));
check('không có top → []', buildDeclarationOptions({ top: null }).length === 0 && buildDeclarationOptions({}).length === 0);

// 9. Dò vật liệu: biên từ (không bắt "đồng hồ" / "đa năng"), chữ Hán, nguồn đầu thắng
check('dò vật liệu: "đồng hồ" không thành đồng; "đa năng" không thành da; 不锈钢 → thép; nguồn đầu thắng', detectMainMaterial(['đồng hồ treo tường']) === null && detectMainMaterial(['dao đa năng']) === null && detectMainMaterial(['不锈钢'])?.id === 'thep' && detectMainMaterial(['', 'nhựa', 'thép'])?.id === 'nhua' && detectMainMaterial(['vỏ nhôm, lót cao su'])?.id === 'nhom');
// Mọi mã 8 số trong bảng vật liệu còn tồn tại trong biểu thuế hiện hành
const table = require('../data/material-fallback-headings.json');
const deadCodes = table.materials.flatMap((m) => m.headings).filter((h) => !taxData[h.hs]).map((h) => h.hs);
check('bảng vật liệu: mọi mã 8 số có trong biểu thuế', deadCodes.length === 0, deadCodes.join(','));

// 10. Động cơ loop: stub 2 lượt AI ca Leapmotor → dossier.declarationOptions có 7326; prompt vòng 2 yêu cầu alternatives khác nhóm
{
  const llmTier = require('../lib/llm-tier');
  let script = []; const calls = [];
  // classify.js lấy callLLMJson lúc nạp → thay MỘT lần bằng bộ điều phối, đổi `handler` cho từng ca.
  let handler = async (system, user) => { calls.push({ system, user }); return { json: script.shift(), provider: 'stub', model: 'stub' }; };
  llmTier.callLLMJson = (...a) => handler(...a);
  const { classify } = require('../lib/classify');
  const { SYS_R2 } = require('../lib/engine-loop.js');
  check('SYS_R2 yêu cầu alternatives khác nhóm/chương theo vật liệu kèm whyNot', /KHÁC NHÓM \/ KHÁC CHƯƠNG/.test(SYS_R2) && /VẬT LIỆU/.test(SYS_R2) && /whyNot/.test(SYS_R2));
  script = [
    { product: { nameVi: 'tấm bảo vệ gầm pin xe Leapmotor C11', nameEn: 'battery skid plate', nameZh: '零跑C11电池护板', purpose: 'bảo vệ gầm/pin', mechanism: 'không áp dụng', material: 'thép mangan', form: 'bộ phận', evidence: { material: '锰钢' } }, hypotheses: [{ chapter: '87', heading4: '8708', subheading6: '870829', why: 'bộ phận thân xe', confidence: 80 }], verify: { searchVi: ['tấm bảo vệ gầm'], notesChapters: ['87'], codes8: ['87082995'], micQuery: null, unknowns: [] } },
    { decision: 'CHOT', hs: '87082995', confidence: 82, reason: 'bộ phận thân xe nhận dạng được', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'thép mangan', evidence: '锰钢' }], conditions: [], alternatives: [{ hs: '73269099', whyNot: 'không phải bộ phận công dụng chung' }], questions: [] },
  ];
  const r = await classify({ tenHang: '零跑C11电池底盘护板 锰钢', nameZh: '零跑C11电池底盘护板 锰钢', specs: '材质: 锰钢; 适用车型: 零跑C11' }, { engine: 'loop' });
  const opts = r.dossier?.declarationOptions || [];
  // Bảng 8708 đã CEO duyệt (10/10): "tấm bảo vệ gầm/pin" → ghi đè 8708.29.95 thành 8708.99.62; mã AI chọn thành CUNG_NHOM.
  check('loop: bảng 8708 ghi đè → CHON 8708.99.62, CUNG_NHOM 8708.29.95, THEO_VAT_LIEU 7326 (CAO)', r.status === 'REVIEW' && r.results[0]?.hs === '87089962' && opts[0]?.kind === 'CHON' && opts[0].hs === '87089962' && opts.some((x) => x.kind === 'CUNG_NHOM' && x.hs === '87082995') && opts.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099' && x.ruiRo === 'CAO'), JSON.stringify([r.status, r.results.map((x) => x.hs), kinds(opts)]));
  check('loop: 7326 bị gate NOT_IN_CANDIDATE_HEADINGS khỏi results nhưng vẫn có trong bảng phương án (ghi chú AI loại)', !r.results.some((x) => x.hs === '73269099') && /công dụng chung/.test(opts.find((x) => x.hs === '73269099')?.ghiChuVi || ''), JSON.stringify(opts.find((x) => x.hs === '73269099')));

  // 11. Động cơ cũ (classifyPrimary, không cửa đối chiếu): tiếng Việt → không bước hiểu hàng; AI đề xuất nhóm + chọn mã
  handler = async (system) => {
    if (system.includes('mã HS 4 số')) return { json: { headings: ['8708', '7326'] }, provider: 'stub', model: 'stub' };
    return { json: { results: [{ hs: '87082995', confidence: 85, reason: 'Bộ phận thân xe, dập theo xe.', gir: null }], missing: [] }, provider: 'stub', model: 'stub' };
  };
  const r2 = await classify({ tenHang: 'Tấm bảo vệ gầm pin xe điện Leapmotor C11 bằng thép mangan dập định hình', chatLieu: 'thép mangan', congDung: 'bảo vệ gầm và pin xe' }, { engine: 'classify' });
  const opts2 = r2.dossier?.declarationOptions || [];
  check('động cơ cũ không vỡ: bảng 8708 ghi đè → CHON 8708.99.62 + CUNG_NHOM 8708.29.95 + 7326 theo vật liệu', r2.status === 'REVIEW' && r2.results[0]?.hs === '87089962' && opts2[0]?.kind === 'CHON' && opts2[0].hs === '87089962' && opts2.some((x) => x.kind === 'CUNG_NHOM' && x.hs === '87082995') && opts2.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'), JSON.stringify([r2.status, r2.results.map((x) => x.hs), kinds(opts2), r2.error]));
}

// 12. #2957 mục 2: chặn mã thay thế mà lý do AI gán mâu thuẫn cứng với nhánh vật liệu/dạng hàng trong cây biểu thuế
{
  const opts7307 = buildDeclarationOptions({
    top: { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác có đường kính trong dưới 15 cm' },
    results: [{ hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác có đường kính trong dưới 15 cm' }],
    dossier: {
      product: { nameVi: 'chạc chữ T bằng gang sắt dẻo có ren', material: 'gang sắt dẻo', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [
        { hs: '73072110', whyNot: 'Ứng viên cùng nhóm nếu hàng là gang sắt dẻo có ren' },
        { hs: '73071900', whyNot: 'Ứng viên cùng nhóm nếu hàng là phụ kiện đúc bằng gang dẻo' },
      ],
    },
  });
  check(
    '#2957 mục 2: 73079910 loại sạch 73072110 (mặt bích thép không gỉ gán nhầm gang dẻo có ren), giữ 73071900',
    !opts7307.some((x) => x.hs === '73072110') && opts7307.some((x) => x.hs === '73071900' && x.kind === 'CUNG_NHOM'),
    kinds(opts7307),
  );

  // Ca ngược an toàn: câu có vế đối lập "còn" mô tả đúng nhánh không bị loại nhầm khỏi phương án
  const optsAnToan = buildDeclarationOptions({
    top: { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
    results: [{ hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' }],
    dossier: {
      product: { nameVi: 'chạc chữ T bằng gang sắt dẻo có ren', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [
        { hs: '73072110', whyNot: 'loại vì dòng này là mặt bích bằng thép không gỉ còn hàng là chạc gang dẻo' },
      ],
    },
  });
  check(
    '#2957 mục 2 ca ngược: câu loại đúng nhánh có vế "còn" không bị chặn nhầm',
    optsAnToan.some((x) => x.hs === '73072110'),
    kinds(optsAnToan),
  );

  // Nguồn kiem-truoc-chot:* (máy đề nghị xem) không bị bộ lọc saiNhanhCay loại bỏ
  const optsMayDeXuat = buildDeclarationOptions({
    top: { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
    results: [
      { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
      { hs: '73072110', reason: 'Nếu hàng là gang sắt dẻo có ren (mô phỏng nguồn máy đề nghị)', source: 'kiem-truoc-chot:tien-le' },
    ],
    dossier: { product: { nameVi: 'chạc nối ống', form: 'hoàn chỉnh' }, decision: 'DE_XUAT', alternatives: [] },
  });
  check(
    '#2957 mục 2: ứng viên nguồn kiem-truoc-chot:* không bị lọc nhầm',
    optsMayDeXuat.some((x) => x.hs === '73072110'),
    kinds(optsMayDeXuat),
  );

  // Biên seen/biLoaiSaiNhanh:
  // (a) AI sai nhánh rồi dossier.alternatives lặp rỗng whyNot → vẫn bị loại
  const optsLapRong = buildDeclarationOptions({
    top: { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
    results: [
      { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
      { hs: '73072110', reason: 'Ứng viên cùng nhóm nếu hàng là gang sắt dẻo có ren', source: 'engine-loop:alt' },
    ],
    dossier: {
      product: { nameVi: 'chạc chữ T bằng gang sắt dẻo có ren', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [{ hs: '73072110', whyNot: '' }],
    },
  });
  check(
    '#2957 mục 2 biên (a): AI sai nhánh rồi dossier.alternatives lặp rỗng whyNot → vẫn bị loại',
    !optsLapRong.some((x) => x.hs === '73072110'),
    kinds(optsLapRong),
  );

  // (b) AI sai nhánh đứng trước rồi kiem-truoc-chot:* đứng sau → giữ bản kiem-truoc-chot
  const optsMaySauAiSai = buildDeclarationOptions({
    top: { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
    results: [
      { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
      { hs: '73072110', reason: 'Ứng viên cùng nhóm nếu hàng là gang sắt dẻo có ren', source: 'engine-loop:alt' },
      { hs: '73072110', reason: 'Dòng 7307.21.10 có tiền lệ cùng loại hàng', source: 'kiem-truoc-chot:tien-le' },
    ],
    dossier: { product: { nameVi: 'mặt bích nối ống', form: 'hoàn chỉnh' }, decision: 'DE_XUAT', alternatives: [] },
  });
  const oMaySau = optsMaySauAiSai.find((x) => x.hs === '73072110');
  check(
    '#2957 mục 2 biên (b): AI sai nhánh đứng trước rồi kiem-truoc-chot:* đứng sau → giữ bản máy đề nghị',
    Boolean(oMaySau) && /Máy đề nghị xem/.test(oMaySau.canCuVi || ''),
    JSON.stringify(oMaySau),
  );

  // (c) AI sai nhánh đứng trước rồi phần tử khác có lý do hợp lệ đứng sau → giữ bản hợp lệ
  const optsHopLeSauAiSai = buildDeclarationOptions({
    top: { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
    results: [
      { hs: '73079910', confidence: 82, reason: 'Phụ kiện nối ống khác' },
      { hs: '73072110', reason: 'Ứng viên cùng nhóm nếu hàng là gang sắt dẻo có ren', source: 'engine-loop:alt' },
    ],
    dossier: {
      product: { nameVi: 'chạc chữ T bằng gang sắt dẻo có ren', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [{ hs: '73072110', whyNot: 'loại vì dòng này là mặt bích bằng thép không gỉ còn hàng là chạc gang dẻo' }],
    },
  });
  const oHopLeSau = optsHopLeSauAiSai.find((x) => x.hs === '73072110');
  check(
    '#2957 mục 2 biên (c): AI sai nhánh đứng trước rồi phần tử có lý do hợp lệ đứng sau → giữ bản hợp lệ',
    Boolean(oHopLeSau) && /thép không gỉ còn hàng/.test(oHopLeSau.canCuVi || ''),
    JSON.stringify(oHopLeSau),
  );
}

// 13. #243 mục 3.3: nối tên/công dụng hàng vào coChinhSach của declarationOptions (gồm theoTenVi khi có dòng theo tên khác first)
{
  const optsKinh = buildDeclarationOptions({
    top: { hs: '90049090', confidence: 82, reason: 'Kính đọc sách loại khác' },
    results: [{ hs: '90049090', confidence: 82, reason: 'Kính đọc sách loại khác' }],
    dossier: {
      product: { nameVi: 'kính lão đọc sách', purpose: 'đọc sách', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [],
    },
  });
  const csKinh = optsKinh[0]?.coChinhSach;
  check(
    '#243 mục 3.3: 90049090 + "kính lão đọc sách" → coChinhSach NOTICE dẫn 05/2022/TT-BYT (không còn NONE)',
    csKinh?.level === 'NOTICE' && /05\/2022\/TT-BYT/.test(csKinh?.lineVi || '') && !csKinh?.theoTenVi,
    JSON.stringify(csKinh),
  );

  const optsCauTruc = buildDeclarationOptions({
    top: { hs: '84289090', confidence: 82, reason: 'Thiết bị nâng hạ nhà xưởng' },
    results: [{ hs: '84289090', confidence: 82, reason: 'Thiết bị nâng hạ nhà xưởng' }],
    dossier: {
      product: { nameVi: 'cầu trục nhà xưởng 5 tấn', purpose: 'nâng hạ hàng trong xưởng', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [],
    },
  });
  const csCauTruc = optsCauTruc[0]?.coChinhSach;
  check(
    '#243 mục 3.3: 84289090 + "cầu trục nhà xưởng 5 tấn" → giữ lineVi theo mã và hiện thêm theoTenVi dẫn 16/2026/TT-BNV',
    csCauTruc?.level === 'NOTICE'
      && /49\/2026\/TT-BXD/.test(csCauTruc?.lineVi || '')
      && /16\/2026\/TT-BNV/.test(csCauTruc?.theoTenVi || ''),
    JSON.stringify(csCauTruc),
  );

  const optsNangHa = buildDeclarationOptions({
    top: { hs: '84289090', confidence: 82, reason: 'Thiết bị nâng hạ' },
    results: [{ hs: '84289090', confidence: 82, reason: 'Thiết bị nâng hạ' }],
    dossier: {
      product: { nameVi: 'thiết bị nâng hạ nhà xưởng', form: 'hoàn chỉnh' },
      decision: 'CHOT',
      alternatives: [],
    },
  });
  const csNangHa = optsNangHa[0]?.coChinhSach;
  check(
    '#243 mục 3.3: 84289090 + "thiết bị nâng hạ nhà xưởng" → theoTenVi dẫn 16/2026/TT-BNV',
    csNangHa?.level === 'NOTICE' && /16\/2026\/TT-BNV/.test(csNangHa?.theoTenVi || ''),
    JSON.stringify(csNangHa),
  );
}

{
  const [o] = buildDeclarationOptions({ top: { hs: '85371099', confidence: 82, reason: 'Tủ điều khiển' }, results: [{ hs: '85371099', confidence: 82, reason: 'Tủ điều khiển' }], dossier: { product: { nameVi: 'tủ điều khiển máy bơm' }, decision: 'CHOT', alternatives: [] } });
  check('theoTenVi chỉ dành cho dòng khớp theo tên: 85371099 chỉ có dòng tuỳ hàng nên không có', o?.coChinhSach?.level === 'NOTICE' && !('theoTenVi' in o.coChinhSach), JSON.stringify(o?.coChinhSach));
}

// 14. #3067 mục 4: biên từ Unicode trong PART_RE + chốt chặn máy/xe hoàn chỉnh không đưa THEO_VAT_LIEU (73269099…)
{
  const moTa3067 = 'trạm nghiền đá di động lắp trên rơ moóc bánh lốp (phễu cấp liệu rung, máy nghiền búa/phản kích dẫn động puli, băng tải ra liệu), không tự hành';
  const moTa3067MoRong = `${moTa3067}, gắn cố định trên khung kéo thép, có vỏ thép và tấm chắn bảo vệ`;
  for (const [nhan, hs, ten] of [
    ['84742011 mô tả gốc #3067', '84742011', moTa3067],
    ['847420 (6 số) mô tả gốc #3067', '847420', moTa3067],
    ['84742011 có khung kéo/vỏ thép/tấm chắn bảo vệ', '84742011', moTa3067MoRong],
    ['847420 (6 số) có khung kéo/vỏ thép/tấm chắn bảo vệ', '847420', moTa3067MoRong],
  ]) {
    const opts = buildDeclarationOptions({
      top: { hs, confidence: 85, reason: 'Trạm nghiền đá di động' },
      results: [],
      dossier: { product: { nameVi: ten, material: 'thép' }, decision: 'CHOT' },
      partTexts: [ten],
    });
    check(
      `#3067 (${nhan}): 0 phương án THEO_VAT_LIEU (không lộ 73269099)`,
      !opts.some((x) => x.kind === 'THEO_VAT_LIEU' || x.hs === '73269099'),
      kinds(opts),
    );
  }

  // Máy/xe hoàn chỉnh khác Ch.84/85/87/90 có nhắc khung/vỏ/bảo vệ → 0 THEO_VAT_LIEU
  for (const [nhan, hs, ten] of [
    ['Ch.84 máy nén khí vỏ thép', '84148049', 'máy nén khí trục vít có vỏ thép cách âm và khung đế thép'],
    ['Ch.85 máy biến áp vỏ thép', '85043319', 'máy biến áp khô 3 pha có vỏ thép bảo vệ'],
    ['Ch.87 rơ moóc khung xương thép', '87163999', 'rơ moóc sàn phẳng khung xương thép tải trọng 30 tấn'],
    ['Ch.90 máy đo kiểm vỏ thép', '90318090', 'máy đo tọa độ 3D có vỏ thép bảo vệ và khung đế gang'],
  ]) {
    const opts = buildDeclarationOptions({
      top: { hs, confidence: 84, reason: nhan },
      results: [],
      dossier: { product: { nameVi: ten, material: 'thép' }, decision: 'CHOT' },
    });
    check(
      `#3067 máy hoàn chỉnh (${nhan}): 0 THEO_VAT_LIEU`,
      !opts.some((x) => x.kind === 'THEO_VAT_LIEU'),
      kinds(opts),
    );
  }

  // Hàng ngoài Ch.84–90 có form hoàn chỉnh (nồi inox có nắp kính) → 0 THEO_VAT_LIEU
  const optsNoi = buildDeclarationOptions({
    top: { hs: '73239310', confidence: 85, reason: 'nồi inox' },
    results: [],
    dossier: { product: { nameVi: 'nồi inox 3 đáy có nắp kính', material: 'inox 304', form: 'hoàn chỉnh' }, decision: 'CHOT' },
  });
  check(
    '#3067 ngoài Ch.84–90 form hoàn chỉnh (73239310 nồi inox có nắp kính): 0 THEO_VAT_LIEU',
    !optsNoi.some((x) => x.kind === 'THEO_VAT_LIEU'),
    kinds(optsNoi),
  );

  // Biên từ Unicode trong PART_RE: không bắt nhầm từ chứa âm ghép, bắt đúng từ độc lập có dấu
  const amGia = ['bánh lốp', 'mút xốp', 'cốp sau', 'bệnh viện', 'vỏi'];
  check(
    '#3067 biên từ Unicode: false cho bánh lốp / mút xốp / cốp sau / bệnh viện / vỏi',
    amGia.every((t) => isPartLike({ product: { nameVi: t } }) === false),
    JSON.stringify(amGia.map((t) => [t, isPartLike({ product: { nameVi: t } })])),
  );
  const tuBoPhan = ['tấm ốp', 'vỏ máy', 'bệ máy', 'đồ gá', 'tấm đế', 'nắp che'];
  check(
    '#3067 biên từ Unicode: true cho tấm ốp / vỏ máy / bệ máy / đồ gá / tấm đế / nắp che',
    tuBoPhan.every((t) => isPartLike({ product: { nameVi: t } }) === true),
    JSON.stringify(tuBoPhan.map((t) => [t, isPartLike({ product: { nameVi: t } })])),
  );

  // Giữ nguyên 100 phần trăm các ca bộ phận thật + ca AI lỡ xếp nhầm bộ phận vào nhánh máy
  const optsLeap8708 = buildDeclarationOptions({
    top: { hs: '87089962', confidence: 85, reason: 'Tấm bảo vệ gầm/pin xe Leapmotor C11' },
    results: [],
    dossier: { product: { nameVi: 'tấm bảo vệ gầm pin xe điện', material: 'thép mangan' }, decision: 'CHOT' },
    partTexts: ['零跑C11电池底盘护板'],
  });
  check(
    '#3067 giữ bộ phận thật: Leapmotor 87089962 vẫn có 73269099 THEO_VAT_LIEU',
    optsLeap8708.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'),
    kinds(optsLeap8708),
  );

  const optsBoPhan8474 = buildDeclarationOptions({
    top: { hs: '84749000', confidence: 84, reason: 'Bộ phận máy nghiền đá' },
    results: [],
    dossier: { product: { nameVi: 'tấm lót thép mangan dùng cho máy nghiền đá', material: 'thép mangan' }, decision: 'CHOT' },
  });
  check(
    '#3067 giữ bộ phận thật: 84749000 tấm lót máy nghiền đá vẫn có 73269099 THEO_VAT_LIEU',
    optsBoPhan8474.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'),
    kinds(optsBoPhan8474),
  );

  const optsAiXepNham = buildDeclarationOptions({
    top: { hs: '84742011', confidence: 78, reason: 'AI lỡ xếp nhầm tấm lót vào nhánh máy nghiền' },
    results: [],
    dossier: { product: { nameVi: 'Tấm lót buồng nghiền bằng thép mangan cho máy nghiền đá', material: 'thép mangan' }, decision: 'DE_XUAT' },
  });
  check(
    '#3067 ca AI lỡ xếp nhầm bộ phận vào nhánh máy (84742011 + đầu danh từ Tấm lót): vẫn trả 73269099 THEO_VAT_LIEU',
    optsAiXepNham.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'),
    kinds(optsAiXepNham),
  );

  // Kiểm trực tiếp laNhanhMayXeHoanChinh (nhóm/phân nhóm máy hoàn chỉnh vs bộ phận thuần + hỗn hợp)
  const dungMay = ['84742011', '847420', '84148049', '85044090', '87164000', '86080020', '84146011', lastOf('841460'), lastOf('841582'), '87042122', lastOf('902140'), lastOf('902150'), lastOf('903110')];
  const khongPhaiMay = [
    '84749000', '84314990', '87082999', '87169099', '85049090', '84819090', '73239310',
    '84839099', '848390', '84529099', '845290', '85059090', '850590', '90229090', '902290',
    '90279000', '86080090', '84012000', '87100000', '87150000', '88040010', '88051000', '88052100',
  ];
  check(
    '#3067 laNhanhMayXeHoanChinh: true cho máy/xe thật kể cả dòng nhắc bộ phận lọc/làm lạnh/nén/trừ bộ phận/86080020',
    dungMay.every((h) => h && laNhanhMayXeHoanChinh(h) === true),
    JSON.stringify(dungMay.map((h) => [h, laNhanhMayXeHoanChinh(h)])),
  );
  check(
    '#3067 laNhanhMayXeHoanChinh: false cho 23 mã bộ phận thuần & phân nhóm bộ phận hỗn hợp Ch.84–90',
    khongPhaiMay.every((h) => laNhanhMayXeHoanChinh(h) === false),
    JSON.stringify(khongPhaiMay.map((h) => [h, laNhanhMayXeHoanChinh(h)])),
  );

  // Máy thật 23/12/2026: giày có "đế ngoài cao su" bị gợi ý thêm 63079090 (hàng dệt đã hoàn thiện khác). Hàng CÓ cái đế khác hàng LÀ cái đế.
  const phuongAn = (hs, nameVi, material) => buildDeclarationOptions({ top: { hs, confidence: 84, reason: 'x' }, results: [], dossier: { product: { form: 'hoàn chỉnh', nameVi, material }, decision: 'DE_XUAT' } });
  for (const [hs, ten, vl] of [['64041120', 'Giày chạy bộ nam mũ vải dệt polyester đế ngoài cao su size 42', 'Mũ vải dệt polyester; đế ngoài cao su'], ['42022100', 'Túi xách nữ da thật, nắp gập, khung kim loại', 'da thật'], ['96170010', 'Bình giữ nhiệt vỏ inox nắp nhựa 500ml', 'inox']]) {
    const o = phuongAn(hs, ten, vl);
    check(`hàng có đế, nắp, khung, vỏ không phải bộ phận: ${ten.slice(0, 28)}`, !o.some((x) => x.kind === 'THEO_VAT_LIEU'), kinds(o));
  }
  for (const [hs, ten, vl, ra] of [['64062020', 'Đế giày bằng plastic', 'plastic', '39269099'], ['94039990', 'Khung ghế sofa bằng thép', 'thép', '73269099'], ['95030099', 'Phụ kiện đồ chơi bằng nhựa', 'nhựa', '39269099']]) {
    const o = phuongAn(hs, ten, vl);
    check(`ca ngược, tên đứng đầu là bộ phận hoặc gọi thẳng phụ kiện: ${ten}`, o.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === ra), kinds(o));
  }

  // Phân nhóm bộ phận hỗn hợp (84839099, 85059090, 86080090) giữ THEO_VAT_LIEU; 86080020 thiết bị cơ điện chặn
  for (const hsMix of ['84839099', '85059090', '86080090']) {
    const oMix = buildDeclarationOptions({
      top: { hs: hsMix, confidence: 80, reason: 'Phân nhóm bộ phận hỗn hợp' },
      results: [],
      dossier: { product: { nameVi: 'cụm bánh răng hộp số có vỏ thép', material: 'thép' }, decision: 'CHOT' },
    });
    check(
      `#3067 phân nhóm bộ phận hỗn hợp (${hsMix}): không chặn oan THEO_VAT_LIEU 73269099`,
      oMix.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'),
      kinds(oMix),
    );
  }
  const o86080020 = buildDeclarationOptions({
    top: { hs: '86080020', confidence: 84, reason: 'Thiết bị tín hiệu cơ điện' },
    results: [],
    dossier: { product: { nameVi: 'thiết bị tín hiệu đường sắt cơ điện có vỏ thép bảo vệ', material: 'thép' }, decision: 'CHOT' },
  });
  check(
    '#3067 86080020 (Thiết bị cơ điện hoàn chỉnh): 0 THEO_VAT_LIEU',
    !o86080020.some((x) => x.kind === 'THEO_VAT_LIEU'),
    kinds(o86080020),
  );

  // Lỗi #2: tên bộ phận tiếng Anh head-final + cụm tiếng Việt đồ gá / chân đế / bản đế giữ THEO_VAT_LIEU ngay cả trên nhánh máy
  const hsXeCon = lastOf('870323');
  const caBoPhanHeadFinal = [
    ['84742011', 'Steel cover plate for crusher'],
    ['84742011', 'Manganese steel liner plate'],
    ['84742011', 'Steel bracket for crusher'],
    ['84295200', 'Excavator bucket plate'],
    [hsXeCon, 'Skid plate for car'],
    ['84592910', 'Đồ gá thép cho máy phay'],
    ['84148049', 'Chân đế thép máy nén khí'],
    ['86080020', 'Bản đế đường ray thép'],
  ];
  for (const [hs, ten] of caBoPhanHeadFinal) {
    const oBp = buildDeclarationOptions({
      top: { hs, confidence: 80, reason: ten },
      results: [],
      dossier: { product: { nameVi: ten, material: 'thép' }, decision: 'DE_XUAT' },
    });
    check(
      `#3067 laTenBoPhanChinh + THEO_VAT_LIEU (${hs}: ${ten}): giữ 73269099`,
      laTenBoPhanChinh(ten) === true && oBp.some((x) => x.kind === 'THEO_VAT_LIEU' && x.hs === '73269099'),
      JSON.stringify({ tenBp: laTenBoPhanChinh(ten), opts: kinds(oBp) }),
    );
  }
  const caMayHeadFinal = [
    ['84742011', 'Mobile jaw crusher with steel chassis and protective cover'],
    ['84148049', 'Air compressor with steel housing'],
    ['84742011', 'Bộ máy nghiền đá di động trên khung kéo'],
    ['84742011', moTa3067],
  ];
  for (const [hs, ten] of caMayHeadFinal) {
    const oMay = buildDeclarationOptions({
      top: { hs, confidence: 85, reason: ten },
      results: [],
      dossier: { product: { nameVi: ten, material: 'thép' }, decision: 'CHOT' },
    });
    check(
      `#3067 máy hoàn chỉnh head-final (${hs}: ${ten.slice(0, 48)}): chặn THEO_VAT_LIEU`,
      laTenBoPhanChinh(ten) === false && !oMay.some((x) => x.kind === 'THEO_VAT_LIEU'),
      JSON.stringify({ tenBp: laTenBoPhanChinh(ten), opts: kinds(oMay) }),
    );
  }

  // Kiểm ReDoS: 40.000 từ lặp chạy dưới 2000 ms cho cả isPartLike và laTenBoPhanChinh
  const chuoiDai = 'bánh lốp mút xốp cốp sau '.repeat(10000);
  const chuoiDauCauDai = `${'mobile crusher '.repeat(10000)}${' .,-;'.repeat(4000)}`;
  const t0 = Date.now();
  const kqDai = isPartLike({ product: { nameVi: chuoiDai, form: 'hoàn chỉnh' }, topHs: '84742011', texts: [chuoiDai] });
  const kqDai2 = isPartLike({ product: { nameVi: chuoiDai } });
  const kqTenDai = laTenBoPhanChinh(chuoiDauCauDai);
  const ms = Date.now() - t0;
  check(
    `#3067 chống ReDoS: 40.000 từ lặp + chuỗi dấu câu dài kết thúc trong ${ms} ms (< 2000 ms) và trả false`,
    ms < 2000 && kqDai === false && kqDai2 === false && kqTenDai === false,
    JSON.stringify({ ms, kqDai, kqDai2, kqTenDai }),
  );
}

// 15. #3143: quan hệ thay thế TB-TCHQ/TB-CHQ (4967 -> 23956), tiền lệ nhóm cạnh tranh trái chiều và chặn ruiRo THAP
{
  const tltt = require('../lib/tien-le-thay-the.js');
  const ktc = require('../lib/kiem-truoc-chot.js');
  const datasetHandler = require('../api/dataset.js');

  // 15a. lib/tien-le-thay-the.js: timTienLeBiThayTheoMa + thayTheCua theo year khi thiếu issuedDate
  const biThay8709 = tltt.timTienLeBiThayTheoMa('87091100');
  const biThayPfx = tltt.timTienLeBiThayTheoMa('8709');
  check(
    '#3143 timTienLeBiThayTheoMa(87091100 & 8709): tìm đúng 4967/TB-TCHQ (2024-10-14) bị 23956/TB-CHQ (2025-09-12) thay sang 87046029',
    biThay8709.length === 1
      && biThay8709[0].cu.soHieu === '4967/TB-TCHQ'
      && biThay8709[0].moi.soHieu === '23956/TB-CHQ'
      && biThay8709[0].moi.ma === '87046029'
      && biThayPfx.some((x) => x.cu.soHieu === '4967/TB-TCHQ'),
    JSON.stringify({ biThay8709, biThayPfx }),
  );
  check(
    '#3143 thayTheCua thiếu issuedDate: khớp theo số và năm (4967 năm 2024), không bắt nhầm 6449 năm 2024 hay bản thiếu năm',
    Boolean(tltt.thayTheCua({ tbTchqNumber: '4967/TB-TCHQ', year: 2024 }))
      && !tltt.thayTheCua({ tbTchqNumber: '6449/TB-TCHQ', year: 2024 })
      && !tltt.thayTheCua({ tbTchqNumber: '4967/TB-TCHQ' }),
  );

  // 15b. GET /api/precedents?hs=87091100 báo 4967 bị 23956 thay sang 87046029; mã sạch không bị gắn cờ
  const prevPublic = process.env.HS_PUBLIC_READ;
  process.env.HS_PUBLIC_READ = 'true';
  const callPrec = async (hs) => {
    const res = {
      statusCode: 0,
      body: null,
      setHeader() { return this; },
      getHeader() { return undefined; },
      removeHeader() {},
      status(c) { this.statusCode = c; return this; },
      json(b) { this.body = b; return this; },
    };
    await datasetHandler({ method: 'GET', url: `/api/precedents?hs=${hs}`, query: { resource: 'precedents', hs }, headers: {} }, res);
    return res;
  };
  try {
    const r8709 = await callPrec('87091100');
    const r3817 = await callPrec('38170000');
    const rClean = await callPrec('85013170');
    check(
      '#3143 GET /api/precedents?hs=87091100: lọc bỏ 4967/TB-TCHQ, gắn coTienLeTraiChieu=true + tienLeBiThayThe + canhBaoThayTheVi',
      r8709.statusCode === 200
        && r8709.body?.found === false
        && Array.isArray(r8709.body?.items) && r8709.body.items.length === 0
        && r8709.body?.coTienLeTraiChieu === true
        && (r8709.body?.tienLeBiThayThe || []).some((x) => x.soHieuCu === '4967/TB-TCHQ' && x.soHieuMoi === '23956/TB-CHQ' && x.maMoi === '87046029')
        && /4967\/TB-TCHQ/.test(r8709.body?.canhBaoThayTheVi || '')
        && /23956\/TB-CHQ/.test(r8709.body?.canhBaoThayTheVi || ''),
      JSON.stringify(r8709.body),
    );
    check(
      '#3143 [P1-3] GET /api/precedents?hs=38170000 (3349 -> 3408 giữ nguyên mã 38170000): trả tienLeBiThayThe + canhBaoThayTheVi gọn sạch, KHÔNG đặt coTienLeTraiChieu=true',
      r3817.statusCode === 200
        && r3817.body?.found === true
        && r3817.body?.coTienLeTraiChieu === undefined
        && (r3817.body?.tienLeBiThayThe || []).some((x) => x.soHieuCu === '3349/TB-TCHQ' && x.soHieuMoi === '3408/TB-TCHQ' && x.maMoi === '38170000')
        && /giữ nguyên mã 38170000/.test(r3817.body?.canhBaoThayTheVi || '')
        && !/tại mã 38170000.*sang mã 38170000/.test(r3817.body?.canhBaoThayTheVi || '')
        && !/sang mã null/.test(r3817.body?.canhBaoThayTheVi || ''),
      JSON.stringify({ co: r3817.body?.coTienLeTraiChieu, cb: r3817.body?.canhBaoThayTheVi, ds: r3817.body?.tienLeBiThayThe }),
    );
    check(
      '#3143 ca âm tính GET /api/precedents?hs=85013170: không gắn tienLeBiThayThe hay coTienLeTraiChieu',
      rClean.statusCode === 200
        && rClean.body?.found === true
        && !('tienLeBiThayThe' in (rClean.body || {}))
        && !('coTienLeTraiChieu' in (rClean.body || {})),
      JSON.stringify(rClean.body && Object.keys(rClean.body)),
    );
  } finally {
    if (prevPublic === undefined) delete process.env.HS_PUBLIC_READ;
    else process.env.HS_PUBLIC_READ = prevPublic;
  }

  // 15c. Tầng 1 kiemTruocChot: mở rộng nhóm cạnh tranh bắt Vending Cart / Robot giao hàng khi AI bỏ sót 8704, không tự đôn mã khác nhóm
  const ktcVending = ktc.kiemTruocChot({
    topHs: '87091100',
    hang: {
      tenHang: 'Xe vận chuyển phục vụ giải khát trong sân gôn loại chạy điện VENDING CART hiệu LEROAD 4 bánh',
      moTa: 'Xe vận chuyển phục vụ giải khát trong sân gôn loại chạy điện VENDING CART hiệu LEROAD 4 bánh 48V',
    },
    ungVien: ['87091100'],
  });
  const ktcRobotGh = ktc.kiemTruocChot({
    topHs: '87091100',
    hang: {
      tenHang: 'Robot giao hàng tự hành Go Futher AI JUEDI3000 vận chuyển hàng hóa trong phạm vi hẹp',
      moTa: 'Robot giao hàng tự hành Go Futher AI JUEDI3000 vận chuyển hàng hóa trong phạm vi hẹp công viên trường học nhà máy',
    },
    ungVien: ['87091100'],
  });
  check(
    '#3143 Tầng 1 kiemTruocChot: Vending Cart và Robot giao hàng (chốt 87091100, bỏ sót 8704) bắt đúng 87046029 (22499 & 19554) và giữ chacChan=false',
    ktcVending.coCo === true
      && ktcVending.deXuat.some((d) => d.hs === '87046029' && d.chacChan === false && /22499\/TB-CHQ/.test(d.reason))
      && ktcRobotGh.coCo === true
      && ktcRobotGh.deXuat.some((d) => d.hs === '87046029' && d.chacChan === false && /19554\/CHQ-NVTHQ/.test(d.reason)),
    JSON.stringify({ ktcVending: ktcVending.deXuat, ktcRobotGh: ktcRobotGh.deXuat }),
  );

  const ktcCamBienNhiet = ktc.kiemTruocChot({
    topHs: '90251919',
    hang: { tenHang: 'Cảm biến nhiệt độ', moTa: 'Cảm biến nhiệt độ dùng đo nhiệt độ môi trường' },
    ungVien: ['90251919'],
  });
  const ktcDayDien = ktc.kiemTruocChot({
    topHs: '85444294',
    hang: { tenHang: 'Dây điện nối bảng mạch', moTa: 'Dây điện nối bảng mạch có đầu cắm bằng đồng' },
    ungVien: ['85444294'],
  });
  check(
    '#3143 Tầng 1 CA ÂM TÍNH báo oan hàng phổ thông: Cảm biến nhiệt độ (90251919) và Dây điện nối bảng mạch (85444294) không bật coCo sang 9027/8536',
    ktcCamBienNhiet.coCo === false && ktcDayDien.coCo === false,
    JSON.stringify({ ktcCamBienNhiet, ktcDayDien }),
  );

  // 15d. Tầng 2 AGV CXS-35kg: timTienLeTraiChieuNhomCanhTranh + buildDeclarationOptions chặn ruiRo THAP và đưa 87046029 lên đầu nhóm KHAC
  const hangAgv = {
    tenHang: 'Xe tự hành AGV dùng pin, dạng thùng, dùng trong nhà xưởng, không có cơ cấu nâng hàng, không có buồng lái và chỗ ngồi, tốc độ tối đa 2.4 km/h, model CXS-35kg',
    moTa: 'Xe tự hành AGV dùng pin, dạng thùng, dùng trong nhà xưởng, không có cơ cấu nâng hàng, không có buồng lái và chỗ ngồi, tốc độ tối đa 2.4 km/h, model CXS-35kg',
  };
  const ctAgv = ktc.timTienLeTraiChieuNhomCanhTranh('87091100', hangAgv, ['87091100', '84287000', '87168090']);
  const tb8704 = (ctAgv.nhomCanhTranh?.[0]?.tienLe || []).map((t) => t.soHieu);
  const ctRobotGh = ktc.timTienLeTraiChieuNhomCanhTranh(
    '87091100',
    {
      tenHang: 'Robot giao hàng tự hành Go Futher AI JUEDI3000 vận chuyển hàng hóa trong phạm vi hẹp',
      moTa: 'Robot giao hàng tự hành Go Futher AI JUEDI3000 vận chuyển hàng hóa trong phạm vi hẹp công viên trường học nhà máy',
    },
    ['87091100'],
  );
  const tbRobot8704 = (ctRobotGh.nhomCanhTranh?.[0]?.tienLe || []).map((t) => t.soHieu);
  check(
    '#3143 Tầng 2 timTienLeTraiChieuNhomCanhTranh(AGV CXS-35kg, 87091100): bắt 87046029 qua 23956/TB-CHQ (thay 4967), không kéo 19554/xe sân golf khi tên không khớp; riêng Robot giao hàng tự hành vẫn khớp 19554/CHQ-NVTHQ',
    ctAgv.coTraiChieu === true
      && ctAgv.nhomCanhTranh?.[0]?.hs === '87046029'
      && ctAgv.nhomCanhTranh?.[0]?.loaiTruSoTay === true
      && ctAgv.nhomCanhTranh?.[0]?.cungNhom === false
      && tb8704.includes('23956/TB-CHQ')
      && !tb8704.includes('19554/CHQ-NVTHQ')
      && !['22499/TB-CHQ', '25123/TB-CHQ', '25124/TB-CHQ'].some((n) => tb8704.includes(n))
      && !ctAgv.nhomCanhTranh.some((x) => x.hs === '84287000')
      && ctAgv.tienLeBiThay.some((b) => b.soHieuCu === '4967/TB-TCHQ' && b.soHieuMoi === '23956/TB-CHQ')
      && tbRobot8704.includes('19554/CHQ-NVTHQ'),
    JSON.stringify({ ctAgv, tbRobot8704 }),
  );
  const hs0402 = lastOf('0402');
  const moRong0402Khop = ktc.moRongMaCanhTranh(hs0402, {
    tenHang: 'Sản phẩm từ sữa thay thế thành phần tự nhiên chất béo butyric bằng chất béo oleic',
    moTa: 'Sản phẩm thu được từ sữa bằng cách thay thế thành phần tự nhiên của sữa bởi chất béo oleic thay cho chất béo butyric',
  });
  const moRong0402KhongKhop = ktc.moRongMaCanhTranh(hs0402, { tenHang: 'sữa bột nguyên kem', moTa: 'sữa bột nguyên kem đóng lon' });
  check(
    '#3143 [P1-1] đọc sổ tay loaiTru qua loadSoTay và chỉ mở rộng đa nhóm sangNhom (0402 -> 1901|2106) khi dieuKien khớp chặt hàng, không mở oan sữa bột nguyên kem',
    moRong0402Khop.some((c) => c.startsWith('1901'))
      && moRong0402Khop.some((c) => c.startsWith('2106'))
      && moRong0402KhongKhop.length === 0,
    JSON.stringify({
      khop: [...new Set(moRong0402Khop.map((c) => c.slice(0, 4)))].sort(),
      khongKhop: [...new Set(moRong0402KhongKhop.map((c) => c.slice(0, 4)))].sort(),
    }),
  );

  const optsAgv = buildDeclarationOptions({
    top: { hs: '87091100', confidence: 88, reason: 'Xe vận chuyển tự hành trong nhà xưởng không lắp cơ cấu nâng' },
    results: [
      { hs: '87091100', confidence: 88, reason: 'Xe vận chuyển tự hành trong nhà xưởng' },
      { hs: '87091900', confidence: null, reason: 'Loại không chạy điện cùng nhóm', source: 'engine-loop:alt' },
      { hs: '84287000', confidence: null, reason: 'Robot xếp dỡ nhóm 8428', source: 'engine-loop:alt' },
    ],
    dossier: { product: { nameVi: hangAgv.tenHang, form: 'hoàn chỉnh' }, decision: 'CHOT', alternatives: [] },
    review: { needed: false, reasons: [] },
    ruiRoOverride: 'THAP',
  });
  const opt8704 = optsAgv.find((x) => x.hs === '87046029');
  check(
    '#3143 buildDeclarationOptions(AGV CXS-35kg): khóa ruiRo !== THAP (kể cả khi ruiRoOverride=THAP), nêu 23956 thay 4967, giữ tiêu chí MT-013 chưa duyệt và giữ 87046029 trong MAX_OPTIONS=4',
    optsAgv[0]?.hs === '87091100'
      && optsAgv[0].ruiRo === 'VUA'
      && /23956\/TB-CHQ/.test(optsAgv[0].ruiRoVi || '')
      && /4967\/TB-TCHQ/.test(optsAgv[0].ruiRoVi || '')
      && Boolean(opt8704)
      && opt8704.kind === 'KHAC'
      && /23956\/TB-CHQ/.test(opt8704.canCuVi || '')
      && /chưa duyệt/i.test(opt8704.dieuKienVi || '')
      && /8428\.70\.00/.test(opt8704.dieuKienVi || '')
      && /8704\.60\.29/.test(opt8704.dieuKienVi || '')
      && /8709\.11\/19/.test(opt8704.dieuKienVi || '')
      && /nhà xưởng/.test(opt8704.dieuKienVi || '')
      && /sân golf|công cộng/.test(opt8704.dieuKienVi || ''),
    JSON.stringify({ o0: optsAgv[0], opt8704, all: kinds(optsAgv) }),
  );

  // 15e. alternativeOptions nhận diện kiem-truoc-chot:tien-le-canh-tranh + antiPatternWarnings khóa ruiRo !== THAP
  const optsAltCt = buildDeclarationOptions({
    top: { hs: '83059010', confidence: 90, reason: 'Kẹp giấy văn phòng' },
    results: [
      { hs: '83059010', confidence: 90, reason: 'Kẹp giấy văn phòng' },
      { hs: '73269099', reason: 'Tiền lệ nhóm cạnh tranh giả lập', source: 'kiem-truoc-chot:tien-le-canh-tranh', tieuChiPhanBietVi: 'Tiêu chí phân biệt riêng từ tiền lệ cạnh tranh.' },
    ],
    dossier: { product: { nameVi: 'Kẹp giấy văn phòng bằng thép', form: 'hoàn chỉnh' }, decision: 'CHOT', alternatives: [] },
    antiPatternWarnings: [{ id: 'TIEN_LE_NHOM_CANH_TRANH_TRAI_CHIEU', description: 'Có tiền lệ trái chiều' }],
  });
  const oAltCt = optsAltCt.find((x) => x.hs === '73269099');
  check(
    '#3143 alternativeOptions + antiPatternWarnings: nhận nhãn tiền lệ nhóm cạnh tranh trái chiều, truyền tieuChiPhanBietVi và chặn ruiRo THAP',
    optsAltCt[0]?.ruiRo === 'VUA'
      && Boolean(oAltCt)
      && /tiền lệ nhóm cạnh tranh trái chiều/.test(oAltCt.canCuVi || '')
      && oAltCt.dieuKienVi === 'Tiêu chí phân biệt riêng từ tiền lệ cạnh tranh.',
    JSON.stringify({ o0: optsAltCt[0], oAltCt }),
  );

  // 15f. Ca âm tính: không báo oan khi đã chọn 87046029, hàng lạc đề 85177999, kẹp giấy 83059010, và 4 ca ngược IC 7961135222
  const ctAgvDaDung = ktc.timTienLeTraiChieuNhomCanhTranh('87046029', hangAgv, ['87046029', '87091100']);
  const ct8517LacDe = ktc.timTienLeTraiChieuNhomCanhTranh('85177999', { tenHang: 'Vỏ hộp chia tín hiệu ăng ten trạm gốc', moTa: 'Vỏ hộp chia tín hiệu ăng ten trạm gốc mạng di động' }, ['85177999']);
  const ctKepGiay = ktc.timTienLeTraiChieuNhomCanhTranh('83059010', { tenHang: 'Kẹp giấy văn phòng bằng thép', moTa: 'Kẹp giấy văn phòng bằng thép dài 28mm' }, ['83059010']);
  check(
    '#3143 ca âm tính chống báo oan: đã chọn 87046029, hàng lạc đề dưới 85177999 (có TB thay thế khung điện thoại), và kẹp giấy 83059010 đều trả coTraiChieu=false',
    ctAgvDaDung.coTraiChieu === false
      && ct8517LacDe.coTraiChieu === false
      && ctKepGiay.coTraiChieu === false,
    JSON.stringify({ ctAgvDaDung, ct8517LacDe, ctKepGiay }),
  );
  const caNguocTang2 = [
    { ten: 'Ống dẫn dầu khí không nối', hs: '73041900', maNhieu: '73063099' },
    { ten: 'Tấm xi măng sợi xenlulo', hs: '68118220', maNhieu: '68159900' },
    { ten: 'Cáp dự ứng lực', hs: '73121091', maNhieu: '72171039' },
    { ten: 'Màng BOPP', hs: '39202010', maNhieu: '39199092' },
  ];
  const ketQuaNguocTang2 = caNguocTang2.map(({ ten, hs, maNhieu }) => {
    const ct = ktc.timTienLeTraiChieuNhomCanhTranh(hs, { tenHang: ten, moTa: ten }, [hs]);
    const opts = buildDeclarationOptions({
      top: { hs, confidence: 90, reason: ten },
      results: [{ hs, confidence: 90, reason: ten }],
      dossier: { product: { nameVi: ten, form: 'hoàn chỉnh' }, decision: 'CHOT', alternatives: [] },
      review: { needed: false, reasons: [] },
    });
    return {
      ten,
      hs,
      coTraiChieu: ct.coTraiChieu,
      hasMaNhieu: opts.some((o) => o.hs === maNhieu),
      optCodes: opts.map((o) => o.hs),
    };
  });
  check(
    '#3143 4 ca ngược IC 7961135222 (73041900, 68118220, 73121091, 39202010): không gọi thông báo khác hàng là trái chiều và không thêm mã nhiễu',
    ketQuaNguocTang2.every((r) => r.coTraiChieu === false && r.hasMaNhieu === false),
    JSON.stringify(ketQuaNguocTang2),
  );
  // 15g. [P1-2] Mã thay thế CÙNG nhóm 4 số (85177999 -> 85177921, 18172 -> 19758): kind=CUNG_NHOM, đứng đầu sameGroup, không in "nhóm 8517 với nhóm 8517"
  const hangKhung8517 = 'Khung điện thoại bằng nhôm hợp kim dùng cho điện thoại di động';
  const optsKhung8517 = buildDeclarationOptions({
    top: { hs: '85177999', confidence: 88, reason: 'Bộ phận khác của thiết bị điện thoại' },
    results: [
      { hs: '85177999', confidence: 88, reason: 'Bộ phận khác của thiết bị điện thoại' },
      { hs: '85177991', confidence: null, reason: 'Dòng cùng nhóm khác AI cân nhắc trước', source: 'engine-loop:alt' },
      { hs: '85177921', confidence: null, reason: 'AI loại nhầm dòng cùng nhóm', source: 'engine-loop:alt' },
    ],
    dossier: { product: { nameVi: hangKhung8517, form: 'bộ phận' }, decision: 'CHOT', alternatives: [] },
    review: { needed: false, reasons: [] },
    ruiRoOverride: 'THAP',
  });
  const opt21 = optsKhung8517.find((x) => x.hs === '85177921');
  check(
    '#3143 [P1-2] cặp thay thế cùng nhóm 85177999 -> 85177921: kind=CUNG_NHOM, đứng đầu sameGroup, giữ 19758 thay 18172, không lặp "nhóm 8517 với nhóm 8517" hay "nhóm cạnh tranh"',
    optsKhung8517[0]?.hs === '85177999'
      && optsKhung8517[0].ruiRo === 'VUA'
      && /19758\/TB-CHQ/.test(optsKhung8517[0].ruiRoVi || '')
      && !/nhóm cạnh tranh/.test(optsKhung8517[0].ruiRoVi || '')
      && optsKhung8517[1]?.hs === '85177921'
      && opt21?.kind === 'CUNG_NHOM'
      && /19758\/TB-CHQ \(thay 18172\/TB-CHQ\)/.test(opt21.canCuVi || '')
      && !/nhóm 8517 với nhóm 8517/.test(opt21.dieuKienVi || '')
      && !/nhóm cạnh tranh/.test(`${opt21.canCuVi || ''} ${opt21.ruiRoVi || ''}`),
    JSON.stringify({ o0: optsKhung8517[0], opt21, all: kinds(optsKhung8517) }),
  );

  // 15h. [P2-1] Nhiều TB cũ cùng trỏ về 1 maMoi (19053220 -> 18069090: 3682..3675 -> 2090..2094): giữ đủ ánh xạ (thay ...) cho từng TB
  const hangKeo = 'Kẹo sô cô la có nhân Ferrero Rocher dạng khối cầu gồm lớp bánh xốp ở giữa và lớp kem sô cô la';
  const optsKeo = buildDeclarationOptions({
    top: { hs: '19053220', confidence: 85, reason: 'Bánh xốp phủ sô cô la' },
    results: [{ hs: '19053220', confidence: 85, reason: 'Bánh xốp phủ sô cô la' }],
    dossier: { product: { nameVi: hangKeo, form: 'hoàn chỉnh' }, decision: 'CHOT', alternatives: [] },
    review: { needed: false, reasons: [] },
  });
  const opt1806 = optsKeo.find((x) => x.hs === '18069090');
  const capKeo = [
    ['2090/TB-TCHQ', '3682/TB-TCHQ'],
    ['2091/TB-TCHQ', '3678/TB-TCHQ'],
    ['2092/TB-TCHQ', '3677/TB-TCHQ'],
    ['2093/TB-TCHQ', '3676/TB-TCHQ'],
    ['2094/TB-TCHQ', '3675/TB-TCHQ'],
  ];
  check(
    '#3143 [P2-1] nhiều TB cũ trỏ về cùng maMoi (19053220 -> 18069090): giữ đủ cả 5 cặp (thay 3682..3675) trên ruiRoVi và canCuVi',
    optsKeo[0]?.ruiRo === 'VUA'
      && Boolean(opt1806)
      && capKeo.every(([moi, cu]) => (optsKeo[0].ruiRoVi || '').includes(`${moi} (thay ${cu})`) && (opt1806.canCuVi || '').includes(`${moi} (thay ${cu})`)),
    JSON.stringify({ ruiRoVi: optsKeo[0]?.ruiRoVi, canCuVi: opt1806?.canCuVi }),
  );
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
