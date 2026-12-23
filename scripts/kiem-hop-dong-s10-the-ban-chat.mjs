#!/usr/bin/env node
/**
 * Cổng máy kiểm khế ước S10: bảng trục bản chất 5 nét, lớp căn cứ và thẻ bản chất hai mặt (ADR-0023 mục 1 đến 5).
 * Tất định, 0 LLM, không mạng.
 *
 * Chặng 1 — tệp và bảng: đủ tệp, không ký tự phần trăm, không nhắc cờ HS_* lạ; bảng trục đúng 5 nét, mỗi trục một nét.
 * Chặng 2 — ánh xạ: mọi tên dữ kiện trong data/so-tay/NNNN.json đã khai trong bảng ánh xạ và khớp bộ dựng;
 *           số tên chưa xếp không vượt trần (chỉ được giảm).
 * Chặng 3 — bộ mẫu: chạy thật từng ca xếp trục, lớp căn cứ và thẻ của docs/hop-dong/mau/s10-bang-truc-va-the-ban-chat.json.
 * Chặng 4 — toàn kho: dựng thẻ cho mọi nhóm, kiểm bất biến đếm; hai phép thử chuỗi dài 40.000 từ dưới 2 giây (quy tắc 6b).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { GOC, doc, docJson, co, boKiem, coTrongDoan } from './lib-luat.mjs';
import { dungAnhXa, gomTenDuKien } from './ban-chat/dung-anh-xa.mjs';
import { cacNhom, dungTheChoNhom } from './ban-chat/kho-the.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s10-the-ban-chat');
const { deXuatTruc } = require('../lib/ban-chat/luat-xep-truc.js');
const { trucCuaDuKien, CHUA_XEP } = require('../lib/ban-chat/bang-truc.js');
const { tangCanCu } = require('../lib/ban-chat/tang-can-cu.js');
const { timNetTrongLoiVan } = require('../lib/ban-chat/net-trong-loi-van.js');
const { veTheNguoiDoc } = require('../lib/ban-chat/the-ban-chat.js');

// Trần số TÊN dữ kiện chưa xếp được về trục (đo 24/12/2026 trên main aefb4ed62). Chỉ được hạ, không được nâng.
const TRAN_TEN_CHUA_XEP = 436;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const DUOC_NAP = new Set(['node:fs', 'node:path', '../do-thi/doi-ma-nguon.js']);

const CAC_TEP = [
  'docs/decisions/0023-thuoc-ban-chat-5-net-the-hai-mat-tb-moi-bat-soat.md',
  'docs/hop-dong/s10-bang-truc-va-the-ban-chat.md',
  'docs/hop-dong/mau/s10-bang-truc-va-the-ban-chat.json',
  'data/ban-chat/bang-truc.json',
  'data/ban-chat/ghi-de-tay.json',
  'data/ban-chat/anh-xa-du-kien.json',
  'lib/ban-chat/luat-xep-truc.js',
  'lib/ban-chat/bang-truc.js',
  'lib/ban-chat/duyet-dieu-kien.js',
  'lib/ban-chat/tang-can-cu.js',
  'lib/ban-chat/net-trong-loi-van.js',
  'lib/ban-chat/the-ban-chat.js',
  'scripts/ban-chat/dung-anh-xa.mjs',
  'scripts/ban-chat/kho-the.mjs',
  'scripts/ban-chat/xem-the.mjs',
  'scripts/ban-chat/bao-cao.mjs',
  'scripts/kiem-hop-dong-s10-the-ban-chat.mjs',
];

// ---------- Chặng 1 ----------
const bangCo = docJson('data/luat/bang-co.json');
const coHopLe = new Set([...(bangCo.co || []).map((c) => c.ten), ...Object.keys(bangCo.tenNgoaiMa?.ten || {})]);
for (const tep of CAC_TEP) {
  if (!kiem(`Chặng 1: tồn tại tệp ${tep}`, co(tep))) continue;
  const noiDung = doc(tep);
  if (tep !== 'data/ban-chat/anh-xa-du-kien.json') kiem(`Chặng 1: ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...coTrongDoan(noiDung)].filter((c) => !coHopLe.has(c));
  kiem(`Chặng 1: ${tep} không nhắc cờ HS_* chưa khai trong bảng cờ`, coLa.length === 0, coLa.join(', '));
}
for (const tep of CAC_TEP.filter((t) => t.startsWith('lib/ban-chat/'))) {
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  // Mô-đun thuần: chỉ được nạp node:fs, node:path, mô-đun cùng thư mục và bảng đổi mã nguồn; không có lời gọi mạng.
  const nap = [...noiDung.matchAll(/require\('([^']{1,80})'\)/g)].map((m) => m[1]);
  const napLa = nap.filter((n) => !DUOC_NAP.has(n) && !/^\.\/[a-z-]{1,40}(?:\.js)?$/.test(n));
  kiem(`Chặng 1: ${tep} chỉ nạp mô-đun cho phép (không mạng, không LLM)`, napLa.length === 0 && !/\bfetch\s*\(/.test(noiDung), napLa.join(', '));
}

const bang = docJson('data/ban-chat/bang-truc.json');
const idNet = bang.net.map((n) => n.id);
kiem('Chặng 1: bảng trục có đúng 5 nét, đánh số 1 đến 5', bang.net.length === 5 && bang.net.every((n, i) => n.so === i + 1));
kiem('Chặng 1: bốn nét của ADR-0016 còn nguyên thứ tự, nét thứ năm là chế biến',
  idNet.join(',') === 'chatLieu,dang,congDung,lamViec,cheBien');
kiem('Chặng 1: nét thứ năm ghi rõ không chặn Bước 0', bang.net[4].khongChanBuoc0 === true);
const idTruc = bang.truc.map((t) => t.id);
kiem('Chặng 1: id trục không trùng', new Set(idTruc).size === idTruc.length);
kiem('Chặng 1: mỗi trục nằm dưới đúng một nét có thật và id mở đầu bằng id nét',
  bang.truc.every((t) => idNet.includes(t.net) && t.id.startsWith(`${t.net}.`)));
kiem('Chặng 1: nét nào cũng có ít nhất một trục', idNet.every((n) => bang.truc.some((t) => t.net === n)));
kiem('Chặng 1: mỗi căn cứ luật ghi số hiệu văn bản, tệp trong kho pháp luật và bậc nguồn',
  bang.canCuLuat.length >= 4 && bang.canCuLuat.every((c) => c.vanBan && c.tepPlhq && ['A', 'B'].includes(c.bac)));
kiem('Chặng 1: bảng trục không dẫn hai thông tư đã hết hiệu lực', !/14\/2015\/TT-BTC|17\/2021\/TT-BTC/.test(doc('data/ban-chat/bang-truc.json')));

// ---------- Chặng 2 ----------
const trucHopLe = new Set([...idTruc, ...bang.ngoaiThuoc.map((t) => t.id), bang.chuaXep.id]);
const ghiDe = docJson('data/ban-chat/ghi-de-tay.json');
kiem('Chặng 2: mọi dòng ghi đè tay trỏ tới trục có thật', Object.values(ghiDe.ghiDe).every((t) => trucHopLe.has(t)));
const daGhi = docJson('data/ban-chat/anh-xa-du-kien.json').anhXa;
const dung = dungAnhXa();
const { ten } = gomTenDuKien();
const thieu = [...ten.keys()].filter((t) => !Object.prototype.hasOwnProperty.call(daGhi, t));
kiem(`Chặng 2: cả ${ten.size} tên dữ kiện của sổ tay đều đã khai trong bảng ánh xạ`, thieu.length === 0,
  `thiếu ${thieu.length} tên (ví dụ: ${thieu.slice(0, 5).join(', ')}) — chạy: node scripts/ban-chat/dung-anh-xa.mjs --ghi`);
const lech = [...ten.keys()].filter((t) => daGhi[t] && JSON.stringify(daGhi[t]) !== JSON.stringify(dung.tep.anhXa[t]));
kiem('Chặng 2: bảng ánh xạ khớp bộ dựng (không sửa tay tệp sinh)', lech.length === 0,
  `lệch ${lech.length} tên (ví dụ: ${lech.slice(0, 5).join(', ')}) — chạy: node scripts/ban-chat/dung-anh-xa.mjs --ghi`);
kiem('Chặng 2: mọi dòng ánh xạ trỏ tới trục có thật', Object.values(daGhi).every((d) => trucHopLe.has(d[0])));
const tenChuaXep = [...ten.keys()].filter((t) => daGhi[t] && daGhi[t][0] === CHUA_XEP).length;
kiem(`Chặng 2: số tên chưa xếp (${tenChuaXep}) không vượt trần ${TRAN_TEN_CHUA_XEP}`, tenChuaXep <= TRAN_TEN_CHUA_XEP);
kiem('Chặng 2: tên máy xếp mang MAY_SUY, tên ghi đè tay mang CLAUDE_DUYET hoặc NGUOI_DUYET',
  Object.values(daGhi).every((d) => ['MAY_SUY', 'CLAUDE_DUYET', 'NGUOI_DUYET'].includes(d[2])) &&
  Object.keys(ghiDe.ghiDe).every((k) => !daGhi[k] || daGhi[k][1] === 'GHI_DE'));

// ---------- Chặng 3 ----------
const mau = docJson('docs/hop-dong/mau/s10-bang-truc-va-the-ban-chat.json');
kiem('Chặng 3: bộ mẫu có ít nhất 20 ca xếp trục, 6 ca lớp căn cứ, 6 thẻ', mau.xepTruc.length >= 20 && mau.tangCanCu.length >= 6 && mau.the.length >= 6);
for (const ca of mau.xepTruc) {
  const x = trucCuaDuKien(ca.ten);
  kiem(`Chặng 3: tên "${ca.ten}" về trục ${ca.truc}`, x && x.truc === ca.truc, x ? `ra ${x.truc}` : 'chưa khai');
}
for (const ca of mau.tangCanCu) {
  const r = tangCanCu(ca.nguon, ca.trich);
  kiem(`Chặng 3: nguồn "${ca.nguon}" thuộc lớp ${ca.lop}`, r.lop === ca.lop && r.suyTu === ca.suyTu, `ra ${r.lop} / ${r.suyTu}`);
}
for (const ca of mau.the) {
  const the = dungTheChoNhom(ca.nhom);
  if (!kiem(`Chặng 3: dựng được thẻ nhóm ${ca.nhom}`, Boolean(the))) continue;
  for (const [net, cacCum] of Object.entries(ca.netCoTrongLoiVan || {})) {
    const thay = the.net[net].trongLoiVanNhom.flatMap((v) => v.cum);
    kiem(`Chặng 3: thẻ ${ca.nhom} — tên nhóm tự nêu nét ${net} qua "${cacCum.join('", "')}"`, cacCum.every((c) => thay.includes(c)), `thấy: ${thay.join(', ')}`);
  }
  for (const [net, bac] of Object.entries(ca.bacSomNhat || {})) {
    kiem(`Chặng 3: thẻ ${ca.nhom} — nét ${net} quyết định sớm nhất ở bậc ${bac}`, the.net[net].bacSomNhat === bac, `ra ${the.net[net].bacSomNhat}`);
  }
  for (const [net, cacCum] of Object.entries(ca.netKhongCoCum || {})) {
    const thay = the.net[net].trongLoiVanNhom.flatMap((v) => v.cum);
    kiem(`Chặng 3: thẻ ${ca.nhom} — không bắt nhầm "${cacCum.join('", "')}" vào nét ${net}`, cacCum.every((c) => !thay.includes(c)), `thấy: ${thay.join(', ')}`);
  }
  for (const net of ca.netKhongDung || []) kiem(`Chặng 3: thẻ ${ca.nhom} — nét ${net} ghi rõ không dùng`, the.net[net].dung === false);
  for (const t of ca.trucCoDieuKien || []) {
    kiem(`Chặng 3: thẻ ${ca.nhom} — có điều kiện trên trục ${t}`, the.net[t.split('.')[0]].truc.some((x) => x.id === t && x.soDieuKien > 0));
  }
  const chu = veTheNguoiDoc(the);
  kiem(`Chặng 3: thẻ ${ca.nhom} — mặt người đọc nêu đủ 5 nét và ô chứng từ chưa kiểm`,
    bang.net.every((n) => chu.includes(`${n.so}. ${n.ten}`)) && chu.includes('Chưa kiểm'));
}

// ---------- Chặng 4 ----------
let soThe = 0; let saiDem = 0; let chuaKhai = 0; let coChungTuBia = 0;
for (const nhom of cacNhom()) {
  const the = dungTheChoNhom(nhom);
  soThe += 1;
  const tongTruc = Object.values(the.net).reduce((s, n) => s + n.soDieuKien, 0);
  const tongNgoai = Object.values(the.ngoaiThuoc).reduce((s, n) => s + n, 0);
  if (tongTruc + tongNgoai + the.chuaXep !== the.soDieuKien) saiDem += 1;
  chuaKhai += the.duKienChuaKhai.length;
  // L6: ô chứng từ chỉ được có dữ liệu khi có nguồn dẫn; hiện chưa ai dẫn nên phải là CHUA_KIEM và rỗng.
  if (Object.values(the.net).some((n) => n.chungTu.trangThai !== 'CHUA_KIEM' || n.chungTu.danhSach.length)) coChungTuBia += 1;
}
kiem(`Chặng 4: dựng được thẻ cho cả ${soThe} nhóm`, soThe === cacNhom().length && soThe > 1200);
kiem('Chặng 4: ở mọi thẻ, số điều kiện bằng tổng theo trục, ngoài thước và chưa xếp', saiDem === 0, `${saiDem} thẻ lệch`);
kiem('Chặng 4: không thẻ nào gặp tên dữ kiện chưa khai', chuaKhai === 0, `${chuaKhai} tên`);
kiem('Chặng 4: không thẻ nào tự điền chứng từ khi chưa có nguồn dẫn (L6: chưa kiểm khác không có)', coChungTuBia === 0);

const dai = Array.from({ length: 40000 }, () => 'da_tay_trang').join('_');
let t0 = Date.now(); deXuatTruc(dai, ['=']);
kiem('Chặng 4: xếp trục cho tên 40.000 từ lặp dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
const daiCoDau = Array.from({ length: 40000 }, () => 'đông lạnh, cán nóng').join(' ');
t0 = Date.now(); timNetTrongLoiVan(daiCoDau);
kiem('Chặng 4: đọc lời văn 40.000 cụm lặp dưới 2 giây', Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
kiem('Chặng 4: tên rỗng và tên không phải chuỗi không làm sập bộ xếp', deXuatTruc('', []).truc === CHUA_XEP && deXuatTruc(null, []).truc === CHUA_XEP);

void fs; void path; void GOC;
xong();
