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
//   5. KHÔNG HỎI LẠI CÙNG MỘT CÂU (quy tắc G8). Chú giải của nhiều nhóm chép cùng một mô tả bằng chữ gần như y hệt ("Dụng cụ cầm
//      tay hoạt động bằng khí nén, thủy lực…" đứng trong chú giải của 84.59, 84.64, 84.65). Mỗi cặp nhóm sinh một câu riêng, nên
//      khách bị hỏi một ý ba lần. Hai câu Có / Không là CÙNG MỘT CÂU (cungMotCau) khi chữ gần như trùng nhau VÀ cùng chiều trên
//      một nhóm chung (cùng một lựa chọn giữ nhóm đó ở cả hai câu). Câu trả lời của khách cho câu này được áp cho câu kia theo
//      nhánh của chính câu kia; câu kia không được hỏi nữa.
// Mô-đun KHÔNG tự chốt: lối ra CHOT chỉ đến từ luật dừng S7 khi vết của bộ đi bậc đạt tới bậc 8.
// Ghi `soCa.ghepChuoi` để thước đo và người soát biết ca dừng ở đâu. Không LLM, không ghi gì. Chưa nối đường khách nào.
'use strict';

const { lapCacTruongHop } = require('./cac-truong-hop');
const { hopNhatCauHoi, apDungTraLoi, cauTachDuoc } = require('./cua-cau-hoi');
const { quyetLoiRa } = require('./hoi-thoai');
const { chayMotLuotHoiThoai, rutDuKienHopLe } = require('./noi-hoi-thoai-bo-di-bac');

const PHIEN_BAN = 's9-ghep-chuoi@2';
/** Số nhóm trong cửa sổ. Cửa S8 hiện chỉ dựng câu sổ tay cho 5 ứng viên đầu, nên để 5. Đổi một chỗ. */
const SO_NHOM_HOI = 5;
/** Trần số lần trượt cửa sổ trong một lượt (thứ tự đọc dài tối đa 40 nhóm). */
const TRAN_TRUOT = 8;
const DAI_CHU_TOI_DA = 4000;

/**
 * Ngưỡng coi hai câu Có / Không là cùng một câu viết bằng chữ của hai chú giải khác nhau (tỉ lệ từ chung trên tổng số từ khác
 * nhau của hai câu). Đo 14/12/2026 trên 40.515 cặp mô tả loại trừ cùng nhóm đích của sổ tay: từ 0,8 trở lên có 1.970 cặp
 * (1.398 cặp trùng nguyên văn), soát mẫu đều là một mô tả chép lại; dưới 0,6 bắt đầu có cặp khác nghĩa ("Tinh dầu mù tạt" và
 * "Tinh dầu", xỉ niken và xỉ nhôm).
 */
const NGUONG_CUNG_CAU = 0.8;
/** Câu nhận diện: "Hàng có phải là "<mô tả của nhóm X>" không?" — dựng từ mục loại trừ của sổ tay (lib/hop-dong-cau-hoi.js). */
const KHUON_NHAN_DIEN = /^Hàng có phải là "/u;

