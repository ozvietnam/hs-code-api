#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2801 — 5 ca ERP thật bị hỏi câu làm rõ lạc đề khi dừng ở phân nhóm 6 số:
 *   1) 442199 (dụng cụ gỗ làm ấm tử sa) không còn hỏi "Van/thiết bị được điều khiển thế nào…"
 *      (cùng 7 phân nhóm song sinh "Quạt và màn che kéo bằng tay" và 96039020).
 *   2) 847170 (DELL SSD 800GB SAS) không còn hỏi CPU, RAM (override cấp 6 số theo mẫu OZV-1617).
 *   3) 847180 (card PCIe nối tiếp RS232) không còn hỏi CPU, RAM, ổ cứng (cùng 847160, 847190).
 *   4) 401693 (bọc ngón tay silicon) không còn hỏi "Dây/cáp có lớp cách điện không…" (cùng 981811).
 *   5) 950300 (súng đồ chơi / mô hình xe 1/32) không còn hỏi "Hàng có bánh xe…" và không chứa
 *      ví dụ lạc nhóm "khóa cửa / đèn pha / rơ le".
 *
 * Ca đối chứng dương: 848180 (van) vẫn hỏi cachDieuKhien; 847130/847141/847150 (máy tính)
 * vẫn đòi CPU/RAM; override 8 số 8471xxxx giữ nguyên source === 'hs'.
 *
 * Không gọi mạng/LLM.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

process.env.HS_HOI_THEO_SO_TAY = 'on';
const hoi = require(join(ROOT, 'lib/hoi-theo-so-tay.js'));
const { cauHoiSoTay } = require(join(ROOT, 'lib/so-tay-cau-hoi.js'));
const { chotDong8 } = require(join(ROOT, 'lib/so-tay-gates.js'));
const { declarationFields, missingStructured } = require(join(ROOT, 'lib/declaration-fields.js'));
const { getDeclarationFieldSpec } = require(join(ROOT, 'lib/compliance-data.js'));

