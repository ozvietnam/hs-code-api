#!/usr/bin/env node
// scripts/luat-goc/kiem-vai-tro-cau.mjs
// Cổng kiểm tất định (0 LLM) cho đơn vị S3:
//   1) Luật sắt nội dung (0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 lời gọi LLM).
//   2) Lược đồ data/luat-goc/vai-tro-cau.jsonl, ghim nguyên văn toạ độ tu..den, đủ 5 nhãn vaiTroCau.
//   3) Ca âm (adversarial) cho bộ kiểm lược đồ.
//   4) Kiểm thực chiến lib/tri-thuc/dinh-tuyen-loai-khac.js qua 3 loại tuyến, :td*, loai-tru.js, Chương 98 và chống hồi quy ngoài mẫu.
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { doc, docJson, co, boKiem } from '../lib-luat.mjs';

const require = createRequire(import.meta.url);
const { nap, chu, ghim } = require('../../lib/tri-thuc/ghim-toa-do.js');
const { loaiTruNhom, tapSoat } = require('../../lib/tri-thuc/loai-tru.js');
const { loaiKhacOf, tangCua, reset, datTrongSuot } = require('../../lib/hs-tree.js');
const { taxData } = require('../../lib/data.js');
const modS3 = require('../../lib/tri-thuc/dinh-tuyen-loai-khac.js');

const { kiem, xong } = boKiem('kiem-vai-tro-cau');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_HOA = new RegExp('\\bH' + 'S_[A-Z][A-Z0-9_]*[A-Z0-9]\\b', 'g');
const RE_LLM = /\b(?:callLLM|SYSTEM_|SYS_)\w*/;

const VAI_TRO_HOP_LE = new Set([
  'LOAI_TRU_HAN',
  'BAO_GOM_TRU_NGOAI_LE',
  'DINH_NGHIA',
  'UU_TIEN',
  'DINH_LUONG_PHAM_VI_HEP',
]);

/**
 * Kiểm lược đồ một danh sách bản ghi vai-tro-cau; trả danh sách chuỗi lỗi (rỗng = đạt).
 * Quy ước 1 câu = 1 bản ghi: nếu v.idCau có mặt thì phải khớp vt.idCau; liên kết sang câu khác đi qua dieuKienTienQuyet.
 */
