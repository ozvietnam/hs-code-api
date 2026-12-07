// Test breadcrumb nguyên văn từ bieu-chinh + tieu-de 2026.04.05 (#336 mục 3, #2792 mục 2)
import './test-isolate-data.mjs';
import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let passed = 0, failed = 0;
const check = (n, c, d = '') => { if (c) { passed++; console.log('PASS', n); } else { failed++; console.error('FAIL', n, d); } };

const { duongDanNguyenVan } = require('../lib/hs-breadcrumb.js');
const { buildTaxLookup } = require('../lib/tax-lookup.js');
const { dataReadPath } = require('../lib/data-paths.js');

// 68132010 — đúng ví dụ trong issue #336: "6813 Vật liệu ma sát…" › "Chứa amiăng:"
const nv = duongDanNguyenVan('68132010');
check('68132010: có 2 cấp cha', nv && nv.vi.length === 2, JSON.stringify(nv && nv.vi));
check('68132010: cap 0 chứa "Vật liệu ma sát"', !!nv && nv.vi[0].includes('Vật liệu ma sát'));
check('68132010: cap 1 nguyên văn "Chứa amiăng:"', !!nv && nv.vi[1].includes('Chứa amiăng'));
check('68132010: EN kèm "Containing asbestos"', !!nv && nv.en && nv.en[1].includes('Containing asbestos'));

// Mã không có trong biểu (đ خر) → null, không văng
check('mã lạ → null an toàn', duongDanNguyenVan('99999999') === null);

// /api/tax: breadcrumb có cả trail cũ (chú giải) và duongDanNguyenVan (nguyên văn)
const r = await buildTaxLookup('68132010');
check('buildTaxLookup: breadcrumb chứa duongDanNguyenVan + trail cũ',
  !!(r.breadcrumb && r.breadcrumb.duongDanNguyenVan && r.breadcrumb.trail && r.breadcrumb.duongDanNguyenVan.vi[1].includes('Chứa amiăng')),
  JSON.stringify(r.breadcrumb && Object.keys(r.breadcrumb)));

// Hồi quy #2792: tiêu đề không mã BT2026 không bị rò nhánh anh em trước ("styren")
const nv39209931 = duongDanNguyenVan('39209931');
check('39209931: có đúng 4 cấp cha', !!nv39209931 && nv39209931.vi.length === 4, JSON.stringify(nv39209931 && nv39209931.vi));
check('39209931: cap 0 nhóm 3920 chứa "Tấm, phiến, màng"', !!nv39209931 && nv39209931.vi[0].includes('Tấm, phiến, màng'), JSON.stringify(nv39209931 && nv39209931.vi[0]));
check('39209931: cap 1 nguyên văn "- Từ plastic khác:" và không chứa "styren"',
  !!nv39209931 && nv39209931.vi[1] === '- Từ plastic khác:' && !nv39209931.vi.join(' ').toLowerCase().includes('styren'),
  JSON.stringify(nv39209931 && nv39209931.vi));
check('39209931: cap 2 nguyên văn "- - Từ plastic khác:"',
  !!nv39209931 && nv39209931.vi[2] === '- - Từ plastic khác:',
  JSON.stringify(nv39209931 && nv39209931.vi[2]));
check('39209931: cap 3 nguyên văn "- - - Từ các polyme trùng ngưng hoặc tái sắp xếp:"',
  !!nv39209931 && nv39209931.vi[3] === '- - - Từ các polyme trùng ngưng hoặc tái sắp xếp:',
  JSON.stringify(nv39209931 && nv39209931.vi[3]));
check('39209931: EN cap 1 là "- Of other plastics:" và cap 3 là "- - - Of condensation or rearrangement polymerisation products:"',
  !!nv39209931 && !!nv39209931.en && nv39209931.en[1] === '- Of other plastics:' && nv39209931.en[3] === '- - - Of condensation or rearrangement polymerisation products:',
  JSON.stringify(nv39209931 && nv39209931.en));

const r39209931 = await buildTaxLookup('39209931');
const lookupVi = r39209931.breadcrumb && r39209931.breadcrumb.duongDanNguyenVan && r39209931.breadcrumb.duongDanNguyenVan.vi;
check('buildTaxLookup(39209931): duongDanNguyenVan.vi khớp đúng 4 cấp và không chứa "styren"',
  Array.isArray(lookupVi)
    && lookupVi.length === 4
    && lookupVi[0].includes('Tấm, phiến, màng')
    && lookupVi[1] === '- Từ plastic khác:'
    && lookupVi[2] === '- - Từ plastic khác:'
    && lookupVi[3] === '- - - Từ các polyme trùng ngưng hoặc tái sắp xếp:'
    && !lookupVi.join(' ').toLowerCase().includes('styren'),
  JSON.stringify(lookupVi));

const nv39204310 = duongDanNguyenVan('39204310');
check('39204310: cap 1 chứa "Từ các polyme từ vinyl clorua" và không chứa "styren"',
  !!nv39204310 && typeof nv39204310.vi[1] === 'string' && nv39204310.vi[1].includes('Từ các polyme từ vinyl clorua') && !nv39204310.vi.join(' ').toLowerCase().includes('styren'),
  JSON.stringify(nv39204310 && nv39204310.vi));

// Quét bất biến toàn biểu: mọi mã 8 số không có phần tử rỗng trong .vi và vi.length <= gach
const toanBang = JSON.parse(gunzipSync(readFileSync(dataReadPath('bieu-thue', '2026.04.05', 'breadcrumb.json.gz'))).toString('utf8'));
const gachTheoMa = new Map();
for (const dong of gunzipSync(readFileSync(dataReadPath('bieu-thue', '2026.04.05', 'bieu-chinh.jsonl.gz'))).toString('utf8').split('\n').filter(Boolean)) {
  const d = JSON.parse(dong);
  if (d.soChuSo === 8) gachTheoMa.set(d.ma, d.gach);
}
const loiRong = [];
const loiVuotGach = [];
for (const [ma, muc] of Object.entries(toanBang)) {
  if (!Array.isArray(muc.vi) || muc.vi.length === 0 || muc.vi.some((s) => typeof s !== 'string' || !s.trim())) {
    loiRong.push(ma);
  }
  const gach = gachTheoMa.get(ma);
  if (!Number.isInteger(gach) || muc.vi.length > gach) {
    loiVuotGach.push(`${ma}:${muc.vi.length}>${gach}`);
  }
}
check('toàn biểu: không có phần tử rỗng trong .vi', loiRong.length === 0, loiRong.slice(0, 5).join(', '));
check('toàn biểu: mọi mã 8 số có vi.length <= gach trong bieu-chinh.jsonl.gz', loiVuotGach.length === 0, loiVuotGach.slice(0, 5).join(', '));

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
