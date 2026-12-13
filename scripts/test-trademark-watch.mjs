#!/usr/bin/env node
import './test-isolate-data.mjs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(rootDir, 'package.json'));
const {
  checkTrademarkRisk,
  checkTrademarkRiskEnriched,
  searchWatchlist,
  findMarks,
  normalizeMark,
  extractCjkNormalized,
  isGenericBrand,
  isChinaOrigin,
  scoreCnExport,
  hsChaptersForNice,
  mergeNiceClasses,
  watchlistStats,
} = require('./lib/trademark-watch');

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) {
    passed += 1;
    console.log(`PASS ${name}`);
  } else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

// normalize
check('normalizeMark bỏ dấu + ký tự đặc biệt', normalizeMark('V-Power®') === 'v power');

// nice -> hs
check('hsChaptersForNice(9) gồm 85', hsChaptersForNice([9]).includes('85'));

// findMarks: token 1 từ
check('findMarks tìm VPOWER trong câu', findMarks('lô hàng nhớt VPOWER 5L').some((m) => m.key === 'VPOWER'));
// không match substring nhiễu (vpowerful không phải vpower token)
check('findMarks không match substring nhiễu', !findMarks('superpowerful battery').some((m) => m.key === 'VPOWER'));

// checkTrademarkRisk: brand khớp
const r1 = checkTrademarkRisk({ brand: 'VPOWER', hsCode: '27101990' });
check('VPOWER matched', r1.matched === true);
check('VPOWER có riskLevel', !!r1.riskLevel);
check('VPOWER classMatch true ở chương 27 (nhóm Nice 4)', r1.matches[0].classMatch === true);
check('VPOWER có legalBasis', Array.isArray(r1.legalBasis) && r1.legalBasis.length > 0);
check('VPOWER có disclaimer', typeof r1.disclaimer === 'string');
check('VPOWER có recommendations', r1.matches[0].recommendations.length > 0);

// cross-check: HS chương lệch nhóm đăng ký -> classMatch false + hạ bậc
const r2 = checkTrademarkRisk({ brand: 'VPOWER', hsCode: '61091000' }); // quần áo, chương 61
check('VPOWER chương 61 classMatch=false', r2.matches[0].classMatch === false);

// không khớp -> matched false
const r3 = checkTrademarkRisk({ brand: 'ThươngHiệuKhôngTồnTại123', hsCode: '85171300' });
check('nhãn lạ -> matched false', r3.matched === false);

// search watchlist
const s = searchWatchlist('honda');
check('searchWatchlist honda có kết quả', s.length > 0 && s[0].mark === 'Honda');

// --- Trục XUẤT KHẨU Trung Quốc (GACC) ---
check('isChinaOrigin nhận "China"', isChinaOrigin('China') === true);
check('isChinaOrigin nhận "Trung Quốc"', isChinaOrigin('Trung Quốc') === true);
check('isChinaOrigin nhận "CN"', isChinaOrigin('CN') === true);
check('isChinaOrigin nhận "中国"', isChinaOrigin('中国') === true);
check('isChinaOrigin từ chối "Vietnam"', isChinaOrigin('Vietnam') === false);

// scoreCnExport: chỉ áp dụng khi origin TQ
check('scoreCnExport null khi origin không phải TQ', scoreCnExport({ cn: { gaccRecorded: true, verified: true } }, 'Japan') === null);
check('scoreCnExport CRITICAL khi GACC recorded + verified + origin TQ',
  scoreCnExport({ cn: { gaccRecorded: true, verified: true } }, 'CN').level === 'CRITICAL');
check('scoreCnExport HIGH khi GACC recorded chưa verified',
  scoreCnExport({ cn: { gaccRecorded: true, verified: false } }, 'CN').level === 'HIGH');
check('scoreCnExport WATCH khi nhãn TQ chưa rõ GACC',
  scoreCnExport({ cn: {} }, 'China').level === 'WATCH');

