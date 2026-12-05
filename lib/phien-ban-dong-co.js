/**
 * H-7 (#2700, ERP qua Cổng OZ): `engineVersion` + `onDinh` cho phản hồi `/api/classify`.
 *
 * `engineVersion` — chuỗi XÁC ĐỊNH, cùng đầu vào + cùng chuỗi này thì máy đọc cùng tri thức:
 *     dc:<commit 12 ký tự | khong-ro>;dl:<phiên bản dữ liệu biểu thuế>;st:<sha256[0:12] sổ tay nhóm>;rg:<sha256[0:12] sổ ranh giới PN6 | ->
 *   - commit: lib/ban-dung.js (SOURCE_COMMIT của Coolify / GITHUB_SHA / .git) — không đọc được thì `khong-ro`, không bịa.
 *   - dữ liệu: lib/classify-cache.js#phienBanDuLieu (cùng mốc làm hết hiệu lực đệm).
 *   - sổ tay / ranh giới: băm tệp `data/so-tay/<nhóm 4 số>.json` và `data/ho-so/ranh-gioi/<pn6>.json` của MÃ ĐẦU.
 *
 * `onDinh` — CHỈ đặt khi có căn cứ tất định, không suy đoán:
 *   - `true`: phản hồi trả nguyên từ đệm (`cached`) hoặc kho đáp án đã duyệt (`khoDapAn`) — cùng đầu vào ⇒ cùng kết quả
 *     theo cách dựng.
 *   - `null` ("chưa đo"): mọi lượt còn lại. Kể cả khi dòng 8 số do máy chốt theo điều kiện số, phân nhóm 6 số phía trên
 *     vẫn do LLM chọn nên hai lượt có thể khác — chưa có phép đo lặp nên không ghi `true` cũng không ghi `false`.
 *   `onDinhCanCu` ghi lý do (`cache` | `kho-dap-an` | `chua-do`).
 * Chỉ THÊM trường; lỗi bất kỳ ⇒ trả nguyên phản hồi.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { dataReadPath } = require('./data-paths');

let _commit;
function commit() {
  if (_commit !== undefined) return _commit;
  try { _commit = require('./ban-dung').banDung().commit || 'khong-ro'; } catch { _commit = 'khong-ro'; }
  return _commit;
}

const _bam = new Map();
function bamTep(...seg) {
  const k = seg.join('/');
  if (!_bam.has(k)) {
    let v;
    try { v = crypto.createHash('sha256').update(fs.readFileSync(dataReadPath(path.join(...seg)))).digest('hex').slice(0, 12); } catch { v = '-'; }
    _bam.set(k, v);
  }
  return _bam.get(k);
}

function phienBanDuLieu() {
  try { return require('./classify-cache').phienBanDuLieu(); } catch { return 'khong-ro'; }
}

/** Chuỗi phiên bản động cơ cho mã đầu `hs` (6–8 số); thiếu mã ⇒ phần st/rg là `-`. */
function engineVersion(hs) {
  const ma = String(hs || '').replace(/\D/g, '');
  const st = ma.length >= 4 ? bamTep('so-tay', `${ma.slice(0, 4)}.json`) : '-';
  const rg = ma.length >= 6 ? bamTep('ho-so', 'ranh-gioi', `${ma.slice(0, 6)}.json`) : '-';
  return `dc:${commit()};dl:${phienBanDuLieu()};st:${st};rg:${rg}`;
}

/** Gắn engineVersion/onDinh vào phản hồi classify có `results[]`. Phản hồi khác (lỗi, quá giờ, extract_specs) giữ nguyên. */
function ganPhienBan(payload) {
  try {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.results)) return payload;
    const tuDem = payload.cached === true ? 'cache' : payload.khoDapAn === true ? 'kho-dap-an' : null;
    return {
      ...payload,
      engineVersion: engineVersion(payload.results[0]?.hs),
      onDinh: tuDem ? true : null,
      onDinhCanCu: tuDem || 'chua-do',
    };
  } catch {
    return payload;
  }
}

module.exports = { engineVersion, ganPhienBan };
