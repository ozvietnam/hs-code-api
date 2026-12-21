#!/usr/bin/env node
/**
 * Khoá chặt ranh giới công khai / riêng tư.
 *
 * Mở nhầm một resource là lộ dữ liệu vận hành hoặc tri thức kinh doanh — sai kiểu
 * này không có cách sửa êm vì dữ liệu đã ra ngoài. Test này tồn tại để không ai
 * (kể cả AI) vô tình nới allowlist mà không nhận ra.
 */
import './test-isolate-data.mjs';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const {
  isPublicRead,
  publicReadEnabled,
  PUBLIC_DATASET_RESOURCES,
  PUBLIC_ENDPOINTS,
} = require('../lib/public-access.js');

let passed = 0;
let failed = 0;
function assert(name, cond, detail) {
  if (cond) {
    console.log('PASS', name);
    passed += 1;
  } else {
    console.log('FAIL', name, detail === undefined ? '' : JSON.stringify(detail));
    failed += 1;
  }
}

// --- PHẢI KÍN: dữ liệu vận hành + tri thức kinh doanh + nội dung chưa verify ---
const MUST_STAY_PRIVATE = [
  ['admin_overview', 'dashboard vận hành'],
  ['admin_audit', 'nhật ký sửa dữ liệu'],
  ['admin_suggestions', 'đề xuất nội bộ'],
  ['kpi', 'chỉ số kinh doanh'],
  ['error_log', 'log lỗi hệ thống'],
  ['prompt_versions', 'prompt nội bộ'],
  ['oz_precedents', 'lịch sử tờ khai của Oz — tri thức kinh doanh riêng'],
  ['trademark', 'cảnh báo SHTT mới verify 1/53 nhãn'],
  ['evidence_pack', 'gói căn cứ soát/giải trình — chỉ khoá dịch vụ (#337)'],
  ['declaration_check', 'soát tờ khai — dữ liệu tờ khai của khách, chỉ khoá dịch vụ (#338)'],
  ['dispute_draft', 'hồ sơ giải trình tranh chấp mã — lệnh LLM kín, chỉ khoá dịch vụ (#339)'],
  ['llm_cost', 'chi phí LLM lượt công khai — số liệu vận hành nội bộ (#547)'],
  ['ho_so_shadow', 'số đo chạy bóng hồ sơ phân loại — số liệu vận hành nội bộ (L1-5f)'],
];
for (const [resource, why] of MUST_STAY_PRIVATE) {
  assert(
    `KÍN: dataset?resource=${resource} (${why})`,
    isPublicRead({ endpoint: 'dataset', resource, method: 'GET' }) === false,
  );
  assert(
    `KÍN: ${resource} không nằm trong allowlist`,
    !PUBLIC_DATASET_RESOURCES.has(resource),
  );
}

// --- PHẢI KÍN: mọi endpoint đốt tiền LLM --------------------------------------
for (const endpoint of ['suggest', 'describe', 'classify', 'match', 'feedback']) {
  assert(
    `KÍN: /api/${endpoint} (gọi LLM hoặc ghi dữ liệu)`,
    isPublicRead({ endpoint, method: 'GET' }) === false,
  );
  assert(`KÍN: ${endpoint} không nằm trong allowlist`, !PUBLIC_ENDPOINTS.has(endpoint));
}

// --- ĐƯỢC MỞ: kho tri thức tra cứu -------------------------------------------
for (const endpoint of ['tax', 'search', 'notes', 'kg_chapter', 'customs-types']) {
  assert(`MỞ: /api/${endpoint}`, isPublicRead({ endpoint, method: 'GET' }) === true);
}
for (const resource of ['kg_stats', 'chapters', 'conflicts', 'precedents', 'wco_opinions', 'hs_tree', 'ministries', 'legal_docs', 'products', 'accuracy', 'data_quality', 'declaration_fields', 'chapter_declaration_fields', 'rui_ro_phan_loai', 'gir']) {
  assert(`MỞ: dataset?resource=${resource}`, isPublicRead({ endpoint: 'dataset', resource, method: 'GET' }) === true);
}

// --- Chỉ GET/HEAD mới được mở -------------------------------------------------
for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
  assert(`${method} không bao giờ công khai (tax)`, isPublicRead({ endpoint: 'tax', method }) === false);
  assert(
    `${method} không bao giờ công khai (dataset/products)`,
    isPublicRead({ endpoint: 'dataset', resource: 'products', method }) === false,
  );
}
assert('HEAD được phép như GET', isPublicRead({ endpoint: 'tax', method: 'HEAD' }) === true);

// --- Resource lạ mặc định KÍN (allowlist, không phải blocklist) ---------------
for (const resource of ['', 'resource_moi_them', 'admin_bat_ky', '../../etc/passwd']) {
  assert(
    `resource lạ mặc định KÍN: ${JSON.stringify(resource)}`,
    isPublicRead({ endpoint: 'dataset', resource, method: 'GET' }) === false,
  );
}

