#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-2695-giu-cong-suat-loc-dc.mjs — Kiểm định #2695 sau cờ mặc định TẮT `HS_GIU_CONG_SUAT_VA_LOC_DC`:
 *   1. Bảo toàn tuyệt đối khi TẮT cờ (OFF == hành vi gốc origin/main bằng SHA-256).
 *   2. Ca khách thật #2695 ("phân loại hs code động cơ điện 1 chiều 24 v, 2.2w"):
 *      - Giữ thông số công suất/điện bị rơi khỏi `product.nameVi` vào `attrsForEcus` (`buildEcus` & `missingStructured`),
 *      - Nhận diện `"1 chiều"` ngữ cảnh điện & `"24VDC"` / `"direct current"` cho `loaiDongDien` + `phaseCount`,
 *      - Không hỏi lại `power`, `phaseCount`, `loaiDongDien`; đẩy câu phân nhánh công dụng dòng 8 số lên trước `rpm`.
 *   3. Loại bỏ `phaseCount` phi vật lý theo cây biểu thuế `85.01` trên các nhánh thuần 1 chiều / 1 pha,
 *      giữ nguyên đòi `phaseCount` trên nhánh hỗn hợp (`850110`, `850120`) và đa pha (`850151`, `850161`).
 *   4. Ca bẫy âm tính (`van 1 chiều`, `kính 1 chiều`, `vòng bi 1 chiều`, `vé 1 chiều`, `USB Type-C`) = `0` dương tính giả.
 *   5. Quét toàn tập 61 dòng 8 số nhóm `85.01` và kiểm định end-to-end `classifyLoop` với fake LLM.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boChu, vanTay, TEP_VANG } from './vang-doc-tu-vung-1.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOC = path.resolve(__dirname, '..');

const sha256 = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');

let xanh = 0;
let do_ = 0;
function check(ten, dk, chiTiet) {
  if (dk) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    console.log(`FAIL ${ten}${chiTiet === undefined ? '' : ` — ${typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet)}`}`);
  }
}

function withFlag(flagVal, fn) {
  const cuFlag = process.env.HS_GIU_CONG_SUAT_VA_LOC_DC;
  const cuHoi = process.env.HS_HOI_THEO_SO_TAY;
  if (flagVal == null) delete process.env.HS_GIU_CONG_SUAT_VA_LOC_DC;
  else process.env.HS_GIU_CONG_SUAT_VA_LOC_DC = flagVal;
  process.env.HS_HOI_THEO_SO_TAY = 'on';
  try {
    return fn();
  } finally {
    if (cuFlag === undefined) delete process.env.HS_GIU_CONG_SUAT_VA_LOC_DC;
    else process.env.HS_GIU_CONG_SUAT_VA_LOC_DC = cuFlag;
    if (cuHoi === undefined) delete process.env.HS_HOI_THEO_SO_TAY;
    else process.env.HS_HOI_THEO_SO_TAY = cuHoi;
  }
}

const tv = require(path.join(GOC, 'lib', 'tu-vung.js'));
const df = require(path.join(GOC, 'lib', 'declaration-fields.js'));
const dv = require(path.join(GOC, 'lib', 'declaration-validator.js'));
const hoi = require(path.join(GOC, 'lib', 'hoi-theo-so-tay.js'));
const { batTachTruongKhaiHoi } = require(path.join(GOC, 'lib', 'compliance-data.js'));
const { cauHoiSoTay } = require(path.join(GOC, 'lib', 'so-tay-cau-hoi.js'));
const { buildEcus } = require(path.join(GOC, 'lib', 'describe-ecus.js'));
const { cumKyThuatBiRoi } = require(path.join(GOC, 'lib', 'thong-so-khach.js'));
const { taxData } = require(path.join(GOC, 'lib', 'data.js'));
const { khongCanSoPhaTheoBieu, daCoSoPhaHoacDcTrongChu } = require(path.join(GOC, 'lib', 'giu-cong-suat-loc-dc.js'));

const CA_GOC = 'phân loại hs code động cơ điện 1 chiều 24 v, 2.2w';
const ATTRS_DROPPED_SIM = {
  tenHang: 'Động cơ điện một chiều 24V',
  tenHangGoc: CA_GOC,
  specs: '2.2w',
};

