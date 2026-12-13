#!/usr/bin/env node
/**
 * scripts/test-2995-goi-bac-2-chuong.mjs — Cổng kiểm định Hạng mục 3 Issue #2995:
 *   1. Nạp sạch 97/97 hồ sơ đọc một lần cấp chương (01..98 trừ 77) qua hoSoCapChuong, mọi toạ độ ghim được qua ghim-toa-do.
 *   2. Gói Bậc 2 (ungVienChuong) cho các cụm cạnh tranh thật ['39','40'], ['72','73'], ['84','85','90']:
 *      du=false <= 8.192 byte và ghi conLai; du=true nguyên văn 100 phần trăm khớp ghim-toa-do;
 *      canhTranhChuong chỉ lọc các cặp giữa các chương cùng có mặt trong ungVienChuong.
 *   3. Tắt cờ HS_GOI_BAC_2_CHUONG (OFF) giữ nguyên trạng trên >= 25 ca đa dạng (goiBac bậc 4, bậc 6/8, diBacPhanLoai).
 *   4. Bật cờ HS_GOI_BAC_2_CHUONG (ON): gói Bậc 4 đính chuGiaiCapChuong (du=false <= 8.192 byte, du=true nguyên văn);
 *      diBacPhanLoai đi xuyên bậc '2 số' -> '4 số' -> 6 -> 8 đạt kiemVet; ca ngược DUNG_HOI ở Bậc 2;
 *      bộ chọn cũ không hiểu bậc 2 trả BO_QUA/null vẫn đi tiếp bình thường.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { hoSoCapChuong, chuanMaChuong, datLai } = require(path.join(GOC, 'lib/tri-thuc/ho-so-doc.js'));
const { chu } = require(path.join(GOC, 'lib/tri-thuc/ghim-toa-do.js'));
const { goiBac, TRAN, datLaiGoiBac, coGoiBac2Chuong } = require(path.join(GOC, 'lib/tri-thuc/goi-bac.js'));
const { diBacPhanLoai, TRANG_THAI_H4 } = require(path.join(GOC, 'lib/tri-thuc/bo-di-bac.js'));
const { layTrichBuocDuoi } = require(path.join(GOC, 'lib/tri-thuc/bo-di-bac/cay-va-vet.js'));

const sha256 = (v) => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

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

function kiemChuNguyenVanGoiBac2(goi, du) {
  const kiemCap = (id, text) => {
    const goc = chu(id);
    assert.ok(goc != null, `id ${id} phải tồn tại trong ghim-toa-do`);
    if (du) {
      assert.equal(text, goc, `du=true phải giữ nguyên văn ${id}`);
    } else if (text !== goc) {
      assert.ok(text.endsWith('…') && goc.startsWith(text.slice(0, -1)), `du=false chỉ được rút gọn tiền tố cho ${id}`);
    }
  };
  for (const b of goi.soatLoaiTru || []) {
    for (const [id, v] of Object.entries(b.cau || {})) kiemCap(id, v);
  }
  for (const b of goi.canhTranhChuong || []) {
    for (const [id, v] of Object.entries(b.cau || {})) kiemCap(id, v);
  }
  for (const b of goi.dinhNghiaChuong || []) {
    for (const [id, v] of Object.entries(b.cau || {})) kiemCap(id, v);
  }
  for (const b of goi.uuTienChuong || []) {
    for (const [id, v] of Object.entries(b.cau || {})) kiemCap(id, v);
  }
  for (const m of goi.diemMoHoChuong || []) {
    assert.ok(typeof m.van === 'string' && m.van.length > 0, `diemMoHoChuong ${m.id} phải có cauHoi`);
    for (const [id, v] of Object.entries(m.luat || {})) kiemCap(id, v);
  }
  for (const b of goi.chuGiaiDanChieu || []) {
    for (const [id, v] of Object.entries(b.cau || {})) kiemCap(id, v);
  }
}

// 1. Nạp đủ 97/97 hồ sơ đọc một lần cấp chương (01..98 trừ 77) + chuẩn hoá đầu vào đa dạng
await test('1. hoSoCapChuong nạp đủ 97/97 chương (01..98 trừ 77), xử lý đồng nhất các biến thể canCu và ghim-toa-do', () => {
  datLai();
  assert.equal(chuanMaChuong('72'), '72');
  assert.equal(chuanMaChuong(72), '72');
  assert.equal(chuanMaChuong(7), '07');
  assert.equal(chuanMaChuong('chuong:72'), '72');
  assert.equal(chuanMaChuong('bieu:7204'), '72');
  assert.equal(hoSoCapChuong('77'), null);

  let tongChuong = 0;
  let tongLoaiTru = 0;
  let tongDinhNghia = 0;
  let tongUuTien = 0;
  let tongCanhTranh = 0;
  let tongMoHo = 0;

  for (let i = 1; i <= 98; i += 1) {
    if (i === 77) continue;
    const cc = String(i).padStart(2, '0');
    const h = hoSoCapChuong(cc);
    assert.ok(h && h.chuong === cc && h.nut === `chuong:${cc}`, `thiếu hồ sơ chương ${cc}`);
    assert.ok(typeof h.ten === 'string' && h.ten.length > 0, `thiếu tên chương ${cc}`);
    assert.equal(hoSoCapChuong(Number(i)).chuong, cc);
    assert.equal(hoSoCapChuong(`chuong:${cc}`).chuong, cc);
    assert.equal(hoSoCapChuong(`bieu:${cc}01`).chuong, cc);

    for (const id of h.canCuIds) assert.ok(chu(id) != null, `${cc} canCuIds ${id} không có trong ghim-toa-do`);
    for (const lt of h.loaiTru) {
      assert.ok(lt.canCuIds.length > 0, `${cc} loaiTru thiếu canCuIds`);
      for (const id of lt.canCuIds) assert.ok(chu(id) != null);
      tongLoaiTru += 1;
    }
    for (const dn of h.dinhNghia) {
      assert.ok(dn.canCuIds.length > 0, `${cc} dinhNghia thiếu canCuIds`);
      for (const id of dn.canCuIds) assert.ok(chu(id) != null);
      tongDinhNghia += 1;
    }
    for (const ut of h.uuTien) {
      assert.ok(ut.canCuIds.length > 0, `${cc} uuTien thiếu canCuIds`);
      for (const id of ut.canCuIds) assert.ok(chu(id) != null);
      tongUuTien += 1;
    }
    for (const ct of h.canhTranh) {
      assert.ok(ct.chuongDich.length > 0 && ct.canCuIds.length > 0, `${cc} canhTranh thiếu đích/căn cứ`);
      for (const id of ct.canCuIds) assert.ok(chu(id) != null);
      tongCanhTranh += 1;
    }
    for (const mh of h.diemMoHo) {
      assert.ok(typeof mh.cauHoi === 'string' && mh.cauHoi.length > 0);
      for (const id of mh.canCuIds) assert.ok(chu(id) != null);
      tongMoHo += 1;
    }
    tongChuong += 1;
  }

  assert.equal(tongChuong, 97);
  assert.ok(tongLoaiTru > 500 && tongDinhNghia > 200 && tongUuTien > 200 && tongCanhTranh > 300 && tongMoHo >= 286);

  // Chương 66 dùng khái niệm "khaiNiem" trong dinhNghia, Chương 41 dùng idCau trực tiếp -> phải nạp chuẩn
  const h66 = hoSoCapChuong('66');
  assert.ok(h66.dinhNghia.some((d) => d.thuatNgu.length > 0 && d.canCuIds.length > 0));
  const h41 = hoSoCapChuong('41');
  assert.ok(h41.dinhNghia.some((d) => d.thuatNgu.length > 0 && d.canCuIds.length > 0));
  assert.ok(h41.loaiTru.some((l) => l.canCuIds.length > 0));

  // datLai() phải xóa cả cache hoSoCapChuong
  datLai();
  assert.equal(hoSoCapChuong('72').chuong, '72');
});

// 2. Gói Bậc 2 cho các cụm chương cạnh tranh thật: du=false <= 8.192 byte; du=true nguyên văn 100 phần trăm
await test('2. Gói Bậc 2 cho cụm [39,40], [72,73], [84,85,90]: trần 8 KB khi du=false, nguyên văn tuyệt đối khi du=true', () => {
  datLaiGoiBac();
  const cum = [
    { uv: ['39', '40'], q: 'ống cao su lưu hóa có chịu nhiệt' },
    { uv: ['72', '73'], q: 'ống thép hàn không gỉ' },
    { uv: ['84', '85', '90'], q: 'van điều khiển điện tử đo áp suất' },
  ];

  for (const { uv, q } of cum) {
    const tapUv = new Set(uv);
    const gGom = goiBac({ ungVienChuong: uv, q, du: false });
    assert.equal(gGom.loi, undefined);
    assert.equal(gGom.cheDo, 'goi_bac');
    assert.equal(gGom.bac, '2 số');
    assert.equal(gGom.nut, null);
    assert.equal(gGom.luaChon.length, uv.length);
    assert.ok(gGom.kichThuoc <= TRAN, `${uv.join(',')} du=false vượt trần: ${gGom.kichThuoc}`);
    assert.equal(Buffer.byteLength(JSON.stringify(gGom)), gGom.kichThuoc);
    kiemChuNguyenVanGoiBac2(gGom, false);
    for (const c of gGom.canhTranhChuong || []) {
      assert.ok(tapUv.has(c.tu) && tapUv.has(c.den) && c.tu !== c.den, `cặp cạnh tranh ngoài ứng viên: ${c.tu}->${c.den}`);
    }

    const gDu = goiBac({ ungVienChuong: uv, q, du: true });
    assert.equal(gDu.loi, undefined);
    assert.equal(gDu.cheDo, 'goi_bac');
    assert.equal(gDu.bac, '2 số');
    assert.ok(gDu.canhTranhChuong && gDu.canhTranhChuong.length >= 2, `${uv.join(',')} du=true phải có canhTranhChuong`);
    assert.ok(gDu.dinhNghiaChuong && gDu.dinhNghiaChuong.length > 0, `${uv.join(',')} du=true phải có dinhNghiaChuong`);
    assert.ok(gDu.uuTienChuong && gDu.uuTienChuong.length > 0, `${uv.join(',')} du=true phải có uuTienChuong`);
    assert.ok(gDu.diemMoHoChuong && gDu.diemMoHoChuong.length > 0, `${uv.join(',')} du=true phải có diemMoHoChuong`);
    kiemChuNguyenVanGoiBac2(gDu, true);
    for (const c of gDu.canhTranhChuong) {
      assert.ok(tapUv.has(c.tu) && tapUv.has(c.den) && c.tu !== c.den);
    }
  }

  // Giới hạn tối đa 8 chương ứng viên & ca ngược rỗng
  const g8 = goiBac({ ungVienChuong: ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'], du: false });
  assert.equal(g8.luaChon.length, 8);
  assert.ok(g8.kichThuoc <= TRAN);
  assert.ok(goiBac({ ungVienChuong: ['77', '99'] }).loi);
});

// 3. Tắt cờ (OFF) = bất biến SHA-256 trên >= 25 ca đa dạng (goiBac bậc 4, bậc 6/8 và diBacPhanLoai)
await test('3. Tắt cờ HS_GOI_BAC_2_CHUONG (OFF) giữ bất biến SHA-256 trên 27 ca đa dạng bậc 4, bậc 6/8 và diBacPhanLoai', async () => {
  const coCu = process.env.HS_GOI_BAC_2_CHUONG;
  try {
    const caGoiBac = [
      { ungVien: ['3926', '3304'], q: 'móng tay giả', du: false },
      { ungVien: ['3926', '3304'], q: 'móng tay giả', du: true },
      { ungVien: ['3926', '4016'], q: 'gioăng cao su', du: false },
      { ungVien: ['3926', '4016'], q: 'gioăng cao su', du: true },
      { ungVien: ['7204', '7326'], q: 'phụ kiện thép', du: false },
      { ungVien: ['7204', '7326'], q: 'phụ kiện thép', du: true },
      { ungVien: ['8413', '8501'], q: 'máy bơm điện', du: false },
      { ungVien: ['8413', '8501'], q: 'máy bơm điện', du: true },
      { ungVien: ['8413', '9026'], q: 'đồng hồ lưu lượng', du: false },
      { ungVien: ['8413', '9026'], q: 'đồng hồ lưu lượng', du: true },
      { ungVien: ['3926', '8479', '4016', '9403', '7326'], q: 'nắp bảo vệ nhựa', du: false },
      { ungVien: ['1504'], du: true },
      { ungVien: ['5911'], du: true },
      { nut: '3926', q: 'móng tay giả', du: false },
      { nut: '392690', q: 'móng tay giả', du: false },
      { nut: '3926909', q: 'móng tay giả', du: false },
      { nut: '39269099', q: 'móng tay giả', du: true },
      { nut: '8481', q: 'van điện từ 6V', du: false },
      { nut: '8481', q: 'van điện từ 6V', du: true },
      { nut: 'bieu:848180:td6', q: 'van điện từ 6V', du: false },
      { nut: 'bieu:848180:td6:td6', q: 'van điện từ 6V', du: true },
      { nut: '8413', q: 'máy bơm nước', du: false },
    ];
    const caDiBac = [
      { dv: { tenHang: 'Móng tay giả' }, op: { kemRuiRo: false } },
      { dv: { tenHang: 'Máy cưa xích' }, op: { kemRuiRo: false } },
      { dv: { tenHang: 'Van điện từ 6V', ungVien4: ['9849', '8481'], moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC', duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' } }, op: { boQuaKetLuanCuaA: true, kemRuiRo: false } },
      { dv: { nhom4DauVao: '8481', tenHang: 'Van điện từ 6V', moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC', duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' } }, op: { kemRuiRo: false } },
      { dv: { phanNhom6DauVao: '848180', tenHang: 'Van điện từ 6V', moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC', duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' } }, op: { kemRuiRo: false } },
    ];

    const chayTatCa = async () => {
      const kq = [];
      for (const a of caGoiBac) {
        const r = goiBac(a);
        assert.equal(r.chuGiaiCapChuong, undefined, 'OFF không được đính chuGiaiCapChuong');
        kq.push(sha256(r));
      }
      for (const c of caDiBac) {
        const r = await diBacPhanLoai(c.dv, c.op);
        assert.equal(r.vet.some((v) => v.bac === 2), false, 'OFF không được có bước bậc 2 trong vet');
        assert.equal(r.nhatKyGoi.some((n) => n.bac === '2 số'), false, 'OFF không được có bước 2 số trong nhatKyGoi');
        kq.push(sha256(r));
      }
      return kq;
    };

    delete process.env.HS_GOI_BAC_2_CHUONG;
    assert.equal(coGoiBac2Chuong(), false);
    datLaiGoiBac();
    const hUnset = await chayTatCa();

    for (const val of ['0', 'off', 'false']) {
      process.env.HS_GOI_BAC_2_CHUONG = val;
      assert.equal(coGoiBac2Chuong(), false);
      datLaiGoiBac();
      const hVal = await chayTatCa();
      assert.deepEqual(hVal, hUnset, `HS_GOI_BAC_2_CHUONG=${val} phải khớp SHA-256 tuyệt đối với unset`);
    }
    assert.equal(hUnset.length, 27);
  } finally {
    if (coCu === undefined) delete process.env.HS_GOI_BAC_2_CHUONG;
    else process.env.HS_GOI_BAC_2_CHUONG = coCu;
    datLaiGoiBac();
  }
});

// 4. Bật cờ ON: gói Bậc 4 có chuGiaiCapChuong + diBacPhanLoai đi qua '2 số' -> '4 số' -> 6 -> 8 + ca ngược DUNG_HOI & BO_QUA
await test('4. Bật cờ HS_GOI_BAC_2_CHUONG (ON): Bậc 4 có chuGiaiCapChuong; diBacPhanLoai xuyên 2 -> 4 -> 6 -> 8 và dừng hỏi ở Bậc 2', async () => {
  const coCu = process.env.HS_GOI_BAC_2_CHUONG;
  try {
    process.env.HS_GOI_BAC_2_CHUONG = 'on';
    assert.equal(coGoiBac2Chuong(), true);
    datLaiGoiBac();

    // 4a. Gói Bậc 4 có chuGiaiCapChuong (du=false <= TRAN, du=true nguyên văn)
    const b4Gom = goiBac({ ungVien: ['7204', '7326'], q: 'thép không gỉ', du: false });
    assert.ok(b4Gom.chuGiaiCapChuong, 'ON bậc 4 phải có chuGiaiCapChuong');
    assert.ok(b4Gom.kichThuoc <= TRAN, `ON bậc 4 du=false vượt trần: ${b4Gom.kichThuoc}`);
    const b4Du = goiBac({ ungVien: ['7204', '7326'], q: 'thép không gỉ', du: true });
    assert.ok(b4Du.chuGiaiCapChuong?.phanRanh?.length > 0 && b4Du.chuGiaiCapChuong?.dinhNghia?.length > 0);
    for (const khoi of ['phanRanh', 'dinhNghia', 'uuTien']) {
      for (const m of b4Du.chuGiaiCapChuong[khoi] || []) {
        for (const [id, v] of Object.entries(m.cau || {})) {
          assert.equal(v, chu(id), `du=true chuGiaiCapChuong.${khoi} phải nguyên văn ${id}`);
        }
      }
    }

    // 4b. diBacPhanLoai đi qua '2 số' -> '4 số' -> 6 -> :td6 -> 8 đạt kiemVet
    const buocThay = [];
    const kqThuan = await diBacPhanLoai(
      {
        tenHang: 'Van điện từ 6V',
        ungVien4: ['3926', '8481'],
        moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
      },
      {
        boQuaKetLuanCuaA: true,
        kemRuiRo: false,
        goiDu: true,
        chonBuoc: async (goi, ctx) => {
          buocThay.push(goi.bac);
          if (ctx.bac === 2 || goi.bac === '2 số') {
            assert.ok(goi.luaChon.some((l) => l.id === 'chuong:84'));
            assert.ok(goi.canhTranhChuong && goi.canhTranhChuong.length >= 2);
            return {
              quyetDinh: 'CHON',
              chon: 'chuong:84',
              trich: [{ id: 'chuong:84', cau: chu('chuong:84') }],
            };
          }
          if (goi.bac === '4 số') {
            // Sau khi Bậc 2 chọn chuong:84, Bậc 4 chỉ còn ứng viên thuộc Chương 84 (8481)
            assert.deepEqual(goi.luaChon.map((l) => l.id), ['bieu:8481']);
            return {
              quyetDinh: 'CHON',
              chon: 'bieu:8481',
              trich: [
                { id: 'bieu:8481', cau: chu('bieu:8481') },
                { id: 'phan:XVI:cg:1:g', cau: chu('phan:XVI:cg:1:g') },
              ],
            };
          }
          if (goi.nut === 'bieu:8481') return { quyetDinh: 'CHON', chon: 'bieu:848180', trich: layTrichBuocDuoi('bieu:848180') };
          if (goi.nut === 'bieu:848180') return { quyetDinh: 'CHON', chon: 'bieu:848180:td6', trich: layTrichBuocDuoi('bieu:848180:td6') };
          if (goi.nut === 'bieu:848180:td6') return { quyetDinh: 'CHON', chon: 'bieu:848180:td6:td6', trich: layTrichBuocDuoi('bieu:848180:td6:td6') };
          return { quyetDinh: 'CHON', chon: 'bieu:84818099', trich: layTrichBuocDuoi('bieu:84818099') };
        },
      },
    );
    assert.equal(kqThuan.trangThai, TRANG_THAI_H4.CHOT);
    assert.equal(kqThuan.maChot, '84818099');
    assert.equal(kqThuan.kiemVet.dat, true);
    assert.equal(kqThuan.bacDaChungMinh, 8);
    assert.deepEqual(
      kqThuan.nhatKyGoi.map((n) => n.bac),
      ['2 số', '4 số', 'dưới 8481', 'dưới 848180', 'dưới 848180:td6', 'dưới 848180:td6:td6', 'dưới 84818099'],
    );
    assert.equal(kqThuan.vet[0].bac, 2);
    assert.equal(kqThuan.vet[0].chon, 'chuong:84');
    assert.equal(kqThuan.vet[1].chon, 'bieu:8481');

    // 4c. Ca ngược: DUNG_HOI ở Bậc 2 phải dừng ngay, không chạy xuống Bậc 4
    const kqDungBac2 = await diBacPhanLoai(
      { tenHang: 'Linh kiện chưa rõ nhựa hay cao su', ungVien4: ['3926', '4016'] },
      {
        boQuaKetLuanCuaA: true,
        kemRuiRo: false,
        chonBuoc: async (goi, ctx) => {
          if (ctx.bac === 2) {
            return {
              quyetDinh: 'DUNG_HOI',
              thieu: ['phep_thu_luu_hoa_chuong_39_40'],
              cauHoi: [{ khoa: 'luuHoa', noiDung: 'Vật liệu đã lưu hóa không chuyển dạng nhiệt dẻo hay chưa?' }],
              lyDo: 'Thiếu dữ kiện ranh giới Chương 39 và Chương 40.',
            };
          }
          throw new Error('Không được đi tiếp xuống Bậc 4 sau khi Bậc 2 đã DUNG_HOI');
        },
      },
    );
    assert.equal(kqDungBac2.trangThai, TRANG_THAI_H4.DUNG_HOI);
    assert.equal(kqDungBac2.nhatKyGoi.length, 1);
    assert.equal(kqDungBac2.nhatKyGoi[0].bac, '2 số');
    assert.equal(kqDungBac2.nhatKyGoi[0].quyetDinh, 'DUNG_HOI');
    assert.equal(kqDungBac2.vet.length, 0);
    assert.equal(kqDungBac2.cauHoi[0].khoa, 'luuHoa');

    // 4d. Bộ chọn không hiểu Bậc 2 (trả BO_QUA hoặc null) và bộ chọn tất định cũ vẫn đi qua Bậc 4 bình thường
    const kqBoQua = await diBacPhanLoai(
      {
        tenHang: 'Móng tay giả',
        ungVien4: ['3926', '3304'],
      },
      {
        boQuaKetLuanCuaA: true,
        kemRuiRo: false,
        chonBuoc: async (goi, ctx) => {
          if (ctx.bac === 2) return null;
          if (goi.bac === '4 số') {
            return { quyetDinh: 'CHON', chon: 'bieu:3926', trich: [{ id: 'bieu:3926', cau: chu('bieu:3926') }, { id: 'chuong:39:cg:2:s', cau: chu('chuong:39:cg:2:s') }] };
          }
          if (goi.nut === 'bieu:3926') return { quyetDinh: 'CHON', chon: 'bieu:392690', trich: layTrichBuocDuoi('bieu:392690') };
          if (goi.nut === 'bieu:392690') return { quyetDinh: 'CHON', chon: 'bieu:3926909', trich: layTrichBuocDuoi('bieu:3926909') };
          return { quyetDinh: 'CHON', chon: 'bieu:39269099', trich: layTrichBuocDuoi('bieu:39269099') };
        },
      },
    );
    assert.equal(kqBoQua.trangThai, TRANG_THAI_H4.CHOT);
    assert.equal(kqBoQua.maChot, '39269099');
    assert.equal(kqBoQua.nhatKyGoi[0].bac, '2 số');
    assert.equal(kqBoQua.nhatKyGoi[0].quyetDinh, 'BO_QUA');
    assert.equal(kqBoQua.kiemVet.dat, true);

    // Bộ chọn tất định mặc định vẫn chạy thông suốt khi cờ ON
    const kqTatDinh = await diBacPhanLoai({ tenHang: 'Móng tay giả' }, { kemRuiRo: false });
    assert.equal(kqTatDinh.trangThai, TRANG_THAI_H4.CHOT);
    assert.equal(kqTatDinh.maChot, '39269099');
    assert.equal(kqTatDinh.kiemVet.dat, true);
  } finally {
    if (coCu === undefined) delete process.env.HS_GOI_BAC_2_CHUONG;
    else process.env.HS_GOI_BAC_2_CHUONG = coCu;
    datLaiGoiBac();
  }
});

console.log(`test-2995-goi-bac-2-chuong: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
