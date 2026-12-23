// "trừ <vật liệu>" trong nhãn dòng biểu thuế (06/10/2026): bắt mâu thuẫn cứng + KHÔNG bắt nhầm mã đúng
// trên toàn bộ tờ khai thật (đo lúc viết: 0/5.152 — test đỏ nếu dữ liệu/quy tắc đổi làm bắt nhầm).
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { checkPolarity, exclusionConflicts } = require('../lib/subheading-check');
let pass = 0; let fail = 0;
const check = (n, c, x = '') => { if (c) { pass += 1; console.log(`PASS ${n}`); } else { fail += 1; console.log(`FAIL ${n} ${x}`); } };
check('"trừ plastic" + nhựa PLA → mâu thuẫn', !checkPolarity('95030050', 'đồ chơi in 3D chất liệu nhựa PLA').ok);
check('"trừ plastic" + 塑料 → mâu thuẫn', !checkPolarity('95030050', '材质: 塑料').ok);
check('"trừ plastic" + gỗ → không mâu thuẫn', checkPolarity('95030050', 'đồ chơi xếp hình bằng gỗ').ok);
check('"trừ <loại hàng>" không áp (đi-ốt)', exclusionConflicts('85411000', 'Đi ốt dán ES1J 1000V').length === 0);
const gold = readFileSync(new URL('../data/oz-gold-final.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const fp = gold.filter((g) => { const hs = String(g.hsCode).replace(/\D/g, ''); return hs.length === 8 && [g.sampleDesc, g.tenHang].some((t) => t && exclusionConflicts(hs, t).length); });
check(`tờ khai thật: mã ĐÚNG không bị "trừ X" bắt nhầm (${fp.length}/${gold.length})`, fp.length === 0, JSON.stringify(fp.slice(0, 3).map((g) => [g.hsCode, String(g.sampleDesc).slice(0, 60)])));
// Dòng nói ngược lời khách, đọc cả các dòng cha (lib/dong-nguoc-loi-khach.js). Ca đầu là lượt đo máy thật 23/12/2026.
const { dongNguocLoiKhach } = require('../lib/dong-nguoc-loi-khach');
for (const [ma, cau, sang] of [
  ['26011290', 'Quặng sắt chưa qua nung kết có thành phần chính là khoáng Goethite, cỡ hạt không quá 15 cm', '26011190'],
  ['26011190', 'Quặng sắt đã nung kết dạng viên', '26011290'],
  ['84212122', 'Bình lọc nước 1.000 lít/giờ quay tay', '84212123'],
  ['84212122', 'Bình lọc nước ko dùng điện', '84212123'],
]) {
  const k = dongNguocLoiKhach(ma, cau);
  check(`dòng ngược lời khách: ${ma} "${cau.slice(0, 40)}" → ${sang}`, k?.sang === sang, JSON.stringify(k));
}
for (const [ma, cau, vi] of [
  ['26011290', 'Quặng sắt đã nung kết', 'thuận chiều'],
  ['26011290', 'Quặng sắt cỡ hạt dưới 10 mm', 'khách không nói'],
  ['26011290', 'Quặng sắt gồm phần đã nung kết và phần chưa nung kết', 'nói cả hai chiều'],
  ['84212123', 'Bình lọc nước vỏ thép không gỉ', '"không gỉ" không phải phủ định'],
  ['73181510', 'Bu lông thép có ren', 'không có cặp ngược'],
  ['84149041', 'Cánh gạt cacbon của máy bơm hút chân không hoạt động bằng điện', '"chân không" không phải phủ định'],
  ['73239110', 'Chảo bằng gang đúc chưa tráng men', 'chữ "chưa" nằm giữa cụm'],
  ['', 'gì đó', 'mã rỗng'],
]) check(`dòng ngược lời khách, im lặng khi ${vi}`, dongNguocLoiKhach(ma, cau) === null, JSON.stringify(dongNguocLoiKhach(ma, cau)));
{
  const tb = readFileSync(new URL('../data/precedents.json', import.meta.url), 'utf8');
  const ds = Object.values(JSON.parse(tb)).flat().filter((r) => r && r.outcome).map((r) => [String(r.outcome).replace(/\D/g, ''), `${r.productName || ''} ; ${r.productDescription || r.description || ''}`])
    .concat(gold.map((g) => [String(g.hsCode).replace(/\D/g, ''), g.sampleDesc || g.tenHang || '']));
  // Ba tờ khai thật tự khai ngược: máy 220 V và 380 V khai dòng "không hoạt động bằng điện", súng phun "không hoạt động bằng điện" khai dòng chạy điện.
  const KHAI_SAI = new Set(['84481920', '84198120', '84242019']);
  const bat = ds.filter(([ma, cau]) => dongNguocLoiKhach(ma, cau)); const oan = bat.filter(([ma]) => !KHAI_SAI.has(ma));
  check('dòng ngược lời khách: bắt đúng ba tờ khai tự khai ngược', bat.length === 3 && new Set(bat.map(([ma]) => ma)).size === 3, JSON.stringify(bat.map(([ma]) => ma)));
  check(`dòng ngược lời khách: ${ds.length} mô tả có mã đúng, không ca nào bị bắt oan (${oan.length})`, ds.length > 9000 && oan.length === 0, JSON.stringify(oan.slice(0, 9)));
}
for (const w of ['chưa nung kết ', 'nung ', 'không dùng điện ', '220v ']) {
  const t0 = Date.now(); dongNguocLoiKhach('26011290', w.repeat(40000)); dongNguocLoiKhach('84212122', w.repeat(40000));
  check(`dòng ngược lời khách: 40.000 cụm "${w}" dưới 2 giây`, Date.now() - t0 < 2000);
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
