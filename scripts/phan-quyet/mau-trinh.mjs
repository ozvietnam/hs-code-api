#!/usr/bin/env node
// Chọn N bản ghi mẫu từ kết quả "đọc phán quyết" bản 2 (sau hậu kiểm) và in bảng tiếng Việt để CEO duyệt chất lượng trước khi
// chạy lớn. Tất định: chia đều theo nguồn (CROSS/EBTI) và theo có/không có mã VN, mỗi chương tối đa một bản, theo thứ tự id.
// Dùng: node scripts/phan-quyet/mau-trinh.mjs --ket-qua=<ket-qua.jsonl> [--so=20] [--ra=<bang.md>]
import fs from 'node:fs';
import { docJsonl, laTepChinh, soDuong } from './chung-doc.mjs';

const cat = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

export function chonMau(ketQua, so = 20) {
  const theoId = new Map(); for (const k of ketQua) if (k?.banGhi) theoId.set(k.id, k);
  const ds = [...theoId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const nhom = new Map(); // khoá: nguồn + có mã VN
  for (const k of ds) { const key = `${k.nguon}|${k.banGhi.maVN ? 'co' : 'khong'}`; if (!nhom.has(key)) nhom.set(key, []); nhom.get(key).push(k); }
  const ra = []; const daChuong = new Set(); const khoa = [...nhom.keys()].sort();
  for (let vong = 0; ra.length < so && vong < ds.length; vong += 1) {
    let them = false;
    for (const key of khoa) {
      if (ra.length >= so) break;
      const hang = nhom.get(key);
      const i = hang.findIndex((k) => !daChuong.has(String(k.hs6).slice(0, 2)));
      const k = i >= 0 ? hang.splice(i, 1)[0] : (vong > 0 ? hang.shift() : undefined); // hết chương mới thì nhận chương trùng
      if (!k) continue;
      daChuong.add(String(k.hs6).slice(0, 2)); ra.push(k); them = true;
    }
    if (!them && [...nhom.values()].every((h) => !h.length)) break;
  }
  return ra;
}

export function bangMau(mau) {
  const dong = ['| # | Phán quyết | Hàng | HS6 nước ngoài | Mã VN đề xuất | Dữ kiện chính (trích nguyên văn) | Còn thiếu / ghi chú |', '|---|---|---|---|---|---|---|'];
  mau.forEach((k, i) => {
    const b = k.banGhi;
    const dk = (b.duKien || []).slice(0, 2).map((d) => `${cat(d.giaTri, 50)} ← "${cat(d.nguyenVan, 70)}"`).join('<br>');
    const ghi = [
      ...(b.thieuDuKien || []).slice(0, 2).map((x) => cat(x, 80)),
      ...(b.nhomDeNham || []).length ? [`dễ nhầm: ${b.nhomDeNham.map((n) => cat(n.cauLuatId, 30)).join(', ')}`] : [],
      ...(b.hauKiem && (b.hauKiem.traLoiHaCap || b.hauKiem.boMaVN || b.hauKiem.nhomBo) ? [`hậu kiểm: ${[b.hauKiem.boMaVN && `bỏ mã (${b.hauKiem.boMaVN})`, b.hauKiem.traLoiHaCap && `hạ ${b.hauKiem.traLoiHaCap} trả lời`, b.hauKiem.nhomBo && `bỏ ${b.hauKiem.nhomBo} nhóm`].filter(Boolean).join(', ')}`] : []),
    ].join('<br>');
    dong.push(`| ${i + 1} | ${k.nguon} ${k.so} | ${cat(b.tenChungVi || b.tenChungEn, 40)} | ${k.hs6} | ${b.maVN || '—'} | ${dk || '—'} | ${ghi || '—'} |`);
  });
  return dong.join('\n') + '\n';
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  if (typeof t['ket-qua'] !== 'string') { console.error('Dùng: --ket-qua=<ket-qua.jsonl> [--so=20] [--ra=<bang.md>]'); process.exit(2); }
  let so; try { so = soDuong(t.so, '--so', 20); } catch (e) { console.error(e.message); process.exit(2); }
  const md = bangMau(chonMau(docJsonl(t['ket-qua']), so));
  if (typeof t.ra === 'string') fs.writeFileSync(t.ra, md); else process.stdout.write(md);
}
