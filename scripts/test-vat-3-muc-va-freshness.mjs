#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Kiểm chứng OZV-603:
 * 1) parseVatField / vatReductionOf với dòng ≥ 3 mức ("5/8/10"):
 *    - Giữ tương thích ngược parseVatField("10/8") → { current: "10", other: "8" }.
 *    - Fake clock >= 2027-01-01 (vd 2027-01-02): mức "8" hết hạn bị loại khỏi danh sách mức
 *      ⇒ dòng "8/10" trả "10"; dòng ba mức trở lên ở mọi ngày: rate là mức cao nhất (null nếu có "*"), câu ghi chú kể các mức còn lại;
 *      0 dòng trên toàn bộ 11.871 mã tax.json trả rate "8".
 * 2) freshnessReport():
 *    - EXPIRING là cảnh báo, không phải lỗi ⇒ ok chỉ false khi có nguồn DUE hoặc EXPIRED.
 *    - sources[] vẫn giữ nguyên nguồn EXPIRING; thêm warnings[] chứa
 *      { key, labelVi, validUntil, daysUntilExpiry, legalBasis }.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { parseVatField, vatReductionOf, vatWarningTextOf } = require('../lib/vat-reduction');
const { buildTaxLookup } = require('../lib/tax-lookup');
const { mapTaxPayloadGon } = require('../lib/tax-mapper');
const { freshnessReport, evaluateSource, docDataFreshnessTuHealth, demNguonDueTuHealth } = require('../lib/data-freshness');
const taxData = require('../data/tax.json');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`PASS ${name}`);
  } else {
    fail++;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail));
  }
}

const at = (d) => new Date(`${d}T12:00:00Z`);
/** Dòng biểu nhiều mức: không nói được giảm hay không, không viện nghị định giảm cho cả dòng; các trường vẫn có mặt để bên đọc không gãy. */
const NHIEU_MUC = (v, rate) => Boolean(v) && 'rate' in v && v.rate === rate && ['alternateRate', 'reduced', 'eligible', 'legalBasis'].every((k) => k in v && v[k] === null) && /đối chiếu trước khi khai/.test(v.noteVi);
/** Có "*" (không chịu thuế) thì không có mức nào để đưa ra; không có "*" thì đưa mức cao nhất, bên đọc chỉ lấy `rate` không khai thiếu. */
const KHONG_CHON_MUC = (v) => NHIEU_MUC(v, null);
const MUC_CAO_NHAT = (v) => NHIEU_MUC(v, '10');

function withFakeClock(isoDate, fn) {
  const targetMs = at(isoDate).getTime();
  const OrigDate = Date;
  const realNow = Date.now;
  globalThis.Date = class extends OrigDate {
    constructor(...args) {
      super(...(args.length ? args : [targetMs]));
    }
    static now() {
      return targetMs;
    }
  };
  try {
    return fn();
  } finally {
    globalThis.Date = OrigDate;
    Date.now = realNow;
  }
}

// 1. parseVatField tương thích ngược + hỗ trợ ≥ 3 mức
const p108 = parseVatField('10/8');
check(
  'parseVatField("10/8") giữ tương thích ngược current="10", other="8"',
  p108.current === '10' && p108.other === '8',
  p108,
);

const p810 = parseVatField('8/10');
check(
  'parseVatField("8/10") trả current="8", other="10"',
  p810.current === '8' && p810.other === '10',
  p810,
);

const p5810 = parseVatField('5/8/10');
check(
  'parseVatField("5/8/10") tách đủ 3 mức và không lấy nhầm other="8"',
  p5810.current === '5' &&
    p5810.other === '10' &&
    Array.isArray(p5810.rates) &&
    p5810.rates.join('/') === '5/8/10',
  p5810,
);

const pEmpty = parseVatField('');
check(
  'parseVatField("") trả current=null, other=null',
  pEmpty.current === null && pEmpty.other === null,
  pEmpty,
);

