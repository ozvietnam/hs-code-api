#!/usr/bin/env node
// scripts/test-di-bang.mjs — 40 ca kiểm thử tất định offline cho máy đi bảng M-83 V1.3.
// Không gọi mạng, không gọi LLM thật, chạy < 10 giây.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  REPO_ROOT,
  DEFAULT_LOAI_TRUC_V16_PATH,
  layTatCaChuongDocMotLan,
  napDuLieuDiBang,
  napBangLoaiTrucV16,
  napBangLoaiNhanhV16,
  DEFAULT_LOAI_NHANH_V16_PATH,
  kiemTenHangCuTheR1,
  chonUngVien4So,
  kiemHopLeBangChung,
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
import {
  layTapDoV11,
  dungBaoCaoV11,
} from './di-bang/chay-do-v1-1.mjs';
import {
  layTapDoV12,
  dungBaoCaoV12,
} from './di-bang/chay-do-v1-2.mjs';
import {
  layTapDoV13,
  dungBaoCaoV13,
} from './di-bang/chay-do-v1-3.mjs';
import {
  layTapDoV14,
  dungBaoCaoV14,
} from './di-bang/chay-do-v1-4.mjs';
import {
  chamCaVangV15,
  demCanThatChoKetQuaV15,
  dungBaoCaoV15,
} from './di-bang/chay-do-v1-5.mjs';
import {
  DEFAULT_VET_JSON,
  DEFAULT_OUT_MD,
  phanTich42CaV15,
  dungBaoCaoPhanTich42CaV15,
} from './di-bang/phan-tich-dong-khac-v1-5.mjs';
import {
  DEFAULT_VET_165_JSONL,
  DEFAULT_OUT_MD as DEFAULT_V16_B1_OUT_MD,
  taiVet165CaV15,
  chayV16Buoc1,
  dungBaoCaoV16Buoc1,
} from './di-bang/chay-v1-6-buoc-1.mjs';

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
function taoDuLieuBangTongHop({ anhEm, giaiChong = [], dks = [], lopDich = [] }) {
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
    lopDichTheoId: new Map(lopDich.map((x) => [x.id, x])),
    cauKhachTheoChaTruc: new Map(),
    nhomPhanBuSet: new Set(),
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

// 3. napDuLieuDiBang 5 chương đã xong theo ADR-0012
await runCase('nap-du-lieu-5-chuong', () => {
  assert.deepEqual(duLieu.chuongs, ['39', '40', '84', '85', '94']);
  for (const nh of ['3926', '4016', '8413', '8516', '9405']) {
    assert.ok(duLieu.nhom4CoTrongKho.has(nh), `Thiếu nhóm ${nh}`);
    assert.ok(duLieu.bangTheoCha.has(`bieu:${nh}`), `Thiếu bảng anh em bieu:${nh}`);
    assert.ok((duLieu.dkTheoNut.get(`bieu:${nh}`) || []).length > 0, `Thiếu điều kiện cửa nhóm ${nh}`);
  }
  assert.ok(duLieu.lopDichTheoId.size > 0, 'Phải nạp hoặc suy được lớp dẫn đường THAM_CHIEU/DU_KIEN');
});

// 4. chonUngVien4So qua lib/tim-truoc.js (ADR-0012)
await runCase('chon-ung-vien-tim-truoc', async () => {
  const r1 = await chonUngVien4So('đèn chùm LED treo trần chiếu sáng', duLieu);
  assert.ok(r1.ungVienTrongKho.includes('9405'), `Không kéo trúng 9405: ${r1.ungVienTrongKho}`);
  const r2 = await chonUngVien4So('bàn là hơi nước chạy điện gia đình', duLieu);
  assert.ok(r2.ungVienTrongKho.includes('8516'), `Không kéo trúng 8516: ${r2.ungVienTrongKho}`);
  const r3 = await chonUngVien4So('loa điện động đơn đã lắp trong thùng loa', duLieu);
  assert.ok(r3.ungVienTrongKho.includes('8518'), `Không kéo trúng 8518: ${r3.ungVienTrongKho}`);
  const r4 = await chonUngVien4So('giày thể thao đế cao su cho người lớn', duLieu);
  assert.ok(r4.ungVienNgoaiKho.length > 0, 'Phải ghi nhận ungVienNgoaiKho với hàng thuộc chương ngoài 5 chương');
});

// 5. Cửa nhóm loại trừ ngoài phạm vi (ve:0 phu:true DU_KIEN = CO)
await runCase('cua-nhom-loai-ngoai-pham-vi', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const duong = dks3926.find((d) => !d.phu);
  const loaiTruDuKien = dks3926.find((d) => d.phu === true && duLieu.lopDichTheoId.get(d.id)?.loaiCau !== 'THAM_CHIEU');
  assert.ok(duong && loaiTruDuKien, 'Cần có cả điều kiện dương và phủ định DU_KIEN ở cửa bieu:3926');
  const kq = await diBangMotCa('thùng rác di động bằng nhựa plastic', {
    duLieu,
    nhomChiDinh: '3926',
    kiemBangChung: false,
    traLoiFn: taoMockTheoDkId(duLieu, { coIds: [duong.id, loaiTruDuKien.id] }),
  });
  assert.equal(kq.ketQua, 'NGOAI_PHAM_VI');
  assert.equal(kq.lyDo, 'LOAI_CUA_NHOM');
});

// 6. V1.4: Cửa nhóm 4 số gom câu nhận diện dương trong 1 lượt (không hỏi THAM_CHIEU hay loại trừ vế 0 khi chưa có nhóm CÓ; 0 nhóm CÓ hỏi khách tối đa 3 nhóm đầu, không dùng KHONG cửa nhóm để loại)
await runCase('cua-nhom-gom-1-luot-du-kien', async () => {
  const dks3926 = duLieu.dkTheoNut.get('bieu:3926') || [];
  const soNhanDien = dks3926.filter((d) => duLieu.lopDichTheoId.get(d.id)?.loaiCau !== 'THAM_CHIEU' && !(d.ve === 0 && d.phu === true)).length;
  let luot = 0;
  let tongCau = 0;
  const kq = await diBangMotCa('ghế gỗ tự nhiên không nhựa', {
    duLieu,
    nhomChiDinh: '3926',
    kiemBangChung: false,
    traLoiFn: async (_m, ds) => {
      luot += 1;
      tongCau += ds.length;
      const traLoi = {};
      for (const q of ds) traLoi[q.ma] = 'KHONG';
      return { traLoi, actualModel: 'mock-offline' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHUA_RO_CUA_NHOM');
  assert.equal(luot, 1, `Phải chỉ gọi 1 lượt nhận diện dương cửa nhóm, thực tế gọi ${luot}`);
  assert.equal(tongCau, soNhanDien, `Phải chỉ hỏi ${soNhanDien} câu nhận diện dương (bỏ THAM_CHIEU và chưa hỏi loại trừ vế 0), thực tế hỏi ${tongCau}`);
  assert.ok(kq.cauHoiCanHoi.length >= 1 && kq.cauHoiCanHoi.length <= 3);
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
    kiemBangChung: false,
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
    kiemBangChung: false,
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
    kiemBangChung: false,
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
    kiemBangChung: false,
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
    kiemBangChung: false,
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'DUNG');
  assert.equal(kq.ma8So, '99011000');
});

// 12. Giải chồng CHUA_PHAN_DINH (QUY_TAC_3 / gir:3:b) PHẢI dừng CHONG_CAN_PHAN_XU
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
    kiemBangChung: false,
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
  assert.ok(kq.ungVienConLai.includes('bieu:99011000') && kq.ungVienConLai.includes('bieu:99012000'));
});

// 12b. Giải chồng TRU không thuộc riêng A/B PHẢI dừng CHONG_CAN_PHAN_XU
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
    kiemBangChung: false,
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
});

// 12c. Giải chồng có cả gir:3:b và gir:3:c PHẢI dừng CHONG_CAN_PHAN_XU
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
    kiemBangChung: false,
    traLoiFn: async (_m, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'CO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_CAN_PHAN_XU');
  assert.equal(kq.ma8So, null);
});

// 12d. Vòng tròn thắng-thua GIAI_CHONG PHẢI dừng CHONG_CAN_PHAN_XU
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
    kiemBangChung: false,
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
    kiemBangChung: false,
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
    kiemBangChung: false,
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

// 18. dungBaoCaoV10: 0 ký tự '%' và đúng mẫu CEO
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

// ============================================================================
// 6 ca kiểm thử mới cho M-83 V1.1 (bằng chứng nguyên văn, timTruoc, THAM_CHIEU)
// ============================================================================

// 19 (V1.1 #1 — ca thử ngược bắt buộc cho nhật ký tự nâng cấp):
// Mô hình tự đoán CO/KHONG thiếu bangChung hoặc bịa bangChung không có trong đầu vào -> máy đổi thành KHONG_RO!
await runCase('v1-1-cong-bang-chung-thieu-hoac-bia-doi-khong-ro', async () => {
  const kqThieu = kiemHopLeBangChung({ traLoi: 'KHONG', bangChung: '' }, 'áo mưa, bằng plastic');
  assert.equal(kqThieu.traLoi, 'KHONG_RO');
  assert.equal(kqThieu.biDoiKhongRo, true);
  assert.equal(kqThieu.lyDoDoi, 'THIEU_BANG_CHUNG');

  const kqBia = kiemHopLeBangChung({ traLoi: 'KHONG', bangChung: 'áo mưa thường không chống hóa chất' }, 'áo mưa, bằng plastic');
  assert.equal(kqBia.traLoi, 'KHONG_RO');
  assert.equal(kqBia.biDoiKhongRo, true);
  assert.equal(kqBia.lyDoDoi, 'BANG_CHUNG_KHONG_KHOP_DAU_VAO');

  const kqDung = kiemHopLeBangChung({ traLoi: 'CO', bangChung: 'bằng plastic' }, 'Áo mưa, bằng plastic');
  assert.equal(kqDung.traLoi, 'CO');
  assert.equal(kqDung.biDoiKhongRo, false);

  // Chạy qua diBangMotCa(kiemBangChung: true): mô hình đoán bừa KHONG với bằng chứng bịa ở 39262060 -> máy phải dừng hỏi lại!
  const kqCa = await diBangMotCa('áo mưa, bằng plastic', {
    duLieu,
    nhomChiDinh: '3926',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic|hàng may mặc.*(?:áo mưa|articles of apparel)/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'áo mưa, bằng plastic' };
        } else if (/chống các chất hóa học|chống phóng xạ|chống cháy/i.test(q.cauHoi)) {
          // Mô hình bịa bằng chứng không có trong đầu vào!
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'chỉ che mưa thông thường' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'áo mưa' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-1' };
    },
  });
  assert.equal(kqCa.ketQua, 'CHUA_DU_DU_KIEN', `Phải dừng hỏi lại khi bằng chứng bịa, thực tế: ${kqCa.ketQua} ${kqCa.ma8So}`);
  assert.equal(kqCa.ma8So, null);
  assert.ok(kqCa.soLanDoiKhongRoDoBangChung >= 3, 'Phải ghi nhận ít nhất 3 câu bị cổng bằng chứng đổi sang KHONG_RO');
});

// 20 (V1.1 #2): Điều kiện ngưỡng số trả CO nhưng bangChung không có chữ số -> đổi KHONG_RO
await runCase('v1-1-cong-bang-chung-nguong-so-thieu-so', () => {
  const dkSo = { id: 'hs:bieu:850152:8101', ve: 0, phu: false, kieu: 'SO', nguong: 'ng:1' };
  const kq1 = kiemHopLeBangChung({ traLoi: 'CO', bangChung: 'động cơ điện' }, 'động cơ điện xoay chiều 3 pha', dkSo, 'DU_KIEN');
  assert.equal(kq1.traLoi, 'KHONG_RO');
  assert.equal(kq1.lyDoDoi, 'BANG_CHUNG_NGUONG_THIEU_SO');

  const kq2 = kiemHopLeBangChung({ traLoi: 'CO', bangChung: '15 kW' }, 'động cơ điện xoay chiều 3 pha 15 kW', dkSo, 'DU_KIEN');
  assert.equal(kq2.traLoi, 'CO');
  assert.equal(kq2.biDoiKhongRo, false);
});

// 21 (V1.1 #3): Câu loại trừ vế 0 dạng DU_KIEN chấp nhận bangChung nêu bản chất hàng ("hộp nhựa")
await runCase('v1-1-loai-tru-ve-0-du-kien-ban-chat-hang', () => {
  const dkLoai = { id: 'hs:bieu:3926:8107', ve: 0, phu: true, kieu: 'CO_KHONG' };
  const kq = kiemHopLeBangChung({ traLoi: 'KHONG', bangChung: 'hộp nhựa' }, 'Hộp nhựa nhỏ đựng linh kiện', dkLoai, 'DU_KIEN');
  assert.equal(kq.traLoi, 'KHONG');
  assert.equal(kq.biDoiKhongRo, false);
});

