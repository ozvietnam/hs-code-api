#!/usr/bin/env node
/**
 * .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs
 * Bộ canh việc nền không tốn token AI dùng chung cho mọi trạm agy
 * (Windows, macOS, Linux — độc lập với phiên hội thoại và tài khoản đăng nhập).
 *
 * Luật an toàn kho công khai (#1922, #2541):
 *   - Chỉ tính là việc mới khi tác giả bình luận, issue hoặc nhãn thuộc danh sách --tac-gia
 *     (mặc định chỉ có tài khoản chủ kho tách từ --repo, ví dụ ozvietnam).
 *   - Mọi bình luận/issue/nhãn từ tài khoản khác đều bị bỏ qua (không bật HAS_NEW_WORK)
 *     và đếm vào một dòng BO_QUA_NGUOI_NGOAI=<n>.
 *
 * Dùng nhanh:
 *   node .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy --chot-moc
 *   node .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy --once
 *   node .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy --giay 90
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

export function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (!tok.startsWith('--')) continue;
    const eq = tok.indexOf('=');
    if (eq >= 0) {
      flags[tok.slice(2, eq)] = tok.slice(eq + 1);
    } else {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    }
  }
  return flags;
}

export function buildAugmentedPath() {
  const sep = process.platform === 'win32' ? ';' : ':';
  const extras = [];
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    extras.push(
      path.join(localApp, 'Programs', 'Git', 'cmd'),
      path.join(localApp, 'Programs', 'nodejs'),
      path.join(localApp, 'Programs', 'gh', 'bin'),
      'C:\\Program Files\\Git\\cmd',
      'C:\\Program Files\\nodejs',
      'C:\\Program Files\\GitHub CLI',
    );
  } else {
    extras.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin');
  }
  const existing = extras.filter((dir) => dir && fs.existsSync(dir));
  return [...existing, process.env.PATH || ''].filter(Boolean).join(sep);
}

function escapeRegExp(s) {
  return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function chuanHoaDanhSachTacGia(rawTacGia, repoSlug = 'ozvietnam/hs-code-api') {
  const chuKho = String(repoSlug || 'ozvietnam/hs-code-api').split('/')[0].trim().toLowerCase();
  const src = rawTacGia !== undefined && rawTacGia !== null && rawTacGia !== true && String(rawTacGia).trim()
    ? String(rawTacGia)
    : chuKho;
  return new Set(
    src
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function kiemTacGiaHopLe(login, allowedAuthors) {
  const norm = String(login || '').trim().toLowerCase();
  return Boolean(norm && allowedAuthors && allowedAuthors.has(norm));
}

export function laNhanhCuaTram(headRefName, tram) {
  const ref = String(headRefName || '').trim();
  const t = String(tram || '').trim();
  if (!ref || !t) return false;
  if (ref.startsWith(`${t}/`)) return true;
  if (t !== 'agy' && (ref.startsWith(`agy/${t}-`) || ref.startsWith(`agy/${t}/`))) return true;
  return false;
}

export function taoBoLocTuDang(tram) {
  const escapedTram = escapeRegExp(tram);
  const tramToken = `(?<![A-Za-z0-9_-])(?:\\*\\*)?(?:\\[|\`)?${escapedTram}(?:\\]|\`)?(?:\\*\\*)?(?![A-Za-z0-9_-])`;
  const selfStartRe = new RegExp(`^(?:\\*\\*)?(?:\\[|\`)?${escapedTram}(?:\\]|\`)?(?:\\*\\*)?(?![A-Za-z0-9_-])`, 'i');
  const selfClaimRe = new RegExp(`^NHẬN\\s+M-\\d+[^\\n]*${tramToken}`, 'i');
  const selfUpdateRe = new RegExp(`^(?:###\\s+)?Cập nhật\\s+(?:tiến độ|hoàn tất)[^\\n]*${tramToken}`, 'i');
  const qtDirectiveRe = /(?:^|[\s:(\[-])QT\s+(?:giao|gửi|soát|chốt|duyệt|mở|chia|yêu cầu|trả|cảnh báo)/i;

  return function isSelfComment(body) {
    const firstLine = String(body || '').trim().split(/\r?\n/, 1)[0].trim();
    if (!firstLine) return false;
    if (qtDirectiveRe.test(firstLine)) return false;
    return selfStartRe.test(firstLine) || selfClaimRe.test(firstLine) || selfUpdateRe.test(firstLine);
  };
}

/**
 * Xử lý dữ liệu thô (dùng chung cho cả chạy thật và kiểm thử offline không cần mạng):
 * - Chỉ giữ bình luận/issue/nhãn/PR đến từ tác giả nằm trong allowedAuthors.
 * - Mọi bình luận/issue/nhãn từ tài khoản khác đều bị bỏ qua và cộng vào boQuaNguoiNgoai.
 */
