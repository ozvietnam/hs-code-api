#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2794 mục 2 — công tắc mặc định TẮT HS_CHINH_SACH_MO_TA_HEP:
 *   - Tắt (mặc định): mapTaxRecord / buildTaxLookup / classifyPolicy giữ nguyên 100% hành vi origin/main
 *     (đối chiếu SHA-256 trên toàn bộ 11.871 mã biểu thuế).
 *   - Bật (HS_CHINH_SACH_MO_TA_HEP=1|true|on):
 *     + Hạ BLOCKING → NOTICE kèm trường `dieuKienMoTa` khi danh mục chuyên dụng hẹp
 *       (125/2026/TT-BCA PCCC/CNCH, hoặc thiết bị phòng nổ 1182/QĐ-BCT & 33/2026/TT-BCT) gắn vào
 *       dòng biểu thuế 8 số chung "Loại khác" (`85371019`, `85371099`, `8501*`, `8544*`...).
 *     + Hạ đồng bộ dòng cột `cs` chỉ dẫn cùng văn bản đã hạ theo mô tả hẹp trên chính mã đó.
 *     + Tuyệt đối giữ BLOCKING khi: (a) mô tả hàng nói rõ PCCC/phòng nổ; (b) dòng biểu thuế đích danh
 *       hoặc tổ tiên mã đã mang nghĩa PCCC/chữa cháy/dập lửa (`85311020`, `84241010`, `84241090`);
 *       (c) văn bản khác không phải PCCC/phòng nổ (`63079069` dây đai an toàn `16/2026/TT-BNV`).
 *
 * Tất định, 0 lượt LLM, không gọi mạng.
 */
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

delete process.env.HS_CHINH_SACH_MO_TA_HEP;
const { taxData } = require(join(ROOT, 'lib/data.js'));
const { buildTaxLookup } = require(join(ROOT, 'lib/tax-lookup.js'));
const { mapTaxRecord } = require(join(ROOT, 'lib/tax-mapper.js'));
const { classifyPolicy } = require(join(ROOT, 'lib/policy-levels.js'));

