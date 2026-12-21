import './test-isolate-data.mjs';
// Kiểm chứng bộ Kit #113 trên hs-code-api: chỉ mục nhị phân 48-byte có trừ tâm, hợp nhất RRF k=60 giữ cờ L3,
// cổng chặn Lượt A -> B trên doc-phan-quyet-2 và đánh giá 7 trục ASSET_READY / QUARANTINE_REVIEW.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { luongTuNhiPhan48, taoChiMucNhiPhan48, timNhiPhan48 } from './phan-quyet/chi-muc-bin48.mjs';
import { luongTu, CHIEU } from './phan-quyet/nhung-ebti.mjs';
import { hopNhatRrf, gopPhieuRrf, phanTichTuyChonCli, cham, RRF_K_MAC_DINH } from './phan-quyet/do-ca-tuong-tu.mjs';
import { locDuKienLuotA, danhGiaTaiSan, tongHopTaiSan } from './phan-quyet/danh-gia-tai-san.mjs';
import { LOI_NHAC_A } from './phan-quyet/doc-phan-quyet-2.mjs';
import { docJsonl } from './phan-quyet/chung-doc.mjs';

const require = createRequire(import.meta.url);
const C = require('../lib/tri-thuc/ca-tuong-tu.js');

const GOC = path.dirname(fileURLToPath(import.meta.url));
let dat = 0; let truot = 0;
async function ca(ten, fn) { try { await fn(); dat += 1; console.log(`PASS ${ten}`); } catch (e) { truot += 1; console.log(`FAIL ${ten}: ${e.message}`); } }
const can = (dk, msg) => { if (!dk) throw new Error(msg); };

await ca('bin48: lượng tử 384d → 48 byte và chặn NaN / lệch chiều', () => {
  const v = new Float32Array(384);
  for (let i = 0; i < 384; i += 1) v[i] = i - 192;
  const p = luongTuNhiPhan48(v);
  can(p instanceof Uint8Array && p.length === 48, `sai độ dài ${p.length}`);
  let loiNan = false; v[10] = Number.NaN; try { luongTuNhiPhan48(v); } catch { loiNan = true; }
  can(loiNan, 'phải chặn NaN');
  let loiNanTam = false;
  const tamNan = new Float32Array(384); tamNan[5] = Number.NaN;
  try { luongTuNhiPhan48(new Float32Array(384), { tam: tamNan }); } catch { loiNanTam = true; }
  can(loiNanTam, 'phải chặn NaN trong tâm');
  let loiDim = false; try { luongTuNhiPhan48(new Float32Array(10)); } catch { loiDim = true; }
  can(loiDim, 'phải chặn sai chiều');
  for (const nLoi of [0, Number.NaN, 1.5]) {
    let coLoi = false;
    try { taoChiMucNhiPhan48(new Int8Array(384), nLoi, 384); } catch { coLoi = true; }
    can(coLoi, `taoChiMucNhiPhan48 phải chặn n=${nLoi}`);
  }
  let loiCut = false;
  try { taoChiMucNhiPhan48(new Int8Array(10), 2, 384); } catch { loiCut = true; }
  can(loiCut, 'phải chặn int8Buf cụt');
});

