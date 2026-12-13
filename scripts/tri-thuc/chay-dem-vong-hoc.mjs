#!/usr/bin/env node
// scripts/tri-thuc/chay-dem-vong-hoc.mjs — CLI chạy đêm tự động khép vòng học (#2988 Mục 4, #3008).
//
// Ngoại tuyến 100 phần trăm, không LLM, không mạng, không sửa data/thuc-the/ thật trong git.
// Dùng:
//   node scripts/tri-thuc/chay-dem-vong-hoc.mjs [--thu-muc-so-vong <dir>] [--ra <dir-ngoai-repo>]
//     [--tu YYYY-MM-DD] [--ngay YYYY-MM-DD] [--gioi-han N] [--duc-tu-dien-chuan]
//     [--tep-ca-da-soat <jsonl>] [--tep-bong-cf <jsonl>]
//     [--bo-qua-do-sach] [--gia-lap-tut N] [--dry-run]
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chayDemVongHoc, kiemThuMucRaAnToan } = require('../../lib/tri-thuc/chay-dem-vong-hoc.js');

const CO_GIA_TRI = new Set([
  '--thu-muc-so-vong',
  '--tep-so-vong',
  '--tep-phan-hoi',
  '--tep-ca-da-soat',
  '--tep-bong-cf',
  '--ra',
  '--tu',
  '--ngay',
  '--gioi-han',
  '--thu-muc-thuc-the',
  '--thu-muc-nguon',
  '--thu-muc-luat',
  '--gia-lap-tut',
  '--so-ca-do',
]);
const CO_BAT_TAT = new Set(['--dry-run', '--duc-tu-dien-chuan', '--bo-qua-do-sach']);

function loiThamSo(msg) {
  const err = new Error(msg);
  err.exitCode = 2;
  return err;
}

function phanTichThamSo(argv) {
  const map = new Map();
  for (let i = 0; i < argv.length; i += 1) {
    const tok = String(argv[i] || '');
    if (!tok.startsWith('--')) throw loiThamSo(`Lỗi: đối số không hợp lệ (${tok})`);
    const eq = tok.indexOf('=');
    if (eq >= 0) {
      const k = tok.slice(0, eq);
      const v = tok.slice(eq + 1).trim();
      if (CO_BAT_TAT.has(k)) throw loiThamSo(`Lỗi: cờ ${k} không nhận giá trị gán`);
      if (!CO_GIA_TRI.has(k)) throw loiThamSo(`Lỗi: cờ không hỗ trợ (${k})`);
      if (!v) throw loiThamSo(`Lỗi: ${k} phải có giá trị`);
      map.set(k, v);
    } else if (CO_BAT_TAT.has(tok)) {
      map.set(tok, true);
    } else if (CO_GIA_TRI.has(tok)) {
      const ke = argv[i + 1];
      if (ke === undefined || ke.startsWith('--') || !ke.trim()) throw loiThamSo(`Lỗi: ${tok} thiếu giá trị`);
      map.set(tok, ke.trim());
      i += 1;
    } else {
      throw loiThamSo(`Lỗi: cờ không hỗ trợ (${tok})`);
    }
  }
  return map;
}

export async function chayCli(argv = process.argv.slice(2), { inKetQua = true } = {}) {
  const args = phanTichThamSo(argv);
  if (args.has('--ra')) {
    try {
      kiemThuMucRaAnToan(path.resolve(args.get('--ra')));
    } catch (err) {
      throw loiThamSo(String(err?.message || err));
    }
  }
  const dryRun = args.has('--dry-run');
  const ducTuDienChuan = args.has('--duc-tu-dien-chuan');

  let gioiHan = Infinity;
  if (args.has('--gioi-han')) {
    const raw = args.get('--gioi-han');
    if (!/^[1-9]\d*$/.test(raw)) throw loiThamSo('Lỗi: --gioi-han phải là số nguyên dương');
    gioiHan = Number(raw);
  }

  let chayDoSach = null;
  if (args.has('--gia-lap-tut')) {
    const nTut = Number(args.get('--gia-lap-tut'));
    if (!Number.isInteger(nTut) || nTut < 0) throw loiThamSo('Lỗi: --gia-lap-tut phải là số nguyên không âm');
    chayDoSach = async () => ({
      ok: nTut === 0,
      cheDo: 'gia-lap-tut',
      soCa: 10,
      truoc: { coNhomDung: 10 },
      sau: { coNhomDung: Math.max(0, 10 - nTut) },
      tut: nTut,
    });
  } else if (args.has('--bo-qua-do-sach')) {
    chayDoSach = false;
  } else if (args.has('--so-ca-do')) {
    const soCa = Number(args.get('--so-ca-do'));
    if (!Number.isInteger(soCa) || soCa < 1) throw loiThamSo('Lỗi: --so-ca-do phải là số nguyên dương');
    chayDoSach = { soCa };
  } else {
    chayDoSach = { soCa: 5 };
  }

  const kq = await chayDemVongHoc({
    thuMucSoVong: args.get('--thu-muc-so-vong') || null,
    tepSoVong: args.get('--tep-so-vong') || null,
    tepPhanHoi: args.get('--tep-phan-hoi') || null,
    tepCaDaSoat: args.get('--tep-ca-da-soat') || null,
    tepBongCf: args.get('--tep-bong-cf') || null,
    thuMucRa: args.get('--ra') ? path.resolve(args.get('--ra')) : null,
    tu: args.get('--tu') || null,
    ngay: args.get('--ngay') || new Date().toISOString().slice(0, 10),
    gioiHan,
    ducTuDienChuan,
    dryRun,
    chayDoSach,
    thuMucThucThe: args.get('--thu-muc-thuc-the'),
    thuMucNguon: args.get('--thu-muc-nguon'),
    thuMucLuat: args.get('--thu-muc-luat'),
  });

  const tomTatIn = {
    trangThai: kq.trangThai,
    daXuatGoiPrNhap: kq.daXuatGoiPrNhap,
    coCaTut: kq.coCaTut,
    dryRun: kq.dryRun,
    thongKeGom: kq.thongKeGom,
    tomTatNguDem: kq.tomTatNguDem,
    doSach: kq.doSach,
    topLoaiThieuNhat: kq.bangLoHong.topLoaiThieuNhat,
    topChuongThieuNhat: kq.bangLoHong.topChuongThieuNhat,
    tepDaGhi: kq.tepDaGhi,
  };
  if (inKetQua) {
    console.log(JSON.stringify(tomTatIn, null, 2));
    console.log(kq.dongNhatKy);
  }
  return { kq, tomTatIn };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await chayCli(process.argv.slice(2));
  } catch (err) {
    const msg = String(err?.message || err);
    console.error(msg);
    const code = Number.isInteger(err?.exitCode)
      ? err.exitCode
      : (/^(CAM_GHI_THU_MUC_BAO_VE|NGAY_KHONG_HOP_LE|NGAY_TU_KHONG_HOP_LE|THIEU_THU_MUC_RA)/.test(msg) ? 2 : 1);
    process.exit(code);
  }
}
