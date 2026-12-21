// scripts/test-3127-t2-trich-thong-so.mjs — Kiểm thử T2 (#3127): bộ trích thông số từ mô tả & nối Chặng cuối (mặc định TẮT).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = require(path.join(ROOT, 'lib/tri-thuc/trich-thong-so.js'));
const { moSoCa, nhanTraLoi, kiemBangChung } = require(path.join(ROOT, 'lib/tri-thuc/hoi-thoai.js'));
const { chayMotLuotGhepChuoi } = require(path.join(ROOT, 'lib/tri-thuc/ghep-chuoi.js'));

let daChay = 0;
let biDo = 0;
function kiem(ten, ok, chiTiet = '') {
  daChay += 1;
  if (ok) console.log(`PASS: ${ten}`);
  else {
    biDo += 1;
    console.error(`FAIL: ${ten}${chiTiet ? ` — ${typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet)}` : ''}`);
  }
}

// 1. Không chứa byte ASCII 0x25 trong các tệp mã T2
for (const rel of ['lib/tri-thuc/trich-thong-so.js', 'scripts/test-3127-t2-trich-thong-so.mjs']) {
  const b = fs.readFileSync(path.join(ROOT, rel));
  kiem(`0x25: ${rel} sạch ký tự phần trăm trần`, b.filter((x) => x === 0x25).length === 0);
}

// 2. Chịu tải 40.000 từ lặp dưới 2 giây
{
  const pc = String.fromCharCode(37);
  for (const [ten, mau] of [
    ['nhom 3', 'nhóm 3 '.repeat(40000) + ` 2,2 kW hàng mới 100${pc} CAS 7664-93-9 H2SO4`],
    ['Phan I', 'Phần I '.repeat(40000) + ' DN50 PN16 6 bar -18 độ C'],
    ['ngoac', '(phải → '.repeat(40000) + ' 1450 rpm 10 m3/h'],
  ]) {
    const t0 = Date.now();
    const kq = T.trichThongSoTuMoTa(mau);
    const ms = Date.now() - t0;
    kiem(`chiuTai ${ten} (< 2000 ms)`, ms < 2000 && kq.thongSoSo.length >= 1, `${ms} ms`);
  }
}

