#!/usr/bin/env node
// scripts/test-2739-chot-uu-tien-2.mjs — Cổng nghiệm thu #2739 & dữ liệu đầu vào #2741:
// Kiểm căn cứ nguyên văn, kiemVet().dat, 2 mô hình độc lập, phủ đủ 11 nhóm đích
// và 0 ca kết luận sai nhóm trên 7 ca vàng qua timTriThuc().
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu, ghim } = require(path.join(GOC, 'lib', 'tri-thuc', 'ghim-toa-do.js'));
const { kiemVet } = require(path.join(GOC, 'lib', 'tri-thuc', 'kiem-vet.js'));
const { timTriThuc } = require(path.join(GOC, 'lib', 'tri-thuc', 'cua-vao-cong.js'));

const CHUONGS = ['14', '46', '56', '63', '68', '73', '76', '81', '82', '90', '92'];
const NHOMS = ['1404', '4601', '5607', '6305', '6805', '7307', '7606', '8108', '8211', '9001', '9206'];

let dat = 0;
let truot = 0;
const ca = (ten, ok, chiTiet) => {
  if (ok) dat += 1;
  else {
    truot += 1;
    console.error('TRUOT:', ten, chiTiet || '');
  }
};

const demNhom = Object.fromEntries(NHOMS.map((n) => [n, 0]));
let soThucTheMoi = 0;

for (const ch of CHUONGS) {
  const tep = path.join(GOC, 'data', 'thuc-the', `${ch}.jsonl`);
  ca(`ton tai tep ${ch}.jsonl`, fs.existsSync(tep));
  if (!fs.existsSync(tep)) continue;
  const rows = fs.readFileSync(tep, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
  for (const e of rows) {
    if (e.chot && NHOMS.includes(String(e.chot.ma || '').slice(0, 4))) {
      demNhom[String(e.chot.ma).slice(0, 4)] += 1;
    }
    if (!String(e.id || '').startsWith(`thi-truong:t${ch}:g`)) continue;
    soThucTheMoi += 1;
    const chot = e.chot;
    const ma = String(chot?.ma || '');
    const vet = Array.isArray(chot?.vet) ? chot.vet : [];
    const trichHopLe = vet.every((b) => Array.isArray(b.trich) && b.trich.length > 0
      && b.trich.every((t) => chu(t.id) != null && ghim(t.id, t.cau).ok));
    const kv = kiemVet({ vet });
    const haiDongKhacNhau = Boolean(chot?.kiemCheo?.khop === true && chot.kiemCheo.A && chot.kiemCheo.B
      && chot.kiemCheo.A !== chot.kiemCheo.B);
    ca(`${e.id}: ma 8 so hop le`, /^\d{8}$/.test(ma) && chu(`bieu:${ma}`) != null, ma);
    ca(`${e.id}: vet 4->8 lien mach & trich nguyen van`, vet.length >= 3 && vet[0]?.chon === `bieu:${ma.slice(0, 4)}` && vet[vet.length - 1]?.chon === `bieu:${ma}` && trichHopLe);
    ca(`${e.id}: kiemVet dat`, kv.dat === true, JSON.stringify(kv.goiY || kv.vet?.filter((v) => !v.ok)));
    ca(`${e.id}: hai dong mo hinh doc lap`, haiDongKhacNhau, JSON.stringify(chot?.kiemCheo));
  }
}

ca(`co thuc the chot moi (>= 40)`, soThucTheMoi >= 40, `so=${soThucTheMoi}`);
for (const n of NHOMS) {
  ca(`nhom ${n} co >= 1 thuc the chot`, demNhom[n] >= 1, `dem=${demNhom[n]}`);
}

const docCases = (p) => {
  const d = JSON.parse(fs.readFileSync(path.join(GOC, p), 'utf8'));
  return Array.isArray(d) ? d : (d.cases || []);
};
const luat2 = docCases('tests/bo-50-ca-luat-2.json');
const tbTchq = docCases('tests/bo-50-ca-tb-tchq.json');
const caVang = [];
for (const stt of [17, 34, 41, 46]) {
  const m = luat2.find((x) => Number(x.stt) === stt);
  if (m) caVang.push({ nhan: `luat2 stt=${stt} (${m.ma})`, ma: String(m.ma), cau: m.cauKhach || m.cau_hoi });
}
for (const ma of ['95030010', '95045090', '95063200']) {
  const m = tbTchq.find((x) => String(x.ma) === ma);
  if (m) caVang.push({ nhan: `tb-tchq (${ma})`, ma, cau: m.cauKhach || m.cau_hoi });
}
ca('tim du 7 ca vang doi chieu', caVang.length === 7, `soCa=${caVang.length}`);

for (const c of caVang) {
  const r = await timTriThuc(c.cau);
  const kl = r.ketLuan?.ma || null;
  const saiNhom = Boolean(kl && kl.slice(0, 4) !== c.ma.slice(0, 4));
  console.log(`  CA_VANG ${c.nhan} -> thucThe=${r.thucThe.length} cau=${r.cau.length} ketLuan=${kl || 'null'} (0 sai nhom: ${!saiNhom})`);
  ca(`${c.nhan}: 0 ket luan sai nhom`, !saiNhom, `kl=${kl}`);
}

console.log(`KET_QUA_2739: dat=${dat} truot=${truot} thucTheMoi=${soThucTheMoi}`);
console.log(`${dat}/${dat + truot} passed, ${truot} failed`);
if (truot > 0) process.exit(1);
