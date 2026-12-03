#!/usr/bin/env node
/**
 * Kiểm thử cho `scripts/ho-so-ma/nhan-ket-qua-m82.mjs` và trường `lyDoChuaChot` (#2533).
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './ho-so-ma/cong.mjs';
import { napBieuMeta } from './ho-so-ma/bang-anh-em.mjs';
import {
  LY_DO_CHUA_CHOT_M82,
  laDieuKienCoDinhNghiaHoacNguong,
  phanKieuDieuKienDongBieu,
  xacDinhLyDoChuaChot,
  doiChieuNhanKetQuaCacChuong,
  kiemChiThemLyDoChuaChot,
  themLyDoChuaChotVaoDongChuaDu,
  danhGiaChamToiUngVien,
  thuHamUngVienTrenKho,
} from './ho-so-ma/nhan-ket-qua-m82.mjs';
import {
  kiemNhomDocMotLan,
  dungBangVaKetQuaDocMotLan,
} from './ho-so-ma/doc-mot-lan.mjs';
import { kiemNhomDocMotLan as kiemNhomKhuon } from './ho-so-ma/khuon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LUAT_SHARED = path.join(ROOT, 'data', 'luat-goc');
const HO_SO_SHARED = path.join(ROOT, 'data', 'ho-so-ma');
const L_SHARED = napLuatCong(LUAT_SHARED);
const BIEU_META_SHARED = napBieuMeta(LUAT_SHARED);
const CHUONG_AGY_12 = ['34', '39', '40', '48', '56', '71', '76', '83', '84', '94', '95', '96'];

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
  const { maKetQua: ma73 } = dungBangVaKetQuaDocMotLan('73', { luat: LUAT_SHARED, hoSo: HO_SO_SHARED, ghi: false, L: L_SHARED, bieuMeta: BIEU_META_SHARED });
  const ma8_73 = ma73.filter((x) => x.cap === 8);
  const kqDoiChieu73 = doiChieuNhanKetQuaCacChuong(['73'], { luat: LUAT_SHARED, hoSo: HO_SO_SHARED, L: L_SHARED, bieuMeta: BIEU_META_SHARED });
  assert.equal(
    ma8_73.filter((x) => x.ketQua === 'ĐÚNG').length,
    kqDoiChieu73.danhSachChuong[0].chuanLaDung,
    'Số mã ĐÚNG giữa dungBangVaKetQuaDocMotLan và doiChieuNhanKetQuaCacChuong phải khớp 100%',
  );
  assert.ok(ma8_73.every((x) => typeof x.lyDo === 'string' && x.lyDo.trim().length > 0), 'Mọi ma8 phải có lyDo không rỗng');
  const m73066110 = ma8_73.find((x) => x.ma === 'bieu:73066110');
  assert.ok(m73066110);
  assert.notEqual(m73066110.lyDoChuaChot, 'NGHIA_THUONG', '73066110 không có điều kiện NGHIA_THUONG nên không được gán NGHIA_THUONG');

  const { maKetQua: ma85 } = dungBangVaKetQuaDocMotLan('85', { luat: LUAT_SHARED, hoSo: HO_SO_SHARED, ghi: false, L: L_SHARED, bieuMeta: BIEU_META_SHARED });
  const ma8_85 = ma85.filter((x) => x.cap === 8);
  assert.ok(ma8_85.every((x) => typeof x.lyDo === 'string' && x.lyDo.trim().length > 0), 'Chương 85 phải bảo toàn/sinh đủ 100% lyDo');
});

runCase('ca ngược kiemChiThemLyDoChuaChot (#2543): bắt ngay mọi thay đổi ngoài trường mới lyDoChuaChot trên dòng CHƯA ĐỦ DỮ KIỆN', () => {
  const goc = {
    khuon: 'doc-mot-lan-nhom@1',
    nhom: { ma: '3901', nut: 'bieu:3901', ten: 'Các polyme từ etylen, dạng nguyên sinh' },
    dieuKien: [{ id: 'hs:bieu:3901:8101' }],
    ma6: [{ ma: 'bieu:390110', ketQua: 'ĐÚNG', lyDo: 'Đủ luật' }],
    ma8: [
      {
        ma: 'bieu:39011012',
        so: '39011012',
        chuoiCha: ['bieu:3901', 'bieu:390110', 'bieu:3901101'],
        ketQua: 'CHƯA ĐỦ DỮ KIỆN',
        cauHoi: 'Hàng ở dạng lỏng/nhão có phải là LLDPE không?',
        canCu: [{ idCau: 'bieu:39011012#1', trich: 'Polyetylen' }],
        lyDo: 'Cần xác minh theo SEN.',
      },
      {
        ma: 'bieu:40161010',
        ketQua: 'ĐÚNG',
        cauHoi: null,
        canCu: [{ idCau: 'bieu:40161010#1', trich: 'Lót, đệm' }],
        lyDo: 'Người đọc đã chốt ĐÚNG.',
      },
    ],
    diemMoHo: [],
  };

  const sauDungChuan = JSON.parse(JSON.stringify(goc));
  sauDungChuan.ma8[0] = {
    ma: 'bieu:39011012',
    so: '39011012',
    chuoiCha: ['bieu:3901', 'bieu:390110', 'bieu:3901101'],
    ketQua: 'CHƯA ĐỦ DỮ KIỆN',
    lyDoChuaChot: 'DIEM_MO_HO',
    cauHoi: 'Hàng ở dạng lỏng/nhão có phải là LLDPE không?',
    canCu: [{ idCau: 'bieu:39011012#1', trich: 'Polyetylen' }],
    lyDo: 'Cần xác minh theo SEN.',
  };
  const kqOk = kiemChiThemLyDoChuaChot(goc, sauDungChuan, '39/3901.json');
  assert.equal(kqOk.ok, true);
  assert.equal(kqOk.soKhacBietNgoaiTruongMoi, 0);
  assert.equal(kqOk.soDongDaThemMa8, 1);

  // Lỗi 1: Làm mất trường cũ `so`, `chuoiCha` hoặc làm `cauHoi` thành null (đúng lỗi #2543 vòng 1)
  const matTruongCu = JSON.parse(JSON.stringify(sauDungChuan));
  delete matTruongCu.ma8[0].so;
  matTruongCu.ma8[0].cauHoi = null;
  const kqMatTruong = kiemChiThemLyDoChuaChot(goc, matTruongCu, '39/3901.json');
  assert.equal(kqMatTruong.ok, false);
  assert.ok(kqMatTruong.soKhacBietNgoaiTruongMoi > 0);

  // Lỗi 2: Lật `ketQua` của dòng ĐÚNG sang CHƯA ĐỦ DỮ KIỆN (đúng lỗi lật 866 dòng #2543 vòng 1)
  const latNhan = JSON.parse(JSON.stringify(sauDungChuan));
  latNhan.ma8[1].ketQua = 'CHƯA ĐỦ DỮ KIỆN';
  latNhan.ma8[1].lyDoChuaChot = 'NGHIA_THUONG';
  const kqLatNhan = kiemChiThemLyDoChuaChot(goc, latNhan, '40/4016.json');
  assert.equal(kqLatNhan.ok, false);

  // Lỗi 3: Tự ý thêm `lyDoChuaChot: null` vào dòng ĐÚNG (trái yêu cầu chỉ thêm vào dòng CHƯA ĐỦ DỮ KIỆN)
  const themVaoDongDung = JSON.parse(JSON.stringify(sauDungChuan));
  themVaoDongDung.ma8[1].lyDoChuaChot = null;
  const kqThemDongDung = kiemChiThemLyDoChuaChot(goc, themVaoDongDung, '40/4016.json');
  assert.equal(kqThemDongDung.ok, false);
});

runCase('themLyDoChuaChotVaoDongChuaDu chế độ thử khô (ghi: false, không đòi kho phải có sẵn lyDoChuaChot) và hàm ứng viên chạm tới (#2543)', () => {
  // 1. Thử khô trên Chương 39 & 40: không sửa tệp trên đĩa, không đòi kho phải có sẵn lyDoChuaChot, chứng minh 0 khác biệt ngoài trường mới
  const dryRun = themLyDoChuaChotVaoDongChuaDu(['39', '40'], {
    luat: LUAT_SHARED,
    hoSo: HO_SO_SHARED,
    ghi: false,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(dryRun.soKhacBietNgoaiTruongMoi, 0);
  assert.ok(dryRun.tongMa8DungGiuNguyen > 0 && dryRun.tongMa8ChuaDu > 0);

  // 2. Kiểm đúng 3 ca QT làm tay cho hàm ứng viên "chạm tới" trên nhóm vàng 40.16 (#2543#issuecomment-7251186180)
  const dmh40Mo = fs
    .readFileSync(path.join(HO_SO_SHARED, 'doc-mot-lan/40/diem-mo-ho.jsonl'), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .filter((x) => x?.chotNguoiDoc?.ketLuanCuoi === 'CHƯA ĐỦ DỮ KIỆN');

  // - 4016.99.20: trước #2551 (mh:4016:01..06) ra ĐÚNG; sau #2551 (thêm mh:4016:07 còn mở có trích tiêu đề cha bieu:401699#1) bị kéo sang CHƯA ĐỦ DỮ KIỆN đúng hiện tượng trích cha làm bối cảnh; trong khi 4016.10.10 vẫn ra ĐÚNG
  const dmh40Truoc2551 = dmh40Mo.filter((x) => !['mh:4016:07', 'mh:4016:08', 'mh:4016:09'].includes(x.id));
  const r9920Truoc = danhGiaChamToiUngVien({
    maId: 'bieu:40169920',
    dmhMoTrongChuong: dmh40Truoc2551,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(r9920Truoc.ketQua, 'ĐÚNG');
  assert.deepEqual(r9920Truoc.moHo, []);

  const r9920Sau = danhGiaChamToiUngVien({
    maId: 'bieu:40169920',
    dmhMoTrongChuong: dmh40Mo,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(r9920Sau.ketQua, 'CHƯA ĐỦ DỮ KIỆN');
  assert.deepEqual(r9920Sau.moHo, ['mh:4016:07']);

  const r1010 = danhGiaChamToiUngVien({
    maId: 'bieu:40161010',
    dmhMoTrongChuong: dmh40Mo,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(r1010.ketQua, 'ĐÚNG');
  assert.deepEqual(r1010.moHo, []);

  // - 4016.91.20 phải ra CHƯA ĐỦ DỮ KIỆN: mh:4016:04 trích 401691
  const r9120 = danhGiaChamToiUngVien({
    maId: 'bieu:40169120',
    dmhMoTrongChuong: dmh40Mo,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(r9120.ketQua, 'CHƯA ĐỦ DỮ KIỆN');
  assert.ok(r9120.moHo.includes('mh:4016:04'));

  // - 4016.94.00: mh:4016:04 có trích 401694 (để so sánh) -> máy ra CHƯA ĐỦ DỮ KIỆN kèm mh:4016:04 đúng như QT dự đoán
  const r9400 = danhGiaChamToiUngVien({
    maId: 'bieu:40169400',
    dmhMoTrongChuong: dmh40Mo,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(r9400.ketQua, 'CHƯA ĐỦ DỮ KIỆN');
  assert.ok(r9400.moHo.includes('mh:4016:04'));

  // 3. Thử nghiệm toàn kho không chạm đĩa và trả đủ 4 nhóm vàng (138 dòng) + các chương hiện có
  const baoCao = thuHamUngVienTrenKho({
    luat: LUAT_SHARED,
    hoSo: HO_SO_SHARED,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  const tongVang = baoCao.ketQuaNhomVang.reduce((s, x) => s + x.tongMa8, 0);
  assert.equal(tongVang, 138);
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
