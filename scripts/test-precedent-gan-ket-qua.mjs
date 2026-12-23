#!/usr/bin/env node
/**
 * Issue #443 — tra_tien_le bỏ sót tiền lệ CÓ SẴN trong kho (ca 3609/TB-TCHQ).
 *
 * Ca thật 22/10: khách hỏi "bộ truyền động điện cho van bướm 0,75 kW" → /api/precedents?q=
 * trả found:false dù 3609/TB-TCHQ (85013170, SMC Electric Actuator) CÓ trong precedents.json.
 * Đo lại: bản ghi ĐÚNG đứng top-1 khi bỏ ngưỡng (sim 0,381) nhưng dưới ngưỡng 0,55 → bị nuốt.
 *
 * Sửa theo hướng đã chốt trong issue (thay cho đề xuất maTb ban đầu):
 *   1. found:false vẫn trả `ganKetQua[]` — top-3 cận kề dưới ngưỡng, kèm similarity +
 *      cờ biChanTran (điểm bị chặn trần 0,45 vì không trúng tên) — người/LLM tầng trên tự quyết.
 *   2. `maTb` hạ cấp thành đường xác minh/trích dẫn: tra THẲNG theo số hiệu, không qua chấm điểm.
 *
 * Nghiệm thu trong issue:
 *   · tra_tien_le(moTa="bộ truyền động điện cho van") → 3609/TB-TCHQ trong ganKetQua[] dù found:false.
 *   · tra_tien_le(maTb="3609") → trả đúng bản ghi (hs 85013170).
 */
import './test-isolate-data.mjs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';

const require = createRequire(import.meta.url);
const { searchPrecedents, findBySoHieu, NGUONG_KHOP_TIEN_LE } = require('../lib/precedent-search.js');

let passed = 0;
let failed = 0;
function assert(name, cond, detail) {
  if (cond) { console.log('PASS', name); passed += 1; }
  else { console.log('FAIL', name, detail || ''); failed += 1; }
}

// ── 1. Ca 3609: found:false nhưng ganKetQua giữ bản ghi ĐÚNG ở top ───────────
const LOI_KHACH = 'bộ truyền động điện cho van bướm';
const duoiNguong = searchPrecedents(LOI_KHACH, { topK: 3, minSimilarity: NGUONG_KHOP_TIEN_LE });
assert('lời khách: dưới ngưỡng 0,55 → rỗng (giữ nguyên hành vi found:false)', duoiNguong.length === 0,
  JSON.stringify(duoiNguong.map((m) => [m.precedent.precedentId, +m.similarity.toFixed(3)])));

const gan = searchPrecedents(LOI_KHACH, { topK: 3, minSimilarity: 0 });
assert('ganKetQua không rỗng', gan.length > 0);
// #3306: kho thêm 132 tiền lệ TB-CHQ 2025–2026 ⇒ 94/TB-CHQ (0,389) chen trên 3609/TB-TCHQ (0,385; trước là 0,381 và đứng hạng 1).
// Nghiệm thu issue là "3609/TB-TCHQ trong ganKetQua[]" ⇒ ghim hạng ≤ 2 (không nới tới hạng 3).
assert('ganKetQua giữ ĐÚNG 3609/TB-TCHQ trong 2 mục đầu (nghiệm thu issue)',
  gan.slice(0, 2).some((m) => m?.precedent?.precedentId === 'tb-3609-TB-TCHQ'),
  JSON.stringify(gan.map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(3)])));
assert('ganKetQua mỗi kết quả có similarity', gan.every((m) => typeof m.similarity === 'number'));

// Query theo cấu tạo — bản ghi 3609 cũng phải xuất hiện trong cận kề
const ganCauTao = searchPrecedents('xylanh điện động cơ bước trục vít me SMC', { topK: 3, minSimilarity: 0 });
assert('query theo cấu tạo: 3609 trong ganKetQua top-3',
  ganCauTao.slice(0, 3).some((m) => m.precedent.precedentId === 'tb-3609-TB-TCHQ'),
  JSON.stringify(ganCauTao.map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(3)])));

