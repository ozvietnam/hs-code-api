// lib/classify-cache.js — cache kết quả /api/classify theo hash hồ sơ, Postgres KÍN (OZV-507 việc 1).
//
// Bối cảnh: độ trễ phan_loai_hs ~ nguyên realised lời gọi LLM (báo cáo OZV-502, GĐ duyệt phương án 3);
// bước 0 đo trên 7 ngày lượt gọi Cổng: 463 lượt / 400 hồ sơ khác nhau = 13,6% lượt trùng ≥ ngưỡng 10% GĐ đặt
// (OZV-511, QT chạy 12/11) ⇒ được làm cache.
//
// Nguyên tắc:
//   - CHỈ lượt khoá dịch vụ dùng (api/classify.js cắm ở nhánh serviceCaller) — lượt công khai không đụng
//     DB private để không trả phản hồi (có attrs hồ sơ) của khách này cho caller công khai khác.
//   - Khoá = sha256 của HỒ SƠ CHUẨN HOÁ (bỏ dấu/thường-hoa/gọn khoảng trắng) + ngữ cảnh quyết định kết quả:
//     tier, kenhGoi, noiBo, facts, supplierHs, attributes, và các trường hồ sơ khai báo (loaiToKhai,
//     manufacturer…). Bài học lib/suggest-cache.js: bỏ `facts` khỏi khoá ⇒ trả lại câu hỏi missingFacts cũ
//     vô hạn — nên facts NẰM TRONG khoá (sắp thứ tự ổn định để cùng bộ facts cho cùng khoá).
//   - Giá trị = toàn bộ phản hồi `result` đã tính (gồm khối hoSo/ecus do ganHoSoClassify gắn — bước đó có
//     thể gọi LLM nên cũng phải nằm trong giá trị cache để lượt trúng KHÔNG gọi LLM).
//   - Hiệu lực theo PHIÊN BẢN DỮ LIỆU (tariff-versions loadIndex().current): truy vấn luôn kèm điều kiện
//     phien_ban; đổi phiên bản ⇒ miss, dòng cũ bị dọn (một lần mỗi tiến trình) bằng lệnh dọn giữ lại phiên bản mới.
//   - KHÔNG log nội dung hồ sơ: mọi log lỗi chỉ ghi mã lỗi (maLoi); bảng chỉ chứa hash + phiên bản + phản hồi.
//   - Thiếu HS_DATABASE_URL ⇒ layPool() = null ⇒ mọi hàm no-op (tính năng tự tắt, endpoint chạy như cũ).
//     Tắt riêng bằng HS_CLASSIFY_CACHE=false. Mọi hàm KHÔNG BAO GIỜ ném — lỗi DB = cache miss.
//   - HS_CLASSIFY_CACHE_CHAT=on (mặc định TẮT — tắt thì mọi hàm chạy y như trước): đo 06/12/2026 trên bảng thật:
//     787 dòng cùng MỘT phiên bản dữ liệu từ 13/11 (đã qua hàng chục lần triển khai động cơ), 13 dòng là lời "thử lại"
//     (NEEDS_EXPERT/RETRY/ENGINE_TIMEOUT) bị đóng băng, 333 dòng do MiniMax sinh (thời sự cố 13/11). Bật cờ:
//       (1) KHÔNG đọc/ghi kết quả tạm thời — lời thử lại, lỗi động cơ, không có mã, chạy thiếu AI (`laKetQuaTamThoi`);
//       (2) khoá hiệu lực = phiên bản dữ liệu + DẤU ĐỘNG CƠ (commit khi ảnh có SOURCE_COMMIT, không thì băm mã lib/ + api/)
//           + DẤU CÔNG TẮC (`dauCongTac`) ⇒ triển khai động cơ mới, hay đổi một công tắc
//           = dòng cũ hết hiệu lực và bị dọn bởi donPhienBanCu như khi đổi phiên bản dữ liệu.
//   - DẤU CHÍNH SÁCH HẾT HẠN (`dauHetHan`) gắn vào khoá hiệu lực dù cờ trên bật hay tắt ⇒ mức thuế có hạn vừa hết thì
//     kết quả cũ thôi được trả. Trước hạn dấu này rỗng nên khoá không đổi.

const crypto = require('crypto');
const { layPool, maLoi } = require('./db');
const { loadIndex } = require('./tariff-versions');
const { freshnessReport } = require('./data-freshness');

/** Cache bật? (mặc định on; HS_CLASSIFY_CACHE=false tắt riêng, không đụng DB khác) */
function cacheBat() {
  return String(process.env.HS_CLASSIFY_CACHE || 'on').toLowerCase() !== 'false';
}

