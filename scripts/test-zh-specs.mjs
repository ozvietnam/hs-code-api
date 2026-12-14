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
  // (ngoại trừ đúng 5 khóa ECUS/kiện/xuất xứ cố định đã định nghĩa trong heading-lexicon / declaration-sheet).
  const EXTRA_ECUS_KEYS = new Set(['netWeight', 'origin', 'packageDimensions', 'packageWeight', 'packageVolume']);
  const synKeys = Object.keys(synDict.keys || {});
  const badKeys = synKeys.filter((k) => !chapFields[k] && !EXTRA_ECUS_KEYS.has(k));
  check('bất biến 1: mọi khóa attribute-synonyms-zh đều thuộc chapter-declaration-fields hoặc 5 khóa ECUS/kiện/xuất xứ cố định',
    badKeys.length === 0 && synKeys.length >= 90, JSON.stringify({ badKeys, count: synKeys.length }));

  // Bất biến 2: 0 nhãn trùng nội bộ trong cùng 1 khóa và 0 xung đột chéo mới giữa 2 khóa khác nhau
  // (chỉ giữ đúng 7 nhãn đa nghĩa có chủ đích sẵn có trong lib/zh-specs.js).
  const INTENTIONAL_AMBIGUOUS = new Set(['容量', '功能', '主要功能', '镜片材质', '电池类型', '剂型', '适用对象']);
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
  check('bất biến 2b: 0 nhãn ZH xung đột chéo ngoài 7 nhãn đa nghĩa có chủ đích', unexpectedCrossKey.length === 0, JSON.stringify(unexpectedCrossKey));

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
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
