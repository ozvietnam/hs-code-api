// scripts/test-tri-thuc-bo-di-bac.mjs — Cổng kiểm định đầy đủ Chặng Đ1 Trục chính H4 (lib/tri-thuc/bo-di-bac.js).
// Kiểm khẳng định & phủ định: phủ từ điển chương, B0 (S1), hàng phức hợp & máy chủ (S2), :tdN & hàng rào Ch.98 (S3),
// vòng lặp MiniMax + 1 lượt tự sửa kiemVet + hạ cấp bắt buộc khi bịa trích dẫn, đối chiếu tiền lệ cuối (Hướng F),
// tích hợp S4/S6, tách bạch bacDaChungMinh (S5), đo bậc thang T1/T2/T3 khớp 3 lượt và 0 ký tự phần trăm.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { BO_CA_CHUAN_H4 } from './do-bac-thang-h4.mjs';

const require = createRequire(import.meta.url);
const {
  TRANG_THAI_H4,
  danhSachChuongDaPhuTuDien,
  kiemPhuTuDienChuong,
  xayVetDayDuTuMa,
  taoBoChonMiniMax,
  traDoiChieuTienLeCuoi,
  diBacPhanLoai,
  doBacThangH4,
} = require('../lib/tri-thuc/bo-di-bac');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet');

const RE_KY_TU_PHAN_TRAM = new RegExp('\\u0025');

let passed = 0;
let failed = 0;

