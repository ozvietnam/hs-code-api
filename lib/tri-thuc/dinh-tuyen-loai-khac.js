// lib/tri-thuc/dinh-tuyen-loai-khac.js — Đơn vị S3 (ADR-0007, ADR-0013, ADR-0014):
// Bộ định tuyến hình hàng dương vào dòng "Loại khác" xuyên nút tiêu đề quốc gia :td*,
// đối chiếu bảng vai trò câu (data/luat-goc/vai-tro-cau.jsonl) và giữ chặt rào Chương 98 (#2748).
// Thuần tất định, 0 mô hình ngôn ngữ lớn (LLM), không mạng, không đọc dữ liệu khách hàng.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  tree,
  nodeOf,
  loaiKhacOf,
  tangCua,
  chaTang,
  conTang,
  isBareOther,
  isOther,
  stats,
} = require('../hs-tree');
const {
  isChapter98,
  userAskedForChapter98,
  filterChapter98,
  chapter98Warning,
} = require('../chapter98');
const { nap, chu, ghim } = require('./ghim-toa-do');
const {
  loaiTruRa,
  loaiTruNhom,
  chuGiaiDich,
  tapSoat,
} = require('./loai-tru');

const GOC = path.resolve(__dirname, '..', '..');
const TEP_BIEU_MAC_DINH = path.join(GOC, 'data', 'luat-goc', 'bieu.jsonl');
const TEP_VAI_TRO_MAC_DINH = path.join(GOC, 'data', 'luat-goc', 'vai-tro-cau.jsonl');

// Cờ triển khai dự kiến viết chữ thường theo hợp đồng S3 (mặc định TẮT, chưa nối đường khách).
const CO_TRIEN_KHAI = 'hs_dinh_tuyen_loai_khac';

const LOAI_TUYEN = Object.freeze({
  VE_DONG_CO_TEN: 'VE_DONG_CO_TEN',
  VE_LOAI_KHAC: 'VE_LOAI_KHAC',
  RE_NHANH_THEO_DU_KIEN: 'RE_NHANH_THEO_DU_KIEN',
});

const VAI_TRO_CAU_HOP_LE = Object.freeze(new Set([
  'LOAI_TRU_HAN',
  'BAO_GOM_TRU_NGOAI_LE',
  'DINH_NGHIA',
  'UU_TIEN',
  'DINH_LUONG_PHAM_VI_HEP',
]));

const ID_NUT_CHO_CHUONG_98 = 'chuong:98:cg:1:1';

const RE_VAN_CO_NHANH_RIENG_8481 =
  /(?:van giảm áp|van một chiều|van an toàn|van xả áp|van bi|van cổng|van cửa|van bướm|van săm|van lốp|van pha trộn|van trộn|van phao|van bình gas|van bình khí hóa lỏng|van lò hơi)/i;

const GIAI_DUONG_CACHE_MAX = 4096;

let CACHE_BIEU = null;
let CACHE_VAI_TRO = null;
let CACHE_THONG_KE_CAY = null;
let CACHE_GIAI_DUONG = null;

/** Nhân bản sâu mảng và đối tượng JSON phẳng để chống đột biến từ bên gọi. */
function saoChepSau(val) {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    const arr = new Array(val.length);
    for (let i = 0; i < val.length; i += 1) arr[i] = saoChepSau(val[i]);
    return arr;
  }
  const out = {};
  const keys = Object.keys(val);
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    out[k] = saoChepSau(val[k]);
  }
  return out;
}

/** Đọc số liệu thống kê cây HS có bộ đệm tự vô hiệu hóa khi cây hoặc lớp tầng thay đổi. */
function layThongKeCay() {
  const cayRef = tree();
  const tangRef = tangCua('848180');
  if (
    CACHE_THONG_KE_CAY &&
    CACHE_THONG_KE_CAY.cayRef === cayRef &&
    CACHE_THONG_KE_CAY.tangRef === tangRef
  ) {
    return CACHE_THONG_KE_CAY.thongKe;
  }
  const thongKe = Object.freeze({ ...stats() });
  CACHE_THONG_KE_CAY = { cayRef, tangRef, thongKe };
  return thongKe;
}

/** Nhân bản kết quả giaiDuongTieuDeQuocGia, giữ nguyên các Map trong tangNut trực tiếp từ tangCua. */
function saoChepKetQuaGiaiDuong(goc) {
  return {
    ma8: goc.ma8,
    nutLa: goc.nutLa,
    tenVi: goc.tenVi,
    duongDi: [...goc.duongDi],
    duongDiTang: [...goc.duongDiTang],
    coNutTieuDeQuocGia: goc.coNutTieuDeQuocGia,
    laLoaiKhac: goc.laLoaiKhac,
    laLoaiKhacTran: goc.laLoaiKhacTran,
    tangNut: tangCua(goc.ma8) || null,
    chaTangTrucTiep: goc.chaTangTrucTiep,
    tangAnhEm: [...goc.tangAnhEm],
    phanBuLoaiKhac: saoChepSau(goc.phanBuLoaiKhac),
    dongLoaiKhacCoDieuKien: [...goc.dongLoaiKhacCoDieuKien],
  };
}

/** Tính một lần các thông tin tĩnh (điều kiện tiên quyết và kiểm ghim vế) gắn trên kho vai-tro-cau. */
function layThongTinTinhVaiTro(kho, vt, duongDan) {
  if (!kho.tinhTheoVt) kho.tinhTheoVt = new Map();
  let tinh = kho.tinhTheoVt.get(vt);
  if (!tinh) {
    const tienQuyetHopLe = (vt.dieuKienTienQuyet || []).map((idTq) => ({
      idCau: idTq,
      tonTai: chu(idTq) !== null,
      vaiTro: traVaiTroCau(idTq, duongDan)[0]?.vaiTroCau || null,
    }));
    const tatCaVeGhimDung = [
      ...(vt.phamViVe?.veChinh || []),
      ...(vt.phamViVe?.veNgoaiLe || []),
      ...(vt.phamViVe?.veBiRangBuoc || []),
    ].every((v) => {
      const r = ghim(vt.idCau, v.trich);
      return r.ok && r.tu === v.tu && r.den === v.den;
    });
    tinh = { tienQuyetHopLe, tatCaVeGhimDung };
    kho.tinhTheoVt.set(vt, tinh);
  }
  return tinh;
}

/** Đầu nối rút-cắm (adapter): chỉ đọc đúng khóa chữ thường CO_TRIEN_KHAI, mặc định TẮT. */
function dangBatDinhTuyenLoaiKhac(env = process.env) {
  if (!env || typeof env !== 'object') return false;
  const giaTri = env[CO_TRIEN_KHAI];
  return giaTri === '1' || giaTri === 'true';
}

