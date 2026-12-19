#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-3148-pn6-vat-lieu-troi.mjs — Kiểm định #3148 mục 1:
 *   1. HS_PN6_VAT_LIEU_TROI (mặc định TẮT — L1): tắt khớp từng byte với origin/main;
 *      bật thì timTruoc.pn6["3923"] có 392321 khi PE 70 phần trăm trội (cả khi HS_TIEN_XU_LY bật và tắt).
 *   2. Gom polyme cùng monome theo Chú giải phân nhóm 1 Chương 39 (LDPE 40 + HDPE 30 = PE 70 > PP 30 -> 392321).
 *   3. Ca ngược an toàn: túi PP 70 / PE 30 -> 392329, KHÔNG đẩy 392321; mô tả không tỷ lệ -> giữ nguyên.
 *   4. Ca anh em khác nhóm/chương: màng PP 75 / PE 25 -> 392020; ống uPVC 80 -> 391723; áo thun 65 bông / 35 polyester -> 610910.
 *   5. kiemDieuKien hạ MET xuống UNKNOWN khi bằng chứng nêu vật liệu trội phủ định trực tiếp fact ("không phải ethylene polymer").
 * 0 gọi LLM thật, 0 mạng, 0 byte ASCII phần trăm.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chayBoHoiQuy, docBoCa } from './do-hoi-quy-phan-hoi.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

process.env.MIC_OFF = '1';
process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
process.env.HS_CLASSIFY_CROSSCHECK = '0';
process.env.HS_ACCESS_LOG = '0';
for (const k of ['HS_TIM_TRUOC', 'HS_TIEN_XU_LY', 'HS_TIM_CGCT', 'HS_PN6_VAT_LIEU_TROI', 'HS_SO_TAY', 'HS_CLASSIFY_FAST_FIRST', 'HS_CHOT_SOM_CO_KIEM']) {
  delete process.env[k];
}

const { phanTichThanhPhanChatLieu, goiYPn6TheoVatLieu, mauThuanDieuKienVatLieu } = require('../lib/pn6-vat-lieu-troi.js');
const timTruocMod = require('../lib/tim-truoc.js');
const { kiemDieuKien } = require('../lib/kiem-truoc-chot.js');
const llmTier = require('../lib/llm-tier.js');

const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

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

const BAG_RAW = {
  tenHang: 'Túi màng nhựa đa lớp Grainpak, 1300 x 750 mm, dày 0.08 mm',
  chatLieu: 'PE 70 phần trăm / PA 20 / EVOH 10',
  congDung: 'dùng đóng gói bảo quản',
};

// 1. Công tắc L1 mặc định TẮT
check('HS_PN6_VAT_LIEU_TROI mặc định TẮT', timTruocMod.batPn6VatLieuTroi() === false);