// 3. Các hệ đơn vị chuẩn & rào chắn nhiễu / hoa-thường
{
  const pc = String.fromCharCode(37);
  const ts1 = T.trichThongSoTuMoTa('Động cơ điện 2,2 kW 380V 50Hz 3 pha tốc độ 1450 rpm lưu lượng 10 m3/h áp suất 6 bar nhiệt độ -20°C');
  const co = (truc, v) => ts1.thongSoSo.some((x) => x.truc === truc && Math.abs(x.giaTriChuan - v) < 0.01);
  kiem('donVi: 2,2 kW -> 2200 W', co('congSuat', 2200));
  kiem('donVi: 380V -> 380 V', co('dienAp', 380));
  kiem('donVi: 50Hz -> 50 Hz', co('tanSo', 50));
  kiem('donVi: 3 pha -> 3 pha', co('soPha', 3));
  kiem('donVi: 1450 rpm -> 1450 rpm', co('tocDo', 1450));
  kiem('donVi: 10 m3/h -> 10 m3/h', co('luuLuong', 10));
  kiem('donVi: 6 bar -> 87.0228 psi', co('apSuat', 87.0228));
  kiem('donVi: -20°C -> -20 °C', co('nhietDoC', -20));

  const ts2 = T.trichThongSoTuMoTa('Tua bin 5 MW và cảm biến 5 mW, DN50 PN16, 120 l/min, 2 HP, 12 inch');
  kiem('hoaThuong: MW (5e6 W) != mW (0.005 W)',
    ts2.thongSoSo.some((x) => x.truc === 'congSuat' && x.giaTriChuan === 5000000)
    && ts2.thongSoSo.some((x) => x.truc === 'congSuat' && x.giaTriChuan === 0.005));
  kiem('dnPn: DN50 va PN16',
    ts2.thongSoSo.some((x) => x.truc === 'duongKinhDanhNghia' && x.giaTriChuan === 50)
    && ts2.thongSoSo.some((x) => x.truc === 'capApSuatPN' && x.giaTriChuan === 16));
  kiem('luuLuong: 120 l/min -> 7.2 m3/h', ts2.thongSoSo.some((x) => x.truc === 'luuLuong' && Math.abs(x.giaTriChuan - 7.2) < 0.001));
  kiem('dai: 12 inch -> 304.8 mm', ts2.thongSoSo.some((x) => x.truc === 'dai' && Math.abs(x.giaTriChuan - 304.8) < 0.01));

  const tsNhieu = T.trichThongSoTuMoTa(`Mạch PC100 HP50 5W30 vải 180 g/m2 băng 1000kg/350cuộn mạng 5G pha loãng 3 pha loãng dung dịch, mẫu mới nhất 2-5 kW`);
  kiem('raoChanNhiu: không bắt nhầm model PC100/HP50/5W30/5G/g/m2/1000kg/350cuộn/dải 2-5 kW',
    tsNhieu.thongSoSo.length === 0 && tsNhieu.congThucHoaHoc.length === 0 && tsNhieu.tinhTrang === null,
    tsNhieu);

  const tsPt = T.trichThongSoTuMoTa(`Dung dịch NaOH 50${pc} w/w CAS 1310-73-2 hàng mới 100${pc}`);
  kiem('phanTram w/w tách biệt và bỏ qua mới 100 phần trăm',
    tsPt.thongSoSo.length === 1 && tsPt.thongSoSo[0].phanLoai === 'w/w' && tsPt.thongSoSo[0].giaTriChuan === 50 && tsPt.tinhTrang === 'MOI');

  const tsVv = T.trichThongSoTuMoTa(`Rượu vang 13,5${pc} v/v`);
  kiem('phanTram v/v nhận diện đúng', tsVv.thongSoSo.length === 1 && tsVv.thongSoSo[0].phanLoai === 'v/v' && tsVv.thongSoSo[0].giaTriChuan === 13.5);

  const tsAudit = T.trichThongSoTuMoTa('Động cơ 1.500.000 W, nhiệt độ là - 18°C, thép 1/2 inch, 220/380V 50/60Hz');
  kiem('chongPhanTachNhomSo: 1.500.000 W -> 1500000 W và - 18°C -> -18°C, loại 1/2 inch và 220/380V',
    tsAudit.thongSoSo.some((x) => x.truc === 'congSuat' && x.giaTriChuan === 1500000)
    && tsAudit.thongSoSo.some((x) => x.truc === 'nhietDoC' && x.giaTriChuan === -18)
    && !tsAudit.thongSoSo.some((x) => x.truc === 'dai' || x.truc === 'dienAp' || x.truc === 'tanSo'),
    tsAudit);

  const tsNfd = T.trichThongSoTuMoTa('Hàng đã qua sử dụng 5 tấn độ ẩm 50 phần trăm'.normalize('NFD'));
  kiem('chongNfdSaiPha: chuỗi NFD bắt đúng tấn/tình trạng và không bắt nhầm 50 pha',
    tsNfd.tinhTrang === 'DA_QUA_SU_DUNG'
    && tsNfd.thongSoSo.some((x) => x.truc === 'khoiLuong' && x.giaTriChuan === 5000)
    && !tsNfd.thongSoSo.some((x) => x.truc === 'soPha'),
    tsNfd);
}

// 4. Tình trạng, số CAS (kèm tổng kiểm tra), công thức hoá học
{
  kiem('tinhTrang: đã qua sử dụng', T.trichThongSoTuMoTa('Máy phát điện đã qua sử dụng 50 kVA').tinhTrang === 'DA_QUA_SU_DUNG');
  kiem('tinhTrang: mâu thuẫn khi vừa mới vừa cũ -> MAU_THUAN', T.trichThongSoTuMoTa('Hàng mới nhưng đã qua sử dụng').tinhTrang === 'MAU_THUAN');
  const casOk = T.trichThongSoTuMoTa('Axit H2SO4 CAS 7664-93-9; giả 7664-93-8; ngày 2026-12-1');
  kiem('cas: bắt đúng 7664-93-9, loại checksum sai và ngày tháng',
    casOk.soCas.length === 1 && casOk.soCas[0].cas === '7664-93-9', casOk.soCas);
  const ct = T.trichThongSoTuMoTa('Hỗn hợp CaCO3, TiO2, Ca(OH)2 và C2H5OH');
  kiem('congThucHoaHoc: nhận đủ 4 công thức chuẩn',
    ['CaCO3', 'TiO2', 'Ca(OH)2', 'C2H5OH'].every((x) => ct.congThucHoaHoc.some((y) => y.congThuc === x)), ct.congThucHoaHoc);
}