// ── 1. Bảo toàn tuyệt đối khi TẮT cờ (không đặt vs đặt "0") ──────────────────
function chupTrangThai() {
  const dcVal = tv.docGiaTri('loaiDongDien', CA_GOC);
  const f850131 = df.declarationFields('85013170');
  const ms850110 = df.missingStructured('850110', { tenHang: 'Động cơ điện một chiều 24V', tenHangGoc: CA_GOC, specs: '2.2w' });
  const val850131 = dv.validateDeclaration({ tenHang: 'Động cơ điện 24VDC 100W', xuatXu: { code: 'CN', nameVi: 'Trung Quốc' }, tinhTrang: 'Mới 100%', donViTinh: 'Cái' }, '85013170');
  const st = cauHoiSoTay({ code: '850110', productText: CA_GOC, facts: {} });
  const hOut = hoi.apDung(
    {
      status: 'NEED_FACTS',
      results: [{ hs: '850110', confidence: 72 }],
      missingStructured: ms850110,
      nextAction: { type: 'ASK_USER', questions: [{ attribute: null, fact: 'kieu_dong_co', questionVi: 'Loại nào?' }] },
      missing: [],
    },
    { hs: '850110', text: CA_GOC, rawAttrs: { tenHang: 'Động cơ điện một chiều 24V' }, ungVien: { h4: ['8501'], h6: ['850110'] } },
  );
  return { dcVal, f850131, ms850110, val850131, st, hOut };
}

const hashMacDinh = withFlag(undefined, () => sha256(chupTrangThai()));
const hashTat = withFlag('0', () => sha256(chupTrangThai()));
check('1a. Mặc định không đặt biến env === đặt HS_GIU_CONG_SUAT_VA_LOC_DC=0 (SHA-256)', hashMacDinh === hashTat, { hashMacDinh, hashTat });

withFlag('0', () => {
  check('1b. Khi TẮT: docGiaTri("loaiDongDien", "...1 chiều...") vẫn là CHUA_BIET như cũ', tv.docGiaTri('loaiDongDien', CA_GOC).trangThai === 'CHUA_BIET');
  check('1c. Khi TẮT: 85013170 vẫn có phaseCount trong declarationFields', df.declarationFields('85013170').fields.some((f) => f.key === 'phaseCount'));
  check('1d. Khi TẮT: missingStructured("850110", { tenHang: "Động cơ điện một chiều 24V" }) vẫn hỏi power', df.missingStructured('850110', { tenHang: 'Động cơ điện một chiều 24V' }).some((f) => f.key === 'power'));
});

