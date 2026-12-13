// lib/tri-thuc/ghep-chuoi.js — Bộ ghép chuỗi (khế ước S9, ADR-0021): một lượt hội thoại đi qua ĐỦ các mảnh đã có.
//
// Trước mô-đun này, cầu nối S7 (noi-hoi-thoai-bo-di-bac.js) chỉ gọi bộ đi bậc. Ở bậc nhóm 4 số, bộ đi bậc chỉ có câu "chọn nhóm
// nào" — câu tham chiếu, khách không trả lời được — nên máy gần như không hỏi gì (đo 13/12/2026: 4 câu trên 182 ca) và trả bảng
// rẽ nhánh lấy từ phễu, thiếu mã đúng ở khoảng một nửa số ca.
//
// Mỗi lượt là HÀM THUẦN của sổ ca (tính lại từ đầu, không giữ trạng thái riêng):
//   0. Bộ đi bậc tự đi trước. Nếu nó chốt được bằng vết đạt tới bậc 8 thì lấy kết quả đó: bằng chứng khẳng định thắng loại trừ.
//   1. Chữ của khách (không gồm câu trả lời câu đóng)  →  lapCacTruongHop  →  thứ tự đọc.
//      CỬA SỔ = SO_NHOM_HOI nhóm đọc đầu. Đó là các ứng viên bậc 4.
//   2. Cửa sổ  →  hopNhatCauHoi (cửa S8)  →  câu dữ kiện có `giu[]`.
//   3. Dữ kiện đứng được trong sổ ca  →  apDungTraLoi  →  loại ứng viên, kèm căn cứ.
//      Một dữ kiện bác TOÀN BỘ nhóm còn sống là bằng chứng nhóm đúng nằm ngoài cửa sổ: loại cả cửa sổ bằng chính dữ kiện đó rồi
//      TRƯỢT cửa sổ sang các nhóm kế tiếp của thứ tự đọc. Hết thứ tự đọc thì báo hết ứng viên, không giả vờ còn.
//   4. Còn từ hai nhóm: dựng lại câu hỏi trên các nhóm còn sống rồi giao luật dừng S7 (quyetLoiRa) — hỏi tiếp hoặc trả lời có
//      điều kiện. Còn đúng một nhóm: giao bộ đi bậc đi tiếp từ nhóm đó (đường T2) qua cầu nối S7 sẵn có.
// Mô-đun KHÔNG tự chốt: lối ra CHOT chỉ đến từ luật dừng S7 khi vết của bộ đi bậc đạt tới bậc 8.
// Ghi `soCa.ghepChuoi` để thước đo và người soát biết ca dừng ở đâu. Không LLM, không ghi gì. Chưa nối đường khách nào.
'use strict';

const { lapCacTruongHop } = require('./cac-truong-hop');
const { hopNhatCauHoi, apDungTraLoi, cauTachDuoc } = require('./cua-cau-hoi');
const { quyetLoiRa } = require('./hoi-thoai');
const { chayMotLuotHoiThoai, rutDuKienHopLe } = require('./noi-hoi-thoai-bo-di-bac');

const PHIEN_BAN = 's9-ghep-chuoi@1';
/** Số nhóm trong cửa sổ. Cửa S8 hiện chỉ dựng câu sổ tay cho 5 ứng viên đầu, nên để 5. Đổi một chỗ. */
const SO_NHOM_HOI = 5;
/** Trần số lần trượt cửa sổ trong một lượt (thứ tự đọc dài tối đa 40 nhóm). */
const TRAN_TRUOT = 8;
const DAI_CHU_TOI_DA = 4000;

const mang = (x) => (Array.isArray(x) ? x : []);
const sao = (x) => JSON.parse(JSON.stringify(x));

/**
 * Chữ dùng để TÌM ứng viên: lời mô tả của khách và chữ tài liệu, KHÔNG gồm các lượt trả lời câu hỏi đóng (lượt có `traLoiCho`).
 * Câu trả lời câu đóng ("Có", "Dưới 600 mm") tác động lên ứng viên qua apDungTraLoi, không qua tìm kiếm.
 * Quá trần thì giữ lời mở đầu VÀ phần mới nhất (nơi khách bổ sung, làm rõ), bỏ phần giữa.
 */
