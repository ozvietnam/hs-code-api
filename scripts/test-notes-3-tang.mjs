#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * OZV-715 — /api/notes trả chú giải THẬT 3 tầng (Phần / Chương / Nhóm):
 *  - 8481: Phần XVI nguyên văn (có "Theo Chú giải 1 của Phần này"), Chương 84
 *    có "Chú giải phân nhóm", Nhóm 8481 có toàn văn (không còn heading stub),
 *    coverage.complete=true và JSON ≤ 30.000 ký tự.
 *  - 5401: chương 54 không có `.phan` → mượn chú giải Phần XI của chương cùng Phần.
 *  - 2501: Phần V không có chú giải trong biểu gốc → NÓI THẲNG "không có chú giải",
 *    không bỏ trống, không bịa; coverage.complete=true.
 *  - 52: chương không có trong notes.json vẫn trả đủ từ bản HS 2022.
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = 'test-token';

const handler = require('../api/notes.js');
const { chuanMaNotes } = require('../lib/gir-notes.js');

let pass = 0, fail = 0;
const check = (n, c, d) => { c ? (pass++, console.log(`PASS ${n}`)) : (fail++, console.log(`FAIL ${n}`, d === undefined ? '' : JSON.stringify(d).slice(0, 400))); };
function mockRes() {
  return { _s: 0, _j: null, setHeader() {}, getHeader() { return undefined; }, status(c) { this._s = c; return this; }, json(p) { this._j = p; return this; }, end() { return this; } };
}
async function get(query) {
  const res = mockRes();
  await handler({ method: 'GET', url: '/api/notes', query, headers: { authorization: 'Bearer test-token' } }, res);
  return res;
}
const tang = (chain, level) => (chain || []).find((e) => e.level === level) || null;

// ---- 8481: đủ 3 tầng thật + vừa trần ~30.000 ký tự ----
{
  const r = await get({ hs: '8481' });
  const j = r._j;
  check('8481: 200 + found', r._s === 200 && j.found === true, j);
  const phan = tang(j.chain, 'SECTION');
  const nhom = tang(j.chain, 'HEADING');
  check('8481: PHẦN nguyên văn Phần XVI — có "Theo Chú giải 1 của Phần này"', phan && /Theo Chú giải 1 của Phần này/.test(phan.noteVi || ''), phan && phan.noteVi?.slice(0, 120));
  check('8481: content (pháp lý Chương 84) có "Chú giải phân nhóm"', typeof j.content === 'string' && j.content.includes('Chú giải phân nhóm'), j.content?.slice(0, 80));
  check('8481: NHÓM có chú giải thật (hết heading stub), noteVi≠null', nhom && nhom.noteVi && nhom.noteVi.length > 1000 && !/heading stub/.test(nhom.sourceDocument || ''), nhom && { len: nhom.noteVi?.length, src: nhom.sourceDocument });
  check('8481: coverage.complete=true, gaps=[]', j.coverage?.complete === true && (j.coverage.gaps || []).length === 0, j.coverage);
  const size = JSON.stringify(j).length;
  check('8481: JSON ≤ 30.000 ký tự', size <= 30000, { size });
  check('8481: PHẦN ghi rõ độ dài + cách lấy phần KHÁI QUÁT CHUNG (dienGiai)', phan?.dienGiai?.soKyTu > 0 && /level=SECTION&full=1/.test(phan?.dienGiai?.cachLay || ''), phan?.dienGiai);
  const chEnt = tang(j.chain, 'CHAPTER');
  check('8481: chain không lặp toàn văn Chương (đã có ở content)', chEnt && chEnt.noteVi === null && /content/.test(chEnt.ghiChu || ''), chEnt);
}

