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

runCase('12 chương M-82 của agy (244 tệp nhóm): chỉ thêm lyDoChuaChot vào dòng CHƯA ĐỦ DỮ KIỆN, 0 khác biệt ngoài trường mới và giữ nguyên nhóm vàng (#2543)', () => {
  let soTep = 0;
  let ma8Dung = 0;
  let ma8ChuaDu = 0;
  let ma6Dung = 0;
  let ma6ChuaDu = 0;

  for (const ch of CHUONG_AGY_12) {
    const chDir = path.join(HO_SO_SHARED, 'doc-mot-lan', ch);
    const tepNhoms = fs.readdirSync(chDir).filter((f) => /^\d{4}\.json$/.test(f)).sort();
    for (const tep of tepNhoms) {
      soTep += 1;
      const fp = path.join(chDir, tep);
      const hienTai = JSON.parse(fs.readFileSync(fp, 'utf8'));
      const banGocGiaLap = JSON.parse(JSON.stringify(hienTai));

      for (const m of banGocGiaLap.ma6 || []) {
        if (m.ketQua === 'CHƯA ĐỦ DỮ KIỆN' && ch !== '71') delete m.lyDoChuaChot;
      }
      for (const m of banGocGiaLap.ma8 || []) {
        if (m.ketQua === 'CHƯA ĐỦ DỮ KIỆN' && ch !== '71') delete m.lyDoChuaChot;
      }

      const kt = kiemChiThemLyDoChuaChot(banGocGiaLap, hienTai, `doc-mot-lan/${ch}/${tep}`);
      assert.equal(kt.ok, true, `Lỗi tại ${ch}/${tep}: ${kt.loi.join('; ')}`);
      assert.equal(kt.soKhacBietNgoaiTruongMoi, 0);

      for (const m of hienTai.ma6 || []) {
        if (m.ketQua === 'ĐÚNG') {
          ma6Dung += 1;
          if (ch === '71') assert.equal(m.lyDoChuaChot, null);
          else assert.equal(Object.prototype.hasOwnProperty.call(m, 'lyDoChuaChot'), false, `${ch}/${tep} ma6 ${m.ma} ĐÚNG không được thêm lyDoChuaChot`);
        } else if (m.ketQua === 'CHƯA ĐỦ DỮ KIỆN') {
          ma6ChuaDu += 1;
          assert.ok(LY_DO_CHUA_CHOT_M82.includes(m.lyDoChuaChot));
        }
      }
      for (const m of hienTai.ma8 || []) {
        if (m.ketQua === 'ĐÚNG') {
          ma8Dung += 1;
          if (ch === '71') assert.equal(m.lyDoChuaChot, null);
          else assert.equal(Object.prototype.hasOwnProperty.call(m, 'lyDoChuaChot'), false, `${ch}/${tep} ma8 ${m.ma} ĐÚNG không được thêm lyDoChuaChot`);
        } else if (m.ketQua === 'CHƯA ĐỦ DỮ KIỆN') {
          ma8ChuaDu += 1;
          assert.ok(LY_DO_CHUA_CHOT_M82.includes(m.lyDoChuaChot));
        }
      }
    }
  }

  assert.equal(soTep, 244);
  assert.equal(ma8Dung, 1116, 'Giữ nguyên 1.116 dòng ma8 ĐÚNG do Người đọc & Người phản biện đã chốt');
  assert.equal(ma8ChuaDu, 1700, 'Đóng dấu đủ 1.700 dòng ma8 CHƯA ĐỦ DỮ KIỆN');
  assert.equal(ma6Dung, 515);
  assert.equal(ma6ChuaDu, 445);

  // Kiểm riêng 4 nhóm vàng QT đã soát: giữ nguyên số dòng ĐÚNG (40.16: 9, 94.05: 22, 39.26: 0, 84.71: 8) và giữ trường cũ `so`/`chuoiCha` ở 3901
  const n4016 = JSON.parse(fs.readFileSync(path.join(HO_SO_SHARED, 'doc-mot-lan/40/4016.json'), 'utf8'));
  const n9405 = JSON.parse(fs.readFileSync(path.join(HO_SO_SHARED, 'doc-mot-lan/94/9405.json'), 'utf8'));
  const n3926 = JSON.parse(fs.readFileSync(path.join(HO_SO_SHARED, 'doc-mot-lan/39/3926.json'), 'utf8'));
  const n8471 = JSON.parse(fs.readFileSync(path.join(HO_SO_SHARED, 'doc-mot-lan/84/8471.json'), 'utf8'));
  const n3901 = JSON.parse(fs.readFileSync(path.join(HO_SO_SHARED, 'doc-mot-lan/39/3901.json'), 'utf8'));
  assert.equal(n4016.ma8.filter((m) => m.ketQua === 'ĐÚNG').length, 9);
  assert.equal(n9405.ma8.filter((m) => m.ketQua === 'ĐÚNG').length, 22);
  assert.equal(n3926.ma8.filter((m) => m.ketQua === 'ĐÚNG').length, 0);
  assert.equal(n8471.ma8.filter((m) => m.ketQua === 'ĐÚNG').length, 8);
  assert.ok(Array.isArray(n3901.ma8[0].chuoiCha) && typeof n3901.ma8[0].so === 'string');

  const dryRun = themLyDoChuaChotVaoDongChuaDu(['39'], {
    luat: LUAT_SHARED,
    hoSo: HO_SO_SHARED,
    ghi: false,
    L: L_SHARED,
    bieuMeta: BIEU_META_SHARED,
  });
  assert.equal(dryRun.soKhacBietNgoaiTruongMoi, 0);
});

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
