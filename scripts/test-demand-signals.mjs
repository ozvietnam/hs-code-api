// Test nhu cầu từ hàng thật (lib/demand-signals.js, GET /api/demand) — CEO 05/10/2026.
// Riêng tư: bản công khai KHÔNG có số lượng / tên hàng / link / khách.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);
process.env.HS_ACCESS_LOG = '0';
console.error = () => {};
const { signalsFromSheet, recordSignals, aggregateDemand, readSignals } = require('../lib/demand-signals');
const { dataPath } = require('../lib/data-paths');
const { renderIssue } = await import('./demand-issue.mjs');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

const SHEET = {
  hsCode: '85366932',
  heading: { code: '8536', titleVi: 'Thiết bị đóng cắt', template: 'switchgear' },
  fields: [{ key: 'brand', status: 'HAVE', valueVi: 'Marc Lichte', source: 'SITE', method: 'LLM' }],
  missing: [{ key: 'dimensions', status: 'MISSING' }],
  trademark: { brand: 'Marc Lichte', brandStatus: 'BRANDED', risk: null, counterfeitSignals: [{ term: '同款', labelVi: 'x' }] },
};
const MAPPED = {
  policyLevel: 'INFO',
  policyLines: [{ text: 'Hàng hóa … cư dân biên giới (42/2019/TT-BCT & 34/2025/TT-BCT )', level: 'INFO' }],
  hsListings: [{ soHieu: '34/2025/TT-BCT' }],
};
const SPECS = [
  { key: '材质', value: '锡磷青铜' }, // từ điển hiểu
  { key: '插孔间距', value: '大间距' }, // chưa hiểu
  { key: '同城服务', value: '送货上门' }, // nhiễu bán hàng
  { key: '已选规格(Phân loại)', value: 'x' },
];

const sig = signalsFromSheet({ sheet: SHEET, mapped: MAPPED, specsZh: SPECS });
const types = sig.map((s) => s.t);
check('KTCN_2026: mã chưa có trong danh mục 2026 → tín hiệu kèm văn bản đang dẫn', sig.some((s) => s.t === 'KTCN_2026' && s.k === '85366932' && s.m.docs.includes('42/2019/TT-BCT')), JSON.stringify(sig));
check('nhãn hiệu chưa theo dõi', sig.some((s) => s.t === 'BRAND_UNLISTED' && s.k === 'Marc Lichte' && s.m.heading === '8536'));
check('chữ gợi hàng nhái', types.includes('COUNTERFEIT_TERM'));
check('ô thiếu theo nhóm', sig.some((s) => s.t === 'FIELD_MISSING' && s.k === '8536:dimensions'));
check('nhãn Trung chưa hiểu: chỉ 插孔间距 (bỏ nhãn đã hiểu, nhiễu bán hàng, nhãn noise-labels-zh 地市/省份, biến thể)', (() => {
  const sNoise = signalsFromSheet({
    sheet: SHEET,
    mapped: MAPPED,
    specsZh: [...SPECS, { key: '地市', value: '金华' }, { key: '省份', value: '浙江' }],
  });
  return sNoise.filter((s) => s.t === 'ZH_LABEL_UNMAPPED').map((s) => s.k).join() === '插孔间距';
})(), JSON.stringify(sig.filter((s) => s.t === 'ZH_LABEL_UNMAPPED')));
check('có template nhóm → không báo thiếu template', !types.includes('NO_HEADING_TEMPLATE'));
check('đã có bảng KTCN 2026 cho mã → không báo', !signalsFromSheet({ sheet: SHEET, mapped: { ...MAPPED, hsListings: [{ soHieu: '36/2026/TT-BKHCN' }] } }).some((s) => s.t === 'KTCN_2026'));
check('không mã HS → không tín hiệu', signalsFromSheet({ sheet: { ...SHEET, hsCode: null } }).length === 0);
check('nhãn đã có rủi ro trong watchlist → không báo "chưa theo dõi"', !signalsFromSheet({ sheet: { ...SHEET, trademark: { ...SHEET.trademark, risk: { matched: true } } }, mapped: MAPPED }).some((s) => s.t === 'BRAND_UNLISTED'));

