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

  // ---- #2956 Mục 6 & #3085: khử lặp nguyenVan/cau trong nutLuat mặc định (!full) và hỗ trợ ?gon=1 / ?compact=1 ----
  for (const [ma, ten] of [
    ['9616', 'bông mút trang điểm'],
    ['4202', 'ca anh em Chương 42 túi xách'],
    ['7007', 'ca anh em Chương 70 kính an toàn'],
    ['8204', 'ca anh em Chương 82 cờ lê'],
    ['3304', 'ca anh em Chương 33 mỹ phẩm'],
    ['9304', 'ca anh em Chương 93 thiết bị phóng điện'],
    ['040900', 'ca ngược phân nhóm 00 có thật'],
  ]) {
    const r = await get({ hs: ma });
    const j = r._j || {};
    const len = JSON.stringify(j).length;
    const nl = Array.isArray(j.nutLuat) ? j.nutLuat : [];
    const khongLapChu = nl.every((n) => !('nguyenVan' in n) && !('cau' in n));
    const duSieuDuLieu = nl.every((n) => typeof n.id === 'string' && typeof n.tang === 'string' && Boolean(n.lop) && 'nguon' in n && 'trang' in n && 'cha' in n && 'dan' in n);
    check(`#2956 mặc định ?hs=${ma} (${ten}): <= 15.000 ký tự (${len}), 0 lặp nguyenVan/cau trong nutLuat, giữ đủ content và nutLuatDayDu`,
      r._s === 200
      && j.found === true
      && len <= 15000
      && nl.length > 0
      && khongLapChu
      && duSieuDuLieu
      && typeof j.nutLuatDayDu === 'string'
      && j.nutLuatDayDu.includes('full=1')
      && !('gon' in j)
      && typeof j.content === 'string'
      && j.content.length > 20,
      { status: r._s, len, nutCount: nl.length, khongLapChu, duSieuDuLieu, nutLuatDayDu: j.nutLuatDayDu });
  }

  // full=1 và ?id= giữ trọn nguyenVan và cau[]
  for (const [nhan, q] of [
    ['?hs=9616&full=1', { hs: '9616', full: '1' }],
    ['?hs=9616&level=all&full=1', { hs: '9616', level: 'all', full: '1' }],
  ]) {
    const r = await get(q);
    const j = r._j || {};
    const nl = Array.isArray(j.nutLuat) ? j.nutLuat : [];
    check(`#2956 ${nhan}: giữ trọn nguyenVan và mảng cau trong nutLuat`,
      r._s === 200
      && nl.length > 0
      && nl.every((n) => typeof n.nguyenVan === 'string' && n.nguyenVan.length > 0)
      && nl.some((n) => Array.isArray(n.cau) && n.cau.length > 0),
      { status: r._s, nutCount: nl.length });
  }
  const rById9616 = await get({ id: 'nhom:9616:ct:1' });
  check('#2956 ?id=nhom:9616:ct:1: giữ trọn nút gốc có nguyenVan',
    rById9616._s === 200 && rById9616._j?.found === true && typeof rById9616._j?.nut?.nguyenVan === 'string' && rById9616._j.nut.nguyenVan.length > 10,
    rById9616._j);

  // ?gon=1 và ?compact=1 trên /api/notes + ca ngược biên
  for (const [nhan, q] of [
    ['?hs=9616&gon=1', { hs: '9616', gon: '1' }],
    ['?hs=9616&compact=1', { hs: '9616', compact: '1' }],
    ['?hs=96162000&compact=true', { hs: '96162000', compact: 'true' }],
    ['?hs=9616&capDo=nhom&gon=1', { hs: '9616', capDo: 'nhom', gon: '1' }],
  ]) {
    const r = await get(q);
    const j = r._j || {};
    const len = JSON.stringify(j).length;
    check(`#2956 ${nhan}: bật gon=true, ẩn nutLuat, giữ nutLuatDayDu và < 6.500 ký tự (${len})`,
      r._s === 200
      && j.found === true
      && j.gon === true
      && Array.isArray(j.nutLuat)
      && j.nutLuat.length === 0
      && j.nutLuatAn === true
      && typeof j.nutLuatDayDu === 'string'
      && j.nutLuatDayDu.includes('full=1')
      && len < 6500,
      { status: r._s, len, gon: j.gon, nutLen: j.nutLuat?.length, nutLuatAn: j.nutLuatAn });
  }

  const r9616DefRaw = JSON.stringify((await get({ hs: '9616' }))._j);
  const r9616Gon0Raw = JSON.stringify((await get({ hs: '9616', gon: '0' }))._j);
  const r9616Compact0Raw = JSON.stringify((await get({ hs: '9616', compact: '0' }))._j);
  check('#2956 ca ngược ?gon=0 và ?compact=0: trùng từng byte với mặc định',
    r9616Gon0Raw === r9616DefRaw && r9616Compact0Raw === r9616DefRaw);

  const rGonNut1 = await get({ hs: '9616', gon: '1', nutLuat: '1' });
  check('#2956 ca ngược ?gon=1&nutLuat=1: tôn trọng nutLuat=1 tường minh, giữ nutLuat và không đặt gon=true',
    rGonNut1._s === 200 && Array.isArray(rGonNut1._j?.nutLuat) && rGonNut1._j.nutLuat.length > 0 && !('gon' in rGonNut1._j) && !rGonNut1._j.nutLuatAn,
    { nutLen: rGonNut1._j?.nutLuat?.length, gon: rGonNut1._j?.gon, nutLuatAn: rGonNut1._j?.nutLuatAn });

  const rGonFull1 = await get({ hs: '9616', gon: '1', full: '1' });
  check('#2956 ca ngược ?gon=1&full=1: tôn trọng full=1, trả trọn nguyenVan và không đặt gon=true',
    rGonFull1._s === 200 && Array.isArray(rGonFull1._j?.nutLuat) && rGonFull1._j.nutLuat.length > 0 && rGonFull1._j.nutLuat.every((n) => typeof n.nguyenVan === 'string' && n.nguyenVan.length > 0) && !('gon' in rGonFull1._j),
    { nutLen: rGonFull1._j?.nutLuat?.length, gon: rGonFull1._j?.gon });

  // Quét toàn bộ 1.269 nhóm 4 số: 0 nhóm vượt 29.500, 0 lặp nguyenVan/cau, và ít nhất 600 nhóm <= 15.000
  const { napKho } = require('../lib/chu-giai-goc.js');
  const khoToanBieu = napKho();
  const dsNhom4 = [...khoToanBieu.bieuTheoId.keys()]
    .map((id) => /^bieu:(\d{4})$/.exec(id)?.[1])
    .filter(Boolean)
    .sort();
  let soDuoi15k = 0;
  let soVuotTran = 0;
  let soLapChuNut = 0;
  for (const h4 of dsNhom4) {
    const r = await get({ hs: h4 });
    const j = r._j || {};
    const len = JSON.stringify(j).length;
    if (len <= 15000) soDuoi15k += 1;
    if (len > 29500) soVuotTran += 1;
    if ((j.nutLuat || []).some((n) => 'nguyenVan' in n || 'cau' in n)) soLapChuNut += 1;
  }
  check(`#2956 quét đủ ${dsNhom4.length} nhóm 4 số mặc định: 0 vượt 29.500, 0 lặp nguyenVan/cau, và >= 600 nhóm <= 15.000 (thực tế ${soDuoi15k})`,
    dsNhom4.length >= 1200 && soVuotTran === 0 && soLapChuNut === 0 && soDuoi15k >= 600,
    { total: dsNhom4.length, soDuoi15k, soVuotTran, soLapChuNut });

  // Hồi quy truy vấn cấp Chương thuần (?chapter=): không để nutLuat Phần XI/XVI đẩy mất nút Chương
  for (const ch of ['50', '59', '61', '62', '84', '85']) {
    const r = await get({ chapter: ch });
    const j = r._j || {};
    const len = JSON.stringify(j).length;
    const nl = Array.isArray(j.nutLuat) ? j.nutLuat : [];
    const giuNutChuong = nl.length > 0 && nl.every((n) => n.tang === 'CHAPTER') && nl.some((n) => n.id.startsWith(`bieu:${ch}`) || n.id.startsWith(`chuong:${ch}`));
    check(`#2956 ?chapter=${ch}: không bị nút Phần đẩy mất nút Chương (${len} ký tự, ${nl.length} nút CHAPTER, !nutLuatBiRut)`,
      r._s === 200 && j.found === true && len <= 29500 && giuNutChuong && !j.nutLuatBiRut,
      { status: r._s, len, nutCount: nl.length, biRut: j.nutLuatBiRut, tangs: [...new Set(nl.map((n) => n.tang))] });
  }
  const rCh50Len = JSON.stringify((await get({ chapter: '50' }))._j).length;
  check(`#2956 ?chapter=50 gọn dưới 3.000 ký tự (${rCh50Len}), không phình theo 126 nút Phần XI`, rCh50Len < 3000, { rCh50Len });

  const rCh85Phan = await get({ chapter: '85', capDo: 'phan' });
  check('#2956 ?chapter=85&capDo=phan: giữ trọn nút tầng SECTION khi hỏi riêng Phần',
    rCh85Phan._s === 200
    && Array.isArray(rCh85Phan._j?.nutLuat)
    && rCh85Phan._j.nutLuat.length > 0
    && rCh85Phan._j.nutLuat.every((n) => n.tang === 'SECTION'),
    { nutCount: rCh85Phan._j?.nutLuat?.length });

  // #3226: /api/notes?gon=1 phải gọn <= 5.800 ký tự trên ca lớn (84145199, heading=8414, chapter=84) và toàn bộ 1.269 nhóm + 97 chương
  const r8414DefRaw = JSON.stringify((await get({ hs: '84145199' }))._j);
  const r8414Gon0Raw = JSON.stringify((await get({ hs: '84145199', gon: '0' }))._j);
  const r8414Gon1 = await get({ hs: '84145199', gon: '1' });
  const r8414GonLen = JSON.stringify(r8414Gon1._j).length;
  check(`#3226 ?hs=84145199&gon=1 gọn <= 5.800 (${r8414GonLen}), giữ HEADING/SUBHEADING/NATIONAL, và gon=0 khớp từng byte mặc định (${r8414DefRaw.length})`,
    r8414Gon0Raw === r8414DefRaw
    && r8414Gon1._s === 200
    && r8414Gon1._j?.gon === true
    && r8414GonLen <= 5800
    && Array.isArray(r8414Gon1._j?.chain)
    && r8414Gon1._j.chain.some((c) => c.level === 'HEADING' && typeof c.noteVi === 'string' && c.noteVi.length > 100)
    && r8414Gon1._j.chain.some((c) => c.level === 'SUBHEADING' && typeof c.noteVi === 'string' && c.noteVi.length > 0)
    && r8414Gon1._j.chain.some((c) => c.level === 'NATIONAL' && typeof c.noteVi === 'string' && c.noteVi.length > 0)
    && typeof r8414Gon1._j?.dayDu === 'string'
    && r8414Gon1._j.dayDu.includes('full=1'),
    { r8414GonLen, defLen: r8414DefRaw.length });

  for (const [nhan, q] of [
    ['heading=8414&gon=1', { heading: '8414', gon: '1' }],
    ['chapter=84&gon=1', { chapter: '84', gon: '1' }],
    ['hs=84145199&level=all&gon=1', { hs: '84145199', level: 'all', gon: '1' }],
    ['hs=84145199&capDo=nhom_va_phan_nhom&gon=1', { hs: '84145199', capDo: 'nhom_va_phan_nhom', gon: '1' }],
  ]) {
    const r = await get(q);
    const len = JSON.stringify(r._j).length;
    check(`#3226 ${nhan}: <= 5.800 ký tự (${len})`, r._s === 200 && r._j?.gon === true && len <= 5800, { status: r._s, len });
  }

  let vuotGonNhom = 0;
  let maxGonNhom = 0;
  let matHeadingNhom = 0;
  let thieuGapNhom = 0;
  let gap30kCu = 0;
  for (const h4 of dsNhom4) {
    const g = (await get({ hs: h4, gon: '1' }))._j;
    const len = JSON.stringify(g).length;
    if (len > maxGonNhom) maxGonNhom = len;
    if (len > 5800) vuotGonNhom += 1;
    const hEnt = (g?.chain || []).find((e) => e.level === 'HEADING');
    if (hEnt && hEnt.noteVi === null) matHeadingNhom += 1;
    const coCat = (g?.chain || []).some((e) => e.biCatChoVua) || Boolean(g?.contentBiCatChoVua) || Boolean(g?.sen?.biRut);
    if (coCat && g?.coverage?.complete !== false) thieuGapNhom += 1;
    if ((g?.coverage?.gaps || []).some((x) => /30\.000 ký tự/.test(String(x?.description || '')))) gap30kCu += 1;
  }
  const chList = [...khoToanBieu.chuongNodes.keys()].sort();
  let vuotGonChuong = 0;
  let maxGonChuong = 0;
  for (const ch of chList) {
    const len = JSON.stringify((await get({ chapter: ch, gon: '1' }))._j).length;
    if (len > maxGonChuong) maxGonChuong = len;
    if (len > 5800) vuotGonChuong += 1;
  }
  check(`#3226 quét ${dsNhom4.length} nhóm + ${chList.length} chương với ?gon=1: 0 vượt 5.800, 0 xoá trắng HEADING, 0 sót coverage.gaps, 0 dòng ~30.000 cũ`,
    vuotGonNhom === 0 && vuotGonChuong === 0 && matHeadingNhom === 0 && thieuGapNhom === 0 && gap30kCu === 0,
    { vuotGonNhom, maxGonNhom, vuotGonChuong, maxGonChuong, matHeadingNhom, thieuGapNhom, gap30kCu });

  // Ca hồi quy phát hiện từ kiểm toán: 98041500 (HEADING 36 ký tự không bị xoá), 85437050, 29221100 (capDo=phan_nhom), 27101211 (sen.biRut)
  const r9804Gon = (await get({ hs: '98041500', gon: '1' }))._j;
  const h9804 = (r9804Gon?.chain || []).find((e) => e.level === 'HEADING');
  const r8543Gon = (await get({ hs: '85437050', gon: '1' }))._j;
  const h8543 = (r8543Gon?.chain || []).find((e) => e.level === 'HEADING');
  const r2922Sub = (await get({ hs: '29221100', capDo: 'phan_nhom', gon: '1' }))._j;
  const r2710Sen = (await get({ hs: '27101211', capDo: 'phan_nhom', gon: '1' }))._j;
  check('#3226 ca hồi quy 98041500/85437050/29221100/27101211 với ?gon=1: giữ HEADING.noteVi và đủ coverage.complete=false khi cắt SUBHEADING/SEN/SECTION',
    typeof h9804?.noteVi === 'string' && h9804.noteVi.length > 20 && !h9804.biCatChoVua
    && typeof h8543?.noteVi === 'string' && h8543.noteVi.length > 100
    && JSON.stringify(r8543Gon).length <= 5800
    && r2922Sub?.coverage?.complete === false && (r2922Sub?.coverage?.gaps || []).length > 0
    && (r2710Sen?.sen?.biRut ? r2710Sen?.coverage?.complete === false && (r2710Sen?.coverage?.gaps || []).some((x) => x.tang === 'SEN') : true),
    { h9804Len: h9804?.noteVi?.length, h8543Len: h8543?.noteVi?.length, r2922Complete: r2922Sub?.coverage?.complete, r2710Gaps: r2710Sen?.coverage?.gaps });

  // Ca hồi quy liên kết dayDu / sen.dayDu / gaps trên nhánh capDo phải trả HTTP 200 (không phát sinh &level=<capDo> gây 404)
  for (const [nhan, q] of [
    ['hs=84145199&capDo=nhom_va_phan_nhom&gon=1', { hs: '84145199', capDo: 'nhom_va_phan_nhom', gon: '1' }],
    ['hs=29221100&capDo=phan_nhom&gon=1', { hs: '29221100', capDo: 'phan_nhom', gon: '1' }],
    ['hs=27101211&capDo=phan_nhom&gon=1', { hs: '27101211', capDo: 'phan_nhom', gon: '1' }],
    ['chapter=85&capDo=phan&gon=1', { chapter: '85', capDo: 'phan', gon: '1' }],
  ]) {
    const r = (await get(q))._j;
    const links = [
      r?.dayDu,
      r?.sen?.dayDu,
      ...(r?.coverage?.gaps || []).flatMap((g) => String(g?.description || '').match(/\/api\/notes\?[^\s.]+/g) || []),
    ].filter(Boolean);
    let loiLink = null;
    for (const u of links) {
      const qs = Object.fromEntries(new URL(`https://local${u}`).searchParams.entries());
      const f = await get(qs);
      if (f._s !== 200 || f._j?.found !== true || ('level' in qs && qs.level === q.capDo)) {
        loiLink = { u, status: f._s, found: f._j?.found };
        break;
      }
    }
    check(`#3226 liên kết dayDu/gaps của ${nhan} đều mở được HTTP 200 (${links.length} link)`, !loiLink && links.length > 0, loiLink || { links });
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
