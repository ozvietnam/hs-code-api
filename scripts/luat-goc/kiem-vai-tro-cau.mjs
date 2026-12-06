#!/usr/bin/env node
// scripts/luat-goc/kiem-vai-tro-cau.mjs
// Cổng kiểm tất định (0 LLM) cho đơn vị S3:
//   1) Luật sắt nội dung (0 ký tự phần trăm, 0 cờ viết hoa lạ, 0 lời gọi LLM).
//   2) Lược đồ data/luat-goc/vai-tro-cau.jsonl, ghim nguyên văn toạ độ tu..den, đủ 5 nhãn vaiTroCau.
//   3) Ca âm (adversarial) chứng minh bộ kiểm bắt được trùng idCau, lệch toạ độ, thiếu dieuKienTienQuyet, sai chanApDungToanCau.
//   4) Kiểm thực chiến lib/tri-thuc/dinh-tuyen-loai-khac.js qua 3 loại tuyến, nút :td*, loai-tru.js và rào Chương 98 (#2748).
import { createRequire } from 'node:module';
import { doc, docJson, co, boKiem } from '../lib-luat.mjs';

const require = createRequire(import.meta.url);
const { nap, chu, ghim } = require('../../lib/tri-thuc/ghim-toa-do.js');
const { loaiTruNhom, tapSoat } = require('../../lib/tri-thuc/loai-tru.js');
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

/** Kiểm lược đồ một danh sách bản ghi vai-tro-cau; trả danh sách chuỗi lỗi (rỗng = đạt). */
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
kiem('lib/tri-thuc/dinh-tuyen-loai-khac.js: cờ dự kiến hs_dinh_tuyen_loai_khac mặc định TẮT',
  modS3.CO_TRIEN_KHAI === 'hs_dinh_tuyen_loai_khac' && modS3.dangBatDinhTuyenLoaiKhac({}) === false);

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

// Đối chiếu ranh giới với lib/tri-thuc/loai-tru.js
kiem('loai-tru + vai-tro-cau: nhom:4601:ct:6 có trong loaiTruNhom(4601) nhưng được chặn loại toàn phần',
  loaiTruNhom('4601').includes('nhom:4601:ct:6') &&
  modS3.kiemChongLoaiTruNhom('4601').boChongLoaiOan.some(
    (x) => x.idCau === 'nhom:4601:ct:6#1' && x.ketLuan === 'BAO_GOM_NHOM_GOC_CHAN_LOAI_TOAN_PHAN',
  ));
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
const mucUuTien1 = caUuTienRong.find((x) => x.vaiTroCau === 'UU_TIEN');
mucUuTien1.dieuKienTienQuyet = [];
kiem('ca âm: bắt được UU_TIEN thiếu dieuKienTienQuyet', kiemDanhSachVaiTroCau(caUuTienRong).some((e) => e.includes('dieuKienTienQuyet khác rỗng')));

const caUuTienGia = saoChep();
const mucUuTien2 = caUuTienGia.find((x) => x.vaiTroCau === 'UU_TIEN');
mucUuTien2.dieuKienTienQuyet = ['chuong:99:cg:999#1'];
kiem('ca âm: bắt được UU_TIEN trỏ idCau không tồn tại', kiemDanhSachVaiTroCau(caUuTienGia).some((e) => e.includes('không tồn tại qua chu()')));

const caSaiChan = saoChep();
const mucBaoGom = caSaiChan.find((x) => x.vaiTroCau === 'BAO_GOM_TRU_NGOAI_LE');
mucBaoGom.phamViVe.chanApDungToanCau = false;
kiem('ca âm: bắt được BAO_GOM_TRU_NGOAI_LE thiếu chanApDungToanCau: true',
  kiemDanhSachVaiTroCau(caSaiChan).some((e) => e.includes('chanApDungToanCau === true')));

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
kiem('dinhTuyenDuong: van điện từ đóng mở ống nước 4 cm về VE_LOAI_KHAC 84818099 xuyên :td6',
  kqVanDienTuDu.loaiTuyen === 'VE_LOAI_KHAC' &&
  kqVanDienTuDu.maDich === '84818099' &&
  kqVanDienTuDu.duongDi.includes('bieu:848180:td6:td6'),
  JSON.stringify(kqVanDienTuDu));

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

const kqVanThuyLuc = modS3.dinhTuyenDuong({
  idNguon: 'chuong:84:cgpn:3#3',
  moTa: 'Van điện từ truyền động dầu thủy lực áp suất cao',
  duKien: {},
  hoiChuong98: false,
});
kiem('dinhTuyenDuong: van truyền động dầu thủy lực thỏa tiên quyết mới kích hoạt ưu tiên 84812090',
  kqVanThuyLuc.maDich === '84812090',
  JSON.stringify(kqVanThuyLuc));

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

const kqTomHum98 = modS3.dinhTuyenDuong({
  idNguon: 'bieu:98041500#1',
  moTa: 'Chương 98 Tôm hùm Na Uy (Nephrops norvegicus)',
  duKien: {},
  hoiChuong98: true,
});
kiem('dinhTuyenDuong Chương 98: khi chủ động hỏi Chương 98 giữ 98041500 kèm CHAPTER_98_SPECIAL_REGIME',
  kqTomHum98.maDich === '98041500' &&
  kqTomHum98.canhBaoChuong98?.code === 'CHAPTER_98_SPECIAL_REGIME',
  JSON.stringify(kqTomHum98));

xong();
