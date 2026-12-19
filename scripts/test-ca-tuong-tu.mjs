import './test-isolate-data.mjs';
// Tìm ca tương tự (lib/tri-thuc/ca-tuong-tu.js): tách từ, BM25 trên kho EBTI, gộp phiếu, tìm theo nghĩa trên vector giả, cờ tắt.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { cauTuTieuDe, phieuNghia, congPhieu } from './phan-quyet/do-ca-tuong-tu.mjs';
import { luongTu, CHIEU, catPhanLe } from './phan-quyet/nhung-ebti.mjs';

const require = createRequire(import.meta.url);
const C = require('../lib/tri-thuc/ca-tuong-tu.js');

let dat = 0; let truot = 0;
async function ca(ten, fn) { try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

// Kho giả nhỏ: 3 chương.
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'ctt-'));
const ghi = (c, ds) => fs.writeFileSync(path.join(tam, `${c}.jsonl.gz`), zlib.gzipSync(ds.map((x) => JSON.stringify(x)).join('\n') + '\n'));
ghi('39', [
  { so: 'A1', hs6: '392690', hsBan: 'HS2017', moTa: 'Smartphone case of plastics with magnets', tuKhoa: ['PHONE CASES', 'PLASTIC'] },
  { so: 'A2', hs6: '392690', hsBan: 'HS2012', moTa: 'Protective cover for mobile telephone, of silicone plastics', tuKhoa: ['COVERS'] },
]);
ghi('42', [{ so: 'B1', hs6: '420232', hsBan: 'HS2017', moTa: 'Wallet with outer surface of leather for credit cards', tuKhoa: ['WALLETS', 'LEATHER'] }]);
ghi('85', [{ so: 'C1', hs6: '851830', hsBan: 'HS2022', moTa: 'Wireless earbuds with bluetooth and charging case', tuKhoa: ['HEADPHONES', 'EARPHONES'] }]);

