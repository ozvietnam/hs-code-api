/**
 * Kẹp trần thời gian sống bộ nhớ đệm công khai (Cache-Control) không bao giờ vượt qua
 * 00:00:00 giờ Việt Nam (UTC+7) kế tiếp.
 *
 * VÌ SAO CẦN:
 * Các chính sách thuế theo ngày lịch Việt Nam (giảm GTGT 8% theo NĐ 174/2025/NĐ-CP hết 31/12/2026,
 * thuế NK ưu đãi MFN xăng dầu 0% theo NQ 43/2026/NQ-CP hết 31/12/2026, mốc hiệu lực văn bản PLHQ)
 * đều đổi trạng thái đúng 00:00:00+07:00 (tức 17:00:00Z hôm trước).
 * Nếu phản hồi lúc 23:50+07:00 ngày 31/12 mang `max-age=86400` hoặc `stale-while-revalidate=3600`,
 * CDN biên (Cloudflare) sẽ tiếp tục trả mức thuế cũ đã hết hạn sang ngày 01/01/2027.
 */

const VN_OFFSET_MS = 7 * 3600 * 1000;
const DAY_MS = 86400 * 1000;

/** Ngày lịch Việt Nam (YYYY-MM-DD) của thời điểm `now`. */
function ngayVN(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Thời điểm kết thúc ngày lịch Việt Nam `yyyyMmDd` (`23:59:59.999+07:00`). */
function cuoiNgayVN(yyyyMmDd) {
  return new Date(`${yyyyMmDd}T23:59:59.999+07:00`);
}

/** Số giây nguyên còn lại trước 00:00:00+07:00 kế tiếp (>= 0). */
function soGiayDenNuaDemVN(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const nowMs = d.getTime();
  const vnMs = nowMs + VN_OFFSET_MS;
  const nextMidnightVnUtcMs = (Math.floor(vnMs / DAY_MS) + 1) * DAY_MS - VN_OFFSET_MS;
  return Math.max(0, Math.floor((nextMidnightVnUtcMs - nowMs) / 1000));
}

/**
 * Kẹp `baseSeconds` không vượt quá số giây còn lại tới 00:00:00+07:00 kế tiếp.
 * Trả 0 nếu đang ở dưới 1 giây cuối cùng trước nửa đêm Việt Nam.
 */
function maxAgeDenNuaDemVN(baseSeconds, now = new Date()) {
  const base = Math.max(0, Math.floor(Number(baseSeconds) || 0));
  return Math.min(base, soGiayDenNuaDemVN(now));
}

/**
 * Sinh chuỗi `Cache-Control` cho phản hồi công khai phụ thuộc ngày hiệu lực giờ Việt Nam.
 * Kẹp cả `max-age` lẫn `stale-while-revalidate` để tổng `maxAge + swr` KHÔNG vượt qua 00:00:00+07:00.
 * Trong giây cuối cùng trước nửa đêm (`remaining === 0`), trả `'no-store'` để tránh giữ bản cũ sang ngày mới.
 */
function publicCacheHeaderDenNuaDemVN(baseSeconds, swrSeconds = 0, now = new Date()) {
  const remaining = soGiayDenNuaDemVN(now);
  const maxAge = Math.min(Math.max(0, Math.floor(Number(baseSeconds) || 0)), remaining);
  if (maxAge <= 0) return 'no-store';
  const swrCap = Math.max(0, remaining - maxAge);
  const swr = Math.min(Math.max(0, Math.floor(Number(swrSeconds) || 0)), swrCap);
  return swr > 0
    ? `public, max-age=${maxAge}, stale-while-revalidate=${swr}`
    : `public, max-age=${maxAge}`;
}

module.exports = {
  VN_OFFSET_MS,
  ngayVN,
  cuoiNgayVN,
  soGiayDenNuaDemVN,
  maxAgeDenNuaDemVN,
  publicCacheHeaderDenNuaDemVN,
};
