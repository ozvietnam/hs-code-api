'use strict';
/**
 * lib/cloudflare/ho-so-chu-cf.js — Hồ sơ chữ (lib/tri-thuc/ho-so-chu.js) đóng gói cho Đạo 2 Cloudflare (#3122, ADR-0022).
 *
 * Chỉ mục BM25 chương và nhóm của hồ sơ chữ được xuất nguyên (cụm → [tài liệu, tần suất, …] đúng thứ tự cộng điểm), rồi gom cụm vào
 * `soTui` túi theo băm FNV-1a 32 bit (tính đồng bộ được trong Worker). Mỗi túi là một dòng D1. Hàm chấm dưới đây lặp lại đúng công
 * thức của `taoChiMuc().cham` (K1, B, HE_CUM, thứ tự cộng, làm tròn, cách xếp) nên điểm trùng nhà từng số; bộ test so cả ba hàm.
 * Tất định, 0 LLM, 0 mạng, không ghi data/.
 */
const { cacCum, K1, B, HE_CUM, DAI_MO_TA, HE_NEN_CHUONG } = require('../tri-thuc/ho-so-chu');

const SO_TUI_MAC_DINH = 16384;

function bamFnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
const tuiCua = (loai, cum, soTui) => `${loai}:${bamFnv1a(cum) % soTui}`;

/**
 * Đóng gói từ `hoSo.xuatChiMuc()`. Trả { meta, tui } với meta = { soTui, chuong: { ma, dai, daiTb }, nhom: {…} } và tui là Map
 * khoá túi ('c:<n>' cho chương, 'n:<n>' cho nhóm) → { [cụm]: [tài liệu, tần suất, …] }.
 */
function dongGoiHoSoChuCf(chiMuc, { soTui = SO_TUI_MAC_DINH } = {}) {
  const tui = new Map();
  const meta = { soTui };
  for (const [loai, ten] of [['c', 'chuong'], ['n', 'nhom']]) {
    const cm = chiMuc[ten];
    meta[ten] = { ma: cm.ma, dai: cm.dai, daiTb: cm.daiTb };
    for (const [c, ds] of cm.cum) {
      const k = tuiCua(loai, c, soTui);
      let o = tui.get(k);
      if (!o) { o = {}; tui.set(k, o); }
      o[c] = ds;
    }
  }
  return { meta, tui };
}

/** Khoá các túi cần đọc để chấm một mô tả (để Worker nạp trước, theo lô). */
function cacTuiCanDoc(moTa, soTui = SO_TUI_MAC_DINH) {
  const ra = new Set();
  for (const c of new Set(cacCum(String(moTa == null ? '' : moTa).slice(0, DAI_MO_TA)))) {
    ra.add(tuiCua('c', c, soTui));
    ra.add(tuiCua('n', c, soTui));
  }
  return [...ra];
}

/**
 * Dựng đối tượng hồ sơ chữ từ gói: `layTui(khoa)` trả túi (đồng bộ; ở nhà đọc Map, trong Worker đọc túi đã nạp trước) hoặc null.
 * Cùng chữ ký với đối tượng của `dungHoSoChu` (chamChuong, chamNhom, chamNhomTheoChuong) để cắm vào `datNguonHoSoChu`.
 */
function taoHoSoChuTuGoi({ meta, layTui }) {
  const soTui = meta.soTui;
  function cham(loai, m, moTa, soTraVe) {
    const N = m.ma.length;
    if (!N) return [];
    const diem = new Float64Array(N);
    for (const c of new Set(cacCum(String(moTa == null ? '' : moTa).slice(0, DAI_MO_TA)))) {
      const t = layTui(tuiCua(loai, c, soTui));
      const ds = t && Object.prototype.hasOwnProperty.call(t, c) ? t[c] : null;
      if (!ds) continue;
      const soTl = ds.length / 2;
      const idf = Math.log(1 + (N - soTl + 0.5) / (soTl + 0.5));
      const he = HE_CUM[c.split(' ').length] || 1;
      for (let k = 0; k < ds.length; k += 2) {
        const i = ds[k]; const f = ds[k + 1];
        diem[i] += idf * he * (f * (K1 + 1)) / (f + K1 * (1 - B + B * (m.dai[i] / m.daiTb)));
      }
    }
    const xep = [];
    for (let i = 0; i < N; i += 1) if (diem[i] > 0) xep.push([m.ma[i], diem[i]]);
    xep.sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1));
    return xep.slice(0, soTraVe).map(([ma, d]) => ({ ma, diem: Math.round(d * 100) / 100 }));
  }
  return {
    nguon: ['GOI_5_DAO'],
    chamChuong: (moTa, soTraVe = 12) => cham('c', meta.chuong, moTa, soTraVe).map((x) => ({ ma2: x.ma, diem: x.diem })),
    chamNhom: (moTa, soTraVe = 40) => cham('n', meta.nhom, moTa, soTraVe).map((x) => ({ ma4: x.ma, diem: x.diem })),
    chamNhomTheoChuong: (moTa, soTraVe = 60) => {
      const dn = cham('n', meta.nhom, moTa, 5000);
      if (!dn.length) return [];
      const dc = cham('c', meta.chuong, moTa, 200);
      const caoN = dn[0].diem || 1;
      const caoC = (dc[0] && dc[0].diem) || 1;
      const diemC = new Map(dc.map((x) => [x.ma, x.diem / caoC]));
      return dn.map((x) => ({ ma4: x.ma, diem: (x.diem / caoN) * (HE_NEN_CHUONG + (diemC.get(x.ma.slice(0, 2)) || 0)) }))
        .sort((a, b) => (b.diem - a.diem) || (a.ma4 < b.ma4 ? -1 : 1)).slice(0, soTraVe);
    },
  };
}

module.exports = { SO_TUI_MAC_DINH, bamFnv1a, dongGoiHoSoChuCf, cacTuiCanDoc, taoHoSoChuTuGoi };
