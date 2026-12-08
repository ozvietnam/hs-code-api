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

xong();
