#!/usr/bin/env node
// scripts/test-noi-hoi-thoai.mjs — Kiểm đơn vị và tích hợp lớp nối bộ đi bậc với tầng hội thoại S7 và khách giả lập.
// Tất định, 0 lượt LLM mạng, không ghi vào data/ thật, không chứa ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  chayDoHoiThoai,
  cheDoBoThuSach,
  cheDoTienLeCuoi,
  phanTichThamSo,
  phanTichTranLuotRieng,
  CHUONG_CO_LOP_DI_BANG,
  phanTichMoDauKhongNghia,
  taoThongKeGhepChuoi,
  phanLoaiCaCoDieuKienLotGhepChuoi,
  chotThongKeGhepChuoi,
  laCauChonCayBieu,
  cauTachNhanhTaiNut,
} from './do-hoi-thoai.mjs';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { moSoCa, nhanTraLoi, quyetLoiRa } = require('../lib/tri-thuc/hoi-thoai');
const {
  suyGiuChoCauHoi,
  chuyenKetQuaBoDiBacSangSoCa,
  chayMotLuotHoiThoai,
} = require('../lib/tri-thuc/noi-hoi-thoai-bo-di-bac');
const {
  NGUOI_GIA_LAP,
  khopMaTrongGiu,
  traLoiImLang,
  traLoiTienTri,
  traLoiMoHinh,
} = require('../lib/tri-thuc/khach-gia-lap');
const { kiemLoiRa } = (() => {
  // Dùng cùng cấu trúc bất biến cơ bản của S7 (không re-run cổng kia làm side-effect)
  return { kiemLoiRa: null };
})();
void kiemLoiRa;

