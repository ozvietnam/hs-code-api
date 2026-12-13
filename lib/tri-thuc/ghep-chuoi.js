// lib/tri-thuc/ghep-chuoi.js — Bộ ghép chuỗi (khế ước S9, ADR-0021): một lượt hội thoại đi qua ĐỦ các mảnh đã có.
//
// Trước mô-đun này, cầu nối S7 (noi-hoi-thoai-bo-di-bac.js) chỉ gọi bộ đi bậc. Ở bậc nhóm 4 số, bộ đi bậc chỉ có câu "chọn nhóm
// nào" — câu tham chiếu, khách không trả lời được — nên máy gần như không hỏi gì (đo 13/12/2026: 4 câu trên 182 ca) và trả bảng
// rẽ nhánh lấy từ phễu, thiếu mã đúng ở khoảng một nửa số ca.
//
// Mỗi lượt là HÀM THUẦN của sổ ca (tính lại từ đầu, không giữ trạng thái riêng):
//   1. Chữ của khách (mọi lượt)  →  lapCacTruongHop  →  thứ tự đọc; lấy SO_NHOM_HOI nhóm đọc đầu làm ứng viên bậc 4.
//   2. Ứng viên  →  hopNhatCauHoi (cửa S8)  →  câu dữ kiện có `giu[]`.
//   3. Dữ kiện đứng được trong sổ ca  →  apDungTraLoi  →  loại ứng viên, kèm căn cứ.
//      Câu để hỏi tiếp được dựng lại trên các nhóm còn sống.
//   4. Còn từ hai nhóm: đưa ứng viên và câu hỏi cho luật dừng S7 (quyetLoiRa) — hỏi tiếp hoặc trả lời có điều kiện.
//      Còn đúng một nhóm: giao bộ đi bậc đi tiếp từ nhóm đó (đường T2) qua cầu nối S7 sẵn có.
// Mô-đun KHÔNG tự chốt: lối ra CHOT chỉ đến từ luật dừng S7 khi vết của bộ đi bậc đạt tới bậc 8.
// Ghi `soCa.ghepChuoi` để thước đo và người soát biết ca dừng ở đâu. Không LLM, không ghi gì. Chưa nối đường khách nào.
'use strict';

const { lapCacTruongHop } = require('./cac-truong-hop');
const { hopNhatCauHoi, apDungTraLoi, cauTachDuoc } = require('./cua-cau-hoi');
const { quyetLoiRa } = require('./hoi-thoai');
const { chayMotLuotHoiThoai, rutDuKienHopLe } = require('./noi-hoi-thoai-bo-di-bac');

const PHIEN_BAN = 's9-ghep-chuoi@1';
/** Số nhóm đọc đầu đem ra hỏi. Cửa S8 hiện chỉ dựng câu cho 5 ứng viên đầu, nên để 5. Đổi một chỗ. */
const SO_NHOM_HOI = 5;
const DAI_CHU_TOI_DA = 4000;

const mang = (x) => (Array.isArray(x) ? x : []);
const sao = (x) => JSON.parse(JSON.stringify(x));

/**
 * Chữ dùng để TÌM ứng viên: lời mô tả của khách và chữ tài liệu, KHÔNG gồm các lượt trả lời câu hỏi đóng (lượt có `traLoiCho`).
 * Câu trả lời câu đóng ("Có", "Dưới 600 mm") tác động lên ứng viên qua apDungTraLoi, không qua tìm kiếm; nhờ vậy tập ứng viên
 * bậc 4 đứng yên giữa các lượt và một câu trả lời không thể làm nhóm đúng trôi khỏi bảng.
 */
function chuCuaKhach(soCa) {
  return mang(soCa && soCa.vanBanKhach).filter((v) => v && !mang(v.traLoiCho).length).map((v) => String(v.chu || '').trim())
    .filter(Boolean).join(' ; ').slice(0, DAI_CHU_TOI_DA);
}

/**
 * Bậc 4: ứng viên theo thứ tự đọc, câu hỏi của cửa S8, và kết quả áp các dữ kiện đứng được.
 * Trả { docDau, conSong, biLoai, cauCoTheHoi, thongKeCua } hoặc null khi phễu không đưa ra nhóm nào.
 */
