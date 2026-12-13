#!/usr/bin/env node
// scripts/test-2739-chot-5-chuong-cuoi.mjs — Cổng nghiệm thu #2739 (Mũi B: 5 chương chuẩn cuối 04, 07, 55, 57, 74).
// Kiểm toàn 97 tệp thực thể (01..98):
//   1. 0 thực thể DONG_BIEU_DUONG_CHA có chot !== null trên toàn 97 tệp;
//   2. 96/96 chương chuẩn (01..97) đều có chot, chỉ riêng 98 có 0 chot;
//   3. Mỗi chương 04, 07, 55, 57, 74 có >= 4 thực thể thi-truong:t<CH>:g* đạt kiemVet, ghim, nutBiBoQua=[], kiemCheo A !== B;
//   4. timTriThuc() trên ca vàng 5 chương + #2739 và 4 chuỗi mơ hồ cho 0 kết luận sai nhóm (chuỗi mơ hồ trả ketLuan=null).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chu, ghim } = require(path.join(GOC, 'lib', 'tri-thuc', 'ghim-toa-do.js'));
const { nutBiBoQua } = require(path.join(GOC, 'lib', 'tri-thuc', 'bac-bieu.js'));
const { kiemVet } = require(path.join(GOC, 'lib', 'tri-thuc', 'kiem-vet.js'));
const { timTriThuc } = require(path.join(GOC, 'lib', 'tri-thuc', 'cua-vao-cong.js'));

const CHUONG_MOI = ['04', '07', '55', '57', '74'];
const THUC_THE_DIR = path.join(GOC, 'data', 'thuc-the');

let dat = 0;
let truot = 0;
const ca = (ten, ok, chiTiet) => {
  if (ok) dat += 1;
  else {
    truot += 1;
    console.error('TRUOT:', ten, chiTiet || '');
  }
};

const tepChuong = fs.readdirSync(THUC_THE_DIR).filter((f) => /^\d{2}\.jsonl$/.test(f)).sort();
ca('du 97 tep thuc the (01..98 tru 77)', tepChuong.length === 97, `soTep=${tepChuong.length}`);