const mang = (x) => (Array.isArray(x) ? x : []);
const sao = (x) => JSON.parse(JSON.stringify(x));
/** Bỏ dấu thanh (giữ dấu mũ, dấu móc) để "thuỷ" và "thủy" là một từ, rồi tách thành tập từ. */
const tapTu = (s) => new Set(String(s == null ? '' : s).normalize('NFD').replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
function doGiongChu(a, b) {
  const A = tapTu(a); const B = tapTu(b);
  if (!A.size || !B.size) return 0;
  let chung = 0;
  for (const x of A) if (B.has(x)) chung += 1;
  return chung / (A.size + B.size - chung);
}
const laCoKhong = (c) => { const v = mang(c && c.luaChon).map((o) => String(o.value)).sort(); return v.length === 2 && v[0] === 'CO' && v[1] === 'KHONG'; };
/** Nhóm mà nhánh "Có" của một câu nhận diện giữ lại; null khi câu không phải câu nhận diện. */
function nhomNhanDien(c) {
  if (!laCoKhong(c) || !KHUON_NHAN_DIEN.test(String(c.noiDung || ''))) return null;
  const giu = mang((mang(c.luaChon).find((o) => String(o.value) === 'CO') || {}).giu).map(String);
  return giu.length === 1 ? giu[0] : null;
}

const giuCua = (c, giaTri) => mang((mang(c && c.luaChon).find((o) => String(o.value) === giaTri) || {}).giu).map(String);

/**
 * Hai câu Có / Không có phải CÙNG MỘT CÂU không (quy tắc G8). Trả độ giống từ 0 đến 1; từ NGUONG_CUNG_CAU trở lên là cùng câu.
 * Hai điều kiện, thiếu một là 0:
 *   1. CÙNG CHIỀU trên một nhóm chung: có một nhóm mà cùng một lựa chọn (Có, hoặc Không) giữ nó ở cả hai câu. Đây là điều kiện
 *      an toàn: nhờ nó, áp câu trả lời của câu này cho câu kia không bao giờ loại nhóm mà chính câu trả lời đó vừa giữ. Nó cũng
 *      chặn cặp câu trái nghĩa có cùng tập từ ("đã nấu chín chưa" và "chưa nấu chín"): hai câu đó giữ nhóm chung bằng hai lựa
 *      chọn khác nhau. Đo 14/12/2026: bản chỉ so chữ, thiếu điều kiện này, làm 7 ca trên 1.815 mất mã đúng khỏi bảng.
 *   2. Chữ gần như trùng: độ giống theo tập từ của hai câu.
 */
function cungMotCau(a, b) {
  if (!laCoKhong(a) || !laCoKhong(b)) return 0;
  if (!['CO', 'KHONG'].some((v) => giuCua(a, v).some((m) => giuCua(b, v).includes(m)))) return 0;
  return doGiongChu(a.noiDung, b.noiDung);
}

/**
 * Quy tắc G8, phần suy: với mỗi câu Có / Không CHƯA hỏi, tìm các câu Có / Không ĐÃ hỏi (trong cùng danh sách) là cùng một câu
 * với nó (cungMotCau). Trả Map khoá → { giaTri, tuKhoa, doGiong }:
 *   giaTri = 'CO' | 'KHONG' khi mọi câu trùng đã có câu trả lời đứng được và các câu trả lời giống nhau (tuKhoa = khoá của câu
 *            khách đã trả lời, là bằng chứng của phép loại);
 *   giaTri = 'KHONG_RO' khi câu trùng đã hỏi mà khách không trả lời được, hoặc các câu trả lời trái nhau: không áp gì, và
 *            cũng không hỏi lại.
 */
function suyTuCauDaHoi(dsCau, hopLe, daHoi) {
  const coKhong = mang(dsCau).filter(laCoKhong);
  const nguon = coKhong.filter((c) => daHoi.has(c.khoa));
  const ra = new Map();
  for (const c of coKhong) {
    if (daHoi.has(c.khoa)) continue;
    const trung = nguon.map((n) => ({ n, d: cungMotCau(n, c) })).filter((x) => x.d >= NGUONG_CUNG_CAU).sort((x, y) => y.d - x.d || (x.n.khoa < y.n.khoa ? -1 : 1));
    if (!trung.length) continue;
    const gt = new Set(trung.map((x) => (hopLe.has(x.n.khoa) ? String(hopLe.get(x.n.khoa)) : 'KHONG_RO')));
    const giaTri = gt.size === 1 && [...gt][0] !== 'KHONG_RO' ? [...gt][0] : 'KHONG_RO';
    ra.set(c.khoa, { giaTri, tuKhoa: trung[0].n.khoa, doGiong: Math.round(trung[0].d * 100) / 100 });
  }
  return ra;
}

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
 * Trả { docDau, conSong, biLoai, cauCoTheHoi, boQua, soLanTruot, hetThuTuDoc } hoặc null khi thứ tự đọc không có nhóm nào.
 *   docDau : mọi nhóm đã từng vào cửa sổ trong lượt này, theo thứ tự đọc.
 *   boQua  : câu tách được nhưng không hỏi vì quy tắc G8 (không hỏi lại cùng một câu), kèm lý do.
 */
async function bacNhom(soCa, opts = {}) {
  const chu = chuCuaKhach(soCa);
  const soNhom = Number(opts.soNhom) > 0 ? Number(opts.soNhom) : SO_NHOM_HOI;
  const r = await (opts.lapCacTruongHop || lapCacTruongHop)(chu, { boKenh: mang(opts.boKenh) });
  const thuTu = [...new Set(mang(r && r.thuTuDoc).map(String).filter((m) => /^\d{4}$/.test(m)))];
  if (!thuTu.length) return null;
  const { hopLe } = rutDuKienHopLe(soCa);
  const daHoi = new Set(mang(soCa && soCa.luotHoi && soCa.luotHoi.cauDaHoi).map(String));
  const cungCau = new Map(); // khoá câu không cần hỏi nữa → { giaTri, tuKhoa, doGiong }
  const daNhanDien = new Set(); // nhóm X mà khách đã nhận "Có" ở một câu nhận diện
  let viTri = Math.min(soNhom, thuTu.length);
  let conSong = thuTu.slice(0, viTri);
  const docDau = [...conSong];
  const biLoai = [];
  let soLanTruot = 0;
  let h = hopNhatCauHoi({ ungVien: conSong, moTa: chu });
  for (let vong = 0; vong <= TRAN_TRUOT; vong += 1) {
    let truot = false;
    const suy = suyTuCauDaHoi(h.cauCoTheHoi, hopLe, daHoi);
    for (const [k, v] of suy) if (!cungCau.has(k)) cungCau.set(k, v);
    for (const c of h.cauCoTheHoi) {
      const s = hopLe.has(c.khoa) ? null : suy.get(c.khoa);
      const giaTri = hopLe.has(c.khoa) ? hopLe.get(c.khoa) : s && s.giaTri !== 'KHONG_RO' ? s.giaTri : null;
      if (giaTri == null) continue;
      if (String(giaTri) === 'CO' && nhomNhanDien(c)) daNhanDien.add(nhomNhanDien(c));
      if (!conSong.length) continue;
      const chon = mang(c.luaChon).find((o) => String(o.value) === String(giaTri));
      if (!chon) continue;
      const a = apDungTraLoi(conSong, c, giaTri);
      // Phép loại suy từ câu cùng chữ ghi khoá của câu khách ĐÃ trả lời làm dữ kiện, và ghi rõ nó được áp cho câu nào.
      if (a.biLoai.length) { conSong = a.conSong; biLoai.push(...a.biLoai.map((x) => ({ ...x, bac: 4, ...(s ? { duKien: [s.tuKhoa], cungCau: c.khoa } : {}) }))); continue; }
      if (s) continue; // câu suy ra chỉ loại trong cặp của nó, không bao giờ bác cả cửa sổ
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
  // G8: bỏ khỏi danh sách hỏi (a) câu cùng chữ với một câu đã hỏi, (b) câu nhận diện về một nhóm khách đã nhận "Có" — khách đã
  // nói hàng đúng mô tả của nhóm đó, hỏi lại bằng một mô tả khác của chính nhóm đó là hỏi lặp. Hai nhóm của câu (b) cùng ở lại.
  // Câu bị bỏ không biến mất im lặng: ghi vào `boQua` kèm lý do.
  for (const [k, v] of suyTuCauDaHoi([...h.cauCoTheHoi.filter((c) => daHoi.has(c.khoa)), ...hoiTiep.cauCoTheHoi.filter((c) => !daHoi.has(c.khoa))], hopLe, daHoi)) if (!cungCau.has(k)) cungCau.set(k, v);
  const boQua = [];
  const giuLai = []; // câu chưa hỏi đã được giữ trong danh sách
  const hoiDuoc = hoiTiep.cauCoTheHoi.filter((c) => cauTachDuoc(c, conSong)).filter((c) => {
    if (daHoi.has(c.khoa)) return true; // luật dừng S7 tự xử câu đã hỏi (kể cả hỏi lại khi dữ kiện mâu thuẫn)
    if (cungCau.has(c.khoa)) { boQua.push({ khoa: c.khoa, lyDo: 'CUNG_CAU_DA_HOI', tuKhoa: cungCau.get(c.khoa).tuKhoa, doGiong: cungCau.get(c.khoa).doGiong }); return false; }
    // Kênh gọi có thể từ chối một câu (ví dụ câu dài hơn chỗ kênh hiển thị được): hàm trả lý do thì câu không vào danh sách hỏi.
    const lyDoKenh = typeof opts.locCauHoi === 'function' ? opts.locCauHoi(c, { conSong: [...conSong] }) : null; // conSong theo thứ hạng của thứ tự đọc
    if (lyDoKenh) { boQua.push({ khoa: c.khoa, lyDo: String(lyDoKenh) }); return false; }
    const x = nhomNhanDien(c);
    if (x && daNhanDien.has(x)) { boQua.push({ khoa: c.khoa, lyDo: 'DA_NHAN_DIEN_NHOM', nhom: x }); return false; }
    // (c) hai câu cùng chữ cùng nằm trong danh sách chưa hỏi: chỉ giữ câu đứng trước; khách trả lời câu đó thì câu kia được áp theo.
    const truoc = giuLai.find((g) => cungMotCau(g, c) >= NGUONG_CUNG_CAU);
    if (truoc) { boQua.push({ khoa: c.khoa, lyDo: 'CUNG_CAU_TRONG_DANH_SACH', tuKhoa: truoc.khoa }); return false; }
    giuLai.push(c);
    return true;
  });
  return { docDau, conSong, biLoai, cauCoTheHoi: hoiDuoc, boQua, soLanTruot, hetThuTuDoc: viTri >= thuTu.length };
}

/**
 * Chạy một lượt. Cùng chữ ký và cùng dạng trả về với chayMotLuotHoiThoai của cầu nối S7: { soCa, loiRa, ketQuaBoDiBac }.
 *   opts.boKenh      : kênh của phễu không chạy trong lượt này (khi đo trên kho thông báo phân loại: ['K_TIEN_LE'])
 *   opts.diBacOpts   : tuỳ chọn chuyển cho bộ đi bậc
 *   opts.soNhom      : số nhóm trong cửa sổ (mặc định SO_NHOM_HOI)
 *   opts.locCauHoi   : hàm (câu) → lý do không hỏi được ở kênh đang gọi, hoặc null; câu bị từ chối ghi vào `ghepChuoi.cauBoQua`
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
  const ghi = { phienBan: PHIEN_BAN, docDau: b4.docDau, conSongBac4: b4.conSong, soCauBac4: b4.cauCoTheHoi.length, soLanTruot: b4.soLanTruot, ...(b4.boQua.length ? { cauBoQua: b4.boQua.slice(0, 20) } : {}) };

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

module.exports = { PHIEN_BAN, SO_NHOM_HOI, TRAN_TRUOT, NGUONG_CUNG_CAU, chuCuaKhach, doGiongChu, nhomNhanDien, cungMotCau, suyTuCauDaHoi, bacNhom, chayMotLuotGhepChuoi };
