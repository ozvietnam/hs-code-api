// lib/kiem-truoc-chot.js — LUẬT TẤT ĐỊNH chạy trên mã máy sắp chốt, TRƯỚC khi /api/classify cho CHOT + rủi ro THẤP (#725 lỗi 46).
//
// Ca prod 02/11: "Chân pin bấm cos … đồng mạ thiếc, bấm vào đầu dây dẫn" → 85369094 (MFN 25 %), CHOT, tin cậy 95, rủi ro THẤP,
// trong khi (a) luật "Loại khác bị trừ" của soat_to_khai bắt đúng ca này (8536.90.94 là "Loại khác", phạm vi trừ tiêu đề 8536901
// "Đầu nối và các bộ phận dùng để nối cho dây dẫn và cáp…"), và (b) chính hồ sơ có TB-TCHQ 6201/2023, 3055/2018, 3205/2018 cho
// đúng loại hàng (terminal đồng mạ thiếc) → 85369012. Engine đi đường AI (853690 chưa duyệt ranh giới) nên không ai chạy (a)/(b).
//
// Module này KHÔNG chọn mã và KHÔNG chặn: mọi kết luận là MÁY NGHI (basis HEURISTIC), không gắn nhãn GIR (luật 6), không vào
// canCuPhapLy (luật 7a). Khi bắn: bên gọi (lib/engine-loop.js) hạ CHOT → DE_XUAT, bật cờ chuyên viên (review), đưa mã đề nghị
// xem lên results / declarationOptions kèm evidence là TÊN NGUYÊN VĂN dòng/tiêu đề biểu thuế (cây HS) và số hiệu TB.
//
// Thêm (mục 4 của #725-46): lý do AI viết để LOẠI một mã / để ghi điều kiện MET mà gán cho dòng biểu thuế một chữ tên nguyên văn
// không có ("dòng này dành cho đầu nối CÓ DÂY DẪN KÈM THEO" trong khi tiêu đề là "… dùng để nối CHO dây dẫn và cáp") → gắn nhãn
// AI_CHUA_KIEM, không được làm điều kiện MET.

const T = require('./hs-tree');
const { canhBaoLuatRe, fmt8, chuan } = require('./soat-luat-re');
const { doGiongTenHang, tuCoNghia } = require('./giong-ten-hang');
const { chuanMaSong, timTienLeBiThayTheoMa, LY_DO_MA_DA_BIET_GOP } = require('./tien-le-thay-the');
const { duocTrich } = require('./nguon-loai');
const { mauThuanDieuKienVatLieu } = require('./pn6-vat-lieu-troi');

const nz = (s) => String(s || '').replace(/\D/g, '');
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const MA_DE_XUAT_TOI_DA = 2;
// OZV-517 — ngưỡng "CHẮC CHẮN" để mã tiền lệ TB-TCHQ được đưa lên VỊ TRÍ 1 (thay vì chỉ đề xuất ở vị trí 2):
//   · độ giống tên hàng = 1.0 ⇒ MỌI từ có nghĩa trong tên lõi tiền lệ đều có trong mô tả hàng (trùng khít);
//   · ≥ NGUONG_TU_CHUNG từ có nghĩa chung ⇒ tên lõi đủ dài, không trùng nhầm vì 1–2 từ vô nghĩa;
//   · ứng viên DUY NHẤT đạt mức đó trong tập ứng viên ⇒ không mơ hồ, không có mã cạnh tranh cùng mức.
const NGUONG_TRUNG_KHIT = 1;
const NGUONG_TU_CHUNG = 5;
const NGUONG_MO_RONG_TOI_THIEU = 0.7;

const laTbTrungKhit = (g) => Boolean(
  g
  && g.diem >= NGUONG_TRUNG_KHIT
  && (g.chung || 0) >= NGUONG_TU_CHUNG
  && g.khopPhanTram !== false
  && (g.diemMoRong ?? g.diem) >= NGUONG_MO_RONG_TOI_THIEU
);

let _tb = null;
let _tbChet = null;
let _tbGoc = null;
let _cpMod = null;
let _soTayGates = null;
let _nhomTokens = null;
let _dbLiveHs8 = null;
function tienLeDb() {
  if (_tb) return _tb;
  try { _tb = require('./data').precedentsData || {}; } catch { _tb = {}; }
  return _tb;
}
function tienLeGocDb() {
  if (_tbGoc) return _tbGoc;
  try { _tbGoc = require('./data').precedentsGoc || {}; } catch { _tbGoc = {}; }
  return _tbGoc;
}
function confusionPairsMod() {
  if (_cpMod) return _cpMod;
  try { _cpMod = require('./confusion-pairs'); } catch { _cpMod = null; }
  return _cpMod;
}
function soTayGatesMod() {
  if (_soTayGates) return _soTayGates;
  try { _soTayGates = require('./so-tay-gates'); } catch { _soTayGates = null; }
  return _soTayGates;
}
const chuanSoTb = (s) => String(s || '').replace(/\s+/g, '').toUpperCase();
const namCuaRef = (r) => {
  const m = String(r?.date || r?.year || '').match(/(19\d{2}|20\d{2})/);
  return m ? Number(m[1]) : 0;
};
function tachNhomSang(raw) {
  return [...new Set(
    String(raw || '')
      .split(/[|,;\s]+/)
      .map((s) => nz(s).slice(0, 4))
      .filter((s) => s.length === 4),
  )];
}
function loaiTruSoTayMapOf(topH4) {
  const map = new Map();
  const st = soTayGatesMod()?.loadSoTay?.(topH4);
  for (const it of Array.isArray(st?.loaiTru) ? st.loaiTru : []) {
    if (!it || !duocTrich(it.nguonLoai)) continue;
    for (const nh4 of tachNhomSang(it.sangNhom)) {
      if (nh4 !== topH4 && !map.has(nh4)) {
        map.set(nh4, { dieuKien: it.dieuKien || '', trich: it.trich || '' });
      }
    }
  }
  return map;
}
function tienLeChetDaGopTheoMaSong() {
  if (_tbChet) return _tbChet;
  _tbChet = {};
  try {
    const raw = require('./data').precedentsMaChetDaGop || [];
    const listChet = Array.isArray(raw) ? raw : Object.values(raw).flat();
    for (const e of listChet) {
      if (e && e.maSong && /^\d{8}$/.test(e.maSong)) {
        if (!_tbChet[e.maSong]) _tbChet[e.maSong] = [];
        _tbChet[e.maSong].push(e);
      }
    }
  } catch { _tbChet = {}; }
  return _tbChet;
}

/** Tên nguyên văn một dòng 8 số trong cây (null nếu không có). */
const tenDong = (hs) => T.nodeOf(hs)?.tenVi || null;

/** Chuỗi tên NGUYÊN VĂN từ nhóm 4 số xuống tới dòng (cây HS, lib/hs-tree.js) — để đối chiếu chữ AI gán cho dòng. */
function chuoiTen(hs) {
  try {
    const n = T.nodeOf(hs);
    if (!n) return [];
    return [...T.ancestorsOf(hs), n].filter((x) => x.cap !== 'PHAN' && x.cap !== 2 && x.tenVi).map((x) => ({ id: x.id, tenVi: x.tenVi }));
  } catch { return []; }
}

/** Mọi tên nguyên văn trong một nhóm 4 số (tiêu đề + dòng) — phạm vi để kiểm điều kiện phủ định AI viết cho mã chốt. */
function tenTrongNhom(h4) {
  try {
    const out = [];
    for (const [id, x] of T.tree().nodes) if (String(id).startsWith(h4) && x.tenVi) out.push(x.tenVi);
    return out;
  } catch { return []; }
}

// ── (1) Luật "Loại khác" bị trừ ─────────────────────────────────────────────────────────────────────────────────────────
function luatLoaiKhac(topHs, hang) {
  try {
    return canhBaoLuatRe(topHs, hang.moTa || hang.tenHang, '').filter((c) => c.ma === 'NGHI_LOAI_KHAC_THUOC_DONG_BI_TRU');
  } catch { return []; }
}