// 2. vatReductionOf trước hạn (2026-11-15) và sau hạn (fake clock 2027-01-02)
withFakeClock('2026-11-15', () => {
  const r5810 = vatReductionOf({ vat: '5/8/10', giam_vat: '' });
  check(
    'Trước 2027-01-01: dòng "5/8/10" đưa mức cao nhất 10, reduced và eligible null, không gán mức 5 cho nghị định giảm (legalBasis null)',
    MUC_CAO_NHAT(r5810) && r5810.validUntil === '2026-12-31',
    r5810,
  );
  check('Câu gửi khách: dòng "5/8/10" không gọi mức 5 là mức được nghị định giảm; dòng "8/10" vẫn nói mức 8',
    !/Mức giảm 5/.test(r5810.noteVi) && /^Biểu ghi nhiều mức: 5\u0025, 8\u0025, 10\u0025, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai; mức 8\u0025 \(giảm từ 10\u0025\)/.test(r5810.noteVi) && /Mức giảm 8/.test(vatReductionOf({ vat: '8/10', giam_vat: '' }).noteVi), r5810.noteVi);
  const gon = (hs) => mapTaxPayloadGon(buildTaxLookup(hs, { origin: 'CN' })).vatReduction;
  check('Bản gọn: dòng nhiều mức kèm câu giải thích và lời dặn đối chiếu, dòng một mức 8 thì không lặp', gon('12141000')?.rate === '10' && /nhiều mức.*đối chiếu trước khi khai$/.test(gon('12141000')?.noteVi) && gon('10011100')?.rate === null && /không chịu thuế/.test(gon('10011100')?.noteVi) && !gon('11010011')?.noteVi, [gon('12141000'), gon('10011100'), gon('11010011')]);
});

withFakeClock('2027-01-02', () => {
  const r810 = vatReductionOf({ vat: '8/10', giam_vat: '' });
  check(
    'Fake clock 2027-01-02: dòng 2 mức "8/10" trả rate="10", alternateRate="8", eligible=false',
    r810 &&
      r810.rate === '10' &&
      r810.alternateRate === '8' &&
      r810.reduced === false &&
      r810.eligible === false &&
      r810.severity === 'warning' &&
      /hết hạn/.test(r810.noteVi),
    r810,
  );

  const r5810 = vatReductionOf({ vat: '5/8/10', giam_vat: '' });
  check(
    'Fake clock 2027-01-02: dòng 3 mức "5/8/10" vẫn là mức cao nhất 10, câu ghi chú còn đúng hai mức 5 và 10, mức 8 đã hết hạn',
    MUC_CAO_NHAT(r5810) && r5810.severity === 'warning' && /^Còn các mức 5\u0025, 10\u0025, tuỳ mặt hàng cụ thể, đối chiếu trước khi khai: mức giảm 8\u0025 .*hết hạn/.test(r5810.noteVi),
    r5810,
  );

  check('Câu gửi khách sau khi hết hạn không mang đường dẫn tệp nội bộ', [r810, r5810].every((r) => !/data\/|\.json|validUntil/.test(r.noteVi)), r810?.noteVi);

  const rStar = vatReductionOf({ vat: '*/5/8/10', giam_vat: '' });
  check(
    'Fake clock 2027-01-02: dòng "*/5/8/10" không chọn mức, kể cả mức đứng đầu "*" (không chịu thuế)',
    KHONG_CHON_MUC(rStar),
    rStar,
  );
  check('Dòng "*/5/8/10" sau hạn: nói rõ các mức còn lại, đọc được dấu * là không chịu thuế', /^Còn các mức không chịu thuế, 5\u0025, 10\u0025/.test(rStar.noteVi) && /hết hạn/.test(rStar.noteVi), rStar);
  const loaiTru = { vat: '10/8', giam_vat: 'Không được giảm VAT theo 174/2025/NĐ-CP - PL1' };
  check('Hàng bị loại khỏi diện giảm, sau hạn: 10, không còn viện nghị định đã hết hiệu lực', vatReductionOf(loaiTru).rate === '10' && vatReductionOf(loaiTru).noteVi === null && vatReductionOf(loaiTru).legalBasis === null && vatWarningTextOf(loaiTru) === null, vatReductionOf(loaiTru));
  check('Sau hạn, mức áp dụng đứng đầu câu và nằm trọn trong 110 ký tự của bản gọn', /^Áp 10\u0025: /.test(r810.noteVi) && r810.noteVi.length <= 110, [r810.noteVi, r810.noteVi.length]);

  // Quét toàn bộ 11.871 dòng data/tax.json thật ở fake clock 2027-01-02
  const rows = Object.values(taxData);
  const byRate = {};
  let rate8From810Or5810 = 0;
  let count810To10 = 0;
  let nhieuMucKhongChon = 0;
  let nhieuMucCaoNhat = 0;
  for (const row of rows) {
    const res = vatReductionOf(row);
    const k = res ? String(res.rate) : 'null';
    byRate[k] = (byRate[k] || 0) + 1;
    if (res?.rate === '8' && (row.vat === '8/10' || row.vat === '5/8/10')) {
      rate8From810Or5810++;
    }
    if (row.vat === '8/10' && res?.rate === '10') count810To10++;
    if (/^\*\/.*\/10$/.test(row.vat) && KHONG_CHON_MUC(res)) nhieuMucKhongChon++;
    if (row.vat === '5/8/10' && MUC_CAO_NHAT(res)) nhieuMucCaoNhat++;
  }

  check(
    'Fake clock 2027-01-02 trên 11.871 dòng tax.json: 0 dòng trả rate="8"',
    (byRate['8'] || 0) === 0 && rate8From810Or5810 === 0,
    byRate,
  );
  check(
    'Fake clock 2027-01-02 trên tax.json: đủ 8.219 dòng "8/10" trả rate="10"',
    count810To10 === 8219,
    { count810To10 },
  );
  check(
    'Fake clock 2027-01-02 trên tax.json: 606 dòng "5/8/10" đưa mức 10, 1.028 dòng có "*" (946 "*/5/8/10", 82 "*/8/10") không chọn mức',
    nhieuMucCaoNhat === 606 && nhieuMucKhongChon === 946 + 82,
    { nhieuMucCaoNhat, nhieuMucKhongChon },
  );
  check(
    'Fake clock 2027-01-02 trên tax.json: tổng cộng 10.386 dòng trả rate="10" (8219 + 1561 + 606), còn lại 1.028 dòng có "*" và 457 dòng trống',
    byRate['10'] === 10386 && byRate['null'] === 1028 + 457 && Object.keys(byRate).length === 2,
    byRate,
  );
});

