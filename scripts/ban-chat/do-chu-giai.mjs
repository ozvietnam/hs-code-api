// scripts/ban-chat/do-chu-giai.mjs — dò chú giải pháp lý có nói tới một nét mà thẻ chưa ghi "có dùng" (soát #3411). 0 LLM.
//
// Ô ghi "không dùng" (hoặc đang chờ ký "không dùng") mà luật có nhắc thì phải có người đọc. Bốn kiểu nhắc:
//   goiTen     chú giải của bất kỳ Chương, Phần nào gọi đích danh số nhóm (tính cả các câu cha);
//   dinhNghia  chú giải của Chương, Phần chứa nhóm định nghĩa một chữ có trong tên nhóm hoặc tên dòng;
//   tenNhomKhac  tên nhóm hoặc dòng khác gọi số nhóm này, hoặc nói "Chương này";
//   chungChuong  chú giải nói "Chương này", "Phần này", hoặc không khoanh vào nhóm hay chữ nào.
// Trúng chữ KHÔNG có nghĩa là nhóm dùng nét ấy: danh sách đã đọc nằm ở data/ban-chat/chu-giai-da-doc.json.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { GOC } from "../lib-luat.mjs";
import { cacNhom, dungTheChoNhom } from "./kho-the.mjs";

const require = createRequire(import.meta.url);
const { doanNhomDuocGoi, phanCuaNhom } = require("../../lib/ban-chat/chu-giai-goi-nhom.js");
const docJsonl = (tep) => fs.readFileSync(path.join(GOC, tep), "utf8").split("\n").filter((x) => x.trim()).map((l) => JSON.parse(l));
const gon = (s) => String(s || "").replace(/\s+/g, " ").trim();