// ── (2) Tiền lệ cùng loại hàng ngược kết luận ───────────────────────────────────────────────────────────────────────────
/**
 * TB của các mã ứng viên mà TÊN HÀNG GIỐNG hàng đang phân loại (lib/giong-ten-hang.js — cổng thận trọng).
 * @returns {Map<hs, {hs, tb: Array<{so, ten, diem}>, best}>}
 */
function tienLeGiongTheoMa(codes, hang) {
  const db = tienLeDb();
  const dbChet = tienLeChetDaGopTheoMaSong();
  const out = new Map();
  for (const hs of codes) {
    const seen = new Set();
    for (const e of Array.isArray(db[hs]) ? db[hs] : []) {
      const so = String(e.tbTchqNumber || e.sourceFile || '').trim();
      if (!so || seen.has(so)) continue;
      const g = doGiongTenHang(hang, e.productName);
      if (!g.giong) continue;
      seen.add(so);
      const tk = laTbTrungKhit(g);
      const dm = g.diemMoRong ?? g.diem;
      const cur = out.get(hs) || { hs, tb: [], best: 0, bestChung: 0, coTrungKhit: false, bestMoRong: 0 };
      cur.tb.push({ so, nam: e.year || null, ten: clip(e.productName, 120), diem: g.diem, chung: g.chung, diemMoRong: dm, trungKhit: tk });
      // OZV-517 (GĐ 13/11 — ý (3) còn nửa): so sánh CHẶT (`>`) làm mất `bestChung` khi TB sau có `diem` BẰNG (cùng 1.0)
      // nhưng `chung` NHIỀU hơn ⇒ ứng viên rơi khỏi nhóm "chắc chắn" (thiếu ≥5 từ chung) ⇒ MẤT đôn mã ⇒ A1 thấp hơn thực lực.
      if (g.diem > cur.best || (g.diem === cur.best && g.chung > cur.bestChung)) { cur.best = g.diem; cur.bestChung = g.chung; }
      if (tk) { cur.coTrungKhit = true; if (dm > cur.bestMoRong) cur.bestMoRong = dm; }
      out.set(hs, cur);
    }
    for (const e of Array.isArray(dbChet[hs]) ? dbChet[hs] : []) {
      const so = String(e.tbTchqNumber || e.sourceFile || '').trim();
      if (!so || seen.has(so)) continue;
      const g = doGiongTenHang(hang, e.productName);
      if (!g.giong) continue;
      seen.add(so);
      const tk = laTbTrungKhit(g);
      const dm = g.diemMoRong ?? g.diem;
      const cur = out.get(hs) || { hs, tb: [], best: 0, bestChung: 0, coTrungKhit: false, bestMoRong: 0 };
      cur.tb.push({
        so,
        nam: e.year || null,
        ten: clip(e.productName, 120),
        diem: g.diem,
        chung: g.chung,
        diemMoRong: dm,
        trungKhit: tk,
        maDaBietGop: true,
        lyDoMaDaBietGop: e.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP,
      });
      // OZV-517 (ghép với #1268): `bestChung` PHẢI đi kèm `best` — nếu không, một TB của mã đã bị gộp là nguồn khớp
      // DUY NHẤT sẽ để lại `bestChung` rỗng ⇒ cờ `chung` = 0 và `chacChan` = false ⇒ mất dấu hiệu "chắc chắn"
      // (đo được: mã 19053210 — tiền lệ của mã chết khớp trùng khít 10 từ nhưng cờ `chung` rơi về 0).
      // OZV-517 (ý (3) còn nửa): cũng so BẰNG `diem` + `chung` NHIỀU hơn (xem nhánh mã sống ở trên).
      if (g.diem > cur.best || (g.diem === cur.best && g.chung > cur.bestChung)) { cur.best = g.diem; cur.bestChung = g.chung; }
      if (tk) { cur.coTrungKhit = true; if (dm > cur.bestMoRong) cur.bestMoRong = dm; }
      cur.maDaBietGop = true;
      cur.lyDoMaDaBietGop = e.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP;
      out.set(hs, cur);
    }
  }
  // OZV-517 (GĐ 13/11 — ý (3) còn nửa): `cur.tb` được `push` theo thứ tự duyệt, KHÔNG sắp ⇒ `tb[0]` (dùng làm `soTienLe` +
  // tên hàng trong `reason`) có thể trỏ TB khớp YẾU hơn ⇒ TRÍCH SAI tiền lệ trong lý do đưa cho khách.
  // Sắp `trungKhit` trước, rồi `diem` giảm dần, `diemMoRong` giảm dần, `chung` giảm dần ⇒ `tb[0]` luôn là TB khớp MẠNH nhất.
  for (const cur of out.values()) {
    cur.tb.sort((a, b) => (Number(Boolean(b.trungKhit)) - Number(Boolean(a.trungKhit))) || (b.diem - a.diem) || ((b.diemMoRong || 0) - (a.diemMoRong || 0)) || (b.chung - a.chung));
  }
  return out;
}

/**
 * Có TB cùng loại hàng kết luận MÃ KHÁC mã chốt (không phải dòng anh em cùng tiêu đề cha — các dòng đó tách nhau bằng tiêu chí
 * như "dưới 16 A", tên hàng của TB không phân xử được) và giống hàng HƠN mọi TB của chính mã chốt.
 */
