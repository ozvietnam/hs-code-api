#!/usr/bin/env node
/**
 * scripts/ban-chat/so-hai-phieu-thong-bao.mjs — so hai phiếu đọc thông báo độc lập (ADR-0007 mục 5, ADR-0023 mục 6).
 * Tất định, 0 LLM, không mạng. Hai phiếu do hai mô hình khác họ đọc cùng một đầu vào (doc-thong-bao-gpu.mjs).
 *
 *   node scripts/ban-chat/so-hai-phieu-thong-bao.mjs --vao=<vao.jsonl> | --vao-nen=<vao.json> --phieu-1=<a.jsonl> --phieu-2=<b.jsonl>
 *   node scripts/ban-chat/so-hai-phieu-thong-bao.mjs --ghi-vao-nen=<vao.json>   (lưu đầu vào của lượt, dạng nén, từ kho hiện tại)
 *        [--ra=<ket-qua.json>] [--bao-cao=<bao-cao.md>] [--ghi-chu=<một câu chép vào đầu báo cáo>]
 *
 * Luật so, theo từng điều kiện:
 *   - THOA hoặc TRAI chỉ được nhận khi CẢ HAI phiếu cùng nhãn VÀ mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo.
 *   - KHONG_NEU được nhận khi cả hai phiếu cùng trả KHONG_NEU.
 *   - Mọi trường hợp còn lại là LECH_PHIEU: chưa kết luận, không phải "không có" (L6).
 * Theo từng thông báo:
 *   - LECH_SO_TAY: có ít nhất một điều kiện TRAI được nhận. Chữ thông báo nói ngược điều kiện sổ tay đặt trên đường tới
 *     chính mã mà thông báo kết luận. Đây là việc cho người soát sổ tay, máy không tự sửa sổ tay.
 *   - MOT_PHIEU_NOI_TRAI: chưa có điều kiện TRAI nào được nhận, nhưng có ít nhất một phiếu đọc thấy điều ngược sổ tay.
 *     Chưa phải kết luận lệch; là danh sách người soát nên đọc trước.
 *   - KHOP_DU: mọi điều kiện đều THOA. KHOP_MOT_PHAN: có THOA, phần còn lại KHONG_NEU, không TRAI, không lệch phiếu.
 *   - KHONG_NEU: thông báo không nói tới điều kiện nào. CHUA_KET_LUAN: còn điều kiện lệch phiếu, không phiếu nào nói trái.
 * Kết quả chỉ là số đo và danh sách việc cho người; không ghi vào sổ tay, không đổi mã. Không dùng ký tự phần trăm ASCII.
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { trichNamTrongChu } from './tu-cham-phieu-doc-thong-bao.mjs';

const docJsonl = (tep) => fs.readFileSync(tep, 'utf8').split('\n').filter((x) => x.trim()).map((l) => JSON.parse(l));
const RE_CAU_KET_LUAN = /\b\d{4}\.\d{2}(?:\.\d{2})?\b|mã số|phân nhóm|thuộc nhóm/i;
export const KET_LUAN_TB = ['LECH_SO_TAY', 'MOT_PHIEU_NOI_TRAI', 'KHOP_DU', 'KHOP_MOT_PHAN', 'KHONG_NEU', 'CHUA_KET_LUAN', 'THIEU_PHIEU'];

export function soMotDieuKien(dk, chu, a, b) {
  if (!a || !b) return { dk: dk.dk, chot: 'LECH_PHIEU', lyDo: 'THIEU_PHIEU', phieu: [a ? a.ketLuan : null, b ? b.ketLuan : null] };
  const ra = { dk: dk.dk, bac: dk.bac, menhDe: dk.menhDe || null, yeuCau: dk.yeuCau !== false, loaiKhac: dk.loaiKhac === true, phieu: [a.ketLuan, b.ketLuan] };
  // Hai phiếu khác nhãn: giữ lại câu trích của từng phiếu, và đánh dấu riêng khi có một phiếu đọc thấy điều NGƯỢC sổ tay.
  // Cặp (không nêu, thoả) không thể dẫn tới lệch sổ tay; cặp có một phiếu nói trái là chỗ người phải đọc trước.
  if (a.ketLuan !== b.ketLuan) return { ...ra, chot: 'LECH_PHIEU', lyDo: 'HAI_PHIEU_KHAC_NHAN', coPhieuNoiTrai: a.ketLuan === 'TRAI' || b.ketLuan === 'TRAI', trich: [a.trich || '', b.trich || ''] };
  if (a.ketLuan === 'KHONG_NEU') return { ...ra, chot: 'KHONG_NEU' };
  if (a.ketLuan !== 'THOA' && a.ketLuan !== 'TRAI') return { ...ra, chot: 'LECH_PHIEU', lyDo: 'NHAN_KHONG_HOP_LE' };
  const va = trichNamTrongChu(a.trich, chu); const vb = trichNamTrongChu(b.trich, chu);
  if (!va || !vb) return { ...ra, chot: 'LECH_PHIEU', lyDo: 'TRICH_KHONG_NGUYEN_VAN', trich: [a.trich || '', b.trich || ''] };
  // Câu trích lấy từ chính câu kết luận của thông báo (có mã số hoặc tên phân nhóm) là chứng yếu: nó chỉ lặp lại kết luận,
  // không nói gì thêm về hàng. Vẫn nhận, nhưng đánh dấu để báo cáo đếm riêng.
  const chungLaCauKetLuan = [a.trich, b.trich].every((t) => RE_CAU_KET_LUAN.test(String(t)));
  return { ...ra, chot: a.ketLuan, trich: [a.trich, b.trich], chungLaCauKetLuan };
}

export function soMotThongBao(dong, p1, p2) {
  const theo = (p) => new Map(((p && !p.loi && Array.isArray(p.danhGia)) ? p.danhGia : []).map((g) => [g.dk, g]));
  const m1 = theo(p1); const m2 = theo(p2);
  if (m1.size === 0 || m2.size === 0) return { id: dong.id, soTb: dong.soTb, ngay: dong.ngay, nhom: dong.nhom, ma: dong.ma, ketLuan: 'THIEU_PHIEU', dieuKien: [] };
  const tatCa = dong.dieuKien.map((dk) => soMotDieuKien(dk, dong.chu, m1.get(dk.dk), m2.get(dk.dk)));
  // Mệnh đề phụ "hàng thuộc ngoại lệ luật nêu" không phải một điều kiện riêng: nó chỉ quyết định điều kiện chính có áp dụng không.
  // Cả hai phiếu cùng nhận, cùng trích nguyên văn, thì điều kiện chính được ghi là thoả nhờ ngoại lệ, kèm kết luận gốc để người đọc lại.
  const ngoaiLe = new Map(dong.dieuKien.map((d, k) => [d.ngoaiLeCua, tatCa[k]]).filter(([chinh]) => chinh));
  const dieuKien = tatCa.filter((x, k) => !dong.dieuKien[k].ngoaiLeCua).map((x) => {
    const nl = ngoaiLe.get(x.dk);
    if (!nl) return x;
    if (nl.chot !== 'THOA') return { ...x, ngoaiLe: { chot: nl.chot, phieu: nl.phieu } };
    return { dk: x.dk, bac: x.bac, menhDe: x.menhDe, yeuCau: x.yeuCau, loaiKhac: x.loaiKhac, phieu: x.phieu, chot: 'THOA', thoaNhoNgoaiLe: true, chotTruocNgoaiLe: x.chot, trich: nl.trich, chungLaCauKetLuan: nl.chungLaCauKetLuan === true, ngoaiLe: { chot: nl.chot, phieu: nl.phieu, menhDe: nl.menhDe } };
  });
  const dem = (c) => dieuKien.filter((x) => x.chot === c).length;
  let ketLuan;
  if (dem('TRAI') > 0) ketLuan = 'LECH_SO_TAY';
  else if (dieuKien.some((x) => x.chot === 'LECH_PHIEU' && x.coPhieuNoiTrai)) ketLuan = 'MOT_PHIEU_NOI_TRAI';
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
  const thoaTuMoTaHang = dk.filter((x) => x.chot === 'THOA' && !x.chungLaCauKetLuan).length;
  const thoaTuCauKetLuan = dk.filter((x) => x.chot === 'THOA' && x.chungLaCauKetLuan).length;
  const thoaNhoNgoaiLe = dk.filter((x) => x.thoaNhoNgoaiLe).length;
  const lyDoLech = {};
  for (const x of dk.filter((y) => y.chot === 'LECH_PHIEU')) lyDoLech[x.lyDo] = (lyDoLech[x.lyDo] || 0) + 1;
  const theoNhom = {};
  for (const t of thongBao) { const n = (theoNhom[t.nhom] = theoNhom[t.nhom] || Object.fromEntries(KET_LUAN_TB.map((k) => [k, 0]))); n[t.ketLuan] += 1; }
  const theoBac = {};
  for (const x of dk) { const n = (theoBac[x.bac] = theoBac[x.bac] || { THOA: 0, TRAI: 0, KHONG_NEU: 0, LECH_PHIEU: 0 }); n[x.chot] += 1; }
  // Gộp theo từng điều kiện của sổ tay: một điều kiện bậc 4 số lặp lại ở mọi thông báo của nhóm, nên bảng này cho thấy
  // điều kiện nào hai phiếu hay lệch nhau (thường là điều kiện viết khó đọc) và điều kiện nào bị thông báo nói ngược.
  const theoDieuKien = {};
  for (const t of thongBao) for (const x of t.dieuKien) {
    const n = (theoDieuKien[x.dk] = theoDieuKien[x.dk] || { dk: x.dk, nhom: t.nhom, bac: x.bac, menhDe: x.menhDe || null, yeuCau: x.yeuCau !== false, THOA: 0, TRAI: 0, KHONG_NEU: 0, LECH_PHIEU: 0 });
    n[x.chot] += 1;
  }
  return { moHinh: [phieu1[0] && phieu1[0].moHinh, phieu2[0] && phieu2[0].moHinh], soThongBao: that.length, theoDieuKien: Object.values(theoDieuKien), tong, soDieuKien: dk.length, demDk, thoaTuMoTaHang, thoaTuCauKetLuan, thoaNhoNgoaiLe, lyDoLech, theoNhom, theoBac, thongBao };
}

export function veBaoCao(kq, ghiChu = '') {
  const d = [];
  d.push('# Hai phiếu đọc thông báo nửa đúc theo điều kiện sổ tay');
  d.push('');
  d.push(`Hai phiếu độc lập: \`${kq.moHinh[0]}\` và \`${kq.moHinh[1]}\` (mô hình chạy tại chỗ, không tốn phí). Phép so tất định, 0 LLM.`);
  d.push('Một điều kiện chỉ được nhận là thoả hoặc trái khi cả hai phiếu cùng nhãn và mỗi phiếu có câu trích nằm nguyên văn trong chữ thông báo.');
  d.push('');
  if (ghiChu) { d.push(ghiChu); d.push(''); }
  d.push(`Thông báo: ${kq.soThongBao}. Điều kiện trên đường tới mã kết luận: ${kq.soDieuKien}.`);
  d.push('');
  d.push('| Kết luận theo thông báo | Số thông báo |');
  d.push('|---|---|');
  const TEN = { MOT_PHIEU_NOI_TRAI: 'Một trong hai phiếu đọc thấy điều ngược sổ tay, phiếu kia không; chưa kết luận, người đọc trước', LECH_SO_TAY: 'Chữ thông báo nói ngược ít nhất một điều kiện sổ tay', KHOP_DU: 'Mọi điều kiện đều được chữ thông báo xác nhận', KHOP_MOT_PHAN: 'Có điều kiện được xác nhận, phần còn lại thông báo không nêu', KHONG_NEU: 'Thông báo không nêu điều kiện nào', CHUA_KET_LUAN: 'Hai phiếu còn lệch nhau, chưa kết luận', THIEU_PHIEU: 'Thiếu một trong hai phiếu' };
  for (const k of KET_LUAN_TB) d.push(`| ${TEN[k]} (\`${k}\`) | ${kq.tong[k]} |`);
  d.push('');
  d.push('| Theo điều kiện | Thoả | Trái | Không nêu | Hai phiếu lệch |');
  d.push('|---|---|---|---|---|');
  d.push(`| Cả ${kq.soDieuKien} điều kiện | ${kq.demDk.THOA} | ${kq.demDk.TRAI} | ${kq.demDk.KHONG_NEU} | ${kq.demDk.LECH_PHIEU} |`);
  for (const b of Object.keys(kq.theoBac).sort()) { const x = kq.theoBac[b]; d.push(`| Bậc ${b} số | ${x.THOA} | ${x.TRAI} | ${x.KHONG_NEU} | ${x.LECH_PHIEU} |`); }
  d.push('');
  d.push(`Trong ${kq.demDk.THOA} điều kiện thoả: ${kq.thoaTuMoTaHang} có chứng lấy từ phần mô tả hàng, ${kq.thoaTuCauKetLuan} có chứng chỉ là câu kết luận của chính thông báo (chứng yếu, chỉ lặp lại kết luận).`);
  if (kq.thoaNhoNgoaiLe > 0) {
    d.push('');
    d.push(`Trong đó ${kq.thoaNhoNgoaiLe} điều kiện thoả nhờ ngoại lệ mà sổ tay ghi theo luật (hàng không đạt chính điều kiện, nhưng cả hai phiếu cùng trích chữ cho thấy hàng thuộc ngoại lệ):`);
    for (const t of kq.thongBao) for (const x of t.dieuKien.filter((y) => y.thoaNhoNgoaiLe)) d.push(`- **${t.soTb}** → ${t.ma}, điều kiện \`${x.dk}\` (trước khi xét ngoại lệ: ${x.chotTruocNgoaiLe}); ${x.ngoaiLe.menhDe}; trích: ${(x.trich || []).map((c) => `"${c}"`).join(' / ')}`);
  }
  d.push('');
  d.push(`Lý do hai phiếu lệch: ${Object.entries(kq.lyDoLech).map(([k, v]) => `\`${k}\` ${v}`).join(', ') || 'không có'}.`);
  d.push('');
  const lechNhe = kq.thongBao.flatMap((t) => t.dieuKien).filter((x) => x.chot === 'LECH_PHIEU' && x.lyDo === 'HAI_PHIEU_KHAC_NHAN' && !x.coPhieuNoiTrai).length;
  const lechNang = kq.thongBao.flatMap((t) => t.dieuKien).filter((x) => x.chot === 'LECH_PHIEU' && x.coPhieuNoiTrai).length;
  d.push(`Trong các chỗ hai phiếu khác nhãn: ${lechNang} chỗ có một phiếu đọc thấy điều ngược sổ tay, ${lechNhe} chỗ chỉ là một phiếu thấy thoả còn phiếu kia nói thông báo không nêu (không thể dẫn tới lệch sổ tay).`);
  d.push('');
  d.push('| Nhóm | Lệch sổ tay | Một phiếu nói trái | Khớp đủ | Khớp một phần | Không nêu | Chưa kết luận | Thiếu phiếu |');
  d.push('|---|---|---|---|---|---|---|---|');
  for (const n of Object.keys(kq.theoNhom).sort()) { const x = kq.theoNhom[n]; d.push(`| ${n} | ${x.LECH_SO_TAY} | ${x.MOT_PHIEU_NOI_TRAI} | ${x.KHOP_DU} | ${x.KHOP_MOT_PHAN} | ${x.KHONG_NEU} | ${x.CHUA_KET_LUAN} | ${x.THIEU_PHIEU} |`); }
  d.push('');
  d.push('## Thông báo có chữ nói ngược điều kiện sổ tay (việc cho người soát sổ tay)');
  d.push('');
  const lech = kq.thongBao.filter((t) => t.ketLuan === 'LECH_SO_TAY');
  if (lech.length === 0) d.push('Không có.');
  for (const t of lech) {
    d.push(`### ${t.soTb} (${t.ngay}), mã kết luận ${t.ma}, sổ tay nhóm ${t.nhom}`);
    d.push('');
    for (const x of t.dieuKien.filter((y) => y.chot === 'TRAI')) {
      d.push(`- Điều kiện \`${x.dk}\` (bậc ${x.bac} số${x.loaiKhac ? ', dòng "Loại khác"' : ''}): sổ tay đòi mệnh đề sau phải ${x.yeuCau ? 'ĐÚNG' : 'SAI'}, hai phiếu cùng đọc thấy điều ngược lại. Mệnh đề: ${x.menhDe}`);
      d.push(`  - Phiếu 1 trích: "${x.trich[0]}"`);
      d.push(`  - Phiếu 2 trích: "${x.trich[1]}"`);
    }
    d.push('');
  }
  d.push('## Thông báo có một phiếu đọc thấy điều ngược sổ tay (người soát đọc trước)');
  d.push('');
  d.push('Chưa phải kết luận lệch: hai phiếu không thống nhất nên máy không nhận. Mỗi dòng ghi nhãn và câu trích của từng phiếu để người soát đọc nhanh.');
  d.push('');
  const TEN_NHAN = { THOA: 'khớp sổ tay', TRAI: 'ngược sổ tay', KHONG_NEU: 'thông báo không nêu' };
  const motPhieu = kq.thongBao.filter((t) => t.ketLuan === 'MOT_PHIEU_NOI_TRAI');
  if (motPhieu.length === 0) d.push('Không có.');
  for (const t of motPhieu) {
    d.push(`- **${t.soTb}** (${t.ngay}), mã kết luận ${t.ma}, sổ tay nhóm ${t.nhom}:`);
    for (const x of t.dieuKien.filter((y) => y.chot === 'LECH_PHIEU' && y.coPhieuNoiTrai)) {
      d.push(`  - \`${x.dk}\` (sổ tay đòi mệnh đề ${x.yeuCau ? 'đúng' : 'sai'}): ${String(x.menhDe || '').replace(/\s+/g, ' ').slice(0, 200)}`);
      for (const i of [0, 1]) d.push(`    - Phiếu ${i + 1}: ${TEN_NHAN[x.phieu[i]] || x.phieu[i]}${x.trich && x.trich[i] ? `, trích "${String(x.trich[i]).replace(/\s+/g, ' ').slice(0, 220)}"` : ''}`);
    }
  }
  d.push('');
  d.push('## Thông báo khớp đủ mọi điều kiện (ứng viên ca mẫu của sổ tay)');
  d.push('');
  d.push('Thông báo vẫn là văn bản cá biệt: ca mẫu chỉ để dò sổ tay, không bao giờ là điều kiện đóng.');
  d.push('');
  for (const n of Object.keys(kq.theoNhom).sort()) {
    const ds = kq.thongBao.filter((t) => t.nhom === n && t.ketLuan === 'KHOP_DU');
    d.push(`- Nhóm ${n} (${ds.length}): ${ds.map((t) => `${t.soTb} → ${t.ma}`).join('; ') || 'chưa có'}`);
  }
  d.push('');
  d.push('## Điều kiện hai phiếu hay lệch nhau hoặc bị thông báo nói ngược');
  d.push('');
  d.push('Chỉ nêu điều kiện có ít nhất một lần trái hoặc ít nhất hai lần lệch phiếu. Điều kiện lệch phiếu nhiều lần thường là điều kiện viết khó đọc, nên xem lại câu chữ trong sổ tay trước khi kết luận gì về thông báo.');
  d.push('');
  d.push('| Điều kiện | Nhóm | Bậc | Sổ tay đòi mệnh đề | Thoả | Trái | Không nêu | Lệch phiếu | Mệnh đề |');
  d.push('|---|---|---|---|---|---|---|---|---|');
  for (const x of (kq.theoDieuKien || []).filter((y) => y.TRAI > 0 || y.LECH_PHIEU >= 2).sort((a, b) => (b.TRAI - a.TRAI) || (b.LECH_PHIEU - a.LECH_PHIEU))) {
    d.push(`| \`${x.dk}\` | ${x.nhom} | ${x.bac} | ${x.yeuCau ? 'đúng' : 'sai'} | ${x.THOA} | ${x.TRAI} | ${x.KHONG_NEU} | ${x.LECH_PHIEU} | ${String(x.menhDe || '').replace(/\|/g, '/').slice(0, 160)} |`);
  }
  return d.join('\n') + '\n';
}

/**
 * Nén đầu vào của một lượt đo để lưu vào kho: bỏ chữ thông báo (lấy lại được từ kho luật gốc theo số hiệu), gom mệnh đề
 * dùng chung vào một từ điển. Nhờ đó báo cáo của lượt tái lập được dù sau này kho có thêm thông báo hay sổ tay được sửa.
 */
