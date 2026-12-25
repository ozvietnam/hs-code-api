// lib/tri-thuc/hoi-thoai.js — Tầng hội thoại (khế ước S7, ADR-0018): sổ ca, bằng chứng của dữ kiện, luật dừng–hỏi–chốt.
//
// Thuần, 0 lượt LLM, không gọi mạng, không ghi gì. Mô-đun KHÔNG tìm ứng viên và KHÔNG dựng chữ câu hỏi: bên gọi (bộ đi bậc,
// lõi câu hỏi) điền `ungVien`, `vet`, `cauCoTheHoi`, `trangThaiBoDiBac` vào sổ ca. Việc của mô-đun chỉ là:
//   moSoCa        mở sổ ca từ lời đầu của khách;
//   kiemBangChung đối chiếu bằng chứng của một dữ kiện với lời khách (lời trích phải nằm nguyên văn trong lời khách);
//   nhanTraLoi    nhận lời khách và dữ kiện của một lượt, trả sổ ca MỚI (không sửa sổ ca cũ);
//   quyetLoiRa    áp luật dừng R0..R6 của khế ước lên sổ ca, trả đúng một trong năm lối ra.
// Chưa nối vào đường khách nào. Khế ước: docs/hop-dong/s7-tang-hoi-thoai-dung-hoi-chot.md. Cổng: scripts/kiem-hop-dong-s7-tang-hoi-thoai.mjs.
'use strict';

const { kiemVet } = require('./kiem-vet');

const PHIEN_BAN = 's7-so-ca@1';
const TRAN_LUOT_HOI = 4; // số lượt hỏi tối đa của một ca (ADR-0018, CEO quyết 13/12/2026: 4 lượt)
const TRAN_CAU_MOI_LUOT = 3; // số câu tối đa một lượt
// Số lần một câu được hỏi lại khi bằng chứng của câu trả lời không đứng được. Hết số lần này mà bằng chứng vẫn bị bác thì câu
// đó được coi là "không rõ": không hỏi mãi một câu (đo 14/12/2026 với mô hình thật đóng vai khách: 92 ca treo vì lặp vô hạn).
const TRAN_HOI_LAI_KHI_BANG_CHUNG_BI_BAC = 1;
// Số lượt của một ca được miễn tính vào số lượt hỏi vì mọi dữ kiện của lượt đều bị bác bằng chứng. Quá số này thì lượt như vậy
// vẫn tính: với khách, bị hỏi lại cũng là một lượt, và nhờ đó số lượt của một ca luôn có trần (không quá tranLuot cộng số này).
const TRAN_LUOT_MIEN_TINH = 1;
// G14 (#3057): số câu xác nhận lệch chương tối đa được miễn tính lượt trong một ca (chỉ khi bộ ghép chuỗi đánh dấu ghepChuoi.mienLuotXacNhan).
const TRAN_MIEN_XAC_NHAN = 2;
const DAI_LOI_KHACH_TOI_DA = 20000; // một lượt lời khách dài hơn thì cắt, chặn tải
const KENH = ['CONG_MCP', 'TRO_LY', 'ZALO', 'ERP'];
const NGUOI_TRA_LOI = ['LLM_CUA_KHACH', 'LLM_NHA', 'NGUOI', 'KHACH_GIA_LAP'];
const VAI_TRO = ['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK'];
const HINH_THUC = ['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO'];
// CEO quyết 13/12/2026: khách không rõ thì không chuyển câu hỏi lòng vòng, gợi ý thẳng "Hỏi chuyên gia OZ".
const GOI_Y_CHUYEN_GIA = Object.freeze({ hanhDong: 'HOI_CHUYEN_GIA_OZ', chuHienThi: 'Hỏi chuyên gia OZ' });
const LY_DO_TU_BO_DI_BAC = { TACH_DONG: 'HANG_PHUC_HOP_TACH_DONG', CHUA_PHU_TU_DIEN: 'CHUA_PHU_TU_DIEN', CHUA_DU_CAN_CU: 'CHUA_DU_CAN_CU' };