function docJsonl(duongDan) {
  if (!fs.existsSync(duongDan)) return [];
  return fs
    .readFileSync(duongDan, 'utf8')
    .split('\n')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => JSON.parse(d));
}

function napBieu() {
  if (CACHE_BIEU) return CACHE_BIEU;
  nap();
  const theoId = new Map();
  const conTheoCha = new Map();
  for (const dong of docJsonl(TEP_BIEU_MAC_DINH)) {
    if (!dong || typeof dong.id !== 'string') continue;
    theoId.set(dong.id, {
      id: dong.id,
      cha: dong.cha || null,
      nguyenVan: typeof dong.nguyenVan === 'string' ? dong.nguyenVan : '',
    });
    if (dong.cha) {
      let ds = conTheoCha.get(dong.cha);
      if (!ds) {
        ds = [];
        conTheoCha.set(dong.cha, ds);
      }
      ds.push(dong.id);
    }
  }
  CACHE_BIEU = { theoId, conTheoCha };
  return CACHE_BIEU;
}

/** Đọc và lưu đệm kho vai-tro-cau.jsonl (chỉ đọc từ data/luat-goc/). */
function docVaiTroCau(duongDan = TEP_VAI_TRO_MAC_DINH) {
  const tepChuan = path.resolve(duongDan);
  if (CACHE_VAI_TRO && CACHE_VAI_TRO.duongDan === tepChuan) return CACHE_VAI_TRO;
  const danhSach = docJsonl(tepChuan);
  const theoIdCau = new Map();
  const theoNut = new Map();
  for (const r of danhSach) {
    if (!r || typeof r.idCau !== 'string') continue;
    theoIdCau.set(r.idCau, r);
    const nut = r.nut || r.idCau.split('#')[0];
    let nhom = theoNut.get(nut);
    if (!nhom) {
      nhom = [];
      theoNut.set(nut, nhom);
    }
    nhom.push(r);
  }
  CACHE_VAI_TRO = { duongDan: tepChuan, danhSach, theoIdCau, theoNut };
  return CACHE_VAI_TRO;
}

function traVaiTroCau(idCauHoacNut, duongDan = TEP_VAI_TRO_MAC_DINH) {
  const kho = docVaiTroCau(duongDan);
  if (!idCauHoacNut) return [];
  if (kho.theoIdCau.has(idCauHoacNut)) return [kho.theoIdCau.get(idCauHoacNut)];
  const nut = String(idCauHoacNut).split('#')[0];
  return kho.theoNut.get(nut) || [];
}

/** Chuẩn hoá mã số HS từ "bieu:84818099" hoặc "8481.80.99" thành chuỗi chữ số. */
function chuanChuSo(ma) {
  return String(ma || '').replace(/^bieu:/, '').replace(/\D/g, '');
}

/** Chuẩn hoá đích về gốc "phan:<La Mã>" hoặc "chuong:<2 số>" cho loai-tru.js#chuGiaiDich(goc, nhom). */
function chuanGocDich(dich) {
  if (!dich) return null;
  const raw = String(dich).trim();
  if (/^(?:phan:[IVX]+|chuong:\d{2})$/.test(raw)) return raw;
  const so = chuanChuSo(raw);
  if (so.length >= 2) return `chuong:${so.slice(0, 2)}`;
  return null;
}

/** Loại bỏ mệnh đề ghi chú đối chứng sau dấu "; đối chứng" khi phân tích mặt hàng chính. */
function tachMenhDeHangChinh(moTa) {
  const s = String(moTa || '').normalize('NFC').trim();
  if (!s) return '';
  const idx = s.search(/;\s*đối chứng\b/i);
  return idx >= 0 ? s.slice(0, idx).trim() : s;
}

