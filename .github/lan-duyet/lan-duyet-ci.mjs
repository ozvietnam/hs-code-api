#!/usr/bin/env node
/**
 * Cổng CI "lan-duyet" (ADR-0020 bước 2): xếp làn duyệt theo rủi ro và khoá PR làn 2 cho tới khi
 * có đủ Phiếu làn 2 trong thân PR + bình luận GD-DUYET-LAN-2 khớp đúng commit đầu nhánh.
 *
 * An toàn: workflow .github/workflows/lan-duyet.yml luôn checkout `main`, KHÔNG bao giờ chạy mã của PR,
 * mọi thao tác ghi bình luận PR đi qua stdin (--input -) và xử lý chuỗi chạy tuyến tính O(N) chống ReDoS.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { phanLan } from '../../scripts/lan-duyet.mjs';

const TEP_BANG_CO = 'data/luat/bang-co.json';

export const NGU_CANH = 'lan-duyet';
export const MARKER_BAO_CAO = '<!-- lan-duyet:bao-cao -->';
export const GIOI_HAN_THAN_PR = 200_000;
export const GIOI_HAN_BINH_LUAN = 50_000;
export const JQ_BINH_LUAN = '{id, body, author_association, userLogin: .user.login, userType: .user.type}';
export const QUYEN_DUYET_LAN_2 = new Set(['OWNER', 'MEMBER', 'COLLABORATOR']);

/** Lấy chuỗi chuẩn hoá kiểu tài khoản (`User`, `Bot`, ...), rỗng nếu thiếu. */
export function layUserType(binhLuan) {
  if (!binhLuan || typeof binhLuan !== 'object') return '';
  return String(binhLuan.userType ?? binhLuan.user?.type ?? '').trim();
}

/**
 * Kiểm tra FAIL-CLOSED bình luận có đủ quyền duyệt Làn 2 không:
 * phải là object khác null, author_association thuộc OWNER/MEMBER/COLLABORATOR,
 * không phải Bot và không chứa MARKER_BAO_CAO.
 */
export function laBinhLuanDuQuyenDuyet(binhLuan) {
  if (!binhLuan || typeof binhLuan !== 'object' || Array.isArray(binhLuan)) return false;
  if (!QUYEN_DUYET_LAN_2.has(String(binhLuan.author_association || ''))) return false;
  if (layUserType(binhLuan) === 'Bot') return false;
  if (String(binhLuan.body || '').includes(MARKER_BAO_CAO)) return false;
  return true;
}

/** Chỉ tìm bình luận báo cáo cũ do Bot đăng, tránh người ngoài dán marker cướp quyền PATCH. */
export function timBinhLuanBaoCaoCu(dsBinhLuan) {
  if (!Array.isArray(dsBinhLuan)) return undefined;
  return dsBinhLuan.find(
    (c) => layUserType(c) === 'Bot' && typeof c?.body === 'string' && c.body.includes(MARKER_BAO_CAO),
  );
}

/** Gỡ comment HTML `<!-- ... -->` tuyến tính O(N), an toàn với comment thiếu đóng. */
export function goChuThichHtml(vanBan) {
  const s = String(vanBan || '');
  const manh = [];
  let i = 0;
  while (i < s.length) {
    const dau = s.indexOf('<!--', i);
    if (dau === -1) {
      manh.push(s.slice(i));
      break;
    }
    manh.push(s.slice(i, dau));
    const cuoi = s.indexOf('-->', dau + 4);
    if (cuoi === -1) break;
    i = cuoi + 3;
  }
  return manh.join('');
}

function laDongTrongHoacGachNoiTrong(dong) {
  const t = String(dong || '').trim();
  if (!t) return true;
  let chiKyTuRong = true;
  for (let i = 0; i < t.length; i += 1) {
    const ch = t[i];
    if (ch !== '-' && ch !== '*' && ch !== '+' && ch !== '•' && ch !== '_' && ch !== '=' && ch !== ' ' && ch !== '\t') {
      chiKyTuRong = false;
      break;
    }
  }
  if (chiKyTuRong) return true;
  if (t[0] === '-' || t[0] === '*' || t[0] === '+') {
    const sau = t.slice(1).trim();
    if (sau === '[]' || sau === '[ ]' || sau === '[x]' || sau === '[X]') return true;
  }
  if (/^\d+[.)]$/.test(t)) return true;
  return false;
}

function boDauGachNoiDauDong(dong) {
  let i = 0;
  while (i < dong.length && (dong[i] === '-' || dong[i] === '*' || dong[i] === '+' || dong[i] === '•' || dong[i] === ' ' || dong[i] === '\t')) {
    i += 1;
  }
  return dong.slice(i).trim();
}