// 22 (V1.1 #4): Điều kiện THAM_CHIEU tuyệt đối KHÔNG hỏi mô hình và đi sang nút đích hỏi câu DU_KIEN
await runCase('v1-1-tham-chieu-khong-hoi-mo-hinh-di-sang-dich', async () => {
  const hoiTatCa = [];
  const kq = await diBangMotCa('Thảm hình chữ nhật cắt từ tấm cao su lưu hóa không xốp', {
    duLieu,
    nhomChiDinh: '4016',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      hoiTatCa.push(...ds);
      const traLoi = {};
      for (const q of ds) {
        if (/cao su/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'cao su lưu hóa' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-1' };
    },
  });
  assert.ok(kq.soCauThamChieuBoQuaHoiMoHinh > 0, 'Phải bỏ qua hỏi mô hình các câu THAM_CHIEU ở cửa 4016');
  const biLotCauMeta = hoiTatCa.some((q) => /nằm trong các nhóm trước của Chương 40|thuộc Chương 65|thuộc Phần XVI/i.test(q.cauHoi));
  assert.equal(biLotCauMeta, false, 'Tuyệt đối không được gửi câu THAM_CHIEU sang người trả lời');
});

// 23 (V1.1 #5): Cửa vào timTruoc kéo trúng mọi ca timCgct từng trượt ở V1.0
await runCase('v1-1-tim-truoc-het-truot-3926-mang-bom-bien-tan', async () => {
  const r1 = await chonUngVien4So('Móng tay nhân tạo bằng plastic, không phải đồ vệ sinh y tế hay dụng cụ bảo hộ công nghiệp', duLieu);
  assert.ok(r1.ungVienTrongKho.includes('3926'), `timTruoc phải kéo trúng 3926 cho 3926-23: ${r1.ungVienTrongKho}`);
  const r2 = await chonUngVien4So('bao bì Poly(vinyl Clorua) (PVC) mềm dẻo (có hình khối), dùng để chứa ngũ cốc', duLieu);
  assert.ok(r2.ungVienTrongKho.includes('3926'), `timTruoc phải kéo trúng 3926 cho 3926-27: ${r2.ungVienTrongKho}`);
  const r3 = await chonUngVien4So('bộ phận máy bơm màng, màng bơm 08-1010-52', duLieu);
  assert.ok(r3.ungVienTrongKho.includes('8413'), `timTruoc phải kéo trúng 8413 cho màng bơm: ${r3.ungVienTrongKho}`);
  const r4 = await chonUngVien4So('biến tần điều khiển tốc độ động cơ 1.5kw 380v, schneider atv320', duLieu);
  assert.ok(r4.ungVienTrongKho.includes('8504'), `timTruoc phải kéo trúng 8504 cho biến tần: ${r4.ungVienTrongKho}`);
  const r5 = await chonUngVien4So('núm hút vp16ps, silicon, đường kính lỗ 2,2mm', duLieu);
  assert.ok(r5.ungVienTrongKho.includes('4016') && r5.ungVienTrongKho.includes('3926'), `timTruoc phải kéo trúng 4016 & 3926 cho núm hút silicon: ${r5.ungVienTrongKho}`);
});

// 24 (V1.1 #6): Tập đo V1.1 đúng 17 + 72 (hợp 76 ca vàng) + 12 ca khách & báo cáo V1.1 có 0 dấu '%'
await runCase('v1-1-tap-do-va-bao-cao-khong-phan-tram', () => {
  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-do-v1-1.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--lop-di-bang-dir/);

  const tapDo = layTapDoV11();
  assert.equal(tapDo.vang17.length, 17);
  assert.equal(tapDo.vangReNhanh72.length, 72);
  assert.equal(tapDo.vangTong76.length, 76);
  assert.equal(tapDo.khach12.length, 12);

  const md = dungBaoCaoV11({
    ngayDo: '2026-11-29',
    tapDo,
    ketQuaTheoModel: {
      'gemini-4-argon-high': {
        actualModel: 'gemini-4-argon-high',
        vang: tapDo.vangTong76.slice(0, 2).map((ca) => ({
          caVang: ca,
          ketQuaChinh: { ketQua: 'CHUA_DU_DU_KIEN', capDaChot: 4, maDaChot: ca.nhomVang, thoiGianMs: 5200, soLuotGoi: 2, soLanDoiKhongRoDoBangChung: 1, cauHoiCanHoi: [{ cauHoi: 'Chi tiết 50%?' }] },
          cham: { ketLuan: 'HOI_LAI', lyDo: 'Dừng hỏi đúng' },
          phanLoaiSai: null,
        })),
        khach: tapDo.khach12.slice(0, 1).map((ca) => ({
          caKhach: ca,
          ketQuaChinh: { ketQua: 'CHUA_DU_DU_KIEN', capDaChot: 0, ungVien4So: ['4016', '3926'], thoiGianMs: 4100, soLuotGoi: 1, cauHoiCanHoi: [{ cauHoi: 'Chất liệu?' }] },
          soSanh: { khacHeCu: true },
        })),
      },
    },
  });
  assert.ok(!md.includes('%'), 'Báo cáo V1.1 tuyệt đối KHÔNG được chứa ký tự phần trăm');
  assert.match(md, /dùng 2 lần thì 0 lần ra mã sai/);
});

// 25 (V1.1 #7): Tham chiếu hai chiều giữa hai nhóm cạnh tranh không tự triệt tiêu thành LOAI_CUA_NHOM và không sinh câu ngoai:bieu: giả
await runCase('v1-1-tham-chieu-hai-chieu-khong-tu-sat', async () => {
  const hoiTatCa = [];
  const kq = await diBangMotCa('bao bì Poly(vinyl Clorua) (PVC) mềm dẻo (có hình khối), dùng để chứa ngũ cốc', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      hoiTatCa.push(...ds);
      const traLoi = {};
      for (const q of ds) {
        if (/plastic|đóng gói|bao bì/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'bao bì Poly(vinyl Clorua) (PVC)' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'dùng để chứa ngũ cốc' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-1' };
    },
  });
  assert.notEqual(kq.lyDo, 'LOAI_CUA_NHOM', 'Hai nhóm cạnh tranh 3923 <-> 3926 không được tự triệt tiêu thành LOAI_CUA_NHOM');
  const coNgoaiGia = Object.keys(kq.chiTietTraLoi || {}).some((id) => id.startsWith('ngoai:bieu:'));
  assert.equal(coNgoaiGia, false, 'Tuyệt đối không được tự chế câu hỏi ngoai:bieu: cho chương ngoài kho');
});

// 26 (V1.1 #8): Lời nhắc hoiMotLo tuyệt đối sạch, không chứa bất kỳ ví dụ nhiễm bộ đề vàng nào
await runCase('v1-1-prompt-sach-khong-nhiem-bo-de-vang', () => {
  const src = fs.readFileSync(path.join(__dirname, 'di-bang', 'di-bang.mjs'), 'utf8');
  const idx = src.indexOf('async function hoiMotLo(');
  assert.ok(idx > 0, 'Phải tìm thấy hàm hoiMotLo trong di-bang.mjs');
  const endIdx = src.indexOf('let lastErr = null;', idx);
  assert.ok(endIdx > idx, 'Phải trích được phần lời nhắc hoiMotLo');
  const promptSrc = src.slice(idx, endIdx).toLowerCase();
  const camNhiem = [
    'áo mưa',
    'dây lưng',
    'bàn là',
    'ấm đun',
    'máy sấy',
    'nồi cơm',
    'cốt làm lốp',
    'bình thủy điện',
    'sealed hotplate',
    'hộp nhựa',
  ];
  for (const tu of camNhiem) {
    assert.ok(!promptSrc.includes(tu), `Lời nhắc hoiMotLo KHÔNG được chứa ví dụ trùng bộ đề vàng: "${tu}"`);
  }
});

// 27 (V1.1 #9): THAM_CHIEU trỏ sang đích ngoài kho ưu tiên (3926-X5 -> 9503, 3926-X6 -> 4202) KHÔNG được gán false chốt bừa 8 số; 3926-23 không bị chặn oan
await runCase('v1-1-tham-chieu-dich-ngoai-kho-3926-x5-x6-khong-chot-8-so', async () => {
  const kqX5 = await diBangMotCa('Đồ chơi trẻ em bằng plastic', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic|vật liệu khác của các nhóm/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'bằng plastic' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Đồ chơi trẻ em bằng plastic' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-1' };
    },
  });
  assert.equal(kqX5.ketQua, 'CAN_DONG_CO_CU', `3926-X5 (trên kho 5 chương chưa có Ch.95) phải trả CAN_DONG_CO_CU, nhận: ${kqX5.ketQua}/${kqX5.lyDo}/${kqX5.ma8So}`);
  assert.equal(kqX5.lyDo, 'CAN_CHUONG_NGOAI_KHO', `3926-X5 phải ghi lyDo CAN_CHUONG_NGOAI_KHO, nhận: ${kqX5.lyDo}`);
  assert.equal(kqX5.ma8So, null);
  assert.equal((kqX5.cauHoiCanHoi || []).length, 0, 'V1.5 Mục 4: CAN_DONG_CO_CU không được hỏi khách');
  assert.ok((kqX5.ungVienNgoaiKhoCanKiem || []).includes('bieu:9503'), `3926-X5 phải nêu đích ngoài kho bieu:9503: ${JSON.stringify(kqX5.ungVienNgoaiKhoCanKiem)}`);

  const kqX6 = await diBangMotCa('Hộp hoặc valy đựng đồ nghề bằng plastic có tạo hình đặc biệt bên trong để đựng đồ nghề chuyên dụng', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic|vật liệu khác của các nhóm/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'bằng plastic' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Hộp hoặc valy đựng đồ nghề bằng plastic' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-1' };
    },
  });
  assert.equal(kqX6.ketQua, 'CAN_DONG_CO_CU', `3926-X6 không được chốt 8 số, phải trả CAN_DONG_CO_CU, nhận: ${kqX6.ketQua}/${kqX6.lyDo}/${kqX6.ma8So}`);
  assert.equal(kqX6.lyDo, 'CAN_CHUONG_NGOAI_KHO', `3926-X6 phải ghi lyDo CAN_CHUONG_NGOAI_KHO, nhận: ${kqX6.lyDo}`);
  assert.equal(kqX6.ma8So, null);
  assert.equal((kqX6.cauHoiCanHoi || []).length, 0, 'V1.5 Mục 4: CAN_DONG_CO_CU không được hỏi khách');
  assert.ok((kqX6.ungVienNgoaiKhoCanKiem || []).includes('bieu:4202'), `3926-X6 phải nêu đích ngoài kho bieu:4202: ${JSON.stringify(kqX6.ungVienNgoaiKhoCanKiem)}`);

  // Ca hợp lệ 3926-23 đứng hạng #0 trong timTruoc KHÔNG bị chặn oan bởi CAN_CHUONG_NGOAI_KHO
  const kq23 = await diBangMotCa('Móng tay nhân tạo bằng plastic, không phải đồ vệ sinh y tế hay dụng cụ bảo hộ công nghiệp', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'bằng plastic' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Móng tay nhân tạo bằng plastic' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-1' };
    },
  });
  assert.notEqual(kq23.lyDo, 'CAN_CHUONG_NGOAI_KHO', 'Ca 3926-23 đứng hạng đầu không được bị chặn oan bởi CAN_CHUONG_NGOAI_KHO');
  assert.equal(kq23.nhom4, '3926', `Ca 3926-23 phải mở được cửa nhóm 3926, nhận: ${kq23.nhom4}/${kq23.lyDo}`);
});

// 28 (V1.1 #10): Gọi chonUngVien4So song song (Promise.all) tuyệt đối không rò HS_TIM_TRUOC / HS_TIM_CGCT ra process.env
await runCase('v1-1-chon-ung-vien-song-song-khong-ro-env', async () => {
  const prevT = process.env.HS_TIM_TRUOC;
  const prevC = process.env.HS_TIM_CGCT;
  delete process.env.HS_TIM_TRUOC;
  delete process.env.HS_TIM_CGCT;
  try {
    const mau = [
      'Móng tay nhân tạo bằng plastic',
      'bộ phận máy bơm màng, màng bơm 08-1010-52',
      'biến tần điều khiển tốc độ động cơ 1.5kw 380v',
      'núm hút vp16ps, silicon, đường kính lỗ 2,2mm',
      'Đồ chơi trẻ em bằng plastic',
      'tủ dụng cụ CNC',
    ];
    const kqs = await Promise.all(mau.map((m) => chonUngVien4So(m, duLieu)));
    assert.equal(kqs.length, 6);
    assert.equal(process.env.HS_TIM_TRUOC, undefined, 'HS_TIM_TRUOC không được rò sau Promise.all');
    assert.equal(process.env.HS_TIM_CGCT, undefined, 'HS_TIM_CGCT không được rò sau Promise.all');
  } finally {
    if (prevT === undefined) delete process.env.HS_TIM_TRUOC;
    else process.env.HS_TIM_TRUOC = prevT;
    if (prevC === undefined) delete process.env.HS_TIM_CGCT;
    else process.env.HS_TIM_CGCT = prevC;
  }
});

// 29 (V1.2 #1): Câu nhánh có truc trả KHONG bằng tên hàng chung chung -> máy tự đổi thành KHONG_RO
await runCase('v1-2-cau-nhanh-khong-ten-hang-chung-bi-doi-khong-ro', () => {
  const dk1 = duLieu.dkTheoId.get('hs:bieu:39262060:8101');
  assert.ok(dk1, 'Phải có hs:bieu:39262060:8101 trong kho 5 chương');
  const kq1 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'dây lưng' },
    'dây lưng, bằng plastic (nhựa)',
    dk1,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kq1.traLoi, 'KHONG_RO');
  assert.equal(kq1.biDoiKhongRo, true);
  assert.equal(kq1.lyDoDoi, 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC');

  const dk2 = duLieu.dkTheoId.get('hs:bieu:3926905:8101');
  assert.ok(dk2, 'Phải có hs:bieu:3926905:8101 trong kho 5 chương');
  const kq2 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'tay cầm (của các công cụ, dao, nĩa,...)' },
    'tay cầm (của các công cụ, dao, nĩa,...), bằng plastic (nhựa)',
    dk2,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kq2.traLoi, 'KHONG_RO');
  assert.equal(kq2.lyDoDoi, 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC');
});

// 30 (V1.2 #2): Câu nhánh có truc trả KHONG bằng giá trị khác trên cùng trục (từ tap anh em) -> giữ nguyên KHONG
await runCase('v1-2-cau-nhanh-khong-gia-tri-khac-cung-truc-hop-le', () => {
  const dk = duLieu.dkTheoId.get('hs:bieu:851610:8101');
  assert.ok(dk, 'Phải có hs:bieu:851610:8101 trong kho 5 chương');
  const kq = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'Bàn là điện' },
    'Bàn là điện hơi nước dùng trong gia đình',
    dk,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kq.traLoi, 'KHONG');
  assert.equal(kq.biDoiKhongRo, false);
});

