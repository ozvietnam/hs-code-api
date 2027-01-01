#!/usr/bin/env node
/**
 * Gộp đóng góp data/community/ vào kho chính (precedents / conflicts).
 *
 * - kind=precedent        → data/precedents.json (giữ contributor + source)
 * - kind=conflict-table   → data/conflicts.json (confusedWith + reasonsVi).
 *                           KHÔNG tự tạo bảng quyết định verified.
 * - kind=correction       → xếp hàng data/community-corrections-queue.jsonl (không tự sửa)
 * - kind=product-example  → xếp hàng data/community-product-queue.jsonl
 *
 * Bỏ qua data/community/examples/ (mẫu, không phải đóng góp thật).
 * Trùng: cùng hsCode + số hiệu TB-TCHQ / source.reference → bỏ qua.
 * Nâng cấp: bản ghi "mỏng" (từ bảng cũ tb_tchq_index.json hoặc lý do < 150 ký tự) cùng mã +
 *   số hiệu + mặt hàng bị THAY bằng bản đọc lại đầy đủ hơn (docs/huong-dan-trich-tb-tchq.md).
 * Mang theo source.issuedDate → issuedDate, source.url → sourceUrl.
 * Tệp dính bộ lọc riêng tư → từ chối cả tệp, không ghi từng phần.
 *
 *   node scripts/merge-community.mjs [--dry-run] [--include-examples]
 *   node scripts/merge-community.mjs --community-dir DIR --data-dir DIR
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, appendFileSync, mkdirSync } from 'fs';
import { join, dirname, relative, sep } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const INCLUDE_EXAMPLES = args.includes('--include-examples');

function argValue(flag) {
  const i = args.indexOf(flag);
  if (i < 0 || i === args.length - 1) return null;
  return args[i + 1];
}

const dataDir = argValue('--data-dir') || join(root, 'data');
const communityDir = argValue('--community-dir') || join(root, 'data', 'community');

const require = createRequire(join(root, 'package.json'));
const { scanObject } = require('./lib/privacy-filter.js');

function listFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else if (name.endsWith('.json')) out.push(full);
  }
  return out;
}

function isExample(file) {
  const rel = relative(communityDir, file);
  const parts = rel.split(sep);
  if (parts.includes('examples')) return true;
  const base = parts[parts.length - 1] || '';
  return base.startsWith('vi-du-');
}

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, obj) {
  if (DRY) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(obj, null, 2) + '\n');
}

function appendLog(entry) {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n';
  if (DRY) {
    console.log('[dry-run log]', line.trim());
    return;
  }
  mkdirSync(dataDir, { recursive: true });
  appendFileSync(join(dataDir, 'community-merge-log.jsonl'), line);
}

function appendQueue(filename, entry) {
  const line = JSON.stringify(entry) + '\n';
  if (DRY) return;
  mkdirSync(dataDir, { recursive: true });
  appendFileSync(join(dataDir, filename), line);
}

function yearOf(rec) {
  if (rec?.source?.clearedYear) return Number(rec.source.clearedYear);
  const d = rec?.source?.issuedDate;
  if (d && /^\d{4}/.test(d)) return Number(String(d).slice(0, 4));
  return null;
}

function dedupKey(hs, rec) {
  const ref = String(rec?.source?.reference || rec?.tbTchqNumber || rec?.description || '')
    .toUpperCase()
    .replace(/\s+/g, '');
  // Một thông báo có thể kết luận nhiều mặt hàng về cùng một mã → thêm đoạn đầu
  // mô tả (chuẩn hoá) vào khoá, kẻo mặt hàng thứ hai bị coi là trùng.
  const desc = String(rec?.description || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 40);
  return `${hs}::${ref}::${desc}`;
}

function existingKeys(precedents) {
  const keys = new Set();
  for (const [hs, list] of Object.entries(precedents)) {
    for (const p of Array.isArray(list) ? list : []) {
      keys.add(dedupKey(hs, {
        source: { reference: p.tbTchqNumber },
        description: p.productName,
        tbTchqNumber: p.tbTchqNumber,
      }));
    }
  }
  return keys;
}

// Bản ghi "mỏng": nhập từ bảng cũ tb_tchq_index.json (chỉ có tên hàng + mã) hoặc lý do
// dưới ngưỡng này. Đọc lại toàn văn ra bản đầy đủ hơn thì THAY bản mỏng, không thêm dòng.
const THIN_REASON = 150;
const normRef = (s) => String(s || '').toUpperCase().replace(/\s+/g, '');

// Tệp nguồn đổi tên sau khi đã gộp (tracuuhs-2026-10-13-goi-* → legal-customs-…) làm phép so
// theo sourceFile trượt: bản nộp lại đầy đủ hơn bị xếp nhầm là "trùng khoá" nên kho giữ mãi
// bản cũ (đôi khi bị cắt cụt). So tên tệp bỏ tiền tố để nhận ra vẫn là cùng một tệp nguồn.
const tenTepNguon = (s) => String(s || '').replace(/^community:/, '').replace(/(^|\/)(tracuuhs|legal-customs)-/, '$1x-');
const cungTepNguon = (a, b) => a === b || tenTepNguon(a) === tenTepNguon(b);

function isThin(p) {
  return p.sourceFile === 'tb_tchq_index.json' || String(p.technicalSpec || '').length < THIN_REASON;
}

const foldWords = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

/** ≥ 60 % từ trong tên hàng cũ có mặt trong mô tả mới — cùng một mặt hàng (một TB có thể có nhiều mặt hàng cùng mã). */
// Bảng cũ tb_tchq_index.json lấy tên hàng từ tiêu đề TVPL nên dính đuôi "… do Tổng cục trưởng
// Tổng cục Hải quan ban hành" — đuôi đó không phải tên hàng, bỏ trước khi so.
const stripTitleTail = (s) => String(s || '').replace(/\s+do\s+[^]{0,80}?ban hành\s*$/i, '');

