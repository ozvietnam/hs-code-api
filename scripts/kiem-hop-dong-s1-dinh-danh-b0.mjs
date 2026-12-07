#!/usr/bin/env node
/**
 * Cổng máy kiểm hợp đồng S1: Định danh thực chứng đa phương thức B0 trước Cửa A.
 *
 * Chặng 1 (luôn chạy):
 *   - Kiểm đủ 4 tệp khế ước / mẫu / phiếu / test không chứa ký tự phần trăm và không nhắc cờ HS_* lạ.
 *   - Kiểm cấu trúc tài liệu khế ước (docs/hop-dong/s1-dinh-danh-thuc-chung-b0.md) và phiếu việc (docs/giao-viec/mui-s1-dinh-danh-b0.md).
 *   - Đọc docs/hop-dong/mau/s1-dinh-danh-b0.json: kiểm >= 6 ca, mọi hsThamChieu có trong data/tax.json,
 *     mọi idCau trích nguyên văn tồn tại trong data/luat-goc/.
 *   - Gọi trực tiếp chuanDinhDanh (lib/ho-so/dinh-danh-san.js), extractZhSpecs (lib/zh-specs.js),
 *     tenZhOf & tenZhChaOf (lib/bieu-thue-zh.js) chạy thật bằng Node.js 0 lỗi.
 *
 * Chặng 2 (tự bật khi dev đã tạo lib/tri-thuc/dinh-danh-b0.js):
 *   - Nạp chuanHoaB0 và kiểm từng ca trong docs/hop-dong/mau/s1-dinh-danh-b0.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { GOC, doc, docJson, co, boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('kiem-hop-dong-s1-dinh-danh-b0');

const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const BON_TEP_S1 = [
  'docs/hop-dong/s1-dinh-danh-thuc-chung-b0.md',
  'docs/hop-dong/mau/s1-dinh-danh-b0.json',
  'docs/giao-viec/mui-s1-dinh-danh-b0.md',
  'scripts/kiem-hop-dong-s1-dinh-danh-b0.mjs',
];

// ── Chặng 1.1: Kiểm đủ 4 tệp tồn tại, cấm ký tự phần trăm, cấm cờ HS_* lạ ──────────────────────
for (const tep of BON_TEP_S1) {
  kiem(`Chặng 1: tồn tại tệp ${tep}`, co(tep));
}

const bangCo = docJson('data/luat/bang-co.json');
const coHopLe = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

for (const tep of BON_TEP_S1) {
  if (!co(tep)) continue;
  const noiDung = doc(tep);
  kiem(`Chặng 1: ${tep} không chứa ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...noiDung.matchAll(/\bHS_[A-Z][A-Z0-9_]*[A-Z0-9]\b/g)]
    .map((m) => m[0])
    .filter((ten) => !coHopLe.has(ten));
  kiem(
    `Chặng 1: ${tep} không nhắc cờ HS_* viết hoa ngoài bang-co.json`,
    coLa.length === 0,
    coLa.length ? `cờ lạ: ${[...new Set(coLa)].join(', ')}` : ''
  );
}

// ── Chặng 1.2: Kiểm nội dung bắt buộc trong tài liệu hợp đồng & phiếu việc ──────────────────────
const hopDongMd = doc('docs/hop-dong/s1-dinh-danh-thuc-chung-b0.md');
const taiSanTaiSuDung = [
  'lib/ho-so/dinh-danh-san.js',
  'chuanDinhDanh',
  'tuDinhDanhSan',
  'lib/zh-specs.js',
  'extractZhSpecs',
  'lib/bieu-thue-zh.js',
  'tenZhOf',
  'tenZhChaOf',
  'lib/identify.js',
  'lib/image-facts.js',
  'lib/extract-specs.js',
  'lib/xac-minh-nguon.js',
];
kiem(
  'Chặng 1: hợp đồng khai báo đủ hàm thuần tuý chuanHoaB0 và 7 tài sản tái sử dụng',
  hopDongMd.includes('chuanHoaB0') && taiSanTaiSuDung.every((x) => hopDongMd.includes(x))
);

const namNguon = ['moTaKhach', 'dinhDanhSan', 'thongSoZh', 'duLieuHoaChat', 'tepAnhTemMay'];
const bayDauRa = [
  'tenBanChatVi',
  'trangThaiB0',
  'thuocTinhDaXacMinh',
  'mauThuan',
  'cauTruyVanCuaA',
  'thieuDuKienB0',
  'nguonChungCo',
];
const baTrangThai = ['DU_DINH_DANH', 'THIEU_DU_KIEN_B0', 'MAU_THUAN_TEN_VA_MODEL'];
kiem(
  'Chặng 1: hợp đồng ghi đủ 5 đầu vào, 7 đầu ra và 3 trạng thái B0',
  [...namNguon, ...bayDauRa, ...baTrangThai].every((x) => hopDongMd.includes(x))
);

const phieuViecMd = doc('docs/giao-viec/mui-s1-dinh-danh-b0.md');
kiem(
  'Chặng 1: phiếu việc đủ chuẩn ADR-0036, OZV-810, worktree add và nhắc danh-sach-test.txt',
  ['ADR-0036', 'OZV-810', 'git worktree add', 'scripts/danh-sach-test.txt', 'lib/tri-thuc/dinh-danh-b0.js']
    .every((x) => phieuViecMd.includes(x))
);

// ── Chặng 1.3: Đọc tệp mẫu, kiểm >= 6 ca, hsThamChieu trong tax.json, idCau trong luat-goc ────
const mauJson = docJson('docs/hop-dong/mau/s1-dinh-danh-b0.json');
const dsMau = mauJson.mau || [];
kiem('Chặng 1: mau/s1-dinh-danh-b0.json có ít nhất 6 ca mẫu', dsMau.length >= 6, `hiện có ${dsMau.length}`);
kiem(
  'Chặng 1: tên các ca mẫu không trùng lặp',
  new Set(dsMau.map((m) => m.ten)).size === dsMau.length
);

const tax = docJson('data/tax.json');

function napTapIdLuatGoc() {
  const ids = new Set();
  const thuMucGoc = path.join(GOC, 'data/luat-goc');
  const duyet = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        duyet(p);
      } else if (e.name.endsWith('.jsonl')) {
        const lines = fs.readFileSync(p, 'utf8').split('\n');
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const obj = JSON.parse(line);
            if (obj.id) ids.add(obj.id);
          } catch {
            // bỏ dòng không phải JSON hợp lệ
          }
        }
      }
    }
  };
  duyet(thuMucGoc);
  return ids;
}

const tapIdLuatGoc = napTapIdLuatGoc();
kiem('Chặng 1: nạp được danh mục idCau từ data/luat-goc/', tapIdLuatGoc.size > 10000);

const TRANG_THAI_HOP_LE = new Set(baTrangThai);
const hsThieu = [];
const idCauThieu = [];

for (const ca of dsMau) {
  kiem(
    `Chặng 1: ca ${ca.ten} có trangThaiB0 hợp lệ và khongChotMaHsTaiB0=true`,
    TRANG_THAI_HOP_LE.has(ca.kyVong?.trangThaiB0) && ca.khongChotMaHsTaiB0 === true
  );
  for (const hs of ca.hsThamChieu || []) {
    if (!/^\d{8}$/.test(hs) || !tax[hs]) hsThieu.push(`${ca.ten}:${hs}`);
  }
  for (const id of ca.idCau || []) {
    if (!tapIdLuatGoc.has(id)) idCauThieu.push(`${ca.ten}:${id}`);
  }
}

kiem(
  'Chặng 1: mọi mã HS 8 số trong hsThamChieu đều tồn tại trong data/tax.json',
  hsThieu.length === 0,
  hsThieu.join(', ')
);
kiem(
  'Chặng 1: mọi idCau trích trong JSON mẫu đều tồn tại trong data/luat-goc/',
  idCauThieu.length === 0,
  idCauThieu.join(', ')
);

const ca02 = dsMau.find((m) => m.ten === 's1-02');
kiem(
  'Chặng 1: ca s1-02 bắt buộc MAU_THUAN_TEN_VA_MODEL và cauTruyVanCuaA=null',
  ca02?.kyVong?.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL' &&
    Array.isArray(ca02?.kyVong?.mauThuan) &&
    ca02.kyVong.mauThuan.length >= 1 &&
    ca02.kyVong.cauTruyVanCuaA === null
);

const ca03 = dsMau.find((m) => m.ten === 's1-03');
kiem(
  'Chặng 1: ca s1-03 (thiếu công suất W) trả THIEU_DU_KIEN_B0 và có câu hỏi',
  ca03?.kyVong?.trangThaiB0 === 'THIEU_DU_KIEN_B0' &&
    Array.isArray(ca03?.kyVong?.thieuDuKienB0) &&
    ca03.kyVong.thieuDuKienB0.length >= 1 &&
    ca03.kyVong.cauTruyVanCuaA === null
);

const ca04 = dsMau.find((m) => m.ten === 's1-04');
kiem(
  'Chặng 1: ca s1-04 tách đúng cas và doTinhKhiet',
  ca04?.kyVong?.trangThaiB0 === 'DU_DINH_DANH' &&
    Boolean(ca04?.kyVong?.thuocTinhDaXacMinh?.cas) &&
    Boolean(ca04?.kyVong?.thuocTinhDaXacMinh?.doTinhKhiet)
);

// ── Chặng 1.4: Gọi thật chuanDinhDanh, extractZhSpecs, tenZhOf, tenZhChaOf bằng Node.js ────────
const { chuanDinhDanh } = require('../lib/ho-so/dinh-danh-san.js');
const { extractZhSpecs } = require('../lib/zh-specs.js');
const { tenZhOf, tenZhChaOf } = require('../lib/bieu-thue-zh.js');

const ca05 = dsMau.find((m) => m.ten === 's1-05');
const ddHopLe = chuanDinhDanh(ca05?.dauVao?.dinhDanhSan);
const ddSai = chuanDinhDanh({ frame: { chuong: '99' }, xacMinh: { muc: 'VERIFIED', nguon: [] } });
kiem(
  'Chặng 1: chuanDinhDanh chạy thật chấp nhận s1-05 và từ chối chương không hợp lệ',
  Boolean(ddHopLe && ddHopLe.frame?.chuong === '84' && ddHopLe.frame?.model === 'GA22') && ddSai === null
);

const ca01 = dsMau.find((m) => m.ten === 's1-01');
const zhCa01 = extractZhSpecs(ca01?.dauVao?.thongSoZh);
const keysCa01 = new Set(zhCa01.map((r) => r.key));
kiem(
  'Chặng 1: extractZhSpecs chạy thật trên s1-01 rút được material, voltage, pipeDiameter',
  keysCa01.has('material') && keysCa01.has('voltage') && keysCa01.has('pipeDiameter'),
  JSON.stringify([...keysCa01])
);

const zhCa02 = extractZhSpecs(ca02?.dauVao?.thongSoZh);
const keysCa02 = new Set(zhCa02.map((r) => r.key));
kiem(
  'Chặng 1: extractZhSpecs chạy thật trên s1-02 rút được brand và modelNumber (Zonye, AR2000)',
  keysCa02.has('brand') &&
    keysCa02.has('modelNumber') &&
    zhCa02.some((r) => r.key === 'modelNumber' && r.value === 'AR2000')
);

const tenZh848180 = tenZhOf('848180');
const tenZhCha848180 = tenZhChaOf('848180');
const tenZh850110 = tenZhOf('850110');
kiem(
  'Chặng 1: tenZhOf và tenZhChaOf chạy thật trả về tên biểu thuế tiếng Trung',
  Boolean(tenZh848180 && tenZhCha848180 && tenZh850110)
);

// ── Chặng 2: Tự bật khi dev đã tạo lib/tri-thuc/dinh-danh-b0.js ─────────────────────────────────
const TEP_THI_CONG = 'lib/tri-thuc/dinh-danh-b0.js';
if (co(TEP_THI_CONG)) {
  const mod = require('../lib/tri-thuc/dinh-danh-b0.js');
  const chuanHoaB0 = mod.chuanHoaB0 || mod.default;
  kiem('Chặng 2: lib/tri-thuc/dinh-danh-b0.js xuất hàm chuanHoaB0', typeof chuanHoaB0 === 'function');

  if (typeof chuanHoaB0 === 'function') {
    for (const ca of dsMau) {
      const kq = chuanHoaB0(ca.dauVao);
      const du7Truong = bayDauRa.every((k) => kq && Object.prototype.hasOwnProperty.call(kq, k));
      kiem(`Chặng 2 [${ca.ten}]: trả đủ 7 trường bắt buộc`, du7Truong);
      kiem(
        `Chặng 2 [${ca.ten}]: trangThaiB0 khớp ${ca.kyVong.trangThaiB0}`,
        kq?.trangThaiB0 === ca.kyVong.trangThaiB0,
        `nhận: ${kq?.trangThaiB0}`
      );
      kiem(
        `Chặng 2 [${ca.ten}]: không chọn/chốt mã HS tại B0`,
        !kq?.hsCode && !kq?.maHsChot && !kq?.ketLuan
      );

      if (ca.kyVong.trangThaiB0 === 'MAU_THUAN_TEN_VA_MODEL') {
        kiem(
          `Chặng 2 [${ca.ten}]: có mauThuan và cauTruyVanCuaA=null`,
          Array.isArray(kq?.mauThuan) && kq.mauThuan.length >= 1 && kq.cauTruyVanCuaA === null
        );
      } else if (ca.kyVong.trangThaiB0 === 'THIEU_DU_KIEN_B0') {
        kiem(
          `Chặng 2 [${ca.ten}]: có thieuDuKienB0 >= 1 câu hỏi và cauTruyVanCuaA=null`,
          Array.isArray(kq?.thieuDuKienB0) && kq.thieuDuKienB0.length >= 1 && kq.cauTruyVanCuaA === null
        );
      } else {
        kiem(
          `Chặng 2 [${ca.ten}]: DU_DINH_DANH có cauTruyVanCuaA khác rỗng và thieuDuKienB0 rỗng`,
          typeof kq?.cauTruyVanCuaA === 'string' &&
            kq.cauTruyVanCuaA.trim().length > 0 &&
            Array.isArray(kq?.thieuDuKienB0) &&
            kq.thieuDuKienB0.length === 0
        );
      }

      const khoaCanCo = Object.keys(ca.kyVong.thuocTinhDaXacMinh || {});
      const thieuKhoa = khoaCanCo.filter((k) => !kq?.thuocTinhDaXacMinh?.[k]);
      kiem(
        `Chặng 2 [${ca.ten}]: thuocTinhDaXacMinh có đủ khoá kỳ vọng`,
        thieuKhoa.length === 0,
        thieuKhoa.join(', ')
      );
    }
  }
}

xong();