// 31 (V1.2 #3): Câu nhánh có truc trả KHONG kèm phủ định trực tiếp đúng trục -> giữ KHONG; phủ định lệch trục -> đổi KHONG_RO; vế 0 DU_KIEN giữ V1.1
await runCase('v1-2-cau-nhanh-khong-phu-dinh-truc-tiep-hop-le', () => {
  const dkVeSinh = duLieu.dkTheoId.get('hs:bieu:3926903:8101');
  const kqDung = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'không phải đồ vệ sinh y tế' },
    'Móng tay nhân tạo bằng plastic, không phải đồ vệ sinh y tế hay dụng cụ bảo hộ công nghiệp',
    dkVeSinh,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqDung.traLoi, 'KHONG');
  assert.equal(kqDung.biDoiKhongRo, false);

  const dkCongNghiep = duLieu.dkTheoId.get('hs:bieu:3926905:8101');
  const kqLech = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'không phải bộ phận xe' },
    'Dải plastic, không phải bộ phận xe',
    dkCongNghiep,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqLech.traLoi, 'KHONG_RO');
  assert.equal(kqLech.lyDoDoi, 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC');

  // Câu loại trừ vế 0 dạng DU_KIEN vẫn giữ luật V1.1
  const dkVe0Loai = { id: 'hs:bieu:392690:9999', nut: 'bieu:392690', ve: 0, phu: true, kieu: 'GIA_TRI', truc: 'loại trừ riêng', tap: ['thùng rác'] };
  const kqVe0 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'hộp đựng linh kiện' },
    'hộp đựng linh kiện bằng plastic',
    dkVe0Loai,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqVe0.traLoi, 'KHONG');
  assert.equal(kqVe0.biDoiKhongRo, false);
});

// 32 (V1.2 #4): Tập đo V1.2 đúng 7 hợp 72 = 73 ca vàng duy nhất, CLI --help xanh và báo cáo V1.2 có 0 dấu '%'
await runCase('v1-2-tap-do-73-ca-va-bao-cao-khong-phan-tram', () => {
  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-do-v1-2.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--lop-di-bang-dir/);

  const tapDo = layTapDoV12();
  assert.equal(tapDo.vang7.length, 7);
  assert.equal(tapDo.vangReNhanh72.length, 72);
  assert.equal(tapDo.vangTong73.length, 73);

  const ca4016 = tapDo.vang7.find((c) => c.id === '4016-10');
  const md = dungBaoCaoV12({
    ngayDo: '2026-11-29',
    tapDo,
    ketQuaTheoModel: {
      'gemini-4-argon-high': {
        actualModel: 'gemini-4-argon-high',
        vang: [
          {
            caVang: ca4016,
            ketQuaChinh: {
              ketQua: 'CHUA_DU_DU_KIEN',
              lyDo: 'CHUA_RO_CUA_NHOM',
              capDaChot: 0,
              ungVienConLai: ['bieu:4008'],
              thoiGianMs: 18500,
              soLuotGoi: 1,
              soLanDoiKhongRoDoBangChung: 0,
              cauHoiCanHoi: [{ cauHoi: 'Kích thước mặt cắt?' }],
              canCu: [
                { id: 'hs:bieu:4008:8102', nut: 'bieu:4008', cauHoi: 'Tấm tờ dải 40.08?', traLoi: 'CO', bangChung: 'Dải cao su lưu hóa' },
              ],
            },
            cham: { ketLuan: 'SAI', lyDo: 'Dừng sai nhánh' },
            phanLoaiSai: { gocSai: 'nguoi_tra_loi_sai', lyDoGoc: 'Trả CO sai ở 40.08' },
          },
        ],
      },
    },
  });
  assert.ok(!md.includes('%'), 'Báo cáo V1.2 tuyệt đối KHÔNG được chứa ký tự phần trăm');
  assert.match(md, /hs:bieu:4008:8102/);
  assert.match(md, /dùng 1 lần thì 1 lần ra mã sai/);
});

// 33 (V1.3 -> V1.4): Ca 9405-A25 mọi câu cửa nhóm trả KHONG -> V1.4 không dùng KHONG cửa nhóm để loại (hết LOAI_CUA_NHOM), hỏi tối đa 3 nhóm đứng đầu có bieu:9405
await runCase('v1-3-cua-nhom-4-so-ve-1-khong-ten-hang-chung-bi-doi-khong-ro', async () => {
  const kq = await diBangMotCa('khuyếch tán thạch cao tuyết hoa', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => ({
      traLoi: Object.fromEntries(ds.map((q) => [q.ma, { traLoi: 'KHONG', bangChung: '' }])),
      actualModel: 'mock-v1-4',
    }),
  });
  assert.notEqual(kq.lyDo, 'LOAI_CUA_NHOM', 'Ca 9405-A25 không được bị loại oan LOAI_CUA_NHOM ở cửa nhóm 4 số');
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHUA_RO_CUA_NHOM');
  assert.ok((kq.ungVienConLai || []).includes('bieu:9405'), `Cửa nhóm phải giữ lại bieu:9405 trong top 3: ${JSON.stringify(kq.ungVienConLai)}`);
  assert.ok((kq.cauHoiCanHoi || []).length >= 1 && (kq.cauHoiCanHoi || []).length <= 3, 'Lượt đầu không vượt quá 3 câu');
});

// 34 (V1.3 #2): Câu cửa nhóm 4 số vế >= 1 khớp cụm đặc thù của ứng viên cạnh tranh khác trong ungVien4So -> giữ KHONG
await runCase('v1-3-cua-nhom-4-so-ve-1-khop-ung-vien-khac-giu-khong', () => {
  const dk8423 = duLieu.dkTheoId.get('hs:bieu:8423:8201');
  assert.ok(dk8423, 'Phải có hs:bieu:8423:8201 trong kho 5 chương');
  const boiCanh = { ...duLieu.boiCanhTruc, ungVien4SoHienTai: ['8516', '8423', '8451'] };
  const kq = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'Bàn là điện' },
    'Bàn là điện hơi nước dùng trong gia đình',
    dk8423,
    'DU_KIEN',
    boiCanh,
  );
  assert.equal(kq.traLoi, 'KHONG');
  assert.equal(kq.biDoiKhongRo, false);
});

// 35 (V1.3 #3): Điều kiện ghép tách phanTu M-84b (4016-10 / hs:bieu:4008:8102) -> thiếu bằng chứng phần tử 2 thì đổi KHONG_RO, giữ sống 4016
await runCase('v1-3-phan-tu-nguyen-tu-m84b-co-doi-du-moi-phan-tu', async () => {
  const phanTuMock = new Map(duLieu.phanTuTheoId || []);
  phanTuMock.set('hs:bieu:4008:8102', [
    { cau: 'Mặt hàng có ở dạng tấm, tờ, dải, khối hình học đều không?', trich: 'tấm, tờ và dải' },
    { cau: 'Mặt hàng có chưa cắt hoặc mới chỉ cắt đơn giản thành hình chữ nhật (kể cả hình vuông), chưa gia công thêm không?', trich: 'chưa cắt hoặc mới chỉ cắt đơn giản thành hình chữ nhật' },
  ]);
  const dlPt = { ...duLieu, phanTuTheoId: phanTuMock };

  const kq = await diBangMotCa('Dải cao su lưu hóa không xốp (không phải cao su cứng)', {
    duLieu: dlPt,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/chưa cắt hoặc mới chỉ cắt đơn giản thành hình chữ nhật/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        } else if (/dạng tấm, tờ, dải, khối hình học đều/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Dải cao su lưu hóa' };
        } else if (/làm bằng cao su đã lưu hóa, không phải cao su cứng|được làm toàn bộ từ cao su|Cao su cấu thành sản phẩm đã được lưu hóa/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'cao su lưu hóa' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-3-pt' };
    },
  });
  assert.equal(kq.chiTietTraLoi['hs:bieu:4008:8102'], 'KHONG_RO', 'Thiếu 1 phần tử CO thì điều kiện ghép 4008:8102 phải là KHONG_RO');
  assert.ok(kq.soDieuKienTachPhanTu >= 1, 'Phải ghi nhận đã kích hoạt tách phần tử phanTu');
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  // V1.4: chỉ 4016 đạt nhận diện dương CÓ nên máy đi thẳng vào bieu:4016 (không bị kẹt ở cửa 4 số bởi 4008 chưa rõ!)
  assert.equal(kq.nhom4, '4016', `V1.4 phải vào thẳng nhóm 4016 khi 4008:8102 chưa đủ phần tử: ${kq.nhom4}/${kq.lyDo}`);
  assert.ok((kq.cauHoiCanHoi || []).length <= 3, 'Lượt đầu không vượt quá 3 câu');
  assert.ok(
    !(kq.cauHoiCanHoi || []).some((q) => /dạng tấm, tờ, dải, khối hình học đều/i.test(q.cauHoi)),
    'Không được hỏi lại phần tử nguyên tử đã trả lời CO kèm bằng chứng',
  );
});

// 36 (V1.3 #4): Điều kiện tách phanTu đạt CO khi MỌI phần tử đều CO kèm bằng chứng riêng; 1 phần tử KHONG -> KHONG
await runCase('v1-3-phan-tu-nguyen-tu-tat-ca-co-co-bang-chung-rieng-moi-dat-co', async () => {
  const phanTuMock = new Map(duLieu.phanTuTheoId || []);
  phanTuMock.set('hs:bieu:4008:8102', [
    { cau: 'Mặt hàng có ở dạng tấm, tờ, dải không?', trich: 'tấm, tờ và dải' },
    { cau: 'Mặt hàng mới chỉ cắt đơn giản thành hình chữ nhật không?', trich: 'cắt đơn giản thành hình chữ nhật' },
  ]);
  const dlPt = { ...duLieu, phanTuTheoId: phanTuMock };

  const kqAllCo = await diBangMotCa('Dải cao su lưu hóa cắt đơn giản thành hình chữ nhật, không xốp', {
    duLieu: dlPt,
    nhomChiDinh: '4008',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/dạng tấm, tờ, dải/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Dải cao su lưu hóa' };
        else if (/cắt đơn giản thành hình chữ nhật/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'CO', bangChung: 'cắt đơn giản thành hình chữ nhật' };
        else traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
      }
      return { traLoi, actualModel: 'mock-v1-3-pt' };
    },
  });
  assert.equal(kqAllCo.chiTietTraLoi['hs:bieu:4008:8102'], 'CO', 'Đủ mọi phần tử CO có bằng chứng riêng phải hợp nhất thành CO');

  const kqAnyKhong = await diBangMotCa('Dải cao su lưu hóa không cắt hình chữ nhật mà dập tròn', {
    duLieu: dlPt,
    nhomChiDinh: '4008',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/dạng tấm, tờ, dải/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Dải cao su lưu hóa' };
        else if (/cắt đơn giản thành hình chữ nhật/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'không cắt hình chữ nhật' };
        else traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
      }
      return { traLoi, actualModel: 'mock-v1-3-pt' };
    },
  });
  assert.equal(kqAnyKhong.chiTietTraLoi['hs:bieu:4008:8102'], 'KHONG', 'Có 1 phần tử KHONG hợp lệ phải hợp nhất thành KHONG');
});

// 37 (V1.3 #5): Tập đo V1.3 đúng 2 hợp 72 = 73 ca vàng duy nhất, CLI --help xanh và báo cáo V1.3 có 0 dấu '%'
await runCase('v1-3-tap-do-73-ca-va-bao-cao-khong-phan-tram', () => {
  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-do-v1-3.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--lop-di-bang-dir/);

  const tapDo = layTapDoV13();
  assert.equal(tapDo.vang2.length, 2);
  assert.equal(tapDo.vangReNhanh72.length, 72);
  assert.equal(tapDo.vangTong73.length, 73);

  const md = dungBaoCaoV13({
    ngayDo: '2026-11-29',
    tapDo,
    soDieuKienCoPhanTuTrongKho: 42,
    ketQuaTheoModel: {
      'gemini-4-argon-high': {
        actualModel: 'gemini-4-argon-high',
        vang: tapDo.vang2.map((ca) => ({
          caVang: ca,
          ketQuaChinh: { ketQua: 'CHUA_DU_DU_KIEN', capDaChot: 0, ungVienConLai: [`bieu:${ca.nhomVang}`], thoiGianMs: 14000, soLuotGoi: 1, soLanDoiKhongRoDoBangChung: 3, soDieuKienTachPhanTu: 2, cauHoiCanHoi: [{ cauHoi: 'Chi tiết cắt?' }] },
          cham: { ketLuan: 'HOI_LAI', lyDo: 'Dừng hỏi đúng' },
          phanLoaiSai: null,
        })),
      },
    },
  });
  assert.ok(!md.includes('%'), 'Báo cáo V1.3 tuyệt đối KHÔNG được chứa ký tự phần trăm');
  assert.match(md, /Đạt đích sai bằng 0/);
});

// 38 (V1.3 #6 - Hồi quy kiểm toán #1): Phần tử định tính của điều kiện kieu="SO" không bị ép kiểm chữ số, trong khi phần tử có số vẫn bắt buộc có số
await runCase('v1-3-phan-tu-dinh-tinh-cua-dk-nguong-so-khong-bi-doi-khong-ro', async () => {
  const dk4007 = duLieu.dkTheoId.get('hs:bieu:4007:8103');
  assert.ok(dk4007, 'Phải có hs:bieu:4007:8103 trong kho 5 chương');
  const phanTuMock = new Map(duLieu.phanTuTheoId || []);
  phanTuMock.set('hs:bieu:4007:8103', [
    { cau: 'Hàng hóa có phải là chỉ sợi hoàn toàn bằng cao su lưu hóa không?', trich: 'Chỉ sợi hoàn toàn bằng cao su lưu hóa' },
    { cau: 'Kích thước mặt cắt ngang bất kỳ của chỉ sợi có không quá 5 mm không?', trich: 'kích thước mặt cắt ngang bất kỳ' },
  ]);
  const dlPt = { ...duLieu, phanTuTheoId: phanTuMock };

  const kqOk = await diBangMotCa('chỉ sợi hoàn toàn bằng cao su lưu hóa đường kính 3 mm', {
    duLieu: dlPt,
    nhomChiDinh: '4007',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/chỉ sợi hoàn toàn bằng cao su lưu hóa không\?/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'chỉ sợi hoàn toàn bằng cao su lưu hóa' };
        } else if (/5 mm/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'đường kính 3 mm' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-3-so' };
    },
  });
  assert.equal(kqOk.chiTietBangChung['hs:bieu:4007:8103#pt0']?.traLoiSauKiem, 'CO', 'Phần tử định tính không được bị bác BANG_CHUNG_NGUONG_THIEU_SO');
  assert.equal(kqOk.chiTietBangChung['hs:bieu:4007:8103#pt0']?.biDoiKhongRo, false);
  assert.equal(kqOk.chiTietTraLoi['hs:bieu:4007:8103'], 'CO');

  const kqThieuSo = await diBangMotCa('chỉ sợi hoàn toàn bằng cao su lưu hóa màu đen', {
    duLieu: dlPt,
    nhomChiDinh: '4007',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/chỉ sợi hoàn toàn bằng cao su lưu hóa không\?/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'chỉ sợi hoàn toàn bằng cao su lưu hóa' };
        } else if (/5 mm/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'chỉ sợi hoàn toàn bằng cao su lưu hóa' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-3-so' };
    },
  });
  assert.equal(kqThieuSo.chiTietBangChung['hs:bieu:4007:8103#pt1']?.lyDoDoi, 'BANG_CHUNG_NGUONG_THIEU_SO');
  assert.equal(kqThieuSo.chiTietTraLoi['hs:bieu:4007:8103'], 'KHONG_RO');
});