/** HS_CLASSIFY_CACHE_CHAT=on|1|true ⇒ đệm chặt (xem đầu tệp). Mặc định TẮT. */
function cheDoChat() {
  return /^(on|1|true)$/i.test(String(process.env.HS_CLASSIFY_CACHE_CHAT || '').trim());
}

/**
 * Kết quả KHÔNG được đệm (trả lý do, hoặc null nếu đệm được). Đây là các phản hồi mà chính hợp đồng nói "gọi lại" hoặc
 * "chưa có kết luận" (docs/hop-dong/ket-qua-phan-loai.md): đóng băng chúng thì lượt gọi lại nhận đúng lời cũ mãi mãi.
 */
function laKetQuaTamThoi(p) {
  if (!p || typeof p !== 'object') return 'khong-phai-object';
  if (p.nextAction && p.nextAction.type === 'RETRY') return 'thu-lai';
  if (p.engine && p.engine.error) return 'loi-dong-co';
  if (p.llmError) return 'loi-llm';
  if (p.degraded === true || (p.crossCheck && p.crossCheck.secondDegraded === true)) return 'thieu-ai';
  if (!Array.isArray(p.results) || p.results.length === 0) return 'khong-ma';
  return null;
}

let _dauDongCo = null;
/**
 * Dấu động cơ cho khoá hiệu lực: `dc:<commit 12>` khi ảnh có biến commit (lib/ban-dung.js), ngược lại `ma:<sha256[0:12]>`
 * của toàn bộ tệp .js/.mjs/.json trong lib/ và api/ (máy thật 06/12 báo commit null — deploy-safe chưa truyền
 * SOURCE_COMMIT — nên không thể chỉ dựa vào commit). Tính một lần mỗi tiến trình; lỗi ⇒ `khong-ro` (không ném).
 */
function dauDongCo() {
  if (_dauDongCo) return _dauDongCo;
  try {
    const c = require('./ban-dung').banDung().commit;
    if (c) return (_dauDongCo = `dc:${c}`);
  } catch { /* xuống băm mã */ }
  try {
    const fs = require('fs');
    const path = require('path');
    const goc = path.join(__dirname, '..');
    const tep = [];
    const duyet = (d) => {
      for (const e of fs.readdirSync(path.join(goc, d), { withFileTypes: true })) {
        const r = `${d}/${e.name}`;
        if (e.isDirectory()) duyet(r);
        else if (/\.(m?js|json)$/.test(e.name)) tep.push(r);
      }
    };
    duyet('lib');
    duyet('api');
    const h = crypto.createHash('sha256');
    for (const r of tep.sort()) { h.update(r); h.update('\0'); h.update(fs.readFileSync(path.join(goc, r))); }
    return (_dauDongCo = `ma:${h.digest('hex').slice(0, 12)}`);
  } catch {
    return (_dauDongCo = 'khong-ro');
  }
}

/**
 * Dấu công tắc: băm giá trị mọi biến khai trong data/luat/bang-co.json (trừ loại bí mật và thông tin bản dựng) và các biến chọn mô hình. Thiếu nó thì bật
 * hay tắt một công tắc trên cùng bản mã vẫn nhận lại kết quả làm lúc trước (#3383).
 */
function dauCongTac() {
  let ten = [];
  try { ten = require('../data/luat/bang-co.json').co.filter((c) => !['bi-mat', 'thong-tin'].includes(c.loai)).map((c) => c.ten); } catch { /* thiếu bảng cờ: còn dấu động cơ */ }
  ten.push(...Object.keys(process.env).filter((k) => /^(?:LOOP|PREMIUM|LLM_STEP)_|_MODEL$/.test(k)));
  return crypto.createHash('sha256').update(ten.filter((k) => process.env[k]).sort().map((k) => `${k}=${process.env[k]}`).join('\n')).digest('hex').slice(0, 12);
}

/**
 * Dấu chính sách hết hạn: tên các nguồn trong data/data-freshness.json đã quá `validUntil` (cuối ngày giờ Việt Nam) lúc `luc`.
 * Phản hồi trong đệm mang mức thuế của lúc phân loại; GTGT giảm hết 31/12/2026 mà commit không đổi thì thiếu dấu này đệm
 * còn trả 8/10 sang năm sau. Chưa nguồn nào hết hạn ⇒ chuỗi rỗng, khoá y như trước (không mất đệm mỗi ngày).
 */
function dauHetHan(luc) {
  const het = freshnessReport(new Date(luc)).sources.filter((s) => s.daysUntilExpiry < 0).map((s) => s.key).sort();
  return het.length ? `|het:${het.join(',')}` : '';
}

