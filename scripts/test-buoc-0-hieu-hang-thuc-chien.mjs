#!/usr/bin/env node
/**
 * scripts/test-buoc-0-hieu-hang-thuc-chien.mjs
 *
 * Chứng minh số đo Trước / Sau thật giữa S1 đơn lẻ (chuanHoaB0) và Nhóm 0 hoàn chỉnh (hieuHangBuoc0):
 *   - 26 ca 1688/Taobao rao bán dày đặc nhiễu + điểm mù ERP (Ch.84, 85, 90, 39, 40)
 *   - 3 ca gỡ nút thắt cổ chai trần bậc mở dần (ADR-0016)
 *   - 3 ca phanh an toàn bắt buộc (rỗng cả 2 bản chất hoặc mâu thuẫn tên với model -> tranBacChoPhep = 0)
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const { chuanHoaB0 } = require(path.join(GOC, 'lib/tri-thuc/dinh-danh-b0.js'));
const {
  hieuHangBuoc0,
  datLaiBoNhoDemBuoc0,
  TRANG_THAI_BAN_CHAT_B0,
} = require(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'));
const { timTriThuc } = require(path.join(GOC, 'lib/tri-thuc/cua-vao-cong.js'));
const { searchCandidates } = require(path.join(GOC, 'lib/search-utils.js'));
const { timCau } = require(path.join(GOC, 'lib/tri-thuc/chi-muc.js'));
const { tradeClassifyHints } = require(path.join(GOC, 'lib/trade-classify-hints.js'));

const RE_CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

async function timNhom4TatDinh(cauTruyVanCuaA) {
  const s = new Set();
  if (!cauTruyVanCuaA) return s;
  const a = await timTriThuc(cauTruyVanCuaA, { gioiHan: 8 });
  for (const e of a.thucThe || []) {
    const m = String(e.id || '').match(/^(?:bieu|chuong):(\d{4})/);
    if (m) s.add(m[1]);
    if (e.chot?.ma && /^\d{4}/.test(e.chot.ma)) s.add(e.chot.ma.slice(0, 4));
  }
  for (const c of searchCandidates(cauTruyVanCuaA, 25) || []) {
    if (c.hsCode && /^\d{4}/.test(c.hsCode)) s.add(c.hsCode.slice(0, 4));
  }
  for (const c of timCau(cauTruyVanCuaA, { cumCon: true, gioiHan: 25 }) || []) {
    const m = String(c.nut || c.id || '').match(/^bieu:(\d{4})/);
    if (m) s.add(m[1]);
  }
  const t = tradeClassifyHints(cauTruyVanCuaA);
  for (const m of t?.matches || []) {
    for (const cand of m.candidates || []) {
      if (cand.hsCode && /^\d{4}/.test(cand.hsCode)) s.add(cand.hsCode.slice(0, 4));
    }
  }
  return s;
}

const CA_1688_VA_ERP = [
  { id: 'c01', input: '【厂家直销】304不锈钢厨房冷水水龙头 DN15 现货包邮', kyVong: ['8481'] },
  { id: 'c02', input: '源头工厂 感应冲水阀 自动感应冲水器 DC6V 黄铜阀体 现货', kyVong: ['8481'] },
  { id: 'c03', input: '爆款 气动隔膜泵 不锈钢耐腐蚀输送泵 50x40mm 一件代发', kyVong: ['8413'] },
  { id: 'c04', input: '现货批发 冰淇淋杀菌机 巴氏杀菌机 304不锈钢 60L 220V', kyVong: ['8419'] },
  { id: 'c05', input: '来图定制 自动烤鱿鱼撕丝机 商用304不锈钢 220V 包邮', kyVong: ['8438'] },
  { id: 'c06', input: '跨境专供 塑料直齿轮 POM材质 模数2 齿数40 可开专票', kyVong: ['8483', '3926'], boPhan: true },
  { id: 'c07', input: '现货供应 直线导轨滑块 轴承钢 CNC机床用 120x80mm', kyVong: ['8482', '8483'], boPhan: true },
  { id: 'c08', input: '正品保障 袋式过滤器 304不锈钢过滤罐 PN16 化工液体过滤', kyVong: ['8421'] },
  { id: 'c09', input: '工厂直发 PLC数字量输入模块 DC24V 16点 扩展模块', kyVong: ['8538', '8537'], boPhan: true },
  { id: 'c10', input: '现货速发 PLC通讯模块 RS485通信模块 工业控制柜配件', kyVong: ['8538', '8517', '8537'], boPhan: true },
  { id: 'c11', input: '可开票 导轨开关电源 DIN导轨电源 24V 60W MDR-60-24', kyVong: ['8504'] },
  { id: 'c12', input: '爆款 智能温控器 数显温度控制器 REX-C100 AC220V PID调节', kyVong: ['9032'] },
  { id: 'c13', input: '热销 电感式接近开关 接近传感器 DC24V 检测金属物体', kyVong: ['8536', '9031'] },
  { id: 'c14', input: '源头直供 压力变送器 工业压力传感器 4-20mA 0-1.6MPa', kyVong: ['9026'] },
  { id: 'c15', input: '全新原装 电磁流量计 管道式污水流量测量 DN50 PTFE衬里', kyVong: ['9026'] },
  { id: 'c16', input: '包邮 交流接触器 工业电机控制 AC220V 32A 质保一年', kyVong: ['8536'] },
  { id: 'c17', input: '【精选】工业触摸屏 人机界面HMI 7寸 24V 工厂自动化用', kyVong: ['8537', '8528'] },
  { id: 'c18', input: '零切定制 POM板 聚甲醛板 白色 10x500x1000mm 机加工用', kyVong: ['3920'] },
  { id: 'c19', input: '厂家直销 PTFE板 聚四氟乙烯板 铁氟龙垫板 5x1000x1000mm', kyVong: ['3920'] },
  { id: 'c20', input: '现货批发 TPU气管 聚氨酯气动管 8x5mm 空压机供气管道', kyVong: ['3917'] },
  { id: 'c21', input: '含税运 PU钢丝软管 聚氨酯吸尘风管 直径100mm 木工除尘', kyVong: ['3917'] },
  { id: 'c22', input: '加厚定制 化工塑料储水桶 PE方桶 200L 液体储运包装', kyVong: ['3923', '3925'] },
  { id: 'c23', input: '现货 隔膜泵橡胶膜片 丁腈橡胶NBR 直径180mm 耐油防漏', kyVong: ['4016', '8413'], boPhan: true },
  { id: 'c24', input: '外贸专供 丝印刮墨胶条 聚氨酯刮刀 50x9x1000mm 印刷刮墨', kyVong: ['4016', '3926'], boPhan: true },
  { id: 'c25', input: '量大从优 丁腈橡胶O型圈 耐油密封圈 内径30mm 机械密封', kyVong: ['4016'], boPhan: true },
  { id: 'c26', input: '热卖 橡胶同步带 HTD齿形传动皮带 1200mm 工业机械传动', kyVong: ['4010'], boPhan: true },
];

const CA_MO_NUT_THAT_BAC = [
  {
    id: 'm01',
    input: '【厂家直销】直流电机 24V 铝合金外壳 现货包邮',
    kyVong: ['8501'],
    tranToiThieu: 4,
    moTa: 'Động cơ thiếu W không bị kẹt Bước 0 (S1 khóa null, Nhóm 0 mở thông vào 8501)',
  },
  {
    id: 'm02',
    input: 'Bánh răng trụ răng thẳng đường kính 80mm dùng cho hộp số giảm tốc',
    kyVong: ['8483'],
    tranToiThieu: 4,
    moTa: 'Thiếu chất liệu vẫn mở trần 4 tìm cụm nhóm bánh răng hộp số',
  },
  {
    id: 'm03',
    input: 'Vòi nước bồn rửa chén nóng lạnh đầu ren 21mm',
    kyVong: ['8481'],
    tranToiThieu: 4,
    moTa: 'Đủ hình thái công dụng mở tìm 8481',
  },
];

const CA_PHANH_AN_TOAN = [
  { id: 'p01', input: '【厂家直销】现货包邮 跨境专供 配件', kieu: 'rong' },
  { id: 'p02', input: 'Phụ kiện hàng mẫu linh kiện', kieu: 'rong' },
  {
    id: 'p03',
    input: {
      moTaKhach: '【厂家直销】bộ lọc khí Zonye AR2000 ren 1/4 现货包邮',
      thongSoZh: {
        specs: '品牌：Zonye\n型号：AR2000\n接口尺寸：1/4\n功能：气动调压阀',
      },
    },
    kieu: 'mauThuan',
  },
];

async function main() {
  let truocMoDuoc = 0;
  let sauMoDuoc = 0;
  let sauKhopNhom4 = 0;
  let passed = 0;

  for (const ca of [...CA_1688_VA_ERP, ...CA_MO_NUT_THAT_BAC]) {
    const s1 = chuanHoaB0(ca.input);
    const b0 = hieuHangBuoc0(ca.input);

    if (s1.cauTruyVanCuaA && !RE_CJK.test(s1.cauTruyVanCuaA)) {
      truocMoDuoc += 1;
    }

    assert.equal(b0.khongChotMaHsTaiB0, true, `${ca.id}: Bước 0 tuyệt đối không được chốt mã HS`);
    assert.ok(b0.choPhepTimUngVien, `${ca.id}: phải mở được vào bước tìm ứng viên`);
    assert.ok(b0.cauTruyVanCuaA && !RE_CJK.test(b0.cauTruyVanCuaA), `${ca.id}: cauTruyVanCuaA còn sót chữ Hán hoặc rỗng: ${b0.cauTruyVanCuaA}`);
    assert.ok(b0.tenBanChatVi && !RE_CJK.test(b0.tenBanChatVi), `${ca.id}: tenBanChatVi còn sót chữ Hán: ${b0.tenBanChatVi}`);
    assert.ok(b0.tranBacChoPhep >= (ca.tranToiThieu || 4), `${ca.id}: trần bậc ${b0.tranBacChoPhep} thấp hơn kỳ vọng`);
    if (ca.boPhan) {
      assert.equal(b0.laBoPhanRoi, true, `${ca.id}: phải nhận diện laBoPhanRoi = true`);
    }
    sauMoDuoc += 1;

    const thay = await timNhom4TatDinh(b0.cauTruyVanCuaA);
    const khop = ca.kyVong.some((h4) => thay.has(h4));
    assert.ok(khop, `${ca.id}: "${b0.cauTruyVanCuaA}" không chạm [${ca.kyVong.join(',')}] (thấy [${[...thay].slice(0, 8).join(',')}])`);
    sauKhopNhom4 += 1;
    passed += 1;
  }

  for (const ca of CA_PHANH_AN_TOAN) {
    const b0 = hieuHangBuoc0(ca.input);
    assert.equal(b0.khongChotMaHsTaiB0, true, `${ca.id}: không chốt mã HS`);
    assert.equal(b0.tranBacChoPhep, 0, `${ca.id}: phải dừng ở trần 0`);
    assert.equal(b0.choPhepTimUngVien, false, `${ca.id}: phải khóa choPhepTimUngVien = false`);
    assert.equal(b0.cauTruyVanCuaA, null, `${ca.id}: phải giữ cauTruyVanCuaA = null`);
    if (ca.kieu === 'rong') {
      assert.equal(b0.trangThaiBanChat, TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT);
    } else {
      assert.ok(b0.mauThuan.length > 0, `${ca.id}: phải giữ cảnh báo mâu thuẫn tên vs model`);
    }
    passed += 1;
  }

  // Kiểm thêm trường hợp máy chính có vỏ hợp kim nhôm KHÔNG bị hiểu nhầm thành vỏ rời
  const dongCoVoNhom = hieuHangBuoc0('【厂家直销】直流电机 24V 铝合金外壳 现货包邮');
  assert.equal(dongCoVoNhom.laBoPhanRoi, false, 'Máy chính có vỏ hợp kim nhôm không được đánh nhầm thành bộ phận rời');
  assert.ok(dongCoVoNhom.nhieuDaCat.includes('厂家直销') && dongCoVoNhom.nhieuDaCat.includes('包邮'), 'Phải bóc cụm rao bán TMĐT');
  passed += 1;

  // Kiểm ranh giới từ Latin sau tối ưu pre-check includes() + cache RegExp + nạp lại bộ nhớ đệm (L3)
  const khopDocLap = hieuHangBuoc0('dung dịch H3PO4 công nghiệp đóng can 25kg');
  assert.equal(khopDocLap.khopTuDienBuoc0?.id, 'b0-2838-004', 'Từ độc lập H3PO4 phải khớp đúng b0-2838-004');
  const khopNoiChuoiTraiPhai = hieuHangBuoc0('dung dịch XH3PO4Y công nghiệp đóng can 25kg');
  assert.notEqual(khopNoiChuoiTraiPhai.khopTuDienBuoc0?.id, 'b0-2838-004', 'Chuỗi con nằm trong XH3PO4Y không được lọt ranh giới từ');
  const khopNoiSo = hieuHangBuoc0('dung dịch H3PO400 công nghiệp đóng can 25kg');
  assert.notEqual(khopNoiSo.khopTuDienBuoc0?.id, 'b0-2838-004', 'Chuỗi con H3PO4 trong H3PO400 không được lọt ranh giới từ');
  const shaTruocReset = crypto.createHash('sha256').update(JSON.stringify(khopDocLap)).digest('hex');
  datLaiBoNhoDemBuoc0();
  const shaSauReset = crypto.createHash('sha256').update(JSON.stringify(hieuHangBuoc0('dung dịch H3PO4 công nghiệp đóng can 25kg'))).digest('hex');
  assert.equal(shaSauReset, shaTruocReset, 'Nạp lại bộ nhớ đệm Bước 0 phải giữ nguyên SHA-256 đầu ra');
  passed += 1;

  // Kiểm nạp lười dauMaKhach trong kiemTraMauThuan vẫn dựng đủ gợi hướng nhóm khi gặp mâu thuẫn model
  const mauThuanLocKhiAr2000 = chuanHoaB0('bộ lọc khí AR2000');
  assert.ok(mauThuanLocKhiAr2000.mauThuan.length > 0, 'Mâu thuẫn bộ lọc khí vs van điều áp AR2000 phải được bắt');
  assert.ok(
    mauThuanLocKhiAr2000.mauThuan[0].loiKhach.includes('(gợi hướng nhóm 84.21)'),
    `Mâu thuẫn Kênh 1 AR2000 phải giữ nguyên (gợi hướng nhóm 84.21), nhận: ${mauThuanLocKhiAr2000.mauThuan[0].loiKhach}`
  );
  const mauThuanOngThepI100 = chuanHoaB0('ống thép I100');
  assert.ok(mauThuanOngThepI100.mauThuan.length > 0, 'Mâu thuẫn ống thép vs thép hình I100 phải được bắt');
  assert.ok(
    mauThuanOngThepI100.mauThuan[0].loiKhach.includes('(gợi hướng nhóm 73.06)'),
    `Mâu thuẫn Kênh 1 I100 phải giữ nguyên (gợi hướng nhóm 73.06), nhận: ${mauThuanOngThepI100.mauThuan[0].loiKhach}`
  );
  passed += 1;

  // Kiểm trần độ trễ nóng cho 20 lượt hieuHangBuoc0 (chống tái diễn nghẽn cổ chai regex)
  const mauDoNhanh = [
    'Máy nén khí Atlas Copco GA22VSD',
    'bơm nước ly tâm trục ngang công suất 1.5kW vỏ nhôm',
    'tấm nhựa chống tĩnh điện màu đen kích thước 500x500mm',
    'bộ chuyển đổi nguồn điện xoay chiều sang một chiều 24V 5A',
    'vòng đệm làm kín chịu dầu đường kính trong 30mm dùng cho máy',
  ];
  hieuHangBuoc0(mauDoNhanh[0]);
  const tNhanh0 = performance.now();
  for (let vong = 0; vong < 4; vong++) {
    for (const moTa of mauDoNhanh) {
      hieuHangBuoc0(moTa);
    }
  }
  const tongMs20Luot = performance.now() - tNhanh0;
  assert.ok(tongMs20Luot < 250, `20 lượt nóng hieuHangBuoc0 quá chậm (${tongMs20Luot.toFixed(1)} ms, ngưỡng < 250 ms)`);
  passed += 1;

  const tongHopLe = CA_1688_VA_ERP.length + CA_MO_NUT_THAT_BAC.length;
  console.log(`=== SO DO BUOC 0 (THUC CHIEN 1688/ERP) ===`);
  console.log(`Truoc (S1 chuanHoaB0 don le): ${truocMoDuoc}/${tongHopLe} ca mo duoc Cua A`);
  console.log(`Sau (Nhóm 0 hieuHangBuoc0): ${sauMoDuoc}/${tongHopLe} ca mo duoc Cua A sach chu Han`);
  console.log(`Khop nhom 4 so tat dinh (0 LLM): ${sauKhopNhom4}/${tongHopLe} ca`);
  console.log(`Khoa an toan ca rong/mau thuan: ${CA_PHANH_AN_TOAN.length}/${CA_PHANH_AN_TOAN.length} ca`);
  console.log(`Do tre 20 luot nong hieuHangBuoc0: ${tongMs20Luot.toFixed(2)} ms (${(tongMs20Luot / 20).toFixed(2)} ms/luot)`);
  console.log(`test-buoc-0-hieu-hang-thuc-chien: ${passed} passed, 0 failed`);

  assert.ok(sauMoDuoc === tongHopLe && sauKhopNhom4 === tongHopLe && truocMoDuoc < tongHopLe);
}

main().catch((err) => {
  console.error('FAIL test-buoc-0-hieu-hang-thuc-chien:', err.message);
  process.exit(1);
});
