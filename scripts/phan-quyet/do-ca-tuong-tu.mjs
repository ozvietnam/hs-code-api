#!/usr/bin/env node
// Đo tín hiệu "ca tương tự" (lib/tri-thuc/ca-tuong-tu.js, kho EBTI) trên bộ đề độc lập: phán quyết CROSS của Hải quan Mỹ.
// Câu hỏi = tên hàng trong tiêu đề phán quyết Mỹ (bỏ "The tariff classification of" và "from <nước>").
// Đáp án = 4 số đầu mã HTS của Mỹ (bỏ mã Chương 99). Chấm: nhóm 4 số đứng đầu phiếu có trùng một mã đáp án không (top-1),
// có nằm trong 3 nhóm đầu không (top-3), và độ chính xác khi phiếu đầu chiếm từ 0,6 trở lên (tự tin).
// Dùng: node scripts/phan-quyet/do-ca-tuong-tu.mjs --de=<cross-de.jsonl> [--k=10] [--lap-tu-khoa=1] [--he-so-moi=1] [--uu-tien=<uu-tien-hs6.json>] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { timCaTuongTu, gopPhieu } = require('../../lib/tri-thuc/ca-tuong-tu.js');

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

export function cham(de, { k = 10, nguong = 0.6, uuTien = null, lapTuKhoa = 1, heSoMoi = 1 } = {}) {
  const tk = { tong: 0, top1: 0, top3: 0, tuTin: 0, tuTinDung: 0, rong: 0 };
  const theoBac = {};
  for (const d of de) {
    const cau = cauTuTieuDe(d.subject);
    const dapAn = new Set((d.hts || []).map(ma4).filter((m) => m.length === 4 && !m.startsWith('99')));
    if (!cau || !dapAn.size) continue;
    tk.tong += 1;
    const phieu = gopPhieu(timCaTuongTu(cau, { k, lapTuKhoa, heSoMoi }));
    const bac = uuTien ? (uuTien.get([...dapAn][0]) || 'ngoai') : null;
    if (bac) { theoBac[bac] ||= { tong: 0, top1: 0 }; theoBac[bac].tong += 1; }
    if (!phieu.length) { tk.rong += 1; continue; }
    const dung1 = dapAn.has(phieu[0].ma);
    if (dung1) { tk.top1 += 1; if (bac) theoBac[bac].top1 += 1; }
    if (phieu.slice(0, 3).some((p) => dapAn.has(p.ma))) tk.top3 += 1;
    if (phieu[0].tyLe >= nguong) { tk.tuTin += 1; if (dung1) tk.tuTinDung += 1; }
  }
  return { ...tk, theoBac };
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a, true]; }));
  if (!t.de) { console.error('Dùng: node scripts/phan-quyet/do-ca-tuong-tu.mjs --de=<cross-de.jsonl> [--k=10] [--uu-tien=<tệp>]'); process.exit(2); }
  const de = fs.readFileSync(t.de, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  let uuTien = null;
  if (t['uu-tien']) {
    // Bậc ưu tiên theo nhóm 4 số: lấy bậc nhỏ nhất của các nhóm 6 số con.
    uuTien = new Map();
    for (const o of JSON.parse(fs.readFileSync(t['uu-tien'], 'utf8')).ma || []) {
      const m = String(o.hs6).slice(0, 4); const b = `bac${o.bac}`;
      if (!uuTien.has(m) || uuTien.get(m) > b) uuTien.set(m, b);
    }
  }
  const kq = cham(de, { k: Number(t.k || 10), uuTien, lapTuKhoa: Number(t['lap-tu-khoa'] || 1), heSoMoi: Number(t['he-so-moi'] || 1) });
  if (t.json) console.log(JSON.stringify(kq));
  else {
    console.log(`đề: ${kq.tong} phán quyết CROSS | đúng nhóm 4 số đứng đầu: ${kq.top1} | trong 3 nhóm đầu: ${kq.top3} | không ra ca nào: ${kq.rong}`);
    console.log(`tự tin (phiếu đầu từ 0,6): ${kq.tuTin} ca, đúng ${kq.tuTinDung}`);
    for (const [b, v] of Object.entries(kq.theoBac).sort()) console.log(`  ${b}: ${v.top1}/${v.tong} đúng đầu`);
  }
}