// Rộng tay có chủ ý: thà đọc thừa còn hơn sót. Không dùng bảng này để kết luận "có dùng".
export const TU_THEO_NET = {
  cheBien: /gia công|chế biến|nung|nghiền|tinh chế|\bcán\b|kéo|rèn|tráng|phủ|tẩm|xử lý|đánh bóng|tái sinh|đã qua sử dụng|bảo quản|lên men|mài|đúc|ép|ngâm|sấy|rang|luyện|pha trộn|\btrộn|nhuộm|tẩy|\bin\b|thuộc da|quy trình|quá trình|phương pháp|công đoạn|thu được|hoàn thiện|xát|dệt kim|tổng hợp|đã được|mới chỉ|tạo hình|chuốt|\bcắt\b|làm thành/iu,
  dang: /ở dạng|dạng |hình |kích thước|chiều (dày|rộng|dài)|độ dày|đường kính|đóng gói|bán lẻ|mặt cắt|tháo rời|bột|viên|lỏng|nhão|tấm|cuộn|định lượng|trọng lượng|khối lượng|có túi|mũi khâu|cấu tạo|gồm|bộ phận|chưa lắp|độ (cứng|nhớt|mịn|bền|mảnh)|decitex|rỗng|cài thân|tính chất|nặng/iu,
  lamViec: /hoạt động|nguyên lý|bằng điện|động cơ|công suất|bằng tay|cơ khí|điện áp|tự động|chạy bằng|nguồn điện|điện tử|kết hợp với|tốc độ|sưởi/iu,
  congDung: /dùng (để|cho|làm|trong|như)|sử dụng|loại dùng|mục đích ban đầu|thích hợp|phù hợp|thiết kế|chức năng|công dụng|chuyên|ăn được/iu,
  chatLieu: /bằng (gỗ|kim|nhựa|plastic|cao su|da|vải|giấy|thép|sắt|đồng|nhôm|thuỷ|thủy|gốm|vật liệu|đá|sợi)|hàm lượng|làm từ|chứa|thành phần|vật liệu|kim loại|tính theo (trọng|khối)/iu,
};
// Chữ định nghĩa mà tên hàng viết khác đi ("thanh và que" trong chú giải, "thanh, que" trong tên nhóm).
const CACH_VIET_KHAC = { "phan:XV:cg:9:a": /thanh, que/iu, "phan:XV:cg:9:c": /\bdây\b/iu, "phan:XV:cg:9:d": /tấm, lá|lá mỏng/iu, "chuong:51:cg:1:c": /loại (mịn hoặc )?thô/iu, "chuong:72:cg:1:o": /^dây /iu };
const chuDuocDinhNghia = (t) => {
  const ra = [...t.matchAll(/[“"']([^”"']{3,60})[”"']/g)].map((m) => m[1]);
  const m = /^\([a-zđ]+\)\s+(\p{Lu}[^\p{Lu}.;:(]{3,60}?)(?:\s+\p{Lu}|$)/u.exec(t); if (m) ra.push(m[1]);
  return ra.map((x) => x.toLowerCase().trim());
};

/** Mọi câu cha, từ gần tới xa: số nhóm và chữ được định nghĩa thường nằm ở câu trên cùng, điều kiện nằm ở câu dưới. */
function cacCauTren(x, theoId) {
  const ra = []; for (let c = theoId.get(x.cha); c && ra.length < 6; c = theoId.get(c.cha)) ra.push(gon(c.nguyenVan));
  return ra;
}

let _kho = null;
function kho() {
  if (_kho) return _kho;
  const cg = [...docJsonl("data/luat-goc/chuong.jsonl"), ...docJsonl("data/luat-goc/phan.jsonl")].filter((x) => x.loai === "CHU_GIAI" && x.lop === "LUAT" && x.nguyenVan && !x.id.startsWith("chuong:98"));
  const ten = new Map(); const bieu = [];
  for (const b of docJsonl("data/luat-goc/bieu.jsonl")) {
    const m = /^bieu:(\d{4,8})$/.exec(b.id); if (!m || b.loai !== "TEN" || b.lop !== "LUAT") continue;
    const n = m[1].slice(0, 4); if (!ten.has(n)) ten.set(n, []); ten.get(n).push(gon(b.nguyenVan).replace(/^[- ]+/, "")); bieu.push({ ma: m[1], t: gon(b.nguyenVan) });
  }
  return (_kho = { cg, theoId: new Map(cg.map((x) => [x.id, x])), ten, bieu });
}

/** Các ô thẻ chưa ghi "có dùng": Map<nhóm, Set<nét>>. */
export function oChuaCo() {
  return new Map(cacNhom().map((n) => [n, new Set(Object.entries(dungTheChoNhom(n).net).filter(([, x]) => x.trangThai !== "CO").map(([e]) => e))]));
}

/** @returns {Array<{kieu:string, id:string, net:string, nhom:string}>} mọi chỗ luật nhắc tới một nét của ô chưa ghi "có dùng" */
export function doChuGiai(o = oChuaCo()) {
  const { cg, theoId, ten, bieu } = kho(); const ra = []; const nhomBieu = [...ten.keys()].filter((n) => !n.startsWith("98"));
  const nhomTrongDoan = (doan) => (doan.length ? nhomBieu.filter((n) => doan.some(([a, b]) => n >= a && n <= b)) : []);
  const them = (kieu, id, t, ds) => { for (const [net, re] of Object.entries(TU_THEO_NET)) if (re.test(t)) for (const n of ds) if (o.has(n) && o.get(n).has(net)) ra.push({ kieu, id, net, nhom: n }); };
  for (const x of cg) {
    const t = gon(x.nguyenVan); const tren = cacCauTren(x, theoId);
    const goi = new Set(nhomTrongDoan([t, ...tren].flatMap(doanNhomDuocGoi))); them("goiTen", x.id, t, goi);
    const c = /^chuong:(\d{2})/.exec(x.id); const p = /^phan:([IVX]+)/.exec(x.id);
    const trong = nhomBieu.filter((n) => !goi.has(n) && (c ? n.slice(0, 2) === c[1] : p && phanCuaNhom(n) === p[1]));
    const chu = [t, ...tren].flatMap(chuDuocDinhNghia); const khac = CACH_VIET_KHAC[x.id];
    const dn = new Set(trong.filter((n) => ten.get(n).some((v) => chu.some((k) => v.toLowerCase().includes(k)) || (khac && khac.test(v))))); them("dinhNghia", x.id, t, dn);
    // câu đã khoanh vào nhóm hoặc vào một chữ thì không đọc lại cho cả Chương; câu nói "Chương này" hoặc không khoanh vào đâu thì đọc
    if (/(Chương|Phần) này/u.test([t, ...tren].join(" ")) || (!goi.size && !dn.size)) them("chungChuong", x.id, t, trong.filter((n) => !dn.has(n)));
  }
  for (const { ma, t } of bieu) {
    const n0 = ma.slice(0, 4);
    const goi = new Set(nhomTrongDoan(doanNhomDuocGoi(t)));
    them("tenNhomKhac", `bieu:${ma}`, t, nhomBieu.filter((n) => n !== n0 && (goi.has(n) || (ma.length === 4 && n.slice(0, 2) === n0.slice(0, 2) && /Chương này/u.test(t)))));
  }
  return ra;
}

export const TEP_DA_DOC = path.join(GOC, "data", "ban-chat", "chu-giai-da-doc.json");
/** Chỗ trúng chưa có trong danh sách đã đọc. `chungChuong` đọc theo câu và nét; ba kiểu kia đọc tới từng nhóm. */
export function chuaDoc(trung, daDoc) {
  return trung.filter(({ kieu, id, net, nhom }) => {
    const x = ((daDoc.daDoc || {})[kieu] || {})[id];
    return kieu === "chungChuong" ? !(x && x.split(" ").includes(net)) : !(x && x[net] && x[net].split(" ").includes(nhom));
  });
}
