// lib/tri-thuc/thuc-the.js — Móng v2, LỚP THỰC THỂ (ADR-0013 §4): cầu nối từ chữ của khách sang nút luật.
// - Thực thể là CỬA VÀO, không phải phán quyết. Căn cứ luôn là id câu luật (dinhNghia, thuoc.cau) ghim được toạ độ.
// - Tên khác lớp BO_TRO (LLM đề xuất, tầng tên khác theo mã) chỉ mở cửa; kết quả ghi rõ khớp qua lớp nào.
// - Khớp theo CẢ CỤM (NFC, không phân biệt hoa thường, bỏ ngoặc kép): tên/tên khác phải chứa nguyên cụm, đúng ranh giới chữ.
//   Không tách lẻ từng từ, không đoán. Cụm dài hơn tên (ví dụ "sơn móng tay nhân tạo") KHÔNG khớp "móng tay nhân tạo".
// Dữ liệu: data/thuc-the/<chương>.jsonl, dựng bằng scripts/tri-thuc/dung-thuc-the.mjs. Không LLM, không mạng, không ghi.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { timCau } = require('./chi-muc');

const GOC = path.join(__dirname, '..', '..', 'data', 'thuc-the');
const CACHE = new Map();
const LOP_KHO = { bieu: 'LUAT', chuong: 'LUAT', phan: 'LUAT', gir: 'LUAT', pn: 'HUONG_DAN', nhom: 'HUONG_DAN', sen: 'HUONG_DAN', wco: 'HUONG_DAN' };
const THU_LOP = { LUAT: 0, HUONG_DAN: 1, BO_TRO: 2 };
const lopKho = (id) => LOP_KHO[String(id).split(':')[0]] || 'HUONG_DAN';
const chuanKhop = (s) => String(s ?? '').normalize('NFC').replace(/[“”„‟"«»]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function dongBang(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) dongBang(v); } return o; }

/** Nạp thực thể của một chương (mảng bản ghi, đóng băng). Chương chưa dựng thì trả []. */
function napThucThe(chuong, { thuMuc = GOC } = {}) {
  const ch = String(chuong).padStart(2, '0'); const khoa = `${thuMuc}|${ch}`;
  if (CACHE.has(khoa)) return CACHE.get(khoa);
  const tep = path.join(thuMuc, `${ch}.jsonl`);
  const ds = [];
  if (fs.existsSync(tep)) for (const d of fs.readFileSync(tep, 'utf8').split('\n')) { if (d) ds.push(JSON.parse(d)); }
  for (const tt of ds) {
    const ten = [{ ten: tt.ten, ngon: tt.ngon, lop: lopKho(tt.nguon), nguon: tt.nguon, laTenChinh: true }, ...tt.tenKhac.map((x) => ({ ...x, laTenChinh: false }))]
      .map((x) => ({ ...x, k: chuanKhop(x.ten) }));
    Object.defineProperty(tt, '_ten', { value: ten, enumerable: false });
    dongBang(tt);
  }
  CACHE.set(khoa, ds);
  return ds;
}

function cacChuong(thuMuc) {
  return fs.existsSync(thuMuc) ? fs.readdirSync(thuMuc).filter((f) => /^\d{2}\.jsonl$/.test(f)).map((f) => f.slice(0, 2)).sort() : [];
}

// Xếp theo lớp trước (chữ luật/WCO trước BO_TRO), rồi tên chính, rồi khớp trọn tên. lopKhop = lớp mạnh nhất đã khớp:
// "bao cao su" khớp cả tên chính (chứa cụm) lẫn tên Gemma (trùng hẳn) thì lopKhop vẫn là HUONG_DAN, vì chữ luật đã gọi tên.
const hangKhop = (x) => 100 * (THU_LOP[x.lop] ?? 3) + (x.laTenChinh ? 0 : 10) + (x.kieuKhop === 'TRUNG' ? 0 : 1);

/**
 * timThucThe(cum): thực thể có tên chính hoặc tên khác chứa nguyên cụm.
 * Trả [{id, ten, ngon, nguon, khop:[{ten, lop, nguon, ngon, laTenChinh, kieuKhop:'TRUNG'|'CHUA_CUM'}], lopKhop, thuoc, dinhNghia, chot}],
 * lớp LUAT/HUONG_DAN trước BO_TRO, khớp trọn tên trước khớp một phần.
 */
function timThucThe(cum, { chuong, thuMuc = GOC } = {}) {
  const q = chuanKhop(cum);
  if (q.length < 2) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${thoat(q)}(?![\\p{L}\\p{N}\\p{M}])`, 'u');
  const ds = (chuong != null ? [chuong] : cacChuong(thuMuc)).flatMap((ch) => napThucThe(ch, { thuMuc }));
  const ra = [];
  for (const tt of ds) {
    const khop = tt._ten.filter((x) => re.test(x.k))
      .map((x) => ({ ten: x.ten, lop: x.lop, nguon: x.nguon, ngon: x.ngon, laTenChinh: x.laTenChinh, kieuKhop: x.k === q ? 'TRUNG' : 'CHUA_CUM' }))
      .sort((a, b) => hangKhop(a) - hangKhop(b));
    if (!khop.length) continue;
    ra.push({ id: tt.id, ten: tt.ten, ngon: tt.ngon, nguon: tt.nguon, khop, lopKhop: khop[0].lop, thuoc: tt.thuoc, dinhNghia: tt.dinhNghia, chot: tt.chot });
  }
  const coTrung = (r) => (r.khop.some((k) => k.kieuKhop === 'TRUNG') ? 0 : 1);
  return ra.sort((a, b) => (THU_LOP[a.lopKhop] - THU_LOP[b.lopKhop]) || (coTrung(a) - coTrung(b)) || (a.id < b.id ? -1 : 1));
}

/**
 * cuaVao(cum): hướng A = hạt giống từ thực thể (timThucThe) HỢP với câu luật nhắc cụm (chi-muc.timCau).
 * Trả { cum, thucThe, cau, hatGiong:[{id, loai:'cau'|'nut', lop, tu:['THUC_THE'|'FTS'], thucThe:[id]}] }.
 */
function cuaVao(cum, { chuong, thuMuc = GOC, gioiHan = 20 } = {}) {
  const thucThe = timThucThe(cum, { chuong, thuMuc });
  const cau = timCau(cum, { gioiHan });
  const hat = new Map();
  const them = (id, loai, lop, tu, ttId) => {
    if (!hat.has(id)) hat.set(id, { id, loai, lop, tu: [], thucThe: [] });
    const h = hat.get(id);
    if (!h.tu.includes(tu)) h.tu.push(tu);
    if (ttId && !h.thucThe.includes(ttId)) h.thucThe.push(ttId);
  };
  for (const tt of thucThe) {
    for (const id of tt.dinhNghia) them(id, 'cau', lopKho(id), 'THUC_THE', tt.id);
    for (const t of tt.thuoc) { them(t.cau, 'cau', lopKho(t.cau), 'THUC_THE', tt.id); them(t.nut, 'nut', 'LUAT', 'THUC_THE', tt.id); }
  }
  for (const c of cau) them(c.id, 'cau', c.lop, 'FTS', null);
  return { cum, thucThe, cau, hatGiong: [...hat.values()] };
}

function datLai() { CACHE.clear(); }

module.exports = { napThucThe, timThucThe, cuaVao, datLai, chuanKhop };