export function nenVao(dong, them = {}) {
  const dieuKien = {}; const thongBao = [];
  for (const d of dong.filter((x) => x.soTb)) {
    for (const x of d.dieuKien) {
      if (dieuKien[x.dk] && JSON.stringify(dieuKien[x.dk]) !== JSON.stringify(x)) throw new Error(`mệnh đề ${x.dk} có hai nội dung khác nhau, không nén được`);
      dieuKien[x.dk] = x;
    }
    thongBao.push({ id: d.id, soTb: d.soTb, ngay: d.ngay, nhom: d.nhom, ma: d.ma, dk: d.dieuKien.map((x) => x.dk) });
  }
  return { khuon: 'vao-hai-phieu@1', ...them, dieuKien, thongBao };
}

/** Mở đầu vào đã nén: ghép lại mệnh đề và lấy chữ thông báo từ kho luật gốc. Thiếu chữ của thông báo nào thì dừng hẳn. */
export async function moVao(nen) {
  const { chuThongBao } = await import('./doc-thong-bao-gpu.mjs');
  return nen.thongBao.map((t) => {
    const chu = chuThongBao(t.soTb, t.ma);
    if (!chu) throw new Error(`không còn thấy chữ của ${t.soTb} (${t.ma}) trong kho luật gốc`);
    return { id: t.id, soTb: t.soTb, ngay: t.ngay, nhom: t.nhom, ma: t.ma, chu, dieuKien: t.dk.map((k) => nen.dieuKien[k]) };
  });
}

