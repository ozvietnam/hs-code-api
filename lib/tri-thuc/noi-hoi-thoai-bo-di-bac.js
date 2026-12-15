// lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js — Cầu nối thuần giữa Bộ đi bậc (diBacPhanLoai) và Tầng hội thoại S7 (hoi-thoai.js).
//
// Nhiệm vụ duy nhất:
//   1. Đọc sổ ca (vanBanKhach, duKien đã kiểm bằng chứng, cauCoTheHoi) -> gọi diBacPhanLoai (không sửa bo-di-bac).
//   2. Chuyển kết quả diBacPhanLoai vào sổ ca: ungVien (bac, conSong, biLoai), vet (qua kiemVet), cauCoTheHoi
//      (phân loại DU_KIEN / THAM_CHIEU, suy giu[] chính xác cho từng luaChon từ nhánh của bộ đi bậc), trangThaiBoDiBac, bacDaChungMinh.
//   3. Gọi quyetLoiRa(soCaMoi) để trả đúng một trong năm lối ra của khế ước S7.
// Không nối vào đường khách (api/, lib/engine-loop.js). Không chứa ký tự phần trăm ASCII.
'use strict';

const { diBacPhanLoai } = require('./bo-di-bac');
const { nutTuKhoaChonDuoi, tapLuaChonCayBieuTaiNut } = require('./bo-di-bac/cay-va-vet');
const { goiBac } = require('./goi-bac');
const { chuanMaBieu, thongTinNutBieu, laConChauBieu } = require('./bac-bieu');
const { chu } = require('./ghim-toa-do');
const { kiemVet } = require('./kiem-vet');
const { ganVaiTroCauHoi, VAI_TRO: VAI_TRO_OBJ, HINH_THUC_THU_THAP: HINH_THUC_OBJ } = require('./phan-vai-cau-hoi');
const { kiemBangChung, quyetLoiRa } = require('./hoi-thoai');
const { chuanMaSong } = require('../tien-le-thay-the');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const lamSachChu = (s) => String(s == null ? '' : s).split(KY_TU_PHAN_TRAM).join(' phan tram').trim();

const VAI_TRO_HOP_LE = new Set(Object.values(VAI_TRO_OBJ));
const HINH_THUC_HOP_LE = new Set(Object.values(HINH_THUC_OBJ));
const RE_KHOA_THAM_CHIEU = /^(?:chon_duoi_bac4|chon_duoi_bac4_hop_nhat|chon_chuong_2_so)(?:$|_)/;
const RE_NOI_DUNG_THAM_CHIEU = /(?:xác\s+nhận\s+hàng\s+thuộc\s+(?:nhóm|nhánh|chương)|hàng\s+thuộc\s+(?:nhóm\s+4\s+số\s+nào|chương\s+2\s+số\s+nào|nhánh\s+nào\s+dưới\s+bậc\s+4)|có\s+thuộc\s+(?:nhóm|chương|phần)\s+[\dIVX]+(?:\.\d+)?\s+không)/iu;

const mang = (x) => (Array.isArray(x) ? x : []);
const boTd = (ma) => String(ma || '').replace(/:td\d+/g, '');

function cungNhanhMa(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || !sb) return false;
  if (sa === sb) return true;
  if ((sa.includes(':td') || sb.includes(':td')) && chu(`bieu:${sa}`) != null && chu(`bieu:${sb}`) != null) {
    return laConChauBieu(`bieu:${sa}`, `bieu:${sb}`) || laConChauBieu(`bieu:${sb}`, `bieu:${sa}`);
  }
  if (sa.includes(':td') && !sb.includes(':td')) return boTd(sa).startsWith(sb) && sb.length < boTd(sa).length;
  if (sb.includes(':td') && !sa.includes(':td')) return boTd(sb).startsWith(sa) && sa.length < boTd(sb).length;
  if (sa.includes(':td') && sb.includes(':td')) return laConChauBieu(`bieu:${sa}`, `bieu:${sb}`) || laConChauBieu(`bieu:${sb}`, `bieu:${sa}`);
  return sa.startsWith(sb) || sb.startsWith(sa);
}

