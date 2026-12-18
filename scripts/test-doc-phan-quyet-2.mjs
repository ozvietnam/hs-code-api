import './test-isolate-data.mjs';
// Đọc phán quyết bản 2 (doc-phan-quyet@2): lượt A dữ kiện nguyên tử → cầu luật VN (tất định) → lượt B trả lời điều kiện VN.
// Máy giả kiểu OpenAI trả lời theo ca bàn là N366685 của mũi khoan (docs/mui-khoan/phan-quyet-my.md). Chấm bằng cham2.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lapCau, thanA, thanB, LOI_NHAC_A } from './phan-quyet/doc-phan-quyet-2.mjs';
import { dongVietNam } from './phan-quyet/cau-luat-vn.mjs';
import { cham2 } from './phan-quyet/cham-doc-phan-quyet.mjs';
import { docJsonl } from './phan-quyet/chung-doc.mjs';

const GOC = path.dirname(fileURLToPath(import.meta.url));
let dat = 0; let truot = 0;
async function ca(ten, fn) { try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const VAN = 'RE: The tariff classification of flat irons from China. The flatirons are compact, corded electric steam irons used to smooth wrinkles from garments by applying a heated soleplate and steam. They each feature a plastic housing, a ceramic-coated soleplate, a 1,000-watt heating system, an 80 ± 5 mL water tank, a steam output of 13 ± 4 grams per minute.';
const DOC_A = {
  tenChungEn: 'electric steam iron', tenChungVi: 'bàn là điện', chatLieuChinhVi: ['plastic'],
  duKien: [
    { truong: 'chucNangChinh', giaTri: 'là phẳng quần áo bằng đế nóng và hơi nước', nguyenVan: 'used to smooth wrinkles from garments by applying a heated soleplate and steam' },
    { truong: 'cauTao', giaTri: 'bình nước 80 mL gắn trong máy', nguyenVan: 'an 80 ± 5 mL water tank' },
    { truong: 'congSuatDienAp', giaTri: '1.000 W', nguyenVan: 'a 1,000-watt heating system' },
  ],
  thanhPhan: [], thanhPhanDacTrung: '', lyDoNguyenVan: [], gir: [],
};
const DOC_B = (than) => {
  const coKhac = /\n(nhom:[^\s]+) \(nhóm (\d{4}), NHÓM KHÁC\)/.exec(than);
  return {
    traLoi: [{ ma: '85164010', cauHoi: 'nồi hơi công nghiệp?', traLoi: 'khong', duKien: [2] }],
    maVN: '85164090', thieuDuKien: [],
    nhomDeNham: coKhac ? [{ cauLuatId: coKhac[1], viSao: 'không phải' }] : [],
  };
};

await ca('cầu: lấy dòng VN 851640 và câu luật theo tên Việt + chất liệu', () => {
  const cau = lapCau('851640', DOC_A);
  can(cau.dongVN.some((x) => x.ma === '85164090') && cau.cauLuat.length > 0, JSON.stringify({ d: cau.dongVN.length, l: cau.cauLuat.length }));
  const y = thanB('m', DOC_A, cau, { maxTokens: 100, tatNghi: true });
  can(/85164010/.test(y.messages[1].content) && /nồi hơi công nghiệp/.test(y.messages[1].content) && /2\. \[cauTao\]/.test(y.messages[1].content), y.messages[1].content.slice(0, 300));
});

await ca('lượt A đi từ luật Việt Nam: lời nhắc có câu điều kiện dòng 8 số VN trước văn bản', () => {
  const y = thanA('m', { nguon: 'CROSS', van: VAN }, { maxTokens: 100, tatNghi: true }, dongVietNam('851640'));
  const nd = y.messages[1].content;
  can(/VIETNAMESE TARIFF CONDITIONS/.test(nd) && /nồi hơi công nghiệp/.test(nd) && nd.indexOf('nồi hơi') < nd.indexOf('RULING TEXT'), nd.slice(0, 300));
  can(!/VIETNAMESE TARIFF CONDITIONS/.test(thanA('m', { nguon: 'CROSS', van: VAN }, { maxTokens: 100, tatNghi: true }).messages[1].content), 'không có cây thì không chèn');
});
let dem = { A: 0, B: 0 }; let daThayDieuKienVN = false;
const may = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const j = JSON.parse(body);
    const laA = j.messages[0].content === LOI_NHAC_A;
    dem[laA ? 'A' : 'B'] += 1;
    if (laA) daThayDieuKienVN = /nồi hơi công nghiệp/.test(j.messages[1].content);
    const noiDung = laA ? JSON.stringify(DOC_A) : JSON.stringify(DOC_B(j.messages[1].content));
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: noiDung } }] }));
  });
});
await new Promise((r) => may.listen(0, '127.0.0.1', r));
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'doc2-'));
const vaoTep = path.join(tam, 'vao.jsonl'); const raTep = path.join(tam, 'ra.jsonl');
const VAO = [{ id: 'CROSS:N366685', nguon: 'CROSS', so: 'N366685', hs6: '851640', van: VAN }];
fs.writeFileSync(vaoTep, VAO.map((d) => JSON.stringify(d)).join('\n') + '\n');
const chay = () => new Promise((r) => {
  const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/doc-phan-quyet-2.mjs'), `--vao=${vaoTep}`], { env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${may.address().port}`, OZ_GPU_MODEL: 'gia', OZ_GPU_KET_QUA: raTep } });
  let out = ''; p.stdout.on('data', (c) => { out += c; }); p.stderr.on('data', (c) => { out += c; });
  p.on('close', (code) => r({ code, out }));
});

