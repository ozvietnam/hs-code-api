// lib/tri-thuc/hang-phuc-hop.js — Mô-đun S2: Phân rã 6 cấu trúc hàng phức hợp (ADR-0004).
//
// Xử lý thuần tất định 6 cấu trúc lô hàng:
//   DON_LE, BO_BAN_LE, TO_HOP_LIEN_HOP, DA_CHUC_NANG, THAO_ROI_DONG_BO, BO_PHAN_PHU_THUOC_MAY_CHU.
// Tái sử dụng:
//   - lib/tri-thuc/may-chu-bo-phan.js (Chú giải 2 Phần XVI & đệ quy máy chủ B6)
//   - lib/gir.js (phát toàn bộ nhãn Quy tắc tổng quát kèm basis và evidence)
//   - lib/tri-thuc/ghim-toa-do.js & lib/tri-thuc/kiem-vet.js (ghim và kiểm nguyên văn câu luật)
//   - lib/tri-thuc/goi-bac.js (nạp gói bậc tùy chọn)
//   - lib/data.js & lib/hs-tree.js (biểu thuế thật 8 số)
//
// Thuần tất định: 0 LLM, 0 mạng, 0 ghi data/, 0 cờ viết hoa lạ, 0 ký tự phần trăm.
'use strict';

const { taxData } = require('../data');
const hsTree = require('../hs-tree');
const { chu } = require('./ghim-toa-do');
const { kiemTrich } = require('./kiem-vet');
const { goiBac } = require('./goi-bac');
const {
  CO_TRIEN_KHAI,
  dangBatHangPhucHop,
  xacDinhMayChuBoPhan,
  gopTrichDanGhim,
  phatGirChuan,
  chiChuSo,
  chuanVanBan,
  docBoolean,
} = require('./may-chu-bo-phan');

const CAU_TRUC_LO_HANG = Object.freeze({
  DON_LE: 'DON_LE',
  BO_BAN_LE: 'BO_BAN_LE',
  TO_HOP_LIEN_HOP: 'TO_HOP_LIEN_HOP',
  DA_CHUC_NANG: 'DA_CHUC_NANG',
  THAO_ROI_DONG_BO: 'THAO_ROI_DONG_BO',
  BO_PHAN_PHU_THUOC_MAY_CHU: 'BO_PHAN_PHU_THUOC_MAY_CHU',
});

const CAM_QUY_TAC_3 = Object.freeze(['3a', '3b', '3c']);
const CAM_DON_LE = Object.freeze(['2a', '2b', '3a', '3b', '3c', '5']);

const VAI_TRO_BO_PHAN = new Set([
  'BO_PHAN_CHUYEN_DUNG',
  'BO_PHAN_DINH_DANH_RIENG',
  'BO_PHAN_CONG_DUNG_CHUNG',
]);

const VAI_TRO_TO_HOP = new Set([
  'CHUC_NANG_XAC_DINH',
  'BO_PHAN_LIEN_KET',
  'MAY_LIEN_HOP',
]);

/** Kiểm tra một mã 8 số có thật trong data/tax.json và không nằm trong camMa8. */
function hopLeMa8(ma8, camMa8 = []) {
  const so = chiChuSo(ma8);
  if (so.length !== 8 || !taxData[so]) return null;
  const tapCam = new Set((camMa8 || []).map(chiChuSo).filter(Boolean));
  return tapCam.has(so) ? null : so;
}

/** Rút nhóm 4 số hợp lệ từ chuỗi mã. */
function rutNhom4(ma) {
  const so = chiChuSo(ma);
  if (so.length < 4) return null;
  const n4 = so.slice(0, 4);
  return (hsTree.nodeOf(n4) || chu(`bieu:${n4}`)) ? n4 : null;
}

/** Lấy danh sách lá 8 số thật thuộc một nhóm/phân nhóm. */
function dsLaCuaMa(ma) {
  const so = chiChuSo(ma);
  if (so.length < 4) return [];
  return Object.keys(taxData).filter((k) => /^\d{8}$/.test(k) && k.startsWith(so)).sort();
}

/**
 * Phân loại tất định xuống cấp 6 và 8 số cho một thành phần / mặt hàng đã xác định nhóm 4 số.
 * Luôn kiểm tra tồn tại trên data/tax.json, thiếu dữ kiện phân nhánh -> trả trangThai DUNG_HOI.
 */
