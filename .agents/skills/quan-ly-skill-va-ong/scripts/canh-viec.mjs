#!/usr/bin/env node
/**
 * .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs
 * Bộ canh việc nền không tốn token AI dùng chung cho mọi trạm agy
 * (Windows, macOS, Linux — độc lập với phiên hội thoại và tài khoản đăng nhập).
 *
 * Theo dõi định kỳ (mặc định 90 giây):
 *   1. Bình luận mới từ QT hoặc trạm khác trên danh sách issue cần canh (hỗ trợ phân trang vượt 100 bình luận).
 *   2. Thẻ mở gắn nhãn giao:<tram>.
 *   3. Mọi PR thuộc nhánh <tram>/* (nhãn tra-tho mới, cập nhật mới, hoặc đã gộp/đóng).
 *   4. Nhánh từ xa khớp các mẫu --nhanh-theo-doi (bỏ qua nhánh của chính <tram>/).
 *
 * Dùng nhanh:
 *   node .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy --chot-moc
 *   node .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy --once
 *   node .agents/skills/quan-ly-skill-va-ong/scripts/canh-viec.mjs --tram hitachi-agy
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function parseArgs(argv) {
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

function buildAugmentedPath() {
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

function printUsage() {
  console.log([
    'Cách dùng: node canh-viec.mjs [tùy chọn]',
    '  --tram <ten-hieu>             Tên hiệu trạm (mặc định OZ_TRAM hoặc agy), ví dụ hitachi-agy, 5060-agy, gpu-agy',
    '  --repo-dir <duong-dan>        Thư mục kho git cục bộ (mặc định thư mục hiện hành)',
    '  --repo <owner/name>           Kho GitHub cần theo dõi (mặc định ozvietnam/hs-code-api)',
    '  --issues <ds-so>              Danh sách số issue cách nhau bởi dấu phẩy (mặc định 1922,2506,2514,2517,2493,2537; truyền "" để tắt)',
    '  --nhanh-theo-doi <mau1,mau2>  Mẫu nhánh từ xa để canh cập nhật SHA (mặc định *m-84*,*nguyen-tu*; truyền "" để tắt)',
    '  --giay <so-giay>              Chu kỳ kiểm tra tính bằng giây (mặc định 90)',
    '  --state-file <duong-dan>      Tệp lưu mốc JSON (mặc định ~/.oz-station/watchdog-<tram>.json)',
    '  --chot-moc                    Lưu mốc hiện tại rồi thoát mã 0',
    '  --once                        Kiểm 1 nhịp: thoát 0 nếu có việc mới, thoát 3 nếu chưa',
  ].join('\n'));
}

const flags = parseArgs(process.argv.slice(2));
if (flags.help || flags.h) {
  printUsage();
  process.exit(0);
}

const tram = String(flags.tram || process.env.OZ_TRAM || 'agy').trim();
const repoDir = path.resolve(String(flags['repo-dir'] || process.cwd()));
const repoSlug = String(flags.repo || 'ozvietnam/hs-code-api').trim();
const watchedIssues = String(flags.issues ?? '1922,2506,2514,2517,2493,2537')
  .split(',')
  .map((x) => Number(x.trim()))
  .filter((n) => Number.isInteger(n) && n > 0);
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
const modeChotMoc = Boolean(flags['chot-moc']);
const modeOnce = Boolean(flags.once);
const envPath = buildAugmentedPath();

function runCmd(cmd, args) {
  return execFileSync(cmd, args, {
    cwd: repoDir,
    env: { ...process.env, PATH: envPath },
    encoding: 'utf8',
    timeout: 30_000,
    maxBuffer: 20 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

const escapedTram = escapeRegExp(tram);
const tramToken = `(?<![A-Za-z0-9_-])(?:\\*\\*)?(?:\\[|\`)?${escapedTram}(?:\\]|\`)?(?:\\*\\*)?(?![A-Za-z0-9_-])`;
const selfStartRe = new RegExp(`^(?:\\*\\*)?(?:\\[|\`)?${escapedTram}(?:\\]|\`)?(?:\\*\\*)?(?![A-Za-z0-9_-])`, 'i');
const selfClaimRe = new RegExp(`^NHẬN\\s+M-\\d+[^\\n]*${tramToken}`, 'i');
const selfUpdateRe = new RegExp(`^(?:###\\s+)?Cập nhật\\s+(?:tiến độ|hoàn tất)[^\\n]*${tramToken}`, 'i');
const qtDirectiveRe = /(?:^|[\s:(\[-])QT\s+(?:giao|gửi|soát|chốt|duyệt|mở|chia|yêu cầu|trả|cảnh báo)/i;

function isSelfComment(body) {
  const firstLine = String(body || '').trim().split(/\r?\n/, 1)[0].trim();
  if (!firstLine) return false;
  if (qtDirectiveRe.test(firstLine)) return false;
  return selfStartRe.test(firstLine) || selfClaimRe.test(firstLine) || selfUpdateRe.test(firstLine);
}

function lastNonSelfComment(issueNum) {
  try {
    const raw = runCmd('gh', [
      'api', '--paginate', '--slurp',
      `repos/${repoSlug}/issues/${issueNum}/comments?per_page=100`,
    ]);
    const pages = JSON.parse(raw || '[]');
    const list = Array.isArray(pages) ? pages.flat() : [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const c = list[i];
      if (!isSelfComment(c.body)) {
        return {
          id: c.id,
          createdAt: c.created_at,
          preview: String(c.body || '').replace(/\s+/g, ' ').slice(0, 240),
        };
      }
    }
    return { id: 0, createdAt: '', preview: '' };
  } catch {
    return null;
  }
}

function captureSnapshot() {
  const issues = {};
  for (const num of watchedIssues) {
    const last = lastNonSelfComment(num);
    if (last) issues[String(num)] = last;
  }

  let openAssignedIssues = null;
  try {
    const raw = runCmd('gh', [
      'issue', 'list', '--repo', repoSlug, '--state', 'open',
      '--label', `giao:${tram}`, '--limit', '30',
      '--json', 'number,title,updatedAt',
    ]);
    openAssignedIssues = JSON.parse(raw || '[]');
  } catch {
    openAssignedIssues = null;
  }

  let stationPrs = null;
  const prefix = `${tram}/`;
  try {
    const raw = runCmd('gh', [
      'pr', 'list', '--repo', repoSlug, '--state', 'open', '--limit', '40',
      '--json', 'number,title,headRefName,updatedAt,isDraft,labels',
    ]);
    const allPrs = JSON.parse(raw || '[]');
    stationPrs = allPrs
      .filter((p) => String(p.headRefName || '').startsWith(prefix))
      .map((p) => ({
        number: p.number,
        title: p.title,
        ref: p.headRefName,
        updatedAt: p.updatedAt,
        isDraft: Boolean(p.isDraft),
        labels: (p.labels || []).map((l) => l.name),
      }));
  } catch {
    stationPrs = null;
  }

  let watchedBranches = [];
  if (branchPatterns.length > 0) {
    try {
      const raw = runCmd('git', ['ls-remote', '--heads', 'origin', ...branchPatterns]);
      for (const line of raw.split(/\r?\n/)) {
        const m = /^([0-9a-f]{40})\s+refs\/heads\/(.+)$/.exec(line.trim());
        if (m && !m[2].startsWith(prefix)) {
          watchedBranches.push({ ref: m[2], sha: m[1] });
        }
      }
    } catch {
      watchedBranches = null;
    }
  }

  return {
    tram,
    repo: repoSlug,
    capturedAt: new Date().toISOString(),
    issues,
    openAssignedIssues,
    stationPrs,
    watchedBranches,
  };
}

function mergeSnapshots(prev, curr) {
  const base = prev || {};
  return {
    tram: curr.tram || base.tram || tram,
    repo: curr.repo || base.repo || repoSlug,
    capturedAt: curr.capturedAt,
    issues: { ...(base.issues || {}), ...(curr.issues || {}) },
    openAssignedIssues: curr.openAssignedIssues ?? base.openAssignedIssues ?? [],
    stationPrs: curr.stationPrs ?? base.stationPrs ?? [],
    watchedBranches: curr.watchedBranches ?? base.watchedBranches ?? [],
  };
}

function diffSnapshots(prev, curr) {
  const events = [];
  if (!prev) return events;

  for (const num of watchedIssues) {
    const k = String(num);
    const oldId = prev.issues?.[k]?.id || 0;
    const cur = curr.issues?.[k];
    if (cur && cur.id > oldId) {
      events.push({
        type: 'ISSUE_COMMENT',
        issue: num,
        commentId: cur.id,
        createdAt: cur.createdAt,
        preview: cur.preview,
      });
    }
  }

  if (Array.isArray(curr.openAssignedIssues)) {
    const oldAssigned = new Set((prev.openAssignedIssues || []).map((i) => i.number));
    for (const iss of curr.openAssignedIssues) {
      if (!oldAssigned.has(iss.number)) {
        events.push({ type: 'NEW_ASSIGNED_ISSUE', number: iss.number, title: iss.title });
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
    for (const p of curr.stationPrs) {
      const oldP = oldPrMap.get(p.number);
      if (!oldP) continue;
      const hadTraTho = (oldP.labels || []).includes('tra-tho');
      const hasTraTho = (p.labels || []).includes('tra-tho');
      if (hasTraTho && !hadTraTho) {
        events.push({ type: 'PR_TRA_THO', number: p.number, title: p.title, ref: p.ref });
      } else if (p.updatedAt !== oldP.updatedAt) {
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

  return events;
}

fs.mkdirSync(path.dirname(stateFile), { recursive: true });

if (modeChotMoc) {
  const snap = captureSnapshot();
  const hadTransientError =
    snap.openAssignedIssues === null
    || snap.stationPrs === null
    || snap.watchedBranches === null;
  if (hadTransientError) {
    console.error('CANH_BAO: Có lệnh gh/git lỗi tạm thời khi chốt mốc; các trường lỗi được đặt mặc định rỗng.');
  }
  const normalized = mergeSnapshots(null, snap);
  fs.writeFileSync(stateFile, JSON.stringify(normalized, null, 2), 'utf8');
  console.log(`CHOT_MOC_OK ${JSON.stringify({ tram: normalized.tram, stateFile, capturedAt: normalized.capturedAt, issues: Object.keys(normalized.issues).length, prs: normalized.stationPrs.length, branches: normalized.watchedBranches.length })}`);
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
  baseline = mergeSnapshots(null, captureSnapshot());
  fs.writeFileSync(stateFile, JSON.stringify(baseline, null, 2), 'utf8');
}

async function loop() {
  for (;;) {
    const curr = captureSnapshot();
    const events = diffSnapshots(baseline, curr);
    if (events.length > 0) {
      const merged = mergeSnapshots(baseline, curr);
      fs.writeFileSync(stateFile, JSON.stringify(merged, null, 2), 'utf8');
      console.log('HAS_NEW_WORK=true');
      console.log(JSON.stringify({ tram, detectedAt: merged.capturedAt, events }, null, 2));
      process.exit(0);
    }
    if (modeOnce) {
      console.log('HAS_NEW_WORK=false');
      process.exit(3);
    }
    await new Promise((resolve) => setTimeout(resolve, pollSec * 1000));
  }
}

loop();