// ---- 5401: Phần XI đọc trực tiếp từ phan.jsonl (không mượn chương khác) ----
{
  const r = await get({ hs: '5401' });
  const phan = tang(r._j?.chain, 'SECTION');
  check('5401: PHẦN là Phần XI có chú giải thật từ phan.jsonl', phan && phan.code === 'XI' && (phan.noteVi || '').length > 5000, phan && { code: phan.code, len: phan.noteVi?.length });
  check('5401: ca ngược không còn muonChuongCungPhan (Phần không mượn chương khác)', Boolean(phan && !('muonChuongCungPhan' in phan) && /phan\.jsonl/.test(phan.sourceDocument || '')), phan);
}

// ---- 2501: Phần V không có chú giải trong biểu gốc — nói thẳng ----
{
  const r = await get({ hs: '2501' });
  const phan = tang(r._j?.chain, 'SECTION');
  check('2501: PHẦN nói rõ "không có chú giải" (không trống, không bịa)', phan && /không có chú giải/i.test(phan.noteVi || ''), phan?.noteVi?.slice(0, 160));
  check('2501: coverage.complete=true (biểu gốc không có ≠ thiếu dữ liệu)', r._j?.coverage?.complete === true, r._j?.coverage);
}

// ---- Chương 52 không có trong notes.json vẫn trả đủ từ bản HS 2022 ----
{
  const r = await get({ chapter: '52' });
  check('52: 200 + content có "Chú giải phân nhóm" từ bản 2022', r._s === 200 && r._j.found === true && /Chú giải phân nhóm/.test(r._j.content || ''), r._j?.content?.slice(0, 80));
  check('52: nguồn ghi rõ bản HS 2022 (chuong.jsonl)', /HS\s*2022/i.test(r._j?.source || '') && /chuong\.jsonl/.test(r._j?.source || ''), r._j?.source);
}

// ---- Chương 81: biểu gốc không có chú giải chương → nói thẳng, không trả tiêu đề làm chú giải ----
{
  const r = await get({ chapter: '81' });
  check('81: 200 + nói rõ KHÔNG CÓ chú giải chương', r._s === 200 && /KHÔNG CÓ chú giải/i.test(r._j?.content || ''), r._j?.content?.slice(0, 120));
}

// ---- full=1: có phần KHÁI QUÁT CHUNG; guard kích thước tắt khi caller xin full ----
{
  const r = await get({ hs: '8481', level: 'all', full: '1' });
  const phan = tang(r._j?.chain, 'SECTION');
  check('8481 full=1: PHẦN kèm cả "KHÁI QUÁT CHUNG"', phan && /KHÁI QUÁT CHUNG/.test(phan.noteVi || ''), phan?.noteVi?.length);
}

