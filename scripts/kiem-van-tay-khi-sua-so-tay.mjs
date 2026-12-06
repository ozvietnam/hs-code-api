#!/usr/bin/env node
/**
 * scripts/kiem-van-tay-khi-sua-so-tay.mjs — Cổng chống tái phát (#2705, #2710):
 *
 * Khi sửa `data/so-tay/<nhom>.json` (thêm/sửa `loaiTru`, `phanBiet`, `tieuChi6`...), đồ thị
 * `lib/do-thi/dung-bang-canh.js` thay đổi các cạnh nối giữa nhóm sửa và nhóm đích (vd `3926` ↔ `5604`),
 * kéo theo `vanTayGoi` của gói `doc-mot-lan` đổi theo. Trước đây lỗi này chỉ bị phát hiện muộn khi
 * CI chạy lát `test-doc-mot-lan-toan-kho.mjs` (~96 chương).
 *
 * Kịch bản này khoanh vùng đúng tập nhóm bị ảnh hưởng (nhóm sửa + nhóm đích/nguồn trỏ chéo) và kiểm
 * khớp `vanTayGoi` + quy tắc `vanTayGoiLanDocDau`/`ghiChuVanTayGoi` trong vài giây.
 *
 * Cách dùng:
 *   node scripts/kiem-van-tay-khi-sua-so-tay.mjs                 # tự dò data/so-tay/*.json đã đổi so với origin/main & working tree
 *   node scripts/kiem-van-tay-khi-sua-so-tay.mjs --nhom 3926,3916
 *   node scripts/kiem-van-tay-khi-sua-so-tay.mjs --base origin/main
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { napLuatCong } from './ho-so-ma/cong.mjs';
import { napBieuMeta } from './ho-so-ma/bang-anh-em.mjs';
import { dungGoiChuong } from './ho-so-ma/goi-chuong.mjs';
import { dungGoiNhom } from './ho-so-ma/goi-nhom.mjs';
import { THU_MUC_DOC_MOT_LAN } from './ho-so-ma/doc-mot-lan.mjs';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LUAT_MAC_DINH = path.join(GOC, 'data', 'luat-goc');
const HO_SO_MAC_DINH = path.join(GOC, 'data', 'ho-so-ma');
const SO_TAY_MAC_DINH = path.join(GOC, 'data', 'so-tay');
const RE_MA4 = /\b(\d{4})\b/g;
const RE_VAN = /^[a-f0-9]{64}$/;
const gon = (s) => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();

function chayGit(args, cwd = GOC) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

/** Tự phát hiện danh sách mã nhóm 4 số có `data/so-tay/<nhom>.json` thay đổi so với `baseRef` hoặc chưa commit. */
export function phatHienNhomSoTayDaSua({ cwd = GOC, baseRef } = {}) {
  const tap = new Set();
  const ref = baseRef || (chayGit(['rev-parse', '--verify', 'origin/main'], cwd) ? 'origin/main' : 'HEAD');
  const nguon = [
    ref ? chayGit(['diff', '--name-only', `${ref}...HEAD`], cwd) : '',
    ref ? chayGit(['diff', '--name-only', ref], cwd) : '',
    chayGit(['diff', '--name-only'], cwd),
    chayGit(['diff', '--cached', '--name-only'], cwd),
    chayGit(['ls-files', '--others', '--exclude-standard', 'data/so-tay'], cwd),
  ];
  for (const out of nguon) {
    for (const line of String(out || '').split(/\r?\n/)) {
      const m = /^data\/so-tay\/(\d{4})\.json$/.exec(line.trim());
      if (m) tap.add(m[1]);
    }
  }
  return [...tap].sort();
}

