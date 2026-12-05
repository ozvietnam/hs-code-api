#!/usr/bin/env node
/**
 * H-2 (#2700): Bổ sung ranh giới loại trừ & phân biệt trong sổ tay 39.26 / 39.16 (3926 <-> 3916,
 * 3926 -> 5604) và mở rộng POST /api/so-tay-questions nhận tùy chọn `candidates` (bí danh `ungVien`, ≤ 5 mã).
 * KHÔNG chạm LLM, KHÔNG phụ thuộc cờ HS_SO_TAY.
 */
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
let failed = 0;
const assert = (name, ok, extra) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || extra === undefined ? '' : ` ${JSON.stringify(extra).slice(0, 300)}`}`);
  if (ok) passed += 1;
  else failed += 1;
};

const S = require('../lib/so-tay.js');
const { loadSoTay, soTayGates, nhomLienQuanSoTay } = require('../lib/so-tay-gates.js');
const D = require('../lib/do-thi/index.js');
const handler = require('../api/so-tay-questions.js');

delete process.env.HS_API_TOKEN;
delete process.env.HS_PUBLIC_READ;
delete process.env.HS_SO_TAY;

const call = async (body) => {
  const res = {
    _s: 0,
    _j: null,
    _h: {},
    getHeader(k) { return this._h[String(k).toLowerCase()]; },
    setHeader(k, v) { this._h[String(k).toLowerCase()] = v; },
    removeHeader(k) { delete this._h[String(k).toLowerCase()]; },
    status(c) { this._s = c; return this; },
    json(p) { this._j = p; return this; },
  };
  await handler({ method: 'POST', url: '/api/so-tay-questions', headers: {}, body }, res);
  return res;
};

// 1) Kiểm chứng sổ tay 3926 và 3916 đạt 100% nguyên văn
const s3926 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/so-tay/3926.json'), 'utf8'));
const s3916 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/so-tay/3916.json'), 'utf8'));
const v3926 = S.verifySoTay(s3926, '3926');
const v3916 = S.verifySoTay(s3916, '3916');
assert('H-2(1a) verifySoTay 3926 đạt 100% (81/81, 0 bị loại)', v3926.loai.length === 0 && v3926.dat === v3926.tong && s3926.kiemTra.tong === v3926.tong && s3926.kiemTra.dat === v3926.dat, { v3926, kiemTra: s3926.kiemTra });
assert('H-2(1b) verifySoTay 3916 đạt 100% (32/32, 0 bị loại)', v3916.loai.length === 0 && v3916.dat === v3916.tong && s3916.kiemTra.tong === v3916.tong && s3916.kiemTra.dat === v3916.dat, { v3916, kiemTra: s3916.kiemTra });

// 2) Ranh giới 3926 -> 3916, 3926 -> 5604 và chiều ngược 3916 -> 3926 kèm canCuLoaiTru & phanBiet
const st3926 = loadSoTay('3926');
const st3916 = loadSoTay('3916');
const lt3916 = (st3926?.loaiTru || []).find((x) => x.sangNhom === '3916');
const lt5604 = (st3926?.loaiTru || []).filter((x) => x.sangNhom === '5604');
const lt3926 = (st3916?.loaiTru || []).find((x) => x.sangNhom === '3926');
const pb3926 = (st3926?.phanBiet || []).find((x) => x.neuCo === '3916' && x.neuKhong === '3926');
const pb3916 = (st3916?.phanBiet || []).find((x) => x.neuCo === '3926' && x.neuKhong === '3916');
assert('H-2(2a) 3926 có loaiTru -> 3916 & 2 mục -> 5604 kèm canCuLoaiTru đạt checkItem',
  Boolean(lt3916?.canCuLoaiTru?.nguon === 'nhom3916.nhom' && lt5604.length === 2 && lt5604.every((x) => x.canCuLoaiTru?.nguon === 'nhom5604.nhom')) &&
    S.checkItem('loaiTru', lt3916, S.sourcesFor('3926'), '3926') === null &&
    lt5604.every((x) => S.checkItem('loaiTru', x, S.sourcesFor('3926'), '3926') === null));
assert('H-2(2b) 3916 có loaiTru -> 3926 và phanBiet 2 chiều 3916 <-> 3926 đạt checkItem',
  Boolean(lt3926?.canCuLoaiTru?.nguon === 'nhom3926.nhom' && pb3926 && pb3916) &&
    S.checkItem('loaiTru', lt3926, S.sourcesFor('3916'), '3916') === null &&
    S.checkItem('phanBiet', pb3926, S.sourcesFor('3926'), '3926') === null &&
    S.checkItem('phanBiet', pb3916, S.sourcesFor('3916'), '3916') === null);

// 3) Đồ thị C5/C6/C7 & nhomLienQuanSoTay
const rel3926 = nhomLienQuanSoTay('3926');
assert('H-2(3) đồ thị nối C5/C6/C7 cho 3926 <-> 3916 và 3926 <-> 5604',
  rel3926.includes('3916') && rel3926.includes('5604') &&
    D.canhTu('3926', 'C5', { toiDa: Infinity }).some((e) => e.toi === '3916') &&
    D.canhTu('3926', 'C5', { toiDa: Infinity }).some((e) => e.toi === '5604') &&
    D.canhTu('3916', 'C5', { toiDa: Infinity }).some((e) => e.toi === '3926') &&
    D.canhTu('3926', 'C7', { toiDa: Infinity }).some((e) => e.toi === '3916'),
  { rel3926 });

// 4) POST /api/so-tay-questions với ca thật OZ-2026-0560 + candidates
const ozText = 'Dây thun TPU – T4024 (12000 sợi/kg, nhựa TPU, dùng để cột sản phẩm trong sản xuất, điện tử)';
const rWithCands = await call({ hs: '39269099', productText: ozText, candidates: ['39269099', '39169090', '56041000'] });
const qs = rWithCands._j?.questions || [];
const keys = qs.map((q) => q.key);
assert('H-2(4a) OZ-2026-0560 + candidates sinh đủ câu ranh giới CONG (39.16 / 56.04 / ngưỡng > 1 mm)',
  rWithCands._s === 200 &&
    keys.includes('gate_PHAN_BIET_3916_3926') &&
    keys.includes('gate_SO_TAY_LOAI_TRU_3916') &&
    keys.includes('gate_SO_TAY_LOAI_TRU_5604') &&
    keys.includes('gate_NGUONG_3916_kich_thuoc_mat_cat_ngang'),
  keys);
assert('H-2(4b) câu ranh giới ưu tiên đứng đầu trước câu DONG_BIEU/TT39 và đều có nguon + trich + loai CONG',
  qs.slice(0, 4).every((q) => q.loai === 'CONG' && q.askStaff === true && q.nguon && q.trich),
  qs.slice(0, 4));
const qNguong = qs.find((q) => q.key === 'gate_NGUONG_3916_kich_thuoc_mat_cat_ngang');
assert('H-2(4c) câu ngưỡng 39.16 có 3 lựa chọn trên/không quá 1 mm + trích nhom3916.nhom',
  Boolean(qNguong && qNguong.nguon === 'nhom3916.nhom' && Array.isArray(qNguong.options) && qNguong.options.includes('Trên 1 mm') && qNguong.options.includes('Không quá 1 mm')),
  qNguong);

// 5) Bí danh ungVien & lọc đáp án đã có trong facts
const rAlias = await call({ hs: '39269099', productText: ozText, ungVien: ['39269099', '39169090', '56041000'] });
assert('H-2(5a) bí danh ungVien cho kết quả y hệt candidates', JSON.stringify(rAlias._j) === JSON.stringify(rWithCands._j));
const rAnswered = await call({
  hs: '39269099',
  productText: ozText,
  candidates: ['39269099', '39169090', '56041000'],
  facts: { gate_NGUONG_3916_kich_thuoc_mat_cat_ngang: 'Không quá 1 mm' },
});
assert('H-2(5b) facts đã trả lời câu ngưỡng → không hỏi lại', !(rAnswered._j?.questions || []).some((q) => q.key === 'gate_NGUONG_3916_kich_thuoc_mat_cat_ngang'));

// 6) Không truyền nhóm khác (candidates cùng nhóm hoặc bỏ trống) → tương thích ngược hoàn toàn
const rSameH4 = await call({ hs: '84811019', candidates: ['84811011', '84818099'] });
const rNoCands = await call({ hs: '84811019' });
assert('H-2(6) candidates cùng nhóm 8481 → payload y hệt không gửi candidates', JSON.stringify(rSameH4._j) === JSON.stringify(rNoCands._j));

// 7) Ca đối chứng âm (không hỏi oan): ốp lưng TPU không kéo 39.16/56.04; thanh nhựa đã ghi 15 mm không hỏi lại > 1 mm
const rOp = await call({ hs: '39269099', productText: 'Ốp lưng điện thoại bằng nhựa TPU dẻo trong suốt' });
assert('H-2(7a) đối chứng: ốp lưng TPU không sinh cổng 3916/5604', !(rOp._j?.questions || []).some((q) => /3916|5604/.test(q.key)), (rOp._j?.questions || []).map((q) => q.key));
const rThanh = await call({ hs: '39269099', productText: 'Thanh nhựa PVC đặc đường kính 15 mm dài 1m chưa gia công khác', candidates: ['39269099', '39169090'] });
assert('H-2(7b) đối chứng: mô tả đã nêu 15 mm → không hỏi lại gate_NGUONG_3916_kich_thuoc_mat_cat_ngang', !(rThanh._j?.questions || []).some((q) => q.key === 'gate_NGUONG_3916_kich_thuoc_mat_cat_ngang'), (rThanh._j?.questions || []).map((q) => q.key));
const gOp = soTayGates({ hs: '39269099', productText: 'Ốp lưng điện thoại bằng nhựa TPU dẻo trong suốt' });
assert('H-2(7c) soTayGates đối chứng: ốp lưng TPU có 0 thách thức sang 3916/5604', !(gOp.challenges || []).some((c) => c.target === '3916' || c.target === '5604'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