function chuCuaKhach(soCa) {
  const ds = mang(soCa && soCa.vanBanKhach).filter((v) => v && !mang(v.traLoiCho).length).map((v) => String(v.chu || '').trim()).filter(Boolean);
  const tat = ds.join(' ; ');
  if (tat.length <= DAI_CHU_TOI_DA) return tat;
  const nua = Math.floor(DAI_CHU_TOI_DA / 2);
  return `${tat.slice(0, nua - 3)} ; ${tat.slice(tat.length - nua)}`;
}

/**
 * Bậc 4: cửa sổ ứng viên theo thứ tự đọc, câu hỏi của cửa S8, và kết quả áp các dữ kiện đứng được (có trượt cửa sổ).
 * Trả { docDau, conSong, biLoai, cauCoTheHoi, soLanTruot, hetThuTuDoc } hoặc null khi thứ tự đọc không có nhóm nào.
 *   docDau : mọi nhóm đã từng vào cửa sổ trong lượt này, theo thứ tự đọc.
 */
async function bacNhom(soCa, opts = {}) {
  const chu = chuCuaKhach(soCa);
  const soNhom = Number(opts.soNhom) > 0 ? Number(opts.soNhom) : SO_NHOM_HOI;
  const r = await (opts.lapCacTruongHop || lapCacTruongHop)(chu, { boKenh: mang(opts.boKenh) });
  const thuTu = [...new Set(mang(r && r.thuTuDoc).map(String).filter((m) => /^\d{4}$/.test(m)))];
  if (!thuTu.length) return null;
  const { hopLe } = rutDuKienHopLe(soCa);
  let viTri = Math.min(soNhom, thuTu.length);
  let conSong = thuTu.slice(0, viTri);
  const docDau = [...conSong];
  const biLoai = [];
  let soLanTruot = 0;
  let h = hopNhatCauHoi({ ungVien: conSong, moTa: chu });
  for (let vong = 0; vong <= TRAN_TRUOT; vong += 1) {
    let truot = false;
    for (const c of h.cauCoTheHoi) {
      if (!hopLe.has(c.khoa) || !conSong.length) continue;
      const giaTri = hopLe.get(c.khoa);
      const chon = mang(c.luaChon).find((o) => String(o.value) === String(giaTri));
      if (!chon) continue;
      const a = apDungTraLoi(conSong, c, giaTri);
      if (a.biLoai.length) { conSong = a.conSong; biLoai.push(...a.biLoai.map((x) => ({ ...x, bac: 4 }))); continue; }
      // apDungTraLoi không bao giờ loại sạch. Nếu lựa chọn khách chọn không giữ nhóm nào còn sống và mọi nhóm còn sống đều thuộc
      // phạm vi của câu, thì dữ kiện này bác cả cửa sổ: nhóm đúng nằm ngoài. Loại cả cửa sổ bằng chính dữ kiện đó và trượt.
      const giu = mang(chon.giu).map(String);
      const pb = mang(c.ungVienPhanBiet).map(String);
      if (conSong.every((m) => pb.includes(m) && !giu.includes(m))) {
        biLoai.push(...conSong.map((ma) => ({ ma, bac: 4, canCuCau: mang(c.canCuCau).map((x) => ({ ...x })), duKien: [c.khoa] })));
        conSong = [];
        truot = true;
        break;
      }
    }
    if (!truot || viTri >= thuTu.length || soLanTruot >= TRAN_TRUOT) break;
    conSong = thuTu.slice(viTri, viTri + soNhom);
    viTri += conSong.length;
    docDau.push(...conSong);
    soLanTruot += 1;
    h = hopNhatCauHoi({ ungVien: conSong, moTa: chu });
  }
  // Câu để HỎI TIẾP dựng lại trên các nhóm còn sống: câu dựng cho cả cửa sổ thường không còn "tách được" sau khi vài nhóm đã bị
  // loại (ví dụ câu chiều rộng của bốn nhóm thép khi chỉ còn 72.10 và 72.12), dù nó vẫn tách được hai nhóm còn lại.
  const hoiTiep = conSong.length >= 2 ? hopNhatCauHoi({ ungVien: conSong, moTa: chu }) : { cauCoTheHoi: [] };
  return { docDau, conSong, biLoai, cauCoTheHoi: hoiTiep.cauCoTheHoi.filter((c) => cauTachDuoc(c, conSong)), soLanTruot, hetThuTuDoc: viTri >= thuTu.length };
}

