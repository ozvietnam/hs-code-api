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
// M-88: tìm theo NGHĨA dùng CHUNG một thực thể mô hình e5-small (q8) của lib/embed-pool.js.
// Chỉ nạp khi cần (lazy) — không nạp mô hình khi cờ tắt.
const { khoiTaoModel, embedCau } = require('../embed-pool');

const GOC = path.join(__dirname, '..', '..', 'data', 'thuc-the');
const CACHE = new Map();
const CACHE_E5 = new Map();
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

// Xếp theo NHÓM trước: 0 = tên lấy từ chữ luật (LUAT), 1 = HUONG_DAN (chú giải, WCO), 2 = BO_TRO sạch,
// 3 = BO_TRO có vaCham (tên do máy/LLM đề xuất mà chữ luật dùng cho hàng khác, xem dung-thuc-the.mjs bước 7b).
// Trong nhóm: tên chính trước, khớp trọn tên trước. lopKhop = lớp của khớp mạnh nhất. "bao cao su" khớp cả tên chính
// (chứa cụm) lẫn tên Gemma (trùng hẳn) thì lopKhop vẫn là HUONG_DAN, vì chữ luật đã gọi tên.
const nhomKhop = (x) => (x.lop === 'BO_TRO' ? (x.vaCham ? 3 : 2) : (THU_LOP[x.lop] ?? 1));
const hangKhop = (x) => 100 * nhomKhop(x) + (x.laTenChinh ? 0 : 10) + (x.kieuKhop === 'TRUNG' ? 0 : 1);
const CANH_BAO_VA_CHAM = 'CHI_KHOP_TEN_KHAC_VA_CHAM: thực thể này chỉ khớp qua tên khác do máy/LLM đề xuất, mà chữ luật dùng cụm này cho hàng khác (xem khop[].vaChamVoi). Đọc câu luật trước, không lấy làm cửa vào chính.';

/**
 * timThucThe(cum): thực thể có tên chính hoặc tên khác chứa nguyên cụm.
 * Trả [{id, ten, ngon, nguon, khop:[{ten, lop, nguon, ngon, laTenChinh, kieuKhop:'TRUNG'|'CHUA_CUM', vaCham?, vaChamVoi?}],
 *        lopKhop, vaCham, canhBao?, thuoc, dinhNghia, chot}],
 * thứ tự: khớp tên luật → khớp BO_TRO sạch → khớp BO_TRO va chạm (có vaCham=true và canhBao), trong nhóm khớp trọn tên trước.
 */
