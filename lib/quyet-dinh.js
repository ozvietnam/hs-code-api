/**
 * Gọi Google Gemini Decision 1 API:
 * POST https://generativelanguage.googleapis.com/v1beta/decisions
 *
 * Tiêu chuẩn:
 * - hoi(input, questions, opts)
 * - Xoay cụm GEMINI_FREE_KEYS (khóa 429 ⇒ ngày tới 15:00 VN / nextPacificMidnight, phút ⇒ 65s)
 * - Hạn 5 giây, tối đa 2 khóa mỗi lượt
 * - Mọi lỗi ⇒ null (không ném)
 * - Không ghi input vào log
 */
const cooldown = new Map();

function nextPacificMidnight(now = Date.now()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(now)).map((p) => [p.type, p.value]),
  );
  const elapsedToday = ((Number(parts.hour) % 24) * 3600 + Number(parts.minute) * 60 + Number(parts.second)) * 1000;
  return now - elapsedToday + 24 * 3600 * 1000;
}

function getFreeKeys() {
  return String(process.env.GEMINI_FREE_KEYS || '')
    .split(/[,\s]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

async function hoi(input, questions, opts = {}) {
  const keys = getFreeKeys();
  if (keys.length === 0) return null;

  const maxKeys = opts.maxKeys || 2;
  const timeoutMs = opts.timeoutMs || 5000;
  const now = Date.now();

  const availableKeys = keys.filter((k) => (cooldown.get(k) || 0) <= now);
  if (availableKeys.length === 0) return null;

  let attempted = 0;
  for (const key of availableKeys) {
    if (attempted >= maxKeys) break;
    attempted++;

    const url = `https://generativelanguage.googleapis.com/v1beta/decisions?key=${key}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          model: 'gemini-decision-1',
          input,
          questions,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const text = await response.text();
        const isDaily = /perday|daily|per_day/i.test(text);
        const cooldownUntil = isDaily ? nextPacificMidnight() : Date.now() + 65 * 1000;
        cooldown.set(key, cooldownUntil);
        continue;
      }

      const data = await response.json();
      return data;
    } catch {
      const cooldownUntil = Date.now() + 65 * 1000;
      cooldown.set(key, cooldownUntil);
    }
  }

  return null;
}

module.exports = { hoi, nextPacificMidnight };
