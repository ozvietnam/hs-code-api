#!/usr/bin/env node
/**
 * scripts/ban-chat/so-hai-phieu-thong-bao.mjs — so hai phiếu đọc thông báo độc lập (ADR-0007 mục 5, ADR-0023 mục 6).
 * Tất định, 0 LLM, không mạng. Hai phiếu do hai mô hình khác họ đọc cùng một đầu vào (doc-thong-bao-gpu.mjs).
 *
 *   node scripts/ban-chat/so-hai-phieu-thong-bao.mjs --vao=<vao.jsonl> --phieu-1=<a.jsonl> --phieu-2=<b.jsonl>
 *        [--ra=<ket-qua.json>] [--bao-cao=<bao-cao.md>]
 *
 * Luật so, theo từng điều kiện:
 *   - THOA hoặc TRAI chỉ được nhận khi CẢ HAI phiếu cùng nhãn VÀ mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo.
 *   - KHONG_NEU được nhận khi cả hai phiếu cùng trả KHONG_NEU.
 *   - Mọi trường hợp còn lại là LECH_PHIEU: chưa kết luận, không phải "không có" (L6).
 * Theo từng thông báo:
 *   - LECH_SO_TAY: có ít nhất một điều kiện TRAI được nhận. Chữ thông báo nói ngược điều kiện sổ tay đặt trên đường tới
 *     chính mã mà thông báo kết luận. Đây là việc cho người soát sổ tay, máy không tự sửa sổ tay.
 *   - KHOP_DU: mọi điều kiện đều THOA. KHOP_MOT_PHAN: có THOA, phần còn lại KHONG_NEU, không TRAI, không lệch phiếu.
 *   - KHONG_NEU: thông báo không nói tới điều kiện nào. CHUA_KET_LUAN: còn điều kiện lệch phiếu và không có TRAI được nhận.
 * Kết quả chỉ là số đo và danh sách việc cho người; không ghi vào sổ tay, không đổi mã. Không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { trichNamTrongChu } from './tu-cham-phieu-doc-thong-bao.mjs';

const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));
export const KET_LUAN_TB = ['LECH_SO_TAY', 'KHOP_DU', 'KHOP_MOT_PHAN', 'KHONG_NEU', 'CHUA_KET_LUAN', 'THIEU_PHIEU'];

export function soMotDieuKien(dk, chu, a, b) {
  if (!a || !b) return { dk: dk.dk, chot: 'LECH_PHIEU', lyDo: 'THIEU_PHIEU', phieu: [a ? a.ketLuan : null, b ? b.ketLuan : null] };
  const ra = { dk: dk.dk, bac: dk.bac, cau: dk.cau || null, loaiKhac: dk.loaiKhac === true, phieu: [a.ketLuan, b.ketLuan] };
  if (a.ketLuan !== b.ketLuan) return { ...ra, chot: 'LECH_PHIEU', lyDo: 'HAI_PHIEU_KHAC_NHAN' };
  if (a.ketLuan === 'KHONG_NEU') return { ...ra, chot: 'KHONG_NEU' };
  if (a.ketLuan !== 'THOA' && a.ketLuan !== 'TRAI') return { ...ra, chot: 'LECH_PHIEU', lyDo: 'NHAN_KHONG_HOP_LE' };
  const va = trichNamTrongChu(a.trich, chu); const vb = trichNamTrongChu(b.trich, chu);
  if (!va || !vb) return { ...ra, chot: 'LECH_PHIEU', lyDo: 'TRICH_KHONG_NGUYEN_VAN', trich: [a.trich || '', b.trich || ''] };
  return { ...ra, chot: a.ketLuan, trich: [a.trich, b.trich] };
}

export function soMotThongBao(dong, p1, p2) {
  const theo = (p) => new Map(((p && !p.loi && Array.isArray(p.danhGia)) ? p.danhGia : []).map((g) => [g.dk, g]));
  const m1 = theo(p1); const m2 = theo(p2);
  if (m1.size === 0 || m2.size === 0) return { id: dong.id, soTb: dong.soTb, ngay: dong.ngay, nhom: dong.nhom, ma: dong.ma, ketLuan: 'THIEU_PHIEU', dieuKien: [] };
  const dieuKien = dong.dieuKien.map((dk) => soMotDieuKien(dk, dong.chu, m1.get(dk.dk), m2.get(dk.dk)));
  const dem = (c) => dieuKien.filter((x) => x.chot === c).length;
  let ketLuan;
  if (dem('TRAI') > 0) ketLuan = 'LECH_SO_TAY';
  else if (dem('LECH_PHIEU') > 0) ketLuan = 'CHUA_KET_LUAN';
  else if (dem('THOA') === dieuKien.length) ketLuan = 'KHOP_DU';
  else if (dem('THOA') > 0) ketLuan = 'KHOP_MOT_PHAN';
  else ketLuan = 'KHONG_NEU';
  return { id: dong.id, soTb: dong.soTb, ngay: dong.ngay, nhom: dong.nhom, ma: dong.ma, ketLuan, dieuKien };
}

export function soHaiPhieu(vao, phieu1, phieu2) {
  const a = new Map(phieu1.map((x) => [x.id, x])); const b = new Map(phieu2.map((x) => [x.id, x]));
  const that = vao.filter((d) => d.soTb);
  const thongBao = that.map((d) => soMotThongBao(d, a.get(d.id), b.get(d.id)));
  const tong = Object.fromEntries(KET_LUAN_TB.map((k) => [k, thongBao.filter((t) => t.ketLuan === k).length]));
  const dk = thongBao.flatMap((t) => t.dieuKien);
  const demDk = { THOA: 0, TRAI: 0, KHONG_NEU: 0, LECH_PHIEU: 0 };
  for (const x of dk) demDk[x.chot] += 1;
  const lyDoLech = {};
  for (const x of dk.filter((y) => y.chot === 'LECH_PHIEU')) lyDoLech[x.lyDo] = (lyDoLech[x.lyDo] || 0) + 1;
  const theoNhom = {};
  for (const t of thongBao) { const n = (theoNhom[t.nhom] = theoNhom[t.nhom] || Object.fromEntries(KET_LUAN_TB.map((k) => [k, 0]))); n[t.ketLuan] += 1; }
  const theoBac = {};
  for (const x of dk) { const n = (theoBac[x.bac] = theoBac[x.bac] || { THOA: 0, TRAI: 0, KHONG_NEU: 0, LECH_PHIEU: 0 }); n[x.chot] += 1; }
  return { moHinh: [phieu1[0] && phieu1[0].moHinh, phieu2[0] && phieu2[0].moHinh], soThongBao: that.length, tong, soDieuKien: dk.length, demDk, lyDoLech, theoNhom, theoBac, thongBao };
}

export function veBaoCao(kq) {
  const d = [];
  d.push('# Hai phiếu đọc thông báo nửa đúc theo điều kiện sổ tay');
  d.push('');
  d.push(`Hai phiếu độc lập: \`${kq.moHinh[0]}\` và \`${kq.moHinh[1]}\` (mô hình chạy tại chỗ, không tốn phí). Phép so tất định, 0 LLM.`);
  d.push('Một điều kiện chỉ được nhận là thoả hoặc trái khi cả hai phiếu cùng nhãn và mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo.');
  d.push('');
  d.push(`Thông báo: ${kq.soThongBao}. Điều kiện trên đường tới mã kết luận: ${kq.soDieuKien}.`);
  d.push('');
  d.push('| Kết luận theo thông báo | Số thông báo |');
  d.push('|---|---|');
  const TEN = { LECH_SO_TAY: 'Chữ thông báo nói ngược ít nhất một điều kiện sổ tay', KHOP_DU: 'Mọi điều kiện đều được chữ thông báo xác nhận', KHOP_MOT_PHAN: 'Có điều kiện được xác nhận, phần còn lại thông báo không nêu', KHONG_NEU: 'Thông báo không nêu điều kiện nào', CHUA_KET_LUAN: 'Hai phiếu còn lệch nhau, chưa kết luận', THIEU_PHIEU: 'Thiếu một trong hai phiếu' };
  for (const k of KET_LUAN_TB) d.push(`| ${TEN[k]} (\`${k}\`) | ${kq.tong[k]} |`);
  d.push('');
  d.push('| Theo điều kiện | Thoả | Trái | Không nêu | Hai phiếu lệch |');
  d.push('|---|---|---|---|---|');
  d.push(`| Cả ${kq.soDieuKien} điều kiện | ${kq.demDk.THOA} | ${kq.demDk.TRAI} | ${kq.demDk.KHONG_NEU} | ${kq.demDk.LECH_PHIEU} |`);
  for (const b of Object.keys(kq.theoBac).sort()) { const x = kq.theoBac[b]; d.push(`| Bậc ${b} số | ${x.THOA} | ${x.TRAI} | ${x.KHONG_NEU} | ${x.LECH_PHIEU} |`); }
  d.push('');
  d.push(`Lý do hai phiếu lệch: ${Object.entries(kq.lyDoLech).map(([k, v]) => `\`${k}\` ${v}`).join(', ') || 'không có'}.`);
  d.push('');
  d.push('| Nhóm | Lệch sổ tay | Khớp đủ | Khớp một phần | Không nêu | Chưa kết luận | Thiếu phiếu |');
  d.push('|---|---|---|---|---|---|---|');
  for (const n of Object.keys(kq.theoNhom).sort()) { const x = kq.theoNhom[n]; d.push(`| ${n} | ${x.LECH_SO_TAY} | ${x.KHOP_DU} | ${x.KHOP_MOT_PHAN} | ${x.KHONG_NEU} | ${x.CHUA_KET_LUAN} | ${x.THIEU_PHIEU} |`); }
  d.push('');
  d.push('## Thông báo có chữ nói ngược điều kiện sổ tay (việc cho người soát sổ tay)');
  d.push('');
  const lech = kq.thongBao.filter((t) => t.ketLuan === 'LECH_SO_TAY');
  if (lech.length === 0) d.push('Không có.');
  for (const t of lech) {
    d.push(`### ${t.soTb} (${t.ngay}), mã kết luận ${t.ma}, sổ tay nhóm ${t.nhom}`);
    d.push('');
    for (const x of t.dieuKien.filter((y) => y.chot === 'TRAI')) {
      d.push(`- Điều kiện \`${x.dk}\` (bậc ${x.bac} số${x.loaiKhac ? ', dòng "Loại khác"' : ''}): ${x.cau || '(điều kiện dạng dữ kiện, xem sổ tay)'}`);
      d.push(`  - Phiếu 1 trích: "${x.trich[0]}"`);
      d.push(`  - Phiếu 2 trích: "${x.trich[1]}"`);
    }
    d.push('');
  }
  return d.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const lay = (ten) => { const a = process.argv.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : null; };
  const vao = lay('vao'); const p1 = lay('phieu-1'); const p2 = lay('phieu-2');
  if (!vao || !p1 || !p2) { console.error('Cần --vao= --phieu-1= --phieu-2='); process.exit(2); }
  const kq = soHaiPhieu(docJsonl(vao), docJsonl(p1), docJsonl(p2));
  if (lay('ra')) fs.writeFileSync(lay('ra'), JSON.stringify(kq, null, 2) + '\n');
  if (lay('bao-cao')) fs.writeFileSync(lay('bao-cao'), veBaoCao(kq));
  console.log(JSON.stringify({ moHinh: kq.moHinh, soThongBao: kq.soThongBao, tong: kq.tong, soDieuKien: kq.soDieuKien, demDk: kq.demDk, lyDoLech: kq.lyDoLech }));
}
