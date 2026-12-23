// Khoá cách so chữ của tìm tiền lệ Oz (lib/oz-precedent-search.js, 19/10/2026): nguyên từ, giữ dấu, trọng số IDF.
// Ca gốc: tấm thép bảo vệ gầm/pin Leapmotor bị cờ "Tiền lệ Oz xếp nhóm 5903" vì "gầm"→"gam" ⊂ "ngâm".
import './test-isolate-data.mjs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const oz = require('../lib/oz-precedent-search.js');
let pass = 0;
let fail = 0;
const check = (name, cond, extra = '') => { if (cond) { pass++; console.log(`PASS ${name}`); } else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const nz = (s) => String(s || '').replace(/\D/g, '');
const top = async (q, n = 5) => (await oz.searchOzByKeyword(q, { limit: n })).items || [];

// 1. Không còn khớp chuỗi con bỏ dấu
const gam = await top('tấm chắn gầm xe ô tô', 10);
check('"tấm chắn gầm xe ô tô" KHÔNG ra vải ngâm tẩm 5903', !gam.some((it) => nz(it.hsCode).startsWith('5903')), JSON.stringify(gam.map((i) => i.tenHang)));
check('… và mọi kết quả đều chứa nguyên từ "gầm" hoặc "chắn"', gam.every((it) => /\bgầm\b|\bchắn\b/u.test(String(it.tenHang).toLowerCase()) || it.matchCoverage < 75), JSON.stringify(gam.map((i) => [i.tenHang, i.matchCoverage])));
const rang = await top('Thanh răng', 5);
check('"Thanh răng" không đưa "Đèn thanh led" lên đầu', !(rang[0] && /đèn/i.test(rang[0].tenHang)), JSON.stringify(rang.map((i) => i.tenHang)));

// 2. Khớp ≥75% chỉ được do tiền lệ chắn gầm THẬT, không do chữ chung chung.
//    (11/2026: kho Oz nay CÓ tiền lệ "Ốp bảo vệ gầm xe ô tô 4 chỗ (tấm che gầm)" — cùng loại món
//     Leapmotor của ca gốc, nên khớp ≥75% là true positive. Guard giữ nguyên: mọi khớp ≥75% phải
//     chứa nguyên từ "gầm" (tiền lệ chắn gầm thật); nếu "Tấm silicone/kính…" mà ≥75% thì vẫn FAIL.)
for (const q of ['tấm bảo vệ gầm xe bảo vệ pin', 'tấm bảo vệ gầm', 'tấm chắn gầm xe ô tô', 'tấm bảo vệ pin xe điện']) {
  const items = await top(q, 5);
  const gia = items.filter((it) => it.matchCoverage >= 75 && !/gầm/u.test(String(it.tenHang).toLowerCase()));
  check(`"${q}": khớp ≥75% chỉ khi là tiền lệ chắn gầm thật (không do chữ chung chung)`, gia.length === 0, JSON.stringify(items.map((i) => [i.tenHang, i.matchCoverage])));
}

// 3. Truy vấn không dấu vẫn tìm được (so nguyên từ trên bản bỏ dấu)
const plain = await top('day rut nhua', 5);
check('"day rut nhua" (không dấu) vẫn ra dây rút nhựa', plain.some((it) => /dây rút/i.test(it.tenHang)), JSON.stringify(plain.map((i) => i.tenHang)));

// 4. Chữ không có trong kho (tên hãng/model) không kéo tụt độ khớp
const a = (await top('ổ cắm điện', 1))[0];
const b = (await top('ổ cắm điện Leapmotor XZ9000', 1))[0];
check('chữ lạ (hãng/model) bị bỏ khỏi mẫu số — độ khớp giữ nguyên', a && b && a.matchCoverage === b.matchCoverage, `${a?.matchCoverage} vs ${b?.matchCoverage}`);

// 5. Truy vấn rỗng / toàn chữ lạ
check('truy vấn toàn chữ lạ → 0 kết quả', (await top('zzqxw qqzzy', 5)).length === 0);

// 6. Công tắc so A/B
process.env.HS_OZ_MATCH = 'legacy';
const legacy = await top('tấm chắn gầm xe ô tô', 10);
delete process.env.HS_OZ_MATCH;
check('HS_OZ_MATCH=legacy còn chạy (đối chứng)', legacy.length > 0);

// 7. Tờ khai cũ phải cùng món hàng mới được đưa ra ngoài (máy thật 23/12/2026: "Quặng sắt" bị gợi ý mã 8409.91.39 "Bộ hơi động cơ xe máy").
{
  const fs = await import('node:fs'); const doc = (t) => fs.readFileSync(new URL(`../data/${t}`, import.meta.url), 'utf8');
  const { cungMonHang } = require('../lib/giong-ten-hang.js'); const { tienLeOzDanDau } = require('../lib/chot-som-co-kiem.js'); const { isHeldOut } = require('../lib/holdout.js');
  for (const [ten, cu, mong] of [
    [['Quặng sắt'], 'Bộ hơi động cơ xe máy', false], [['Túi màng nhựa đa lớp Grainpak'], 'Máy hút chân không đóng gói thực phẩm', false], [['Bếp từ đơn 2000W'], 'Nồi inox 3 đáy dùng cho bếp từ', false],
    [['Túi màng nhựa đa lớp Grainpak'], 'Túi giấy kraft đóng gói bảo quản', true], [['Tấm bảo vệ gầm xe'], 'Tấm ốp gầm nhôm cho xe', true], [['铁矿石', 'Quặng sắt'], 'Quặng sắt chưa nung kết', true],
    [['Đèn chùm LED gắn trần'], 'Bóng đèn LED chiếu sáng 12W', true], [[null, ''], 'Bộ hơi động cơ xe máy', false], [['kinh cuong luc dien thoai'], 'Kính cường lực điện thoại', true],
    [['quang sat'], 'Bộ hơi động cơ xe máy', false],
  ]) check(`cùng món hàng: "${ten.filter(Boolean).join(' / ')}" với "${cu}" → ${mong}`, cungMonHang(ten, cu) === mong);
  // Phương án "tiền lệ Oz" khác nhóm: tờ khai khớp từ 75, dẫn đầu, từ 3 lần khai. Đo trên tên hàng công khai của thông báo phân loại và trên tờ khai giữ riêng.
  const dan = async (t, loc) => { const m = new Map(); for (const o of await top(t.split(/[,;:(–-]/)[0])) if (o.matchCoverage >= 75 && (!loc || cungMonHang([t], o.tenHang))) m.set(nz(o.hsCode), (m.get(nz(o.hsCode)) || 0) + (o.ozCount || 1)); return m; };
  const nhat = (m, h) => { const [x] = [...m].filter(([hs]) => !hs.startsWith(h)).sort((a1, b1) => b1[1] - a1[1]); return x && x[1] >= 3; };
  const ds = Object.entries(JSON.parse(doc('precedents.json'))).flatMap(([h, l]) => l.filter((x) => x.productName).map((x) => [x.productName.slice(0, 120), h.slice(0, 4)])).filter((_, i) => i - 5 * Math.floor(i / 5) === 0);
  const lac = [0, 0]; for (const [t, h] of ds) for (const loc of [0, 1]) if (nhat(await dan(t, loc), h)) lac[loc] += 1;
  check(`${ds.length} tên hàng công khai: phương án khác nhóm từ tờ khai cũ ${lac[0]} → ${lac[1]}`, ds.length > 900 && lac[1] < lac[0] * 0.6, JSON.stringify(lac));
  process.env.HS_EVAL_EXCLUDE_HOLDOUT = '1';
  // Nhóm dẫn đầu để gắn cờ soát: tỷ trọng tính trên mọi tờ khai khớp rồi mới đòi cùng món, nên không được sinh cờ mà cách cũ không có
  // (lọc trước rồi tính tỷ trọng thì "Miến Hàn Quốc" bị gắn cờ theo 26 tờ khai đinh hàn).
  const giu = doc('oz-gold-final.jsonl').trim().split('\n').map((l) => JSON.parse(l)).filter((g) => g.tenHang && isHeldOut(g)).map((g) => [g.tenHang, nz(g.hsCode)]); const kq = [{ dung: 0, sai: 0 }, { dung: 0, sai: 0 }]; const coMoi = [];
  for (const [t, hs] of [...giu, ...ds.map(([x]) => [x.split(/[,;:(–-]/)[0], null]), ['MIẾN HÀN QUỐC', null], ['Nhựa epoxit', null], ['Van hút chân không', null], ['Dầu Maca', null]]) {
    const it = (await top(t)).map((o) => ({ hs: nz(o.hsCode), name: o.tenHang, oz: o.ozCount, cov: o.matchCoverage }));
    const dau = [tienLeOzDanDau(it), tienLeOzDanDau(it, (o) => cungMonHang([t], o.name))]; if (dau[1] && dau[1].nhom !== dau[0]?.nhom) coMoi.push(t);
    if (hs) dau.forEach((l, i) => { if (l) kq[i][hs.startsWith(l.nhom) ? 'dung' : 'sai'] += 1; });
  }
  delete process.env.HS_EVAL_EXCLUDE_HOLDOUT;
  check(`${giu.length} tờ khai giữ riêng: nhóm dẫn đầu đúng ${kq[0].dung} → ${kq[1].dung}, sai ${kq[0].sai} → ${kq[1].sai}`, giu.length > 800 && kq[1].dung >= kq[0].dung - 3 && kq[1].sai < kq[0].sai - 5, JSON.stringify(kq));
  check('không sinh cờ soát mà cách cũ không có', coMoi.length === 0, coMoi.slice(0, 5).join(' | '));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
