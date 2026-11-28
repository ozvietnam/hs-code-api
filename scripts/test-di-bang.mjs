#!/usr/bin/env node
// scripts/test-di-bang.mjs — 21 ca kiểm thử tất định offline cho máy đi bảng M-83 V1.0.
// Không gọi mạng, không gọi LLM thật, chạy < 5 giây.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  REPO_ROOT,
  napDuLieuDiBang,
  chonUngVien4So,
  diBangMotCa,
} from './di-bang/di-bang.mjs';
import {
  taiBoDeVang,
  taiBoDeKhachThat,
  lamSachMoTaKhongMaHs,
} from './di-bang/bo-de.mjs';
import {
  chamCaVang,
  phanLoaiGocSai,
  dungBaoCaoV10,
} from './di-bang/chay-do-v1-0.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const duLieu = napDuLieuDiBang();

let passed = 0;
let failed = 0;

async function runCase(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${name}: ${err?.message || err}`);
  }
}

/** Tạo mock traLoiFn theo danh sách câu hỏi gốc của các dkId muốn trả CO / KHONG_RO (còn lại KHONG). */
function taoMockTheoDkId(duLieuRef, { coIds = [], khongRoIds = [] } = {}) {
  const coCau = new Set(coIds.map((id) => duLieuRef.dkTheoId.get(id)?.cauHoi).filter(Boolean));
  const krCau = new Set(khongRoIds.map((id) => duLieuRef.dkTheoId.get(id)?.cauHoi).filter(Boolean));
  return async (_moTa, dsCauHoi) => {
    const traLoi = {};
    for (const q of dsCauHoi) {
      if (coCau.has(q.cauHoi)) traLoi[q.ma] = 'CO';
      else if (krCau.has(q.cauHoi)) traLoi[q.ma] = 'KHONG_RO';
      else traLoi[q.ma] = 'KHONG';
    }
    return { traLoi, actualModel: 'mock-offline' };
  };
}

/** Tạo duLieu tổng hợp tối giản cho các test giải chồng / không nhảy cóc. */
function taoDuLieuBangTongHop({ anhEm, giaiChong = [], dks = [] }) {
  const dkTheoId = new Map();
  const dkTheoNut = new Map();
  for (const d of dks) {
    dkTheoId.set(d.id, d);
    if (!dkTheoNut.has(d.nut)) dkTheoNut.set(d.nut, []);
    dkTheoNut.get(d.nut).push(d);
  }
  const bang = {
    khuon: 'bang-anh-em@1',
    cha: 'bieu:9901',
    chuong: '99',
    chuoiCha: [],
    anhEm,
    giaiChong,
    co: [],
  };
  const bangTheoCha = new Map([['bieu:9901', bang]]);
  const cay = {
    theoId: new Map([
      ['bieu:9901', { id: 'bieu:9901', ten: 'Nhóm thử nghiệm 99.01' }],
      ...anhEm.map((a) => [a.nut, { id: a.nut, ten: a.ten || a.nut }]),
    ]),
    con: new Map([['bieu:9901', anhEm.map((a) => a.nut)]]),
    cha: new Map(anhEm.map((a) => [a.nut, 'bieu:9901'])),
  };
  return {
    gocRepo: REPO_ROOT,
    chuongs: ['99'],
    bangTheoCha,
    dkTheoId,
    dkTheoNut,
    giaiChongTheoNut: new Map([['bieu:9901', giaiChong]]),
    nguongTheoId: new Map(),
    nhom4CoTrongKho: new Set(['9901']),
    cay,
    bieuMeta: new Map(),
    tenNut: (id) => cay.theoId.get(id)?.ten || id,
  };
}

// 1. CLI di-bang.mjs --help
await runCase('cli-di-bang-help', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'di-bang.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(out, /--mo-ta/);
  assert.match(out, /--help/);
});

// 2. CLI chay-do-v1-0.mjs --help
await runCase('cli-chay-do-help', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-do-v1-0.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(out, /--bo-de/);
  assert.match(out, /--models/);
});

// 3. napDuLieuDiBang 4 chương
await runCase('nap-du-lieu-4-chuong', () => {
  assert.deepEqual(duLieu.chuongs, ['39', '40', '85', '94']);
  for (const nh of ['3926', '4016', '8516', '9405']) {
    assert.ok(duLieu.nhom4CoTrongKho.has(nh), `Thiếu nhóm ${nh}`);
    assert.ok(duLieu.bangTheoCha.has(`bieu:${nh}`), `Thiếu bảng anh em bieu:${nh}`);
    assert.ok((duLieu.dkTheoNut.get(`bieu:${nh}`) || []).length > 0, `Thiếu điều kiện cửa nhóm ${nh}`);
  }
});

// 4. chonUngVien4So qua tim-cgct
await runCase('chon-ung-vien-tim-cgct', () => {
  const r1 = chonUngVien4So('đèn chùm LED treo trần chiếu sáng', duLieu);
  assert.ok(r1.ungVienTrongKho.includes('9405'), `Không kéo trúng 9405: ${r1.ungVienTrongKho}`);
  const r2 = chonUngVien4So('bàn là hơi nước chạy điện gia đình', duLieu);
  assert.ok(r2.ungVienTrongKho.includes('8516'), `Không kéo trúng 8516: ${r2.ungVienTrongKho}`);
  const r3 = chonUngVien4So('loa điện động đơn đã lắp trong thùng loa', duLieu);
  assert.ok(r3.ungVienTrongKho.includes('8518'), `Không kéo trúng 8518: ${r3.ungVienTrongKho}`);
  const r4 = chonUngVien4So('giác hút chân không smc zp-905-08eu máy bơm hút chân không', duLieu);
  assert.ok(r4.ungVienNgoaiKho.length > 0, 'Phải ghi nhận ungVienNgoaiKho với hàng có ứng viên ngoài 4 chương');
});

// 5. Cửa nhóm loại trừ ngoài phạm vi (ve:0 phu:true = CO)
await runCase('cua-nhom-loai-ngoai-pham-vi', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const duong = dks3926.find((d) => !d.phu);
  const loaiTru = dks3926.find((d) => d.phu === true);
  assert.ok(duong && loaiTru, 'Cần có cả điều kiện dương và phủ định ở cửa bieu:3926');
  const kq = await diBangMotCa('hàng đồ chơi bằng nhựa', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: taoMockTheoDkId(duLieu, { coIds: [duong.id, loaiTru.id] }),
  });
  assert.equal(kq.ketQua, 'NGOAI_PHAM_VI');
  assert.equal(kq.lyDo, 'LOAI_CUA_NHOM');
});

// 6. Cửa nhóm 2 pha bỏ qua hỏi phu:true khi mọi vế dương đều KHONG
await runCase('cua-nhom-2-pha-bo-qua-loai-tru', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const soDuong = dks3926.filter((d) => !d.phu).length;
  let luot = 0;
  let tongCau = 0;
  const kq = await diBangMotCa('ghế gỗ tự nhiên không nhựa', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: async (_m, ds) => {
      luot += 1;
      tongCau += ds.length;
      const traLoi = {};
      for (const q of ds) traLoi[q.ma] = 'KHONG';
      return { traLoi, actualModel: 'mock-offline' };
    },
  });
  assert.equal(kq.ketQua, 'NGOAI_PHAM_VI');
  assert.equal(luot, 1, `Phải chỉ gọi 1 lượt Pha A, thực tế gọi ${luot}`);
  assert.equal(tongCau, soDuong, `Phải chỉ hỏi ${soDuong} câu dương, thực tế hỏi ${tongCau}`);
});

// 7. Đi trọn 4 -> 6 -> 8 ra đúng mã 8 số kèm canCu
await runCase('di-tron-4-6-8-co-can-cu', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const dks392620 = duLieu.dkTheoNut.get('bieu:392620') || [];
  const dks39262010 = duLieu.dkTheoNut.get('bieu:39262010') || [];
  const coIds = [
    dks3926.find((d) => !d.phu)?.id,
    ...dks392620.filter((d) => !d.phu).map((d) => d.id),
    ...dks39262010.filter((d) => !d.phu && (d.ve === 0 || d.ve === 1)).map((d) => d.id),
  ].filter(Boolean);
  const kq = await diBangMotCa('yếm trẻ em bằng nhựa silicon', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: taoMockTheoDkId(duLieu, { coIds }),
  });
  assert.equal(kq.ketQua, 'DUNG', `Kỳ vọng DUNG, thực tế ${kq.ketQua} (${kq.lyDo})`);
  assert.equal(kq.capDaChot, 8);
  assert.equal(kq.ma8So, '39262010');
  assert.ok(kq.canCu.length > 0 && kq.canCu.every((c) => c.nguon && c.trich));
});

// 8. Tự động đi qua nút con duy nhất (bieu:392610 -> bieu:39261000)
await runCase('tu-dong-qua-nut-con-duy-nhat', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const dks392610 = duLieu.dkTheoNut.get('bieu:392610') || [];
  const coIds = [
    dks3926.find((d) => !d.phu)?.id,
    ...dks392610.filter((d) => !d.phu).map((d) => d.id),
  ].filter(Boolean);
  const kq = await diBangMotCa('đồ dùng văn phòng bằng plastic', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: taoMockTheoDkId(duLieu, { coIds }),
  });
  assert.equal(kq.ketQua, 'DUNG');
  assert.equal(kq.ma8So, '39261000');
  assert.ok(kq.duongDi.includes('bieu:392610') && kq.duongDi.includes('bieu:39261000'));
});

// 9. Nhánh phần bù "Loại khác" lồng nhiều tầng (3926 -> 392690 -> ... -> 39269099)
await runCase('nhanh-phan-bu-loai-khac', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const coIds = [dks3926.find((d) => !d.phu)?.id].filter(Boolean);
  const kq = await diBangMotCa('móng tay giả bằng plastic', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: taoMockTheoDkId(duLieu, { coIds }),
  });
  assert.equal(kq.ketQua, 'DUNG');
  assert.equal(kq.ma8So, '39269099');
  assert.equal(kq.capDaChot, 8);
});

// 10. Dừng RE_NHANH ở bậc 4 kèm cauHoiCanHoi
await runCase('dung-re-nhanh-kem-cau-hoi', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const dks392610 = duLieu.dkTheoNut.get('bieu:392610') || [];
  const coIds = [dks3926.find((d) => !d.phu)?.id].filter(Boolean);
  const krIds = dks392610.filter((d) => !d.phu).map((d) => d.id);
  const kq = await diBangMotCa('bìa bọc bằng nhựa chưa rõ công dụng', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: taoMockTheoDkId(duLieu, { coIds, khongRoIds: krIds }),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'RE_NHANH');
  assert.equal(kq.capDaChot, 4);
  assert.equal(kq.maDaChot, '3926');
  assert.ok(kq.cauHoiCanHoi.length > 0);
});

// 11. Giải chồng GIAI_CHONG TRU chọn đúng nhánh thắng (nhánh B trừ nhánh A -> chọn A)
await runCase('giai-chong-tru-chon-nhanh-tren', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng A?', nguon: 'bieu:99011000#1', trich: 'Hàng A' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng B?', nguon: 'bieu:99012000#1', trich: 'Hàng B khác' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Hàng A', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: 'Là hàng A?' }] },
      { nut: 'bieu:99012000', ten: 'Hàng B khác', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: 'Là hàng B?' }] },
    ],
    giaiChong: [
      { id: 'gc:1', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99011000', 'bieu:99012000'], cach: 'TRU', nguon: 'bieu:99012000#1', trich: 'Hàng B khác' },
    ],
  });
  const kq = await diBangMotCa('món vừa A vừa B', {
    duLieu: dl,
    nhomChiDinh: '9901',
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'DUNG');
  assert.equal(kq.ma8So, '99011000');
});

// 12. Giải chồng CHUA_PHAN_DINH (QUY_TAC_3 / gir:3:b) PHẢI dừng CHONG_CAN_PHAN_XU, không đoán thang[0]
await runCase('giai-chong-chua-phan-dinh-phai-dung', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'GIA_TRI', truc: 'vl', daTri: true, tap: ['thủy tinh'], cauHoi: 'Bằng thủy tinh?', nguon: 'bieu:99011000#1', trich: 'Bằng thủy tinh' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'GIA_TRI', truc: 'vl', daTri: true, tap: ['nhựa'], cauHoi: 'Bằng nhựa?', nguon: 'bieu:99012000#1', trich: 'Bằng nhựa' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Bằng thủy tinh', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'GIA_TRI', truc: 'vl', daTri: true, tap: ['thủy tinh'] }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: 'Bằng thủy tinh?' }] },
      { nut: 'bieu:99012000', ten: 'Bằng nhựa', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'GIA_TRI', truc: 'vl', daTri: true, tap: ['nhựa'] }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: 'Bằng nhựa?' }] },
    ],
    giaiChong: [
      { id: 'gc:qt3b', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99011000', 'bieu:99012000'], cach: 'QUY_TAC_3', nguon: 'gir:3:b#1', trich: 'vật liệu tạo nên đặc tính cơ bản' },
    ],
  });
  const kq = await diBangMotCa('chao đèn kết hợp thủy tinh và nhựa', {
    duLieu: dl,
    nhomChiDinh: '9901',
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
  assert.ok(kq.ungVienConLai.includes('bieu:99011000') && kq.ungVienConLai.includes('bieu:99012000'));
});

// 12b. Giải chồng TRU không thuộc riêng A/B (nguon ở cấp chương) PHẢI dừng CHONG_CAN_PHAN_XU, không đoán thang[0]
await runCase('giai-chong-tru-khong-chu-nguon-phai-dung', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng A?', nguon: 'bieu:99011000#1', trich: 'Hàng A' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng B?', nguon: 'bieu:99012000#1', trich: 'Hàng B' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Hàng A', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: 'Là hàng A?' }] },
      { nut: 'bieu:99012000', ten: 'Hàng B', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: 'Là hàng B?' }] },
    ],
    giaiChong: [
      { id: 'gc:tru-chung', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99011000', 'bieu:99012000'], cach: 'TRU', nguon: 'chuong:99:cg:1#1', trich: 'Chú giải chương chung' },
    ],
  });
  const kq = await diBangMotCa('món vừa A vừa B', {
    duLieu: dl,
    nhomChiDinh: '9901',
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
});

// 12c. Giải chồng có cả gir:3:b và gir:3:c PHẢI dừng CHONG_CAN_PHAN_XU, không được ép theo gir:3:c
await runCase('giai-chong-gir3b-kem-gir3c-phai-dung', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng A?', nguon: 'bieu:99011000#1', trich: 'Hàng A' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng B?', nguon: 'bieu:99012000#1', trich: 'Hàng B' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Hàng A', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: 'Là hàng A?' }] },
      { nut: 'bieu:99012000', ten: 'Hàng B', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: 'Là hàng B?' }] },
    ],
    giaiChong: [
      { id: 'gc:qt3b', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99011000', 'bieu:99012000'], cach: 'QUY_TAC_3', nguon: 'gir:3:b#1', trich: 'đặc tính cơ bản' },
      { id: 'gc:qt3c', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99011000', 'bieu:99012000'], cach: 'QUY_TAC_3', nguon: 'gir:3:c#1', trich: 'xếp vào nhóm cuối cùng theo thứ tự đánh số' },
    ],
  });
  const kq = await diBangMotCa('món vừa A vừa B', {
    duLieu: dl,
    nhomChiDinh: '9901',
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
});

// 12d. Vòng tròn thắng-thua GIAI_CHONG (A thua B, B thua C, C thua A -> thang.length === 0) PHẢI dừng CHONG_CAN_PHAN_XU, không đoán conLai[0]
await runCase('giai-chong-vong-tron-thang-thua-phai-dung', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng A?', nguon: 'bieu:99011000#1', trich: 'Hàng A' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng B?', nguon: 'bieu:99012000#1', trich: 'Hàng B' },
    { id: 'hs:bieu:99013000:1', nut: 'bieu:99013000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là hàng C?', nguon: 'bieu:99013000#1', trich: 'Hàng C' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Hàng A', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: 'Là hàng A?' }] },
      { nut: 'bieu:99012000', ten: 'Hàng B', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: 'Là hàng B?' }] },
      { nut: 'bieu:99013000', ten: 'Hàng C', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99013000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99013000:1', cauHoi: 'Là hàng C?' }] },
    ],
    giaiChong: [
      { id: 'gc:ab', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99011000', 'bieu:99012000'], cach: 'TRU', nguon: 'bieu:99011000#1', trich: 'A trừ B' },
      { id: 'gc:bc', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99012000', 'bieu:99013000'], cach: 'TRU', nguon: 'bieu:99012000#1', trich: 'B trừ C' },
      { id: 'gc:ca', nut: 'bieu:9901', loai: 'GIAI_CHONG', cap: ['bieu:99013000', 'bieu:99011000'], cach: 'TRU', nguon: 'bieu:99013000#1', trich: 'C trừ A' },
    ],
  });
  const kq = await diBangMotCa('món vừa A, B và C', {
    duLieu: dl,
    nhomChiDinh: '9901',
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
});

// 13. Không nhảy cóc qua anh em đang KHONG_RO trên trục daTri:true
await runCase('khong-nhay-coc-qua-anh-em-chua-ro', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'GIA_TRI', truc: 'cd', daTri: true, tap: ['gia dụng'], cauHoi: 'Dùng gia dụng?', nguon: 'bieu:99011000#1', trich: 'Gia dụng' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'GIA_TRI', truc: 'cd', daTri: true, tap: ['y tế'], cauHoi: 'Dùng y tế?', nguon: 'bieu:99012000#1', trich: 'Y tế' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Gia dụng', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'GIA_TRI', truc: 'cd', daTri: true, tap: ['gia dụng'] }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: 'Dùng gia dụng?' }] },
      { nut: 'bieu:99012000', ten: 'Y tế', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'GIA_TRI', truc: 'cd', daTri: true, tap: ['y tế'] }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: 'Dùng y tế?' }] },
    ],
  });
  const kq = await diBangMotCa('thiết bị gia dụng chưa rõ có dùng y tế không', {
    duLieu: dl,
    nhomChiDinh: '9901',
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, q.cauHoi.includes('gia dụng') ? 'CO' : 'KHONG_RO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'RE_NHANH');
  assert.equal(kq.ma8So, null);
});

// 14. Payload gửi vào traLoiFn tuyệt đối KHÔNG chứa hs:bieu: hay mã nút
await runCase('an-ma-hs-trong-cau-hoi', async () => {
  const sentPayloads = [];
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const coIds = [dks3926.find((d) => !d.phu)?.id].filter(Boolean);
  const baseMock = taoMockTheoDkId(duLieu, { coIds });
  await diBangMotCa('món hàng bằng nhựa', {
    duLieu,
    nhomChiDinh: '3926',
    traLoiFn: async (moTa, dsCauHoi) => {
      sentPayloads.push(dsCauHoi);
      return baseMock(moTa, dsCauHoi);
    },
  });
  assert.ok(sentPayloads.length > 0);
  for (const batch of sentPayloads) {
    for (const q of batch) {
      assert.match(q.ma, /^Q\d+$/);
      assert.ok(!/hs:bieu:|bieu:\d{4}/i.test(JSON.stringify(q)), `Rò id kỹ thuật vào câu hỏi: ${JSON.stringify(q)}`);
    }
  }
});

// 15. taiBoDeVang: đúng 181 ca (37+38+65+41), sạch mã HS trong moTa, đủ 3 loại
await runCase('bo-de-vang-181-ca-sach-ma', () => {
  const ds = taiBoDeVang();
  assert.equal(ds.length, 181, `Phải đúng 181 ca vàng, thực tế ${ds.length}`);
  const dem = ds.reduce((m, c) => { m[c.nhomVang] = (m[c.nhomVang] || 0) + 1; return m; }, {});
  assert.deepEqual(dem, { '3926': 37, '4016': 38, '8516': 65, '9405': 41 });
  const loaiSet = new Set(ds.map((c) => c.kyVongLoai));
  assert.ok(loaiSet.has('VE_DONG') && loaiSet.has('RE_NHANH') && loaiSet.has('NGOAI_PHAM_VI'));

  const reRoMa = /\b(?:3926|4016|8516|9405)\b|\b\d{2}\.\d{2}\b|\bchương\s+\d{1,2}\b|\bnhóm\s+\d{2,4}/i;
  const ro = ds.filter((c) => reRoMa.test(c.moTa) || !c.moTa || c.moTa.length < 3);
  assert.equal(ro.length, 0, `Có ${ro.length} ca rò mã HS hoặc rỗng: ${ro.slice(0, 3).map((x) => `${x.id}:${x.moTa}`).join(' | ')}`);
  assert.ok(!reRoMa.test(lamSachMoTaKhongMaHs('Đèn chùm (nhóm 94.05, Chương 94) 220V 50W')));
});

// 16. taiBoDeKhachThat: đủ 4 chương, khử trùng, không lộ giá/tờ khai
await runCase('bo-de-khach-that-khong-lo-du-lieu-rieng', () => {
  const ds = taiBoDeKhachThat();
  assert.ok(ds.length >= 25, `Kỳ vọng >= 25 ca khách thật, thực tế ${ds.length}`);
  const chSet = new Set(ds.flatMap((c) => c.chuongLienQuan));
  for (const ch of ['39', '40', '85', '94']) assert.ok(chSet.has(ch), `Thiếu chương ${ch}`);
  const normSet = new Set(ds.map((c) => c.moTa.toLowerCase()));
  assert.equal(normSet.size, ds.length, 'Còn mô tả trùng lặp chưa khử');
  for (const c of ds) {
    assert.ok(!/\b(?:USD|VND|RMB|CNY)\s*\d|\btờ khai\s*\d{10,}/i.test(c.moTa), `Nghi lộ giá/tờ khai ở ${c.id}`);
  }
});

// 17. chamCaVang + phanLoaiGocSai
await runCase('cham-ca-vang-3-nhanh', () => {
  const caRe = { id: 'T1', nhomVang: '8516', kyVongLoai: 'RE_NHANH', kyVongMa8: null, kyVongDich: ['85161011', '85161019'], duKienQuyetDinh: 'bình thủy điện?' };
  assert.equal(chamCaVang(caRe, { ketQua: 'DUNG', ma8So: '85161011', nhom4: '8516', capDaChot: 8 }).ketLuan, 'SAI');
  assert.equal(chamCaVang(caRe, { ketQua: 'CHUA_DU_DU_KIEN', nhom4: '8516', capDaChot: 6, maDaChot: '851610' }).ketLuan, 'HOI_LAI');

  const caVe = { id: '3926-1', nhomVang: '3926', kyVongLoai: 'VE_DONG', kyVongMa8: '39262010', kyVongDich: ['39262010'] };
  assert.equal(chamCaVang(caVe, { ketQua: 'DUNG', ma8So: '39262010', nhom4: '3926', capDaChot: 8 }).ketLuan, 'DUNG');
  assert.equal(chamCaVang(caVe, { ketQua: 'CHUA_DU_DU_KIEN', nhom4: '3926', capDaChot: 6, maDaChot: '392620' }).ketLuan, 'HOI_LAI');
  assert.equal(chamCaVang(caVe, { ketQua: 'DUNG', ma8So: '39269099', nhom4: '3926', capDaChot: 8 }).ketLuan, 'SAI');

  const caNg = { id: '3926-X1', nhomVang: '3926', kyVongLoai: 'NGOAI_PHAM_VI', kyVongMa8: null, kyVongDich: ['59.10'] };
  assert.equal(chamCaVang(caNg, { ketQua: 'NGOAI_PHAM_VI', lyDo: 'LOAI_CUA_NHOM' }).ketLuan, 'DUNG');
  assert.equal(chamCaVang(caNg, { ketQua: 'DUNG', ma8So: '39269053', nhom4: '3926', capDaChot: 8 }).ketLuan, 'SAI');

  const caNgDichTrongKho = { id: '8516-X2', nhomVang: '8516', kyVongLoai: 'NGOAI_PHAM_VI', kyVongMa8: null, kyVongDich: ['85.45'] };
  assert.equal(chamCaVang(caNgDichTrongKho, { ketQua: 'DUNG', ma8So: '85459000', nhom4: '8545', capDaChot: 8 }).ketLuan, 'DUNG');

  const pl = phanLoaiGocSai({ caVang: caVe, ketQuaChinh: { ketQua: 'NGOAI_PHAM_VI', ungVien4So: ['9405'] } });
  assert.equal(pl.gocSai, 'may_di_bang_sai');
});

// 18. dungBaoCaoV10: 0 ký tự '%' và đúng mẫu CEO "dùng N lần thì M lần ra mã sai"
await runCase('bao-cao-v10-khong-dau-phan-tram', () => {
  const md = dungBaoCaoV10({
    ngayDo: '2026-11-29',
    boDeVang: [{ id: '3926-1', nhomVang: '3926', kyVongLoai: 'VE_DONG', kyVongMa8: '39262010', moTa: 'nhựa 100% PVC' }],
    boDeKhach: [{ id: 'KH-39-1', chuongLienQuan: ['39'], moTa: 'tấm nhựa 100% PP', maHeCu: '39202010 (95%)', maHeCuCacMa: ['39202010'], maDungThamKhao: 'chưa rõ' }],
    ketQuaTheoModel: {
      flash_lite: {
        actualModel: 'gemini-3.5-flash-lite',
        vang: [{
          caVang: { id: '3926-1', nhomVang: '3926', kyVongLoai: 'VE_DONG', kyVongMa8: '39262010', kyVongDich: ['39262010'] },
          ketQuaChinh: { ketQua: 'DUNG', ma8So: '39269099', nhom4: '3926', thoiGianMs: 1200, cauHoiCanHoi: [] },
          cham: { ketLuan: 'SAI', lyDo: 'Sai 50% độ khớp' },
          phanLoaiSai: { gocSai: 'nguoi_tra_loi_sai', lyDoGoc: 'Trả sai câu hỏi' },
        }],
        khach: [{
          caKhach: { id: 'KH-39-1', chuongLienQuan: ['39'], moTa: 'tấm nhựa 100% PP', maHeCu: '39202010 (95%)', maHeCuCacMa: ['39202010'], maDungThamKhao: 'chưa rõ' },
          ketQuaChinh: { ketQua: 'CHUA_DU_DU_KIEN', capDaChot: 4, maDaChot: '3920', thoiGianMs: 1100, cauHoiCanHoi: [{ cauHoi: 'Độ dày?' }] },
          soSanh: { khacHeCu: true, tomTatHeMoi: 'Hỏi lại ở mức 4', lyDoKhac: 'Khác hệ cũ' },
        }],
      },
    },
  });
  assert.ok(!md.includes('%'), 'Báo cáo tuyệt đối KHÔNG được chứa ký tự phần trăm');
  assert.match(md, /dùng 1 lần thì 1 lần ra mã sai/);
});

if (failed > 0) {
  console.log(`FAIL test-di-bang: ${passed}/${passed + failed} ca (${failed} lỗi)`);
  process.exit(1);
}
console.log(`PASS test-di-bang: ${passed}/${passed} ca`);