/** Tách các dữ kiện đứng được (đã qua kiemBangChung và không mâu thuẫn) từ sổ ca. */
function rutDuKienHopLe(soCa) {
  const theoKhoa = new Map();
  for (const d of mang(soCa?.duKien)) {
    if (!d || !d.khoa || d.hopLe !== true || d.giaTri === 'KHONG_RO') continue;
    const kq = kiemBangChung(soCa, d);
    if (!kq.hopLe || kq.giaTri === 'KHONG_RO') continue;
    if (!theoKhoa.has(d.khoa)) theoKhoa.set(d.khoa, new Set());
    theoKhoa.get(d.khoa).add(String(kq.giaTri));
  }
  const hopLe = new Map();
  const mauThuan = new Set();
  for (const [k, s] of theoKhoa.entries()) {
    if (s.size > 1) mauThuan.add(k);
    else if (s.size === 1) hopLe.set(k, [...s][0]);
  }
  return { hopLe, mauThuan };
}

/** Tiền tố số chung dài nhất của danh sách mã biểu (bỏ :tdN). */
function tienToChung(dsMa) {
  const ds = mang(dsMa).map(boTd).filter(Boolean);
  if (!ds.length) return '';
  let p = ds[0];
  for (let i = 1; i < ds.length; i += 1) {
    while (p && !ds[i].startsWith(p)) p = p.slice(0, -1);
  }
  return p;
}

const DAI_TRUY_VAN_TOI_DA = 2000;
const DAI_MO_TA_TOI_DA = 4000;

/** Dựng đầu vào cho diBacPhanLoai từ sổ ca hiện tại. Lựa chọn lạ ngoài danh sách hợp lệ không được áp. */
function dungDauVaoBoDiBac(soCa, dauVaoBoSung = {}, diBacOpts = {}) {
  const vanBan = mang(soCa?.vanBanKhach);
  const tenHang = String(vanBan[0]?.chu || '').trim().slice(0, DAI_TRUY_VAN_TOI_DA);
  const moTaThem = vanBan
    .slice(1)
    .map((v) => String(v?.chu || '').trim())
    .filter((chu) => chu && !/^(?:không\s*rõ|khong\s*ro)$/iu.test(chu))
    .join(' ; ')
    .slice(0, DAI_MO_TA_TOI_DA);
  const { hopLe } = rutDuKienHopLe(soCa);
  const cauHoiCu = mang(soCa?.cauCoTheHoi);
  const chonCacNut = [];
  const duKienBoDiBac = { ...(dauVaoBoSung.duKien || {}) };
  let nhom4 = dauVaoBoSung.nhom4DauVao ? String(dauVaoBoSung.nhom4DauVao) : null;

  for (const buocVet of mang(soCa?.vet)) {
    const maVet = chuanMaBieu(buocVet?.chon);
    if (!maVet) continue;
    const maSo = boTd(maVet);
    if (maSo.length === 4 && !maVet.includes(':td')) {
      if (!nhom4) nhom4 = maSo;
    } else if (maSo.length > 4) {
      const nut = `bieu:${maVet}`;
      if (!chonCacNut.includes(nut)) chonCacNut.push(nut);
      if (!nhom4) nhom4 = maSo.slice(0, 4);
    }
  }

  for (const [khoa, giaTri] of hopLe.entries()) {
    const q = cauHoiCu.find((c) => c && c.khoa === khoa);
    const opt = q && mang(q.luaChon).length ? mang(q.luaChon).find((o) => String(o?.value) === giaTri) : null;
    if (q && mang(q.luaChon).length > 0 && !opt) continue;
    const nutHoiCauBieu = nutTuKhoaChonDuoi(khoa);
    if (!q && nutHoiCauBieu) {
      const maVal = chuanMaBieu(giaTri);
      const idVal = maVal ? `bieu:${maVal}` : String(giaTri).trim();
      if (!tapLuaChonCayBieuTaiNut(nutHoiCauBieu, diBacOpts?.gopBacCay).has(idVal)) continue;
    }

    duKienBoDiBac[khoa] = giaTri;
    let ma = chuanMaBieu(giaTri);
    if (!ma) {
      if (opt && mang(opt.giu).length === 1) {
        ma = chuanMaBieu(opt.giu[0]);
      } else if (opt && mang(opt.giu).length > 1) {
        const p = tienToChung(opt.giu);
        if (p.length >= 4) ma = p;
      }
    }
    if (!ma) continue;
    const maSo = boTd(ma);
    if (maSo.length === 4 && !ma.includes(':td')) {
      if (!nhom4) nhom4 = maSo;
    } else if (maSo.length > 4) {
      const nut = `bieu:${ma}`;
      if (!thongTinNutBieu(nut)) continue;
      if (!chonCacNut.includes(nut)) chonCacNut.push(nut);
      if (!nhom4) nhom4 = maSo.slice(0, 4);
    }
  }

  if (chonCacNut.length) {
    duKienBoDiBac.chonCacNut = [...new Set([...mang(duKienBoDiBac.chonCacNut), ...chonCacNut])];
    duKienBoDiBac.chonNut = chonCacNut[chonCacNut.length - 1];
  }

  return {
    ...dauVaoBoSung,
    tenHang,
    ...(moTaThem ? { moTa: moTaThem } : {}),
    ...(nhom4 ? { nhom4DauVao: nhom4 } : {}),
    ...(Object.keys(duKienBoDiBac).length ? { duKien: duKienBoDiBac } : {}),
  };
}

