#!/usr/bin/env node
// Mức FTA của cột kế tiếp (năm 2027) → fta-2027.jsonl.gz cạnh biểu chính, cho lib/fta.js đọc khi cột năm 2026 đã qua.
// Nguồn: các sheet hiệp định đã trích (trich.mjs → <phiên bản>/sheet/, không commit). Chạy được không cần cài gói nào.
//   node scripts/bieu-thue/muc-2027.mjs [--bieu=data/bieu-thue/2026.04.05] [--sheet=<bieu>/sheet] [--ra=<bieu>/fta-2027.jsonl.gz]
//
// Với từng hiệp định: dựng lại ô năm 2026 từ sheet rồi so với biểu chính. Trùng thì cách chọn cột và cách ghép là đúng, ô năm 2027 dựng bằng
// chính cách đó. Mã nào không trùng, hoặc sheet thiếu mức 2027, thì ghi vào `maLech` và KHÔNG đưa mức: lib/fta.js vẫn nhắc cần tra.
// Tệp ra: dòng đầu {phienBan, nguon, hiepDinh: {khoá: {sheet, cot, tu, den, maLech}}}, mỗi dòng sau {ma, thue: {khoá: ô}}, chỉ các ô KHÁC năm 2026.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BIEU = arg('bieu', 'data/bieu-thue/2026.04.05');
const SHEET = arg('sheet', join(BIEU, 'sheet'));
const RA = arg('ra', join(BIEU, 'fta-2027.jsonl.gz'));

// khoá trong biểu chính → sheet, cột đang giữ, cột kế tiếp, áp từ, áp đến. Mốc AIFTA theo 122/2022/NĐ-CP, AJCEP theo 120/2022/NĐ-CP, VJEPA theo tiêu đề cột.
// ACFTA, AKFTA, AANZFTA một mức cho cả giai đoạn nên không có ở đây.
const NAM = ['2027-01-01', '2027-12-31'];
const HIEP_DINH = {
  atiga: ['AT', 'atiga@2026', 'atiga@2027', ...NAM],
  ajcep: ['AJ', 'ajcep@4/1/26', 'ajcep@4/1/27', '2027-04-01', '2028-03-31'],
  vjepa: ['VJ', 'vjepa@1/4/2026 - 31/3/2027', 'vjepa@1/4/2027 - 31/3/2028', '2027-04-01', '2028-03-31'],
  aifta: ['AI', 'aifta@01/01/2026', 'aifta@01/01/2027', ...NAM],
  vkfta: ['VK', 'vkfta@2026', 'vkfta@2027', ...NAM],
  vcfta: ['VC', 'vcfta@2026', 'vcfta@2027', ...NAM],
  vn_eaeu: ['EAV', 'vn_eaeu@2026', 'vn_eaeu@2027', ...NAM],
  evfta: ['EV-NK', 'evfta@2026', 'evfta@2027', ...NAM],
  ukvfta: ['UKV', 'ukvfta@2026', 'ukvfta@2027', ...NAM],
  // [các nước khác, Mê-hi-cô]: khoản 5, 6, 6a - 6d Điều 5 của 115/2022/NĐ-CP (đã sửa ở 68/2023, 13/2025/NĐ-CP)
  cptpp: ['CPTPP', ['cptpp@(VI)', 'cptpp@(V)'], ['cptpp@(VII)', 'cptpp@(VI)'], ...NAM],
  ...Object.fromEntries('ABCDEF'.split('').map((x) => [`rcep@${x}`, [x === 'A' ? 'RCEPT-A' : x, 'rcep@2026', 'rcep@2027', ...NAM]])),
};

const doc = (p) => zlib.gunzipSync(fs.readFileSync(p)).toString('utf8');
const dong = (s) => s.split('\n').filter(Boolean).map((l) => JSON.parse(l));

/** Ô của một mã 8 số ở một cột: mức ghi ngay dòng 8 số, không có thì ghép mức các dòng 10 số theo thứ tự ("0/5"). null khi sheet không có mức. */
function o(nhom, cot) {
  const lay = (r) => String(r.thue?.[cot] ?? '').trim();
  const con = nhom.con.map(lay);
  return lay(nhom.goc) || (con.length && con.every(Boolean) ? con.join('/') : null);
}
function oTheoCot(nhom, cot) {
  if (!Array.isArray(cot)) return o(nhom, cot);
  const [chung, mex] = cot.map((c) => o(nhom, c));
  return chung === null || mex === null ? null : chung === mex ? chung : `${chung}; M: ${mex}`;
}