// ---- #2956 Mục 6: giữ đúng cấp mã HS, không bịa mã 0000/phân nhóm giả và hỗ trợ tắt nutLuat ----
{
  check('chuanMaNotes: giữ đúng cấp độ 2, 4, 6, 8 số và rỗng khi dưới 2 số',
    chuanMaNotes('9') === ''
    && chuanMaNotes('96') === '96'
    && chuanMaNotes('9616') === '9616'
    && chuanMaNotes('96.16') === '9616'
    && chuanMaNotes('9616.20') === '961620'
    && chuanMaNotes('9616.20.00') === '96162000',
    {
      c1: chuanMaNotes('9'),
      c2: chuanMaNotes('96'),
      c4: chuanMaNotes('9616'),
      c6: chuanMaNotes('9616.20'),
      c8: chuanMaNotes('9616.20.00'),
    });

  for (const [nhan, q] of [
    ['?hs=9616', { hs: '9616' }],
    ['?heading=9616', { heading: '9616' }],
    ['?hs=9616&level=all', { hs: '9616', level: 'all' }],
    ['?hs=9616&capDo=day_du', { hs: '9616', capDo: 'day_du' }],
  ]) {
    const r = await get(q);
    const j = r._j || {};
    const levels = (j.chain || []).map((e) => e.level).join(',');
    const coPnGia = (j.chain || []).some((e) => e.level === 'SUBHEADING' || e.code === '961600');
    check(`#2956 ${nhan}: hsCode=9616, chain đúng 3 tầng SECTION,CHAPTER,HEADING, 0 SUBHEADING 961600 giả`,
      r._s === 200 && j.found === true && j.hsCode === '9616' && levels === 'SECTION,CHAPTER,HEADING' && !coPnGia,
      { status: r._s, hsCode: j.hsCode, levels, coPnGia });
  }

  for (const [maGia, pnGia, tieuDeGia] of [
    ['96160000', '961600', 'Phân nhóm 9616.00'],
    ['85050000', '850500', 'Phân nhóm 8505.00'],
  ]) {
    const r = await get({ hs: maGia });
    const j = r._j || {};
    const chain = j.chain || [];
    const biBia = chain.some((e) => e.level === 'SUBHEADING' || e.code === pnGia || e.titleVi === tieuDeGia);
    check(`#2956 ?hs=${maGia} (không tồn tại trong biểu): KHÔNG bịa SUBHEADING ${pnGia} hay "${tieuDeGia}"`,
      r._s === 200 && j.found === true && !biBia && chain.map((e) => e.level).join(',') === 'SECTION,CHAPTER,HEADING',
      { status: r._s, chain: chain.map((e) => `${e.level}:${e.code}:${e.titleVi}`) });
  }

  const r961620 = await get({ hs: '961620' });
  const j961620 = r961620._j || {};
  const lv961620 = (j961620.chain || []).map((e) => `${e.level}:${e.code}`).join(',');
  check('#2956 ?hs=961620 (6 số có thật): hsCode=961620, chain đúng 4 tầng SECTION,CHAPTER,HEADING,SUBHEADING',
    r961620._s === 200
    && j961620.hsCode === '961620'
    && (j961620.chain || []).map((e) => e.level).join(',') === 'SECTION,CHAPTER,HEADING,SUBHEADING'
    && tang(j961620.chain, 'SUBHEADING')?.code === '961620',
    { status: r961620._s, hsCode: j961620.hsCode, lv961620 });

  const r96162000 = await get({ hs: '96162000' });
  const j96162000 = r96162000._j || {};
  const lv96162000 = (j96162000.chain || []).map((e) => `${e.level}:${e.code}`).join(',');
  check('#2956 ?hs=96162000 (8 số có thật): hsCode=96162000, chain đúng 5 tầng tới NATIONAL:96162000',
    r96162000._s === 200
    && j96162000.hsCode === '96162000'
    && (j96162000.chain || []).map((e) => e.level).join(',') === 'SECTION,CHAPTER,HEADING,SUBHEADING,NATIONAL'
    && tang(j96162000.chain, 'NATIONAL')?.code === '96162000',
    { status: r96162000._s, hsCode: j96162000.hsCode, lv96162000 });

  const r040900 = await get({ hs: '040900' });
  check('#2956 ?hs=040900 (phân nhóm đuôi 00 có thật trong biểu): giữ đủ SUBHEADING:040900',
    r040900._s === 200
    && r040900._j?.hsCode === '040900'
    && tang(r040900._j?.chain, 'SUBHEADING')?.code === '040900',
    { status: r040900._s, chain: (r040900._j?.chain || []).map((e) => `${e.level}:${e.code}`) });

  const len9616MacDinh = JSON.stringify((await get({ hs: '9616' }))._j).length;
  const len96162000DayDu = JSON.stringify((await get({ hs: '96162000', capDo: 'day_du' }))._j).length;

  for (const [nhan, q, lenGoc] of [
    ['?hs=9616&nutLuat=0', { hs: '9616', nutLuat: '0' }, len9616MacDinh],
    ['?hs=96162000&capDo=day_du&nutLuat=0', { hs: '96162000', capDo: 'day_du', nutLuat: '0' }, len96162000DayDu],
    ['?hs=9616&kemNutLuat=0', { hs: '9616', kemNutLuat: '0' }, len9616MacDinh],
  ]) {
    const r = await get(q);
    const j = r._j || {};
    const lenTat = JSON.stringify(j).length;
    check(`#2956 ${nhan}: nutLuat=[], nutLuatAn=true, có nutLuatDayDu và nhỏ hơn một nửa mặc định`,
      r._s === 200
      && Array.isArray(j.nutLuat)
      && j.nutLuat.length === 0
      && j.nutLuatAn === true
      && typeof j.nutLuatDayDu === 'string'
      && j.nutLuatDayDu.startsWith('/api/notes?')
      && j.nutLuatDayDu.includes('full=1')
      && lenTat < lenGoc / 2,
      { status: r._s, nutLen: j.nutLuat?.length, nutLuatAn: j.nutLuatAn, nutLuatDayDu: j.nutLuatDayDu, lenTat, lenGoc });
  }

  const rCapDoTat = await get({ hs: '9616', capDo: 'nhom', nutLuat: 'false' });
  check('#2956 ?hs=9616&capDo=nhom&nutLuat=false: nhánh capDo tắt nutLuat trả [], nutLuatAn=true, giữ HEADING',
    rCapDoTat._s === 200
    && Array.isArray(rCapDoTat._j?.nutLuat)
    && rCapDoTat._j.nutLuat.length === 0
    && rCapDoTat._j.nutLuatAn === true
    && typeof rCapDoTat._j.nutLuatDayDu === 'string'
    && rCapDoTat._j.chain?.length === 1
    && rCapDoTat._j.chain[0]?.level === 'HEADING',
    rCapDoTat._j);

  // Chặn bịa phân nhóm cho mã có nút trung gian 5 số trong biểu (vd bieu:76169, bieu:84798)
  for (const [nhan, q] of [
    ['?hs=761690', { hs: '761690' }],
    ['?hs=847980', { hs: '847980' }],
    ['?hs=76169', { hs: '76169' }],
  ]) {
    const r = await get(q);
    const j = r._j || {};
    const levels = (j.chain || []).map((e) => e.level).join(',');
    check(`#2956 ${nhan} (nút trung gian 5 số, không có phân nhóm 6 số thật): 0 SUBHEADING giả`,
      r._s === 200
      && j.found === true
      && levels === 'SECTION,CHAPTER,HEADING'
      && !(j.chain || []).some((e) => e.level === 'SUBHEADING'),
      { status: r._s, hsCode: j.hsCode, levels });
  }

  const r761690Pn = await get({ hs: '761690', capDo: 'phan_nhom' });
  check('#2956 ?hs=761690&capDo=phan_nhom: trả 404 found=false (không bịa SUBHEADING 761690)',
    r761690Pn._s === 404 && r761690Pn._j?.found === false,
    { status: r761690Pn._s, body: r761690Pn._j });

  // Giữ nguyên SEN đúng cấp cho nhóm 4 số (nhom4) và phân nhóm 6 số (phanNhom6/nhom4), không lọt dong8
  for (const [nhan, q, capChoPhep] of [
    ['?hs=2710', { hs: '2710' }, ['nhom4']],
    ['?heading=2710', { heading: '2710' }, ['nhom4']],
    ['?hs=8703', { hs: '8703' }, ['nhom4']],
    ['?hs=8703&nutLuat=0', { hs: '8703', nutLuat: '0' }, ['nhom4']],
    ['?hs=400121', { hs: '400121' }, ['phanNhom6', 'nhom4']],
    ['?hs=400121&capDo=phan_nhom', { hs: '400121', capDo: 'phan_nhom' }, ['phanNhom6', 'nhom4']],
  ]) {
    const r = await get(q);
    const j = r._j || {};
    const muc = j.sen?.muc || [];
    const allow = new Set(capChoPhep);
    const dungCap = muc.length > 0 && muc.every((m) => allow.has(m.capDo) && m.capDo !== 'dong8');
    check(`#2956 ${nhan}: giữ nguyên sen đúng cấp (${capChoPhep.join('/')}), không rỗng và không lọt dong8`,
      r._s === 200 && j.found === true && dungCap,
      { status: r._s, hsCode: j.hsCode, senCount: muc.length, caps: muc.map((m) => m.capDo) });
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