function rutMa4TuSoTayObj(obj, tap) {
  if (!obj || typeof obj !== 'object') return;
  const them = (v) => {
    for (const m of String(v ?? '').matchAll(RE_MA4)) {
      tap.add(m[1]);
    }
  };
  for (const lt of Array.isArray(obj.loaiTru) ? obj.loaiTru : []) {
    them(lt?.sangNhom);
  }
  for (const pb of Array.isArray(obj.phanBiet) ? obj.phanBiet : []) {
    them(pb?.neuCo);
    them(pb?.neuKhong);
  }
  for (const dk of Array.isArray(obj.dieuKienVao) ? obj.dieuKienVao : []) {
    them(dk?.sangNhom);
  }
  for (const tc of Array.isArray(obj.tieuChi6) ? obj.tieuChi6 : []) {
    them(tc?.ma);
  }
}

/**
 * Khoanh vùng mọi nhóm 4 số trong `doc-mot-lan` có thể bị đổi `vanTayGoi` khi sửa `dsNhomSua`:
 *   1) Chính mỗi nhóm trong `dsNhomSua`
 *   2) Mọi nhóm đích/phân biệt được trỏ tới trong `data/so-tay/<nhom>.json` (bản hiện tại + bản `baseRef`)
 *   3) Mọi nhóm khác đã chụp trong `doc-mot-lan` có nhắc tới bất kỳ mã nào trong `dsNhomSua`
 */
export function timNhomAnhHuongTuSoTay(
  dsNhomSua,
  { soTayDir = SO_TAY_MAC_DINH, hoSoDir = HO_SO_MAC_DINH, cwd = GOC, baseRef } = {},
) {
  const suaSet = new Set((dsNhomSua || []).map((x) => String(x || '').trim()).filter((x) => /^\d{4}$/.test(x)));
  if (suaSet.size === 0) return [];

  const anhHuong = new Set(suaSet);
  const ref = baseRef || (chayGit(['rev-parse', '--verify', 'origin/main'], cwd) ? 'origin/main' : '');

  for (const nhom4 of suaSet) {
    const p = path.join(soTayDir, `${nhom4}.json`);
    if (fs.existsSync(p)) {
      try {
        rutMa4TuSoTayObj(JSON.parse(fs.readFileSync(p, 'utf8')), anhHuong);
      } catch { /* bỏ qua tệp JSON lỗi — test-so-tay sẽ bắt */ }
    }
    if (ref) {
      const oldRaw = chayGit(['show', `${ref}:data/so-tay/${nhom4}.json`], cwd);
      if (oldRaw) {
        try {
          rutMa4TuSoTayObj(JSON.parse(oldRaw), anhHuong);
        } catch { /* bỏ qua */ }
      }
    }
  }

  // Quét ngược các tệp doc-mot-lan đang có: nếu nhóm X có canhTranh/khongCanhTranh/dieuKien nhắc tới nhóm sửa, đưa X vào diện kiểm.
  const dmlRoot = path.join(hoSoDir, THU_MUC_DOC_MOT_LAN);
  if (fs.existsSync(dmlRoot)) {
    for (const entCh of fs.readdirSync(dmlRoot, { withFileTypes: true })) {
      if (!entCh.isDirectory() || !/^\d{2}$/.test(entCh.name)) continue;
      const chDir = path.join(dmlRoot, entCh.name);
      for (const f of fs.readdirSync(chDir)) {
        if (!/^\d{4}\.json$/.test(f)) continue;
        const ma4 = f.slice(0, 4);
        if (anhHuong.has(ma4)) continue;
        try {
          const obj = JSON.parse(fs.readFileSync(path.join(chDir, f), 'utf8'));
          const lienQuan = [
            ...(Array.isArray(obj.nhom?.canhTranh) ? obj.nhom.canhTranh : []),
            ...(Array.isArray(obj.nhom?.khongCanhTranh) ? obj.nhom.khongCanhTranh : []),
          ].flatMap((m) => {
            const raw = m?.nhom ?? m?.dich;
            return (Array.isArray(raw) ? raw : [raw]).map((s) => String(s || '').replace(/^bieu:/, '').slice(0, 4));
          });
          for (const dk of Array.isArray(obj.dieuKien) ? obj.dieuKien : []) {
            if (dk?.sangNhom) lienQuan.push(String(dk.sangNhom).slice(0, 4));
          }
          if (lienQuan.some((x) => suaSet.has(x))) anhHuong.add(ma4);
        } catch { /* bỏ qua */ }
      }
    }
  }

  return [...anhHuong]
    .filter((ma4) => fs.existsSync(path.join(dmlRoot, ma4.slice(0, 2), `${ma4}.json`)))
    .sort();
}

