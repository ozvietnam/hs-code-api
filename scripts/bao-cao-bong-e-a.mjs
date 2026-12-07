#!/usr/bin/env node
/**
 * scripts/bao-cao-bong-e-a.mjs — Đọc báo cáo chạy bóng E → A (H3, HS_BONG_TRI_THUC_E_A) hoặc chạy bộ đo mẫu ERP.
 *
 * Dùng:
 *   node scripts/bao-cao-bong-e-a.mjs [--tu=YYYY-MM-DD] [--den=YYYY-MM-DD] [--ben-goi=erp,cong-oz] [--json]
 *   node scripts/bao-cao-bong-e-a.mjs --do-mau [--json]
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { baoCaoBongEA, danhGiaLoEA, NGAY_BAO_CAO } = require('../lib/tri-thuc/bong-e-a');

/**
 * 20 ca công khai đã ẩn danh (19 ca ERP từ docs/mui-khoan/cum-erp-8481-8538-4016.md + 1 ca chuẩn 39.26 "Móng tay giả")
 * mô phỏng đầu vào tiếng Trung + kết quả hiểu hàng vòng 1 (queryUnderstanding) đi qua Cửa A (không LLM, 0 dữ liệu riêng tư).
 */
export const BO_MAU_ERP_H3 = [
  { stt: 7, nameZh: '304不锈钢单冷厨房水槽水龙头', queryUnderstanding: { applied: true, searchTextVi: 'Vòi nước lạnh đơn cho bồn rửa bếp, bằng thép không gỉ 304', productFactsVi: { tenHangVi: 'Vòi nước lạnh đơn cho bồn rửa bếp, bằng thép không gỉ 304' } }, maDoiChung: '84818097' },
  { stt: 28, nameZh: '304不锈钢入墙式厨房水龙头', queryUnderstanding: { applied: true, searchTextVi: 'Vòi nước bồn rửa bếp gắn tường, ren 21, thép không gỉ 304', productFactsVi: { tenHangVi: 'Vòi nước bồn rửa bếp gắn tường, ren 21, thép không gỉ 304' } }, maDoiChung: '84818097' },
  { stt: 59, nameZh: '304不锈钢手动水槽排水阀', queryUnderstanding: { applied: true, searchTextVi: 'Van xả bồn rửa thao tác bằng tay, thép không gỉ 304', productFactsVi: { tenHangVi: 'Van xả bồn rửa thao tác bằng tay, thép không gỉ 304' } }, maDoiChung: '84818097' },
  { stt: 18, nameZh: '6V微型电磁阀', queryUnderstanding: { applied: true, searchTextVi: 'Van điện từ 6V', productFactsVi: { tenHangVi: 'Van điện từ 6V' } }, maDoiChung: '84818099' },
  { stt: 48, nameZh: '暗装感应小便斗冲洗阀', queryUnderstanding: { applied: true, searchTextVi: 'Van xả cảm ứng lắp âm tường cho bồn tiểu', productFactsVi: { tenHangVi: 'Van xả cảm ứng lắp âm tường cho bồn tiểu' } }, maDoiChung: '84818099' },
  { stt: 54, nameZh: '洗衣机排水阀', queryUnderstanding: { applied: true, searchTextVi: 'Van xả nước của máy giặt', productFactsVi: { tenHangVi: 'Van xả nước của máy giặt' } }, maDoiChung: '84818099' },
  { stt: 10, nameZh: '1746-P2 PLC电源模块', queryUnderstanding: { applied: true, searchTextVi: 'Mô-đun nguồn 1746-P2, đầu vào 120/240VAC, đầu ra 5VDC và 24VDC, dùng cho PLC', productFactsVi: { tenHangVi: 'Mô-đun nguồn 1746-P2, đầu vào 120/240VAC, đầu ra 5VDC và 24VDC, dùng cho PLC' } }, maDoiChung: '85044090' },
  { stt: 16, nameZh: 'AS-F485 PLC通讯模块', queryUnderstanding: { applied: true, searchTextVi: 'Mô-đun truyền thông AS-F485 dùng cho bảng điều khiển PLC dòng AS, cổng RS-485, nguồn 24VDC', productFactsVi: { tenHangVi: 'Mô-đun truyền thông AS-F485 dùng cho bảng điều khiển PLC dòng AS, cổng RS-485, nguồn 24VDC' } }, maDoiChung: '85389019' },
  { stt: 49, nameZh: '16点数字量输入扩展模块', queryUnderstanding: { applied: true, searchTextVi: 'Mô-đun đầu vào số 16 điểm, mở rộng tín hiệu PLC', productFactsVi: { tenHangVi: 'Mô-đun đầu vào số 16 điểm, mở rộng tín hiệu PLC' } }, maDoiChung: '85389019' },
  { stt: 8, nameZh: '工程塑料齿轮', queryUnderstanding: { applied: true, searchTextVi: 'Bánh răng nhựa kỹ thuật dùng cho máy công nghiệp', productFactsVi: { tenHangVi: 'Bánh răng nhựa kỹ thuật dùng cho máy công nghiệp' } }, maDoiChung: '84839099' },
  { stt: 50, nameZh: 'POM塑胶直齿轮', queryUnderstanding: { applied: true, searchTextVi: 'Bánh răng trụ bằng nhựa POM', productFactsVi: { tenHangVi: 'Bánh răng trụ bằng nhựa POM' } }, maDoiChung: '84839099' },
  { stt: 61, nameZh: '工业橡胶密封圈', queryUnderstanding: { applied: true, searchTextVi: 'Gioăng cao su kỹ thuật chịu dầu', productFactsVi: { tenHangVi: 'Gioăng cao su kỹ thuật chịu dầu' } }, maDoiChung: '40169390' },
  { stt: 64, nameZh: '隔膜泵橡胶隔膜配件', queryUnderstanding: { applied: true, searchTextVi: 'Phụ tùng bơm màng, màng bơm', productFactsVi: { tenHangVi: 'Phụ tùng bơm màng, màng bơm' } }, maDoiChung: '40169959' },
  { stt: 33, nameZh: '10升工业塑料储水桶', queryUnderstanding: { applied: true, searchTextVi: 'Bình chứa nước bằng nhựa tổng hợp 10 lít', productFactsVi: { tenHangVi: 'Bình chứa nước bằng nhựa tổng hợp 10 lít' } }, maDoiChung: '39233090' },
  { stt: 35, nameZh: '80B橡胶刮墨刀', queryUnderstanding: { applied: true, searchTextVi: 'Dao gạt mực bằng cao su 80B, bộ phận máy in PCB', productFactsVi: { tenHangVi: 'Dao gạt mực bằng cao su 80B, bộ phận máy in PCB' } }, maDoiChung: ['400821', '401699'] },
  { stt: 37, nameZh: '全自动烤鱿鱼压片拉丝机', queryUnderstanding: { applied: true, searchTextVi: 'Máy nướng, ép dẹt và xé sợi mực tự động', productFactsVi: { tenHangVi: 'Máy nướng, ép dẹt và xé sợi mực tự động' } }, maDoiChung: '84388021' },
  { stt: 55, nameZh: 'C100智能温控仪', queryUnderstanding: { applied: true, searchTextVi: 'Đồng hồ điều khiển nhiệt độ thông minh C100', productFactsVi: { tenHangVi: 'Đồng hồ điều khiển nhiệt độ thông minh C100' } }, maDoiChung: '9032' },
  { stt: 58, nameZh: '62L多功能巴氏杀菌冰淇淋机', queryUnderstanding: { applied: true, searchTextVi: 'Máy thanh trùng và làm đông kem đa năng 62L', productFactsVi: { tenHangVi: 'Máy thanh trùng và làm đông kem đa năng 62L' } }, maDoiChung: '84198919' },
  { stt: 9, nameZh: '犬猫配合饲料', queryUnderstanding: { applied: true, searchTextVi: 'Thức ăn hỗn hợp cho chó mèo', productFactsVi: { tenHangVi: 'Thức ăn hỗn hợp cho chó mèo' } }, maDoiChung: '23091010' },
  { stt: 3926, tenHang: 'Móng tay giả', queryUnderstanding: { applied: false }, maDoiChung: '39269099' },
];