async function bacNhom(soCa, opts = {}) {
  const chu = chuCuaKhach(soCa);
  const soNhom = Number(opts.soNhom) > 0 ? Number(opts.soNhom) : SO_NHOM_HOI;
  const r = await (opts.lapCacTruongHop || lapCacTruongHop)(chu, { boKenh: mang(opts.boKenh) });
  const docDau = mang(r && r.thuTuDoc).map(String).filter((m) => /^\d{4}$/.test(m)).slice(0, soNhom);
  if (!docDau.length) return null;
  const h = hopNhatCauHoi({ ungVien: docDau, moTa: chu });
  const { hopLe } = rutDuKienHopLe(soCa);
  let conSong = [...docDau];
  const biLoai = [];
  for (const c of h.cauCoTheHoi) {
    if (!hopLe.has(c.khoa)) continue;
    const a = apDungTraLoi(conSong, c, hopLe.get(c.khoa));
    conSong = a.conSong;
    biLoai.push(...a.biLoai);
  }
  // Câu để HỎI TIẾP dựng lại trên các nhóm còn sống: câu dựng cho cả tập ban đầu thường không còn "tách được" sau khi vài nhóm
  // đã bị loại (ví dụ câu chiều rộng của bốn nhóm thép, khi chỉ còn 72.10 và 72.12), dù nó vẫn tách được hai nhóm còn lại.
  const hoiTiep = conSong.length >= 2 ? (conSong.length === docDau.length ? h : hopNhatCauHoi({ ungVien: conSong, moTa: chu })) : { cauCoTheHoi: [], thongKe: h.thongKe };
  return { docDau, conSong, biLoai, cauCoTheHoi: hoiTiep.cauCoTheHoi.filter((c) => cauTachDuoc(c, conSong)), thongKeCua: hoiTiep.thongKe };
}

/**
 * Chạy một lượt. Cùng chữ ký và cùng dạng trả về với chayMotLuotHoiThoai của cầu nối S7: { soCa, loiRa, ketQuaBoDiBac }.
 *   opts.boKenh      : kênh của phễu không chạy trong lượt này (khi đo trên kho thông báo phân loại: ['K_TIEN_LE'])
 *   opts.diBacOpts   : tuỳ chọn chuyển cho bộ đi bậc
 *   opts.soNhom      : số nhóm đọc đầu đem ra hỏi (mặc định SO_NHOM_HOI)
 */
async function chayMotLuotGhepChuoi(soCa, opts = {}) {
  let b4 = null;
  try { b4 = await bacNhom(soCa, opts); } catch { b4 = null; }
  // Không có ứng viên bậc 4 từ thứ tự đọc: giữ nguyên hành vi của cầu nối S7 (bộ đi bậc tự đi từ đầu).
  if (!b4) {
    const kq = await chayMotLuotHoiThoai(soCa, { diBacOpts: opts.diBacOpts });
    kq.soCa.ghepChuoi = { phienBan: PHIEN_BAN, chang: 'BO_DI_BAC_TU_DAU', docDau: [] };
    return kq;
  }
  const ghi = { phienBan: PHIEN_BAN, docDau: b4.docDau, conSongBac4: b4.conSong, soCauBac4: b4.cauCoTheHoi.length };

  // Còn đúng một nhóm sau khi áp dữ kiện: bộ đi bậc đi tiếp từ nhóm đó (T2). Phễu của bộ đi bậc không chạy lại.
  if (b4.conSong.length === 1) {
    const kq = await chayMotLuotHoiThoai(soCa, { dauVaoBoSung: { nhom4DauVao: b4.conSong[0] }, diBacOpts: { ...(opts.diBacOpts || {}), dungPheu7Kenh: false } });
    // Các nhóm đã bị loại ở bậc 4 vẫn phải nằm trong sổ ca kèm căn cứ, để luật dừng S7 (R4) kiểm được.
    const daCo = new Set(mang(kq.soCa.ungVien && kq.soCa.ungVien.biLoai).map((x) => String(x.ma)));
    if (kq.soCa.ungVien) kq.soCa.ungVien.biLoai = [...mang(kq.soCa.ungVien.biLoai), ...b4.biLoai.filter((x) => !daCo.has(String(x.ma)))];
    kq.soCa.ghepChuoi = { ...ghi, chang: 'BAC_6_8', nhom4: b4.conSong[0], coLapBang: b4.docDau.length === 1 ? 'CHI_MOT_NHOM_DOC_DAU' : 'LOAI_TRU_TRONG_NHOM_DOC_DAU' };
    return { ...kq, loiRa: quyetLoiRa(kq.soCa) };
  }

  // Còn từ hai nhóm: luật dừng S7 quyết hỏi tiếp hay trả lời có điều kiện.
  const moi = sao(soCa);
  delete moi.loiDongCo;
  moi.trangThaiBoDiBac = 'DUNG_HOI';
  moi.ungVien = { bac: 4, conSong: b4.conSong, biLoai: b4.biLoai };
  moi.cauCoTheHoi = b4.cauCoTheHoi;
  moi.vet = [];
  moi.bacDaChungMinh = null;
  moi.ghepChuoi = { ...ghi, chang: 'BAC_4' };
  return { soCa: moi, loiRa: quyetLoiRa(moi), ketQuaBoDiBac: null };
}

module.exports = { PHIEN_BAN, SO_NHOM_HOI, chuCuaKhach, bacNhom, chayMotLuotGhepChuoi };
