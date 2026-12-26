#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #3084 — Cơ chế chung cho chính sách mô tả hẹp, căn cứ đã hết hiệu lực / OUTDATED_BASIS
 * và dòng CONTROL từ cột cs khi tra cứu qua Cổng (/api/tax, buildTaxLookup):
 *   1. Mặc định BẬT trên máy thật (không cần đặt biến môi trường) ở 4 cờ chính sách.
 *   2. Hai ca từ phản hồi thật: 39209931 (tấm nhựa POM) và 85365099 (cầu dao đảo chiều)
 *      cùng cặp ca ngược: 85365099 (thiết bị điều khiển phòng nổ) và 39209931 (giấy in tiền polymer).
 *   3. Cơ chế tổng quát (không đóng cứng khuôn riêng): 85044090, 68109900, 39231090, 84713090, 84231010.
 *   4. Phân biệt đủ 3 trạng thái L6 doiChieuTenHang: CHUA_KIEM / DA_KIEM_KHOP / CHUA_CO_BANG_DIEU_KIEN (tên không khớp vẫn là CHUA_KIEM, #3229).
 *   5. Sửa triệt để lỗi chính tả "cơ sỏ" thành "cơ sở" trong data/tax.json và data/tax-enriched.json.
 *   6. Chuẩn hóa số hiệu chấm (10.2022.TT.BTTT -> 10/2022/TT-BTTTT) và kiểm hiệu năng ReDoS 40.000 từ.
 *
 * Tất định, không mạng, không chạm L1.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

delete process.env.HS_NHAN_THIET_BI_Y_TE;
delete process.env.HS_CAN_CU_DA_THAY;
delete process.env.HS_CHINH_SACH_IN_DUC_TIEN;
delete process.env.HS_CHINH_SACH_MO_TA_HEP;
process.env.HS_API_TOKEN = process.env.HS_API_TOKEN || 'test-3084-token';

const { buildTaxLookup } = require(join(ROOT, 'lib/tax-lookup.js'));
const P = require(join(ROOT, 'lib/plhq-registry.js'));
const taxHandler = require(join(ROOT, 'api/tax.js'));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 420)}`}`);
  }
}

async function callApiTax(query) {
  let code = 200;
  let body = null;
  await taxHandler(
    { method: 'GET', url: '/api/tax', query, headers: { authorization: `Bearer ${process.env.HS_API_TOKEN}` } },
    {
      setHeader() {},
      getHeader() {},
      removeHeader() {},
      status(c) { code = c; return this; },
      json(p) { body = p; return this; },
      end(p) { if (p) body = p; return this; },
    },
  );
  return { code, body };
}

// 1. Hai ca phản hồi thật qua /api/tax & buildTaxLookup (mặc định BẬT không đặt env)
console.log('1. Hai ca phản hồi thật #3084 qua /api/tax (mặc định BẬT)');
{
  const pomApi = await callApiTax({ hs: '39209931', name: 'tấm nhựa POM chống tĩnh điện dày 15 mm' });
  const pom = pomApi.body || {};
  const nhnnPom = (pom.policyLines || []).find((l) => /07\/2023\/TT-NHNN/.test(l.text || ''));
  check(
    '39209931 tấm nhựa POM: /api/tax trả 200, INFO, hasActionablePolicy=false, requiresLicense=false',
    pomApi.code === 200 && pom.policyLevel === 'INFO' && pom.hasActionablePolicy === false && pom.warnings?.requiresLicense === false,
    { code: pomApi.code, level: pom.policyLevel, reqLic: pom.warnings?.requiresLicense },
  );
  check(
    '39209931 tấm nhựa POM: dòng 07/2023/TT-NHNN đạt L6 CHUA_KIEM (tên không khớp chưa phải là đã kiểm) và không còn lỗi chính tả cơ sỏ',
    nhnnPom?.rule === 'CS_CO_SO_IN_DUC_TIEN'
      && nhnnPom?.doiChieuTenHang === 'CHUA_KIEM'
      && !/cơ\s+sỏ/iu.test(JSON.stringify(pom)),
    nhnnPom,
  );

  const cauDaoApi = await callApiTax({ hs: '85365099', name: 'cầu dao đảo chiều hạ áp 3 pha 63A' });
  const cauDao = cauDaoApi.body || {};
  const cdBlocking = (cauDao.policyLines || []).filter((l) => l.level === 'BLOCKING');
  const cd1182 = (cauDao.policyLines || []).find((l) => l.soHieu === '1182/QĐ-BCT');
  const cd33 = (cauDao.policyLines || []).find((l) => l.soHieu === '33/2026/TT-BCT');
  const cdCsCu = (cauDao.policyLines || []).find((l) => l.rule === 'CS_CAN_CU_DA_THAY');
  check(
    '85365099 cầu dao đảo chiều: /api/tax trả 200, NOTICE, chuyên viên phải xem, 0 dòng BLOCKING',
    cauDaoApi.code === 200 && cauDao.policyLevel === 'NOTICE' && cauDao.reviewByName === true && cdBlocking.length === 0,
    { code: cauDaoApi.code, level: cauDao.policyLevel, blockingLen: cdBlocking.length },
  );
  check(
    '85365099 cầu dao đảo chiều: 1182/QĐ-BCT & 33/2026/TT-BCT nêu điều kiện phòng nổ, L6 CHUA_KIEM, cs OUTDATED_BASIS -> CS_CAN_CU_DA_THAY',
    cd1182?.level === 'NOTICE' && /Thiết bị điều khiển phòng nổ/u.test(cd1182?.dieuKienMoTa || '') && cd1182?.doiChieuTenHang === 'CHUA_KIEM'
      && cd33?.level === 'NOTICE' && /Khởi động mềm phòng nổ/u.test(cd33?.dieuKienMoTa || '') && cd33?.doiChieuTenHang === 'CHUA_KIEM'
      && cdCsCu?.level === 'NOTICE' && /33\/2026\/TT-BCT/.test(cdCsCu?.text || ''),
    { cd1182, cd33, cdCsCu },
  );
}

