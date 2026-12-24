import './test-isolate-data.mjs';
// scripts/test-tri-thuc-bo-di-bac.mjs — Cổng kiểm định đầy đủ Chặng Đ1 Trục chính H4 (lib/tri-thuc/bo-di-bac.js).
// Kiểm khẳng định & phủ định (21 ca): phủ từ điển chương, B0 (S1), hàng phức hợp & đệ quy máy chủ S2 (kể cả suy luận không cần ma8),
// :tdN & hàng rào Chương 98 (S3 + chống LLM/SUA_VET lách rào), vòng lặp MiniMax + 1 lượt tự sửa kiemVet + hạ cấp bắt buộc,
// đối chiếu tiền lệ cuối (Hướng F chống dương tính giả), tích hợp S4 (đủ tham số + hạ trạng thái khi rủi ro cao),
// S5 (per-item ganVaiTroCauHoi + tách bạch bacDaChungMinh), S6 (SAN_SANG_KHAI giữ đủ tên hàng ECUS),
// lỗi goiBac trả NEEDS_EXPERT (không trả NEED_FACTS rỗng câu hỏi), đo bậc thang T1/T2/T3 khớp 3 lượt và 0 ký tự phần trăm.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { BO_CA_CHUAN_H4 } from './do-bac-thang-h4.mjs';

const require = createRequire(import.meta.url);
const {
  TRANG_THAI_H4,
  danhSachChuongDaPhuTuDien,
  kiemPhuTuDienChuong,
  chiaBangDauBac4,
  xayVetDayDuTuMa,
  chonBuocTatDinh,
  taoBoChonMiniMax,
  traDoiChieuTienLeCuoi,
  chuKyKetQuaH4,
  diBacPhanLoai,
  doBacThangH4,
} = require('../lib/tri-thuc/bo-di-bac');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { goiBac } = require('../lib/tri-thuc/goi-bac');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet');
const { lamSachPhanTram, laToaDoLuat } = require('../lib/tri-thuc/bo-di-bac/nen-tang');
const { dungCauHoiTuGoi, trichCanhBaoDiemMoHo, moRongLatCatCayBieu, nhanDuongDiNguyenVan, nutTuKhoaChonDuoi, tapLuaChonCayBieuTaiNut } = require('../lib/tri-thuc/bo-di-bac/cay-va-vet');
const { moSoCa, nhanTraLoi, quyetLoiRa } = require('../lib/tri-thuc/hoi-thoai');
const { chayMotLuotHoiThoai } = require('../lib/tri-thuc/noi-hoi-thoai-bo-di-bac');
const { traLoiTienTri } = require('../lib/tri-thuc/khach-gia-lap');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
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

await test('1. kiemPhuTuDienChuong phân biệt đúng chương chuẩn đã phủ đủ 96/96 (04, 39, 84, 85) và Chương 98 chưa phủ kể cả khi không truyền chuongDuKien', async () => {
  const ds = danhSachChuongDaPhuTuDien();
  assert.ok(ds.length >= 96, `kỳ vọng ít nhất 96 chương đã phủ, thực tế ${ds.length}`);
  assert.equal(kiemPhuTuDienChuong('04'), true);
  assert.equal(kiemPhuTuDienChuong('39'), true);
  assert.equal(kiemPhuTuDienChuong('84'), true);
  assert.equal(kiemPhuTuDienChuong('85'), true);
  assert.equal(kiemPhuTuDienChuong('98'), false);

  const kq = await diBacPhanLoai({ tenHang: 'Bộ linh kiện ô tô dạng rời CKD chưa lắp ráp', chuongDuKien: '98' });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHUA_PHU_TU_DIEN);
  assert.equal(kq.canFallbackDongCoCu, true);
  assert.equal(kq.bacDaChungMinh, null);
  assert.equal(kq.daChot, false);
  assert.equal(kq.hopDongKetQua.status, 'NEEDS_EXPERT');

  const kqTuPhatHien = await diBacPhanLoai({ tenHang: 'Trứng cá dùng làm giống nhóm 9851' });
  assert.equal(kqTuPhatHien.trangThai, TRANG_THAI_H4.CHUA_PHU_TU_DIEN);
  assert.equal(kqTuPhatHien.canFallbackDongCoCu, true);
});