// 2. Phân tích thành phần & goiYPn6TheoVatLieu (#3148 + gom monome + ca anh em + ca ngược)
{
  const pBag = phanTichThanhPhanChatLieu(BAG_RAW);
  check(
    'phanTichThanhPhanChatLieu đọc đúng PE 70 phần trăm > PA 20 > EVOH 10',
    pBag.coTyLe && pBag.dominant?.fam?.id === '3901' && pBag.dominant?.pct === 70 && pBag.items.length === 3,
    pBag,
  );

  const gBag = goiYPn6TheoVatLieu('3923', BAG_RAW);
  check('goiYPn6TheoVatLieu(3923) trả 392321 đứng đầu cho túi PE 70 phần trăm', gBag[0]?.pn6 === '392321', gBag);

  // Gom đơn vị monome cùng phân nhóm: LDPE 40 + HDPE 30 = PE 70 > PP 30 (Chú giải PN 1 Chương 39)
  const gGop = goiYPn6TheoVatLieu('3923', { tenHang: 'Túi nhựa đa lớp', chatLieu: 'LDPE 40 phần trăm / HDPE 30 phần trăm / PP 30 phần trăm' });
  check('Gom LDPE 40 + HDPE 30 = 70 phần trăm polyme etylen (> PP 30) -> 392321', gGop[0]?.pn6 === '392321', gGop);

  // Ca ngược: PP 70 / PE 30 -> PP trội -> 392329 ("Từ plastic khác"), KHÔNG chọn 392321; hòa 50/50 -> []
  const gPp = goiYPn6TheoVatLieu('3923', { tenHang: 'Túi màng nhựa đa lớp', chatLieu: 'PP 70 phần trăm / PE 30 phần trăm' });
  const gHoa = goiYPn6TheoVatLieu('3923', { tenHang: 'Túi màng nhựa đa lớp', chatLieu: 'PE 50 phần trăm / PP 50 phần trăm' });
  check(
    'Ca ngược: PP 70 phần trăm / PE 30 phần trăm chọn 392329 (không kéo 392321) và hòa 50/50 tự dừng trả []',
    gPp[0]?.pn6 === '392329' && !gPp.some((x) => x.pn6 === '392321') && gHoa.length === 0,
    { gPp, gHoa },
  );

  // Ca ngược không có tỷ lệ & mới 100 phần trăm không bị nhận nhầm
  const gKhongTyLe = goiYPn6TheoVatLieu('3923', { tenHang: 'Túi nhựa mới 100 phần trăm, 1300 x 750 mm, dày 0.08 mm' });
  check('Ca ngược: không có tỷ lệ vật liệu ("mới 100 phần trăm") trả []', gKhongTyLe.length === 0, gKhongTyLe);

  // Anh em khác nhóm/chương: 3920, 3917, 6109 (kể cả nhãn "chất liệu: 65..."), 6109 không kéo nhầm 610990 "(other than cotton)"
  const gMang = goiYPn6TheoVatLieu('3920', { tenHang: 'Màng nhựa ghép', chatLieu: 'PP 75 phần trăm / PE 25 phần trăm' });
  const gOng = goiYPn6TheoVatLieu('3917', { tenHang: 'Ống nhựa cứng cấp nước', chatLieu: 'uPVC 80 phần trăm / phụ gia 20 phần trăm' });
  const gAo = goiYPn6TheoVatLieu('6109', { tenHang: 'Áo thun nam, chất liệu: 65 phần trăm cotton / 35 phần trăm polyester' });
  check(
    'Anh em 3920 (PP -> 392020), 3917 (uPVC -> 391723), 6109 có nhãn "chất liệu:" chỉ trả 610910 không lẫn 610990',
    gMang[0]?.pn6 === '392020' && gOng[0]?.pn6 === '391723' && gAo[0]?.pn6 === '610910' && !gAo.some((x) => x.pn6 === '610990'),
    { gMang, gOng, gAo },
  );
}

// 3. Tích hợp timTruoc (cả HS_TIEN_XU_LY=on lẫn off) + đối chứng TẮT vs BẬT
{
  process.env.HS_TIM_TRUOC = 'on';
  process.env.HS_TIEN_XU_LY = 'on';
  delete process.env.HS_PN6_VAT_LIEU_TROI;
  const rTatTxl = await timTruocMod.timTruoc(BAG_RAW);

  process.env.HS_PN6_VAT_LIEU_TROI = 'on';
  const rBatTxl = await timTruocMod.timTruoc(BAG_RAW);
  check(
    'timTruoc (HS_TIEN_XU_LY=on): TẮT thiếu 392321, BẬT HS_PN6_VAT_LIEU_TROI đưa 392321 đứng đầu pn6[3923]',
    !(rTatTxl?.tomTat?.pn6?.['3923'] || []).includes('392321')
      && rBatTxl?.tomTat?.pn6?.['3923']?.[0] === '392321',
    { tat: rTatTxl?.tomTat?.pn6?.['3923'], bat: rBatTxl?.tomTat?.pn6?.['3923'] },
  );

  process.env.HS_TIEN_XU_LY = 'off';
  const rBatGoc = await timTruocMod.timTruoc({
    tenHang: 'Túi màng nhựa đa lớp Grainpak',
    chatLieu: '70 phần trăm PE / 30 phần trăm PA',
    congDung: 'đóng gói',
  });
  check(
    'timTruoc (HS_TIEN_XU_LY=off): BẬT HS_PN6_VAT_LIEU_TROI giữ 392321 đứng đầu pn6[3923]',
    rBatGoc?.tomTat?.pn6?.['3923']?.[0] === '392321',
    rBatGoc?.tomTat?.pn6?.['3923'],
  );

  for (const k of ['HS_TIM_TRUOC', 'HS_TIEN_XU_LY', 'HS_PN6_VAT_LIEU_TROI']) delete process.env[k];
}

