// scripts/do-bac-thang-h4.mjs — Kịch bản đo bậc thang T1 / T2 / T3 cho Chặng Đ1 Trục chính H4 (bo-di-bac.js).
// Kiểm định 3 cổng bắt buộc theo ADR-0004 & docs/van-hanh/ke-hoach-ve-dich-2026-12.md:
//   (1) T2 (4 -> 6) sai = 0; (2) T3 (6 -> 8, xuyên :tdN & loại trừ anh em) sai = 0; (3) 3 lượt chạy khớp nhau tuyệt đối.
// Không dùng ký tự phần trăm; không dùng dữ liệu khách hàng riêng tư.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { doBacThangH4, TRANG_THAI_H4 } = require('../lib/tri-thuc/bo-di-bac');

export const BO_CA_CHUAN_H4 = [
  // ── T1: Đầu vào chỉ có mô tả hàng (đầy đủ Cửa A -> Bậc 4 -> Bậc 6 -> Bậc 8 -> kiemVet) ──
  {
    id: 'T1-01-mong-tay-gia',
    tang: 'T1',
    dauVao: { tenHang: 'Móng tay giả' },
    // Có giaDinh "bằng plastic" -> hợp đồng S5 §4 trả REVIEW (bacDaChungMinh=6, kiemVet.dat=true đủ 4 bậc)
    kyVong: { trangThai: TRANG_THAI_H4.CHOT, maChot: '39269099', bacDaChungMinh: 6 },
  },
  {
    id: 'T1-02-may-cua-xich-dung-hoi-bac-6',
    tang: 'T1',
    dauVao: { tenHang: 'Máy cưa xích' },
    kyVong: { trangThai: TRANG_THAI_H4.DUNG_HOI, bacDaChungMinh: 4 },
  },
  {
    id: 'T1-03-van-dien-tu-6v-thieu-du-kien',
    tang: 'T1',
    dauVao: { tenHang: 'Van điện từ 6V' },
    kyVong: { trangThai: TRANG_THAI_H4.DUNG_HOI, bacDaChungMinh: 4 },
  },
  {
    id: 'T1-04-chuong-chua-phu-tu-dien',
    tang: 'T1',
    dauVao: { tenHang: 'Bộ linh kiện ô tô dạng rời CKD chưa lắp ráp', chuongDuKien: '98' },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHUA_PHU_TU_DIEN,
      bacDaChungMinh: null,
      canFallbackDongCoCu: true,
    },
  },

  // ── T2: Đưa sẵn nhóm 4 số đúng (4 -> 6 -> 8 hoặc dừng hỏi đúng bậc 6) ──
  {
    id: 'T2-01-8481-van-dien-tu-ong-nuoc',
    tang: 'T2',
    dauVao: {
      nhom4DauVao: '8481',
      tenHang: 'Van điện từ 6V',
      moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
      duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      phanNhom6: '848180',
      maChot: '84818099',
      bacDaChungMinh: 8,
      yeuCauXuyenTd: true,
    },
  },
  {
    id: 'T2-02-8414-bo-canh-quat-thap-giai-nhiet',
    tang: 'T2',
    dauVao: {
      nhom4DauVao: '8414',
      tenHang: 'Bộ cánh quạt tháp giải nhiệt',
      moTa: 'Bộ cánh quạt của tháp giải nhiệt công nghiệp nhập rời không kèm motor',
      duKien: { laBoPhanQuat: true },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      phanNhom6: '841490',
      maChot: '84149029',
      bacDaChungMinh: 8,
    },
  },
  {
    id: 'T2-03-8467-may-cua-xich-thieu-dong-co',
    tang: 'T2',
    dauVao: {
      nhom4DauVao: '8467',
      tenHang: 'Máy cưa xích cầm tay',
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.DUNG_HOI,
      bacDaChungMinh: 4,
    },
  },
  {
    id: 'T2-04-8431-bo-phan-van-thang-may-chu-84281031',
    tang: 'T2',
    dauVao: {
      nhom4DauVao: '8431',
      tenHang: 'Con lăn dẫn hướng vận thăng',
      moTa: 'Con lăn dẫn hướng chuyên dùng cho vận thăng chở người',
      mayChu: { ten: 'Vận thăng chở người', nhom: '8428', phanNhom: '842810', ma8: '84281031' },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      phanNhom6: '843131',
      maChot: '84313120',
      bacDaChungMinh: 8,
    },
  },

  // ── T3: Đưa sẵn phân nhóm 6 số đúng (6 -> :tdN -> 8 hoặc dừng hỏi đúng bậc 8) ──
  {
    id: 'T3-01-848180-xuyen-hai-tang-td6-ve-84818099',
    tang: 'T3',
    dauVao: {
      phanNhom6DauVao: '848180',
      tenHang: 'Van điện từ 6V',
      moTa: 'Van điện từ đóng mở đường ống nước sinh hoạt, thân nhựa PVC',
      duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'nhua', coCheDieuKhien: 'dien_tu' },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      maChot: '84818099',
      bacDaChungMinh: 8,
      yeuCauXuyenTd: true,
    },
  },
  {
    id: 'T3-02-848180-voi-nuoc-dong-84818098',
    tang: 'T3',
    dauVao: {
      phanNhom6DauVao: '848180',
      tenHang: 'Vòi nước bằng đồng',
      moTa: 'Vòi nước bằng đồng dùng cho bồn rửa đường kính trong 1.5 cm, điều khiển bằng tay',
      duKien: { truyenDongThuyLucKhiNen: false, laVoiNuoc: true, vatLieu: 'dong', duongKinhTrongCm: 1.5, coCheDieuKhien: 'tay' },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      maChot: '84818098',
      bacDaChungMinh: 8,
      yeuCauXuyenTd: true,
    },
  },
  {
    id: 'T3-03-848180-van-tay-inox-duoi-3kg-84818097',
    tang: 'T3',
    dauVao: {
      phanNhom6DauVao: '848180',
      tenHang: 'Van đóng mở đường ống nước inox điều khiển bằng tay',
      moTa: 'Van đóng mở đường ống nước bằng thép không gỉ điều khiển bằng tay, khối lượng 1.2 kg',
      duKien: { truyenDongThuyLucKhiNen: false, vatLieu: 'thep_khong_gi', coCheDieuKhien: 'tay', khoiLuongKg: 1.2 },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      maChot: '84818097',
      bacDaChungMinh: 8,
      yeuCauXuyenTd: true,
    },
  },
  {
    id: 'T3-04-841490-bo-canh-quat-84149029',
    tang: 'T3',
    dauVao: {
      phanNhom6DauVao: '841490',
      tenHang: 'Bộ cánh quạt tháp giải nhiệt',
      moTa: 'Bộ cánh quạt của tháp giải nhiệt công nghiệp nhập rời không kèm motor',
      duKien: { laBoPhanQuat: true },
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.CHOT,
      maChot: '84149029',
      bacDaChungMinh: 8,
    },
  },
  {
    id: 'T3-05-392690-thieu-du-kien-dung-hoi-bac-8',
    tang: 'T3',
    dauVao: {
      phanNhom6DauVao: '392690',
      tenHang: 'Chi tiết nhựa công nghiệp',
    },
    kyVong: {
      trangThai: TRANG_THAI_H4.DUNG_HOI,
      bacDaChungMinh: 6,
    },
  },
];