export function xuLyDuLieuTho({
  tram,
  repoSlug,
  watchedIssues,
  allowedAuthors,
  rawCommentsByIssue = {},
  rawAssignedIssues = null,
  rawStationPrs = null,
  rawWatchedBranches = null,
  capturedAt = new Date().toISOString(),
}) {
  const isSelfComment = taoBoLocTuDang(tram);
  const issues = {};
  const outsiderCommentIdsByIssue = {};
  let outsiderIssuesCount = 0;
  let outsiderPrEventsCount = 0;

  for (const num of watchedIssues) {
    const k = String(num);
    const list = rawCommentsByIssue[k];
    if (!Array.isArray(list)) continue;
    const outsiderIds = [];
    let lastValid = { id: 0, author: '', createdAt: '', preview: '' };
    for (const c of list) {
      const login = String(c?.user?.login || c?.author?.login || '').trim().toLowerCase();
      if (!kiemTacGiaHopLe(login, allowedAuthors)) {
        if (c?.id) outsiderIds.push(c.id);
        continue;
      }
      if (isSelfComment(c?.body)) continue;
      if ((c?.id || 0) >= lastValid.id) {
        lastValid = {
          id: c.id || 0,
          author: login,
          createdAt: c.created_at || c.createdAt || '',
          preview: String(c.body || '').replace(/\s+/g, ' ').slice(0, 240),
        };
      }
    }
    issues[k] = lastValid;
    outsiderCommentIdsByIssue[k] = outsiderIds;
  }

  let openAssignedIssues = null;
  const outsiderAssignedIssueNums = [];
  if (Array.isArray(rawAssignedIssues)) {
    openAssignedIssues = [];
    for (const iss of rawAssignedIssues) {
      const authorLogin = String(iss?.author?.login || iss?.user?.login || '').trim().toLowerCase();
      const labelActor = String(iss?.labelActor || '').trim().toLowerCase();
      const authorOk = kiemTacGiaHopLe(authorLogin, allowedAuthors);
      const hopLe = labelActor ? kiemTacGiaHopLe(labelActor, allowedAuthors) : authorOk;
      if (!hopLe) {
        if (iss?.number) outsiderAssignedIssueNums.push(iss.number);
        outsiderIssuesCount += 1;
        continue;
      }
      openAssignedIssues.push({
        number: iss.number,
        title: iss.title,
        author: authorLogin,
        labelActor: labelActor || authorLogin,
        updatedAt: iss.updatedAt || iss.updated_at || '',
      });
    }
  }

  let stationPrs = null;
  const outsiderPrCounts = {};
  if (Array.isArray(rawStationPrs)) {
    stationPrs = [];
    for (const p of rawStationPrs) {
      const refName = p.ref || p.headRefName || '';
      if (refName && !laNhanhCuaTram(refName, tram)) continue;
      const labels = Array.isArray(p.labels)
        ? p.labels.map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean)
        : [];
      const hasTraThoRaw = labels.includes('tra-tho');
      const traThoActor = typeof p.traThoActor === 'string' ? p.traThoActor.trim().toLowerCase() : '';
      const traThoHopLe = hasTraThoRaw && kiemTacGiaHopLe(traThoActor, allowedAuthors);
      let prOutsider = Number(p.outsiderActivityCount || 0);
      if (hasTraThoRaw && traThoActor && !kiemTacGiaHopLe(traThoActor, allowedAuthors)) {
        prOutsider += 1;
      }
      if (prOutsider > 0) {
        outsiderPrCounts[String(p.number)] = prOutsider;
        outsiderPrEventsCount += prOutsider;
      }

      stationPrs.push({
        number: p.number,
        title: p.title,
        ref: p.ref || p.headRefName || '',
        updatedAt: p.trustedUpdatedAt || '',
        isDraft: Boolean(p.isDraft),
        labels: traThoHopLe ? ['tra-tho'] : [],
        lastTrustedCommentId: Number(p.lastTrustedCommentId || 0),
        lastTrustedReviewId: Number(p.lastTrustedReviewId || 0),
      });
    }
  }

  const watchedBranches = Array.isArray(rawWatchedBranches) ? rawWatchedBranches : null;

  return {
    snapshot: {
      tram,
      repo: repoSlug,
      allowedAuthors: [...allowedAuthors].sort(),
      capturedAt,
      issues,
      outsiderCommentIdsByIssue,
      outsiderAssignedIssueNums,
      outsiderPrCounts,
      openAssignedIssues,
      stationPrs,
      watchedBranches,
    },
    outsiderIssuesCount,
    outsiderPrEventsCount,
  };
}

