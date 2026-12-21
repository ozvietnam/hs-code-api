import './test-isolate-data.mjs';
// Đọc phán quyết bản 2 (doc-phan-quyet@2): lượt A dữ kiện nguyên tử → cầu luật VN (tất định) → lượt B trả lời điều kiện VN.
// Máy giả kiểu OpenAI trả lời theo ca bàn là N366685 của mũi khoan (docs/mui-khoan/phan-quyet-my.md). Chấm bằng cham2.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lapCau, thanA, thanB, LOI_NHAC_A, chuanDocA, chuanDocB, catKhoi, datDongVN } from './phan-quyet/doc-phan-quyet-2.mjs';
import { dongVietNam } from './phan-quyet/cau-luat-vn.mjs';
import { cham2, coNguyenVan } from './phan-quyet/cham-doc-phan-quyet.mjs';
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

await ca('lapCau dùng lại dòng VN lấy trước lượt A; lời nhắc lượt A có trần độ dài khi HS6 nhiều dòng', () => {
  const truoc = dongVietNam('851640');
  const cau = lapCau('851640', DOC_A, truoc);
  can(cau.dongVN === truoc && cau.cauLuat.length > 0, 'không dùng lại dongTruoc');
  const nhieu = dongVietNam('870322'); // 20 dòng 8 số + tiêu đề
  const nhieuGia = Array.from({ length: 300 }, (_, i) => ({ ma: String(87032000 + i), chu: 'dòng '.repeat(20), dieuKien: ['câu hỏi điều kiện dài '.repeat(5)] }));
  const y = thanA('m', { nguon: 'CROSS', van: VAN }, { maxTokens: 100, tatNghi: true }, [...nhieu, ...nhieuGia]);
  const nd = y.messages[1].content; const doan = nd.slice(0, nd.indexOf('RULING TEXT'));
  can(doan.length < 6600 && /dòng nữa/.test(doan) && nd.includes('80 ± 5 mL water tank'), `dài ${doan.length}`);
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
    const tra = () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: noiDung } }] })); };
    // Mục có dấu CHAM-LAM trả chậm 5 giây ⇒ đang bay khi bị ngắt (ca SIGTERM).
    if (laA && /CHAM-LAM/.test(j.messages[1].content)) setTimeout(tra, 5000); else tra();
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
await ca('lượt A sai kiểu: chuỗi/đối tượng thay cho mảng được chuẩn hoá, không ném', () => {
  const a = chuanDocA({ tenChungEn: 'x', duKien: { truong: 't', giaTri: 'g', nguyenVan: 'n' }, thanhPhan: 'abc', chatLieuChinhVi: 'nhựa', lyDoNguyenVan: null, gir: '3(b)' });
  can(Array.isArray(a.duKien) && a.duKien.length === 1 && a.thanhPhan.length === 0 && a.chatLieuChinhVi[0] === 'nhựa' && a.gir[0] === '3(b)' && a.lyDoNguyenVan.length === 0, JSON.stringify(a));
  can(chuanDocA(null) === null && chuanDocA('chuỗi') === null, 'không phải object phải trả null');
  const cau = lapCau('851640', a); // chatLieuChinhVi là chuỗi trước chuẩn hoá từng làm vỡ lapCau
  can(cau.dongVN.length > 0, 'lapCau vỡ');
});
await ca('lượt B: mâu thuẫn L6 (có maVN mà vẫn thiếu dữ kiện) bị gắn canSoat và cham2 trượt', () => {
  const bb = chuanDocB({ traLoi: 'x', maVN: '8516.40.90', thieuDuKien: 'thiếu dung tích', nhomDeNham: [{ cauLuatId: 1 }] });
  can(bb.maVN === '85164090' && bb.canSoat === 'maVN-va-thieuDuKien' && bb.traLoi.length === 0 && bb.nhomDeNham[0].cauLuatId === '1', JSON.stringify(bb));
  const b = { ...docJsonl(raTep)[0].banGhi, thieuDuKien: ['thiếu dung tích bình'] };
  const kq = cham2(VAO, [{ id: VAO[0].id, banGhi: b }]);
  can(kq.mauThuan === 1 && !kq.dat.khongMauThuan && !kq.datHet, JSON.stringify(kq.dat));
});
await ca('lượt B: bỏ tiền tố "Vietnamese:" mô hình chép từ lời nhắc; không đụng chữ "Vietnamese" giữa câu', () => {
  const bb = chuanDocB({ traLoi: [], maVN: '', thieuDuKien: ['Vietnamese: Lưu lượng của bơm (m³/h)', 'vietnamese : Tổng dung tích', 'Dòng Vietnamese standard TCVN'], nhomDeNham: [{ cauLuatId: 'x', viSao: 'Vietnamese: hàng không phải máy bơm' }] });
  can(bb.thieuDuKien[0] === 'Lưu lượng của bơm (m³/h)' && bb.thieuDuKien[1] === 'Tổng dung tích' && bb.thieuDuKien[2] === 'Dòng Vietnamese standard TCVN', JSON.stringify(bb.thieuDuKien));
  can(bb.nhomDeNham[0].viSao === 'hàng không phải máy bơm', bb.nhomDeNham[0].viSao);
});
await ca('cham2: thiếu khoá / sai kiểu bị đếm, không ném; maTax loại mã không có trong biểu thuế', () => {
  const goc = docJsonl(raTep)[0].banGhi;
  const kq = cham2(VAO, [{ id: VAO[0].id, banGhi: { ...goc, duKien: 'không phải mảng', cau: undefined } }]);
  can(kq.duKhoa === 0 && !kq.dat.duKhoa && kq.loiMau[0].loi.includes('sai-kieu:duKien'), JSON.stringify(kq));
  const kq2 = cham2(VAO, docJsonl(raTep), { maTax: new Set(['85164010']) });
  can(kq2.maVNHopLe === 0 && !kq2.dat.maVNHopLe, JSON.stringify(kq2.dat));
});
await ca('không có dòng 8 số VN: bỏ lượt B, ghi maVN rỗng kèm lý do', async () => {
  const vao2 = path.join(tam, 'vao2.jsonl'); const ra2 = path.join(tam, 'ra2.jsonl');
  fs.writeFileSync(vao2, JSON.stringify({ id: 'CROSS:X1', nguon: 'CROSS', so: 'X1', hs6: '999999', van: VAN }) + '\n');
  const truoc = { ...dem };
  const r = await new Promise((res) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/doc-phan-quyet-2.mjs'), `--vao=${vao2}`], { env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${may.address().port}`, OZ_GPU_MODEL: 'gia', OZ_GPU_KET_QUA: ra2 } });
    p.on('close', (code) => res(code));
  });
  const k = docJsonl(ra2)[0];
  can(r === 0 && dem.A === truoc.A + 1 && dem.B === truoc.B && k.banGhi.maVN === '' && /không có dòng 8 số/.test(k.banGhi.thieuDuKien[0]), JSON.stringify({ r, dem, k }).slice(0, 400));
});
await ca('ngân sách khối: không cắt mù giữa dòng, báo số dòng bị bỏ', () => {
  const ra = catKhoi(['a'.repeat(50), 'b'.repeat(50), 'c'.repeat(50)], 110);
  can(ra.startsWith('a'.repeat(50) + '\n' + 'b'.repeat(50)) && !ra.includes('c') && /1 dòng nữa/.test(ra), ra);
  const dai = { ...DOC_A, duKien: Array.from({ length: 400 }, (_, i) => ({ truong: 't', giaTri: `giá trị ${i} `.repeat(5), nguyenVan: '' })) };
  const y = thanB('m', dai, lapCau('851640', DOC_A), { maxTokens: 100, tatNghi: true });
  can(/VIETNAMESE LEGAL SENTENCES:\n\S/.test(y.messages[1].content) && /85164090/.test(y.messages[1].content), 'khối câu luật / dòng VN bị dữ kiện dài đẩy mất');
});
await ca('cây dòng VN không gãy: đụng trần thì dừng, không nhảy cóc; quá trần thì bỏ chú dẫn trước khi bỏ dòng', () => {
  const ra = catKhoi(['ngan1', 'x'.repeat(200), 'ngan2'], 100);
  can(ra.startsWith('ngan1') && !ra.includes('ngan2') && /2 dòng nữa/.test(ra), ra);
  const d = dongVietNam('401699');
  const khoa = d.map((x) => x.ma || `[${x.tieuDe}]`);
  for (const ngan of [8000, 3000, 1500]) {
    const { chu, bac } = datDongVN(d, ngan);
    const dau = chu.split('\n').filter((l) => !l.startsWith('   ?') && !l.startsWith('(…')).map((l) => l.split(' ')[0]);
    // các dòng đưa vào phải là ĐOẠN ĐẦU liền mạch của cây (đúng thứ tự, không nhảy cóc)
    can(dau.length > 0 && dau.every((k, i) => k === khoa[i]), `ngan ${ngan} bac ${bac}: ${dau.join(' ')}`);
    if (bac < 2) can(dau.length === khoa.length, `ngan ${ngan} rụng dòng`);
  }
  can(datDongVN(d, 3000).bac >= 1 && !datDongVN(d, 3000).chu.includes('[mô tả:'), 'bậc 1 phải bỏ chú dẫn');
});
await ca('ca biên: coNguyenVan(văn bản null) không ném; cham2 với cau.cauLuat không phải mảng không ném', () => {
  can(coNguyenVan('abc def ghi jkl', null) === false && coNguyenVan('abc def ghi jkl', undefined) === false, 'null');
  const b = { ...docJsonl(raTep)[0].banGhi, cau: { dongVN: ['85164090'], cauLuat: 'x' } };
  const kq = cham2(VAO, [{ id: VAO[0].id, banGhi: b }]);
  can(kq.duKhoa === 0 && kq.loiMau[0].loi.includes('sai-kieu:cau.cauLuat'), JSON.stringify(kq.loiMau));
});
await ca('nguyên văn: khớp phải trọn chữ hai đầu ("not plastic" ≠ "knot plastic"), vẫn chịu chữ dính kiểu CROSS cũ', () => {
  can(!coNguyenVan('not plastic material', 'a knot plastic material here'), 'khớp xuyên chữ');
  can(coNguyenVan('not plastic material', 'it is not plastic material.'), 'khớp thường trượt');
  can(coNguyenVan('traction on the floor', 'high tractionon the floor.'), 'chữ dính trượt');
  const t0 = Date.now(); coNguyenVan('word word word word x', 'word '.repeat(40000)); can(Date.now() - t0 < 2000, 'chậm');
});
await ca('SIGTERM bản 2: thoát 143 ngay sau mục 1, không ghi mục 2 đang dở; chạy lại ra 2/2 id, 0 trùng', async () => {
  const vao3 = path.join(tam, 'vao3.jsonl'); const ra3 = path.join(tam, 'ra3.jsonl');
  fs.writeFileSync(vao3, [{ id: 'CROSS:S1', van: VAN }, { id: 'CROSS:S2', van: `CHAM-LAM ${VAN}` }]
    .map((d) => JSON.stringify({ ...d, nguon: 'CROSS', so: d.id.slice(6), hs6: '851640' })).join('\n') + '\n');
  const docDong = () => (fs.existsSync(ra3) ? fs.readFileSync(ra3, 'utf8').split('\n').filter(Boolean) : []);
  const chay3 = (ngat) => new Promise((res) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/doc-phan-quyet-2.mjs'), `--vao=${vao3}`], { env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${may.address().port}`, OZ_GPU_MODEL: 'gia', OZ_GPU_KET_QUA: ra3, OZ_GPU_LUONG: '1' } });
    let out = ''; p.stderr.on('data', (c) => { out += c; });
    let luc = 0;
    // Ngắt khi mục 1 đã ghi xong (không đoán giờ: nạp goi-bac lần đầu mất vài giây), lúc đó mục 2 đang chờ 5 giây ở lượt A.
    const canh = ngat ? setInterval(() => { if (docDong().length === 1) { clearInterval(canh); luc = Date.now(); p.kill('SIGTERM'); } }, 30) : null;
    p.on('close', (code) => { if (canh) clearInterval(canh); res({ code, out, ms: luc ? Date.now() - luc : 0 }); });
  });
  const r = await chay3(true);
  const dong = docDong();
  can(r.code === 143 && dong.length === 1 && JSON.parse(dong[0]).id === 'CROSS:S1' && JSON.parse(dong[0]).banGhi && r.ms < 1500, `${r.code} ${dong.length} ${r.ms}ms ${r.out}`);
  can(dong.every((l) => { try { JSON.parse(l); return true; } catch { return false; } }), 'có dòng dở');
  const r2 = await chay3(false);
  const ids = docDong().map((l) => JSON.parse(l).id);
  can(r2.code === 0 && ids.length === 2 && new Set(ids).size === 2, `${r2.code} ${JSON.stringify(ids)}`);
});
await ca('CLI: cờ --json không có dấu bằng được nhận', async () => {
  const r = await new Promise((res) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/cham-doc-phan-quyet.mjs'), `--vao=${vaoTep}`, `--ket-qua=${raTep}`, '--ban=2', '--json']);
    let out = ''; p.stdout.on('data', (c) => { out += c; }); p.on('close', (code) => res({ code, out }));
  });
  const j = JSON.parse(r.out); can(j.datHet === true && r.code === 0, r.out.slice(0, 200));
  const r2 = await new Promise((res) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/cau-luat-vn.mjs'), '--hs6=851640', '--json']);
    let out = ''; p.stdout.on('data', (c) => { out += c; }); p.on('close', () => res(out));
  });
  can(JSON.parse(r2).dongVN.some((x) => x.ma === '85164090'), r2.slice(0, 200));
});
may.close();
fs.rmSync(tam, { recursive: true, force: true });
console.log(`test-doc-phan-quyet-2: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
