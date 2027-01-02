#!/usr/bin/env node
import './test-isolate-data.mjs';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(rootDir, 'package.json'));
const { validateDeclaration, normalizeDeclaration } = require('./lib/declaration-validator');
const { composeCustomsDescription, composeWithMeta, ECUS_MAX_LENGTH } = require('./lib/describe-compose');

const cases = JSON.parse(readFileSync(join(rootDir, 'tests', 'describe-cases.json'), 'utf8'));
const chapterFieldCases = JSON.parse(
  readFileSync(join(rootDir, 'tests', 'describe-chapter-fields.json'), 'utf8')
);
const LEVEL_RANK = { REJECT: 0, WEAK: 1, ACCEPTABLE: 2, GOOD: 3, EXCELLENT: 4 };

let passed = 0;
let failed = 0;

for (const tc of cases) {
  const declaration = normalizeDeclaration({ declaration: tc.declaration }, tc.context || {});
  const compliance = validateDeclaration(declaration, tc.hsCode, tc.context || {});
  const composed = composeCustomsDescription(declaration);

  let ok = true;
  const reasons = [];

  if (tc.expectPass === true && !compliance.passesCustomsAudit) {
    ok = false;
    reasons.push('expected pass');
  }
  if (tc.expectPass === false && compliance.passesCustomsAudit) {
    ok = false;
    reasons.push('expected fail');
  }
  if (tc.minLevel && (LEVEL_RANK[compliance.level] ?? 0) < LEVEL_RANK[tc.minLevel]) {
    ok = false;
    reasons.push(`level ${compliance.level} < ${tc.minLevel}`);
  }
  if (tc.maxLevel && (LEVEL_RANK[compliance.level] ?? 0) > LEVEL_RANK[tc.maxLevel]) {
    ok = false;
    reasons.push(`level ${compliance.level} > ${tc.maxLevel}`);
  }
  for (const field of tc.expectMissing || []) {
    if (!compliance.missingRequired.includes(field)) {
      ok = false;
      reasons.push(`missing ${field} not flagged`);
    }
  }
  for (const code of tc.expectCodes || []) {
    if (!compliance.warnings.some((w) => w.code === code)) {
      ok = false;
      reasons.push(`expected code ${code}`);
    }
  }
  if (!composed && tc.expectPass) {
    ok = false;
    reasons.push('empty customsDescription');
  }

  if (ok) {
    passed += 1;
    console.log(`PASS ${tc.id}: ${compliance.level} (${compliance.score})`);
  } else {
    failed += 1;
    console.error(`FAIL ${tc.id}: ${compliance.level} — ${reasons.join(', ')}`);
  }
}

// ── ECUS 200 ký tự (tính cả dấu cách) ───────────────────────────────────────

function check(id, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`PASS ${id}`);
  } else {
    failed += 1;
    console.error(`FAIL ${id} — ${detail}`);
  }
}

const longDecl = normalizeDeclaration({
  declaration: {
    tenHang: 'Máy xúc đào bánh xích thủy lực dùng trong xây dựng công trình dân dụng',
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    donViTinh: 'chiếc',
    tinhTrang: 'Mới 100%',
    nhanHieu: 'Komatsu',
    model: 'PC200-8MO',
    thongSoKyThuat: [
      'dung tích gầu 0.8m3',
      'công suất động cơ 110kW',
      'trọng lượng vận hành 20 tấn',
      'chiều sâu đào tối đa 6.62m',
      'tầm với tối đa 9.87m',
    ],
    thanhPhanCauTao: 'khung thép, gầu thép hợp kim chống mài mòn',
    congDung: 'đào đất đá, san lấp mặt bằng thi công công trình',
    quyCach: 'nguyên chiếc đồng bộ kèm gầu tiêu chuẩn',
  },
}, {});

const longMeta = composeWithMeta(longDecl);
check('ecus-length: composed ≤ 200 ký tự', longMeta.text.length <= ECUS_MAX_LENGTH,
  `length=${longMeta.text.length}`);
check('ecus-length: đánh dấu truncated', longMeta.truncated === true,
  `fullLength=${longMeta.fullLength}`);
check('ecus-length: tình trạng vẫn ở cuối sau khi cắt', longMeta.text.endsWith('Mới 100%'),
  `tail="${longMeta.text.slice(-40)}"`);
check('ecus-length: xuất xứ không bị cắt', longMeta.text.includes('xuất xứ Trung Quốc'),
  longMeta.text);
check('ecus-length: tên hàng giữ nguyên (chỉ cắt phần phụ)', longMeta.text.startsWith('Máy xúc đào'),
  longMeta.text);

const longCompliance = validateDeclaration(longDecl, '84295200', {});
check('ecus-length: validator cảnh báo LENGTH_EXCEEDED',
  longCompliance.warnings.some((w) => w.code === 'LENGTH_EXCEEDED'),
  JSON.stringify(longCompliance.warnings.map((w) => w.code)));

const shortDecl = normalizeDeclaration({
  declaration: {
    tenHang: 'Điện thoại di động thông minh Apple iPhone 15',
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    donViTinh: 'chiếc',
    tinhTrang: 'Mới 100%',
    thongSoKyThuat: ['256GB'],
  },
}, {});
const shortMeta = composeWithMeta(shortDecl);
check('ecus-length: mô tả ngắn không truncate, không warning',
  shortMeta.truncated === false
    && !validateDeclaration(shortDecl, '85171300', {}).warnings.some((w) => w.code === 'LENGTH_EXCEEDED'),
  `truncated=${shortMeta.truncated}`);
check('ecus-length: đuôi đúng quy ước "xuất xứ X; tình trạng"',
  shortMeta.text.endsWith('xuất xứ Trung Quốc; Mới 100%'),
  shortMeta.text);

// tenHang siêu dài: hard-trim nhưng đuôi bắt buộc còn nguyên
const hugeName = normalizeDeclaration({
  declaration: {
    tenHang: 'Thiết bị chuyên dùng '.repeat(20),
    xuatXu: { code: 'JP', nameVi: 'Nhật Bản' },
    donViTinh: 'bộ',
    tinhTrang: 'Đã qua sử dụng',
  },
}, {});
const hugeMeta = composeWithMeta(hugeName);
check('ecus-length: tenHang siêu dài bị hard-trim, vẫn ≤200 + giữ đuôi',
  hugeMeta.text.length <= ECUS_MAX_LENGTH && hugeMeta.text.endsWith('xuất xứ Nhật Bản; Đã qua sử dụng'),
  `length=${hugeMeta.text.length} tail="${hugeMeta.text.slice(-40)}"`);

// ── CONDITION_DEFAULTED: default ngầm "Mới 100%" phải có cảnh báo ───────────

const noCondition = normalizeDeclaration({
  declaration: {
    tenHang: 'Điện thoại di động thông minh Samsung Galaxy S24',
    xuatXu: { code: 'VN', nameVi: 'Việt Nam' },
    donViTinh: 'chiếc',
    thongSoKyThuat: ['5G', '256GB'],
  },
}, {});
check('condition-default: tinhTrangDefaulted=true khi input thiếu',
  noCondition.tinhTrangDefaulted === true && noCondition.tinhTrang === 'Mới 100%');
check('condition-default: validator cảnh báo CONDITION_DEFAULTED',
  validateDeclaration(noCondition, '85171300', {}).warnings.some((w) => w.code === 'CONDITION_DEFAULTED'));
check('condition-default: khai rõ tinhTrang thì không cảnh báo',
  !validateDeclaration(shortDecl, '85171300', {}).warnings.some((w) => w.code === 'CONDITION_DEFAULTED'));

// ── Chapter declaration fields (30 case, target ≥80% field assertions) ─────

let chapterFieldAssertions = 0;
let chapterFieldCorrect = 0;

for (const tc of chapterFieldCases) {
  const declaration = normalizeDeclaration({ declaration: tc.declaration }, tc.context || {});
  const compliance = validateDeclaration(declaration, tc.hsCode, tc.context || {});
  const present = compliance.chapterFields?.present || [];
  const missing = compliance.chapterFields?.missing || [];
  let ok = true;
  const reasons = [];

  if (tc.expectSource && compliance.chapterFields?.source !== tc.expectSource) {
    ok = false;
    reasons.push(`expected source ${tc.expectSource}, got ${compliance.chapterFields?.source}`);
  }
  if (tc.expectHeading && compliance.chapterFields?.heading !== tc.expectHeading) {
    ok = false;
    reasons.push(`expected heading ${tc.expectHeading}`);
  }

  for (const key of tc.expectChapterPresent || []) {
    chapterFieldAssertions += 1;
    const inPresent = present.includes(key);
    const inMissingRequired = compliance.missingRequired.includes(`chapterSpecific.${key}`);
    if (inPresent && !inMissingRequired) {
      chapterFieldCorrect += 1;
    } else {
      ok = false;
      if (!inPresent) reasons.push(`expected present ${key}`);
      if (inMissingRequired) reasons.push(`${key} wrongly in missingRequired`);
    }
  }

  for (const key of tc.expectChapterMissing || []) {
    chapterFieldAssertions += 1;
    const inMissing = missing.includes(key);
    const inMissingRequired = compliance.missingRequired.includes(`chapterSpecific.${key}`);
    if (inMissing && inMissingRequired) {
      chapterFieldCorrect += 1;
    } else {
      ok = false;
      if (!inMissing) reasons.push(`expected missing ${key}`);
      if (!inMissingRequired) reasons.push(`${key} not in missingRequired`);
    }
  }

  if (ok) {
    passed += 1;
    console.log(`PASS ${tc.id}`);
  } else {
    failed += 1;
    console.error(`FAIL ${tc.id} — ${reasons.join(', ')}`);
  }
}

const chapterAccuracy =
  chapterFieldAssertions > 0 ? (chapterFieldCorrect / chapterFieldAssertions) * 100 : 0;
check(
  `chapter-fields: accuracy ≥80% (${chapterFieldCorrect}/${chapterFieldAssertions} = ${chapterAccuracy.toFixed(1)}%)`,
  chapterAccuracy >= 80,
  `${chapterFieldCorrect}/${chapterFieldAssertions}`
);