await test('2. S1 adapter B0: mâu thuẫn tên-model chặn sớm trước bậc 4; DU_DINH_DANH hợp nhất thuộc tính vào duKien', async () => {
  const kqMauThuan = await diBacPhanLoai(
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
  assert.equal(kqMauThuan.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqMauThuan.lyDoDung, 'MAU_THUAN_TEN_VA_MODEL');
  assert.equal(kqMauThuan.bacDaChungMinh, null);
  assert.equal(kqMauThuan.vet.length, 0);
  assert.equal(kqMauThuan.cauHoi.length, 1);
  assert.equal(kqMauThuan.cauHoi[0].vaiTroNguoiTraLoi, 'CHUYEN_VIEN_XNK');
  assert.ok(kqMauThuan.cauHoi[0].noiDung.includes('84.81'));

  const kqDu = await diBacPhanLoai(
    { nhom4DauVao: '8481', tenHang: 'Van điện từ 6V' },
    {
      kemRuiRo: false,
      chuanHoaB0: () => ({
        tenBanChatVi: 'Van điện từ đóng mở đường ống nước sinh hoạt',
        trangThaiB0: 'DU_DINH_DANH',
        thuocTinhDaXacMinh: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
        mauThuan: [],
        cauTruyVanCuaA: 'Van điện từ đóng mở đường ống nước sinh hoạt',
        thieuDuKienB0: [],
        nguonChungCo: [],
      }),
    },
  );
  assert.equal(kqDu.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqDu.maChot, '84818099');
  assert.equal(kqDu.kiemVet.dat, true);
});

await test('3. S2 hàng phức hợp: TACH_DONG (NEEDS_EXPERT), DUNG_HOI thiếu đặc trưng cơ bản, và CHOT nối bộ đi bậc đạt kiemVet', async () => {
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

await test('4. S2 đệ quy máy chủ (hồi quy B2): maBoPhan8 khi chỉ có duKien.choNguoi=true (không cần ma8) -> 84313120; máy chủ thiếu chi tiết -> câu hỏi S2', async () => {
  const kqSuyLuan = await diBacPhanLoai({
    nhom4DauVao: '8431',
    tenHang: 'Con lăn dẫn hướng vận thăng',
    mayChu: { ten: 'Vận thăng', nhom: '8428', phanNhom: '842810', duKien: { choNguoi: true } },
  }, { kemRuiRo: false });
  assert.equal(kqSuyLuan.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqSuyLuan.maChot, '84313120');
  assert.equal(kqSuyLuan.bacDaChungMinh, 8);
  assert.equal(kqSuyLuan.kiemVet.dat, true);

  const kqHoiMayChu = await diBacPhanLoai({
    phanNhom6DauVao: '843131',
    tenHang: 'Con lăn dẫn hướng vận thăng',
    mayChu: { ten: 'Vận thăng' },
  }, { kemRuiRo: false });
  assert.equal(kqHoiMayChu.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqHoiMayChu.bacDaChungMinh, 6);
  assert.ok(kqHoiMayChu.cauHoi.length >= 1);
  assert.ok(/choNguoi|chở người|vận thăng/i.test(kqHoiMayChu.cauHoi[0].khoa + ' ' + kqHoiMayChu.cauHoi[0].noiDung));
});

await test('5. S3 hàng rào Chương 98: gạt bỏ ứng viên 98xx ở bậc 4 khi khách không yêu cầu Chương 98', async () => {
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

await test('6. T1 một lượt Móng tay giả -> 39269099 đạt kiemVet 4 bậc, giữ giả định plastic, khớp S5 §4 (REVIEW -> bacDaChungMinh=6)', async () => {
  const kq = await diBacPhanLoai({ tenHang: 'Móng tay giả' }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '39269099');
  assert.equal(kq.kiemVet.dat, true);
  assert.deepEqual(kq.vet.map((v) => v.chon), ['bieu:3926', 'bieu:392690', 'bieu:3926909', 'bieu:39269099']);
  assert.ok(kq.giaDinh.some((g) => /plastic/i.test(g)));
  assert.equal(kq.hopDongKetQua.status, 'REVIEW');
  assert.equal(kq.daChot, false);
  assert.equal(kq.bacDaChungMinh, 6);
});

await test('6b. T1 một lượt không phễu: dấu "đã kiểm vết" theo vết của chính mục từ điển, không theo vết máy dựng lại', async () => {
  // Vết của mục đạt kiemVet: ghi dấu đã kiểm.
  const dat = await diBacPhanLoai({ tenHang: 'Hạt dao bào', chatLieu: 'thép', congDung: 'bào gỗ' }, { kemRuiRo: false });
  assert.equal(dat.maChot, '82082000');
  assert.equal(dat.nguonQuyetDinh, 'CUA_A_MOT_LUOT_DA_KIEM_VET');
  assert.equal(JSON.stringify(dat.hopDongKetQua.review.reasons).includes('chưa đạt kiểm vết'), false);
  const thieuCongDung = await diBacPhanLoai({ tenHang: 'Hạt dao bào', chatLieu: 'thép' }, { kemRuiRo: false });
  assert.ok(!/^CUA_A_MOT_LUOT/.test(thieuCongDung.nguonQuyetDinh || ''), 'dao gia công gỗ và dao gia công kim loại là hai dòng khác nhau của 82.08');
  // Ca ngược: vết đạt nhưng khách chưa nói dữ kiện quyết mã (hạt dao thép là 82.08, gốm kim loại là 82.09; giày, túi, thắt lưng theo chất liệu) → không chốt một lượt.
  for (const tenHang of ['Hạt dao bào', 'Giày sục nữ', 'Túi xách du lịch', 'Vải dệt kim sợi ngang', 'Cài áo', 'Màng nhựa chống dính', 'Giày thời trang độn đế', 'Thắt lưng da', 'Vấu 3 cạnh']) {
    const kq = await diBacPhanLoai({ tenHang }, { kemRuiRo: false });
    assert.ok(!/^CUA_A_MOT_LUOT/.test(kq.nguonQuyetDinh || ''), tenHang);
  }
  // Ca ngược: vết của mục chưa đạt. Mã giữ nguyên, nhưng ghi rõ chưa đạt và không tự chốt, kể cả mục không có giả định nào.
  for (const [tenHang, ma] of [['Đầu nối giảm nhanh bằng nhựa', '39174000'], ['Tấm đệm ngồi', '94049000']]) {
    const kq = await diBacPhanLoai({ tenHang }, { kemRuiRo: false });
    assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT, tenHang);
    assert.equal(kq.maChot, ma);
    assert.equal(kq.nguonQuyetDinh, 'CUA_A_MOT_LUOT_CHUA_DAT_KIEM_VET');
    assert.equal(kq.daChot, false);
    assert.equal(kq.hopDongKetQua.status, 'REVIEW');
    assert.ok(kq.hopDongKetQua.review.reasons.some((x) => x.includes('chưa đạt kiểm vết')));
  }
  // Ca ngược: mục người đọc đã bác (soat-loai-tru.jsonl, `loaiBo`) không ra mã, mà hỏi đúng câu của mục.
  for (const [tenHang, hoi] of [['Xô nhựa đựng chai rượu', /xô ướp đá/], ['Máy cắt thịt', /chạy điện hay quay tay/]]) {
    const kq = await diBacPhanLoai({ tenHang }, { kemRuiRo: false });
    assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI, tenHang);
    assert.equal(kq.maChot, null);
    assert.match(kq.cauHoi[0].noiDung, hoi);
  }
});

await test('7. T1 mâu thuẫn giả định (Móng tay giả bằng kim loại mạ vàng, không dùng nhựa) -> không chốt mù 39269099, dừng hỏi', async () => {
  const kq = await diBacPhanLoai({
    tenHang: 'Móng tay giả',
    moTa: 'Móng tay giả bằng kim loại đồng mạ vàng, không dùng nhựa',
  }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.maChot, null);
  assert.equal(kq.bacDaChungMinh, null);
  assert.equal(kq.lyDoDung, 'MAU_THUAN_GIA_DINH_CUA_A');
});

await test('8. T1 Máy cưa xích (thiếu loại động cơ) -> chứng minh bậc 4 (8467), dừng hỏi bậc 6 với câu hỏi Cửa A có căn cứ', async () => {
  const kq = await diBacPhanLoai({ tenHang: 'Máy cưa xích' }, { kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.maChot, null);
  assert.equal(kq.bacDaChungMinh, 4);
  assert.deepEqual(kq.vet.map((v) => v.chon), ['bieu:8467']);
  assert.equal(kq.kiemVet.dat, true);
  assert.ok(kq.cauHoi.length >= 1);
  assert.ok(/động cơ điện|8467/i.test(kq.cauHoi[0].noiDung), 'phải ưu tiên câu hỏi thực từ Cửa A ở bậc 6');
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
  assert.equal(kq.bacDaChungMinh, 8);
  assert.equal(kq.hopDongKetQua.status, 'RESOLVED_BY_TABLE');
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

await test('10. MiniMax adapter + 1 vòng tự sửa kiemVet: lượt 1 nhảy cóc :td6 -> lượt sửa 1 bổ sung đúng -> CHOT', async () => {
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
    return { quyetDinh: 'CHON', chon: 'bieu:84818099', trich: [{ id: 'bieu:84818099', cau: chu('bieu:84818099') }] };
  });

  const kq = await diBacPhanLoai({
    nhom4DauVao: '8481',
    tenHang: 'Van điện từ 6V đóng mở nước',
  }, { chonBuoc: boChon, kemRuiRo: false });

  assert.equal(nhanThongBaoSua, true);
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

await test('12. Hướng F đối chiếu tiền lệ: tiền lệ lệch bật REVIEW nhưng KHÔNG đổi mã; chống dương tính giả ranh giới từ', async () => {
  const tienLeGia = [
    { ma: '84812090', soTb: '9999/TCHQ-TXNK', tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa' },
  ];
  const dc = traDoiChieuTienLeCuoi('84818099', { tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa' }, { tienLeGia });
  assert.equal(dc.khop, false);
  assert.equal(dc.reviewNeeded, true);
  assert.equal(dc.tienLeKhac.length, 1);

  // Chống dương tính giả trên kho thật (Rec #2): "van điện từ khí nén" không được khớp nhầm vào 85013170
  const dcThat = traDoiChieuTienLeCuoi('84812090', { tenHang: 'van điện từ khí nén' });
  assert.equal(dcThat.tienLeKhac.some((x) => x.ma === '85013170'), false);

  const kq = await diBacPhanLoai({
    nhom4DauVao: '8481',
    tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
  }, { tienLeGia, kemRuiRo: false });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.equal(kq.doiChieuTienLe.khop, false);
  assert.equal(kq.hopDongKetQua.status, 'REVIEW');
  assert.equal(kq.daChot, false);
  assert.equal(kq.bacDaChungMinh, 6);
});

await test('13. Tích hợp S4 (hồi quy B3: đủ danhSachUngVien 8 số + thongTinHang) và S6 (hồi quy B4: SAN_SANG_KHAI giữ đủ tên hàng ECUS)', async () => {
  const kq = await diBacPhanLoai({
    phanNhom6DauVao: '848180',
    tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt',
    moTa: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa PVC',
    danhSachUngVien: ['84818099', '84818098'],
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    ngayKhai: '2026-12-07',
    xuatXu: 'CN',
  }, { kemRuiRo: true, kemGoiBaoVe: true });

  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.ok(kq.ruiRoHaiQuan && kq.ruiRoHaiQuan.maChinhGiuNguyen === '84818099');
  assert.ok(kq.ruiRoHaiQuan.lop1Thue.chiTietUngVien.length >= 2, 'S4 phải nhận đủ danhSachUngVien 8 số');
  assert.notEqual(kq.ruiRoHaiQuan.lop3TienLe.trangThai, 'CHUA_KIEM', 'S4 Lớp 3 phải nhận đủ thongTinHang để chạy kiểm');
  assert.ok(kq.goiBaoVe && kq.goiBaoVe.maHs === '84818099');
  assert.equal(kq.goiBaoVe.trangThaiBaoVe, 'SAN_SANG_KHAI', `S6 phải đạt SAN_SANG_KHAI, thực tế: ${kq.goiBaoVe.trangThaiBaoVe} (${JSON.stringify(kq.goiBaoVe.lyDoChan)})`);
  assert.ok(/Van điện từ 6V/i.test(kq.goiBaoVe.moTa200KyTu), `ECUS phải giữ tên hàng, thực tế: ${kq.goiBaoVe.moTa200KyTu}`);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kq)), false);
});

await test('14. Hồi quy B3 & B8: khi S4 trả CAN_SOAT_LAI_KHONG_TU_CHOT thì H4 bắt buộc vô điều kiện hạ về REVIEW + S6 CHUA_DU_CHUNG_CU_CHOT', async () => {
  const kq = await diBacPhanLoai({
    phanNhom6DauVao: '848180',
    tenHang: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt',
    moTa: 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa PVC',
    duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    ngayKhai: '2026-12-07',
    xuatXu: 'CN',
  }, {
    kemRuiRo: true,
    kemGoiBaoVe: true,
    tuyChonS4: {
      tienLeNguocFn: () => [{ hs: '84812090', tb: '1234/TB-TCHQ', ten: 'Van dien tu' }],
    },
  });
  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.equal(kq.ruiRoHaiQuan?.trangThaiKhuyenNghi, 'CAN_SOAT_LAI_KHONG_TU_CHOT');
  assert.equal(kq.hopDongKetQua.status, 'REVIEW');
  assert.equal(kq.daChot, false);
  assert.equal(kq.bacDaChungMinh, 6);
  assert.equal(kq.goiBaoVe?.trangThaiBaoVe, 'CHUA_DU_CHUNG_CU_CHOT');
});

await test('15. Hồi quy B5 (An toàn Chương 98 & neo bậc): LLM cố lách sang 98041500 ở lượt 1 hoặc SUA_VET đều bị CHẶN', async () => {
  const boChonLachLuot1 = taoBoChonMiniMax(async () => ({
    quyetDinh: 'CHON',
    chon: 'bieu:9804',
    trich: [{ id: 'bieu:9804', cau: chu('bieu:9804') }],
  }));
  const kq1 = await diBacPhanLoai({ nhom4DauVao: '8481', tenHang: 'Van điện từ' }, { chonBuoc: boChonLachLuot1, kemRuiRo: false });
  assert.equal(kq1.trangThai, TRANG_THAI_H4.CHUA_DU_CAN_CU);
  assert.equal(kq1.maChot, null);
  assert.equal(kq1.daChot, false);

  const boChonLachSuaVet = taoBoChonMiniMax(async (tinNhan) => {
    const req = JSON.parse(tinNhan[1].content);
    if (req.nhiemVu === 'SUA_VET') {
      return { vet: xayVetDayDuTuMa('98041500') };
    }
    if (req.goiBac.bac === '4 số') {
      return { quyetDinh: 'CHON', chon: 'bieu:8481', trich: [{ id: 'bieu:8481', cau: chu('bieu:8481') }] };
    }
    return { quyetDinh: 'CHON', chon: 'bieu:84818099', trich: [{ id: 'bieu:84818099', cau: chu('bieu:84818099') }] };
  });
  const kq2 = await diBacPhanLoai({ nhom4DauVao: '8481', tenHang: 'Van điện từ' }, { chonBuoc: boChonLachSuaVet, kemRuiRo: false });
  assert.equal(kq2.trangThai, TRANG_THAI_H4.CHUA_DU_CAN_CU);
  assert.equal(kq2.maChot, null);
  assert.equal(kq2.daChot, false);
});

await test('16. Hồi quy B6 & B7: adapter S5 gọi ganVaiTroCauHoi từng câu, gọi tinhBacDaChungMinh đủ vetDaKiem (s5-04); lỗi goiBac trả NEEDS_EXPERT', async () => {
  const dsGoiS5 = [];
  let daKiemVetDaKiemS5 = false;
  const kqHoi = await diBacPhanLoai(
    { nhom4DauVao: '8467', tenHang: 'Máy cưa xích cầm tay' },
    {
      kemRuiRo: false,
      ganVaiTroCauHoi: (question, ctx) => {
        assert.equal(Array.isArray(question), false, 'ganVaiTroCauHoi phải nhận từng đối tượng câu hỏi đơn lẻ, không phải mảng');
        assert.ok(question && typeof question === 'object' && typeof question.noiDung === 'string');
        dsGoiS5.push({ question, ctx });
        return { ...question, vaiTroNguoiTraLoi: 'NHA_CUNG_CAP', hinhThucThuThap: 'CHUP_TEM_NHAN' };
      },
      tinhBacDaChungMinh: (dauVaoS5) => {
        // Mock S5 chuẩn s5-04: CHỈ đọc dauVaoS5.vetDaKiem (sẽ trả null nếu thiếu vetDaKiem!)
        if (!dauVaoS5?.vetDaKiem || dauVaoS5.vetDaKiem.dat !== true) {
          return { bacDaChungMinh: null };
        }
        daKiemVetDaKiemS5 = true;
        return { bacDaChungMinh: dauVaoS5.vetDaKiem.bacCaoNhatDat };
      },
    },
  );
  assert.equal(kqHoi.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.ok(dsGoiS5.length >= 1);
  assert.equal(kqHoi.cauHoi[0].vaiTroNguoiTraLoi, 'NHA_CUNG_CAP');
  assert.equal(daKiemVetDaKiemS5, true, 'tinhBacDaChungMinhH4 phải truyền đủ vetDaKiem chuẩn khuôn s5-04');
  assert.equal(kqHoi.bacDaChungMinh, 4);

  // Nút không tồn tại ở T3 (848199): PHẢI trả CHUA_DU_CAN_CU / NEEDS_EXPERT, không trả NEED_FACTS rỗng câu hỏi
  const kqLoiNut = await diBacPhanLoai({ phanNhom6DauVao: '848199', tenHang: 'Van điện từ' }, { kemRuiRo: false });
  assert.equal(kqLoiNut.trangThai, TRANG_THAI_H4.CHUA_DU_CAN_CU);
  assert.equal(kqLoiNut.hopDongKetQua.status, 'NEEDS_EXPERT');
  assert.equal(kqLoiNut.hopDongKetQua.nextAction.type, 'HUMAN_REVIEW');
});

await test('17. xayVetDayDuTuMa đạt kiemVet 100 phần trăm trên 5 nhánh trọng điểm (kể cả :td6 và 84313120)', async () => {
  for (const ma of ['39269099', '84818099', '84818098', '84149029', '84313120']) {
    const vet = xayVetDayDuTuMa(ma);
    const kv = kiemVet({ vet });
    assert.equal(kv.dat, true, `xayVetDayDuTuMa(${ma}) phải đạt kiemVet`);
    assert.equal(kv.sai, 0);
  }
});

await test('18. Chế độ gói gọn <= 8 KB (goiDu=false) vẫn vận hành thông suốt xuyên :tdN và đạt kiemVet', async () => {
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

await test('19. Đo bậc thang T1/T2/T3 trọn bộ BO_CA_CHUAN_H4 (13 ca x 3 lượt): T1=0 sai, T2=0 sai, T3=0 sai, khớp 3/3 lượt, 0 ký tự phần trăm', async () => {
  const baoCao = await doBacThangH4(BO_CA_CHUAN_H4, { soLuot: 3, goiDu: true, kemRuiRo: false });
  assert.equal(baoCao.tongCa, BO_CA_CHUAN_H4.length);
  assert.equal(baoCao.thongKe.T1.sai, 0, `T1 sai: ${JSON.stringify(baoCao.chiTiet.filter((c) => c.tang === 'T1' && c.ketLuan !== 'DUNG'))}`);
  assert.equal(baoCao.thongKe.T2.sai, 0, `T2 sai: ${JSON.stringify(baoCao.chiTiet.filter((c) => c.tang === 'T2' && c.ketLuan !== 'DUNG'))}`);
  assert.equal(baoCao.thongKe.T3.sai, 0, `T3 sai: ${JSON.stringify(baoCao.chiTiet.filter((c) => c.tang === 'T3' && c.ketLuan !== 'DUNG'))}`);
  assert.equal(baoCao.khopBaLuotTatCa, true);
  assert.equal(baoCao.datCongH4, true);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(baoCao)), false);
});

await test('20. Ca phủ định T2 (máy cưa xích chạy điện -> 84672200; thiếu động cơ -> DUNG_HOI bậc 4)', async () => {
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

await test('21. Ca phủ định loại trừ anh em tường minh (loaiTruTatCaAnhEm=true dưới 392690 -> 39269099 kèm đủ trích phamViTru)', async () => {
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

await test('22. chiaBangDauBac4 thuần khiết & chặn trần 0 bước 0 (THIEU_BAN_CHAT_BUOC_0, không giữ trường questionVi)', async () => {
  const dsGoc = ['bieu:8413', '8414', '9999', '8413', '8419', '8421', '8424', '8428', '8431', '8467', '8481', '8482', '8483', '8501'];
  const banSao = [...dsGoc];
  const bang = chiaBangDauBac4(dsGoc, 5);
  assert.deepEqual(dsGoc, banSao, 'chiaBangDauBac4 không được đột biến mảng đầu vào');
  assert.equal(bang.length, 3);
  assert.deepEqual(bang[0], ['8413', '8414', '8419', '8421', '8424']);
  assert.deepEqual(bang[1], ['8428', '8431', '8467', '8481', '8482']);
  assert.deepEqual(bang[2], ['8483', '8501']);

  const kqThat = await diBacPhanLoai(
    { tenHang: 'Phụ kiện hàng mẫu' },
    { dungPheu7Kenh: true, kemRuiRo: false },
  );
  assert.equal(kqThat.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqThat.lyDoDung, 'THIEU_BAN_CHAT_BUOC_0');
  assert.equal(kqThat.canFallbackDongCoCu, false);
  assert.equal(kqThat.daChot, false);
  assert.equal(kqThat.maChot, null);
  assert.equal(kqThat.bacDaChungMinh, null);
  assert.ok(kqThat.cauHoi.length >= 1);
  assert.ok(typeof kqThat.cauHoi[0].noiDung === 'string' && kqThat.cauHoi[0].noiDung.length > 10);
  assert.equal(Object.hasOwn(kqThat.cauHoi[0], 'questionVi'), false);
  assert.equal(JSON.stringify(kqThat).includes('questionVi'), false, 'toàn bộ kết quả THIEU_BAN_CHAT_BUOC_0 không được lọt trường questionVi');

  const kqMoc = await diBacPhanLoai(
    { tenHang: 'Hàng chưa rõ' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => ({
        tranBacChoPhep: 0,
        choPhepTimUngVien: false,
        cauTruyVanCuaA: null,
        cauHoiBoSung: [{ khoa: 'banChat', questionVi: 'Hàng làm từ chất liệu gì và dùng để làm gì?' }],
      }),
    },
  );
  assert.equal(kqMoc.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqMoc.lyDoDung, 'THIEU_BAN_CHAT_BUOC_0');
  assert.equal(kqMoc.cauHoi[0].noiDung, 'Hàng làm từ chất liệu gì và dùng để làm gì?');
  assert.equal(Object.hasOwn(kqMoc.cauHoi[0], 'questionVi'), false);
  assert.equal(JSON.stringify(kqMoc).includes('questionVi'), false, 'toàn bộ kết quả mock THIEU_BAN_CHAT_BUOC_0 không được lọt trường questionVi');
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kqThat)), false);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kqMoc)), false);
});

await test('23. Trần 2 của cổng S1b KHÔNG dừng trước bậc 4: vào bảng đấu bậc 4 với rổ phễu, dừng ở bậc 4 (ADR-0016 trụ cột 1 mục 3)', async () => {
  const kq = await diBacPhanLoai(
    { tenHang: 'chất tẩy rửa' },
    { dungPheu7Kenh: true, kemRuiRo: false },
  );
  assert.equal(kq.ketQuaCongB0.tranBacChoPhep, 2, 'ca này cổng Bước 0 vẫn chấm trần 2');
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.notEqual(kq.lyDoDung, 'DUNG_TRAN_2_SO_BUOC_0', 'trần 2 không còn là điểm dừng trước bậc 4');
  assert.equal(kq.lyDoDung, 'DUNG_HOI_DAU_BANG_BAC_4');
  assert.equal(kq.canFallbackDongCoCu, false);
  assert.equal(kq.daChot, false);
  assert.equal(kq.maChot, null);
  assert.equal(kq.bacDaChungMinh, null);
  const ro = (kq.ketQuaPheu?.ungVien4So || []).map((u) => (typeof u === 'string' ? u : u?.ma4));
  assert.ok(ro.length >= 2 && ro.includes('3402'), 'rổ phễu 7 kênh phải có 3402');
  assert.ok(Array.isArray(kq.ungVienConSong) && kq.ungVienConSong.includes('3402'), 'nhóm 3402 phải còn sống sau bảng đấu bậc 4');
  assert.ok(kq.cauHoi.length >= 1 && typeof kq.cauHoi[0].noiDung === 'string' && kq.cauHoi[0].luaChon.some((l) => l.value === 'bieu:3402' && l.labelVi === chu('bieu:3402')), 'câu hỏi dừng phải cho chọn các nhóm 4 số còn sống, đủ chữ của nhóm');
  assert.equal(Object.hasOwn(kq.cauHoi[0], 'questionVi'), false);
  assert.equal(JSON.stringify(kq).includes('questionVi'), false, 'kết quả không được lọt trường questionVi');
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kq)), false);
});

await test('23b. Trần 2 đã chọn xong nhóm 4 số thì dừng ở bậc 4 như trần 4, không đi sâu 6 -> 8; ca ngược: trần 0 vẫn chặn trước phễu', async () => {
  // Cùng mẫu giả với ca 26 (trần 4), chỉ đổi tranBacChoPhep thành 2: kết quả phải y như trần 4.
  const congTran2 = () => ({
    tranBacChoPhep: 2,
    choPhepTimUngVien: true,
    cauTruyVanCuaA: 'móc khóa hình sinh vật biển',
    cauHoiBoSung: [{ khoa: 'chatLieuB0', noiDung: 'Chất liệu chính của móc khóa là gì?', canCuCau: [{ idCau: 'gir:1#1' }] }],
  });
  const kq = await diBacPhanLoai(
    { tenHang: 'Móc khóa hình sinh vật biển' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: congTran2,
      hopNhatUngVien4So: async () => ({ dungTaiBuoc0: false, ungVien4So: [{ ma4: '3926', diemUuTien: 90 }] }),
    },
  );
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.lyDoDung, 'DUNG_TRAN_4_SO_BUOC_0');
  assert.equal(kq.daChot, false);
  assert.equal(kq.maChot, null);
  assert.equal(kq.nutHienTai, 'bieu:3926');
  assert.equal(kq.bacDaChungMinh, 4);
  assert.deepEqual(kq.vet.map((v) => v.chon), ['bieu:3926'], 'vết chỉ có đúng bước bậc 4, không đi sâu 6 -> 8');
  assert.equal(kq.kiemVet.dat, true);
  assert.ok(kq.cauHoi.some((c) => /Chất liệu chính/.test(c.noiDung)), 'câu hỏi Bước 0 vẫn đi kèm');
  assert.equal(JSON.stringify(kq).includes('questionVi'), false);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kq)), false);

  // Ca ngược: trần 0 vẫn chặn trước khi gọi phễu (bản sửa không nới cửa cho đề bài trắng bản chất).
  let daGoiPheu = false;
  const kqTran0 = await diBacPhanLoai(
    { tenHang: 'Móc khóa hình sinh vật biển' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => ({ ...congTran2(), tranBacChoPhep: 0, choPhepTimUngVien: false, cauTruyVanCuaA: null }),
      hopNhatUngVien4So: async () => { daGoiPheu = true; return { ungVien4So: [{ ma4: '3926' }] }; },
    },
  );
  assert.equal(kqTran0.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqTran0.lyDoDung, 'THIEU_BAN_CHAT_BUOC_0');
  assert.equal(daGoiPheu, false, 'trần 0 phải chặn trước khi gọi phễu');
});

