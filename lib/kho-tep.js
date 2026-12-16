// lib/kho-tep.js — Một chỗ đọc tệp dữ liệu duy nhất cho các module não chạy trong lượt hội thoại (#3122, ADR-0022).
//
// Vì sao: trên Cloudflare, não (Cửa) không có data/ trên đĩa; dữ liệu nằm trong D1 của các Đạo và phải nạp trước, bất đồng bộ.
// Các module não đọc tệp đồng bộ. Gom mọi lần đọc về đây để (1) đo được não cần khoá nào, bao nhiêu byte, vào lúc nào
// (`datTheoDoiTep`), và (2) cắm nguồn khác thay đĩa (`datNguonTep`) mà không sửa logic của module.
//
// Mặc định (không cắm gì) hành vi trùng hệt fs: cùng đường dẫn tuyệt đối, cùng lỗi khi thiếu tệp. Bên gọi truyền khoá logic `rel`
// (đường dẫn tương đối trong data/, dấu '/') cùng đường dẫn tuyệt đối nó vẫn đọc; khoá logic không đổi theo HS_DATA_DIR.
// `rel` rỗng (bên gọi đọc một thư mục khác data/, vd kho luật của bộ test) thì đi thẳng đĩa, không cắm nguồn, không theo dõi.
// Tất định, 0 LLM, 0 mạng, không ghi đĩa.
'use strict';

const fs = require('node:fs');

let NGUON = null;
let THEO_DOI = null;

/**
 * Cắm nguồn tệp thay đĩa. `nguon.doc(rel)` trả chuỗi nội dung, `null` nếu tệp không có, hoặc `undefined` để rơi về đĩa;
 * `nguon.co(rel)` và `nguon.lietKe(rel)` (tuỳ chọn) theo cùng quy ước. Truyền null để gỡ.
 */
function datNguonTep(nguon) {
  NGUON = nguon && typeof nguon.doc === 'function' ? nguon : null;
}

/** Cắm hàm theo dõi `fn({ rel, kieu: 'doc'|'thieu'|'co'|'liet', byte, toanCuc })` cho mọi lần đọc (đo đạc). Truyền null để gỡ. */
function datTheoDoiTep(fn) {
  THEO_DOI = typeof fn === 'function' ? fn : null;
}

function baoTheoDoi(rel, kieu, byte, tuyChon) {
  if (!THEO_DOI || !rel) return;
  try { THEO_DOI({ rel, kieu, byte, toanCuc: Boolean(tuyChon && tuyChon.toanCuc) }); } catch { /* đo đạc không được làm hỏng lượt */ }
}

function loiThieuTep(tuyetDoi) {
  const e = new Error(`ENOENT: no such file or directory, open '${tuyetDoi}'`);
  e.code = 'ENOENT';
  return e;
}

/**
 * Đọc tệp văn bản utf8. `rel` là khoá logic trong data/; `tuyetDoi` là đường dẫn trên đĩa bên gọi vẫn dùng.
 * `tuyChon.toanCuc` đánh dấu lần đọc thuộc một lượt quét cả kho (dựng chỉ mục một lần), để đo tách khỏi lần đọc theo khoá.
 */
function docTep(rel, tuyetDoi, tuyChon = null) {
  if (NGUON && rel) {
    const v = NGUON.doc(rel);
    if (v === null) throw loiThieuTep(tuyetDoi);
    if (v !== undefined) {
      const s = String(v);
      baoTheoDoi(rel, 'doc', Buffer.byteLength(s, 'utf8'), tuyChon);
      return s;
    }
  }
  let s;
  try {
    s = fs.readFileSync(tuyetDoi, 'utf8');
  } catch (e) {
    // Tra một khoá không có cũng là một lần cần dữ liệu (câu trả lời "không có" phải sẵn ở nguồn thay đĩa).
    if (e && e.code === 'ENOENT') baoTheoDoi(rel, 'thieu', 0, tuyChon);
    throw e;
  }
  baoTheoDoi(rel, 'doc', Buffer.byteLength(s, 'utf8'), tuyChon);
  return s;
}

/** Tệp có tồn tại không (thay fs.existsSync). */
function coTep(rel, tuyetDoi, tuyChon = null) {
  if (NGUON && rel && typeof NGUON.co === 'function') {
    const v = NGUON.co(rel);
    if (v !== undefined) {
      baoTheoDoi(rel, 'co', 0, tuyChon);
      return Boolean(v);
    }
  }
  const v = fs.existsSync(tuyetDoi);
  baoTheoDoi(rel, 'co', 0, tuyChon);
  return v;
}

/** Liệt kê tên mục trong một thư mục (thay fs.readdirSync); thư mục không có thì ném lỗi như fs. */
function lietKe(rel, tuyetDoi, tuyChon = null) {
  if (NGUON && rel && typeof NGUON.lietKe === 'function') {
    const v = NGUON.lietKe(rel);
    if (v === null) throw loiThieuTep(tuyetDoi);
    if (v !== undefined) {
      baoTheoDoi(rel, 'liet', 0, tuyChon);
      return [...v];
    }
  }
  const v = fs.readdirSync(tuyetDoi);
  baoTheoDoi(rel, 'liet', 0, tuyChon);
  return v;
}

module.exports = { datNguonTep, datTheoDoiTep, docTep, coTep, lietKe };