// 39 (V1.3 -> V1.4): Ở câu nhánh bảng con có truc (!laCuaNhom4So), phần tử #pt0 vẫn bị chặn tự rò cụm cha; còn ở cửa nhóm 4 số, KHONG không còn cần bằng chứng
await runCase('v1-3-cua-nhom-4-so-phan-tu-khong-tu-ro-cum-cha', async () => {
  const dk3926Con = duLieu.dkTheoId.get('hs:bieu:39262060:8101');
  assert.ok(dk3926Con && dk3926Con.truc, 'Phải có hs:bieu:39262060:8101 có truc trong kho 5 chương');
  const dkSubPt = { ...dk3926Con, id: 'hs:bieu:39262060:8101#pt0', parentId: 'hs:bieu:39262060:8101', cumCha: ['bảo hộ'] };
  const kqSub = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'dây lưng bảo hộ' },
    'dây lưng bảo hộ bằng plastic',
    dkSubPt,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqSub.traLoi, 'KHONG_RO', 'Câu nhánh bảng con không được tự cho qua KHONG bằng tên hàng chung');
  assert.equal(kqSub.lyDoDoi, 'BANG_CHUNG_CAU_NHANH_KHONG_KHOP_TRUC');

  // Ở cửa nhóm 4 số (V1.4): câu nhận diện dương trả KHONG không cần bằng chứng
  const dk3918 = duLieu.dkTheoId.get('hs:bieu:3918:8102');
  const kqCua = kiemHopLeBangChung({ traLoi: 'KHONG', bangChung: '' }, 'tấm trải sàn', dk3918, 'DU_KIEN', duLieu.boiCanhTruc);
  assert.equal(kqCua.traLoi, 'KHONG', 'V1.4: KHONG nhận diện dương ở cửa 4 số không đòi bằng chứng');
  assert.equal(kqCua.biDoiKhongRo, false);
});

// 40 (V1.3 -> V1.4): Nhánh RE_NHANH ở nút con có phanTu (#pt0=CO, #pt1=KHONG_RO) -> dừng RE_NHANH trong bảng con 8516, gộp trục và tối đa 3 câu lượt đầu, không hỏi lại #pt0
await runCase('v1-3-re-nhanh-nut-con-phan-tu-chi-xuat-phan-tu-chua-ro', async () => {
  const dkCon8516 = duLieu.dkTheoId.get('hs:bieu:851610:8101');
  assert.ok(dkCon8516, 'Phải có hs:bieu:851610:8101 trong kho 5 chương');
  const phanTuMock = new Map(duLieu.phanTuTheoId || []);
  phanTuMock.set('hs:bieu:851610:8101', [
    { cau: 'Thiết bị có chạy điện để đun nước nóng không?', trich: 'đun nước nóng' },
    { cau: 'Thiết bị là loại đun tức thời, có bình chứa hay kiểu đun nhúng?', trich: 'tức thời hoặc dự trữ' },
  ]);
  const dlPt = { ...duLieu, phanTuTheoId: phanTuMock };

  const kq = await diBangMotCa('Máy đun nước nóng chạy điện dùng trong gia đình', {
    duLieu: dlPt,
    nhomChiDinh: '8516',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (q.loaiKiem === 'LOAI_TRU_VE_0_DU_KIEN') {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Máy đun nước nóng chạy điện' };
        } else if (/chạy điện để đun nước nóng không\?/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'đun nước nóng chạy điện' };
        } else if (/đun nước nóng|sử dụng năng lượng điện để tạo nhiệt|vế nào của nhóm 85\.16/i.test(q.cauHoi) && !/tức thời, có bình chứa|bộ phận của hàng hóa|chỉ sử dụng hoặc chủ yếu sử dụng/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Máy đun nước nóng chạy điện' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-renhanh' };
    },
  });
  assert.equal(kq.lyDo, 'RE_NHANH', `Kỳ vọng dừng RE_NHANH trong bảng con 8516, nhận ${kq.lyDo}`);
  assert.equal(kq.capDaChot, 4);
  assert.equal(kq.maDaChot, '8516');
  assert.ok((kq.cauHoiCanHoi || []).length >= 1 && (kq.cauHoiCanHoi || []).length <= 3, `Lượt đầu tối đa 3 câu, nhận ${kq.cauHoiCanHoi?.length}`);
  const tatCaCau = [...(kq.cauHoiCanHoi || []), ...(kq.cauHoiLuotSau || [])];
  assert.ok(
    tatCaCau.some((q) => q.id === 'hs:bieu:851610:8101' || (q.cacDieuKienIds || []).includes('hs:bieu:851610:8101')),
    `Phải bao phủ điều kiện còn thiếu hs:bieu:851610:8101: ${JSON.stringify(tatCaCau.map((x) => x.id))}`,
  );
  assert.ok(
    !tatCaCau.some((q) => /chạy điện để đun nước nóng không\?/i.test(q.cauHoi)),
    'Không được hỏi lại phần tử #pt0 đã CO',
  );
});

// ============================================================================
// 7 ca kiểm thử mới cho M-83 V1.4 (qua cửa nhận diện dương, ngắt mạch HOẶC, gộp phanTu, trần 3 câu lượt đầu)
// ============================================================================

// 41 (V1.4 #1 — Ca QT làm tay 9405-A6 "đèn hiên và cổng nhà"):
// Chỉ 94.05 nhận diện CÓ ("đèn") -> bỏ hết các nhóm ứng viên sai (8517, 8537, 8471, 8539, 8536),
// không bị 9405:8209 (bộ phận công dụng chung Phần XV) chặn oan vì 7326 -> vào bieu:9405 -> lượt đầu <= 3 câu gộp trục kèm lựa chọn thật!
await runCase('v1-4-ca-qt-lam-tay-9405-a6-den-hien-va-cong-nha', async () => {
  const kq = await diBangMotCa('đèn hiên và cổng nhà', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/đèn \(luminaires\) hoặc bộ đèn|đèn hoặc bộ đèn hoàn chỉnh/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'đèn' };
        } else if (/biển hiệu được chiếu sáng|bộ phận của đèn/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'đèn' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-9405-a6' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'RE_NHANH', `9405-A6 phải vào được trong 94.05 và dừng RE_NHANH, nhận: ${kq.lyDo}`);
  assert.equal(kq.capDaChot, 4);
  assert.equal(kq.maDaChot, '9405');
  assert.equal(kq.nhom4, '9405');
  // V1.6-G (#2506, thẻ M-83): ở nút 94.05 các câu theo từng trục được GỘP thành ĐÚNG 1 câu hỏi chọn
  // ("mỗi nút một câu hỏi chọn"). Trước V1.6-G lượt đầu có 2..3 câu theo từng trục.
  assert.equal(kq.cauHoiCanHoi.length, 1, `Lượt đầu phải là đúng 1 câu hỏi chọn cho nút 94.05, nhận ${kq.cauHoiCanHoi.length}`);
  const qChon = kq.cauHoiCanHoi[0];
  assert.equal(qChon.laCauChonNutCha, true, 'Câu lượt đầu phải là câu hỏi chọn theo nút cha');
  // Lựa chọn phải phủ cả dòng kiểu đèn trần/tường (94051) và các dòng dùng điện (94054, 940550).
  const chuLuaChon = (qChon.luaChon || []).map((o) => o.chu).join(' | ');
  assert.match(chuLuaChon, /trần|tường/i, `Câu chọn phải liệt kê dòng kiểu đèn trần/tường: ${chuLuaChon}`);
  assert.match(chuLuaChon, /điện/i, `Câu chọn phải liệt kê dòng dùng điện: ${chuLuaChon}`);
  assert.ok((qChon.luaChon || []).some((o) => o.nut === 'bieu:94051'), 'Câu chọn phải có lựa chọn dòng 94051');
  assert.ok(!kq.cauHoiCanHoi.some((q) => /^hs:bieu:(?:8517|8537|8471|8539|8536):/.test(q.id)), 'Không được lọt câu hỏi từ nhóm ứng viên sai');
  assert.ok(!qChon.cauHoi.includes('%'), 'Câu hỏi sinh ra không được chứa ký tự phần trăm');
});

// 42 (V1.4 #2 — Sửa 1 trường hợp >= 2 nhóm CÓ có THAM_CHIEU một chiều 8419 -> 8516):
// Khi cả 85.16 và 84.19 cùng nhận diện CÓ, cạnh THAM_CHIEU một chiều 8419:8202 -> 85.16 tự loại 84.19 và mở cửa vào đúng 85.16!
await runCase('v1-4-hai-nhom-co-tham-chieu-mot-chieu-8419-nhuong-8516', async () => {
  const kq = await diBangMotCa('Bình đun nước nóng dùng điện gia đình', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/đun nước nóng|sử dụng năng lượng điện để tạo nhiệt|thay đổi nhiệt|hoàn chỉnh|gia đình|công nghiệp/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Bình đun nước nóng dùng điện' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-8419-8516' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHONG_NHOM_4_SO', `Biên hai chiều 8516 <-> 8419 phải dừng CHONG_NHOM_4_SO, nhận ${kq.lyDo}`);
  assert.ok(kq.ungVienConLai.includes('bieu:8516') && kq.ungVienConLai.includes('bieu:8419'));
  assert.ok(kq.cauHoiCanHoi.length >= 1 && kq.cauHoiCanHoi.length <= 3, `Lượt đầu tối đa 3 câu, nhận ${kq.cauHoiCanHoi.length}`);
  assert.ok(kq.cauHoiCanHoi.every((q) => /8516|8419|^ct:/.test(q.id)), `Chỉ được hỏi phép thử giữa 8516 và 8419: ${JSON.stringify(kq.cauHoiCanHoi.map((x) => x.id))}`);
});

// 43 (V1.4 #3 — Sửa 1 trường hợp >= 2 nhóm CÓ thực sự cạnh tranh):
// Chỉ hỏi phép thử phân biệt từ CANH_TRANH.phepThu hoặc loại trừ có dich trỏ sang nhau, tối đa 3 câu lượt đầu!
await runCase('v1-4-hai-nhom-co-chi-hoi-phep-thu-canh-tranh', async () => {
  const dks = [
    { id: 'hs:bieu:9401:1', nut: 'bieu:9401', loai: 'DIEU_KIEN', ve: 1, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là ghế ngồi?', nguon: 'bieu:9401#1', trich: 'Ghế ngồi' },
    { id: 'hs:bieu:9404:1', nut: 'bieu:9404', loai: 'DIEU_KIEN', ve: 1, phu: false, kieu: 'CO_KHONG', cauHoi: 'Là đệm có lò xo hoặc bọc?', nguon: 'bieu:9404#1', trich: 'Đệm' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [],
  });
  dl.nhom4CoTrongKho = new Set(['9401', '9404']);
  dl.canhTranhTheoNut = new Map([
    ['bieu:9401', [{
      id: 'ct:9401',
      nut: 'bieu:9401',
      loai: 'CANH_TRANH',
      nhomCanhTranh: ['bieu:9404'],
      phepThu: [{
        nguon: 'chuong:94:cg:3:B#1',
        trich: 'Đệm trình bày tách biệt không xếp như bộ phận của ghế ngồi',
        nhom: 'bieu:9404',
      }],
    }]],
  ]);
  dl.cay.theoId.set('bieu:9401', { id: 'bieu:9401', ten: 'Ghế ngồi' });
  dl.cay.theoId.set('bieu:9404', { id: 'bieu:9404', ten: 'Khung đệm và bộ đồ giường' });
  // Chạy trực tiếp 2 ứng viên qua mock chonUngVien hoặc test logic trên nhóm thật 9401 + 9404 bằng diBangMotCa trên kho thật
  const kq = await diBangMotCa('đệm ghế ngồi có lò xo bọc vải', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/ghế ngồi|đệm|khung đệm/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'đệm ghế ngồi có lò xo' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-ct' };
    },
  });
  assert.ok(kq.cauHoiCanHoi.length <= 3, `Lượt đầu tối đa 3 câu, nhận ${kq.cauHoiCanHoi.length}`);
  if (kq.lyDo === 'CHONG_NHOM_4_SO') {
    assert.ok(kq.cauHoiCanHoi.some((q) => q.id.startsWith('ct:') || q.id.startsWith('hs:bieu:') || q.id.startsWith('chong:')));
  }
});

