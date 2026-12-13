#!/usr/bin/env node
// scripts/test-chuong-98-luat-goc.mjs — Cổng kiểm số hoá Chú giải Chương 98 (#2748) trong data/luat-goc/.
// Tất định, không mạng, không AI, không đụng data/oz-export/.
import './test-isolate-data.mjs';
import { createRequire } from 'node:module';
import { doc, boKiem } from './lib-luat.mjs';
import { kiemKho } from './kiem-luat-goc.mjs';
import { kiemCau } from './luat-goc/cau.mjs';

const require = createRequire(import.meta.url);
process.env.HS_API_TOKEN = process.env.HS_API_TOKEN || 'test-c98-token';

const { nap, chu, ghim, chaCua } = require('../lib/tri-thuc/ghim-toa-do.js');
const { napKho, layChuong, kiemDoPhuKhoGoc } = require('../lib/chu-giai-goc.js');
const { phaiDoc } = require('../lib/do-thi/phai-doc.js');
const notesHandler = require('../api/notes.js');

const { kiem, xong } = boKiem('test-chuong-98-luat-goc');

function goiNotes(query) {
  let status = 0;
  let body = null;
  const headers = {};
  const req = {
    method: 'GET',
    url: '/api/notes',
    query,
    headers: { authorization: `Bearer ${process.env.HS_API_TOKEN}` },
  };
  const res = {
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
    getHeader(k) { return headers[String(k).toLowerCase()]; },
    status(c) { status = c; return res; },
    json(p) { body = p; return res; },
    end() { return res; },
  };
  notesHandler(req, res);
  return { status, body };
}

const dongChuong = doc('data/luat-goc/chuong.jsonl').split('\n').filter((x) => x.trim());
const nutChuong98 = dongChuong.map((l) => JSON.parse(l)).filter((n) => n.id.startsWith('chuong:98'));

kiem('chuong.jsonl có đủ 42 nút chuong:98*', nutChuong98.length === 42, `thực tế=${nutChuong98.length}`);

const kqKho = kiemKho('chuong', dongChuong);
kiem('kiemKho(chuong) đạt 0 lỗi sau khi thêm Chương 98', kqKho.loi.length === 0, kqKho.loi.slice(0, 5).join(' | '));

const dongCau98 = doc('data/luat-goc/cau/chuong.jsonl')
  .split('\n')
  .filter((x) => x.trim())
  .filter((l) => JSON.parse(l).id.startsWith('chuong:98'));
const kqCau98 = kiemCau(nutChuong98.map((n) => JSON.stringify(n)), dongCau98);
kiem('cau/chuong.jsonl phủ khít 100 phần trăm nút chuong:98*', kqCau98.length === 0 && dongCau98.length >= 200, `lỗi=${kqCau98.length}, câu=${dongCau98.length}`);

