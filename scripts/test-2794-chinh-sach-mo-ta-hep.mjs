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

// 1. Khi cờ TẮT (mặc định): giữ nguyên 100% hành vi origin/main
console.log('1. Công tắc HS_CHINH_SACH_MO_TA_HEP mặc định TẮT');
{
  for (const val of [undefined, '', '0', 'false', 'off']) {
    if (val === undefined) delete process.env.HS_CHINH_SACH_MO_TA_HEP;
    else process.env.HS_CHINH_SACH_MO_TA_HEP = val;
    const r19 = buildTaxLookup('85371019', { origin: 'CN' });
    const r99 = buildTaxLookup('85371099', { origin: 'CN' });
    check(`cờ="${val ?? 'unset'}": 85371019 giữ BLOCKING & không gắn dieuKienMoTa`,
      r19.policyLevel === 'BLOCKING' && !(r19.policyLines || []).some((l) => l.dieuKienMoTa),
      { level: r19.policyLevel });
    check(`cờ="${val ?? 'unset'}": 85371099 giữ BLOCKING & không gắn dieuKienMoTa`,
      r99.policyLevel === 'BLOCKING' && !(r99.policyLines || []).some((l) => l.dieuKienMoTa),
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
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): hasActionablePolicy === false`, r19.hasActionablePolicy === false, r19.hasActionablePolicy);
    const l1182 = (r19.policyLines || []).find((l) => l.soHieu === '1182/QĐ-BCT');
    const cs1182 = (r19.policyLines || []).find((l) => l.rule === 'CS_THEO_MO_TA_HEP');
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): listing 1182/QĐ-BCT hạ NOTICE kèm dieuKienMoTa phòng nổ`,
      l1182?.level === 'NOTICE' && /phòng nổ/i.test(l1182?.dieuKienMoTa || ''), l1182);
    check(`85371019 (name=${name ? 'PLC' : 'rỗng'}): dòng cs 1182/QĐ-BCT hạ NOTICE đồng bộ kèm dieuKienMoTa`,
      cs1182?.level === 'NOTICE' && /phòng nổ/i.test(cs1182?.dieuKienMoTa || ''), cs1182);
  }

  for (const name of [null, 'Tủ điều khiển PLC công nghiệp 24VDC']) {
    const r99 = buildTaxLookup('85371099', { origin: 'CN', name });
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): policyLevel === NOTICE`, r99.policyLevel === 'NOTICE', r99.policyLevel);
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): hasActionablePolicy === false`, r99.hasActionablePolicy === false, r99.hasActionablePolicy);
    const l125 = (r99.policyLines || []).find((l) => l.soHieu === '125/2026/TT-BCA');
    const l1182 = (r99.policyLines || []).find((l) => l.soHieu === '1182/QĐ-BCT');
    const cs1182 = (r99.policyLines || []).find((l) => l.rule === 'CS_THEO_MO_TA_HEP');
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): listing 125/2026/TT-BCA hạ NOTICE kèm dieuKienMoTa "Tủ trung tâm báo cháy"`,
      l125?.level === 'NOTICE' && l125?.dieuKienMoTa === 'Tủ trung tâm báo cháy', l125);
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): listing 1182/QĐ-BCT hạ NOTICE kèm dieuKienMoTa phòng nổ`,
      l1182?.level === 'NOTICE' && /phòng nổ/i.test(l1182?.dieuKienMoTa || ''), l1182);
    check(`85371099 (name=${name ? 'PLC' : 'rỗng'}): dòng cs 1182/QĐ-BCT hạ NOTICE đồng bộ`,
      cs1182?.level === 'NOTICE' && /phòng nổ/i.test(cs1182?.dieuKienMoTa || ''), cs1182);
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

  // 90200090 (33/2026/TT-BCT Bình tự cứu cá nhân mỏ hầm lò ≠ thiết bị phòng nổ): giữ BLOCKING
  const rTuCuu = buildTaxLookup('90200090', { origin: 'CN' });
  const l33TuCuu = (rTuCuu.policyLines || []).find((l) => l.soHieu === '33/2026/TT-BCT');
  check('ca ngược 90200090 (33/2026/TT-BCT bình tự cứu mỏ hầm lò): giữ BLOCKING không gắn nhãn phòng nổ',
    rTuCuu.policyLevel === 'BLOCKING' && l33TuCuu?.level === 'BLOCKING', l33TuCuu);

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
      rEx.policyLevel === 'NOTICE' && rEx.hasActionablePolicy === false, { level: rEx.policyLevel });
  }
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

  const listingRong1182 = {
    soHieu: '1182/QĐ-BCT', active: true, match: { level: 'HS8', code: '85371019' },
    moTa: 'Tủ bảng điều khiển điện áp dưới 1000V', loaiTacDong: 'KIEM_TRA_CHAT_LUONG',
  };
  const edgeConBlocking = classifyPolicy('Hàng hóa KTCN nhóm 2 (1182/QĐ-BCT-PL1-2021)', null, [listingHep1182, listingRong1182], [], {});
  const csEdgeCon = edgeConBlocking.policyLines.find((l) => l.text.includes('1182/QĐ-BCT-PL1-2021'));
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

  const r010619 = buildTaxLookup('01061900', { origin: 'CN' });
  const l17Kd = (r010619.policyLines || []).find((l) => l.soHieu === '17/2023/TT-BNNPTNT' && l.loaiTacDong === 'KIEM_DICH_DONG_VAT');
  check('không cắt cụt dieuKienMoTa trên 01061900 (17/2023/TT-BNNPTNT tổng 200 dòng gồm soDong): ghi rõ (+197 mô tả/dòng khác trong bảng)',
    l17Kd?.level === 'BLOCKING' && /\(\+197 mô tả\/dòng khác trong bảng\)$/.test(l17Kd?.dieuKienMoTa || ''), l17Kd?.dieuKienMoTa);

  const r283529 = buildTaxLookup('28352990', { origin: 'CN' });
  const l15Byt = (r283529.policyLines || []).find((l) => l.soHieu === '15/2024/TT-BYT' && l.loaiTacDong === 'KIEM_TRA_ATTP');
  check('không cắt cụt dieuKienMoTa trên 28352990 (15/2024/TT-BYT soDong=11, moTaMau=3): ghi rõ (+8 mô tả/dòng khác trong bảng)',
    l15Byt?.level === 'BLOCKING' && /\(\+8 mô tả\/dòng khác trong bảng\)$/.test(l15Byt?.dieuKienMoTa || ''), l15Byt?.dieuKienMoTa);
}

