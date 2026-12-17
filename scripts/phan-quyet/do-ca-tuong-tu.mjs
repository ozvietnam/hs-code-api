#!/usr/bin/env node
// Đo tín hiệu "ca tương tự" (lib/tri-thuc/ca-tuong-tu.js, kho EBTI) trên hai bộ đề độc lập:
//   --bo=cross : phán quyết CROSS của Hải quan Mỹ; câu hỏi = tên hàng tiếng Anh trong tiêu đề; đáp án = 4 số đầu mã HTS (bỏ Ch.99).
//   --cau=ten (mặc định) chỉ tên hàng; --cau=mota (cross: đoạn mô tả hàng đã bỏ câu nhắc mã/phân loại), --cau=day (vn: tên + toàn bộ mô tả).
//   --bo=vn    : thông báo phân loại của Hải quan Việt Nam (bộ thu-sach-hai-phan của do-hoi-thoai.mjs, data/precedents.json);
//                câu hỏi = phần tên hàng TIẾNG VIỆT đứng trước mô tả; đáp án = 4 số đầu mã đúng.
// Kiểu tìm: --kieu=tu (BM25 tiếng Anh), nghia (vector e5-small, cần --nghia=<tiền tố tệp vector>), lai (cộng hai phiếu).
// Chấm: nhóm 4 số đứng đầu phiếu đúng (top-1), trong 3 nhóm đầu (top-3), và độ chính xác khi phiếu đầu chiếm từ 0,6 (tự tin).
// Dùng: node scripts/phan-quyet/do-ca-tuong-tu.mjs --bo=cross --de=<cross-de.jsonl> [--kieu=tu] [--k=20] [--lap-tu-khoa=2]
//       node scripts/phan-quyet/do-ca-tuong-tu.mjs --bo=vn --kieu=nghia --nghia=<tiền tố> [--uu-tien=<uu-tien-hs6.json>] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { timCaTuongTu, gopPhieu, nhungCau, timTheoNghia } = require('../../lib/tri-thuc/ca-tuong-tu.js');

