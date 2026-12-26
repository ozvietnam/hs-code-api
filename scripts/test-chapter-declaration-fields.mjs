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

// #2956 Mục 4c: khuôn khai báo ECUS Chương 96 (tạp phẩm) và nhận diện vật liệu/công dụng tạp phẩm.
{
  const { validateDeclaration, normalizeDeclaration, TINH_TRANG_ALLOWED } = require('../lib/declaration-validator');
  const { phatHienTruong } = require('../lib/truong-dac-thu');

  // 1) GET /api/chapter-declaration-fields?chapter=96 và ?hs=96162000
  const kiemKhuon96 = (res, nhan) => {
    const f = res._j?.fields || [];
    const byKey = Object.fromEntries(f.map((x) => [x.key, x]));
    assert(
      `${nhan}: 200, source=chapter, đủ material/application (required) và dimensions (recommended)`,
      res._s === 200
        && res._j?.chapter === '96'
        && res._j?.source === 'chapter'
        && byKey.material?.required === true
        && byKey.application?.required === true
        && byKey.dimensions?.required === false
        && res._j?.legalRefs?.[0] === thamChieu178,
      res._j
    );
  };
  kiemKhuon96(await call({ chapter: '96' }), 'chương 96');
  kiemKhuon96(await call({ hs: '96162000' }), '?hs=96162000');

  // 2) Ca thật #2956 (96162000) dạng trường cấu trúc: không còn NO_CHAPTER_CHECKLIST, điểm 100 (EXCELLENT, +15 so với 85 GOOD).
  const d2956CauTruc = normalizeDeclaration({
    tenHang: 'Bông mút trang điểm vô cực',
    thanhPhanCauTao: 'PU ưa nước, không chứa latex',
    congDung: 'xoa mỹ phẩm',
    thongSoKyThuat: ['80x50x50mm'],
    nhanHieu: 'VELTRA',
    nhaSanXuat: 'Cong ty Mau ABC',
    xuatXu: 'CN',
    tinhTrang: TINH_TRANG_ALLOWED[0],
    donViTinh: 'cái',
  });
  const v2956CauTruc = validateDeclaration(d2956CauTruc, '96162000');
  assert(
    '#2956 (96162000) dạng cấu trúc: hết NO_CHAPTER_CHECKLIST, điểm 100 EXCELLENT, present đủ material+application, missing rỗng',
    !v2956CauTruc.warnings.some((w) => w.code === 'NO_CHAPTER_CHECKLIST')
      && v2956CauTruc.score === 100
      && v2956CauTruc.level === 'EXCELLENT'
      && v2956CauTruc.passesCustomsAudit === true
      && v2956CauTruc.chapterFields?.present.includes('material')
      && v2956CauTruc.chapterFields?.present.includes('application')
      && v2956CauTruc.chapterFields?.missing.length === 0,
    { score: v2956CauTruc.score, level: v2956CauTruc.level, warnings: v2956CauTruc.warnings.map((w) => w.code), chapterFields: v2956CauTruc.chapterFields }
  );

  // 3) Ca thật #2956 (96162000) dạng gộp vào tenHang (không tách thanhPhanCauTao/congDung).
  const d2956Gop = normalizeDeclaration({
    tenHang: 'Mút trang điểm PU ưa nước, KT 80x50x50mm, dùng xoa mỹ phẩm',
    xuatXu: 'CN',
    tinhTrang: TINH_TRANG_ALLOWED[0],
    donViTinh: 'cái',
  });
  const detMat = phatHienTruong({ key: 'material' }, d2956Gop);
  const detApp = phatHienTruong({ key: 'application' }, d2956Gop);
  const detDim = phatHienTruong({ key: 'dimensions' }, d2956Gop);
  const v2956Gop = validateDeclaration(d2956Gop, '96162000');
  assert(
    '#2956 (96162000) dạng gộp tenHang: phatHienTruong bắt đúng material (mút/pu), application (dùng xoa mỹ phẩm), dimensions (80x50x50mm)',
    detMat.co && /^(?:mút|pu)$/i.test(detMat.giaTri || '')
      && detApp.co && detApp.giaTri === 'dùng xoa mỹ phẩm'
      && detDim.co && /80\s*x\s*50/i.test(detDim.giaTri || ''),
    { detMat, detApp, detDim }
  );
  assert(
    '#2956 (96162000) dạng gộp tenHang: validateDeclaration đạt điểm 100 EXCELLENT, passesCustomsAudit=true',
    v2956Gop.score === 100
      && v2956Gop.level === 'EXCELLENT'
      && v2956Gop.passesCustomsAudit === true
      && !v2956Gop.warnings.some((w) => w.code === 'NO_CHAPTER_CHECKLIST'),
    { score: v2956Gop.score, level: v2956Gop.level, diemTru: v2956Gop.diemTru, warnings: v2956Gop.warnings.map((w) => w.code) }
  );

  // Mở rộng vật liệu và công dụng tạp phẩm + phản chứng dương tính giả (pu li, bu lông, lông mi, xương sống, đầu mút, vàng ngà, bỏ dấu).
  for (const [mau, kyVong] of [
    ['Mút trang điểm ưa nước', true],
    ['Tấm xốp chống sốc', true],
    ['Đệm bọt polyurethane', true],
    ['Bàn chải lông lợn', true],
    ['Cọ trang điểm lông thỏ', true],
    ['Cọ trang điểm lông tự nhiên, dùng tán phấn', true],
    ['Áo lông vũ', true],
    ['Nến sáp ong thơm', true],
    ['Lược bằng ngà voi', true],
    ['Đồ trang trí chạm khắc bằng ngà', true],
    ['Lược xương chạm khắc', true],
    ['Lược sừng trâu tự nhiên', true],
    ['Cúc áo vỏ trai đánh bóng', true],
    ['Khối pu li dẫn động máy bơm', false],
    ['Bu lông lục giác M8x20mm', false],
    ['Bu  lông đầu tròn M8', false],
    ['Lược chải lông mi', false],
    ['Máy triệt lông cầm tay', false],
    ['Dao cạo lông chân', false],
    ['Khung xương trần thạch cao', false],
    ['Ghế văn phòng nâng đỡ xương sống', false],
    ['Đầu mút dây cáp điện', false],
    ['Giác mút chân không', false],
    ['Vỏ hộp vàng ngà', false],
    ['Hộp trang điểm màu trắng ngà', false],
  ]) {
    const kq = phatHienTruong({ key: 'material' }, { tenHang: mau });
    assert(`#2956 material "${mau}" → ${kyVong}`, kq.co === kyVong, kq);
  }
  for (const [mau, kyVong] of [
    ['Cọ trang điểm lông tự nhiên, dùng tán phấn', true],
    ['Cọ trang điểm dùng chấm phấn nền', true],
    ['Bàn chải dùng chải tóc khô', true],
    ['Bút dùng viết bảng trắng', true],
    ['Bình chân không dùng giữ nhiệt nước uống', true],
    ['Bàn chải dùng vệ sinh răng miệng', true],
    ['Bông mút dùng xoa', false],
    ['Bút bi dùng viết', false],
    ['Bộ thẻ đã được in nội dung về giáo dục', false],
    ['Hàng tiêu dùng Việt Nam đóng gói', false],
    ['Vật liệu xây dựng cát đá', false],
    ['Van dừng chậm 5 giây', false],
    ['Hộp đựng chai nước 500ml', false],
  ]) {
    const kq = phatHienTruong({ key: 'application' }, { tenHang: mau });
    assert(`#2956 application "${mau}" → ${kyVong}`, kq.co === kyVong, kq);
  }

  // 4) Ca âm Chương 96 thiếu cả vật liệu và công dụng.
  const dAm96 = normalizeDeclaration({
    tenHang: 'Bộ dụng cụ mã 9616, KT 80x50x50mm',
    xuatXu: 'CN',
    tinhTrang: TINH_TRANG_ALLOWED[0],
    donViTinh: 'cái',
  });
  const vAm96 = validateDeclaration(dAm96, '96162000');
  assert(
    '#2956 ca âm 96162000 thiếu vật liệu và công dụng: missingRequired đủ 2 trường, trừ -8 mỗi trường, passesCustomsAudit=false',
    vAm96.missingRequired.includes('chapterSpecific.material')
      && vAm96.missingRequired.includes('chapterSpecific.application')
      && vAm96.diemTru.some((x) => x.ma === 'MISSING_MATERIAL' && x.diem === 8)
      && vAm96.diemTru.some((x) => x.ma === 'MISSING_APPLICATION' && x.diem === 8)
      && vAm96.passesCustomsAudit === false,
    { score: vAm96.score, missingRequired: vAm96.missingRequired, diemTru: vAm96.diemTru, passesCustomsAudit: vAm96.passesCustomsAudit }
  );

  const dAm96Sach = normalizeDeclaration({
    tenHang: 'Tạp phẩm đóng gói mã 9616, KT 80x50x50mm',
    xuatXu: 'CN',
    tinhTrang: TINH_TRANG_ALLOWED[0],
    donViTinh: 'cái',
  });
  const vAm96Sach = validateDeclaration(dAm96Sach, '96162000');
  assert(
    '#2956 ca âm sạch 96162000 (không lỗi anti-pattern): chỉ thiếu material+application làm điểm tụt 84 và passesCustomsAudit=false',
    vAm96Sach.score === 84
      && vAm96Sach.passesCustomsAudit === false
      && vAm96Sach.missingRequired.includes('chapterSpecific.material')
      && vAm96Sach.missingRequired.includes('chapterSpecific.application'),
    { score: vAm96Sach.score, missingRequired: vAm96Sach.missingRequired, diemTru: vAm96Sach.diemTru }
  );

  // 5) Ca phản chứng ReDoS: chuỗi lặp lớn không khớp chạy dưới 200 ms (ngưỡng cứng 2.000 ms).
  const chuoiLapApp = 'dùng '.repeat(40000);
  const chuoiLapMat = 'bu lông trắng ngà '.repeat(15000);
  const chuoiLapDai = 'a'.repeat(100000);
  const t0 = Date.now();
  const rAppLap = phatHienTruong({ key: 'application' }, { tenHang: chuoiLapApp });
  const rMatLap = phatHienTruong({ key: 'material' }, { tenHang: chuoiLapMat });
  const rDaiApp = phatHienTruong({ key: 'application' }, { tenHang: chuoiLapDai });
  const rDaiMat = phatHienTruong({ key: 'material' }, { tenHang: chuoiLapDai });
  const elapsedMs = Date.now() - t0;
  assert(
    `#2956 ReDoS phatHienTruong chuỗi lặp lớn < 200 ms (đo ${elapsedMs} ms)`,
    elapsedMs < 200 && !rAppLap.co && !rMatLap.co && !rDaiApp.co && !rDaiMat.co,
    { elapsedMs, rAppLap, rMatLap, rDaiApp, rDaiMat }
  );
}