let passed = 0;
let failed = 0;
async function test(ten, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${ten}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL ${ten}: ${String(e && e.message).slice(0, 400)}`);
  }
}

await test('1. suyGiuChoCauHoi: suy đúng giu[] cho từng luaChon dưới nút biểu và gắn THAM_CHIEU cho câu hỏi chọn nhóm/chương', () => {
  const conSong = ['85395210', '85395290'];
  const qDuKien = suyGiuChoCauHoi({
    khoa: 'chon_duoi_bieu_853952',
    noiDung: 'Cần bổ sung dữ kiện kỹ thuật để chọn nhánh dưới bieu:853952',
    luaChon: [
      { value: 'bieu:85395210', labelVi: '- - - Loại đầu đèn ren xoáy' },
      { value: 'bieu:85395290', labelVi: '- - - Loại khác' },
    ],
    canCuCau: [{ idCau: 'bieu:85395210' }, { idCau: 'bieu:85395290' }],
  }, conSong);
  assert.equal(qDuKien.loaiCau, 'DU_KIEN');
  assert.deepEqual(qDuKien.ungVienPhanBiet, ['85395210', '85395290']);
  assert.deepEqual(qDuKien.luaChon[0].giu, ['85395210']);
  assert.deepEqual(qDuKien.luaChon[1].giu, ['85395290']);

  for (const khoa of ['chon_duoi_bac4', 'chon_duoi_bac4_hop_nhat', 'chon_chuong_2_so']) {
    const qRef = suyGiuChoCauHoi({
      khoa,
      noiDung: 'Cần xác nhận hàng thuộc nhóm 4 số nào: 8539; 9405?',
      luaChon: [{ value: 'bieu:8539', labelVi: '8539' }, { value: 'bieu:9405', labelVi: '9405' }],
      canCuCau: [{ idCau: 'bieu:8539' }],
    }, ['8539', '9405']);
    assert.equal(qRef.loaiCau, 'THAM_CHIEU');
  }
});

await test('2. chuyenKetQuaBoDiBacSangSoCa: hạ CHOT còn REVIEW xuống CHUA_DU_CAN_CU, giữ nguyên đầu vào, bacDaChungMinh không vượt vết', () => {
  const s0 = moSoCa({ maLuot: 't-2', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Van bi đồng' });
  const truoc = JSON.stringify(s0);
  const kqReview = {
    trangThai: 'CHOT',
    daChot: false,
    maChot: '84818099',
    vet: [{ bac: 4, chon: 'bieu:8481', trich: [{ id: 'bieu:8481', cau: 'Vòi, van và các thiết bị tương tự dùng cho đường ống, nồi hơi, bể chứa, thùng chứa hoặc các loại tương tự, kể cả van giảm áp và van điều chỉnh bằng nhiệt độ' }] }],
    hopDongKetQua: { status: 'REVIEW', review: { needed: true } },
  };
  const s1 = chuyenKetQuaBoDiBacSangSoCa(s0, kqReview);
  assert.equal(JSON.stringify(s0), truoc, 'không được sửa sổ ca đầu vào');
  assert.equal(s1.trangThaiBoDiBac, 'CHUA_DU_CAN_CU');
  assert.notEqual(quyetLoiRa(s1).loai, 'CHOT', 'REVIEW tuyệt đối không được CHOT');
  assert.ok(s1.bacDaChungMinh == null || s1.bacDaChungMinh <= 4);

  const sTach = chuyenKetQuaBoDiBacSangSoCa(s0, { trangThai: 'TACH_DONG', vet: [], cauHoi: [] });
  assert.deepEqual(quyetLoiRa(sTach), { loai: 'CHUYEN_GIA', lyDo: 'HANG_PHUC_HOP_TACH_DONG' });
});

await test('3. khopMaTrongGiu & TIEN_TRI: phân biệt đúng nhánh :tdN qua cây biểu và bắt cauBay khi thiếu lựa chọn giữ mã đúng', () => {
  assert.equal(khopMaTrongGiu('84818099', ['848180:td6']), true);
  assert.equal(khopMaTrongGiu('84818099', ['848180:td1']), false);

  const cauHoi = [{
    khoa: 'chon_duoi_bieu_853952',
    loaiCau: 'DU_KIEN',
    noiDung: 'Đầu đèn?',
    luaChon: [
      { value: 'bieu:85395210', labelVi: 'Loại đầu đèn ren xoáy', giu: ['85395210'] },
      { value: 'bieu:85395290', labelVi: 'Loại khác', giu: ['85395290'] },
    ],
  }];
  const kqDung = traLoiTienTri(cauHoi, { maDung: '85395210' });
  assert.deepEqual(kqDung.cauBay, []);
  assert.equal(kqDung.duKien[0].giaTri, 'bieu:85395210');
  assert.equal(kqDung.duKien[0].bangChung.loai, 'TIEN_TRI');

  const kqBay = traLoiTienTri(cauHoi, { maDung: '85395100' });
  assert.deepEqual(kqBay.cauBay, ['chon_duoi_bieu_853952']);
  assert.equal(kqBay.duKien[0].giaTri, 'KHONG_RO');

  const kqImLang = traLoiImLang(cauHoi);
  assert.equal(kqImLang.duKien[0].giaTri, 'KHONG_RO');
});

await test('4. MO_HINH: chỉ nhận hoSoThat + cauHoi (không lộ maDung/giu[]), trích hợp lệ qua kiemBangChung, trích bịa bị đổi thành KHONG_RO', async () => {
  const cauHoi = [{
    khoa: 'chon_duoi_bieu_853952',
    loaiCau: 'DU_KIEN',
    noiDung: 'Đầu đèn là ren xoáy hay loại khác?',
    luaChon: [
      { value: 'bieu:85395210', labelVi: 'Ren xoáy', giu: ['85395210'] },
      { value: 'bieu:85395290', labelVi: 'Loại khác', giu: ['85395290'] },
    ],
  }];
  let payloadGui = '';
  const kqHopLe = await traLoiMoHinh(cauHoi, {
    hoSoThat: 'Bóng đèn LED dạng tròn, có đui đèn ren xoáy E27 bằng nhôm.',
    goiMoHinh: async (msgs) => {
      payloadGui = msgs.map((m) => m.content).join('\n');
      return JSON.stringify({
        traLoi: [{ khoa: 'chon_duoi_bieu_853952', giaTri: 'bieu:85395210', trich: 'đui đèn ren xoáy E27' }],
      });
    },
  });
  assert.ok(!payloadGui.includes('giu'), 'tuyệt đối không gửi giu[] cho MO_HINH');
  assert.ok(!payloadGui.includes('85395210') || payloadGui.includes('bieu:85395210'));

  const s0 = moSoCa({ maLuot: 't-mh-1', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Bóng đèn LED' });
  const s1 = nhanTraLoi(s0, { taiLieu: kqHopLe.taiLieu, duKien: kqHopLe.duKien });
  assert.equal(s1.duKien[0].hopLe, true);
  assert.equal(s1.duKien[0].giaTri, 'bieu:85395210');

  const kqBia = await traLoiMoHinh(cauHoi, {
    hoSoThat: 'Bóng đèn LED dạng tuýp chân cắm.',
    goiMoHinh: async () => JSON.stringify({
      traLoi: [{ khoa: 'chon_duoi_bieu_853952', giaTri: 'bieu:85395210', trich: 'đui đèn ren xoáy E27' }],
    }),
  });
  const sBia = nhanTraLoi(s0, { taiLieu: kqBia.taiLieu, duKien: kqBia.duKien });
  assert.equal(sBia.duKien[0].hopLe, false);
  assert.equal(sBia.duKien[0].biDoiKhongRo, true);
  assert.equal(sBia.duKien[0].giaTri, 'KHONG_RO');
  assert.equal(sBia.luotHoi.daHoi, 0, 'bằng chứng bị bác không tính lượt hỏi');
});

await test('5. Đi trọn cuộc hội thoại thực tế với chayMotLuotHoiThoai + TIEN_TRI (Instant Coffee 21011111) và IM_LANG', async () => {
  const { hopNhatUngVien4So } = require('../lib/tri-thuc/hop-nhat-ung-vien');
  const diBacOpts = { hopNhatUngVien4So: (a) => hopNhatUngVien4So({ ...a, boKenh: ['K_TIEN_LE'] }) };
  let s = moSoCa({ maLuot: 't-e2e-1', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Instant Coffee' });
  let loiRa = null;
  for (let i = 0; i < 6; i += 1) {
    const r = await chayMotLuotHoiThoai(s, { diBacOpts });
    s = r.soCa;
    loiRa = r.loiRa;
    if (loiRa.loai !== 'DUNG_HOI') break;
    assert.ok(loiRa.cauHoi.every((c) => c.loaiCau === 'DU_KIEN'), 'không hỏi câu tham chiếu');
    const ans = traLoiTienTri(loiRa.cauHoi, { maDung: '21011111' });
    s = nhanTraLoi(s, { loiKhach: ans.loiKhach, duKien: ans.duKien });
  }
  assert.ok(loiRa && loiRa.loai !== 'DUNG_HOI', 'phải dừng, không treo');
  assert.ok(s.bacDaChungMinh >= 4, `vết phải đi ít nhất tới bậc 4, thực tế ${s.bacDaChungMinh}`);
  if (loiRa.loai === 'CHOT') assert.equal(loiRa.maChot, '21011111');

  const sIm = moSoCa({ maLuot: 't-e2e-im', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: 'Instant Coffee' });
  const rIm0 = await chayMotLuotHoiThoai(sIm, { diBacOpts });
  assert.equal(rIm0.loiRa.loai, 'DUNG_HOI');
  const ansIm = traLoiImLang(rIm0.loiRa.cauHoi);
  const sIm1 = nhanTraLoi(rIm0.soCa, { loiKhach: ansIm.loiKhach, duKien: ansIm.duKien });
  const rIm1 = await chayMotLuotHoiThoai(sIm1, { diBacOpts });
  assert.equal(rIm1.loiRa.loai, 'CO_DIEU_KIEN');
  assert.equal(rIm1.loiRa.lyDo, 'NGUOI_TRA_LOI_KHONG_RO');
});

await test('6. Phản chứng hai chiều thước đo: tắt kiểm bằng chứng -> duKienKhongBangChung > 0 & dat=false; bật lại -> về 0 & dat=true', async () => {
  const tat = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 10, tatKiemBangChung: true });
  assert.ok(tat.soLieu.duKienKhongBangChung > 0, `kỳ vọng > 0 khi tắt kiểm, thấy ${tat.soLieu.duKienKhongBangChung}`);
  assert.equal(tat.dat, false);

  const bat = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 10, tatKiemBangChung: false });
  assert.equal(bat.soLieu.duKienKhongBangChung, 0);
  assert.equal(bat.soLieu.chotSai, 0);
  assert.equal(bat.soLieu.treo, 0);
  assert.equal(bat.soLieu.cauThamChieu, 0);
  assert.equal(bat.dat, true);
});

await test('6b. Thước đo không nhìn đáp án: bộ lọc nua-duc mặc định trên 4 kho (tien-le, de-nham, thuong-mai, bang-quyet-dinh) và gỡ sạch sau khi đo', async () => {
  assert.equal(cheDoTienLeCuoi('thu-sach-hai-phan'), 'nua-duc');
  assert.equal(cheDoTienLeCuoi('4so-phan-van'), 'day-du');
  assert.equal(cheDoTienLeCuoi('thu-sach-hai-phan', 'day-du'), 'day-du');
  assert.throws(() => cheDoTienLeCuoi('thu-sach-hai-phan', 'tat'));

  assert.equal(cheDoBoThuSach('thu-sach-hai-phan'), 'nua-duc');
  assert.equal(cheDoBoThuSach('4so-phan-van'), 'day-du');
  assert.equal(cheDoBoThuSach('thu-sach-hai-phan', 'chi-tien-le'), 'chi-tien-le');
  assert.equal(cheDoBoThuSach('thu-sach-hai-phan', 'day-du'), 'day-du');
  assert.equal(cheDoBoThuSach('thu-sach-hai-phan', null, 'day-du'), 'day-du');
  assert.throws(() => cheDoBoThuSach('thu-sach-hai-phan', 'tat'));
  assert.throws(() => cheDoBoThuSach('thu-sach-hai-phan', 'nua-duc', 'day-du'));
  assert.equal(phanTichThamSo(['--bo-thu-sach=chi-tien-le']).boThuSach, 'chi-tien-le');

  const TL = require('../lib/tri-thuc/bo-di-bac/tien-le-va-hop-dong.js');
  const CP = require('../lib/confusion-pairs');
  const TS = require('../lib/trade-synonyms');
  const DT = require('../lib/decision-tables');
  const BQD = require('../lib/tri-thuc/dau-doc-cau-hoi/bang-quyet-dinh');
  const { nuaCuaSo } = require('../lib/tri-thuc/chia-doi-tb-tchq');

  const tongCpGoc = CP.stats().total;
  const tongTsGoc = TS.tradeTermStats().entries;
  const luat8536Goc = DT.loadTable('8536').rules.length;
  const luat8708Goc = DT.loadTable('8708').rules.length;
  const cauCtGoc = BQD.dauDocBangQuyetDinh({ ungVien: ['84149029', '84195010'], moTa: 'cánh quạt tháp giải nhiệt' });
  assert.ok(cauCtGoc.cau.some((c) => c.khoa.startsWith('bangQuyetDinh:CF-cooling-tower-fan-blade:')));

  const kq = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 50 });
  assert.equal(kq.soLieu.boThuSach, 'nua-duc');
  assert.equal(kq.soLieu.tienLeCuoi, 'nua-duc');

  // Đường khách sau khi chạy phải được hoàn nguyên 100 phần trăm về null ở cả 4 kho
  assert.ok(TL.napKhoTienLe().some((x) => nuaCuaSo(x.soTb) !== 'DUC'), 'sau khi đo, tiền lệ cuối phải lại thấy đủ kho');
  assert.equal(CP.stats().total, tongCpGoc, 'sau khi đo, confusion-pairs phải đủ mục gốc');
  assert.equal(TS.tradeTermStats().entries, tongTsGoc, 'sau khi đo, trade-synonyms phải đủ mục gốc');
  assert.equal(DT.loadTable('8536').rules.length, luat8536Goc, 'sau khi đo, 8536 phải đủ luật gốc');
  assert.equal(DT.loadTable('8708').rules.length, luat8708Goc, 'sau khi đo, 8708 phải đủ luật gốc');

  // Kiểm riêng từng bộ lọc đơn lẻ lọc đúng số mục/luật nửa THU và hoàn nguyên khi đặt null
  try {
    CP.datBoLocCapDeNham((e) => e.id === 'MT-001');
    assert.equal(CP.stats().total, 1);
    TS.datBoLocTuDienThuongMai((e) => e.id === 'thep-dai-can-nguoi-hep');
    assert.equal(TS.tradeTermStats().entries, 1);
    DT.datBoLocLuatQuyetDinh((r) => Boolean(r.verified === true) || !String(r.source || '').includes('7037/TB-TCHQ'));
    assert.ok(DT.loadTable('8536').rules.length < luat8536Goc);
    BQD.datBoLocLuatBangQuyetDinh((r) => Boolean(r.verified === true) || !JSON.stringify(r).includes('2943/TCHQ-TXNK'));
    const cauCtLoc = BQD.dauDocBangQuyetDinh({ ungVien: ['84149029', '84195010'], moTa: 'cánh quạt tháp giải nhiệt' });
    assert.equal(cauCtLoc.cau.some((c) => c.khoa.startsWith('bangQuyetDinh:CF-cooling-tower-fan-blade:')), false);
  } finally {
    CP.datBoLocCapDeNham(null);
    TS.datBoLocTuDienThuongMai(null);
    DT.datBoLocLuatQuyetDinh(null);
    BQD.datBoLocLuatBangQuyetDinh(null);
  }
  assert.equal(CP.stats().total, tongCpGoc);
  assert.equal(TS.tradeTermStats().entries, tongTsGoc);
  assert.equal(DT.loadTable('8536').rules.length, luat8536Goc);

  // Kiểm chứng số lượng mục bị lọc thật bởi chế độ nua-duc trên tham số bộ lọc thật
  const { timDanNuaThu, chuanSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');
  const khoPr = JSON.parse(fs.readFileSync(path.join(GOC, 'data/precedents.json'), 'utf8'));
  const soThuocKho = new Set();
  for (const arr of Object.values(khoPr)) for (const o of arr) { const s = chuanSoThongBao(o && o.tbTchqNumber); if (s) soThuocKho.add(s); }
  const nutSangSo = new Map();
  for (const dong of fs.readFileSync(path.join(GOC, 'data/luat-goc/thong-bao.jsonl'), 'utf8').split('\n')) {
    if (!dong.trim()) continue;
    const o = JSON.parse(dong);
    if (o.id && o.so) { nutSangSo.set(o.id, o.so); soThuocKho.add(chuanSoThongBao(o.so)); }
  }
  const ctx = { soThuocKho, nutSangSo };
  try {
    CP.datBoLocCapDeNham((e) => Boolean(e && e.verified === true) || timDanNuaThu(JSON.stringify(e), ctx).length === 0);
    TS.datBoLocTuDienThuongMai((e) => Boolean(e && e.verified === true) || timDanNuaThu(JSON.stringify(e), ctx).length === 0);
    DT.datBoLocLuatQuyetDinh((r) => Boolean(r && r.verified === true) || timDanNuaThu(JSON.stringify(r), ctx).length === 0);
    const rawCp = JSON.parse(fs.readFileSync(path.join(GOC, 'data/confusion-pairs.json'), 'utf8'));
    const dsCpGoc = Array.isArray(rawCp && rawCp.entries) ? rawCp.entries : (Array.isArray(rawCp) ? rawCp : []);
    const soBoCpKyVong = dsCpGoc.filter((e) => !Boolean(e && e.verified === true) && timDanNuaThu(JSON.stringify(e), ctx).length > 0).length;
    assert.ok(soBoCpKyVong > 0, 'phải có ít nhất 1 mục confusion-pairs thuộc nửa THU để kiểm bộ lọc');
    assert.equal(tongCpGoc - CP.stats().total, soBoCpKyVong, 'confusion-pairs phải bỏ đúng số mục nửa THU đếm từ dữ liệu');
    assert.equal(tongTsGoc - TS.tradeTermStats().entries, 9, 'trade-synonyms phải bỏ đúng 9 mục nửa THU');
    assert.equal(luat8536Goc - DT.loadTable('8536').rules.length, 3, '8536 phải bỏ đúng 3 luật nửa THU');
    assert.equal(luat8708Goc - DT.loadTable('8708').rules.length, 7, '8708 phải bỏ đúng 7 luật nửa THU');
  } finally {
    CP.datBoLocCapDeNham(null);
    TS.datBoLocTuDienThuongMai(null);
    DT.datBoLocLuatQuyetDinh(null);
  }
});

await test('7. Chống treo máy (Luật 9, quy tắc 6b): 40.000 từ lặp chạy dưới 2 giây và 0 ký tự phần trăm trong các tệp S7 mới', async () => {
  const dai = 'bóng đèn led '.repeat(40000);
  const t0 = Date.now();
  const s0 = moSoCa({ maLuot: 't-redos', kenh: 'ERP', nguoiTraLoi: 'KHACH_GIA_LAP', loiKhach: dai });
  const r = await chayMotLuotHoiThoai(s0);
  const dt = Date.now() - t0;
  assert.ok(dt < 2000, `quá chậm với 40.000 từ lặp: ${dt} ms`);
  assert.ok(r.loiRa && r.loiRa.loai);

  const kyTuPhanTram = String.fromCharCode(37);
  for (const rel of [
    'lib/tri-thuc/noi-hoi-thoai-bo-di-bac.js',
    'lib/tri-thuc/khach-gia-lap.js',
    'scripts/do-hoi-thoai.mjs',
    'scripts/test-noi-hoi-thoai.mjs',
  ]) {
    const nd = fs.readFileSync(path.join(GOC, rel), 'utf8');
    assert.equal(nd.includes(kyTuPhanTram), false, `${rel} không được chứa ký tự phần trăm ASCII`);
  }
});

await test('8. Chế độ --cho-nhom-dung (#3017): bảo toàn đầu ra mặc định khi tắt cờ, đủ bảo toàn bậc dừng & nhóm chương, tất định và bắt đỏ khi tắt kiểm', async () => {
  const optsMacDinh = phanTichThamSo(['--nguoi=IM_LANG', '--buoc=200']);
  assert.equal('choNhomDung' in optsMacDinh, false, 'không gắn choNhomDung khi không truyền cờ');
  const macDinh = await chayDoHoiThoai(optsMacDinh);
  assert.equal('choNhomDung' in macDinh.soLieu, false);
  assert.equal('dungTheoBac' in macDinh.soLieu, false);
  assert.equal('theoNhomChuong' in macDinh.soLieu, false);
  assert.equal('danhSachMauDung' in macDinh, false);

  const optsBat = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60', '--cho-nhom-dung']);
  assert.equal(optsBat.choNhomDung, true);
  assert.equal(CHUONG_CO_LOP_DI_BANG.size, 10);

  for (const nguoi of [NGUOI_GIA_LAP.IM_LANG, NGUOI_GIA_LAP.TIEN_TRI]) {
    const kq = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi, buoc: 60, choNhomDung: true });
    const sl = kq.soLieu;
    assert.equal(kq.dat, true);
    assert.deepEqual([sl.chotSai, sl.treo, sl.cauThamChieu, sl.duKienKhongBangChung], [0, 0, 0, 0]);
    assert.ok(sl.soCa >= 20);
    assert.equal(sl.soCaGocTruocLoc, sl.soCa + sl.soCaLoaiMa8DaDoi, 'tổng ca trước lọc phải bằng soCa + soCaLoaiMa8DaDoi');
    assert.ok(sl.soCaLoaiMa8DaDoi >= 0);

    const tongDung = ['4', '6', '8'].reduce((s, b) => {
      const o = sl.dungTheoBac[b];
      const tongCon = o.hetCauDeHoi + o.cauThamChieuBiLoc + o.khachTraLoiKhongRo + o.chuaPhuTuDien
        + o.hetLuotHoi + o.chuaDuCanCu + o.khongUngVienHoacB0 + o.khac;
      assert.equal(tongCon, o.tong, `bậc ${b} tổng nguyên nhân phải khớp tong`);
      assert.equal(o.chiTietHetCau.cauMoHoKhongLuaChon + o.chiTietHetCau.rongHoacDaHoiHet, o.hetCauDeHoi);
      assert.equal(o.chiTietChuaDuCanCu.reviewTienLe + o.chiTietChuaDuCanCu.chuaDatKiemVetHoacLa, o.chuaDuCanCu);
      return s + o.tong;
    }, 0);
    assert.equal(sl.chotDung + sl.chotSai + tongDung, sl.soCa, 'tổng CHOT + các bậc dừng phải bằng soCa');

    const { coLopDiBang10, conLai87 } = sl.theoNhomChuong;
    assert.equal(coLopDiBang10.soCa + conLai87.soCa, sl.soCa);
    assert.equal(coLopDiBang10.chotDung + conLai87.chotDung, sl.chotDung);
    assert.equal(coLopDiBang10.chuyenGia + conLai87.chuyenGia, sl.chuyenGia);
    assert.equal(coLopDiBang10.coDieuKienChua + conLai87.coDieuKienChua, sl.coDieuKienChua);

    for (const ds of [...Object.values(kq.danhSachLoi), ...Object.values(kq.danhSachMauDung)]) {
      for (const item of ds) {
        assert.ok(item.maDung && /^\d{8}$/.test(item.maDung), `thiếu maDung ở ${JSON.stringify(item)}`);
        assert.ok([4, 6, 8].includes(item.bacDung), `sai bacDung ở ${JSON.stringify(item)}`);
      }
    }
  }

  const lap1 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 120, choNhomDung: true });
  const lap2 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 120, choNhomDung: true });
  const chuan = (o) => JSON.stringify({ ...o, soLieu: { ...o.soLieu, ms: 0 } });
  assert.equal(chuan(lap1), chuan(lap2), 'chế độ --cho-nhom-dung phải tất định hoàn toàn');

  const kqGiuMaCu = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.IM_LANG, buoc: 120, choNhomDung: true, giuMaCu: true });
  assert.equal(kqGiuMaCu.soLieu.soCaLoaiMa8DaDoi, 0);
  assert.equal(kqGiuMaCu.soLieu.soCa, lap1.soLieu.soCaGocTruocLoc);

  const nguoc = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 120, choNhomDung: true, tatKiemBangChung: true });
  assert.equal(nguoc.dat, false);
  assert.ok(nguoc.soLieu.duKienKhongBangChung > 0);
});

await test('9. Chế độ --cau-s8 (#3054): bảo toàn 100 phần trăm chế độ cũ, bỏ qua khi thiếu --cho-nhom-dung, IM_LANG giữ mã đúng và TIEN_TRI tất định đủ bảo toàn', async () => {
  const optsCu = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=200', '--cho-nhom-dung']);
  assert.equal('cauS8' in optsCu, false, 'không gắn cauS8 khi không truyền --cau-s8');
  const kqCu = await chayDoHoiThoai(optsCu);
  assert.equal('cauS8' in kqCu.soLieu, false);
  assert.equal('thongKeCauS8' in kqCu.soLieu, false);

  const optsThieuNhom = phanTichThamSo(['--nguoi=IM_LANG', '--buoc=200', '--cau-s8']);
  assert.equal('cauS8' in optsThieuNhom, false, 'thiếu --cho-nhom-dung phải bỏ qua --cau-s8');
  const kqThieuNhom = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.IM_LANG, buoc: 200, choNhomDung: false, cauS8: true });
  assert.equal('cauS8' in kqThieuNhom.soLieu, false);
  assert.equal('thongKeCauS8' in kqThieuNhom.soLieu, false);

  const optsBat = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60', '--cho-nhom-dung', '--cau-s8']);
  assert.equal(optsBat.choNhomDung, true);
  assert.equal(optsBat.cauS8, true);

  const im = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.IM_LANG, buoc: 60, choNhomDung: true, cauS8: true });
  assert.equal(im.soLieu.cauS8, true);
  assert.equal(im.soLieu.chotSai, 0);
  assert.equal(im.soLieu.treo, 0);
  assert.equal(im.soLieu.cauThamChieu, 0);
  assert.equal(im.soLieu.duKienKhongBangChung, 0);
  assert.equal(im.soLieu.thongKeCauS8.tong.maDungBiLoai, 0);
  assert.equal(im.soLieu.thongKeCauS8.tong.soCaGiuMaDung, im.soLieu.thongKeCauS8.tong.soCaDungHetCau);
  assert.equal(im.soLieu.thongKeCauS8.mauMatMaDungImLang.length, 0);

  const tt1 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true, cauS8: true });
  const tt2 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true, cauS8: true });
  const chuan = (o) => JSON.stringify({ ...o, soLieu: { ...o.soLieu, ms: 0 } });
  assert.equal(chuan(tt1), chuan(tt2), 'chế độ --cho-nhom-dung --cau-s8 phải tất định hoàn toàn');

  const sl = tt1.soLieu;
  const tk = sl.thongKeCauS8;
  assert.equal(sl.treo, 0);
  assert.equal(sl.cauThamChieu, 0);
  assert.equal(sl.duKienKhongBangChung, 0);
  assert.equal(sl.chotDung + sl.chotSai + sl.coDieuKienChua + sl.coDieuKienLot + sl.chuyenGia + sl.thuLai + sl.treo, sl.soCa);
  assert.equal(tk.bac4.soCaDungHetCau, sl.dungTheoBac['4'].hetCauDeHoi);
  assert.equal(tk.bac6.soCaDungHetCau, sl.dungTheoBac['6'].hetCauDeHoi);
  assert.equal(tk.bac4.soCaDungHetCau + tk.bac6.soCaDungHetCau, tk.tong.soCaDungHetCau);

  for (const ten of ['bac4', 'bac6', 'tong']) {
    const o = tk[ten];
    assert.equal(o.soCaCoCauS8 + o.soCaKhongCoCauS8, o.soCaDungHetCau, `${ten}: tổng có câu + không có câu phải bằng soCaDungHetCau`);
    assert.equal(o.soCaGiuMaDung + o.maDungBiLoai, o.soCaDungHetCau, `${ten}: giữ mã đúng + bị loại phải bằng soCaDungHetCau`);
    assert.equal(o.maDungMatTruocS8 + o.maDungBiS8Loai, o.maDungBiLoai, `${ten}: tách mất trước S8 + bị S8 loại phải khớp maDungBiLoai`);
    assert.equal(o.cauBayTrongPhamVi + o.cauBayNgoaiPhamVi, o.cauBayS8, `${ten}: tách câu bẫy trong/ngoài phạm vi phải khớp cauBayS8`);
    const tongPb = Object.values(o.phanBoCauHoiS8).reduce((a, b) => a + b, 0);
    assert.equal(tongPb, o.soCaDungHetCau, `${ten}: tổng phanBoCauHoiS8 phải bằng soCaDungHetCau`);
    const tongChiTiet = Object.values(o.phanBoChiTietS8).reduce((a, b) => a + b, 0);
    assert.equal(tongChiTiet, o.soCaDungHetCau, `${ten}: tổng phanBoChiTietS8 phải bằng soCaDungHetCau`);
  }

  const tongNhom4 = tk.nhom4KhongCoCau.reduce((s, x) => s + x.soCa, 0);
  const tongPn6 = tk.pn6KhongCoCau.reduce((s, x) => s + x.soCa, 0);
  assert.equal(tongNhom4, tk.bac4.soCaKhongCoCauS8, 'tổng ca trong nhom4KhongCoCau phải khớp bac4.soCaKhongCoCauS8');
  assert.equal(tongPn6, tk.bac6.soCaKhongCoCauS8, 'tổng ca trong pn6KhongCoCau phải khớp bac6.soCaKhongCoCauS8');
});

await test('10. Chế độ --dieu-phoi=ghep-chuoi (#3056): bảo toàn chế độ mặc định, đủ 5 ô khớp coDieuKienLot, bảng vị trí (a), số nhóm top-5 (b) và Ô 4/Ô 5', async () => {
  const macDinh = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 200 });
  assert.equal('thongKeGhepChuoi' in macDinh.soLieu, false, 'mặc định bo-di-bac không được gắn thongKeGhepChuoi');

  assert.equal(phanTichMoDauKhongNghia('L4951405').laKhongNghia, true);
  assert.equal(phanTichMoDauKhongNghia('Chất kết').laKhongNghia, true);
  assert.equal(phanTichMoDauKhongNghia('MKH 10003').laKhongNghia, true);
  assert.equal(phanTichMoDauKhongNghia('Keo dán LOCTITE').laKhongNghia, false);
  assert.equal(phanTichMoDauKhongNghia('Máy bơm nước ly tâm').laKhongNghia, false);

  const optsMd = phanTichThamSo(['--dieu-phoi=ghep-chuoi', '--mo-dau-day-du']);
  assert.equal(optsMd.dieuPhoi, 'ghep-chuoi');
  assert.equal(optsMd.moDauDayDu, true);

  const g1 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, dieuPhoi: 'ghep-chuoi' });
  const g2 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, dieuPhoi: 'ghep-chuoi' });
  const chuan = (o) => JSON.stringify({ ...o, soLieu: { ...o.soLieu, ms: 0 } });
  assert.equal(chuan(g1), chuan(g2), '--dieu-phoi=ghep-chuoi phải tất định hoàn toàn');

  const sl = g1.soLieu;
  assert.deepEqual([sl.chotSai, sl.treo, sl.cauThamChieu, sl.duKienKhongBangChung], [0, 0, 0, 0]);
  const tk = sl.thongKeGhepChuoi;
  assert.ok(tk && typeof tk.quyTacMoDauKhongNghia === 'string' && tk.quyTacMoDauKhongNghia.length > 20);

  const o = tk.namO;
  const tong5O = o.moDauKhongNghia.soCa
    + o.ngoaiDanhSachPheu.soCa
    + o.ngoaiCuaSo.soCa
    + o.biLoaiTrongCuaSo.soCa
    + o.khac.soCa;
  assert.equal(tong5O, sl.coDieuKienLot, 'tổng 5 ô phải bằng đúng coDieuKienLot');

  const vt = tk.viTriTrongThuTuDoc;
  let tongViTri = 0;
  let tongGiuDuoc = 0;
  let tongRoi = 0;
  let tongChuyenGia = 0;
  for (const row of [vt.dungDau, vt.thu2Den5, vt.thu6Den40, vt.khongCo]) {
    assert.equal(row.giuDuoc + row.roi + row.chuyenGia, row.tong, `${row.nhan}: tổng kết cục phải khớp tong`);
    tongViTri += row.tong;
    tongGiuDuoc += row.giuDuoc;
    tongRoi += row.roi;
    tongChuyenGia += row.chuyenGia;
  }
  assert.equal(tongViTri, sl.soCa, 'tổng 4 hàng vị trí phải bằng soCa');
  assert.equal(tongGiuDuoc, sl.chotDung + sl.coDieuKienChua);
  assert.equal(tongRoi, sl.coDieuKienLot + sl.chotSai);
  assert.equal(tongChuyenGia, sl.chuyenGia + sl.thuLai + sl.treo);

  const t5 = tk.soNhomConSongTop5;
  assert.equal(t5.tong, vt.dungDau.tong + vt.thu2Den5.tong, 'tổng top 5 phải khớp dungDau + thu2Den5');
  assert.equal(t5.motNhom + t5.haiNhom + t5.tuBaNhomTroLen + t5.khongConNhom, t5.tong, 'phân bố số nhóm còn sống top 5 phải khớp tong');

  const gMd = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 120, dieuPhoi: 'ghep-chuoi', moDauDayDu: true });
  const oMd = gMd.soLieu.thongKeGhepChuoi.namO;
  assert.equal(
    oMd.moDauKhongNghia.soCa + oMd.ngoaiDanhSachPheu.soCa + oMd.ngoaiCuaSo.soCa + oMd.biLoaiTrongCuaSo.soCa + oMd.khac.soCa,
    gMd.soLieu.coDieuKienLot,
    'bất biến 5 ô phải đúng cả khi bật --mo-dau-day-du',
  );

  // Kiểm riêng nhánh Ô 4 (biLoaiTrongCuaSo) và Ô 5 (khac) qua đơn vị tất định
  const tkDonVi = taoThongKeGhepChuoi();
  const cauHoiGia = new Map([[
    'truc:PHU_MA',
    {
      khoa: 'truc:PHU_MA',
      nguon: 'SOI_TRUC',
      noiDung: 'Hàng đã phủ, mạ hay chưa?',
      luaChon: [{ value: 'CHUA_PHU_MA', labelVi: 'Chưa phủ, mạ hoặc tráng' }],
    },
  ]]);
  await phanLoaiCaCoDieuKienLotGhepChuoi(tkDonVi, {
    ca: { id: 'test-o4', maDung: '72101100', loiMoDau: 'Thép cuộn cán phẳng không hợp kim' },
    moDau: 'Thép cuộn cán phẳng không hợp kim',
    rLap: { thuTuDoc: ['7210', '7212', '7208'], truongHop: [{ ma4: '7210' }], nhomDaThay: [], nhomConLai: [], nhomTheoHoSo: [], nhomTheoVe: [], biBac: [] },
    soCa: {
      ghepChuoi: { docDau: ['7210', '7212', '7208'], chang: 'BAC_4' },
      duKien: [{ khoa: 'truc:PHU_MA', giaTri: 'CHUA_PHU_MA', hopLe: true, bangChung: { loai: 'TIEN_TRI' } }],
      ungVien: {
        biLoai: [{ ma: '7210', bac: 4, duKien: ['truc:PHU_MA'], canCuCau: [{ nguon: 'bieu:7210' }] }],
      },
    },
    loiRaCuoi: { loai: 'CO_DIEU_KIEN', dapAnDieuKien: [{ ma: '7208' }] },
    cauHoiTrongCa: cauHoiGia,
    boKenh: ['K_TIEN_LE'],
  });
  await phanLoaiCaCoDieuKienLotGhepChuoi(tkDonVi, {
    ca: { id: 'test-o5-bibac', maDung: '60053990', loiMoDau: 'Vải dệt thoi tổng hợp nhuộm màu' },
    moDau: 'Vải dệt thoi tổng hợp nhuộm màu',
    rLap: { thuTuDoc: ['5407'], truongHop: [], nhomDaThay: [], nhomConLai: [], nhomTheoHoSo: [], nhomTheoVe: [], biBac: [{ ma4: '6005', lyDo: 'TRAI_TRUC:KIEU_DET', tu: 'HO_SO' }] },
    soCa: { ghepChuoi: { docDau: ['5407'], chang: 'BAC_4' }, duKien: [], ungVien: { biLoai: [] } },
    loiRaCuoi: { loai: 'CO_DIEU_KIEN', dapAnDieuKien: [{ ma: '5407' }] },
    cauHoiTrongCa: new Map(),
    boKenh: ['K_TIEN_LE'],
  });
  const chotDonVi = chotThongKeGhepChuoi(tkDonVi);
  assert.equal(chotDonVi.namO.biLoaiTrongCuaSo.soCa, 1);
  assert.equal(chotDonVi.namO.biLoaiTrongCuaSo.top20CauLoaiNham[0].khoaCau, 'truc:PHU_MA');
  assert.equal(chotDonVi.namO.biLoaiTrongCuaSo.top20CauLoaiNham[0].nguonCau, 'SOI_TRUC');
  assert.equal(chotDonVi.namO.biLoaiTrongCuaSo.mau20CaDau[0].chiTiet.luaChonTienTri, 'CHUA_PHU_MA');
  assert.equal(chotDonVi.namO.khac.soCa, 1);
  assert.equal(chotDonVi.namO.khac.mau20CaDau[0].chiTiet.lyDoKhac, 'BI_BAC_O_BUOC_0');
});

await test('11. Theo doi S8 de tra loi hon CAY_BIEU (#3054 sau #3061): tach nhanh dung nut, bao toan luong mac dinh va bat bien tren buoc=60', async () => {
  assert.equal(laCauChonCayBieu({ khoa: 'chon_duoi_bieu_8414' }), true);
  assert.equal(laCauChonCayBieu({ khoa: 'bieu:841459' }), true);
  assert.equal(laCauChonCayBieu({ khoa: 'x', nguon: 'CAY_BIEU' }), true);
  assert.equal(laCauChonCayBieu({ khoa: 'ranhGioiPn6:190531:chuaCaCao', nguon: 'RANH_GIOI_PN6' }), false);
  assert.equal(laCauChonCayBieu({ khoa: 'chon_duoi_bac4' }), false);

  const cauTrongMotNhanh = {
    khoa: 'ranhGioiPn6:190531:chuaCaCao',
    ungVienPhanBiet: ['19053110', '19053120'],
    luaChon: [
      { value: 'CO', giu: ['19053110'] },
      { value: 'KHONG', giu: ['19053120'] },
    ],
  };
  assert.equal(
    cauTachNhanhTaiNut(cauTrongMotNhanh, ['19053110', '19053120', '19053210', '19053220'], ['190531', '190532']),
    false,
    'cau chi tach ben trong 190531 khong duoc tinh la tach duoc nut 19053',
  );
  assert.equal(
    cauTachNhanhTaiNut(cauTrongMotNhanh, ['19053110', '19053120'], ['19053110', '19053120']),
    true,
    'cau tach truc tiep con cua 190531 phai tra true',
  );

  const optsMacDinh = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60', '--cho-nhom-dung']);
  assert.equal('json' in optsMacDinh, false);
  const optsJson = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60', '--cho-nhom-dung', '--json']);
  assert.equal(optsJson.json, true);

  const kqKhongS8 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true });
  assert.equal('thongKeCauS8' in kqKhongS8.soLieu, false);
  assert.deepEqual(
    [kqKhongS8.soLieu.chotSai, kqKhongS8.soLieu.treo, kqKhongS8.soLieu.cauThamChieu, kqKhongS8.soLieu.duKienKhongBangChung],
    [0, 0, 0, 0],
  );

  const tt1 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true, cauS8: true });
  const tt2 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true, cauS8: true });
  const chuan = (o) => JSON.stringify({ ...o, soLieu: { ...o.soLieu, ms: 0 } });
  assert.equal(chuan(tt1), chuan(tt2), 'theo doi CAY_BIEU S8 phai tat dinh 100 phan tram');

  if (tt1.soLieu.thongKeCauS8.tong.soCaDungHetCau === 0) {
    assert.equal(tt1.soLieu.chotDung, kqKhongS8.soLieu.chotDung);
    assert.equal(tt1.soLieu.coDieuKienChua, kqKhongS8.soLieu.coDieuKienChua);
    assert.equal(tt1.soLieu.chuyenGia, kqKhongS8.soLieu.chuyenGia);
  }

  const tk = tt1.soLieu.thongKeCauS8;
  const cb = tk.cayBieu;
  assert.ok(cb && tk.soNutCayBieuCoCauS8DeHon > 0, 'phai co it nhat 1 nut CAY_BIEU co cau S8 de hon tren buoc=60');
  assert.equal(tk.soNutCayBieu, cb.soNutCayBieu);
  assert.equal(tk.soNutCayBieuCoCauS8DeHon, cb.soNutCayBieuCoCauS8DeHon);
  assert.equal(tk.soCaGapCayBieu, cb.soCaGapCayBieu);
  assert.equal(tk.soCaCayBieuCoCauS8DeHon, cb.soCaCayBieuCoCauS8DeHon);
  assert.equal(cb.bac4.soNutGap + cb.bac6.soNutGap, cb.tong.soNutGap);
  assert.equal(cb.cauBayTrongPhamVi + cb.cauBayNgoaiPhamVi, cb.cauBayS8);

  for (const ten of ['bac4', 'bac6', 'tong']) {
    const o = cb[ten];
    assert.equal(o.soNutCoCauS8DeHon + o.soNutKhongCoCauS8DeHon, o.soNutGap, `${ten}: tong nut CAY_BIEU phai khop`);
    assert.equal(o.soCaCoCauS8DeHon + o.soCaKhongCoCauS8DeHon, o.soCaGap, `${ten}: tong ca CAY_BIEU phai khop`);
    assert.ok(o.soNutCoCauS8TrongCayCon >= o.soNutCoCauS8DeHon);
  }
  const tongPb = Object.values(cb.phanBoLuotS8DeHonMoiCa).reduce((a, b) => a + b, 0);
  assert.equal(tongPb, cb.soCaGapCayBieu);

  const im = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.IM_LANG, buoc: 60, choNhomDung: true, cauS8: true });
  const cbIm = im.soLieu.thongKeCauS8.cayBieu;
  assert.equal(cbIm.maDungBiS8Loai, 0);
  assert.equal(cbIm.soCaGiuMaDung, cbIm.soCaGapCayBieu);
  assert.equal(cbIm.mauMatMaDungImLang.length, 0);
});

await test('12. Tuy chon --hoi-mo-buoc-0 va --hoi-mo-ngay-khi-khong-nghia (#3098): tat giu nguyen, bat giu bat bien', async () => {
  const optsA = phanTichThamSo(['--dieu-phoi=ghep-chuoi', '--nhan-dang-nhom', '--hoi-mo-buoc-0']);
  assert.equal(optsA.hoiMoBuoc0, true);
  assert.equal('hoiMoNgayKhiKhongNghia' in optsA, false);
  const optsB = phanTichThamSo(['--dieu-phoi=ghep-chuoi', '--nhan-dang-nhom', '--hoi-mo-buoc-0', '--hoi-mo-ngay-khi-khong-nghia']);
  assert.equal(optsB.hoiMoBuoc0, true);
  assert.equal(optsB.hoiMoNgayKhiKhongNghia, true);

  const tat = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, dieuPhoi: 'ghep-chuoi', nhanDangNhom: true });
  assert.equal('hoiMoBuoc0' in tat.soLieu, false, 'tat --hoi-mo-buoc-0 khong duoc gan khoi hoiMoBuoc0');

  const bat = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, dieuPhoi: 'ghep-chuoi', nhanDangNhom: true, hoiMoBuoc0: true });
  const sl = bat.soLieu;
  assert.deepEqual([sl.chotSai, sl.treo, sl.cauThamChieu, sl.duKienKhongBangChung, sl.nhanDangNhom.motMaSai], [0, 0, 0, 0, 0]);
  assert.equal(sl.hoiMoBuoc0.phuongAn, 'a_sau_nhan_dang_dau');
  assert.ok(sl.hoiMoBuoc0.soCauMoDaHoi > 0 && sl.hoiMoBuoc0.soCaTraLoiMoCoNghia > 0);
  const o = sl.thongKeGhepChuoi.namO;
  assert.equal(o.moDauKhongNghia.soCa + o.ngoaiDanhSachPheu.soCa + o.ngoaiCuaSo.soCa + o.biLoaiTrongCuaSo.soCa + o.khac.soCa, sl.coDieuKienLot);
  const tongPbLuot = Object.values(sl.hoiMoBuoc0.phanBoLuotHoi).reduce((a, b) => a + b, 0);
  assert.equal(tongPbLuot, sl.soCa);
});

await test('13. Tuy chon --gop-bac-cay=<N> (#3103): tat giu nguyen dau ra, bat do du so luot, lua chon va do dai nhan', async () => {
  const optsOff = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60']);
  assert.equal('gopBacCay' in optsOff, false);
  const optsOn = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60', '--gop-bac-cay=8']);
  assert.equal(optsOn.gopBacCay, 8);
  const optsAlias = phanTichThamSo(['--nguoi=TIEN_TRI', '--buoc=60', '--gop-bac=12']);
  assert.equal(optsAlias.gopBacCay, 12);

  const kqOff = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true });
  assert.equal('gopBacCay' in kqOff.soLieu, false, 'tat --gop-bac-cay khong duoc gan khoi gopBacCay');

  const kq8 = await chayDoHoiThoai({ bo: 'thu-sach-hai-phan', nguoi: NGUOI_GIA_LAP.TIEN_TRI, buoc: 60, choNhomDung: true, gopBacCay: 8 });
  const sl = kq8.soLieu;
  assert.deepEqual([sl.chotSai, sl.treo, sl.cauThamChieu, sl.duKienKhongBangChung], [0, 0, 0, 0]);
  const gb = sl.gopBacCay;
  assert.ok(gb && gb.tranN === 8);
  assert.equal(Object.values(gb.phanBoLuotHoi).reduce((a, b) => a + b, 0), sl.soCa);
  assert.ok(gb.soCauCayBieu > 0 && gb.soCauDaGopBac > 0, 'phai co cau cay bieu da gop bac tren buoc=60');
  assert.ok(gb.soLuaChonCauCayBieu.trungVi >= 2 && gb.soLuaChonCauCayBieu.lonNhat >= gb.soLuaChonCauCayBieu.trungVi);
  assert.ok(gb.doDaiNhanCauCayBieu.trungVi > 0 && gb.doDaiNhanCauCayBieu.lonNhat >= gb.doDaiNhanCauCayBieu.trungVi);
  assert.ok(gb.doDaiNhanCauCayBieu.vuot160 >= gb.doDaiNhanCauCayBieu.vuot320);
});

await test('14. chuyenKetQuaBoDiBacSangSoCa với tienLeLechThanhDieuKien (#3116 Việc B): mặc định tắt, bật chỉ chuyển khi đủ vết 8 + không giả định + không S4 chặn', () => {
  const s709 = JSON.parse(fs.readFileSync(path.join(GOC, 'docs/hop-dong/mau/s7-tang-hoi-thoai.json'), 'utf8')).mau.find((x) => x.id === 's7-09').dauVao.soCa;
  const sBase = { ...JSON.parse(JSON.stringify(s709)), trangThaiBoDiBac: undefined, tienLeLech: undefined, ungVien: { bac: 8, conSong: ['85395210', '85395290'], biLoai: [] }, bacDaChungMinh: 6 };
  const kqGoc = {
    trangThai: 'CHOT',
    daChot: false,
    maChot: '85395210',
    vet: s709.vet,
    giaDinh: [],
    ruiRoHaiQuan: { trangThaiKhuyenNghi: 'AN_TOAN' },
    doiChieuTienLe: {
      daDoiChieu: true,
      khop: false,
      reviewNeeded: true,
      tienLeKhac: [
        { ma: '85395290', soTb: '111/TB-TCHQ', tenHang: 'Bóng đèn LED đui cài' },
        { ma: '68109100', soTb: '222/TB-TCHQ', tenHang: 'Cấu kiện đúc sẵn mã cũ hết hiệu lực' },
      ],
    },
    hopDongKetQua: { status: 'REVIEW', review: { needed: true } },
  };

  // Mặc định tắt: giữ nguyên CHUA_DU_CAN_CU -> CHUYEN_GIA
  const tat = chuyenKetQuaBoDiBacSangSoCa(sBase, kqGoc);
  assert.equal(tat.trangThaiBoDiBac, 'CHUA_DU_CAN_CU');
  assert.deepEqual(quyetLoiRa(tat), { loai: 'CHUYEN_GIA', lyDo: 'CHUA_DU_CAN_CU' });

  // Bật tienLeLechThanhDieuKien: trả CO_DIEU_KIEN / TIEN_LE_LECH_MA nhiều dòng và chuẩn mã cũ 68109100 -> 68109110 (chuanMaSong)
  const bat = chuyenKetQuaBoDiBacSangSoCa(sBase, kqGoc, { tienLeLechThanhDieuKien: true });
  assert.equal(bat.trangThaiBoDiBac, 'TIEN_LE_LECH_MA');
  assert.equal(bat.bacDaChungMinh, 6);
  const lr = quyetLoiRa(bat);
  assert.equal(lr.loai, 'CO_DIEU_KIEN');
  assert.equal(lr.lyDo, 'TIEN_LE_LECH_MA');
  assert.deepEqual(lr.dapAnDieuKien.map((n) => n.ma), ['85395210', '85395290', '68109110']);
  assert.equal(lr.dapAnDieuKien[2].maGoc, '68109100');
  assert.equal(lr.dapAnDieuKien[2].soTb, '222/TB-TCHQ');

  // Kể cả khi khách đã chọn nhóm 8539, haChotKhiKhachNhanDang không được ghi đè CO_DIEU_KIEN / TIEN_LE_LECH_MA thành một mã
  const { haChotKhiKhachNhanDang } = require('../lib/tri-thuc/ghep-chuoi');
  const kqSauG11 = haChotKhiKhachNhanDang({ soCa: bat, loiRa: lr }, { nhanDangNhom: true, xacNhanMotNhom: true });
  assert.equal(kqSauG11.loiRa.loai, 'CO_DIEU_KIEN');
  assert.equal(kqSauG11.loiRa.lyDo, 'TIEN_LE_LECH_MA');
  assert.equal(kqSauG11.loiRa.dapAnDieuKien.length, 3);

  // Có giả định hoặc S4 chặn hoặc chỉ có tiền lệ trùng mã luật -> không hạ sang TIEN_LE_LECH_MA
  const coGiaDinh = chuyenKetQuaBoDiBacSangSoCa(sBase, { ...kqGoc, giaDinh: [{ khoa: 'k', giaTri: 'v' }] }, { tienLeLechThanhDieuKien: true });
  assert.equal(coGiaDinh.trangThaiBoDiBac, 'CHUA_DU_CAN_CU');
  const coRuiRo = chuyenKetQuaBoDiBacSangSoCa(sBase, { ...kqGoc, ruiRoHaiQuan: { trangThaiKhuyenNghi: 'CAN_SOAT_LAI_KHONG_TU_CHOT' } }, { tienLeLechThanhDieuKien: true });
  assert.equal(coRuiRo.trangThaiBoDiBac, 'CHUA_DU_CAN_CU');
  const chiTrungMaLuat = chuyenKetQuaBoDiBacSangSoCa(sBase, { ...kqGoc, doiChieuTienLe: { reviewNeeded: true, tienLeKhac: [{ ma: '85395210', soTb: '333/TB-TCHQ', tenHang: 'Trùng nhánh luật' }] } }, { tienLeLechThanhDieuKien: true });
  assert.equal(chiTrungMaLuat.trangThaiBoDiBac, 'CHUA_DU_CAN_CU');
});

await test('15. Thước đo --tien-le-lech-thanh-dieu-kien (#3116 Việc B): mặc định tắt giữ nguyên, bật giữ 4 số = 0 và không tăng motMaSai', async () => {
  assert.equal('tienLeLechThanhDieuKien' in phanTichThamSo(['--nguoi=TIEN_TRI']), false);
  assert.equal(phanTichThamSo(['--tien-le-lech-thanh-dieu-kien']).tienLeLechThanhDieuKien, true);

  const chung = {
    bo: 'thu-sach-hai-phan',
    nguoi: NGUOI_GIA_LAP.TIEN_TRI,
    buoc: 100,
    dieuPhoi: 'ghep-chuoi',
    nhanDangNhom: true,
    boMaCu: true,
    hoiMoBuoc0: true,
    gopBacCay: 12,
    mienLuotHoiMo: true,
  };
  const tat = await chayDoHoiThoai(chung);
  assert.equal('tienLeLechMa' in tat.soLieu, false, 'mặc định tắt không được gắn khối tienLeLechMa');

  const bat = await chayDoHoiThoai({ ...chung, tienLeLechThanhDieuKien: true });
  const sl = bat.soLieu;
  assert.equal(bat.dat, true);
  assert.deepEqual([sl.chotSai, sl.treo, sl.cauThamChieu, sl.duKienKhongBangChung, sl.nhanDangNhom.motMaSai], [0, 0, 0, 0, 0]);
  assert.ok(sl.tienLeLechMa && sl.tienLeLechMa.tong >= 0);
  assert.equal(sl.tienLeLechMa.coMaDung + sl.tienLeLechMa.khongCoMaDung, sl.tienLeLechMa.tong);
  assert.ok(sl.chuyenGia <= tat.soLieu.chuyenGia);
});

await test('16. Việc D2 & Việc A: traLoiTienTri chọn KHONG_MUC_NAO_DUNG khi mã đúng lệch nút; --loi-thoat-cay-bieu và --tran-luot-rieng=2:3 an toàn', async () => {
  const cauCoThoat = [{
    khoa: 'chon_duoi_bieu_8504',
    loaiCau: 'DU_KIEN',
    noiDung: 'Nhánh dưới 8504?',
    luaChon: [
      { value: 'bieu:850410', labelVi: 'Chấn lưu', giu: ['850410'] },
      { value: 'bieu:850421', labelVi: 'Biến thế điện môi lỏng', giu: ['850421'] },
      { value: 'KHONG_MUC_NAO_DUNG', labelVi: 'Không mục nào đúng với hàng của tôi', phuDinhNhanh: true, giu: [] },
    ],
  }];
  // Mã đúng nằm ở nhóm khác (73072990) -> chọn KHONG_MUC_NAO_DUNG, không tính cauBay.
  const kqLech = traLoiTienTri(cauCoThoat, { maDung: '73072990' });
  assert.deepEqual(kqLech.cauBay, []);
  assert.equal(kqLech.duKien[0].giaTri, 'KHONG_MUC_NAO_DUNG');
  // Mã đúng nằm dưới đúng nút 8504 -> chọn đúng nhánh 850410.
  const kqCung = traLoiTienTri(cauCoThoat, { maDung: '85041090' });
  assert.deepEqual(kqCung.cauBay, []);
  assert.equal(kqCung.duKien[0].giaTri, 'bieu:850410');

  assert.deepEqual(phanTichTranLuotRieng('2:3'), { dau: 2, cay: 3 });
  assert.throws(() => phanTichTranLuotRieng('2'));
  assert.equal(phanTichThamSo(['--dieu-phoi=ghep-chuoi', '--nhan-dang-nhom', '--loi-thoat-cay-bieu']).loiThoatCayBieu, true);

  const chung = {
    bo: 'thu-sach-hai-phan',
    nguoi: 'DOI_KHANG',
    buoc: 10,
    dieuPhoi: 'ghep-chuoi',
    nhanDangNhom: true,
    xacNhanMotNhom: true,
    boMaCu: true,
    hoiMoBuoc0: true,
    gopBacCay: 12,
    mienLuotHoiMo: true,
  };
  const d2 = await chayDoHoiThoai({ ...chung, loiThoatCayBieu: true });
  assert.equal(d2.dat, true);
  assert.equal(d2.soLieu.chotSai, 0);
  assert.ok(d2.soLieu.nhanDangNhom.khachThoatCayBieu > 0, 'phải có ít nhất 1 ca DOI_KHANG dùng lối thoát cây biểu');

  const d1 = await chayDoHoiThoai({ ...chung, tranLuotRieng: '2:3' });
  assert.equal(d1.dat, true);
  assert.equal(d1.soLieu.chotSai, 0);
  assert.deepEqual(d1.soLieu.thongKeLuotThucHoi.tranLuotRieng, { dau: 2, cay: 3 });
});

console.log(`test-noi-hoi-thoai: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