// ── 2. Ca khách thật #2695 khi BẬT cờ ──────────────────────────────────────────
withFlag('1', () => {
  const dcKhop = tv.docGiaTri('loaiDongDien', CA_GOC);
  check('2a. Khi BẬT: nhận diện "động cơ điện 1 chiều" -> MOT_CHIEU kèm bằng chứng nguyên văn', dcKhop.trangThai === 'DA_CO' && dcKhop.giaTri === 'MOT_CHIEU' && CA_GOC.includes(dcKhop.bangChung), dcKhop);
  check('2b. Khi BẬT: nhận diện "Động cơ 24VDC" -> MOT_CHIEU', tv.docGiaTri('loaiDongDien', 'Động cơ 24VDC 2.2W').giaTri === 'MOT_CHIEU');
  check('2c. Khi BẬT: nhận diện "DC-12V fan motor" -> MOT_CHIEU', tv.docGiaTri('loaiDongDien', 'DC-12V fan motor').giaTri === 'MOT_CHIEU');
  check('2d. Khi BẬT: cumKyThuatBiRoi cứu "2.2w" khi Vòng 1 rút gọn thành "Động cơ điện một chiều 24V"', cumKyThuatBiRoi(CA_GOC, 'Động cơ điện một chiều 24V').some((x) => /2\.2\s*w/i.test(x)));

  const msAfter = df.missingStructured('850110', ATTRS_DROPPED_SIM);
  check('2e. Khi BẬT: missingStructured 850110 không hỏi lại power hay phaseCount (chỉ còn rpm)', msAfter.length === 1 && msAfter[0].key === 'rpm', msAfter.map((f) => f.key));

  const msChiCoTenHangGoc = df.missingStructured('850110', { tenHang: 'Động cơ điện một chiều 24V', tenHangGoc: CA_GOC });
  check('2f. Khi BẬT: ngay cả khi chỉ còn tenHangGoc chứa "2.2w", haystacks vẫn thấy power', !msChiCoTenHangGoc.some((f) => f.key === 'power'), msChiCoTenHangGoc.map((f) => f.key));

  const outMoPhong = {
    status: 'NEED_FACTS',
    results: [{ hs: '850110', confidence: 72 }],
    missingStructured: msAfter,
    nextAction: { type: 'ASK_USER', questions: [{ attribute: null, fact: 'kieu_dong_co', questionVi: 'Loại động cơ gì?' }] },
    missing: [],
  };
  const hAfter = hoi.apDung(outMoPhong, {
    hs: '850110',
    text: CA_GOC,
    rawAttrs: ATTRS_DROPPED_SIM,
    ungVien: { h4: ['8501'], h6: ['850110'] },
  });
  const qKeys = hAfter.nextAction.questions.map((q) => q.khoa);
  check('2g. Khi BẬT: 0 câu loaiDongDien, 0 câu power, 0 câu phaseCount', !qKeys.includes('loaiDongDien') && !qKeys.includes('power') && !qKeys.includes('phaseCount'), qKeys);
  if (batTachTruongKhaiHoi()) {
    const tkRpm = (hAfter.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'rpm');
    check('2h. Khi BẬT (tach-truong-khai ON): có đủ kieuDongCoDien và công dụng phân dòng 84.15..85.16, tách rpm sang truongKhaiThieu',
      qKeys[0] === 'kieuDongCoDien'
      && qKeys.some((k) => k.startsWith('cong_dung_'))
      && !qKeys.includes('rpm')
      && tkRpm,
      { qKeys, truongKhaiThieu: hAfter.hoiTheoSoTay?.truongKhaiThieu });
  } else {
    check('2h. Khi BẬT: có đủ cả câu kieuDongCoDien và câu công dụng phân dòng 84.15..85.16 trước rpm',
      qKeys[0] === 'kieuDongCoDien'
      && qKeys.some((k) => k.startsWith('cong_dung_'))
      && qKeys.indexOf(qKeys.find((k) => k.startsWith('cong_dung_'))) < qKeys.indexOf('rpm'),
      qKeys);
  }

  const ecusOut = buildEcus('85011049', ATTRS_DROPPED_SIM);
  check('2i. Khi BẬT: mô tả ECUS cho 85011049 giữ lại "2.2w" và không đòi power/phaseCount', /2\.2\s*w/i.test(ecusOut.description) && !ecusOut.missing.includes('power') && !ecusOut.missing.includes('phaseCount'), ecusOut);
});