await test('24. Đấu loại 3 bảng với 12 nhóm mà 8481 ở hạng 9 (bảng 2) đi tới 84818099 đạt kiemVet.dat === true', async () => {
  const ds12 = ['8413', '8414', '8419', '8421', '8424', '8428', '8431', '8467', '8481', '8482', '8483', '8501'];
  assert.equal(ds12[8], '8481');

  const chonGiaiDau = async (goi, ctx) => {
    if (goi.bac === '4 số') {
      if (ctx.vongBang === 1) {
        return {
          quyetDinh: 'CHON',
          chon: 'bieu:8413',
          trich: [{ id: 'bieu:8413', cau: chu('bieu:8413') }],
        };
      }
      if (ctx.vongBang === 2) {
        assert.ok(goi.luaChon.some((l) => l.id === 'bieu:8481'), '8481 ở hạng 9 phải rơi vào bảng 2');
        return {
          quyetDinh: 'CHON',
          chon: 'bieu:8481',
          trich: [
            { id: 'bieu:8481', cau: chu('bieu:8481') },
            { id: 'phan:XVI:cg:1:a', cau: chu('phan:XVI:cg:1:a') },
          ],
        };
      }
      if (ctx.vongBang === 3) {
        return {
          quyetDinh: 'CHON',
          chon: 'bieu:8483',
          trich: [{ id: 'bieu:8483', cau: chu('bieu:8483') }],
        };
      }
      if (ctx.vongBang === 'CHUNG_KET') {
        assert.deepEqual(goi.luaChon.map((l) => l.id), ['bieu:8413', 'bieu:8481', 'bieu:8483']);
        return {
          quyetDinh: 'CHON',
          chon: 'bieu:8481',
          trich: [
            { id: 'bieu:8481', cau: chu('bieu:8481') },
            { id: 'phan:XVI:cg:1:a', cau: chu('phan:XVI:cg:1:a') },
          ],
        };
      }
    }
    return chonBuocTatDinh(goi, ctx);
  };

  const kq = await diBacPhanLoai(
    {
      tenHang: 'Van điện từ 6V',
      moTa: 'Van đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
      duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      chonBuoc: chonGiaiDau,
      hieuHangBuoc0: () => ({
        tranBacChoPhep: 8,
        choPhepTimUngVien: true,
        cauTruyVanCuaA: 'van đóng mở đường ống nước',
        cauHoiBoSung: [],
      }),
      hopNhatUngVien4So: async () => ({
        dungTaiBuoc0: false,
        ungVien4So: ds12.map((ma4, idx) => ({ ma4, diemUuTien: 100 - idx })),
      }),
    },
  );

  assert.equal(kq.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq.maChot, '84818099');
  assert.equal(kq.kiemVet.dat, true);
  assert.equal(kq.bacDaChungMinh, 8);
  const logBac4 = kq.nhatKyGoi.filter((b) => b.bac === '4 số');
  assert.equal(logBac4.length, 4, '3 bảng vòng loại + 1 vòng chung kết');
  assert.deepEqual(logBac4.map((b) => b.vongBang), [1, 2, 3, 'CHUNG_KET']);
  assert.ok(logBac4.every((b) => b.tongBang === 3));

  // Điểm 1 (QT #2827/#2833): khi có bảng trả DUNG_HOI (dsDungHoiBang.length > 0) và bảng khác chọn thắng (dsNhatBang.length === 1),
  // KHÔNG được đi tiếp với người thắng đơn lẻ — phải dừng hỏi ở bậc 4 (DUNG_HOI_DAU_BANG_BAC_4) và liệt kê đủ ungVienConSong.
  const kqMotThang = await diBacPhanLoai(
    {
      tenHang: 'Van điện từ 6V',
      moTa: 'Van đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
      ungVien4: ds12,
      duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    },
    {
      dauBangBac4: true,
      boQuaKetLuanCuaA: true,
      kemRuiRo: false,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số') {
          if (ctx.vongBang === 2) {
            return {
              quyetDinh: 'CHON',
              chon: 'bieu:8481',
              trich: [
                { id: 'bieu:8481', cau: chu('bieu:8481') },
                { id: 'phan:XVI:cg:1:a', cau: chu('phan:XVI:cg:1:a') },
              ],
            };
          }
          return { quyetDinh: 'DUNG_HOI', thieu: ['chon_nhom_4'], lyDo: 'Không khớp bảng này.' };
        }
        return chonBuocTatDinh(goi, ctx);
      },
    },
  );
  assert.equal(kqMotThang.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqMotThang.lyDoDung, 'DUNG_HOI_DAU_BANG_BAC_4');
  assert.equal(kqMotThang.daChot, false);
  assert.equal(kqMotThang.maChot, null);
  assert.deepEqual(
    kqMotThang.ungVienConSong,
    ['8481', '8413', '8414', '8419', '8421', '8424', '8483', '8501'],
    'phải giữ đủ người thắng bảng 2 (8481) + toàn bộ nhóm ở bảng 1 và 3 chưa loại được, bỏ các nhóm thua ở bảng 2',
  );
  assert.ok(kqMotThang.cauHoi.length >= 1 && kqMotThang.cauHoi.every((c) => Boolean(c.vaiTroNguoiTraLoi)));
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kq)), false);
});

await test('26. Điểm 2 (trần bậc 4 S1b): chặn chốt 1 lượt cuaA.ketLuan và bắt buộc dừng ở bậc 4 (DUNG_TRAN_4_SO_BUOC_0)', async () => {
  // Ca A: cưỡng bức cuaA ra ketLuan 39269099 + phễu chỉ có 3926, nhưng S1b trả tranBacChoPhep=4
  const kqTran4 = await diBacPhanLoai(
    { tenHang: 'Móc khóa hình sinh vật biển' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => ({
        tranBacChoPhep: 4,
        choPhepTimUngVien: true,
        cauTruyVanCuaA: 'móc khóa hình sinh vật biển',
        cauHoiBoSung: [{ khoa: 'chatLieuB0', noiDung: 'Chất liệu chính của móc khóa là gì?', canCuCau: [{ idCau: 'gir:1#1' }] }],
      }),
      hopNhatUngVien4So: async () => ({
        dungTaiBuoc0: false,
        ungVien4So: [{ ma4: '3926', diemUuTien: 90 }],
      }),
    },
  );
  assert.equal(kqTran4.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqTran4.lyDoDung, 'DUNG_TRAN_4_SO_BUOC_0');
  assert.equal(kqTran4.daChot, false);
  assert.equal(kqTran4.maChot, null);
  assert.equal(kqTran4.nutHienTai, 'bieu:3926');
  assert.equal(kqTran4.bacDaChungMinh, 4);
  assert.deepEqual(kqTran4.vet.map((v) => v.chon), ['bieu:3926']);
  assert.equal(kqTran4.kiemVet.dat, true);
  assert.ok(kqTran4.cauHoi.length >= 2, 'phải kết hợp câu hỏi nhánh con goiBac(3926) và câu hỏi Bước 0');
  assert.ok(kqTran4.cauHoi.some((c) => /Chất liệu chính/.test(c.noiDung)));
  assert.ok(kqTran4.cauHoi.some((c) => (c.canCuCau || []).some((cc) => /^bieu:3926/.test(cc.idCau))));
  assert.equal(JSON.stringify(kqTran4).includes('questionVi'), false);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kqTran4)), false);

  // Ca B: chạy thật S1b + phễu trên "Dây Curoa" (trước đây chốt mù 1 lượt 39269053)
  const kqDayCuroa = await diBacPhanLoai(
    { tenHang: 'Dây Curoa' },
    { dungPheu7Kenh: true, dauBangBac4: true, kemRuiRo: false },
  );
  assert.equal(kqDayCuroa.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqDayCuroa.daChot, false);
  assert.equal(kqDayCuroa.maChot, null);
});