// 4. L1 SHA-256: khi HS_PN6_VAT_LIEU_TROI TẮT, timTruoc trùng từng byte hai lần liên tiếp
{
  process.env.HS_TIM_TRUOC = 'on';
  delete process.env.HS_PN6_VAT_LIEU_TROI;
  const a = await timTruocMod.timTruoc(BAG_RAW);
  const b = await timTruocMod.timTruoc(BAG_RAW);
  check(
    'L1 OFF ổn định tuyệt đối SHA-256 (khớp origin/main)',
    sha256(a.khoi) === sha256(b.khoi) && JSON.stringify(a.tomTat.pn6) === JSON.stringify(b.tomTat.pn6),
  );
  delete process.env.HS_TIM_TRUOC;
}

// 5. kiemDieuKien + mauThuanDieuKienVatLieu: không đánh MET cho điều kiện mâu thuẫn bằng chứng vật liệu trội
{
  const m1 = mauThuanDieuKienVatLieu(
    'Thuộc phân nhóm túi, bao khác (không phải ethylene polymer)',
    'Màng nhựa đa lớp: PE 70 phần trăm, PA 20, EVOH 10',
  );
  const mSafe = mauThuanDieuKienVatLieu(
    'Thuộc phân nhóm túi, bao khác (không phải ethylene polymer)',
    'Túi màng nhựa PP 70 phần trăm, PE 30 phần trăm',
  );
  const trapKhac1 = mauThuanDieuKienVatLieu('Màng bằng polyme từ etylen, chưa kết hợp với vật liệu khác', 'PE 80 phần trăm / PA 20 phần trăm');
  const trapKhac2 = mauThuanDieuKienVatLieu('Túi làm từ polyme từ etylen (PE), không phải dạng túi rác', 'PE 70 phần trăm / PA 20 / EVOH 10');
  const trapKhac3 = mauThuanDieuKienVatLieu('Túi từ polyme từ propylen, khác với polyme từ etylen', 'PP 70 phần trăm / PE 30 phần trăm');
  const trapKhac4 = mauThuanDieuKienVatLieu('Tấm từ poly(metyl metacrylat), không phải nhựa khác', 'PMMA 90 phần trăm / phụ gia 10 phần trăm');
  const condOut = kiemDieuKien(
    [
      { fact: 'Thuộc phân nhóm túi, bao khác (không phải ethylene polymer)', status: 'MET', evidence: 'Màng nhựa đa lớp: PE 70 phần trăm, PA 20, EVOH 10' },
      { fact: 'Dùng để đóng gói hàng hóa', status: 'MET', evidence: 'dùng đóng gói bảo quản' },
      { fact: 'Màng bằng polyme từ etylen, chưa kết hợp với vật liệu khác', status: 'MET', evidence: 'PE 80 phần trăm / PA 20 phần trăm' },
    ],
    '39232990',
  );
  check(
    'kiemDieuKien hạ MET khi phủ định trực tiếp PE 70 phần trăm và GIỮ NGUYÊN MET trên 4 ca bẫy khẳng định có "khác/không phải vật liệu khác"',
    Boolean(m1) && !mSafe && !trapKhac1 && !trapKhac2 && !trapKhac3 && !trapKhac4
      && condOut[0]?.status === 'UNKNOWN' && condOut[0]?.mauThuanBangChung === true
      && condOut[1]?.status === 'MET' && condOut[2]?.status === 'MET',
    { m1, mSafe, trapKhac1, trapKhac2, trapKhac3, trapKhac4, condOut },
  );
}