// ── #324: nhóm máy giữ thông số bắt buộc (power/voltage) khi vượt 200 ký tự ──
const tramsac = {
  tenHang: 'Trạm sạc nhanh DC cho xe điện, 2 súng, kiểu all-in-one lắp ngoài trời',
  nhanHieu: 'Sinexcel', model: 'V7-400kW',
  thanhPhanCauTao: 'vỏ thép tấm sơn tĩnh điện, module sạc tích hợp',
  thongSoKyThuat: ['công suất 400 kW', 'đầu ra DC 200-1000V, dòng tối đa 500A', 'điện áp vào 380Vac 3 pha', 'IP54'],
  congDung: 'sạc pin xe điện',
  xuatXu: { nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%',
};
const mayMeta = composeWithMeta(tramsac, { keepSpecs: true });
check('#324 nhóm 85: mô tả GIỮ công suất 400 kW (không hy sinh thông số trước phụ đề)', /400\s?kW/i.test(mayMeta.text), mayMeta.text);
check('#324 nhóm 85: giữ điện áp 380V hoặc dòng 500A (ít nhất một cơ sở phân loại)', /380|500A/i.test(mayMeta.text), mayMeta.text);
check('#324 nhóm 85: vẫn vừa 200 ký tự ECUS', mayMeta.length <= 200, String(mayMeta.length));
check('#324 nhóm 85: phụ đề/công dụng bị cắt TRƯỚC thông số', !/công dụng/i.test(mayMeta.text), mayMeta.text);
const cuMeta = composeWithMeta(tramsac); // không keepSpecs — hành vi cũ
check('#324 nhóm khác: hành vi cũ giữ nguyên (thông số có thể bị cắt như trước)', cuMeta.dropped.includes('thongSoKyThuat') || cuMeta.text.includes('400 kW'), JSON.stringify(cuMeta.dropped));

// ── L0c (#556): mô tả KHÔNG chứa mệnh đề "không gồm" lấy từ data/hs-context.json (AI_CHUA_KIEM) ──
{
  const MA_CO_X = '10059099';
  const hsContext = require('./data/hs-context.json').context;
  const xCuaMa = hsContext[MA_CO_X]?.x || [];
  console.log(`  L0c: mã thử ${MA_CO_X} — hs-context.x = ${JSON.stringify(xCuaMa)}`);
  check(`L0c: hs-context có mảng x khác rỗng cho ${MA_CO_X} (ca thử còn ý nghĩa)`, xCuaMa.length > 0, JSON.stringify(xCuaMa));
  const llmTier = require('./lib/llm-tier');
  const savedLlm = llmTier.callLLMJson;
  llmTier.callLLMJson = async () => ({ json: { declaration: { tenHang: 'Ngô hạt đã tách vỏ', xuatXu: 'Trung Quốc', tinhTrang: 'Mới 100%' } }, provider: 'stub', model: 'stub' });
  try {
    const { describeProduct } = require('./lib/describe-core');
    const out = await describeProduct({ hsCode: MA_CO_X, productName: 'Ngô hạt đã tách vỏ' });
    const mo = String(out.json?.customsDescription || '');
    check('L0c: describe 200', out.status === 200, String(out.status));
    check('L0c: customsDescription không có "không gồm" (nguồn AI_CHUA_KIEM)', !/không gồm/i.test(mo), mo);
    check('L0c: phản hồi không có khoá excludesVi ở bất kỳ độ sâu nào', !JSON.stringify(out.json).includes('"excludesVi"'), JSON.stringify(out.json.descriptionMeta));
    check('L0c: descriptionMeta.dropped không còn mục loaiTranh', !(out.json.descriptionMeta?.dropped || []).includes('loaiTranh'), JSON.stringify(out.json.descriptionMeta?.dropped));
  } finally {
    llmTier.callLLMJson = savedLlm;
  }
}

// ── #2956 Mục 4 (96162000) & #2957 Mục 6 (73079910): khử lặp thành phần↔thông số, giữ ĐK trong/NSX, lọc placeholder ──
{
  const { describeAttributes, labelOf } = require('./lib/describe-attributes');
  const { laThongSoRongNghia } = require('./lib/describe-compose');
  const moiChuan = ['Mới 100', String.fromCharCode(37)].join('');

  // #2956: ánh xạ thuộc tính kichThuoc + nhaSanXuat, khử lặp thanhPhan↔thongSo, giữ kích thước + NSX + công dụng <= 200
  const a2956 = describeAttributes({
    chatLieu: 'PU ưa nước, không chứa latex',
    kichThuoc: '80x50x50mm',
    nhaSanXuat: 'Cong ty Mau ABC',
    congDung: 'xoa mỹ phẩm',
  });
  check('#2956 attrs: nhận Kích thước + NSX và ghi attributesUsed đầy đủ',
    a2956.specs.includes('Kích thước: 80x50x50mm')
      && a2956.specs.includes('NSX: Cong ty Mau ABC')
      && a2956.used.includes('kichThuoc')
      && a2956.used.includes('nhaSanXuat'),
    JSON.stringify(a2956));

  const d2956 = normalizeDeclaration({
    declaration: {
      tenHang: 'Bông mút trang điểm vô cực',
      nhanHieu: 'VELTRA',
      thanhPhanCauTao: 'PU ưa nước, không chứa latex',
      thongSoKyThuat: [
        'Chất liệu: PU ưa nước, không chứa latex',
        'nở to khi thấm nước',
        'Kích thước: 80x50x50mm',
        'NSX: Cong ty Mau ABC',
      ],
      congDung: 'xoa mỹ phẩm',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: moiChuan,
    },
  }, {});
  const c2956 = composeWithMeta(d2956, { keepMaterial: true, keepCongDung: true });
  check('#2956 compose: khử lặp thành phần↔thông số (PU ưa nước chỉ xuất hiện 1 lần), ghi trungLap',
    c2956.trungLap.includes('thongSoKyThuat[item]')
      && c2956.text.split('PU ưa nước').length - 1 === 1
      && !c2956.fullText.includes('Chất liệu: PU ưa nước'),
    JSON.stringify({ text: c2956.text, trungLap: c2956.trungLap }));
  check('#2956 compose: giữ kích thước 80x50x50mm + NSX + công dụng trong <= 200 ký tự, giữ đuôi chuẩn',
    c2956.length <= ECUS_MAX_LENGTH
      && c2956.text.includes('Kích thước: 80x50x50mm')
      && c2956.text.includes('NSX: Cong ty Mau ABC')
      && c2956.text.includes('công dụng: xoa mỹ phẩm')
      && c2956.text.endsWith(`xuất xứ Trung Quốc; ${moiChuan}`),
    JSON.stringify({ len: c2956.length, text: c2956.text, dropped: c2956.dropped }));

  // Khử trùng nội bộ thongSoKyThuat nhưng KHÔNG gộp nhầm hai nhãn khác nhau hoặc bản không dấu hai chấm
  const c2956Dup = composeWithMeta({
    tenHang: 'Phụ kiện thử nghiệm ghép nối ống thép',
    thongSoKyThuat: ['Đường kính trong: 13 mm', 'Đường kính ngoài: 13 mm', 'Kích thước: 80x50x50mm', '80x50x50mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956/#2957 compose: khử trùng 80x50x50mm nội bộ, vẫn giữ đủ ĐK trong và ĐK ngoài cùng số 13 mm',
    c2956Dup.text.includes('Đường kính trong: 13 mm')
      && c2956Dup.text.includes('Đường kính ngoài: 13 mm')
      && c2956Dup.text.split('80x50x50mm').length - 1 === 1
      && c2956Dup.trungLap.includes('thongSoKyThuat[item]'),
    JSON.stringify({ text: c2956Dup.text, trungLap: c2956Dup.trungLap }));

  // 5 ca hồi quy soSanhSpec: nâng cấp giá trị trần → có nhãn & bảo vệ nhãn khác loại không dấu hai chấm
  const cSpec1 = composeWithMeta({
    tenHang: 'Khớp nối ống thép thử nghiệm',
    thongSoKyThuat: ['13 mm', 'Đường kính trong: 13 mm', 'Đường kính ngoài: 13 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('soSanhSpec ca 1: [13 mm, ĐK trong: 13 mm, ĐK ngoài: 13 mm] → nâng cấp 13 mm và giữ đủ cả 2 nhãn',
    cSpec1.text.includes('Đường kính trong: 13 mm')
      && cSpec1.text.includes('Đường kính ngoài: 13 mm')
      && cSpec1.text.split('13 mm').length - 1 === 2
      && cSpec1.trungLap.includes('thongSoKyThuat[item]'),
    cSpec1.text);

  const cSpec2 = composeWithMeta({
    tenHang: 'Khớp nối ống thép thử nghiệm',
    thongSoKyThuat: ['Đường kính trong 13 mm', 'Đường kính ngoài: 13 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('soSanhSpec ca 2: [ĐK trong 13 mm, ĐK ngoài: 13 mm] → giữ cả hai, không xóa nhầm ĐK ngoài',
    cSpec2.text.includes('Đường kính trong 13 mm') && cSpec2.text.includes('Đường kính ngoài: 13 mm'),
    cSpec2.text);

  const cSpec3 = composeWithMeta({
    tenHang: 'Tấm đệm cao su công nghiệp',
    thongSoKyThuat: ['dài 50 mm', 'Rộng: 50 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('soSanhSpec ca 3: [dài 50 mm, Rộng: 50 mm] → giữ cả hai, không xóa nhầm Rộng',
    cSpec3.text.includes('dài 50 mm') && cSpec3.text.includes('Rộng: 50 mm'),
    cSpec3.text);

  const cSpec4 = composeWithMeta({
    tenHang: 'Bộ đổi nguồn công nghiệp nhỏ gọn',
    thongSoKyThuat: ['điện áp vào 24V', 'Điện áp ra: 24V'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('soSanhSpec ca 4: [điện áp vào 24V, Điện áp ra: 24V] → giữ cả hai, không xóa nhầm Điện áp ra',
    cSpec4.text.includes('điện áp vào 24V') && cSpec4.text.includes('Điện áp ra: 24V'),
    cSpec4.text);

  const cSpec5 = composeWithMeta({
    tenHang: 'Bông mút trang điểm thử nghiệm',
    thongSoKyThuat: ['80x50x50mm', 'Kích thước: 80x50x50mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('soSanhSpec ca 5: [80x50x50mm, Kích thước: 80x50x50mm] → nâng cấp giữ bản có nhãn "Kích thước: 80x50x50mm"',
    cSpec5.text.includes('Kích thước: 80x50x50mm') && cSpec5.text.split('80x50x50mm').length - 1 === 1,
    cSpec5.text);

  const cSpec6 = composeWithMeta({
    tenHang: 'Khớp nối ống thép thử nghiệm',
    thongSoKyThuat: ['Đường kính trong: 13 mm', '13 mm', 'Đường kính ngoài 13 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('soSanhSpec ca 6 (chiều ngược): bỏ "13 mm" trần nhưng GIỮ "Đường kính ngoài 13 mm"',
    cSpec6.text.includes('Đường kính trong: 13 mm')
      && cSpec6.text.includes('Đường kính ngoài 13 mm')
      && cSpec6.text.split('13 mm').length - 1 === 2,
    cSpec6.text);

  // Chống ReDoS trên SPEC_CO_BAT_BUOC_RE: chuỗi số 40k + 'x' + 40k + 'z' phải chạy < 50 ms
  const t0 = Date.now();
  composeWithMeta({
    tenHang: 'Phụ kiện thử ReDoS',
    thongSoKyThuat: [`${'1'.repeat(40000)}x${'1'.repeat(40000)}z`, 'Kích thước: 80x50x50mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const redosMs = Date.now() - t0;
  check(`#2956/#2957 ReDoS SPEC_CO_BAT_BUOC_RE 40k+40k < 50 ms (đo ${redosMs} ms)`, redosMs < 50, `${redosMs} ms`);

  // #2957: nhãn duongKinhTrong/duongKinhNgoai/kichCoRen/ren/tieuChuanRen/nhaSanXuat + lọc placeholder
  const a2957 = describeAttributes({
    duongKinhTrong: '13 mm',
    duongKinhNgoai: '20 mm',
    kichCoRen: '1/4 inch',
    ren: 'BSP',
    tieuChuanRen: 'ISO 228',
    nhaSanXuat: 'Nha may Mau XYZ',
  });
  check('#2957 attrs: giữ nguyên chữ "Đường kính trong", "Đường kính ngoài", "Cỡ ren", "Ren", "Tiêu chuẩn ren", "NSX"',
    a2957.specs.includes('Đường kính trong: 13 mm')
      && a2957.specs.includes('Đường kính ngoài: 20 mm')
      && a2957.specs.includes('Cỡ ren: 1/4 inch')
      && a2957.specs.includes('Ren: BSP')
      && a2957.specs.includes('Tiêu chuẩn ren: ISO 228')
      && a2957.specs.includes('NSX: Nha may Mau XYZ'),
    JSON.stringify(a2957.specs));
  check('#2957 labelOf: các khóa đồng nghĩa EN/VN trả đúng nhãn chuẩn',
    labelOf('innerDiameter') === 'Đường kính trong'
      && labelOf('idDiameter') === 'Đường kính trong'
      && labelOf('outerDiameter') === 'Đường kính ngoài'
      && labelOf('odDiameter') === 'Đường kính ngoài'
      && labelOf('duongKinh') === 'Đường kính'
      && labelOf('manufacturer') === 'NSX'
      && labelOf('hangSanXuat') === 'NSX'
      && labelOf('kichThuoc') === 'Kích thước',
    JSON.stringify([labelOf('innerDiameter'), labelOf('outerDiameter'), labelOf('manufacturer'), labelOf('kichThuoc')]));

  const placeholderList = [
    'Mác thép: chưa xác định',
    'Mác thép: chua xac dinh',
    'Mác thép: không xác định',
    'Mác thép: N/A',
    'Mác thép: ',
    'chưa xác định',
    'chưa có thông tin',
    'chưa rõ thông tin',
    'none',
    'null',
    'undefined',
    'tbd',
    'chưa có',
    'không có',
  ];
  check('#2957 laThongSoRongNghia: chặn đủ mọi placeholder rỗng nghĩa',
    placeholderList.every((s) => laThongSoRongNghia(s) === true),
    JSON.stringify(placeholderList.filter((s) => !laThongSoRongNghia(s))));

  const realSpecs = [
    'không chứa latex',
    'thép không gỉ',
    'không ren',
    'Chất liệu: thép không gỉ',
    'Vật liệu: PU ưa nước, không chứa latex',
    'Đường kính trong: 13 mm',
  ];
  check('#2957 laThongSoRongNghia: KHÔNG lọc nhầm thông số thật có chữ "không"',
    realSpecs.every((s) => laThongSoRongNghia(s) === false),
    JSON.stringify(realSpecs.filter((s) => laThongSoRongNghia(s))));

  const d2957 = normalizeDeclaration({
    declaration: {
      tenHang: 'Chạc chia 3 khí nén ren 1/4',
      thanhPhanCauTao: 'sắt',
      thongSoKyThuat: [
        'Mác thép: chưa xác định',
        'bề mặt mạ kẽm mờ',
        'Đường kính trong: 13 mm',
        'Cỡ ren: 1/4 inch',
        'NSX: Nha may Mau XYZ',
      ],
      chapterSpecific: { steelGrade: 'chưa xác định' },
      congDung: 'chia nhánh khí nén',
      xuatXu: 'CN',
      donViTinh: 'kg',
      tinhTrang: moiChuan,
    },
  }, {});
  const c2957 = composeWithMeta(d2957, { keepCongDung: true });
  check('#2957 compose: loại "Mác thép: chưa xác định" khỏi cả text và fullText',
    !c2957.text.includes('chưa xác định') && !c2957.fullText.includes('chưa xác định'),
    JSON.stringify({ text: c2957.text, fullText: c2957.fullText }));
  check('#2957 compose: giữ "Đường kính trong: 13 mm" ở đầu khối thông số + giữ "NSX" trong <= 200 ký tự',
    c2957.length <= ECUS_MAX_LENGTH
      && c2957.text.includes('Đường kính trong: 13 mm')
      && c2957.text.includes('NSX: Nha may Mau XYZ')
      && c2957.text.indexOf('Đường kính trong: 13 mm') < c2957.text.indexOf('NSX: Nha may Mau XYZ'),
    JSON.stringify({ len: c2957.length, text: c2957.text }));

  // Cắt bất khả kháng (> 200 ký tự tên hàng): vẫn loại placeholder và cứu Đường kính trong
  const d2957Dai = normalizeDeclaration({
    declaration: {
      tenHang: 'Chạc chia ba nhánh khí nén bằng sắt hợp kim dùng cho hệ thống đường ống dẫn khí công nghiệp áp lực cao trong dây chuyền lắp ráp tự động và đóng gói cơ khí chính xác tại nhà máy sản xuất linh kiện',
      thongSoKyThuat: ['Mác thép: chưa xác định', 'Đường kính trong: 13 mm'],
      xuatXu: 'CN',
      donViTinh: 'kg',
      tinhTrang: moiChuan,
    },
  }, {});
  const c2957Dai = composeWithMeta(d2957Dai);
  check('#2957 hard-trim: tên > 200 ký tự vẫn loại placeholder và cứu "Đường kính trong: 13 mm"',
    c2957Dai.length <= ECUS_MAX_LENGTH
      && !c2957Dai.text.includes('chưa xác định')
      && c2957Dai.text.includes('Đường kính trong: 13 mm'),
    JSON.stringify({ len: c2957Dai.length, text: c2957Dai.text }));
}

// ── #2956 Mục 4b: tỉa mệnh đề con trùng lặp giữa thongSoKyThuat với tenHang/thanhPhanCauTao ──
{
  const {
    tachVeCon,
    tiaPhanTrungTrongSpec,
    rutThongSoTuChapterSpecific,
  } = require('./lib/describe-compose');
  const moiChuan = ['Mới 100', String.fromCharCode(37)].join('');
  const puDayDu = 'PU ưa nước (hydrophilic polyurethane)';
  const demLan = (chuoi, cum) => chuoi.split(cum).length - 1;

  // 1. Ca thực tế #2956 (96162000) KHÔNG có NSX: giữ trọn congDung + Kích thước + không chứa latex <= 200
  const d4bKhongNsx = normalizeDeclaration({
    declaration: {
      tenHang: 'Bông mút trang điểm',
      thanhPhanCauTao: puDayDu,
      thongSoKyThuat: [
        `${puDayDu}, không chứa latex`,
        'Kích thước: 80x50x50mm',
      ],
      congDung: 'xoa mỹ phẩm',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: moiChuan,
    },
  }, {});
  const c4bKhongNsx = composeWithMeta(d4bKhongNsx);
  const c4bKhongNsxKeep = composeWithMeta(d4bKhongNsx, { keepMaterial: true, keepCongDung: true });
  check('#2956-4b thực tế (không NSX): PU ưa nước đúng 1 lần, không bị cắt, giữ đủ công dụng + kích thước + không chứa latex',
    demLan(c4bKhongNsx.fullText, puDayDu) === 1
      && demLan(c4bKhongNsx.text, puDayDu) === 1
      && c4bKhongNsx.fullLength <= ECUS_MAX_LENGTH
      && c4bKhongNsx.truncated === false
      && c4bKhongNsx.dropped.length === 0
      && c4bKhongNsx.text.includes('Kích thước: 80x50x50mm')
      && c4bKhongNsx.text.includes('không chứa latex')
      && c4bKhongNsx.text.includes('công dụng: xoa mỹ phẩm')
      && c4bKhongNsx.trungLap.includes('thongSoKyThuat[item]')
      && c4bKhongNsxKeep.text === c4bKhongNsx.text,
    JSON.stringify({ len: c4bKhongNsx.fullLength, truncated: c4bKhongNsx.truncated, text: c4bKhongNsx.text, dropped: c4bKhongNsx.dropped }));

  // 2. Ca thực tế #2956 (96162000) CÓ NSX: PU ưa nước đúng 1 lần trong fullText & text, giữ được không chứa latex + NSX
  const d4bCoNsx = normalizeDeclaration({
    declaration: {
      tenHang: 'Bông mút trang điểm',
      thanhPhanCauTao: puDayDu,
      thongSoKyThuat: [
        `${puDayDu}, không chứa latex`,
        'Kích thước: 80x50x50mm',
        'NSX: Cong ty Mau ABC',
      ],
      congDung: 'xoa mỹ phẩm',
      xuatXu: 'CN',
      donViTinh: 'chiếc',
      tinhTrang: moiChuan,
    },
  }, {});
  const c4bCoNsx = composeWithMeta(d4bCoNsx, { keepMaterial: true, keepCongDung: true });
  check('#2956-4b thực tế (có NSX): PU ưa nước đúng 1 lần trong fullText & text, giữ đủ Kích thước + NSX + không chứa latex + công dụng',
    demLan(c4bCoNsx.fullText, puDayDu) === 1
      && demLan(c4bCoNsx.text, puDayDu) === 1
      && c4bCoNsx.fullLength <= ECUS_MAX_LENGTH
      && c4bCoNsx.truncated === false
      && c4bCoNsx.text.includes('Kích thước: 80x50x50mm')
      && c4bCoNsx.text.includes('NSX: Cong ty Mau ABC')
      && c4bCoNsx.text.includes('không chứa latex')
      && c4bCoNsx.text.includes('công dụng: xoa mỹ phẩm')
      && c4bCoNsx.trungLap.includes('thongSoKyThuat[item]'),
    JSON.stringify({ len: c4bCoNsx.fullLength, text: c4bCoNsx.text, dropped: c4bCoNsx.dropped }));

  // 3. Nhãn chất liệu/thành phần: bỏ nhãn "Chất liệu:" sau khi tỉa để không sinh "Chất liệu: không chứa latex"
  const c4bNhanChatLieu = composeWithMeta({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: puDayDu,
    thongSoKyThuat: [`Chất liệu: ${puDayDu}, không chứa latex`, 'Kích thước: 80x50x50mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const t4bMaterial = tiaPhanTrungTrongSpec(`Material: ${puDayDu}, không chứa latex`, [puDayDu]);
  check('#2956-4b nhãn chất liệu: tỉa "Chất liệu: PU..., không chứa latex" thành "không chứa latex" (không còn nhãn Chất liệu)',
    c4bNhanChatLieu.text.includes('không chứa latex')
      && !c4bNhanChatLieu.fullText.includes('Chất liệu:')
      && demLan(c4bNhanChatLieu.fullText, puDayDu) === 1
      && c4bNhanChatLieu.trungLap.includes('thongSoKyThuat[item]')
      && t4bMaterial.biTia === true
      && t4bMaterial.ketQua === 'không chứa latex',
    JSON.stringify({ text: c4bNhanChatLieu.text, t4bMaterial }));

  // 4. Nhãn khác không phải chất liệu: giữ nguyên nhãn sau khi tỉa
  const c4bNhanKhac = composeWithMeta({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: puDayDu,
    thongSoKyThuat: ['Quy cách: PU ưa nước, đóng gói 2 cái/hộp'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b nhãn khác: "Quy cách: PU ưa nước, đóng gói 2 cái/hộp" giữ nhãn thành "Quy cách: đóng gói 2 cái/hộp"',
    c4bNhanKhac.text.includes('Quy cách: đóng gói 2 cái/hộp')
      && demLan(c4bNhanKhac.fullText, 'PU ưa nước') === 1
      && c4bNhanKhac.trungLap.includes('thongSoKyThuat[item]'),
    JSON.stringify({ text: c4bNhanKhac.text, trungLap: c4bNhanKhac.trungLap }));

  // 5. Dấu phẩy thập phân giữa 2 chữ số: không cắt rách "0,75 kW" hay "1,5 mm"
  const c4bThapPhan = composeWithMeta({
    tenHang: 'Máy bơm nước ly tâm 220V',
    thongSoKyThuat: ['0,75 kW, 220V'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const tachThapPhan = tachVeCon('0,75 kW, 1,5 mm; 220V');
  check('#2956-4b dấu phẩy thập phân: "0,75 kW, 220V" khi tên có 220V giữ nguyên "0,75 kW" không cắt rách',
    c4bThapPhan.text.includes('thông số: 0,75 kW;')
      && demLan(c4bThapPhan.fullText, '220V') === 1
      && c4bThapPhan.trungLap.includes('thongSoKyThuat[item]')
      && JSON.stringify(tachThapPhan) === JSON.stringify(['0,75 kW', '1,5 mm', '220V']),
    JSON.stringify({ text: c4bThapPhan.text, tachThapPhan }));

  // 6. Ngoặc tròn chứa dấu phẩy: không cắt giữa ngoặc "(soft, hydrophilic)"
  const c4bNgoacTron = composeWithMeta({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: 'PU ưa nước (soft, hydrophilic)',
    thongSoKyThuat: ['PU ưa nước (soft, hydrophilic), không chứa latex'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b ngoặc tròn chứa dấu phẩy: tỉa trọn "PU ưa nước (soft, hydrophilic)", còn "không chứa latex"',
    c4bNgoacTron.text.includes('thông số: không chứa latex;')
      && demLan(c4bNgoacTron.fullText, 'PU ưa nước (soft, hydrophilic)') === 1
      && c4bNgoacTron.trungLap.includes('thongSoKyThuat[item]'),
    JSON.stringify({ text: c4bNgoacTron.text, trungLap: c4bNgoacTron.trungLap }));

  // 7. Ngoặc vuông chứa dấu phẩy: tôn trọng độ sâu ngoặc `[...]`
  const c4bNgoacVuong = composeWithMeta({
    tenHang: 'Phụ kiện khớp nối công nghiệp',
    thanhPhanCauTao: 'hợp kim [Fe, Cr, Ni]',
    thongSoKyThuat: ['hợp kim [Fe, Cr, Ni], chống ăn mòn'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b ngoặc vuông chứa dấu phẩy: tỉa trọn "hợp kim [Fe, Cr, Ni]", còn "chống ăn mòn"',
    c4bNgoacVuong.text.includes('thông số: chống ăn mòn;')
      && demLan(c4bNgoacVuong.fullText, 'hợp kim [Fe, Cr, Ni]') === 1,
    c4bNgoacVuong.text);

  // 8. Vế còn lại sau khi tỉa lại trùng với phần tử khác trong thongSoKyThuat (cả 2 thứ tự)
  const c4bTrungGiu1 = composeWithMeta({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: 'PU ưa nước',
    thongSoKyThuat: ['không chứa latex', 'PU ưa nước, không chứa latex'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const c4bTrungGiu2 = composeWithMeta({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: 'PU ưa nước',
    thongSoKyThuat: ['PU ưa nước, không chứa latex', 'không chứa latex'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b trùng chéo trong thongSoKyThuat: ["không chứa latex", "PU ưa nước, không chứa latex"] không sinh lặp (cả 2 thứ tự)',
    demLan(c4bTrungGiu1.fullText, 'không chứa latex') === 1
      && demLan(c4bTrungGiu1.fullText, 'PU ưa nước') === 1
      && c4bTrungGiu1.trungLap.includes('thongSoKyThuat[item]')
      && demLan(c4bTrungGiu2.fullText, 'không chứa latex') === 1
      && demLan(c4bTrungGiu2.fullText, 'PU ưa nước') === 1,
    JSON.stringify({ t1: c4bTrungGiu1.text, t2: c4bTrungGiu2.text }));

  // 9. Vế trùng với tenHang (không phải thanhPhan) -> tỉa gọn
  const c4bTrungTen = composeWithMeta({
    tenHang: 'Bông mút trang điểm không chứa latex',
    thanhPhanCauTao: 'PU ưa nước',
    thongSoKyThuat: ['không chứa latex, nở to khi thấm nước'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b vế trùng tenHang: tỉa "không chứa latex" đã nằm trong tenHang, giữ "nở to khi thấm nước"',
    c4bTrungTen.text.includes('thông số: nở to khi thấm nước;')
      && demLan(c4bTrungTen.fullText, 'không chứa latex') === 1
      && c4bTrungTen.trungLap.includes('thongSoKyThuat[item]'),
    c4bTrungTen.text);

  // 10. Bảo toàn dấu phân cách gốc ("; " khi gốc dùng `;`, ", " khi gốc dùng `,`)
  const t4bChamPhay = tiaPhanTrungTrongSpec('PU ưa nước; không chứa latex; mềm mịn', ['PU ưa nước']);
  const t4bPhay = tiaPhanTrungTrongSpec('PU ưa nước (soft; fine), không chứa latex, mềm mịn', ['PU ưa nước (soft; fine)']);
  check('#2956-4b bảo toàn dấu phân cách: giữ "; " cho nguồn dùng `;` và ", " khi `;` chỉ nằm trong ngoặc',
    t4bChamPhay.biTia === true
      && t4bChamPhay.ketQua === 'không chứa latex; mềm mịn'
      && t4bPhay.biTia === true
      && t4bPhay.ketQua === 'không chứa latex, mềm mịn',
    JSON.stringify({ t4bChamPhay, t4bPhay }));

  // 11. Mọi vế đều trùng rải giữa tenHang + thanhPhan -> bỏ hẳn khối thông số rỗng
  const c4bHetVe = composeWithMeta({
    tenHang: 'Bông mút trang điểm không chứa latex',
    thanhPhanCauTao: 'PU ưa nước',
    thongSoKyThuat: ['PU ưa nước, không chứa latex'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b mọi vế đều trùng rải trên tenHang + thanhPhan: bỏ sạch khối thongSoKyThuat',
    !c4bHetVe.fullText.includes('thông số:')
      && c4bHetVe.trungLap.includes('thongSoKyThuat[item]'),
    JSON.stringify({ text: c4bHetVe.text, trungLap: c4bHetVe.trungLap }));

  // 12. Đối chứng âm tính: không trùng bất kỳ vế nào -> giữ nguyên y hệt (kể cả nhãn Chất liệu và dấu phẩy thập phân)
  const c4bAmTinh = composeWithMeta({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: 'silicon y tế',
    thongSoKyThuat: ['Chất liệu: cao su tổng hợp, không chứa latex', '0,75 mm, màu hồng'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b đối chứng âm tính: không trùng vế nào thì giữ nguyên y hệt và trungLap rỗng',
    c4bAmTinh.trungLap.length === 0
      && c4bAmTinh.text.includes('Chất liệu: cao su tổng hợp, không chứa latex')
      && c4bAmTinh.text.includes('0,75 mm, màu hồng'),
    JSON.stringify({ text: c4bAmTinh.text, trungLap: c4bAmTinh.trungLap }));

  // 13. Bảo vệ nhãn khác loại không tỉa chéo (Đường kính trong vs Đường kính ngoài)
  const c4bKhacNhan = composeWithMeta({
    tenHang: 'Khớp nối ống thép công nghiệp',
    thongSoKyThuat: ['Đường kính trong: 13 mm', 'Đường kính ngoài: 13 mm, dài 50 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b bảo vệ nhãn khác loại: không tỉa chéo "13 mm" của Đường kính ngoài theo Đường kính trong',
    c4bKhacNhan.text.includes('Đường kính trong: 13 mm')
      && c4bKhacNhan.text.includes('Đường kính ngoài: 13 mm, dài 50 mm'),
    c4bKhacNhan.text);

  // 14. rutThongSoTuChapterSpecific cũng tỉa vế lặp lại thanhPhan và không lặp existingSpecs
  const csTia = rutThongSoTuChapterSpecific({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: puDayDu,
    chapterSpecific: {
      feature: `${puDayDu}, không chứa latex`,
      extra: `${puDayDu}, không chứa latex`,
    },
  }, []);
  const csDaCo = rutThongSoTuChapterSpecific({
    tenHang: 'Bông mút trang điểm',
    thanhPhanCauTao: puDayDu,
    chapterSpecific: {
      feature: `${puDayDu}, không chứa latex`,
    },
  }, ['không chứa latex']);
  check('#2956-4b rutThongSoTuChapterSpecific: tỉa vế lặp thanhPhan còn ["không chứa latex"] và bỏ hẳn khi existingSpecs đã có',
    JSON.stringify(csTia) === JSON.stringify(['không chứa latex'])
      && JSON.stringify(csDaCo) === JSON.stringify([]),
    JSON.stringify({ csTia, csDaCo }));

  // 15. Audit Blocker 1.1: không gắn sai nhãn "Điện áp:" lên "50Hz" khi vế đầu 220V bị tỉa
  const c4bDienAp = composeWithMeta({
    tenHang: 'Động cơ điện 3 pha 220V',
    thongSoKyThuat: ['Điện áp: 220V, 50Hz'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b nhãn đo lường (Điện áp): tỉa 220V còn "50Hz", không sinh "Điện áp: 50Hz"',
    c4bDienAp.text.includes('thông số: 50Hz;')
      && !c4bDienAp.fullText.includes('Điện áp: 50Hz')
      && c4bDienAp.trungLap.includes('thongSoKyThuat[item]'),
    c4bDienAp.text);

  // 16. Audit Blocker 1.2: không gắn sai nhãn "Công suất:" lên "điện áp 220V" hay "vỏ nhôm"
  const c4bCongSuat1 = composeWithMeta({
    tenHang: 'Máy bơm nước 0,75 kW',
    thongSoKyThuat: ['Công suất: 0,75 kW, điện áp 220V'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const c4bCongSuat2 = composeWithMeta({
    tenHang: 'Máy bơm nước 0,75 kW',
    thongSoKyThuat: ['Công suất: 0,75 kW, vỏ nhôm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b nhãn đo lường (Công suất): tỉa 0,75 kW còn "điện áp 220V" / "vỏ nhôm", không gắn sai "Công suất:"',
    c4bCongSuat1.text.includes('thông số: điện áp 220V;')
      && !c4bCongSuat1.fullText.includes('Công suất:')
      && c4bCongSuat2.text.includes('thông số: vỏ nhôm;')
      && !c4bCongSuat2.fullText.includes('Công suất:'),
    JSON.stringify({ t1: c4bCongSuat1.text, t2: c4bCongSuat2.text }));

  // 17. Audit Blocker 1.3: không gắn sai nhãn "Kích thước:" lên "nặng 15g"
  const c4bKichThuoc = composeWithMeta({
    tenHang: 'Bông mút 80x50x50mm',
    thongSoKyThuat: ['Kích thước: 80x50x50mm, nặng 15g'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b nhãn đo lường (Kích thước): tỉa 80x50x50mm còn "nặng 15g", không sinh "Kích thước: nặng 15g"',
    c4bKichThuoc.text.includes('thông số: nặng 15g;')
      && !c4bKichThuoc.fullText.includes('Kích thước: nặng 15g')
      && c4bKichThuoc.trungLap.includes('thongSoKyThuat[item]'),
    c4bKichThuoc.text);

  // 18. Audit Blocker 1.4: nguồn đa vế chứa nhãn khác loại ở vế 2 không tỉa chéo nhãn ĐK ngoài
  const c4bNguonDaVe = composeWithMeta({
    tenHang: 'Khớp nối ống thép công nghiệp',
    thongSoKyThuat: ['áp suất 10 bar, Đường kính trong: 13 mm', 'Đường kính ngoài: 13 mm, dài 50 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b nguồn đa vế khác nhãn: không tỉa mất 13 mm của "Đường kính ngoài" theo vế 2 "Đường kính trong: 13 mm"',
    c4bNguonDaVe.text.includes('áp suất 10 bar, Đường kính trong: 13 mm')
      && c4bNguonDaVe.text.includes('Đường kính ngoài: 13 mm, dài 50 mm')
      && !c4bNguonDaVe.fullText.includes('Đường kính ngoài: dài 50 mm')
      && c4bNguonDaVe.trungLap.length === 0,
    JSON.stringify({ text: c4bNguonDaVe.text, trungLap: c4bNguonDaVe.trungLap }));

  // 19. Audit Blocker 1.5: tenHang "phi 13 mm" không tỉa nhầm "Đường kính ngoài: 13 mm", nhưng tenHang ghi rõ "đường kính ngoài 13 mm" thì tỉa sạch
  const c4bPhi13 = composeWithMeta({
    tenHang: 'Ống thép phi 13 mm',
    thongSoKyThuat: ['Đường kính ngoài: 13 mm, dài 50 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const c4bGhiRoDkNgoai = composeWithMeta({
    tenHang: 'Ống thép đường kính ngoài 13 mm',
    thongSoKyThuat: ['Đường kính ngoài: 13 mm, dài 50 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b bảo vệ nhãn phân biệt chiều với tên tự do: "phi 13 mm" giữ nguyên ĐK ngoài, ghi rõ "đường kính ngoài 13 mm" tỉa còn "dài 50 mm"',
    c4bPhi13.text.includes('Đường kính ngoài: 13 mm, dài 50 mm')
      && c4bPhi13.trungLap.length === 0
      && c4bGhiRoDkNgoai.text.includes('thông số: dài 50 mm;')
      && !c4bGhiRoDkNgoai.fullText.includes('Đường kính ngoài: dài 50 mm'),
    JSON.stringify({ phi13: c4bPhi13.text, ghiRo: c4bGhiRoDkNgoai.text }));

  // 20. Audit Blocker 1.6: cùng nhãn "Đường kính trong: 13 mm" ở 2 spec -> tỉa vế đầu, không sinh "Đường kính trong: dài 50 mm"
  const c4bCungNhanDk = composeWithMeta({
    tenHang: 'Khớp nối ống thép công nghiệp',
    thongSoKyThuat: ['Đường kính trong: 13 mm', 'Đường kính trong: 13 mm, dài 50 mm'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b cùng nhãn đo lường: ["ĐK trong: 13 mm", "ĐK trong: 13 mm, dài 50 mm"] ra "Đường kính trong: 13 mm; dài 50 mm"',
    c4bCungNhanDk.text.includes('Đường kính trong: 13 mm; dài 50 mm')
      && !c4bCungNhanDk.fullText.includes('Đường kính trong: dài 50 mm')
      && c4bCungNhanDk.trungLap.includes('thongSoKyThuat[item]'),
    c4bCungNhanDk.text);

  // 21. Giữ nhãn đo lường khi vế đầu KHÔNG bị tỉa (chỉ tỉa vế sau) + bảo vệ nhãn hướng điện áp vào/ra
  const c4bGiuNhanVeDau = composeWithMeta({
    tenHang: 'Động cơ điện 3 pha',
    thongSoKyThuat: ['Điện áp: 220V, 3 pha'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  const c4bDienApVaoRa = composeWithMeta({
    tenHang: 'Bộ đổi nguồn điện áp vào 24V',
    thongSoKyThuat: ['Điện áp ra: 24V, dòng 2A'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: moiChuan,
  });
  check('#2956-4b giữ nhãn khi vế đầu không bị tỉa ("Điện áp: 220V") và không tỉa chéo "Điện áp vào 24V" vs "Điện áp ra: 24V"',
    c4bGiuNhanVeDau.text.includes('thông số: Điện áp: 220V;')
      && c4bDienApVaoRa.text.includes('Điện áp ra: 24V, dòng 2A')
      && c4bDienApVaoRa.trungLap.length === 0,
    JSON.stringify({ t1: c4bGiuNhanVeDau.text, t2: c4bDienApVaoRa.text }));

  // 22. Audit ghi nhận nhỏ 1: danhSachNguon rỗng vẫn khử trùng nội bộ
  const t4bNguonRong = tiaPhanTrungTrongSpec('PU ưa nước, PU ưa nước, không chứa latex', []);
  check('#2956-4b danhSachNguon rỗng: vẫn khử trùng lặp nội bộ thành "PU ưa nước, không chứa latex"',
    t4bNguonRong.biTia === true && t4bNguonRong.ketQua === 'PU ưa nước, không chứa latex',
    JSON.stringify(t4bNguonRong));

  // 23. Audit ghi nhận nhỏ 2: "Chất liệu: nhựa PP, nhựa PP" chỉ tự khử nội bộ thì GIỮ nhãn "Chất liệu: nhựa PP", còn trùng nguồn (kể cả đảo vế) thì bỏ nhãn
  const t4bChatLieuTuLap1 = tiaPhanTrungTrongSpec('Chất liệu: nhựa PP, nhựa PP', []);
  const t4bChatLieuTuLap2 = tiaPhanTrungTrongSpec('Chất liệu: nhựa PP, nhựa PP', ['Bông mút trang điểm']);
  const t4bChatLieuDaoVe = tiaPhanTrungTrongSpec('Chất liệu: không chứa latex, PU ưa nước', ['PU ưa nước']);
  check('#2956-4b nhãn Chất liệu tự khử nội bộ giữ "Chất liệu: nhựa PP", còn tỉa theo nguồn (kể cả đảo vế) bỏ nhãn',
    t4bChatLieuTuLap1.biTia === true && t4bChatLieuTuLap1.ketQua === 'Chất liệu: nhựa PP'
      && t4bChatLieuTuLap2.biTia === true && t4bChatLieuTuLap2.ketQua === 'Chất liệu: nhựa PP'
      && t4bChatLieuDaoVe.biTia === true && t4bChatLieuDaoVe.ketQua === 'không chứa latex',
    JSON.stringify({ t1: t4bChatLieuTuLap1, t2: t4bChatLieuTuLap2, t3: t4bChatLieuDaoVe }));

  // 24. Audit Blocker 2: hiệu năng tuyến tính O(K) với K = 4000 vế khác nhau (< 200 ms)
  const chuoi4000 = Array.from({ length: 4000 }, (_, i) => `ve_kiem_thu_${i}`).join(', ');
  const tStart4k = Date.now();
  const r4kSrc = tiaPhanTrungTrongSpec(chuoi4000, ['Bông mút trang điểm', puDayDu]);
  const r4kEmpty = tiaPhanTrungTrongSpec(chuoi4000, []);
  const bench4kMs = Date.now() - tStart4k;
  check(`#2956-4b hiệu năng O(K) tiaPhanTrungTrongSpec K=4000 vế < 200 ms (đo ${bench4kMs} ms)`,
    bench4kMs < 200 && r4kSrc.biTia === false && r4kEmpty.biTia === false,
    `${bench4kMs} ms`);
}

// #3233 S7, S8: thông số nói lại một vế của thành phần không chiếm chỗ của công dụng; gửi sai tên trường thì báo rõ.
{
  const { createRequire: taoRequire } = await import('node:module');
  const req = taoRequire(import.meta.url);
  const { composeWithMeta } = req('../lib/describe-compose.js');
  const phanTram = String.fromCharCode(37);
  const giay = { tenHang: 'Giày thể thao nam mũ vải dệt đế cao su', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: `Mới 100${phanTram}`, thanhPhanCauTao: 'Mũ giày vải dệt, đế ngoài cao su', congDung: 'Đi chạy bộ, tập thể thao' };
  const r = composeWithMeta({ ...giay, thongSoKyThuat: ['mũ giày bằng vải dệt', 'đế ngoài bằng cao su'] });
  check('#3233 mô tả giày: còn công dụng, không lặp chất liệu, trong 200 ký tự', r.text.includes('chạy bộ') && !r.text.includes('thông số') && r.length <= 200 && r.dropped.length === 0, r.text);
  const r2 = composeWithMeta({ ...giay, thongSoKyThuat: ['đế ngoài bằng cao su dày 3 cm', 'mũ giày không bằng vải dệt'] });
  check('#3233 CA NGƯỢC: thông số có số hoặc có phủ định thì giữ', r2.fullText.includes('dày 3 cm') && r2.fullText.includes('không bằng vải dệt'), r2.fullText);
  const r3 = composeWithMeta({ ...giay, thongSoKyThuat: ['đế trong bằng cao su'] });
  check('#3233 CA NGƯỢC: "đế trong cao su" không phải lặp lại "đế ngoài cao su"', r3.fullText.includes('đế trong'), r3.fullText);
  const r4 = composeWithMeta({ tenHang: 'Cuộn cảm dùng cho mạch điện tử', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, thanhPhanCauTao: 'Lõi thép, vỏ nhựa', thongSoKyThuat: ['lõi từ bằng thép'] });
  check('#3233 CA NGƯỢC: "lõi từ bằng thép" không phải lặp lại "lõi thép"', r4.fullText.includes('lõi từ'), r4.fullText);
  const { describeProductCu } = req('../lib/describe-core.js');
  const sai = await describeProductCu({ hsCode: '64041190', description: 'Giày thể thao nam' });
  check('#3233 S8: chỉ gửi trường lạ thì 400 và nêu đúng tên trường', sai.status === 400 && sai.json.error === 'SAI_TEN_TRUONG' && sai.json.truongKhongNhan[0] === 'description' && sai.json.chiTiet[0].includes('productName'), JSON.stringify(sai.json));
  const kem = await describeProductCu({ hsCode: '64041190', description: 'Giày thể thao nam', origin: 'CN', condition: `Mới 100${phanTram}`, manufacturer: 'ABC' });
  check('#3233 S8: kèm xuất xứ, tình trạng, hãng sản xuất mà vẫn không biết hàng là gì thì vẫn báo 400', kem.status === 400 && kem.json.truongKhongNhan.join() === 'description', JSON.stringify(kem.json).slice(0, 300));
  for (const [ten, body] of [['loaiToKhai', { hsCode: '64041190', loaiToKhai: 'NHAP' }], ['manufacturer + duKien', { hsCode: '64041190', manufacturer: 'ABC', duKien: [{ ten: 'chất liệu', giaTri: 'vải' }] }],
    ['trường lạ không tả hàng', { hsCode: '64041190', maLuot: 'abc123', source: 'erp' }], ['productName kèm description', { hsCode: '64041190', productName: 'Giày thể thao nam', description: 'Giày' }]]) {
    const ok = await describeProductCu({ ...body, validateOnly: true });
    check(`#3233 CA NGƯỢC S8: gửi ${ten} không bị báo sai tên trường`, ok.json.error !== 'SAI_TEN_TRUONG', JSON.stringify(ok.json).slice(0, 300));
  }
}

// #2956: điều khách đã khai được chèn ngay TRƯỚC đuôi "xuất xứ …; tình trạng"; bỏ mẩu chèn ra thì còn đúng câu cũ từng chữ. describeProductCu là câu cũ, describeProduct là câu đã chèn; điểm do bộ chấm đọc câu đã chèn.
{
  const llmTier = require('./lib/llm-tier');
  const { describeProduct, describeProductCu } = require('./lib/describe-core');
  const { chenDieuKhachKhai } = require('./lib/describe-noi-mau');
  const { mucTheoDiem } = require('./lib/declaration-validator');
  const { phatHienTruong } = require('./lib/truong-dac-thu');
  const moi = `Mới 100${String.fromCharCode(37)}`;
  const duoi = `; xuất xứ Trung Quốc; ${moi}`;
  // Phần chèn thêm so với câu cũ; null khi phần còn lại không đúng câu cũ từng chữ, hoặc câu cũ có đuôi mà mẩu đứng sau đuôi.
  const phanChen = (sau, cu) => { const d = cu.endsWith(duoi) ? duoi : ''; const than = cu.slice(0, cu.length - d.length); return sau.length >= cu.length && sau.startsWith(than) && sau.endsWith(d) ? sau.slice(than.length, sau.length - d.length) : null; };
  const { fields: truongDm } = require('./data/chapter-declaration-fields.json');
  // Chênh lệch chấm điểm: chỉ được bớt dòng, dòng bớt đi phải đọc được trong đúng mẩu vừa chèn, điểm bằng 100 trừ bảng điểm trừ, danh sách có và thiếu khớp nhau.
  const loiCham = (cu, sau, chenCau) => {
    const khong = (w) => w.code !== 'KHACH_KHAI_CHUA_VAO_CAU';
    const che = (w) => JSON.stringify(w.code === 'LENGTH_EXCEEDED' ? { ...w, message: w.message.replace(/\d+ ký tự|còn \d+/g, '#') } : w);
    const [a, b] = [cu.compliance, sau.compliance]; const con = b.warnings.filter(khong).map(che); const mat = a.warnings.filter((w) => !con.includes(che(w)));
    const { warnings: _a, ...aKhac } = a; const { warnings: _b, ...bKhac } = b;
    const coBang = !a.diemTru.some((d) => d.ma === 'NO_CHAPTER_CHECKLIST');
    return [
      [con.join() === a.warnings.filter((w) => !mat.includes(w)).map(che).join(), 'có cảnh báo lạ'],
      [chenCau || (!mat.length && JSON.stringify(aKhac) === JSON.stringify(bKhac)), 'không chèn mà chấm khác'],
      [mat.every((w) => (w.field === 'thongSoKyThuat' ? /\d/.test(chenCau) : /^(MISSING|RECOMMENDED)_/.test(w.code) && phatHienTruong(truongDm[w.field.split('.').pop()], {}, { customerDescription: chenCau }).co)), 'trả điểm cho trường không đọc được'],
      [!coBang || b.score === Math.max(0, 100 - b.diemTru.reduce((n, d) => n + d.diem, 0)), 'điểm khác bảng trừ'], [b.level === mucTheoDiem(b.score), 'mức'],
      [!b.chapterFields || [...b.chapterFields.present, ...b.chapterFields.missing].sort().join() === [...b.chapterFields.required].sort().join(), 'có và thiếu không khớp'],
      [b.missingRequired.every((x) => a.missingRequired.includes(x)), 'thiếu thêm'],
    ].filter(([dat]) => !dat).map(([, ten]) => ten);
  };
  const goc = llmTier.callLLMJson;
  let loiNhac = '';
  const chay = async (ham, body, ai) => {
    loiNhac = '';
    llmTier.callLLMJson = async (he, nguoi) => {
      loiNhac += he + nguoi;
      if (!ai) throw new Error('timeout');
      return { json: { declaration: { xuatXu: 'CN', donViTinh: 'cái', tinhTrang: moi, nhanHieu: null, model: null, thongSoKyThuat: [], ...ai } }, model: 'gia' };
    };
    const { ms, ...j } = (await ham({ origin: 'CN', condition: moi, ...body })).json;
    return { j, nhac: loiNhac, cau: j.customsDescription, du: j.descriptionMeta.fullText || j.customsDescription, bao: j.compliance.warnings.filter((w) => w.code === 'KHACH_KHAI_CHUA_VAO_CAU'), ma: j.compliance.warnings.map((w) => w.code), diem: j.compliance.score };
  };
  const van = { hsCode: '84812011', productName: 'Van điện từ khí nén 5/2', material: 'thân nhôm', purpose: 'điều khiển xi lanh khí nén' };
  const aiVan = { tenHang: van.productName, thanhPhanCauTao: 'thân nhôm', congDung: van.purpose, thongSoKyThuat: ['24VDC', 'nhiệt độ 10°C'] };
  const hop = { hsCode: '39241099', productName: 'Hộp nhựa', material: 'nhựa PP' };
  const aiHop = { tenHang: 'Hộp nhựa', thanhPhanCauTao: 'nhựa PP', thongSoKyThuat: ['không chứa BPA'] };
  const thu = async (body, ai = aiHop) => { const r = await chay(describeProduct, { ...hop, ...body }, ai); return { ...r, them: phanChen(r.cau, (await chay(describeProductCu, { ...hop, ...body }, ai)).cau) }; };
  try {
    const nen = [[hop, aiHop], [van, aiVan], [{ ...van, brand: 'HIEUMAU', model: 'KX-2410', technicalSpec: 'có đèn báo; áp suất 0.8MPa; dây dẫn dài hai mét bọc cao su chịu dầu' }, { ...aiVan, nhanHieu: 'HIEUMAU', model: 'KX-2410', quyCach: 'một cái trong một hộp giấy' }], [hop, null], [van, null], [{ hsCode: '84812011' }, aiVan]];
    const oThem = [{ dimensions: '120x60x40mm' }, { manufacturer: '3M Viet Nam' }, { attributes: { dienAp: '24VDC', color: 'xanh', pressureRating: '0.8MPa', price: '120 USD', ghiChu: 'gọi A. Tuấn' } }, { dimensions: 'dài 85mm, cao 7,5mm', manufacturer: 'Cong ty TNHH San xuat Thiet bi Khi nen Mau Mot Hai Ba', attributes: [{ key: 'power', value: 4.8, unit: 'W' }] }, { dimensions: { dai: 20 }, manufacturer: 'N/A' }];
    const hong = []; let coVuotDai = 0; let coTraDiem = 0;
    for (const [body, ai] of nen) for (const o of oThem) {
      const cu = await chay(describeProductCu, { ...body, ...o }, ai);
      const sau = await chay(describeProduct, { ...body, ...o }, ai);
      const { customsDescription: _a, descriptionMeta: _b, compliance: _c, ...con } = sau.j; const { customsDescription: _d, descriptionMeta: _e, compliance: _f, ...conCu } = cu.j;
      const giong = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const [chenCau, chenDu] = [phanChen(sau.cau, cu.cau), phanChen(sau.du, cu.du)]; const m = sau.j.descriptionMeta;
      const { warnings, missingRequired } = sau.j.compliance; if (sau.diem > cu.diem) coTraDiem += 1;
      const vuot = warnings.find((w) => w.code === 'LENGTH_EXCEEDED'); if (vuot && chenCau) coVuotDai += 1;
      const thieu = (m.thieuTruong || []).map((t) => t.labelVi);
      const loi = [[chenCau !== null && /^(?:; |$)/.test(chenCau), 'câu'], [chenDu !== null && /^(?:; |$)/.test(chenDu), 'bản đầy đủ'], [!vuot || (vuot.message.includes(`${m.fullLength} ký tự`) && vuot.message.includes(`còn ${m.length},`)), 'số của LENGTH_EXCEEDED'],
        [sau.cau.length <= 200 && m.length === sau.cau.length && m.fullLength === sau.du.length && m.truncated === (sau.cau !== sau.du), 'độ dài'], [giong(con, conCu), 'bản khai'], [sau.nhac === cu.nhac, 'lời nhắc'], [!/USD|Tuấn|object|N\/A/.test(chenDu), 'rác'],
        [thieu.length === missingRequired.length && (!thieu.length || (m.banNhapCoGhiChu.includes(`(thiếu: ${thieu.join(', ')})`) && (chenCau || '').split('; ').every((x) => m.banNhapCoGhiChu.includes(x)))), 'ghi chú thiếu'],
        ...loiCham(cu.j, sau.j, chenCau || '').map((x) => [false, x])].filter(([dat]) => !dat).map(([, ten]) => ten);
      if (loi.length) hong.push({ loi, o, cau: sau.cau, cu: cu.cau });
    }
    check(`#2956 bất biến (${nen.length * oThem.length} cặp): chỉ chèn thêm trước đuôi; câu, bản đầy đủ, bản khai, lời nhắc cũ giữ nguyên; bộ chấm chỉ bớt dòng báo thiếu trường đọc được trong mẩu; số của LENGTH_EXCEEDED khớp descriptionMeta`, hong.length === 0 && coVuotDai > 0 && coTraDiem > 0, JSON.stringify({ coVuotDai, coTraDiem, hong: hong.slice(0, 2) }));
    const haiO = { dimensions: '20x15x10cm', manufacturer: 'SMC' };
    const boO = async (body) => JSON.stringify((await chay(describeProductCu, body, aiVan)).j);
    check('#2956 describeProductCu, đường của phiếu khai báo, không đổi khi có hai ô mới', await boO({ ...van, ...haiO }) === await boO(van));

    const du = await thu({ ...haiO, attributes: { mauSac: 'xanh', thickness: '2mm', price: '120 USD' } });
    check('#2956 trường bắt buộc đang thiếu đứng trước, rồi thông số, nhà sản xuất; khoá lạ thì không nối mà báo', du.them === '; Kích thước: 20x15x10cm; Màu sắc: xanh; Độ dày: 2mm; NSX: SMC' && du.bao.length === 1 && /trường ngoài danh mục/.test(du.bao[0].message) && !/USD|price/.test(du.bao[0].message), JSON.stringify([du.them, du.bao]));
    const daCo = await thu({ hsCode: van.hsCode, dimensions: '80x50x50mm', attributes: { dienAp: '24VDC' } }, { ...aiHop, tenHang: 'Hộp nhựa 80 × 50 × 50 mm', thongSoKyThuat: ['24VDC'] });
    check('#2956 CA NGƯỢC: câu đã có giá trị đứng riêng, đã có cùng kích thước thì không nối', daCo.them === '', daCo.them);
    const gan = { 'Hộp 12.5V': [{ hsCode: '85365099', attributes: { voltage: '5V' } }, 'Điện áp: 5V'], 'Hộp 180x50x50mm': [{ dimensions: '80x50x50mm' }, 'Kích thước: 80x50x50mm'], 'Hộp 20x15x10cm': [{ dimensions: '20x15x10mm' }, 'Kích thước: 20x15x10mm'], 'Hộp 80x50x50x10mm': [{ dimensions: '80x50x50' }, 'Kích thước: 80x50x50'],
      'Hộp chịu 10°C': [{ hsCode: '85365099', attributes: [{ key: 'voltage', value: 10, unit: 'V' }] }, 'Điện áp: 10 V'],
      'Hộp cho máy SMC': [{ manufacturer: 'SMC' }, 'NSX: SMC'], 'Hộp, 24V': [{ hsCode: '85044090', attributes: { voltagePrimary: '24V', voltageSecondary: '24V' } }, 'Điện áp đầu vào: 24V; Điện áp đầu ra: 24V'] };
    for (const [ten, [body, mong]] of Object.entries(gan)) { const r = await thu({ productName: ten, ...body }, { ...aiHop, tenHang: ten }); check(`#2956 CA NGƯỢC: "${ten}" không nuốt mất "${mong}"`, r.cau.startsWith(ten) && r.them === `; ${mong}`, r.cau); }

    const chat = await chay(describeProduct, { ...van, dimensions: '120x60x40mm', manufacturer: 'Cong ty TNHH San xuat Thiet bi Khi nen Mau Mot Hai Ba', attributes: { apSuat: '0.8MPa' } }, { ...aiVan, thongSoKyThuat: [] });
    check('#2956 không vừa 200 ký tự: mẩu ở lại bản đầy đủ, báo nêu thẳng nhãn và giá trị (compact bỏ bản đầy đủ), không lộ khoá', !chat.cau.includes('NSX') && chat.du.endsWith(`; NSX: Cong ty TNHH San xuat Thiet bi Khi nen Mau Mot Hai Ba${duoi}`) && chat.bao.length === 1 && chat.bao[0].message.includes(': NSX: Cong ty TNHH San xuat Thiet bi Khi nen Mau Mot Hai Ba. ') && !/manufacturer|đầy đủ|chưa đưa vào/.test(chat.bao[0].message), JSON.stringify(chat.bao));
    const dai = await thu({ dimensions: 'dài 1250mm, '.repeat(11), manufacturer: 'SMC\nHãng khác' });
    check('#2956 giá trị quá 120 ký tự hoặc nhiều dòng: bỏ cả mẩu và báo máy chưa đưa vào câu, không cắt giữa', dai.them === '' && dai.du === dai.cau && dai.bao.length === 1 && /chưa đưa vào câu.*: Kích thước, NSX \(/.test(dai.bao[0].message), JSON.stringify(dai.bao));
    const nhieu = await thu({ hsCode: van.hsCode, ...haiO, attributes: Array.from({ length: 20 }, (_, i) => ({ key: 'voltage', value: `${i}V` })) });
    check('#2956 tối đa 12 mẩu, kích thước và nhà sản xuất luôn có chỗ', nhieu.du.split('Điện áp: ').length === 11 && nhieu.du.includes('; Kích thước: 20x15x10cm; ') && nhieu.du.endsWith(`; NSX: SMC${duoi}`) && nhieu.bao.length === 2, nhieu.du);
    const nhanMa = [[{ hsCode: '85365099', attributes: { function: 'đóng cắt', soChan: '8', powerSource: 'pin', upperMaterial: 'da', articleType: 'khăn' } }, '', 'Chức năng IC, Số cực, Nguồn điện (nếu có), Chất liệu mũ giày (phần trên), Loại hàng vải'], [{ hsCode: '85423900', attributes: { function: 'điều khiển động cơ', soChan: '8' } }, '; Chức năng IC: điều khiển động cơ', 'Số cực'],
      [{ hsCode: '85361099', attributes: { soCuc: '3' } }, '; Số cực: 3'], [{ attributes: { voltage: '5V', tocDo: '3 vòng/s' } }, '; Điện áp: 5V; Tốc độ: 3 vòng/s'], [{ hsCode: '84182110', attributes: { volumeMl: '180 lít' } }, '; Dung tích: 180 lít'], [{ hsCode: '96170010', attributes: { dungTich: '500ml', mauSac: 'đen' } }, '; Dung tích: 500ml; Màu sắc: đen']];
    for (const [body, mong, bao] of nhanMa) { const r = await thu(body); check(`#2956 đại lượng đo chung vào câu mọi mã, nhãn riêng của nhóm chỉ vào đúng nhóm, không vào thì báo: ${body.hsCode || hop.hsCode} "${mong}"`, r.them === mong && (bao ? r.bao.length === 1 && r.bao[0].message.includes(`ở: ${bao} (`) : !r.bao.length), JSON.stringify([r.them, r.bao])); }
    const sim = [await thu({ hsCode: '85171800', attributes: { hasSim: 'không' } }, { tenHang: 'Điện thoại bàn' }), await thu({ hsCode: '85171800', attributes: { hasSim: 'không rõ' } }, { tenHang: 'Điện thoại bàn' })];
    check('#2956 "không" ở trường có/không là câu trả lời thật, "không rõ" thì không', sim[0].them === '; Khe SIM: không' && !sim[0].ma.includes('MISSING_HASSIM') && sim[1].them === '' && sim[1].ma.includes('MISSING_HASSIM'), JSON.stringify(sim.map((x) => [x.them, x.ma])));
    const rong = await thu({ dimensions: 'không', manufacturer: 'không', attributes: { thickness: 'chưa có' } });
    check('#2956 CA NGƯỢC: "Kích thước: không", "NSX: không" không vào câu', rong.them === '' && rong.du === rong.cau && !rong.bao.length, rong.them);
    const donVi = await thu({ hsCode: van.hsCode, attributes: [{ key: 'pressureRating', value: '0,8 Mpa', unit: 'MPa' }] }, { tenHang: 'Hộp nhựa' });
    check('#2956 giá trị đã có đơn vị khác kiểu chữ thì không ghép đơn vị lần nữa', donVi.them === '; Áp suất làm việc: 0,8 Mpa', donVi.them);

    // Điểm do bộ chấm quyết trên câu đã chèn: giá trị đọc được thì hết báo thiếu, chữ rỗng thì không được điểm dù nhãn đã vào câu.
    const thieu = async (body) => { const b = { hsCode: van.hsCode, productName: 'Van điện từ khí nén', ...body }; const ai = { tenHang: b.productName }; return [await chay(describeProductCu, b, ai), await chay(describeProduct, b, ai)]; };
    const [cu1, sau1] = await thieu({ dimensions: '80x50mm', manufacturer: 'SMC' });
    check('#2956 kích thước vào câu: bộ chấm hết báo thiếu kích thước và thiếu thông số', cu1.ma.includes('MISSING_DIMENSIONS') && !/MISSING_DIMENSIONS|MISSING_SPEC/.test(sau1.ma) && sau1.diem === cu1.diem + 33 && !/thiếu:[^)]*Kích thước/.test(sau1.j.descriptionMeta.banNhapCoGhiChu), JSON.stringify([cu1.diem, sau1.diem, sau1.ma]));
    const catalogue = [{ hsCode: '84145110', productName: 'Quạt bàn mini', attributes: { congSuat: 'theo catalogue', dienAp: 'theo catalogue', flowRate: 'theo catalogue', apSuat: 'theo catalogue' } }, { dimensions: 'theo mẫu', attributes: { apSuat: 'theo hãng' } }, { hsCode: '39241099', productName: 'Bộ đồ ăn bằng nhựa có nắp', dimensions: 'đủ loại' }, { hsCode: '85365099', productName: 'Công tắc hành trình', dimensions: 'xem ảnh', attributes: { dienAp: 'liên hệ', dongDien: 'liên hệ' } },
      { hsCode: '96170010', productName: 'Phích giữ nhiệt', attributes: { mauSac: 'theo hợp đồng' } }];
    for (const b of catalogue) { const [cu, sau] = await thieu(b); check(`#2956 CA NGƯỢC: ${b.hsCode || van.hsCode} khai toàn chữ không có giá trị thì không lên điểm`, sau.cau !== cu.cau && sau.diem === cu.diem && sau.j.compliance.passesCustomsAudit === cu.j.compliance.passesCustomsAudit && sau.j.compliance.missingRequired.join() === cu.j.compliance.missingRequired.join(), JSON.stringify([sau.cau, cu.diem, sau.diem])); }
    const [, uuTien] = await thieu({ hsCode: '85365099', productName: 'Công tắc hành trình 10A 250VAC dùng cho máy cắt giấy tự động, vỏ nhựa chịu nhiệt, có đèn báo trạng thái', dimensions: '74x42x40mm', attributes: { dongDien: '10A', dienAp: '250VAC' } });
    check('#2956 kích thước đang thiếu vào câu trước, không bị thông số bộ chấm đã đọc được đẩy ra', uuTien.cau.includes('; Kích thước: 74x42x40mm') && uuTien.bao.length === 1 && !uuTien.ma.includes('MISSING_DIMENSIONS'), JSON.stringify([uuTien.cau, uuTien.bao]));
    const [cu4, sau4] = await thieu({ manufacturer: '3M' });
    check('#2956 CA NGƯỢC: "NSX: 3M" không được chấm là kích thước', /; NSX: 3M;/.test(sau4.cau) && sau4.diem === cu4.diem && sau4.ma.includes('MISSING_DIMENSIONS'), JSON.stringify([cu4.diem, sau4.diem]));
    const [cu5, sau5] = await thieu({ customerDescription: 'van dùng điện 24VDC', dimensions: '80x50mm' });
    check('#2956 chấm trên câu đã chèn vẫn đọc mô tả của khách như trước', !cu5.ma.includes('RECOMMENDED_VOLTAGE') && !sau5.ma.includes('RECOMMENDED_VOLTAGE') && sau5.diem > cu5.diem, JSON.stringify([cu5.ma, sau5.ma]));
    const [cu6, sau6] = await thieu({ hsCode: '85044090', productName: 'Bộ sạc', attributes: { dienApRa: '5V 2A' } });
    check('#2956 số đo thật vẫn được chấm dù bộ đọc không nhận ra tên trường của nó', sau6.cau.includes('5V 2A') && cu6.ma.includes('MISSING_SPEC') && !sau6.ma.includes('MISSING_SPEC'), JSON.stringify([sau6.cau, cu6.ma, sau6.ma]));
    const daGhi = await thu({ attributes: { khoiLuong: '250g', baoHanh: '12 tháng' } }, { ...aiHop, thongSoKyThuat: ['khối lượng 250g', 'bảo hành 12 tháng'] });
    check('#2956 CA NGƯỢC: khoá lạ mà câu đã có giá trị thì không báo', daGhi.them === '' && !daGhi.bao.length, JSON.stringify(daGhi.bao));
    const [cu3, sau3] = await thieu({ productName: 'Van điện từ khí nén dùng cho dây chuyền đóng gói thực phẩm tự động của nhà máy, thân nhôm đúc sơn tĩnh điện, cuộn dây bọc nhựa chịu nhiệt, có đèn báo và nút nhấn tay', dimensions: '120x60x40mm' });
    check('#2956 CA NGƯỢC: kích thước không vừa câu thì vẫn báo thiếu, điểm như cũ', sau3.cau === cu3.cau && sau3.bao.length === 1 && sau3.ma.includes('MISSING_DIMENSIONS') && sau3.diem === cu3.diem, JSON.stringify([sau3.cau.length, sau3.ma]));

    const kiem = await chay(describeProduct, { ...van, ...haiO, validateOnly: true, declaration: aiVan }, aiVan);
    check('#2956 CA NGƯỢC: chỉ kiểm bản khai có sẵn thì không nối', !/SMC|20x15/.test(kiem.du), kiem.du);

    const cau5000 = Array.from({ length: 5000 }, (_, i) => `mục ${i}: ${i} mm loại ${i}`).join('; ');
    const cauMay = { text: 'Van; mới', fullText: cau5000, maxLength: 200 };
    const nang = { ...haiO, attributes: Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [i < 40 ? `K${i}${'ab, '.repeat(10000)}` : `mục ${i}`, `${i} mm loại ${i}`])) };
    // Lấy lần nhanh nhất trong năm lần: đo phép nối, không đo máy đang bận.
    let nhanh = Infinity; let kq;
    for (let i = 0; i < 5; i += 1) { const t = performance.now(); kq = chenDieuKhachKhai(cauMay, { declaration: { tinhTrang: 'Đã qua sử dụng' }, body: nang, hsCode: van.hsCode, thieu: [] }); nhanh = Math.min(nhanh, performance.now() - t); }
    check('#2956 bước nối: 5.000 thuộc tính, 40 khoá dài 40.000 ký tự, câu 5.000 mục, không phình thời gian (dưới 1 giây); câu không có đuôi thì mẩu nằm cuối', nhanh < 1000 && kq.composed.fullText === `${cau5000}; Kích thước: 20x15x10cm; NSX: SMC`, `${nhanh.toFixed(1)} ms`);
    // Nơi in cho người đọc nói mã 28012000 (iot) là "cần chuyên viên kiểm"; lời nhắc AI giữ cờ và mức trong máy (#3229).
    const { nhac: nhacIot } = await chay(describeProduct, { hsCode: '28012000', productName: 'Iot công nghiệp' }, { tenHang: 'Iot công nghiệp' });
    check('#3229 lời nhắc /api/describe của 28012000 giữ mức trong máy: requiresLicense true, severity HIGH', /"requiresLicense":\s*true/.test(nhacIot) && /"severity":\s*"HIGH"/.test(nhacIot), nhacIot.match(/"(?:requires\w+|severity)":[^,]*/g));
    // #2957: cỡ ren PT1/4/G1/4 không phải modelNumber; ren 1/4" giữ nguyên "1/4\"" trong dimensions, không cắt thành "4\"".
    const ren2957 = await chay(describeProduct, { hsCode: '73079990', productName: 'Chạc chia 3 khí nén bằng sắt đã ren 1/4" (PT1/4/G1/4)' }, { tenHang: 'Chạc chia 3 khí nén bằng sắt đã ren 1/4"', loaiHang: 'Chạc chia 3 khí nén' });
    check('#2957 cỡ ren PT1/4/G1/4 không chui vào modelNumber; dimensions giữ "1/4\\"" thay vì "4\\""',
      !ren2957.j.declaration.chapterSpecific?.modelNumber && ren2957.j.declaration.chapterSpecific?.dimensions === '1/4"',
      JSON.stringify(ren2957.j.declaration.chapterSpecific));
  } finally {
    llmTier.callLLMJson = goc;
  }
}

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
