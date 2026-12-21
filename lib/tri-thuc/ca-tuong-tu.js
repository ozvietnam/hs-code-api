'use strict';
/**
 * lib/tri-thuc/ca-tuong-tu.js — Tìm "ca tương tự" trong kho phán quyết phân loại quốc tế (lớp TIEN_LE).
 *
 * Kho: data/phan-quyet/ebti-en/<chương>.jsonl.gz (EBTI của Liên minh châu Âu, bản tiếng Anh, CC BY 4.0).
 * Cách tìm: BM25 trên chữ tiếng Anh (mô tả hàng + từ khoá của phán quyết), câu hỏi là tên/mô tả hàng TIẾNG ANH.
 * Tất định: 0 LLM, 0 mạng, không ghi data/. Nạp lười (chỉ khi gọi lần đầu).
 *
 * VAI TRÒ: chỉ là TÍN HIỆU tham khảo (án lệ nước ngoài, không ràng buộc Hải quan Việt Nam). Không module nào được
 * dùng kết quả này để tự chốt nhóm / phân nhóm (L3); đường khách chỉ đọc sau cờ HS_CA_TUONG_TU (mặc định tắt).
 * Mã của phán quyết theo phiên bản HS lúc cấp (`hsBan`); bỏ phiếu nhóm 4 số chỉ là gợi ý để đối chiếu.
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const THU_MUC_MAC_DINH = path.join(__dirname, '..', '..', 'data', 'phan-quyet', 'ebti-en');
const K1 = 1.2;
const B = 0.75;
const TRAN_MO_TA = 700;

/** Cờ đường khách: mặc định tắt. */
const coCaTuongTu = () => /^(1|on|true|yes)$/i.test(String(process.env.HS_CA_TUONG_TU ?? '').trim());

// Từ chức năng và từ khuôn mẫu của văn bản phán quyết: không mang nghĩa hàng.
const TU_DUNG = new Set(('a an the of and or for with without to in on at by from as is are be been being it its this that these those '
  + 'which who whom whose than then into onto per via not no other others such only also each any all both either neither '
  + 'product products article articles goods item items type types kind used use using made consisting consists composed '
  + 'presented imported importation import classification classified tariff heading subheading code cn taric gir girs rule rules '
  + 'note notes chapter section approx approximately mm cm m kg g ml l x pcs pieces piece set sets unit units size sizes '
  + 'description described see example e g ie etc can may has have having being one two three four five').split(/\s+/));

/** Tách từ tiếng Anh: chữ thường, bỏ dấu, bỏ số đơn lẻ, gộp số nhiều đơn giản (-s, -es, -ies). */
function tachTu(s) {
  const ra = [];
  const tho = String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z][a-z0-9-]*/g) || [];
  for (let t of tho) {
    t = t.replace(/-+$/g, '');
    if (t.length < 2 || TU_DUNG.has(t)) continue;
    if (t.length > 4 && t.endsWith('ies')) t = `${t.slice(0, -3)}y`;
    else if (t.length > 4 && /(sses|shes|ches|xes)$/.test(t)) t = t.slice(0, -2);
    else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us')) t = t.slice(0, -1);
    if (t.length < 2 || TU_DUNG.has(t)) continue;
    ra.push(t);
  }
  return ra;
}

let KHO = null; // { thuMuc, ds: [{so,hs6,hsBan,conHieuLuc,moTa,tuKhoa,lyDo}], dai: Int32Array, tb, chiMuc: Map(tu -> [[i,tf]...]) }

function napKho(thuMuc = THU_MUC_MAC_DINH, { lapTuKhoa = 2 } = {}) {
  if (KHO && KHO.thuMuc === thuMuc && KHO.lapTuKhoa === lapTuKhoa) return KHO;
  const ds = [];
  const chiMuc = new Map();
  const dai = [];
  let tong = 0;
  const tep = fs.existsSync(thuMuc) ? fs.readdirSync(thuMuc).filter((f) => /^\d{2}\.jsonl\.gz$/.test(f)).sort() : [];
  for (const f of tep) {
    const dong = zlib.gunzipSync(fs.readFileSync(path.join(thuMuc, f))).toString('utf8').split('\n');
    for (const l of dong) {
      if (!l) continue;
      let x; try { x = JSON.parse(l); } catch { continue; }
      if (!/^\d{6}$/.test(String(x.hs6 || ''))) continue;
      const i = ds.length;
      const tuKhoa = Array.isArray(x.tuKhoa) ? x.tuKhoa : [];
      ds.push({ so: x.so, hs6: x.hs6, hsBan: x.hsBan || null, conHieuLuc: Boolean(x.conHieuLuc), moTa: String(x.moTa || '').slice(0, TRAN_MO_TA), tuKhoa, lyDo: x.lyDo ? String(x.lyDo).slice(0, 400) : null });
      const tu = tachTu(`${x.moTa || ''} ${Array(Math.max(1, lapTuKhoa)).fill(tuKhoa.join(' ')).join(' ')}`);
      dai.push(tu.length); tong += tu.length;
      const dem = new Map();
      for (const t of tu) dem.set(t, (dem.get(t) || 0) + 1);
      for (const [t, tf] of dem) {
        let p = chiMuc.get(t); if (!p) { p = []; chiMuc.set(t, p); }
        p.push(i, tf);
      }
    }
  }
  KHO = { thuMuc, lapTuKhoa, ds, dai: Int32Array.from(dai), tb: ds.length ? tong / ds.length : 0, chiMuc };
  return KHO;
}