check('无品牌 không phải "nhãn chỉ có chữ Hán"', !signalsFromSheet({ sheet: { ...SHEET, fields: [{ key: 'brand', status: 'UNTRANSLATED', valueZh: '无品牌' }] }, mapped: MAPPED }).some((s) => s.t === 'BRAND_HAN_ONLY'));
for (const genZh of ['中性', '中性包装', '无商标', '白牌', '自主品牌']) {
  const sigGen = signalsFromSheet({
    sheet: {
      ...SHEET,
      fields: [{ key: 'brand', status: 'UNTRANSLATED', valueZh: genZh, source: 'SITE', method: 'EXTRACT' }],
      trademark: { brand: genZh, brandStatus: 'BRANDED', risk: null },
    },
    mapped: MAPPED,
  });
  check(`#141 "${genZh}" không phát BRAND_UNLISTED và BRAND_HAN_ONLY`,
    !sigGen.some((s) => s.t === 'BRAND_UNLISTED' || s.t === 'BRAND_HAN_ONLY'), JSON.stringify(sigGen));
}
for (const realZh of ['侨柠', '无印良品']) {
  const sigReal = signalsFromSheet({
    sheet: {
      ...SHEET,
      fields: [{ key: 'brand', status: 'UNTRANSLATED', valueZh: realZh, source: 'SITE', method: 'EXTRACT' }],
      trademark: { brand: realZh, brandStatus: 'BRANDED', risk: null },
    },
    mapped: MAPPED,
  });
  check(`#141 nhãn Hán thật "${realZh}" vẫn phát đủ BRAND_UNLISTED và BRAND_HAN_ONLY`,
    sigReal.some((s) => s.t === 'BRAND_UNLISTED' && s.k === realZh)
    && sigReal.some((s) => s.t === 'BRAND_HAN_ONLY' && s.k === realZh), JSON.stringify(sigReal));
}
const { extractSpecs } = require('../lib/extract-specs');
const ex = await extractSpecs({ specsZh: [{ key: '品牌', value: '无品牌' }] }, { llm: async () => ({ json: { attributes: [] } }) });
check('无品牌 → "không nhãn hiệu" (tất định)', ex.attributes.find((a) => a.key === 'brand')?.valueVi === 'không nhãn hiệu', JSON.stringify(ex.attributes));

check('nhãn khách/NV tự gõ (supplement) KHÔNG thành tín hiệu công khai', !signalsFromSheet({ sheet: { ...SHEET, fields: [{ key: 'brand', status: 'HAVE', valueVi: 'Nguyễn Văn A 0912345678', source: 'CUSTOMER', method: 'SUPPLEMENT' }], trademark: { ...SHEET.trademark, brand: 'Nguyễn Văn A 0912345678' } }, mapped: MAPPED }).some((s) => s.t === 'BRAND_UNLISTED'));

