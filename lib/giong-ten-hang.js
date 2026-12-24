// lib/giong-ten-hang.js — ĐỘ GIỐNG TÊN HÀNG giữa hàng đang phân loại và tên hàng của một tiền lệ (TB-TCHQ / ý kiến WCO).
// #725 lỗi 46: "41 nguồn độc lập đồng thuận mã 85369094" đếm MỌI TB kết luận mã đó cho hàng khác (pinblock, POGO board,
// nắp chụp tụ…), còn ba TB cùng loại hàng (terminal đồng mạ thiếc bấm đầu dây → 85369012) thì máy không nhìn ra.
//
// Máy so bằng từ khoá, không AI, THẬN TRỌNG (đếm thiếu tốt hơn đếm oan — đây là tín hiệu, không phải căn cứ GIR/pháp lý):
//   1. DANH TỪ CHÍNH của hàng (2 âm tiết đầu tên hàng, lib/soat-luat-re.js#dauDanhTu, kể cả đồng nghĩa biểu thuế:
//      "chân pin"/"cos"/"terminal" là một loại "đầu nối" — lib/truong-dac-thu.js#moRongDongNghia) phải có trong tên tiền lệ;
//   2. ≥ NGUONG_PHU (60 %) số từ của TÊN LÕI tiền lệ (≤ 10 từ có nghĩa đầu tiên, bỏ nhãn "TM:", "Thành phần, cấu tạo…",
//      bỏ mã model có chữ số) có trong mô tả hàng, và ≥ NGUONG_CHUNG (3) từ chung.
// Ngưỡng đo trên ca #725-46 + bộ ca báo oan ở scripts/test-725-46-chot-sai.mjs: TB terminal cùng loại 0,7–0,8; TB khác loại
// cùng mã (pinblock, mạch in POGO, nắp chụp tụ) và đầu nối tròn/phích cắm (nhóm 85.36.69) không qua cổng danh từ hoặc < 0,3.

const { dauDanhTu, chuan, TU_DUNG } = require('./soat-luat-re');
const { moRongDongNghia } = require('./truong-dac-thu');

const NGUONG_PHU = 0.6;
const NGUONG_CHUNG = 3;
const TU_LOI_TOI_DA = 10;
const TU_LOI_MO_RONG = 18;

// Nhãn trình bày hay đứng đầu tên hàng trong TB (không nói gì về hàng).
const NHAN_TB = /(?:^|[\s|;.])(?:tm|tên gọi|tên hàng|tên thương mại|tên thương mại|thành phần,? cấu tạo,? công thức hóa học|thành phần,? cấu tạo,? công thức hoá học|cơ chế hoạt động,? cách thức sử dụng|theo hồ sơ (?:đề nghị )?xác định trước mã số,? thông tin mặt hàng như sau|thông tin do doanh nghiệp cung cấp tại đơn đề nghị xác định trước mã số)\s*:?/giu;

/** Tỷ lệ phần trăm thành phần trong mô tả (vd "59%", "95,2%"), bỏ "mới 100%" / "new 100%". */
function tyLePhanTram(s) {
  const sach = String(s || '').normalize('NFC').toLowerCase().replace(/\b(?:hàng\s+)?(?:mới|new)\s*100\s*%/gu, ' ');
  return [...new Set((sach.match(/\d+(?:[.,]\d+)?\s*%/gu) || []).map((x) => x.replace(/\s+/g, '').replace('.', ',')))];
}

/** Bỏ khúc có chữ số (mã model "SSF-01T-P1.4AB", "1000V", "16A") trước khi tách từ — từ vụn của mã model không phải từ về hàng. */
const boKhucSo = (s) => String(s || '').split(/\s+/).filter((w) => !/\d/.test(w)).join(' ');

/** Danh sách từ có nghĩa theo thứ tự (chữ thường, giữ dấu, bỏ từ dừng / chữ số / một ký tự). */
function tuCoNghia(s) {
  return chuan(boKhucSo(s)).split(' ').filter((w) => w.length >= 2 && !TU_DUNG.has(w));
}