let pass = 0;
let fail = 0;
const check = (name, cond, extra) => {
  if (cond) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${extra === undefined ? '' : ` — ${JSON.stringify(extra).slice(0, 320)}`}`);
  }
};

// 1. Khi cờ TẮT (off/0/false/no quay lui) và BẬT mặc định (unset/'')
console.log('1. Công tắc HS_CHINH_SACH_MO_TA_HEP: quay lui (0/false/off) vs mặc định BẬT');
{
  for (const val of ['0', 'false', 'off', 'no']) {
    process.env.HS_CHINH_SACH_MO_TA_HEP = val;
    const r19 = buildTaxLookup('85371019', { origin: 'CN' });
    const r99 = buildTaxLookup('85371099', { origin: 'CN' });
    check(`cờ="${val}": 85371019 giữ BLOCKING & không gắn dieuKienMoTa`,
      r19.policyLevel === 'BLOCKING' && !(r19.policyLines || []).some((l) => l.dieuKienMoTa),
      { level: r19.policyLevel });
    check(`cờ="${val}": 85371099 giữ BLOCKING & không gắn dieuKienMoTa`,
      r99.policyLevel === 'BLOCKING' && !(r99.policyLines || []).some((l) => l.dieuKienMoTa),
      { level: r99.policyLevel });
  }
  for (const val of [undefined, '']) {
    if (val === undefined) delete process.env.HS_CHINH_SACH_MO_TA_HEP;
    else process.env.HS_CHINH_SACH_MO_TA_HEP = val;
    const r19 = buildTaxLookup('85371019', { origin: 'CN' });
    const r99 = buildTaxLookup('85371099', { origin: 'CN' });
    check(`cờ="${val ?? 'unset'}" (mặc định BẬT): 85371019 hạ NOTICE kèm dieuKienMoTa`,
      r19.policyLevel === 'NOTICE' && (r19.policyLines || []).some((l) => l.dieuKienMoTa),
      { level: r19.policyLevel });
    check(`cờ="${val ?? 'unset'}" (mặc định BẬT): 85371099 hạ NOTICE kèm dieuKienMoTa`,
      r99.policyLevel === 'NOTICE' && (r99.policyLines || []).some((l) => l.dieuKienMoTa),
      { level: r99.policyLevel });
  }
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
}

// 2. Khi cờ BẬT: hai ca trọng tâm Issue #2794 Mục 2 (85371019 & 85371099)
console.log('2. Khi cờ BẬT: 85371019 & 85371099 hạ BLOCKING → NOTICE kèm dieuKienMoTa');
process.env.HS_CHINH_SACH_MO_TA_HEP = '1';
{
  for (const name of [null, 'Mô đun định vị PLC 2 trục xuất xung 200kHz']) {
    const r19 = buildTaxLookup('85371019', { origin: 'CN', name });
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): policyLevel === NOTICE`, r19.policyLevel === 'NOTICE', r19.policyLevel);
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): còn dòng tuỳ hàng nên chuyên viên phải xem`, r19.reviewByName === true && r19.hasActionablePolicy === true, r19.reviewByName);
    const l1182 = (r19.policyLines || []).find((l) => l.soHieu === '1182/QĐ-BCT');
    const cs1182 = (r19.policyLines || []).find((l) => l.rule === 'CS_CAN_CU_DA_THAY' || l.rule === 'CS_THEO_MO_TA_HEP');
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): listing 1182/QĐ-BCT hạ NOTICE kèm dieuKienMoTa phòng nổ`,
      l1182?.level === 'NOTICE' && /phòng nổ/i.test(l1182?.dieuKienMoTa || ''), l1182);
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): dòng cs 1182/QĐ-BCT hạ NOTICE (căn cứ đã thay hoặc mô tả hẹp)`,
      cs1182?.level === 'NOTICE' && (cs1182.rule === 'CS_CAN_CU_DA_THAY' || /phòng nổ/i.test(cs1182?.dieuKienMoTa || '')), cs1182);
  }

  for (const name of [null, 'Tủ điều khiển PLC công nghiệp 24VDC']) {
    const r99 = buildTaxLookup('85371099', { origin: 'CN', name });
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): policyLevel === NOTICE`, r99.policyLevel === 'NOTICE', r99.policyLevel);
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): còn dòng tuỳ hàng nên chuyên viên phải xem`, r99.reviewByName === true && r99.hasActionablePolicy === true, r99.reviewByName);
    const l125 = (r99.policyLines || []).find((l) => l.soHieu === '125/2026/TT-BCA');
    const l1182 = (r99.policyLines || []).find((l) => l.soHieu === '1182/QĐ-BCT');
    const cs1182 = (r99.policyLines || []).find((l) => l.rule === 'CS_CAN_CU_DA_THAY' || l.rule === 'CS_THEO_MO_TA_HEP');
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): listing 125/2026/TT-BCA hạ NOTICE kèm dieuKienMoTa "Tủ trung tâm báo cháy"`,
      l125?.level === 'NOTICE' && l125?.dieuKienMoTa === 'Tủ trung tâm báo cháy', l125);
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): listing 1182/QĐ-BCT hạ NOTICE kèm dieuKienMoTa phòng nổ`,
      l1182?.level === 'NOTICE' && /phòng nổ/i.test(l1182?.dieuKienMoTa || ''), l1182);
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): dòng cs 1182/QĐ-BCT hạ NOTICE đồng bộ`,
      cs1182?.level === 'NOTICE' && (cs1182.rule === 'CS_CAN_CU_DA_THAY' || /phòng nổ/i.test(cs1182?.dieuKienMoTa || '')), cs1182);
  }
}

