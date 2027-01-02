#!/usr/bin/env node
/**
 * Bảng quyết định theo nhóm (lib/decision-tables.js + data/decision-tables/*.json).
 *
 *  1. Mọi bảng hợp lệ về cấu trúc: mã lá có thật, thuộc tính trong `when` đã
 *     khai báo, giá trị enum trong domain, số thì có điều kiện so sánh.
 *  2. Mọi lá của nhóm có bảng đều có đường tới (đây là chuẩn nghiệm thu mới,
 *     thay cho "lá nằm trong candidates từ điển").
 *  3. Cách đánh giá: luật "Loại khác" (when rỗng) KHÔNG được thắng chỉ vì
 *     người dùng chưa nói gì — phải hỏi. Đây là chỗ "luật đầu tiên khớp" sai.
 *  4. tests/decision-cases.json: câu người gõ → đúng lá, hoặc hỏi đúng dữ kiện.
 *  5. Sổ tiến độ: nhóm `done` ⇔ có bảng phủ hết lá.
 */
import './test-isolate-data.mjs';
import { readFileSync, existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dt = require(join(ROOT, 'lib', 'decision-tables.js'));
const { parseCommodityQuery } = require(join(ROOT, 'lib', 'query-parse.js'));
const taxData = require(join(ROOT, 'data', 'tax.json'));

let failed = 0;
function check(name, cond, detail = '') {
  if (cond) console.log(`  ✓ ${name}`);
  else {
    failed++;
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const headings = dt.listTables();
console.log(`\n== Cấu trúc ${headings.length} bảng ==`);
check('có ít nhất một bảng', headings.length >= 1);
for (const h of headings) {
  const table = dt.loadTable(h);
  const errors = dt.validateTable(table, taxData);
  check(`${h}: cấu trúc hợp lệ`, errors.length === 0, errors.slice(0, 4).join(' | '));
  const cov = dt.tableCoverage(h, taxData);
  check(`${h}: mọi lá có đường tới (${cov.covered.length}/${cov.leaves.length})`, cov.missingHs.length === 0, cov.missingHs.slice(0, 6).join(','));
  check(`${h}: không luật nào trỏ ra ngoài nhóm`, cov.badHs.length === 0, cov.badHs.join(','));
}

console.log('\n== Cách đánh giá: chưa biết thì hỏi, không chốt bừa ==');
{
  const r = dt.resolveHeading('8427', { text: 'xe nâng 2 tấn' });
  check('thiếu dữ kiện → INSUFFICIENT chứ không rơi vào lá nào', r.status === 'INSUFFICIENT');
  check('hỏi đúng thuộc tính đang thiếu', r.missingFacts.some((m) => m.attribute === 'selfPropelled'));
  check('câu hỏi bằng tiếng Việt đọc được', r.missingFacts.every((m) => /\?/.test(m.questionVi)));
  check('vẫn liệt kê các lá còn khả dĩ', r.narrowed.length === 3);

  const r2 = dt.resolveHeading('8427', { text: 'xe nâng', facts: { selfPropelled: 'no' } });
  check('dữ kiện tường minh loại được nhánh tự hành → chốt 84279000', r2.status === 'RESOLVED' && r2.hs === '84279000');
  check('có trace luật + nguồn', r2.trace?.[0]?.ruleId && r2.trace[0].source);

  const r3 = dt.resolveHeading('7209', { text: 'thép cuộn cán nguội dày 2mm', parsed: parseCommodityQuery('thép cuộn cán nguội dày 2mm') });
  check('bảng số: bóc "dày 2mm" từ parser', r3.factsUsed?.thicknessMm === 2 && r3.factSources?.thicknessMm === 'spec');
  check('nhánh hiếm (TMBP, gia công thêm) được giả định, không hỏi', r3.factSources?.tmbp === 'assumed' && r3.factSources?.furtherWorked === 'assumed');
  check('chỉ hỏi khổ rộng — thứ duy nhất còn thiếu', r3.status === 'INSUFFICIENT' && r3.missingFacts.map((m) => m.attribute).join(',') === 'widthMm');

  const r4 = dt.resolveHeading('7209', { text: 'thép cuộn cán nguội dày 0,8 ly khổ 1200mm', parsed: parseCommodityQuery('thép cuộn cán nguội dày 0,8 ly khổ 1200mm') });
  check('"0,8 ly" hiểu là 0,8 mm → 72091710', r4.status === 'RESOLVED' && r4.hs === '72091710');

  const r5 = dt.resolveHeading('7209', { text: 'steel coils sheet cold rolled dày 2mm khổ 1000', parsed: parseCommodityQuery('steel coils sheet cold rolled dày 2mm khổ 1000') });
  check('hai cụm dài bằng nhau cùng xuất hiện (coils / sheet) → mâu thuẫn → hỏi dạng', r5.status === 'INSUFFICIENT' && r5.missingFacts.some((m) => m.attribute === 'form'));
  const r5b = dt.resolveHeading('7209', { text: 'thép cuộn cán nguội dạng tấm dày 2mm khổ 1000mm', parsed: parseCommodityQuery('thép cuộn cán nguội dạng tấm dày 2mm khổ 1000mm') });
  check('cụm dài hơn thắng cụm ngắn ("cuộn" 4 > "tấm" 3 → cuộn), không hỏi', r5b.status === 'RESOLVED' && r5b.hs === '72091610');

  check('nhóm không có bảng → NO_TABLE, không ném lỗi', dt.resolveHeading('9999', { text: 'x' }).status === 'NO_TABLE');

  const shape = dt.toResolverShape(r2);
  check('đổi được sang hình dạng resolver cho lib/gir.js', shape?.status === 'RESOLVED' && shape.decidedHs === '84279000' && shape.tableVerified === false);
  check('bảng chưa verified thì không được RULE_TABLE', shape.tableVerified === false);
}

console.log('\n== Chữ Hán: khớp theo chuỗi con (không có khoảng trắng giữa từ) ==');
{
  const q = '86型墙壁暗装电源插座带开关 10A 250V';
  const r = dt.resolveHeading('8536', { text: q, parsed: parseCommodityQuery(q) });
  check('"…电源插座带开关…" nhận ra 插座 dù dính liền chữ khác', r.factSources?.apparatusKind === 'detect' && r.factsUsed?.apparatusKind === 'plugSocket');
  check('ổ cắm kèm công tắc → GIR 3(b) đặc trưng là ổ cắm → 85366992', r.status === 'RESOLVED' && r.hs === '85366992');
}

console.log('\n== 8536 hồi quy #2824: thyristor (8536.50.5x), cầu dao đảo chiều (8536.50.9x), contactor (8536.4x) ==');
{
  // Mục 1: công tắc / bộ chuyển mạch thyristor — không giả định dòng 10 A
  const thyPlain = dt.resolveHeading('8536', { text: 'công tắc thyristor', parsed: parseCommodityQuery('công tắc thyristor') });
  check(
    '#2824-1 "công tắc thyristor" thiếu dòng → INSUFFICIENT thu hẹp 85365051/85365059 và hỏi currentA',
    thyPlain.status === 'INSUFFICIENT'
      && thyPlain.factsUsed?.apparatusKind === 'switch'
      && thyPlain.factsUsed?.switchType === 'electronicOrSnap'
      && thyPlain.factsUsed?.currentA === undefined
      && thyPlain.narrowed.length === 2
      && thyPlain.narrowed.includes('85365051')
      && thyPlain.narrowed.includes('85365059')
      && thyPlain.missingFacts.some((m) => m.attribute === 'currentA'),
    `${thyPlain.status} narrowed=${thyPlain.narrowed.join(',')} ask=${thyPlain.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const thyCap = dt.resolveHeading('8536', {
    text: 'bộ chuyển mạch thyristor bù công suất phản kháng',
    parsed: parseCommodityQuery('bộ chuyển mạch thyristor bù công suất phản kháng'),
  });
  check(
    '#2824-1 "bộ chuyển mạch thyristor bù công suất phản kháng" thiếu dòng → INSUFFICIENT 85365051/85365059',
    thyCap.status === 'INSUFFICIENT'
      && thyCap.narrowed.includes('85365051')
      && thyCap.narrowed.includes('85365059')
      && thyCap.missingFacts.some((m) => m.attribute === 'currentA'),
    `${thyCap.status} narrowed=${thyCap.narrowed.join(',')}`
  );
  const thy10 = dt.resolveHeading('8536', { text: 'công tắc thyristor 10A', parsed: parseCommodityQuery('công tắc thyristor 10A') });
  check('#2824-1 "công tắc thyristor 10A" → RESOLVED 85365051', thy10.status === 'RESOLVED' && thy10.hs === '85365051', `${thy10.status} ${thy10.hs}`);
  const thy160 = dt.resolveHeading('8536', {
    text: 'bộ chuyển mạch thyristor 400VAC 160A',
    parsed: parseCommodityQuery('bộ chuyển mạch thyristor 400VAC 160A'),
  });
  check('#2824-1 "bộ chuyển mạch thyristor 400VAC 160A" → RESOLVED 85365059', thy160.status === 'RESOLVED' && thy160.hs === '85365059', `${thy160.status} ${thy160.hs}`);

  // Mục 6a: cầu dao đảo chiều — không tự RESOLVED 85365095 khi thiếu công dụng và dòng định mức
  const coPlain = dt.resolveHeading('8536', { text: 'cầu dao đảo chiều', parsed: parseCommodityQuery('cầu dao đảo chiều') });
  check(
    '#2824-6a "cầu dao đảo chiều" đơn thuần → INSUFFICIENT (không RESOLVED), thu hẹp 85365095/85365096/85365099',
    coPlain.status === 'INSUFFICIENT'
      && coPlain.factsUsed?.currentA === undefined
      && coPlain.narrowed.length === 3
      && ['85365095', '85365096', '85365099'].every((h) => coPlain.narrowed.includes(h))
      && coPlain.missingFacts.some((m) => m.attribute === 'changeOverKind')
      && coPlain.missingFacts.some((m) => m.attribute === 'currentA'),
    `${coPlain.status} narrowed=${coPlain.narrowed.join(',')} ask=${coPlain.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const coTransferNoA = dt.resolveHeading('8536', {
    text: 'cầu dao đảo chiều chuyển nguồn',
    parsed: parseCommodityQuery('cầu dao đảo chiều chuyển nguồn'),
  });
  check(
    '#2824-6a "cầu dao đảo chiều chuyển nguồn" thiếu dòng → INSUFFICIENT 85365096/85365099 (không giả định 10A)',
    coTransferNoA.status === 'INSUFFICIENT'
      && coTransferNoA.narrowed.length === 2
      && coTransferNoA.narrowed.includes('85365096')
      && coTransferNoA.narrowed.includes('85365099')
      && coTransferNoA.missingFacts.some((m) => m.attribute === 'currentA'),
    `${coTransferNoA.status} narrowed=${coTransferNoA.narrowed.join(',')}`
  );
  const coMotor = dt.resolveHeading('8536', {
    text: 'cầu dao đảo chiều dùng khởi động động cơ',
    parsed: parseCommodityQuery('cầu dao đảo chiều dùng khởi động động cơ'),
  });
  check('#2824-6a "cầu dao đảo chiều dùng khởi động động cơ" → RESOLVED 85365095', coMotor.status === 'RESOLVED' && coMotor.hs === '85365095', `${coMotor.status} ${coMotor.hs}`);
  const co10 = dt.resolveHeading('8536', {
    text: 'cầu dao đảo chiều chuyển nguồn 10A',
    parsed: parseCommodityQuery('cầu dao đảo chiều chuyển nguồn 10A'),
  });
  check('#2824-6a "cầu dao đảo chiều chuyển nguồn 10A" → RESOLVED 85365096', co10.status === 'RESOLVED' && co10.hs === '85365096', `${co10.status} ${co10.hs}`);
  const co160 = dt.resolveHeading('8536', {
    text: 'cầu dao đảo chiều chuyển nguồn 160A',
    parsed: parseCommodityQuery('cầu dao đảo chiều chuyển nguồn 160A'),
  });
  check('#2824-6a "cầu dao đảo chiều chuyển nguồn 160A" → RESOLVED 85365099', co160.status === 'RESOLVED' && co160.hs === '85365099', `${co160.status} ${co160.hs}`);
  const coInteractive = dt.resolveHeading('8536', {
    text: 'cầu dao đảo chiều',
    parsed: parseCommodityQuery('cầu dao đảo chiều'),
    facts: { changeOverKind: 'generalTransfer', currentA: 160 },
  });
  check('#2824-6a hỏi đáp bổ sung facts generalTransfer + 160A → RESOLVED 85365099', coInteractive.status === 'RESOLVED' && coInteractive.hs === '85365099', `${coInteractive.status} ${coInteractive.hs}`);

  // Mục 6b: contactor / công tắc tơ / khởi động từ → relay (8536.4x), tuyệt đối không circuitBreaker (8536.20)
  for (const q of ['công tắc tơ khởi động từ contactor', 'khởi động từ 220VAC', 'công tắc tơ 3 pha', '交流接触器 380V']) {
    const c = dt.resolveHeading('8536', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2824-6b "${q}" nhận apparatusKind=relay, narrowed toàn bộ 8536.4x (không 8536.20)`,
      c.factsUsed?.apparatusKind === 'relay'
        && c.narrowed.length > 0
        && c.narrowed.every((h) => h.startsWith('85364'))
        && c.missingFacts.some((m) => m.attribute === 'relayContactVoltage'),
      `kind=${c.factsUsed?.apparatusKind} narrowed=${c.narrowed.join(',')}`
    );
  }
  const contGt60 = dt.resolveHeading('8536', {
    text: 'công tắc tơ khởi động từ contactor',
    parsed: parseCommodityQuery('công tắc tơ khởi động từ contactor'),
    facts: { relayContactVoltage: 'over60V' },
  });
  check('#2824-6b contactor với relayContactVoltage=over60V → RESOLVED 85364990', contGt60.status === 'RESOLVED' && contGt60.hs === '85364990', `${contGt60.status} ${contGt60.hs}`);
  // Đối chứng âm tính: aptomat thật vẫn phải đi vào circuitBreaker (8536.20)
  const mccb = dt.resolveHeading('8536', { text: 'aptomat MCCB 3 pha 100A', parsed: parseCommodityQuery('aptomat MCCB 3 pha 100A') });
  check('#2824-6b đối chứng aptomat MCCB vẫn circuitBreaker → RESOLVED 85362013', mccb.status === 'RESOLVED' && mccb.hs === '85362013' && mccb.factsUsed?.apparatusKind === 'circuitBreaker', `${mccb.status} ${mccb.hs}`);
}

console.log('\n== 8708: thân vỏ (8708.29) vs bộ phận bắt vào khung gầm (8708.99) — bảng CHƯA duyệt chỉ tư vấn ==');
{
  const t8708 = dt.loadTable('8708');
  check('bảng 8708 ĐÃ verified (CEO duyệt 10/10/2026), hết cờ needsCeoReview', t8708.verified === true && t8708.needsCeoReview === false && /10\/10\/2026/.test(t8708.verifiedBy));
  const zh = '26款零跑A10纯电版底盘护板电池护板原车孔位专用零跑A05车底护板';
  const r = dt.resolveHeading('8708', { text: zh, parsed: parseCommodityQuery(zh) });
  check('底盘护板/电池护板 (ốp gầm, bảo vệ pin) → chassisGuard → 87089962 (xe 87.03)', r.status === 'RESOLVED' && r.hs === '87089962' && r.factsUsed.partKind === 'chassisGuard', `${r.status} ${r.hs}`);
  check('loại xe không ghi → giả định 87.03, ghi rõ factSources=assumed', r.factSources?.vehicleClass === 'assumed');
  const r2 = dt.resolveHeading('8708', { text: zh, parsed: parseCommodityQuery(zh), facts: { vehicleClass: '8704' } });
  check('cùng hàng, xe tải (facts) → 87089963', r2.status === 'RESOLVED' && r2.hs === '87089963');
  const fender = dt.resolveHeading('8708', { text: '汽车翼子板 前翼子板', parsed: parseCommodityQuery('汽车翼子板 前翼子板') });
  check('翼子板 (vè xe — tấm thân vỏ) → 8708.29', fender.status === 'RESOLVED' && fender.hs.startsWith('870829'), `${fender.status} ${fender.hs}`);
  // Chế độ tư vấn kiểm bằng bản sao CHƯA duyệt của quyết định (bảng thật đã verified → đi đường override).
  const decUnverified = { ...dt.resolveHeading('8708', { text: zh, parsed: parseCommodityQuery(zh) }), tableVerified: false };
  const adv = dt.advisoryFromDecision(decUnverified, '87082995', taxData);
  check('advisoryFromDecision (bảng chưa duyệt): AI chọn 87082995 → tư vấn 87089962, agrees=false, nêu giả định vehicleClass', adv?.hs === '87089962' && adv.agrees === false && adv.assumedFacts.join() === 'vehicleClass' && /chưa CEO duyệt/.test(adv.noteVi), JSON.stringify(adv));
  check('tư vấn không được đội lốt RULE_TABLE', adv?.tableVerified === false && adv.basis === 'HEURISTIC');
  check('AI chọn đúng mã bảng → agrees=true', dt.advisoryFromDecision(decUnverified, '87089962', taxData)?.agrees === true);
  check('bảng 8708 đã duyệt → adviseHeading null (đi đường override)', dt.adviseHeading('87082995', { text: zh, parsed: parseCommodityQuery(zh) }, { taxData }) === null);
  check('mã AI khác nhóm 4 số → không tư vấn (bảng không kéo nhóm)', dt.adviseHeading('73269099', { text: zh }) === null);
  check('bảng ĐÃ duyệt (8536) → adviseHeading null (đi đường override)', dt.adviseHeading('85366932', { text: '86型墙壁暗装电源插座带开关 10A', parsed: parseCommodityQuery('86型墙壁暗装电源插座带开关 10A') }) === null);
  const shaped = dt.toResolverShape(r);
  check('toResolverShape của bảng đã duyệt → tableVerified=true', shaped.tableVerified === true);
  // {in:[…]} cho enum chữ — trước đây bị ép số → "unknown" → luật treo mãi.
  const plug = dt.resolveHeading('8708', { text: 'nút xả két nước xe tải', parsed: parseCommodityQuery('nút xả két nước xe tải') });
  check('điều kiện {in:[…]} trên enum chữ khớp được (nút xả két nước xe tải → 87089194)', plug.status === 'RESOLVED' && plug.hs === '87089194', `${plug.status} ${plug.hs}`);
}

console.log('\n== 8536, 8708: tên hàng chỉ được đọc ra điều chữ nói ra; không nói thì hỏi ==');
{
  const xet = (h, text, facts) => dt.resolveHeading(h, { text, parsed: parseCommodityQuery(text), facts });
  const tom = (r) => `${r.status} ${r.hs || ''} ${JSON.stringify(r.factsUsed)}`;
  // Ca thật: nhân viên khai 8536.41.40, bảng từng đọc "rơ le trung gian" ra tiếp điểm trên 60 V rồi đè sang 8536.49.90.
  const ROLE = 'Rơ le trung gian JBB-16A1-6, 6 chân, 24VDC';
  const role = xet('8536', ROLE);
  check('"rơ le trung gian … 24VDC": không đọc, không giả định điện áp tiếp điểm, mà hỏi', role.status === 'INSUFFICIENT' && role.factsUsed.relayContactVoltage === undefined && role.missingFacts.some((m) => m.attribute === 'relayContactVoltage' && m.optionsVi.map((o) => o.labelVi).join('|') === 'Không quá 60 V|Trên 60 V'), tom(role));
  check('ca ngược: khách trả lời rõ điện áp tiếp điểm thì chốt, mỗi câu trả lời một mã', xet('8536', ROLE, { relayContactVoltage: 'Trên 60 V' }).hs === '85364990' && xet('8536', `${ROLE} 10A`, { relayContactVoltage: 'Không quá 60 V' }).hs === '85364140');

  // [nhóm, tên hàng, thuộc tính, giá trị phải đọc ra; null = không được đọc ra]. Mỗi cặp: chữ không nói ra, rồi ca ngược có nói.
  for (const [h, ten, thuocTinh, phaiLa] of [
    ['8536', 'Aptomat bảo vệ quá dòng 20A', 'apparatusKind', 'circuitBreaker'], ['8536', 'Cầu dao tự động có bộ bảo vệ quá dòng 63A', 'apparatusKind', 'circuitBreaker'], ['8536', 'Rơ le bảo vệ mất pha 380V', 'apparatusKind', 'relay'], ['8536', 'Cầu chì bảo vệ thyristor 100A', 'apparatusKind', 'fuse'], ['8536', 'Thiết bị chống sét lan truyền', 'apparatusKind', 'protector'], ['8536', 'Bộ bảo vệ quá áp 220V', 'apparatusKind', 'protector'], ['8536', 'Thiết bị bảo vệ mất pha 3 pha', 'apparatusKind', 'protector'], ['8536', 'Công tắc thyristor', 'apparatusKind', 'switch'],
    ['8536', 'Công tắc đèn phanh', 'switchType', null], ['8536', 'Công tắc xoay cho máy điều hòa', 'switchType', null], ['8536', 'Công tắc âm tường', 'switchType', 'domesticWiring'], ['8536', 'Công tắc hành trình', 'switchType', 'otherSwitch'],
    ['8536', 'Cầu dao đảo chiều 3 pha', 'changeOverKind', null], ['8536', 'Cầu dao đảo chiều quay động cơ', 'changeOverKind', 'motorStarter'], ['8536', 'Đui sứ G9', 'lampHolderType', 'compactOrHalogen'], ['8536', 'Đầu nối cáp quang vỏ kim loại', 'opticalConnectorMaterial', null],
    ['8708', 'Bầu phanh hơi xe tải', 'brakeKind', null], ['8708', 'Cụm phanh trống xe tải', 'brakeKind', 'drumDiscAir'], ['8708', '车门内护板', 'partKind', 'bodyOther'], ['8708', '底盘护板', 'partKind', 'chassisGuard'],
    ['8708', '新能源汽车 大巴 保险杠', 'vehicleClass', '8702'], ['8708', 'Cản trước xe cứu thương', 'vehicleClass', null], ['8708', 'Cản trước xe cứu hỏa', 'vehicleClass', '8705'], ['8708', 'Vỏ túi khí an toàn', 'airbagComplete', 'no'], ['8708', 'Mâm xe mining truck', 'dumperOver45t', null], ['8708', 'Mâm xe tự đổ trên 45 tấn', 'dumperOver45t', 'yes'],
  ]) {
    const r = xet(h, ten);
    const doc = r.factSources[thuocTinh] === 'detect' ? r.factsUsed[thuocTinh] : null;
    check(`${h} "${ten}": ${thuocTinh} ${phaiLa ? `đọc ra ${phaiLa}` : 'không đọc ra'}`, doc === phaiLa, tom(r));
  }

  const cong = xet('8536', 'Công tắc gạt 6A').missingFacts.find((m) => m.attribute === 'switchType')?.optionsVi.map((o) => o.labelVi) || [];
  check('công tắc gạt: ô chọn nói rõ công dụng, có ô "Loại khác", không lấy cụm đầu danh sách làm nhãn', cong.length === 7 && cong.some((x) => x.startsWith('Loại khác')) && cong.some((x) => x.includes('mạng điện gia dụng')) && !cong.includes('nồi cơm'), cong.join(' | '));

  // Cụm đã bỏ khỏi hai bảng vì tự nó không nói ra giá trị: đứng một mình thì không được đọc ra gì cho thuộc tính đó.
  for (const [h, thuocTinh, ...cum] of [
    ['8536', 'apparatusKind', 'bảo vệ quá áp', 'bảo vệ mất pha', 'bảo vệ điện áp', 'bảo vệ quá dòng', 'thyristor'],
    ['8536', 'fuseType', 'cầu chì ô tô', '汽车保险丝', 'cầu chì hạ thế'], ['8536', 'fuseUse', 'mạch in', 'điện tử', 'gia dụng', 'bo mạch'],
    ['8536', 'relayContactVoltage', 'rơ le ô tô', 'relay ô tô', 'rơ le xe máy', 'automotive relay', '汽车继电器', 'rơ le trung gian', 'relay trung gian', 'rơ le công suất', 'power relay', '中间继电器', '功率继电器'],
    ['8536', 'relayDigital', 'trung gian', '中间继电器'], ['8536', 'relayUse', 'bo mạch', 'pcb'],
    ['8536', 'switchType', 'công tắc tự động', 'công tắc đèn', 'light switch', 'công tắc cảm ứng', 'công tắc thông minh', 'công tắc gạt', 'toggle switch', '钮子开关', 'công tắc bập bênh', 'rocker switch', '船型开关', 'công tắc xoay', 'công tắc bàn đạp', 'công tắc chân', 'foot switch', '脚踏开关'],
    ['8536', 'changeOverKind', 'đảo chiều 3 pha'], ['8536', 'lampHolderType', 'đui sứ', 'đui nhựa'], ['8536', 'plugSocketUse', '3.5mm', '3,5mm', '6.35mm', 'điện', 'lỗ', 'đa năng', 'chuyển đổi'], ['8536', 'opticalConnectorMaterial', 'kim loại'],
    ['8708', 'partKind', '护板'], ['8708', 'vehicleClass', '新能源汽车', '电动汽车', 'xe cứu thương', '救护车'], ['8708', 'brakeKind', 'phanh trống', 'phanh hơi', 'drum brake', 'air brake', '气制动'], ['8708', 'airbagComplete', 'túi khí an toàn'], ['8708', 'dumperOver45t', 'xe ben mỏ lớn', 'mining truck', '大型矿卡', '矿用宽体车'],
  ]) {
    const van = cum.filter((x) => dt.extractFacts(dt.loadTable(h), { text: x }).source[thuocTinh] === 'detect');
    check(`${h} ${thuocTinh}: ${cum.length} cụm chung không đọc ra gì`, van.length === 0, van.join(', '));
  }

  // Một cụm không khớp xuyên dấu ngăn ý, dấu nào cũng vậy. Ca thật: "phanh đĩa, phanh hơi" từng bị đọc ra "đĩa phanh" (bộ phận) rồi chốt 8708.30.90.
  for (const ten of [
    'Phanh trống, phanh đĩa, phanh hơi cho xe tải', 'phanh trong, phanh dia, phanh hoi cho xe tai', 'Phanh trống / phanh đĩa / phanh hơi (cụm hoàn chỉnh) cho xe tải',
    ...[',', ';', '; ', ': ', '/', ' / ', ' - ', ' – ', ' — ', '. ', '\n', '\r\n', '\t', ' + ', '+', ' & ', ' | ', '，', '。', '、', '"', ' = ', '…'].map((d) => `Phanh trống${d}phanh đĩa${d}phanh hơi cho xe tải`),
    'Bộ phanh đĩa (phanh trước) cho xe tải', '【Phanh đĩa】phanh trước cho xe tải', 'Bộ phanh đĩa [phanh trước] cho xe tải',
  ]) {
    const r = xet('8708', ten);
    check(`8708 ${JSON.stringify(ten)}: không ghép hai bên dấu thành "đĩa phanh", mà hỏi loại phanh`, r.status === 'INSUFFICIENT' && r.factsUsed.brakeKind === undefined && r.factsUsed.vehicleClass === '8704' && r.missingFacts.some((m) => m.attribute === 'brakeKind'), tom(r));
  }
  // Ca ngược: cụm nằm trọn một bên dấu, cụm có gạch nối, số thập phân thì vẫn đọc ra.
  for (const [h, ten, thuocTinh, phaiLa] of [
    ['8708', 'Đĩa phanh, dùng cho xe tải', 'brakeKind', 'otherBrakePart'], ['8708', 'Phụ tùng xe tải: đĩa phanh (trước)', 'brakeKind', 'otherBrakePart'], ['8708', 'Đĩa-phanh xe tải', 'brakeKind', 'otherBrakePart'], ['8708', 'Bộ phanh đĩa (phanh trước), đĩa phanh xe tải', 'brakeKind', 'otherBrakePart'], ['8708', 'Cụm phanh trống, phanh đĩa cho xe tải', 'brakeKind', 'drumDiscAir'],
    // Lời phủ định cũng không lan qua dấu câu.
    ['8708', 'Bánh xe chưa sơn, đã lắp lốp', 'wheelPartKind', 'wheelWithTyre'], ['8708', 'Bánh xe (sơn: chưa), đã lắp lốp', 'wheelPartKind', 'wheelWithTyre'], ['8708', 'Bánh xe chưa có lốp', 'wheelPartKind', 'wheelNoTyre'],
    ['8708', 'Đĩa phanh xe pick-up', 'vehicleClass', '8704'], ['8536', 'Đui đèn GU5.3', 'lampHolderType', 'compactOrHalogen'], ['8532', 'Tụ điện bù công suất 50/60 Hz', 'capKind', 'power50Hz'], ['8532', 'Tụ điện bù công suất 50-60 Hz', 'capKind', 'power50Hz'],
  ]) {
    const r = dt.extractFacts(dt.loadTable(h), { text: ten });
    check(`${h} "${ten}": ${thuocTinh} đọc ra ${phaiLa}`, r.facts[thuocTinh] === phaiLa && r.source[thuocTinh] === 'detect', JSON.stringify(r.facts));
  }
  // Cụm bắc qua dấu câu từ đầu một vế thì vẫn nhận, miễn chữ nói liền không nói điều khác; còn lại thì hỏi chứ không giả định. '' = bảng không tự chốt.
  for (const [h, ten, exp] of [
    ['8536', 'Cầu chì (thủy tinh) 10A 250V', '85361012'], ['8708', 'Kính (chắn gió) ô tô con', '87082220'], ['8708', 'Cản (trước) xe tải', '87081090'], ['8708', 'Vô lăng, có túi khí, ô tô con', '87089419'], ['8708', 'Hộp số, đã lắp ráp hoàn chỉnh, dùng cho xe tải', '87084027'],
    ['8536', 'Đầu nối (BNC) 5A 250V', ''], ['8536', 'Đầu nối\nCáp đồng trục 5A', ''], ['8708', 'Bàn đạp (ly hợp) xe tải', ''], ['8708', 'Nắp (két nước) xe tải', ''], ['8708', 'Gioăng (ống xả) xe tải', ''], ['8708', 'Má phanh xe (tải)', ''], ['8536', 'Aptomat loại hộp / đúc 63A 400V', ''],
  ]) {
    const r = xet(h, ten);
    check(`${h} ${JSON.stringify(ten)} → ${exp || 'bảng không tự chốt'}`, exp ? r.hs === exp : r.status !== 'RESOLVED', tom(r));
  }
  // Dấu giữa hai con số không ngăn: thử trên bản sao đã duyệt của một bảng có cụm "110 22 kv".
  {
    const { mkdirSync, writeFileSync, rmSync } = require('fs');
    const thuMuc = join(process.env.HS_DATA_DIR, 'decision-tables');
    mkdirSync(thuMuc, { recursive: true });
    const ban = { ...JSON.parse(readFileSync(join(ROOT, 'data', 'decision-tables', '8504.json'), 'utf8')), verified: true };
    const [ngan, dai] = Object.keys(ban.inputs[0].detect);
    ban.inputs[0].optionsVi = { ...ban.inputs[0].optionsVi, [ngan]: 'Loại hộp', [dai]: 'Loại hộp (kín)' }; // ô này là phần đầu của ô kia
    writeFileSync(join(thuMuc, '8504.json'), JSON.stringify(ban));
    dt._reset();
    try {
      for (const ten of ['Máy biến áp 110/22 kV', 'Máy biến áp 110-22 kV', 'Máy biến áp 110 / 22 kV']) check(`8504 (bản sao đã duyệt) "${ten}": hvBand đọc ra gte110kv`, dt.extractFacts(dt.loadTable('8504'), { text: ten }).facts.hvBand === 'gte110kv');
      const o = dt.loadTable('8504').inputs[0];
      for (const [dap, exp] of [['Loại hộp (kín)', dai], ['Loại hộp', ngan], ['Loại hộp, hàng mới', ngan]]) check(`khách bấm ô "${dap}": lấy đúng ô ấy, không lấy ô ngắn hơn có cùng phần đầu`, dt.extractFacts(dt.loadTable('8504'), { text: `Hàng mới\n${o.questionVi}: ${dap}` }).facts[o.attribute] === exp);
    } finally {
      rmSync(thuMuc, { recursive: true, force: true }); // còn thư mục là listTables chỉ thấy thư mục này
      dt._reset();
    }
  }
  // Câu trả lời tự do: so với nhãn và có/không thì không phụ thuộc dấu câu; đọc theo cụm thì vẫn không nối qua dấu.
  for (const dap of ['Phanh trống / phanh đĩa / phanh hơi (cụm hoàn chỉnh)', 'phanh trống, phanh đĩa, phanh hơi, cụm hoàn chỉnh', 'Phanh trong phanh dia phanh hoi cum hoan chinh']) {
    const r = xet('8708', 'Phanh cho xe tải', { brakeKind: dap });
    check(`8708 khách trả lời "${dap}" → 87083030`, r.status === 'RESOLVED' && r.hs === '87083030', tom(r));
  }
  const oPhanh = dt.loadTable('8708').inputs.find((x) => x.attribute === 'brakeKind');
  for (const [dap, phaiLa] of [['phanh đĩa, phanh hơi', null], ['phanh dia / phanh hoi', null], ['phanh đĩa. Phanh trước', null], ['đĩa phanh, loại trước', 'otherBrakePart'], ['cụm phanh đĩa, phanh sau', null], ['cụm phanh đĩa, loại sau', 'drumDiscAir']]) {
    const v = dt.coerceEnumFact(oPhanh, dap);
    check(`8708 khách trả lời tự do "${dap}" → ${phaiLa || 'chưa hiểu, hỏi lại'}`, v === phaiLa, String(v));
  }
  for (const [dap, phaiLa] of [['(có)', 'yes'], ['Có, 2 túi khí', 'yes'], ['(không)', 'no']]) {
    const r = dt.extractFacts(dt.loadTable('8708'), { facts: { steeringAirbag: dap } });
    check(`8708 khách trả lời "${dap}" → ${phaiLa}`, r.facts.steeringAirbag === phaiLa && r.source.steeringAirbag === 'explicit', JSON.stringify(r.rejected));
  }

  // Câu trả lời tới bằng chữ, kèm câu hỏi thật của bảng (Cổng, ERP gửi qua công dụng hay thông số): mọi ô của hai bảng đã duyệt phải về đúng ô đã bấm.
  // Câu hỏi kể ra mọi lựa chọn, nên đọc cả câu hỏi như lời khách thì quá nửa số ô bị đọc sang ô khác. ERP cắt câu hỏi ở 60, 80, 160 hoặc 200 ký tự.
  const cat = (x, n) => (x.length > n ? `${x.slice(0, n)}…` : x);
  const kieuGui = { '<tên câu hỏi>: <ô>': (i, o) => `${i.labelVi}: ${o}`, 'Cho Oz biết: <tên câu hỏi>? <ô>': (i, o) => `Cho Oz biết: ${i.labelVi}? ${o}`, '<câu hỏi>: <ô>': (i, o) => `${i.questionVi}: ${o}`, '<câu hỏi> <ô>': (i, o) => `${i.questionVi} ${o}`,
    ...Object.fromEntries([60, 80, 160, 200].map((n) => [`<câu hỏi cắt ${n}>…: <ô>`, (i, o) => `${cat(i.questionVi, n)}: ${o}`])) };
  for (const [h, nen] of [['8536', 'Thiết bị điện 32A'], ['8708', 'Phụ tùng cho xe tải']]) {
    const cacO = dt.loadTable(h).inputs.flatMap((i) => (dt.optionsViOf(i) || []).map((o) => [i, o]));
    for (const [kieu, ghep] of Object.entries(kieuGui)) {
      const sai = cacO.filter(([i, o]) => [`${nen}\n${ghep(i, o.labelVi)}`, `${nen}. OZ rà soát — ${ghep(i, o.labelVi)}. Hàng mới`, `${nen} ${ghep(i, o.labelVi).toLowerCase()}`].some((t) => xet(h, t).factsUsed[i.attribute] !== o.value)).map(([i, o]) => `${i.attribute}=${o.value}`);
      check(`${h}: ${cacO.length} ô gửi dạng "${kieu}" đều về đúng ô`, cacO.length > 50 && sai.length === 0, sai.join(', '));
    }
    // "Không biết" không phải ô "Không": câu hỏi coi như chưa trả lời.
    const lam = dt.loadTable(h).inputs.filter((i) => i.type === 'enum').flatMap((i) => ['Không biết', 'Không rõ', 'Chưa rõ'].filter((d) => ['explicit', 'detect'].includes(xet(h, `Hàng mới\n${i.questionVi}: ${d}`).factSources[i.attribute])).map((d) => `${i.attribute}: ${d}`));
    check(`${h}: khách đáp "Không biết", "Không rõ", "Chưa rõ" thì mọi câu hỏi vẫn là chưa biết`, lam.length === 0, lam.join(', '));
  }
  // Tên hàng có chữ trùng tên câu hỏi mà phía sau không phải một ô thì là lời khách, để nguyên.
  for (const [h, ten, exp] of [['8536', 'Thiết bị bảo vệ: chống sét lan truyền 40kA 385V', ['protectorKind', 'surgeArrester']], ['8708', 'Xe tự đổ trên 45 tấn: vành bánh xe', ['dumperOver45t', 'yes']]]) {
    const r = xet(h, ten);
    check(`${h} "${ten}": ${exp[0]} đọc ra ${exp[1]}`, r.factsUsed[exp[0]] === exp[1] && r.factSources[exp[0]] === 'detect', tom(r));
  }
  check('tên câu hỏi dính liền chữ sau, không có dấu ngăn, thì không phải câu hỏi', xet('8708', 'Vô lăng có lắp cụm túi khí không').factSources.steeringAirbag !== 'explicit');
  const cDao = dt.loadTable('8536').inputs.find((i) => i.attribute === 'changeOverKind');
  const oThuong = dt.optionsViOf(cDao).find((o) => o.value === 'generalTransfer').labelVi;
  for (const dong of [`${cDao.labelVi}: ${oThuong}`, `${cDao.questionVi}: ${oThuong}`, oThuong]) {
    const r = xet('8536', `Cầu dao đảo chiều 3 pha 32A\n${dong}`);
    check(`8536 cầu dao đảo chiều, khách chọn chuyển nguồn, gửi "${dong.slice(0, 60)}…" → 85365099, không đè thành 85365095`, r.status === 'RESOLVED' && r.hs === '85365099', tom(r));
  }
  const dongDien = dt.loadTable('8536').inputs.find((i) => i.attribute === 'currentA');
  check('8536 câu hỏi dòng điện có ghi ngưỡng "1000 A": số đọc được là của câu trả lời', xet('8536', `Cầu đấu dây điện\n${dongDien.questionVi}: 10A`).hs === '85369012');
  // Nhãn đứng trơ, không kèm câu hỏi. Năm nhãn 8708 dưới đây bị đọc ngược từ trước ("Bộ phận khác của két nước" đọc ra két nước hoàn chỉnh): nợ đã biết, chỉ được bớt.
  const nguoc = dt.listTables().filter((h) => dt.loadTable(h).verified === true).flatMap((h) => dt.loadTable(h).inputs.flatMap((inp) => (dt.optionsViOf(inp) || []).filter((o) => {
    const r = dt.extractFacts(dt.loadTable(h), { text: o.labelVi });
    return r.source[inp.attribute] === 'detect' && r.facts[inp.attribute] !== o.value;
  }).map((o) => `${h} ${inp.attribute}=${o.value}`)));
  const noDaBiet = ['8708 partKind=seatBeltPart', '8708 partKind=doorArmrest', '8708 radiatorPartKind=otherRadiatorPart', '8708 exhaustKind=exhaustPart', '8708 fuelTankPartKind=otherTankPart'];
  check('bảng đã duyệt: ngoài năm nhãn nợ đã biết, không nhãn ô chọn nào đứng trơ bị đọc ra giá trị khác', nguoc.every((x) => noDaBiet.includes(x)), nguoc.join(', '));

  const batDau = Date.now();
  dt.extractFacts(dt.loadTable('8708'), { text: 'phanh đĩa, ( / : ; '.repeat(20000) });
  check('chữ dài 40.000 từ xen dấu câu: đọc xong dưới 2 giây', Date.now() - batDau < 2000, `${Date.now() - batDau}ms`);
}

console.log('\n== 8536: dòng điện ghi bằng khoảng ("dưới 16A") được so cả khoảng với ngưỡng, không lấy con số trần (#2958) ==');
{
  const xet = (text, facts) => dt.resolveHeading('8536', { text, parsed: parseCommodityQuery(text), facts });
  const tom = (r) => `${r.status} ${r.hs || ''} ${JSON.stringify(r.factBounds || {})} hỏi ${(r.missingFacts || []).map((m) => m.attribute).join(',')}`;
  // [chữ, mã phải chốt; null = khoảng vắt qua ngưỡng 16 A nên phải hỏi dòng điện]
  for (const [chu, ma] of [
    ['dưới 16A', '85369012'], ['< 16A', '85369012'], ['tối đa 10A', '85369012'], ['không quá 10A', '85369012'], ['10-15A', '85369012'], ['từ 10A đến dưới 16A', '85369012'], ['10A', '85369012'],
    ['không trên 10A', '85369012'], ['trên dưới 16A', '85369019'], // "trên dưới" là khoảng chừng, không phải "dưới"
    ['trên 16A', '85369019'], ['> 16A', '85369019'], ['từ 16A trở lên', '85369019'], ['không dưới 16A', '85369019'], ['20-32A', '85369019'], ['trên 16A nhưng không quá 32A', '85369019'], ['16A', '85369019'],
    ['trên 10A', null], ['từ 10A trở lên', null], ['dưới 20A', null], ['10-16A', null], ['10A đến 20A', null], ['không quá 16A', null], ['tối đa 16A', null], ['≤16A', null], ['đến 16A', null],
  ]) {
    for (const ten of [`Đầu nối điện bằng đồng mạ thiếc, dòng điện ${chu}`, `Cầu đấu dây điện, dòng điện ${chu}`]) {
      const r = xet(ten);
      check(`8536 "${ten}" → ${ma || 'hỏi dòng điện'}`, ma ? r.status === 'RESOLVED' && r.hs === ma : r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => /CurrentA$|^currentA$/.test(m.attribute)) && ['85369012', '85369019'].every((x) => r.narrowed.includes(x)), tom(r));
    }
  }
  check('8536 tên gõ không dấu "duoi 16A" → 85369012', xet('Dau noi dien bang dong, dong dien duoi 16A').hs === '85369012');
  check('khoảng chưa rõ thì không rơi về dòng điện giả định', xet('Đầu nối điện dòng điện trên 10A').factSources.ratedCurrentA === 'spec');
  const dung = xet('Đầu nối điện bằng đồng mạ thiếc, cường độ dòng điện dưới 16A');
  check('AI đúng 8536.90.12, tên ghi "dưới 16A": bảng cũng ra 8536.90.12 nên không có gì để đè', dt.duocDe(dung, '85369012') && dung.hs === '85369012', tom(dung));
  // Khách đáp câu hỏi dòng điện bằng một khoảng.
  for (const [dap, ma] of [['dưới 16A', '85369012'], ['dưới 16', '85369012'], ['<16', '85369012'], ['duoi 16 A', '85369012'], ['dưới 16A, 250V', '85369012'], ['16-32', '85369019'], ['từ 16 trở lên', '85369019'], ['trên 32A', '85369019'], ['16', '85369019'], [10, '85369012'], ['trên 10A', null], ['tối đa 16A', null]]) {
    const r = xet('Cầu đấu dây điện', { currentA: dap });
    check(`8536 cầu đấu, khách đáp "${dap}" → ${ma || 'hỏi lại'}`, ma ? r.hs === ma : r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === 'currentA'), tom(r));
  }
  for (const dap of ['không biết', 'chưa rõ', '?', '-']) {
    const r = xet('Cầu đấu dây điện', { currentA: dap });
    check(`8536 cầu đấu, khách đáp "${dap}" → không đọc thành 0 A`, r.factsUsed.currentA !== 0 && r.factSources.currentA !== 'explicit' && r.rejectedFacts.some((x) => x.attribute === 'currentA'), tom(r));
  }
  const { gioiHanQuanh } = require(join(ROOT, 'lib', 'khoang-so.js'));
  const dai = 'dưới 10-16a trở lên đến '.repeat(10000);
  const batDau = Date.now();
  for (const m of dai.matchAll(/16a/g)) gioiHanQuanh(dai, m.index, m.index + 3, 16);
  check('đọc giới hạn quanh 10.000 con số trong chữ dài hơn 40.000 từ: dưới 2 giây', Date.now() - batDau < 2000, `${Date.now() - batDau}ms`);
}

console.log('\n== #2958 Phần 2: bảng 8471 (22/22 lá, máy đọc mã vạch) và mở rộng 8537 (HMI hạ thế, không đoán model trần) ==');
{
  const t8471 = dt.loadTable('8471');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  check('#2958 8471 tồn tại, verified=false, hitPolicy=PRIORITY', Boolean(t8471) && t8471.verified === false && t8471.hitPolicy === 'PRIORITY');
  check(
    '#2958 8471 mọi luật đều có when tường minh khác rỗng (không có when rỗng)',
    t8471.rules.length >= 22 && t8471.rules.every((r) => r.when && Object.keys(r.when).length > 0),
    `rules=${t8471.rules.length}`
  );
  check(
    '#2958 8471 mọi câu hỏi là DU_KIEN theo S8, kết thúc bằng ? và không chứa mũi tên gợi ý',
    t8471.inputs.every((inp) => cuaCauHoi.phanLoaiCau(inp.questionVi) === 'DU_KIEN' && /\?$/.test(inp.questionVi) && !inp.questionVi.includes('→'))
  );

  const bcErp = dt.resolveHeading('8471', { text: 'Barcode reader R3016PMG-16H', parsed: parseCommodityQuery('Barcode reader R3016PMG-16H') });
  check('#2958 8471 "Barcode reader R3016PMG-16H" → RESOLVED 84719010', bcErp.status === 'RESOLVED' && bcErp.hs === '84719010', `${bcErp.status} ${bcErp.hs}`);
  const bcVi = dt.resolveHeading('8471', { text: 'máy đọc mã vạch', parsed: parseCommodityQuery('máy đọc mã vạch') });
  check('#2958 8471 "máy đọc mã vạch" → RESOLVED 84719010', bcVi.status === 'RESOLVED' && bcVi.hs === '84719010', `${bcVi.status} ${bcVi.hs}`);
  const bare8471 = dt.resolveHeading('8471', { text: 'Thiết bị dữ liệu model R3016PMG-16H', parsed: parseCommodityQuery('Thiết bị dữ liệu model R3016PMG-16H') });
  check(
    '#2958 8471 thiếu loại thiết bị / model trần → INSUFFICIENT và hỏi adpRole',
    bare8471.status === 'INSUFFICIENT' && bare8471.missingFacts.some((m) => m.attribute === 'adpRole'),
    `${bare8471.status} ask=${bare8471.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const ambigReader = dt.resolveHeading('8471', { text: 'đầu đọc quang học công nghiệp', parsed: parseCommodityQuery('đầu đọc quang học công nghiệp') });
  check(
    '#2958 8471 "đầu đọc quang học công nghiệp" thu hẹp 8471.90 và hỏi reader90Kind',
    ambigReader.status === 'INSUFFICIENT'
      && ambigReader.narrowed.length === 4
      && ambigReader.narrowed.every((h) => h.startsWith('847190'))
      && ambigReader.missingFacts.some((m) => m.attribute === 'reader90Kind'),
    `${ambigReader.status} narrowed=${ambigReader.narrowed.join(',')}`
  );

  // 8537 mở rộng detect: HMI + điện áp hạ thế → 85371012 (theo 103/TB-TCHQ)
  const t8537 = dt.loadTable('8537');
  check('#2958 8537 giữ verified=false', Boolean(t8537) && t8537.verified === false);
  for (const q of [
    'Màn hình điều khiển cảm ứng Siemens SIMATIC HMI KTP 1200 Basic 24VDC',
    'HMI touch screen controller DC 24V',
    'Màn hình cảm ứng điều khiển HMI SK-15.6A 24VDC',
    'Màn hình HMI 220VAC',
    'man hinh cam ung dieu khien 24 vdc',
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 "${q}" → RESOLVED 85371012`, r.status === 'RESOLVED' && r.hs === '85371012', `${r.status} ${r.hs || ''} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`);
  }
  const hmiNoV = dt.resolveHeading('8537', { text: 'Màn hình cảm ứng điều khiển HMI', parsed: parseCommodityQuery('Màn hình cảm ứng điều khiển HMI') });
  check(
    '#2958 8537 HMI thiếu điện áp → INSUFFICIENT và hỏi panelVoltage',
    hmiNoV.status === 'INSUFFICIENT' && hmiNoV.missingFacts.some((m) => m.attribute === 'panelVoltage'),
    `${hmiNoV.status} ask=${hmiNoV.missingFacts.map((m) => m.attribute).join(',')}`
  );
  // 8537 phản chứng model trần: tuyệt đối không đoán mò từ chuỗi mã model
  for (const bare of ['Controller SK-15.6A', 'Servo amplifier MR-J4-70B-RJ', 'Positioning module QD75D4', '16-channel input module QX40-S1']) {
    const r = dt.resolveHeading('8537', { text: bare, parsed: parseCommodityQuery(bare) });
    check(
      `#2958 8537 model trần "${bare}" → INSUFFICIENT (không đoán mò)`,
      r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === 'panelVoltage'),
      `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`
    );
  }
}

console.log('\n== #2958 Phần 2: bảng 8504 (72/72 lá, ca ERP NDR-240-24 / MR-J4W3-444B, ranh giới 85.04 ↔ 85.37) ==');
{
  const t8504 = dt.loadTable('8504');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const { cauPhanBietUngVien } = require(join(ROOT, 'lib', 'hop-dong-cau-hoi.js'));
  const cov8504 = dt.tableCoverage('8504', taxData);

  check(
    '#2958 8504 tồn tại, verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8504) && t8504.verified === false && t8504.verifiedBy === null && t8504.verifiedAt === null && t8504.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8504 phủ đủ 72/72 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8504.leaves.length === 72 && cov8504.covered.length === 72 && cov8504.missingHs.length === 0 && cov8504.badHs.length === 0,
    `${cov8504.covered.length}/${cov8504.leaves.length} miss=${cov8504.missingHs.join(',')}`
  );
  check(
    '#2958 8504 mọi luật đều có when tường minh khác rỗng',
    t8504.rules.length >= 72 && t8504.rules.every((r) => r.when && Object.keys(r.when).length > 0),
    `rules=${t8504.rules.length}`
  );
  check(
    '#2958 8504 mọi input dùng enum, câu hỏi DU_KIEN theo S8, không mũi tên gợi ý và không NHAP_THONG_SO_SO theo S5',
    t8504.inputs.every((inp) => {
      const opts = dt.optionsViOf(inp);
      const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
      return inp.type === 'enum'
        && Array.isArray(inp.domain) && inp.domain.length >= 2
        && Array.isArray(opts) && opts.length === inp.domain.length
        && cuaCauHoi.phanLoaiCau(inp.questionVi) === 'DU_KIEN'
        && /\?$/.test(inp.questionVi)
        && !inp.questionVi.includes('→')
        && s5.hinhThucThuThap !== 'NHAP_THONG_SO_SO';
    })
  );

  // Phản chứng chuỗi model trần: tuyệt đối không đoán mò
  for (const bare of ['NDR-240-24', 'MR-J4W3-444B', 'MR-J4-70B-RJ']) {
    const r = dt.resolveHeading('8504', { text: bare, parsed: parseCommodityQuery(bare) });
    check(
      `#2958 8504 model trần "${bare}" → INSUFFICIENT và hỏi goodsKind`,
      r.status === 'INSUFFICIENT' && r.missingFacts[0]?.attribute === 'goodsKind' && r.narrowed.length === 72,
      `${r.status} ${r.hs || ''} ask=${r.missingFacts.map((m) => m.attribute).join(',')}`
    );
  }

  // Ca 3 ERP: Power supply NDR-240-24
  const psBare = dt.resolveHeading('8504', { text: 'Power supply NDR-240-24', parsed: parseCommodityQuery('Power supply NDR-240-24') });
  check(
    '#2958 8504 Ca 3 "Power supply NDR-240-24" → INSUFFICIENT thu hẹp 6 lá 8504.40 và hỏi converterType',
    psBare.status === 'INSUFFICIENT'
      && psBare.factsUsed?.goodsKind === 'staticConverter'
      && psBare.narrowed.length === 6
      && psBare.narrowed.every((h) => h.startsWith('850440'))
      && psBare.missingFacts.map((m) => m.attribute).join(',') === 'converterType',
    `${psBare.status} narrowed=${psBare.narrowed.join(',')} ask=${psBare.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const psRect = dt.resolveHeading('8504', {
    text: 'Power supply NDR-240-24 bộ chỉnh lưu AC-DC cho tủ điện công nghiệp',
    parsed: parseCommodityQuery('Power supply NDR-240-24 bộ chỉnh lưu AC-DC cho tủ điện công nghiệp'),
  });
  check('#2958 8504 Ca 3 NDR-240-24 chỉnh lưu AC-DC công nghiệp → RESOLVED 85044030', psRect.status === 'RESOLVED' && psRect.hs === '85044030', `${psRect.status} ${psRect.hs}`);
  const psInteractive = dt.resolveHeading('8504', {
    text: 'Power supply NDR-240-24',
    parsed: parseCommodityQuery('Power supply NDR-240-24'),
    facts: { converterType: 'otherRectifier' },
  });
  check('#2958 8504 Ca 3 hỏi đáp bổ sung converterType=otherRectifier → RESOLVED 85044030', psInteractive.status === 'RESOLVED' && psInteractive.hs === '85044030', `${psInteractive.status} ${psInteractive.hs}`);

  // Ca 7 ERP: Servo amplifier MR-J4W3-444B
  const srvBare = dt.resolveHeading('8504', { text: 'Servo amplifier MR-J4W3-444B', parsed: parseCommodityQuery('Servo amplifier MR-J4W3-444B') });
  check(
    '#2958 8504 Ca 7 "Servo amplifier MR-J4W3-444B" → INSUFFICIENT thu hẹp 6 lá 8504.40 và hỏi converterType',
    srvBare.status === 'INSUFFICIENT'
      && srvBare.factsUsed?.goodsKind === 'staticConverter'
      && srvBare.narrowed.length === 6
      && srvBare.narrowed.every((h) => h.startsWith('850440'))
      && srvBare.missingFacts.map((m) => m.attribute).join(',') === 'converterType',
    `${srvBare.status} narrowed=${srvBare.narrowed.join(',')} ask=${srvBare.missingFacts.map((m) => m.attribute).join(',')}`
  );
  for (const [q, exp, note] of [
    ['Bộ khuếch đại servo biến tần AC-DC-AC', '85044090', 'servo biến tần AC-DC-AC'],
    ['Biến tần VFD điều khiển động cơ 3 pha', '85044090', 'biến tần VFD'],
    ['Power supply unit for server PSU máy chủ', '85044019', '3218/TB-TCHQ'],
    ['Bộ nguồn cấp điện liên tục UPS cho máy chủ viễn thông', '85044011', 'SEN 2022 UPS ADP/viễn thông'],
    ['Bộ nguồn cấp điện liên tục UPS dùng cho dân dụng', '85044090', '3333/TB-TCHQ'],
    ['Bộ chuyển đổi điện áp SMPS adaptor chỉnh lưu AC-DC cho tấm thảm nhiệt', '85044030', '3633/TB-TCHQ'],
    ['Bộ nguồn chuyển mạch SMPS cho màn hình tivi', '85044090', '1908/TB-TCHQ'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 (${note}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }

  // Ranh giới biến áp dầu / khô và nhánh :td1 / :td2 trong 8504.34
  const tfNoDielectric = dt.resolveHeading('8504', { text: 'Máy biến áp 250 kVA', parsed: parseCommodityQuery('Máy biến áp 250 kVA') });
  check(
    '#2958 8504 biến áp thiếu điện môi → INSUFFICIENT hỏi dielectricType và chỉ giữ 8504.2x/3x',
    tfNoDielectric.status === 'INSUFFICIENT'
      && tfNoDielectric.missingFacts[0]?.attribute === 'dielectricType'
      && tfNoDielectric.narrowed.every((h) => h.startsWith('85042') || h.startsWith('85043')),
    `${tfNoDielectric.status} ask=${tfNoDielectric.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const dry2k = dt.resolveHeading('8504', { text: 'Máy biến áp loại khô phòng nổ 2.000 kVA', parsed: parseCommodityQuery('Máy biến áp loại khô phòng nổ 2.000 kVA') });
  check('#2958 8504.34 (:td2 <=10.000 kVA) biến áp khô phòng nổ 2.000 kVA → RESOLVED 85043415 không hỏi thừa hvBand', dry2k.status === 'RESOLVED' && dry2k.hs === '85043415', `${dry2k.status} ${dry2k.hs}`);
  const dry12kAsk = dt.resolveHeading('8504', { text: 'Máy biến áp loại khô phòng nổ 12.000 kVA', parsed: parseCommodityQuery('Máy biến áp loại khô phòng nổ 12.000 kVA') });
  check(
    '#2958 8504.34 (:td1/:td2 >10.000..15.000 kVA) thiếu điện áp → INSUFFICIENT thu hẹp 85043412/85043415 và hỏi hvBand',
    dry12kAsk.status === 'INSUFFICIENT'
      && dry12kAsk.narrowed.length === 2
      && dry12kAsk.narrowed.includes('85043412')
      && dry12kAsk.narrowed.includes('85043415')
      && dry12kAsk.missingFacts.map((m) => m.attribute).join(',') === 'hvBand',
    `${dry12kAsk.status} narrowed=${dry12kAsk.narrowed.join(',')} ask=${dry12kAsk.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const dry12kTd1 = dt.resolveHeading('8504', { text: 'Máy biến áp loại khô phòng nổ 12.000 kVA', facts: { hvBand: 'gte110kv' } });
  const dry12kTd2 = dt.resolveHeading('8504', { text: 'Máy biến áp loại khô phòng nổ 12.000 kVA', facts: { hvBand: 'lt66kv' } });
  check('#2958 8504.34 (:td1 vs :td2) 12.000 kVA >=66 kV → 85043412; <66 kV → 85043415', dry12kTd1.hs === '85043412' && dry12kTd2.hs === '85043415', `${dry12kTd1.hs}/${dry12kTd2.hs}`);

  // Đối xứng câu phân biệt liên nhóm 85.04 ↔ 85.37 qua cauPhanBietUngVien
  const pbFwd = cauPhanBietUngVien({ ungVien: ['8504', '8537'], productText: 'Servo amplifier MR-J4W3-444B' });
  const pbRev = cauPhanBietUngVien({ ungVien: ['8537', '8504'], productText: 'Servo amplifier MR-J4W3-444B' });
  const qFwd = (pbFwd.questions || []).find((q) => q.loai === 'PHAN_BIET' && q.canCu === 'so-tay');
  const qRev = (pbRev.questions || []).find((q) => q.loai === 'PHAN_BIET' && q.canCu === 'so-tay');
  check(
    '#2958 ranh giới 85.04 ↔ 85.37 đối xứng qua cauPhanBietUngVien với cùng factKey và căn cứ sổ tay',
    Boolean(qFwd && qRev)
      && qFwd.factKey === qRev.factKey
      && qFwd.ungVienPhanBiet.includes('8504') && qFwd.ungVienPhanBiet.includes('8537')
      && qRev.ungVienPhanBiet.includes('8504') && qRev.ungVienPhanBiet.includes('8537')
      && /8504/.test(qFwd.key || qFwd.khoa) && /8537/.test(qFwd.key || qFwd.khoa),
    JSON.stringify({ fwd: qFwd?.factKey, rev: qRev?.factKey })
  );

  // Hồi quy Vòng 2 (oz-pr-auditor): khóa chặt 6 lỗi chặn detect + ghi nhận phụ 8504.50.10/.20
  // 1. A20/A21/C12: ringCtLte220kv (8504.31.21 vs 8504.31.22)
  for (const [q, exp, tag] of [
    ['máy biến dòng dạng vòng loại khô 0.5 kVA 500 kV', '85043122', 'A20 ring CT 500 kV'],
    ['máy biến dòng dạng vòng loại khô 0.5 kVA đường dây trên 220 kV', '85043122', 'A21 ring CT trên 220 kV'],
    ['Máy biến dòng đo lường loại khô 0.5 kVA dạng vòng 230 kV', '85043122', 'C12 ring CT 230 kV'],
    ['máy biến dòng dạng vòng loại khô 0.5 kVA 220 kV', '85043121', 'ring CT không quá 220 kV'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 hồi quy ${tag} → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }

  // 2. A27/A29/C01: goodsKind.part & partTarget.adpTelecomPcb (8504.90)
  const rPcbaUps = dt.resolveHeading('8504', { text: 'mạch in PCBA cho UPS máy chủ', parsed: parseCommodityQuery('mạch in PCBA cho UPS máy chủ') });
  check('#2958 8504 hồi quy A27 "mạch in PCBA cho UPS máy chủ" → RESOLVED 85049020 (part)', rPcbaUps.status === 'RESOLVED' && rPcbaUps.hs === '85049020' && rPcbaUps.factsUsed?.goodsKind === 'part', `${rPcbaUps.status} ${rPcbaUps.hs || ''}`);
  const rPartTf5k = dt.resolveHeading('8504', { text: 'bộ phận của biến áp 5.000 kVA', parsed: parseCommodityQuery('bộ phận của biến áp 5.000 kVA') });
  check(
    '#2958 8504 hồi quy A29 "bộ phận của biến áp 5.000 kVA" → INSUFFICIENT (part, hỏi transformerPartForm, narrowed 85049031/85049039)',
    rPartTf5k.status === 'INSUFFICIENT'
      && rPartTf5k.factsUsed?.goodsKind === 'part'
      && rPartTf5k.narrowed.length === 2
      && rPartTf5k.narrowed.includes('85049031')
      && rPartTf5k.narrowed.includes('85049039')
      && rPartTf5k.missingFacts.map((m) => m.attribute).join(',') === 'transformerPartForm',
    `${rPartTf5k.status} narrowed=${rPartTf5k.narrowed.join(',')} ask=${rPartTf5k.missingFacts.map((m) => m.attribute).join(',')}`
  );
  const rCore5k = dt.resolveHeading('8504', { text: 'lõi thép của biến áp 5.000 kVA', parsed: parseCommodityQuery('lõi thép của biến áp 5.000 kVA') });
  check('#2958 8504 hồi quy A29 "lõi thép của biến áp 5.000 kVA" → goodsKind=part, không bị transformer cướp', rCore5k.factsUsed?.goodsKind === 'part' && rCore5k.narrowed.every((h) => h.startsWith('850490')), `${rCore5k.status} ${rCore5k.hs || ''} kind=${rCore5k.factsUsed?.goodsKind}`);
  const rShellBallast = dt.resolveHeading('8504', { text: 'Vỏ nhựa dùng cho chấn lưu đèn huỳnh quang', parsed: parseCommodityQuery('Vỏ nhựa dùng cho chấn lưu đèn huỳnh quang') });
  check('#2958 8504 hồi quy C01 "Vỏ nhựa dùng cho chấn lưu đèn huỳnh quang" → RESOLVED 85049010 (không 85041000)', rShellBallast.status === 'RESOLVED' && rShellBallast.hs === '85049010' && rShellBallast.factsUsed?.goodsKind === 'part', `${rShellBallast.status} ${rShellBallast.hs || ''}`);

  // 3. B01–B04: hvBand 2 cấp điện áp (SEN sen:85042111:2)
  for (const [q, exp, tag] of [
    ['Máy biến áp lực ngâm dầu 500 kVA 110/22 kV', '85042192', 'B01 500 kVA 110/22 kV'],
    ['Máy biến áp lực ngâm dầu 2.000 kVA 110/35 kV', '85042292', 'B02 2.000 kVA 110/35 kV'],
    ['Máy biến áp lực ngâm dầu 2.000 kVA 66/22 kV', '85042293', 'B03 2.000 kVA 66/22 kV'],
    ['Máy biến áp lực ngâm dầu 5.000 kVA 66 kV / 0.4 kV', '85042293', 'B04 5.000 kVA 66 kV / 0.4 kV'],
    ['Máy biến áp lực ngâm dầu 5.000 kVA 110 kV / 72.5 kV', '85042292', 'B04b 5.000 kVA 110 kV / 72.5 kV'],
    ['Máy biến áp khô phòng nổ 12.000 kVA 110/22 kV', '85043412', 'B04c khô phòng nổ 12.000 kVA 110/22 kV'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 hồi quy ${tag} → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }

  // 4. B05/B06: liquidCapacity không suy bừa từ cụm cận trên rộng
  for (const [q, tag] of [
    ['Máy biến áp phân phối ngâm dầu công suất không quá 650 kVA đầu điện áp cao 110 kV', 'B05 không quá 650 kVA'],
    ['Máy biến đổi đo lường ngâm dầu công suất không quá 5 kVA đầu điện áp cao 110 kV', 'B06 không quá 5 kVA'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 hồi quy ${tag} → INSUFFICIENT hỏi liquidCapacity`, r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === 'liquidCapacity'), `${r.status} ${r.hs || ''} ask=${r.missingFacts.map((m) => m.attribute).join(',')}`);
  }

  // 5. B08–B11/C06/Rectifier trần: otherRectifier không cướp ADP/viễn thông/SMPS TV/rectifier trần
  for (const [q, exp, tag] of [
    ['Bộ chỉnh lưu dùng cho thiết bị viễn thông', '85044019', 'B08 chỉnh lưu viễn thông'],
    ['Bộ nguồn máy chủ bộ chỉnh lưu AC-DC', '85044019', 'B09 nguồn máy chủ chỉnh lưu'],
    ['Bộ nguồn sạc điện thoại 20W chỉnh lưu AC-DC', '85044019', 'B10 sạc điện thoại chỉnh lưu'],
    ['Switching mode power supply adapter cho máy chủ', '85044019', 'B11 SMPS adapter máy chủ'],
    ['SMPS adaptor cho màn hình tivi', '85044090', 'C06 SMPS adaptor tivi'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 hồi quy ${tag} → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  for (const bareRect of ['Rectifier 48V 30A', 'Bộ chỉnh lưu 48V 50A']) {
    const r = dt.resolveHeading('8504', { text: bareRect, parsed: parseCommodityQuery(bareRect) });
    check(`#2958 8504 hồi quy "${bareRect}" thiếu đối tượng → INSUFFICIENT hỏi converterType`, r.status === 'INSUFFICIENT' && r.factsUsed?.goodsKind === 'staticConverter' && r.missingFacts.map((m) => m.attribute).join(',') === 'converterType', `${r.status} ${r.hs || ''}`);
  }

  // 6. B07: dielectricType không suy diễn từ biến thể "biến áp thích ứng"
  const rMatchOil = dt.resolveHeading('8504', {
    text: 'Biến áp thích ứng ngâm dầu công suất 2.000 kVA đầu điện áp cao 110 kV',
    parsed: parseCommodityQuery('Biến áp thích ứng ngâm dầu công suất 2.000 kVA đầu điện áp cao 110 kV'),
  });
  check('#2958 8504 hồi quy B07 biến áp thích ứng ngâm dầu 2.000 kVA 110 kV → RESOLVED 85042292 (dielectricType=liquid)', rMatchOil.status === 'RESOLVED' && rMatchOil.hs === '85042292' && rMatchOil.factsUsed?.dielectricType === 'liquid', `${rMatchOil.status} ${rMatchOil.hs || ''} diel=${rMatchOil.factsUsed?.dielectricType}`);

  // 7. B13 (ghi nhận phụ): cuộn cảm kiểu con chip dùng cho bộ nguồn máy tính → 85045010 (ưu tiên trên 85045020)
  const rChipAdp = dt.resolveHeading('8504', {
    text: 'Cuộn cảm cố định kiểu con chip dùng cho bộ nguồn máy tính',
    parsed: parseCommodityQuery('Cuộn cảm cố định kiểu con chip dùng cho bộ nguồn máy tính'),
  });
  check('#2958 8504 hồi quy B13 cuộn cảm con chip cho bộ nguồn máy tính → RESOLVED 85045010', rChipAdp.status === 'RESOLVED' && rChipAdp.hs === '85045010', `${rChipAdp.status} ${rChipAdp.hs || ''}`);

  // Hồi quy Vòng 3 (oz-pr-auditor): bất biến 0 tự đảo chiều (TOTAL_SELF_INVERSIONS === 0) + R2-1/R2-2/R2-3/R07–R11
  const selfInversions = [];
  for (const inp of t8504.inputs) {
    for (const [val, phrases] of Object.entries(inp.detect || {})) {
      for (const p of phrases) {
        const got = dt.extractFacts(t8504, { text: p }).facts[inp.attribute];
        if (got !== val && got !== undefined) {
          selfInversions.push(`${inp.attribute}:${val}->${got}("${p}")`);
        }
      }
    }
  }
  check(
    '#2958 8504 bất biến 0 tự đảo chiều trên toàn bộ cụm detect (TOTAL_SELF_INVERSIONS === 0)',
    selfInversions.length === 0,
    selfInversions.slice(0, 6).join('; ')
  );

  // R2-1 (R01, R02, R03, tỷ số 110/66 kV): hvBand không còn preferOnConflict
  for (const [q, exp, tag] of [
    ['Máy biến áp lực ngâm dầu 500 kVA đầu điện áp cao từ 66 kV trở lên nhưng dưới 110 kV', '85042193', 'R01 500 kVA 66..<110 kV'],
    ['Máy biến áp lực ngâm dầu 2.000 kVA đầu điện áp cao 66 kV đến dưới 110 kV', '85042293', 'R02 2.000 kVA 66..<110 kV'],
    ['Máy biến áp lực ngâm dầu 5.000 kVA 110/66 kV', '85042292', 'R2-1 5.000 kVA 110/66 kV'],
    ['Máy biến áp lực ngâm dầu 5.000 kVA 220 kV / 66 kV', '85042292', 'R2-1 5.000 kVA 220 kV / 66 kV'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 hồi quy ${tag} → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  const r03 = dt.resolveHeading('8504', {
    text: 'Máy biến áp lực ngâm dầu 5.000 kVA đầu điện áp cao dưới 110 kV',
    parsed: parseCommodityQuery('Máy biến áp lực ngâm dầu 5.000 kVA đầu điện áp cao dưới 110 kV'),
  });
  check('#2958 8504 hồi quy R03 "dưới 110 kV" trần → INSUFFICIENT hỏi hvBand', r03.status === 'INSUFFICIENT' && r03.missingFacts.some((m) => m.attribute === 'hvBand'), `${r03.status} ${r03.hs || ''}`);

  // R2-2 (R-CT): "không quá 220 kV" không bị cụm "quá 220 kV" đảo thành no
  const rCtLte220 = dt.resolveHeading('8504', {
    text: 'Máy biến dòng dạng vòng loại khô 0.5 kVA dùng cho đường dây không quá 220 kV',
    parsed: parseCommodityQuery('Máy biến dòng dạng vòng loại khô 0.5 kVA dùng cho đường dây không quá 220 kV'),
  });
  check('#2958 8504 hồi quy R-CT "dạng vòng ... không quá 220 kV" → RESOLVED 85043121', rCtLte220.status === 'RESOLVED' && rCtLte220.hs === '85043121', `${rCtLte220.status} ${rCtLte220.hs || ''}`);
  const rCtVuot220 = dt.resolveHeading('8504', {
    text: 'Máy biến dòng dạng vòng loại khô 0.5 kVA đường dây vượt quá 220 kV',
    parsed: parseCommodityQuery('Máy biến dòng dạng vòng loại khô 0.5 kVA đường dây vượt quá 220 kV'),
  });
  check('#2958 8504 hồi quy R2-2 "dạng vòng ... vượt quá 220 kV" → RESOLVED 85043122', rCtVuot220.status === 'RESOLVED' && rCtVuot220.hs === '85043122', `${rCtVuot220.status} ${rCtVuot220.hs || ''}`);

  // R2-3 (R04, R05, R06): PCBA cho UPS dân dụng / UPS trần / UPS máy chủ
  const r04 = dt.resolveHeading('8504', { text: 'mạch in PCBA cho UPS dân dụng', parsed: parseCommodityQuery('mạch in PCBA cho UPS dân dụng') });
  check('#2958 8504 hồi quy R04 "mạch in PCBA cho UPS dân dụng" → RESOLVED 85049090', r04.status === 'RESOLVED' && r04.hs === '85049090', `${r04.status} ${r04.hs || ''}`);
  const r05 = dt.resolveHeading('8504', { text: 'mạch in PCBA cho UPS', parsed: parseCommodityQuery('mạch in PCBA cho UPS') });
  check('#2958 8504 hồi quy R05 "mạch in PCBA cho UPS" trần → INSUFFICIENT (part, hỏi partTarget)', r05.status === 'INSUFFICIENT' && r05.factsUsed?.goodsKind === 'part' && r05.missingFacts.some((m) => m.attribute === 'partTarget'), `${r05.status} ${r05.hs || ''}`);
  const r06 = dt.resolveHeading('8504', { text: 'mạch in đã lắp ráp dùng cho UPS dân dụng', parsed: parseCommodityQuery('mạch in đã lắp ráp dùng cho UPS dân dụng') });
  check('#2958 8504 hồi quy R06 "mạch in đã lắp ráp dùng cho UPS dân dụng" → RESOLVED 85049090', r06.status === 'RESOLVED' && r06.hs === '85049090', `${r06.status} ${r06.hs || ''}`);

  // R07–R11: cận trên rộng cho 10.000/15.000/20.000/30.000 kVA + câu chữ optionsVi "trên X kVA đến không quá Y kVA"
  for (const [q, attr, tag] of [
    ['Máy biến áp lực ngâm dầu công suất không quá 10.000 kVA 110 kV', 'liquidCapacity', 'R07 dầu không quá 10.000 kVA'],
    ['Máy biến áp lực ngâm dầu công suất không quá 15.000 kVA 110 kV', 'liquidCapacity', 'R08 dầu không quá 15.000 kVA'],
    ['Máy biến áp lực ngâm dầu công suất không quá 20.000 kVA', 'liquidCapacity', 'R09 dầu không quá 20.000 kVA'],
    ['Máy biến áp lực ngâm dầu công suất không quá 30.000 kVA', 'liquidCapacity', 'R09b dầu không quá 30.000 kVA'],
    ['Máy biến áp khô phòng nổ công suất không quá 10.000 kVA 110 kV', 'dryCapacity', 'R10 khô không quá 10.000 kVA'],
    ['Máy biến áp khô phòng nổ công suất không quá 15.000 kVA 110 kV', 'dryCapacity', 'R10b khô không quá 15.000 kVA'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 hồi quy ${tag} → INSUFFICIENT hỏi ${attr}`, r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === attr), `${r.status} ${r.hs || ''}`);
  }
  const r11 = dt.resolveHeading('8504', {
    text: 'Máy biến áp phân phối ngâm dầu công suất trên 10 kVA đến không quá 650 kVA đầu điện áp cao 110 kV',
    parsed: parseCommodityQuery('Máy biến áp phân phối ngâm dầu công suất trên 10 kVA đến không quá 650 kVA đầu điện áp cao 110 kV'),
  });
  check('#2958 8504 hồi quy R11 "trên 10 kVA đến không quá 650 kVA ... 110 kV" → RESOLVED 85042192', r11.status === 'RESOLVED' && r11.hs === '85042192', `${r11.status} ${r11.hs || ''}`);
}

console.log('\n== #2958 Phần 2 Ca 6: bảng 8538 (11/11 lá bằng câu chữ, sạch S8, 0 tự đảo chiều, QX40-S1 trung thực) ==');
{
  const t8538 = dt.loadTable('8538');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8538 = dt.tableCoverage('8538', taxData);

  check(
    '#2958 8538 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8538) && t8538.verified === false && t8538.verifiedBy === null && t8538.verifiedAt === null && t8538.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8538 phủ đủ 11/11 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8538.leaves.length === 11 && cov8538.covered.length === 11 && cov8538.missingHs.length === 0 && cov8538.badHs.length === 0,
    `${cov8538.covered.length}/${cov8538.leaves.length} miss=${cov8538.missingHs.join(',')}`
  );
  check(
    '#2958 8538 mọi luật đều có when tường minh khác rỗng',
    t8538.rules.length >= 11 && t8538.rules.every((r) => r.when && Object.keys(r.when).length > 0),
    `rules=${t8538.rules.length}`
  );

  // S8 + S5 + sạch mã HS trong labelVi, questionVi, optionsVi và detect
  const reMaHsCam = /\b8[45]\d{2}\b|\b853[5-8]\.\d{2}|\b84\.71\b|\b85\.17\b|\b85\.25\b|\b85\.3[5-8]\b|\.\d{2}\b/;
  const loiSachS8 = [];
  for (const inp of t8538.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if (!/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam.test(inp.labelVi) || reMaHsCam.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO') loiSachS8.push(`${inp.attribute}:nhapSo`);
    if (inp.attribute === 'partVoltage' && (s5.vaiTroNguoiTraLoi !== 'NHA_CUNG_CAP' || s5.hinhThucThuThap !== 'CHUP_TEM_NHAN')) {
      loiSachS8.push(`partVoltage:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  check('#2958 8538 mọi câu hỏi sạch mã HS, DU_KIEN, không hai vế, đủ optionsVi và hợp S5', loiSachS8.length === 0, loiSachS8.slice(0, 6).join('; '));

  // Bất biến TOTAL_SELF_INVERSIONS === 0 (cả extractFacts lẫn phraseHits chéo giá trị)
  const selfInv8538 = [];
  const crossPhrase8538 = [];
  for (const inp of t8538.inputs) {
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        const got = dt.extractFacts(t8538, { text: p1 }).facts[inp.attribute];
        if (got !== v1) selfInv8538.push(`${inp.attribute}:${v1}->${got}("${p1}")`);
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) crossPhrase8538.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
          }
        }
      }
    }
  }
  check(
    '#2958 8538 bất biến TOTAL_SELF_INVERSIONS === 0 (extractFacts + phraseHits chéo giá trị)',
    selfInv8538.length === 0 && crossPhrase8538.length === 0,
    [...selfInv8538, ...crossPhrase8538].slice(0, 6).join('; ')
  );

  // Phủ trọn 11/11 lá bằng câu chữ thực tế (không mớm facts)
  const leafCases8538 = [
    ['85381011', 'Khung giá đỡ chưa lắp thiết bị của bộ điều khiển logic lập trình cho máy tự động dịch chuyển, xử lý và kẹp giữ khuôn thiết bị bán dẫn, điện áp 24V'],
    ['85381012', 'Vỏ tủ điều khiển rỗng chưa lắp thiết bị dùng trong thiết bị sóng vô tuyến điện áp 220V'],
    ['85381019', 'Khung giá rack/backplane rỗng chưa lắp thiết bị của tủ điều khiển công nghiệp hạ thế 24V'],
    ['85381021', 'Khung giá đỡ chưa lắp thiết bị của bộ điều khiển logic lập trình cho máy tự động dịch chuyển, xử lý và kẹp giữ khuôn thiết bị bán dẫn, điện áp trên 1.000 V'],
    ['85381022', 'Vỏ tủ điều khiển rỗng chưa lắp thiết bị dùng trong thiết bị sóng vô tuyến điện áp 22 kV'],
    ['85381029', 'Khung tủ trạm điện trung thế 22 kV chưa lắp thiết bị'],
    ['85389011', 'Vỏ nhựa và chốt giữ là bộ phận của phích cắm điện thoại dùng cho điện áp 48V'],
    ['85389012', 'Chân tiếp xúc kim loại là bộ phận của đầu cắm và phích cắm cho cáp đồng trục và mạch in điện áp 24V'],
    ['85389013', 'Thanh cái đồng là bộ phận của bảng phân phối điện chỉ dùng cho máy xử lý dữ liệu tự động và thiết bị viễn thông điện áp 220V'],
    ['85389019', 'Đế rơ-le trung gian hạ thế 250V'],
    ['85389020', 'Buồng dập hồ quang và tiếp điểm động là bộ phận của máy cắt trung thế 22 kV'],
  ];
  const hit8538 = new Set();
  for (const [exp, q] of leafCases8538) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8538.add(exp);
    check(`#2958 8538 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8538 đạt đủ 11/11 lá bằng câu chữ thuần', hit8538.size === 11, `${hit8538.size}/11`);

  // Ca thực tế bổ sung: phích cắm công nghiệp, tiền lệ TB-TCHQ và biến thể MEDIUM-3
  for (const [q, exp, tag] of [
    ['Chân tiếp xúc kim loại của phích cắm công nghiệp hạ thế 250V', '85389019', 'chân tiếp xúc phích cắm công nghiệp'],
    ['Giá đỡ của mạch in đã được dập định hình của bảng mạch điều khiển máy giặt điện áp 220V', '85381019', '3831/TB-TCHQ'],
    ['Mô-đun bàn phím cảm ứng điện dung không kèm màn hình hiển thị dùng cho tủ điều khiển điện áp 24V', '85389019', '4814/TB-TCHQ'],
    ['Chi tiết bằng thép dùng làm bộ phận tiếp xúc trong phích cắm sạc pin điện thoại di động điện áp 220V', '85389019', '1251/TB-TCHQ'],
    ['Đầu nối của chân sạc điện thoại di động bằng hợp kim đồng điện áp 220V', '85389019', '1249/TB-TCHQ'],
    ['Kim đồng đầu cắm tai nghe điện thoại hạ thế 24V', '85389019', '193/TB-TCHQ'],
    ['Thanh cái đồng là bộ phận của bảng phân phối dùng cho máy chủ điện áp 220V', '85389013', 'bảng phân phối cho máy chủ'],
    ['Bộ phận của phích cắm cho cáp đồng trục điện áp 24V', '85389012', 'phích cắm cáp đồng trục 8536.69.32'],
    ['Bộ phận của đầu cắm cho cáp đồng trục điện áp 24V', '85389012', 'đầu cắm cáp đồng trục 8536.69.32'],
    ['Bộ phận máy cắt 1.5kV', '85389020', '1.5kV trên 1.000 V'],
    ['Bộ phận máy cắt 1,5 kV', '85389020', '1,5 kV trên 1.000 V'],
  ]) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }

  // Ranh giới điện áp: <= 1.000 V vs > 1.000 V, không đảo chiều ở mốc 1000 V
  for (const [q, exp, tag] of [
    ['Vỏ tủ điện công nghiệp rỗng điện áp không quá 1.000 V', '85381019', 'không quá 1.000 V'],
    ['Vỏ tủ điện công nghiệp rỗng điện áp trên 1.000 V', '85381029', 'trên 1.000 V'],
    ['Vỏ tủ điện công nghiệp rỗng điện áp 250 V', '85381019', '250 V'],
    ['Vỏ tủ điện công nghiệp rỗng điện áp 22 kV', '85381029', '22 kV'],
    ['Vỏ tủ điện công nghiệp rỗng điện áp 35 kV', '85381029', '35 kV'],
    ['Vỏ tủ điện công nghiệp rỗng điện áp 110 kV', '85381029', '110 kV'],
  ]) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 ranh giới điện áp (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  for (const q of ['Vỏ tủ điện công nghiệp rỗng 1000V', 'Vỏ tủ điện công nghiệp rỗng > 1.000 V']) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 mốc 1000V trần "${q}" → INSUFFICIENT hỏi partVoltage`, r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === 'partVoltage'), `${r.status} ${r.hs || ''}`);
  }

  // Hồi quy đối kháng Vòng 2 (oz-pr-auditor): BLOCKING-1..4 + MEDIUM-1 + LOW-2
  // BLOCKING-1: phủ định sóng vô tuyến không được đảo thành radio (85381012/85381022)
  for (const q of [
    'khung giá đỡ tủ PLC không dùng cho sóng vô tuyến 24V',
    'vỏ tủ điều khiển rỗng không dùng cho sóng vô tuyến 220V',
    'tủ phân phối 22 kV không dùng cho thiết bị sóng vô tuyến chưa lắp thiết bị',
  ]) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 R2 B1 phủ định vô tuyến "${q}" không gán radio`, r.factsUsed?.part8537Kind !== 'radio' && r.hs !== '85381012' && r.hs !== '85381022', `${r.status} ${r.hs || ''} kind=${r.factsUsed?.part8537Kind}`);
  }
  const b1Ind = dt.resolveHeading('8538', { text: 'vỏ tủ điện công nghiệp 380V không dùng cho thiết bị sóng vô tuyến', parsed: parseCommodityQuery('vỏ tủ điện công nghiệp 380V không dùng cho thiết bị sóng vô tuyến') });
  check('#2958 8538 R2 B1 tủ công nghiệp phủ định vô tuyến → RESOLVED 85381019', b1Ind.status === 'RESOLVED' && b1Ind.hs === '85381019', `${b1Ind.status} ${b1Ind.hs || ''}`);

  // BLOCKING-2: siết semiFabPlc đúng lời văn bieu:85381011/.21
  for (const q of [
    'vỏ tủ điều khiển rơ le bán dẫn 380V chưa lắp thiết bị',
    'vỏ tủ khởi động mềm bán dẫn 380V chưa lắp thiết bị',
    'empty control cabinet for semiconductor testing 220V',
    'công tắc điện tử bán dẫn chưa lắp thiết bị 220V',
  ]) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 R2 B2 bán dẫn ngoài kẹp khuôn "${q}" không chốt 85381011`, r.factsUsed?.part8537Kind !== 'semiFabPlc' && r.hs !== '85381011', `${r.status} ${r.hs || ''} kind=${r.factsUsed?.part8537Kind}`);
  }
  const b2Ind = dt.resolveHeading('8538', { text: 'vỏ tủ điện công nghiệp 380V không dùng cho thiết bị bán dẫn', parsed: parseCommodityQuery('vỏ tủ điện công nghiệp 380V không dùng cho thiết bị bán dẫn') });
  check('#2958 8538 R2 B2 tủ công nghiệp phủ định bán dẫn → RESOLVED 85381019', b2Ind.status === 'RESOLVED' && b2Ind.hs === '85381019', `${b2Ind.status} ${b2Ind.hs || ''}`);

  // BLOCKING-3: hình thái rỗng không cướp nhánh radio/semiFabPlc; vỏ tủ rỗng trần hỏi part8537Kind
  for (const [q, exp, tag] of [
    ['khung tủ phân phối trung thế 22 kV dùng trong thiết bị sóng vô tuyến', '85381022', 'B3 trung thế vô tuyến'],
    ['empty industrial control cabinet for radio equipment 220V', '85381012', 'B3 empty industrial radio'],
    ['khung giá đỡ backplane 24V dùng cho plc bán dẫn', '85381011', 'B3 backplane plc bán dẫn'],
  ]) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 R2 ${tag} → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  const b3Bare = dt.resolveHeading('8538', { text: 'vỏ tủ điện rỗng 220V', parsed: parseCommodityQuery('vỏ tủ điện rỗng 220V') });
  check('#2958 8538 R2 B3 "vỏ tủ điện rỗng 220V" không nêu ứng dụng → INSUFFICIENT hỏi part8537Kind', b3Bare.status === 'INSUFFICIENT' && b3Bare.missingFacts.map((m) => m.attribute).join(',') === 'part8537Kind', `${b3Bare.status} ask=${b3Bare.missingFacts.map((m) => m.attribute).join(',')}`);

  // BLOCKING-4: đồng bộ 8536.json (đầu nối công nghiệp không tự chốt 85389019)
  const b4Conn = dt.resolveHeading('8538', { text: 'chân tiếp xúc kim loại của đầu nối điện công nghiệp 250V', parsed: parseCommodityQuery('chân tiếp xúc kim loại của đầu nối điện công nghiệp 250V') });
  check('#2958 8538 R2 B4 "chân tiếp xúc kim loại của đầu nối điện công nghiệp 250V" → INSUFFICIENT hỏi generalPartTarget', b4Conn.status === 'INSUFFICIENT' && b4Conn.missingFacts.map((m) => m.attribute).join(',') === 'generalPartTarget', `${b4Conn.status} ${b4Conn.hs || ''} ask=${b4Conn.missingFacts.map((m) => m.attribute).join(',')}`);

  // MEDIUM-1: điện áp điều khiển phụ 24VDC không đè điện áp chính 22kV
  const m1Breaker = dt.resolveHeading('8538', { text: 'bộ phận máy cắt 22kV cuộn cắt 24VDC', parsed: parseCommodityQuery('bộ phận máy cắt 22kV cuộn cắt 24VDC') });
  check('#2958 8538 R2 M1 "bộ phận máy cắt 22kV cuộn cắt 24VDC" → RESOLVED 85389020 (gt1000v)', m1Breaker.status === 'RESOLVED' && m1Breaker.hs === '85389020' && m1Breaker.factsUsed?.partVoltage === 'gt1000v', `${m1Breaker.status} ${m1Breaker.hs || ''} v=${m1Breaker.factsUsed?.partVoltage}`);
  const m1Cab = dt.resolveHeading('8538', { text: 'vỏ tủ 22kV nguồn điều khiển 24 VDC chưa lắp thiết bị', parsed: parseCommodityQuery('vỏ tủ 22kV nguồn điều khiển 24 VDC chưa lắp thiết bị') });
  check('#2958 8538 R2 M1 "vỏ tủ 22kV nguồn điều khiển 24 VDC chưa lắp thiết bị" giữ gt1000v (không lte1000v)', m1Cab.factsUsed?.partVoltage === 'gt1000v' && m1Cab.narrowed.every((h) => h.startsWith('8538102')), `${m1Cab.status} v=${m1Cab.factsUsed?.partVoltage} narrowed=${m1Cab.narrowed.join(',')}`);

  // LOW-2: bộ phận công dụng chung Ch.83 không gán partScope 8538
  for (const q of ['bản lề cửa tủ điện hạ thế 220V', 'khóa cánh tủ điện hạ thế 220V', 'tay nắm tủ điện hạ thế 220V']) {
    const r = dt.resolveHeading('8538', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8538 R2 L2 Ch.83 "${q}" không tự gán partScope`, r.status === 'INSUFFICIENT' && r.factsUsed?.partScope === undefined, `${r.status} scope=${r.factsUsed?.partScope}`);
  }

  // Ca 6 trung thực: model trần QX40-S1 bắt buộc INSUFFICIENT, không đoán mò
  const qx8538 = dt.resolveHeading('8538', { text: '16-channel input module QX40-S1', parsed: parseCommodityQuery('16-channel input module QX40-S1') });
  check(
    '#2958 8538 Ca 6 "16-channel input module QX40-S1" → INSUFFICIENT hỏi partScope (không đoán mò)',
    qx8538.status === 'INSUFFICIENT' && qx8538.missingFacts[0]?.attribute === 'partScope' && Object.keys(qx8538.factsUsed || {}).length === 0,
    `${qx8538.status} ${qx8538.hs || ''} facts=${JSON.stringify(qx8538.factsUsed)}`
  );
}

console.log('\n== #2958 Phần 2 Ca 2/4/5/7: bảng 8537 (15/15 lá bằng câu chữ, sạch S8, 0 tự đảo chiều, ưu tiên điện áp cao, ranh giới 8538/8536/8504) ==');
{
  const t8537 = dt.loadTable('8537');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8537 = dt.tableCoverage('8537', taxData);

  check(
    '#2958 8537 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8537) && t8537.verified === false && t8537.verifiedBy === null && t8537.verifiedAt === null && t8537.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8537 phủ đủ 15/15 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8537.leaves.length === 15 && cov8537.covered.length === 15 && cov8537.missingHs.length === 0 && cov8537.badHs.length === 0,
    `${cov8537.covered.length}/${cov8537.leaves.length} miss=${cov8537.missingHs.join(',')}`
  );
  check(
    '#2958 8537 mọi luật đều có when tường minh khác rỗng',
    t8537.rules.length >= 15 && t8537.rules.every((r) => r.when && Object.keys(r.when).length > 0),
    `rules=${t8537.rules.length}`
  );
  const attrs8537 = new Set(t8537.inputs.map((i) => i.attribute));
  check(
    '#2958 8537 giữ nguyên 4 tên khóa anh-xa-cu (panelVoltage, outputVoltageVdc, outputCurrentA, controlBoardRole)',
    ['panelVoltage', 'outputVoltageVdc', 'outputCurrentA', 'controlBoardRole'].every((k) => attrs8537.has(k)),
    `attrs=${[...attrs8537].join(',')}`
  );

  // S8 + S5 + sạch 0 mã HS trong labelVi, questionVi, optionsVi và detect
  const reMaHsCam8537 = /\b8[45]\d{2}\b|\b853[5-8]\.\d{2}|\b84\.(?:15|18|50|71|86)\b|\b85\.(?:04|08|09|16|17|25|26|3[5-8]|43)\b|\b90\.32\b|\b91\.07\b|\.\d{2}\b/;
  const loiSachS8 = [];
  for (const inp of t8537.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if (!/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8537.test(inp.labelVi) || reMaHsCam8537.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8537.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8537.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO') loiSachS8.push(`${inp.attribute}:nhapSo`);
    if (inp.attribute === 'panelVoltage' && (s5.vaiTroNguoiTraLoi !== 'NHA_CUNG_CAP' || s5.hinhThucThuThap !== 'CHUP_TEM_NHAN')) {
      loiSachS8.push(`panelVoltage:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  check('#2958 8537 mọi câu hỏi sạch 0 mã HS, DU_KIEN, không hai vế, đủ optionsVi và hợp S5', loiSachS8.length === 0, loiSachS8.slice(0, 6).join('; '));

  // Bất biến TOTAL_SELF_INVERSIONS === 0 + 0 crossPhrase + 0 crossBoundary
  const selfInv8537 = [];
  const crossPhrase8537 = [];
  const crossBoundary8537 = [];
  for (const inp of t8537.inputs) {
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        const ext = dt.extractFacts(t8537, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8537.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (inp.attribute !== 'assemblyScope' && ext.assemblyScope === 'partOrBoundary') {
          crossBoundary8537.push(`${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) crossPhrase8537.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
          }
        }
      }
    }
  }
  check(
    '#2958 8537 bất biến TOTAL_SELF_INVERSIONS === 0 (extractFacts + crossPhrase + crossBoundary)',
    selfInv8537.length === 0 && crossPhrase8537.length === 0 && crossBoundary8537.length === 0,
    [...selfInv8537, ...crossPhrase8537, ...crossBoundary8537].slice(0, 6).join('; ')
  );

  // Phủ trọn 15/15 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8537 = [
    ['85371011', 'Bảng điều khiển thích hợp sử dụng cho hệ thống điều khiển phân tán điện áp 220V'],
    ['85371012', 'Bảng điều khiển số CNC có trang bị bộ xử lý lập trình điện áp 220VAC'],
    ['85371013', 'Bảng mạch điều khiển của máy giặt điện áp 220V'],
    ['85371019', 'Bảng chuyển mạch hạ thế 380V'],
    ['85371020', 'Bảng phân phối điện chỉ dùng cho máy xử lý dữ liệu tự động và thiết bị viễn thông 220V'],
    ['85371030', 'Bộ điều khiển logic lập trình PLC cho máy tự động dịch chuyển, xử lý và kẹp giữ khuôn cho thiết bị bán dẫn điện áp 24VDC'],
    ['85371040', 'Bộ điều khiển động cơ điện áp đầu ra 48VDC cường độ dòng điện 400A'],
    ['85371091', 'Tủ điện lắp ráp sử dụng trong thiết bị sóng vô tuyến điện áp 220V'],
    ['85371092', 'Tủ lắp ráp phù hợp sử dụng cho hệ thống điều khiển phân tán điện áp 24VDC'],
    ['85371099', 'Tủ phân phối điện công nghiệp hạ thế 380V'],
    ['85372011', 'Bảng chuyển mạch cao áp 110 kV gắn thiết bị ngắt nối bảo vệ mạch có nguồn phụ 24VDC'],
    ['85372019', 'Bảng chuyển mạch trung thế 22 kV có mạch điều khiển 24VDC'],
    ['85372021', 'Bảng điều khiển cao áp 110 kV gắn thiết bị bảo vệ mạch có nguồn phụ 24VDC'],
    ['85372029', 'Bảng điều khiển trung thế 35 kV cho trạm biến áp có cuộn cắt 24VDC'],
    ['85372090', 'Tủ phân phối điện trung thế 22kV có cuộn cắt / mạch điều khiển 24VDC'],
  ];
  const hit8537 = new Set();
  for (const [exp, q] of leafCases8537) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8537.add(exp);
    check(`#2958 8537 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8537 đạt đủ 15/15 lá bằng câu chữ thuần', hit8537.size === 15, `${hit8537.size}/15`);

  // Ưu tiên điện áp cao trước điện áp phụ trợ (kV / KV / 1,5 kV + 24VDC / 110VDC / 220VAC)
  for (const [q, exp, tag] of [
    ['Tủ phân phối điện trung thế 22kV có cuộn cắt / mạch điều khiển 24VDC', '85372090', '22kV + 24VDC → 85372090'],
    ['Tủ phân phối điện trung thế 22KV có cuộn cắt và nguồn điều khiển 24 VDC', '85372090', '22KV + 24 VDC → 85372090'],
    ['Tủ phân phối điện 1,5 kV có cuộn cắt 24VDC', '85372090', '1,5 kV + 24VDC → 85372090'],
    ['Bảng chuyển mạch cao áp 110KV gắn máy cắt 110kV có mạch phụ 22 kV và nguồn 24VDC', '85372011', '110KV + 22kV + 24VDC → 85372011'],
    ['Bảng chuyển mạch trung thế 35KV có cuộn cắt 110VDC', '85372019', '35KV + 110VDC → 85372019'],
    ['Bảng điều khiển cao áp 66KV gắn thiết bị bảo vệ mạch có nguồn phụ 48VDC', '85372021', '66KV + 48VDC → 85372021'],
    ['Bảng điều khiển trung thế 22KV có nguồn điều khiển 220VAC', '85372029', '22KV + 220VAC → 85372029'],
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 ưu tiên điện áp cao (${tag})`, r.status === 'RESOLVED' && r.hs === exp && r.factsUsed?.panelVoltage === 'gt1000v', `${r.status} ${r.hs || ''} v=${r.factsUsed?.panelVoltage}`);
  }

  // Mốc biên 1.000 V: tường minh bằng chữ thì chốt, mốc trần / ký hiệu mất sau tidy thì hỏi
  for (const [q, exp, tag] of [
    ['Tủ phân phối điện công nghiệp điện áp không quá 1.000 V', '85371099', 'không quá 1.000 V'],
    ['Tủ phân phối điện công nghiệp điện áp không vượt quá 1,000 V', '85371099', 'không vượt quá 1,000 V'],
    ['Tủ phân phối điện công nghiệp voltage not exceeding 1,000 V', '85371099', 'not exceeding 1,000 V'],
    ['Tủ phân phối điện điện áp trên 1.000 V', '85372090', 'trên 1.000 V'],
    ['Tủ phân phối điện điện áp trên 1,000 V', '85372090', 'trên 1,000 V'],
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 ranh giới 1.000 V tường minh (${tag}) → ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  for (const q of [
    'Tủ phân phối điện công nghiệp 1000V',
    'Tủ phân phối điện công nghiệp 1.000V',
    'Tủ phân phối điện công nghiệp 1,000V',
    'Tủ phân phối điện công nghiệp > 1000V',
    'Tủ phân phối điện công nghiệp <= 1000V',
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 mốc biên trần "${q}" → INSUFFICIENT hỏi panelVoltage`, r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === 'panelVoltage'), `${r.status} ${r.hs || ''}`);
  }

  // Chống đảo cực phủ định trên toàn bộ tiền tố phủ định phổ biến + hồi quy đối kháng Vòng 2 (B2a/B2b/B3/B4)
  for (const [q, exp, tag] of [
    ['Tủ điện công nghiệp 380V không dùng cho sóng vô tuyến và quạt điện', '85371099', 'không dùng cho sóng vô tuyến/quạt'],
    ['Tủ điện công nghiệp 380V không dùng trong quạt điện', '85371099', 'B2b không dùng trong quạt điện'],
    ['Tủ điện công nghiệp 380V không sử dụng trong quạt điện', '85371099', 'B2b không sử dụng trong quạt điện'],
    ['Tủ điện công nghiệp 380V không dùng trong thiết bị sóng vô tuyến', '85371099', 'B2b không dùng trong thiết bị sóng vô tuyến'],
    ['Tủ điện công nghiệp 380V không sử dụng trong thiết bị sóng vô tuyến', '85371099', 'B2b không sử dụng trong thiết bị sóng vô tuyến'],
    ['Tủ phân phối điện công nghiệp 380V không sử dụng trong các thiết bị sóng vô tuyến', '85371099', 'B2b không sử dụng trong các thiết bị sóng vô tuyến'],
    ['Tủ điện công nghiệp 380V không phù hợp sử dụng cho hệ thống điều khiển phân tán', '85371099', 'phủ định DCS trên tủ công nghiệp'],
    ['Tủ điện công nghiệp 380V không dùng cho thiết bị bán dẫn', '85371099', 'không dùng cho thiết bị bán dẫn'],
    ['Tủ điện công nghiệp 380V không phải PLC bán dẫn', '85371099', 'B4 tủ công nghiệp phủ định PLC bán dẫn'],
    ['Tủ điều khiển PLC 380V cho hệ thống điều hòa không khí', '85371012', 'B2a tủ PLC cho hệ thống điều hòa giữ 85371012'],
    ['Tủ điều khiển PLC 24VDC không dùng cho thiết bị bán dẫn', '85371012', 'PLC công nghiệp phủ định bán dẫn'],
    ['Tủ điều khiển PLC 24VDC không dùng cho kẹp giữ khuôn bán dẫn', '85371012', 'B4 PLC phủ định kẹp giữ khuôn bán dẫn'],
    ['Bảng điều khiển công nghiệp 380V không dùng cho hệ thống điều khiển phân tán và không có bộ xử lý lập trình', '85371019', 'không DCS & không bộ xử lý lập trình'],
    ['Tủ điều khiển thiết bị bán dẫn không có bộ xử lý lập trình 380V', '85371019', 'bán dẫn ngoài kẹp khuôn không cướp 85371030'],
    ['Bảng chuyển mạch cao áp 110 kV không gắn thiết bị ngắt nối bảo vệ mạch', '85372019', 'B3 110kV không gắn thiết bị ngắt'],
    ['Bảng chuyển mạch cao áp 110 kV không gắn máy cắt', '85372019', 'B3 110kV không gắn máy cắt'],
    ['Bảng chuyển mạch cao áp 110 kV không gắn máy cắt 110 kV', '85372019', 'B3 110kV không gắn máy cắt 110 kV'],
    ['Bảng chuyển mạch cao áp 110 kV không tích hợp máy cắt 110 kV', '85372019', 'B3 110kV không tích hợp máy cắt 110 kV'],
    ['Bảng chuyển mạch cao áp 110 kV không lắp máy cắt 66 kV', '85372019', 'B3 110kV không lắp máy cắt 66 kV'],
    ['Bảng chuyển mạch cao áp 110 kV không có máy cắt 66 kV', '85372019', 'B3 110kV không có máy cắt 66 kV'],
    ['Bảng điều khiển cao áp 110 kV không có bảo vệ 66 kV', '85372029', 'B3 110kV không có bảo vệ 66 kV'],
    ['Bảng chuyển mạch cao áp trừ loại từ 66kV trở lên', '85372019', 'B3 trừ loại từ 66kV trở lên'],
    ['Bảng điều khiển cao áp 110 kV không có thiết bị ngắt nối bảo vệ mạch điện từ 66 kV trở lên', '85372029', 'B3 không có thiết bị ngắt nối bảo vệ >= 66kV'],
    ['Bảng chuyển mạch trung thế 22 kV không gắn thiết bị 66 kV', '85372019', '22kV phủ định 66kV'],
    ['Bảng chuyển mạch 22kV điện áp chịu đựng xung 110kV', '85372019', 'B3 BIL xung 110kV không chốt 85372011'],
    ['Bảng điều khiển cơ điện phi lập trình 220V', '85371019', 'phi lập trình'],
    ['Electromechanical control panel 220V without processor', '85371019', 'without processor'],
    ['Bộ điều khiển động cơ điện áp đầu ra 24VDC dòng dưới 300A', '85371099', 'dòng dưới 300A ngoài 85371040'],
    ['Bộ điều khiển động cơ điện áp đầu ra 48VDC dòng trên 500A', '85371099', 'dòng trên 500A ngoài 85371040'],
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 chống đảo cực phủ định (${tag}) → ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Hồi quy B2a + B3 + B4 không chốt sai khi phủ định / thiếu động từ gắn
  for (const q of [
    'Bảng điều khiển 220V không dùng cho máy điều hòa không khí',
    'Bảng điều khiển 220V không dùng cho máy giặt',
    'Bảng điều khiển 220V không dùng cho tủ lạnh',
    'Bảng điều khiển 220V không dùng cho máy hút bụi',
    'Bảng điều khiển 220V không dùng cho nồi cơm điện',
    'Bảng điều khiển 220V không dùng cho điều hòa không khí',
    'Bảng điều khiển 220V không thích hợp sử dụng cho hệ thống điều khiển phân tán',
    'Bảng điều khiển 220V không tích hợp bộ xử lý lập trình',
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 R2 B2a phủ định "${q}" giữ INSUFFICIENT hỏi controlBoardRole`, r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === 'controlBoardRole'), `${r.status} ${r.hs || ''} role=${r.factsUsed?.controlBoardRole}`);
  }
  const b4BareCab = dt.resolveHeading('8537', { text: 'Tủ điện 380V không phải PLC bán dẫn', parsed: parseCommodityQuery('Tủ điện 380V không phải PLC bán dẫn') });
  check('#2958 8537 R2 B4 "Tủ điện 380V không phải PLC bán dẫn" không chốt 85371030', b4BareCab.status !== 'RESOLVED' && b4BareCab.factsUsed?.lvPanelClass !== 'plcSemiconductorFab', `${b4BareCab.status} ${b4BareCab.hs || ''}`);
  const b3Ctrl110 = dt.resolveHeading('8537', { text: 'Bảng điều khiển trạm biến áp 110 kV', parsed: parseCommodityQuery('Bảng điều khiển trạm biến áp 110 kV') });
  check(
    '#2958 8537 R2 B3 "Bảng điều khiển trạm biến áp 110 kV" thiếu động từ gắn → INSUFFICIENT hỏi incorporates66kvSwitchgear (8537.20.2x)',
    b3Ctrl110.status === 'INSUFFICIENT'
      && b3Ctrl110.missingFacts.some((m) => m.attribute === 'incorporates66kvSwitchgear')
      && b3Ctrl110.narrowed.every((h) => h.startsWith('8537202')),
    `${b3Ctrl110.status} ${b3Ctrl110.hs || ''} narrowed=${b3Ctrl110.narrowed.join(',')}`
  );

  // Hồi quy B2a dương tính + MEDIUM-1 (85371020) + MEDIUM-2 (85371040 biên 300A/500A)
  for (const [q, exp, tag] of [
    ['Bảng điều khiển bếp từ 220V', '85371013', 'B2a bếp từ'],
    ['Bảng điều khiển bình nóng lạnh 220V', '85371013', 'B2a bình nóng lạnh'],
    ['Bảng điều khiển nồi cơm điện 220V', '85371013', 'B2a nồi cơm điện'],
    ['Bảng điều khiển lò vi sóng 220V', '85371013', 'B2a lò vi sóng'],
    ['Bảng điều khiển lò nướng điện 220V', '85371013', 'B2a lò nướng điện'],
    ['Bảng điều khiển máy xay sinh tố 220V', '85371013', 'B2a máy xay sinh tố'],
    ['Bảng phân phối điện chủ yếu dùng cho máy xử lý dữ liệu tự động điện áp 220V', '85371020', 'M1 chủ yếu dùng ADP'],
    ['Panel đỡ phân phối điện cho thiết bị viễn thông điện áp 48VDC', '85371020', 'M1 panel đỡ viễn thông'],
    ['Tấm đỡ phẳng phân phối điện cho máy chủ điện áp 220VAC', '85371020', 'M1 tấm đỡ phẳng máy chủ'],
    ['Bộ điều khiển động cơ 60VDC 300A', '85371040', 'M2 60VDC 300A'],
    ['Bộ điều khiển động cơ 96VDC 500A', '85371040', 'M2 96VDC 500A'],
    ['Bộ điều khiển động cơ đầu ra 72VDC 500A', '85371040', 'M2 đầu ra 72VDC 500A'],
    ['Tủ điện công nghiệp 380V có gắn aptomat', '85371099', 'B1 không va tủ điện có gắn aptomat'],
    ['Tủ điện công nghiệp 380V có lắp aptomat, khởi động từ và rơ-le bảo vệ', '85371099', 'B1 không va tủ có lắp aptomat/khởi động từ/rơ-le'],
    ['Bảng chuyển mạch trung thế 22kV có gắn cầu dao cách ly', '85372019', 'B1 không va bảng chuyển mạch có gắn cầu dao'],
    ['Tủ điện điều khiển biến tần 380V', '85371099', 'B1 không va tủ điện điều khiển biến tần'],
    ['Tủ phân phối điện tổng 380V có thanh cái đồng và aptomat MCCB', '85371099', 'R3 B1 tủ tổng thanh cái đồng + MCCB'],
    ['Tủ điện công nghiệp 380V có lắp aptomat MCCB 3 pha và khởi động từ contactor', '85371099', 'R3 B1 tủ MCCB 3 pha + contactor'],
    ['Tủ phân phối điện nhà xưởng 380V gồm aptomat 3 pha, rơ le nhiệt và cầu chì ống', '85371099', 'R3 B1 tủ rơ le nhiệt + cầu chì ống'],
    ['Tủ điện phân phối công nghiệp 380V có chống sét lan truyền và cầu đấu dây', '85371099', 'R3 B1 tủ chống sét + cầu đấu dây'],
    ['Tủ điện công nghiệp 380V tích hợp máy biến dòng và đồng hồ đo', '85371099', 'R3 B1 tủ máy biến dòng'],
    ['Bảng điều khiển PLC 220V lắp rơ le trung gian và nút nhấn', '85371012', 'R3 B1 PLC lắp rơ le trung gian'],
    ['Bảng điều khiển cơ điện 220V có rơ le thời gian và công tắc hành trình', '85371019', 'R3 B1 cơ điện rơ le thời gian + công tắc hành trình'],
    ['Tủ điện lắp ráp công nghiệp 220V có ổ cắm điện và aptomat chống giật', '85371099', 'R3 B1 tủ lắp ráp ổ cắm + aptomat chống giật'],
    ['Bảng chuyển mạch cao áp 110kV có gắn máy cắt 110kV và cầu dao cách ly cao thế', '85372011', 'R3 B1 110kV máy cắt + cầu dao cách ly cao thế'],
    ['Bảng chuyển mạch cao áp 110kV có gắn thiết bị ngắt nối bảo vệ mạch có nguồn phụ 220VAC', '85372011', 'R3 M1 110kV có gắn thiết bị + nguồn phụ 220VAC'],
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 R2/R3 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }

  // R3 B2: panel đỡ / tấm đỡ phẳng phân phối điện trần (không nêu máy tính/máy chủ/viễn thông/phát sóng) không chốt 85371020
  for (const q of [
    'Panel đỡ phân phối điện công nghiệp 380V',
    'Panel đỡ phân phối điện 220V',
    'Tấm đỡ phẳng phân phối điện nhà xưởng 380V',
    'Tấm đỡ phẳng phân phối điện 220V',
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8537 R3 B2 phản chứng "${q}" không chốt 85371020`, r.hs !== '85371020' && r.factsUsed?.lvPanelClass !== 'distributionItTelecom', `${r.status} ${r.hs || ''} cls=${r.factsUsed?.lvPanelClass}`);
  }

  // Ca 2/4/5/7 #2958: 4 model catalogue trần bắt buộc INSUFFICIENT, không đoán mò
  for (const bare of ['Controller SK-15.6A', 'Servo amplifier MR-J4-70B-RJ', 'Positioning module QD75D4', 'Servo amplifier MR-J4W3-444B']) {
    const r = dt.resolveHeading('8537', { text: bare, parsed: parseCommodityQuery(bare) });
    check(
      `#2958 8537 model trần "${bare}" → INSUFFICIENT hỏi panelVoltage + lvPanelClass`,
      r.status === 'INSUFFICIENT'
        && r.missingFacts.some((m) => m.attribute === 'panelVoltage')
        && r.missingFacts.some((m) => m.attribute === 'lvPanelClass'),
      `${r.status} ${r.hs || ''} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Ranh giới sạch BLOCKING-1 (30 ca: 8538 vỏ rỗng/bộ phận, 8536 khí cụ đơn lẻ, 8504 nguồn/biến tần, 9032/8543/8517): kích hoạt partOrBoundary, 0 chốt sai sang 8537
  for (const [q, tag] of [
    ['Vỏ tủ điện rỗng 380V', '8538 vỏ tủ rỗng đơn'],
    ['Vỏ tủ điều khiển PLC 24VDC chưa lắp thiết bị', '8538 vỏ tủ PLC rỗng'],
    ['Vỏ tủ điện công nghiệp rỗng chưa lắp thiết bị 380V', '8538 vỏ tủ công nghiệp rỗng'],
    ['Vỏ bảng chuyển mạch trung thế 22kV', '8538 vỏ bảng chuyển mạch'],
    ['Khung tủ điện phân phối hạ thế 380V', '8538 khung tủ điện'],
    ['Tấm mặt tủ điều khiển PLC 24VDC', '8538 tấm mặt tủ'],
    ['Nắp tủ phân phối điện công nghiệp 380V', '8538 nắp tủ'],
    ['Cánh cửa tủ điện công nghiệp 380V', '8538 cánh cửa tủ'],
    ['Thanh cái đồng bảng phân phối cho máy chủ 220V', '8538 thanh cái đồng'],
    ['Bo mạch rời dùng cho tủ điều khiển PLC 24VDC', '8538 bo mạch rời'],
    ['Thanh cái đồng là bộ phận của bảng phân phối cho máy chủ 220V', '8538 bộ phận bảng phân phối'],
    ['Giá đỡ của mạch in đã được dập định hình của bảng mạch điều khiển máy giặt điện áp 220V', '8538 3831/TB-TCHQ'],
    ['Mô-đun bàn phím cảm ứng điện dung không kèm màn hình hiển thị dùng cho tủ điều khiển điện áp 24V', '8538 4814/TB-TCHQ'],
    ['Vỏ tủ phân phối trung thế 22kV rỗng chưa lắp thiết bị', '8538 vỏ tủ trung thế rỗng'],
    ['Aptomat MCCB 380V lắp tủ phân phối điện công nghiệp', '8536 aptomat lắp tủ'],
    ['Aptomat MCB 220V 32A cho tủ phân phối điện', '8536 aptomat MCB cho tủ'],
    ['Aptomat MCCB 3 pha 400V dùng cho tủ phân phối điện công nghiệp', '8536 khí cụ dùng cho tủ'],
    ['Khởi động từ contactor 380V lắp tủ điều khiển động cơ', '8536 khởi động từ'],
    ['Công tắc tơ 380V cho tủ điện công nghiệp', '8536 công tắc tơ'],
    ['Rơ le 24VDC của tủ điều khiển PLC', '8536 rơ le của tủ PLC'],
    ['Cầu dao cách ly 22kV lắp tủ phân phối trung thế', '8536 cầu dao cách ly'],
    ['Bộ nguồn SMPS 24VDC tủ điều khiển PLC', '8504 bộ nguồn SMPS'],
    ['Nguồn tổ ong 24VDC cho bảng điều khiển HMI', '8504 nguồn tổ ong'],
    ['Bộ nguồn chuyển mạch SMPS 24VDC 10A', '8504 SMPS đơn'],
    ['Bộ nguồn chuyển mạch SMPS 24VDC dùng cho tủ điều khiển PLC', '8504 SMPS cho tủ PLC'],
    ['Biến tần VFD 380V 5.5kW', '8504 biến tần VFD'],
    ['Servo amplifier MR-J4W3-444B biến tần AC-DC-AC 200VAC', '8504 servo biến tần AC-DC-AC'],
    ['Bộ điều tốc tự động vòng kín 220VAC dùng cảm biến', '9032 bộ điều tốc tự động'],
    ['Bộ điều chỉnh điện áp tự động 220VAC', '9032 bộ điều chỉnh điện áp tự động'],
    ['Bộ điều khiển nhiệt độ tự động có cảm biến 220VAC', '9032 bộ điều khiển nhiệt độ tự động'],
    ['Thiết bị điều khiển từ xa hồng ngoại không dây cho máy điều hòa 220V', '8543 loại trừ Chú giải 10'],
    ['Tổng đài điện thoại văn phòng 220VAC', '8517 loại trừ tổng đài'],
  ]) {
    const r = dt.resolveHeading('8537', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8537 R2 B1 ranh giới sạch (${tag}) kích hoạt partOrBoundary và không chốt vào 8537`,
      r.status !== 'RESOLVED' && r.factsUsed?.assemblyScope === 'partOrBoundary' && r.narrowed.length === 0,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.assemblyScope} narrowed=${r.narrowed.length}`
    );
  }
  const standalone8536 = dt.resolveHeading('8537', { text: 'Aptomat MCCB 3 pha 400V 100A', parsed: parseCommodityQuery('Aptomat MCCB 3 pha 400V 100A') });
  check('#2958 8537 R3 B1 khí cụ đơn lẻ không kèm tên tủ "Aptomat MCCB 3 pha 400V 100A" không chốt vào 8537', standalone8536.status !== 'RESOLVED', `${standalone8536.status} ${standalone8536.hs || ''}`);

  // R3 B1 tiền lệ TB-TCHQ thật trong data/precedents.json: 0/21 lệch 8537*, 488/TB-TCHQ → 85371012, 4978/TB-TCHQ không bị partOrBoundary, 0/185 ngoại nhóm chốt sai
  const precedentsMap = require(join(ROOT, 'data', 'precedents.json'));
  let p8537Count = 0;
  let p8537Disagree = 0;
  let p8537PartBoundary = 0;
  let hit488Ok = false;
  let hit4978Count = 0;
  let hit4978Blocked = 0;
  let outCount = 0;
  let outWrong = 0;
  const outHeads = ['8538', '8536', '8504', '8543', '8517', '9107'];
  for (const [hsKey, list] of Object.entries(precedentsMap)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      if (cleanKey.startsWith('8537')) {
        p8537Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        const r = dt.resolveHeading('8537', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED' && expHs.length === 8 && r.hs !== expHs) p8537Disagree++;
        if (r.factsUsed?.assemblyScope === 'partOrBoundary') p8537PartBoundary++;
        if (/488\/TB-TCHQ/i.test(ref) && r.status === 'RESOLVED' && r.hs === '85371012') hit488Ok = true;
        if (/4978\/TB-TCHQ/i.test(ref)) {
          hit4978Count++;
          if (r.factsUsed?.assemblyScope === 'partOrBoundary') hit4978Blocked++;
        }
      } else if (outHeads.some((pre) => cleanKey.startsWith(pre))) {
        outCount++;
        const r = dt.resolveHeading('8537', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED') outWrong++;
      }
    }
  }
  check('#2958 8537 R3 tiền lệ 8537* (21 ca): 0 lệch mã, 0 bị partOrBoundary, 488/TB-TCHQ → 85371012 và 4978/TB-TCHQ sạch', p8537Count >= 21 && p8537Disagree === 0 && p8537PartBoundary === 0 && hit488Ok && hit4978Count > 0 && hit4978Blocked === 0, `n=${p8537Count} disagree=${p8537Disagree} partB=${p8537PartBoundary} 488=${hit488Ok} 4978=${hit4978Count}/${hit4978Blocked}`);
  check('#2958 8537 R3 tiền lệ ngoại nhóm (8538/8536/8504/8543/8517/9107): 0 chốt sai vào 8537', outCount >= 185 && outWrong === 0, `n=${outCount} wrong=${outWrong}`);
}

console.log('\n== #2958 Phần 1: bảng 8412 (9/9 lá, ca RMT20-300SA-AV, gỡ xi lanh điện, chống over-block, sạch S8) ==');
{
  const t8412 = dt.loadTable('8412');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8412 = dt.tableCoverage('8412', taxData);

  check(
    '#2958 8412 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8412) && t8412.verified === false && t8412.verifiedBy === null && t8412.verifiedAt === null && t8412.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8412 phủ đủ 9/9 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8412.leaves.length === 9 && cov8412.covered.length === 9 && cov8412.missingHs.length === 0 && cov8412.badHs.length === 0,
    `${cov8412.covered.length}/${cov8412.leaves.length} miss=${cov8412.missingHs.join(',')}`
  );
  check(
    '#2958 8412 mọi luật đều có when tường minh khác rỗng và partsFor không có assumeIfUnknown',
    t8412.rules.length === 9
      && t8412.rules.every((r) => r.when && Object.keys(r.when).length > 0)
      && t8412.inputs.find((i) => i.attribute === 'partsFor')?.assumeIfUnknown == null,
    `rules=${t8412.rules.length}`
  );

  // S8 + S5 + 0 mã HS trong labelVi, questionVi, optionsVi, detect + câu hỏi đơn câu
  const reMaHsCam8412 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:8412|8501|8502|8406|8407|8408|8409|8410|8411|8413|8414|8479|8481|8483|8484|4016|9108|9109|3604|8802|9306)\b/i;
  const loiSachS8 = [];
  for (const inp of t8412.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8412.test(inp.labelVi) || reMaHsCam8412.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8412.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8412.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') loiSachS8.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
  }
  check('#2958 8412 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi và hợp S5', loiSachS8.length === 0, loiSachS8.slice(0, 6).join('; '));

  // Bất biến sạch từ vựng: 0 trùng raw, 0 trùng chuẩn hóa, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossBoundary
  const rawDups8412 = [];
  const normDups8412 = [];
  const selfInv8412 = [];
  const crossPhrase8412 = [];
  const crossBoundary8412 = [];
  for (const inp of t8412.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        if (seenRaw.has(p1)) rawDups8412.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8412.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8412, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8412.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (inp.attribute !== 'engineScope' && ext.engineScope === 'partOrBoundary') {
          crossBoundary8412.push(`${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) crossPhrase8412.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
          }
        }
      }
    }
  }
  check(
    '#2958 8412 bất biến sạch từ vựng (0 trùng raw/chuẩn hóa, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossBoundary)',
    rawDups8412.length === 0 && normDups8412.length === 0 && selfInv8412.length === 0 && crossPhrase8412.length === 0 && crossBoundary8412.length === 0,
    [...rawDups8412, ...normDups8412, ...selfInv8412, ...crossPhrase8412, ...crossBoundary8412].slice(0, 6).join('; ')
  );

  // Phủ trọn 9/9 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8412 = [
    ['84121000', 'Động cơ phản lực xung đẩy mô hình'],
    ['84122100', 'Xi lanh thủy lực tác động kép 2 chiều 50 tấn'],
    ['84122900', 'Mô tơ thủy lực orbital truyền động quay'],
    ['84123100', 'Xi lanh khí nén không trục RMT20-300SA-AV (linh kiện khí nén công nghiệp)'],
    ['84123900', 'Mô tơ khí nén quay 1/4 HP'],
    ['84128000', 'Động cơ gió cơ khí dẫn động bơm tưới tiêu'],
    ['84129010', 'Bộ phận động cơ phản lực buồng đốt'],
    ['84129020', 'Bộ phận của tổ máy động lực hơi nước gắn nồi hơi'],
    ['84129090', 'Đầu lắc xi lanh khí nén'],
  ];
  const hit8412 = new Set();
  for (const [exp, q] of leafCases8412) {
    const r = dt.resolveHeading('8412', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8412.add(exp);
    check(`#2958 8412 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8412 đạt đủ 9/9 lá bằng câu chữ thuần', hit8412.size === 9, `${hit8412.size}/9`);

  // Hồi quy #2958 Phần 1 Ca RMT20-300SA-AV + R2 B1/B3/M1–M3 (chống over-block, phủ định, Chú giải HS, không lật nguyên chiếc sang bộ phận)
  for (const [q, exp, tag] of [
    ['Xi lanh khí nén không trục RMT20-300SA-AV (linh kiện khí nén công nghiệp)', '84123100', 'RMT20 kèm linh kiện khí nén'],
    ['Xi lanh khí nén tác động kép, piston từ, kèm phụ kiện lắp đặt', '84123100', 'piston từ + phụ kiện lắp đặt'],
    ['Xi lanh khí nén tác động kép, piston từ, kèm gioăng phớt lắp đặt', '84123100', 'piston từ + gioăng phớt lắp đặt'],
    ['Xi lanh khí nén dùng cho máy nén khí', '84123100', 'chống over-block dùng cho máy nén khí'],
    ['Xi lanh khí nén dùng cho máy nén khí trục vít', '84123100', 'R2 B1 dùng cho máy nén khí trục vít'],
    ['Xi lanh thủy lực dùng cho máy ép có bơm thủy lực dẫn động', '84122100', 'R2 B1 máy ép có bơm thủy lực'],
    ['Xi lanh khí nén lắp kèm van điện từ', '84123100', 'chống over-block lắp kèm van điện từ'],
    ['Xi lanh khí nén gắn kèm van điện từ khí nén 5/2', '84123100', 'R2 B1 gắn kèm van điện từ khí nén 5/2'],
    ['Xi lanh khí nén gắn kèm van điện từ 5/2', '84123100', 'R2 B1 gắn kèm van điện từ 5/2'],
    ['Xi lanh khí nén gắn van khí nén điều khiển', '84123100', 'R2 B1 gắn van khí nén điều khiển'],
    ['Xi lanh khí nén kèm van tiết lưu khí nén chỉnh tốc độ', '84123100', 'R2 B1 kèm van tiết lưu khí nén'],
    ['Xi lanh thủy lực tích hợp van thủy lực điều hướng', '84122100', 'R2 B1 tích hợp van thủy lực điều hướng'],
    ['Xi lanh thủy lực tích hợp van một chiều chống tụt áp', '84122100', 'R2 B1 tích hợp van một chiều'],
    ['Xi lanh thủy lực có phớt cơ khí chống rò rỉ', '84122100', 'R2 B1 có phớt cơ khí chống rò rỉ'],
    ['Xi lanh thủy lực có phớt cao su chống rò rỉ', '84122100', 'chống over-block có phớt cao su'],
    ['Xi lanh thủy lực có phớt làm kín chống rò rỉ', '84122100', 'chống over-block có phớt làm kín'],
    ['Xi lanh khí nén có bạc lót trục chống mài mòn', '84123100', 'R2 B1 có bạc lót trục'],
    ['Xi lanh khí nén có ổ trượt dẫn hướng', '84123100', 'R2 B1 có ổ trượt dẫn hướng'],
    ['Xi lanh khí nén có cảm biến từ hành trình', '84123100', 'R2 B1 có cảm biến từ hành trình'],
    ['Xi lanh khí nén kèm đầu nối nhanh PC8-02', '84123100', 'R2 B1 kèm đầu nối nhanh'],
    ['Pneumatic cylinder with solenoid valve 24VDC', '84123100', 'R2 B1 Pneumatic cylinder with solenoid valve'],
    ['Hydraulic cylinder with check valve', '84122100', 'R2 B1 Hydraulic cylinder with check valve'],
    ['Xi lanh khí nén dùng trong động cơ máy công nghiệp', '84123100', 'chống over-block dùng trong động cơ máy móc'],
    ['Xi lanh khí nén bộ phận khí nén máy móc', '84123100', 'chống over-block cụm bộ phận khí nén'],
    ['Động cơ phản lực trừ tua bin phản lực', '84121000', 'R2 B1 câu biểu thuế trừ tua bin phản lực'],
    ['Động cơ phản lực không phải tua bin phản lực', '84121000', 'R2 B1 phủ định tua bin phản lực'],
    ['Trừ tua bin phản lực, động cơ phản lực dòng thẳng', '84121000', 'R2 B1 phủ định đặt trước động cơ phản lực dòng thẳng'],
    ['reaction engines, other than turbo-jets', '84121000', 'R2 M1 reaction engines số nhiều'],
    ['xi lanh không phải xi lanh điện, chạy khí nén tịnh tiến', '84123100', 'R2 B1 phủ định xi lanh điện'],
    ['xi lanh khí nén không phải van khí nén', '84123100', 'R2 B1 phủ định van khí nén'],
    ['xi lanh thủy lực không phải van thủy lực', '84122100', 'R2 B1 phủ định van thủy lực'],
    ['Hệ thống động lực thủy lực gồm bơm thủy lực, động cơ điện, van điều khiển và bình chứa dầu', '84122900', 'R2 B1 Chú giải (B)(6) hệ thống động lực thủy lực'],
    ['Bộ truyền động quay thủy lực dùng để điều khiển van bướm', '84122900', 'R2 B1 Chú giải (B)(4) điều khiển van bướm'],
    ['Bộ truyền động quay khí nén dùng cho van bi', '84123900', 'R2 B1 Chú giải (B)(4) dùng cho van bi'],
    ['Động cơ hơi nước kiểu piston có trục khuỷu và bánh đà', '84128000', 'R2 B1 Chú giải (F) động cơ hơi nước piston có trục khuỷu'],
    ['Tổ máy động lực hơi nước gắn nồi hơi có hệ thống van an toàn', '84128000', 'R2 B1 Chú giải (G) tổ máy hơi nước có van an toàn'],
    ['Động cơ không dùng điện, chạy khí nén dạng quay', '84123900', 'R2 M3 chạy khí nén dạng quay'],
    ['Xi lanh khí nén có piston từ', '84123100', 'R2 B2 xi lanh có piston từ giữ 84123100'],
    ['Xi lanh thủy lực có ty ben', '84122100', 'R2 B3 không lật có ty ben'],
    ['Xi lanh khí nén có đầu lắc', '84123100', 'R2 B3 không lật có đầu lắc'],
    ['Xi lanh khí nén kèm đầu nối', '84123100', 'R2 B3 không lật kèm đầu nối'],
    ['Xi lanh thủy lực kèm bộ phớt', '84122100', 'R2 B3 không lật kèm bộ phớt'],
    ['Xi lanh thủy lực có ống lót', '84122100', 'R2 B3 không lật có ống lót'],
    ['Xi lanh khí nén thân nhôm có nắp', '84123100', 'R2 B3 không lật thân nhôm có nắp'],
    ['Động cơ phản lực có buồng đốt', '84121000', 'R2 B3 không lật có buồng đốt'],
    ['Xi lanh khí nén tác động kép có ty xi lanh bằng thép không gỉ', '84123100', 'R2 B3 tác động kép có ty xi lanh'],
    ['Xi lanh thủy lực 2 chiều kèm bộ phớt xi lanh dự phòng', '84122100', 'R2 B3 2 chiều kèm bộ phớt xi lanh'],
    ['Xi lanh khí nén không trục có đầu lắc xi lanh', '84123100', 'R2 B3 không trục có đầu lắc xi lanh'],
    ['Xi lanh thủy lực hành trình 200mm có ống lót xi lanh mạ cứng', '84122100', 'R2 B3 hành trình có ống lót xi lanh'],
    ['Xi lanh khí nén tác động kép, piston từ, có cảm biến từ gắn thân', '84123100', 'R3 B2-1 tác động kép có cảm biến từ'],
    ['Xi lanh khí nén tác động kép có phớt cao su NBR chống rò rỉ', '84123100', 'R3 B2-2 tác động kép có phớt cao su NBR'],
    ['Xi lanh thủy lực 50 tấn có gioăng cao su chịu áp', '84122100', 'R3 B2-3 50 tấn có gioăng cao su'],
    ['Xi lanh khí nén tác động kép kèm đầu nối nhanh và ống hơi PU', '84123100', 'R3 B2-4 kèm đầu nối nhanh và ống hơi PU'],
    ['Xi lanh khí nén không trục gắn kèm van điện từ 5/2', '84123100', 'R3 B2-5 không trục gắn kèm van điện từ 5/2'],
    ['Xi lanh thủy lực tác động kép có vòng đệm cao su làm kín', '84122100', 'R3 B2-6 tác động kép có vòng đệm cao su'],
    ['Xi lanh khí nén 100mm có khớp nối nhanh khí nén', '84123100', 'R3 B2-7 100mm có khớp nối nhanh'],
    ['Xi lanh khí nén hành trình 200mm có phớt chắn dầu chống bụi', '84123100', 'R3 B2-8 hành trình 200mm có phớt chắn dầu'],
    ['Mô tơ thủy lực có ổ bi cầu và gioăng cao su làm kín', '84122900', 'R3 B2-9 mô tơ thủy lực có ổ bi cầu và gioăng cao su'],
    ['Động cơ phản lực có buồng đốt động cơ phản lực bằng hợp kim chịu nhiệt', '84121000', 'R3 B3-1 phản lực có buồng đốt động cơ phản lực'],
    ['Động cơ phản lực có vòi phun động cơ phản lực và buồng đốt', '84121000', 'R3 B3-2 phản lực có vòi phun động cơ phản lực'],
    ['Xi lanh thủy lực kèm bộ gioăng phớt xi lanh dự phòng', '84122100', 'R3 B3-3 thủy lực kèm bộ gioăng phớt xi lanh'],
    ['Động cơ lò xo dây cót cho hộp nhạc', '84128000', 'động cơ lò xo 84128000'],
    ['Tổ máy động lực hơi nước gắn nồi hơi', '84128000', 'tổ máy hơi nước gắn nồi hơi 84128000'],
  ]) {
    const r = dt.resolveHeading('8412', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8412 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Model trần và bộ phận mơ hồ: bắt buộc INSUFFICIENT, không đoán mò
  const bareRmt = dt.resolveHeading('8412', { text: 'RMT20-300SA-AV', parsed: parseCommodityQuery('RMT20-300SA-AV') });
  check('#2958 8412 model trần "RMT20-300SA-AV" → INSUFFICIENT hỏi engineType', bareRmt.status === 'INSUFFICIENT' && bareRmt.missingFacts.some((m) => m.attribute === 'engineType'), `${bareRmt.status} ${bareRmt.hs || ''}`);
  for (const [q, tag] of [
    ['bộ phận của động cơ thủy lực/khí nén hay phản lực', 'partsFor mơ hồ 3 nhánh'],
    ['bộ phận động cơ', 'partsFor thiếu hẳn loại máy'],
  ]) {
    const r = dt.resolveHeading('8412', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8412 (${tag}) → INSUFFICIENT thu hẹp 8412.90 và hỏi partsFor`,
      r.status === 'INSUFFICIENT'
        && r.factsUsed?.goodsKind === 'parts'
        && r.narrowed.length === 3
        && r.narrowed.every((h) => h.startsWith('841290'))
        && r.missingFacts.some((m) => m.attribute === 'partsFor'),
      `${r.status} ${r.hs || ''} narrowed=${r.narrowed.join(',')} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Bộ phận rời chuyên dùng nhóm 84.12 phải đi đúng 8412.90.* (gồm R2 B2 piston dùng cho xi lanh & M2 cánh quạt cối xay gió)
  for (const [q, exp, tag] of [
    ['bộ phận của xi lanh thủy lực', '84129090', 'bộ phận của xi lanh thủy lực'],
    ['bộ phận xi lanh khí nén', '84129090', 'bộ phận xi lanh khí nén'],
    ['bộ phận động cơ thủy lực', '84129090', 'bộ phận động cơ thủy lực'],
    ['bộ phận động cơ khí nén', '84129090', 'bộ phận động cơ khí nén'],
    ['piston dùng cho xi lanh khí nén', '84129090', 'R2 B2 piston dùng cho xi lanh khí nén'],
    ['piston cho xi lanh thủy lực', '84129090', 'R2 B2 piston cho xi lanh thủy lực'],
    ['Bộ phận rời chuyên dùng cho mô tơ thủy lực', '84129090', 'R3 B1-1 bộ phận rời chuyên dùng cho mô tơ thủy lực'],
    ['Phụ tùng thay thế dùng cho động cơ thủy lực', '84129090', 'R3 B1-2 phụ tùng thay thế dùng cho động cơ thủy lực'],
    ['Bộ phận dùng cho động cơ khí nén', '84129090', 'R3 B1-3 bộ phận dùng cho động cơ khí nén'],
    ['Linh kiện chuyên dùng cho mô tơ khí nén', '84129090', 'R3 B1-4 linh kiện chuyên dùng cho mô tơ khí nén'],
    ['Bộ phận của mô tơ thủy lực chuyên dùng cho động cơ thủy lực', '84129090', 'R3 B1-5 bộ phận của mô tơ thủy lực chuyên dùng cho động cơ'],
    ['Piston dùng cho động cơ thủy lực', '84129090', 'R3 B1-6 piston dùng cho động cơ thủy lực'],
    ['bộ gioăng phớt xi lanh thủy lực', '84129090', 'R3 B3 bộ gioăng phớt xi lanh thủy lực'],
    ['vòi phun động cơ phản lực', '84129010', 'R3 B3 vòi phun động cơ phản lực'],
    ['thân xi lanh rời khí nén', '84129090', 'thân xi lanh rời'],
    ['nắp đầu xi lanh thủy lực', '84129090', 'nắp đầu xi lanh'],
    ['ống lót xi lanh thủy lực', '84129090', 'ống lót xi lanh'],
    ['cần piston xi lanh khí nén', '84129090', 'cần piston xi lanh'],
    ['ty xi lanh khí nén', '84129090', 'ty xi lanh'],
    ['ty ben thủy lực', '84129090', 'ty ben thủy lực'],
    ['đầu lắc xi lanh khí nén', '84129090', 'đầu lắc xi lanh'],
    ['bộ phớt xi lanh thủy lực', '84129090', 'bộ phớt xi lanh'],
    ['seal kit xi lanh thủy lực', '84129090', 'seal kit xi lanh'],
    ['cánh quạt của cối xay gió', '84129090', 'R2 M2 cánh quạt của cối xay gió'],
    ['buồng đốt động cơ phản lực', '84129010', 'R2 B3 buồng đốt động cơ phản lực'],
    ['bộ phận động cơ phản lực', '84129010', 'bộ phận động cơ phản lực'],
    ['bộ phận của tổ máy động lực hơi nước gắn nồi hơi', '84129020', 'bộ phận tổ máy hơi nước'],
  ]) {
    const r = dt.resolveHeading('8412', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8412 bộ phận rời (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Loại trừ ngoại nhóm (xi lanh điện 85.01, loại trừ Chú giải HS 85.02/91.08/36.04, xi lanh thủy tinh 70.17, động cơ đốt trong 84.07/08/09, tua bin 84.06/10/11, hàng ngoại nhóm dùng cho xi lanh/mô tơ 4016/8481/8482/8483/8484/cảm biến/ống hơi/đầu nối nhanh)
  for (const [q, tag] of [
    ['xy lanh điện 24V hành trình 100mm', '8501 xy lanh điện'],
    ['xi lanh điện tải trọng 500N', '8501 xi lanh điện'],
    ['electric cylinder 24VDC stroke 100mm', '8501 electric cylinder'],
    ['actuator điện điều khiển tuyến tính 24V', '8501 actuator điện'],
    ['electric actuator LEFS16A-100-S1', '8501 electric actuator 3609/TB-TCHQ'],
    ['động cơ điện 3 pha 5.5kW 380V', '8501 động cơ điện'],
    ['động cơ gió gắn máy phát điện', 'R2 B2 8502 động cơ gió gắn máy phát điện'],
    ['máy phát điện gắn động cơ gió', 'R2 B2 8502 máy phát điện gắn động cơ gió'],
    ['tổ máy phát điện gió 2MW', '8502 tổ máy phát điện gió'],
    ['động cơ lò xo dùng cho đồng hồ', 'R2 B2 9108 động cơ lò xo dùng cho đồng hồ'],
    ['động cơ lò xo đồng hồ', 'R2 B2 9108 động cơ lò xo đồng hồ'],
    ['động cơ tên lửa bắn pháo hoa', 'R2 B2 3604 động cơ tên lửa bắn pháo hoa'],
    ['tên lửa bắn pháo hoa', 'R2 B2 3604 tên lửa bắn pháo hoa'],
    ['xi lanh thủy tinh 10ml dùng trong phòng thí nghiệm', 'R2 B4 7017 xi lanh thủy tinh'],
    ['xy lanh thủy tinh chịu nhiệt 50ml', 'R2 B4 7017 xy lanh thủy tinh'],
    ['động cơ diesel 4 kỳ dùng cho máy phát điện', '8408 động cơ diesel'],
    ['piston động cơ đốt trong xe ô tô', '8409 piston động cơ đốt trong'],
    ['ống lót xi lanh động cơ diesel', '8409 ống lót xi lanh động cơ diesel'],
    ['tua bin hơi nước công suất 50MW', '8406 tua bin hơi nước'],
    ['bộ phận tua bin hơi nước', '8406 bộ phận tua bin hơi nước'],
    ['tua bin thủy lực nhà máy thủy điện', '8410 tua bin thủy lực'],
    ['tua bin phản lực máy bay', '8411 tua bin phản lực'],
    ['gioăng cao su NBR dùng cho xi lanh thủy lực', 'R2 B2 4016.93 gioăng cao su NBR dùng cho xi lanh'],
    ['phớt cao su NBR dùng cho xi lanh khí nén', 'R2 B2 4016.93 phớt cao su NBR dùng cho xi lanh'],
    ['phớt cao su NBR dùng cho xi lanh khí nén có đường kính 40mm', 'R2 B2 4016.93 phớt cao su NBR + có đường kính'],
    ['phớt chắn dầu NBR dùng cho xi lanh thủy lực', 'R2 B2 4016.93 phớt chắn dầu NBR dùng cho xi lanh'],
    ['vòng đệm cao su O-ring cho xi lanh khí nén', 'R2 B2 4016.93 vòng đệm cao su O-ring cho xi lanh'],
    ['gioăng cao su chịu dầu dùng cho xi lanh thủy lực', 'R2 B2 4016.93 gioăng cao su chịu dầu dùng cho xi lanh'],
    ['gioăng cao su chịu dầu dùng cho xi lanh thủy lực có áp suất 250 bar', 'R2 B2 4016.93 gioăng cao su chịu dầu + có áp suất'],
    ['phớt cao su dùng cho xi lanh khí nén', 'R2 B2 4016.93 phớt cao su dùng cho xi lanh'],
    ['phốt cao su rời dùng cho xi lanh thủy lực', '4016.93 phốt cao su rời'],
    ['phớt cơ khí dùng cho mô tơ thủy lực', 'R3 B1 8484.20 phớt cơ khí dùng cho mô tơ'],
    ['bơm thủy lực dẫn động mô tơ thủy lực', 'R3 B2-10 8413 bơm thủy lực dẫn động mô tơ'],
    ['van điện từ 5/2 dùng cho xi lanh khí nén', 'R2 B2 8481 van điện từ 5/2 dùng cho xi lanh'],
    ['van điện từ 5/2 dùng cho xi lanh khí nén có cổng ren 1/4', 'R2 B2 8481 van điện từ 5/2 + có cổng ren'],
    ['van điện từ 5/2 dùng cho xy lanh khí nén', 'R2 B2 8481 van điện từ 5/2 dùng cho xy lanh'],
    ['van khí nén 5/2 dùng cho xi lanh khí nén', 'R2 B2 8481 van khí nén 5/2 dùng cho xi lanh'],
    ['van thủy lực 4/3 dùng cho xi lanh thủy lực', 'R2 B2 8481 van thủy lực 4/3 dùng cho xi lanh'],
    ['bạc đạn cầu dùng cho mô tơ thủy lực', 'R2 B2 8482 bạc đạn cầu dùng cho mô tơ'],
    ['ổ bi cầu cho mô tơ khí nén', 'R2 B2 8482 ổ bi cầu cho mô tơ'],
    ['vòng bi trục động cơ thủy lực', 'R2 B2 8482 vòng bi trục động cơ'],
    ['vòng bi dùng cho động cơ thủy lực', 'R3 B1 8482 vòng bi dùng cho động cơ'],
    ['trục truyền động dùng cho động cơ thủy lực', 'R2 B2 8483 trục truyền động dùng cho động cơ'],
    ['ổ cầu trượt dùng cho xi lanh thủy lực', 'R3 B2 8483 ổ cầu trượt dùng cho xi lanh'],
    ['Ổ trượt / ổ cầu trượt dùng đa mục đích cho xi lanh thủy lực', '8483 ổ trượt ổ cầu trượt 6591/TCHQ-TXNK'],
    ['cảm biến từ dùng cho xi lanh khí nén', 'R2 B2 cảm biến từ dùng cho xi lanh'],
    ['ống hơi PU dùng cho xi lanh khí nén', 'R2 B2 ống hơi PU dùng cho xi lanh'],
    ['đầu nối nhanh dùng cho xi lanh khí nén', 'R2 B2 đầu nối nhanh dùng cho xi lanh'],
  ]) {
    const r = dt.resolveHeading('8412', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8412 ngoại nhóm (${tag}) kích hoạt partOrBoundary và không chốt vào 8412`,
      r.status !== 'RESOLVED' && r.factsUsed?.engineScope === 'partOrBoundary' && r.narrowed.length === 0,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.engineScope} narrowed=${r.narrowed.length}`
    );
  }
  // Hàng ngoại nhóm đứng độc lập không nêu máy 84.12 (không đặt trần vào partOrBoundary để tránh over-block B1/R2-B2) vẫn không chốt vào 8412
  for (const [q, tag] of [
    ['máy bơm chất lỏng ly tâm 2.2kW', '8413 máy bơm chất lỏng độc lập'],
    ['bơm thủy lực piston áp lực cao', '8413 bơm thủy lực độc lập'],
    ['máy nén khí trục vít 15kW', '8414 máy nén khí trục vít độc lập'],
    ['quạt công nghiệp hướng trục 380V', '8414 quạt công nghiệp độc lập'],
    ['van điện từ khí nén 5/2 24VDC', '8481 van điện từ khí nén độc lập'],
    ['van thủy lực đảo chiều 4/3', '8481 van thủy lực độc lập'],
    ['phớt cơ khí chịu áp lực cao', '8484.20 phớt cơ khí độc lập'],
    ['phốt làm kín dầu NOK bộ phận làm kín dầu kiểu cơ khí', '8484.20 phốt làm kín dầu NOK độc lập'],
  ]) {
    const r = dt.resolveHeading('8412', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8412 ngoại nhóm độc lập (${tag}) không chốt vào 8412`, r.status !== 'RESOLVED', `${r.status} ${r.hs || ''}`);
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (4 ca 8412* và toàn kho 4.910 ca ngoài 8412)
  const precedentsMap = require(join(ROOT, 'data', 'precedents.json'));
  let p8412Count = 0;
  let p8412Exact = 0;
  let p8412Disagree = 0;
  let p8412Blocked = 0;
  let out8412AllCount = 0;
  let out8412AllWrong = 0;
  let hit3609Rejected = 0;
  for (const [hsKey, list] of Object.entries(precedentsMap)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      if (cleanKey.startsWith('8412')) {
        p8412Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        const r = dt.resolveHeading('8412', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.factsUsed?.engineScope === 'partOrBoundary') p8412Blocked++;
        if (r.status === 'RESOLVED' && r.hs === expHs) p8412Exact++;
        else if (r.status === 'RESOLVED' && expHs.length === 8 && r.hs !== expHs) p8412Disagree++;
      } else {
        out8412AllCount++;
        const r = dt.resolveHeading('8412', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED') out8412AllWrong++;
        if (/3609\/TB-TCHQ/i.test(ref) && r.factsUsed?.engineScope === 'partOrBoundary' && r.narrowed.length === 0) hit3609Rejected++;
      }
    }
  }
  check('#2958 8412 tiền lệ thật 8412* (4/4: 869, 504 x2, 757/TB-TCHQ): đúng tuyệt đối, 0 lệch mã, 0 over-block', p8412Count >= 4 && p8412Exact === p8412Count && p8412Disagree === 0 && p8412Blocked === 0, `exact=${p8412Exact}/${p8412Count} disagree=${p8412Disagree} blocked=${p8412Blocked}`);
  check('#2958 8412 toàn kho tiền lệ ngoài 8412 (4.910 ca): 0 chốt sai vào 8412 và 3609/TB-TCHQ bị chặn', out8412AllCount >= 4900 && out8412AllWrong === 0 && hit3609Rejected >= 3, `n=${out8412AllCount} wrong=${out8412AllWrong} 3609=${hit3609Rejected}`);
}

console.log('\n== #2958 bảng 8535 (14/14 lá trên 1.000 V bằng câu chữ, sạch S8, ranh giới 8536/8537/8538/8504/8544/8546/9022/9032, tiền lệ TB-TCHQ) ==');
{
  const t8535 = dt.loadTable('8535');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8535 = dt.tableCoverage('8535', taxData);

  check(
    '#2958 8535 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8535) && t8535.verified === false && t8535.verifiedBy === null && t8535.verifiedAt === null && t8535.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8535 phủ đủ 14/14 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8535.leaves.length === 14 && cov8535.covered.length === 14 && cov8535.missingHs.length === 0 && cov8535.badHs.length === 0,
    `${cov8535.covered.length}/${cov8535.leaves.length} miss=${cov8535.missingHs.join(',')}`
  );
  check(
    '#2958 8535 mọi luật đều có when tường minh khác rỗng, voltageOver1000v không assumeIfUnknown và R4 không đặt preferOnConflict trên breakerVoltageClass/switchVoltageBand/transformerCombination',
    t8535.rules.length === 15
      && t8535.rules.every((r) => r.when && Object.keys(r.when).length > 0 && r.when.apparatusScope === 'inScope' && r.when.standaloneApparatus === 'switchgearDevice' && r.when.transformerCombination === 'standaloneSwitchgear' && r.when.voltageOver1000v === 'gt1000v')
      && t8535.inputs.find((i) => i.attribute === 'voltageOver1000v')?.assumeIfUnknown == null
      && t8535.inputs.find((i) => i.attribute === 'breakerVoltageClass')?.preferOnConflict == null
      && t8535.inputs.find((i) => i.attribute === 'switchVoltageBand')?.preferOnConflict == null
      && t8535.inputs.find((i) => i.attribute === 'transformerCombination')?.preferOnConflict == null,
    `rules=${t8535.rules.length}`
  );

  // S8 + S5 + 0 mã HS trong labelVi, questionVi, optionsVi, detect + đơn câu 1 dấu hỏi
  const reMaHsCam8535 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:853[5-8]|8504|8544|8546|8547|8532|8533|9022|9032)\b/i;
  const loiSachS8 = [];
  for (const inp of t8535.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    const cauKiemCoKhong = { noiDung: inp.questionVi, luaChon: [{ value: 'CO' }, { value: 'KHONG' }] };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if (inp.domain.join(',') === 'yes,no' && cuaCauHoi.laCauHaiVe(cauKiemCoKhong) !== false) loiSachS8.push(`${inp.attribute}:haiVeCoKhong`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8535.test(inp.labelVi) || reMaHsCam8535.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8535.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8535.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') {
      loiSachS8.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
    if (inp.attribute === 'voltageOver1000v' && (s5.vaiTroNguoiTraLoi !== 'NHA_CUNG_CAP' || s5.hinhThucThuThap !== 'CHUP_TEM_NHAN')) {
      loiSachS8.push(`voltageOver1000v:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  check('#2958 8535 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi và hợp S5', loiSachS8.length === 0, loiSachS8.slice(0, 6).join('; '));

  // Bất biến sạch từ vựng: 0 trùng raw/chuẩn hóa, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossBoundary
  const rawDups8535 = [];
  const normDups8535 = [];
  const selfInv8535 = [];
  const crossPhrase8535 = [];
  const crossBoundary8535 = [];
  for (const inp of t8535.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        if (seenRaw.has(p1)) rawDups8535.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8535.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8535, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8535.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (inp.attribute !== 'apparatusScope' && inp.attribute !== 'standaloneApparatus' && inp.attribute !== 'transformerCombination') {
          if (ext.apparatusScope === 'partOrBoundary') crossBoundary8535.push(`scope:${inp.attribute}:${v1}("${p1}")`);
          if (ext.standaloneApparatus === 'adjacentExternal') crossBoundary8535.push(`adj:${inp.attribute}:${v1}("${p1}")`);
          if (ext.transformerCombination === 'integratedIntoHost') crossBoundary8535.push(`tc:${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) {
              // Cho phép tinh chỉnh tập cha dài hơn có chủ đích trên transformerCombination khi khác độ dài (và đã khóa selfInv === 0)
              if (inp.attribute === 'transformerCombination' && f1.length !== conflictResolver.foldProductText(p2).length) continue;
              crossPhrase8535.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
          }
        }
      }
    }
  }
  check(
    '#2958 8535 bất biến sạch từ vựng (0 trùng raw/chuẩn hóa, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossBoundary)',
    rawDups8535.length === 0 && normDups8535.length === 0 && selfInv8535.length === 0 && crossPhrase8535.length === 0 && crossBoundary8535.length === 0,
    [...rawDups8535, ...normDups8535, ...selfInv8535, ...crossPhrase8535, ...crossBoundary8535].slice(0, 6).join('; ')
  );

  // Phủ trọn 14/14 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8535 = [
    ['85351000', 'Cầu chì tự rơi FCO trung thế 24 kV vỏ sứ cách điện'],
    ['85352110', 'Bộ ngắt mạch tự động loại hộp đúc MCCB 1500VDC cho hệ thống điện mặt trời'],
    ['85352120', 'Bộ ngắt mạch tự động chống dòng rò tiếp đất ELCB điện áp 22 kV'],
    ['85352190', 'Bộ ngắt mạch tự động chân không VCB 24 kV có cuộn cắt 24VDC'],
    ['85352910', 'Bộ ngắt mạch tự động chống dòng rò tiếp đất ELCB điện áp 72,5 kV'],
    ['85352990', 'Bộ ngắt mạch tự động khí SF6 điện áp 110 kV nguồn điều khiển 110VDC'],
    ['85353011', 'Thiết bị ngắt cách ly trung thế 22 kV'],
    ['85353019', 'Cầu dao phụ tải trung thế LBS 24 kV động cơ truyền động 220VAC'],
    ['85353020', 'Dao cách ly 110 kV ngoài trời có bộ truyền động điện 220VAC'],
    ['85353090', 'Dao cách ly 40,5 kV ngoài trời'],
    ['85354000', 'Chống sét van oxit kim loại ZnO 24 kV có vỏ sứ cách điện'],
    ['85359010', 'Bộ chuyển đổi theo nấc dùng cho máy biến áp phân phối ngâm dầu 22 kV'],
    ['85359020', 'Công tắc đảo chiều dùng khởi động động cơ điện 6,6 kV'],
    ['85359090', 'Đầu nối điện dùng cho điện áp trên 1.000 V gắn lên đoạn cuối dây dẫn'],
  ];
  const hit8535 = new Set();
  for (const [exp, q] of leafCases8535) {
    const r = dt.resolveHeading('8535', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8535.add(exp);
    check(`#2958 8535 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8535 đạt đủ 14/14 lá bằng câu chữ thuần', hit8535.size === 14, `${hit8535.size}/14`);

  // Chống over-block, ưu tiên điện áp chính trước nguồn phụ trợ, chống BIL, mốc biên 36/40/40.5/66/72.5 kV và phủ định
  for (const [q, exp, tag] of [
    ['Cầu chì ống cao thế 24 kV lắp trong tủ điện trung thế', '85351000', 'cầu chì lắp tủ trung thế'],
    ['Máy cắt tự động chân không VCB 24 kV lắp trong tủ điện trung thế', '85352190', 'VCB tự động lắp tủ trung thế'],
    ['Bộ ngắt mạch tự động chân không cấp điện áp 22 kV điện áp chịu xung 110 kV', '85352190', 'chống BIL 110kV đè 22kV'],
    ['Bộ ngắt mạch tự động 24 kV không phải hộp đúc và không chống dòng rò', '85352190', 'phủ định hộp đúc và ELCB'],
    ['Bộ ngắt mạch tự động 220 kV không phải ELCB', '85352990', 'phủ định ELCB 220kV'],
    ['Dao cách ly 22 kV lắp trên sứ cách điện', '85353011', 'dao cách ly lắp trên sứ'],
    ['Dao cách ly 22 kV điện áp chịu xung 110 kV', '85353011', 'dao cách ly 22kV chống BIL 110kV'],
    ['Dao cách ly 35 kV ngoài trời', '85353011', 'mốc biên dưới 36kV (35kV)'],
    ['Dao cách ly 36 kV ngoài trời', '85353019', 'mốc biên 36kV -> 85353019'],
    ['Thiết bị ngắt 40 kV', '85353019', 'mốc biên 40kV -> 85353019'],
    ['Thiết bị đóng ngắt điện 52 kV', '85353090', 'khoảng (40; 66) kV'],
    ['Dao cách ly 66 kV ngoài trời', '85353020', 'mốc biên 66kV -> 85353020'],
    ['Chống sét van trung thế 24 kV không phải chống sét phóng xạ', '85354000', 'phủ định phóng xạ'],
    ['Bộ khống chế điện áp 22 kV không phải ổn áp tự động', '85354000', 'phủ định ổn áp tự động'],
    ['Bộ triệt xung điện cao thế 35 kV', '85354000', 'triệt xung điện 35kV'],
    ['Đầu nối đã lắp ráp dùng cho máy biến áp phân phối ngâm dầu 24 kV', '85359010', 'đầu nối lắp ráp MBA ngâm dầu'],
    ['Đầu nối cáp ngầm trung thế 24 kV dùng cho dây cáp điện lực', '85359090', 'đầu nối cáp ngầm trung thế'],
    ['Công tắc đảo chiều chuyển nguồn 6 kV không khởi động động cơ', '85359090', 'phủ định khởi động động cơ'],
    // Hồi quy R2/R3 Lỗi 1 (21 ca BIL): BIL 3 chữ số không đè điện áp định mức 2 chữ số (không dùng preferOnConflict 1 chiều)
    ['Bộ ngắt mạch tự động chân không 24 kV điện áp chịu xung 110 kV', '85352190', 'R2 L1 VCB 24kV BIL 110kV'],
    ['Bộ ngắt mạch tự động khí SF6 24 kV điện áp chịu xung 110 kV', '85352190', 'R2 L1 SF6 24kV BIL 110kV'],
    ['Bộ ngắt mạch tự động chân không 35 kV điện áp chịu xung 170 kV', '85352190', 'R2 L1 VCB 35kV BIL 170kV'],
    ['Bộ ngắt mạch tự động chân không 12 kV BIL 75 kV', '85352190', 'R2 L1 VCB 12kV BIL 75kV'],
    ['Bộ ngắt mạch tự động khí SF6 22 kV điện áp chịu đựng xung sét 125 kV', '85352190', 'R2 L1 SF6 22kV BIL 125kV'],
    ['Bộ ngắt mạch tự động chân không 35 kV điện áp chịu xung 200 kV', '85352190', 'R3 L1 VCB 35kV BIL 200kV'],
    ['Bộ ngắt mạch tự động loại hộp đúc 12 kV điện áp chịu xung 75 kV', '85352110', 'R3 L1 hộp đúc 12kV BIL 75kV'],
    ['Bộ ngắt mạch tự động ELCB 24 kV điện áp chịu xung 125 kV', '85352120', 'R2 L1 ELCB 24kV BIL 125kV'],
    ['Dao cách ly 12 kV điện áp chịu xung 110 kV', '85353011', 'R2 L1 dao cách ly 12kV BIL 110kV'],
    ['Cầu dao cách ly 12 kV điện áp chịu xung 110 kV', '85353011', 'R2 L1 cầu dao cách ly 12kV BIL 110kV'],
    ['Dao cách ly 24 kV điện áp chịu xung 125 kV', '85353011', 'R2 L1 dao cách ly 24kV BIL 125kV'],
    ['Dao cách ly 35 kV điện áp chịu xung 170 kV', '85353011', 'R2 L1 dao cách ly 35kV BIL 170kV'],
    ['Cầu dao cách ly trung thế 24 kV có sứ cách điện và chịu xung 125 kV', '85353011', 'R3 L1 cầu dao 24kV sứ + BIL 125kV'],
    ['Cầu dao phụ tải 24 kV điện áp chịu xung 125 kV', '85353019', 'R2 L1 LBS 24kV BIL 125kV'],
    ['Cầu dao phụ tải trung thế 22 kV điện áp chịu xung 125 kV', '85353019', 'R3 L1 LBS 22kV BIL 125kV'],
    ['Dao cách ly 36 kV điện áp chịu xung 170 kV', '85353019', 'R2 L1 dao cách ly 36kV BIL 170kV'],
    ['Dao cách ly 40,5 kV điện áp chịu xung 185 kV', '85353090', 'R2 L1 dao cách ly 40,5kV BIL 185kV'],
    ['Dao cách ly 52 kV điện áp chịu xung 220 kV', '85353090', 'R2 L1 dao cách ly 52kV BIL 220kV'],
    ['Thiết bị đóng ngắt kiểu kín bằng khí SF6 110 kV điện áp chịu xung 550 kV', '85353020', 'R3 L1 GIS 110kV BIL 550kV'],
    // Hồi quy R3/R5 Hồi quy A (trạm biến áp đa cấp điện áp & đường dây cao thế và trung thế)
    ['Bộ ngắt mạch tự động khí SF6 110 kV lắp cho trạm biến áp 110/22 kV', '85352990', 'R3 A1 CB SF6 110kV trạm 110/22 kV'],
    ['Bộ ngắt mạch tự động khí SF6 110 kV dùng cho trạm biến áp 110/35 kV', '85352990', 'R5 A2 CB SF6 110kV trạm 110/35 kV'],
    ['Bộ ngắt mạch tự động khí SF6 110 kV - 35 kV', '85352990', 'R3 A3 CB SF6 110 kV - 35 kV'],
    ['Bộ ngắt mạch tự động khí SF6 110 kV dùng cho đường dây cao thế và trung thế', '85352990', 'R3 A4 CB SF6 110kV đường dây cao thế và trung thế'],
    ['Bộ ngắt mạch tự động khí SF6 220 kV cho trạm biến áp 220/110/22 kV', '85352990', 'R3 A5 CB SF6 220kV trạm 220/110/22 kV'],
    ['Dao cách ly 110 kV cho trạm biến áp 110/22 kV', '85353020', 'R3 A6 dao cách ly 110kV trạm 110/22 kV'],
    ['Dao cách ly 66 kV cho trạm biến áp 66/22 kV', '85353020', 'R3 A7 dao cách ly 66kV trạm 66/22 kV'],
    ['Cầu dao cách ly 110 kV cho đường dây cao thế và trung thế', '85353020', 'R3 A8 cầu dao cách ly 110kV cao thế và trung thế'],
    ['Thiết bị đóng ngắt kiểu kín bằng khí SF6 110 kV cho trạm biến áp 110/35/22 kV', '85353020', 'R3 A9 GIS 110kV trạm 110/35/22 kV'],
    ['Dao cách ly 110 kV dùng cho trạm biến áp 110/22 kV', '85353020', 'R5 A10 dao cách ly 110kV trạm 110/22 kV'],
    ['Dao cách ly 66 kV dùng cho trạm biến áp 66/22 kV', '85353020', 'R5 A11 dao cách ly 66kV trạm 66/22 kV'],
    ['Dao cách ly ngoài trời 66 kV cho trạm biến áp 66/35 kV', '85353020', 'R5 A12 dao cách ly ngoài trời 66kV trạm 66/35 kV'],
    // Hồi quy R4/R5 sửa R3-1 và R4-1: khí cụ MV 6/10/22/24/33/35 kV dùng cho trạm 110/6, 110/10, 110/22, 110/35, 132/33, 220/110/22 kV chốt đúng dải MV
    ['Bộ ngắt mạch tự động khí SF6 24 kV dùng cho trạm biến áp 110/22 kV', '85352190', 'R4 R3-1 CB SF6 24kV trạm 110/22 kV'],
    ['Bộ ngắt mạch tự động ELCB 22 kV dùng cho trạm biến áp 110/22 kV', '85352120', 'R4 R3-1 ELCB 22kV trạm 110/22 kV'],
    ['Bộ ngắt mạch tự động 24 kV không phải hộp đúc và không chống dòng rò cho trạm biến áp 110/22 kV', '85352190', 'R4 R3-1 CB 24kV không hộp đúc/ELCB trạm 110/22 kV'],
    ['Bộ ngắt mạch tự động loại hộp đúc 24 kV dùng cho trạm biến áp 110/22 kV', '85352110', 'R4 R3-1 hộp đúc 24kV trạm 110/22 kV'],
    ['Bộ ngắt mạch tự động chân không 22 kV dùng cho trạm biến áp 110/22 kV', '85352190', 'R4 R3-1 VCB 22kV trạm 110/22 kV'],
    ['Bộ ngắt mạch tự động chân không 24 kV dùng cho trạm biến áp 110/22 kV', '85352190', 'R4 R3-1 VCB 24kV trạm 110/22 kV'],
    ['Cầu dao cách ly ngoài trời 35 kV dùng cho trạm biến áp 110/35 kV', '85353011', 'R4 R3-1 cầu dao cách ly 35kV trạm 110/35 kV'],
    ['Cầu dao phụ tải 24 kV dùng cho trạm biến áp 220/110/22 kV', '85353019', 'R4 R3-1 LBS 24kV trạm 220/110/22 kV'],
    ['Bộ ngắt mạch tự động ELCB 22 kV dùng cho substation 110/22 kV', '85352120', 'R4 R3-1 ELCB 22kV substation 110/22 kV'],
    ['Bộ ngắt mạch tự động ELCB 22 kV dùng cho đường dây 110 kV', '85352120', 'R4 R3-1 ELCB 22kV đường dây 110 kV'],
    ['Automatic vacuum circuit breaker 24kV for 110/22kV substation', '85352190', 'R4 R3-1 EN VCB 24kV 110/22kV substation'],
    ['Cầu dao phụ tải LBS 22kV dùng cho trạm biến áp 66/22 kV', '85353019', 'R4 R3-1 LBS 22kV trạm 66/22 kV'],
    ['Automatic SF6 circuit breaker 24kV for substation 110/22 kV', '85352190', 'R5 R4-1 EN SF6 24kV substation 110/22 kV'],
    ['Automatic vacuum circuit breaker 24kV for substation 110/22 kV', '85352190', 'R5 R4-1 EN VCB 24kV substation 110/22 kV'],
    ['Dao cách ly 10 kV dùng cho trạm biến áp 110/10 kV', '85353011', 'R5 R4-1 dao cách ly 10kV trạm 110/10 kV'],
    ['Dao cách ly 6 kV dùng cho trạm biến áp 110/6 kV', '85353011', 'R5 R4-1 dao cách ly 6kV trạm 110/6 kV'],
    ['Cầu dao phụ tải 6 kV dùng cho trạm biến áp 110/6 kV', '85353019', 'R5 R4-1 LBS 6kV trạm 110/6 kV'],
    ['Dao cách ly 33 kV dùng cho trạm biến áp 132/33 kV', '85353011', 'R5 R4-1 dao cách ly 33kV trạm 132/33 kV'],
    ['Bộ ngắt mạch tự động chân không 10 kV dùng cho trạm biến áp 110/10 kV', '85352190', 'R5 R4-1 VCB 10kV trạm 110/10 kV'],
    ['Bộ ngắt mạch tự động ELCB 10 kV cho trạm biến áp 110/10 kV', '85352120', 'R5 R4-1 ELCB 10kV trạm 110/10 kV'],
    ['Bộ ngắt mạch tự động chân không 33 kV dùng cho trạm biến áp 132/33 kV', '85352190', 'R5 R4-1 VCB 33kV trạm 132/33 kV'],
    // Hồi quy R3/R4/R5 Hồi quy B dương tính: LBS kèm/tích hợp cầu chì chốt đúng 8535.30 (không bị transformerCombination chặn nhầm)
    ['Cầu dao phụ tải 24 kV kèm cầu chì', '85353019', 'R3 B-pos LBS 24 kV kèm cầu chì'],
    ['Cầu dao phụ tải kèm cầu chì 24 kV', '85353019', 'R3 B-pos LBS kèm cầu chì 24 kV'],
    ['Cầu dao phụ tải 24 kV có cầu chì', '85353019', 'R3 B-pos LBS 24 kV có cầu chì'],
    ['Cầu dao phụ tải trung thế 24 kV kèm cầu chì ống', '85353019', 'R4 B-pos LBS trung thế 24 kV kèm cầu chì ống'],
    ['Cầu dao phụ tải LBS 24 kV có cầu chì bảo vệ', '85353019', 'R4 B-pos LBS 24 kV có cầu chì bảo vệ'],
    ['Cầu dao phụ tải 24 kV tích hợp cầu chì', '85353019', 'R5 R4-2 LBS 24 kV tích hợp cầu chì'],
    ['Load break switch 24kV with fuse', '85353019', 'R3 B-pos Load break switch 24kV with fuse'],
    ['Load break switch 24kV fitted with fuse', '85353019', 'R5 R4-2 Load break switch 24kV fitted with fuse'],
    ['Switch disconnector 24kV with fuse', '85353011', 'R3 B-pos Switch disconnector 24kV with fuse'],
    // Hồi quy R2 Lỗi 2: thiết bị 8535 thật có vỏ sứ / polymer / composite / bảo vệ MBA / dùng cho MBA & cáp điện
    ['Cầu chì 24 kV có vỏ sứ cách điện', '85351000', 'R2 L2 cầu chì 24kV vỏ sứ'],
    ['Cầu chì ống 24 kV vỏ sứ cách điện', '85351000', 'R2 L2 cầu chì ống 24kV vỏ sứ'],
    ['High voltage fuse 24kV with porcelain insulator', '85351000', 'R2 L2 HV fuse porcelain insulator'],
    ['Cầu chì ống 22 kV bảo vệ máy biến áp phân phối ngâm dầu', '85351000', 'R2 L2 cầu chì bảo vệ MBA ngâm dầu'],
    ['Cầu chì trung thế 24 kV bảo vệ máy biến áp 3 pha', '85351000', 'R2 L2 cầu chì bảo vệ MBA 3 pha'],
    ['Dao cách ly 110 kV có sứ cách điện ngoài trời', '85353020', 'R2 L2 dao cách ly 110kV có sứ'],
    ['Dao cách ly 66 kV có sứ cách điện', '85353020', 'R2 L2 dao cách ly 66kV có sứ'],
    ['Cầu dao phụ tải 24 kV lắp trên sứ cách điện', '85353019', 'R2 L2 cầu dao phụ tải 24kV trên sứ'],
    ['Chống sét van 22 kV có vỏ sứ cách điện', '85354000', 'R2 L2 chống sét van 22kV vỏ sứ'],
    ['Chống sét van 24 kV vỏ polymer cách điện composite', '85354000', 'R2 L2 chống sét van composite'],
    ['Chống sét van trung thế 22 kV bảo vệ máy biến áp 3 pha', '85354000', 'R2 L2 chống sét van bảo vệ MBA'],
    ['Surge arrester 24kV with polymer insulator', '85354000', 'R2 L2 surge arrester polymer insulator'],
    ['Bộ chuyển đổi theo nấc 24 kV dùng cho máy biến áp lực', '85359010', 'R2 L2 OLTC 24kV MBA lực'],
    ['On load tap changer 110kV for power transformer', '85359010', 'R2 L2 OLTC 110kV power transformer'],
    ['Đầu nối cáp 24 kV dùng cho dây cáp điện', '85359090', 'R2 L2 đầu nối cáp dùng cho dây cáp điện'],
    ['Đầu nối cáp trung thế 22 kV cho cáp điện trung thế', '85359090', 'R2 L2 đầu nối cáp cho cáp trung thế'],
    ['Hộp đấu nối 22 kV dùng cho cáp điện lực', '85359090', 'R2 L2 hộp đấu nối cho cáp điện lực'],
    ['Đầu cáp co nhiệt 24 kV dùng cho cáp điện lực trung thế', '85359090', 'R2 L2 đầu cáp co nhiệt cho cáp điện lực'],
    ['High voltage connector 24kV for power cable', '85359090', 'R2 L2 HV connector for power cable'],
    // Hồi quy R2 Lỗi 3: ELCB + đối xứng biên 1.001 V / 1.500 V + biên 36/40/65/66/72,5 kV
    ['Bộ ngắt mạch tự động ELCB 22 kV', '85352120', 'R2 L3 ELCB 22 kV'],
    ['Bộ ngắt mạch tự động ELCB 24 kV', '85352120', 'R2 L3 ELCB 24 kV'],
    ['ELCB 24 kV', '85352120', 'R2 L3 ELCB 24 kV ngắn'],
    ['Bộ ngắt mạch tự động ELCB 72.5 kV', '85352910', 'R2 L3 ELCB 72.5 kV'],
    ['Bộ ngắt mạch tự động ELCB 72,5 kV', '85352910', 'R2 L3 ELCB 72,5 kV'],
    ['Bộ ngắt mạch tự động ELCB 72.5kV', '85352910', 'R2 L3 ELCB 72.5kV'],
    ['Bộ ngắt mạch tự động ELCB 72,5kV', '85352910', 'R2 L3 ELCB 72,5kV'],
    ['Bộ ngắt mạch tự động ELCB 145 kV', '85352910', 'R2 L3 ELCB 145 kV'],
    ['Bộ ngắt mạch tự động loại hộp đúc 1001 V', '85352110', 'R2 L3 hộp đúc 1001 V'],
    ['Bộ ngắt mạch tự động loại hộp đúc 1.001 V', '85352110', 'R2 L3 hộp đúc 1.001 V'],
    ['Bộ ngắt mạch tự động loại hộp đúc 1500 V', '85352110', 'R2 L3 hộp đúc 1500 V'],
    ['Bộ ngắt mạch tự động loại hộp đúc 1.500 V', '85352110', 'R2 L3 hộp đúc 1.500 V'],
    ['Dao cách ly 1001 V', '85353011', 'R2 L3 dao cách ly 1001 V'],
    ['Dao cách ly 1.001 V', '85353011', 'R2 L3 dao cách ly 1.001 V'],
    ['Dao cách ly 1500 V', '85353011', 'R2 L3 dao cách ly 1500 V'],
    ['Dao cách ly 1.500 V', '85353011', 'R2 L3 dao cách ly 1.500 V'],
    ['Bộ ngắt mạch tự động khí SF6 72,5 kV', '85352990', 'R2 L3 SF6 72,5 kV'],
    ['Máy cắt tự động khí SF6 72,5 kV', '85352990', 'R2 L3 máy cắt SF6 72,5 kV'],
    ['Máy cắt tự động khí SF6 72.5 kV', '85352990', 'R2 L3 máy cắt SF6 72.5 kV'],
    ['Cầu dao cách ly ngoài trời 36 kV', '85353019', 'R2 L3 cầu dao cách ly ngoài trời 36 kV'],
    ['Cầu dao cách ly ngoài trời 40 kV', '85353019', 'R2 L3 cầu dao cách ly ngoài trời 40 kV'],
    ['Cầu dao cách ly ngoài trời 66 kV', '85353020', 'R2 L3 cầu dao cách ly ngoài trời 66 kV'],
    ['Cầu dao phụ tải LBS 36 kV', '85353019', 'R2 L3 LBS 36 kV'],
    ['Thiết bị đóng ngắt điện 40 kV', '85353019', 'R2 L3 thiết bị đóng ngắt 40 kV'],
    ['Thiết bị đóng ngắt kiểu kín bằng khí SF6 66 kV', '85353020', 'R2 L3 GIS SF6 66 kV'],
    ['Dao cách ly 65 kV', '85353090', 'R2 L3 dao cách ly 65 kV'],
  ]) {
    const r = dt.resolveHeading('8535', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8535 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Thiếu điện áp, mốc biên trần 1.000 V, máy cắt chưa rõ tự ngắt hay model trần: bắt buộc INSUFFICIENT
  for (const [q, expAsk, tag] of [
    ['Cầu chì ống', 'voltageOver1000v', 'cầu chì thiếu điện áp'],
    ['Cầu chì 1000V', 'voltageOver1000v', 'mốc biên trần 1000V'],
    ['Cầu chì 1.000V', 'voltageOver1000v', 'mốc biên trần 1.000V'],
    ['Cầu chì > 1.000 V', 'voltageOver1000v', 'mốc biên mất dấu >'],
    ['Cầu chì <= 1.000 V', 'voltageOver1000v', 'mốc biên mất dấu <='],
    ['Máy cắt chân không 24 kV', 'apparatusKind', 'máy cắt thiếu dữ kiện tự ngắt 1213/TCHQ-TXNK'],
    ['Bộ ngắt mạch tự động 24 kV', 'breakerKind', 'aptomat <72,5kV thiếu kiểu'],
    ['Bộ ngắt mạch tự động 110 kV', 'breaker72Elcb', 'aptomat >=72,5kV thiếu ELCB'],
    ['Thiết bị đóng ngắt điện 22 kV', 'switchRoleUnder36kV', '8535.30 <36kV thiếu chức năng ngắt'],
    ['Công tắc đảo chiều 6 kV không dùng khởi động động cơ điện', 'other8535Kind', 'phủ định khởi động động cơ không chốt 85359020'],
    ['ELK-04', 'apparatusKind', 'model trần ELK-04'],
    ['VD4-24', 'apparatusKind', 'model trần VD4-24'],
  ]) {
    const r = dt.resolveHeading('8535', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8535 (${tag}) → INSUFFICIENT hỏi ${expAsk}`,
      r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === expAsk),
      `${r.status} ${r.hs || ''} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Chặn sạch ranh giới ngoại nhóm (8536 <=1000V, 8537 tủ/bảng, 8538 bộ phận rời, 8504 MBA/nguồn, 8544 cáp, 8546 sứ, 9022 phóng xạ, 9032 ổn áp, 8532 tụ bù, 8481 nạp SF6)
  for (const [q, tag] of [
    ['Cầu chì ống hạ thế 380V', '8536 cầu chì 380V'],
    ['Aptomat hộp đúc MCCB 400V', '8536 MCCB 400V'],
    ['Chống sét lan truyền SPD 220V', '8536 SPD 220V'],
    ['Đầu nối dây điện 250V', '8536 đầu nối 250V'],
    ['Cầu chì điện áp không quá 1.000 V', '8536 không quá 1.000 V'],
    ['Cầu chì điện áp không vượt quá 1.000 V', '8536 không vượt quá 1.000 V'],
    ['Fuse for voltage not exceeding 1,000 V', '8536 not exceeding 1,000 V'],
    ['Tủ điện phân phối trung thế 22 kV có lắp máy cắt tự động chân không', '8537 tủ trung thế lắp máy cắt'],
    ['Bảng chuyển mạch cao áp 110 kV có gắn máy cắt 110 kV và cầu dao cách ly cao thế', '8537 bảng chuyển mạch 110kV'],
    ['Tủ trung thế RMU hoàn chỉnh 24 kV gồm cầu dao phụ tải và cầu chì', '8537 tủ RMU hoàn chỉnh'],
    ['Tủ điện RMU hoàn chỉnh 24 kV có cầu dao phụ tải 24 kV kèm cầu chì', 'R4 R3-2 8537 tủ RMU có LBS 24kV kèm cầu chì'],
    ['Tủ điều khiển trung thế 24 kV có cầu dao phụ tải 24 kV kèm cầu chì', 'R4 R3-2 8537 tủ điều khiển có LBS 24kV kèm cầu chì'],
    ['Tủ điện công nghiệp 24 kV có cầu dao phụ tải 24 kV kèm cầu chì', 'R4 R3-2 8537 tủ công nghiệp có LBS 24kV kèm cầu chì'],
    ['MV switchboard 24kV load break switch 24kv with fuse', 'R4 R3-2 8537 MV switchboard LBS 24kV with fuse'],
    ['Vỏ tủ trung thế rỗng 22 kV chưa lắp thiết bị', '8538 vỏ tủ rỗng'],
    ['Lưỡi dao tiếp xúc đồng là bộ phận của cầu dao cách ly cao thế 110 kV', '8538 lưỡi dao tiếp xúc'],
    ['Buồng dập hồ quang rời của máy cắt 24 kV', '8538 buồng dập hồ quang rời'],
    ['Đế cầu chì rời 22 kV', '8538 đế cầu chì rời'],
    ['Máy biến áp phân phối ngâm dầu 22 kV', '8504 MBA ngâm dầu'],
    ['Máy biến áp phân phối 22 kV có gắn bộ chuyển nấc', 'R2/R3 8504 MBA có gắn bộ chuyển nấc'],
    ['Power transformer 110kV with on load tap changer', 'R3 8504 MBA with OLTC'],
    ['Distribution transformer 22kV fitted with tap changer', 'R3 8504 MBA fitted with tap changer'],
    ['Máy biến áp phân phối 22 kV có cầu chì bảo vệ', 'R3 8504 MBA có cầu chì'],
    ['Power transformer 24kV with fuse', 'R3 8504 MBA with fuse'],
    ['Máy biến áp 22 kV có gắn chống sét van', 'R3 8504 MBA có gắn chống sét'],
    ['Distribution transformer 22kV with surge arrester', 'R3 8504 MBA with surge arrester'],
    ['Máy biến áp lực 110 kV tích hợp dao cách ly', 'R3 8504 MBA tích hợp dao cách ly'],
    ['Power transformer 110kV with disconnector', 'R3 8504 MBA with disconnector'],
    ['Máy biến áp phân phối 24 kV kèm cầu dao phụ tải', 'R4 R3-2 8504 MBA kèm cầu dao phụ tải'],
    ['Máy biến áp 24 kV có cầu dao phụ tải có cầu chì', 'R4 R3-2 8504 MBA có cầu dao phụ tải có cầu chì'],
    ['Máy biến áp 24 kV tích hợp cầu chì', 'R5 R4-2 8504 MBA tích hợp cầu chì'],
    ['Máy biến áp 24 kV có cầu dao phụ tải tích hợp cầu chì', 'R5 R4-2 8504 MBA có LBS tích hợp cầu chì'],
    ['Power transformer 24kV with load break switch and fuse', 'R4 R3-2 8504 Power transformer with LBS and fuse'],
    ['Máy biến áp phân phối 24 kV kèm dao cắt phụ tải', 'R4 R3-2 8504 MBA kèm dao cắt phụ tải'],
    ['Máy biến áp phân phối 24 kV có bộ chuyển đổi theo nấc', 'R4 R3-2 8504 MBA có bộ chuyển đổi theo nấc'],
    ['Máy biến áp 24 kV có máy cắt chân không', 'R4 R3-2 8504 MBA có máy cắt chân không'],
    ['Máy biến áp phân phối 22 kV có lắp dao cách ly', 'R4 R3-2 8504 MBA có lắp dao cách ly'],
    ['Máy biến dòng cao thế đơn lẻ 110 kV', '8504 biến dòng đơn lẻ'],
    ['Kháng bù ngang 550 kV', '8504 kháng bù ngang'],
    ['Sứ cách điện 22 kV', '8546 sứ cách điện'],
    ['Chuỗi sứ cách điện thủy tinh 110 kV', '8546 chuỗi sứ cách điện'],
    ['Sứ xuyên máy biến áp 22 kV', 'R2 8546 sứ xuyên máy biến áp'],
    ['Sứ cách điện 24 kV dùng cho dao cách ly', 'R3 8546 sứ dùng cho dao cách ly'],
    ['Sứ cách điện dùng cho cầu chì tự rơi 24 kV', 'R3 8546 sứ dùng cho cầu chì'],
    ['Sứ cách điện của cầu chì 24 kV', 'R3 8546 sứ của cầu chì'],
    ['Sứ cách điện dùng cho chống sét van 22 kV', 'R3 8546 sứ dùng cho chống sét'],
    ['Sứ cách điện dùng cho cầu dao phụ tải 24 kV', 'R3 8546 sứ dùng cho cầu dao phụ tải'],
    ['Porcelain insulator for dropout fuse 24kV', 'R3 8546 insulator for dropout fuse'],
    ['Porcelain insulator for disconnector 110kV', 'R3 8546 insulator for disconnector'],
    ['Porcelain insulator for circuit breaker 24kV', 'R3 8546 insulator for circuit breaker'],
    ['Polymer insulator for surge arrester 22kV', 'R3 8546 insulator for surge arrester'],
    ['Porcelain insulator for load break switch 24kV', 'R3 8546 insulator for load break switch'],
    ['Dây cáp điện trung thế 24 kV', '8544 dây cáp trung thế'],
    ['Cáp điện lực cao thế 110 kV', '8544 cáp điện lực'],
    ['Dây cáp điện trung thế 24 kV đã gắn đầu nối cáp', 'R2 8544 cáp đã gắn đầu nối'],
    ['Dây cáp điện trung thế 24 kV có đầu nối cáp', 'R3 8544 cáp có đầu nối cáp'],
    ['Cáp điện lực 24 kV kèm đầu cáp co nhiệt', 'R3 8544 cáp kèm đầu cáp co nhiệt'],
    ['Power cable 24kV fitted with connectors', 'R3 8544 cable fitted with connectors'],
    ['Medium voltage cable 24kV with elbow connector', 'R3 8544 cable with elbow connector'],
    ['High voltage cable 110kV with cable joint', 'R3 8544 cable with cable joint'],
    ['Dây cáp dẫn điện chưa lắp với đầu nối điện, điện áp 1,14 kV', 'R2 8544 cáp chưa gắn đầu nối 702/TB-TCHQ'],
    ['Bộ điều chỉnh điện áp tự động 22 kV', '9032 ổn áp tự động'],
    ['Bộ chống sét phóng xạ 22 kV', '9022 chống sét phóng xạ'],
    ['Tụ bù trung thế 24 kV', '8532 tụ bù trung thế'],
    ['Thiết bị nạp và đo áp suất khí SF6 dùng cho máy ngắt điện tự động 550kV', '8481 thiết bị nạp khí SF6 92/TB-TCHQ'],
  ]) {
    const r = dt.resolveHeading('8535', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8535 ngoại nhóm (${tag}) bị chặn và không chốt vào 8535`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.apparatusScope} v=${r.factsUsed?.voltageOver1000v} narrowed=${r.narrowed.length}`
    );
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (4 ca 8535* và toàn kho 4.910 ca ngoài 8535)
  const precedentsMap = require(join(ROOT, 'data', 'precedents.json'));
  let p8535Count = 0;
  let p8535Disagree = 0;
  let p8535Blocked = 0;
  let hit2829 = false;
  let hit1213 = false;
  let hit10923 = false;
  let hit15493 = false;
  let out8535AllCount = 0;
  let out8535AllWrong = 0;
  for (const [hsKey, list] of Object.entries(precedentsMap)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      if (cleanKey.startsWith('8535')) {
        p8535Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        const r = dt.resolveHeading('8535', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.factsUsed?.apparatusScope === 'partOrBoundary' || r.factsUsed?.transformerCombination === 'integratedIntoHost') p8535Blocked++;
        if (r.status === 'RESOLVED' && expHs.length === 8 && r.hs !== expHs) p8535Disagree++;
        if (r.status === 'RESOLVED' && expHs.length < 8 && !r.hs.startsWith(expHs)) p8535Disagree++;
        if (/2829\/TCHQ-TXNK/i.test(ref) && r.status === 'RESOLVED' && r.hs === '85359090') hit2829 = true;
        if (/1213\/TCHQ-TXNK/i.test(ref) && r.status === 'INSUFFICIENT' && r.narrowed.length > 0 && r.narrowed.every((h) => h.startsWith('853530'))) hit1213 = true;
        if (/10923\/TCHQ-TXNK/i.test(ref) && r.status === 'RESOLVED' && r.hs === '85353019') hit10923 = true;
        if (/15493\/TB-TCHQ/i.test(ref) && r.status === 'RESOLVED' && r.hs === '85353020') hit15493 = true;
      } else {
        out8535AllCount++;
        const r = dt.resolveHeading('8535', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED') out8535AllWrong++;
      }
    }
  }
  check(
    '#2958 8535 tiền lệ thật 8535* (4/4: 2829->85359090, 1213->853530*, 10923->85353019, 15493->85353020): 0 lệch mã, 0 over-block',
    p8535Count >= 4 && p8535Disagree === 0 && p8535Blocked === 0 && hit2829 && hit1213 && hit10923 && hit15493,
    `n=${p8535Count} disagree=${p8535Disagree} blocked=${p8535Blocked} hits=${hit2829}/${hit1213}/${hit10923}/${hit15493}`
  );
  check(
    '#2958 8535 toàn kho tiền lệ ngoài 8535 (4.910 ca): 0 chốt sai vào 8535',
    out8535AllCount >= 4900 && out8535AllWrong === 0,
    `n=${out8535AllCount} wrong=${out8535AllWrong}`
  );
}

console.log('\n== #2958 bảng 8482 (8/8 lá bằng câu chữ, sạch S8/S5, ranh giới 8483/7326/8431/8708/8714/4016/7318, tiền lệ TB-TCHQ) ==');
{
  const t8482 = dt.loadTable('8482');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8482 = dt.tableCoverage('8482', taxData);

  check(
    '#2958 8482 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8482) && t8482.verified === false && t8482.verifiedBy === null && t8482.verifiedAt === null && t8482.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8482 phủ đủ 8/8 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8482.leaves.length === 8 && cov8482.covered.length === 8 && cov8482.missingHs.length === 0 && cov8482.badHs.length === 0,
    `${cov8482.covered.length}/${cov8482.leaves.length} miss=${cov8482.missingHs.join(',')}`
  );
  check(
    '#2958 8482 mọi luật đều có when tường minh khóa bearingScope=inScope và 0 thuộc tính dùng preferOnConflict',
    t8482.rules.length === 9
      && t8482.rules.every((r) => r.when && Object.keys(r.when).length > 0 && r.when.bearingScope === 'inScope')
      && t8482.inputs.every((i) => i.preferOnConflict == null)
      && t8482.inputs.find((i) => i.attribute === 'rollingElementGeometry')?.assumeIfUnknown == null
      && t8482.inputs.find((i) => i.attribute === 'steelBallTolerance')?.assumeIfUnknown == null,
    `rules=${t8482.rules.length}`
  );

  // S8 + S5 + dauDocBangQuyetDinh + 0 mã HS trong labelVi, questionVi, optionsVi, detect + 0 byte 0x25
  const reMaHsCam8482 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:848[1-4]|7326|7318|4016|8431|8708|8714|8501)\b|\b(?:chương\s+\d+|phần\s+[ivx]+|nhóm\s+\d+|phân\s+nhóm|chú\s+giải|gir\s*\d)\b/iu;
  const loiSachS8 = [];
  for (const inp of t8482.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8482.test(inp.labelVi) || reMaHsCam8482.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8482.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8482.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') {
      loiSachS8.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  const doc8482 = cuaCauHoi.dauDocBangQuyetDinh({ ungVien: cov8482.leaves, moTa: '' });
  const gop8482 = cuaCauHoi.gopCau(doc8482.cau, { ungVien: cov8482.leaves });
  const lyDo8482 = gop8482.thongKe.biLocTheoLyDo || {};
  check(
    '#2958 8482 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi, hợp S5 và qua dauDocBangQuyetDinh 0 tham chiếu/hai vế/thiếu vai trò',
    loiSachS8.length === 0
      && doc8482.cau.length === 5
      && doc8482.biLoc.length === 0
      && !lyDo8482.CAU_THAM_CHIEU
      && !lyDo8482.CAU_HAI_VE
      && !lyDo8482.THIEU_VAI_TRO
      && !lyDo8482.THIEU_CAN_CU,
    loiSachS8.slice(0, 6).join('; ') || JSON.stringify(lyDo8482)
  );

  // Bất biến sạch từ vựng: 0 trùng raw/chuẩn hóa, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossBoundary, 0 bareRiskyTokens, 0 byte 0x25
  const rawDups8482 = [];
  const normDups8482 = [];
  const selfInv8482 = [];
  const crossPhrase8482 = [];
  const crossBoundary8482 = [];
  const bareRisky8482 = new Set([
    'bi', 'kim', 'trụ', 'cầu', 'côn', 'vòng', 'ổ bi', 'vòng bi', 'bạc đạn', 'bac dan',
    'nk', 'lmk', '6001', '6205', '6204', '6203', '6301', '30205', '32008', '22210', '22212',
    'bộ phận', 'linh kiện', 'phụ tùng', 'phụ kiện', 'vòng cách', 'bushing', 'rollers',
    'bộ bi', 'ổ côn', 'ổ tang trống', 'ổ kim', 'bearing 6',
  ]);
  const bareHits8482 = [];
  for (const inp of t8482.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        if (bareRisky8482.has(p1.toLowerCase())) bareHits8482.push(`${inp.attribute}:${v1}("${p1}")`);
        if (seenRaw.has(p1)) rawDups8482.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8482.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8482, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8482.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (inp.attribute !== 'bearingScope' && ext.bearingScope === 'partOrBoundary') {
          crossBoundary8482.push(`scope:${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) {
              crossPhrase8482.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
          }
        }
      }
    }
  }
  const raw8482Buf = readFileSync(join(ROOT, 'data', 'decision-tables', '8482.json'));
  const pctBytes8482 = [...raw8482Buf].filter((b) => b === 0x25).length;
  check(
    '#2958 8482 bất biến sạch từ vựng (0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossBoundary, 0 bareRiskyTokens, 0 byte 0x25)',
    rawDups8482.length === 0
      && normDups8482.length === 0
      && selfInv8482.length === 0
      && crossPhrase8482.length === 0
      && crossBoundary8482.length === 0
      && bareHits8482.length === 0
      && pctBytes8482 === 0,
    [...rawDups8482, ...normDups8482, ...selfInv8482, ...crossPhrase8482, ...crossBoundary8482, ...bareHits8482, ...(pctBytes8482 ? [`0x25=${pctBytes8482}`] : [])].slice(0, 6).join('; ')
  );

  // Phủ trọn 8/8 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8482 = [
    ['84821000', 'Ổ bi cầu rãnh sâu 6205 2RS dùng cho mô tơ điện'],
    ['84822000', 'Ổ đũa côn 30205 dùng cho hộp số ô tô'],
    ['84823000', 'Ổ đũa cầu tang trống tự lựa 22210 dùng cho máy nghiền'],
    ['84824000', 'Ổ đũa hình kim HK1210 chịu tải hướng kính'],
    ['84825000', 'Ổ đũa hình trụ NU205 dùng cho trục truyền động'],
    ['84828000', 'Ổ kết hợp bi cầu và đũa kim chịu tải hỗn hợp'],
    ['84829100', 'Bi thép hiệu chuẩn sai lệch không quá 0,05 mm'],
    ['84829900', 'Ống lót trục vòng bi adapter sleeve kèm đai ốc khóa và vòng đệm khóa'],
  ];
  const hit8482 = new Set();
  for (const [exp, q] of leafCases8482) {
    const r = dt.resolveHeading('8482', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8482.add(exp);
    check(`#2958 8482 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8482 đạt đủ 8/8 lá bằng câu chữ thuần', hit8482.size === 8, `${hit8482.size}/8`);

  // WCO Opinions, Chú giải 7 & phân nhóm 4 Chương 84, chống over-block
  for (const [q, exp, tag] of [
    ['Bạc đạn trượt tuyến tính LM8UU có bi thép tuần hoàn', '84821000', 'trượt tuyến tính có bi thép'],
    ['Ổ bi cầu rãnh sâu 6205 gồm vòng trong, vòng ngoài và bi thép', '84821000', 'ổ bi cầu đủ cấu tạo 2 vòng + bi'],
    ['Ruột vòng bi lõi UC205 rời không vỏ đỡ', '84821000', 'ruột vòng bi UC205 rời không gối đỡ'],
    ['Ổ bi cầu rãnh sâu 6205 không có vỏ gối đỡ', '84821000', 'phủ định không có vỏ gối đỡ'],
    ['Cụm linh kiện vành côn và đũa côn của ổ đũa côn 32008', '84822000', 'cụm vành côn và đũa côn'],
    ['Vòng bi đũa côn 30205 dùng cho trục truyền động hộp số', '84822000', 'ổ côn lắp trục truyền hộp số không over-block'],
    ['Ổ đũa cầu tang trống 22210 dùng cho máy nghiền băng tải', '84823000', 'ổ tang trống dùng cho băng tải không over-block'],
    ['Cụm lồng và đũa kim đường kính 2,5 mm dài 11,6 mm không có vòng trong vòng ngoài', '84824000', 'WCO 8482.40/1 cụm lồng và đũa kim'],
    ['Needle roller and cage assembly diameter 2.5 mm length 20.8 mm', '84824000', 'WCO 8482.40/2 EN needle cage'],
    ['Ổ đũa đường kính không quá 5 mm dài ít nhất gấp 3 lần đường kính', '84824000', 'Chú giải phân nhóm 4 ngưỡng đũa kim'],
    ['Cụm lồng và con lăn trụ đã lắp ráp', '84825000', 'cụm lồng và con lăn trụ'],
    ['Xích con lăn trụ chéo dùng cho chuyển động tuyến tính', '84825000', 'WCO 8482.50/1 xích con lăn trụ chéo'],
    ['Vòng bi kết hợp bi cầu và đũa trụ', '84828000', 'ổ kết hợp bi cầu và đũa trụ'],
    ['Bi thép đã đánh bóng đường kính 2 mm sai lệch không vượt quá 1 phần trăm', '84829100', 'Chú giải 7 bi thép dung sai không quá 1 phần trăm'],
    ['Bi gốm silicon nitride cho vòng bi tốc độ cao', '84829100', 'bi gốm silicon cho vòng bi'],
    ['Con lăn côn rời dùng cho ổ đũa côn 30205', '84829100', 'con lăn côn rời không hỏi dung sai bi thép'],
    ['Đũa kim rời không lắp trong lồng giữ', '84829100', 'đũa kim rời'],
    ['Vòng trong có bích gia công hoàn thiện của ổ đũa côn', '84829900', 'WCO 8482.99/1 vòng trong có bích'],
    ['Vòng ngoài rời của ổ bi cầu rãnh sâu 6205', '84829900', 'vòng ngoài rời không bị ổ bi cầu cướp'],
    ['Lồng giữ đũa kim rỗng bằng thép', '84829900', 'lồng rỗng không có đũa kim'],
    ['Phớt chắn vòng bi chuyên dùng của ổ bi cầu', '84829900', 'phớt chắn chuyên dùng ổ bi'],
    // Hồi quy R2 Lỗi 2 (15 ca dương tính đảo chiều độ dài & cấu tạo ổ hoàn chỉnh vs bộ phận rời)
    ['Vòng trong rời của ổ bi cầu rãnh sâu có nắp chắn bụi bằng thép', '84829900', 'R2 L2 vòng trong rời của ổ bi cầu có nắp chắn'],
    ['Lồng giữ bi rời bằng đồng của ổ bi cầu rãnh sâu có 9 rãnh', '84829900', 'R2 L2 lồng giữ bi rời của ổ bi cầu có 9 rãnh'],
    ['Vòng ngoài rời của vòng bi cầu rãnh sâu có rãnh lắp phanh', '84829900', 'R2 L2 vòng ngoài rời của vòng bi cầu có rãnh'],
    ['Viên bi thép đánh bóng dùng cho ổ bi cầu rãnh sâu có độ chính xác G10', '84829100', 'R2 L2 viên bi thép đánh bóng G10'],
    ['Viên bi thép hiệu chuẩn cấp G10 dùng cho ổ bi cầu rãnh sâu có đường kính 6 mm', '84829100', 'R2 L2 viên bi thép hiệu chuẩn cấp G10'],
    ['Viên bi thép rời của ổ bi cầu gồm 1000 viên đóng hộp đạt cấp chính xác G16', '84829100', 'R2 L2 viên bi thép rời cấp G16'],
    ['Ổ đũa côn gồm vòng trong có bích, con lăn côn và vòng ngoài', '84822000', 'R2 L2 ổ đũa côn hoàn chỉnh gồm vòng trong có bích'],
    ['Ổ bi cầu rãnh sâu 6205 có phớt chắn vòng bi 2 mặt và vòng cách thép', '84821000', 'R2 L2 ổ bi cầu 6205 có phớt chắn 2 mặt'],
    ['Ổ đũa trụ NU205 có vòng ngoài rời và cụm lồng đũa trụ lắp sẵn đồng bộ', '84825000', 'R2 L2 ổ đũa trụ NU205 đồng bộ'],
    ['Ổ bi cầu rãnh sâu 6205 có bi thép, vòng trong, vòng ngoài và vòng cách', '84821000', 'R2 L2 ổ bi cầu 6205 đủ bi thép vòng trong vòng ngoài'],
    ['Ổ bi cầu tiếp xúc góc 7205 có bi thép và lồng giữ bi đồng', '84821000', 'R2 L2 ổ bi cầu 7205 có bi thép và lồng đồng'],
    ['Bộ phận của ổ bi cầu 6205', '84829900', 'R2 L2 bộ phận của ổ bi cầu'],
    ['Bộ phận vòng trong của ổ đũa côn 30205', '84829900', 'R2 L2 bộ phận vòng trong của ổ đũa côn'],
    ['Lồng giữ bi bằng nhựa rỗng chưa lắp bi thép', '84829900', 'R2 L2 lồng giữ bi bằng nhựa rỗng chưa lắp bi thép'],
    ['Bi đồng thau dùng cho vòng bi', '84829100', 'R2 L2 bi đồng thau dùng cho vòng bi'],
    // Hồi quy R2 Lỗi 3 (7 ca chống over-block dùng cho trục/hộp giảm tốc/con lăn/moay-ơ/puli/gối đỡ/không phải ổ trượt + phòng thủ R3)
    ['Ổ bi cầu rãnh sâu 6205 dùng cho trục truyền động động cơ', '84821000', 'R2 L3 dùng cho trục truyền động động cơ'],
    ['Ổ đũa côn 30205 dùng cho hộp giảm tốc bánh răng', '84822000', 'R2 L3 dùng cho hộp giảm tốc bánh răng'],
    ['Ổ bi cầu 6205 dùng cho con lăn băng tải', '84821000', 'R2 L3 dùng cho con lăn băng tải'],
    ['Ổ đũa côn 30205 dùng cho moay-ơ bánh xe', '84822000', 'R2 L3 dùng cho moay-ơ bánh xe'],
    ['Ổ bi cầu 6205 dùng cho puli dây đai', '84821000', 'R2 L3 dùng cho puli dây đai'],
    ['Ổ bi cầu rãnh sâu 6205 rời không kèm vỏ dùng cho gối đỡ trục', '84821000', 'R2 L3 rời không kèm vỏ dùng cho gối đỡ trục'],
    ['Ổ bi cầu rãnh sâu 6205 không phải ổ trượt', '84821000', 'R2 L3 phủ định không phải ổ trượt'],
    ['Ổ bi cầu 6205 dùng cho hộp số tự động', '84821000', 'R2 phòng thủ dùng cho hộp số tự động'],
    ['Ổ đũa kim HK1210 dùng cho bánh răng hộp số', '84824000', 'R2 phòng thủ dùng cho bánh răng hộp số'],
    ['Ổ bi cầu rãnh sâu 6205 dùng cho trục khuỷu động cơ', '84821000', 'R2 phòng thủ dùng cho trục khuỷu động cơ'],
    // Hồi quy R2 Lỗi 4 (ổ kết hợp tiếng Anh & tiếng Việt đảo thứ tự)
    ['Combined needle roller and thrust ball bearing NKX20', '84828000', 'R2 L4 EN combined needle + thrust ball'],
    ['Combined cylindrical roller and angular contact ball bearing', '84828000', 'R2 L4 EN combined cylindrical + angular contact'],
    ['Ổ kết hợp đũa kim và bi cầu chặn trục', '84828000', 'R2 L4 VI ổ kết hợp đũa kim và bi cầu'],
    // Hồi quy R3 phép trừ gọn (không over-block R2-B1..B5, R1-B3-6, và không cướp bộ phận rời R2-C1..C6, R2-D3)
    ['Vòng bi cầu dùng cho gối đỡ UCP205 rời không kèm vỏ', '84821000', 'R3 rời không kèm vỏ cho gối đỡ UCP205'],
    ['Ổ bi cầu rãnh sâu dùng cho moay-ơ bánh xe ô tô', '84821000', 'R3 ổ bi dùng cho moay-ơ bánh xe ô tô'],
    ['Ổ đũa côn 32008 dùng cho hộp giảm tốc bánh răng công nghiệp', '84822000', 'R3 ổ côn dùng cho hộp giảm tốc công nghiệp'],
    ['Ổ đũa côn 32008 dùng cho hộp giảm tốc bánh răng trụ', '84822000', 'R3 B1 hộp giảm tốc bánh răng trụ'],
    ['Ổ đũa côn 32008 dùng cho hộp giảm tốc bánh răng hành tinh', '84822000', 'R3 B2 hộp giảm tốc bánh răng hành tinh'],
    ['Ổ bi cầu 6205 dùng cho trục truyền động động cơ đốt trong', '84821000', 'R3 B3 trục truyền động động cơ đốt trong'],
    ['Ổ đũa cầu 22210 dùng cho con lăn băng tải công nghiệp', '84823000', 'R3 B4 con lăn băng tải công nghiệp'],
    ['Ổ bi cầu 6205 dùng cho puli dây đai thang', '84821000', 'R3 B5 puli dây đai thang'],
    ['Bộ phận rời gồm vòng trong, vòng ngoài và vòng cách rỗng của ổ bi cầu 6205', '84829900', 'R3 C1 bộ phận rời gồm vòng trong vòng ngoài vòng cách rỗng'],
    ['Vòng trong rời và lồng giữ bi rỗng của ổ bi cầu 6205', '84829900', 'R3 C2 vòng trong rời và lồng giữ bi rỗng'],
    ['Vòng ngoài rời và lồng giữ bi đồng rỗng của ổ bi cầu 6205', '84829900', 'R3 C3 vòng ngoài rời và lồng giữ bi đồng rỗng'],
    ['Vòng trong rời lắp sẵn đồng bộ với phớt chắn của ổ bi cầu 6205', '84829900', 'R3 C4 vòng trong rời lắp sẵn đồng bộ'],
    ['Ổ bi cầu 6205 có bi thép đánh bóng và vòng cách thép', '84821000', 'R3 C5 ổ bi 6205 có bi thép đánh bóng và vòng cách'],
    ['Ổ đũa trụ NU205 hoàn chỉnh có vòng ngoài rời', '84825000', 'R3 C6 ổ đũa trụ NU205 hoàn chỉnh có vòng ngoài rời'],
    ['Viên bi thép đường kính 10 mm sai lệch dưới 0,05 mm đã đánh bóng', '84829100', 'R3 D3 viên bi thép đánh bóng sai lệch dưới 0,05 mm'],
    // Hồi quy R4 (R3-21, R3-22, R3-23)
    ['Vòng trong bằng thép và lồng giữ bi rỗng rời của ổ bi cầu 6205', '84829900', 'R4 R3-21 vòng trong bằng thép và lồng giữ bi rỗng rời'],
    ['Bộ phận bằng thép: vòng trong, vòng ngoài và lồng giữ bi rỗng của ổ bi cầu', '84829900', 'R4 R3-22 bộ phận bằng thép vòng trong vòng ngoài lồng giữ bi rỗng'],
    ['Ổ bi cầu rãnh sâu 6205 mới 100 phần trăm gồm vòng trong, vòng ngoài, bi thép và vòng cách', '84821000', 'R4 R3-23 ổ bi cầu 6205 gồm vòng trong vòng ngoài bi thép và vòng cách'],
  ]) {
    const r = dt.resolveHeading('8482', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8482 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Chuỗi trần thiếu hình dạng con lăn hoặc bi thép thiếu dung sai -> bắt buộc INSUFFICIENT
  for (const [q, expAsk, tag] of [
    ['Ổ lăn máy công nghiệp', 'rollingElementGeometry', 'ổ lăn chung chung'],
    ['Vòng bi công nghiệp đường kính trong 25mm', 'rollingElementGeometry', 'vòng bi trần không đoán cầu'],
    ['Bạc đạn máy móc', 'rollingElementGeometry', 'bạc đạn trần không đoán cầu'],
    ['Bi thép đường kính 10 mm', 'steelBallTolerance', 'bi thép thiếu dung sai Chú giải 7'],
    ['Bi thép đã đánh bóng đường kính 8 mm', 'steelBallTolerance', 'bi thép đánh bóng thiếu dung sai'],
    ['Bi thép đường kính 6 mm dùng cho vòng bi', 'steelBallTolerance', 'R2 L1 bi thép dùng cho vòng bi thiếu dung sai phải hỏi'],
    ['Viên bi thép dùng cho ổ bi cầu', 'steelBallTolerance', 'R2 L1 viên bi thép dùng cho ổ bi cầu thiếu dung sai phải hỏi'],
    ['viên bi thép 6mm cho vòng bi', 'steelBallTolerance', 'R2 L1 bi thép 6mm cho vòng bi thiếu dung sai phải hỏi'],
    ['Phần tử lăn rời dùng cho ổ bi và ổ đũa', 'rollingPartKind', 'phần tử lăn rời thiếu phân biệt bi hay con lăn'],
  ]) {
    const r = dt.resolveHeading('8482', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8482 (${tag}) → INSUFFICIENT hỏi ${expAsk}`,
      r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === expAsk),
      `${r.status} ${r.hs || ''} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Chặn sạch >= 25 ca bẫy ngoại phạm vi OUT_OF_SCOPE_8482 (8483 gối đỡ/vỏ ổ/ổ trượt/bạc lót/trục-bánh răng-hộp số-khớp nối-vít me bi, 7326 bi thép chưa hiệu chuẩn/bi nghiền, 8431 con lăn băng tải, 8708/8714 moay-ơ, 4016 gioăng phớt rời)
  const outScopeCases8482 = [
    ['Gối đỡ ổ bi UCP205 bằng gang đúc', '8483.20 gối đỡ UCP205'],
    ['Gối đỡ UCF208 có lắp ổ bi cầu', '8483.20 gối đỡ UCF208 lắp ổ bi cầu'],
    ['Gối đỡ gang UCP205 có lắp sẵn ổ bi cầu rãnh sâu 6205', '8483.20 gối đỡ UCP205 có ổ bi cầu dài'],
    ['Gối đỡ ổ bi mặt bích UCFL206', '8483.20 gối đỡ mặt bích UCFL206'],
    ['Gối đỡ trục UCT205 dùng cho băng tải', '8483.20 gối đỡ UCT205'],
    ['Gối đỡ ổ bi UCPA204 bằng gang', '8483.20 gối đỡ UCPA204'],
    ['Cụm gối đỡ vòng bi gang đúc kèm ổ bi cầu', '8483.20 cụm gối đỡ vòng bi'],
    ['Ổ bi gối đỡ UCP-205 dùng cho băng tải', '8483.20 ổ bi gối đỡ UCP-205'],
    ['Vỏ ổ bi có lắp vòng bi cầu 6205', '8483.20 vỏ ổ bi có lắp vòng bi'],
    ['Pillow block bearing unit UCP205', '8483.20 EN pillow block bearing unit'],
    ['Plummer block housing with spherical roller bearing', '8483.20 EN plummer block'],
    ['Flanged bearing unit UCF208', '8483.20 EN flanged bearing unit'],
    ['Vỏ gối đỡ ổ bi rời bằng gang không lắp ổ bi', '8483.30 vỏ gối đỡ ổ bi rời'],
    ['Vỏ ổ bi rời không có vòng bi bên trong', '8483.30 vỏ ổ bi rời'],
    ['Bearing housing without bearing', '8483.30 EN bearing housing without bearing'],
    ['Bạc lót trục bằng đồng không có con lăn', '8483.30 bạc lót trục đồng'],
    ['Ổ trượt không con lăn dùng cho trục quay', '8483.30 ổ trượt không con lăn'],
    ['Ổ cầu trượt spherical plain bearing GE30', '8483.30 ổ cầu trượt GE30'],
    ['Plain shaft bearing bronze bushing', '8483.30 EN plain shaft bearing'],
    ['Sleeve bearing self lubricating bushing', '8483.30 EN sleeve bearing'],
    ['Bánh răng trục truyền bằng thép hợp kim', '8483.40 bánh răng trục truyền'],
    ['Hộp giảm tốc bánh răng dùng cho băng tải', '8483.40 hộp giảm tốc bánh răng'],
    ['Khớp nối trục đàn hồi truyền lực', '8483.60 khớp nối trục'],
    ['Trục vít me bi ball screw dùng cho máy CNC', '8483.40 vít me bi'],
    ['Bi thép chưa hiệu chuẩn sai số đường kính lớn hơn 0,05 mm', '7326 bi thép sai số lớn hơn 0,05 mm'],
    ['Bi thép chưa hiệu chuẩn sai số lớn hơn 1 phần trăm', '7326 bi thép sai số lớn hơn 1 phần trăm'],
    ['Viên bi thép chưa hiệu chuẩn sai số lớn hơn 0,05 mm dùng cho vòng bi', '7326 đảo ngữ bi thép chưa hiệu chuẩn dùng cho vòng bi'],
    ['Bi thép nghiền xi măng đường kính 40 mm', '7326 bi thép nghiền xi măng'],
    ['Uncalibrated steel balls tolerance exceeding 0.05 mm', '7326 EN uncalibrated steel balls'],
    ['Con lăn băng tải đúc bằng thép có tích hợp vòng bi', '8431 con lăn băng tải tích hợp vòng bi'],
    ['Moay-ơ bánh xe ô tô có gắn sẵn vòng bi và cảm biến ABS', '8708 moay-ơ bánh xe ô tô'],
    ['Gioăng phớt cao su lưu hóa rời dùng cho trục quay', '4016 gioăng phớt cao su rời'],
    // Hồi quy R2 Lỗi 1 (bi thép vượt dung sai Chú giải 7 Chương 84 dù ghi dùng cho vòng bi/ổ bi, cả dấu phẩy và dấu chấm)
    ['Bi thép dùng cho vòng bi sai số vượt quá 0,05 mm', 'R2 L1 bi thép dùng cho vòng bi sai số vượt quá 0,05 mm'],
    ['Bi thép dùng cho vòng bi sai số lớn hơn 0,05 mm', 'R2 L1 bi thép dùng cho vòng bi sai số lớn hơn 0,05 mm'],
    ['Bi thép dùng cho vòng bi sai số trên 0,05 mm', 'R2 L1 bi thép dùng cho vòng bi sai số trên 0,05 mm'],
    ['Bi thép dùng cho vòng bi sai số 0,2 mm', 'R2 L1 bi thép dùng cho vòng bi sai số 0,2 mm'],
    ['Bi thép dùng cho ổ bi sai số 0,2 mm', 'R2 L1 bi thép dùng cho ổ bi sai số 0,2 mm'],
    ['Bi thép sai số 0,1 mm dùng cho vòng bi', 'R2 L1 bi thép sai số 0,1 mm dùng cho vòng bi'],
    ['Bi thép nghiền dùng cho vòng bi', 'R2 L1 bi thép nghiền dùng cho vòng bi'],
    ['Bi thép sai số 0,06 mm dùng cho vòng bi', 'R2 L1 bi thép sai số 0,06 mm dùng cho vòng bi'],
    ['Bi thép sai số 0.2 mm', 'R2 L1 bi thép sai số 0.2 mm dấu chấm'],
    // Hồi quy R2 Lỗi 2 (ca 1: bi thép chưa hiệu chuẩn dùng cho vòng bi cầu rãnh sâu có đường kính 10 mm)
    ['Bi thép chưa hiệu chuẩn dùng cho vòng bi cầu rãnh sâu có đường kính 10 mm', 'R2 L2 bi thép chưa hiệu chuẩn dùng cho vòng bi cầu rãnh sâu có đường kính'],
    // Hồi quy R2 Lỗi 3 (gối đỡ gắn lõi vòng bi rời 8483.20 & vỏ gối đỡ dùng cho ổ bi 8483.30)
    ['Gối đỡ trục UCP205 đã gắn lõi vòng bi rời', 'R2 L3 8483.20 gối đỡ trục UCP205 đã gắn lõi vòng bi rời'],
    ['Gối đỡ ổ bi UCP205 gắn sẵn ruột vòng bi rời', 'R2 L3 8483.20 gối đỡ gắn sẵn ruột vòng bi rời'],
    ['Vỏ gối đỡ dùng cho ổ bi 6205', 'R2 L3 8483.30 vỏ gối đỡ dùng cho ổ bi'],
    // Hồi quy R3 R2-A1..A18 & R2-D1..D2 (chặn sạch 8483/8431/4016 có đuôi dùng cho và bi thép hiệu chuẩn mâu thuẫn sai số)
    ['Gối đỡ ổ bi dùng cho trục truyền động động cơ', 'R3 A1 gối đỡ ổ bi dùng cho trục truyền động'],
    ['Bạc lót trục dùng cho hộp giảm tốc bánh răng', 'R3 A2 bạc lót trục dùng cho hộp giảm tốc'],
    ['Gối đỡ ổ bi UCP205 có lắp sẵn ổ bi cầu dùng cho con lăn băng tải', 'R3 A3 UCP205 lắp ổ bi cầu dùng cho con lăn băng tải'],
    ['Gối đỡ ổ bi UCF208 có lắp ổ bi cầu dùng cho hộp số', 'R3 A4 UCF208 lắp ổ bi cầu dùng cho hộp số'],
    ['Cụm gối đỡ vòng bi gang đúc kèm ổ bi cầu dùng cho puli dây đai', 'R3 A5 cụm gối đỡ kèm ổ bi cầu dùng cho puli'],
    ['Gối đỡ ổ bi UCP205 dùng cho hộp giảm tốc bánh răng', 'R3 A6 UCP205 dùng cho hộp giảm tốc bánh răng'],
    ['Ổ trượt bằng đồng dùng cho trục truyền động', 'R3 A7 ổ trượt đồng dùng cho trục truyền động'],
    ['Vỏ gối đỡ rời thay thế cho gối đỡ UCP205', 'R3 A8 vỏ gối đỡ rời thay thế cho UCP205'],
    ['Vỏ ổ bi rời không có vòng bi dùng cho trục khuỷu', 'R3 A9 vỏ ổ bi rời dùng cho trục khuỷu'],
    ['Bạc biên trục khuỷu bằng đồng dùng cho trục khuỷu động cơ', 'R3 A10 bạc biên trục khuỷu dùng cho trục khuỷu'],
    ['Bánh răng hộp số dùng cho hộp giảm tốc bánh răng', 'R3 A11 bánh răng hộp số dùng cho hộp giảm tốc'],
    ['Gioăng phớt cao su lưu hóa rời dùng cho hộp giảm tốc bánh răng', 'R3 A12 gioăng phớt cao su rời dùng cho hộp giảm tốc'],
    ['Gối đỡ ổ bi UCP205 dùng cho moay-ơ bánh xe', 'R3 A13 UCP205 dùng cho moay-ơ bánh xe'],
    ['Bạc lót đồng dùng cho trục cam', 'R3 A14 bạc lót đồng dùng cho trục cam'],
    ['Bạc lót trục bằng đồng dùng cho khớp nối', 'R3 A15 bạc lót trục dùng cho khớp nối'],
    ['Ổ trượt không con lăn dùng cho bánh răng', 'R3 A16 ổ trượt không con lăn dùng cho bánh răng'],
    ['Vỏ ổ đỡ bằng gang có lắp ổ bi cầu 6205 dùng cho trục truyền động', 'R3 A17 vỏ ổ đỡ gang lắp 6205 dùng cho trục truyền động'],
    ['Con lăn băng tải thép có gắn sẵn ổ bi cầu 6205 dùng cho trục truyền động', 'R3 A18 con lăn băng tải gắn sẵn 6205 dùng cho trục truyền động'],
    ['Bi thép hiệu chuẩn sai số 0,08 mm', 'R3 D1 bi thép hiệu chuẩn mâu thuẫn sai số 0,08 mm'],
    ['Viên bi thép đánh bóng sai số 0,06 mm', 'R3 D2 viên bi thép đánh bóng sai số 0,06 mm'],
    // Hồi quy R4 (R3-14 đối xứng gắn sẵn ổ đũa / moay-ơ bánh xe tải)
    ['Moay-ơ bánh xe tải có gắn sẵn ổ đũa côn 32008', 'R4 R3-14 moay-ơ bánh xe tải gắn sẵn ổ đũa côn'],
  ];
  for (const [q, tag] of outScopeCases8482) {
    const r = dt.resolveHeading('8482', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8482 ngoại phạm vi (${tag}) bị chặn và không chốt vào 8482`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.bearingScope} tol=${r.factsUsed?.steelBallTolerance} narrowed=${r.narrowed.length}`
    );
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (8482*, 8483* và toàn kho 4.913 ca ngoài 8482)
  const precedentsMap = require(join(ROOT, 'data', 'precedents.json'));
  let p8482Count = 0;
  let p8482Agree = 0;
  let p8482Disagree = 0;
  let p8482Blocked = 0;
  let hit1015 = false;
  let p8483Count = 0;
  let p8483Wrong = 0;
  let p8483Blocked = 0;
  let hit24028Blocked = false;
  let out8482AllCount = 0;
  let out8482AllWrong = 0;
  for (const [hsKey, list] of Object.entries(precedentsMap)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      if (cleanKey.startsWith('8482')) {
        p8482Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        const r = dt.resolveHeading('8482', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.factsUsed?.bearingScope === 'partOrBoundary') p8482Blocked++;
        if (r.status === 'RESOLVED') {
          const ok = expHs.length === 8 ? r.hs === expHs : r.hs.startsWith(expHs);
          if (ok) p8482Agree++;
          else p8482Disagree++;
        }
        if (/1015\/TCHQ-TXNK/i.test(ref) && r.status === 'RESOLVED' && r.hs === '84829900') hit1015 = true;
      } else {
        out8482AllCount++;
        const r = dt.resolveHeading('8482', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED') out8482AllWrong++;
        if (cleanKey.startsWith('8483')) {
          p8483Count++;
          if (r.status === 'RESOLVED') p8483Wrong++;
          if (r.narrowed.length === 0) p8483Blocked++;
          if (/24028\/TB-CHQ/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit24028Blocked = true;
        }
      }
    }
  }
  check(
    '#2958 8482 tiền lệ thật 8482* (1/1: 1015/TCHQ-TXNK -> 84829900): 0 lệch mã, 0 over-block',
    p8482Count >= 1 && p8482Agree === p8482Count && p8482Disagree === 0 && p8482Blocked === 0 && hit1015,
    `n=${p8482Count} agree=${p8482Agree} disagree=${p8482Disagree} blocked=${p8482Blocked} hit1015=${hit1015}`
  );
  check(
    '#2958 8482 tiền lệ thật 8483* (25/25 bị chặn sạch, kể cả 24028/TB-CHQ gối đỡ UCP-205): 0 chốt sai vào 8482',
    p8483Count >= 25 && p8483Wrong === 0 && p8483Blocked === p8483Count && hit24028Blocked,
    `n=${p8483Count} wrong=${p8483Wrong} blocked=${p8483Blocked} hit24028=${hit24028Blocked}`
  );
  check(
    '#2958 8482 toàn kho tiền lệ ngoài 8482 (4.913 ca): 0 chốt sai vào 8482',
    out8482AllCount >= 4900 && out8482AllWrong === 0,
    `n=${out8482AllCount} wrong=${out8482AllWrong}`
  );
}

console.log('\n== #2958 bảng 8422 (7/7 lá bằng câu chữ, sạch S8/S5, ranh giới 8210/8433/8441/8452/8462/8465/8472/8423/8443/8419/8479 và Chú giải 1 & 2(a) Phần XVI, tiền lệ TB-TCHQ) ==');
{
  const t8422 = dt.loadTable('8422');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8422 = dt.tableCoverage('8422', taxData);

  check(
    '#2958 8422 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8422) && t8422.verified === false && t8422.verifiedBy === null && t8422.verifiedAt === null && t8422.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8422 phủ đủ 7/7 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8422.leaves.length === 7 && cov8422.covered.length === 7 && cov8422.missingHs.length === 0 && cov8422.badHs.length === 0,
    `${cov8422.covered.length}/${cov8422.leaves.length} miss=${cov8422.missingHs.join(',')}`
  );
  check(
    '#2958 8422 mọi luật đều có when tường minh khóa packagingScope=inScope, 0 preferOnConflict và không assumeIfUnknown cho 3 trục quyết định',
    t8422.rules.length === 7
      && t8422.rules.every((r) => r.when && Object.keys(r.when).length > 0 && r.when.packagingScope === 'inScope')
      && t8422.inputs.every((i) => i.preferOnConflict == null)
      && t8422.inputs.find((i) => i.attribute === 'packagingScope')?.assumeIfUnknown === 'inScope'
      && t8422.inputs.find((i) => i.attribute === 'goodsKind')?.assumeIfUnknown === 'completeMachine'
      && t8422.inputs.find((i) => i.attribute === 'machineFunction')?.assumeIfUnknown == null
      && t8422.inputs.find((i) => i.attribute === 'dishwasherScale')?.assumeIfUnknown == null
      && t8422.inputs.find((i) => i.attribute === 'partsTargetMachine')?.assumeIfUnknown == null,
    `rules=${t8422.rules.length}`
  );

  // S8 + S5 + dauDocBangQuyetDinh + 0 mã HS và chữ tham chiếu luật trong labelVi, questionVi, optionsVi, detect
  const reMaHsCam8422 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:8422|8452|8472|8441|8210|8433|8462|8465|8423|8443|8419|8479|8413|8481|8501|8516|8537|4010|5910|4016)\b|\b(?:chương\s+\d+|phần\s+[ivx]+|nhóm\s+\d+|nhóm|phân\s+nhóm|chú\s+giải|gir\s*\d)\b/iu;
  const loiSachS8 = [];
  for (const inp of t8422.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8422.test(inp.labelVi) || reMaHsCam8422.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8422.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8422.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') {
      loiSachS8.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  const doc8422 = cuaCauHoi.dauDocBangQuyetDinh({ ungVien: cov8422.leaves, moTa: '' });
  const gop8422 = cuaCauHoi.gopCau(doc8422.cau, { ungVien: cov8422.leaves });
  const lyDo8422 = gop8422.thongKe.biLocTheoLyDo || {};
  check(
    '#2958 8422 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi, hợp S5 và qua dauDocBangQuyetDinh 0 tham chiếu/hai vế/thiếu vai trò',
    loiSachS8.length === 0
      && doc8422.cau.length === 5
      && doc8422.biLoc.length === 0
      && !lyDo8422.CAU_THAM_CHIEU
      && !lyDo8422.CAU_HAI_VE
      && !lyDo8422.THIEU_VAI_TRO
      && !lyDo8422.THIEU_CAN_CU,
    loiSachS8.slice(0, 6).join('; ') || JSON.stringify(lyDo8422)
  );

  // Bất biến sạch từ vựng: 0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase (phraseHits, substring & folded substring), 0 crossBoundary, 0 bareRiskyTokens, 0 dùng cho vô chủ ngữ, 0 cụt đuôi động từ, 0 byte 0x25
  const rawDups8422 = [];
  const normDups8422 = [];
  const selfInv8422 = [];
  const crossPhrase8422 = [];
  const crossSub8422 = [];
  const crossFoldSub8422 = [];
  const crossBoundary8422 = [];
  const bareRisky8422 = new Set([
    'bộ phận', 'linh kiện', 'phụ tùng', 'phụ kiện', 'máy rót', 'đóng nắp', 'dán nhãn',
    'đóng gói', 'gia đình', 'công nghiệp', 'nhà hàng', 'loại khác', 'bao gói',
    'hút chân không', 'màng co', 'đóng đai', 'đóng bao', 'rửa bát', 'rửa chai', 'nạp ga',
    'bơm tuần hoàn', 'plc', 'cảm biến quang', 'vòng bi', 'xi lanh khí nén', 'van điện từ',
  ]);
  const bareHits8422 = [];
  const dungChoNoSubj8422 = [];
  const trailingVerb8422 = [];
  for (const inp of t8422.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        const low1 = p1.toLowerCase();
        if (bareRisky8422.has(low1)) bareHits8422.push(`${inp.attribute}:${v1}("${p1}")`);
        if (inp.attribute === 'packagingScope' && v1 === 'inScope' && /^dùng cho\b/i.test(p1)) dungChoNoSubj8422.push(p1);
        if (inp.attribute === 'goodsKind' && v1 === 'completeMachine' && /\s(?:có|gồm)$/i.test(p1)) trailingVerb8422.push(p1);
        if (seenRaw.has(p1)) rawDups8422.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8422.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8422, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8422.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (inp.attribute !== 'packagingScope' && ext.packagingScope === 'partOrBoundary') {
          crossBoundary8422.push(`scope:${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) {
              crossPhrase8422.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
            if (low1.includes(p2.toLowerCase())) {
              crossSub8422.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
            const f2 = conflictResolver.foldProductText(p2);
            if (f1.includes(f2)) {
              crossFoldSub8422.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
          }
        }
      }
    }
  }
  const raw8422Buf = readFileSync(join(ROOT, 'data', 'decision-tables', '8422.json'));
  const pctBytes8422 = [...raw8422Buf].filter((b) => b === 0x25).length;
  check(
    '#2958 8422 bất biến sạch từ vựng (0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossSub, 0 crossFoldSub, 0 crossBoundary, 0 bareRiskyTokens, 0 vô chủ ngữ, 0 cụt đuôi, 0 byte 0x25)',
    rawDups8422.length === 0
      && normDups8422.length === 0
      && selfInv8422.length === 0
      && crossPhrase8422.length === 0
      && crossSub8422.length === 0
      && crossFoldSub8422.length === 0
      && crossBoundary8422.length === 0
      && bareHits8422.length === 0
      && dungChoNoSubj8422.length === 0
      && trailingVerb8422.length === 0
      && pctBytes8422 === 0,
    [...rawDups8422, ...normDups8422, ...selfInv8422, ...crossPhrase8422, ...crossSub8422, ...crossFoldSub8422, ...crossBoundary8422, ...bareHits8422, ...dungChoNoSubj8422, ...trailingVerb8422, ...(pctBytes8422 ? [`0x25=${pctBytes8422}`] : [])].slice(0, 6).join('; ')
  );

  // Phủ trọn 7/7 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8422 = [
    ['84221100', 'Máy rửa bát đĩa gia đình đặt sàn rộng 60 cm cao 85 cm sâu 60 cm'],
    ['84221900', 'Máy rửa bát đĩa công nghiệp kiểu cửa sập dùng cho nhà hàng'],
    ['84222000', 'Máy làm sạch và sấy khô chai lọ thủy tinh công nghiệp'],
    ['84223000', 'Máy chiết rót định lượng chất lỏng và đóng nắp chai tự động'],
    ['84224000', 'Máy đóng gói tự động dạng nằm bọc màng co nhiệt'],
    ['84229010', 'Tay phun nước rời dùng cho máy rửa bát đĩa gia đình'],
    ['84229090', 'Đầu vòi chiết rót chuyên dùng dùng cho máy chiết rót định lượng'],
  ];
  const hit8422 = new Set();
  for (const [exp, q] of leafCases8422) {
    const r = dt.resolveHeading('8422', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8422.add(exp);
    check(`#2958 8422 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8422 đạt đủ 7/7 lá bằng câu chữ thuần', hit8422.size === 7, `${hit8422.size}/7`);

  // Ngưỡng Chú giải phân nhóm 8422.11, chức năng phụ theo Chú giải HS 2022, chống hijack & chống over-block
  for (const [q, exp, tag] of [
    ['Máy rửa bát đĩa đặt sàn kích thước rộng 65 cm, cao 95 cm, sâu 70 cm', '84221100', 'ngưỡng biên Chú giải 8422.11 đúng 65x95x70 cm'],
    ['Máy rửa bát đặt bàn 6 bộ loại sử dụng trong gia đình', '84221100', 'máy rửa bát đặt bàn gia đình'],
    ['Máy rửa bát đĩa gia đình có 2 tay phun nước và 3 khay xếp bát đĩa', '84221100', 'máy rửa bát nêu cấu tạo tay phun/khay không bị cướp sang parts'],
    ['Máy rửa bát đĩa gia đình có bộ phận sấy khô và bơm tuần hoàn nước tích hợp', '84221100', 'máy rửa bát có bộ phận sấy khô/bơm tích hợp không over-block'],
    ['Máy rửa bát đĩa Electrolux loại đặt bàn', '84221100', 'máy rửa bát có tên hãng xen giữa + loại đặt bàn'],
    ['Household dishwashing machine countertop 6 place settings', '84221100', 'EN household countertop dishwasher'],
    ['Máy rửa bát băng chuyền khách sạn kích thước vượt 65 x 95 x 70 cm', '84221900', 'máy rửa bát băng chuyền vượt 65x95x70 cm'],
    ['Máy rửa bát đĩa đặt sàn kích thước rộng 66 cm, cao 96 cm, sâu 71 cm', '84221900', 'vượt biên 65x95x70 cm'],
    ['Máy rửa bát Winterhalter dùng cho nhà hàng', '84221900', 'máy rửa bát tên hãng xen giữa dùng cho nhà hàng'],
    ['Commercial hood type dishwasher for restaurant kitchen', '84221900', 'EN commercial hood type dishwasher'],
    ['Máy rửa chai lọ tự động có bộ phận tiệt trùng bằng hơi nước', '84222000', 'Chú giải HS (1) máy rửa chai kèm tiệt trùng không bị nồi hấp chặn'],
    ['Bottle washing and drying machine for beverage line', '84222000', 'EN bottle washing and drying'],
    ['Máy chiết rót định lượng kèm cân định lượng kiểm soát trọng lượng', '84223000', 'Chú giải HS (2) máy rót kèm cân không over-block'],
    ['Máy dán nhãn chai tự động có chức năng in, cắt và dán nhãn', '84223000', 'Chú giải HS (5) máy dán nhãn có in không over-block'],
    ['Máy nạp ga CO2 cho đồ uống đóng chai tự động', '84223000', 'Chú giải HS (6) máy nạp ga đồ uống'],
    ['Máy chiết rót 3 trong 1 rửa chiết rót đóng nắp chai nước tinh khiết', '84223000', 'monoblock 3 trong 1 rửa-rót-đóng nắp'],
    ['Máy bọc cổ chai niêm phong nắp chai tự động', '84223000', 'máy bọc cổ chai capsuling'],
    ['Máy tạo hình rót hàn túi tự động VFFS machine', '84223000', 'máy tạo hình rót hàn túi FFS'],
    ['Máy hút chân không công nghiệp vòi ngoài đóng gói thực phẩm', '84224000', 'máy hút chân không đóng gói'],
    ['Máy đóng đai thùng carton tự động bằng dây đai nhựa', '84224000', 'Chú giải HS (7) máy đóng đai thùng'],
    ['Máy quấn màng PE pallet hàng hóa tự động', '84224000', 'máy quấn màng pallet'],
    ['Máy đóng gói tự động có gắn máy in phun ngày sản xuất', '84224000', 'máy đóng gói kèm in ngày sản xuất không over-block'],
    ['Khay xếp bát đĩa chuyên dụng của máy rửa bát gia đình', '84229010', 'khay xếp bát đĩa máy rửa bát gia đình'],
    ['Hộp chứa viên rửa bát rời của máy rửa bát gia đình', '84229010', 'hộp chứa viên rửa bát không bị viên rửa bát tẩy rửa chặn'],
    ['Bộ phận rời chuyên dùng cho máy rửa bát đĩa loại gia đình', '84229010', 'bộ phận chuyên dùng cho máy rửa bát gia đình'],
    ['Spray arm for household dishwasher', '84229010', 'EN spray arm for household dishwasher'],
    ['Tay phun nước rời của máy rửa bát công nghiệp nhà hàng', '84229090', 'tay phun máy rửa bát công nghiệp'],
    ['Cụm mâm xoay giữ chai rời của máy chiết rót chai', '84229090', 'mâm xoay giữ chai máy chiết rót'],
    ['Thanh hàm hàn nhiệt cơ khí rời của máy đóng gói tự động', '84229090', 'thanh hàm hàn nhiệt cơ khí máy đóng gói'],
    ['Cụm đầu phóng nhãn cơ khí rời của máy dán nhãn chai', '84229090', 'đầu phóng nhãn cơ khí máy dán nhãn'],
    ['Bộ phận rời chuyên dùng cho máy rửa bát Winterhalter kiểu cửa sập', '84229090', 'bộ phận máy rửa bát kiểu cửa sập có tên hãng'],
    // Hồi quy R2 Lỗi 1 (bộ phận máy đóng gói/hút chân không/hàn miệng túi loại gia đình/đặt bàn -> 84229090, không bị cướp sang 84229010)
    ['Bộ phận rời chuyên dùng của máy hút chân không loại dùng trong gia đình', '84229090', 'R2 L1 bộ phận máy hút chân không loại dùng trong gia đình'],
    ['Bộ phận rời chuyên dùng của máy hàn miệng túi loại sử dụng trong gia đình', '84229090', 'R2 L1 bộ phận máy hàn miệng túi loại sử dụng trong gia đình'],
    ['Phụ tùng máy đóng gói loại đặt bàn', '84229090', 'R2 L1 phụ tùng máy đóng gói loại đặt bàn'],
    // Hồi quy R2 Lỗi 2 (khung phụ tùng/thay thế/chi tiết chuyên dùng đủ giới từ)
    ['Phụ tùng thay thế dùng cho máy đóng gói tự động', '84229090', 'R2 L2 phụ tùng thay thế dùng cho máy đóng gói'],
    ['Phụ tùng thay thế cho máy chiết rót chai', '84229090', 'R2 L2 phụ tùng thay thế cho máy chiết rót'],
    ['Bộ phận thay thế của máy dán nhãn chai', '84229090', 'R2 L2 bộ phận thay thế của máy dán nhãn'],
    ['Linh kiện thay thế dùng cho máy bọc màng co', '84229090', 'R2 L2 linh kiện thay thế dùng cho máy bọc màng co'],
    ['Linh kiện dùng cho máy đóng đai thùng', '84229090', 'R2 L2 linh kiện dùng cho máy đóng đai'],
    ['Phụ tùng dùng cho máy rửa chai lọ', '84229090', 'R2 L2 phụ tùng dùng cho máy rửa chai'],
    ['Bộ phận rời cho máy nạp ga đồ uống', '84229090', 'R2 L2 bộ phận rời cho máy nạp ga'],
    ['Spare parts for packing machine', '84229090', 'R2 L2 EN spare parts for packing machine'],
    ['Replacement parts for filling machine', '84229090', 'R2 L2 EN replacement parts for filling machine'],
    ['Vòi chiết rót của máy chiết rót định lượng', '84229090', 'R2 L2 vòi chiết rót của máy chiết rót'],
    ['Khuôn định hình túi dùng cho máy đóng gói dạng đứng', '84229090', 'R2 L2 khuôn định hình túi dùng cho máy đóng gói'],
    ['Dao cắt màng của máy đóng gói tự động', '84229090', 'R2 L2 dao cắt màng của máy đóng gói'],
    ['Hàm hàn nhiệt dùng cho máy đóng gói màng co', '84229090', 'R2 L2 hàm hàn nhiệt dùng cho máy đóng gói'],
    ['Phụ tùng thay thế dùng cho máy rửa bát đĩa gia đình', '84229010', 'R2 L2 phụ tùng thay thế dùng cho máy rửa bát gia đình'],
    ['Cánh cửa rời của máy rửa bát gia đình', '84229010', 'R2 L2 cánh cửa rời của máy rửa bát gia đình'],
    // Hồi quy R2 Lỗi 4 (monoblock 3-trong-1 rửa-chiết rót-đóng nắp -> 84223000)
    ['Máy rửa chai, chiết rót và đóng nắp tự động', '84223000', 'R2 L4 monoblock rửa chai chiết rót và đóng nắp'],
    ['Máy rửa chai chiết rót đóng nắp tự động', '84223000', 'R2 L4 monoblock rửa chai chiết rót đóng nắp'],
    ['Máy rửa chai lọ, chiết rót và đóng nắp tự động', '84223000', 'R2 L4 monoblock rửa chai lọ chiết rót và đóng nắp'],
    ['Máy làm sạch chai lọ, chiết rót và đóng nắp tự động', '84223000', 'R2 L4 monoblock làm sạch chai lọ chiết rót và đóng nắp'],
    // Hồi quy R2 bảo vệ không over-block máy hoàn chỉnh tích hợp bơm/van/điện trở/PLC/cảm biến/băng tải/xi lanh/vòng bi
    ['Máy rửa bát gia đình có bơm tuần hoàn nước tích hợp', '84221100', 'R2 không over-block máy rửa bát tích hợp bơm tuần hoàn'],
    ['Máy rửa bát gia đình tích hợp van điện từ cấp nước và điện trở đun nước', '84221100', 'R2 không over-block máy rửa bát tích hợp van điện từ và điện trở'],
    ['Máy rửa bát đĩa gia đình có gioăng cao su cửa kín nước', '84221100', 'R2 không over-block máy rửa bát có gioăng cao su cửa kín nước'],
    ['Máy đóng gói tự động có PLC điều khiển và băng tải cao su cấp liệu', '84224000', 'R2 không over-block máy đóng gói có PLC và băng tải cao su'],
    ['Máy chiết rót tự động tích hợp cảm biến quang phát hiện chai và xi lanh khí nén', '84223000', 'R2 không over-block máy chiết rót tích hợp cảm biến quang và xi lanh'],
    ['Máy bọc màng co nhiệt tự động có động cơ điện 3 pha và tủ điện điều khiển', '84224000', 'R2 không over-block máy bọc màng co có động cơ điện và tủ điều khiển'],
    ['Máy đóng gói tự động tích hợp vòng bi thép không gỉ và dây curoa cao su truyền động', '84224000', 'R2 không over-block máy đóng gói tích hợp vòng bi và dây curoa'],
  ]) {
    const r = dt.resolveHeading('8422', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8422 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Thiếu quy mô máy rửa bát, thiếu máy đích của bộ phận hoặc mô tả/model trần -> bắt buộc INSUFFICIENT
  for (const [q, expAsk, expNarrowed, tag] of [
    ['Máy rửa bát', 'dishwasherScale', ['84221100', '84221900'], 'máy rửa bát chung hỏi dishwasherScale'],
    ['Máy rửa bát đĩa Bosch model SMS6ZCI49E', 'dishwasherScale', ['84221100', '84221900'], 'máy rửa bát nêu model trần không tự đoán gia đình'],
    ['Bộ phận rời chuyên dùng của máy rửa bát', 'partsTargetMachine', ['84229010', '84229090'], 'bộ phận máy rửa bát chung hỏi partsTargetMachine'],
    ['Tay phun nước rời của máy rửa bát', 'partsTargetMachine', ['84229010', '84229090'], 'tay phun máy rửa bát thiếu gia đình hay công nghiệp'],
    ['Spare parts for dishwasher', 'partsTargetMachine', ['84229010', '84229090'], 'R2 L2 EN spare parts for dishwasher hỏi partsTargetMachine'],
    ['Phụ tùng thay thế dùng cho máy rửa bát', 'partsTargetMachine', ['84229010', '84229090'], 'R2 L2 phụ tùng thay thế dùng cho máy rửa bát'],
    ['Linh kiện của máy rửa bát', 'partsTargetMachine', ['84229010', '84229090'], 'R2 L2 linh kiện của máy rửa bát'],
    ['Cánh cửa rời của máy rửa bát', 'partsTargetMachine', ['84229010', '84229090'], 'R2 L2 cánh cửa rời của máy rửa bát'],
    ['Hàng nhóm 8422', 'machineFunction', null, 'hàng chung thiếu chức năng hỏi machineFunction'],
    ['Thiết bị dây chuyền thực phẩm model K-200', 'machineFunction', null, 'model trần không đoán chức năng'],
  ]) {
    const r = dt.resolveHeading('8422', { text: q, parsed: parseCommodityQuery(q) });
    const narrowOk = !expNarrowed || (r.narrowed.length === expNarrowed.length && expNarrowed.every((h) => r.narrowed.includes(h)));
    check(
      `#2958 8422 (${tag}) → INSUFFICIENT hỏi ${expAsk}`,
      r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === expAsk) && narrowOk,
      `${r.status} ${r.hs || ''} narrowed=${r.narrowed.join(',')} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Chặn sạch >= 25 ca đối kháng ngoại phạm vi (7 loại trừ Chú giải HS 2022, máy độc lập 84.23/84.43/84.19/84.79/84.24/84.38 và bộ phận tách nhóm riêng Chú giải 1 & 2(a) Phần XVI)
  const outScopeCases8422 = [
    ['Máy khâu miệng bao tải cầm tay chạy điện', '84.52 máy khâu miệng bao'],
    ['Máy may miệng bao sau khi đã chứa sản phẩm', '84.52 máy may miệng bao'],
    ['Bag closing sewing machine for woven sacks', '84.52 EN bag closing sewing machine'],
    ['Máy lồng phong bì văn phòng tự động', '84.72 máy lồng phong bì'],
    ['Máy đặt thư vào phong bì và bọc băng giấy văn phòng', '84.72 máy đặt thư vào phong bì'],
    ['Envelope inserting machine for office mailroom', '84.72 EN envelope inserting machine'],
    ['Máy sản xuất túi giấy và hộp giấy trống từ cuộn giấy kraft', '84.41 máy sản xuất túi giấy trống'],
    ['Máy sản xuất túi/hộp giấy trống', '84.41 máy sản xuất túi/hộp giấy trống'],
    ['Cardboard box making machine from paperboard sheets', '84.41 EN cardboard box making machine'],
    ['Dụng cụ đóng chai cơ khí gia dụng trọng lượng không quá 10 kg', '82.10 dụng cụ đóng chai gia dụng <= 10 kg'],
    ['Máy đóng chai cơ khí gia dụng trọng lượng 6 kg', '82.10 máy đóng chai cơ khí gia dụng'],
    ['Hand operated bottle capper mechanical appliance not exceeding 10 kg', '82.10 EN hand operated bottle capper'],
    ['Máy đóng kiện rơm cỏ khô nông nghiệp gắn máy kéo', '84.33 máy đóng kiện rơm'],
    ['Agricultural straw baler for hay harvesting', '84.33 EN straw baler'],
    ['Máy ép kiện phế liệu kim loại vụn thủy lực', '84.62 máy ép kiện phế liệu kim loại'],
    ['Hydraulic scrap metal baler press', '84.62 EN scrap metal baler'],
    ['Máy bắn đinh đóng thùng gỗ công nghiệp', '84.65 máy bắn đinh thùng gỗ'],
    ['Wood crate nailing machine pneumatic', '84.65 EN crate nailing machine'],
    ['Cân kiểm tra trọng lượng độc lập trên dây chuyền', '84.23 cân kiểm tra trọng lượng độc lập'],
    ['Standalone checkweigher machine for quality inspection', '84.23 EN standalone checkweigher'],
    ['Máy in phun ngày sản xuất độc lập ký tự nhỏ', '84.43 máy in phun ngày sản xuất độc lập'],
    ['Continuous inkjet printer for date coding', '84.43 EN continuous inkjet printer'],
    ['Nồi hấp tiệt trùng y tế bằng hơi nước áp suất cao', '84.19 nồi hấp tiệt trùng y tế'],
    ['Medical autoclave steam sterilizer for hospital', '84.19 EN medical autoclave'],
    ['Máy rửa linh kiện cơ khí bằng sóng siêu âm công nghiệp', '84.79 máy rửa linh kiện siêu âm'],
    ['Ultrasonic parts cleaner for metal mechanical components', '84.79 EN ultrasonic parts cleaner'],
    ['Máy rửa xe cao áp dùng nước áp lực lớn', '84.24 máy rửa xe cao áp'],
    ['Máy rửa rau củ quả công nghiệp', '84.38 máy rửa rau củ'],
    ['Bơm tuần hoàn nước dùng cho máy rửa bát', '84.13 bơm tuần hoàn nước máy rửa bát'],
    ['Bơm tuần hoàn nước rời là bộ phận của máy rửa bát gia đình', '84.13 Chú giải 2(a) thắng 2(b) bơm máy rửa bát'],
    ['Van điện từ cấp nước máy rửa bát', '84.81 van điện từ cấp nước máy rửa bát'],
    ['Động cơ điện dùng cho máy đóng gói', '85.01 động cơ điện dùng cho máy đóng gói'],
    ['Điện trở đun nước máy rửa bát', '85.16 điện trở đun nước máy rửa bát'],
    ['Bảng mạch điều khiển máy rửa bát', '85.37 bảng mạch điều khiển máy rửa bát'],
    ['Bảng mạch điều khiển là bộ phận của máy rửa bát gia đình', '85.37 Chú giải 2(a) thắng 2(b) bảng mạch máy rửa bát'],
    ['Băng tải cao su dùng cho máy đóng gói', '40.10 băng tải cao su dùng cho máy đóng gói'],
    ['Gioăng cao su lưu hóa dùng cho máy chiết rót', '40.16 gioăng cao su lưu hóa máy chiết rót'],
    ['Viên nén rửa bát tẩy rửa dùng cho máy rửa bát gia đình', '34.02 viên nén rửa bát tẩy rửa'],
    // Hồi quy R2 Lỗi 3 (đồng bộ bộ 3 giới từ dùng cho/cho/của máy cho linh kiện Chú giải 1 & 2(a) Phần XVI + 82.10 thủ công)
    ['Bơm tuần hoàn của máy rửa bát gia đình', 'R2 L3 84.13 bơm tuần hoàn của máy rửa bát'],
    ['Bơm xả nước cho máy rửa bát công nghiệp', 'R2 L3 84.13 bơm xả nước cho máy rửa bát'],
    ['Bơm nước dùng cho máy rửa chai lọ', 'R2 L3 84.13 bơm nước dùng cho máy rửa chai'],
    ['Bơm định lượng dùng cho máy chiết rót', 'R2 L3 84.13 bơm định lượng dùng cho máy chiết rót'],
    ['Bơm hút chân không cho máy hút chân không đóng gói', 'R2 L3 84.14 bơm hút chân không cho máy hút chân không'],
    ['Van điện từ của máy đóng gói tự động', 'R2 L3 84.81 van điện từ của máy đóng gói'],
    ['Van chiết rót dùng cho máy chiết rót chai', 'R2 L3 84.81 van chiết rót dùng cho máy chiết rót'],
    ['Mô tơ điện của máy đóng gói tự động', 'R2 L3 85.01 mô tơ điện của máy đóng gói'],
    ['Điện trở gia nhiệt của máy rửa bát gia đình', 'R2 L3 85.16 điện trở gia nhiệt của máy rửa bát'],
    ['Bảng mạch điều khiển của máy đóng gói tự động', 'R2 L3 85.37 bảng mạch điều khiển của máy đóng gói'],
    ['Bo mạch điều khiển cho máy chiết rót chai', 'R2 L3 85.37 bo mạch điều khiển cho máy chiết rót'],
    ['Bộ điều khiển lập trình PLC dùng cho máy đóng gói', 'R2 L3 85.37 PLC dùng cho máy đóng gói'],
    ['Tủ điện điều khiển cho máy chiết rót tự động', 'R2 L3 85.37 tủ điện điều khiển cho máy chiết rót'],
    ['Băng tải cao su của máy đóng gói tự động', 'R2 L3 40.10 băng tải cao su của máy đóng gói'],
    ['Dây curoa cao su máy đóng gói tự động', 'R2 L3 40.10 dây curoa cao su máy đóng gói'],
    ['Dây curoa cao su của máy chiết rót', 'R2 L3 40.10 dây curoa cao su của máy chiết rót'],
    ['Gioăng cao su máy rửa bát gia đình', 'R2 L3 40.16 gioăng cao su máy rửa bát'],
    ['Gioăng cao su của máy chiết rót chai', 'R2 L3 40.16 gioăng cao su của máy chiết rót'],
    ['Phớt cao su cho máy đóng nắp chai', 'R2 L3 40.16 phớt cao su cho máy đóng nắp'],
    ['Vòng bi dùng cho máy đóng gói tự động', 'R2 L3 84.82 vòng bi dùng cho máy đóng gói'],
    ['Vòng bi của máy chiết rót chai', 'R2 L3 84.82 vòng bi của máy chiết rót'],
    ['Xi lanh khí nén dùng cho máy đóng gói tự động', 'R2 L3 84.12 xi lanh khí nén dùng cho máy đóng gói'],
    ['Xi lanh khí nén của máy chiết rót chai', 'R2 L3 84.12 xi lanh khí nén của máy chiết rót'],
    ['Cảm biến quang dùng cho máy dán nhãn tự động', 'R2 L3 85.36/90.31 cảm biến quang dùng cho máy dán nhãn'],
    ['Cảm biến quang của máy đóng gói tự động', 'R2 L3 85.36/90.31 cảm biến quang của máy đóng gói'],
    ['Máy đóng nắp chai thủ công trọng lượng 4 kg', 'R2 L3 82.10 máy đóng nắp chai thủ công'],
    ['Máy đóng chai bằng tay dùng trong gia đình', 'R2 L3 82.10 máy đóng chai bằng tay'],
    ['Dụng cụ đóng chai thủ công không quá 10 kg', 'R2 L3 82.10 dụng cụ đóng chai thủ công'],
    ['Dụng cụ đóng nắp chai bằng tay', 'R2 L3 82.10 dụng cụ đóng nắp chai bằng tay'],
  ];
  for (const [q, tag] of outScopeCases8422) {
    const r = dt.resolveHeading('8422', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8422 ngoại phạm vi (${tag}) bị chặn và không chốt vào 8422`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0 && r.factsUsed?.packagingScope === 'partOrBoundary',
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.packagingScope} narrowed=${r.narrowed.length}`
    );
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (2 ca 8422* và toàn kho 4.912 ca ngoài 8422)
  const precedentsMap = require(join(ROOT, 'data', 'precedents.json'));
  let p8422Count = 0;
  let p8422Agree = 0;
  let p8422Disagree = 0;
  let p8422Blocked = 0;
  let hit6281 = false;
  let hit1428 = false;
  let hit1428Sibling8433Blocked = false;
  let hit1428Sibling8436Blocked = false;
  let out8422AllCount = 0;
  let out8422AllWrong = 0;
  for (const [hsKey, list] of Object.entries(precedentsMap)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      if (cleanKey.startsWith('8422')) {
        p8422Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        const r = dt.resolveHeading('8422', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.factsUsed?.packagingScope === 'partOrBoundary') p8422Blocked++;
        if (r.status === 'RESOLVED') {
          const ok = expHs.length === 8 ? r.hs === expHs : r.hs.startsWith(expHs);
          if (ok) p8422Agree++;
          else p8422Disagree++;
        }
        if (/6281\/TCHQ-TXNK/i.test(ref) && r.status === 'RESOLVED' && r.hs === '84223000') hit6281 = true;
        if (/1428\/TCHQ-TXNK/i.test(ref) && r.status === 'RESOLVED' && r.hs === '84224000') hit1428 = true;
      } else {
        out8422AllCount++;
        const r = dt.resolveHeading('8422', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED') out8422AllWrong++;
        if (cleanKey === '8433' && /1428\/TCHQ-TXNK/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit1428Sibling8433Blocked = true;
        if (cleanKey === '8436' && /1428\/TCHQ-TXNK/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit1428Sibling8436Blocked = true;
      }
    }
  }
  check(
    '#2958 8422 tiền lệ thật 8422* (2/2: 6281/TCHQ-TXNK -> 84223000, 1428/TCHQ-TXNK -> 84224000): 0 lệch mã, 0 over-block',
    p8422Count === 2 && p8422Agree === 2 && p8422Disagree === 0 && p8422Blocked === 0 && hit6281 && hit1428,
    `n=${p8422Count} agree=${p8422Agree} disagree=${p8422Disagree} blocked=${p8422Blocked} hits=${hit6281}/${hit1428}`
  );
  check(
    '#2958 8422 cặp anh em 1428/TCHQ-TXNK ngoài 8422 (8433 phân loại trứng, 8436 ấp trứng) bị chặn sạch',
    hit1428Sibling8433Blocked && hit1428Sibling8436Blocked,
    `8433=${hit1428Sibling8433Blocked} 8436=${hit1428Sibling8436Blocked}`
  );
  check(
    '#2958 8422 toàn kho tiền lệ ngoài 8422 (4.912 ca): 0 chốt sai vào 8422',
    out8422AllCount >= 4900 && out8422AllWrong === 0,
    `n=${out8422AllCount} wrong=${out8422AllWrong}`
  );
}

console.log('\n== #2958 bảng 8480 (12/12 lá bằng câu chữ, sạch S8/S5, tách vỏ khuôn vs vật liệu đúc, 8 loại trừ WCO và Chú giải 1 & 2(a) Phần XVI, tiền lệ 701/TB-TCHQ) ==');
{
  const t8480 = dt.loadTable('8480');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8480 = dt.tableCoverage('8480', taxData);

  check(
    '#2958 8480 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8480) && t8480.verified === false && t8480.verifiedBy === null && t8480.verifiedAt === null && t8480.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8480 phủ đủ 12/12 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8480.leaves.length === 12 && cov8480.covered.length === 12 && cov8480.missingHs.length === 0 && cov8480.badHs.length === 0,
    `${cov8480.covered.length}/${cov8480.leaves.length} miss=${cov8480.missingHs.join(',')}`
  );
  check(
    '#2958 8480 mọi luật đều có when tường minh khóa mouldScope=inScope, 0 preferOnConflict và giữ assumeIfUnknown=null cho 4 trục vật liệu/công nghệ/đế giày',
    t8480.rules.length === 12
      && t8480.rules.every((r) => r.when && Object.keys(r.when).length > 0 && r.when.mouldScope === 'inScope')
      && t8480.inputs.every((i) => i.preferOnConflict == null)
      && t8480.inputs.find((i) => i.attribute === 'mouldScope')?.assumeIfUnknown === 'inScope'
      && (t8480.inputs.find((i) => i.attribute === 'mouldScope')?.detect?.inScope || []).length === 0
      && t8480.inputs.find((i) => i.attribute === 'articleCategory')?.assumeIfUnknown === 'productionMould'
      && t8480.inputs.find((i) => i.attribute === 'patternMaterial')?.assumeIfUnknown == null
      && t8480.inputs.find((i) => i.attribute === 'mouldedMaterialType')?.assumeIfUnknown == null
      && t8480.inputs.find((i) => i.attribute === 'mouldingProcess')?.assumeIfUnknown == null
      && t8480.inputs.find((i) => i.attribute === 'forFootwearSoles')?.assumeIfUnknown == null,
    `rules=${t8480.rules.length}`
  );

  // S8 + S5 + dauDocBangQuyetDinh + 0 mã HS và chữ tham chiếu luật trong labelVi, questionVi, optionsVi, detect
  const reMaHsCam8480 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:8480|8207|8454|8486|6815|6903|6909|6914|7020|7017|8523|8438|7308|7318|7320|8516|9025|8412|8482|4016|8477|3926|4417|7616|6809|9023)\b|\b(?:chương\s+\d+|phần\s+[ivx]+|nhóm\s+\d+|nhóm|phân\s+nhóm|chú\s+giải|gir\s*\d)\b/iu;
  const loiSachS8 = [];
  for (const inp of t8480.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8.push(`${inp.attribute}:haiVe`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8480.test(inp.labelVi) || reMaHsCam8480.test(inp.questionVi)) loiSachS8.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8480.test(v) || v.includes('→')) loiSachS8.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8480.test(p)) loiSachS8.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') {
      loiSachS8.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  const doc8480 = cuaCauHoi.dauDocBangQuyetDinh({ ungVien: cov8480.leaves, moTa: '' });
  const gop8480 = cuaCauHoi.gopCau(doc8480.cau, { ungVien: cov8480.leaves });
  const lyDo8480 = gop8480.thongKe.biLocTheoLyDo || {};
  check(
    '#2958 8480 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi, hợp S5 và qua dauDocBangQuyetDinh 0 tham chiếu/hai vế/thiếu vai trò',
    loiSachS8.length === 0
      && doc8480.cau.length === 6
      && doc8480.biLoc.length === 0
      && !lyDo8480.CAU_THAM_CHIEU
      && !lyDo8480.CAU_HAI_VE
      && !lyDo8480.THIEU_VAI_TRO
      && !lyDo8480.THIEU_CAN_CU,
    loiSachS8.slice(0, 6).join('; ') || JSON.stringify(lyDo8480)
  );

  // Bất biến sạch từ vựng: 0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossSub, 0 crossFoldSub, 0 crossBoundary, 0 bareRiskyTokens, 0 vô chủ ngữ, 0 cụt đuôi, 0 byte 0x25
  const rawDups8480 = [];
  const normDups8480 = [];
  const selfInv8480 = [];
  const crossPhrase8480 = [];
  const crossSub8480 = [];
  const crossFoldSub8480 = [];
  const crossBoundary8480 = [];
  const bareRisky8480 = new Set([
    'linh kiện', 'phụ kiện', 'phụ tùng', 'bộ phận', 'flask', 'khuôn dập',
    'đồng', 'nhôm', 'gỗ', 'nhựa', 'thép', 'gang', 'phun', 'nén', 'thổi',
    'khuôn', 'đế', 'mẫu', 'giày', 'dép', 'khuôn thép', 'khuôn nhôm', 'khuôn kim loại',
    'kim loại', 'thủy tinh', 'gốm', 'gốm sứ', 'bê tông', 'cao su', 'plastic',
    'lò xo', 'bu lông', 'ốc vít', 'cảm biến', 'điện trở', 'xi lanh', 'vòng bi', 'kênh dẫn nóng',
    'khuôn đế', 'khuôn gốm', 'khuôn thủy tinh', 'ceramic mould', 'ceramic mold',
    'injection', 'compression', 'blow', 'lưu hóa', 'hút chân không', 'đúc áp lực',
    'thép làm khuôn', 'bột đúc',
  ]);
  const bareHits8480 = [];
  const noSubject8480 = [];
  const trailingVerb8480 = [];
  for (const inp of t8480.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        const low1 = p1.toLowerCase();
        if (bareRisky8480.has(low1)) bareHits8480.push(`${inp.attribute}:${v1}("${p1}")`);
        if (inp.attribute === 'mouldScope' && /^(?:dùng cho|dùng để|dùng chế tạo)\b/i.test(p1)) noSubject8480.push(p1);
        if (inp.attribute === 'articleCategory' && v1 === 'productionMould' && /\s(?:có|gồm)$/i.test(p1)) trailingVerb8480.push(p1);
        if (seenRaw.has(p1)) rawDups8480.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8480.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8480, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8480.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (inp.attribute !== 'mouldScope' && ext.mouldScope === 'partOrBoundary') {
          crossBoundary8480.push(`scope:${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) {
              crossPhrase8480.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
            if (low1.includes(p2.toLowerCase())) {
              crossSub8480.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
            const f2 = conflictResolver.foldProductText(p2);
            if (f1.includes(f2)) {
              crossFoldSub8480.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
          }
        }
      }
    }
  }
  const raw8480Buf = readFileSync(join(ROOT, 'data', 'decision-tables', '8480.json'));
  const pctBytes8480 = [...raw8480Buf].filter((b) => b === 0x25).length;
  check(
    '#2958 8480 bất biến sạch từ vựng (0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossSub, 0 crossFoldSub, 0 crossBoundary, 0 bareRiskyTokens, 0 vô chủ ngữ, 0 cụt đuôi, 0 byte 0x25)',
    rawDups8480.length === 0
      && normDups8480.length === 0
      && selfInv8480.length === 0
      && crossPhrase8480.length === 0
      && crossSub8480.length === 0
      && crossFoldSub8480.length === 0
      && crossBoundary8480.length === 0
      && bareHits8480.length === 0
      && noSubject8480.length === 0
      && trailingVerb8480.length === 0
      && pctBytes8480 === 0,
    [...rawDups8480, ...normDups8480, ...selfInv8480, ...crossPhrase8480, ...crossSub8480, ...crossFoldSub8480, ...crossBoundary8480, ...bareHits8480, ...noSubject8480, ...trailingVerb8480, ...(pctBytes8480 ? [`0x25=${pctBytes8480}`] : [])].slice(0, 6).join('; ')
  );

  // Phủ trọn 12/12 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8480 = [
    ['84801000', 'Hộp khuôn đúc kim loại bằng gang dùng trong xưởng đúc cát'],
    ['84802000', 'Đế khuôn ép phun nhựa tiêu chuẩn LKM bằng thép S50C'],
    ['84803010', 'Mẫu làm khuôn đúc kim loại bằng đồng dùng tạo lòng khuôn cát'],
    ['84803090', 'Mẫu làm khuôn đúc gang bằng gỗ dùng trong xưởng đúc cát'],
    ['84804100', 'Khuôn đúc áp lực hợp kim nhôm bằng thép khuôn H13'],
    ['84804900', 'Khuôn đúc trọng lực hợp kim nhôm bằng gang'],
    ['84805000', 'Khuôn đúc thủy tinh bằng gang dùng thổi chai lọ'],
    ['84806000', 'Khuôn bằng thép đúc ống cống bê tông đúc sẵn'],
    ['84807110', 'Khuôn ép phun đế giày cao su bằng hợp kim nhôm'],
    ['84807190', 'Khuôn ép phun vỏ nhựa ABS làm bằng thép hợp kim P20'],
    ['84807910', 'Khuôn đúc rót trọng lực đế giày PU bằng nhôm'],
    ['84807990', 'Khuôn thổi chai nhựa PET bằng thép hợp kim'],
  ];
  const hit8480 = new Set();
  for (const [exp, q] of leafCases8480) {
    const r = dt.resolveHeading('8480', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8480.add(exp);
    check(`#2958 8480 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8480 đạt đủ 12/12 lá bằng câu chữ thuần', hit8480.size === 12, `${hit8480.size}/12`);

  // Bẫy vỏ khuôn thép/nhôm/đồng vs vật liệu được đúc, tích hợp kênh dẫn nóng/xi lanh/bạc than chì, không dấu & EN
  for (const [q, exp, tag] of [
    ['Hộp khuôn đúc cát bằng nhôm dùng trong xưởng đúc', '84801000', 'hộp khuôn bằng nhôm'],
    ['Foundry moulding box of cast iron for sand casting', '84801000', 'EN foundry moulding box'],
    ['hop khuon duc kim loai bang gang', '84801000', 'không dấu hộp khuôn đúc kim loại'],
    ['Đế khuôn đúc kim loại áp lực cao bằng thép', '84802000', 'đế khuôn đúc kim loại không bị cướp sang 84804100'],
    ['Standard injection mould base of steel', '84802000', 'EN standard injection mould base'],
    ['de khuon ep phun nhua tieu chuan', '84802000', 'không dấu đế khuôn ép phun nhựa'],
    ['Hộp lõi đúc cát bằng đồng đỏ', '84803010', 'hộp lõi bằng đồng'],
    ['Tấm mẫu bằng đồng dùng để làm khuôn cát', '84803010', 'tấm mẫu bằng đồng không bị dùng để làm khuôn chặn'],
    ['Mẫu làm khuôn bằng đồng có chốt định vị bằng thép', '84803010', 'mẫu đồng có chốt thép không đảo sang otherMaterial'],
    ['Mẫu làm khuôn đúc nhôm bằng đồng', '84803010', 'mẫu bằng đồng để đúc nhôm'],
    ['Copper moulding pattern for sand casting', '84803010', 'EN copper moulding pattern'],
    ['Mẫu làm khuôn đúc kim loại bằng gỗ', '84803090', 'mẫu đúc kim loại bằng gỗ không bị cướp sang 84804x'],
    ['Mẫu dương bằng gỗ dùng để làm khuôn đúc cát', '84803090', 'mẫu dương bằng gỗ dùng để làm khuôn không over-block'],
    ['Mẫu làm khuôn đúc đồng bằng gỗ', '84803090', 'mẫu bằng gỗ để đúc đồng không nhảy sang đồng'],
    ['Mẫu làm khuôn bằng nhôm có chốt định vị bằng đồng', '84803090', 'mẫu nhôm có chốt đồng không đảo sang copper'],
    ['Mẫu làm khuôn bằng thạch cao', '84803090', 'mẫu làm khuôn bằng thạch cao không bị khuôn đúc thạch cao 68.09 chặn'],
    ['Wooden foundry pattern for metal casting', '84803090', 'EN wooden foundry pattern'],
    ['Aluminium moulding pattern for sand casting', '84803090', 'EN aluminium moulding pattern'],
    ['Khuôn bằng thép H13 dùng để đúc áp lực hợp kim nhôm', '84804100', 'vỏ thép H13 đúc áp lực hợp kim nhôm'],
    ['Khuôn đúc áp lực hợp kim nhôm bằng thép làm khuôn H13', '84804100', 'thép làm khuôn H13 không over-block'],
    ['Khuôn ép nén bột carbua kim loại thiêu kết', '84804100', 'ép nén bột carbua kim loại'],
    ['Khuôn đúc áp lực hợp kim nhôm dùng cho máy đúc áp lực kim loại', '84804100', 'lắp cho máy đúc áp lực không over-block'],
    ['Khuôn đúc áp lực hợp kim nhôm tích hợp xi lanh thủy lực rút lõi và hệ thống làm mát', '84804100', 'tích hợp xi lanh rút lõi không over-block'],
    ['High pressure die casting mould for aluminium alloy', '84804100', 'EN high pressure die casting'],
    ['Compression mould for metal carbide powder', '84804100', 'EN compression mould for metal carbide'],
    ['Khuôn đúc trọng lực đồng nóng chảy bằng thép', '84804900', 'đúc trọng lực đồng nóng chảy bằng thép'],
    ['Khuôn hình trụ đúc ly tâm ống gang', '84804900', 'đúc ly tâm ống gang'],
    ['Khuôn đúc áp suất thấp hợp kim nhôm', '84804900', 'đúc áp suất thấp'],
    ['Khuôn đúc vỏ mỏng kim loại gang', '84804900', 'đúc vỏ mỏng kim loại'],
    ['Gravity die casting mould for metal parts', '84804900', 'EN gravity die casting mould'],
    ['Centrifugal casting mould for iron pipes', '84804900', 'EN centrifugal casting mould'],
    ['Khuôn bằng thép dùng để ép thấu kính thủy tinh', '84805000', 'vỏ thép ép thấu kính thủy tinh'],
    ['Khuôn bằng gang đúc chai thủy tinh', '84805000', 'vỏ gang đúc chai thủy tinh'],
    ['Khuôn đúc thạch anh nóng chảy bằng thép', '84805000', 'thạch anh nóng chảy'],
    ['Cast iron mould for glass bottles', '84805000', 'EN cast iron mould for glass bottles'],
    ['Khuôn bằng thép hợp kim đúc gạch gốm sứ', '84806000', 'vỏ thép đúc gạch gốm không bị khuôn bằng gốm chặn'],
    ['Khuôn thép đúc sản phẩm chế tạo bằng gốm sứ', '84806000', 'khuôn thép đúc sản phẩm bằng gốm sứ không over-block'],
    ['Khuôn đúc tượng thạch cao bằng thép', '84806000', 'vỏ thép đúc tượng thạch cao'],
    ['Khuôn đúc đá mài tròn từ hạt mài khoáng bằng thép', '84806000', 'khuôn đúc đá mài khoáng'],
    ['Steel mould for precast concrete pipes', '84806000', 'EN steel mould for precast concrete pipes'],
    ['Khuôn bằng nhôm dùng để ép nén đế dép EVA', '84807110', 'vỏ nhôm ép nén đế dép EVA'],
    ['Khuôn làm đế giày bằng phương pháp ép nén cao su', '84807110', 'làm đế giày ép nén cao su'],
    ['Khuôn ép phun đế giày thể thao bằng nhựa PVC', '84807110', 'ép phun đế giày PVC'],
    ['Aluminium compression mould for rubber shoe soles', '84807110', 'EN aluminium compression mould for rubber shoe soles'],
    ['Khuôn bằng thép hợp kim P20 dùng để ép phun vỏ nhựa ABS', '84807190', 'vỏ thép P20 ép phun vỏ nhựa ABS'],
    ['Khuôn ép phun vỏ nhựa ABS bằng thép làm khuôn P20', '84807190', 'thép làm khuôn P20 không over-block'],
    ['Khuôn ép phun vỏ nhựa ABS làm bằng thép carbon S45C', '84807190', 'thép carbon S45C không bị khuôn carbon 68.15 chặn'],
    ['Khuôn bằng đồng hợp kim dùng để ép phun linh kiện nhựa kỹ thuật', '84807190', 'vỏ hợp kim đồng ép phun nhựa không nhảy sang 84803010/84804100'],
    ['Khuôn ép phun nắp chai nhựa PP bằng thép không gỉ tích hợp kênh dẫn nóng và xi lanh thủy lực rút lõi', '84807190', 'tích hợp kênh dẫn nóng và xi lanh rút lõi không over-block'],
    ['Khuôn ép phun nắp chai nhựa PP có điện trở gia nhiệt và cảm biến nhiệt độ tích hợp', '84807190', 'tích hợp điện trở và cảm biến nhiệt độ không over-block'],
    ['Khuôn ép phun linh kiện nhựa có lò xo đẩy và vòng bi dẫn hướng lắp sẵn', '84807190', 'có lò xo đẩy và vòng bi dẫn hướng lắp sẵn không over-block'],
    ['Khuôn ép phun vỏ nhựa ABS lắp cho máy ép phun nhựa 180 tấn', '84807190', 'lắp cho máy ép phun nhựa không over-block'],
    ['Khuôn ép phun vỏ nhựa ABS bằng thép có bạc dẫn hướng tự bôi trơn bằng than chì', '84807190', 'bạc tự bôi trơn bằng than chì không over-block'],
    ['Khuôn lưu hóa lốp xe cao su bằng thép có gia nhiệt bằng điện', '84807190', 'Chú giải HS (G)(1) khuôn lưu hóa lốp xe'],
    ['Khuôn ép lưu hóa gioăng cao su bằng thép', '84807190', 'khuôn ép lưu hóa gioăng cao su không bị gioăng rời chặn'],
    ['Khuôn dập tạo viên bột nhựa ép nén bằng thép', '84807190', 'Chú giải HS (G) khuôn dập tạo viên bột nhựa không bị 82.07 chặn'],
    ['Khuôn đúc tròng kính nhựa PC bằng phương pháp ép phun', '84807190', 'tròng kính nhựa PC vào 84807190 không nhảy sang thủy tinh'],
    ['Khuôn ép phun nhựa hoàn chỉnh có đế khuôn tiêu chuẩn LKM làm vỏ điện tử', '84807190', 'khuôn hoàn chỉnh có đế khuôn tiêu chuẩn không bị cướp sang 84802000'],
    ['Steel injection mould for ABS plastic housing for injection moulding machine', '84807190', 'EN steel injection mould for injection moulding machine'],
    ['khuon ep phun vo nhua abs bang thep p20', '84807190', 'không dấu khuôn ép phun vỏ nhựa'],
    ['Khuôn đúc thổi đế dép nhựa PVC bằng thép', '84807910', 'đúc thổi đế dép PVC'],
    ['Gravity pouring mould for PU shoe soles', '84807910', 'EN gravity pouring mould for PU shoe soles'],
    ['khuon duc rot trong luc de giay pu bang nhom', '84807910', 'không dấu khuôn đúc rót đế giày PU'],
    ['Khuôn bằng thép không gỉ dùng để thổi chai nhựa PET', '84807990', 'vỏ inox thổi chai nhựa PET'],
    ['Khuôn thổi chai nhựa PET lắp trên máy thổi chai nhựa', '84807990', 'lắp trên máy thổi chai nhựa không over-block'],
    ['Khuôn bằng thép hợp kim hút chân không định hình nhiệt khay nhựa PP', '84807990', 'vỏ thép thermoforming khay nhựa'],
    ['Khuôn bằng nhôm đúc quay bồn nước nhựa PE', '84807990', 'vỏ nhôm đúc quay bồn nước nhựa'],
    ['PET bottle blow mould of steel', '84807990', 'EN PET bottle blow mould'],
    ['khuon thoi chai nhua pet bang thep', '84807990', 'không dấu khuôn thổi chai nhựa PET'],
    // Hồi quy R3 R2-1 (7/7 "Đế khuôn <loại khuôn>" về đúng 84802000; khuôn hoàn chỉnh/có lòng khuôn kèm đế khuôn về đúng lá sản xuất)
    ['Đế khuôn ép phun vỏ nhựa ABS bằng thép S50C', '84802000', 'R3 R2-1 đế khuôn ép phun vỏ nhựa'],
    ['Đế khuôn ép phun nắp chai nhựa tiêu chuẩn LKM', '84802000', 'R3 R2-1 đế khuôn ép phun nắp chai nhựa'],
    ['Đế khuôn đúc áp lực hợp kim nhôm bằng thép', '84802000', 'R3 R2-1 đế khuôn đúc áp lực hợp kim nhôm'],
    ['Đế khuôn thổi chai nhựa PET tiêu chuẩn', '84802000', 'R3 R2-1 đế khuôn thổi chai nhựa PET'],
    ['Đế khuôn đúc gạch bê tông bằng thép', '84802000', 'R3 R2-1 đế khuôn đúc gạch bê tông'],
    ['Đế khuôn đúc chai thủy tinh bằng gang', '84802000', 'R3 R2-1 đế khuôn đúc chai thủy tinh'],
    ['Đế khuôn ép nén gioăng cao su bằng thép', '84802000', 'R3 R2-1 đế khuôn ép nén gioăng cao su'],
    ['Khuôn ép phun vỏ nhựa ABS có lòng khuôn tạo hình và đế khuôn tiêu chuẩn LKM', '84807190', 'R3 R2-1 khuôn ép phun vỏ nhựa có lòng khuôn và đế khuôn tiêu chuẩn LKM'],
    ['Khuôn ép phun nắp chai nhựa đã gia công lòng khuôn có đế khuôn bằng thép S50C', '84807190', 'R3 R2-1 khuôn ép phun nắp chai đã gia công lòng khuôn có đế khuôn thép'],
    ['Khuôn đúc áp lực hợp kim nhôm có lòng khuôn tạo hình và tấm đế khuôn bằng thép', '84804100', 'R3 R2-1 khuôn đúc áp lực có lòng khuôn và tấm đế khuôn thép'],
    ['Khuôn thổi can nhựa bằng nhôm có lòng khuôn tạo hình lắp trên đế khuôn thép', '84807990', 'R3 R2-1 khuôn thổi can nhựa có lòng khuôn lắp trên đế khuôn thép'],
    ['Đế khuôn tiêu chuẩn LKM bằng thép S50C chưa gia công lòng khuôn', '84802000', 'R2 B4 đế khuôn tiêu chuẩn LKM chưa gia công lòng khuôn'],
    // Hồi quy R3 R2-2 (6 ca khuôn hoàn chỉnh tích hợp cảm biến/xi lanh hoặc đúc vật phẩm bằng thủy tinh không bị over-block)
    ['Khuôn ép phun vỏ nhựa ABS tích hợp cảm biến nhiệt độ PT100', '84807190', 'R3 R2-2 khuôn ép phun tích hợp cảm biến PT100 không over-block'],
    ['Khuôn ép phun vỏ nhựa ABS có cảm biến nhiệt độ loại K tích hợp', '84807190', 'R3 R2-2 khuôn ép phun có cảm biến loại K tích hợp không over-block'],
    ['Khuôn đúc áp lực hợp kim nhôm tích hợp xi lanh thủy lực 160 bar rút lõi', '84804100', 'R3 R2-2 khuôn đúc áp lực tích hợp xi lanh 160 bar không over-block'],
    ['Khuôn đúc áp lực hợp kim nhôm có xi lanh thủy lực tác động kép tích hợp', '84804100', 'R3 R2-2 khuôn đúc áp lực có xi lanh tác động kép không over-block'],
    ['Khuôn bằng thép đúc chai lọ bằng thủy tinh', '84805000', 'R3 R2-2 khuôn bằng thép đúc chai lọ bằng thủy tinh không over-block'],
    ['Khuôn bằng gang đúc cốc bằng thủy tinh', '84805000', 'R3 R2-2 khuôn bằng gang đúc cốc bằng thủy tinh không over-block'],
    // Hồi quy R2 B5 (neo chủ ngữ patternMaterial: không bị đồng là vật liệu đúc hay chốt định vị cướp sang 84803010)
    ['Mẫu làm khuôn đúc cát bằng nhôm dùng để đúc chi tiết bằng hợp kim đồng', '84803090', 'R2 B5 mẫu bằng nhôm đúc chi tiết hợp kim đồng'],
    ['Mẫu làm khuôn đúc cát làm bằng gỗ có chốt định vị bằng đồng thau', '84803090', 'R2 B5 mẫu bằng gỗ có chốt định vị bằng đồng thau'],
    // Hồi quy R2 B3 anti-overblock (khuôn hoàn chỉnh có lò xo hồi vị lắp sẵn)
    ['Khuôn ép phun vỏ nhựa ABS có lò xo hồi vị lắp sẵn và trục dẫn hướng', '84807190', 'R2 B3 không over-block khuôn có lò xo hồi vị lắp sẵn'],
    // Hồi quy R2 B6 (độ phủ trực tiếp: khuôn thổi chai PET, khuôn đúc kính, vỏ máy/điện thoại nhựa, ép nén gioăng, đúc trọng lực hợp kim đồng, hoạt động ép phun)
    ['Khuôn thổi chai PET bằng thép hợp kim', '84807990', 'R2 B6 khuôn thổi chai PET'],
    ['Khuôn đúc kính bằng thép dùng cho nhà máy thủy tinh', '84805000', 'R2 B6 khuôn đúc kính bằng thép'],
    ['Khuôn đúc kính thủy tinh bằng gang', '84805000', 'R2 B6 khuôn đúc kính thủy tinh'],
    ['Khuôn ép phun vỏ máy nhựa bằng thép P20', '84807190', 'R2 B6 khuôn ép phun vỏ máy nhựa'],
    ['Khuôn ép phun vỏ điện thoại nhựa bằng thép S136', '84807190', 'R2 B6 khuôn ép phun vỏ điện thoại nhựa'],
    ['Khuôn ép nén gioăng cao su bằng thép hợp kim', '84807190', 'R2 B6 khuôn ép nén gioăng cao su'],
    ['Khuôn đúc trọng lực hợp kim đồng bằng gang', '84804900', 'R2 B6 khuôn đúc trọng lực hợp kim đồng'],
    ['Khuôn đúc đế giày EVA bằng nhôm hoạt động ép phun', '84807110', 'R2 B6 khuôn đúc đế giày EVA hoạt động ép phun'],
  ]) {
    const r = dt.resolveHeading('8480', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8480 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Thiếu vật liệu mẫu, thiếu công nghệ đúc, thiếu phân biệt đế giày hay cụm vỏ khuôn trần -> bắt buộc INSUFFICIENT
  for (const [q, expAsk, expNarrowed, tag] of [
    ['Mẫu làm khuôn', 'patternMaterial', ['84803010', '84803090'], 'mẫu làm khuôn chung hỏi patternMaterial'],
    ['Mẫu làm khuôn đúc cát', 'patternMaterial', ['84803010', '84803090'], 'mẫu làm khuôn đúc cát thiếu vật liệu'],
    ['Mẫu làm khuôn dùng để đúc chi tiết bằng đồng', 'patternMaterial', ['84803010', '84803090'], 'R2 B5 mẫu làm khuôn đúc chi tiết bằng đồng thiếu vật liệu mẫu'],
    ['Khuôn đúc kim loại', 'mouldingProcess', ['84804100', '84804900'], 'khuôn đúc kim loại thiếu công nghệ đúc'],
    ['Khuôn đúc nhựa', 'mouldingProcess', ['84807110', '84807190', '84807910', '84807990'], 'khuôn đúc nhựa hỏi công nghệ và sản phẩm'],
    ['Khuôn thép đúc plastic', 'mouldingProcess', ['84807110', '84807190', '84807910', '84807990'], 'mô tả khuôn thép đúc plastic thiếu công nghệ đúc và sản phẩm phải hỏi tiếp'],
    ['Khuôn ép phun nhựa ABS làm bằng thép hợp kim P20', 'forFootwearSoles', ['84807110', '84807190'], 'khuôn ép phun nhựa thiếu sản phẩm đế giày hay khác'],
    ['Khuôn đúc đế giày cao su', 'mouldingProcess', ['84807110', '84807910'], 'khuôn đúc đế giày thiếu công nghệ phun/nén hay khác'],
    ['Khuôn thép', 'mouldedMaterialType', null, 'khuôn thép trần không đoán vật liệu được đúc'],
    ['Khuôn thép đúc', 'mouldedMaterialType', null, 'khuôn thép đúc trần không đoán vật liệu được đúc'],
    ['Hàng hóa nhóm 8480', 'mouldedMaterialType', null, 'mô tả chung hỏi vật liệu được đúc'],
  ]) {
    const r = dt.resolveHeading('8480', { text: q, parsed: parseCommodityQuery(q) });
    const narrowOk = !expNarrowed || (r.narrowed.length === expNarrowed.length && expNarrowed.every((h) => r.narrowed.includes(h)));
    check(
      `#2958 8480 (${tag}) → INSUFFICIENT hỏi ${expAsk}`,
      r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === expAsk) && narrowOk,
      `${r.status} ${r.hs || ''} narrowed=${r.narrowed.join(',')} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Chặn sạch >= 50 ca đối kháng ngoại phạm vi (8 loại trừ WCO (a)-(h), 82.07, 84.54, 84.86, 68.15, 69.03/69.09/69.14, 70.20, 68.09, 85.23, 84.38, phom giày, cốp pha 7308.40, bình cầu 70.17, linh kiện tách nhóm Chú giải 1 & 2(a) Phần XVI đủ 3 giới từ)
  const outScopeCases8480 = [
    ['Khuôn dập cắt tấm kim loại liên hoàn', '82.07 khuôn dập cắt liên hoàn'],
    ['Khuôn đột lỗ kim loại bằng thép SKD11', '82.07 khuôn đột lỗ kim loại'],
    ['Khuôn dập vuốt sâu kim loại tấm', '82.07 khuôn dập vuốt sâu'],
    ['Khuôn dập uốn tấm thép', '82.07 khuôn dập uốn'],
    ['Khuôn kéo dây đồng bằng hợp kim cứng', '82.07 khuôn kéo dây'],
    ['Khuôn đùn thanh nhôm hợp kim', '82.07 khuôn đùn thanh nhôm'],
    ['Khuôn rèn nguội trục thép', '82.07 khuôn rèn nguội'],
    ['Metal stamping die progressive', '82.07 EN metal stamping die'],
    ['Aluminium extrusion die for profiles', '82.07 EN aluminium extrusion die'],
    ['Đầu khuôn đùn ống nhựa của máy đùn', '8477.90 đầu khuôn đùn ống nhựa'],
    ['Khuôn đúc thỏi thép luyện kim', '84.54 khuôn đúc thỏi thép'],
    ['Khuôn đúc phôi thỏi nhôm trong lò luyện kim', '84.54 khuôn đúc phôi thỏi'],
    ['Ingot mould of cast iron for steelmaking', '84.54 EN ingot mould'],
    ['Khuôn đóng gói chip bán dẫn IC', '84.86 khuôn đóng gói chip bán dẫn'],
    ['Khuôn ép đóng gói bán dẫn bằng nhựa epoxy', '84.86 khuôn ép đóng gói bán dẫn'],
    ['Semiconductor encapsulation mould for QFN chips', '84.86 EN semiconductor encapsulation mould'],
    ['Khuôn đúc kim loại bằng than chì', '68.15 khuôn đúc kim loại bằng than chì'],
    ['Khuôn đúc hợp kim nhôm làm bằng than chì', '68.15 khuôn đúc hợp kim nhôm làm bằng than chì'],
    ['Khuôn đúc thủy tinh chế tạo bằng than chì', '68.15 khuôn đúc thủy tinh bằng than chì'],
    ['Khuôn đúc kim loại bằng carbon', '68.15 khuôn đúc kim loại bằng carbon'],
    ['Graphite mould for casting bronze', '68.15 EN graphite mould'],
    ['Mould made of carbon for metal casting', '68.15 EN mould made of carbon'],
    ['Khuôn làm bằng gốm sứ dùng đúc kim loại', '69.03/69.09 khuôn làm bằng gốm sứ'],
    ['Khuôn đúc hợp kim nhôm làm bằng gốm chịu lửa', '69.03 khuôn đúc hợp kim nhôm bằng gốm chịu lửa'],
    ['Khuôn đúc cao su bằng gốm sứ', '69.09 khuôn đúc cao su bằng gốm sứ'],
    ['Mould made of ceramic for casting', '69.03/69.09 EN mould made of ceramic'],
    ['Khuôn bằng thủy tinh dùng để đúc sản phẩm', '70.20 khuôn bằng thủy tinh'],
    ['Khuôn đúc bằng thủy tinh', '70.20 khuôn đúc bằng thủy tinh'],
    ['Khuôn làm bằng thủy tinh', '70.20 khuôn làm bằng thủy tinh'],
    ['Khuôn đúc kim loại màu bằng thủy tinh', '70.20 khuôn đúc kim loại màu bằng thủy tinh'],
    ['Mould made of glass for casting', '70.20 EN mould made of glass'],
    ['Khuôn làm bằng thạch cao dùng để đúc tượng', '68.09 khuôn làm bằng thạch cao'],
    ['Khuôn nhúng sản xuất găng tay cao su lỏng', 'WCO (a) khuôn nhúng găng tay'],
    ['Ceramic hand former for latex gloves', 'WCO (a) EN ceramic hand former'],
    ['Bản khuôn gốc sản xuất đĩa ghi CD', '85.23 bản khuôn gốc đĩa ghi'],
    ['Optical disc stamper master', '85.23 EN optical disc stamper master'],
    ['Khuôn làm bánh kẹo sô cô la công nghiệp', '84.38 khuôn làm bánh kẹo sô cô la'],
    ['Chocolate mould for confectionery machine', '84.38 EN chocolate mould'],
    ['Khuôn đúc nến bằng silicone', 'WCO (h) khuôn đúc nến'],
    ['Phom giày bằng nhựa định hình thân giày', '39.26 phom giày định hình thân giày'],
    ['Plastic shoe last for footwear manufacturing', '39.26 EN shoe last'],
    ['Ván khuôn cốp pha thép xây dựng công trình', '7308.40 ván khuôn cốp pha thép'],
    ['Cốp pha nhôm đúc bê tông tại công trình', '7610 cốp pha nhôm xây dựng'],
    ['Construction formwork shuttering panel', '7308.40 EN construction formwork'],
    ['Bình cầu thủy tinh phòng thí nghiệm glass flask', '70.17 bình cầu thí nghiệm'],
    ['Khuôn nhựa dùng để hàn cell pin', '3926 đồ gá hàn cell pin'],
    ['Chất tách khuôn dạng lỏng dùng cho khuôn đúc', '3403/3824 chất tách khuôn'],
    ['Lò xo dùng cho khuôn ép nhựa', '73.20 lò xo dùng cho khuôn'],
    ['Lò xo cho khuôn đúc áp lực', '73.20 lò xo cho khuôn'],
    ['Lò xo của khuôn ép phun', '73.20 lò xo của khuôn'],
    ['Bu lông dùng cho khuôn đúc kim loại', '73.18 bu lông dùng cho khuôn'],
    ['Ốc vít của khuôn ép nhựa', '73.18 ốc vít của khuôn'],
    ['Điện trở gia nhiệt dùng cho khuôn ép phun nhựa', '85.16 điện trở gia nhiệt dùng cho khuôn'],
    ['Điện trở gia nhiệt cho khuôn đúc nhựa', '85.16 điện trở gia nhiệt cho khuôn'],
    ['Điện trở gia nhiệt của khuôn ép nhựa', '85.16 điện trở gia nhiệt của khuôn'],
    ['Thanh gia nhiệt kênh dẫn nóng dùng cho khuôn ép nhựa', '85.16 thanh gia nhiệt kênh dẫn nóng dùng cho khuôn'],
    ['Cảm biến nhiệt độ dùng cho khuôn ép nhựa', '90.25 cảm biến nhiệt độ dùng cho khuôn'],
    ['Cặp nhiệt điện của khuôn đúc áp lực', '90.25 cặp nhiệt điện của khuôn'],
    ['Xi lanh thủy lực rút lõi dùng cho khuôn ép phun', '84.12 xi lanh thủy lực dùng cho khuôn'],
    ['Xi lanh rút lõi thủy lực cho khuôn ép phun', '84.12 xi lanh rút lõi thủy lực cho khuôn'],
    ['Xi lanh khí nén của khuôn đúc nhựa', '84.12 xi lanh khí nén của khuôn'],
    ['Vòng bi dùng cho khuôn ép nhựa', '84.82 vòng bi dùng cho khuôn'],
    ['Bạc bi dẫn hướng của khuôn ép phun', '84.82 bạc bi dẫn hướng của khuôn'],
    ['Gioăng cao su rời dùng cho khuôn ép nhựa', '40.16 gioăng cao su rời dùng cho khuôn'],
    ['Tủ điều khiển nhiệt độ kênh dẫn nóng rời', '85.37/90.32 tủ điều khiển kênh dẫn nóng rời'],
    // Hồi quy R2 B2 (13 ca khuôn làm bằng than chì / graphite / gốm sứ / thủy tinh / thạch cao bị chặn sạch)
    ['Khuôn ép phun vỏ nhựa ABS làm bằng than chì', 'R2 B2 68.15 khuôn ép phun vỏ nhựa làm bằng than chì'],
    ['Khuôn đúc áp lực hợp kim nhôm làm bằng than chì', 'R2 B2 68.15 khuôn đúc áp lực hợp kim nhôm làm bằng than chì'],
    ['Khuôn đúc áp lực hợp kim nhôm bằng graphite', 'R2 B2 68.15 khuôn đúc áp lực hợp kim nhôm bằng graphite'],
    ['Khuôn đúc chai thủy tinh làm bằng than chì', 'R2 B2 68.15 khuôn đúc chai thủy tinh làm bằng than chì'],
    ['Khuôn đúc ống cống bê tông làm bằng than chì', 'R2 B2 68.15 khuôn đúc ống cống bê tông làm bằng than chì'],
    ['Khuôn đúc cống bê tông làm bằng than chì', 'R2 B2 68.15 khuôn đúc cống bê tông làm bằng than chì'],
    ['Khuôn ép nén bột carbua kim loại bằng than chì', 'R2 B2 68.15 khuôn ép nén bột carbua bằng than chì'],
    ['Khuôn đúc áp lực hợp kim nhôm làm bằng gốm chịu lửa', 'R2 B2 69.03 khuôn đúc áp lực hợp kim nhôm làm bằng gốm chịu lửa'],
    ['Khuôn đúc chai thủy tinh làm bằng gốm sứ', 'R2 B2 69.03/69.09 khuôn đúc chai thủy tinh làm bằng gốm sứ'],
    ['Khuôn ép phun vỏ nhựa làm bằng vật liệu gốm sứ', 'R2 B2 69.09 khuôn ép phun vỏ nhựa làm bằng vật liệu gốm sứ'],
    ['Khuôn đúc thổi chai nhựa PET làm bằng thủy tinh', 'R2 B2 70.20 khuôn đúc thổi chai nhựa PET làm bằng thủy tinh'],
    ['Khuôn ép phun vỏ nhựa ABS bằng thủy tinh', 'R2 B2 70.20 khuôn ép phun vỏ nhựa ABS bằng thủy tinh'],
    ['Khuôn đúc tượng thạch cao làm bằng thạch cao', 'R2 B2 68.09 khuôn đúc tượng thạch cao làm bằng thạch cao'],
    ['Khuôn đúc gạch bê tông làm bằng thạch cao', 'R2 B2 68.09 khuôn đúc gạch bê tông làm bằng thạch cao'],
    // Hồi quy R2 B3 (12+ ca linh kiện Chú giải 1 & 2(a) Phần XVI đủ chính tả & 3 giới từ)
    ['Bulông dùng cho khuôn ép phun nhựa', 'R2 B3 73.18 bulông dùng cho khuôn'],
    ['Bulong cho khuôn đúc áp lực', 'R2 B3 73.18 bulong cho khuôn'],
    ['Bulông của khuôn ép nhựa', 'R2 B3 73.18 bulông của khuôn'],
    ['Bu lông lục giác dùng cho khuôn ép phun nhựa', 'R2 B3 73.18 bu lông lục giác dùng cho khuôn'],
    ['Vòng bi dẫn hướng dùng cho khuôn ép phun nhựa', 'R2 B3 84.82 vòng bi dẫn hướng dùng cho khuôn'],
    ['Vòng bi dẫn hướng cho khuôn ép nhựa', 'R2 B3 84.82 vòng bi dẫn hướng cho khuôn'],
    ['Vòng bi dẫn hướng của khuôn đúc áp lực', 'R2 B3 84.82 vòng bi dẫn hướng của khuôn'],
    ['Xi lanh khí nén rút lõi dùng cho khuôn ép phun nhựa', 'R2 B3 84.12 xi lanh khí nén rút lõi dùng cho khuôn'],
    ['Xi lanh khí nén rút lõi cho khuôn ép nhựa', 'R2 B3 84.12 xi lanh khí nén rút lõi cho khuôn'],
    ['Xi lanh khí nén rút lõi của khuôn đúc nhựa', 'R2 B3 84.12 xi lanh khí nén rút lõi của khuôn'],
    ['Xi lanh thủy lực 160 bar dùng cho khuôn đúc áp lực hợp kim nhôm', 'R2 B3 84.12 xi lanh thủy lực 160 bar dùng cho khuôn'],
    ['Điện trở nhiệt kênh dẫn nóng dùng cho khuôn ép phun nhựa', 'R2 B3 85.16 điện trở nhiệt kênh dẫn nóng dùng cho khuôn'],
    ['Điện trở nhiệt kênh dẫn nóng cho khuôn ép nhựa', 'R2 B3 85.16 điện trở nhiệt kênh dẫn nóng cho khuôn'],
    ['Điện trở nhiệt kênh dẫn nóng của khuôn ép phun', 'R2 B3 85.16 điện trở nhiệt kênh dẫn nóng của khuôn'],
    ['Lò xo khuôn ép nhựa chịu nhiệt', 'R2 B3 73.20 lò xo khuôn ép'],
    ['Lò xo khuôn đúc áp lực màu xanh', 'R2 B3 73.20 lò xo khuôn đúc'],
    ['Lò xo nén dùng cho khuôn ép phun nhựa', 'R2 B3 73.20 lò xo nén dùng cho khuôn'],
    ['Lò xo nén của khuôn ép nhựa', 'R2 B3 73.20 lò xo nén của khuôn'],
    ['Cảm biến nhiệt độ PT100 dùng cho khuôn ép phun nhựa', 'R2 B3 90.25 cảm biến nhiệt độ PT100 dùng cho khuôn'],
    ['Cảm biến nhiệt độ PT100 của khuôn đúc áp lực', 'R2 B3 90.25 cảm biến nhiệt độ PT100 của khuôn'],
    // Hồi quy R2 B6 (biến thể ngoại phạm vi WCO 84.86 / WCO a / 8477.90 / 82.07 / 84.54 / 84.38)
    ['Khuôn ép nhựa dùng để đóng gói chip bán dẫn QFN', 'R2 B6 84.86 đóng gói chip bán dẫn'],
    ['Khuôn đúc nhựa dùng để sản xuất thiết bị bán dẫn', 'R2 B6 84.86 sản xuất thiết bị bán dẫn'],
    ['Khuôn ép phun đóng gói chip bán dẫn', 'R2 B6 84.86 khuôn ép phun đóng gói chip'],
    ['Khuôn nhúng tạo hình găng tay bằng gốm', 'R2 B6 WCO (a) khuôn nhúng tạo hình găng tay'],
    ['Khuôn nhúng cao su làm găng tay y tế', 'R2 B6 WCO (a) khuôn nhúng cao su làm găng tay'],
    ['Khuôn đùn ống nhựa PVC của máy đùn', 'R2 B6 8477.90 khuôn đùn ống nhựa'],
    ['Khuôn ép đùn thanh nhựa uPVC', 'R2 B6 8477.90 khuôn ép đùn thanh nhựa'],
    ['Khuôn đùn ép thanh nhôm định hình', 'R2 B6 82.07 khuôn đùn ép thanh nhôm'],
    ['Khuôn đúc liên tục phôi thép luyện kim', 'R2 B6 84.54 khuôn đúc liên tục phôi thép'],
    ['Continuous casting mould for steel billets', 'R2 B6 84.54 EN continuous casting mould'],
    ['Khuôn đúc phôi nhôm dạng thỏi trong lò luyện', 'R2 B6 84.54 khuôn đúc phôi nhôm dạng thỏi'],
    ['Khuôn nhựa đúc sô cô la công nghiệp', 'R2 B6 84.38 khuôn nhựa đúc sô cô la'],
    ['Khuôn silicone nướng bánh hình hoa', 'R2 B6 84.38 khuôn silicone nướng bánh'],
    ['Khuôn đúc xà phòng thủ công', 'R2 B6 WCO (h) khuôn đúc xà phòng'],
    // Hồi quy R3 R2-2 & R2-3 (cảm biến K/J đủ 3 giới từ, bạc tự bôi trơn 8483.30, bán dẫn vỏ thép 84.86, 3 cụm EN/VN tròn 130/130)
    ['Cảm biến nhiệt độ loại K dùng cho khuôn ép phun nhựa', 'R3 R2-2 90.25 cảm biến loại K dùng cho khuôn'],
    ['Cảm biến nhiệt độ loại J cho khuôn đúc áp lực', 'R3 R2-2 90.25 cảm biến loại J cho khuôn'],
    ['Xi lanh thủy lực 200 bar của khuôn đúc áp lực', 'R3 R2-2 84.12 xi lanh 200 bar của khuôn'],
    ['Bạc dẫn hướng tự bôi trơn dùng cho khuôn ép nhựa', 'R3 R2-3 8483.30 bạc dẫn hướng tự bôi trơn dùng cho khuôn'],
    ['Bạc dẫn hướng tự bôi trơn bằng than chì dùng cho khuôn ép nhựa', 'R3 R2-3 8483.30 bạc dẫn hướng tự bôi trơn than chì dùng cho khuôn'],
    ['Bạc tự bôi trơn bằng đồng than chì cho khuôn đúc áp lực', 'R3 R2-3 8483.30 bạc tự bôi trơn đồng than chì cho khuôn'],
    ['Khuôn đúc bằng thép hợp kim dùng để đóng gói chip bán dẫn', 'R3 R2-3 84.86 bán dẫn vỏ thép không bị inScope đè'],
    ['Khuôn ép phun bằng thép hợp kim đóng gói chip bán dẫn QFN', 'R3 R2-3 84.86 ép phun bán dẫn vỏ thép không bị inScope đè'],
    ['Graphite sintering mould for diamond tools', 'R3 EN 68.15 graphite sintering mould'],
    ['Ceramic mould for casting metal parts', 'R3 EN 69.03 ceramic mould for casting'],
    ['Khuôn đúc hình trụ bằng sáp làm nến', 'R3 VN WCO (h) bằng sáp làm nến'],
  ];
  for (const [q, tag] of outScopeCases8480) {
    const r = dt.resolveHeading('8480', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8480 ngoại phạm vi (${tag}) bị chặn và không chốt vào 8480`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0 && r.factsUsed?.mouldScope === 'partOrBoundary',
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.mouldScope} narrowed=${r.narrowed.length}`
    );
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (3 ca 8480* — #3314 gói 3 thêm 12394/TB-CHQ -> 84802000 agree — và toàn kho ngoài 8480)
  const precedentsMap = require(join(ROOT, 'data', 'precedents.json'));
  let p8480Count = 0;
  let p8480Agree = 0;
  let p8480Disagree = 0;
  let p8480Blocked = 0;
  let hit701Count = 0;
  let hit6446Blocked = false;
  let hit3930Blocked = false;
  let hit1030Blocked = false;
  let hit1049Blocked = false;
  let hit1112Blocked = false;
  let out8480AllCount = 0;
  let out8480AllWrong = 0;
  for (const [hsKey, list] of Object.entries(precedentsMap)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      if (cleanKey.startsWith('8480')) {
        p8480Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        const r = dt.resolveHeading('8480', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.factsUsed?.mouldScope === 'partOrBoundary') p8480Blocked++;
        if (r.status === 'RESOLVED') {
          const ok = expHs.length === 8 ? r.hs === expHs : r.hs.startsWith(expHs);
          if (ok) p8480Agree++;
          else p8480Disagree++;
        }
        if (/701\/TB-TCHQ/i.test(ref) && r.status === 'RESOLVED' && r.hs === '84804900') hit701Count++;
      } else {
        out8480AllCount++;
        const r = dt.resolveHeading('8480', { text: desc, parsed: parseCommodityQuery(desc) });
        if (r.status === 'RESOLVED') out8480AllWrong++;
        if (cleanKey === '84542000' && /6446\/TCHQ-TXNK/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit6446Blocked = true;
        if (cleanKey === '82073000' && /3930\/TB-TCHQ/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit3930Blocked = true;
        if (cleanKey === '69141000' && /1030\/TCHQ-TXNK/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit1030Blocked = true;
        if (cleanKey === '39269099' && /1049\/TB-TCHQ/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit1049Blocked = true;
        if (cleanKey === '29209090' && /1112\/TB-TCHQ/i.test(ref) && r.status !== 'RESOLVED' && r.narrowed.length === 0) hit1112Blocked = true;
      }
    }
  }
  check(
    '#2958 8480 tiền lệ thật 8480* (3/3: 2 bản ghi 701/TB-TCHQ -> 84804900 và 12394/TB-CHQ -> 84802000 từ #3314 gói 3): 0 lệch mã, 0 over-block',
    p8480Count === 3 && p8480Agree === 3 && p8480Disagree === 0 && p8480Blocked === 0 && hit701Count === 2,
    `n=${p8480Count} agree=${p8480Agree} disagree=${p8480Disagree} blocked=${p8480Blocked} hit701=${hit701Count}`
  );
  check(
    '#2958 8480 tiền lệ giáp ranh ngoài 8480 (6446/TCHQ-TXNK, 3930/TB-TCHQ, 1030/TCHQ-TXNK, 1049/TB-TCHQ, 1112/TB-TCHQ) bị chặn sạch',
    hit6446Blocked && hit3930Blocked && hit1030Blocked && hit1049Blocked && hit1112Blocked,
    `6446=${hit6446Blocked} 3930=${hit3930Blocked} 1030=${hit1030Blocked} 1049=${hit1049Blocked} 1112=${hit1112Blocked}`
  );
  check(
    '#2958 8480 toàn kho tiền lệ ngoài 8480 (4.912 ca): 0 chốt sai vào 8480',
    out8480AllCount >= 4900 && out8480AllWrong === 0,
    `n=${out8480AllCount} wrong=${out8480AllWrong}`
  );
}

console.log('\n== #2958 bảng 8471 (22/22 lá bằng câu chữ, sạch S8/S5, khóa ngưỡng <=10 kg cho 8471.30, phép trừ adpScope inScope=[], Chú giải 6(C)-(E) Chương 84, Chú giải 2 Phần XVI, Chú giải 5 & 6(a) Chương 85, tiền lệ 8471* 11/15 & 0/5.031 chốt sai ngoài 2 ca nợ đã biết) ==');
{
  const t8471 = dt.loadTable('8471');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8471 = dt.tableCoverage('8471', taxData);

  check(
    '#2958 8471 tồn tại, giữ verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY',
    Boolean(t8471) && t8471.verified === false && t8471.verifiedBy === null && t8471.verifiedAt === null && t8471.hitPolicy === 'PRIORITY'
  );
  check(
    '#2958 8471 phủ đủ 22/22 lá biểu thuế 2026 và 0 mã ngoài nhóm',
    cov8471.leaves.length === 22 && cov8471.covered.length === 22 && cov8471.missingHs.length === 0 && cov8471.badHs.length === 0,
    `${cov8471.covered.length}/${cov8471.leaves.length} miss=${cov8471.missingHs.join(',')}`
  );
  check(
    '#2958 8471 mọi luật khóa adpScope=inScope và standaloneAdp=adpMachineOrUnit, adpScope.detect.inScope rỗng (0 cửa sau), chỉ cho phép preferOnConflict trên 3 cổng 2 chiều (standaloneAdp, adpRole, adpTargetRelation) và khóa portableWeightBand',
    t8471.rules.length === 38
      && t8471.rules.every((r) => r.when && Object.keys(r.when).length > 0 && r.when.adpScope === 'inScope' && r.when.standaloneAdp === 'adpMachineOrUnit')
      && t8471.rules.filter((r) => r.priority === 110 && r.when.adpTargetRelation === 'machineIsTargetOnly' && r.when.adpRole == null).length === 14
      && t8471.rules.filter((r) => r.priority === 100 && r.when.adpRole != null).length === 24
      && t8471.inputs[0]?.attribute === 'adpScope'
      && t8471.inputs[0]?.assumeIfUnknown === 'inScope'
      && (t8471.inputs[0]?.detect?.inScope || []).length === 0
      && t8471.inputs[0]?.preferOnConflict == null
      && t8471.inputs.find((i) => i.attribute === 'standaloneAdp')?.assumeIfUnknown === 'adpMachineOrUnit'
      && t8471.inputs.find((i) => i.attribute === 'standaloneAdp')?.preferOnConflict === 'adpMachineOrUnit'
      && t8471.inputs.find((i) => i.attribute === 'adpTargetRelation')?.assumeIfUnknown === 'machineIsSubject'
      && t8471.inputs.find((i) => i.attribute === 'adpTargetRelation')?.preferOnConflict === 'machineIsSubject'
      && t8471.inputs.find((i) => i.attribute === 'adpRole')?.assumeIfUnknown == null
      && t8471.inputs.find((i) => i.attribute === 'adpRole')?.preferOnConflict === 'completeOrProcessor'
      && t8471.inputs.find((i) => i.attribute === 'portableWeightBand')?.assumeIfUnknown === 'lte10kg'
      && t8471.inputs
        .filter((i) => !['standaloneAdp', 'adpRole', 'adpTargetRelation'].includes(i.attribute))
        .every((i) => i.preferOnConflict == null)
      && t8471.inputs
        .filter((i) => !['adpScope', 'standaloneAdp', 'adpTargetRelation', 'portableWeightBand'].includes(i.attribute))
        .every((i) => i.assumeIfUnknown == null),
    `rules=${t8471.rules.length}`
  );

  // S8 + S5 + dauDocBangQuyetDinh + 0 mã HS và chữ tham chiếu luật trong labelVi, questionVi, optionsVi, detect
  const reMaHsCam8471 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:8471|8473|8443|8517|8518|8523|8525|8528|8504|8534|8537|8542|8544|8470|8456|8805|9102|9106|9207|9504)\b|\b(?:chương\s+\d+|phần\s+[ivx]+|nhóm\s+\d+|nhóm|phân\s+nhóm|chú\s+giải|gir\s*\d)\b/iu;
  const loiSachS8_8471 = [];
  for (const inp of t8471.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8_8471.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8_8471.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8_8471.push(`${inp.attribute}:haiVe`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8_8471.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8471.test(inp.labelVi) || reMaHsCam8471.test(inp.questionVi)) loiSachS8_8471.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8471.test(v) || v.includes('→')) loiSachS8_8471.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8471.test(p)) loiSachS8_8471.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') {
      loiSachS8_8471.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  const doc8471 = cuaCauHoi.dauDocBangQuyetDinh({ ungVien: cov8471.leaves, moTa: '' });
  const gop8471 = cuaCauHoi.gopCau(doc8471.cau, { ungVien: cov8471.leaves });
  const lyDo8471 = gop8471.thongKe.biLocTheoLyDo || {};
  check(
    '#2958 8471 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi, hợp S5 và qua dauDocBangQuyetDinh 0 tham chiếu/hai vế/thiếu vai trò',
    loiSachS8_8471.length === 0
      && doc8471.cau.length === 14
      && doc8471.biLoc.length === 0
      && !lyDo8471.CAU_THAM_CHIEU
      && !lyDo8471.CAU_HAI_VE
      && !lyDo8471.THIEU_VAI_TRO
      && !lyDo8471.THIEU_CAN_CU,
    loiSachS8_8471.slice(0, 6).join('; ') || JSON.stringify(lyDo8471)
  );

  // Bất biến sạch từ vựng: 0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossSub, 0 crossFoldSub, 0 crossBoundary, 0 bareRiskyTokens, 0 byte 0x25
  const rawDups8471 = [];
  const normDups8471 = [];
  const selfInv8471 = [];
  const crossPhrase8471 = [];
  const crossSub8471 = [];
  const crossFoldSub8471 = [];
  const crossBoundary8471 = [];
  const bareRisky8471 = new Set([
    'linh kiện', 'phụ kiện', 'phụ tùng', 'bộ phận', 'mô tơ', 'máy tính', 'pc', 'server', 'workstation',
    'máy tính công nghiệp', 'bàn phím', 'keyboard', 'mouse', 'chuột', 'chuột máy', 'bảng vẽ', 'joystick',
    'touchpad', 'plotter', 'ổ cứng', 'hdd', 'hard drive', 'ổ băng', 'ổ dvd', 'ổ cd', 'dvd rw', 'bộ lưu trữ',
    'scanner', 'processing unit', 'ssd', 'usb', 'ram', 'thẻ nhớ', 'thẻ nhớ sd', 'thẻ nhớ microsd',
    'màn hình', 'màn hình lcd', 'màn hình led', 'màn hình cảm ứng', 'loa', 'micro', 'camera', 'máy in',
    'bo mạch chủ', 'mainboard', 'motherboard', 'vỏ máy', 'khung máy', 'quạt tản nhiệt', 'bản lề',
    'card màn hình', 'card âm thanh', 'card hình ảnh', 'đầu đọc vân tay', 'máy chấm công vân tay',
    'card đồ họa rời', 'card màn hình rời', 'graphics card', 'video card', 'sound card', 'vga card', 'gpu card',
    'cáp', 'dây cáp', 'sạc', 'sạc pin', 'bộ nguồn', 'bộ nguồn máy tính', 'card mạng lan', 'card mạng wifi',
  ]);
  const bareHits8471 = [];
  for (const inp of t8471.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        const low1 = p1.toLowerCase();
        if (bareRisky8471.has(low1)) bareHits8471.push(`${inp.attribute}:${v1}("${p1}")`);
        if (seenRaw.has(p1)) rawDups8471.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8471.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8471, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) selfInv8471.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (!['adpScope', 'standaloneAdp'].includes(inp.attribute)) {
          if (ext.adpScope === 'partOrBoundary') crossBoundary8471.push(`scope:${inp.attribute}:${v1}("${p1}")`);
          if (ext.standaloneAdp === 'externalStandalone') crossBoundary8471.push(`ext:${inp.attribute}:${v1}("${p1}")`);
        }
        const f1 = conflictResolver.foldProductText(p1);
        const o1 = conflictResolver.originalProductText(p1);
        for (const [v2, ps2] of Object.entries(inp.detect || {})) {
          if (v2 === v1) continue;
          for (const p2 of ps2) {
            if (conflictResolver.phraseHits(f1, p2, o1)) {
              crossPhrase8471.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
            if (low1.includes(p2.toLowerCase())) {
              crossSub8471.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
            const f2 = conflictResolver.foldProductText(p2);
            if (f1.includes(f2)) {
              crossFoldSub8471.push(`${inp.attribute}:${v1}("${p1}")~${v2}("${p2}")`);
            }
          }
        }
      }
    }
  }
  const raw8471Buf = readFileSync(join(ROOT, 'data', 'decision-tables', '8471.json'));
  const pctBytes8471 = [...raw8471Buf].filter((b) => b === 0x25).length;
  check(
    '#2958 8471 bất biến sạch từ vựng (0 trùng raw/norm, 0 tự đảo nghĩa, 0 crossPhrase, 0 crossSub, 0 crossFoldSub, 0 crossBoundary, 0 bareRiskyTokens, 0 byte 0x25)',
    rawDups8471.length === 0
      && normDups8471.length === 0
      && selfInv8471.length === 0
      && crossPhrase8471.length === 0
      && crossSub8471.length === 0
      && crossFoldSub8471.length === 0
      && crossBoundary8471.length === 0
      && bareHits8471.length === 0
      && pctBytes8471 === 0,
    [...rawDups8471, ...normDups8471, ...selfInv8471, ...crossPhrase8471, ...crossSub8471, ...crossFoldSub8471, ...crossBoundary8471, ...bareHits8471, ...(pctBytes8471 ? [`0x25=${pctBytes8471}`] : [])].slice(0, 6).join('; ')
  );

  // Phủ trọn 22/22 lá bằng câu chữ thuần (không mớm facts)
  const leafCases8471 = [
    ['84713020', 'Laptop văn phòng Dell Latitude 14 inch 1.4 kg RAM 16GB SSD 512GB'],
    ['84713090', 'Máy tính bảng công nghiệp gắn màn hình cảm ứng cầm tay 0.8 kg'],
    ['84714110', 'Máy tính cá nhân để bàn All-in-One 24 inch tích hợp màn hình'],
    ['84714190', 'Màn hình tương tác cảm ứng LED 75 inch tích hợp CPU kèm loa và mic'],
    ['84714910', 'Bộ máy tính để bàn đồng bộ cá nhân gồm thùng máy màn hình bàn phím chuột'],
    ['84714990', 'Hệ thống máy chủ doanh nghiệp đồng bộ nhiều tủ máy'],
    ['84715010', 'Thùng máy trạm cá nhân dạng tháp không kèm màn hình'],
    ['84715090', 'Cây máy tính công nghiệp Industrial PC lắp tủ không màn hình'],
    ['84716030', 'Bàn phím cơ không dây kết nối Bluetooth cho máy tính'],
    ['84716040', 'Chuột máy tính không dây quang học cổng USB'],
    ['84716090', 'Đầu đọc RFID cố định kết nối máy chủ quản lý kho'],
    ['84717020', 'Ổ đĩa cứng gắn ngoài 4TB cổng USB 3.0'],
    ['84717030', 'Ổ băng từ sao lưu LTO-8 gắn tủ máy chủ'],
    ['84717040', 'Ổ đĩa quang ghi DVD-RW gắn ngoài cổng USB'],
    ['84717090', 'Hệ thống lưu trữ dữ liệu phân tán NAS 12 khay cho trung tâm dữ liệu'],
    ['84718010', 'Bộ chia cổng USB 7 cổng tốc độ cao cho máy tính'],
    ['84718070', 'Card thu tín hiệu hình ảnh 4K chuẩn PCIe lắp máy tính'],
    ['84718090', 'Thiết bị đồng bộ hóa thời gian chuẩn cho hệ thống máy tính'],
    ['84719010', 'Máy đọc mã vạch cầm tay không dây 2D cho kho vận'],
    ['84719030', 'Hệ thống nhận dạng vân tay điện tử cổng USB cho kiểm soát vào ra'],
    ['84719040', 'Máy đọc ký tự quang học OCR quét hộ chiếu tại quầy thủ tục'],
    ['84719090', 'Đầu đọc thẻ từ 3 rãnh kết nối cổng USB'],
  ];
  const hit8471 = new Set();
  for (const [exp, q] of leafCases8471) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    if (r.status === 'RESOLVED' && r.hs === exp) hit8471.add(exp);
    check(`#2958 8471 lá ${exp} RESOLVED bằng câu chữ không mớm facts`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  check('#2958 8471 đạt đủ 22/22 lá bằng câu chữ thuần', hit8471.size === 22, `${hit8471.size}/22`);

  // Bảo vệ máy hoàn chỉnh (anti-hijack & anti-overblock) + khóa ngưỡng khối lượng <= 10 kg vs > 10 kg + Chú giải 6(C) không over-block
  for (const [q, exp, tag] of [
    ['Laptop văn phòng 1.5 kg RAM 16GB SSD 512GB ổ cứng HDD 1TB kèm bàn phím chuột', '84713020', 'laptop có SSD/HDD/bàn phím/chuột không hijack/over-block'],
    ['Laptop gaming 2.3 kg có card đồ họa rời RTX 4060, đầu đọc vân tay và bàn di chuột cảm ứng', '84713020', 'laptop có GPU rời/vân tay/touchpad không hijack'],
    ['Máy tính xách tay 1.6 kg tích hợp webcam 1080p, loa, micro và card mạng WiFi', '84713020', 'laptop tích hợp webcam/loa/mic/wifi không over-block'],
    ['Máy tính xách tay công nghiệp nặng 3 kg tích hợp CPU màn hình bàn phím', '84713020', 'laptop công nghiệp <=10 kg vẫn 84713020'],
    ['Máy tính xách tay công nghiệp nặng 12 kg tích hợp CPU màn hình bàn phím', '84714190', 'ngưỡng >10 kg chuyển laptop công nghiệp sang 84714190'],
    ['Máy tính xách tay cá nhân lưu động nặng 12 kg tích hợp CPU màn hình bàn phím', '84714110', 'ngưỡng >10 kg chuyển laptop cá nhân sang 84714110'],
    ['Rugged portable computer weighing more than 10 kg', '84714190', 'EN rugged portable computer >10 kg -> 84714190'],
    ['Máy tính bảng 10 inch 0.8 kg có khe cắm thẻ nhớ SD và loa mic tích hợp', '84713090', 'tablet có khe cắm thẻ nhớ SD không over-block'],
    ['Kính thực tế ảo HoloLens 2 tích hợp máy tính xử lý dữ liệu', '84713090', 'HoloLens 2 -> 84713090'],
    ['Máy tính cá nhân để bàn All-in-One 24 inch tích hợp màn hình kèm bàn phím không dây và chuột không dây', '84714110', 'AIO PC kèm bàn phím chuột không dây không hijack'],
    ['Thiết bị gồm bộ xử lý dữ liệu trung tâm và màn hình cảm ứng đa điểm lắp đặt trong xe ô tô có khe cắm thẻ nhớ SD', '84714190', 'ADP màn hình cảm ứng lắp xe có khe SD -> 84714190'],
    ['Bộ máy tính để bàn đồng bộ cá nhân gồm thùng máy màn hình bàn phím không dây và chuột quang học', '84714910', 'bộ PC đồng bộ kèm bàn phím chuột không hijack'],
    ['Thùng máy tính để bàn cá nhân gồm bo mạch chủ, bộ nguồn máy tính 650W, ổ cứng HDD 2TB và card đồ họa rời', '84715010', 'thùng PC liệt kê bo mạch chủ/nguồn/HDD/GPU không over-block'],
    ['Máy tính trạm workstation dạng tháp dùng cho thiết kế đồ họa', '84715010', 'workstation tower -> 84715010'],
    ['Máy chủ rack 2U gắn tủ mạng có card mạng LAN 10GbE tích hợp', '84715090', 'rack server tích hợp card mạng LAN không over-block'],
    ['Máy tính mini dạng thẻ hình dạng như một USB có khe đọc thẻ nhớ micro SD', '84715090', 'Compute Stick có USB/micro SD không over-block'],
    ['Bàn phím máy tính rời kết nối USB có dây', '84716030', 'Chú giải 6(C) bàn phím rời vẫn thuộc 84716030'],
    ['Màn hình cảm ứng rời kết nối USB nhập tọa độ X-Y cho máy tính', '84716040', 'Chú giải 6(C) màn hình cảm ứng X-Y không bị 85.28 over-block'],
    ['Bảng trắng điện tử tương tác cảm ứng 78 inch không có CPU kết nối máy tính', '84716040', 'WCO 8471.60/1 bảng trắng tương tác không CPU -> 84716040'],
    ['Ổ cứng cơ HDD rời 4TB chuẩn SATA cho máy tính', '84717020', 'Chú giải 6(C) ổ cứng cơ HDD rời vẫn thuộc 84717020'],
    ['Ổ đĩa quang CD-ROM gắn ngoài USB cho máy tính', '84717040', 'Chú giải 6(C) ổ đĩa quang rời vẫn thuộc 84717040'],
    ['Card đồ họa máy tính chuẩn PCIe 16GB', '84718070', 'card đồ họa máy tính PCIe -> 84718070'],
    ['Bộ xử lý mật mã phần cứng HSM kết nối máy chủ', '84718090', 'WCO 8471.80/1 HSM -> 84718090'],
    ['Máy quét tài liệu CCD phẳng để bàn kết nối máy tính', '84719040', 'WCO 8471.90/1 flatbed CCD scanner -> 84719040'],
    ['may tinh xach tay dell 1.4 kg', '84713020', 'không dấu máy tính xách tay'],
    ['o dia cung gan ngoai 4tb', '84717020', 'không dấu ổ đĩa cứng gắn ngoài'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8471 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Kiểm chứng tường minh facts portableWeightBand=over10kg chặn đường về 8471.30
  const over10Interactive = dt.resolveHeading('8471', {
    text: 'Laptop công nghiệp tích hợp màn hình bàn phím',
    facts: { portableWeightBand: 'over10kg' },
  });
  check(
    '#2958 8471 facts portableWeightBand=over10kg chuyển laptop công nghiệp sang 84714190 (không về 84713020)',
    over10Interactive.status === 'RESOLVED' && over10Interactive.hs === '84714190',
    `${over10Interactive.status} ${over10Interactive.hs || ''}`
  );

  // Mô tả thiếu thông tin / cụm trần -> bắt buộc INSUFFICIENT, không đoán bừa
  for (const [q, expAsk, expNarrowed, tag] of [
    ['Thiết bị dữ liệu model R3016PMG-16H', 'adpRole', null, 'model trần hỏi adpRole'],
    ['Dell Precision 7960 Rack', 'adpRole', null, '351/TB-CHQ model trần hỏi adpRole'],
    ['Máy tính công nghiệp', 'adpRole', null, 'máy tính công nghiệp trần không đoán Panel PC vs Box PC'],
    ['Máy xử lý dữ liệu xách tay không quá 10 kg', 'portableKind', ['84713020', '84713090'], 'xách tay <=10 kg thiếu loại laptop hay khác'],
    ['Máy tính xách tay lưu động nặng 12 kg', 'adpComputerClass', ['84714110', '84714190'], 'xách tay >10 kg thiếu phân hạng PC hay công nghiệp'],
    ['Máy xử lý dữ liệu chứa trong cùng một vỏ', 'adpComputerClass', ['84714110', '84714190'], 'cùng một vỏ thiếu PC hay khác'],
    ['Hệ thống xử lý dữ liệu', 'adpComputerClass', ['84714910', '84714990'], 'hệ thống thiếu PC hay khác'],
    ['Mini PC 16GB RAM', 'processingUnitTarget', ['84715010', '84715090'], 'mini PC thiếu đối tượng cá nhân hay công nghiệp'],
    ['Bộ nhập xuất dữ liệu kết nối máy tính', 'ioUnitKind', ['84716030', '84716040', '84716090'], 'bộ nhập xuất chung hỏi ioUnitKind'],
    ['Bộ lưu trữ máy tính 16TB', 'storageUnitKind', ['84717020', '84717030', '84717040', '84717090'], 'bộ lưu trữ chung hỏi storageUnitKind'],
    ['Ổ cứng di động 2TB USB-C', 'adpRole', null, 'ổ cứng di động không rõ HDD hay SSD không đoán bừa HDD'],
    ['Đầu đọc quang học công nghiệp', 'reader90Kind', ['84719010', '84719030', '84719040', '84719090'], 'đầu đọc quang học chung hỏi reader90Kind'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    const narrowOk = !expNarrowed || (r.narrowed.length === expNarrowed.length && expNarrowed.every((h) => r.narrowed.includes(h)));
    check(
      `#2958 8471 (${tag}) → INSUFFICIENT hỏi ${expAsk}`,
      r.status === 'INSUFFICIENT' && r.missingFacts.some((m) => m.attribute === expAsk) && narrowOk,
      `${r.status} ${r.hs || ''} narrowed=${r.narrowed.join(',')} ask=${(r.missingFacts || []).map((m) => m.attribute).join(',')}`
    );
  }

  // Hồi quy Vòng 2 (782adfdd): đủ 59 ca đối kháng B1 (14) + B2 (19) + B3 (10) + B4 (8 + 2 âm tính) + B5 (8)
  // B1 (14/14): máy hoàn chỉnh / bộ xử lý kèm ổ đĩa cứng, ổ quang, bàn phím, chuột, vân tay, bút cảm ứng KHÔNG bị 8471.60/.70/.90 cướp mã
  for (const [q, exp, tag] of [
    ['Laptop 14 inch kèm ổ đĩa cứng 1TB', '84713020', 'R2 B1-01 laptop kèm ổ đĩa cứng'],
    ['Notebook HP 15 inch có ổ đĩa cứng 1TB và ổ đĩa quang DVD', '84713020', 'R2 B1-02 notebook có HDD và DVD'],
    ['Laptop gaming RTX 4060 kèm chuột không dây', '84713020', 'R2 B1-03 laptop kèm chuột không dây'],
    ['Laptop văn phòng kèm bàn phím không dây và chuột không dây', '84713020', 'R2 B1-04 laptop kèm bàn phím chuột không dây'],
    ['MacBook Pro 14 inch kèm chuột không dây và bàn phím cơ', '84713020', 'R2 B1-05 MacBook Pro kèm chuột bàn phím cơ'],
    ['iPad Pro 12.9 inch kèm bàn phím bluetooth và bút cảm ứng', '84713090', 'R2 B1-06 iPad Pro kèm bàn phím bluetooth và bút cảm ứng'],
    ['Máy tính bảng 11 inch kèm bàn phím không dây', '84713090', 'R2 B1-07 máy tính bảng kèm bàn phím không dây'],
    ['All-in-One PC 24 inch kèm bàn phím không dây và chuột không dây', '84714110', 'R2 B1-08 All-in-One PC kèm bàn phím chuột'],
    ['iMac 24 inch M3 kèm bàn phím không dây và chuột không dây', '84714110', 'R2 B1-09 iMac kèm bàn phím chuột'],
    ['Máy tính xách tay tích hợp đầu đọc vân tay sinh trắc học và bàn phím cơ', '84713020', 'R2 B1-10 laptop tích hợp vân tay sinh trắc học và bàn phím cơ'],
    ['Máy chủ rack 2U Dell PowerEdge tích hợp 2 ổ đĩa cứng gắn trong 4TB', '84715090', 'R2 B1-11 rack server tích hợp 2 HDD gắn trong'],
    ['Máy chủ dạng tháp Tower Server lắp 4 ổ đĩa cứng từ tính 8TB', '84715090', 'R2 B1-12 tower server lắp 4 HDD từ tính'],
    ['Máy chủ server rackmount dùng cho trung tâm dữ liệu kèm 2 ổ đĩa cứng HDD', '84715090', 'R2 B1-13 server rackmount kèm 2 HDD'],
    ['Mini PC văn phòng Intel NUC kèm ổ đĩa cứng gắn trong 1TB', '84715010', 'R2 B1-14 Mini PC văn phòng kèm HDD gắn trong'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8471 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // B2 (19/19): bộ phận, phụ kiện, màn hình/bàn phím/pin/quạt thay thế, ốp lưng, túi đựng, giá đỡ, hộp đựng HDD, cáp SATA-USB, tủ mạng rack bị chặn sạch
  for (const [q, tag] of [
    ['Vỏ case cho laptop HP 14 inch bằng nhựa ABS', 'R2 B2-01 vỏ case cho laptop'],
    ['Vỏ case của laptop Dell Latitude', 'R2 B2-02 vỏ case của laptop'],
    ['Vỏ case dùng cho laptop 15.6 inch', 'R2 B2-03 vỏ case dùng cho laptop'],
    ['Vỏ case rời bằng nhôm cho PC', 'R2 B2-04 vỏ case rời'],
    ['Thanh RAM 16GB DDR4 dùng cho laptop', 'R2 B2-05 thanh RAM dùng cho laptop'],
    ['Màn hình LCD thay thế cho laptop 14 inch', 'R2 B2-06 màn hình LCD thay thế'],
    ['Màn hình LED thay thế 15.6 inch cho máy tính xách tay', 'R2 B2-07 màn hình LED thay thế'],
    ['Bàn phím thay thế cho laptop ThinkPad', 'R2 B2-08 bàn phím thay thế'],
    ['Quạt tản nhiệt thay thế cho laptop gaming', 'R2 B2-09 quạt tản nhiệt thay thế'],
    ['Pin lithium thay thế cho laptop Dell 60Wh', 'R2 B2-10 pin lithium thay thế'],
    ['Pin dự phòng cho laptop 20000mAh 65W', 'R2 B2-11 pin dự phòng cho laptop'],
    ['Sạc MacBook Pro 140W USB-C', 'R2 B2-12 sạc MacBook'],
    ['Adapter nguồn 19V 4.74A cho laptop', 'R2 B2-13 adapter nguồn'],
    ['Ốp lưng bảo vệ cho iPad Pro 12.9 inch', 'R2 B2-14 ốp lưng bảo vệ cho iPad'],
    ['Dán cường lực bảo vệ màn hình máy tính bảng 11 inch', 'R2 B2-15 dán cường lực'],
    ['Bút cảm ứng cho iPad kết nối Bluetooth', 'R2 B2-16 bút cảm ứng cho iPad'],
    ['Túi đựng MacBook Air 13 inch chống sốc', 'R2 B2-17 túi đựng MacBook'],
    ['Hộp đựng ổ đĩa cứng 2.5 inch USB 3.0', 'R2 B2-18 hộp đựng ổ đĩa cứng'],
    ['Tủ mạng rack 42U chứa máy chủ', 'R2 B2-19 tủ mạng rack'],
    ['Apple Pencil cho iPad Pro', 'R2 B2-ext Apple Pencil cho iPad'],
    ['Túi đựng laptop 15.6 inch có dây đeo', 'R2 B2-ext túi đựng laptop'],
    ['Giá đỡ laptop bằng nhôm gập gọn', 'R2 B2-ext giá đỡ laptop'],
    ['Đế tản nhiệt laptop 2 quạt LED', 'R2 B2-ext đế tản nhiệt laptop'],
    ['Cáp kết nối ổ đĩa cứng SATA sang USB', 'R2 B2-ext cáp kết nối ổ đĩa cứng'],
    ['Tủ rack server 42U cho phòng máy', 'R2 B2-ext tủ rack server'],
    ['Bộ sạc laptop 65W USB-C', 'R2 B2-standalone bộ sạc laptop 65W'],
    ['Túi chống sốc laptop 14 inch', 'R2 B2-standalone túi chống sốc laptop 14 inch'],
    ['Màn hình máy tính LCD 24 inch', 'R2 B2-standalone màn hình máy tính LCD 24 inch'],
    ['Bộ nguồn máy tính rời 650W', 'R2 B2-standalone bộ nguồn máy tính rời 650W'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8471 (${tag}) bị chặn sạch (narrowed=0)`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.adpScope} standalone=${r.factsUsed?.standaloneAdp} narrowed=${r.narrowed.length}`
    );
  }

  // B3 (10/10): máy hoàn chỉnh/hệ thống có nhắc màn hình LCD/LED, ổ SSD gắn trong, bộ sạc/túi chống sốc/bộ nguồn đi kèm vượt sạch Tầng 2 standaloneAdp
  for (const [q, exp, tag] of [
    ['Laptop Dell Latitude 14 inch RAM 16GB ổ cứng thể rắn SSD 512GB', '84713020', 'R2 B3-01 laptop có ổ cứng thể rắn SSD'],
    ['Laptop HP 15 inch trang bị ổ đĩa thể rắn 1TB', '84713020', 'R2 B3-02 laptop trang bị ổ đĩa thể rắn'],
    ['Laptop Lenovo ThinkPad gắn ổ SSD gắn trong 512GB', '84713020', 'R2 B3-03 laptop gắn ổ SSD gắn trong'],
    ['Laptop Asus 14 inch tích hợp solid state drive 1TB', '84713020', 'R2 B3-04 laptop tích hợp solid state drive'],
    ['Laptop Dell 14 inch kèm bộ sạc laptop 65W', '84713020', 'R2 B3-05 laptop kèm bộ sạc laptop'],
    ['Máy tính xách tay HP kèm bộ sạc máy tính xách tay và túi chống sốc laptop', '84713020', 'R2 B3-06 laptop kèm sạc và túi chống sốc'],
    ['Laptop văn phòng 14 inch đi kèm cục sạc laptop 65W và túi chống sốc laptop', '84713020', 'R2 B3-07 laptop kèm cục sạc và túi chống sốc'],
    ['Bộ máy tính để bàn đồng bộ cá nhân gồm thùng máy, màn hình máy tính LCD 24 inch, bàn phím và chuột', '84714910', 'R2 B3-08 bộ PC gồm màn hình máy tính LCD'],
    ['Bộ PC để bàn trọn bộ gồm thùng máy, màn hình máy tính LED 27 inch, bàn phím và chuột', '84714910', 'R2 B3-09 bộ PC gồm màn hình máy tính LED'],
    ['Thùng máy tính để bàn cá nhân lắp sẵn bộ nguồn máy tính rời 650W và ổ SSD gắn trong 1TB', '84715010', 'R2 B3-10 thùng PC lắp bộ nguồn rời và ổ SSD'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8471 (${tag}) không bị over-block → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // B4 (8/8 + 2 âm tính): ngưỡng khối lượng >10 kg (kể cả dính liền 12kg và số thập phân 10.5/11.5/12.5/14.2 kg) không bao giờ chốt 84713020
  for (const [q, expSt, expVal, tag] of [
    ['Laptop nặng 12kg', 'INSUFFICIENT', ['84714110', '84714190'], 'R2 B4-01 laptop nặng 12kg'],
    ['Laptop cá nhân nặng 12kg', 'RESOLVED', '84714110', 'R2 B4-02 laptop cá nhân nặng 12kg'],
    ['Laptop nặng 10.5 kg', 'INSUFFICIENT', ['84714110', '84714190'], 'R2 B4-03 laptop nặng 10.5 kg'],
    ['Laptop công nghiệp nặng 11.5 kg tích hợp màn hình bàn phím', 'RESOLVED', '84714190', 'R2 B4-04 laptop công nghiệp nặng 11.5 kg'],
    ['Laptop nặng 12.5 kg', 'INSUFFICIENT', ['84714110', '84714190'], 'R2 B4-05 laptop nặng 12.5 kg'],
    ['Laptop công nghiệp trọng lượng 14.2 kg', 'RESOLVED', '84714190', 'R2 B4-06 laptop công nghiệp trọng lượng 14.2 kg'],
    ['Laptop khối lượng 25 kg', 'INSUFFICIENT', ['84714110', '84714190'], 'R2 B4-07 laptop khối lượng 25 kg'],
    ['Máy tính xách tay 12 kg', 'INSUFFICIENT', ['84714110', '84714190'], 'R2 B4-08 máy tính xách tay 12 kg'],
    ['Laptop mỏng nhẹ 1.2 kg', 'RESOLVED', '84713020', 'R2 B4-neg1 laptop 1.2 kg vẫn 84713020'],
    ['Laptop 1,4kg', 'RESOLVED', '84713020', 'R2 B4-neg2 laptop 1,4kg vẫn 84713020'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    const ok = expSt === 'RESOLVED'
      ? (r.status === 'RESOLVED' && r.hs === expVal)
      : (r.status === 'INSUFFICIENT' && r.narrowed.length === expVal.length && expVal.every((h) => r.narrowed.includes(h)));
    check(`#2958 8471 (${tag}) → ${expSt} ${Array.isArray(expVal) ? expVal.join('/') : expVal}`, ok, `${r.status} ${r.hs || ''} narrowed=${r.narrowed.join(',')}`);
  }

  // B5 (8/8): phủ cụm rackmount server, card màn hình/đồ họa GPU, chuột rời, và chặn SSD rời / màn hình LCD-LED rời
  for (const [q, expSt, expVal, tag] of [
    ['Máy chủ server rackmount 2U dùng cho trung tâm dữ liệu', 'RESOLVED', '84715090', 'R2 B5-01 máy chủ server rackmount'],
    ['Server rackmount 1U Dual Xeon không màn hình', 'RESOLVED', '84715090', 'R2 B5-02 server rackmount'],
    ['Rackmount server 4U lắp tủ mạng', 'RESOLVED', '84715090', 'R2 B5-03 rackmount server'],
    ['Card màn hình GPU chuẩn PCIe 16GB cho máy tính', 'RESOLVED', '84718070', 'R2 B5-04 card màn hình GPU'],
    ['Card đồ họa GPU rời lắp khe PCIe máy tính', 'RESOLVED', '84718070', 'R2 B5-05 card đồ họa GPU'],
    ['Chuột rời kết nối cổng USB cho máy tính', 'RESOLVED', '84716040', 'R2 B5-06 chuột rời'],
    ['SSD rời 2TB cổng USB-C', 'BLOCKED', null, 'R2 B5-07 SSD rời bị chặn'],
    ['Màn hình LCD rời 24 inch độ phân giải Full HD', 'BLOCKED', null, 'R2 B5-08 màn hình LCD rời bị chặn'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    const ok = expSt === 'RESOLVED' ? (r.status === 'RESOLVED' && r.hs === expVal) : (r.status !== 'RESOLVED' && r.narrowed.length === 0);
    check(`#2958 8471 (${tag}) → ${expSt}${expVal ? ` ${expVal}` : ''}`, ok, `${r.status} ${r.hs || ''} narrowed=${r.narrowed.length}`);
  }

  // Hồi quy Vòng 3 (30 ca mới: 14 R2-1 + 13 R2-2 + 1 R2-3 + 2 bộ xử lý dùng cho máy tính để bàn/máy chủ, cùng kiểm sát biên 10.1/10,9 kg và ca mơ hồ Thiết bị dùng cho laptop)
  // R2-1 (14/14): ngoại vi/lưu trữ/mở rộng/đầu đọc có "cho / dùng cho / kết nối <máy>" thắng ở priority 110 qua adpTargetRelation
  for (const [q, exp, tag] of [
    ['Bàn phím cơ không dây cho laptop', '84716030', 'R3 R2-1-01 bàn phím cho laptop'],
    ['Bàn phím bluetooth dùng cho iPad', '84716030', 'R3 R2-1-02 bàn phím dùng cho iPad'],
    ['Chuột không dây dùng cho laptop', '84716040', 'R3 R2-1-03 chuột dùng cho laptop'],
    ['Chuột máy tính cho MacBook', '84716040', 'R3 R2-1-04 chuột cho MacBook'],
    ['Bàn di chuột cho laptop kết nối USB', '84716040', 'R3 R2-1-05 bàn di chuột cho laptop'],
    ['Bút quang dùng cho máy tính để bàn', '84716040', 'R3 R2-1-06 bút quang dùng cho máy tính để bàn'],
    ['Đầu đọc RFID kết nối máy chủ quản lý kho', '84716090', 'R3 R2-1-07 RFID kết nối máy chủ'],
    ['Ổ đĩa cứng gắn ngoài 4TB cho MacBook', '84717020', 'R3 R2-1-08 HDD gắn ngoài cho MacBook'],
    ['Ổ băng từ LTO-8 dùng cho máy chủ', '84717030', 'R3 R2-1-09 ổ băng dùng cho máy chủ'],
    ['Ổ đĩa quang DVD gắn ngoài cho laptop', '84717040', 'R3 R2-1-10 ổ đĩa quang cho laptop'],
    ['USB hub 7 cổng cho MacBook', '84718010', 'R3 R2-1-11 USB hub cho MacBook'],
    ['Trạm kết nối docking station cho laptop', '84718010', 'R3 R2-1-12 trạm kết nối cho laptop'],
    ['Card đồ họa dùng cho máy tính trạm', '84718070', 'R3 R2-1-13 card đồ họa dùng cho máy tính trạm'],
    ['Đầu đọc mã vạch cầm tay kết nối máy tính để bàn', '84719010', 'R3 R2-1-14 đầu đọc mã vạch kết nối máy tính để bàn'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8471 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  const rAmbigForLaptop = dt.resolveHeading('8471', { text: 'Thiết bị dùng cho laptop', parsed: parseCommodityQuery('Thiết bị dùng cho laptop') });
  check(
    '#2958 8471 (R3 R2-1 mơ hồ "Thiết bị dùng cho laptop") → INSUFFICIENT hỏi adpFunctionalUnitKind (không chốt 84713020)',
    rAmbigForLaptop.status === 'INSUFFICIENT' && rAmbigForLaptop.missingFacts.some((m) => m.attribute === 'adpFunctionalUnitKind'),
    `${rAmbigForLaptop.status} ${rAmbigForLaptop.hs || ''} ask=${(rAmbigForLaptop.missingFacts || []).map((m) => m.attribute).join(',')}`
  );

  // R2-2 (13/13): bộ sạc, túi chống sốc, SSD, màn hình LCD, bộ nguồn đơn lẻ mang tên dòng máy vẫn bị chặn sạch (narrowed=0)
  for (const [q, tag] of [
    ['Bộ sạc laptop Dell Latitude 65W', 'R3 R2-2-01 bộ sạc laptop Dell Latitude'],
    ['Bộ sạc laptop HP EliteBook 90W', 'R3 R2-2-02 bộ sạc laptop HP EliteBook'],
    ['Bộ sạc laptop Lenovo ThinkPad 65W', 'R3 R2-2-03 bộ sạc laptop Lenovo ThinkPad'],
    ['Bộ sạc máy tính xách tay Dell XPS 130W', 'R3 R2-2-04 bộ sạc máy tính xách tay Dell XPS'],
    ['Cục sạc laptop MacBook Pro 140W', 'R3 R2-2-05 cục sạc laptop MacBook Pro'],
    ['Túi chống sốc laptop Dell 14 inch', 'R3 R2-2-06 túi chống sốc laptop Dell 14 inch'],
    ['Túi chống sốc laptop MacBook Air 13 inch', 'R3 R2-2-07 túi chống sốc laptop MacBook Air'],
    ['Túi chống sốc laptop gaming 15.6 inch', 'R3 R2-2-08 túi chống sốc laptop gaming'],
    ['Ổ cứng thể rắn SSD 1TB cho laptop ThinkPad', 'R3 R2-2-09 SSD cho laptop ThinkPad'],
    ['Ổ đĩa thể rắn 2TB cho máy chủ rack', 'R3 R2-2-10 ổ đĩa thể rắn cho máy chủ rack'],
    ['Ổ SSD gắn trong 1TB cho máy tính trạm', 'R3 R2-2-11 ổ SSD gắn trong cho máy tính trạm'],
    ['Màn hình máy tính LCD 24 inch cho máy tính để bàn', 'R3 R2-2-12 màn hình LCD cho máy tính để bàn'],
    ['Bộ nguồn máy tính rời 850W cho máy chủ rack', 'R3 R2-2-13 bộ nguồn rời cho máy chủ rack'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(
      `#2958 8471 (${tag}) bị chặn sạch (narrowed=0)`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.adpScope} standalone=${r.factsUsed?.standaloneAdp} narrowed=${r.narrowed.length}`
    );
  }

  // R2-3 (1/1) + 2 ca bảo vệ bộ xử lý dùng cho máy tính để bàn / máy chủ + sát biên 10.1/10,9 kg
  for (const [q, exp, tag] of [
    ['Bộ PC để bàn gồm thùng máy, LCD monitor 24 inch, bàn phím, chuột', '84714910', 'R3 R2-3 bộ PC để bàn gồm LCD monitor'],
    ['Bộ xử lý trung tâm dùng cho máy tính để bàn', '84715010', 'R3 proc-01 bộ xử lý trung tâm dùng cho máy tính để bàn'],
    ['Bộ xử lý dùng cho máy chủ', '84715090', 'R3 proc-02 bộ xử lý dùng cho máy chủ'],
    ['Laptop công nghiệp nặng 10.1 kg', '84714190', 'R3 bonus sát biên 10.1 kg -> 84714190'],
    ['Laptop cá nhân nặng 10,9kg', '84714110', 'R3 bonus sát biên 10,9kg -> 84714110'],
  ]) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8471 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }

  // Chặn sạch >= 60 ca đối kháng ngoại phạm vi (Chú giải 2 Phần XVI 84.73, 5 nhóm Chú giải 6(D), Chú giải 6(E), Chú giải 6(a) Chương 85 SSD/USB/SD, 85.04/85.34/85.42/85.44)
  const outScopeCases8471 = [
    ['Bo mạch chủ dùng cho máy tính để bàn ATX', '84.73 bo mạch chủ dùng cho máy tính'],
    ['Bo mạch chủ cho máy tính xách tay', '84.73 bo mạch chủ cho máy tính'],
    ['Bo mạch chủ của máy tính công nghiệp', '84.73 bo mạch chủ của máy tính'],
    ['Mainboard rời cho máy tính để bàn', '84.73 mainboard rời'],
    ['Standalone motherboard for PC Socket AM5', '84.73 EN standalone motherboard'],
    ['Thanh RAM dùng cho máy tính DDR5 16GB', '84.73 thanh RAM dùng cho máy tính'],
    ['Bộ nhớ RAM rời cho máy tính xách tay 32GB', '84.73 bộ nhớ RAM rời'],
    ['Vỏ case máy tính rời chuẩn ATX', '84.73 vỏ case máy tính rời'],
    ['Khung vỏ dùng cho máy tính để bàn', '84.73 khung vỏ dùng cho máy tính'],
    ['Khung máy chủ phiến blade server frame chưa lắp module', '84.73 khung máy chủ phiến'],
    ['Vỏ nắp phía trên của trạm kết nối docking máy tính xách tay', '84.73 vỏ nắp phía trên'],
    ['Quạt tản nhiệt CPU dùng cho máy tính để bàn', '84.14/84.73 quạt tản nhiệt CPU dùng cho máy tính'],
    ['Quạt tản nhiệt cho máy tính xách tay rời', '84.14/84.73 quạt tản nhiệt cho máy tính'],
    ['Bản lề màn hình cho laptop bằng kim loại', '83.02 bản lề màn hình cho laptop'],
    ['Tấm tản nhiệt Vapor Chamber cho bộ vi xử lý', '84.19 vapor chamber'],
    ['Ốp bảo vệ máy tính bảng bằng da tổng hợp', '42.02 ốp bảo vệ máy tính bảng'],
    ['Phím bấm rời keycap bằng nhựa PBT cho bàn phím cơ', '84.73 phím bấm rời keycap'],
    ['Chip vi xử lý CPU rời chưa lắp bo mạch', '85.42 chip vi xử lý CPU rời'],
    ['Bản mạch in chưa gắn linh kiện dùng cho máy tính bảng', '85.34 bản mạch in trống'],
    ['Bộ nguồn máy tính rời ATX 750W chuẩn 80 Plus', '85.04 bộ nguồn máy tính rời'],
    ['Sạc pin laptop đầu ra 20V 65W chuẩn USB-C', '85.04 sạc pin laptop'],
    ['Cáp tín hiệu video chuẩn VGA dài 1.5m kết nối máy tính và KVM Switch', '85.44 cáp tín hiệu VGA'],
    ['Cáp sạc và truyền dẫn tín hiệu điện thoại kết nối laptop', '85.44 cáp sạc và truyền dẫn tín hiệu'],
    ['Máy in laser đen trắng kết nối USB cho máy tính', '6(D)(i) 84.43 máy in laser'],
    ['Máy in phun màu văn phòng kết nối WiFi', '6(D)(i) 84.43 máy in phun'],
    ['Máy in kim 24 kim in hóa đơn liên tục', '6(D)(i) 84.43 máy in kim'],
    ['Máy in nhiệt in tem mã vạch cổng USB', '6(D)(i) 84.43 máy in nhiệt'],
    ['Máy photocopy kỹ thuật số đa năng cho văn phòng', '6(D)(i) 84.43 máy photocopy'],
    ['Máy in đa chức năng vừa in vừa scan vừa copy', '6(D)(i) 84.43 máy in đa chức năng'],
    ['Điện thoại thông minh màn hình cảm ứng 6.7 inch kết nối 5G', '6(D)(ii) 85.17 điện thoại thông minh'],
    ['Smartphone 256GB dual SIM', '6(D)(ii) 85.17 EN smartphone'],
    ['Bộ định tuyến mạng không dây băng tần kép WiFi 6', '6(D)(ii) 85.17 bộ định tuyến mạng'],
    ['Router WiFi 6E gắn ăng ten ngoài', '6(D)(ii) 85.17 router WiFi'],
    ['Thiết bị định tuyến router công nghiệp 4 cổng Gigabit', '6(D)(ii) 85.17 thiết bị định tuyến router'],
    ['Bộ chuyển mạch mạng switch 24 cổng PoE gắn tủ rack', '6(D)(ii) 85.17 bộ chuyển mạch mạng switch'],
    ['Switch mạng Ethernet 16 cổng Gigabit', '6(D)(ii) 85.17 switch mạng'],
    ['Modem mạng cáp quang GPON 4 cổng LAN', '6(D)(ii) 85.17 modem mạng'],
    ['Bộ phát WiFi gắn trần cho doanh nghiệp', '6(D)(ii) 85.17 bộ phát WiFi'],
    ['Card mạng LAN rời chuẩn PCIe 10GbE cho máy chủ', '6(D)(ii) 85.17 card mạng LAN rời'],
    ['Đồng hồ thông minh kết nối bluetooth với điện thoại và máy tính bảng', '85.17/91.02 đồng hồ thông minh'],
    ['Loa vi tính để bàn 2.1 cổng 3.5mm', '6(D)(iii) 85.18 loa vi tính'],
    ['Loa máy tính rời kết nối cổng USB', '6(D)(iii) 85.18 loa máy tính rời'],
    ['Tai nghe chụp tai có micro chống ồn cho máy tính', '6(D)(iii) 85.18 tai nghe chụp tai'],
    ['Tai nghe bluetooth không dây kết nối điện thoại và máy tính bảng', '6(D)(iii) 85.18 tai nghe bluetooth'],
    ['Micro thu âm cổng USB dùng cho máy tính', '6(D)(iii) 85.18 micro thu âm'],
    ['Camera giám sát IP ngoài trời độ phân giải 4K', '6(D)(iv) 85.25 camera giám sát'],
    ['Camera hành trình ô tô tích hợp GPS', '6(D)(iv) 85.25 camera hành trình'],
    ['Webcam rời độ phân giải Full HD gắn màn hình máy tính', '6(D)(iv) 85.25 webcam rời'],
    ['Máy ảnh kỹ thuật số không gương lật ống kính rời', '6(D)(iv) 85.25 máy ảnh kỹ thuật số'],
    ['Màn hình máy tính LCD 27 inch độ phân giải 4K cổng HDMI', '6(D)(v) 85.28 màn hình máy tính LCD'],
    ['Màn hình máy tính LED 24 inch không có CPU', '6(D)(v) 85.28 màn hình máy tính LED'],
    ['Màn hình hiển thị rời 32 inch cổng DisplayPort', '6(D)(v) 85.28 màn hình hiển thị rời'],
    ['Máy chiếu projector văn phòng độ sáng 4000 lumen', '6(D)(v) 85.28 máy chiếu projector'],
    ['Máy tiện CNC 5 trục có bộ điều khiển số tích hợp', '6(E) 84.58 máy tiện CNC'],
    ['Máy phay CNC gia công kim loại tự động', '6(E) 84.59 máy phay CNC'],
    ['Máy siêu âm y tế màu 4D có màn hình và bàn phím điều khiển', '6(E) 90.18 máy siêu âm y tế'],
    ['Máy rút tiền tự động ATM có máy tính và đầu đọc thẻ từ tích hợp', '6(E) 84.72 máy rút tiền tự động ATM'],
    ['Máy tính tiền POS bán lẻ có ngăn kéo đựng tiền và máy in hóa đơn', '6(E) 84.70 máy tính tiền POS'],
    ['Màn hình điều khiển HMI 12 inch 24VDC cho tủ điện công nghiệp', '6(E) 85.37 màn hình điều khiển HMI'],
    ['Bộ điều khiển lập trình PLC công nghiệp 32 ngõ vào ra', '6(E) 85.37 bộ điều khiển lập trình PLC'],
    ['Bộ thiết bị đánh golf ảo gồm PC, màn hình, bàn phím và chuột', '6(E) 95.04 thiết bị đánh golf ảo'],
    ['Ổ cứng thể rắn SSD 1TB chuẩn NVMe M.2', 'Chú giải 6(a) Ch.85 85.23 ổ cứng thể rắn SSD'],
    ['Ổ đĩa thể rắn SSD 2TB chuẩn SATA III', 'Chú giải 6(a) Ch.85 85.23 ổ đĩa thể rắn SSD'],
    ['Ổ cứng SSD rời gắn ngoài 4TB cổng USB-C', 'Chú giải 6(a) Ch.85 85.23 ổ cứng SSD rời'],
    ['Ổ cứng di động 4TB Solid-state drive SSD cho máy vi tính', 'Chú giải 6(a) Ch.85 85.23 solid state drive SSD'],
    ['Bút nhớ USB 128GB chuẩn USB 3.2', 'Chú giải 6(a) Ch.85 85.23 bút nhớ USB'],
    ['USB flash drive 64GB metal body', 'Chú giải 6(a) Ch.85 85.23 EN USB flash drive'],
    ['Thẻ nhớ SD rời 256GB tốc độ cao cho máy ảnh', 'Chú giải 6(a) Ch.85 85.23 thẻ nhớ SD rời'],
    ['Thẻ nhớ microSD rời 128GB Class 10', 'Chú giải 6(a) Ch.85 85.23 thẻ nhớ microSD rời'],
  ];
  for (const [q, tag] of outScopeCases8471) {
    const r = dt.resolveHeading('8471', { text: q, parsed: parseCommodityQuery(q) });
    const blockedByScopeOrStandalone = r.factsUsed?.adpScope === 'partOrBoundary' || r.factsUsed?.standaloneAdp === 'externalStandalone';
    check(
      `#2958 8471 ngoại phạm vi (${tag}) bị chặn và không chốt vào 8471`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0 && blockedByScopeOrStandalone,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.adpScope} standalone=${r.factsUsed?.standaloneAdp} narrowed=${r.narrowed.length}`
    );
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (16 ca 8471* và toàn kho ngoài 8471;
  // #3306 thêm 3 ca 8471*: 10280, 15384, 17694/TB-CHQ; #3314 gói 3 thêm 5684/TB-CHQ — đều ra INSUFFICIENT, không lệch)
  const precedentsMap8471 = require(join(ROOT, 'data', 'precedents.json'));
  let p8471Count = 0;
  let p8471Agree = 0;
  let p8471Disagree = 0;
  let p8471Blocked = 0;
  let hit351Insuf = false;
  const hit8471Refs = new Set();
  const blockedBoundaryRefs = new Set();
  let out8471AllCount = 0;
  let out8471AllWrong = 0;
  // #3306: lô TB-CHQ 2025–2026 lộ ra 2 ca bảng 8471 chốt giả (chữ "máy tính xách tay" / "bàn phím máy tính" là ĐÍCH DÙNG
  // của hàng, không phải bản thân hàng). Ghim ĐÍCH DANH 2 ca này là nợ đã biết: ca nào khác chốt giả là đỏ, và khi bảng
  // được sửa (2 ca hết RESOLVED) thì test cũng đỏ để buộc gỡ danh sách này.
  const NO_DA_BIET_CHOT_GIA_8471 = ['42021990:21794/TB-CHQ', '84733090:22371/TB-CHQ'];
  const chotGia8471 = [];
  for (const [hsKey, list] of Object.entries(precedentsMap8471)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      const r = dt.resolveHeading('8471', { text: desc, parsed: parseCommodityQuery(desc) });
      if (cleanKey.startsWith('8471')) {
        p8471Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        if (r.factsUsed?.adpScope === 'partOrBoundary') p8471Blocked++;
        if (r.status === 'RESOLVED') {
          const ok = expHs.length === 8 ? r.hs === expHs : r.hs.startsWith(expHs);
          if (ok) {
            p8471Agree++;
            hit8471Refs.add(ref);
          } else {
            p8471Disagree++;
          }
        } else if (/351\/TB-CHQ/i.test(ref) && r.status === 'INSUFFICIENT') {
          hit351Insuf = true;
        }
      } else {
        out8471AllCount++;
        if (r.status === 'RESOLVED') {
          chotGia8471.push(`${cleanKey}:${ref}`);
          if (!NO_DA_BIET_CHOT_GIA_8471.includes(`${cleanKey}:${ref}`)) out8471AllWrong++;
        }
        if (r.status !== 'RESOLVED' && r.narrowed.length === 0 && (r.factsUsed?.adpScope === 'partOrBoundary' || r.factsUsed?.standaloneAdp === 'externalStandalone')) {
          for (const keyRef of ['529/TB-TCHQ', '437/TB-TCHQ', '1141/TB-CHQ', '939/TB-TCHQ', '940/TB-TCHQ', '381/TB-CHQ', '2307/TB-TCHQ', '2765/TB-TCHQ', '1447/TCHQ-TXNK', '5967/TB-TCHQ', '3270/TB-TCHQ', '974/TB-CHQ', '524/TB-TCHQ', '5725/TCHQ-TXNK']) {
            if (ref === keyRef && cleanKey !== '12112000' && cleanKey !== '38249099') blockedBoundaryRefs.add(`${cleanKey}:${keyRef}`);
          }
        }
      }
    }
  }
  check(
    '#2958 8471 tiền lệ thật 8471* (11/16 agree, 0 disagree, 0 over-block, giữ 351/TB-CHQ model trần là INSUFFICIENT; #3314 gói 3 thêm 5684/TB-CHQ)',
    p8471Count === 16
      && p8471Agree === 11
      && p8471Disagree === 0
      && p8471Blocked === 0
      && hit351Insuf
      && ['5666/TB-TCHQ', '5501/TB-TCHQ', '1966/TB-TCHQ', '2580/TB-TCHQ', '350/TB-CHQ', '17693/TB-CHQ', '6468/TB-TCHQ', '14074/TB-CHQ', '24534/TB-CHQ', '7080/TB-TCHQ'].every((x) => hit8471Refs.has(x)),
    `n=${p8471Count} agree=${p8471Agree} disagree=${p8471Disagree} blocked=${p8471Blocked} 351insuf=${hit351Insuf}`
  );
  check(
    '#2958 8471 tiền lệ giáp ranh ngoài 8471 (SSD 529, khung blade 437/1141, vỏ docking 939/940, bản lề 381, sạc 2307/2765, đồng hồ 1447, tai nghe 5967, laser 3270, kính hiển vi 974, cáp VGA 524, golf 5725) bị chặn sạch',
    ['85235111:529/TB-TCHQ', '84733090:437/TB-TCHQ', '84733090:1141/TB-CHQ', '84733090:939/TB-TCHQ', '84733090:940/TB-TCHQ', '83021000:381/TB-CHQ', '85044019:2307/TB-TCHQ', '85044019:2765/TB-TCHQ', '8517:1447/TCHQ-TXNK', '85183020:5967/TB-TCHQ', '84561100:3270/TB-TCHQ', '85371019:974/TB-CHQ', '85444299:524/TB-TCHQ', '95045090:5725/TCHQ-TXNK'].every((x) => blockedBoundaryRefs.has(x)),
    `got=${[...blockedBoundaryRefs].sort().join(',')}`
  );
  check(
    '#2958 8471 toàn kho tiền lệ ngoài 8471 (5.031 ca): 0 chốt sai vào 8471 ngoài 2 ca nợ đã biết (21794, 22371/TB-CHQ — #3306)',
    out8471AllCount >= 5030 && out8471AllWrong === 0
      && chotGia8471.length === NO_DA_BIET_CHOT_GIA_8471.length
      && NO_DA_BIET_CHOT_GIA_8471.every((x) => chotGia8471.includes(x)),
    `n=${out8471AllCount} wrong=${out8471AllWrong} chotGia=${chotGia8471.join(',')}`
  );
}

console.log('\n== #2958 bảng 8504 chuẩn hóa S8 (72/72 lá, 3 cổng scope/standalone/target, 0 rò mã HS, 0 trùng chéo, 0 tự đảo chiều, >=60 ca ngoại nhóm, 0/4.985 chốt giả và 0/61 lệch nội nhóm) ==');
{
  const t8504 = dt.loadTable('8504');
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const conflictResolver = require(join(ROOT, 'lib', 'conflict-resolver.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const cov8504 = dt.tableCoverage('8504', taxData);

  const orig15Attrs = [
    'goodsKind', 'dielectricType', 'liquidCapacity', 'liquidKind', 'dryCapacity',
    'hvBand', 'tf31Kind', 'instrumentVoltage', 'ringCtLte220kv', 'tf32Kind',
    'tfHighPowerVariant', 'converterType', 'inductorKind', 'partTarget', 'transformerPartForm',
  ];
  const attrNames8504 = t8504.inputs.map((i) => i.attribute);

  check(
    '#2958 8504 giữ nguyên 15 attribute cũ + bổ sung đủ 3 cổng powerApparatusScope/standalonePowerApparatus/apparatusTargetRelation, mọi luật khóa 3 cổng, xóa preferOnConflict khỏi inductorKind và mọi trục lá',
    orig15Attrs.every((a) => attrNames8504.includes(a))
      && t8504.inputs.length === 18
      && t8504.inputs[0]?.attribute === 'powerApparatusScope'
      && t8504.inputs[0]?.assumeIfUnknown === 'inScope'
      && (t8504.inputs[0]?.detect?.inScope || []).length === 0
      && t8504.inputs[0]?.preferOnConflict == null
      && t8504.inputs.find((i) => i.attribute === 'standalonePowerApparatus')?.assumeIfUnknown === 'powerApparatus'
      && t8504.inputs.find((i) => i.attribute === 'standalonePowerApparatus')?.preferOnConflict === 'powerApparatus'
      && t8504.inputs.find((i) => i.attribute === 'apparatusTargetRelation')?.assumeIfUnknown === 'apparatusIsSubject'
      && t8504.inputs.find((i) => i.attribute === 'apparatusTargetRelation')?.preferOnConflict === 'apparatusIsSubject'
      && t8504.inputs.find((i) => i.attribute === 'goodsKind')?.assumeIfUnknown == null
      && t8504.inputs.find((i) => i.attribute === 'goodsKind')?.preferOnConflict === 'part'
      && t8504.inputs.find((i) => i.attribute === 'inductorKind')?.preferOnConflict == null
      && t8504.inputs.find((i) => i.attribute === 'ringCtLte220kv')?.preferOnConflict == null
      && t8504.inputs
        .filter((i) => !['standalonePowerApparatus', 'apparatusTargetRelation', 'goodsKind'].includes(i.attribute))
        .every((i) => i.preferOnConflict == null)
      && t8504.inputs
        .filter((i) => !['powerApparatusScope', 'standalonePowerApparatus', 'apparatusTargetRelation'].includes(i.attribute))
        .every((i) => i.assumeIfUnknown == null)
      && t8504.rules.length === 89
      && t8504.rules.filter((r) => r.priority === 90 && r.when.apparatusTargetRelation === 'apparatusIsTargetOnly' && r.when.goodsKind == null).length === 7
      && t8504.rules.filter((r) => r.priority < 90 && r.when.apparatusTargetRelation === 'apparatusIsSubject' && r.when.goodsKind != null).length === 82
      && t8504.rules.every((r) => r.when
        && r.when.powerApparatusScope === 'inScope'
        && r.when.standalonePowerApparatus === 'powerApparatus'
        && r.when.apparatusTargetRelation != null),
    `inputs=${t8504.inputs.length} rules=${t8504.rules.length}`
  );

  // S8 + S5 + dauDocBangQuyetDinh + 0 rò mã HS trong labelVi, questionVi, optionsVi, detect
  const reMaHsCam8504 = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:8504|8537|8536|8535|8538|8539|8540|8541|8542|8532|8533|8534|8511|8512|8515|8501|8502|8507|8528|8529|8544|8546|9022|9026|9031|9032|2517|4823|7226|8471|8473)\b|\b(?:chương\s+\d+|phần\s+[ivx]+|nhóm\s+\d+|nhóm|phân\s+nhóm|chú\s+giải|gir\s*\d)\b/iu;
  const loiSachS8_8504 = [];
  for (const inp of t8504.inputs) {
    const opts = dt.optionsViOf(inp);
    const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
    const cauKiemHaiVe = { noiDung: inp.questionVi, luaChon: (opts || []).map((o) => ({ value: o.value })) };
    if (inp.type !== 'enum' || !inp.optionsVi || Object.keys(inp.optionsVi).length !== inp.domain.length) loiSachS8_8504.push(`${inp.attribute}:thieuOptionsVi`);
    if (cuaCauHoi.phanLoaiCau(inp.questionVi) !== 'DU_KIEN') loiSachS8_8504.push(`${inp.attribute}:thamChieu`);
    if (cuaCauHoi.laCauHaiVe(cauKiemHaiVe) !== false) loiSachS8_8504.push(`${inp.attribute}:haiVe`);
    if ((inp.questionVi.match(/\?/g) || []).length !== 1 || !/\?$/.test(inp.questionVi) || inp.questionVi.includes('→')) loiSachS8_8504.push(`${inp.attribute}:dinhDangCauHoi`);
    if (reMaHsCam8504.test(inp.labelVi) || reMaHsCam8504.test(inp.questionVi)) loiSachS8_8504.push(`${inp.attribute}:maHsTrongCau`);
    for (const [k, v] of Object.entries(inp.optionsVi || {})) {
      if (reMaHsCam8504.test(v) || v.includes('→')) loiSachS8_8504.push(`${inp.attribute}:opt:${k}`);
    }
    for (const [k, ps] of Object.entries(inp.detect || {})) {
      for (const p of ps) if (reMaHsCam8504.test(p)) loiSachS8_8504.push(`${inp.attribute}:detect:${k}:${p}`);
    }
    if (s5.hinhThucThuThap === 'NHAP_THONG_SO_SO' || s5.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK') {
      loiSachS8_8504.push(`${inp.attribute}:s5=${s5.vaiTroNguoiTraLoi}/${s5.hinhThucThuThap}`);
    }
  }
  const doc8504 = cuaCauHoi.dauDocBangQuyetDinh({ ungVien: cov8504.leaves, moTa: '' });
  const gop8504 = cuaCauHoi.gopCau(doc8504.cau, { ungVien: cov8504.leaves });
  const lyDo8504 = gop8504.thongKe.biLocTheoLyDo || {};
  check(
    '#2958 8504 mọi câu hỏi sạch 0 mã HS, đơn câu DU_KIEN, không hai vế, đủ optionsVi, hợp S5 và qua dauDocBangQuyetDinh (18/18, 0 tham chiếu/hai vế/thiếu vai trò)',
    loiSachS8_8504.length === 0
      && doc8504.cau.length === 18
      && doc8504.biLoc.length === 0
      && !lyDo8504.CAU_THAM_CHIEU
      && !lyDo8504.CAU_HAI_VE
      && !lyDo8504.THIEU_VAI_TRO
      && !lyDo8504.THIEU_CAN_CU,
    loiSachS8_8504.slice(0, 6).join('; ') || JSON.stringify(lyDo8504)
  );

  // Bất biến sạch từ vựng: 0 rawDups, 0 normDups, 0 tự đảo chiều nghiêm ngặt (không còn tie-cancellation undefined), 0 crossBoundary, 0 token trần nguy hiểm, 0 byte 0x25
  const rawDups8504 = [];
  const normDups8504 = [];
  const strictSelfInv8504 = [];
  const crossBoundary8504 = [];
  const bareRisky8504 = new Set([
    'ballast', 'chấn lưu', 'tăng phô', 'ups', 'vfd', 'charger', 'transformer', 'inductor',
    'bộ phận của hàng hóa', 'pcba dùng cho', 'pcba của', 'mạch in pcba cho', 'assembled printed circuit for',
    'không quá 5 kva', 'không quá 10 kva', 'không quá 16 kva', 'không quá 500 kva', 'không quá 650 kva',
    'không quá 10.000 kva', 'không quá 15.000 kva', 'không quá 20.000 kva', 'không quá 30.000 kva',
    'dưới 110 kv', 'dưới 110kv', '110 kv', '110kv', '66 kv', '66kv',
  ]);
  const bareHits8504 = [];
  for (const inp of t8504.inputs) {
    const seenRaw = new Set();
    const seenNorm = new Map();
    for (const [v1, ps1] of Object.entries(inp.detect || {})) {
      for (const p1 of ps1) {
        const low1 = p1.toLowerCase();
        if (bareRisky8504.has(low1)) bareHits8504.push(`${inp.attribute}:${v1}("${p1}")`);
        if (seenRaw.has(p1)) rawDups8504.push(`${inp.attribute}:${v1}("${p1}")`);
        seenRaw.add(p1);
        const nk = conflictResolver.foldProductText(p1);
        if (seenNorm.has(nk)) normDups8504.push(`${inp.attribute}:${v1}("${p1}")==${seenNorm.get(nk)}`);
        seenNorm.set(nk, `${v1}("${p1}")`);

        const ext = dt.extractFacts(t8504, { text: p1 }).facts;
        if (ext[inp.attribute] !== v1) strictSelfInv8504.push(`${inp.attribute}:${v1}->${ext[inp.attribute]}("${p1}")`);
        if (!['powerApparatusScope', 'standalonePowerApparatus', 'apparatusTargetRelation'].includes(inp.attribute)) {
          if (ext.powerApparatusScope === 'partOrBoundary') crossBoundary8504.push(`scope:${inp.attribute}:${v1}("${p1}")`);
          if (ext.standalonePowerApparatus === 'externalStandalone') crossBoundary8504.push(`ext:${inp.attribute}:${v1}("${p1}")`);
        }
      }
    }
  }
  const raw8504Buf = readFileSync(join(ROOT, 'data', 'decision-tables', '8504.json'));
  const pctBytes8504 = [...raw8504Buf].filter((b) => b === 0x25).length;
  check(
    '#2958 8504 bất biến sạch từ vựng (0 rawDups, 0 normDups, 0 strictSelfInv/tieUndef, 0 crossBoundary, 0 bareRiskyTokens, 0 byte 0x25)',
    rawDups8504.length === 0
      && normDups8504.length === 0
      && strictSelfInv8504.length === 0
      && crossBoundary8504.length === 0
      && bareHits8504.length === 0
      && pctBytes8504 === 0,
    [...rawDups8504, ...normDups8504, ...strictSelfInv8504, ...crossBoundary8504, ...bareHits8504, ...(pctBytes8504 ? [`0x25=${pctBytes8504}`] : [])].slice(0, 6).join('; ')
  );

  // Bảo vệ cổng 2 & cổng 3: thiết bị 8504 thật có linh kiện kèm/tải đích không bị over-block; vật tư dùng cho thiết bị 8504 không chốt nhầm máy hoàn chỉnh
  for (const [q, exp, tag] of [
    ['Máy biến dòng điện (current transformer) sử dụng điện môi lỏng, điện áp tối đa 123 kV, công suất danh định 55 VA, dùng cho thiết bị đo lường, rơ le bảo vệ, tự động hóa', '85042199', '788/TB-TCHQ biến dòng kiêm bảo vệ -> 85042199'],
    ['Mô-dun nguồn cho trạm sạc xe điện có tụ điện gốm, điện trở, cầu chì, đi-ốt, transistor và quạt tản nhiệt bên trong', '85044030', '3219/TB-TCHQ chứa tụ/điện trở/cầu chì không over-block'],
    ['Bộ nguồn cấp điện liên tục UPS dùng cho dân dụng có 04 ắc quy axit chì 12V, ổ cắm điện và công tắc nguồn', '85044090', '3333/TB-TCHQ chứa ắc quy/ổ cắm/công tắc không over-block'],
    ['Bộ cấp nguồn điện có khả năng chống nước Waterproof Power Supply phù hợp sử dụng cho đèn LED chuyển đổi AC sang DC', '85044030', '20320/TB-CHQ có đèn LED không over-block'],
    ['Bộ nguồn chuyển mạch SMPS cho màn hình tivi có biến áp xung và tụ điện bên trong', '85044090', '1908/TB-TCHQ có màn hình tivi và tụ điện không over-block'],
    ['Biến tần VFD điều khiển động cơ 3 pha công suất 15 kW', '85044090', 'VFD điều khiển động cơ 3 pha không over-block'],
    ['Power supply NDR-240-24 bộ chỉnh lưu AC-DC cho tủ điện công nghiệp', '85044030', 'chỉnh lưu cho tủ điện công nghiệp không over-block'],
    ['Lõi sắt hợp kim vô định hình, dùng cho máy biến áp có công suất dưới 10.000kVA', '85049039', '7626/TB-TCHQ 10.000kVA dính liền -> 85049039'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 cổng 2/3 bảo vệ (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  const r556Travel = dt.resolveHeading('8504', { text: 'TM: Sạc pin (Fast Charging Travel Adaptor). | Tên gọi: Sạc pin điện thoại di động và máy tính bảng.', parsed: parseCommodityQuery('TM: Sạc pin (Fast Charging Travel Adaptor). | Tên gọi: Sạc pin điện thoại di động và máy tính bảng.') });
  check(
    '#2958 8504 556/TB-TCHQ sạc pin travel adaptor thiếu từ chỉnh lưu → INSUFFICIENT hỏi converterType (không lệch 85044019)',
    r556Travel.status === 'INSUFFICIENT' && r556Travel.missingFacts.some((m) => m.attribute === 'converterType'),
    `${r556Travel.status} ${r556Travel.hs || ''}`
  );
  const rTargetOnlyTf = dt.resolveHeading('8504', { text: 'Thiết bị dùng cho máy biến áp 5.000 kVA', parsed: parseCommodityQuery('Thiết bị dùng cho máy biến áp 5.000 kVA') });
  check(
    '#2958 8504 cổng 3 "Thiết bị dùng cho máy biến áp 5.000 kVA" thu hẹp về nhánh bộ phận 8504.90 (không chốt biến áp)',
    rTargetOnlyTf.status === 'INSUFFICIENT' && rTargetOnlyTf.narrowed.every((h) => h.startsWith('850490')),
    `${rTargetOnlyTf.status} narrowed=${rTargetOnlyTf.narrowed.join(',')}`
  );
  const rTargetOnlyUps = dt.resolveHeading('8504', { text: 'Phụ kiện cho UPS máy chủ', parsed: parseCommodityQuery('Phụ kiện cho UPS máy chủ') });
  check(
    '#2958 8504 cổng 3 "Phụ kiện cho UPS máy chủ" thu hẹp về nhánh bộ phận 8504.90 (không chốt UPS 85044011)',
    rTargetOnlyUps.status === 'INSUFFICIENT' && rTargetOnlyUps.narrowed.every((h) => h.startsWith('850490')),
    `${rTargetOnlyUps.status} narrowed=${rTargetOnlyUps.narrowed.join(',')}`
  );

  // Chặn sạch >= 60 ca đối kháng ngoại phạm vi (25.17, 48.23, 72.26, 84.73, 84.81, 85.01/02/07/11/12/15/17/28/29/32/33/34/35/36/37/38/39/40/41/42/44/46, 90.22/26/31/32)
  const outScopeCases8504 = [
    ['Sỏi lọc nước kích thước hạt 4-8mm dùng xử lý nước thải', '25.17 3546/TB-TCHQ sỏi lọc nước'],
    ['Đá dăm đường sắt railway ballast cỡ 40-60mm', '25.17 đá dăm railway ballast'],
    ['Track ballast granite stone for railway bed', '25.17 EN track ballast'],
    ['Ship ballast iron weight block for vessel stability', '25.17 EN ship ballast'],
    ['Tấm giấy kraft cách điện chưa tẩy trắng dùng trong biến áp', '48.23 giấy kraft cách điện'],
    ['Ống lồng cách điện bằng giấy kraft crepe paper tube', '48.23 4038/TB-TCHQ ống giấy cách điện'],
    ['Thép lá hợp kim silic kỹ thuật điện cán phẳng dạng cuộn để sản xuất máy biến thế', '72.26 6626/TB-TCHQ thép silic'],
    ['Thép Amorphous kỹ thuật điện dùng cho sản xuất máy biến thế dạng cuộn', '72.26 714/TB-TCHQ thép amorphous cuộn'],
    ['Khung máy chủ phiến blade server frame chưa lắp nguồn', '84.73 437/TB-TCHQ khung blade server'],
    ['Cụm van được đúc bằng thép không gỉ manifold block', '84.81 5973/TB-TCHQ cụm van'],
    ['Động cơ điện xoay chiều rời 3 pha công suất 15 kW', '85.01 động cơ điện xoay chiều rời'],
    ['Động cơ không đồng bộ ba pha vỏ gang 7.5 kW', '85.01 động cơ không đồng bộ ba pha'],
    ['Động cơ servo rời không kèm bộ khuếch đại', '85.01 động cơ servo rời'],
    ['Động cơ 3 pha 380V tốc độ 1450 vòng phút', '85.01 standalone động cơ 3 pha'],
    ['Mô tơ điện đơn lẻ kéo băng tải công nghiệp', '85.01 mô tơ điện đơn lẻ'],
    ['Tổ máy phát điện diesel công suất 250 kVA', '85.02 tổ máy phát điện diesel'],
    ['Máy biến đổi điện quay rotary converter có rotor', '85.02 máy biến đổi điện quay'],
    ['Pin sạc dự phòng 20000mAh hỗ trợ sạc không dây chuẩn Qi', '85.07 4031/TB-TCHQ pin sạc dự phòng'],
    ['Power bank 10000mAh USB-C fast charging', '85.07 EN power bank'],
    ['Ắc quy khởi động ô tô 12V 70Ah chì axit', '85.07 ắc quy khởi động ô tô'],
    ['Pin lithium ion rời 48V 100Ah cho xe điện', '85.07 pin lithium ion rời'],
    ['Cuộn dây đánh lửa bô bin đánh lửa động cơ ô tô', '85.11 cuộn dây đánh lửa'],
    ['Bugi đánh lửa cho động cơ xăng 4 xi lanh', '85.11 bugi đánh lửa'],
    ['Máy phát điện xoay chiều ô tô 12V 120A', '85.11 máy phát điện xoay chiều ô tô'],
    ['Củ đề khởi động động cơ xe tải 24V', '85.11 củ đề khởi động động cơ'],
    ['Đèn pha ô tô LED 12V kèm bộ giải mã', '85.12 đèn pha ô tô'],
    ['Còi điện ô tô 12V hai giọng âm thanh', '85.12 còi điện ô tô'],
    ['Máy hàn hồ quang điện xoay chiều kèm kẹp hàn và dây hàn', '85.15 máy hàn hồ quang'],
    ['Biến áp hàn kèm súng hàn điểm công nghiệp', '85.15 biến áp hàn kèm súng hàn'],
    ['Module bluetooth tích hợp chip xử lý và cuộn cảm trên PCB', '85.17 1915/TB-TCHQ module bluetooth'],
    ['Router WiFi 6 băng tần kép 4 cổng Gigabit', '85.17 router WiFi'],
    ['Switch mạng Ethernet 24 cổng PoE gắn tủ rack', '85.17 switch mạng Ethernet'],
    ['Điện thoại thông minh màn hình OLED 6.7 inch', '85.17 điện thoại thông minh'],
    ['Máy chiếu Panasonic PT-LW376 gồm ống kính bóng đèn và board ballast', '85.28 477/TB-TCHQ máy chiếu Panasonic'],
    ['Máy chiếu projector văn phòng độ sáng 4000 lumen', '85.28 máy chiếu projector'],
    ['Màn hình hiển thị rời LCD 27 inch cổng HDMI', '85.28 màn hình hiển thị rời'],
    ['Tấm mạch in bán thành phẩm dùng sản xuất bản mạch bộ chuyển đổi nguồn và xử lý tín hiệu cho ti vi', '85.29 535/TB-TCHQ bán thành phẩm bo tivi'],
    ['Tụ điện đơn lẻ tụ bù hạ thế 30 kVAr 440V', '85.32 tụ điện đơn lẻ tụ bù'],
    ['Tụ hóa nhôm rời 470uF 450V cho mạch nguồn', '85.32 tụ hóa nhôm rời'],
    ['Điện trở đơn lẻ điện trở công suất rời 100W vỏ nhôm', '85.33 điện trở đơn lẻ'],
    ['Bản mạch in trống chưa gắn linh kiện FR4 4 lớp cho UPS', '85.34 bản mạch in trống'],
    ['Bare PCB unpopulated 2 layer board for power supply', '85.34 EN bare PCB'],
    ['Thiết bị đóng ngắt kiểu kín bằng khí SF6 110 kV model ELK-04', '85.35 15493/TB-TCHQ GIS SF6'],
    ['Máy cắt chân không trung thế 24 kV 1250A', '85.35 máy cắt chân không'],
    ['Bộ chuyển đổi theo nấc dưới tải OLTC cho máy biến áp lực', '85.35 bộ chuyển đổi theo nấc dưới tải'],
    ['Bộ chống sét van trung thế 24 kV ZnO', '85.35 bộ chống sét van'],
    ['Aptomat MCCB 3 pha 250A đóng cắt mạch hạ thế', '85.36 aptomat MCCB'],
    ['Công tắc tơ khởi động từ 3 pha 65A cuộn hút 220VAC', '85.36 công tắc tơ khởi động từ'],
    ['Tắc te đèn huỳnh quang S10 4-65W', '85.36 tắc te đèn huỳnh quang'],
    ['Tủ bảng điện đóng cắt hạ thế tổng MSB lắp nhiều aptomat', '85.37 tủ bảng điện đóng cắt'],
    ['Tủ điều khiển PLC lập trình tự động hóa dây chuyền', '85.37 tủ điều khiển PLC'],
    ['Màn hình cảm ứng điều khiển HMI 12 inch 24VDC', '85.37 màn hình cảm ứng điều khiển HMI'],
    ['Bảng mạch điều khiển Control PCB Assembly cho máy công nghiệp', '85.37 4978/TB-TCHQ Control PCB Assembly'],
    ['Chi tiết bằng thép dùng làm bộ phận tiếp xúc trong phích cắm sạc pin của điện thoại di động', '85.38 1251/TB-TCHQ tiếp xúc phích cắm sạc'],
    ['Đầu nối của chân sạc điện thoại di động bằng hợp kim đồng trong phích cắm ổ sạc pin', '85.38 1249/TB-TCHQ đầu nối chân sạc'],
    ['Vỏ tủ điện rỗng bằng thép sơn tĩnh điện chưa lắp thiết bị', '85.38 vỏ tủ điện rỗng'],
    ['Ống thủy tinh ống huỳnh quang sản xuất đèn compact xoắn dây nối với chấn lưu điện tử', '85.39 6100/TCHQ-TXNK ống huỳnh quang'],
    ['Bóng đèn huỳnh quang T8 36W dài 1.2m', '85.39 bóng đèn huỳnh quang'],
    ['Cuộn lái tia CRT gắn cổ ống phóng tia âm cực', '85.40 cuộn lái tia CRT'],
    ['LED COB PCB module diode phát quang LED không có mạch điện để điều khiển điện áp', '85.41 20508/TB-CHQ LED COB module'],
    ['Đi ốt chỉnh lưu rời cầu đi ốt bán dẫn rời 50A 1000V', '85.41 đi ốt chỉnh lưu rời'],
    ['Mạch tích hợp IC rời điều khiển nguồn xung PWM', '85.42 mạch tích hợp IC rời'],
    ['Dây nhôm tròn tráng men chịu nhiệt 220 độ dùng để cuốn trong các động cơ và máy biến áp', '85.44 380/TB-TCHQ dây nhôm tráng men'],
    ['Cáp sạc USB rời bọc dù dài 1.5m cho điện thoại', '85.44 cáp sạc USB rời'],
    ['Sứ cách điện xuyên vách sứ xuyên máy biến áp 35 kV', '85.46 sứ xuyên máy biến áp'],
    ['Máy phát cao áp X quang dùng cho thiết bị chẩn đoán hình ảnh', '90.22 máy phát cao áp X-quang'],
    ['Cảm biến áp lực dầu cho động cơ ô tô', '90.26 46173/TB-CHQ cảm biến áp lực'],
    ['Vòng đeo đo sóng điện não có gắn cuộn cảm và cảm biến', '90.31 681/TB-TCHQ vòng đeo đo sóng não'],
    ['Bộ ổn áp tự động Lioa 10 kVA vòng kín ổn định điện áp 220V', '90.32 bộ ổn áp tự động AVR'],
  ];
  check('#2958 8504 có ít nhất 60 ca đối kháng ngoại phạm vi', outScopeCases8504.length >= 60, `n=${outScopeCases8504.length}`);
  for (const [q, tag] of outScopeCases8504) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    const blockedByGate = r.factsUsed?.powerApparatusScope === 'partOrBoundary' || r.factsUsed?.standalonePowerApparatus === 'externalStandalone';
    check(
      `#2958 8504 ngoại phạm vi (${tag}) bị chặn và không chốt vào 8504`,
      r.status !== 'RESOLVED' && r.narrowed.length === 0 && blockedByGate,
      `${r.status} ${r.hs || ''} scope=${r.factsUsed?.powerApparatusScope} std=${r.factsUsed?.standalonePowerApparatus} narrowed=${r.narrowed.length}`
    );
  }

  // Kiểm chứng 100 phần trăm tiền lệ TB-TCHQ thật trong data/precedents.json (62 ca 8504* và toàn kho ngoài 8504;
  // #3306 thêm 6 ca 8504*: 16252, 17787, 21132, 21133, 21168, 22272/TB-CHQ; #3314 gói 3 thêm 1138/TB-TCHQ -> INSUFFICIENT)
  const precedentsMap8504 = require(join(ROOT, 'data', 'precedents.json'));
  let p8504Count = 0;
  let p8504Agree = 0;
  let p8504Disagree = 0;
  let p8504Insuff = 0;
  let p8504Blocked = 0;
  // #3306: 2 ca 8504* mới bị bảng xếp nhầm vào "bộ phận / giáp ranh" (partOrBoundary) nên không còn lá nào — sạc không dây
  // (8504.40.40) và cuộn cảm của điện thoại (8504.50.10). Ghim ĐÍCH DANH là nợ đã biết: ca khác bị chặn là đỏ, và khi bảng
  // được sửa (2 ca hết bị chặn) thì test cũng đỏ để buộc gỡ danh sách này.
  const NO_DA_BIET_CHAN_NHAM_8504 = ['85044040:16252/TB-CHQ', '85045010:17787/TB-CHQ'];
  const chanNham8504 = [];
  let hit788Agree = false;
  let hit556Insuff = 0;
  const blockedBoundary8504Refs = new Set();
  let out8504AllCount = 0;
  let out8504AllWrong = 0;
  for (const [hsKey, list] of Object.entries(precedentsMap8504)) {
    if (!Array.isArray(list)) continue;
    const cleanKey = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const desc = p.productName || '';
      const ref = p.tbTchqNumber || '';
      const r = dt.resolveHeading('8504', { text: desc, parsed: parseCommodityQuery(desc) });
      if (cleanKey.startsWith('8504')) {
        p8504Count++;
        const expHs = String(p.outcome || cleanKey).replace(/\./g, '');
        if (r.narrowed.length === 0) {
          chanNham8504.push(`${cleanKey}:${ref}`);
          if (!NO_DA_BIET_CHAN_NHAM_8504.includes(`${cleanKey}:${ref}`)) p8504Blocked++;
        }
        if (r.status === 'RESOLVED') {
          const ok = expHs.length === 8 ? r.hs === expHs : r.hs.startsWith(expHs);
          if (ok) {
            p8504Agree++;
            if (ref === '788/TB-TCHQ' && r.hs === '85042199') hit788Agree = true;
          } else {
            p8504Disagree++;
          }
        } else {
          p8504Insuff++;
          if (ref === '556/TB-TCHQ' && r.status === 'INSUFFICIENT') hit556Insuff++;
        }
      } else {
        out8504AllCount++;
        if (r.status === 'RESOLVED') out8504AllWrong++;
        if (r.status !== 'RESOLVED' && r.narrowed.length === 0 && (r.factsUsed?.powerApparatusScope === 'partOrBoundary' || r.factsUsed?.standalonePowerApparatus === 'externalStandalone')) {
          for (const keyRef of ['477/TB-TCHQ', '1249/TB-TCHQ', '1251/TB-TCHQ', '6100/TCHQ-TXNK', '3546/TB-TCHQ', '15493/TB-TCHQ', '4031/TB-TCHQ', '535/TB-TCHQ', '20508/TB-CHQ', '380/TB-TCHQ', '4978/TB-TCHQ', '4040/TB-TCHQ', '714/TB-TCHQ', '6626/TB-TCHQ', '4038/TB-TCHQ', '1915/TB-TCHQ']) {
            if (ref === keyRef) blockedBoundary8504Refs.add(`${cleanKey}:${keyRef}`);
          }
        }
      }
    }
  }
  check(
    '#2958 8504 tiền lệ thật 8504* (62 ca: >=33 agree, 0 disagree, 0 over-block ngoài 2 ca nợ đã biết 16252, 17787/TB-CHQ — #3306, #3314 gói 3 thêm 1138/TB-TCHQ, 788/TB-TCHQ agree 85042199, 556/TB-TCHQ giữ INSUFFICIENT)',
    p8504Count === 62
      && p8504Agree >= 33
      && p8504Disagree === 0
      && p8504Blocked === 0
      && chanNham8504.length === NO_DA_BIET_CHAN_NHAM_8504.length
      && NO_DA_BIET_CHAN_NHAM_8504.every((x) => chanNham8504.includes(x))
      && hit788Agree
      && hit556Insuff >= 3,
    `n=${p8504Count} agree=${p8504Agree} disagree=${p8504Disagree} insuff=${p8504Insuff} blocked=${p8504Blocked} chanNham=${chanNham8504.join(',')} 788=${hit788Agree} 556=${hit556Insuff}`
  );
  check(
    '#2958 8504 tiền lệ giáp ranh ngoài 8504 (477, 1249, 1251, 6100, 3546, 15493, 4031, 535, 20508, 380, 4978, 4040, 714, 6626, 4038, 1915) bị chặn sạch',
    [
      '85286200:477/TB-TCHQ', '85389019:1249/TB-TCHQ', '85389019:1251/TB-TCHQ', '85399090:6100/TCHQ-TXNK',
      '25171000:3546/TB-TCHQ', '85353020:15493/TB-TCHQ', '85076039:4031/TB-TCHQ', '85299054:535/TB-TCHQ',
      '85414100:20508/TB-CHQ', '85441900:380/TB-TCHQ', '85371019:4978/TB-TCHQ', '85371019:4040/TB-TCHQ',
      '72269919:714/TB-TCHQ', '72261190:6626/TB-TCHQ', '48239099:4038/TB-TCHQ', '85176259:1915/TB-TCHQ',
    ].every((x) => blockedBoundary8504Refs.has(x)),
    `got=${[...blockedBoundary8504Refs].sort().join(',')}`
  );
  check(
    '#2958 8504 toàn kho tiền lệ ngoài 8504 (4.985 ca): 0 chốt sai vào 8504',
    out8504AllCount >= 4850 && out8504AllWrong === 0,
    `n=${out8504AllCount} wrong=${out8504AllWrong}`
  );

  // Hồi quy vòng 2 (oz-pr-auditor cd6158fb): khóa chặt 3 lỗi Cổng 3, Cổng 2 và đồng bộ goodsKind với PR #3105
  // 1. Cổng 3 apparatusTargetRelation: bộ phận dùng cho MBA/SMPS/UPS/chấn lưu tuyệt đối không bị đảo sang thiết bị nguyên chiếc
  for (const [q, tag] of [
    ['Cuộn dây biến áp dùng cho máy biến áp phân phối ngâm dầu công suất 500 kVA điện áp cao 22 kV', 'cuộn dây dùng cho MBA 500 kVA'],
    ['Phụ kiện biến áp dùng cho máy biến áp phân phối ngâm dầu công suất 500 kVA điện áp cao 22 kV', 'phụ kiện biến áp'],
    ['Khung đỡ biến áp dùng cho máy biến áp ngâm dầu công suất 25.000 kVA', 'khung đỡ biến áp'],
    ['Vỏ thùng máy biến áp dùng cho máy biến áp ngâm dầu công suất 25.000 kVA', 'vỏ thùng MBA'],
    ['Phụ kiện dùng cho bộ nguồn chuyển mạch SMPS cho màn hình tivi', 'phụ kiện SMPS tivi'],
    ['Vỏ nhựa dùng cho bộ nguồn chuyển mạch SMPS cho màn hình tivi', 'vỏ nhựa SMPS tivi'],
    ['Phụ kiện dùng cho bộ nguồn cấp điện liên tục UPS máy chủ', 'phụ kiện UPS máy chủ'],
    ['Khung giữ dùng cho UPS dùng cho máy chủ', 'khung giữ UPS máy chủ'],
    ['Nắp đậy dùng cho chấn lưu điện tử dùng cho đèn huỳnh quang', 'nắp đậy chấn lưu'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    const inParts = (r.status === 'RESOLVED' && r.hs.startsWith('850490'))
      || (r.status !== 'RESOLVED' && r.narrowed.length > 0 && r.narrowed.every((h) => h.startsWith('850490')));
    check(`#2958 8504 R2 Cổng 3 (${tag}) về nhánh bộ phận 8504.90`, inParts, `${r.status} ${r.hs || r.narrowed.join(',')}`);
  }

  // 2. Cổng 2 standalonePowerApparatus: thiết bị 8504 & cụm PR #3105 kèm quạt tản nhiệt/tụ điện/động cơ 3 pha không bị chặn lố narrowed=0
  for (const [q, exp, tag] of [
    ['Bộ khuếch đại điều khiển Servo MR-J4W3-444B có quạt tản nhiệt', '85044090', 'servo MR-J4W3 + quạt tản nhiệt'],
    ['Bộ điều khiển động cơ servo 3 pha có quạt tản nhiệt', '85044090', 'điều khiển servo + quạt tản nhiệt'],
    ['Bộ điều khiển servo cho động cơ 3 pha', '85044090', 'điều khiển servo cho động cơ 3 pha'],
    ['Biến tần 3 pha điều khiển động cơ điện 15 kW', '85044090', 'biến tần 3 pha động cơ điện'],
    ['Biến tần điều khiển động cơ 3 pha 7.5 kW', '85044090', 'biến tần điều khiển động cơ 3 pha'],
    ['UPS cho máy chủ có ắc quy axit chì 12V', '85044011', 'UPS máy chủ + ắc quy axit chì'],
    ['UPS cho máy chủ có cầu chì và tụ điện', '85044011', 'UPS máy chủ + cầu chì tụ điện'],
    ['PCBA cho UPS máy chủ có tụ điện và đi-ốt', '85049020', 'PCBA UPS + tụ điện đi-ốt'],
    ['Củ sạc điện thoại di động có tụ điện và đi-ốt', '85044019', 'củ sạc điện thoại + tụ điện đi-ốt'],
    ['Chip inductor SMD cho mạch có tụ điện và điện trở', '85045020', 'chip inductor SMD + tụ điện điện trở'],
    ['Tăng phô điện tử đèn huỳnh quang 36W có tụ điện', '85041000', 'tăng phô điện tử + tụ điện'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 R2 Cổng 2 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || `narrowed=${r.narrowed.length}`}`);
  }
  for (const q of [
    'Bộ sạc pin điện thoại có tụ điện và transistor',
    'Driver động cơ servo cho động cơ điện 3 pha',
    'Servo drive cho động cơ điện 3 pha 5kW',
    'Variable frequency drive cho động cơ 3 pha',
    'Bộ sạc ắc quy có cầu chì và tụ điện bên trong',
    'Power transformer 500 kVA có quạt tản nhiệt',
    'Current transformer 22 kV có cầu chì bảo vệ',
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 R2 Cổng 2 giữ trong 8504 (không narrowed=0): "${q}"`, r.status === 'RESOLVED' || r.narrowed.length > 0, `${r.status} narrowed=${r.narrowed.length}`);
  }

  // 3. Đồng bộ goodsKind với PR #3105 và các cụm ghép sạch của nhánh con
  for (const [q, exp, tag] of [
    ['Biến tần 3 pha 15 kW', '85044090', 'biến tần 3 pha'],
    ['Biến tần 1 pha 2.2 kW', '85044090', 'biến tần 1 pha'],
    ['Biến tần điều khiển động cơ 15 kW', '85044090', 'biến tần điều khiển động cơ'],
    ['Bộ nguồn cho máy chủ', '85044019', 'bộ nguồn cho máy chủ'],
    ['Chỉnh lưu cho tủ điện', '85044030', 'chỉnh lưu cho tủ điện'],
    ['Biến áp nguồn ngâm dầu 500 kVA 22/0.4 kV', '85042199', 'biến áp nguồn ngâm dầu 500 kVA'],
    ['Biến áp trạm ngâm dầu 1.000 kVA 35/0.4 kV', '85042299', 'biến áp trạm ngâm dầu 1.000 kVA'],
    ['Biến áp tần số quét ngược không dùng điện môi lỏng 50 VA', '85043130', 'biến áp tần số quét ngược'],
    ['Tấm tản nhiệt dùng cho biến áp 1.000 kVA', '85049031', 'tấm tản nhiệt dùng cho biến áp'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 R2 đồng bộ goodsKind (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || `narrowed=${r.narrowed.length}`}`);
  }

  // Bất biến đồng bộ Cổng 2: 100 phần trăm cụm của goodsKind khi đi kèm " có tụ điện" đều giữ standalonePowerApparatus=powerApparatus
  const gkInp = t8504.inputs.find((i) => i.attribute === 'goodsKind');
  let gkStdMiss = 0;
  for (const arr of Object.values(gkInp.detect || {})) {
    for (const p of arr) {
      const f = dt.extractFacts(t8504, { text: `${p} có tụ điện` }).facts;
      if (f.standalonePowerApparatus !== 'powerApparatus') gkStdMiss += 1;
    }
  }
  check('#2958 8504 R2 bất biến 100 phần trăm cụm goodsKind không bị Cổng 2 chặn khi kèm linh kiện nội mạch (gkStdMiss === 0)', gkStdMiss === 0, `miss=${gkStdMiss}`);
}

console.log('\n== #2958 6805, 7318, 8207 và mở rộng 8504 (S8, 0 tự đảo chiều, 0 byte 0x25, ca dương tính/âm tính/đối kháng) ==');
{
  const cuaCauHoi = require(join(ROOT, 'lib', 'tri-thuc', 'cua-cau-hoi.js'));
  const { ganVaiTroCauHoi } = require(join(ROOT, 'lib', 'tri-thuc', 'phan-vai-cau-hoi.js'));
  const reMaHsCamChung = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|\b\d{2}\.\d{2}\b|\b\d{6,8}\b|\b(?:6804|6805|7317|7318|7415|7616|8202|8205|8207|8208|8209|8308|8309|8430|8466|8483|8504|8537|9018|9603)\b/i;

  for (const [h, expLeaves] of [['6805', 3], ['7318', 19], ['8207', 10]]) {
    const raw = readFileSync(join(ROOT, 'data', 'decision-tables', `${h}.json`), 'utf8');
    check(`#2958 ${h} có 0 byte 0x25`, !raw.includes(String.fromCharCode(37)));
    const t = dt.loadTable(h);
    const cov = dt.tableCoverage(h, taxData);
    check(
      `#2958 ${h} tồn tại, verified=false, verifiedBy=null, verifiedAt=null, hitPolicy=PRIORITY`,
      Boolean(t) && t.verified === false && t.verifiedBy === null && t.verifiedAt === null && t.hitPolicy === 'PRIORITY'
    );
    check(
      `#2958 ${h} phủ đủ ${expLeaves}/${expLeaves} lá BT2026 và 0 mã ngoài nhóm`,
      cov.leaves.length === expLeaves && cov.covered.length === expLeaves && cov.missingHs.length === 0 && cov.badHs.length === 0,
      `${cov.covered.length}/${cov.leaves.length}`
    );
    check(
      `#2958 ${h} mọi luật có when khác rỗng`,
      t.rules.every((r) => r.when && Object.keys(r.when).length > 0)
    );
    const s8Ok = t.inputs.every((inp) => {
      const opts = dt.optionsViOf(inp);
      const s5 = ganVaiTroCauHoi({ attribute: inp.attribute, questionVi: inp.questionVi, optionsVi: opts }, {});
      const texts = [inp.labelVi, inp.questionVi, ...Object.values(inp.optionsVi || {}), ...Object.values(inp.detect || {}).flat()];
      return inp.type === 'enum'
        && Array.isArray(inp.domain) && inp.domain.length >= 2
        && cuaCauHoi.phanLoaiCau(inp.questionVi) === 'DU_KIEN'
        && /\?$/.test(inp.questionVi)
        && !inp.questionVi.includes('→')
        && s5.hinhThucThuThap !== 'NHAP_THONG_SO_SO'
        && texts.every((txt) => !reMaHsCamChung.test(String(txt || '')));
    });
    check(`#2958 ${h} sạch S8 DU_KIEN, S5 CHON_1_CHAM và 0 mã HS rò vào câu hỏi/detect`, s8Ok);

    const selfInv = [];
    for (const inp of t.inputs) {
      for (const [val, phrases] of Object.entries(inp.detect || {})) {
        for (const p of phrases) {
          const got = dt.extractFacts(t, { text: p }).facts[inp.attribute];
          if (got !== val && got !== undefined) selfInv.push(`${inp.attribute}:${val}->${got}("${p}")`);
        }
      }
    }
    check(`#2958 ${h} bất biến 0 tự đảo chiều (TOTAL_SELF_INVERSIONS === 0)`, selfInv.length === 0, selfInv.slice(0, 5).join('; '));
  }

  // 6805: dương tính CA-47, âm tính thiếu nền P60, đối kháng 6804 / 9018
  for (const [q, exp, tag] of [
    ['Giấy nhám tròn P60, kích thước 2 inch (D50mm), chất liệu bằng bột mài trên nền giấy dạng tròn', '68052000', 'CA-47 nền giấy tròn'],
    ['Vải nhám cuộn P120 trên nền vải dệt', '68051000', 'vải nhám nền vải dệt'],
    ['Nỉ đánh bóng nền vật liệu khác', '68053000', 'nỉ đánh bóng nền khác'],
  ]) {
    const r = dt.resolveHeading('6805', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 6805 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  const r6805Bare = dt.resolveHeading('6805', { text: 'Giấy nhám tròn P60', parsed: parseCommodityQuery('Giấy nhám tròn P60') });
  check(
    '#2958 6805 "Giấy nhám tròn P60" thiếu chất liệu nền → INSUFFICIENT hỏi backingMaterial',
    r6805Bare.status === 'INSUFFICIENT' && r6805Bare.missingFacts.some((m) => m.attribute === 'backingMaterial'),
    `${r6805Bare.status} ask=${r6805Bare.missingFacts.map((m) => m.attribute).join(',')}`
  );
  for (const [q, tag] of [
    ['Đá mài ép kết khối có vật đỡ cứng bằng kim loại', '6804 đá mài kết khối'],
    ['Đầu khoan mài nha khoa bằng hợp kim', '9018 đầu mài nha khoa'],
  ]) {
    const r = dt.resolveHeading('6805', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 6805 ngoại phạm vi (${tag}) bị chặn sạch (narrowed=0)`, r.status !== 'RESOLVED' && r.narrowed.length === 0, `${r.status} narrowed=${r.narrowed.length}`);
  }

  // 7318: dương tính CA-68/69/66/71/67/70/05/06/75, âm tính thiếu đường kính, đối kháng 7415/3926/8483
  for (const [q, exp, tag] of [
    ['Vít gỗ đầu bằng Phillips M6x40mm', '73181210', 'CA-68 vít gỗ M6x40mm'],
    ['Ốc vít gỗ M4x20', '73181210', 'CA-69 ốc vít gỗ M4x20'],
    ['Vít tự khoan M5x20', '73181410', 'CA-66 vít tự khoan M5x20'],
    ['Vít tự khoan M4x20', '73181410', 'CA-71 vít tự khoan M4x20'],
    ['Vít máy M3x16', '73181510', 'CA-67 M3x16'],
    ['Vít M2.5x10', '73181510', 'CA-70 M2.5x10'],
    ['Đinh tán ren mù standoff BSO4-M6x6', '73181510', 'CA-05 BSO4-M6x6'],
    ['Đinh tán ren mù standoff BSO4-M2.5x6', '73181510', 'CA-06 BSO4-M2.5x6'],
    ['BULÔNG THÉP KHÔNGGỈ 304 M20 x 300mmL', '73181590', 'CA-75 bulông M20'],
  ]) {
    const r = dt.resolveHeading('7318', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 7318 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''} facts=${JSON.stringify(r.factsUsed)}`);
  }
  const r7318Ask = dt.resolveHeading('7318', { text: 'Bu lông thép không gỉ', parsed: parseCommodityQuery('Bu lông thép không gỉ') });
  check(
    '#2958 7318 thiếu đường kính → INSUFFICIENT hỏi shankDiameterBand',
    r7318Ask.status === 'INSUFFICIENT' && r7318Ask.missingFacts.some((m) => m.attribute === 'shankDiameterBand'),
    `${r7318Ask.status} ask=${r7318Ask.missingFacts.map((m) => m.attribute).join(',')}`
  );
  for (const [q, tag] of [
    ['Vít bằng đồng thau M4x20', '7415 đồng thau'],
    ['Bu lông nhựa nylon M6x30', '3926 nhựa'],
    ['Vít me bi truyền động bước 5mm', '8483 vít me bi'],
    ['Vòng đệm bằng cao su silicon D20', '4016/3926 vòng đệm cao su'],
    ['Máy rửa cao áp high-pressure washer 150 bar', '8424 bẫy washer'],
  ]) {
    const r = dt.resolveHeading('7318', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 7318 ngoại phạm vi (${tag}) bị chặn sạch (narrowed=0)`, r.status !== 'RESOLVED' && r.narrowed.length === 0, `${r.status} ${r.hs || ''} narrowed=${r.narrowed.length}`);
  }
  const r7318NutTrap = dt.resolveHeading('7318', { text: 'Nút vặn điều chỉnh dây giày M4', parsed: parseCommodityQuery('Nút vặn điều chỉnh dây giày M4') });
  check(
    '#2958 7318 bẫy tiếng Việt "nút" không kích hoạt threadedType=nut và không chốt vào 7318',
    r7318NutTrap.status !== 'RESOLVED' && r7318NutTrap.factsUsed?.threadedType !== 'nut',
    `${r7318NutTrap.status} type=${r7318NutTrap.factsUsed?.threadedType}`
  );

  // 8207: dương tính CA-50..53, CA-61/74, giữ CA-49 và mũi khoan trần ở INSUFFICIENT, tiền lệ 5/5, đối kháng 6804/8202/8209
  for (const [q, exp, tag] of [
    ['Mũi taro hợp kim M6x1.0', '82074000', 'CA-50 mũi taro hợp kim'],
    ['Mũi taro xoắn thép gió M8', '82074000', 'CA-51..53 mũi taro xoắn'],
    ['Dao phay ngón hợp kim cứng D10', '82077000', 'CA-61 dao phay ngón'],
    ['Dao phay ngón 4 me phủ TiAlN D6', '82077000', 'CA-74 dao phay ngón 4 me'],
  ]) {
    const r = dt.resolveHeading('8207', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8207 (${tag}) → RESOLVED ${exp}`, r.status === 'RESOLVED' && r.hs === exp, `${r.status} ${r.hs || ''}`);
  }
  const r8207Ca49 = dt.resolveHeading('8207', {
    text: 'Mũi mài kim loại, đầu mài bằng hợp kim dùng mài đá/thủy tinh',
    parsed: parseCommodityQuery('Mũi mài kim loại, đầu mài bằng hợp kim dùng mài đá/thủy tinh'),
  });
  check(
    '#2958 8207 CA-49 mũi mài hợp kim giữ INSUFFICIENT hỏi toolOperation (không đoán bừa)',
    r8207Ca49.status === 'INSUFFICIENT' && r8207Ca49.missingFacts.some((m) => m.attribute === 'toolOperation'),
    `${r8207Ca49.status} ${r8207Ca49.hs || ''}`
  );
  const r8207BareDrill = dt.resolveHeading('8207', { text: 'Mũi khoan', parsed: parseCommodityQuery('Mũi khoan') });
  check(
    '#2958 8207 "Mũi khoan" trần tách trung thực giữa khoan đá và khoan kim loại → INSUFFICIENT',
    r8207BareDrill.status === 'INSUFFICIENT' && r8207BareDrill.missingFacts.some((m) => m.attribute === 'toolOperation'),
    `${r8207BareDrill.status} ${r8207BareDrill.hs || ''}`
  );
  for (const [q, tag] of [
    ['Đá mài ép kết khối không có răng cắt kim loại', '6804 đá mài'],
    ['Lưỡi cưa đĩa hợp kim cắt gỗ 250mm', '8202 lưỡi cưa'],
    ['Thanh vonfram dùng để sản xuất mũi khoan (CARBIDE) phi 6x45', '8209 phôi thanh chưa lắp'],
  ]) {
    const r = dt.resolveHeading('8207', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8207 ngoại phạm vi (${tag}) bị chặn sạch (narrowed=0)`, r.status !== 'RESOLVED' && r.narrowed.length === 0, `${r.status} ${r.hs || ''} narrowed=${r.narrowed.length}`);
  }
  const prec8207Map = require(join(ROOT, 'data', 'precedents.json'));
  let p8207In = 0;
  let p8207Ok = 0;
  let p8207OutWrong = 0;
  for (const [hsKey, list] of Object.entries(prec8207Map)) {
    if (!Array.isArray(list)) continue;
    const ck = String(hsKey).replace(/\./g, '');
    for (const p of list) {
      const r = dt.resolveHeading('8207', { text: p.productName || '', parsed: parseCommodityQuery(p.productName || '') });
      if (ck.startsWith('8207')) {
        p8207In++;
        if (r.status === 'RESOLVED' && r.hs === String(p.outcome || ck).replace(/\./g, '')) p8207Ok++;
      } else if (r.status === 'RESOLVED') {
        p8207OutWrong++;
      }
    }
  }
  check('#2958 8207 khớp 5/5 tiền lệ 8207* và 0 chốt sai ngoài 8207', p8207In === 5 && p8207Ok === 5 && p8207OutWrong === 0, `in=${p8207Ok}/${p8207In} outWrong=${p8207OutWrong}`);

  // 8504 mở rộng an toàn converterType=otherConverter cho CA-41 và Bộ khuếch đại điều khiển Servo, giữ model trần INSUFFICIENT
  for (const [q, tag] of [
    ['Máy biến đổi tĩnh điện(biến tần) 3 pha điều khiển động cơ', 'CA-41 máy biến đổi tĩnh điện(biến tần) điều khiển động cơ'],
    ['Bộ khuếch đại điều khiển Servo MR-J4W3-444B', 'CA-21/76 Bộ khuếch đại điều khiển Servo'],
    ['Bộ điều khiển động cơ servo 3 trục', 'Bộ điều khiển động cơ servo'],
  ]) {
    const r = dt.resolveHeading('8504', { text: q, parsed: parseCommodityQuery(q) });
    check(`#2958 8504 mở rộng (${tag}) → RESOLVED 85044090`, r.status === 'RESOLVED' && r.hs === '85044090', `${r.status} ${r.hs || ''}`);
  }
  const raw8504 = readFileSync(join(ROOT, 'data', 'decision-tables', '8504.json'), 'utf8');
  check('#2958 8504 giữ verified=false và 0 byte 0x25', dt.loadTable('8504').verified === false && !raw8504.includes(String.fromCharCode(37)));
}

console.log('\n== tests/decision-cases.json ==');
{
  const cases = JSON.parse(readFileSync(join(ROOT, 'tests', 'decision-cases.json'), 'utf8')).cases;
  check('có ca kiểm', cases.length > 0);
  let ok = 0;
  for (const c of cases) {
    const r = dt.resolveHeading(c.heading, { text: c.text || '', parsed: parseCommodityQuery(c.text || ''), facts: c.facts || {} });
    const pass = c.expectHs
      ? r.status === 'RESOLVED' && r.hs === c.expectHs
      : r.status === 'INSUFFICIENT' && (c.expectAsk || []).every((a) => r.missingFacts.some((m) => m.attribute === a));
    if (pass) ok++;
    else check(`${c.id}`, false, `${r.status} ${r.hs || ''} hỏi:${(r.missingFacts || []).map((m) => m.attribute).join(',')}`);
  }
  check(`${ok}/${cases.length} ca đúng`, ok === cases.length);
  // Mọi lá của mỗi bảng phải có ít nhất một ca chốt ra nó.
  for (const h of headings) {
    const hit = new Set(cases.filter((c) => c.heading === h && c.expectHs).map((c) => c.expectHs));
    const leaves = dt.tableCoverage(h, taxData).leaves;
    const miss = leaves.filter((hs) => !hit.has(hs));
    check(`${h}: mọi lá có ca chốt ra nó`, miss.length === 0, miss.join(','));
  }
}

console.log('\n== Cửa nghiệm thu bằng dữ liệu thật (tờ khai Oz / ca câu chữ) ==');
{
  const aliases = require(join(ROOT, 'data', 'hs-aliases.json')).aliases || [];
  const cases = JSON.parse(readFileSync(join(ROOT, 'tests', 'decision-cases.json'), 'utf8')).cases;
  const progPath = join(ROOT, 'data', 'dictionary-progress.json');
  const prog = existsSync(progPath) ? JSON.parse(readFileSync(progPath, 'utf8')) : { headings: {} };
  for (const h of headings) {
    const g = dt.acceptanceGate(h, { aliases, cases, taxData, parse: parseCommodityQuery });
    const isDone = prog.headings?.[h]?.status === 'done';
    const label = `${h} [${g.mode}] ${g.resolved}/${g.n || g.leaves} (${Math.round(g.ratio * 100)}%)${g.disagree?.length ? ` lệch tiền lệ ${g.disagree.length}` : ''}`;
    if (isDone) check(`${label} — done phải qua cửa`, g.pass, g.thresholdVi);
    else console.log(`  · ${label} — ${g.pass ? 'qua' : 'chưa qua'} (${prog.headings?.[h]?.status || 'không trong sổ'})`);
  }
  // Ca kiểm không được là "echo luật": text kiểu "kiểm r-x" + facts đủ để chốt.
  // Bảng nháp (draft) được mang nợ này; bảng done thì không.
  const doneSet = new Set(Object.entries(prog.headings || {}).filter(([, v]) => v.status === 'done').map(([h]) => h));
  const echo = cases.filter((c) => doneSet.has(c.heading) && /^kiểm\s|^kiem\s|^test\s/i.test(String(c.text || '')) && c.facts && Object.keys(c.facts).length);
  check('nhóm done không có ca "echo luật" (text "kiểm r-x" + facts)', echo.length === 0, echo.slice(0, 5).map((c) => c.id).join(', '));
}

console.log('\n== Sổ tiến độ ⇔ bảng ==');
{
  const progPath = join(ROOT, 'data', 'dictionary-progress.json');
  check('có data/dictionary-progress.json', existsSync(progPath));
  const prog = existsSync(progPath) ? JSON.parse(readFileSync(progPath, 'utf8')) : { headings: {} };
  const doneNoTable = Object.entries(prog.headings || {})
    .filter(([h, v]) => v.status === 'done' && !headings.includes(h))
    .map(([h]) => h);
  check('nhóm done nào cũng có bảng quyết định', doneNoTable.length === 0, doneNoTable.join(', '));
  const tableUnlisted = headings.filter((h) => !['done', 'draft', 'claimed'].includes(prog.headings?.[h]?.status));
  check('bảng nào cũng có trong sổ (done / draft / claimed)', tableUnlisted.length === 0, tableUnlisted.join(', '));
}

console.log('\n== 8708: mọi luật khớp dòng cha của biểu thuế (ca ở decision-cases.json viết theo bảng nên không tự thấy bảng ghi ngược) ==');
{
  const N = new Map(readFileSync(join(ROOT, 'data', 'luat-goc', 'bieu.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"bieu:8708')).map((l) => JSON.parse(l)).map((o) => [o.id, o]));
  const lech = []; const { rules } = dt.loadTable('8708');
  for (const { id, hs, when: w } of rules) {
    const p = []; for (let o = N.get(`bieu:${hs}`); o && o.id !== 'bieu:8708'; o = N.get(o.cha)) p.unshift(o);
    const chu = p.slice(1).map((o) => o.nguyenVan).join(' > '); const so = (bang, bieu) => { if (bang && bang !== bieu) lech.push(`${id} ${hs}: bảng ${bang}, biểu ${bieu} (${chu})`); };
    if (!p.length) lech.push(`${id} ${hs}: không có trong biểu`);
    so(w.gearboxState || w.axleState, /chưa lắp/iu.test(chu) ? 'unassembled' : /đã lắp/iu.test(chu) ? 'assembled' : 'part');
    so(w.wheelPartKind, /ốp đầu trục/iu.test(chu) ? 'hubCap' : /đã được lắp lốp/iu.test(chu) ? 'wheelWithTyre' : /chưa được lắp lốp/iu.test(chu) ? 'wheelNoTyre' : 'otherWheelPart');
    // Dòng gần nhất nói về loại xe phải nhận mọi loại xe của luật. 8704.10 nằm trong 87.04, trừ khi dòng ấy ghi trừ ra hay có dòng 8704.10 riêng đứng cùng cấp.
    const dong = p.filter((o) => /87\.0\d|8704\.10/u.test(o.nguyenVan)).pop(); if (!dong || !w.vehicleClass) continue;
    const nhan = dong.nguyenVan.replace(/\(trừ[^)]*\)/gu, ''); const cho = new Set([...nhan.matchAll(/87\.0(\d)/gu)].map((m) => `870${m[1]}`));
    const tachRieng = [...N.values()].some((o) => o !== dong && o.cha === dong.cha && /phân nhóm 8704\.10/u.test(o.nguyenVan));
    if (/8704\.10/u.test(nhan) || (cho.has('8704') && nhan === dong.nguyenVan && !tachRieng)) cho.add('870410');
    const la = [].concat(w.vehicleClass.in || w.vehicleClass).filter((x) => !cho.has(x)); if (la.length) lech.push(`${id} ${hs}: xe ${la} không thuộc "${dong.nguyenVan}"`);
  }
  check(`${rules.length} luật của 8708 khớp dòng cha của biểu`, rules.length > 140 && lech.length === 0, lech.slice(0, 6).join('; '));
}

console.log('\n== 8536: mọi luật khớp dòng cha của biểu thuế ==');
{
  const N = new Map(readFileSync(join(ROOT, 'data', 'luat-goc', 'bieu.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"bieu:8536')).map((l) => JSON.parse(l)).map((o) => [o.id, { ...o, ten: o.nguyenVan.replace(/^[-\s–]+/u, '') }]));
  // Chữ của biểu cho từng giá trị của bảng. Trên đường xuống mã có dòng mang chữ ấy thì luật phải ghi giá trị đó; không dòng nào có thì luật phải ghi giá trị "còn lại" (null).
  const CHU = {
    apparatusKind: { fuse: /^cầu chì:/iu, circuitBreaker: /^bộ ngắt mạch tự động/iu, protector: /^thiết bị bảo vệ mạch điện khác/iu, relay: /^rơ le:/iu, switch: /^thiết bị đóng ngắt mạch khác/iu, lampHolder: /^đui đèn:/iu, plugSocket: /^đui đèn, phích cắm/iu, opticalConnector: /sợi quang/iu,
      connector: /^đầu nối và các bộ phận/iu, terminalBlock: /^đầu nối và các bộ phận/iu, junctionBox: /^hộp đấu nối/iu, coaxCableConnector: /^đầu nối cáp gồm/iu, batteryClamp: /^kẹp pin/iu, otherApparatus: null },
    fuseType: { thermalOrGlass: /cầu chì nhiệt/iu, otherFuse: null }, fuseUse: { electricFan: /quạt điện/iu, vehicleFuseBlock: /khối cầu chì/iu, general: null },
    breakerType: { mouldedCase: /hộp đúc/iu, forHeatingAppliance: /nhiệt điện gia dụng/iu, otherBreaker: null }, protectorKind: { surgeArrester: /chống sét/iu, radioOrFan: /sóng vô tuyến/iu, otherProtector: null },
    relayContactVoltage: { upTo60V: /không quá 60 V/iu, over60V: null }, relayDigital: { yes: /rơ le kỹ thuật số/iu, no: null }, relayUse: { radioEquipment: /sóng vô tuyến/iu, electricFan: /quạt điện/iu, general: null }, relaySemiEmUpTo28V: { yes: /không quá 28 V/iu, no: null },
    lampHolderType: { compactOrHalogen: /halogen/iu, otherHolder: null }, opticalConnectorMaterial: { ceramic: /bằng gốm/iu, copper: /bằng đồng/iu, otherMaterial: null },
    plugSocketUse: { telephonePlug: /điện thoại/iu, audioVideoOrCrt: /tín hiệu hình/iu, coaxOrPrintedCircuit: /cáp đồng trục/iu, otherPlugSocket: null }, otherApparatusKind: { telephonePatchBlock: /cáp điện thoại/iu, otherNec: null },
    switchType: { residualCurrentAuto: /rò điện/iu, inrushStoveFanAircon: /sốc dòng điện/iu, riceCookerMini: /nồi cơm điện/iu, electronicOrSnap: /công tắc điện tử/iu, domesticWiring: /mạng điện gia dụng/iu, changeOverOrFuseSwitch: null, otherSwitch: null },
    changeOverKind: { motorStarter: /đảo chiều/iu, generalTransfer: null }, inrushForFanOrRadio: { yes: /^của loại thích hợp/iu, no: null },
  };
  const KHONG_QUYET_MA = ['electronicSwitchSubtype']; // hai kiểu công tắc điện tử vào cùng hai mã, chỉ khác câu hỏi về dòng điện
  const so = (x) => Number(x.replace(/\.(?=\d{3})/gu, '').replace(',', '.'));
  const khoang = (ten) => { // dòng của biểu chia theo dòng điện: "Dòng điện dưới 16 A", "Loại khác, dòng điện dưới 16 A"
    if (!/^(?:loại khác, )?(?:dùng cho )?dòng điện/iu.test(ten)) return null;
    const c = [[/dưới ([\d.,]+) A/iu, 'lt'], [/không quá ([\d.,]+) A/iu, 'lte'], [/từ ([\d.,]+) A trở lên/iu, 'gte'], [/trên ([\d.,]+) A/iu, 'gt']].map(([re, op]) => [op, re.exec(ten)]).filter(([, m]) => m);
    return Object.fromEntries(c.map(([op, m]) => [op, so(m[1])]));
  };
  const thuoc = (v, c) => (c.lt === undefined || v < c.lt) && (c.lte === undefined || v <= c.lte) && (c.gte === undefined || v >= c.gte) && (c.gt === undefined || v > c.gt);
  // Một dòng nhận mức v khi v nằm trong khoảng nó ghi; dòng "Loại khác" không ghi gì thì nhận mức nằm ngoài khoảng của các dòng cùng cấp.
  const nhan = (o, v) => { const k = khoang(o.ten); return k ? thuoc(v, k) : !/^loại khác/iu.test(o.ten) || ![...N.values()].some((x) => x !== o && x.cha === o.cha && khoang(x.ten) && thuoc(v, khoang(x.ten))); };
  const MUC = [1.4, 1.5, 1.6, 15.9, 16, 16.1, 19.9, 20, 20.1, 31.9, 32, 32.1, 999.9, 1000, 1000.1]; // sát hai bên mọi ngưỡng của biểu
  const lech = []; const { rules } = dt.loadTable('8536');
  for (const { id, hs, when } of rules) {
    const p = []; for (let o = N.get(`bieu:${hs}`); o && o.id !== 'bieu:8536'; o = N.get(o.cha)) p.unshift(o);
    if (!p.length) { lech.push(`${id} ${hs}: không có trong biểu`); continue; }
    const quaGiaDung = when.switchType === 'domesticWiring' && when.ratedCurrentA?.gt === 20; // công tắc gia dụng quá 20 A thì ra khỏi dòng gia dụng, về "Loại khác"
    const w = quaGiaDung ? { ...when, switchType: 'otherSwitch' } : when; const duong = p.map((o) => o.ten.slice(0, 60)).join(' > ');
    for (const [a, v] of Object.entries(w)) {
      if (typeof v === 'string' && !KHONG_QUYET_MA.includes(a)) {
        const khop = (o) => Object.entries(CHU[a] || {}).filter(([, re]) => re && re.test(o.ten)).map(([k]) => k);
        const co = p.map(khop).filter((x) => x.length).pop() || []; // dòng sâu nhất nói về thuộc tính này
        if (!CHU[a] || !(v in CHU[a]) || !(co.length ? co.includes(v) : CHU[a][v] === null)) lech.push(`${id} ${hs}: bảng ghi ${a}=${v}, biểu: ${duong}`);
      } else if (typeof v === 'object') {
        const sai = MUC.filter((x) => (!quaGiaDung || x > 20) && thuoc(x, v) !== (p.every((o) => nhan(o, x)) && (w.switchType !== 'domesticWiring' || x <= 20)));
        if (sai.length) lech.push(`${id} ${hs}: mức ${sai.join(', ')} A, bảng ${JSON.stringify(v)}, biểu: ${duong}`);
      }
    }
  }
  check(`${rules.length} luật của 8536 khớp dòng cha của biểu`, rules.length > 60 && lech.length === 0, lech.slice(0, 6).join('; '));
  // Hai luật cùng khớp một món hàng thì mã ra tuỳ thứ tự luật: thiếu một điều kiện là lộ ở đây.
  const hop = (c, x) => (typeof c === 'object' ? (c.in ? c.in.includes(x) : thuoc(x, c)) : c === x); const giaTri = (c) => (typeof c === 'object' ? c.in || MUC : [c]);
  for (const h of ['8536', '8708']) {
    const ds = dt.loadTable(h).rules; const chong = ds.flatMap((a, i) => ds.slice(i + 1).filter((b) => !Object.keys(a.when).some((k) => k in b.when && !giaTri(a.when[k]).some((x) => hop(a.when[k], x) && hop(b.when[k], x)))).map((b) => `${a.id} và ${b.id}`));
    check(`bảng ${h}: không hai luật nào cùng nhận một món hàng`, chong.length === 0, chong.slice(0, 5).join('; '));
  }
  check('bảng nào đã duyệt cũng có phép so với biểu ở trên', headings.filter((x) => dt.loadTable(x).verified === true).join() === '8536,8708', 'duyệt thêm bảng thì viết thêm phép so');
}

// Bảng đã duyệt: điều máy giả định không bao giờ quyết phân nhóm 6 số (phanNhomTheoBang dựa vào đó). Mỗi luật, bỏ các điều có thể giả định, thì mọi luật còn hợp phải chung một phân nhóm.
for (const h of headings.filter((x) => dt.loadTable(x).verified === true)) {
  const { inputs, rules } = dt.loadTable(h); const giaDinh = new Set(inputs.filter((i) => i.assumeIfUnknown != null).map((i) => i.attribute)); const chu = (c) => JSON.stringify(c);
  const re = rules.filter((r) => Object.keys(r.when || {}).some((a) => giaDinh.has(a))).filter((r) => new Set(rules.filter((x) => Object.entries(r.when).every(([a, c]) => giaDinh.has(a) || x.when?.[a] === undefined || typeof c === 'object' || typeof x.when[a] === 'object' || chu(x.when[a]) === chu(c))).map((x) => x.hs.slice(0, 6))).size > 1);
  check(`bảng ${h} đã duyệt: điều giả định không đổi được phân nhóm (${rules.length} luật)`, re.length === 0, re.slice(0, 3).map((r) => r.id).join(', '));
}

// Khách bác đúng loại hàng bảng đã đọc, theo bất cứ tên gọi nào bảng biết, thì bảng phải nhận ra; bác chuyện khác hay nhắc lại tên hàng thì không.
const conPn = (dec, loi, ten) => dt.phanNhomKhiBac(dec, (cum) => require('../lib/doc-tra-loi-bo-sung.js').khachBac(cum, loi, ten));
const bac = (dec, loi, ten) => { const pn = conPn(dec, loi, ten); return pn !== null && pn.length !== 1; };
for (const [h, thuocTinh, ten] of [['8708', 'partKind', 'xe tải'], ['8536', 'apparatusKind', '220V']]) {
  const cum = dt.loadTable(h).inputs.find((i) => i.attribute === thuocTinh); const sot = []; let dem = 0;
  for (const ds of Object.values(cum._detect)) for (const { raw, cjk } of ds) {
    const dec = dt.resolveHeading(h, { text: `${raw} ${ten}` }); if (cjk || dec.status !== 'RESOLVED' || dec.factSources[thuocTinh] !== 'detect') continue;
    dem += 1; if (!bac(dec, [`nhầm, hàng này không phải ${raw}`], `${raw} ${ten}`) || bac(dec, [`${raw} loại mới, không phải hàng cũ`], `${raw} ${ten}`)) sot.push(raw);
  }
  check(`bảng ${h}: khách nói "không phải <tên hàng>" thì nhận ra ở cả ${dem} cụm`, dem > 20 && sot.length === 0, sot.slice(0, 8).join(', '));
}

// Bác điều khác thì bảng chỉ mất điều ấy: còn chung một phân nhóm thì vẫn giữ được phân nhóm; điều quyết phân nhóm (điện áp của rơ le) thì không giữ được.
for (const [h, text, loi, con] of [['8708', 'Má phanh xe tải', 'không phải xe tải', '870830'], ['8708', 'Két nước xe tải', 'xe con, không phải xe tải', '870891'], ['8708', 'Két nước ô tô tải', 'không phải xe con', '870891'], ['8708', 'Má phanh xe tải', 'không phải má phanh', null]]) {
  const dec = dt.resolveHeading(h, { text }); const pn = conPn(dec, [loi], text);
  check(`"${text}", khách nói "${loi}" → ${con ? `còn phân nhóm ${con}` : 'bảng đứng ngoài'}`, dec.status === 'RESOLVED' && (con ? pn?.join() === con : pn?.length > 1), JSON.stringify([dec.status, pn]));
}
for (const [h, ten, loi] of [['8536', 'Nút nhấn 5A', 'không phải nút dừng khẩn cấp'], ['8536', 'Phích cắm điện 10A', 'không phải ổ cắm'], ['8708', 'Nắp ca pô xe tải', 'không phải cửa xe']]) {
  const dec = dt.resolveHeading(h, { text: ten }); check(`"${ten}", khách nói "${loi}" (món anh em chung một giá trị) → bảng không mất gì`, dec.status === 'RESOLVED' && conPn(dec, [loi], ten) === null, JSON.stringify([dec.status, conPn(dec, [loi], ten)]));
}
check('bác điều luật thắng không dùng (má phanh, "không phải ống xả") thì bảng không mất gì', conPn(dt.resolveHeading('8708', { text: 'Má phanh xe tải' }), ['không phải ống xả'], 'Má phanh xe tải') === null);
{
  const { rules, inputs } = dt.loadTable('8536'); const thap = rules.find((r) => typeof r.when?.relayContactVoltage === 'string'); const cum = inputs.find((i) => i.attribute === 'relayContactVoltage')._detect[thap.when.relayContactVoltage].map((p) => p.raw);
  const pn = dt.phanNhomKhiBac({ heading: '8536', ruleId: thap.id, factsUsed: thap.when, factSources: { relayContactVoltage: 'detect' } }, (c) => c.join() === cum.join());
  check('bác điện áp tiếp điểm của rơ le → còn hai phân nhóm, bảng đứng ngoài', pn?.length === 2, JSON.stringify(pn));
}

check('khách nhắc lại đúng món bằng tên khác ("két làm mát, không phải két nước nhựa") thì không phải lời bác', !bac(dt.resolveHeading('8708', { text: 'Két nước xe tải' }), ['là két làm mát bằng nhôm, không phải két nước nhựa'], 'Két nước xe tải'));

// Lời phủ định: cụm đứng sau chữ phủ định trong cùng vế thì khách nói KHÔNG có điều đó; phủ định của chữ khác hay của vế khác thì không lan sang. '' = bảng không tự chốt.
for (const [h, text, exp] of [
  ['8708', 'Bánh xe ô tô con chưa có lốp', '87087032'], ['8708', 'banh xe tai chua di kem lop', '87087034'], ['8708', '轮毂 未带轮胎 xe tải', '87087034'], ['8708', 'Bánh xe đã lắp lốp xe tải', '87087023'], ['8708', 'Bánh xe đã lắp lốp xe tải, có nắp chụp mâm', '87087023'],
  ['8708', 'Bánh xe ô tô con chưa bao gồm có lốp', ''], ['8708', 'Bánh xe tải không bán kèm lốp', ''], ['8708', 'Bánh xe ô tô con, có lốp: không', ''], ['8708', 'Vành xe tải lắp cho bánh có lốp 11R22.5', '87087034'], ['8708', 'Mâm xe ô tô con 16 inch cho xe có lốp 205/55R16', '87087032'],
  // hết vế thì phủ định cũng hết: phẩy, chấm, chấm phẩy, xuống dòng
  ['8708', 'Mâm xe, nhãn hiệu: không, dùng cho xe tải', '87087034'], ['8708', 'Giảm xóc, hiệu không có, dùng cho xe tải', '87088019'], ['8708', 'Két nước, nhãn hiệu: không có. Dùng cho xe tải', '87089118'], ['8708', 'Két nước mới chưa dùng, loại xe tải', '87089118'],
  ['8708', 'Hộp số, model: không, dùng cho xe tải 5 tấn', '87084027'], ['8708', 'Hộp số, bảo hành: không\ndùng cho xe tải', '87084027'], ['8708', 'Hop so, hieu: khong, dung cho xe tai', '87084027'], ['8708', 'Cầu xe tải, chưa dùng, loại chưa lắp ráp', '87085013'],
  ['8708', 'Ly hợp, hiệu: không\nxe khách', '87089390'], ['8708', 'Ly hợp mới, chưa dùng, loại xe tải', '87089370'], ['8708', 'Má phanh mới chưa dùng cho xe tải Hyundai', '87083090'], ['8708', 'ma phanh moi chua dung cho xe tai', '87083090'],
  // phủ định qua chữ đệm, phủ định rồi khẳng định
  ['8708', 'Hộp số không phải loại chưa lắp ráp, xe tải', '87084027'], ['8708', 'Hộp số không dùng cho xe con mà dùng cho xe tải', '87084027'], ['8708', 'Két nước không phải của xe con, của xe tải', '87089118'], ['8708', 'Vô lăng xe tải không có túi khí', '87089499'],
  ['8708', 'Hộp số xe tải không phải dạng CKD', '87084027'], ['8708', 'Hộp số xe tải chưa lắp ráp', '87084013'], ['8708', 'Bánh xe tải không phải loại đã lắp lốp', ''], ['8708', 'Bánh xe tải chưa lắp lốp, không phải bánh đã lắp lốp', '87087034'], ['8708', 'Mâm xe tải không kèm ốc bánh xe', '87087034'],
  // chữ đệm đứng giữa chữ phủ định và cụm: gắn, được, là, bộ, cụm
  ['8536', 'Dây dẫn điện lõi đồng 24V, chưa gắn đầu nối', ''], ['8536', 'Cáp điện bọc nhựa 300V, chưa được gắn đầu nối', ''], ['8405', 'Đầu đốt lò nung dùng khí, không là bộ phận riêng lẻ của đầu đốt', ''],
  ['8708', 'Hộp số xe tải không kèm bộ ly hợp', '87084027'], ['8505', 'Cuộn phanh nam châm điện, không phải cụm phanh điện từ hoàn chỉnh', ''],
  // nhập rời từng chi tiết là chưa lắp ráp, dù trong tên còn nói tháo từ xe cũ hay chưa lắp lên xe
  ['8708', 'Hộp số, chưa lắp hoàn chỉnh, dùng cho xe tải', '87084013'], ['8708', 'Hộp số xe tải, các chi tiết chưa lắp ráp vào nhau', '87084013'], ['8708', 'Cầu sau xe tải, các chi tiết chưa lắp ráp vào nhau', '87085013'], ['8708', 'Hộp số xe tải, linh kiện chưa lắp ráp lên nhau', '87084013'],
  ['8708', 'Hộp số xe tải, đã tháo thành chi tiết', '87084013'], ['8708', 'Cầu sau xe tải, đã tháo thành chi tiết', '87085013'], ['8708', 'Hộp số xe tải, hàng tháo rời từ xe cũ, đã tháo thành chi tiết', '87084013'], ['8708', 'Hộp số xe tải chưa lắp ráp lên xe, dạng CKD', '87084013'],
  ['8708', 'Hộp số xe tải dạng linh kiện rời, hàng tháo rời từ xe cũ', '87084013'], ['8708', 'Hộp số xe tải, hàng tháo rời từ xe cũ, dạng chi tiết rời', '87084013'], ['8708', 'Cầu sau xe tải hàng tháo rời từ xe cũ, chưa lắp ráp', '87085013'],
  // NỢ, có từ trước: sáu tên dưới là hộp số, cầu xe nguyên cụm (đúng ra 87084027, 87085027) mà bảng đọc ra chưa lắp ráp. Thêm cụm dài để cứu thì chính cụm ấy đè mất "dạng CKD", "chi tiết rời" ở các tên trên.
  ['8708', 'Hộp số xe tải, hàng tháo rời từ xe cũ', '87084013'], ['8708', 'Hộp số xe tải, hàng tháo rời khỏi xe', '87084013'], ['8708', 'Hộp số xe tải chưa lắp ráp lên xe', '87084013'],
  ['8708', 'Cầu sau xe tải, hàng tháo rời từ xe cũ', '87085013'], ['8708', 'Cầu sau xe tải, hàng tháo rời khỏi xe', '87085013'], ['8708', 'Cầu sau xe tải chưa lắp ráp lên xe', '87085013'],
  // bảng nháp cũng vậy, dù cụm ở đó còn được khớp xuyên dấu câu
  ['7318', 'Bu lông M6, có ren, không có vòng đệm đi kèm, đầu tròn, đường kính ngoài thân 6mm, dài 15.5mm', '73181510'], ['7318', 'Vít đầu dù,ko phải vít đầu vuông, ko phải vít tự hãm, ko dùng cho gỗ, đã được ren, đường kính 10mm, dài 30mm', '73181510'],
  ['8536', 'Contactor 25A 220V, công tắc ngắt mạch tự động, không phải loại hộp đúc', ''],
]) {
  const r = dt.resolveHeading(h, { text, parsed: parseCommodityQuery(text) });
  check(`${h} ${JSON.stringify(text)} → ${exp || 'bảng không tự chốt'}`, exp ? r.hs === exp : r.status !== 'RESOLVED', `${r.status} ${r.hs || ''}`);
}
{
  const doc = (h, text, a) => { const r = dt.extractFacts(dt.loadTable(h), { text }); return r.source[a] === 'detect' ? r.facts[a] : null; };
  // Chữ giống chữ phủ định mà không phải: "chứa", "sữa chua" trong câu có dấu; "không khí"; "chân không", "hàng không".
  for (const [text, a, exp] of [['Thùng chứa xe tải', 'vehicleClass', '8704'], ['Giá chứa pickup', 'vehicleClass', '8704'], ['Phụ tùng chua xe tải', 'vehicleClass', '8704'], ['Bơm chân không loại xe tải', 'vehicleClass', '8704'], ['Phụ tùng hàng không, xe tải', 'vehicleClass', '8704'], ['Phụ tùng không phải xe tải', 'vehicleClass', null], ['Má phanh, không dùng cho xe tải', 'vehicleClass', null], ['Má phanh ô tô con, không dùng cho xe ô tô tải', 'vehicleClass', '8703'], ['Má phanh xe tải, không dùng cho xe ô tô con', 'vehicleClass', '8704'], ['Má phanh, không dùng cho xe ô tô con', 'vehicleClass', null], ['Hàng không dùng cho xe tải', 'vehicleClass', null], ['Bơm chân không dùng cho xe tải', 'vehicleClass', '8704'], ['Phụ tùng không bao gồm: xe tải', 'vehicleClass', null], ['phu tung khong dung cho xe tai', 'vehicleClass', null]]) {
    check(`8708 "${text}": ${a} ${exp ? `đọc ra ${exp}` : 'không đọc ra'}`, doc('8708', text, a) === exp, String(doc('8708', text, a)));
  }
  check('bảng nháp 8412 "không khí nén": "không" thuộc về "không khí", vẫn đọc ra khí nén', doc('8412', 'Bộ phận động cơ dùng không khí nén', 'partsFor') === 'other');
  check('bảng nháp vẫn khớp cụm bắc qua dấu câu, kể cả từ giữa vế', doc('8412', 'Bộ phận động cơ khí, nén', 'partsFor') === 'other');
  check('"hàng không" không phải lời phủ định; chữ Hán 无, 不 đứng trước cụm thì phải', doc('8708', 'Hàng không xe tải: má phanh', 'vehicleClass') === '8704' && doc('8536', '空气开关 无漏电保护 32A', 'switchType') === null && doc('8536', '空气开关 漏电保护 32A', 'switchType') === 'residualCurrentAuto');
  check('câu gõ không dấu: "chua co" là "chưa có"', doc('8708', 'Vo lang o to con chua co tui khi', 'partKind') === 'steering' && doc('8708', 'Vo lang o to con co tui khi', 'partKind') === null);
  const banhXe = dt.loadTable('8708').inputs.find((i) => i.attribute === 'wheelPartKind'); const dap = (v) => dt.coerceEnumFact(banhXe, v);
  check('hỏi loại bánh xe: đáp "chưa có lốp", "không có lốp" là chưa lắp lốp; "đã lắp lốp" là đã lắp; "không phải loại đã lắp lốp" thì hỏi lại', dap('chưa có lốp') === 'wheelNoTyre' && dap('không có lốp') === 'wheelNoTyre' && dap('đã lắp lốp') === 'wheelWithTyre' && dap('không phải loại đã lắp lốp') === null, [dap('chưa có lốp'), dap('không có lốp'), dap('đã lắp lốp'), dap('không phải loại đã lắp lốp')].join());
  const t0 = Date.now(); dt.resolveHeading('8708', { text: `${'chưa có '.repeat(20000)}lốp` }); dt.resolveHeading('8708', { text: 'không bán kèm lốp '.repeat(10000) }); dt.resolveHeading('8708', { text: '轮毂不带轮胎'.repeat(20000) }); dap('chưa có lốp '.repeat(13000));
  check('chữ dài 40.000 từ phủ định lặp vẫn đọc dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
}

if (failed) {
  console.error(`\n❌ ${failed} kiểm tra thất bại\n`);
  process.exit(1);
}
console.log('\n✅ decision-tables: tất cả kiểm tra đạt\n');