export function mergeSnapshots(prev, curr, tram = 'agy', repoSlug = 'ozvietnam/hs-code-api') {
  const base = prev || {};
  return {
    tram: curr.tram || base.tram || tram,
    repo: curr.repo || base.repo || repoSlug,
    allowedAuthors: curr.allowedAuthors || base.allowedAuthors || [],
    capturedAt: curr.capturedAt,
    issues: { ...(base.issues || {}), ...(curr.issues || {}) },
    outsiderCommentIdsByIssue: { ...(base.outsiderCommentIdsByIssue || {}), ...(curr.outsiderCommentIdsByIssue || {}) },
    outsiderAssignedIssueNums: curr.outsiderAssignedIssueNums ?? base.outsiderAssignedIssueNums ?? [],
    outsiderPrCounts: { ...(base.outsiderPrCounts || {}), ...(curr.outsiderPrCounts || {}) },
    openAssignedIssues: curr.openAssignedIssues ?? base.openAssignedIssues ?? [],
    stationPrs: curr.stationPrs ?? base.stationPrs ?? [],
    watchedBranches: curr.watchedBranches ?? base.watchedBranches ?? [],
    alertedStaleIssues: { ...(base.alertedStaleIssues || {}), ...(curr.alertedStaleIssues || {}) },
  };
}