/** Chuẩn hoá danh sách căn cứ câu luật thành [{ idCau, nguyenVan }] có thật trong ghim-toa-do. */
function chuanHoaCanCuCau(rawCanCu, conSong = []) {
  const ra = [];
  const daCo = new Set();
  const them = (idCau, nguyenVan) => {
    const id = String(idCau || '').trim();
    if (!id || daCo.has(id)) return;
    const goc = chu(id);
    if (goc == null) return;
    daCo.add(id);
    ra.push({ idCau: id, nguyenVan: typeof nguyenVan === 'string' && nguyenVan.trim() ? nguyenVan : goc });
  };

  for (const c of mang(rawCanCu)) {
    if (typeof c === 'string') them(c);
    else if (c && typeof c === 'object') them(c.idCau || c.id, c.nguyenVan ?? c.trich ?? c.cau);
  }
  if (!ra.length) {
    for (const m of mang(conSong).slice(0, 4)) them(`bieu:${m}`);
  }
  return ra;
}

/** Suy giá trị và nhãn từ một mục luaChon của bộ đi bậc (có thể là object hoặc string). */
function chuanHoaLuaChon(opt) {
  if (opt && typeof opt === 'object') {
    const value = String(opt.value ?? opt.id ?? opt.labelVi ?? '').trim();
    const labelVi = String(opt.labelVi ?? opt.nhan ?? opt.chu ?? value).trim();
    return value ? { value, labelVi } : null;
  }
  if (typeof opt === 'string' && opt.trim()) {
    const s = opt.trim();
    const mMa = /^(\d{4,8})[:\s]/.exec(s) || /\((\d{4}\.\d{2}\.\d{2})\)/.exec(s);
    const ma = mMa ? mMa[1].replace(/\./g, '') : '';
    return { value: ma ? `bieu:${ma}` : s, labelVi: s };
  }
  return null;
}

