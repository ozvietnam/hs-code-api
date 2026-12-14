#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Kịch bản diễn tập và cổng kiểm định #3064 (PR A + PR B: chuỗi GTGT, căn cứ pháp lý và MFN tạm thời theo ngày VN):
 *   1. Trước mốc 01/01/2027 (T_TRUOC = 23:59:59+07:00 31/12/2026):
 *      - GTGT trùng từng byte với đầu ra gốc trên toàn bộ 11.871 dòng tax.json.
 *      - 5 mã xăng dầu trong bộ 10 mã #3058 và 18 mã NQ 43/2026 phản ánh mfn="0" và mfnTemporary trên
 *        declarationOptions[].thue (cả taxOf và nhánh chốt sớm daChotSomTrade).
 *      - Hình dạng khóa camelCase của mapTaxRecord và mapSearchResult giữ nguyên; 5 mã không xăng dầu
 *        giữ nguyên đúng 4 khóa thue trong declarationOptions[].thue.
 *   2. Sau mốc 01/01/2027 (T_SAU = 00:00:01+07:00 và T_SANG = 09:00:00+07:00 01/01/2027):
 *      - Quét toàn bộ 11.871 dòng: 0 dòng còn mức "8" trong taxVat hoặc canCuVat.muc;
 *        0 dòng còn trỏ "174/2025" trong canCuVat.vanBan; toàn bộ trả "Luật Thuế GTGT".
 *      - Toàn bộ 18 mã NQ 43/2026 (gồm 5 mã xăng dầu #3058) + nhánh daChotSomTrade quay về mfn nền,
 *        mất mfnTemporary và mang mfnTemporaryNote.status="HET_HAN"; khớp 100 phần trăm giữa T_SAU và T_SANG.
 *   3. Trích dẫn văn bản đi qua lib/legal-basis.js (VAN_BAN_THUE_GTGT, trichDanCanCuVat).
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
import fs from 'node:fs';

// Tiêm 1 mục tổng hợp thuần trong bộ nhớ Node (require cache, không ghi tệp trên đĩa)
// để kiểm tra nhánh chốt sớm daChotSomTrade trên mã xăng dầu 27101221 mà không đụng tệp dữ liệu gốc.
{
  const tradeSynonymsData = require('../data/trade-synonyms.json');
  const targetArr = Array.isArray(tradeSynonymsData) ? tradeSynonymsData : tradeSynonymsData.entries;
  targetArr.push({
    id: 'xang-dien-tap-3064',
    titleVi: 'Xăng diễn tập 3064',
    terms: ['xăng thử nghiệm diễn tập 3064'],
    excludeIfAny: [],
    candidates: [{ hs: '27101221', whenVi: 'Xăng RON 95 chưa pha chì diễn tập 3064', confidence: 'high' }],
    avoid: [],
    chotSom: true,
    gir: 'GIR 1',
    basis: 'RULE_TABLE',
    sourceVi: 'Diễn tập #3064',
  });
}

const { taxData } = require('../lib/data.js');
const { quyetDinhVatHienThi, vatReductionOf } = require('../lib/vat-reduction.js');
const { mfnChoPhuongAnKhai } = require('../lib/thue-tam-thoi.js');
const { VAN_BAN_THUE_GTGT, trichDanCanCuVat } = require('../lib/legal-basis.js');
const { mapTaxRecord, mapSearchResult } = require('../lib/tax-mapper.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { buildDeclarationOptions } = require('../lib/declaration-options.js');
const llmTier = require('../lib/llm-tier.js');

llmTier.callLLMJson = async () => {
  throw new Error('test-3064 không được gọi LLM thật');
};
const { classify } = require('../lib/classify.js');

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 320));
  }
}

async function withFakeNow(isoInstant, fn) {
  const targetMs = new Date(isoInstant).getTime();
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
    return await fn();
  } finally {
    globalThis.Date = OrigDate;
    Date.now = realNow;
  }
}

function vatCuTruoc3064(row) {
  const raw = String(row?.vat ?? '').trim();
  return raw || null;
}

