#!/usr/bin/env node
/**
 * scripts/cloudflare-purge-tag.mjs
 *
 * Đầu nối rút-cắm xóa bộ nhớ đệm biên Cloudflare theo nhãn Cache-Tag (Pha 1).
 *
 * Đọc biến môi trường từ máy chủ triển khai (TUYỆT ĐỐI không ghi cứng khoá hay Zone ID):
 *   - CF_ZONE_ID            : Mã định danh vùng (Zone ID) của tên miền trên Cloudflare
 *   - CF_CACHE_PURGE_TOKEN  : Khoá API phạm vi hẹp (Zone -> Cache Purge -> Purge)
 *
 * Ví dụ sử dụng:
 *   node scripts/cloudflare-purge-tag.mjs --dry-run
 *   node scripts/cloudflare-purge-tag.mjs --dry-run --tags hs-public-data,hs-tax,hs-tax-3926
 *   node scripts/cloudflare-purge-tag.mjs --tags hs-public-data
 */

import { fileURLToPath } from 'node:url';

const DEFAULT_TAGS = ['hs-public-data'];
const MAX_TAGS_PER_REQUEST = 30;
const DEFAULT_TIMEOUT_MS = 15000;
const TAG_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ZONE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Phân tích đối số dòng lệnh.
 * @param {string[]} argv
 */
export function parseArgs(argv = process.argv.slice(2)) {
  let rawTags = null;
  let dryRun = false;
  let help = false;
  let timeoutMs = DEFAULT_TIMEOUT_MS;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = String(argv[i] ?? '').trim();
    if (!arg) continue;

    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--tags') {
      const next = argv[i + 1];
      if (next === undefined || String(next).startsWith('--')) {
        throw new Error('Thiếu giá trị sau cờ --tags (ví dụ: --tags hs-public-data,hs-tax).');
      }
      rawTags = rawTags ? `${rawTags},${next}` : String(next);
      i += 1;
    } else if (arg.startsWith('--tags=')) {
      const val = arg.slice('--tags='.length);
      rawTags = rawTags ? `${rawTags},${val}` : val;
    } else if (arg === '--timeout-ms') {
      const next = Number(argv[i + 1]);
      if (!Number.isFinite(next) || next < 1000 || next > 120000) {
        throw new Error('Giá trị --timeout-ms phải nằm trong khoảng 1000..120000.');
      }
      timeoutMs = Math.floor(next);
      i += 1;
    } else if (arg.startsWith('--timeout-ms=')) {
      const next = Number(arg.slice('--timeout-ms='.length));
      if (!Number.isFinite(next) || next < 1000 || next > 120000) {
        throw new Error('Giá trị --timeout-ms phải nằm trong khoảng 1000..120000.');
      }
      timeoutMs = Math.floor(next);
    } else {
      throw new Error(`Cờ không hỗ trợ: ${arg}. Dùng --help để xem hướng dẫn.`);
    }
  }

  const tags = rawTags === null
    ? [...DEFAULT_TAGS]
    : [...new Set(rawTags.split(',').map((s) => s.trim()).filter(Boolean))];

  if (tags.length === 0) {
    throw new Error('Danh sách nhãn Cache-Tag rỗng. Hãy truyền ít nhất 1 nhãn hợp lệ.');
  }
  if (tags.length > MAX_TAGS_PER_REQUEST) {
    throw new Error(
      `Cloudflare giới hạn tối đa ${MAX_TAGS_PER_REQUEST} nhãn mỗi lần gọi purge_cache (đang truyền ${tags.length}).`,
    );
  }
  for (const tag of tags) {
    if (!TAG_PATTERN.test(tag)) {
      throw new Error(`Nhãn Cache-Tag không hợp lệ: "${tag}".`);
    }
  }

  return { tags, dryRun, help, timeoutMs };
}

/**
 * Dựng thông tin yêu cầu HTTP chuẩn tới Cloudflare API v4 (không lộ khoá bí mật khi in nhật ký).
 * @param {{ zoneId?: string, tags: string[] }} opts
 */
export function buildPurgeRequest({ zoneId, tags }) {
  const cleanZone = String(zoneId || '').trim();
  const displayZone = cleanZone || '<CF_ZONE_ID>';
  const url = `https://api.cloudflare.com/client/v4/zones/${displayZone}/purge_cache`;
  const payload = { tags };
  return { url, payload };
}