/** Tên lõi của tiền lệ: bỏ nhãn trình bày, lấy ≤ TU_LOI_TOI_DA từ có nghĩa KHÁC NHAU đầu tiên (kèm từ đồng nghĩa biểu thuế). */
function tenLoi(ten) {
  const sachGoc = String(ten || '').normalize('NFC').toLowerCase().replace(NHAN_TB, ' ');
  // OZV-1707: ngoặc đơn chứa tên tiếng Anh + nhãn hiệu/model kiểu "(Air Valve VSY5120-D24L, hiệu Chanto)" đứng ngay sau tên Việt
  // chiếm mất 4/10 từ lõi ("air", "valve", "hiệu", "chanto") làm TB 851/852/TB-TCHQ rớt ngưỡng 0,6 khi so với mô tả tiếng Việt.
  const boNgoacHieu = sachGoc.replace(/\([^()]{0,120}\b(?:hiệu|nhãn\s+hiệu|brand|model)\b[^()]{0,120}\)/giu, ' ');
  const sach = tuCoNghia(boNgoacHieu).length >= 5 ? boNgoacHieu : sachGoc;
  const tu = [];
  const tuMoRong = [];
  for (const w of tuCoNghia(sach)) {
    if (!tu.includes(w) && tu.length < TU_LOI_TOI_DA) tu.push(w);
    if (!tuMoRong.includes(w)) tuMoRong.push(w);
    if (tuMoRong.length >= TU_LOI_MO_RONG) break;
  }
  const chuoi = tu.join(' ');
  return { tu, tuMoRong, tyLe: tyLePhanTram(sachGoc), chuoiMoRong: ` ${chuan(moRongDongNghia(chuoi))} ` };
}

/** Danh từ chính của hàng + các tên đồng nghĩa biểu thuế ("chân pin" → ["chân pin", "đầu nối"]). */
function danhTuChinh(tenHang) {
  const d = dauDanhTu(tenHang);
  if (!d) return [];
  const mo = chuan(moRongDongNghia(d));
  const them = mo === d ? [] : mo.slice(d.length).trim().split(/\s+/);
  const out = [d];
  for (let i = 0; i + 1 < them.length; i += 2) out.push(`${them[i]} ${them[i + 1]}`);
  return [...new Set(out)];
}

/** Ba từ có nghĩa đầu tên, bỏ phần trong ngoặc: chỗ nói món hàng là gì; phần sau thường là công dụng, chất liệu, kích thước. */
const tuDauTen = (ten) => [...new Set(tuCoNghia(String(ten || '').normalize('NFC').replace(/\([^()]*\)/g, ' ')))].slice(0, 3);
const boDau = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
/**
 * Tờ khai cũ `tenCu` có nói về cùng món hàng không: chung ít nhất một từ ở đầu tên với một trong các tên `dsTen` của hàng đang xét.
 * Độ khớp từ khoá không nói được điều này: kho không có chữ "quặng" nên "quặng sắt" khớp trọn 100 với tờ khai "Bộ hơi động cơ xe máy" (chất liệu sắt).
 * Tên gõ không dấu thì so không dấu.
 */
function cungMonHang(dsTen, tenCu) {
  const cu = tuDauTen(tenCu);
  return [dsTen || []].flat().some((t) => { const khongDau = boDau(t) === t; return tuDauTen(t).some((w) => (khongDau ? cu.map(boDau) : cu).includes(w)); });
}

/**
 * doGiongTenHang({ tenHang, moTa }, tenTienLe) → { diem, chung, khopDanhTu, giong, diemMoRong, chungMoRong, khopPhanTram }
 *   tenHang: tên hàng (để lấy danh từ chính); moTa: toàn bộ chữ mô tả hàng (tên + chất liệu + công dụng + thông số).
 *   diem = tỉ lệ từ của tên lõi tiền lệ có trong mô tả (0..1); giong = qua cả ba cổng (danh từ, NGUONG_PHU, NGUONG_CHUNG).
 *   diemMoRong / khopPhanTram (OZV-822): dùng khi xét mức "trùng khít chắc chắn" (tránh trùng oan ở 10 từ mở đầu song ngữ/nhãn
 *   trước khi tới thành phần chất liệu hoặc tỷ lệ %).
 */
