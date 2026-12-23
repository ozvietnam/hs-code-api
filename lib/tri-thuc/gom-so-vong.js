// lib/tri-thuc/gom-so-vong.js — Vòng học tự động, nhịp 2 "GOM" (#2988).
//
// Đọc các dòng sổ vòng (lib/tri-thuc/so-vong.js — cả đường /api/search và đường hỏi-đáp S5 HOI_DAP_S5),
// phản hồi sửa mã (feedback.jsonl, ưu tiên nối theo maLuot), ca đã soát tay (thuNhanCaDaSoat) và
// sổ bóng 5 đạo Cloudflare (hang-cho-bong-5-dao.jsonl), trả bốn thứ:
//   1. hangChoNguDem : danh sách tên hàng ẩn danh, đúng khuôn đầu vào của lò Ngủ đêm ({ id, tenHang, goiYChuyenGia? },
//      lib/tri-thuc/ngu-dem.js).
//   2. hangDaXacNhan : các bản ghi bổ sung lớp BO_TRO (0 ghi đè kết luận M-82) đã vượt qua cổng thuNhanCaDaSoat
//      (có đủ maHsChot hợp lệ trong tax.json, canCuCau ghim được nguyên văn và vetKiemTra đạt kiemVet).
//   3. caChoDuc      : cũng các ca đó nhưng đủ dữ liệu để lò Ngủ đêm đúc thẳng vào từ điển chuẩn (trường mucDuc của cổng).
//   4. bangLoHong    : đếm theo tín hiệu thiếu, theo chương, câu hỏi hỏi lại nhiều nhất (cauHoiThuongHoi) và
//      các mô tả lặp lại nhiều nhất mà kho chưa có cầu nối.
// Phản hồi của nhân viên, cả "sửa mã" (correctedHsCode) lẫn "máy đúng" (agrees = true): không có vết luật thì CHỈ làm goiYChuyenGia;
// kèm đủ canCuCau và vetKiemTra thì đi qua đúng cổng thuNhanCaDaSoat như ca đã soát.
// Mô-đun thuần ngoại tuyến: không ghi tệp, không mạng, không LLM.
'use strict';

const crypto = require('node:crypto');
const { cheChuKhach } = require('./so-vong');
const { cheThongTin } = require('./ghim-toa-do');
const { thuNhanCaDaSoat } = require('./thu-nhan-ca-chot');

const chuanKhoa = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/** Mã 8 số mà một phản hồi xác nhận: mã sửa lại; không sửa mà nhân viên nói máy đúng (agrees = true) thì là mã máy đưa lúc đó. */
function maPhanHoiXacNhan(p) {
  const sua = String(p?.correctedHsCode || '').replace(/\D/g, '');
  if (sua) return /^\d{8}$/.test(sua) ? sua : null;
  if (p?.agrees !== true) return null;
  const may = String(p.hsCodeAtTime || '').replace(/\D/g, '');
  return /^\d{8}$/.test(may) ? may : null;
}

const tenCuaPhanHoi = (p) => (p?.input && (p.input.nameVi || p.input.titleVi || p.input.name || p.input.titleZh)) || p?.productName || '';

/** Phản hồi có đủ căn cứ thì thành ca đã soát. Người chốt là nhân viên đã chọn mã hoặc người đã duyệt phản hồi đó. */
function caDaSoatTuPhanHoi(p) {
  const ma = maPhanHoiXacNhan(p);
  if (!ma || p.status === 'rejected' || !(Array.isArray(p.canCuCau) && p.canCuCau.length) || !p.vetKiemTra) return null;
  const coNguoiChot = Boolean(p.chosenBy) || p.status === 'approved';
  return {
    id: p.feedbackId,
    tenHang: tenCuaPhanHoi(p),
    maHsChot: ma,
    canCuCau: p.canCuCau,
    vetKiemTra: p.vetKiemTra,
    vaiTroNguoiChot: coNguoiChot ? 'CHUYEN_VIEN_XNK' : null,
    nguon: `phan-hoi:${p.feedbackId || ''}`,
    // Không đặt duKienDayDu: ERP không kê hết câu đã hỏi, nên bước rẽ nào của vết không có lời trích thì vẫn là chưa biết.
    duKien: (Array.isArray(p.input?.facts) ? p.input.facts : []).map((f) => ({ khoa: f?.key, giaTri: f?.valueVi ?? f?.value })),
  };
}

const maBam = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