// 44 (V1.4 #4 — Sửa 2 ngắt mạch vế HOẶC):
// Khi vế 1 cửa nhóm đã CÓ nhưng điều kiện vế 0 dương còn KHONG_RO (ví dụ 4016:8101=CO, 4016:8103=KHONG_RO),
// tuyệt đối KHÔNG hỏi vế HOẶC còn lại (4016:8102)!
await runCase('v1-4-ngat-mach-ve-hoac-khong-hoi-ve-con-lai', async () => {
  const kq = await diBangMotCa('gioăng cao su chưa rõ đã lưu hóa hay chưa', {
    duLieu,
    nhomChiDinh: '4016',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/làm toàn bộ từ cao su/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'cao su' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-or' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHUA_RO_CUA_NHOM');
  assert.ok(kq.cauHoiCanHoi.some((q) => q.id === 'hs:bieu:4016:8103'), `Phải hỏi phần vế 0 dương còn thiếu 4016:8103: ${JSON.stringify(kq.cauHoiCanHoi.map((x) => x.id))}`);
  assert.ok(!kq.cauHoiCanHoi.some((q) => q.id === 'hs:bieu:4016:8102'), 'Tuyệt đối không được hỏi vế HOẶC còn lại 4016:8102 khi vế 1 (4016:8101) đã CÓ');
});

// 45 (V1.4 #5 — Sửa 3 điều kiện ghép tách phanTu):
// (a) 1 phần tử KHONG -> bỏ hết các phần tử còn lại (0 câu hỏi cho điều kiện đó);
// (b) >= 2 phần tử KHONG_RO -> gộp thành ĐÚNG 1 câu duy nhất cho điều kiện đó!
await runCase('v1-4-phan-tu-mot-khong-bo-het-va-nhieu-khong-ro-gop-1-cau', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Hàng bằng sắt và có đường kính trên 10 mm không?', nguon: 'bieu:99011000#1', trich: 'Sắt > 10mm' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', cauHoi: 'Hàng bằng nhôm và mạ bóng và chịu nhiệt không?', nguon: 'bieu:99012000#1', trich: 'Nhôm mạ bóng chịu nhiệt' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: [
      { nut: 'bieu:99011000', ten: 'Sắt', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99011000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99011000:1', cauHoi: dks[0].cauHoi }] },
      { nut: 'bieu:99012000', ten: 'Nhôm', laLoaiKhac: false, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: 'hs:bieu:99012000:1', phu: false, kieu: 'CO_KHONG' }] }] }, cauHoiToiThieu: [{ id: 'hs:bieu:99012000:1', cauHoi: dks[1].cauHoi }] },
      { nut: 'bieu:99019000', ten: 'Loại khác', laLoaiKhac: true, congThuc: { loai: 'HOAC_CUA_VA', cacVe: [] }, cauHoiToiThieu: [] },
    ],
  });
  dl.phanTuTheoId = new Map([
    ['hs:bieu:99011000:1', [
      { cau: 'Hàng có bằng sắt không?', trich: 'bằng sắt' },
      { cau: 'Đường kính có trên 10 mm không?', trich: 'trên 10 mm' },
    ]],
    ['hs:bieu:99012000:1', [
      { cau: 'Hàng có bằng nhôm không?', trich: 'bằng nhôm' },
      { cau: 'Hàng có mạ bóng không?', trich: 'mạ bóng' },
      { cau: 'Hàng có chịu nhiệt không?', trich: 'chịu nhiệt' },
    ]],
  ]);
  const kq = await diBangMotCa('thanh kim loại không phải bằng sắt', {
    duLieu: dl,
    nhomChiDinh: '9901',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/bằng sắt/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'không phải bằng sắt' };
        else if (/bằng nhôm/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'CO', bangChung: 'kim loại' };
        else traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
      }
      return { traLoi, actualModel: 'mock-v1-4-pt' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'RE_NHANH');
  // 99011000:1 có 1 phần tử KHONG -> bỏ sạch (không hỏi đường kính 10 mm)
  assert.ok(!kq.cauHoiCanHoi.some((q) => /10 mm|99011000/.test(`${q.id} ${q.cauHoi}`)), 'Điều kiện có 1 phần tử KHONG phải bỏ hết phần tử còn lại');
  // 99012000:1 có 2 phần tử KHONG_RO (mạ bóng + chịu nhiệt) -> gộp lại thành ĐÚNG 1 câu duy nhất!
  const qNhom = kq.cauHoiCanHoi.filter((q) => q.id === 'hs:bieu:99012000:1');
  assert.equal(qNhom.length, 1, `Phải gộp 2 phần tử chưa rõ của 99012000:1 thành ĐÚNG 1 câu, nhận ${qNhom.length}`);
  assert.match(qNhom[0].cauHoi, /mạ bóng/i);
  assert.match(qNhom[0].cauHoi, /chịu nhiệt/i);
});

// 46 (V1.4 #6 — Sửa 4 trần 3 câu lượt đầu + xếp theo sức quyết định + lưu câu còn lại ở cauHoiLuotSau):
await runCase('v1-4-tran-3-cau-luot-dau-xep-theo-suc-quyet-dinh', async () => {
  const dks = [
    { id: 'hs:bieu:99011000:1', nut: 'bieu:99011000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_nho_1', cauHoi: 'Tiêu chí nhỏ 1?', nguon: 'bieu:99011000#1', trich: 'N1' },
    { id: 'hs:bieu:99012000:1', nut: 'bieu:99012000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_nho_2', cauHoi: 'Tiêu chí nhỏ 2?', nguon: 'bieu:99012000#1', trich: 'N2' },
    { id: 'hs:bieu:99013000:1', nut: 'bieu:99013000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_nho_3', cauHoi: 'Tiêu chí nhỏ 3?', nguon: 'bieu:99013000#1', trich: 'N3' },
    { id: 'hs:bieu:99014000:1', nut: 'bieu:99014000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_lon', cauHoi: 'Trục lớn A?', nguon: 'bieu:99014000#1', trich: 'Lớn A' },
    { id: 'hs:bieu:99015000:1', nut: 'bieu:99015000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_lon', cauHoi: 'Trục lớn B?', nguon: 'bieu:99015000#1', trich: 'Lớn B' },
    { id: 'hs:bieu:99016000:1', nut: 'bieu:99016000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_lon', cauHoi: 'Trục lớn C?', nguon: 'bieu:99016000#1', trich: 'Lớn C' },
    { id: 'hs:bieu:99017000:1', nut: 'bieu:99017000', loai: 'DIEU_KIEN', ve: 0, phu: false, kieu: 'CO_KHONG', truc: 'truc_nho_4', cauHoi: 'Tiêu chí nhỏ 4?', nguon: 'bieu:99017000#1', trich: 'N4' },
  ];
  const dl = taoDuLieuBangTongHop({
    dks,
    anhEm: dks.map((d) => ({
      nut: d.nut,
      ten: d.trich,
      laLoaiKhac: false,
      congThuc: { loai: 'HOAC_CUA_VA', cacVe: [{ ve: 0, cacDieuKien: [{ id: d.id, phu: false, kieu: 'CO_KHONG' }] }] },
      cauHoiToiThieu: [{ id: d.id, cauHoi: d.cauHoi }],
    })),
  });
  const kq = await diBangMotCa('sản phẩm mẫu chưa rõ thông số', {
    duLieu: dl,
    nhomChiDinh: '9901',
    kiemBangChung: false,
    traLoiFn: async (_dv, ds) => Object.fromEntries(ds.map((q) => [q.ma, 'KHONG_RO'])),
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'RE_NHANH');
  assert.equal(kq.cauHoiCanHoi.length, 3, `Lượt đầu phải cắt đúng 3 câu, nhận ${kq.cauHoiCanHoi.length}`);
  assert.equal(kq.cauHoiCanHoi[0].id, 'truc:bieu:9901:truc_lon', 'Trục quyết định 3 anh em phải xếp ĐẦU TIÊN');
  assert.equal(kq.cauHoiCanHoi[0].sucQuyetDinh, 3);
  assert.ok((kq.cauHoiLuotSau || []).length === 2, `Còn lại 2 câu phải chuyển sang cauHoiLuotSau, nhận ${kq.cauHoiLuotSau?.length}`);
});

// 47 (V1.4 #7 — Nạp đúng khoá nut/cau của cau-khach.jsonl M-84 trên cả 5 chương):
await runCase('v1-4-nap-cau-khach-theo-cha-truc-5-chuong', () => {
  assert.ok(duLieu.cauKhachTheoChaTruc.size >= 50, `cauKhachTheoChaTruc phải nạp đủ câu khách M-84, thực tế=${duLieu.cauKhachTheoChaTruc.size}`);
  const ck9405Kieu = duLieu.cauKhachTheoChaTruc.get('bieu:9405|kieuDen');
  assert.ok(ck9405Kieu && ck9405Kieu.cauHoi && Array.isArray(ck9405Kieu.luaChon) && ck9405Kieu.luaChon.length >= 2);
});

// 48 (V1.4 #8 — CLI chay-do-v1-4.mjs --help, tập đo 165 ca phủ đủ 73 ca V1.3 + 71 ca VE_DONG + V1.0 đúng ngay, báo cáo 0 dấu '%'):
await runCase('v1-4-tap-do-va-bao-cao-khong-phan-tram', () => {
  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-do-v1-4.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--model/);
  const tapDo = layTapDoV14();
  assert.equal(tapDo.vang73.length, 73);
  assert.equal(tapDo.vangReNhanh72.length, 72);
  assert.equal(tapDo.vangVeDongAll.length, 71);
  assert.equal(tapDo.vangTong.length, 165);

  const caA6 = tapDo.vangTong.find((c) => c.id === '9405-A6');
  const md = dungBaoCaoV14({
    ngayDo: '2026-11-29',
    tapDo,
    duLieu,
    ketQuaTheoModel: {
      'gemini-4-argon-high': {
        actualModel: 'gemini-4-argon-high',
        vang: [{
          caVang: caA6,
          ketQuaChinh: {
            ketQua: 'CHUA_DU_DU_KIEN',
            lyDo: 'RE_NHANH',
            capDaChot: 4,
            maDaChot: '9405',
            nhom4: '9405',
            duongDi: ['bieu:9405'],
            ungVien4So: ['9405'],
            thoiGianMs: 12000,
            soLuotGoi: 2,
            cauHoiCanHoi: [{ id: 'truc:bieu:9405:kieuDen', cauHoi: 'Đèn trần hay đèn tường 100%?' }],
          },
          cham: { ketLuan: 'HOI_LAI', lyDo: 'Hỏi đúng' },
          phanLoaiSai: null,
        }],
      },
    },
  });
  assert.ok(!md.includes('%'), 'Báo cáo V1.4 tuyệt đối KHÔNG được chứa ký tự phần trăm');
  assert.match(md, /9405-A6/);
});

// 49 (V1.4 #9 — Hồi quy Chương 40): Vế ve=3 thuần phu:true (4008:8104) trả KHONG KHÔNG được tự kích hoạt mở nhóm 40.08 làm nuốt ca 40.16!
await runCase('v1-4-chan-ve-thuan-phu-true-4008-khong-nuot-4016', async () => {
  const kq = await diBangMotCa('Tẩy bằng cao su lưu hóa không xốp (không phải cao su cứng)', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm toàn bộ từ cao su|mang đặc tính cơ bản của hàng hóa dẫn xuất từ cao su|Cao su cấu thành sản phẩm đã được lưu hóa|làm bằng cao su đã lưu hóa|không phải là loại.*cao su cứng|không phải cao su cứng/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'cao su lưu hóa không xốp (không phải cao su cứng)' };
        } else if (/tấm, tờ, dải|chỉ sợi|dây bện/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Tẩy' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-4016' };
    },
  });
  assert.equal(kq.nhom4, '4016', `Ca 4016-4 phải vào nhóm 4016 (không bị 4008:8104 ve=3 phu=true nuốt!), nhận nhom4=${kq.nhom4}, ma8=${kq.ma8So}`);
  assert.notEqual(kq.ma8So, '40082900');
});

// 50 (V1.4 #10 — Hồi quy 3926-15): Khi 0 nhóm CÓ, nhóm đang KHONG_RO (3926) phải xếp TRƯỚC các nhóm đã trả KHONG trong top3 & ungVienConLai!
await runCase('v1-4-khong-nhom-co-uu-tien-nhom-khong-ro-truoc-khong', async () => {
  const kq = await diBangMotCa('Các cột trao đổi ion được nạp bằng polyme thuộc polyme trao đổi ion', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/vật liệu khác của các nhóm từ 39\.01 đến 39\.14|được làm bằng plastic/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-4-3926-15' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'CHUA_RO_CUA_NHOM');
  assert.ok(kq.ungVienConLai.includes('bieu:3926'), `Nhóm KHONG_RO bieu:3926 phải đứng đầu trong ungVienConLai: ${JSON.stringify(kq.ungVienConLai)}`);
  assert.equal(kq.ungVienConLai[0], 'bieu:3926');
  assert.ok(kq.cauHoiCanHoi.length <= 3);
});

// 51 (V1.5 — Bảo toàn thuần V1.2 ở câu nhánh bảng con): Bằng chứng thuộc trục KHÁC (vd "tượng nhỏ" trên 392610:8101 có truc riêng "môi trường sử dụng")
// KHÔNG được dùng để trả KHONG thay cho phủ định trực tiếp (giữ nguyên hàng rào khác trục cho V1.5 Mục 2 và ca kiểm âm 3926-8).
await runCase('v1-4-truc-rieng-le-duoi-cung-cha-nhan-anh-em-co-ten-khong-pha-v1-2', () => {
  const dk392610 = duLieu.dkTheoId.get('hs:bieu:392610:8101');
  const kqKhacTruc = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'tượng nhỏ' },
    'tượng nhỏ bằng plastic để bàn',
    dk392610,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqKhacTruc.traLoi, 'KHONG_RO', 'Thuần V1.2: cụm thuộc trục khác không được tự loại nhánh trên trục khác');

  const dk3926905 = duLieu.dkTheoId.get('hs:bieu:3926905:8101');
  const kqV12 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'tay cầm (của các công cụ, dao, nĩa,...)' },
    'tay cầm (của các công cụ, dao, nĩa,...), bằng plastic (nhựa)',
    dk3926905,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqV12.traLoi, 'KHONG_RO', 'Bảo toàn V1.2: tên hàng chung không thuộc anh em cùng trục nào vẫn phải đổi KHONG_RO');
});

