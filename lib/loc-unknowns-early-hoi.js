// lib/loc-unknowns-early-hoi.js — Bộ lọc tất định cho r1.verify.unknowns trước earlyExitHoi (#3221 mục 3a)
// và bộ nhận diện bo mạch đã gắn linh kiện chủ động (Chú giải 8 Chương 85).
//
// Nguyên tắc:
//  - CHỈ đọc văn bản CÓ CĂN CỨ (groundedText = groundingSourceOf(raw) + imageTexts + evidence đạt verifyQuote).
//    Không dùng phỏng đoán chưa kiểm chứng của LLM vòng 1.
//  - Thuần tất định, 0 LLM, 0 mạng, không đọc tệp kho trực tiếp (tránh trôi đồ thị dau-noi.json).
//  - Mọi unknown bị bỏ đều ghi { text, lyDo, bangChung } để kiểm toán.

let _soTay = null;
const chatLieuTrong = (t) => (_soTay ||= require('./so-tay-gates.js')).chatLieuTrong(t);

const nz = (s) => String(s || '').replace(/\D/g, '');
const clip = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

let _tv = null;
const TV = () => (_tv ||= require('./tu-vung.js'));
let _dk = null;
const DK = () => (_dk ||= require('./dieu-kien-so.js'));

const RE_BO_MACH_DANH_TU = /(?<![\p{L}\d])(?:bo\s+mạch|bản\s+mạch|tấm\s+mạch\s+in|mạch\s+in|pcb|pcba|mainboard|motherboard|single[\s-]board\s+computer|sbc)(?![\p{L}\d])/iu;
const RE_CHUA_GAN_LINH_KIEN = /(?<![\p{L}\d])(?:chưa\s+(?:gắn|lắp|hàn)(?:\s+(?:ráp|đầy\s+đủ|các))?\s+linh\s+kiện|chưa\s+lắp\s+ráp\s+(?:đầy\s+đủ|linh\s+kiện)|mạch\s+in\s+(?:trắng|trần|cơ\s+bản)|bare\s+pcb|unpopulated|blank\s+pcb)(?![\p{L}\d])/iu;
const RE_LINH_KIEN_GAN_TREN_BO = /(?<![\p{L}\d])(?:soc|cpu|vi\s+xử\s+lý|vi\s+điều\s+khiển|mcu|fpga|ram|ddr\d*|emmc|nand\s+flash|nor\s+flash|ic|chip|transistor|mosfet|điốt|diode|lvds|hdmi|edp|usb|rs232|rs485|gpio|i2c|spi|ethernet|wifi|bluetooth|đã\s+gắn\s+linh\s+kiện|đã\s+lắp\s+ráp\s+linh\s+kiện)(?![\p{L}\d])/iu;
const RE_LOI_TINH_TOAN = /(?<![\p{L}\d])(?:soc|cpu|vi\s+xử\s+lý)(?![\p{L}\d])/iu;
const RE_BO_NHO_RAM = /(?<![\p{L}\d])(?:ram|ddr\d*)(?![\p{L}\d])/iu;
const RE_LUU_TRU_OS = /(?<![\p{L}\d])(?:emmc|ssd|hdd|rom|flash|android|linux|windows)(?![\p{L}\d])/iu;

