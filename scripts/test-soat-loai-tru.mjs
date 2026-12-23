import './test-isolate-data.mjs';
// Kết quả hai mô hình soát câu loại trừ (data/thuc-the/nguon/soat-loai-tru.jsonl) và phần bù vết trong từ điển (#3228).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buVet, TEP_SOAT } from './tri-thuc/soat-loai-tru.mjs';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');

let dat = 0; let rot = 0;
const ca = (ten, ok, them) => { if (ok) { dat += 1; console.log(`PASS ${ten}`); } else { rot += 1; console.log(`FAIL ${ten} ${them ?? ''}`); } };

const soat = fs.readFileSync(TEP_SOAT, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
const theoId = new Map(soat.map((x) => [x.id, x]));
ca('mỗi mục một dòng, đã xếp theo id', theoId.size === soat.length && soat.every((x, i) => i === 0 || soat[i - 1].id < x.id));
ca('mục nào cũng do hai mô hình KHÁC nhau soát', soat.every((x) => x.boi.length === 2 && x.boi[0] !== x.boi[1]));
ca('câu loại trừ dễ nhầm nhất là câu có thật trong kho luật', soat.every((x) => x.gan === null || chu(x.gan) != null));

const muc = [];
for (const f of fs.readdirSync(path.join(REPO, 'data', 'thuc-the')).filter((x) => /^\d\d\.jsonl$/.test(x))) {
  for (const d of fs.readFileSync(path.join(REPO, 'data', 'thuc-the', f), 'utf8').split('\n')) if (d.includes('"chot":{')) muc.push(JSON.parse(d));
}
const coSoat = muc.filter((m) => m.chot.soat);
ca('mục có dấu đã soát trong từ điển đúng bằng danh sách soát, cùng mã', coSoat.length === soat.length && coSoat.every((m) => theoId.get(m.id)?.ma === m.chot.ma), `${coSoat.length} so với ${soat.length}`);
const hong = coSoat.filter((m) => !kiemVet({ vet: m.chot.vet }).dat);
ca('mọi mục đã soát đạt kiemVet', hong.length === 0, hong.slice(0, 3).map((m) => m.id).join(' | '));
ca('câu thêm vào vết là nguyên văn luật và ghi rõ vai đã soát, không khớp', coSoat.every((m) => m.chot.vet.flatMap((b) => b.trich).filter((t) => t.vai).every((t) => t.vai === 'DA_SOAT_KHONG_KHOP' && t.cau === chu(t.id))));

// Vết cũ đã trích một đoạn của nút loại trừ (không phải câu loại trừ): vẫn phải thêm trọn câu, kẻo cổng coi như chưa soát.
{
  const mau = coSoat.find((m) => /^8481/.test(m.chot.ma));
  const cu = { ma: mau.chot.ma, vet: [{ bac: '4 số', chon: `bieu:${mau.chot.ma.slice(0, 4)}`, trich: [{ id: 'nhom:8481:ct:8', cau: String(chu('nhom:8481:ct:8')).slice(0, 40), nut: 'nhom:8481:ct:8' }] }] };
  const moi = buVet(cu, { gan: 'nhom:8481:ct:8', boi: ['a', 'b'] });
  ca('trích dở một đoạn: thêm trọn câu, giữ câu trích cũ', moi[0].trich.length === 2 && moi[0].trich[1].cau === chu('nhom:8481:ct:8'), JSON.stringify(moi[0].trich).slice(0, 300));
}
ca('NGƯỢC: mục chưa soát không được gắn dấu', muc.filter((m) => !theoId.has(m.id)).every((m) => !m.chot.soat));

console.log(`${dat} passed, ${rot} failed`);
process.exit(rot ? 1 : 0);
