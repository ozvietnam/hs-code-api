#!/usr/bin/env node
/**
 * scripts/test-doc-mot-lan-toan-kho.mjs — M-82 (#2483, tự nâng cấp sau #2512):
 * Kiểm máy bắt buộc chạy `kiemDocMotLanChuong` (`--kiem`) trên MỌI chương hiện có
 * trong `data/ho-so-ma/doc-mot-lan/`. Bất kỳ PR nào sửa bộ dựng gói (`goi-chuong.mjs`,
 * `goi-nhom.mjs`, `timCgct`, định nghĩa thuật ngữ cùng Phần...) làm lệch `vanTayGoi`,
 * câu trích nguyên văn hoặc khuôn chuẩn của chương đã gộp sẽ bị đánh đỏ ngay trong CI.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './ho-so-ma/cong.mjs';
import { napBieuMeta } from './ho-so-ma/bang-anh-em.mjs';
import { kiemDocMotLanChuong, kiemKhoDocMotLan, THU_MUC_DOC_MOT_LAN } from './ho-so-ma/doc-mot-lan.mjs';

const GOC = fileURLToPath(new URL('..', import.meta.url));
const LUAT_THAT = path.join(GOC, 'data', 'luat-goc');
const HO_SO_THAT = path.join(GOC, 'data', 'ho-so-ma');
const DML_ROOT = path.join(HO_SO_THAT, THU_MUC_DOC_MOT_LAN);

let xanh = 0;
let do_ = 0;
function ca(ten, dieuKien, chiTiet = '') {
  if (dieuKien) {
    xanh += 1;
    console.log(`PASS ${ten}`);
  } else {
    do_ += 1;
    const msg = typeof chiTiet === 'string' ? chiTiet : JSON.stringify(chiTiet).slice(0, 600);
    console.log(`FAIL ${ten}${msg ? ` — ${msg}` : ''}`);
  }
}

const L = napLuatCong(LUAT_THAT);
const bieuMeta = napBieuMeta(LUAT_THAT);

// 1. Kiểm cấu trúc kho chung doc-mot-lan
const rKho = kiemKhoDocMotLan(HO_SO_THAT);
ca(
  `kiemKhoDocMotLan trên toàn kho thật (${rKho.soTep} tệp, ${rKho.soBanGhiDocMotLan} bản ghi) có 0 lỗi khuôn`,
  rKho.soTep > 0 && rKho.loi.length === 0,
  rKho.loi.slice(0, 10),
);

// 2. Chạy kiemDocMotLanChuong (--kiem) cho MỌI chương hiện có trong data/ho-so-ma/doc-mot-lan/
const danhSachChuong = fs.existsSync(DML_ROOT)
  ? fs.readdirSync(DML_ROOT, { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^\d{2}$/.test(e.name))
      .map((e) => e.name)
      .sort()
  : [];

ca('data/ho-so-ma/doc-mot-lan/ có ít nhất 7 chương đã gộp (39, 40, 73, 76, 84, 85, 94)', danhSachChuong.length >= 7, danhSachChuong);

for (const ch of danhSachChuong) {
  const kq = kiemDocMotLanChuong(ch, {
    luat: LUAT_THAT,
    hoSo: HO_SO_THAT,
    L,
    bieuMeta,
    canhBaoCong: false,
  });
  ca(
    `doc-mot-lan --kiem Chương ${ch}: khớp vanTayGoi + 0 lỗi khuôn/trích/phủ (${kq.thongKe?.tongCauTrichDaKiem || 0} câu trích)`,
    kq.ok === true,
    { loiKhuon: kq.loiKhuon.slice(0, 5), loiTrich: kq.loiTrich.slice(0, 5), loiPhu: kq.loiPhu.slice(0, 5) },
  );
}

// 3. Ca ngược bắt buộc: mô phỏng sửa bộ dựng gói làm đổi vanTayGoi của một chương đã gộp (vd Chương 76) mà quên đóng dấu lại -> phải đỏ
if (danhSachChuong.includes('76')) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dml-all-neg-'));
  try {
    const src76 = path.join(DML_ROOT, '76');
    const dst76 = path.join(tmpDir, THU_MUC_DOC_MOT_LAN, '76');
    fs.mkdirSync(dst76, { recursive: true });
    for (const f of fs.readdirSync(src76)) {
      fs.copyFileSync(path.join(src76, f), path.join(dst76, f));
    }
    const p7614 = path.join(dst76, '7614.json');
    const obj7614 = JSON.parse(fs.readFileSync(p7614, 'utf8'));
    obj7614.nhom.vanTayGoi = '1'.repeat(64);
    fs.writeFileSync(p7614, `${JSON.stringify(obj7614, null, 2)}\n`, 'utf8');

    const kqNeg = kiemDocMotLanChuong('76', {
      luat: LUAT_THAT,
      hoSo: tmpDir,
      nghienCuu: null,
      L,
      bieuMeta,
      canhBaoCong: false,
    });
    ca(
      'ca ngược (#2483): bộ dựng gói đổi làm lệch nhom.vanTayGoi ở chương đã gộp (7614.json) bị chặn đỏ ngay',
      kqNeg.ok === false && kqNeg.loiTrich.some((e) => e.includes('7614.json: nhom.vanTayGoi') && e.includes('không khớp gói nhóm dựng lại')),
      kqNeg.loiTrich,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

console.log(`\ntest-doc-mot-lan-toan-kho: ${xanh}/${xanh + do_} passed, ${do_} failed`);
process.exit(do_ ? 1 : 0);