// 2b. Quét trọn biểu lúc nghị định còn hạn: chỉ dòng "8/10" được nói là được giảm; câu căn cứ nói "giảm còn 8", không nói "giảm 8" (thuế suất từ 10 xuống 8).
{
  const { quyetDinhVatHienThi } = require('../lib/vat-reduction');
  const T = at('2026-12-24');
  const saiDienGiam = []; const saiCau = []; const dem = {};
  for (const row of Object.values(taxData)) {
    if (!String(row.vat || '').trim()) continue;
    const { vatReduction: v, canCuVat } = quyetDinhVatHienThi(row, T);
    if ((v.reduced === true || v.eligible === true) !== (row.vat === '8/10') || (v.reduced === true && v.rate !== '8')) saiDienGiam.push([row.hs, row.vat, v]);
    const cau = canCuVat.vanBan; dem[cau] = (dem[cau] || 0) + 1;
    if (/giảm 8/.test(cau)) saiCau.push([row.hs, cau]);
  }
  check('Quét biểu 24/12/2026: đúng các dòng "8/10" là được giảm, mức sau giảm là 8', saiDienGiam.length === 0, saiDienGiam.slice(0, 3));
  check('Quét biểu 24/12/2026: ba câu căn cứ GTGT, đúng số dòng, không câu nào nói "giảm 8"',
    saiCau.length === 0 && Object.keys(dem).length === 3 && dem['NĐ 174/2025/NĐ-CP (giảm còn 8\u0025 cho đến 31/12/2026)'] === 8219
      && dem['Luật Thuế GTGT; riêng mức 8\u0025 theo NĐ 174/2025/NĐ-CP cho đến 31/12/2026'] === 1634 && dem['Luật Thuế GTGT'] === 1561, dem);
  const s6 = require('../lib/tri-thuc/goi-bao-ve-to-khai').dungGoiBaoVeToKhai;
  const thueS6 = (maHs) => s6({ maHs, ngayDangKyToKhai: '2026-12-24' })?.hoSoKtstq?.thueTaiNgayKhai;
  const [nhieu, sao, mot] = [thueS6('12141000'), thueS6('10011100'), thueS6('39269099')];
  check('Hồ sơ bảo vệ tờ khai: dòng nhiều mức kể các mức và không lấy mức đứng đầu (5/8/10 ghi 10, có "*" thì để trống); dòng "8/10" vẫn ghi 8', nhieu?.vatApDung === '10' && /nhiều mức: 5/.test(nhieu?.canCuVat || '') && sao?.vatApDung === null && /không chịu thuế/.test(sao?.canCuVat || '') && mot?.vatApDung === '8', [nhieu, sao, mot]);
}

// 3. freshnessReport(): EXPIRING → ok=true + có warnings[]; DUE / EXPIRED → ok=false
const repExpiringOnly = freshnessReport(at('2026-11-15'));
const vatSrc = repExpiringOnly.sources.find((s) => s.key === 'vatReduction');
const hasDueOrExpired = repExpiringOnly.sources.some(
  (s) => s.status === 'DUE' || s.status === 'EXPIRED',
);
check(
  'Tại 2026-11-15: vatReduction có status="EXPIRING" trong sources[], không nguồn nào DUE/EXPIRED',
  vatSrc?.status === 'EXPIRING' &&
    vatSrc?.validUntil === '2026-12-31' &&
    typeof vatSrc?.daysUntilExpiry === 'number' &&
    vatSrc?.legalBasis === '174/2025/NĐ-CP' &&
    !hasDueOrExpired,
  vatSrc,
);
check(
  'freshnessReport() khi chỉ có EXPIRING (không DUE/EXPIRED) ⇒ ok=true',
  repExpiringOnly.ok === true,
  { ok: repExpiringOnly.ok, statuses: repExpiringOnly.sources.map((s) => `${s.key}:${s.status}`) },
);
const vatWarn = Array.isArray(repExpiringOnly.warnings)
  ? repExpiringOnly.warnings.find((w) => w.key === 'vatReduction')
  : null;
