#!/usr/bin/env node
// Test #3233 / #3231 muc 2 (G6): /api/identify loc truong da co, doi chieu chuong phap ly tu bieu thue,
// khong doi power/voltage/frequency cho bo phan co khi thu dong, va gan whereToFind theo chuong.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const llmTier = require('../lib/llm-tier.js');
const { daCoTruongTrongMoTa } = require('../lib/declaration-fields.js');

let nextJson = null;
const calls = [];
llmTier.callLLMJson = async (system, user) => {
  calls.push({ system: String(system), user: String(user) });
  return { json: nextJson, provider: 'stub', model: 'stub' };
};

const { identify } = require('../lib/identify.js');
const FETCH_404 = async () => ({ ok: false, status: 404, arrayBuffer: async () => Buffer.from('') });

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra ? ` -- ${extra}` : ''}`);
  }
}

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const RE_FORBIDDEN_HS = /"hs"|\bhsCode\b/;
const RE_NAMEPLATE = /tem nhãn thiết bị|nameplate/i;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);

async function run(input, llm) {
  nextJson = llm;
  return identify(input, { fetchImpl: FETCH_404 });
}

// 1. Ham thuan daCoTruongTrongMoTa tren tenHang + moTa + model + specs
{
  const s1 = daCoTruongTrongMoTa(
    ['upperMaterial', 'soleMaterial', 'targetGroup'],
    { tenHang: 'Giày thể thao nam, đế cao su, mũ vải dệt lưới' },
  );
  check(
    'daCoTruongTrongMoTa: nhan dien du 3 truong giay tu tenHang',
    s1.has('upperMaterial') && s1.has('soleMaterial') && s1.has('targetGroup'),
    JSON.stringify([...s1]),
  );

  const s2 = daCoTruongTrongMoTa(
    ['upperMaterial', 'soleMaterial', 'targetGroup'],
    { tenHang: 'Giày thể thao', moTa: 'dành cho nam, đế EVA, mũ vải lưới' },
  );
  check(
    'daCoTruongTrongMoTa: nhan dien du 3 truong khi du kien nam trong moTa',
    s2.has('upperMaterial') && s2.has('soleMaterial') && s2.has('targetGroup'),
    JSON.stringify([...s2]),
  );

  const s3 = daCoTruongTrongMoTa(
    ['modelNumber', 'power', 'voltage'],
    { tenHang: 'Động cơ điện', model: 'YC8024', specs: '220V 750W' },
  );
  check(
    'daCoTruongTrongMoTa: nhan dien modelNumber/power/voltage tu model + specs',
    s3.has('modelNumber') && s3.has('power') && s3.has('voltage'),
    JSON.stringify([...s3]),
  );
}

// 2. Giay du 3 du kien -> chuong 64, 0 cau hoi, thieuTruong rong
{
  const r = await run(
    { tenHang: 'Giày thể thao nam, đế cao su, mũ vải dệt lưới' },
    { chuong: '64', truong: {}, nguon: [] },
  );
  check(
    'giay du 3 du kien -> chuong 64, questions rong, thieuTruong rong',
    r.frame?.chuong === '64' && r.questions.length === 0 && r.thieuTruong.length === 0 && r.canCuCauHoi === 'khong-hoi',
    JSON.stringify([r.frame?.chuong, r.questions, r.thieuTruong, r.canCuCauHoi]),
  );
  check('giay du: khong ro ma hs/hsCode', !RE_FORBIDDEN_HS.test(JSON.stringify(r)));
}

// 3. Giay thieu du kien -> khong hoi targetGroup, chi hoi upperMaterial + soleMaterial, whereToFind la tem hop giay
{
  const r = await run(
    { tenHang: 'Giày thể thao nam' },
    { chuong: '64', truong: {}, nguon: [] },
  );
  const qKeys = r.questions.map((q) => q.key).sort().join(',');
  check(
    'giay thieu du kien: khong hoi targetGroup, chi hoi upperMaterial va soleMaterial',
    r.frame?.chuong === '64' && qKeys === 'soleMaterial,upperMaterial' && !r.thieuTruong.includes('targetGroup'),
    JSON.stringify([qKeys, r.thieuTruong]),
  );
  check(
    'giay thieu du kien: whereToFind chi dan tem hop/nhan giay, KHONG co nameplate/tem nhan thiet bi',
    r.questions.every((q) => /hộp giày|lưỡi gà/i.test(q.whereToFind || '') && !RE_NAMEPLATE.test(q.whereToFind || '')),
    JSON.stringify(r.questions.map((q) => q.whereToFind)),
  );
  check('giay thieu: khong ro ma hs/hsCode', !RE_FORBIDDEN_HS.test(JSON.stringify(r)));
}

// 4. Bep han MIG (LLM tra nham chuong 84) -> hieu chinh ve chuong 85 tu data/tax.json, khong doi power/voltage/frequency
{
  const r = await run(
    { tenHang: 'Bép hàn bằng đồng đỏ dùng cho súng hàn MIG/MAG (bộ phận của máy hàn hồ quang kim loại trong môi trường khí bảo vệ)' },
    {
      chuong: '84',
      truong: {
        machineFunction: 'bép hàn cho súng hàn MIG/MAG',
        nguyenLyHoatDong: 'dẫn điện và định hướng dây hàn',
        chucNangChinh: 'dẫn dòng hàn vào dây hàn',
      },
      nguon: [],
    },
  );
  check(
    'bep han MIG: LLM tra nham 84 -> hieu chinh tat dinh ve chuong 85',
    r.frame?.chuong === '85',
    JSON.stringify([r.frame?.chuong, r.questions]),
  );
  check(
    'bep han MIG: khong hoi power/voltage/frequency cho bo phan co khi thu dong',
    !r.questions.some((q) => ['power', 'voltage', 'frequency'].includes(q.key)) &&
      !r.thieuTruong.some((k) => ['power', 'voltage', 'frequency'].includes(k)),
    JSON.stringify([r.questions, r.thieuTruong]),
  );
  check('bep han MIG: khong ro ma hs/hsCode', !RE_FORBIDDEN_HS.test(JSON.stringify(r)));

  // Bo phan thu dong khi con thieu nguyenLyHoatDong -> whereToFind chi dan catalogue phu tung (khong nameplate)
  const rPart = await run(
    { tenHang: 'Bép hàn bằng đồng đỏ dùng cho súng hàn MIG/MAG (bộ phận của máy hàn hồ quang kim loại trong môi trường khí bảo vệ)' },
    { chuong: '84', truong: {}, nguon: [] },
  );
  check(
    'bep han MIG thieu truong dinh danh: whereToFind la catalogue phu tung, KHONG co nameplate/tem nhan thiet bi',
    rPart.frame?.chuong === '85' &&
      rPart.questions.length > 0 &&
      !rPart.questions.some((q) => ['power', 'voltage', 'frequency'].includes(q.key)) &&
      rPart.questions.every((q) => /catalogue phụ tùng|bản vẽ kỹ thuật/i.test(q.whereToFind || '') && !RE_NAMEPLATE.test(q.whereToFind || '')),
    JSON.stringify(rPart.questions),
  );
}

// 5. Ca nguoc bat buoc: may nguyen chiec / cam bien van hoi power va co whereToFind nameplate/datasheet
{
  const rHan = await run(
    { tenHang: 'Máy hàn hồ quang MIG 250' },
    { chuong: '85', truong: { nguyenLyHoatDong: 'hàn hồ quang dây nóng chảy', chucNangChinh: 'hàn kim loại' }, nguon: [] },
  );
  const qPowerHan = rHan.questions.find((q) => q.key === 'power');
  check(
    'ca nguoc: May han ho quang MIG 250 van hoi power va whereToFind co nameplate/datasheet',
    rHan.frame?.chuong === '85' && Boolean(qPowerHan) && /nameplate/i.test(qPowerHan.whereToFind || '') && /datasheet/i.test(qPowerHan.whereToFind || ''),
    JSON.stringify(rHan.questions),
  );

  const rNen = await run(
    { tenHang: 'Máy nén khí trục vít Atlas Copco GA22' },
    { chuong: '84', truong: { machineFunction: 'máy nén khí trục vít', nguyenLyHoatDong: 'nén khí trục vít', chucNangChinh: 'cấp khí nén' }, nguon: [] },
  );
  check(
    'ca nguoc: May nen khi truc vit Atlas Copco GA22 van hoi power',
    rNen.frame?.chuong === '84' && rNen.questions.some((q) => q.key === 'power'),
    JSON.stringify(rNen.questions),
  );

  const rCamBien = await run(
    { tenHang: 'Cảm biến tiệm cận từ Omron E2E-X5ME1', model: 'E2E-X5ME1' },
    { chuong: '85', truong: { nguyenLyHoatDong: 'cảm ứng từ', chucNangChinh: 'phát hiện vật kim loại' }, nguon: [] },
  );
  check(
    'ca nguoc: Cam bien tiem can tu Omron E2E-X5ME1 (LLM bo trong power) van hoi power',
    rCamBien.frame?.chuong === '85' && rCamBien.questions.some((q) => q.key === 'power'),
    JSON.stringify(rCamBien.questions),
  );

  const rMayAo = await run(
    { tenHang: 'Máy dập nút áo sơ mi quần jeans' },
    { chuong: '84', truong: { machineFunction: 'máy dập nút', nguyenLyHoatDong: 'ép cơ khí', chucNangChinh: 'gắn nút áo' }, nguon: [] },
  );
  check(
    'ca nguoc P1: May dap nut ao so mi quan jeans giu nguyen chuong 84 (khong lat sang 62)',
    rMayAo.frame?.chuong === '84' && rMayAo.questions.some((q) => q.key === 'power'),
    JSON.stringify([rMayAo.frame?.chuong, rMayAo.questions]),
  );

  const rNguon24 = await run(
    { tenHang: 'Nguồn xung 24VDC dùng cho máy in' },
    { chuong: '85', truong: { nguyenLyHoatDong: 'chỉnh lưu xung', chucNangChinh: 'cấp nguồn DC' }, nguon: [] },
  );
  check(
    'ca nguoc P1: Nguon xung 24VDC dung cho may in van hoi power (khong coi la bo phan thu dong)',
    rNguon24.frame?.chuong === '85' && rNguon24.questions.some((q) => q.key === 'power') && !rNguon24.questions.some((q) => q.key === 'voltage'),
    JSON.stringify(rNguon24.questions),
  );

  const rNguonKhongSo = await run(
    { tenHang: 'Nguồn xung dùng cho đầu đọc thẻ' },
    { chuong: '85', truong: { nguyenLyHoatDong: 'chỉnh lưu xung', chucNangChinh: 'cấp nguồn DC' }, nguon: [] },
  );
  check(
    'ca nguoc P1: Nguon xung dung cho dau doc the van hoi ca power va voltage',
    rNguonKhongSo.frame?.chuong === '85' && rNguonKhongSo.questions.some((q) => q.key === 'power') && rNguonKhongSo.questions.some((q) => q.key === 'voltage'),
    JSON.stringify(rNguonKhongSo.questions),
  );
}

// 6. whereToFind cho cac nhom chuong phi thiet bi (det may, hoa chat/nhua, kim loai/noi that)
{
  const rDet = await run({ tenHang: 'Áo khoác nam' }, { chuong: '61', truong: {}, nguon: [] });
  const rNhua = await run({ tenHang: 'Sản phẩm nhựa' }, { chuong: '39', truong: {}, nguon: [] });
  const rThep = await run({ tenHang: 'Thanh thép' }, { chuong: '73', truong: {}, nguon: [] });
  const rNoiThat = await run({ tenHang: 'Kệ trưng bày' }, { chuong: '94', truong: {}, nguon: [] });
  check(
    'whereToFind chuong 61 (det may) chi dan nhan thanh phan vai, khong co nameplate',
    rDet.questions.length > 0 && rDet.questions.every((q) => /care label|thành phần vải/i.test(q.whereToFind || '') && !RE_NAMEPLATE.test(q.whereToFind || '')),
    JSON.stringify(rDet.questions),
  );
  check(
    'whereToFind chuong 39 (nhua) chi dan MSDS/COA/nhan bao bi, khong co nameplate',
    rNhua.questions.length > 0 && rNhua.questions.every((q) => /MSDS|COA/i.test(q.whereToFind || '') && !RE_NAMEPLATE.test(q.whereToFind || '')),
    JSON.stringify(rNhua.questions),
  );
  check(
    'whereToFind chuong 73 va 94 (kim loai/noi that) chi dan ban ve/catalogue quy cach, khong co nameplate',
    [...rThep.questions, ...rNoiThat.questions].every((q) => /Bản vẽ kỹ thuật|catalogue quy cách/i.test(q.whereToFind || '') && !RE_NAMEPLATE.test(q.whereToFind || '')),
    JSON.stringify([...rThep.questions, ...rNoiThat.questions].map((q) => q.whereToFind)),
  );
  check(
    'khong ro hs/hsCode trong bat ky chuoi whereToFind nao',
    ![...rDet.questions, ...rNhua.questions, ...rThep.questions, ...rNoiThat.questions].some((q) => RE_FORBIDDEN_HS.test(JSON.stringify(q))),
  );
}

// 7. Bat bien L1: SYSTEM + userPrompt gui toi callLLMJson khong doi tung byte so voi origin/main
{
  const srcCurr = fs.readFileSync(new URL('../lib/identify.js', import.meta.url), 'utf8');
  const srcDecl = fs.readFileSync(new URL('../lib/declaration-fields.js', import.meta.url), 'utf8');
  const srcTest = fs.readFileSync(new URL(import.meta.url), 'utf8');

  check(
    'lib/identify.js KHONG chua searchCandidates hay search-utils (ke ca trong comment)',
    !/searchCandidates|search-utils/.test(srcCurr),
  );
  check(
    'khong co ky tu ASCII phan tram trong lib/identify.js, lib/declaration-fields.js va test moi',
    !srcCurr.includes(KY_TU_PHAN_TRAM) && !srcDecl.includes(KY_TU_PHAN_TRAM) && !srcTest.includes(KY_TU_PHAN_TRAM),
  );

  // So sanh SHA-256 SYSTEM prompt voi ban goc tren origin/main (khi git co san)
  const reSys = /const SYSTEM = \x60([\s\S]*?)\x60;/;
  const mCurr = srcCurr.match(reSys);
  const shaExpected = '57ae0890a91e8c5dc3ab6f3834067424086f15f50d561dd9be48c045c05d4573';
  let originMatches = true;
  try {
    const srcOrig = execSync('git show origin/main:lib/identify.js', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const mOrig = srcOrig.match(reSys);
    originMatches = Boolean(mOrig && mCurr && mOrig[1] === mCurr[1]);
    const callRe = /await callLLMJson\(([^;]+)\);/;
    const cOrig = srcOrig.match(callRe);
    const cCurr = srcCurr.match(callRe);
    originMatches = originMatches && Boolean(cOrig && cCurr && cOrig[1] === cCurr[1]);
  } catch { /* CI shallow clone khong co origin/main thi van khoa bang SHA-256 */ }
  check(
    'bat bien L1: SYSTEM prompt va doi so callLLMJson khop tung byte voi origin/main',
    Boolean(mCurr) && sha256(mCurr[1]) === shaExpected && originMatches,
    mCurr ? sha256(mCurr[1]) : 'MISSING',
  );

  // Kiem userPrompt thuc te cua callLLMJson cho 1 ca chuan
  const lastCall = calls.at(-1);
  check(
    'bat bien L1: userPrompt dung khuon hoSo + KHUNG UNG VIEN (khong chen truong moi)',
    Boolean(lastCall && lastCall.user.startsWith('Tên hàng: ') && lastCall.user.includes('\n\nKHUNG ỨNG VIÊN (dùng key đúng, được đổi chương nếu sai):\n')),
    lastCall?.user?.slice(0, 120),
  );
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