/**
 * Tìm k phán quyết gần nhất cho câu tiếng Anh. Trả [{ so, hs6, hsBan, conHieuLuc, diem, moTa, lyDo }].
 * tuyChon.boQua: Set số phán quyết cần bỏ (để đo kiểu giữ-lại-một).
 */
function timCaTuongTu(cauEn, { k = 20, thuMuc, boQua = null, lapTuKhoa = 2, heSoMoi = 1 } = {}) {
  const kho = napKho(thuMuc, { lapTuKhoa });
  const N = kho.ds.length;
  if (!N) return [];
  const q = [...new Set(tachTu(cauEn))];
  if (!q.length) return [];
  const diem = new Map();
  for (const t of q) {
    const p = kho.chiMuc.get(t); if (!p) continue;
    const df = p.length / 2;
    const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
    for (let j = 0; j < p.length; j += 2) {
      const i = p[j]; const tf = p[j + 1];
      const s = idf * ((tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * kho.dai[i]) / kho.tb)));
      diem.set(i, (diem.get(i) || 0) + s);
    }
  }
  if (heSoMoi !== 1) for (const [i, v] of diem) if (/^HS20(17|22)$/.test(kho.ds[i].hsBan || '')) diem.set(i, v * heSoMoi);
  const xep = [...diem].filter(([i]) => !(boQua && boQua.has(kho.ds[i].so))).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, k);
  return xep.map(([i, s]) => ({ ...kho.ds[i], diem: Math.round(s * 1000) / 1000 }));
}

/**
 * Gộp phiếu theo nhóm 4 số (hoặc 6 số) từ danh sách ca, trọng số = điểm BM25. Trả [{ ma, phieu, tyLe, soCa, viDu: [so...] }]
 * sắp giảm dần. tyLe là phần của tổng điểm (0..1).
 */
function gopPhieu(dsCa, { cap = 4 } = {}) {
  const gop = new Map(); let tong = 0;
  for (const c of dsCa) {
    const ma = String(c.hs6).slice(0, cap);
    const g = gop.get(ma) || { ma, phieu: 0, soCa: 0, viDu: [] };
    g.phieu += c.diem; g.soCa += 1; if (g.viDu.length < 3) g.viDu.push(c.so);
    gop.set(ma, g); tong += c.diem;
  }
  return [...gop.values()].map((g) => ({ ...g, phieu: Math.round(g.phieu * 1000) / 1000, tyLe: tong ? Math.round((g.phieu / tong) * 1000) / 1000 : 0 }))
    .sort((a, b) => b.phieu - a.phieu || a.ma.localeCompare(b.ma));
}

// ── Tìm theo NGHĨA (tuỳ chọn): vector e5-small Int8 dựng bởi scripts/phan-quyet/nhung-ebti.mjs. Câu hỏi tiếng gì cũng được. ──
let VEC = null; // { tienTo, n, chieu, v: Int8Array }

/**
 * Nạp vector (<tienTo>.json + <tienTo>.vec). Thiếu tệp (chưa dựng, vì tệp không commit) hoặc kho rỗng → null.
 * Thứ tự phải khớp napKho(); lệch → ném lỗi (dữ liệu hỏng, không được im lặng dùng sai).
 */
function napVec(tienTo, { thuMuc } = {}) {
  if (!tienTo) return null;
  if (VEC && VEC.tienTo === tienTo) return VEC;
  const kho = napKho(thuMuc);
  if (!kho.ds.length || !fs.existsSync(`${tienTo}.json`) || !fs.existsSync(`${tienTo}.vec`)) return null;
  const dau = JSON.parse(fs.readFileSync(`${tienTo}.json`, 'utf8'));
  const buf = fs.readFileSync(`${tienTo}.vec`);
  const n = dau.n; const chieu = dau.chieu;
  if (n !== kho.ds.length || buf.length !== n * chieu || dau.so[0] !== kho.ds[0].so || dau.so[n - 1] !== kho.ds[n - 1].so) {
    throw new Error(`vector không khớp kho (${n} / ${kho.ds.length})`);
  }
  VEC = { tienTo, n, chieu, v: new Int8Array(buf.buffer, buf.byteOffset, buf.length) };
  return VEC;
}

