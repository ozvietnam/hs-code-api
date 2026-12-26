#!/usr/bin/env node
// scripts/luat-goc/cau.mjs — tách mọi nút luật (data/luat-goc/*.jsonl) thành CÂU, tất định. Ghép lại phải ra đúng nguyên văn từng ký tự.
//   node scripts/luat-goc/cau.mjs [kho…]      ghi data/luat-goc/cau/<kho>.jsonl: {id: "<id nút>#<n>", tu, den}  (vị trí trong nguyenVan)
//   node scripts/luat-goc/cau.mjs --kiem      chỉ kiểm: tệp câu khớp kho, ghép lại = nguyên văn, kho khớp bản kê
// Bản kê (data/luat-goc/ban-ke.json): số dòng, số id, vân tay của từng tệp luật gốc mà lib/ đọc. Mất, sửa, thêm hay đổi chỗ một dòng thì --kiem đỏ và nêu id;
// đổi có chủ ý thì chạy lại lệnh ghi ở trên, người soát thấy số dòng đổi trong diff. Không kê cau/ (--kiem dựng lại và so), tom-tat/, doi-chieu-tt31/, bat-buoc.json (lib/ không đọc).
// Chữ của câu KHÔNG chép lại: đọc bằng nguyenVan.slice(tu, den). Một nguồn duy nhất.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GOC = fileURLToPath(new URL('../../data/luat-goc/', import.meta.url));
// Chữ viết tắt và số có dấu chấm không phải hết câu: "v.v.", "nhóm 73.17", "1.000 g", "(sp.)", "tr.", "C.I.".
const TAT = /(?:^|[\s(])(?:v\.v|vv|tr|sp|spp|var|subsp|cf|etc|No|St|Dr|[A-ZĐ])$/u;
const DAU_MUC = /^\s*(?:\((?:[a-zđ]|ij|[ivxlc]+|[A-Z]|\d{1,2})\)|\d{1,2}\s*[.)]\s*-?|[-–•*])\s+/u;