function kiemVanTayLanDocDau(obj, nhan, lech) {
  if (obj.vanTayGoiLanDocDau === undefined) return;
  if (!RE_VAN.test(String(obj.vanTayGoiLanDocDau || ''))) {
    lech.push({
      tep: nhan,
      loai: 'vanTayGoiLanDocDau-sai-dinh-dang',
      chiTiet: `${nhan}: vanTayGoiLanDocDau phải là sha256 64 hex`,
    });
  } else if (obj.vanTayGoiLanDocDau !== obj.vanTayGoi && !gon(obj.ghiChuVanTayGoi)) {
    lech.push({
      tep: nhan,
      loai: 'thieu-ghiChuVanTayGoi',
      chiTiet: `${nhan}: vanTayGoi đổi sau lần đọc đầu nhưng thiếu ghiChuVanTayGoi nêu rõ phần nào đọc trên gói cũ`,
    });
  }
}

/**
 * Kiểm khớp `vanTayGoi` cho tập nhóm bị ảnh hưởng khi sửa `data/so-tay/<nhom>.json`.
 */
export function kiemVanTayKhiSuaSoTay({
  nhomSua,
  baseRef,
  cwd = GOC,
  luatDir = LUAT_MAC_DINH,
  hoSoDir = HO_SO_MAC_DINH,
  soTayDir = SO_TAY_MAC_DINH,
  L,
  bieuMeta,
} = {}) {
  const t0 = Date.now();
  const dsSua = Array.isArray(nhomSua)
    ? nhomSua.map((x) => String(x || '').trim()).filter((x) => /^\d{4}$/.test(x))
    : phatHienNhomSoTayDaSua({ cwd, baseRef });

  if (dsSua.length === 0) {
    return {
      ok: true,
      boQua: true,
      nhomSua: [],
      nhomKiem: [],
      chuongKiem: [],
      lech: [],
      thoiGianMs: Date.now() - t0,
    };
  }

  const nhomKiem = timNhomAnhHuongTuSoTay(dsSua, { soTayDir, hoSoDir, cwd, baseRef });
  const chuongKiem = [...new Set(nhomKiem.map((m) => m.slice(0, 2)))].sort();
  const dmlRoot = path.join(hoSoDir, THU_MUC_DOC_MOT_LAN);
  const lech = [];

  if (nhomKiem.length > 0) {
    const luatObj = L || napLuatCong(luatDir);
    const metaObj = bieuMeta || napBieuMeta(luatDir);

    for (const ch of chuongKiem) {
      const cp = path.join(dmlRoot, ch, 'chuong.json');
      if (!fs.existsSync(cp)) continue;
      const nhan = `doc-mot-lan/${ch}/chuong.json`;
      try {
        const chuongObj = JSON.parse(fs.readFileSync(cp, 'utf8'));
        const goiChuong = dungGoiChuong(ch, { luat: luatDir, L: luatObj });
        if (chuongObj.vanTayGoi !== goiChuong.vanTayGoi) {
          lech.push({
            tep: nhan,
            loai: 'vanTayGoi-chuong-lech',
            ghiTrongTep: chuongObj.vanTayGoi,
            goiDungLai: goiChuong.vanTayGoi,
            chiTiet: `${nhan}: vanTayGoi "${chuongObj.vanTayGoi}" không khớp gói chương dựng lại "${goiChuong.vanTayGoi}"`,
          });
        }
        kiemVanTayLanDocDau(chuongObj, nhan, lech);
      } catch (err) {
        lech.push({ tep: nhan, loai: 'doc-json-loi', chiTiet: `${nhan}: ${err.message}` });
      }
    }

    for (const ma4 of nhomKiem) {
      const ch = ma4.slice(0, 2);
      const np = path.join(dmlRoot, ch, `${ma4}.json`);
      if (!fs.existsSync(np)) continue;
      const nhan = `doc-mot-lan/${ch}/${ma4}.json`;
      try {
        const nhomObj = JSON.parse(fs.readFileSync(np, 'utf8'));
        const goiNhom = dungGoiNhom(ma4, {
          luat: luatDir,
          hoSo: hoSoDir,
          L: luatObj,
          bieuMeta: metaObj,
          soanMu: true,
        });
        if (nhomObj.nhom?.vanTayGoi !== goiNhom.vanTayGoi) {
          lech.push({
            tep: nhan,
            nhom: ma4,
            loai: 'vanTayGoi-nhom-lech',
            ghiTrongTep: nhomObj.nhom?.vanTayGoi || null,
            goiDungLai: goiNhom.vanTayGoi,
            chiTiet: `${nhan}: nhom.vanTayGoi "${nhomObj.nhom?.vanTayGoi}" không khớp gói nhóm dựng lại "${goiNhom.vanTayGoi}"`,
          });
        }
        if (nhomObj.nhom) {
          kiemVanTayLanDocDau(nhomObj.nhom, nhan, lech);
        }
      } catch (err) {
        lech.push({ tep: nhan, nhom: ma4, loai: 'doc-json-loi', chiTiet: `${nhan}: ${err.message}` });
      }
    }
  }

  return {
    ok: lech.length === 0,
    boQua: false,
    nhomSua: dsSua,
    nhomKiem,
    chuongKiem,
    lech,
    thoiGianMs: Date.now() - t0,
  };
}