const CORP_CI_RE = /\b(inc|ltd|limited|llc|gmbh|corp(?:oration)?|group|jsc|pte|sdn\.?\s+bhd|co\.)(?![-\d])|\bco\b\.?(?=\s*,\s*ltd|\s+-\s|\s*$)|\b(tập\s*đoàn|tổng\s*công\s*ty|dntn|ctcp|hợp\s*tác\s*xã)\b/i;
const CORP_CASE_RE = /\b(B\.?V\.?|S\.?A\.?|AG)(?![-\d])/;
const LABEL_OR_DECL_RE = /kết\s*quả\s*phân\s*loại|tên\s*gọi\s*theo\s*cấu\s*tạo|g\s*thức\s*hóa\s*học|ký\s*,\s*mã\s*hiệu|nhà\s*sản\s*xuất\s*:|\bnsx\s*:|#&/i;

/**
 * true nếu `entryName` chỉ là khúc đầu bị cắt cụt (trước dấu " - ", < 40 ký tự, chưa hết câu)
 * của `oldName` và `oldName` sạch riêng tư/pháp nhân/nhãn biểu mẫu — tránh ghi đè ngược bản đã
 * bổ sung tên đầy đủ (#3342) khi gộp lại tệp community cũ (vẫn cho phép gỡ tên DN #275 và rút
 * gọn mô tả bình thường).
 */
function laBanCutDau(entryName, oldName) {
  const e = String(entryName || '');
  const o = String(oldName || '');
  if (!e || !o || o.length <= e.length) return false;
  const idxE = e.indexOf(' - ');
  const idxO = o.indexOf(' - ');
  if (idxE <= 0 || idxO <= idxE) return false;
  const eHead = e.slice(0, idxE).trimEnd();
  const oHead = o.slice(0, idxO).trimEnd();
  if (eHead.length >= 40 || /[.!)]$/.test(eHead)) return false;
  if (e.slice(idxE) !== o.slice(idxO) || !oHead.startsWith(eHead)) return false;
  return !CORP_CI_RE.test(oHead) && !CORP_CASE_RE.test(oHead) && !LABEL_OR_DECL_RE.test(oHead)
    && scanObject({ productName: oHead }).every((h) => !h.hard);
}

function sameGoods(oldName, newDesc) {
  const want = [...new Set(foldWords(stripTitleTail(oldName)))];
  if (!want.length) return false;
  const have = new Set(foldWords(newDesc));
  return want.filter((w) => have.has(w)).length / want.length >= 0.6;
}

