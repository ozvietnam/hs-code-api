#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Bộ kiểm cho scripts/do-co-giu-loai-tru.mjs. Mô hình giả, không mạng, không LLM thật.
 *   - Bộ ca trong scripts/ca-do khớp bảng của docs/van-hanh/bo-ca-do-co-giu-loai-tru.md.
 *   - Lịch chạy đủ 78 lượt, hai trạng thái đi liền nhau và luân phiên bên chạy trước.
 *   - Đi qua hàm xử lý thật của api/classify.js: cờ đổi đúng chữ gói gửi mô hình, số đo ghi đúng, không ghi tệp nào.
 *   - Lượt quá giờ phải đợi động cơ dừng hẳn. Tổng kết không coi "chưa đủ lượt" là "không hỏng".
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { GOC, doc, boKiem } from './lib-luat.mjs';
import { docCa, lichChay, khoaLuot, gheMay, motLuot, tongKet, inTongKet, TEN_CO } from './do-co-giu-loai-tru.mjs';

const { kiem, xong } = boKiem('test-do-co-giu-loai-tru');
const require = createRequire(import.meta.url);
const TEP_CA = path.join(GOC, 'scripts/ca-do/co-giu-loai-tru-13.jsonl');

const ca = docCa(TEP_CA);
const tl = doc('docs/van-hanh/bo-ca-do-co-giu-loai-tru.md');
kiem('bộ ca: đủ 13 ca, tên hàng và nhãn khớp nguyên văn bảng trong tài liệu', ca.length === 13 && ca.every((c) => tl.includes(`| \`${c.maCa}\` | ${c.tenHang} | \`${c.maDung}\` |`)));
kiem('bộ ca: không còn nhãn chờ soát; hai nhãn suy từ luật có người và ngày xác nhận', !ca.some((c) => c.nhanSuyTuLuat)
  && ca.filter((c) => c.nguoiSoatNhan && /^\d{4}-\d{2}-\d{2}$/.test(c.ngaySoatNhan)).map((c) => c.maCa).join() === 'BP-06,NG-03');

const lich = lichChay(ca, 3);
const khoaLich = lich.map((v) => khoaLuot({ maCa: v.ca.maCa, trangThai: v.trangThai, luot: v.luot }));
kiem('lịch: 78 lượt không trùng', lich.length === 78 && new Set(khoaLich).size === 78);
kiem('lịch: hai trạng thái của một ca đi liền nhau, bên chạy trước chia gần đều', lich.every((v, i) => i % 2 === 1 || (lich[i + 1].ca === v.ca && lich[i + 1].trangThai !== v.trangThai))
  && Math.abs(lich.filter((v, i) => i % 2 === 0 && v.trangThai === 'TAT').length - 19.5) <= 1);

// ---------- Hàm xử lý thật, mô hình giả ----------
const KHOA = 'khoa-gia-khong-dung-that';
Object.assign(process.env, { HS_SERVICE_TOKENS: `cong-oz:${KHOA}`, HS_CLASSIFY_ENGINE: 'loop', HS_SO_TAY: 'full', HS_HO_SO: 'off', MIC_OFF: '1', HS_ACCESS_LOG: '0' });
globalThis.fetch = async () => { throw new Error('test: không được gọi mạng'); };
const loiGoc = console.error; console.error = () => {}; console.warn = () => {};
const R1 = { product: { nameVi: 'giá đỡ so kế', nameEn: 'comparator stand', purpose: 'đỡ so kế có mặt số', mechanism: 'không áp dụng', material: 'không rõ', form: 'bộ phận', evidence: {} },
  hypotheses: [{ chapter: '90', heading4: '9031', subheading6: '903190', why: 'bộ phận của máy đo nhóm 90.31', confidence: 70 }], verify: { searchVi: ['giá đỡ so kế'], codes8: ['90319090'], micQuery: null, unknowns: [] } };
const R2 = { decision: 'CHOT', hs: '90319090', confidence: 80, reason: 'bộ phận của máy đo nhóm 90.31', gir: 'GIR 1', basis: [{ stream: 'SAN_PHAM', claim: 'giá đỡ so kế', evidence: 'Giá đỡ chuyên dùng cho so kế có mặt số' }], conditions: [], alternatives: [], questions: [] };
const goiGui = [];
require('../lib/llm-tier.js').callLLMJson = async (system, user) => {
  const v1 = String(system).startsWith('VÒNG 1');
  if (!v1) goiGui.push({ co: process.env[TEN_CO], user });
  return { json: JSON.parse(JSON.stringify(v1 ? R1 : R2)), provider: 'stub', model: 'stub' };
};
const may = gheMay({ gates: require('../lib/so-tay-gates.js'), dongCo: require('../lib/classify.js') });
const handler = require('../api/classify.js');
const bp04 = ca.find((c) => c.maCa === 'BP-04');
const tat = await motLuot({ handler, may, khoa: KHOA, viec: { ca: bp04, trangThai: 'TAT', luot: 1 } });
const bat = await motLuot({ handler, may, khoa: KHOA, viec: { ca: bp04, trangThai: 'BAT', luot: 1 } });
const tat2 = await motLuot({ handler, may, khoa: KHOA, viec: { ca: bp04, trangThai: 'TAT', luot: 2 } });
kiem('lượt thật: ra kết quả không lỗi, nêu mô hình đã trả lời', !tat.loi && !bat.loi && tat.moHinh.length > 0, JSON.stringify(tat).slice(0, 400));
kiem('lượt thật: nhóm 9031 có trong gói và đo được cỡ gói', tat.nhomDungTrongGoi && bat.nhomDungTrongGoi && tat.kyTuGoi > 0 && bat.kyTuGoi > 0);
const goiTat = goiGui.find((g) => g.co === 'off'); const goiBat = goiGui.find((g) => g.co === 'on');
kiem('cờ: chữ gói gửi mô hình khác nhau giữa tắt và bật, và công cụ ghi đúng là có đổi', Boolean(goiTat && goiBat) && goiTat.user !== goiBat.user && tat.coDoiChuGoi && bat.coDoiChuGoi);
kiem('cờ: quay về tắt thì cỡ gói như lượt tắt đầu', tat2.kyTuGoi === tat.kyTuGoi && process.env[TEN_CO] === 'off');
kiem('không ghi tệp nào vào thư mục dữ liệu', fs.readdirSync(process.env.HS_DATA_DIR).length === 0, fs.readdirSync(process.env.HS_DATA_DIR).join());
kiem('kết quả không chứa khoá', !JSON.stringify([tat, bat]).includes(KHOA));

