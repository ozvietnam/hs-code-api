// lib/tri-thuc/lien-tuong.js — M-86: LÕI LIÊN TƯỞNG (Móng v2, hướng C của ADR-0013).
// Đồ thị có trọng số trên các nút luật; xếp hạng bằng PageRank cá nhân hoá theo hạt giống.
// Đồ thị dựng MỘT LẦN rồi giữ trong bộ nhớ (bài học từ oz-cortex): không dựng lại mỗi lượt hỏi.
// Tất định, không LLM, không mạng, không ghi data/.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { nap } = require('./ghim-toa-do');
const { timCau } = require('./chi-muc');
const { docKhoLuatGoc, dungDoThiDanChieu } = require('../do-thi/dan-chieu');

const GOC_LUAT = path.join(__dirname, '..', '..', 'data', 'luat-goc');
const THU_MUC_NGHIA_CANH = path.join(GOC_LUAT, 'nghia-canh');

const ALPHA = 0.85;
const MAX_VONG = 30;
const SAI_L1 = 1e-6;

const W_CHA = 1;
const W_CHU_GIAI = 1;
const W_NGHIA_CANH = 1.5;
const W_DAN_CHIEU = 1;

// Lớp 3 (cạnh có điều kiện) và lớp 4 (dẫn chiếu) là quan hệ CÓ CHIỀU: câu dẫn chiếu sang nút được dẫn.
// Đo được: nếu để vô hướng, các nút chú giải (nút lá, không có cạnh ra) hút giữ khối lượng PageRank
// và dìm nút biểu — bieu:392690 rơi xuống hạng 19..51 thay vì 13 (xem docs/mong-v2/lien-tuong.md §5.1).
const CHI_LOP_3_4 = true;

let DO_THI = null;

/** Nút cha của một câu: "nhom:3304:ct:12#1" -> "nhom:3304:ct:12". */
function nutCuaCau(idCau) {
  const i = String(idCau).lastIndexOf('#');
  return i < 0 ? String(idCau) : String(idCau).slice(0, i);
}

/** Nút biểu gần nhất có thật, bỏ dần chữ số cuối: 01051110 -> 0105111 -> ... -> 01. */
function bieuGanNhat(chuSo, banDoBieu) {
  for (let i = chuSo.length; i >= 2; i -= 1) {
    const cand = banDoBieu.get(chuSo.slice(0, i));
    if (cand) return cand;
  }
  return null;
}

/**
 * Quy một nút chú giải về nút biểu của nó.
 * nhom:XXXX:* -> bieu:XXXX · pn:XXXXXX:* -> bieu:XXXXXX · sen: và wco: -> bieu: gần nhất có thật · chuong:CC:* -> bieu:CC.
 */
function chuGiaiVeBieu(id, banDoBieu) {
  let m;
  if ((m = /^nhom:(\d{4}):/.exec(id))) return banDoBieu.get(m[1]) || null;
  if ((m = /^pn:(\d{6}):/.exec(id))) return banDoBieu.get(m[1]) || null;
  if ((m = /^sen:(\d{8}):/.exec(id))) return bieuGanNhat(m[1], banDoBieu);
  if ((m = /^wco:(\d{6}):/.exec(id))) return bieuGanNhat(m[1], banDoBieu);
  if ((m = /^chuong:(\d{2})(?::|$)/.exec(id))) return banDoBieu.get(m[1]) || null;
  return null;
}

/** Dựng đồ thị liên tưởng: nút + CSR kề dạng Float64Array, giữ trong bộ nhớ. */
function doThi() {
  if (DO_THI) return DO_THI;
  const batDau = Date.now();

  const van = nap().van;
  const ids = [...van.keys()].sort();
  const n = ids.length;
  const idx = new Map();
  for (let i = 0; i < n; i += 1) idx.set(ids[i], i);
  const banDoBieu = new Map();
  for (const id of ids) {
    if (id.startsWith('bieu:')) banDoBieu.set(id.slice(5), id);
  }

  const canh = new Map(); // khoa "a*2^20+b" -> trong so (theo chiều a -> b)
  const them = (aId, bId, w, haiChieu) => {
    if (!aId || !bId || aId === bId) return;
    const a = idx.get(aId);
    const b = idx.get(bId);
    if (a === undefined || b === undefined) return;
    const khoa = a * 1048576 + b;
    canh.set(khoa, (canh.get(khoa) || 0) + w);
    if (haiChieu) {
      const khoaNguoc = b * 1048576 + a;
      canh.set(khoaNguoc, (canh.get(khoaNguoc) || 0) + w);
    }
  };

  const kho = docKhoLuatGoc(GOC_LUAT, { coCau: true });

  // 1. Cấu trúc biểu: bieu:x nối với cha của nó trong bieu.jsonl. Vô hướng.
  // Chỉ cấu trúc BIỂU: nút khác loại (nhom/chuong/phan/gir) có `cha` riêng nhưng không thuộc lớp 1.
  for (const nut of kho.nut) {
    if (!nut.cha) continue;
    if (!nut.id.startsWith('bieu:')) continue;
    them(nut.cha, nut.id, W_CHA, true);
  }

  // 2. Chú giải thuộc nút: nhom/pn/sen/wco/chuong -> nút biểu. Vô hướng.
  for (const id of ids) {
    const dich = chuGiaiVeBieu(id, banDoBieu);
    if (dich) them(id, dich, W_CHU_GIAI, true);
  }

  // 3. Cạnh có điều kiện trong nghia-canh: câu `tu` quy về nút của nó, sang `den`.
  let soDongNghiaCanh = 0;
  if (fs.existsSync(THU_MUC_NGHIA_CANH)) {
    for (const tep of fs.readdirSync(THU_MUC_NGHIA_CANH).filter((f) => f.endsWith('.jsonl')).sort()) {
      const raw = fs.readFileSync(path.join(THU_MUC_NGHIA_CANH, tep), 'utf8');
      for (const dong of raw.split('\n')) {
        if (!dong.trim()) continue;
        let o;
        try { o = JSON.parse(dong); } catch { continue; }
        if (!o || !o.tu || !o.den) continue;
        soDongNghiaCanh += 1;
        them(nutCuaCau(o.tu), o.den, W_NGHIA_CANH, !CHI_LOP_3_4);
      }
    }
  }

  // 4. Dẫn chiếu rút bằng dan-chieu.js: nút của câu chứa dẫn chiếu, sang nút được dẫn.
  const doThiDanChieu = dungDoThiDanChieu({ nut: kho.nut, cau: kho.cau, khoNut: kho.khoNut });
  for (const c of doThiDanChieu.canh) {
    them(c.tuNut, c.den, W_DAN_CHIEU, !CHI_LOP_3_4);
  }

  // CSR: gom theo nút nguồn.
  const cap = [...canh.entries()].map(([khoa, w]) => ({
    a: Math.floor(khoa / 1048576),
    b: khoa % 1048576,
    w,
  }));
  cap.sort((x, y) => x.a - y.a || x.b - y.b);
  const deg = new Int32Array(n);
  for (const e of cap) deg[e.a] += 1;
  const outStart = new Int32Array(n + 1);
  for (let i = 0; i < n; i += 1) outStart[i + 1] = outStart[i] + deg[i];
  const outIdx = new Int32Array(cap.length);
  const outW = new Float64Array(cap.length);
  const outTongW = new Float64Array(n);
  const con = new Int32Array(n);
  for (const e of cap) {
    const p = outStart[e.a] + con[e.a];
    outIdx[p] = e.b;
    outW[p] = e.w;
    outTongW[e.a] += e.w;
    con[e.a] += 1;
  }

  DO_THI = {
    ids, idx, n, outStart, outIdx, outW, outTongW,
    soCanh: cap.length,
    soNutKho: kho.nut.length,
    soDongNghiaCanh,
    soCanhDanChieu: doThiDanChieu.canh.length,
    banDoBieu,
    msDung: Date.now() - batDau,
  };
  return DO_THI;
}