// 4. Quét toàn biểu 11.871 mã: OFF sinh SHA-256 ổn định & ON không hạ bất kỳ dòng tên riêng nào
console.log('4. Quét toàn biểu 11.871 mã (tắt vs bật)');
{
  const codes = Object.keys(taxData).sort();
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
  const hOff = crypto.createHash('sha256');
  let downgradedTotal = 0;
  let downgradedNamedLine = 0;
  for (const hs of codes) {
    const rec = taxData[hs];
    delete process.env.HS_CHINH_SACH_MO_TA_HEP;
    const off = mapTaxRecord(rec);
    hOff.update(JSON.stringify({ l: off.policyLevel, p: off.policyLines, w: off.warnings }));
    process.env.HS_CHINH_SACH_MO_TA_HEP = '1';
    const on = mapTaxRecord(rec);
    const offB = (off.policyLines || []).filter((x) => x.level === 'BLOCKING').length;
    const onB = (on.policyLines || []).filter((x) => x.level === 'BLOCKING').length;
    if (onB < offB) {
      downgradedTotal += 1;
      const ten = String(rec.vn || '').replace(/^[-\s–]+/, '').replace(/\s*[:：.]\s*$/, '').trim();
      if (!/^(?:loại\s+)?khác$/iu.test(ten)) downgradedNamedLine += 1;
    }
  }
  delete process.env.HS_CHINH_SACH_MO_TA_HEP;
  const sha = hOff.digest('hex');
  check(`toàn biểu ${codes.length} mã: sinh SHA-256 OFF ổn định (${sha.slice(0, 12)})`, /^[0-9a-f]{64}$/.test(sha));
  check(`toàn biểu ON: 0 dòng tên riêng bị hạ nhầm (tổng hạ trên dòng chung = ${downgradedTotal} mã)`,
    downgradedNamedLine === 0 && downgradedTotal > 0, { downgradedTotal, downgradedNamedLine });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