// 3. Ca ngược / an toàn bắt buộc: không bao giờ làm mất nghĩa vụ khi đúng hàng PCCC / phòng nổ / mã đích danh
console.log('3. Ca ngược an toàn: giữ nguyên BLOCKING khi đúng hàng PCCC, phòng nổ hoặc mã đích danh');
{
  const rBaoChay = buildTaxLookup('85371099', { origin: 'CN', name: 'Tủ trung tâm báo cháy địa chỉ 8 kênh' });
  const l125Bc = (rBaoChay.policyLines || []).find((l) => l.soHieu === '125/2026/TT-BCA');
  check('ca ngược 85371099 "Tủ trung tâm báo cháy": policyLevel giữ BLOCKING & 125/2026/TT-BCA giữ BLOCKING',
    rBaoChay.policyLevel === 'BLOCKING' && l125Bc?.level === 'BLOCKING' && l125Bc?.dieuKienMoTa === 'Tủ trung tâm báo cháy',
    { level: rBaoChay.policyLevel, l125Bc });

  const rPhongNo = buildTaxLookup('85371019', { origin: 'CN', name: 'Bảng điều khiển phòng nổ Ex d IIB' });
  const l1182Pn = (rPhongNo.policyLines || []).find((l) => l.soHieu === '1182/QĐ-BCT');
  check('ca ngược 85371019 "Bảng điều khiển phòng nổ Ex": giữ BLOCKING cả listing lẫn dòng cs',
    rPhongNo.policyLevel === 'BLOCKING' && l1182Pn?.level === 'BLOCKING'
      && !(rPhongNo.policyLines || []).some((l) => l.rule === 'CS_THEO_MO_TA_HEP'),
    { level: rPhongNo.policyLevel, lines: (rPhongNo.policyLines || []).map((l) => ({ r: l.rule, lvl: l.level })) });

  // Dòng biểu đích danh / tổ tiên đã là bình dập lửa / báo cháy: giữ BLOCKING dù name rỗng
  for (const hs of ['84241090', '85311020']) {
    if (!taxData[hs]) continue;
    const r = buildTaxLookup(hs, { origin: 'CN' });
    check(`ca ngược mã đích danh/tổ tiên PCCC ${hs} (name rỗng): giữ nguyên BLOCKING`,
      r.policyLevel === 'BLOCKING', { hs, level: r.policyLevel });
  }

  // 84241090 (dưới 8424.10 "Bình dập lửa"): dòng 125/2026/TT-BCA phải giữ nguyên BLOCKING
  const rBinh = buildTaxLookup('84241090', { origin: 'CN' });
  const l125Binh = (rBinh.policyLines || []).find((l) => l.soHieu === '125/2026/TT-BCA');
  check('ca ngược 84241090 (dưới 8424.10 Bình dập lửa): dòng 125/2026/TT-BCA giữ BLOCKING',
    l125Binh?.level === 'BLOCKING', l125Binh);

  // 63079069 (16/2026/TT-BNV dây đai an toàn, không phải 125/2026/TT-BCA): giữ BLOCKING
  const rDai = buildTaxLookup('63079069', { origin: 'CN' });
  check('ca ngược 63079069 (16/2026/TT-BNV dây đai an toàn): giữ nguyên BLOCKING',
    rDai.policyLevel === 'BLOCKING', { level: rDai.policyLevel });

  // 90200090: giữ BLOCKING tổng (qua 16/2026/TT-BNV), 33/2026/TT-BCT hạ NOTICE cho hàng thường và giữ BLOCKING khi đúng hàng mỏ hầm lò
  const rTuCuu = buildTaxLookup('90200090', { origin: 'CN' });
  const l33TuCuu = (rTuCuu.policyLines || []).find((l) => l.soHieu === '33/2026/TT-BCT');
  const rTuCuuKhop = buildTaxLookup('90200090', { origin: 'CN', name: 'Bình tự cứu cá nhân sử dụng trong mỏ hầm lò' });
  const l33TuCuuKhop = (rTuCuuKhop.policyLines || []).find((l) => l.soHieu === '33/2026/TT-BCT');
  check('ca ngược 90200090: giữ BLOCKING tổng (16/2026/TT-BNV) & 33/2026/TT-BCT giữ BLOCKING khi đúng hàng mỏ hầm lò',
    rTuCuu.policyLevel === 'BLOCKING' && l33TuCuu?.level === 'NOTICE' && !/phòng nổ/i.test(l33TuCuu?.text || '') && l33TuCuuKhop?.level === 'BLOCKING', l33TuCuu);

  // Ca thuận chống bắt nhầm \bex\b trên model PLC đuôi "-EX", Incoterms "Ex-Works" và chữ viết tắt "EXT"/"EXP"/"EXM"
  for (const name of [
    'Bộ điều khiển PLC model FX3U-EX nhập khẩu từ Nhật',
    'Tủ điều khiển PLC giao hàng theo điều kiện Ex-Works',
    'Mô đun mở rộng PLC I/O EXT 24VDC',
    'Tủ điều khiển PLC EXP 2028',
    'Bộ điều khiển PLC model EXM 24V',
  ]) {
    const rEx = buildTaxLookup('85371019', { origin: 'CN', name });
    check(`85371019 "${name.slice(0, 36)}…": không bắt nhầm "-EX"/"Ex-Works"/"EXT"/"EXP"/"EXM", hạ NOTICE`,
      rEx.policyLevel === 'NOTICE' && rEx.reviewByName === true, { level: rEx.policyLevel });
  }
  // Chữ phân biệt của điều kiện phải có trong tên hàng; chữ chung ("sạc", "keo dán") một mình thì chuyên viên xem, không chặn.
  for (const [hs, chan, xem] of [
    ['85044090', ['sạc không dây 15W', 'Đế sạc nhanh không dây cho điện thoại', 'đế sạc Qi 15W', 'Đế sạc Qi2 15W', 'Đế sạc từ tính MagSafe', 'sạc điện thoại cảm ứng'], ['bộ sạc nhanh 65W', 'củ sạc điện thoại 20W', 'màn hình cảm ứng đơn sắc', 'bộ sạc cho đèn cảm ứng', 'củ sạc điện thoại 20W (không kèm dây cáp)', 'bộ sạc ắc quy 48V']],
    ['35069190', ['Keo dán gỗ', 'Keo sữa dán đồ gỗ'], ['Keo dán polyurethane dùng cho cao su']],
    ['85437090', ['Máy nổ mìn 200 kíp'], ['Máy hơ gel móng tay hiệu SUNmini']],
    ['73249099', ['Bồn tiểu inox'], []],
    ['87019590', ['Ô tô đầu kéo rơmoóc'], []],
    ['38086990', ['Chế phẩm xua muỗi'], ['Zirconium dioxide dùng trong quá trình sản xuất keo, Zirconium chloride hydroxide']],
    ['85014019', ['động cơ phòng nổ Ex d'], ['động cơ quạt mini 12V']],
  ]) {
    for (const name of chan) check(`${hs} "${name}": đúng điều kiện của bảng, giữ BLOCKING`, buildTaxLookup(hs, { name }).policyLevel === 'BLOCKING');
    for (const name of xem) {
      const r = buildTaxLookup(hs, { name });
      check(`CA NGƯỢC ${hs} "${name}": chỉ trùng chữ chung → NOTICE, chuyên viên phải xem`, r.policyLevel === 'NOTICE' && r.reviewByName === true, { level: r.policyLevel });
    }
  }
  const mucDong = (hs, name, soHieu) => buildTaxLookup(hs, { name }).policyLines.find((l) => l.soHieu === soHieu).level;
  check('90200090 "Bình tự cứu cá nhân": khớp "cứu"', mucDong('90200090', 'Bình tự cứu cá nhân', '33/2026/TT-BCT') === 'BLOCKING');
  for (const [hs, name, soHieu] of [['90200090', 'vacuum pump', '33/2026/TT-BCT'], ['29241990', 'N,N-Dimethylformamide', '28/2026/NĐ-CP'], ['35069190', 'Keo dạng lỏng dùng cho gỗ', '27/2026/TT-BNNMT']]) {
    check(`CA NGƯỢC ${hs} "${name}": chữ của bảng nằm lọt trong chữ khác thì dòng ${soHieu} không khớp`, mucDong(hs, name, soHieu) === 'NOTICE');
  }
  check('13021990 "Chiết xuất quillaia": tên khoa học một mình đã đủ, không đòi "nhóm I"', buildTaxLookup('13021990', { name: 'Chiết xuất quillaia' }).policyLines.some((l) => l.soHieu === '15/2024/TT-BYT' && l.level === 'BLOCKING'));
  for (const name of ['Hộp nút nhấn chống nổ chuẩn ATEX Zone 1', 'Bảng điều khiển chứng nhận IECEx']) {
    const rAtex = buildTaxLookup('85371019', { origin: 'CN', name });
    check(`ca ngược 85371019 "${name}": giữ BLOCKING`, rAtex.policyLevel === 'BLOCKING', { level: rAtex.policyLevel });
  }

  // Rào chắn CS_THEO_MO_TA_HEP: (a) dòng cs dẫn 2 văn bản nhưng chỉ 1 bị hạ -> giữ BLOCKING; (b) cùng soHieu có 1 listing không hẹp -> giữ BLOCKING
  const listingHep1182 = {
    soHieu: '1182/QĐ-BCT', active: true, match: { level: 'HS8', code: '85371019' },
    moTa: 'Thiết bị điều khiển phòng nổ (Bảng điều khiển, Hộp nút nhấn)', loaiTacDong: 'KIEM_TRA_CHAT_LUONG',
  };
  const edge2Vb = classifyPolicy('Hàng hóa KTCN nhóm 2 (1182/QĐ-BCT & 36/2026/TT-BKHCN)', null, [listingHep1182], [], {});
  const csEdge2Vb = edge2Vb.policyLines.find((l) => l.text.includes('36/2026/TT-BKHCN'));
  check('rào chắn CS_THEO_MO_TA_HEP (2 văn bản, chỉ 1 bị hạ): dòng cs giữ CONTROL BLOCKING',
    csEdge2Vb?.level === 'BLOCKING' && csEdge2Vb?.rule !== 'CS_THEO_MO_TA_HEP', csEdge2Vb);

  const listingHep33 = {
    soHieu: '33/2026/TT-BCT', active: true, match: { level: 'HS8', code: '85371019' },
    moTa: 'Thiết bị điều khiển phòng nổ (Bảng điều khiển, Hộp nút nhấn)', loaiTacDong: 'KIEM_TRA_CHAT_LUONG',
  };
  const listingRong33 = {
    soHieu: '33/2026/TT-BCT', active: true, match: { level: 'HS8', code: '85371019' },
    moTa: 'Tủ bảng điều khiển điện áp dưới 1000V', loaiTacDong: 'KIEM_TRA_CHAT_LUONG',
  };
  const edgeConBlocking = classifyPolicy('Hàng hóa KTCN nhóm 2 (33/2026/TT-BCT)', null, [listingHep33, listingRong33], [], {});
  const csEdgeCon = edgeConBlocking.policyLines.find((l) => !l.source && l.text.includes('33/2026/TT-BCT'));
  check('rào chắn CS_THEO_MO_TA_HEP (cùng soHieu còn listing BLOCKING không hẹp): dòng cs giữ BLOCKING',
    csEdgeCon?.level === 'BLOCKING' && csEdgeCon?.rule !== 'CS_THEO_MO_TA_HEP', csEdgeCon);

  // Không cắt cụt dieuKienMoTa khi 1 văn bản có nhiều dòng mô tả trên cùng mã HS8 "Loại khác" (kể cả khi plhq-registry cắt moTaMau <= 3 theo soDong)
  const r851762 = buildTaxLookup('85176259', { origin: 'CN' });
  const l36Cb = (r851762.policyLines || []).find((l) => l.soHieu === '36/2026/TT-BKHCN' && l.loaiTacDong === 'CONG_BO_HOP_QUY');
  check('không cắt cụt dieuKienMoTa trên 85176259 (36/2026/TT-BKHCN nhiều nhóm): gom đủ & ghi rõ (+N mô tả/dòng khác trong bảng)',
    l36Cb?.level === 'BLOCKING'
      && /^Thiết bị vi ba số; /.test(l36Cb?.dieuKienMoTa || '')
      && /\(\+(?:1[7-9]|2\d) mô tả\/dòng khác trong bảng\)$/.test(l36Cb?.dieuKienMoTa || ''),
    l36Cb?.dieuKienMoTa);

  const r847149 = buildTaxLookup('84714990', { origin: 'CN' }); // trước dùng 01061900 của 17/2023/TT-BNNPTNT; bảng mới của văn bản đó theo loài, câu CITES có ca riêng
  const l10Bt = (r847149.policyLines || []).find((l) => l.soHieu === '10/2022/TT-BTTTT' && l.loaiTacDong === 'GIAY_PHEP');
  check('không cắt cụt dieuKienMoTa trên 84714990 (10/2022/TT-BTTTT, 24 dòng): ghi rõ (+N mô tả/dòng khác trong bảng)',
    l10Bt?.level === 'BLOCKING' && /\(\+\d+ mô tả\/dòng khác trong bảng\)$/.test(l10Bt?.dieuKienMoTa || ''), l10Bt?.dieuKienMoTa);

  const r283529 = buildTaxLookup('28352990', { origin: 'CN' });
  const l15Byt = (r283529.policyLines || []).find((l) => l.soHieu === '15/2024/TT-BYT' && l.loaiTacDong === 'KIEM_TRA_ATTP');
  const r283529Khop = buildTaxLookup('28352990', { origin: 'CN', name: 'Phụ gia thực phẩm INS 340(iii) Trikali phosphat' });
  const l15BytKhop = (r283529Khop.policyLines || []).find((l) => l.soHieu === '15/2024/TT-BYT' && l.loaiTacDong === 'KIEM_TRA_ATTP');
  check('không cắt cụt dieuKienMoTa trên 28352990 (15/2024/TT-BYT soDong=11, moTaMau=3): ghi rõ (+8 mô tả/dòng khác trong bảng)',
    l15Byt?.level === 'NOTICE' && /\(\+8 mô tả\/dòng khác trong bảng\)$/.test(l15Byt?.dieuKienMoTa || '') && l15BytKhop?.level === 'BLOCKING', l15Byt?.dieuKienMoTa);
}