// checkTrademarkRisk với origin TQ (seed VPOWER chưa GACC -> WATCH + fromChina)
const cn1 = checkTrademarkRisk({ brand: 'VPOWER', hsCode: '27101990', origin: 'China' });
check('origin TQ -> fromChina true', cn1.fromChina === true);
check('origin TQ -> match có cnExportRisk', cn1.matches[0].cnExportRisk !== null && cn1.matches[0].cnExportRisk !== undefined);
check('origin TQ -> legalBasis gồm điều khoản TQ', cn1.legalBasis.some((s) => /GACC|Trung Quốc/.test(s)));
check('origin TQ -> recommendations nhắc cửa khẩu xuất', cn1.matches[0].recommendations.some((r) => /XUẤT|xuất/.test(r)));

// origin không phải TQ -> không có cnExportRisk
const cn2 = checkTrademarkRisk({ brand: 'VPOWER', hsCode: '27101990', origin: 'Germany' });
check('origin Đức -> fromChina false', cn2.fromChina === false);
check('origin Đức -> cnExportRisk null', cn2.matches[0].cnExportRisk === null);

// vnImportRisk luôn tách riêng
check('match có vnImportRisk', !!cn1.matches[0].vnImportRisk && typeof cn1.matches[0].vnImportRisk.level === 'string');

// stats
const st = watchlistStats();
check('watchlistStats total > 0', st.total > 0);
check('watchlistStats có bySource.seed', st.bySource.seed > 0);
check('watchlistStats có gaccRecorded field', typeof st.gaccRecorded === 'number');

check('mergeNiceClasses gộp không ghi đè',
  JSON.stringify(mergeNiceClasses([7, 9, 11], [35])) === JSON.stringify([7, 9, 11, 35]));
check('mergeNiceClasses bỏ số rác', mergeNiceClasses([7, 0, 99, 'x'], [11]).join(',') === '7,11');

const kamoerPump = checkTrademarkRisk({ brand: 'Kamoer', hsCode: '84137090' });
check('Kamoer bơm ch.84 classMatch=true (không mất vì class 35 dịch vụ)', kamoerPump.matched && kamoerPump.matches[0].classMatch === true);
check('Kamoer registry vẫn ghi class 35',
  (findMarks('Kamoer')[0].registeredNiceClasses || []).includes(35));
check('Kamoer giữ class hàng hoá 7/9/11',
  (findMarks('Kamoer')[0].goodsNiceClasses || []).includes(7));
const kamoerCloth = checkTrademarkRisk({ brand: 'Kamoer', hsCode: '61091000' });
check('Kamoer quần áo ch.61 classMatch=false', kamoerCloth.matches[0].classMatch === false);

// --- #141: Nhãn hiệu chữ Hán, isGenericBrand CJK, zhAliases & chặn phủ định ---
check('extractCjkNormalized trích cụm Hán', extractCjkNormalized('MAXXIS玛吉斯 / 品牌：华为') === '玛吉斯 品牌 华为');

const genericBrands = [
  '中性', '中性包装', '中性包裝', '中性品牌', '无品牌', '無品牌', '无牌', '無牌',
  '无商标', '無商標', '无标', '無標', '白牌', '自主品牌', '自有品牌', '其他', '其它', '无', '無',
  'OEM/中性', 'OEM / 无牌', '中性/No Brand', '品牌：无品牌', '商標：無品牌', '---', '/', '   ', '',
];
for (const b of genericBrands) {
  check(`isGenericBrand("${b}") === true`, isGenericBrand(b) === true);
}

const realBrands = [
  '华为', '小米', '海康威视', '大疆', '侨柠', '卡班娜', '柚莎', '无印良品', '無印良品',
  'MAXXIS玛吉斯', 'Schneider Electric', 'OEM/华为', 'ソニー', '삼성',
];
for (const b of realBrands) {
  check(`isGenericBrand("${b}") === false`, isGenericBrand(b) === false);
}

// findMarks / checkTrademarkRisk với chữ Hán (brand vs text) & aliases
const hw = checkTrademarkRisk({ brand: '华为', hsCode: '85171300' });
check('华为 ch.85 -> Huawei exact, classMatch=true',
  hw.matched === true && hw.matches[0].mark === 'Huawei' && hw.matches[0].matchType === 'exact' && hw.matches[0].classMatch === true);

const hwRouter = checkTrademarkRisk({ text: '华为 Router 5G', hsCode: '85176299' });
check('华为 Router 5G còn phần Latin -> matchType token (không gắn exact)',
  hwRouter.matched === true && hwRouter.matches[0].mark === 'Huawei' && hwRouter.matches[0].matchType === 'token');