// Ghi + gom: 5 lần mã 85366932 → Cao; 1 lần mã khác → Thấp; tín hiệu quá 90 ngày bị bỏ
fs.rmSync(dataPath('demand-signals.jsonl'), { force: true });
for (let i = 0; i < 5; i += 1) recordSignals(sig, '2026-10-05');
recordSignals([{ t: 'KTCN_2026', k: '85182990', m: { policyLevel: 'BLOCKING', docs: [] } }], '2026-10-04');
recordSignals([{ t: 'KTCN_2026', k: '61091000', m: {} }], '2026-01-01');
check('ghi đúng số dòng', readSignals().length === sig.length * 5 + 2);
const agg = aggregateDemand({ now: '2026-10-05' });
check('mã gặp 5 lần → Cao, đứng trước', agg.ktcn2026[0]?.hs === '85366932' && agg.ktcn2026[0].priority === 'Cao', JSON.stringify(agg.ktcn2026));
check('mã gặp 1 lần → Thấp', agg.ktcn2026.find((x) => x.hs === '85182990')?.priority === 'Thấp');
check('tín hiệu ngoài 90 ngày bị bỏ', !agg.ktcn2026.some((x) => x.hs === '61091000'));
check('nhãn hiệu kèm nhóm', agg.brands[0]?.brand === 'Marc Lichte' && agg.brands[0].headings.includes('8536'));
const pub = JSON.stringify(agg);
const ord = aggregateDemand({ now: '2026-10-05', rows: [
  ...Array(3).fill({ d: '2026-10-05', t: 'ZH_LABEL_UNMAPPED', k: 'Z', m: {} }),
  ...Array(4).fill({ d: '2026-10-05', t: 'ZH_LABEL_UNMAPPED', k: 'A', m: {} }),
] }).zhLabels.map((x) => x.label).join();
check('trong cùng mức xếp theo chữ cái (không lộ số lần qua thứ tự)', ord === 'A,Z', ord);
const escMd = (await import('./demand-issue.mjs')).md;
check('issue: thoát markdown + chặn @nhắc tên / link', !/@octocat|\]\(http/.test(escMd('@octocat [x](http://evil)')), escMd('@octocat [x](http://evil)'));
check('ngày gặp làm tròn về thứ Hai của tuần', agg.ktcn2026[0]?.lastSeen === '2026-10-05' && require('../lib/demand-signals').weekOf('2026-10-08') === '2026-10-05');
check('bản công khai KHÔNG có số lượng', !/"(n|count|so_lan|soLan)"\s*:/.test(pub), pub.slice(0, 300));

