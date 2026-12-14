#!/usr/bin/env node
// scripts/lan-duyet.mjs — Xếp một PR vào LÀN DUYỆT theo rủi ro (ADR-0020). Tất định, không LLM.
//
//   Làn 2 — cửa một chiều: khoá và cơ chế gộp, triển khai, mở đường vào, quyền riêng tư và chuỗi mô hình, bật sẵn một cờ đổi
//           quyết định LLM hoặc gỡ cờ đó. Sai thì khó quay lại hoặc lộ ra ngoài.
//   Làn 0 — chỉ gồm tệp trong danh sách trắng (phiếu giao việc, ghi chép việc, lịch sử, hai tệp trạng thái dự án).
//   Làn 1 — mọi PR còn lại. Trong làn 1, PR chạm VÙNG KHOÁ (định nghĩa sẵn ở .github/qt-duyet/qt-duyet.mjs) vẫn cần chữ ký như cũ.
// Một tệp làn 2 là đủ để cả PR vào làn 2. Làn 0 đòi MỌI tệp thuộc danh sách trắng.
//
// Dùng:
//   git diff --name-only origin/main...HEAD | node scripts/lan-duyet.mjs            # xếp làn cho nhánh đang đứng (đọc bảng cờ của main để so)
//   node scripts/lan-duyet.mjs --do=200                                             # đo N PR đã gộp gần nhất qua `gh api` (chỉ đọc)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { thuocVungKhoa } from '../.github/qt-duyet/qt-duyet.mjs';

const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PHIEN_BAN = 'lan-duyet@2';

