// lib/ban-chat/ve-ca-hai.js — vế "đã hoặc chưa …", "có hoặc không …" trong câu luật. Tất định, 0 LLM.
// "Đã hoặc chưa vỡ mảnh", "có hoặc không lắp động cơ": luật nói rõ cả hai trường hợp đều vào, tức KHÔNG phân biệt theo nét đó.
// Dùng chung cho ô mô hình đọc (the-ban-chat.js) và ô đọc tên dòng thuế (net-trong-ten-dong.js).
'use strict';

const RE_CA_HAI = /(?:đã hoặc chưa|có hoặc không)(?=\s|$)/giu;
// 30.04 "đã hoặc chưa pha trộn dùng cho phòng bệnh": không có dấu phẩy, công dụng nằm ngoài vế
// 25.14 "đã hoặc chưa đẽo thô hoặc mới chỉ cắt": "mới chỉ" là giới hạn thật, gia công hơn nữa sang 68.03
const RE_HET_CA_HAI = /[,;:)]|\snhưng\s|\s(?:hoặc )?mới chỉ\s|\sdùng (?:cho|để|làm|trong)\s/u;

/** Vị trí [đầu, cuối) của từng vế trong câu; vế kết thúc ở dấu ngắt, chữ "nhưng", "mới chỉ" hoặc "dùng cho/để/làm/trong". */
function cacVeCaHai(cau) {
  const ve = [];
  for (const m of cau.matchAll(RE_CA_HAI)) {
    const sau = cau.slice(m.index + m[0].length); const het = sau.search(RE_HET_CA_HAI);
    ve.push([m.index, het < 0 ? cau.length : m.index + m[0].length + het]);
  }
  return ve;
}
/** Mọi chỗ cụm trích xuất hiện trong câu luật đều nằm trong một vế như vậy. */
function chiTrongVeCaHai(cau, trich) {
  const ve = cacVeCaHai(cau); let thay = false;
  for (let i = cau.indexOf(trich); i >= 0; i = cau.indexOf(trich, i + 1)) {
    thay = true;
    if (!ve.some(([dau, cuoi]) => i >= dau && i < cuoi)) return false;
  }
  return thay;
}
/** Câu luật sau khi bỏ các vế đó. */
function boVeCaHai(cau) {
  let ra = ''; let tu = 0;
  for (const [dau, cuoi] of cacVeCaHai(cau)) { if (dau < tu) continue; ra += `${cau.slice(tu, dau)} | `; tu = cuoi; }
  return ra + cau.slice(tu);
}

module.exports = { chiTrongVeCaHai, boVeCaHai };