function doGiongTenHang({ tenHang, moTa }, tenTienLe) {
  const loi = tenLoi(tenTienLe);
  if (!loi.tu.length) return { diem: 0, chung: 0, khopDanhTu: false, giong: false, diemMoRong: 0, chungMoRong: 0, khopPhanTram: true };
  const moTaChu = String(moTa || tenHang || '').normalize('NFC').toLowerCase();
  const P = new Set(tuCoNghia(moRongDongNghia(moTaChu)));
  const chung = loi.tu.filter((w) => P.has(w)).length;
  const diem = chung / loi.tu.length;
  const chungMoRong = loi.tuMoRong.filter((w) => P.has(w)).length;
  const diemMoRong = loi.tuMoRong.length ? Math.round((chungMoRong / loi.tuMoRong.length) * 100) / 100 : 0;
  const tyLeHang = new Set(tyLePhanTram(moTaChu));
  const khopPhanTram = !loi.tyLe.length || !tyLeHang.size || loi.tyLe.every((p) => tyLeHang.has(p));
  const khopDanhTu = danhTuChinh(tenHang || moTa).some((d) => loi.chuoiMoRong.includes(` ${d} `));
  return {
    diem: Math.round(diem * 100) / 100,
    chung,
    khopDanhTu,
    giong: khopDanhTu && chung >= NGUONG_CHUNG && diem >= NGUONG_PHU,
    diemMoRong,
    chungMoRong,
    khopPhanTram,
  };
}

const MAX_TB_PRIMARY = 5;
const MAX_TB_SECONDARY = 3;
const MIN_SCORE_SECONDARY = 0.25;

/** Lấy chuỗi tên hàng từ một mục tiền lệ trong tbTchqGate(hs). */
function tenTienLeCua(e) {
  if (!e || typeof e !== 'object') return '';
  return String(e.productName || e.productNameRaw || e.description || e.tenHang || e.ten || e.moTa || '').trim();
}

/** Chuẩn hoá mô tả hàng truyền vào { tenHang, moTa } (chấp nhận cả chuỗi hoặc đối tượng khuyết trường). */
function chuanHangTb(hang) {
  if (!hang) return { tenHang: '', moTa: '' };
  if (typeof hang === 'string') {
    const s = hang.trim();
    return { tenHang: s, moTa: s };
  }
  const tenHang = String(hang.tenHang || hang.nameVi || hang.ten || '').trim();
  const moTa = String(hang.moTa || '').trim() || tenHang;
  return { tenHang: tenHang || moTa, moTa: moTa || tenHang };
}

/** Chuẩn hoá số thông báo TB-TCHQ để khử trùng các bản sao cùng số khi hiển thị (#3151 S5). */
function khoaSoTb(entry) {
  return String(entry?.tbTchqNumber || '').replace(/\s+/g, '').toUpperCase();
}

