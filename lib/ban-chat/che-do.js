// lib/ban-chat/che-do.js — đọc công tắc chế độ HS_THE_BAN_CHAT (ADR-0023 mục 8). Thuần, không đọc tệp.
//
// Một công tắc, hai chế độ bật riêng được (repo không cho tăng ròng số cờ HS_*, ADR-0002):
//   net-thu-nam       cổng Bước 0 ghi nhận nét thứ năm (không chặn, không đổi trần bậc)
//   tb-moi-bat-soat   phép đối chiếu tiền lệ cuối đường đi bậc xếp mức theo độ mới của thông báo
// Mặc định TẮT: trống, off, tat, 0, false, no đều là tắt. on, day-du, 1, true, yes bật cả hai.
// Bật từng phần: ghi tên chế độ, nhiều chế độ ngăn bằng dấu phẩy.
'use strict';

const CHE_DO = Object.freeze(['net-thu-nam', 'tb-moi-bat-soat']);
const BAT_CA = new Set(['on', 'day-du', '1', 'true', 'yes']);

/** @param {'net-thu-nam'|'tb-moi-bat-soat'} ten */
function batCheDo(ten) {
  const raw = String(process.env.HS_THE_BAN_CHAT ?? '').trim().toLowerCase();
  if (!raw) return false;
  if (BAT_CA.has(raw)) return true;
  return raw.split(',').some((x) => x.trim() === ten);
}

module.exports = { batCheDo, CHE_DO };