await test('27. Điểm 3 (mục 3b): khi phễu có nhóm khác maKL, bỏ qua chốt 1 lượt cuaA.ketLuan để đi đấu bậc 4 bằng câu luật', async () => {
  const kqBiThuThach = await diBacPhanLoai(
    { tenHang: 'Đầu nối giảm nhanh bằng nhựa' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => ({
        tranBacChoPhep: 8,
        choPhepTimUngVien: true,
        cauTruyVanCuaA: 'đầu nối giảm nhanh bằng nhựa',
        cauHoiBoSung: [],
      }),
      hopNhatUngVien4So: async () => ({
        dungTaiBuoc0: false,
        ungVien4So: [{ ma4: '3917', diemUuTien: 90 }, { ma4: '3926', diemUuTien: 80 }],
      }),
    },
  );
  assert.ok(!/^CUA_A_MOT_LUOT/.test(kqBiThuThach.nguonQuyetDinh || ''));
  assert.equal(kqBiThuThach.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqBiThuThach.daChot, false);
  assert.ok(kqBiThuThach.nhatKyGoi.some((b) => b.bac === '4 số'), 'phải đi vào bước 4–5 đấu bậc 4');

  // Ca ngược: phễu chỉ có đúng 3917 và B0 = 8 -> vẫn được dùng đường 1 lượt
  const kqMotNhom = await diBacPhanLoai(
    { tenHang: 'Đầu nối giảm nhanh bằng nhựa' },
    {
      dungPheu7Kenh: true,
      kemRuiRo: false,
      hieuHangBuoc0: () => ({
        tranBacChoPhep: 8,
        choPhepTimUngVien: true,
        cauTruyVanCuaA: 'đầu nối giảm nhanh bằng nhựa',
        cauHoiBoSung: [],
      }),
      hopNhatUngVien4So: async () => ({
        dungTaiBuoc0: false,
        ungVien4So: [{ ma4: '3917', diemUuTien: 90 }],
      }),
    },
  );
  assert.equal(kqMotNhom.nguonQuyetDinh, 'CUA_A_MOT_LUOT_CHUA_DAT_KIEM_VET');
  assert.equal(kqMotNhom.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqMotNhom.maChot, '39174000');
});

await test('27b. Phễu có nhóm khác và trần Bước 0 dưới 8: chỉ giữ kết luận từ điển khi trùng y tên mục đã đạt kiemVet và không trái giả định', async () => {
  const chay = (dauVao) => diBacPhanLoai(dauVao, {
    dungPheu7Kenh: true,
    kemRuiRo: false,
    hieuHangBuoc0: () => ({ tranBacChoPhep: 2, choPhepTimUngVien: true, cauTruyVanCuaA: 'hạt dao bào', cauHoiMoCua4So: [], thuocTinhDaXacMinh: dauVao.chatLieu ? { material: dauVao.chatLieu } : {} }),
    hopNhatUngVien4So: async () => ({ dungTaiBuoc0: false, ungVien4So: [{ ma4: '8208' }, { ma4: '8209' }, { ma4: '8205' }] }),
  });
  const giu = await chay({ tenHang: 'Hạt dao bào', chatLieu: 'thép', congDung: 'bào gỗ' });
  assert.equal(giu.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(giu.maChot, '82082000');
  assert.equal(giu.kiemVet.dat, true);
  assert.equal(giu.daChot, false, 'mục còn giả định thì chỉ là mã dự kiến, chờ người khai xác nhận');
  assert.equal(giu.hopDongKetQua.status, 'REVIEW');
  // Ca ngược: khách chưa nói chất liệu, thêm chữ vào tên, hoặc chất liệu trái giả định, thì theo phễu như trước.
  for (const dauVao of [{ tenHang: 'Hạt dao bào' }, { tenHang: 'Hạt dao bào', chatLieu: 'thép' }, { tenHang: 'Hạt dao bào', moTa: 'lắp trên máy tiện' }, { tenHang: 'Hạt dao bào gỗ' }, { tenHang: 'Hạt dao bào', chatLieu: 'nhựa' }]) {
    const kq = await chay(dauVao);
    assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI, JSON.stringify(dauVao));
    assert.equal(kq.maChot, null);
  }
});

await test('25. Bất biến chuKyKetQuaH4 khi tắt cờ (dungPheu7Kenh=false, dauBangBac4=false) giữ nguyên hành vi cũ', async () => {
  const ds8 = ['8413', '8414', '8419', '8421', '8424', '8481', '8482', '8483'];
  const cacCa = [
    { tenHang: 'Móng tay giả' },
    { tenHang: 'Máy cưa xích' },
    {
      nhom4DauVao: '8481',
      tenHang: 'Van điện từ 6V',
      moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
      duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    },
    {
      tenHang: 'Thiết bị đa dạng',
      ungVien4: ds8,
    },
  ];
  for (const dauVao of cacCa) {
    const kqMacDinh = await diBacPhanLoai(dauVao, { kemRuiRo: false, boQuaKetLuanCuaA: Boolean(dauVao.ungVien4) });
    const kqTatCo = await diBacPhanLoai(dauVao, {
      dungPheu7Kenh: false,
      dauBangBac4: false,
      kemRuiRo: false,
      boQuaKetLuanCuaA: Boolean(dauVao.ungVien4),
    });
    assert.equal(chuKyKetQuaH4(kqMacDinh), chuKyKetQuaH4(kqTatCo));
    assert.equal(kqTatCo.nhatKyGoi.some((b) => b.vongBang !== undefined), false);
    if (dauVao.ungVien4) {
      assert.equal(kqTatCo.nhatKyGoi.filter((b) => b.bac === '4 số').length, 1);
      assert.equal(kqTatCo.nhatKyGoi[0].soLuaChon, 5, 'khi tắt cờ phải cắt cứng tối đa 5 nhóm ở bậc 4');
    }
  }
});

await test('28. Cổng (a) QT #1830: DUNG_HOI_DAU_BANG_BAC_4 luôn giữ đủ dsNhatBang ở đầu cauHoi[0].luaChon (cả câu hợp nhất lẫn câu chuyên biệt)', async () => {
  // (a1) 10 ứng viên chia 2 bảng: Bảng 1 thắng 8413, Bảng 2 DUNG_HOI dự phòng
  const ds10 = ['8413', '8414', '8419', '8421', '8424', '8481', '8482', '8483', '8484', '8485'];
  const kqHopNhat = await diBacPhanLoai(
    { tenHang: 'Thiết bị công nghiệp đa năng', ungVien4: ds10 },
    {
      dauBangBac4: true,
      boQuaKetLuanCuaA: true,
      kemRuiRo: false,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số' && ctx.vongBang === 1) {
          return {
            quyetDinh: 'CHON',
            chon: 'bieu:8413',
            trich: [{ id: 'bieu:8413', cau: chu('bieu:8413') }],
          };
        }
        if (goi.bac === '4 số') {
          return { quyetDinh: 'DUNG_HOI', thieu: ['chon_nhom_4'], lyDo: 'Chưa loại trừ được bảng 2.' };
        }
        return chonBuocTatDinh(goi, ctx);
      },
    },
  );
  assert.equal(kqHopNhat.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqHopNhat.lyDoDung, 'DUNG_HOI_DAU_BANG_BAC_4');
  assert.ok(kqHopNhat.ungVienConSong.includes('8413'));
  assert.equal(kqHopNhat.cauHoi.length, 1);
  assert.equal(kqHopNhat.cauHoi[0].khoa, 'chon_duoi_bac4_hop_nhat');
  assert.ok(Array.isArray(kqHopNhat.cauHoi[0].luaChon) && kqHopNhat.cauHoi[0].luaChon.length >= 6);
  assert.equal(kqHopNhat.cauHoi[0].luaChon[0].value, 'bieu:8413');
  assert.ok(kqHopNhat.cauHoi[0].canCuCau.every((cc) => chu(cc.idCau) != null));
  assert.ok(kqHopNhat.cauHoi[0].canCuCau.some((cc) => cc.idCau === 'bieu:8413'));
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kqHopNhat)), false);

  // (a2) 12 ứng viên chia 3 bảng: Bảng 1 thắng 8413, Bảng 2 thắng 8481, Bảng 3 trả câu chuyên biệt cuaA_bac4_1 không có luaChon
  const ds12 = ['8413', '8414', '8419', '8421', '8424', '8428', '8431', '8467', '8481', '8482', '8483', '8501'];
  const kqChuyenBiet = await diBacPhanLoai(
    { tenHang: 'Thiết bị công nghiệp đa năng', ungVien4: ds12 },
    {
      dauBangBac4: true,
      boQuaKetLuanCuaA: true,
      kemRuiRo: false,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số' && ctx.vongBang === 1) {
          return { quyetDinh: 'CHON', chon: 'bieu:8413', trich: [{ id: 'bieu:8413', cau: chu('bieu:8413') }] };
        }
        if (goi.bac === '4 số' && ctx.vongBang === 2) {
          return { quyetDinh: 'CHON', chon: 'bieu:8481', trich: [{ id: 'bieu:8481', cau: chu('bieu:8481') }] };
        }
        if (goi.bac === '4 số') {
          return {
            quyetDinh: 'DUNG_HOI',
            cauHoi: [{
              khoa: 'cuaA_bac4_1',
              noiDung: 'Hàng dùng để truyền động cơ khí hay biến đổi điện năng?',
              canCuCau: [{ idCau: 'bieu:8483' }, { idCau: 'bieu:8501' }],
            }],
            thieu: ['cong_dung_chinh'],
            lyDo: 'Cần dữ kiện chuyên biệt bảng 3.',
          };
        }
        return chonBuocTatDinh(goi, ctx);
      },
    },
  );
  assert.equal(kqChuyenBiet.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kqChuyenBiet.lyDoDung, 'DUNG_HOI_DAU_BANG_BAC_4');
  assert.ok(kqChuyenBiet.ungVienConSong.includes('8413') && kqChuyenBiet.ungVienConSong.includes('8481'));
  assert.equal(kqChuyenBiet.cauHoi[0].khoa, 'cuaA_bac4_1');
  const dsGiaTri0 = (kqChuyenBiet.cauHoi[0].luaChon || []).map((x) => x.value);
  assert.equal(dsGiaTri0[0], 'bieu:8413');
  assert.equal(dsGiaTri0[1], 'bieu:8481');
  assert.equal(new Set(dsGiaTri0).size, dsGiaTri0.length, 'luaChon không được trùng lặp');
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kqChuyenBiet)), false);
});

await test('29. Cổng (b) QT #1830: chonBuocTatDinh chặn chọn giả trên bảng nhóm xa khi cuaA.thucThe toàn cục có >= 2 nhóm cạnh tranh', async () => {
  const goiBang2 = goiBac({ ungVien: ['4421', '7013', '7323', '6912', '7615'], q: 'khay đựng đồ', du: true });
  const kqChanGia = await chonBuocTatDinh(goiBang2, {
    dauVao: { tenHang: 'Khay đựng đồ' },
    cuaA: {
      thucThe: [
        { id: 'tt:nhua', timBang: 'ten', vaCham: false, thuoc: [{ nut: 'bieu:3926' }] },
        { id: 'tt:go', timBang: 'ten', vaCham: false, thuoc: [{ nut: 'bieu:4421' }] },
      ],
    },
  });
  assert.equal(kqChanGia.quyetDinh, 'DUNG_HOI', 'phải dừng hỏi, không được chọn giả 4421 khi thực thể toàn cục còn 3926');
  assert.equal(kqChanGia.chon ?? null, null);

  // Ca đối chứng dương: cuaA.thucThe toàn cục hội tụ duy nhất 4202 -> Bảng 1 có 4202 chọn đúng 4202, Bảng 2 không có 4202 dừng hỏi
  const cuaAHoiTu1 = {
    thucThe: [
      { id: 'tt:tui', timBang: 'ten', vaCham: false, thuoc: [{ nut: 'bieu:4202' }] },
    ],
  };
  const goiCo4202 = goiBac({ ungVien: ['4202', '3926', '4421', '7013', '7323'], q: 'túi xách tay', du: true });
  const kqBang1 = await chonBuocTatDinh(goiCo4202, {
    dauVao: { tenHang: 'Túi xách tay' },
    cuaA: cuaAHoiTu1,
  });
  assert.equal(kqBang1.quyetDinh, 'CHON');
  assert.equal(kqBang1.chon, 'bieu:4202');

  const goiKhong4202 = goiBac({ ungVien: ['6912', '7013', '7323', '7615', '8481'], q: 'túi xách tay', du: true });
  const kqBangKhac = await chonBuocTatDinh(goiKhong4202, {
    dauVao: { tenHang: 'Túi xách tay' },
    cuaA: cuaAHoiTu1,
  });
  assert.equal(kqBangKhac.quyetDinh, 'DUNG_HOI');
  assert.equal(kqBangKhac.chon ?? null, null);
});