await ca('tách từ: chữ thường, bỏ từ chức năng, gộp số nhiều', () => {
  const t = C.tachTu('The Cases of Leather, with Batteries and 2 Boxes');
  can(JSON.stringify(t) === JSON.stringify(['case', 'leather', 'battery', 'box']), JSON.stringify(t));
});
await ca('BM25: câu về ốp điện thoại ra nhóm 3926 đứng đầu', () => {
  C.datLai();
  const r = C.timCaTuongTu('plastic phone case with magnets', { thuMuc: tam, k: 5 });
  can(r[0].so === 'A1' && r[0].hs6 === '392690', JSON.stringify(r.map((x) => x.so)));
  const p = C.gopPhieu(r);
  can(p[0].ma === '3926' && p[0].tyLe > 0.5, JSON.stringify(p));
});
await ca('ca ngược: câu không có từ nào trong kho trả rỗng; boQua bỏ đúng ca', () => {
  can(C.timCaTuongTu('zzz qqq', { thuMuc: tam }).length === 0, 'phải rỗng');
  const r = C.timCaTuongTu('plastic phone case', { thuMuc: tam, boQua: new Set(['A1']) });
  can(!r.some((x) => x.so === 'A1'), JSON.stringify(r.map((x) => x.so)));
});
await ca('tìm theo nghĩa trên vector giả: ca gần nhất theo cosine', () => {
  C.datLai(); C.napKho(tam);
  const ds = C.napKho(tam).ds;
  const tienTo = path.join(tam, 'vec');
  const buf = Buffer.alloc(ds.length * CHIEU);
  ds.forEach((x, i) => { const v = new Float32Array(CHIEU); v[i] = 1; Buffer.from(luongTu(v).buffer).copy(buf, i * CHIEU); });
  fs.writeFileSync(`${tienTo}.vec`, buf);
  fs.writeFileSync(`${tienTo}.json`, JSON.stringify({ n: ds.length, chieu: CHIEU, so: ds.map((x) => x.so) }));
  const q = new Float32Array(CHIEU); const iC1 = ds.findIndex((x) => x.so === 'C1'); q[iC1] = 0.9; q[0] = 0.1;
  const r = C.timTheoNghia(q, { tienTo, thuMuc: tam, k: 2 });
  can(r[0].so === 'C1' && r.length === 2, JSON.stringify(r.map((x) => [x.so, x.diem])));
});
await ca('tìm theo nghĩa: boQua bỏ ca đứng đầu mà vẫn trả đủ k; k không dương trả rỗng', () => {
  const ds = C.napKho(tam).ds;
  const tienTo = path.join(tam, 'vec');
  const q = new Float32Array(CHIEU); const iC1 = ds.findIndex((x) => x.so === 'C1'); q[iC1] = 0.9; q[0] = 0.1;
  const r = C.timTheoNghia(q, { tienTo, thuMuc: tam, k: 2, boQua: new Set(['C1']) });
  can(r.length === 2 && !r.some((x) => x.so === 'C1'), JSON.stringify(r.map((x) => x.so)));
  can(C.timTheoNghia(q, { tienTo, thuMuc: tam, k: 0 }).length === 0, 'k=0 phải rỗng');
  can(C.timTheoNghia(q, { tienTo, thuMuc: tam, k: -3 }).length === 0, 'k âm phải rỗng');
  can(C.timTheoNghia(new Float32Array(CHIEU), { tienTo, thuMuc: tam }).length === 0, 'qVec bằng 0 phải rỗng');
  can(C.timTheoNghia(null, { tienTo, thuMuc: tam }).length === 0, 'qVec null phải rỗng');
  const ngan = new Float32Array(10); ngan[0] = 1;
  can(C.timTheoNghia(ngan, { tienTo, thuMuc: tam }).length === 0, 'qVec ngắn hơn chiều phải rỗng');
  const dai = new Float32Array(CHIEU + 5); dai[0] = 1;
  can(C.timTheoNghia(dai, { tienTo, thuMuc: tam }).length === 0, 'qVec dài hơn chiều phải rỗng');
  const nan = new Float32Array(CHIEU); nan[0] = 1; nan[1] = Number.NaN;
  can(C.timTheoNghia(nan, { tienTo, thuMuc: tam }).length === 0, 'qVec chứa NaN phải rỗng');
  const tot = C.timTheoNghia(q, { tienTo, thuMuc: tam, k: 3 });
  can(tot.every((x) => Number.isFinite(x.diem)), 'điểm phải hữu hạn');
});
await ca('ca ngược: chưa dựng tệp vector thì trả rỗng, không ném ENOENT', () => {
  C.datLai();
  can(C.napVec(path.join(tam, 'khong-co'), { thuMuc: tam }) === null, 'napVec phải null');
  const q = new Float32Array(CHIEU); q[0] = 1;
  can(C.timTheoNghia(q, { tienTo: path.join(tam, 'khong-co'), thuMuc: tam }).length === 0, 'phải rỗng');
  can(C.timTheoNghia(q, { thuMuc: tam }).length === 0, 'thiếu tienTo phải rỗng');
});
await ca('gộp phiếu theo 6 số', () => {
  const p = C.gopPhieu([{ so: 'a', hs6: '392690', diem: 2 }, { so: 'b', hs6: '392610', diem: 1 }, { so: 'c', hs6: '392690', diem: 1 }], { cap: 6 });
  can(p[0].ma === '392690' && p[0].soCa === 2 && p[1].ma === '392610' && Math.abs(p[0].tyLe - 0.75) < 0.001, JSON.stringify(p));
});
await ca('ca ngược: vector lệch số ca với kho bị từ chối', () => {
  C.datLai(); C.napKho(tam);
  const tienTo = path.join(tam, 'vec-lech');
  fs.writeFileSync(`${tienTo}.vec`, Buffer.alloc(CHIEU));
  fs.writeFileSync(`${tienTo}.json`, JSON.stringify({ n: 1, chieu: CHIEU, so: ['A1'] }));
  let loi = false; try { C.napVec(tienTo, { thuMuc: tam }); } catch { loi = true; }
  can(loi, 'phải ném lỗi');
});
await ca('nhúng chạy tiếp: cắt byte lẻ của lô ghi dở', () => {
  const tep = path.join(tam, 'do-dang.vec');
  fs.writeFileSync(tep, Buffer.alloc(CHIEU * 3 + 17));
  can(catPhanLe(tep) === 3 && fs.statSync(tep).size === CHIEU * 3, String(fs.statSync(tep).size));
  can(catPhanLe(path.join(tam, 'chua-co.vec')) === 0, 'tệp chưa có phải 0');
});
await ca('phiếu theo nghĩa và cộng phiếu', () => {
  const p = phieuNghia([{ so: 'x', hs6: '851830', diem: 0.9 }, { so: 'y', hs6: '392690', diem: 0.85 }]);
  can(p[0].ma === '8518' && p[0].tyLe > 0.9, JSON.stringify(p));
  const c = congPhieu([{ ma: '3926', tyLe: 0.6 }, { ma: '4202', tyLe: 0.4 }], [{ ma: '4202', tyLe: 1 }]);
  can(c[0].ma === '4202' && Math.abs(c[0].tyLe - 0.7) < 0.001, JSON.stringify(c));
});
await ca('tên hàng từ tiêu đề CROSS', () => {
  can(cauTuTieuDe('RE: The tariff classification of two coated fabrics from China') === 'two coated fabrics', 'a');
  can(cauTuTieuDe('The tariff classification and country of origin marking of a pet bed from China.') === 'a pet bed', 'b');
});
await ca('cờ HS_CA_TUONG_TU mặc định tắt', () => {
  delete process.env.HS_CA_TUONG_TU; can(C.coCaTuongTu() === false, 'mặc định phải tắt');
  process.env.HS_CA_TUONG_TU = 'on'; can(C.coCaTuongTu() === true, 'on phải bật');
  process.env.HS_CA_TUONG_TU = 'khong'; can(C.coCaTuongTu() === false, 'giá trị lạ như tắt');
  delete process.env.HS_CA_TUONG_TU;
});
await ca('kho thật: nạp đủ 111.336 ca, mọi ca có hs6 6 số', () => {
  C.datLai();
  const k = C.napKho();
  can(k.ds.length === 111336 && k.ds.every((x) => /^\d{6}$/.test(x.hs6)), String(k.ds.length));
});
C.datLai();
fs.rmSync(tam, { recursive: true, force: true });
console.log(`test-ca-tuong-tu: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