await ca('bin48: trừ tâm giữ đúng top-1 trên vector lệch nón + histogram tìm đúng + fail-closed', () => {
  const chieu = 384; const n = 120;
  const int8 = new Int8Array(n * chieu);
  const ds = [];
  for (let i = 0; i < n; i += 1) {
    ds.push({ so: `R${i}`, hs6: i < 40 ? '851640' : '847130', hsBan: 'HS2022', conHieuLuc: true, moTa: `mục ${i}` });
    const off = i * chieu;
    for (let j = 0; j < chieu; j += 1) {
      // Mọi vector đều mang nền dương +60 (lệch nón); khác biệt thực nằm ở nửa đầu/cuối.
      const delta = j === i ? 60 : (j < 192 && i < 40) ? 20 : -5;
      int8[off + j] = Math.max(-127, Math.min(127, 60 + delta));
    }
  }
  const chiMuc = taoChiMucNhiPhan48(int8, n, chieu);
  const q = Float32Array.from(int8.subarray(5 * chieu, 6 * chieu), (x) => x / 127);
  const r = timNhiPhan48(chiMuc, int8, ds, q, { k: 5, poolK: 20 });
  can(r.length === 5 && r[0].so === 'R5', JSON.stringify(r.map((x) => [x.so, x.diem])));
  const rBo = timNhiPhan48(chiMuc, int8, ds, q, { k: 3, poolK: 20, boQua: new Set(['R5']) });
  can(rBo.length === 3 && !rBo.some((x) => x.so === 'R5'), 'boQua không hoạt động');
  const nanQ = new Float32Array(chieu); nanQ[0] = Number.NaN;
  can(timNhiPhan48(chiMuc, int8, ds, nanQ).length === 0, 'NaN phải trả rỗng');
  can(timNhiPhan48(chiMuc, int8, ds, new Float32Array(chieu)).length === 0, 'vector 0 phải trả rỗng');
  can(timNhiPhan48(chiMuc, int8, ds, q, { k: 0 }).length === 0, 'k=0 phải trả rỗng');
  can(timNhiPhan48(chiMuc, new Int8Array(0), ds, q).length === 0, 'int8Buf rỗng phải trả rỗng');
  can(timNhiPhan48(chiMuc, int8.subarray(0, 100), ds, q).length === 0, 'int8Buf cụt phải trả rỗng');
  can(timNhiPhan48({ ...chiMuc, bin: new Uint8Array(10) }, int8, ds, q).length === 0, 'bin cụt phải trả rỗng');
  const tamHong = Float32Array.from(chiMuc.tamCau); tamHong[0] = Number.NaN;
  can(timNhiPhan48({ ...chiMuc, tamCau: tamHong }, int8, ds, q).length === 0, 'tamCau NaN phải trả rỗng');
  can(timNhiPhan48({ ...chiMuc, tamCau: null }, int8, ds, q).length === 0, 'thiếu tamCau phải trả rỗng');
  can(timNhiPhan48(chiMuc, int8, ds, new Float32Array(16)).length === 0, 'sai chiều qVec phải trả rỗng');
});

await ca('RRF k=60: ưu tiên đồng thuận đa kênh ở cấp bản ghi và giữ chặt chiThamKhao=true (L3)', () => {
  can(RRF_K_MAC_DINH === 60, 'k mặc định phải là 60');
  const f = hopNhatRrf({
    lexicalHits: [{ so: 'A1', hs6: '851640', hsBan: 'HS2022' }, { so: 'B1', hs6: '847130', hsBan: 'HS2022' }],
    vectorHits: [{ so: 'C1', hs6: '392690', hsBan: 'HS2012' }, { so: 'B1', hs6: '847130', hsBan: 'HS2022' }],
    dimensionHits: [{ so: 'B1', hs6: '847130', hsBan: 'HS2022' }],
    k: 60,
    topK: 10,
  });
  can(f[0].so === 'B1' && f[0].soKenhTrung === 3 && f.every((x) => x.chiThamKhao === true), JSON.stringify(f));
  const phieu = gopPhieuRrf(f, { cap: 4 });
  can(phieu[0].ma === '8471' && phieu[0].soKenhTrung >= 1 && phieu.every((g) => g.chiThamKhao === true), JSON.stringify(phieu));
  const phieu6 = gopPhieuRrf(f, { cap: 6 });
  can(phieu6[0].ma === '847130', JSON.stringify(phieu6));
});