// 5. Giải câu hỏi cây biểu / Sổ tay và chống hại trên nhánh hỗn hợp
{
  const q8501 = {
    khoa: 'chon_duoi_bieu_8501',
    luaChon: [
      { value: 'bieu:850110', labelVi: '- Động cơ có công suất không quá 37,5 W:' },
      { value: 'bieu:850120', labelVi: '- Động cơ vạn năng một chiều/xoay chiều có công suất trên 37,5 W:' },
      { value: 'bieu:85013', labelVi: '- Động cơ một chiều khác; máy phát điện một chiều, trừ máy phát quang điện:' },
      { value: 'bieu:85015', labelVi: '- Động cơ xoay chiều khác, đa pha:' },
    ],
  };
  kiem('chongHai: nhánh hỗn hợp 8501 trả null với 2,2 kW', T.chonLuaChonTheoThongSo(q8501, 'Động cơ 2,2 kW') === null);

  const q85015 = {
    khoa: 'chon_duoi_bieu_85015',
    luaChon: [
      { value: 'bieu:85015111', labelVi: '- - Công suất không quá 750 W: → - - - Loại dùng cho hàng hóa thuộc nhóm 84.15' },
      { value: 'bieu:85015119', labelVi: '- - Công suất không quá 750 W: → - - - Loại khác' },
      { value: 'bieu:8501521', labelVi: '- - Công suất trên 750 W nhưng không quá 75 kW: → - - - Công suất không quá 1 kW:' },
      { value: 'bieu:8501522', labelVi: '- - Công suất trên 750 W nhưng không quá 75 kW: → - - - Công suất trên 1 kW nhưng không quá 37,5 kW:' },
      { value: 'bieu:8501523', labelVi: '- - Công suất trên 750 W nhưng không quá 75 kW: → - - - Công suất trên 37,5 kW nhưng không quá 75 kW:' },
      { value: 'bieu:85015310', labelVi: '- - Công suất trên 75 kW: → - - - Loại dùng cho xe của Chương 87' },
      { value: 'bieu:85015390', labelVi: '- - Công suất trên 75 kW: → - - - Loại khác' },
    ],
  };
  const chon85015 = T.chonLuaChonTheoThongSo(q85015, 'Động cơ điện xoay chiều 3 pha công suất 2,2 kW');
  kiem('cayBieu: gộp bậc 85015 + 2,2 kW chọn đúng bieu:8501522', chon85015?.giaTri === 'bieu:8501522' && chon85015?.trich === '2,2 kW');
  kiem('chongHai: 85015 + 500 W không đoán bừa giữa hai nhánh công dụng', T.chonLuaChonTheoThongSo(q85015, 'Động cơ 500 W') === null);
  kiem('chongHai: 2 giá trị mâu thuẫn (2,2 kW và 5,5 kW) trả null', T.chonLuaChonTheoThongSo(q85015, 'Động cơ 2,2 kW và 5,5 kW') === null);
  kiem('chongHai: dải rút đơn vị (từ 0,5 đến 2 kW / 0,5 hoặc 2 kW / < 2 kW) trả null',
    T.chonLuaChonTheoThongSo(q85015, 'Động cơ 3 pha từ 0,5 đến 2 kW') === null
    && T.chonLuaChonTheoThongSo(q85015, 'Động cơ 3 pha 0,5 hoặc 2 kW') === null
    && T.chonLuaChonTheoThongSo(q85015, 'Động cơ 3 pha < 2 kW') === null);

  const qPrefixMo = {
    khoa: 'chon_duoi_bieu_8501_gia',
    luaChon: [
      { value: 'bieu:1', labelVi: '- - Dùng cho ô tô: → - - - Công suất không quá 100 W' },
      { value: 'bieu:2', labelVi: '- - Dùng cho ô tô: → - - - Loại khác' },
      { value: 'bieu:3', labelVi: '- - Dùng cho tàu thuỷ: → - - - Công suất không quá 100 W' },
    ],
  };
  kiem('chongHai: Loại khác có tiền tố công dụng chưa chứng minh không tự gán tinhKhiet',
    T.chonLuaChonTheoThongSo(qPrefixMo, 'Động cơ 500 W') === null);

  const qCasMix = {
    khoa: 'chon_duoi_bieu_cas',
    luaChon: [
      { value: 'bieu:a', labelVi: '- Axit sunfuric (CAS 7664-93-9)' },
      { value: 'bieu:b', labelVi: '- Loại khác' },
    ],
  };
  kiem('chongHai: hỗn hợp nhiều số CAS không tự chốt 1 nhánh CAS đơn chất',
    T.chonLuaChonTheoThongSo(qCasMix, 'Hỗn hợp gồm axit sunfuric CAS 7664-93-9 và NaOH CAS 1310-73-2') === null
    && T.chonLuaChonTheoThongSo(qCasMix, 'Axit sunfuric tinh khiết CAS 7664-93-9')?.giaTri === 'bieu:a');

  const q0402 = {
    khoa: 'chon_duoi_bieu_0402104',
    luaChon: [
      { value: 'bieu:04021041', labelVi: '- - - Đóng gói với khối lượng tịnh từ 20 kg trở lên' },
      { value: 'bieu:04021042', labelVi: '- - - Đóng gói với khối lượng tịnh từ 2 kg trở xuống' },
      { value: 'bieu:04021049', labelVi: '- - - Loại khác' },
    ],
  };
  kiem('cayBieu: 0402104 + 25 kg -> 04021041', T.chonLuaChonTheoThongSo(q0402, 'Sữa bột đóng gói 25 kg')?.giaTri === 'bieu:04021041');
  kiem('cayBieu: 0402104 + 500 g -> 04021042', T.chonLuaChonTheoThongSo(q0402, 'Sữa bột đóng gói 500 g')?.giaTri === 'bieu:04021042');
  kiem('cayBieu: 0402104 + 5 kg -> 04021049 Loại khác (phần bù)', T.chonLuaChonTheoThongSo(q0402, 'Sữa bột đóng gói 5 kg')?.giaTri === 'bieu:04021049');
  kiem('chongHai: 0402104 không lấy nhầm "loại 12g" khi thiếu ngữ cảnh đóng gói', T.chonLuaChonTheoThongSo(q0402, 'Viên sữa loại 12g') === null);

  const q7208 = {
    khoa: 'chon_duoi_bieu_72082',
    luaChon: [
      { value: 'bieu:72082500', labelVi: '- - Có chiều dày từ 4,75 mm trở lên' },
      { value: 'bieu:72082791', labelVi: '- - Có chiều dày dưới 3 mm' },
    ],
  };
  kiem('chongHai: 7208 không lấy nhầm kích thước nhân 2.50mm x 903mm làm chiều dày',
    T.chonLuaChonTheoThongSo(q7208, 'Thép cuộn cán nóng 2.50mm x 903mm x Coil') === null);
  kiem('chieuDai: 7208 nhận đúng khi khách ghi rõ dày 2,5 mm',
    T.chonLuaChonTheoThongSo(q7208, 'Thép cuộn dày 2,5 mm khổ 903 mm')?.giaTri === 'bieu:72082791');

  const qBong = {
    khoa: 'truc:TY_TRONG_BONG',
    nguon: 'SOI_TRUC',
    luaChon: [
      { value: 'TU_85', labelVi: 'Từ 85 trở lên' },
      { value: 'DUOI_85', labelVi: 'Dưới 85' },
    ],
  };
  kiem('chongHai: tỷ trọng bông không lấy nhầm 100 phần trăm polyester',
    T.chonLuaChonTheoThongSo(qBong, `Vải dệt thoi 100${String.fromCharCode(37)} polyester`) === null);
  kiem('soiTrucBong: nhận đúng 100 phần trăm cotton',
    T.chonLuaChonTheoThongSo(qBong, `Vải dệt thoi 100${String.fromCharCode(37)} cotton`)?.giaTri === 'TU_85');

  const q85042 = {
    khoa: 'chon_duoi_bieu_85042',
    luaChon: [
      { value: 'bieu:8504211', labelVi: '- - Có công suất danh định không quá 650 kVA: → - - - Máy ổn áp từng nấc (biến áp tự ngẫu); máy biến đổi đo lường (1) có công suất danh định không quá 5 kVA:' },
      { value: 'bieu:8504219', labelVi: '- - Có công suất danh định không quá 650 kVA: → - - - Loại khác:' },
    ],
  };
  kiem('chongHai: 85042 có dấu ; (ổn áp tự ngẫu) không loại oan bởi <= 5 kVA', T.chonLuaChonTheoThongSo(q85042, 'Máy ổn áp tự ngẫu 500 kVA') === null);

  const q2807 = {
    khoa: 'chon_duoi_bieu_280700',
    luaChon: [
      { value: 'bieu:28070010', labelVi: '- Axit sulphuric chứa H2SO4 trên 80 phần trăm tính theo trọng lượng' },
      { value: 'bieu:28070090', labelVi: '- Loại khác' },
    ],
  };
  kiem('chongHai: 280700 có danh từ chất riêng (Oleum 98 phần trăm) trả null', T.chonLuaChonTheoThongSo(q2807, 'Oleum 98 phần trăm') === null);

  const qDaiDay = {
    khoa: 'chon_duoi_bieu_7208',
    luaChon: [
      { value: 'bieu:a', labelVi: '- - Có chiều dày dưới 3 mm:' },
      { value: 'bieu:b', labelVi: '- - Có chiều dày từ 3 mm trở lên:' },
    ],
  };
  kiem('chieuDai: tấm dày 2 mm rộng 1200 mm chọn đúng theo chiều dày, không nhầm 1200 mm',
    T.chonLuaChonTheoThongSo(qDaiDay, 'Thép cuộn dày 2 mm rộng 1200 mm')?.giaTri === 'bieu:a');

  const qPtBasis = {
    khoa: 'chon_duoi_bieu_2204211',
    luaChon: [
      { value: 'bieu:22042111', labelVi: '- - - - Có nồng độ cồn không quá 15 phần trăm tính theo thể tích' },
      { value: 'bieu:22042113', labelVi: '- - - - Có nồng độ cồn trên 15 phần trăm nhưng không quá 23 phần trăm tính theo thể tích' },
      { value: 'bieu:22042114', labelVi: '- - - - Có nồng độ cồn trên 23 phần trăm tính theo thể tích' },
    ],
  };
  kiem('phanTramBasis: w/w không khớp nhầm v/v', T.chonLuaChonTheoThongSo(qPtBasis, 'Nước chấm 18 phần trăm w/w') === null);
  kiem('phanTramBasis: 18 v/v khớp 22042113', T.chonLuaChonTheoThongSo(qPtBasis, 'Rượu vang 18 phần trăm v/v')?.giaTri === 'bieu:22042113');

  const qSoTay = {
    khoa: 'soTayTieuChi6:8501:congSuat',
    nguon: 'SO_TAY_BAC_SAU',
    noiDung: 'Công suất (định mức) của hàng là bao nhiêu W/kW?',
    luaChon: [
      { value: 'KHONG_QUA_37,5', labelVi: 'Không quá 37,5 W' },
      { value: 'TREN_37,5_DEN_750', labelVi: 'Trên 37,5 đến 750 W' },
      { value: 'TREN_750', labelVi: 'Trên 750 W' },
    ],
  };
  kiem('soTay: 0,5 kW -> TREN_37,5_DEN_750', T.chonLuaChonTheoThongSo(qSoTay, 'Động cơ 0,5 kW')?.giaTri === 'TREN_37,5_DEN_750');
}

