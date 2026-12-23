// lib/tri-thuc/bo-di-bac/pha-cua-vao.js — Pha 1..4 của diBacPhanLoai: B0 (S1), cổng bản chất S1b & phễu 7 kênh, S2, Cửa A và lọc Chương 98.
'use strict';

const { timTriThuc } = require('../cua-vao-cong');
const { gomLoiKhach } = require('../du-kien-lo');
const { kiemVet } = require('../kiem-vet');
const { chuanMaNut } = require('../bac-bieu');
const { chu } = require('../ghim-toa-do');
const { phanRaHangPhucHop, nhanDienCauTruc, CAU_TRUC_LO_HANG } = require('../hang-phuc-hop');
const { timDongThamChieuMayChu, xacDinhMayChuBoPhan } = require('../may-chu-bo-phan');
const { kiemKhungChuong98 } = require('../dinh-tuyen-loai-khac');
const { chungMinhRo } = require('../tu-chung-minh');
const { coBatBuocVetCg2Pxvi, xacDinhLaBoPhan } = require('../vet-chu-giai-2-phan-xvi');
const {
  PHIEN_BAN_H4, TRANG_THAI_H4, lamSachPhanTram, chiChuSo, chuanChuong2, rutMaNhom4TuId,
  kiemPhuTuDienChuong, napBoChuanHoaB0, napCongBanChatS1b, napPheuHopNhat, napPhanVaiS5,
  loaiBoQuestionVi, ganVaiTroDanhSachCauHoi, chuanHoaCauHoiBuoc0,
} = require('./nen-tang');
const {
  xayVetDayDuTuMa, laMauThuanGiaDinh, giuKetLuanTrungTen, conThieuDuKienQuyetMa, chuanHoaMayChuChoS2, tachUngVien4TuCuaA, tachChuongTuCuaA, chuanTranGopBacCay,
} = require('./cay-va-vet');
const { chonBuocTatDinh } = require('./bo-chon');
const {
  traDoiChieuTienLeCuoi, anhXaHopDongKetQua, goiTrongSoRuiRoS4, goiBaoVeS6,
} = require('./tien-le-va-hop-dong');

