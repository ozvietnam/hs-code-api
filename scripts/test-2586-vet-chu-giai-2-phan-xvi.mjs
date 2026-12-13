#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * scripts/test-2586-vet-chu-giai-2-phan-xvi.mjs — Cổng kiểm định #2586 [M-89]:
 *   1. Nhận diện bộ phận CHỈ bằng tín hiệu cấu trúc (cấm đoán từ khóa "dùng cho", "của máy").
 *   2. Cờ HS_BAT_BUOC_VET_CG2_PXVI mặc định TẮT: khi TẮT không đổi hành vi goiBac / kiemVet / diBacPhanLoai.
 *   3. Khi cờ BẬT + laBoPhan=true + nhóm 84/85: goiBac đính batBuocChuGiai2PhanXVI theo thứ tự 1(g)->2(a)->2(b)->2(c), ≤ 8 KB.
 *   4. kiemVet kiểm tất định đủ 6 mô thức #2586 + 8487/8548 (2(a)->2(b)->2(c)) + ca ngược THIEU_VET_CG2_PXVI + máy hoàn chỉnh.
 *   5. Bộ đi bậc (pha-cua-vao + pha-di-bac): truyền laBoPhan vào goiBac & kiemVet, chặn thiếu vết & tự sửa vết 1 vòng.
 */
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const {
  coBatBuocVetCg2Pxvi,
  xacDinhLaBoPhan,
  goiBatBuocChuGiai2PhanXVI,
} = require('../lib/tri-thuc/vet-chu-giai-2-phan-xvi.js');
const { goiBac, TRAN, datLaiGoiBac } = require('../lib/tri-thuc/goi-bac.js');
const { kiemVet } = require('../lib/tri-thuc/kiem-vet.js');
const { chu } = require('../lib/tri-thuc/ghim-toa-do.js');
const { xayVetDayDuTuMa } = require('../lib/tri-thuc/bo-di-bac/cay-va-vet.js');
const { diBacPhanLoai, TRANG_THAI_H4 } = require('../lib/tri-thuc/bo-di-bac.js');

const { kiem, xong } = boKiem('test-2586-vet-chu-giai-2-phan-xvi');

const TRICH_2A = { id: 'phan:XVI:cg:2:a', cau: chu('phan:XVI:cg:2:a') };
const TRICH_2B = { id: 'phan:XVI:cg:2:b', cau: chu('phan:XVI:cg:2:b') };
const TRICH_2C = { id: 'phan:XVI:cg:2:c', cau: chu('phan:XVI:cg:2:c') };

function taoVetTuMa(ma8, trichCg2 = []) {
  const vet = xayVetDayDuTuMa(ma8);
  if (vet.length && trichCg2.length) vet[0].trich = [...vet[0].trich, ...trichCg2];
  return vet;
}

// ── 1. Tín hiệu cấu trúc (cấm đoán bằng từ khóa) ────────────────────────────────────────────────
kiem('cấu trúc: laBoPhan=true, loaiThucThe=BO_PHAN, b0.laBoPhan=true, mayChu -> true',
  xacDinhLaBoPhan({ laBoPhan: true }) === true
  && xacDinhLaBoPhan({ loaiThucThe: 'BO_PHAN' }) === true
  && xacDinhLaBoPhan({ tenHang: 'Linh kiện' }, { laBoPhan: true }) === true
  && xacDinhLaBoPhan({ mayChu: { ten: 'Máy giặt', nhom: '8450' } }) === true);

kiem('cấm đoán từ khóa: "dùng cho", "của máy", "phụ tùng" không có tín hiệu cấu trúc -> false',
  xacDinhLaBoPhan({ tenHang: 'Hộp giảm tốc dùng cho động cơ điện 8501' }) === false
  && xacDinhLaBoPhan({ tenHang: 'Van xả của máy giặt gia đình' }) === false
  && xacDinhLaBoPhan({ tenHang: 'Phụ tùng bơm màng cao áp' }) === false);

kiem('máy hoàn chỉnh laBoPhan=false ghi đè mọi ngữ cảnh -> false',
  xacDinhLaBoPhan({ laBoPhan: false, tenHang: 'Bộ phận máy', mayChu: { nhom: '8501' } }, { laBoPhan: true }) === false);