function timThucThe(cum, { chuong, thuMuc = GOC } = {}) {
  const q = chuanKhop(cum);
  if (q.length < 2) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${thoat(q)}(?![\\p{L}\\p{N}\\p{M}])`, 'u');
  const ds = (chuong != null ? [chuong] : cacChuong(thuMuc)).flatMap((ch) => napThucThe(ch, { thuMuc }));
  const ra = [];
  for (const tt of ds) {
    const khop = tt._ten.filter((x) => re.test(x.k))
      .map((x) => ({ ten: x.ten, lop: x.lop, nguon: x.nguon, ngon: x.ngon, laTenChinh: x.laTenChinh, kieuKhop: x.k === q ? 'TRUNG' : 'CHUA_CUM', ...(x.vaCham ? { vaCham: true, vaChamVoi: x.vaChamVoi } : {}) }))
      .sort((a, b) => hangKhop(a) - hangKhop(b));
    if (!khop.length) continue;
    const vaCham = nhomKhop(khop[0]) === 3;
    ra.push({ id: tt.id, ten: tt.ten, ngon: tt.ngon, nguon: tt.nguon, khop, lopKhop: khop[0].lop, vaCham, ...(vaCham ? { canhBao: CANH_BAO_VA_CHAM } : {}), thuoc: tt.thuoc, dinhNghia: tt.dinhNghia, chot: tt.chot });
  }
  const coTrung = (r) => (r.khop.some((k) => k.kieuKhop === 'TRUNG') ? 0 : 1);
  return ra.sort((a, b) => (nhomKhop(a.khop[0]) - nhomKhop(b.khop[0])) || (coTrung(a) - coTrung(b)) || (a.id < b.id ? -1 : 1));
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

function datLai() { CACHE.clear(); CACHE_E5.clear(); }

// ================= M-88: cửa vào theo NGHĨA (cờ TRI_THUC_THEO_NGHIA, mặc định TẮT) =================

/** Nạp chỉ mục vector e5 của một chương (data/thuc-the/<ch>.e5.json). Thiếu/lỗi → null. */
function napChiMucE5(chuong, { thuMuc = GOC } = {}) {
  const ch = String(chuong).padStart(2, '0');
  const khoa = `${thuMuc}|${ch}`;
  if (CACHE_E5.has(khoa)) return CACHE_E5.get(khoa);
  let idx = null;
  try {
    const tep = path.join(thuMuc, `${ch}.e5.json`);
    if (fs.existsSync(tep)) {
      const o = JSON.parse(fs.readFileSync(tep, 'utf8'));
      if (o && o.the && typeof o.the === 'object') idx = o;
    }
  } catch { idx = null; }
  CACHE_E5.set(khoa, idx);
  return idx;
}

/** Điểm cao nhất của một thực thể: max cosine giữa vector truy vấn và các vec của nó (vec đã chuẩn hoá ⇒ dot = cosine). */
function diemCaoNhat(vec, phan) {
  if (!vec || !Array.isArray(phan.vec)) return null;
  let tot = -2;
  for (const v of phan.vec) {
    if (!Array.isArray(v) || v.length !== vec.length) continue;
    let s = 0;
    for (let i = 0; i < vec.length; i += 1) s += vec[i] * v[i];
    if (s > tot) tot = s;
  }
  return tot <= -2 ? null : tot;
}

/**
 * timThucTheoNghia(cum): thực thể tìm theo NGHĨA.
 * Câu hỏi mang tiền tố "query: " (dùng chung singleton e5-small q8 của lib/embed-pool.js — không nạp bản thứ hai).
 * Mỗi thực thể lấy điểm CAO NHẤT trong các chuỗi của nó (tên chính + tên khác); giữ top `gioiHan`.
 * Trả [{id, ten, diem, timBang:'nghia', chuong}] — `chuong` là chương của thực thể (để tra đúng tệp .jsonl khi có nhiều chương).
 * Thiếu chỉ mục / lỗi mô hình → trả [] (cửa vào khớp chữ như cũ).
 */
async function timThucTheoNghia(cum, { chuong, thuMuc = GOC, gioiHan = 5, vec: vecCho, embedder } = {}) {
  const chs = (chuong != null ? [String(chuong).padStart(2, '0')] : cacChuong(thuMuc));
  const idxs = chs.map((ch) => ({ ch, idx: napChiMucE5(ch, { thuMuc }) })).filter((x) => x.idx);
  if (!idxs.length) return [];
  let vec = Array.isArray(vecCho) ? vecCho : null;
  if (!vec) { try { vec = await embedCau(String(cum ?? '').trim().slice(0, 600), { embedder }); } catch { vec = null; } }
  if (!Array.isArray(vec) || !vec.length) return [];
  const ra = [];
  for (const { ch, idx } of idxs) {
    for (const [id, phan] of Object.entries(idx.the || {})) {
      const d = diemCaoNhat(vec, phan);
      if (d === null) continue;
      ra.push({ id, ten: (Array.isArray(phan.ten) && phan.ten[0]) || '', diem: d, timBang: 'nghia', chuong: ch });
    }
  }
  ra.sort((a, b) => (b.diem - a.diem) || (a.id < b.id ? -1 : 1));
  return ra.slice(0, gioiHan);
}

/** Cờ TRI_THUC_THEO_NGHIA: mặc định TẮT (chỉ "on" mới bật).
 *  Tên trong đề bài M-88 là TRI_THUC_THEO_NGHIA; bảng cờ của repo (data/luat/bang-co.json) và cổng
 *  scripts/test-bang-co.mjs chỉ theo dõi tên HS_* nên tên khai trong bảng là HS_TRI_THUC_THEO_NGHIA —
 *  cả hai tên đều bật được, và bảng cờ khai đúng đoạn đọc cả hai (chungCu.doan). */
const batTimNghia = () => process.env.HS_TRI_THUC_THEO_NGHIA === 'on' || process.env.TRI_THUC_THEO_NGHIA === 'on';

/**
 * cuaVaoMoRong(cum): cửa vào đã mở rộng.
 * - Khớp CHỮ trước (cuaVao). CỜ TẮT → trả y hệt cuaVao, không thêm trường nào (byte-for-byte).
 * - Cờ BẬT và khớp chữ ra ÍT HƠN `nguongChu` (3) thực thể → bổ sung bằng TÌM NGHĨA.
 * - Mỗi thực thể trả về ghi rõ `timBang: 'chu' | 'nghia'` và `diem` (null nếu thực thể không có trong chỉ mục).
 * LUẬT CỨNG (M-88): thực thể tìm bằng NGHĨA chỉ là CỬA VÀO — không bao giờ được dùng để chốt mã.
 */
async function cuaVaoMoRong(cum, { chuong, thuMuc = GOC, gioiHan = 20, nguongChu = 3, nguongNghia = 5, batNghia = null, timNghia = null, embedder } = {}) {
  const r = cuaVao(String(cum || '').normalize('NFC').trim(), { chuong, thuMuc, gioiHan });
  const bat = batNghia === null ? batTimNghia() : !!batNghia;
  if (!bat) return r;
  const chs = (chuong != null ? [String(chuong).padStart(2, '0')] : cacChuong(thuMuc));
  const idxs = chs.map((ch) => ({ ch, idx: napChiMucE5(ch, { thuMuc }) })).filter((x) => x.idx);
  // Nhúng câu hỏi MỘT lần: dùng lại cho điểm của thực thể khớp chữ VÀ cho tìm nghĩa.
  let vec = null;
  if (idxs.length) { try { vec = await embedCau(String(cum || '').trim().slice(0, 600), { embedder }); } catch { vec = null; } }
  const diemCua = (id) => {
    if (!vec) return null;
    let tot = null;
    for (const x of idxs) {
      const d = diemCaoNhat(vec, x.idx.the?.[id]);
      if (d !== null && (tot === null || d > tot)) tot = d;
    }
    return tot;
  };
  const thucThe = (r.thucThe || []).map((e) => ({ ...e, timBang: 'chu', diem: diemCua(e.id) }));
  const daCo = new Set(thucThe.map((e) => e.id));
  if (thucThe.length < nguongChu) {
    // Lỗi mô hình / thiếu chỉ mục → KHÔNG thêm gì, cửa vào khớp chữ như cũ.
    let nghia = [];
    try { nghia = await (timNghia || timThucTheoNghia)(cum, { chuong, thuMuc, gioiHan: nguongNghia, vec, embedder }); }
    catch { nghia = []; }
    for (const g of nghia) {
      if (daCo.has(g.id)) continue;
      daCo.add(g.id);
      // Tra thực thể ở TỆP CỦA CHÍNH NÓ (thực thể nghĩa có thể thuộc chương khác) — không lấy "chương đầu tiên".
      const tt = napThucThe(g.chuong || chs[0] || chuong, { thuMuc }).find((x) => x.id === g.id);
      thucThe.push({
        id: g.id, ten: g.ten || tt?.ten || '', ngon: tt?.ngon || 'en', nguon: tt?.nguon || null,
        khop: [], lopKhop: 'HUONG_DAN', vaCham: false, thuoc: tt?.thuoc || [], dinhNghia: tt?.dinhNghia || [],
        chot: tt?.chot || null, timBang: 'nghia', diem: g.diem ?? null,
      });
    }
  }
  return { ...r, thucThe };
}

module.exports = {
  napThucThe, timThucThe, cuaVao, datLai, chuanKhop,
  napChiMucE5, timThucTheoNghia, cuaVaoMoRong, batTimNghia,
};