/** So hai phiếu trên đầu vào đã lưu của lượt (tất định), để báo cáo trong kho tái lập được bằng một lệnh. */
export async function soTuLuot(tepVaoNen, tepPhieu1, tepPhieu2) {
  const nen = JSON.parse(fs.readFileSync(tepVaoNen, 'utf8'));
  const dong = await moVao(nen);
  const kq = soHaiPhieu(dong, docJsonl(tepPhieu1), docJsonl(tepPhieu2));
  const nhom = [...new Set(dong.map((d) => d.nhom))].sort();
  const ghiChu = `Đầu vào của lượt: ${dong.length} thông báo ban hành từ ngày Danh mục đang áp dụng có hiệu lực, thuộc nửa dùng để đúc, còn hiệu lực lúc chạy phiếu, của ${nhom.length} nhóm ${nhom.join(', ')}. Thông báo nửa thử và thông báo đã bị thay thế không vào đây.`;
  return { kq, dong, ghiChu, baoCao: veBaoCao(kq, ghiChu) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const lay = (ten) => { const a = process.argv.find((x) => x.startsWith(`--${ten}=`)); return a ? a.slice(ten.length + 3) : null; };
  const vao = lay('vao'); const p1 = lay('phieu-1'); const p2 = lay('phieu-2');
  if (lay('ghi-vao-nen')) {
    const { taoVao } = await import('./doc-thong-bao-gpu.mjs');
    // Kèm nhóm 4 số thì chỉ nén đầu vào của các nhóm đó (lượt đo riêng một nhóm sau khi sửa sổ tay).
    const nhomChon = process.argv.slice(2).filter((x) => /^\d{4}$/.test(x));
    const nen = nenVao(taoVao().dong.filter((d) => nhomChon.length === 0 || nhomChon.includes(d.nhom)));
    fs.writeFileSync(lay('ghi-vao-nen'), JSON.stringify(nen, null, 1) + '\n');
    console.log(`đã ghi đầu vào nén: ${nen.thongBao.length} thông báo, ${Object.keys(nen.dieuKien).length} mệnh đề`);
    process.exit(0);
  }
  if (!p1 || !p2 || (!vao && !lay('vao-nen'))) { console.error('Cần --phieu-1= --phieu-2= và một trong hai: --vao=<vao.jsonl> hoặc --vao-nen=<vao.json>'); process.exit(2); }
  const tuKho = vao ? null : await soTuLuot(lay('vao-nen'), p1, p2);
  const kq = tuKho ? tuKho.kq : soHaiPhieu(docJsonl(vao), docJsonl(p1), docJsonl(p2));
  if (lay('ra')) fs.writeFileSync(lay('ra'), JSON.stringify(kq, null, 2) + '\n');
  if (lay('bao-cao')) fs.writeFileSync(lay('bao-cao'), tuKho ? tuKho.baoCao : veBaoCao(kq, lay('ghi-chu') || ''));
  console.log(JSON.stringify({ moHinh: kq.moHinh, soThongBao: kq.soThongBao, tong: kq.tong, soDieuKien: kq.soDieuKien, demDk: kq.demDk, lyDoLech: kq.lyDoLech }));
}