// ── 2. goiBac khi cờ TẮT vs BẬT ─────────────────────────────────────────────────────────────────
const coCu = process.env.HS_BAT_BUOC_VET_CG2_PXVI;
try {
  delete process.env.HS_BAT_BUOC_VET_CG2_PXVI;
  datLaiGoiBac();
  kiem('cờ mặc định TẮT', coBatBuocVetCg2Pxvi() === false);

  const goiTat = goiBac({ ungVien: ['8483', '8501'], q: 'hộp giảm tốc', laBoPhan: true, du: false });
  kiem('cờ TẮT + laBoPhan=true -> KHÔNG đính batBuocChuGiai2PhanXVI',
    goiTat.batBuocChuGiai2PhanXVI === undefined);

  process.env.HS_BAT_BUOC_VET_CG2_PXVI = 'on';
  datLaiGoiBac();
  kiem('cờ BẬT', coBatBuocVetCg2Pxvi() === true);

  const goiBat = goiBac({ ungVien: ['8483', '8501', '8481', '8450', '8538'], q: 'hộp giảm tốc', laBoPhan: true, du: false });
  const cg2 = goiBat.batBuocChuGiai2PhanXVI;
  kiem('cờ BẬT + laBoPhan=true + nhóm 84/85 -> đính batBuocChuGiai2PhanXVI thứ tự 1(g)->2(a)->2(b)->2(c) nguyên văn và <= 8 KB',
    Boolean(cg2)
    && cg2.thuTu.join('>') === '1(g)>2(a)>2(b)>2(c)'
    && cg2.cacBuoc.map((b) => b.buoc).join('>') === '1(g)>2(a)>2(b)>2(c)'
    && cg2.cacBuoc.every((b) => b.nguyenVan === chu(b.id))
    && goiBat.kichThuoc <= TRAN,
    `kichThuoc=${goiBat.kichThuoc}, thuTu=${cg2?.thuTu?.join('>')}`);

  const goiHoanChinh = goiBac({ ungVien: ['8483', '8501'], q: 'hộp giảm tốc', laBoPhan: false, du: false });
  kiem('cờ BẬT + máy hoàn chỉnh laBoPhan=false -> KHÔNG đính batBuocChuGiai2PhanXVI',
    goiHoanChinh.batBuocChuGiai2PhanXVI === undefined);

  const goiNgoaiPhanXVI = goiBac({ ungVien: ['3926', '7318'], q: 'nắp nhựa', laBoPhan: true, du: false });
  kiem('cờ BẬT + laBoPhan=true + nhóm ngoài 84/85 (3926/7318) -> KHÔNG đính batBuocChuGiai2PhanXVI',
    goiNgoaiPhanXVI.batBuocChuGiai2PhanXVI === undefined);

  // ── 3. Kiểm chứng đủ 6 mô thức #2586 + 8487/8548 + ca ngược trong kiemVet ─────────────────────
  // Mô thức 1: Hộp giảm tốc 8483 vs 8501 (2(a) vào 8483; nếu chọn máy chủ 8501 phải đòi 2(b))
  const kv1Dat = kiemVet({ vet: taoVetTuMa('84831010', [TRICH_2A]), laBoPhan: true });
  const kv1Thieu2a = kiemVet({ vet: taoVetTuMa('84831010', []), laBoPhan: true });
  const kv1MayChuThieu2b = kiemVet({
    vet: taoVetTuMa('85011021', [TRICH_2A]),
    laBoPhan: true,
    mayChu: { nhom: '8501' },
  });
  kiem('mô thức 1 (hộp giảm tốc 8483 vs 8501): 8483 trích 2(a) đạt; thiếu 2(a) hoặc chọn 8501 thiếu 2(b) bị chặn THIEU_VET_CG2_PXVI',
    kv1Dat.dat === true
    && kv1Thieu2a.dat === false && kv1Thieu2a.vet[0].soatChuGiai2PhanXVI?.lyDo === 'THIEU_VET_CG2_PXVI'
    && Boolean(kv1Thieu2a.chuLuat?.['phan:XVI:cg:2:a'])
    && kv1MayChuThieu2b.dat === false && kv1MayChuThieu2b.vet[0].soatChuGiai2PhanXVI?.thieu.includes('phan:XVI:cg:2:b'));

  // Mô thức 2: Van xả máy giặt 8481 vs 8450 (2(a) vào 8481; nếu vào 845090 đòi 2(a)+2(b))
  const kv2Dat = kiemVet({ vet: taoVetTuMa('84818099', [TRICH_2A]), laBoPhan: true });
  const kv2MayChuThieu2b = kiemVet({ vet: taoVetTuMa('84509010', [TRICH_2A]), laBoPhan: true });
  const kv2MayChuDat = kiemVet({ vet: taoVetTuMa('84509010', [TRICH_2A, TRICH_2B]), laBoPhan: true });
  kiem('mô thức 2 (van xả máy giặt 8481 vs 8450): 8481 đạt với 2(a); 845090 thiếu 2(b) bị chặn, đủ 2(a)+2(b) đạt',
    kv2Dat.dat === true
    && kv2MayChuThieu2b.dat === false && kv2MayChuThieu2b.vet[0].soatChuGiai2PhanXVI?.lyDo === 'THIEU_VET_CG2_PXVI'
    && kv2MayChuDat.dat === true);

  // Mô thức 3: Phụ tùng bơm màng 8481/8484 vs 8413 (8484 theo 2(a); 841391 theo 2(b))
  const kv3Dat2a = kiemVet({ vet: taoVetTuMa('84841000', [TRICH_2A]), laBoPhan: true });
  const kv3BomThieu2b = kiemVet({ vet: taoVetTuMa('84139110', [TRICH_2A]), laBoPhan: true });
  const kv3BomDat = kiemVet({ vet: taoVetTuMa('84139110', [TRICH_2A, TRICH_2B]), laBoPhan: true });
  kiem('mô thức 3 (phụ tùng bơm màng 8481/8484 vs 8413): 8484 đạt với 2(a); 841391 đòi đủ 2(a)+2(b)',
    kv3Dat2a.dat === true && kv3BomThieu2b.dat === false && kv3BomDat.dat === true);

  // Mô thức 4: Đầu phun phủ keo 8424 vs 8477 (842420 theo 2(a); 847790 đòi 2(a)+2(b))
  const kv4Dat2a = kiemVet({ vet: taoVetTuMa('84241010', [TRICH_2A]), laBoPhan: true });
  const kv4MayChuThieu2b = kiemVet({ vet: taoVetTuMa('84779010', [TRICH_2A]), laBoPhan: true });
  const kv4MayChuDat = kiemVet({ vet: taoVetTuMa('84779010', [TRICH_2A, TRICH_2B]), laBoPhan: true });
  kiem('mô thức 4 (đầu phun phủ keo 8424 vs 8477): 8424 đạt với 2(a); 847790 đòi đủ 2(a)+2(b)',
    kv4Dat2a.dat === true && kv4MayChuThieu2b.dat === false && kv4MayChuDat.dat === true);

  // Mô thức 5: Tay cáp robot hàn 8515 vs 8428/8544 (851590/mayChu 8515 đòi 2(a)+2(b); 8544 đạt với 2(a))
  const kv5RobotThieu2b = kiemVet({ vet: taoVetTuMa('85159010', [TRICH_2A]), laBoPhan: true });
  const kv5RobotDat = kiemVet({ vet: taoVetTuMa('85159010', [TRICH_2A, TRICH_2B]), laBoPhan: true });
  const kv5Cap2a = kiemVet({ vet: taoVetTuMa('85441120', [TRICH_2A]), laBoPhan: true });
  kiem('mô thức 5 (tay cáp robot hàn 8515 vs 8428/8544): 851590 đòi 2(a)+2(b), 8544 đạt với 2(a)',
    kv5RobotThieu2b.dat === false && kv5RobotDat.dat === true && kv5Cap2a.dat === true);

  // Mô thức 6: Mô-đun PLC 8538 vs 8504 (8538 là nhóm 2(b) đòi 2(a)+2(b))
  const kv6Thieu2b = kiemVet({ vet: taoVetTuMa('85381011', [TRICH_2A]), laBoPhan: true });
  const kv6Dat = kiemVet({ vet: taoVetTuMa('85381011', [TRICH_2A, TRICH_2B]), laBoPhan: true });
  kiem('mô thức 6 (mô-đun PLC 8538 vs 8504): 8538 thiếu 2(b) bị chặn THIEU_VET_CG2_PXVI kèm chuLuat 2(b), đủ 2(a)+2(b) đạt',
    kv6Thieu2b.dat === false
    && kv6Thieu2b.vet[0].soatChuGiai2PhanXVI?.lyDo === 'THIEU_VET_CG2_PXVI'
    && Boolean(kv6Thieu2b.chuLuat?.['phan:XVI:cg:2:b'])
    && kv6Dat.dat === true);

  // Mô thức 7: 8487 và 8548 đòi đủ 2(a) -> 2(b) -> 2(c)
  const kv8487Thieu2c = kiemVet({ vet: taoVetTuMa('84871000', [TRICH_2A, TRICH_2B]), laBoPhan: true });
  const kv8487Dat = kiemVet({ vet: taoVetTuMa('84871000', [TRICH_2A, TRICH_2B, TRICH_2C]), laBoPhan: true });
  const kv8548Thieu2b2c = kiemVet({ vet: taoVetTuMa('85480000', [TRICH_2A]), laBoPhan: true });
  const kv8548Dat = kiemVet({ vet: taoVetTuMa('85480000', [TRICH_2A, TRICH_2B, TRICH_2C]), laBoPhan: true });
  kiem('8487 & 8548 đòi đủ 2(a)->2(b)->2(c); thiếu 2(b) hoặc 2(c) bị chặn kèm chuLuat',
    kv8487Thieu2c.dat === false && Boolean(kv8487Thieu2c.chuLuat?.['phan:XVI:cg:2:c'])
    && kv8487Dat.dat === true
    && kv8548Thieu2b2c.dat === false
    && Boolean(kv8548Thieu2b2c.chuLuat?.['phan:XVI:cg:2:b'])
    && Boolean(kv8548Thieu2b2c.chuLuat?.['phan:XVI:cg:2:c'])
    && kv8548Dat.dat === true);

  // Ca ngược: trích diễn giải không nguyên văn 2(a) -> bị chặn; máy hoàn chỉnh laBoPhan=false -> không bị đòi vết CG2
  const kvDienGiai = kiemVet({
    vet: taoVetTuMa('84831010', [{ id: 'phan:XVI:cg:2:a', cau: 'Bộ phận chi tiết ở nhóm nào thì vào nhóm đó' }]),
    laBoPhan: true,
  });
  const kvMayHoanChinh = kiemVet({ vet: taoVetTuMa('85011021', []), laBoPhan: false });
  kiem('ca ngược: diễn giải lại 2(a) bị chặn; máy hoàn chỉnh laBoPhan=false KHÔNG bị đòi vết CG2',
    kvDienGiai.dat === false && kvDienGiai.vet[0].soatChuGiai2PhanXVI?.lyDo === 'THIEU_VET_CG2_PXVI'
    && kvMayHoanChinh.dat === true && kvMayHoanChinh.vet[0].soatChuGiai2PhanXVI === undefined);

  // ── 4. Bộ đi bậc (pha-cua-vao + pha-di-bac) khi cờ BẬT ──────────────────────────────────────
  let thayKhoiCg2TrongGoi = false;
  let nhanThieuCg2TrongSuaVet = false;
  const kqDiBac = await diBacPhanLoai(
    {
      tenHang: 'Mô-đun truyền thông cho biến tần',
      ungVien4: ['8538', '8504'],
      mayChu: { ten: 'Biến tần', nhom: '8504' },
    },
    {
      kemRuiRo: false,
      boQuaS2PhucHop: true,
      chuanHoaB0: () => ({
        trangThaiB0: 'DU_DINH_DANH',
        laBoPhan: true,
        cauTruyVanCuaA: 'Mô-đun truyền thông cho biến tần',
      }),
      maxSuaVet: 1,
      chonBuoc: async (goi, ctx) => {
        if (ctx.cheDo === 'SUA_VET') {
          nhanThieuCg2TrongSuaVet = ctx.ketQuaKiemVet?.vet?.[0]?.soatChuGiai2PhanXVI?.lyDo === 'THIEU_VET_CG2_PXVI';
          const vetSua = ctx.vetHienTai.map((b, idx) => (idx === 0 ? { ...b, trich: [...b.trich, TRICH_2B] } : b));
          return { vet: vetSua };
        }
        if (goi.bac === '4 số') {
          thayKhoiCg2TrongGoi = Boolean(goi.batBuocChuGiai2PhanXVI?.thuTu?.length === 4);
          // Vòng 1 cố tình thiếu 2(b) để kiểm chứng Cửa C chặn và vòng sửa vết bổ sung đúng
          return {
            quyetDinh: 'CHON',
            chon: 'bieu:8538',
            trich: [...xayVetDayDuTuMa('85381011')[0].trich, TRICH_2A],
          };
        }
        const dich = ctx.nutHienTai === 'bieu:8538' ? 'bieu:853810'
          : ctx.nutHienTai === 'bieu:853810' ? 'bieu:8538101' : 'bieu:85381011';
        return { quyetDinh: 'CHON', chon: dich, trich: [{ id: dich, cau: chu(dich) }] };
      },
    },
  );
  kiem('bộ đi bậc: nhận b0.laBoPhan=true -> đính batBuocChuGiai2PhanXVI ở bậc 4 -> Cửa C bắt thiếu 2(b) -> sửa vết -> CHOT 85381011',
    thayKhoiCg2TrongGoi === true
    && nhanThieuCg2TrongSuaVet === true
    && kqDiBac.trangThai === TRANG_THAI_H4.CHOT
    && kqDiBac.maChot === '85381011'
    && kqDiBac.soLanSuaVet === 1
    && kqDiBac.kiemVet?.dat === true,
    JSON.stringify({ thayKhoiCg2TrongGoi, nhanThieuCg2TrongSuaVet, trangThai: kqDiBac.trangThai, maChot: kqDiBac.maChot, soLanSuaVet: kqDiBac.soLanSuaVet }));

  // Nếu không sửa được (maxSuaVet=0) thì chặn CHUA_DU_CAN_CU
  const kqBiChan = await diBacPhanLoai(
    {
      tenHang: 'Hộp giảm tốc cho động cơ',
      ungVien4: ['8483', '8501'],
      laBoPhan: true,
    },
    {
      kemRuiRo: false,
      dungB0: false,
      maxSuaVet: 0,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số') {
          return { quyetDinh: 'CHON', chon: 'bieu:8483', trich: xayVetDayDuTuMa('84831010')[0].trich };
        }
        const dich = ctx.nutHienTai === 'bieu:8483' ? 'bieu:848310' : 'bieu:84831010';
        return { quyetDinh: 'CHON', chon: dich, trich: [{ id: dich, cau: chu(dich) }] };
      },
    },
  );
  kiem('bộ đi bậc: thiếu vết CG2 khi maxSuaVet=0 bị chặn CHUA_DU_CAN_CU (THIEU_VET_CG2_PXVI)',
    kqBiChan.trangThai === TRANG_THAI_H4.CHUA_DU_CAN_CU
    && kqBiChan.daChot === false
    && kqBiChan.kiemVet?.vet?.[0]?.soatChuGiai2PhanXVI?.lyDo === 'THIEU_VET_CG2_PXVI');

  // Máy hoàn chỉnh laBoPhan=false trong bộ đi bậc: không đính batBuocChuGiai2PhanXVI và vẫn CHOT bình thường
  let thayCg2ChoMayHoanChinh = false;
  const kqMay = await diBacPhanLoai(
    { tenHang: 'Động cơ điện một chiều', nhom4DauVao: '8501', laBoPhan: false },
    {
      kemRuiRo: false,
      dungB0: false,
      chonBuoc: async (goi, ctx) => {
        if (goi.bac === '4 số') {
          thayCg2ChoMayHoanChinh = Boolean(goi.batBuocChuGiai2PhanXVI);
          return { quyetDinh: 'CHON', chon: 'bieu:8501', trich: xayVetDayDuTuMa('85011021')[0].trich };
        }
        const chuoi = xayVetDayDuTuMa('85011021');
        const idx = chuoi.findIndex((b) => b.chon === ctx.nutHienTai);
        const buocKe = chuoi[idx + 1];
        return { quyetDinh: 'CHON', chon: buocKe.chon, trich: buocKe.trich };
      },
    },
  );
  kiem('bộ đi bậc: máy hoàn chỉnh laBoPhan=false không nhận batBuocChuGiai2PhanXVI và CHOT không cần vết CG2',
    thayCg2ChoMayHoanChinh === false && kqMay.trangThai === TRANG_THAI_H4.CHOT && kqMay.kiemVet?.dat === true);
} finally {
  if (coCu === undefined) delete process.env.HS_BAT_BUOC_VET_CG2_PXVI;
  else process.env.HS_BAT_BUOC_VET_CG2_PXVI = coCu;
  datLaiGoiBac();
}

xong();
