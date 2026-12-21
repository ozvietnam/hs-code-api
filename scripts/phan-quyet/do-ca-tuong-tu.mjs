#!/usr/bin/env node
// Đo tín hiệu "ca tương tự" (lib/tri-thuc/ca-tuong-tu.js, kho EBTI) trên hai bộ đề độc lập:
//   --bo=cross : phán quyết CROSS của Hải quan Mỹ; câu hỏi = tên hàng tiếng Anh trong tiêu đề; đáp án = 4 số đầu mã HTS (bỏ Ch.99).
//   --bo=vn    : thông báo phân loại của Hải quan Việt Nam (bộ thu-sach-hai-phan của do-hoi-thoai.mjs, data/precedents.json);
//                câu hỏi = phần tên hàng TIẾNG VIỆT đứng trước mô tả; đáp án = 4 số đầu mã đúng.
// Kiểu tìm: --kieu=tu (BM25 tiếng Anh), nghia (vector e5-small), lai (cộng hai phiếu), rrf (hợp nhất thứ hạng tương hỗ k=60 ở cấp bản ghi).
// Chấm: nhóm 4 số đứng đầu phiếu đúng (top-1), trong 3 nhóm đầu (top-3), và độ chính xác khi phiếu đầu chiếm từ 0,6 (tự tin).
// Dùng: node scripts/phan-quyet/do-ca-tuong-tu.mjs --bo=cross --de=<cross-de.jsonl> [--kieu=tu|rrf] [--k=20] [--bin] [--pool=1000]
//       node scripts/phan-quyet/do-ca-tuong-tu.mjs --bo=vn --kieu=nghia --nghia=<tiền tố> [--bin] [--uu-tien=<uu-tien-hs6.json>] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { docCoCli, laCoBat } from './chung-doc.mjs';
import { taoChiMucNhiPhan48, timNhiPhan48 } from './chi-muc-bin48.mjs';

const require = createRequire(import.meta.url);
const { timCaTuongTu, gopPhieu, nhungCau, timTheoNghia, napKho, napVec } = require('../../lib/tri-thuc/ca-tuong-tu.js');
export const RRF_K_MAC_DINH = 60;

