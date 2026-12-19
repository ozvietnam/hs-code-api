#!/usr/bin/env node
// Hậu kiểm tất định cho bản ghi "đọc phán quyết" bản 2 (doc-phan-quyet@2). Không gọi LLM; chỉ BỎ hoặc HẠ những gì mô hình khẳng
// mà không có căn cứ, để bản ghi vào kho nói đúng mức nó biết (CEO 18/12: "cẩn thận từng văn bản một mới sinh ra tài sản").
//  1. Trả lời "co"/"khong" không dẫn số dữ kiện hợp lệ ⇒ hạ về "chua-ro".
//  2. maVN không nằm trong các dòng 8 số VN cho sẵn ⇒ bỏ maVN, ghi vào thieuDuKien.
//  3. Đã chọn maVN mà vẫn khai thiếu dữ kiện (mâu thuẫn L6) ⇒ bỏ maVN (thận trọng: chưa đủ dữ kiện cho dòng 8 số VN).
//  4. Nhóm dễ nhầm có cauLuatId không thuộc các câu luật VN nhóm khác đã đưa ⇒ bỏ.
//  5. Mã HS lọt vào chữ mô tả (tên, giá trị dữ kiện, thành phần) ⇒ che "[mã HS]"; câu nguyenVan giữ nguyên để còn kiểm nguyên văn.
// Mọi thay đổi được đếm trong banGhi.hauKiem để báo cáo đúng sản lượng thật.
// Dùng lại trên tệp kết quả đã có: node scripts/phan-quyet/hau-kiem.mjs --vao=<ket-qua.jsonl> --ra=<ket-qua-hk.jsonl>
import fs from 'node:fs';
import { docJsonl, laTepChinh } from './chung-doc.mjs';
import { xoaMaHs } from './cham-doc-phan-quyet.mjs';

export const PHIEN_BAN_HAU_KIEM = 'hk1';
const mang = (x) => (Array.isArray(x) ? x : []);

export function hauKiem(banGhi) {
  if (!banGhi || typeof banGhi !== 'object') return banGhi;
  const b = structuredClone(banGhi);
  const tk = { phienBan: PHIEN_BAN_HAU_KIEM, traLoiHaCap: 0, boMaVN: '', nhomBo: 0, maHsChe: 0 };
  const nDuKien = mang(b.duKien).length;
  for (const t of mang(b.traLoi)) {
    if (!t || (t.traLoi !== 'co' && t.traLoi !== 'khong')) continue;
    const ds = mang(t.duKien);
    if (!ds.length || !ds.every((k) => Number.isInteger(k) && k >= 1 && k <= nDuKien)) { t.traLoi = 'chua-ro'; t.haCap = 'khong-dan-du-kien'; tk.traLoiHaCap += 1; }
  }
  const dong = new Set(mang(b.cau?.dongVN));
  if (b.maVN && !dong.has(b.maVN)) {
    tk.boMaVN = 'ngoai-dong';
    b.thieuDuKien = [...mang(b.thieuDuKien), `Mã ${b.maVN} không nằm trong các dòng 8 số Việt Nam dưới phân nhóm`];
    b.maVN = '';
  } else if (b.maVN && mang(b.thieuDuKien).length) {
    tk.boMaVN = 'thieu-du-kien';
    b.maVN = '';
  }
  delete b.canSoat;
  const khac = new Set(mang(b.cau?.cauLuat).filter((c) => c && c.khac).map((c) => c.id));
  const truoc = mang(b.nhomDeNham).length;
  b.nhomDeNham = mang(b.nhomDeNham).filter((x) => x && khac.has(x.cauLuatId));
  tk.nhomBo = truoc - b.nhomDeNham.length;
  const che = (v) => { if (typeof v !== 'string') return v; const m = xoaMaHs(v); if (m !== v) tk.maHsChe += 1; return m; };
  b.tenChungEn = che(b.tenChungEn); b.tenChungVi = che(b.tenChungVi);
  for (const x of mang(b.duKien)) if (x && typeof x === 'object') x.giaTri = che(x.giaTri);
  for (const x of mang(b.thanhPhan)) if (x && typeof x === 'object') { x.ten = che(x.ten); x.vatLieu = che(x.vatLieu); }
  b.hauKiem = tk;
  return b;
}

if (laTepChinh(import.meta.url)) {
  const t = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
  if (!t.vao || !t.ra || t.vao === t.ra) { console.error('Dùng: --vao=<ket-qua.jsonl> --ra=<ket-qua-hk.jsonl> (khác tệp vào)'); process.exit(2); }
  const dong = docJsonl(String(t.vao));
  const tong = { banGhi: 0, traLoiHaCap: 0, boMaVNNgoaiDong: 0, boMaVNThieuDuKien: 0, nhomBo: 0, maHsChe: 0 };
  const ra = dong.map((k) => {
    if (!k.banGhi) return k;
    const b = hauKiem(k.banGhi); const h = b.hauKiem;
    tong.banGhi += 1; tong.traLoiHaCap += h.traLoiHaCap; tong.nhomBo += h.nhomBo; tong.maHsChe += h.maHsChe;
    if (h.boMaVN === 'ngoai-dong') tong.boMaVNNgoaiDong += 1; if (h.boMaVN === 'thieu-du-kien') tong.boMaVNThieuDuKien += 1;
    return { ...k, banGhi: b };
  });
  fs.writeFileSync(String(t.ra), ra.map((k) => JSON.stringify(k)).join('\n') + '\n');
  console.log(`hậu kiểm ${PHIEN_BAN_HAU_KIEM}: ${JSON.stringify(tong)}`);
}
