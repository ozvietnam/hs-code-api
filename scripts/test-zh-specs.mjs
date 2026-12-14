// Test kế hoạch OZSource H2 + H3 + H6: từ điển thông số tiếng Trung, danh sách còn thiếu theo
// nhóm 4 số, hai resource công khai declaration_fields / attribute_synonyms.
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'zh-test-token';
process.env.HS_ACCESS_LOG = '0';

const { pairsFromText, extractZhSpecs, keysForLabel } = require('../lib/zh-specs.js');
const { missingChapterAttrs } = require('../lib/attributes.js');
const { declarationFields, missingStructured } = require('../lib/declaration-fields.js');
const dataset = require('../api/dataset.js');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

// H2 — từ điển
check('材质 → material', keysForLabel('材质').includes('material'));
check('nhãn dài chứa nhãn từ điển: 产品额定功率 → power', keysForLabel('产品额定功率').includes('power'), JSON.stringify(keysForLabel('产品额定功率')));
check('容量 mơ hồ → cả volumeMl và storageCapacity', ['volumeMl', 'storageCapacity'].every((k) => keysForLabel('容量').includes(k)));
const pairs = pairsFromText('品牌：美的 型号：MJ-123 额定功率：1500W 额定电压：220V 材质：304不锈钢');
check('tách 5 cặp nhãn:giá trị trên một dòng', pairs.length === 5 && pairs[4].value === '304不锈钢', JSON.stringify(pairs));
check('tách theo dòng + dấu ；', pairsFromText('材质: ABS+PC\n尺寸：30*20*10cm\n容量：1.5L；颜色:白色').length === 4);
const ex = extractZhSpecs({
  specs: [{ key: '材质', value: '304不锈钢' }],
  texts: [{ url: 'https://img/1.jpg', text: '额定功率：1500W\n额定电压：220V~50Hz' }],
});
const power = ex.find((r) => r.key === 'power');
check('chữ OCR → power có bằng chứng ảnh', power?.value === '1500W' && power.evidence.source === 'IMAGE_OCR' && power.evidence.imageUrl === 'https://img/1.jpg', JSON.stringify(power));
check('thông số trang → material nguồn SITE', ex.find((r) => r.key === 'material')?.evidence.source === 'SITE');
check('missingChapterAttrs: có 材质 thì không đòi "chất liệu"',
  !missingChapterAttrs(['material', 'power'], { tenHang: 'nồi', specs: '材质：304不锈钢 功率：800W' }).length);
check('missingChapterAttrs: không có thông số thì vẫn đòi',
  missingChapterAttrs(['material'], { tenHang: 'nồi' }).length === 1);

// H3 — còn thiếu theo nhóm 4 số
const ssd = missingStructured('84717020', { tenHang: 'Ổ cứng SSD 1.92TB SATA', specs: '型号：PM883 容量：1.92TB' });
check('SSD không bị đòi điện áp, công suất, CPU, RAM', !ssd.some((m) => ['voltage', 'power', 'cpuModel', 'ramCapacity'].includes(m.key)), JSON.stringify(ssd.map((m) => m.key)));
const pump = missingStructured('8413', { tenHang: 'Máy bơm nước', specs: '额定功率：750W 额定电压：220V' });
check('máy bơm: có công suất/điện áp tiếng Trung → không đòi lại', !pump.some((m) => ['power', 'voltage'].includes(m.key)), JSON.stringify(pump.map((m) => m.key)));
check('mỗi trường thiếu có câu hỏi VI và ZH', pump.every((m) => m.questionVi && m.heading === '8413') && pump.some((m) => /请问/.test(m.questionZh || '')));