const chuanHoa = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const sao = (o) => JSON.parse(JSON.stringify(o));
const cungNhanh = (a, b) => String(a).startsWith(String(b)) || String(b).startsWith(String(a));
const mang = (x) => (Array.isArray(x) ? x : []);

/** Mở sổ ca từ lời đầu của khách. */
function moSoCa({ maLuot, kenh, nguoiTraLoi, loiKhach, tranLuot } = {}) {
  if (!KENH.includes(kenh)) throw new Error(`hoi-thoai: kênh lạ ${kenh}`);
  if (!NGUOI_TRA_LOI.includes(nguoiTraLoi)) throw new Error(`hoi-thoai: người trả lời lạ ${nguoiTraLoi}`);
  const chu = String(loiKhach == null ? '' : loiKhach).slice(0, DAI_LOI_KHACH_TOI_DA).trim();
  if (!chu) throw new Error('hoi-thoai: thiếu lời đầu của khách');
  return {
    phienBan: PHIEN_BAN,
    maLuot: String(maLuot || ''),
    kenh,
    nguoiTraLoi,
    vanBanKhach: [{ luot: 1, vai: 'KHACH', chu }],
    duKien: [],
    ungVien: { bac: 4, conSong: [], biLoai: [] },
    cauCoTheHoi: [],
    vet: [],
    bacDaChungMinh: null,
    luotHoi: { daHoi: 0, tranLuot: Number.isInteger(tranLuot) && tranLuot > 0 ? tranLuot : TRAN_LUOT_HOI, cauDaHoi: [], cauKhongRo: [] },
  };
}

/** Lời trích có nằm nguyên văn trong lời khách không (theo loại bằng chứng). */
function bangChungDung(soCa, bc) {
  const cacLuot = mang(soCa.vanBanKhach);
  const chuCua = (vai) => cacLuot.filter((l) => (vai ? l.vai === vai : true) && (bc.luot == null || l.luot === bc.luot)).map((l) => chuanHoa(l.chu)).join('\n');
  const trich = chuanHoa(bc.trich);
  if (bc.loai === 'LOI_KHACH') return trich.length >= 2 && chuCua('KHACH').includes(trich);
  if (bc.loai === 'TAI_LIEU') return trich.length >= 2 && chuCua('TAI_LIEU').includes(trich);
  if (bc.loai === 'MAY_SUY') return Boolean(bc.quyTac) && trich.length >= 2 && chuCua(null).includes(trich);
  if (bc.loai === 'LUA_CHON') return soCa.nguoiTraLoi === 'NGUOI' && Boolean(bc.khoaCau) && Boolean(bc.value);
  if (bc.loai === 'TIEN_TRI') return soCa.nguoiTraLoi === 'KHACH_GIA_LAP';
  return false;
}

/**
 * Kiểm bằng chứng của một dữ kiện. Bằng chứng không đứng được thì giá trị bị đổi thành KHONG_RO (giữ giá trị gốc ở giaTriGui).
 * Câu trả lời KHONG_RO không cần bằng chứng.
 */