function catDauChamCuoi(s) {
  let cuoi = s.length;
  while (cuoi > 0) {
    const ch = s[cuoi - 1];
    if (ch === '.' || ch === '。' || ch === '!' || ch === '?' || ch === ' ' || ch === '\t') {
      cuoi -= 1;
    } else {
      break;
    }
  }
  return s.slice(0, cuoi);
}

/**
 * Kiểm tra mục `## Phiếu làn 2` trong thân PR theo ADR-0020 mục 5.
 * @returns {{ hopLe: boolean, soDong: number, lyDo?: string }}
 */
export function kiemPhieuLan2(thanPr) {
  const goc = String(thanPr || '').slice(0, GIOI_HAN_THAN_PR);
  const sach = goChuThichHtml(goc);
  const dong = sach.split(/\r?\n/);

  let batDau = -1;
  for (let i = 0; i < dong.length; i += 1) {
    if (/^#{2,3}[ \t]+Phiếu làn 2\b/i.test(dong[i])) {
      batDau = i + 1;
      break;
    }
  }
  if (batDau === -1) {
    return { hopLe: false, soDong: 0, lyDo: 'Thiếu mục "## Phiếu làn 2" trong thân PR' };
  }

  const dongThuc = [];
  for (let i = batDau; i < dong.length; i += 1) {
    if (/^#{1,2}[ \t]/.test(dong[i])) break;
    if (!laDongTrongHoacGachNoiTrong(dong[i])) {
      dongThuc.push(dong[i].trim());
    }
  }

  if (dongThuc.length === 0) {
    return { hopLe: false, soDong: 0, lyDo: 'Mục "## Phiếu làn 2" đang trống' };
  }

  const gop = catDauChamCuoi(dongThuc.map(boDauGachNoiDauDong).join(' ').trim().toLowerCase());
  if (gop === 'không áp dụng') {
    return { hopLe: false, soDong: 0, lyDo: 'Mục "## Phiếu làn 2" ghi "không áp dụng"' };
  }

  if (dongThuc.length < 5) {
    return {
      hopLe: false,
      soDong: dongThuc.length,
      lyDo: `Phiếu làn 2 mới có ${dongThuc.length} dòng nội dung thực (cần ít nhất 5 dòng theo ADR-0020 mục 5)`,
    };
  }

  return { hopLe: true, soDong: dongThuc.length };
}

/**
 * Kiểm tra bình luận đủ quyền duyệt có dòng `GD-DUYET-LAN-2 <sha 40>` khớp commit đầu nhánh không.
 * Khớp tuyến tính O(N) theo `^GD-DUYET-LAN-2\s+([0-9a-f]{40})(?:[ \t].*)?$`.
 */
export function coDuyetLan2({ sha, binhLuan } = {}) {
  const shaChuan = String(sha || '').trim();
  if (!/^[0-9a-f]{40}$/.test(shaChuan)) return false;
  const TIEN_TO = 'GD-DUYET-LAN-2';

  for (const b of Array.isArray(binhLuan) ? binhLuan : []) {
    if (!laBinhLuanDuQuyenDuyet(b)) continue;
    const vanBan = String(b.body || '').slice(0, GIOI_HAN_BINH_LUAN);
    const dong = vanBan.split(/\r?\n/);
    for (let i = 0; i < dong.length; i += 1) {
      const l = dong[i].trimEnd();
      if (!l.startsWith(TIEN_TO)) continue;
      const phanSau = l.slice(TIEN_TO.length);
      if (phanSau.length === 0 || (phanSau[0] !== ' ' && phanSau[0] !== '\t')) continue;
      let p = 0;
      while (p < phanSau.length && (phanSau[p] === ' ' || phanSau[p] === '\t')) p += 1;
      const conLai = phanSau.slice(p);
      if (conLai.length < 40) continue;
      const maSha = conLai.slice(0, 40);
      if (!/^[0-9a-f]{40}$/.test(maSha)) continue;
      if (conLai.length > 40 && conLai[40] !== ' ' && conLai[40] !== '\t') continue;
      if (maSha === shaChuan) return true;
    }
  }
  return false;
}

const catMoTa = (s) => String(s || '').slice(0, 138);

/** Quyết định trạng thái cổng `lan-duyet` cho một PR. */
export function quyetLanDuyet({ sha, tep, bangCoTruoc, bangCoSau, thanPr, binhLuan } = {}) {
  if (tep === null) {
    return {
      state: 'failure',
      description: catMoTa('Không đọc đủ danh sách tệp PR để xếp làn'),
    };
  }

  const r = phanLan({ tep, bangCoTruoc, bangCoSau });
  if (r.chuaSoBangCo) {
    return {
      state: 'failure',
      chuaSoBangCo: true,
      lyDo: r.lyDo,
      vungKhoa: r.vungKhoa,
      description: catMoTa('Chạm bảng cờ nhưng không so được hai bản bang-co.json'),
    };
  }

  if (r.lan === 0) {
    return {
      state: 'success',
      lan: 0,
      lyDo: r.lyDo,
      vungKhoa: r.vungKhoa,
      description: catMoTa('Làn 0 — tài liệu vận hành'),
    };
  }

  if (r.lan === 1) {
    return {
      state: 'success',
      lan: 1,
      lyDo: r.lyDo,
      vungKhoa: r.vungKhoa,
      description: catMoTa(r.vungKhoa ? 'Làn 1 — chạm vùng khoá (giữ quy trình hiện hành)' : 'Làn 1 — giữ quy trình hiện hành'),
    };
  }

  const phieu = kiemPhieuLan2(thanPr);
  if (!phieu.hopLe) {
    return {
      state: 'failure',
      lan: 2,
      thieu: 'PHIEU_LAN_2',
      lyDo: r.lyDo,
      vungKhoa: r.vungKhoa,
      phieu,
      description: catMoTa('Làn 2 đỏ — thiếu mục Phiếu làn 2 đủ nội dung (ADR-0020 mục 5)'),
    };
  }

  if (!coDuyetLan2({ sha, binhLuan })) {
    return {
      state: 'failure',
      lan: 2,
      thieu: 'GD_DUYET_LAN_2',
      lyDo: r.lyDo,
      vungKhoa: r.vungKhoa,
      phieu,
      description: catMoTa('Làn 2 đỏ — chờ bình luận GD-DUYET-LAN-2 khớp commit đầu nhánh'),
    };
  }

  return {
    state: 'success',
    lan: 2,
    lyDo: r.lyDo,
    vungKhoa: r.vungKhoa,
    phieu,
    description: catMoTa('Làn 2 xanh — đủ Phiếu làn 2 và GD-DUYET-LAN-2'),
  };
}

/** Tạo bình luận ngắn gọn bằng tiếng Việt báo làn và lý do lên PR. */
export function taoNhanGhiChu(r, kq, sha = '') {
  const dong = [MARKER_BAO_CAO];
  const trangThai = kq.state === 'success' ? 'XANH' : 'ĐỎ';
  const nhanSha = sha ? ` (commit \`${String(sha).slice(0, 8)}\`)` : '';
  dong.push(`**Cổng \`lan-duyet\` (ADR-0020): ${trangThai}**${nhanSha} — ${kq.description}`);

  if (r && Array.isArray(r.lyDo) && r.lyDo.length > 0) {
    dong.push('');
    dong.push('Lý do xếp làn 2:');
    for (const l of r.lyDo.slice(0, 20)) {
      dong.push(`- \`${l.luat}\`: \`${l.tep}\`${l.co ? ` (cờ \`${l.co}\`)` : ''}`);
    }
    if (r.lyDo.length > 20) dong.push(`- … và ${r.lyDo.length - 20} tệp khác`);
  } else if (r && r.lan === 1 && r.vungKhoa) {
    dong.push('');
    dong.push('Làn 1 chạm vùng khoá — giữ quy trình hiện hành (soát độc lập + chữ ký `qt-duyet`).');
  } else if (r && r.lan === 0) {
    dong.push('');
    dong.push('Chỉ chạm tài liệu vận hành trong danh sách trắng làn 0 (giữ quy trình hiện hành tới bước 3 ADR-0020).');
  }

  if (kq.thieu === 'PHIEU_LAN_2') {
    dong.push('');
    dong.push('Cần điền đủ mục `## Phiếu làn 2` trong thân PR (ít nhất 5 dòng nội dung thực theo ADR-0020 mục 5).');
  } else if (kq.thieu === 'GD_DUYET_LAN_2' && sha) {
    dong.push('');
    dong.push(`Chờ Giám đốc dự án duyệt bằng bình luận chứa dòng riêng: \`GD-DUYET-LAN-2 ${sha}\``);
  }
  return dong.join('\n');
}

const gh = (args, input) => execFileSync('gh', args, {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
  ...(input !== undefined ? { input } : {}),
});
const dsJson = (duongDan, jq, ghFn = gh) => ghFn(['api', '--paginate', duongDan, '--jq', `.[] | ${jq} | @json`])
  .split('\n').filter(Boolean).map((x) => JSON.parse(x));

/** Tìm commit gốc chung (merge-base) giữa nhánh đích và commit đầu nhánh PR; trả undefined nếu lỗi để fail-closed. */
export function docMergeBaseSha(repo, baseRef, sha, ghFn = gh) {
  const head = String(sha || '').trim();
  const base = String(baseRef || '').trim();
  if (base !== 'main' || !/^[0-9a-f]{40}$/i.test(head)) return undefined;
  try {
    const out = ghFn(['api', `repos/${repo}/compare/${base}...${head}?per_page=1`, '--jq', '.merge_base_commit.sha']);
    const mergeBase = String(out || '').trim();
    return /^[0-9a-f]{40}$/i.test(mergeBase) ? mergeBase : undefined;
  } catch {
    return undefined;
  }
}

function docBangCoTrenPr(repo, sha, ghFn = gh) {
  if (!/^[0-9a-f]{40}$/i.test(String(sha || '').trim())) return undefined;
  try {
    const base64 = ghFn(['api', `repos/${repo}/contents/${TEP_BANG_CO}?ref=${sha}`, '--jq', '.content']);
    return JSON.parse(Buffer.from(base64.replace(/\s+/g, ''), 'base64').toString('utf8'));
  } catch {
    return undefined;
  }
}

export function xuLyPr(repo, so, tuyChon = {}) {
  const { ghFn = gh, docBangCoGocFn, docBangCoMainFn } = tuyChon;
  const pr = JSON.parse(ghFn(['api', `repos/${repo}/pulls/${so}`, '--jq', '{state, base: .base.ref, sha: .head.sha, soTep: .changed_files, body: .body}']));
  if (pr.state !== 'open' || pr.base !== 'main') return null;

  const ds = dsJson(`repos/${repo}/pulls/${so}/files?per_page=100`, '[.filename, .previous_filename]', ghFn);
  const tep = ds.length < pr.soTep ? null : ds.flat().filter(Boolean);
  const dsBinhLuan = dsJson(`repos/${repo}/issues/${so}/comments?per_page=100`, JQ_BINH_LUAN, ghFn);

  let bangCoTruoc;
  let bangCoSau;
  if (Array.isArray(tep) && tep.includes(TEP_BANG_CO)) {
    if (typeof docBangCoGocFn === 'function') {
      bangCoTruoc = docBangCoGocFn(repo, pr.base, pr.sha, ghFn);
    } else if (typeof docBangCoMainFn === 'function') {
      bangCoTruoc = docBangCoMainFn();
    } else {
      const mergeBaseSha = docMergeBaseSha(repo, pr.base, pr.sha, ghFn);
      bangCoTruoc = mergeBaseSha ? docBangCoTrenPr(repo, mergeBaseSha, ghFn) : undefined;
    }
    bangCoSau = docBangCoTrenPr(repo, pr.sha, ghFn);
  }

  const r = tep === null ? null : phanLan({ tep, bangCoTruoc, bangCoSau });
  const kq = quyetLanDuyet({
    sha: pr.sha,
    tep,
    bangCoTruoc,
    bangCoSau,
    thanPr: pr.body || '',
    binhLuan: dsBinhLuan,
  });

  ghFn([
    'api', '-X', 'POST', `repos/${repo}/statuses/${pr.sha}`,
    '-f', `state=${kq.state}`,
    '-f', `context=${NGU_CANH}`,
    '-f', `description=${kq.description}`,
  ]);

  const noiDungMoi = taoNhanGhiChu(r, kq, pr.sha);
  const binhLuanCu = timBinhLuanBaoCaoCu(dsBinhLuan);
  if (binhLuanCu) {
    if (String(binhLuanCu.body || '').trim() !== noiDungMoi.trim()) {
      ghFn(['api', '-X', 'PATCH', `repos/${repo}/issues/comments/${binhLuanCu.id}`, '--input', '-'], JSON.stringify({ body: noiDungMoi }));
    }
  } else {
    ghFn(['api', '-X', 'POST', `repos/${repo}/issues/${so}/comments`, '--input', '-'], JSON.stringify({ body: noiDungMoi }));
  }

  console.log(`#${so} ${pr.sha.slice(0, 8)} ${kq.state}: ${kq.description}`);
  return kq;
}

function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const so = ev.pull_request?.number || (ev.issue?.pull_request ? ev.issue.number : null);
  const ds = so ? [so] : dsJson(`repos/${repo}/pulls?state=open&base=main&per_page=100`, '.number');
  let loi = 0;
  for (const n of ds) {
    try {
      xuLyPr(repo, n);
    } catch (e) {
      loi += 1;
      console.error(`#${n} lỗi: ${String(e.message).slice(0, 300)}`);
    }
  }
  if (loi) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
