#!/usr/bin/env node
/**
 * scripts/test-buoc-0-hieu-hang-thuc-chien.mjs
 *
 * Chứng minh số đo Trước / Sau thật giữa S1 đơn lẻ (chuanHoaB0) và Nhóm 0 hoàn chỉnh (hieuHangBuoc0):
 *   - 26 ca 1688/Taobao rao bán dày đặc nhiễu + điểm mù ERP (Ch.84, 85, 90, 39, 40)
 *   - 3 ca gỡ nút thắt cổ chai trần bậc mở dần (ADR-0016)
 *   - 3 ca phanh an toàn bắt buộc (rỗng cả 2 bản chất hoặc mâu thuẫn tên với model -> tranBacChoPhep = 0)
 */
import './test-isolate-data.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const {
  chuanHoaB0,
  TRANG_THAI_B0,
  trichChuoiEvidenceB0,
  chuoiEvidenceB0,
} = require(path.join(GOC, 'lib/tri-thuc/dinh-danh-b0.js'));
const {
  hieuHangBuoc0,
  timMucTuDienBuoc0, ruaNhieuTmdt,
  datLaiBoNhoDemBuoc0,
  TRANG_THAI_BAN_CHAT_B0,
} = require(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'));
const { danhGiaDuBanChatB0 } = require(path.join(GOC, 'lib/tri-thuc/cong-ban-chat-b0.js'));
const { chayDuongOngB0Pheu } = require(path.join(GOC, 'lib/tri-thuc/duong-ong-b0-pheu.js'));
const { diBacPhanLoai } = require(path.join(GOC, 'lib/tri-thuc/bo-di-bac.js'));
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

  // ── Ca kiểm thử #2962 M4 / #2700 H-3: Đọc attributes.evidence & evidence ở Bước 0 -> Phễu -> Đi bậc ──
  const KY_TU_PHAN_TRAM = String.fromCharCode(37);

  // 1) Ca chuẩn OZ-2026-0560: Trước (không có evidence -> trần <= 4) vs Sau (có attributes.evidence -> trần 8)
  const oz0560Truoc = hieuHangBuoc0('Dây thun T4024');
  assert.ok(oz0560Truoc.tranBacChoPhep <= 4, `OZ-2026-0560 không evidence phải có trần <= 4, nhận ${oz0560Truoc.tranBacChoPhep}`);
  assert.equal(oz0560Truoc.bonNetHinhDung.chatLieu, false, 'OZ-2026-0560 không evidence phải thiếu chất liệu');

  const dauVaoOz0560 = {
    moTaKhach: 'Dây thun T4024',
    attributes: {
      evidence: ['12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử'],
    },
  };
  const chupOz0560Truoc = JSON.stringify(dauVaoOz0560);
  const oz0560Sau = hieuHangBuoc0(dauVaoOz0560);
  assert.equal(JSON.stringify(dauVaoOz0560), chupOz0560Truoc, 'hieuHangBuoc0 không được đột biến đầu vào có attributes.evidence');
  assert.equal(oz0560Sau.bonNetHinhDung.chatLieu, true, 'OZ-2026-0560 có evidence phải đạt bonNetHinhDung.chatLieu=true');
  assert.equal(oz0560Sau.bonNetHinhDung.dangTonTaiKichThuoc, true, 'OZ-2026-0560 có evidence phải đạt dangTonTaiKichThuoc=true');
  assert.equal(oz0560Sau.bonNetHinhDung.congDung, true, 'OZ-2026-0560 có evidence phải đạt congDung=true');
  assert.equal(oz0560Sau.tranBacChoPhep, 8, `OZ-2026-0560 có evidence phải mở trần 8, nhận ${oz0560Sau.tranBacChoPhep}`);
  assert.equal(oz0560Sau.cauHoiMoCua4So.length, 0, 'OZ-2026-0560 đủ 4 nét trần 8 không được hỏi thêm câu mở cửa 4 số');
  assert.ok(
    String(oz0560Sau.thuocTinhDaXacMinh?.material || '').includes('TPU'),
    `thuocTinhDaXacMinh.material phải chứa TPU, nhận: ${oz0560Sau.thuocTinhDaXacMinh?.material}`
  );
  assert.equal(oz0560Sau.cauTruyVanCuaA, 'dây thun', 'Phải giữ cauTruyVanCuaA ngắn gọn khi moTaKhach đã có tên hàng sạch');
  assert.equal(oz0560Sau.laBoPhanRoi, false, 'Dây thun không được đánh nhầm laBoPhanRoi');

  // Kiểm chứng evidence nhắc "linh kiện" trong công dụng không kích hoạt nhầm laBoPhanRoi hay chặn bộ phận S1b
  const oz0560CotLinhKien = hieuHangBuoc0({
    moTaKhach: 'Dây thun T4024',
    attributes: {
      evidence: ['12000 sợi/kg, nhựa TPU, dùng để cột linh kiện phụ tùng trong sản xuất điện tử'],
    },
  });
  assert.equal(oz0560CotLinhKien.laBoPhanRoi, false, 'Evidence nhắc cột linh kiện không được kích hoạt nhầm laBoPhanRoi');
  assert.equal(oz0560CotLinhKien.tranBacChoPhep, 8, 'Evidence nhắc cột linh kiện vẫn phải mở trần 8');
  passed += 1;

  // 2) Ca chayDuongOngB0Pheu với attributes.evidence dạng object bản đồ & mảng { key, valueVi } kèm chữ Hán 材质: 热塑性聚氨酯TPU
  const kqPheuMap = await chayDuongOngB0Pheu({
    moTa: 'Dây thun T4024',
    attributes: {
      evidence: {
        chatLieu: '材质: 热塑性聚氨酯TPU',
        congDung: 'dùng để cột sản phẩm trong sản xuất điện tử',
        kichThuoc: '12000 sợi/kg',
      },
    },
  });
  assert.equal(kqPheuMap.dungTaiBuoc0, false, 'chayDuongOngB0Pheu (map) không được dừng tại Bước 0');
  assert.equal(kqPheuMap.tranBacChoPhep, 8, `chayDuongOngB0Pheu (map) phải đạt trần 8, nhận ${kqPheuMap.tranBacChoPhep}`);
  assert.ok(
    (kqPheuMap.pheu?.ungVien4So || []).some((u) => u.ma4 === '3926'),
    'chayDuongOngB0Pheu (map) phải có ứng viên 3926 trong phễu'
  );

  const kqPheuMang = await chayDuongOngB0Pheu({
    moTa: 'Dây thun T4024',
    attributes: {
      evidence: [
        { key: 'material', valueVi: '材质: 热塑性聚氨酯TPU' },
        { key: 'congDung', valueVi: 'dùng để cột sản phẩm trong sản xuất điện tử' },
        { key: 'kichThuoc', valueVi: '12000 sợi/kg' },
      ],
    },
  });
  assert.equal(kqPheuMang.dungTaiBuoc0, false, 'chayDuongOngB0Pheu (mảng {key, valueVi}) không được dừng tại Bước 0');
  assert.equal(kqPheuMang.tranBacChoPhep, 8, `chayDuongOngB0Pheu (mảng) phải đạt trần 8, nhận ${kqPheuMang.tranBacChoPhep}`);
  assert.ok(
    (kqPheuMang.pheu?.ungVien4So || []).some((u) => u.ma4 === '3926'),
    'chayDuongOngB0Pheu (mảng) phải có ứng viên 3926 trong phễu'
  );
  assert.ok(
    String(kqPheuMang.buoc0?.thuocTinhDaXacMinh?.material || '').includes('TPU'),
    'chayDuongOngB0Pheu (mảng) phải rút được chất liệu chứa TPU từ chữ Hán'
  );

  // Kiểm trực tiếp danhGiaDuBanChatB0 với chữ Hán trong attributes.evidence
  const kqS1bZh = danhGiaDuBanChatB0({
    moTaKhach: 'Dây thun T4024',
    attributes: { evidence: ['材质: 热塑性聚氨酯TPU', 'dùng để cột sản phẩm trong sản xuất điện tử'] },
  });
  assert.equal(kqS1bZh.bonNetHinhDung.chatLieu, true, 'S1b trực tiếp phải nhận chatLieu=true từ evidence chữ Hán');
  assert.equal(kqS1bZh.tranBacChoPhep, 8, 'S1b trực tiếp với evidence chữ Hán phải đạt trần 8');
  passed += 1;

  // 3) Ca động cơ điện: không evidence -> THIEU_DU_KIEN_B0 vs có attributes.evidence { congSuat, dienAp } -> DU_DINH_DANH
  const dongCoTruoc = chuanHoaB0('Động cơ điện không đồng bộ 3 pha Y2-90S-4');
  assert.equal(dongCoTruoc.trangThaiB0, TRANG_THAI_B0.THIEU_DU_KIEN_B0, 'Động cơ thiếu công suất không evidence phải ở THIEU_DU_KIEN_B0');
  const dongCoSau = chuanHoaB0({
    moTaKhach: 'Động cơ điện không đồng bộ 3 pha Y2-90S-4',
    attributes: {
      evidence: { congSuat: '1.1 kW', dienAp: '380V' },
    },
  });
  assert.equal(dongCoSau.trangThaiB0, TRANG_THAI_B0.DU_DINH_DANH, 'Động cơ có attributes.evidence công suất phải đạt DU_DINH_DANH');
  assert.ok(
    String(dongCoSau.thuocTinhDaXacMinh?.power || '').includes('1.1 kW'),
    `thuocTinhDaXacMinh.power phải chứa 1.1 kW, nhận: ${dongCoSau.thuocTinhDaXacMinh?.power}`
  );
  assert.equal(dongCoSau.thuocTinhDaXacMinh?.voltage, '380V', 'thuocTinhDaXacMinh.voltage phải là 380V');
  passed += 1;

  // 4) Ca diBacPhanLoai với chuanHoaB0 adapter nhận đúng attributes.evidence qua pha-cua-vao.js
  const kqDiBacTruoc = await diBacPhanLoai(
    {
      tenHang: 'Động cơ điện không đồng bộ 3 pha Y2-90S-4',
      nhom4DauVao: '8501',
    },
    { kemRuiRo: false, chuanHoaB0 }
  );
  assert.equal(kqDiBacTruoc.lyDoDung, 'THIEU_DU_KIEN_B0', 'diBacPhanLoai không evidence phải dừng tại THIEU_DU_KIEN_B0');

  let b0NhanQuaPhaCuaVao = null;
  const kqDiBacSau = await diBacPhanLoai(
    {
      tenHang: 'Động cơ điện không đồng bộ 3 pha Y2-90S-4',
      nhom4DauVao: '8501',
      evidence: ['động cơ 3 pha'],
      attributes: {
        evidence: { congSuat: '1.1 kW', dienAp: '380V' },
      },
    },
    {
      kemRuiRo: false,
      chuanHoaB0: (arg) => {
        b0NhanQuaPhaCuaVao = arg;
        return chuanHoaB0(arg);
      },
    }
  );
  assert.ok(Array.isArray(b0NhanQuaPhaCuaVao?.evidence), 'pha-cua-vao.js phải truyền evidence sang chuanHoaB0');
  assert.deepEqual(
    b0NhanQuaPhaCuaVao?.attributes?.evidence,
    { congSuat: '1.1 kW', dienAp: '380V' },
    'pha-cua-vao.js phải truyền attributes.evidence sang chuanHoaB0'
  );
  assert.notEqual(kqDiBacSau.lyDoDung, 'THIEU_DU_KIEN_B0', 'diBacPhanLoai có attributes.evidence không được kẹt ở THIEU_DU_KIEN_B0');
  passed += 1;

  // 5) Ca phản chứng âm (chống nhiễu siêu dữ liệu, chống nhận nhầm mã đơn thành modelNumber, URL chỉ vào nguonChungCo)
  const kqPhanChung = chuanHoaB0({
    moTaKhach: 'Dây thun',
    attributes: {
      evidence: [
        {
          url: 'https://example.com/spec',
          verified: true,
          confidence: 92,
          type: 'web',
          text: 'Đơn OZ-2026-0560 dây thun nhựa TPU 12000 sợi/kg dùng để cột sản phẩm',
        },
        true,
        92,
      ],
    },
  });
  assert.notEqual(kqPhanChung.trangThaiB0, TRANG_THAI_B0.MAU_THUAN_TEN_VA_MODEL, 'Phản chứng âm không được bật cảnh báo giả MAU_THUAN_TEN_VA_MODEL');
  assert.equal(kqPhanChung.thuocTinhDaXacMinh.modelNumber, undefined, 'Tuyệt đối không được gán OZ-2026-0560 / true / 92 vào modelNumber');
  const nguonEv = kqPhanChung.nguonChungCo.find((n) => n.nguon === 'attributes.evidence');
  assert.ok(nguonEv && nguonEv.url === 'https://example.com/spec', 'URL hợp lệ phải đi vào nguonChungCo');
  const dsEvPhanChung = trichChuoiEvidenceB0({
    attributes: {
      evidence: [
        {
          url: 'https://example.com/spec',
          sourceUrl: 'http://127.0.0.1/noi-bo',
          verified: true,
          confidence: 92,
          score: 0.98,
          id: 'ev-01',
          type: 'ocr',
          text: 'nhựa TPU',
        },
        [['mức sâu 3 hợp lệ']],
        [[['mức sâu 4 phải bỏ']]],
      ],
    },
  });
  assert.deepEqual(dsEvPhanChung, ['nhựa TPU', 'mức sâu 3 hợp lệ'], 'trichChuoiEvidenceB0 phải lọc sạch siêu dữ liệu và chặn mảng sâu > 3');
  const ds50 = Array.from({ length: 50 }, (_, i) => `thông số ${i} nhựa TPU dài 100mm công nghiệp`);
  assert.equal(trichChuoiEvidenceB0({ evidence: ds50 }).length, 40, 'trichChuoiEvidenceB0 giới hạn tối đa 40 chuỗi');
  assert.ok(chuoiEvidenceB0({ evidence: ds50 }).length <= 2000, 'chuoiEvidenceB0 giới hạn tối đa 2000 ký tự');

  // Cứu moTaKhach rỗng nghĩa nhờ evidence có bản chất thật
  const kqCuuRong = hieuHangBuoc0({
    moTaKhach: 'hàng mẫu',
    attributes: { evidence: ['dây thun nhựa TPU 12000 sợi/kg dùng để cột sản phẩm'] },
  });
  assert.equal(kqCuuRong.tranBacChoPhep, 8, 'moTaKhach rỗng nghĩa nhưng evidence có bản chất phải mở trần 8');
  assert.ok(kqCuuRong.cauTruyVanCuaA && !/^hàng\s*mẫu$/i.test(kqCuuRong.cauTruyVanCuaA), 'Phải cứu cauTruyVanCuaA từ evidence');
  passed += 1;

  // 6) Bất biến SHA-256 trên 15 ca đa dạng khi KHÔNG truyền evidence / attributes.evidence + 0 ký tự phần trăm ASCII
  const muoiNamCaBatBien = [
    'Dây thun T4024',
    'Động cơ điện không đồng bộ 3 pha Y2-90S-4',
    'Máy nén khí Atlas Copco GA22VSD',
    'bơm nước ly tâm trục ngang công suất 1.5kW vỏ nhôm',
    'tấm nhựa chống tĩnh điện màu đen kích thước 500x500mm',
    'bộ chuyển đổi nguồn điện xoay chiều sang một chiều 24V 5A',
    'vòng đệm làm kín chịu dầu đường kính trong 30mm dùng cho máy',
    'Phụ kiện hàng mẫu linh kiện',
    '【厂家直销】304不锈钢厨房冷水水龙头 DN15 现货包邮',
    '【厂家直销】直流电机 24V 铝合金外壳 现货包邮',
    'bộ lọc khí AR2000',
    'móng tay giả',
    'Tấm lót chống trượt sàn xưởng kích thước 500x300x5mm',
    'Bo mạch điện tử điều khiển thay thế kích thước 120x80mm',
    {
      moTaKhach: 'Dung môi etyl axetat đóng phuy 180 kg',
      duLieuHoaChat: { cas: '141-78-6', tenHoaHoc: 'Ethyl acetate', doTinhKhiet: '99,5 phần trăm', trangThaiVatLy: 'chất lỏng' },
    },
  ];
  for (const mau of muoiNamCaBatBien) {
    const banChup = JSON.stringify(mau);
    const s1Lan1 = chuanHoaB0(mau);
    const s1Lan2 = chuanHoaB0(typeof mau === 'string' ? mau : { ...mau });
    const b0Lan1 = hieuHangBuoc0(mau);
    const b0Lan2 = hieuHangBuoc0(typeof mau === 'string' ? mau : { ...mau });
    assert.equal(JSON.stringify(mau), banChup, 'Đầu vào gốc tuyệt đối không bị đột biến');
    const shaS1A = crypto.createHash('sha256').update(JSON.stringify(s1Lan1)).digest('hex');
    const shaS1B = crypto.createHash('sha256').update(JSON.stringify(s1Lan2)).digest('hex');
    const shaB0A = crypto.createHash('sha256').update(JSON.stringify(b0Lan1)).digest('hex');
    const shaB0B = crypto.createHash('sha256').update(JSON.stringify(b0Lan2)).digest('hex');
    assert.equal(shaS1A, shaS1B, `SHA-256 chuanHoaB0 bất biến trên ca: ${banChup}`);
    assert.equal(shaB0A, shaB0B, `SHA-256 hieuHangBuoc0 bất biến trên ca: ${banChup}`);
    assert.equal(JSON.stringify(s1Lan1).includes(KY_TU_PHAN_TRAM), false, 'chuanHoaB0 0 ký tự phần trăm');
    assert.equal(JSON.stringify(b0Lan1).includes(KY_TU_PHAN_TRAM), false, 'hieuHangBuoc0 0 ký tự phần trăm');
  }

  // Kiểm 0 ký tự phần trăm trong toàn bộ JSON đầu ra kể cả khi evidence chứa ký tự phần trăm
  const dauVaoCoPhanTram = {
    moTaKhach: 'Dây thun T4024',
    attributes: {
      evidence: [
        `nhựa TPU 100${KY_TU_PHAN_TRAM}, độ tinh khiết 99.5${KY_TU_PHAN_TRAM}, 12000 sợi/kg, dùng để cột sản phẩm`,
      ],
    },
  };
  const s1PhanTram = chuanHoaB0(dauVaoCoPhanTram);
  const b0PhanTram = hieuHangBuoc0(dauVaoCoPhanTram);
  const s1bPhanTram = danhGiaDuBanChatB0(dauVaoCoPhanTram);
  assert.equal(JSON.stringify(s1PhanTram).includes(KY_TU_PHAN_TRAM), false, 'chuanHoaB0 phải khử sạch 100 phần trăm ký tự phần trăm từ evidence');
  assert.equal(JSON.stringify(b0PhanTram).includes(KY_TU_PHAN_TRAM), false, 'hieuHangBuoc0 phải khử sạch 100 phần trăm ký tự phần trăm từ evidence');
  assert.equal(JSON.stringify(s1bPhanTram).includes(KY_TU_PHAN_TRAM), false, 'danhGiaDuBanChatB0 phải khử sạch 100 phần trăm ký tự phần trăm từ evidence');
  assert.equal(s1PhanTram.thuocTinhDaXacMinh.doTinhKhiet, '99.5 phần trăm', 'Độ tinh khiết rút từ evidence phải đổi ký tự phần trăm thành chữ');
  passed += 1;

  // 7) Các ca phản chứng sâu theo audit vòng 1 (BLOCKING-1/2/3, MEDIUM-4/5, LOW)
  // 7a. BLOCKING-1: evidence công dụng chứa "linh kiện phụ tùng" (object bản đồ & mảng {key, valueVi}) không bật boPhanThieuMayChu
  for (const evCongDung of [
    {
      chatLieu: 'nhựa TPU',
      kichThuoc: '12000 sợi/kg',
      congDung: 'dùng để cột linh kiện phụ tùng trong sản xuất điện tử',
    },
    [
      { key: 'congDung', valueVi: 'dùng để cột linh kiện phụ tùng trong sản xuất điện tử' },
      { key: 'chatLieu', valueVi: 'nhựa TPU' },
      { key: 'kichThuoc', valueVi: '12000 sợi/kg' },
    ],
  ]) {
    const dauVaoB1 = { moTaKhach: 'Dây thun T4024', attributes: { evidence: evCongDung } };
    const kqS1bB1 = danhGiaDuBanChatB0(dauVaoB1);
    const kqB0B1 = hieuHangBuoc0(dauVaoB1);
    const kqPipeB1 = await chayDuongOngB0Pheu({ moTa: 'Dây thun T4024', attributes: { evidence: evCongDung } });
    assert.equal(kqS1bB1.tranBacChoPhep, 8, 'BLOCKING-1: danhGiaDuBanChatB0 phải đạt trần 8');
    assert.equal(kqS1bB1.cauHoiMoCua4So.length, 0, 'BLOCKING-1: danhGiaDuBanChatB0 không bật câu hỏi CHUYEN_VIEN_XNK');
    assert.equal(kqB0B1.tranBacChoPhep, 8, 'BLOCKING-1: hieuHangBuoc0 phải đạt trần 8');
    assert.equal(kqB0B1.laBoPhanRoi, false, 'BLOCKING-1: hieuHangBuoc0 không bật laBoPhanRoi');
    assert.equal(kqPipeB1.tranBacChoPhep, 8, 'BLOCKING-1: chayDuongOngB0Pheu phải đạt trần 8');
  }
  passed += 1;

  // 7b. BLOCKING-2: thứ tự ưu tiên modelNumber từ moTaKhach + ranh giới từ + chặn TPU/web/plastic/OZ-xxxx + ngữ cảnh máy chủ
  for (const evMau of [
    'polymerType: TPU, dùng để cột sản phẩm',
    'subtype: PA66, nhựa TPU',
    'type: web, nhựa TPU',
    'type: plastic, dùng để cột sản phẩm',
    'Đơn hàng mã hàng: OZ-2026-0560 dây thun nhựa TPU',
  ]) {
    const rCoT4024 = chuanHoaB0({ moTaKhach: 'Dây thun T4024', attributes: { evidence: [evMau] } });
    assert.equal(rCoT4024.thuocTinhDaXacMinh.modelNumber, 'T4024', `BLOCKING-2: phải giữ modelNumber T4024 với "${evMau}"`);
    assert.equal(rCoT4024.cauTruyVanCuaA, 'dây thun', `BLOCKING-2: phải giữ cauTruyVanCuaA gọn với "${evMau}"`);
    const rKhongT4024 = chuanHoaB0({ moTaKhach: 'Dây thun', attributes: { evidence: [evMau] } });
    assert.equal(rKhongT4024.thuocTinhDaXacMinh.modelNumber, undefined, `BLOCKING-2: không gán model rác từ "${evMau}"`);
  }
  const rMayChu = chuanHoaB0({
    moTaKhach: 'Bộ lọc khí',
    attributes: { evidence: ['dùng cho van điều áp model: AR2000, vỏ nhựa'] },
  });
  assert.equal(rMayChu.thuocTinhDaXacMinh.modelNumber, undefined, 'BLOCKING-2: không nhận model máy chủ làm modelNumber của mặt hàng');
  assert.notEqual(rMayChu.trangThaiB0, TRANG_THAI_B0.MAU_THUAN_TEN_VA_MODEL, 'BLOCKING-2: không báo mâu thuẫn giả với model máy chủ');
  assert.equal(rMayChu.mauThuan.length, 0, 'BLOCKING-2: mauThuan phải rỗng với ngữ cảnh dùng cho máy chủ');
  passed += 1;

  // 7c. BLOCKING-3: attributes.evidence không được tính làm bằng chứng xác minh model ngoài (coModel / coModelThucChung)
  const kqB3a = hieuHangBuoc0({
    moTaKhach: 'Phụ kiện linh kiện mã sp: AB1234',
    attributes: { evidence: ['mã sp: AB1234'] },
  });
  assert.equal(kqB3a.tranBacChoPhep, 0, 'BLOCKING-3a: hàng rỗng lặp mã trong evidence vẫn phải dừng trần 0');
  assert.equal(kqB3a.cauTruyVanCuaA, null, 'BLOCKING-3a: hàng rỗng lặp mã trong evidence phải giữ cauTruyVanCuaA=null');

  const kqB3b = danhGiaDuBanChatB0({
    moTaKhach: 'Hàng mẫu OZ-2026-0560',
    attributes: { evidence: ['Đơn OZ-2026-0560'] },
  });
  assert.equal(kqB3b.tranBacChoPhep, 0, 'BLOCKING-3b: danhGiaDuBanChatB0 không tự xác thực mã đơn qua evidence');
  assert.equal(kqB3b.cauTruyVanCuaA, null, 'BLOCKING-3b: cauTruyVanCuaA phải là null');
  assert.equal(kqB3b.trangThaiBanChat, TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT, 'BLOCKING-3b: phải giữ RONG_CA_HAI_BAN_CHAT');
  passed += 1;

  // 7d. MEDIUM-4: không bỏ sót trường không rỗng trong object entry (valueVi rỗng, quote đi kèm value/fact)
  assert.deepEqual(
    trichChuoiEvidenceB0({ attributes: { evidence: [{ valueVi: '', text: 'nhựa TPU' }] } }),
    ['nhựa TPU'],
    'MEDIUM-4a: valueVi rỗng phải rơi xuống text không rỗng'
  );
  const kqM4b = trichChuoiEvidenceB0({
    attributes: { evidence: [{ key: 'material', value: 'nhựa TPU', quote: '12000 sợi/kg dùng để cột sản phẩm' }] },
  });
  assert.ok(
    kqM4b.includes('nhựa TPU') && kqM4b.includes('12000 sợi/kg dùng để cột sản phẩm'),
    `MEDIUM-4b: phải giữ đủ cả value lẫn quote, nhận: ${JSON.stringify(kqM4b)}`
  );
  const kqM4c = trichChuoiEvidenceB0({
    attributes: { evidence: [{ fact: '12000 sợi/kg', quote: 'nhựa TPU' }] },
  });
  assert.ok(
    kqM4c.includes('12000 sợi/kg') && kqM4c.includes('nhựa TPU'),
    `MEDIUM-4c: phải giữ đủ cả fact lẫn quote, nhận: ${JSON.stringify(kqM4c)}`
  );
  passed += 1;

  // 7e. MEDIUM-5: dừng sớm thật bằng || trên mảng 500 phần tử getter ngắn (không đọc hết 500)
  let soLanDocGetter = 0;
  const mang500Getter = [];
  for (let i = 0; i < 500; i += 1) {
    Object.defineProperty(mang500Getter, i, {
      enumerable: true,
      get() {
        soLanDocGetter += 1;
        return `mục ${i} nhựa TPU`;
      },
    });
  }
  const kqM5 = trichChuoiEvidenceB0({ attributes: { evidence: mang500Getter } });
  assert.equal(kqM5.length, 40, 'MEDIUM-5: mảng 500 phần tử dừng đúng trần 40 chuỗi');
  assert.ok(soLanDocGetter <= 41, `MEDIUM-5: phải dừng sớm (chỉ đọc <= 41 getter, thực tế đọc ${soLanDocGetter}/500)`);
  passed += 1;

  // 7f. LOW: không bắt ngày 15/06/2026 làm pipeDiameter, cắt gọn cứu câu dài theo dấu phẩy, URL fallback 0 ký tự phần trăm
  const kqNgay = chuanHoaB0({
    moTaKhach: 'Dây thun',
    attributes: { evidence: ['Ngày nhập 15/06/2026 nhựa TPU dùng để cột sản phẩm'] },
  });
  assert.equal(kqNgay.thuocTinhDaXacMinh.pipeDiameter, undefined, 'LOW-1: không được bắt ngày 15/06/2026 làm pipeDiameter');
  const kqRen = chuanHoaB0({
    moTaKhach: 'Van bi',
    attributes: { evidence: ['đầu nối ren G1/2 bằng đồng thau'] },
  });
  assert.equal(kqRen.thuocTinhDaXacMinh.pipeDiameter, 'G1/2', 'LOW-1: vẫn bắt đúng pipeDiameter khi có tiền tố ren/G');

  const kqCuuDai = chuanHoaB0({
    moTaKhach: '',
    attributes: {
      evidence: ['Dây thun cột sản phẩm bằng nhựa TPU, quy cách đóng gói 12000 sợi/kg dùng trong sản xuất công nghiệp điện tử'],
    },
  });
  assert.ok(
    kqCuuDai.cauTruyVanCuaA && kqCuuDai.cauTruyVanCuaA.length <= 60,
    `LOW-2: cứu câu dài từ evidence phải cắt gọn <= 60 ký tự, nhận (${kqCuuDai.cauTruyVanCuaA?.length}): ${kqCuuDai.cauTruyVanCuaA}`
  );

  const kqUrlMaHoa = chuanHoaB0({
    moTaKhach: 'Dây thun',
    attributes: { evidence: [{ url: `https://example.com/spec${KY_TU_PHAN_TRAM}20sheet${KY_TU_PHAN_TRAM}25.pdf` }] },
  });
  assert.equal(JSON.stringify(kqUrlMaHoa).includes(KY_TU_PHAN_TRAM), false, 'LOW-3: URL fallback trong nguonChungCo không lọt ký tự phần trăm');
  passed += 1;

  // 7h. Danh từ chính (#3228): cụm từ điển ở vế bổ ngữ thì không được nhận là món hàng.
  const PT = '\u0025';
  for (const t of ['硫酸泵', '硫酸 泵', '丙酮桶', '甲苯检测仪', '电源适配器外壳', '电源适配器 外壳', '蓝牙耳机 保护壳', '原木浆板外壳', '车用尿素原料外壳', '电脑桌垫',
    'Hộp đựng tai nghe bluetooth', 'Vỏ bọc củ sạc điện thoại', 'Vỏ nhôm bộ đổi nguồn', 'Bơm H3PO4', 'H3PO4 dosing pump',
    '盐酸储罐', '甲苯胶水', '双氧水消毒液', '氧化锌软膏', '磷酸铁锂电池', '硫酸钡', '盐酸左氧氟沙星', '过硫酸钠', '醋酸纤维布', `Chất tẩy bề mặt kim loại, thành phần: H3PO4 20${PT}`]) {
    assert.equal(timMucTuDienBuoc0(t), null, `7h: "${t}" là món khác, không được nhận theo cụm bổ ngữ`);
  }
  for (const t of ['电磁流量计 管道式', '蓝牙耳机套装', '硫酸 桶装', 'Dây cáp sạc điện thoại', 'H3PO4 nguyên chất', 'H3PO4 đóng can 25kg', 'đóng can 25kg H3PO4', `H3PO4 - 85${PT}`,
    '柠檬酸粉末工业级', '片碱氢氧化钠工业级', '纳米氧化锌 高纯', '纯碱 山东海化 40kg', '供应国标硝酸现货', '硫酸，工业级',
    `H3PO4 nồng độ 85${PT}`, `H3PO4 Hàn Quốc 85${PT}`, 'Hóa chất H3PO4', 'Hoá chất H3PO4', 'Hóa chất xử lý nước H3PO4', 'H3PO4 battery grade']) {
    assert.ok(timMucTuDienBuoc0(t), `7h: "${t}" phải nhận ra món hàng`);
  }
  // Món đi kèm: hàng là thứ đứng trước chữ "kèm", kể cả khi có dấu câu chen giữa. Lời dẫn đứng trước "kèm" thì không phải tên hàng.
  for (const t of ['Máy ép thuỷ lực kèm dây cáp sạc điện thoại', 'Máy ép thuỷ lực, kèm adapter sạc pin', 'Máy ép thuỷ lực (kèm adapter sạc pin)', 'Máy ép thuỷ lực - kèm adapter sạc pin',
    'Máy ép thuỷ lực tặng 2 sợi cáp sạc điện thoại', 'Máy ép thuỷ lực tặng dây cáp sạc và củ sạc điện thoại', 'Laptop, including power adapter', 'Laptop (with power adapter)',
    '液压机配电源适配器', '液压机 附带2个电源适配器', 'Máy ép thuỷ lực: kèm adapter sạc pin', 'Thân máy CR2032 kèm adapter sạc pin', '液压机附赠电源适配器', '二保焊枪标配电源适配器', '液压机配原装电源适配器', '液压机配两套蓝牙耳机',
    `Máy ép thuỷ lực ${'100kg 200kg 300kg 400kg 500kg '.repeat(3)}hàng mới chính hãng, kèm adapter sạc pin`]) {
    assert.equal(timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach), null, `7h: "${t}" là món khác, chữ đứng sau chỉ là món đi kèm`);
  }
  for (const t of ['Dây cáp sạc điện thoại kèm hộp', 'Dây cáp sạc điện thoại, tặng túi đựng', 'mua 1 tặng 1 dây cáp sạc điện thoại', 'Tặng quà | Dây cáp sạc điện thoại',
    'hàng nhập khẩu chính hãng kèm adapter sạc pin', 'hàng mới 100 phần trăm kèm cáp sạc điện thoại', 'bên em cần báo giá kèm cáp sạc điện thoại', 'chào shop, mình hỏi mã HS kèm thuế của dây cáp sạc điện thoại',
    'chi tiết hàng hoá: kèm adapter sạc pin', 'hàng nhập khẩu từ Trung Quốc kèm dây cáp sạc điện thoại', 'không kèm hộp đựng, dây cáp sạc điện thoại', 'mua 1 cái tặng 1 dây cáp sạc điện thoại',
    'mua 1 cái tặng kèm 1 dây cáp sạc điện thoại', 'mua 1 cái, tặng 1 dây cáp sạc điện thoại', 'không đi kèm hộp đựng, dây cáp sạc điện thoại', 'số lượng 10 cái kèm adapter sạc pin', 'mô tả: kèm adapter sạc pin', 'hàng mới 50Hz kèm adapter sạc pin', 'hàng mới 1000mAh kèm adapter sạc pin', 'hàng mới 1.5kW kèm adapter sạc pin', 'số lượng 50 mét kèm dây cáp sạc điện thoại',
    'mô tả: hàng mới kèm adapter sạc pin', 'quy cách: 1 bộ kèm adapter sạc pin', 'ghi chú: hàng mới kèm adapter sạc pin', 'thông tin: sản phẩm kèm adapter sạc pin', '汽车配件电磁阀', '充电宝带蓝牙耳机',
    '蓝牙耳机 送收纳袋', '免费赠送蓝牙耳机', '设备配套电源适配器', '空压机配套电磁阀', '高压配电源适配器', '光纤宽带电源适配器', '自动送电源适配器', '工业灯带电源适配器', '橡胶履带电源适配器']) {
    assert.ok(timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach), `7h: "${t}" phải nhận ra món hàng`);
  }
  // Tiếng Việt để món hàng ở đầu tên, tiếng Anh để ở trước "for" và ở cuối: chữ khác đứng ở chỗ đó thì chữ đó mới là món hàng.
  for (const t of ['Đầu bơm nước ly tâm', 'Đầu lắc xi lanh khí nén', 'Lót chân bàn phím máy tính', 'Dây cột cáp sạc điện thoại', 'Khuôn làm con lăn nhựa', 'Digital camera parts', 'Digital camera bag', 'strap for digital camera',
    'Filter for centrifugal water pump', 'centrifugal water pump gasket', 'Hộp gỗ đựng tai nghe bluetooth', 'Tất đi kèm giày, quai đeo máy tính xách tay']) {
    assert.equal(timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach), null, `7h: "${t}" là món khác`);
  }
  for (const t of ['Máy biến áp cách ly', 'Set quần lót nữ', 'Industrial centrifugal water pump', 'LS programmable logic controller', 'Bộ dây cáp sạc điện thoại', 'Samsung dây cáp sạc điện thoại', 'Tấm kính cường lực bảo vệ màn hình điện thoại',
    'Night vision digital camera', 'Các loại cáp sạc điện thoại', 'cần mua 2 cái máy tính xách tay Dell']) {
    assert.ok(timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach), `7h: "${t}" phải nhận ra món hàng`);
  }
  // Danh từ chính tiếng Việt đứng đầu, tiếng Anh đứng cuối và trước "for" (các tên mac-agy nêu khi soát #3268, #3278, #3282).
  for (const [t, nhomSai] of [['Coil for solenoid valve', '8481'], ['Electric vacuum pump part', '8414'], ['Spare part for vacuum pump', '8414'], ['Accessory for butterfly valve', '8481'], ['Component of hydraulic jack', '8425'],
    ['Manual hoist, winch and hydraulic jack parts', '8425'], ['impeller for gear pump', '8413'], ['valve body for butterfly valve', '8481'], ['heating wire for plastic bag sealer', '8422'], ['van an toàn - phụ tùng', '8481'],
    ['bơm chân không - phụ tùng thay thế', '8414'], ['chi tiết thay thế con đội thủy lực', '8425'], ['Đầu lắc xi lanh khí nén', '8412'], ['Đầu bơm nước ly tâm', '8413'], ['Bộ vỏ bọc củ sạc và cáp sạc điện thoại', '8544']]) {
    const k = timMucTuDienBuoc0(t);
    assert.ok(!k || k.muc.laBoPhan || !(k.muc.nhom4DoiChieu || []).includes(nhomSai), `7h: "${t}" không phải "${k?.cum}"`);
  }
  // Vòng 2: chữ viết tắt, chữ Anh đứng trước tên tiếng Anh không phải tiếng Việt; món thật đứng đầu thì không được xoá như từ chỉ loại.
  for (const t of ['AC solenoid valve', 'AC power adapter 12V 2A', 'Non return check valve for water pump', 'PE plastic storage box', 'CAT hydraulic jack', 'top quality stainless steel ball valve', 'oem stainless steel ball valve',
    'non contact solenoid valve', 'in stock stainless steel ball valve', 'thép không gỉ 304 van điện từ', 'siêu thị tai nghe bluetooth không dây', 'Centrifugal water pump machine', 'Vacuum pump machine', 'set of 3 stainless steel ball valve',
    'for home use centrifugal water pump', 'solenoid valve for filling machine', 'OEM van điện từ', 'Cụm máy bơm chân không', 'tra mã hs van điện từ', 'em cần kiểm tra thuế van điện từ', '2 cuộn dây cáp sạc điện thoại',
    '100 units of solenoid valve', '100 kg of stainless steel ball valve', 'for automotive hydraulic jack', 'for automotive solenoid valve', 'for kitchen stainless steel faucet', 'for industrial centrifugal water pump',
    'temperature controller machine', 'rotary encoder machine', 'pressure transmitter machine', 'inox 304 van điện từ', '2 sets of solenoid valve',
    // Vòng 3: số chân cắm, nhãn "Linh kiện:" chỉ là loại hàng, lời bán hàng gõ không dấu.
    '3 pin power adapter 12V', '2 pin solenoid valve', '3-pin power adapter 12V', 'Linh kiện: tụ điện cố định', 'Linh kiện: cảm biến tiệm cận', 'Linh kiện: thanh điện trở gia nhiệt', 'Phụ kiện: cáp sạc điện thoại', 'Phụ kiện: tai nghe bluetooth không dây', 'Van điện từ, phụ kiện bao gồm túi đựng', 'Van điện từ, phụ kiện đầy đủ', 'Van điện từ (phụ kiện đầy đủ)', 'Imported from China solenoid valve', 'Direct from factory stainless steel ball valve', 'hàng mới inox 304 van điện từ', '2 cái inox 304 van điện từ', 'hang moi solenoid valve', 'ban si solenoid valve', 'suitable for home use centrifugal water pump', 'hot sale long life solenoid valve', 'new in box digital camera', 'nhap khau solenoid valve gia re', 'hong kong digital camera', 'can mua solenoid valve', 'bao gia solenoid valve', 'bo solenoid valve',
    // Vòng 4: chữ Anh, tên hãng, địa danh trông giống tiếng Việt không dấu.
    'Hi-tech digital camera', 'Main tap solenoid valve', 'Cu-Ni solenoid valve', 'DIN cam solenoid valve', 'Coin op power adapter', 'Hong Kong tai nghe bluetooth không dây', 'Bürkert solenoid valve', 'inox solenoid valve',
    'hang moi AC solenoid valve', 'hang moi Dell digital camera', 'Festo solenoid valve, for water', '硫酸（工业级）',
    '5 ton hydraulic jack', '12 volt solenoid valve', 'USB digital camera', 'mini solenoid valve', '100 chai solenoid valve',
    'Tri mode solenoid valve', 'Min pressure solenoid valve', 'Top kit solenoid valve', 'Go Pro digital camera', 'IT equipment power adapter', 'UI touch temperature controller', 'Lap joint solenoid valve', 'Bin type plastic storage box',
    'Mat finish plastic storage box', 'Dong Yang hydraulic jack', 'Day night digital camera', 'Long range digital camera', 'Neo retro digital camera',
    'hàng chất lượng cao van điện từ', 'công suất cao van điện từ', 'Neo retro máy ảnh kỹ thuật số', 'hàng mới 100 bo van điện từ', 'can mua van điện từ', 'Ke-100 van điện từ',
    // Vòng 7: chữ Anh, hãng đứng trước cụm tiếng Việt; bảo hành gõ không dấu; dung môi, thuốc thử, thùng đóng gói sau tên chất.
    'multi pin solenoid valve', 'dual pin solenoid valve', 'single pin power adapter 12V', 'bao hanh 12 thang solenoid valve', 'bao hanh 12 thang van điện từ', 'Action cam máy ảnh kỹ thuật số', 'DIN cam van điện từ',
    'TI cảm biến tiệm cận', 'hop kim van điện từ', '甲苯 有机溶剂', '甲苯（有机溶剂）', '硫酸 化学试剂', '丙酮 分析试剂', '柠檬酸（包装箱）', '100 kg of solenoid valve', 'full set of solenoid valve']) {
    assert.ok(timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach), `7h: "${t}" phải nhận ra món hàng`);
  }
  for (const t of ['Thùng đựng khay inox xưởng cơ khí', 'Bao đựng hộp nhựa đựng đồ có nắp', 'Máy kiểm tra van điện từ', 'Máy cuộn dây cáp sạc điện thoại', 'Thiết bị cuộn dây cáp sạc điện thoại', 'Dây nguồn máy tính', 'Dây sạc dự phòng',
    'Dây đồng hồ thông minh', 'Chi tiết van an toàn', 'Linh kiện (bơm chân không)', 'Spare parts: centrifugal water pump', 'solenoid valve testing machine', 'Pin máy tính xách tay', 'Ron máy bơm chân không', 'Bo mạch máy tính xách tay',
    'Van cho máy bơm màng', 'Xe đẩy hộp nhựa đựng đồ có nắp', 'solenoid valve assembly testing line', 'Backpack made of nylon with digital camera',
    'Pin digital camera', 'Pin solenoid valve', 'Pin hydraulic jack', 'Pin plastic storage box', 'Bao plastic storage box', 'Khung digital camera', 'Ron vacuum pump', 'Khay plastic storage box', 'Phụ kiện (bơm chân không)',
    'Phụ kiện (van an toàn)', 'Phụ kiện: solenoid valve', 'Van điện từ - phụ kiện', 'Van điện từ - accessories', 'Linh kiện (bộ bơm chân không)', 'Linh kiện: cụm bơm chân không', 'Linh kiện: máy van an toàn',
    'Tấm inox 304 van điện từ', 'Tấm thép không gỉ 304 van điện từ', 'Dây thép không gỉ 304 van điện từ', 'Bộ dụng cụ van điện từ', 'Bộ dụng cụ bơm chân không', 'Seal kit of hydraulic jack', 'bag woven from digital camera cloth',
    // Vòng 3: tên món gõ không dấu đứng trước tên tiếng Anh, món đứng trước "for", "of".
    'Ong nhua solenoid valve', 'Mach dieu khien solenoid valve', 'Dau bom centrifugal water pump', 'Loi loc centrifugal water pump', 'Ong vacuum pump', 'Luoi loc vacuum pump', 'Vong dem vacuum pump', 'Chan de digital camera', 'Thung dung plastic storage box', 'Oc vit hydraulic jack', 'Day sac power adapter', 'Bo mach solenoid valve', 'Cu sac digital camera', 'Tu dung plastic storage box', 'Filter for industrial use centrifugal water pump', 'Bracket for automotive use solenoid valve', '2 sets of filter for centrifugal water pump', '100 pcs of gasket for vacuum pump', '2 cartons of gasket for hydraulic jack', '100 units of cover of solenoid valve', 'Tấm inox 304 solenoid valve', 'Cuộn inox 304 solenoid valve', 'Bag made from nylon for digital camera',
    // Vòng 4: chữ Việt không dấu; "used in", "made from"; dấu phẩy, ngoặc trước "for"; nhãn "Bộ phận:", "Spare parts:" luôn là món rời.
    'Linh kien solenoid valve', 'Bo phan solenoid valve', 'Cuon day solenoid valve', 'Phu kien digital camera', 'Cam bien vacuum pump', 'Day dien power adapter', 'Tam nhua plastic storage box',
    'Can nhua plastic storage box', 'Tấm inox solenoid valve', '2 sets of filter used on centrifugal water pump', '100 pcs of O-ring used in vacuum pump', '2 sets of sensor made from stainless steel solenoid valve',
    'Filter, for centrifugal water pump', 'Filter (for centrifugal water pump)', 'Cover, used in vacuum pump', 'Bộ phận: máy biến áp cách ly', 'Spare parts: digital camera', 'Spare parts: temperature controller',
    '硫酸 除垢剂', '丙酮 稀释剂', '硫酸（储罐）', 'Gia do digital camera', 'Ong dan solenoid valve', 'Bo sac digital camera',
    // Vòng 5: danh sách đóng các tên bộ phận viết không dấu; chữ đứng sau con số cũng tính. Chữ đơn trùng chữ Anh, tên hãng ("hop", "tu", "kinh") cố ý không xét.
    'Vo solenoid valve', 'De cao su solenoid valve', 'Nut cao su solenoid valve', 
    '100 vo solenoid valve', '100 nap plastic storage box', '100 ong solenoid valve',
    // Vòng 6: chữ nối đứng ngay trước cụm; danh từ Việt không mang dấu; cụm hai chữ gõ không dấu.
    'Filter cho máy ảnh kỹ thuật số', 'Adapter cho van điện từ', 'Giá treo máy ảnh kỹ thuật số', 'Gia treo digital camera', 'Balo digital camera', 'Loa máy ảnh kỹ thuật số', 'Tay van điện từ', 'Tu máy ảnh kỹ thuật số', 'Tấm inox van điện từ',
    'đồng hồ áp suất cao van điện từ', 'Hop dung digital camera', 'Day deo digital camera', 'Khop noi solenoid valve', 'Tay quay van điện từ', 'Van digital camera',
    // Vòng 7: món đứng đầu câu trùng chữ với tên của mục vẫn là món khác.
    'Bơm màng bơm cao su', 'Bơm rọ bơm nhựa', 'Hộp bộ giảm tốc cơ khí', 'Giấy in khay giấy nến nướng bánh', 'Mực in hộp mực máy vẽ sơ đồ', 'Móc miếng trượt bằng thép mạ kẽm', 'Túi túi zip PE', '硫酸（储罐）', '硫酸 除垢剂']) {
    assert.equal(timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach), null, `7h: "${t}" là món khác`);
  }
  // Ghép chữ người bán hay viết (phải còn nhận) và món khác (phải thôi nhận) vào một phần hai mươi mốt số cụm của từ điển (trừ đơn chất: không ai viết "heavy duty axit").
  {
    const mau = { en: [], vi: [] }; let thu = 0;
    for (const tep of fs.readdirSync(path.join(process.cwd(), 'data/buoc-0/tu-dien')).filter((x) => x.endsWith('.jsonl'))) for (const dong of fs.readFileSync(path.join(process.cwd(), 'data/buoc-0/tu-dien', tep), 'utf8').split('\n').filter(Boolean)) {
      const m = JSON.parse(dong); for (const c of m.cumGoc || []) if (!/\p{Script=Han}/u.test(c) && (thu = thu === 20 ? 0 : thu + 1) === 0 && timMucTuDienBuoc0(c)?.muc.id === m.id && !(m.nhom4DoiChieu || []).some((h) => /^(?:28|29)/.test(h))) mau[/^[\x20-\x7e]+$/.test(c) ? 'en' : 'vi'].push([c, m.id]);
    }
    for (const [ngu, phaiNhan, khuon] of [['vi', true, ['bán sỉ X', 'tổng kho X', 'hàng xịn X', 'nhập khẩu X', 'em muốn nhập X về bán', 'cần mua X']], ['en', true, ['heavy duty X', 'OEM ODM X', 'made in china X', 'custom logo X', 'mini X', '100 units of X']],
      ['vi', false, ['Hộp đựng X', 'Tem dán X', 'Bộ sửa chữa X', 'Máy sản xuất X', 'Phụ tùng X']], ['en', false, ['box for X', 'spare part of X', 'X cover', 'X testing machine', 'X mould', 'bracket for mounting X']]]) for (const k of khuon) {
      const dung = mau[ngu].filter(([c, id]) => (timMucTuDienBuoc0(ruaNhieuTmdt(k.replace('X', c)).chuoiSach)?.muc.id === id) === phaiNhan).length;
      assert.ok(mau[ngu].length > 40 && dung / mau[ngu].length >= 0.97, `7h: khuôn "${k}" chỉ đúng ${dung} trên ${mau[ngu].length} cụm`);
    }
  }
  assert.ok((timMucTuDienBuoc0('Stainless steel bolt for heavy duty high pressure industrial centrifugal water pump')?.muc.nhom4DoiChieu || []).includes('7318'), '7h: bu lông cho máy bơm là bu lông');
  for (const [t, nhom] of [['solenoid valve with 24V coil', '8481'], ['van điện từ dẫn hướng kèm cuộn coil 24V', '8481'], ['Miếng Dán Kính Cường Lực Màn Hình Điện Thoại', '7007'], ['Dây cáp sạc điện thoại', '8544'], ['Đi ốt cầu chỉnh lưu', '8504']]) {
    assert.ok((timMucTuDienBuoc0(t)?.muc.nhom4DoiChieu || []).includes(nhom), `7h: "${t}" phải nhận ra ${nhom}, nay ${timMucTuDienBuoc0(t)?.muc.nhom4DoiChieu}`);
  }
  // Đơn chất trong tên tiếng Trung ghép (lib/tri-thuc/don-chat-zh.js). Tên bên bán hay ghi kèm hãng, địa danh, cấp, dạng, bao gói thì vẫn là chất đó.
  const laDonChat2829 = (t) => (timMucTuDienBuoc0(t)?.muc.nhom4DoiChieu || []).some((h) => /^2[89]/.test(h));
  for (const t of ['柠檬酸一水合物','柠檬酸二水合物','氯化钙二水合物','无氯烧碱','低氯纯碱','柠檬酸 25kg 纸箱装','氧化锌 化妆品级','磷酸 85'+PT+' 电池级','硫酸 98'+PT+' 工业级 25公斤/桶','柠檬酸高纯度','异丙醇高纯度','硫酸高纯度','盐酸吨桶装','硫酸大桶装','烧碱小桶装','高纯度甲苯','硫酸浓硫酸','氧化锌纳米级99.7'+PT,'二氧化钛锐钛型','二氧化钛金红石型R996','纯碱重质工业级','柠檬酸工业用','磷酸热法工业级','磷酸电池级','柠檬酸二水','柠檬酸水合物','山东海化纯碱','浙江巨化烧碱','中石化甲苯','中化甲醇','镇海炼化乙酸乙酯','阿拉丁 丙酮','阿拉丁柠檬酸','阿拉丁盐酸','钝化硝酸','纯化双氧水','液化氨水','车间氨水','第一柠檬酸','硫酸','硫酸 98'+PT+' 25公斤','食品级柠檬酸25kg/袋','柠檬酸粉末工业级','工业级甲醇99.9','甲醇溶液','丙酮分析纯500ml','纯碱 山东海化 40kg','活性氧化锌','氧化锌粉末','钛白粉厂家直销','片碱氢氧化钠工业级','双氧水 50'+PT+' 桶装','氯化钙颗粒','盐酸 31'+PT+' 吨桶','炭黑 N330','供应国标硝酸现货','硫酸，工业级，98'+PT,'【厂家直销】优质甲苯溶剂','磷酸85'+PT+'食品级35公斤桶装','乙酸乙酯','硫酸（工业级）','双氧水50'+PT+'工业级']) {
    assert.ok(laDonChat2829(t), `7h: "${t}" phải nhận ra đơn chất`);
  }
  // Món hàng khác, chế phẩm, hoặc chất khác.
  for (const t of ['双氧水 3'+PT+' 消毒液','硫酸 98'+PT+' 储罐','硫酸 (工业级) 储罐','硫酸 工业级 储罐','盐酸 工业级 储罐','磷酸 85'+PT+' 电池','硫酸【98'+PT+'】储罐','硫酸热销98'+PT+'储罐','硫酸【工业级】储罐','氧化锌 化妆品','废硫酸','盐酸储罐','甲苯胶水','双氧水消毒液','柠檬酸除垢剂','炭黑母粒','钛白粉分散机','氧化锌软膏','磷酸铁锂电池','硫酸钡','盐酸左氧氟沙星','柠檬酸钠','醋酸纤维布','氧化锌避雷器','丙酮检测管','过硫酸钠','对氨基苯磺酸','碳酸钠电解槽','异丙醇湿巾','甲醇燃料炉','硝酸银','磷酸氢钙','硫酸软骨素胶囊','乙酸乙烯酯','次氯酸钙片消毒','双氧水漂白机','三氯化钙','炭黑橡胶密封圈','聚甲醇','硝酸甘油','纯碱玻璃','氨水喷枪','醋酸菌','氧化锌化妆品','柠檬酸化妆品','丙酮电子化学品','柠檬酸食品添加剂','大苏打粉','重碳酸钠','过氧醋酸','木醋酸','异丙叉丙酮','双氧水3'+PT+'消毒液','氧化锌10'+PT+'软膏','硫酸98'+PT+'储罐','磷酸-铁锂电池','硫酸（工业级）储罐','硫酸热销储罐','硫酸包邮储罐','二甲基甲酰胺丙酮酸','聚磷酸']) {
    assert.equal(laDonChat2829(t), false, `7h: "${t}" không được hiểu thành ${timMucTuDienBuoc0(t)?.cum}`);
  }
  // Bước rửa nhiễu đổi "【", "热销" thành dấu cách: kết quả qua cả đường hieuHangBuoc0 phải như nhau.
  for (const t of ['硫酸【98'+PT+'】储罐','硫酸热销98'+PT+'储罐','硫酸【工业级】储罐']) assert.ok(!(await hieuHangBuoc0({ tenHang: t })).tenBanChatVi, `7h: "${t}" qua bước rửa nhiễu vẫn không phải axit`);
  // Chất khác có thể có mục riêng trong từ điển: chỉ đòi không nhận nhầm thành muội than, soda.
  for (const [t, nham] of [['白炭黑', '炭黑'], ['气相白炭黑', '炭黑'], ['小苏打粉', '苏打粉']]) {
    assert.notEqual(timMucTuDienBuoc0(t)?.cum, nham, `7h: "${t}" không phải "${nham}"`);
  }
  // Quét mọi cụm của từ điển theo hai chiều, để mảnh từ điển thêm sau không đưa lỗi cũ trở lại.
  const MON_KHAC = { han: ['外壳', ' 外壳', '收纳盒', '泵', '垫'], latin: ['Vỏ', 'Vỏ nhôm', 'Hộp đựng', 'Bơm', 'Cảm biến', 'Dây cáp', 'Giấy in', 'Lót', 'Dây cột', 'Khuôn làm'] };
  const LOI_TA = { han: ['', ' 厂家直销', ' 新款'], latin: ['', ' hàng mới', ' Trung Quốc', ' loại tốt đóng thùng 25kg'] };
  const DI_KEM = { han: ['液压机配', '液压机 送2个', '液压机附带'], latin: ['Máy ép thuỷ lực, kèm 2', 'Máy ép thuỷ lực (kèm dây và', 'Máy ép thuỷ lực tặng 2 sợi', 'Hydraulic press with'] };
  const TU_GHEP_HAN = ['汽车配件', '仪器附件', '设备配套', '自动送', '光纤宽带', '高压配', '免费赠送', '传送带', '手表带', '运动鞋带', '刹车带', '锯带', '相机带', '自行车带', '工具带']; // 配, 送, 带 nằm trong từ ghép, không phải "kèm"
  const dem = { am: [0, 0], duong: [0, 0], ghep: [0, 0] };
  for (const f of fs.readdirSync(path.join(GOC, 'data', 'buoc-0', 'tu-dien')).filter((x) => x.endsWith('.jsonl'))) {
    for (const d of fs.readFileSync(path.join(GOC, 'data', 'buoc-0', 'tu-dien', f), 'utf8').split('\n').filter(Boolean)) {
      const muc = JSON.parse(d);
      const donChat = (muc.nhom4DoiChieu || []).some((h) => /^(?:28|29)/.test(h));
      for (const cum of muc.cumGoc || []) {
        const chu = /\p{Script=Han}/u.test(cum) ? 'han' : 'latin';
        const am = MON_KHAC[chu].map((x) => (chu === 'han' ? cum + x : `${x} ${cum}`)).concat(DI_KEM[chu].map((x) => (chu === 'han' ? x + cum : `${x} ${cum}`)))
          .filter((t) => chu === 'han' || !String(muc.tenBanChatVi || '').toLowerCase().normalize('NFC').startsWith(t.toLowerCase().split(' ')[0])); // "Bơm bơm nước" vẫn là bơm nước
        if (chu === 'latin' && !muc.laBoPhan && !/^(?:bộ phận|phụ tùng|linh kiện|chi tiết)/iu.test(muc.tenBanChatVi || '')) am.push(`${cum} - phụ tùng thay thế`, ...(/^[\x20-\x7e]+$/.test(cum) ? [`spare part for ${cum}`, `${cum} connector`, `${cum} cover`] : []));
        if (chu === 'han') for (const x of TU_GHEP_HAN) { dem.ghep[0] += 1; if (timMucTuDienBuoc0(x + cum)) dem.ghep[1] += 1; }
        const duong = LOI_TA[chu].map((x) => cum + x);
        if (donChat && chu === 'latin') { // tên chất hay đứng trong danh sách thành phần, và hay kèm phẩm cấp, bao bì, xuất xứ
          am.push(`Bánh ${cum}`, `Xà phòng ${cum}`, `${cum} soap`, `Chế phẩm làm sạch, thành phần gồm nước, ${cum}`);
          duong.push(`${cum} nguyên chất`, `${cum} HPLC grade 99.8${PT}`, `Hoá chất công nghiệp ${cum} phuy 200kg`, `đóng can 25kg ${cum}`);
        }
        if (donChat && chu === 'han') { // chữ dính ngay sau: món hàng khác, hoặc cấp và dạng của chính chất đó
          am.push(`${cum}储罐`, `${cum}胶水`, `${cum}母粒`, `${cum}软膏`);
          duong.push(`${cum}工业级`, `${cum}粉末厂家直销`, `${cum}桶装25公斤`);
        }
        for (const [loai, ds] of [['am', am], ['duong', duong]]) {
          for (const t of ds) { dem[loai][0] += 1; if (timMucTuDienBuoc0(t)?.muc.id === muc.id) dem[loai][1] += 1; }
        }
      }
    }
  }
  console.log(`Danh từ chính: bổ ngữ nhận nhầm ${dem.am[1]}/${dem.am[0]}, đứng một mình nhận đúng ${dem.duong[1]}/${dem.duong[0]}, sau từ ghép 配件, 宽带 còn nhận ${dem.ghep[1]}/${dem.ghep[0]}`);
  assert.ok(dem.am[1] / dem.am[0] <= 0.002, '7h: cụm ở vế bổ ngữ bị nhận nhầm quá 0,2 phần trăm');
  assert.ok(dem.duong[1] / dem.duong[0] >= 0.985, '7h: cụm đứng một mình nhận đúng dưới 98,5 phần trăm');
  assert.ok(dem.ghep[1] / dem.ghep[0] >= 0.99, `7h: chữ 配, 送, 带 trong từ ghép làm rớt tên hàng: còn ${dem.ghep[1]} trên ${dem.ghep[0]}`);
  for (const [w, n] of [['111a ', 14], ['111 a ', 13], ['1 a ', 20], ['2 sets of ', 9], ['1,1a ', 16]]) { // số và đơn vị đan nhau: ngắn mà từng chạy 8 giây
    const t0 = Date.now(); timMucTuDienBuoc0(`${w.repeat(n)}x for solenoid valve`); assert.ok(Date.now() - t0 < 200, `7h: "${w}" lặp ${n} lần mất ${Date.now() - t0} ms`);
  }
  for (const w of ['硫酸泵', '硫酸铁', '硫酸铁 ', '硫酸 ', '硫酸 【', '硫酸(', '硫酸粉末工业级', '聚硫酸', '硫酸（', 'bơm H3PO4 ', '原木浆板外壳', '液压机配蓝牙耳机', 'máy ép kèm dây cáp sạc điện thoại ', 'lót giày ', 'sole for sneakers ', 'for heavy duty ', 'linh kiện: ', 'máy ']) {
    const chuoi = w.repeat(40000); const t0 = Date.now(); timMucTuDienBuoc0(chuoi);
    assert.ok(Date.now() - t0 < 2000, `7h: chuỗi lặp 40.000 lần "${w}" quá 2 giây`);
  }
  passed += 1;

  // 7i. Vòng soát cuối của #3286 (#3228): máy làm ra món đó, bao bì mang tên hoá chất, số lượng và lời hỏi đứng trước tên, tên riêng viết hoa;
  // kèm các ca giữ chân từng nhánh luật của 7h mà trước đây bỏ nhánh đi bài kiểm vẫn xanh.
  const nhan4 = (t) => timMucTuDienBuoc0(ruaNhieuTmdt(t).chuoiSach)?.muc.nhom4DoiChieu || null;
  // "Máy X" chỉ là X khi X tự nó là máy (Chương 84, 85, 90); còn lại là cái máy làm ra hoặc xử lý món đó.
  for (const t of ['Máy túi zip PE', 'Máy nắp chai nhựa', 'Máy găng tay cao su NBR', 'Máy ống nhựa mềm PVC', 'Hàng mới máy dép lê nhựa', 'Máy thiết bị túi zip PE']) {
    assert.equal(nhan4(t), null, `7i: "${t}" là cái máy, không phải món nó làm ra`);
  }
  for (const [t, nhom] of [['Máy bơm nước ly tâm', '8413'], ['Máy biến áp cách ly', '8504'], ['Cụm máy bơm chân không', '8414'], ['Máy bơm định lượng hóa chất', '8413'], ['Máy bơm màng khí nén', '8413']]) {
    assert.ok((nhan4(t) || []).includes(nhom), `7i: "${t}" phải nhận ra ${nhom}`);
  }
  { // quét: "Máy" đặt trước mọi cụm chữ Latinh của mục không phải máy
    let tong = 0; let nham = 0;
    for (const tep of fs.readdirSync(path.join(GOC, 'data', 'buoc-0', 'tu-dien')).filter((x) => x.endsWith('.jsonl'))) {
      for (const dong of fs.readFileSync(path.join(GOC, 'data', 'buoc-0', 'tu-dien', tep), 'utf8').split('\n').filter(Boolean)) {
        const m = JSON.parse(dong);
        if ((m.nhom4DoiChieu || []).some((h) => /^(?:8[45]|90|28|29)/.test(h))) continue;
        for (const c of m.cumGoc || []) if (!/\p{Script=Han}/u.test(c)) { tong += 1; if (timMucTuDienBuoc0(`Máy ${c}`)?.muc.id === m.id) nham += 1; }
      }
    }
    assert.ok(tong > 1000 && nham === 0, `7i: "Máy" đứng trước cụm của mục không phải máy còn nhận nhầm ${nham} trên ${tong}`);
  }
  // Bao bì mang tên hoá chất viết liền ("硫酸包装桶") là cái thùng, cái chai; lời tả bao gói trong ngoặc ("柠檬酸（包装箱）", đã kiểm ở 7h) mới thuộc về chất đó.
  for (const t of ['硫酸包装桶', '盐酸包装桶 25L', '甲醇包装瓶', '双氧水包装桶 HDPE 塑料', '硫酸包装罐', '柠檬酸包装']) {
    assert.equal(laDonChat2829(t), false, `7i: "${t}" là bao bì, không phải ${timMucTuDienBuoc0(t)?.cum}`);
  }
  // Số lượng đứng trước tên: đơn vị tính đứng cạnh con số không phải món hàng. Chữ khác đứng sau con số, hay thông số đứng sau cái hộp, cái túi, thì chữ đó vẫn là món hàng.
  for (const t of ['5 tấn thép cuộn cán nguội', '2 thùng van điện từ', '10 hộp vít tự khoan inox', '3 kiện cáp sạc điện thoại', 'Thùng 100 cái van điện từ', 'Hộp 100 con vít tự khoan inox',
    '100 lít dung dịch xịt khử mùi giày dép']) {
    assert.ok(nhan4(t), `7i: "${t}" phải nhận ra món hàng`);
  }
  for (const t of ['100 vỏ van điện từ', '2 thân van điện từ', 'Túi 15 inch máy tính xách tay', 'Hộp 12V power adapter', 'Hộp 2 ngăn máy tính xách tay', 'Khuôn 4 lòng nắp chai nhựa', 'Thùng đựng 100 cái van điện từ']) {
    assert.equal(nhan4(t), null, `7i: "${t}" là món khác`);
  }
  // Tên riêng (hãng, địa danh) viết hoa từng chữ ở giữa vế câu trong khi tên hàng viết thường. Tên viết hoa đầu mọi chữ, hay chỉ một chữ hoa lẻ, thì không suy ra được gì.
  for (const t of ['Hàng Quảng Châu van điện từ', 'Hãng Rạng Đông đèn led âm trần', 'Thương hiệu Điện Quang đèn led âm trần']) {
    assert.ok(nhan4(t), `7i: "${t}" phải nhận ra món hàng`);
  }
  for (const t of ['Bộ Vỏ Hộp van điện từ', 'Bộ Thân máy ảnh kỹ thuật số', 'Bộ Miếng Lót Giày Vải Bạt Đế Cao Su', 'hàng lót giày vải bạt đế cao su', 'Thân Trục van điện từ']) {
    assert.equal(nhan4(t), null, `7i: "${t}" là món khác`);
  }
  // Lời hỏi, lời chào hàng: tiếng Việt bỏ qua ở mọi chỗ trước tên, tiếng Anh bỏ qua khi mở đầu vế câu. Chữ lạ đứng trước "for", "of" vẫn là một món.
  for (const t of ['Nhờ tư vấn van điện từ', 'Tôi định nhập van điện từ', 'Đang cần nhập van điện từ', 'Lô hàng gồm van điện từ', 'Ví dụ van điện từ', 'Hàng tồn kho van điện từ', 'Hàng xách tay máy ảnh kỹ thuật số',
    'hs code for solenoid valve', 'import duty of digital camera', 'looking for power adapter', 'price of hydraulic jack', 'what is the hs code of digital camera', 'a batch of power adapter',
    'quotation for 2 sets of solenoid valve']) {
    assert.ok(nhan4(t), `7i: "${t}" phải nhận ra món hàng`);
  }
  // "Lô hàng gồm X" thì X là hàng; trước chữ "gồm" đã có một món thì cụm đứng sau chỉ là thành phần của món đó.
  for (const t of ['Bộ vải bao gồm vải dệt thoi và chỉ', 'Bộ dụng cụ gồm van điện từ']) assert.equal(nhan4(t), null, `7i: "${t}" là một bộ, không phải thành phần của nó`);
  for (const t of ['gasket price for solenoid valve', 'shipping box for digital camera', 'quotation for gasket of solenoid valve', 'need filter for centrifugal water pump', 'looking for cable for digital camera']) {
    assert.equal(nhan4(t), null, `7i: "${t}" là món khác`);
  }
  // Từng chữ của các lớp từ đóng vừa thêm (đơn vị tính, từ chức năng, lời hỏi tiếng Anh): bỏ chữ nào thì ca đó đỏ.
  for (const dv of ['tấn', 'tạ', 'yến', 'lạng', 'gam', 'lít', 'thùng', 'hộp', 'kiện', 'gói', 'chai', 'lọ', 'tá', 'vỉ', 'lốc', 'tờ']) assert.ok(nhan4(`3 ${dv} van điện từ`), `7i: "3 ${dv} van điện từ" phải nhận ra món hàng`);
  for (const dv of ['thùng', 'hộp', 'kiện', 'gói', 'chai', 'lọ', 'vỉ', 'lốc', 'bao', 'can', 'túi']) assert.ok(nhan4(`${dv} 100 cái van điện từ`), `7i: "${dv} 100 cái van điện từ" phải nhận ra món hàng`);
  for (const dv of ['cái', 'chiếc', 'con', 'viên', 'bộ', 'đôi', 'cặp', 'tờ', 'tấm', 'cuộn', 'gói', 'hộp', 'chai', 'lọ', 'kg', 'g', 'gam', 'ml', 'l', 'lít', 'm', 'mét']) {
    assert.ok(nhan4(`Thùng 10 ${dv} van điện từ`), `7i: "Thùng 10 ${dv} van điện từ" phải nhận ra món hàng`);
  }
  for (const w of ['nhờ', 'đang', 'sẽ', 'đã', 'vừa', 'dự định', 'định', 'bao gồm', 'gồm', 'ví dụ', 'tồn kho', 'tồn', 'xách tay']) assert.ok(nhan4(`Hàng ${w} van điện từ`), `7i: "Hàng ${w} van điện từ" phải nhận ra món hàng`);
  for (const w of ['a', 'an', 'the', 'what is', 'what are', 'which', 'how much', 'how many', 'i', 'we', 'you', 'my', 'our', 'me', 'us', 'can', 'could', 'please', 'pls', 'some', 'any', 'need', 'needs', 'needed', 'want', 'wants', 'wanted',
    'looking', 'searching', 'asking', 'find', 'buy', 'buying', 'purchase', 'purchasing', 'import', 'imports', 'importing', 'imported', 'export', 'exports', 'exporting', 'exported', 'order', 'orders', 'ordering', 'hs', 'code', 'codes', 'duty', 'duties',
    'tax', 'taxes', 'tariff', 'tariffs', 'rate', 'rates', 'customs', 'clearance', 'procedure', 'procedures', 'classification', 'price', 'prices', 'pricing', 'cost', 'costs', 'quote', 'quotes', 'quotation', 'quotations', 'inquiry', 'inquiries', 'enquiry',
    'enquiries', 'rfq', 'offer', 'offers', 'supplier', 'suppliers', 'manufacturer', 'manufacturers', 'factory', 'wholesale', 'retail', 'shipping', 'delivery', 'stock', 'ready', 'free', 'new', 'arrival', 'best', 'good', 'cheap', 'bulk', 'information',
    'info', 'details', 'advice']) {
    assert.ok(nhan4(`${w} for solenoid valve`), `7i: "${w} for solenoid valve" phải nhận ra món hàng`);
  }
  for (const dv of ['container', 'containers', 'pallet', 'pallets', 'batch', 'batches', 'shipment', 'shipments', 'consignment', 'consignments', 'sample', 'samples', 'dozen', 'dozens']) assert.ok(nhan4(`${dv} of solenoid valve`), `7i: "${dv} of solenoid valve" phải nhận ra món hàng`);
  // Giữ chân các nhánh của 7h.
  // Danh từ chính của chính mục được đứng trước cụm của mục đó.
  for (const [t, nhom] of [['Kích con đội thủy lực', '8425'], ['Vòng bạc đạn bi cầu', '8482']]) assert.ok((nhan4(t) || []).includes(nhom), `7i: "${t}" phải nhận ra ${nhom}`);
  // Chữ đơn không dấu trùng chữ Anh hoặc tên hãng, đứng trước tên tiếng Anh, không được coi là món tiếng Việt (để như main).
  for (const t of ['Day digital camera', 'Ren solenoid valve']) assert.ok(nhan4(t), `7i: "${t}" phải nhận ra món hàng`);
  // Mục vốn là bộ phận thì "… - phụ tùng", "(linh kiện)" chỉ nói lại loại hàng.
  for (const t of ['bánh răng trụ răng thẳng - phụ tùng thay thế', 'phớt chắn dầu cao su (linh kiện)']) assert.ok(nhan4(t), `7i: "${t}" phải nhận ra món hàng`);
  // Bộ phận giày viết liền sau tên giày tiếng Trung là món rời; có dấu cách thì chỉ tả đôi giày.
  for (const t of ['网面透气运动鞋鞋底', '运动跑步鞋鞋垫', '雨鞋鞋底', '男士真皮皮鞋鞋油']) assert.equal(timMucTuDienBuoc0(t), null, `7i: "${t}" là bộ phận giày, không phải đôi giày`);
  for (const [t, nhom] of [['网面透气运动鞋 鞋底', '6404'], ['男士板鞋 鞋底防滑', '6404'], ['雨鞋', '6401']]) assert.ok((nhan4(t) || []).includes(nhom), `7i: "${t}" phải nhận ra ${nhom}`);
  // Số lượng tiếng Anh chỉ tính khi "of" đứng gần tên hàng: món đứng trước "fits" ở cuối một tên dài vẫn là món bán.
  assert.equal(nhan4('100 pcs of premium heavy duty oil resistant rubber NBR flat gasket fits solenoid valve'), null, '7i: gioăng lắp cho van điện từ là gioăng');
  // Với đơn chất, lời dẫn có chứa chữ nối ("nước tẩy") không chặn tên chất.
  assert.ok((nhan4('Nước tẩy natri hypoclorit') || []).includes('2828'), '7i: "Nước tẩy natri hypoclorit" phải nhận ra 2828');
  // Mẫu tìm mới với chuỗi lặp 40.000 lần: mỗi chuỗi có sẵn tên hàng ở đầu để luật thật sự chạy.
  for (const w of ['Hàng Quảng Châu van điện từ ', 'Aa Bb van điện từ ', 'hs code for solenoid valve ', 'a the a the of solenoid valve ', 'price of 2 sets of solenoid valve ', '2 thùng van điện từ ', 'thùng 100 cái van điện từ ',
    'Máy túi zip PE ', '硫酸包装桶', 'Aa ', 'a ', '2 thùng ', 'thùng 100 ']) {
    const chuoi = w.repeat(40000); const t0 = Date.now(); timMucTuDienBuoc0(chuoi); timMucTuDienBuoc0(`${chuoi.slice(0, 6000)} solenoid valve`); timMucTuDienBuoc0(`${chuoi.slice(0, 6000)} van điện từ`);
    assert.ok(Date.now() - t0 < 2000, `7i: chuỗi lặp 40.000 lần "${w}" quá 2 giây`);
  }
  passed += 1;

  // 7g. Hồi quy nhãn OCR, thông số trần và an toàn prototype trên attributes.evidence
  const kqNhanOcr1 = chuanHoaB0({
    moTaKhach: '',
    attributes: { evidence: 'Thông số: 220V 50Hz; Tên gốc: Bơm nước' },
  });
  assert.equal(kqNhanOcr1.tenBanChatVi, 'bơm nước', '7g-1: phải bỏ qua đoạn Thông số trần để lấy đúng Tên gốc: Bơm nước');
  assert.equal(kqNhanOcr1.cauTruyVanCuaA, 'bơm nước', '7g-1: cauTruyVanCuaA phải sạch là bơm nước');

  const kqNhanOcr2 = chuanHoaB0({
    moTaKhach: '',
    attributes: { evidence: 'Tên gốc: Khay nhựa đựng linh kiện, kích thước 300x200mm' },
  });
  assert.equal(kqNhanOcr2.tenBanChatVi.includes('tên gốc'), false, '7g-2: tenBanChatVi không được dính tiền tố tên gốc:');
  assert.equal(kqNhanOcr2.cauTruyVanCuaA.includes('tên gốc'), false, '7g-2: cauTruyVanCuaA không được dính tiền tố tên gốc:');

  const kqThongSoTranObj = hieuHangBuoc0({
    moTaKhach: 'hàng mẫu',
    attributes: { evidence: { congSuat: '1.1 kW', dienAp: '380V' } },
  });
  assert.equal(kqThongSoTranObj.cauTruyVanCuaA, null, '7g-3a: hàng mẫu kèm object chỉ có thông số điện phải khóa cauTruyVanCuaA=null');
  assert.equal(kqThongSoTranObj.tranBacChoPhep, 0, '7g-3a: không được mở trần bậc khi thiếu tên hàng');

  const kqThongSoTranStr = hieuHangBuoc0({
    moTaKhach: 'hàng mẫu',
    attributes: { evidence: '220V 50Hz' },
  });
  assert.equal(kqThongSoTranStr.cauTruyVanCuaA, null, '7g-3b: hàng mẫu kèm chuỗi chỉ có 220V 50Hz phải khóa cauTruyVanCuaA=null');

  const kqDaDongUrl = hieuHangBuoc0({
    moTaKhach: 'hàng mẫu',
    attributes: { evidence: 'Tên gốc: Van bi đồng\nURL: https://example.org/x\nThông số: DN15\nQuy cách: 12000 sợi/kg' },
  });
  assert.equal(kqDaDongUrl.cauTruyVanCuaA, 'van bi đồng', '7g-4: OCR nhiều dòng kèm URL phải trích sạch van bi đồng');
  assert.equal(kqDaDongUrl.tenBanChatVi.includes('example.org'), false, '7g-4: không được lọt tên miền URL vào tenBanChatVi');
  assert.equal(kqDaDongUrl.thuocTinhDaXacMinh.dimensions, '12000 sợi/kg', '7g-4: giữ nguyên dấu gạch chéo trong đơn vị 12000 sợi/kg');

  const kqProto = chuanHoaB0({
    moTaKhach: 'Dây thun',
    attributes: { evidence: [{ key: 'constructor', value: 'abc' }, { fact: 'toString', value: 'def' }] },
  });
  assert.equal(
    JSON.stringify(kqProto.thuocTinhDaXacMinh).includes('native code'),
    false,
    '7g-5: ANH_XA_KHOA_EVIDENCE không được tra nhầm khóa Object.prototype'
  );
  passed += 1;

  // 8) Rút đơn vị đo theo ranh giới từ Unicode: không cắt chữ cái đầu của từ tiếng Việt đứng sau con số.
  for (const [cau, giu] of [
    ['kệ 0,25 m2 một tầng để hàng', 'một'], ['hộp số 2 và trục dẫn', 'và'], ['bàn 4 gỗ thông ghép', 'gỗ'], ['vải 3 lớp tráng phủ', 'lớp'],
    ['cụm 12 máy sấy tóc', 'máy'], ['nhãn mã hàng bằng giấy', 'bằng'],
  ]) {
    const s1 = chuanHoaB0({ moTaKhach: cau });
    const tu = `${s1.tenBanChatVi} ${s1.cauTruyVanCuaA}`.split(' ');
    assert.ok(tu.includes(giu), `8: "${cau}" phải còn nguyên từ "${giu}", đang là "${s1.tenBanChatVi}"`);
    const vao = new Set(cau.toLowerCase().split(/[ ,]+/));
    assert.deepEqual(tu.filter((x) => !vao.has(x)), [], `8: "${cau}" sinh ra mảnh từ`);
  }
  assert.equal(chuanHoaB0({ moTaKhach: 'kệ 0,25 m2 một tầng để hàng' }).thuocTinhDaXacMinh.modelNumber, undefined, '8: "m2" là đơn vị, không phải mã hiệu');
  // Ca ngược: đơn vị thật vẫn được gỡ, kể cả khi chữ Hán đứng sát sau đơn vị.
  assert.equal(chuanHoaB0({ moTaKhach: 'quạt thông gió 220V 5 A' }).tenBanChatVi, 'quạt thông gió', '8: thông số thật vẫn được gỡ');
  assert.equal(/ 220V$/.test(hieuHangBuoc0({ moTaKhach: '220V电磁阀' }).tenBanChatVi), true, '8: "220V" đứng sát chữ Hán vẫn đọc được');
  // Tên có sẵn trong từ điển thì tra bằng chính tên đó, không gỡ thông số nằm trong tên; thêm chữ vào thì lại gỡ như thường.
  assert.equal(chuanHoaB0({ moTaKhach: 'Cút hàn giáp mối bằng thép cacbon đường kính trong 80mm' }).cauTruyVanCuaA, 'cút hàn giáp mối bằng thép cacbon đường kính trong 80mm', '8: tên trùng mục giữ nguyên');
  assert.equal(/80mm/.test(chuanHoaB0({ moTaKhach: 'Cút hàn giáp mối bằng thép cacbon đường kính trong 80mm loại tốt' }).cauTruyVanCuaA), false, '8: tên không trùng mục thì vẫn gỡ thông số');
  {
    const c0 = process.cpuUsage();
    hieuHangBuoc0({ moTaKhach: '25 m2 một '.repeat(14000) });
    const c1 = process.cpuUsage(c0);
    assert.ok((c1.user + c1.system) / 1000 < 2000, '8: 40.000 từ lặp dưới 2 giây');
  }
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