// 2. Cặp ca ngược bắt buộc: đúng mặt hàng quy định PHẢI giữ BLOCKING + L6 DA_KIEM_KHOP
console.log('2. Cặp ca ngược bắt buộc #3084');
{
  const pnApi = await callApiTax({ hs: '85365099', name: 'thiết bị điều khiển phòng nổ' });
  const pn = pnApi.body || {};
  const lPn = (pn.policyLines || []).filter((l) => l.level === 'BLOCKING');
  check(
    'ca ngược 85365099 "thiết bị điều khiển phòng nổ": giữ BLOCKING & L6 DA_KIEM_KHOP',
    pn.policyLevel === 'BLOCKING' && pn.hasActionablePolicy === true && lPn.some((l) => l.doiChieuTenHang === 'DA_KIEM_KHOP'),
    { level: pn.policyLevel, lines: pn.policyLines },
  );

  const giayApi = await callApiTax({ hs: '39209931', name: 'giấy in tiền polymer' });
  const giay = giayApi.body || {};
  const nhnnGiay = (giay.policyLines || []).find((l) => l.rule === 'CONTROL' && /07\/2023\/TT-NHNN/.test(l.text || ''));
  check(
    'ca ngược 39209931 "giấy in tiền polymer": giữ BLOCKING, requiresLicense=true, L6 DA_KIEM_KHOP',
    giay.policyLevel === 'BLOCKING'
      && giay.hasActionablePolicy === true
      && giay.warnings?.requiresLicense === true
      && nhnnGiay?.doiChieuTenHang === 'DA_KIEM_KHOP',
    { level: giay.policyLevel, reqLic: giay.warnings?.requiresLicense, nhnnGiay },
  );
}