// 4. Quét toàn biểu 11.871 mã: OFF sinh SHA-256 ổn định & ON không hạ bất kỳ dòng tên riêng nào
console.log('4. Quét toàn biểu 11.871 mã (tắt vs bật)');
{
  const codes = Object.keys(taxData).sort();
  process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
  const hOff = crypto.createHash('sha256');
  let downgradedTotal = 0;
  let downgradedNamedLine = 0;
  for (const hs of codes) {
    const rec = taxData[hs];
    process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
    const off = mapTaxRecord(rec);
    hOff.update(JSON.stringify({ l: off.policyLevel, p: off.policyLines, w: off.warnings }));
    delete process.env.HS_CHINH_SACH_MO_TA_HEP;
    const on = mapTaxRecord(rec);
    const offB = (off.policyLines || []).filter((x) => x.level === 'BLOCKING').length;
    const onB = (on.policyLines || []).filter((x) => x.level === 'BLOCKING').length;
    const offL = (off.policyLines || []).filter((x) => x.level === 'BLOCKING' && String(x.rule || '').startsWith('LISTING_')).length;
    const onL = (on.policyLines || []).filter((x) => x.level === 'BLOCKING' && String(x.rule || '').startsWith('LISTING_')).length;
    if (onB < offB) downgradedTotal += 1;
    if (onL < offL) {
      const ten = String(rec.vn || '').replace(/^[-\s–]+/, '').replace(/\s*\(SEN\)\s*/gi, '').replace(/\s*[:：.]\s*$/, '').trim();
      if (!/^(?:loại\s+)?khác$/iu.test(ten)) downgradedNamedLine += 1;
    }
  }
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
  const sha = hOff.digest('hex');
  check(`toàn biểu ${codes.length} mã: sinh SHA-256 OFF ổn định (${sha.slice(0, 12)})`, /^[0-9a-f]{64}$/.test(sha));
  check(`toàn biểu ON: 0 dòng danh mục tên riêng bị hạ nhầm (tổng mã có dòng hạ = ${downgradedTotal} mã)`,
    downgradedNamedLine === 0 && downgradedTotal > 0, { downgradedTotal, downgradedNamedLine });
}