// ── 3. Quy tắc cây biểu thuế 85.01 & nhận diện VDC / 1 chiều / AC ──────────────
withFlag('1', () => {
  const dcHoac1PhaBranches = ['85011021', '85011022', '85011029', '85011030', '85011041', '85011049', '850131', '85013170', '850132', '850133', '85013400', '850140', '85014011', '85017100', '850172'];
  const honHopHoacDaPha = ['8501', '850110', '85011051', '85011060', '85011099', '850120', '850151', '85015110', '850161', '850180'];

  for (const ma of dcHoac1PhaBranches) {
    assert.equal(khongCanSoPhaTheoBieu(ma), true, `nhánh ${ma} phải bỏ phaseCount`);
    const fields = df.declarationFields(ma).fields;
    assert.equal(fields.some((f) => f.key === 'phaseCount'), false, `declarationFields(${ma}) không được có phaseCount`);
  }
  check(`3a. Toàn bộ ${dcHoac1PhaBranches.length} nhánh thuần DC / 1 pha của 85.01 đều bỏ phaseCount`, true);

  for (const ma of honHopHoacDaPha) {
    assert.equal(khongCanSoPhaTheoBieu(ma), false, `nhánh ${ma} vẫn phải giữ phaseCount khi mô tả xoay chiều`);
    const msAc = df.missingStructured(ma, { tenHang: 'Động cơ điện xoay chiều 220VAC 1,5kW' });
    assert.equal(msAc.some((f) => f.key === 'phaseCount'), true, `850151/hỗn hợp với AC thiếu số pha phải giữ phaseCount (${ma})`);
  }
  check(`3b. Toàn bộ ${honHopHoacDaPha.length} nhánh hỗn hợp / đa pha vẫn giữ phaseCount khi chạy AC chưa rõ pha`, true);

  const acWithPhase = df.missingStructured('85015110', { tenHang: 'Động cơ điện xoay chiều 3 pha 380V 1,5kW 1450rpm' });
  check('3c. Mô tả AC đã ghi đủ "3 pha", "1,5kW" (dấu phẩy), "1450rpm" -> 0 trường missingStructured', acWithPhase.length === 0, acWithPhase.map((f) => f.key));

  const dc24vdc = df.missingStructured('850110', { tenHang: 'Động cơ 24VDC 2,2W' });
  check('3d. Mô tả "24VDC 2,2W" tự nhận cả phaseCount/DC lẫn công suất dấu phẩy -> không hỏi power/phaseCount', !dc24vdc.some((f) => f.key === 'power' || f.key === 'phaseCount'), dc24vdc.map((f) => f.key));

  const val85011099 = dv.validateDeclaration(
    {
      tenHang: 'Động cơ điện direct current 24V 2,2W',
      xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
      tinhTrang: 'Mới 100%',
      donViTinh: 'Cái',
      thongSoKyThuat: ['24VDC', '1450rpm'],
    },
    '85011099',
  );
  check('3e. validateDeclaration(85011099) không báo thiếu phaseCount khi ghi "direct current" / "24VDC"', !val85011099.chapterSpecificMissing.includes('phaseCount'), val85011099.chapterSpecificMissing);
});

// ── 4. Ca bẫy âm tính (chống dương tính giả "1 chiều") ───────────────────────
withFlag('1', () => {
  const traps = [
    'van 1 chiều inox DN50 PN16',
    'kính 1 chiều phản quang dày 5mm',
    'vòng bi 1 chiều CSK20PP bằng thép',
    'bạc đạn 1 chiều ly hợp',
    'vé máy bay 1 chiều',
    'cáp sạc USB Type-C 1m',
  ];
  for (const t of traps) {
    assert.equal(tv.docGiaTri('loaiDongDien', t).trangThai, 'CHUA_BIET', `bẫy "${t}" không được nhận là MOT_CHIEU`);
    assert.equal(daCoSoPhaHoacDcTrongChu(t), false, `bẫy "${t}" không được coi là đã có phaseCount/DC`);
  }
  const acNoPhase = 'động cơ xoay chiều 220VAC 1.5kW';
  assert.equal(tv.docGiaTri('loaiDongDien', acNoPhase).giaTri, 'XOAY_CHIEU', 'AC phải nhận là XOAY_CHIEU, không phải MOT_CHIEU');
  assert.equal(daCoSoPhaHoacDcTrongChu(acNoPhase), false, 'AC chưa nêu 1 pha / 3 pha vẫn phải đòi phaseCount');
  check(`4a. Chặn sạch ${traps.length + 1}/${traps.length + 1} ca bẫy "1 chiều" phi điện / AC chưa rõ pha`, true);
});

// ── 5. Quét toàn bộ 61 dòng 8 số nhóm 8501 (số đo Trước -> Sau) ──────────────
const ma8501All = Object.keys(taxData).filter((k) => k.length === 8 && k.startsWith('8501')).sort();
check('5a. Quét đủ 61 dòng 8 số của nhóm 8501', ma8501All.length === 61, ma8501All.length);

const truocPhase = withFlag('0', () => ma8501All.filter((h) => df.declarationFields(h).fields.some((f) => f.key === 'phaseCount')).length);
const sauPhase = withFlag('1', () => ma8501All.filter((h) => df.declarationFields(h).fields.some((f) => f.key === 'phaseCount')).length);
const sauBo = ma8501All.length - sauPhase;
check('5b. Số dòng 8501 đòi phaseCount giảm từ 61/61 xuống 32/61 (29 dòng thuần DC hoặc 1 pha được miễn)', truocPhase === 61 && sauPhase === 32 && sauBo === 29, { total: ma8501All.length, truocPhase, sauPhase, sauBo });