function printUsage() {
  console.log(`Cách dùng: node scripts/cloudflare-purge-tag.mjs [tuỳ chọn]

Tuỳ chọn:
  --tags <ds>         Danh sách Cache-Tag phân tách bằng dấu phẩy (mặc định: hs-public-data)
  --dry-run           Chỉ kiểm tra cú pháp và in payload JSON chuẩn ra màn hình, không gọi mạng, không cần khoá
  --timeout-ms <ms>   Thời gian chờ tối đa cho yêu cầu HTTP (mặc định: 15000)
  -h, --help          Hiển thị hướng dẫn này

Biến môi trường bắt buộc khi chạy thật (không dùng --dry-run):
  CF_ZONE_ID            Mã Zone của tên miền trên Cloudflare
  CF_CACHE_PURGE_TOKEN  API Token có quyền Zone -> Cache Purge -> Purge`);
}

/**
 * Gọi Cloudflare API xóa đệm theo danh sách Cache-Tag.
 * @param {{ zoneId: string, token: string, tags: string[], timeoutMs?: number, fetchImpl?: typeof fetch }} opts
 */
export async function purgeCacheByTags({
  zoneId,
  token,
  tags,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
}) {
  const cleanZone = String(zoneId || '').trim();
  const cleanToken = String(token || '').trim();

  if (!cleanZone) {
    throw new Error('Thiếu biến môi trường CF_ZONE_ID. Dùng --dry-run nếu chỉ kiểm tra offline.');
  }
  if (!ZONE_ID_PATTERN.test(cleanZone)) {
    throw new Error('Giá trị CF_ZONE_ID không đúng định dạng mã vùng Cloudflare.');
  }
  if (!cleanToken) {
    throw new Error('Thiếu biến môi trường CF_CACHE_PURGE_TOKEN. Dùng --dry-run nếu chỉ kiểm tra offline.');
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('Môi trường Node hiện tại không hỗ trợ hàm fetch chuẩn.');
  }

  const { url, payload } = buildPurgeRequest({ zoneId: cleanZone, tags });

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const reason = err?.name === 'TimeoutError'
      ? `Quá thời gian chờ sau ${timeoutMs} ms`
      : (err?.message || String(err));
    throw new Error(`Lỗi kết nối tới Cloudflare API purge_cache: ${reason}`);
  }

  const cfRay = response.headers?.get?.('cf-ray') || 'không-rõ';
  const rawBody = await response.text();
  let parsed = null;
  try {
    parsed = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok || !parsed || parsed.success !== true) {
    const apiErrors = Array.isArray(parsed?.errors) && parsed.errors.length > 0
      ? parsed.errors.map((e) => `[${e.code ?? 'ERR'}] ${e.message ?? 'Không rõ lỗi'}`).join('; ')
      : (rawBody ? rawBody.slice(0, 300).replace(/\s+/g, ' ').trim() : 'Phản hồi rỗng');

    let goiY = '';
    if (response.status === 401 || response.status === 403) {
      goiY = ' (kiểm tra lại quyền Zone -> Cache Purge -> Purge của CF_CACHE_PURGE_TOKEN và đúng CF_ZONE_ID)';
    } else if (response.status === 429) {
      goiY = ' (vượt ngưỡng giới hạn tốc độ xóa đệm của Cloudflare, chờ ít giây rồi thử lại)';
    }

    throw new Error(
      `Cloudflare từ chối xóa đệm (HTTP ${response.status}, cf-ray=${cfRay}): ${apiErrors}${goiY}`,
    );
  }

  return {
    ok: true,
    status: response.status,
    cfRay,
    purgeId: parsed?.result?.id || null,
    tags,
  };
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[cloudflare-purge-tag] Lỗi tham số: ${err.message}`);
    process.exit(2);
  }

  if (opts.help) {
    printUsage();
    process.exit(0);
  }

  if (opts.dryRun) {
    const { url, payload } = buildPurgeRequest({
      zoneId: process.env.CF_ZONE_ID,
      tags: opts.tags,
    });
    console.log(
      JSON.stringify(
        {
          mode: 'dry-run',
          method: 'POST',
          endpoint: url,
          headers: {
            Authorization: 'Bearer <CF_CACHE_PURGE_TOKEN>',
            'Content-Type': 'application/json',
          },
          body: payload,
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  try {
    const result = await purgeCacheByTags({
      zoneId: process.env.CF_ZONE_ID,
      token: process.env.CF_CACHE_PURGE_TOKEN,
      tags: opts.tags,
      timeoutMs: opts.timeoutMs,
    });
    console.log(
      JSON.stringify({
        mode: 'live',
        ok: true,
        status: result.status,
        cfRay: result.cfRay,
        purgeId: result.purgeId,
        tags: result.tags,
      }),
    );
  } catch (err) {
    console.error(`[cloudflare-purge-tag] THẤT BẠI: ${err.message}`);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