function tienLeNguoc(topHs, codes, hang, opt = {}) {
  // OZV-517 (GĐ 13/11 — ý (5)): `chanChacChan = false` ⇒ KHÔNG ứng viên nào được gắn cờ "chắc chắn" ⇒ KHÔNG đôn mã
  // tiền lệ lên vị trí 1. Dùng khi luật "Loại khác" của #725-46 ĐANG CÓ HIỆU LỰC với mã sắp chốt: lúc đó hành vi
  // "cần hỏi" (cảnh báo + hạ DE_XUAT + mã đề xuất ở vị trí sau) PHẢI được giữ nguyên — đôn mã sẽ LẠI mất đúng hành vi đó.
  const chanChacChan = opt.chanChacChan !== false;
  const chiChacChanTrong = opt.chiChacChanTrong instanceof Set ? opt.chiChacChanTrong : null;
  const top = /^\d{8}$/.test(nz(topHs)) ? nz(topHs) : null;
  const mappedMeta = new Map();
  const normCodes = [];
  for (const raw of (top ? [top, ...codes] : codes)) {
    const c = nz(raw);
    if (!/^\d{8}$/.test(c)) continue;
    if (T.nodeOf(c)) {
      normCodes.push(c);
      continue;
    }
    const ch = chuanMaSong(c);
    if (ch.maDaBietGop && ch.maSong && /^\d{8}$/.test(ch.maSong) && T.nodeOf(ch.maSong)) {
      normCodes.push(ch.maSong);
      mappedMeta.set(ch.maSong, { maDaBietGop: true, lyDoMaDaBietGop: ch.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP });
    }
  }
  const all = [...new Set(normCodes)];
  const byMa = tienLeGiongTheoMa(all, hang);
  const own = top ? (byMa.get(top)?.best || 0) : 0;
  const nodeTop = top ? T.nodeOf(top) : null;
  // OZV-654: so NHÁNH chứ không so `node.parent`. Cây HS gộp các NHÁNH trung gian trùng 7 số đầu về CHUNG một nút
  // cha (8507.20 → 8507209 → {850720~r15104 "Điện áp danh định 6 V hoặc 12 V, có dung lượng phóng điện không quá 200 Ah"
  // → 85072094/95/96} và {850720~r15108 "Loại khác" → 85072097/98/99}). Nên `node.parent` của 85072094 và 85072099
  // GIỐNG NHAU ("8507209") ⇒ tiền lệ TB-TCHQ 918/TB-TCHQ (đáp án 85072094) bị loại khỏi ứng viên, máy giữ mã 85072099
  // (nhánh "Loại khác") — đúng 6 số 850720, sai 2 số cuối. `chaTang()` trả về NHÁNH thật (nút TANG_KHONG_MA gần nhất,
  // không có thì phân nhóm 6 số) ⇒ so nhánh thật thì 85072094 (nhánh r15104) ≠ 85072099 (nhánh r15108) ⇒ giữ ứng viên.
  // Nhóm thường (không có nhánh trung gian) `chaTang` = phân nhóm 6 số = `node.parent` ⇒ hành vi CŨ giữ nguyên.
  const chaTop = top ? (T.chaTang(top) || nodeTop?.parent || null) : null;
  const topLaLk = Boolean(nodeTop?.loaiKhac);
  // OZV-517 + OZV-822: đếm ứng viên TRÙNG KHÍT trong tập ứng viên — chỉ khi DUY NHẤT (hoặc phân xử được duy nhất qua
  // tên lõi mở rộng 18 từ khi hai tiền lệ trùng 10 từ mở đầu) mới coi là "chắc chắn".
  const dsTrungKhit = [...byMa.values()].filter((y) => y.coTrungKhit);
  const dsTrungKhitMoRong = dsTrungKhit.length > 1
    ? dsTrungKhit.filter((y) => (y.bestMoRong || 0) >= NGUONG_TRUNG_KHIT)
    : dsTrungKhit;
  const maChacChan = dsTrungKhit.length === 1
    ? dsTrungKhit[0].hs
    : (dsTrungKhitMoRong.length === 1 ? dsTrungKhitMoRong[0].hs : null);
  return [...byMa.values()]
    .filter((x) => {
      if (top && (x.hs === top || x.best <= own)) return false;
      const nodeX = T.nodeOf(x.hs);
      if (!nodeX) return false;
      if (!chaTop || (T.chaTang(x.hs) || nodeX.parent) !== chaTop) return true;
      return topLaLk && !nodeX.loaiKhac;
    })
    .map((x) => ({
      ...(mappedMeta.has(x.hs) ? { ...x, ...mappedMeta.get(x.hs) } : x),
      // OZV-517 (GĐ 13/11 — ý (5)): mã đang chốt LÀ "Loại khác" và luật "Loại khác" của #725-46 ĐANG CÓ HIỆU LỰC
      // (mô tả khớp dòng/tiêu đề bị trừ) ⇒ KHÔNG đôn mã tiền lệ lên vị trí 1: hành vi "cần hỏi" của #725-46
      // (cảnh báo + hạ DE_XUAT + mã đề xuất ở vị trí sau) phải được giữ nguyên. Ứng viên vẫn được ĐỀ XUẤT ở vị trí 2.
      // (`chanChacChan` do `kiemTruocChot` truyền vào theo kết quả `luatLoaiKhac`.)
      // OZV-822: khi không có mã dẫn 8 số (`!top`), kiểm trực tiếp `luatLoaiKhac(x.hs, hang)` trên chính ứng viên TB-TCHQ.
      chacChan: chanChacChan
        && x.hs === maChacChan
        && (Boolean(top) || luatLoaiKhac(x.hs, hang).length === 0)
        && (!chiChacChanTrong || chiChacChanTrong.has(x.hs) || mappedMeta.has(x.hs) || (Boolean(top) && x.hs.slice(0, 4) === top.slice(0, 4))),
    }))
    // OZV-517 (GĐ 13/11 — ý (4)): ưu tiên `chacChan` TRƯỚC khi so `best` — khi nhiều ứng viên cùng `best = 1.0`, ứng viên
    // DUY NHẤT đạt `chacChan` (≥5 từ chung) có thể bị cắt bởi trần `MA_DE_XUAT_TOI_DA = 2` ⇒ mất đôn mã ⇒ A1 thấp hơn thực lực.
    // Mạnh trước, nhiều TB sau: mã khớp TRÙNG KHÍT phải còn được giữ trong deXuat (giới hạn 2 mã).
    .sort((a, b) => (Number(Boolean(b.chacChan)) - Number(Boolean(a.chacChan))) || (b.best - a.best) || (b.tb.length - a.tb.length));
}

// ── (4) Lý do AI gán cho dòng một chữ tên nguyên văn không có ────────────────────────────────────────────────────────────
const TU_CHUNG = new Set(['hàng', 'dòng', 'sản', 'phẩm', 'mặt', 'mã', 'phân', 'nhóm', 'tiêu', 'đề', 'chủ', 'yếu', 'thường']);
const PHAM_VI = /(?:dành cho|chỉ (?:áp dụng |dùng )?cho|chỉ (?:bao )?gồm|chỉ là|áp dụng cho|là loại|thuộc loại|dùng riêng cho)\s+([^,.;:()]{3,120})/iu;
const PHU_DINH = /^\s*(?:hàng\s+|sản phẩm\s+|mặt hàng\s+)?(?:không|ko|chưa|not)\s+(?:phải là|phải|thuộc|là|có|gồm)\s+([^,.;:()]{3,160})/iu;

// ── (4b) Mâu thuẫn cứng giữa lý do AI gán cho mã thay thế và nhánh cây biểu thuế (#2957 mục 2) ──────────────────────────
const DIEU_KIEN_ALT = /(?:nếu\s+(?:hàng\s+|sản\s+phẩm\s+|mặt\s+hàng\s+)?(?:(?:là|thuộc\s+loại)\s+|(?:làm\s+)?(?=bằng\s)|(?=có\s))|trường\s+hợp\s+(?:hàng\s+|sản\s+phẩm\s+|mặt\s+hàng\s+)?(?:(?:là|thuộc\s+loại)\s+|(?:làm\s+)?(?=bằng\s)|(?=có\s))|dòng\s+(?:này\s+)?(?:(?:cho|là)\s+|(?=có\s))|phân\s+nhóm\s+(?:này\s+)?(?:(?:cho|là)\s+|(?=có\s)))([^,.;:()\[\]]{3,120})/iu;
const CUM_KY_THUAT_CO_KHONG = /(?:thép\s+không\s+[gr]ỉ|không\s+[gr]ỉ|không\s+hợp\s+kim|gang\s+(?:đúc\s+)?không\s+dẻo|không\s+dẻo|không\s+đúc)/giu;
const PHU_DINH_HOAC_DOI_LAP = /(?:^|[^\p{L}])(?:không|ko|chưa|trừ|ngoài|khác|còn|nhưng)(?=$|[^\p{L}])/iu;
const PHU_DINH_TRUOC_NEO = /(?:^|[^\p{L}])(?:không|ko|chưa|trừ|ngoài|loại\s+trừ)(?=$|[^\p{L}])/iu;
const DONG_KHONG_PHAI_KIM_LOAI = /(?:^|[^\p{L}])(?:đồng\s+(?:bộ|tâm|trục|hồ|nhất|đều|thời|nghiệp|xu)|hợp\s+đồng|cộng\s+đồng)(?=$|[^\p{L}])/giu;
const VAT_LIEU_HOAC_RE = /(?:(?:^|[^\p{L}])hoặc\s+(?:làm\s+)?bằng(?=$|[^\p{L}])|xử\s+lý\s+bề\s+mặt\s+hoặc(?=$|[^\p{L}])|(?:^|[^\p{L}])bằng\s+(?:hợp\s+kim\s+)?(?:plastic|nhựa|gỗ|giấy|kính|chì|niken|kẽm|thiếc|sắt|thép(?:\s+không\s+[gr]ỉ)?|gang|đồng|nhôm)[^|]{0,40}(?:^|[^\p{L}])hoặc\s+(?!hợp\s+kim\s+(?:đồng|nhôm)(?=$|[^\p{L}]))(?:(?:làm\s+)?bằng\s+)?(?:plastic|nhựa|gỗ|giấy|kính|chì|niken|kẽm|thiếc|sắt|thép|gang|đồng|nhôm)(?=$|[^\p{L}]))/u;

const capTu = (ds) => { const out = []; for (let i = 0; i + 1 < ds.length; i += 1) out.push(`${ds[i]} ${ds[i + 1]}`); return out; };

/**
 * Cụm X (chữ AI mô tả một dòng biểu thuế) có KHỚP tên nguyên văn ở ≥ 1 cặp từ (tức là đang nói về dòng đó) nhưng có từ tên
 * nguyên văn không có → trả các từ thừa; ngược lại null.
 */