function giaiMaCap6Va8TheoNhom(nhom4, {
  ten = '',
  moTa = '',
  duKien = {},
  camMa8 = [],
} = {}) {
  const n4 = rutNhom4(nhom4);
  if (!n4) {
    return {
      trangThai: 'DUNG_HOI',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      cauHoi: null,
      trichThem: [],
    };
  }
  const vanBan = chuanVanBan(`${ten} ${moTa}`);

  // 1) Nhóm 3924: bộ đồ ăn, đồ gia dụng và đồ vệ sinh bằng plastic (bát sen nhựa ABS -> 3924.90.90)
  if (n4 === '3924') {
    const laDoAn = /\b(?:bat an|chen|dia|coc|ly|binh nuoc|hop com|do nha bep|bo do an)\b/.test(vanBan);
    if (!laDoAn && taxData['39249090']) {
      const laBoVeSinhDacBiet = /\b(?:bo de giuong benh|bo di tieu|mieng tao dang num vu|pheu vat sua|bo cau sua)\b/.test(vanBan);
      if (!laBoVeSinhDacBiet) {
        return {
          trangThai: 'CHOT',
          nhom4: '3924',
          phanNhom6: '392490',
          ma8: hopLeMa8('39249090', camMa8),
          ungVienMa8: ['39249090'],
          cauHoi: null,
          trichThem: ['bieu:39249090'],
        };
      }
    }
  }

  // 2) Nhóm 8481: vòi, van chia nước bằng kim loại -> 8481.80.99 (hoặc 8481.80 khi không thuộc van chuyên biệt)
  if (n4 === '8481') {
    if (/\b(?:van chia nuoc|voi sen|van nuoc|van khoa)\b/.test(vanBan) && taxData['84818099']) {
      return {
        trangThai: 'CHOT',
        nhom4: '8481',
        phanNhom6: '848180',
        ma8: hopLeMa8('84818099', camMa8),
        ungVienMa8: ['84818099'],
        cauHoi: null,
        trichThem: ['bieu:84818099'],
      };
    }
  }

  // 3) Nhóm 8424: máy/dây chuyền phun sơn phủ đồ gỗ (8424.89.50 hoạt động bằng điện vs 8424.89.90 không điện)
  if (n4 === '8424') {
    const laNongNghiep = /\b(?:nong nghiep|lam vuon|tuoi tieu|phun thuoc tru sau)\b/.test(vanBan);
    if (!laNongNghiep && /\b(?:phun son|phun phu|buong phun|day chuyen phun|thiet bi phun)\b/.test(vanBan)) {
      let hoatDongBangDien = docBoolean(duKien, ['hoatDongBangDien', 'dungDien']);
      if (hoatDongBangDien === null) {
        if (/khong hoat dong bang dien|bang tay|khong dung dien/.test(vanBan)) hoatDongBangDien = false;
        else if (/hoat dong bang dien|dien tu|tu dong|dong co dien/.test(vanBan)) hoatDongBangDien = true;
      }
      if (hoatDongBangDien === null) {
        return {
          trangThai: 'DUNG_HOI',
          nhom4: '8424',
          phanNhom6: '842489',
          ma8: null,
          ungVienMa8: ['84248950', '84248990'].filter((m) => Boolean(taxData[m])),
          cauHoi: {
            khoa: 'hoatDongBangDien',
            noiDung: 'Thiết bị/dây chuyền phun phủ thuộc phân nhóm 8424.89 hoạt động bằng điện hay không hoạt động bằng điện?',
            luaChon: ['Hoạt động bằng điện (8424.89.50)', 'Không hoạt động bằng điện (8424.89.90)'],
            dieuKienLuat: 'Phân nhóm 8424.89 tách dòng 8424.89.50 (hoạt động bằng điện) với 8424.89.90 (không hoạt động bằng điện).',
            batBuoc: true,
          },
          trichThem: ['bieu:84248950', 'bieu:84248990'],
        };
      }
      const ma8 = hopLeMa8(hoatDongBangDien ? '84248950' : '84248990', camMa8);
      return {
        trangThai: ma8 ? 'CHOT' : 'DUNG_HOI',
        nhom4: '8424',
        phanNhom6: '842489',
        ma8,
        ungVienMa8: ma8 ? [ma8] : ['84248950', '84248990'],
        cauHoi: null,
        trichThem: [ma8 ? `bieu:${ma8}` : 'bieu:84248950'],
      };
    }
  }

  // 4) Nhóm 8538: vỏ tủ/bảng phân phối điện chưa lắp đặt thiết bị đóng cắt (8538.10.19 <= 1.000V vs 8538.10.29 > 1.000V)
  if (n4 === '8538') {
    const laVoTuChuaLapThietBi = /\b(?:tu vo|vo tu|tu phan phoi|bang dieu khien|khung vo|chua lap dat thiet bi|mo dun)\b/.test(vanBan);
    if (laVoTuChuaLapThietBi) {
      let dienApKhongQua1000V = docBoolean(duKien, ['dienApKhongQua1000V']);
      if (dienApKhongQua1000V === null) {
        if (/khong qua 1\.?000\s*v|ha ap|<=?\s*1\.?000\s*v/.test(vanBan)) dienApKhongQua1000V = true;
        else if (/(?:tren|lon hon|>)\s*1\.?000\s*v|trung ap|cao ap/.test(vanBan)) dienApKhongQua1000V = false;
      }
      if (dienApKhongQua1000V === null) {
        return {
          trangThai: 'DUNG_HOI',
          nhom4: '8538',
          phanNhom6: '853810',
          ma8: null,
          ungVienMa8: ['85381019', '85381029'].filter((m) => Boolean(taxData[m])),
          cauHoi: {
            khoa: 'dienApKhongQua1000V',
            noiDung: 'Vỏ tủ/bảng phân phối điện thuộc phân nhóm 8538.10 dùng cho điện áp không quá 1.000 V hay trên 1.000 V?',
            luaChon: ['Điện áp không quá 1.000 V (8538.10.19)', 'Điện áp trên 1.000 V (8538.10.29)'],
            dieuKienLuat: 'Phân nhóm 8538.10 chia nhánh 8538.10.1x (không quá 1.000 V) và 8538.10.2x (trên 1.000 V).',
            batBuoc: true,
          },
          trichThem: ['bieu:85381019', 'bieu:85381029'],
        };
      }
      const laPlcBanDan = docBoolean(duKien, ['laPlcBanDan']) === true
        || (/\bplc\b.*ban dan/.test(vanBan) && !/khong phai.*plc/.test(vanBan));
      const laSongVoTuyen = docBoolean(duKien, ['laSongVoTuyen']) === true
        || (/song vo tuyen/.test(vanBan) && !/khong phai.*song vo tuyen/.test(vanBan));

      let maChon;
      if (dienApKhongQua1000V) {
        maChon = laPlcBanDan ? '85381011' : (laSongVoTuyen ? '85381012' : '85381019');
      } else {
        maChon = laPlcBanDan ? '85381021' : (laSongVoTuyen ? '85381022' : '85381029');
      }
      return {
        trangThai: 'CHOT',
        nhom4: '8538',
        phanNhom6: '853810',
        ma8: hopLeMa8(maChon, camMa8),
        ungVienMa8: ['85381019', '85381029'].filter((m) => Boolean(taxData[m])),
        cauHoi: null,
        trichThem: ['bieu:85381019', 'bieu:85381029'],
      };
    }
  }

  // 5) Nhóm 9026: dụng cụ đo áp suất (9026.20.50 dùng cho xe có động cơ vs 9026.20.90 loại khác)
  if (n4 === '9026') {
    if (/\b(?:ap suat|dong ho do ap suat|may do ap suat|pressure)\b/.test(vanBan)) {
      let choXeCoDongCo = docBoolean(duKien, ['choXeCoDongCo', 'suDungChoXeCoDongCo']);
      if (choXeCoDongCo === null) {
        if (/\b(?:xe o to|o to|xe co dong co|lop xe|xe may|xe hoi|motor vehicle)\b/.test(vanBan)) choXeCoDongCo = true;
        else if (/khong dung cho xe|cong nghiep|duong ong/.test(vanBan)) choXeCoDongCo = false;
      }
      if (choXeCoDongCo === null) {
        return {
          trangThai: 'DUNG_HOI',
          nhom4: '9026',
          phanNhom6: '902620',
          ma8: null,
          ungVienMa8: ['90262050', '90262090'].filter((m) => Boolean(taxData[m])),
          cauHoi: {
            khoa: 'choXeCoDongCo',
            noiDung: 'Thiết bị đo áp suất thuộc phân nhóm 9026.20 có sử dụng cho xe có động cơ không?',
            luaChon: ['Sử dụng cho xe có động cơ (9026.20.50)', 'Loại khác không dùng cho xe có động cơ (9026.20.90)'],
            dieuKienLuat: 'Phân nhóm 9026.20 tách 9026.20.50 (sử dụng cho xe có động cơ) với 9026.20.90 (loại khác).',
            batBuoc: true,
          },
          trichThem: ['bieu:90262050', 'bieu:90262090'],
        };
      }
      const ma8 = hopLeMa8(choXeCoDongCo ? '90262050' : '90262090', camMa8);
      return {
        trangThai: 'CHOT',
        nhom4: '9026',
        phanNhom6: '902620',
        ma8,
        ungVienMa8: ['90262050', '90262090'].filter((m) => Boolean(taxData[m])),
        cauHoi: null,
        trichThem: [ma8 ? `bieu:${ma8}` : 'bieu:90262050'],
      };
    }
  }

  // 6) Tổng quát: nếu dữ liệu truyền sẵn mã 8 số hoặc nhóm chỉ có đúng 1 lá 8 số trong biểu thuế
  const soDayDu = chiChuSo(nhom4);
  if (soDayDu.length === 8 && taxData[soDayDu]) {
    const ma8 = hopLeMa8(soDayDu, camMa8);
    return {
      trangThai: ma8 ? 'CHOT' : 'DUNG_HOI',
      nhom4: n4,
      phanNhom6: soDayDu.slice(0, 6),
      ma8,
      ungVienMa8: ma8 ? [ma8] : [],
      cauHoi: null,
      trichThem: [ma8 ? `bieu:${ma8}` : `bieu:${n4}`],
    };
  }
  const la = dsLaCuaMa(soDayDu.length >= 6 ? soDayDu.slice(0, 6) : n4);
  if (la.length === 1) {
    const ma8 = hopLeMa8(la[0], camMa8);
    return {
      trangThai: ma8 ? 'CHOT' : 'DUNG_HOI',
      nhom4: n4,
      phanNhom6: la[0].slice(0, 6),
      ma8,
      ungVienMa8: ma8 ? [ma8] : [],
      cauHoi: null,
      trichThem: [ma8 ? `bieu:${ma8}` : `bieu:${n4}`],
    };
  }

  return {
    trangThai: 'CHOT',
    nhom4: n4,
    phanNhom6: soDayDu.length >= 6 ? soDayDu.slice(0, 6) : null,
    ma8: null,
    ungVienMa8: la.slice(0, 6),
    cauHoi: null,
    trichThem: [`bieu:${n4}`],
  };
}

/**
 * Nhận diện cấu trúc lô hàng vào đúng 1 trong 6 mã của hợp đồng S2.
 * @param {object} dauVao
 * @returns {string}
 */