function kiemBangChung(soCa, { khoa, giaTri, bangChung } = {}) {
  const bc = bangChung && typeof bangChung === 'object' ? bangChung : {};
  const gt = String(giaTri == null ? '' : giaTri).trim();
  if (!khoa) return { khoa: null, giaTri: 'KHONG_RO', bangChung: bc, hopLe: false, biDoiKhongRo: false, lyDoKhongHopLe: 'THIEU_KHOA' };
  if (!gt || gt === 'KHONG_RO') return { khoa: String(khoa), giaTri: 'KHONG_RO', bangChung: bc, hopLe: true, biDoiKhongRo: false, lyDoKhongHopLe: null };
  if (bangChungDung(soCa || {}, bc)) return { khoa: String(khoa), giaTri: gt, bangChung: bc, hopLe: true, biDoiKhongRo: false, lyDoKhongHopLe: null };
  const lyDo = bc.loai === 'LOI_KHACH' ? 'TRICH_KHONG_CO_TRONG_LOI_KHACH'
    : bc.loai === 'TAI_LIEU' ? 'TRICH_KHONG_CO_TRONG_TAI_LIEU'
      : bc.loai === 'MAY_SUY' ? 'MAY_SUY_THIEU_QUY_TAC_HOAC_TRICH'
        : bc.loai === 'LUA_CHON' || bc.loai === 'TIEN_TRI' ? 'LOAI_BANG_CHUNG_KHONG_HOP_NGUOI_TRA_LOI' : 'THIEU_BANG_CHUNG';
  return { khoa: String(khoa), giaTri: 'KHONG_RO', giaTriGui: gt, bangChung: bc, hopLe: false, biDoiKhongRo: true, lyDoKhongHopLe: lyDo };
}

/**
 * Nhận một lượt của khách: lời khách (và chữ tài liệu nếu có) cùng các dữ kiện trả lời. Trả sổ ca MỚI.
 * Dữ kiện bị bác vì bằng chứng LẦN ĐẦU thì coi như chưa trả lời: không tính lượt, câu được hỏi lại. Cùng câu đó mà bằng chứng lại
 * bị bác sau khi đã hỏi lại đủ TRAN_HOI_LAI_KHI_BANG_CHUNG_BI_BAC lần thì coi là "không rõ": tính lượt, ghi vào cauKhongRo, không
 * hỏi nữa. Dữ kiện vẫn không đứng được (hopLe false) và không loại ứng viên nào. Mỗi ca chỉ được miễn tính TRAN_LUOT_MIEN_TINH
 * lượt vì bằng chứng bị bác (ghi ở luotHoi.luotMienTinh); lượt bị bác sau đó vẫn tính vào số lượt hỏi.
 */