await ca('CLI & cham() RRF + bin48: nhận đúng --bin/--json/--kieu=rrf/--bin=false và chạy cuối-tới-cuối', async () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'rrf-cli-'));
  const deTep = path.join(tam, 'de.jsonl');
  const tienTo = path.join(tam, 'ebti');
  const ds = [
    { so: 'R85', hs6: '851640', hsBan: 'HS2022', moTa: 'Electric steam flat iron for clothing', tuKhoa: ['STEAM IRON'] },
    { so: 'R39', hs6: '392690', hsBan: 'HS2017', moTa: 'Plastic phone protective cover case', tuKhoa: ['PHONE CASE'] },
  ];
  fs.writeFileSync(path.join(tam, '85.jsonl.gz'), zlib.gzipSync(`${JSON.stringify(ds[0])}\n`));
  fs.writeFileSync(path.join(tam, '39.jsonl.gz'), zlib.gzipSync(`${JSON.stringify(ds[1])}\n`));
  C.datLai();
  const dsKho = C.napKho(tam).ds;
  const idxR85 = dsKho.findIndex((x) => x.so === 'R85');
  const buf = Buffer.alloc(dsKho.length * CHIEU);
  dsKho.forEach((_, i) => { const v = new Float32Array(CHIEU); v[i] = 1; Buffer.from(luongTu(v).buffer).copy(buf, i * CHIEU); });
  fs.writeFileSync(`${tienTo}.vec`, buf);
  fs.writeFileSync(`${tienTo}.json`, JSON.stringify({ n: dsKho.length, chieu: CHIEU, so: dsKho.map((x) => x.so) }));
  fs.writeFileSync(deTep, `${JSON.stringify({ so: 'N1', subject: 'The tariff classification of an electric steam flat iron from China', hts: ['8516.40.00'] })}\n`);

  const bat = phanTichTuyChonCli(['--bin', '--json', `--de=${deTep}`, '--kieu=rrf', `--nghia=${tienTo}`, '--pool=500', '--rrf-k=40', '--rrf-top=25']);
  can(bat.loi.length === 0 && bat.cauHinh.json === true && bat.cauHinh.tuyChon.dungBin48 === true && bat.cauHinh.tuyChon.kieu === 'rrf' && bat.cauHinh.tuyChon.poolK === 500 && bat.cauHinh.tuyChon.rrfK === 40 && bat.cauHinh.tuyChon.rrfTop === 25, JSON.stringify(bat));
  const tat = phanTichTuyChonCli(['--bin=false', '--json=0', `--de=${deTep}`]);
  can(tat.cauHinh.tuyChon.dungBin48 === false && tat.cauHinh.json === false, JSON.stringify(tat));
  const thieuNghia = phanTichTuyChonCli([`--de=${deTep}`, '--kieu=rrf']);
  can(thieuNghia.loi.some((x) => x.includes('rrf')), JSON.stringify(thieuNghia));

  const kqCham = await cham([{ id: 'N1', cau: 'electric steam flat iron', dapAn: ['8516'] }], {
    kieu: 'rrf',
    dungBin48: true,
    tienTo,
    thuMuc: tam,
    nhungFn: async () => { const q = new Float32Array(CHIEU); q[idxR85] = 0.95; q[1 - idxR85] = 0.05; return q; },
  });
  C.datLai();
  can(kqCham.tong === 1 && kqCham.top1 === 1 && kqCham.top3 === 1, JSON.stringify(kqCham));

  const chayCli = (args) => new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/do-ca-tuong-tu.mjs'), ...args], { env: process.env });
    let ra = ''; p.stdout.on('data', (c) => { ra += c; });
    p.on('close', (code) => resolve({ code, ra }));
  });
  const cliLoi = await chayCli(['--bo=cross', '--de=/tmp/khong-ton-tai-kit113.jsonl', '--kieu=rrf']);
  can(cliLoi.code === 2, `CLI thiếu tệp phải thoát 2 (nhận ${cliLoi.code})`);
  const cliOk = await chayCli(['--bo=cross', `--de=${deTep}`, '--kieu=tu', '--json']);
  can(cliOk.code === 0 && JSON.parse(cliOk.ra).tong === 1, JSON.stringify(cliOk));
  fs.rmSync(tam, { recursive: true, force: true });
});

