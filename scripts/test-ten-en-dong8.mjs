import './test-isolate-data.mjs';
// Cờ HS_TEN_EN_DONG8: tên tiếng Anh riêng của dòng 8 số trong chu('en:<mã>') và luaChon của goiBac. Tắt cờ = như main.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const G = require('../lib/tri-thuc/ghim-toa-do.js');
const { goiBac } = require('../lib/tri-thuc/goi-bac.js');

let dat = 0; let truot = 0;
function ca(ten, fn) {
  try { fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); }
}
const can = (dk, msg) => { if (!dk) throw new Error(msg); };
const datCo = (v) => { if (v == null) delete process.env.HS_TEN_EN_DONG8; else process.env.HS_TEN_EN_DONG8 = v; };
const HS6_8471 = 'Automatic data processing machines; portable, weighing not more than 10kg, consisting of at least a central processing unit, a keyboard and a display';

ca('cờ tắt: dòng 8 số giữ tên HS6 như main', () => {
  datCo(null);
  can(G.chu('en:84713020') === HS6_8471, 'en:84713020 phải là tên HS6');
  can(G.chu('en:84713090') === HS6_8471, 'en:84713090 phải là tên HS6');
});
ca('cờ tắt: goiBac 847130 không có en ở dòng con (trùng nên bị bớt)', () => {
  datCo(null);
  const r = goiBac({ nut: '847130' });
  can(r.luaChon.every((l) => !l.en), JSON.stringify(r.luaChon));
});
ca('cờ bật: dòng 8 số lấy tên riêng nguyên văn biểu', () => {
  datCo('1');
  can(G.chu('en:84713020') === 'Laptops including notebooks and subnotebooks', String(G.chu('en:84713020')));
  can(G.chu('en:39269010') === 'Floats for fishing nets', String(G.chu('en:39269010')));
  can(G.chu('en:84713090') === 'Other', String(G.chu('en:84713090')));
});
ca('cờ bật: tên bậc 6 số và tiêu đề không mã không đổi', () => {
  datCo('1');
  can(G.chu('en:392690') === 'Plastics; other articles n.e.c. in chapter 39', String(G.chu('en:392690')));
  can(G.chu('en:3926903') === 'Hygienic, medical and surgical articles:', String(G.chu('en:3926903')));
});
ca('cờ bật: goiBac 847130 có en phân biệt từng dòng', () => {
  datCo('1');
  const r = goiBac({ nut: '847130' });
  const en = Object.fromEntries(r.luaChon.map((l) => [l.id, l.en || null]));
  can(en['bieu:84713020'] === 'Laptops including notebooks and subnotebooks', JSON.stringify(en));
  can(en['bieu:84713090'] === 'Other', JSON.stringify(en));
});
ca('cờ bật: ghim trích nguyên văn tên mới, lớp LUAT_EN, nguồn bieu-chinh', () => {
  datCo('1');
  const g = G.ghim('en:84713020', 'Laptops including notebooks');
  can(g.ok && g.lop === 'LUAT_EN' && g.nguonEn === 'bieu-chinh', JSON.stringify(g));
  can(!G.ghim('en:84713020', 'portable, weighing not more than 10kg').ok, 'tên HS6 cũ không còn ghim được vào dòng 8 số');
});
ca('ca ngược: cờ giá trị lạ coi như tắt', () => {
  datCo('khong');
  can(G.chu('en:84713020') === HS6_8471, 'giá trị lạ phải như tắt');
});
ca('đổi cờ giữa chừng thì nạp lại (không giữ bộ nhớ đệm cũ)', () => {
  datCo('1'); const a = G.chu('en:39269010');
  datCo(null); const b = G.chu('en:39269010');
  can(a === 'Floats for fishing nets' && b === 'Plastics; other articles n.e.c. in chapter 39', `${a} | ${b}`);
});
datCo(null);
console.log(`test-ten-en-dong8: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