// #3233: chữ khớp chỉ là nhãn thì phải lấy giá trị đứng sau nhãn.
{
  const { createRequire: taoRequire } = await import('node:module');
  const req = taoRequire(import.meta.url);
  const { phatHienTruong, nguonChu } = req('../lib/truong-dac-thu.js');
  const { getDeclarationFieldSpec } = req('../lib/compliance-data.js');
  const doc = (hs, tenHang) => {
    const s = getDeclarationFieldSpec(hs); const d = { tenHang }; const c = nguonChu(d, {});
    return Object.fromEntries([...s.required, ...s.recommended].map((f) => [f.key, phatHienTruong(f, d, {}, c)]).filter(([, r]) => r.co).map(([k, r]) => [k, r.giaTri]));
  };
  const a = doc('64041190', 'Giày thể thao nam, mũ giày bằng vải dệt, đế ngoài bằng cao su');
  assert('#3233 giày: đọc "vải dệt", "cao su", không đọc "mũ giày", "đế"', a.upperMaterial === 'vải dệt' && a.soleMaterial === 'cao su', JSON.stringify(a));
  const b = doc('64035990', 'Giày da nữ, mũ giày da bò đế cao su, cỡ 38');
  assert('#3233 giày viết liền không dấu phẩy: "da bò", "cao su", "cỡ 38"', b.upperMaterial === 'da bò' && b.soleMaterial === 'cao su' && /38/.test(b.size || ''), JSON.stringify(b));
  const c = doc('64041190', 'Giày nam có đế, có lót');
  assert('#3233 CA NGƯỢC: chữ "có" không phải cỡ giày; đế không ghi chất liệu thì không bịa giá trị', !('size' in c) && !c.soleMaterial, JSON.stringify(c));
  const thieuTruong = (x) => req('../lib/declaration-validator.js').collectChapterFieldRequirements({ productName: x, chapterSpecific: {} }, '64041190', { customerDescription: x }).missing.map((m) => m.key);
  assert('#3233 "có đế, có lót" vẫn bị báo thiếu chất liệu đế', thieuTruong('Giày nam có đế, có lót').includes('soleMaterial'));
  const d = doc('64041190', 'Giày nam có đế, mũ giày vải, đế ngoài cao su');
  assert('#3233 nhãn đứng trơ ở trước không che chất liệu ghi ở sau', d.soleMaterial === 'cao su' && d.upperMaterial === 'vải', JSON.stringify(d));
  const e = doc('64041190', 'Giày nam mũ vải, đế bằng màu trắng');
  assert('#3233 CA NGƯỢC: màu không phải chất liệu', !e.soleMaterial, JSON.stringify(e));
  const g = doc('90041000', 'Kính râm, gọng không rõ, tròng, tròng kính nhựa PC');
  assert('#3233 kính: "gọng không rõ" không phải chất liệu; tròng đọc ở chỗ có giá trị', !g.frameMaterial && g.lensMaterial === 'nhựa PC', JSON.stringify(g));
  assert('#3233 CA NGƯỢC: "đế giày màu đen" không cho ra chất liệu đế', !doc('64041190', 'Giày nam mũ vải, đế giày màu đen').soleMaterial);
  assert('#3233 áo "cỡ L" đọc được cỡ', /L$/.test(doc('61091010', 'Áo thun cotton cỡ L').size || ''));
}

// #3233: khuôn chương và bộ chấm mô tả nói cùng một điều về trường bắt buộc.
{
  const { createRequire: taoRequire } = await import('node:module');
  const req = taoRequire(import.meta.url);
  const { chapterDeclarationFields, declarationFields } = req('../lib/declaration-fields.js');
  const bat = (s, k) => s.fields.find((f) => f.key === k)?.required;
  assert('#3233 chương 64: cỡ giày bắt buộc như ở nhóm 6404', bat(chapterDeclarationFields('64'), 'size') === true && bat(declarationFields('6404'), 'size') === true);
  assert('#3233 CA NGƯỢC: trường chỉ vài nhóm của chương 84 đòi thì khuôn chương vẫn để khuyến nghị', bat(chapterDeclarationFields('84'), 'modelNumber') === false);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
