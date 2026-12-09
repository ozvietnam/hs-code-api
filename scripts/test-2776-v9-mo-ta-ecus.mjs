#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * #2776 §6 / V9 — Mô tả khai báo ECUS 200 ký tự:
 *   1. Bỏ giá trị phủ nhận nhãn hiệu ("Không hiệu", "Không nhãn hiệu", "No brand", "Unbranded", "N/A", "Không có"...)
 *      nhưng GIỮ NGUYÊN "OEM" / "ODM" (#725) và nhãn hiệu thật ("Philips", ...).
 *   2. Cứu thông số kỹ thuật từ declaration.chapterSpecific (vd voltage: "5V", power: "5W") vào khối thông số
 *      khi chưa nằm trong tenHang / thongSoKyThuat (kể cả khi cắt bất khả kháng vì tên hàng quá dài).
 *   3. Bảo vệ trường bắt buộc của nhóm/chương (congDung cho 9405, keepSpecs cho nhóm yêu cầu power/voltage/...,
 *      keepMaterial nếu nhóm yêu cầu material/composition): tỉa bớt thông số phụ ở cuối trước và chỉ hy sinh
 *      trường bắt buộc sau trường phụ. Khi congDung lặp ý với tenHang (tyLeLapY >= 0.6) vẫn bỏ trước (#725 lỗi 41).
 *   4. Giữ bất biến #725 lỗi 20: LENGTH_EXCEEDED khớp 100% descriptionMeta.fullLength / descriptionMeta.length.
 *
 * Dữ liệu 100% tổng hợp, không mạng, không gọi LLM thật.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let passed = 0;
let failed = 0;
const check = (name, ok, extra) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || extra === undefined ? '' : ` ${JSON.stringify(extra).slice(0, 900)}`}`);
  if (ok) passed += 1;
  else failed += 1;
};

process.env.HS_API_TOKEN = 'test-token';
process.env.HS_ACCESS_LOG = '0';
delete process.env.HS_HO_SO;
delete process.env.OZ_CONG_MCP_URL;
delete process.env.OZ_CONG_MCP_KEY;
delete process.env.SHTT_API_URL;
console.error = () => {};
console.warn = () => {};
globalThis.fetch = async () => { throw new Error('test: không được gọi mạng'); };

const llmTier = require('../lib/llm-tier.js');
const gemini = require('../lib/gemini.js');
for (const k of Object.keys(gemini)) {
  if (typeof gemini[k] === 'function' && k !== 'parseGeminiJson') {
    gemini[k] = async () => { throw new Error('test: gemini bị gọi'); };
  }
}

const { describeProduct } = require('../lib/describe-core.js');
const {
  composeWithMeta,
  laKhongCoHieu,
  rutThongSoTuChapterSpecific,
  tyLeLapY,
  ECUS_MAX_LENGTH,
} = require('../lib/describe-compose.js');

// ═══ 1. laKhongCoHieu: lọc đúng giá trị phủ nhận nhãn hiệu, KHÔNG chặn OEM/ODM/nhãn thật ═══════════════════════════
{
  const phuNhan = [
    'Không hiệu', 'không hiệu', 'KHÔNG HIỆU', 'khong hieu',
    'Không nhãn hiệu', 'khong nhan hieu', 'Không thương hiệu', 'Không nhãn',
    'No brand', 'nobrand', 'Non brand', 'nonbrand', 'Unbranded',
    'N/A', 'n/a', 'None', 'Không có', 'Chưa có', 'Không', 'khong', 'ko',
    '  Không   hiệu  ',
  ];
  check(
    'V9-1a: laKhongCoHieu nhận diện đủ các biến thể phủ nhận nhãn hiệu',
    phuNhan.every((v) => laKhongCoHieu(v) === true),
    phuNhan.filter((v) => !laKhongCoHieu(v)),
  );

  const giuLai = ['OEM', 'oem', 'ODM', 'odm', 'Philips', 'KORVEX', 'Sinexcel', 'Không hiệu Pro'];
  check(
    'V9-1b: laKhongCoHieu KHÔNG chặn OEM, ODM (#725) và nhãn hiệu thật',
    giuLai.every((v) => laKhongCoHieu(v) === false),
    giuLai.filter((v) => laKhongCoHieu(v)),
  );

  const coBan = {
    tenHang: 'Đèn bàn LED pin sạc cảm ứng gấp gọn',
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: 'Mới 100%',
  };
  for (const b of ['Không hiệu', 'Không nhãn hiệu', 'No brand', 'Unbranded', 'N/A', 'Không có']) {
    const r = composeWithMeta({ ...coBan, nhanHieu: b });
    check(`V9-1c: compose bỏ nhãn phủ nhận "${b}"`, !/nhãn hiệu/i.test(r.text), r.text);
  }
  for (const b of ['OEM', 'Philips']) {
    const r = composeWithMeta({ ...coBan, nhanHieu: b });
    check(`V9-1d: compose GIỮ nhãn hiệu "${b}"`, r.text.includes(`nhãn hiệu ${b}`), r.text);
  }
}

// ═══ 2. Ca chuẩn #2776 §6: Đèn bàn LED pin sạc 94052190 vượt 200 ký tự ════════════════════════════════════════════
const DEN_BAN_9405 = {
  tenHang: 'Đèn bàn LED pin sạc cảm ứng gập gọn điều chỉnh góc chiếu',
  nhanHieu: 'Không hiệu',
  chapterSpecific: { voltage: '5V', power: '5W', lightType: 'LED' },
  thongSoKyThuat: ['Dung lượng pin 2000mAh', 'Nhiệt độ màu 3000K-6000K', '3 chế độ sáng cảm ứng'],
  thanhPhanCauTao: 'vỏ nhựa ABS kết hợp hợp kim nhôm sơn tĩnh điện',
  congDung: 'chiếu sáng bàn học và bàn làm việc trong nhà',
  xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
  tinhTrang: 'Mới 100%',
  donViTinh: 'Cái',
};

{
  // Đo trực tiếp qua composeWithMeta với cùng tuỳ chọn của nhóm 9405 (keepSpecs + keepCongDung)
  const r = composeWithMeta(DEN_BAN_9405, { keepSpecs: true, keepCongDung: true });
  check('V9-2a: ca 9405 bản đầy đủ > 200 ký tự (ca thử có ý nghĩa)', r.fullLength > ECUS_MAX_LENGTH && r.truncated === true, { fullLength: r.fullLength, len: r.length });
  check('V9-2b: câu khai ≤ 200 ký tự, kết thúc đúng "xuất xứ Trung Quốc; Mới 100%"', r.length <= ECUS_MAX_LENGTH && r.text.endsWith('xuất xứ Trung Quốc; Mới 100%'), { len: r.length, text: r.text });
  check('V9-2c: KHÔNG chứa "nhãn hiệu Không hiệu"', !/nhãn hiệu\s+không hiệu/i.test(r.text) && !/nhãn hiệu/i.test(r.text), r.text);
  check('V9-2d: GIỮ ĐƯỢC công dụng bắt buộc của nhóm 9405', r.text.includes('công dụng: chiếu sáng bàn học và bàn làm việc trong nhà') && !r.dropped.includes('congDung'), { text: r.text, dropped: r.dropped });
  check('V9-2e: CỨU & GIỮ ĐƯỢC điện áp 5V và công suất 5W từ chapterSpecific (dù không truyền trong thongSoKyThuat)', /\b5V\b/.test(r.text) && /\b5W\b/.test(r.text), r.text);
  check('V9-2f: lightType="LED" đã có trong tenHang nên không bị lặp vào khối thông số', !/thông số:[^;]*\bLED\b/i.test(r.text), r.text);
  check('V9-2g: thành phần (không bắt buộc ở 9405) và thông số phụ bị cắt trước công dụng', r.dropped.includes('thongSoKyThuat[item]') && r.dropped.includes('thanhPhanCauTao'), r.dropped);

  // Đường dự phòng (uuTien: 'duPhong') cũng bảo vệ congDung + 5V/5W cho 9405
  const rDp = composeWithMeta(DEN_BAN_9405, { keepSpecs: true, keepCongDung: true, uuTien: 'duPhong' });
  check('V9-2h: nhánh dự phòng 9405 vẫn ≤ 200, giữ công dụng + 5V + 5W, bỏ Không hiệu', rDp.length <= ECUS_MAX_LENGTH && rDp.text.includes('công dụng: chiếu sáng bàn học và bàn làm việc trong nhà') && /\b5V\b/.test(rDp.text) && /\b5W\b/.test(rDp.text) && !/không hiệu/i.test(rDp.text), { text: rDp.text, dropped: rDp.dropped });
}

// ═══ 3. Qua describeProduct thật: validateOnly + đường AI giả lập (94052190) ══════════════════════════════════════
{
  const outVo = await describeProduct({
    hsCode: '94052190',
    validateOnly: true,
    declaration: { ...DEN_BAN_9405 },
  });
  const jVo = outVo.json;
  const tVo = jVo.customsDescription;
  const wLenVo = (jVo.compliance.warnings || []).find((w) => w.code === 'LENGTH_EXCEEDED');
  check('V9-3a: describeProduct validateOnly 94052190 trả 200, câu khai ≤ 200 + đuôi chuẩn', outVo.status === 200 && tVo.length <= ECUS_MAX_LENGTH && tVo.endsWith('xuất xứ Trung Quốc; Mới 100%'), { status: outVo.status, len: tVo.length, tVo });
  check('V9-3b: validateOnly 94052190 không có "nhãn hiệu Không hiệu", giữ công dụng + 5V + 5W', !/nhãn hiệu\s+không hiệu/i.test(tVo) && tVo.includes('công dụng: chiếu sáng bàn học và bàn làm việc trong nhà') && /\b5V\b/.test(tVo) && /\b5W\b/.test(tVo), tVo);
  check('V9-3c: validateOnly LENGTH_EXCEEDED khớp 100% descriptionMeta.fullLength và length', Boolean(wLenVo) && wLenVo.message.includes(`${jVo.descriptionMeta.fullLength} ký tự`) && wLenVo.message.includes(`còn ${jVo.descriptionMeta.length}`) && jVo.descriptionMeta.length === tVo.length, { wLenVo, meta: jVo.descriptionMeta });
  check('V9-3d: validateOnly không cảnh báo SPEC_DROPPED giả khi 5V và 5W vẫn còn trong câu khai', !(jVo.compliance.warnings || []).some((w) => w.code === 'SPEC_DROPPED'), (jVo.compliance.warnings || []).map((w) => w.code));

  // Đường AI giả lập (callLLMJson mock trả đúng cấu trúc #2776 §6)
  let llmCalls = 0;
  llmTier.callLLMJson = async () => {
    llmCalls += 1;
    return {
      model: 'gia-lap-v9',
      provider: 'gia-lap',
      json: { declaration: { ...DEN_BAN_9405 } },
    };
  };
  const outAi = await describeProduct({
    hsCode: '94052190',
    productName: DEN_BAN_9405.tenHang,
    origin: 'CN',
    condition: 'Mới 100%',
  });
  const jAi = outAi.json;
  const tAi = jAi.customsDescription;
  const wLenAi = (jAi.compliance.warnings || []).find((w) => w.code === 'LENGTH_EXCEEDED');
  check('V9-3e: describeProduct đường AI giả lập 94052190 chạy qua mock LLM (degraded false)', outAi.status === 200 && jAi.degraded === false && llmCalls === 1, { status: outAi.status, degraded: jAi.degraded, llmCalls });
  check('V9-3f: đường AI 94052190 câu khai ≤ 200, bỏ Không hiệu, giữ công dụng + 5V + 5W', tAi.length <= ECUS_MAX_LENGTH && tAi.endsWith('xuất xứ Trung Quốc; Mới 100%') && !/nhãn hiệu\s+không hiệu/i.test(tAi) && tAi.includes('công dụng: chiếu sáng bàn học và bàn làm việc trong nhà') && /\b5V\b/.test(tAi) && /\b5W\b/.test(tAi), { len: tAi.length, tAi });
  check('V9-3g: đường AI 94052190 LENGTH_EXCEEDED khớp 100% descriptionMeta.fullLength / length', Boolean(wLenAi) && wLenAi.message.includes(`${jAi.descriptionMeta.fullLength} ký tự`) && wLenAi.message.includes(`còn ${jAi.descriptionMeta.length}`) && jAi.descriptionMeta.length === tAi.length, { wLenAi, meta: jAi.descriptionMeta });
  check('V9-3h: đường AI 94052190 vẫn giữ đủ declaration.chapterSpecific sau khi ghép câu khai', jAi.declaration.chapterSpecific?.voltage === '5V' && jAi.declaration.chapterSpecific?.power === '5W' && Boolean(jAi.declaration.chapterSpecific?.application), jAi.declaration.chapterSpecific);
}

// ═══ 4. Ca ngược & biên: công dụng lặp ý, chống trùng lặp, cắt bất khả kháng, keepMaterial ═════════════════════════
{
  // 4a. Công dụng lặp ý (KHÔNG trùng nguyên cụm nên khuLap giữ lại, nhưng tyLeLapY >= 0.6) → kể cả keepCongDung: true
  // vẫn bị bỏ ĐẦU TIÊN để khỏi lãng phí ký tự (#725 lỗi 41).
  const lapY = {
    tenHang: 'Đèn bàn LED dùng chiếu sáng không gian bàn học và góc làm việc trong phòng học gia đình',
    nhanHieu: 'VELTRA',
    model: 'DL-505',
    thongSoKyThuat: ['Điện áp 5V', 'Công suất 5W'],
    congDung: 'Chiếu sáng an toàn cho bàn học và bàn làm việc trong nhà',
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: 'Mới 100%',
  };
  const tl = tyLeLapY(lapY.tenHang, lapY.congDung);
  const rLap = composeWithMeta(lapY, { keepSpecs: true, keepCongDung: true });
  check('V9-4a: công dụng lặp ý (tyLeLapY >= 0.6) dù keepCongDung=true vẫn bị bỏ đầu tiên, giữ nhãn hiệu + model', tl >= 0.6 && !rLap.trungLap.includes('congDung') && rLap.length <= ECUS_MAX_LENGTH && rLap.dropped[0] === 'congDung' && !/công dụng:/.test(rLap.text) && rLap.text.includes('nhãn hiệu VELTRA') && rLap.text.includes('model DL-505'), { tl, text: rLap.text, dropped: rLap.dropped, trungLap: rLap.trungLap });

  // 4b. Không trùng lặp khi chapterSpecific.voltage = "5V" đã có sẵn trong tenHang hoặc thongSoKyThuat
  const trungTen = rutThongSoTuChapterSpecific({
    tenHang: 'Đèn bàn LED 5V pin sạc',
    chapterSpecific: { voltage: '5V', power: '5W', application: 'chiếu sáng', material: 'nhựa ABS', modelNumber: 'X1', brand: 'ABC' },
  }, []);
  check('V9-4b: không rút 5V đã có trong tenHang và bỏ qua các khoá CHAPTER_SPEC_BO_QUA (application/material/modelNumber/brand)', JSON.stringify(trungTen) === JSON.stringify(['5W']), trungTen);

  const trungSpecs = rutThongSoTuChapterSpecific({
    tenHang: 'Đèn bàn LED pin sạc',
    chapterSpecific: { voltage: '5V', inputVoltage: '5 V', power: '5W', ratedPower: '5W' },
  }, ['Điện áp: 5V']);
  check('V9-4c: không rút giá trị đã có trong thongSoKyThuat ("5V" / "5 V") và khử trùng giữa các khoá chapterSpecific ("5W")', JSON.stringify(trungSpecs) === JSON.stringify(['5W']), trungSpecs);

  // 4d. Cắt bất khả kháng (tenHang > 200 ký tự): điện áp 5V chỉ nằm trong chapterSpecific vẫn được cứu vào câu khai!
  const tenSieuDai = 'Đèn bàn LED pin sạc cảm ứng gập gọn đa năng tích hợp đế sạc không dây chuẩn Qi và màn hình đồng hồ lịch vạn niên đo nhiệt độ phòng làm việc dùng trong gia đình, ký túc xá và văn phòng hiện đại kèm cáp USB Type-C tiện lợi';
  const rDai = composeWithMeta({
    tenHang: tenSieuDai,
    nhanHieu: 'Không hiệu',
    chapterSpecific: { voltage: '5V', power: '5W' },
    thongSoKyThuat: ['Dung lượng pin 2000mAh'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: 'Mới 100%',
  }, { keepSpecs: true, keepCongDung: true });
  check('V9-4d: tenHang > 200 ký tự (cắt bất khả kháng) vẫn cứu được 5V và 5W từ chapterSpecific, ≤ 200, giữ đuôi', tenSieuDai.length > 200 && rDai.length <= ECUS_MAX_LENGTH && /\b5V\b/.test(rDai.text) && /\b5W\b/.test(rDai.text) && rDai.text.endsWith('xuất xứ Trung Quốc; Mới 100%'), { len: rDai.length, text: rDai.text });

  // 4e. keepMaterial=true bảo vệ thành phần trước công dụng không bắt buộc
  const giuVatLieu = {
    tenHang: 'Tấm ốp bảo vệ công nghiệp đúc khuôn chịu nhiệt độ cao dùng cho thiết bị điện',
    nhanHieu: 'KORVEX',
    model: 'PL-900',
    thanhPhanCauTao: 'nhựa kỹ thuật PA66 pha 30% sợi thủy tinh chống cháy',
    congDung: 'che chắn bụi bẩn cho cụm dây cáp phía sau tủ máy',
    quyCach: 'đóng thùng carton 50 tấm mỗi kiện tiêu chuẩn',
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: 'Mới 100%',
  };
  const rMat = composeWithMeta(giuVatLieu, { keepMaterial: true });
  check('V9-4e: keepMaterial=true giữ thành phần và bỏ quyCach/congDung trước', rMat.length <= ECUS_MAX_LENGTH && rMat.text.includes('thành phần: nhựa kỹ thuật PA66 pha 30% sợi thủy tinh chống cháy') && !rMat.dropped.includes('thanhPhanCauTao') && rMat.dropped.includes('quyCach') && rMat.dropped.includes('congDung'), { text: rMat.text, dropped: rMat.dropped });

  // 4f. keepSpecs=false + keepMaterial=true với 1 thông số phụ: phải bỏ thông số phụ TRƯỚC model/nhanHieu/thanhPhanCauTao!
  const matKhongKeepSpecs = {
    tenHang: 'Vỏ ốp bảo vệ cụm đầu nối dạng khuôn đúc dùng cho tủ điện công nghiệp',
    nhanHieu: 'KORVEX',
    model: 'VO-880',
    thanhPhanCauTao: 'nhựa kỹ thuật PA66 pha sợi thủy tinh chống cháy',
    thongSoKyThuat: ['Màu đen nhám tiêu chuẩn'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: 'Mới 100%',
  };
  const rMatNoSpec = composeWithMeta(matKhongKeepSpecs, { keepSpecs: false, keepMaterial: true });
  check('V9-4f: { keepSpecs: false, keepMaterial: true } bỏ thông số phụ trước, giữ thành phần + model + nhãn hiệu', rMatNoSpec.fullLength > ECUS_MAX_LENGTH && rMatNoSpec.length <= ECUS_MAX_LENGTH && rMatNoSpec.dropped.includes('thongSoKyThuat') && !rMatNoSpec.dropped.includes('thanhPhanCauTao') && rMatNoSpec.text.includes('thành phần: nhựa kỹ thuật PA66 pha sợi thủy tinh chống cháy') && rMatNoSpec.text.includes('model VO-880') && rMatNoSpec.text.includes('nhãn hiệu KORVEX'), { text: rMatNoSpec.text, dropped: rMatNoSpec.dropped, fullLength: rMatNoSpec.fullLength });

  // 4g. congDungLapY=true ĐỒNG THỜI keepMaterial=true: bỏ công dụng lặp ý trước nhưng VẪN bảo vệ thành phần!
  const lapYVaMaterial = {
    tenHang: 'Vỏ ốp bảo vệ đầu nối chống bụi cho tủ điện công nghiệp ngoài trời',
    nhanHieu: 'KORVEX',
    model: 'VO-990',
    thanhPhanCauTao: 'nhựa kỹ thuật PA66 pha sợi thủy tinh chống cháy',
    congDung: 'Bảo vệ chống bụi cho đầu nối tủ điện công nghiệp',
    thongSoKyThuat: ['Màu xám nhám công nghiệp tiêu chuẩn nhà máy'],
    xuatXu: { code: 'CN', nameVi: 'Trung Quốc' },
    tinhTrang: 'Mới 100%',
  };
  const tlMat = tyLeLapY(lapYVaMaterial.tenHang, lapYVaMaterial.congDung);
  const rLapMat = composeWithMeta(lapYVaMaterial, { keepSpecs: false, keepCongDung: true, keepMaterial: true });
  check('V9-4g: congDungLapY=true + keepMaterial=true vẫn bỏ công dụng lặp ý đầu tiên và giữ được thành phần bắt buộc', tlMat >= 0.6 && !rLapMat.trungLap.includes('congDung') && rLapMat.length <= ECUS_MAX_LENGTH && rLapMat.dropped[0] === 'congDung' && !rLapMat.dropped.includes('thanhPhanCauTao') && rLapMat.text.includes('thành phần: nhựa kỹ thuật PA66 pha sợi thủy tinh chống cháy'), { tlMat, text: rLapMat.text, dropped: rLapMat.dropped, trungLap: rLapMat.trungLap });

  // 4h. rutThongSoTuChapterSpecific lọc sạch số trần, chuỗi < 2 ký tự, N/A/không rõ, composition và giá trị đã có ở thanhPhanCauTao
  const locSach = rutThongSoTuChapterSpecific({
    tenHang: 'Áo thun dệt kim cổ tròn tay ngắn',
    thanhPhanCauTao: '100% cotton',
    chapterSpecific: {
      poleCount: 2,
      composition: '100% cotton',
      fiberContent: '100% cotton',
      voltage: '5V',
      lightType: 'N/A',
      extra: 'không rõ',
      unknownField: 'unknown',
      dashField: '--',
      shortChar: 'L',
      bare: '12',
      bareDecimal: '12.5',
    },
  }, []);
  check('V9-4h: rutThongSoTuChapterSpecific lọc số trần, < 2 ký tự, N/A/không rõ/unknown/--, composition và trùng thanhPhanCauTao → chỉ trả ["5V"]', JSON.stringify(locSach) === JSON.stringify(['5V']), locSach);
}

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
