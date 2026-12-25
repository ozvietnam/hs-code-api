#!/usr/bin/env node
// Test #3233 / #3231 muc 2 (G6): /api/identify loc truong da co, giu nguyen chuong LLM (khong lat chuong L3),
// siet laBoPhanThuDong, sua loc truong (phu dinh, so+don vi, Viet Nam, in), chan ReDoS 40.000 chu so,
// va gan whereToFind theo chuong.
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

  // 3 loi loc mat cau can hoi (gd-hs-code-api #3254)
  const sChuaRo = daCoTruongTrongMoTa(
    ['power', 'voltage', 'frequency'],
    { tenHang: 'Bếp hồng ngoại đôi, chưa rõ công suất, chưa rõ điện áp' },
  );
  check(
    'loi A: "Bep hong ngoai doi, chua ro cong suat, chua ro dien ap" -> giu ca power va voltage',
    !sChuaRo.has('power') && !sChuaRo.has('voltage'),
    JSON.stringify([...sChuaRo]),
  );

  const sChuaRoGiay = daCoTruongTrongMoTa(
    ['upperMaterial', 'soleMaterial'],
    { tenHang: 'Giày thể thao, chưa rõ mũ giày, đế cao su' },
  );
  check(
    'loi A (phi so): "Giay the thao, chua ro mu giay, de cao su" -> giu upperMaterial, loc soleMaterial',
    !sChuaRoGiay.has('upperMaterial') && sChuaRoGiay.has('soleMaterial'),
    JSON.stringify([...sChuaRoGiay]),
  );

  const sChuTran = daCoTruongTrongMoTa(
    ['power', 'voltage', 'frequency', 'flowRate', 'pressureRating', 'rpm'],
    { tenHang: 'Bếp điện, công suất lớn, điện áp cao, tần số ổn định, lưu lượng mạnh, áp suất cao, vòng/phút cao' },
  );
  check(
    'loi B: dai luong vat ly chi co chu tran (khong co so+don vi) -> KHONG danh dau da co',
    sChuTran.size === 0,
    JSON.stringify([...sChuTran]),
  );

  const sVietNam = daCoTruongTrongMoTa(
    ['targetGroup', 'fiberContent'],
    { tenHang: 'Áo thun cotton, may tại Việt Nam' },
  );
  check(
    'loi C1: "Ao thun cotton, may tai Viet Nam" -> van hoi targetGroup',
    !sVietNam.has('targetGroup'),
    JSON.stringify([...sVietNam]),
  );

  const sAoNamVietNam = daCoTruongTrongMoTa(
    ['targetGroup'],
    { tenHang: 'Áo thun nam cotton, may tại Việt Nam' },
  );
  check(
    'loi C1 (nguoc): "Ao thun nam cotton, may tai Viet Nam" -> van nhan dien targetGroup',
    sAoNamVietNam.has('targetGroup'),
    JSON.stringify([...sAoNamVietNam]),
  );

  const sInSai = daCoTruongTrongMoTa(
    ['machineFunction'],
    { tenHang: 'Linh kiện bình tính' },
  );
  const sInDung = daCoTruongTrongMoTa(
    ['machineFunction'],
    { tenHang: 'Máy in laser' },
  );
  check(
    'loi C2: "Linh kien binh tinh" KHONG dinh "in" cua machineFunction; "May in laser" van khop',
    !sInSai.has('machineFunction') && sInDung.has('machineFunction'),
    JSON.stringify({ sInSai: [...sInSai], sInDung: [...sInDung] }),
  );

  // Chan cham / ReDoS 40.000 chu so lien nhau
  const t0 = Date.now();
  const s40k = daCoTruongTrongMoTa(
    ['power', 'voltage', 'frequency', 'machineFunction', 'modelNumber', 'dimensions', 'screenSize'],
    { tenHang: 'Máy đóng gói', moTa: '9'.repeat(40000) },
  );
  const dt40k = Date.now() - t0;
  console.log(`INFO daCoTruongTrongMoTa 40000 digits: ${dt40k} ms`);
  check(
    'hieu nang ReDoS: moTa 40000 chu so chay < 100 ms (khong dinh power/voltage/screenSize)',
    dt40k < 100 && !s40k.has('power') && !s40k.has('voltage') && !s40k.has('screenSize'),
    `${dt40k} ms ${JSON.stringify([...s40k])}`,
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

// 4. Khong tu lat chuong (bo han hieuChinhChuongPhapLy / chiMucPhapLy)
{
  const caGiuChuong = [
    ['Cầu chì ống thủy tinh', '85'],
    ['Bộ vi xử lý máy tính', '85'],
    ['Cáp ắc quy xe cơ giới', '85'],
    ['Phụ tùng máy chế biến gỗ/nhựa cứng', '84'],
  ];
  for (const [tenHang, ch] of caGiuChuong) {
    const r = await run({ tenHang }, { chuong: ch, truong: {}, nguon: [] });
    check(
      `khong lat chuong: "${tenHang}" giu nguyen chuong ${ch}`,
      r.frame?.chuong === ch && !RE_FORBIDDEN_HS.test(JSON.stringify(r)),
      JSON.stringify(r.frame?.chuong),
    );
  }
}

// 4b. Bo phan thu dong that (tenHang mo dau bang "Bo phan" / "Phu tung" / "Chi tiet", khong so dien)
{
  const rPart = await run(
    { tenHang: 'Bộ phận máy hàn hồ quang MIG/MAG' },
    { chuong: '85', truong: {}, nguon: [] },
  );
  check(
    'bo phan that: "Bo phan may han ho quang MIG/MAG" -> bo power/voltage/frequency va whereToFind la catalogue phu tung',
    rPart.frame?.chuong === '85' &&
      rPart.questions.length > 0 &&
      !rPart.questions.some((q) => ['power', 'voltage', 'frequency'].includes(q.key)) &&
      !rPart.thieuTruong.some((k) => ['power', 'voltage', 'frequency'].includes(k)) &&
      rPart.questions.every((q) => /catalogue phụ tùng|bản vẽ kỹ thuật/i.test(q.whereToFind || '') && !RE_NAMEPLATE.test(q.whereToFind || '')),
    JSON.stringify([rPart.questions, rPart.thieuTruong]),
  );

  // Ca nguoc cua bo phan: tenHang mo dau "Bo phan" nhung moTa co 24VDC -> khong coi la thu dong
  const rPartDien = await run(
    { tenHang: 'Bộ phận cấp nguồn cho máy hàn MIG/MAG', moTa: 'nguồn phụ 24VDC' },
    { chuong: '85', truong: { nguyenLyHoatDong: 'biến đổi điện', chucNangChinh: 'cấp nguồn phụ' }, nguon: [] },
  );
  check(
    'bo phan co dai luong dien (24VDC) trong moTa -> khong coi la thu dong, van hoi power',
    rPartDien.questions.some((q) => q.key === 'power'),
    JSON.stringify(rPartDien.questions),
  );
}

// 4c. 4 ca gd-hs-code-api cho laBoPhanThuDong: deu PHAI giu nguyen cau hoi power/voltage
{
  const caPhaiHoi = [
    { tenHang: 'Bộ sạc dùng cho máy tính xách tay' },
    { tenHang: 'Pin sạc dùng cho máy khoan cầm tay' },
    { tenHang: 'Aptomat dùng cho máy bơm nước' },
    { tenHang: 'Ấm đun nước siêu tốc', moTa: 'Xem chi tiết thông số ở ảnh' },
  ];
  for (const input of caPhaiHoi) {
    const r = await run(
      input,
      { chuong: '85', truong: { nguyenLyHoatDong: 'hoạt động bằng điện', chucNangChinh: 'thiết bị điện' }, nguon: [] },
    );
    const qKeys = r.questions.map((q) => q.key);
    check(
      `gd-hs-code-api laBoPhanThuDong: "${input.tenHang}" van giu power va voltage`,
      r.frame?.chuong === '85' && qKeys.includes('power') && qKeys.includes('voltage'),
      JSON.stringify(r.questions),
    );
  }
}

// 4d. Kiem qua identify() cho 2 ca daCoTruongTrongMoTa: bep hong ngoai chua ro & ao thun Viet Nam
{
  const rBep = await run(
    { tenHang: 'Bếp hồng ngoại đôi, chưa rõ công suất, chưa rõ điện áp' },
    { chuong: '85', truong: { nguyenLyHoatDong: 'gia nhiệt hồng ngoại', chucNangChinh: 'đun nấu' }, nguon: [] },
  );
  const qBep = rBep.questions.map((q) => q.key);
  check(
    'identify() loi A: "Bep hong ngoai doi, chua ro cong suat, chua ro dien ap" giu ca power va voltage',
    qBep.includes('power') && qBep.includes('voltage'),
    JSON.stringify(rBep.questions),
  );

  const rAo = await run(
    { tenHang: 'Áo thun cotton, may tại Việt Nam' },
    { chuong: '61', truong: {}, nguon: [] },
  );
  const qAo = rAo.questions.map((q) => q.key);
  check(
    'identify() loi C1: "Ao thun cotton, may tai Viet Nam" van giu targetGroup',
    qAo.includes('targetGroup'),
    JSON.stringify(rAo.questions),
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

// Do tren may that 23/12/2026 qua cong cu dinh_danh_hang: loi ra cua LLM chep lai nguyen van. Khong tu khoa nao goi ra chuong nen
// may dua khung moi 84, 85; LLM giu nguyen khung do cho giay, tui, bu long, kem; va lay hieu cua san pham khac tren mang.
{
  const KHONG_PHAI_MAY = [
    ['Giày thể thao nam, mũ vải polyester, đế cao su', { chuong: '84', truong: { chucNangChinh: 'Giày thể thao dành cho nam', tenDongNghia: 'Giày thể thao nam', cauThanhModule: 'Mũ vải polyester và đế cao su' }, model: 'Không xác định từ hồ sơ', thuongHieu: 'Không xác định từ hồ sơ' }],
    ['Túi xách nữ da thật', { chuong: '84', truong: { tenDongNghia: 'Túi xách nữ cao cấp da thật' }, model: 'ET129', thuongHieu: 'ELLY' }],
    ['Bu lông lục giác thép M8x30 mạ kẽm', { chuong: '84', truong: { machineFunction: 'Lắp ráp nhẹ trong gia dụng và đồ gỗ công nghiệp', nguyenLyHoatDong: 'Vặn siết kết nối các bộ phận bằng ren', chucNangChinh: 'Dùng để lắp ráp và liên kết các bộ phận' }, model: 'M8x30' }],
    ['Kem chống nắng SPF50 tuýp 50ml', { chuong: '84', truong: {}, model: 'Valentine SPF 50', thuongHieu: 'Valentine' }],
    ['Cốc giữ nhiệt inox 304 500ml', { chuong: '84', truong: { machineFunction: 'Dùng để giữ nhiệt cho đồ uống', power: '0 W', nguyenLyHoatDong: 'Công nghệ hút chân không tạo khoảng chân không', chucNangChinh: 'Giữ nóng hoặc giữ lạnh đồ uống' }, model: 'EL0918', thuongHieu: 'Elmich' }],
  ];
  for (const [ten, llm] of KHONG_PHAI_MAY) {
    const r = await run({ tenHang: ten }, llm);
    check(`${ten}: khong ghi chuong may, khong hoi cau cua may`, r.frame.chuong === null && r.questions.length === 0 && !('power' in r.frame.truong) && !('machineFunction' in r.frame.truong), JSON.stringify([r.frame, r.questions]));
    check(`${ten}: khong gan hieu khach khong noi`, !('thuongHieu' in r.frame), JSON.stringify(r.frame));
  }
  const buLong = await run({ tenHang: 'Bu lông lục giác thép M8x30 mạ kẽm' }, KHONG_PHAI_MAY[2][1]);
  check('model co trong ten hang thi giu (M8x30)', buLong.frame.model === 'M8x30');

  // #3233 (24/12): AI ghi rõ chương 29 (chưa có khung); chữ mô tả có "nguồn", "phân tích" nên không nhận ra bằng từ khoá.
  const hoaChat = await run({ tenHang: 'Acetone cyanohydrin' }, { chuong: '29', truong: { machineFunction: 'nguồn HCN để tổng hợp MMA', nguyenLyHoatDong: 'phân huỷ thành aceton và HCN' } });
  check('acetone cyanohydrin (AI ghi chuong 29): chua ro loai, khong muon khung may, khong hoi cong suat', hoaChat.frame.chuong === null && hoaChat.frame.titleVi === null && hoaChat.questions.length === 0 && hoaChat.frame.truong.chucNangChinh === 'nguồn HCN để tổng hợp MMA', JSON.stringify([hoaChat.frame, hoaChat.questions]));
  for (const chuong of ['8', 'Chương 85', '85']) {
    const r = await run({ tenHang: 'máy khoan pin cầm tay 20V' }, { chuong, truong: { machineFunction: 'khoan', powerRating: '500W' } });
    check(`may khoan, AI ghi chuong ${JSON.stringify(chuong)}: van nhan khung may nhu cu`, r.frame.chuong !== null && r.frame.titleVi !== null, JSON.stringify(r.frame));
  }

  const LA_MAY = [
    ['Robot hút bụi lau nhà', { chuong: '85', truong: { nguyenLyHoatDong: 'Sử dụng hệ thống cảm biến thông minh để tự động di chuyển', chucNangChinh: 'Tự động hút bụi và lau sàn nhà' } }],
    ['Loa bluetooth di động', { chuong: '85', truong: { nguyenLyHoatDong: 'chuyển tín hiệu điện thành âm thanh qua hệ thống loa', chucNangChinh: 'Phát nhạc không dây' } }],
  ];
  for (const [ten, llm] of LA_MAY) {
    const r = await run({ tenHang: ten }, llm);
    check(`ca nguoc, ${ten}: van chuong 85 va van hoi cong suat`, r.frame.chuong === '85' && r.questions.some((q) => q.key === 'power'), JSON.stringify([r.frame.chuong, r.thieuTruong]));
  }

  const BEP = { chuong: '85', truong: { nguyenLyHoatDong: 'Dẫn dây hàn và khí bảo vệ qua bếp hàn', chucNangChinh: 'Bộ phận dùng cho máy hàn MIG để hàn kim loại.' }, model: 'PANA 1.6' };
  const bep = await run({ tenHang: 'Bép hàn đồng cho mỏ hàn MIG' }, BEP);
  check('bep han: la bo phan theo chuc nang da dinh danh, khong hoi cong suat, dien ap', bep.questions.length === 0 && !('model' in bep.frame), JSON.stringify([bep.questions, bep.frame]));
  const motor = await run({ tenHang: 'Motor giảm tốc cho băng tải' }, { chuong: '85', truong: { nguyenLyHoatDong: 'Biến điện năng thành cơ năng', chucNangChinh: 'Bộ phận truyền động của băng tải' } });
  check('ca nguoc, motor: ten goi thang mon dien thi van hoi cong suat', motor.questions.some((q) => q.key === 'power'), JSON.stringify(motor.questions));

  const festo = await run({ tenHang: 'Xi lanh khí nén DSBC-32-100-PPVA-N3' }, { chuong: '84', truong: { nguyenLyHoatDong: 'Khí nén đẩy pít tông' }, model: 'DSBC-32-100-PPVA-N3', thuongHieu: 'Festo' });
  check('ca nguoc, khach cho model dai: hieu tra tu model do duoc giu', festo.frame.model === 'DSBC-32-100-PPVA-N3' && festo.frame.thuongHieu === 'Festo', JSON.stringify(festo.frame));
  const nhan = await run({ tenHang: 'Túi xách nữ', thuongHieu: 'Elly' }, { chuong: '84', truong: {}, thuongHieu: 'ELLY' });
  check('ca nguoc, khach noi hieu: giu hieu', nhan.frame.thuongHieu === 'ELLY');
}

// Soat doc lap cua mac-agy 23/12/2026 (#3276): may that ma ten khong trung tu khoa nao; hieu chuan hoa, khong dau, chu Han; so do giong hieu.
{
  const MAY_KHONG_TU_KHOA = [
    ['Quạt hút ly tâm công nghiệp YWF4E-400S', { power: '380 W' }],
    ['Lò hơi ống lửa công nghiệp 2 tấn/giờ', { power: '1500 kW' }],
    ['Trung tâm gia công CNC 3 trục Fanuc', { power: '11 kW' }],
    ['Industrial water chiller 10HP', { power: '7.5 kW' }],
  ];
  for (const [ten, truong] of MAY_KHONG_TU_KHOA) {
    const r = await run({ tenHang: ten }, { chuong: '84', truong });
    check(`${ten}: co cong suat thi van la may, giu cong suat va van hoi nguyen ly`, r.frame.chuong === '84' && r.frame.truong.power === truong.power && r.questions.length > 0, JSON.stringify([r.frame, r.questions.map((q) => q.key)]));
  }
  const { chuanDinhDanh } = require('../lib/ho-so/dinh-danh-san.js');
  const chuaBiet = await run({ tenHang: 'Túi xách nữ da thật' }, { chuong: '84', truong: { tenDongNghia: 'Túi xách nữ' } });
  const san = chuanDinhDanh(chuaBiet);
  check('chua biet chuong: chang sau van dung duoc dinh danh, khong goi AI lan hai', san !== null && san.frame.chuong === null && san.frame.truong.tenDongNghia === 'Túi xách nữ', JSON.stringify(san));
  check('chuong sai hinh van bi tu choi', chuanDinhDanh({ frame: { chuong: 'abc', truong: {} }, xacMinh: { muc: 'KHONG_NGUON', nguon: [] } }) === null && chuanDinhDanh({ frame: { truong: {} }, xacMinh: { muc: 'KHONG_NGUON', nguon: [] } }) === null);

  const GIU_HIEU = [
    [{ tenHang: 'Khởi động từ Siemens 3RT2' }, 'Siemens AG'],
    [{ tenHang: 'Khởi động từ 32A', thuongHieu: 'Mitsubishi' }, 'Mitsubishi Electric'],
    [{ tenHang: '正泰小型断路器 NXB63' }, 'CHINT'],
    [{ tenHang: 'Ong nhua PVC Binh Minh phi 90' }, 'Bình Minh'],
    [{ tenHang: 'Biến tần ＡＢＢ' }, 'ABB'],
    [{ tenHang: 'Băng keo 3M hai mặt' }, '3M'],
    [{ tenHang: 'tivi lg 55 inch' }, 'LG'],
    [{ tenHang: 'Máy in HP LaserJet' }, 'HP'],
  ];
  for (const [vao, hieu] of GIU_HIEU) {
    const r = await run(vao, { chuong: '85', truong: { nguyenLyHoatDong: 'x' }, thuongHieu: hieu });
    check(`${vao.tenHang}: giu hieu ${hieu}`, r.frame.thuongHieu === hieu, JSON.stringify(r.frame));
  }
  const BO_HIEU = [
    ['Cáp điện dài 3m lõi đồng', '3M'], ['Bơm chìm nước thải 2HP', 'HP'], ['Bơm chìm nước thải 2 HP', 'HP'], ['Bu lông thép M8x30', 'M8'],
    ['Ống nhựa PVC phi 90', 'Nhựa Tiền Phong'], ['女士真皮手袋', 'CHINT'], ['Quạt điện', 'Điện Quang'],
  ];
  for (const [ten, hieu] of BO_HIEU) {
    const r = await run({ tenHang: ten }, { chuong: '85', truong: { nguyenLyHoatDong: 'x' }, thuongHieu: hieu });
    check(`${ten}: khong gan hieu ${hieu}`, !('thuongHieu' in r.frame), JSON.stringify(r.frame));
  }
  // Vong soat hai: hang thuong co chu "1A", "2W"; may khong ghi cong suat; hieu ben goi; hieu Han co duoi phap nhan.
  for (const ten of ['Áo thun nam loại 1A cotton', 'Cốc giữ nhiệt loại 2W màu trắng', 'Giày thể thao 2025A']) {
    const r = await run({ tenHang: ten }, { chuong: '84', truong: { power: '0 W', tenDongNghia: ten } });
    check(`${ten}: hang, co hang "1A", "2W" khong phai dai luong dien`, r.frame.chuong === null && r.questions.length === 0, JSON.stringify([r.frame, r.questions]));
  }
  for (const [ten, cn] of [['Bộ trao đổi nhiệt dạng tấm Alfa Laval M6', 'Trao đổi nhiệt giữa hai dòng chất lỏng'], ['Xe nâng Toyota 2.5 tấn', 'Nâng hạ hàng hoá trong kho']]) {
    const r = await run({ tenHang: ten }, { chuong: '84', truong: { machineFunction: cn } });
    check(`${ten}: chua chac la may thi khong hoi, nhung chuc nang da doc duoc khong mat`, r.frame.chuong === null && r.frame.truong.chucNangChinh === cn && !('machineFunction' in r.frame.truong), JSON.stringify(r.frame));
  }
  const thayThe = await run({ tenHang: 'Khởi động từ 32A', thuongHieu: 'Mitsubishi', moTa: 'Thay thế loại tương đương Schneider' }, { chuong: '85', truong: {}, thuongHieu: 'Schneider' });
  check('mo ta nhac hang khac: hieu ben goi khong bi the cho', thayThe.frame.thuongHieu === 'Mitsubishi', JSON.stringify(thayThe.frame));
  for (const [ten, hieu] of [['Xi lanh Festo DSBC', 'Festo SE & Co. KG'], ['Xe nâng Toyota 2.5 tấn', 'Toyota Motor Corporation'], ['施耐德断路器 A9F', 'Schneider'], ['施耐德断路器 A9F', 'Schneider Electric']]) {
    const r = await run({ tenHang: ten }, { chuong: '85', truong: { nguyenLyHoatDong: 'x' }, thuongHieu: hieu });
    check(`${ten}: giu hieu ${hieu}`, r.frame.thuongHieu === hieu, JSON.stringify(r.frame));
  }
  for (const [ten, hieu] of [['Sạc dự phòng 5V', '5V'], ['Cáp điện dài 3M lõi đồng', '3M']]) {
    const r = await run({ tenHang: ten }, { chuong: '85', truong: { nguyenLyHoatDong: 'x' }, thuongHieu: hieu });
    check(`${ten}: so do khong phai hieu ${hieu}`, !('thuongHieu' in r.frame), JSON.stringify(r.frame));
  }
  const roLe = await run({ tenHang: 'Rơ-le nhiệt cho khởi động từ' }, { chuong: '85', truong: { nguyenLyHoatDong: 'x', chucNangChinh: 'Bộ phận bảo vệ quá tải' } });
  check('ro-le: ten goi thang mon dien thi van hoi dien', roLe.questions.some((q) => ['power', 'voltage'].includes(q.key)), JSON.stringify(roLe.questions));
  const { danhGiaDuBanChatB0 } = require('../lib/tri-thuc/cong-ban-chat-b0.js');
  const quaCong = (chuong) => danhGiaDuBanChatB0({ moTaKhach: 'AB12 mới', dinhDanhSan: { frame: { chuong, model: 'AB12', truong: {} },
    xacMinh: { muc: 'CORROBORATED', nguon: [{ loai: 'phu', url: 'https://a.vn/p', trich: 'catalog AB12 series' }] } } });
  check('cong ban chat Buoc 0: chua biet chuong khong lam model da xac minh mat gia tri', quaCong(null).tranBacChoPhep === 4 && quaCong('84').tranBacChoPhep === 4, JSON.stringify([quaCong(null).tranBacChoPhep, quaCong('84').tranBacChoPhep]));

  const khac = await run({ tenHang: 'Khởi động từ 32A', thuongHieu: 'Mitsubishi' }, { chuong: '85', truong: {}, thuongHieu: 'Schneider' });
  check('AI ghi hieu khac hieu ben goi da ghi: giu hieu ben goi', khac.frame.thuongHieu === 'Mitsubishi', JSON.stringify(khac.frame));

  const moTo = await run({ tenHang: 'Mô tơ bước 2 pha cho CNC' }, { chuong: '85', truong: { nguyenLyHoatDong: 'x', chucNangChinh: 'Bộ phận truyền động của máy CNC' } });
  check('mo to viet tieng Viet: van hoi cong suat', moTo.questions.some((q) => q.key === 'power'), JSON.stringify(moTo.questions));

  const t0 = Date.now();
  await run({ tenHang: `Hàng ${'a '.repeat(40000)}` }, { chuong: '84', truong: { power: `${'1 '.repeat(200)}` }, thuongHieu: 'a a a a b' });
  check('ten 40.000 tu lap: duoi 2 giay', Date.now() - t0 < 2000, String(Date.now() - t0));
}


console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