function chuanChuThuong(s) {
  return String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Rút giá trị đường kính trong (cm) từ mô tả hoặc dữ kiện. */
function docDuongKinhTrongCm(moTaChinh, duKien) {
  if (duKien && typeof duKien.duongKinhTrongCm === 'number' && Number.isFinite(duKien.duongKinhTrongCm)) {
    return duKien.duongKinhTrongCm;
  }
  const s = chuanChuThuong(moTaChinh);
  let m = /đường kính trong[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*(cm|mm)\b/i.exec(s);
  if (!m) m = /\bdn\s*(\d+(?:[.,]\d+)?)\b/i.exec(s);
  if (!m) return null;
  const val = Number.parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(val)) return null;
  if (!m[2]) return val / 10;
  return m[2].toLowerCase() === 'mm' ? val / 10 : val;
}

/** Rút khối lượng (kg) từ mô tả hoặc dữ kiện. */
function docKhoiLuongKg(moTaChinh, duKien) {
  if (duKien && typeof duKien.khoiLuongKg === 'number' && Number.isFinite(duKien.khoiLuongKg)) {
    return duKien.khoiLuongKg;
  }
  const s = chuanChuThuong(moTaChinh);
  const m = /(?:khối lượng|nặng|trọng lượng)[^0-9]{0,20}(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i.exec(s);
  if (!m) return null;
  const val = Number.parseFloat(m[1].replace(',', '.'));
  if (!Number.isFinite(val)) return null;
  return m[2].toLowerCase() === 'g' ? val / 1000 : val;
}

/** Sinh danh sách điều kiện phân tách phủ đủ 100 phần trăm anh em trong loaiKhacOf(ma8).truDayDu. */
function taoDieuKienPhanTachTuTruDayDu(tuyen, ghiChuDau = []) {
  const ds = [...ghiChuDau];
  const truDayDu = tuyen?.phanBuLoaiKhac?.truDayDu || [];
  const coDieuKienSet = new Set(tuyen?.dongLoaiKhacCoDieuKien || []);
  for (const maAe of truDayDu) {
    const tenAe = nodeOf(maAe)?.tenVi || chu(`bieu:${maAe}`) || '';
    const ganCo = coDieuKienSet.has(maAe) ? ' [TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN]' : '';
    ds.push(`Đã loại trừ anh em ${maAe}${tenAe ? ` (${tenAe})` : ''}${ganCo}`);
  }
  return ds;
}

/**
 * Giải đầy đủ đường đi từ nhóm 4 số xuống mã 8 số xuyên qua cả nút tiêu đề quốc gia `:td*`
 * của `data/luat-goc/bieu.jsonl` lẫn tầng không mã `~r*` của `lib/hs-tree.js`.
 */
function giaiDuongTieuDeQuocGia(ma8) {
  const so = chuanChuSo(ma8);
  if (!/^\d{8}$/.test(so)) return null;
  const bieuRef = napBieu();
  const { theoId } = bieuRef;
  const idLa = `bieu:${so}`;
  if (!theoId.has(idLa) || chu(idLa) === null) return null;

  const cayRef = tree();
  const tangRef = tangCua('848180');
  if (
    !CACHE_GIAI_DUONG ||
    CACHE_GIAI_DUONG.cayRef !== cayRef ||
    CACHE_GIAI_DUONG.tangRef !== tangRef ||
    CACHE_GIAI_DUONG.bieuRef !== bieuRef
  ) {
    CACHE_GIAI_DUONG = { cayRef, tangRef, bieuRef, map: new Map() };
  }
  if (CACHE_GIAI_DUONG.map.has(so)) {
    return saoChepKetQuaGiaiDuong(CACHE_GIAI_DUONG.map.get(so));
  }

  const duongDi = [];
  let cur = idLa;
  const daTham = new Set();
  for (let buoc = 0; cur && !daTham.has(cur) && buoc < 24; buoc += 1) {
    daTham.add(cur);
    if (chu(cur) !== null) duongDi.unshift(cur);
    if (/^bieu:\d{4}$/.test(cur)) break;
    cur = theoId.get(cur)?.cha || null;
  }

  const idNhom4 = `bieu:${so.slice(0, 4)}`;
  if (duongDi[0] !== idNhom4 && chu(idNhom4) !== null) {
    duongDi.unshift(idNhom4);
  }

  const nutCay = nodeOf(so);
  const duongDiTang = [];
  if (nutCay) {
    let curTang = so;
    const daThamTang = new Set();
    for (let buoc = 0; curTang && !daThamTang.has(curTang) && buoc < 24; buoc += 1) {
      daThamTang.add(curTang);
      const n = nodeOf(curTang);
      if (!n) break;
      if (n.cap === 6 || n.cap === 4 || n.cap === 2 || n.cap === 'PHAN') break;
      duongDiTang.unshift(curTang);
      curTang = chaTang(curTang);
    }
  }

  const phanBu = loaiKhacOf(so);
  const tenLa = nutCay?.tenVi || theoId.get(idLa)?.nguyenVan || '';
  const dongLoaiKhacCoDieuKien = [];
  if (phanBu && Array.isArray(phanBu.lyDoKhongDinhNghia)) {
    for (const ld of phanBu.lyDoKhongDinhNghia) {
      if (ld && ld.loai === 'TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN' && Array.isArray(ld.ma)) {
        for (const m of ld.ma) {
          if (!dongLoaiKhacCoDieuKien.includes(m)) dongLoaiKhacCoDieuKien.push(m);
        }
      }
    }
  }

  const chaTangTrucTiep = chaTang(so) || null;
  const banGoc = {
    ma8: so,
    nutLa: idLa,
    tenVi: tenLa,
    duongDi,
    duongDiTang,
    coNutTieuDeQuocGia: duongDi.some((n) => /:td\d+/.test(n)),
    laLoaiKhac: isOther(tenLa),
    laLoaiKhacTran: isBareOther(tenLa),
    tangNut: null,
    chaTangTrucTiep,
    tangAnhEm: nutCay ? conTang(chaTangTrucTiep || so.slice(0, 6)) : [],
    phanBuLoaiKhac: phanBu,
    dongLoaiKhacCoDieuKien,
  };
  if (CACHE_GIAI_DUONG.map.size >= GIAI_DUONG_CACHE_MAX) {
    CACHE_GIAI_DUONG.map.delete(CACHE_GIAI_DUONG.map.keys().next().value);
  }
  CACHE_GIAI_DUONG.map.set(so, banGoc);
  return saoChepKetQuaGiaiDuong(banGoc);
}

/**
 * Kiểm khung Chương 98 (#2748) qua `lib/chapter98.js` và kiểm trạng thái chờ nạp `chuong:98:cg:1:1`.
 */
function kiemKhungChuong98(ungVien, { query = '', hoiChuong98 = false } = {}) {
  nap();
  const ds = (Array.isArray(ungVien) ? ungVien : []).map((x) =>
    typeof x === 'string' ? { hs: chuanChuSo(x) } : x,
  );
  const chuDongHoi98 = hoiChuong98 === true || userAskedForChapter98(query);
  const ketQuaLoc = filterChapter98(ds, {
    query,
    include: hoiChuong98 === true,
    getHs: (it) => it.hs || it.hsCode || '',
  });
  const maChuong98GiuLai = ketQuaLoc.items
    .map((it) => it.hs || it.hsCode || '')
    .filter((hs) => isChapter98(hs));
  const canhBao = maChuong98GiuLai.length > 0 ? chapter98Warning(maChuong98GiuLai[0]) : null;
  const thongKe = layThongKeCay();
  return {
    items: ketQuaLoc.items,
    removed: ketQuaLoc.removed,
    reason: ketQuaLoc.reason,
    chuDongHoi98,
    canhBaoChuong98: canhBao,
    khungChuong98: {
      idNutChoNhan: ID_NUT_CHO_CHUONG_98,
      daCoChuGiai98: chu(ID_NUT_CHO_CHUONG_98) !== null,
      tongDongLoaiKhac: thongKe.loaiKhac,
      tongDongBieu: thongKe.la,
    },
  };
}

/**
 * Đánh giá vai trò câu cho một câu/nút luật gốc, bảo đảm tôn trọng phamViVe và dieuKienTienQuyet.
 */
function danhGiaVaiTroCau(idCauHoacNut, duKien = {}, duongDan = TEP_VAI_TRO_MAC_DINH) {
  nap();
  const kho = docVaiTroCau(duongDan);
  const ds = traVaiTroCau(idCauHoacNut, duongDan);
  return ds.map((vt) => {
    const tinh = layThongTinTinhVaiTro(kho, vt, duongDan);

    let ketLuan = 'AP_DUNG_THEO_VE';
    if (vt.vaiTroCau === 'BAO_GOM_TRU_NGOAI_LE') {
      ketLuan = duKien.laNgoaiLe === true ? 'LOAI_RIENG_VE_NGOAI_LE' : 'BAO_GOM_NHOM_GOC_CHAN_LOAI_TOAN_PHAN';
    } else if (vt.vaiTroCau === 'DINH_LUONG_PHAM_VI_HEP') {
      ketLuan = duKien.laVeBiRangBuoc === true ? 'AP_NGUONG_CHO_VE_BI_RANG_BUOC' : 'CHAN_TRAN_NGUONG_SANG_VE_CHINH';
    } else if (vt.vaiTroCau === 'LOAI_TRU_HAN') {
      if (duKien.thoaDieuKienHanDinh === true) ketLuan = 'LOAI_SANG_DICH_DA_DU_DIEU_KIEN';
      else if (duKien.thoaDieuKienHanDinh === false) ketLuan = 'KHONG_LOAI_GIU_NHOM_GOC';
      else ketLuan = 'CAN_HOI_DIEU_KIEN_HAN_DINH';
    } else if (vt.vaiTroCau === 'UU_TIEN') {
      if (duKien.thoaTienQuyet === true) ketLuan = 'KICH_HOAT_UU_TIEN';
      else if (duKien.thoaTienQuyet === false) ketLuan = 'KHONG_KICH_HOAT_UU_TIEN';
      else ketLuan = 'CAN_KIEM_DIEU_KIEN_TIEN_QUYET';
    }

    return {
      idCau: vt.idCau,
      nut: vt.nut,
      vaiTroCau: vt.vaiTroCau,
      chanApDungToanCau: Boolean(vt.phamViVe?.chanApDungToanCau),
      dieuKienTienQuyet: tinh.tienQuyetHopLe.map((x) => ({ ...x })),
      tatCaVeGhimDung: tinh.tatCaVeGhimDung,
      ketLuan,
    };
  });
}

/**
 * Đối chiếu các cạnh loại trừ quanh nhóm 4 số (`lib/tri-thuc/loai-tru.js`) với `vai-tro-cau.jsonl`
 * để chặn gán nhầm câu `BAO_GOM_TRU_NGOAI_LE` thành loại trừ toàn phần.
 */
function kiemChongLoaiTruNhom(nhom4, { dich = null, duKien = {} } = {}) {
  const ma4 = chuanChuSo(nhom4).slice(0, 4);
  if (!/^\d{4}$/.test(ma4)) {
    return {
      nhom4: null,
      canhLoaiRa: [],
      nutLoaiNhom: [],
      boChongLoaiOan: [],
      chuGiaiLienQuan: null,
      soTapSoat: 0,
    };
  }
  const canhLoaiRa = loaiTruRa(ma4);
  const nutLoaiNhom = loaiTruNhom(ma4);
  const tap = tapSoat(ma4);
  // loai-tru.js#chuGiaiDich(goc, nhom): tham số 1 là gốc đích ('chuong:XX' / 'phan:XVI'), tham số 2 là mã nhóm 4 số
  const gocDich = chuanGocDich(dich);
  const chuGiaiLienQuan = gocDich ? chuGiaiDich(gocDich, ma4) : null;

  const boChongLoaiOan = [];
  for (const nut of nutLoaiNhom) {
    const danhGia = danhGiaVaiTroCau(nut, duKien);
    for (const dg of danhGia) {
      if (dg.vaiTroCau === 'BAO_GOM_TRU_NGOAI_LE' || dg.vaiTroCau === 'LOAI_TRU_HAN') {
        boChongLoaiOan.push(dg);
      }
    }
  }
  for (const idTap of tap) {
    const danhGia = danhGiaVaiTroCau(idTap, duKien);
    for (const dg of danhGia) {
      if (!boChongLoaiOan.some((x) => x.idCau === dg.idCau)) boChongLoaiOan.push(dg);
    }
  }

  return {
    nhom4: ma4,
    canhLoaiRa,
    nutLoaiNhom,
    boChongLoaiOan,
    chuGiaiLienQuan,
    soTapSoat: tap.size,
  };
}

/** Định tuyến riêng nhánh 84.81.20 / 84.81.80 (có :td6 -> :td6:td6, 84818097 điều kiện phụ, ưu tiên chuong:84:cgpn:3). */
function dinhTuyenNhom8481({ moTaChinh, moTaGoc, duKien, hoiChuong98 }) {
  const s = chuanChuThuong(moTaChinh);
  const duongKinhCm = docDuongKinhTrongCm(moTaChinh, duKien);
  const khoiLuongKg = docKhoiLuongKg(moTaChinh, duKien);

  const laTruyenDongThuyLucKhiNen =
    duKien.truyenDongThuyLucKhiNen === true ||
    /(?:truyền động\s+(?:dầu\s+)?thủy lực|truyền động\s+khí nén|hệ\s+thủy lực\s+truyền động|hydraulic\s+transmission|pneumatic\s+transmission)/i.test(s);
  const laDongMoLuuChatThuong =
    duKien.truyenDongThuyLucKhiNen === false ||
    /(?:đóng mở\s+(?:đường\s+)?ống\s+nước|lưu chất\s+thông thường|ống nước\s+thông thường|vòi nước|cấp nước|tưới tiêu|điều chỉnh dòng chảy\s+đóng mở)/i.test(s);

  const coVatLieuDong =
    duKien.vatLieu === 'dong' ||
    duKien.vatLieu === 'hop_kim_dong' ||
    /(?:bằng\s+(?:đồng|hợp kim đồng)|thân\s+(?:đồng|hợp kim đồng)|vòi nước\s+(?:bằng\s+)?đồng)/i.test(s);
  const coVatLieuNhua =
    duKien.vatLieu === 'nhua' ||
    duKien.vatLieu === 'plastic' ||
    /(?:nhựa|plastic|pvc|upvc|hdpe)/i.test(s);
  const coVatLieuInoxNiken =
    duKien.vatLieu === 'thep_khong_gi' ||
    duKien.vatLieu === 'niken' ||
    /(?:thép không gỉ|inox|niken|đã được xử lý bề mặt)/i.test(s);
  const coVatLieuSatThepKhac =
    duKien.vatLieu === 'sat' ||
    duKien.vatLieu === 'thep' ||
    duKien.vatLieu === 'gang' ||
    /(?:bằng sắt|gang|thép cacbon|nhôm)/i.test(s);
  const daBietVatLieu =
    Boolean(duKien.vatLieu) || coVatLieuDong || coVatLieuNhua || coVatLieuInoxNiken || coVatLieuSatThepKhac;

  const laDieuKhienTay =
    duKien.coCheDieuKhien === 'tay' ||
    /(?:điều khiển bằng tay|van tay|vặn tay|tay gạt|tay quay)/i.test(s);
  const laDieuKhienDienTu =
    duKien.coCheDieuKhien === 'dien_tu' ||
    /(?:van điện từ|sôlênôit|solenoid|điện áp\s*\d+\s*v|động cơ điện)/i.test(s);
  const daBietCoCheDieuKhien = Boolean(duKien.coCheDieuKhien) || laDieuKhienTay || laDieuKhienDienTu;
  const laVoiNuoc = duKien.laVoiNuoc === true || /(?:^|\s)vòi nước\b/i.test(s);

  const thoaTienQuyet848120 = laTruyenDongThuyLucKhiNen ? true : laDongMoLuuChatThuong ? false : null;
  const vaiTro8481 = [
    ...danhGiaVaiTroCau('chuong:84:cgpn:3#1', { thoaTienQuyet: thoaTienQuyet848120 }),
    ...danhGiaVaiTroCau('chuong:84:cgpn:3#3', { thoaTienQuyet: thoaTienQuyet848120 }),
  ];

  // 1. Nhánh ưu tiên 8481.20: chỉ kích hoạt khi thỏa định nghĩa chuong:84:cgpn:3#1, VÀ vẫn phải loại trừ anh em 8481201 + 84812020
  if (laTruyenDongThuyLucKhiNen) {
    const laVanCongTay5Den40 =
      laDieuKhienTay && /van cổng/i.test(s) && duongKinhCm !== null && duongKinhCm > 5 && duongKinhCm <= 40;
    if (laVanCongTay5Den40) {
      if (coVatLieuInoxNiken || coVatLieuSatThepKhac) {
        const tuyen = giaiDuongTieuDeQuocGia('84812011');
        const loc98 = kiemKhungChuong98(['84812011'], { query: moTaGoc, hoiChuong98 });
        return {
          loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
          maDich: '84812011',
          duongDi: tuyen.duongDi,
          duongDiTang: tuyen.duongDiTang,
          dieuKienPhanTach: [
            'Thỏa chuong:84:cgpn:3#1 và khớp bieu:84812011 (van cổng điều khiển bằng tay 5-40 cm bằng sắt hoặc thép).',
          ],
          duKienConThieu: [],
          vaiTroCauApDung: vaiTro8481,
          canhBaoChuong98: loc98.canhBaoChuong98,
          doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
        };
      }
      return {
        loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
        maDich: null,
        duongDi: ['bieu:8481', 'bieu:848120', 'bieu:8481201'],
        duongDiTang: ['8481201'],
        dieuKienPhanTach: ['Cần xác định chất liệu (sắt/thép vào 84812011 hay chất liệu khác vào 84812019).'],
        duKienConThieu: ['vat_lieu_than_van_8481201'],
        vaiTroCauApDung: vaiTro8481,
        canhBaoChuong98: null,
        doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
      };
    }

    const khop84812020 =
      (coVatLieuDong && duongKinhCm !== null && duongKinhCm <= 2.5) ||
      (coVatLieuNhua && duongKinhCm !== null && duongKinhCm >= 1 && duongKinhCm <= 2.5);
    if (khop84812020) {
      const tuyen = giaiDuongTieuDeQuocGia('84812020');
      const loc98 = kiemKhungChuong98(['84812020'], { query: moTaGoc, hoiChuong98 });
      return {
        loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
        maDich: '84812020',
        duongDi: tuyen.duongDi,
        duongDiTang: tuyen.duongDiTang,
        dieuKienPhanTach: [
          'Thỏa chuong:84:cgpn:3#1 và khớp trực tiếp bieu:84812020 (đồng/hợp kim đồng <= 2,5 cm hoặc plastic 1-2,5 cm).',
        ],
        duKienConThieu: [],
        vaiTroCauApDung: vaiTro8481,
        canhBaoChuong98: loc98.canhBaoChuong98,
        doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
      };
    }

    const daLoai8481201 =
      duKien.daLoaiTruAnhEm === true ||
      laDieuKhienDienTu ||
      (!laDieuKhienTay && daBietCoCheDieuKhien) ||
      (duongKinhCm !== null && (duongKinhCm <= 5 || duongKinhCm > 40));
    const daLoai84812020 =
      duKien.daLoaiTruAnhEm === true ||
      (daBietVatLieu && !coVatLieuDong && !coVatLieuNhua) ||
      (coVatLieuDong && duongKinhCm !== null && duongKinhCm > 2.5) ||
      (coVatLieuNhua && duongKinhCm !== null && (duongKinhCm < 1 || duongKinhCm > 2.5));

    if (!daLoai8481201 || !daLoai84812020) {
      const thieu20 = [];
      if (!daBietVatLieu) thieu20.push('vat_lieu_than_van_848120');
      if (duongKinhCm === null) thieu20.push('duong_kinh_trong_cua_nap_848120');
      if (!daBietCoCheDieuKhien) thieu20.push('co_che_dieu_khien_van_cong_tay_8481201');
      if (thieu20.length === 0) thieu20.push('xac_nhan_loai_tru_8481201_va_84812020');
      return {
        loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
        maDich: null,
        duongDi: ['bieu:8481', 'bieu:848120'],
        duongDiTang: [],
        dieuKienPhanTach: [
          'Đã kích hoạt ưu tiên phân nhóm 8481.20 (chuong:84:cgpn:3#1, #3) nhưng thiếu thông số vật liệu/đường kính trong để loại trừ bieu:8481201 và bieu:84812020 trước khi vào 84812090.',
        ],
        duKienConThieu: thieu20,
        vaiTroCauApDung: vaiTro8481,
        canhBaoChuong98: null,
        doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
      };
    }

    const tuyen2090 = giaiDuongTieuDeQuocGia('84812090');
    const loc98 = kiemKhungChuong98(['84812090'], { query: moTaGoc, hoiChuong98 });
    return {
      loaiTuyen: LOAI_TUYEN.VE_LOAI_KHAC,
      maDich: '84812090',
      duongDi: tuyen2090.duongDi,
      duongDiTang: tuyen2090.duongDiTang,
      dieuKienPhanTach: taoDieuKienPhanTachTuTruDayDu(tuyen2090, [
        'Thỏa định nghĩa van truyền động thủy lực hoặc khí nén tại chuong:84:cgpn:3#1 nên kích hoạt ưu tiên chuong:84:cgpn:3#3 sang 8481.20.',
      ]),
      duKienConThieu: [],
      vaiTroCauApDung: vaiTro8481,
      canhBaoChuong98: loc98.canhBaoChuong98,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
    };
  }

  // 2. Chặn rơi nhầm các loại van có phân nhóm hoặc nhánh anh em chuyên biệt riêng trong 84.81 / 8481.80
  if (RE_VAN_CO_NHANH_RIENG_8481.test(s) && duKien.daLoaiTruCacLoaiVanChuyenBiet !== true) {
    const matchLoai = RE_VAN_CO_NHANH_RIENG_8481.exec(s)[0];
    return {
      loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
      maDich: null,
      duongDi: ['bieu:8481'],
      duongDiTang: [],
      dieuKienPhanTach: [
        `Mô tả nêu "${matchLoai}" thuộc phân nhóm hoặc nhánh anh em chuyên biệt trong nhóm 84.81 (8481.10/30/40 hoặc nhánh có tên dưới 8481.80), cấm rơi mù vào 84818099.`,
      ],
      duKienConThieu: ['xac_nhan_nhanh_van_chuyen_biet_trong_8481'],
      vaiTroCauApDung: vaiTro8481,
      canhBaoChuong98: null,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
    };
  }

  // 3. Trường hợp dòng có tên 84818098: vòi nước bằng đồng hoặc hợp kim đồng, đường kính trong <= 2,5 cm
  if (laVoiNuoc && coVatLieuDong && duongKinhCm !== null && duongKinhCm <= 2.5 && !laDieuKhienDienTu) {
    const tuyen = giaiDuongTieuDeQuocGia('84818098');
    const loc98 = kiemKhungChuong98(['84818098'], { query: moTaGoc, hoiChuong98 });
    return {
      loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
      maDich: '84818098',
      duongDi: tuyen.duongDi,
      duongDiTang: tuyen.duongDiTang,
      dieuKienPhanTach: [
        'Khớp trực tiếp bieu:84818098: vòi nước bằng đồng hoặc hợp kim đồng có đường kính trong từ 2,5 cm trở xuống.',
      ],
      duKienConThieu: [],
      vaiTroCauApDung: vaiTro8481,
      canhBaoChuong98: loc98.canhBaoChuong98,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
    };
  }

  // 4. Trường hợp dòng "Loại khác, ..." có điều kiện phụ 84818097
  if (laDieuKhienTay && coVatLieuInoxNiken && khoiLuongKg !== null && khoiLuongKg < 3) {
    const tuyen = giaiDuongTieuDeQuocGia('84818097');
    const loc98 = kiemKhungChuong98(['84818097'], { query: moTaGoc, hoiChuong98 });
    return {
      loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
      maDich: '84818097',
      duongDi: tuyen.duongDi,
      duongDiTang: tuyen.duongDiTang,
      dieuKienPhanTach: [
        'Khớp điều kiện phụ bieu:84818097: điều khiển bằng tay, khối lượng dưới 3 kg, đã xử lý bề mặt hoặc làm bằng thép không gỉ / niken.',
      ],
      duKienConThieu: [],
      vaiTroCauApDung: vaiTro8481,
      canhBaoChuong98: loc98.canhBaoChuong98,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
    };
  }

  // 5. Kiểm đủ dữ kiện phân tách trước khi cho phép về 84818099 (bắt buộc loại cả 8481.20, 84818097, 84818098!)
  const thieu = [];
  if (!laDongMoLuuChatThuong) {
    thieu.push('van_dung_cho_truyen_dong_thuy_luc_khi_nen_hay_dong_mo_luu_chat_thuong');
  }
  if (!daBietVatLieu) {
    thieu.push('vat_lieu_than_van');
  }
  const canKiem84818097 =
    (!daBietCoCheDieuKhien && (coVatLieuInoxNiken || !daBietVatLieu)) ||
    (laDieuKhienTay && (coVatLieuInoxNiken || !daBietVatLieu) && khoiLuongKg === null);
  const canKiem84818098 =
    (coVatLieuDong && duongKinhCm === null) ||
    (!daBietVatLieu && duongKinhCm === null);
  if (canKiem84818097 || canKiem84818098) {
    thieu.push('duong_kinh_trong_cua_nap_va_khoi_luong_neu_dieu_khien_tay');
  }
  if (!daBietCoCheDieuKhien && coVatLieuInoxNiken) {
    thieu.push('co_che_dieu_khien_tay_hay_dien_tu_de_loai_84818097');
  }

  if (thieu.length > 0) {
    return {
      loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
      maDich: null,
      duongDi: ['bieu:8481'],
      duongDiTang: [],
      dieuKienPhanTach: [
        'Chưa đủ dữ kiện loại trừ phân nhóm ưu tiên 8481.20 (chuong:84:cgpn:3#1), dòng có điều kiện phụ 84818097 (TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN) và dòng có tên 84818098.',
      ],
      duKienConThieu: thieu,
      vaiTroCauApDung: vaiTro8481,
      canhBaoChuong98: null,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
    };
  }

  // Đã loại trừ sạch 8481.20, các dòng chuyên biệt, 84818097 và 84818098 -> về 84818099 xuyên :td6 -> :td6:td6
  const tuyen99 = giaiDuongTieuDeQuocGia('84818099');
  const loc98 = kiemKhungChuong98(['84818099'], { query: moTaGoc, hoiChuong98 });
  return {
    loaiTuyen: LOAI_TUYEN.VE_LOAI_KHAC,
    maDich: '84818099',
    duongDi: tuyen99.duongDi,
    duongDiTang: tuyen99.duongDiTang,
    dieuKienPhanTach: taoDieuKienPhanTachTuTruDayDu(tuyen99, [
      'Không phải van chuyên dụng truyền động thủy lực hoặc khí nén nên chặn ưu tiên 8481.20 (chuong:84:cgpn:3#1, #3).',
      'Không phải van điều khiển bằng tay khối lượng dưới 3 kg bằng thép không gỉ hoặc niken nên loại bieu:84818097 (TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN).',
      'Không phải vòi nước bằng đồng hoặc hợp kim đồng có đường kính trong từ 2,5 cm trở xuống nên loại bieu:84818098.',
    ]),
    duKienConThieu: [],
    vaiTroCauApDung: vaiTro8481,
    canhBaoChuong98: loc98.canhBaoChuong98,
    dongLoaiKhacCoDieuKienDaTru: tuyen99.dongLoaiKhacCoDieuKien,
    doiChieuLoaiTru: kiemChongLoaiTruNhom('8481'),
  };
}

/** Định tuyến riêng nhánh bộ phận của quạt 8414.90.2x (nhom:8414:ct:14). */
function dinhTuyenNhom8414BoPhanQuat({ moTaChinh, moTaGoc, duKien, hoiChuong98 }) {
  const s = chuanChuThuong(moTaChinh);
  const thuocNhomGiaDung =
    duKien.thuocNhom8415_8418_8509_8516 === true ||
    /(?:điều hòa|84\.?15|tủ lạnh|84\.?18|85\.?09|85\.?16)/i.test(s);
  const cuaMayThoiKhi =
    duKien.cuaMayThoiKhi === true ||
    /máy thổi khí/i.test(s);
  const daLoaiTruAnhEm8414902 =
    duKien.daLoaiTruAnhEm === true ||
    (duKien.thuocNhom8415_8418_8509_8516 === false && duKien.cuaMayThoiKhi === false) ||
    /(?:tháp giải nhiệt|quạt công nghiệp|quạt thông gió nhà xưởng)/i.test(s);

  if (thuocNhomGiaDung) {
    const tuyen = giaiDuongTieuDeQuocGia('84149021');
    const loc98 = kiemKhungChuong98(['84149021'], { query: moTaGoc, hoiChuong98 });
    return {
      loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
      maDich: '84149021',
      duongDi: tuyen.duongDi,
      duongDiTang: tuyen.duongDiTang,
      dieuKienPhanTach: ['Khớp trực tiếp bieu:84149021 (của hàng hóa thuộc nhóm 84.15, 84.18, 85.09 hoặc 85.16).'],
      duKienConThieu: [],
      vaiTroCauApDung: [],
      canhBaoChuong98: loc98.canhBaoChuong98,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8414'),
    };
  }
  if (cuaMayThoiKhi) {
    const tuyen = giaiDuongTieuDeQuocGia('84149022');
    const loc98 = kiemKhungChuong98(['84149022'], { query: moTaGoc, hoiChuong98 });
    return {
      loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
      maDich: '84149022',
      duongDi: tuyen.duongDi,
      duongDiTang: tuyen.duongDiTang,
      dieuKienPhanTach: ['Khớp trực tiếp bieu:84149022 (của máy thổi khí).'],
      duKienConThieu: [],
      vaiTroCauApDung: [],
      canhBaoChuong98: loc98.canhBaoChuong98,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8414'),
    };
  }
  if (!daLoaiTruAnhEm8414902) {
    return {
      loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
      maDich: null,
      duongDi: ['bieu:8414', 'bieu:841490', 'bieu:8414902'],
      duongDiTang: ['8414902'],
      dieuKienPhanTach: [
        'Cần xác định cánh quạt có dùng cho hàng hóa nhóm 84.15/84.18/85.09/85.16 (84149021) hoặc máy thổi khí (84149022) hay không.',
      ],
      duKienConThieu: [
        'quat_thuoc_nhom_8415_8418_8509_8516_hay_khong',
        'co_phai_bo_phan_may_thoi_khi_khong',
      ],
      vaiTroCauApDung: [],
      canhBaoChuong98: null,
      doiChieuLoaiTru: kiemChongLoaiTruNhom('8414'),
    };
  }

  const tuyen29 = giaiDuongTieuDeQuocGia('84149029');
  const loc98 = kiemKhungChuong98(['84149029'], { query: moTaGoc, hoiChuong98 });
  return {
    loaiTuyen: LOAI_TUYEN.VE_LOAI_KHAC,
    maDich: '84149029',
    duongDi: tuyen29.duongDi,
    duongDiTang: tuyen29.duongDiTang,
    dieuKienPhanTach: taoDieuKienPhanTachTuTruDayDu(tuyen29, [
      'Bộ phận của quạt (bieu:8414902), không thuộc nhóm 84.15/84.18/85.09/85.16 và không phải của máy thổi khí -> về bieu:84149029.',
    ]),
    duKienConThieu: [],
    vaiTroCauApDung: [],
    canhBaoChuong98: loc98.canhBaoChuong98,
    doiChieuLoaiTru: kiemChongLoaiTruNhom('8414'),
  };
}

/**
 * Hàm chính (đầu nối rút-cắm): định tuyến một ví dụ hàng dương hoặc mô tả hàng
 * về đúng 1 trong 3 loại tuyến (`VE_DONG_CO_TEN`, `VE_LOAI_KHAC`, `RE_NHANH_THEO_DU_KIEN`).
 */
function dinhTuyenDuong({
  idNguon = null,
  moTa = '',
  duKien = {},
  nutBatDau = null,
  hoiChuong98 = false,
} = {}) {
  nap();
  const dk = duKien && typeof duKien === 'object' ? duKien : {};
  const moTaGoc = String(moTa || '').normalize('NFC').trim();
  const moTaChinh = tachMenhDeHangChinh(moTaGoc);
  const s = chuanChuThuong(moTaChinh);

  // 1. Ca đối chứng Chương 98 (#2748): tôn trọng đúng userAskedForChapter98(query) || hoiChuong98 === true (hợp đồng §4.3)
  const laCaChuong98TomHum =
    String(idNguon || '').startsWith('bieu:98041500') ||
    String(nutBatDau || '').replace(/^bieu:/, '').startsWith('980415') ||
    /tôm hùm na uy|nephrops norvegicus/i.test(s);
  if (laCaChuong98TomHum) {
    const loc98 = kiemKhungChuong98(['98041500', '03061500'], {
      query: moTaGoc,
      hoiChuong98,
    });
    const chon98 = loc98.items.some((x) => x.hs === '98041500') && loc98.chuDongHoi98;
    const maChon = chon98 ? '98041500' : (loc98.items.find((x) => !isChapter98(x.hs))?.hs || loc98.items[0].hs);
    const tuyen = giaiDuongTieuDeQuocGia(maChon);
    return {
      loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
      maDich: maChon,
      duongDi: tuyen ? tuyen.duongDi : [`bieu:${maChon}`],
      duongDiTang: tuyen ? tuyen.duongDiTang : [maChon],
      dieuKienPhanTach: [
        chon98
          ? 'Người dùng chủ động hỏi Chương 98: giữ 98041500 kèm cảnh báo CHAPTER_98_SPECIAL_REGIME và nhắc mã chương thường 03061500.'
          : 'Mặc định filterChapter98 loại 98041500 khỏi kết quả phân loại thường, giữ mã chương thường 03061500.',
      ],
      duKienConThieu: [],
      vaiTroCauApDung: [],
      canhBaoChuong98: isChapter98(maChon) ? chapter98Warning(maChon) : null,
      khungChuong98: loc98.khungChuong98,
    };
  }

  // 2. Xác định ngữ cảnh nhánh chuyên sâu có kiểm phạm vi chặt (không nuốt mã 8 số thuộc phân nhóm khác!)
  const idNguonStr = String(idNguon || '');
  const maBatDau = chuanChuSo(nutBatDau);

  const laNguCanh8481ChuyenSau =
    (maBatDau === '' || maBatDau === '8481' || maBatDau.startsWith('848120') || maBatDau.startsWith('848180')) &&
    (
      idNguonStr.startsWith('nhom:8481') ||
      idNguonStr.startsWith('bieu:8481') ||
      idNguonStr.startsWith('chuong:84:cgpn:3') ||
      maBatDau === '8481' ||
      maBatDau.startsWith('848120') ||
      maBatDau.startsWith('848180') ||
      (!maBatDau && /(?:van điện từ|sôlênôit|solenoid|vòi nước|van điều khiển)/i.test(s))
    );
  if (laNguCanh8481ChuyenSau) {
    return dinhTuyenNhom8481({ moTaChinh, moTaGoc, duKien: dk, hoiChuong98 });
  }

  const laNguCanh8414BoPhanQuat =
    (maBatDau === '' || maBatDau === '8414' || maBatDau.startsWith('8414902')) &&
    (
      idNguonStr.startsWith('nhom:8414:ct:14') ||
      maBatDau.startsWith('8414902') ||
      (!maBatDau && /(?:cánh quạt|bộ cánh quạt|bộ phận của quạt)/i.test(s))
    );
  if (laNguCanh8414BoPhanQuat) {
    return dinhTuyenNhom8414BoPhanQuat({ moTaChinh, moTaGoc, duKien: dk, hoiChuong98 });
  }

  // 3. Định tuyến tổng quát theo cây biểu (`lib/hs-tree.js`) cho toàn bộ 11.871 dòng 8 số
  const cay = tree();
  const maDichSo = /^\d{8}$/.test(maBatDau) ? maBatDau : null;
  if (maDichSo && cay.nodes.has(maDichSo)) {
    const loc98 = kiemKhungChuong98([maDichSo], { query: moTaGoc, hoiChuong98 });

    // Chặn tuyệt đối rò rỉ Chương 98 khi người dùng KHÔNG chủ động hỏi Chương 98
    if (isChapter98(maDichSo) && !loc98.chuDongHoi98) {
      return {
        loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
        maDich: null,
        duongDi: [],
        duongDiTang: [],
        dieuKienPhanTach: [
          `Mã ${maDichSo} thuộc Chương 98 (mã ưu đãi riêng): không chốt làm đáp án phân loại thông thường khi người dùng chưa chủ động hỏi Chương 98; cần xác định mã tương ứng ở Chương 01-97.`,
        ],
        duKienConThieu: ['xac_nhan_ma_tuong_ung_chuong_01_97_hoac_chu_dong_hoi_chuong_98'],
        vaiTroCauApDung: idNguonStr ? danhGiaVaiTroCau(idNguonStr, dk) : [],
        canhBaoChuong98: chapter98Warning(maDichSo),
        khungChuong98: loc98.khungChuong98,
      };
    }

    const tuyen = giaiDuongTieuDeQuocGia(maDichSo);
    const vaiTro = idNguonStr ? danhGiaVaiTroCau(idNguonStr, dk) : [];
    const doiChieu = kiemChongLoaiTruNhom(maDichSo.slice(0, 4), { duKien: dk });
    const canhBao98 = isChapter98(maDichSo) ? chapter98Warning(maDichSo) : loc98.canhBaoChuong98;

    // Phân biệt rõ: (a) "Loại khác" trần (3.095 dòng) vs (b) "Loại khác, <điều kiện phụ>" (262 dòng) vs (c) dòng có tên
    if (tuyen && tuyen.laLoaiKhac) {
      const truDayDu = tuyen.phanBuLoaiKhac?.truDayDu || [];
      const laLoaiKhacCoDieuKienPhu = !tuyen.laLoaiKhacTran;
      const thieuChung = [];
      if (truDayDu.length > 0 && dk.daLoaiTruAnhEm !== true) {
        thieuChung.push('xac_nhan_loai_tru_cac_anh_em_co_ten_cung_cap');
      }
      if (laLoaiKhacCoDieuKienPhu && dk.thoaDieuKienPhu !== true) {
        thieuChung.push('xac_nhan_thoa_dieu_kien_phu_cua_dong_loai_khac');
      }

      if (thieuChung.length > 0) {
        return {
          loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
          maDich: null,
          duongDi: tuyen.duongDi.slice(0, -1),
          duongDiTang: tuyen.duongDiTang.slice(0, -1),
          dieuKienPhanTach: [
            ...(laLoaiKhacCoDieuKienPhu ? [`Cần xác minh điều kiện phụ của ${maDichSo}: ${tuyen.tenVi}`] : []),
            ...truDayDu.map((maAe) => `Cần chứng minh không thuộc anh em ${maAe}`),
          ],
          duKienConThieu: thieuChung,
          vaiTroCauApDung: vaiTro,
          canhBaoChuong98: canhBao98,
          khungChuong98: loc98.khungChuong98,
          doiChieuLoaiTru: doiChieu,
        };
      }

      if (laLoaiKhacCoDieuKienPhu) {
        return {
          loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
          maDich: maDichSo,
          duongDi: tuyen.duongDi,
          duongDiTang: tuyen.duongDiTang,
          dieuKienPhanTach: taoDieuKienPhanTachTuTruDayDu(tuyen, [
            `Đã xác nhận thỏa điều kiện phụ của dòng bieu:${maDichSo}: ${tuyen.tenVi}`,
          ]),
          duKienConThieu: [],
          vaiTroCauApDung: vaiTro,
          canhBaoChuong98: canhBao98,
          khungChuong98: loc98.khungChuong98,
          doiChieuLoaiTru: doiChieu,
        };
      }

      return {
        loaiTuyen: LOAI_TUYEN.VE_LOAI_KHAC,
        maDich: maDichSo,
        duongDi: tuyen.duongDi,
        duongDiTang: tuyen.duongDiTang,
        dieuKienPhanTach: taoDieuKienPhanTachTuTruDayDu(tuyen),
        duKienConThieu: [],
        vaiTroCauApDung: vaiTro,
        canhBaoChuong98: canhBao98,
        khungChuong98: loc98.khungChuong98,
        doiChieuLoaiTru: doiChieu,
      };
    }

    return {
      loaiTuyen: LOAI_TUYEN.VE_DONG_CO_TEN,
      maDich: maDichSo,
      duongDi: tuyen ? tuyen.duongDi : [`bieu:${maDichSo}`],
      duongDiTang: tuyen ? tuyen.duongDiTang : [maDichSo],
      dieuKienPhanTach: [`Khớp trực tiếp dòng có tên bieu:${maDichSo}.`],
      duKienConThieu: [],
      vaiTroCauApDung: vaiTro,
      canhBaoChuong98: canhBao98,
      khungChuong98: loc98.khungChuong98,
      doiChieuLoaiTru: doiChieu,
    };
  }

  // Nhánh chưa chốt được mã 8 số (mã cha 4/6 số hoặc mô tả chưa đủ dữ kiện) -> dừng hỏi, cấm chốt mù
  const nhom4 =
    maBatDau.length >= 4
      ? maBatDau.slice(0, 4)
      : (/^(?:nhom|bieu):(\d{4})/.exec(idNguonStr)?.[1] || null);
  const nutGoc = nhom4 ? `bieu:${nhom4}` : null;
  const dsCon = nhom4 ? conTang(maBatDau || nhom4) : [];
  const vaiTroNguon = idNguonStr ? danhGiaVaiTroCau(idNguonStr, dk) : [];
  return {
    loaiTuyen: LOAI_TUYEN.RE_NHANH_THEO_DU_KIEN,
    maDich: null,
    duongDi: nutGoc && chu(nutGoc) !== null ? [nutGoc] : [],
    duongDiTang: dsCon.length > 0 && maBatDau ? [maBatDau] : [],
    dieuKienPhanTach: dsCon.map((c) => `Phân nhánh đối chiếu con ${c}`),
    duKienConThieu: ['bo_sung_thong_so_ky_thuat_phan_tach_nhanh_con'],
    vaiTroCauApDung: vaiTroNguon,
    canhBaoChuong98: null,
    doiChieuLoaiTru: nhom4 ? kiemChongLoaiTruNhom(nhom4, { duKien: dk }) : null,
  };
}

module.exports = {
  CO_TRIEN_KHAI,
  LOAI_TUYEN,
  VAI_TRO_CAU_HOP_LE,
  ID_NUT_CHO_CHUONG_98,
  dangBatDinhTuyenLoaiKhac,
  docVaiTroCau,
  traVaiTroCau,
  danhGiaVaiTroCau,
  giaiDuongTieuDeQuocGia,
  kiemKhungChuong98,
  kiemChongLoaiTruNhom,
  dinhTuyenDuong,
};