await test('30. Cổng (c) QT #1830: 3 bảng bậc 4 (15 nhóm) đều DUNG_HOI không có diemMoHo -> gom gọn thành đúng 1 câu chon_duoi_bac4_hop_nhat', async () => {
  const ds15 = [
    '8413', '8414', '8419', '8421', '8424',
    '8428', '8431', '8467', '8481', '8482',
    '8483', '8484', '8485', '8501', '8504',
  ];
  const kq = await diBacPhanLoai(
    { tenHang: 'Thiết bị cơ điện công nghiệp', ungVien4: ds15 },
    {
      dauBangBac4: true,
      boQuaKetLuanCuaA: true,
      kemRuiRo: false,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số') {
          return { quyetDinh: 'DUNG_HOI', thieu: ['chon_nhom_4'], lyDo: 'Chưa đủ căn cứ loại trừ ở bảng này.' };
        }
        return chonBuocTatDinh(goi, ctx);
      },
    },
  );
  assert.equal(kq.trangThai, TRANG_THAI_H4.DUNG_HOI);
  assert.equal(kq.lyDoDung, 'DUNG_HOI_DAU_BANG_BAC_4');
  assert.equal(kq.nhatKyGoi.filter((b) => b.bac === '4 số').length, 3, 'phải đi qua đủ 3 bảng đấu');
  assert.equal(kq.ungVienConSong.length, 15);
  assert.equal(kq.cauHoi.length, 1, '3 câu dự phòng từ 3 bảng kẹt phải được gộp thành đúng 1 câu');
  assert.equal(kq.cauHoi[0].khoa, 'chon_duoi_bac4_hop_nhat');
  assert.ok(Array.isArray(kq.cauHoi[0].luaChon) && kq.cauHoi[0].luaChon.length === 6);
  assert.ok(Array.isArray(kq.cauHoi[0].canCuCau) && kq.cauHoi[0].canCuCau.length >= 4);
  assert.ok(kq.cauHoi[0].canCuCau.every((cc) => chu(cc.idCau) != null));
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kq)), false);
});

await test('31. Hồi quy N3 (#3061): giữ nguyên văn ký tự phần trăm trong vet qua diBacPhanLoai và chốt trọn luồng cầu nối + luật dừng S7', async () => {
  const chu22071000 = chu('bieu:22071000');
  assert.equal(typeof chu22071000, 'string');
  assert.equal(chu22071000.includes(KY_TU_PHAN_TRAM), true, 'dòng biểu thuế bieu:22071000 phải thực sự chứa ký tự phần trăm');
  const chu040210 = chu('bieu:040210');
  assert.equal(typeof chu040210, 'string');
  assert.equal(chu040210.includes(KY_TU_PHAN_TRAM), true, 'phân nhóm bieu:040210 (cha của 04021091) phải thực sự chứa ký tự phần trăm');

  // Kiểm trực tiếp qua diBacPhanLoai trên 22071000
  const kqDiBac = await diBacPhanLoai(
    { nhom4DauVao: '2207', tenHang: 'Cồn etylic chưa biến tính nồng độ 96 phần trăm', duKien: { chonNut: '22071000' } },
    { kemRuiRo: false, dungPheu7Kenh: true },
  );
  assert.equal(kqDiBac.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqDiBac.maChot, '22071000');
  assert.equal(
    kqDiBac.vet.some((b) => (b.trich || []).some((t) => String(t.cau || '').includes(KY_TU_PHAN_TRAM))),
    true,
    'vet đi ra từ diBacPhanLoai phải giữ nguyên văn ký tự phần trăm của biểu thuế',
  );
  const kvDiBac = kiemVet({ vet: kqDiBac.vet });
  assert.equal(kvDiBac.dat, true, `kiemVet sau diBacPhanLoai phải đạt, thực tế: ${JSON.stringify(kvDiBac.goiY)}`);
  assert.equal(kvDiBac.sai, 0);

  // Kiểm trọn luồng cầu nối S7 + luật dừng S7 (moSoCa -> chayMotLuotHoiThoai -> traLoiTienTri -> nhanTraLoi)
  const cacCaS7 = [
    { ma8: '22071000', loiKhach: 'Cồn etylic chưa biến tính' },
    { ma8: '04021091', loiKhach: 'Bột sữa nâu (Caramelised milk powder)' },
  ];
  for (const ca of cacCaS7) {
    let soCa = moSoCa({
      maLuot: `n3-${ca.ma8}`,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: ca.loiKhach,
    });
    let loiRaCuoi = null;
    let kqCuoi = null;
    for (let luot = 0; luot < 6; luot += 1) {
      const kqLuot = await chayMotLuotHoiThoai(soCa, {
        dauVaoBoSung: { nhom4DauVao: ca.ma8.slice(0, 4) },
        diBacOpts: { kemRuiRo: false, dungPheu7Kenh: true },
      });
      soCa = kqLuot.soCa;
      loiRaCuoi = kqLuot.loiRa;
      kqCuoi = kqLuot.ketQuaBoDiBac;
      if (loiRaCuoi.loai !== 'DUNG_HOI') break;
      const phanHoi = traLoiTienTri(loiRaCuoi.cauHoi, { maDung: ca.ma8 });
      soCa = nhanTraLoi(soCa, { loiKhach: phanHoi.loiKhach, duKien: phanHoi.duKien });
    }
    assert.ok(kqCuoi && Array.isArray(kqCuoi.vet) && kqCuoi.vet.length >= 2);
    assert.equal(
      kqCuoi.vet.some((b) => (b.trich || []).some((t) => String(t.cau || '').includes(KY_TU_PHAN_TRAM))),
      true,
      `vet của ca ${ca.ma8} phải giữ nguyên văn ký tự phần trăm`,
    );
    const kvS7 = kiemVet({ vet: soCa.vet });
    assert.equal(kvS7.dat, true, `kiemVet(soCa.vet) của ca ${ca.ma8} phải đạt`);
    assert.equal(kvS7.sai, 0);
    assert.equal(loiRaCuoi?.loai, 'CHOT', `luật dừng S7 phải trả CHOT cho ${ca.ma8}, thực tế: ${JSON.stringify(loiRaCuoi)}`);
    assert.equal(loiRaCuoi?.maChot, ca.ma8);
  }
});

await test('32. Ca ngược N3 (#3061 R2): chỉ giữ nguyên văn lá trích luật có toạ độ, làm sạch mọi chữ khách/máy viết và không chia sẻ tham chiếu', async () => {
  // 1. Gọi thật diBacPhanLoai với chữ khách chứa ký tự phần trăm: ketQuaB0.nguonChungCo[0].trich phải sạch 0 ký tự phần trăm
  const kqB0 = await diBacPhanLoai(
    { tenHang: `Động cơ bước NEMA 23 hiệu suất 95${KY_TU_PHAN_TRAM}` },
    { kemRuiRo: false, dungPheu7Kenh: false },
  );
  assert.ok(Array.isArray(kqB0.ketQuaB0?.nguonChungCo) && kqB0.ketQuaB0.nguonChungCo.length >= 1);
  assert.equal(kqB0.ketQuaB0.nguonChungCo[0].trich, 'Động cơ bước NEMA 23 hiệu suất 95 phần trăm');
  assert.equal(RE_KY_TU_PHAN_TRAM.test(kqB0.ketQuaB0.nguonChungCo[0].trich), false);
  assert.equal(RE_KY_TU_PHAN_TRAM.test(JSON.stringify(kqB0)), false);

  // 2. Kiểm laToaDoLuat và lamSachPhanTram theo từng trường lá
  assert.equal(laToaDoLuat('bieu:040120'), true);
  assert.equal(laToaDoLuat('phan:XVI:cg:1:a'), true);
  assert.equal(laToaDoLuat('gir:1#1'), true);
  assert.equal(laToaDoLuat('khongPhaiToaDo'), false);
  assert.equal(laToaDoLuat(''), false);

  const cauLuatCoPhanTram = `Hàm lượng chất béo trên 1${KY_TU_PHAN_TRAM} nhưng không quá 6${KY_TU_PHAN_TRAM}`;
  const chuoiMayViet = `Độ tin cậy 95${KY_TU_PHAN_TRAM} và thuế suất 10${KY_TU_PHAN_TRAM}`;
  assert.equal(lamSachPhanTram(chuoiMayViet), 'Độ tin cậy 95 phần trăm và thuế suất 10 phần trăm');

  const dauVao = {
    noiDung: `Cần xác nhận nồng độ có trên 80${KY_TU_PHAN_TRAM} không?`,
    lyDo: `Chưa rõ hàm lượng 1.5${KY_TU_PHAN_TRAM}`,
    lyDoDung: `Thiếu dữ kiện ngưỡng 50${KY_TU_PHAN_TRAM}`,
    canhBao: `Chênh lệch thuế 15${KY_TU_PHAN_TRAM}`,
    reviewReasons: [`Tiền lệ lệch mức 20${KY_TU_PHAN_TRAM}`],
    nguonChungCo: [{ nguon: 'moTaKhach', trich: `Động cơ bước NEMA 23 hiệu suất 95${KY_TU_PHAN_TRAM}` }],
    vet: [{
      bac: 6,
      chon: 'bieu:040120',
      lyDo: `Chọn theo ngưỡng béo trên 1${KY_TU_PHAN_TRAM}`,
      trich: [{ id: 'bieu:040120', cau: cauLuatCoPhanTram }],
    }],
    trich: [{ id: 'bieu:040120', cau: cauLuatCoPhanTram }],
    nguyenVan: cauLuatCoPhanTram,
    canCuCau: [{ idCau: 'bieu:040120', nguyenVan: cauLuatCoPhanTram, trich: cauLuatCoPhanTram }],
    kiemVet: {
      dat: true,
      trich: [{ id: 'bieu:040120', nguyenVan: cauLuatCoPhanTram }],
      chuLuat: {
        'bieu:040120': cauLuatCoPhanTram,
        khongPhaiToaDo: `Ghi chú máy mức 50${KY_TU_PHAN_TRAM}`,
      },
    },
    canCu: { idCau: 'bieu:040120', lyDo: `Đối chiếu mức 1${KY_TU_PHAN_TRAM}` },
    canCuPhapLy: {
      ghiChu: `Thuế suất ưu đãi 10${KY_TU_PHAN_TRAM}`,
      trich: `Văn bản không gắn toạ độ mức 10${KY_TU_PHAN_TRAM}`,
    },
    trichDan: [{ idCau: 'bieu:040120', nguyenVan: cauLuatCoPhanTram, trich: cauLuatCoPhanTram }],
  };

  const kq = lamSachPhanTram(dauVao);

  // Làm sạch 0x25 ở mọi chuỗi máy/khách viết và khoá không có toạ độ
  assert.equal(kq.noiDung, 'Cần xác nhận nồng độ có trên 80 phần trăm không?');
  assert.equal(kq.lyDo, 'Chưa rõ hàm lượng 1.5 phần trăm');
  assert.equal(kq.lyDoDung, 'Thiếu dữ kiện ngưỡng 50 phần trăm');
  assert.equal(kq.canhBao, 'Chênh lệch thuế 15 phần trăm');
  assert.deepEqual(kq.reviewReasons, ['Tiền lệ lệch mức 20 phần trăm']);
  assert.equal(kq.vet[0].lyDo, 'Chọn theo ngưỡng béo trên 1 phần trăm');
  assert.equal(kq.canCu.lyDo, 'Đối chiếu mức 1 phần trăm');
  assert.equal(kq.canCuPhapLy.ghiChu, 'Thuế suất ưu đãi 10 phần trăm');
  assert.equal(kq.canCuPhapLy.trich, 'Văn bản không gắn toạ độ mức 10 phần trăm');
  assert.equal(kq.nguonChungCo[0].trich, 'Động cơ bước NEMA 23 hiệu suất 95 phần trăm');
  assert.equal(kq.kiemVet.chuLuat.khongPhaiToaDo, 'Ghi chú máy mức 50 phần trăm');

  // Giữ nguyên văn ở mọi lá trích luật có toạ độ luật thật hoặc lá nguyenVan
  assert.equal(kq.vet[0].trich[0].cau, cauLuatCoPhanTram);
  assert.equal(kq.trich[0].cau, cauLuatCoPhanTram);
  assert.equal(kq.nguyenVan, cauLuatCoPhanTram);
  assert.equal(kq.canCuCau[0].nguyenVan, cauLuatCoPhanTram);
  assert.equal(kq.canCuCau[0].trich, cauLuatCoPhanTram);
  assert.equal(kq.kiemVet.chuLuat['bieu:040120'], cauLuatCoPhanTram);
  assert.equal(kq.kiemVet.trich[0].nguyenVan, cauLuatCoPhanTram);
  assert.equal(kq.trichDan[0].nguyenVan, cauLuatCoPhanTram);
  assert.equal(kq.trichDan[0].trich, cauLuatCoPhanTram);

  // 3. Không chia sẻ tham chiếu (0 mutable aliasing)
  assert.notEqual(kq, dauVao);
  assert.notEqual(kq.vet, dauVao.vet);
  assert.notEqual(kq.vet[0], dauVao.vet[0]);
  assert.notEqual(kq.vet[0].trich, dauVao.vet[0].trich);
  assert.notEqual(kq.vet[0].trich[0], dauVao.vet[0].trich[0]);
  assert.notEqual(kq.kiemVet, dauVao.kiemVet);
  assert.notEqual(kq.kiemVet.chuLuat, dauVao.kiemVet.chuLuat);
});

