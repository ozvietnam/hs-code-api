/**
 * lib/tien-le-thay-the.js — TB-TCHQ đã bị Hải quan sửa đổi, thay thế. Nơi ghi duy nhất: trường `biThay` (thông báo cũ) và `thayTheCanCu`
 * (thông báo mới) của data/luat-goc/thong-bao.jsonl. Ai cần biết thông báo nào đã bị thay thì gọi danhSach() ở đây, không tự gộp (#3342).
 *
 * Kho tiền lệ (data/precedents.json) gộp từ nhiều nguồn cộng đồng nên giữ cả TB cũ lẫn TB thay thế nó như hai tiền lệ ngang
 * nhau (vd 293/TB-TCHQ xếp 3004.20.91, bị 2719/TB-TCHQ thay bằng 3004.20.71). Lúc chạy, TB cũ không được trích làm căn cứ.
 *
 * Khớp theo số hiệu VÀ năm: số hiệu TB lặp lại mỗi năm (6449/TB-TCHQ năm 2023 bị thay; 6449/TB-TCHQ năm 2024 là thông báo
 * khác). Bản ghi không có ngày lẫn năm ⇒ không khớp (sai an toàn: giữ lại hơn là bỏ nhầm).
 *
 * Không sửa precedents.json: bảng hiệu chỉnh (lib/ho-so/hieu-chinh.js) và tín hiệu lát 1 trỏ vị trí bản ghi trong tệp.
 * Tắt khẩn cấp: HS_LOC_TB_THAY_THE=false.
 */
const fs = require('fs');
const path = require('path');
const { loadJson } = require('./data-cache');
const { dataReadPath } = require('./data-paths');

const chuanSo = (s) => String(s || '').replace(/\s+/g, '').toUpperCase();
const LY_DO_MA_DA_BIET_GOP = 'mã đã bị gộp trong biểu thuế hiện hành';
const RESIDUAL_RE = /^(loại khác|loại kh[aá]c|khác)\b/i;

let _ds = null;
let _bieu = null;

/** Khoá "số hiệu|năm" của một thông báo; null khi thiếu số hoặc thiếu năm. `ngay`: ngày ISO hoặc năm. */
function khoaTb(so, ngay) {
  const nam = /^\d{4}/.exec(String(ngay || ''));
  return so && nam ? `${chuanSo(so)}|${nam[0]}` : null;
}

/** Mọi cặp thay thế kho ghi, mỗi thông báo cũ một mục: { khoa, cu: {soHieu, ngay, ma}, moi: {soHieu, ngay, ma}, canCu: {trich, url} }. Thông báo không có trong kho thì `ma` null. */
function danhSach() {
  if (_ds) return _ds;
  const cap = new Map();
  try {
    const dong = fs.readFileSync(dataReadPath('luat-goc', 'thong-bao.jsonl'), 'utf8').split('\n')
      .filter((l) => l.includes('"thayTheCanCu":[{') || l.includes('"biThay":[{')).map((l) => JSON.parse(l));
    const nut = new Map(dong.map((t) => [khoaTb(t.so, t.ngay || t.nam), t]));
    const dau = (x) => ({ soHieu: x.so, ngay: x.ngay, ma: nut.get(khoaTb(x.so, x.ngay))?.maLucBanHanh || null });
    // `canCu` là địa chỉ nơi chép câu trích, hoặc "toàn văn…" khi chép từ chính thông báo mới.
    const them = (cu, moi, { trich, canCu }) => {
      const khoa = khoaTb(cu.so, cu.ngay);
      const url = /^https?:/.test(canCu) ? canCu : nut.get(khoaTb(moi.so, moi.ngay))?.nguon?.url || null;
      if (!cap.has(khoa)) cap.set(khoa, { khoa, cu: dau(cu), moi: dau(moi), canCu: { trich, url } });
    };
    for (const t of dong) {
      for (const cu of t.thayTheCanCu || []) them(cu, t, cu);
      for (const moi of t.biThay || []) them(t, moi, moi);
    }
    if (!cap.size) throw new Error('không có cặp thay thế nào');
  } catch (e) {
    cap.clear();
    console.error(new Date().toISOString(), 'tien-le-thay-the: không đọc được danh sách thông báo đã bị thay, tiền lệ cũ sẽ KHÔNG bị lọc:', e.message);
  }
  _ds = [...cap.values()];
  return _ds;
}

