#!/usr/bin/env node
// Bước "cầu sang luật Việt Nam" của quy trình đọc phán quyết (mũi khoan kim cương 18/12, docs/mui-khoan/phan-quyet-my.md).
// Tất định, không LLM: từ HS6 của phán quyết nước ngoài và tên hàng tiếng Việt, lấy
//   (1) các dòng 8 số Việt Nam dưới HS6 đó kèm câu hỏi điều kiện của từng dòng (goiBac — cùng nguồn đường khách dùng),
//   (2) các câu luật Việt Nam nhắc tới hàng (tim-luat: chú giải phần/chương, chú giải chi tiết nhóm, SEN, biểu), đánh dấu câu
//       thuộc nhóm của phán quyết và câu thuộc nhóm KHÁC (ứng viên nhóm dễ nhầm có căn cứ, thay cho "nhóm dễ nhầm" AI tự nghĩ).
// Dùng: node scripts/phan-quyet/cau-luat-vn.mjs --hs6=851640 --ten="bàn là điện hơi nước" [--json]
import path from 'node:path';
import { createRequire } from 'node:module';
import { laTepChinh } from './chung-doc.mjs';

const require = createRequire(import.meta.url);

/**
 * Dòng 8 số VN dưới HS6, đi xuống MỌI nút trung gian chưa phải 8 số (tiêu đề không mã 7 số, tiêu đề tầng `:tdN`), tới 10 bậc.
 * Gọi goiBac với du: true để câu điều kiện không bị cắt. Nút trung gian giữ câu điều kiện của chính nó.
 */
export function dongVietNam(hs6, { sauToiDa = 10 } = {}) {
  const { goiBac } = require('../../lib/tri-thuc/goi-bac.js');
  const ra = []; const daXet = new Set();
  const di = (nut, sau) => {
    if (sau > sauToiDa || daXet.has(nut)) return; daXet.add(nut);
    let g; try { g = goiBac({ nut, du: true }); } catch { return; }
    for (const l of g.luaChon || []) {
      const id = String(l.id || '');
      const ma = id.replace(/^bieu:/, '');
      const chu = String(l.chu || '').replace(/^[-\s]+/, '');
      if (/^\d{8}$/.test(ma)) ra.push({ ma, chu, ...(l.en ? { en: l.en } : {}), dieuKien: l.dieuKien || [] });
      else if (id) { ra.push({ tieuDe: ma, chu, dieuKien: l.dieuKien || [] }); di(id.startsWith('bieu:') ? id : `bieu:${ma}`, sau + 1); }
    }
  };
  di(String(hs6), 0);
  return ra;
}

/** Nhóm 4 số của một câu luật theo cauId (nhom:/bieu:/sen:/pn:); câu chú giải phần/chương không thuộc nhóm nào → null. */
export function nhomCuaCau(cauId) {
  const m = /^(?:nhom|bieu|sen|pn):(\d{4})/.exec(String(cauId || ''));
  return m ? m[1] : null;
}

/** Câu luật VN nhắc tới hàng. nhomCua = 4 số của phán quyết; câu thuộc nhóm khác được gắn khac: true. */
export function cauLuatVietNam(ten, nhomCua, { gioiHan = 12 } = {}) {
  const { timLuat } = require('../../lib/tim-luat.js');
  let r; try { r = timLuat(String(ten || ''), { limit: gioiHan }); } catch { return []; }
  const ra = [];
  for (const c of (r?.cuaVao || []).slice(0, gioiHan)) {
    const nhom = nhomCuaCau(c.cauId);
    ra.push({ id: c.cauId, cau: String(c.cau || '').slice(0, 300), nhom, khac: Boolean(nhom && nhomCua && nhom !== nhomCua) });
  }
  return ra;
}

export function cauSangLuatVN({ hs6, ten }) {
  const h6 = String(hs6 || '').replace(/\D/g, '').slice(0, 6);
  return { hs6: h6, dongVN: dongVietNam(h6), cauLuat: ten ? cauLuatVietNam(ten, h6.slice(0, 4)) : [] };
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  if (!/^\d{6}$/.test(String(t.hs6 || ''))) { console.error('Dùng: --hs6=<6 số> [--ten="tên hàng tiếng Việt"] [--json]'); process.exit(2); }
  const kq = cauSangLuatVN({ hs6: t.hs6, ten: t.ten });
  if (t.json) { console.log(JSON.stringify(kq)); process.exit(0); }
  console.log(`HS6 ${kq.hs6}: ${kq.dongVN.filter((d) => d.ma).length} dòng 8 số VN`);
  for (const d of kq.dongVN) console.log(d.ma ? `  ${d.ma} ${d.chu}${d.dieuKien.length ? `\n      ? ${d.dieuKien.join('\n      ? ')}` : ''}` : `  [${d.tieuDe}] ${d.chu}`);
  console.log(`Câu luật VN nhắc tới "${t.ten || ''}": ${kq.cauLuat.length}`);
  for (const c of kq.cauLuat) console.log(`  ${c.khac ? '≠' : '='} ${c.id}: ${c.cau.slice(0, 160)}`);
  void path;
}
