#!/usr/bin/env node
// scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs
// Cổng máy kiểm chứng hợp đồng đơn vị S3 (docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md):
//   Chặng 1 (luôn chạy): kiểm luật sắt nội dung, cấu trúc hợp đồng + phiếu việc, 7 ca mẫu ghim nguyên văn
//                        vào data/luat-goc/, đối chiếu tax.json, gọi thật lib/chapter98.js, lib/hs-tree.js, lib/tri-thuc/loai-tru.js.
//   Chặng 2 (tự bật khi có lib/tri-thuc/dinh-tuyen-loai-khac.js và data/luat-goc/vai-tro-cau.jsonl):
//                        kiểm toàn bộ kho vai-tro-cau.jsonl và chạy bộ định tuyến qua toàn bộ ca mẫu.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { GOC, doc, docJson, co, boKiem } from './lib-luat.mjs';

const require = createRequire(import.meta.url);
const { ghim, chu, nap } = require('../lib/tri-thuc/ghim-toa-do.js');
const { isChapter98, filterChapter98, chapter98Warning } = require('../lib/chapter98.js');
const { nodeOf, loaiKhacOf, stats } = require('../lib/hs-tree.js');
const { tapSoat } = require('../lib/tri-thuc/loai-tru.js');
const { taxData } = require('../lib/data.js');

const { kiem, xong } = boKiem('kiem-hop-dong-s3-loai-khac-luat-goc');

const TEP_S3 = [
  'docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md',
  'docs/hop-dong/mau/s3-loai-khac-vai-tro-cau.json',
  'docs/giao-viec/mui-s3-loai-khac-luat-goc.md',
  'scripts/kiem-hop-dong-s3-loai-khac-luat-goc.mjs',
];

// ── CHẶNG 1: Hợp đồng, luật sắt nội dung & tài sản hiện hữu ────────────────────────────────────────────────────────
const KY_TU_PHAN_TRAM = String.fromCharCode(37);
const RE_CO_HOA = new RegExp('\\bH' + 'S_[A-Z][A-Z0-9_]*[A-Z0-9]\\b', 'g');
const bangCo = docJson('data/luat/bang-co.json');
const tapCoHopLe = new Set([
  ...(bangCo.co || []).map((c) => c.ten),
  ...Object.keys(bangCo.tenNgoaiMa?.ten || {}),
]);

for (const tep of TEP_S3) {
  kiem(`tồn tại tệp S3: ${tep}`, co(tep));
  const noiDung = co(tep) ? doc(tep) : '';
  kiem(`${tep}: 0 ký tự phần trăm`, !noiDung.includes(KY_TU_PHAN_TRAM));
  const coLa = [...noiDung.matchAll(RE_CO_HOA)]
    .map((m) => m[0])
    .filter((ten) => !tapCoHopLe.has(ten));
  kiem(`${tep}: 0 cờ viết hoa lạ ngoài data/luat/bang-co.json`, coLa.length === 0, coLa.join(', '));
}

const hd = doc('docs/hop-dong/s3-loai-khac-va-vai-tro-cau.md');
const mucBatBuocHd = [
  'lib/tri-thuc/dinh-tuyen-loai-khac.js',
  'data/luat-goc/vai-tro-cau.jsonl',
  'scripts/luat-goc/kiem-vai-tro-cau.mjs',
  'lib/hs-tree.js',
  'lib/chapter98.js',
  'lib/tri-thuc/ghim-toa-do.js',
  'lib/tri-thuc/loai-tru.js',
  'VE_DONG_CO_TEN',
  'VE_LOAI_KHAC',
  'RE_NHANH_THEO_DU_KIEN',
  'LOAI_TRU_HAN',
  'BAO_GOM_TRU_NGOAI_LE',
  'DINH_NGHIA',
  'UU_TIEN',
  'DINH_LUONG_PHAM_VI_HEP',
  'phamViVe',
  'veChinh',
  'veNgoaiLe',
  'veBiRangBuoc',
  'chuong:98:cg:1:1',
  '#2748',
  'hs_dinh_tuyen_loai_khac',
  '3.357',
  '264',
  '856',
  '457',
];
for (const khoa of mucBatBuocHd) {
  kiem(`hợp đồng S3 đủ mục "${khoa}"`, hd.includes(khoa));
}

const phieu = doc('docs/giao-viec/mui-s3-loai-khac-luat-goc.md');
for (const khoa of ['ADR-0036', 'OZV-810', 'scripts/danh-sach-test.txt', 'hs_dinh_tuyen_loai_khac', 'lib/tri-thuc/dinh-tuyen-loai-khac.js']) {
  kiem(`phiếu giao việc S3 đủ "${khoa}"`, phieu.includes(khoa));
}

