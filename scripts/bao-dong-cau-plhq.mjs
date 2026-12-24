#!/usr/bin/env node
/**
 * Báo động khi cầu oz-wiki-plhq → kho này (.github/workflows/plhq-sync.yml) tắc quá 24 giờ (#3311).
 *
 * Hai kiểu tắc đã xảy ra thật, cả hai đều không ai được báo:
 *   CAU_DO   — cầu đỏ liên tục (22–24/12/2026: 17 lượt), sổ văn bản trên máy thật đứng ở bản 17/12.
 *   PR_TREO  — cầu xanh nhưng PR đồng bộ mở nhiều ngày không gộp (#3179, từ 17/12/2026).
 *
 * Luật: báo khi (cầu đỏ VÀ lượt xanh gần nhất cách > 24 giờ) HOẶC (PR đồng bộ mở > 24 giờ). Chỉ giữ một thẻ: còn tắc thì sửa
 * thân, hết cả hai thì tự đóng. Script không gộp, không duyệt, không sửa PR nào.
 *
 * Trong cầu:   GITHUB_TOKEN=… KET_QUA_JOB=… node scripts/bao-dong-cau-plhq.mjs --log=<tệp log npm test>
 * Chạy khô:    GITHUB_TOKEN=… node scripts/bao-dong-cau-plhq.mjs --kho [--repo=chu/kho] [--log=<tệp>]   (chỉ đọc, in quyết định)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TIEU_DE = 'Cầu văn bản PLHQ đang tắc (tự động)';
export const NHANH_CAU = 'auto/plhq-sync';
export const HAN_GIO = 24;
const TOI_DA_DONG = 10;
const TOI_DA_KY_TU = 200;
const BOT = 'github-actions[bot]';
const LA_DO = new Set(['failure', 'timed_out', 'startup_failure']);

/** Tuổi tính bằng giờ. Thiếu mốc hoặc mốc hỏng → vô hạn: thà báo thừa còn hơn im lặng. */
const tuoiGio = (moc, bayGio) => { const t = Date.parse(moc || ''); return Number.isFinite(t) ? (Date.parse(bayGio) - t) / 3600e3 : Infinity; };
const gio = (moc) => `${new Date(moc).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

/**
 * Rút tình trạng cầu từ danh sách lượt chạy. Lượt huỷ / bỏ qua không có kết luận: không tính đỏ, cũng không cắt chuỗi đỏ.
 * @returns {{ketQua: 'success'|'failure'|null, lanXanhCuoi: string|null, doTu: string|null, soDoLienTiep: number}}
 */
export function tomTatLichSu({ luot = [], idHienTai = null, ketQuaHienTai = null, bayGio }) {
  const moc = (r) => r.run_started_at || r.created_at;
  const ds = luot.filter((r) => String(r.id) !== String(idHienTai)).sort((a, b) => Date.parse(moc(b)) - Date.parse(moc(a)));
  if (ketQuaHienTai) {
    const nay = luot.find((r) => String(r.id) === String(idHienTai));
    ds.unshift({ conclusion: ketQuaHienTai, created_at: nay ? moc(nay) : bayGio });
  }
  const co = ds.filter((r) => r.conclusion === 'success' || LA_DO.has(r.conclusion));
  const viTriXanh = co.findIndex((r) => r.conclusion === 'success');
  const chuoiDo = viTriXanh < 0 ? co : co.slice(0, viTriXanh);
  return {
    ketQua: co.length ? (chuoiDo.length ? 'failure' : 'success') : null,
    lanXanhCuoi: viTriXanh < 0 ? null : moc(co[viTriXanh]),
    doTu: chuoiDo.length ? moc(chuoiDo[chuoiDo.length - 1]) : null,
    soDoLienTiep: chuoiDo.length,
  };
}

/** Quyết định thuần. @returns {{hanhDong: 'mo'|'cap-nhat'|'dong'|'khong', lyDo: ('CAU_DO'|'PR_TREO')[]}} */
export function quyetDinh({ ketQua, lanXanhCuoi, pr, bayGio, coThe }) {
  const lyDo = [];
  if (ketQua === 'failure' && tuoiGio(lanXanhCuoi, bayGio) > HAN_GIO) lyDo.push('CAU_DO');
  if (pr && tuoiGio(pr.taoLuc, bayGio) > HAN_GIO) lyDo.push('PR_TREO');
  if (lyDo.length) return { hanhDong: coThe ? 'cap-nhat' : 'mo', lyDo };
  return { hanhDong: coThe ? 'dong' : 'khong', lyDo };
}

/** Dòng ca đỏ trong log. Log chứa chữ từ kho cộng đồng nên bỏ mã màu, phá dấu khối mã, cắt ngắn. */
export function locDongFail(log) {
  const ra = [];
  for (const tho of String(log || '').split('\n')) {
    const d = tho.slice(0, 4000).replace(/\u001b\[[0-9;]*m/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
    if (!/^(?:FAIL(?=\s|$)|✗|✖|not ok(?=\s|$))/.test(d)) continue;
    const sach = d.replace(/`{3,}/g, "'''");
    ra.push(sach.length > TOI_DA_KY_TU ? `${sach.slice(0, TOI_DA_KY_TU - 1)}…` : sach);
  }
  return ra;
}

