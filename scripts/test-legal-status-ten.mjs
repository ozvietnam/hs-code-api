import './test-isolate-data.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let passed = 0, failed = 0;
const check = (n, c, d = '') => { if (c) { passed++; console.log('PASS', n); } else { failed++; console.error('FAIL', n, d); } };
process.env.HS_PUBLIC_READ = 'true';
// 174/2025/NĐ-CP hết hiệu lực từ 01/01/2027: các ca nêu tên nghị định này chạy ở ngày đặt cố định, ca sang năm nằm ngay sau.
const NGAY_CON_HAN = '2026-12-24';
const taiNgay = async (ngay, fn) => { const goc = Date.now; Date.now = () => Date.parse(`${ngay}T05:00:00Z`); try { return await fn(); } finally { Date.now = goc; } };
const handler = require('../api/dataset.js');
const headers = {};
const res = {
  status(c) { this.__c = c; return this; },
  json(b) { this.__b = JSON.stringify(b); return this; },
  setHeader(k, v) { headers[k] = v; },
  getHeader(k) { return headers[k]; },
};
await handler({ method: 'GET', url: '/api/dataset?resource=legal_status&ten=mỹ phẩm', query: { resource: 'legal_status', ten: 'mỹ phẩm' }, headers: {} }, res);
const body = JSON.parse(res.__b || '{}');
check('?ten=mỹ phẩm: có kết quả + TT 06/2011', (body.items || []).some(x => x.soHieu === '06/2011/TT-BYT'), JSON.stringify(body).slice(0,200));
check('timTheo=ten', body.timTheo === 'ten');
const traGtgt = async () => { await handler({ method: 'GET', url: '/api/dataset?resource=legal_status&ten=thuế GTGT', query: { resource: 'legal_status', ten: 'thuế GTGT' }, headers: {} }, res); return JSON.parse(res.__b || '{}'); };
const b2 = await taiNgay(NGAY_CON_HAN, traGtgt);
const b2Codes = (b2.items || []).map(x => x.soHieu);
check(
  '?ten=thuế GTGT: trả văn bản GTGT còn hiệu lực (NĐ 181/2025, NĐ 174/2025) trong top 10',
  b2Codes.includes('181/2025/NĐ-CP') && b2Codes.includes('174/2025/NĐ-CP'),
  JSON.stringify(b2Codes),
);
check(
  '?ten=thuế GTGT: ưu tiên CON_HIEU_LUC trước HET_HIEU_LUC khi cùng độ khớp',
  (b2.items || []).every(x => x.tinhTrang !== 'HET_HIEU_LUC'),
  JSON.stringify((b2.items || []).map(x => `${x.soHieu}:${x.tinhTrang}`)),
);

for (const ngay of ['2027-01-01', '2027-07-02']) {
  const items = (await taiNgay(ngay, traGtgt)).items || [];
  const ma = items.map((x) => x.soHieu);
  check(
    `?ten=thuế GTGT ngày ${ngay}: nghị định và nghị quyết giảm thuế đã hết hạn nhường chỗ, Luật/NĐ/TT GTGT còn đủ, không lẫn HET_HIEU_LUC`,
    ma[0] === '48/2024/QH15' && ['181/2025/NĐ-CP', '69/2025/TT-BTC'].every((c) => ma.includes(c)) && !ma.includes('174/2025/NĐ-CP') && !ma.includes('204/2025/QH15') && items.every((x) => x.tinhTrang !== 'HET_HIEU_LUC'),
    JSON.stringify(items.map((x) => `${x.soHieu}:${x.tinhTrang}`)),
  );
}

await handler({ method: 'GET', url: '/api/dataset?resource=legal_status&so=219/2013/TT-BTC', query: { resource: 'legal_status', so: '219/2013/TT-BTC' }, headers: {} }, res);
const bSo = JSON.parse(res.__b || '{}');
check(
  '?so=219/2013/TT-BTC: vẫn tra trực tiếp được và ghi nhận HET_HIEU_LUC',
  bSo.items?.[0]?.found === true && bSo.items?.[0]?.tinhTrang === 'HET_HIEU_LUC',
  JSON.stringify(bSo.items?.[0]),
);

