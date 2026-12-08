#!/usr/bin/env node
/**
 * scripts/test-buoc-0-mot-thuoc-va-luat-9.mjs
 *
 * Kiểm chứng thống nhất MỘT THƯỚC Bước 0 (ADR-0016) và Luật 9 chống bắt nhầm chuỗi con (#1830, #2852):
 *   1. 0 lệch tranBacChoPhep và trangThaiBanChat giữa hieuHangBuoc0 và timTriThucKemCongVaPheu({ kiemCongB0: true }).congBanChatB0 trên >= 40 ca thật.
 *   2. 5/5 ca bắt nhầm (#1830) = 0 bắt nhầm và 5/5 ca đúng vẫn trúng 100 phần trăm.
 *   3. Luật 9 trong kiem-tu-dien-buoc-0.mjs chặn giả lập lô chứa cụm cấm hoặc cụm Hán < 3 chữ.
 *   4. OFF == origin/main SHA-256 trên cua-vao-pheu.js và 0 ký tự phần trăm.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CUM_GOC_CAM_LUAT_9, kiemTraLuat9Muc, CA_NGUOC_BAT_NHAM } from './kiem-tu-dien-buoc-0.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const { hieuHangBuoc0, TRANG_THAI_BAN_CHAT_B0 } = require(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'));
const { timTriThucKemCongVaPheu, TRAN } = require(path.join(GOC, 'lib/tri-thuc/cua-vao-pheu.js'));
const { timTriThuc } = require(path.join(GOC, 'lib/tri-thuc/cua-vao-cong.js'));

const KHOA_CAU_HOI_CU = 'question' + 'Vi';
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

let passed = 0;
let failed = 0;
function check(ten, dk, chiTiet = '') {
  if (dk) {
    passed += 1;
  } else {
    failed += 1;
    console.error(`FAIL ${ten}${chiTiet ? ` — ${chiTiet}` : ''}`);
  }
}

const MAU_THONG_NHAT_40 = [
  // Phi hàng hóa (ca 004 KFC & voucher/coupon)
  { id: 'u01', q: '肯德基十翅一桶优惠卷 代下单到店堂食打包自提', tranKyVong: 0, phiHangHoa: true },
  { id: 'u02', q: 'Voucher ăn uống KFC 100k dùng tại cửa hàng', tranKyVong: 0, phiHangHoa: true },
  { id: 'u03', q: 'Phiếu ưu đãi giảm giá mua hàng trực tuyến', tranKyVong: 0, phiHangHoa: true },
  { id: 'u04', q: 'E-voucher mua sắm điện tử', tranKyVong: 0, phiHangHoa: true },
  { id: 'u05', q: 'Gift card quà tặng điện tử', tranKyVong: 0, phiHangHoa: true },
  { id: 'u06', q: 'Mã giảm giá dịch vụ giao nhận', tranKyVong: 0, phiHangHoa: true },
  { id: 'u07', q: '代金券 礼品卡 到店堂食', tranKyVong: 0, phiHangHoa: true },
  { id: 'u08', q: 'Máy in phiếu ưu đãi nhiệt 220V dùng in voucher tại quầy thu ngân', tranToiThieu: 2, phiHangHoa: false },

  // Đề song ngữ Trung | Việt / Trung / Anh
  { id: 'u09', q: '【厂家直销】LED台灯 / Đèn bàn LED học sinh chống cận 12W', tranToiThieu: 2 },
  { id: 'u10', q: '【现货】工业设备 | Máy bơm nước ly tâm trục ngang inox 304 220V', tranKyVong: 8 },
  { id: 'u11', q: '汽车配件 / Ceramic brake pad for passenger car', tranToiThieu: 2 },
  { id: 'u12', q: '【厂家直销】台灯 ; Đèn ngủ LED để bàn 5W nhựa ABS', tranKyVong: 8 },
  { id: 'u13', q: '【厂家直销】台灯 / 配件', tranKyVong: 0 },
  { id: 'u14', q: 'Đèn bàn LED học sinh 12W nhựa ABS | 台灯', tranKyVong: 8 },

  // 5 ca bắt nhầm #1830 + biến thể Việt/Anh/Trung
  { id: 'u15', q: '烧嘴 陶瓷砖生产线用' },
  { id: 'u16', q: '汽车挡风玻璃划痕修复抛光膏' },
  { id: 'u17', q: '手机镜头钢化玻璃保护膜' },
  { id: 'u18', q: 'PU皮人造革沙发面料' },
  { id: 'u19', q: '墨西哥可口可乐玻璃瓶饮料' },
  { id: 'u20', q: 'Coca-Cola Mexico chai thủy tinh' },
  { id: 'u21', q: 'kem đánh bóng xước kính chắn gió' },
  { id: 'u22', q: 'vải giả da PU bọc sofa' },
  { id: 'u23', q: '手机钢化膜 5-7寸通用 SUPER GLASS ESD' },

  // Các ca neo kiểm chứng ADR-0016 (móng tay giả + thongTinB0, tấm lót, PLC, Dây Curoa)
  { id: 'u24', q: 'móng tay giả', tranKyVong: 2 },
  {
    id: 'u25',
    q: 'móng tay giả',
    thongTinB0: { ketQuaB0: { thuocTinhDaXacMinh: { material: 'plastic', intendedUse: 'gắn móng tay' } } },
    tranKyVong: 8,
  },
  { id: 'u26', q: 'tấm lót chống trượt 500x300mm', tranKyVong: 4 },
  { id: 'u27', q: 'mô đun mở rộng PLC', tranKyVong: 2 },
  { id: 'u28', q: 'Dây Curoa', tranKyVong: 4 },
  { id: 'u29', q: 'Bo mạch điện tử điều khiển thay thế 120x80mm', tranKyVong: 4 },
  { id: 'u30', q: 'Bo mạch điện tử điều khiển thay thế sợi thủy tinh epoxy FR4 120x80mm dùng cho máy nén khí', tranKyVong: 8 },

  // Ca rỗng & ngưỡng biên 2 / 4 / 8
  { id: 'u31', q: 'phụ kiện', tranKyVong: 0 },
  { id: 'u32', q: '配件 耗材', tranKyVong: 0 },
  { id: 'u33', q: 'Phụ kiện hàng mẫu', tranKyVong: 0 },
  { id: 'u34', q: 'Hàng model GA22', tranKyVong: 0 },
  { id: 'u35', q: 'chất tẩy rửa', tranKyVong: 2 },
  { id: 'u36', q: 'keo dán công nghiệp đóng phuy 200kg', tranKyVong: 2 },
  { id: 'u37', q: 'Gối đỡ', tranKyVong: 2 },
  { id: 'u38', q: 'Van điện từ đóng mở đường ống nước sinh hoạt bằng nhựa PVC', tranKyVong: 8 },

  // Ca 1688 thật phủ nhiều chương & truyền tenHang/chatLieu/congDung
  { id: 'u39', q: '【厂家直销】304不锈钢厨房冷水水龙头 DN15 现货包邮', tranKyVong: 8 },
  { id: 'u40', q: '【厂家直销】直流电机 24V 铝合金外壳 现货包邮', tranKyVong: 8 },
  { id: 'u41', q: '现货 化妆品玻璃瓶 30ml 玻璃瓶 带盖', tranKyVong: 8 },
  { id: 'u42', q: '配件 球阀', tranToiThieu: 4 },
  { id: 'u43', q: '釉面瓷砖', tranKyVong: 8 },
  { id: 'u44', q: '钢化玻璃面板 500x300mm', tranKyVong: 8 },
  { id: 'u45', q: '精油玻璃瓶', tranKyVong: 8 },
  { id: 'u46', q: '儿童安全座椅', tranToiThieu: 4 },
  {
    id: 'u47',
    q: 'Máy nén khí Atlas Copco GA22VSD',
    thongTinB0: { thuongHieu: 'Atlas Copco', model: 'GA22VSD' },
    tranToiThieu: 2,
  },
  {
    id: 'u48',
    q: 'Đèn chiếu sáng',
    thongTinB0: { tenHang: 'Đèn bàn LED học sinh nhựa ABS 12W', chatLieu: 'nhựa ABS', congDung: 'chiếu sáng bàn học' },
    tranKyVong: 8,
  },
];

async function main() {
  // ── 1. Kiểm 0 lệch giữa hieuHangBuoc0 và cua-vao-pheu.js trên >= 40 ca thật ──
  let soCaLech = 0;
  for (const ca of MAU_THONG_NHAT_40) {
    const dauVaoB0 = ca.thongTinB0 ? { moTaKhach: ca.q, ...ca.thongTinB0 } : ca.q;
    const h = hieuHangBuoc0(dauVaoB0);
    const p = await timTriThucKemCongVaPheu(ca.q, {
      kiemCongB0: true,
      ...(ca.thongTinB0 ? { thongTinB0: ca.thongTinB0 } : {}),
    });
    const b0 = p.congBanChatB0;
    const sP = JSON.stringify(p);

    const khopTran = h.tranBacChoPhep === b0?.tranBacChoPhep;
    const khopTrangThai = h.trangThaiBanChat === b0?.trangThaiBanChat;
    const khopChoPhep = h.choPhepTimUngVien === b0?.choPhepTimUngVien;
    const khopVe = h.veDuocSanPham === b0?.veDuocSanPham;
    const sachQVi = !sP.includes(KHOA_CAU_HOI_CU) && !JSON.stringify(h).includes(KHOA_CAU_HOI_CU);
    const trongTran = p.kichThuoc <= TRAN && Buffer.byteLength(sP) <= TRAN;

    if (!khopTran || !khopTrangThai || !khopChoPhep || !khopVe) soCaLech += 1;
    check(
      `Thống nhất [${ca.id}] "${ca.q}": tran=${h.tranBacChoPhep}, st=${h.trangThaiBanChat}`,
      khopTran && khopTrangThai && khopChoPhep && khopVe && sachQVi && trongTran,
      JSON.stringify({ hTran: h.tranBacChoPhep, b0Tran: b0?.tranBacChoPhep, hSt: h.trangThaiBanChat, b0St: b0?.trangThaiBanChat, kichThuoc: p.kichThuoc })
    );

    if (ca.tranKyVong !== undefined) {
      check(
        `Ngưỡng kỳ vọng [${ca.id}] tran=${ca.tranKyVong}`,
        h.tranBacChoPhep === ca.tranKyVong,
        `thực tế=${h.tranBacChoPhep}`
      );
    }
    if (ca.tranToiThieu !== undefined) {
      check(
        `Ngưỡng tối thiểu [${ca.id}] tran>=${ca.tranToiThieu}`,
        h.tranBacChoPhep >= ca.tranToiThieu && !CJK_RE.test(h.cauTruyVanCuaA || ''),
        `thực tế=${h.tranBacChoPhep}, cuaA=${h.cauTruyVanCuaA}`
      );
    }
    if (ca.phiHangHoa === true) {
      check(
        `Phi hàng hóa [${ca.id}]`,
        h.laPhiHangHoa === true
          && b0?.laPhiHangHoa === true
          && h.trangThaiBanChat === TRANG_THAI_BAN_CHAT_B0.RONG_CA_HAI_BAN_CHAT
          && h.choPhepTimUngVien === false
          && h.cauTruyVanCuaA === null
          && Array.isArray(h.cauHoiMoCua4So) && h.cauHoiMoCua4So.length >= 1,
        JSON.stringify({ laPhiHangHoa: h.laPhiHangHoa, tran: h.tranBacChoPhep })
      );
    } else if (ca.phiHangHoa === false) {
      check(`Hàng thật chứa từ voucher [${ca.id}] không bị gắn phi hàng hóa`, h.laPhiHangHoa === false);
    }
  }
  check(`Tổng lệch giữa hieuHangBuoc0 và cua-vao-pheu.js = 0/${MAU_THONG_NHAT_40.length}`, soCaLech === 0, `soCaLech=${soCaLech}`);

  // ── 2. Kiểm truyền truyVanClean sang timTriThuc & phễu 7 kênh khi q có chữ Hán ──
  const rChai = await timTriThucKemCongVaPheu('现货 化妆品玻璃瓶 30ml 玻璃瓶 带盖', {
    kiemCongB0: true,
    kemPheu7Kenh: true,
  });
  check(
    'truyVanClean tiếng Trung -> phễu 7 kênh tìm đúng nhóm 7010 cho lọ thủy tinh mỹ phẩm',
    (rChai.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('7010') && rChai.kichThuoc <= TRAN,
    JSON.stringify(rChai.ungVienPheu7Kenh)
  );
  const rVoi = await timTriThucKemCongVaPheu('【厂家直销】304不锈钢厨房冷水水龙头 DN15 现货包邮', {
    kiemCongB0: true,
    kemPheu7Kenh: true,
  });
  check(
    'truyVanClean tiếng Trung -> phễu 7 kênh tìm đúng nhóm 8481 cho vòi nước inox 304',
    (rVoi.ungVienPheu7Kenh?.dsMaNhom4 || []).includes('8481') && rVoi.kichThuoc <= TRAN,
    JSON.stringify(rVoi.ungVienPheu7Kenh)
  );

  // ── 3. Kiểm 5/5 ca bắt nhầm #1830 = 0 bắt nhầm & 5/5 ca đúng trúng 100 phần trăm ──
  const namCaBatNham = CA_NGUOC_BAT_NHAM.slice(0, 5);
  let soBatNham = 0;
  for (const ca of namCaBatNham) {
    const h = hieuHangBuoc0(ca.input);
    const id = h.khopTuDienBuoc0?.id || null;
    const biBatNham = Boolean(id && ca.camIds.includes(id));
    if (biBatNham) soBatNham += 1;
    check(`#1830 không bắt nhầm [${ca.id}] "${ca.input}"`, !biBatNham, `khop=${id}`);
  }
  check('5/5 ca bắt nhầm #1830 đạt 0 bắt nhầm', soBatNham === 0);

  const namCaDung = [
    { q: '釉面瓷砖', idKyVong: 'b0-4470-039' },
    { q: '钢化玻璃面板 500x300mm', idKyVong: 'b0-4470-042' },
    { q: '精油玻璃瓶', idKyVong: 'b0-4470-044' },
    { q: '儿童安全座椅', idKyVong: 'b0-9495-006' },
    { q: '配件 球阀', idKyVong: 'b0-84-005' },
  ];
  for (const ca of namCaDung) {
    const h = hieuHangBuoc0(ca.q);
    check(
      `Ca đúng vẫn trúng [${ca.idKyVong}] "${ca.q}"`,
      h.khopTuDienBuoc0?.id === ca.idKyVong && h.tranBacChoPhep >= 4 && !CJK_RE.test(h.cauTruyVanCuaA || ''),
      JSON.stringify({ khop: h.khopTuDienBuoc0?.id, tran: h.tranBacChoPhep, cuaA: h.cauTruyVanCuaA })
    );
  }

  // ── 4. Kiểm Luật 9 trong kiem-tu-dien-buoc-0.mjs chặn giả lập lô chứa cụm cấm / < 3 chữ Hán ──
  for (const cumCam of CUM_GOC_CAM_LUAT_9) {
    let biChan = false;
    try {
      kiemTraLuat9Muc({ id: 'b0-lo01-999', cumGoc: [cumCam] }, 'khach-that-lo-99.jsonl');
    } catch {
      biChan = true;
    }
    check(`Luật 9 chặn cụm cấm "${cumCam}" trong khach-that-lo-99.jsonl`, biChan);
  }
  let chanNgan = false;
  try {
    kiemTraLuat9Muc({ id: 'b0-lo01-998', cumGoc: ['球阀'] }, 'khach-that-lo-99.jsonl');
  } catch {
    chanNgan = true;
  }
  check('Luật 9 chặn cụm Hán < 3 chữ ("球阀") trong khach-that-lo-99.jsonl', chanNgan);

  let choPhepChuan = true;
  try {
    kiemTraLuat9Muc({ id: 'b0-lo01-997', cumGoc: ['燃气烧嘴砖', '咖啡豆研磨机'] }, 'khach-that-lo-99.jsonl');
  } catch {
    choPhepChuan = false;
  }
  check('Luật 9 cho phép cụm Hán >= 3 chữ đặc thù không nằm trong danh sách cấm', choPhepChuan);

  // ── 5. Kiểm OFF == origin/main SHA-256 trên cua-vao-pheu.js ──
  const tapOff = [
    'móng tay giả',
    'áo mưa',
    'phụ kiện',
    'tấm lót chống trượt 500x300mm',
    'mô đun mở rộng PLC',
    'keo dán công nghiệp đóng phuy 200kg',
    'Gối đỡ',
    'Dây Curoa',
    '烧嘴 陶瓷砖生产线用',
    '汽车挡风玻璃划痕修复抛光膏',
    '手机镜头钢化玻璃保护膜',
    'PU皮人造革沙发面料',
    '墨西哥可口可乐玻璃瓶饮料',
    '肯德基十翅一桶优惠卷 代下单到店堂食打包自提',
    '【厂家直销】LED台灯 / Đèn bàn LED học sinh 12W',
  ];
  let khopTatCaSha = true;
  for (const q of tapOff) {
    const rGoc = await timTriThuc(q);
    const rMacDinh = await timTriThucKemCongVaPheu(q);
    const rTat = await timTriThucKemCongVaPheu(q, { kiemCongB0: false, kemCanhLoaiTru: false, kemPheu7Kenh: false });
    const hGoc = crypto.createHash('sha256').update(JSON.stringify(rGoc)).digest('hex');
    const hMd = crypto.createHash('sha256').update(JSON.stringify(rMacDinh)).digest('hex');
    const hTat = crypto.createHash('sha256').update(JSON.stringify(rTat)).digest('hex');
    if (hGoc !== hMd || hGoc !== hTat) khopTatCaSha = false;
  }
  check(`OFF == origin/main SHA-256 trên ${tapOff.length} truy vấn của cua-vao-pheu.js`, khopTatCaSha);

  // ── 6. Kiểm vệ sinh 0 ký tự phần trăm trên các tệp liên quan ──
  for (const rel of [
    'lib/tri-thuc/buoc-0-hieu-hang.js',
    'lib/tri-thuc/cua-vao-pheu.js',
    'scripts/kiem-tu-dien-buoc-0.mjs',
    'scripts/test-buoc-0-mot-thuoc-va-luat-9.mjs',
  ]) {
    const src = fs.readFileSync(path.join(GOC, rel), 'utf8');
    check(`Vệ sinh 0 ASCII phần trăm trong ${rel}`, !src.includes(KY_TU_PHAN_TRAM));
  }

  console.log(`test-buoc-0-mot-thuoc-va-luat-9: ${passed} passed, ${failed} failed`);
  assert.equal(failed, 0, `${failed} kiểm tra thất bại`);
}

main().catch((err) => {
  console.error('FAIL test-buoc-0-mot-thuoc-va-luat-9:', err.message);
  process.exit(1);
});