function chuanLyDoCf(raw) {
  const s = String(raw || '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase();
  return s || 'THIEU_CHUNG_CU_KIEM_VET';
}

/**
 * @param {object[]} dong              các dòng sổ vòng
 * @param {object}   [tuy]
 * @param {object[]} [tuy.phanHoi]     dòng phản hồi sửa mã (data/feedback.jsonl)
 * @param {object[]} [tuy.caDaSoat]    ca đã soát tay (đưa qua cổng thuNhanCaDaSoat)
 * @param {object[]} [tuy.bong5Dao]    bản ghi sổ bóng 5 đạo Cloudflare (lib/cloudflare/so-bong-5-dao.js)
 * @param {string}   [tuy.thuMucLuat]  thư mục luật gốc (tùy chọn cho kiểm thử)
 * @param {string}   [tuy.tepTax]      đường dẫn tax.json (tùy chọn cho kiểm thử)
 * @param {string}   [tuy.ngay]        ngày tham chiếu YYYY-MM-DD (tùy chọn cho tất định)
 * @param {number}   [tuy.soMoTaDau=30] số mô tả / câu hỏi lặp nhiều nhất đưa vào bảng lỗ hổng
 */
function gomSoVong(dong, {
  phanHoi = [],
  caDaSoat = [],
  bong5Dao = [],
  thuMucLuat,
  tepTax,
  ngay,
  soMoTaDau = 30,
} = {}) {
  const ds = Array.isArray(dong) ? dong.filter((d) => d && typeof d === 'object') : [];
  const thongKe = {
    soVong: ds.length,
    coChu: 0,
    khongChu: 0,
    moTaKhacNhau: 0,
    tuPhanHoi: 0,
    noiTheoMaLuot: 0,
    caDaSoatDat: 0,
    caDaSoatTuChoi: 0,
    tuBong5Dao: 0,
  };
  const theoTinHieu = {};
  const theoChuong = {}; // chương của nhóm đứng đầu -> { soVong, <tín hiệu>: n }
  const moTa = new Map(); // khoá chuẩn -> { tenHang, soLan, tinHieu:Set, dauBang:Map(ma4->n), maLuots:Set }
  const cauHoiDem = new Map(); // factKey -> soLan

  for (const d of ds) {
    const tinHieu = Array.isArray(d.tinHieu) ? d.tinHieu.map(String) : [];
    for (const t of tinHieu) theoTinHieu[t] = (theoTinHieu[t] || 0) + 1;
    const dau = Array.isArray(d.ungVien) && d.ungVien[0] ? String(d.ungVien[0].ma4 || '') : '';
    const ch = /^\d{4}$/.test(dau) ? dau.slice(0, 2) : 'khong-ro';
    if (!theoChuong[ch]) theoChuong[ch] = { soVong: 0 };
    theoChuong[ch].soVong += 1;
    for (const t of tinHieu) theoChuong[ch][t] = (theoChuong[ch][t] || 0) + 1;

    if (d.loaiVong === 'HOI_DAP_S5' || Array.isArray(d.cauHoiHoiKhach) || Array.isArray(d.hoiDap)) {
      const khoaLuot = new Set();
      if (Array.isArray(d.cauHoiHoiKhach)) {
        for (const q of d.cauHoiHoiKhach) {
          const fk = String(q?.factKey || '').trim();
          if (fk) khoaLuot.add(fk);
        }
      }
      if (Array.isArray(d.hoiDap)) {
        for (const q of d.hoiDap) {
          const fk = String(q?.factKey || '').trim();
          if (fk && q?.cauHoi) khoaLuot.add(fk);
        }
      }
      for (const fk of khoaLuot) {
        cauHoiDem.set(fk, (cauHoiDem.get(fk) || 0) + 1);
      }
    }

    if (d.coChu && typeof d.moTa === 'string' && d.moTa.trim().length >= 2) {
      thongKe.coChu += 1;
      const ten = cheChuKhach(d.moTa); // che lại lần nữa: sổ cũ hoặc sổ do nguồn khác ghi vẫn sạch
      const k = chuanKhoa(ten);
      if (!moTa.has(k)) moTa.set(k, { tenHang: ten, soLan: 0, tinHieu: new Set(), dauBang: new Map(), maLuots: new Set() });
      const m = moTa.get(k);
      m.soLan += 1;
      for (const t of tinHieu) m.tinHieu.add(t);
      if (dau) m.dauBang.set(dau, (m.dauBang.get(dau) || 0) + 1);
      if (typeof d.maLuot === 'string' && d.maLuot.trim()) m.maLuots.add(d.maLuot.trim());
    } else thongKe.khongChu += 1;
  }
  thongKe.moTaKhacNhau = moTa.size;

  // Đáp án sửa mã từ phản hồi: ưu tiên khớp theo maLuot trước, sau đó mới rơi về tên hàng chuẩn hóa.
  // Không có vết kiểm chứng luật nên CHỈ làm goiYChuyenGia, không vào hangDaXacNhan.
  const dapAnTheoLuot = new Map();
  const dapAnTheoTen = new Map();
  for (const p of Array.isArray(phanHoi) ? phanHoi : []) {
    if (!p || typeof p !== 'object') continue;
    const ma = maPhanHoiXacNhan(p);
    if (!ma) continue;
    const tenRaw = tenCuaPhanHoi(p);
    const tenSach = tenRaw ? cheChuKhach(tenRaw) : '';
    const maLuot = typeof p.maLuot === 'string' ? p.maLuot.trim() : '';
    if (maLuot) {
      dapAnTheoLuot.set(maLuot, { ma, ...(tenSach.length >= 2 ? { tenHang: tenSach } : {}) });
    }
    if (tenSach.length >= 2) {
      dapAnTheoTen.set(chuanKhoa(tenSach), { tenHang: tenSach, ma, maLuot: maLuot || null });
    }
  }

  const uuTien = (m) => (m.tinHieu.has('KHONG_UNG_VIEN') ? 3 : 0) + (m.tinHieu.has('KHONG_TEN_KHOP_KHO') ? 2 : 0) + (m.tinHieu.has('CAC_CACH_DOC_LECH') ? 1 : 0);
  const xep = [...moTa.entries()].sort((a, b) => (uuTien(b[1]) - uuTien(a[1])) || (b[1].soLan - a[1].soLan) || (a[0] < b[0] ? -1 : 1));
  const hangChoNguDem = [];
  const hangDaXacNhan = [];
  const caChoDuc = [];
  const daCo = new Set();
  const mucTheoKhoa = new Map();
  const maLuotDaNoi = new Set();

  for (const [k, m] of xep) {
    let da = null;
    for (const ml of m.maLuots) {
      if (dapAnTheoLuot.has(ml)) {
        da = dapAnTheoLuot.get(ml);
        thongKe.noiTheoMaLuot += 1;
        maLuotDaNoi.add(ml);
        break;
      }
    }
    if (!da) da = dapAnTheoTen.get(k) || null;
    const muc = { id: `sv-${maBam(k)}`, tenHang: m.tenHang, ...(da ? { goiYChuyenGia: da.ma } : {}) };
    hangChoNguDem.push(muc);
    daCo.add(k);
    mucTheoKhoa.set(k, muc);
  }

  for (const [k, da] of dapAnTheoTen) {
    if (daCo.has(k)) continue;
    if (da.maLuot && maLuotDaNoi.has(da.maLuot)) continue;
    thongKe.tuPhanHoi += 1;
    const muc = { id: `ph-${maBam(k)}`, tenHang: da.tenHang, goiYChuyenGia: da.ma };
    hangChoNguDem.push(muc);
    daCo.add(k);
    mucTheoKhoa.set(k, muc);
  }

  const tuyThuNhan = {
    ...(thuMucLuat ? { thuMucLuat } : {}),
    ...(tepTax ? { tepTax } : {}),
    ...(ngay ? { ngay } : {}),
  };

  // Ca đã soát tay: chỉ chấp nhận vào hangDaXacNhan (lớp BO_TRO, 0 ghi đè M-82) khi vượt cổng thuNhanCaDaSoat.
  const caTuPhanHoi = (Array.isArray(phanHoi) ? phanHoi : []).map((p) => (p && typeof p === 'object' ? caDaSoatTuPhanHoi(p) : null)).filter(Boolean);
  for (const ca of [...(Array.isArray(caDaSoat) ? caDaSoat : []), ...caTuPhanHoi]) {
    const tenUuTien = ca && typeof ca === 'object' ? (String(ca.tenHang || '').trim() || ca.moTaHang) : null;
    // Lời văn của thông báo phân loại công khai giữ đủ (cheChuKhach cắt ở 300 ký tự, mất chỗ làm căn cứ); chữ khách thì che và cắt.
    const congKhai = /^tb-tchq:/.test(String(ca?.nguon || ''));
    const caSach = ca && typeof ca === 'object' && tenUuTien
      ? { ...ca, tenHang: congKhai ? cheThongTin(tenUuTien) : cheChuKhach(tenUuTien) }
      : ca;
    const kq = thuNhanCaDaSoat(caSach, tuyThuNhan);
    if (kq.vaoHangChoNguDem === true) {
      hangDaXacNhan.push(kq.banBoSungDuKien);
      caChoDuc.push(kq.mucDuc);
      thongKe.caDaSoatDat += 1;
      const tenSach = congKhai ? kq.tenHang : cheChuKhach(kq.tenHang);
      const k = chuanKhoa(tenSach);
      if (mucTheoKhoa.has(k)) {
        mucTheoKhoa.get(k).goiYChuyenGia = kq.maHsChot;
      } else if (tenSach.length >= 2) {
        const muc = { id: `cds-${maBam(k)}`, tenHang: tenSach, goiYChuyenGia: kq.maHsChot };
        hangChoNguDem.push(muc);
        daCo.add(k);
        mucTheoKhoa.set(k, muc);
      }
    } else {
      thongKe.caDaSoatTuChoi += 1;
    }
  }

  // Sổ bóng 5 đạo Cloudflare (lib/cloudflare/so-bong-5-dao.js / hang-cho-bong-5-dao.jsonl):
  //   - Đủ chứng cứ và không SAI_LECH_RO: kiểm qua thuNhanCaDaSoat -> đạt vào hangDaXacNhan, trượt xuống hàng chờ bóng.
  //   - Hàng chờ bóng: che PII qua cheChuKhach, gắn tín hiệu CF_<lyDo>, đưa vào hangChoNguDem với tiền tố cf-.
  for (const r of Array.isArray(bong5Dao) ? bong5Dao : []) {
    if (!r || typeof r !== 'object') continue;
    const tenGoc = String(r.tenHang ?? r.moTaHang ?? r.tenTruyVan ?? r.ten ?? '');
    const tenHang = cheChuKhach(tenGoc);
    const coDuChungCu = Boolean(
      r.ketQuaDoiChung !== 'SAI_LECH_RO'
      && r.maHsChot
      && Array.isArray(r.canCuCau) && r.canCuCau.length > 0
      && r.vetKiemTra,
    );

    let lyDo = null;
    if (coDuChungCu) {
      const kq = thuNhanCaDaSoat({
        id: r.id,
        tenHang,
        maHsChot: r.maHsChot,
        canCuCau: r.canCuCau,
        vetKiemTra: r.vetKiemTra,
        ...(r.vaiTroNguoiChot ? { vaiTroNguoiChot: r.vaiTroNguoiChot } : {}),
      }, tuyThuNhan);
      if (kq.vaoHangChoNguDem === true) {
        hangDaXacNhan.push(kq.banBoSungDuKien);
        caChoDuc.push(kq.mucDuc);
        thongKe.caDaSoatDat += 1;
        continue;
      }
      lyDo = 'THIEU_HOAC_SAI_CHUNG_CU';
    } else {
      lyDo = chuanLyDoCf(
        r.lyDoHangCho || (r.ketQuaDoiChung === 'SAI_LECH_RO' ? 'SAI_LECH_RO' : 'THIEU_CHUNG_CU_KIEM_VET'),
      );
    }

    const tinHieuCf = `CF_${lyDo}`;
    theoTinHieu[tinHieuCf] = (theoTinHieu[tinHieuCf] || 0) + 1;

    const maOriginRaw = String(r.maHsOrigin || r.goiYChuyenGia || '').replace(/\D/g, '');
    const maHsOrigin8 = /^\d{8}$/.test(maOriginRaw) ? maOriginRaw : null;
    if (tenHang.length >= 2) {
      const k = chuanKhoa(tenHang);
      if (!daCo.has(k)) {
        const muc = {
          id: `cf-${maBam(k)}`,
          tenHang,
          ...(maHsOrigin8 ? { goiYChuyenGia: maHsOrigin8 } : {}),
        };
        hangChoNguDem.push(muc);
        daCo.add(k);
        mucTheoKhoa.set(k, muc);
        thongKe.tuBong5Dao += 1;
      } else if (maHsOrigin8 && mucTheoKhoa.has(k) && !mucTheoKhoa.get(k).goiYChuyenGia) {
        mucTheoKhoa.get(k).goiYChuyenGia = maHsOrigin8;
      }
    }
  }

  const thieuCauNoi = xep.filter(([, m]) => m.tinHieu.has('KHONG_UNG_VIEN') || m.tinHieu.has('KHONG_TEN_KHOP_KHO'))
    .slice(0, soMoTaDau)
    .map(([, m]) => ({ tenHang: m.tenHang, soLan: m.soLan, tinHieu: [...m.tinHieu].sort(), nhomDauBang: [...m.dauBang.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([ma4]) => ma4) }));
  const chuongXep = Object.entries(theoChuong)
    .map(([chuong, v]) => ({ chuong, ...v, soThieu: (v.KHONG_UNG_VIEN || 0) + (v.KHONG_TEN_KHOP_KHO || 0) }))
    .sort((a, b) => (b.soThieu - a.soThieu) || (b.soVong - a.soVong) || (a.chuong < b.chuong ? -1 : 1));
  const cauHoiThuongHoi = [...cauHoiDem.entries()]
    .map(([factKey, soLan]) => ({ factKey, soLan }))
    .sort((a, b) => (b.soLan - a.soLan) || (a.factKey < b.factKey ? -1 : (a.factKey > b.factKey ? 1 : 0)))
    .slice(0, soMoTaDau);

  return {
    thongKe,
    hangChoNguDem,
    hangDaXacNhan,
    caChoDuc,
    bangLoHong: { theoTinHieu, theoChuong: chuongXep, thieuCauNoi, cauHoiThuongHoi },
  };
}

module.exports = { gomSoVong };