/** @returns {Array<[number, number]>} các đoạn phủ kín [0, v.length) */
export function tachCau(v) {
  const cat = new Set();
  for (let i = 0; i < v.length; i += 1) {
    const c = v[i];
    if (c === '\n') {
      // xuống dòng trước một mục đánh số / gạch đầu dòng, hoặc dòng trống: hết câu
      const sau = v.slice(i + 1);
      if (/^\s*\n/.test(sau) || DAU_MUC.test(sau)) cat.add(i + 1);
      continue;
    }
    if (c === ';') { if (/^\s/.test(v.slice(i + 1))) cat.add(i + 1); continue; }
    if (c !== '.' && c !== '?' && c !== '!') continue;
    const truoc = v.slice(Math.max(0, i - 12), i); const sau = v.slice(i + 1);
    if (c === '.' && (/\d$/.test(truoc) && /^\d/.test(sau))) continue; //           73.17 · 1.000
    if (c === '.' && TAT.test(truoc)) continue;
    if (c === '.' && /(?:^|\n)\s*\d{1,2}$/.test(v.slice(0, i))) continue; //          "1." đầu khoản
    if (/^\s+\(/.test(sau) && !DAU_MUC.test(sau)) continue; //                     ". (nhóm 96.04)." là đuôi của câu trước
    if (/^["”’»)\]]*\s+["“(‘«]?[\p{Lu}\d(–-]/u.test(sau)) { const m = /^["”’»)\]]*/.exec(sau)[0].length; cat.add(i + 1 + m); }
  }
  // gộp khoảng trắng vào câu trước; bỏ câu chỉ có khoảng trắng
  const moc = [...cat].sort((a, b) => a - b); const ra = []; let tu = 0;
  for (const m of [...moc, v.length]) {
    let den = m; while (den < v.length && /\s/.test(v[den])) den += 1;
    if (den <= tu) continue;
    if (!v.slice(tu, den).trim() && ra.length) ra[ra.length - 1][1] = den; else ra.push([tu, den]);
    tu = den;
  }
  return ra;
}

const HET_HAI_CHAM = /:\s*$/u;
/**
 * Câu kèm `dan`: id câu DẪN ("Nhóm này không bao gồm:") của mục liệt kê. Mục "(a) Vải dệt…" đứng một mình thì không biết là gồm hay loại.
 * Nút có cha: câu dẫn là câu cuối của cha nếu kết bằng dấu hai chấm (chỉ cho mục; đoạn văn thường không thừa kế: "Mặt khác, nhóm này bao gồm…").
 * Nút đoạn (…:ct:n, …:kq:n) không ghi cha: câu dẫn có thể nằm ở đoạn trước cùng nhóm.
 */
export function tachKho(dong) {
  const ra = []; const cuoi = new Map(); const danNhom = new Map();
  for (const l of dong) {
    const x = JSON.parse(l); const v = x.nguyenVan;
    const doan = x.loai === 'TEN' ? [[0, v.length]] : tachCau(v);
    const nhom = /^(.*:(?:ct|kq)):\d+$/.exec(x.id)?.[1] || null;
    const cuaCha = x.cha && cuoi.get(x.cha)?.haiCham ? cuoi.get(x.cha).id : null;
    let dan = x.cha || !nhom ? cuaCha : danNhom.get(nhom) || null; //   kho đã ghi cha thì theo cha, không đoán theo thứ tự đoạn
    doan.forEach(([tu, den], i) => {
      const c = v.slice(tu, den); const id = `${x.id}#${i + 1}`; const laMuc = DAU_MUC.test(c) || (i === 0 && !!x.so && !!x.cha); const dauDoan = i === 0 || /\n\s*$/.test(v.slice(0, tu));
      if (!laMuc && dauDoan && (nhom || i > 0)) dan = null; //   đoạn văn mới, không phải mục: hết phạm vi câu dẫn
      const haiCham = HET_HAI_CHAM.test(c);
      ra.push({ id, tu, den, ...(dan ? { dan } : {}) });
      if (haiCham) dan = id;
      cuoi.set(x.id, { id, haiCham });
    });
    if (nhom) danNhom.set(nhom, x.cha ? null : dan);
  }
  return ra;
}

/** Lỗi: thiếu nút, hở / chồng đoạn. Rỗng = đạt. */
export function kiemCau(dongKho, dongCau) {
  const loi = []; const nut = new Map(dongKho.map((l) => { const x = JSON.parse(l); return [x.id, x.nguyenVan]; })); const theo = new Map();
  for (const l of dongCau) { const c = JSON.parse(l); const k = c.id.slice(0, c.id.lastIndexOf('#')); if (!theo.has(k)) theo.set(k, []); theo.get(k).push(c); }
  for (const [id, v] of nut) {
    const ds = theo.get(id); if (!ds) { loi.push(`${id}: chưa tách`); continue; }
    let p = 0; for (const c of ds) { if (c.tu !== p) loi.push(`${c.id}: hở/chồng ở ${p}`); p = c.den; }
    if (p !== v.length) loi.push(`${id}: thiếu đuôi`);
  }
  for (const k of theo.keys()) if (!nut.has(k)) loi.push(`${k}: câu không có nút`);
  return loi;
}

const bam = (chu) => crypto.createHash('sha256').update(chu).digest('hex').slice(0, 16);
/** Các bản ghi của một tệp: .jsonl thì mỗi dòng một bản, .json thì mỗi mục trong mảng một bản. */
const banGhi = (tep, chu) => chu.split(tep.endsWith('.json') ? /\},\s*(?=\{)/ : '\n').filter((x) => x.trim());
const tenGhi = (l) => {
  const id = /"(?:id|idCau)": ?"([^"]+)"/.exec(l)?.[1]; const canh = /^[^{]*\{"(?:tu|cu)":"([^"]+)".*?"(?:den|moi)":"([^"]+)"/.exec(l);
  return id || (canh ? `${canh[1]} → ${canh[2]}` : l.trim().slice(0, 60));
};
export const keTep = (tep, chu) => { const ds = banGhi(tep, chu); return { dong: ds.length, id: new Set(ds.map(tenGhi)).size, bam: bam(chu) }; };
/** Tệp khác bản kê ở đâu; null = khớp. `layCu()`: chữ của tệp lúc lập bản kê, null khi không lấy được (thì chỉ nêu được số dòng). */
export function soBanKe(tep, ke, chu, layCu = () => null) {
  if (chu == null) return `${tep}: mất cả tệp, bản kê có ${ke.dong} dòng`;
  const nay = keTep(tep, chu); if (!ke) return `${tep}: chưa có trong bản kê (${nay.dong} dòng)`;
  if (nay.bam === ke.bam) return null;
  const them = nay.dong - ke.dong; const dau = `${tep}: ${them ? `${them < 0 ? 'mất' : 'thêm'} ${Math.abs(them)} dòng (${ke.dong} thành ${nay.dong})` : `đủ ${nay.dong} dòng nhưng nội dung đã đổi`}`;
  const cu = layCu(); if (cu == null) return `${dau}; muốn biết id thì chạy ở máy có bản cũ trong git`;
  const [truoc, sau] = [cu, chu].map((c) => banGhi(tep, c)); const [A, B] = [new Set(truoc), new Set(sau)];
  const mat = truoc.filter((x) => !B.has(x)).map(tenGhi); const moi = sau.filter((x) => !A.has(x)).map(tenGhi);
  const phan = [['sửa', mat.filter((x) => moi.includes(x))], ['mất', mat.filter((x) => !moi.includes(x))], ['thêm', moi.filter((x) => !mat.includes(x))]].filter(([, ds]) => ds.length);
  return `${dau}; ${phan.map(([t, ds]) => `${t} ${ds.slice(0, 5).join(', ')}${ds.length > 5 ? ` và ${ds.length - 5} id khác` : ''}`).join('; ') || (them ? 'dòng trùng y hệt dòng có sẵn' : 'chỉ đổi thứ tự dòng')}`;
}
/** Chữ của tệp đúng với vân tay trong bản kê, tìm ở commit hiện tại, main, commit trước. */
function chuTrongGit(tep, vanTay) {
  for (const r of ['HEAD', 'origin/main', 'HEAD^1']) {
    try { const c = execFileSync('git', ['show', `${r}:data/luat-goc/${tep}`], { cwd: GOC, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); if (bam(c) === vanTay) return c; } catch { /* máy này không có commit ấy */ }
  }
  return null;
}
/** So kho với bản kê, in chỗ lệch; không phải --kiem thì ghi lại bản kê. Trả số tệp lệch. */
function banKe(chiKiem) {
  const tepKe = path.join(GOC, 'ban-ke.json'); const ke = fs.existsSync(tepKe) ? JSON.parse(fs.readFileSync(tepKe, 'utf8')) : {};
  const ds = ['.', 'nghia-canh'].flatMap((d) => fs.readdirSync(path.join(GOC, d)).filter((f) => /\.jsonl?$/.test(f) && !['ban-ke.json', 'bat-buoc.json'].includes(f)).map((f) => path.posix.join(d, f))).sort();
  const chu = Object.fromEntries(ds.map((f) => [f, fs.readFileSync(path.join(GOC, f), 'utf8')]));
  const lech = [...new Set([...ds, ...Object.keys(ke)])].map((f) => soBanKe(f, ke[f], chu[f], () => chuTrongGit(f, ke[f].bam))).filter(Boolean);
  if (!chiKiem) fs.writeFileSync(tepKe, `{\n${ds.map((f) => `  ${JSON.stringify(f)}: ${JSON.stringify(keTep(f, chu[f]))}`).join(',\n')}\n}\n`);
  console.log(chiKiem ? `${lech.length ? 'FAIL' : 'PASS'} bản kê: ${ds.length} tệp, ${lech.length} tệp khác bản kê` : `Đã ghi bản kê ${ds.length} tệp, ${lech.length} tệp đổi`); for (const l of lech) console.log(`  ${chiKiem ? '✗' : '·'} ${l}`);
  if (chiKiem && lech.length) console.log('  Đổi có chủ ý thì chạy: node scripts/luat-goc/cau.mjs, rồi commit cả data/luat-goc/ban-ke.json và data/luat-goc/cau/.');
  return lech.length;
}

function main() {
  const doi = process.argv.slice(2); const chiKiem = doi.includes('--kiem');
  const tatCa = fs.readdirSync(GOC).filter((f) => f.endsWith('.jsonl') && f !== 'vai-tro-cau.jsonl').map((f) => f.slice(0, -6)); const kho = doi.filter((x) => !x.startsWith('--')); let hong = chiKiem ? banKe(true) : 0;
  fs.mkdirSync(path.join(GOC, 'cau'), { recursive: true });
  for (const k of kho.length ? kho : tatCa) {
    const d = fs.readFileSync(path.join(GOC, `${k}.jsonl`), 'utf8').split('\n').filter((x) => x.trim()); const f = path.join(GOC, 'cau', `${k}.jsonl`);
    const dung = `${tachKho(d).map((c) => JSON.stringify(c)).join('\n')}\n`; if (!chiKiem) fs.writeFileSync(f, dung);
    const co = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; const loi = co == null ? ['chưa có tệp câu'] : kiemCau(d, co.split('\n').filter((x) => x.trim()));
    if (!loi.length && co !== dung) loi.push(`cau/${k}.jsonl khác bản dựng lại từ kho (xem dòng bản kê ở đầu)`);
    console.log(`${loi.length ? 'FAIL' : 'PASS'} ${k}: ${d.length} nút, ${loi.length} lỗi`); for (const l of loi.slice(0, 10)) console.log(`  ✗ ${l}`); hong += loi.length ? 1 : 0;
  }
  if (!chiKiem) banKe(false);
  process.exit(hong ? 1 : 0);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