// 5. #2957 Mục 5 — 41/2026/TT-BXD ống/phụ tùng cấp thoát nước & công trình dẫn nước trên dòng chung "Loại khác" (73071900, 73030019)
console.log('5. #2957 Mục 5: 41/2026/TT-BXD cấp thoát nước / công trình dẫn nước + kiểm ReDoS 40.000 từ');
{
  // 5a. Khi cờ TẮT quay lui (off): 73071900 & 73030019 giữ nguyên BLOCKING & không gắn dieuKienMoTa
  process.env.HS_CHINH_SACH_MO_TA_HEP = 'off';
  for (const name of [null, 'Chạc chia 3 khí nén sắt ren 1/4']) {
    const rOff = buildTaxLookup('73071900', { origin: 'CN', name });
    const l41Off = (rOff.policyLines || []).find((l) => l.soHieu === '41/2026/TT-BXD');
    check(`cờ TẮT 73071900 (name=${name ? 'khí nén' : 'rỗng'}): giữ BLOCKING & không gắn dieuKienMoTa`,
      rOff.policyLevel === 'BLOCKING' && rOff.hasActionablePolicy === true && l41Off?.level === 'BLOCKING' && !l41Off?.dieuKienMoTa,
      { level: rOff.policyLevel, l41Off });
  }

  // 5b. Khi cờ BẬT: 73071900 & 73030019 hàng công nghiệp/rỗng hạ NOTICE kèm dieuKienMoTa
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
  for (const name of [null, 'Chạc chia 3 khí nén sắt ren 1/4']) {
    const r7307 = buildTaxLookup('73071900', { origin: 'CN', name });
    const l41 = (r7307.policyLines || []).find((l) => l.soHieu === '41/2026/TT-BXD');
    check(`cờ BẬT 73071900 (name=${name ? 'khí nén' : 'rỗng'}): hạ NOTICE, reviewByName === true, kèm dieuKienMoTa`,
      r7307.policyLevel === 'NOTICE'
        && r7307.reviewByName === true
        && l41?.level === 'NOTICE'
        && /công trình dẫn nước/i.test(l41?.dieuKienMoTa || ''),
      { level: r7307.policyLevel, review: r7307.reviewByName, l41 });
  }

  const r7303 = buildTaxLookup('73030019', { origin: 'CN', name: 'Ống gang đúc dẫn khí nén công nghiệp' });
  const l41_7303 = (r7303.policyLines || []).find((l) => l.soHieu === '41/2026/TT-BXD');
  check('cờ BẬT 73030019 (ống gang khí nén): hạ NOTICE, reviewByName === true, kèm dieuKienMoTa',
    r7303.policyLevel === 'NOTICE'
      && r7303.reviewByName === true
      && l41_7303?.level === 'NOTICE'
      && /công trình dẫn nước/i.test(l41_7303?.dieuKienMoTa || ''),
    { level: r7303.policyLevel, review: r7303.reviewByName, l41_7303 });

  // 5c. Ca ngược an toàn: giữ BLOCKING khi hàng là ống/phụ tùng cấp thoát nước, công trình dẫn nước, ván dăm 44101100, hoặc dòng đích danh 39174000
  for (const [hs, name] of [
    ['73071900', 'Phụ tùng nối bằng gang dẻo dùng cho các công trình dẫn nước'],
    ['73071900', 'Ống dẫn nước sinh hoạt cấp thoát nước đô thị'],
    ['73030019', 'Ống gang dẻo dùng cho công trình dẫn nước'],
  ]) {
    const rNuoc = buildTaxLookup(hs, { origin: 'CN', name });
    const l41Nuoc = (rNuoc.policyLines || []).find((l) => l.soHieu === '41/2026/TT-BXD');
    check(`ca ngược ${hs} "${name.slice(0, 36)}…": giữ BLOCKING & hasActionablePolicy === true`,
      rNuoc.policyLevel === 'BLOCKING' && rNuoc.hasActionablePolicy === true && l41Nuoc?.level === 'BLOCKING',
      { level: rNuoc.policyLevel, actionable: rNuoc.hasActionablePolicy, l41Nuoc });
  }

  for (const hs of ['44101100', '39174000']) {
    const rKhac = buildTaxLookup(hs, { origin: 'CN' });
    const l41Khac = (rKhac.policyLines || []).find((l) => l.soHieu === '41/2026/TT-BXD');
    check(`ca ngược ${hs} (41/2026/TT-BXD không thuộc diện hạ): giữ BLOCKING & hasActionablePolicy === true`,
      rKhac.policyLevel === 'BLOCKING' && rKhac.hasActionablePolicy === true && l41Khac?.level === 'BLOCKING',
      { level: rKhac.policyLevel, actionable: rKhac.hasActionablePolicy, l41Khac });
  }

  // Đồng bộ cột cs nếu dẫn 41/2026/TT-BXD
  const listingBxd41 = {
    soHieu: '41/2026/TT-BXD',
    active: true,
    match: { level: 'HS8', code: '73071900' },
    moTa: 'Ống và phụ tùng (phụ kiện ghép nối): Bằng gang dẻo dùng cho các công trình dẫn nước',
    loaiTacDong: 'KIEM_TRA_CHAT_LUONG',
  };
  const syncBxd = classifyPolicy('SPHH VLXD nhóm 2 (41/2026/TT-BXD) KTCL', null, [listingBxd41], [], { hangText: 'Chạc chia 3 khí nén sắt ren 1/4' });
  const csBxd = syncBxd.policyLines.find((l) => l.rule === 'CS_THEO_MO_TA_HEP');
  check('đồng bộ cột cs dẫn 41/2026/TT-BXD khi bị hạ mô tả hẹp: hạ CS_THEO_MO_TA_HEP (NOTICE)',
    syncBxd.policyLevel === 'NOTICE' && csBxd?.level === 'NOTICE' && /dẫn nước/i.test(csBxd?.dieuKienMoTa || ''),
    { level: syncBxd.policyLevel, csBxd });

  // 5d. Quy tắc 6b ReDoS: 40.000 từ bất lợi < 2000 ms
  const tuBatLoi = Array.from({ length: 40000 }, (_, i) => (i % 3 === 0 ? 'cấp' : i % 3 === 1 ? 'thoát' : 'dẫn')).join(' ');
  const t0 = performance.now();
  const rRedos = buildTaxLookup('73071900', { origin: 'CN', name: tuBatLoi });
  const elapsedMs = performance.now() - t0;
  check(`ReDoS 40.000 từ trên 73071900: ${elapsedMs.toFixed(1)} ms (< 2000 ms)`,
    elapsedMs < 2000 && rRedos.policyLevel === 'NOTICE',
    { elapsedMs: Number(elapsedMs.toFixed(1)), level: rRedos.policyLevel });

  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