/** Tên hàng từ tiêu đề phán quyết CROSS. */
export function cauTuTieuDe(s) {
  return String(s || '')
    .replace(/^\s*RE:\s*/i, '')
    .replace(/^\s*(the\s+)?(tariff\s+)?classification(,?\s+country of origin marking)?(\s+and\s+[a-z\s]+)?\s+of\s+/i, '')
    .replace(/\s+from\s+[A-Z][\w\s,.'()-]*$/u, '')
    .replace(/[.;]\s*$/, '')
    .trim();
}
export const ma4 = (hts) => String(hts || '').replace(/\D/g, '').slice(0, 4);

/** Phiếu theo nghĩa: trọng số mũ theo khoảng cách tới ca gần nhất (cosine của e5 dồn sát nhau). */
export function phieuNghia(dsCa, nhiet = 0.02) {
  if (!dsCa.length) return [];
  const dau = dsCa[0].diem;
  return gopPhieu(dsCa.map((c) => ({ ...c, diem: Math.exp((c.diem - dau) / nhiet) })));
}
/** Cộng hai bảng phiếu theo tỷ lệ. */
export function congPhieu(a, b) {
  const m = new Map();
  for (const p of [...a, ...b]) m.set(p.ma, (m.get(p.ma) || 0) + p.tyLe);
  const tong = [...m.values()].reduce((x, y) => x + y, 0) || 1;
  return [...m].map(([ma, v]) => ({ ma, tyLe: Math.round((v / tong) * 1000) / 1000 })).sort((x, y) => y.tyLe - x.tyLe || x.ma.localeCompare(y.ma));
}

export function napDe(bo, tepDe) {
  if (bo === 'cross') {
    return fs.readFileSync(tepDe, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      .map((d) => ({ id: d.so, cau: cauTuTieuDe(d.subject), dapAn: [...new Set((d.hts || []).map(ma4).filter((m) => m.length === 4 && !m.startsWith('99')))] }))
      .filter((d) => d.cau && d.dapAn.length);
  }
  throw new Error(`bộ đề lạ: ${bo}`);
}

/**
 * Hợp nhất thứ hạng tương hỗ có trọng số (Weighted RRF, k=60) ở CẤP BẢN GHI trước khi bỏ phiếu nhóm.
 * Giữ chặt bất biến L3 (chiThamKhao: true — chỉ là tín hiệu tham khảo, không tự chốt mã từ án lệ ngoại).
 */
export function hopNhatRrf({
  lexicalHits = [],
  vectorHits = [],
  dimensionHits = [],
  weights = { lexical: 1.0, vector: 1.0, dimension: 1.3 },
  k = RRF_K_MAC_DINH,
  topK = 40,
  hs2017Boost = 1.0,
} = {}) {
  const safeK = Math.max(1, Number(k) || RRF_K_MAC_DINH);
  const w = { lexical: Math.max(0, Number(weights?.lexical ?? 1.0) || 0), vector: Math.max(0, Number(weights?.vector ?? 1.0) || 0), dimension: Math.max(0, Number(weights?.dimension ?? 1.3) || 0) };
  const theoMa = new Map();
  const nap = (ds, tenKenh, trongSo) => {
    if (!(trongSo > 0) || !Array.isArray(ds)) return;
    ds.forEach((item, idx) => {
      const ma = String(item?.so || item?.id || '').trim();
      if (!ma) return;
      const hang = idx + 1;
      const cu = theoMa.get(ma) || { ...item, so: ma, rrfScore: 0, soKenhTrung: 0, hangKenh: { lexical: null, vector: null, dimension: null } };
      if (cu.hangKenh[tenKenh] === null) {
        cu.hangKenh[tenKenh] = hang;
        cu.rrfScore += trongSo / (safeK + hang);
        cu.soKenhTrung += 1;
      }
      if (!cu.hs6 && item.hs6) cu.hs6 = item.hs6;
      theoMa.set(ma, cu);
    });
  };
  nap(lexicalHits, 'lexical', w.lexical);
  nap(vectorHits, 'vector', w.vector);
  nap(dimensionHits, 'dimension', w.dimension);
  const ra = [...theoMa.values()].map((x) => {
    const boost = hs2017Boost !== 1.0 && /^HS20(17|22)$/.test(String(x.hsBan || '')) ? hs2017Boost : 1.0;
    return { ...x, rrfScore: Math.round(x.rrfScore * boost * 1_000_000) / 1_000_000, chiThamKhao: true };
  });
  ra.sort((a, b) => b.rrfScore - a.rrfScore || b.soKenhTrung - a.soKenhTrung || a.so.localeCompare(b.so));
  return ra.slice(0, Math.max(1, Math.floor(Number(topK) || 40)));
}

/** Gộp phiếu theo nhóm 4/6 số từ danh sách bản ghi đã hợp nhất RRF (giữ chiThamKhao: true). */
export function gopPhieuRrf(dsRrf = [], { cap = 4 } = {}) {
  const safeCap = cap === 6 ? 6 : 4;
  const gop = new Map();
  let tong = 0;
  for (const r of Array.isArray(dsRrf) ? dsRrf : []) {
    const ma = String(r?.hs6 || '').replace(/\D/g, '').slice(0, safeCap);
    const diem = Math.max(0, Number(r?.rrfScore) || 0);
    if (ma.length < safeCap || !(diem > 0)) continue;
    const g = gop.get(ma) || { ma, phieu: 0, soCa: 0, soKenhTrung: 0, viDu: [], chiThamKhao: true };
    g.phieu += diem;
    g.soCa += 1;
    if (Number(r.soKenhTrung) >= 2) g.soKenhTrung += 1;
    if (g.viDu.length < 3 && r.so) g.viDu.push(r.so);
    gop.set(ma, g);
    tong += diem;
  }
  return [...gop.values()]
    .map((g) => ({ ...g, phieu: Math.round(g.phieu * 1_000_000) / 1_000_000, tyLe: tong > 0 ? Math.round((g.phieu / tong) * 1000) / 1000 : 0 }))
    .sort((a, b) => b.phieu - a.phieu || b.soKenhTrung - a.soKenhTrung || a.ma.localeCompare(b.ma));
}

export async function cham(de, { kieu = 'tu', k = 20, lapTuKhoa = 2, tienTo = null, nguong = 0.6, uuTien = null, dungBin48 = false, poolK = 1000, rrfK = RRF_K_MAC_DINH, rrfTop = 40, thuMuc = null, nhungFn = null } = {}) {
  const tk = { tong: 0, top1: 0, top3: 0, tuTin: 0, tuTinDung: 0, rong: 0 };
  const theoBac = {};
  const tm = thuMuc || undefined;
  const tuyKho = tm ? { thuMuc: tm } : {};
  let chiMucBin = null; let khoVec = null; let dsKho = null;
  if (dungBin48 && kieu !== 'tu' && tienTo) {
    dsKho = napKho(tm).ds;
    khoVec = napVec(tienTo, tuyKho);
    if (khoVec) chiMucBin = taoChiMucNhiPhan48(khoVec.v, khoVec.n, khoVec.chieu);
  }
  const timVec = (qVec) => (chiMucBin ? timNhiPhan48(chiMucBin, khoVec.v, dsKho, qVec, { k, poolK }) : timTheoNghia(qVec, { k, tienTo, ...tuyKho }));
  for (const d of de) {
    const dapAn = new Set(d.dapAn);
    tk.tong += 1;
    const dsTu = kieu !== 'nghia' ? timCaTuongTu(d.cau, { k, lapTuKhoa, ...tuyKho }) : [];
    const dsVec = kieu !== 'tu' ? timVec(await (nhungFn || nhungCau)(d.cau)) : [];
    let phieu = [];
    if (kieu === 'tu') phieu = gopPhieu(dsTu);
    else if (kieu === 'nghia') phieu = phieuNghia(dsVec);
    else if (kieu === 'rrf') phieu = gopPhieuRrf(hopNhatRrf({ lexicalHits: dsTu, vectorHits: dsVec, k: rrfK, topK: rrfTop }));
    else phieu = congPhieu(gopPhieu(dsTu), phieuNghia(dsVec));
    const bac = uuTien ? (uuTien.get(d.dapAn[0]) || 'ngoai') : null;
    if (bac) { theoBac[bac] ||= { tong: 0, top1: 0 }; theoBac[bac].tong += 1; }
    if (!phieu.length) { tk.rong += 1; continue; }
    const dung1 = dapAn.has(phieu[0].ma);
    if (dung1) { tk.top1 += 1; if (bac) theoBac[bac].top1 += 1; }
    if (phieu.slice(0, 3).some((p) => dapAn.has(p.ma))) tk.top3 += 1;
    if (phieu[0].tyLe >= nguong) { tk.tuTin += 1; if (dung1) tk.tuTinDung += 1; }
  }
  return { ...tk, theoBac };
}

/** Phân tích và kiểm tra tham số CLI trước khi nạp kho hay mô hình. */
export function phanTichTuyChonCli(argv = process.argv.slice(2)) {
  const t = docCoCli(argv);
  const bo = typeof t.bo === 'string' ? t.bo : 'cross';
  const kieu = typeof t.kieu === 'string' ? t.kieu : 'tu';
  const loi = [];
  if (!['cross', 'vn'].includes(bo)) loi.push(`--bo phải là cross hoặc vn (nhận ${bo})`);
  if (!['tu', 'nghia', 'lai', 'rrf'].includes(kieu)) loi.push(`--kieu phải là tu, nghia, lai hoặc rrf (nhận ${kieu})`);
  if (bo === 'cross' && (typeof t.de !== 'string' || !fs.existsSync(t.de))) loi.push('--bo=cross cần --de=<tệp đề có thật>');
  if (kieu !== 'tu' && (typeof t.nghia !== 'string' || !fs.existsSync(`${t.nghia}.json`) || !fs.existsSync(`${t.nghia}.vec`))) loi.push('--kieu=nghia|lai|rrf cần --nghia=<tiền tố> có đủ <tiền tố>.json và <tiền tố>.vec');
  if (t['uu-tien'] !== undefined && (typeof t['uu-tien'] !== 'string' || !fs.existsSync(t['uu-tien']))) loi.push('--uu-tien trỏ tới tệp không có');
  return {
    loi,
    cauHinh: {
      bo,
      deTep: t.de || null,
      uuTienTep: t['uu-tien'] || null,
      json: laCoBat(t.json),
      tuyChon: {
        kieu,
        k: Number(t.k || 20) || 20,
        lapTuKhoa: Number(t['lap-tu-khoa'] || 2) || 2,
        tienTo: typeof t.nghia === 'string' ? t.nghia : null,
        dungBin48: laCoBat(t.bin),
        poolK: Number(t.pool || 1000) || 1000,
        rrfK: Number(t['rrf-k'] || RRF_K_MAC_DINH) || RRF_K_MAC_DINH,
        rrfTop: Number(t['rrf-top'] || 40) || 40,
      },
    },
  };
}

const laChinh = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (laChinh) {
  const { loi, cauHinh } = phanTichTuyChonCli(process.argv.slice(2));
  if (loi.length) { console.error(loi.join('\n')); process.exit(2); }
  let de;
  if (cauHinh.bo === 'vn') {
    const { napBoThu } = await import('../do-hoi-thoai.mjs');
    de = napBoThu('thu-sach-hai-phan', 1).ds.map((c) => ({ id: c.id, cau: c.loiMoDau, dapAn: [String(c.maDung).slice(0, 4)] }));
  } else {
    de = napDe('cross', cauHinh.deTep);
  }
  let uuTien = null;
  if (cauHinh.uuTienTep) {
    uuTien = new Map();
    for (const o of JSON.parse(fs.readFileSync(cauHinh.uuTienTep, 'utf8')).ma || []) {
      const m = String(o.hs6).slice(0, 4); const b = `bac${o.bac}`;
      if (!uuTien.has(m) || uuTien.get(m) > b) uuTien.set(m, b);
    }
  }
  const kq = await cham(de, { ...cauHinh.tuyChon, uuTien });
  if (cauHinh.json) console.log(JSON.stringify(kq));
  else {
    console.log(`bộ ${cauHinh.bo}, kiểu ${cauHinh.tuyChon.kieu}: ${kq.tong} đề | đúng nhóm 4 số đứng đầu: ${kq.top1} | trong 3 nhóm đầu: ${kq.top3} | không ra ca nào: ${kq.rong}`);
    console.log(`tự tin (phiếu đầu từ 0,6): ${kq.tuTin} ca, đúng ${kq.tuTinDung}`);
    for (const [b, v] of Object.entries(kq.theoBac).sort()) console.log(`  ${b}: ${v.top1}/${v.tong} đúng đầu`);
  }
}