// H6 — resource công khai, không cần token
async function get(query) {
  const res = { _s: 0, _j: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await dataset({ method: 'GET', url: '/api/dataset', query, headers: {} }, res);
  return res;
}
const df = await get({ resource: 'declaration_fields', hs: '8471' });
check('declaration_fields công khai: 8471 có cpuModel bắt buộc', df._s === 200 && df._j.fields.some((f) => f.key === 'cpuModel' && f.required), `${df._s} ${JSON.stringify(df._j).slice(0, 120)}`);
const dfBad = await get({ resource: 'declaration_fields', hs: '84' });
check('declaration_fields: mã < 4 số → 400', dfBad._s === 400);
const syn = await get({ resource: 'attribute_synonyms' });
check('attribute_synonyms công khai, có license', syn._s === 200 && syn._j.total > 50 && /CC BY/.test(syn._j.license), `${syn._s}`);
check('declarationFields 4 số không gắn hsCode 8 số', declarationFields('8413')?.hsCode === null);

// ── #141 (2026-12-13): Bất biến từ điển đồng nghĩa ZH + bộ lọc nhãn rác + đo kiểm thực tế ──
{
  const fs = require('fs');
  const path = require('path');
  const { isNoiseLabel, filterSources } = require('../lib/source-filter.js');
  const { lexiconFor, labelKept } = require('../lib/heading-lexicon.js');
  const { extractSpecs } = require('../lib/extract-specs.js');
  const { buildDeclarationSheet } = require('../lib/declaration-sheet.js');
  const llmTier = require('../lib/llm-tier.js');

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const synDict = JSON.parse(fs.readFileSync(path.join(root, 'data', 'attribute-synonyms-zh.json'), 'utf8'));
  const noiseDict = JSON.parse(fs.readFileSync(path.join(root, 'data', 'noise-labels-zh.json'), 'utf8'));
  const chapDict = JSON.parse(fs.readFileSync(path.join(root, 'data', 'chapter-declaration-fields.json'), 'utf8'));
  const chapFields = chapDict.fields || {};

  const normZh = (s) => String(s || '').replace(/[\s　]/g, '').replace(/[（]/g, '(').replace(/[）]/g, ')').trim().toLowerCase();

  // Bất biến 1: Mọi khóa trong attribute-synonyms-zh#keys thuộc chapter-declaration-fields#fields
  // (ngoại trừ đúng 5 khóa ECUS/kiện/xuất xứ cố định đã định nghĩa trong heading-lexicon / declaration-sheet),
  // và phủ trọn 102/102 khóa của chapter-declaration-fields (0 khóa thiếu).
  const EXTRA_ECUS_KEYS = new Set(['netWeight', 'origin', 'packageDimensions', 'packageWeight', 'packageVolume']);
  const chapKeys = Object.keys(chapFields);
  const synKeys = Object.keys(synDict.keys || {});
  const badKeys = synKeys.filter((k) => !chapFields[k] && !EXTRA_ECUS_KEYS.has(k));
  const missingChapKeys = chapKeys.filter((k) => !(synDict.keys || {})[k]);
  check('bất biến 1a: mọi khóa attribute-synonyms-zh đều thuộc chapter-declaration-fields hoặc 5 khóa ECUS/kiện/xuất xứ cố định',
    badKeys.length === 0 && synKeys.length >= 107, JSON.stringify({ badKeys, count: synKeys.length }));
  check('bất biến 1b: phủ trọn 102/102 khóa của chapter-declaration-fields trong attribute-synonyms-zh (0 khóa thiếu)',
    chapKeys.length === 102 && missingChapKeys.length === 0 && synKeys.length === chapKeys.length + EXTRA_ECUS_KEYS.size,
    JSON.stringify({ chapCount: chapKeys.length, synCount: synKeys.length, missingChapKeys }));

  // Bất biến 2: 0 nhãn trùng nội bộ trong cùng 1 khóa và 0 xung đột chéo mới giữa 2 khóa khác nhau
  // (chỉ giữ đúng 9 nhãn đa nghĩa có chủ đích sẵn có trong lib/zh-specs.js, gồm 输入电压 và 输出电压).
  const INTENTIONAL_AMBIGUOUS = new Set(['容量', '功能', '主要功能', '镜片材质', '电池类型', '剂型', '适用对象', '输入电压', '输出电压']);
  const withinKeyDups = [];
  const labelOwners = new Map();
  for (const [k, def] of Object.entries(synDict.keys || {})) {
    const localSeen = new Set();
    for (const z of def.zh || []) {
      const n = normZh(z);
      if (localSeen.has(n)) withinKeyDups.push(`${k}:${z}`);
      localSeen.add(n);
      if (!labelOwners.has(n)) labelOwners.set(n, []);
      labelOwners.get(n).push({ key: k, raw: z });
    }
  }
  const unexpectedCrossKey = [...labelOwners.entries()]
    .filter(([n, owners]) => owners.length > 1 && !INTENTIONAL_AMBIGUOUS.has(n))
    .map(([n, owners]) => ({ label: n, keys: owners.map((o) => o.key) }));
  check('bất biến 2a: 0 nhãn ZH trùng lặp nội bộ trong cùng một khóa', withinKeyDups.length === 0, JSON.stringify(withinKeyDups));
  check('bất biến 2b: 0 nhãn ZH xung đột chéo ngoài 9 nhãn đa nghĩa có chủ đích', unexpectedCrossKey.length === 0, JSON.stringify(unexpectedCrossKey));

  // Bất biến 3: Giao rỗng hoàn toàn giữa noise-labels-zh và attribute-synonyms-zh (cả gốc lẫn chuẩn hóa),
  // và lib/source-filter.js KHÔNG lọc nhầm bất kỳ nhãn thật nào trong attribute-synonyms-zh.
  const noiseNormSet = new Set(Object.keys(noiseDict.labels || {}).map(normZh));
  const noiseRawSet = new Set(Object.keys(noiseDict.labels || {}));
  const rawOverlap = [];
  const normOverlap = [];
  const swallowedByFilter = [];
  for (const [k, def] of Object.entries(synDict.keys || {})) {
    for (const z of def.zh || []) {
      if (noiseRawSet.has(z)) rawOverlap.push(`${k}:${z}`);
      if (noiseNormSet.has(normZh(z))) normOverlap.push(`${k}:${z}`);
      if (isNoiseLabel(z)) swallowedByFilter.push(`${k}:${z}`);
    }
  }
  check('bất biến 3a: noise-labels-zh giao rỗng attribute-synonyms-zh (gốc + chuẩn hóa)',
    rawOverlap.length === 0 && normOverlap.length === 0, JSON.stringify({ rawOverlap, normOverlap }));
  check('bất biến 3b: isNoiseLabel không lọc nhầm bất kỳ nhãn thật nào trong attribute-synonyms-zh',
    swallowedByFilter.length === 0, JSON.stringify(swallowedByFilter));

  // 4a. Đo kiểm Trước/Sau trên 8 nhãn kỹ thuật mới từ nhu cầu #141 (ánh xạ 1-đối-1 vào khóa chuẩn thuộc chapter-declaration-fields).
  const NEW_SYN_141 = [
    ['操作方式', 'controlType'],
    ['织法', 'constructionType'],
    ['适合人群', 'targetGroup'],
    ['礼服类型', 'garmentType'],
    ['适用行业', 'application'],
    ['适用车系', 'application'],
    ['适用车型', 'application'],
    ['最大气压', 'pressureRating'],
  ];
  check('#141 nhóm A: 8 nhãn kỹ thuật mới ánh xạ đúng 1-đối-1 vào khóa chuẩn chapter-declaration-fields',
    NEW_SYN_141.every(([lbl, key]) => {
      const ks = keysForLabel(lbl);
      return Boolean(chapFields[key]) && ks.length === 1 && ks[0] === key && !isNoiseLabel(lbl);
    }),
    JSON.stringify(NEW_SYN_141.map(([lbl, key]) => ({ lbl, key, got: keysForLabel(lbl), noise: isNoiseLabel(lbl) }))));

  // 4b. Đo kiểm 16 nhãn rác thuần bán hàng/marketing mới từ #141 bị lọc sạch.
  const NEW_NOISE_141 = [
    '适合季节', '适用节日',
    '主要下游销售地区1', '主要下游销售地区2', '产品质量等级',
    '定制支持', '定制类型', '按关系送礼', '适用送礼关系',
    '风格类型', '流行趋势词', '修饰词', '外贸类型',
    '淘货类别', '风水', '礼盒主题',
  ];
  const lg = lexiconFor(null);
  check('#141 nhóm B: 16 nhãn rác thuần bán hàng mới đều bị isNoiseLabel chặn và không khớp nhầm từ điển',
    NEW_NOISE_141.every((lbl) => isNoiseLabel(lbl) && keysForLabel(lbl).length === 0 && !labelKept(lg, lbl)),
    JSON.stringify(NEW_NOISE_141.filter((lbl) => !isNoiseLabel(lbl) || keysForLabel(lbl).length > 0 || labelKept(lg, lbl))));

  // Bảo vệ chống ép sai nhãn mơ hồ/đa nghĩa và giữ nguyên các nhãn nhạy cảm hải quan/SHTT/đè thông số.
  const KEPT_OUT_141 = [
    '类型', '规格', '眼镜结构', '印刷工艺', '表面工艺', '安全等级',
    '安装方式', '层数', '开合方式', '图案', '透明度', '配件',
    '高度类型', '冷却系统类型', '塑料积木类型', '多米诺类型',
    '港澳台', '最小包装', '套餐类型', '领标', '充电方式', '表盘直径',
  ];
  check('#141 kỷ luật chống ép sai và bảo vệ XNK: 22 nhãn mơ hồ/nhạy cảm hải quan giữ ngoài cả hai từ điển',
    KEPT_OUT_141.every((lbl) => keysForLabel(lbl).length === 0 && !isNoiseLabel(lbl)),
    JSON.stringify(KEPT_OUT_141.filter((lbl) => keysForLabel(lbl).length > 0 || isNoiseLabel(lbl))));
  check('#141 bảo vệ SKU: 已选规格(度数) vẫn ánh xạ về lensPower, không rơi sang dimensions',
    keysForLabel('已选规格(度数)').includes('lensPower') && !keysForLabel('已选规格(度数)').includes('dimensions'));

  // 4c. Đo kiểm Trước/Sau trên missingStructured cho các nhóm thật trong #141 (8456, 6107, 6204).
  const miss8456Before = missingStructured('84561100', { tenHang: 'Máy cắt laser', specsZh: [{ key: '额定功率', value: '1500W' }, { key: '额定电压', value: '220V' }] });
  const miss8456After = missingStructured('84561100', { tenHang: 'Máy cắt laser', specsZh: [{ key: '额定功率', value: '1500W' }, { key: '额定电压', value: '220V' }, { key: '操作方式', value: '数控CNC' }] });
  check('#141 8456: có 操作方式 → hết thiếu controlType (trước 1 → sau 0)',
    miss8456Before.map((m) => m.key).includes('controlType') && miss8456After.length === 0,
    JSON.stringify({ before: miss8456Before.map((m) => m.key), after: miss8456After.map((m) => m.key) }));

  const miss6107Before = missingStructured('61071100', { tenHang: 'Đồ lót', specsZh: [{ key: '面料成分', value: '纯棉' }, { key: '款式', value: '平角' }] });
  const miss6107After = missingStructured('61071100', { tenHang: 'Đồ lót', specsZh: [{ key: '面料成分', value: '纯棉' }, { key: '款式', value: '平角' }, { key: '织法', value: '针织' }, { key: '适合人群', value: '男士' }] });
  check('#141 6107: có 织法 + 适合人群 → hết thiếu constructionType và targetGroup',
    miss6107Before.some((m) => m.key === 'constructionType') && miss6107Before.some((m) => m.key === 'targetGroup') && miss6107After.length === 0,
    JSON.stringify({ before: miss6107Before.map((m) => m.key), after: miss6107After.map((m) => m.key) }));

  const miss6204Before = missingStructured('62044300', { tenHang: 'Trang phục nữ', specsZh: [{ key: '面料成分', value: '聚酯纤维' }, { key: '织法', value: '梭织' }, { key: '适合人群', value: '女士' }] });
  const miss6204After = missingStructured('62044300', { tenHang: 'Trang phục nữ', specsZh: [{ key: '面料成分', value: '聚酯纤维' }, { key: '织法', value: '梭织' }, { key: '适合人群', value: '女士' }, { key: '礼服类型', value: '晚礼服' }] });
  check('#141 6204: có 礼服类型 → hết thiếu garmentType',
    miss6204Before.map((m) => m.key).includes('garmentType') && miss6204After.length === 0,
    JSON.stringify({ before: miss6204Before.map((m) => m.key), after: miss6204After.map((m) => m.key) }));

  // 4d. Đo kiểm source-filter + bảo vệ 4 nhãn nhạy cảm XNK + extractSpecs + declaration-sheet (không gọi mạng).
  const filteredProtect = filterSources({
    hsCode: '84561100',
    specs: [
      { key: '操作方式', value: 'CNC' },
      { key: '适用行业', value: '五金加工' },
      { key: '港澳台', value: '中国台湾' },
      { key: '最小包装', value: '80g/卷' },
      { key: '套餐类型', value: '主机+锂电池+充电器套装' },
      { key: '领标', value: '原厂标' },
      { key: '适合季节', value: '四季' },
      { key: '适用节日', value: '春节' },
      { key: '风格类型', value: '商务通勤' },
      { key: '定制支持', value: '支持来图定制' },
      { key: '外贸类型', value: '出口' },
      { key: '礼盒主题', value: '节日礼盒' },
    ],
    descriptionText: '港澳台：中国台湾\n最小包装：80g/卷\n适合季节：四季',
  });
  check('#141 source-filter: giữ nhãn kỹ thuật + bảo vệ 港澳台/最小包装/套餐类型/领标 (không xóa NOISE), lọc sạch 6 nhãn rác mới',
    filteredProtect.specs.some((s) => s.key === '操作方式')
      && filteredProtect.specs.some((s) => s.key === '适用行业')
      && filteredProtect.specs.some((s) => s.key === '最小包装' && s.value === '80g/卷')
      && ['港澳台', '套餐类型', '领标'].every((z) => filteredProtect.miscLabels.includes(z))
      && ['港澳台', '最小包装', '套餐类型', '领标'].every((z) => !filteredProtect.dropped.some((d) => d.label === z))
      && filteredProtect.desc.includes('港澳台：中国台湾')
      && filteredProtect.desc.includes('最小包装：80g/卷')
      && !filteredProtect.desc.includes('适合季节')
      && ['适合季节', '适用节日', '风格类型', '定制支持', '外贸类型', '礼盒主题'].every((z) => filteredProtect.dropped.some((d) => d.src === 'specs' && d.label === z && d.reason === 'NOISE')),
    JSON.stringify({ kept: filteredProtect.specs.map((s) => s.key), misc: filteredProtect.miscLabels, desc: filteredProtect.desc, dropped: filteredProtect.dropped }));

  const exSpec = await extractSpecs({
    specsZh: [
      { key: '最大气压', value: '0.8MPa' },
      { key: '操作方式', value: 'CNC' },
      { key: '适合季节', value: '四季' },
      { key: '修饰词', value: '爆款推荐' },
    ],
  }, { llm: async () => ({ json: { attributes: [] } }) });
  const exPress = exSpec.attributes.find((a) => a.key === 'pressureRating');
  const exCtrl = exSpec.attributes.find((a) => a.key === 'controlType');
  check('#141 extractSpecs: rút tất định 最大气压 + 操作方式, bỏ nhãn rác thuần marketing, không gọi AI',
    exSpec.llmUsed === false
      && exPress?.valueVi === '0.8MPa'
      && exCtrl?.valueVi === 'CNC'
      && exSpec.filter?.dropped?.some((d) => d.label === '适合季节' && d.reason === 'NOISE')
      && exSpec.filter?.dropped?.some((d) => d.label === '修饰词' && d.reason === 'NOISE'),
    JSON.stringify({ llmUsed: exSpec.llmUsed, attrs: exSpec.attributes, filter: exSpec.filter }));

  const origLlm = llmTier.callLLMJson;
  try {
    llmTier.callLLMJson = async (system, user) => {
      if (system.includes('THÔNG SỐ SẢN PHẨM')) {
        const u = JSON.parse(user);
        const attrs = [];
        if ((u.translate || []).some((t) => t.key === 'application' && t.valueZh === '金属加工')) {
          attrs.push({ key: 'application', valueVi: 'gia công cơ khí kim loại', sourceId: 'specs', evidenceText: '适用行业：金属加工' });
        }
        if ((u.translate || []).some((t) => t.key === 'powerSource' && t.valueZh === '锂电池')) {
          attrs.push({ key: 'powerSource', valueVi: 'pin lithium', sourceId: 'specs', evidenceText: '供电方式：锂电池' });
        }
        return { json: { attributes: attrs }, provider: 'stub', model: 'stub' };
      }
      const u = JSON.parse(user);
      return {
        json: {
          declaration: {
            tenHang: 'Máy cắt laser CNC',
            thanhPhanCauTao: u.material || 'thép không gỉ 304',
            congDung: u.purpose || 'gia công cơ khí kim loại',
            nhanHieu: u.brand || 'HanLaser',
            model: u.model || 'LC-1500',
            thongSoKyThuat: u.technicalSpec ? [u.technicalSpec] : [],
            xuatXu: 'Trung Quốc',
            tinhTrang: 'Mới hoàn toàn',
          },
        },
        provider: 'stub',
        model: 'stub-describe',
      };
    };
    const sheetRes = await buildDeclarationSheet({
      hsCode: '84561100',
      titleZh: '数控光纤激光切割机1500W',
      specsZh: [
        { key: '额定功率', value: '1500W' },
        { key: '额定电压', value: '220V' },
        { key: '操作方式', value: 'CNC' },
        { key: '适用行业', value: '金属加工' },
        { key: '材质', value: '304不锈钢' },
        { key: '尺寸', value: '1500x3000mm' },
        { key: '品牌', value: 'HanLaser' },
        { key: '型号', value: 'LC-1500' },
        { key: '适合季节', value: '四季' },
        { key: '定制支持', value: '支持来图定制' },
        { key: '外贸类型', value: '出口' },
        { key: '流行趋势词', value: '工业风' },
      ],
    });
    const fSheet = (k) => sheetRes.json?.fields?.find((x) => x.key === k);
    check('#141 declaration-sheet 84561100: đủ ô controlType/application từ nhãn mới, lọc sạch 4 nhãn rác NOISE và misc rỗng',
      sheetRes.status === 200
        && fSheet('controlType')?.valueVi === 'CNC' && fSheet('controlType')?.status === 'HAVE'
        && fSheet('application')?.valueVi === 'gia công cơ khí kim loại' && fSheet('application')?.status === 'HAVE'
        && sheetRes.json.missing.length === 0
        && ['适合季节', '定制支持', '外贸类型', '流行趋势词'].every((z) => sheetRes.json.extraction?.filter?.dropped?.some((d) => d.label === z && d.reason === 'NOISE'))
        && (sheetRes.json.extraction?.filter?.miscLabels || []).length === 0,
      JSON.stringify({
        status: sheetRes.status,
        ctrl: fSheet('controlType'),
        app: fSheet('application'),
        missing: sheetRes.json?.missing,
        filter: sheetRes.json?.extraction?.filter,
      }));

    // Hồi quy chống đè thông số (auditor MEDIUM-5 & MEDIUM-6):
    // 充电方式: Type-C không đè 供电方式: 锂电池 thành Type-C; 表盘直径: 40mm không đè 产品尺寸: 240x40x10mm thành 40mm.
    const sheetNoOverwrite = await buildDeclarationSheet({
      hsCode: '90189090',
      titleZh: '便携式电子医疗检测仪',
      specsZh: [
        { key: '供电方式', value: '锂电池' },
        { key: '充电方式', value: 'Type-C' },
        { key: '表盘直径', value: '40mm' },
        { key: '产品尺寸', value: '240x40x10mm' },
        { key: '材质', value: '塑料' },
        { key: '品牌', value: 'MedCheck' },
        { key: '型号', value: 'MC-10' },
      ],
    });
    const fNoOw = (k) => sheetNoOverwrite.json?.fields?.find((x) => x.key === k);
    check('#141 hồi quy chống đè: 供电方式(锂电池) không bị 充电方式(Type-C) đè, và 产品尺寸(240x40x10mm) không bị 表盘直径(40mm) đè',
      sheetNoOverwrite.status === 200
        && fNoOw('powerSource')?.valueVi === 'pin lithium'
        && fNoOw('dimensions')?.valueVi === '240x40x10mm',
      JSON.stringify({
        status: sheetNoOverwrite.status,
        powerSource: fNoOw('powerSource'),
        dimensions: fNoOw('dimensions'),
      }));
  } finally {
    llmTier.callLLMJson = origLlm;
  }

  // ── #141 Lô 2 (2026-12-14): 6 khóa chuẩn còn thiếu của #141 (+27 nhãn ngữ cảnh 1-đối-1) + 2 nhãn rác sàn thuần + chống lọt khớp con ──
  const { chuanHoaB0 } = require('../lib/tri-thuc/dinh-danh-b0.js');
  const NEW_SYN_141_LO2 = [
    ['轮胎层级', 'plyRating'],
    ['帘布层级', 'plyRating'],
    ['胎体层级', 'plyRating'],
    ['纺织品类型', 'articleType'],
    ['毯类型', 'articleType'],
    ['家纺品类', 'articleType'],
    ['床品品类', 'articleType'],
    ['窗帘类型', 'articleType'],
    ['毛巾类型', 'articleType'],
    ['气缸缸径', 'boreDiameter'],
    ['缸径', 'boreDiameter'],
    ['气缸内径', 'boreDiameter'],
    ['缸筒内径', 'boreDiameter'],
    ['气缸行程', 'strokeLength'],
    ['活塞行程', 'strokeLength'],
    ['工作行程', 'strokeLength'],
    ['有效行程', 'strokeLength'],
    ['标准行程', 'strokeLength'],
    ['封装形式', 'packageType'],
    ['封装类型', 'packageType'],
    ['封装/外壳', 'packageType'],
    ['芯片封装', 'packageType'],
    ['IC封装', 'packageType'],
    ['器件封装', 'packageType'],
    ['芯片功能', 'function'],
    ['IC功能', 'function'],
    ['电路功能', 'function'],
  ];
  check('#141 lô 2 (a): 27 nhãn kỹ thuật mới thuộc 6 khóa chuẩn (#141 missingFields) ánh xạ đúng 1-đối-1 và synKeys >= 96',
    synKeys.length >= 96 && NEW_SYN_141_LO2.every(([lbl, key]) => {
      const ks = keysForLabel(lbl);
      return Boolean(chapFields[key]) && ks.length === 1 && ks[0] === key && !isNoiseLabel(lbl);
    }),
    JSON.stringify({
      synKeyCount: synKeys.length,
      bad: NEW_SYN_141_LO2.filter(([lbl, key]) => {
        const ks = keysForLabel(lbl);
        return !chapFields[key] || ks.length !== 1 || ks[0] !== key || isNoiseLabel(lbl);
      }).map(([lbl, key]) => ({ lbl, key, got: keysForLabel(lbl), noise: isNoiseLabel(lbl) })),
    }));

  // Khử trùng khớp con: 家纺品类/床品品类 về articleType (không rơi garmentType), 品类 vẫn giữ garmentType; 功能 vẫn giữ machineFunction/applianceFunction.
  check('#141 lô 2 (a2): phân định sạch 家纺品类/床品品类 → articleType (giữ 品类 → garmentType) và 芯片功能 → function (giữ 功能 → machine/applianceFunction)',
    keysForLabel('品类').length === 1 && keysForLabel('品类')[0] === 'garmentType'
      && keysForLabel('家纺品类').length === 1 && keysForLabel('家纺品类')[0] === 'articleType'
      && keysForLabel('床品品类').length === 1 && keysForLabel('床品品类')[0] === 'articleType'
      && keysForLabel('功能').includes('machineFunction') && keysForLabel('功能').includes('applianceFunction')
      && !keysForLabel('功能').includes('function'),
    JSON.stringify({
      pinlei: keysForLabel('品类'),
      jiafang: keysForLabel('家纺品类'),
      gongneng: keysForLabel('功能'),
    }));

  // Chặn khớp con (R1 audit): nhãn trần và nhãn ghép khác ngành KHÔNG ĐƯỢC khớp nhầm vào plyRating/strokeLength/packageType/function.
  const GUARDED_NO_SUBSTR_LEAK_LO2 = [
    '层级', '质量层级',
    '行程', '行程开关', '触发行程', 'X轴行程',
    '封装', '封装宽度', '独立封装', '真空封装', '封装规格', '封装方式', '封装工艺',
    '器件类型', '保护器件类型', '发热器件类型', '过滤器件类型', '芯片类型',
  ];
  check('#141 lô 2 (a3) chống khớp con: 18 nhãn trần/khác ngành không khớp nhầm plyRating/strokeLength/packageType/function và không bị xếp noise',
    GUARDED_NO_SUBSTR_LEAK_LO2.every((lbl) => keysForLabel(lbl).length === 0 && !isNoiseLabel(lbl)),
    JSON.stringify(GUARDED_NO_SUBSTR_LEAK_LO2
      .filter((lbl) => keysForLabel(lbl).length > 0 || isNoiseLabel(lbl))
      .map((lbl) => ({ lbl, ks: keysForLabel(lbl), noise: isNoiseLabel(lbl) }))));

  // (b) Lọc rác cho 2 nhãn rác sàn thuần mới (质检报告编号, 有无质检报告).
  const NEW_NOISE_141_LO2 = ['质检报告编号', '有无质检报告'];
  check('#141 lô 2 (b): 2 nhãn rác sàn mới bị isNoiseLabel chặn, không khớp từ điển và bị filterSources loại ở specs + desc',
    NEW_NOISE_141_LO2.every((lbl) => isNoiseLabel(lbl) && keysForLabel(lbl).length === 0 && !labelKept(lg, lbl))
      && (() => {
        const f = filterSources({
          hsCode: '61091000',
          specs: [
            { key: '面料成分', value: '纯棉' },
            { key: '质检报告编号', value: 'ZJ-2026-009' },
            { key: '有无质检报告', value: '有' },
          ],
          descriptionText: '面料成分：纯棉\n质检报告编号：ZJ-2026-009\n有无质检报告：是',
        });
        return NEW_NOISE_141_LO2.every((z) => f.dropped.some((d) => d.src === 'specs' && d.label === z && d.reason === 'NOISE'))
          && NEW_NOISE_141_LO2.every((z) => f.dropped.some((d) => d.src === 'desc' && d.label === z && d.reason === 'NOISE'))
          && !f.desc.includes('质检报告编号')
          && !f.desc.includes('有无质检报告');
      })(),
    JSON.stringify(NEW_NOISE_141_LO2.map((lbl) => ({ lbl, noise: isNoiseLabel(lbl), ks: keysForLabel(lbl) }))));

  // (c) Hồi quy bảo vệ nhãn nhạy cảm hải quan / HS / SHTT / KTCL không bị xếp nhầm vào noise.
  const SENSITIVE_NOT_NOISE_LO2 = [
    '规格', '容量', '毛重', '功能', '类型', '配件', '产品类别',
    '安全等级', '港澳台', '最小包装', '套餐类型', '领标',
    '货号', '品牌', '产地', '材质',
  ];
  check('#141 lô 2 (c1): 16 nhãn nhạy cảm hải quan / thông số lõi KHÔNG bị xếp nhầm vào noise-labels-zh',
    SENSITIVE_NOT_NOISE_LO2.every((lbl) => !isNoiseLabel(lbl)),
    JSON.stringify(SENSITIVE_NOT_NOISE_LO2.filter((lbl) => isNoiseLabel(lbl))));

  const KEPT_OUT_141_LO2 = [
    '成色', '包装清单', 'ACG作品名', '作品地区', '作品来源', '版权', '系列', '系列名',
    '认证', '认证信息', '认证标准', '外贸出口认证', '显示类型', '机芯种类',
    '领型', '领型设计', '袖长', '裤长', '衣长', '裙型', '组合形式', '身高',
    '鞋帮高度', '制鞋工艺', '鞋底工艺', '发射方式', '比例', '生产厂商',
    '误差范围', '质检报告', '质检单位',
  ];
  check('#141 lô 2 (c2): 31 nhãn nhạy cảm HS/SHTT/KTCL/ECUS từ #141 giữ ngoài cả hai từ điển (không noise, không ép sai)',
    KEPT_OUT_141_LO2.every((lbl) => !isNoiseLabel(lbl) && keysForLabel(lbl).length === 0),
    JSON.stringify(KEPT_OUT_141_LO2.filter((lbl) => isNoiseLabel(lbl) || keysForLabel(lbl).length > 0)));

  const filterSensitiveLo2 = filterSources({
    hsCode: '84713020',
    specs: [
      { key: '成色', value: '二手' },
      { key: '包装清单', value: '主机+锂电池+电源适配器' },
      { key: '认证', value: 'CCC/CE' },
      { key: '生产厂商', value: '深圳某电子厂' },
      { key: '质检报告编号', value: 'QC-8899' },
    ],
  });
  check('#141 lô 2 (c3): filterSources bảo vệ 成色/包装清单/认证/生产厂商 (không xóa NOISE), chỉ bỏ 质检报告编号',
    ['成色', '包装清单', '认证', '生产厂商'].every((z) => filterSensitiveLo2.miscLabels.includes(z) && !filterSensitiveLo2.dropped.some((d) => d.label === z))
      && filterSensitiveLo2.dropped.some((d) => d.label === '质检报告编号' && d.reason === 'NOISE'),
    JSON.stringify({ misc: filterSensitiveLo2.miscLabels, dropped: filterSensitiveLo2.dropped }));

  // Đo kiểm Trước/Sau trên missingStructured cho 4 nhóm thật trong #141 (4013, 6301, 8412, 8542).
  const miss4013Before = missingStructured('40131011', { tenHang: 'Săm cao su', specsZh: [{ key: '轮胎规格', value: '205/55R16' }, { key: '橡胶种类', value: '丁基橡胶' }] });
  const miss4013After = missingStructured('40131011', { tenHang: 'Săm cao su', specsZh: [{ key: '轮胎规格', value: '205/55R16' }, { key: '橡胶种类', value: '丁基橡胶' }, { key: '轮胎层级', value: '4PR' }] });
  check('#141 lô 2 4013: có 轮胎层级 → hết thiếu plyRating (trước 1 → sau 0)',
    miss4013Before.map((m) => m.key).includes('plyRating') && miss4013After.length === 0,
    JSON.stringify({ before: miss4013Before.map((m) => m.key), after: miss4013After.map((m) => m.key) }));

  const miss6301Before = missingStructured('63014000', { tenHang: 'Hàng dệt', specsZh: [{ key: '面料成分', value: '聚酯纤维' }, { key: '织法', value: '针织' }] });
  const miss6301After = missingStructured('63014000', { tenHang: 'Hàng dệt', specsZh: [{ key: '面料成分', value: '聚酯纤维' }, { key: '织法', value: '针织' }, { key: '毯类型', value: '法兰绒毯' }] });
  check('#141 lô 2 6301: có 毯类型 → hết thiếu articleType (trước 1 → sau 0)',
    miss6301Before.map((m) => m.key).includes('articleType') && miss6301After.length === 0,
    JSON.stringify({ before: miss6301Before.map((m) => m.key), after: miss6301After.map((m) => m.key) }));

  const miss8412Before = missingStructured('84123100', { tenHang: 'Xi lanh khí nén', specsZh: [{ key: '工作压力', value: '0.8MPa' }, { key: '型号', value: 'SC32x100' }] });
  const miss8412After = missingStructured('84123100', { tenHang: 'Xi lanh khí nén', specsZh: [{ key: '工作压力', value: '0.8MPa' }, { key: '型号', value: 'SC32x100' }, { key: '缸径', value: '32mm' }, { key: '气缸行程', value: '100mm' }] });
  check('#141 lô 2 8412: có 缸径 + 气缸行程 → hết thiếu boreDiameter và strokeLength (trước 2 → sau 0)',
    miss8412Before.some((m) => m.key === 'boreDiameter') && miss8412Before.some((m) => m.key === 'strokeLength') && miss8412After.length === 0,
    JSON.stringify({ before: miss8412Before.map((m) => m.key), after: miss8412After.map((m) => m.key) }));

  const miss8542Before = missingStructured('85423100', { tenHang: 'Vi mạch điều khiển', specsZh: [{ key: '料号', value: 'STM32F103C8T6' }] });
  const miss8542After = missingStructured('85423100', { tenHang: 'Vi mạch điều khiển', specsZh: [{ key: '料号', value: 'STM32F103C8T6' }, { key: '芯片功能', value: 'MCU' }, { key: '芯片封装', value: 'LQFP-48' }] });
  check('#141 lô 2 8542: có 芯片功能 + 芯片封装 → hết thiếu function và packageType (trước 2 → sau 0)',
    miss8542Before.some((m) => m.key === 'function') && miss8542Before.some((m) => m.key === 'packageType') && miss8542After.length === 0,
    JSON.stringify({ before: miss8542Before.map((m) => m.key), after: miss8542After.map((m) => m.key) }));

  // Rút tất định 0 gọi AI cho 8412, 8542 và kiểm chuanHoaB0 hộp nhựa 3924 không bị lọt khóa lạ.
  const ex8412 = await extractSpecs({
    hsCode: '84123100',
    specsZh: [
      { key: '缸径', value: '32mm' },
      { key: '气缸行程', value: '100mm' },
      { key: '工作压力', value: '0.8MPa' },
      { key: '外形尺寸', value: '180x45x45mm' },
      { key: '型号', value: 'SC32x100' },
    ],
  }, { llm: async () => ({ json: { attributes: [] } }) });
  check('#141 lô 2 extractSpecs 8412: rút tất định 缸径/气缸行程/工作压力/外形尺寸 không gọi AI và không đè dimensions',
    ex8412.llmUsed === false
      && ex8412.attributes.find((a) => a.key === 'boreDiameter')?.valueVi === '32mm'
      && ex8412.attributes.find((a) => a.key === 'strokeLength')?.valueVi === '100mm'
      && ex8412.attributes.find((a) => a.key === 'dimensions')?.valueVi === '180x45x45mm',
    JSON.stringify(ex8412.attributes));

  const ex8542 = await extractSpecs({
    hsCode: '85423100',
    specsZh: [
      { key: '料号', value: 'STM32F103C8T6' },
      { key: '芯片功能', value: 'MCU' },
      { key: '芯片封装', value: 'LQFP-48' },
      { key: '包装尺寸', value: '10x10x5cm' },
      { key: '质检报告编号', value: 'IC-2026-01' },
    ],
  }, { llm: async () => ({ json: { attributes: [] } }) });
  check('#141 lô 2 extractSpecs 8542: rút tất định 芯片功能(MCU) + 芯片封装(LQFP-48) không đè packageDimensions, bỏ 质检报告编号 NOISE',
    ex8542.llmUsed === false
      && ex8542.attributes.find((a) => a.key === 'function')?.valueVi === 'MCU'
      && ex8542.attributes.find((a) => a.key === 'packageType')?.valueVi === 'LQFP-48'
      && ex8542.attributes.find((a) => a.key === 'packageDimensions')?.valueVi === '10x10x5cm'
      && ex8542.filter?.dropped?.some((d) => d.label === '质检报告编号' && d.reason === 'NOISE'),
    JSON.stringify({ llmUsed: ex8542.llmUsed, attrs: ex8542.attributes, filter: ex8542.filter }));

  const b0Box3924 = chuanHoaB0({
    moTaKhach: 'Hộp nhựa đựng đồ 3 tầng bằng nhựa PP',
    thongSoZh: [
      { key: '材质', value: 'PP' },
      { key: '层级', value: '3层' },
      { key: '质量层级', value: 'A' },
      { key: '行程开关', value: '24V' },
      { key: '封装宽度', value: '300mm' },
      { key: '独立封装', value: '50ml' },
      { key: '封装规格', value: '100g/袋' },
      { key: '保护器件类型', value: '过流保护' },
    ],
  });
  check('#141 lô 2 chuanHoaB0 hộp nhựa 3924: không rò rỉ plyRating/strokeLength/packageType/function từ nhãn trần/khác ngành',
    b0Box3924.thuocTinhDaXacMinh?.material === 'PP'
      && !('plyRating' in (b0Box3924.thuocTinhDaXacMinh || {}))
      && !('strokeLength' in (b0Box3924.thuocTinhDaXacMinh || {}))
      && !('packageType' in (b0Box3924.thuocTinhDaXacMinh || {}))
      && !('function' in (b0Box3924.thuocTinhDaXacMinh || {})),
    JSON.stringify(b0Box3924.thuocTinhDaXacMinh));

  // (d) Hồi quy chống đè / chống lọt trên buildDeclarationSheet (4013, 6301, 8412, 8542, 8422, 3304, 3923).
  const origLlmLo2 = llmTier.callLLMJson;
  try {
    llmTier.callLLMJson = async (system, user) => {
      if (system.includes('THÔNG SỐ SẢN PHẨM')) {
        const u = JSON.parse(user);
        const attrs = [];
        for (const t of u.translate || []) {
          if (t.key === 'plyRating' && t.valueZh === '8层') attrs.push({ key: 'plyRating', valueVi: '8 lớp bố', sourceId: 'specs', evidenceText: '轮胎层级：8层' });
          if (t.key === 'articleType' && t.valueZh === '法兰绒毯') attrs.push({ key: 'articleType', valueVi: 'chăn lông cừu flannel', sourceId: 'specs', evidenceText: '毯类型：法兰绒毯' });
          if (t.key === 'fiberContent' && t.valueZh === '聚酯纤维') attrs.push({ key: 'fiberContent', valueVi: '100 phan tram polyester', sourceId: 'specs', evidenceText: '面料成分：聚酯纤维' });
          if (t.key === 'constructionType' && t.valueZh === '针织') attrs.push({ key: 'constructionType', valueVi: 'dệt kim', sourceId: 'specs', evidenceText: '织法：针织' });
          if (t.key === 'rubberType' && t.valueZh === '丁基橡胶') attrs.push({ key: 'rubberType', valueVi: 'cao su butyl', sourceId: 'specs', evidenceText: '橡胶种类：丁基橡胶' });
          if (t.key === 'function' && t.valueZh === '微控制器') attrs.push({ key: 'function', valueVi: 'vi điều khiển', sourceId: 'specs', evidenceText: '芯片功能：微控制器' });
          if (t.key === 'application' && t.valueZh === '汽车内胎') attrs.push({ key: 'application', valueVi: 'săm lốp xe ô tô', sourceId: 'specs', evidenceText: '用途：汽车内胎' });
          if (t.key === 'application' && t.valueZh === '盖毯保暖') attrs.push({ key: 'application', valueVi: 'đắp giữ ấm', sourceId: 'specs', evidenceText: '用途：盖毯保暖' });
          if (t.key === 'application' && t.valueZh === '气动执行机构') attrs.push({ key: 'application', valueVi: 'cơ cấu chấp hành khí nén', sourceId: 'specs', evidenceText: '用途：气动执行机构' });
          if (t.key === 'application' && t.valueZh === '嵌入式控制') attrs.push({ key: 'application', valueVi: 'điều khiển nhúng', sourceId: 'specs', evidenceText: '用途：嵌入式控制' });
        }
        return { json: { attributes: attrs }, provider: 'stub', model: 'stub' };
      }
      return {
        json: {
          declaration: {
            tenHang: 'Hàng kiểm thử lô 2',
            thanhPhanCauTao: 'hợp kim nhôm',
            congDung: 'công nghiệp',
            nhanHieu: 'TestBrand',
            model: 'T-01',
            thongSoKyThuat: [],
            xuatXu: 'Trung Quốc',
            tinhTrang: 'Mới hoàn toàn',
          },
        },
        provider: 'stub',
        model: 'stub-describe',
      };
    };

    // Chống đè BLOCKER-1 (40131011): 质量层级: A (ASCII) đứng trước 轮胎层级: 8层 (CJK) KHÔNG đè plyRating thành "A";
    // và cùng độ tin cậy 0.95 trên 2 nhãn hợp lệ (轮胎层级 trước 帘布层级) thì better() giữ phần tử xuất hiện trước.
    const sheet4013AntiLeak = await buildDeclarationSheet({
      hsCode: '40131011',
      titleZh: '汽车橡胶内胎205/55R16 质量层级测试',
      specsZh: [
        { key: '质量层级', value: 'A' },
        { key: '层级', value: 'B' },
        { key: '轮胎规格', value: '205/55R16' },
        { key: '橡胶种类', value: '丁基橡胶' },
        { key: '轮胎层级', value: '8层' },
        { key: '材质', value: '橡胶' },
        { key: '尺寸', value: '205/55R16' },
        { key: '品牌', value: 'Maxxis' },
        { key: '型号', value: 'M-205' },
        { key: '用途', value: '汽车内胎' },
      ],
    });
    const f4013Anti = (k) => sheet4013AntiLeak.json?.fields?.find((x) => x.key === k);
    check('#141 lô 2 (d1) chống lọt plyRating 4013: 质量层级(A) và 层级(B) đứng trước KHÔNG đè 轮胎层级(8层 → 8 lớp bố)',
      sheet4013AntiLeak.status === 200
        && f4013Anti('plyRating')?.status === 'HAVE'
        && f4013Anti('plyRating')?.valueVi === '8 lớp bố'
        && !sheet4013AntiLeak.json.missing.some((m) => m.key === 'plyRating'),
      JSON.stringify({ plyRating: f4013Anti('plyRating'), missing: sheet4013AntiLeak.json?.missing }));

    const sheet4013Order = await buildDeclarationSheet({
      hsCode: '40131011',
      titleZh: '汽车橡胶内胎205/55R16 同信度顺序',
      specsZh: [
        { key: '轮胎规格', value: '205/55R16' },
        { key: '橡胶种类', value: '丁基橡胶' },
        { key: '轮胎层级', value: '8PR' },
        { key: '帘布层级', value: '6PR' },
        { key: '材质', value: '橡胶' },
        { key: '尺寸', value: '205/55R16' },
        { key: '品牌', value: 'Maxxis' },
        { key: '型号', value: 'M-205' },
        { key: '用途', value: '汽车内胎' },
      ],
    });
    const f4013Ord = (k) => sheet4013Order.json?.fields?.find((x) => x.key === k);
    check('#141 lô 2 (d1b) thứ tự better() 4013: cùng độ tin cậy 0.95 trên plyRating thì giữ phần tử xuất hiện trước (8PR)',
      sheet4013Order.status === 200
        && f4013Ord('plyRating')?.valueVi === '8PR'
        && !sheet4013Order.json.missing.some((m) => m.key === 'plyRating'),
      JSON.stringify(f4013Ord('plyRating')));

    const sheet4013Sku = await buildDeclarationSheet({
      hsCode: '40131011',
      titleZh: '汽车橡胶内胎205/55R16 SKU',
      specsZh: [
        { key: '轮胎规格', value: '205/55R16' },
        { key: '帘布层级', value: '6PR' },
        { key: '材质', value: '橡胶' },
        { key: '品牌', value: 'Maxxis' },
        { key: '型号', value: 'M-205' },
      ],
      skuSelected: [{ group: '轮胎层级', value: '10PR' }],
    });
    const f4013Sku = (k) => sheet4013Sku.json?.fields?.find((x) => x.key === k);
    check('#141 lô 2 (d2) ưu tiên SKU_SELECTED trên plyRating: skuSelected 轮胎层级(10PR) thắng bảng specs 帘布层级(6PR)',
      sheet4013Sku.status === 200
        && f4013Sku('plyRating')?.valueVi === '10PR'
        && f4013Sku('plyRating')?.method === 'SKU_SELECTED',
      JSON.stringify(f4013Sku('plyRating')));

    // End-to-end 6301 + lọc rác mới 质检报告编号 / 有无质检报告.
    const sheet6301 = await buildDeclarationSheet({
      hsCode: '63014000',
      titleZh: '法兰绒盖毯',
      specsZh: [
        { key: '面料成分', value: '聚酯纤维' },
        { key: '织法', value: '针织' },
        { key: '毯类型', value: '法兰绒毯' },
        { key: '材质', value: '涤纶' },
        { key: '尺寸', value: '150x200cm' },
        { key: '品牌', value: 'HomeTex' },
        { key: '型号', value: 'HT-63' },
        { key: '用途', value: '盖毯保暖' },
        { key: '质检报告编号', value: 'ZJ-2026-001' },
        { key: '有无质检报告', value: '有' },
      ],
    });
    const f6301 = (k) => sheet6301.json?.fields?.find((x) => x.key === k);
    check('#141 lô 2 declaration-sheet 6301: điền đủ articleType từ 毯类型, lọc sạch 质检报告编号/有无质检报告 và misc rỗng',
      sheet6301.status === 200
        && f6301('articleType')?.status === 'HAVE'
        && f6301('articleType')?.valueVi === 'chăn lông cừu flannel'
        && sheet6301.json.missing.length === 0
        && ['质检报告编号', '有无质检报告'].every((z) => sheet6301.json.extraction?.filter?.dropped?.some((d) => d.label === z && d.reason === 'NOISE'))
        && (sheet6301.json.extraction?.filter?.miscLabels || []).length === 0,
      JSON.stringify({ art: f6301('articleType'), missing: sheet6301.json?.missing, filter: sheet6301.json?.extraction?.filter }));

    // End-to-end 8412 + chống lọt BLOCKER-2 (行程开关: 24V đứng trước KHÔNG điền bậy strokeLength) + độc lập dimensions.
    const sheet8412 = await buildDeclarationSheet({
      hsCode: '84123100',
      titleZh: '标准气缸SC32x100',
      specsZh: [
        { key: '行程开关', value: '24V' },
        { key: '气缸缸径', value: '32mm' },
        { key: '缸径', value: '25mm' },
        { key: '气缸行程', value: '100mm' },
        { key: '活塞行程', value: '50mm' },
        { key: '工作压力', value: '0.8MPa' },
        { key: '外形尺寸', value: '180x45x45mm' },
        { key: '材质', value: '铝合金' },
        { key: '品牌', value: 'AirTAC' },
        { key: '型号', value: 'SC32x100' },
        { key: '用途', value: '气动执行机构' },
      ],
    });
    const f8412 = (k) => sheet8412.json?.fields?.find((x) => x.key === k);
    check('#141 lô 2 (d3) declaration-sheet 8412: 行程开关(24V) không lọt strokeLength; giữ phần tử xuất hiện trước cùng độ tin cậy 0.95 (32mm/100mm) và không đè dimensions',
      sheet8412.status === 200
        && f8412('boreDiameter')?.valueVi === '32mm'
        && f8412('strokeLength')?.valueVi === '100mm'
        && f8412('dimensions')?.valueVi === '180x45x45mm'
        && sheet8412.json.missing.length === 0,
      JSON.stringify({ bore: f8412('boreDiameter'), stroke: f8412('strokeLength'), dim: f8412('dimensions'), missing: sheet8412.json?.missing }));

    const sheet8412OnlySwitch = await buildDeclarationSheet({
      hsCode: '84123100',
      titleZh: '气缸带行程开关24V',
      specsZh: [
        { key: '行程开关', value: '24V' },
        { key: '气缸缸径', value: '32mm' },
        { key: '工作压力', value: '0.8MPa' },
        { key: '型号', value: 'SC32' },
      ],
    });
    const f8412Sw = (k) => sheet8412OnlySwitch.json?.fields?.find((x) => x.key === k);
    check('#141 lô 2 (d3b) chống lọt 8412: chỉ có 行程开关(24V) thì strokeLength vẫn MISSING (không điền 24V)',
      sheet8412OnlySwitch.status === 200
        && f8412Sw('strokeLength')?.status === 'MISSING'
        && f8412Sw('strokeLength')?.valueVi === null,
      JSON.stringify(f8412Sw('strokeLength')));

    // Chống lọt BLOCKER-3 trên 8422 (封装宽度: 300mm), 3304 (独立封装: 50ml), 3923 (封装规格: 100g/袋): 0 phát sinh packageType.
    for (const [hsLeak, titleLeak, badKey, badVal] of [
      ['84223000', '自动包装封口机', '封装宽度', '300mm'],
      ['33049990', '保湿精华液', '独立封装', '50ml'],
      ['39232199', '食品包装袋', '封装规格', '100g/袋'],
    ]) {
      const rLeak = await buildDeclarationSheet({
        hsCode: hsLeak,
        titleZh: titleLeak,
        specsZh: [
          { key: badKey, value: badVal },
          { key: '品牌', value: 'TestCo' },
          { key: '型号', value: 'M-1' },
        ],
      });
      const hasPkg = [...(rLeak.json?.fields || []), ...(rLeak.json?.extras || [])].some((x) => x.key === 'packageType' && x.valueVi);
      check(`#141 lô 2 (d3c) chống lọt packageType trên ${hsLeak}: ${badKey}=${badVal} không sinh packageType`,
        rLeak.status === 200 && !hasPkg,
        JSON.stringify({ fields: rLeak.json?.fields?.filter((x) => x.key === 'packageType'), extras: rLeak.json?.extras }));
    }

    // End-to-end 8542 + chống đè BLOCKER-4: 器件类型(IC) và 芯片类型(MCU) đứng trước KHÔNG đè 芯片功能(微控制器 → vi điều khiển);
    // 封装规格(100g/袋) không lọt packageType; cùng độ tin cậy 0.95 trên 封装形式(LQFP-48) trước 芯片封装(QFP-64) giữ phần tử xuất hiện trước.
    const sheet8542 = await buildDeclarationSheet({
      hsCode: '85423100',
      titleZh: 'STM32微控制器芯片',
      specsZh: [
        { key: '器件类型', value: 'IC' },
        { key: '芯片类型', value: 'MCU' },
        { key: '封装规格', value: '100g/袋' },
        { key: '料号', value: 'STM32F103C8T6' },
        { key: '芯片功能', value: '微控制器' },
        { key: '封装形式', value: 'LQFP-48' },
        { key: '芯片封装', value: 'QFP-64' },
        { key: '包装尺寸', value: '10x10x5cm' },
        { key: '材质', value: '塑料' },
        { key: '外形尺寸', value: '7x7mm' },
        { key: '品牌', value: 'ST' },
        { key: '型号', value: 'STM32F103C8T6' },
        { key: '用途', value: '嵌入式控制' },
      ],
    });
    const f8542 = (k) => sheet8542.json?.fields?.find((x) => x.key === k);
    const e8542 = (k) => sheet8542.json?.extras?.find((x) => x.key === k);
    check('#141 lô 2 (d4) declaration-sheet 8542: 器件类型(IC)/芯片类型(MCU) không đè 芯片功能(vi điều khiển); giữ phần tử xuất hiện trước LQFP-48 trên packageType và không đè packageDimensions',
      sheet8542.status === 200
        && f8542('function')?.valueVi === 'vi điều khiển'
        && f8542('packageType')?.valueVi === 'LQFP-48'
        && e8542('packageDimensions')?.valueVi === '10x10x5cm'
        && sheet8542.json.missing.length === 0,
      JSON.stringify({ fn: f8542('function'), pkg: f8542('packageType'), pkgDim: e8542('packageDimensions'), missing: sheet8542.json?.missing }));
  } finally {
    llmTier.callLLMJson = origLlmLo2;
  }

  // ── #141 Lô 3 (2026-12-14, vá R2): 11 khóa cuối phủ trọn 102/102 khóa chapter-declaration-fields (+111 nhãn ZH chuẩn GB/T & 1688) ──
  const LO3_KEYS_11 = [
    'baseOilType', 'applicationSurface', 'meltIndex', 'cylinderCount',
    'operatingWeight', 'bucketCapacity', 'voltagePrimary', 'voltageSecondary',
    'loadIndex', 'speedRating', 'connectorType',
  ];
  const LO3_EXACT_1TO1 = [
    // baseOilType (10 — gỡ nhãn trần 基础油 tránh cướp brand/origin/viscosityGrade)
    ['基础油类型', 'baseOilType'], ['基础油种类', 'baseOilType'],
    ['基础油类别', 'baseOilType'], ['基础油分类', 'baseOilType'], ['润滑油基础油', 'baseOilType'], ['润滑脂基础油', 'baseOilType'],
    ['油品类型', 'baseOilType'], ['机油类型', 'baseOilType'], ['合成类型', 'baseOilType'], ['基础油组成', 'baseOilType'],
    // applicationSurface (10)
    ['适用表面', 'applicationSurface'], ['适用基材', 'applicationSurface'], ['适用底材', 'applicationSurface'],
    ['适用材质', 'applicationSurface'], ['涂装基材', 'applicationSurface'], ['粘接材质', 'applicationSurface'],
    ['粘接基材', 'applicationSurface'], ['使用表面', 'applicationSurface'], ['施涂表面', 'applicationSurface'], ['施工基面', 'applicationSurface'],
    // meltIndex (15 — gỡ nhãn trần ASCII MFR/MFI, thay bằng nhãn gắn ngữ cảnh rõ ràng)
    ['熔融指数', 'meltIndex'], ['熔体流动速率', 'meltIndex'], ['熔体质量流动速率', 'meltIndex'],
    ['熔指', 'meltIndex'], ['熔流率', 'meltIndex'], ['熔融流动速率', 'meltIndex'],
    ['熔体指数', 'meltIndex'], ['熔体流动性', 'meltIndex'], ['熔指(MFI)', 'meltIndex'],
    ['熔指(MFR)', 'meltIndex'], ['熔流率(MFR)', 'meltIndex'], ['熔融指数(MFI)', 'meltIndex'],
    ['熔融指数(MFR)', 'meltIndex'], ['MFR(g/10min)', 'meltIndex'], ['MFI(g/10min)', 'meltIndex'],
    // cylinderCount (8 — gỡ nhãn trần 缸数 tránh rò 油缸数量/液压缸数量)
    ['气缸数', 'cylinderCount'], ['汽缸数', 'cylinderCount'],
    ['气缸数量', 'cylinderCount'], ['发动机缸数', 'cylinderCount'], ['缸体数', 'cylinderCount'],
    ['缸数排列', 'cylinderCount'], ['气缸数目', 'cylinderCount'], ['缸数及排列', 'cylinderCount'],
    // operatingWeight (9 — gỡ 整机重量/机重, bổ sung 挖掘机工作重量/整机作业重量)
    ['工作重量', 'operatingWeight'], ['整机工作质量', 'operatingWeight'], ['操作重量', 'operatingWeight'],
    ['整机工作重量', 'operatingWeight'], ['运行重量', 'operatingWeight'],
    ['作业重量', 'operatingWeight'], ['使用重量', 'operatingWeight'],
    ['挖掘机工作重量', 'operatingWeight'], ['整机作业重量', 'operatingWeight'],
    // bucketCapacity (7 — gỡ 斗容量/料斗容积 tránh cướp 电熨斗容量/漏斗容量/料斗容积)
    ['铲斗容量', 'bucketCapacity'], ['铲斗容积', 'bucketCapacity'], ['标准斗容', 'bucketCapacity'],
    ['斗容', 'bucketCapacity'], ['挖斗容量', 'bucketCapacity'],
    ['装斗容量', 'bucketCapacity'], ['额定斗容', 'bucketCapacity'],
    // voltagePrimary (9 độc lập; 输入电压 kiểm riêng ở mục đa nghĩa)
    ['初级电压', 'voltagePrimary'], ['一次侧电压', 'voltagePrimary'], ['原边电压', 'voltagePrimary'],
    ['高压侧电压', 'voltagePrimary'], ['额定一次电压', 'voltagePrimary'], ['一次电压', 'voltagePrimary'],
    ['初级额定电压', 'voltagePrimary'], ['一次绕组电压', 'voltagePrimary'], ['原边额定电压', 'voltagePrimary'],
    // voltageSecondary (9 độc lập; 输出电压 kiểm riêng ở mục đa nghĩa)
    ['次级电压', 'voltageSecondary'], ['二次侧电压', 'voltageSecondary'], ['副边电压', 'voltageSecondary'],
    ['低压侧电压', 'voltageSecondary'], ['额定二次电压', 'voltageSecondary'], ['二次电压', 'voltageSecondary'],
    ['次级额定电压', 'voltageSecondary'], ['二次绕组电压', 'voltageSecondary'], ['副边额定电压', 'voltageSecondary'],
    // loadIndex (10)
    ['负荷指数', 'loadIndex'], ['载重指数', 'loadIndex'], ['载荷指数', 'loadIndex'],
    ['轮胎负荷指数', 'loadIndex'], ['轮胎载重指数', 'loadIndex'], ['轮胎载荷指数', 'loadIndex'],
    ['单胎负荷指数', 'loadIndex'], ['载重级别', 'loadIndex'], ['负荷等级', 'loadIndex'], ['负荷代号', 'loadIndex'],
    // speedRating (10)
    ['速度级别', 'speedRating'], ['速度等级', 'speedRating'], ['速度符号', 'speedRating'],
    ['速度代号', 'speedRating'], ['轮胎速度级别', 'speedRating'], ['轮胎速度等级', 'speedRating'],
    ['轮胎速度符号', 'speedRating'], ['最高速度级别', 'speedRating'], ['最高速度等级', 'speedRating'], ['速度标识', 'speedRating'],
    // connectorType (12 — thay 接头类型 bằng 电气接头类型/航空接头类型/线束接头类型)
    ['连接器类型', 'connectorType'], ['电气接头类型', 'connectorType'], ['航空接头类型', 'connectorType'], ['线束接头类型', 'connectorType'],
    ['接插件类型', 'connectorType'], ['端子类型', 'connectorType'], ['插头类型', 'connectorType'], ['接线端子类型', 'connectorType'],
    ['连接器种类', 'connectorType'], ['连接器形式', 'connectorType'], ['插头插座类型', 'connectorType'], ['排针类型', 'connectorType'],
  ];
  const totalZhLabelsAll = synKeys.reduce((acc, k) => acc + (synDict.keys[k]?.zh || []).length, 0);
  check('#141 lô 3 (a): đủ 11 khóa mới (107 khóa tổng, 460 nhãn ZH) và 109 nhãn độc lập ánh xạ đúng 1-đối-1',
    synKeys.length === 107
      && totalZhLabelsAll === 460
      && LO3_KEYS_11.every((k) => Boolean(synDict.keys[k]) && Boolean(chapFields[k]))
      && LO3_EXACT_1TO1.length === 109
      && LO3_EXACT_1TO1.every(([lbl, key]) => {
        const ks = keysForLabel(lbl);
        return ks.length === 1 && ks[0] === key && !isNoiseLabel(lbl);
      }),
    JSON.stringify({
      synKeys: synKeys.length,
      totalZhLabelsAll,
      bad: LO3_EXACT_1TO1.filter(([lbl, key]) => {
        const ks = keysForLabel(lbl);
        return ks.length !== 1 || ks[0] !== key || isNoiseLabel(lbl);
      }).map(([lbl, key]) => ({ lbl, key, got: keysForLabel(lbl), noise: isNoiseLabel(lbl) })),
    }));

  // Kiểm 2 nhãn đa nghĩa có chủ đích 输入电压 / 输出电压 + giữ tương thích chuỗi con 额定输入电压 / 额定输出电压.
  const kIn = keysForLabel('输入电压');
  const kOut = keysForLabel('输出电压');
  const kRatedIn = keysForLabel('额定输入电压');
  const kRatedOut = keysForLabel('额定输出电压');
  const exShared = extractZhSpecs({ specs: [{ key: '输入电压', value: '220V' }, { key: '输出电压', value: '24V' }] });
  check('#141 lô 3 (b): 输入电压 → [voltage, voltagePrimary], 输出电压 → [outputVoltage, voltageSecondary] (ambiguous=true, giữ nguyên chuỗi con)',
    kIn.length === 2 && kIn.includes('voltage') && kIn.includes('voltagePrimary')
      && kOut.length === 2 && kOut.includes('outputVoltage') && kOut.includes('voltageSecondary')
      && kRatedIn.includes('voltage') && kRatedIn.includes('voltagePrimary')
      && kRatedOut.includes('outputVoltage') && kRatedOut.includes('voltageSecondary')
      && exShared.length === 4 && exShared.every((r) => r.ambiguous === true),
    JSON.stringify({ kIn, kOut, kRatedIn, kRatedOut, exShared: exShared.map((r) => [r.key, r.ambiguous]) }));

  // Kiểm lọc chính xác theo needKeys / hsCode trên extractSpecs cho 输入电压 / 输出电压 (0 gọi AI).
  const ex8504Shared = await extractSpecs({
    hsCode: '85043119',
    specsZh: [{ key: '输入电压', value: '22kV' }, { key: '输出电压', value: '0.4kV' }],
    needKeys: ['voltagePrimary', 'voltageSecondary'],
  }, { llm: async () => ({ json: { attributes: [] } }) });
  const ex8536Shared = await extractSpecs({
    hsCode: '85366932',
    specsZh: [{ key: '输入电压', value: '250V' }, { key: '额定电流', value: '10A' }],
    needKeys: ['voltage', 'currentRating'],
  }, { llm: async () => ({ json: { attributes: [] } }) });
  const ex85044019Shared = await extractSpecs({
    hsCode: '85044019',
    specsZh: [{ key: '输出电压', value: '5V' }, { key: '额定功率', value: '20W' }],
    needKeys: ['outputVoltage', 'power'],
  }, { llm: async () => ({ json: { attributes: [] } }) });
  check('#141 lô 3 (b2): extractSpecs lọc chính xác 输入电压/输出电压 theo needKeys và nhóm hàng (85043119 vs 85366932 vs 85044019)',
    ex8504Shared.llmUsed === false
      && ex8504Shared.attributes.some((a) => a.key === 'voltagePrimary' && a.valueVi === '22kV')
      && ex8504Shared.attributes.some((a) => a.key === 'voltageSecondary' && a.valueVi === '0.4kV')
      && !ex8504Shared.attributes.some((a) => a.key === 'voltage' || a.key === 'outputVoltage')
      && ex8536Shared.llmUsed === false
      && ex8536Shared.attributes.some((a) => a.key === 'voltage' && a.valueVi === '250V')
      && !ex8536Shared.attributes.some((a) => a.key === 'voltagePrimary')
      && ex85044019Shared.llmUsed === false
      && ex85044019Shared.attributes.some((a) => a.key === 'outputVoltage' && a.valueVi === '5V')
      && !ex85044019Shared.attributes.some((a) => a.key === 'voltageSecondary'),
    JSON.stringify({
      mba: ex8504Shared.attributes.map((a) => [a.key, a.valueVi]),
      sw: ex8536Shared.attributes.map((a) => [a.key, a.valueVi]),
      chg: ex85044019Shared.attributes.map((a) => [a.key, a.valueVi]),
    }));

  // 33 câu ví dụ công khai chuẩn GB/T & 1688 (24 câu từ kit cho 8 khóa + 9 câu cho loadIndex/speedRating/connectorType):
  // Trước (0247d8813): 0/33 trúng đúng khóa (21 rỗng, 12 gán nhầm sang voltage/netWeight/storageCapacity+volumeMl/material/liftCapacity).
  // Sau (R2): 33/33 trích trúng 1-đối-1 đúng khóa + đúng giá trị, kèm nhãn meltIndex có ngữ cảnh MFR(g/10min)/MFI(g/10min)/熔指(MFR).
  const LO3_PUBLIC_33 = [
    ['baseOilType', '基础油类型：全合成PAO四类基础油', '基础油类型', '全合成PAO四类基础油'],
    ['baseOilType', '润滑油基础油：深度精制矿物油（II类）', '润滑油基础油', '深度精制矿物油（II类）'],
    ['baseOilType', '机油类型：半合成油', '机油类型', '半合成油'],
    ['applicationSurface', '适用基材：冷轧钢板、镀锌板、铝合金', '适用基材', '冷轧钢板、镀锌板、铝合金'],
    ['applicationSurface', '粘接材质：金属、玻璃、陶瓷、ABS塑料', '粘接材质', '金属、玻璃、陶瓷、ABS塑料'],
    ['applicationSurface', '适用表面：真皮、木质家具、光面鞋面', '适用表面', '真皮、木质家具、光面鞋面'],
    ['meltIndex', '熔体质量流动速率：12 g/10min (230°C/2.16kg)', '熔体质量流动速率', '12 g/10min (230°C/2.16kg)'],
    ['meltIndex', '熔融指数：2.0 g/10min', '熔融指数', '2.0 g/10min'],
    ['meltIndex', '熔指(MFI)：8 g/10min', '熔指(MFI)', '8 g/10min'],
    ['cylinderCount', '气缸数：4缸', '气缸数', '4缸'],
    ['cylinderCount', '缸数排列：直列6缸', '缸数排列', '直列6缸'],
    ['cylinderCount', '汽缸数：2', '汽缸数', '2'],
    ['operatingWeight', '整机工作质量：21900 kg', '整机工作质量', '21900 kg'],
    ['operatingWeight', '操作重量：5.8吨', '操作重量', '5.8吨'],
    ['operatingWeight', '工作重量：17200 kg', '工作重量', '17200 kg'],
    ['bucketCapacity', '标准斗容：1.0 m³', '标准斗容', '1.0 m³'],
    ['bucketCapacity', '铲斗容量：3.0 m³', '铲斗容量', '3.0 m³'],
    ['bucketCapacity', '挖斗容量：0.22 m³', '挖斗容量', '0.22 m³'],
    ['voltagePrimary', '一次侧电压：22 kV', '一次侧电压', '22 kV'],
    ['voltagePrimary', '初级电压：380V AC', '初级电压', '380V AC'],
    ['voltagePrimary', '原边电压：10 kV', '原边电压', '10 kV'],
    ['voltageSecondary', '二次侧电压：0.4 kV', '二次侧电压', '0.4 kV'],
    ['voltageSecondary', '次级电压：220V / 110V', '次级电压', '220V / 110V'],
    ['voltageSecondary', '副边电压：24V DC', '副边电压', '24V DC'],
    ['loadIndex', '负荷指数：91', '负荷指数', '91'],
    ['loadIndex', '载重指数：121/118', '载重指数', '121/118'],
    ['loadIndex', '轮胎载荷指数：94', '轮胎载荷指数', '94'],
    ['speedRating', '速度级别：V', '速度级别', 'V'],
    ['speedRating', '速度符号：H', '速度符号', 'H'],
    ['speedRating', '轮胎速度等级：W', '轮胎速度等级', 'W'],
    ['connectorType', '连接器类型：GX16-4P', '连接器类型', 'GX16-4P'],
    ['connectorType', '端子类型：冷压环形端子', '端子类型', '冷压环形端子'],
    ['connectorType', '接插件类型：2.54mm排针插座', '接插件类型', '2.54mm排针插座'],
  ];
  const badPublic33 = [];
  for (const [expKey, line, expLbl, expVal] of LO3_PUBLIC_33) {
    const ps = pairsFromText(line);
    const rows = extractZhSpecs({ specs: line });
    const ok = ps.length === 1 && ps[0].label === expLbl && ps[0].value === expVal
      && rows.length === 1 && rows[0].key === expKey && rows[0].value === expVal && rows[0].ambiguous === false;
    if (!ok) badPublic33.push({ expKey, line, ps, rows });
  }
  const exMfiCtx = extractZhSpecs({
    specs: [
      { key: 'MFR(g/10min)', value: '12' },
      { key: 'MFI(g/10min)', value: '8' },
      { key: '熔指(MFR)', value: '15 g/10min' },
      { key: '熔流率(MFR)', value: '6.5 g/10min' },
      { key: '熔融指数(MFI)', value: '2.0 g/10min' },
      { key: '熔融指数(MFR)', value: '4.0 g/10min' },
    ],
  });
  check('#141 lô 3 (c): 33/33 ví dụ công khai GB/T & 1688 trích trúng 1-đối-1 (trước 0/33 → sau 33/33) và 6 nhãn meltIndex gắn ngữ cảnh MFR/MFI khớp sạch',
    LO3_PUBLIC_33.length === 33
      && badPublic33.length === 0
      && exMfiCtx.length === 6
      && exMfiCtx.every((r) => r.key === 'meltIndex' && r.ambiguous === false),
    JSON.stringify({ badPublic33, exMfiCtx }));

  // Đo kiểm Trước/Sau trên missingStructured cho toàn bộ 11 khóa mới (8 nhóm/mã thật).
  const LO3_MISSING_CASES = [
    ['34031111', 'Dầu bôi trơn', [{ key: '粘度等级', value: 'SAE 10W-40' }, { key: '剂型', value: '液体' }], [{ key: '基础油类型', value: '全合成PAO' }], ['baseOilType']],
    ['34051000', 'Xi đánh bóng', [{ key: '剂型', value: '膏状' }], [{ key: '适用表面', value: '真皮' }], ['applicationSurface']],
    ['39021030', 'Hạt nhựa PP', [{ key: '塑料种类', value: 'PP' }, { key: '产品形态', value: '颗粒' }], [{ key: '熔融指数', value: '12 g/10min' }], ['meltIndex']],
    ['84081010', 'Động cơ diesel', [{ key: '发动机排量', value: '3900cc' }, { key: '额定功率', value: '95kW' }, { key: '燃料类型', value: '柴油' }], [{ key: '气缸数', value: '4缸' }], ['cylinderCount']],
    ['84295200', 'Máy xúc đào bánh xích', [{ key: '额定功率', value: '112kW' }, { key: '型号', value: 'SY215C' }], [{ key: '整机工作质量', value: '21900 kg' }, { key: '标准斗容', value: '1.0 m³' }], ['operatingWeight', 'bucketCapacity']],
    ['85043119', 'Máy biến áp lực dầu', [{ key: '额定功率', value: '500kVA' }, { key: '额定频率', value: '50Hz' }], [{ key: '一次侧电压', value: '22 kV' }, { key: '二次侧电压', value: '0.4 kV' }], ['voltagePrimary', 'voltageSecondary']],
    ['85043119', 'Máy biến áp lực dầu (nhãn chung)', [{ key: '额定功率', value: '500kVA' }, { key: '额定频率', value: '50Hz' }], [{ key: '输入电压', value: '22 kV' }, { key: '输出电压', value: '0.4 kV' }], ['voltagePrimary', 'voltageSecondary']],
    ['40111000', 'Lốp xe ô tô con mới', [{ key: '轮胎规格', value: '205/55R16' }, { key: '轮胎层级', value: '4PR' }, { key: '橡胶种类', value: '合成橡胶' }], [{ key: '负荷指数', value: '91' }, { key: '速度级别', value: 'V' }], ['loadIndex', 'speedRating']],
    ['85369012', 'Đầu nối cáp điện', [{ key: '额定电压', value: '250V' }, { key: '额定电流', value: '10A' }, { key: '极数', value: '4P' }, { key: '型号', value: 'GX16-4P' }, { key: '外形尺寸', value: '45x16mm' }, { key: '用途', value: '工业信号线缆连接' }], [{ key: '连接器类型', value: '航空插头' }], ['connectorType']],
  ];
  const badMissingLo3 = [];
  for (const [hs, tenHang, baseSpecs, addedSpecs, targetKeys] of LO3_MISSING_CASES) {
    const beforeMiss = missingStructured(hs, { tenHang, specsZh: baseSpecs }).map((m) => m.key);
    const afterMiss = missingStructured(hs, { tenHang, specsZh: [...baseSpecs, ...addedSpecs] }).map((m) => m.key);
    if (!targetKeys.every((k) => beforeMiss.includes(k)) || afterMiss.length !== 0) {
      badMissingLo3.push({ hs, targetKeys, beforeMiss, afterMiss });
    }
  }
  check('#141 lô 3 (d): missingStructured trên 8 nhóm/mã thật phủ trọn 11 khóa mới (có nhãn ZH → giảm về 0 ô thiếu)',
    badMissingLo3.length === 0, JSON.stringify(badMissingLo3));

  // Hồi quy bảo vệ toàn bộ khóa cũ + chống cướp khóa R2 (BLOCKER-1..3 + 3 sạch hóa kiểm toán 968fc457).
  const PRESERVED_OLD_LO3 = [
    ['电压', ['voltage']],
    ['额定电压', ['voltage']],
    ['工作电压', ['voltage']],
    ['输出', ['outputVoltage']],
    ['转速', ['rpm']],
    ['额定转速', ['rpm']],
    ['打印速度', ['printSpeed']],
    ['载重', ['liftCapacity']],
    ['额定载重', ['liftCapacity']],
    ['起重量', ['liftCapacity']],
    ['承重', ['liftCapacity']],
    ['重量', ['netWeight']],
    ['净重', ['netWeight']],
    ['手机重量', ['netWeight']],
    ['整机重量', ['netWeight']],
    ['容量', ['storageCapacity', 'volumeMl']],
    ['容积', ['volumeMl']],
    ['电熨斗容量', ['storageCapacity', 'volumeMl']],
    ['漏斗容量', ['storageCapacity', 'volumeMl']],
    ['料斗容量', ['storageCapacity', 'volumeMl']],
    ['料斗容积', ['volumeMl']],
    ['材质', ['material']],
    ['外壳材质', ['material']],
    ['品类', ['garmentType']],
    ['连接方式', ['connectivity']],
    ['接口类型', ['connectivity']],
    ['接口', ['connectivity']],
    ['接口形式', ['connectivity']],
    ['插孔类型', ['poleCount']],
    ['插脚类型', ['poleCount']],
    ['接口尺寸', ['pipeDiameter']],
    ['轮胎层级', ['plyRating']],
    ['插头材质', ['material']],
    ['MFR料号', ['partNumber']],
    ['MFR型号', ['modelNumber']],
    ['MFR品牌', ['brand']],
    ['基础油品牌', ['brand']],
    ['基础油产地', ['origin']],
    ['基础油粘度', ['viscosityGrade']],
  ];
  const badPreservedLo3 = PRESERVED_OLD_LO3.filter(([lbl, exp]) => {
    const got = keysForLabel(lbl);
    return got.length !== exp.length || !exp.every((k) => got.includes(k));
  }).map(([lbl, exp]) => ({ lbl, exp, got: keysForLabel(lbl) }));
  check('#141 lô 3 (e1) không gãy/cướp khóa cũ (R2): 39 nhãn cũ và ghép xuyên chương (MFR料号/MFR型号/MFR品牌, 整机重量, 电熨斗容量/漏斗容量/料斗容积, 基础油品牌/产地/粘度) giữ đúng khóa gốc',
    badPreservedLo3.length === 0, JSON.stringify(badPreservedLo3));

  const GUARDED_OUT_LO3 = [
    '油品', '基础油', '基础油闪点', '表面', '基材', '流动性', '流动速率', '指数',
    'MFR', 'MFI', 'MFI认证', '是否MFI认证', '苹果MFI芯片',
    '气缸', '缸数', '油缸数量', '液压缸数量',
    '质量', '机重', '裸机重', '手机重', '单机重', '主机重', '空机重', '整机重',
    '铲斗', '输入', '高压', '低压', '负荷', '载荷', '速度', '额定速度', '最高速度',
    '连接器', '接头', '接头类型', '水管接头类型', '接插件', '端子', '插头', '排针', '端子间距', '排针间距',
  ];
  check('#141 lô 3 (e2) chống khớp con R2: 44 nhãn trần/nguy hiểm (MFR/MFI/MFI认证, 机重/裸机重/手机重, 缸数/油缸数量, 接头类型, 基础油) giữ ngoài cả hai từ điển',
    GUARDED_OUT_LO3.every((lbl) => keysForLabel(lbl).length === 0 && !isNoiseLabel(lbl)),
    JSON.stringify(GUARDED_OUT_LO3.filter((lbl) => keysForLabel(lbl).length > 0 || isNoiseLabel(lbl))
      .map((lbl) => ({ lbl, ks: keysForLabel(lbl), noise: isNoiseLabel(lbl) }))));

  const b0GuardLo3 = chuanHoaB0({
    moTaKhach: 'Cáp sạc Lightning chứng nhận MFI và phụ kiện ống thủy lực',
    thongSoZh: [
      { key: '材质', value: 'ABS' },
      { key: 'MFI认证', value: 'Apple C94 20W' },
      { key: '是否MFI认证', value: '是' },
      { key: '苹果MFI芯片', value: 'C94' },
      { key: '裸机重', value: '180g' },
      { key: '手机重', value: '195g' },
      { key: '油缸数量', value: '2' },
      { key: '液压缸数量', value: '4' },
      { key: '接头类型', value: '20mm' },
      { key: '基础油闪点', value: '220C' },
      { key: '速度', value: '100mm/s' },
      { key: '负荷', value: '50N' },
      { key: '端子间距', value: '2.54mm' },
      { key: '高压', value: '10MPa' },
      { key: '质量', value: 'A级' },
      { key: '基材', value: 'FR-4' },
    ],
  });
  check('#141 lô 3 (e3) chuanHoaB0 R2: không rò rỉ bất kỳ khóa nào trong 11 khóa mới từ MFI认证/裸机重/油缸数量/接头类型/nhãn trần',
    b0GuardLo3.thuocTinhDaXacMinh?.material === 'ABS'
      && LO3_KEYS_11.every((k) => !(k in (b0GuardLo3.thuocTinhDaXacMinh || {}))),
    JSON.stringify(b0GuardLo3.thuocTinhDaXacMinh));

  // End-to-end buildDeclarationSheet (stub LLM, không mạng) cho 85043119, 40111000, 85369012 + hồi quy chống cướp khóa R2.
  const origLlmLo3 = llmTier.callLLMJson;
  try {
    llmTier.callLLMJson = async (system, user) => {
      if (system.includes('THÔNG SỐ SẢN PHẨM')) {
        const u = JSON.parse(user);
        const attrs = [];
        for (const t of u.translate || []) {
          if (t.key === 'rubberType' && t.valueZh === '合成橡胶') attrs.push({ key: 'rubberType', valueVi: 'cao su tổng hợp', sourceId: 'specs', evidenceText: '橡胶种类：合成橡胶' });
          if (t.key === 'application' && t.valueZh === '配电变压') attrs.push({ key: 'application', valueVi: 'biến áp phân phối điện', sourceId: 'specs', evidenceText: '用途：配电变压' });
          if (t.key === 'application' && t.valueZh === '轿车行驶') attrs.push({ key: 'application', valueVi: 'lốp xe ô tô con', sourceId: 'specs', evidenceText: '用途：轿车行驶' });
          if (t.key === 'application' && t.valueZh === '线缆连接') attrs.push({ key: 'application', valueVi: 'nối dây cáp tín hiệu', sourceId: 'specs', evidenceText: '用途：线缆连接' });
          if (t.key === 'connectorType' && t.valueZh === '冷压环形端子') attrs.push({ key: 'connectorType', valueVi: 'đầu cốt tròn bấm dây', sourceId: 'specs', evidenceText: '端子类型：冷压环形端子' });
        }
        return { json: { attributes: attrs }, provider: 'stub', model: 'stub' };
      }
      return {
        json: {
          declaration: {
            tenHang: 'Hàng kiểm thử lô 3',
            thanhPhanCauTao: 'đồng và nhựa',
            congDung: 'công nghiệp',
            nhanHieu: 'TestBrand',
            model: 'T-03',
            thongSoKyThuat: [],
            xuatXu: 'Trung Quốc',
            tinhTrang: 'Mới hoàn toàn',
          },
        },
        provider: 'stub',
        model: 'stub-describe',
      };
    };

    const sheet8504 = await buildDeclarationSheet({
      hsCode: '85043119',
      titleZh: '油浸式电力变压器500kVA',
      specsZh: [
        { key: '额定功率', value: '500kVA' },
        { key: '一次侧电压', value: '22kV' },
        { key: '二次侧电压', value: '0.4kV' },
        { key: '额定频率', value: '50Hz' },
        { key: '材质', value: '铜' },
        { key: '外形尺寸', value: '1400x950x1350mm' },
        { key: '品牌', value: 'PowerGrid' },
        { key: '型号', value: 'S11-500' },
        { key: '用途', value: '配电变压' },
      ],
    });
    const f8504 = (k) => sheet8504.json?.fields?.find((x) => x.key === k);
    check('#141 lô 3 (f1) declaration-sheet 85043119: điền đủ voltagePrimary (22kV) + voltageSecondary (0.4kV), missing rỗng',
      sheet8504.status === 200
        && f8504('voltagePrimary')?.valueVi === '22kV' && f8504('voltagePrimary')?.status === 'HAVE'
        && f8504('voltageSecondary')?.valueVi === '0.4kV' && f8504('voltageSecondary')?.status === 'HAVE'
        && sheet8504.json.missing.length === 0,
      JSON.stringify({ vp: f8504('voltagePrimary'), vs: f8504('voltageSecondary'), missing: sheet8504.json?.missing }));

    const sheet4011 = await buildDeclarationSheet({
      hsCode: '40111000',
      titleZh: '轿车子午线轮胎205/55R16 91V',
      specsZh: [
        { key: '轮胎规格', value: '205/55R16' },
        { key: '轮胎层级', value: '4PR' },
        { key: '橡胶种类', value: '合成橡胶' },
        { key: '载重指数', value: '91' },
        { key: '速度级别', value: 'V' },
        { key: '材质', value: '橡胶' },
        { key: '外形尺寸', value: '632x205mm' },
        { key: '品牌', value: 'RoadMaster' },
        { key: '型号', value: 'RM-205' },
        { key: '用途', value: '轿车行驶' },
      ],
    });
    const f4011 = (k) => sheet4011.json?.fields?.find((x) => x.key === k);
    check('#141 lô 3 (f2) declaration-sheet 40111000: 载重指数(91) → loadIndex (không rơi liftCapacity) và 速度级别(V) → speedRating, missing rỗng',
      sheet4011.status === 200
        && f4011('loadIndex')?.valueVi === '91' && f4011('loadIndex')?.status === 'HAVE'
        && f4011('speedRating')?.valueVi === 'V' && f4011('speedRating')?.status === 'HAVE'
        && !(sheet4011.json.extras || []).some((e) => e.key === 'liftCapacity')
        && sheet4011.json.missing.length === 0,
      JSON.stringify({ li: f4011('loadIndex'), sr: f4011('speedRating'), extras: sheet4011.json?.extras, missing: sheet4011.json?.missing }));

    const sheet85369012 = await buildDeclarationSheet({
      hsCode: '85369012',
      titleZh: '冷压环形接线端子2.5mm2',
      specsZh: [
        { key: '额定电压', value: '250V' },
        { key: '额定电流', value: '10A' },
        { key: '极数', value: '1P' },
        { key: '端子类型', value: '冷压环形端子' },
        { key: '材质', value: '铜' },
        { key: '外形尺寸', value: '22x8mm' },
        { key: '品牌', value: 'TermiPro' },
        { key: '型号', value: 'RV2-5' },
        { key: '用途', value: '线缆连接' },
      ],
    });
    const f8536 = (k) => sheet85369012.json?.fields?.find((x) => x.key === k);
    check('#141 lô 3 (f3) declaration-sheet 85369012: 端子类型 → connectorType HAVE, missing rỗng',
      sheet85369012.status === 200
        && f8536('connectorType')?.valueVi === 'đầu cốt tròn bấm dây' && f8536('connectorType')?.status === 'HAVE'
        && sheet85369012.json.missing.length === 0,
      JSON.stringify({ ct: f8536('connectorType'), missing: sheet85369012.json?.missing }));

    // Hồi quy R2 chống cướp khóa xuyên chương (audit 968fc457):
    // 1) BLOCKER-1a: 85423100 với MFR料号 -> partNumber HAVE, 0 rò meltIndex.
    const sheet8542Mfr = await buildDeclarationSheet({
      hsCode: '85423100',
      titleZh: 'STM32微控制器芯片MFR料号测试',
      specsZh: [
        { key: 'MFR料号', value: 'STM32F103C8T6' },
        { key: 'MFR型号', value: 'STM32F103' },
        { key: 'MFR品牌', value: 'ST' },
        { key: '芯片功能', value: 'MCU' },
        { key: '芯片封装', value: 'LQFP-48' },
      ],
    });
    const all8542Mfr = [...(sheet8542Mfr.json?.fields || []), ...(sheet8542Mfr.json?.extras || [])];
    check('#141 lô 3 (g1) R2 chống cướp BLOCKER-1 (85423100): MFR料号 → partNumber HAVE, MFR型号 → modelNumber, MFR品牌 → brand, 0 rò meltIndex',
      sheet8542Mfr.status === 200
        && sheet8542Mfr.json?.fields?.find((x) => x.key === 'partNumber')?.status === 'HAVE'
        && sheet8542Mfr.json?.fields?.find((x) => x.key === 'partNumber')?.valueVi === 'STM32F103C8T6'
        && sheet8542Mfr.json?.fields?.find((x) => x.key === 'modelNumber')?.valueVi === 'STM32F103'
        && sheet8542Mfr.json?.fields?.find((x) => x.key === 'brand')?.valueVi === 'ST'
        && !all8542Mfr.some((x) => x.key === 'meltIndex' && x.valueVi),
      JSON.stringify({
        pn: sheet8542Mfr.json?.fields?.find((x) => x.key === 'partNumber'),
        mn: sheet8542Mfr.json?.fields?.find((x) => x.key === 'modelNumber'),
        br: sheet8542Mfr.json?.fields?.find((x) => x.key === 'brand'),
        melt: all8542Mfr.filter((x) => x.key === 'meltIndex'),
      }));

    // 2) BLOCKER-1b: 85444299 cáp Apple MFI认证 -> 0 rò meltIndex.
    const sheet8544Mfi = await buildDeclarationSheet({
      hsCode: '85444299',
      titleZh: '苹果数据线MFI认证C94',
      specsZh: [
        { key: 'MFI认证', value: 'Apple C94 20W' },
        { key: '线长', value: '1m' },
        { key: '品牌', value: 'Anker' },
        { key: '型号', value: 'A8632' },
      ],
    });
    const all8544Mfi = [...(sheet8544Mfi.json?.fields || []), ...(sheet8544Mfi.json?.extras || [])];
    check('#141 lô 3 (g2) R2 chống cướp BLOCKER-1 (85444299): MFI认证(Apple C94 20W) không rò meltIndex',
      sheet8544Mfi.status === 200 && !all8544Mfi.some((x) => x.key === 'meltIndex' && x.valueVi),
      JSON.stringify({ melt: all8544Mfi.filter((x) => x.key === 'meltIndex'), extras: sheet8544Mfi.json?.extras }));

    // 3) BLOCKER-2: 84433211 máy in với 整机重量: 5.2kg -> giữ netWeight, 0 rò operatingWeight.
    const sheet8443Wt = await buildDeclarationSheet({
      hsCode: '84433211',
      titleZh: '激光打印机整机重量测试',
      specsZh: [
        { key: '整机重量', value: '5.2kg' },
        { key: '品牌', value: 'PrintCo' },
        { key: '型号', value: 'P-100' },
      ],
    });
    const all8443Wt = [...(sheet8443Wt.json?.fields || []), ...(sheet8443Wt.json?.extras || [])];
    check('#141 lô 3 (g3) R2 chống cướp BLOCKER-2 (84433211): 整机重量(5.2kg) giữ netWeight và không rò operatingWeight',
      sheet8443Wt.status === 200
        && all8443Wt.some((x) => x.key === 'netWeight' && x.valueVi === '5.2kg')
        && !all8443Wt.some((x) => x.key === 'operatingWeight' && x.valueVi),
      JSON.stringify({ nw: all8443Wt.filter((x) => x.key === 'netWeight'), ow: all8443Wt.filter((x) => x.key === 'operatingWeight') }));

    // 4) BLOCKER-3: 电熨斗容量 (85164000), 漏斗容量 (39241000), 料斗容积 (84771010), 料斗容量 (84223000) -> về volumeMl (extractSpecs), 0 rò bucketCapacity trên cả extractSpecs lẫn buildDeclarationSheet.
    for (const [hsCap, titleCap, lblCap, valCap, expectSheetVol] of [
      ['85164000', '蒸汽电熨斗水箱测试', '电熨斗容量', '300ml', false],
      ['39241000', '塑料漏斗容量测试', '漏斗容量', '500ml', false],
      ['84771010', '注塑机料斗容积测试', '料斗容积', '50L', true],
      ['84223000', '包装机料斗容量测试', '料斗容量', '20L', false],
    ]) {
      const exCap = await extractSpecs({
        specsZh: [{ key: lblCap, value: valCap }],
        needKeys: ['volumeMl'],
      }, { llm: async () => ({ json: { attributes: [] } }) });
      const rCap = await buildDeclarationSheet({
        hsCode: hsCap,
        titleZh: titleCap,
        specsZh: [
          { key: lblCap, value: valCap },
          { key: '品牌', value: 'TestCo' },
          { key: '型号', value: 'C-01' },
        ],
      });
      const allCap = [...(rCap.json?.fields || []), ...(rCap.json?.extras || [])];
      check(`#141 lô 3 (g4) R2 chống cướp BLOCKER-3 (${hsCap}): ${lblCap}=${valCap} về volumeMl, 0 rò bucketCapacity`,
        exCap.llmUsed === false
          && exCap.attributes.some((a) => a.key === 'volumeMl' && a.valueVi === valCap)
          && !exCap.attributes.some((a) => a.key === 'bucketCapacity')
          && rCap.status === 200
          && (!expectSheetVol || allCap.some((x) => x.key === 'volumeMl' && x.valueVi === valCap))
          && !allCap.some((x) => x.key === 'bucketCapacity' && x.valueVi),
        JSON.stringify({ ex: exCap.attributes, vm: allCap.filter((x) => x.key === 'volumeMl'), bc: allCap.filter((x) => x.key === 'bucketCapacity') }));
    }

    // 5) Sạch hóa connectorType: phụ kiện ống 73079900 với 接头类型: 20mm -> 0 rò connectorType.
    const sheet7307Pipe = await buildDeclarationSheet({
      hsCode: '73079900',
      titleZh: '不锈钢管件接头类型20mm',
      specsZh: [
        { key: '接头类型', value: '20mm' },
        { key: '材质', value: '304不锈钢' },
        { key: '品牌', value: 'PipeCo' },
        { key: '型号', value: 'DN20' },
      ],
    });
    const all7307 = [...(sheet7307Pipe.json?.fields || []), ...(sheet7307Pipe.json?.extras || [])];
    check('#141 lô 3 (g5) R2 sạch hóa connectorType (73079900): 接头类型(20mm) trên phụ kiện ống không rò connectorType',
      sheet7307Pipe.status === 200 && !all7307.some((x) => x.key === 'connectorType' && x.valueVi),
      JSON.stringify({ ct: all7307.filter((x) => x.key === 'connectorType'), extras: sheet7307Pipe.json?.extras }));
  } finally {
    llmTier.callLLMJson = origLlmLo3;
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