nap();
const nutBatBuoc = [
  'chuong:98',
  'chuong:98:cg:1',
  'chuong:98:cg:1:1',
  'chuong:98:cg:1:1:a',
  'chuong:98:cg:1:1:b',
  'chuong:98:cg:1:2',
  'chuong:98:cg:1:3',
  'chuong:98:cg:1:4',
  'chuong:98:cg:1:5',
  'chuong:98:cg:1:6',
  'chuong:98:cg:1:7',
  'chuong:98:cg:1:8',
  'chuong:98:cg:1:9',
  'chuong:98:cg:2',
  'chuong:98:cg:2:1',
  'chuong:98:cg:2:2',
  'chuong:98:cg:2:2:a',
  'chuong:98:cg:2:2:b',
  'chuong:98:cg:2:2:b:1',
  'chuong:98:cg:2:2:b:1:1',
  'chuong:98:cg:2:2:b:1:2',
  'chuong:98:cg:2:2:b:2',
  'chuong:98:cg:2:2:b:3',
  'chuong:98:cg:2:2:b:4',
  'chuong:98:cg:2:2:b:5',
  'chuong:98:cg:2:2:b:5:1',
  'chuong:98:cg:2:2:b:5:2',
  'chuong:98:cg:2:2:b:5:3',
  'chuong:98:cg:2:2:b:5:4',
  'chuong:98:cg:2:2:b:6',
  'chuong:98:cg:2:2:b:7',
  'chuong:98:cg:2:2:b:8',
  'chuong:98:cg:2:2:b:9',
  'chuong:98:cg:2:2:b:9:1',
  'chuong:98:cg:2:2:b:9:2',
  'chuong:98:cg:2:2:b:10',
  'chuong:98:cg:2:2:b:10:1',
  'chuong:98:cg:2:2:b:10:2',
  'chuong:98:cg:2:2:b:11',
  'chuong:98:cg:2:2:b:11:1',
  'chuong:98:cg:2:2:b:11:2',
  'chuong:98:cg:2:2:b:12',
];
kiem(
  'ghim-toa-do: đọc đủ cả 42 nút Khoản 1 (1.1..1.9) và Khoản 2 (2.1..2.2, b.1..b.12)',
  nutBatBuoc.every((id) => {
    const v = chu(id);
    return typeof v === 'string' && v.length > 0 && !/CÔNG BÁO\/Số|-- \d+ of 95 --/.test(v);
  }),
);

kiem(
  'ghim-toa-do: chu("chuong:98:cg:1:1") đọc đúng nguyên văn quy định CKD ô tô và cha là chuong:98:cg:1',
  /Bộ linh kiện CKD của ô tô/.test(chu('chuong:98:cg:1:1') || '')
    && chaCua('chuong:98:cg:1:1') === 'chuong:98:cg:1',
);

const g12 = ghim('chuong:98:cg:1:2', 'điểm f khoản 1 Chú giải đầu Chương 72 thuộc Mục I Phụ lục II');
const g18 = ghim('chuong:98:cg:1:8', 'QCVN 63:2012/BTTTT');
const g22a = ghim('chuong:98:cg:2:2:a', 'không phân loại vào nhóm 87.05');
const g22b4 = ghim('chuong:98:cg:2:2:b:4', 'FAA (Mỹ), EASA (Châu Âu), CAAV form 1 (Việt Nam)');
kiem('ghim() khớp nguyên văn các đoạn đặc thù Chương 98', g12.ok && g18.ok && g22a.ok && g22b4.ok);

const nghia98 = doc('data/luat-goc/nghia-canh/chuong.jsonl')
  .split('\n')
  .filter((x) => x.trim())
  .map((l) => JSON.parse(l))
  .filter((e) => e.tu.startsWith('chuong:98'));
kiem(
  'nghia-canh/chuong.jsonl có cạnh dẫn chiếu sang chuong:72 và loại sang bieu:8703/8704, không gắn LOAI_SANG vào bieu:8705 khi bị phủ định',
  nghia98.some((e) => e.tu.startsWith('chuong:98:cg:1:2') && e.den === 'chuong:72')
    && nghia98.some((e) => e.tu === 'chuong:98:cg:2:2:a#5' && e.den === 'bieu:8703' && e.loai === 'LOAI_SANG')
    && !nghia98.some((e) => e.tu === 'chuong:98:cg:2:2:a#5' && e.den === 'bieu:8705' && e.loai === 'LOAI_SANG'),
);

const ch98 = layChuong('98');
const cov98 = kiemDoPhuKhoGoc('98041500');
const pd98 = phaiDoc('98041500');
const mucCh98 = pd98?.trinhTu?.find((b) => b.buoc === 'CHU_GIAI_CHUONG')?.muc || [];
kiem(
  'chu-giai-goc và phai-doc đọc được Chú giải Chương 98 cho mã 98041500',
  Boolean(ch98 && ch98.coChuGiai && ch98.coPhapLy && cov98.complete && mucCh98.some((m) => m.id === 'chuong:98:cg:1:1')),
);