// 3. Cơ chế tổng quát & 4 trạng thái L6 doiChieuTenHang
console.log('3. Cơ chế tổng quát, trạng thái L6 và CONTROL không bảng');
{
  const r85365099Rong = buildTaxLookup('85365099', { origin: 'CN' });
  const l33Rong = (r85365099Rong.policyLines || []).find((l) => l.soHieu === '33/2026/TT-BCT');
  check('L6 CHUA_KIEM: 85365099 khi không truyền tên hàng -> doiChieuTenHang=CHUA_KIEM',
    r85365099Rong.policyLevel === 'NOTICE' && l33Rong?.doiChieuTenHang === 'CHUA_KIEM', l33Rong);

  const r8504 = buildTaxLookup('85044090', { origin: 'CN', name: 'Bộ nguồn công nghiệp 24VDC cho tủ điều khiển' });
  const r8504Khop = buildTaxLookup('85044090', { origin: 'CN', name: 'Thiết bị sạc không dây 15W' });
  check('tổng quát 85044090 (sạc không dây 36/2026): nguồn công nghiệp hạ NOTICE, sạc không dây giữ BLOCKING',
    r8504.policyLevel === 'NOTICE' && r8504Khop.policyLevel === 'BLOCKING',
    { off: r8504.policyLevel, on: r8504Khop.policyLevel });

  const r6810 = buildTaxLookup('68109900', { origin: 'CN', name: 'Chậu cảnh xi măng trang trí sân vườn' });
  const r6810Khop = buildTaxLookup('68109900', { origin: 'CN', name: 'Gạch bê tông khí chưng áp xây tường' });
  check('tổng quát 68109900 (41/2026/TT-BXD bê tông khí chưng áp): chậu xi măng hạ NOTICE, bê tông khí giữ BLOCKING',
    r6810.policyLevel === 'NOTICE' && r6810Khop.policyLevel === 'BLOCKING',
    { off: r6810.policyLevel, on: r6810Khop.policyLevel });

  const r3923 = buildTaxLookup('39231090', { origin: 'CN', name: 'Hộp nhựa đựng linh kiện điện tử ESD' });
  const r3923Khop = buildTaxLookup('39231090', { origin: 'CN', name: 'Hộp nhựa PP chứa đựng tiếp xúc trực tiếp thực phẩm' });
  check('tổng quát 39231090 (15/2024/TT-BYT tiếp xúc thực phẩm): hộp linh kiện hạ NOTICE, hộp thực phẩm giữ BLOCKING',
    r3923.policyLevel === 'NOTICE' && r3923Khop.policyLevel === 'BLOCKING',
    { off: r3923.policyLevel, on: r3923Khop.policyLevel });

  const r8471 = buildTaxLookup('84718090', { origin: 'CN', name: 'Thiết bị đọc thẻ văn phòng' });
  const r8471Khop = buildTaxLookup('84718090', { origin: 'CN', name: 'Thiết bị mật mã bảo mật dữ liệu bằng khóa phần cứng' });
  check('tổng quát 84718090 (126/2026/TT-BQP & 211/2025/NĐ-CP mật mã): đọc thẻ thường hạ NOTICE, thiết bị mật mã giữ BLOCKING',
    r8471.policyLevel === 'NOTICE' && r8471Khop.policyLevel === 'BLOCKING',
    { off: r8471.policyLevel, on: r8471Khop.policyLevel });

  const r8423 = buildTaxLookup('84231010', { origin: 'CN', name: 'Cân sức khỏe gia đình điện tử' });
  const cs8423 = (r8423.policyLines || []).find((l) => l.rule === 'CS_CHUA_DOI_CHIEU_DIEU_KIEN');
  check('L6 CHUA_CO_BANG_DIEU_KIEN: 84231010 (2284/QĐ-BKHCN chưa có bảng) -> NOTICE & CS_CHUA_DOI_CHIEU_DIEU_KIEN',
    r8423.policyLevel === 'NOTICE' && cs8423?.doiChieuTenHang === 'CHUA_CO_BANG_DIEU_KIEN',
    { level: r8423.policyLevel, cs8423 });

  check('chuẩn hóa số hiệu chấm trong plhq-registry: 10.2022.TT.BTTT -> 10/2022/TT-BTTTT',
    P.lookup('10.2022.TT.BTTT')?.soHieu === '10/2022/TT-BTTTT',
    P.lookup('10.2022.TT.BTTT')?.soHieu);
}

// 4. Dữ liệu gốc sạch chính tả "cơ sỏ" và hiệu năng ReDoS
console.log('4. Dữ liệu gốc sạch chính tả cơ sỏ & kiểm ReDoS 40.000 từ');
{
  const taxRaw = fs.readFileSync(join(ROOT, 'data/tax.json'), 'utf8');
  const enrichedRaw = fs.readFileSync(join(ROOT, 'data/tax-enriched.json'), 'utf8');
  const verIdx = JSON.parse(fs.readFileSync(join(ROOT, 'data/versions/index.json'), 'utf8'));
  const loiTax = (taxRaw.match(/cơ\s+sỏ/giu) || []).length;
  const loiEnriched = (enrichedRaw.match(/cơ\s+sỏ/giu) || []).length;
  const v6 = JSON.parse(fs.readFileSync(join(ROOT, 'data/versions', verIdx.versions.find((v) => v.id === 'v6-2026-12-14-sua-co-so')?.file || ''), 'utf8'));
  const taxObj = JSON.parse(taxRaw);
  const diffV6V7 = Object.keys(taxObj).filter((k) => JSON.stringify(taxObj[k]) !== JSON.stringify(v6[k]));
  check('data/tax.json & data/tax-enriched.json không còn lỗi chính tả "cơ sỏ" và chỉ đổi đúng 37 mã 12/2018/TT-BCT từ v6 -> v7',
    loiTax === 0 && loiEnriched === 0 && !/12\/2018\/TT-BTC\b/i.test(taxRaw) && !/12\/2018\/TT-BTC\b/i.test(enrichedRaw)
      && verIdx.current === 'v7-2026-12-26-sua-12-2018-tt-bct'
      && verIdx.versions.some((v) => v.id === 'v6-2026-12-14-sua-co-so')
      && verIdx.versions.some((v) => v.id === 'v5-2026-12-05-pvtm')
      && diffV6V7.length === 37 && diffV6V7.every((k) => taxObj[k].cs === v6[k].cs.replace(/12\/2018\/TT-BTC\b/g, '12/2018/TT-BCT')),
    { loiTax, loiEnriched, current: verIdx.current, diffCount: diffV6V7.length });

  const stress = Array.from({ length: 20000 }, () => 'phòng cấp').join(' ');
  const t0 = performance.now();
  const rStress = buildTaxLookup('85365099', { origin: 'CN', name: stress });
  const elapsedMs = performance.now() - t0;
  check(`ReDoS 40.000 từ trên 85365099: ${elapsedMs.toFixed(1)} ms (< 500 ms)`,
    elapsedMs < 500 && rStress.policyLevel === 'NOTICE',
    { elapsedMs: Number(elapsedMs.toFixed(1)), level: rStress.policyLevel });
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