check('văn bản "华为路由器" -> Huawei matched',
  checkTrademarkRisk({ text: '华为路由器', hsCode: '85176299' }).matches?.[0]?.mark === 'Huawei');
check('văn bản "路由器 华为" -> Huawei matched',
  checkTrademarkRisk({ text: '路由器 华为', hsCode: '85176299' }).matches?.[0]?.mark === 'Huawei');
check('văn bản "中华为人民服务" (bên trái là chữ Hán) -> matched false',
  checkTrademarkRisk({ text: '中华为人民服务', hsCode: '71171990' }).matched === false);

// zhBrandOnly: khớp ở ô brand và sau nhãn trường tường minh ("品牌：", "商标:"), KHÔNG khớp bừa trong text tự do
for (const [b, exp] of [['美的', 'Midea'], ['小米', 'Xiaomi'], ['苹果', 'Apple']]) {
  const rb = checkTrademarkRisk({ brand: b, hsCode: '85171300' });
  check(`brand "${b}" (zhBrandOnly) -> ${exp} exact`,
    rb.matched === true && rb.matches[0].mark === exp && rb.matches[0].matchType === 'exact');
}
check('text có nhãn trường "品牌：美的电风扇" -> Midea matched',
  checkTrademarkRisk({ text: '品牌：美的电风扇', hsCode: '84145110' }).matches?.[0]?.mark === 'Midea');
check('text có nhãn trường "品牌：美的 电风扇" -> Midea matched',
  checkTrademarkRisk({ text: '品牌：美的 电风扇', hsCode: '84145110' }).matches?.[0]?.mark === 'Midea');
check('text có nhãn trường "商标:小米" -> Xiaomi matched',
  checkTrademarkRisk({ text: '商标:小米', hsCode: '85171300' }).matches?.[0]?.mark === 'Xiaomi');

// Ca âm tính đời thực trên văn bản tự do (chống dương tính giả zhBrandOnly)
const freeTextFalsePositives = [
  '精美的LED台灯', '完美的复古吊灯', '欧美的开关面板', '优美的电风扇',
  '全自动小米碾米机', '有机黄小米500g', '新鲜小米辣',
  '新鲜红富士苹果', '浓缩苹果汁', '苹果绿LED小夜灯',
  '大金属机身交流电机', '大金色LED吊灯',
  '夏日立式电风扇', '冬日立式取暖器', 'LED台灯 当日立发',
  '5000毫安克重200g移动电源', '盛大华美刺绣桌布',
  '三星级酒店专用灯具', '红双喜三星乒乓球',
  '日本田园风格陶瓷花瓶', '儿童联想益智拼图', '飞黄腾达陶瓷摆件',
];
for (const txt of freeTextFalsePositives) {
  check(`âm tính văn bản tự do "${txt}" -> matched false`,
    checkTrademarkRisk({ text: txt, hsCode: '85365090' }).matched === false);
}

const hik = checkTrademarkRisk({ text: '海康威视摄像头', hsCode: '85258900' });
check('海康威视摄像头 -> Hikvision token',
  hik.matched === true && hik.matches.some((m) => m.mark === 'Hikvision' && m.matchType === 'token'));

const maxxisBi = checkTrademarkRisk({ brand: 'MAXXIS玛吉斯', hsCode: '40111000' });
check('MAXXIS玛吉斯 ch.40 -> Maxxis, classMatch=true',
  maxxisBi.matched === true && maxxisBi.matches[0].mark === 'Maxxis' && maxxisBi.matches[0].classMatch === true);

const maxxisZh = checkTrademarkRisk({ brand: '玛吉斯', hsCode: '40111000' });
check('玛吉斯 thuần Hán ch.40 -> Maxxis exact, classMatch=true',
  maxxisZh.matched === true && maxxisZh.matches[0].mark === 'Maxxis' && maxxisZh.matches[0].matchType === 'exact' && maxxisZh.matches[0].classMatch === true);

for (const b of ['Schneider Electric', '施耐德', '施耐德电气', 'Schneider']) {
  const sc = checkTrademarkRisk({ brand: b, hsCode: '85365090' });
  check(`${b} ch.85 -> Schneider Electric, classMatch=true`,
    sc.matched === true && sc.matches[0].mark === 'Schneider Electric' && sc.matches[0].classMatch === true);
}
check('alias Latin không khớp chuỗi con nhiễu (schneiderism)',
  !findMarks('schneiderism breaker').some((m) => m.key === 'Schneider Electric'));