function tuKhongCo(x, tenNguyenVan) {
  const ten = ` ${chuan(tenNguyenVan.join(' | '))} `;
  const tu = tuCoNghia(x);
  if (tu.length < 2) return null;
  const khopCap = capTu(tu).some((c) => ten.includes(` ${c} `));
  if (!khopCap) return null;
  const thua = [...new Set(tu.filter((w) => w.length >= 3 && !ten.includes(` ${w} `) && !TU_CHUNG.has(w)))];
  return thua.length ? thua : null;
}

/** Kiểm đoạn cùng mệnh đề ngay trước vị trí neo (từ dấu câu gần nhất tới matchIndex) có từ phủ định không. */
function coPhuDinhTruocNeo(raw, matchIndex) {
  if (matchIndex <= 0) return false;
  const truoc = raw.slice(0, matchIndex);
  const cuoiDauCau = Math.max(
    truoc.lastIndexOf(','),
    truoc.lastIndexOf('.'),
    truoc.lastIndexOf(';'),
    truoc.lastIndexOf(':'),
    truoc.lastIndexOf('('),
    truoc.lastIndexOf(')'),
  );
  const doan = truoc.slice(cuoiDauCau + 1).normalize('NFC');
  if (!doan.trim()) return false;
  const daChe = doan.replace(CUM_KY_THUAT_CO_KHONG, ' kythuat ');
  return PHU_DINH_TRUOC_NEO.test(daChe);
}

/** Chuẩn hoá văn bản đầu vào theo thời gian tuyến tính O(n): cắt phần đã gắn nhãn [AI_CHUA_KIEM và gom khoảng trắng. */
function chuanVanBanAlt(text) {
  const s = String(text || '');
  const idx = s.indexOf('[AI_CHUA_KIEM');
  return (idx >= 0 ? s.slice(0, idx) : s).trim().replace(/\s+/g, ' ');
}