function nhanDienCauTruc(dauVao = {}) {
  const input = dauVao && typeof dauVao === 'object' ? dauVao : {};
  const tp = Array.isArray(input.thanhPhan) ? input.thanhPhan.filter(Boolean) : [];
  const hang = tp.filter((x) => !x.laBaoBi);
  const baoBi = tp.filter((x) => x.laBaoBi === true);
  const vanBan = chuanVanBan(`${input.tenHang || ''} ${input.moTa || ''}`);

  // 1) THAO_ROI_DONG_BO (Quy tắc 2a: tháo rời đồng bộ / chưa lắp ráp / SKD / CKD)
  const coVaiTroDongBo = tp.some((x) => x.vaiTro === 'THANH_PHAN_DONG_BO');
  const coTuKhoaThaoRoi = /\b(?:thao roi dong bo|chua lap rap|dang mo dun chua lap rap|skd|ckd)\b/.test(vanBan);
  if (input.dongBoThaoRoi === true || coVaiTroDongBo || coTuKhoaThaoRoi) {
    return CAU_TRUC_LO_HANG.THAO_ROI_DONG_BO;
  }

  // 2) TO_HOP_LIEN_HOP (Chú giải 4 & Chú giải 3 Phần XVI: tổ hợp máy / dây chuyền liên kết)
  const coVaiTroToHop = tp.some((x) => VAI_TRO_TO_HOP.has(x.vaiTro));
  const tatCaPhanXVI = hang.length >= 2 && hang.every((x) => /^(?:84|85)/.test(chiChuSo(x.nhomDuKien)));
  const coTuKhoaToHop = /\b(?:to hop may|to hop cac may|day chuyen|may lien hop|lien ket voi nhau bang ong|bang cap dien|noi tuyen)\b/.test(vanBan);
  if (
    input.lienKetBangOngCap === true
    || input.motChucNangRo === true
    || coVaiTroToHop
    || (tatCaPhanXVI && coTuKhoaToHop && input.dongGoiBanLe !== true)
  ) {
    return CAU_TRUC_LO_HANG.TO_HOP_LIEN_HOP;
  }

  // 3) BO_PHAN_PHU_THUOC_MAY_CHU (Bộ phận máy, có mayChu hoặc vaiTro bộ phận)
  const coMayChu = Boolean(input.mayChu && (input.mayChu.ten || input.mayChu.nhom || input.mayChu.phanNhom || input.mayChu.ma8));
  const coVaiTroBoPhan = tp.some((x) => VAI_TRO_BO_PHAN.has(x.vaiTro));
  if (coMayChu || coVaiTroBoPhan) {
    return CAU_TRUC_LO_HANG.BO_PHAN_PHU_THUOC_MAY_CHU;
  }

  // 4) DA_CHUC_NANG (nhiều món ngang bằng không phân định theo 3a/3b, rơi xuống 3c, hoặc đa chức năng ngoài Phần XVI)
  const soNgangBang = hang.filter((x) => x.vaiTro === 'THANH_PHAN_NGANG_BANG').length;
  const coDacTrung = hang.some((x) => x.vaiTro === 'DAC_TRUNG_CO_BAN');
  const coTuKhoaKhongPhanDinh3b = /khong mon nao tao dac trung co ban|khong xac dinh.*dac trung co ban|khong phan dinh duoc/.test(vanBan);
  if (
    input.khongXacDinhDacTrungCoBan3b === true
    || (soNgangBang >= 2 && !coDacTrung)
    || coTuKhoaKhongPhanDinh3b
  ) {
    return CAU_TRUC_LO_HANG.DA_CHUC_NANG;
  }

  // 5) BO_BAN_LE (nhiều sản phẩm khác nhóm hoặc có vai trò bộ bán lẻ)
  const tapNhomHang = new Set(hang.map((x) => rutNhom4(x.nhomDuKien)).filter(Boolean));
  const coVaiTroBo = tp.some((x) => x.vaiTro === 'DAC_TRUNG_CO_BAN' || x.vaiTro === 'PHU_KIEN_BO');
  if (
    coVaiTroBo
    || tapNhomHang.size >= 2
    || (input.dongGoiBanLe === true && hang.length >= 2)
    || (baoBi.length > 0 && hang.length >= 2)
  ) {
    return CAU_TRUC_LO_HANG.BO_BAN_LE;
  }

  // 6) DON_LE (một mặt hàng thuần nhất hoàn chỉnh)
  return CAU_TRUC_LO_HANG.DON_LE;
}

/** Xây dựng kết quả cho cấu trúc DON_LE (chỉ Quy tắc 1 và 6, cấm 2a/3/5). */
function xuLyDonLe(dauVao, tuyChon) {
  const tp = Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan.filter((x) => x && !x.laBaoBi) : [];
  const mon = tp[0] || null;
  const nhomVao = mon?.nhomDuKien || dauVao.nhomDuKien || null;
  const giai = nhomVao
    ? giaiMaCap6Va8TheoNhom(nhomVao, {
        ten: mon?.ten || dauVao.tenHang || '',
        moTa: dauVao.moTa || '',
        duKien: dauVao.duKienBoSung || {},
        camMa8: tuyChon.camMa8,
      })
    : { trangThai: 'CHOT', nhom4: null, phanNhom6: null, ma8: null, ungVienMa8: [], cauHoi: null, trichThem: [] };

  const dsTrich = ['gir:1'];
  if (giai.phanNhom6 || giai.ma8) dsTrich.push('gir:6');
  dsTrich.push(...(giai.trichThem || []));
  const trichDan = gopTrichDanGhim(dsTrich);

  const dsGir = [
    {
      ruleKey: '1',
      idCau: 'gir:1',
      reasonVi: 'Hàng hóa đơn lẻ hoàn chỉnh, phân loại trực tiếp theo nội dung nhóm và chú giải liên quan.',
    },
  ];
  if (giai.phanNhom6 || giai.ma8) {
    dsGir.push({
      ruleKey: '6',
      idCau: giai.ma8 ? `bieu:${giai.ma8}` : 'gir:6',
      reasonVi: 'Phân loại xuống phân nhóm và dòng 8 số cùng cấp.',
    });
  }
  const gir = phatGirChuan(dsGir, {
    camVienDan: CAM_DON_LE,
    decidedHs: giai.ma8 || giai.phanNhom6 || giai.nhom4,
    trichDan,
    group: 's2-don-le',
  });

  return {
    cauTruc: CAU_TRUC_LO_HANG.DON_LE,
    trangThai: giai.trangThai,
    nhom4: giai.nhom4,
    phanNhom6: giai.phanNhom6,
    ma8: giai.ma8,
    ungVienMa8: giai.ungVienMa8,
    thanhPhanChinh: mon,
    dongKhaiRieng: [],
    truyVetMayChu: null,
    cauHoi: giai.cauHoi,
    gir,
    trichDan,
    lyDo: 'Hàng hóa đơn lẻ hoàn chỉnh đi thẳng theo Quy tắc 1 và Quy tắc 6, không kích hoạt Quy tắc 2a/3/5.',
    kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
  };
}

/** Tách dòng khai riêng cho danh sách thành phần không đạt điều kiện gộp bộ. */
function dungDongKhaiRieng(dsHang, lyDoMacDinh, camMa8 = []) {
  return dsHang.map((mon) => {
    const n4 = rutNhom4(mon.nhomDuKien);
    const giai = n4
      ? giaiMaCap6Va8TheoNhom(mon.nhomDuKien, { ten: mon.ten || '', moTa: mon.vatLieu || '', camMa8 })
      : { nhom4: null, phanNhom6: null, ma8: null, trichThem: [] };
    return {
      ten: mon.ten || 'Thành phần chưa đặt tên',
      lyDo: lyDoMacDinh,
      nhomDuKien: giai.nhom4 || n4 || null,
      phanNhom6: giai.phanNhom6 || null,
      ma8: giai.ma8 || null,
      gir: '1',
      _trich: giai.trichThem || [],
    };
  });
}