// Kiểm tra tệp mẫu chuẩn và ghim nguyên văn vào data/luat-goc/ + tax.json
nap();
const mauJson = docJson('docs/hop-dong/mau/s3-loai-khac-vai-tro-cau.json');
const dsMau = mauJson.mau || [];
kiem('mẫu S3 có từ 6 ca trở lên và không trùng id', dsMau.length >= 6 && new Set(dsMau.map((m) => m.id)).size === dsMau.length);

for (const maCa of ['s3-01', 's3-02', 's3-03', 's3-04', 's3-05', 's3-06']) {
  kiem(`có ca mẫu bắt buộc ${maCa}`, dsMau.some((m) => m.id === maCa));
}

const VAI_TRO_HOP_LE = new Set([
  'LOAI_TRU_HAN',
  'BAO_GOM_TRU_NGOAI_LE',
  'DINH_NGHIA',
  'UU_TIEN',
  'DINH_LUONG_PHAM_VI_HEP',
]);
const vaiTroDaPhu = new Set();

for (const m of dsMau) {
  if (m.vaiTroCau) vaiTroDaPhu.add(m.vaiTroCau);
  if (m.vaiTroCauLienDoi) vaiTroDaPhu.add(m.vaiTroCauLienDoi);

  const canCu = Array.isArray(m.canCuCau) ? m.canCuCau : [];
  kiem(`${m.id}: có ít nhất 1 canCuCau`, canCu.length >= 1);
  for (const c of canCu) {
    const r = ghim(c.idCau, c.trich);
    kiem(
      `${m.id}: ghim nguyên văn ${c.idCau}`,
      r.ok && r.tu === c.tu && r.den === c.den,
      JSON.stringify({ lyDo: r.lyDo, tu: r.tu, den: r.den, kyVongTu: c.tu, kyVongDen: c.den }),
    );
  }

  const ma8Ds = [...(m.ma8LienQuan || [])];
  if (typeof m.maDich === 'string' && /^\d{8}$/.test(m.maDich)) ma8Ds.push(m.maDich);
  if (typeof m.doiChungDongCoTen?.maDich === 'string') ma8Ds.push(m.doiChungDongCoTen.maDich);
  if (typeof m.tuyenBoSungCungChuan?.maDich === 'string') ma8Ds.push(m.tuyenBoSungCungChuan.maDich);
  kiem(`${m.id}: mọi mã HS 8 số liên quan đều có trong data/tax.json`,
    ma8Ds.length >= 1 && ma8Ds.every((hs) => Boolean(taxData[hs])),
    ma8Ds.filter((hs) => !taxData[hs]).join(', '));

  if (Array.isArray(m.duongDi)) {
    for (const nut of m.duongDi) {
      kiem(`${m.id}: nút tuyến ${nut} đọc được từ data/luat-goc/`, chu(nut) !== null);
    }
  }

  if (m.phamViVe) {
    const tatCaVe = [
      ...(m.phamViVe.veChinh || []),
      ...(m.phamViVe.veNgoaiLe || []),
      ...(m.phamViVe.veBiRangBuoc || []),
    ];
    kiem(`${m.id}: phamViVe có ít nhất 2 phần tử vế`, tatCaVe.length >= 2);
    for (const v of tatCaVe) {
      const r = ghim(v.idCau, v.trich);
      kiem(`${m.id}: ghim vế ${v.chiSoVe} (${v.idCau})`, r.ok && r.tu === v.tu && r.den === v.den);
    }
  }
}

kiem('tập mẫu phủ đủ 5 nhãn vaiTroCau',
  [...VAI_TRO_HOP_LE].every((v) => vaiTroDaPhu.has(v)),
  `thiếu: ${[...VAI_TRO_HOP_LE].filter((v) => !vaiTroDaPhu.has(v)).join(', ')}`);

// Gọi thật lib/chapter98.js
kiem('chapter98: isChapter98 phân biệt 98041500 và 84818099', isChapter98('98041500') === true && isChapter98('84818099') === false);
const locMacDinh = filterChapter98([{ hs: '98041500' }, { hs: '03061500' }], { query: 'Tôm hùm Na Uy' });
kiem('chapter98: filterChapter98 loại 98041500 khỏi kết quả thường, giữ 03061500',
  locMacDinh.removed === 1 && locMacDinh.items.length === 1 && locMacDinh.items[0].hs === '03061500');
const locChuDong = filterChapter98([{ hs: '98041500' }, { hs: '03061500' }], { query: 'chương 98 tôm hùm' });
const canhBao98 = chapter98Warning('98041500');
kiem('chapter98: giữ 98041500 khi người dùng chủ động hỏi Chương 98 kèm cảnh báo',
  locChuDong.removed === 0 && canhBao98?.code === 'CHAPTER_98_SPECIAL_REGIME');

