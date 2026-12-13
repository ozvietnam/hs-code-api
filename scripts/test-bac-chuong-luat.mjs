import './test-isolate-data.mjs';
// scripts/test-bac-chuong-luat.mjs — Cổng của bộ soi luật Chương 2 số (lib/tri-thuc/bac-chuong-luat.js, #2995/#2996).
// Tất định, 0 LLM, không mạng, không đọc dữ liệu riêng tư, không dùng ký tự phần trăm ASCII.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const B = require('../lib/tri-thuc/bac-chuong-luat');
const { chu } = require('../lib/tri-thuc/ghim-toa-do');
const { lapCacTruongHop, TRAN_KICH_THUOC } = require('../lib/tri-thuc/cac-truong-hop');

let passed = 0;
let failed = 0;
async function test(ten, fn) {
  try { await fn(); passed += 1; console.log(`PASS ${ten}`); } catch (e) { failed += 1; console.log(`FAIL ${ten} — ${String((e && e.message) || e).slice(0, 400)}`); }
}

const cm = B.chiMucLuatChuong();

await test('1. Chỉ mục thật: nạp được cạnh :cg: LOAI_SANG cấp Phần/Chương và định nghĩa pháp lý từ doc-mot-lan; mặc định không kéo Chương 98', () => {
  assert.ok(cm.loaiSangTheoChuong.size >= 85, `chỉ có ${cm.loaiSangTheoChuong.size} chương`);
  assert.ok(cm.dinhNghiaTheoChuong.size >= 60, `chỉ có ${cm.dinhNghiaTheoChuong.size} chương có định nghĩa`);
  assert.ok(!cm.loaiSangTheoChuong.has('77'));
  const r98 = B.soiLuatChuong({
    moTa: 'Côn trùng không còn sống, ăn được',
    banChat: { tenChinh: 'côn trùng không còn sống', laBoPhan: false },
    chuongGiu: [{ ma2: '98' }],
    luoiNhom: [],
    choPhepChuong98: false,
  });
  assert.deepEqual(r98.chuongThem, []);
  assert.deepEqual(r98.nhomThem, []);
});

await test('2. Kéo đích LOAI_SANG cấp Phần/Chương vào lưới giữ khi khớp điều kiện; ca ngược phủ định thì không kéo', () => {
  const r = B.soiLuatChuong({
    moTa: 'Tấm plastic đã in hoa văn, ký tự trang trí làm tranh ảnh quảng cáo',
    banChat: { tenChinh: 'tấm plastic đã in hoa văn', laBoPhan: false },
    chuongGiu: [{ ma2: '39' }],
    luoiNhom: ['3920'],
    thuTuDoc: ['3920'],
  });
  assert.ok(r.chuongThem.some((c) => c.ma2 === '49' && c.cau === 'phan:VII:cg:2'), JSON.stringify(r.chuongThem));
  assert.equal(r.chuongBiBac.length, 0, '39 đang có 3920 trong lưới và mệnh đề có ngoại lệ nên không bác Chương 39');
  const nguoc = B.soiLuatChuong({
    moTa: 'Tấm plastic không in hoa văn, chưa trang trí',
    banChat: { tenChinh: 'tấm plastic', laBoPhan: false },
    chuongGiu: [{ ma2: '39' }],
    luoiNhom: ['3920'],
  });
  assert.ok(!nguoc.chuongThem.some((c) => c.ma2 === '49'), 'ca ngược phủ định "không in hoa văn" không được kéo Chương 49');
});