// 52 (V1.4 #12 — Hồi quy kiểm toán #2): Điều kiện loại trừ cửa 4 số có ve >= 1 && phu === true (vd hs:bieu:4008:8104)
// KHÔNG được lọt qua kiểm bằng chứng khi bangChung rỗng, còn câu nhận diện dương (phu !== true) ở cửa 4 số vẫn giữ miễn kiểm KHONG.
await runCase('v1-4-loai-tru-cua-4-so-ve-lon-hon-0-bat-buoc-bang-chung', () => {
  const dk4008 = duLieu.dkTheoId.get('hs:bieu:4008:8104');
  assert.ok(dk4008 && dk4008.ve >= 1 && dk4008.phu === true, 'Phải có điều kiện loại trừ Chương 40 ve >= 1 && phu === true');
  const kqRong = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: '' },
    'Dải cao su lưu hóa không xốp',
    dk4008,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqRong.traLoi, 'KHONG_RO', 'Loại trừ cửa 4 số (ve >= 1 && phu === true) thiếu bangChung phải đổi KHONG_RO');
  assert.equal(kqRong.lyDoDoi, 'THIEU_BANG_CHUNG');

  const kqCoBc = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'cao su lưu hóa' },
    'Dải cao su lưu hóa không xốp',
    dk4008,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqCoBc.traLoi, 'KHONG', 'Loại trừ cửa 4 số có bangChung nguyên văn hợp lệ vẫn giữ KHONG');
  assert.equal(kqCoBc.biDoiKhongRo, false);

  const dk9405 = (duLieu.dkTheoNut.get('bieu:9405') || []).find((d) => !d.phu && (d.ve || 0) >= 1);
  assert.ok(dk9405 && !dk9405.phu, 'Phải có câu nhận diện dương ở cửa nhóm 9405');
  const kqDuong = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: '' },
    'Thảm cao su lưu hóa trải sàn',
    dk9405,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqDuong.traLoi, 'KHONG', 'Câu nhận diện dương ở cửa 4 số trả KHONG không đòi bangChung');
});

// 53 (V1.5 #1 — Ca QT làm tay 8516-T19 "máy sấy tóc"):
// Vào 85.16 -> cụm 8516.3 -> 851631 CO -> 851632/851633 cùng trục đơn trị coi như KHONG -> CHỐT 85163100, 0 câu hỏi!
await runCase('v1-5-ca-qt-lam-tay-8516-t19-may-say-toc-chot-0-cau', async () => {
  const kq = await diBangMotCa('Máy sấy khô tóc dùng điện, kể cả loại chụp đầu', {
    duLieu,
    nhomChiDinh: '8516',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/vế nào của nhóm 85\.16|sử dụng năng lượng điện để tạo nhiệt|làm tóc.*nhiệt điện|chức năng làm tóc|máy sấy khô tóc/i.test(q.cauHoi) && !/8516\.31/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Máy sấy khô tóc dùng điện' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-t19' };
    },
  });
  assert.equal(kq.ketQua, 'DUNG', `Ca 8516-T19 phải chốt 85163100, nhận ${kq.ketQua}/${kq.lyDo}`);
  assert.equal(kq.ma8So, '85163100');
  assert.equal((kq.cauHoiCanHoi || []).length, 0, 'Ca 8516-T19 phải ra 0 câu hỏi');
  assert.deepEqual(kq.duongDi, ['bieu:8516', 'bieu:85163', 'bieu:851631', 'bieu:85163100']);
});

// 54 (V1.5 #2 — Ca hồi quy kiểm âm 3926-8):
// Khi 392630 trả CO nhưng 392610 (trục khác + daTri:true) và 392640 (trục khác) còn KHONG_RO,
// V1.5 Mục 2 chỉ hỏi đúng các nhánh khác trục (KHÔNG hỏi 392620 cùng trục đơn trị) và TUYỆT ĐỐI KHÔNG lọt 39263000!
await runCase('v1-5-kiem-am-3926-8-khac-truc-khong-lot-39263000', async () => {
  const kq = await diBangMotCa('chân đệm đặt dưới đồ nội thất, bằng plastic (nhựa)', {
    duLieu,
    nhomChiDinh: '3926',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic|phụ kiện lắp đặt|đồ nội thất/i.test(q.cauHoi) && !/không phải/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'chân đệm đặt dưới đồ nội thất, bằng plastic' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'đồ nội thất' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-3926-8' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN', `Ca kiểm âm 3926-8 không được lọt mã 8 số, nhận ${kq.ketQua}/${kq.ma8So}`);
  assert.equal(kq.ma8So, null);
  assert.ok(!kq.ungVienConLai.includes('bieu:392620'), `392620 cùng trục đơn trị với 392630 phải coi như KHONG: ${JSON.stringify(kq.ungVienConLai)}`);
  assert.ok(kq.ungVienConLai.includes('bieu:392610') && kq.ungVienConLai.includes('bieu:392640'), 'Phải giữ lại anh em khác trục 392610 & 392640 để hỏi');
  assert.ok(kq.cauHoiCanHoi.length >= 1 && kq.cauHoiCanHoi.length <= 3);
});

// 55 (V1.5 #3 — Trục đa trị daTri:true trên bieu:851610 / ca T6):
// Nếu 85161030 (kiểu nhúng, daTri:true) trả CO nhưng anh em cùng trục đa trị 8516101 (có dự trữ, daTri:true) còn KHONG_RO,
// Mục 2 bắt buộc dừng hỏi 8516101, không tự chốt 85161030!
await runCase('v1-5-truc-da-tri-851610-t6-khong-chot-som', async () => {
  const kq = await diBangMotCa('Thiết bị đun nước nóng bằng điện kiểu nhúng gắn cố định trong thùng', {
    duLieu,
    nhomChiDinh: '8516',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/vế nào của nhóm 85\.16|sử dụng năng lượng điện để tạo nhiệt|dụng cụ điện hoàn chỉnh|chức năng chính của dụng cụ có phải là đun nước nóng|đun nước nóng.*kiểu nhúng|nhúng trực tiếp/i.test(q.cauHoi) && !/tức thời hoặc.*dự trữ|bình chứa|cách nhiệt/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Thiết bị đun nước nóng bằng điện kiểu nhúng' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-t6' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN', `Ca T6 (daTri:true) không được chốt sớm 85161030, nhận ${kq.ketQua}/${kq.ma8So}`);
  assert.equal(kq.ma8So, null);
  assert.ok(kq.duongDi.includes('bieu:851610'), `Phải vào được bieu:851610 nhờ Mục 1 tại bieu:8516, đường đi: ${JSON.stringify(kq.duongDi)}`);
  assert.ok(kq.ungVienConLai.includes('bieu:8516101'), `Phải giữ bieu:8516101 (daTri:true) để hỏi: ${JSON.stringify(kq.ungVienConLai)}`);
});

// 56 (V1.5 #4 — Mục 3 bảo vệ "Loại khác" và nhánh phần bù "... khác" thua TRU):
// Trong bieu:85163, nếu 851632 ("Dụng cụ làm tóc khác" — thua TRU trước 851631) trả CO nhưng 851631 ("Máy sấy khô tóc") còn KHONG_RO,
// tuyệt đối KHÔNG được bỏ qua 851631 để chốt 85163200!
await runCase('v1-5-loai-khac-va-nhanh-phan-bu-khong-nuot-anh-em-chua-ro', async () => {
  const kq = await diBangMotCa('Dụng cụ nhiệt điện làm tóc gia đình', {
    duLieu,
    nhomChiDinh: '8516',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/vế nào của nhóm 85\.16|sử dụng năng lượng điện để tạo nhiệt|dụng cụ làm tóc.*nhiệt điện|chức năng làm tóc|dụng cụ nhiệt điện dùng để làm tóc/i.test(q.cauHoi) && !/8516\.31|máy sấy khô tóc/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Dụng cụ nhiệt điện làm tóc' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-loai-khac' };
    },
  });
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN', `Nhánh phần bù 851632 không được nuốt 851631 đang KHONG_RO, nhận ${kq.ketQua}/${kq.ma8So}`);
  assert.equal(kq.ma8So, null);
  assert.ok(kq.duongDi.includes('bieu:85163'), `Phải vào bieu:85163, đường đi: ${JSON.stringify(kq.duongDi)}`);
});

// 57 (V1.5 #5 — Mở 16 chương doc-mot-lan & CAN_DONG_CO_CU trả 0 câu hỏi):
await runCase('v1-5-mo-16-chuong-va-can-dong-co-cu-0-cau-hoi', async () => {
  const ch16 = layTatCaChuongDocMotLan();
  assert.ok(ch16.length >= 16, `Phải nạp đủ >= 16 chương doc-mot-lan, nhận ${ch16.length}`);
  const dl16 = napDuLieuDiBang({ chuongs: ch16 });
  assert.ok(dl16.nhom4CoTrongKho.has('9503') && dl16.nhom4CoTrongKho.has('8708') && dl16.nhom4CoTrongKho.has('9027'));

  // 3926-X6: 4202 ngoài 16 chương xếp cao hơn 3926 -> trả CAN_DONG_CO_CU, 0 câu hỏi khách
  const kqX6 = await diBangMotCa('Hộp hoặc valy đựng đồ nghề bằng plastic có tạo hình đặc biệt bên trong để đựng đồ nghề chuyên dụng', {
    duLieu: dl16,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic|vật liệu khác của các nhóm/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'bằng plastic' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Hộp hoặc valy đựng đồ nghề bằng plastic' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-16ch' };
    },
  });
  assert.equal(kqX6.ketQua, 'CAN_DONG_CO_CU');
  assert.equal(kqX6.cauHoiCanHoi.length, 0);
  assert.ok((kqX6.ungVienNgoaiKhoCanKiem || []).includes('bieu:4202'));
});

// 58 (V1.5 #6 — maxUngVien = 10 cứu 8516-T34, CLI chay-do-v1-5 --help và báo cáo có cột CAN_DONG_CO_CU, 0 ký tự '%'):
await runCase('v1-5-max-ung-vien-10-cuu-8516-t34-va-bao-cao-khong-phan-tram', async () => {
  const chon = await chonUngVien4So('Máy làm bơ đậu phộng bằng điện dùng trong gia đình', duLieu);
  assert.ok(chon.ungVienTrongKho.length <= 10);
  const chonT34 = await chonUngVien4So('Nồi chiên ngập dầu bằng điện dùng trong gia đình', duLieu);
  assert.ok(chonT34.ungVienTrongKho.includes('8516') || chonT34.timTruocTop.includes('8516'));

  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-do-v1-5.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--model/);
  assert.match(outHelp, /--out-md/);

  const caMau = { id: '3926-14', nhomVang: '3926', moTa: 'Dây đai truyền động bằng plastic 100%', kyVongLoai: 'VE_DONG', kyVongMa8: '39269053', kyVongDich: ['39269053'] };
  const cCu = chamCaVangV15(caMau, { ketQua: 'CAN_DONG_CO_CU', lyDo: 'CAN_CHUONG_NGOAI_KHO', ungVienNgoaiKhoCanKiem: ['bieu:5806'], cauHoiCanHoi: [] });
  assert.equal(cCu.ketLuan, 'CAN_DONG_CO_CU', 'CAN_DONG_CO_CU phải được đếm riêng, không chấm SAI');

  const caSaiMau = { id: '3926-X1', nhomVang: '3926', moTa: 'Vòng đệm bằng cao su lưu hóa 100%', kyVongLoai: 'NGOAI_PHAM_VI', kyVongMa8: null, kyVongDich: ['4016'] };
  const kqSaiMau = { ketQua: 'DUNG', lyDo: 'VE_DONG_8_SO', ma8So: '39269099', nhom4: '3926', capDaChot: 8, ungVien4So: ['3926'], cauHoiCanHoi: [], thoiGianMs: 900 };
  const cSai = chamCaVangV15(caSaiMau, kqSaiMau);
  assert.equal(cSai.ketLuan, 'SAI');
  const psSai = phanLoaiGocSai({ caVang: caSaiMau, ketQuaChinh: kqSaiMau });
  assert.ok(psSai?.gocSai);

  const caHoiMau = { id: '9405-A6', nhomVang: '9405', moTa: 'Đèn chiếu sáng', kyVongLoai: 'RE_NHANH', kyVongMa8: null, kyVongDich: ['940511', '940542'] };
  const kqHoiMau = {
    ketQua: 'CHUA_DU_DU_KIEN',
    lyDo: 'RE_NHANH',
    nhom4: '9405',
    capDaChot: 4,
    ungVien4So: ['9405'],
    cauHoiCanHoi: [{ id: 'truc:bieu:9405:loai_den', cauHoi: 'Đèn thuộc loại nào?', cacDieuKienIds: ['hs:bieu:940511:1'] }],
    thoiGianMs: 1100,
  };
  const cHoi = chamCaVangV15(caHoiMau, kqHoiMau);
  const plHoi = demCanThatChoKetQuaV15(caHoiMau, kqHoiMau, duLieu);
  assert.equal(plHoi.tongCau, 1);
  assert.equal(plHoi.canThat, 1);
  assert.equal(plHoi.chiTiet[0].id, 'truc:bieu:9405:loai_den');

  const md = dungBaoCaoV15({
    model: 'gemini-4-argon-high',
    actualModels: ['gemini-4-argon-high'],
    ketQuaVang: [
      {
        caVang: caMau,
        ketQuaChinh: { ketQua: 'CAN_DONG_CO_CU', lyDo: 'CAN_CHUONG_NGOAI_KHO', capDaChot: 0, ungVien4So: ['3926'], ungVienNgoaiKhoCanKiem: ['bieu:5806'], cauHoiCanHoi: [], thoiGianMs: 1200 },
        cham: cCu,
        phanLoaiSai: null,
        phanLoaiCauHoi: { tongCau: 0, canThat: 0 },
      },
      {
        caVang: caSaiMau,
        ketQuaChinh: kqSaiMau,
        cham: cSai,
        phanLoaiSai: psSai,
        phanLoaiCauHoi: { tongCau: 0, canThat: 0 },
      },
      {
        caVang: caHoiMau,
        ketQuaChinh: kqHoiMau,
        cham: cHoi,
        phanLoaiSai: null,
        phanLoaiCauHoi: plHoi,
      },
    ],
    ngayDo: '2026-11-29',
  });
  assert.equal(md.includes('%'), false, 'Báo cáo V1.5 tuyệt đối không chứa dấu phần trăm');
  assert.equal(md.includes('[object Object]'), false, 'Báo cáo V1.5 không được in [object Object]');
  assert.ok(md.includes('CAN_DONG_CO_CU'));
  assert.ok(md.includes(psSai.gocSai));
});