function parseCli(argv) {
  let nhomSua;
  let baseRef;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--nhom' && argv[i + 1]) {
      nhomSua = argv[i + 1].split(',').map((x) => x.trim()).filter(Boolean);
      i += 1;
    } else if (a.startsWith('--nhom=')) {
      nhomSua = a.slice('--nhom='.length).split(',').map((x) => x.trim()).filter(Boolean);
    } else if (a === '--base' && argv[i + 1]) {
      baseRef = argv[i + 1];
      i += 1;
    } else if (a.startsWith('--base=')) {
      baseRef = a.slice('--base='.length);
    }
  }
  return { nhomSua, baseRef };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { nhomSua, baseRef } = parseCli(process.argv.slice(2));
  const kq = kiemVanTayKhiSuaSoTay({ nhomSua, baseRef });
  if (kq.boQua) {
    console.log('PASS kiem-van-tay-khi-sua-so-tay: không có tệp data/so-tay/<nhom>.json nào đổi so với base.');
    process.exit(0);
  }
  if (kq.ok) {
    console.log(
      `PASS kiem-van-tay-khi-sua-so-tay: ${kq.nhomKiem.length} nhóm (${kq.nhomKiem.join(', ')}) và ${kq.chuongKiem.length} chương khớp vanTayGoi (${kq.thoiGianMs} ms).`,
    );
    process.exit(0);
  }
  console.error(
    `FAIL kiem-van-tay-khi-sua-so-tay: ${kq.lech.length} lỗi lệch vanTayGoi sau khi sửa sổ tay [${kq.nhomSua.join(', ')}] (${kq.thoiGianMs} ms):`,
  );
  for (const item of kq.lech) {
    console.error(`  ✗ ${item.chiTiet}`);
  }
  const chuongs = [...new Set(kq.lech.map((l) => /doc-mot-lan\/(\d{2})\//.exec(l.tep)?.[1]).filter(Boolean))];
  if (chuongs.length) {
    console.error('  → Chạy kiểm tra đầy đủ và cập nhật vanTayGoi (giữ vanTayGoiLanDocDau + ghiChuVanTayGoi) cho chương:', chuongs.join(', '));
  }
  process.exit(1);
}