/** Xây dựng kết quả cho cấu trúc BO_BAN_LE (Quy tắc 3b hoặc TACH_DONG khi thiếu điều kiện). */
function xuLyBoBanLe(dauVao, tuyChon) {
  const tp = Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan.filter(Boolean) : [];
  const hang = tp.filter((x) => !x.laBaoBi);
  const baoBi = tp.filter((x) => x.laBaoBi === true);
  const nhomHangKhacNhau = [...new Set(hang.map((x) => rutNhom4(x.nhomDuKien)).filter(Boolean))];
  const phucVuMotNhuCau = docBoolean(
    { ...(dauVao.duKienBoSung || {}), phucVuMotNhuCau: dauVao.phucVuMotNhuCau },
    ['phucVuMotNhuCau'],
  );
  const dongGoiBanLe = typeof dauVao.dongGoiBanLe === 'boolean'
    ? dauVao.dongGoiBanLe
    : docBoolean(dauVao.duKienBoSung || {}, ['dongGoiBanLe']);

  // Thiếu thông tin điều kiện 3 (đóng gói bán lẻ) -> DUNG_HOI
  if (dongGoiBanLe === null) {
    const trichDan = gopTrichDanGhim(['gir:1', 'gir:3:b']);
    const cauHoi = {
      khoa: 'dongGoiBanLe',
      noiDung: 'Các sản phẩm trong lô có được đóng gói sẵn cùng nhau để bán trực tiếp cho người tiêu dùng cuối cùng mà không cần đóng gói lại không?',
      luaChon: [
        'Có, đóng gói sẵn thành bộ để bán lẻ trực tiếp',
        'Không, đóng gói riêng hoặc phải đóng gói lại (tách dòng khai riêng)',
      ],
      dieuKienLuat: 'Chú giải Quy tắc 3(b) yêu cầu đủ 3 điều kiện bộ bán lẻ: nhiều sản phẩm khác nhóm, phục vụ một nhu cầu cụ thể, và đóng gói sẵn bán trực tiếp cho người tiêu dùng cuối cùng.',
      batBuoc: true,
    };
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: 'gir:1', reasonVi: 'Chưa đủ dữ kiện điều kiện đóng gói bán lẻ để áp dụng Quy tắc 3(b).' }],
      { camVienDan: ['3b', '3c'], trichDan, group: 's2-bo-ban-le-thieu-du-kien' },
    );
    return {
      cauTruc: CAU_TRUC_LO_HANG.BO_BAN_LE,
      trangThai: 'DUNG_HOI',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      thanhPhanChinh: null,
      dongKhaiRieng: [],
      truyVetMayChu: null,
      cauHoi,
      gir,
      trichDan,
      lyDo: 'Thiếu dữ kiện đóng gói bán lẻ theo 3 điều kiện của Quy tắc 3(b); dừng hỏi, không gộp bộ mù.',
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  // Không đạt 3 điều kiện bộ bán lẻ -> TACH_DONG khai riêng từng món theo Quy tắc 1
  if (dongGoiBanLe === false || phucVuMotNhuCau === false || nhomHangKhacNhau.length < 2) {
    const lyDoTach = dongGoiBanLe === false
      ? 'Không đóng gói sẵn bán lẻ cùng nhau (không đạt điều kiện 3 của bộ bán lẻ) -> tách dòng khai riêng theo Quy tắc 1.'
      : (phucVuMotNhuCau === false
        ? 'Các món không cùng phục vụ một nhu cầu/hoạt động cụ thể -> tách dòng khai riêng theo Quy tắc 1.'
        : 'Các món không thuộc nhiều nhóm khác nhau -> khai trực tiếp theo Quy tắc 1.');
    const dongTho = dungDongKhaiRieng(hang, lyDoTach, tuyChon.camMa8);
    const dsTrich = ['gir:1', 'gir:3:b'];
    const ungVienMa8 = [];
    const dongKhaiRieng = dongTho.map(({ _trich, ...muc }) => {
      dsTrich.push(..._trich);
      if (muc.ma8 && !ungVienMa8.includes(muc.ma8)) ungVienMa8.push(muc.ma8);
      return muc;
    });

    const trichDan = gopTrichDanGhim(dsTrich);
    const dsGir = [{ ruleKey: '1', idCau: 'gir:1', reasonVi: lyDoTach }];
    if (ungVienMa8.length > 0) {
      dsGir.push({
        ruleKey: '6',
        idCau: `bieu:${ungVienMa8[0]}`,
        reasonVi: 'Xác định dòng 8 số cho từng mặt hàng sau khi tách dòng theo phân nhóm cùng cấp.',
      });
    }
    const gir = phatGirChuan(dsGir, {
      camVienDan: ['3b', '3c'],
      decidedHs: null,
      trichDan,
      group: 's2-bo-ban-le-tach-dong',
    });

    return {
      cauTruc: CAU_TRUC_LO_HANG.BO_BAN_LE,
      trangThai: 'TACH_DONG',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8,
      thanhPhanChinh: null,
      dongKhaiRieng,
      truyVetMayChu: null,
      cauHoi: null,
      gir,
      trichDan,
      lyDo: lyDoTach,
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  // Đạt đủ 3 điều kiện bộ bán lẻ -> tìm thành phần tạo đặc trưng cơ bản
  const monTrongBo = hang.filter((x) => x.vaiTro !== 'MON_PHU_NGOAI_BO');
  const monNgoaiBo = hang.filter((x) => x.vaiTro === 'MON_PHU_NGOAI_BO');
  const dongKhaiRieng = dungDongKhaiRieng(
    monNgoaiBo,
    'Món phụ ngoài phạm vi bộ bán lẻ -> tách dòng khai riêng theo Quy tắc 1.',
    tuyChon.camMa8,
  ).map(({ _trich, ...muc }) => muc);

  let coBaoBiHopLe = false;
  for (const bb of baoBi) {
    if (bb.noiTroiHonHang === true || bb.dungLapLai === true) {
      dongKhaiRieng.push({
        ten: bb.ten || 'Bao bì đi kèm',
        lyDo: 'Bao bì nổi trội hơn hàng chứa đựng hoặc dùng lặp lại -> không gộp cùng hàng theo Quy tắc 5.',
        nhomDuKien: rutNhom4(bb.nhomDuKien),
        phanNhom6: null,
        ma8: null,
        gir: '1',
      });
    } else {
      coBaoBiHopLe = true;
    }
  }

  let thanhPhanChinh = monTrongBo.find((x) => x.vaiTro === 'DAC_TRUNG_CO_BAN' || x.vaiTro === 'CHUC_NANG_CHINH') || null;
  if (!thanhPhanChinh) {
    const coTyLe = monTrongBo.filter((x) => Number.isFinite(Number(x.giaTriTyLe)));
    if (coTyLe.length === monTrongBo.length && coTyLe.length >= 2) {
      const sapXep = [...coTyLe].sort((a, b) => Number(b.giaTriTyLe) - Number(a.giaTriTyLe));
      if (Number(sapXep[0].giaTriTyLe) > Number(sapXep[1].giaTriTyLe)) {
        thanhPhanChinh = sapXep[0];
      }
    }
  }

  if (!thanhPhanChinh) {
    const trichDan = gopTrichDanGhim(['gir:1', 'gir:3:b']);
    const cauHoi = {
      khoa: 'thanhPhanDacTrungCoBan',
      noiDung: 'Trong bộ bán lẻ này, thành phần nào tạo nên đặc trưng cơ bản của cả bộ (xét theo bản chất, khối lượng, giá trị hoặc vai trò sử dụng)?',
      luaChon: monTrongBo.map((x) => `${x.ten} (nhóm dự kiến ${x.nhomDuKien || '?'})`),
      dieuKienLuat: 'Quy tắc 3(b) phân loại bộ để bán lẻ theo thành phần tạo nên đặc trưng cơ bản; nếu không xác định được thì mới xét xuống Quy tắc 3(c).',
      batBuoc: true,
    };
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: 'gir:1', reasonVi: 'Cần xác định thành phần tạo đặc trưng cơ bản trước khi chốt bộ bán lẻ.' }],
      { camVienDan: ['3c'], trichDan, group: 's2-bo-ban-le-thieu-dac-trung' },
    );
    return {
      cauTruc: CAU_TRUC_LO_HANG.BO_BAN_LE,
      trangThai: 'DUNG_HOI',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      thanhPhanChinh: null,
      dongKhaiRieng,
      truyVetMayChu: null,
      cauHoi,
      gir,
      trichDan,
      lyDo: 'Thiếu dữ kiện xác định thành phần tạo đặc trưng cơ bản của bộ bán lẻ.',
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  const giaiChinh = giaiMaCap6Va8TheoNhom(thanhPhanChinh.nhomDuKien, {
    ten: thanhPhanChinh.ten || dauVao.tenHang || '',
    moTa: `${thanhPhanChinh.vatLieu || ''} ${dauVao.moTa || ''}`,
    duKien: dauVao.duKienBoSung || {},
    camMa8: tuyChon.camMa8,
  });

  const ungVienMa8 = [...(giaiChinh.ungVienMa8 || [])];
  const dsTrich = ['gir:1', 'gir:3:b'];
  if (giaiChinh.phanNhom6 === '392490' && /bat sen|voi sen|shower/.test(chuanVanBan(`${dauVao.tenHang || ''} ${dauVao.moTa || ''}`))) {
    dsTrich.push('wco:392490:6');
  }
  dsTrich.push(...(giaiChinh.trichThem || []));
  for (const monKhac of monTrongBo) {
    if (monKhac === thanhPhanChinh) continue;
    const gk = giaiMaCap6Va8TheoNhom(monKhac.nhomDuKien, { ten: monKhac.ten || '', moTa: monKhac.vatLieu || '' });
    if (gk.ma8 && !ungVienMa8.includes(gk.ma8)) ungVienMa8.push(gk.ma8);
    dsTrich.push(...(gk.trichThem || []));
  }
  if (coBaoBiHopLe) dsTrich.push('gir:5', 'gir:5:a');

  const trichDan = gopTrichDanGhim(dsTrich);
  const dsGir = [
    { ruleKey: '1', idCau: 'gir:1', reasonVi: 'Xác định phạm vi từng nhóm ứng viên của các món trong bộ bán lẻ.' },
    {
      ruleKey: '3b',
      idCau: 'gir:3:b',
      reasonVi: `Bộ đáp ứng đủ 3 điều kiện bộ bán lẻ; phân loại theo thành phần tạo đặc trưng cơ bản "${thanhPhanChinh.ten}" (${giaiChinh.nhom4}).`,
    },
  ];
  if (coBaoBiHopLe) {
    dsGir.push({ ruleKey: '5', idCau: 'gir:5:a', reasonVi: 'Bao bì chuyên dùng đi kèm không nổi trội hơn hàng hóa được xếp cùng bộ.' });
  }
  if (giaiChinh.phanNhom6 || giaiChinh.ma8) {
    dsGir.push({
      ruleKey: '6',
      idCau: giaiChinh.ma8 ? `bieu:${giaiChinh.ma8}` : 'gir:6',
      reasonVi: `Phân loại xuống phân nhóm ${giaiChinh.phanNhom6 || ''} theo nội dung phân nhóm cùng cấp.`,
    });
  }
  const gir = phatGirChuan(dsGir, {
    decidedHs: giaiChinh.ma8 || giaiChinh.phanNhom6 || giaiChinh.nhom4,
    trichDan,
    group: 's2-bo-ban-le-3b',
  });

  return {
    cauTruc: CAU_TRUC_LO_HANG.BO_BAN_LE,
    trangThai: giaiChinh.trangThai,
    nhom4: giaiChinh.nhom4,
    phanNhom6: giaiChinh.phanNhom6,
    ma8: giaiChinh.ma8,
    ungVienMa8,
    thanhPhanChinh,
    dongKhaiRieng,
    truyVetMayChu: null,
    cauHoi: giaiChinh.cauHoi,
    gir,
    trichDan,
    lyDo: `Bộ bán lẻ đạt đủ 3 điều kiện; chốt theo thành phần đặc trưng cơ bản "${thanhPhanChinh.ten}" -> ${giaiChinh.ma8 || giaiChinh.nhom4}.`,
    kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
  };
}

/** Xây dựng kết quả cho cấu trúc TO_HOP_LIEN_HOP (Chú giải 4 & 3 Phần XVI -> Quy tắc 1, CẤM Quy tắc 3). */
function xuLyToHopLienHop(dauVao, tuyChon) {
  const tp = Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan.filter((x) => x && !x.laBaoBi) : [];
  const coChuGiai4 = dauVao.motChucNangRo === true || tp.some((x) => x.vaiTro === 'CHUC_NANG_XAC_DINH');

  if (coChuGiai4) {
    const tpChucNang = tp.find((x) => x.vaiTro === 'CHUC_NANG_XAC_DINH')
      || tp.find((x) => x.vaiTro === 'CHUC_NANG_CHINH')
      || null;

    if (!tpChucNang || !rutNhom4(tpChucNang.nhomDuKien)) {
      const trichDan = gopTrichDanGhim(['phan:XVI:cg:4', 'phan:XVI:cg:3']);
      const cauHoi = {
        khoa: 'chucNangXacDinh',
        noiDung: 'Toàn bộ tổ hợp máy liên kết này cùng thực hiện chức năng xác định rõ nào thuộc Chương 84 hoặc Chương 85?',
        luaChon: tp.map((x) => `${x.ten} (${x.nhomDuKien || '?'})`),
        dieuKienLuat: 'Chú giải 4 Phần XVI xếp toàn bộ tổ hợp máy liên kết thực hiện 1 chức năng xác định rõ vào nhóm chức năng đó theo Quy tắc 1.',
        batBuoc: true,
      };
      const gir = phatGirChuan(
        [{ ruleKey: '1', idCau: 'phan:XVI:cg:4', reasonVi: 'Thiếu xác định nhóm chức năng rõ của tổ hợp theo Chú giải 4 Phần XVI.' }],
        { camVienDan: CAM_QUY_TAC_3, trichDan, group: 's2-to-hop-cg4-thieu' },
      );
      return {
        cauTruc: CAU_TRUC_LO_HANG.TO_HOP_LIEN_HOP,
        trangThai: 'DUNG_HOI',
        nhom4: null,
        phanNhom6: null,
        ma8: null,
        ungVienMa8: [],
        thanhPhanChinh: null,
        dongKhaiRieng: [],
        truyVetMayChu: null,
        cauHoi,
        gir,
        trichDan,
        lyDo: 'Thiếu xác định chức năng rõ của tổ hợp theo Chú giải 4 Phần XVI.',
        kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
      };
    }

    const giai = giaiMaCap6Va8TheoNhom(tpChucNang.nhomDuKien, {
      ten: `${dauVao.tenHang || ''} ${tpChucNang.ten || ''}`,
      moTa: dauVao.moTa || '',
      duKien: dauVao.duKienBoSung || {},
      camMa8: tuyChon.camMa8,
    });

    const dsTrich = ['phan:XVI:cg:4', 'phan:XVI:cg:3'];
    if (giai.phanNhom6 === '842489' && /phun son|do go|buong phun/.test(chuanVanBan(`${dauVao.tenHang || ''} ${dauVao.moTa || ''}`))) {
      dsTrich.push('wco:842489:4');
    }
    dsTrich.push(...(giai.trichThem || []));
    const trichDan = gopTrichDanGhim(dsTrich);

    const dsGir = [
      {
        ruleKey: '1',
        idCau: 'phan:XVI:cg:4',
        reasonVi: `Áp dụng Chú giải 4 Phần XVI: toàn bộ tổ hợp máy liên kết thực hiện 1 chức năng xác định rõ xếp vào nhóm ${giai.nhom4} theo Quy tắc 1 (không viện dẫn Quy tắc 3).`,
      },
    ];
    if (giai.phanNhom6 || giai.ma8) {
      dsGir.push({
        ruleKey: '6',
        idCau: giai.ma8 ? `bieu:${giai.ma8}` : 'gir:6',
        reasonVi: `Phân loại xuống phân nhóm ${giai.phanNhom6 || ''} theo nội dung phân nhóm cùng cấp.`,
      });
    }
    const gir = phatGirChuan(dsGir, {
      camVienDan: CAM_QUY_TAC_3,
      decidedHs: giai.ma8 || giai.phanNhom6 || giai.nhom4,
      trichDan,
      group: 's2-to-hop-chu-giai-4-phan-xvi',
    });

    return {
      cauTruc: CAU_TRUC_LO_HANG.TO_HOP_LIEN_HOP,
      trangThai: giai.trangThai,
      nhom4: giai.nhom4,
      phanNhom6: giai.phanNhom6,
      ma8: giai.ma8,
      ungVienMa8: giai.ungVienMa8,
      thanhPhanChinh: tpChucNang,
      dongKhaiRieng: [],
      truyVetMayChu: null,
      cauHoi: giai.cauHoi,
      gir,
      trichDan,
      lyDo: `Áp dụng Chú giải 4 Phần XVI (Quy tắc 1 + Quy tắc 6) xếp trọn tổ hợp liên kết vào ${giai.ma8 || giai.nhom4}.`,
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  // Không rơi vào Chú giải 4 -> xét Chú giải 3 Phần XVI (máy liên hợp / đa chức năng Phần XVI theo chức năng chính)
  const tpChinh = tp.find((x) => x.vaiTro === 'CHUC_NANG_CHINH') || null;
  if (!tpChinh || !rutNhom4(tpChinh.nhomDuKien)) {
    const trichDan = gopTrichDanGhim(['phan:XVI:cg:3', 'phan:XVI:cg:4']);
    const cauHoi = {
      khoa: 'chucNangChinh',
      noiDung: 'Trong máy liên hợp / tổ hợp đa chức năng thuộc Phần XVI này, bộ phận hoặc máy nào thực hiện chức năng chính?',
      luaChon: tp.map((x) => `${x.ten} (nhóm ${x.nhomDuKien || '?'})`),
      dieuKienLuat: 'Chú giải 3 Phần XVI xếp máy liên hợp theo bộ phận chính hoặc máy thực hiện chức năng chính; thiếu dữ kiện chức năng chính phải dừng hỏi.',
      batBuoc: true,
    };
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: 'phan:XVI:cg:3', reasonVi: 'Áp dụng Chú giải 3 Phần XVI; thiếu dữ kiện xác định chức năng chính nên dừng hỏi.' }],
      { camVienDan: CAM_QUY_TAC_3, trichDan, group: 's2-to-hop-cg3-dung-hoi' },
    );
    return {
      cauTruc: CAU_TRUC_LO_HANG.TO_HOP_LIEN_HOP,
      trangThai: 'DUNG_HOI',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      thanhPhanChinh: null,
      dongKhaiRieng: [],
      truyVetMayChu: null,
      cauHoi,
      gir,
      trichDan,
      lyDo: 'Tổ hợp Phần XVI thực hiện nhiều chức năng bổ trợ nhưng chưa rõ chức năng chính theo Chú giải 3 Phần XVI; dừng hỏi.',
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  const giai = giaiMaCap6Va8TheoNhom(tpChinh.nhomDuKien, {
    ten: `${dauVao.tenHang || ''} ${tpChinh.ten || ''}`,
    moTa: dauVao.moTa || '',
    duKien: dauVao.duKienBoSung || {},
    camMa8: tuyChon.camMa8,
  });
  const trichDan = gopTrichDanGhim(['phan:XVI:cg:3', ...(giai.trichThem || [])]);
  const dsGir = [
    {
      ruleKey: '1',
      idCau: 'phan:XVI:cg:3',
      reasonVi: `Áp dụng Chú giải 3 Phần XVI: phân loại máy liên hợp theo bộ phận thực hiện chức năng chính "${tpChinh.ten}" (${giai.nhom4}).`,
    },
  ];
  if (giai.phanNhom6 || giai.ma8) {
    dsGir.push({ ruleKey: '6', idCau: giai.ma8 ? `bieu:${giai.ma8}` : 'gir:6', reasonVi: 'Phân loại ở cấp phân nhóm cùng cấp.' });
  }
  const gir = phatGirChuan(dsGir, {
    camVienDan: CAM_QUY_TAC_3,
    decidedHs: giai.ma8 || giai.phanNhom6 || giai.nhom4,
    trichDan,
    group: 's2-to-hop-chu-giai-3-phan-xvi',
  });

  return {
    cauTruc: CAU_TRUC_LO_HANG.TO_HOP_LIEN_HOP,
    trangThai: giai.trangThai,
    nhom4: giai.nhom4,
    phanNhom6: giai.phanNhom6,
    ma8: giai.ma8,
    ungVienMa8: giai.ungVienMa8,
    thanhPhanChinh: tpChinh,
    dongKhaiRieng: [],
    truyVetMayChu: null,
    cauHoi: giai.cauHoi,
    gir,
    trichDan,
    lyDo: `Áp dụng Chú giải 3 Phần XVI xếp máy liên hợp theo chức năng chính -> ${giai.ma8 || giai.nhom4}.`,
    kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
  };
}

/** Xây dựng kết quả cho cấu trúc THAO_ROI_DONG_BO (Quy tắc 2a: tháo rời đồng bộ SKD/CKD). */
function xuLyThaoRoiDongBo(dauVao, tuyChon) {
  const tp = Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan.filter((x) => x && !x.laBaoBi) : [];
  const tpDongBo = tp.filter((x) => x.vaiTro !== 'LINH_KIEN_DU_PHONG' && x.laDuThua !== true);
  const tpDuPhong = tp.filter((x) => x.vaiTro === 'LINH_KIEN_DU_PHONG' || x.laDuThua === true);

  const dongKhaiRieng = dungDongKhaiRieng(
    tpDuPhong,
    'Linh kiện dự phòng vượt nhu cầu đồng bộ lắp ráp -> tách dòng khai riêng theo Quy tắc 1 (không gộp vào Quy tắc 2a).',
    tuyChon.camMa8,
  ).map(({ _trich, ...muc }) => muc);

  const coDacTrung = docBoolean(
    { ...(dauVao.duKienBoSung || {}), coDacTrungCoBanHoanChinh: dauVao.coDacTrungCoBanHoanChinh },
    ['coDacTrungCoBanHoanChinh', 'coDacTrungCoBan'],
  );

  const nhomUngVien = tpDongBo.map((x) => rutNhom4(x.nhomDuKien)).filter(Boolean);
  const nhomChinh = nhomUngVien[0] || rutNhom4(dauVao.nhomDuKien);

  // Thiếu hoặc không có đặc trưng cơ bản của hàng hoàn chỉnh -> DUNG_HOI (cấm đoán chốt mã 8 số!)
  if (coDacTrung !== true) {
    const trichDan = gopTrichDanGhim(['gir:1', 'gir:2:a', ...(nhomChinh ? [`bieu:${nhomChinh}`] : [])]);
    const cauHoi = {
      khoa: 'coDacTrungCoBanHoanChinh',
      noiDung: coDacTrung === false
        ? 'Các linh kiện tháo rời chưa có đặc trưng cơ bản của hàng hoàn chỉnh: cần xác nhận đủ bộ phận cốt lõi hay tách dòng khai từng linh kiện riêng?'
        : 'Các bộ phận tháo rời/chưa lắp ráp đã có đặc trưng cơ bản của hàng hoàn chỉnh và đủ đồng bộ để lắp ráp chưa (không tính linh kiện dự phòng)?',
      luaChon: [
        'Đã có đặc trưng cơ bản và đủ bộ đồng bộ để lắp ráp thành hàng hoàn chỉnh (áp Quy tắc 2a)',
        'Chưa có đặc trưng cơ bản / thiếu thành phần cốt lõi (tách dòng khai riêng từng bộ phận theo Quy tắc 1)',
      ],
      dieuKienLuat: 'Quy tắc 2(a) chỉ xếp hàng chưa hoàn chỉnh hoặc tháo rời vào nhóm hàng hoàn chỉnh khi đã có đặc trưng cơ bản hoặc đủ đồng bộ để lắp ráp.',
      batBuoc: true,
    };
    const dsGir = [
      {
        ruleKey: '1',
        idCau: 'gir:1',
        reasonVi: 'Kiểm tra điều kiện áp dụng Quy tắc 2(a) trước khi xếp vào nhóm hàng hoàn chỉnh.',
      },
    ];
    if (coDacTrung === null) {
      dsGir.push({
        ruleKey: '2a',
        idCau: 'gir:2:a',
        reasonVi: 'Thiếu dữ kiện xác nhận đặc trưng cơ bản của hàng tháo rời/chưa hoàn chỉnh theo Quy tắc 2(a).',
      });
    }
    const gir = phatGirChuan(dsGir, {
      camVienDan: CAM_QUY_TAC_3,
      decidedHs: null,
      trichDan,
      group: 's2-thao-roi-thieu-dac-trung',
    });

    return {
      cauTruc: CAU_TRUC_LO_HANG.THAO_ROI_DONG_BO,
      trangThai: 'DUNG_HOI',
      nhom4: nhomChinh || null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      thanhPhanChinh: null,
      dongKhaiRieng,
      truyVetMayChu: null,
      cauHoi,
      gir,
      trichDan,
      lyDo: 'Hàng tháo rời chưa đủ căn cứ về đặc trưng cơ bản của hàng hoàn chỉnh theo Quy tắc 2(a); dừng hỏi, không đoán mã 8 số.',
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  const giai = giaiMaCap6Va8TheoNhom(nhomChinh, {
    ten: dauVao.tenHang || '',
    moTa: dauVao.moTa || '',
    duKien: dauVao.duKienBoSung || {},
    camMa8: tuyChon.camMa8,
  });

  const dsTrich = ['gir:2:a'];
  if (giai.nhom4 && /^(?:84|85)/.test(giai.nhom4)) dsTrich.push('phan:XVI:cg:2:b');
  if (giai.phanNhom6 === '853810') dsTrich.push('wco:853810:1');
  dsTrich.push(...(giai.trichThem || []));
  const trichDan = gopTrichDanGhim(dsTrich);

  const dsGir = [
    {
      ruleKey: '1',
      idCau: giai.nhom4 && /^(?:84|85)/.test(giai.nhom4) ? 'phan:XVI:cg:2:b' : 'gir:1',
      reasonVi: `Xác định nhóm hàng hoàn chỉnh đích ${giai.nhom4 || ''} theo nội dung nhóm và chú giải liên quan.`,
    },
    {
      ruleKey: '2a',
      idCau: 'gir:2:a',
      reasonVi: 'Hàng xuất trình ở dạng tháo rời/chưa lắp ráp đồng bộ đã có đặc trưng cơ bản của hàng hoàn chỉnh -> phân loại như hàng hoàn chỉnh.',
    },
  ];
  if (giai.phanNhom6 || giai.ma8) {
    dsGir.push({
      ruleKey: '6',
      idCau: giai.ma8 ? `bieu:${giai.ma8}` : 'gir:6',
      reasonVi: `Phân loại xuống phân nhóm ${giai.phanNhom6 || ''} theo nội dung phân nhóm cùng cấp.`,
    });
  }
  const gir = phatGirChuan(dsGir, {
    camVienDan: CAM_QUY_TAC_3,
    decidedHs: giai.ma8 || giai.phanNhom6 || giai.nhom4,
    trichDan,
    group: 's2-thao-roi-dong-bo-2a',
  });

  return {
    cauTruc: CAU_TRUC_LO_HANG.THAO_ROI_DONG_BO,
    trangThai: giai.trangThai,
    nhom4: giai.nhom4,
    phanNhom6: giai.phanNhom6,
    ma8: giai.ma8,
    ungVienMa8: giai.ungVienMa8,
    thanhPhanChinh: tpDongBo[0] || null,
    dongKhaiRieng,
    truyVetMayChu: null,
    cauHoi: giai.cauHoi,
    gir,
    trichDan,
    lyDo: `Áp dụng Quy tắc 1 + Quy tắc 2(a) + Quy tắc 6 cho hàng tháo rời đồng bộ -> ${giai.ma8 || giai.nhom4}.`,
    kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
  };
}

/** Xây dựng kết quả cho cấu trúc DA_CHUC_NANG (tuần tự 3a -> 3b -> 3c và xét bao bì Quy tắc 5). */
function xuLyDaChucNang(dauVao, tuyChon) {
  const tp = Array.isArray(dauVao.thanhPhan) ? dauVao.thanhPhan.filter(Boolean) : [];
  const hang = tp.filter((x) => !x.laBaoBi);
  const baoBi = tp.filter((x) => x.laBaoBi === true);

  // Nếu là bộ nhiều món nhưng không đóng gói bán lẻ -> tách dòng
  if (dauVao.dongGoiBanLe === false && hang.length >= 2) {
    const lyDoTach = 'Lô nhiều món không đóng gói sẵn để bán lẻ -> không áp dụng gộp bộ, tách dòng khai riêng theo Quy tắc 1.';
    const dongTho = dungDongKhaiRieng(hang, lyDoTach, tuyChon.camMa8);
    const dsTrich = ['gir:1', 'gir:3:b'];
    const ungVienMa8 = [];
    const dongKhaiRieng = dongTho.map(({ _trich, ...muc }) => {
      dsTrich.push(..._trich);
      if (muc.ma8 && !ungVienMa8.includes(muc.ma8)) ungVienMa8.push(muc.ma8);
      return muc;
    });
    const trichDan = gopTrichDanGhim(dsTrich);
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: 'gir:1', reasonVi: lyDoTach }],
      { camVienDan: ['3b', '3c'], trichDan, group: 's2-da-chuc-nang-tach-dong' },
    );
    return {
      cauTruc: CAU_TRUC_LO_HANG.DA_CHUC_NANG,
      trangThai: 'TACH_DONG',
      nhom4: null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8,
      thanhPhanChinh: null,
      dongKhaiRieng,
      truyVetMayChu: null,
      cauHoi: null,
      gir,
      trichDan,
      lyDo: lyDoTach,
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  // Kiểm tra bao bì chuyên dùng theo Quy tắc 5(a) và 5(b)
  const dongKhaiRieng = [];
  let coBaoBiGopCung = false;
  let coBaoBiBiTach = false;
  for (const bb of baoBi) {
    if (bb.noiTroiHonHang === true || bb.dungLapLai === true) {
      coBaoBiBiTach = true;
      dongKhaiRieng.push({
        ten: bb.ten || 'Bao bì đi kèm',
        lyDo: bb.noiTroiHonHang === true
          ? 'Bao bì mang tính chất cơ bản nổi trội hơn hàng hóa chứa đựng -> tách riêng theo Quy tắc 5(a).'
          : 'Bao bì loại dùng lặp lại nhiều lần -> tách riêng theo Quy tắc 5(b).',
        nhomDuKien: rutNhom4(bb.nhomDuKien),
        phanNhom6: null,
        ma8: null,
        gir: '1',
      });
    } else {
      coBaoBiGopCung = true;
    }
  }

  // Xét các nhóm ứng viên ngang bằng (không tính bao bì đã xét riêng ở Quy tắc 5)
  const ungVienHang = hang
    .map((mon) => ({ mon, nhom4: rutNhom4(mon.nhomDuKien) }))
    .filter((x) => Boolean(x.nhom4));

  if (ungVienHang.length < 2) {
    const trichDan = gopTrichDanGhim(['gir:1', 'gir:3:b', 'gir:3:c']);
    const cauHoi = {
      khoa: 'danhSachNhomCanhTranh',
      noiDung: 'Cần liệt kê ít nhất 2 thành phần/chức năng thuộc các nhóm khác nhau để đối chiếu tuần tự Quy tắc 3(a) -> 3(b) -> 3(c).',
      luaChon: [],
      dieuKienLuat: 'Quy tắc 3(c) chỉ áp dụng khi có ít nhất 2 nhóm tương đương nhau không phân định được theo Quy tắc 3(a) và 3(b).',
      batBuoc: true,
    };
    const gir = phatGirChuan(
      [{ ruleKey: '1', idCau: 'gir:1', reasonVi: 'Thiếu danh sách nhóm cạnh tranh để xét Quy tắc 3.' }],
      { camVienDan: ['3c'], trichDan, group: 's2-da-chuc-nang-thieu' },
    );
    return {
      cauTruc: CAU_TRUC_LO_HANG.DA_CHUC_NANG,
      trangThai: 'DUNG_HOI',
      nhom4: ungVienHang[0]?.nhom4 || null,
      phanNhom6: null,
      ma8: null,
      ungVienMa8: [],
      thanhPhanChinh: null,
      dongKhaiRieng,
      truyVetMayChu: null,
      cauHoi,
      gir,
      trichDan,
      lyDo: 'Chưa đủ tối thiểu 2 nhóm cạnh tranh ngang bằng để áp dụng Quy tắc 3(c).',
      kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
    };
  }

  // Quy tắc 3(c): sắp xếp theo thứ tự đánh số tăng dần và chọn nhóm cuối cùng
  const sapXep = [...ungVienHang].sort((a, b) => Number(a.nhom4) - Number(b.nhom4));
  const thangCuoi = sapXep[sapXep.length - 1];
  const giai = giaiMaCap6Va8TheoNhom(thangCuoi.nhom4, {
    ten: `${thangCuoi.mon.ten || ''} ${dauVao.tenHang || ''}`,
    moTa: dauVao.moTa || '',
    duKien: dauVao.duKienBoSung || {},
    camMa8: tuyChon.camMa8,
  });

  const dsTrich = ['gir:3:b', 'gir:3:c'];
  if (coBaoBiGopCung || coBaoBiBiTach) dsTrich.push('gir:5', 'gir:5:a');
  if (baoBi.some((b) => b.dungLapLai === true)) dsTrich.push('gir:5:b');
  if (giai.phanNhom6 || giai.ma8) dsTrich.push('gir:6');
  if (giai.phanNhom6 === '902620' && /khan cap|emergency|ap suat lop/.test(chuanVanBan(`${dauVao.tenHang || ''} ${dauVao.moTa || ''}`))) {
    dsTrich.push('wco:902620:1');
  }
  dsTrich.push(...(giai.trichThem || []));
  const trichDan = gopTrichDanGhim(dsTrich);

  const dsGir = [
    {
      ruleKey: '1',
      idCau: 'gir:1',
      reasonVi: 'Xác định các nhóm ứng viên ngang bằng trước khi chuyển sang Quy tắc 3 vì Quy tắc 1 và chú giải không tự phân định.',
    },
    {
      ruleKey: '3c',
      idCau: 'gir:3:c',
      reasonVi: `Không phân định được theo Quy tắc 3(a) và 3(b); áp dụng Quy tắc 3(c) chọn nhóm cuối cùng theo thứ tự đánh số trong [${sapXep.map((x) => x.nhom4).join(', ')}] -> ${thangCuoi.nhom4}.`,
    },
  ];
  if (coBaoBiGopCung) {
    dsGir.push({
      ruleKey: '5',
      idCau: 'gir:5:a',
      reasonVi: 'Bao/túi đựng chuyên dùng đi kèm không nổi trội hơn hàng hóa chứa đựng -> xếp cùng bộ theo Quy tắc 5(a).',
    });
  }
  if (giai.phanNhom6 || giai.ma8) {
    dsGir.push({
      ruleKey: '6',
      idCau: giai.ma8 ? `bieu:${giai.ma8}` : 'gir:6',
      reasonVi: `Phân loại xuống phân nhóm ${giai.phanNhom6 || ''} theo nội dung phân nhóm cùng cấp.`,
    });
  }
  const gir = phatGirChuan(dsGir, {
    decidedHs: giai.ma8 || giai.phanNhom6 || giai.nhom4,
    trichDan,
    group: 's2-da-chuc-nang-3c-5',
  });

  return {
    cauTruc: CAU_TRUC_LO_HANG.DA_CHUC_NANG,
    trangThai: giai.trangThai,
    nhom4: giai.nhom4,
    phanNhom6: giai.phanNhom6,
    ma8: giai.ma8,
    ungVienMa8: giai.ungVienMa8,
    thanhPhanChinh: thangCuoi.mon,
    dongKhaiRieng,
    truyVetMayChu: null,
    cauHoi: giai.cauHoi,
    gir,
    trichDan,
    lyDo: `Không phân định được theo Quy tắc 3(a)/3(b) -> áp Quy tắc 3(c) chọn nhóm cuối cùng ${thangCuoi.nhom4} (${giai.ma8 || giai.phanNhom6 || giai.nhom4}).`,
    kiemTraTrichDan: trichDan.map((t) => kiemTrich({ id: t.idCau, cau: t.nguyenVan })),
  };
}

/**
 * Phân rã cấu trúc hàng phức hợp theo hợp đồng S2 (ADR-0004).
 *
 * @param {object} dauVao đầu vào chuẩn hợp đồng S2
 * @param {object} [tuyChon] { camMa8?: string[], kemGoiBac?: boolean }
 * @returns {object} kết quả chuẩn hợp đồng S2
 */
function phanRaHangPhucHop(dauVao = {}, tuyChon = {}) {
  const input = dauVao && typeof dauVao === 'object' ? dauVao : {};
  const opts = tuyChon && typeof tuyChon === 'object' ? tuyChon : {};
  const cauTruc = nhanDienCauTruc(input);

  let ketQua;
  switch (cauTruc) {
    case CAU_TRUC_LO_HANG.BO_PHAN_PHU_THUOC_MAY_CHU:
      ketQua = xacDinhMayChuBoPhan(input, opts);
      break;
    case CAU_TRUC_LO_HANG.BO_BAN_LE:
      ketQua = xuLyBoBanLe(input, opts);
      break;
    case CAU_TRUC_LO_HANG.TO_HOP_LIEN_HOP:
      ketQua = xuLyToHopLienHop(input, opts);
      break;
    case CAU_TRUC_LO_HANG.THAO_ROI_DONG_BO:
      ketQua = xuLyThaoRoiDongBo(input, opts);
      break;
    case CAU_TRUC_LO_HANG.DA_CHUC_NANG:
      ketQua = xuLyDaChucNang(input, opts);
      break;
    case CAU_TRUC_LO_HANG.DON_LE:
    default:
      ketQua = xuLyDonLe(input, opts);
      break;
  }

  if (opts.kemGoiBac && ketQua && (ketQua.phanNhom6 || ketQua.nhom4) && !ketQua.goiBac) {
    ketQua.goiBac = goiBac({ nut: ketQua.phanNhom6 || ketQua.nhom4, q: input.tenHang });
  }
  return ketQua;
}

module.exports = {
  CO_TRIEN_KHAI,
  CAU_TRUC_LO_HANG,
  dangBatHangPhucHop,
  nhanDienCauTruc,
  phanRaHangPhucHop,
};
