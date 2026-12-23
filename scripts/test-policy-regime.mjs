// Khung KTCN 2026 (data/ktcn-regime-2026.json, lib/policy-regime.js): /api/tax báo dòng nào còn dẫn
// danh mục đã bị thay, KHÔNG đổi nội dung chính sách; /api/ktcn-regime công khai.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.env.HS_API_TOKEN = 'regime-test-token';
process.env.HS_ACCESS_LOG = '0';

const { policyBasisReview, regimeStatusForCode, regimeSummary } = require('../lib/policy-regime.js');
const { allDocuments, lookup: lookupPlhq, registryReview, evaluateStatusAt, tinhTrangTaiNgay, searchByTen, khoa, trichSoHieu } = require('../lib/plhq-registry.js');
const { mapTaxLookup } = require('../lib/tax-mapper.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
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
const pb012021 = policyBasisReview('SPHH phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)', { asOf: '2026-12-16' });
const pb012021Truoc = policyBasisReview('SPHH phải KTNN về CL khi NK (01/2021/TT-BLĐTBXH)', { asOf: '2026-07-20' });
check('BLĐTBXH viết có Đ khớp bldtbxh-01-2021 REPLACED/HIGH (16/2026/TT-BNV từ 2026-07-28); trước mốc trả UPCOMING',
  pb012021?.status === 'OUTDATED_BASIS'
  && pb012021.items[0].id === 'bldtbxh-01-2021'
  && pb012021.items[0].relation === 'REPLACED'
  && pb012021.items[0].confidence === 'HIGH'
  && pb012021.items[0].effectiveFrom === '2026-07-28'
  && pb012021.items[0].replacedBy[0].code === '16/2026/TT-BNV'
  && pb012021Truoc?.status === 'NEEDS_REVIEW'
  && pb012021Truoc.items[0].relation === 'UPCOMING',
  JSON.stringify({ pb012021, pb012021Truoc }));

// 4b. Đồng bộ Nguồn A #3123 A2: version/asOf 2026-12-16, đủ 16 thông tư (kèm 44/2026/TT-BNNMT), không còn null issuedDate/UNVERIFIED/thiếu URL
check('ktcn-regime-2026.json cập nhật version/asOf=2026-12-16, đủ 16 danh mục Nguồn A, 0 null issuedDate, 0 UNVERIFIED, 22/2026 hiệu lực 2026-05-19',
  regime.version === '2026-12-16'
  && regime.asOf === '2026-12-16'
  && regime.lists.length >= 16
  && regime.lists.some((l) => l.code === '44/2026/TT-BNNMT' && l.effectiveDate === '2026-10-09')
  && regime.lists.find((l) => l.code === '22/2026/TT-BNNMT')?.effectiveDate === '2026-05-19'
  && regime.lists.find((l) => l.code === '28/2026/TT-BYT')?.verification === 'PRIMARY_VERIFIED'
  && regime.lists.every((l) => Boolean(l.issuedDate) && Boolean(l.url) && ['PRIMARY_QUOTED', 'PRIMARY_VERIFIED'].includes(l.verification)),
  JSON.stringify({
    version: regime.version,
    asOf: regime.asOf,
    listsCount: regime.lists.length,
    badLists: regime.lists.filter((l) => !l.issuedDate || !l.url || !['PRIMARY_QUOTED', 'PRIMARY_VERIFIED'].includes(l.verification)).map((l) => l.code),
  }));

// 4c. Quy tắc bxd-10-2024 (41/2026/TT-BXD) và tách bkhcn-29-2025 (36/2026/TT-BKHCN) mức REPLACED/HIGH + bảo toàn #3084 trên 84145199
const pb102024 = policyBasisReview('SPHH VLXD nhóm 2 (10/2024/TT-BXD) KTCL sau TQ', { asOf: '2026-12-16' });
const pb102024Truoc = policyBasisReview('SPHH VLXD nhóm 2 (10/2024/TT-BXD) KTCL sau TQ', { asOf: '2026-06-15' });
const reg102024 = regimeStatusForCode('10/2024/TT-BXD', { asOf: '2026-12-16' });
check('bxd-10-2024: 10/2024/TT-BXD khớp quy tắc hs-code-api REPLACED/HIGH -> 41/2026/TT-BXD; CA NGƯỢC trước 2026-07-01 -> UPCOMING',
  pb102024?.status === 'OUTDATED_BASIS'
  && pb102024.items[0].id === 'bxd-10-2024'
  && pb102024.items[0].source === 'hs-code-api'
  && pb102024.items[0].relation === 'REPLACED'
  && pb102024.items[0].confidence === 'HIGH'
  && pb102024.items[0].replacedBy[0].code === '41/2026/TT-BXD'
  && reg102024?.ruleId === 'bxd-10-2024'
  && reg102024?.relation === 'REPLACED'
  && pb102024Truoc?.status === 'NEEDS_REVIEW'
  && pb102024Truoc.items[0].relation === 'UPCOMING',
  JSON.stringify({ pb102024, reg102024, pb102024Truoc }));

const pb292025 = policyBasisReview('SPHH CNTT-VT (29/2025/TT-BKHCN-PL1)', { asOf: '2026-12-16' });
const pb2711 = policyBasisReview('Hàng hóa nhóm 2 (2711/QĐ-BKHCN 2022)', { asOf: '2026-12-16' });
const lk84145199 = buildTaxLookup('84145199', { origin: 'CN' });
check('bkhcn-29-2025 tách REPLACED/HIGH (29/2025 -> 36/2026); 2711 giữ LIKELY_REPLACED/MEDIUM; 84145199 bảo toàn policyLevel=NOTICE (#3084)',
  pb292025?.items?.[0]?.id === 'bkhcn-29-2025'
  && pb292025.items[0].relation === 'REPLACED'
  && pb292025.items[0].confidence === 'HIGH'
  && pb2711?.items?.[0]?.id === 'bkhcn-nhom2'
  && pb2711.items[0].relation === 'LIKELY_REPLACED'
  && pb2711.items[0].confidence === 'MEDIUM'
  && lk84145199.policyLevel === 'NOTICE',
  JSON.stringify({ pb292025: pb292025?.items?.[0], pb2711: pb2711?.items?.[0], level84145199: lk84145199.policyLevel }));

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

// Ca ngược hỗn hợp (F1 + F2): có 1 văn bản tạm ngưng (46/2026/NĐ-CP) + 1 văn bản ĐÃ CON_HIEU_LUC (169/2026/NĐ-CP)
// Cả hai gốc HET_HIEU_LUC và CON_HIEU_LUC (hetHieuLucTu: null) đều phải ra OUTDATED_BASIS / REPLACED, và replacedBy chỉ chứa 169/2026/NĐ-CP
for (const goc of ['HET_HIEU_LUC', 'CON_HIEU_LUC']) {
  const giaLapHonHop = {
    registryVersion: '2026-12-03',
    citations: [{
      cited: '99/2019/NĐ-CP',
      found: true,
      soHieu: '99/2019/NĐ-CP',
      ten: 'Văn bản giả lập hỗn hợp tạm ngưng và đã có hiệu lực',
      tinhTrang: goc,
      tinhTrangGoc: goc,
      hieuLucTu: '2019-01-01',
      hetHieuLucTu: null,
      biThayTheBoi: ['46/2026/NĐ-CP', '169/2026/NĐ-CP'],
      biBaiBoBoi: [],
      quanHeNguoc: {
        bi_thay_the_boi: [
          { tu: '46/2026/NĐ-CP', quan_he: 'thay_the', tu_ngay: '2026-01-26' },
          { tu: '169/2026/NĐ-CP', quan_he: 'thay_the', tu_ngay: '2026-07-01' },
        ],
      },
      hieuLucDaDoiChieu: true,
      xacMinh: 'NGUON_A',
      url: null,
    }],
  };
  const dgHonHop = evaluateStatusAt(giaLapHonHop.citations[0], { asOf: '2026-12-04' });
  const pbHonHop = policyBasisReview('X (99/2019/NĐ-CP)', { asOf: '2026-12-04', registry: giaLapHonHop });
  check(`CA NGƯỢC hỗn hợp (gốc ${goc}, hetHieuLucTu=null): 46/2026 tạm ngưng + 169/2026 đang sống → OUTDATED_BASIS, chỉ lấy 169/2026/NĐ-CP`,
    dgHonHop?.tinhTrang === 'HET_HIEU_LUC'
    && dgHonHop?.effectiveReplacementFrom === '2026-07-01'
    && pbHonHop?.status === 'OUTDATED_BASIS'
    && pbHonHop?.items?.[0]?.relation === 'REPLACED'
    && pbHonHop?.items?.[0]?.effectiveFrom === '2026-07-01'
    && pbHonHop?.items?.[0]?.replacedBy?.length === 1
    && pbHonHop?.items?.[0]?.replacedBy?.[0]?.code === '169/2026/NĐ-CP'
    && !pbHonHop?.items?.[0]?.noteVi?.includes('46/2026/NĐ-CP'),
    JSON.stringify({ dgHonHop, pbHonHop }));
}

// Toàn bộ văn bản CON_HIEU_LUC trên sổ thật tại 2026-12-04 không bị lật nhầm sang HET_HIEU_LUC (0 dương tính giả)
const conDocs = allDocuments().filter((d) => d.tinhTrang === 'CON_HIEU_LUC');
const biLatNham = conDocs.filter((d) => evaluateStatusAt(d, { asOf: '2026-12-04' })?.tinhTrang === 'HET_HIEU_LUC');
check('toàn sổ thực tế tại 2026-12-04: 0 văn bản CON_HIEU_LUC bị lật nhầm sang HET_HIEU_LUC',
  conDocs.length >= 1600 && biLatNham.length === 0,
  JSON.stringify(biLatNham.map((d) => d.soHieu)));

// F3: cạnh bãi bỏ một phần quá khứ (33/2024/NĐ-CP, 1921/QĐ-TCHQ, 04/2020/NĐ-CP) không được trộn vào noteVi ngược thời gian
const pb113 = policyBasisReview('Hóa chất (113/2017/NĐ-CP)', { asOf: '2025-06-15' });
check('KTSTQ 2025-06-15 cho 113/2017/NĐ-CP: chỉ dẫn 26/2026/NĐ-CP (2026-01-17), không lọt 33/2024/NĐ-CP (2024-05-19)',
  pb113?.status === 'NEEDS_REVIEW'
  && pb113?.items?.[0]?.effectiveFrom === '2026-01-17'
  && pb113?.items?.[0]?.replacedBy?.length === 1
  && pb113?.items?.[0]?.replacedBy?.[0]?.code === '26/2026/NĐ-CP'
  && !pb113?.items?.[0]?.noteVi?.includes('33/2024/NĐ-CP')
  && !pb113?.items?.[0]?.noteVi?.includes('2024-05-19'),
  JSON.stringify(pb113));

const pb1966 = policyBasisReview('Thủ tục HQ (1966/QĐ-TCHQ)', { asOf: '2024-06-15' });
check('KTSTQ 2024-06-15 cho 1966/QĐ-TCHQ: chỉ dẫn 2538/QĐ-TCHQ (2024-11-01), không lọt 1921/QĐ-TCHQ (2018-06-28)',
  pb1966?.status === 'NEEDS_REVIEW'
  && pb1966?.items?.[0]?.effectiveFrom === '2024-11-01'
  && pb1966?.items?.[0]?.replacedBy?.length === 1
  && pb1966?.items?.[0]?.replacedBy?.[0]?.code === '2538/QĐ-TCHQ'
  && !pb1966?.items?.[0]?.noteVi?.includes('1921/QĐ-TCHQ'),
  JSON.stringify(pb1966));

const pb90 = policyBasisReview('Xử phạt thú y (90/2017/NĐ-CP)', { asOf: '2025-06-15' });
check('KTSTQ 2025-06-15 cho 90/2017/NĐ-CP (chỉ có bãi bỏ một phần quá khứ, hetHieuLucTu 2026-08-01): không báo khống văn bản thay thế chưa hiệu lực',
  pb90?.status === 'NEEDS_REVIEW'
  && pb90?.items?.[0]?.effectiveFrom === '2026-08-01'
  && pb90?.items?.[0]?.replacedBy?.length === 0
  && pb90?.items?.[0]?.noteVi?.includes('hết hiệu lực từ 2026-08-01')
  && !pb90?.items?.[0]?.noteVi?.includes('chưa có hiệu lực tại ngày đánh giá'),
  JSON.stringify(pb90));

// 10. searchByTen tôn trọng evaluateStatusAt: bảo vệ tiền nhiệm khi văn bản thay thế TAM_NGUNG_HIEU_LUC và hỗ trợ mốc KTSTQ quá khứ (#2659 + #2721)
const attpHits = searchByTen('chi tiết thi hành luật an toàn thực phẩm', 10);
const idx15 = attpHits.findIndex((x) => x.soHieu === '15/2018/NĐ-CP');
const idx46 = attpHits.findIndex((x) => x.soHieu === '46/2026/NĐ-CP');
check('searchByTen ATTP: 15/2018/NĐ-CP giữ CON_HIEU_LUC, xếp trước 46/2026/NĐ-CP đang TAM_NGUNG_HIEU_LUC và không gắn asOf thừa',
  idx15 >= 0 && idx46 >= 0 && idx15 < idx46
  && attpHits[idx15].tinhTrang === 'CON_HIEU_LUC'
  && attpHits[idx46].tinhTrang === 'TAM_NGUNG_HIEU_LUC'
  && attpHits.every((x) => !('asOf' in x)),
  JSON.stringify(attpHits.slice(0, 4).map((x) => ({ soHieu: x.soHieu, tinhTrang: x.tinhTrang, doKhop: x.doKhop }))));

const tmpSearchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plhq-search-suspended-'));
try {
  const miniReg = {
    registryVersion: '2026-12-07',
    syncedAt: '2026-12-07',
    total: 2,
    repo: 'https://github.com/ozvietnam/oz-wiki-plhq',
    documents: [
      {
        soHieu: '46/2026/NĐ-CP',
        loai: 'NGHI_DINH',
        soHieuKhac: [],
        ten: 'Quy định chi tiết thi hành một số điều của Luật An toàn thực phẩm',
        tinhTrang: 'TAM_NGUNG_HIEU_LUC',
        hieuLucTu: null,
        hetHieuLucTu: null,
        quanHeNguoc: {},
        xacMinh: { muc: 'NGUON_A', hieuLucDaDoiChieu: true },
        slug: '46-2026-nd-cp',
      },
      {
        soHieu: '15/2018/NĐ-CP',
        loai: 'NGHI_DINH',
        soHieuKhac: [],
        ten: 'Quy định chi tiết thi hành một số điều của Luật An toàn thực phẩm',
        tinhTrang: 'HET_HIEU_LUC',
        hieuLucTu: '2018-02-02',
        hetHieuLucTu: null,
        quanHeNguoc: { bi_thay_the_boi: [{ tu: '46/2026/NĐ-CP', quan_he: 'thay_the' }] },
        xacMinh: { muc: 'NGUON_A', hieuLucDaDoiChieu: true },
        slug: '15-2018-nd-cp',
      },
    ],
  };
  fs.writeFileSync(path.join(tmpSearchDir, 'plhq-registry.json'), JSON.stringify(miniReg), 'utf8');
  const rSub = spawnSync(
    process.execPath,
    [
      '-e',
      'const { searchByTen } = require("./lib/plhq-registry.js"); console.log(JSON.stringify(searchByTen("chi tiết thi hành luật an toàn thực phẩm", 10, { asOf: "2026-12-07" })));',
    ],
    { cwd: repoRoot, env: { ...process.env, HS_DATA_DIR: tmpSearchDir }, encoding: 'utf8' },
  );
  const subItems = rSub.status === 0 ? JSON.parse(rSub.stdout || '[]') : [];
  check('searchByTen cứu tiền nhiệm 15/2018/NĐ-CP bị ghi nhầm HET_HIEU_LUC về CON_HIEU_LUC và xếp trên 46/2026/NĐ-CP đang tạm ngưng',
    rSub.status === 0
    && subItems.length === 2
    && subItems[0].soHieu === '15/2018/NĐ-CP'
    && subItems[0].tinhTrang === 'CON_HIEU_LUC'
    && subItems[0].tinhTrangGoc === 'HET_HIEU_LUC'
    && subItems[0].asOf === '2026-12-07'
    && subItems[1].soHieu === '46/2026/NĐ-CP'
    && subItems[1].tinhTrang === 'TAM_NGUNG_HIEU_LUC',
    JSON.stringify({ status: rSub.status, stderr: rSub.stderr, subItems }));
} finally {
  fs.rmSync(tmpSearchDir, { recursive: true, force: true });
}

const ktstqHits2024 = searchByTen('xử phạt vi phạm hành chính lĩnh vực hải quan', 10, { asOf: '2024-06-15' });
const ktstq128 = ktstqHits2024.findIndex((x) => x.soHieu === '128/2020/NĐ-CP');
const ktstq169 = ktstqHits2024.findIndex((x) => x.soHieu === '169/2026/NĐ-CP');
check('searchByTen KTSTQ asOf=2024-06-15: 128/2020/NĐ-CP là CON_HIEU_LUC (tinhTrangGoc=HET_HIEU_LUC) và xếp trước 169/2026/NĐ-CP (CHUA_CO_HIEU_LUC)',
  ktstq128 >= 0 && ktstq169 >= 0 && ktstq128 < ktstq169
  && ktstqHits2024[ktstq128].tinhTrang === 'CON_HIEU_LUC'
  && ktstqHits2024[ktstq128].tinhTrangGoc === 'HET_HIEU_LUC'
  && ktstqHits2024[ktstq128].asOf === '2024-06-15'
  && ktstqHits2024[ktstq169].tinhTrang === 'CHUA_CO_HIEU_LUC'
  && ktstqHits2024[ktstq169].tinhTrangGoc === 'CON_HIEU_LUC'
  && ktstqHits2024[ktstq169].asOf === '2024-06-15',
  JSON.stringify(ktstqHits2024.slice(0, 6).map((x) => ({ soHieu: x.soHieu, tinhTrang: x.tinhTrang, tinhTrangGoc: x.tinhTrangGoc, asOf: x.asOf }))));

const ktstqHits2026 = searchByTen('xử phạt vi phạm hành chính lĩnh vực hải quan', 10, { asOf: '2026-12-07' });
const now169 = ktstqHits2026.findIndex((x) => x.soHieu === '169/2026/NĐ-CP');
const now128 = ktstqHits2026.findIndex((x) => x.soHieu === '128/2020/NĐ-CP');
check('searchByTen asOf=2026-12-07 (CA NGƯỢC): 169/2026/NĐ-CP là CON_HIEU_LUC và xếp trước 128/2020/NĐ-CP (HET_HIEU_LUC)',
  now169 >= 0 && now128 >= 0 && now169 < now128
  && ktstqHits2026[now169].tinhTrang === 'CON_HIEU_LUC'
  && ktstqHits2026[now169].asOf === '2026-12-07'
  && ktstqHits2026[now128].tinhTrang === 'HET_HIEU_LUC'
  && ktstqHits2026[now128].asOf === '2026-12-07',
  JSON.stringify(ktstqHits2026.slice(0, 6).map((x) => ({ soHieu: x.soHieu, tinhTrang: x.tinhTrang, tinhTrangGoc: x.tinhTrangGoc, asOf: x.asOf }))));

// 11. Đối chiếu toàn bộ 17 thủ tục (14 nền + 3 thủ tục G4) trong data/policy-procedures.json với sổ Nguồn A data/plhq-registry.json (#105, #1475, #3233)
const plhqRawDocs = JSON.parse(fs.readFileSync(path.join(repoRoot, 'data', 'plhq-registry.json'), 'utf8')).documents || [];
const plhqNguonA = new Map();
for (const d of plhqRawDocs) {
  if (d.bacNguon === 'A' && d.soHieu) plhqNguonA.set(khoa(d.soHieu), d);
}
for (const d of plhqRawDocs) {
  if (d.bacNguon === 'A') {
    for (const s of d.soHieuKhac || []) {
      if (!plhqNguonA.has(khoa(s))) plhqNguonA.set(khoa(s), d);
    }
  }
}

const laConHieuLucNguonA = (soHieu) => plhqNguonA.get(khoa(soHieu))?.tinhTrang === 'CON_HIEU_LUC';
const laDangApDungNguonA = (soHieu) => ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(plhqNguonA.get(khoa(soHieu))?.tinhTrang);

const THU_TUC_CO_BAN_14 = [
  'attp', 'kiem-dich-thuc-vat', 'kiem-dich-dong-vat', 'chat-luong', 'duoc', 'buc-xa',
  'hoa-chat', 'cites', 'nang-luong', 'vat-lieu-xd', 'phe-lieu', 'giao-thong', 'giai-tri', 'gp-nk',
];
check('policy-procedures.json giữ đủ 14 thủ tục nền + 3 thủ tục G4 (17 mục)',
  Object.keys(procedures).length === 17
  && THU_TUC_CO_BAN_14.every((c) => Boolean(procedures[c]))
  && ['giay-phep-nhap-khau', 'giay-phep-luu-hanh', 'cam-nhap-khau'].every((c) => Boolean(procedures[c])),
  `count=${Object.keys(procedures).length}`);

const hc = procedures['hoa-chat'];
check('hoa-chat: dẫn 69/2025/QH15, 26/2026/NĐ-CP, 24/2026/NĐ-CP, 25/2026/NĐ-CP, 01/2026/TT-BCT, 02/2026/TT-BCT (CON_HIEU_LUC) + Đ6 NĐ 26 trên NSW',
  ['69/2025/QH15', '26/2026/NĐ-CP', '24/2026/NĐ-CP', '25/2026/NĐ-CP', '01/2026/TT-BCT', '02/2026/TT-BCT']
    .every((so) => hc.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && /Cổng thông tin một cửa quốc gia/.test(hc.documents?.[0] || '')
  && /Điều 6 Nghị định 26\/2026\/NĐ-CP/.test(hc.documents?.[0] || '')
  && hc.basisReviewedAt === '2026-12-14',
  JSON.stringify({ legalBasis: hc.legalBasis, doc0: hc.documents?.[0], basisReviewedAt: hc.basisReviewedAt }));

const gpnk = procedures['gp-nk'];
check('gp-nk: dẫn 05/2017/QH14, 292/2026/NĐ-CP, 48/2026/TT-BCT (CON_HIEU_LUC) thay NĐ 69/2018/NĐ-CP',
  ['05/2017/QH14', '292/2026/NĐ-CP', '48/2026/TT-BCT']
    .every((so) => gpnk.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && gpnk.basisReviewedAt === '2026-12-14',
  JSON.stringify({ legalBasis: gpnk.legalBasis, basisReviewedAt: gpnk.basisReviewedAt }));

const pl = procedures['phe-lieu'];
check('phe-lieu: dẫn QĐ 13/2023/QĐ-TTg (CON_HIEU_LUC) thay QĐ 28/2020/QĐ-TTg và đổi cơ quan sang Bộ Nông nghiệp và Môi trường',
  pl.legalBasis.includes('13/2023/QĐ-TTg')
  && laConHieuLucNguonA('13/2023/QĐ-TTg')
  && /Bộ Nông nghiệp và Môi trường/.test(pl.documents?.[0] || '')
  && !/Tổng cục Môi trường/.test(pl.documents?.[0] || '')
  && /Bộ Nông nghiệp và Môi trường/.test(pl.documents?.[2] || '')
  && !/BTNMT/.test(pl.documents?.[2] || '')
  && pl.basisReviewedAt === '2026-12-14',
  JSON.stringify({ legalBasis: pl.legalBasis, doc0: pl.documents?.[0], doc2: pl.documents?.[2], basisReviewedAt: pl.basisReviewedAt }));

const duoc = procedures.duoc;
check('duoc: dẫn Luật 105/2016/QH13, Luật 44/2024/QH15, NĐ 163/2025/NĐ-CP (CON_HIEU_LUC) thay NĐ 54/2017/NĐ-CP',
  ['105/2016/QH13', '44/2024/QH15', '163/2025/NĐ-CP']
    .every((so) => duoc.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && duoc.basisReviewedAt === '2026-12-14',
  JSON.stringify({ legalBasis: duoc.legalBasis, basisReviewedAt: duoc.basisReviewedAt }));

const kdtv = procedures['kiem-dich-thuc-vat'];
check('kiem-dich-thuc-vat: dẫn TT 14/2024/TT-BNNPTNT và 19/VBHN-BNNPTNT/2024 (đang áp dụng Nguồn A), TT 18/2024 và TT 27/2026/TT-BNNMT (CON_HIEU_LUC)',
  kdtv.legalBasis.includes('14/2024/TT-BNNPTNT')
  && laDangApDungNguonA('14/2024/TT-BNNPTNT')
  && evaluateStatusAt('14/2024/TT-BNNPTNT')?.active === true
  && ['18/2024/TT-BNNPTNT', '27/2026/TT-BNNMT'].every((so) => kdtv.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && kdtv.legalBasis.includes('19/VBHN-BNNPTNT/2024')
  && laDangApDungNguonA('19/VBHN-BNNPTNT/2024')
  && kdtv.basisReviewedAt === '2026-12-14',
  JSON.stringify({ legalBasis: kdtv.legalBasis, basisReviewedAt: kdtv.basisReviewedAt }));

const kddv = procedures['kiem-dich-dong-vat'];
check('kiem-dich-dong-vat: dẫn TT 01/2026/TT-BNNMT, TT 22/2026/TT-BNNMT và 67/2026/VBHN-BNNMT (CON_HIEU_LUC Nguồn A) thay TT 25/2016',
  ['01/2026/TT-BNNMT', '22/2026/TT-BNNMT', '67/2026/VBHN-BNNMT'].every((so) => kddv.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && kddv.basisReviewedAt === '2026-12-14',
  JSON.stringify({ legalBasis: kddv.legalBasis, basisReviewedAt: kddv.basisReviewedAt }));

function tachPhanCanCuHienHanh(legalBasis) {
  let s = String(legalBasis || '');
  // Bỏ mệnh đề/câu riêng nêu văn bản đã hết hiệu lực
  s = s.replace(/[^.;()]*\bhết hiệu lực\b[^.;()]*/gi, ' ');
  // Trong ngoặc đơn chỉ bỏ tiểu mệnh đề thay thế văn bản cụ thể ("thay <văn bản> [và <văn bản>]"), dừng chặt ở dấu , / ; / — / )
  s = s.replace(/\(([^()]*)\)/g, (_, noiDung) => {
    const sach = noiDung
      .replace(/\bthay(?:\s+thế)?\s+(?:cho\s+)?(?:Luật|Nghị định|NĐ|Thông tư|TT|Quyết định|QĐ|\d)[^,;—]*/gi, ' ')
      .replace(/[^,;—]*\bhết hiệu lực\b[^,;—]*/gi, ' ');
    return `(${sach})`;
  });
  return s;
}

function quetCanCuHetHieuLuc(legalBasis, regMap) {
  const hienHanh = tachPhanCanCuHienHanh(legalBasis);
  const cites = trichSoHieu(hienHanh);
  const hetHieuLuc = [];
  let soKhopA = 0;
  for (const c of cites) {
    const regDoc = regMap.get(c.khoa);
    if (!regDoc) continue;
    soKhopA += 1;
    if (regDoc.tinhTrang === 'HET_HIEU_LUC') {
      hetHieuLuc.push({ raw: c.raw, soHieu: regDoc.soHieu, tinhTrang: regDoc.tinhTrang, hetHieuLucTu: regDoc.hetHieuLucTu });
    }
  }
  return { cites, soKhopA, hetHieuLuc };
}

let tongKhopNguonA = 0;
const loiThuTucHetHieuLuc = [];
for (const [code, item] of Object.entries(procedures)) {
  const kq = quetCanCuHetHieuLuc(item.legalBasis, plhqNguonA);
  tongKhopNguonA += kq.soKhopA;
  if (kq.hetHieuLuc.length > 0) {
    loiThuTucHetHieuLuc.push({ code, hetHieuLuc: kq.hetHieuLuc });
  }
}
const gpnkCn = procedures['giay-phep-nhap-khau'];
check('giay-phep-nhap-khau: dẫn Luật 05/2017/QH14, NĐ 292/2026/NĐ-CP (CON_HIEU_LUC) thay NĐ 69/2018/NĐ-CP',
  ['05/2017/QH14', '292/2026/NĐ-CP'].every((so) => gpnkCn.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && gpnkCn.basisReviewedAt === '2026-12-22',
  JSON.stringify({ legalBasis: gpnkCn.legalBasis, basisReviewedAt: gpnkCn.basisReviewedAt }));

const gplh = procedures['giay-phep-luu-hanh'];
check('giay-phep-luu-hanh: dẫn TT 26/2026, 27/2026, 16/2024, 19/2024, 09/2024/TT-BYT (CON_HIEU_LUC)',
  ['26/2026/TT-BYT', '27/2026/TT-BYT', '16/2024/TT-BYT', '19/2024/TT-BYT', '09/2024/TT-BYT']
    .every((so) => gplh.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && gplh.basisReviewedAt === '2026-12-22',
  JSON.stringify({ legalBasis: gplh.legalBasis, basisReviewedAt: gplh.basisReviewedAt }));

const camNkProc = procedures['cam-nhap-khau'];
check('cam-nhap-khau: dẫn Luật 05/2017/QH14, NĐ 292/2026, TT 173/2018/TT-BQP, NĐ 26/2026/NĐ-CP (CON_HIEU_LUC) và không dẫn M15/M23',
  ['05/2017/QH14', '292/2026/NĐ-CP', '173/2018/TT-BQP', '26/2026/NĐ-CP']
    .every((so) => camNkProc.legalBasis.includes(so) && laConHieuLucNguonA(so))
  && !/01\/2024\/TT-BNNPTNT|M15|M23/i.test(camNkProc.legalBasis)
  && camNkProc.basisReviewedAt === '2026-12-22',
  JSON.stringify({ legalBasis: camNkProc.legalBasis, basisReviewedAt: camNkProc.basisReviewedAt }));

const attpSach = tachPhanCanCuHienHanh(procedures.attp.legalBasis);
check('quét tự động toàn bộ 17 thủ tục (sau tách mệnh đề thay/hết hiệu lực): 0 văn bản Nguồn A mang HET_HIEU_LUC và giữ nguyên NQ 09/2026, 15/2026 trên attp',
  Object.keys(procedures).length === 17
  && tongKhopNguonA >= 46
  && loiThuTucHetHieuLuc.length === 0
  && attpSach.includes('09/2026/NQ-CP')
  && attpSach.includes('15/2026/NQ-CP'),
  JSON.stringify({ tongKhopNguonA, loiThuTucHetHieuLuc, attpSach }));

// CA NGƯỢC kiểm chứng bộ tách không bị mù
const cnHoaChatCu = quetCanCuHetHieuLuc('Luật Hóa chất 2007; Nghị định 113/2017/NĐ-CP; TT 32/2017/TT-BCT', plhqNguonA);
const cnGpNkCu = quetCanCuHetHieuLuc('Nghị định 69/2018/NĐ-CP', plhqNguonA);
const cnKddvCu = quetCanCuHetHieuLuc('Luật Thú y 2015; TT 01/2026/TT-BNNMT (hiệu lực 01/01/2026); TT 25/2016/TT-BNNPTNT', plhqNguonA);
const cnAnTrongNgoac = quetCanCuHetHieuLuc('TT 01/2026/TT-BNNMT (áp dụng kèm TT 25/2016/TT-BNNPTNT)', plhqNguonA);
const cnSauDauPhay = quetCanCuHetHieuLuc('Nghị định 292/2026/NĐ-CP (hiệu lực 05/9/2026, thay Nghị định 69/2018/NĐ-CP, kèm TT 32/2017/TT-BCT)', plhqNguonA);
const cnThayTheHopLe = quetCanCuHetHieuLuc('Nghị định 292/2026/NĐ-CP (hiệu lực 05/9/2026, thay Nghị định 69/2018/NĐ-CP)', plhqNguonA);
check('CA NGƯỢC bộ quét thủ tục: bắt đúng văn bản HET_HIEU_LUC ở căn cứ cũ, trong ngoặc hoặc sau dấu phẩy cạnh mệnh đề thay, bỏ qua mệnh đề thay hợp lệ',
  cnHoaChatCu.hetHieuLuc.length === 2
  && cnGpNkCu.hetHieuLuc.length === 1 && cnGpNkCu.hetHieuLuc[0].soHieu === '69/2018/NĐ-CP'
  && cnKddvCu.hetHieuLuc.length === 1 && cnKddvCu.hetHieuLuc[0].soHieu === '25/2016/TT-BNNPTNT'
  && cnAnTrongNgoac.hetHieuLuc.length === 1 && cnAnTrongNgoac.hetHieuLuc[0].soHieu === '25/2016/TT-BNNPTNT'
  && cnSauDauPhay.hetHieuLuc.length === 1 && cnSauDauPhay.hetHieuLuc[0].soHieu === '32/2017/TT-BCT'
  && cnThayTheHopLe.hetHieuLuc.length === 0 && cnThayTheHopLe.soKhopA === 1,
  JSON.stringify({ cnHoaChatCu, cnGpNkCu, cnKddvCu, cnAnTrongNgoac, cnSauDauPhay, cnThayTheHopLe }));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