/**
 * Suy mảng `giu[]` chính xác cho từng `luaChon` dựa trên tập `conSong` và cây biểu thuế,
 * phân loại `loaiCau` (`DU_KIEN` hoặc `THAM_CHIEU`) và gắn vai trò S5 hợp lệ.
 */
function suyGiuChoCauHoi(cau, conSong = []) {
  const goc = cau && typeof cau === 'object' ? cau : { noiDung: String(cau || '') };
  const khoa = String(goc.khoa || '').trim();
  const noiDung = String(goc.noiDung || goc.cauHoi || '').trim();
  const laThamChieu = RE_KHOA_THAM_CHIEU.test(khoa) || RE_NOI_DUNG_THAM_CHIEU.test(noiDung);
  const loaiCau = goc.loaiCau === 'THAM_CHIEU' || laThamChieu ? 'THAM_CHIEU' : 'DU_KIEN';

  const luaChonCoGiu = [];
  let luaChonPhuDinh = null;
  for (const rawOpt of mang(goc.luaChon)) {
    const chuan = chuanHoaLuaChon(rawOpt);
    if (!chuan) continue;
    if (rawOpt && rawOpt.phuDinhNhanh === true) {
      if (!luaChonPhuDinh) luaChonPhuDinh = { value: chuan.value, labelVi: chuan.labelVi, phuDinhNhanh: true, giu: [] };
      continue;
    }
    const maOpt = chuanMaBieu(chuan.value);
    let giu = [];
    if (Array.isArray(rawOpt?.giu) && rawOpt.giu.length) {
      giu = [...new Set(rawOpt.giu.map(String).filter((m) => conSong.some((s) => cungNhanhMa(m, s))))];
    } else if (maOpt) {
      giu = [...new Set(conSong.filter((s) => cungNhanhMa(s, maOpt)))];
      if (!giu.length && conSong.some((s) => cungNhanhMa(maOpt, s))) giu = [maOpt];
    }
    if (giu.length) luaChonCoGiu.push({ value: chuan.value, labelVi: chuan.labelVi, giu });
  }

  const pb = [...new Set(luaChonCoGiu.flatMap((o) => o.giu))];
  const tachDuoc = luaChonCoGiu.length >= 2
    && pb.length >= 2
    && pb.every((m) => conSong.some((s) => cungNhanhMa(m, s)))
    && pb.every((m) => luaChonCoGiu.some((o) => o.giu.includes(m)))
    && new Set(luaChonCoGiu.map((o) => [...o.giu].sort().join('|'))).size >= 2;

  const canCuCau = chuanHoaCanCuCau(goc.canCuCau, pb.length ? pb : conSong);
  const vai = (!VAI_TRO_HOP_LE.has(goc.vaiTroNguoiTraLoi) || !HINH_THUC_HOP_LE.has(goc.hinhThucThuThap))
    ? ganVaiTroCauHoi({ khoa, noiDung, luaChon: luaChonCoGiu, canCuCau }, {})
    : { vaiTroNguoiTraLoi: goc.vaiTroNguoiTraLoi, hinhThucThuThap: goc.hinhThucThuThap };
  const luaChonRa = luaChonPhuDinh ? [...luaChonCoGiu, luaChonPhuDinh] : luaChonCoGiu;

  return {
    khoa,
    loaiCau,
    noiDung,
    vaiTroNguoiTraLoi: vai.vaiTroNguoiTraLoi,
    hinhThucThuThap: vai.hinhThucThuThap,
    canCuCau,
    ...(tachDuoc ? { ungVienPhanBiet: pb, luaChon: luaChonRa } : {}),
  };
}