await test('3. Bác chương vô điều kiện khi tên chính khớp trực tiếp, đích đã có và chương không còn nhóm trong lưới; ca ngược có ngoại lệ hoặc còn nhóm thì KHÔNG bác', () => {
  const bac = B.soiLuatChuong({
    moTa: 'Côn trùng không còn sống, ăn được đóng gói',
    banChat: { tenChinh: 'côn trùng không còn sống, ăn được', laBoPhan: false },
    chuongGiu: [{ ma2: '02' }, { ma2: '04' }],
    luoiNhom: ['0410'],
    thuTuDoc: ['0410', '0210'],
  });
  assert.ok(bac.chuongBiBac.some((c) => c.ma2 === '02' && c.lyDo === 'LOAI_TRU_CHU_GIAI' && c.cau === 'chuong:02:cg:1:b'), JSON.stringify(bac.chuongBiBac));

  const conNhom = B.soiLuatChuong({
    moTa: 'Côn trùng không còn sống, ăn được đóng gói',
    banChat: { tenChinh: 'côn trùng không còn sống, ăn được', laBoPhan: false },
    chuongGiu: [{ ma2: '02' }, { ma2: '04' }],
    luoiNhom: ['0410', '0210'],
  });
  assert.deepEqual(conNhom.chuongBiBac, [], 'ca ngược: chương còn nhóm trong lưới không bao giờ bị bác');

  const boPhan = B.soiLuatChuong({
    moTa: 'Côn trùng không còn sống, ăn được dùng làm thức ăn cho máy',
    banChat: { tenChinh: 'côn trùng không còn sống, ăn được', laBoPhan: true },
    chuongGiu: [{ ma2: '02' }, { ma2: '04' }],
    luoiNhom: ['0410'],
  });
  assert.deepEqual(boPhan.chuongBiBac, [], 'ca ngược: hàng nói là bộ phận không bác theo mệnh đề chương');
});

await test('4. Cảnh báo điều kiện và định nghĩa pháp lý cấp chương có toạ độ nguyên văn, không dùng khoá questionVi', () => {
  const r = B.soiLuatChuong({
    moTa: 'Tấm plastic đã in hoa văn, ký tự trang trí làm tranh ảnh quảng cáo',
    banChat: { tenChinh: 'tấm plastic đã in hoa văn', laBoPhan: false },
    chuongGiu: [{ ma2: '39' }],
    luoiNhom: ['3920'],
    thuTuDoc: ['3920'],
  });
  assert.ok(r.canhBaoChuong.some((c) => c.loai === 'LOAI_TRU_CO_DIEU_KIEN' && c.cau === 'phan:VII:cg:2'));
  assert.ok(r.canhBaoChuong.some((c) => c.loai === 'DINH_NGHIA_PHAP_LY' && c.chuong === '39' && c.thuatNgu === 'plastic'));
  for (const cb of r.canhBaoChuong) {
    assert.equal(Object.hasOwn(cb, 'questionVi'), false, 'không dùng khoá questionVi (tuân thủ L2)');
    assert.ok(cb.cau && cb.cauHoi && cb.trich);
    const goc = chu(cb.cau) || chu(cb.cau.split('#')[0]);
    if (goc) assert.ok(goc.includes(cb.trich.slice(0, 40)), `trích "${cb.trich}" phải khớp nguyên văn tại ${cb.cau}`);
  }
});

await test('5. Chống treo máy ReDoS: 40.000 từ lặp soi dưới 2 giây (luật 9 quy tắc 6b)', () => {
  for (const tu of ['plastic đã in hoa văn ', 'côn trùng ăn được ', 'thép không hợp kim ', 'a, b; ']) {
    const chuoi = tu.repeat(40000);
    const t0 = Date.now();
    B.soiLuatChuong({
      moTa: chuoi,
      banChat: { tenChinh: 'plastic', laBoPhan: false },
      chuongGiu: [{ ma2: '39' }, { ma2: '72' }],
      luoiNhom: ['3920', '7208'],
      thuTuDoc: ['3920', '7208'],
    });
    B.rutCumDoiTuong(chuoi);
    const ms = Date.now() - t0;
    assert.ok(ms < 2000, `"${tu.trim()}" mất ${ms} ms`);
  }
});

await test('6. Tích hợp lapCacTruongHop: tất định, có canhBaoChuong, gói không vượt trần 8 KB, không có questionVi', async () => {
  const moTa = 'Tấm plastic đã in hoa văn, ký tự trang trí làm tranh ảnh quảng cáo';
  const r1 = await lapCacTruongHop(moTa);
  const r2 = await lapCacTruongHop(moTa);
  assert.equal(JSON.stringify(r1), JSON.stringify(r2), 'phải tất định hoàn toàn');
  assert.ok(r1.kichThuoc <= TRAN_KICH_THUOC, `gói ${r1.kichThuoc} byte vượt trần`);
  assert.ok(Array.isArray(r1.canhBaoChuong));
  assert.equal(r1.thongKe.soCanhBaoChuong, r1.canhBaoChuong.length);
  for (const cb of r1.canhBaoChuong) assert.equal(Object.hasOwn(cb, 'questionVi'), false);
});

console.log(`test-bac-chuong-luat: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
