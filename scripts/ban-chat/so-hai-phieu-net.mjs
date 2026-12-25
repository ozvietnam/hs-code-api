#!/usr/bin/env node
/**
 * scripts/ban-chat/so-hai-phieu-net.mjs — cổng tự chấm và phép so hai phiếu đọc nét (doc-net-gpu.mjs). Tất định, 0 LLM.
 *
 *   node scripts/ban-chat/so-hai-phieu-net.mjs --cham <vao.jsonl> <phiếu.jsonl>             chấm một phiếu; trượt thì mã 1
 *   node scripts/ban-chat/so-hai-phieu-net.mjs <vao.jsonl> <phiếu 1> <phiếu 2> [--json]     so hai phiếu, in số đo và danh sách
 *
 * Kết luận từng ô chưa kiểm:
 *   CO_HAI_PHIEU     hai phiếu cùng thấy nét, mỗi phiếu có cụm từ nằm nguyên văn trong chữ luật của nhóm.
 *   KHONG_HAI_PHIEU  hai phiếu cùng nói không dòng nào nêu nét đó. Đây là ĐỀ XUẤT cho người soát, máy không ghi "không dùng" (S10 mục 5).
 *   LECH             hai phiếu khác nhau, hoặc một phiếu không có chứng. Chưa kết luận, người đọc.
 * Tệp này không dùng ký tự phần trăm ASCII.
 */
import { pathToFileURL } from 'node:url';
import { docJsonl, CA_BAY_NET } from './doc-net-gpu.mjs';

const daTraLoi = (x) => (x && (x.traLoi === 'CO' || x.traLoi === 'KHONG') ? x.traLoi : null);
const theoO = (phieu) => { const m = new Map(); for (const k of phieu) if (k && !k.loi && Array.isArray(k.net)) for (const n of k.net) m.set(`${k.id}|${n.id}`, n); return m; };

/** Chấm một phiếu trên ô đã biết đáp án. Ngưỡng: đủ 9 phần 10 số nhóm; ca bẫy đúng hết; đối chứng CÓ thấy lại ít nhất 8 phần 10. */
export function chamPhieuNet(vao, phieu) {
  const co = new Set(phieu.filter((k) => k && !k.loi && Array.isArray(k.net)).map((k) => k.id)); const o = theoO(phieu);
  const dem = { co: { tong: 0, dung: 0 }, khong: { tong: 0, dung: 0 }, bay: { tong: 0, dung: 0 }, khongChung: 0 }; const sai = [];
  for (const d of vao) for (const n of d.net) {
    const t = o.get(`${d.id}|${n.id}`);
    if (t && t.traLoi === 'CO_KHONG_CHUNG') dem.khongChung += 1;
    if (!n.doiChung) continue;
    const loai = d.id.startsWith('bay:') ? 'bay' : (n.doiChung === 'CO' ? 'co' : 'khong');
    dem[loai].tong += 1;
    if (daTraLoi(t) === n.doiChung) dem[loai].dung += 1; else sai.push({ id: d.id, net: n.id, doiChung: n.doiChung, tra: t ? t.traLoi : 'THIEU' });
  }
  const thieu = vao.filter((d) => !co.has(d.id)).map((d) => d.id); const loi = [];
  if (!vao.length) loi.push('đầu vào rỗng');
  if (thieu.length * 10 > vao.length) loi.push(`thiếu ${thieu.length} trên ${vao.length} nhóm`);
  if (dem.bay.tong !== CA_BAY_NET.reduce((s, b) => s + b.net.length, 0) || dem.bay.dung !== dem.bay.tong) loi.push(`ca bẫy: đúng ${dem.bay.dung} trên ${dem.bay.tong}`);
  if (dem.co.dung * 10 < dem.co.tong * 8) loi.push(`đối chứng CÓ: thấy lại ${dem.co.dung} trên ${dem.co.tong} (cần ít nhất 8 phần 10)`);
  return { soNhom: vao.length, thieu, dem, sai, loi };
}

export function soHaiPhieuNet(vao, p1, p2) {
  const a = theoO(p1); const b = theoO(p2); const o = [];
  for (const d of vao) for (const n of d.net) {
    if (n.doiChung) continue;
    const x = a.get(`${d.id}|${n.id}`) || { traLoi: 'THIEU' }; const y = b.get(`${d.id}|${n.id}`) || { traLoi: 'THIEU' };
    const ketLuan = x.traLoi === 'CO' && y.traLoi === 'CO' ? 'CO_HAI_PHIEU' : (x.traLoi === 'KHONG' && y.traLoi === 'KHONG' ? 'KHONG_HAI_PHIEU' : 'LECH');
    o.push({ nhom: d.nhom, net: n.id, ketLuan, cungTruc: ketLuan === 'CO_HAI_PHIEU' && x.truc !== null && x.truc === y.truc, phieu1: x, phieu2: y });
  }
  // Độ tin của luật "hai phiếu cùng nói": đo ngay trên ô đối chứng, cùng luật.
  const dc = { CO: { tong: 0, coHai: 0, khongHai: 0, lech: 0 }, KHONG: { tong: 0, coHai: 0, khongHai: 0, lech: 0 } };
  for (const d of vao) if (!d.id.startsWith('bay:')) for (const n of d.net) if (n.doiChung) {
    const x = (a.get(`${d.id}|${n.id}`) || {}).traLoi; const y = (b.get(`${d.id}|${n.id}`) || {}).traLoi; const t = dc[n.doiChung]; t.tong += 1;
    if (x === 'CO' && y === 'CO') t.coHai += 1; else if (x === 'KHONG' && y === 'KHONG') t.khongHai += 1; else t.lech += 1;
  }
  const dem = {}; const theoNet = {};
  for (const x of o) { dem[x.ketLuan] = (dem[x.ketLuan] || 0) + 1; theoNet[x.net] = theoNet[x.net] || {}; theoNet[x.net][x.ketLuan] = (theoNet[x.net][x.ketLuan] || 0) + 1; }
  return { tong: o.length, dem, theoNet, doiChung: dc, o };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const tep = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  if (process.argv.includes('--cham')) {
    const kq = chamPhieuNet(docJsonl(tep[0]), docJsonl(tep[1]));
    console.log(JSON.stringify({ ...kq, thieu: kq.thieu.length }, null, 1));
    if (kq.loi.length) { console.error(`TRƯỢT: ${kq.loi.join('; ')}`); process.exit(1); }
    console.log('ĐẠT');
  } else {
    const kq = soHaiPhieuNet(docJsonl(tep[0]), docJsonl(tep[1]), docJsonl(tep[2]));
    if (process.argv.includes('--json')) console.log(JSON.stringify(kq));
    else {
      console.log(JSON.stringify({ tong: kq.tong, dem: kq.dem, theoNet: kq.theoNet, doiChung: kq.doiChung }, null, 1));
      for (const x of kq.o) console.log([x.nhom, x.net, x.ketLuan, `${x.phieu1.traLoi} [${x.phieu1.ma || ''}] ${x.phieu1.trich || ''}`, `${x.phieu2.traLoi} [${x.phieu2.ma || ''}] ${x.phieu2.trich || ''}`].join(' | '));
    }
  }
}