/** Tìm bản ghi mỏng cùng mã + cùng số hiệu + cùng mặt hàng (+ cùng năm nếu cả hai có năm — số TB lặp lại mỗi năm). */
function findThinTwin(list, entry) {
  const ref = normRef(entry.tbTchqNumber);
  if (!ref) return -1;
  const sameRef = list.filter((p) => p !== entry
    && normRef(p.tbTchqNumber) === ref
    && !(p.year && entry.year && Number(p.year) !== Number(entry.year)));
  const cands = sameRef.filter((p) => isThin(p)
    && String(entry.technicalSpec || '').length > String(p.technicalSpec || '').length);
  const hit = cands.find((p) => sameGoods(p.productName, entry.productName))
    // Tên trong bảng cũ thường là tên thương mại/tiếng Anh, mô tả mới viết theo đặc tính nên ít
    // trùng từ. Cùng số hiệu + năm + mã mà kho chỉ có ĐÚNG MỘT dòng, lại là dòng bảng cũ, thì đó là
    // cùng mặt hàng. Có dòng thứ hai (mặt hàng khác, hay bản đầy đủ đã gộp) thì không đoán.
    || (sameRef.length === 1 && cands[0] === sameRef[0] && sameRef[0].sourceFile === 'tb_tchq_index.json' ? sameRef[0] : null);
  return hit ? list.indexOf(hit) : -1;
}

/** Bản ghi đầy đủ hơn của cùng số hiệu + năm + mặt hàng mà `entry` (đang mỏng) sẽ bị nó thay. */
function findBetter(list, entry) {
  const ref = normRef(entry.tbTchqNumber);
  const len = String(entry.technicalSpec || '').length;
  if (!ref || len >= THIN_REASON) return null;
  return list.find((p) => normRef(p.tbTchqNumber) === ref
    && !(p.year && entry.year && Number(p.year) !== Number(entry.year))
    && String(p.technicalSpec || '').length > len
    && sameGoods(entry.productName, p.productName)) || null;
}