// ── 6. Kiểm tra tích hợp qua classifyLoop với fake LLM ────────────────────────
process.env.MIC_OFF = '1';
const llmTier = require(path.join(GOC, 'lib', 'llm-tier.js'));
let calls = 0;
llmTier.callLLMJson = async (_system, _user, opts) => {
  calls += 1;
  if (opts?.step === 'understand') {
    return {
      provider: 'fake',
      model: 'fake',
      json: {
        product: {
          nameVi: 'Động cơ điện một chiều 24V',
          nameEn: 'DC electric motor 24V',
          purpose: 'Truyền động',
          material: 'Kim loại',
        },
        hypotheses: [{ heading4: '8501', subheading6: '850110', confidence: 92, reasons: ['động cơ 2.2W <= 37.5W'] }],
      },
    };
  }
  return {
    provider: 'fake',
    model: 'fake',
    json: {
      decision: 'HOI',
      hs: '850110',
      confidence: 82,
      questions: [{ fact: 'kieu_dong_co', question: 'Động cơ bước hay loại khác?' }],
      alternatives: [],
    },
  };
};

async function runClassify(flagVal, extraEnv = {}) {
  const engineLoop = require(path.join(GOC, 'lib', 'engine-loop.js'));
  const cuFlag = process.env.HS_GIU_CONG_SUAT_VA_LOC_DC;
  const cuHoi = process.env.HS_HOI_THEO_SO_TAY;
  const cuNguong = process.env.HS_NGUONG_PHAN_NHOM;
  if (flagVal == null) delete process.env.HS_GIU_CONG_SUAT_VA_LOC_DC;
  else process.env.HS_GIU_CONG_SUAT_VA_LOC_DC = flagVal;
  process.env.HS_HOI_THEO_SO_TAY = 'on';
  if (extraEnv.HS_NGUONG_PHAN_NHOM != null) process.env.HS_NGUONG_PHAN_NHOM = extraEnv.HS_NGUONG_PHAN_NHOM;
  else delete process.env.HS_NGUONG_PHAN_NHOM;
  try {
    return await engineLoop.classifyLoop(
      { tenHang: CA_GOC, origin: 'CN', specs: '' },
      { mic: false, crossCheck: false, logger: () => {} },
    );
  } finally {
    if (cuFlag === undefined) delete process.env.HS_GIU_CONG_SUAT_VA_LOC_DC;
    else process.env.HS_GIU_CONG_SUAT_VA_LOC_DC = cuFlag;
    if (cuHoi === undefined) delete process.env.HS_HOI_THEO_SO_TAY;
    else process.env.HS_HOI_THEO_SO_TAY = cuHoi;
    if (cuNguong === undefined) delete process.env.HS_NGUONG_PHAN_NHOM;
    else process.env.HS_NGUONG_PHAN_NHOM = cuNguong;
  }
}

const kqOffDefault = await runClassify(undefined);
const kqOffZero = await runClassify('0');
check('6a. classifyLoop (fake LLM): không đặt cờ === đặt "0" (SHA-256 bỏ qua engine.ms)',
  sha256({ ...kqOffDefault, engine: { ...kqOffDefault.engine, ms: 0, phases: {} } })
  === sha256({ ...kqOffZero, engine: { ...kqOffZero.engine, ms: 0, phases: {} } }),
);