function nhanTraLoi(soCa, { loiKhach, taiLieu, duKien = [], mienLuotHoiMo = false } = {}) {
  const moi = sao(soCa);
  const khoaTraLoi = [...new Set(mang(duKien).map((d) => d && d.khoa).filter(Boolean).map(String))];
  for (const [vai, chu] of [['KHACH', loiKhach], ['TAI_LIEU', taiLieu]]) {
    const s = String(chu == null ? '' : chu).slice(0, DAI_LOI_KHACH_TOI_DA).trim();
    if (s) moi.vanBanKhach.push({ luot: moi.vanBanKhach.length + 1, vai, chu: s, ...(khoaTraLoi.length ? { traLoiCho: khoaTraLoi } : {}) });
  }
  // CEO 15/12/2026 (#3116 Việc F): câu hỏi mở Bước 0 (G12) không tính vào trần 4 lượt khi bật mienLuotHoiMo; các câu khác vẫn tính như cũ.
  const chiCauMo = khoaTraLoi.length === 1 && khoaTraLoi[0] === 'hoiMoBuoc0';
  const duocMienCauMo = chiCauMo && !moi.luotHoi.daMienLuotHoiMo && Boolean(mienLuotHoiMo || (moi.ghepChuoi && moi.ghepChuoi.mienLuotHoiMo === true));
  // G14 (#3057): câu xác nhận lệch chương do bộ ghép chuỗi đánh dấu thì không tính vào trần lượt, tối đa TRAN_MIEN_XAC_NHAN lần một ca.
  const khoaMienXacNhan = moi.ghepChuoi && typeof moi.ghepChuoi.mienLuotXacNhan === 'string' ? moi.ghepChuoi.mienLuotXacNhan : null;
  const duocMienXacNhan = !duocMienCauMo && Boolean(khoaMienXacNhan) && khoaTraLoi.length === 1 && khoaTraLoi[0] === khoaMienXacNhan
    && (Number(moi.luotHoi.soMienXacNhan) || 0) < TRAN_MIEN_XAC_NHAN;
  let coCauTinh = false;
  let coCauBiBac = false;
  for (const d of mang(duKien)) {
    if (!d || !d.khoa) continue;
    const kq = kiemBangChung(moi, d);
    const soLanBiBacTruoc = moi.duKien.filter((x) => x && x.khoa === kq.khoa && x.biDoiKhongRo === true).length;
    moi.duKien.push(kq);
    const lh = moi.luotHoi;
    if (!lh.cauDaHoi.includes(kq.khoa)) lh.cauDaHoi.push(kq.khoa);
    if (kq.biDoiKhongRo) {
      if (duocMienCauMo || soLanBiBacTruoc < TRAN_HOI_LAI_KHI_BANG_CHUNG_BI_BAC) { coCauBiBac = true; continue; } // lần đầu: coi như chưa trả lời, được hỏi lại
      kq.hetLanHoiLai = true; // đã hỏi lại mà bằng chứng vẫn không đứng được: coi là "không rõ", không hỏi mãi một câu
      coCauTinh = true;
      if (!lh.cauKhongRo.includes(kq.khoa)) lh.cauKhongRo.push(kq.khoa);
      continue;
    }
    coCauTinh = true;
    if (kq.giaTri === 'KHONG_RO') { if (!lh.cauKhongRo.includes(kq.khoa)) lh.cauKhongRo.push(kq.khoa); } else lh.cauKhongRo = lh.cauKhongRo.filter((k) => k !== kq.khoa);
  }
  if (duocMienCauMo) {
    moi.luotHoi.daMienLuotHoiMo = true;
    if (moi.ghepChuoi) delete moi.ghepChuoi.mienLuotHoiMo;
  } else if (duocMienXacNhan && coCauTinh) {
    moi.luotHoi.soMienXacNhan = (Number(moi.luotHoi.soMienXacNhan) || 0) + 1;
    delete moi.ghepChuoi.mienLuotXacNhan;
  } else if (coCauTinh) {
    moi.luotHoi.daHoi += 1;
  } else if (coCauBiBac) {
    // Cả lượt chỉ có dữ kiện bị bác: miễn tính trong hạn mức của ca, hết hạn mức thì tính như một lượt hỏi.
    const daMien = Number(moi.luotHoi.luotMienTinh) || 0;
    if (daMien < TRAN_LUOT_MIEN_TINH) moi.luotHoi.luotMienTinh = daMien + 1; else moi.luotHoi.daHoi += 1;
  }
  return moi;
}

/** Dữ kiện đứng được theo khoá, và các khoá có hai giá trị đứng được trái nhau. */
function docDuKien(soCa) {
  const theoKhoa = new Map();
  for (const d of mang(soCa.duKien)) {
    if (!d || d.hopLe !== true || d.giaTri === 'KHONG_RO' || !bangChungDung(soCa, d.bangChung || {})) continue;
    if (!theoKhoa.has(d.khoa)) theoKhoa.set(d.khoa, new Set());
    theoKhoa.get(d.khoa).add(String(d.giaTri));
  }
  return { theoKhoa, mauThuan: [...theoKhoa.entries()].filter(([, gt]) => gt.size > 1).map(([k]) => k) };
}

