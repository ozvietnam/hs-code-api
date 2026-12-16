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

// ── Đưa túi vào D1 của Đạo 2 (bảng d2_chi_muc, không đổi lược đồ) ──────────────────────────────────────────────────────────
// Khoá D1 mang tiền tố 'hs:' ('hs:meta', 'hs:c:<n>', 'hs:n:<n>'). Khoá chỉ mục ngược của Đạo 2 chỉ gồm chữ, số, chữ Hán và dấu
// cách (RE_TOKEN_CHI_MUC) nên không bao giờ trùng tiền tố này.
const TIEN_TO_D1 = 'hs:';
const KHOA_META_D1 = 'hs:meta';
const RE_KHOA_D1 = /^hs:(?:meta|[cn]:\d{1,6})$/;
const khoaD1CuaTui = (khoaTui) => `${TIEN_TO_D1}${khoaTui}`;

/** Các dòng D1 của gói: [{ khoa, noiDung }] xếp theo khoá, dòng meta đứng đầu. */
function dongD1TuGoiHoSo(goi) {
  const ra = [{ khoa: KHOA_META_D1, noiDung: JSON.stringify(goi.meta) }];
  const ds = [...goi.tui.keys()].sort();
  for (const k of ds) ra.push({ khoa: khoaD1CuaTui(k), noiDung: JSON.stringify(goi.tui.get(k)) });
  return ra;
}

/**
 * Nguồn hồ sơ chữ đọc túi từ Đạo 2 (Worker /ho-so-tui hoặc bản cục bộ). `docTui(dsKhoaD1)` là hàm async trả object
 * { khoaD1: túi } (khoá không có thì bỏ). Hàm chấm của hồ sơ là đồng bộ, nên trước mỗi lượt gọi `napTruoc(dsMoTa)` để nạp đủ túi
 * của mọi mô tả sẽ chấm; túi đã nạp được giữ lại cho các lượt sau. Túi bị đọc mà chưa nạp thì đếm vào `thongKe.soTuiChuaNap`
 * (phải bằng 0; khác 0 nghĩa là bên gọi quên nạp trước và điểm sẽ thiếu).
 */
function taoNguonHoSoChuTuDao2({ docTui }) {
  const daNap = new Map();
  const thongKe = { soLanNap: 0, soTuiNap: 0, soTuiChuaNap: 0 };
  let meta = null;
  let hoSo = null;
  const coKhoa = (o, k) => Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
  async function napTruoc(dsMoTa = []) {
    if (!meta) {
      // Meta nạp riêng một lần: số túi (soTui) quyết định khoá túi nên phải có trước khi tính túi cần đọc.
      thongKe.soLanNap += 1;
      const kq = (await docTui([KHOA_META_D1])) || {};
      const m = coKhoa(kq, KHOA_META_D1) ? kq[KHOA_META_D1] : null;
      if (!m || !Number.isInteger(m.soTui) || m.soTui < 1) throw new Error('Đạo 2 thiếu dòng hs:meta của hồ sơ chữ');
      meta = m;
    }
    const can = new Set();
    for (const moTa of Array.isArray(dsMoTa) ? dsMoTa : [dsMoTa]) {
      for (const k of cacTuiCanDoc(moTa, meta.soTui)) {
        const kd = khoaD1CuaTui(k);
        if (!daNap.has(kd)) can.add(kd);
      }
    }
    if (can.size) {
      thongKe.soLanNap += 1;
      const dsCan = [...can];
      const kq = (await docTui(dsCan)) || {};
      for (const kd of dsCan) {
        daNap.set(kd, coKhoa(kq, kd) ? kq[kd] : null);
        thongKe.soTuiNap += 1;
      }
    }
    if (!hoSo) {
      hoSo = taoHoSoChuTuGoi({
        meta,
        layTui: (k) => {
          const kd = khoaD1CuaTui(k);
          if (!daNap.has(kd)) { thongKe.soTuiChuaNap += 1; return null; }
          return daNap.get(kd);
        },
      });
    }
    return hoSo;
  }
  return { napTruoc, layHoSo: () => hoSo, thongKe };
}

module.exports = {
  SO_TUI_MAC_DINH, bamFnv1a, dongGoiHoSoChuCf, cacTuiCanDoc, taoHoSoChuTuGoi,
  TIEN_TO_D1, KHOA_META_D1, RE_KHOA_D1, khoaD1CuaTui, dongD1TuGoiHoSo, taoNguonHoSoChuTuDao2,
};
