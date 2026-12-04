// Khung KTCN 2026 (data/ktcn-regime-2026.json, lib/policy-regime.js): /api/tax báo dòng nào còn dẫn
// danh mục đã bị thay, KHÔNG đổi nội dung chính sách; /api/ktcn-regime công khai.
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'regime-test-token';
process.env.HS_ACCESS_LOG = '0';

const { policyBasisReview, regimeStatusForCode, regimeSummary } = require('../lib/policy-regime.js');
const { lookup: lookupPlhq, registryReview, evaluateStatusAt, tinhTrangTaiNgay } = require('../lib/plhq-registry.js');
const { mapTaxLookup } = require('../lib/tax-mapper.js');
const { taxData } = require('../lib/data.js');
const regime = require('../data/ktcn-regime-2026.json');
const procedures = require('../data/policy-procedures.json');

let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`PASS ${name}`); } else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
};

// 1. Bánh mè 19059090 — ví dụ trong bài: KT ATTP theo QĐ 1182 → nay TT 28/2026/TT-BCT
const cake = mapTaxLookup('19059090');
const r1 = cake.policyBasisReview;
check('19059090: căn cứ cũ, đã bị thay', r1?.status === 'OUTDATED_BASIS' && r1.items[0].id === 'bct-attp-1182', JSON.stringify(r1));
check('19059090: văn bản thay là TT 28/2026/TT-BCT, hiệu lực 17/7/2026',
  r1?.items[0].replacedBy[0].code === '28/2026/TT-BCT' && r1.items[0].effectiveFrom === '2026-07-17' && r1.items[0].confidence === 'HIGH');
check('19059090: KHÔNG đổi policyByHs', /1182\/QĐ-BCT-PL2-2021/.test(cake.policyByHs || ''));

// 2. 1182 Phụ lục 1 (chất lượng nhóm 2) ≠ Phụ lục 2 (ATTP)
const phone = policyBasisReview('Hàng hóa KTCN về chất lượng SP HH nhóm 2 (1182/QĐ-BCT-PL1-2021)');
check('1182 PL1 → TT 33/2026/TT-BCT, không phải 28/2026', phone?.items.length === 1 && phone.items[0].replacedBy[0].code === '33/2026/TT-BCT', JSON.stringify(phone?.items));

// 3. Văn bản mới chưa tới ngày hiệu lực → UPCOMING, không coi là căn cứ cũ
const early = policyBasisReview('HH KTCN về an toàn thực phẩm (1182/QĐ-BCT-PL2-2021)', { asOf: '2026-07-10' });
check('trước 17/7/2026 → UPCOMING + NEEDS_REVIEW', early?.items[0].relation === 'UPCOMING' && early.status === 'NEEDS_REVIEW', JSON.stringify(early));

// 4. Không bắt nhầm
check('M12 (nguồn gen cây trồng) không khớp M1 kiểm dịch', policyBasisReview('Nguồn gen cây trồng cấm XK (01/2024/TT-BNNPTNT M12)') === null);
check('văn bản không thuộc diện thay → null', policyBasisReview('Hàng tiêu dùng QSD cấp NK (08/2023/TT-BCT - PL1.I)') === null);
check('cs trống → null', policyBasisReview('') === null && !('policyBasisReview' in mapTaxLookup('87032359')));
check('BLĐTBXH viết có Đ vẫn khớp', policyBasisReview('SPHH phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)')?.items[0].confidence === 'LOW');

// 5. Trích dẫn pháp luật trong warnings gắn trạng thái khung 2026
const car = mapTaxLookup('84281031');
const cites = [...(car.warnings?.legalCitations || []), ...(car.warnings?.legalDocs || [])];
check('legalCitations/legalDocs có regime2026 cho TT 12/2022/TT-BGTVT',
  cites.some((c) => /12\/2022\/TT-BGTVT/.test(c.code || '') && c.regime2026?.replacedBy?.includes('49/2026/TT-BXD')), JSON.stringify(cites.map((c) => c.code)));
check('regimeStatusForCode: số hiệu lạ → null', regimeStatusForCode('42/2019/TT-BCT') === null);

// 6. Toàn vẹn dữ liệu
const listCodes = new Set(regime.lists.map((l) => l.code));
check('mọi replacedBy đều có trong lists', regime.superseded.every((s) => s.replacedBy.every((c) => listCodes.has(c))),
  JSON.stringify(regime.superseded.flatMap((s) => s.replacedBy).filter((c) => !listCodes.has(c))));
