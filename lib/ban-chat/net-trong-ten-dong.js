// lib/ban-chat/net-trong-ten-dong.js — nét bản chất mà TÊN PHÂN NHÓM và TÊN DÒNG THUẾ (bậc 6, bậc 8) tự nêu. Tất định, 0 LLM.
//
// Vì sao: thẻ bản chất trước đây chỉ đọc tên nhóm 4 số và điều kiện trong sổ tay. Nhiều nhóm phân biệt hàng ở bậc dưới bằng
// đúng một nét mà hai nơi đó không nhắc: 74.07 chia "Bằng đồng tinh luyện", 91.02 chia "Hoạt động bằng điện".
//
// Dùng lại bộ cụm của net-trong-loi-van.js, thêm một lớp lọc: tên dòng hay nhắc tới MỘT VẬT KHÁC ("dùng cho xe có động cơ",
// "đánh bóng đồ nội thất bằng gỗ", "mắt nhân tạo"). Cụm nằm trong lời nhắc đó không tả món hàng nên bị bỏ trước khi dò.
// Danh sách lọc lập từ lượt đọc hết 266 ô mới thấy ngày 25/12/2026 (Claude đọc, QT đọc lại; chưa có người soát hải quan). Sót còn hơn ghi sai.
'use strict';

const { timNetTrongLoiVan } = require('./net-trong-loi-van');
const { boVeCaHai } = require('./ve-ca-hai');

const TRAN_TRICH = 160;
// Lời nhắc tới vật khác, hoặc chữ trùng mặt khác nghĩa. Xoá khỏi câu rồi mới dò cụm.
const NHAC_VAT_KHAC = [
  /(?:xe|thuyền|máy bay) có động cơ/gu, /động cơ máy bay kiểu piston/gu, /loại sử dụng động cơ/gu,
  /phụ phẩm ăn được/gu, /không xương sống/gu, /thuộc da hoặc nhuộm/gu, /thuốc nhuộm/gu, /chế phẩm tẩy trắng/gu,
  /có hoặc không có ga/gu, /pha màu nhân tạo/gu, /tạp chất cứng/gu, /mắt nhân tạo/gu, /nội thất bằng gỗ/gu, /bảo quản đồ/gu, /để tái tạo/gu,
  /màn hình cảm ứng/gu, /gạch chịu lửa/gu, /bìa cứng/gu, /đồng xốp/gu, /phương pháp ly tâm/gu, /loại thô/gu, /ren làm bằng tay/gu,
  /dầu thu được từ/gu, /dùng để đúc/gu, /để đúc/gu, /sợi dệt kim/gu, /đắp lại lốp/gu, /tạo hợp kim/gu, /bằng đồng xu/gu, /răng mạ/gu,
  /mạch in đã lắp ráp/gu, /thu gom phế thải/gu, /nén phế thải/gu, /biến thế khô/gu, /trạm biến áp khô/gu, /ô tô đông lạnh/gu,
  /máy ghi tự động/gu, /để chế biến/gu, /phụ kiện quần áo/gu, /làm lạnh hoặc đông lạnh/gu, /(?:máy )?xử lý dữ liệu tự động/gu, /sử dụng cần kéo/gu, /sử dụng bức xạ/gu, /ván ép từ xơ sợi/gu, /vật liệu bằng gỗ/gu,
];
// Ô mà cả câu nhắc vật khác theo cách riêng, không có khuôn chung: ghi thẳng nhóm và nét.
// Sáu ô đầu do QT đọc lại 219 ô chỉ ra (#3378, 26/12/2026): ba ô sai nét, hai ô sai trục, một ô nói về chất ban đầu.
const BO_O = new Set(['3405.chatLieu', '7326.dang', '0813.dang', '9101.dang', '8606.dang', '3825.congDung',
  '3204.cheBien', '3402.cheBien', '3506.lamViec', '8456.dang', '8466.lamViec', '8479.chatLieu', '8479.cheBien', '8523.lamViec', '9205.dang', '9205.chatLieu']);

const gon = (s) => String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();

/**
 * @param {string} nhom mã nhóm 4 số
 * @param {Array<{ma:string, nguyenVan:string}>} tenDong tên phân nhóm (5, 6 số) và dòng thuế (7, 8 số) theo thứ tự biểu
 * @param {(truc:string)=>string|null} netCuaTruc
 * @returns {Record<string, Array<{truc:string, ma:string, bac:6|8, cum:string[], trich:string}>>} mỗi trục giữ dòng đầu ở bậc sớm nhất
 */
function timNetTrongTenDong(nhom, tenDong, netCuaTruc) {
  const chuong = String(nhom).slice(0, 2);
  const theoTruc = new Map();
  for (const d of Array.isArray(tenDong) ? tenDong : []) {
    const ma = String((d && d.ma) || '');
    if (!/^\d{5,8}$/.test(ma) || !ma.startsWith(String(nhom))) continue;
    const trich = gon(d.nguyenVan).replace(/^(?:-\s*)+/, '');
    let cau = boVeCaHai(trich.toLowerCase());
    for (const re of NHAC_VAT_KHAC) cau = cau.replace(re, ' | ');
    const bac = ma.length <= 6 ? 6 : 8;
    for (const k of timNetTrongLoiVan(cau, { chuong })) {
      const net = netCuaTruc(k.truc);
      if (!net || BO_O.has(`${nhom}.${net}`)) continue;
      const cu = theoTruc.get(k.truc);
      if (!cu || bac < cu.bac) theoTruc.set(k.truc, { net, truc: k.truc, ma, bac, cum: k.cum, trich: trich.slice(0, TRAN_TRICH) });
    }
  }
  const ra = {};
  for (const { net, ...x } of theoTruc.values()) (ra[net] = ra[net] || []).push(x);
  return ra;
}

module.exports = { timNetTrongTenDong };
