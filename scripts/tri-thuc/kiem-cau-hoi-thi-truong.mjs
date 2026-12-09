#!/usr/bin/env node
// scripts/tri-thuc/kiem-cau-hoi-thi-truong.mjs — Cổng kiểm 5 tiêu chí nghiệm thu thẻ #2745
// cho câu hỏi thị trường (TEN_THI_TRUONG_CAN_HOI) trong data/thuc-the/<chương>.jsonl.
// Tất định, chỉ đọc, không gọi LLM, không ghi dữ liệu.
//
// Dùng:
//   node scripts/tri-thuc/kiem-cau-hoi-thi-truong.mjs --chuong 39,40,73,84,85,90,94
//   node scripts/tri-thuc/kiem-cau-hoi-thi-truong.mjs              (kiểm toàn kho)
//   node scripts/tri-thuc/kiem-cau-hoi-thi-truong.mjs --json       (xuất JSON)
//   node scripts/tri-thuc/kiem-cau-hoi-thi-truong.mjs --chi-tiet   (in thêm mẫu lỗi từng cổng)

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const g = require(path.join(GOC, 'lib', 'tri-thuc', 'ghim-toa-do.js'));

const chuanTrang = (s) => String(s ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();

function layThamSo(ten) {
  const argv = process.argv.slice(2);
  const bang = argv.find((a) => a.startsWith(`--${ten}=`));
  if (bang) return bang.slice(ten.length + 3);
  const i = argv.indexOf(`--${ten}`);
  if (i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--')) return argv[i + 1];
  return null;
}

function napBieu() {
  const bieu = new Map();
  const tep = path.join(GOC, 'data', 'luat-goc', 'bieu.jsonl');
  for (const dong of fs.readFileSync(tep, 'utf8').split('\n')) {
    if (!dong) continue;
    try {
      const o = JSON.parse(dong);
      if (o?.id) bieu.set(o.id, o);
    } catch { /* bỏ dòng hỏng */ }
  }
  return bieu;
}

function laConHoacTrung(nutId, tapNut, bieu) {
  if (tapNut.has(nutId)) return true;
  let cur = bieu.get(nutId);
  const daQua = new Set([nutId]);
  while (cur && cur.cha) {
    if (tapNut.has(cur.cha)) return true;
    if (daQua.has(cur.cha)) break;
    daQua.add(cur.cha);
    cur = bieu.get(cur.cha);
  }
  return false;
}

function laNutCon(nutId, tapNut, bieu) {
  let cur = bieu.get(nutId);
  const daQua = new Set([nutId]);
  while (cur && cur.cha) {
    if (tapNut.has(cur.cha)) return true;
    if (daQua.has(cur.cha)) break;
    daQua.add(cur.cha);
    cur = bieu.get(cur.cha);
  }
  return false;
}

function kiemChuong(ch, bieu) {
  const tep = path.join(GOC, 'data', 'thuc-the', `${ch}.jsonl`);
  if (!fs.existsSync(tep)) return null;
  const dong = fs.readFileSync(tep, 'utf8').split('\n').filter(Boolean);
  const kq = {
    chuong: ch,
    thucTheCanHoi: 0,
    tongCauHoi: 0,
    tongTrich: 0,
    cauCoMaHs: 0,
    cauCoChuGiai: 0,
    cauBac6Hoac8: 0,
    loi: { cong1: 0, cong2: 0, cong2Cau: 0, cong3: 0, cong4: 0, cong5: 0 },
    dat: { cong1: 0, cong2: 0, cong2Cau: 0, cong3: 0, cong4: 0, cong5: 0 },
    mauLoi: { cong1: [], cong2: [], cong3: [], cong4: [], cong5: [] },
  };
  const themMau = (cong, mau) => {
    if (kq.mauLoi[cong].length < 5) kq.mauLoi[cong].push(mau);
  };

  for (const d of dong) {
    const e = JSON.parse(d);
    if (e.quyTacTen !== 'TEN_THI_TRUONG_CAN_HOI') continue;
    kq.thucTheCanHoi += 1;
    const thuocNuts = new Set((e.thuoc || []).map((t) => t.nut).filter(Boolean));
    const hk = e.hoiKhach || {};
    const cauHoi = Array.isArray(hk.cauHoi) ? hk.cauHoi : [];
    const canCuCau = Array.isArray(hk.canCuCau) ? hk.canCuCau : [];
    const bac = hk.bac;

    for (let i = 0; i < cauHoi.length; i += 1) {
      kq.tongCauHoi += 1;
      const q = String(cauHoi[i] ?? '');
      const cc = canCuCau[i];

      // Cổng 1: canCuCau[i] không rỗng, dạng [{ id, trich }]
      const hopLe1 = Array.isArray(cc) && cc.length > 0 && cc.every(
        (c) => c && typeof c.id === 'string' && c.id.trim().length > 0 && typeof c.trich === 'string' && c.trich.trim().length > 0
      );
      if (hopLe1) kq.dat.cong1 += 1;
      else {
        kq.loi.cong1 += 1;
        themMau('cong1', { id: e.id, cau: i, lyDo: Array.isArray(cc) ? 'RONG_HOAC_THIEU_TRUONG' : 'KHONG_CO_CAN_CU_CAU' });
      }

      // Cổng 2: mọi { id, trich } có chu(id) != null và trich là chuỗi con nguyên văn sau chuẩn hóa khoảng trắng
      const trichHopLe = [];
      let cong2CauHong = false;
      if (Array.isArray(cc)) {
        for (const c of cc) {
          if (!c || typeof c.id !== 'string' || typeof c.trich !== 'string') {
            cong2CauHong = true;
            continue;
          }
          kq.tongTrich += 1;
          const vanGoc = g.chu(c.id);
          const qTrich = chuanTrang(c.trich);
          const ok2 = vanGoc != null && qTrich.length > 0 && chuanTrang(vanGoc).includes(qTrich);
          if (ok2) {
            kq.dat.cong2 += 1;
            trichHopLe.push(c);
          } else {
            kq.loi.cong2 += 1;
            cong2CauHong = true;
            themMau('cong2', { id: e.id, cau: i, trichId: c.id, lyDo: vanGoc == null ? 'CHU_NULL' : 'KHONG_NGUYEN_VAN' });
          }
        }
      }
      if (Array.isArray(cc) && cc.length > 0) {
        if (cong2CauHong) kq.loi.cong2Cau += 1;
        else kq.dat.cong2Cau += 1;
      }

      // Cổng 3: mọi số nhóm/phân nhóm dạng \b\d{2}\.\d{2}\b hoặc \b\d{4}\.\d{2}\b nhắc trong câu hỏi
      // phải thuộc thuoc[].nut hoặc là nút con của một nút trong thuoc[].nut.
      // Bỏ phần đuôi ".XX" đứng sau "<chữ số>." của mã 8 số dạng XXXX.XX.YY bằng (?<!\d\.).
      const maNhac = [...q.matchAll(/(?<!\d\.)\b(\d{4}\.\d{2}|\d{2}\.\d{2})\b/g)].map((m) => `bieu:${m[1].replace('.', '')}`);
      if (maNhac.length > 0) kq.cauCoMaHs += 1;
      const maNgoai = maNhac.filter((nut) => !bieu.has(nut) || !laConHoacTrung(nut, thuocNuts, bieu));
      if (maNgoai.length === 0) kq.dat.cong3 += 1;
      else {
        kq.loi.cong3 += 1;
        themMau('cong3', { id: e.id, cau: i, maNgoai, thuoc: [...thuocNuts] });
      }

      // Cổng 4: câu có nhắc "Chú giải" (không phân biệt hoa/thường) phải có ít nhất 1 canCuCau.id không phải bieu:
      if (/chú giải/iu.test(q)) {
        kq.cauCoChuGiai += 1;
        const coChuGiai = trichHopLe.some((c) => !c.id.startsWith('bieu:'));
        if (coChuGiai) kq.dat.cong4 += 1;
        else {
          kq.loi.cong4 += 1;
          themMau('cong4', { id: e.id, cau: i, q: q.slice(0, 120) });
        }
      }

      // Cổng 5: khi hoiKhach.bac là 6 hoặc 8, ít nhất 1 canCuCau.id phải là nút bieu: đúng bậc 6 hoặc 8 số (hoặc dòng con thuộc một nút trong thuoc)
      if (bac === 6 || bac === 8) {
        kq.cauBac6Hoac8 += 1;
        const reBac = bac === 6 ? /^bieu:\d{6}$/ : /^bieu:\d{8}$/;
        const coBac = trichHopLe.some((c) => {
          const nutId = c.id.split('#')[0];
          if (!nutId.startsWith('bieu:') || !bieu.has(nutId)) return false;
          if (reBac.test(nutId) && laConHoacTrung(nutId, thuocNuts, bieu)) return true;
          return laNutCon(nutId, thuocNuts, bieu) && (bac === 6 ? /^bieu:\d{6,8}$/.test(nutId) : /^bieu:\d{8}$/.test(nutId));
        });
        if (coBac) kq.dat.cong5 += 1;
        else {
          kq.loi.cong5 += 1;
          themMau('cong5', { id: e.id, cau: i, bac, thuoc: [...thuocNuts] });
        }
      }
    }
  }
  return kq;
}

export function chayKiem({ chuong = null } = {}) {
  g.nap();
  const bieu = napBieu();
  const thuMuc = path.join(GOC, 'data', 'thuc-the');
  const dsChuong = chuong && chuong.length
    ? chuong.map((c) => String(c).trim().padStart(2, '0'))
    : fs.readdirSync(thuMuc).filter((f) => /^\d{2}\.jsonl$/.test(f)).map((f) => f.slice(0, 2)).sort();

  const theoChuong = [];
  for (const ch of dsChuong) {
    const r = kiemChuong(ch, bieu);
    if (r) theoChuong.push(r);
  }
  const tong = theoChuong.reduce((acc, r) => {
    acc.thucTheCanHoi += r.thucTheCanHoi;
    acc.tongCauHoi += r.tongCauHoi;
    acc.tongTrich += r.tongTrich;
    acc.cauCoMaHs += r.cauCoMaHs;
    acc.cauCoChuGiai += r.cauCoChuGiai;
    acc.cauBac6Hoac8 += r.cauBac6Hoac8;
    for (const k of Object.keys(acc.loi)) acc.loi[k] += r.loi[k];
    for (const k of Object.keys(acc.dat)) acc.dat[k] += r.dat[k];
    return acc;
  }, {
    thucTheCanHoi: 0, tongCauHoi: 0, tongTrich: 0,
    cauCoMaHs: 0, cauCoChuGiai: 0, cauBac6Hoac8: 0,
    loi: { cong1: 0, cong2: 0, cong2Cau: 0, cong3: 0, cong4: 0, cong5: 0 },
    dat: { cong1: 0, cong2: 0, cong2Cau: 0, cong3: 0, cong4: 0, cong5: 0 },
  });
  const tongLoi = tong.loi.cong1 + tong.loi.cong2 + tong.loi.cong3 + tong.loi.cong4 + tong.loi.cong5;
  return { dsChuong, theoChuong, tong, tongLoi };
}

const laChinh = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (laChinh) {
  const argChuong = layThamSo('chuong');
  const chuong = argChuong ? argChuong.split(',').map((s) => s.trim()).filter(Boolean) : null;
  const kq = chayKiem({ chuong });
  const inJson = process.argv.includes('--json');
  const chiTiet = process.argv.includes('--chi-tiet');
  const chiDo = process.argv.includes('--chi-do');

  if (inJson) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(`kiem-cau-hoi-thi-truong (${kq.dsChuong.length} chương: ${kq.dsChuong.join(',')})`);
    for (const r of kq.theoChuong) {
      if (r.thucTheCanHoi === 0 && kq.dsChuong.length > 10) continue;
      console.log(
        `  Ch.${r.chuong}: ${r.thucTheCanHoi} thực thể / ${r.tongCauHoi} câu | `
        + `C1(canCu): ${r.dat.cong1}/${r.tongCauHoi} (lỗi ${r.loi.cong1}) | `
        + `C2(trich): ${r.dat.cong2}/${r.tongTrich} (lỗi ${r.loi.cong2}) | `
        + `C3(nhomThuoc): ${r.dat.cong3}/${r.tongCauHoi} (lỗi ${r.loi.cong3}, nhắc mã ${r.cauCoMaHs}) | `
        + `C4(chuGiai): ${r.dat.cong4}/${r.cauCoChuGiai} (lỗi ${r.loi.cong4}) | `
        + `C5(bac6_8): ${r.dat.cong5}/${r.cauBac6Hoac8} (lỗi ${r.loi.cong5})`
      );
      if (chiTiet) {
        for (const [cong, ds] of Object.entries(r.mauLoi)) {
          if (ds.length) console.log(`    mẫu ${cong}:`, JSON.stringify(ds));
        }
      }
    }
    const t = kq.tong;
    console.log(
      `TỔNG: ${t.thucTheCanHoi} thực thể, ${t.tongCauHoi} câu | `
      + `C1: ${t.dat.cong1}/${t.tongCauHoi} (lỗi ${t.loi.cong1}) | `
      + `C2: ${t.dat.cong2}/${t.tongTrich} (lỗi ${t.loi.cong2}) | `
      + `C3: ${t.dat.cong3}/${t.tongCauHoi} (lỗi ${t.loi.cong3}) | `
      + `C4: ${t.dat.cong4}/${t.cauCoChuGiai} (lỗi ${t.loi.cong4}) | `
      + `C5: ${t.dat.cong5}/${t.cauBac6Hoac8} (lỗi ${t.loi.cong5}) | `
      + `tổng lỗi=${kq.tongLoi}`
    );
  }
  process.exit(chiDo ? 0 : (kq.tongLoi > 0 ? 1 : 0));
}