/** Trích mệnh đề khẳng định phạm vi áp dụng của mã thay thế từ reason/whyNot (bỏ phần đã gắn nhãn AI_CHUA_KIEM). */
function trichMenhDeKhangDinhAlt(text) {
  const raw = chuanVanBanAlt(text);
  if (!raw) return null;
  const mDk = DIEU_KIEN_ALT.exec(raw);
  if (mDk) {
    if (coPhuDinhTruocNeo(raw, mDk.index)) return null;
    return mDk[1].trim();
  }
  const mPv = PHAM_VI.exec(raw);
  if (mPv) {
    if (coPhuDinhTruocNeo(raw, mPv.index)) return null;
    if (/^(?:là|thuộc)\s+loại\b/iu.test(mPv[0])) {
      const truoc = raw.slice(0, mPv.index);
      if (/(?:^|[\s,.;:(])(?:hàng|sản\s+phẩm|mặt\s+hàng)\s*$/iu.test(truoc) && !/(?:nếu|trường\s+hợp)\s+(?:hàng|sản\s+phẩm|mặt\s+hàng)\s*$/iu.test(truoc)) {
        return null;
      }
    }
    return mPv[1].split(/[\[\]]/)[0].trim();
  }
  return null;
}

/** Kiểm vật liệu bị coi là đối lập có sẵn trong nhánh biểu thuế hay không (tránh bắt nhầm dòng đa vật liệu hoặc ghi ứng dụng cho ống gang...). */
function vatLieuCoTrongNhanh(nhanhKhongDongGia, cumDoiLap) {
  const goc = String(cumDoiLap || '').replace(/^bằng\s+/u, '').trim();
  const tuLoi = goc.split(/\s+/)[0];
  if (!tuLoi) return false;
  if (tuLoi === 'nhựa' || tuLoi === 'plastic') {
    return /(?:^|[^\p{L}])(?:nhựa|plastic)(?=$|[^\p{L}])/u.test(nhanhKhongDongGia);
  }
  if (tuLoi === 'thép' || tuLoi === 'inox') {
    return /(?:^|[^\p{L}])(?:thép|inox)(?=$|[^\p{L}])/u.test(nhanhKhongDongGia);
  }
  return new RegExp(`(?:^|[^\\p{L}])${tuLoi}(?=$|[^\\p{L}])`, 'u').test(nhanhKhongDongGia);
}

/**
 * Kiểm mâu thuẫn cứng giữa mệnh đề AI gán cho mã thay thế và nhánh cây biểu thuế dưới nhóm 4 số (vật liệu / dạng hàng).
 * Chặn các ca gán sai kiểu "73072110 (thép không gỉ › Mặt bích) nếu hàng là gang sắt dẻo có ren" mà không bắt nhầm câu phủ định/đối lập.
 */
function kiemTraiNhanhCay(hs, text) {
  const ma = nz(hs);
  if (!ma) return null;
  const cum = trichMenhDeKhangDinhAlt(text);
  if (!cum || cum.length < 3) return null;
  const cumNfc = cum.normalize('NFC');
  const daChe = cumNfc.replace(CUM_KY_THUAT_CO_KHONG, ' kythuat ');
  if (PHU_DINH_HOAC_DOI_LAP.test(daChe)) return null;
  const chuoi = chuoiTen(ma);
  if (chuoi.length < 2) return null;
  const nhanhCon = chuoi.slice(1).map((c) => c.tenVi).join(' | ').normalize('NFC').toLowerCase();
  const nhanhKhongDongGia = nhanhCon.replace(DONG_KHONG_PHAI_KIM_LOAI, ' ');
  const nhanhDaVatLieu = VAT_LIEU_HOAC_RE.test(nhanhKhongDongGia);
  const cumLow = cumNfc.toLowerCase();
  const cumKhongDongGia = cumLow.replace(DONG_KHONG_PHAI_KIM_LOAI, ' ');
  const mauThuan = [];

  // 1. Vật liệu nhánh cây (chỉ áp dụng trên nhánh đơn vật liệu — bỏ qua nhánh đa vật liệu nối bằng "hoặc")
  if (!nhanhDaVatLieu && /bằng\s+thép\s+không\s+[gr]ỉ/u.test(nhanhCon) && !/(?:trừ|không\s+phải)\s+(?:loại\s+)?(?:bằng\s+)?thép\s+không\s+[gr]ỉ/u.test(nhanhCon)) {
    const noiInox = /(?:thép\s+không\s+[gr]ỉ|(?:^|[^\p{L}])(?:inox|sus\s*\d{3})(?=$|[^\p{L}]))/u.test(cumLow);
    if (!noiInox) {
      const khac = cumKhongDongGia.match(/(?:^|[^\p{L}])(bằng\s+(?:đồng|nhôm|nhựa)|thép\s+(?:cacbon|carbon)|gang|plastic)(?=$|[^\p{L}])/u);
      const tenKhac = khac ? khac[1].trim() : '';
      if (tenKhac && (tenKhac.startsWith('thép') || !vatLieuCoTrongNhanh(nhanhKhongDongGia, tenKhac))) {
        mauThuan.push(`nhánh "bằng thép không gỉ" trái với "${tenKhac}"`);
      }
    }
  }
  if (!nhanhDaVatLieu && /bằng\s+gang\s+(?:đúc\s+)?không\s+dẻo/u.test(nhanhCon) && !/(?:trừ|không\s+phải)\s+(?:loại\s+)?(?:bằng\s+)?gang\s+(?:đúc\s+)?không\s+dẻo/u.test(nhanhCon)) {
    const noiGangKhongDeo = /gang\s+(?:đúc\s+)?không\s+dẻo/u.test(cumLow);
    if (!noiGangKhongDeo) {
      const khac = cumLow.match(/(?:^|[^\p{L}])(gang\s+(?:sắt\s+|đúc\s+)?dẻo|thép\s+không\s+[gr]ỉ|thép\s+đúc|inox)(?=$|[^\p{L}])/u);
      if (khac) mauThuan.push(`nhánh "bằng gang đúc không dẻo" trái với "${khac[1].trim()}"`);
    }
  }
  if (/phụ\s+kiện\s+(?:dạng\s+)?đúc/u.test(nhanhCon) && !/(?:trừ|không\s+phải)\s+(?:loại\s+)?phụ\s+kiện\s+(?:dạng\s+)?đúc/u.test(nhanhCon)) {
    const khac = cumLow.match(/(?:^|[^\p{L}])(không\s+đúc|thép\s+rèn|rèn\s+dập|tiện\s+từ\s+thép\s+thanh|rèn)(?=$|[^\p{L}])/u);
    if (khac) mauThuan.push(`nhánh "phụ kiện dạng đúc" trái với "${khac[1].trim()}"`);
  }
  if (!nhanhDaVatLieu && /(?:^|[^\p{L}])bằng\s+(?:hợp\s+kim\s+)?đồng(?=$|[^\p{L}])/u.test(nhanhKhongDongGia) && !/(?:trừ|không\s+phải|mạ|tráng|phủ|lót|bọc|lõi\s+cho)[^|]{0,30}bằng\s+(?:hợp\s+kim\s+)?đồng/u.test(nhanhKhongDongGia) && !/(?:^|[^\p{L}])(?:thép|sắt)(?=$|[^\p{L}])/u.test(nhanhKhongDongGia)) {
    if (!/(?:^|[^\p{L}])đồng(?=$|[^\p{L}])/u.test(cumKhongDongGia)) {
      const khac = cumLow.match(/(?:^|[^\p{L}])(bằng\s+(?:thép|nhôm|nhựa)|thép\s+(?:không\s+[gr]ỉ|cacbon|carbon)|gang|inox|plastic)(?=$|[^\p{L}])/u);
      const tenKhac = khac ? khac[1].trim() : '';
      if (tenKhac && !vatLieuCoTrongNhanh(nhanhKhongDongGia, tenKhac)) {
        mauThuan.push(`nhánh "bằng đồng" trái với "${tenKhac}"`);
      }
    }
  }
  if (!nhanhDaVatLieu && /(?:^|[^\p{L}])bằng\s+nhôm(?=$|[^\p{L}])/u.test(nhanhCon) && !/(?:trừ|không\s+phải|mạ|tráng|phủ|lót|bọc|lõi\s+cho)[^|]{0,30}bằng\s+nhôm/u.test(nhanhCon) && !/(?:^|[^\p{L}])(?:thép|sắt)(?=$|[^\p{L}])/u.test(nhanhCon)) {
    if (!/(?:^|[^\p{L}])nhôm(?=$|[^\p{L}])/u.test(cumLow)) {
      const khac = cumKhongDongGia.match(/(?:^|[^\p{L}])(bằng\s+(?:thép|đồng|nhựa)|thép\s+(?:không\s+[gr]ỉ|cacbon|carbon)|gang|inox|plastic)(?=$|[^\p{L}])/u);
      const tenKhac = khac ? khac[1].trim() : '';
      if (tenKhac && !vatLieuCoTrongNhanh(nhanhKhongDongGia, tenKhac)) {
        mauThuan.push(`nhánh "bằng nhôm" trái với "${tenKhac}"`);
      }
    }
  }

  // 2. Dạng hàng nhánh cây (phụ kiện ống 7307 và tương đương)
  if (/(?:^|[^\p{L}])mặt\s+bích(?=$|[^\p{L}])/u.test(nhanhCon) && !/(?:trừ|không\s+phải)\s+(?:loại\s+)?mặt\s+bích/u.test(nhanhCon)) {
    if (!/(?:^|[^\p{L}])bích(?=$|[^\p{L}])/u.test(cumLow)) {
      const khac = cumLow.match(/(?:^|[^\p{L}])(khuỷu|ống\s+cong|măng\s+sông|chạc|tê\s+nối|tê\s+ren|cút|kép|rắc\s+co|hàn\s+(?:đối\s+đầu|giáp\s+mối)|có\s+ren|nối\s+ren)(?=$|[^\p{L}])/u);
      if (khac) mauThuan.push(`nhánh "mặt bích" trái với "${khac[1].trim()}"`);
    }
  }
  if (/hàn\s+(?:đối\s+đầu|giáp\s+mối)/u.test(nhanhCon) && !/(?:trừ|không\s+phải)\s+(?:loại\s+)?hàn\s+(?:đối\s+đầu|giáp\s+mối)/u.test(nhanhCon)) {
    if (!/hàn\s+(?:đối\s+đầu|giáp\s+mối)/u.test(cumLow)) {
      const khac = cumLow.match(/(?:^|[^\p{L}])(có\s+ren|nối\s+ren|mặt\s+bích)(?=$|[^\p{L}])/u);
      if (khac) mauThuan.push(`nhánh "hàn giáp mối/hàn đối đầu" trái với "${khac[1].trim()}"`);
    }
  }
  if (/(?:ống\s+khuỷu,\s+khuỷu\s+nối\s+ống\s+và\s+măng\s+sông|khuỷu,\s+ống\s+cong\s+và\s+măng\s+sông)/u.test(nhanhCon)) {
    if (!/(?:^|[^\p{L}])(?:khuỷu|ống\s+cong|măng\s+sông)(?=$|[^\p{L}])/u.test(cumLow)) {
      const khac = cumLow.match(/(?:^|[^\p{L}])(mặt\s+bích|hàn\s+(?:đối\s+đầu|giáp\s+mối))(?=$|[^\p{L}])/u);
      if (khac) mauThuan.push(`nhánh "khuỷu, ống cong và măng sông" trái với "${khac[1].trim()}"`);
    }
  }

  if (!mauThuan.length) return null;
  const mauThuanVi = mauThuan.join('; ');
  const goc = chuoi.filter((c) => c.id !== chuoi[0].id).map((c) => `${c.id} "${c.tenVi}"`).join(' › ') || `${chuoi[0].id} "${chuoi[0].tenVi}"`;
  return {
    nguonLoai: 'AI_CHUA_KIEM',
    saiNhanhCay: true,
    cumAiViet: clip(cumNfc, 120),
    mauThuanVi,
    tenNguyenVan: goc,
    ghiChu: `Lý do AI gán cho mã ${ma} ("${clip(cumNfc, 80)}") mâu thuẫn trực tiếp với nhánh biểu thuế nguyên văn (${mauThuanVi}) — không dùng mã này làm phương án thay thế.`,
  };
}

/** Mã thay thế AI loại với lý do "dòng này dành cho X" mà X có chữ tên nguyên văn không có → nhãn AI_CHUA_KIEM. */
function kiemLyDoLoai(alt) {
  const ma = nz(alt?.hs);
  const raw = chuanVanBanAlt(alt?.reason || alt?.whyNot || '');
  if (!ma || !raw) return null;
  const trai = kiemTraiNhanhCay(ma, raw);
  if (trai) return trai;
  const m = raw.match(PHAM_VI);
  if (!m || coPhuDinhTruocNeo(raw, m.index)) return null;
  const chuoi = chuoiTen(ma);
  if (!chuoi.length) return null;
  const thua = tuKhongCo(m[1], chuoi.map((c) => c.tenVi));
  if (!thua) return null;
  const goc = chuoi.filter((c) => c.id !== chuoi[0].id).map((c) => `${c.id} "${c.tenVi}"`).join(' › ') || `${chuoi[0].id} "${chuoi[0].tenVi}"`;
  return {
    nguonLoai: 'AI_CHUA_KIEM',
    cumAiViet: clip(m[1], 120),
    tuKhongCoTrongTen: thua,
    tenNguyenVan: goc,
    ghiChu: `Lý do loại do AI viết gán cho dòng ${ma} chữ "${thua.join('", "')}" mà tên nguyên văn biểu thuế không có — chưa kiểm, không làm căn cứ loại mã này.`,
  };
}

/**
 * Điều kiện MET dạng PHỦ ĐỊNH ("Hàng không phải đầu nối có cáp hoặc dây dẫn kèm theo") mà cụm sau phủ định nói về một dòng
 * biểu thuế (khớp tên nguyên văn ≥ 1 cặp từ) nhưng thêm chữ tên nguyên văn trong nhóm không có → hạ UNKNOWN, nhãn AI_CHUA_KIEM.
 * @returns {Array} điều kiện đã kiểm (bản sao) — không đổi điều kiện khác.
 */
function kiemDieuKien(conditions, topHs, altCodes = []) {
  const list = Array.isArray(conditions) ? conditions : [];
  if (!list.length || !/^\d{8}$/.test(topHs)) return list;
  const pham = [...tenTrongNhom(topHs.slice(0, 4)), ...altCodes.flatMap((c) => chuoiTen(c).map((x) => x.tenVi))];
  return list.map((c) => {
    if (String(c?.status || '').toUpperCase() !== 'MET') return c;
    const traiVatLieu = mauThuanDieuKienVatLieu(c.fact, c.evidence);
    if (traiVatLieu) {
      return { ...c, status: 'UNKNOWN', nguonLoai: 'AI_CHUA_KIEM', mauThuanBangChung: true, ghiChu: traiVatLieu.lyDo };
    }
    const m = String(c.fact || '').match(PHU_DINH);
    if (!m) return c;
    const thua = tuKhongCo(m[1], pham);
    if (!thua) return c;
    return { ...c, status: 'UNKNOWN', nguonLoai: 'AI_CHUA_KIEM', tuKhongCoTrongTen: thua, ghiChu: `Điều kiện do AI viết gán cho dòng biểu thuế chữ "${thua.join('", "')}" mà tên nguyên văn không có — chưa kiểm, không tính ĐẠT.` };
  });
}

function nhomTokenSetOf(h4) {
  if (!_nhomTokens) _nhomTokens = new Map();
  if (!_nhomTokens.has(h4)) {
    _nhomTokens.set(h4, new Set(tuCoNghia(tenTrongNhom(h4).join(' '))));
  }
  return _nhomTokens.get(h4);
}

function dbLiveHs8Keys() {
  if (_dbLiveHs8) return _dbLiveHs8;
  const db = tienLeDb();
  _dbLiveHs8 = Object.keys(db).filter((k) => /^\d{8}$/.test(k) && T.nodeOf(k) && Array.isArray(db[k]) && db[k].length > 0);
  return _dbLiveHs8;
}

/**
 * Kiểm tra `dieuKien` của một mục loại trừ trong sổ tay có khớp chặt với mô tả hàng hay không (#3143):
 * chỉ xét các từ có nghĩa đặc trưng của `dieuKien` không nằm sẵn trong tên biểu thuế của nhóm `topH4`,
 * đòi hỏi điều kiện có ít nhất 3 từ đặc trưng và mô tả hàng phủ >= 3 từ (tỷ lệ >= 0,75) để không báo oan hàng phổ thông.
 */
function khopDieuKienLoaiTru(dieuKien, topH4OrSet, hangTokens) {
  if (!dieuKien || !hangTokens || hangTokens.size < 3) return false;
  const nhomSet = topH4OrSet instanceof Set ? topH4OrSet : nhomTokenSetOf(String(topH4OrSet || ''));
  const dkTokens = [...new Set(tuCoNghia(dieuKien))].filter((w) => !nhomSet.has(w));
  if (dkTokens.length < 3) return false;
  let khop = 0;
  for (const w of dkTokens) {
    if (hangTokens.has(w)) khop += 1;
  }
  return khop >= 3 && (khop / dkTokens.length) >= 0.75;
}

/**
 * Mở rộng danh sách mã 8 số có tiền lệ hiệu lực thuộc nhóm/mã cạnh tranh của `top` (#3143 Tầng 1):
 * chỉ mở rộng khi (i) `top` có tiền lệ bị thay thế trực tiếp sang mã khác (`tien-le-thay-the.json`),
 * hoặc (ii) mục loại trừ trong sổ tay nhóm 4 số của `top` có `dieuKien` khớp chặt với hàng đang phân loại.
 * Không mở rộng mù toàn nhóm loại trừ, conflicts.json hay cặp chưa duyệt để giữ nguyên mức báo oan.
 */
function moRongMaCanhTranh(top, hang) {
  if (!/^\d{8}$/.test(top)) return [];
  const db = tienLeDb();
  const liveKeys = dbLiveHs8Keys();
  const out = new Set();
  const topH4 = top.slice(0, 4);
  const themTienTo = (rawPfx) => {
    const d = nz(rawPfx);
    if (d.length < 4) return;
    if (d.length === 8) {
      if (d !== top && T.nodeOf(d) && Array.isArray(db[d]) && db[d].length > 0) out.add(d);
      return;
    }
    for (const k of liveKeys) {
      if (k !== top && k.startsWith(d)) out.add(k);
    }
  };
  for (const m of timTienLeBiThayTheoMa(top)) {
    if (m.moi?.ma && m.moi.ma !== top) themTienTo(m.moi.ma);
  }
  const textHang = [hang?.tenHang, hang?.moTa].filter(Boolean).join('. ').trim();
  const hangTokens = textHang ? new Set(tuCoNghia(textHang)) : null;
  if (hangTokens && hangTokens.size >= 3) {
    const loaiTruMap = loaiTruSoTayMapOf(topH4);
    if (loaiTruMap.size > 0) {
      const nhomSet = nhomTokenSetOf(topH4);
      for (const [nh, info] of loaiTruMap.entries()) {
        if (khopDieuKienLoaiTru(info?.dieuKien, nhomSet, hangTokens)) {
          themTienTo(nh);
        }
      }
    }
  }
  return [...out];
}

/**
 * Tìm tiền lệ hiệu lực ở nhóm/mã cạnh tranh trái chiều với `topHs` (#3143 Tầng 2 — 0 LLM, tổng quát).
 * Chỉ kích hoạt khi hàng khớp mục `confusion-pairs` chứa `topHs` ở một phía hoặc `topHs` có TB-TCHQ đã bị
 * Hải quan thay thế sang mã khác liên quan tới mặt hàng, và nhóm cạnh tranh có tiền lệ hiệu lực cùng năm
 * hoặc mới hơn tiền lệ hiệu lực ủng hộ `topHs`. Không tự ghi đè mã chọn (ADR-0017).
 */
function timTienLeTraiChieuNhomCanhTranh(topHs, hang, ungVien = []) {
  const top = nz(topHs);
  const rong = { coTraiChieu: false, topHs: top, namUngHoMax: 0, tienLeBiThay: [], nhomCanhTranh: [], tongSoTienLe: 0 };
  if (!/^\d{8}$/.test(top) || !hang) return rong;
  const textHang = [hang.tenHang, hang.moTa, hang.tenGoc].filter(Boolean).join('. ').trim();
  if (textHang.length < 2) return rong;

  const topH4 = top.slice(0, 4);
  const db = tienLeDb();
  const dbGoc = tienLeGocDb();
  const cp = confusionPairsMod();
  const loaiTruMap = loaiTruSoTayMapOf(topH4);

  const cpMatches = [];
  if (cp?.matchByText) {
    for (const { entry, matchedAlias } of cp.matchByText(textHang)) {
      const inDecl = (entry._declared || []).some((p) => p.length >= 4 && top.startsWith(p));
      const inCorr = (entry._correct || []).some((p) => p.length >= 4 && top.startsWith(p));
      if (!inDecl && !inCorr) continue;
      const topSide = inDecl && !inCorr ? 'declared' : (inCorr && !inDecl ? 'correct' : 'both');
      const rawOpp = topSide === 'declared'
        ? (entry._correct || [])
        : (topSide === 'correct' ? (entry._declared || []) : [...(entry._correct || []), ...(entry._declared || [])]);
      const oppPrefixes = [...new Set(rawOpp.filter((p) => p.length >= 4 && p.slice(0, 4) !== topH4))];
      if (oppPrefixes.length) cpMatches.push({ entry, matchedAlias, topSide, oppPrefixes });
    }
  }

  const rawBiThay = timTienLeBiThayTheoMa(top).filter((m) => m.moi?.ma && nz(m.moi.ma) !== top && T.nodeOf(nz(m.moi.ma)));
  const tienLeBiThay = [];
  for (const m of rawBiThay) {
    const maMoi = nz(m.moi.ma);
    const khopCap = cpMatches.some((cm) => cm.oppPrefixes.some((p) => maMoi.startsWith(p)));
    let khopTen = false;
    if (!khopCap) {
      const soCu = chuanSoTb(m.cu.soHieu);
      const soMoi = chuanSoTb(m.moi.soHieu);
      const gocCu = (Array.isArray(dbGoc[top]) ? dbGoc[top] : []).filter((r) => chuanSoTb(r.tbTchqNumber) === soCu);
      const songMoi = (Array.isArray(db[maMoi]) ? db[maMoi] : []).filter((r) => chuanSoTb(r.tbTchqNumber) === soMoi);
      khopTen = [...gocCu, ...songMoi].some((r) => doGiongTenHang(hang, r.productName).giong);
    }
    if (khopCap || khopTen) {
      tienLeBiThay.push({
        soHieuCu: m.cu.soHieu,
        ngayCu: m.cu.ngay || null,
        maCu: m.cu.ma,
        soHieuMoi: m.moi.soHieu,
        ngayMoi: m.moi.ngay || null,
        maMoi,
        trich: m.canCu?.trich || null,
      });
    }
  }

  if (cpMatches.length === 0 && tienLeBiThay.length === 0) return rong;

  let namUngHoMax = 0;
  for (const e of Array.isArray(db[top]) ? db[top] : []) {
    if (doGiongTenHang(hang, e.productName).giong) {
      const y = Number(e.year) || Number(String(e.issuedDate || '').slice(0, 4)) || 0;
      if (y > namUngHoMax) namUngHoMax = y;
    }
  }
  for (const b of tienLeBiThay) {
    const yCu = Number(String(b.ngayCu || '').slice(0, 4)) || 0;
    if (yCu > namUngHoMax) namUngHoMax = yCu;
  }

  const byCode = new Map();
  const ensureBucket = (hs8) => {
    const c = nz(hs8);
    if (!/^\d{8}$/.test(c) || c === top || !T.nodeOf(c)) return null;
    if (!byCode.has(c)) {
      const nh4 = c.slice(0, 4);
      byCode.set(c, {
        hs: c,
        nhom4: nh4,
        coThayTheTrucTiep: false,
        loaiTruSoTay: loaiTruMap.has(nh4),
        topInDeclared: false,
        pairIds: new Set(),
        tieuChiPhanBietVi: null,
        tieuChiTuCapChuaDuyet: false,
        recs: new Map(),
      });
    }
    return byCode.get(c);
  };
  const addRec = (bucket, rec, uuTien = 0) => {
    const num = chuanSoTb(rec?.tbTchqNumber || rec?.soHieu);
    if (!num) return;
    const nam = Number(rec?.year || rec?.nam) || Number(String(rec?.issuedDate || rec?.ngay || '').slice(0, 4)) || 0;
    const ngay = rec?.issuedDate || rec?.ngay || null;
    const tenHang = clip(rec?.productName || rec?.tenHang || '', 120);
    const rich = tenHang.length + (ngay ? 50 : 0);
    const prev = bucket.recs.get(num);
    if (!prev || uuTien > prev.uuTien || (uuTien === prev.uuTien && (nam > prev.nam || (nam === prev.nam && rich > prev.rich)))) {
      bucket.recs.set(num, {
        soHieu: String(rec?.tbTchqNumber || rec?.soHieu || '').trim(),
        nam: nam || null,
        ngay,
        tenHang,
        uuTien,
        rich,
      });
    }
  };

  for (const b of tienLeBiThay) {
    const bucket = ensureBucket(b.maMoi);
    if (!bucket) continue;
    bucket.coThayTheTrucTiep = true;
    bucket.topInDeclared = true;
    const soMoi = chuanSoTb(b.soHieuMoi);
    let coTrongDb = false;
    for (const e of Array.isArray(db[b.maMoi]) ? db[b.maMoi] : []) {
      const eNum = chuanSoTb(e.tbTchqNumber);
      if (eNum === soMoi) {
        addRec(bucket, e, 2);
        coTrongDb = true;
      } else if (doGiongTenHang(hang, e.productName).giong) {
        addRec(bucket, e, 1);
      }
    }
    if (!coTrongDb) {
      addRec(bucket, { soHieu: b.soHieuMoi, ngay: b.ngayMoi, tenHang: b.trich || '' }, 2);
    }
  }

  const dbLiveKeys = dbLiveHs8Keys().filter((k) => k !== top && k.slice(0, 4) !== topH4);
  for (const cm of cpMatches) {
    const refMap = new Map();
    for (const r of cm.entry.sourceRefs || []) {
      const n = chuanSoTb(r?.reference);
      if (!n) continue;
      if (!refMap.has(n)) refMap.set(n, []);
      refMap.get(n).push({ year: namCuaRef(r), noteVi: r?.noteVi || '' });
    }
    for (const pfx of cm.oppPrefixes) {
      const keys = pfx.length === 8
        ? (Array.isArray(db[pfx]) && pfx !== top && pfx.slice(0, 4) !== topH4 && T.nodeOf(pfx) ? [pfx] : [])
        : dbLiveKeys.filter((k) => k.startsWith(pfx));
      for (const hs8 of keys) {
        const list = Array.isArray(db[hs8]) ? db[hs8] : [];
        const matched = [];
        for (const e of list) {
          const eNum = chuanSoTb(e.tbTchqNumber);
          const specs = refMap.get(eNum);
          const refOk = Array.isArray(specs) && specs.some((sp) => !sp.year || !e.year || Number(e.year) === sp.year);
          const giongTen = doGiongTenHang(hang, e.productName).giong;
          if (giongTen) {
            matched.push({ e, uuTien: refOk ? 1 : 0 });
          }
        }
        const bucket = matched.length ? ensureBucket(hs8) : (byCode.get(hs8) || null);
        if (!bucket) continue;
        bucket.pairIds.add(cm.entry.id);
        if (cm.topSide === 'declared') bucket.topInDeclared = true;
        const capDaDuyet = Boolean(cm.entry.verified);
        if (!bucket.tieuChiPhanBietVi || (bucket.tieuChiTuCapChuaDuyet && capDaDuyet)) {
          const ruleHit = (cm.entry.rules || []).find((r) => r?.hs && hs8.startsWith(nz(r.hs)) && r.ifVi);
          const tcMoi = cm.entry.essenceTestVi || ruleHit?.ifVi || null;
          if (tcMoi) {
            bucket.tieuChiPhanBietVi = tcMoi;
            bucket.tieuChiTuCapChuaDuyet = !capDaDuyet;
          }
        }
        for (const m of matched) addRec(bucket, m.e, m.uuTien);
      }
    }
  }

  const ungVienSet = new Set((Array.isArray(ungVien) ? ungVien : []).map(nz).filter((x) => /^\d{8}$/.test(x)));
  const nhomCanhTranh = [];
  for (const bucket of byCode.values()) {
    const allRecs = [...bucket.recs.values()];
    const filtered = allRecs.filter((r) => {
      const y = Number(r.nam) || 0;
      if (bucket.topInDeclared || bucket.coThayTheTrucTiep) {
        return namUngHoMax === 0 ? true : y >= namUngHoMax;
      }
      return y > namUngHoMax && y > 0;
    });
    if (!filtered.length) continue;
    filtered.sort((a, b) => (b.uuTien - a.uuTien) || ((b.nam || 0) - (a.nam || 0)) || String(b.ngay || '').localeCompare(String(a.ngay || '')) || a.soHieu.localeCompare(b.soHieu));
    const cungNhom = bucket.nhom4 === topH4;
    const lt = loaiTruMap.get(bucket.nhom4);
    const tcTuCap = bucket.tieuChiPhanBietVi
      ? (bucket.tieuChiTuCapChuaDuyet && !/chưa\s+duyệt/iu.test(bucket.tieuChiPhanBietVi)
        ? `Chưa duyệt (tham khảo): ${bucket.tieuChiPhanBietVi}`
        : bucket.tieuChiPhanBietVi)
      : null;
    const tc = tcTuCap
      || (lt?.dieuKien ? `Sổ tay nhóm ${topH4} loại trừ sang ${bucket.nhom4}: ${lt.dieuKien}.` : null)
      || (cungNhom
        ? `Cùng nhóm ${topH4} — đối chiếu tiêu đề phân nhóm và mô tả nguyên văn dòng ${fmt8(bucket.hs)} với dòng ${fmt8(top)} theo bản chất và thông số kỹ thuật của hàng.`
        : `Đối chiếu chú giải nhóm ${bucket.nhom4} với nhóm ${topH4} theo bản chất và điều kiện sử dụng thực tế của hàng.`);
    nhomCanhTranh.push({
      hs: bucket.hs,
      nhom4: bucket.nhom4,
      cungNhom,
      maxYear: filtered.reduce((mx, r) => Math.max(mx, Number(r.nam) || 0), 0),
      coThayTheTrucTiep: bucket.coThayTheTrucTiep,
      loaiTruSoTay: bucket.loaiTruSoTay,
      trongUngVien: ungVienSet.has(bucket.hs),
      pairIds: [...bucket.pairIds].sort(),
      tieuChiPhanBietVi: clip(tc, 300),
      tienLe: filtered.map(({ soHieu, nam, ngay, tenHang }) => ({ soHieu, nam, ngay, tenHang })),
    });
  }

  nhomCanhTranh.sort((a, b) => (
    (Number(b.coThayTheTrucTiep) - Number(a.coThayTheTrucTiep))
    || ((b.maxYear || 0) - (a.maxYear || 0))
    || (Number(b.loaiTruSoTay) - Number(a.loaiTruSoTay))
    || (b.tienLe.length - a.tienLe.length)
    || a.hs.localeCompare(b.hs)
  ));

  const tongSoTienLe = nhomCanhTranh.reduce((s, x) => s + x.tienLe.length, 0);
  return {
    coTraiChieu: nhomCanhTranh.length > 0,
    topHs: top,
    namUngHoMax,
    tienLeBiThay,
    nhomCanhTranh,
    tongSoTienLe,
  };
}

/**
 * kiemTruocChot({ topHs, hang:{tenHang, moTa}, ungVien:[hs] }) → { coCo, canhBao[], deXuat[] }
 *   ungVien: mã ứng viên đã có trong lượt (results, mã thay thế AI, mã tiền lệ trong hồ sơ) — để tìm TB cùng loại hàng.
 *   canhBao: [{ ma, noiDung, evidence[], maDeNghiXem[], nguon[], basis:'HEURISTIC' }]
 *   deXuat:  [{ hs, reason, source, evidence[] }] ≤ MA_DE_XUAT_TOI_DA — mã đề nghị xem (tiền lệ cùng loại trước, luật sau).
 */
function kiemTruocChot({ topHs, hang, ungVien = [] } = {}) {
  const top = nz(topHs);
  const coTop = /^\d{8}$/.test(top);
  const rong = { coCo: false, canhBao: [], deXuat: [] };
  if (!hang || !(hang.tenHang || hang.moTa)) return rong;
  if (!coTop && (!Array.isArray(ungVien) || !ungVien.length)) return rong;
  const canhBao = [];
  const deXuat = new Map();
  const them = (hs, reason, source, evidence, extra = {}) => {
    if ((!coTop || hs !== top) && /^\d{8}$/.test(hs) && T.nodeOf(hs) && !deXuat.has(hs)) {
      deXuat.set(hs, { hs, reason: clip(reason, 400), source, evidence, ...extra });
    }
  };

  const lk = coTop ? luatLoaiKhac(top, hang) : [];
  const baseCodes = [...ungVien.map(nz), ...lk.flatMap((c) => c.maDeNghiXem || [])].filter((c) => /^\d{8}$/.test(c));
  const baseSet = new Set(baseCodes);
  const moRong = coTop ? moRongMaCanhTranh(top, hang) : [];
  const codes = [...new Set([...baseCodes, ...moRong])];
  // OZV-517 (ý (5)): luật "Loại khác" của #725-46 có hiệu lực với mã sắp chốt ⇒ KHÔNG đôn mã tiền lệ lên vị trí 1.
  const nguoc = tienLeNguoc(coTop ? top : null, codes, hang, {
    chanChacChan: lk.length === 0,
    chiChacChanTrong: coTop ? baseSet : null,
  });

  for (const x of nguoc.slice(0, MA_DE_XUAT_TOI_DA)) {
    const ds = x.tb.slice(0, 4).map((t) => `${t.so}${t.nam ? ` (${t.nam})` : ''}`).join(', ');
    const evMa = [
      ...x.tb.slice(0, 4).map((t) => `${t.so}: "${t.ten}" → ${fmt8(x.hs)} (độ giống tên hàng ${t.diem})`),
      `tên dòng ${fmt8(x.hs)} trong biểu thuế (nguyên văn): "${chuoiTen(x.hs).slice(1).map((c) => c.tenVi).join(' › ')}"`,
    ];
    const extraGop = x.maDaBietGop ? { maDaBietGop: true, lyDoMaDaBietGop: x.lyDoMaDaBietGop || LY_DO_MA_DA_BIET_GOP } : {};
    if (coTop) {
      const evCanhBao = [
        ...evMa,
        `mã máy chốt ${fmt8(top)}: ${tenDong(top) ? `"${tenDong(top)}"` : '—'}; không có TB cùng loại hàng nào kết luận mã này giống hơn`,
      ];
      canhBao.push({
        ma: 'TIEN_LE_CUNG_LOAI_KHAC_MA',
        noiDung: `Tiền lệ cùng loại hàng ngược kết luận: ${x.tb.length} TB-TCHQ (${ds}) có tên hàng giống hàng đang phân loại kết luận ${fmt8(x.hs)}, máy chốt ${fmt8(top)}. Tiền lệ là tín hiệu, không phải căn cứ GIR — chuyên viên đối chiếu.`,
        evidence: evCanhBao,
        maDeNghiXem: [x.hs],
        nguon: [{ duongDan: 'data/precedents.json' }, { duongDan: 'lib/giong-ten-hang.js#doGiongTenHang' }],
        basis: 'HEURISTIC',
        ...extraGop,
      });
    }
    them(x.hs, `Dòng ${fmt8(x.hs)} (nguyên văn): "${chuoiTen(x.hs).slice(1).map((c) => c.tenVi).join(' › ')}". Tiền lệ cùng loại hàng: ${ds} kết luận mã này cho "${x.tb[0].ten}".`, 'kiem-truoc-chot:tien-le', evMa, { ...extraGop, chacChan: Boolean(x.chacChan), diem: x.best, chung: x.bestChung || 0, soTienLe: x.tb[0]?.so || null });
  }
  for (const c of lk) {
    canhBao.push({ ma: c.ma, noiDung: c.noiDung, evidence: c.evidence, maDeNghiXem: c.maDeNghiXem, nguon: c.nguon, basis: 'HEURISTIC' });
    const laCon = (c.maDeNghiXem || []).filter((hs) => /^\d{8}$/.test(hs));
    // Trong các dòng của tiêu đề bị trừ: dòng có TB cùng loại hàng đứng trước (đã thêm ở trên), sau đó các dòng có tên.
    for (const hs of laCon) {
      const goc = chuoiTen(hs).slice(1).map((x) => x.tenVi).join(' › ');
      them(hs, `Dòng ${fmt8(hs)} (nguyên văn): "${goc}". Luật "Loại khác" bị trừ (máy, không AI): ${fmt8(top)} là dòng "Loại khác", phạm vi TRỪ ${c.nut} "${T.nodeOf(c.nut)?.tenVi || ''}".`, 'kiem-truoc-chot:loai-khac', c.evidence);
    }
  }
  const dx = [...deXuat.values()].slice(0, MA_DE_XUAT_TOI_DA);
  return { coCo: canhBao.length > 0, canhBao, deXuat: dx };
}

module.exports = { kiemTruocChot, timTienLeTraiChieuNhomCanhTranh, moRongMaCanhTranh, kiemLyDoLoai, kiemTraiNhanhCay, kiemDieuKien, tienLeNguoc, luatLoaiKhac, tuKhongCo, chuoiTen, MA_DE_XUAT_TOI_DA, _reset: () => { _tb = null; _tbChet = null; _tbGoc = null; _cpMod = null; _soTayGates = null; _nhomTokens = null; _dbLiveHs8 = null; } };