function canCuVatCuTruoc3064(rawVat) {
  if (!rawVat) return undefined;
  const s = String(rawVat);
  return {
    vanBan: s.includes('8/10')
      ? `NĐ 174/2025/NĐ-CP (giảm 8${KY_TU_PHAN_TRAM} cho đến 31/12/2026)`
      : 'Luật Thuế GTGT',
    muc: s,
  };
}

const T_TRUOC = '2026-12-31T16:59:59.000Z'; // 23:59:59+07:00 ngày 31/12/2026
const T_SAU = '2026-12-31T17:00:01.000Z';   // 00:00:01+07:00 ngày 01/01/2027
const T_SANG = '2027-01-01T02:00:00.000Z';  // 09:00:00+07:00 ngày 01/01/2027

const BO_10_MA_3058 = [
  { hs: '39269099', mfn: '12', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: false },
  { hs: '85044090', mfn: '0', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: false },
  { hs: '96162000', mfn: '25', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: false },
  { hs: '94054290', mfn: '10', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: false },
  { hs: '04041011', mfn: '0', vatTruoc: '5/8/10', vatSau: '5/10', coNd174Truoc: true, laXangDau: false },
  { hs: '27101221', mfn: '10', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: true },
  { hs: '27101971', mfn: '7', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: true },
  { hs: '27090020', mfn: '3', vatTruoc: '10/8', vatSau: '10', coNd174Truoc: false, laXangDau: true },
  { hs: '27101920', mfn: '5', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: true },
  { hs: '27111900', mfn: '5', vatTruoc: '8/10', vatSau: '10', coNd174Truoc: true, laXangDau: true },
];

// ── 1. Kiểm tra trích dẫn qua lib/legal-basis.js ──────────────────────────────────────────────────
check(
  'legal-basis.js xuất VAN_BAN_THUE_GTGT và trichDanCanCuVat khớp đúng hai chế độ',
  VAN_BAN_THUE_GTGT?.luatGtgt?.soHieu === '48/2024/QH15'
    && VAN_BAN_THUE_GTGT?.nghiDinhGiamGtgt?.soHieu === '174/2025/NĐ-CP'
    && trichDanCanCuVat({ dangApDungGiam: true, validUntil: '2026-12-31' }) === `NĐ 174/2025/NĐ-CP (giảm 8${KY_TU_PHAN_TRAM} cho đến 31/12/2026)`
    && trichDanCanCuVat({ dangApDungGiam: true, validUntil: '2027-06-30' }) === `NĐ 174/2025/NĐ-CP (giảm 8${KY_TU_PHAN_TRAM} cho đến 30/06/2027)`
    && trichDanCanCuVat({ dangApDungGiam: false }) === 'Luật Thuế GTGT',
  {
    giam: trichDanCanCuVat({ dangApDungGiam: true, validUntil: '2026-12-31' }),
    thuong: trichDanCanCuVat({ dangApDungGiam: false }),
  },
);

// ── 2. Quét toàn bộ 11.871 dòng tax.json: trước mốc trùng 1 byte; sau mốc 0 dòng còn mức 8 / trỏ NĐ 174 ──
{
  const rows = Object.values(taxData);
  const lechTruoc = [];
  const conSau = [];
  for (const row of rows) {
    const qTruoc = quyetDinhVatHienThi(row, T_TRUOC);
    const vatGoc = vatCuTruoc3064(row);
    const ccGoc = row.vat ? canCuVatCuTruoc3064(row.vat) : null;
    if (
      qTruoc.taxVat !== vatGoc
      || JSON.stringify(qTruoc.canCuVat) !== JSON.stringify(ccGoc)
    ) {
      lechTruoc.push({ hs: row.hs, qTruoc, vatGoc, ccGoc });
    }

    for (const mocSau of [T_SAU, T_SANG]) {
      const qSau = quyetDinhVatHienThi(row, mocSau);
      if (row.vat) {
        const tach = String(qSau.taxVat || '').split('/');
        if (
          tach.includes('8')
          || !qSau.canCuVat
          || qSau.canCuVat.vanBan !== 'Luật Thuế GTGT'
          || qSau.canCuVat.muc !== qSau.taxVat
          || /174\/2025/.test(qSau.canCuVat.vanBan)
        ) {
          conSau.push({ hs: row.hs, mocSau, qSau });
        }
      } else if (qSau.taxVat !== null || qSau.canCuVat !== null) {
        conSau.push({ hs: row.hs, mocSau, qSau });
      }
    }
  }
  check(
    `Toàn bộ ${rows.length} dòng tax.json tại T_TRUOC: quyetDinhVatHienThi trùng từng byte với đầu ra cũ`,
    rows.length >= 11800 && lechTruoc.length === 0,
    lechTruoc.slice(0, 3),
  );
  check(
    `Toàn bộ ${rows.length} dòng tax.json tại T_SAU & T_SANG: 0 dòng còn mức 8 trong taxVat hoặc còn trỏ NĐ 174 ở canCuVat`,
    conSau.length === 0,
    conSau.slice(0, 3),
  );
}