/** Suy tập ứng viên còn sống và bậc hiện tại từ kết quả diBacPhanLoai. */
function suyUngVien(kq) {
  if (!kq || typeof kq !== 'object') return { bac: 4, conSong: [], biLoai: [] };
  if (kq.trangThai === 'CHOT' && kq.maChot) {
    return { bac: 8, conSong: [String(kq.maChot)], biLoai: [] };
  }
  if (kq.trangThai === 'TACH_DONG' || kq.trangThai === 'CHUA_PHU_TU_DIEN') {
    return { bac: 4, conSong: [], biLoai: [] };
  }

  if (kq.nutHienTai) {
    if (Array.isArray(kq.ungVienConSong) && kq.ungVienConSong.length) {
      const conSong = [...new Set(kq.ungVienConSong.map((x) => chuanMaBieu(x)).filter(Boolean))];
      if (conSong.length) {
        const maxLen = Math.max(...conSong.map((m) => boTd(m).length), 4);
        const bac = maxLen >= 8 ? 8 : maxLen >= 5 ? 6 : 4;
        return { bac, conSong, biLoai: [] };
      }
    }
    const goi = goiBac({ nut: kq.nutHienTai, du: true });
    if (goi && !goi.loi && Array.isArray(goi.luaChon) && goi.luaChon.length) {
      const conSong = [...new Set(goi.luaChon.map((l) => chuanMaBieu(l.id)).filter(Boolean))];
      const maxLen = Math.max(...conSong.map((m) => boTd(m).length), 4);
      const bac = maxLen >= 8 ? 8 : maxLen >= 5 ? 6 : 4;
      return { bac, conSong, biLoai: [] };
    }
    const ma = chuanMaBieu(kq.nutHienTai);
    if (ma) {
      const len = boTd(ma).length;
      return { bac: len >= 8 ? 8 : len >= 5 ? 6 : 4, conSong: [ma], biLoai: [] };
    }
  }

  let conSong = mang(kq.ungVienConSong).map((x) => chuanMaBieu(x)).filter(Boolean);
  if (!conSong.length) {
    conSong = mang(kq.ketQuaPheu?.ungVien4So)
      .map((u) => chuanMaBieu(typeof u === 'string' ? u : u?.ma4 || u?.hs || u?.id))
      .filter((m) => m && boTd(m).length === 4);
  }
  if (!conSong.length) {
    const tuCau = new Set();
    for (const q of mang(kq.cauHoi)) {
      for (const o of mang(q?.luaChon)) {
        const m = chuanMaBieu(o?.value);
        if (m) tuCau.add(m);
      }
      for (const c of mang(q?.canCuCau)) {
        const m = chuanMaBieu(typeof c === 'string' ? c : c?.idCau || c?.id);
        if (m && boTd(m).length === 4) tuCau.add(m);
      }
    }
    conSong = [...tuCau];
  }
  const dedup = [...new Set(conSong)];
  const maxLen = dedup.length ? Math.max(...dedup.map((m) => boTd(m).length)) : 4;
  return { bac: maxLen >= 8 ? 8 : maxLen >= 5 ? 6 : 4, conSong: dedup, biLoai: [] };
}

/** Ghi các ứng viên bị loại từ tập sống của lượt trước nếu bị loại nhờ dữ kiện đứng được. */
function tinhBiLoai(soCaTruoc, conSongMoi, { hopLe }) {
  const cu = mang(soCaTruoc?.ungVien?.conSong).map(String);
  if (!cu.length || !conSongMoi.length || !hopLe.size) return [];
  const daTraLoi = [...hopLe.keys()];
  const cauTruoc = mang(soCaTruoc?.cauCoTheHoi).filter((c) => c && c.loaiCau === 'DU_KIEN' && daTraLoi.includes(c.khoa));
  if (!cauTruoc.length) return [];

  const biLoai = [];
  for (const maCu of cu) {
    if (conSongMoi.some((s) => cungNhanhMa(maCu, s))) continue;
    const cauLienQuan = cauTruoc.find((c) => mang(c.ungVienPhanBiet).some((m) => cungNhanhMa(m, maCu)));
    if (!cauLienQuan || !mang(cauLienQuan.canCuCau).length) continue;
    biLoai.push({
      ma: maCu,
      canCuCau: cauLienQuan.canCuCau.map((c) => ({ idCau: c.idCau, ...(c.nguyenVan ? { nguyenVan: c.nguyenVan } : {}) })),
      duKien: [cauLienQuan.khoa],
    });
  }
  return biLoai;
}