/** Sáu điều kiện của một câu hỏi được phép (khế ước mục 4.2). */
function cauDuocPhep(c, { conSong, theoKhoa, cauKhongRo }) {
  if (!c || c.loaiCau !== 'DU_KIEN' || !c.khoa) return false;
  if (!mang(c.canCuCau).length) return false;
  if (!VAI_TRO.includes(c.vaiTroNguoiTraLoi) || !HINH_THUC.includes(c.hinhThucThuThap)) return false;
  if (theoKhoa.has(c.khoa) || cauKhongRo.includes(c.khoa)) return false;
  return cauTachDuoc(c, conSong);
}
function cauTachDuoc(c, conSong) {
  const pb = mang(c.ungVienPhanBiet).map(String);
  if (pb.length < 2 || !pb.every((m) => conSong.some((s) => cungNhanh(m, s)))) return false;
  const lc = mang(c.luaChon);
  const phuDinh = lc.filter((o) => o && o.phuDinhNhanh === true);
  if (phuDinh.length > 1 || (phuDinh.length === 1 && (lc[lc.length - 1] !== phuDinh[0] || mang(phuDinh[0].giu).length !== 0))) return false;
  const giu = lc.filter((o) => !(o && o.phuDinhNhanh === true)).map((o) => mang(o.giu).map(String).sort());
  if (giu.length < 2 || giu.some((g) => !g.length || !g.every((m) => pb.includes(m)))) return false;
  if (!pb.every((m) => giu.some((g) => g.includes(m)))) return false;
  return new Set(giu.map((g) => g.join('|'))).size >= 2;
}
const bacCuaCau = (c) => Math.min(...mang(c.ungVienPhanBiet).map((m) => String(m).length));

/** Vết của sổ ca có đạt kiemVet tới bậc 8 và kết ở đúng dòng `ma` không. */
function vetDatToi8(soCa, ma) {
  const vet = mang(soCa.vet);
  if (!vet.length || vet[vet.length - 1].chon !== `bieu:${ma}`) return false;
  if (Math.max(...vet.map((b) => Number(b.bac) || 0)) !== 8) return false;
  try { return kiemVet({ vet }).dat === true; } catch { return false; }
}

/**
 * Luật dừng của khế ước S7: xét R0..R6 theo thứ tự, trả lối ra đầu tiên khớp. Không sửa sổ ca.
 * Lối ra: { loai: CHOT | DUNG_HOI | CO_DIEU_KIEN | CHUYEN_GIA | THU_LAI, ... }.
 */