await ca('cổng Lượt A -> B: giữ chữ dính kiểu CROSS, loại câu bịa dấu ba chấm & dữ kiện lộ mã HS', () => {
  const van = 'High tractionon the floor. Features an 80 ± 5 mL internal water tank and a 1,000-watt heating element.';
  const docA = {
    tenChungEn: 'electric iron', tenChungVi: 'bàn là điện', chatLieuChinhVi: ['nhựa'],
    duKien: [
      { truong: 'cauTao', giaTri: 'bình nước 80 mL bên trong', nguyenVan: 'an 80 ± 5 mL internal water tank' },
      { truong: 'chucNangChinh', giaTri: 'bám sàn tốt', nguyenVan: 'traction on the floor' },
      { truong: 'khac', giaTri: 'theo chú giải 7326.11 và nhóm 8516', nguyenVan: '1,000-watt heating element' },
      { truong: 'cachDung', giaTri: 'dùng công nghiệp', nguyenVan: 'High tractionon... 1,000-watt' },
      { truong: 'noiDung', giaTri: '   ', nguyenVan: '1,000-watt heating element' },
    ],
    thanhPhan: [{ ten: 'vỏ 8516.40', vatLieu: 'nhựa', nguyenVan: '1,000-watt heating element' }],
    lyDoNguyenVan: ['an 80 ± 5 mL internal water tank', 'not present in ruling text'],
  };
  const lo = locDuKienLuotA(docA, van);
  can(lo.dat && lo.docA.duKien.length === 2 && lo.boDuKien === 3 && lo.boMaHs === 2 && lo.docA.thanhPhan.length === 0 && lo.docA.lyDoNguyenVan.length === 1, JSON.stringify(lo));
  const rong = locDuKienLuotA({ ...docA, duKien: [docA.duKien[2], docA.duKien[3], docA.duKien[4]] }, van);
  can(!rong.dat && rong.docA.duKien.length === 0, JSON.stringify(rong));
});

await ca('danhGiaTaiSan & CLI: kiểm van gốc, LO_MA_HS_TEN_HANG, dòng lỗi, thiếu 3 trục & --vao không tồn tại', async () => {
  const van = 'The product is a steel brake caliper housing measuring 120 mm for passenger cars.';
  const mauTot = {
    tenChungEn: 'brake caliper housing',
    tenChungVi: 'vỏ kẹp phanh',
    chatLieuChinhVi: ['thép'],
    duKien: [
      { truong: 'cauTao', giaTri: 'vỏ kẹp phanh thép', nguyenVan: 'steel brake caliper housing' },
      { truong: 'kichThuoc', giaTri: '120 mm', nguyenVan: 'measuring 120 mm' },
      { truong: 'chucNangChinh', giaTri: 'cho xe du lịch', nguyenVan: 'for passenger cars' },
      { truong: 'noiDung', giaTri: 'bịa đặt ngoài văn bản', nguyenVan: 'carbon fiber racing pad' },
    ],
    maVN: '87083029',
    traLoi: [{ ma: '8708', traLoi: 'co' }],
  };
  const dgVan = danhGiaTaiSan(mauTot, van);
  can(dgVan.muc === 'QUARANTINE_REVIEW' && dgVan.lyDo.includes('LOAI_DU_KIEN:1'), JSON.stringify(dgVan));
  const dgLoTen = danhGiaTaiSan({ ...mauTot, tenChungEn: 'housing 8708.30', duKien: mauTot.duKien.slice(0, 3) }, van);
  can(dgLoTen.muc === 'QUARANTINE_REVIEW' && dgLoTen.lyDo.includes('LO_MA_HS_TEN_HANG'), JSON.stringify(dgLoTen));
  const dgItTruc = danhGiaTaiSan({ tenChungEn: 'valve', tenChungVi: 'van', duKien: [{ truong: 'cauTao', giaTri: 'van thép', nguyenVan: 'steel' }] });
  can(dgItTruc.muc === 'QUARANTINE_REVIEW' && dgItTruc.soTruc === 2, JSON.stringify(dgItTruc));
  const dgDongLoi = danhGiaTaiSan({ id: 'ERR:1', loi: 'timeout' });
  can(dgDongLoi.muc === 'QUARANTINE_REVIEW' && dgDongLoi.lyDo[0] === 'THIEU_BAN_GHI' && dgDongLoi.duKienSach === 0, JSON.stringify(dgDongLoi));
  can(danhGiaTaiSan(null).lyDo[0] === 'THIEU_BAN_GHI', 'null phải trả THIEU_BAN_GHI');

  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-ts-cli-'));
  const kqTep = path.join(tam, 'kq.jsonl');
  const vaoTep = path.join(tam, 'vao.jsonl');
  fs.writeFileSync(vaoTep, `${JSON.stringify({ id: 'C1', van })}\n`);
  fs.writeFileSync(kqTep, `${JSON.stringify({ id: 'C1', banGhi: { ...mauTot, duKien: mauTot.duKien.slice(0, 3) } })}\n`);
  const chay = (args) => new Promise((resolve) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/danh-gia-tai-san.mjs'), ...args], { env: process.env });
    let ra = ''; p.stdout.on('data', (c) => { ra += c; });
    p.on('close', (code) => resolve({ code, ra }));
  });
  const ok = await chay([`--ket-qua=${kqTep}`, `--vao=${vaoTep}`, '--json']);
  const j = JSON.parse(ok.ra);
  can(ok.code === 0 && j.tong === 1 && j.sanSang === 1 && j.cachLy === 0, JSON.stringify(ok));
  const saiVao = await chay([`--ket-qua=${kqTep}`, `--vao=${path.join(tam, 'khong-co.jsonl')}`]);
  can(saiVao.code === 2, `thiếu --vao phải thoát 2 (nhận ${saiVao.code})`);
  fs.rmSync(tam, { recursive: true, force: true });
});

