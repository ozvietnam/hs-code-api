// lib/tri-thuc/thu-nhan-ca-chot.js — Đơn vị S5 (docs/hop-dong/s5-hoi-dap-phan-vai-va-tich-san.md):
//   Cổng thu nhận ca đã soát tay từ ERP / chuyên viên XNK để đưa vào hàng chờ Ngủ đêm có kiểm chứng.
//   Chỉ trả đúng 2 trạng thái:
//     - CHO_VAO_NGU_DEM: đạt đủ (1) maHsChot 8 số có thật trong data/tax.json, (2) canCuCau khác rỗng
//       và mọi idCau ghim được nguyên văn trong data/luat-goc/, (3) vetKiemTra đạt kiemVet(vetKiemTra).dat === true,
//       đồng thời vượt qua kiemBatBienNguDem với 0 ghi đè kết luận M-82.
//     - TU_CHOI_THIEU_CAN_CU: từ chối thẳng nếu thiếu bất kỳ điều kiện nào, chống ô nhiễm nền từ mã tờ khai cũ.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chu, ghim, cheThongTin } = require('./ghim-toa-do');
const { kiemVet } = require('./kiem-vet');
const { chayNguDem, kiemBatBienNguDem, chuanHoaMucVao } = require('./ngu-dem');
const { chayLoChamNguocDaKenh } = require('./cham-nguoc-da-kenh');

const TEP_TAX = path.join(__dirname, '..', '..', 'data', 'tax.json');
let KHO_TAX = null;

function napTax(tepTax = TEP_TAX) {
  if (tepTax === TEP_TAX && KHO_TAX) return KHO_TAX;
  const duLieu = JSON.parse(fs.readFileSync(tepTax, 'utf8'));
  if (tepTax === TEP_TAX) KHO_TAX = duLieu;
  return duLieu;
}

function ngonCua(s) {
  if (/[\u3400-\u9fff]/u.test(s)) return 'zh';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/iu.test(s)) return 'vi';
  return 'en';
}

function tuChoi(maHsChot, lyDoTuChoi, chiTiet = {}) {
  return {
    trangThai: 'TU_CHOI_THIEU_CAN_CU',
    vaoHangChoNguDem: false,
    ghiDeTrucTiepKetLuanM82: false,
    soGhiDeKetLuan: 0,
    kiemVetDat: false,
    maHsChot: maHsChot || null,
    lyDoTuChoi,
    ...chiTiet,
  };
}

/**
 * Kiểm định một ca đã soát tay trước khi đưa vào hàng chờ Ngủ đêm (đồng bộ, tất định).
 */