async function main() {
  const args = new Set(process.argv.slice(2));
  const laJson = args.has('--json');
  const kq = await doBacThangH4(BO_CA_CHUAN_H4, { soLuot: 3, goiDu: true, kemRuiRo: false });

  if (laJson) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(`=== ĐO BẬC THANG H4 (${kq.phienBan}) — ${kq.tongCa} ca x ${kq.soLuotMoiCa} lượt ===`);
    for (const t of ['T1', 'T2', 'T3']) {
      const s = kq.thongKe[t];
      console.log(`  ${t}: đúng ${s.dung} / ${s.tong} · sai ${s.sai}`);
    }
    console.log(`  Khớp 3 lượt tất cả ca: ${kq.khopBaLuotTatCa ? 'DAT' : 'KHONG_DAT'}`);
    console.log(`  Cổng mở H4: ${kq.datCongH4 ? 'DAT' : 'CHUA_DAT'}`);
    for (const c of kq.chiTiet) {
      const tag = c.ketLuan === 'DUNG' ? 'PASS' : 'FAIL';
      console.log(`  ${tag} [${c.tang}] ${c.id} -> trangThai=${c.trangThai} ma=${c.maChot || 'null'} bac=${c.bacDaChungMinh} kv=${c.kiemVetDat} buoc=${c.soBuocVet} luot=${c.khopLuot ? '3/3' : 'LECH'} (${c.vetChon.join(' -> ')})`);
      if (c.lyDoSai.length) console.log(`       lyDoSai: ${c.lyDoSai.join('; ')}`);
    }
  }

  if (!kq.datCongH4) {
    process.exitCode = 1;
  }
}

const duongDanHienTai = path.resolve(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]) === duongDanHienTai) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
