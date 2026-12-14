#!/usr/bin/env node
// scripts/kiem-lot-bo-thu-3099.mjs — Cổng kiểm chống lọt bộ thử 1.815 ca thu-sach-hai-phan cho dữ liệu G10 (#3099).
// Chỉ đọc, 0 lượt LLM, không mạng. Không dùng ký tự phần trăm ASCII.
import './test-isolate-data.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { napBoThu } from './do-hoi-thoai.mjs';

const require = createRequire(import.meta.url);
const { chuanSoThongBao, rutSoThongBao } = require('../lib/tri-thuc/chia-doi-tb-tchq');

const DO_DAI_SUBSTRING_MIN = 48;

export function khongDau(s) {
  return String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tachSoTbTuCaseId(caseId) {
  const s = String(caseId || '');
  const idx = s.indexOf(':');
  const sau = idx >= 0 ? s.slice(idx + 1) : s;
  const goc = sau.split('#')[0];
  return chuanSoThongBao(goc);
}

export function xayChiMucBoThu3099() {
  const { ds: boThu } = napBoThu('thu-sach-hai-phan', 1);
  const tapCaseId = new Set();
  const tapSoTb = new Set();
  const tapMoTaChuan = new Set();
  const dsMoTaDai = [];

  for (const c of boThu) {
    if (c.id) tapCaseId.add(String(c.id).trim());
    const soTb = tachSoTbTuCaseId(c.id);
    if (soTb) tapSoTb.add(soTb);
    for (const s of rutSoThongBao(c.id)) tapSoTb.add(s);

    const truong = [
      { loai: 'ten', text: c.ten, choSubstring: true },
      { loai: 'loiMoDau', text: c.loiMoDau, choSubstring: false },
      { loai: 'hoSoThat', text: c.hoSoThat, choSubstring: true },
    ];
    for (const t of truong) {
      const k = khongDau(t.text);
      if (!k) continue;
      tapMoTaChuan.add(k);
      if (t.choSubstring && k.length >= DO_DAI_SUBSTRING_MIN) {
        dsMoTaDai.push({ id: c.id, loai: t.loai, k });
      }
    }
  }

  return {
    tongBoThu: boThu.length,
    tapCaseId,
    tapSoTb,
    tapMoTaChuan,
    dsMoTaDai,
  };
}

export function kiemBanGhiLotBoThu(row, chiMuc) {
  const nguonId = String(row?.nguonId || '');
  const id = String(row?.id || '');
  const moTa = String(row?.moTa || '');

  // 1. Kiểm trùng mã ca / số thông báo
  const ungVienId = [nguonId, id, ...id.split(':').slice(1)];
  for (const u of ungVienId) {
    if (u && chiMuc.tapCaseId.has(u.trim())) {
      return { loai: 'ID_TRUNG', lyDo: `trùng caseId ${u.trim()}` };
    }
  }
  const cacSoTb = new Set([
    ...rutSoThongBao(nguonId),
    ...rutSoThongBao(id),
    ...rutSoThongBao(moTa),
  ]);
  if (nguonId.includes('/')) {
    const chuan = chuanSoThongBao(nguonId.replace(/^tb:/i, '').split('#')[0].split(':')[0]);
    if (chuan) cacSoTb.add(chuan);
  }
  for (const so of cacSoTb) {
    if (chiMuc.tapSoTb.has(so)) {
      return { loai: 'ID_TRUNG', lyDo: `trùng số thông báo ${so}` };
    }
  }

  // 2. Kiểm trùng mô tả sau chuẩn hoá (bỏ dấu, chữ thường, gọn khoảng trắng)
  const k = khongDau(moTa);
  if (k) {
    if (chiMuc.tapMoTaChuan.has(k)) {
      return { loai: 'MO_TA_TRUNG', lyDo: `trùng mô tả chuẩn hoá (${k.slice(0, 80)})` };
    }
    if (k.length >= DO_DAI_SUBSTRING_MIN) {
      for (const b of chiMuc.dsMoTaDai) {
        const minL = Math.min(k.length, b.k.length);
        const maxL = Math.max(k.length, b.k.length);
        if (minL * 2 >= maxL && (k.includes(b.k) || b.k.includes(k))) {
          return {
            loai: 'MO_TA_TRUNG',
            lyDo: `trùng đoạn dài với ${b.id} (${b.loai})`,
          };
        }
      }
    }
  }

  return null;
}

function docCacDongJsonl(duLieuPath) {
  const abs = path.resolve(duLieuPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Không tìm thấy đường dẫn dữ liệu: ${abs}`);
  }
  const st = fs.statSync(abs);
  let tepDs = [];
  if (st.isFile()) {
    tepDs = [abs];
  } else if (st.isDirectory()) {
    const allFile = path.join(abs, 'all.jsonl');
    if (fs.existsSync(allFile)) {
      tepDs = [allFile];
    } else {
      for (const ten of ['train.jsonl', 'val.jsonl', 'holdout.jsonl']) {
        const p = path.join(abs, ten);
        if (fs.existsSync(p)) tepDs.push(p);
      }
    }
  }
  if (!tepDs.length) {
    throw new Error(`Không tìm thấy tệp JSONL hợp lệ tại: ${abs}`);
  }

  const rows = [];
  for (const tep of tepDs) {
    const lines = fs.readFileSync(tep, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const dong = lines[i].trim();
      if (!dong) continue;
      rows.push(JSON.parse(dong));
    }
  }
  return rows;
}

export function kiemLotBoThu(duLieuPath) {
  const chiMuc = xayChiMucBoThu3099();
  const rows = docCacDongJsonl(duLieuPath);
  let soTrungId = 0;
  let soTrungMoTa = 0;
  const mauTrung = [];

  for (const row of rows) {
    const kq = kiemBanGhiLotBoThu(row, chiMuc);
    if (!kq) continue;
    if (kq.loai === 'ID_TRUNG') soTrungId += 1;
    else soTrungMoTa += 1;
    if (mauTrung.length < 20) {
      mauTrung.push({
        id: row?.id || null,
        nguon: row?.nguon || null,
        nguonId: row?.nguonId || null,
        loai: kq.loai,
        lyDo: kq.lyDo,
      });
    }
  }

  return {
    tongViDu: rows.length,
    tongBoThu: chiMuc.tongBoThu,
    soTrungId,
    soTrungMoTa,
    tongTrung: soTrungId + soTrungMoTa,
    mauTrung,
  };
}

function phanTichThamSo(argv) {
  let duLieu = null;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a.startsWith('--du-lieu=')) duLieu = a.slice('--du-lieu='.length);
    else if (a === '--du-lieu' && i + 1 < argv.length) {
      duLieu = argv[i + 1];
      i += 1;
    }
  }
  return { duLieu, json };
}

const laMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (laMain) {
  const { duLieu, json } = phanTichThamSo(process.argv.slice(2));
  if (!duLieu) {
    console.error('Thiếu --du-lieu <file-hoac-thu-muc>');
    process.exit(2);
  }
  let kq;
  try {
    kq = kiemLotBoThu(duLieu);
  } catch (err) {
    console.error(err.message || String(err));
    process.exit(2);
  }
  if (json) {
    console.log(JSON.stringify(kq, null, 2));
  } else {
    console.log(
      `kiem-lot-bo-thu-3099: tongViDu=${kq.tongViDu} tongBoThu=${kq.tongBoThu} ` +
      `soTrungId=${kq.soTrungId} soTrungMoTa=${kq.soTrungMoTa} tongTrung=${kq.tongTrung}`,
    );
    for (const m of kq.mauTrung) {
      console.log(`  TRUNG [${m.loai}] ${m.id || m.nguonId}: ${m.lyDo}`);
    }
  }
  process.exit(kq.tongTrung === 0 ? 0 : 1);
}