const RE_KICH_THUOC = /(?:M\d+(?:\.\d+)?\s*[x×*]\s*\d+(?:\.\d+)?(?:\s*[x×*]\s*\d+(?:\.\d+)?)?\s*(?:mm|cm|m)?|\d+(?:[.,]\d+)?\s*[*x×]\s*\d+(?:[.,]\d+)?(?:\s*[*x×]\s*\d+(?:[.,]\d+)?)?\s*(?:mm|cm|m)?|[Øø]\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|m)?|\d+(?:[.,]\d+)?\s*(?:mm|cm|inch|")\b)/iu;
const RE_TINH_TRANG = /(?<![\p{L}\d])(?:mới\s*100|hàng\s+mới|brand\s+new|đã\s+qua\s+sử\s+dụng|hàng\s+cũ|cũ)(?![\p{L}\d])/iu;
const RE_NHAN_HIEU = /(?<![\p{L}\d])(?:hiệu|nhãn\s+hiệu|thương\s+hiệu|brand)\s*[:：]?\s*([A-Za-z0-9][\w.-]{1,30})/iu;
const RE_CONG_SUAT = /(?<![\p{L}\d])(\d+(?:[.,]\d+)?\s*(?:w|kw|mw|hp|va|kva))(?![\p{L}\d])/iu;
const RE_DIEN_AP = /(?<![\p{L}\d])(\d+(?:[.,]\d+)?\s*(?:v|kv|mv|vdc|vac))(?![\p{L}\d])/iu;
const RE_DONG_DIEN_LOAI = /(?<![\p{L}\d])(?:1\s*chiều|một\s+chiều|dc|xoay\s+chiều|ac)(?![\p{L}\d])/iu;
const RE_NHAP_RIENG = /(?<![\p{L}\d])(?:nhập\s+khẩu\s+riêng\s+rẽ|nhập\s+riêng\s+rẽ|nhập\s+riêng)(?![\p{L}\d])/iu;
const RE_CHUNG_DUNG_CHUYEN = /(?<![\p{L}\d])(?:chuyên\s+dùng|dùng\s+riêng|chỉ\s+dùng\s+cho|có\s+dùng\s+được\s+cho\s+máy\s+khác|thuộc\s+mã\s+nào|mã\s+(?:hs|nhóm)\s+nào)(?![\p{L}\d])/iu;
const RE_DA_NANG = /(?<![\p{L}\d])(?:dùng\s+chung|đa\s+năng|nhiều\s+loại\s+máy)(?![\p{L}\d])/iu;

function catRe(re, text) {
  const s = String(text || '').slice(0, 8000);
  const m = re.exec(s);
  return m ? m[0].trim() : null;
}

/**
 * Nhận diện bo mạch đã gắn linh kiện chủ động / giao tiếp (loại khỏi 85.34 theo Chú giải 8 Chương 85).
 * Chú ý: "chưa lắp vỏ" là chưa có vỏ hộp, KHÔNG phải chưa gắn linh kiện.
 */
function boMachDaGanLinhKien(text) {
  const s = String(text || '').slice(0, 8000);
  if (!RE_BO_MACH_DANH_TU.test(s)) return false;
  if (RE_CHUA_GAN_LINH_KIEN.test(s)) return false;
  return RE_LINH_KIEN_GAN_TREN_BO.test(s);
}

/** Bo mạch có đủ lõi tính toán (SoC/CPU + RAM + lưu trữ/OS) — buộc leo vòng 2 đọc Chú giải 6(A) Chương 84 (8471 vs 8473). */
function boMachCoLoiTinhToan(text) {
  const s = String(text || '').slice(0, 8000);
  if (!boMachDaGanLinhKien(s)) return false;
  return RE_LOI_TINH_TOAN.test(s) && RE_BO_NHO_RAM.test(s) && RE_LUU_TRU_OS.test(s);
}

/** Tập tên fact đã có trong sổ tay của các nhóm giả thuyết (để biết tiêu chí có quyết định mã không). */
function tapFactSoTay(headings, loadSoTay) {
  const facts = new Set();
  if (typeof loadSoTay !== 'function') return facts;
  for (const h4 of headings) {
    if (!/^\d{4}$/.test(h4)) continue;
    let s = null;
    try { s = loadSoTay(h4); } catch { s = null; }
    if (!s) continue;
    const rawStr = JSON.stringify({
      tieuChi6: s.tieuChi6 || [],
      dieuKienNut: s.dieuKienNut || [],
      dong8: (s.dong8 || []).map((d) => ({ dieuKien: d.dieuKien, dieuKienSo: d.dieuKienSo })),
    }).toLowerCase();
    for (const tok of [
      'congsuat', 'cong_suat', 'dienap', 'dien_ap',
      'khoiluong', 'khoi_luong', 'trongluong', 'trong_luong', 'weight',
      'kichthuoc', 'kich_thuoc', 'chieudai', 'chieu_dai', 'chieurong', 'chieu_rong', 'chieucao', 'chieu_cao',
      'duongkinh', 'duong_kinh', 'beday', 'be_day', 'doday', 'do_day', 'thickness', 'length', 'width', 'height', 'diameter',
      'lammat', 'lam_mat', 'water', 'air-cooled', 'giainhiet', 'cooling',
    ]) {
      if (rawStr.includes(tok)) facts.add(tok);
    }
  }
  return facts;
}

/** Lấy chuỗi grounded từ unknown (hỗ trợ cả string lẫn object {fact|question}). */
function chuanUnknown(u) {
  if (u && typeof u === 'object') return String(u.fact || u.question || '').trim();
  return String(u || '').trim();
}

/**
 * Kiểm tra một unknown đơn lẻ trên groundedText và các giả thuyết ứng viên.
 * Trả { bo: boolean, lyDo?: string, bangChung?: string }.
 */
function xetMotUnknown(uStr, { groundedText, topHs, headings, factSet }) {
  const u = String(uStr || '').slice(0, 500).trim();
  if (!u) return { bo: true, lyDo: 'RONG', bangChung: '' };
  const g = String(groundedText || '').slice(0, 8000);
  const gLow = g.toLowerCase();

  // 1. Metadata / chứng nhận / thông tin kỹ thuật không quyết định mã HS.
  if (/(?<![\p{L}\d])(?:pinout|sơ\s+đồ\s+chân|schematic|chứng\s+nhận\s+(?:wifi|4g|hợp\s+quy|fcc|ce|rohs|cr)|chứng\s+chỉ\s+hợp\s+quy|hợp\s+quy|serial|số\s+lô|batch)(?![\p{L}\d])/iu.test(u)) {
    return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'thông tin chứng nhận/sơ đồ chân không thuộc tiêu chí phân loại HS' };
  }
  if (/^\s*(?:model|nhà\s+sản\s+xuất|hãng\s+sản\s+xuất|nsx|thương\s+hiệu|model\s*[,/]\s*nhà\s+sản\s+xuất|model\s*\/\s*hãng\s+sản\s+xuất)\s*[?.:]*\s*$/iu.test(u)) {
    return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'model/nhà sản xuất không thay đổi mã HS' };
  }
  if (/(?<![\p{L}\d])(?:ứng\s+dụng\s+cuối(?:\s+cùng)?)(?![\p{L}\d])/iu.test(u) && boMachDaGanLinhKien(g) && headings.every((h) => ['8471', '8473', '8534'].includes(h))) {
    return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'ứng dụng cuối không tách dòng trong 8471/8473' };
  }

  // 2. Câu kiểu "(nếu cần thiết ... dù mã XXXXX thường gộp chung)" hoặc hỏi làm mát khí/nước khi sổ tay không tách.
  if (/(?:thường\s+gộp\s+chung|nếu\s+cần\s+thiết\s+cho\s+phân\s+loại\s+chi\s+tiết\s+hơn)/iu.test(u)) {
    return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'chính R1 ghi mã phân nhóm gộp chung' };
  }
  if (/(?:làm\s+mát|giải\s+nhiệt)(?:\s+bằng)?\s+(?:khí\s+hay\s+nước|nước\s+hay\s+khí)/iu.test(u) && !factSet.has('lammat') && !factSet.has('lam_mat') && !factSet.has('water')) {
    return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'phân nhóm ứng viên không tách theo làm mát khí/nước' };
  }

  // 3. Chuyên dùng / máy đích (Chú giải 2(b) Phần XVI) — chỉ bỏ khi groundedText đã có dungCho đặc trưng khớp phân nhóm/nhóm.
  if (RE_CHUNG_DUNG_CHUYEN.test(u) && !RE_DA_NANG.test(g)) {
    let dc = null;
    try { dc = TV().docGiaTri('dungCho', g); } catch { dc = null; }
    if (dc?.trangThai === 'DA_CO' && dc.giaTri && dc.bangChung && gLow.includes(String(dc.bangChung).toLowerCase())) {
      const pn = nz(topHs).slice(0, 6) || nz(topHs).slice(0, 4);
      let coDacTrung = false;
      try { coDacTrung = DK().coCumPhanBiet(dc.giaTri, pn); } catch { coDacTrung = false; }
      if (coDacTrung) {
        return { bo: true, lyDo: 'DA_CO_MAY_DICH_2B', bangChung: dc.bangChung };
      }
    }
  }

  // 4. Trạng thái lắp ráp bo mạch & đế cắm module (ca RK3566).
  if (/(?:đã\s+(?:lắp\s+đủ|gắn|lắp\s+ráp)\s+(?:các\s+)?linh\s+kiện\s+chưa)/iu.test(u) && !/\bhay\b/iu.test(u)) {
    if (boMachDaGanLinhKien(g)) {
      const bc = catRe(RE_LINH_KIEN_GAN_TREN_BO, g) || 'bo mạch có linh kiện';
      return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
    }
    const bare = catRe(RE_CHUA_GAN_LINH_KIEN, g);
    if (bare) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bare };
  }
  if (/(?:module\s*4g\s+có\s+kèm\s*(?:theo)?\s*không)/iu.test(u)) {
    const bc = catRe(/(?:có\s+kèm|không\s+kèm|chưa\s+kèm)\s+module\s*4g/iu, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }

  // 5. Các thuộc tính đã có nguyên văn trong mô tả gốc (không bỏ nếu câu hỏi là A hay B mà chưa có A/B).
  if (/(?:chứng\s+từ.*nhập\s+riêng|nhập\s+riêng\s+không\s+kèm)/iu.test(u)) {
    const bc = catRe(RE_NHAP_RIENG, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }
  if (/(?:loại\s+động\s+cơ\s*(?:ac\s+hay\s+dc|1\s*chiều\s+hay\s+xoay\s+chiều))/iu.test(u)) {
    const bc = catRe(RE_DONG_DIEN_LOAI, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }
  if (/(?<![\p{L}\d])(?:công\s+suất)(?![\p{L}\d])/iu.test(u) && !/(?<![\p{L}\d])(?:điện\s+áp|nguồn)(?![\p{L}\d])/iu.test(u)) {
    const bc = catRe(RE_CONG_SUAT, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }
  if (/(?<![\p{L}\d])(?:điện\s+áp)(?![\p{L}\d])/iu.test(u) && !/(?<![\p{L}\d])(?:lưu\s+lượng|áp\s+suất)(?![\p{L}\d])/iu.test(u)) {
    const bc = catRe(RE_DIEN_AP, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }
  if (/(?:nguồn\s+điện\s*[,/]\s*công\s+suất|công\s+suất\s*[,/]\s*nguồn\s+điện|nguồn\s*[,/]\s*công\s+suất)/iu.test(u)) {
    const bcP = catRe(RE_CONG_SUAT, g);
    const bcV = catRe(RE_DIEN_AP, g);
    if (bcP && bcV) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: `${bcV}, ${bcP}` };
    if (!factSet.has('congsuat') && !factSet.has('cong_suat') && !factSet.has('dienap') && !factSet.has('dien_ap')) {
      return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'nhóm/phân nhóm ứng viên không tách theo nguồn/công suất' };
    }
  }
  if (/^\s*(?:kích\s+thước\s*[,/]\s*trọng\s+lượng|trọng\s+lượng\s*[,/]\s*kích\s+thước)\s*[?.:]*\s*$/iu.test(u)) {
    const coFactKtTl = [
      'khoiluong', 'khoi_luong', 'trongluong', 'trong_luong', 'weight',
      'kichthuoc', 'kich_thuoc', 'chieudai', 'chieu_dai', 'chieurong', 'chieu_rong',
      'chieucao', 'chieu_cao', 'duongkinh', 'duong_kinh', 'beday', 'be_day', 'doday', 'do_day',
      'thickness', 'length', 'width', 'height', 'diameter',
    ].some((t) => factSet.has(t));
    if (!coFactKtTl) {
      return { bo: true, lyDo: 'KHONG_QUYET_DINH_MA', bangChung: 'nhóm ứng viên không tách theo kích thước/trọng lượng' };
    }
  }
  if (/(?:đường\s+kính\s+thực\s+tế|kích\s+thước\s+(?:cổng|của|hàng))/iu.test(u) && !/(?:trong\s+hay\s+ngoài)/iu.test(u)) {
    const bc = catRe(RE_KICH_THUOC, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }
  if (/(?:chất\s+liệu\s+(?:thân|bép|chính|vỏ|của))/iu.test(u) && !/\b(?:hay|hoặc|nbr|silicon|epoxy|fr4)\b/iu.test(u)) {
    const cls = chatLieuTrong(g);
    if (cls.length) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: cls.join(', ') };
  }
  if (/(?:tình\s+trạng\s+(?:mới|hàng)|mới\s+hay\s+cũ)/iu.test(u)) {
    const bc = catRe(RE_TINH_TRANG, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }
  if (/(?:nhãn\s+hiệu|thương\s+hiệu)/iu.test(u)) {
    const bc = catRe(RE_NHAN_HIEU, g);
    if (bc) return { bo: true, lyDo: 'DA_CO_TRONG_MO_TA', bangChung: bc };
  }

  // Giữ lại mọi unknown còn lại (chiều an toàn).
  return { bo: false };
}

/**
 * Lọc danh sách r1.verify.unknowns trước earlyExitHoi (#3221 mục 3a).
 * Trả { truoc, conLai, daBo: [{ text, lyDo, bangChung }] }.
 */
function locUnknownsEarlyHoi({ r1, groundedText = '', loadSoTay = null } = {}) {
  const truoc = (Array.isArray(r1?.verify?.unknowns) ? r1.verify.unknowns : [])
    .map(chuanUnknown)
    .filter(Boolean);
  if (!truoc.length) return { truoc: [], conLai: [], daBo: [] };
  const top = Array.isArray(r1?.hypotheses) ? r1.hypotheses[0] : null;
  const topHs = nz(top?.subheading6 || top?.heading4 || '');
  const headings = [...new Set((Array.isArray(r1?.hypotheses) ? r1.hypotheses : []).map((h) => nz(h?.heading4 || h?.subheading6).slice(0, 4)).filter((h) => h.length === 4))];
  const factSet = tapFactSoTay(headings, loadSoTay);
  const conLai = [];
  const daBo = [];
  for (const u of truoc) {
    const kq = xetMotUnknown(u, { groundedText, topHs, headings, factSet });
    if (kq.bo) daBo.push({ text: clip(u, 140), lyDo: kq.lyDo, bangChung: clip(kq.bangChung, 100) });
    else conLai.push(u);
  }
  return { truoc, conLai, daBo };
}

module.exports = {
  boMachDaGanLinhKien,
  boMachCoLoiTinhToan,
  locUnknownsEarlyHoi,
  xetMotUnknown,
};