function thuNhanCaDaSoat(caDaSoat = {}, { thuMucLuat, tepTax = TEP_TAX, ngay = new Date().toISOString().slice(0, 10) } = {}) {
  if (!caDaSoat || typeof caDaSoat !== 'object') {
    return tuChoi(null, ['DU_LIEU_KHONG_HOP_LE']);
  }

  const lyDoTuChoi = [];
  const tenGoc = String(caDaSoat.tenHang ?? caDaSoat.moTaHang ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const tenHang = cheThongTin(tenGoc);
  if (tenHang.length < 2) lyDoTuChoi.push('THIEU_TEN_HANG');

  // 1. Kiểm tra mã HS 8 số tồn tại trong data/tax.json
  const maHsChot = String(caDaSoat.maHsChot || '').replace(/\D/g, '');
  const tax = napTax(tepTax);
  if (!/^\d{8}$/.test(maHsChot) || !tax[maHsChot]) {
    lyDoTuChoi.push('MA_HS_KHONG_HOP_LE_TRONG_TAX');
  }

  // 2. Kiểm tra canCuCau khác rỗng và mọi idCau tồn tại + ghim nguyên văn trong data/luat-goc/
  const dsCanCu = Array.isArray(caDaSoat.canCuCau) ? caDaSoat.canCuCau : [];
  const toaDoGhim = [];
  const canCuDaGhim = [];

  if (dsCanCu.length === 0) {
    lyDoTuChoi.push('THIEU_CAN_CU_CAU');
  } else {
    for (const c of dsCanCu) {
      const idCau = String(c?.idCau || c?.id || '').trim();
      const trich = c?.trich ?? c?.cau;
      if (!idCau || chu(idCau, thuMucLuat) == null) {
        lyDoTuChoi.push(`ID_CAU_KHONG_TON_TAI:${idCau || 'rong'}`);
        continue;
      }
      const vanBan = trich !== undefined && trich !== null ? String(trich) : chu(idCau, thuMucLuat);
      const rGhim = ghim(idCau, vanBan, { thuMuc: thuMucLuat });
      if (!rGhim.ok) {
        lyDoTuChoi.push(`KHONG_GHIM_DUOC:${idCau}`);
        continue;
      }
      canCuDaGhim.push({ idCau, trich: rGhim.nguyenVan });
      toaDoGhim.push({ id: idCau, nut: rGhim.nut, tu: rGhim.tu, den: rGhim.den, cau: rGhim.nguyenVan });
    }
  }

  // 3. Kiểm tra vetKiemTra qua lib/tri-thuc/kiem-vet.js
  const vetKiemTra = caDaSoat.vetKiemTra;
  let kqVet = null;
  if (!vetKiemTra || !Array.isArray(vetKiemTra.vet) || vetKiemTra.vet.length === 0) {
    lyDoTuChoi.push('THIEU_VET_KIEM_TRA');
  } else {
    kqVet = kiemVet(vetKiemTra);
    if (!kqVet.dat || kqVet.sai !== 0) {
      lyDoTuChoi.push('KIEM_VET_KHONG_DAT');
    } else if (/^\d{8}$/.test(maHsChot)) {
      const buocCuoi = vetKiemTra.vet[vetKiemTra.vet.length - 1];
      if (String(buocCuoi?.chon || '').trim() !== `bieu:${maHsChot}`) {
        lyDoTuChoi.push('VET_KHONG_KHOP_MA_HS_CHOT');
      }
    }
  }

  if (lyDoTuChoi.length > 0) {
    return tuChoi(maHsChot, lyDoTuChoi, {
      ...(kqVet ? { chiTietKiemVet: kqVet } : {}),
    });
  }

  // 4. Dựng bản ghi lớp BO_TRO và chạy cổng bất biến kiemBatBienNguDem (0 ghi đè M-82)
  const mucChuan = chuanHoaMucVao({
    id: caDaSoat.id,
    tenHang,
    goiYChuyenGia: maHsChot,
  });

  const banBoSungDuKien = {
    idCauHoi: mucChuan ? mucChuan.id : String(caDaSoat.id || `ca-${Date.now()}`),
    thucTheId: `bieu:${maHsChot}`,
    tenKhacBoSung: {
      ten: tenHang,
      ngon: ngonCua(tenHang),
      lop: 'BO_TRO',
      nguon: `ngu-dem:${ngay}`,
      canCu: toaDoGhim[0].id,
    },
    maThamChieu: maHsChot,
    toaDoGhim,
  };

  const batBien = kiemBatBienNguDem({
    boSung: [banBoSungDuKien],
    thuMucLuat,
  });

  if (!batBien.hopLe || batBien.soGhiDeKetLuan !== 0) {
    return tuChoi(maHsChot, ['VI_PHAM_BAT_BIEN_NGU_DEM', ...(batBien.viPham || [])], {
      soGhiDeKetLuan: batBien.soGhiDeKetLuan,
    });
  }

  return {
    trangThai: 'CHO_VAO_NGU_DEM',
    vaoHangChoNguDem: true,
    ghiDeTrucTiepKetLuanM82: false,
    soGhiDeKetLuan: batBien.soGhiDeKetLuan,
    batBienNguDemHopLe: batBien.hopLe,
    lopBoSungNguDem: 'BO_TRO',
    kiemVetDat: true,
    maHsChot,
    tenHang,
    canCuCau: canCuDaGhim,
    mucHangCho: {
      id: banBoSungDuKien.idCauHoi,
      tenHang,
      goiYChuyenGia: maHsChot,
      vaiTroNguoiChot: caDaSoat.vaiTroNguoiChot || null,
    },
    banBoSungDuKien,
    // Đủ dữ liệu để đúc thẳng (ducUngVienTuDienChuanTuNguDem, tham số caDaSoat), không phải dò lại tên trong từ điển.
    mucDuc: {
      id: banBoSungDuKien.idCauHoi,
      tenHang,
      maHsChot,
      canCuCau: canCuDaGhim,
      vetKiemTra,
      vaiTroNguoiChot: caDaSoat.vaiTroNguoiChot || null,
      nguon: caDaSoat.nguon ? String(caDaSoat.nguon) : null,
      ...(caDaSoat.tenNgan ? { tenNgan: cheThongTin(String(caDaSoat.tenNgan)) } : {}),
      ...(Array.isArray(caDaSoat.duKien) ? { duKien: caDaSoat.duKien } : {}),
      ...(caDaSoat.duKienDayDu === true ? { duKienDayDu: true } : {}),
      ...(Number(caDaSoat.soNhomUngVien) > 0 ? { soNhomUngVien: Number(caDaSoat.soNhomUngVien) } : {}),
      ...(caDaSoat.laBoPhan === true ? { laBoPhan: true } : {}),
    },
    lyDoTuChoi: [],
  };
}

/**
 * Dựng ca đã soát từ một sổ ca hội thoại S7 (lib/tri-thuc/hoi-thoai.js) mà vết đã tới mã 8 số.
 * Người chốt là người (hoặc văn bản) xác nhận mã, KHÔNG phải máy: không có thì trả null.
 * Lời mô tả gốc là lời đầu của khách; mọi dữ kiện đứng được trong sổ ca đi kèm lời trích để bước đúc biết dữ kiện nào
 * lời gốc đã nói, dữ kiện nào chỉ có nhờ hỏi thêm.
 */
function dungCaTuSoCa(soCa, { maHsChot, vaiTroNguoiChot, nguon = null, id = null, tenNgan = null, laBoPhan = false } = {}) {
  const vet = (Array.isArray(soCa?.vet) ? soCa.vet : []).map((b) => ({ bac: b.bac, chon: b.chon, trich: (b.trich || []).map((t) => ({ id: t.id, cau: t.cau })) }));
  const ma = String(maHsChot || '').replace(/\D/g, '');
  const tenHang = String(soCa?.vanBanKhach?.[0]?.chu || '').trim();
  if (!vaiTroNguoiChot || !vet.length || !tenHang || String(vet[vet.length - 1].chon) !== `bieu:${ma}`) return null;
  const canCu = new Map();
  for (const t of vet.flatMap((b) => b.trich)) if (t.id && t.cau && !canCu.has(t.id)) canCu.set(t.id, t.cau);
  return {
    id: id || soCa.maLuot || undefined,
    tenHang,
    maHsChot: ma,
    canCuCau: [...canCu].map(([idCau, trich]) => ({ idCau, trich })),
    vetKiemTra: { vet },
    vaiTroNguoiChot,
    nguon,
    ...(tenNgan ? { tenNgan } : {}),
    ...(laBoPhan ? { laBoPhan: true } : {}),
    soNhomUngVien: Math.max(1, (soCa.ghepChuoi?.docDau || []).length),
    duKienDayDu: true,
    duKien: (Array.isArray(soCa.duKien) ? soCa.duKien : [])
      .filter((d) => d && d.hopLe === true && d.giaTri !== 'KHONG_RO')
      .map((d) => ({ khoa: d.khoa, giaTri: d.giaTri, ...(d.bangChung?.trich ? { trich: d.bangChung.trich } : {}) })),
  };
}

/**
 * Đưa danh sách ca đã soát đạt chuẩn qua chu trình Ngủ đêm ngoại tuyến (lib/tri-thuc/ngu-dem.js).
 */
async function chayNguDemChoCaDaSoat(dsCaDaSoat = [], tuyChon = {}) {
  const daNhan = [];
  const biTuChoi = [];
  for (const ca of Array.isArray(dsCaDaSoat) ? dsCaDaSoat : []) {
    const kq = thuNhanCaDaSoat(ca, tuyChon);
    if (kq.vaoHangChoNguDem) daNhan.push(kq);
    else biTuChoi.push({ id: ca?.id ?? null, ...kq });
  }
  const ketQuaNguDem = await chayNguDem({
    danhSach: daNhan.map((x) => x.mucHangCho),
    caDaSoat: daNhan.map((x) => x.mucDuc),
    ...tuyChon,
  });
  return { daNhan, biTuChoi, ketQuaNguDem };
}

/**
 * Đưa danh sách ca đã soát đạt chuẩn đi xuyên suốt cả hai luồng Ngủ đêm và Chấm ngược đa kênh.
 * Ca không đạt cổng S5 bị chặn vào biTuChoi và tuyệt đối không lọt xuống hai luồng dưới.
 */
async function tichSanCaDaSoatDaKenh(dsCaDaSoat = [], tuyChon = {}) {
  const danhSach = Array.isArray(dsCaDaSoat) ? dsCaDaSoat : [];
  const daNhan = [];
  const biTuChoi = [];
  const dsCaChamNguoc = [];

  for (const caGoc of danhSach) {
    const kq = thuNhanCaDaSoat(caGoc, tuyChon);
    if (!kq.vaoHangChoNguDem) {
      biTuChoi.push({ id: caGoc?.id ?? null, ...kq });
      continue;
    }
    daNhan.push(kq);
    dsCaChamNguoc.push({
      id: caGoc.id ?? kq.mucHangCho.id,
      tenHang: kq.tenHang,
      ...(caGoc.model ? { model: caGoc.model } : {}),
      maHsChot: kq.maHsChot,
      canCuCau: kq.canCuCau,
      vetKiemTra: caGoc.vetKiemTra,
      dongThuan: caGoc.dongThuan || 'KIEM_VET_DAT',
    });
  }

  const [ketQuaNguDem, ketQuaChamNguoc] = await Promise.all([
    chayNguDem({
      danhSach: daNhan.map((x) => x.mucHangCho),
      caDaSoat: daNhan.map((x) => x.mucDuc),
      ...tuyChon,
    }),
    chayLoChamNguocDaKenh(dsCaChamNguoc, tuyChon),
  ]);

  const batBienNguDem = ketQuaNguDem?.batBien;
  const batBienChamNguoc = ketQuaChamNguoc?.batBien;
  if (
    !batBienNguDem?.hopLe || batBienNguDem.soGhiDeKetLuan !== 0
    || !batBienChamNguoc?.hopLe || batBienChamNguoc.soGhiDeKetLuan !== 0
  ) {
    throw new Error(
      `VI_PHAM_BAT_BIEN_TICH_SAN: nguDem=${batBienNguDem?.soGhiDeKetLuan ?? 'null'}, chamNguoc=${batBienChamNguoc?.soGhiDeKetLuan ?? 'null'}`,
    );
  }

  return {
    daNhan,
    biTuChoi,
    ketQuaNguDem,
    ketQuaChamNguoc,
    tomTatTichSan: {
      tongCa: danhSach.length,
      soNhan: daNhan.length,
      soTuChoi: biTuChoi.length,
      soBoSungHuongA: ketQuaChamNguoc.boSungHuongA.length,
      soHangChoDoiChung: ketQuaChamNguoc.hangChoDoiChung.length,
      soChotBoSungNguDem: ketQuaNguDem.boSung.length,
      soGhiDeKetLuan: 0,
    },
  };
}

module.exports = {
  thuNhanCaDaSoat,
  dungCaTuSoCa,
  chayNguDemChoCaDaSoat,
  tichSanCaDaSoatDaKenh,
};