check('mọi quy tắc có relation/confidence hợp lệ', regime.superseded.every((s) => ['REPLACED', 'LIKELY_REPLACED', 'REVIEW'].includes(s.relation) && ['HIGH', 'MEDIUM', 'LOW'].includes(s.confidence)));
check('REPLACED chỉ đi với HIGH (không khẳng định thay thế khi chưa chắc)', regime.superseded.every((s) => s.relation !== 'REPLACED' || s.confidence === 'HIGH'));
const rows = Object.values(taxData);
const dead = regime.superseded.filter((s) => !rows.some((r) => s.patterns.some((p) => new RegExp(p, 'i').test(String(r.cs || '').toUpperCase().replace(/Đ/g, 'D')))));
check('mọi quy tắc khớp ít nhất một dòng biểu thuế (không có quy tắc chết)', dead.length === 0, dead.map((d) => d.id).join());
const allItems = rows.flatMap((r) => (r.cs ? policyBasisReview(r.cs)?.items || [] : []));
check('toàn biểu thuế: mọi mục REPLACED (kể cả từ sổ cộng đồng) đều HIGH', allItems.every((i) => i.relation !== 'REPLACED' || i.confidence === 'HIGH'), JSON.stringify(allItems.filter((i) => i.relation === 'REPLACED' && i.confidence !== 'HIGH').slice(0, 3)));
const cakeDocs = [...(cake.warnings?.legalCitations || []), ...(cake.warnings?.legalDocs || [])].filter((c) => /1182/.test(c.code || ''));
check('19059090: trích dẫn 1182 trong warnings có regime2026 khớp quy tắc ATTP', cakeDocs.length > 0 && cakeDocs.every((c) => c.regime2026?.ruleId === 'bct-attp-1182'), JSON.stringify(cakeDocs.map((c) => [c.code, c.regime2026])));
check('regimeSummary không lộ regex', !JSON.stringify(regimeSummary()).includes('patterns'));

// 7. Bảng thủ tục đã theo khung mới
const proc = Object.values(procedures);
check('chất lượng: căn cứ NĐ 37/2026, nêu NĐ 132/2008 hết hiệu lực', /37\/2026\/NĐ-CP/.test(procedures['chat-luong'].legalBasis) && /hết hiệu lực/.test(procedures['chat-luong'].legalBasis));
check('không còn bộ đã sáp nhập trong cột ministry', proc.every((p) => !/BNNPTNT|BTNMT|BGTVT|BLĐTBXH|BTTTT/.test(p.ministry)), proc.map((p) => p.ministry).join(' | '));