await ca('chạy bản 2: hai lượt A, B; bản ghi có dữ kiện, mã VN, cầu', async () => {
  const r = await chay();
  const k = docJsonl(raTep);
  can(r.code === 0 && k.length === 1 && dem.A === 1 && dem.B === 1 && daThayDieuKienVN, `${r.code} ${JSON.stringify(dem)} ${daThayDieuKienVN} ${r.out}`);
  const b = k[0].banGhi;
  can(b && b.maVN === '85164090' && b.cau.dongVN.includes('85164090') && b.duKien.length === 3 && k[0].loiNhac === 'doc-phan-quyet@2', JSON.stringify(k[0]).slice(0, 300));
});
await ca('chạy lại: không gọi lại mục đã có bản ghi', async () => {
  await chay();
  can(dem.A === 1 && dem.B === 1 && docJsonl(raTep).length === 1, JSON.stringify(dem));
});
await ca('chấm bản 2: đạt khi dữ kiện nguyên văn, mã VN hợp lệ, trả lời có dẫn', () => {
  const kq = cham2(VAO, docJsonl(raTep));
  can(kq.datHet && kq.duKienNguyenVan === 3 && kq.maVNHopLe === 1 && kq.traLoiCoDan === 1, JSON.stringify(kq));
});
await ca('ca ngược bản 2: mã VN ngoài cây, trả lời không dẫn dữ kiện, nhóm dễ nhầm không có căn cứ, dữ kiện bịa', () => {
  const b = { ...docJsonl(raTep)[0].banGhi };
  b.maVN = '85169090'; b.traLoi = [{ ma: '85164010', traLoi: 'co', duKien: [] }];
  b.nhomDeNham = [{ cauLuatId: 'nhom:9999:ct:1#1', viSao: 'bịa' }];
  b.duKien = [{ truong: 'khac', giaTri: 'x', nguyenVan: 'this sentence is not in the ruling at all' }];
  const kq = cham2(VAO, [{ id: VAO[0].id, banGhi: b }]);
  can(!kq.dat.maVNHopLe && !kq.dat.traLoiCoDan && !kq.dat.nhomCoCanCu && !kq.dat.nguyenVan && !kq.datHet, JSON.stringify(kq.dat));
});
may.close();
fs.rmSync(tam, { recursive: true, force: true });
console.log(`test-doc-phan-quyet-2: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
