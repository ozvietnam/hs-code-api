#!/usr/bin/env node
/**
 * Kiểm thử cho `scripts/ho-so-ma/nhan-ket-qua-m82.mjs` và trường `lyDoChuaChot` (#2533).
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LY_DO_CHUA_CHOT_M82,
  laDieuKienCoDinhNghiaHoacNguong,
  phanKieuDieuKienDongBieu,
  xacDinhLyDoChuaChot,
  doiChieuNhanKetQuaCacChuong,
} from './ho-so-ma/nhan-ket-qua-m82.mjs';
import {
  kiemNhomDocMotLan,
  dungBangVaKetQuaDocMotLan,
} from './ho-so-ma/doc-mot-lan.mjs';
import { kiemNhomDocMotLan as kiemNhomKhuon } from './ho-so-ma/khuon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
let failed = 0;

function runCase(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL ${name}: ${err.message}`);
    failed++;
  }
}

runCase('laDieuKienCoDinhNghiaHoacNguong nhận đúng định nghĩa dẫn nguồn và ngưỡng số, từ chối NGHIA_THUONG và công dụng dùng cho nhóm HS', () => {
  assert.equal(laDieuKienCoDinhNghiaHoacNguong({ mo: 'DINH_NGHIA_LUAT', kieu: 'GIA_TRI', trich: 'Thép không gỉ' }), true);
  assert.equal(laDieuKienCoDinhNghiaHoacNguong({ mo: 'MO_TA_HUONG_DAN', kieu: 'GIA_TRI', trich: '- - Dạng cation' }), true);
  assert.equal(laDieuKienCoDinhNghiaHoacNguong({ mo: 'NGUONG', kieu: 'SO', trich: 'Có trọng lượng trên 5 kg' }), true);
  assert.equal(laDieuKienCoDinhNghiaHoacNguong({ mo: 'NGHIA_THUONG', kieu: 'GIA_TRI', trich: '- Bộ bài' }), false);
  assert.equal(
    laDieuKienCoDinhNghiaHoacNguong({ mo: 'DINH_NGHIA_LUAT', kieu: 'GIA_TRI', trich: '- - Dùng cho xe thuộc nhóm 87.01' }),
    false,
  );
});

runCase('xacDinhLyDoChuaChot tách rạch ròi 3 giá trị NGHIA_THUONG, DIEM_MO_HO, CAN_DU_KIEN_KHACH và null khi ĐÚNG', () => {
  assert.deepEqual(LY_DO_CHUA_CHOT_M82, ['NGHIA_THUONG', 'DIEM_MO_HO', 'CAN_DU_KIEN_KHACH']);
  assert.equal(xacDinhLyDoChuaChot({ ketQua: 'ĐÚNG', dksChuaDong: [], dmhsMo: [] }), null);

  assert.equal(
    xacDinhLyDoChuaChot({
      ketQua: 'CHƯA ĐỦ DỮ KIỆN',
      dksChuaDong: [],
      dmhsMo: [{ id: 'mh:1', loaiMoHo: 'DA_CHUC_NANG_CHUC_NANG_CHINH' }],
      tenDong: '- Bộ bài',
    }),
    'DIEM_MO_HO',
  );

  assert.equal(
    xacDinhLyDoChuaChot({
      ketQua: 'CHƯA ĐỦ DỮ KIỆN',
      dksChuaDong: [{ id: 'dk:1', kieu: 'GIA_TRI', trich: 'Loại phù hợp để làm dàn lạnh máy điều hòa', cauHoi: 'Hàng có phù hợp để làm dàn lạnh không?' }],
      dmhsMo: [],
      tenDong: '- - - Loại phù hợp để làm dàn lạnh của máy điều hòa không khí',
    }),
    'CAN_DU_KIEN_KHACH',
  );

  assert.equal(
    xacDinhLyDoChuaChot({
      ketQua: 'CHƯA ĐỦ DỮ KIỆN',
      dksChuaDong: [{ id: 'dk:2', kieu: 'GIA_TRI', trich: 'Bộ bài', cauHoi: 'Sản phẩm có phải là bộ bài không?' }],
      dmhsMo: [],
      tenDong: '- Bộ bài',
    }),
    'NGHIA_THUONG',
  );
});

runCase('phanKieuDieuKienDongBieu gom đúng kiểu điều kiện công dụng dẫn chiếu mã HS', () => {
  assert.equal(
    phanKieuDieuKienDongBieu('- - Dùng cho xe thuộc nhóm 87.01', false),
    'CONG_DUNG_DAN_CHIEU_MA_HS',
  );
  assert.equal(
    phanKieuDieuKienDongBieu('- - - Loại dùng cho hàng hóa thuộc nhóm 84.15, 84.18, 84.50, 85.09 hoặc 85.16', false),
    'CONG_DUNG_DAN_CHIEU_MA_HS',
  );
  assert.equal(phanKieuDieuKienDongBieu('- - - Loại khác', true), 'LOAI_KHAC_PHAN_BU');
});

runCase('doiChieuNhanKetQuaCacChuong trên 73, 85, 87, 90 bắt đúng ca lệch công dụng nhóm HS giữa 87.08 và 85.01 (#2533)', () => {
  const kq = doiChieuNhanKetQuaCacChuong(['73', '85', '87', '90'], {
    luat: path.join(ROOT, 'data', 'luat-goc'),
    hoSo: path.join(ROOT, 'data', 'ho-so-ma'),
  });
  assert.equal(kq.danhSachChuong.length, 4);
  assert.ok(kq.tongLechQuyTac > 0, 'Phải phát hiện các dòng lệch quy tắc chuẩn trong 73, 85, 87, 90');

  const cdHs = kq.xungDotCungKieuDieuKien.find((x) => x.kieuDieuKien === 'CONG_DUNG_DAN_CHIEU_MA_HS');
  assert.ok(cdHs, 'Phải bắt được xung đột nhãn trên kiểu điều kiện CONG_DUNG_DAN_CHIEU_MA_HS');
  assert.equal(cdHs.viDuGhiDung.maSo, '87081010');
  assert.equal(cdHs.viDuGhiDung.ketQuaDangGhi, 'ĐÚNG');
  assert.equal(cdHs.viDuGhiChuaDu.chuong, '85');
  assert.equal(cdHs.viDuGhiChuaDu.ketQuaDangGhi, 'CHƯA ĐỦ DỮ KIỆN');
});

runCase('ca ngược kiemNhomDocMotLan: từ chối giá trị lyDoChuaChot lạ hoặc mâu thuẫn với ketQua', () => {
  const mauHopLe = {
    khuon: 'doc-mot-lan-nhom@1',
    nhom: {
      ma: '9401',
      nut: 'bieu:9401',
      ten: 'Ghế ngồi',
      nguoiDoc: 'gemini-4-hydrogen-tiered-xhigh',
      vanTayGoi: 'a'.repeat(64),
      canhTranh: [],
      khongCanhTranh: [],
    },
    dieuKien: [
      {
        id: 'hs:bieu:9401:8201',
        nut: 'bieu:9401',
        loai: 'DIEU_KIEN',
        ve: 1,
        phu: false,
        kieu: 'GIA_TRI',
        truc: 'loaiGhe',
        tap: ['ghe'],
        daTri: true,
        mo: 'NGHIA_THUONG',
        cauHoi: 'Có phải ghế không?',
        trich: 'Ghế ngồi',
        nguon: 'bieu:9401#1',
        vanTay: 'b'.repeat(64),
      },
    ],
    ma8: [
      {
        ma: 'bieu:94011000',
        ketQua: 'CHƯA ĐỦ DỮ KIỆN',
        lyDoChuaChot: 'LOAI_SAI',
        cauHoi: 'Có dùng cho máy bay không?',
      },
    ],
    diemMoHo: [],
  };
  const loiSaiEnum = kiemNhomDocMotLan(mauHopLe, '94', '9401');
  assert.ok(loiSaiEnum.some((e) => e.includes('lyDoChuaChot')), `Kỳ vọng báo lỗi lyDoChuaChot, nhận: ${loiSaiEnum.join('; ')}`);

  const mauDungNhungCoLyDoChuaChot = {
    ...mauHopLe,
    ma8: [
      {
        ma: 'bieu:94011000',
        ketQua: 'ĐÚNG',
        lyDoChuaChot: 'NGHIA_THUONG',
        cauHoi: null,
      },
    ],
  };
  const loiMauThuan = kiemNhomDocMotLan(mauDungNhungCoLyDoChuaChot, '94', '9401');
  assert.ok(loiMauThuan.some((e) => e.includes('lyDoChuaChot phải là null khi ketQua === "ĐÚNG"')));
  const loiKhuon = kiemNhomKhuon(mauHopLe, '94', '9401');
  assert.ok(loiKhuon.some((e) => e.includes('lyDoChuaChot')), 'khuon.mjs cũng phải bắt lỗi lyDoChuaChot');
  const loiKhuonMauThuan = kiemNhomKhuon(mauDungNhungCoLyDoChuaChot, '94', '9401');
  assert.ok(loiKhuonMauThuan.some((e) => e.includes('lyDoChuaChot phải là null khi ketQua === "ĐÚNG"')));
});

runCase('đồng nhất 100% giữa dungBangVaKetQuaDocMotLan và doiChieuNhanKetQuaCacChuong, bảo toàn lyDo và không gán nhầm NGHIA_THUONG cho 73066110', () => {
  const luat = path.join(ROOT, 'data', 'luat-goc');
  const hoSo = path.join(ROOT, 'data', 'ho-so-ma');
  const { maKetQua: ma73 } = dungBangVaKetQuaDocMotLan('73', { luat, hoSo, ghi: false });
  const ma8_73 = ma73.filter((x) => x.cap === 8);
  const kqDoiChieu73 = doiChieuNhanKetQuaCacChuong(['73'], { luat, hoSo });
  assert.equal(
    ma8_73.filter((x) => x.ketQua === 'ĐÚNG').length,
    kqDoiChieu73.danhSachChuong[0].chuanLaDung,
    'Số mã ĐÚNG giữa dungBangVaKetQuaDocMotLan và doiChieuNhanKetQuaCacChuong phải khớp 100%',
  );
  assert.ok(ma8_73.every((x) => typeof x.lyDo === 'string' && x.lyDo.trim().length > 0), 'Mọi ma8 phải có lyDo không rỗng');
  const m73066110 = ma8_73.find((x) => x.ma === 'bieu:73066110');
  assert.ok(m73066110);
  assert.notEqual(m73066110.lyDoChuaChot, 'NGHIA_THUONG', '73066110 không có điều kiện NGHIA_THUONG nên không được gán NGHIA_THUONG');

  const { maKetQua: ma85 } = dungBangVaKetQuaDocMotLan('85', { luat, hoSo, ghi: false });
  const ma8_85 = ma85.filter((x) => x.cap === 8);
  assert.ok(ma8_85.every((x) => typeof x.lyDo === 'string' && x.lyDo.trim().length > 0), 'Chương 85 phải bảo toàn/sinh đủ 100% lyDo');
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