await test('33. Dương tính N2 (#3061): dungCauHoiTuGoi giữ đủ nhánh con > 6 (kể cả nhánh Loại khác cuối) và đi xuyên S7 tới CHOT mã đích vị trí thứ 7+', async () => {
  // 1. Nút biểu thuế thật có >= 7 nhánh con trực tiếp, không bị diemMoHo chặn (bieu:0810: 8 nhánh, cuối là bieu:081090 - Loại khác)
  const goi0810 = goiBac({ nut: 'bieu:0810', du: true });
  assert.ok(goi0810 && !goi0810.loi && Array.isArray(goi0810.luaChon));
  assert.ok(goi0810.luaChon.length >= 7, `kỳ vọng bieu:0810 có >= 7 nhánh con, thực tế ${goi0810.luaChon.length}`);
  assert.ok(
    /Loại khác/i.test(String(goi0810.luaChon[goi0810.luaChon.length - 1].chu || '')),
    'nhánh cuối của bieu:0810 phải là nhánh Loại khác',
  );

  // 2. Kiểm trực tiếp cả hai nhánh dungCauHoiTuGoi: chon_duoi_* và cuaA.hoiKhach (kèm kiểm thêm nút 10 nhánh bieu:848180)
  const kiemDuNhanhVaCanCu = (goi, dsCau, nhan) => {
    assert.ok(Array.isArray(dsCau) && dsCau.length >= 1, `${nhan}: phải trả ít nhất 1 câu hỏi`);
    const c0 = dsCau[0];
    const nhanhCoChu = goi.luaChon.filter((l) => chu(l.id) != null);
    assert.equal(c0.luaChon.length, goi.luaChon.length, `${nhan}: luaChon không được cắt 6`);
    assert.equal(c0.canCuCau.length, nhanhCoChu.length, `${nhan}: canCuCau không được cắt 4`);
    for (let idx = 6; idx < goi.luaChon.length; idx += 1) {
      const id = goi.luaChon[idx].id;
      assert.ok(c0.luaChon.some((o) => o.value === id), `${nhan}: thiếu lựa chọn ở vị trí index ${idx} (${id})`);
      if (chu(id) != null) {
        assert.ok(c0.canCuCau.some((cc) => cc.idCau === id), `${nhan}: thiếu canCuCau ở vị trí index ${idx} (${id})`);
      }
    }
  };

  const cauChonDuoi = dungCauHoiTuGoi(goi0810);
  assert.equal(cauChonDuoi[0].khoa, 'chon_duoi_bieu_0810');
  kiemDuNhanhVaCanCu(goi0810, cauChonDuoi, 'chon_duoi_bieu_0810');

  const cuaAGia0810 = {
    hoiKhach: {
      bac: 6,
      ungVien: [goi0810.nut],
      cauHoi: ['Hàng hóa thuộc loại quả tươi nào trong nhóm 08.10?'],
    },
  };
  const cauCuaA0810 = dungCauHoiTuGoi(goi0810, '', cuaAGia0810);
  assert.equal(cauCuaA0810[0].khoa, 'cuaA_bac6_1');
  kiemDuNhanhVaCanCu(goi0810, cauCuaA0810, 'cuaA_bieu_0810');

  const goi848180 = goiBac({ nut: 'bieu:848180', du: true });
  assert.ok(goi848180 && !goi848180.loi && goi848180.luaChon.length >= 10);
  const cauCuaA848180 = dungCauHoiTuGoi(goi848180, '', {
    hoiKhach: {
      bac: 6,
      ungVien: [goi848180.nut],
      cauHoi: ['Van thuộc loại nào dưới phân nhóm 8481.80?'],
    },
  });
  assert.equal(cauCuaA848180[0].khoa, 'cuaA_bac6_1');
  kiemDuNhanhVaCanCu(goi848180, cauCuaA848180, 'cuaA_bieu_848180');

  // 3. Kiểm xuyên suốt cầu nối S7 (chayMotLuotHoiThoai + traLoiTienTri + nhanTraLoi) cho 2 mã đích nằm ở vị trí thứ 7 và thứ 8 (Loại khác)
  const cacCaDichSau6 = [
    { nhom4: '0810', maDich8So: '08109099', loiKhach: 'Quả tươi nhiệt đới chưa nêu cụ thể', luotNutRongToiThieu: 2 },
    { nhom4: '0810', maDich8So: '08107000', loiKhach: 'Quả tươi nguyên trái thu hoạch mùa thu', luotNutRongToiThieu: 1 },
  ];
  for (const ca of cacCaDichSau6) {
    let soCa = moSoCa({
      maLuot: `n2-${ca.maDich8So}`,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: ca.loiKhach,
    });
    let loiRaCuoi = null;
    let soLuotNutRong = 0;
    for (let luot = 0; luot < 6; luot += 1) {
      const kqLuot = await chayMotLuotHoiThoai(soCa, {
        dauVaoBoSung: { nhom4DauVao: ca.nhom4 },
        diBacOpts: { kemRuiRo: false, dungPheu7Kenh: true },
      });
      soCa = kqLuot.soCa;
      loiRaCuoi = kqLuot.loiRa;
      if (loiRaCuoi.loai !== 'DUNG_HOI') break;
      const cau = loiRaCuoi.cauHoi[0];
      const phanHoi = traLoiTienTri(loiRaCuoi.cauHoi, { maDung: ca.maDich8So });
      if (soCa.ungVien.conSong.length >= 7) {
        soLuotNutRong += 1;
        assert.equal(loiRaCuoi.loai, 'DUNG_HOI');
        assert.ok(Array.isArray(cau.luaChon) && cau.luaChon.length >= 7, `${ca.maDich8So}: luaChon phải >= 7`);
        assert.equal(cau.luaChon.length, soCa.ungVien.conSong.length, `${ca.maDich8So}: luaChon phải khớp toàn bộ conSong`);
        assert.ok(
          soCa.ungVien.conSong.every((s) => (cau.ungVienPhanBiet || []).includes(s)),
          `${ca.maDich8So}: ungVienPhanBiet phải phủ đủ 100 phần trăm conSong`,
        );
        assert.equal(phanHoi.cauBay.length, 0, `${ca.maDich8So}: traLoiTienTri không được gặp câu bẫy`);
        const dkChon = phanHoi.duKien.find((d) => d.khoa === cau.khoa);
        const viTriChon = cau.luaChon.findIndex((o) => String(o.value) === String(dkChon?.giaTri));
        assert.ok(viTriChon >= 6, `${ca.maDich8So}: phải chọn đúng nhánh từ vị trí thứ 7 trở đi (index >= 6), thực tế ${viTriChon}`);
      }
      soCa = nhanTraLoi(soCa, { loiKhach: phanHoi.loiKhach, duKien: phanHoi.duKien });
    }
    assert.ok(
      soLuotNutRong >= ca.luotNutRongToiThieu,
      `${ca.maDich8So}: kỳ vọng ít nhất ${ca.luotNutRongToiThieu} lượt nút >= 7 nhánh, thực tế ${soLuotNutRong}`,
    );
    assert.equal(loiRaCuoi?.loai, 'CHOT', `${ca.maDich8So}: phải đạt CHOT, thực tế ${JSON.stringify(loiRaCuoi)}`);
    assert.equal(loiRaCuoi?.maChot, ca.maDich8So);
    const kv = kiemVet({ vet: soCa.vet });
    assert.equal(kv.dat, true, `${ca.maDich8So}: kiemVet phải đạt`);
    assert.equal(kv.sai, 0);
  }
});

await test('34. Phản chứng / Bất biến S7 N2 (#3061): nút >= 7 nhánh không lọt ứng viên nào trong conSong và không đánh rơi canCuCau ngoài 6 nhánh đầu', async () => {
  const cacNhomRong = [
    { nhom4: '0810', loiKhach: 'Quả tươi chưa phân loại' },
    { nhom4: '2902', loiKhach: 'Hydrocarbon mạch vòng công nghiệp' },
    { nhom4: '2915', loiKhach: 'Axit monocarboxylic mạch hở no' },
  ];
  for (const mau of cacNhomRong) {
    const goi = goiBac({ nut: `bieu:${mau.nhom4}`, du: true });
    assert.ok(goi && !goi.loi && goi.luaChon.length >= 7, `${mau.nhom4}: phải có >= 7 nhánh con`);

    const soCaDau = moSoCa({
      maLuot: `n2-bat-bien-${mau.nhom4}`,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: mau.loiKhach,
    });
    const kqLuot = await chayMotLuotHoiThoai(soCaDau, {
      dauVaoBoSung: { nhom4DauVao: mau.nhom4 },
      diBacOpts: { kemRuiRo: false, dungPheu7Kenh: true },
    });
    assert.equal(kqLuot.loiRa.loai, 'DUNG_HOI', `${mau.nhom4}: lượt 1 phải DUNG_HOI`);
    const conSong = kqLuot.soCa.ungVien.conSong;
    assert.ok(conSong.length >= 7, `${mau.nhom4}: conSong phải >= 7`);
    const cau = kqLuot.loiRa.cauHoi[0];
    assert.ok(cau && Array.isArray(cau.luaChon) && cau.luaChon.length === conSong.length);

    // Bất biến 1: mọi s trong conSong đều có mặt trong ungVienPhanBiet và có ít nhất 1 opt.giu chứa s (0 ứng viên bị lọt)
    for (const s of conSong) {
      assert.ok(
        Array.isArray(cau.ungVienPhanBiet) && cau.ungVienPhanBiet.includes(s),
        `${mau.nhom4}: ứng viên ${s} bị lọt khỏi ungVienPhanBiet`,
      );
      assert.ok(
        cau.luaChon.some((opt) => Array.isArray(opt.giu) && opt.giu.includes(s)),
        `${mau.nhom4}: ứng viên ${s} không có opt.giu nào giữ`,
      );
    }

    // Bất biến 2: mọi lựa chọn từ vị trí thứ 7 trở đi (index >= 6) không bị đánh rơi căn cứ canCuCau
    const tapCanCu = new Set((cau.canCuCau || []).map((cc) => cc.idCau));
    const luaChonSau6 = cau.luaChon.slice(6);
    assert.ok(luaChonSau6.length >= 1, `${mau.nhom4}: phải có ít nhất 1 lựa chọn ngoài 6 nhánh đầu`);
    for (const opt of luaChonSau6) {
      if (chu(opt.value) != null) {
        assert.ok(tapCanCu.has(opt.value), `${mau.nhom4}: lựa chọn ngoài 6 nhánh đầu (${opt.value}) bị rơi canCuCau`);
      }
    }
    const kyVongCanCu = goi.luaChon.filter((l) => chu(l.id) != null).length;
    assert.equal(cau.canCuCau.length, kyVongCanCu, `${mau.nhom4}: canCuCau phải giữ đủ ${kyVongCanCu} nhánh có chữ`);

    // Bất biến 3: traLoiTienTri với mọi nhánh ngoài 6 nhánh đầu đều không gặp câu bẫy
    for (const opt of luaChonSau6) {
      const maThu = String(opt.value).replace(/^bieu:/, '');
      const ph = traLoiTienTri([cau], { maDung: maThu });
      assert.equal(ph.cauBay.length, 0, `${mau.nhom4}: nhánh ${opt.value} bị biến thành câu bẫy`);
    }
  }
});