// ── 2. Cờ biChanTran — điểm bị chặn trần 0,45 vì không trúng tên ─────────────
// "van bướm gate valve pneumatic actuator positioner" không trúng từ nào trong TÊN
// các tiền lệ chuẩn → phần lớn kết quả phải mang cờ (similarity ≤ 0,45).
const chanTran = searchPrecedents('rotary paddle wheel flow indicator sensor', { topK: 8, minSimilarity: 0 });
const coCo = chanTran.filter((m) => m.biChanTran === true);
assert('có kết quả mang cờ biChanTran', coCo.length > 0,
  JSON.stringify(chanTran.map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(3), m.biChanTran])));
assert('kết quả biChanTran luôn có similarity ≤ 0,45', coCo.every((m) => m.similarity <= 0.45 + 1e-9),
  JSON.stringify(coCo.map((m) => +m.similarity.toFixed(3))));

// Ca trúng tên → KHÔNG được gắn cờ (top-1 là bản ghi 3609 khớp nguyên văn; record
// TCO glovebox khác tên hàng nên có cờ là đúng hành vi, không phải lỗi)
const trung = searchPrecedents('Electric Actuator thiết bị truyền động điện', { topK: 3, minSimilarity: 0 });
assert('top-1 khớp nguyên văn tên → không có cờ biChanTran', trung[0]?.biChanTran === false,
  JSON.stringify(trung.map((m) => [m.precedent?.precedentId, m.biChanTran])));

// ── 3. findBySoHieu — đường xác minh/trích dẫn theo số hiệu ──────────────────
const r1 = findBySoHieu('3609');
assert('maTb="3609" → đúng bản ghi 3609/TB-TCHQ', r1.length >= 1 && r1.every((x) => String(x.precedent.tbTchqNumber).startsWith('3609')),
  JSON.stringify(r1.map((x) => x.precedent.tbTchqNumber)));
assert('bản ghi tra theo số hiệu có HS 85013170 (ca SMC trong issue)', r1.some((x) => x.finalHsCode === '85013170'),
  JSON.stringify([...new Set(r1.map((x) => x.finalHsCode))]));
assert('tra theo số hiệu có xacMinh + loaiNguon (format thống nhất)', r1.every((x) => x.loaiNguon && x.xacMinh));

const r2 = findBySoHieu('3609/TB-TCHQ');
assert('maTb="3609/TB-TCHQ" nguyên dạng → cùng kết quả', r2.length === r1.length);
const r3 = findBySoHieu('TB 3609');
assert('maTb="TB 3609" (chữ lẫn số) → cùng kết quả', r3.length === r1.length);
const r4 = findBySoHieu('1679759');
assert('số hiệu quốc tế TCO 1679759 → tra được', r4.length === 1 && String(r4[0].precedent.precedentId).includes('1679759'),
  JSON.stringify(r4.map((x) => x.precedent?.precedentId)));
assert('số hiệu không tồn tại → rỗng (không bịa)', findBySoHieu('9999/TB-TCHQ').length === 0);
assert('rỗng → rỗng, không nổ', findBySoHieu('').length === 0 && findBySoHieu('///').length === 0);

// ── 4. #3146 Mục 2: biChanTran không bao giờ vượt trần 0,45 hay lọt vào matches >= 0,55 ──
const Q_AGV = 'Robot giao hàng tự hành, xe tự hành AGV vận chuyển hàng';
const agvMatches = searchPrecedents(Q_AGV, { topK: 15, minSimilarity: NGUONG_KHOP_TIEN_LE });
assert('#3146 AGV minSimilarity=0,55: còn khớp trực tiếp và 0 hit mang cờ biChanTran',
  agvMatches.length > 0 && agvMatches.every((m) => m.biChanTran === false),
  JSON.stringify(agvMatches.map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(4), m.biChanTran])));