// ── 3. Diễn tập bộ 10 mã #3058 qua 3 mốc giờ (mapTaxRecord, mapSearchResult, buildTaxLookup, taxOf) ──
{
  const loi10Ma = [];
  for (const m of BO_10_MA_3058) {
    const row = taxData[m.hs];
    const searchItem = { hs: m.hs, vn: row.vn, cs: row.cs ? '1' : '0' };

    const recTruoc = await withFakeNow(T_TRUOC, () => mapTaxRecord(row));
    const recSau = await withFakeNow(T_SAU, () => mapTaxRecord(row));
    const recSang = await withFakeNow(T_SANG, () => mapTaxRecord(row));
    const recSauExplicit = mapTaxRecord(row, { now: T_SAU });

    const srTruoc = await withFakeNow(T_TRUOC, () => mapSearchResult(searchItem, row));
    const srSau = await withFakeNow(T_SAU, () => mapSearchResult(searchItem, row));
    const srSang = await withFakeNow(T_SANG, () => mapSearchResult(searchItem, row));

    const lkTruoc = await withFakeNow(T_TRUOC, () => buildTaxLookup(m.hs, { origin: 'CN' }));
    const lkSau = await withFakeNow(T_SAU, () => buildTaxLookup(m.hs, { origin: 'CN' }));
    const lkSang = await withFakeNow(T_SANG, () => buildTaxLookup(m.hs, { origin: 'CN' }));
    const lkSauExplicit = buildTaxLookup(m.hs, { origin: 'CN', now: T_SAU });

    const optTruoc = await withFakeNow(T_TRUOC, () =>
      buildDeclarationOptions({ top: { hs: m.hs, confidence: 85, reason: 'diễn tập #3064' } }),
    );
    const optSau = await withFakeNow(T_SAU, () =>
      buildDeclarationOptions({ top: { hs: m.hs, confidence: 85, reason: 'diễn tập #3064' } }),
    );
    const optSang = await withFakeNow(T_SANG, () =>
      buildDeclarationOptions({ top: { hs: m.hs, confidence: 85, reason: 'diễn tập #3064' } }),
    );

    const expectedVanBanTruoc = m.coNd174Truoc
      ? `NĐ 174/2025/NĐ-CP (giảm 8${KY_TU_PHAN_TRAM} cho đến 31/12/2026)`
      : 'Luật Thuế GTGT';

    // Shape camelCase giữ nguyên giữa trước và sau mốc (riêng cặp mfnTemporary / mfnTemporaryNote của nhóm xăng dầu đã có từ #3058)
    const khoaKhongTamThoi = (obj) => Object.keys(obj).filter((k) => k !== 'mfnTemporary' && k !== 'mfnTemporaryNote').join(',');
    const khoaGiong =
      khoaKhongTamThoi(recTruoc) === khoaKhongTamThoi(recSau)
      && khoaKhongTamThoi(srTruoc) === khoaKhongTamThoi(srSau);

    const optTruocThue = optTruoc[0]?.thue;
    const optSauThue = optSau[0]?.thue;
    const optSangThue = optSang[0]?.thue;

    const truocDat =
      recTruoc.taxVat === m.vatTruoc
      && srTruoc.taxVat === m.vatTruoc
      && lkTruoc.taxVat === m.vatTruoc
      && lkTruoc.canCu?.vat?.vanBan === expectedVanBanTruoc
      && lkTruoc.canCu?.vat?.muc === m.vatTruoc
      && optTruocThue?.vat === m.vatTruoc
      && (m.laXangDau
        ? optTruocThue?.mfn === '0'
          && optTruocThue?.mfnTemporary?.rate === '0'
          && optTruocThue?.mfnTemporary?.baseRate === m.mfn
          && !('mfnTemporaryNote' in optTruocThue)
        : optTruocThue?.mfn === m.mfn
          && Object.keys(optTruocThue || {}).join(',') === 'mfn,acftaCn,acftaNoteVi,vat');

    const sauDat =
      recSau.taxVat === m.vatSau
      && recSang.taxVat === m.vatSau
      && recSauExplicit.taxVat === m.vatSau
      && srSau.taxVat === m.vatSau
      && srSang.taxVat === m.vatSau
      && lkSau.taxVat === m.vatSau
      && lkSang.taxVat === m.vatSau
      && lkSauExplicit.taxVat === m.vatSau
      && lkSau.canCu?.vat?.vanBan === 'Luật Thuế GTGT'
      && lkSau.canCu?.vat?.muc === m.vatSau
      && lkSang.canCu?.vat?.vanBan === 'Luật Thuế GTGT'
      && lkSang.canCu?.vat?.muc === m.vatSau
      && lkSauExplicit.canCu?.vat?.vanBan === 'Luật Thuế GTGT'
      && optSauThue?.vat === m.vatSau
      && optSangThue?.vat === m.vatSau
      && optSauThue?.mfn === m.mfn
      && optSangThue?.mfn === m.mfn
      && (m.laXangDau
        ? !('mfnTemporary' in (optSauThue || {}))
          && !('mfnTemporary' in (optSangThue || {}))
          && optSauThue?.mfnTemporaryNote?.status === 'HET_HAN'
          && optSangThue?.mfnTemporaryNote?.status === 'HET_HAN'
        : !('mfnTemporary' in (optSauThue || {})) && !('mfnTemporaryNote' in (optSauThue || {})));

    if (!khoaGiong || !truocDat || !sauDat) {
      loi10Ma.push({
        hs: m.hs,
        khoaGiong,
        truocDat,
        sauDat,
        lkTruocVat: { tv: lkTruoc.taxVat, cc: lkTruoc.canCu?.vat, opt: optTruoc[0]?.thue },
        lkSauVat: { tv: lkSau.taxVat, cc: lkSau.canCu?.vat, opt: optSau[0]?.thue },
      });
    }
  }
  check(
    'Bộ 10 mã #3058: trước mốc trùng hiện tại từng byte; T_SAU & T_SANG cùng đổi taxVat + canCu.vat + declarationOptions[].thue.vat sạch 100 phần trăm',
    loi10Ma.length === 0,
    loi10Ma.slice(0, 2),
  );
}

