import './test-isolate-data.mjs';
// Kết quả hai mô hình soát câu loại trừ (data/thuc-the/nguon/soat-loai-tru.jsonl) và phần bù vết trong từ điển (#3228).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buVet, gopSoat, TEP_SOAT } from './tri-thuc/soat-loai-tru.mjs';

const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');

let dat = 0; let rot = 0;
const ca = (ten, ok, them) => { if (ok) { dat += 1; console.log(`PASS ${ten}`); } else { rot += 1; console.log(`FAIL ${ten} ${them ?? ''}`); } };

const soat = fs.readFileSync(TEP_SOAT, 'utf8').split('\n').filter(Boolean).map((d) => JSON.parse(d));
const nhan = soat.filter((x) => !x.loaiBo);
const theoId = new Map(nhan.map((x) => [x.id, x]));
ca('mỗi mục một dòng, đã xếp theo id', new Set(soat.map((x) => x.id)).size === soat.length && soat.every((x, i) => i === 0 || soat[i - 1].id < x.id));
ca('mục nào cũng do hai mô hình KHÁC nhau soát', soat.every((x) => x.boi.length === 2 && x.boi[0] !== x.boi[1]));
ca('câu loại trừ dễ nhầm nhất là câu có thật trong kho luật', soat.every((x) => x.gan === null || chu(x.gan) != null));

const muc = []; const hoi = [];
for (const f of fs.readdirSync(path.join(REPO, 'data', 'thuc-the')).filter((x) => /^\d\d\.jsonl$/.test(x))) {
  for (const d of fs.readFileSync(path.join(REPO, 'data', 'thuc-the', f), 'utf8').split('\n')) {
    if (d.includes('"chot":{')) muc.push(JSON.parse(d)); else if (d.includes('"hoiKhach":{')) hoi.push(JSON.parse(d));
  }
}
const coSoat = muc.filter((m) => m.chot.soat);
ca('mục có dấu đã soát trong từ điển đúng bằng danh sách soát, cùng mã', coSoat.length === nhan.length && coSoat.every((m) => theoId.get(m.id)?.ma === m.chot.ma), `${coSoat.length} so với ${nhan.length}`);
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
ca('mục người đọc đã bác có ghi lý do', soat.length > nhan.length && soat.filter((x) => 'loaiBo' in x).every((x) => String(x.loaiBo).length > 10));
// Mục đã bác: mã cũ không được ở lại `chot`; hoặc có câu hỏi khách cho cửa vào, hoặc để thực thể không chốt (im lặng).
{
  const bac = new Map(soat.filter((x) => x.loaiBo).map((x) => [x.id, x]));
  const conChot = muc.filter((m) => bac.get(m.id)?.ma === m.chot.ma);
  ca(`${bac.size} mục đã bác: không mục nào còn chốt mã cũ`, conChot.length === 0, conChot.slice(0, 3).map((m) => m.id).join(' | '));
  const hong = hoi.filter((m) => bac.has(m.id) && (m.chot || !m.hoiKhach.cauHoi.length || !m.hoiKhach.thieu.length || !m.thuoc.length));
  ca('mục đã bác mà có đường hỏi thì đủ câu hỏi, dữ kiện còn thiếu và nút ứng viên', hoi.some((m) => bac.has(m.id)) && hong.length === 0, hong.slice(0, 3).map((m) => m.id).join(' | '));
}
ca('NGƯỢC: mục chưa soát hoặc đã bị bác không được gắn dấu', muc.filter((m) => !theoId.has(m.id)).every((m) => !m.chot.soat));

// Gom lại: kết quả mới thay dòng cũ của mô hình trong đề, không đụng dòng ngoài đề và dòng người đọc.
{
  const cu = [['a', ['m1', 'm2']], ['b', ['m1', 'nguoi-doc-thu-ba']], ['c', ['m1', 'm2'], 'đã bác'], ['d', ['m1', 'm2']]].map(([id, boi, loaiBo]) => ({ id, ma: '1', boi, ...(loaiBo ? { loaiBo } : {}) }));
  const gop = (ids, hai) => gopSoat(ids.map((id) => ({ id, ma: '1', loai: 'THAT', lt: [], ae: [] })), hai.map((moHinh) => ids.map((id) => ({ id, ma: '1', moHinh, ap: ['L1'], dongSai: [], anhEm: [] }))), cu).ra.map((x) => x.id).join();
  ca('cặp mô hình mới cùng nghi: bỏ dòng cũ của mô hình, giữ dòng người đọc', gop(['a', 'b', 'c', 'd'], ['m3', 'm4']) === 'b,c', gop(['a', 'b', 'c', 'd'], ['m3', 'm4']));
  ca('gom tiếp với đề chỉ gồm mục chưa đạt: dòng ngoài đề còn nguyên', gop(['c'], ['m1', 'm2']) === 'a,b,c,d', gop(['c'], ['m1', 'm2']));
}

console.log(`${dat} passed, ${rot} failed`);
process.exit(rot ? 1 : 0);
