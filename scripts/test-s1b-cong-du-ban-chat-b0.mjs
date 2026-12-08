#!/usr/bin/env node
/**
 * Bo kiem thu doc lap cho don vi S1b: lib/tri-thuc/cong-ban-chat-b0.js (ADR-0016).
 *
 * Kiem chung theo TDD:
 * - Du 8 ca hop dong trong docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json
 * - Tinh khiet ham (khong dot bien dau vao, goi lap cung ket qua)
 * - Ca rong 2 ban chat (Viet, Trung, chuoi rong, model chua xac thuc)
 * - Tach bach chat lieu ban than hang hoa voi be mat doi tuong tac dong
 * - Dong co thieu cong suat W khong bi chan (DU_MO_TA_CHUAN_HAI_QUAN, tranBacChoPhep=8)
 * - Tam lot thieu chat lieu tran 4, bo mach thieu may chu tran 4 (CHUYEN_VIEN_XNK)
 * - Model thuc chung qua dinhDanhSan + khopModel, tem may tepAnhTemMay, hoa chat CAS
 * - Moi canCuCau trong cauHoiMoCua4So ton tai that trong data/luat-goc/
 * - Khong chua ky tu phan tram va khong dung thuoc tinh path tren URL (dung fileURLToPath)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { doc, docJson, boKiem } from './lib-luat.mjs';

const HIEN_TAI = fileURLToPath(new URL('.', import.meta.url));
const GOC = path.resolve(HIEN_TAI, '..');
const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-s1b-cong-du-ban-chat-b0');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const BON_NET = ['chatLieu', 'dangTonTaiKichThuoc', 'congDung', 'cachLamViec'];
const VAI_TRO_HOP_LE = new Set(['KHACH_MUA', 'NHA_CUNG_CAP', 'CHUYEN_VIEN_XNK']);
const HINH_THUC_HOP_LE = new Set(['CHON_1_CHAM', 'CHUP_TEM_NHAN', 'TAI_MSDS_CATALOG', 'NHAP_THONG_SO_SO']);
const BAC_CAU_HOI_HOP_LE = new Set([0, 2, 4]);

const ghimToaDo = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));
const tapLuat = ghimToaDo.nap();
const tonTaiIdCau = (id) => typeof id === 'string' && (tapLuat.cau.has(id) || tapLuat.van.has(id));

const mod = require(path.join(GOC, 'lib/tri-thuc/cong-ban-chat-b0.js'));
const { danhGiaDuBanChatB0, TRANG_THAI_BAN_CHAT_B0, BON_NET_HINH_DUNG } = mod;

// 1. Kiem xuat thanh phan chuan
kiem(
  'Xuat du danhGiaDuBanChatB0, TRANG_THAI_BAN_CHAT_B0, BON_NET_HINH_DUNG',
  typeof danhGiaDuBanChatB0 === 'function' &&
    TRANG_THAI_BAN_CHAT_B0?.RONG_CA_HAI_BAN_CHAT === 'RONG_CA_HAI_BAN_CHAT' &&
    TRANG_THAI_BAN_CHAT_B0?.DU_DINH_HUONG_2_4_SO === 'DU_DINH_HUONG_2_4_SO' &&
    TRANG_THAI_BAN_CHAT_B0?.DU_MO_TA_CHUAN_HAI_QUAN === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    Array.isArray(BON_NET_HINH_DUNG) &&
    BON_NET.every((k) => BON_NET_HINH_DUNG.includes(k))
);

// Ham kiem tra cau truc chuan cho moi ket qua
function kiemCauTrucKetQua(nhan, kq) {
  const duNet = BON_NET.every((n) => typeof kq?.bonNetHinhDung?.[n] === 'boolean');
  const khongChotMa = !kq?.hsCode && !kq?.maHsChot && !kq?.ketLuan;
  const dsHoi = Array.isArray(kq?.cauHoiMoCua4So) ? kq.cauHoiMoCua4So : [];
  const dsGoiY = Array.isArray(kq?.goiYBoSungMoTaHaiQuan) ? kq.goiYBoSungMoTaHaiQuan : [];

  let cauHoiHopLe = dsHoi.length <= 2;
  for (const h of dsHoi) {
    if (
      !BAC_CAU_HOI_HOP_LE.has(h?.mucTieuBac) ||
      typeof h?.questionVi !== 'string' ||
      !h.questionVi.trim() ||
      !VAI_TRO_HOP_LE.has(h?.vaiTroNguoiTraLoi) ||
      !HINH_THUC_HOP_LE.has(h?.hinhThucThuThap) ||
      !Array.isArray(h?.canCuCau) ||
      h.canCuCau.length === 0 ||
      !h.canCuCau.every(tonTaiIdCau)
    ) {
      cauHoiHopLe = false;
    }
  }

  const nhatQuanTran = kq?.tranBacChoPhep === 0
    ? (kq.choPhepTimUngVien === false && kq.cauTruyVanCuaA === null && dsHoi.length >= 1)
    : (kq.choPhepTimUngVien === true && typeof kq.cauTruyVanCuaA === 'string' && kq.cauTruyVanCuaA.trim().length > 0);

  const goiYHopLe = (!kq?.veDuocSanPham && kq?.choPhepTimUngVien)
    ? dsGoiY.length >= 1 && dsGoiY.every((g) => typeof g === 'string' && g.trim().length > 0)
    : Array.isArray(kq?.goiYBoSungMoTaHaiQuan);

  kiem(
    `${nhan}: cau truc chuan, khong chot ma HS, nhat quan tran bac va idCau that`,
    duNet && khongChotMa && cauHoiHopLe && nhatQuanTran && goiYHopLe,
    JSON.stringify({
      duNet,
      khongChotMa,
      cauHoiHopLe,
      nhatQuanTran,
      goiYHopLe,
      trangThaiBanChat: kq?.trangThaiBanChat,
      tranBacChoPhep: kq?.tranBacChoPhep,
      cauTruyVanCuaA: kq?.cauTruyVanCuaA,
      dsHoi,
    })
  );
}

// 2-9. Kiem du 8 ca hop dong mau
const mauJson = docJson('docs/hop-dong/mau/s1b-cong-du-ban-chat-buoc-0.json');
for (const ca of mauJson.mau || []) {
  const kq = danhGiaDuBanChatB0(ca.dauVao);
  kiemCauTrucKetQua(`Hop dong [${ca.ten}]`, kq);
  const kv = ca.kyVong;
  const khopChinh =
    kq.trangThaiBanChat === kv.trangThaiBanChat &&
    kq.veDuocSanPham === kv.veDuocSanPham &&
    kq.tranBacChoPhep === kv.tranBacChoPhep &&
    kq.choPhepTimUngVien === kv.choPhepTimUngVien &&
    kq.cauTruyVanCuaA === kv.cauTruyVanCuaA;
  const khopVaiTro = kv.vaiTroHoiKyVong == null
    ? true
    : kq.cauHoiMoCua4So?.[0]?.vaiTroNguoiTraLoi === kv.vaiTroHoiKyVong;
  kiem(
    `Hop dong [${ca.ten}]: khop trangThaiBanChat, veDuocSanPham, tranBacChoPhep, cauTruyVanCuaA, vaiTroHoi`,
    khopChinh && khopVaiTro,
    JSON.stringify({ nhan: kq, kyVong: kv })
  );
}

// 10. Tinh khiet: khong dot bien dau vao & tat dinh (deterministic)
const dauVaoGoc = {
  moTaKhach: 'Dung dịch tẩy rửa bề mặt kim loại công nghiệp đóng can 20 lít',
  ketQuaB0: {
    tenBanChatVi: 'chế phẩm tẩy rửa bề mặt kim loại dạng lỏng can 20 lít',
    trangThaiB0: 'DU_DINH_DANH',
    thuocTinhDaXacMinh: {
      physicalForm: 'dạng lỏng',
      packaging: 'can 20 lít',
    },
    cauTruyVanCuaA: 'chế phẩm tẩy rửa bề mặt',
  },
  thongSoZh: { specs: '用途：金属表面清洗；包装：20L桶' },
};
const banChupTruoc = JSON.stringify(dauVaoGoc);
const kqLan1 = danhGiaDuBanChatB0(dauVaoGoc);
const kqLan2 = danhGiaDuBanChatB0(dauVaoGoc);
const banChupSau = JSON.stringify(dauVaoGoc);
kiem(
  'Tinh khiet: khong dot bien tham so dau vao va cho ket qua giong het nhau giua cac lan goi',
  banChupTruoc === banChupSau && JSON.stringify(kqLan1) === JSON.stringify(kqLan2)
);

// 11. Ca rong 2 ban chat voi chuoi rong / null / danh tu chung chung (khong truyen ketQuaB0)
const kqRongNull = danhGiaDuBanChatB0(null);
const kqRongChuoi = danhGiaDuBanChatB0('   ');
const kqRongDanhTu = danhGiaDuBanChatB0('Phụ kiện hàng mẫu');
kiemCauTrucKetQua('Rong null', kqRongNull);
kiemCauTrucKetQua('Rong chuoi trang', kqRongChuoi);
kiemCauTrucKetQua('Rong danh tu chung (khong ketQuaB0)', kqRongDanhTu);
kiem(
  'Rong 2 ban chat (null, chuoi trang, Phu kien hang mau) deu tra tranBacChoPhep=0',
  kqRongNull.trangThaiBanChat === 'RONG_CA_HAI_BAN_CHAT' &&
    kqRongNull.tranBacChoPhep === 0 &&
    kqRongChuoi.trangThaiBanChat === 'RONG_CA_HAI_BAN_CHAT' &&
    kqRongChuoi.tranBacChoPhep === 0 &&
    kqRongDanhTu.trangThaiBanChat === 'RONG_CA_HAI_BAN_CHAT' &&
    kqRongDanhTu.tranBacChoPhep === 0
);

// 12. Ca tieng Trung rong 2 ban chat khong co ketQuaB0 -> NHA_CUNG_CAP
const kqZhRong = danhGiaDuBanChatB0('配件 耗材');
kiemCauTrucKetQua('Tieng Trung rong (khong ketQuaB0)', kqZhRong);
kiem(
  'Tieng Trung rong (khong ketQuaB0) dung tran 0 va hoi NHA_CUNG_CAP',
  kqZhRong.trangThaiBanChat === 'RONG_CA_HAI_BAN_CHAT' &&
    kqZhRong.tranBacChoPhep === 0 &&
    kqZhRong.choPhepTimUngVien === false &&
    kqZhRong.cauHoiMoCua4So[0]?.vaiTroNguoiTraLoi === 'NHA_CUNG_CAP'
);

// 13. Ca tieng Trung co du thong tin qua thongSoZh (khong ketQuaB0)
const kqZhDu = danhGiaDuBanChatB0({
  moTaKhach: '常闭型电磁阀',
  thongSoZh: {
    specs: '材质：黄铜；接口尺寸：G1/2；电压：DC24V；功能：流体通断控制',
  },
});
kiemCauTrucKetQua('Tieng Trung du thong so', kqZhDu);
kiem(
  'Tieng Trung du thong so qua extractZhSpecs -> DU_MO_TA_CHUAN_HAI_QUAN, tranBacChoPhep=8',
  kqZhDu.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    kqZhDu.tranBacChoPhep === 8 &&
    kqZhDu.choPhepTimUngVien === true &&
    kqZhDu.bonNetHinhDung.chatLieu === true &&
    kqZhDu.bonNetHinhDung.cachLamViec === true
);

// 14. Ca dung dich tay rua be mat kim loai can 20 lit (khong ketQuaB0) -> tach bach chat lieu vs be mat tac dong
const kqDungDichTuDong = danhGiaDuBanChatB0('Dung dịch tẩy rửa bề mặt kim loại công nghiệp đóng can 20 lít');
kiemCauTrucKetQua('Dung dich can 20 lit (khong ketQuaB0)', kqDungDichTuDong);
kiem(
  'Dung dich tay rua be mat kim loai can 20 lit: chatLieu=false, dangTonTaiKichThuoc=true, congDung=true, tranBacChoPhep=8',
  kqDungDichTuDong.bonNetHinhDung.chatLieu === false &&
    kqDungDichTuDong.bonNetHinhDung.dangTonTaiKichThuoc === true &&
    kqDungDichTuDong.bonNetHinhDung.congDung === true &&
    kqDungDichTuDong.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    kqDungDichTuDong.tranBacChoPhep === 8 &&
    kqDungDichTuDong.choPhepTimUngVien === true
);

// 15. Tach bach chat lieu voi doi tuong tac dong tren mui khoan go
const kqMuiKhoan = danhGiaDuBanChatB0('Mũi khoan gỗ đường kính 10mm');
kiemCauTrucKetQua('Mui khoan go (tach bach chat lieu)', kqMuiKhoan);
kiem(
  'Mui khoan go duong kinh 10mm: go la doi tuong khoan (congDung=true), chatLieu=false, tranBacChoPhep=4',
  kqMuiKhoan.bonNetHinhDung.chatLieu === false &&
    kqMuiKhoan.bonNetHinhDung.dangTonTaiKichThuoc === true &&
    kqMuiKhoan.bonNetHinhDung.congDung === true &&
    kqMuiKhoan.trangThaiBanChat === 'DU_DINH_HUONG_2_4_SO' &&
    kqMuiKhoan.tranBacChoPhep === 4
);

// 16. Dong co thieu cong suat W (khong truyen ketQuaB0) KHONG bi chuanHoaB0 chan
const kqDongCo = danhGiaDuBanChatB0('Động cơ điện một chiều 24V vỏ nhôm');
kiemCauTrucKetQua('Dong co thieu W (khong ketQuaB0)', kqDongCo);
kiem(
  'Dong co thieu cong suat W (khong ketQuaB0) van mo thong DU_MO_TA_CHUAN_HAI_QUAN, tranBacChoPhep=8',
  kqDongCo.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    kqDongCo.tranBacChoPhep === 8 &&
    kqDongCo.choPhepTimUngVien === true &&
    kqDongCo.bonNetHinhDung.chatLieu === true &&
    kqDongCo.bonNetHinhDung.cachLamViec === true &&
    kqDongCo.cauTruyVanCuaA.includes('động cơ')
);

// 17. Tam lot thieu chat lieu (khong ketQuaB0) -> tran 4, NHA_CUNG_CAP
const kqTamLot = danhGiaDuBanChatB0('Tấm lót chống trượt sàn xưởng kích thước 500x300x5mm');
kiemCauTrucKetQua('Tam lot thieu chat lieu (khong ketQuaB0)', kqTamLot);
kiem(
  'Tam lot thieu chat lieu (khong ketQuaB0) -> DU_DINH_HUONG_2_4_SO, tranBacChoPhep=4, NHA_CUNG_CAP',
  kqTamLot.trangThaiBanChat === 'DU_DINH_HUONG_2_4_SO' &&
    kqTamLot.tranBacChoPhep === 4 &&
    kqTamLot.choPhepTimUngVien === true &&
    kqTamLot.bonNetHinhDung.chatLieu === false &&
    kqTamLot.cauHoiMoCua4So[0]?.vaiTroNguoiTraLoi === 'NHA_CUNG_CAP'
);

// 18. Bo mach thieu may chu (khong ketQuaB0) -> tran 4, CHUYEN_VIEN_XNK
const kqBoMach = danhGiaDuBanChatB0('Bo mạch điện tử điều khiển thay thế kích thước 120x80mm');
kiemCauTrucKetQua('Bo mach thieu may chu (khong ketQuaB0)', kqBoMach);
kiem(
  'Bo mach thieu may chu (khong ketQuaB0) -> DU_DINH_HUONG_2_4_SO, tranBacChoPhep=4, CHUYEN_VIEN_XNK',
  kqBoMach.trangThaiBanChat === 'DU_DINH_HUONG_2_4_SO' &&
    kqBoMach.tranBacChoPhep === 4 &&
    kqBoMach.choPhepTimUngVien === true &&
    kqBoMach.cauHoiMoCua4So[0]?.vaiTroNguoiTraLoi === 'CHUYEN_VIEN_XNK'
);

// 19. Bo mach da ro may chu + chat lieu nen -> mo thong bac 8, veDuocSanPham=true
const kqBoMachCoMayChu = danhGiaDuBanChatB0(
  'Bo mạch điện tử điều khiển thay thế bằng sợi thủy tinh epoxy FR4 kích thước 120x80mm dùng cho máy nén khí trục vít'
);
kiemCauTrucKetQua('Bo mach ro may chu va chat lieu', kqBoMachCoMayChu);
kiem(
  'Bo mach da ro may chu va chat lieu -> DU_MO_TA_CHUAN_HAI_QUAN, tranBacChoPhep=8, veDuocSanPham=true',
  kqBoMachCoMayChu.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    kqBoMachCoMayChu.tranBacChoPhep === 8 &&
    kqBoMachCoMayChu.veDuocSanPham === true
);

// 20. Ca model thuc chung qua dinhDanhSan + khopModel
const kqModelThucChung = danhGiaDuBanChatB0({
  moTaKhach: 'Hàng model GA22',
  dinhDanhSan: {
    frame: {
      chuong: '84',
      thuongHieu: 'Atlas Copco',
      model: 'GA22',
      truong: {
        nguyenLyHoatDong: 'máy nén khí trục vít có dầu',
        chucNangChinh: 'cung cấp khí nén công nghiệp',
      },
    },
    xacMinh: {
      muc: 'VERIFIED',
      nguon: [
        {
          loai: 'nsx',
          url: 'https://www.atlascopco.com/ga22',
          trich: 'Atlas Copco GA22 rotary screw air compressor',
        },
      ],
    },
  },
});
kiemCauTrucKetQua('Model thuc chung dinhDanhSan', kqModelThucChung);
kiem(
  'Model thuc chung qua dinhDanhSan + khopModel khong bi chan o buoc 0',
  kqModelThucChung.trangThaiBanChat !== 'RONG_CA_HAI_BAN_CHAT' &&
    kqModelThucChung.tranBacChoPhep >= 4 &&
    kqModelThucChung.choPhepTimUngVien === true &&
    kqModelThucChung.bonNetHinhDung.cachLamViec === true
);

// 21. Ca gan ma model gia nhung khong co nguon xac minh va danh tu rong -> van chan tran 0
const kqModelGia = danhGiaDuBanChatB0('Phụ kiện model Z9999');
kiemCauTrucKetQua('Model chua thuc chung tren danh tu rong', kqModelGia);
kiem(
  'Model khong co bang chung tren danh tu rong van bi chan tran 0',
  kqModelGia.trangThaiBanChat === 'RONG_CA_HAI_BAN_CHAT' &&
    kqModelGia.tranBacChoPhep === 0 &&
    kqModelGia.choPhepTimUngVien === false &&
    kqModelGia.cauTruyVanCuaA === null
);

// 22. Ca bo sung du lieu tu anh tem may tepAnhTemMay
const kqTemMay = danhGiaDuBanChatB0({
  moTaKhach: 'Động cơ điện xoay chiều 3 pha',
  tepAnhTemMay: [
    {
      tenTep: 'nameplate.jpg',
      loaiAnh: 'nameplate',
      chuDocDuoc: 'MODEL Y2-132S VOLTAGE 380V 50Hz',
      thongSoDocDuoc: {
        material: 'gang đúc',
        voltage: '380V',
        frequency: '50Hz',
      },
    },
  ],
});
kiemCauTrucKetQua('Tem may tepAnhTemMay', kqTemMay);
kiem(
  'Tem may tepAnhTemMay bo sung material va thong so dien -> DU_MO_TA_CHUAN_HAI_QUAN, tran 8',
  kqTemMay.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    kqTemMay.tranBacChoPhep === 8 &&
    kqTemMay.bonNetHinhDung.chatLieu === true &&
    kqTemMay.bonNetHinhDung.cachLamViec === true
);

// 23. Ca hoa chat co ten hoa hoc va CAS (khong dung ky tu phan tram)
const kqHoaChat = danhGiaDuBanChatB0({
  moTaKhach: 'Dung môi etyl axetat độ tinh khiết 99,5 phan tram đóng phuy 180 kg',
  duLieuHoaChat: {
    cas: '141-78-6',
    tenHoaHoc: 'Ethyl acetate',
    doTinhKhiet: '99,5 phan tram',
    trangThaiVatLy: 'chất lỏng',
  },
});
kiemCauTrucKetQua('Hoa chat CAS va ten hoa hoc', kqHoaChat);
kiem(
  'Hoa chat co tenHoaHoc, CAS va quy cach dong phuy -> DU_MO_TA_CHUAN_HAI_QUAN, tran 8',
  kqHoaChat.trangThaiBanChat === 'DU_MO_TA_CHUAN_HAI_QUAN' &&
    kqHoaChat.tranBacChoPhep === 8 &&
    kqHoaChat.bonNetHinhDung.chatLieu === true &&
    kqHoaChat.bonNetHinhDung.dangTonTaiKichThuoc === true
);

// 24. Ca chi co 1 net vat lieu yeu (khong dang ton tai, khong cong dung) -> tran 2
const kqChiChatLieu = danhGiaDuBanChatB0('Nhựa POM');
kiemCauTrucKetQua('Chi co 1 net chat lieu', kqChiChatLieu);
kiem(
  'Chi co 1 net chat lieu -> DU_DINH_HUONG_2_4_SO, tranBacChoPhep=2, choPhepTimUngVien=true',
  kqChiChatLieu.trangThaiBanChat === 'DU_DINH_HUONG_2_4_SO' &&
    kqChiChatLieu.tranBacChoPhep === 2 &&
    kqChiChatLieu.choPhepTimUngVien === true &&
    kqChiChatLieu.bonNetHinhDung.chatLieu === true
);

// 25. Kiem ve sinh ma nguon: 0 ky tu phan tram va 0 truy cap path URL trong ca 2 tep
const maNguonJs = doc('lib/tri-thuc/cong-ban-chat-b0.js');
const maNguonTest = doc('scripts/test-s1b-cong-du-ban-chat-b0.mjs');
const tepHienTai = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
const CAM_URL_PROP = '.' + ['path', 'name'].join('');
kiem(
  'Ve sinh ma nguon: 0 ky tu phan tram va 0 truy cap thuoc tinh cam tren URL trong ca 2 tep',
  !maNguonJs.includes(KY_TU_PHAN_TRAM) &&
    !maNguonTest.includes(KY_TU_PHAN_TRAM) &&
    !tepHienTai.includes(CAM_URL_PROP)
);

xong();
