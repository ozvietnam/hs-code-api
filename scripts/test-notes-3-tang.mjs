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
/** Cỡ phản hồi để so với trần. Lưu ý độ phủ (coverage.caveats) không tính vào trần, đổi lại tự nó phải ngắn: tối đa 200 ký tự.
 *  Dòng chỉ đường baoGom ({loai:'baoGom', cachLay}, #3355) cũng không tính vào trần, đổi lại không được mang thêm trường nào. */
function coTran(j) {
  const luuY = JSON.stringify(j?.coverage?.caveats || []).length - 2;
  if (luuY > 200) return Infinity;
  const chiDuong = (j?.boMuc || []).find((b) => b.loai === 'baoGom');
  if (chiDuong && Object.keys(chiDuong).some((k) => k !== 'loai' && k !== 'cachLay')) return Infinity;
  const phanChiDuong = chiDuong ? JSON.stringify(chiDuong).length + (j.boMuc.length > 1 ? 1 : '"boMuc":[],'.length) : 0;
  return JSON.stringify(j).length - luuY - phanChiDuong;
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
    check(`#2956/#3226 ${nhan}: bật gon=true, trả lát sổ tay (loaiTru), giữ link dayDu và <= 5.800 ký tự (${len})`,
      r._s === 200
      && j.found === true
      && j.gon === true
      && Array.isArray(j.loaiTru)
      && typeof j.dayDu === 'string'
      && j.dayDu.includes('full=1')
      && len <= 5800,
      { status: r._s, len, gon: j.gon, keys: Object.keys(j) });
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
    const len = coTran(j);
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

  // #3226: /api/notes?gon=1 trả lát sổ tay (không cắt giữa câu), giữ trọn vẹn loaiTru trên toàn bộ sổ tay, có boMuc và ca ngược chuaCoSoTay
  const { loadSoTay } = require('../lib/so-tay-gates.js');
  const { taoPhanHoiNotesGon } = require('../lib/notes-gon.js');
  const fs = require('node:fs');

  const r8414DefRaw = JSON.stringify((await get({ hs: '84145199' }))._j);
  const r8414Gon0Raw = JSON.stringify((await get({ hs: '84145199', gon: '0' }))._j);
  const r8414Gon1 = await get({ hs: '84145199', gon: '1' });
  const r8414GonLen = JSON.stringify(r8414Gon1._j).length;
  check(`#3226 ?hs=84145199&gon=1 lát sổ tay <= 5.800 (${r8414GonLen}), đủ loaiTru/phamVi/tieuChi6/dong8, không cắt câu, gon=0 khớp mặc định`,
    r8414Gon0Raw === r8414DefRaw
    && r8414Gon1._s === 200
    && r8414Gon1._j?.gon === true
    && r8414GonLen <= 5800
    && Array.isArray(r8414Gon1._j?.loaiTru)
    && r8414Gon1._j.loaiTru.length === (loadSoTay('8414')?.loaiTru?.length || 0)
    && Boolean(r8414Gon1._j?.phamVi?.trich)
    && Array.isArray(r8414Gon1._j?.tieuChi6) && r8414Gon1._j.tieuChi6.length > 0
    && Array.isArray(r8414Gon1._j?.dong8) && r8414Gon1._j.dong8.length > 0
    && !JSON.stringify(r8414Gon1._j).includes('rút gọn gon=1')
    && typeof r8414Gon1._j?.dayDu === 'string' && r8414Gon1._j.dayDu.includes('full=1'),
    { r8414GonLen, keys: Object.keys(r8414Gon1._j || {}) });

  // Quét 6 mã hồi quy mà bản cắt chữ cũ làm rơi mệnh đề loại trừ (GD audit): phải giữ trọn vẹn loaiTru + không cắt câu
  for (const ma of ['84145199', '85365099', '85159090', '73181510', '85166010', '94052190']) {
    const st = loadSoTay(ma.slice(0, 4));
    const res = (await get({ hs: ma, gon: '1' }))._j;
    const raw = JSON.stringify(res);
    const giuDuLt = Array.isArray(res?.loaiTru)
      && res.loaiTru.length === (st?.loaiTru?.length || 0)
      && (st?.loaiTru || []).every((e, i) => res.loaiTru[i]?.sangNhom === e.sangNhom && res.loaiTru[i]?.trich === e.trich);
    const boKhongChuaLt = !(res?.boMuc || []).some((b) => b.loai === 'loaiTru');
    check(`#3226 ca hồi quy ${ma}?gon=1 giữ đủ ${st?.loaiTru?.length || 0}/${st?.loaiTru?.length || 0} loaiTru nguyên văn (${raw.length} ký tự)`,
      res?.gon === true && giuDuLt && boKhongChuaLt && !raw.includes('rút gọn gon=1'),
      { len: raw.length, lt: res?.loaiTru?.length, stLt: st?.loaiTru?.length, boMuc: res?.boMuc });
  }

  for (const [nhan, q] of [
    ['heading=8414&gon=1', { heading: '8414', gon: '1' }],
    ['chapter=84&gon=1', { chapter: '84', gon: '1' }],
    ['hs=84145199&level=all&gon=1', { hs: '84145199', level: 'all', gon: '1' }],
    ['hs=84145199&capDo=nhom_va_phan_nhom&gon=1', { hs: '84145199', capDo: 'nhom_va_phan_nhom', gon: '1' }],
  ]) {
    const r = await get(q);
    const len = JSON.stringify(r._j).length;
    check(`#3226 ${nhan}: <= 5.800 ký tự (${len}) và không cắt chữ`,
      r._s === 200 && r._j?.gon === true && len <= 5800 && !JSON.stringify(r._j).includes('rút gọn gon=1'),
      { status: r._s, len });
  }

  // Quét toàn bộ nhóm sổ tay có trên đĩa + toàn bộ nhóm trong biểu thuế (1.269 nhóm)
  const soTayNhom = fs.readdirSync('data/so-tay')
    .map((f) => /^(\d{4})\.json$/.exec(f)?.[1])
    .filter(Boolean)
    .sort();
  let thieuLoaiTru = 0;
  let catCauChu = 0;
  let loiBoMucLink = 0;
  let maxGonSoTay = 0;
  let vuotTranDoLoaiTru = 0;
  let vuotTranKhongPhaiLoaiTru = 0;
  for (const h4 of soTayNhom) {
    const st = loadSoTay(h4);
    const g = (await get({ hs: h4, gon: '1' }))._j;
    const raw = JSON.stringify(g);
    if (raw.length > maxGonSoTay) maxGonSoTay = raw.length;
    if (raw.includes('rút gọn gon=1')) catCauChu += 1;
    const stLt = st?.loaiTru || [];
    const okLt = Array.isArray(g?.loaiTru)
      && g.loaiTru.length === stLt.length
      && stLt.every((e, idx) => (!e.sangNhom || g.loaiTru[idx]?.sangNhom === e.sangNhom)
        && (!e.trich || g.loaiTru[idx]?.trich === e.trich));
    if (!okLt) thieuLoaiTru += 1;
    if (coTran(g) > 5800) {
      if ((g?.boMuc || []).some((b) => ['phamVi', 'dieuKienVao', 'baoGom', 'tieuChi6', 'dong8', 'chuGiaiChuongPhan'].includes(b.loai))
        && !g?.phamVi && !g?.dieuKienVao && !g?.baoGom && !g?.tieuChi6 && !g?.dong8 && !g?.chuGiaiChuongPhan) {
        vuotTranDoLoaiTru += 1;
      } else {
        vuotTranKhongPhaiLoaiTru += 1;
      }
    }
    for (const b of g?.boMuc || []) {
      if (b.cachLay) {
        const qs = Object.fromEntries(new URL(`https://local${b.cachLay}`).searchParams.entries());
        const f = await get(qs);
        if (f._s !== 200 || f._j?.found !== true) loiBoMucLink += 1;
      }
    }
  }
  check(`#3226 quét TOÀN BỘ ${soTayNhom.length} nhóm sổ tay với ?gon=1: 0 rơi/cắt loaiTru, 0 cắt chữ, 0 link boMuc hỏng, 0 vượt trần ngoài trường hợp riêng loaiTru (${vuotTranDoLoaiTru} nhóm chỉ giữ trọn loaiTru, max=${maxGonSoTay})`,
    soTayNhom.length >= 1269 && thieuLoaiTru === 0 && catCauChu === 0 && loiBoMucLink === 0 && vuotTranKhongPhaiLoaiTru === 0,
    { soTayNhom: soTayNhom.length, thieuLoaiTru, catCauChu, loiBoMucLink, vuotTranDoLoaiTru, vuotTranKhongPhaiLoaiTru, maxGonSoTay });

  // #3370: lưu ý "kho chưa có phụ lục…" không được làm mất mục hay nút luật nào của câu trả lời, cũng không đổi coverage.complete.
  {
    const g3301 = (await get({ hs: '3301', gon: '1' }))._j;
    const d4414 = (await get({ heading: '4414' }))._j;
    check('#3370 33.01 bản gọn có lưu ý mà vẫn giữ mục dong8 và coverage.complete; 44.14 vẫn đủ 35 nút luật', g3301.coverage.caveats.length === 1 && Array.isArray(g3301.dong8) && g3301.dong8.length > 0 && g3301.coverage.complete === true && d4414.coverage.caveats.length === 1 && d4414.nutLuat.length === 35 && d4414.coverage.complete === true, { mucGon: Object.keys(g3301), soNut: d4414.nutLuat.length });
  }

  // Quét toàn bộ 97 chương (?chapter=NN&gon=1) + ?chapter=NN&capDo=day_du&gon=1 + ?hs=<ma>&level=SECTION&gon=1: không rỗng chain, không giả chuaCoSoTay, không link 404
  const chList = [...khoToanBieu.chuongNodes.keys()].sort();
  let vuotGonChuong = 0;
  let maxGonChuong = 0;
  let catChuChuong = 0;
  let rongChainDayDu = 0;
  let loiLinkDayDu = 0;
  let giaChuaSoTay = 0;
  let rongLevelSection = 0;
  for (const ch of chList) {
    const g = (await get({ chapter: ch, gon: '1' }))._j;
    const raw = JSON.stringify(g);
    if (raw.length > maxGonChuong) maxGonChuong = raw.length;
    if (coTran(g) > 5800) vuotGonChuong += 1;
    if (raw.includes('rút gọn gon=1')) catChuChuong += 1;

    const gDayDu = (await get({ chapter: ch, capDo: 'day_du', gon: '1' }))._j;
    if (gDayDu?.chuaCoSoTay) giaChuaSoTay += 1;
    if (!Array.isArray(gDayDu?.chain) || gDayDu.chain.length === 0 || coTran(gDayDu) > 5800) rongChainDayDu += 1;
    for (const u of [gDayDu?.dayDu, ...(gDayDu?.boMuc || []).map((b) => b.cachLay)].filter(Boolean)) {
      const f = await get(Object.fromEntries(new URL(`https://local${u}`).searchParams.entries()));
      if (f._s !== 200 || !f._j?.found) loiLinkDayDu += 1;
    }

    const maMau = dsNhom4.find((h) => h.startsWith(ch.padStart(2, '0')));
    if (maMau && ch !== '98') {
      const gSec = (await get({ hs: maMau, level: 'SECTION', gon: '1' }))._j;
      if (!Array.isArray(gSec?.chain) || gSec.chain.length === 0 || JSON.stringify(gSec).length > 5800) rongLevelSection += 1;
    }
  }
  check(`#3226 quét ${chList.length} chương (?chapter=NN, ?capDo=day_du, ?level=SECTION với ?gon=1): 0 vượt 5.800 (max=${maxGonChuong}), 0 rỗng chain, 0 chuaCoSoTay giả, 0 link 404, 0 cắt chữ`,
    vuotGonChuong === 0 && catChuChuong === 0 && rongChainDayDu === 0 && giaChuaSoTay === 0 && loiLinkDayDu === 0 && rongLevelSection === 0,
    { vuotGonChuong, maxGonChuong, catChuChuong, rongChainDayDu, giaChuaSoTay, loiLinkDayDu, rongLevelSection });

  // Ca ngược: nhóm chưa có sổ tay -> trả nguyên chú giải nhóm (KHÔNG cắt) + chuaCoSoTay: true
  const full8536 = (await get({ hs: '85365099', full: '1' }))._j;
  const fullH8536 = (full8536?.chain || []).find((e) => e.level === 'HEADING');
  const chuaCo8536 = taoPhanHoiNotesGon({
    payloadGoc: full8536,
    maMucTieu: '85365099',
    chapNum: '85',
    fullUrl: '/api/notes?hs=85365099&full=1',
    urlMucBase: '/api/notes?hs=85365099',
    headingFullUrl: '/api/notes?hs=85365099&level=HEADING&full=1',
    chapterFullUrl: '/api/notes?hs=85365099&level=CHAPTER&full=1',
    coverageGoc: full8536?.coverage || null,
    taiSoTay: () => null,
  });
  const gotH8536 = (chuaCo8536?.chain || []).find((e) => e.level === 'HEADING');
  check('#3226 ca ngược nhóm chưa có sổ tay (85365099): bật chuaCoSoTay=true, giữ nguyên toàn văn chú giải nhóm không cắt và đưa Chương/Phần vào boMuc',
    chuaCo8536?.gon === true
    && chuaCo8536?.chuaCoSoTay === true
    && Boolean(gotH8536?.noteVi) && gotH8536.noteVi === fullH8536?.noteVi && !gotH8536?.biCatChoVua
    && (chuaCo8536?.boMuc || []).some((b) => b.loai === 'chuGiaiChuong')
    && chuaCo8536?.coverage?.complete === false,
    { chuaCoSoTay: chuaCo8536?.chuaCoSoTay, hMatch: gotH8536?.noteVi === fullH8536?.noteVi, boMuc: chuaCo8536?.boMuc });

  // Kiểm gọi lại đúng mục trong boMuc qua ?gon=1&muc=... và ?muc lạ trả 400 (liệt kê đủ MUC_HOP_LE gồm baoGom)
  const r8536MucDong8 = await get({ hs: '85365099', gon: '1', muc: 'dong8' });
  const rMucLa = await get({ hs: '85365099', gon: '1', muc: 'khongTonTai' });
  check('#3226 ?hs=85365099&gon=1&muc=dong8 trả đúng 12 dòng phân nhóm và ?muc lạ trả 400 (kèm baoGom)',
    r8536MucDong8._s === 200
    && r8536MucDong8._j?.gon === true
    && Array.isArray(r8536MucDong8._j?.dong8) && r8536MucDong8._j.dong8.length === 12
    && !('loaiTru' in r8536MucDong8._j)
    && rMucLa._s === 400 && rMucLa._j?.error === 'INVALID_MUC' && /baoGom/.test(rMucLa._j?.message || ''),
    { dong8Len: r8536MucDong8._j?.dong8?.length, errStatus: rMucLa._s, errMsg: rMucLa._j?.message });

  // Các trường hợp capDo + ?gon=1 khác + liên kết HTTP 200
  for (const [nhan, q] of [
    ['hs=84145199&capDo=nhom_va_phan_nhom&gon=1', { hs: '84145199', capDo: 'nhom_va_phan_nhom', gon: '1' }],
    ['hs=29221100&capDo=phan_nhom&gon=1', { hs: '29221100', capDo: 'phan_nhom', gon: '1' }],
    ['hs=27101211&capDo=phan_nhom&gon=1', { hs: '27101211', capDo: 'phan_nhom', gon: '1' }],
    ['chapter=85&capDo=phan&gon=1', { chapter: '85', capDo: 'phan', gon: '1' }],
  ]) {
    const r = (await get(q))._j;
    const links = [
      r?.dayDu,
      ...(r?.boMuc || []).map((b) => b.cachLay),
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
    check(`#3226 liên kết dayDu/boMuc của ${nhan} đều mở được HTTP 200 (${links.length} link) và <= 5.800`,
      !loiLink && links.length > 0 && JSON.stringify(r).length <= 5800,
      loiLink || { len: JSON.stringify(r).length, links });
  }

  // #3355 Phần A: bản gọn ?gon=1 trả thêm danh sách "bao gồm" nguyên văn từ kho luật gốc (hoặc dẫn ?muc=baoGom khi chật trần)
  {
    const g8310 = await get({ heading: '8310', gon: '1' });
    const g8310Hs = await get({ hs: '83100000', gon: '1' });
    const g8310Muc = await get({ hs: '83100000', gon: '1', muc: 'baoGom' });
    const raw8310 = JSON.stringify(g8310._j);
    check('#3355 ?heading=8310&gon=1 và ?hs=83100000&gon=1 có baoGom nguyên văn ("biển cấm", "nhom:8310:ct:4"), <= 5.800 ký tự, không lẫn loại trừ',
      g8310._s === 200 && g8310Hs._s === 200
      && raw8310.length <= 5800 && JSON.stringify(g8310Hs._j).length <= 5800
      && Array.isArray(g8310._j?.baoGom) && g8310._j.baoGom.length === 5
      && g8310._j.baoGom.some((x) => x.nguon === 'nhom:8310:ct:4' && /biển cấm/.test(x.trich))
      && g8310Hs._j?.baoGom?.length === 5
      && g8310Muc._s === 200 && Array.isArray(g8310Muc._j?.baoGom) && g8310Muc._j.baoGom.length === 5 && !('loaiTru' in g8310Muc._j),
      { len: raw8310.length, bgCount: g8310._j?.baoGom?.length, mucKeys: Object.keys(g8310Muc._j || {}) });

    const g9027 = await get({ hs: '90278900', gon: '1' });
    const boBg9027 = (g9027._j?.boMuc || []).find((b) => b.loai === 'baoGom');
    const qs9027 = boBg9027 ? Object.fromEntries(new URL(`https://local${boBg9027.cachLay}`).searchParams.entries()) : null;
    const g9027Bg = qs9027 ? await get(qs9027) : null;
    check('#3355 ?hs=90278900&gon=1 giữ trần <= 5.800 và trỏ boMuc baoGom -> ?gon=1&muc=baoGom trả đủ mục nguyên văn',
      g9027._s === 200 && JSON.stringify(g9027._j).length <= 5800
      && Boolean(boBg9027) && g9027Bg?._s === 200 && Array.isArray(g9027Bg?._j?.baoGom) && g9027Bg._j.baoGom.length > 40,
      { len: JSON.stringify(g9027._j).length, boBg9027, bgCount: g9027Bg?._j?.baoGom?.length });

    const g3824 = await get({ hs: '38249999', gon: '1' });
    const g3824Bg = await get({ hs: '38249999', gon: '1', muc: 'baoGom' });
    check('#3355 nhóm có danh sách dài nhất (3824): ?gon=1 chỉ giữ trọn loaiTru (đẩy baoGom sang boMuc) và ?gon=1&muc=baoGom <= 29.500 giữ đủ 59 mục',
      g3824._s === 200 && !('baoGom' in (g3824._j || {}))
      && (g3824._j?.boMuc || []).some((b) => b.loai === 'baoGom')
      && g3824Bg._s === 200 && JSON.stringify(g3824Bg._j).length <= 29500
      && Array.isArray(g3824Bg._j?.baoGom) && g3824Bg._j.baoGom.length >= 50,
      { len: JSON.stringify(g3824._j).length, bgLen: JSON.stringify(g3824Bg._j).length, bgCount: g3824Bg._j?.baoGom?.length });

    const gSub = await get({ hs: '90278900', capDo: 'phan_nhom', gon: '1' });
    check('#3355 ca ngược capDo=phan_nhom không gắn mục baoGom của tầng nhóm (dù nhóm có baoGom)',
      gSub._s === 200 && !('baoGom' in (gSub._j || {})) && !(gSub._j?.boMuc || []).some((b) => b.loai === 'baoGom'),
      { keys: Object.keys(gSub._j || {}) });

    // #3355 (soát gd-hs-code-api 01/01/2027): baoGom là mục minh hoạ, không được đẩy mục nào khác ra boMuc.
    // Đối chứng trên đủ 1.269 nhóm: bỏ phần baoGom (nội tuyến hoặc dòng chỉ đường) thì phải trùng từng byte với bản gọn dựng không có baoGom (đúng như main).
    const { taoLatSoTayGon } = require('../lib/notes-gon.js');
    const { notesCoverage } = require('../lib/notes-coverage.js');
    let lechMain = 0;
    let chiDuongThua = 0;
    const viDuLech = [];
    for (const h4 of soTayNhom) {
      const chung = {
        maMucTieu: h4,
        st: loadSoTay(h4),
        fullUrl: `/api/notes?hs=${h4}&full=1`,
        urlMucBase: `/api/notes?hs=${h4}`,
        coverageGoc: notesCoverage(h4),
      };
      const moi = taoLatSoTayGon(chung);
      const goc = taoLatSoTayGon({ ...chung, layBaoGom: () => [] });
      const boBg = { ...moi };
      delete boBg.baoGom;
      const chiDuong = (moi.boMuc || []).filter((b) => b.loai === 'baoGom');
      if (chiDuong.some((b) => Object.keys(b).join(',') !== 'loai,cachLay')) chiDuongThua += 1;
      if (chiDuong.length) {
        boBg.boMuc = moi.boMuc.filter((b) => b.loai !== 'baoGom');
        if (boBg.boMuc.length === 0) delete boBg.boMuc;
      }
      if (JSON.stringify(boBg) !== JSON.stringify(goc)) {
        lechMain += 1;
        if (viDuLech.length < 5) viDuLech.push(h4);
      }
    }
    const g8482 = (await get({ heading: '8482', gon: '1' }))._j;
    const g8431 = (await get({ heading: '8431', gon: '1' }))._j;
    check(`#3355 quét ${soTayNhom.length} nhóm: thêm baoGom không làm mục nào khác rời bản gọn (0 lệch so với bản không baoGom), dòng chỉ đường chỉ có loai + cachLay; 8482 giữ chuGiaiChuongPhan, 8431 giữ phamVi`,
      lechMain === 0 && chiDuongThua === 0
      && Array.isArray(g8482?.chuGiaiChuongPhan) && g8482.chuGiaiChuongPhan.length > 0
      && Boolean(g8431?.phamVi),
      { lechMain, chiDuongThua, viDuLech, k8482: Object.keys(g8482 || {}), k8431: Object.keys(g8431 || {}) });
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