// Gọi thật lib/hs-tree.js và đối chiếu số liệu biểu + Chương 98
const nut84818099 = nodeOf('84818099');
const boSung84818099 = loaiKhacOf('84818099');
kiem('hs-tree: đọc được 84818099 là Loại khác dưới 8481809',
  Boolean(nut84818099 && nut84818099.loaiKhac === true && nut84818099.parent === '8481809'));
kiem('hs-tree: loaiKhacOf(84818099) chứa anh em 84818098 và 84818097',
  Boolean(boSung84818099 && boSung84818099.anhEmCoTen.includes('84818098') && boSung84818099.truDayDu.includes('84818097')));
const nut98041500 = nodeOf('98041500');
kiem('hs-tree: đọc được nút 98041500 ở Chương 98', Boolean(nut98041500 && nut98041500.cap === 8 && nut98041500.parent === '98041'));

const thongKeCay = stats();
kiem('hs-tree: stats khớp 3.357 dòng Loại khác / 11.871 dòng biểu',
  thongKeCay.loaiKhac === 3357 && thongKeCay.la === 11871,
  JSON.stringify({ loaiKhac: thongKeCay.loaiKhac, la: thongKeCay.la }));

const demDong = (tep, tienTo) => fs.readFileSync(path.join(GOC, tep), 'utf8')
  .split('\n')
  .filter((d) => d && JSON.parse(d).id?.startsWith(tienTo)).length;
const soBieu98 = demDong('data/luat-goc/bieu.jsonl', 'bieu:98');
const soChuong98 = demDong('data/luat-goc/chuong.jsonl', 'chuong:98');
const soTax98 = Object.keys(taxData).filter((k) => k.startsWith('98')).length;
kiem('hiện trạng #2748: 856 nút bieu:98*, 457 dòng tax 98*, 42 bản ghi chuong:98* và chu(chuong:98:cg:1:1) khác null',
  soBieu98 === 856 && soTax98 === 457 && soChuong98 === 42 && chu('chuong:98:cg:1:1') != null,
  JSON.stringify({ soBieu98, soTax98, soChuong98, cg11: chu('chuong:98:cg:1:1') !== null }));

kiem('loai-tru: tapSoat(9102) chứa chuong:91:cg:1:g#1', tapSoat('9102').has('chuong:91:cg:1:g#1'));

// ── CHẶNG 2: Tự bật khi PR code S3 đã có đủ tệp đích ─────────────────────────────────────────────────────────────────
const tepDinhTuyen = 'lib/tri-thuc/dinh-tuyen-loai-khac.js';
const tepVaiTro = 'data/luat-goc/vai-tro-cau.jsonl';
if (co(tepDinhTuyen) && co(tepVaiTro)) {
  const dsVaiTro = doc(tepVaiTro).split('\n').filter(Boolean).map((d) => JSON.parse(d));
  kiem('Chặng 2: vai-tro-cau.jsonl không rỗng và không trùng idCau',
    dsVaiTro.length >= 4 && new Set(dsVaiTro.map((x) => x.idCau)).size === dsVaiTro.length);
  for (const vt of dsVaiTro) {
    kiem(`Chặng 2: nhãn vaiTroCau hợp lệ (${vt.idCau})`, VAI_TRO_HOP_LE.has(vt.vaiTroCau));
    const dsVe = [
      ...(vt.phamViVe?.veChinh || []),
      ...(vt.phamViVe?.veNgoaiLe || []),
      ...(vt.phamViVe?.veBiRangBuoc || []),
    ];
    for (const v of dsVe) {
      const r = ghim(vt.idCau, v.trich);
      kiem(`Chặng 2: ghim ${vt.idCau} vế ${v.chiSoVe}`, r.ok && r.tu === v.tu && r.den === v.den);
    }
  }

  const modS3 = require(`../${tepDinhTuyen}`);
  kiem('Chặng 2: dinh-tuyen-loai-khac.js xuất hàm dinhTuyenDuong', typeof modS3.dinhTuyenDuong === 'function');
  for (const m of dsMau.filter((x) => x.loaiTuyen)) {
    const kq = modS3.dinhTuyenDuong({
      idNguon: m.canCuCau?.[0]?.idCau,
      moTa: m.moTaHang,
      duKien: m.duKien || {},
      hoiChuong98: false,
    });
    kiem(`Chặng 2: chạy dinhTuyenDuong cho ${m.id}`,
      kq && kq.loaiTuyen === m.loaiTuyen && (m.maDich == null || kq.maDich === m.maDich),
      JSON.stringify(kq));
  }
} else {
  console.log('INFO Chặng 2 tạm chờ PR code S3 (chưa có lib/tri-thuc/dinh-tuyen-loai-khac.js và data/luat-goc/vai-tro-cau.jsonl)');
}

xong();
