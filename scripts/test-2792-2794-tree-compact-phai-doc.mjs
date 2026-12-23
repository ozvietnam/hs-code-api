#!/usr/bin/env node
import './test-isolate-data.mjs';
/**
 * Issue #2792 (mục 4) & Issue #2794 (mục 4):
 * - GET /api/tree?compact=1 (resource=hs_tree): trả cây gọn kèm mfn dòng 8 số, bỏ phaiDoc/nguon/ghiChu.
 * - phaiDoc() ở chế độ TOM_GON: giữ nguyên văn chuong:39:kq:6..9 (polyme hóa) cho nút Chương 39 chia nhánh
 *   theo kiểu polyme hóa, đồng thời vẫn đảm bảo tổng bytes <= TRAN_BYTES và giữ bất biến cauDau / gomKhaiQuat.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { kiem, xong } = boKiem('test-2792-2794-tree-compact-phai-doc');

delete process.env.HS_API_TOKEN;
const handler = require('../api/dataset.js');
const { phaiDoc, datLai, TRAN_BYTES } = require('../lib/do-thi/phai-doc.js');

const callTree = async (query) => {
  const res = {
    _s: 0,
    _j: null,
    _h: {},
    getHeader(k) { return this._h[k]; },
    setHeader(k, v) { this._h[k] = v; },
    status(c) { this._s = c; return this; },
    json(p) { this._j = p; return this; },
    end() { return this; },
  };
  await handler({ method: 'GET', url: '/api/tree', query: { resource: 'hs_tree', ...query }, headers: {} }, res);
  return {
    status: res._s,
    body: res._j,
    bytes: Buffer.byteLength(JSON.stringify(res._j), 'utf8'),
  };
};

const buocCua = (p, ten) => p?.trinhTu?.find((b) => b.buoc === ten);
const demMuc = (b) => b.muc.reduce((n, m) => n + (Array.isArray(m.gom) ? m.gom.length : 1), 0);

// ── 1. /api/tree mặc định vs compact=1 / compact=true / compact=on ────────────
const r853710Def = await callTree({ hs: '853710' });
const r853710Cmp = await callTree({ hs: '853710', compact: '1' });
const r853710True = await callTree({ hs: '853710', compact: 'true' });
const r853710On = await callTree({ hs: '853710', compact: 'ON' });
const r853710Off = await callTree({ hs: '853710', compact: '0' });

kiem(
  '853710 mặc định giữ nguyên phaiDoc, nguon, ghiChu và không bật compact',
  r853710Def.status === 200
    && Boolean(r853710Def.body.phaiDoc)
    && Boolean(r853710Def.body.nguon)
    && Boolean(r853710Def.body.ghiChu)
    && r853710Def.body.compact === undefined
    && JSON.stringify(r853710Off.body) === JSON.stringify(r853710Def.body),
);

kiem(
  `853710 compact=1 nhỏ hơn 10% bản mặc định (${r853710Def.bytes} B → ${r853710Cmp.bytes} B), bỏ phaiDoc/nguon/ghiChu`,
  r853710Cmp.status === 200
    && r853710Cmp.body.found === true
    && r853710Cmp.body.compact === true
    && r853710Cmp.body.phaiDoc === undefined
    && r853710Cmp.body.nguon === undefined
    && r853710Cmp.body.ghiChu === undefined
    && r853710Cmp.bytes < r853710Def.bytes * 0.1
    && JSON.stringify(r853710True.body) === JSON.stringify(r853710Cmp.body)
    && JSON.stringify(r853710On.body) === JSON.stringify(r853710Cmp.body),
);

const r8537101Cmp = await callTree({ hs: '8537101', compact: '1' });
const con8537101 = Object.fromEntries((r8537101Cmp.body.con || []).map((x) => [x.id, x]));
const con853710 = Object.fromEntries((r853710Cmp.body.con || []).map((x) => [x.id, x]));
kiem(
  '853710 & 8537101 compact=1 gắn mfn đúng biểu thuế cho dòng 8 số (85371012→5, 85371019→15, 85371020→10)',
  con8537101['85371012']?.mfn === '5'
    && con8537101['85371019']?.mfn === '15'
    && con853710['85371020']?.mfn === '10'
    && con853710['85371040']?.mfn === '15'
    && con853710['8537101']?.suyRa === true
    && con853710['8537101']?.mfn === undefined,
);

const r392099Def = await callTree({ hs: '392099' });
const r392099Cmp = await callTree({ hs: '392099', compact: '1' });
const r39209931Def = await callTree({ hs: '39209931' });
const r39209931Cmp = await callTree({ hs: '39209931', compact: 'true' });
const r39209939Def = await callTree({ hs: '39209939' });
const r39209939Cmp = await callTree({ hs: '39209939', compact: '1' });

kiem(
  `392099 / 39209931 / 39209939 compact < 4096 B và < 10% bản mặc định (${r392099Cmp.bytes} / ${r39209931Cmp.bytes} / ${r39209939Cmp.bytes} B)`,
  r392099Cmp.bytes < 4096
    && r392099Cmp.bytes < r392099Def.bytes * 0.1
    && r39209931Cmp.bytes < 4096
    && r39209931Cmp.bytes < r39209931Def.bytes * 0.1
    && r39209939Cmp.bytes < 4096
    && r39209939Cmp.bytes < r39209939Def.bytes * 0.1
    && r39209931Cmp.body.nut.mfn === '6'
    && r39209939Cmp.body.nut.mfn === '6',
);

const r85044090Cmp = await callTree({ hs: '85044090', compact: '1' });
kiem(
  '85044090 (Loại khác) compact=1 vẫn giữ khối loaiKhac cùng mfn dòng 8 số',
  r85044090Cmp.status === 200
    && r85044090Cmp.body.compact === true
    && r85044090Cmp.body.phaiDoc === undefined
    && r85044090Cmp.body.nguon === undefined
    && r85044090Cmp.body.nut.mfn === '0'
    && r85044090Cmp.body.nut.loaiKhac === true
    && r85044090Cmp.body.loaiKhac?.toTienCoTen?.id === '850440',
);

// ── 2. phaiDoc() giữ nguyên văn chuong:39:kq:6..9 trên nhánh polyme hóa ───────
const KQ_POLYME = ['chuong:39:kq:6', 'chuong:39:kq:7', 'chuong:39:kq:8', 'chuong:39:kq:9'];
for (const ma of ['392099', '39209939', '391690']) {
  const p = phaiDoc(ma);
  const pFull = phaiDoc(ma, { dayDu: true });
  const bytes = Buffer.byteLength(JSON.stringify(p), 'utf8');
  const cgc = buocCua(p, 'CHU_GIAI_CHUONG');
  const du4 = KQ_POLYME.every((id) => {
    const m = cgc.muc.find((x) => x.id === id);
    return Boolean(m && m.giuNguyenVanQuyetDinh === true && typeof m.cauDau === 'string' && typeof m.trich === 'string' && m.trich.length > 0);
  });
  const kq8 = cgc.muc.find((x) => x.id === 'chuong:39:kq:8');
  const duCauDau = p.trinhTu.every((b) => b.buoc === 'TEN' || b.muc.every((m) => typeof m.cauDau === 'string'));
  const duTongMuc = p.trinhTu.every((b, i) => demMuc(b) === pFull.trinhTu[i].muc.length);
  kiem(
    `phaiDoc(${ma}) TOM_GON <= TRAN_BYTES (${bytes} B), giữ nguyên văn chuong:39:kq:6..9 và kq:8 chứa poly(oxymethylene) + polyfomandehyde`,
    p.cheDo === 'TOM_GON'
      && bytes <= TRAN_BYTES
      && du4
      && duCauDau
      && duTongMuc
      && /poly\(oxymethylene\)/i.test(kq8?.trich || '')
      && /polyfomandehyde/i.test(kq8?.trich || ''),
  );
}

const apiKq8 = buocCua(r392099Def.body.phaiDoc, 'CHU_GIAI_CHUONG')?.muc.find((x) => x.id === 'chuong:39:kq:8');
kiem(
  'GET /api/tree?hs=392099 (mặc định) trả phaiDoc chứa nguyên văn chuong:39:kq:8 có poly(oxymethylene)',
  Boolean(apiKq8 && apiKq8.giuNguyenVanQuyetDinh === true && /poly\(oxymethylene\)/i.test(apiKq8.trich || '')),
);

// ── 3. Ca ngược: nút không chia nhánh polyme hóa không bật giuNguyenVanQuyetDinh ──
for (const ma of ['392210', '8419']) {
  const p = phaiDoc(ma);
  const coBat = p.trinhTu.some((b) => b.muc.some((m) => m.giuNguyenVanQuyetDinh));
  kiem(`CA NGƯỢC: phaiDoc(${ma}) không bật giuNguyenVanQuyetDinh`, p.cheDo === 'TOM_GON' && !coBat);
}

// ── 4. Kiểm nhánh gomKhaiQuat(gon, giuIds) khi payload vượt TRAN_BYTES ───────
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phai-doc-2792-gom-'));
try {
  const bieuMock = [
    { id: 'bieu:39', loai: 'TEN', cha: null, so: '39', nguyenVan: 'Plastic và các sản phẩm bằng plastic', lop: 'LUAT', nguon: { vanBan: 'Biểu thuế test', ban: '2026', trang: null }, hieuLuc: { tu: '2026-01-01', den: null }, cap: 'CHUONG', gach: null },
    { id: 'bieu:3920', loai: 'TEN', cha: 'bieu:39', so: '39.20', nguyenVan: 'Tấm, phiến, màng, lá và dải khác, bằng plastic', lop: 'LUAT', nguon: { vanBan: 'Biểu thuế test', ban: '2026', trang: null }, hieuLuc: { tu: '2026-01-01', den: null }, cap: 'NHOM', gach: 0 },
    { id: 'bieu:392099', loai: 'TEN', cha: 'bieu:3920', so: '3920.99', nguyenVan: '- - Từ các loại plastic khác', lop: 'LUAT', nguon: { vanBan: 'Biểu thuế test', ban: '2026', trang: null }, hieuLuc: { tu: '2026-01-01', den: null }, cap: 'PHAN_NHOM', gach: 2 },
    { id: 'bieu:3920993', loai: 'TEN', cha: 'bieu:392099', so: null, nguyenVan: '- - - Các sản phẩm polyme trùng hợp và tái sắp xếp khác', lop: 'LUAT', nguon: { vanBan: 'Biểu thuế test', ban: '2026', trang: null }, hieuLuc: { tu: '2026-01-01', den: null }, cap: 'TIEU_DE', gach: 3 },
  ];
  const chuongMock = [
    { id: 'chuong:39:cg:1', loai: 'CHU_GIAI', cha: 'chuong:39', so: '1', nguyenVan: '1. Định nghĩa plastic trong Chương 39.', lop: 'LUAT', nguon: { vanBan: 'HS2022', ban: 'HS2022', trang: 500 }, hieuLuc: { tu: null, den: null } },
  ];
  // Tạo 400 đoạn khái quát để bản TOM_GON > TRAN_BYTES và buộc gọi gomKhaiQuat(gon, giuIds)
  for (let i = 1; i <= 400; i += 1) {
    const text = i === 8
      ? '(2) Sự polyme hóa chuyển vị: ví dụ poly(oxymethylene) hay polyfomandehyde. ' + 'x'.repeat(240)
      : `Đoạn khái quát số ${i} Chương 39 mô tả chi tiết phạm vi áp dụng. ` + 'a'.repeat(220);
    chuongMock.push({
      id: `chuong:39:kq:${i}`,
      loai: 'KHAI_QUAT',
      cha: 'chuong:39',
      so: null,
      nguyenVan: text,
      lop: 'HUONG_DAN',
      nguon: { vanBan: 'HS2022', ban: 'HS2022', trang: 501 + Math.floor(i / 5) },
      hieuLuc: { tu: null, den: null },
    });
  }
  fs.writeFileSync(path.join(tmpDir, 'bieu.jsonl'), `${bieuMock.map((x) => JSON.stringify(x)).join('\n')}\n`);
  fs.writeFileSync(path.join(tmpDir, 'chuong.jsonl'), `${chuongMock.map((x) => JSON.stringify(x)).join('\n')}\n`);

  const pGom = phaiDoc('392099', { thuMuc: tmpDir, dungChiMuc: false });
  const pGomFull = phaiDoc('392099', { thuMuc: tmpDir, dungChiMuc: false, dayDu: true });
  const cgcGom = buocCua(pGom, 'CHU_GIAI_CHUONG');
  const mucGop = cgcGom.muc.find((m) => Array.isArray(m.gom));
  const giuDu4 = KQ_POLYME.every((id) => {
    const m = cgcGom.muc.find((x) => x.id === id);
    return Boolean(m && m.giuNguyenVanQuyetDinh === true && m.trich && !(mucGop?.gom || []).includes(id));
  });
  const tongKhop = pGom.trinhTu.every((b, i) => demMuc(b) === pGomFull.trinhTu[i].muc.length);
  const kq8Gom = cgcGom.muc.find((x) => x.id === 'chuong:39:kq:8');

  kiem(
    'gomKhaiQuat(gon, giuIds): gộp các kq ngoài giuIds nhưng vẫn giữ riêng chuong:39:kq:6..9 nguyên văn và bảo toàn 100% số mục',
    pGom.cheDo === 'TOM_GON'
      && Boolean(mucGop && mucGop.id === 'chuong:39:kq' && mucGop.gom.length === 396)
      && giuDu4
      && tongKhop
      && /poly\(oxymethylene\)/i.test(kq8Gom?.trich || ''),
  );
  datLai();
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// ── 5. Issue #2957 (mục 7): tùy chọn ẩn/tóm tắt phaiDoc và bí danh gon=1 ──────
const phaiDocMod = require('../lib/do-thi/phai-doc.js');
const routesCfg = JSON.parse(fs.readFileSync(path.resolve('routes.json'), 'utf8'));
const coRewriteTree = (routesCfg.rewrites || []).some(
  (r) => r.source === '/api/tree' && r.destination === '/api/dataset?resource=hs_tree',
);

const r7307Def = await callTree({ hs: '7307' });
const r7307Pd1 = await callTree({ hs: '7307', phaiDoc: '1' });
const r7307PdTrue = await callTree({ hs: '7307', phaiDoc: 'true' });
const r7307PdOn = await callTree({ hs: '7307', phaiDoc: 'ON' });
const r7307Pd1Kem0 = await callTree({ hs: '7307', phaiDoc: '1', kemPhaiDoc: '0' });

kiem(
  `7307 mặc định (${r7307Def.bytes} B > 45.000 B) giữ phaiDoc đầy đủ; phaiDoc=1/true/on khớp byte-for-byte`,
  r7307Def.status === 200
    && r7307Def.bytes > 45000
    && Boolean(r7307Def.body.phaiDoc && Array.isArray(r7307Def.body.phaiDoc.trinhTu) && r7307Def.body.phaiDoc.trinhTu.length > 0)
    && r7307Def.body.phaiDocAn === undefined
    && r7307Def.body.phaiDocTomTat === undefined
    && r7307Def.body.phaiDocDayDu === undefined
    && JSON.stringify(r7307Pd1.body) === JSON.stringify(r7307Def.body)
    && JSON.stringify(r7307PdTrue.body) === JSON.stringify(r7307Def.body)
    && JSON.stringify(r7307PdOn.body) === JSON.stringify(r7307Def.body)
    && JSON.stringify(r7307Pd1Kem0.body) === JSON.stringify(r7307Def.body),
);

let soLanGoiPhaiDocKhiAn = 0;
const phaiDocGoc = phaiDocMod.phaiDoc;
let r7307An;
try {
  phaiDocMod.phaiDoc = (...args) => {
    soLanGoiPhaiDocKhiAn += 1;
    return phaiDocGoc(...args);
  };
  r7307An = await callTree({ hs: '7307', phaiDoc: '0' });
} finally {
  phaiDocMod.phaiDoc = phaiDocGoc;
}
const r7307KemFalse = await callTree({ hs: '7307', kemPhaiDoc: 'false' });
const r7307RongKem0 = await callTree({ hs: '7307', phaiDoc: '', kemPhaiDoc: '0' });
const r7307Khong = await callTree({ hs: '7307', phaiDoc: 'khong' });
const r7307Off = await callTree({ hs: '7307', phaiDoc: 'OFF' });
const r7307None = await callTree({ hs: '7307', phaiDoc: 'none' });
const r7307AnRaw = JSON.stringify(r7307An.body);
const urlDayDu7307 = new URL(r7307An.body.phaiDocDayDu, 'http://localhost');
const r7307FollowDayDu = await callTree(Object.fromEntries(urlDayDu7307.searchParams));

kiem(
  `7307 phaiDoc=0 không gọi phaiDoc(), giảm còn ${r7307An.bytes} B (${r7307AnRaw.length} ky tu < 17.000), phaiDocDayDu sống qua routes.json và giữ tenEn/nguon/ghiChu`,
  r7307An.status === 200
    && coRewriteTree
    && soLanGoiPhaiDocKhiAn === 0
    && r7307An.bytes < 20000
    && r7307An.bytes < r7307Def.bytes * 0.35
    && r7307AnRaw.length < 17000
    && r7307An.body.phaiDoc === null
    && r7307An.body.phaiDocAn === true
    && r7307An.body.phaiDocTomTat === undefined
    && r7307An.body.phaiDocDayDu === '/api/tree?hs=7307'
    && urlDayDu7307.pathname === '/api/tree'
    && r7307FollowDayDu.status === 200
    && JSON.stringify(r7307FollowDayDu.body) === JSON.stringify(r7307Def.body)
    && typeof r7307An.body.nut?.tenEn === 'string'
    && r7307An.body.nut.tenEn.length > 0
    && JSON.stringify(r7307An.body.nut) === JSON.stringify(r7307Def.body.nut)
    && JSON.stringify(r7307An.body.duongDan) === JSON.stringify(r7307Def.body.duongDan)
    && JSON.stringify(r7307An.body.cha) === JSON.stringify(r7307Def.body.cha)
    && JSON.stringify(r7307An.body.anhEm) === JSON.stringify(r7307Def.body.anhEm)
    && JSON.stringify(r7307An.body.con) === JSON.stringify(r7307Def.body.con)
    && JSON.stringify(r7307An.body.nguon) === JSON.stringify(r7307Def.body.nguon)
    && r7307An.body.ghiChu === r7307Def.body.ghiChu
    && JSON.stringify(r7307KemFalse.body) === r7307AnRaw
    && JSON.stringify(r7307RongKem0.body) === r7307AnRaw
    && JSON.stringify(r7307Khong.body) === r7307AnRaw
    && JSON.stringify(r7307Off.body) === r7307AnRaw
    && JSON.stringify(r7307None.body) === r7307AnRaw,
);

const r7307Sum = await callTree({ hs: '7307', phaiDoc: 'tom_tat' });
const r7307SumGach = await callTree({ hs: '7307', phaiDoc: 'tom-tat' });
const r7307Summary = await callTree({ hs: '7307', phaiDoc: 'summary' });
const r7307KemSummary = await callTree({ hs: '7307', kemPhaiDoc: 'SUMMARY' });
const r7307SumRaw = JSON.stringify(r7307Sum.body);
const tongMuc7307 = r7307Def.body.phaiDoc.trinhTu.reduce((s, b) => s + (Number.isFinite(b.tong) ? b.tong : demMuc(b)), 0);

kiem(
  `7307 phaiDoc=tom_tat & summary trả chỉ mục cap=4 (${r7307Sum.bytes} B, ${r7307SumRaw.length} ky tu < 17.500), không chứa trich`,
  r7307Sum.status === 200
    && r7307Sum.bytes < 20500
    && r7307Sum.bytes < r7307Def.bytes * 0.35
    && r7307SumRaw.length < 17500
    && r7307Sum.body.phaiDocTomTat === true
    && r7307Sum.body.phaiDocAn === undefined
    && r7307Sum.body.phaiDocDayDu === '/api/tree?hs=7307'
    && r7307Sum.body.phaiDoc?.id === r7307Def.body.phaiDoc.id
    && r7307Sum.body.phaiDoc?.cap === 4
    && r7307Sum.body.phaiDoc?.cheDo === 'TOM_TAT_CHI_MUC'
    && r7307Sum.body.phaiDoc?.soBuoc === r7307Def.body.phaiDoc.trinhTu.length
    && r7307Sum.body.phaiDoc?.soBuoc > 0
    && r7307Sum.body.phaiDoc?.tongMuc === tongMuc7307
    && r7307Sum.body.phaiDoc?.tongMuc === r7307Sum.body.phaiDoc.buoc.reduce((s, b) => s + b.soMuc, 0)
    && r7307Sum.body.phaiDoc?.tongMuc > 0
    && Array.isArray(r7307Sum.body.phaiDoc?.buoc)
    && r7307Sum.body.phaiDoc.buoc.length === r7307Sum.body.phaiDoc.soBuoc
    && r7307Sum.body.phaiDoc?.phaiDocDayDu === '/api/tree?hs=7307'
    && !JSON.stringify(r7307Sum.body.phaiDoc).includes('"trich"')
    && JSON.stringify(r7307SumGach.body) === r7307SumRaw
    && JSON.stringify(r7307Summary.body) === r7307SumRaw
    && JSON.stringify(r7307KemSummary.body) === r7307SumRaw,
);

let r7307SumNull;
try {
  phaiDocMod.phaiDoc = () => null;
  r7307SumNull = await callTree({ hs: '7307', phaiDoc: 'tom_tat' });
} finally {
  phaiDocMod.phaiDoc = phaiDocGoc;
}
kiem(
  '7307 phaiDoc=tom_tat khi phaiDoc() trả null thì trả phaiDoc: null, phaiDocTomTat: true, phaiDocDayDu',
  r7307SumNull.status === 200
    && r7307SumNull.body.phaiDoc === null
    && r7307SumNull.body.phaiDocTomTat === true
    && r7307SumNull.body.phaiDocDayDu === '/api/tree?hs=7307',
);

const r7307Cmp = await callTree({ hs: '7307', compact: '1' });
const r7307Gon1 = await callTree({ hs: '7307', gon: '1' });
const r7307GonTrue = await callTree({ hs: '7307', gon: 'true' });
const r7307GonOn = await callTree({ hs: '7307', gon: 'ON' });
const r7307CmpRongGon1 = await callTree({ hs: '7307', compact: '', gon: '1' });
const r7307Cmp0Gon1 = await callTree({ hs: '7307', compact: '0', gon: '1' });
const r7307CmpRaw = JSON.stringify(r7307Cmp.body);

kiem(
  `7307 gon=1/true/on và compact=&gon=1 khớp byte-for-byte compact=1 (${r7307Cmp.bytes} B, ${r7307CmpRaw.length} ky tu < 12.000)`,
  r7307Cmp.status === 200
    && r7307Cmp.bytes < 15000
    && r7307Cmp.bytes < r7307Def.bytes * 0.25
    && r7307CmpRaw.length < 12000
    && r7307Gon1.body.compact === true
    && JSON.stringify(r7307Gon1.body) === r7307CmpRaw
    && JSON.stringify(r7307GonTrue.body) === r7307CmpRaw
    && JSON.stringify(r7307GonOn.body) === r7307CmpRaw
    && JSON.stringify(r7307CmpRongGon1.body) === r7307CmpRaw
    && JSON.stringify(r7307Cmp0Gon1.body) === JSON.stringify(r7307Def.body),
);

const r73Def = await callTree({ hs: '73' });
const r73An = await callTree({ hs: '73', phaiDoc: '0' });
const r73Sum = await callTree({ hs: '73', phaiDoc: 'tom_tat' });
const khongCoKhoaPhaiDoc = (b) => !('phaiDoc' in b) && !('phaiDocAn' in b) && !('phaiDocTomTat' in b) && !('phaiDocDayDu' in b);

kiem(
  '73 (nút cấp chương 2 số) với phaiDoc=0 & phaiDoc=tom_tat không sinh phaiDoc/phaiDocAn/phaiDocTomTat/phaiDocDayDu',
  r73Def.status === 200
    && r73An.status === 200
    && r73Sum.status === 200
    && khongCoKhoaPhaiDoc(r73Def.body)
    && khongCoKhoaPhaiDoc(r73An.body)
    && khongCoKhoaPhaiDoc(r73Sum.body)
    && JSON.stringify(r73An.body) === JSON.stringify(r73Def.body)
    && JSON.stringify(r73Sum.body) === JSON.stringify(r73Def.body),
);

const r85044090Def = await callTree({ hs: '85044090' });
const r85044090An = await callTree({ hs: '85044090', phaiDoc: '0' });
const r85044090Sum = await callTree({ hs: '85044090', phaiDoc: 'tom_tat' });
const bPhan8504 = (r85044090Sum.body.phaiDoc?.buoc || []).find((b) => b.buoc === 'CHU_GIAI_PHAN');
const bChuong8504 = (r85044090Sum.body.phaiDoc?.buoc || []).find((b) => b.buoc === 'CHU_GIAI_CHUONG');
const tongBuoc8504 = (r85044090Sum.body.phaiDoc?.buoc || []).reduce((s, b) => s + b.soMuc, 0);

kiem(
  `85044090 phaiDoc=0 (${r85044090Def.bytes} B → ${r85044090An.bytes} B) và tom_tat đếm đủ mục gom (tongMuc=310, PHAN=136, CHUONG=74, cap=8)`,
  r85044090An.status === 200
    && r85044090An.body.phaiDoc === null
    && r85044090An.body.phaiDocAn === true
    && r85044090An.body.phaiDocDayDu === '/api/tree?hs=85044090'
    && r85044090An.bytes < 10000
    && r85044090An.bytes < r85044090Def.bytes * 0.2
    && 'tenEn' in r85044090An.body.nut
    && r85044090An.body.duongDan.some((x) => typeof x.tenEn === 'string' && x.tenEn.length > 0)
    && JSON.stringify(r85044090An.body.loaiKhac) === JSON.stringify(r85044090Def.body.loaiKhac)
    && JSON.stringify(r85044090An.body.nguon) === JSON.stringify(r85044090Def.body.nguon)
    && r85044090An.body.ghiChu === r85044090Def.body.ghiChu
    && r85044090Sum.status === 200
    && r85044090Sum.body.phaiDocTomTat === true
    && r85044090Sum.body.phaiDocDayDu === '/api/tree?hs=85044090'
    && r85044090Sum.body.phaiDoc?.cap === 8
    && r85044090Sum.body.phaiDoc?.cheDo === 'TOM_TAT_CHI_MUC'
    && r85044090Sum.body.phaiDoc?.phaiDocDayDu === '/api/tree?hs=85044090'
    && r85044090Sum.body.phaiDoc?.tongMuc === 310
    && bPhan8504?.soMuc === 136
    && bChuong8504?.soMuc === 74
    && r85044090Sum.body.phaiDoc?.tongMuc === tongBuoc8504
    && !JSON.stringify(r85044090Sum.body.phaiDoc).includes('"trich"'),
);

// ── 6. Issue #3086: /api/tree?gon=1 trả theo bậc kế tiếp (không đổ anhEm ở nút có con) ──
const r8536Def = await callTree({ hs: '8536' });
const r8536Gon = await callTree({ hs: '8536', gon: '1' });
const r8536Cmp = await callTree({ hs: '8536', compact: '1' });
const r8536GonRaw = JSON.stringify(r8536Gon.body);
kiem(
  `#3086 tree 8536 gon=1 mở bậc kế tiếp (${r8536Def.bytes} B -> ${r8536Gon.bytes} B, ${r8536GonRaw.length} ky tu < 3.500), bỏ anhEm, giữ soAnhEm và con`,
  r8536Gon.status === 200
    && r8536Gon.body.compact === true
    && r8536GonRaw === JSON.stringify(r8536Cmp.body)
    && r8536GonRaw.length < 3500
    && r8536Gon.body.anhEm === undefined
    && Number.isInteger(r8536Gon.body.soAnhEm)
    && r8536Gon.body.soAnhEm > 0
    && Array.isArray(r8536Gon.body.con)
    && r8536Gon.body.con.length === r8536Def.body.con.length
    && !r8536GonRaw.includes('AI_CHUA_KIEM'),
);

const r7307GonOnly = await callTree({ hs: '7307', gon: '1' });
const r7307GonRaw = JSON.stringify(r7307GonOnly.body);
kiem(
  `#3086 tree 7307 gon=1 mở bậc kế tiếp (${r7307GonRaw.length} ky tu < 2.000), bỏ anhEm, giữ soAnhEm và 3 con`,
  r7307GonOnly.status === 200
    && r7307GonRaw.length < 2000
    && r7307GonOnly.body.anhEm === undefined
    && r7307GonOnly.body.soAnhEm > 0
    && r7307GonOnly.body.con.length === 3
    && !r7307GonRaw.includes('AI_CHUA_KIEM'),
);

const r85ChGon = await callTree({ hs: '85', gon: '1' });
kiem(
  '#3086 tree cấp chương (85) gon=1: bỏ mảng anhEm, giữ soAnhEm và các nhóm 4 số con',
  r85ChGon.status === 200
    && r85ChGon.body.compact === true
    && r85ChGon.body.anhEm === undefined
    && r85ChGon.body.soAnhEm > 0
    && Array.isArray(r85ChGon.body.con)
    && r85ChGon.body.con.length > 0
    && r85ChGon.body.con[0].cap === 4,
);

const r85044090Gon = await callTree({ hs: '85044090', gon: '1' });
kiem(
  '#3086 tree lá 8 số (85044090) gon=1: giữ anhEm gọn (<= 20), không có soAnhEm, giữ loaiKhac sạch AI_CHUA_KIEM',
  r85044090Gon.status === 200
    && Array.isArray(r85044090Gon.body.anhEm)
    && r85044090Gon.body.anhEm.length > 0
    && r85044090Gon.body.anhEm.length <= 20
    && r85044090Gon.body.soAnhEm === undefined
    && r85044090Gon.body.con.length === 0
    && Boolean(r85044090Gon.body.loaiKhac)
    && !JSON.stringify(r85044090Gon.body).includes('AI_CHUA_KIEM'),
);

// ── 7. Issue #3146 (mục 3c): phaiDoc('8709') giữ nhãn nguồn rút gọn khi bước lẫn nhiều hệ trang ──
const p8709 = phaiDoc('8709');
const p8709Full = phaiDoc('8709', { dayDu: true });
const bytes8709 = Buffer.byteLength(JSON.stringify(p8709), 'utf8');
const cgp8709 = buocCua(p8709, 'CHU_GIAI_PHAN');
const cgp8709Full = buocCua(p8709Full, 'CHU_GIAI_PHAN');
const cgc8709 = buocCua(p8709, 'CHU_GIAI_CHUONG');
const timPhan8709 = (id) => cgp8709.muc.find((m) => m.id === id);
const tt31Ids = ['phan:XVII:cg:2:b', 'phan:XVII:cg:2:e', 'phan:XVII:cg:2:l', 'phan:XVII:cg:3', 'phan:XVII:cg:5:ket'];

kiem(
  `#3146 phaiDoc(8709) TOM_GON <= TRAN_BYTES (${bytes8709} B), giữ đủ ${cgp8709Full.muc.length} mục CHU_GIAI_PHAN và gắn nguồn cho mọi mục có trang`,
  p8709.cheDo === 'TOM_GON'
    && bytes8709 <= TRAN_BYTES
    && cgp8709.muc.length === cgp8709Full.muc.length
    && cgp8709.muc.every((m) => m.trang == null || (typeof m.nguon === 'string' && m.nguon.length > 0)),
);

kiem(
  '#3146 phaiDoc(8709) CHU_GIAI_PHAN phân biệt rõ TT 31/2022/TT-BTC (trang 96-98) với CV 1810/TCHQ-TXNK 2024 (trang 2095-2096)',
  tt31Ids.every((id) => {
    const m = timPhan8709(id);
    return Boolean(m && m.nguon === 'TT 31/2022/TT-BTC' && m.trang >= 96 && m.trang <= 98);
  })
    && timPhan8709('phan:XVII:cg:1')?.nguon === 'CV 1810/TCHQ-TXNK 2024'
    && timPhan8709('phan:XVII:cg:1')?.trang === 2095
    && timPhan8709('phan:XVII:kq:1')?.nguon === 'CV 1810/TCHQ-TXNK 2024'
    && timPhan8709('phan:XVII:kq:1')?.trang === 2096,
);

kiem(
  '#3146 CA NGƯỢC: bước đơn nguồn (CHU_GIAI_CHUONG của 8709) không lặp trường nguon thừa trong TOM_GON',
  cgc8709.muc.length > 0 && cgc8709.muc.every((m) => m.nguon === undefined),
);

// ── 8. Issue #3146 (chặn gộp): quét đủ mọi nút bieu 4/6/8 số — thêm nguon không bao giờ làm rơi oan sang gomKhaiQuat ──
const sumMucTrinhTu = (p) => p.trinhTu.reduce((s, b) => s + b.muc.length, 0);
const coGomKhaiQuat = (p) => p.trinhTu.some((b) => b.muc.some((m) => Array.isArray(m.gom)));
for (const [ma, expectedMuc] of [['3917', 272], ['5001', 337], ['8708', 268]]) {
  const p = phaiDoc(ma);
  const bytes = Buffer.byteLength(JSON.stringify(p), 'utf8');
  kiem(
    `#3146 phaiDoc(${ma}) lùi về dạng cũ không gộp khi thêm nguon vượt trần: giữ đủ ${expectedMuc} mục (${sumMucTrinhTu(p)}), không gomKhaiQuat, <= TRAN_BYTES (${bytes} B)`,
    p.cheDo === 'TOM_GON'
      && !coGomKhaiQuat(p)
      && sumMucTrinhTu(p) === expectedMuc
      && bytes <= TRAN_BYTES,
  );
}

const bieuAllIds = fs.readFileSync(path.resolve('data/luat-goc/bieu.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line).id)
  .filter((id) => /^bieu:\d{4,8}$/.test(id));
const giuIdsCh39 = new Set(['chuong:39:kq:6', 'chuong:39:kq:7', 'chuong:39:kq:8', 'chuong:39:kq:9']);
let soNutGomOanDoNguon = 0;
let soNutMatMuc = 0;
let soNutCoNguon = 0;
const mauLoi = [];
for (const id of bieuAllIds) {
  const p = phaiDoc(id);
  const coNguonKhacTen = p.trinhTu.some((b) => b.buoc !== 'TEN' && (b.nguonMacDinh || b.muc.some((m) => m.nguon !== undefined)));
  if (coNguonKhacTen) soNutCoNguon += 1;
  if (coGomKhaiQuat(p)) {
    // Mọi nút bị gomKhaiQuat phải đã không còn nguon bổ sung VÀ bản boNguon tự nó đã vượt TRAN_BYTES
    if (coNguonKhacTen) {
      soNutGomOanDoNguon += 1;
      if (mauLoi.length < 5) mauLoi.push({ id, lyDo: 'gomKhaiQuat-con-nguon' });
    } else {
      const pDayDu = phaiDoc(id, { dayDu: true });
      const giuIds = pDayDu.chuong === '39' && p.trinhTu.some((b) => b.muc.some((m) => m.giuNguyenVanQuyetDinh))
        ? giuIdsCh39
        : new Set();
      const banCu = phaiDocMod.apDungCheDoTomGon(pDayDu, 120, giuIds, { boNguon: true });
      if (Buffer.byteLength(JSON.stringify(banCu), 'utf8') <= TRAN_BYTES) {
        soNutMatMuc += 1;
        if (mauLoi.length < 5) mauLoi.push({ id, lyDo: 'boNguon-van-duoi-tran' });
      }
    }
  }
}
kiem(
  `#3146 quét đủ toàn đồ thị (${bieuAllIds.length} nút bieu 4/6/8 số): 0 nút rơi gomKhaiQuat oan do nguon, 0 nút ít mục hơn dạng cũ (${soNutCoNguon} nút giữ được nguon)`,
  bieuAllIds.length >= 13000 && soNutGomOanDoNguon === 0 && soNutMatMuc === 0 && soNutCoNguon > 0,
  JSON.stringify({ total: bieuAllIds.length, soNutGomOanDoNguon, soNutMatMuc, soNutCoNguon, mauLoi }),
);

xong();