// ── 4. Các mẫu biên: '*/5/8/10', '*/8/10', Chương 98 mappedHs, phân nhóm 6 số 940521 ─────────────
{
  const lkStar5810Truoc = buildTaxLookup('03061500', { now: T_TRUOC });
  const lkStar5810Sau = buildTaxLookup('03061500', { now: T_SAU });
  const lkStar810Truoc = buildTaxLookup('01012100', { now: T_TRUOC });
  const lkStar810Sau = buildTaxLookup('01012100', { now: T_SAU });
  const lkCh98Truoc = buildTaxLookup('98041500', { now: T_TRUOC });
  const lkCh98Sau = buildTaxLookup('98041500', { now: T_SAU });
  check(
    'Mẫu biên */5/8/10, */8/10 và Chương 98 mappedHs chuyển đúng trước/sau mốc 01/01/2027',
    lkStar5810Truoc.taxVat === '*/5/8/10'
      && lkStar5810Truoc.canCu?.vat?.vanBan === `NĐ 174/2025/NĐ-CP (giảm 8${KY_TU_PHAN_TRAM} cho đến 31/12/2026)`
      && lkStar5810Sau.taxVat === '*/5/10'
      && lkStar5810Sau.canCu?.vat?.vanBan === 'Luật Thuế GTGT'
      && lkStar810Truoc.taxVat === '*/8/10'
      && lkStar810Sau.taxVat === '*/10'
      && lkStar810Sau.canCu?.vat?.vanBan === 'Luật Thuế GTGT'
      && lkCh98Truoc.mappedHs?.taxVat === '*/5/8/10'
      && lkCh98Sau.mappedHs?.taxVat === '*/5/10',
    {
      s5810Sau: { tv: lkStar5810Sau.taxVat, cc: lkStar5810Sau.canCu?.vat },
      s810Sau: { tv: lkStar810Sau.taxVat, cc: lkStar810Sau.canCu?.vat },
      ch98Sau: lkCh98Sau.mappedHs?.taxVat,
    },
  );

  const subTruoc = buildTaxLookup('940521', { now: T_TRUOC });
  const subSau = buildTaxLookup('940521', { now: T_SAU });
  const conTruoc = subTruoc.relatedHsCodes?.find((x) => x.hsCode === '94052190');
  const conSau = subSau.relatedHsCodes?.find((x) => x.hsCode === '94052190');
  check(
    'Phân nhóm 6 số 940521 (tomTatThueDongCon): trước mốc taxVat="8/10", sau mốc taxVat="10" và vatReduction.rate="10"',
    conTruoc?.taxVat === '8/10'
      && conSau?.taxVat === '10'
      && conSau?.vatReduction?.rate === '10',
    { conTruoc: { tv: conTruoc?.taxVat }, conSau: { tv: conSau?.taxVat, vr: conSau?.vatReduction?.rate } },
  );
}