async function test(ten, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${ten}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${ten}: ${err?.message || err}`);
  }
}

await test('1. kiemPhuTuDienChuong phân biệt đúng chương đã phủ (39, 84, 85) và chưa phủ (04) -> CHUA_PHU_TU_DIEN', async () => {
  const ds = danhSachChuongDaPhuTuDien();
  assert.ok(ds.length >= 60, `kỳ vọng ít nhất 60 chương đã phủ, thực tế ${ds.length}`);
  assert.equal(kiemPhuTuDienChuong('39'), true);
  assert.equal(kiemPhuTuDienChuong('84'), true);
  assert.equal(kiemPhuTuDienChuong('85'), true);
  assert.equal(kiemPhuTuDienChuong('04'), false);

  const kq = await diBacPhanLoai({ tenHang: 'Mật ong tự nhiên', chuongDuKien: '04' });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHUA_PHU_TU_DIEN);
  assert.equal(kq.canFallbackDongCoCu, true);
  assert.equal(kq.bacDaChungMinh, null);
  assert.equal(kq.daChot, false);
  assert.equal(kq.hopDongKetQua.status, 'NEEDS_EXPERT');

  // Tự phát hiện CHUA_PHU_TU_DIEN qua Cửa A ngay cả khi không truyền chuongDuKien
  const kqTuPhatHien = await diBacPhanLoai({ tenHang: 'Trứng chim' });
  assert.equal(kqTuPhatHien.trangThai, TRANG_THAI_H4.CHUA_PHU_TU_DIEN);
  assert.equal(kqTuPhatHien.canFallbackDongCoCu, true);
});

await test('2. S1 adapter B0: mâu thuẫn tên hàng và mã hiệu (MAU_THUAN_TEN_VA_MODEL) chặn sớm trước bậc 4', async () => {
  const kq = await diBacPhanLoai(
    { tenHang: 'Bộ lọc khí Zonye AR2000 ren 1/4' },
    {
      chuanHoaB0: () => ({
        tenBanChatVi: 'Van điều áp khí nén',
        trangThaiB0: 'MAU_THUAN_TEN_VA_MODEL',
        thuocTinhDaXacMinh: { model: 'AR2000' },
        mauThuan: [{
          truong: 'banChatVaNguyenLy',
          loiKhach: 'bộ lọc khí',
          bangChungModel: 'AR2000 là van điều áp khí nén nhóm 84.81',
          goiYCanXacNhan: 'Vui lòng xác nhận hàng là bộ lọc khí (84.21) hay van điều áp khí nén (84.81)?',
        }],
        cauTruyVanCuaA: null,
        thieuDuKienB0: [],
        nguonChungCo: [],
      }),
    },
  );
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.lyDoDung, 'MAU_THUAN_TEN_VA_MODEL');
  assert.equal(kq.bacDaChungMinh, null);
  assert.equal(kq.vet.length, 0);
  assert.equal(kq.cauHoi.length, 1);
  assert.equal(kq.cauHoi[0].vaiTroNguoiTraLoi, 'CHUYEN_VIEN_XNK');
});

await test('3. S2 hàng phức hợp: TACH_DONG, DUNG_HOI thiếu đặc trưng cơ bản, và GOP_MOT_MA nối bộ đi bậc đạt kiemVet', async () => {
  const kqTach = await diBacPhanLoai({
    tenHang: 'Bộ đóng gói gồm dao cạo điện và hộp đựng không phục vụ cùng nhu cầu',
    dongGoiBanLe: true,
    phucVuMotNhuCau: false,
    thanhPhan: [
      { ten: 'Dao cạo điện', nhomDuKien: '8510' },
      { ten: 'Hộp nhựa đựng', nhomDuKien: '4202' },
    ],
  });
  assert.equal(kqTach.trangThai, TRANG_THAI_H4.TACH_DONG);
  assert.equal(kqTach.bacDaChungMinh, null);
  assert.equal(kqTach.hopDongKetQua.status, 'NEEDS_EXPERT');
  assert.ok(Array.isArray(kqTach.dongKhaiRieng) && kqTach.dongKhaiRieng.length === 2);

  const kqHoi = await diBacPhanLoai({
    tenHang: 'Bộ bán lẻ gồm dao cạo điện và hộp đựng',
    dongGoiBanLe: true,
    thanhPhan: [
      { ten: 'Dao cạo điện', nhomDuKien: '8510' },
      { ten: 'Hộp nhựa đựng', nhomDuKien: '4202' },
    ],
  });
  assert.equal(kqHoi.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqHoi.lyDoDung, 'THIEU_DU_KIEN_S2');
  assert.ok(kqHoi.cauHoi.length >= 1);

  const kqGop = await diBacPhanLoai({
    tenHang: 'Bộ làm móng bán lẻ gồm móng tay giả và keo dán nhỏ',
    dongGoiBanLe: true,
    phucVuMotNhuCau: true,
    thanhPhan: [
      { ten: 'Móng tay giả bằng plastic', nhomDuKien: '39269099', vaiTro: 'DAC_TRUNG_CO_BAN' },
      { ten: 'Keo dán nhỏ 5g', nhomDuKien: '3506' },
    ],
  }, { kemRuiRo: false });
  assert.equal(kqGop.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqGop.maChot, '39269099');
  assert.equal(kqGop.kiemVet.dat, true);
  assert.ok(kqGop.ketQuaS2 && kqGop.ketQuaS2.trangThai === 'CHOT');
});

await test('4. S2 đệ quy máy chủ: 8431 với máy chủ vận thăng 8428.10.31 -> 84313120 đạt kiemVet; thiếu máy chủ -> DUNG_HOI', async () => {
  const kqCoMayChu = await diBacPhanLoai({
    nhom4DauVao: '8431',
    tenHang: 'Con lăn dẫn hướng vận thăng',
    moTa: 'Con lăn dẫn hướng chuyên dùng cho vận thăng chở người',
    mayChu: { ten: 'Vận thăng chở người', nhom: '8428', phanNhom: '842810', ma8: '84281031' },
  }, { kemRuiRo: false });
  assert.equal(kqCoMayChu.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqCoMayChu.maChot, '84313120');
  assert.equal(kqCoMayChu.bacDaChungMinh, 8);
  assert.equal(kqCoMayChu.kiemVet.dat, true);

  const kqThieuMayChu = await diBacPhanLoai({
    phanNhom6DauVao: '843131',
    tenHang: 'Con lăn dẫn hướng bộ phận chuyên dùng',
    moTa: 'Con lăn dẫn hướng chuyên dùng cho thiết bị nâng hạ',
  }, { kemRuiRo: false });
  assert.equal(kqThieuMayChu.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqThieuMayChu.bacDaChungMinh, 6);
  assert.equal(kqThieuMayChu.maChot, null);
});

await test('5. S3 hàng rào Chương 98: gạt bỏ ứng viên 98xx khi khách không yêu cầu Chương 98', async () => {
  const kq = await diBacPhanLoai({
    tenHang: 'Van điện từ 6V',
    ungVien4: ['9849', '8481'],
    moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
  }, { boQuaKetLuanCuaA: true, kemRuiRo: false });
  assert.equal(kq.hangRaoChuong98.removed, 1);
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.equal(kq.kiemVet.dat, true);
});

await test('6. T1 một lượt Móng tay giả -> 39269099 có vết 4 bậc đạt kiemVet và giữ nguyên giả định plastic', async () => {
  const kq = await diBacPhanLoai({ tenHang: 'Móng tay giả' }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '39269099');
  assert.equal(kq.bacDaChungMinh, 8);
  assert.equal(kq.kiemVet.dat, true);
  assert.deepEqual(kq.vet.map((v) => v.chon), ['bieu:3926', 'bieu:392690', 'bieu:3926909', 'bieu:39269099']);
  assert.ok(kq.giaDinh.some((g) => /plastic/i.test(g)), 'phải giữ giả định bằng plastic cho khách xác nhận');
  assert.equal(kq.hopDongKetQua.status, 'REVIEW');
});

await test('7. T1 mâu thuẫn giả định (Móng tay giả bằng kim loại mạ vàng) -> không chốt mù 39269099, dừng hỏi', async () => {
  const kq = await diBacPhanLoai({
    tenHang: 'Móng tay giả',
    moTa: 'Móng tay giả bằng kim loại đồng mạ vàng, không dùng nhựa',
  }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.maChot, null);
  assert.equal(kq.bacDaChungMinh, null);
  assert.equal(kq.lyDoDung, 'MAU_THUAN_GIA_DINH_CUA_A');
});

await test('8. T1 Máy cưa xích (thiếu loại động cơ) -> chứng minh bậc 4 (8467) và dừng hỏi đúng bậc 6', async () => {
  const kq = await diBacPhanLoai({ tenHang: 'Máy cưa xích' }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.maChot, null);
  assert.equal(kq.bacDaChungMinh, 4);
  assert.deepEqual(kq.vet.map((v) => v.chon), ['bieu:8467']);
  assert.equal(kq.kiemVet.dat, true);
  assert.ok(kq.cauHoi.length >= 1);
});

await test('9. Xuyên 2 tầng tiêu đề quốc gia :td6 -> :td6:td6 -> 84818099 đạt kiemVet với đủ 25 câu trích nguyên văn', async () => {
  const kq = await diBacPhanLoai({
    nhom4DauVao: '8481',
    tenHang: 'Van điện từ 6V',
    moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
  }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.deepEqual(kq.vet.map((v) => v.chon), [
    'bieu:8481',
    'bieu:848180',
    'bieu:848180:td6',
    'bieu:848180:td6:td6',
    'bieu:84818099',
  ]);
  assert.equal(kq.kiemVet.dat, true);
  assert.equal(kq.kiemVet.sai, 0);
  assert.equal(kq.kiemVet.tong, 25);
});

await test('10. MiniMax adapter + 1 vòng tự sửa kiemVet: lượt 1 thiếu trích phamViTru Loại khác -> lượt sửa 1 bổ sung đúng -> CHOT', async () => {
  let soLanGoi = 0;
  let nhanThongBaoSua = false;
  const boChon = taoBoChonMiniMax(async (tinNhan) => {
    soLanGoi += 1;
    const req = JSON.parse(tinNhan[1].content);
    if (req.nhiemVu === 'SUA_VET') {
      nhanThongBaoSua = Boolean(req.loiKiemVet?.goiY?.THIEU_LOAI_TRU_ANH_EM || req.loiKiemVet?.goiY?.BO_QUA_BAC);
      return { vet: xayVetDayDuTuMa('84818099') };
    }
    if (req.goiBac.bac === '4 số') {
      return {
        quyetDinh: 'CHON',
        chon: 'bieu:8481',
        trich: [
          { id: 'bieu:8481', cau: chu('bieu:8481') },
          { id: 'phan:XVI:cg:1:a', cau: chu('phan:XVI:cg:1:a') },
        ],
      };
    }
    if (req.goiBac.nut === 'bieu:8481') {
      return { quyetDinh: 'CHON', chon: 'bieu:848180', trich: [{ id: 'bieu:848180', cau: chu('bieu:848180') }] };
    }
    // Lượt 1 cố tình nhảy thẳng xuống 84818099 thiếu :td6 và thiếu trích phamViTru
    return { quyetDinh: 'CHON', chon: 'bieu:84818099', trich: [{ id: 'bieu:84818099', cau: chu('bieu:84818099') }] };
  });

  const kq = await diBacPhanLoai({
    nhom4DauVao: '8481',
    tenHang: 'Van điện từ 6V đóng mở nước',
  }, { chonBuoc: boChon, kemRuiRo: false });

  assert.equal(nhanThongBaoSua, true, 'phải chuyển lỗi kiemVet vào vòng sửa vết');
  assert.equal(kq.soLanSuaVet, 1);
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.equal(kq.kiemVet.dat, true);
  assert.ok(soLanGoi >= 4);
});

await test('11. Ca phủ định MiniMax bịa trích dẫn ở cả 2 lượt -> HẠ CẤP bắt buộc CHUA_DU_CAN_CU, cấm chốt giả 8 số', async () => {
  const boChonBia = taoBoChonMiniMax(async (tinNhan) => {
    const req = JSON.parse(tinNhan[1].content);
    if (req.nhiemVu === 'SUA_VET') {
      return {
        vet: [
          { bac: 4, chon: 'bieu:8481', trich: [{ id: 'bieu:8481', cau: 'cau bi bia khong co trong bieu' }] },
          { bac: 8, chon: 'bieu:84818099', trich: [{ id: 'bieu:84818099', cau: 'van bi bia' }] },
        ],
      };
    }
    if (req.goiBac.bac === '4 số') {
      return { quyetDinh: 'CHON', chon: 'bieu:8481', trich: [{ id: 'bieu:8481', cau: 'chu bia 1' }] };
    }
    return { quyetDinh: 'CHON', chon: 'bieu:84818099', trich: [{ id: 'bieu:84818099', cau: 'chu bia 2' }] };
  });

  const kq = await diBacPhanLoai({
    nhom4DauVao: '8481',
    tenHang: 'Van điện từ 6V',
  }, { chonBuoc: boChonBia, kemRuiRo: false });

  assert.equal(kq.trangThai, TRANG_THAI_H4.CHUA_DU_CAN_CU);
  assert.equal(kq.daChot, false);
  assert.equal(kq.maChot, null);
  assert.equal(kq.bacDaChungMinh, null);
  assert.equal(kq.kiemVet.dat, false);
  assert.equal(kq.hopDongKetQua.status, 'NEEDS_EXPERT');
  assert.equal(kq.hopDongKetQua.nextAction.reasonCode, 'GATE_BLOCKED');
});

await test('12. Hướng F đối chiếu tiền lệ ở cuối: tiền lệ lệch mã bật reviewNeeded=true nhưng TUYỆT ĐỐI KHÔNG đổi mã theo luật', async () => {
  const tienLeGia = [
    { ma: '84812090', soTb: '9999/TCHQ-TXNK', tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa' },
  ];
  const dc = traDoiChieuTienLeCuoi('84818099', { tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa' }, { tienLeGia });
  assert.equal(dc.khop, false);
  assert.equal(dc.reviewNeeded, true);
  assert.equal(dc.tienLeKhac.length, 1);

  const kq = await diBacPhanLoai({
    nhom4DauVao: '8481',
    tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
  }, { tienLeGia, kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099', 'không được đổi mã theo tiền lệ lệch');
  assert.equal(kq.doiChieuTienLe.khop, false);
  assert.equal(kq.hopDongKetQua.status, 'REVIEW');
  assert.equal(kq.hopDongKetQua.review.needed, true);
});

await test('13. Tích hợp S4 (tinhTrongSoRuiRo) và S6 (dungGoiBaoVeToKhai) khi đạt kiemVet 8 số, 0 ký tự phần trăm', async () => {
  const kq = await diBacPhanLoai({
    phanNhom6DauVao: '848180',
    tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt',
    moTa: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa PVC',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    ngayKhai: '2026-12-07',
    xuatXu: 'CN',
  }, { kemRuiRo: true, kemGoiBaoVe: true });

  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.ok(kq.ruiRoHaiQuan && kq.ruiRoHaiQuan.maChinhGiuNguyen === '84818099');
  assert.ok(kq.goiBaoVe && kq.goiBaoVe.maHs === '84818099' && typeof kq.goiBaoVe.moTa200KyTu === 'string');
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kq)), false, 'đầu ra H4 không được chứa ký tự phần trăm');
});

await test('14. Tách bạch bacDaChungMinh khỏi độ dài mã dự kiến & xayVetDayDuTuMa qua kiemVet trên nhiều nhánh', async () => {
  for (const ma of ['39269099', '84818099', '84818098', '84149029', '84313120']) {
    const vet = xayVetDayDuTuMa(ma);
    const kv = kiemVet({ vet });
    assert.equal(kv.dat, true, `xayVetDayDuTuMa(${ma}) phải đạt kiemVet, lỗi: ${JSON.stringify(kv.goiY || kv.loi)}`);
    assert.equal(kv.sai, 0);
  }
});

await test('15. Chế độ gói gọn <= 8 KB (goiDu=false) vẫn vận hành thông suốt với :tdN và kiemVet', async () => {
  const kq = await diBacPhanLoai({
    phanNhom6DauVao: '848180',
    tenHang: 'Van điện từ 6V',
    moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
  }, { goiDu: false, kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.equal(kq.kiemVet.dat, true);
  assert.ok(kq.nhatKyGoi.length >= 3);
});

await test('16. Đo bậc thang T1/T2/T3 trọn bộ BO_CA_CHUAN_H4 (13 ca x 3 lượt): T1=0 sai, T2=0 sai, T3=0 sai, khớp 3/3 lượt, 0 ký tự phần trăm', async () => {
  const baoCao = await doBacThangH4(BO_CA_CHUAN_H4, { soLuot: 3, goiDu: true, kemRuiRo: false });
  assert.equal(baoCao.tongCa, BO_CA_CHUAN_H4.length);
  assert.equal(baoCao.thongKe.T1.sai, 0, `T1 còn ca sai: ${JSON.stringify(baoCao.chiTiet.filter((c) => c.tang === 'T1' && c.ketLuan !== 'DUNG'))}`);
  assert.equal(baoCao.thongKe.T2.sai, 0, `T2 còn ca sai: ${JSON.stringify(baoCao.chiTiet.filter((c) => c.tang === 'T2' && c.ketLuan !== 'DUNG'))}`);
  assert.equal(baoCao.thongKe.T3.sai, 0, `T3 còn ca sai: ${JSON.stringify(baoCao.chiTiet.filter((c) => c.tang === 'T3' && c.ketLuan !== 'DUNG'))}`);
  assert.equal(baoCao.khopBaLuotTatCa, true);
  assert.equal(baoCao.datCongH4, true);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(baoCao)), false);
});

await test('17. Ca phủ định T2 (đổi động cơ máy cưa xích sang điện -> chốt đúng nhánh điện, thiếu động cơ -> DUNG_HOI)', async () => {
  const kqDien = await diBacPhanLoai({
    nhom4DauVao: '8467',
    tenHang: 'Máy cưa xích cầm tay chạy điện',
    duKien: { loaiDongCo: 'dien', chonNut: '84672200' },
  }, { kemRuiRo: false });
  assert.equal(kqDien.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqDien.maChot, '84672200');
  assert.equal(kqDien.kiemVet.dat, true);

  const kqThieu = await diBacPhanLoai({
    nhom4DauVao: '8467',
    tenHang: 'Máy cưa xích cầm tay',
  }, { kemRuiRo: false });
  assert.equal(kqThieu.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqThieu.bacDaChungMinh, 4);
});

await test('18. Ca phủ định loại trừ anh em tường minh (loaiTruTatCaAnhEm=true dưới 3926909 -> 39269099 kèm đủ trích phamViTru)', async () => {
  const kq = await diBacPhanLoai({
    phanNhom6DauVao: '392690',
    tenHang: 'Chi tiết nhựa kỹ thuật đặc thù',
    duKien: { loaiTruTatCaAnhEm: true },
  }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '39269099');
  assert.equal(kq.kiemVet.dat, true);
  assert.equal(kq.kiemVet.sai, 0);
});

console.log(`test-tri-thuc-bo-di-bac: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