export function diffSnapshots(prev, curr, watchedIssues = [], options = {}) {
  const { dependencyIssues = [], staleMinutes = 90 } = options;
  const events = [];
  let boQuaNguoiNgoai = 0;
  const alertedStaleIssues = { ...(prev?.alertedStaleIssues || {}) };
  if (!prev) return { events, boQuaNguoiNgoai, alertedStaleIssues };

  for (const num of watchedIssues) {
    const k = String(num);
    const oldId = prev.issues?.[k]?.id || 0;
    const cur = curr.issues?.[k];
    if (cur && cur.id > oldId) {
      events.push({
        type: 'ISSUE_COMMENT',
        issue: num,
        commentId: cur.id,
        author: cur.author || '',
        createdAt: cur.createdAt,
        preview: cur.preview,
      });
    }
    const oldOut = new Set(prev.outsiderCommentIdsByIssue?.[k] || []);
    for (const cid of curr.outsiderCommentIdsByIssue?.[k] || []) {
      if (!oldOut.has(cid)) boQuaNguoiNgoai += 1;
    }
  }

  const oldOutIss = new Set(prev.outsiderAssignedIssueNums || []);
  for (const num of curr.outsiderAssignedIssueNums || []) {
    if (!oldOutIss.has(num)) boQuaNguoiNgoai += 1;
  }

  for (const [pNum, cnt] of Object.entries(curr.outsiderPrCounts || {})) {
    const prevCnt = Number(prev.outsiderPrCounts?.[pNum] || 0);
    if (cnt > prevCnt) boQuaNguoiNgoai += (cnt - prevCnt);
  }

  if (Array.isArray(curr.openAssignedIssues)) {
    const oldAssigned = new Set((prev.openAssignedIssues || []).map((i) => i.number));
    for (const iss of curr.openAssignedIssues) {
      if (!oldAssigned.has(iss.number)) {
        events.push({
          type: 'NEW_ASSIGNED_ISSUE',
          number: iss.number,
          title: iss.title,
          author: iss.author || '',
        });
      }
    }
  }

  if (Array.isArray(curr.stationPrs)) {
    const oldPrMap = new Map((prev.stationPrs || []).map((p) => [p.number, p]));
    const curPrNums = new Set(curr.stationPrs.map((p) => p.number));
    for (const [num, oldP] of oldPrMap.entries()) {
      if (!curPrNums.has(num)) {
        events.push({ type: 'PR_CLOSED_OR_MERGED', number: num, title: oldP.title, ref: oldP.ref });
      }
    }
    if (oldPrMap.size > 0 && curr.stationPrs.length === 0) {
      events.push({
        type: 'ALL_STATION_PRS_MERGED',
        mergedNumbers: [...oldPrMap.keys()],
        baoQtReminder: 'Bắt buộc báo cáo hai kênh cho QT: (1) memory_message_send tới workspace="oz", project="oz-infra-codex", from_agent="antigravity-cli", subject="[qt] ..."; (2) bình luận chốt trên thẻ GitHub.',
      });
    }
    for (const p of curr.stationPrs) {
      const oldP = oldPrMap.get(p.number);
      if (!oldP) continue;
      const hadTraTho = (oldP.labels || []).includes('tra-tho');
      const hasTraTho = (p.labels || []).includes('tra-tho');
      if (hasTraTho && !hadTraTho) {
        events.push({ type: 'PR_TRA_THO', number: p.number, title: p.title, ref: p.ref });
      } else if (
        (p.lastTrustedCommentId || 0) > (oldP.lastTrustedCommentId || 0)
        || (p.lastTrustedReviewId || 0) > (oldP.lastTrustedReviewId || 0)
        || (p.updatedAt && oldP.updatedAt && p.updatedAt !== oldP.updatedAt)
      ) {
        events.push({ type: 'PR_UPDATED', number: p.number, title: p.title, ref: p.ref, updatedAt: p.updatedAt });
      }
    }
  }

  if (Array.isArray(curr.watchedBranches)) {
    const oldBrMap = new Map((prev.watchedBranches || []).map((b) => [b.ref, b.sha]));
    for (const b of curr.watchedBranches) {
      if (oldBrMap.get(b.ref) !== b.sha) {
        events.push({ type: 'BRANCH_UPDATED', ref: b.ref, sha: b.sha, prevSha: oldBrMap.get(b.ref) || null });
      }
    }
  }

  if (Array.isArray(dependencyIssues) && dependencyIssues.length > 0 && Number(staleMinutes) > 0) {
    const nowMs = Date.parse(curr.capturedAt || '');
    if (Number.isFinite(nowMs)) {
      for (const depNum of dependencyIssues) {
        const k = String(depNum);
        const curIss = curr.issues?.[k] || prev.issues?.[k];
        const refIso = curIss?.createdAt || prev.capturedAt || '';
        const refMs = Date.parse(refIso);
        const refId = curIss?.id ?? 0;
        if (!Number.isFinite(refMs)) continue;
        const elapsedMinutes = Math.floor((nowMs - refMs) / 60_000);
        if (elapsedMinutes >= Number(staleMinutes) && alertedStaleIssues[k] !== refId) {
          alertedStaleIssues[k] = refId;
          events.push({
            type: 'DEPENDENCY_ISSUE_STALE',
            issue: Number(depNum),
            lastCommentId: refId,
            lastCommentAt: curIss?.createdAt || '',
            staleMinutes: elapsedMinutes,
            baoQtReminder: 'Phụ thuộc chéo đứng im quá ngưỡng: gửi ngay báo cáo [qt] qua MCP ai-memory (from_agent="antigravity-cli") và bình luận trên thẻ đang làm để QT điều phối!',
          });
        }
      }
    }
  }

  return { events, boQuaNguoiNgoai, alertedStaleIssues };
}

