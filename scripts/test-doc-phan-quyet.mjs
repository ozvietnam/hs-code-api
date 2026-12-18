import './test-isolate-data.mjs';
// Việc "đọc phán quyết": làm sạch đầu vào (bỏ tên, địa chỉ, thư điện tử), gọi mô hình qua máy giả kiểu OpenAI
// (429 + Retry-After, trả rác), chạy lại không trùng, và tự chấm (nguyên văn, đủ khoá, không lộ). Không gọi mạng thật.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { lamSachCross, dongCross } from './phan-quyet/lap-vao-doc.mjs';
import { bocJson, thanYeuCau, diemCuoi } from './phan-quyet/doc-phan-quyet.mjs';
import { cham, coNguyenVan, kiemBanGhi, coMaHs } from './phan-quyet/cham-doc-phan-quyet.mjs';
import { coThuDienTu, xoaThuDienTu, soDuong, docJsonl } from './phan-quyet/chung-doc.mjs';

const GOC = path.dirname(fileURLToPath(import.meta.url));
let dat = 0; let truot = 0;
async function ca(ten, fn) { try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

const THU = 'U.S. Customs and Border Protection N111111 May 1, 2026 CLA-2-39 TARIFF NO.: 3924.90.5650 Mr. John Doe ACME Inc. 1 Main St Springfield 02895RE: The tariff classification of a brush cleaning mat from China Dear Mr. Doe: In your letter you requested a ruling. The item is a cleaning mat made of 100 percent silicone with suction cups. The applicable subheading will be 3924.90.5650, which provides for “Tableware, kitchenware, other household articles and hygienic or toilet articles, of plastics: Other”. The duties cited above are current. If you have any questions, contact jane.roe@cbp.dhs.gov. Sincerely, Director';

await ca('làm sạch CROSS: bỏ đầu thư, lời chào, thư điện tử, khuôn mẫu cuối', () => {
  const v = lamSachCross(THU);
  can(v.startsWith('RE: The tariff classification'), v.slice(0, 60));
  can(!/John|Doe|ACME|Main St|@|duties cited/.test(v), v);
  can(/100 percent silicone/.test(v) && /3924\.90\.5650/.test(v), 'phải giữ mô tả và câu phân nhóm');
  const d = dongCross({ rulingNumber: 'N111111', rulingDate: '2026-05-01T00:00:00', tariffs: '9903.88.15, 3924.90.5650', text: THU + ' '.repeat(10) + 'x'.repeat(200) });
  can(d && d.hs6 === '392490' && d.maGoc === '3924.90.5650', JSON.stringify(d && { hs6: d.hs6, ma: d.maGoc }));
});
await ca('bóc JSON: bỏ khối suy nghĩ và rào ```json; rác trả null', () => {
  can(bocJson('<think>xx</think>```json\n{"a":1}\n```').a === 1, 'phải bóc được');
  can(bocJson('không có json') === null, 'rác phải null');
});
await ca('lời nhắc không chứa văn bản quá dài (cắt 9000 ký tự)', () => {
  const y = thanYeuCau('m', { nguon: 'CROSS', van: 'a'.repeat(20000) });
  can(y.messages[1].content.length < 9100 && y.response_format.type === 'json_object', String(y.messages[1].content.length));
});
await ca('nguyên văn: nới khoảng trắng và dấu nháy cong, không nới chữ', () => {
  const van = 'which provides for “Tableware,  kitchenware, other household articles”.';
  can(coNguyenVan('which provides for "Tableware, kitchenware, other household articles"', van), 'phải khớp');
  can(!coNguyenVan('which provides for "Tableware and glassware"', van), 'chữ khác phải trượt');
});

// Máy giả kiểu OpenAI: mục 1 trả 429 một lần rồi bản ghi tốt; mục 2 trả rác; mục 3 bản ghi tốt.
const BAN_GHI_TOT = (van) => ({
  tenChungEn: 'brush cleaning mat', tenChungVi: 'tấm rửa cọ', banChat: 'dụng cụ vệ sinh', chatLieu: ['silicone'], cauTao: 'tấm tròn', kichThuoc: '',
  congDung: 'làm sạch cọ', cachDung: '', noiDung: 'gia đình', trangThai: 'hoan-chinh',
  canCuNguyenVan: [van.match(/which provides for[^.]*/)?.[0] || ''], lyDoNguyenVan: [], dacDiemQuyetDinh: ['silicone là plastic'],
  nhomDeNham: [{ ma4: '9603', viSao: 'không phải bàn chải' }], cauHoiNenHoi: ['Chất liệu là gì?'],
});
let dem429 = 0; const demGoi = {};
const may = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const j = JSON.parse(body); const nd = j.messages[1].content;
    const muc = (/MUC-(\d+)/.exec(nd) || [])[1]; demGoi[muc] = (demGoi[muc] || 0) + 1;
    if (muc === '9') return setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(BAN_GHI_TOT(nd)) } }] })); }, 1500);
    if (/MUC-1/.test(nd) && dem429 === 0) { dem429 += 1; res.writeHead(429, { 'Retry-After': '1' }); return res.end('{}'); }
    const chu = /MUC-2/.test(nd) ? 'xin lỗi, không biết' : `<think>ok</think>${JSON.stringify(BAN_GHI_TOT(nd))}`;
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: chu } }] }));
  });
});
await new Promise((r) => may.listen(0, '127.0.0.1', r));
const cong = may.address().port;
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-pq-'));
const vaoTep = path.join(tam, 'vao.jsonl.gz'); const raTep = path.join(tam, 'ket-qua.jsonl');
const VAN = (n) => `RE: MUC-${n} The item is a mat made of silicone. The applicable subheading will be 3924.90.5650, which provides for “Tableware, kitchenware, other household articles”.`;
const VAO = [1, 2, 3].map((n) => ({ id: `CROSS:N${n}`, nguon: 'CROSS', so: `N${n}`, hs6: '392490', van: VAN(n) }));
fs.writeFileSync(vaoTep, zlib.gzipSync(VAO.map((d) => JSON.stringify(d)).join('\n') + '\n')); // đầu vào NÉN như tệp thật trong kho
// Máy giả chạy trong tiến trình này nên CLI phải chạy ở tiến trình con BẤT ĐỒNG BỘ (spawnSync sẽ chặn máy giả).
const chayBatDongBo = ({ vao = vaoTep, ra = raTep, env = {}, ngatSauMs = 0 } = {}) => new Promise((r) => {
  // OZ_GPU_URL KHÔNG có /v1: script phải tự thêm.
  const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/doc-phan-quyet.mjs'), `--vao=${vao}`], { env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${cong}`, OZ_GPU_MODEL: 'gia', OZ_GPU_KET_QUA: ra, ...env } });
  let out = ''; p.stdout.on('data', (c) => { out += c; }); p.stderr.on('data', (c) => { out += c; });
  if (ngatSauMs) setTimeout(() => p.kill('SIGTERM'), ngatSauMs);
  p.on('close', (code) => r({ code, out }));
});
await ca('chạy việc: 429 chờ Retry-After rồi đọc tiếp; rác ghi lỗi; đủ 3 dòng', async () => {
  const r = await chayBatDongBo();
  const dong = fs.readFileSync(raTep, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  can(r.code === 0 && dong.length === 3, `${r.code} ${dong.length} ${r.out}`);
  can(dem429 === 1 && dong.find((d) => d.id === 'CROSS:N1').banGhi, 'mục 1 phải có bản ghi sau 429');
  can(dong.find((d) => d.id === 'CROSS:N2').loi === 'khong-boc-duoc-json', 'mục 2 phải ghi lỗi');
});
await ca('chạy lại: mục đã có bản ghi KHÔNG gọi lại; mục lỗi được đọc lại', async () => {
  const truoc = { ...demGoi };
  await chayBatDongBo();
  const dong = fs.readFileSync(raTep, 'utf8').trim().split('\n');
  can(dong.length === 4 && demGoi['1'] === truoc['1'] && demGoi['3'] === truoc['3'] && demGoi['2'] === truoc['2'] + 1, JSON.stringify({ n: dong.length, truoc, sau: demGoi }));
});
await ca('ca ngược: tham số số hỏng (OZ_GPU_LUONG=abc) thoát mã 2, không chạy im', async () => {
  const r = await chayBatDongBo({ env: { OZ_GPU_LUONG: 'abc' } });
  can(r.code === 2 && /OZ_GPU_LUONG/.test(r.out), `${r.code} ${r.out}`);
  let loi = false; try { soDuong('0', 'x', 1); } catch { loi = true; } can(loi, 'số 0 phải lỗi');
});
await ca('SIGTERM: thoát 143 NGAY, không ghi mục đang đọc dở; chạy lại đọc đủ, 0 dòng trùng id', async () => {
  const v9 = path.join(tam, 'vao9.jsonl'); const r9 = path.join(tam, 'ra9.jsonl');
  fs.writeFileSync(v9, [9, 9].map((n, k) => JSON.stringify({ id: `CROSS:N9${k}`, nguon: 'CROSS', so: `N9${k}`, hs6: '392490', van: VAN(9) })).join('\n') + '\n');
  const bd = Date.now();
  const r = await chayBatDongBo({ vao: v9, ra: r9, ngatSauMs: 600 }); // mục 9 trả sau 1,5 giây ⇒ đang bay khi bị ngắt
  const docDong = () => (fs.existsSync(r9) ? fs.readFileSync(r9, 'utf8').trim().split('\n').filter(Boolean) : []);
  can(r.code === 143 && docDong().length === 0 && Date.now() - bd < 1400, `${r.code} ${docDong().length} ${Date.now() - bd}ms ${r.out}`);
  const r2 = await chayBatDongBo({ vao: v9, ra: r9 });
  const ids = docDong().map((l) => JSON.parse(l).id);
  can(r2.code === 0 && ids.length === 2 && new Set(ids).size === 2, `${r2.code} ${JSON.stringify(ids)}`);
});
await ca('điểm cuối: nhận gốc có hoặc không có /v1', () => {
  can(diemCuoi('http://m:1') === 'http://m:1/v1/chat/completions' && diemCuoi('http://m:1/v1/') === 'http://m:1/v1/chat/completions', 'sai điểm cuối');
});
await ca('tự chấm: 1/3 không bóc được ⇒ trượt ngưỡng bóc JSON; câu trích nguyên văn đạt; đọc được tệp vào .gz', () => {
  const kq = cham(docJsonl(vaoTep), docJsonl(raTep));
  can(kq.coKetQua === 3 && kq.bocDuoc === 2 && kq.duKhoa === 2 && !kq.dat.bocDuoc && kq.dat.nguyenVan && kq.cauNguyenVan === 2, JSON.stringify(kq));
  can(kq.datHet === false, 'phải trượt chung');
});
await ca('ca ngược: câu trích bịa và lộ tên người bị bắt', () => {
  const b = { ...BAN_GHI_TOT(VAN(3)), canCuNguyenVan: ['Heading 3924 covers all silicone mats in the world.'], cauTao: 'do Mr. Smith thiết kế' };
  const kq = cham([VAO[2]], [{ id: VAO[2].id, banGhi: b, ms: 5 }]);
  can(!kq.dat.nguyenVan && !kq.dat.khongLo, JSON.stringify(kq.dat));
  can(kiemBanGhi({ tenChungEn: 'x' }).some((l) => l.startsWith('thieu:')), 'thiếu khoá phải báo');
});
await ca('ca ngược: mẫu số 0 (không câu trích nào, tệp kết quả rỗng) KHÔNG được đạt', () => {
  const b = { ...BAN_GHI_TOT(VAN(3)), canCuNguyenVan: [], lyDoNguyenVan: [] };
  can(!cham([VAO[2]], [{ id: VAO[2].id, banGhi: b }]).dat.nguyenVan, 'không câu trích phải trượt');
  const rong = cham(VAO, []); can(!rong.datHet && !rong.dat.duMuc, 'rỗng phải trượt');
});
await ca('mã HS: bắt mã thật, không bắt nhầm kích thước', () => {
  for (const x of ['mã 3924.90.56', '39249056', 'heading 3924', 'nhóm 39.24']) can(coMaHs(x), `phải bắt: ${x}`);
  for (const x of ['1200.50 mm x 500 mm', '1000.00 g', '1000000 mAh', 'đường kính 100 cm']) can(!coMaHs(x), `bắt nhầm: ${x}`);
});
await ca('thư điện tử: tuyến tính, 40.000 từ lặp dưới 2 giây; bỏ đúng địa chỉ', () => {
  const bd = Date.now(); const dai = 'a '.repeat(40000) + 'a'.repeat(80000);
  coThuDienTu(dai); xoaThuDienTu(dai); coMaHs(dai);
  can(Date.now() - bd < 2000, `${Date.now() - bd} ms`);
  can(coThuDienTu('liên hệ jane.roe@cbp.dhs.gov.') && xoaThuDienTu('x <a.b@c.gov>, y') === 'x [thư điện tử đã bỏ] y', 'bỏ sai');
});
await ca('gọi qua symlink vẫn chạy như tệp chính (không thoát im)', () => {
  const lk = path.join(tam, 'cham-lk.mjs'); fs.symlinkSync(path.join(GOC, 'phan-quyet/cham-doc-phan-quyet.mjs'), lk);
  const p = spawnSync(process.execPath, [lk, `--vao=${vaoTep}`, `--ket-qua=${raTep}`], { encoding: 'utf8' });
  can(/đầu vào 3/.test(p.stdout) && p.status === 1, `${p.status} ${p.stdout} ${p.stderr}`);
});
may.close();
fs.rmSync(tam, { recursive: true, force: true });
console.log(`test-doc-phan-quyet: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