const tongKet = JSON.parse(fs.readFileSync(join(BIEU, 'tong-ket.json'), 'utf8'));
const chinh = new Map();
for (const j of dong(doc(join(BIEU, 'bieu-chinh.jsonl.gz')))) if (String(j.ma || '').length === 8) chinh.set(String(j.ma), j.thue || {});

const so = (s) => (/^\d+(?:[.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : null);
const tachMuc = (s) => s.split(/; M: |\//).map(so);
const dau = { phienBan: tongKet.phienBan, nguon: { tep: tongKet.tep, sha256: tongKet.sha256, sheet: {} }, hiepDinh: {} };
const khac = new Map();
const bang = [];
for (const [k, [sheet, cotNay, cotSau, tu, den]] of Object.entries(HIEP_DINH)) {
  const chu = doc(join(SHEET, `${sheet}.jsonl.gz`));
  const ds = dong(chu);
  const can = tongKet.sheets.find((s) => s.ten === sheet)?.dongMa;
  if (ds.length !== can) throw new Error(`Sheet ${sheet}: ${ds.length} dòng mã, tong-ket.json ghi ${can}. Trích lại sheet trước khi chạy.`);
  dau.nguon.sheet[sheet] = createHash('sha256').update(chu).digest('hex');

  const nhom = new Map();
  for (const r of ds) {
    const ma = String(r.maChuan);
    if (ma.length === 8) nhom.set(ma, { goc: r, con: [] });
    else if (ma.length === 10) nhom.get(ma.slice(0, 8))?.con.push(r);
  }
  const d = { trung: 0, thap: 0, cao: 0, mat: 0, them: 0, nhieuMuc: 0 };
  const maLech = [];
  const viDu = [];
  const tang = []; // mức tăng ngược lộ trình: vẫn đưa đúng chữ của biểu, in ra để người đối chiếu nghị định
  for (const [ma, thue] of chinh) {
    const giu = String(thue[k] ?? '').trim() || null;
    const n = nhom.get(ma);
    const nay = n ? oTheoCot(n, cotNay) : null;
    const sau = n ? oTheoCot(n, cotSau) : null;
    if (giu === null && nay === null) continue;
    if (giu !== nay || sau === null) { maLech.push(ma); if (viDu.length < 5) viDu.push(`${ma} biểu "${giu}" sheet "${nay}" sau "${sau}"`); continue; }
    d.trung += 1;
    if (sau === nay) continue;
    if (tachMuc(sau).some((x, i) => x !== null && x > (tachMuc(nay)[i] ?? Infinity))) tang.push(`${ma} ${nay} → ${sau}`);
    khac.set(ma, { ...khac.get(ma), [k]: sau });
    // Đếm theo mức của các nước khác Mê-hi-cô (vế trước dấu chấm phẩy)
    const [a, b] = [nay, sau].map((s) => s.split(';')[0]);
    if (a === b) d.nhieuMuc += 1;
    else if (a === '*') d.them += 1;
    else if (b === '*') d.mat += 1;
    else if (so(a) === null || so(b) === null) d.nhieuMuc += 1;
    else d[so(b) < so(a) ? 'thap' : 'cao'] += 1;
  }
  dau.hiepDinh[k] = { sheet, cot: cotSau, tu, den, maLech };
  bang.push({ hiepDinh: k, tu, oTrung: d.trung, oLech: maLech.length, thapHon: d.thap, caoHon: d.cao, mat: d.mat, coThem: d.them, khacNhieuMuc: d.nhieuMuc });
  if (viDu.length) console.log(`LỆCH ${k}: ${viDu.join(' | ')}`);
  if (tang.length) console.log(`TĂNG ${k}: ${tang.join(' | ')}`);
}
const ma = [...khac.keys()].sort();
const ra = zlib.gzipSync([JSON.stringify(dau), ...ma.map((m) => JSON.stringify({ ma: m, thue: khac.get(m) }))].join('\n') + '\n', { level: 9 });
fs.writeFileSync(RA, ra);
console.table(bang);
console.log(`${RA}: ${ma.length} mã có ô khác, ${ra.length} byte, sha256 ${createHash('sha256').update(ra).digest('hex')}`);
