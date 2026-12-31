#!/usr/bin/env node
import './test-isolate-data.mjs';
import './ghim-xang-dau-2026.mjs';
/**
 * scripts/test-3148-thue-bvmt.mjs — Kiểm định toàn diện diễn giải Thuế BVMT (#3148 mục 4).
 * 0 gọi LLM, 0 mạng, 0 byte 0x25.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayBoHoiQuy, docBoCa } from './do-hoi-quy-phan-hoi.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { taxData } = require('../lib/data.js');
const { bvmtDetailOf } = require('../lib/thue-bvmt.js');
const { VAN_BAN_THUE_BVMT, trichDanCanCuBvmt } = require('../lib/legal-basis.js');
const { lookup: plhqLookup } = require('../lib/plhq-registry.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { mapTaxRecord, mapTaxPayloadGon } = require('../lib/tax-mapper.js');
const { buildDeclarationOptions } = require('../lib/declaration-options.js');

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

const T_2026 = '2026-12-31T16:59:59.000Z'; // 23:59:59+07:00 ngày 31/12/2026
const T_2027 = '2026-12-31T17:00:01.000Z'; // 00:00:01+07:00 ngày 01/01/2027

// 1. Mọi văn bản dẫn trong VAN_BAN_THUE_BVMT đều có trong plhq-registry.json
{
  const thieuRegistry = Object.values(VAN_BAN_THUE_BVMT)
    .map((v) => v.soHieu)
    .filter((so) => !plhqLookup(so));
  check(
    'VAN_BAN_THUE_BVMT: đủ 10 văn bản và 100 phần trăm đều có trong data/plhq-registry.json',
    Object.keys(VAN_BAN_THUE_BVMT).length === 10 && thieuRegistry.length === 0 && /579\/2018\/UBTVQH14/.test(trichDanCanCuBvmt()),
    thieuRegistry,
  );
}

// 2. Quét trọn 11.871 dòng data/tax.json: 134/134 dòng có bvmt được phân nhóm sạch; 11.737 dòng ngoài diện = null
{
  const rows = Object.values(taxData);
  const coBvmt = rows.filter((r) => String(r.bvmt || '').trim() !== '');
  const chuaPhanNhom = [];
  const docThieu = [];
  const lechNgoaiDien = [];

  for (const r of rows) {
    const d = bvmtDetailOf(r, { now: T_2026 });
    if (String(r.bvmt || '').trim()) {
      if (!d || d.category === 'CHUA_PHAN_NHOM' || !Array.isArray(d.legalBasis) || d.legalBasis.length === 0 || !d.legalBasisTextVi) {
        chuaPhanNhom.push({ hs: r.hs, d });
      }
      for (const doc of d?.legalBasis || []) {
        if (!plhqLookup(doc)) docThieu.push(`${r.hs}:${doc}`);
      }
    } else if (d !== null) {
      lechNgoaiDien.push(r.hs);
    }
  }
  check(
    `Quét toàn bộ ${rows.length} dòng tax.json: ${coBvmt.length}/${coBvmt.length} dòng có bvmt đều phân nhóm sạch và dẫn văn bản thật; ${rows.length - coBvmt.length} dòng không bvmt trả null`,
    coBvmt.length >= 134 && chuaPhanNhom.length === 0 && docThieu.length === 0 && lechNgoaiDien.length === 0,
    { chuaPhanNhom: chuaPhanNhom.slice(0, 3), docThieu: docThieu.slice(0, 5), lechNgoaiDien: lechNgoaiDien.slice(0, 3) },
  );
}

// 3. Ca gốc #3148 mục 4: 39232199, 39232990, phân nhóm 392321, gon=1 và declarationOptions
{
  const t39232199 = buildTaxLookup('39232199', { origin: 'CN', now: T_2026 });
  const t39232199Gon = mapTaxPayloadGon(t39232199);
  const t39232990 = buildTaxLookup('39232990', { origin: 'CN', now: T_2026 });
  const tSub392321 = buildTaxLookup('392321', { origin: 'CN', now: T_2026 });
  const tSub392321Gon = buildTaxLookup('392321', { origin: 'CN', gon: true, now: T_2026 });
  const opts21 = buildDeclarationOptions({ top: { hs: '39232199', confidence: 90, reason: 'kiểm định #3148' }, now: T_2026 });
  const opts29 = buildDeclarationOptions({ top: { hs: '39232990', confidence: 90, reason: 'kiểm định #3148' }, now: T_2026 });

  check(
    '39232199 (/api/tax + ?gon=1 + canCu.bvmt + declarationOptions): đủ mức 50.000 đ/kg, công thức túi đa lớp và ngoại lệ bao bì đóng gói sẵn',
    t39232199.taxBvmt === 'MT'
      && t39232199.bvmtDetail?.rateValue === 50000
      && t39232199.bvmtDetail?.unit === 'kg'
      && t39232199.bvmtDetail?.rateDisplay === '50.000 đ/kg'
      && /HDPE.*LDPE.*LLDPE/.test(t39232199.bvmtDetail?.multiLayerFormulaVi || '')
      && (t39232199.bvmtDetail?.exemptions || []).some((e) => /Bao bì đóng gói sẵn/.test(e))
      && (t39232199.bvmtDetail?.exemptions || []).some((e) => /03\/TBVMT/.test(e))
      && t39232199.canCu?.bvmt?.muc === '50.000 đ/kg'
      && /579\/2018\/UBTVQH14/.test(t39232199.canCu?.bvmt?.vanBan || '')
      && t39232199Gon.taxBvmt === 'MT'
      && t39232199Gon.bvmtDetail?.rateValue === 50000
      && t39232199Gon.legalDocs?.some((d) => /579\/2018\/UBTVQH14/.test(d.code))
      && opts21[0]?.thue?.bvmt?.rateValue === 50000
      && /HDPE/.test(opts21[0]?.thue?.bvmt?.multiLayerFormulaVi || ''),
    { bvmt: t39232199.bvmtDetail, canCuBvmt: t39232199.canCu?.bvmt, optThueBvmt: opts21[0]?.thue?.bvmt },
  );

  check(
    '39232990 (túi không phải polyme etylen): nêu rõ chỉ chịu BVMT nếu túi đa lớp có màng HDPE/LDPE/LLDPE',
    t39232990.taxBvmt === 'MT'
      && t39232990.bvmtDetail?.rateValue === 50000
      && /3923\.29/.test(t39232990.bvmtDetail?.noteVi || '')
      && opts29[0]?.thue?.bvmt?.rateValue === 50000,
    t39232990.bvmtDetail,
  );

  const subBytes = Buffer.byteLength(JSON.stringify(tSub392321), 'utf8');
  check(
    `Phân nhóm 392321 (/api/tax 6 số + gon=1): toàn bộ ${tSub392321.relatedHsCodes?.length} dòng 8 số đều có bvmtDetail và gói < 65 KB (${subBytes} B)`,
    tSub392321.isSubheading === true
      && tSub392321.relatedHsCodes?.length === 4
      && tSub392321.relatedHsCodes.every((x) => x.taxBvmt === 'MT' && x.bvmtDetail?.rateValue === 50000 && Boolean(x.canCu?.bvmt))
      && tSub392321Gon.relatedHsCodes?.every((x) => x.bvmtDetail?.rateValue === 50000)
      && subBytes < 65536,
    { count: tSub392321.relatedHsCodes?.length, subBytes },
  );
}

// 4. Ranh giới thời gian xăng dầu / dầu mỡ nhờn 31/12/2026 -> 01/01/2027 (VN time)
{
  const cases = [
    { hs: '27101211', r26: 0, s26: 'TAM_GIAM_0', r27: 4000, doc26: '19/2026/QH16', unit: 'lít' },
    { hs: '27101222', r26: 0, s26: 'TAM_GIAM_0', r27: 4000, doc26: '19/2026/QH16', unit: 'lít', ethNote: true },
    { hs: '27101981', r26: 0, s26: 'TAM_GIAM_0', r27: 3000, doc26: '43/2026/NQ-CP', unit: 'lít' },
    { hs: '27101971', r26: 0, s26: 'TAM_GIAM_0', r27: 2000, doc26: '19/2026/QH16', unit: 'lít' },
    { hs: '27101983', r26: 0, s26: 'TAM_GIAM_0', r27: 1000, doc26: '19/2026/QH16', unit: 'lít' },
    { hs: '27101979', r26: 0, s26: 'TAM_GIAM_0', r27: 2000, doc26: '43/2026/NQ-CP', unit: 'lít' },
    { hs: '27101941', r26: 1000, s26: 'TAM_GIAM', r27: 2000, doc26: '109/2025/UBTVQH15', unit: 'lít' },
    { hs: '27101944', r26: 1000, s26: 'TAM_GIAM', r27: 2000, doc26: '109/2025/UBTVQH15', unit: 'kg' },
  ];
  const badFuel = [];
  for (const c of cases) {
    const d26 = buildTaxLookup(c.hs, { now: T_2026 }).bvmtDetail;
    const d27 = buildTaxLookup(c.hs, { now: T_2027 }).bvmtDetail;
    const ok26 = d26?.status === c.s26 && d26?.rateValue === c.r26 && d26?.unit === c.unit && (d26?.legalBasis || []).includes(c.doc26);
    const ok27 = d27?.status === 'AP_DUNG_MUC_NEN' && d27?.rateValue === c.r27 && d27?.expiredTemporaryTo === '2026-12-31' && (d27?.legalBasis || []).includes('579/2018/UBTVQH14');
    const okEth = !c.ethNote || /etanol/.test(d26?.noteVi || '');
    if (!ok26 || !ok27 || !okEth) badFuel.push({ hs: c.hs, d26, d27 });
  }
  check(
    'Nhóm xăng dầu mỡ nhờn (8 đại diện qua giao thừa 31/12/2026 -> 01/01/2027): năm 2026 hưởng 0đ / 1.000đ, sang 01/01/2027 về mức nền 579/2018/UBTVQH14',
    badFuel.length === 0,
    badFuel.slice(0, 2),
  );
}

// 5. Than đá, than cốc MT?, HCFC vs HFC, thuốc hạn chế sử dụng và mã không BVMT
{
  const coalAnth = buildTaxLookup('27011100').bvmtDetail;
  const coalBrown = buildTaxLookup('27021000').bvmtDetail;
  const cokeQ = buildTaxLookup('27040010').bvmtDetail;
  const hcfc = buildTaxLookup('29037100').bvmtDetail;
  const mixHfc = buildTaxLookup('38275100').bvmtDetail;
  const woodPres = buildTaxLookup('38085210').bvmtDetail;
  const nonBvmt = buildTaxLookup('85044090');
  const recNonBvmt = mapTaxRecord(taxData['85044090']);
  const optNonBvmt = buildDeclarationOptions({ top: { hs: '85044090', confidence: 90, reason: 'ca ngược' } });

  check(
    'Than đá (30k/15k), than cốc MT? (CHUA_XAC_DINH), HCFC/HFC (chỉ thu phần HCFC), thuốc 3808 (chỉ danh mục hạn chế sử dụng)',
    coalAnth?.rateValue === 30000 && coalAnth?.unit === 'tấn'
      && coalBrown?.rateValue === 15000 && coalBrown?.unit === 'tấn'
      && cokeQ?.code === 'MT?' && cokeQ?.status === 'CHUA_XAC_DINH' && cokeQ?.rateValue === null
      && hcfc?.rateValue === 5000 && hcfc?.unit === 'kg'
      && mixHfc?.status === 'CO_DIEU_KIEN' && /HFC/.test(mixHfc?.noteVi || '') && /HCFC/.test(mixHfc?.noteVi || '')
      && woodPres?.status === 'CO_DIEU_KIEN' && /hạn chế sử dụng/.test(woodPres?.noteVi || '') && /500/.test(woodPres?.rateDisplay || ''),
    { coalAnth, cokeQ, mixHfc, woodPres },
  );

  check(
    'Ca ngược an toàn: mã ngoài diện (85044090) không có bvmtDetail và giữ nguyên 4 khóa thue trong declarationOptions',
    !('bvmtDetail' in nonBvmt)
      && !('bvmtDetail' in recNonBvmt)
      && !('bvmt' in (optNonBvmt[0]?.thue || {}))
      && Object.keys(optNonBvmt[0]?.thue || {}).join(',') === 'mfn,acftaCn,acftaNoteVi,vat',
    { lkKeys: Object.keys(nonBvmt), optThue: optNonBvmt[0]?.thue },
  );
}

// 6. Tích hợp bộ hồi quy #3085 (fb-3148-04, 05, 06 đều DAT) + 0 byte 0x25
{
  const ca3148 = docBoCa().filter((c) => ['fb-3148-04', 'fb-3148-05', 'fb-3148-06'].includes(c.id));
  const kq = await chayBoHoiQuy({ caList: ca3148 });
  check(
    'Bộ hồi quy #3085: cả 3 ca fb-3148-04, fb-3148-05, fb-3148-06 đều DAT (0 lỗi)',
    kq.tong === 3 && kq.dat === 3 && kq.chuaDat === 0 && kq.loiThucThi === 0,
    kq.chiTiet,
  );

  const filesCheck25 = ['data/thue-bvmt.json', 'lib/thue-bvmt.js', 'scripts/test-3148-thue-bvmt.mjs'];
  const bad25 = filesCheck25.filter((rel) => fs.readFileSync(path.join(ROOT, rel)).includes(0x25));
  check('0 byte ASCII 0x25 trong toàn bộ tệp BVMT mới', bad25.length === 0, bad25);
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