// Hồi quy api/notes cho Chương 98 (!full cắt content vừa SIZE_CAP, giữ nutLuat; full=1 & ?id= trả nguyên văn)
const kho = napKho();
const r9804 = goiNotes({ hs: '98040000' });
const bytes9804 = JSON.stringify(r9804.body).length;
kiem(
  'api/notes?hs=98040000 trả 200, vừa <= 29500, giữ nutLuat > 0 hợp lệ và bật contentBiCatChoVua',
  r9804.status === 200
    && bytes9804 <= 29500
    && Array.isArray(r9804.body?.nutLuat) && r9804.body.nutLuat.length > 0
    && r9804.body.nutLuat.every((n) => typeof n.id === 'string' && kho.theoId.has(n.id))
    && r9804.body?.contentBiCatChoVua === true
    && r9804.body?.coverage?.complete === false
    && r9804.body?.coverage?.gaps?.some((g) => g.id === 'chapter-note-shortened-for-size'),
  JSON.stringify({ status: r9804.status, bytes9804, nutLen: r9804.body?.nutLuat?.length, contentBiCat: r9804.body?.contentBiCatChoVua }),
);

const r9804Full = goiNotes({ hs: '98040000', full: '1' });
const rId11 = goiNotes({ id: 'chuong:98:cg:1:1' });
const rId22b12 = goiNotes({ id: 'chuong:98:cg:2:2:b:12' });
kiem(
  'api/notes?hs=98040000&full=1 và ?id=chuong:98:cg:1:1 / b:12 trả trọn nguyên văn đầy đủ',
  r9804Full.status === 200
    && !r9804Full.body?.contentBiCatChoVua
    && /1\.1\.\s*Bộ linh kiện CKD của ô tô/.test(r9804Full.body?.content || '')
    && /b\.12\)\s*Hàng hóa nhập khẩu là Trứng cá dùng làm giống thuộc nhóm 98\.51/.test(r9804Full.body?.content || '')
    && r9804Full.body?.nutLuat?.some((n) => n.id === 'chuong:98:cg:1:1')
    && r9804Full.body?.nutLuat?.some((n) => n.id === 'chuong:98:cg:2:2:b:12')
    && rId11.status === 200 && rId11.body?.nut?.nguyenVan === chu('chuong:98:cg:1:1')
    && rId22b12.status === 200 && rId22b12.body?.nut?.nguyenVan === chu('chuong:98:cg:2:2:b:12'),
);

// Đối chứng toàn bộ nhóm thuộc Chương 01..97: 0 nhóm bị chạm nhánh cắt Chương mới hay vượt SIZE_CAP
const nhom0197 = [...kho.bieuTheoId.keys()]
  .map((id) => /^bieu:(\d{4})$/.exec(id)?.[1])
  .filter((h4) => h4 && !h4.startsWith('98'))
  .sort();
let biAnhHuong0197 = 0;
for (const h4 of nhom0197) {
  const { status, body } = goiNotes({ hs: `${h4}0000` });
  if (
    status !== 200
    || !body?.found
    || !Array.isArray(body.nutLuat) || body.nutLuat.length === 0
    || body.contentBiCatChoVua === true
    || JSON.stringify(body).length > 30000
    || body.coverage?.gaps?.some((g) => g.id === 'chapter-note-shortened-for-size')
  ) {
    biAnhHuong0197 += 1;
  }
}
kiem(
  `đối chứng Chương 01..97: 0/${nhom0197.length} nhóm bị chạm cắt Chương hay vượt 30.000 ký tự`,
  nhom0197.length >= 1217 && biAnhHuong0197 === 0,
  `nhom0197=${nhom0197.length}, biAnhHuong=${biAnhHuong0197}`,
);

// Ca âm
kiem(
  'CA NGƯỢC: nút không có thật trả null và ghim() trích bịa thất bại',
  chu('chuong:98:cg:1:99') === null
    && ghim('chuong:98:cg:1:1', 'quy định bịa không tồn tại trong Chương 98').ok === false,
);

xong();