function mergePrecedent(precedents, seen, doc, rec, fileRel, stats) {
  const hs = String(rec.hsCode);
  const key = dedupKey(hs, rec);
  // #359: `outcome` mặc định vẫn là mã HS mà văn bản chốt (tiền lệ = đã phân loại) — nhưng
  // bản ghi quốc tế được nêu kết luận bằng ENUM (APPROVED/…). Khi ấy mã nó chốt phải nằm ở
  // `outcomeHs`, đệm 0 BÊN PHẢI (842139 → 84213900; đệm bên trái ra 00842139 là sai phía).
  // Không có outcomeHs riêng thì lấy từ hsCode để số "mã có tiền lệ" (sync-doc-counts) không rơi.
  const outcome = rec.outcome || hs;
  const entry = {
    tbTchqNumber: rec.source?.reference || null,
    productName: rec.description,
    technicalSpec: rec.reasonVi || null,
    year: yearOf(rec),
    outcome,
    ...(rec.outcomeHs || rec.outcome ? { outcomeHs: String(rec.outcomeHs || hs).replace(/\D/g, '').padEnd(8, '0').slice(0, 8) } : {}),
    ...(rec.xacMinh ? { xacMinh: rec.xacMinh } : {}),
    sourceFile: `community:${fileRel}`,
    contributor: {
      name: doc.contributor?.name || null,
      github: doc.contributor?.github || null,
    },
    sourceType: rec.source?.type || null,
    girRule: rec.girRule || null,
    ...(rec.attributes?.loaiTB ? { loaiTB: rec.attributes.loaiTB } : {}),
    // Các field nguyên tắc phân loại (thu thập từ TB gốc)
    ...(rec.attributes?.nguyen_tac_phan_loai ? { nguyenTacPhanLoai: rec.attributes.nguyen_tac_phan_loai } : {}),
    ...(rec.attributes?.nhom_hs ? { nhomHs: rec.attributes.nhom_hs } : {}),
    ...(rec.attributes?.hs_code_goc ? { hsCodeGoc: rec.attributes.hs_code_goc } : {}),
    ...(rec.attributes?.loai_hang_ma ? { loaiHangMa: rec.attributes.loai_hang_ma } : {}),
    ...(rec.attributes?.hs_in_tax_2022 !== undefined ? { hsInTax2022: rec.attributes.hs_in_tax_2022 } : {}),
    ...(rec.attributes?.legacy_hs !== undefined ? { legacyHs2022: rec.attributes.legacy_hs } : {}),
    ...(rec.attributes?.bieuThue ? { bieuThueGoc: rec.attributes.bieuThue } : {}),
    ...(rec.attributes?.legacyHs ? {
      legacyHs: true,
      legacyHsRemap: rec.attributes.legacyHsRemap || null,
      legacyHsConfidence: rec.attributes.legacyHsConfidence || null,
      legacyHsReasoning: rec.attributes.legacyHsReasoning || null,
      legacyHsNote: rec.attributes.legacyHsNote || null,
    } : {}),
    // Bước 12 (B-3): tiền lệ quốc tế — dấu vết lấy dữ liệu + giấy phép nguồn; verbatimText giữ ở tệp nộp.
    ...(rec.attributes?.instrumentType ? {
      instrumentType: rec.attributes.instrumentType,
      country: rec.attributes.country || null,
      snapshotHash: rec.snapshotHash || null,
      retrievedAt: rec.retrievedAt || null,
      sourceLicense: rec.source?.license || null,
    } : {}),
    confusedWith: rec.confusedWith || [],
    ...(rec.source?.issuedDate ? { issuedDate: rec.source.issuedDate } : {}),
    ...(rec.source?.url ? { sourceUrl: rec.source.url } : {}),
  };
  if (!Array.isArray(precedents[hs])) precedents[hs] = [];
  // Chính bản ghi này là bản mỏng và kho đã có bản đầy đủ hơn của cùng mặt hàng (thường là tệp đọc
  // lại toàn văn) → không thêm lại. Thiếu bước này thì bản mỏng bị xoá ở lần gộp này rồi lại được
  // thêm từ tệp gốc của nó ở lần sau — kho dao động mỗi lần chạy.
  if (findBetter(precedents[hs], entry)) {
    const own = precedents[hs].findIndex((p) => cungTepNguon(p.sourceFile, entry.sourceFile)
      && dedupKey(hs, { source: { reference: p.tbTchqNumber }, description: p.productName }) === key);
    if (own >= 0) {
      precedents[hs].splice(own, 1);
      stats.removedThin += 1;
    } else {
      stats.superseded += 1;
    }
    seen.add(key);
    return;
  }
  const twin = findThinTwin(precedents[hs], entry);
  const keyOf = (p) => dedupKey(hs, { source: { reference: p.tbTchqNumber }, description: p.productName });
  // Khoá chỉ lấy 40 ký tự đầu mô tả nên bản mỏng và bản đủ có thể trùng khoá: phải thấy bản đủ
  // thật trong kho mới được xoá bản mỏng, không thì là lần gộp đầu → thay.
  const fullInStore = twin >= 0 && precedents[hs].some((p, i) => i !== twin && keyOf(p) === key
    && String(p.technicalSpec || '').length >= String(entry.technicalSpec || '').length);
  if (twin >= 0 && seen.has(key) && fullInStore) {
    // Bản đầy đủ đã có trong kho từ lần gộp trước → bản mỏng là dòng thừa.
    precedents[hs].splice(twin, 1);
    stats.removedThin += 1;
    return;
  }
  if (twin >= 0) {
    // Giữ link cũ nếu bản mới không có.
    const old = precedents[hs][twin];
    precedents[hs][twin] = { ...entry, ...(!entry.sourceUrl && old.sourceUrl ? { sourceUrl: old.sourceUrl } : {}) };
    seen.add(key);
    stats.upgraded += 1;
    return;
  }
  // Cùng TỆP NGUỒN nộp lại bản đầy đủ hơn (thêm loaiTB / confusedWith / lý do dài hơn) — luật 13/10/2026
  // để nâng cấp tại chỗ mà không nhân bản; nộp lại y hệt thì skip như cũ.
  let ownIdx = precedents[hs].findIndex((p) => cungTepNguon(p.sourceFile, entry.sourceFile) && keyOf(p) === key);
  if (ownIdx < 0) {
    // Khoá mô tả (40 ký tự đầu) đổi do sửa mô tả tại tệp nguồn — vẫn là cùng bản ghi nếu cùng tệp
    // nguồn + cùng số hiệu + cùng năm: chọn ứng viên trùng mặt hàng, hoặc ứng viên duy nhất.
    const hàng = precedents[hs]
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => cungTepNguon(p.sourceFile, entry.sourceFile)
        && normRef(p.tbTchqNumber) === normRef(entry.tbTchqNumber)
        && !(p.year && entry.year && Number(p.year) !== Number(entry.year)));
    const trúng = hàng.find(({ p }) => sameGoods(p.productName, entry.productName))
      || (hàng.length === 1 ? hàng[0] : null);
    if (trúng) ownIdx = trúng.i;
  }
  if (ownIdx >= 0) {
    const old = precedents[hs][ownIdx];
    const giàuHơn = (entry.loaiTB && !old.loaiTB)
      || (entry.confusedWith || []).length > (old.confusedWith || []).length
      || String(entry.technicalSpec || '').length > String(old.technicalSpec || '').length
      // Sửa mô tả tại tệp nguồn (vd gỡ tên doanh nghiệp lộ trong description) cũng là bản giàu hơn,
      // nhưng KHÔNG ghi đè ngược khi bản nguồn chỉ là khúc đầu bị cắt cụt của bản đã bổ sung (#3342).
      || (String(entry.productName || '') !== String(old.productName || '') && !laBanCutDau(entry.productName, old.productName))
      // Cờ chất lượng legacyHs (mã 2017 lệch EN2022) thêm ở bản nộp lại cũng là giàu hơn.
      || (entry.legacyHs && !old.legacyHs);
    if (giàuHơn) {
      precedents[hs][ownIdx] = { ...entry, ...(!entry.sourceUrl && old.sourceUrl ? { sourceUrl: old.sourceUrl } : {}) };
      stats.refreshed += 1;
      seen.add(key);
      return;
    }
    stats.skippedDup += 1;
    seen.add(key);
    return;
  }
  if (seen.has(key)) {
    stats.skippedDup += 1;
    return;
  }
  seen.add(key);
  precedents[hs].push(entry);
  stats.precedents += 1;
}