function printUsage() {
  console.log([
    'Cách dùng: node canh-viec.mjs [tùy chọn]',
    '  --tram <ten-hieu>             Tên hiệu trạm (mặc định OZ_TRAM hoặc agy), ví dụ hitachi-agy, 5060-agy, gpu-agy',
    '  --repo-dir <duong-dan>        Thư mục kho git cục bộ (mặc định thư mục hiện hành)',
    '  --repo <owner/name>           Kho GitHub cần theo dõi (mặc định ozvietnam/hs-code-api)',
    '  --tac-gia <a,b>               Danh sách tài khoản được phép ra chỉ thị (mặc định chỉ tài khoản chủ kho)',
    '  --issues <ds-so>              Danh sách số issue cách nhau bởi dấu phẩy (mặc định 1922,2506,2514,2517,2493,2537; truyền "" để tắt)',
    '  --phu-thuoc <ds-so>           Danh sách số issue phụ thuộc chéo cần báo động khi đứng im quá lâu (tự gộp vào --issues)',
    '  --nghen-phut <so-phut>        Ngưỡng phút đứng im của issue phụ thuộc chéo để phát DEPENDENCY_ISSUE_STALE (mặc định 90)',
    '  --nhanh-theo-doi <mau1,mau2>  Mẫu nhánh từ xa để canh cập nhật SHA (mặc định *m-84*,*nguyen-tu*; truyền "" để tắt)',
    '  --giay <so-giay>              Chu kỳ kiểm tra tính bằng giây (mặc định 90)',
    '  --state-file <duong-dan>      Tệp lưu mốc JSON (mặc định ~/.oz-station/watchdog-<tram>.json)',
    '  --mock-raw <duong-dan-json>   Đọc ảnh chụp giả lập JSON (dùng cho kiểm thử offline)',
    '  --chot-moc                    Lưu mốc hiện tại rồi thoát mã 0',
    '  --once                        Kiểm 1 nhịp: thoát 0 nếu có việc mới từ tác giả hợp lệ, thoát 3 nếu chưa',
  ].join('\n'));
}