/**
 * Chạy một lượt. Cùng chữ ký và cùng dạng trả về với chayMotLuotHoiThoai của cầu nối S7: { soCa, loiRa, ketQuaBoDiBac }.
 *   opts.boKenh      : kênh của phễu không chạy trong lượt này (khi đo trên kho thông báo phân loại: ['K_TIEN_LE'])
 *   opts.diBacOpts   : tuỳ chọn chuyển cho bộ đi bậc
 *   opts.soNhom      : số nhóm trong cửa sổ (mặc định SO_NHOM_HOI)
 */
async function chayMotLuotGhepChuoi(soCa, opts = {}) {
  // 0. Bộ đi bậc tự đi. Chốt được thì dùng luôn.
  const tuDau = await chayMotLuotHoiThoai(soCa, { diBacOpts: opts.diBacOpts });
  if (tuDau.loiRa && tuDau.loiRa.loai === 'CHOT') {
    tuDau.soCa.ghepChuoi = { phienBan: PHIEN_BAN, chang: 'BO_DI_BAC_CHOT', docDau: [] };
    return tuDau;
  }

  let b4 = null;
  let loiBac4 = null;
  try { b4 = await bacNhom(soCa, opts); } catch (e) { loiBac4 = String((e && e.message) || e).slice(0, 200); }
  // Thứ tự đọc rỗng hoặc bậc 4 lỗi: giữ kết quả của cầu nối S7. Lỗi được ghi lại, không nuốt.
  if (!b4) {
    tuDau.soCa.ghepChuoi = { phienBan: PHIEN_BAN, chang: 'BO_DI_BAC_TU_DAU', docDau: [], ...(loiBac4 ? { loiBac4 } : {}) };
    return tuDau;
  }
  const ghi = { phienBan: PHIEN_BAN, docDau: b4.docDau, conSongBac4: b4.conSong, soCauBac4: b4.cauCoTheHoi.length, soLanTruot: b4.soLanTruot };

  // Còn đúng một nhóm sau khi áp dữ kiện: bộ đi bậc đi tiếp từ nhóm đó (T2). Phễu của bộ đi bậc không chạy lại.
  if (b4.conSong.length === 1) {
    const kq = await chayMotLuotHoiThoai(soCa, { dauVaoBoSung: { nhom4DauVao: b4.conSong[0] }, diBacOpts: { ...(opts.diBacOpts || {}), dungPheu7Kenh: false } });
    // Các nhóm đã bị loại ở bậc 4 vẫn phải nằm trong sổ ca kèm căn cứ (mỗi mục ghi `bac: 4`), để luật dừng S7 (R4) kiểm được.
    // Bản ghi của bậc 4 (có căn cứ, khoá dữ kiện và `bac: 4`) thay cho bản ghi cùng mã mà cầu nối tự suy.
    const maBac4 = new Set(b4.biLoai.map((x) => String(x.ma)));
    if (kq.soCa.ungVien) kq.soCa.ungVien.biLoai = [...mang(kq.soCa.ungVien.biLoai).filter((x) => !maBac4.has(String(x.ma))), ...b4.biLoai];
    kq.soCa.ghepChuoi = { ...ghi, chang: 'BAC_6_8', nhom4: b4.conSong[0], coLapBang: b4.docDau.length === 1 ? 'CHI_MOT_NHOM_DOC_DAU' : 'LOAI_TRU_TRONG_NHOM_DOC_DAU' };
    return { ...kq, loiRa: quyetLoiRa(kq.soCa) };
  }

  // Còn từ hai nhóm: luật dừng S7 quyết hỏi tiếp hay trả lời có điều kiện.
  // Không còn nhóm nào (mọi cửa sổ đều bị dữ kiện bác, thứ tự đọc đã hết): luật dừng S7 chuyển chuyên gia vì hết ứng viên.
  const moi = sao(soCa);
  delete moi.loiDongCo;
  moi.trangThaiBoDiBac = 'DUNG_HOI';
  moi.ungVien = { bac: 4, conSong: b4.conSong, biLoai: b4.biLoai };
  moi.cauCoTheHoi = b4.cauCoTheHoi;
  moi.vet = [];
  moi.bacDaChungMinh = null;
  moi.ghepChuoi = { ...ghi, chang: b4.conSong.length ? 'BAC_4' : 'HET_UNG_VIEN' };
  return { soCa: moi, loiRa: quyetLoiRa(moi), ketQuaBoDiBac: null };
}

module.exports = { PHIEN_BAN, SO_NHOM_HOI, TRAN_TRUOT, chuCuaKhach, bacNhom, chayMotLuotGhepChuoi };