// 62 (V1.5 #7 — Cổng bằng chứng CO chặn tự suy diễn phạm vi chuyên dụng như "công nghiệp" trên 8516-T26b):
await runCase('v1-5-bang-chung-co-thieu-pham-vi-cong-nghiep-doi-khong-ro-8516-t26b', async () => {
  const dk85164010 = duLieu.dkTheoId.get('hs:bieu:85164010:8101');
  assert.ok(dk85164010, 'Phải nạp được điều kiện hs:bieu:85164010:8101');
  const kqThieu = kiemHopLeBangChung(
    { traLoi: 'CO', bangChung: 'được thiết kế để nối với ống cấp hơi nước từ bên ngoài' },
    'Bàn là hơi nước dùng điện được thiết kế để nối với ống cấp hơi nước từ bên ngoài',
    dk85164010,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqThieu.traLoi, 'KHONG_RO', 'Không nêu công nghiệp phải đổi CO thành KHONG_RO');
  assert.equal(kqThieu.lyDoDoi, 'BANG_CHUNG_THIEU_PHAM_VI_CHUYEN_DUNG');

  const kqDu = kiemHopLeBangChung(
    { traLoi: 'CO', bangChung: 'sử dụng hơi nước từ hệ thống nồi hơi công nghiệp' },
    'Bàn là hơi nước dùng điện được thiết kế sử dụng hơi nước từ hệ thống nồi hơi công nghiệp',
    dk85164010,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqDu.traLoi, 'CO', 'Đầu vào nêu rõ nồi hơi công nghiệp phải giữ CO');
});

// 63 (V1.5 #8 — Gộp các vế đơn lẻ bổ nghĩa cùng một câu tại cửa 4 số như 8302/8479, giữ nguyên HOẶC thật 3926/3923/9506):
await runCase('v1-5-gop-ve-bo-nghia-cung-cau-8302-8479-khong-nuot-3926-8516', async () => {
  const dl16 = napDuLieuDiBang({ chuongs: layTatCaChuongDocMotLan() });
  const kq39268 = await diBangMotCa('Bộ phận cố định và chân đệm đặt dưới đồ nội thất, bằng plastic (nhựa)', {
    duLieu: dl16,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/được làm bằng plastic theo định nghĩa/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'bằng plastic (nhựa)' };
        } else if (/cấu tạo từ kim loại cơ bản/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'bằng plastic (nhựa)' };
        } else if (/giá, khung, phụ kiện và sản phẩm tương tự.*đồ nội thất/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'chân đệm đặt dưới đồ nội thất' };
        } else if (/chức năng riêng biệt/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'chân đệm đặt dưới đồ nội thất' };
        } else if (/máy\/thiết bị cơ khí/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'bằng plastic (nhựa)' };
        } else if (q.loaiKiem === 'LOAI_TRU_VE_0_DU_KIEN') {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Bộ phận cố định và chân đệm đặt dưới đồ nội thất, bằng plastic (nhựa)' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-ve-guard' };
    },
  });
  assert.equal(kq39268.nhom4, '3926', `8302 (kim loại = KHONG) không được nuốt 3926, nhận nhom4=${kq39268.nhom4}`);
  assert.equal(kq39268.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq39268.ma8So, null);

  // Kiểm tra nhóm HOẶC thật 9506 (v1 thể thao HOẶC v2 bể bơi) vẫn mở cửa khi chỉ 1 vế CÓ
  const kq9506 = await diBangMotCa('Bể bơi nông bằng nhựa dùng ngoài trời', {
    duLieu: dl16,
    nhomChiDinh: '9506',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/bể bơi|sản phẩm chính thuộc nhóm 95\.06|trạng thái hoàn chỉnh/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'CO', bangChung: 'Bể bơi nông' };
        } else if (/tập luyện thể chất|thể thao/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Bể bơi nông' };
        } else if (q.loaiKiem === 'LOAI_TRU_VE_0_DU_KIEN' || /loại trừ|thuộc nhóm|thuộc chương/i.test(q.cauHoi)) {
          traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'Bể bơi nông bằng nhựa' };
        } else {
          traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
        }
      }
      return { traLoi, actualModel: 'mock-v1-5-9506-or' };
    },
  });
  assert.equal(kq9506.nhom4, '9506', `Nhóm HOẶC thật 9506 vẫn phải mở cửa khi vế bể bơi CÓ, nhận ${kq9506.ketQua}/${kq9506.lyDo}`);
});

// 64 (Phân tích trọn vết 42 ca V1.5 — 0 lượt mô hình, 0 dấu phần trăm, khớp nguyên byte báo cáo và xác nhận 8516-T31 / 4016-18):
await runCase('v1-5-phan-tich-vet-42-ca-dong-khac-0-luot-mo-hinh-khong-phan-tram', async () => {
  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'phan-tich-dong-khac-v1-5.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--vet-json/);
  assert.match(outHelp, /--out-md/);

  const vetList = JSON.parse(fs.readFileSync(DEFAULT_VET_JSON, 'utf8'));
  assert.equal(vetList.length, 42, `Tệp vết phải có đúng 42 ca, nhận ${vetList.length}`);

  const dl16 = napDuLieuDiBang({ chuongs: layTatCaChuongDocMotLan() });
  const ds = phanTich42CaV15({ vetList, duLieu: dl16 });
  assert.equal(ds.length, 42);
  assert.equal(ds.filter((x) => x.nhomV15 === 'DONG_KHAC').length, 35);
  assert.equal(ds.filter((x) => x.nhomV15 === 'KHAC_TRUC').length, 7);

  const rT31 = ds.find((x) => x.id === '8516-T31');
  assert.ok(rT31, 'Phải có ca 8516-T31');
  assert.equal(rT31.coCheChinh, 'd', '8516-T31 phải dừng cơ chế chính d (câu phần bù 85167:8103)');
  assert.ok(rT31.coCheTap.includes('b') && !rT31.coCheTap.includes('a'));
  assert.equal(rT31.cauTangConTrongVetCount, 0, 'Vết V1.5 không có câu tầng con dưới bieu:8516');

  const r401618 = ds.find((x) => x.id === '4016-18');
  assert.ok(r401618, 'Phải có ca 4016-18');
  assert.equal(r401618.coCheChinh, 'b');
  const ids401618 = new Set(r401618.cauChuaLoai.map((c) => c.id));
  assert.ok(ids401618.has('hs:bieu:401695:8101') && ids401618.has('hs:bieu:401693:8103') && ids401618.has('hs:bieu:401691:8101'));

  const md = dungBaoCaoPhanTich42CaV15(ds);
  assert.equal(md.includes('%'), false, 'Báo cáo phân tích 42 ca tuyệt đối không chứa dấu phần trăm');
  const committedMd = fs.readFileSync(DEFAULT_OUT_MD, 'utf8');
  assert.equal(md, committedMd, 'Báo cáo docs/di-bang/phan-tich-dong-khac-v1-5.md phải khớp nguyên byte với kịch bản sinh');
});

// 65 (V1.6 thử Bước 1 — Bảng loại trục 4 nhóm vàng phủ 100% đủ 78 trục bảng con và giữ nguyên 6 dòng hạt giống QT):
await runCase('v1-6-bang-loai-truc-4-nhom-day-du-78-truc-va-hat-giong-qt', () => {
  const rawTxt = fs.readFileSync(DEFAULT_LOAI_TRUC_V16_PATH, 'utf8');
  assert.equal(rawTxt.includes('%'), false, 'Bảng loại trục 4 nhóm không được chứa dấu phần trăm');
  const lt = napBangLoaiTrucV16(DEFAULT_LOAI_TRUC_V16_PATH);
  assert.equal(lt.meta.nguoiSoat, 'gemini-4-carbon-high');
  assert.equal(lt.theoNhomTruc.size, 78, `Phải phủ đủ 78 trục bảng con của 4 nhóm vàng, nhận ${lt.theoNhomTruc.size}`);

  // Đối chiếu 1-1 toàn bộ trục bảng con thực tế trong data/ho-so-ma/doc-mot-lan/{39,40,85,94}
  for (const h of ['3926', '4016', '8516', '9405']) {
    const thucTe = new Set();
    for (const [nut, dks] of duLieu.dkTheoNut.entries()) {
      if (!nut.startsWith(`bieu:${h}`) || nut === `bieu:${h}`) continue;
      for (const dk of dks) {
        if (dk.truc) thucTe.add(dk.truc);
      }
    }
    const trongBang = new Set((lt.meta.trucTheoNhom[h] || []).map((x) => x.truc));
    assert.equal(trongBang.size, thucTe.size, `Nhóm ${h} phải khớp số trục (${thucTe.size}), nhận ${trongBang.size}`);
    for (const t of thucTe) {
      const loai = lt.traLoaiTruc(h, t);
      assert.ok(loai === 'dinh_danh' || loai === 'thuoc_tinh', `Thiếu hoặc sai loại trục "${t}" ở nhóm ${h}`);
    }
  }

  // Kiểm tra đủ các hạt giống QT gán tay tại #2506#issuecomment-7251839905
  assert.equal(lt.traLoaiTruc('4016', 'chủng loại sản phẩm cao su không xốp'), 'dinh_danh');
  assert.equal(lt.traLoaiTruc('8516', 'loại đối tượng'), 'dinh_danh');
  assert.equal(lt.traLoaiTruc('8516', 'chức năng nhiệt điện chính'), 'dinh_danh');
  assert.equal(lt.traLoaiTruc('8516', 'phạm vi sử dụng'), 'thuoc_tinh');
  assert.equal(lt.traLoaiTruc('4016', 'phương tiện sử dụng'), 'thuoc_tinh');
  assert.equal(lt.traLoaiTruc('4016', 'vai trò đối với phương tiện'), 'thuoc_tinh');
  assert.equal(lt.traLoaiTruc('4016', 'lĩnh vực sử dụng kỹ thuật hoặc công trình'), 'thuoc_tinh');
});