assert('#3146 AGV minSimilarity=0,55: không lọt TCO 1679759 hay CBP M82907 qua cầu nối',
  !agvMatches.some((m) => /1679759|M82907/.test(String(m.precedent?.precedentId || ''))),
  JSON.stringify(agvMatches.map((m) => m.precedent?.precedentId)));

const agvAll = searchPrecedents(Q_AGV, { topK: 15, minSimilarity: 0 });
const agvChan = agvAll.filter((m) => m.biChanTran === true);
assert('#3146 AGV minSimilarity=0: mọi hit biChanTran=true (kể cả cầu nối) đều có similarity <= 0,45',
  agvChan.length > 0 && agvChan.every((m) => m.similarity <= 0.45 + 1e-9),
  JSON.stringify(agvChan.map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(4)])));

const agvBoostSameHs = searchPrecedents(Q_AGV, { topK: 15, minSimilarity: 0, maHs: '84213900' });
assert('#3146 AGV có maHs cùng nhóm 8421: hit biChanTran vẫn bị kẹp <= 0,45',
  agvBoostSameHs.filter((m) => m.biChanTran === true).every((m) => m.similarity <= 0.45 + 1e-9),
  JSON.stringify(agvBoostSameHs.filter((m) => m.biChanTran === true).map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(4)])));

const gloveMatches = searchPrecedents('glove box gas purification', { topK: 5 });
assert('#3146 CA NGƯỢC khớp đúng tên: glove box vẫn trả TCO 1679759 (biChanTran=false) và CBP M82907 (<= 0,45)',
  gloveMatches.some((m) => /1679759/.test(String(m.precedent?.precedentId || '')) && m.biChanTran === false)
    && gloveMatches.some((m) => /M82907/.test(String(m.precedent?.precedentId || '')) && m.similarity <= 0.45 + 1e-9),
  JSON.stringify(gloveMatches.map((m) => [m.precedent?.precedentId, +m.similarity.toFixed(4), m.biChanTran])));

// ── 5. #3146 khóa hợp đồng #359: BOOST_CUNG_NHOM chỉ nâng thứ hạng, không sinh match ảo dưới ngưỡng 0,55 ──
const vanMatches = searchPrecedents('van điện từ khí nén 5/2', { topK: 5, minSimilarity: NGUONG_KHOP_TIEN_LE, maHs: '84122100' });
assert('#3146 BOOST_CUNG_NHOM không kéo 757/TB-TCHQ (84123100, điểm gốc 0,5105 < 0,55) vượt ngưỡng 0,55',
  vanMatches.every((m) => !m.finalHsCode.startsWith('8412'))
    && vanMatches.some((m) => m.finalHsCode.startsWith('8481')),
  JSON.stringify(vanMatches.map((m) => [m.finalHsCode, m.precedent?.tbTchqNumber, +m.similarity.toFixed(4)])));

const { tienLeUngHo } = require('../lib/do-thi/tien-le-ung-ho.js');
const tlVan8412 = await tienLeUngHo('van điện từ khí nén 5/2', '84122100');
assert('#3146 tienLeUngHo van khí nén chốt 84122100 giữ cungNhom === 0 và ungHo === false',
  tlVan8412.cungNhom === 0 && tlVan8412.ungHo === false,
  JSON.stringify(tlVan8412));

const coiStrict = searchPrecedents('Còi điện dùng cho xe ô tô, đã lắp ráp hoàn chỉnh', { topK: 6, minSimilarity: NGUONG_KHOP_TIEN_LE, maHs: '85371019' });
assert('#3146 CA NGƯỢC maHs: 1159/TB-TCHQ (85371019, điểm gốc 0,5684 >= 0,55) vẫn được đẩy lên đầu với ~0,6284',
  coiStrict.length > 0
    && coiStrict[0].finalHsCode === '85371019'
    && coiStrict[0].similarity > 0.62
    && coiStrict.some((m) => m.finalHsCode.startsWith('8512')),
  JSON.stringify(coiStrict.map((m) => [m.finalHsCode, +m.similarity.toFixed(4)])));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