/**
 * PageRank cá nhân hoá: r <- (1-α)·s + α·Pᵀ·r, với s là phân bố hạt giống.
 * Lặp tối đa 30 vòng, dừng khi sai khác L1 < 1e-6. Khối lượng treo trả về hạt giống.
 */
function xepHang(hatGiong, { top = 20, chiBieu = true } = {}) {
  if (!Array.isArray(hatGiong)) throw new Error('NUT_KHONG_CO_THAT: hat giong phai la danh sach id');
  const g = doThi();
  const n = g.n;
  const hat = [];
  const daCo = new Set();
  for (const id of hatGiong) {
    const i = g.idx.get(id);
    if (i === undefined) throw new Error(`NUT_KHONG_CO_THAT: ${id}`);
    if (!daCo.has(i)) { daCo.add(i); hat.push(i); }
  }
  if (!hat.length) return { ketQua: [], vong: 0, saiL1: Infinity };

  const s = new Float64Array(n);
  for (const i of hat) s[i] = 1 / hat.length;

  let r = Float64Array.from(s);
  const rMoi = new Float64Array(n);
  let vong = 0;
  let saiL1 = Infinity;
  for (; vong < MAX_VONG; vong += 1) {
    rMoi.fill(0);
    let treo = 0;
    for (let i = 0; i < n; i += 1) {
      const ri = r[i];
      if (ri === 0) continue;
      const d0 = g.outStart[i];
      const d1 = g.outStart[i + 1];
      if (d1 === d0) { treo += ri; continue; }
      const phan = (ALPHA * ri) / g.outTongW[i];
      for (let k = d0; k < d1; k += 1) rMoi[g.outIdx[k]] += phan * g.outW[k];
    }
    const phu = 1 - ALPHA;
    for (const i of hat) rMoi[i] += phu * s[i] + ALPHA * treo * s[i];
    saiL1 = 0;
    for (let i = 0; i < n; i += 1) saiL1 += Math.abs(rMoi[i] - r[i]);
    r.set(rMoi);
    if (saiL1 < SAI_L1) { vong += 1; break; }
  }

  const bang = [];
  for (let i = 0; i < n; i += 1) {
    if (r[i] <= 0) continue;
    const id = g.ids[i];
    if (chiBieu && !id.startsWith('bieu:')) continue;
    bang.push({ id, diem: r[i] });
  }
  bang.sort((x, y) => (y.diem - x.diem) || (x.id < y.id ? -1 : 1));
  return { ketQua: bang.slice(0, top), vong, saiL1 };
}

/** Liên tưởng theo danh sách hạt giống (id nút). Trả [{id, diem}]. */
function lienTuong(hatGiong, { top = 20, chiBieu = true } = {}) {
  return xepHang(hatGiong, { top, chiBieu }).ketQua;
}

/** Liên tưởng từ một cụm tên hàng: hạt giống là các nút của câu mà chi-muc tìm được. */
function lienTuongTuCum(cum, { top = 20, chiBieu = true } = {}) {
  const dsCau = timCau(cum);
  const hat = dsCau.map((r) => r.nut);
  return xepHang(hat, { top, chiBieu }).ketQua;
}

function datLai() { DO_THI = null; }

module.exports = {
  doThi, lienTuong, lienTuongTuCum, xepHang, datLai,
  ALPHA, MAX_VONG, SAI_L1, CHI_LOP_3_4,
  W_CHA, W_CHU_GIAI, W_NGHIA_CANH, W_DAN_CHIEU,
};