function quyetLoiRa(soCa) {
  const lh = soCa.luotHoi || {};
  const tranLuot = Number(lh.tranLuot) || TRAN_LUOT_HOI;
  const daHoi = Number(lh.daHoi) || 0;
  const cauKhongRo = mang(lh.cauKhongRo).map(String);
  const uv = soCa.ungVien || {};
  const conSong = mang(uv.conSong).map(String);
  const cauCoTheHoi = mang(soCa.cauCoTheHoi);

  // R0: lỗi kỹ thuật.
  if (soCa.loiDongCo) return { loai: 'THU_LAI', lyDo: String(soCa.loiDongCo) };
  // R1: bộ đi bậc đã nói ca này không đi tiếp được bằng hỏi đáp; hoặc không còn ứng viên.
  const tuBoDiBac = LY_DO_TU_BO_DI_BAC[soCa.trangThaiBoDiBac];
  if (tuBoDiBac) return { loai: 'CHUYEN_GIA', lyDo: tuBoDiBac };
  if (!conSong.length) return { loai: 'CHUYEN_GIA', lyDo: 'KHONG_UNG_VIEN' };

  const { theoKhoa, mauThuan } = docDuKien(soCa);
  // R2, R3: dữ kiện trái nhau. Còn lượt và chưa hỏi xác nhận thì hỏi một câu; không gỡ được thì chuyển chuyên gia.
  if (mauThuan.length) {
    const khoa = mauThuan.find((k) => !cauKhongRo.includes(k) && cauCoTheHoi.some((c) => c.khoa === k && c.loaiCau === 'DU_KIEN' && cauTachDuoc(c, conSong)));
    if (khoa && daHoi < tranLuot) return { loai: 'DUNG_HOI', cauHoi: [{ ...sao(cauCoTheHoi.find((c) => c.khoa === khoa)), xacNhanMauThuan: true }] };
    return { loai: 'CHUYEN_GIA', lyDo: 'MAU_THUAN_DU_KIEN' };
  }

  // R3b (Việc B, #3116): bộ đi bậc đã tới lá 8 số đạt kiểm vết, không giả định, chỉ hạ vì tiền lệ lệch mã -> CO_DIEU_KIEN nhiều dòng.
  if (soCa.trangThaiBoDiBac === 'TIEN_LE_LECH_MA') {
    const maLuat = conSong[0] || '';
    const loaiCoCanCu = mang(uv.biLoai).every((b) => mang(b.canCuCau).length > 0 && mang(b.duKien).every((k) => theoKhoa.has(k)));
    const dsTienLe = mang(soCa.tienLeLech).filter((x) => x && x.ma && String(x.ma) !== maLuat && conSong.includes(String(x.ma)));
    if (Number(uv.bac) !== 8 || conSong.length < 2 || !dsTienLe.length || !loaiCoCanCu || !vetDatToi8(soCa, maLuat)) {
      return { loai: 'CHUYEN_GIA', lyDo: 'CHUA_DU_CAN_CU' };
    }
    const dapAnDieuKien = [{
      neu: [{ khoa: 'doiChieuTienLe', giaTri: `THEO_LUAT_${maLuat}`, dienGiai: `Hàng khớp nhánh luật biểu thuế đã chứng minh tới dòng ${maLuat}` }],
      ma: maLuat,
      nguonPhuongAn: 'LUAT_BIEU_THUE',
      canCuCau: [{ idCau: `bieu:${maLuat}` }],
    }];
    for (const tl of dsTienLe) {
      const maTl = String(tl.ma);
      const soTb = String(tl.soTb || '').trim();
      const tenHang = String(tl.tenHang || '').trim();
      const maGoc = String(tl.maGoc || '').trim();
      const nhanMa = maGoc && maGoc !== maTl ? ` (mã trên thông báo ${maGoc}, biểu hiện hành ${maTl})` : '';
      const nhanTb = soTb ? `Tiền lệ ${soTb}${nhanMa}` : `Tiền lệ Hải quan${nhanMa}`;
      const dienGiai = tenHang ? `${nhanTb}: ${tenHang}` : nhanTb;
      dapAnDieuKien.push({
        neu: [{ khoa: 'doiChieuTienLe', giaTri: `TIEN_LE_${soTb ? `${soTb}_` : ''}${maTl}`, dienGiai }],
        ma: maTl,
        nguonPhuongAn: 'TIEN_LE_HAI_QUAN',
        ...(soTb ? { soTb } : {}),
        ...(tenHang ? { tenHang } : {}),
        ...(maGoc && maGoc !== maTl ? { maGoc } : {}),
        canCuCau: [{ idCau: `bieu:${maTl}` }],
      });
    }
    for (const s of conSong) {
      if (!dapAnDieuKien.some((n) => cungNhanh(n.ma, s))) {
        dapAnDieuKien.push({ neu: [{ khoa: 'chuaCoCauPhanBiet', giaTri: 'CHUA_PHAN_BIET', dienGiai: 'Chưa có câu hỏi phân biệt mã này với các mã còn lại' }], ma: s, canCuCau: [{ idCau: `bieu:${s}` }] });
      }
    }
    return { loai: 'CO_DIEU_KIEN', lyDo: 'TIEN_LE_LECH_MA', goiYTiepTheo: { ...GOI_Y_CHUYEN_GIA }, dapAnDieuKien, cauChuyenVai: [] };
  }

  // R4: còn đúng một ứng viên. Chốt khi đã tới bậc 8, vết đạt và mọi ứng viên bị loại đều có căn cứ đứng được.
  if (conSong.length === 1) {
    const loaiCoCanCu = mang(uv.biLoai).every((b) => mang(b.canCuCau).length > 0 && mang(b.duKien).every((k) => theoKhoa.has(k)));
    if (Number(uv.bac) === 8 && loaiCoCanCu && vetDatToi8(soCa, conSong[0])) return { loai: 'CHOT', maChot: conSong[0] };
    return { loai: 'CHUYEN_GIA', lyDo: 'CHUA_DU_CAN_CU' };
  }

  // R5: còn từ hai ứng viên, còn lượt, có câu được phép. Bậc thấp trước, rồi theo uuTien, rồi theo thứ tự bên gọi đưa.
  const duocPhep = cauCoTheHoi.map((c, i) => ({ c, i })).filter(({ c }) => cauDuocPhep(c, { conSong, theoKhoa, cauKhongRo }))
    .sort((a, b) => (bacCuaCau(a.c) - bacCuaCau(b.c)) || ((Number(a.c.uuTien) || 1e9) - (Number(b.c.uuTien) || 1e9)) || (a.i - b.i));
  if (daHoi < tranLuot && duocPhep.length) return { loai: 'DUNG_HOI', cauHoi: duocPhep.slice(0, TRAN_CAU_MOI_LUOT).map(({ c }) => sao(c)) };

  // R6: trả lời có điều kiện. Bảng rẽ nhánh dựng từ các câu chưa có câu trả lời đứng được; mọi ứng viên còn sống phải có nhánh.
  const conThieu = cauCoTheHoi.filter((c) => c && c.loaiCau === 'DU_KIEN' && !theoKhoa.has(c.khoa) && mang(c.canCuCau).length && cauTachDuoc(c, conSong));
  const dapAnDieuKien = [];
  for (const c of conThieu) {
    for (const o of mang(c.luaChon)) {
      if (String(o.value) === '__KHAC__') continue; // ô lối ra của cửa S8 giữ mọi nhóm của câu: không phải điều kiện dẫn tới mã nào
      for (const ma of mang(o.giu).map(String)) dapAnDieuKien.push({ neu: [{ khoa: c.khoa, giaTri: String(o.value), dienGiai: String(o.labelVi || o.value) }], ma, canCuCau: sao(c.canCuCau) });
    }
  }
  for (const s of conSong) {
    if (!dapAnDieuKien.some((n) => cungNhanh(n.ma, s))) dapAnDieuKien.push({ neu: [{ khoa: 'chuaCoCauPhanBiet', giaTri: 'CHUA_PHAN_BIET', dienGiai: 'chưa có câu hỏi phân biệt mã này với các mã còn lại' }], ma: s, canCuCau: [{ idCau: `bieu:${s}` }] });
  }
  const lyDo = daHoi >= tranLuot ? 'HET_LUOT_HOI' : conThieu.some((c) => cauKhongRo.includes(c.khoa)) ? 'NGUOI_TRA_LOI_KHONG_RO' : 'KHONG_CON_CAU_HOI';
  // Câu còn thiếu chuyển cho chuyên viên (chuyên gia OZ); giữ vai gốc của câu để chuyên viên biết nên hỏi ai.
  const cauChuyenVai = conThieu.filter((c) => VAI_TRO.includes(c.vaiTroNguoiTraLoi) && HINH_THUC.includes(c.hinhThucThuThap)).map((c) => ({ khoa: c.khoa, vaiTroNguoiTraLoi: 'CHUYEN_VIEN_XNK', vaiTroGoc: c.vaiTroNguoiTraLoi, hinhThucThuThap: c.hinhThucThuThap }));
  return { loai: 'CO_DIEU_KIEN', lyDo, goiYTiepTheo: { ...GOI_Y_CHUYEN_GIA }, dapAnDieuKien, cauChuyenVai };
}

module.exports = { PHIEN_BAN, TRAN_LUOT_HOI, TRAN_CAU_MOI_LUOT, TRAN_HOI_LAI_KHI_BANG_CHUNG_BI_BAC, TRAN_LUOT_MIEN_TINH, GOI_Y_CHUYEN_GIA, moSoCa, kiemBangChung, nhanTraLoi, quyetLoiRa };
