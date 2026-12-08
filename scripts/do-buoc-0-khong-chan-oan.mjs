#!/usr/bin/env node
/**
 * scripts/do-buoc-0-khong-chan-oan.mjs
 *
 * Đo thực chứng phản biện nhận xét của QT trên PR #2814:
 *   Đo xem có bao nhiêu đề hàng thật chứa từ trong TU_RONG_NGHIA / RE_ZH_RONG
 *   bị S1b đơn lẻ (danhGiaDuBanChatB0) xếp RONG_CA_HAI_BAN_CHAT oan (chặn trần 0),
 *   so sánh trực tiếp với Nhóm 0 hoàn chỉnh (hieuHangBuoc0):
 *     - 48 đề hàng thật (chứa đủ nhóm từ trong TU_RONG_NGHIA / RE_ZH_RONG):
 *       hieuHangBuoc0 phải đạt 0/48 chặn oan (tranBacChoPhep > 0, choPhepTimUngVien = true, cauTruyVanCuaA sạch).
 *     - 6 đề rỗng thật sự:
 *       hieuHangBuoc0 và S1b đều phải khóa 6/6 ở tranBacChoPhep === 0, choPhepTimUngVien === false.
 *
 * Tuyệt đối không dùng ký tự phần trăm, không gọi LLM/mạng.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const { hieuHangBuoc0, TRANG_THAI_BAN_CHAT_B0 } = require(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'));
const { danhGiaDuBanChatB0 } = require(path.join(GOC, 'lib/tri-thuc/cong-ban-chat-b0.js'));

const RE_CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_DU_LIEU_CAM = new RegExp(
  `(?:${['192', '168', ''].join('\\.')}|${['oz', 'export'].join('-')}|${['oz', 'gold'].join('-')})`,
  'i'
);

const DE_HANG_THAT = [
  // 6 ca mẫu trong yêu cầu đo chuẩn PR #2814
  { id: 't01', tuRong: 'phụ kiện', input: 'Phụ kiện van bi inox DN25' },
  { id: 't02', tuRong: 'thiết bị', input: 'Thiết bị cảm biến tiệm cận DC24V' },
  { id: 't03', tuRong: '配件', input: '配件 气动隔膜泵 304不锈钢' },
  { id: 't04', tuRong: 'linh kiện', input: 'Linh kiện mô-đun đầu vào số PLC DC24V' },
  { id: 't05', tuRong: 'dụng cụ', input: 'Dụng cụ bơm nước ly tâm trục ngang 220V' },
  { id: 't06', tuRong: 'sản phẩm', input: 'Sản phẩm tấm nhựa POM 10x500x1000mm' },

  // Phủ đầy đủ các từ trong TU_RONG_NGHIA (tiếng Việt & tiếng Anh) nhưng mang bản chất hàng thật
  { id: 't07', tuRong: 'vật tư', input: 'Vật tư gioăng cao su NBR đường kính 30mm' },
  { id: 't08', tuRong: 'phụ tùng', input: 'Phụ tùng phớt làm kín cơ khí trục bơm' },
  { id: 't09', tuRong: 'máy móc', input: 'Máy móc máy thanh trùng sữa 60L 220V' },
  { id: 't10', tuRong: 'loại khác', input: 'Loại khác đầu dò nhiệt độ PT100' },
  { id: 't11', tuRong: 'model', input: 'Model REX-C100 bộ điều khiển nhiệt độ AC220V' },
  { id: 't12', tuRong: 'model', input: 'Model MDR-60-24 bộ nguồn chuyển mạch DIN' },
  { id: 't13', tuRong: 'spare part', input: 'Spare part cảm biến quang điện' },
  { id: 't14', tuRong: 'spare part', input: 'Spare part van một chiều đồng' },
  { id: 't15', tuRong: 'accessories', input: 'Accessories vòng đệm cao su O-ring' },
  { id: 't16', tuRong: 'accessories', input: 'Accessories dây đai răng đồng bộ HTD 1200mm' },
  { id: 't17', tuRong: 'thiết bị', input: 'Thiết bị công tắc hành trình' },
  { id: 't18', tuRong: 'thiết bị', input: 'Thiết bị bộ mã hóa vòng quay encoder' },
  { id: 't19', tuRong: 'thiết bị', input: 'Thiết bị quạt ly tâm công nghiệp' },
  { id: 't20', tuRong: 'thiết bị', input: 'Thiết bị lọc chất lỏng dạng túi inox' },
  { id: 't21', tuRong: 'phụ kiện', input: 'Phụ kiện tay gạt van công nghiệp' },
  { id: 't22', tuRong: 'phụ kiện', input: 'Phụ kiện mặt bích nhựa PVC' },
  { id: 't23', tuRong: 'phụ tùng', input: 'Phụ tùng con trượt dẫn hướng tuyến tính' },
  { id: 't24', tuRong: 'phụ tùng', input: 'Phụ tùng hộp giảm tốc bánh răng' },
  { id: 't25', tuRong: 'linh kiện', input: 'Linh kiện cuộn hút van điện từ' },
  { id: 't26', tuRong: 'linh kiện', input: 'Linh kiện rơ le bảo vệ quá tải nhiệt' },
  { id: 't27', tuRong: 'dụng cụ', input: 'Dụng cụ kích nâng thủy lực' },
  { id: 't28', tuRong: 'dụng cụ', input: 'Dụng cụ vặn bu lông khí nén cầm tay' },
  { id: 't29', tuRong: 'máy móc', input: 'Máy móc máy hàn nhiệt miệng túi' },
  { id: 't30', tuRong: 'loại khác', input: 'Loại khác máy biến áp cách ly' },
  { id: 't31', tuRong: 'loại khác', input: 'Loại khác máy đo đa năng cầm tay' },
  { id: 't32', tuRong: 'bộ phận', input: 'Bộ phận nòng xi lanh máy ép phun nhựa' },
  { id: 't33', tuRong: 'hàng mẫu', input: 'Hàng mẫu rơ le bán dẫn đóng cắt' },
  { id: 't34', tuRong: 'sản phẩm', input: 'Sản phẩm băng keo đóng thùng BOPP' },
  { id: 't35', tuRong: 'vật tư', input: 'Vật tư túi nhựa PE tự khóa' },
  { id: 't36', tuRong: 'tiêu hao', input: 'Vật tư tiêu hao thanh gạt mực máy in lụa' },
  { id: 't37', tuRong: 'item', input: 'Item bộ khuếch đại cảm biến sợi quang' },
  { id: 't38', tuRong: 'goods', input: 'Goods bộ chỉnh lưu cầu ba pha' },
  { id: 't39', tuRong: 'product', input: 'Product bộ nghịch lưu công nghiệp' },

  // Phủ đầy đủ các cụm tiếng Trung trong RE_ZH_RONG kèm hàng hóa thật
  { id: 't40', tuRong: '配件', input: '配件 球阀' },
  { id: 't41', tuRong: '配件', input: '配件 减压阀' },
  { id: 't42', tuRong: '耗材', input: '耗材 硅胶管' },
  { id: 't43', tuRong: '耗材', input: '耗材 包装胶带' },
  { id: 't44', tuRong: '零件', input: '零件 滚珠轴承' },
  { id: 't45', tuRong: '零件', input: '零件 联轴器' },
  { id: 't46', tuRong: '设备', input: '设备 离心风机' },
  { id: 't47', tuRong: '设备', input: '设备 真空包装机' },
  { id: 't48', tuRong: '产品', input: '产品 亚克力板' },
  { id: 't49', tuRong: '产品', input: '产品 塑料托盘' },
  { id: 't50', tuRong: '附件', input: '附件 机械密封件' },
];

const DE_RONG_THAT_SU = [
  { id: 'r01', input: 'Phụ kiện hàng mẫu' },
  { id: 'r02', input: 'Linh kiện vật tư thiết bị' },
  { id: 'r03', input: '配件 耗材' },
  { id: 'r04', input: '产品 样品 物料' },
  { id: 'r05', input: 'Spare parts accessories sample' },
  { id: 'r06', input: '【厂家直销】现货包邮 配件 零件' },
];

function main() {
  let passed = 0;
  let b0ChanOan = 0;
  const dsS1bChanOan = [];

  for (const ca of DE_HANG_THAT) {
    const b0 = hieuHangBuoc0(ca.input);
    const s1b = danhGiaDuBanChatB0(ca.input);

    const s1bBiChanOan =
      s1b.trangThaiBanChat === TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT ||
      s1b.tranBacChoPhep === 0 ||
      !s1b.choPhepTimUngVien;
    if (s1bBiChanOan) {
      dsS1bChanOan.push({ id: ca.id, tuRong: ca.tuRong, input: ca.input, b0Tran: b0.tranBacChoPhep, b0CuaA: b0.cauTruyVanCuaA });
    }

    const b0BiChanOan =
      b0.trangThaiBanChat === TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT ||
      b0.tranBacChoPhep === 0 ||
      !b0.choPhepTimUngVien ||
      !b0.cauTruyVanCuaA ||
      RE_CJK.test(b0.cauTruyVanCuaA);
    if (b0BiChanOan) {
      b0ChanOan += 1;
    }

    assert.equal(b0.khongChotMaHsTaiB0, true, `${ca.id}: Bước 0 không được chốt mã HS`);
    assert.notEqual(
      b0.trangThaiBanChat,
      TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT,
      `${ca.id} ("${ca.input}"): bị xếp RONG_CA_HAI_BAN_CHAT oan`
    );
    assert.ok(b0.tranBacChoPhep > 0, `${ca.id} ("${ca.input}"): tranBacChoPhep bị khóa về 0`);
    assert.equal(b0.choPhepTimUngVien, true, `${ca.id} ("${ca.input}"): choPhepTimUngVien phải là true`);
    assert.ok(
      typeof b0.cauTruyVanCuaA === 'string' && b0.cauTruyVanCuaA.trim().length > 0,
      `${ca.id} ("${ca.input}"): cauTruyVanCuaA không được rỗng/null`
    );
    assert.ok(
      !RE_CJK.test(b0.cauTruyVanCuaA),
      `${ca.id} ("${ca.input}"): cauTruyVanCuaA còn sót chữ Hán: ${b0.cauTruyVanCuaA}`
    );

    passed += 1;
  }

  let r0RongDungB0 = 0;
  let r0RongDungS1b = 0;
  for (const ca of DE_RONG_THAT_SU) {
    const b0 = hieuHangBuoc0(ca.input);
    const s1b = danhGiaDuBanChatB0(ca.input);

    assert.equal(b0.khongChotMaHsTaiB0, true, `${ca.id}: Bước 0 không được chốt mã HS`);
    assert.equal(b0.tranBacChoPhep, 0, `${ca.id} ("${ca.input}"): hieuHangBuoc0 phải khóa tranBacChoPhep === 0`);
    assert.equal(b0.choPhepTimUngVien, false, `${ca.id} ("${ca.input}"): hieuHangBuoc0 phải khóa choPhepTimUngVien === false`);
    assert.equal(b0.cauTruyVanCuaA, null, `${ca.id} ("${ca.input}"): hieuHangBuoc0 phải trả cauTruyVanCuaA === null`);
    assert.equal(
      b0.trangThaiBanChat,
      TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT,
      `${ca.id} ("${ca.input}"): hieuHangBuoc0 phải xếp RONG_CA_HAI_BAN_CHAT`
    );
    r0RongDungB0 += 1;

    assert.equal(s1b.tranBacChoPhep, 0, `${ca.id} ("${ca.input}"): S1b đơn lẻ phải khóa tranBacChoPhep === 0`);
    assert.equal(s1b.choPhepTimUngVien, false, `${ca.id} ("${ca.input}"): S1b đơn lẻ phải khóa choPhepTimUngVien === false`);
    r0RongDungS1b += 1;

    passed += 1;
  }

  // Kiểm vệ sinh mã nguồn chính tệp này và buoc-0-hieu-hang.js
  const maNguonDo = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  const maNguonB0 = fs.readFileSync(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'), 'utf8');
  const CAM_URL_PROP = '.' + ['path', 'name'].join('');
  assert.ok(!maNguonDo.includes(KY_TU_PHAN_TRAM), 'do-buoc-0-khong-chan-oan.mjs cấm chứa ký tự phần trăm');
  assert.ok(!maNguonB0.includes(KY_TU_PHAN_TRAM), 'buoc-0-hieu-hang.js cấm chứa ký tự phần trăm');
  assert.ok(!maNguonDo.includes(CAM_URL_PROP), 'Cấm truy cập thuộc tính path trên URL, dùng fileURLToPath');
  assert.ok(!RE_DU_LIEU_CAM.test(maNguonDo), 'Cấm chuỗi nội bộ/riêng tư trong kịch bản đo');
  assert.ok(!RE_DU_LIEU_CAM.test(maNguonB0), 'Cấm chuỗi nội bộ/riêng tư trong buoc-0-hieu-hang.js');
  passed += 1;

  console.log('=== DO KHONG CHAN OAN BUOC 0 (PR #2814 - TU_RONG_NGHIA / RE_ZH_RONG) ===');
  console.log(`1. De hang THAT co tu rong nghia: ${DE_HANG_THAT.length} ca`);
  console.log(`   - S1b don le (danhGiaDuBanChatB0) chan oan RONG_CA_HAI_BAN_CHAT: ${dsS1bChanOan.length}/${DE_HANG_THAT.length} ca`);
  console.log(`   - Nhom 0 hoan chinh (hieuHangBuoc0) chan oan: ${b0ChanOan}/${DE_HANG_THAT.length} ca`);
  for (const x of dsS1bChanOan) {
    console.log(`     * [${x.id}] (${x.tuRong}) "${x.input}" -> S1b=0 (chan oan) | hieuHangBuoc0 tran=${x.b0Tran}, cuaA="${x.b0CuaA}"`);
  }
  console.log(`2. De RONG THAT SU:`);
  console.log(`   - hieuHangBuoc0 chan dung (tran=0, choPhep=false): ${r0RongDungB0}/${DE_RONG_THAT_SU.length} ca`);
  console.log(`   - S1b don le chan dung (tran=0, choPhep=false): ${r0RongDungS1b}/${DE_RONG_THAT_SU.length} ca`);
  console.log(`PASS do-buoc-0-khong-chan-oan: 0/${DE_HANG_THAT.length} chan oan va ${r0RongDungB0}/${DE_RONG_THAT_SU.length} rong that su`);
  console.log(`do-buoc-0-khong-chan-oan: ${passed} passed, 0 failed`);
}

main();
