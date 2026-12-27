#!/usr/bin/env node
/**
 * scripts/test-3229-giay-phep-xk.mjs — Hồi quy #3229: giấy phép chỉ dành cho xuất khẩu (`["XK"]`,
 * `["XK", "HS lâm sản hợp pháp"]`) ở cửa cho người đọc không được bật cờ `requiresLicense: true`
 * (trên ERP hiện oan "PHẢI XIN GIẤY PHÉP NHẬP KHẨU"), trừ khi có căn cứ giấy phép nhập / CITES mức BLOCKING.
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { kiem, xong } = boKiem('test-3229-giay-phep-xk');

const { taxData } = require('../lib/data.js');
const { hsListings } = require('../lib/plhq-registry.js');
const { buildTaxLookup, traThueChoNguoiDoc } = require('../lib/tax-lookup.js');

const KHONG_PHAI_GP_NHAP = [
  '10051000',
  '12079990',
  '12122190', '12122920', '12122930',
  '25309090',
  '44072190', '44072210', '44072290', '44072310', '44072320', '44072390',
  '44072512', '44072513', '44072519', '44072521',
  '01022100', '01031000', '01051190', '01059410', '01059449', '01059499',
  '03063312',
];
const GO_XK_HS_LAM_SAN = ['44072949', '44072982', '44072983', '44072989', '44072991'];

// 1. 23 mã ngoài nhóm gạo chỉ có ["XK"] (và 5 mã 440729* chỉ có ["XK", "HS lâm sản hợp pháp"]) -> requiresLicense=false
for (const hs of KHONG_PHAI_GP_NHAP) {
  const full = traThueChoNguoiDoc(hs, { origin: 'CN' });
  const gon = traThueChoNguoiDoc(hs, { origin: 'CN', gon: true });
  kiem(
    `${hs}: cửa người đọc bỏ cờ giấy phép NK oan từ ["XK"], xóa licenseTypes, giữ flagsWithoutBasis`,
    full.warnings?.requiresLicense === false
      && (!full.warnings?.licenseTypes || full.warnings.licenseTypes.length === 0)
      && (full.warnings?.flagsWithoutBasis || []).includes('requiresLicense')
      && gon.policyFlags?.requiresLicense === false,
    JSON.stringify({ w: full.warnings, pf: gon.policyFlags }),
  );
}

for (const hs of GO_XK_HS_LAM_SAN) {
  const full = traThueChoNguoiDoc(hs, { origin: 'CN' });
  const gon = traThueChoNguoiDoc(hs, { origin: 'CN', gon: true });
  kiem(
    `${hs}: ["XK", "HS lâm sản hợp pháp"] (gỗ XK) không bật cờ giấy phép NK, vẫn giữ kiểm dịch thực vật`,
    full.warnings?.requiresLicense === false
      && (!full.warnings?.licenseTypes || full.warnings.licenseTypes.length === 0)
      && full.warnings?.requiresQuarantine === true
      && gon.policyFlags?.requiresLicense === false
      && gon.policyFlags?.requiresQuarantine === true,
    JSON.stringify({ w: full.warnings, pf: gon.policyFlags }),
  );
}

// 2. Giữ nguyên cờ kiểm dịch / ATTP / hợp quy / CITES lưu ý khi bỏ requiresLicense
{
  const m1005 = traThueChoNguoiDoc('10051000', { origin: 'CN' });
  const m0306 = traThueChoNguoiDoc('03063312', { origin: 'CN' });
  const m2530 = traThueChoNguoiDoc('25309090', { origin: 'CN' });
  const m4407 = traThueChoNguoiDoc('44072190', { origin: 'CN' });
  kiem(
    '10051000, 03063312, 25309090, 44072190: bỏ requiresLicense nhưng giữ nguyên kiểm dịch/kiểm tra/hợp quy và dòng lưu ý CITES',
    m1005.warnings?.requiresQuarantine === true && m1005.warnings?.requiresInspection === true
      && m0306.warnings?.requiresQuarantine === true && m0306.warnings?.requiresInspection === true
      && m2530.warnings?.requiresInspection === true
      && m4407.warnings?.requiresQuarantine === true
      && (m4407.policyLines || []).some((l) => l.level === 'NOTICE' && /cites/i.test(l.text || '')),
    JSON.stringify({
      q1005: m1005.warnings?.requiresQuarantine,
      i1005: m1005.warnings?.requiresInspection,
      q0306: m0306.warnings?.requiresQuarantine,
      i0306: m0306.warnings?.requiresInspection,
      i2530: m2530.warnings?.requiresInspection,
      q4407: m4407.warnings?.requiresQuarantine,
    }),
  );
}

// 3. Ca kiểm đích danh 10063040 (và toàn bộ 13 mã gạo 1006*): kiểm trực tiếp nếu sổ đã bỏ GIAY_PHEP 08/2023 PL3,
//    đồng thời kiểm qua HS_DATA_DIR mô phỏng gói sổ đã chuyển 08/2023 PL3 -> KHAC (oz-wiki-plhq#1420 / ccf7221).
{
  const gaoCo08Gp = hsListings('10063040').some((l) => l.soHieu === '08/2023/TT-BCT' && l.loaiTacDong === 'GIAY_PHEP' && l.active !== false);
  if (!gaoCo08Gp) {
    const r = traThueChoNguoiDoc('10063040', { origin: 'CN' });
    const g = traThueChoNguoiDoc('10063040', { origin: 'CN', gon: true });
    const codes = (r.policyProcedures || []).map((p) => p.code);
    kiem(
      '10063040 (dữ liệu trực tiếp): không còn requiresLicense, vẫn phải kiểm dịch và kiểm tra ATTP',
      r.warnings?.requiresLicense === false
        && (!r.warnings?.licenseTypes || r.warnings.licenseTypes.length === 0)
        && r.warnings?.requiresQuarantine === true
        && r.warnings?.requiresInspection === true
        && g.policyFlags?.requiresLicense === false
        && codes.includes('kiem-dich-thuc-vat')
        && codes.includes('attp'),
      JSON.stringify({ w: r.warnings, codes, pf: g.policyFlags }),
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-3229-gao-'));
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'plhq-hs-index.json'), 'utf8'));
    const doc08 = idx.documents.find((d) => d.soHieu === '08/2023/TT-BCT');
    if (doc08 && Array.isArray(doc08.rows)) {
      for (const r of doc08.rows) {
        if (/Phụ lục III/i.test(String(r.phuLuc || '')) && r.loaiTacDong === 'GIAY_PHEP') {
          r.loaiTacDong = 'KHAC';
        }
      }
    }
    fs.writeFileSync(path.join(tmpDir, 'plhq-hs-index.json'), JSON.stringify(idx));
    const script = `
      const { traThueChoNguoiDoc, buildTaxLookup } = require('./lib/tax-lookup');
      const { taxData } = require('./lib/data');
      const r = traThueChoNguoiDoc('10063040', { origin: 'CN' });
      const g = traThueChoNguoiDoc('10063040', { origin: 'CN', gon: true });
      const m = buildTaxLookup('10063040', { origin: 'CN' });
      const gaoAll = Object.keys(taxData).filter((k) => k.startsWith('1006'));
      const conGp = gaoAll.filter((k) => traThueChoNguoiDoc(k, { origin: 'CN' }).warnings?.requiresLicense === true);
      console.log(JSON.stringify({
        w: r.warnings,
        procs: (r.policyProcedures || []).map((p) => p.code),
        pf: g.policyFlags,
        machReq: m.warnings?.requiresLicense,
        machLt: m.warnings?.licenseTypes,
        gaoCount: gaoAll.length,
        conGp,
      }));
    `;
    const run = spawnSync(process.execPath, ['-e', script], {
      cwd: rootDir,
      env: { ...process.env, HS_DATA_DIR: tmpDir },
      encoding: 'utf8',
    });
    const out = run.status === 0 ? JSON.parse(run.stdout.trim().split('\n').at(-1)) : null;
    kiem(
      '10063040 + 13 mã gạo khi 08/2023/TT-BCT PL3 ở sổ là KHAC: requiresLicense=false, hết licenseTypes, giữ kiểm dịch + ATTP; buildTaxLookup trong máy giữ nguyên',
      Boolean(out)
        && out.w?.requiresLicense === false
        && (!out.w?.licenseTypes || out.w.licenseTypes.length === 0)
        && (out.w?.flagsWithoutBasis || []).includes('requiresLicense')
        && out.w?.requiresQuarantine === true
        && out.w?.requiresInspection === true
        && out.pf?.requiresLicense === false
        && out.pf?.requiresQuarantine === true
        && out.pf?.requiresInspection === true
        && out.procs.includes('kiem-dich-thuc-vat')
        && out.procs.includes('attp')
        && !out.procs.includes('giay-phep-nhap-khau')
        && out.gaoCount === 13
        && out.conGp.length === 0
        && out.machReq === true
        && JSON.stringify(out.machLt) === '["XK"]',
      run.status !== 0 ? run.stderr : JSON.stringify(out),
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// 4. Ca ngược (bắt buộc giữ requiresLicense === true):
//    - 01061210, 01061220: có CITES mức BLOCKING (17/2023/TT-BNNPTNT)
//    - 44072951..44072979: có CITES trong licenseTypes
//    - 84433131, 24022090, 29252100, 36010000, 12112090: có NK / CITES / giấy phép nhập
for (const hs of ['01061210', '01061220', '44072951', '44072979', '84433131', '24022090', '29252100', '36010000', '12112090']) {
  const full = traThueChoNguoiDoc(hs, { origin: 'CN' });
  const gon = traThueChoNguoiDoc(hs, { origin: 'CN', gon: true });
  kiem(
    `CA NGƯỢC ${hs}: vẫn giữ requiresLicense=true ở cả bản đủ và bản gọn`,
    full.warnings?.requiresLicense === true && gon.policyFlags?.requiresLicense === true,
    JSON.stringify({ w: full.warnings, pf: gon.policyFlags }),
  );
}

// 5. Ca ngược CAS: nếu khách gửi số CAS thuộc Phụ lục III (24/2026) trên mã vốn chỉ có ["XK"], cờ giấy phép vẫn bật
{
  const casBlk = traThueChoNguoiDoc('25309090', { origin: 'CN', cas: '6164-98-3' });
  kiem(
    'CA NGƯỢC CAS 6164-98-3 trên 25309090: Phụ lục III (customsBlocking) vẫn bật requiresLicense=true',
    casBlk.warnings?.requiresLicense === true && casBlk.warnings?.casDerived === true,
    JSON.stringify(casBlk.warnings),
  );
}

// 6. Các bước trong máy (buildTaxLookup mặc định, choNguoiDoc=false) giữ nguyên cho AI/suggest
for (const hs of ['10051000', '12079990', '03063312', '25309090', '44072190', '44072949']) {
  const mach = buildTaxLookup(hs, { origin: 'CN' });
  kiem(
    `Đường máy ${hs} (choNguoiDoc=false): giữ nguyên warnings.requiresLicense=true`,
    mach.warnings?.requiresLicense === true,
    JSON.stringify(mach.warnings),
  );
}

// 7. Quét toàn biểu 11.871 mã: không còn mã requiresLicense=true mà chỉ có XK/HS lâm sản hợp pháp (trừ khi có CITES/GP mức BLOCKING)
{
  let bad = [];
  let orphanLt = [];
  for (const hs of Object.keys(taxData)) {
    const r = traThueChoNguoiDoc(hs, { origin: 'CN' });
    const w = r.warnings;
    if (!w) continue;
    if (w.requiresLicense === false && Array.isArray(w.licenseTypes) && w.licenseTypes.length > 0) {
      orphanLt.push(hs);
    }
    if (
      w.requiresLicense === true
      && Array.isArray(w.licenseTypes)
      && w.licenseTypes.length > 0
      && w.licenseTypes.every((t) => /^(?:xk|giấy\s+phép\s+xk|hs\s+lâm\s+sản\s+hợp\s+pháp)$/iu.test(String(t).trim()))
    ) {
      const hasImportBasis = (r.policyLines || []).some(
        (l) => l.level === 'BLOCKING' && (l.rule === 'LISTING_GIAY_PHEP' || l.rule === 'LISTING_DANG_KY_LUU_HANH' || l.rule === 'NGHIA_VU_THEO_VAN_BAN' || (l.rule === 'LISTING_KHAC' && /\bcites\b/iu.test(l.text || ''))),
      );
      if (!hasImportBasis) bad.push({ hs, lt: w.licenseTypes });
    }
  }
  kiem(
    `Toàn biểu ${Object.keys(taxData).length} mã: 0 mã bật requiresLicense oan từ ["XK"] / ["XK", "HS lâm sản hợp pháp"], 0 licenseTypes mồ côi`,
    bad.length === 0 && orphanLt.length === 0,
    JSON.stringify({ badCount: bad.length, bad: bad.slice(0, 5), orphanLt }),
  );
}

xong();