// ---------- Lượt quá giờ: phải đợi động cơ dừng hẳn ----------
{
  let xongNgam = false;
  const dongCo = { classify: () => new Promise((r) => { setTimeout(() => { xongNgam = true; r({ engine: {} }); }, 60); }) };
  const m2 = gheMay({ gates: { soTayBlock: () => null }, dongCo });
  const r = await motLuot({ handler: async (q, s) => { dongCo.classify(); s.status(503).json({ trangThai: 'QUA_GIO' }); }, may: m2, khoa: KHOA, viec: { ca: bp04, trangThai: 'BAT', luot: 1 } });
  kiem('quá giờ: ghi là lỗi, và chỉ trả sau khi động cơ chạy ngầm đã dừng', /QUA_GIO/.test(r.loi) && r.dung === null && xongNgam);
}

// ---------- Tổng kết ----------
const dong = (maCa, trangThai, kq) => kq.map((d, i) => ({ maCa, loai: maCa.slice(0, 2), nhomDung: '8517', trangThai, luot: i + 1, maRa: d === null ? null : d ? '85177921' : '84799030', dung: d === 'loi' ? null : d, loi: d === 'loi' ? 'x' : null, nhomTrongGoi: [], moHinh: ['m'], coDoiChuGoi: true }));
const kl = (t, b, ma = 'BP-01') => { const k = tongKet([...dong(ma, 'TAT', t), ...dong(ma, 'BAT', b)]); return [k.ca[0].ketLuan, ma.startsWith('NG') ? k.dieuKien1 : k.dieuKien2].join(); };
const D = true; const S = false;
kiem('tổng kết: đúng thành sai là HONG', kl([D, D, D], [S, S, D]) === 'HONG,KHONG_DAT' && kl([D, D, S], [S, S, S], 'NG-01') === 'HONG,KHONG_DAT');
kiem('tổng kết: đúng thành không ra mã thì cần người xem, không tự kết luận', kl([D, D, D], [null, null, D]) === 'MAT_MA,CAN_NGUOI_XEM');
kiem('tổng kết: sai thành đúng là TOT_LEN; giữ nguyên là KHONG_DOI', kl([S, S, S], [D, D, S]) === 'TOT_LEN,DAT' && kl([D, D, D], [D, D, S]) === 'KHONG_DOI,DAT');
kiem('tổng kết: thiếu lượt hợp lệ là CHUA_DU, không phải đạt', kl([D, D, D], [D, D, 'loi']) === 'CHUA_DU,CHUA_DU' && kl([D, D, D], [D, D]) === 'CHUA_DU,CHUA_DU');
kiem('tổng kết: không có ca nào thì chưa đủ', tongKet([]).dieuKien1 === 'CHUA_DU' && inTongKet(tongKet([])).includes('CHUA_DU'));

// ---------- Dòng lệnh ----------
console.error = loiGoc;
const chay = (args, env) => spawnSync(process.execPath, [path.join(GOC, 'scripts/do-co-giu-loai-tru.mjs'), ...args], { cwd: GOC, encoding: 'utf8', env: { PATH: process.env.PATH, HS_DATA_DIR: process.env.HS_DATA_DIR, MIC_OFF: '1', ...env } });
const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'co-giu-')); const ra = path.join(tam, 'ra.jsonl');
const du = { HS_SERVICE_TOKENS: `cong-oz:${KHOA}`, HS_CLASSIFY_ENGINE: 'loop', HS_SO_TAY: 'full' };
kiem('dòng lệnh: thiếu --ra, thiếu khoá, hoặc sai chế độ sổ tay thì thoát mã 2, không chạy lượt nào',
  chay([], du).status === 2 && chay([`--ra=${ra}`], {}).status === 2 && chay([`--ra=${ra}`], { ...du, HS_SO_TAY: 'gates' }).status === 2 && !fs.existsSync(ra));
const dung5 = chay([`--ra=${ra}`, '--gian=0'], du);
kiem('dòng lệnh: không mô hình nào trả lời thì dừng sau 5 lượt lỗi, mã thoát 3', dung5.status === 3 && fs.readFileSync(ra, 'utf8').trim().split('\n').length === 5, `${dung5.status}`);
kiem('dòng lệnh: tệp kết quả đã có mà không có --tiep thì không đè', chay([`--ra=${ra}`], du).status === 2);
kiem('dòng lệnh: --chi-tong-ket chạy được không cần khoá, không in khoá', (() => { const r = chay([`--ra=${ra}`, '--chi-tong-ket'], {}); return r.status === 0 && r.stdout.includes('CHUA_DU'); })() && !`${dung5.stdout}${dung5.stderr}`.includes(KHOA));
fs.rmSync(tam, { recursive: true, force: true });
xong();