// 6. Tích hợp Chặng cuối S9 (ghep-chuoi): mặc định TẮT giống hệt trước, BẬT cứu lượt với bằng chứng MAY_SUY hợp lệ
{
  const optsChung = {
    boKenh: ['K_TIEN_LE'],
    nhanDangNhom: true,
    xacNhanMotNhom: true,
    loiThoatCayBieu: true,
    diBacOpts: { kemRuiRo: false, dungPheu7Kenh: true, gopBacCay: 12 },
  };
  const sc0 = moSoCa({ maLuot: 't2-e2e', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Sữa bột nguyên chất đóng gói 25 kg' });
  const kq0 = await chayMotLuotGhepChuoi(sc0, optsChung);
  const qNd = kq0.loiRa?.cauHoi?.[0];
  const opt0402 = qNd?.luaChon?.find((o) => String(o.value) === 'NHOM_0402');
  const sc1 = opt0402
    ? nhanTraLoi(kq0.soCa, { duKien: [{ khoa: qNd.khoa, giaTri: 'NHOM_0402', bangChung: { loai: 'LOI_KHACH', trich: 'Sữa bột' } }] })
    : kq0.soCa;
  const kq1 = await chayMotLuotGhepChuoi(sc1, optsChung);
  const q0402 = kq1.loiRa?.cauHoi?.[0];
  const scSauNhom = nhanTraLoi(kq1.soCa, {
    duKien: [{ khoa: q0402?.khoa || 'chon_duoi_bieu_0402', giaTri: 'bieu:0402104', bangChung: { loai: 'LOI_KHACH', trich: 'Sữa bột' } }],
  });
  const daHoiTruoc = scSauNhom.luotHoi.daHoi;

  const kqTat = await chayMotLuotGhepChuoi(scSauNhom, optsChung);
  const kqMacDinh = await chayMotLuotGhepChuoi(scSauNhom, { ...optsChung, tuTraLoiThongSo: false });
  kiem('macDinhTat: không bật == tắt hoàn toàn y hệt',
    JSON.stringify(kqTat.loiRa) === JSON.stringify(kqMacDinh.loiRa)
    && kqTat.loiRa?.cauHoi?.[0]?.khoa === 'chon_duoi_bieu_0402104'
    && (kqTat.soCa?.duKien?.length || 0) === (scSauNhom.duKien?.length || 0));

  const kqBat = await chayMotLuotGhepChuoi(scSauNhom, { ...optsChung, tuTraLoiThongSo: true });
  const td = kqBat.soCa?.ghepChuoi?.tuDongThongSo;
  const dkTuDong = (kqBat.soCa?.duKien || []).filter((d) => d.tuDongThongSo === true);
  const bangChungOk = dkTuDong.length >= 1 && dkTuDong.every((d) => kiemBangChung(kqBat.soCa, d).hopLe === true);
  const maCuoi = kqBat.loiRa?.maChot || kqBat.loiRa?.dapAnDieuKien?.[0]?.ma;
  kiem('batCo: tự trả lời chon_duoi_bieu_0402104 -> 04021041 không tốn luotHoi.daHoi',
    td && td.soLuotTietKiem >= 1
    && kqBat.soCa.luotHoi.daHoi === daHoiTruoc
    && maCuoi === '04021041'
    && bangChungOk,
    { loai: kqBat.loiRa?.loai, lyDo: kqBat.loiRa?.lyDo, maCuoi, td, daHoi: kqBat.soCa.luotHoi.daHoi, daHoiTruoc });

  // Ca ngược Hồi quy (#220870): không đọc nhầm chữ lựa chọn đã lặp lại trong lượt trả lời câu đóng (như "80 phần trăm" từ nhãn NHOM_2208)
  const sc2208 = moSoCa({ maLuot: 't2-2208', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Rượu mơ Choya Uji' });
  const kq2208Dau = await chayMotLuotGhepChuoi(sc2208, optsChung);
  const qNd2208 = kq2208Dau.loiRa?.cauHoi?.[0];
  const opt2208 = qNd2208?.luaChon?.find((o) => String(o.value) === 'NHOM_2208');
  if (opt2208) {
    const scSauNd = nhanTraLoi(kq2208Dau.soCa, {
      loiKhach: opt2208.labelVi,
      duKien: [{ khoa: qNd2208.khoa, giaTri: 'NHOM_2208', bangChung: { loai: 'LOI_KHACH', trich: opt2208.labelVi } }],
    });
    const kq2208Giua = await chayMotLuotGhepChuoi(scSauNd, { ...optsChung, tuTraLoiThongSo: true });
    const q2208 = kq2208Giua.loiRa?.cauHoi?.[0];
    const scSau2208 = q2208?.khoa === 'chon_duoi_bieu_2208'
      ? nhanTraLoi(kq2208Giua.soCa, { duKien: [{ khoa: 'chon_duoi_bieu_2208', giaTri: 'bieu:220870', bangChung: { loai: 'LOI_KHACH', trich: 'Rượu' } }] })
      : kq2208Giua.soCa;
    const kq2208 = await chayMotLuotGhepChuoi(scSau2208, { ...optsChung, tuTraLoiThongSo: true });
    kiem('chongNhieuNhanDong: không lấy 80 phần trăm từ nhãn NHOM_2208 để loại oan 22087010',
      !(kq2208.soCa?.ghepChuoi?.tuDongThongSo?.soLuotTietKiem > 0)
      && kq2208.loiRa?.cauHoi?.[0]?.khoa === 'chon_duoi_bieu_220870',
      kq2208.loiRa);
  }
}

console.log(`=== T2 TRICH THONG SO: ${daChay - biDo}/${daChay} PASS ===`);
process.exit(biDo === 0 ? 0 : 1);