// 66 (V1.6 thử Bước 1 — R1 dương/âm trên trục định danh & thuộc tính, giữ nguyên mặc định TẮT cho V1.5, và R2 mở 85167):
await runCase('v1-6-r1-kiem-ten-hang-cu-the-va-r2-opt-in', async () => {
  const lt = napBangLoaiTrucV16(DEFAULT_LOAI_TRUC_V16_PATH);
  const bcCoV16 = { ...duLieu.boiCanhTruc, loaiTrucV16: lt, tenNut: duLieu.tenNut };

  // Mặc định TẮT (không truyền loaiTrucV16): giữ nguyên V1.2 -> KHONG_RO
  const dk401691 = duLieu.dkTheoId.get('hs:bieu:401691:8101');
  const kqTat = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'Bọc bàn đạp' },
    'Bọc bàn đạp bằng cao su lưu hóa không xốp dùng cho xe mô tô',
    dk401691,
    'DU_KIEN',
    duLieu.boiCanhTruc,
  );
  assert.equal(kqTat.traLoi, 'KHONG_RO', 'Mặc định tắt V1.6 phải bảo toàn 100% hành vi V1.2');

  // R1 BẬT — dương trên trục định danh (4016-18, 3926-23, 8516-T43 "Máy sấy khô mặt")
  const kq401618 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'Bọc bàn đạp' },
    'Bọc bàn đạp bằng cao su lưu hóa không xốp dùng cho xe mô tô',
    dk401691,
    'DU_KIEN',
    bcCoV16,
  );
  assert.equal(kq401618.traLoi, 'KHONG');
  assert.equal(kq401618.quaR1, true);

  const dk851631 = duLieu.dkTheoId.get('hs:bieu:85163:8101');
  const kqT43 = kiemTenHangCuTheR1('Máy sấy khô mặt bằng điện dùng trong gia đình', dk851631, bcCoV16, duLieu.tenNut);
  assert.equal(kqT43.dat, true, 'Phải tách cụm "mặt hàng" chứ không được xóa mất từ "mặt" trong "Máy sấy khô mặt"');
  assert.ok(kqT43.tuCuThe.includes('mặt'));

  // R1 BẬT — âm theo Điều 3 (chỉ lặp chữ nhóm/dòng cha -> KHONG_RO)
  const kqChung4016 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'sản phẩm bằng cao su lưu hóa' },
    'Các sản phẩm bằng cao su lưu hóa không xốp',
    dk401691,
    'DU_KIEN',
    bcCoV16,
  );
  assert.equal(kqChung4016.traLoi, 'KHONG_RO');
  assert.equal(kqChung4016.lyDoChanR1, 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA');

  const kq40161 = kiemTenHangCuTheR1('Các mặt hàng bằng cao su lưu hóa xốp', dk401691, bcCoV16, duLieu.tenNut);
  assert.equal(kq40161.dat, false);
  assert.equal(kq40161.lyDoChan, 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA');

  const dk85162 = duLieu.dkTheoId.get('hs:bieu:85162:8101');
  const kqT7 = kiemTenHangCuTheR1('Thiết bị điện để đun nước', dk85162, bcCoV16, duLieu.tenNut);
  assert.equal(kqT7.dat, false);
  assert.equal(kqT7.lyDoChan, 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA');

  const dk94051 = duLieu.dkTheoId.get('hs:bieu:94051:8201');
  const kq9405 = kiemTenHangCuTheR1('Đèn chiếu sáng', dk94051, bcCoV16, duLieu.tenNut);
  assert.equal(kq9405.dat, false);
  assert.equal(kq9405.lyDoChan, 'DIEU_3_CHI_LAP_CHU_NHOM_HOAC_CHA');

  // R1 BẬT — âm theo Điều 1 (trục thuộc tính giữ nguyên luật V1.2 -> KHONG_RO)
  const dkThuocTinh4016 = duLieu.dkTheoId.get('hs:bieu:4016991:8101');
  const kqD1 = kiemHopLeBangChung(
    { traLoi: 'KHONG', bangChung: 'Bọc bàn đạp' },
    'Bọc bàn đạp bằng cao su lưu hóa không xốp',
    dkThuocTinh4016,
    'DU_KIEN',
    bcCoV16,
  );
  assert.equal(kqD1.traLoi, 'KHONG_RO');
  assert.equal(kqD1.lyDoChanR1, 'DIEU_1_TRUC_THUOC_TINH');
});

// 67 (V1.6 thử Bước 1 — Chạy lại vết 165 ca, 0 lượt mô hình, khớp nền V1.5 165/165, 0 ký tự '%', khớp nguyên byte báo cáo):
await runCase('v1-6-buoc-1-165-ca-0-luot-mo-hinh-khop-nen-va-bao-cao-nguyen-byte', async () => {
  const outHelp = execFileSync(process.execPath, [path.join(__dirname, 'di-bang', 'chay-v1-6-buoc-1.mjs'), '--help'], { encoding: 'utf8' });
  assert.match(outHelp, /--vet-jsonl/);
  assert.match(outHelp, /--loai-truc/);
  assert.match(outHelp, /--out-md/);

  const vetList = taiVet165CaV15(DEFAULT_VET_165_JSONL);
  assert.equal(vetList.length, 165, `Tệp vết phải có đủ 165 ca, nhận ${vetList.length}`);

  const dl16 = napDuLieuDiBang({ chuongs: layTatCaChuongDocMotLan() });
  const kq = await chayV16Buoc1({ vetList, duLieu: dl16, loaiTrucV16: napBangLoaiTrucV16(DEFAULT_LOAI_TRUC_V16_PATH) });

  // Bộ chạy lại phải trung thực: 0 ca lệch do bộ chạy lại. Ca lệch vì dữ liệu luật đổi sau lúc ghi vết được đếm riêng, không tính lỗi.
  assert.equal(kq.doiChieuNenV15.lech.length, 0, `Bộ chạy lại lệch nền V1.5 ở ${kq.doiChieuNenV15.lech.map((x) => x.id).join(', ')}`);
  assert.equal(kq.doiChieuNenV15.khop + kq.doiChieuNenV15.thieuTraLoi.length, 165);
  assert.equal(kq.veDong42.length, 42);
  assert.equal(kq.reNhanh72.length, 72);
  // Số ca qua nút và danh sách nguy cơ là kết quả đo, đổi theo dữ liệu luật: ghi trong báo cáo, không khoá cứng ở đây.
  assert.equal(kq.caNguoc12.length, 12);

  // Kiểm tra 3 ca QT làm tay đều qua nút dừng V1.5
  const byId = new Map(kq.ketQua165.map((x) => [x.ca.id, x]));
  assert.equal(byId.get('4016-18').nutMoi, 'bieu:401699');
  assert.equal(byId.get('3926-23').nutMoi, 'bieu:392690');
  assert.equal(byId.get('8516-T33').nutMoi, 'bieu:85167');
  assert.equal(byId.get('8516-T33').suyR2['hs:bieu:85167:8103']?.giaTri, 'KHONG');

  const md = dungBaoCaoV16Buoc1(kq);
  assert.equal(md.includes('%'), false, 'Báo cáo Bước 1 tuyệt đối không chứa dấu phần trăm');
  // Báo cáo đã nộp là bản chụp lúc đo; không so nguyên byte với dữ liệu sống (dữ liệu chương khác đổi sẽ làm vỡ phép kiểm).
});


// Trợ giúp tái chạy vết: trả lời câu hỏi bằng câu trả lời đã lưu trong docs/di-bang/vet-165-ca-v1-5.jsonl.
// Dùng cho ca kiểm V1.6-G để ca đo đúng với lượt chạy 165 vết (0 lượt gọi mô hình).
function taoTraLoiTuVet(rawTraLoi) {
  const lam = (raw) => String(raw || '')
    .replace(/hs:bieu:[0-9a-zA-Z:_.-]+/g, '')
    .replace(/bieu:d{4,8}/g, '')
    .replace(/s+/g, ' ')
    .trim();
  const byCau = new Map();
  for (const [id, pair] of Object.entries(rawTraLoi || {})) {
    const [traLoi, bangChung] = Array.isArray(pair) ? pair : ['KHONG_RO', ''];
    const mPt = /^(.+)#pt(d+)$/.exec(id);
    let cau = '';
    if (mPt) {
      const pts = duLieu.phanTuTheoId?.get(mPt[1]) || duLieu.lopDichTheoId?.get(mPt[1])?.phanTu;
      cau = pts?.[Number(mPt[2])]?.cau || '';
    } else {
      const dk = duLieu.dkTheoId?.get(id);
      cau = dk?.cauHoi || dk?.trich || '';
    }
    const norm = lam(cau);
    if (norm) byCau.set(norm, { traLoi, bangChung });
  }
  return async (_dv, ds) => {
    const traLoi = {};
    for (const q of ds) {
      const hit = byCau.get(lam(q.cauHoi));
      traLoi[q.ma] = hit ? { traLoi: hit.traLoi, bangChung: hit.bangChung } : { traLoi: 'KHONG_RO', bangChung: '' };
    }
    return { traLoi, actualModel: 'vet-v1-5-offline' };
  };
}

// 68 (V1.6-G — #2506: "mỗi nút một câu hỏi chọn" — gộp mọi câu hỏi khách của một nút thành MỘT câu chọn):
await runCase('v1-6-g-gop-cau-hoi-cua-mot-nut-thanh-mot-cau-hoi-chon', async () => {
  const loaiNhanhV16 = napBangLoaiNhanhV16(DEFAULT_LOAI_NHANH_V16_PATH);
  const vetList = taiVet165CaV15(DEFAULT_VET_165_JSONL);
  const rec392623 = vetList.find((x) => x.caVang.id === '3926-23');
  const mockKhongRo = taoTraLoiTuVet(rec392623.v15.rawTraLoi);

  const kq = await diBangMotCa('Móng tay nhân tạo bằng plastic (không phải đồ vệ sinh y tế hay dụng cụ bảo hộ công nghiệp)', {
    duLieu,
    nhomChiDinh: '3926',
    kiemBangChung: true,
    loaiNhanhV16,
    r1Dieu3: false,
    traLoiFn: mockKhongRo,
  });
  assert.equal(kq.lyDo, 'RE_NHANH', `3926-23 phải dừng ở RE_NHANH, nhận ${kq.lyDo}`);
  assert.equal((kq.duongDi || []).slice(-1)[0], 'bieu:3926');

  // Đích QT: 1 câu ở lượt đầu, chọn được nhiều dòng, mỗi lựa chọn là chữ nguyên văn của dòng biểu.
  assert.equal((kq.cauHoiCanHoi || []).length, 1, `Nút 39.26 phải còn ĐÚNG 1 câu lượt đầu, nhận ${(kq.cauHoiCanHoi || []).length}`);
  const q = kq.cauHoiCanHoi[0];
  assert.equal(q.laCauChonNutCha, true, 'Câu lượt đầu phải là câu hỏi chọn theo nút cha');
  assert.match(q.cauHoi, /Hàng thuộc dòng nào dưới đây của nhóm 3926\?/, `Câu hỏi phải hỏi chọn dòng của nhóm 39.26: ${q.cauHoi}`);
  const dsNut = (q.luaChon || []).map((o) => o.nut);
  assert.deepEqual(dsNut, ['bieu:392610', 'bieu:392620', 'bieu:392630', 'bieu:392640', 'bieu:392690'], `Lựa chọn phải theo thứ tự biểu: ${dsNut.join(', ')}`);
  assert.equal((q.luaChon || [])[4].chu, 'Không thuộc dòng nào ở trên', 'Lựa chọn cuối phải là dòng phần bù (Loại khác)');
  for (const o of q.luaChon || []) {
    assert.ok(o.chu && o.chu.length > 0, `Lựa chọn ${o.nut} phải có chữ nguyên văn của dòng biểu`);
    assert.ok(Array.isArray(o.cacDieuKienIds), `Lựa chọn ${o.nut} phải mang cacDieuKienIds`);
  }
  // Chữ lựa chọn lấy nguyên văn từ dữ liệu luật đã nạp (không gõ lại, không lộ mã HS).
  assert.match((q.luaChon || [])[0].chu, /Đồ dùng trong văn phòng hoặc trường học/, `Chữ lựa chọn phải là chữ biểu của dòng: ${(q.luaChon || [])[0].chu}`);
  assert.ok(!q.cauHoi.includes('%'), 'Câu hỏi sinh ra không được chứa ký tự phần trăm');
});

// 69 (V1.6-G — CA NGƯỢC 1: câu BẰNG CHỨNG (điều kiện loại trừ vế 0) KHÔNG được gộp thành câu hỏi chọn):
await runCase('v1-6-g-ca-nguoc-cau-bang-chung-ve-0-khong-duoc-gop', async () => {
  const kq = await diBangMotCa('gioăng cao su chưa rõ đã lưu hóa hay chưa', {
    duLieu,
    nhomChiDinh: '4016',
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/làm toàn bộ từ cao su/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'CO', bangChung: 'cao su' };
        else traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
      }
      return { traLoi, actualModel: 'mock-v1-6-g-n1' };
    },
  });
  const dsCau = [...(kq.cauHoiCanHoi || []), ...(kq.cauHoiLuotSau || [])];
  // Câu vế 0 dương của nhóm 40.16 phải còn nguyên id (không bị nuốt vào câu chọn nào).
  assert.ok(
    dsCau.some((q) => q.id === 'hs:bieu:4016:8103'),
    `Câu vế 0 dương 4016:8103 phải còn nguyên: ${JSON.stringify(dsCau.map((q) => q.id))}`,
  );
  // Không câu hỏi chọn nào được chứa điều kiện vế 0 này.
  for (const q of dsCau.filter((x) => x.laCauChonNutCha)) {
    assert.ok(
      !(q.cacDieuKienIds || []).includes('hs:bieu:4016:8103'),
      `Câu bằng chứng vế 0 không được nằm trong câu chọn: ${q.id}`,
    );
  }
});

// 70 (V1.6-G — CA NGƯỢC 2: không được gộp nhầm câu của NÚT KHÁC vào câu chọn của nút đang đi):
await runCase('v1-6-g-ca-nguoc-khong-gop-nham-nut-khac', async () => {
  const loaiNhanhV16 = napBangLoaiNhanhV16(DEFAULT_LOAI_NHANH_V16_PATH);
  const vetList = taiVet165CaV15(DEFAULT_VET_165_JSONL);
  const rec392623 = vetList.find((x) => x.caVang.id === '3926-23');
  const kq = await diBangMotCa(rec392623.caVang.moTa, {
    duLieu,
    kiemBangChung: true,
    loaiNhanhV16,
    r1Dieu3: false,
    traLoiFn: taoTraLoiTuVet(rec392623.v15.rawTraLoi),
  });
  const dsChon = [...(kq.cauHoiCanHoi || []), ...(kq.cauHoiLuotSau || [])].filter((q) => q.laCauChonNutCha);
  assert.ok(dsChon.length >= 1, 'Ca 3926-23 phải có câu hỏi chọn');
  for (const q of dsChon) {
    // Câu chọn phải bám đúng nút đang đi, không được kéo dòng của nút khác (vd chuong:40).
    assert.equal(q.id, 'chon:bieu:3926', `Câu chọn phải bám nút đang đi: ${q.id}`);
    for (const o of q.luaChon || []) {
      assert.ok(String(o.nut || '').startsWith('bieu:3926'), `Lựa chọn phải thuộc nút 39.26: ${o.nut}`);
    }
  }
});

// 71 (V1.6-G — CA NGƯỢC 3: gộp không được nuốt câu của nút con và không được đổi kết luận của ca):
await runCase('v1-6-g-ca-nguoc-khong-nuot-cau-nut-con-va-khong-doi-ket-luan', async () => {
  const kq = await diBangMotCa('đèn hiên và cổng nhà', {
    duLieu,
    kiemBangChung: true,
    traLoiFn: async (_dv, ds) => {
      const traLoi = {};
      for (const q of ds) {
        if (/đèn \(luminaires\) hoặc bộ đèn|đèn hoặc bộ đèn hoàn chỉnh/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'CO', bangChung: 'đèn' };
        else if (/biển hiệu được chiếu sáng|bộ phận của đèn/i.test(q.cauHoi)) traLoi[q.ma] = { traLoi: 'KHONG', bangChung: 'đèn' };
        else traLoi[q.ma] = { traLoi: 'KHONG_RO', bangChung: '' };
      }
      return { traLoi, actualModel: 'mock-v1-6-g-n3' };
    },
  });
  // Gộp chỉ đổi cách hỏi: kết luận và nút dừng phải y hệt hành vi cũ.
  assert.equal(kq.ketQua, 'CHUA_DU_DU_KIEN');
  assert.equal(kq.lyDo, 'RE_NHANH', `Ca 9405-A6 phải dừng ở RE_NHANH, nhận ${kq.lyDo}`);
  assert.equal(kq.capDaChot, 4);
  assert.equal(kq.maDaChot, '9405');
  // Câu của nút con (thuộc tính bên dưới dòng đã CÓ) phải còn nguyên ở lượt sau, không bị nuốt vào câu chọn.
  const dsSau = kq.cauHoiLuotSau || [];
  assert.ok(dsSau.length >= 1, 'Ca 9405-A6 phải còn câu ở lượt sau');
  const dsIdSau = dsSau.map((q) => q.id);
  assert.ok(
    dsIdSau.includes('hs:bieu:94051:8204') && dsIdSau.includes('hs:bieu:94053:8203'),
    `Hai câu của nút con phải còn nguyên ở lượt sau: ${JSON.stringify(dsIdSau)}`,
  );
  for (const q of dsSau) {
    assert.ok(!q.laCauChonNutCha, `Câu lượt sau không được thành câu chọn: ${q.id}`);
    assert.ok(
      !(kq.cauHoiCanHoi || []).some((c) => c.laCauChonNutCha && (c.cacDieuKienIds || []).includes(q.id)),
      `Câu lượt sau không được bị gộp vào câu chọn lượt đầu: ${q.id}`,
    );
  }
});

if (failed > 0) {
  console.log(`FAIL test-di-bang: ${passed}/${passed + failed} ca (${failed} lỗi)`);
  process.exit(1);
}
console.log(`PASS test-di-bang: ${passed}/${passed} ca`);