/**
 * Rút danh sách tiền lệ lệch mã còn sống trên biểu thuế hiện hành (khác nhánh với mã luật đã chứng minh).
 * Tái sử dụng chuanMaSong của lib/tien-le-thay-the.js cho mã 8 số cũ đã gộp/hết hiệu lực.
 */
function rutTienLeLechSong(kq, maLuat) {
  const dsGoc = mang(kq?.doiChieuTienLe?.tienLeKhac);
  if (!dsGoc.length) return { danhSach: [], maConSong: [] };
  const danhSach = [];
  const maConSong = [];
  const daCoDong = new Set();
  const daCoMa = new Set();
  for (const x of dsGoc) {
    if (!x || typeof x !== 'object') continue;
    const maGoc = String(x.ma || '').trim();
    if (!maGoc) continue;
    const daChuan = chuanMaSong(maGoc);
    const ma = String((daChuan && daChuan.maSong) || '').trim();
    if (!ma || chu(`bieu:${ma}`) == null || cungNhanhMa(ma, maLuat)) continue;
    const soTb = lamSachChu(x.soTb || '');
    const tenHang = lamSachChu(x.tenHang || '');
    const khoaDong = `${ma}|${soTb}|${tenHang}`;
    if (daCoDong.has(khoaDong)) continue;
    daCoDong.add(khoaDong);
    danhSach.push({
      ma,
      ...(maGoc !== ma ? { maGoc } : {}),
      ...(soTb ? { soTb } : {}),
      ...(tenHang ? { tenHang } : {}),
    });
    if (!daCoMa.has(ma)) {
      daCoMa.add(ma);
      maConSong.push(ma);
    }
  }
  return { danhSach, maConSong };
}

/**
 * Chuyển kết quả từ `diBacPhanLoai` sang sổ ca S7 (thuần, không sửa sổ ca đầu vào).
 * Khi `opts.tienLeLechThanhDieuKien` bật và ca chỉ bị hạ do tiền lệ lệch mã (vết 8 số đạt, không giả định,
 * không chặn bởi ma trận rủi ro S4), ghi `trangThaiBoDiBac = 'TIEN_LE_LECH_MA'` để S7 trả `CO_DIEU_KIEN`
 * nhiều dòng kèm mã luật và các mã tiền lệ lệch thay vì `CHUYEN_GIA / CHUA_DU_CAN_CU`.
 */