let pass = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra === undefined ? '' : ` — ${JSON.stringify(extra).slice(0, 360)}`}`);
  }
};

function chayApDung(hs6, tenHang) {
  const ms = missingStructured(hs6, { specs: tenHang });
  const fakeOut = {
    status: 'NEED_FACTS',
    results: [{ hs: hs6, duKien: true }],
    missingStructured: ms,
    missing: [],
    nextAction: { type: 'ASK_USER', questions: [{ questionVi: 'Câu LLM cũ — phải được xử lý' }] },
    dossier: {
      product: { nameVi: tenHang },
      hypotheses: [{ heading4: hs6.slice(0, 4), subheading6: hs6 }],
      alternatives: [],
      conditions: [],
    },
  };
  return hoi.apDung(fakeOut, { rawAttrs: { tenHang } });
}

console.log('1. Ca 1 (#2801): 442199 dụng cụ gỗ tử sa & 8 phân nhóm ngoài van không hỏi cachDieuKhien');
{
  const desc = '宜兴紫砂工具 木鸡蛋 (dụng cụ gỗ làm ấm tử sa)';
  const res = chayApDung('442199', desc);
  const qs = res.nextAction?.questions || [];
  const blob = qs.map((q) => q.questionVi || '').join('\n');
  check('442199: không hỏi "Van/thiết bị được điều khiển thế nào"', !/van\s*\/\s*thiết bị được điều khiển|điều khiển thế nào/i.test(blob), qs);
  check('442199: không có khoá cachDieuKhien trong câu hỏi', !qs.some((q) => q.khoa === 'cachDieuKhien'), qs);

  const nonValvePn6 = ['442199', '442191', '460192', '460193', '460194', '460199', '482390', '630790', '960390'];
  for (const pn6 of nonValvePn6) {
    const cd = chotDong8({ hs: pn6, productText: 'sản phẩm tiêu dùng phổ thông' });
    const hasKey = (cd?.missingFacts || []).some((m) => m.fact === 'cachDieuKhien');
    check(`${pn6}: chotDong8 không sinh missingFact cachDieuKhien`, !hasKey, cd?.missingFacts);
  }
}

console.log('2. Ca 2 & Ca 3 (#2801): override 6 số nhóm 8471 (847160, 847170, 847180, 847190)');
{
  // Ca 2: DELL SSD 800GB SAS (847170)
  const ssdDesc = 'DELL 固态硬盘 800GB SAS (ổ SSD)';
  const msSsd = missingStructured('847170', { specs: ssdDesc });
  const ssdKeys = msSsd.map((x) => x.key);
  check('847170 DELL SSD 800GB: không hỏi cpuModel / ramCapacity', !ssdKeys.includes('cpuModel') && !ssdKeys.includes('ramCapacity'), ssdKeys);
  check('847170 DELL SSD 800GB: đã có 800GB nên không hỏi lại storageCapacity', !ssdKeys.includes('storageCapacity'), ssdKeys);
  const apSsd = chayApDung('847170', ssdDesc);
  const ssdText = (apSsd.nextAction?.questions || []).map((q) => q.questionVi).join('\n');
  check('847170 apDung: không có câu hỏi CPU/RAM', !/\bCPU\b|\bRAM\b|Core i7|Ryzen/i.test(ssdText), ssdText);

  // Ca 3: PCI-E转8口RS232串口卡 (847180)
  const pcieDesc = 'PCI-E转8口RS232串口卡 (card cổng nối tiếp)';
  const msPcie = missingStructured('847180', { specs: pcieDesc });
  const pcieKeys = msPcie.map((x) => x.key);
  check('847180 card PCIe: không hỏi cpuModel / ramCapacity / storageCapacity',
    !['cpuModel', 'ramCapacity', 'storageCapacity'].some((k) => pcieKeys.includes(k)), pcieKeys);
  check('847180 card PCIe: hỏi machineFunction + modelNumber',
    pcieKeys.includes('machineFunction') && pcieKeys.includes('modelNumber'), pcieKeys);
  const apPcie = chayApDung('847180', pcieDesc);
  const pcieText = (apPcie.nextAction?.questions || []).map((q) => q.questionVi).join('\n');
  check('847180 apDung: không có câu hỏi CPU/RAM', !/\bCPU\b|\bRAM\b|Core i7|Ryzen/i.test(pcieText), pcieText);

  // Song sinh 847160 (bộ nhập/xuất) & 847190 (đầu đọc)
  for (const pn6 of ['847160', '847170', '847180', '847190']) {
    const spec = getDeclarationFieldSpec(`${pn6}00`);
    const req = (spec?.required || []).map((f) => f.key);
    check(`${pn6}: source === "hs6" và không đòi cpuModel/ramCapacity`,
      spec?.source === 'hs6' && !req.includes('cpuModel') && !req.includes('ramCapacity'),
      { source: spec?.source, req });
  }
}

console.log('3. Ca 4 (#2801): 401693 bọc ngón tay silicon & 981811 không hỏi dây/cáp cách điện');
{
  const desc = '硅胶吉他手指套 (bọc ngón tay silicon chơi guitar)';
  const res = chayApDung('401693', desc);
  const qs = res.nextAction?.questions || [];
  const blob = qs.map((q) => q.questionVi || '').join('\n');
  check('401693: không hỏi "Dây/cáp có lớp cách điện không"', !/dây\s*\/\s*cáp có lớp cách điện|dây trần/i.test(blob), qs);
  check('401693: không sinh khoá coCachDien', !qs.some((q) => q.khoa === 'coCachDien'), qs);

  for (const pn6 of ['401693', '981811']) {
    const cd = chotDong8({ hs: pn6, productText: 'vòng đệm silicon mềm' });
    check(`${pn6}: chotDong8 không sinh missingFact coCachDien`,
      !(cd?.missingFacts || []).some((m) => m.fact === 'coCachDien'), cd?.missingFacts);
  }
}

console.log('4. Ca 5 & ca phụ (#2801): 950300 súng đồ chơi & mô hình xe 1/32 không hỏi có bánh xe / khóa cửa');
{
  for (const desc of ['儿童软弹枪 (súng đồ chơi)', '车模 mô hình xe 1/32']) {
    const res = chayApDung('950300', desc);
    const qs = res.nextAction?.questions || [];
    const blob = qs.map((q) => q.questionVi || '').join('\n');
    check(`950300 "${desc}": không hỏi "Hàng có bánh xe"`, !/có bánh xe|để đẩy, kéo, lăn/i.test(blob), qs);
    check(`950300 "${desc}": không có khoá coBanh`, !qs.some((q) => q.khoa === 'coBanh'), qs);
    check(`950300 "${desc}": không chứa ví dụ lạc nhóm "khóa cửa / đèn pha / rơ le"`,
      !/khóa cửa|đèn pha|rơ le/i.test(blob), qs);
  }
  const cdToy = chotDong8({ hs: '950300', productText: 'súng đồ chơi bắn đạn xốp' });
  check('950300: chotDong8 không sinh missingFact coBanh',
    !(cdToy?.missingFacts || []).some((m) => m.fact === 'coBanh'), cdToy?.missingFacts);
}

console.log('5. Ca đối chứng dương (không hồi quy hành vi đúng)');
{
  // Máy tính 847130 / 847141 / 847150 và heading 8471 vẫn đòi CPU + RAM
  for (const code of ['847130', '847141', '847150']) {
    const ms = missingStructured(code, { specs: 'máy tính để bàn' });
    const ks = ms.map((x) => x.key);
    check(`đối chứng ${code}: vẫn đòi cpuModel và ramCapacity`, ks.includes('cpuModel') && ks.includes('ramCapacity'), ks);
  }
  const df8471 = declarationFields('8471');
  const dfReq = (df8471?.fields || []).filter((f) => f.required).map((f) => f.key);
  check('đối chứng heading 8471 (4 số): giữ nguyên khuôn máy tính (cpuModel, ramCapacity, storageCapacity, modelNumber)',
    df8471?.source === 'heading' && ['cpuModel', 'ramCapacity', 'storageCapacity', 'modelNumber'].every((k) => dfReq.includes(k)),
    { source: df8471?.source, dfReq });

  // Override 8 số vẫn giữ source === 'hs'
  for (const hs8 of ['84716030', '84717020', '84718010', '84719010']) {
    const spec = getDeclarationFieldSpec(hs8);
    check(`đối chứng ${hs8}: giữ nguyên override 8 số (source === "hs")`, spec?.source === 'hs', spec?.source);
  }

  // Nhóm van 848110 (van cổng điều khiển bằng tay) vẫn giữ khoá cachDieuKhien bình thường
  const cdVan = chotDong8({ hs: '848110', productText: 'van cổng đường kính trong 100mm bằng gang' });
  check('đối chứng 848110 (van thật): vẫn giữ khoá cachDieuKhien khi cần',
    (cdVan?.missingFacts || []).some((m) => m.fact === 'cachDieuKhien'),
    { missing: cdVan?.missingFacts });

  // Mô tả khớp nguyên văn dòng 44219970 / 40169310 / 95030010 vẫn đánh giá đúng không lỗi
  const cdManChe = chotDong8({ hs: '442199', productText: 'màn che kéo bằng tay bằng gỗ' });
  check('đối chứng 44219970: "màn che kéo bằng tay bằng gỗ" không lỗi và không còn đòi cachDieuKhien',
    cdManChe && !(cdManChe.missingFacts || []).some((m) => m.fact === 'cachDieuKhien'), cdManChe);
  const cdTu = chotDong8({ hs: '401693', productText: 'vòng đệm cao su dùng để cách điện cho các chân tụ điện' });
  check('đối chứng 40169310: "cách điện cho các chân tụ điện" không lỗi và không còn đòi coCachDien',
    cdTu && !(cdTu.missingFacts || []).some((m) => m.fact === 'coCachDien'), cdTu);
  const cdXe = chotDong8({ hs: '950300', productText: 'xe đạp ba bánh trẻ em' });
  check('đối chứng 95030010: "xe đạp ba bánh trẻ em" không lỗi và không còn đòi coBanh',
    cdXe && !(cdXe.missingFacts || []).some((m) => m.fact === 'coBanh'), cdXe);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
