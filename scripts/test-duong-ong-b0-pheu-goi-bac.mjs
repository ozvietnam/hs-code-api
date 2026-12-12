#!/usr/bin/env node
/**
 * scripts/test-duong-ong-b0-pheu-goi-bac.mjs
 * Kiểm thử nối thông đường ống tất định Bước 0 -> S1b -> Phễu 7 kênh -> Bảng đấu Gói bậc 4 (ADR-0016).
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const TEP_HIEN_TAI = fileURLToPath(import.meta.url);
const GOC = path.resolve(path.dirname(TEP_HIEN_TAI), '..');
const require = createRequire(import.meta.url);

const { chayDuongOngB0Pheu, chiaBangDau4So } = require(path.join(GOC, 'lib/tri-thuc/duong-ong-b0-pheu.js'));
const { TRAN } = require(path.join(GOC, 'lib/tri-thuc/goi-bac.js'));

let passed = 0;
let failed = 0;

function check(ten, dk, chiTiet = '') {
  if (dk) {
    console.log(`PASS ${ten}`);
    passed += 1;
  } else {
    console.log(`FAIL ${ten}${chiTiet ? `: ${chiTiet}` : ''}`);
    failed += 1;
  }
}

// 1. Kiểm chiaBangDau4So: chia đều <= 5 nhóm, khử trùng lặp và bỏ mã rác
const ds14 = [
  '8481', '8413', '8481', 'abc', '7307', '3917', '8414',
  '8415', '8418', '8421', '8424', '8479',
  '8537', '8536', '9032', '8501',
];
const bang14 = chiaBangDau4So(ds14, 5);
check(
  'chiaBangDau4So chia 14 mã hợp lệ thành 3 bảng (5 + 5 + 4), bỏ trùng và rác',
  bang14.length === 3
    && bang14[0].length === 5
    && bang14[1].length === 5
    && bang14[2].length === 4
    && bang14.flat().length === 14
    && bang14[0][0] === '8481',
  JSON.stringify(bang14),
);

const bangRong = chiaBangDau4So(['', 'xyz', '123', '84812']);
check(
  'chiaBangDau4So loại mã không đúng 4 số',
  bangRong.length === 0,
  JSON.stringify(bangRong),
);

// 2. Kiểm chặn tại Bước 0 (tranBacChoPhep === 0)
for (const deRong of [
  { ten: 'chặn tại Bước 0 đề Việt rỗng nghĩa', moTa: 'linh kiện phụ tùng hàng mẫu' },
  { ten: 'chặn tại Bước 0 đề Anh rỗng nghĩa', moTa: 'Spare parts accessories sample' },
]) {
  const kq = await chayDuongOngB0Pheu({ moTa: deRong.moTa });
  check(
    deRong.ten,
    kq.dungTaiBuoc0 === true
      && kq.dungTaiTran2So === false
      && kq.tranBacChoPhep === 0
      && kq.pheu === null
      && kq.cacBangDauBac4.length === 0,
    JSON.stringify({ dungTaiBuoc0: kq.dungTaiBuoc0, tran: kq.tranBacChoPhep }),
  );
}

// 3. Trần 2 KHÔNG dừng trước bậc 4 (ADR-0016 trụ cột 1, mục 3: chỉ trần 0 mới chặn): vẫn dựng bảng đấu bậc 4 từ rổ phễu
const kqTran2 = await chayDuongOngB0Pheu({ moTa: 'Thiết bị công tắc hành trình' });
const dsMa4BangTran2 = kqTran2.cacBangDauBac4.flatMap((b) => b.dsMa4);
check(
  'trần 2 số vẫn vào bảng đấu bậc 4 với đủ rổ ứng viên của phễu (không dừng ở Bước 0)',
  kqTran2.dungTaiBuoc0 === false
    && kqTran2.dungTaiTran2So === false
    && kqTran2.tranBacChoPhep === 2
    && kqTran2.pheu !== null
    && Array.isArray(kqTran2.pheu.ungVien4So)
    && kqTran2.pheu.ungVien4So.length > 0
    && kqTran2.cacBangDauBac4.length >= 1
    && dsMa4BangTran2.length === kqTran2.pheu.ungVien4So.length
    && dsMa4BangTran2.includes('8536')
    && kqTran2.cacBangDauBac4.every((b) => b.goi && !b.goi.loi),
  JSON.stringify({
    tran: kqTran2.tranBacChoPhep,
    dung2: kqTran2.dungTaiTran2So,
    soUngVien: kqTran2.pheu?.ungVien4So?.length,
    soBang: kqTran2.cacBangDauBac4.length,
  }),
);

// 4. Kiểm xuyên suốt 6 ca thực chiến 1688/ERP phủ cả 5 mảnh Bước 0 -> Phễu -> Bảng đấu Gói bậc 4
const caThucChien = [
  {
    ten: 'cơ khí van bi khí nén inox 304 (8481)',
    moTa: '包邮 工厂直销 304不锈钢气动球阀 DN50 PN16',
    dich: '8481',
  },
  {
    ten: 'điện tử bộ điều khiển logic lập trình PLC (8537)',
    moTa: '西门子 S7-1200 可编程逻辑控制器 PLC 24VDC',
    dich: '8537',
  },
  {
    ten: 'nhựa ống mềm PVC dẫn chất lỏng (3917)',
    moTa: '现货批发 PVC透明软管 塑料水管 25mm',
    dich: '3917',
  },
  {
    ten: 'bao bì giấy thùng carton sóng 5 lớp (4819)',
    moTa: '厂家定制 五层瓦楞纸箱 包装纸箱 40x30x20cm',
    dich: '4819',
  },
  {
    ten: 'thủy tinh lọ đựng mỹ phẩm có nắp vặn (7010)',
    moTa: '现货 化妆品玻璃瓶 30ml 玻璃瓶 带盖',
    dich: '7010',
  },
  {
    ten: 'thực phẩm thịt bò đông lạnh (0202)',
    moTa: '进口冻牛肉 原切牛腩 食品级真空包装 20kg',
    dich: '0202',
  },
];

for (const ca of caThucChien) {
  const kq = await chayDuongOngB0Pheu({
    moTa: ca.moTa,
    gioiHanNhom: 15,
    kichThuocBang: 5,
    du: false,
  });

  const maTrongBang = kq.cacBangDauBac4.flatMap((b) =>
    (b.goi?.luaChon || []).map((l) => String(l.id || '').replace(/^bieu:/, '').slice(0, 4)),
  );
  const maTuPheu = (kq.pheu?.ungVien4So || []).map((u) => u.ma4);
  const giuDuUngVien = maTuPheu.length > 0 && maTuPheu.every((m) => maTrongBang.includes(m));
  const khongLoi = kq.cacBangDauBac4.every((b) => b.goi && !b.goi.loi && b.goi.cheDo === 'goi_bac');
  const kichThuocHopLe = kq.cacBangDauBac4.every(
    (b) => Buffer.byteLength(JSON.stringify(b.goi), 'utf8') <= TRAN + 2048,
  );

  check(
    `xuyên suốt ${ca.ten} mở bảng đấu bậc 4 giữ đủ ứng viên (${maTuPheu.length} nhóm / ${kq.cacBangDauBac4.length} bảng)`,
    kq.dungTaiBuoc0 === false
      && kq.dungTaiTran2So === false
      && kq.tranBacChoPhep >= 4
      && kq.cacBangDauBac4.length >= 1
      && maTrongBang.includes(ca.dich)
      && giuDuUngVien
      && khongLoi
      && kichThuocHopLe,
    JSON.stringify({
      tran: kq.tranBacChoPhep,
      cuaA: kq.buoc0?.cauTruyVanCuaA,
      ungVien: maTuPheu,
      trongBang: maTrongBang,
      dich: ca.dich,
    }),
  );

  check(
    `bảo toàn toàn bộ ứng viên hạng 6..15 cho ${ca.ten} không bị cắt ngoài top 5`,
    maTuPheu.length <= 5 || kq.cacBangDauBac4.length >= 2,
    `soUngVien=${maTuPheu.length}, soBang=${kq.cacBangDauBac4.length}`,
  );
}

console.log(`test-duong-ong-b0-pheu-goi-bac: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