await ca('doc-phan-quyet-2 E2E: Lượt A toàn dữ kiện ảo/lộ mã → bỏ qua Lượt B (0 lần gọi GPU B)', async () => {
  const van = 'RE: flat iron with an 80 ± 5 mL water tank and a 1,000-watt heating system.';
  let A = 0; let B = 0;
  const may = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const j = JSON.parse(body);
      const laA = j.messages[0].content === LOI_NHAC_A;
      if (laA) A += 1; else B += 1;
      const isBad = /CA-AO/.test(j.messages[1].content);
      const outA = isBad
        ? { tenChungEn: 'flat iron', tenChungVi: 'bàn là', duKien: [{ truong: 'khac', giaTri: 'mã 8516.40', nguyenVan: 'completely fabricated quote' }] }
        : { tenChungEn: 'flat iron', tenChungVi: 'bàn là', duKien: [{ truong: 'cauTao', giaTri: 'bình nước 80 mL', nguyenVan: 'an 80 ± 5 mL water tank' }] };
      const outB = { traLoi: [{ ma: '85164010', cauHoi: 'công nghiệp?', traLoi: 'khong', duKien: [1] }], maVN: '85164090', thieuDuKien: [], nhomDeNham: [] };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(laA ? outA : outB) } }] }));
    });
  });
  await new Promise((r) => may.listen(0, '127.0.0.1', r));
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'rrf-cong-a-'));
  const vao = path.join(tam, 'vao.jsonl'); const ra = path.join(tam, 'ra.jsonl');
  fs.writeFileSync(vao, [
    { id: 'CROSS:AO', nguon: 'CROSS', so: 'AO', hs6: '851640', van: `CA-AO ${van}` },
    { id: 'CROSS:THAT', nguon: 'CROSS', so: 'THAT', hs6: '851640', van },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');
  const code = await new Promise((res) => {
    const p = spawn(process.execPath, [path.join(GOC, 'phan-quyet/doc-phan-quyet-2.mjs'), `--vao=${vao}`], {
      env: { ...process.env, OZ_GPU_URL: `http://127.0.0.1:${may.address().port}`, OZ_GPU_MODEL: 'gia', OZ_GPU_KET_QUA: ra },
    });
    p.on('close', res);
  });
  may.close();
  const kq = docJsonl(ra);
  const ao = kq.find((x) => x.id === 'CROSS:AO');
  const that = kq.find((x) => x.id === 'CROSS:THAT');
  can(code === 0 && A === 2 && B === 1, `A=${A} B=${B} code=${code}`);
  can(ao?.banGhi?.maVN === '' && ao.banGhi.duKien.length === 0 && /nguyên văn/.test(ao.banGhi.thieuDuKien[0]), JSON.stringify(ao));
  can(that?.banGhi?.maVN === '85164090' && that.banGhi.duKien.length === 1, JSON.stringify(that));
  const th = tongHopTaiSan(kq);
  can(th.tong === 2 && th.sanSang === 1 && th.cachLy === 1, JSON.stringify(th));
  const dgAo = danhGiaTaiSan(ao);
  can(dgAo.muc === 'QUARANTINE_REVIEW' && dgAo.lyDo.includes('KHONG_DU_KIEN_SACH'), JSON.stringify(dgAo));
  fs.rmSync(tam, { recursive: true, force: true });
});

console.log(`test-rrf-bin48-va-cong-a: ${dat} passed, ${truot} failed`);
process.exit(truot ? 1 : 0);