/** Tên hàng từ tiêu đề phán quyết CROSS. */
export function cauTuTieuDe(s) {
  return String(s || '')
    .replace(/^\s*RE:\s*/i, '')
    .replace(/^\s*(the\s+)?(tariff\s+)?classification(,?\s+country of origin marking)?(\s+and\s+[a-z\s]+)?\s+of\s+/i, '')
    .replace(/\s+from\s+[A-Z][\w\s,.'()-]*$/u, '')
    .replace(/[.;]\s*$/, '')
    .trim();
}
export const ma4 = (hts) => String(hts || '').replace(/\D/g, '').slice(0, 4);

/** Phiếu theo nghĩa: trọng số mũ theo khoảng cách tới ca gần nhất (cosine của e5 dồn sát nhau). */
export function phieuNghia(dsCa, nhiet = 0.02) {
  if (!dsCa.length) return [];
  const dau = dsCa[0].diem;
  return gopPhieu(dsCa.map((c) => ({ ...c, diem: Math.exp((c.diem - dau) / nhiet) })));
}
/** Cộng hai bảng phiếu theo tỷ lệ. */
export function congPhieu(a, b) {
  const m = new Map();
  for (const p of [...a, ...b]) m.set(p.ma, (m.get(p.ma) || 0) + p.tyLe);
  const tong = [...m.values()].reduce((x, y) => x + y, 0) || 1;
  return [...m].map(([ma, v]) => ({ ma, tyLe: Math.round((v / tong) * 1000) / 1000 })).sort((x, y) => y.tyLe - x.tyLe || x.ma.localeCompare(y.ma));
}

export function napDe(bo, tepDe, cauHoi = 'ten') {
  if (bo === 'cross') {
    return fs.readFileSync(tepDe, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      .map((d) => ({ id: d.so, cau: cauHoi === 'mota' && d.mota ? d.mota : cauTuTieuDe(d.subject), dapAn: [...new Set((d.hts || []).map(ma4).filter((m) => m.length === 4 && !m.startsWith('99')))] }))
      .filter((d) => d.cau && d.dapAn.length);
  }
  throw new Error(`bộ đề lạ: ${bo}`);
}

export async function cham(de, { kieu = 'tu', k = 20, lapTuKhoa = 2, tienTo = null, nguong = 0.6, uuTien = null } = {}) {
  const tk = { tong: 0, top1: 0, top3: 0, top5: 0, tuTin: 0, tuTinDung: 0, rong: 0 };
  const theoBac = {};
  for (const d of de) {
    const dapAn = new Set(d.dapAn);
    tk.tong += 1;
    let phieu = [];
    const pTu = kieu !== 'nghia' ? gopPhieu(timCaTuongTu(d.cau, { k, lapTuKhoa })) : [];
    const pNghia = kieu !== 'tu' ? phieuNghia(timTheoNghia(await nhungCau(d.cau), { k, tienTo })) : [];
    phieu = kieu === 'tu' ? pTu : kieu === 'nghia' ? pNghia : congPhieu(pTu, pNghia);
    const bac = uuTien ? (uuTien.get(d.dapAn[0]) || 'ngoai') : null;
    if (bac) { theoBac[bac] ||= { tong: 0, top1: 0 }; theoBac[bac].tong += 1; }
    if (!phieu.length) { tk.rong += 1; continue; }
    const dung1 = dapAn.has(phieu[0].ma);
    if (dung1) { tk.top1 += 1; if (bac) theoBac[bac].top1 += 1; }
    if (phieu.slice(0, 3).some((p) => dapAn.has(p.ma))) tk.top3 += 1;
    if (phieu.slice(0, 5).some((p) => dapAn.has(p.ma))) tk.top5 += 1;
    if (phieu[0].tyLe >= nguong) { tk.tuTin += 1; if (dung1) tk.tuTinDung += 1; }
  }
  return { ...tk, theoBac };
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  const bo = t.bo || 'cross';
  const kieu = t.kieu || 'tu';
  // Kiểm tham số TRƯỚC khi nạp kho hay mô hình.
  const loi = [];
  if (!['cross', 'vn'].includes(bo)) loi.push(`--bo phải là cross hoặc vn (nhận ${bo})`);
  if (!['tu', 'nghia', 'lai'].includes(kieu)) loi.push(`--kieu phải là tu, nghia hoặc lai (nhận ${kieu})`);
  if (bo === 'cross' && (!t.de || !fs.existsSync(t.de))) loi.push('--bo=cross cần --de=<tệp đề có thật>');
  if (kieu !== 'tu' && (!t.nghia || !fs.existsSync(`${t.nghia}.json`) || !fs.existsSync(`${t.nghia}.vec`))) loi.push('--kieu=nghia|lai cần --nghia=<tiền tố> có đủ <tiền tố>.json và <tiền tố>.vec');
  if (t['uu-tien'] && !fs.existsSync(t['uu-tien'])) loi.push('--uu-tien trỏ tới tệp không có');
  if (loi.length) { console.error(loi.join('\n')); process.exit(2); }
  let de;
  if (bo === 'vn') {
    const { napBoThu } = await import('../do-hoi-thoai.mjs');
    de = napBoThu('thu-sach-hai-phan', 1).ds.map((c) => ({ id: c.id, cau: t.cau === 'day' ? `${c.loiMoDau}. ${c.hoSoThat}`.slice(0, 1500) : c.loiMoDau, dapAn: [String(c.maDung).slice(0, 4)] }));
  } else {
    de = napDe('cross', t.de, t.cau || 'ten');
  }
  // --mau=N: lấy đều N đề (bước cố định, tất định) để đo nhanh.
  if (Number(t.mau) > 0 && de.length > Number(t.mau)) { const buoc = de.length / Number(t.mau); de = Array.from({ length: Number(t.mau) }, (_, i) => de[Math.floor(i * buoc)]); }
  let uuTien = null;
  if (t['uu-tien']) {
    uuTien = new Map();
    for (const o of JSON.parse(fs.readFileSync(t['uu-tien'], 'utf8')).ma || []) {
      const m = String(o.hs6).slice(0, 4); const b = `bac${o.bac}`;
      if (!uuTien.has(m) || uuTien.get(m) > b) uuTien.set(m, b);
    }
  }
  const kq = await cham(de, { kieu, k: Number(t.k || 20), lapTuKhoa: Number(t['lap-tu-khoa'] || 2), tienTo: t.nghia || null, uuTien });
  if (t.json) console.log(JSON.stringify(kq));
  else {
    console.log(`bộ ${bo}, câu ${t.cau || 'ten'}, kiểu ${kieu}: ${kq.tong} đề | đúng nhóm 4 số đứng đầu: ${kq.top1} | trong 3 nhóm đầu: ${kq.top3} | trong 5 nhóm đầu: ${kq.top5} | không ra ca nào: ${kq.rong}`);
    console.log(`tự tin (phiếu đầu từ 0,6): ${kq.tuTin} ca, đúng ${kq.tuTinDung}`);
    for (const [b, v] of Object.entries(kq.theoBac).sort()) console.log(`  ${b}: ${v.top1}/${v.tong} đúng đầu`);
  }
}