export function dungThan({ lyDo, tomTat, pr, dongFail, bayGio, linkLuot, repo }) {
  const m = ['Thẻ này do `scripts/bao-dong-cau-plhq.mjs` tự mở, tự sửa thân và tự đóng khi hết tắc. Đừng ghi tay vào thân thẻ.', '',
    'Khi cầu tắc, máy thật vẫn trả hiệu lực văn bản và chính sách nhập khẩu theo bản cũ.', '', '## Đang tắc'];
  const viec = [];
  if (lyDo.includes('CAU_DO')) {
    const xanh = tomTat.lanXanhCuoi ? `lượt xanh gần nhất ${gio(tomTat.lanXanhCuoi)}, cách ${Math.floor(tuoiGio(tomTat.lanXanhCuoi, bayGio))} giờ` : 'chưa thấy lượt xanh nào trong lịch sử';
    m.push('', `**Cầu đỏ** ${tomTat.soDoLienTiep} lượt liên tiếp, từ ${gio(tomTat.doTu)}; ${xanh}.`);
    if (dongFail.length) {
      m.push('', '```text', ...dongFail.slice(0, TOI_DA_DONG), '```');
      if (dongFail.length > TOI_DA_DONG) m.push(`Còn ${dongFail.length - TOI_DA_DONG} dòng nữa trong lượt chạy.`);
    } else m.push('', 'Không thấy dòng `FAIL` trong log của bước test: có thể hỏng ở bước khác, mở lượt chạy để đọc.');
    viec.push('Mở lượt chạy, đọc ca đỏ. Dữ liệu mới sai thì mở thẻ ở `ozvietnam/oz-wiki-plhq`; dữ liệu mới đúng thì sửa mã hoặc số ghim ở đây, trong một PR mang theo chính dữ liệu đó.');
  }
  if (lyDo.includes('PR_TREO')) {
    m.push('', `**PR đồng bộ #${pr.so}** mở từ ${gio(pr.taoLuc)}, đã ${Math.floor(tuoiGio(pr.taoLuc, bayGio))} giờ chưa gộp.`);
    viec.push(`Xem #${pr.so}: đủ bốn cổng \`test\`, \`bench\`, \`pham-vi\`, \`qt-duyet\` chưa; cổng nào đỏ hay thiếu thì sửa. Trước khi gộp phải có người soát những mã đổi mức chặn (bài học ở #3300). Dữ liệu đã vào \`main\` bằng PR khác thì đóng PR này.`);
  }
  m.push('', '## Việc cần làm', '', ...viec.map((v, i) => `${i + 1}. ${v}`), '', `Lượt chạy: ${linkLuot}`, `Lịch sử cầu: https://github.com/${repo}/actions/workflows/plhq-sync.yml`, '', `Cập nhật lúc ${gio(bayGio)}.`);
  return m.join('\n');
}

/** Thẻ báo động đang mở: đúng tiêu đề và do bot của Actions mở. Thẻ người khác đặt trùng tên không bị ghi đè. */
export const timThe = (ds) => ds.find((x) => !x.pull_request && x.title === TIEU_DE && x.user?.login === BOT) || null;