async function chayPhaCuaVao(dauVao = {}, opts = {}) {
  const tenHang = String(dauVao.tenHang ?? '').trim();
  const moTa = String(dauVao.moTa ?? '').trim();
  const duKienGoc = (dauVao.duKien && typeof dauVao.duKien === 'object') ? dauVao.duKien : {};
  const goiDu = opts.goiDu !== false;
  const maxSuaVet = Number.isInteger(opts.maxSuaVet) && opts.maxSuaVet >= 0 ? opts.maxSuaVet : 1;
  const chonBuoc = typeof opts.chonBuoc === 'function' ? opts.chonBuoc : chonBuocTatDinh;
  const laBoChonTuyBien = typeof opts.chonBuoc === 'function';
  const s5 = napPhanVaiS5(opts);
  const phanVai = (ds) => ganVaiTroDanhSachCauHoi(ds, s5, { tenHang, moTa, dauVao });

  const dungPheu7Kenh = opts.dungPheu7Kenh === true;
  const dauBangBac4 = opts.dauBangBac4 === true;
  const gopBacCay = chuanTranGopBacCay(opts.gopBacCay);
  const gioiHanUngVien4 = Number.isInteger(Number(opts.gioiHanUngVien4)) && Number(opts.gioiHanUngVien4) >= 1
    ? Math.floor(Number(opts.gioiHanUngVien4))
    : 15;

  const phanNhom6DauVao = chuanMaNut(dauVao.phanNhom6DauVao || '');
  const nhom4DauVao = chuanMaNut(dauVao.nhom4DauVao || (phanNhom6DauVao ? phanNhom6DauVao.slice(0, 4) : ''));
  const cheDoBac = phanNhom6DauVao && phanNhom6DauVao.length >= 6
    ? 'T3'
    : (nhom4DauVao && nhom4DauVao.length === 4 ? 'T2' : 'T1');

  let truyVan = tenHang || moTa;
  let ketQuaB0 = null;
  let ketQuaCongB0 = null;
  let pheu = null;
  let duKienNoiBo = { ...duKienGoc };

  // 1. Bước B0 (S1 optional hook) + Cổng bản chất S1b & Phễu 7 kênh (khi bật ở T1)
  const boB0 = napBoChuanHoaB0(opts);
  const congBanChatS1b = dungPheu7Kenh && cheDoBac === 'T1' ? napCongBanChatS1b(opts) : null;
  if (boB0) {
    ketQuaB0 = await boB0({
      moTaKhach: `${tenHang} ${moTa}`.trim(),
      dinhDanhSan: dauVao.dinhDanhSan || null,
      thongSoZh: dauVao.thongSoZh || null,
      duLieuHoaChat: dauVao.duLieuHoaChat || null,
      tepAnhTemMay: dauVao.tepAnhTemMay || null,
      ...(dauVao.evidence !== undefined ? { evidence: dauVao.evidence } : {}),
      ...(dauVao.attributes !== undefined ? { attributes: dauVao.attributes } : {}),
    });
    const phaiDungB0Ngay = ketQuaB0
      && (ketQuaB0.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL'
        || (ketQuaB0.trangThaiB0 === 'THIEU_DU_KIEN_B0' && !congBanChatS1b));
    if (phaiDungB0Ngay) {
      const cauHoiB0 = phanVai(
        ketQuaB0.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL'
          ? (ketQuaB0.mauThuan || []).map((m, i) => ({
              khoa: m.truong || `mauThuanB0_${i + 1}`,
              noiDung: m.goiYCanXacNhan || `Phát hiện mâu thuẫn giữa mô tả (${m.loiKhach}) và mã hiệu (${m.bangChungModel}); vui lòng xác nhận bản chất hàng thật.`,
              vaiTroNguoiTraLoi: 'CHUYEN_VIEN_XNK',
              hinhThucThuThap: 'TAI_MSDS_CATALOG',
              canCuCau: [],
            }))
          : (ketQuaB0.thieuDuKienB0 || []).map((q, i) => ({
              khoa: `thieuB0_${i + 1}`,
              noiDung: q,
              canCuCau: [],
            })),
      );
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        maChot: null,
        cauHoi: cauHoiB0,
        lyDoDung: ketQuaB0.trangThaiB0,
        s5,
      });
      return { ketQuaSom: lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        lyDoDung: ketQuaB0.trangThaiB0,
        canFallbackDongCoCu: false,
        daChot: false,
        maChot: null,
        bacDaChungMinh: hopDong.bacDaChungMinh,
        ketQuaB0,
        mauThuan: ketQuaB0.mauThuan || [],
        cauHoi: cauHoiB0,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      }) };
    }
    if (ketQuaB0 && ketQuaB0.trangThaiB0 === 'DU_DINH_DANH') {
      if (ketQuaB0.cauTruyVanCuaA) truyVan = ketQuaB0.cauTruyVanCuaA;
      if (ketQuaB0.thuocTinhDaXacMinh && typeof ketQuaB0.thuocTinhDaXacMinh === 'object') {
        duKienNoiBo = { ...ketQuaB0.thuocTinhDaXacMinh, ...duKienNoiBo };
      }
    }
  }

  if (dungPheu7Kenh && cheDoBac === 'T1') {
    if (congBanChatS1b) {
      ketQuaCongB0 = loaiBoQuestionVi(await congBanChatS1b({
        ...dauVao,
        moTaKhach: `${tenHang} ${moTa}`.trim(),
        ...(ketQuaB0 ? { ketQuaB0 } : {}),
      }));
      if (ketQuaCongB0 && (ketQuaCongB0.tranBacChoPhep === 0 || ketQuaCongB0.choPhepTimUngVien === false)) {
        const cauHoiS1b = phanVai(chuanHoaCauHoiBuoc0(ketQuaCongB0));
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          maChot: null,
          cauHoi: cauHoiS1b,
          lyDoDung: 'THIEU_BAN_CHAT_BUOC_0',
          s5,
        });
        return { ketQuaSom: lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          lyDoDung: 'THIEU_BAN_CHAT_BUOC_0',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          ...(ketQuaB0 ? { ketQuaB0 } : {}),
          ketQuaCongB0,
          cauHoi: cauHoiS1b,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        }) };
      }
      if (typeof ketQuaCongB0?.cauTruyVanCuaA === 'string' && ketQuaCongB0.cauTruyVanCuaA.trim().length >= 2) {
        truyVan = ketQuaCongB0.cauTruyVanCuaA.trim();
      }
      if (ketQuaCongB0?.thuocTinhDaXacMinh && typeof ketQuaCongB0.thuocTinhDaXacMinh === 'object') {
        duKienNoiBo = { ...ketQuaCongB0.thuocTinhDaXacMinh, ...duKienNoiBo };
      }
    }

    const pheuFn = napPheuHopNhat(opts);
    if (pheuFn) {
      pheu = await pheuFn({ truyVan, ketQuaCongB0, gioiHanNhom: gioiHanUngVien4 });
    }
    // Trần 2 của cổng Bước 0 KHÔNG dừng ở đây (ADR-0016 trụ cột 1, mục 3: chỉ trần 0 mới chặn trước bậc 4).
    // Hàng có trần 2 vẫn vào bảng đấu bậc 4 với rổ ứng viên của phễu, rồi dừng ở bậc 4 như trần 4 (xem khối
    // "Trần bậc 4 của cổng bản chất S1b" bên dưới). Đo 12/12/2026 trên 250 ca chuẩn: 79 ca dừng ở trần 2,
    // cả 79 ca đều đã có nhóm đúng trong rổ phễu.
  }

  // 2. Bước S2 Hàng phức hợp & Bộ phận phụ thuộc máy chủ (Chú giải 2 Phần XVI)
  let ketQuaS2 = null;
  let nhom4TuS2 = null;
  const laHangPhucHop = (Array.isArray(dauVao.thanhPhan) && dauVao.thanhPhan.length > 1)
    || dauVao.dongGoiBanLe === true
    || dauVao.dongBoThaoRoi === true
    || dauVao.daChucNang === true;
  if (laHangPhucHop && opts.boQuaS2PhucHop !== true) {
    const cauTruc = nhanDienCauTruc(dauVao);
    if (cauTruc !== CAU_TRUC_LO_HANG.DON_LE) {
      const kqS2 = phanRaHangPhucHop(dauVao, { boQuaCo: true });
      ketQuaS2 = kqS2;
      if (kqS2.trangThai === 'TACH_DONG') {
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.TACH_DONG,
          maChot: null,
          reviewNeeded: true,
          reviewReasons: [`Hàng phức hợp (${kqS2.cauTruc}) cần tách ${kqS2.dongKhaiRieng.length} dòng khai riêng.`],
          lyDoDung: 'TACH_DONG_THEO_S2',
          s5,
        });
        return { ketQuaSom: lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.TACH_DONG,
          lyDoDung: 'TACH_DONG_THEO_S2',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          ketQuaS2: kqS2,
          dongKhaiRieng: kqS2.dongKhaiRieng,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        }) };
      }
      if (kqS2.trangThai === 'DUNG_HOI') {
        const dsCauS2 = Array.isArray(kqS2.cauHoi) ? kqS2.cauHoi : (kqS2.cauHoi ? [kqS2.cauHoi] : []);
        const cauHoiS2 = phanVai(dsCauS2.map((c, i) => ({
          khoa: c.khoa || `s2_${i + 1}`,
          noiDung: c.noiDung || String(c),
          luaChon: c.luaChon,
          canCuCau: (kqS2.trichDan || kqS2.trichDanLuat || []).map((t) => ({ idCau: t.idCau })).filter((t) => t.idCau),
        })));
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          maChot: null,
          cauHoi: cauHoiS2,
          lyDoDung: 'THIEU_DU_KIEN_S2',
          s5,
        });
        return { ketQuaSom: lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          lyDoDung: 'THIEU_DU_KIEN_S2',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          ketQuaS2: kqS2,
          cauHoi: cauHoiS2,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        }) };
      }
      if (kqS2.trangThai === 'CHOT' || kqS2.trangThai === 'GOP_MOT_MA') {
        if (kqS2.thanhPhanChinh?.ten) truyVan = kqS2.thanhPhanChinh.ten;
        if (kqS2.nhom4) nhom4TuS2 = chuanMaNut(kqS2.nhom4);
        if (kqS2.ma8) duKienNoiBo = { ...duKienNoiBo, chonNut: duKienNoiBo.chonNut || kqS2.ma8 };
      }
    }
  } else if (cheDoBac === 'T1' && chuanHoaMayChuChoS2(dauVao) && opts.boQuaS2PhucHop !== true) {
    // Bộ phận đơn lẻ có máy chủ ở T1: gọi xacDinhMayChuBoPhan theo Chú giải 2 Phần XVI (2a -> 2b -> 2c)
    const mayChuS2 = chuanHoaMayChuChoS2(dauVao);
    const kqBp = xacDinhMayChuBoPhan({ ...dauVao, mayChu: mayChuS2, duKienBoSung: duKienNoiBo }, { boQuaCo: true });
    ketQuaS2 = kqBp;
    if (kqBp && kqBp.trangThai === 'CHOT' && kqBp.nhom4) {
      nhom4TuS2 = chuanMaNut(kqBp.nhom4);
      if (kqBp.ma8) duKienNoiBo = { ...duKienNoiBo, chonNut: duKienNoiBo.chonNut || kqBp.ma8 };
    } else if (kqBp && kqBp.trangThai === 'DUNG_HOI' && kqBp.cauHoi) {
      const dsCauBp = Array.isArray(kqBp.cauHoi) ? kqBp.cauHoi : [kqBp.cauHoi];
      const cauHoiBp = phanVai(dsCauBp.map((c, i) => ({
        khoa: c.khoa || `s2_bp_${i + 1}`,
        noiDung: c.noiDung || String(c),
        luaChon: c.luaChon,
        canCuCau: (kqBp.trichDan || []).map((t) => ({ idCau: t.idCau })).filter((t) => t.idCau),
      })));
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        maChot: null,
        cauHoi: cauHoiBp,
        lyDoDung: 'THIEU_DU_KIEN_MAY_CHU_S2',
        s5,
      });
      return { ketQuaSom: lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.DUNG_HOI,
        lyDoDung: 'THIEU_DU_KIEN_MAY_CHU_S2',
        canFallbackDongCoCu: false,
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        ketQuaS2: kqBp,
        cauHoi: cauHoiBp,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      }) };
    }
  }
  const dauVaoBuoc = { ...dauVao, duKien: duKienNoiBo };
  const batCg2 = coBatBuocVetCg2Pxvi();
  const laBoPhanCg2 = batCg2 && xacDinhLaBoPhan(dauVao, ketQuaB0 || ketQuaCongB0 || dauVao.b0 || opts.b0 || null);
  const mayChuCg2 = laBoPhanCg2 ? chuanHoaMayChuChoS2(dauVao) : null;

  const pheuMa4HopLe = (pheu?.ungVien4So || [])
    .map((u) => rutMaNhom4TuId(u && typeof u === 'object' ? (u.ma4 ?? u.hs ?? u.id) : u))
    .filter((m) => m && chu(`bieu:${m}`) != null);

  // 3. Cửa A & kiểm độ phủ từ điển chương (chỉ áp ở T1 khi không đưa sẵn nhóm/phân nhóm)
  let cuaA = null;
  if (cheDoBac === 'T1') {
    if (dauVao.chuongDuKien && !kiemPhuTuDienChuong(dauVao.chuongDuKien)) {
      const ch2 = chuanChuong2(dauVao.chuongDuKien);
      const lyDo = `Chương ${ch2} chưa có từ điển tên thị trường; trả rõ chưa phủ để động cơ cũ xử lý.`;
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        maChot: null,
        reviewNeeded: true,
        reviewReasons: [lyDo],
        lyDoDung: lyDo,
        s5,
      });
      return { ketQuaSom: lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        lyDoDung: lyDo,
        canFallbackDongCoCu: true,
        chuongChuaPhu: [ch2],
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      }) };
    }

    const goiTimTriThuc = typeof opts.timTriThuc === 'function' ? opts.timTriThuc : timTriThuc;
    const daNoi = gomLoiKhach({ chatLieu: dauVao.chatLieu, congDung: dauVao.congDung, ...duKienNoiBo });
    cuaA = await (daNoi ? goiTimTriThuc(truyVan, { loiKhach: daNoi }) : goiTimTriThuc(truyVan));
    const chuongCham = tachChuongTuCuaA(
      cuaA,
      dauVao.chuongDuKien || (nhom4TuS2 ? nhom4TuS2.slice(0, 2) : null),
      dauVao.ungVien4 || [],
    );
    const coThucTheThiTruong = (cuaA.thucThe || []).some((e) => String(e.id || '').startsWith('thi-truong:'));
    const chuongChuaPhu = chuongCham.filter((ch) => !kiemPhuTuDienChuong(ch));
    const tatCaChuongChuaPhu = chuongCham.length > 0 && chuongChuaPhu.length === chuongCham.length;
    const boQuaThieuThiTruongViPheu = dungPheu7Kenh && pheuMa4HopLe.length > 0;
    if (!nhom4TuS2 && !coThucTheThiTruong && !boQuaThieuThiTruongViPheu && (tatCaChuongChuaPhu || (chuongCham.length === 0 && !cuaA.ketLuan))) {
      const lyDo = chuongChuaPhu.length
        ? `Các chương chạm được (${chuongChuaPhu.join(', ')}) chưa phủ từ điển tên thị trường; chuyển động cơ cũ trả lời.`
        : 'Cửa A chưa có từ điển tên thị trường khớp mô tả; chuyển động cơ cũ trả lời.';
      const hopDong = anhXaHopDongKetQua({
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        maChot: null,
        reviewNeeded: true,
        reviewReasons: [lyDo],
        lyDoDung: lyDo,
        s5,
      });
      return { ketQuaSom: lamSachPhanTram({
        phienBan: PHIEN_BAN_H4,
        cheDoBac,
        trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
        lyDoDung: lyDo,
        canFallbackDongCoCu: true,
        chuongChuaPhu,
        daChot: false,
        maChot: null,
        bacDaChungMinh: null,
        cuaA: { kichThuoc: cuaA.kichThuoc, soThucThe: (cuaA.thucThe || []).length, soCau: (cuaA.cau || []).length },
        vet: [],
        kiemVet: null,
        nhatKyGoi: [],
        hopDongKetQua: hopDong,
      }) };
    }

    // 3b. Đường 1 lượt từ Cửa A (chặn khi S2 đã khóa nhom4TuS2, hoặc khi bật phễu 7 kênh mà B0 < 8 hoặc phễu có nhóm khác;
    // riêng câu khách trùng y tên một mục từ điển đã đạt kiemVet thì phễu không chặn, xem giuKetLuanTrungTen)
    const tranB0 = ketQuaCongB0?.tranBacChoPhep ?? 8;
    const maKL4 = chiChuSo(cuaA?.ketLuan?.ma).slice(0, 4);
    const pheuCoNhomKhac = dungPheu7Kenh && maKL4.length === 4 && pheuMa4HopLe.some((m4) => m4 !== maKL4);
    const loiKhach = { chatLieu: dauVao.chatLieu, congDung: dauVao.congDung, ...duKienNoiBo };
    const chanMotLuotViPheuHoacB0 = dungPheu7Kenh && (tranB0 < 8 || pheuCoNhomKhac)
      && !giuKetLuanTrungTen(`${tenHang} ${moTa}`, cuaA?.ketLuan, loiKhach);
    if (
      !nhom4TuS2
      && cuaA.ketLuan
      && cuaA.ketLuan.ma
      && opts.boQuaKetLuanCuaA !== true
      && !laBoChonTuyBien
      && !chanMotLuotViPheuHoacB0
    ) {
      const maKL = chiChuSo(cuaA.ketLuan.ma);
      const mauThuanGD = laMauThuanGiaDinh(cuaA.ketLuan.giaDinh, `${tenHang} ${moTa}`, loiKhach);
      const phuThuocMayChu = timDongThamChieuMayChu(maKL).length > 0 && !chuanHoaMayChuChoS2(dauVao);
      const thieuDuKien = conThieuDuKienQuyetMa(`${tenHang} ${moTa}`, cuaA.ketLuan, loiKhach);
      if (!mauThuanGD && !phuThuocMayChu && !thieuDuKien && /^\d{8}$/.test(maKL)) {
        const vet1Luot = xayVetDayDuTuMa(maKL, { trichUuTien: cuaA.ketLuan.canCu || [] });
        const kv1 = kiemVet({
          vet: vet1Luot,
          ...(laBoPhanCg2 ? { laBoPhan: true, ...(mayChuCg2 ? { mayChu: mayChuCg2 } : {}) } : {}),
        });
        if (kv1.dat === true) {
          const doiChieuTienLe = traDoiChieuTienLeCuoi(maKL, dauVao, opts);
          const giaDinh = Array.isArray(cuaA.ketLuan.giaDinh) ? cuaA.ketLuan.giaDinh : [];
          let reviewNeeded = doiChieuTienLe.reviewNeeded === true;
          const reviewReasons = doiChieuTienLe.canhBao ? [doiChieuTienLe.canhBao] : [];
          // vet1Luot do máy dựng lại từ mã: kv1 đạt chỉ chứng minh đường đi trong biểu, không chứng minh mục từ điển đã được đối chiếu.
          // Dấu "đã kiểm vết" lấy từ vết của chính mục (ketLuan.daKiemVet); chưa đạt thì mã chỉ là dự kiến, chờ đối chiếu.
          const mucDatVet = cuaA.ketLuan.daKiemVet === true;
          if (!mucDatVet) {
            reviewNeeded = true;
            reviewReasons.push(`Mục từ điển "${cuaA.ketLuan.thucThe || maKL}" chưa đạt kiểm vết; vết kèm theo do máy dựng lại từ mã, phải đối chiếu chú giải trước khi chốt.`);
          }
          const ruiRoHaiQuan = opts.kemRuiRo !== false
            ? await goiTrongSoRuiRoS4(maKL, { dauVao, duKien: duKienNoiBo, tuyChonS4: opts.tuyChonS4 })
            : null;
          if (ruiRoHaiQuan?.trangThaiKhuyenNghi === 'CAN_SOAT_LAI_KHONG_TU_CHOT') {
            reviewNeeded = true;
            reviewReasons.push(ruiRoHaiQuan.loiKhuyenNghiepVu || 'Ma trận rủi ro S4 yêu cầu soát lại, không tự chốt.');
          }
          const hopDong = anhXaHopDongKetQua({
            trangThai: TRANG_THAI_H4.CHOT,
            maChot: maKL,
            vet: vet1Luot,
            ketQuaKiemVet: kv1,
            reviewNeeded,
            reviewReasons,
            giaDinh,
            s5,
          });
          const goiBaoVe = opts.kemGoiBaoVe === true
            ? goiBaoVeS6(maKL, { dauVao, duKien: duKienNoiBo, hopDong, kv: kv1, vet: vet1Luot, reviewNeeded: hopDong.review.needed })
            : null;
          return { ketQuaSom: lamSachPhanTram({
            phienBan: PHIEN_BAN_H4,
            cheDoBac,
            nguonQuyetDinh: mucDatVet ? 'CUA_A_MOT_LUOT_DA_KIEM_VET' : 'CUA_A_MOT_LUOT_CHUA_DAT_KIEM_VET',
            trangThai: TRANG_THAI_H4.CHOT,
            canFallbackDongCoCu: false,
            daChot: hopDong.daChot,
            maChot: maKL,
            bacDaChungMinh: hopDong.bacDaChungMinh,
            giaDinh,
            cauHoi: [],
            vet: vet1Luot,
            kiemVet: kv1,
            doiChieuTienLe,
            ruiRoHaiQuan,
            goiBaoVe,
            ...(ketQuaS2 ? { ketQuaS2 } : {}),
            nhatKyGoi: [],
            hopDongKetQua: hopDong,
          }) };
        }
      }
      if (mauThuanGD) {
        const cauHoiGD = phanVai([{
          khoa: 'xacNhanGiaDinhVatLieu',
          noiDung: `Mô tả hàng khác với giả định của mã ${maKL} (${(cuaA.ketLuan.giaDinh || []).join('; ')}). Vui lòng xác nhận vật liệu và công dụng thực tế để phân loại đúng nhóm 4 số.`,
          vaiTroNguoiTraLoi: 'NHA_CUNG_CAP',
          hinhThucThuThap: 'CHUP_TEM_NHAN',
          canCuCau: [{ idCau: `bieu:${maKL.slice(0, 4)}` }],
        }]);
        const hopDong = anhXaHopDongKetQua({
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          maChot: null,
          cauHoi: cauHoiGD,
          lyDoDung: 'MAU_THUAN_GIA_DINH_CUA_A',
          s5,
        });
        return { ketQuaSom: lamSachPhanTram({
          phienBan: PHIEN_BAN_H4,
          cheDoBac,
          trangThai: TRANG_THAI_H4.DUNG_HOI,
          lyDoDung: 'MAU_THUAN_GIA_DINH_CUA_A',
          canFallbackDongCoCu: false,
          daChot: false,
          maChot: null,
          bacDaChungMinh: null,
          cauHoi: cauHoiGD,
          vet: [],
          kiemVet: null,
          nhatKyGoi: [],
          hopDongKetQua: hopDong,
        }) };
      }
    }
  }

  // 4. Chuẩn bị danh sách ứng viên bậc 4 (Quy tắc 1) & hàng rào Chương 98
  let ungVien4Goc = [];
  if (nhom4DauVao) {
    ungVien4Goc = [nhom4DauVao.slice(0, 4)];
  } else if (nhom4TuS2) {
    ungVien4Goc = [nhom4TuS2.slice(0, 4)];
  } else if (Array.isArray(dauVao.ungVien4) && dauVao.ungVien4.length) {
    ungVien4Goc = [...new Set(dauVao.ungVien4.map(rutMaNhom4TuId).filter(Boolean))];
  } else if (cuaA) {
    ungVien4Goc = tachUngVien4TuCuaA(cuaA);
  }

  if (dungPheu7Kenh && cheDoBac === 'T1' && !nhom4TuS2 && pheuMa4HopLe.length > 0) {
    ungVien4Goc = [...new Set([...pheuMa4HopLe, ...ungVien4Goc])];
  }

  const loc98Dau = kiemKhungChuong98(ungVien4Goc, {
    query: `${tenHang} ${moTa}`.trim(),
    hoiChuong98: dauVao.hoiChuong98 === true,
  });
  const gioiHanCat = (dungPheu7Kenh || dauBangBac4) ? gioiHanUngVien4 : 5;
  let ungVien4 = [...new Set(loc98Dau.items.map((x) => x.hs.slice(0, 4)).filter((m) => chu(`bieu:${m}`) != null))].slice(0, gioiHanCat);

  // Tự chứng minh (mặc định TẮT, chỉ chạy khi opts.tuChungMinh === true): nhóm không đưa ra được câu luật gọi đúng tên
  // hàng thì thua nhóm có bằng chứng; còn nhiều nhóm thì đi thêm một bước. Chỉ thu hẹp rổ, không chọn mã.
  let ketQuaTuChungMinh = null;
  if (
    opts.tuChungMinh === true
    && ungVien4.length > 1
    && !nhom4DauVao
    && !nhom4TuS2
    && !(Array.isArray(dauVao.ungVien4) && dauVao.ungVien4.length)
  ) {
    try {
      const kqCM = await chungMinhRo({
        ungVien4,
        tenHang,
        moTa,
        truyVanB0: truyVan,
        ...(typeof opts.timThucThe === 'function' ? { timThucThe: opts.timThucThe } : {}),
      });
      ketQuaTuChungMinh = { ...kqCM, roTruoc: [...ungVien4] };
      const hopLe = kqCM.conLai.filter((m) => chu(`bieu:${m}`) != null);
      if (kqCM.apDung && hopLe.length >= 1) ungVien4 = hopLe;
    } catch (e) {
      ketQuaTuChungMinh = { apDung: false, loi: String((e && e.message) || e).slice(0, 200), roTruoc: [...ungVien4] };
    }
  }

  if (!ungVien4.length) {
    const lyDo = 'Không có nhóm 4 số ứng viên hợp lệ trong Biểu thuế.';
    const hopDong = anhXaHopDongKetQua({
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      maChot: null,
      reviewNeeded: true,
      reviewReasons: [lyDo],
      lyDoDung: lyDo,
      s5,
    });
    return { ketQuaSom: lamSachPhanTram({
      phienBan: PHIEN_BAN_H4,
      cheDoBac,
      trangThai: TRANG_THAI_H4.CHUA_DU_CAN_CU,
      lyDoDung: lyDo,
      canFallbackDongCoCu: true,
      daChot: false,
      maChot: null,
      bacDaChungMinh: null,
      hangRaoChuong98: loc98Dau,
      vet: [],
      kiemVet: null,
      nhatKyGoi: [],
      hopDongKetQua: hopDong,
    }) };
  }

  return {
    ctx: {
      tenHang, moTa, goiDu, maxSuaVet, chonBuoc, laBoChonTuyBien, s5, phanVai,
      dungPheu7Kenh, dauBangBac4, gopBacCay, phanNhom6DauVao, nhom4DauVao, cheDoBac, truyVan,
      ketQuaCongB0, pheu, duKienNoiBo, ketQuaS2, nhom4TuS2, dauVaoBuoc, cuaA, ungVien4, loc98Dau, ketQuaTuChungMinh,
      batCg2, laBoPhanCg2, mayChuCg2,
    },
  };
}

module.exports = { chayPhaCuaVao };