export function kiemDanhSachVaiTroCau(danhSach) {
  nap();
  const loi = [];
  if (!Array.isArray(danhSach) || danhSach.length < 4) {
    loi.push('Danh sách vai-tro-cau phải có ít nhất 4 bản ghi');
    return loi;
  }

  const daThayId = new Set();
  const vaiTroCo = new Set();

  for (let i = 0; i < danhSach.length; i += 1) {
    const vt = danhSach[i];
    const nhan = vt?.idCau || `dong#${i + 1}`;
    if (!vt || typeof vt.idCau !== 'string' || !vt.idCau.includes('#')) {
      loi.push(`${nhan}: thiếu idCau hợp lệ dạng <nut>#<so>`);
      continue;
    }
    if (daThayId.has(vt.idCau)) {
      loi.push(`${vt.idCau}: trùng idCau`);
    }
    daThayId.add(vt.idCau);

    if (chu(vt.idCau) === null) {
      loi.push(`${vt.idCau}: không đọc được câu trong data/luat-goc/`);
    }
    if (!vt.nut || chu(vt.nut) === null) {
      loi.push(`${vt.idCau}: nut "${vt.nut}" không tồn tại trong data/luat-goc/`);
    }
    if (!VAI_TRO_HOP_LE.has(vt.vaiTroCau)) {
      loi.push(`${vt.idCau}: vaiTroCau không hợp lệ (${vt.vaiTroCau})`);
    } else {
      vaiTroCo.add(vt.vaiTroCau);
    }

    if (
      (vt.vaiTroCau === 'BAO_GOM_TRU_NGOAI_LE' || vt.vaiTroCau === 'DINH_LUONG_PHAM_VI_HEP') &&
      vt.phamViVe?.chanApDungToanCau !== true
    ) {
      loi.push(`${vt.idCau}: nhãn ${vt.vaiTroCau} bắt buộc phamViVe.chanApDungToanCau === true`);
    }

    if (vt.vaiTroCau === 'UU_TIEN') {
      const dsTq = vt.dieuKienTienQuyet;
      if (!Array.isArray(dsTq) || dsTq.length === 0) {
        loi.push(`${vt.idCau}: nhãn UU_TIEN bắt buộc dieuKienTienQuyet khác rỗng`);
      } else {
        for (const idTq of dsTq) {
          if (typeof idTq !== 'string' || chu(idTq) === null) {
            loi.push(`${vt.idCau}: dieuKienTienQuyet "${idTq}" không tồn tại qua chu()`);
          }
        }
      }
    }

    const dsVe = [
      ...(vt.phamViVe?.veChinh || []),
      ...(vt.phamViVe?.veNgoaiLe || []),
      ...(vt.phamViVe?.veBiRangBuoc || []),
    ];
    if (dsVe.length < 2) {
      loi.push(`${vt.idCau}: phamViVe phải có ít nhất 2 phần tử vế`);
    }
    for (const v of dsVe) {
      if (v.idCau && v.idCau !== vt.idCau) {
        loi.push(`${vt.idCau}: vế ${v.chiSoVe} có idCau "${v.idCau}" khác idCau bản ghi (liên kết câu khác phải đi qua dieuKienTienQuyet)`);
      }
      const r = ghim(vt.idCau, v.trich);
      if (!r.ok || r.tu !== v.tu || r.den !== v.den) {
        loi.push(`${vt.idCau}: vế ${v.chiSoVe} không khớp nguyên văn (${r.lyDo || `${r.tu}..${r.den} != ${v.tu}..${v.den}`})`);
      }
    }

    const ma8 = Array.isArray(vt.ma8LienQuan) ? vt.ma8LienQuan : [];
    if (ma8.length === 0) {
      loi.push(`${vt.idCau}: thiếu ma8LienQuan`);
    } else {
      for (const hs of ma8) {
        if (!taxData[hs]) {
          loi.push(`${vt.idCau}: mã HS 8 số "${hs}" không có trong data/tax.json`);
        }
      }
    }
  }

  for (const nhan of VAI_TRO_HOP_LE) {
    if (!vaiTroCo.has(nhan)) {
      loi.push(`Kho thiếu nhãn vaiTroCau bắt buộc: ${nhan}`);
    }
  }
  return loi;
}

// ── 1. Kiểm luật sắt nội dung các tệp thi công S3 ───────────────────────────────────────────────────────────────────
const bangCo = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

const TEP_S3_CODE = [
  'data/luat-goc/vai-tro-cau.jsonl',
  'lib/tri-thuc/dinh-tuyen-loai-khac.js',
  'scripts/luat-goc/kiem-vai-tro-cau.mjs',
];