function bieuHienHanh() {
  if (_bieu) return _bieu;
  let tax = {};
  try { tax = loadJson(dataReadPath('tax.json'), {}) || {}; } catch { tax = {}; }
  const active8 = new Set(Object.keys(tax).filter((k) => /^\d{8}$/.test(k)));
  const active6 = new Set([...active8].map((k) => k.slice(0, 6)));
  const active4 = new Set([...active8].map((k) => k.slice(0, 4)));
  const remap = new Map();
  try {
    const dir = process.env.HS_LEGACY_MAPPING_DIR || dataReadPath('legacy-hs-mapping');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
    for (const f of files) {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      for (const [old, v] of Object.entries(doc.mapping || {})) {
        const hsMoi = String(v?.hs_moi || '').trim();
        if (!/^\d{8}$/.test(old) || !/^\d{8}$/.test(hsMoi) || old === hsMoi) continue;
        if (!active8.has(hsMoi) || active8.has(old)) continue;
        const tenMoi = String(tax[hsMoi]?.vn || '').replace(/^[-\s]+/, '').trim();
        if (RESIDUAL_RE.test(tenMoi)) continue;
        if (!remap.has(old)) remap.set(old, hsMoi);
      }
    }
  } catch { /* không có thư mục mapping */ }
  _bieu = { active8, active6, active4, remap };
  return _bieu;
}

/**
 * Chuẩn hoá mã HS: nếu là mã 8 số đã chết trong biểu thuế hiện hành thì trả mã sống
 * (mã 8 số từ bảng remap đã kiểm, hoặc phân nhóm 6 số / nhóm 4 số còn sống) kèm cờ
 * `maDaBietGop: true` và `lyDoMaDaBietGop`. Không tự chế mã 8 số thay thế.
 */
function chuanMaSong(rawCode) {
  const raw = String(rawCode == null ? '' : rawCode).trim();
  const d = raw.replace(/\D/g, '');
  if (d.length !== 8) return { maSong: d || raw, maDaBietGop: false, lyDoMaDaBietGop: null, tuBangRemap: false };
  const { active8, active6, active4, remap } = bieuHienHanh();
  if (!active8.size || active8.has(d)) return { maSong: d, maDaBietGop: false, lyDoMaDaBietGop: null, tuBangRemap: false };
  const hsMoi = remap.get(d);
  if (hsMoi && active8.has(hsMoi)) {
    return { maSong: hsMoi, maDaBietGop: true, lyDoMaDaBietGop: LY_DO_MA_DA_BIET_GOP, tuBangRemap: true };
  }
  const maSong = active6.has(d.slice(0, 6)) ? d.slice(0, 6) : (active4.has(d.slice(0, 4)) ? d.slice(0, 4) : null);
  return { maSong, maDaBietGop: true, lyDoMaDaBietGop: LY_DO_MA_DA_BIET_GOP, tuBangRemap: false };
}

function lamSachConfusedWith(cw) {
  if (!Array.isArray(cw) || !cw.length) return { cw, daGop: false };
  let daGop = false;
  const out = [];
  const seen = new Set();
  for (const c of cw) {
    const ch = chuanMaSong(c);
    if (ch.maDaBietGop) {
      daGop = true;
      if (ch.maSong && !seen.has(ch.maSong)) {
        seen.add(ch.maSong);
        out.push(ch.maSong);
      }
    } else {
      const val = String(c);
      if (!seen.has(val)) {
        seen.add(val);
        out.push(c);
      }
    }
  }
  return { cw: daGop ? out : cw, daGop };
}

/** Tên người khai đặt: vế đứng trước phần cơ quan mô tả hàng, trước tên nhà sản xuất và trước chữ "mới 100". */
const tenKhaiBao = (ten) => String(ten || '').split(/ — | - | \| |,?\s+(?:nhà sản xuất|(?:hàng\s+)?mới 100)/iu)[0].trim();

/** Mục thay thế của một bản ghi tiền lệ, hoặc null. */
function thayTheCua(rec, ds = danhSach()) {
  const khoa = khoaTb(rec?.tbTchqNumber, rec?.issuedDate || rec?.year);
  return (khoa && ds.find((m) => m.khoa === khoa)) || null;
}

/** Tra các tiền lệ đã bị sửa đổi/thay thế có mã cũ (`cu.ma`), hoặc khoá mà kho để bản ghi bị bỏ, khớp `hs` (8 số chính xác hoặc tiền tố 4/6 số). */
function timTienLeBiThayTheoMa(hs, ds = danhSach()) {
  const d = String(hs || '').replace(/\D/g, '');
  if (d.length !== 4 && d.length !== 6 && d.length !== 8) return [];
  const out = [];
  // 814/TB-TCHQ ban hành ở 6810.91.00 nhưng kho còn để dưới 6810.91.10: tra mã nào mất bản ghi cũng phải thấy lời báo.
  const boDuoiMaNay = new Set(require('./data').precedentsBiThayThe.filter((b) => b.thayBoi && String(b.ma).startsWith(d)).map((b) => khoaTb(b.soHieu, b.ngay)));
  for (const m of Array.isArray(ds) ? ds : []) {
    const cuMa = String(m?.cu?.ma || '').replace(/\D/g, '');
    if (!cuMa.startsWith(d) && !boDuoiMaNay.has(m.khoa)) continue;
    out.push({
      cu: {
        soHieu: m.cu?.soHieu || '',
        ngay: m.cu?.ngay || null,
        ma: cuMa,
      },
      moi: {
        soHieu: m.moi?.soHieu || '',
        ngay: m.moi?.ngay || null,
        ma: String(m.moi?.ma || '').replace(/\D/g, '') || null,
      },
      canCu: m.canCu || null,
    });
  }
  return out;
}