/** Nhúng câu hỏi bằng mô hình dùng chung của lib/embed-pool.js. Trả Float32Array đã chuẩn hoá. */
async function nhungCau(cau) {
  const { khoiTaoModel } = require('../embed-pool');
  const e = await khoiTaoModel();
  const o = await e([`query: ${String(cau || '').slice(0, 500)}`], { pooling: 'mean', normalize: true });
  return Float32Array.from(o.data);
}

/**
 * k ca gần nhất theo cosine giữa vector câu hỏi và vector phán quyết. diem = cosine (xấp xỉ, Int8).
 * Chưa có vector, k không dương, qVec null / lệch độ dài / chứa NaN hoặc bằng 0 → []. Ca trong boQua bị bỏ TRƯỚC khi xếp (vẫn trả đủ k nếu kho đủ).
 */
function timTheoNghia(qVec, { k = 20, tienTo, thuMuc, boQua = null } = {}) {
  const kk = Math.floor(Number(k));
  if (!(kk > 0)) return [];
  const V = napVec(tienTo, { thuMuc });
  if (!V) return [];
  if (!qVec || typeof qVec.length !== 'number' || qVec.length !== V.chieu) return [];
  const kho = napKho(thuMuc);
  let chuan = 0; for (let j = 0; j < V.chieu; j += 1) chuan += qVec[j] * qVec[j];
  chuan = Math.sqrt(chuan);
  if (!Number.isFinite(chuan) || !(chuan > 0)) return [];
  const top = []; // [diem, i], tăng dần, giữ kk lớn nhất
  for (let i = 0; i < V.n; i += 1) {
    if (boQua && boQua.has(kho.ds[i].so)) continue;
    let s = 0; const o = i * V.chieu;
    for (let j = 0; j < V.chieu; j += 1) s += qVec[j] * V.v[o + j];
    s /= 127 * chuan;
    if (top.length < kk) { top.push([s, i]); if (top.length === kk) top.sort((a, b) => a[0] - b[0]); continue; }
    if (s <= top[0][0]) continue;
    top[0] = [s, i];
    for (let a = 0; a + 1 < top.length && top[a][0] > top[a + 1][0]; a += 1) { const t = top[a]; top[a] = top[a + 1]; top[a + 1] = t; }
  }
  return top.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([s, i]) => ({ ...kho.ds[i], diem: Math.round(s * 10000) / 10000 }));
}

/**
 * Ứng viên nhóm 4 số từ phán quyết cho đường phân loại (engine-loop gather, sau cờ HS_CA_TUONG_TU).
 * Câu hỏi = tên hàng TIẾNG ANH (vòng 1 đã đọc ra). Chỉ giữ nhóm có phần phiếu từ nguongTyLe. Trả null nếu không có gì.
 */
function ungVienTuPhanQuyet(tenEn, { k = 20, top = 3, nguongTyLe = 0.15, thuMuc } = {}) {
  const cau = String(tenEn || '').trim();
  if (!cau) return null;
  const ca = timCaTuongTu(cau, { k, thuMuc });
  if (!ca.length) return null;
  const nhom4 = gopPhieu(ca, { cap: 4 }).filter((g) => g.tyLe >= nguongTyLe).slice(0, top)
    .map((g) => ({ ma: g.ma, tyLe: g.tyLe, soCa: g.soCa, viDu: g.viDu }));
  if (!nhom4.length) return null;
  const theoSo = new Map(ca.map((c) => [c.so, c]));
  const viDu = nhom4.map((g) => theoSo.get(g.viDu[0])).filter(Boolean)
    .map((c) => ({ so: c.so, hs6: c.hs6, hsBan: c.hsBan, moTa: c.moTa.slice(0, 220) }));
  return { cau, nhom4, viDu, nguon: 'EBTI (Liên minh châu Âu, CC BY 4.0)' };
}

/** Khối chữ cho gói hồ sơ: ghi rõ là án lệ nước ngoài tham khảo, không phải căn cứ. */
function dongGoi(kq) {
  if (!kq || !kq.nhom4?.length) return '';
  const dong = [
    `PHIẾU PHÁN QUYẾT EU (EBTI — án lệ nước ngoài, CHỈ THAM KHẢO, không ràng buộc Hải quan Việt Nam, KHÔNG phải căn cứ; mã theo phiên bản HS lúc cấp) cho tên tiếng Anh "${kq.cau.slice(0, 120)}":`,
    ...kq.nhom4.map((g) => `  - nhóm ${g.ma}: ${g.soCa} ca gần, phần phiếu ${g.tyLe}`),
    ...kq.viDu.map((v) => `  · ví dụ ${v.so} (${v.hs6}, ${v.hsBan || '?'}): ${v.moTa}`),
  ];
  return dong.join('\n');
}

function datLai() { KHO = null; VEC = null; }

module.exports = { coCaTuongTu, tachTu, napKho, timCaTuongTu, gopPhieu, napVec, nhungCau, timTheoNghia, ungVienTuPhanQuyet, dongGoi, datLai };
