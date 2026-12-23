#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * POST /api/feedback: không được báo "ok" khi bản ghi không lưu được (Vercel
 * FS read-only), và không nhận mã sửa không có trong biểu thuế.
 */
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'test-token';

const handler = require('../api/feedback.js');
const { FEEDBACK_PATH } = require('../lib/feedback-store');

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d))); };
function mockRes() {
  return { _s: 0, _j: null, setHeader() {}, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
}
async function post(body) {
  const res = mockRes();
  await handler({ method: 'POST', url: '/api/feedback', query: {}, headers: { authorization: 'Bearer test-token' }, body }, res);
  return res;
}

const ok = await post({ feedbackType: 'correction', hsCodeAtTime: '84137011', correctedHsCode: '8413.70.19', productName: 'bơm' });
check('lưu được → 200 ok', ok._s === 200 && ok._j.ok === true && ok._j.persisted === true, ok._j);
check('mã sửa được chuẩn hoá về 8 số', fs.readFileSync(FEEDBACK_PATH, 'utf8').includes('"correctedHsCode":"84137019"'));

const bad = await post({ feedbackType: 'correction', correctedHsCode: '99999999' });
check('mã sửa không có trong biểu → 400', bad._s === 400 && bad._j.code === 'INVALID_HS_CODE', bad._j);

// Giả lập FS read-only như Vercel
const orig = fs.appendFileSync;
fs.appendFileSync = () => { throw Object.assign(new Error('EROFS: read-only file system'), { code: 'EROFS' }); };
const ro = await post({ feedbackType: 'correction', correctedHsCode: '84137019' });
fs.appendFileSync = orig;
check('không lưu được → 503, ok=false (không nói dối)', ro._s === 503 && ro._j.ok === false && ro._j.code === 'FEEDBACK_NOT_PERSISTED', ro._j);
check('503 trả lại bản ghi để phía gọi tự giữ', ro._j.record?.correctedHsCode === '84137019');


// Vòng phản hồi ERP → hs-code-api (07/10/2026): bản ghi kèm đầu vào thật + mã hệ thống đề xuất
{
  const res = await post({
    feedbackType: 'staff_choose', source: 'erp-staff', hsCodeAtTime: '95030040', correctedHsCode: '95030099', agrees: false, chosenBy: 'u1',
    systemTop3: ['9503.00.40', '95030099'], input: { titleZh: '3D打印钥匙扣手指枪', specsZh: '材质: 塑料', nameVi: 'đồ chơi súng ngón tay', facts: [{ key: 'material', valueVi: 'nhựa PLA' }] },
  });
  const last = JSON.parse(fs.readFileSync(FEEDBACK_PATH, 'utf8').trim().split('\n').pop());
  check('phản hồi ERP: lưu đầu vào thật + top3 + agrees', res._s === 200 && last.input?.titleZh === '3D打印钥匙扣手指枪' && last.systemTop3.join(',') === '95030040,95030099' && last.agrees === false && last.source === 'erp-staff' && last.correctedHsCode === '95030099', JSON.stringify(last).slice(0, 300));
}

// Căn cứ luật kèm phản hồi (canCuCau, vetKiemTra) phải đi qua được để cổng thuNhanCaDaSoat của vòng học đêm nhận ca.
{
  const docCuoi = () => JSON.parse(fs.readFileSync(FEEDBACK_PATH, 'utf8').trim().split('\n').pop());
  const canCuCau = [{ idCau: 'bieu:3926', trich: 'Các sản phẩm khác bằng plastic', thua: 'x' }];
  const vetKiemTra = { vet: [{ bac: '4 số', chon: 'bieu:3926', trich: [{ id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic', tu: 0 }] }], laBoPhan: false, khac: 1 };
  const nen = { feedbackType: 'staff_choose', agrees: true, hsCodeAtTime: '39269099', chosenBy: 'u1', productName: 'móng tay giả' };
  const r1 = await post({ ...nen, canCuCau, vetKiemTra });
  const b1 = docCuoi();
  check('phản hồi kèm căn cứ luật: lưu đủ hai khối, bỏ trường lạ, báo DA_NHAN', r1._s === 200 && r1._j.canCuLuat === 'DA_NHAN'
    && JSON.stringify(b1.canCuCau) === JSON.stringify([{ idCau: 'bieu:3926', trich: 'Các sản phẩm khác bằng plastic' }])
    && JSON.stringify(b1.vetKiemTra) === JSON.stringify({ vet: [{ bac: '4 số', chon: 'bieu:3926', trich: [{ id: 'bieu:3926', cau: 'Các sản phẩm khác bằng plastic' }] }], laBoPhan: false }), b1);

  const xau = [
    ['câu trích quá 4000 ký tự', { canCuCau: [{ idCau: 'bieu:3926', trich: 'x'.repeat(4001) }], vetKiemTra }],
    ['quá 60 câu trích', { canCuCau: Array.from({ length: 61 }, () => canCuCau[0]), vetKiemTra }],
    ['quá 16 bước vết', { canCuCau, vetKiemTra: { vet: Array.from({ length: 17 }, () => vetKiemTra.vet[0]) } }],
    ['cả khối quá 60000 ký tự', { canCuCau: Array.from({ length: 20 }, () => ({ idCau: 'bieu:3926', trich: 'x'.repeat(3900) })), vetKiemTra }],
    ['sai khuôn', { canCuCau: 'chuỗi', vetKiemTra: [1] }],
  ];
  const lot = [];
  for (const [ten, them] of xau) {
    const r = await post({ ...nen, ...them });
    const b = docCuoi();
    if (r._s !== 200 || r._j.canCuLuat !== 'THIEU_HOAC_SAI_KHUON' || (b.canCuCau && b.vetKiemTra) || JSON.stringify(b).length > 70000) lot.push(ten);
  }
  check('NGUOC căn cứ vượt trần hoặc sai khuôn: bỏ cả khối (không cắt câu luật), vẫn lưu phản hồi và nói rõ', lot.length === 0, lot);
  const r3 = await post(nen);
  check('phản hồi không gửi căn cứ: thân trả về như cũ', JSON.stringify(Object.keys(r3._j)) === JSON.stringify(['ok', 'feedbackId', 'persisted']), r3._j);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
