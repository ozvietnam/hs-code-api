#!/usr/bin/env node
/**
 * Dựng bảng ánh xạ tên dữ kiện → trục bản chất (ADR-0023 mục 3). Tất định, 0 LLM.
 *
 *   node scripts/ban-chat/dung-anh-xa.mjs          in thống kê, không ghi
 *   node scripts/ban-chat/dung-anh-xa.mjs --ghi    ghi data/ban-chat/anh-xa-du-kien.json
 *
 * Thứ tự: bảng ghi đè tay (data/ban-chat/ghi-de-tay.json) thắng bộ luật đề xuất (lib/ban-chat/luat-xep-truc.js).
 * Tên viết liền kiểu camelCase đã được đọc soát từng tên ngày 24/12/2026 nên mang CLAUDE_DUYET;
 * tên dài viết bằng gạch dưới do máy xếp, mang MAY_SUY.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { GOC, docJson } from '../lib-luat.mjs';

const require = createRequire(import.meta.url);
const { deXuatTruc } = require('../../lib/ban-chat/luat-xep-truc.js');
const { duyetDieuKien } = require('../../lib/ban-chat/duyet-dieu-kien.js');

const RE_TEP_NHOM = /^\d{4}\.json$/;
const THU_MUC = path.join(GOC, 'data', 'so-tay');
const DICH = path.join(GOC, 'data', 'ban-chat', 'anh-xa-du-kien.json');

export function gomTenDuKien() {
  const ten = new Map();
  let soNhom = 0; let soLuot = 0;
  for (const tep of fs.readdirSync(THU_MUC).filter((t) => RE_TEP_NHOM.test(t)).sort()) {
    soNhom += 1;
    duyetDieuKien(JSON.parse(fs.readFileSync(path.join(THU_MUC, tep), 'utf8')), (dk) => {
      soLuot += 1;
      if (!ten.has(dk.fact)) ten.set(dk.fact, { luot: 0, phep: new Set() });
      const e = ten.get(dk.fact); e.luot += 1; e.phep.add(String(dk.op));
    });
  }
  return { ten, soNhom, soLuot };
}

export function dungAnhXa() {
  const bang = docJson('data/ban-chat/bang-truc.json');
  const ghiDe = docJson('data/ban-chat/ghi-de-tay.json');
  const hopLe = new Set([...bang.truc.map((t) => t.id), ...bang.ngoaiThuoc.map((t) => t.id), bang.chuaXep.id]);
  const { ten, soNhom, soLuot } = gomTenDuKien();
  const anhXa = {};
  const dem = {};
  for (const tenDk of [...ten.keys()].sort()) {
    const e = ten.get(tenDk);
    const camel = !tenDk.includes('_');
    let dong;
    if (Object.prototype.hasOwnProperty.call(ghiDe.ghiDe, tenDk)) dong = [ghiDe.ghiDe[tenDk], 'GHI_DE', ghiDe.nguonLoai];
    else {
      const r = deXuatTruc(tenDk, [...e.phep]);
      dong = [r.truc, r.cach, camel && r.truc !== bang.chuaXep.id ? 'CLAUDE_DUYET' : 'MAY_SUY'];
    }
    if (!hopLe.has(dong[0])) throw new Error(`trục lạ "${dong[0]}" cho tên "${tenDk}"`);
    anhXa[tenDk] = dong;
    (dem[dong[0]] ??= { ten: 0, luot: 0 }); dem[dong[0]].ten += 1; dem[dong[0]].luot += e.luot;
  }
  const ghiDeMoCoi = Object.keys(ghiDe.ghiDe).filter((k) => !ten.has(k));
  return {
    tep: {
      phienBan: 'anh-xa-du-kien@1',
      bangTruc: bang.phienBan,
      ghiChu: 'Mỗi dòng: tên dữ kiện → [trục, cách xếp, ai xếp]. Tệp do scripts/ban-chat/dung-anh-xa.mjs --ghi sinh; không sửa tay (sửa data/ban-chat/ghi-de-tay.json).',
      anhXa,
    },
    dem, soNhom, soLuot, soTen: ten.size, ghiDeMoCoi,
  };
}

// Mỗi tên dữ kiện một dòng để diff đọc được.
export function chuoiTep(tep) {
  const { anhXa, ...dau } = tep;
  const than = Object.entries(anhXa).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  return `${JSON.stringify(dau, null, 1).replace(/\n}$/, '')},\n "anhXa": {\n${than}\n }\n}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const kq = dungAnhXa();
  console.log(`sổ tay: ${kq.soNhom} nhóm · điều kiện có tên dữ kiện: ${kq.soLuot} lượt · tên khác nhau: ${kq.soTen}`);
  for (const [k, v] of Object.entries(kq.dem).sort((a, b) => b[1].luot - a[1].luot)) {
    console.log(`${String(v.luot).padStart(6)} lượt ${String(v.ten).padStart(5)} tên  ${k}`);
  }
  if (process.argv.includes('--ghi')) { fs.writeFileSync(DICH, chuoiTep(kq.tep)); console.log(`đã ghi ${path.relative(GOC, DICH)}`); }
}