/**
 * Thông báo mới thay thông báo cũ là cùng một mặt hàng, nên tra bằng tên bản cũ phải ra bản mới. Kho chép tên bản mới có khi bị cụt ("Thực - Theo hồ sơ…"): khi tên
 * khai báo của bản mới chỉ là khúc đầu của tên bản cũ thì nối cho đủ, trên bản sao. Phần cơ quan mô tả hàng giữ của bản mới, vì hai bản có thể tả khác nhau
 * (1900/TB-TCHQ tả "dạng cuộn", 657/TB-TCHQ tả "dạng ống"). Không bản ghi nào của thông báo mới có tên đủ thì mới nối, và chỉ nối một bản ghi.
 */
function noiTenBiCut(ds, { ten, thayBoi, ngayMoi }) {
  const cu = tenKhaiBao(ten);
  const moi = (ds || []).filter((r) => khoaTb(r.tbTchqNumber, r.issuedDate || r.year) === khoaTb(thayBoi, ngayMoi));
  const dau = (x, y) => x.toLowerCase().startsWith(y.toLowerCase());
  const cut = moi.find((r) => tenKhaiBao(r.productName) && dau(cu, tenKhaiBao(r.productName)));
  if (!cut || moi.some((r) => dau(tenKhaiBao(r.productName), cu))) return;
  ds[ds.indexOf(cut)] = { ...cut, productName: cu + cut.productName.trim().slice(tenKhaiBao(cut.productName).length) };
}

/**
 * Bản sao kho tiền lệ đã bỏ các TB bị thay thế và chặn mã 8 số đã chết trong biểu hiện hành.
 * Không đổi đối tượng gốc.
 * @returns {{ data: object, boRa: Array, maChetDaGop: Array }}
 */
function locHieuLuc(precedents, ds = danhSach()) {
  const boRa = [];
  const maChetDaGop = [];
  if (!precedents || typeof precedents !== 'object' || process.env.HS_LOC_TB_THAY_THE === 'false' || !ds.length) {
    return { data: precedents || {}, boRa, maChetDaGop };
  }
  const data = {};
  for (const [ma, list] of Object.entries(precedents)) {
    if (!Array.isArray(list)) { data[ma] = list; continue; }
    const kCheck = chuanMaSong(ma);
    const giu = [];
    for (const r of list) {
      const m = thayTheCua(r, ds);
      if (m) {
        boRa.push({
          ma,
          soHieu: r.tbTchqNumber,
          ngay: r.issuedDate || (r.year ? String(r.year) : null),
          ten: r.productName,
          thayBoi: m.moi?.soHieu || '',
          maMoi: m.moi?.ma || null,
          ngayMoi: m.moi?.ngay || null,
          trich: m.canCu?.trich || null,
        });
        continue;
      }
      const { cw: cwClean, daGop: cwDaGop } = lamSachConfusedWith(r?.confusedWith);
      const oCheck = chuanMaSong(r?.outcome || ma);
      if (kCheck.maDaBietGop || oCheck.maDaBietGop) {
        const maSong = (oCheck.maDaBietGop ? oCheck.maSong : kCheck.maSong) || kCheck.maSong;
        const recDaGop = {
          ...r,
          ...(cwDaGop ? { confusedWith: cwClean } : {}),
          outcome: maSong,
          maSong,
          maDaBietGop: true,
          lyDoMaDaBietGop: LY_DO_MA_DA_BIET_GOP,
        };
        boRa.push({
          ma,
          soHieu: r?.tbTchqNumber,
          ngay: r?.issuedDate,
          maSong,
          maDaBietGop: true,
          lyDoMaDaBietGop: LY_DO_MA_DA_BIET_GOP,
        });
        maChetDaGop.push(recDaGop);
        continue;
      }
      if (cwDaGop) {
        giu.push({
          ...r,
          confusedWith: cwClean,
          maDaBietGop: true,
          lyDoMaDaBietGop: LY_DO_MA_DA_BIET_GOP,
        });
      } else {
        giu.push(r);
      }
    }
    if (giu.length) data[ma] = giu;
  }
  for (const b of boRa) if (b.thayBoi) noiTenBiCut(data[b.maMoi], b);
  return { data, boRa, maChetDaGop };
}

function reset() { _ds = null; _bieu = null; }

module.exports = {
  danhSach,
  khoaTb,
  tenKhaiBao,
  thayTheCua,
  timTienLeBiThayTheoMa,
  locHieuLuc,
  chuanMaSong,
  lamSachConfusedWith,
  LY_DO_MA_DA_BIET_GOP,
  reset,
};