// 8. /api/ktcn-regime công khai (không token)
const handler = require('../api/dataset.js');
const res = { _s: 0, _j: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, getHeader(k) { return this.headers[k]; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
await handler({ method: 'GET', url: '/api/dataset?resource=ktcn_regime', query: { resource: 'ktcn_regime' }, headers: {} }, res);
check('/api/ktcn-regime công khai, có NĐ 37/2026 + danh mục', res._s === 200 && res._j?.framework?.qualityDecree?.code === '37/2026/NĐ-CP' && res._j.lists.length >= 10, `${res._s} ${JSON.stringify(res._j).slice(0, 160)}`);

// 9. Bảo vệ hiệu lực văn bản tiền nhiệm khi văn bản thay thế TAM_NGUNG_HIEU_LUC hoặc CHUA_CO_HIEU_LUC tại ngày tờ khai KTSTQ (#2659)
const nd51 = lookupPlhq('51/2019/NĐ-CP');
check('plhq-registry xuất đủ hieuLucTu, hetHieuLucTu, tinhTrang, quanHeNguoc kèm tu_ngay',
  nd51?.hieuLucTu === '2019-08-01'
  && nd51?.hetHieuLucTu === '2027-01-05'
  && nd51?.quanHeNguoc?.bi_thay_the_boi?.[0]?.tu === '415/2026/NĐ-CP'
  && nd51?.quanHeNguoc?.bi_thay_the_boi?.[0]?.tu_ngay === '2027-01-05',
  JSON.stringify(nd51));

check('asOf trước hieuLucTu → CHUA_CO_HIEU_LUC; từ ngày hiệu lực → CON_HIEU_LUC',
  tinhTrangTaiNgay('169/2026/NĐ-CP', { asOf: '2026-06-15' }) === 'CHUA_CO_HIEU_LUC'
  && evaluateStatusAt('169/2026/NĐ-CP', { asOf: '2026-06-15' })?.active === false
  && tinhTrangTaiNgay('169/2026/NĐ-CP', { asOf: '2026-07-01' }) === 'CON_HIEU_LUC',
  JSON.stringify([
    evaluateStatusAt('169/2026/NĐ-CP', { asOf: '2026-06-15' }),
    evaluateStatusAt('169/2026/NĐ-CP', { asOf: '2026-07-01' }),
  ]));

// 9a. 15/2018/NĐ-CP ↔ 46/2026/NĐ-CP (TAM_NGUNG_HIEU_LUC): giữ tiền nhiệm đang sống, chỉ báo NEEDS_REVIEW + REPLACEMENT_SUSPENDED
if (lookupPlhq('46/2026/NĐ-CP')?.tinhTrang === 'TAM_NGUNG_HIEU_LUC') {
  const dg15 = evaluateStatusAt('15/2018/NĐ-CP', { asOf: '2026-12-04' });
  const pb15 = policyBasisReview('Kiểm tra nhà nước về ATTP (15/2018/NĐ-CP)', { asOf: '2026-12-04' });
  check('15/2018/NĐ-CP có văn bản thay thế 46/2026/NĐ-CP đang tạm ngưng → vẫn CON_HIEU_LUC, NEEDS_REVIEW + REPLACEMENT_SUSPENDED',
    dg15?.tinhTrang === 'CON_HIEU_LUC'
    && dg15?.protectedPredecessor === true
    && dg15?.protectionRelation === 'REPLACEMENT_SUSPENDED'
    && pb15?.status === 'NEEDS_REVIEW'
    && pb15?.items?.[0]?.relation === 'REPLACEMENT_SUSPENDED'
    && pb15?.items?.[0]?.replacedBy?.[0]?.code === '46/2026/NĐ-CP',
    JSON.stringify({ dg15, pb15 }));

  // Kể cả khi bản chụp đánh dấu nhầm tiền nhiệm là HET_HIEU_LUC nhưng mọi văn bản thay thế đều TAM_NGUNG_HIEU_LUC → không báo OUTDATED_BASIS
  const giaLap15Het = {
    registryVersion: '2026-12-03',
    citations: [{
      ...registryReview('Kiểm tra ATTP (15/2018/NĐ-CP)').citations[0],
      tinhTrang: 'HET_HIEU_LUC',
      tinhTrangGoc: 'HET_HIEU_LUC',
      hetHieuLucTu: null,
    }],
  };
  const pb15GiaLap = policyBasisReview('Kiểm tra ATTP (15/2018/NĐ-CP)', { asOf: '2026-12-04', registry: giaLap15Het });
  check('tiền nhiệm bị đánh dấu HET_HIEU_LUC nhưng văn bản thay duy nhất đang TAM_NGUNG_HIEU_LUC → cứu về CON_HIEU_LUC, NEEDS_REVIEW',
    evaluateStatusAt(giaLap15Het.citations[0], { asOf: '2026-12-04' })?.tinhTrang === 'CON_HIEU_LUC'
    && pb15GiaLap?.status === 'NEEDS_REVIEW'
    && pb15GiaLap?.items?.[0]?.relation === 'REPLACEMENT_SUSPENDED',
    JSON.stringify(pb15GiaLap));

  // Ca ngược: dẫn trực tiếp chính văn bản đang tạm ngưng 46/2026/NĐ-CP → OUTDATED_BASIS + SUSPENDED
  const pb46 = policyBasisReview('Kiểm tra ATTP theo (46/2026/NĐ-CP)', { asOf: '2026-12-04' });
  check('CA NGƯỢC: dẫn trực tiếp 46/2026/NĐ-CP đang tạm ngưng → OUTDATED_BASIS + SUSPENDED',
    pb46?.status === 'OUTDATED_BASIS' && pb46?.items?.[0]?.relation === 'SUSPENDED',
    JSON.stringify(pb46));
}

// 9b. 51/2019/NĐ-CP ↔ 415/2026/NĐ-CP (CHUA_CO_HIEU_LUC đến 2027-01-05): trước mốc → NEEDS_REVIEW + UPCOMING; sau mốc → OUTDATED_BASIS + REPLACED
const pb51Truoc = policyBasisReview('Xử phạt VPHC KH&CN (51/2019/NĐ-CP)', { asOf: '2026-12-04' });
const pb51Sau = policyBasisReview('Xử phạt VPHC KH&CN (51/2019/NĐ-CP)', { asOf: '2027-02-01' });
check('51/2019/NĐ-CP trước 2027-01-05 → CON_HIEU_LUC + NEEDS_REVIEW (UPCOMING 415/2026/NĐ-CP)',
  tinhTrangTaiNgay('51/2019/NĐ-CP', { asOf: '2026-12-04' }) === 'CON_HIEU_LUC'
  && pb51Truoc?.status === 'NEEDS_REVIEW'
  && pb51Truoc?.items?.[0]?.relation === 'UPCOMING'
  && pb51Truoc?.items?.[0]?.effectiveFrom === '2027-01-05',
  JSON.stringify(pb51Truoc));
check('CA NGƯỢC: 51/2019/NĐ-CP tại 2027-02-01 (415/2026/NĐ-CP đã có hiệu lực) → HET_HIEU_LUC + OUTDATED_BASIS (REPLACED)',
  tinhTrangTaiNgay('415/2026/NĐ-CP', { asOf: '2027-02-01' }) === 'CON_HIEU_LUC'
  && tinhTrangTaiNgay('51/2019/NĐ-CP', { asOf: '2027-02-01' }) === 'HET_HIEU_LUC'
  && pb51Sau?.status === 'OUTDATED_BASIS'
  && pb51Sau?.items?.[0]?.relation === 'REPLACED',
  JSON.stringify(pb51Sau));

// 9c. KTSTQ 5 năm tại ngày tờ khai quá khứ (128/2020/NĐ-CP ↔ 169/2026/NĐ-CP và 11/2018/TT-BTTTT giáp ranh 31/12/2026)
const regKtstq = registryReview('Xử phạt VPHC hải quan (128/2020/NĐ-CP)', { asOf: '2024-06-15' });
const pbKtstq = policyBasisReview('Xử phạt VPHC hải quan (128/2020/NĐ-CP)', { asOf: '2024-06-15' });
const pbHienTai128 = policyBasisReview('Xử phạt VPHC hải quan (128/2020/NĐ-CP)', { asOf: '2026-12-04' });
check('KTSTQ tại 2024-06-15: 128/2020/NĐ-CP còn sống (expired=0, NEEDS_REVIEW/UPCOMING); tại 2026-12-04 đã REPLACED bởi 169/2026/NĐ-CP',
  regKtstq?.counts?.expired === 0
  && regKtstq?.citations?.[0]?.tinhTrang === 'CON_HIEU_LUC'
  && pbKtstq?.status === 'NEEDS_REVIEW'
  && pbKtstq?.items?.[0]?.relation === 'UPCOMING'
  && pbHienTai128?.status === 'OUTDATED_BASIS'
  && pbHienTai128?.items?.[0]?.relation === 'REPLACED',
  JSON.stringify({ regKtstq, pbKtstq, pbHienTai128 }));

check('giáp ranh 11/2018/TT-BTTTT (hetHieuLucTu 2026-12-31, 63/2026/TT-BKHCN hiệu lực 2027-01-01): không hở ngày 31/12/2026',
  tinhTrangTaiNgay('11/2018/TT-BTTTT', { asOf: '2026-12-31' }) === 'CON_HIEU_LUC'
  && policyBasisReview('Cấm NK CNTT QSD (11/2018/TT-BTTTT)', { asOf: '2026-12-31' })?.status === 'NEEDS_REVIEW'
  && tinhTrangTaiNgay('11/2018/TT-BTTTT', { asOf: '2027-01-01' }) === 'HET_HIEU_LUC'
  && policyBasisReview('Cấm NK CNTT QSD (11/2018/TT-BTTTT)', { asOf: '2027-01-01' })?.status === 'OUTDATED_BASIS');

// Ca ngược: tiền nhiệm có 2 văn bản thay thế, trong đó 1 văn bản ĐÃ CON_HIEU_LUC → không bảo vệ, phải báo OUTDATED_BASIS
const giaLapHonHop = {
  registryVersion: '2026-12-03',
  citations: [{
    cited: '99/2019/NĐ-CP',
    found: true,
    soHieu: '99/2019/NĐ-CP',
    ten: 'Văn bản giả lập có 1 thay thế đã hiệu lực và 1 chưa hiệu lực',
    tinhTrang: 'HET_HIEU_LUC',
    tinhTrangGoc: 'HET_HIEU_LUC',
    hieuLucTu: '2019-01-01',
    hetHieuLucTu: null,
    biThayTheBoi: ['169/2026/NĐ-CP', '415/2026/NĐ-CP'],
    biBaiBoBoi: [],
    quanHeNguoc: {
      bi_thay_the_boi: [
        { tu: '169/2026/NĐ-CP', quan_he: 'thay_the' },
        { tu: '415/2026/NĐ-CP', quan_he: 'thay_the', tu_ngay: '2027-01-05' },
      ],
    },
    hieuLucDaDoiChieu: true,
    xacMinh: 'NGUON_A',
    url: null,
  }],
};
const pbHonHop = policyBasisReview('X (99/2019/NĐ-CP)', { asOf: '2026-12-04', registry: giaLapHonHop });
check('CA NGƯỢC: có ít nhất 1 văn bản thay thế đã CON_HIEU_LUC → tiền nhiệm thực sự HET_HIEU_LUC (OUTDATED_BASIS / REPLACED)',
  evaluateStatusAt(giaLapHonHop.citations[0], { asOf: '2026-12-04' })?.tinhTrang === 'HET_HIEU_LUC'
  && pbHonHop?.status === 'OUTDATED_BASIS'
  && pbHonHop?.items?.[0]?.relation === 'REPLACED',
  JSON.stringify(pbHonHop));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