function mergeConflictHints(conflicts, rec, doc, fileRel, stats) {
  const hs = String(rec.hsCode);
  if (hs.length !== 8) {
    stats.skippedShortHs += 1;
    return;
  }
  if (!conflicts[hs]) {
    conflicts[hs] = {
      hsCode: hs,
      riskLevel: 'ORANGE',
      confusedWith: [],
      reasonsVi: [],
      precedents: [],
      sourceFile: `community:${fileRel}`,
    };
  }
  const entry = conflicts[hs];
  const confused = new Set(entry.confusedWith || []);
  for (const c of rec.confusedWith || []) {
    if (c && c !== hs) confused.add(String(c));
  }
  entry.confusedWith = [...confused];
  if (rec.reasonVi && !(entry.reasonsVi || []).includes(rec.reasonVi)) {
    entry.reasonsVi = [...(entry.reasonsVi || []), rec.reasonVi];
  }
  entry.communityContributors = [
    ...new Set([...(entry.communityContributors || []), doc.contributor?.name].filter(Boolean)),
  ];
  stats.conflicts += 1;
}

const precedentsPath = join(dataDir, 'precedents.json');
const conflictsPath = join(dataDir, 'conflicts.json');
const precedents = readJson(precedentsPath, {});
const conflicts = readJson(conflictsPath, {});
const seen = existingKeys(precedents);

const stats = {
  files: 0,
  skippedExample: 0,
  skippedPrivacy: 0,
  skippedDup: 0,
  skippedShortHs: 0,
  precedents: 0,
  upgraded: 0,
  refreshed: 0,
  removedThin: 0,
  superseded: 0,
  conflicts: 0,
  queued: 0,
  // Bước 12 (B-3) — mic-product
  micProducts: 0,
  micRefreshed: 0,
  micSkippedDup: 0,
};

// Kho riêng cho mic-product: shape {documents: [...], generatedAt: isoString}.
// Refresh theo cùng tệp nguồn: trùng skuId HOẶC urlNguon → bản giàu hơn thay tại chỗ;
// y hệt → skip. Khoác với precedent (merge vô hash theo mã+ref), mic-product là danh sách
// phẳng — mỗi tệp nguồn được cache lại và làm giàu qua các lần nộp.
const micProductsPath = join(dataDir, 'mic-products.json');
const micProducts = readJson(micProductsPath, { documents: [], generatedAt: null });
if (!Array.isArray(micProducts.documents)) micProducts.documents = [];