// ── 5. Đường chốt sớm daChotSomTrade trong lib/engine-loop.js qua 3 mốc giờ ───────────────────────
{
  const clTruoc = await withFakeNow(T_TRUOC, () =>
    classify({ tenHang: 'cốc giữ nhiệt chân không' }, { engine: 'loop' }),
  );
  const clSau = await withFakeNow(T_SAU, () =>
    classify({ tenHang: 'cốc giữ nhiệt chân không' }, { engine: 'loop' }),
  );
  const clSang = await withFakeNow(T_SANG, () =>
    classify({ tenHang: 'cốc giữ nhiệt chân không' }, { engine: 'loop' }),
  );
  const vatGoc = vatReductionOf(taxData['96170010'], T_TRUOC);
  check(
    'Nhánh daChotSomTrade (96170010 — cốc giữ nhiệt chân không): trước mốc vat="8/10", T_SAU & T_SANG tự về vat="10"',
    Boolean(vatGoc)
      && clTruoc?.results?.[0]?.hs === '96170010'
      && clTruoc?.dossier?.declarationOptions?.[0]?.thue?.vat === '8/10'
      && clSau?.dossier?.declarationOptions?.[0]?.thue?.vat === '10'
      && clSang?.dossier?.declarationOptions?.[0]?.thue?.vat === '10',
    {
      truoc: clTruoc?.dossier?.declarationOptions?.[0]?.thue,
      sau: clSau?.dossier?.declarationOptions?.[0]?.thue,
      sang: clSang?.dossier?.declarationOptions?.[0]?.thue,
    },
  );
}