async function main() {
  const args = process.argv.slice(2);
  const lay = (k) => {
    const hit = args.find((a) => a.startsWith(`--${k}=`));
    return hit ? hit.slice(k.length + 3).trim() : null;
  };
  const laJson = args.includes('--json');

  if (args.includes('--do-mau')) {
    const kq = await danhGiaLoEA(BO_MAU_ERP_H3);
    if (laJson) {
      console.log(JSON.stringify(kq, null, 2));
    } else {
      console.log(`Đo mẫu E → A (H3, ${kq.tong} ca công khai, không LLM):`);
      console.log(`  - Đã chạy: ${kq.soChay}/${kq.tong} · bỏ qua: ${kq.soBoQua}`);
      console.log(`  - Cửa A có nhóm 4 số đúng (toàn Cửa A): ${kq.coNhomDungCuaA}/${kq.soChay} · từ thực thể: ${kq.coNhomDungThucThe}/${kq.soChay} · rỗng thực thể: ${kq.rongThucThe}`);
      console.log(`  - Tự kết luận 1 lượt: ${kq.soKetLuan} (đúng 8 số: ${kq.soKetLuanDungMa8}, đúng 4 số: ${kq.soKetLuanDungNhom4}, SAI: ${kq.soKetLuanSai})`);
      console.log(`  - Gói vượt 8.192 byte: ${kq.vuot8Kb}`);
    }
    if (kq.soKetLuanSai > 0 || kq.vuot8Kb > 0) process.exit(1);
    return;
  }

  const tu = lay('tu');
  const den = lay('den');
  const benGoi = lay('ben-goi');
  if ((tu && !NGAY_BAO_CAO.test(tu)) || (den && !NGAY_BAO_CAO.test(den))) {
    console.error('Lỗi: --tu và --den phải theo định dạng YYYY-MM-DD');
    process.exit(2);
  }
  const bc = baoCaoBongEA({ tu, den, benGoi });
  if (laJson) {
    console.log(JSON.stringify(bc, null, 2));
    return;
  }
  console.log(`Báo cáo chạy bóng E → A (cờ=${bc.trangThaiCo}, daCoDuLieu=${bc.daCoDuLieu}):`);
  console.log(`  - Tổng dòng: ${bc.soDong} · chạy thật: ${bc.soLuotChay} · lỗi: ${bc.soLuotLoi} · bỏ qua: ${JSON.stringify(bc.boQua)}`);
  console.log(`  - Cửa A: có thực thể ${bc.cuaA.coThucThe}, rỗng ${bc.cuaA.rongThucThe}, kết luận ${bc.cuaA.coKetLuan}, hỏi khách ${bc.cuaA.coHoiKhach}, vượt 8 KB: ${bc.cuaA.vuot8Kb}`);
  console.log(`  - Đối chiếu động cơ cũ (mẫu số có mã cũ = ${bc.doiChieuDongCoCu.mauSoCoMaCu}): khớp nhóm thực thể ${bc.doiChieuDongCoCu.khopNhomThucThe}, khớp nhóm Cửa A ${bc.doiChieuDongCoCu.khopNhomCuaA}, kết luận trái nhóm cũ ${bc.doiChieuDongCoCu.ketLuanTraiNhom4}`);
  console.log(`  - Chi phí LLM bóng: ${JSON.stringify(bc.chiPhiLlm)} · ms: ${JSON.stringify(bc.ms)}`);
}

if (process.argv[1] && process.argv[1].endsWith('bao-cao-bong-e-a.mjs')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
