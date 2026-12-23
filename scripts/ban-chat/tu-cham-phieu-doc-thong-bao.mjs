#!/usr/bin/env node
/**
 * scripts/ban-chat/tu-cham-phieu-doc-thong-bao.mjs — cổng tự chấm cuối lệnh cho một phiếu đọc thông báo
 * (scripts/ban-chat/doc-thong-bao-gpu.mjs). Tất định, 0 LLM. Trượt thì trả mã 1.
 *
 *   node scripts/ban-chat/tu-cham-phieu-doc-thong-bao.mjs <vao.jsonl> <ket-qua.jsonl>
 *
 * Ba phép kiểm:
 *   1. Đủ dòng: mọi id của đầu vào có một dòng kết quả không lỗi (ngưỡng 9 phần 10).
 *   2. Ca bẫy: mọi điều kiện của ca bẫy được trả lời đúng đáp án.
 *   3. Trích nguyên văn: trong các câu THOA hoặc TRAI, phần có câu trích nằm nguyên văn trong chữ thông báo (ngưỡng 6 phần 10).
 * Tệp này không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CA_BAY } from './doc-thong-bao-gpu.mjs';

const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));

/**
 * Chuẩn hoá để so nguyên văn: NFC, chữ thường, chỉ giữ chữ cái và chữ số, mọi thứ khác (dấu câu, kiểu ngoặc, gạch, khoảng trắng)
 * gộp thành một dấu cách. "Nguyên văn" ở đây là đúng từng chữ, từng số, đúng thứ tự, liền nhau; không xét dấu câu.
 * Lý do: mô hình hay đổi ngoặc kép cong thành ngoặc thẳng khi chép, chữ thì vẫn đúng.
 */
export function chuanSoNguyenVan(s) {
  return String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Câu trích có nằm nguyên văn trong chữ thông báo không. Câu trích dưới 6 ký tự (sau chuẩn hoá) không được tính là chứng. */
export function trichNamTrongChu(trich, chu) {
  const t = chuanSoNguyenVan(trich);
  if (t.length < 6) return false;
  return ` ${chuanSoNguyenVan(chu)} `.includes(` ${t} `);
}

export function chamPhieu(vao, ketQua) {
  const theoId = new Map();
  for (const k of ketQua) if (k && k.id && !k.loi && Array.isArray(k.danhGia)) theoId.set(k.id, k);
  const thieu = vao.filter((d) => !theoId.has(d.id)).map((d) => d.id);
  const bay = []; const dapAn = new Map(CA_BAY.map((b) => [b.id, b.dapAn]));
  let coChung = 0; let chungNguyenVan = 0; const dem = { THOA: 0, TRAI: 0, KHONG_NEU: 0, KHAC: 0 };
  for (const d of vao) {
    const k = theoId.get(d.id);
    if (!k) continue;
    for (const g of k.danhGia) {
      if (dem[g.ketLuan] == null) dem.KHAC += 1; else dem[g.ketLuan] += 1;
      if (g.ketLuan === 'THOA' || g.ketLuan === 'TRAI') { coChung += 1; if (trichNamTrongChu(g.trich, d.chu)) chungNguyenVan += 1; }
      const da = dapAn.get(d.id);
      if (da && da[g.dk]) bay.push({ id: d.id, dk: g.dk, tra: g.ketLuan, dung: da[g.dk].includes(g.ketLuan) });
    }
  }
  const soBayCan = CA_BAY.filter((b) => vao.some((d) => d.id === b.id)).reduce((s, b) => s + Object.keys(b.dapAn).length, 0);
  const loi = [];
  if (vao.length === 0) loi.push('đầu vào rỗng');
  if ((vao.length - thieu.length) * 10 < vao.length * 9) loi.push(`thiếu ${thieu.length} trên ${vao.length} dòng (cho phép tối đa 1 phần 10)`);
  if (bay.length < soBayCan || bay.some((b) => !b.dung)) loi.push(`ca bẫy: đúng ${bay.filter((b) => b.dung).length} trên ${soBayCan}`);
  if (coChung > 0 && chungNguyenVan * 10 < coChung * 6) loi.push(`câu trích nguyên văn: ${chungNguyenVan} trên ${coChung} (cần ít nhất 6 phần 10)`);
  return { soVao: vao.length, soDoc: vao.length - thieu.length, thieu, dem, coChung, chungNguyenVan, bay, soBayCan, loi };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [tepVao, tepRa] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  if (!tepVao || !tepRa) { console.error('Cần: <vao.jsonl> <ket-qua.jsonl>'); process.exit(2); }
  const r = chamPhieu(docJsonl(tepVao), docJsonl(tepRa));
  console.log(`tu-cham-phieu-doc-thong-bao: đọc được ${r.soDoc} trên ${r.soVao}; THOA ${r.dem.THOA}, TRAI ${r.dem.TRAI}, KHONG_NEU ${r.dem.KHONG_NEU}, nhãn khác ${r.dem.KHAC}; câu trích nguyên văn ${r.chungNguyenVan} trên ${r.coChung}; ca bẫy đúng ${r.bay.filter((b) => b.dung).length} trên ${r.soBayCan}`);
  for (const b of r.bay.filter((x) => !x.dung)) console.log(`  ca bẫy sai: ${b.id} ${b.dk} trả ${b.tra}`);
  if (r.loi.length) { for (const l of r.loi) console.error(`TRƯỢT: ${l}`); process.exit(1); }
  console.log('ĐẠT');
}