/**
 * Phiên bản LƯU trong cột phien_ban: tắt cờ ⇒ y nguyên phiên bản dữ liệu; bật ⇒ kèm dấu động cơ và dấu công tắc.
 * Dấu chính sách hết hạn gắn ở cả hai chế độ: trả mức thuế đã hết hiệu lực là sai số liệu, không phải tuỳ chọn.
 */
function phienBanHieuLuc(phienBan, luc = Date.now()) {
  const goc = cheDoChat() ? `${phienBan}|${dauDongCo()}|${dauCongTac()}` : String(phienBan);
  return goc + dauHetHan(luc);
}

/** Chuẩn hoá một chuỗi: NFD bỏ dấu (đ→d riêng), thường-hoa, gọn khoảng trắng. */
function khongDau(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Chuẩn hoá giá trị tuỳ ý (chuỗi / số / mảng / object) cho khoá: chuỗi bỏ dấu, khoá sắp xếp, mảng giữ thứ tự. */
function chuanHoaGiaTri(v) {
  if (v == null) return null;
  if (typeof v === 'string') return khongDau(v);
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.map(chuanHoaGiaTri);
  if (typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).sort()) {
      if (v[k] == null || v[k] === '') continue; // trường trống = trường vắng: cùng một hồ sơ
      out[k] = chuanHoaGiaTri(v[k]);
    }
    return out;
  }
  return khongDau(String(v));
}

/**
 * Chuẩn hoá hồ sơ cho khoá cache. `facts` sắp thứ tự ổn định (cùng bộ dữ kiện ⇒ cùng khoá),
 * trường trống bỏ khỏi khoá. Chỉ đụng BẢN SAO — không sửa attrs/attrsHoSo của người gọi.
 */
function chuanHoaHoSo(attrs = {}, attrsHoSo = {}, nguCanh = {}) {
  const hoSo = {
    attrs: chuanHoaGiaTri({
      ...attrs,
      facts: Array.isArray(attrs.facts)
        ? attrs.facts.map(chuanHoaGiaTri).map((f) => JSON.stringify(f)).sort()
        : [],
    }),
    hoSoKhaiBao: chuanHoaGiaTri({
      loaiToKhai: attrsHoSo.loaiToKhai, manufacturer: attrsHoSo.manufacturer, dimensions: attrsHoSo.dimensions,
      condition: attrsHoSo.condition, packaging: attrsHoSo.packaging, brand: attrsHoSo.brand,
      model: attrsHoSo.model, duKien: attrsHoSo.duKien,
      // Định danh bên gọi gửi kèm: chỉ có mặt khi nó ĐỔI ĐƯỢC phản hồi (api/classify.js quyết). Vắng ⇒ khoá y như trước.
      dinhDanh: attrsHoSo.dinhDanh,
    }),
    tier: nguCanh.tier || 'standard',
    kenhGoi: nguCanh.kenhGoi ?? null,
    noiBo: nguCanh.noiBo === true,
    // Phản hồi cho khách đổi lời từ #3341: dòng đệm ghi trước đó còn mang chữ nội bộ, không cho trúng lại. Đổi lời lần nữa thì tăng số này.
    ...(nguCanh.noiBo === true ? {} : { loiKhach: 3 }),
    ...(nguCanh.traWeb ? { traWeb: true } : {}), // HS_BUOC_0_DIEU_TRA=on: không trả lại kết quả làm lúc chưa tra web; tắt ⇒ khoá y như trước
  };
  return hoSo;
}

/** Khoá cache = sha256(hex 64) của hồ sơ + ngữ cảnh đã chuẩn hoá. */
function khoaCache(attrs, attrsHoSo, nguCanh = {}) {
  return crypto.createHash('sha256').update(JSON.stringify(chuanHoaHoSo(attrs, attrsHoSo, nguCanh))).digest('hex');
}

/** Phiên bản dữ liệu hiện hành — mốc hiệu lực của cache (đổi phiên bản ⇒ kết quả cũ hết hiệu lực). */
function phienBanDuLieu() {
  try { return loadIndex().current || 'khong-co-phien-ban'; } catch { return 'khong-co-phien-ban'; }
}

let _dbChoTest = null; // chỉ scripts/test-classify-cache.mjs gán (ganDbChoTest) — PGlite/thu ghi
function layDb(opts = {}) {
  if (Object.prototype.hasOwnProperty.call(opts, 'db')) return opts.db;
  if (_dbChoTest) return _dbChoTest;
  return layPool();
}