/** Cửa một chiều theo đường dẫn. Mỗi mục: [biểu thức, mã lý do]. */
export const LAN_2 = [
  [/^\.github\//, 'KHOA_VA_CI'],
  // Chính bộ xếp làn: cổng CI `lan-duyet` chạy tệp này, nên nới nó là nới cổng. Không để nó tự xếp mình vào làn 1.
  [/^scripts\/lan-duyet\.mjs$/, 'KHOA_VA_CI'],
  [/^Dockerfile/, 'TRIEN_KHAI'], [/^docker-compose/, 'TRIEN_KHAI'], [/^package(-lock)?\.json$/, 'TRIEN_KHAI'], [/^server\.js$/, 'TRIEN_KHAI'],
  [/^routes\.json$/, 'MO_DUONG_VAO'], [/^lib\/auth\.js$/, 'MO_DUONG_VAO'], [/^lib\/cors\.js$/, 'MO_DUONG_VAO'], [/^lib\/public-access\.js$/, 'MO_DUONG_VAO'], [/^lib\/public-llm(-meter)?\.js$/, 'MO_DUONG_VAO'],
  [/^lib\/llm-privacy\.js$/, 'RIENG_TU_VA_CHUOI_MO_HINH'], [/^lib\/privacy-filter\.js$/, 'RIENG_TU_VA_CHUOI_MO_HINH'], [/^lib\/llm-tier\.js$/, 'RIENG_TU_VA_CHUOI_MO_HINH'], [/^lib\/llm\.mjs$/, 'RIENG_TU_VA_CHUOI_MO_HINH'],
];
/** Danh sách trắng của làn 0. Cố ý hẹp: quyết định kiến trúc, khế ước, luật và hướng dẫn cho tác nhân KHÔNG nằm ở đây. */
export const LAN_0 = [/^docs\/giao-viec\//, /^docs\/viec\//, /^docs\/lich-su\//, /^docs\/activeContext\.md$/, /^docs\/roadmap\.md$/];
const TEP_BANG_CO = 'data/luat/bang-co.json';

/** Cờ đổi quyết định LLM chuyển sang bật sẵn, hoặc bị gỡ khỏi bảng: cửa một chiều dù đường dẫn chỉ là bảng cờ. */
export function soBangCo(truoc, sau) {
  const ds = (b) => new Map(((b && Array.isArray(b.co)) ? b.co : []).filter((c) => c && c.ten).map((c) => [c.ten, c]));
  const a = ds(truoc); const b = ds(sau); const ra = [];
  for (const [ten, c] of b) if (c.doiQuyetDinhLLM === true && c.macDinhBat === true && !(a.get(ten) && a.get(ten).macDinhBat === true)) ra.push({ tep: TEP_BANG_CO, luat: 'BAT_SAN_CO_DOI_QUYET_DINH_LLM', co: ten });
  for (const [ten, c] of a) if (c.doiQuyetDinhLLM === true && !b.has(ten)) ra.push({ tep: TEP_BANG_CO, luat: 'GO_CO_DOI_QUYET_DINH_LLM', co: ten });
  return ra;
}

/**
 * @param {{tep: string[], bangCoTruoc?: object, bangCoSau?: object}} dauVao
 * @returns {{phienBan: string, lan: 0|1|2, lyDo: {tep: string, luat: string, co?: string}[], vungKhoa: boolean, chuaSoBangCo: boolean}}
 */
export function phanLan({ tep, bangCoTruoc, bangCoSau } = {}) {
  const ds = [...new Set((Array.isArray(tep) ? tep : []).map((t) => String(t || '').trim()).filter(Boolean))];
  const lyDo = [];
  for (const t of ds) { const m = LAN_2.find(([re]) => re.test(t)); if (m) lyDo.push({ tep: t, luat: m[1] }); }
  const chamBangCo = ds.includes(TEP_BANG_CO);
  const coHaiBan = Boolean(bangCoTruoc && bangCoSau);
  if (chamBangCo && coHaiBan) lyDo.push(...soBangCo(bangCoTruoc, bangCoSau));
  const vungKhoa = ds.some(thuocVungKhoa);
  // Chạm bảng cờ mà không có hai bản để so thì không biết có bật sẵn cờ nào không: báo rõ, không im lặng coi là làn 1 sạch.
  const chuaSoBangCo = chamBangCo && !coHaiBan;
  const lan = lyDo.length ? 2 : (ds.length > 0 && ds.every((t) => LAN_0.some((re) => re.test(t))) ? 0 : 1);
  return { phienBan: PHIEN_BAN, lan, lyDo, vungKhoa, chuaSoBangCo };
}

// ── Dòng lệnh ───────────────────────────────────────────────────────────────────────────────────────────
const gh = (duong) => JSON.parse(execFileSync('gh', ['api', duong], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const trungVi = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const g = Math.floor(s.length / 2); return s.length - 2 * g ? s[g] : (s[g - 1] + s[g]) / 2; };
const tron = (x) => (x == null ? 'không có' : String(Math.round(x * 100) / 100).replace('.', ','));

function doPrDaGop(n, repo) {
  const pr = [];
  for (let trang = 1; pr.length < n && trang <= 10; trang += 1) {
    const ds = gh(`repos/${repo}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100&page=${trang}`);
    if (!ds.length) break;
    pr.push(...ds.filter((p) => p.merged_at));
  }
  pr.sort((a, b) => (a.merged_at < b.merged_at ? 1 : -1));
  const chon = pr.slice(0, n);
  const nhom = { 0: [], 1: [], 2: [] }; const lyDo = {}; let chamBangCo = 0; let vungKhoaLan1 = 0; const dong = [];
  for (const p of chon) {
    const tep = gh(`repos/${repo}/pulls/${p.number}/files?per_page=100`);
    const r = phanLan({ tep: tep.map((t) => t.filename) });
    const gio = (Date.parse(p.merged_at) - Date.parse(p.created_at)) / 3600000;
    const soDong = tep.reduce((s, t) => s + t.additions + t.deletions, 0);
    nhom[r.lan].push({ so: p.number, gio, soDong }); dong.push(soDong);
    for (const l of r.lyDo) lyDo[l.luat] = (lyDo[l.luat] || 0) + 1;
    if (r.chuaSoBangCo) chamBangCo += 1;
    if (r.lan === 1 && r.vungKhoa) vungKhoaLan1 += 1;
  }
  console.log(`[lan-duyet] ${repo}: ${chon.length} PR đã gộp gần nhất, từ ${chon.at(-1)?.merged_at} đến ${chon[0]?.merged_at}`);
  for (const l of [0, 1, 2]) console.log(`    làn ${l}: ${nhom[l].length} PR | giờ từ lúc mở tới lúc gộp: trung vị ${tron(trungVi(nhom[l].map((x) => x.gio)))}, dài nhất ${tron(Math.max(0, ...nhom[l].map((x) => x.gio)))} | số dòng đổi trung vị ${tron(trungVi(nhom[l].map((x) => x.soDong)))}`);
  console.log(`    trong làn 1: ${vungKhoaLan1} PR chạm vùng khoá (cần chữ ký như hiện nay)`);
  console.log(`    lý do vào làn 2 (đếm theo tệp): ${JSON.stringify(lyDo)} | PR làn 2: ${nhom[2].map((x) => `#${x.so}`).join(', ') || 'không có'}`);
  console.log(`    PR chạm bảng cờ mà phép đo này không so được hai bản: ${chamBangCo} (số PR làn 2 vì bật sẵn cờ chưa đếm được)`);
  console.log(`    cỡ PR: trung vị ${tron(trungVi(dong))} dòng | trên 400 dòng: ${dong.filter((x) => x > 400).length} PR | trên 1.000 dòng: ${dong.filter((x) => x > 1000).length} PR`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const thamSo = (ten) => (process.argv.find((a) => a.startsWith(`--${ten}=`)) || '').split('=')[1];
  if (thamSo('do')) {
    doPrDaGop(Number(thamSo('do')) || 100, thamSo('repo') || 'ozvietnam/hs-code-api');
  } else {
    const tep = (thamSo('tep') ? thamSo('tep').split(',') : fs.readFileSync(0, 'utf8').split('\n')).map((x) => x.trim()).filter(Boolean);
    let bangCoTruoc; let bangCoSau;
    if (tep.includes(TEP_BANG_CO)) {
      try { bangCoTruoc = JSON.parse(execFileSync('git', ['show', `${thamSo('goc') || 'origin/main'}:${TEP_BANG_CO}`], { cwd: GOC, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })); } catch { bangCoTruoc = undefined; }
      try { bangCoSau = JSON.parse(fs.readFileSync(path.join(GOC, TEP_BANG_CO), 'utf8')); } catch { bangCoSau = undefined; }
    }
    const r = phanLan({ tep, bangCoTruoc, bangCoSau });
    console.log(`LÀN ${r.lan}${r.lan === 1 && r.vungKhoa ? ' (chạm vùng khoá: cần chữ ký)' : ''}${r.chuaSoBangCo ? ' — CHƯA SO ĐƯỢC BẢNG CỜ, coi như chưa xếp xong' : ''}`);
    for (const l of r.lyDo) console.log(`  làn 2 vì ${l.luat}: ${l.tep}${l.co ? ` (${l.co})` : ''}`);
    process.exit(r.chuaSoBangCo ? 2 : 0);
  }
}