for (const tep of TEP_S3_CODE) {
  kiem(`tồn tại tệp thi công S3: ${tep}`, co(tep));
  const noiDung = co(tep) ? doc(tep) : '';
  kiem(`${tep}: 0 ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...noiDung.matchAll(RE_CO_HOA)]
    .map((m) => m[0])
    .filter((ten) => !tapCoHopLe.has(ten));
  kiem(`${tep}: 0 cờ viết hoa lạ ngoài data/luat/bang-co.json`, coLa.length === 0, coLa.join(', '));
}

const maDinhTuyen = doc('lib/tri-thuc/dinh-tuyen-loai-khac.js');
kiem('lib/tri-thuc/dinh-tuyen-loai-khac.js: thuần tất định, 0 lời gọi LLM', !RE_LLM.test(maDinhTuyen));
const khoaHoaThu = modS3.CO_TRIEN_KHAI.toUpperCase();
kiem('lib/tri-thuc/dinh-tuyen-loai-khac.js: cờ hs_dinh_tuyen_loai_khac mặc định TẮT và không đọc ngầm bản viết hoa',
  modS3.CO_TRIEN_KHAI === 'hs_dinh_tuyen_loai_khac' &&
  modS3.dangBatDinhTuyenLoaiKhac({}) === false &&
  modS3.dangBatDinhTuyenLoaiKhac({ [khoaHoaThu]: '1' }) === false &&
  modS3.dangBatDinhTuyenLoaiKhac({ hs_dinh_tuyen_loai_khac: '1' }) === true);

// ── 2. Kiểm kho data/luat-goc/vai-tro-cau.jsonl thật ────────────────────────────────────────────────────────────────
nap();
const dsThat = doc('data/luat-goc/vai-tro-cau.jsonl')
  .split('\n')
  .map((d) => d.trim())
  .filter(Boolean)
  .map((d) => JSON.parse(d));

const loiKhoThat = kiemDanhSachVaiTroCau(dsThat);
kiem('data/luat-goc/vai-tro-cau.jsonl đạt toàn bộ lược đồ, đủ 5 nhãn và ghim nguyên văn',
  loiKhoThat.length === 0,
  loiKhoThat.join(' | '));

// Đối chiếu ranh giới & chữ ký chuẩn với lib/tri-thuc/loai-tru.js
kiem('loai-tru + vai-tro-cau: nhom:4601:ct:6 có trong loaiTruNhom(4601) nhưng được chặn loại toàn phần',
  loaiTruNhom('4601').includes('nhom:4601:ct:6') &&
  modS3.kiemChongLoaiTruNhom('4601').boChongLoaiOan.some(
    (x) => x.idCau === 'nhom:4601:ct:6#1' && x.ketLuan === 'BAO_GOM_NHOM_GOC_CHAN_LOAI_TOAN_PHAN',
  ));
kiem('loai-tru + chuGiaiDich: gọi đúng thứ tự (gocDich, nhom4) trả câu pháp lý thật cho (9102, chuong:85) và (9031, phan:XVI)',
  (modS3.kiemChongLoaiTruNhom('9102', { dich: 'chuong:85' }).chuGiaiLienQuan?.keo?.length || 0) > 0 &&
  (modS3.kiemChongLoaiTruNhom('9031', { dich: 'phan:XVI' }).chuGiaiLienQuan?.nguoc?.length || 0) > 0);
kiem('loai-tru + vai-tro-cau: chuong:91:cg:1:g#1 có trong tapSoat(9102), chưa biết lắp ráp phải dừng hỏi',
  tapSoat('9102').has('chuong:91:cg:1:g#1') &&
  modS3.danhGiaVaiTroCau('chuong:91:cg:1:g#1', {})[0]?.ketLuan === 'CAN_HOI_DIEU_KIEN_HAN_DINH' &&
  modS3.danhGiaVaiTroCau('chuong:91:cg:1:g#1', { thoaDieuKienHanDinh: false })[0]?.ketLuan === 'KHONG_LOAI_GIU_NHOM_GOC');
kiem('vai-tro-cau: bieu:3506#1 chặn tràn ngưỡng 1 kg sang vế 1 (keo đã điều chế)',
  modS3.danhGiaVaiTroCau('bieu:3506#1', { laVeBiRangBuoc: false })[0]?.ketLuan === 'CHAN_TRAN_NGUONG_SANG_VE_CHINH');

// ── 3. Ca âm (adversarial) cho bộ kiểm lược đồ ──────────────────────────────────────────────────────────────────────
const saoChep = () => JSON.parse(JSON.stringify(dsThat));

const caTrung = saoChep();
caTrung.push(JSON.parse(JSON.stringify(dsThat[0])));
kiem('ca âm: bắt được trùng idCau', kiemDanhSachVaiTroCau(caTrung).some((e) => e.includes('trùng idCau')));

const caLechToaDo = saoChep();
caLechToaDo[0].phamViVe.veChinh[0].den = 50;
kiem('ca âm: bắt được lệch toạ độ ghim', kiemDanhSachVaiTroCau(caLechToaDo).some((e) => e.includes('không khớp nguyên văn')));

const caUuTienRong = saoChep();
caUuTienRong.find((x) => x.vaiTroCau === 'UU_TIEN').dieuKienTienQuyet = [];
kiem('ca âm: bắt được UU_TIEN thiếu dieuKienTienQuyet', kiemDanhSachVaiTroCau(caUuTienRong).some((e) => e.includes('dieuKienTienQuyet khác rỗng')));

const caUuTienGia = saoChep();
caUuTienGia.find((x) => x.vaiTroCau === 'UU_TIEN').dieuKienTienQuyet = ['chuong:99:cg:999#1'];
kiem('ca âm: bắt được UU_TIEN trỏ idCau không tồn tại', kiemDanhSachVaiTroCau(caUuTienGia).some((e) => e.includes('không tồn tại qua chu()')));

const caSaiChanBaoGom = saoChep();
caSaiChanBaoGom.find((x) => x.vaiTroCau === 'BAO_GOM_TRU_NGOAI_LE').phamViVe.chanApDungToanCau = false;
kiem('ca âm: bắt được BAO_GOM_TRU_NGOAI_LE thiếu chanApDungToanCau: true',
  kiemDanhSachVaiTroCau(caSaiChanBaoGom).some((e) => e.includes('chanApDungToanCau === true')));

const caSaiChanDinhLuong = saoChep();
caSaiChanDinhLuong.find((x) => x.vaiTroCau === 'DINH_LUONG_PHAM_VI_HEP').phamViVe.chanApDungToanCau = false;
kiem('ca âm: bắt được DINH_LUONG_PHAM_VI_HEP thiếu chanApDungToanCau: true',
  kiemDanhSachVaiTroCau(caSaiChanDinhLuong).some((e) => e.includes('DINH_LUONG_PHAM_VI_HEP')));

const caThieuNhan = saoChep().filter((x) => x.vaiTroCau !== 'LOAI_TRU_HAN');
kiem('ca âm: bắt được kho thiếu 1 trong 5 nhãn vaiTroCau',
  kiemDanhSachVaiTroCau(caThieuNhan).some((e) => e.includes('thiếu nhãn vaiTroCau bắt buộc: LOAI_TRU_HAN')));

// ── 4. Kiểm thực chiến bộ định tuyến lib/tri-thuc/dinh-tuyen-loai-khac.js ───────────────────────────────────────────
const duong84818099 = modS3.giaiDuongTieuDeQuocGia('84818099');
kiem('giaiDuongTieuDeQuocGia(84818099) đi xuyên :td6 -> :td6:td6 và nối tầng ~r14562 -> ~r14584',
  Boolean(
    duong84818099 &&
    duong84818099.coNutTieuDeQuocGia === true &&
    duong84818099.duongDi.join('>') === 'bieu:8481>bieu:848180>bieu:848180:td6>bieu:848180:td6:td6>bieu:84818099' &&
    duong84818099.duongDiTang.join('>') === '848180~r14562>848180~r14584>84818099' &&
    duong84818099.dongLoaiKhacCoDieuKien.includes('84818097'),
  ),
  JSON.stringify(duong84818099));

const kqVanDienTuDu = modS3.dinhTuyenDuong({
  idNguon: 'nhom:8481:ct:2#2',
  moTa: 'Van điện từ điều chỉnh dòng chảy đóng mở đường ống nước thông thường bằng thân hợp kim đồng, đường kính trong 4 cm, dùng điện áp 6V',
  duKien: {},
  hoiChuong98: false,
});
const tru84818099 = loaiKhacOf('84818099').truDayDu;
kiem('dinhTuyenDuong: van điện từ đóng mở ống nước 4 cm về VE_LOAI_KHAC 84818099 xuyên :td6 và phủ đủ 19 anh em truDayDu',
  kqVanDienTuDu.loaiTuyen === 'VE_LOAI_KHAC' &&
  kqVanDienTuDu.maDich === '84818099' &&
  kqVanDienTuDu.duongDi.includes('bieu:848180:td6:td6') &&
  tru84818099.every((maAe) => kqVanDienTuDu.dieuKienPhanTach.some((d) => d.includes(maAe))),
  JSON.stringify({ loaiTuyen: kqVanDienTuDu.loaiTuyen, maDich: kqVanDienTuDu.maDich, soDk: kqVanDienTuDu.dieuKienPhanTach.length }));

const kqVoiNuocDong = modS3.dinhTuyenDuong({
  idNguon: 'nhom:8481:ct:2#2',
  moTa: 'Vòi nước bằng đồng đường kính trong 2 cm dùng cho bồn rửa',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong: vòi nước đồng 2 cm vào VE_DONG_CO_TEN 84818098',
  kqVoiNuocDong.loaiTuyen === 'VE_DONG_CO_TEN' && kqVoiNuocDong.maDich === '84818098',
  JSON.stringify(kqVoiNuocDong));

const kqVanTayInox = modS3.dinhTuyenDuong({
  idNguon: 'nhom:8481:ct:2#2',
  moTa: 'Van điều khiển bằng tay bằng thép không gỉ nặng 1,5 kg đóng mở ống nước thường',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong: van tay thép không gỉ dưới 3 kg vào VE_DONG_CO_TEN 84818097',
  kqVanTayInox.loaiTuyen === 'VE_DONG_CO_TEN' && kqVanTayInox.maDich === '84818097',
  JSON.stringify(kqVanTayInox));

const kqVanThieu = modS3.dinhTuyenDuong({
  idNguon: 'chuong:84:cgpn:3#1',
  moTa: 'Van điện từ 6V',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong: "Van điện từ 6V" thiếu thông số dừng RE_NHANH_THEO_DU_KIEN, cấm chốt mù 84818099 hay 84812090',
  kqVanThieu.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' &&
  kqVanThieu.maDich === null &&
  kqVanThieu.duKienConThieu.length >= 2,
  JSON.stringify(kqVanThieu));

// Kiểm chống chốt mù 8481.20 khi thiếu vật liệu/kích thước vs đủ thông số loại trừ 8481201 + 84812020
const kqThuyLucThieu = modS3.dinhTuyenDuong({
  idNguon: 'chuong:84:cgpn:3#3',
  moTa: 'Van điện từ truyền động dầu thủy lực áp suất cao',
  duKien: {},
  hoiChuong98: false,
});
kiem('chống chốt mù 8481.20: van truyền động thủy lực thiếu vật liệu/đường kính phải dừng RE_NHANH_THEO_DU_KIEN tại 848120',
  kqThuyLucThieu.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' &&
  kqThuyLucThieu.maDich === null &&
  kqThuyLucThieu.duongDi.includes('bieu:848120'),
  JSON.stringify(kqThuyLucThieu));

const kqThuyLucDu = modS3.dinhTuyenDuong({
  idNguon: 'chuong:84:cgpn:3#3',
  moTa: 'Van điện từ truyền động dầu thủy lực áp suất cao bằng thép không gỉ, đường kính trong 4 cm',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong 8481.20: đủ thông số loại trừ 8481201 và 84812020 mới về VE_LOAI_KHAC 84812090',
  kqThuyLucDu.loaiTuyen === 'VE_LOAI_KHAC' && kqThuyLucDu.maDich === '84812090',
  JSON.stringify(kqThuyLucDu));

// Kiểm chống nuốt nhóm 84.81 / 84.14 và chống chốt mù các ca biên ngoài mẫu
const kqInoxKhongRoTay = modS3.dinhTuyenDuong({
  nutBatDau: '8481',
  moTa: 'Van đóng mở đường ống nước thông thường bằng thép không gỉ',
});
kiem('chống chốt mù 84818097: van thép không gỉ chưa rõ tay/điện và khối lượng phải dừng RE_NHANH_THEO_DU_KIEN',
  kqInoxKhongRoTay.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' && kqInoxKhongRoTay.maDich === null,
  JSON.stringify(kqInoxKhongRoTay));

const kqVanBi = modS3.dinhTuyenDuong({
  nutBatDau: '8481',
  moTa: 'Van bi đóng mở đường ống nước thông thường bằng thân đồng, đường kính trong 4 cm',
});
const kqVanMotChieu = modS3.dinhTuyenDuong({
  nutBatDau: '8481',
  moTa: 'Van một chiều đóng mở đường ống nước bằng nhựa PVC',
});
kiem('chống chốt mù 8481: van bi và van một chiều không rơi mù vào 84818099',
  kqVanBi.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' && kqVanBi.maDich === null &&
  kqVanMotChieu.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' && kqVanMotChieu.maDich === null);

const kqVanGiamAp = modS3.dinhTuyenDuong({
  nutBatDau: '84811011',
  moTa: 'Van giảm áp đóng mở đường ống nước thông thường bằng gang',
});
const kqMayNenTuLanh = modS3.dinhTuyenDuong({
  nutBatDau: '84143040',
  moTa: 'Máy nén dùng cho tủ lạnh gia dụng',
});
const kqQuatBan = modS3.dinhTuyenDuong({
  nutBatDau: '84145110',
  moTa: 'Quạt bàn gia dụng 50W',
});
kiem('không nuốt mã cụ thể khác nhánh: 84811011, 84143040, 84145110 giữ đúng mã đích',
  kqVanGiamAp.maDich === '84811011' &&
  kqMayNenTuLanh.maDich === '84143040' &&
  kqQuatBan.maDich === '84145110',
  JSON.stringify({ kqVanGiamAp: kqVanGiamAp.maDich, kqMayNenTuLanh: kqMayNenTuLanh.maDich, kqQuatBan: kqQuatBan.maDich }));

const kqCanhQuatMoHo = modS3.dinhTuyenDuong({
  idNguon: 'nhom:8414:ct:14#2',
  moTa: 'Cánh quạt quay trong hộp hoặc ống dẫn bao quanh',
});
kiem('chống chốt mù 84149029: câu định nghĩa chung nhom:8414:ct:14#2 chưa rõ máy chủ phải dừng RE_NHANH_THEO_DU_KIEN',
  kqCanhQuatMoHo.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' && kqCanhQuatMoHo.maDich === null,
  JSON.stringify(kqCanhQuatMoHo));

const kqCanhQuat = modS3.dinhTuyenDuong({
  idNguon: 'nhom:8414:ct:14#2',
  moTa: 'Bộ cánh quạt tháp giải nhiệt công nghiệp quay trong ống dẫn bao quanh',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong: nhom:8414:ct:14#2 cánh quạt tháp giải nhiệt về VE_LOAI_KHAC 84149029',
  kqCanhQuat.loaiTuyen === 'VE_LOAI_KHAC' &&
  kqCanhQuat.maDich === '84149029' &&
  kqCanhQuat.duongDi.join('>') === 'bieu:8414>bieu:841490>bieu:8414902>bieu:84149029',
  JSON.stringify(kqCanhQuat));

// Kiểm phân tách dòng "Loại khác, <điều kiện phụ>" (262 dòng) ở nhánh tổng quát
const kq12119017ThieuPhu = modS3.dinhTuyenDuong({
  nutBatDau: '12119017',
  moTa: 'Hàng hóa mẫu',
  duKien: { daLoaiTruAnhEm: true },
});
const kq12119017DuPhu = modS3.dinhTuyenDuong({
  nutBatDau: '12119017',
  moTa: 'Hàng hóa mẫu',
  duKien: { daLoaiTruAnhEm: true, thoaDieuKienPhu: true },
});
kiem('nhánh tổng quát phân tách 262 dòng "Loại khác, <điều kiện phụ>" (12119017): thiếu điều kiện phụ phải dừng hỏi',
  kq12119017ThieuPhu.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' &&
  kq12119017ThieuPhu.maDich === null &&
  kq12119017DuPhu.loaiTuyen === 'VE_DONG_CO_TEN' &&
  kq12119017DuPhu.maDich === '12119017');

// Kiểm chặt rào Chương 98 (#2748) theo hợp đồng §4.3
const kqTomHumThuong = modS3.dinhTuyenDuong({
  idNguon: 'bieu:98041500#1',
  moTa: 'Tôm hùm Na Uy (Nephrops norvegicus)',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong Chương 98: mặc định loại 98041500 và trả mã chương thường 03061500',
  kqTomHumThuong.loaiTuyen === 'VE_DONG_CO_TEN' &&
  kqTomHumThuong.maDich === '03061500' &&
  kqTomHumThuong.canhBaoChuong98 === null &&
  kqTomHumThuong.khungChuong98?.idNutChoNhan === 'chuong:98:cg:1:1',
  JSON.stringify(kqTomHumThuong));

const kqTomHumHoiQuaCauHoi = modS3.dinhTuyenDuong({
  idNguon: 'bieu:98041500#1',
  moTa: 'Chương 98 tôm hùm Na Uy',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong Chương 98 (hợp đồng §4.3): truy vấn chủ động nhắc Chương 98 dù hoiChuong98=false vẫn giữ 98041500 kèm cảnh báo',
  kqTomHumHoiQuaCauHoi.maDich === '98041500' &&
  kqTomHumHoiQuaCauHoi.canhBaoChuong98?.code === 'CHAPTER_98_SPECIAL_REGIME',
  JSON.stringify(kqTomHumHoiQuaCauHoi));

const kqRo98TongQuat = modS3.dinhTuyenDuong({
  nutBatDau: '98041600',
  moTa: 'Hàng nhập khẩu thông thường',
  hoiChuong98: false,
});
kiem('chống rò Chương 98 ở nhánh tổng quát: 98041600 khi không hỏi Chương 98 không được chốt 98xx',
  kqRo98TongQuat.loaiTuyen === 'RE_NHANH_THEO_DU_KIEN' &&
  kqRo98TongQuat.maDich === null &&
  kqRo98TongQuat.canhBaoChuong98?.code === 'CHAPTER_98_SPECIAL_REGIME',
  JSON.stringify(kqRo98TongQuat));

// ── 5. Cách ly đột biến, tự vô hiệu hóa bộ đệm và ngưỡng tốc độ an toàn CI ───────────────────────────────────────────
const boTangNut = (kq) => {
  if (!kq) return null;
  const { tangNut, ...conLai } = kq;
  return conLai;
};

// 5.1 Cách ly đột biến kiemKhungChuong98
const kq98DotBien = modS3.kiemKhungChuong98(['84818099', '98041500'], { query: 'van điện từ' });
kq98DotBien.items.push({ hs: 'GIA' });
kq98DotBien.khungChuong98.tongDongLoaiKhac = -1;
const kq98KiemLai = modS3.kiemKhungChuong98(['84818099', '98041500'], { query: 'van điện từ' });
kiem('bộ đệm kiemKhungChuong98: cách ly đột biến items và khungChuong98',
  kq98KiemLai.khungChuong98.tongDongLoaiKhac === 3357 &&
  kq98KiemLai.khungChuong98.tongDongBieu === 11871 &&
  kq98KiemLai.items.length === 1 &&
  kq98KiemLai.items[0].hs === '84818099',
  JSON.stringify(kq98KiemLai));

// 5.2 Cách ly đột biến và bảo toàn Map của giaiDuongTieuDeQuocGia
const gd8481Truoc = modS3.giaiDuongTieuDeQuocGia('84818099');
const gd8481JsonGoc = JSON.stringify(boTangNut(gd8481Truoc));
const tangNutLaMap = Boolean(
  gd8481Truoc &&
  gd8481Truoc.tangNut &&
  gd8481Truoc.tangNut.nut instanceof Map &&
  gd8481Truoc.tangNut.cha instanceof Map &&
  gd8481Truoc.tangNut.con instanceof Map,
);
gd8481Truoc.duongDi.push('GIA');
gd8481Truoc.duongDiTang.push('GIA');
gd8481Truoc.tangAnhEm.push('GIA');
gd8481Truoc.dongLoaiKhacCoDieuKien.push('GIA');
gd8481Truoc.phanBuLoaiKhac.truDayDu.push('GIA');
gd8481Truoc.phanBuLoaiKhac.chuoi[0].tru.push('GIA');
const gd8481Sau = modS3.giaiDuongTieuDeQuocGia('84818099');
kiem('bộ đệm giaiDuongTieuDeQuocGia: bảo toàn Map tangNut và cách ly đột biến toàn bộ mảng/object',
  tangNutLaMap &&
  gd8481Sau.tangNut === tangCua('848180') &&
  gd8481Sau.tangNut.nut instanceof Map &&
  gd8481Sau.tangNut.cha instanceof Map &&
  gd8481Sau.tangNut.con instanceof Map &&
  JSON.stringify(boTangNut(gd8481Sau)) === gd8481JsonGoc,
  JSON.stringify(boTangNut(gd8481Sau)));

// 5.3 Cách ly đột biến danhGiaVaiTroCau
const dgDotBien = modS3.danhGiaVaiTroCau('chuong:84:cgpn:3#3', {});
dgDotBien[0].dieuKienTienQuyet[0].tonTai = false;
dgDotBien[0].dieuKienTienQuyet.push({ idCau: 'GIA', tonTai: false, vaiTro: null });
const dgKiemLai = modS3.danhGiaVaiTroCau('chuong:84:cgpn:3#3', {});
kiem('bộ đệm danhGiaVaiTroCau: cách ly đột biến dieuKienTienQuyet',
  dgKiemLai.length === 1 &&
  dgKiemLai[0].dieuKienTienQuyet.length === 1 &&
  dgKiemLai[0].dieuKienTienQuyet[0].tonTai === true &&
  dgKiemLai[0].dieuKienTienQuyet[0].idCau === 'chuong:84:cgpn:3#1',
  JSON.stringify(dgKiemLai));

// 5.4 Tự vô hiệu hóa bộ đệm khi datTrongSuot(false) -> datTrongSuot(true) và reset()
const gdGocTruocTs = JSON.stringify(boTangNut(modS3.giaiDuongTieuDeQuocGia('84818099')));
const kq98GocTruocTs = JSON.stringify(modS3.kiemKhungChuong98(['84818099'], {}));
const tangRefTruocTs = tangCua('848180');
let khopKhiTatTs = false;
try {
  datTrongSuot(false);
  const tangRefKhiTat = tangCua('848180');
  const gdKhiTat = modS3.giaiDuongTieuDeQuocGia('84818099');
  const kq98KhiTat = modS3.kiemKhungChuong98(['84818099'], {});
  khopKhiTatTs =
    tangRefKhiTat !== tangRefTruocTs &&
    gdKhiTat.tangNut === tangRefKhiTat &&
    kq98KhiTat.khungChuong98.tongDongLoaiKhac === 3357 &&
    kq98KhiTat.khungChuong98.tongDongBieu === 11871;
} finally {
  datTrongSuot(true);
}
kiem('tự vô hiệu hóa bộ đệm khi datTrongSuot(false): tangNut cập nhật tham chiếu mới và thống kê đúng 3357/11871',
  khopKhiTatTs);

reset();
const gdSauReset = modS3.giaiDuongTieuDeQuocGia('84818099');
const kq98SauReset = modS3.kiemKhungChuong98(['84818099'], {});
kiem('tự vô hiệu hóa bộ đệm sau datTrongSuot(true) và reset(): khớp nguyên bản gốc và đúng tangNut mới',
  JSON.stringify(boTangNut(gdSauReset)) === gdGocTruocTs &&
  gdSauReset.tangNut === tangCua('848180') &&
  JSON.stringify(kq98SauReset) === kq98GocTruocTs);

// 5.5 Ngưỡng tốc độ an toàn CI (sau 1 lượt làm nóng)
const NGUONG_MS = process.env.CI ? 1500 : 400;
modS3.kiemKhungChuong98(['84818099', '98041500'], { query: 'van điện từ 6V' });
const t0K98 = performance.now();
for (let i = 0; i < 200; i += 1) {
  modS3.kiemKhungChuong98(['84818099', '98041500'], { query: 'van điện từ 6V' });
}
const msK98 = performance.now() - t0K98;
kiem(`hiệu năng ấm: 200 lượt kiemKhungChuong98 dưới ${NGUONG_MS} ms`,
  msK98 < NGUONG_MS,
  `${msK98.toFixed(2)} ms`);

const dsMaDoTocDo = ['84818099', '84818097', '84818098', '84149029', '98041500'];
for (const ma of dsMaDoTocDo) modS3.giaiDuongTieuDeQuocGia(ma);
const t0Gd = performance.now();
for (let v = 0; v < 100; v += 1) {
  for (let j = 0; j < dsMaDoTocDo.length; j += 1) {
    modS3.giaiDuongTieuDeQuocGia(dsMaDoTocDo[j]);
  }
}
const msGd = performance.now() - t0Gd;
kiem(`hiệu năng ấm: 500 lượt giaiDuongTieuDeQuocGia dưới ${NGUONG_MS} ms`,
  msGd < NGUONG_MS,
  `${msGd.toFixed(2)} ms`);

xong();