// HTTP công khai qua /api/dataset?resource=demand (không token)
const handler = require('../api/dataset.js');
const res = { _s: 0, _j: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
await handler({ method: 'GET', url: '/api/demand', query: { resource: 'demand' }, headers: {} }, res);
check('GET /api/demand công khai (không token) → 200', res._s === 200 && Array.isArray(res._j?.ktcn2026), String(res._s));

// Nội dung issue
const md = renderIssue(agg);
check('issue có nhãn hiệu + ô thiếu + nhãn Trung + trỏ KTCN sang oz-wiki', md.includes('Marc Lichte') && md.includes('8536') && md.includes('插孔间距') && md.includes('oz-wiki-plhq'));
check('issue không lộ số lượng', !/\b5 lần\b|count/i.test(md));

// Bot chỉ được ghi đè thẻ mang ĐÚNG tên tự động, không phải mọi thẻ có nhãn (#3207 mất thân ngày 22/12/2026).
const wf = fs.readFileSync(new URL('../.github/workflows/demand-issue.yml', import.meta.url), 'utf8');
const dongTimThe = wf.split('\n').find((l) => l.includes('NUM=$(gh issue list')) || '';
check('bot tìm thẻ theo đúng tên, không lấy thẻ mới nhất có nhãn', dongTimThe.includes('select(.title ==') && dongTimThe.includes('$TITLE'), dongTimThe);

// #141 lọc nhu cầu đã xử lý trong aggregateDemand: nhóm đã có template (8311/6905/8536), nhãn đã có từ điển/rác (材质/地市/省份/包装), nhãn hiệu đã trong watchlist/nhãn chung tự biến mất; mục còn thiếu thật vẫn giữ.
const aggFiltered = aggregateDemand({
  now: '2026-12-28',
  rows: [
    { d: '2026-12-21', t: 'NO_HEADING_TEMPLATE', k: '8311', m: {} },
    { d: '2026-10-19', t: 'NO_HEADING_TEMPLATE', k: '6905', m: {} },
    { d: '2026-12-20', t: 'NO_HEADING_TEMPLATE', k: '1801', m: {} },
    { d: '2026-12-21', t: 'ZH_LABEL_UNMAPPED', k: '地市', m: {} },
    { d: '2026-12-21', t: 'ZH_LABEL_UNMAPPED', k: '省份', m: {} },
    { d: '2026-11-09', t: 'ZH_LABEL_UNMAPPED', k: '材质', m: {} },
    { d: '2026-11-09', t: 'ZH_LABEL_UNMAPPED', k: '插孔间距', m: {} },
    { d: '2026-11-09', t: 'LABEL_UNKNOWN', k: '包装', m: { heading: '9004' } },
    { d: '2026-11-30', t: 'LABEL_UNKNOWN', k: '颜色分类', m: { heading: '9004' } },
    { d: '2026-11-30', t: 'LABEL_UNKNOWN', k: '颜色分类', m: { heading: '8536' } },
    { d: '2026-11-02', t: 'LABEL_UNKNOWN', k: '眼镜结构', m: { heading: '9004' } },
    { d: '2026-12-20', t: 'BRAND_UNLISTED', k: 'Nike', m: { heading: '6404' } },
    { d: '2026-12-20', t: 'BRAND_UNLISTED', k: 'Marc Lichte', m: { heading: '8536' } },
    { d: '2026-12-20', t: 'BRAND_HAN_ONLY', k: '无品牌', m: { heading: '9004' } },
    { d: '2026-12-20', t: 'BRAND_HAN_ONLY', k: '上力', m: { heading: '8311' } },
  ],
});
check('#141 aggregateDemand ẩn NO_HEADING_TEMPLATE đã có template (8311, 6905), giữ nhóm thiếu thật (1801)',
  !aggFiltered.noHeadingTemplate.some((x) => x.heading === '8311' || x.heading === '6905')
    && aggFiltered.noHeadingTemplate.some((x) => x.heading === '1801'),
  JSON.stringify(aggFiltered.noHeadingTemplate));
check('#141 aggregateDemand ẩn ZH_LABEL_UNMAPPED đã map/rác (地市, 省份, 材质), giữ nhãn thật chưa map (插孔间距)',
  !aggFiltered.zhLabels.some((x) => ['地市', '省份', '材质'].includes(x.label))
    && aggFiltered.zhLabels.some((x) => x.label === '插孔间距'),
  JSON.stringify(aggFiltered.zhLabels));
const mauSacUnknown = aggFiltered.unknownLabels.find((x) => x.label === '颜色分类');
check('#141 aggregateDemand lọc LABEL_UNKNOWN đã vào noise (包装) và bỏ heading đã giữ qua lexicon (9004), giữ heading thiếu (8536) & nhãn chưa xử lý (眼镜结构)',
  !aggFiltered.unknownLabels.some((x) => x.label === '包装')
    && JSON.stringify(mauSacUnknown?.headings) === JSON.stringify(['8536'])
    && aggFiltered.unknownLabels.some((x) => x.label === '眼镜结构'),
  JSON.stringify(aggFiltered.unknownLabels));
check('#141 aggregateDemand ẩn BRAND_UNLISTED đã vào watchlist (Nike) và BRAND_HAN_ONLY nhãn chung (无品牌), giữ nhãn mới (Marc Lichte, 上力)',
  !aggFiltered.brands.some((x) => x.brand === 'Nike')
    && aggFiltered.brands.some((x) => x.brand === 'Marc Lichte')
    && !aggFiltered.brandsHanOnly.some((x) => x.brandZh === '无品牌')
    && aggFiltered.brandsHanOnly.some((x) => x.brandZh === '上力'),
  JSON.stringify({ brands: aggFiltered.brands, brandsHanOnly: aggFiltered.brandsHanOnly }));

fs.rmSync(dataPath('demand-signals.jsonl'), { force: true });
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
