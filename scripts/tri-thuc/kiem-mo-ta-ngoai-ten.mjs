#!/usr/bin/env node
// scripts/tri-thuc/kiem-mo-ta-ngoai-ten.mjs — Công cụ đo tất định số mục chốt thẳng (chưa có giaDinh và dieuKienTuMoTa)
// nhưng `moTa` mang thêm chữ/thông số ngoài `ten` trong data/thuc-the/nguon/ten-thi-truong-*.json (gồm đồng thuận và -trong-tai-).
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
//
// Dùng:
//   node scripts/tri-thuc/kiem-mo-ta-ngoai-ten.mjs                  (đo toàn kho)
//   node scripts/tri-thuc/kiem-mo-ta-ngoai-ten.mjs --chuong 84      (đo một hoặc nhiều chương, vd 39,84,85)
//   node scripts/tri-thuc/kiem-mo-ta-ngoai-ten.mjs --json           (xuất JSON)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NGUON_DIR = path.join(GOC, 'data', 'thuc-the', 'nguon');
const RE_NGUON = /^ten-thi-truong(-trong-tai)?-(\d{2})\.json$/;

// Chuẩn hóa giống phép đo #1830: NFC, chữ thường, gom khoảng trắng thành 1 dấu cách, bỏ dấu câu cuối.
export const chuanMoTa = (s) => String(s ?? '')
  .normalize('NFC')
  .toLowerCase()
  .replace(/\s+/gu, ' ')
  .trim()
  .replace(/[.,;:!?…]+$/u, '')
  .trim();

function layThamSo(ten) {
  const argv = process.argv.slice(2);
  const bang = argv.find((a) => a.startsWith(`--${ten}=`));
  if (bang) return bang.slice(ten.length + 3);
  const i = argv.indexOf(`--${ten}`);
  if (i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--')) return argv[i + 1];
  return null;
}

function dsChuoi(val, epChuoi = false) {
  if (Array.isArray(val)) {
    return val
      .map((x) => (typeof x === 'string' ? x : (epChuoi && x != null ? String(x) : '')))
      .map((x) => x.normalize('NFC').trim())
      .filter(Boolean);
  }
  if (typeof val === 'string') {
    const t = val.normalize('NFC').trim();
    return t ? [t] : [];
  }
  return [];
}

function taoMucChuong(ch) {
  return {
    chuong: ch,
    tongChot: 0,
    chotThang: 0,
    moTaNgoaiTen: 0,
    moTaTrungTen: 0,
    moTaRong: 0,
    dongThuan: { tongChot: 0, chotThang: 0, moTaNgoaiTen: 0 },
    trongTai: { tongChot: 0, chotThang: 0, moTaNgoaiTen: 0 },
  };
}

export function chayKiemMoTa({ chuong = null } = {}) {
  const boLoc = chuong && chuong.length
    ? new Set(chuong.map((c) => String(c).trim().padStart(2, '0')))
    : null;

  const tepNguon = fs.existsSync(NGUON_DIR)
    ? fs.readdirSync(NGUON_DIR).filter((f) => RE_NGUON.test(f)).sort()
    : [];

  const theoChuongMap = new Map();
  for (const f of tepNguon) {
    const m = RE_NGUON.exec(f);
    const laTrongTai = m[1] === '-trong-tai';
    const ch = m[2];
    if (boLoc && !boLoc.has(ch)) continue;

    if (!theoChuongMap.has(ch)) theoChuongMap.set(ch, taoMucChuong(ch));
    const kq = theoChuongMap.get(ch);
    const nhom = laTrongTai ? kq.trongTai : kq.dongThuan;

    const ds = JSON.parse(fs.readFileSync(path.join(NGUON_DIR, f), 'utf8'));
    for (const o of ds) {
      if (!/^\d{8}$/.test(String(o?.ma ?? ''))) continue;
      kq.tongChot += 1;
      nhom.tongChot += 1;

      const coDieuKien = dsChuoi(o.giaDinh, true).length > 0 || dsChuoi(o.dieuKienTuMoTa, false).length > 0;
      if (coDieuKien) continue;

      kq.chotThang += 1;
      nhom.chotThang += 1;

      const ten = chuanMoTa(o.ten);
      const moTa = chuanMoTa(o.moTa);
      if (!moTa) kq.moTaRong += 1;
      else if (moTa === ten) kq.moTaTrungTen += 1;
      else {
        kq.moTaNgoaiTen += 1;
        nhom.moTaNgoaiTen += 1;
      }
    }
  }

  const theoChuong = [...theoChuongMap.values()].sort((a, b) => (a.chuong < b.chuong ? -1 : 1));
  const dsChuong = theoChuong.map((r) => r.chuong);
  const tong = theoChuong.reduce((acc, r) => {
    acc.tongChot += r.tongChot;
    acc.chotThang += r.chotThang;
    acc.moTaNgoaiTen += r.moTaNgoaiTen;
    acc.moTaTrungTen += r.moTaTrungTen;
    acc.moTaRong += r.moTaRong;
    for (const k of ['tongChot', 'chotThang', 'moTaNgoaiTen']) {
      acc.dongThuan[k] += r.dongThuan[k];
      acc.trongTai[k] += r.trongTai[k];
    }
    return acc;
  }, {
    tongChot: 0,
    chotThang: 0,
    moTaNgoaiTen: 0,
    moTaTrungTen: 0,
    moTaRong: 0,
    dongThuan: { tongChot: 0, chotThang: 0, moTaNgoaiTen: 0 },
    trongTai: { tongChot: 0, chotThang: 0, moTaNgoaiTen: 0 },
  });

  return { dsChuong, theoChuong, tong };
}

const laChinh = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (laChinh) {
  const argChuong = layThamSo('chuong');
  const chuong = argChuong ? argChuong.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const kq = chayKiemMoTa({ chuong });

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(`kiem-mo-ta-ngoai-ten (${kq.dsChuong.length} chương: ${kq.dsChuong.join(',')})`);
    for (const r of kq.theoChuong) {
      const tyLe = r.chotThang ? ((r.moTaNgoaiTen / r.chotThang) * 100).toFixed(1) : '0.0';
      console.log(
        `  Ch.${r.chuong}: tongChot=${r.tongChot} | chotThang=${r.chotThang} | `
        + `moTaNgoaiTen=${r.moTaNgoaiTen} (${tyLe}%; đồng thuận ${r.dongThuan.moTaNgoaiTen}, trọng tài ${r.trongTai.moTaNgoaiTen}) | `
        + `moTaTrungTen=${r.moTaTrungTen} | moTaRong=${r.moTaRong}`
      );
    }
    const t = kq.tong;
    const tyLeTong = t.chotThang ? ((t.moTaNgoaiTen / t.chotThang) * 100).toFixed(1) : '0.0';
    console.log(
      `TỔNG (${kq.dsChuong.length} chương): tongChot=${t.tongChot} | chotThang=${t.chotThang} | `
      + `moTaNgoaiTen=${t.moTaNgoaiTen} (${tyLeTong}%; đồng thuận ${t.dongThuan.moTaNgoaiTen}, trọng tài ${t.trongTai.moTaNgoaiTen}) | `
      + `moTaTrungTen=${t.moTaTrungTen} | moTaRong=${t.moTaRong}`
    );
  }
}