function mergeMicProduct(doc, rec, fileRel, statsObj) {
  const sourceFile = `community:${fileRel}`;
  const entry = {
    skuId: rec.skuId || null,
    title: rec.title || null,
    specs: rec.specs || null,
    hsCodeHint: rec.hsCodeHint || null,
    price: rec.price || null,
    minOrderQty: rec.minOrderQty || null,
    shop: rec.shop || null,
    urlNguon: rec.urlNguon || null,
    retrievedAt: rec.retrievedAt || null,
    contributor: {
      name: doc.contributor?.name || null,
      github: doc.contributor?.github || null,
    },
    sourceFile,
  };
  const docs = micProducts.documents;
  // Cùng tệp nguồn — refresh tại chỗ khi trùng skuId HOẶC urlNguon; giàu hơn mới thay.
  const sameSrcIdx = docs.findIndex((d) => d.sourceFile === sourceFile
    && ((d.skuId && d.skuId === entry.skuId)
      || (d.urlNguon && d.urlNguon === entry.urlNguon)));
  if (sameSrcIdx >= 0) {
    const old = docs[sameSrcIdx];
    const giàuHơn = (entry.specs?.length || 0) > (old.specs?.length || 0)
      || entry.price !== old.price
      || entry.minOrderQty !== old.minOrderQty
      || String(entry.title || '') !== String(old.title || '');
    if (!giàuHơn) {
      statsObj.micSkippedDup += 1;
      return;
    }
    docs[sameSrcIdx] = entry;
    statsObj.micRefreshed += 1;
    return;
  }
  docs.push(entry);
  statsObj.micProducts += 1;
}

const files = listFiles(communityDir);
for (const full of files) {
  // `relative()` nhả dấu `\` trên Windows, mà chuỗi này được ghi NGUYÊN VĂN vào `sourceFile`
  // trong kho (`community:<đường dẫn>`) ⇒ hai hệ điều hành cho hai kho khác nhau. Chuẩn hoá `/`,
  // POSIX không đổi vì `sep` đã là `/`.
  const fileRel = relative(communityDir, full).split(sep).join('/');
  if (isExample(full) && !INCLUDE_EXAMPLES) {
    stats.skippedExample += 1;
    appendLog({ action: 'skip-example', file: fileRel });
    continue;
  }
  let doc;
  try {
    doc = JSON.parse(readFileSync(full, 'utf8'));
  } catch (e) {
    appendLog({ action: 'skip-bad-json', file: fileRel, error: e.message });
    continue;
  }
  const privacyHits = scanObject(doc).filter((h) => h.hard);
  if (privacyHits.length) {
    stats.skippedPrivacy += 1;
    appendLog({
      action: 'skip-privacy',
      file: fileRel,
      hits: privacyHits.map((h) => ({ path: h.path, what: h.what, match: h.match })),
    });
    console.error(`❌ ${fileRel}: dính bộ lọc riêng tư — bỏ cả tệp`);
    continue;
  }
  if (!Array.isArray(doc.records) || !doc.records.length) continue;
  stats.files += 1;

  if (doc.kind === 'precedent' || doc.kind === 'intl-precedent') {
    for (const rec of doc.records) mergePrecedent(precedents, seen, doc, rec, fileRel, stats);
  } else if (doc.kind === 'conflict-table') {
    for (const rec of doc.records) mergeConflictHints(conflicts, rec, doc, fileRel, stats);
  } else if (doc.kind === 'correction') {
    appendQueue('community-corrections-queue.jsonl', {
      file: fileRel,
      contributor: doc.contributor,
      records: doc.records,
    });
    stats.queued += doc.records.length;
    appendLog({ action: 'queue-correction', file: fileRel, n: doc.records.length });
  } else if (doc.kind === 'product-example') {
    appendQueue('community-product-queue.jsonl', {
      file: fileRel,
      contributor: doc.contributor,
      records: doc.records,
    });
    stats.queued += doc.records.length;
    appendLog({ action: 'queue-product', file: fileRel, n: doc.records.length });
  } else if (doc.kind === 'mic-product') {
    for (const rec of doc.records) mergeMicProduct(doc, rec, fileRel, stats);
  } else {
    appendLog({ action: 'skip-unknown-kind', file: fileRel, kind: doc.kind });
  }
}

if (stats.precedents || stats.upgraded || stats.removedThin || stats.refreshed) writeJson(precedentsPath, precedents);
if (stats.conflicts) writeJson(conflictsPath, conflicts);
if (stats.micProducts || stats.micRefreshed) {
  micProducts.generatedAt = new Date().toISOString();
  writeJson(micProductsPath, micProducts);
}

appendLog({ action: 'summary', stats, dryRun: DRY });

console.log(DRY ? '[dry-run] không ghi kho chính.' : 'Đã ghi kho chính (nếu có bản ghi mới).');
console.log(JSON.stringify(stats, null, 2));
process.exit(stats.skippedPrivacy ? 1 : 0);