await test('35. Dương tính N1 (#3061): câu mở moHo_* không chặn câu cây biểu chon_duoi_*, đi xuyên S7 tới CHOT và giữ trọn canhBaoRanhGioi kèm căn cứ', async () => {
  // 1. Kiểm trực tiếp dungCauHoiTuGoi trên nút có diemMoHo CHƯA ĐỦ DỮ KIỆN và >= 2 nhánh con
  for (const nut of ['bieu:3926', 'bieu:392690', 'bieu:8471']) {
    const goi = goiBac({ nut, du: true });
    assert.ok(goi && !goi.loi && Array.isArray(goi.luaChon) && goi.luaChon.length >= 2);
    const coMoHoHoi = (goi.diemMoHo || []).some(
      (m) => m && /CHƯA ĐỦ DỮ KIỆN/i.test(String(m.ketLuan || '')) && Boolean(Array.isArray(m.hoiKhach) ? m.hoiKhach[0] : m.hoiKhach),
    );
    assert.equal(coMoHoHoi, true, `${nut} phải có diemMoHo CHƯA ĐỦ DỮ KIỆN`);

    const dsCau = dungCauHoiTuGoi(goi);
    assert.ok(dsCau.length >= 2, `${nut}: phải trả cả câu cây biểu lẫn câu mở moHo_*`);
    assert.ok(dsCau[0].khoa.startsWith('chon_duoi_'), `${nut}: câu đầu tiên phải là chon_duoi_*, thực tế ${dsCau[0].khoa}`);
    assert.equal(dsCau[0].luaChon.length, goi.luaChon.length, `${nut}: chon_duoi_* phải giữ đủ luaChon`);
    assert.equal(
      dsCau[0].canCuCau.length,
      goi.luaChon.filter((l) => chu(l.id) != null).length,
      `${nut}: chon_duoi_* phải giữ đủ canCuCau`,
    );
    assert.ok(dsCau.slice(1).some((c) => String(c.khoa || '').startsWith('moHo_')), `${nut}: câu moHo_* vẫn đi kèm sau câu cây biểu`);
  }

  // Trường hợp biên luaChon.length < 2: khi không còn >= 2 nhánh con mới trả riêng cauMoHo
  const goiMotNhanh = {
    nut: 'bieu:3926',
    luaChon: [{ id: 'bieu:392610', chu: chu('bieu:392610') }],
    diemMoHo: [{
      id: 'mh:test:1',
      van: 'Điểm mơ hồ biên',
      ketLuan: 'CHƯA ĐỦ DỮ KIỆN',
      hoiKhach: 'Cần xác nhận thêm cấu tạo sản phẩm?',
      luat: { 'bieu:392610': chu('bieu:392610') },
    }],
  };
  const cauMotNhanh = dungCauHoiTuGoi(goiMotNhanh);
  assert.equal(cauMotNhanh.length, 1);
  assert.equal(cauMotNhanh[0].khoa, 'moHo_mh:test:1');

  // 2. Kiểm xuyên suốt S7 (moSoCa -> chayMotLuotHoiThoai -> traLoiTienTri -> nhanTraLoi) trên 2 ca thật có diemMoHo ở bậc 4 và bậc 6
  const kiemCanhBaoHopLe = (dsCanhBao, nhan) => {
    assert.ok(Array.isArray(dsCanhBao) && dsCanhBao.length >= 1, `${nhan}: canhBaoRanhGioi không được rỗng`);
    for (const cb of dsCanhBao) {
      assert.ok(typeof cb.id === 'string' && cb.id.length > 0, `${nhan}: cảnh báo phải có id`);
      assert.ok(Array.isArray(cb.canCuCau) && cb.canCuCau.length >= 1, `${nhan}: cảnh báo ${cb.id} phải có canCuCau`);
      for (const cc of cb.canCuCau) {
        const goc = chu(cc.idCau);
        assert.notEqual(goc, null, `${nhan}: idCau ${cc.idCau} không có trong ghim-toa-do`);
        assert.equal(cc.nguyenVan, goc, `${nhan}: nguyenVan của ${cc.idCau} phải khớp nguyên văn ghim-toa-do`);
      }
    }
  };

  const cacCaN1 = [
    {
      nhom4: '3926',
      maDich8So: '39269099',
      loiKhach: 'Chi tiết nhựa kỹ thuật đúc khuôn công nghiệp',
      nutCoMoHo: ['bieu:3926', 'bieu:392690'],
    },
    {
      nhom4: '8471',
      maDich8So: '84713090',
      loiKhach: 'Máy xử lý dữ liệu tự động dạng xách tay',
      nutCoMoHo: ['bieu:8471', 'bieu:847130'],
    },
  ];

  for (const ca of cacCaN1) {
    let soCa = moSoCa({
      maLuot: `n1-${ca.maDich8So}`,
      kenh: 'ERP',
      nguoiTraLoi: 'KHACH_GIA_LAP',
      loiKhach: ca.loiKhach,
    });
    let loiRaCuoi = null;
    let kqCuoi = null;
    const nutMoHoDaHoi = new Set();

    for (let luot = 0; luot < 6; luot += 1) {
      const kqLuot = await chayMotLuotHoiThoai(soCa, {
        dauVaoBoSung: { nhom4DauVao: ca.nhom4 },
        diBacOpts: { kemRuiRo: false, dungPheu7Kenh: true },
      });
      soCa = kqLuot.soCa;
      loiRaCuoi = kqLuot.loiRa;
      kqCuoi = kqLuot.ketQuaBoDiBac;

      if (loiRaCuoi.loai !== 'DUNG_HOI') break;

      const nutHienTai = kqCuoi?.nutHienTai;
      if (ca.nutCoMoHo.includes(nutHienTai)) {
        nutMoHoDaHoi.add(nutHienTai);
        assert.equal(loiRaCuoi.loai, 'DUNG_HOI', `${ca.maDich8So} tại ${nutHienTai} phải DUNG_HOI, không được kẹt CO_DIEU_KIEN`);
        assert.ok(
          loiRaCuoi.cauHoi.length >= 1 && String(loiRaCuoi.cauHoi[0].khoa || '').startsWith('chon_duoi_'),
          `${ca.maDich8So} tại ${nutHienTai}: phải hỏi câu chon_duoi_*, thực tế ${JSON.stringify(loiRaCuoi.cauHoi.map((c) => c.khoa))}`,
        );
        assert.ok(
          Array.isArray(loiRaCuoi.cauHoi[0].luaChon) && loiRaCuoi.cauHoi[0].luaChon.length >= 2,
          `${ca.maDich8So} tại ${nutHienTai}: câu hỏi phải có >= 2 luaChon`,
        );
        kiemCanhBaoHopLe(kqCuoi.canhBaoRanhGioi, `${ca.maDich8So}@DUNG_HOI(${nutHienTai})`);
        const goiNut = goiBac({ nut: nutHienTai, du: true });
        for (const m of goiNut.diemMoHo || []) {
          assert.ok(
            kqCuoi.canhBaoRanhGioi.some((cb) => cb.nut === nutHienTai && cb.id === m.id),
            `${ca.maDich8So}@DUNG_HOI(${nutHienTai}): thiếu cảnh báo ranh giới ${m.id}`,
          );
        }
      }

      const phanHoi = traLoiTienTri(loiRaCuoi.cauHoi, { maDung: ca.maDich8So });
      assert.equal(phanHoi.cauBay.length, 0, `${ca.maDich8So}: traLoiTienTri không được gặp câu bẫy`);
      soCa = nhanTraLoi(soCa, { loiKhach: phanHoi.loiKhach, duKien: phanHoi.duKien });
    }

    assert.ok(nutMoHoDaHoi.size >= 1, `${ca.maDich8So}: phải đi qua ít nhất 1 lượt DUNG_HOI tại nút có diemMoHo`);
    assert.equal(loiRaCuoi?.loai, 'CHOT', `${ca.maDich8So}: phải chốt tới CHOT, thực tế ${JSON.stringify(loiRaCuoi)}`);
    assert.equal(loiRaCuoi?.maChot, ca.maDich8So);
    assert.equal(kqCuoi?.hopDongKetQua?.status, 'RESOLVED_BY_TABLE', `${ca.maDich8So}: canhBaoRanhGioi không được hạ REVIEW`);
    const kv = kiemVet({ vet: soCa.vet });
    assert.equal(kv.dat, true, `${ca.maDich8So}: kiemVet phải đạt`);
    assert.equal(kv.sai, 0);

    kiemCanhBaoHopLe(kqCuoi.canhBaoRanhGioi, `${ca.maDich8So}@CHOT`);
    for (const nut of ca.nutCoMoHo) {
      const goiNut = goiBac({ nut, du: true });
      for (const m of goiNut.diemMoHo || []) {
        assert.ok(
          kqCuoi.canhBaoRanhGioi.some((cb) => cb.nut === nut && cb.id === m.id),
          `${ca.maDich8So}@CHOT: thiếu cảnh báo ranh giới ${m.id} của nút ${nut}`,
        );
      }
    }
  }
});

await test('36. Phản chứng / Bất biến N1 (#3061): quét 5 nút thật có diemMoHo CHƯA ĐỦ DỮ KIỆN và >= 2 nhánh con không bao giờ chỉ trả moHo_*; trichCanhBaoDiemMoHo chuẩn nguyên văn', async () => {
  const cacNutMoHo = ['bieu:3926', 'bieu:392690', 'bieu:3923', 'bieu:8471', 'bieu:3920'];
  for (const nut of cacNutMoHo) {
    const goi = goiBac({ nut, du: true });
    assert.ok(goi && !goi.loi && Array.isArray(goi.luaChon) && goi.luaChon.length >= 2, `${nut}: phải có >= 2 nhánh con`);
    const dsMoHoHoi = (goi.diemMoHo || []).filter(
      (m) => m && /CHƯA ĐỦ DỮ KIỆN/i.test(String(m.ketLuan || '')) && Boolean(Array.isArray(m.hoiKhach) ? m.hoiKhach[0] : m.hoiKhach),
    );
    assert.ok(dsMoHoHoi.length >= 1, `${nut}: phải có ít nhất 1 diemMoHo CHƯA ĐỦ DỮ KIỆN`);

    // Bất biến 1: dungCauHoiTuGoi KHÔNG BAO GIỜ chỉ trả moHo_* mà thiếu chon_duoi_*
    const dsCau = dungCauHoiTuGoi(goi);
    assert.equal(
      dsCau.every((c) => String(c.khoa || '').startsWith('moHo_')),
      false,
      `${nut}: moHo_* không được đứng một mình chặn câu cây biểu`,
    );
    assert.ok(
      String(dsCau[0]?.khoa || '').startsWith('chon_duoi_'),
      `${nut}: câu đứng đầu phải là chon_duoi_*, thực tế ${dsCau[0]?.khoa}`,
    );
    assert.equal(dsCau[0].luaChon.length, goi.luaChon.length, `${nut}: câu cây biểu phải có đủ ${goi.luaChon.length} lựa chọn`);
    assert.ok(dsCau.some((c) => String(c.khoa || '').startsWith('moHo_')), `${nut}: vẫn giữ câu moHo_* đi kèm`);

    // Bất biến 2: trichCanhBaoDiemMoHo khử trùng đúng, sạch ký tự phần trăm ở lời máy và khớp nguyên văn ghim-toa-do ở canCuCau
    const dsCanhBao = trichCanhBaoDiemMoHo([goi, goi]);
    assert.equal(dsCanhBao.length, (goi.diemMoHo || []).length, `${nut}: phải giữ đủ và khử trùng mọi diemMoHo`);
    for (const cb of dsCanhBao) {
      assert.equal(cb.nut, nut);
      assert.equal(RE_KY_TU_PHAN_TRAM.test(cb.van), false, `${nut}/${cb.id}: van phải sạch ký tự phần trăm`);
      if (cb.ketLuan) assert.equal(RE_KY_TU_PHAN_TRAM.test(cb.ketLuan), false);
      if (cb.hoiKhach) assert.equal(RE_KY_TU_PHAN_TRAM.test(cb.hoiKhach), false);
      assert.ok(Array.isArray(cb.canCuCau) && cb.canCuCau.length >= 1, `${nut}/${cb.id}: phải có canCuCau`);
      for (const cc of cb.canCuCau) {
        const goc = chu(cc.idCau);
        assert.notEqual(goc, null, `${nut}/${cb.id}: idCau ${cc.idCau} không hợp lệ`);
        assert.equal(cc.nguyenVan, goc, `${nut}/${cb.id}: nguyenVan phải khớp nguyên văn ghim-toa-do`);
      }
    }

    // Bất biến 3: tương thích cả gói gọn (goiDu=false, nơi m.luat là mảng id)
    const goiGon = goiBac({ nut, du: false });
    const cbGon = trichCanhBaoDiemMoHo([goiGon]);
    for (const cb of cbGon) {
      assert.ok(Array.isArray(cb.canCuCau) && cb.canCuCau.length >= 1, `${nut} (goiDu=false): phải có canCuCau`);
      for (const cc of cb.canCuCau) {
        assert.equal(cc.nguyenVan, chu(cc.idCau), `${nut} (goiDu=false): nguyenVan phải khớp ghim-toa-do`);
      }
    }
  }

  // Bất biến 4: khi m.luat rỗng/không có toạ độ hợp lệ nhưng goi.nut có chữ -> neo về [{ idCau: goi.nut, nguyenVan: chu(goi.nut) }]
  const cbNeo = trichCanhBaoDiemMoHo([{
    nut: 'bieu:3926',
    diemMoHo: [{ id: 'mh:neo', van: 'Kiểm neo nút gốc', ketLuan: 'CHƯA ĐỦ DỮ KIỆN', luat: { 'khong:ton:tai': 'x' } }],
  }]);
  assert.equal(cbNeo.length, 1);
  assert.deepEqual(cbNeo[0].canCuCau, [{ idCau: 'bieu:3926', nguyenVan: chu('bieu:3926') }]);
});

await test('37. Gộp bậc cây biểu (#3103) — cây con vượt trần hỏi như cũ và tuỳ chọn mặc định tắt trùng hành vi cũ', () => {
  const goi848110 = goiBac({ nut: 'bieu:848110', du: true });
  const macDinh = dungCauHoiTuGoi(goi848110);
  const tat = dungCauHoiTuGoi(goi848110, '', null, { gopBacCay: 0 });
  assert.deepEqual(macDinh, tat, 'mặc định (gopBacCay=0) phải trùng hoàn toàn hành vi cũ');
  assert.equal(macDinh[0].luaChon.length, 3);

  // bieu:848180 có 10 nhánh con trực tiếp (> N=6 và N=8) và 27 nhánh tầng 2 (> N=12) -> giữ nguyên 1 bậc ở cả 3 ngưỡng
  const goi848180 = goiBac({ nut: 'bieu:848180', du: true });
  for (const n of [6, 8, 12]) {
    const cau = dungCauHoiTuGoi(goi848180, '', null, { gopBacCay: n });
    assert.equal(cau[0].luaChon.length, 10, `bieu:848180 dưới N=${n} phải giữ nguyên 10 lựa chọn 1 bậc`);
    assert.deepEqual(cau[0].luaChon.map((o) => o.value), goi848180.luaChon.map((l) => l.id));
  }

  // bieu:73181 có 7 nhánh trực tiếp và 12 lá tầng 2 -> N=6 (7 > 6) và N=8 (12 > 8) hỏi 1 bậc 7 lựa chọn; N=12 (12 <= 12) gộp xuống 12 lá
  const goi73181 = goiBac({ nut: 'bieu:73181', du: true });
  assert.equal(dungCauHoiTuGoi(goi73181, '', null, { gopBacCay: 6 })[0].luaChon.length, 7);
  assert.equal(dungCauHoiTuGoi(goi73181, '', null, { gopBacCay: 8 })[0].luaChon.length, 7);
  const cau12 = dungCauHoiTuGoi(goi73181, '', null, { gopBacCay: 12 })[0];
  assert.equal(cau12.luaChon.length, 12);
  assert.ok(cau12.luaChon.every((o) => /^bieu:\d{8}$/.test(o.value)), 'N=12 phải đi thẳng xuống 12 lá 8 số');
});