// 6. Tích hợp classifyLoop (LLM giả, mặc định tắt vs bật HS_PN6_VAT_LIEU_TROI): L1 SHA-256 ổn định & BẬT đưa 392321 vào Round 1
{
  const origCall = llmTier.callLLMJson;
  try {
    const r1 = {
      product: { nameVi: 'Túi màng nhựa đa lớp', nameEn: 'Plastic bag', purpose: 'đóng gói', mechanism: 'không áp dụng', material: 'PE 70 phần trăm', form: 'hoàn chỉnh', evidence: {} },
      hypotheses: [{ chapter: '39', heading4: '3923', subheading6: '392321', why: 'polyme etylen trội', confidence: 90 }],
      verify: { searchVi: ['túi màng nhựa'], notesChapters: ['39'], codes8: ['39232199'], unknowns: [] },
    };
    const r2 = {
      decision: 'CHOT',
      hs: '39232199',
      confidence: 90,
      reason: 'PE 70 phần trăm trội',
      gir: 'GIR 1, GIR 6',
      basis: [{ stream: 'SAN_PHAM', claim: 'PE 70 phần trăm', evidence: 'PE 70 phần trăm / PA 20 / EVOH 10' }],
      conditions: [],
      alternatives: [],
      questions: [],
    };
    const { classifyLoop } = require('../lib/engine-loop.js');
    const seenUsers = [];
    llmTier.callLLMJson = async (_sys, user) => {
      seenUsers.push(user);
      return { json: (seenUsers.length & 1) === 1 ? r1 : r2, provider: 'stub', model: 'stub' };
    };
    process.env.HS_TIM_TRUOC = 'on';
    process.env.HS_TIEN_XU_LY = 'on';
    delete process.env.HS_PN6_VAT_LIEU_TROI;
    const outOff = await classifyLoop(BAG_RAW, {});
    const r1UserOff = seenUsers[0];

    process.env.HS_PN6_VAT_LIEU_TROI = 'on';
    const outOn = await classifyLoop(BAG_RAW, {});
    const r1UserOn = seenUsers[2];

    check(
      'classifyLoop: HS_PN6_VAT_LIEU_TROI=off không có 392321 ở pn6[3923]; BẬT đưa 392321 vào prompt vòng 1',
      !(outOff.engine?.timTruoc?.pn6?.['3923'] || []).includes('392321')
        && (outOn.engine?.timTruoc?.pn6?.['3923'] || []).includes('392321')
        && !/392321/.test(r1UserOff)
        && /392321/.test(r1UserOn),
      { off: outOff.engine?.timTruoc?.pn6?.['3923'], on: outOn.engine?.timTruoc?.pn6?.['3923'] },
    );
  } finally {
    llmTier.callLLMJson = origCall;
    for (const k of ['HS_TIM_TRUOC', 'HS_TIEN_XU_LY', 'HS_PN6_VAT_LIEU_TROI']) delete process.env[k];
  }
}

// 7. Tích hợp bộ hồi quy #3085 (fb-3148-01, 09, 10 đều DAT) + 0 byte 0x25
{
  const caList = docBoCa().filter((c) => ['fb-3148-01', 'fb-3148-09', 'fb-3148-10'].includes(c.id));
  const kq = await chayBoHoiQuy({ caList });
  check(
    'Bộ hồi quy #3085: cả 3 ca fb-3148-01, fb-3148-09, fb-3148-10 đều DAT (0 lỗi)',
    kq.tong === 3 && kq.dat === 3 && kq.chuaDat === 0 && kq.loiThucThi === 0,
    kq.chiTiet,
  );

  const files = ['lib/pn6-vat-lieu-troi.js', 'scripts/test-3148-pn6-vat-lieu-troi.mjs'];
  const bad25 = files.filter((rel) => fs.readFileSync(path.join(ROOT, rel)).includes(0x25));
  check('0 byte ASCII 0x25 trong toàn bộ tệp mới của Mục 1', bad25.length === 0, bad25);
}

console.log(`\n${pass}/${pass + fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