/** Phần vỏ. `goi(method, duongDan, than?)` trả JSON hoặc ném lỗi. `kho` = chỉ đọc. */
export async function chay({ goi, repo, ketQuaJob = null, idLuot = null, ref = null, bayGio = new Date().toISOString(), log = '', kho = false, may = 'https://github.com', in: inRa = console.log }) {
  if (!kho && ref !== 'refs/heads/main') { inRa(`Bỏ qua: lượt này chạy trên ${ref}, không phải main.`); return { hanhDong: 'khong', lyDo: [] }; }
  const duongLuot = `repos/${repo}/actions/workflows/plhq-sync.yml/runs?branch=main`;
  const luot = (await goi('GET', `${duongLuot}&per_page=100`)).workflow_runs;
  let tomTat = tomTatLichSu({ luot, idHienTai: idLuot, ketQuaHienTai: ketQuaJob, bayGio });
  if (!tomTat.lanXanhCuoi) {
    const xanh = (await goi('GET', `${duongLuot}&status=success&per_page=1`)).workflow_runs[0];
    if (xanh) tomTat = { ...tomTat, lanXanhCuoi: xanh.run_started_at || xanh.created_at };
  }
  const [p] = await goi('GET', `repos/${repo}/pulls?state=open&base=main&head=${repo.split('/')[0]}:${NHANH_CAU}`);
  const pr = p ? { so: p.number, taoLuc: p.created_at } : null;
  const the = timThe(await goi('GET', `repos/${repo}/issues?state=open&creator=${encodeURIComponent(BOT)}&per_page=100`));
  const kq = quyetDinh({ ketQua: tomTat.ketQua, lanXanhCuoi: tomTat.lanXanhCuoi, pr, bayGio, coThe: Boolean(the) });
  const linkLuot = `${may}/${repo}/actions/runs/${idLuot || luot[0]?.id}`;
  const than = kq.lyDo.length ? dungThan({ lyDo: kq.lyDo, tomTat, pr, dongFail: locDongFail(log), bayGio, linkLuot, repo }) : '';
  inRa(`Quyết định: ${kq.hanhDong} (${kq.lyDo.join(', ') || 'không tắc'}) · cầu ${tomTat.ketQua}, đỏ liên tiếp ${tomTat.soDoLienTiep}, xanh gần nhất ${tomTat.lanXanhCuoi} · PR ${pr ? `#${pr.so} từ ${pr.taoLuc}` : 'không có'} · thẻ ${the ? `#${the.number}` : 'chưa có'}`);
  if (kho) { inRa(than); return { ...kq, than }; }
  if (kq.hanhDong === 'mo') {
    const moi = await goi('POST', `repos/${repo}/issues`, { title: TIEU_DE, body: than });
    inRa(`Đã mở thẻ #${moi.number}`);
  } else if (kq.hanhDong === 'cap-nhat') await goi('PATCH', `repos/${repo}/issues/${the.number}`, { body: than });
  else if (kq.hanhDong === 'dong') {
    await goi('POST', `repos/${repo}/issues/${the.number}/comments`, { body: `Cầu đã thông: không còn chuỗi đỏ và không có PR đồng bộ nào mở quá ${HAN_GIO} giờ. Lượt chạy: ${linkLuot}` });
    await goi('PATCH', `repos/${repo}/issues/${the.number}`, { state: 'closed', state_reason: 'completed' });
  }
  return { ...kq, than };
}

async function main() {
  const doi = (ten) => process.argv.find((a) => a.startsWith(`--${ten}=`))?.slice(ten.length + 3);
  const kho = process.argv.includes('--kho');
  const khoa = process.env.GITHUB_TOKEN || '';
  const repo = doi('repo') || process.env.GITHUB_REPOSITORY || 'ozvietnam/hs-code-api';
  const goi = async (method, duong, than) => {
    const r = await fetch(`${process.env.GITHUB_API_URL || 'https://api.github.com'}/${duong}`, {
      method,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'bao-dong-cau-plhq', ...(khoa ? { Authorization: `Bearer ${khoa}` } : {}) },
      body: than ? JSON.stringify(than) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`GitHub ${method} ${duong.split('?')[0]} trả ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json();
  };
  const tepLog = doi('log');
  const log = tepLog && fs.existsSync(tepLog) ? fs.readFileSync(tepLog, 'utf8') : '';
  await chay({ goi, repo, kho, log, ketQuaJob: process.env.KET_QUA_JOB || null, idLuot: process.env.GITHUB_RUN_ID || null, ref: process.env.GITHUB_REF || null, may: process.env.GITHUB_SERVER_URL || undefined });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.log(`::error::Không báo động được cho cầu plhq-sync: ${String(e.message).replace(/\s+/g, ' ')}`); process.exit(1); });
}
