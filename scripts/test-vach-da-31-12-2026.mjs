#!/usr/bin/env node
import './test-isolate-data.mjs';
import './ghim-xang-dau-2026.mjs';
/**
 * Cổng kiểm vách đá chuyển giao 31/12/2026 → 01/01/2027 (+07:00) — Chặng Đ3.
 *
 * Bảo vệ ranh giới 00:00:00+07:00 (tức 17:00:00Z ngày 31/12/2026 — UTC vẫn là năm 2026!)
 * xuyên suốt 7 tầng sản phẩm:
 *   1) Giảm GTGT 174/2025/NĐ-CP (lib/vat-reduction.js): 8/10, 5/8/10, 10/8 loại trừ, quét 11.871 dòng
 *   2) MFN tạm thời 43/2026/NQ-CP (lib/thue-tam-thoi.js): toàn bộ 18 mã xăng dầu với Date, ISO string, epoch ms
 *   3) Xuyên lib/tax-mapper.js & lib/fta.js: chứng minh vá lỗi rò tham số `now` + đảo trạng thái higherThanMfn
 *   4) Khiên đệm biên (lib/cache-ttl-vn.js): kẹp max-age/SWR và no-store sát giao thừa VN
 *   5) Độ mới dữ liệu (lib/data-freshness.js): vatReduction & mfnTemporaryFuel chuyển EXPIRING → EXPIRED
 *   6) Tương thích Móng v2 S4 & S6 (trong-so-rui-ro.js, goi-bao-ve-to-khai.js) dưới đồng hồ giả lập
 *   7) Sổ văn bản & bảng mã theo văn bản (lib/plhq-registry.js): trọn ngày 31/12 còn hiệu lực, lật đúng 0 giờ Việt Nam
 *   8) Văn bản repo tự dẫn (thẻ thủ tục, khung kiểm tra chuyên ngành): 52/2026/TT-BNNMT thay 01/2026, 03/2026/TT-BNNMT đúng 0 giờ Việt Nam (#3229)
 *
 * Thuần tất định, ngoại tuyến: 0 LLM, 0 mạng, 0 dữ liệu khách hàng thật.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { taxData } = require('../lib/data');
const { vatReductionOf, expiryInfo } = require('../lib/vat-reduction');
const { mfnTemporaryOf, ngayVN: ngayVnThueTam } = require('../lib/thue-tam-thoi');
const { mapTaxRecord, mapTaxLookup, mapSearchResult } = require('../lib/tax-mapper');
const { ftaChoXuatXu } = require('../lib/fta');
const {
  ngayVN: ngayVnCache,
  soGiayDenNuaDemVN,
  publicCacheHeaderDenNuaDemVN,
} = require('../lib/cache-ttl-vn');
const { evaluateSource, freshnessReport } = require('../lib/data-freshness');
const { tinhTrongSoRuiRo, CO_RUI_RO } = require('../lib/tri-thuc/trong-so-rui-ro');
const { dungGoiBaoVeToKhai } = require('../lib/tri-thuc/goi-bao-ve-to-khai');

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

// ── 4 mốc thời gian xung quanh giao thừa Việt Nam 31/12/2026 → 01/01/2027 (+07:00) ─────────────────
const T_30S_TRUOC = '2026-12-31T16:59:30.000Z'; // 23:59:30+07:00 ngày 31/12/2026
const T_TRUOC = '2026-12-31T16:59:59.000Z'; // 23:59:59+07:00 — giây cuối năm 2026 giờ VN
const T_NUA_GIAY_CUOI = '2026-12-31T16:59:59.500Z'; // 23:59:59.500+07:00 — còn < 1 giây
const T_SAU = '2026-12-31T17:00:00.000Z'; // 00:00:00+07:00 ngày 01/01/2027 (UTC vẫn là 2026-12-31!)
const T_SANG_2027 = '2027-01-01T00:00:01.000Z'; // 07:00:01+07:00 ngày 01/01/2027

const d30s = new Date(T_30S_TRUOC);
const dTruoc = new Date(T_TRUOC);
const dSau = new Date(T_SAU);
const dSang2027 = new Date(T_SANG_2027);

// ── Tầng 0: Chuẩn hoá `now` & ranh giới ngày giờ Việt Nam (+07:00) ─────────────────────────────────
check(
  'Tầng 0: ngayVN (thue-tam-thoi & cache-ttl-vn) chốt đúng 4 mốc 31/12/2026 → 01/01/2027 (+07:00)',
  ngayVnThueTam(d30s) === '2026-12-31' &&
    ngayVnThueTam(dTruoc) === '2026-12-31' &&
    ngayVnThueTam(dSau) === '2027-01-01' &&
    ngayVnThueTam(dSang2027) === '2027-01-01' &&
    ngayVnCache(d30s) === '2026-12-31' &&
    ngayVnCache(dTruoc) === '2026-12-31' &&
    ngayVnCache(dSau) === '2027-01-01' &&
    ngayVnCache(dSang2027) === '2027-01-01',
  {
    thue: [ngayVnThueTam(d30s), ngayVnThueTam(dTruoc), ngayVnThueTam(dSau), ngayVnThueTam(dSang2027)],
    cache: [ngayVnCache(d30s), ngayVnCache(dTruoc), ngayVnCache(dSau), ngayVnCache(dSang2027)],
  },
);

check(
  'Tầng 0: thue-tam-thoi.ngayVN nhận an toàn chuỗi ISO (+07:00 / Z), epoch ms và rơi về hôm nay khi chuỗi lỗi',
  ngayVnThueTam(T_TRUOC) === '2026-12-31' &&
    ngayVnThueTam(T_SAU) === '2027-01-01' &&
    ngayVnThueTam('2027-01-01T00:00:00+07:00') === '2027-01-01' &&
    ngayVnThueTam(Date.parse(T_TRUOC)) === '2026-12-31' &&
    ngayVnThueTam(Date.parse(T_SAU)) === '2027-01-01' &&
    /^\d{4}-\d{2}-\d{2}$/.test(ngayVnThueTam('khong-phai-ngay')) &&
    /^\d{4}-\d{2}-\d{2}$/.test(ngayVnThueTam(null)),
  {
    isoTruoc: ngayVnThueTam(T_TRUOC),
    isoSau: ngayVnThueTam(T_SAU),
    isoVn: ngayVnThueTam('2027-01-01T00:00:00+07:00'),
    epochSau: ngayVnThueTam(Date.parse(T_SAU)),
    invalid: ngayVnThueTam('khong-phai-ngay'),
  },
);

// ── Tầng 1: Giảm GTGT 174/2025/NĐ-CP (lib/vat-reduction.js) ────────────────────────────────────────
const expTruoc = expiryInfo(dTruoc);
const expSau = expiryInfo(dSau);
const expSang2027 = expiryInfo(dSang2027);
check(
  'Tầng 1: expiryInfo lật đúng giao thừa VN (16:59:59Z → expired=false/daysLeft=0; 17:00:00Z → expired=true/daysLeft=-1)',
  expTruoc?.expired === false &&
    expTruoc?.daysLeft === 0 &&
    expSau?.expired === true &&
    expSau?.daysLeft === -1 &&
    expSang2027?.expired === true &&
    expSang2027?.daysLeft === -1,
  { expTruoc, expSau, expSang2027 },
);

for (const hs810 of ['39261000', '94052190']) {
  const row = taxData[hs810];
  const v30s = vatReductionOf(row, d30s);
  const vTruoc = vatReductionOf(row, dTruoc);
  const vSau = vatReductionOf(row, dSau);
  const vSang = vatReductionOf(row, dSang2027);
  check(
    `Tầng 1 (${hs810} — dòng 8/10): trước giao thừa rate="8"/eligible=true/reduced=true; đúng 17:00:00Z về rate="10"/eligible=false/reduced=false`,
    Boolean(row) &&
      row.vat === '8/10' &&
      v30s?.rate === '8' &&
      vTruoc?.rate === '8' &&
      vTruoc?.eligible === true &&
      vTruoc?.reduced === true &&
      vSau?.rate === '10' &&
      vSau?.eligible === false &&
      vSau?.reduced === false &&
      /hết hạn/.test(vSau?.noteVi || '') &&
      /hết hạn ngày 31\/12\/2026/.test(vSau?.noteVi || '') &&
      vSang?.rate === '10' &&
      vSang?.eligible === false,
    { vTruoc, vSau },
  );
}

const row5810 = Object.values(taxData).find((r) => r.vat === '5/8/10' && !String(r.giam_vat || '').trim());
check(
  `Tầng 1 (${row5810?.hs || 'N/A'} — dòng 3 mức 5/8/10): mức cao nhất 10 ở cả hai phía giao thừa; đúng 17:00:00Z câu ghi chú bỏ mức 8`,
  (() => {
    if (!row5810) return false;
    const b = vatReductionOf(row5810, dTruoc);
    const a = vatReductionOf(row5810, dSau);
    const s = vatReductionOf(row5810, dSang2027);
    return (
      [b, a, s].every((v) => v && v.rate === '10' && ['alternateRate', 'eligible', 'reduced', 'legalBasis'].every((k) => v[k] === null)) &&
      /^Biểu ghi nhiều mức: 5\u0025, 8\u0025, 10\u0025/.test(b.noteVi) &&
      [a, s].every((v) => /^Còn các mức 5\u0025, 10\u0025/.test(v.noteVi) && /hết hạn/.test(v.noteVi))
    );
  })(),
  row5810 ? { hs: row5810.hs, truoc: vatReductionOf(row5810, dTruoc), sau: vatReductionOf(row5810, dSau) } : null,
);

const row108Excl = Object.values(taxData).find((r) => r.vat === '10/8' && String(r.giam_vat || '').trim());
check(
  `Tầng 1 (${row108Excl?.hs || 'N/A'} — dòng loại trừ 10/8 có giam_vat): giữ nguyên rate="10"/eligible=false ở cả trước và sau giao thừa`,
  (() => {
    if (!row108Excl) return false;
    const b = vatReductionOf(row108Excl, dTruoc);
    const a = vatReductionOf(row108Excl, dSau);
    const s = vatReductionOf(row108Excl, dSang2027);
    return (
      b?.rate === '10' &&
      b?.eligible === false &&
      b?.reduced === false &&
      a?.rate === '10' &&
      a?.eligible === false &&
      a?.reduced === false &&
      s?.rate === '10' &&
      s?.eligible === false
    );
  })(),
  row108Excl ? { hs: row108Excl.hs, truoc: vatReductionOf(row108Excl, dTruoc), sau: vatReductionOf(row108Excl, dSau) } : null,
);

// Quét toàn bộ biểu thuế thật đúng giây 17:00:00Z (UTC vẫn là 2026-12-31)
{
  let conRate8 = 0;
  let tongDong = 0;
  for (const row of Object.values(taxData)) {
    tongDong += 1;
    const v = vatReductionOf(row, dSau);
    if (v?.rate === '8') conRate8 += 1;
  }
  check(
    `Tầng 1 (toàn bộ ${tongDong} dòng taxData tại 17:00:00Z ngày 31/12/2026): 0 dòng còn trả rate="8"`,
    tongDong >= 11000 && conRate8 === 0,
    { tongDong, conRate8 },
  );
}

// ── Tầng 2: MFN tạm thời 43/2026/NQ-CP (lib/thue-tam-thoi.js) ──────────────────────────────────────
const rawThueTamThoi = JSON.parse(fs.readFileSync('data/thue-tam-thoi.json', 'utf8'));
const maHetHan3112 = [];
{
  const seen = new Set();
  for (const nhom of Object.values(rawThueTamThoi.nhom || {})) {
    for (const k of nhom.khoang || []) {
      if (k.to !== '2026-12-31') continue;
      for (const dhKey of k.dongHang || []) {
        for (const ma of nhom.dongHang?.[dhKey]?.ma || []) {
          if (!seen.has(ma)) {
            seen.add(ma);
            maHetHan3112.push(ma);
          }
        }
      }
    }
  }
}

check(
  `Tầng 2: đọc đủ danh sách mã có khoảng to="2026-12-31" từ data/thue-tam-thoi.json (${maHetHan3112.length} mã)`,
  maHetHan3112.length === 18,
  { count: maHetHan3112.length, maHetHan3112 },
);

{
  const loiTruoc = [];
  const loiSau = [];
  for (const ma of maHetHan3112) {
    const baseRate = taxData[ma]?.mfn || null;
    for (const nowTruoc of [dTruoc, T_TRUOC, Date.parse(T_TRUOC)]) {
      const r = mfnTemporaryOf(ma, { baseRate, now: nowTruoc });
      if (
        !r?.mfnTemporary ||
        r.mfnTemporary.rate !== '0' ||
        r.mfnTemporary.validUntil !== '2026-12-31' ||
        r.mfnTemporary.daysLeft !== 0 ||
        r.mfnTemporaryNote
      ) {
        loiTruoc.push({ ma, nowType: typeof nowTruoc, r });
      }
    }
    for (const nowSau of [dSau, T_SAU, '2027-01-01T00:00:00+07:00', Date.parse(T_SAU), dSang2027]) {
      const r = mfnTemporaryOf(ma, { baseRate, now: nowSau });
      if (
        r?.mfnTemporary ||
        r?.mfnTemporaryNote?.status !== 'HET_HAN' ||
        r?.mfnTemporaryNote?.rate !== null ||
        r?.mfnTemporaryNote?.lastPeriodTo !== '2026-12-31'
      ) {
        loiSau.push({ ma, nowType: typeof nowSau, r });
      }
    }
  }
  check(
    `Tầng 2: toàn bộ ${maHetHan3112.length}/${maHetHan3112.length} mã NQ 43/2026 tại 16:59:59Z (Date + ISO + epoch ms) đều trả mfnTemporary.rate="0" & validUntil="2026-12-31"`,
    loiTruoc.length === 0,
    loiTruoc.slice(0, 3),
  );
  check(
    `Tầng 2: toàn bộ ${maHetHan3112.length}/${maHetHan3112.length} mã NQ 43/2026 tại 17:00:00Z & sáng 01/01/2027 (Date + ISO + epoch ms) đều mất mfnTemporary và trả mfnTemporaryNote.status="HET_HAN"`,
    loiSau.length === 0,
    loiSau.slice(0, 3),
  );
}

check(
  'Tầng 2: mã xăng ngoài diện NQ 43/2026 (27101211) trả null ở cả trước và sau giao thừa',
  mfnTemporaryOf('27101211', { baseRate: taxData['27101211']?.mfn, now: dTruoc }) === null &&
    mfnTemporaryOf('27101211', { baseRate: taxData['27101211']?.mfn, now: dSau }) === null,
);

// ── Tầng 3: Xuyên lib/tax-mapper.js & lib/fta.js (chứng minh vá lỗi rò `now`) ──────────────────────
const MA_XANG_CHINH = maHetHan3112.includes('27101224') ? '27101224' : maHetHan3112[0];
const recXang = taxData[MA_XANG_CHINH];
const mfnNenXangSo = Number(recXang?.mfn);

{
  const mtTruocDate = mapTaxRecord(recXang, { now: dTruoc });
  const mtTruocIso = mapTaxRecord(recXang, { now: T_TRUOC });
  const mtSauDate = mapTaxRecord(recXang, { now: dSau });
  const mtSauIso = mapTaxRecord(recXang, { now: T_SAU });
  const mtSang = mapTaxRecord(recXang, { now: dSang2027 });
  check(
    `Tầng 3: mapTaxRecord(${MA_XANG_CHINH}, { now }) chuyển mượt qua giao thừa VN (16:59:59Z → 0%; 17:00:00Z → HET_HAN, taxNkPreferential giữ mức nền "${recXang?.mfn}")`,
    mtTruocDate?.mfnTemporary?.rate === '0' &&
      !('mfnTemporaryNote' in mtTruocDate) &&
      mtTruocIso?.mfnTemporary?.rate === '0' &&
      !('mfnTemporary' in mtSauDate) &&
      mtSauDate?.mfnTemporaryNote?.status === 'HET_HAN' &&
      !('mfnTemporary' in mtSauIso) &&
      mtSauIso?.mfnTemporaryNote?.status === 'HET_HAN' &&
      !('mfnTemporary' in mtSang) &&
      mtSang?.mfnTemporaryNote?.status === 'HET_HAN' &&
      mtTruocDate.taxNkPreferential === recXang.mfn &&
      mtSauDate.taxNkPreferential === recXang.mfn,
    {
      truoc: { tam: mtTruocDate?.mfnTemporary?.rate, note: mtTruocDate?.mfnTemporaryNote?.status, mfn: mtTruocDate?.taxNkPreferential },
      sau: { tam: mtSauDate?.mfnTemporary?.rate, note: mtSauDate?.mfnTemporaryNote?.status, mfn: mtSauDate?.taxNkPreferential },
    },
  );

  const mlTruoc = mapTaxLookup(MA_XANG_CHINH, { now: dTruoc });
  const mlSau = mapTaxLookup(MA_XANG_CHINH, { now: dSau });
  check(
    `Tầng 3: mapTaxLookup(${MA_XANG_CHINH}, { now }) truyền xuyên now xuống mapTaxRecord đúng qua giao thừa VN`,
    mlTruoc?.found === true &&
      mlTruoc?.mfnTemporary?.rate === '0' &&
      mlSau?.found === true &&
      !('mfnTemporary' in mlSau) &&
      mlSau?.mfnTemporaryNote?.status === 'HET_HAN',
    { mlTruoc: mlTruoc?.mfnTemporary?.rate, mlSau: mlSau?.mfnTemporaryNote?.status },
  );

  const searchItem = { hs: MA_XANG_CHINH, vn: recXang.vn, cs: recXang.cs ? '1' : '0' };
  const msTruoc = mapSearchResult(searchItem, recXang, { now: dTruoc });
  const msSauDate = mapSearchResult(searchItem, recXang, { now: dSau });
  const msSauIso = mapSearchResult(searchItem, recXang, { now: T_SAU });
  check(
    `Tầng 3: mapSearchResult(${MA_XANG_CHINH}, rec, { now }) có mfnTemporary trước giao thừa và mất mfnTemporary đúng 17:00:00Z`,
    msTruoc?.mfnTemporary?.rate === '0' &&
      !('mfnTemporaryNote' in msTruoc) &&
      !('mfnTemporary' in msSauDate) &&
      msSauDate?.mfnTemporaryNote?.status === 'HET_HAN' &&
      !('mfnTemporary' in msSauIso) &&
      msSauIso?.mfnTemporaryNote?.status === 'HET_HAN',
    { msTruoc: msTruoc?.mfnTemporary?.rate, msSauDate: msSauDate?.mfnTemporaryNote?.status },
  );

  const ftaTruocDate = ftaChoXuatXu(MA_XANG_CHINH, 'KR', { now: dTruoc });
  const ftaTruocIso = ftaChoXuatXu(MA_XANG_CHINH, 'KR', { now: T_TRUOC });
  const ftaSauDate = ftaChoXuatXu(MA_XANG_CHINH, 'KR', { now: dSau });
  const ftaSauIso = ftaChoXuatXu(MA_XANG_CHINH, 'KR', { now: T_SAU });
  const ftaSang = ftaChoXuatXu(MA_XANG_CHINH, 'KR', { now: dSang2027 });
  check(
    `Tầng 3: ftaChoXuatXu(${MA_XANG_CHINH}, "KR", { now }) lật MFN 0 → ${mfnNenXangSo} và đảo cờ higherThanMfn (AKFTA 8% so với MFN 0% vs 10%) đúng 17:00:00Z`,
    ftaTruocDate?.mfn === 0 &&
      ftaTruocDate?.mfnTemporary?.rate === '0' &&
      ftaTruocIso?.mfn === 0 &&
      ftaTruocDate?.totNhat?.higherThanMfn === true &&
      ftaSauDate?.mfn === mfnNenXangSo &&
      ftaSauDate?.mfn > 0 &&
      !('mfnTemporary' in ftaSauDate) &&
      ftaSauIso?.mfn === mfnNenXangSo &&
      !('mfnTemporary' in ftaSauIso) &&
      ftaSang?.mfn === mfnNenXangSo &&
      !ftaSauDate?.totNhat?.higherThanMfn,
    {
      truoc: { mfn: ftaTruocDate?.mfn, tam: ftaTruocDate?.mfnTemporary?.rate, higher: ftaTruocDate?.totNhat?.higherThanMfn },
      sau: { mfn: ftaSauDate?.mfn, tam: ftaSauDate?.mfnTemporary, higher: ftaSauDate?.totNhat?.higherThanMfn },
    },
  );

  // Quét toàn bộ 18 mã NQ 43/2026 xuyên mapTaxRecord, mapSearchResult và ftaChoXuatXu
  const loiSweepT3 = [];
  for (const ma of maHetHan3112) {
    const rec = taxData[ma];
    const item = { hs: ma, vn: rec?.vn || '', cs: rec?.cs ? '1' : '0' };
    const rTruoc = mapTaxRecord(rec, { now: dTruoc });
    const rSau = mapTaxRecord(rec, { now: dSau });
    const sTruoc = mapSearchResult(item, rec, { now: dTruoc });
    const sSau = mapSearchResult(item, rec, { now: dSau });
    const fTruoc = ftaChoXuatXu(ma, 'KR', { now: dTruoc });
    const fSau = ftaChoXuatXu(ma, 'KR', { now: dSau });
    if (
      rTruoc?.mfnTemporary?.rate !== '0' ||
      rSau?.mfnTemporary ||
      rSau?.mfnTemporaryNote?.status !== 'HET_HAN' ||
      sTruoc?.mfnTemporary?.rate !== '0' ||
      sSau?.mfnTemporary ||
      sSau?.mfnTemporaryNote?.status !== 'HET_HAN' ||
      fTruoc?.mfn !== 0 ||
      fSau?.mfn !== Number(rec?.mfn) ||
      fSau?.mfnTemporary
    ) {
      loiSweepT3.push(ma);
    }
  }
  check(
    `Tầng 3: toàn bộ ${maHetHan3112.length}/${maHetHan3112.length} mã NQ 43/2026 đều lật đồng bộ xuyên mapTaxRecord, mapSearchResult và ftaChoXuatXu đúng 17:00:00Z`,
    loiSweepT3.length === 0,
    loiSweepT3,
  );

  // Hàng bị loại trừ khỏi diện giảm GTGT: câu dẫn nghị định giảm thuế chỉ phát khi nghị định còn hiệu lực; hết hạn thì khoá còn, giá trị null.
  const recLoaiTru = taxData['87021010'];
  const ltTruoc = mapTaxRecord(recLoaiTru, { now: dTruoc });
  const ltSau = mapTaxRecord(recLoaiTru, { now: dSau });
  const soLoaiTruConCau = Object.values(taxData).filter((r) => r && r.giam_vat && mapTaxRecord(r, { now: dSau }).taxVatReduction != null).length;
  check(
    'Tầng 3: taxVatReduction của hàng bị loại trừ (87021010) còn câu tới giây cuối 31/12, sang 0 giờ 01/01 là null, bộ khoá không đổi; không mã nào còn dẫn nghị định đã hết hạn',
    ltTruoc.taxVatReduction === recLoaiTru.giam_vat && /174\/2025/.test(ltTruoc.taxVatReduction)
      && 'taxVatReduction' in ltSau && ltSau.taxVatReduction === null
      && JSON.stringify(Object.keys(ltTruoc)) === JSON.stringify(Object.keys(ltSau))
      && soLoaiTruConCau === 0,
    `truoc=${String(ltTruoc.taxVatReduction).slice(0, 40)} sau=${ltSau.taxVatReduction} conCau=${soLoaiTruConCau}`,
  );

  // Tương thích ngược: gọi không có `now` vẫn hoạt động bình thường
  const mtDefault = mapTaxRecord(recXang);
  const msDefault = mapSearchResult(searchItem, recXang);
  const ftaDefault = ftaChoXuatXu(MA_XANG_CHINH, 'KR');
  check(
    'Tầng 3: tương thích ngược 100% khi không truyền tham số `now` cho mapTaxRecord / mapSearchResult / ftaChoXuatXu',
    Boolean(mtDefault && mtDefault.hsCode === MA_XANG_CHINH && msDefault && msDefault.hsCode === MA_XANG_CHINH && ftaDefault && ftaDefault.hsCode === MA_XANG_CHINH),
  );
}

// ── Tầng 4: Khiên đệm biên (lib/cache-ttl-vn.js) ───────────────────────────────────────────────────
{
  const h30s = publicCacheHeaderDenNuaDemVN(86400, 3600, d30s);
  const h1s = publicCacheHeaderDenNuaDemVN(86400, 3600, dTruoc);
  const hSub = publicCacheHeaderDenNuaDemVN(86400, 3600, new Date(T_NUA_GIAY_CUOI));
  const hSauFull = publicCacheHeaderDenNuaDemVN(86400, 3600, dSau);
  const hSauSwr = publicCacheHeaderDenNuaDemVN(82800, 3600, dSau);
  const hSangFull = publicCacheHeaderDenNuaDemVN(86400, 3600, dSang2027);
  const hSangSwr = publicCacheHeaderDenNuaDemVN(3600, 3600, dSang2027);

  check(
    'Tầng 4: lúc 23:59:30+07:00 (còn 30s) kẹp "public, max-age=30" (0 SWR — không tràn qua giao thừa)',
    soGiayDenNuaDemVN(d30s) === 30 && h30s === 'public, max-age=30',
    { rem: soGiayDenNuaDemVN(d30s), h30s },
  );
  check(
    'Tầng 4: giây cuối 23:59:59+07:00 trả "public, max-age=1"; nửa giây cuối 23:59:59.500+07:00 trả "no-store"',
    soGiayDenNuaDemVN(dTruoc) === 1 &&
      h1s === 'public, max-age=1' &&
      soGiayDenNuaDemVN(new Date(T_NUA_GIAY_CUOI)) === 0 &&
      hSub === 'no-store',
    { h1s, hSub },
  );
  check(
    'Tầng 4: đúng 00:00:00+07:00 ngày 01/01/2027 mở lại trần 86400s (max-age=82800 + swr=3600 = 86400; 86400 → max-age=86400) và 07:00:01+07:00 còn 61199s',
    soGiayDenNuaDemVN(dSau) === 86400 &&
      hSauSwr === 'public, max-age=82800, stale-while-revalidate=3600' &&
      hSauFull === 'public, max-age=86400' &&
      soGiayDenNuaDemVN(dSang2027) === 61199 &&
      hSangFull === 'public, max-age=61199' &&
      hSangSwr === 'public, max-age=3600, stale-while-revalidate=3600',
    { hSauFull, hSauSwr, hSangFull, hSangSwr },
  );
}

// ── Tầng 5: Độ mới dữ liệu (lib/data-freshness.js) ─────────────────────────────────────────────────
{
  const manifest = JSON.parse(fs.readFileSync('data/data-freshness.json', 'utf8')).sources || {};
  const vatSrc = manifest.vatReduction;
  const fuelSrc = { ...manifest.mfnTemporaryFuel, validUntil: '2026-12-31' }; // ghim như scripts/ghim-xang-dau-2026.mjs

  // Giữ nguyên cấu hình gốc từ data-freshness.json, chỉ neo lastCheckedAt gần cuối tháng 12 để cô lập ranh giới EXPIRING → EXPIRED (không bị DUE che khuất)
  const evVatTruoc = evaluateSource('vatReduction', { ...vatSrc, lastCheckedAt: '2026-12-20' }, dTruoc);
  const evVatSau = evaluateSource('vatReduction', { ...vatSrc, lastCheckedAt: '2026-12-20' }, dSau);
  const evVatSang = evaluateSource('vatReduction', { ...vatSrc, lastCheckedAt: '2026-12-20' }, dSang2027);

  check(
    'Tầng 5: evaluateSource(vatReduction) chuyển đúng EXPIRING (16:59:59Z, 0 ngày) → EXPIRED (17:00:00Z, -1 ngày)',
    vatSrc?.validUntil === '2026-12-31' &&
      evVatTruoc.status === 'EXPIRING' &&
      evVatTruoc.daysUntilExpiry === 0 &&
      evVatSau.status === 'EXPIRED' &&
      evVatSau.daysUntilExpiry === -1 &&
      evVatSang.status === 'EXPIRED',
    { evVatTruoc, evVatSau },
  );

  const evFuelTruoc = evaluateSource('mfnTemporaryFuel', { ...fuelSrc, lastCheckedAt: '2026-12-20' }, dTruoc);
  const evFuelSau = evaluateSource('mfnTemporaryFuel', { ...fuelSrc, lastCheckedAt: '2026-12-20' }, dSau);
  check(
    'Tầng 5: evaluateSource(mfnTemporaryFuel) chuyển đồng thời EXPIRING (16:59:59Z) → EXPIRED (17:00:00Z)',
    fuelSrc?.validUntil === '2026-12-31' &&
      evFuelTruoc.status === 'EXPIRING' &&
      evFuelTruoc.daysUntilExpiry === 0 &&
      evFuelSau.status === 'EXPIRED' &&
      evFuelSau.daysUntilExpiry === -1,
    { evFuelTruoc, evFuelSau },
  );

  const repSau = freshnessReport(dSau);
  const repVatSau = repSau.sources.find((s) => s.key === 'vatReduction');
  const repFuelSau = repSau.sources.find((s) => s.key === 'mfnTemporaryFuel');
  check(
    'Tầng 5: freshnessReport(17:00:00Z) báo ok=false với vatReduction ở trạng thái EXPIRED; mfnTemporaryFuel theo hạn thật của tệp',
    repSau.ok === false && repVatSau?.status === 'EXPIRED' && (repFuelSau?.status === 'EXPIRED') === (manifest.mfnTemporaryFuel.validUntil <= '2026-12-31'),
    { ok: repSau.ok, vat: repVatSau?.status, fuel: repFuelSau?.status },
  );
}

// ── Tầng 6: Tương thích Móng v2 S4 (trong-so-rui-ro) & S6 (goi-bao-ve-to-khai) ─────────────────────
{
  const s4DenTruoc = await withFakeNow(T_TRUOC, () =>
    tinhTrongSoRuiRo({
      maChinh: '94052190',
      xuatXu: 'CN',
      thongTinHang: { tenHang: 'Đèn bàn LED tổng hợp không dữ liệu khách', moTa: 'Đèn chiếu sáng dân dụng' },
    }),
  );
  const s4DenSau = await withFakeNow(T_SAU, () =>
    tinhTrongSoRuiRo({
      maChinh: '94052190',
      xuatXu: 'CN',
      thongTinHang: { tenHang: 'Đèn bàn LED tổng hợp không dữ liệu khách', moTa: 'Đèn chiếu sáng dân dụng' },
    }),
  );
  check(
    'Tầng 6 (S4 — 94052190): đồng hồ giả 16:59:59Z vs 17:00:00Z lật ngayKhai 2026-12-31 → 2027-01-01, VAT 8 → 10, gắn cờ CHUYEN_TIEP_HIEU_LUC_THUE, 0 ký tự phần trăm',
    s4DenTruoc.sieuDuLieu?.ngayKhai === '2026-12-31' &&
      s4DenTruoc.lop1Thue?.vat?.rate === '8' &&
      s4DenTruoc.lop1Thue?.vat?.reduced === true &&
      s4DenTruoc.lop1Thue?.nhayCamChuyenTiep?.coNhayCam === true &&
      s4DenTruoc.lop1Thue?.nhayCamChuyenTiep?.soNgayDenMoc === 0 &&
      s4DenTruoc.coRuiRo.includes(CO_RUI_RO.CHUYEN_TIEP_HIEU_LUC_THUE) &&
      s4DenSau.sieuDuLieu?.ngayKhai === '2027-01-01' &&
      s4DenSau.lop1Thue?.vat?.rate === '10' &&
      s4DenSau.lop1Thue?.vat?.reduced === false &&
      s4DenSau.lop1Thue?.nhayCamChuyenTiep?.soNgayDenMoc === -1 &&
      !JSON.stringify(s4DenTruoc).includes('%') &&
      !JSON.stringify(s4DenSau).includes('%'),
    {
      truoc: { ngay: s4DenTruoc.sieuDuLieu?.ngayKhai, vat: s4DenTruoc.lop1Thue?.vat?.rate, soNgay: s4DenTruoc.lop1Thue?.nhayCamChuyenTiep?.soNgayDenMoc },
      sau: { ngay: s4DenSau.sieuDuLieu?.ngayKhai, vat: s4DenSau.lop1Thue?.vat?.rate, soNgay: s4DenSau.lop1Thue?.nhayCamChuyenTiep?.soNgayDenMoc },
    },
  );

  const s4XangTruoc = await withFakeNow(T_TRUOC, () =>
    tinhTrongSoRuiRo({
      maChinh: MA_XANG_CHINH,
      xuatXu: 'KR',
      thongTinHang: { tenHang: 'Xăng nhiên liệu động cơ mẫu thử tổng hợp', moTa: 'Dầu mỏ tinh chế' },
    }),
  );
  const s4XangSau = await withFakeNow(T_SAU, () =>
    tinhTrongSoRuiRo({
      maChinh: MA_XANG_CHINH,
      xuatXu: 'KR',
      thongTinHang: { tenHang: 'Xăng nhiên liệu động cơ mẫu thử tổng hợp', moTa: 'Dầu mỏ tinh chế' },
    }),
  );
  check(
    `Tầng 6 (S4 — ${MA_XANG_CHINH} xăng dầu NQ 43): 16:59:59Z → MFN 0 / VAT 8 (DANG_AP_DUNG); 17:00:00Z → MFN ${mfnNenXangSo} / VAT 10 (HET_HAN)`,
    s4XangTruoc.sieuDuLieu?.ngayKhai === '2026-12-31' &&
      s4XangTruoc.lop1Thue?.mfn === 0 &&
      s4XangTruoc.lop1Thue?.mfnTamThoi?.dangApDung === true &&
      s4XangTruoc.lop1Thue?.mfnTamThoi?.trangThai === 'DANG_AP_DUNG' &&
      s4XangTruoc.lop1Thue?.vat?.rate === '8' &&
      s4XangTruoc.lop1Thue?.nhayCamChuyenTiep?.truocChuyenTiep?.mfnApDung === 0 &&
      s4XangTruoc.lop1Thue?.nhayCamChuyenTiep?.sauChuyenTiep?.mfnApDung === mfnNenXangSo &&
      s4XangSau.sieuDuLieu?.ngayKhai === '2027-01-01' &&
      s4XangSau.lop1Thue?.mfn === mfnNenXangSo &&
      s4XangSau.lop1Thue?.mfnTamThoi?.dangApDung === false &&
      s4XangSau.lop1Thue?.mfnTamThoi?.trangThai === 'HET_HAN' &&
      s4XangSau.lop1Thue?.vat?.rate === '10' &&
      !JSON.stringify(s4XangTruoc).includes('%') &&
      !JSON.stringify(s4XangSau).includes('%'),
    {
      truoc: { mfn: s4XangTruoc.lop1Thue?.mfn, tt: s4XangTruoc.lop1Thue?.mfnTamThoi?.trangThai, vat: s4XangTruoc.lop1Thue?.vat?.rate },
      sau: { mfn: s4XangSau.lop1Thue?.mfn, tt: s4XangSau.lop1Thue?.mfnTamThoi?.trangThai, vat: s4XangSau.lop1Thue?.vat?.rate },
    },
  );

  const s4NgoaiTruoc = await withFakeNow(T_TRUOC, () =>
    tinhTrongSoRuiRo({
      maChinh: '27101211',
      xuatXu: 'KR',
      thongTinHang: { tenHang: 'Xăng RON 97 mẫu thử tổng hợp', moTa: 'Nhiên liệu động cơ' },
    }),
  );
  const s4NgoaiSau = await withFakeNow(T_SAU, () =>
    tinhTrongSoRuiRo({
      maChinh: '27101211',
      xuatXu: 'KR',
      thongTinHang: { tenHang: 'Xăng RON 97 mẫu thử tổng hợp', moTa: 'Nhiên liệu động cơ' },
    }),
  );
  check(
    'Tầng 6 (S4 — 27101211 ngoài diện NQ 43): giữ nguyên MFN nền 20 ở hai mốc và chỉ lật VAT 8 → 10',
    s4NgoaiTruoc.lop1Thue?.mfn === 20 &&
      s4NgoaiTruoc.lop1Thue?.mfnTamThoi === null &&
      s4NgoaiTruoc.lop1Thue?.vat?.rate === '8' &&
      s4NgoaiSau.lop1Thue?.mfn === 20 &&
      s4NgoaiSau.lop1Thue?.mfnTamThoi === null &&
      s4NgoaiSau.lop1Thue?.vat?.rate === '10',
    {
      truoc: { mfn: s4NgoaiTruoc.lop1Thue?.mfn, vat: s4NgoaiTruoc.lop1Thue?.vat?.rate },
      sau: { mfn: s4NgoaiSau.lop1Thue?.mfn, vat: s4NgoaiSau.lop1Thue?.vat?.rate },
    },
  );

  // S6: dungGoiBaoVeToKhai neo theo ngày Việt Nam tại đồng hồ giả T_TRUOC vs T_SAU
  const s6DenTruoc = await withFakeNow(T_TRUOC, () =>
    dungGoiBaoVeToKhai({
      maHs: '94052190',
      statusPhanLoai: 'REVIEW',
      kiemVetDat: false,
      ngayDangKyToKhai: ngayVnCache(new Date()),
      attrs: { tenHang: 'Đèn bàn LED tổng hợp', origin: 'CN', tinhTrang: 'Mới chưa qua sử dụng' },
    }),
  );
  const s6DenSau = await withFakeNow(T_SAU, () =>
    dungGoiBaoVeToKhai({
      maHs: '94052190',
      statusPhanLoai: 'REVIEW',
      kiemVetDat: false,
      ngayDangKyToKhai: ngayVnCache(new Date()),
      attrs: { tenHang: 'Đèn bàn LED tổng hợp', origin: 'CN', tinhTrang: 'Mới chưa qua sử dụng' },
    }),
  );
  check(
    'Tầng 6 (S6 — 94052190): hồ sơ KTSTQ lật vatApDung "8" → "10", conHieuLucUuDai true → false, maBamNoiDung đổi tất định, 0 ký tự phần trăm',
    s6DenTruoc.hoSoKtstq?.ngayDangKyToKhai === '2026-12-31' &&
      s6DenTruoc.hoSoKtstq?.thueTaiNgayKhai?.vatApDung === '8' &&
      s6DenTruoc.hoSoKtstq?.thueTaiNgayKhai?.conHieuLucUuDai === true &&
      s6DenSau.hoSoKtstq?.ngayDangKyToKhai === '2027-01-01' &&
      s6DenSau.hoSoKtstq?.thueTaiNgayKhai?.vatApDung === '10' &&
      s6DenSau.hoSoKtstq?.thueTaiNgayKhai?.conHieuLucUuDai === false &&
      /^[a-f0-9]{64}$/.test(s6DenTruoc.hoSoKtstq?.maBamNoiDung || '') &&
      /^[a-f0-9]{64}$/.test(s6DenSau.hoSoKtstq?.maBamNoiDung || '') &&
      s6DenTruoc.hoSoKtstq.maBamNoiDung !== s6DenSau.hoSoKtstq.maBamNoiDung &&
      !JSON.stringify(s6DenTruoc).includes('%') &&
      !JSON.stringify(s6DenSau).includes('%'),
    {
      truoc: s6DenTruoc.hoSoKtstq?.thueTaiNgayKhai,
      sau: s6DenSau.hoSoKtstq?.thueTaiNgayKhai,
    },
  );

  const s6XangTruoc = await withFakeNow(T_TRUOC, () =>
    dungGoiBaoVeToKhai({
      maHs: MA_XANG_CHINH,
      statusPhanLoai: 'REVIEW',
      kiemVetDat: false,
      ngayDangKyToKhai: ngayVnCache(new Date()),
      attrs: { tenHang: 'Xăng chưa pha chế mẫu thử tổng hợp', origin: 'KR', tinhTrang: 'Mới chưa qua sử dụng' },
    }),
  );
  const s6XangSau = await withFakeNow(T_SAU, () =>
    dungGoiBaoVeToKhai({
      maHs: MA_XANG_CHINH,
      statusPhanLoai: 'REVIEW',
      kiemVetDat: false,
      ngayDangKyToKhai: ngayVnCache(new Date()),
      attrs: { tenHang: 'Xăng chưa pha chế mẫu thử tổng hợp', origin: 'KR', tinhTrang: 'Mới chưa qua sử dụng' },
    }),
  );
  check(
    `Tầng 6 (S6 — ${MA_XANG_CHINH} xăng dầu NQ 43): hồ sơ KTSTQ lật đồng thời mfnApDung "0" → "${recXang.mfn}", mfnTemporaryStatus DANG_AP_DUNG → HET_HAN, vatApDung "8" → "10", 0 ký tự phần trăm`,
    s6XangTruoc.hoSoKtstq?.thueTaiNgayKhai?.mfnApDung === '0' &&
      s6XangTruoc.hoSoKtstq?.thueTaiNgayKhai?.mfnTemporaryStatus === 'DANG_AP_DUNG' &&
      s6XangTruoc.hoSoKtstq?.thueTaiNgayKhai?.vatApDung === '8' &&
      s6XangTruoc.hoSoKtstq?.thueTaiNgayKhai?.conHieuLucUuDai === true &&
      s6XangSau.hoSoKtstq?.thueTaiNgayKhai?.mfnApDung === String(recXang.mfn) &&
      s6XangSau.hoSoKtstq?.thueTaiNgayKhai?.mfnTamThoi === null &&
      s6XangSau.hoSoKtstq?.thueTaiNgayKhai?.mfnTemporaryStatus === 'HET_HAN' &&
      s6XangSau.hoSoKtstq?.thueTaiNgayKhai?.vatApDung === '10' &&
      s6XangSau.hoSoKtstq?.thueTaiNgayKhai?.conHieuLucUuDai === false &&
      !JSON.stringify(s6XangTruoc).includes('%') &&
      !JSON.stringify(s6XangSau).includes('%'),
    {
      truoc: s6XangTruoc.hoSoKtstq?.thueTaiNgayKhai,
      sau: s6XangSau.hoSoKtstq?.thueTaiNgayKhai,
    },
  );
  const s6NgoaiTruoc = await withFakeNow(T_TRUOC, () =>
    dungGoiBaoVeToKhai({
      maHs: '27101211',
      statusPhanLoai: 'REVIEW',
      kiemVetDat: false,
      ngayDangKyToKhai: ngayVnCache(new Date()),
      attrs: { tenHang: 'Xăng RON 97 mẫu thử tổng hợp', origin: 'KR', tinhTrang: 'Mới chưa qua sử dụng' },
    }),
  );
  const s6NgoaiSau = await withFakeNow(T_SAU, () =>
    dungGoiBaoVeToKhai({
      maHs: '27101211',
      statusPhanLoai: 'REVIEW',
      kiemVetDat: false,
      ngayDangKyToKhai: ngayVnCache(new Date()),
      attrs: { tenHang: 'Xăng RON 97 mẫu thử tổng hợp', origin: 'KR', tinhTrang: 'Mới chưa qua sử dụng' },
    }),
  );
  check(
    'Tầng 6 (S6 — 27101211 ngoài diện NQ 43): giữ mfnApDung "20" ở cả hai mốc, chỉ lật vatApDung "8" → "10" và conHieuLucUuDai true → false',
    s6NgoaiTruoc.hoSoKtstq?.thueTaiNgayKhai?.mfnApDung === '20' &&
      s6NgoaiTruoc.hoSoKtstq?.thueTaiNgayKhai?.mfnTemporaryStatus === 'KHONG_AP_DUNG' &&
      s6NgoaiTruoc.hoSoKtstq?.thueTaiNgayKhai?.vatApDung === '8' &&
      s6NgoaiTruoc.hoSoKtstq?.thueTaiNgayKhai?.conHieuLucUuDai === true &&
      s6NgoaiSau.hoSoKtstq?.thueTaiNgayKhai?.mfnApDung === '20' &&
      s6NgoaiSau.hoSoKtstq?.thueTaiNgayKhai?.mfnTemporaryStatus === 'KHONG_AP_DUNG' &&
      s6NgoaiSau.hoSoKtstq?.thueTaiNgayKhai?.vatApDung === '10' &&
      s6NgoaiSau.hoSoKtstq?.thueTaiNgayKhai?.conHieuLucUuDai === false &&
      !JSON.stringify(s6NgoaiTruoc).includes('%') &&
      !JSON.stringify(s6NgoaiSau).includes('%'),
    {
      truoc: s6NgoaiTruoc.hoSoKtstq?.thueTaiNgayKhai,
      sau: s6NgoaiSau.hoSoKtstq?.thueTaiNgayKhai,
    },
  );
}

// ── Tầng 7: Sổ văn bản & bảng mã theo văn bản (lib/plhq-registry.js) ───────────────────────────────
// Sổ và bảng mã so ngày theo lịch Việt Nam. Văn bản "áp dụng đến hết 31/12/2026" còn hiệu lực trọn ngày đó: sổ không được báo hết sớm một ngày,
// bảng mã không được bỏ dòng cấm nhập / giấy phép sớm một ngày, và cả hai không được lật trễ 7 giờ theo ngày UTC.
{
  const { lookup, hsListings } = require('../lib/plhq-registry');
  const { VAN_BAN_THUE_GTGT } = require('../lib/legal-basis');
  const ndGiam = VAN_BAN_THUE_GTGT.nghiDinhGiamGtgt.soHieu;
  const soTruoc = await withFakeNow(T_TRUOC, () => lookup(ndGiam)?.tinhTrang);
  const soSau = await withFakeNow(T_SAU, () => lookup(ndGiam)?.tinhTrang);
  check(
    `Tầng 7: sổ văn bản báo ${ndGiam} còn hiệu lực tại 16:59:59Z (23:59:59 ngày 31/12 giờ Việt Nam), hết hiệu lực đúng 17:00:00Z`,
    soTruoc === 'CON_HIEU_LUC' && soSau === 'HET_HIEU_LUC',
    { soTruoc, soSau },
  );

  // Với 08/2023/TT-BCT chỉ ghim trọn ngày 31/12: sổ ghi ngày hết ở cấp văn bản, chưa tách theo phụ lục, nên trạng thái từ 01/01/2027 không ghim ở đây.
  const conApDung = (hs, soHieu, tuyChon) => hsListings(hs, tuyChon).find((l) => l.soHieu === soHieu)?.active;
  for (const [hs, soHieu, ghimSau] of [['36010000', '173/2018/TT-BQP', true], ['10061010', '08/2023/TT-BCT', false], ['84433119', '11/2018/TT-BTTTT', true]]) {
    const theoNgay = ['2026-12-30', '2026-12-31', '2027-01-01'].map((asOf) => conApDung(hs, soHieu, { asOf }));
    const dongHoTruoc = await withFakeNow(T_TRUOC, () => conApDung(hs, soHieu));
    const dongHoSau = await withFakeNow(T_SAU, () => conApDung(hs, soHieu));
    check(
      `Tầng 7 (${hs} — bảng mã của ${soHieu}): dòng bảng còn áp dụng trọn ngày 31/12/2026${ghimSau ? ', hết từ 01/01/2027' : ''} (theo asOf và theo đồng hồ giả 16:59:59Z${ghimSau ? ' vs 17:00:00Z' : ''})`,
      theoNgay[0] === true && theoNgay[1] === true && dongHoTruoc === true && (!ghimSau || (theoNgay[2] === false && dongHoSau === false)),
      { theoNgay, dongHoTruoc, dongHoSau },
    );
  }

  // Thư viện riêng ghi status theo ngày soát: mục ACTIVE qua ngày cuối hiệu lực thì tự thành EXPIRED, không lệch sổ và thôi nằm trong danh sách văn bản quản lý.
  const { getDocByCode, listDocs } = require('../lib/legal-docs');
  const { libraryConflicts } = require('../lib/plhq-registry');
  const { buildTaxLookup } = require('../lib/tax-lookup');
  const chup = () => ({
    lech: libraryConflicts(listDocs()).map((x) => x.code),
    st: ['11/2018/TT-BTTTT', '173/2018/TT-BQP', '08/2023/TT-BCT'].map((c) => getDocByCode(c).status).join(),
    locActive: listDocs({ status: 'ACTIVE' }).some((d) => d.code === '11/2018/TT-BTTTT'),
    quanLy: buildTaxLookup('84713020', { origin: 'CN' }).vanBanQuanLy.includes('11/2018/TT-BTTTT'),
    vatChiTiet: buildTaxLookup('72193300', { origin: 'CN' }).canCuChiTiet.vat.vanBan,
  });
  const [thuVienTruoc, thuVienSau] = [await withFakeNow(T_TRUOC, chup), await withFakeNow(T_SAU, chup)];
  check(
    'Tầng 7 (thư viện riêng): 11/2018/TT-BTTTT, 173/2018/TT-BQP lật ACTIVE → EXPIRED đúng 0 giờ Việt Nam; 0 mục lệch sổ ở cả hai phía; 84713020 thôi nêu 11/2018 là văn bản quản lý',
    thuVienTruoc.lech.length === 0 && thuVienTruoc.st === 'ACTIVE,ACTIVE,AMENDED' && thuVienTruoc.locActive && thuVienTruoc.quanLy &&
      thuVienSau.lech.length === 0 && thuVienSau.st === 'EXPIRED,EXPIRED,AMENDED' && !thuVienSau.locActive && !thuVienSau.quanLy,
    { thuVienTruoc, thuVienSau },
  );
  check(
    'Tầng 7 (72193300, dòng loại trừ giảm GTGT): căn cứ từng dòng thôi viện 174/2025/NĐ-CP khi nghị định hết hạn, chuyển sang Luật 48/2024/QH15',
    /^174\/2025\/NĐ-CP/.test(thuVienTruoc.vatChiTiet) && thuVienSau.vatChiTiet === '48/2024/QH15',
    { truoc: thuVienTruoc.vatChiTiet, sau: thuVienSau.vatChiTiet },
  );

  // Dòng nhiều mức: không có một mức bằng số để so trước và sau mốc nên S4 không gắn cờ chuyển tiếp, không ra câu "VAT mức ?".
  const s4Sao = await withFakeNow(T_TRUOC, () =>
    tinhTrongSoRuiRo({
      maChinh: '10011900',
      xuatXu: 'CN',
      thongTinHang: { tenHang: 'Lúa mì mẫu thử tổng hợp không dữ liệu khách', moTa: 'Ngũ cốc' },
    }),
  );
  check(
    'Tầng 7 (S4 — 10011900, dòng "*/5/8/10"): không gắn cờ CHUYEN_TIEP_HIEU_LUC_THUE, lời khuyên không có câu "VAT mức ?"',
    taxData['10011900']?.vat === '*/5/8/10' &&
      s4Sao.lop1Thue?.vat?.rate === '*/5/8/10' &&
      s4Sao.lop1Thue?.nhayCamChuyenTiep?.coNhayCam === false &&
      !s4Sao.coRuiRo.includes(CO_RUI_RO.CHUYEN_TIEP_HIEU_LUC_THUE) &&
      !JSON.stringify(s4Sao).includes('VAT mức ?'),
    { vat: s4Sao.lop1Thue?.vat, coRuiRo: s4Sao.coRuiRo, loiKhuyen: s4Sao.loiKhuyenNghiepVu },
  );
}