function chuyenKetQuaBoDiBacSangSoCa(soCa, kq, opts = {}) {
  const moi = JSON.parse(JSON.stringify(soCa));
  const { hopLe } = rutDuKienHopLe(moi);

  if (!kq || typeof kq !== 'object') {
    moi.loiDongCo = 'BO_DI_BAC_RONG';
    return moi;
  }

  delete moi.loiDongCo;
  delete moi.tienLeLech;
  const vetBieu = mang(kq.vet).filter((v) => v && v.bac !== 2 && /^bieu:/.test(String(v.chon || '')));
  let kv = null;
  if (vetBieu.length) {
    try { kv = kiemVet({ vet: vetBieu }); } catch { kv = null; }
  }
  const maxVetBac = kv && kv.dat === true ? Math.max(...vetBieu.map((b) => Number(b.bac) || 0)) : null;

  const chotThuc = kq.trangThai === 'CHOT'
    && kq.daChot === true
    && kq.hopDongKetQua?.status === 'RESOLVED_BY_TABLE'
    && kv?.dat === true
    && maxVetBac === 8
    && /^\d{8}$/.test(String(kq.maChot || ''));

  const maLuat = /^\d{8}$/.test(String(kq.maChot || '')) ? String(kq.maChot) : '';
  const chiHaViTienLe = Boolean(opts && opts.tienLeLechThanhDieuKien)
    && !chotThuc
    && kq.trangThai === 'CHOT'
    && kv?.dat === true
    && maxVetBac === 8
    && Boolean(maLuat)
    && vetBieu.length > 0
    && vetBieu[vetBieu.length - 1].chon === `bieu:${maLuat}`
    && mang(kq.giaDinh).length === 0
    && kq.ruiRoHaiQuan?.trangThaiKhuyenNghi !== 'CAN_SOAT_LAI_KHONG_TU_CHOT'
    && kq.doiChieuTienLe?.reviewNeeded === true;
  const tlSong = chiHaViTienLe ? rutTienLeLechSong(kq, maLuat) : null;
  const apTienLeLech = Boolean(tlSong && tlSong.maConSong.length > 0);

  if (apTienLeLech) {
    moi.trangThaiBoDiBac = 'TIEN_LE_LECH_MA';
    moi.tienLeLech = tlSong.danhSach;
  } else if (kq.trangThai === 'TACH_DONG' || kq.trangThai === 'CHUA_PHU_TU_DIEN' || kq.trangThai === 'CHUA_DU_CAN_CU') {
    moi.trangThaiBoDiBac = kq.trangThai;
  } else if (kq.trangThai === 'CHOT') {
    moi.trangThaiBoDiBac = chotThuc ? 'CHOT' : 'CHUA_DU_CAN_CU';
  } else {
    moi.trangThaiBoDiBac = 'DUNG_HOI';
  }

  const uv = chotThuc
    ? { bac: 8, conSong: [maLuat], biLoai: [] }
    : apTienLeLech
      ? { bac: 8, conSong: [maLuat, ...tlSong.maConSong], biLoai: [] }
      : suyUngVien(kq);
  uv.biLoai = tinhBiLoai(soCa, uv.conSong, { hopLe });

  moi.vet = vetBieu;
  moi.ungVien = uv;
  moi.cauCoTheHoi = moi.trangThaiBoDiBac === 'DUNG_HOI'
    ? mang(kq.cauHoi).map((c) => suyGiuChoCauHoi(c, uv.conSong))
    : [];
  moi.bacDaChungMinh = chotThuc ? 8 : (maxVetBac === 8 ? 6 : maxVetBac);

  return moi;
}

/**
 * Chạy một lượt hội thoại: gọi `diBacPhanLoai`, chuyển kết quả vào sổ ca và gọi `quyetLoiRa`.
 */
async function chayMotLuotHoiThoai(soCa, opts = {}) {
  const diBacOpts = {
    kemRuiRo: false,
    dungPheu7Kenh: true,
    ...(opts.diBacOpts || {}),
  };
  const dauVao = dungDauVaoBoDiBac(soCa, opts.dauVaoBoSung || {}, diBacOpts);

  let kq = null;
  let soCaMoi;
  try {
    kq = await diBacPhanLoai(dauVao, diBacOpts);
    soCaMoi = chuyenKetQuaBoDiBacSangSoCa(soCa, kq, { tienLeLechThanhDieuKien: Boolean(opts.tienLeLechThanhDieuKien) });
  } catch {
    soCaMoi = JSON.parse(JSON.stringify(soCa));
    soCaMoi.loiDongCo = 'ENGINE_ERROR';
  }

  const loiRa = quyetLoiRa(soCaMoi);
  return { soCa: soCaMoi, loiRa, ketQuaBoDiBac: kq };
}

module.exports = {
  cungNhanhMa,
  rutDuKienHopLe,
  dungDauVaoBoDiBac,
  suyGiuChoCauHoi,
  suyUngVien,
  chuyenKetQuaBoDiBacSangSoCa,
  chayMotLuotHoiThoai,
};