/** Lấy tối đa `limit` mục, bỏ qua mục lặp lại cùng `tbTchqNumber` (mục không có số TB vẫn giữ nguyên). */
function catKhongTrungSoTb(items, limit, layEntry = (x) => x) {
  const out = [];
  const seenTb = new Set();
  for (const item of items) {
    const entry = layEntry(item);
    const key = khoaSoTb(entry);
    if (key && seenTb.has(key)) continue;
    if (key) seenTb.add(key);
    out.push(entry);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * chonTbTchqChoKetQua(entries, hang, opts) → { entries, total }
 * Lọc và cắt ngắn mảng tiền lệ TB-TCHQ gắn ở đầu ra results[] sau khi phân loại xong (#2957 mục 3, #3151 S5 khử trùng số TB).
 * Thuần túy, dùng doGiongTenHang, giữ nguyên `total = entries.length` làm tổng số kho; không đụng đường LLM hay tbTchqGate(hs).
 *   - isPrimary = true (results[0]): ưu tiên tiền lệ có liên quan (diem > 0 hoặc khopDanhTu), sắp giảm dần,
 *     khử trùng tbTchqNumber và lấy tối đa maxPrimary (5); không có mục nào khớp mà mảng gốc khác rỗng thì khử trùng từ đầu mảng.
 *   - isPrimary = false (results[1..n]): lọc bỏ tiền lệ lạc đề (chỉ giữ mục khớp danh từ chính với
 *     diem >= minScoreSecondary, hoặc khớp mạnh diem >= max(NGUONG_PHU, minScoreSecondary) cùng >= 4 từ chung
 *     và chứa đủ 2 từ có nghĩa đầu tiên của tên hàng), khử trùng tbTchqNumber, tối đa maxSecondary (3).
 *   - Khi thiếu mô tả hàng: khử trùng tbTchqNumber và cắt theo giới hạn maxPrimary / maxSecondary, giữ thứ tự gốc.
 */
function chonTbTchqChoKetQua(entries, hang, opts = {}) {
  if (!Array.isArray(entries) || !entries.length) return { entries: [], total: 0 };
  const total = entries.length;
  const isPrimary = opts.isPrimary !== false;
  const maxPrimary = Number.isInteger(opts.maxPrimary) && opts.maxPrimary >= 0 ? opts.maxPrimary : MAX_TB_PRIMARY;
  const maxSecondary = Number.isInteger(opts.maxSecondary) && opts.maxSecondary >= 0 ? opts.maxSecondary : MAX_TB_SECONDARY;
  const minScoreSecondary = Number.isFinite(opts.minScoreSecondary) ? opts.minScoreSecondary : MIN_SCORE_SECONDARY;
  const limit = isPrimary ? maxPrimary : maxSecondary;
  if (limit === 0) return { entries: [], total };

  const h = chuanHangTb(hang);
  if (!h.tenHang && !h.moTa) return { entries: catKhongTrungSoTb(entries, limit), total };

  const scored = entries.map((entry, idx) => {
    const ten = tenTienLeCua(entry);
    const sc = ten
      ? doGiongTenHang(h, ten)
      : { diem: 0, chung: 0, khopDanhTu: false, giong: false, diemMoRong: 0, chungMoRong: 0, khopPhanTram: true };
    return { entry, idx, ten, sc };
  });

  const soSanh = (a, b) => (Number(b.sc.giong) - Number(a.sc.giong))
    || (b.sc.diem - a.sc.diem)
    || (Number(b.sc.khopDanhTu) - Number(a.sc.khopDanhTu))
    || (b.sc.chung - a.sc.chung)
    || ((b.sc.diemMoRong || 0) - (a.sc.diemMoRong || 0))
    || (a.idx - b.idx);

  if (isPrimary) {
    const coLienQuan = scored.filter((x) => x.sc.diem > 0 || x.sc.khopDanhTu);
    if (!coLienQuan.length) return { entries: catKhongTrungSoTb(entries, limit), total };
    coLienQuan.sort(soSanh);
    return { entries: catKhongTrungSoTb(coLienQuan, limit, (x) => x.entry), total };
  }

  const haiTuDau = tuCoNghia(h.tenHang || h.moTa).slice(0, 2);
  const nguongCao = Math.max(NGUONG_PHU, minScoreSecondary);
  const dat = scored.filter((x) => {
    if (x.sc.diem < minScoreSecondary) return false;
    if (x.sc.khopDanhTu) return true;
    if (x.sc.diem >= nguongCao && x.sc.chung >= 4 && haiTuDau.length > 0) {
      const loiSet = new Set(tenLoi(x.ten).tuMoRong);
      return haiTuDau.every((w) => loiSet.has(w));
    }
    return false;
  });
  dat.sort(soSanh);
  return { entries: catKhongTrungSoTb(dat, limit, (x) => x.entry), total };
}

module.exports = {
  doGiongTenHang,
  cungMonHang,
  chonTbTchqChoKetQua,
  tenLoi,
  danhTuChinh,
  tuCoNghia,
  tyLePhanTram,
  NGUONG_PHU,
  NGUONG_CHUNG,
  TU_LOI_TOI_DA,
  TU_LOI_MO_RONG,
  MAX_TB_PRIMARY,
  MAX_TB_SECONDARY,
  MIN_SCORE_SECONDARY,
};