const duongChaCoChot = [];
const noChotCh = [];
for (const f of tepChuong) {
  const ch = f.slice(0, 2);
  const rows = fs.readFileSync(path.join(THUC_THE_DIR, f), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  let coChot = false;
  for (const e of rows) {
    if (e.chot != null) coChot = true;
    if ((e.quyTacTen === 'DONG_BIEU_DUONG_CHA' || e.duongCha) && e.chot !== null) {
      duongChaCoChot.push(`${ch}:${e.id}`);
    }
  }
  if (!coChot) noChotCh.push(ch);
}

ca('0 thuc the DONG_BIEU_DUONG_CHA co chot !== null tren toan 97 tep', duongChaCoChot.length === 0, duongChaCoChot.slice(0, 5));
ca('96/96 chuong chuan co chot, chi rieng 98 khong co chot', JSON.stringify(noChotCh) === JSON.stringify(['98']), JSON.stringify(noChotCh));

let tongMoi = 0;
const mauThucTheMoi = [];
for (const ch of CHUONG_MOI) {
  const rows = fs.readFileSync(path.join(THUC_THE_DIR, `${ch}.jsonl`), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
  const dsMoi = rows.filter((e) => String(e.id || '').startsWith(`thi-truong:t${ch}:g`));
  ca(`Ch.${ch} co >= 4 thuc the thi-truong:t${ch}:g*`, dsMoi.length >= 4, `so=${dsMoi.length}`);
  if (dsMoi[0]) mauThucTheMoi.push(dsMoi[0]);
  for (const e of dsMoi) {
    tongMoi += 1;
    const chot = e.chot;
    const ma = String(chot?.ma || '');
    const vet = Array.isArray(chot?.vet) ? chot.vet : [];
    const trichHopLe = vet.every((b) => Array.isArray(b.trich) && b.trich.length > 0
      && b.trich.every((t) => chu(t.id) != null && ghim(t.id, t.cau).ok));
    const boQua = [];
    for (let i = 1; i < vet.length; i++) boQua.push(...nutBiBoQua(vet[i - 1]?.chon, vet[i]?.chon));
    const kv = kiemVet({ vet });
    const haiDong = Boolean(chot?.kiemCheo?.khop === true && chot.kiemCheo.A && chot.kiemCheo.B && chot.kiemCheo.A !== chot.kiemCheo.B);
    ca(`${e.id}: ma 8 so hop le`, /^\d{8}$/.test(ma) && ma.startsWith(ch) && chu(`bieu:${ma}`) != null, ma);
    ca(`${e.id}: vet 4->8 lien mach, khong bo bac, trich nguyen van`,
      vet.length >= 3 && vet[0]?.chon === `bieu:${ma.slice(0, 4)}` && vet[vet.length - 1]?.chon === `bieu:${ma}` && boQua.length === 0 && trichHopLe,
      boQua.join(','));
    ca(`${e.id}: kiemVet dat`, kv.dat === true, JSON.stringify(kv.goiY));
    ca(`${e.id}: kiemCheo hai mo hinh doc lap (A !== B)`, haiDong, JSON.stringify(chot?.kiemCheo));
  }
}

for (const e of mauThucTheMoi) {
  const r = await timTriThuc(e.ten);
  ca(`timTriThuc("${e.ten}") chot dung ${e.chot.ma}`, r.ketLuan?.ma === e.chot.ma, `kl=${r.ketLuan?.ma || 'null'}`);
}

const docCases = (p) => {
  const d = JSON.parse(fs.readFileSync(path.join(GOC, p), 'utf8'));
  return Array.isArray(d) ? d : (d.cases || []);
};
const luat2 = docCases('tests/bo-50-ca-luat-2.json');
const tbTchq = docCases('tests/bo-50-ca-tb-tchq.json');
const caVang = [];
for (const stt of [17, 18, 25, 32, 44, 46]) {
  const m = luat2.find((x) => Number(x.stt) === stt);
  if (m) caVang.push({ nhan: `luat2 stt=${stt} (${m.ma})`, ma: String(m.ma), cau: m.cauKhach || m.cau_hoi });
}
for (const ma of ['95030010', '95045090', '95063200']) {
  const m = tbTchq.find((x) => String(x.ma) === ma);
  if (m) caVang.push({ nhan: `tb-tchq (${ma})`, ma, cau: m.cauKhach || m.cau_hoi });
}
ca('tim du 9 ca vang doi chieu (5 chuong + #2739)', caVang.length === 9, `soCa=${caVang.length}`);

for (const c of caVang) {
  const r = await timTriThuc(c.cau);
  const kl = r.ketLuan?.ma || null;
  const saiNhom = Boolean(kl && kl.slice(0, 4) !== c.ma.slice(0, 4));
  ca(`${c.nhan}: 0 ket luan sai nhom`, !saiNhom, `kl=${kl}`);
}

const CHUOI_MO_HO = [
  'Để làm giống',
  'Các tấm để ghép, có diện tích bề mặt tối đa là 0,3 m2',
  'Thanh để kéo dây',
  'Ca-tốt và các phần của ca-tốt',
];
for (const q of CHUOI_MO_HO) {
  const r = await timTriThuc(q);
  ca(`chuoi mo ho "${q}" -> ketLuan=null`, r.ketLuan == null, `kl=${r.ketLuan?.ma || 'null'}`);
}

console.log(`KET_QUA_2739_5_CHUONG: dat=${dat} truot=${truot} thucTheMoi=${tongMoi}`);
console.log(`${dat}/${dat + truot} passed, ${truot} failed`);
if (truot > 0) process.exit(1);