function createRunner({ repoDir, envPath }) {
  return function runCmd(cmd, args) {
    return execFileSync(cmd, args, {
      cwd: repoDir,
      env: { ...process.env, PATH: envPath },
      encoding: 'utf8',
      timeout: 30_000,
      maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  };
}

function layActorGanNhan(runCmd, repoSlug, issueNum, labelName) {
  try {
    const raw = runCmd('gh', [
      'api', '--paginate', '--slurp',
      `repos/${repoSlug}/issues/${issueNum}/events?per_page=100`,
    ]);
    const list = JSON.parse(raw || '[]').flat();
    let actor = '';
    for (const ev of list) {
      if (ev?.event === 'labeled' && ev?.label?.name === labelName) {
        actor = String(ev?.actor?.login || '').trim().toLowerCase();
      }
    }
    return actor;
  } catch {
    return null;
  }
}

function captureLiveRaw({ runCmd, tram, repoSlug, watchedIssues, branchPatterns, allowedAuthors }) {
  const rawCommentsByIssue = {};
  for (const num of watchedIssues) {
    try {
      const raw = runCmd('gh', [
        'api', '--paginate', '--slurp',
        `repos/${repoSlug}/issues/${num}/comments?per_page=100`,
      ]);
      const pages = JSON.parse(raw || '[]');
      rawCommentsByIssue[String(num)] = Array.isArray(pages) ? pages.flat() : [];
    } catch {
      rawCommentsByIssue[String(num)] = null;
    }
  }

  let rawAssignedIssues = null;
  try {
    const raw = runCmd('gh', [
      'issue', 'list', '--repo', repoSlug, '--state', 'open',
      '--label', `giao:${tram}`, '--limit', '30',
      '--json', 'number,title,updatedAt,author',
    ]);
    const parsed = JSON.parse(raw || '[]');
    rawAssignedIssues = parsed.map((iss) => ({
      ...iss,
      labelActor: layActorGanNhan(runCmd, repoSlug, iss.number, `giao:${tram}`),
    }));
  } catch {
    rawAssignedIssues = null;
  }

  let rawStationPrs = null;
  try {
    const raw = runCmd('gh', [
      'pr', 'list', '--repo', repoSlug, '--state', 'open', '--limit', '40',
      '--json', 'number,title,headRefName,updatedAt,isDraft,labels',
    ]);
    const allPrs = JSON.parse(raw || '[]');
    const mine = allPrs.filter((p) => laNhanhCuaTram(p.headRefName, tram));
    rawStationPrs = mine.map((p) => {
      const labelNames = (p.labels || []).map((l) => l.name);
      const traThoActor = labelNames.includes('tra-tho')
        ? layActorGanNhan(runCmd, repoSlug, p.number, 'tra-tho')
        : '';
      let lastTrustedCommentId = 0;
      let lastTrustedReviewId = 0;
      let trustedUpdatedAt = '';
      let outsiderActivityCount = 0;
      try {
        const cRaw = runCmd('gh', ['api', '--paginate', '--slurp', `repos/${repoSlug}/issues/${p.number}/comments?per_page=100`]);
        const cList = JSON.parse(cRaw || '[]').flat();
        for (const c of cList) {
          const lg = String(c?.user?.login || '').trim().toLowerCase();
          if (kiemTacGiaHopLe(lg, allowedAuthors)) {
            if ((c.id || 0) > lastTrustedCommentId) {
              lastTrustedCommentId = c.id;
              if (c.created_at > trustedUpdatedAt) trustedUpdatedAt = c.created_at;
            }
          } else {
            outsiderActivityCount += 1;
          }
        }
      } catch { /* bỏ qua lỗi mạng tạm */ }
      try {
        const rRaw = runCmd('gh', ['api', '--paginate', '--slurp', `repos/${repoSlug}/pulls/${p.number}/reviews?per_page=100`]);
        const rList = JSON.parse(rRaw || '[]').flat();
        for (const r of rList) {
          const lg = String(r?.user?.login || '').trim().toLowerCase();
          if (kiemTacGiaHopLe(lg, allowedAuthors)) {
            if ((r.id || 0) > lastTrustedReviewId) {
              lastTrustedReviewId = r.id;
              const ts = r.submitted_at || '';
              if (ts > trustedUpdatedAt) trustedUpdatedAt = ts;
            }
          } else {
            outsiderActivityCount += 1;
          }
        }
      } catch { /* bỏ qua lỗi mạng tạm */ }
      return {
        number: p.number,
        title: p.title,
        headRefName: p.headRefName,
        updatedAt: p.updatedAt,
        trustedUpdatedAt,
        isDraft: Boolean(p.isDraft),
        labels: labelNames,
        traThoActor,
        lastTrustedCommentId,
        lastTrustedReviewId,
        outsiderActivityCount,
      };
    });
  } catch {
    rawStationPrs = null;
  }

  let rawWatchedBranches = [];
  if (branchPatterns.length > 0) {
    try {
      const raw = runCmd('git', ['ls-remote', '--heads', 'origin', ...branchPatterns]);
      for (const line of raw.split(/\r?\n/)) {
        const m = /^([0-9a-f]{40})\s+refs\/heads\/(.+)$/.exec(line.trim());
        if (m && !laNhanhCuaTram(m[2], tram)) {
          rawWatchedBranches.push({ ref: m[2], sha: m[1] });
        }
      }
    } catch {
      rawWatchedBranches = null;
    }
  }

  return { rawCommentsByIssue, rawAssignedIssues, rawStationPrs, rawWatchedBranches };
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help || flags.h) {
    printUsage();
    process.exit(0);
  }

  const tram = String(flags.tram || process.env.OZ_TRAM || 'agy').trim();
  const repoDir = path.resolve(String(flags['repo-dir'] || process.cwd()));
  const repoSlug = String(flags.repo || 'ozvietnam/hs-code-api').trim();
  const allowedAuthors = chuanHoaDanhSachTacGia(flags['tac-gia'], repoSlug);
  const baseIssues = String(flags.issues ?? '1922,2506,2514,2517,2493,2537')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  const dependencyIssues = String(flags['phu-thuoc'] ?? '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  const watchedIssues = [...new Set([...baseIssues, ...dependencyIssues])];
  const staleMinutes = Math.max(0, Number(flags['nghen-phut'] ?? 90) || 0);
  const branchPatterns = String(flags['nhanh-theo-doi'] ?? '*m-84*,*nguyen-tu*')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  const pollSec = Math.max(15, Number(flags.giay) || 90);
  const stateFile = path.resolve(
    String(
      flags['state-file']
      || path.join(os.homedir(), '.oz-station', `watchdog-${tram.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`),
    ),
  );
  const mockRawPath = flags['mock-raw'] ? path.resolve(String(flags['mock-raw'])) : null;
  const modeChotMoc = Boolean(flags['chot-moc']);
  const modeOnce = Boolean(flags.once);
  const runCmd = createRunner({ repoDir, envPath: buildAugmentedPath() });

  function captureOnce() {
    const raw = mockRawPath
      ? JSON.parse(fs.readFileSync(mockRawPath, 'utf8'))
      : captureLiveRaw({ runCmd, tram, repoSlug, watchedIssues, branchPatterns, allowedAuthors });
    return xuLyDuLieuTho({
      tram,
      repoSlug,
      watchedIssues,
      allowedAuthors,
      ...raw,
    });
  }

  fs.mkdirSync(path.dirname(stateFile), { recursive: true });

  if (modeChotMoc) {
    const { snapshot } = captureOnce();
    const hadTransientError =
      snapshot.openAssignedIssues === null
      || snapshot.stationPrs === null
      || snapshot.watchedBranches === null;
    if (hadTransientError) {
      console.error('CANH_BAO: Có lệnh gh/git lỗi tạm thời khi chốt mốc; các trường lỗi được đặt mặc định rỗng.');
    }
    const normalized = mergeSnapshots(null, snapshot, tram, repoSlug);
    fs.writeFileSync(stateFile, JSON.stringify(normalized, null, 2), 'utf8');
    console.log(`CHOT_MOC_OK ${JSON.stringify({ tram: normalized.tram, allowedAuthors: normalized.allowedAuthors, stateFile, capturedAt: normalized.capturedAt, issues: Object.keys(normalized.issues).length, prs: normalized.stationPrs.length, branches: normalized.watchedBranches.length })}`);
    process.exit(0);
  }

  let baseline = null;
  if (fs.existsSync(stateFile)) {
    try {
      baseline = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    } catch {
      baseline = null;
    }
  }
  if (!baseline) {
    const { snapshot } = captureOnce();
    baseline = mergeSnapshots(null, snapshot, tram, repoSlug);
    fs.writeFileSync(stateFile, JSON.stringify(baseline, null, 2), 'utf8');
  }

  for (;;) {
    const { snapshot: curr } = captureOnce();
    const { events, boQuaNguoiNgoai, alertedStaleIssues } = diffSnapshots(
      baseline,
      curr,
      watchedIssues,
      { dependencyIssues, staleMinutes },
    );
    curr.alertedStaleIssues = alertedStaleIssues;
    if (boQuaNguoiNgoai > 0) {
      console.log(`BO_QUA_NGUOI_NGOAI=${boQuaNguoiNgoai}`);
    }
    if (events.length > 0) {
      const merged = mergeSnapshots(baseline, curr, tram, repoSlug);
      fs.writeFileSync(stateFile, JSON.stringify(merged, null, 2), 'utf8');
      console.log('HAS_NEW_WORK=true');
      console.log(JSON.stringify({ tram, allowedAuthors: merged.allowedAuthors, detectedAt: merged.capturedAt, boQuaNguoiNgoai, events }, null, 2));
      process.exit(0);
    }
    if (boQuaNguoiNgoai > 0) {
      const merged = mergeSnapshots(baseline, curr, tram, repoSlug);
      baseline = merged;
      fs.writeFileSync(stateFile, JSON.stringify(merged, null, 2), 'utf8');
    }
    if (modeOnce) {
      console.log('HAS_NEW_WORK=false');
      process.exit(3);
    }
    await new Promise((resolve) => setTimeout(resolve, pollSec * 1000));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  await main();
}
