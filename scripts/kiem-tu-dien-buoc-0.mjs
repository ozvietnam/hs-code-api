#!/usr/bin/env node
/**
 * scripts/kiem-tu-dien-buoc-0.mjs — Cổng máy tự động quét mọi mảnh từ điển Bước 0 (data/buoc-0/tu-dien/*.jsonl).
 *
 * Kiến trúc đàn ong 0 xung đột:
 *   - Đăng ký duy nhất 1 dòng trong scripts/danh-sach-test.txt.
 *   - Mọi chú ong sau này chỉ tạo 1 tệp data/buoc-0/tu-dien/<mien>.jsonl (ngoài VUNG_KHOA), không sửa lib/ hay danh-sach-test.txt.
 *   - Cổng kiểm cả cấu trúc lẫn đường dẫn sống qua 4 kênh tất định vào Cửa A (không LLM, không mạng).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOC = path.resolve(__dirname, '..');

const { timTriThuc } = require(path.join(GOC, 'lib/tri-thuc/cua-vao-cong.js'));
const { searchCandidates } = require(path.join(GOC, 'lib/search-utils.js'));
const { timCau } = require(path.join(GOC, 'lib/tri-thuc/chi-muc.js'));
const { tradeClassifyHints } = require(path.join(GOC, 'lib/trade-classify-hints.js'));
const { hieuHangBuoc0, datLaiBoNhoDemBuoc0, layTenEnNhom4BieuThue } = require(path.join(GOC, 'lib/tri-thuc/buoc-0-hieu-hang.js'));

const RE_CJK = /[\u3400-\u9fff\uf900-\ufaff]/;
const RE_ID = /^b0-[a-z0-9-]+-\d{3}$/;
const RE_NHOM = /^[A-Z0-9_]+$/;
const RE_HS4 = /^\d{4}$/;
const RE_NHOM_DU_LIEU_CAM = new RegExp(
  `(?:${['192', '168', ''].join('\\.')}|${['oz', 'export'].join('-')}|${['oz', 'gold'].join('-')})`,
  'i'
);
const TRUONG_CAM = ['maHs6So', 'maHs8So', 'thueSuat', 'chuGiaiLuat', 'trichNguyenVanLuat', 'cumLoaiTru'];
const TEP_MIEN_NEN = [
  'co-khi-van-bom-84.jsonl',
  'det-may-da-giay-50-64.jsonl',
  'dien-tu-plc-cam-bien-85-90.jsonl',
  'giay-go-gom-thuy-tinh-44-49-68-70.jsonl',
  'hoa-chat-28-38.jsonl',
  'kim-loai-dung-cu-72-83.jsonl',
  'nhua-cao-su-bao-bi-39-40.jsonl',
  'noi-that-den-do-choi-94-95.jsonl',
  'thuc-pham-nong-san-01-24.jsonl',
];
export const RE_TEP_BO_SUNG = /^(?:khach-that-lo-\d{2,3}|khai-that-lo-\d{3}|(?:lh|qt|nlm|studio)-(?:khach-|khai-)?lo-\d{2,3})\.jsonl$/;
const RE_CHU_HAN_DON = /[\u3400-\u9fff\uf900-\ufaff]/g;
const RE_VI_CO_DAU = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

export const CUM_GOC_CAM_LUAT_9 = new Set([
  '钢化玻璃',
  '玻璃瓶',
  '陶瓷砖',
  '瓷砖',
  '塑料瓶',
  '玻璃罐',
  '沙发',
  '保护膜',
  '人造革',
  '不锈钢',
  '铝合金',
  '碳钢',
  '塑料',
  '玻璃',
]);

export const CA_NGUOC_BAT_NHAM = [
  { id: 'nn01', input: '烧嘴 陶瓷砖生产线用', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
  { id: 'nn02', input: '汽车挡风玻璃划痕修复抛光膏', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
  { id: 'nn03', input: '手机镜头钢化玻璃保护膜', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
  { id: 'nn04', input: 'PU皮人造革沙发面料', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-002', 'b0-9495-006'] },
  { id: 'nn05', input: '墨西哥可口可乐玻璃瓶饮料', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
  {
    id: 'nn06',
    input: '肯德基十翅一桶优惠卷 代下单到店堂食打包自提',
    camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'],
    kyVongTran0: true,
    kyVongPhiHangHoa: true,
  },
  { id: 'nn07', input: 'Coca-Cola Mexico chai thủy tinh', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
  { id: 'nn08', input: 'kem đánh bóng xước kính chắn gió', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
  { id: 'nn09', input: 'vải giả da PU bọc sofa', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-002', 'b0-9495-006'] },
  { id: 'nn10', input: '手机钢化膜 5-7寸通用 SUPER GLASS ESD', camIds: ['b0-4470-039', 'b0-4470-042', 'b0-4470-044', 'b0-9495-006'] },
];

export function kiemTraLuat9Muc(obj, file) {
  if (!RE_TEP_BO_SUNG.test(file)) return;
  for (const cum of obj.cumGoc || []) {
    const khongKhoang = String(cum || '').normalize('NFC').replace(/\s+/g, '');
    assert.ok(
      !CUM_GOC_CAM_LUAT_9.has(khongKhoang),
      `${file}:${obj.id || '?'} vi phạm Luật 9: cụm gốc '${cum}' nằm trong danh sách chất liệu/nơi dùng/bao bì trần bị cấm`
    );
    if (RE_CJK.test(khongKhoang)) {
      const soChuHan = (khongKhoang.match(RE_CHU_HAN_DON) || []).length;
      assert.ok(
        soChuHan >= 3,
        `${file}:${obj.id || '?'} vi phạm Luật 9: cụm Hán '${cum}' chỉ có ${soChuHan} chữ Hán (bắt buộc >= 3 chữ Hán)`
      );
    }
  }
}

export function kiemTraLuat7810Muc(obj, file) {
  if (!RE_TEP_BO_SUNG.test(file)) return;
  let coZh = false;
  let coVi = false;
  let coEn = false;
  for (const cum of obj.cumGoc || []) {
    const s = String(cum || '').normalize('NFC').trim();
    if (!s) continue;
    if (RE_CJK.test(s)) {
      coZh = true;
      continue;
    }
    if (RE_VI_CO_DAU.test(s)) {
      coVi = true;
      continue;
    }
    if (/[A-Za-z]/.test(s)) {
      coEn = true;
      const tu = s.split(/\s+/).filter(Boolean);
      const soChuCai = (s.match(/[A-Za-z]/g) || []).length;
      assert.ok(
        tu.length >= 2 || soChuCai >= 6,
        `${file}:${obj.id || '?'} vi phạm Luật 8: cụm tiếng Anh '${cum}' phải có từ 2 từ trở lên hoặc ít nhất 6 chữ cái`
      );
    }
  }
  assert.ok(
    coZh && coVi && coEn,
    `${file}:${obj.id || '?'} vi phạm Luật 7: cumGoc phải có đủ 3 thứ tiếng (Trung=${coZh}, Việt=${coVi}, Anh=${coEn})`
  );
  for (const h4 of obj.nhom4DoiChieu || []) {
    const chuong = Number(String(h4).slice(0, 2));
    if (chuong >= 1 && chuong <= 97) {
      assert.ok(
        Boolean(layTenEnNhom4BieuThue(h4)),
        `${file}:${obj.id || '?'} vi phạm Luật 10: không tra được tenEn chuẩn biểu thuế cho nhóm ${h4}`
      );
    }
  }
}

// Luật 11: quần áo dệt kim (Chương 61) và không dệt kim (Chương 62) nằm ở hai chương. Mục nào chỉ nhận một phía thì mọi cụm của mục phải tự nói
// phía đó. Có cụm là tên chung ("女式短款半身裙", chân váy ngắn nữ) thì mục phải trỏ cả hai chương và không nói cách dệt. 62.12 nhận cả hai cách dệt.
const RE_NOI_KIM = /(?<!không )dệt kim|(?<!không dệt kim hoặc )móc|针织|纬编|经编|钩|毛衣|(?<!non-)\bknit|crochet/i;
const RE_NOI_THOI = /dệt thoi|không dệt|梭织|机织|无纺布|\bwoven|non-?(?:woven|knit)/i;
export function kiemTraLuat11Muc(obj, file) {
  const nhom = obj.nhom4DoiChieu || [];
  if (!/^6[12]/.test(nhom[0]) || nhom[0] === '6212') return;
  const chu = `${obj.tenBanChatVi} ${obj.cauTruyVanCuaA}`;
  const haiPhia = ['61', '62'].every((c) => nhom.some((h) => h.startsWith(c))) && RE_NOI_KIM.test(chu) === RE_NOI_THOI.test(chu);
  const re = nhom[0].startsWith('61') ? RE_NOI_KIM : RE_NOI_THOI;
  const chung = haiPhia ? [] : obj.cumGoc.filter((c) => !re.test(c));
  assert.equal(chung.length, 0, `${file}:${obj.id || '?'} vi phạm Luật 11: mục chỉ nhận một cách dệt nhưng cụm không nói cách dệt: ${chung.slice(0, 5).join(', ')}`);
}

export function kiemBoCaNguocBatNham() {
  datLaiBoNhoDemBuoc0();
  for (const ca of CA_NGUOC_BAT_NHAM) {
    const b0 = hieuHangBuoc0(ca.input);
    const khopId = b0.khopTuDienBuoc0?.id || null;
    assert.ok(
      !khopId || !ca.camIds.includes(khopId),
      `CA_NGUOC_BAT_NHAM [${ca.id}] "${ca.input}" bị bắt nhầm vào ${khopId}`
    );
    if (ca.kyVongTran0) {
      assert.equal(b0.tranBacChoPhep, 0, `CA_NGUOC_BAT_NHAM [${ca.id}] phải trả tran === 0`);
      assert.equal(b0.choPhepTimUngVien, false, `CA_NGUOC_BAT_NHAM [${ca.id}] phải khóa choPhepTimUngVien`);
      assert.equal(b0.cauTruyVanCuaA, null, `CA_NGUOC_BAT_NHAM [${ca.id}] phải trả cauTruyVanCuaA === null`);
      assert.ok(Array.isArray(b0.cauHoiMoCua4So) && b0.cauHoiMoCua4So.length >= 1, `CA_NGUOC_BAT_NHAM [${ca.id}] thiếu cauHoiMoCua4So`);
    }
    if (ca.kyVongPhiHangHoa) {
      assert.equal(b0.laPhiHangHoa, true, `CA_NGUOC_BAT_NHAM [${ca.id}] phải gắn cờ laPhiHangHoa === true`);
    }
  }
}

function layTapNhom4TrongTax() {
  const tax = JSON.parse(fs.readFileSync(path.join(GOC, 'data/tax.json'), 'utf8'));
  const nhom4 = new Set();
  for (const hs of Object.keys(tax)) {
    if (hs.length >= 4) nhom4.add(hs.slice(0, 4));
  }
  return nhom4;
}

async function layNhom4CuaATatDinh(cauTruyVanCuaA) {
  const nhomThay = new Set();

  const cuaA = await timTriThuc(cauTruyVanCuaA, { gioiHan: 8 });
  for (const e of cuaA.thucThe || []) {
    const m = String(e.id || '').match(/^(?:bieu|chuong):(\d{4})/);
    if (m) nhomThay.add(m[1]);
    if (e.chot?.ma && /^\d{4}/.test(e.chot.ma)) nhomThay.add(e.chot.ma.slice(0, 4));
  }

  for (const c of searchCandidates(cauTruyVanCuaA, 25) || []) {
    if (c.hsCode && /^\d{4}/.test(c.hsCode)) nhomThay.add(c.hsCode.slice(0, 4));
  }

  for (const c of timCau(cauTruyVanCuaA, { cumCon: true, gioiHan: 25 }) || []) {
    const m = String(c.nut || c.id || '').match(/^bieu:(\d{4})/);
    if (m) nhomThay.add(m[1]);
  }

  const trade = tradeClassifyHints(cauTruyVanCuaA);
  for (const m of trade?.matches || []) {
    for (const cand of m.candidates || []) {
      if (cand.hsCode && /^\d{4}/.test(cand.hsCode)) nhomThay.add(cand.hsCode.slice(0, 4));
    }
  }

  return nhomThay;
}

async function main() {
  const nhieuPath = path.join(GOC, 'data/buoc-0/nhieu-tmdt-zh.json');
  assert.ok(fs.existsSync(nhieuPath), 'Thiếu data/buoc-0/nhieu-tmdt-zh.json');
  const nhieuText = fs.readFileSync(nhieuPath, 'utf8');
  assert.ok(!nhieuText.includes('\x25'), 'nhieu-tmdt-zh.json không được chứa ký tự phần trăm');
  const nhieu = JSON.parse(nhieuText);
  assert.ok(Array.isArray(nhieu.cumNhieu) && nhieu.cumNhieu.length >= 20, 'cumNhieu phải có ít nhất 20 cụm');

  const dirTuDien = path.join(GOC, 'data/buoc-0/tu-dien');
  if (!fs.existsSync(dirTuDien)) {
    console.log('PASS kiem-tu-dien-buoc-0: chưa có mảnh .jsonl nào trong data/buoc-0/tu-dien/');
    return;
  }

  const files = fs.readdirSync(dirTuDien).filter((f) => f.endsWith('.jsonl')).sort();
  if (files.length === 0) {
    console.log('PASS kiem-tu-dien-buoc-0: chưa có mảnh .jsonl nào trong data/buoc-0/tu-dien/');
    return;
  }

  for (const tepBatBuoc of TEP_MIEN_NEN) {
    assert.ok(files.includes(tepBatBuoc), `Thiếu tệp miền nền bắt buộc: ${tepBatBuoc}`);
  }
  for (const file of files) {
    assert.ok(
      TEP_MIEN_NEN.includes(file) || RE_TEP_BO_SUNG.test(file),
      `${file}: tên tệp không hợp lệ (chỉ nhận 9 miền nền hoặc tệp lô hợp lệ: khach-that-lo-NN, khai-that-lo-NNN, lh-/qt-/nlm-/studio-lo-NNN)`
    );
  }

  const taxNhom4 = layTapNhom4TrongTax();
  const seenIds = new Set();
  const seenCumGoc = new Map();
  let tongMuc = 0;

  for (const file of files) {
    const mienKyVong = file.replace(/\.jsonl$/, '');
    const fullPath = path.join(dirTuDien, file);
    const raw = fs.readFileSync(fullPath, 'utf8');
    assert.ok(!raw.includes('\x25'), `${file}: cấm chứa ký tự phần trăm`);
    assert.ok(!RE_NHOM_DU_LIEU_CAM.test(raw), `${file}: chứa chuỗi riêng tư/nội bộ bị cấm`);

    const lines = raw.split('\n').map((x) => x.trim()).filter(Boolean);
    assert.ok(lines.length > 0, `${file}: tệp không được rỗng`);

    for (let idx = 0; idx < lines.length; idx++) {
      const dong = lines[idx];
      let obj;
      try {
        obj = JSON.parse(dong);
      } catch (e) {
        assert.fail(`${file}:${idx + 1} lỗi JSON: ${e.message}`);
      }

      for (const cam of TRUONG_CAM) {
        assert.ok(!(cam in obj), `${file}:${obj.id || idx + 1} cấm chứa trường '${cam}' (bóc tách biểu thuế, hoặc danh sách cụm phải tránh)`);
      }

      const chuoiKiemHs = JSON.stringify({ ...obj, id: undefined });
      assert.ok(
        !/(?<!\d)(?:\d{6}|\d{8})(?!\d)/.test(chuoiKiemHs)
          && !/(?<!\d)\d{4}\.\d{2}(?:\.\d{2})?(?!\d)/.test(chuoiKiemHs),
        `${file}:${obj.id || idx + 1} cấm chứa mã HS 6 hoặc 8 số`
      );

      assert.match(String(obj.id || ''), RE_ID, `${file}:${idx + 1} sai định dạng id`);
      assert.ok(!seenIds.has(obj.id), `${file}:${idx + 1} trùng id '${obj.id}'`);
      seenIds.add(obj.id);

      assert.equal(obj.mien, mienKyVong, `${obj.id}: trường mien '${obj.mien}' phải khớp tên tệp '${mienKyVong}'`);
      assert.ok(Array.isArray(obj.cumGoc) && obj.cumGoc.length >= 1, `${obj.id}: cumGoc phải là mảng >= 1 phần tử`);
      kiemTraLuat9Muc(obj, file);
      kiemTraLuat7810Muc(obj, file);
      kiemTraLuat11Muc(obj, file);

      for (const cum of obj.cumGoc) {
        assert.equal(typeof cum, 'string');
        assert.ok(cum.trim().length >= 2, `${obj.id}: cumGoc quá ngắn`);
        const norm = cum.normalize('NFC').replace(/\s+/g, '').toLowerCase();
        if (seenCumGoc.has(norm)) {
          const cu = seenCumGoc.get(norm);
          assert.equal(
            cu.cauTruyVanCuaA,
            obj.cauTruyVanCuaA,
            `${obj.id}: cụm '${cum}' trùng với ${cu.id} nhưng khác cauTruyVanCuaA (${cu.cauTruyVanCuaA} vs ${obj.cauTruyVanCuaA})`
          );
        } else {
          seenCumGoc.set(norm, { id: obj.id, cauTruyVanCuaA: obj.cauTruyVanCuaA });
        }
      }

      assert.equal(typeof obj.tenBanChatVi, 'string');
      assert.ok(obj.tenBanChatVi.trim().length >= 3, `${obj.id}: tenBanChatVi quá ngắn`);
      assert.ok(!RE_CJK.test(obj.tenBanChatVi), `${obj.id}: tenBanChatVi còn sót chữ Hán '${obj.tenBanChatVi}'`);

      assert.equal(typeof obj.cauTruyVanCuaA, 'string');
      assert.ok(obj.cauTruyVanCuaA.trim().length >= 3, `${obj.id}: cauTruyVanCuaA quá ngắn`);
      assert.ok(!RE_CJK.test(obj.cauTruyVanCuaA), `${obj.id}: cauTruyVanCuaA còn sót chữ Hán`);

      assert.match(String(obj.nhomChucNang || ''), RE_NHOM, `${obj.id}: nhomChucNang không hợp lệ`);
      assert.ok(obj.goiY4Net && typeof obj.goiY4Net === 'object', `${obj.id}: thiếu goiY4Net`);
      assert.ok(String(obj.goiY4Net.congDung || '').trim().length >= 4, `${obj.id}: thiếu goiY4Net.congDung`);
      assert.ok(String(obj.goiY4Net.cachLamViec || '').trim().length >= 4, `${obj.id}: thiếu goiY4Net.cachLamViec`);

      assert.ok(
        Array.isArray(obj.nhom4DoiChieu) && obj.nhom4DoiChieu.length >= 1 && obj.nhom4DoiChieu.length <= 4,
        `${obj.id}: nhom4DoiChieu phải có 1-4 nhóm 4 số`
      );
      for (const h4 of obj.nhom4DoiChieu) {
        assert.match(String(h4), RE_HS4, `${obj.id}: nhom4DoiChieu '${h4}' không phải 4 chữ số`);
        assert.ok(taxNhom4.has(h4), `${obj.id}: nhóm '${h4}' không có trong data/tax.json`);
      }

      // Kiểm chứng đường dẫn thật vào Cửa A tất định
      const thay = await layNhom4CuaATatDinh(obj.cauTruyVanCuaA);
      const khop = obj.nhom4DoiChieu.some((h4) => thay.has(h4));
      assert.ok(
        khop,
        `${obj.id} (${file}): cauTruyVanCuaA="${obj.cauTruyVanCuaA}" không chạm nhóm đối chiếu [${obj.nhom4DoiChieu.join(',')}]. ` +
          `Thực tế 4 kênh tìm thấy: [${[...thay].slice(0, 10).join(',')}]`
      );

      tongMuc += 1;
    }
  }

  kiemBoCaNguocBatNham();
  const mucThu = { tenBanChatVi: 'Chân váy nữ', cauTruyVanCuaA: 'chân váy', cumGoc: ['女式短款半身裙', '女士针织半身裙'] };
  assert.throws(() => kiemTraLuat11Muc({ ...mucThu, nhom4DoiChieu: ['6104'] }, 'thu'), /Luật 11.*: 女式短款半身裙(\n|$)/);
  assert.throws(() => kiemTraLuat11Muc({ ...mucThu, cauTruyVanCuaA: 'chân váy dệt kim', nhom4DoiChieu: ['6104', '6204'] }, 'thu'), /Luật 11/);
  kiemTraLuat11Muc({ ...mucThu, nhom4DoiChieu: ['6104', '6204'] }, 'thu');
  kiemTraLuat11Muc({ ...mucThu, cumGoc: ['毛衣', '钩针开衫', 'crochet cardigan', 'áo len móc tay'], nhom4DoiChieu: ['6110'] }, 'thu');
  kiemTraLuat11Muc({ ...mucThu, cumGoc: ['non-knitted shirt', '一次性无纺布手术衣', 'áo choàng vải không dệt'], nhom4DoiChieu: ['6210'] }, 'thu');

  console.log(`PASS kiem-tu-dien-buoc-0: ${files.length} mảnh (${tongMuc} mục hợp lệ 100 phần trăm, thông Cửa A tất định) + Luật 7/8/9/10/11 + ${CA_NGUOC_BAT_NHAM.length} ca ngược bắt nhầm`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('FAIL kiem-tu-dien-buoc-0:', err.message);
    process.exit(1);
  });
}