// BẤT BIẾN QUAN TRỌNG: chuẩn hoá của lớp phân quyền phải TRÙNG với chuẩn hoá của
// định tuyến. api/dataset.js làm `String(req.query.resource||'').trim()` rồi mới
// route, nên public-access cũng phải trim. Lệch nhau là sinh lỗ hổng: một chuỗi
// có thể route tới resource kín mà lại lọt qua kiểm tra quyền.
assert(
  'khoảng trắng thừa: resource CÔNG KHAI vẫn công khai (khớp định tuyến)',
  isPublicRead({ endpoint: 'dataset', resource: ' kg_stats ', method: 'GET' }) === true,
);
assert(
  'khoảng trắng thừa: resource KÍN vẫn kín (không lách được bằng padding)',
  isPublicRead({ endpoint: 'dataset', resource: ' admin_audit ', method: 'GET' }) === false,
);
assert(
  'khoảng trắng thừa: oz_precedents vẫn kín',
  isPublicRead({ endpoint: 'dataset', resource: 'oz_precedents\t', method: 'GET' }) === false,
);
for (const endpoint of ['', 'endpoint_la', 'admin/overview']) {
  assert(`endpoint lạ mặc định KÍN: ${JSON.stringify(endpoint)}`, isPublicRead({ endpoint, method: 'GET' }) === false);
}

// --- Công tắc tắt khẩn cấp ----------------------------------------------------
const saved = process.env.HS_PUBLIC_READ;
process.env.HS_PUBLIC_READ = 'false';
assert('HS_PUBLIC_READ=false đóng toàn bộ đọc công khai', isPublicRead({ endpoint: 'tax', method: 'GET' }) === false);
assert('HS_PUBLIC_READ=false → publicReadEnabled() false', publicReadEnabled() === false);
process.env.HS_PUBLIC_READ = 'FALSE';
assert('công tắc không phân biệt hoa thường', isPublicRead({ endpoint: 'tax', method: 'GET' }) === false);
delete process.env.HS_PUBLIC_READ;
assert('mặc định (không set env) là MỞ', isPublicRead({ endpoint: 'tax', method: 'GET' }) === true);
if (saved === undefined) delete process.env.HS_PUBLIC_READ;
else process.env.HS_PUBLIC_READ = saved;

// --- Đầu vào rác không được làm sập hay mở nhầm -------------------------------
for (const bad of [undefined, {}, { endpoint: null }, { endpoint: 'tax', method: null }]) {
  let ok = true;
  let val = null;
  try {
    val = isPublicRead(bad);
  } catch {
    ok = false;
  }
  assert(`đầu vào rác không sập: ${JSON.stringify(bad)}`, ok && typeof val === 'boolean', val);
}

// --- Bất biến: allowlist không được rỗng, cũng không được phình bất thường ----
assert('có ít nhất 5 endpoint mở', PUBLIC_ENDPOINTS.size >= 5, PUBLIC_ENDPOINTS.size);
assert(
  'allowlist dataset không vượt 24 resource (trần nâng 30/10 cho hieu_luc_sap_doi; lên 23 cho rui_ro_phan_loai — CEO 30/10 công khai QĐ 2079; lên 24 cho gir — nguyên văn 6 quy tắc GIR Phụ lục II TT 31/2022/TT-BTC, dữ liệu pháp lý công khai tĩnh, #2776 V11)',
  PUBLIC_DATASET_RESOURCES.size <= 24,
  PUBLIC_DATASET_RESOURCES.size,
);

// --- A-2: robots.txt + sitemap phải mở cửa cho AI, không tự cấm ----------
const robots = readFileSync(join(root, 'public', 'robots.txt'), 'utf8');
assert('robots.txt tồn tại và không rỗng', robots.length > 80);
assert(
  'robots.txt không có lệnh Disallow',
  !robots.split(/\r?\n/).some((l) => /^\s*Disallow:/i.test(l)),
);
assert('robots.txt Allow: /', /^\s*Allow:\s*\/\s*$/m.test(robots));
assert(
  'robots.txt Content-Signal cho phép ai-train (khớp CC BY-SA)',
  /Content-Signal:.*ai-train=yes/i.test(robots),
);
assert('robots.txt trỏ sitemap', /Sitemap:\s+https:\/\/hs-kb\.uythacnhapkhau\.com\/sitemap\.xml/i.test(robots));

const sitemap = readFileSync(join(root, 'public', 'sitemap.xml'), 'utf8');
assert('sitemap.xml chứa trang chủ', sitemap.includes('https://hs-kb.uythacnhapkhau.com/</loc>'));
assert('sitemap.xml chứa llms.txt', sitemap.includes('/llms.txt'));
assert('sitemap.xml chứa openapi.json', sitemap.includes('/openapi.json'));

const homepage = readFileSync(join(root, 'public', 'index.html'), 'utf8');
assert(
  'trang chủ có link rel=alternate tới llms.txt',
  /rel="alternate"[^>]+href="\/llms\.txt"/i.test(homepage) || /href="\/llms\.txt"[^>]+rel="alternate"/i.test(homepage),
);
assert(
  'trang chủ .table-wrap có overflow-x: auto và max-width: 100% chống tràn ngang di động (#HSCODE-CA123-P2-01)',
  /\.table-wrap\s*\{[^}]*overflow-x:\s*auto[^}]*max-width:\s*100%/i.test(homepage)
    || /\.table-wrap\s*\{[^}]*max-width:\s*100%[^}]*overflow-x:\s*auto/i.test(homepage),
);
assert(
  'các lưới trang chủ chặn phình min-width: 0 cho phần tử con',
  /\.bench-grid\s*>\s*\*,\s*\.lk-grid\s*>\s*\*,\s*\.fb-grid\s*>\s*\*\s*\{\s*min-width:\s*0;?\s*\}/i.test(homepage),
);

console.log(`\n${passed}/${passed + failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