await test('38. Gộp bậc cây biểu (#3103) — chuỗi một con đi thẳng không hỏi, giữ nguyên văn chữ biểu thuế (không cắt 90 ký tự)', async () => {
  // Chuỗi 1 con bieu:853951 -> bieu:85395100 đi thẳng tới CHOT mà không hỏi thêm lượt nào
  const kq1Con = await diBacPhanLoai({
    tenHang: 'Mô-đun đèn LED',
    nhom4DauVao: '8539',
    duKien: { chonNut: 'bieu:853951' },
  }, { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 8 });
  assert.equal(kq1Con.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kq1Con.maChot, '85395100');
  assert.equal(kq1Con.kiemVet?.dat, true);
  assert.deepEqual(kq1Con.vet.map((v) => v.chon), ['bieu:8539', 'bieu:85395', 'bieu:853951', 'bieu:85395100']);

  // bieu:848110 gộp xuống 6 lá; nhãn phải giữ nguyên văn đường đi không bị cắt 90 ký tự
  const goi848110 = goiBac({ nut: 'bieu:848110', du: true });
  const mr = moRongLatCatCayBieu('bieu:848110', goi848110.luaChon, 6);
  assert.equal(mr.daGop, true);
  assert.equal(mr.latCat.length, 6);
  const cau848110 = dungCauHoiTuGoi(goi848110, '', null, { gopBacCay: 6 })[0];
  const opt11 = cau848110.luaChon.find((o) => o.value === 'bieu:84811011');
  const kyVong11 = nhanDuongDiNguyenVan([
    { id: 'bieu:8481101', chu: chu('bieu:8481101') },
    { id: 'bieu:84811011', chu: chu('bieu:84811011') },
  ]);
  assert.ok(opt11 && opt11.labelVi.length > 90, 'nhãn gộp nguyên văn không được cắt 90 ký tự');
  assert.equal(opt11.labelVi, kyVong11);
  assert.deepEqual(opt11.giu, ['84811011']);
});

await test('39. Gộp bậc cây biểu (#3103) — vết đủ bậc + phamViTru sau một lựa chọn gộp qua cả S7 quyetLoiRa', async () => {
  // Khởi tạo từ bieu:848110: máy hỏi 1 câu gộp 6 lá
  let s0 = moSoCa({ maLuot: 't-3103-vet', kenh: 'ERP', nguoiTraLoi: 'NGUOI', loiKhach: 'Van giảm áp bằng vật liệu khác ngoài sắt thép đồng và không phải plastic' });
  const r1 = await chayMotLuotHoiThoai(s0, {
    dauVaoBoSung: { nhom4DauVao: '8481', duKien: { chonNut: 'bieu:848110' } },
    diBacOpts: { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 6 },
  });
  assert.equal(r1.loiRa.loai, 'DUNG_HOI');
  const q = r1.loiRa.cauHoi.find((c) => c.khoa === 'chon_duoi_bieu_848110');
  assert.ok(q && q.luaChon.length === 6, 'phải hỏi câu gộp 6 lá dưới bieu:848110');
  assert.ok(q.luaChon.every((o) => Array.isArray(o.giu) && o.giu.length === 1), 'mỗi lựa chọn phải giữ đúng 1 nút đích');

  // Chọn nút Loại khác 2 tầng dưới bieu:848110 -> bieu:8481109 -> bieu:84811099
  const s1 = nhanTraLoi(r1.soCa, {
    loiKhach: 'Van giảm áp loại khác',
    duKien: [{ khoa: q.khoa, giaTri: 'bieu:84811099', bangChung: { loai: 'LUA_CHON', khoaCau: q.khoa, value: 'bieu:84811099' } }],
  });
  const r2 = await chayMotLuotHoiThoai(s1, {
    dauVaoBoSung: { nhom4DauVao: '8481', duKien: { chonNut: 'bieu:848110' } },
    diBacOpts: { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 6 },
  });
  assert.equal(r2.loiRa.loai, 'CHOT');
  assert.equal(r2.loiRa.maChot, '84811099');
  assert.deepEqual(r2.soCa.vet.map((v) => v.chon), ['bieu:8481', 'bieu:848110', 'bieu:8481109', 'bieu:84811099']);
  assert.equal(kiemVet({ vet: r2.soCa.vet }).dat, true, 'vết phải đủ nút trung gian và phamViTru trên nút Loại khác');
  assert.equal(quyetLoiRa(r2.soCa).loai, 'CHOT', 'S7 R4 đạt nguyên vẹn không cần sửa hoi-thoai.js');
});

await test('40. Gộp bậc cây biểu (#3103) — lựa chọn lạ không được áp (cả ở diBacPhanLoai lẫn cầu nối S7)', async () => {
  // 1. Mã không tồn tại trong biểu (85395299) dù trùng tiền tố 853952 cũng bị bỏ qua
  const kqKhongTonTai = await diBacPhanLoai({
    tenHang: 'Bóng đèn LED',
    nhom4DauVao: '8539',
    duKien: { chonNut: 'bieu:85395299', chonCacNut: ['bieu:85395299'] },
  }, { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 8 });
  assert.notEqual(kqKhongTonTai.trangThai, TRANG_THAI_H4.CHOT);
  assert.ok(!kqKhongTonTai.vet.some((v) => v.chon === 'bieu:853952'));

  // 2. Giá trị không nằm trong tập lựa chọn tại nút hỏi (vd chọn cháu bieu:84818011 khi bieu:848180 không gộp dưới N=6, hoặc giá trị khác nhóm, hoặc chuỗi lạ)
  assert.equal(nutTuKhoaChonDuoi('chon_duoi_bieu_848180'), 'bieu:848180');
  assert.equal(tapLuaChonCayBieuTaiNut('bieu:848180', 6).has('bieu:84818011'), false);

  const kqChonChauLa = await diBacPhanLoai({
    tenHang: 'Van công nghiệp',
    nhom4DauVao: '8481',
    duKien: { chonNut: 'bieu:848180', chon_duoi_bieu_848180: 'bieu:84818011' },
  }, { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 6 });
  assert.notEqual(kqChonChauLa.trangThai, TRANG_THAI_H4.CHOT);
  assert.equal(kqChonChauLa.vet.at(-1)?.chon, 'bieu:848180');

  let s0 = moSoCa({ maLuot: 't-3103-la', kenh: 'ERP', nguoiTraLoi: 'NGUOI', loiKhach: 'Bu lông đinh vít bằng thép' });
  const r1 = await chayMotLuotHoiThoai(s0, {
    dauVaoBoSung: { nhom4DauVao: '7318', duKien: { chonNut: 'bieu:73181' } },
    diBacOpts: { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 6 },
  });
  assert.equal(r1.loiRa.loai, 'DUNG_HOI');
  const q73 = r1.loiRa.cauHoi.find((c) => c.khoa === 'chon_duoi_bieu_73181');
  assert.ok(q73 && q73.luaChon.length === 7, 'bieu:73181 dưới N=6 phải hỏi 7 nhánh trực tiếp');

  for (const giaTriLa of ['LUA_CHON_LA', 'bieu:85161010', 'bieu:73181210', 'bieu:73181999']) {
    const sLa = nhanTraLoi(r1.soCa, {
      loiKhach: 'Bu lông đinh vít bằng thép',
      duKien: [{ khoa: q73.khoa, giaTri: giaTriLa, bangChung: { loai: 'LUA_CHON', khoaCau: q73.khoa, value: giaTriLa } }],
    });
    const rLa = await chayMotLuotHoiThoai(sLa, {
      dauVaoBoSung: { nhom4DauVao: '7318', duKien: { chonNut: 'bieu:73181' } },
      diBacOpts: { kemRuiRo: false, dungPheu7Kenh: false, gopBacCay: 6 },
    });
    assert.notEqual(rLa.loiRa.loai, 'CHOT', `lựa chọn lạ ${giaTriLa} không được phép dẫn tới CHOT`);
    assert.equal(rLa.soCa.vet.at(-1)?.chon, 'bieu:73181', `lựa chọn lạ ${giaTriLa} không được đẩy vết đi tiếp`);
  }
});

await test('Đo không nhìn đáp án: bộ lọc kho tiền lệ của phép đối chiếu cuối (chỉ thước đo đặt, mặc định không lọc)', async () => {
  const TL = require('../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');
  const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq');
  const du = TL.napKhoTienLe().length;
  assert.ok(du > 1000, `kho tiền lệ thật phải có trên 1.000 bản ghi, có ${du}`);
  try {
    TL.datBoLocKhoTienLe(() => false);
    assert.equal(TL.napKhoTienLe().length, 0, 'bộ lọc bỏ hết thì kho rỗng (bộ nhớ đệm phải được xoá khi đặt bộ lọc)');
    const ten = 'Van điện từ 6V đóng mở đường ống nước sinh hoạt thân nhựa';
    const dc = TL.traDoiChieuTienLeCuoi('84818099', { tenHang: ten });
    assert.equal(dc.tienLeKhac.length, 0);
    assert.equal(dc.reviewNeeded, false);
    TL.datBoLocKhoTienLe((x) => nuaCuaSo(x.soTb) === 'DUC');
    const duc = TL.napKhoTienLe();
    assert.ok(duc.length > 0 && duc.length < du, `nửa DUC phải là phần thật sự của kho (${duc.length} trên ${du})`);
    assert.ok(duc.every((x) => nuaCuaSo(x.soTb) === 'DUC'), 'mọi bản ghi còn lại thuộc nửa DUC');
  } finally {
    TL.datBoLocKhoTienLe(null);
  }
  assert.equal(TL.napKhoTienLe().length, du, 'gỡ bộ lọc thì đường khách lại thấy đủ kho');
});

await test('Câu hỏi chọn nhánh: khách đọc được, không lộ id nội bộ, không có hai lựa chọn giống hệt nhau (quét mọi nút của biểu thuế)', async () => {
  const { dungCauHoiTuGoi } = require('../lib/tri-thuc/bo-di-bac/cay-va-vet.js');
  const { conTrucTiepBieu } = require('../lib/tri-thuc/bac-bieu');
  const { phanLoaiCau } = require('../lib/tri-thuc/cua-cau-hoi');
  const goiCua = (id) => ({ nut: id, luaChon: conTrucTiepBieu(id).filter((x) => chu(x) != null).map((x) => ({ id: x, chu: chu(x) })) });
  const hoi = (goi, gop = 0) => dungCauHoiTuGoi(goi, '', null, { gopBacCay: gop }).at(0);

  assert.equal(hoi(goiCua('bieu:7210')).noiDung, 'Hàng thuộc loại nào dưới đây?');

  const hangDoi = [];
  for (let c = 1; c <= 97; c += 1) for (let n = 1; n <= 99; n += 1) hangDoi.push(`bieu:${String(c).padStart(2, '0')}${String(n).padStart(2, '0')}`);
  const loi = [];
  let soNut = 0;
  while (hangDoi.length) {
    const id = hangDoi.pop();
    if (chu(id) == null) continue;
    const goi = goiCua(id);
    goi.luaChon.forEach((l) => hangDoi.push(l.id));
    if (goi.luaChon.length < 2) continue;
    soNut += 1;
    for (const gop of [0, 6]) {
      const q = hoi(goi, gop);
      const nhan = q.luaChon.map((l) => l.labelVi);
      if (/\d|bieu:/.test(q.noiDung) || phanLoaiCau(q.noiDung) !== 'DU_KIEN') loi.push(`${id} câu nhắc số nhóm hoặc id: ${q.noiDung}`);
      if (nhan.some((x) => !x || /^[-\s]|:\s*$|…$/.test(x))) loi.push(`${id} nhãn còn gạch, hai chấm hoặc bị cắt`);
      if (new Set(nhan).size !== nhan.length) loi.push(`${id} có hai lựa chọn trùng chữ`);
    }
  }
  assert.ok(soNut > 5000, `phải quét được trên 5.000 nút, mới có ${soNut}`);
  assert.deepEqual(loi.slice(0, 5), []);

  // 85.35 và 85.36 trùng nhau 90 ký tự đầu (khác nhau ở "điện áp trên / không quá 1.000 V" cuối dòng): cắt ngắn là khách không chọn được.
  const bon = hoi({ nut: null, luaChon: ['bieu:8535', 'bieu:8536'].map((x) => ({ id: x, chu: chu(x) })) });
  assert.equal(chu('bieu:8535').slice(0, 90), chu('bieu:8536').slice(0, 90));
  assert.notEqual(bon.luaChon[0].labelVi, bon.luaChon[1].labelVi);
});

console.log(`test-tri-thuc-bo-di-bac: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
