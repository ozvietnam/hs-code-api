#!/usr/bin/env node
/**
 * Khoá chặt bộ bóc câu hỏi (lib/query-parse.js).
 *
 * Hai rủi ro canh:
 *  1. GỠ NHẦM — gỡ "thủy lực" khỏi "dầu thủy lực" là mất luôn mặt hàng.
 *  2. GỠ QUÁ TAY — gỡ "nâng" khỏi "bàn nâng" (bản đầu đã dính) biến xe bàn nâng
 *     thành "xe bàn". Từ dẫn thông số chỉ được gỡ khi nó THỰC SỰ dẫn một số.
 */
import './test-isolate-data.mjs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { parseCommodityQuery } = require(join(ROOT, 'lib', 'query-parse.js'));

let failed = 0;
const check = (name, cond, detail = '') => {
  if (cond) console.log(`  ✓ ${name}`);
  else { failed++; console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); }
};
const P = (q) => parseCommodityQuery(q);

console.log('\n== Danh từ lõi ==');
check('"xe bàn nâng thủy lực 500kg cao 1.5m" → lõi "xe bàn nâng"', P('xe bàn nâng thủy lực 500kg cao 1.5m').coreVi === 'xe bàn nâng');
check('"bàn nâng thủy lực" → lõi "bàn nâng"', P('bàn nâng thủy lực').coreVi === 'bàn nâng');
check('KHÔNG gỡ "nâng" đứng một mình', P('xe nâng tay 2 tấn').coreVi.includes('nâng'));
check('"thép tấm làm khuôn p20 20mm" giữ mác trong lõi', P('thép tấm làm khuôn p20 20mm').coreVi === 'thép tấm làm khuôn p20');

console.log('\n== Không gỡ nhầm khi cơ cấu là một phần tên hàng ==');
for (const q of ['dầu thủy lực', 'vôi thủy lực', 'xi măng thủy lực', 'máy nén khí nén']) {
  check(`"${q}" giữ nguyên`, P(q).coreVi === q, `nhận "${P(q).coreVi}"`);
}
check('"dầu thủy lực" vẫn GHI NHẬN cơ cấu (keptInCore)', P('dầu thủy lực').mechanisms[0]?.keptInCore === true);

console.log('\n== Thông số ==');
{
  const r = P('xe bàn nâng thủy lực 500kg cao 1.5m');
  check('bóc 500kg', r.specs.some((s) => s.value === 500 && s.unit === 'kg'));
  check('bóc cao 1.5m thành height', r.specs.some((s) => s.dimension === 'height' && s.value === 1.5 && s.unit === 'm'));
  check('"2 tấn" chuẩn hoá đơn vị', P('xe nâng tay 2 tấn').specs.some((s) => s.unit === 'tấn'));
  check('"7.5kW" → kw', P('máy nén khí 7.5kW').specs.some((s) => s.unit === 'kw' && s.value === 7.5));
  check('"3 pha" không nuốt "pha" khỏi lõi sai chỗ', P('biến tần 3 pha').coreVi === 'biến tần');
}

console.log('\n== Cơ cấu + mác ==');
check('thủy lực → driveType hydraulic', P('bàn nâng thủy lực').mechanisms[0]?.driveType === 'hydraulic');
check('tự hành → mobility', P('xe nâng tự hành').mechanisms.some((m) => m.mobility === 'self-propelled'));
check('bóc mác P20', P('thép tấm p20').materialGrades.includes('P20'));
check('bóc SUS304', P('ống inox sus304').materialGrades.includes('SUS304'));

console.log('\n== Đơn vị tự nói đại lượng (A = dòng điện) ==');
check('"ổ cắm 10A" → dimension current 10', (() => { const s = P('ổ cắm 10A').specs[0]; return s?.dimension === 'current' && s.value === 10; })());
check('"cầu đấu dây 60A": "dây" (= "dày" bỏ dấu) không biến 60 A thành chiều dày', (() => { const r = P('cầu đấu dây 60A'); return r.specs[0]?.dimension === 'current' && r.coreVi.includes('dây'); })());
check('"công tắc áp suất 20A": 20 A không bị đọc là áp suất', P('công tắc áp suất 20A').specs[0]?.dimension === 'current');
check('"dây 2.5mm" vẫn là chiều dày như cũ (không đụng đơn vị khác)', P('dây 2.5mm').specs[0]?.dimension === 'thickness');

console.log('\n== Số có từ so sánh, số nằm trong khoảng: giữ con số, thêm giới hạn (#2958) ==');
{
  const gh = (q) => P(q).specs.filter((s) => s.dimension === 'current').map((s) => `${s.value}:${(s.gioiHan || []).map((g) => g.op + g.value).join(' ')}`).join('|');
  for (const [q, phaiLa] of [
    ['đầu nối điện dưới 16A', '16:<16'], ['đầu nối điện nhỏ hơn 16 A', '16:<16'], ['đầu nối điện <16A', '16:<16'], ['dau noi dien duoi 16A', '16:<16'],
    ['cầu đấu điện trên 10A', '10:>10'], ['cầu đấu điện > 16A', '16:>16'], ['cầu đấu từ 16A trở lên', '16:>=16'], ['cầu đấu không dưới 16A', '16:>=16'], ['cau dau tu 16A tro len', '16:>=16'],
    ['ổ cắm không quá 16A', '16:<=16'], ['ổ cắm tối đa 16A', '16:<=16'], ['ổ cắm max: 16A', '16:<=16'], ['ổ cắm ≤16A', '16:<=16'], ['ổ cắm đến 16A', '16:<=16'], ['ổ cắm lên đến 16A', '16:<=16'],
    ['rơ le nhiệt 9-13A', '13:>=9 <=13'], ['ổ cắm 10A đến 16A', '10:>=10 <=16|16:>=10 <=16'], ['ổ cắm từ 10A đến dưới 16A', '10:>=10 <16|16:>=10 <16'], ['ổ cắm trên 10A nhưng không quá 16A', '10:>10 <=16|16:>10 <=16'],
    // Không phải giới hạn: con số trần, mã hiệu có gạch nối, "từ" trong tên hàng, "đèn" gõ không dấu, từ so sánh của số khác.
    ['ổ cắm 16A', '16:'], ['cầu đấu JCZ4-250A', '250:'], ['van AS2201F-01-06A', '6:'], ['aptomat DZ47-63 32A', '32:'], ['ổ cắm 3P-16A', '16:'], ['ổ cắm 380V-16A', '16:'],
    ['khởi động từ 16A', '16:'], ['rơ le điện từ 10A', '10:'], ['cong tac den 16A', '16:'], ['đầu nối dưới 1000V, 16A', '16:'],
  ]) check(`"${q}" → ${phaiLa}`, gh(q) === phaiLa, gh(q));
  check('danh từ lõi không đổi vì từ so sánh', P('đầu nối điện dưới 16A').coreVi === 'đầu nối điện dưới');
}

console.log('\n== Rào an toàn ==');
check('gỡ hết thì trả câu gốc', P('thủy lực').coreVi === 'thủy lực');
check('câu rỗng không nổ', P('').coreVi === '');
check('không có gì để bóc → stripped=false', P('tủ lạnh').stripped === false);

if (failed) { console.error(`\n❌ ${failed} kiểm tra thất bại\n`); process.exit(1); }
console.log('\n✅ query-parse: tất cả kiểm tra đạt\n');