{
  const { getProcedureByCode, listProcedures } = require('../lib/policy-procedures');
  const { policyBasisReview, regimeSummary } = require('../lib/policy-regime');
  const { traThueChoNguoiDoc } = require('../lib/tax-lookup');
  const KD = 'Động vật, sản phẩm động vật trên cạn phải kiểm dịch (01/2024/TT-BNNPTNT M1)';
  const chup = (t) => withFakeNow(t, () => ({ kd: getProcedureByCode('kiem-dich-dong-vat'), cam: getProcedureByCode('cam-nhap-khau'), soat: policyBasisReview(KD).items[0].replacedBy.map((x) => x.code).join(), lo: JSON.stringify([listProcedures(), regimeSummary()]).includes('doiTu'), bang: traThueChoNguoiDoc('02011000', { origin: 'CN' }).legalDocs.map((x) => x.code), nhac: JSON.stringify(mapTaxLookup('02011000').warnings) }));
  const truoc = await chup(T_TRUOC); const sau = await chup(T_SAU);
  const mienSau = (sau.kd.exemptions || []).join('\n');
  check('Tầng 8: giây cuối 31/12/2026 thẻ kiểm dịch động vật và khung vẫn dẫn 01/2026/TT-BNNMT', /TT 01\/2026\/TT-BNNMT/.test(truoc.kd.legalBasis) && !/52\/2026/.test(truoc.kd.legalBasis) && truoc.soat === '01/2026/TT-BNNMT' && truoc.kd.exemptions.length === 1 && /chế biến sâu/.test(truoc.kd.exemptions[0]), truoc);
  check('Tầng 8: 0 giờ 01/01/2027 chuyển sang 52/2026/TT-BNNMT, kể cả bảng văn bản của mã thịt bò 02011000; không còn dẫn 01/2026, 03/2026/TT-BNNMT', /TT 52\/2026\/TT-BNNMT/.test(sau.kd.legalBasis) && !/0[13]\/2026\/TT-BNNMT/.test(sau.kd.legalBasis) && sau.soat === '52/2026/TT-BNNMT' && sau.bang.includes('52/2026/TT-BNNMT') && !sau.bang.some((x) => /^0[13]\/2026\/TT-BNNMT$/.test(x)), [sau.kd.legalBasis, sau.soat, sau.bang]);
  check('Tầng 8: ghi chú thủy sản kể đủ động vật sống và sản phẩm theo Phụ lục II, có nói phần miễn ở Phụ lục IV', /: động vật thủy sản; sản phẩm tươi sống, ướp lạnh, đông lạnh/.test(sau.kd.basisNoteVi) && /trừ hàng ở Phụ lục IV/.test(sau.kd.basisNoteVi) && !/Phụ lục IV/.test(truoc.kd.basisNoteVi), sau.kd.basisNoteVi);
  check('Tầng 8: mục exemptions thẻ KDĐV từ 01/01/2027 bỏ câu "chế biến sâu… giảm kiểm tra", thay bằng Phụ lục II và đủ 5 trường hợp miễn ở Phụ lục IV 52/2026/TT-BNNMT',
    !/chế biến sâu|giảm kiểm tra/i.test(mienSau)
    && Array.isArray(sau.kd.exemptions) && sau.kd.exemptions.length === 6
    && /Phụ lục II TT 52\/2026\/TT-BNNMT.*tươi sống, ướp lạnh, đông lạnh.*bột cá, dầu cá, mỡ cá, bột tôm, bột sò/.test(sau.kd.exemptions[0])
    && [/ngoại giao/, /gia công xuất khẩu, sản xuất xuất khẩu/, /mẫu thử nghiệm/, /hội chợ, triển lãm/, /triệu hồi hoặc trả về/]
      .every((re, i) => re.test(sau.kd.exemptions[i + 1]) && /Phụ lục IV/.test(sau.kd.exemptions[i + 1])),
    sau.kd.exemptions);
  const { traThueChoNguoiDoc: traThuySan } = require('../lib/tax-lookup');
  const kddv0302 = await withFakeNow(T_SAU, () => traThuySan('03021100', { origin: 'CN' }).policyProcedures.find((p) => p.code === 'kiem-dich-dong-vat'));
  check('Tầng 8 (CA NGƯỢC qua cửa khách 03021100): policyProcedures[kiem-dich-dong-vat].exemptions khớp 6 mục Phụ lục II + IV từ 01/01/2027',
    kddv0302?.exemptions?.length === 6 && !/chế biến sâu|giảm kiểm tra/i.test(kddv0302.exemptions.join('\n')),
    kddv0302?.exemptions);
  check('Tầng 8: phần Biểu trong lời nhắc AI của /api/describe không đổi qua mốc', truoc.nhac === sau.nhac);
  check('Tầng 8: thẻ cấm nhập khẩu thôi lấy 173/2018/TT-BQP làm ví dụ căn cứ hiện hành từ 01/01/2027 (292/2026/NĐ-CP Điều 64 khoản 4)', /173\/2018/.test(truoc.cam.legalBasis) && !/173\/2018/.test(sau.cam.legalBasis) && /hết 31\/12\/2026/.test(sau.cam.basisNoteVi), [truoc.cam.legalBasis, sau.cam.legalBasis]);
  check('Tầng 8: đầu ra không lộ trường nội bộ doiTu', !truoc.lo && !sau.lo);
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
