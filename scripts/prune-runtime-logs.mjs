#!/usr/bin/env node
// #261 — xoay/xoá nhật ký runtime theo thời hạn giữ đã công bố (docs/retention-log.md).
// Cắt các dòng ts cũ hơn HS_LOG_RETENTION_DAYS (mặc định 90) khỏi access-log.jsonl và ml-log.jsonl;
// error-log, legal-status-miss và các tệp chạy bóng (cùng hạn); feedback.jsonl giữ theo hạn riêng (HS_FEEDBACK_RETENTION_DAYS, mặc định 365 — là dữ liệu huấn luyện đã duyệt).
// Viết atomic (tệp tạm + rename). Chạy hằng ngày qua cron trên .120; idempotent.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { dataPath } from '../lib/data-paths.js';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const argOf = (k, d) => { const m = args.find((a) => a.startsWith(`--${k}=`)); return m ? Number(m.split('=')[1]) : (args.includes(`--${k}`) ? true : d); };
const DRY = argOf('dry', false);

function prune(file, days, { lamSach = null } = {}) {
  const path = dataPath(file);
  if (!existsSync(path)) return { file, trc: 0, sau: 0, cat: 0 };
  const limit = Date.now() - days * 86400000;
  const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
  const keep = [];
  let hong = 0;
  let daChe = 0;
  for (const l of lines) {
    let r;
    try { r = JSON.parse(l); } catch { hong++; continue; }
    const ts = Date.parse(r.ts || r.thoiDiem || '');
    if (Number.isFinite(ts) && ts < limit) continue;
    if (lamSach && lamSach(r)) { daChe++; keep.push(JSON.stringify(r)); } else keep.push(l);
  }
  if (!DRY && (keep.length !== lines.length || daChe)) {
    const tmp = path + '.prune.tmp';
    writeFileSync(tmp, keep.join('\n') + '\n');
    renameSync(tmp, path);
  }
  return { file, trc: lines.length, sau: keep.length, hong, ...(lamSach ? { daChe } : {}) };
}

/** Dòng lỗi ghi trước khi error-monitor tôn trọng cờ đồng ý: không có mã lượt ⇒ không chứng minh được khách đồng ý ⇒ che. */
function cheDongLoiCu(r) {
  if (r.maLuot) return false;
  let doi = false;
  for (const k of ['description', 'moTa', 'name', 'q']) {
    if (typeof r[k] === 'string' && !r[k].startsWith('độ dài ')) { r[k] = `độ dài ${r[k].length}`; doi = true; }
  }
  return doi;
}

const HAN_NHAT_KY = argOf('days', Number(process.env.HS_LOG_RETENTION_DAYS) || 90);

const ket = [
  prune('access-log.jsonl', HAN_NHAT_KY),
  prune('ml-log.jsonl', HAN_NHAT_KY),
  // Sổ vòng của vòng học (#2988): cùng hạn với nhật ký truy vấn.
  prune('so-vong.jsonl', HAN_NHAT_KY),
  // Chi phí LLM lượt công khai (L0j, #547) — giữ lâu hơn log truy cập để so tháng/năm.
  prune('llm-cost-public.jsonl', argOf('llm-cost-days', Number(process.env.HS_LLM_COST_RETENTION_DAYS) || 400)),
  prune('feedback.jsonl', argOf('feedback-days', Number(process.env.HS_FEEDBACK_RETENTION_DAYS) || 365)),
  prune('error-log.jsonl', HAN_NHAT_KY, { lamSach: cheDongLoiCu }),
  prune('legal-status-miss.jsonl', HAN_NHAT_KY),
  // Số đo chạy bóng: chỉ số đếm / mã / cờ, không nội dung khách; hết hạn xét thì không ai đọc lại.
  ...['bong-tri-thuc-e-a.jsonl', 'bong-pheu-7-kenh.jsonl', 'bong-buoc-0-tra-web.jsonl', 'dieu-tra-buoc-0.jsonl', 'bong-s5-hoi-dap.jsonl', 'ho-so-shadow.jsonl']
    .map((f) => prune(f, HAN_NHAT_KY)),
];
console.log(JSON.stringify({ dry: DRY, ketQua: ket, thoiDiem: new Date().toISOString() }, null, 1));