check(
  'freshnessReport().warnings[] chứa nguồn EXPIRING đủ key, labelVi, validUntil, daysUntilExpiry, legalBasis',
  Boolean(
    vatWarn &&
      vatWarn.key === 'vatReduction' &&
      typeof vatWarn.labelVi === 'string' &&
      vatWarn.labelVi.length > 0 &&
      vatWarn.validUntil === '2026-12-31' &&
      vatWarn.daysUntilExpiry === 46 &&
      vatWarn.legalBasis === '174/2025/NĐ-CP',
  ),
  repExpiringOnly.warnings,
);

// Ngày DUE tính từ chính bản khai (hạn của nguồn sổ plhq + 1 ngày): ghi cứng '2026-12-01' làm bài đỏ mỗi lần đồng bộ dữ liệu.
const hanPlhq = require('../data/data-freshness.json').sources.plhqRegistry;
const ngayDue = new Date(Date.parse(`${hanPlhq.lastCheckedAt}T00:00:00Z`) + (hanPlhq.checkEveryDays + 2) * 86400000).toISOString().slice(0, 10);
const repDue = freshnessReport(at(ngayDue));
check(
  'freshnessReport() khi có nguồn DUE ⇒ ok=false',
  repDue.sources.some((s) => s.status === 'DUE') && repDue.ok === false,
  { ok: repDue.ok },
);

const repExpired = freshnessReport(at('2027-01-02'));
check(
  'freshnessReport() khi có nguồn EXPIRED ⇒ ok=false',
  repExpired.sources.some((s) => s.status === 'EXPIRED') && repExpired.ok === false,
  { ok: repExpired.ok },
);

const evExpiring = evaluateSource(
  'demo',
  { labelVi: 'Demo', validUntil: '2026-12-31', warnBeforeDays: 60, legalBasis: '174/2025/NĐ-CP' },
  at('2026-11-15'),
);
check(
  'evaluateSource vẫn trả status="EXPIRING" kèm daysUntilExpiry + validUntil + legalBasis',
  evExpiring.status === 'EXPIRING' &&
    evExpiring.validUntil === '2026-12-31' &&
    evExpiring.daysUntilExpiry === 46 &&
    evExpiring.legalBasis === '174/2025/NĐ-CP',
  evExpiring,
);

// 4. /api/health trả dataStatus="fresh" và checks.dataFreshness.ok=true khi chỉ có EXPIRING
const healthHandler = require('../api/health');
withFakeClock('2026-11-15', () => {
  let healthBody = null;
  const req = { method: 'GET', headers: {} };
  const res = {
    setHeader() {},
    status() {
      return this;
    },
    json(payload) {
      healthBody = payload;
      return this;
    },
  };
  healthHandler(req, res);
  const df = docDataFreshnessTuHealth(healthBody);
  check(
    '/api/health tại 2026-11-15: dataStatus="fresh", checks.dataFreshness.ok=true, giữ EXPIRING trong sources[] và warnings[]',
    Boolean(
      healthBody &&
        !('dataFreshness' in healthBody) &&
        healthBody.dataStatus === 'fresh' &&
        df?.ok === true &&
        df?.sources?.some((s) => s.key === 'vatReduction' && s.status === 'EXPIRING') &&
        df?.warnings?.some(
          (w) =>
            w.key === 'vatReduction' &&
            w.validUntil === '2026-12-31' &&
            w.daysUntilExpiry === 46,
        ),
    ),
    { dataStatus: healthBody?.dataStatus, ok: df?.ok, warnings: df?.warnings },
  );
  check(
    '/api/health tại 2026-11-15: checks.dataFreshness.sources là mảng >= 8 phần tử, 0 mục DUE; nếu 1 nguồn mang trangThai="DUE" thì đếm DUE > 0 (ĐỎ)',
    Array.isArray(df?.sources) &&
      df.sources.length >= 8 &&
      demNguonDueTuHealth(healthBody) === 0 &&
      demNguonDueTuHealth({
        ...healthBody,
        checks: {
          ...healthBody.checks,
          dataFreshness: {
            ...df,
            sources: [...df.sources, { key: 'gia', trangThai: 'DUE' }],
          },
        },
      }) === 1,
    { sourcesLen: df?.sources?.length, due: demNguonDueTuHealth(healthBody) },
  );
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