// ── 6. PR B: quét đủ 18 mã NQ 43/2026 + đối chứng ngoài diện & nhánh chốt sớm xăng dầu ───────────
{
  const rawTamThoi = JSON.parse(fs.readFileSync('data/thue-tam-thoi.json', 'utf8'));
  const ds18Ma = [];
  const seen = new Set();
  for (const nhom of Object.values(rawTamThoi.nhom || {})) {
    for (const k of nhom.khoang || []) {
      if (k.to !== '2026-12-31') continue;
      for (const dhKey of k.dongHang || []) {
        for (const ma of nhom.dongHang?.[dhKey]?.ma || []) {
          if (!seen.has(ma)) {
            seen.add(ma);
            ds18Ma.push(ma);
          }
        }
      }
    }
  }
  const loi18Ma = [];
  for (const ma of ds18Ma) {
    const baseRate = taxData[ma]?.mfn || null;
    const fTruoc = mfnChoPhuongAnKhai(ma, { baseRate, now: T_TRUOC });
    const fSau = mfnChoPhuongAnKhai(ma, { baseRate, now: T_SAU });
    const optTruoc = buildDeclarationOptions({ top: { hs: ma, confidence: 85, reason: 'quét 18 mã #3064' }, now: T_TRUOC });
    const optSau = buildDeclarationOptions({ top: { hs: ma, confidence: 85, reason: 'quét 18 mã #3064' }, now: T_SAU });
    const optSang = buildDeclarationOptions({ top: { hs: ma, confidence: 85, reason: 'quét 18 mã #3064' }, now: T_SANG });
    if (
      fTruoc.mfn !== '0'
      || fTruoc.mfnTemporary?.rate !== '0'
      || fSau.mfn !== baseRate
      || fSau.mfnTemporary
      || fSau.mfnTemporaryNote?.status !== 'HET_HAN'
      || optTruoc[0]?.thue?.mfn !== '0'
      || optTruoc[0]?.thue?.mfnTemporary?.baseRate !== baseRate
      || optSau[0]?.thue?.mfn !== baseRate
      || optSau[0]?.thue?.mfnTemporary
      || optSau[0]?.thue?.mfnTemporaryNote?.status !== 'HET_HAN'
      || optSang[0]?.thue?.mfn !== baseRate
      || optSang[0]?.thue?.mfnTemporaryNote?.status !== 'HET_HAN'
    ) {
      loi18Ma.push({ ma, baseRate, fTruoc, fSau, optT: optTruoc[0]?.thue, optS: optSau[0]?.thue });
    }
  }
  const ngoaiDien = mfnChoPhuongAnKhai('27101211', { baseRate: taxData['27101211']?.mfn, now: T_TRUOC });
  check(
    `Toàn bộ ${ds18Ma.length}/${ds18Ma.length} mã NQ 43/2026 phản ánh mfn="0" trước mốc và tự quay về MFN nền + HET_HAN sau mốc; ngoài diện 27101211 giữ nguyên`,
    ds18Ma.length === 18
      && loi18Ma.length === 0
      && ngoaiDien.mfn === taxData['27101211']?.mfn
      && !('mfnTemporary' in ngoaiDien)
      && !('mfnTemporaryNote' in ngoaiDien),
    loi18Ma.slice(0, 2),
  );

  const clXangTruoc = await withFakeNow(T_TRUOC, () =>
    classify({ tenHang: 'xăng thử nghiệm diễn tập 3064' }, { engine: 'loop' }),
  );
  const clXangSau = await withFakeNow(T_SAU, () =>
    classify({ tenHang: 'xăng thử nghiệm diễn tập 3064' }, { engine: 'loop' }),
  );
  const clXangSang = await withFakeNow(T_SANG, () =>
    classify({ tenHang: 'xăng thử nghiệm diễn tập 3064' }, { engine: 'loop' }),
  );
  const thTruoc = clXangTruoc?.dossier?.declarationOptions?.[0]?.thue;
  const thSau = clXangSau?.dossier?.declarationOptions?.[0]?.thue;
  const thSang = clXangSang?.dossier?.declarationOptions?.[0]?.thue;
  const xangChotSom = (clXangTruoc?.engine?.gates || []).some((g) => g.earlyExitTradeChotSom === true);
  check(
    'Nhánh daChotSomTrade trên mã xăng dầu 27101221: trước mốc mfn="0"/mfnTemporary/vat="8/10", T_SAU & T_SANG về mfn="10"/HET_HAN/vat="10"',
    xangChotSom
      && clXangTruoc?.results?.[0]?.hs === '27101221'
      && thTruoc?.mfn === '0'
      && thTruoc?.mfnTemporary?.rate === '0'
      && thTruoc?.mfnTemporary?.baseRate === '10'
      && !('mfnTemporaryNote' in (thTruoc || {}))
      && thTruoc?.vat === '8/10'
      && thSau?.mfn === '10'
      && !('mfnTemporary' in (thSau || {}))
      && thSau?.mfnTemporaryNote?.status === 'HET_HAN'
      && thSau?.vat === '10'
      && thSang?.mfn === '10'
      && !('mfnTemporary' in (thSang || {}))
      && thSang?.mfnTemporaryNote?.status === 'HET_HAN'
      && thSang?.vat === '10',
    { xangChotSom, thTruoc, thSau, thSang },
  );
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
