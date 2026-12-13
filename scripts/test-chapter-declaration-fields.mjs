#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * GET /api/chapter-declaration-fields (resource chapter_declaration_fields của /api/dataset):
 * khuôn khai CHUNG theo chương 2 số — dữ liệu tĩnh, công khai (vá sống: data đã có, chỉ thiếu cửa).
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

let passed = 0; let failed = 0;
const assert = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(extra).slice(0, 300)}`}`); if (ok) passed += 1; else failed += 1; };

delete process.env.HS_API_TOKEN; // công khai: không token vẫn đọc được
const handler = require('../api/dataset.js');
const call = async (query) => {
  const res = { _s: 0, _j: null, _h: {}, getHeader(k) { return this._h[k]; }, setHeader(k, v) { this._h[k] = v; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
  await handler({ method: 'GET', url: '/api/chapter-declaration-fields', query: { resource: 'chapter_declaration_fields', ...query }, headers: {} }, res);
  return res;
};

// Chương có khuôn (84 = máy móc) — công khai, trả data.
let r = await call({ chapter: '84' });
assert('chương 84: 200 công khai, source=chapter, có trường', r._s === 200 && r._j.chapter === '84' && r._j.source === 'chapter' && Array.isArray(r._j.fields) && r._j.fields.length > 0, r._j);
const thamChieu178 = (() => { try { return require('../lib/legal-basis.js').citeChiTieu('1.78.1').tham_chieu; } catch { return null; } })();
assert('chương 84: có legalRefs + version; căn cứ đầu đúng bằng citeChiTieu(1.78.1).tham_chieu', Array.isArray(r._j.legalRefs) && r._j.legalRefs[0] === thamChieu178 && !r._j.legalRefs.some((x) => /^chiTieu:/.test(x)) && typeof r._j.version === 'string', { legalRefs: r._j.legalRefs, version: r._j.version });
assert('chương 84: trường đồng shape declaration-fields (key + questionVi + required)', r._j.fields.every((f) => f.key && f.questionVi && typeof f.required === 'boolean'));

// Nhận ?hs= (lấy 2 số đầu làm chương).
r = await call({ hs: '85171300' });
assert('?hs=85171300 → chương 85', r._s === 200 && r._j.chapter === '85' && r._j.fields.length > 0, r._j);

// Chương không có khuôn → 404 (không 500).
assert('chương 99 (không có khuôn) → 404', (await call({ chapter: '99' }))._s === 404);

// Thiếu/sai tham số → 400.
assert('chương 1 chữ số → 400', (await call({ chapter: '8' }))._s === 400);
assert('không chapter/hs → 400', (await call({}))._s === 400);

// Đợt 0A / H5: trường upperMaterial = MŨ giày (phần trên), không phải MŨI giày (toe cap — tiêu chí dòng 6402.99.10/20).
r = await call({ chapter: '64' });
const upper = (r._j.fields || []).find((f) => f.key === 'upperMaterial');
assert('chương 64: nhãn upperMaterial là "mũ giày (phần trên)", không "mũi"', Boolean(upper) && /mũ giày/.test(upper.labelVi) && !/mũi/.test(upper.labelVi), upper);
{
  // patterns của khuôn này còn được declaration-validator dùng để coi trường là "đã khai".
  const { collectChapterFieldRequirements } = require('../lib/declaration-validator');
  const thieu = (s) => collectChapterFieldRequirements({ productName: s, chapterSpecific: {} }, '64029990', { customerDescription: s }).missing.map((m) => m.key);
  assert('validator: "mũi giày gắn bảo vệ" KHÔNG thay cho chất liệu mũ giày', thieu('Giày có mũi giày gắn bảo vệ, đế cao su').includes('upperMaterial'));
  assert('validator: "quai bằng nhựa giả da PU, đế ngoài bằng nhựa" → đủ mũ + đế', !thieu('Dép, quai bằng nhựa giả da PU, đế ngoài bằng nhựa, mũi không gắn bảo vệ').some((k) => k === 'upperMaterial' || k === 'soleMaterial'));
}

// #2962 nhánh (c): khử trùng required và recommended trong applyHsOverride, chặn trừ điểm kép (-8 và -3).
{
  const fs = require('node:fs');
  const path = require('node:path');
  const { applyHsOverride, getDeclarationFieldSpec } = require('../lib/compliance-data');
  const { validateDeclaration, normalizeDeclaration, TINH_TRANG_ALLOWED } = require('../lib/declaration-validator');

  // 1) Quét toàn bộ 11.871 mã HS 8 số trong data/tax.json: 0 mã trùng required ∩ recommended hoặc lặp khóa nội bộ.
  const taxRaw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/tax.json'), 'utf8'));
  const allCodes = Array.isArray(taxRaw) ? taxRaw.map((x) => x.hs) : Object.keys(taxRaw);
  const trungGiao = [];
  const trungNoiBo = [];
  for (const hs of allCodes) {
    const spec = getDeclarationFieldSpec(hs);
    if (!spec) continue;
    const req = spec.required.map((f) => f.key);
    const rec = spec.recommended.map((f) => f.key);
    const giao = req.filter((k) => rec.includes(k));
    if (giao.length) trungGiao.push({ hs, giao });
    if (new Set(req).size !== req.length || new Set(rec).size !== rec.length) trungNoiBo.push({ hs, req, rec });
  }
  assert(`toàn bộ ${allCodes.length} mã HS: 0 mã trùng giữa required và recommended`, allCodes.length === 11871 && trungGiao.length === 0, trungGiao.slice(0, 5));
  assert('toàn bộ biểu thuế: 0 mã lặp khóa nội bộ trong required hoặc recommended', trungNoiBo.length === 0, trungNoiBo.slice(0, 5));

  // 2) Kiểm chứng cụ thể 4 mã đại diện trước đây bị override nâng khóa từ recommended lên required.
  const kiemChiRequired = (hs, key) => {
    const spec = getDeclarationFieldSpec(hs);
    const req = spec.required.map((f) => f.key);
    const rec = spec.recommended.map((f) => f.key);
    return { ok: req.includes(key) && !rec.includes(key), req, rec };
  };
  for (const [hs, key] of [
    ['39201090', 'thickness'],
    ['63079090', 'dimensions'],
    ['73181510', 'modelNumber'],
    ['84135090', 'modelNumber'],
  ]) {
    const kq = kiemChiRequired(hs, key);
    assert(`override ${hs}: ${key} chỉ ở required, không lặp ở recommended`, kq.ok, kq);
  }
  const spec8413 = getDeclarationFieldSpec('84135090');
  assert('override 84135090: giữ nguyên headPressure ở recommended', spec8413.recommended.map((f) => f.key).includes('headPressure'), spec8413.recommended.map((f) => f.key));

  // 3) Đo thực tế validateDeclaration trên 39201090 (thiếu thickness) và 73181510 (thiếu modelNumber):
  //    chỉ trừ -8 một lần ở missingRequired (điểm 92, tăng +3 so với 89 khi bị trừ kép -8 và -3).
  const d3920 = normalizeDeclaration({
    tenHang: 'Tấm màng nhựa PE dạng cuộn khổ 120cm x 500cm',
    tinhTrang: TINH_TRANG_ALLOWED[0],
    xuatXu: 'CN',
    donViTinh: 'kg',
    thanhPhanCauTao: 'Nhựa polyethylene PE',
    thongSoKyThuat: ['120cm x 500cm'],
    chapterSpecific: { polymerType: 'PE', form: 'dạng cuộn', dimensions: '120cm x 500cm' },
  });
  const v3920 = validateDeclaration(d3920, '39201090');
  assert(
    'validateDeclaration 39201090 thiếu thickness: chỉ báo ở missingRequired, điểm 92 (+3, không trừ kép)',
    v3920.missingRequired.includes('chapterSpecific.thickness')
      && !v3920.missingRecommended.includes('chapterSpecific.thickness')
      && v3920.diemTru.some((x) => x.ma === 'MISSING_THICKNESS' && x.diem === 8)
      && !v3920.diemTru.some((x) => x.ma === 'RECOMMENDED_THICKNESS')
      && v3920.score === 92,
    { score: v3920.score, missingRequired: v3920.missingRequired, missingRecommended: v3920.missingRecommended, diemTru: v3920.diemTru }
  );

  const d7318 = normalizeDeclaration({
    tenHang: 'Bu lông đầu lục giác thép inox 304 cỡ 8mm x 30mm',
    tinhTrang: TINH_TRANG_ALLOWED[0],
    xuatXu: 'CN',
    donViTinh: 'kg',
    thanhPhanCauTao: 'Thép inox 304',
    congDung: 'Lắp ráp khung máy',
    thongSoKyThuat: ['8mm x 30mm'],
    chapterSpecific: { steelGrade: 'inox 304', form: 'bu lông ren', dimensions: '8mm x 30mm', application: 'lắp ráp khung máy' },
  });
  const v7318 = validateDeclaration(d7318, '73181510');
  assert(
    'validateDeclaration 73181510 thiếu modelNumber: chỉ báo ở missingRequired, điểm 92 (+3, không trừ kép)',
    v7318.missingRequired.includes('chapterSpecific.modelNumber')
      && !v7318.missingRecommended.includes('chapterSpecific.modelNumber')
      && v7318.diemTru.some((x) => x.ma === 'MISSING_MODELNUMBER' && x.diem === 8)
      && !v7318.diemTru.some((x) => x.ma === 'RECOMMENDED_MODELNUMBER')
      && v7318.score === 92,
    { score: v7318.score, missingRequired: v7318.missingRequired, missingRecommended: v7318.missingRecommended, diemTru: v7318.diemTru }
  );

  // 4) Unit test trực tiếp applyHsOverride cho nhánh addRequired, addRecommended và replace.
  const uAddReq = applyHsOverride(['polymerType'], ['thickness', 'dimensions'], { addRequired: ['thickness', 'polymerType'] });
  assert(
    'applyHsOverride addRequired: gỡ khóa khỏi recommended và không lặp trong required',
    JSON.stringify(uAddReq.required) === JSON.stringify(['polymerType', 'thickness'])
      && JSON.stringify(uAddReq.recommended) === JSON.stringify(['dimensions']),
    uAddReq
  );

  const uAddRec = applyHsOverride(['voltage', 'power'], ['dimensions'], { addRecommended: ['voltage', 'dimensions', 'weight'] });
  assert(
    'applyHsOverride addRecommended: không thêm trùng khóa đã có ở required hay recommended',
    JSON.stringify(uAddRec.required) === JSON.stringify(['voltage', 'power'])
      && JSON.stringify(uAddRec.recommended) === JSON.stringify(['dimensions', 'weight']),
    uAddRec
  );

  const uReplace = applyHsOverride(['oldReq'], ['oldRec'], {
    replace: true,
    required: ['power', 'voltage', 'power'],
    recommended: ['voltage', 'weight', 'weight', 'power'],
  });
  assert(
    'applyHsOverride replace: lọc trùng nội bộ và loại khỏi recommended mọi khóa đã có ở required',
    JSON.stringify(uReplace.required) === JSON.stringify(['power', 'voltage'])
      && JSON.stringify(uReplace.recommended) === JSON.stringify(['weight']),
    uReplace
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