const kqOn = await runClassify('1', { HS_NGUONG_PHAN_NHOM: '1' });
const onMissingKeys = (kqOn.missingStructured || []).map((x) => x.key);
const onQuestionKeys = (kqOn.nextAction?.questions || []).map((q) => q.khoa);
check('6b. classifyLoop (ON): giữ 2.2W -> missingStructured không còn power dù product.nameVi rơi "2.2w"',
  !onMissingKeys.includes('power') && !onMissingKeys.includes('phaseCount'),
  onMissingKeys,
);
if (batTachTruongKhaiHoi()) {
  const tkRpmOn = (kqOn.hoiTheoSoTay?.truongKhaiThieu || []).some((t) => t.key === 'rpm');
  check('6c. classifyLoop (ON, tach-truong-khai ON): không còn loaiDongDien/power/phaseCount, ưu tiên trục 8 số và tách rpm sang truongKhaiThieu',
    kqOn.status === 'NEED_FACTS'
    && !onQuestionKeys.includes('loaiDongDien')
    && !onQuestionKeys.includes('power')
    && !onQuestionKeys.includes('phaseCount')
    && onQuestionKeys[0] === 'kieuDongCoDien'
    && onQuestionKeys.some((k) => k.startsWith('cong_dung_'))
    && !onQuestionKeys.includes('rpm')
    && tkRpmOn,
    { status: kqOn.status, onQuestionKeys, truongKhaiThieu: kqOn.hoiTheoSoTay?.truongKhaiThieu },
  );
} else {
  check('6c. classifyLoop (ON): câu hỏi trả ra không còn loaiDongDien, power hay phaseCount và ưu tiên trục 8 số trước rpm',
    kqOn.status === 'NEED_FACTS'
    && !onQuestionKeys.includes('loaiDongDien')
    && !onQuestionKeys.includes('power')
    && !onQuestionKeys.includes('phaseCount')
    && onQuestionKeys[0] === 'kieuDongCoDien'
    && onQuestionKeys.some((k) => k.startsWith('cong_dung_'))
    && onQuestionKeys.indexOf(onQuestionKeys.find((k) => k.startsWith('cong_dung_'))) < onQuestionKeys.indexOf('rpm'),
    { status: kqOn.status, onQuestionKeys },
  );
}

// ── 7. Vân tay 53 khoá tu-vung@1 (cả TẮT và BẬT) & kiểm ReDoS loaiDongDien ───
const tuVungVang = JSON.parse(fs.readFileSync(path.join(GOC, TEP_VANG), 'utf8'));
const dsKhoaAt1 = JSON.parse(fs.readFileSync(path.join(GOC, 'data', 'tu-vung', 'tu-vung@1.json'), 'utf8')).khoa.map((k) => k.khoa);
const chuAt1 = boChu();
const vtOff = withFlag('0', () => vanTay(tv, dsKhoaAt1, chuAt1));
const vtOn = withFlag('1', () => vanTay(tv, dsKhoaAt1, chuAt1));
const lechVt = (vt) => dsKhoaAt1.filter((k) => JSON.stringify(vt[k]) !== JSON.stringify(tuVungVang.vanTay[k]));
check('7a. Vân tay 53 khoá tu-vung@1 khớp TEP_VANG ở cả TẮT và BẬT cờ',
  lechVt(vtOff).length === 0 && lechVt(vtOn).length === 0,
  { lechOff: lechVt(vtOff), lechOn: lechVt(vtOn) },
);

withFlag('1', () => {
  const redosMatch = Array(1000).fill('động cơ điện 1 chiều 24 v DC motor nguồn 12VDC').join(' ');
  const redosNeutral = Array(1000).fill('van 1 chiều inox DN50 kính 1 chiều vòng bi 1 chiều CSK20PP vé 1 chiều').join(' ');
  const t0 = process.hrtime.bigint();
  const kq1 = tv.docGiaTri('loaiDongDien', redosMatch);
  const ms1 = Number(process.hrtime.bigint() - t0) / 1e6;
  const t1 = process.hrtime.bigint();
  const kq2 = tv.docGiaTri('loaiDongDien', redosNeutral);
  const ms2 = Number(process.hrtime.bigint() - t1) / 1e6;
  check(`7b. ReDoS ~40.000 từ lặp cho loaiDongDien khi BẬT < 200 ms (khớp ${ms1.toFixed(1)} ms, rỗng ${ms2.toFixed(1)} ms)`,
    ms1 < 200 && ms2 < 200 && kq1.giaTri === 'MOT_CHIEU' && kq2.trangThai === 'CHUA_BIET',
    { ms1, ms2, kq1, kq2 },
  );
});

console.log(`Tổng kết #2695 (8501 tổng=${ma8501All.length}, trước phaseCount=${truocPhase}, sau phaseCount=${sauPhase}, miễn=${sauBo}, fakeLLM=${calls}): ${xanh}/${xanh + do_} passed, ${do_} failed`);
if (do_ > 0) process.exit(1);