// Chặn phủ định tiếng Trung (cả trên text zhAliases lẫn trên brand zhBrandOnly) + nhiều lần xuất hiện
check('phủ định text "非华为配件" -> matched false', checkTrademarkRisk({ text: '非华为配件', hsCode: '85177900' }).matched === false);
check('phủ định text "不含西门子模块" -> matched false', checkTrademarkRisk({ text: '不含西门子模块', hsCode: '85371099' }).matched === false);
check('phủ định text "不带海康威视镜头" -> matched false', checkTrademarkRisk({ text: '不带海康威视镜头', hsCode: '85258900' }).matched === false);
check('phủ định text "无玛吉斯标志" -> matched false', checkTrademarkRisk({ text: '无玛吉斯标志', hsCode: '40111000' }).matched === false);
check('phủ định brand "不是小米充电器" -> matched false', checkTrademarkRisk({ brand: '不是小米充电器', hsCode: '85044019' }).matched === false);
check('phủ định brand "不带博世电机" -> matched false', checkTrademarkRisk({ brand: '不带博世电机', hsCode: '85011099' }).matched === false);
check('phủ định brand "无索尼标志" -> matched false', checkTrademarkRisk({ brand: '无索尼标志', hsCode: '85183090' }).matched === false);
check('nhiều lần đều phủ định "非华为，不是华为" -> matched false',
  checkTrademarkRisk({ text: '非华为，不是华为', hsCode: '85177900' }).matched === false);
check('1 lần phủ định + 1 lần khẳng định "非华为原装，华为兼容线" -> Huawei matched',
  checkTrademarkRisk({ text: '非华为原装，华为兼容线', hsCode: '85444299' }).matches?.some((m) => m.mark === 'Huawei') === true);

// searchWatchlist hỗ trợ chữ Hán (zhAliases + zhBrandOnly + tiền tố), alias Latin và chặn phủ định
check('searchWatchlist("华为") -> Huawei', searchWatchlist('华为').some((x) => x.mark === 'Huawei'));
check('searchWatchlist("美的") -> Midea', searchWatchlist('美的').some((x) => x.mark === 'Midea'));
check('searchWatchlist("小米") -> Xiaomi', searchWatchlist('小米').some((x) => x.mark === 'Xiaomi'));
check('searchWatchlist("施耐德") -> Schneider Electric', searchWatchlist('施耐德').some((x) => x.mark === 'Schneider Electric'));
check('searchWatchlist("玛吉斯") -> Maxxis', searchWatchlist('玛吉斯').some((x) => x.mark === 'Maxxis'));
check('searchWatchlist("Schneider") -> Schneider Electric', searchWatchlist('Schneider').some((x) => x.mark === 'Schneider Electric'));
check('searchWatchlist("海康") partial CJK -> Hikvision', searchWatchlist('海康').some((x) => x.mark === 'Hikvision'));
check('searchWatchlist("中性") nhãn chung -> rỗng', searchWatchlist('中性').length === 0);
for (const negQ of ['无 华为', '无"华为"', '无【华为】', '非华为', '非 华为', '不是小米', '無 华为']) {
  check(`searchWatchlist phủ định (${negQ}) -> rỗng`, searchWatchlist(negQ).length === 0);
}

// checkTrademarkRiskEnriched: gọi client cho nhãn Hán thật, KHÔNG gọi cho nhãn Hán chung
{
  const calls = [];
  const mockClient = {
    async checkRisk(params) {
      calls.push(params);
      return { level: 'GREEN', reasons: ['ok'], evidence: [], suggestions: [] };
    },
  };
  await checkTrademarkRiskEnriched({ brand: '侨柠', hsCode: '85365090', origin: 'CN' }, { client: mockClient });
  check('enriched gọi client khi brand là nhãn Hán thật ("侨柠")',
    calls.length === 1 && calls[0].brand === '侨柠');

  await checkTrademarkRiskEnriched({ brand: '中性', hsCode: '85365090', origin: 'CN' }, { client: mockClient });
  check('enriched KHÔNG gọi client khi brand là nhãn Hán chung ("中性")',
    calls.length === 1);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