/**
 * Đọc cache. Trả null khi: chưa bật, chưa có DB, lỗi (gọi thêm `opts.khiLoi`), hoặc dòng tìm thấy thuộc phiên bản dữ liệu khác.
 * KHÔNG ném, KHÔNG log nội dung hồ sơ.
 */
async function docCache(khoa, phienBan, opts = {}) {
  if (!cacheBat() || typeof khoa !== 'string' || !phienBan) return null;
  const db = layDb(opts);
  if (!db) return null;
  try {
    const { rows } = await db.query(
      'SELECT phan_hoi FROM classify_cache WHERE khoa = $1 AND phien_ban = $2 LIMIT 1',
      [khoa, phienBanHieuLuc(phienBan, opts.luc)]
    );
    if (!rows || !rows.length) return null;
    const v = rows[0].phan_hoi;
    const p = typeof v === 'string' ? JSON.parse(v) : v;
    // Đệm chặt: dòng tạm thời lọt vào từ trước (cùng dấu động cơ) cũng không được trả.
    if (cheDoChat() && laKetQuaTamThoi(p)) return null;
    return p;
  } catch (e) {
    console.warn(`[classify-cache] docCache loi: ${maLoi(e)}`);
    opts.khiLoi?.();
    return null;
  }
}

/** Ghi/đè dòng cache (upsert theo khoá). `opts.luc` = giờ BẮT ĐẦU lượt (lượt vắt qua mốc hết hạn không ghi vào khoá mới). Trả true/false, KHÔNG ném. */
async function ghiCache(khoa, phienBan, phanHoi, opts = {}) {
  if (!cacheBat() || typeof khoa !== 'string' || !phienBan) return false;
  if (!phanHoi || typeof phanHoi !== 'object') return false;
  if (cheDoChat() && laKetQuaTamThoi(phanHoi)) return false;
  const db = layDb(opts);
  if (!db) return false;
  try {
    await db.query(
      `INSERT INTO classify_cache (khoa, phien_ban, phan_hoi) VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (khoa) DO UPDATE SET phien_ban = EXCLUDED.phien_ban, phan_hoi = EXCLUDED.phan_hoi, tao_luc = now()`,
      [khoa, phienBanHieuLuc(phienBan, opts.luc), JSON.stringify(phanHoi)]
    );
    return true;
  } catch (e) {
    console.warn(`[classify-cache] ghiCache loi: ${maLoi(e)}`);
    return false;
  }
}

/**
 * Dọn dòng thuộc phiên bản dữ liệu KHÁC (đổi phiên bản ⇒ kết quả cũ hết hiệu lực). Trả số dòng dọn, KHÔNG ném.
 * Không dọn dòng cùng phiên bản — cache còn hiệu lực.
 */
async function xoaTheoPhienBan(giuLai, opts = {}) {
  const db = layDb(opts);
  if (!db || !giuLai) return 0;
  try {
    const r = await db.query('DELETE FROM classify_cache WHERE phien_ban <> $1', [phienBanHieuLuc(giuLai)]);
    return r.rowCount || 0;
  } catch (e) {
    console.warn(`[classify-cache] xoaTheoPhienBan loi: ${maLoi(e)}`);
    return 0;
  }
}

let _phienBanDaDon = null;
/**
 * Dọn phiên bản cũ MỘT LẦN mỗi tiến trình cho mỗi phiên bản (tránh DELETE mỗi lượt gọi).
 * Test truyền opts.db ⇒ luôn chạy (không nhớ trong tiến trình).
 */
async function donPhienBanCu(phienBan, opts = {}) {
  const laTest = Object.prototype.hasOwnProperty.call(opts, 'db') || _dbChoTest;
  if (!laTest && _phienBanDaDon === phienBan) return 0;
  const n = await xoaTheoPhienBan(phienBan, opts);
  if (!laTest) _phienBanDaDon = phienBan;
  return n;
}

/** Chỉ dành cho test: gán DB dùng chung cho mọi hàm (null = quay về layPool()). */
function ganDbChoTest(db) { _dbChoTest = db; _phienBanDaDon = null; }
/** Chỉ dành cho test: đặt dấu động cơ (null = tính lại ở lần gọi sau). */
function ganDauDongCoChoTest(v) { _dauDongCo = v; _phienBanDaDon = null; }

module.exports = {
  cacheBat, khongDau, chuanHoaHoSo, khoaCache, phienBanDuLieu,
  docCache, ghiCache, xoaTheoPhienBan, donPhienBanCu, ganDbChoTest,
  cheDoChat, laKetQuaTamThoi, dauDongCo, phienBanHieuLuc, ganDauDongCoChoTest,
};