// Mô phỏng sau sync-plhq: bổ sung Luật 48/2024/QH15 + TT 69/2025/TT-BTC (từng đẩy 219/2013/TT-BTC ra #11).
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plhq-sync-ten-'));
try {
  const reg = JSON.parse(fs.readFileSync(new URL('../data/plhq-registry.json', import.meta.url), 'utf8'));
  const docs = [...(reg.documents || [])];
  if (!docs.some(d => d.soHieu === '48/2024/QH15')) {
    docs.push({
      soHieu: '48/2024/QH15',
      soHieuKhac: [],
      ten: 'Luật Thuế giá trị gia tăng',
      loai: 'LUAT',
      coQuan: 'QH',
      tinhTrang: 'CON_HIEU_LUC',
      hetHieuLucTu: null,
      quanHeNguoc: {},
      xacMinh: { muc: 'NGUON_A', hieuLucDaDoiChieu: true },
      slug: '48-2024-qh15',
    });
  }
  if (!docs.some(d => d.soHieu === '69/2025/TT-BTC')) {
    docs.push({
      soHieu: '69/2025/TT-BTC',
      soHieuKhac: [],
      ten: 'Quy định chi tiết một số điều của Luật Thuế giá trị gia tăng và hướng dẫn thực hiện Nghị định số 181/2025/NĐ-CP',
      loai: 'THONG_TU',
      coQuan: 'BTC',
      tinhTrang: 'CON_HIEU_LUC',
      hetHieuLucTu: null,
      quanHeNguoc: {},
      xacMinh: { muc: 'NGUON_A', hieuLucDaDoiChieu: true },
      slug: '69-2025-tt-btc',
    });
  }
  fs.writeFileSync(path.join(tmpDir, 'plhq-registry.json'), JSON.stringify({ ...reg, total: docs.length, documents: docs }));
  const rSync = spawnSync(
    process.execPath,
    [
      '-e',
      'const { searchByTen } = require("./lib/plhq-registry.js"); console.log(JSON.stringify(searchByTen("thuế GTGT", 10, { asOf: process.env.NGAY_THU }).map(x => ({ soHieu: x.soHieu, tinhTrang: x.tinhTrang }))));',
    ],
    { env: { ...process.env, HS_DATA_DIR: tmpDir, NGAY_THU: NGAY_CON_HAN }, encoding: 'utf8' },
  );
  const syncItems = rSync.status === 0 ? JSON.parse(rSync.stdout || '[]') : [];
  const syncCodes = syncItems.map(x => x.soHieu);
  check(
    'mô phỏng sau sync-plhq (có 48/2024/QH15 + 69/2025/TT-BTC): top 10 trả đủ Luật/NĐ/TT GTGT còn hiệu lực',
    rSync.status === 0 && ['48/2024/QH15', '181/2025/NĐ-CP', '174/2025/NĐ-CP', '69/2025/TT-BTC'].every(c => syncCodes.includes(c)),
    JSON.stringify(syncItems),
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

check(
  'hồi quy #2962 M1 (?ten=thuế GTGT trên sổ thật): Luật gốc 48/2024/QH15 (HET_HIEU_LUC_MOT_PHAN) đứng đầu, đủ Luật/NĐ/TT GTGT và loại Luật cũ 13/2008/QH12 khỏi top 10',
  b2Codes[0] === '48/2024/QH15'
    && ['48/2024/QH15', '181/2025/NĐ-CP', '174/2025/NĐ-CP', '69/2025/TT-BTC'].every(c => b2Codes.includes(c))
    && !b2Codes.includes('13/2008/QH12'),
  JSON.stringify(b2Codes),
);

await handler({ method: 'GET', url: '/api/dataset?resource=legal_status&ten=thuế xuất khẩu nhập khẩu', query: { resource: 'legal_status', ten: 'thuế xuất khẩu nhập khẩu' }, headers: {} }, res);
const bXnk = JSON.parse(res.__b || '{}');
const xnkCodes = (bXnk.items || []).map(x => x.soHieu);
check(
  'đối chứng đa sắc thuế: ?ten=thuế xuất khẩu nhập khẩu giữ Luật gốc 107/2016/QH13 đứng đầu trước văn bản đa luật 90/2025/QH15 và không lẫn HET_HIEU_LUC',
  xnkCodes[0] === '107/2016/QH13'
    && (bXnk.items || []).every(x => x.tinhTrang !== 'HET_HIEU_LUC')
    && (!xnkCodes.includes('90/2025/QH15') || xnkCodes.indexOf('107/2016/QH13') < xnkCodes.indexOf('90/2025/QH15')),
  JSON.stringify(xnkCodes),
);

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
