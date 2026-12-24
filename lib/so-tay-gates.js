/**
 * Sổ tay chú giải lúc CHẠY (backlog bước 8, docs/backlog/08-so-tay-chu-giai.md — bước 2 + 3).
 *
 * Hai việc, đều tất định (không AI):
 *  1. `soTayBlock(h4)` — bản tiêu hoá của chú giải nhóm cho gói vòng 2 (thay đoạn chú giải thô bị cắt
 *     300–450 ký tự): phạm vi, điều kiện vào, loại trừ CÓ NHÓM ĐÍCH, câu hỏi phân biệt, điều kiện dòng 8 số.
 *     Mọi mục giữ `nguon` để AI dẫn được điều khoản.
 *  2. `soTayGates()` — kết cục C "yêu cầu giải trình" của luồng 4 kết cục: máy NGHI, không kết luận.
 *     Máy chủ chỉ nhận ra chắc chắn mã/nhóm nêu đích danh, ngưỡng số có đơn vị, cụm từ trong câu luật —
 *     nghĩa còn lại là việc của AI, nhưng phải trả lời bằng câu trích hồ sơ.
 *       SO_TAY_LOAI_TRU — sổ tay nhóm đã chọn loại trừ đích danh một nhóm khác và TÊN HÀNG (danh từ đầu) chứa
 *                         tên hàng của mệnh đề loại trừ. Chế độ chặt hơn (opts.loaiTruRequire 'pool+phrase'): nhóm
 *                         đích còn phải đang có mặt trong hồ sơ vụ việc (giả thuyết, mã đối lập, tiền lệ, made-in-china).
 *       SO_TAY_NGUONG   — điều kiện vào nhóm có ngưỡng số (khối lượng, điện áp, dung tích) mà hồ sơ ghi
 *                         số trái ngưỡng.
 *       SO_TAY_BO_PHAN  — hồ sơ nói hàng là bộ phận mà dòng chọn là máy hoàn chỉnh, trong nhóm có quy tắc
 *                         bộ phận và có dòng bộ phận riêng.
 *                         Chiều ngược (hoàn chỉnh + dòng bộ phận) chỉ khi sổ tay khai
 *                         `boPhan.thachThucKhiHoanChinh.requireAny` và mô tả khớp cụm (OZV-1320: AR/FRL → 8481.90).
 *       SO_TAY_DONG8    — chọn dòng "Loại khác" trong khi tên một dòng cụ thể cùng phân nhóm có trong mô tả.
 *     Ngưỡng bật của từng cổng đã đo bằng chạy khô trên tập giữ riêng (scripts/so-tay-dry-run.mjs): cổng nào bật
 *     oan > 10 % trên mã ĐÚNG thì không nối. Số đo 09/10 (152 nhóm): loại trừ 3,2 % · ngưỡng 0,2 % · bộ phận 0,8 % · dòng 8 số 0,9 %.
 *
 * Bật trong động cơ hai vòng: HS_SO_TAY=gates (chỉ cổng) | full (cổng + gói sổ tay). Mặc định tắt.
 * Không gắn nhãn GIR ở đây (CLAUDE.md rule 6) — đây là tín hiệu dẫn chú giải, không phải trích GIR.
 */
const { dataReadPath } = require('./data-paths');
const khoTep = require('./kho-tep');
const { taxData } = require('./data');
const { syllables, STOPWORDS } = require('./vi-tokens');
const { removeDiacritics } = require('./search-utils');
const { vatLieuDaKhai, vayTheoVatLieu } = require('./ho-so/phan-biet-vat-lieu.js');

const nz = (s) => String(s || '').replace(/\D/g, '');
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const dotted = (h4) => `${h4.slice(0, 2)}.${h4.slice(2)}`;

const cache = new Map();
/** Sổ tay đã kiểm nguồn của một nhóm 4 số, hoặc null nếu nhóm chưa có sổ tay. */
function loadSoTay(h4) {
  const k = nz(h4).slice(0, 4);
  if (k.length !== 4) return null;
  const p = dataReadPath(`so-tay/${k}.json`);
  if (!cache.has(p)) {
    let v = null;
    try { v = JSON.parse(khoTep.docTep(`so-tay/${k}.json`, p)); } catch { v = null; }
    cache.set(p, v && v.nhom === k ? v : null);
  }
  return cache.get(p);
}

const rgCache = new Map();
/** Đọc hồ sơ ranh giới đã DUYET của phân nhóm 6 số (`data/ho-so/ranh-gioi/<pn6>.json`), hoặc null nếu chưa có / chưa duyệt. */
function loadRanhGioiDuyet(s6) {
  const k = nz(s6).slice(0, 6);
  if (k.length !== 6) return null;
  const h4 = k.slice(0, 4);
  const stPath = dataReadPath(`so-tay/${h4}.json`);
  const rgPath = dataReadPath(`ho-so/ranh-gioi/${k}.json`);
  const { isolated, WRITE_DIR } = require('./data-paths');
  if (isolated && stPath.startsWith(WRITE_DIR) && !rgPath.startsWith(WRITE_DIR)) return null;
  if (!rgCache.has(rgPath)) {
    let v = null;
    try { v = JSON.parse(khoTep.docTep(`ho-so/ranh-gioi/${k}.json`, rgPath)); } catch { v = null; }
    rgCache.set(rgPath, v && v.pn6 === k && v.trangThai === 'DUYET' ? v : null);
  }
  return rgCache.get(rgPath);
}

/** Hợp nhất danh sách dòng 8 số của phân nhóm `s6`: ưu tiên `dieuKienSo` từ ranh giới DUYET (#1180 3b), khử bản ghi trùng mã. */
function dong8HieuLuc(s, s6) {
  const rg = loadRanhGioiDuyet(s6);
  const rgByHs = new Map((rg?.dong8 || []).map((d) => [nz(d.hs), d]));
  const byHs = new Map();
  for (const raw of s?.dong8 || []) {
    const h = nz(raw.hs);
    if (h.length !== 8 || h.slice(0, 6) !== s6) continue;
    const prev = byHs.get(h);
    if (!prev || (!(prev.dieuKienSo?.length) && raw.dieuKienSo?.length)) byHs.set(h, { ...raw, hs: h });
  }
  for (const [h, r] of rgByHs.entries()) {
    if (h.length !== 8 || h.slice(0, 6) !== s6) continue;
    const cur = byHs.get(h) || { hs: h, loaiKhac: /^lo[aạ]i kh[aá]c\b/i.test(String(taxData[h]?.vn || '').replace(/^[-\s–]+/, '').trim()) };
    byHs.set(h, {
      ...cur,
      ...(Array.isArray(r.dieuKienSo) ? { dieuKienSo: r.dieuKienSo } : {}),
      ...(r.phanConLai !== undefined ? { phanConLai: r.phanConLai } : {}),
      ...(r.nguon ? { nguon: r.nguon } : {}),
      ...(r.trich ? { trich: r.trich } : {}),
    });
  }
  return { rg, dongCungPn6: [...byHs.values()] };
}

let wco6 = null;
function wcoText6(code6) {
  if (!wco6) {
    wco6 = new Map();
    try {
      for (const line of khoTep.docTep('wco-hs-international.csv', dataReadPath('wco-hs-international.csv'), { toanCuc: true }).split('\n').slice(1)) {
        const m = line.match(/^[^,]*,(\d{6}),("(?:[^"]|"")*"|[^,]*),(\d+),6\s*$/);
        if (m) wco6.set(m[1], m[2].replace(/^"|"$/g, '').replace(/""/g, '"'));
      }
    } catch { /* thiếu tệp → không đọc được tên phân nhóm WCO */ }
  }
  return wco6.get(code6) || '';
}

// ───────────────────────── khớp cụm từ ─────────────────────────
// Khớp theo DANH TỪ ĐẦU (tên hàng trước mọi định ngữ), không theo mọi mảnh của câu: chạy khô 09/10 cho thấy khớp
// mảnh định ngữ làm cổng bật oan — "Dây cáp điện có đầu nối" (8544.42) khớp loại trừ "đầu nối dùng cho sợi quang
// → 85.36"; "Có lưới bảo vệ" (tên dòng 8414.59.41) là định ngữ, không phải tên hàng.
// Âm tiết không tự nói được mặt hàng: cụm chỉ gồm các âm tiết này ("thiết bị khác", "các loại máy") không tính.
const GENERIC = new Set(['máy', 'thiết', 'bị', 'dụng', 'cụ', 'bộ', 'phận', 'phụ', 'kiện', 'tùng', 'linh', 'sản', 'phẩm',
  'hàng', 'hoá', 'hóa', 'đồ', 'vật', 'cái', 'chiếc', 'tấm', 'loại', 'dạng', 'kiểu', 'thứ', 'nhóm', 'chương', 'phân',
  'khác', 'mới', 'cũ', 'thông', 'thường', 'chủ', 'yếu', 'riêng', 'chung']);
// Từ mở đầu định ngữ: tên hàng dừng ở đây ("Phích cắm | đi kèm dây dẫn", "Máy ép rau quả | dùng trong công nghiệp").
const QUALIFIER = new Set(['có', 'đã', 'chưa', 'với', 'kèm', 'gắn', 'lắp', 'dùng', 'của', 'bằng', 'trừ', 'không', 'thuộc',
  'kể', 'được', 'cho', 'để', 'trong', 'từ', 'theo', 'như', 'nhưng', 'mà', 'ở', 'trên', 'dưới', 'làm', 'gồm', 'chứa',
  'loại', 'dạng', 'kiểu', 'hoạt', 'vận', 'chạy', 'sử', 'thiết', 'đi', 'là', 'nếu', 'khi', 'thường', 'chỉ', 'đặc']);
const LEAD = new Set(['các', 'những', 'mọi', 'hoặc', 'và', 'hay', 'cả']);

function cutAtQualifier(syl) {
  let s = syl.filter((w) => !/^\d/.test(w));
  while (s.length && LEAD.has(s[0])) s = s.slice(1);
  const i = s.findIndex((w, k) => k > 0 && QUALIFIER.has(w));
  return { head: i < 0 ? s : s.slice(0, i), cut: i >= 0 || (s.length > 0 && QUALIFIER.has(s[0])) };
}
const meaningfulHead = (p) => p.length >= 2 && p.some((w) => !GENERIC.has(w) && !STOPWORDS.has(w) && w.length >= 2);

/** Tên hàng (danh từ đầu) của một câu điều kiện, tách các phương án song song: "Quạt gió, quạt thông gió hoặc chụp hút có gắn quạt" → [quạt gió] [quạt thông gió] [chụp hút]. */
function headPhrases(text) {
  const out = [];
  const pieces = String(text || '').replace(/\([^)]*\)/g, ' ').split(/[,;:[\]“”"]|\s[-–—]\s/);
  for (const piece of pieces) {
    const syl = syllables(piece);
    while (syl.length && syl[0] === 'loại') syl.shift(); // #1180(3a): bỏ "loại" đứng đầu tên dòng khỏi định ngữ
    if (!syl.length) continue;
    if (QUALIFIER.has(syl[0]) || (syl[0] === 'thích' && syl[1] === 'hợp')) break; // mảnh mở đầu bằng định ngữ ("đã hoặc chưa gắn…") → hết phần tên hàng
    const { head, cut } = cutAtQualifier(syl);
    for (const alt of head.join(' ').split(/\s(?:hoặc|và|hay)\s/)) {
      const p = alt.split(' ').filter(Boolean).slice(0, 4);
      if (meaningfulHead(p)) out.push(p);
    }
    if (cut) break;
  }
  return out;
}

/** Danh từ đầu của tên/mô tả hàng (≤ 10 âm tiết): "Kính mắt thời trang bằng nhựa, kích thước…" → kính mắt thời trang. */
function productHead(text) {
  const first = String(text || '').replace(/\([^)]*\)/g, ' ').split(/[,;:.\n]/)[0];
  return cutAtQualifier(syllables(first)).head.slice(0, 10);
}

function containsSeq(hay, seq) {
  outer: for (let i = 0; i + seq.length <= hay.length; i++) {
    for (let j = 0; j < seq.length; j++) if (hay[i + j] !== seq[j]) continue outer;
    return true;
  }
  return false;
}

/** Tên hàng nào của `cond` nằm liền mạch trong danh từ đầu `head` (mảng âm tiết hoặc chuỗi)? Trả cụm khớp hoặc null. */
function phraseHit(cond, head) {
  const hay = Array.isArray(head) ? head : productHead(head);
  for (const p of headPhrases(cond)) if (containsSeq(hay, p)) return p.join(' ');
  return null;
}

const ownHeadCache = new Map();
/** Tập cụm danh từ đầu (`p.join(' ')`) từ tên các nút thuộc nhóm `h4` trong cây HS và tên các dòng 8 số thuộc `h4` trong `taxData` (OZV-1473). */
function ownHeadPhrases(h4) {
  const k = nz(h4).slice(0, 4);
  if (k.length !== 4) return new Set();
  if (!ownHeadCache.has(k)) {
    const out = new Set();
    try {
      const T = require('./hs-tree.js');
      for (const n of T.tree().nodes.values()) {
        if (String(n?.id || '').startsWith(k) && n.tenVi) {
          for (const p of headPhrases(n.tenVi)) out.add(p.join(' '));
        }
      }
    } catch { /* thiếu cây → lùi về taxData */ }
    for (const [hs, row] of Object.entries(taxData)) {
      if (hs.startsWith(k) && row?.vn) {
        for (const p of headPhrases(row.vn)) out.add(p.join(' '));
      }
    }
    ownHeadCache.set(k, out);
  }
  return ownHeadCache.get(k);
}

/** Các âm tiết định ngữ nằm SAU cụm `hit` trong mệnh đề loại trừ `cond` (bỏ nội dung trong ngoặc đơn và các từ nối/chung) — OZV-1473. */
function qualifierTokens(cond, hit) {
  const syl = syllables(String(cond || '').replace(/\([^)]*\)/g, ' '));
  const hp = syllables(hit);
  if (!hp.length || !syl.length) return [];
  let idx = -1;
  for (let i = 0; i + hp.length <= syl.length; i++) {
    if (hp.every((w, j) => syl[i + j] === w)) { idx = i + hp.length; break; }
  }
  if (idx < 0) return [];
  return syl.slice(idx).filter((w) => w.length >= 2 && !/^\d/.test(w) && !QUALIFIER.has(w) && !LEAD.has(w) && !GENERIC.has(w) && !STOPWORDS.has(w) && !hp.includes(w));
}

// ───────────────────────── gói cho vòng 2 ─────────────────────────
function giuLoaiTruSoTay() {
  const v = String(process.env.HS_SO_TAY_GIU_LOAI_TRU || 'off').trim().toLowerCase();
  return v === '1' || v === 'on' || v === 'true';
}

const cleanInline = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function packInline(prefix, items, limit, sep = ' · ') {
  if (!items.length || limit <= prefix.length) return null;
  let cur = '';
  for (const item of items) {
    const next = cur ? `${cur}${sep}${item}` : item;
    if (prefix.length + next.length > limit) break;
    cur = next;
  }
  return cur ? `${prefix}${cur}` : null;
}

function packLoaiTru(rawLt, limit) {
  if (!rawLt?.length || limit <= 0) return null;
  const items = rawLt.map((x) => {
    const targets = String(x.sangNhom || '').split('|').map((c) => c.trim()).filter(Boolean).map((c) => (c.length === 4 ? dotted(c) : c));
    return { text: `${cleanInline(x.dieuKien)} → ${targets.join('/')}`, targets, nguon: x.nguon };
  });
  const prefix = '  LOẠI TRỪ (sang nhóm khác): ';
  const nguons = [...new Set(items.map((x) => x.nguon).filter(Boolean))];
  const nguonTag = nguons.length ? ` [${nguons.join(', ')}]` : '';
  const fullLine = `${prefix}${items.map((x) => x.text).join('; ')}${nguonTag}`;
  if (fullLine.length <= limit) return fullLine;

  const chosen = [];
  for (let i = 0; i < items.length; i += 1) {
    const rem = items.slice(i + 1);
    const remTargets = [...new Set(rem.flatMap((x) => x.targets))];
    const suffix = rem.length
      ? `; … và ${rem.length} mục loại trừ khác → ${remTargets.join('/')}${nguonTag}`
      : nguonTag;
    const candidate = `${prefix}${[...chosen, items[i].text].join('; ')}${suffix}`;
    if (candidate.length <= limit) chosen.push(items[i].text);
    else break;
  }
  if (chosen.length > 0) {
    const rem = items.slice(chosen.length);
    const remTargets = [...new Set(rem.flatMap((x) => x.targets))];
    return `${prefix}${chosen.join('; ')}; … và ${rem.length} mục loại trừ khác → ${remTargets.join('/')}${nguonTag}`;
  }
  const allTargets = [...new Set(items.flatMap((x) => x.targets))];
  const sumFull = `${prefix}… và ${items.length} mục loại trừ khác → ${allTargets.join('/')}${nguonTag}`;
  if (sumFull.length <= limit) return sumFull;
  const sumNoNguon = `${prefix}… và ${items.length} mục loại trừ khác → ${allTargets.join('/')}`;
  if (sumNoNguon.length <= limit) return sumNoNguon;
  const sumCompact = `${prefix}… ${items.length} mục → ${allTargets.join('/')}`;
  if (sumCompact.length <= limit) return sumCompact;
  if (limit > prefix.length + 2) return `${sumCompact.slice(0, limit - 1).trimEnd()}…`;
  return null;
}

const CHU_BOC_CAU_HOI = new Set(['hàng', 'hoá', 'hóa', 'có', 'phải', 'là', 'hay', 'được', 'thuộc', 'chuyển', 'sang']);
/**
 * Sổ tay bỏ các mục đã in nguyên văn ở chú giải và cây biểu của nhóm (#3355). Chỉ bỏ khi chứng minh được: nguồn là chính chú giải nhóm, câu trích có nguyên văn,
 * mọi nhóm đích có trong câu trích, và mục không có chữ nào ngoài nguyên văn. Ngưỡng đã số hoá, đích có căn cứ riêng thì giữ. Điều kiện dòng 8 số chỉ bỏ khi
 * trùng hẳn tên dòng đó, hoặc chuỗi tên cha rồi con, ở `cay` (dongBieuNhom).
 */
function boMucDaIn(s, nguyenVan, cay = []) {
  const { quoteInSource, squash, mentions } = require('./so-tay.js');
  const [nen, co, coKhongDau] = [squash(nguyenVan), new Set(syllables(nguyenVan)), new Set(syllables(removeDiacritics(nguyenVan)))];
  const daIn = (x) => x.nguon === `nhom${s.nhom}.nhom` && typeof x.value !== 'number' && !x.canCuLoaiTru && !x.nguonKhong && quoteInSource(x.trich, nen)
    && [x.sangNhom, x.neuCo, x.neuKhong].join('|').split('|').every((c) => !c || c === s.nhom || mentions(x.trich, c))
    && syllables([x.text, x.dieuKien, x.hoi, x.tomTat, ...(x.ngoaiTru || [])].join(' ')).every((w) => co.has(w) || CHU_BOC_CAU_HOI.has(w))
    && syllables(String(x.fact || '').replace(/_/g, ' ')).every((w) => coKhongDau.has(w));
  const cha = []; const ten = new Set();
  for (const r of cay) { cha.splice(r.gach, cha.length, r.chu); if (r.ma) cha.forEach((_, i) => ten.add(`${r.ma} ${squash(cha.slice(i).join(' '))}`)); }
  return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, k === 'dong8' && v ? v.filter((d) => !ten.has(`${nz(d.hs)} ${squash(d.dieuKien)}`)) : !['phamVi', 'dieuKienVao', 'loaiTru', 'phanBiet', 'boPhan'].includes(k) ? v : Array.isArray(v) ? v.filter((x) => !daIn(x)) : v && !daIn(v) ? v : null]));
}

/**
 * Khối sổ tay của một nhóm cho gói vòng 2 (thay chú giải thô bị cắt). `lines`: dòng 8 số đang đưa cho AI —
 * điều kiện dòng 8 số chỉ in cho các dòng này để gói không phình. Trả null nếu nhóm chưa có sổ tay.
 */
function soTayBlock(h4, { lines = null, maxChars = 1800, nguyenVan = '', cay = null } = {}) {
  const goc = loadSoTay(h4);
  if (!goc) return null;
  const s = cay ? boMucDaIn(goc, nguyenVan, cay) : goc;
  const want = lines ? new Set(lines.map(nz)) : null;
  if (!giuLoaiTruSoTay()) {
    // Thứ tự ưu tiên khi chạm trần ký tự: phạm vi → điều kiện vào → loại trừ → điều kiện dòng 8 số → câu hỏi phân biệt
    // → bộ phận. Cắt theo DÒNG, không cắt giữa câu (câu luật cụt dễ bị đọc ngược nghĩa).
    const parts = [];
    if (s.phamVi?.text) parts.push(`  Phạm vi: ${clip(s.phamVi.text, 220)} [${s.phamVi.nguon}]`);
    const dk = (s.dieuKienVao || []).slice(0, 5).map((d) => `${d.fact} ${d.op} ${d.value}${d.donVi ? ` ${d.donVi}` : ''}${d.ngoaiTru?.length ? ` (trừ: ${clip(d.ngoaiTru.join('; '), 80)})` : ''} [${d.nguon}]`);
    if (dk.length) parts.push(`  Điều kiện vào nhóm: ${dk.join(' · ')}`);
    const lt = (s.loaiTru || []).map((x) => `${clip(x.dieuKien, 55)} → ${String(x.sangNhom).split('|').map((c) => (c.length === 4 ? dotted(c) : c)).join('/')}`);
    if (lt.length) parts.push(`  LOẠI TRỪ (sang nhóm khác): ${lt.join('; ')} [${[...new Set((s.loaiTru || []).map((x) => x.nguon))].join(', ')}]`);
    const d8 = (s.dong8 || []).filter((d) => !want || want.has(nz(d.hs))).slice(0, 12).map((d) => `    ${nz(d.hs)}: ${clip(d.dieuKien, 90)}${d.loaiKhac ? ' (dòng Loại khác)' : ''}`);
    if (d8.length) parts.push(`  Điều kiện dòng 8 số:\n${d8.join('\n')}`);
    const pb = (s.phanBiet || []).slice(0, 4).map((x) => `${clip(x.hoi, 110)} có→${x.neuCo} / không→${x.neuKhong}`);
    if (pb.length) parts.push(`  Câu hỏi phân biệt: ${pb.join(' · ')}`);
    if (s.boPhan?.tomTat) parts.push(`  Bộ phận: ${clip(s.boPhan.tomTat, 160)} [${s.boPhan.nguon}]`);
    const out = [`  SỔ TAY nhóm ${s.nhom} (${s.phienBan || 'HS2022'}; mỗi ý kèm [nguồn]):`];
    let len = out[0].length;
    for (const p of parts) {
      if (len + p.length + 1 > maxChars) continue; // bỏ cả mục, giữ mục ưu tiên sau nếu còn vừa
      out.push(p); len += p.length + 1;
    }
    return out.join('\n');
  }
  // HS_SO_TAY_GIU_LOAI_TRU bật (#3233 G5): luôn giữ trần maxChars, theo thứ tự Phạm vi → Điều kiện vào nhóm → LOẠI TRỪ
  // (ghép trọn từng mục không cắt giữa câu, phần dư gom thành 1 dòng tóm tắt đích); cấp ngân sách cho Bộ phận &
  // Câu hỏi phân biệt trước Điều kiện dòng 8 số để không làm rơi hai mục ngắn này, xuất đúng thứ tự chuẩn.
  const out = [`  SỔ TAY nhóm ${s.nhom} (${s.phienBan || 'HS2022'}; mỗi ý kèm [nguồn]):`];
  let len = out[0].length;
  if (s.phamVi?.text) {
    const pvLine = `  Phạm vi: ${clip(s.phamVi.text, 220)} [${s.phamVi.nguon}]`;
    if (len + pvLine.length + 1 <= maxChars) { out.push(pvLine); len += pvLine.length + 1; }
  }
  const dk = (s.dieuKienVao || []).slice(0, 5).map((d) => `${d.fact} ${d.op} ${d.value}${d.donVi ? ` ${d.donVi}` : ''}${d.ngoaiTru?.length ? ` (trừ: ${clip(d.ngoaiTru.join('; '), 80)})` : ''} [${d.nguon}]`);
  const dkLine = packInline('  Điều kiện vào nhóm: ', dk, maxChars - len - 1);
  if (dkLine) { out.push(dkLine); len += dkLine.length + 1; }
  // Giữ chỗ cho dòng Bộ phận TRƯỚC khi ghép LOẠI TRỪ: danh sách loại trừ dài lấp kín trần, nên trước đây quy tắc bộ phận
  // (Chú giải 2 Phần XVI, Chú giải 2 Chương 90...) rơi mất. Loại trừ tự rút gọn mà vẫn nêu đủ nhóm đích; nếu giữ chỗ làm
  // loại trừ không còn mục nguyên văn nào thì trả chỗ lại cho loại trừ.
  const bpCand = s.boPhan?.tomTat ? `  Bộ phận: ${clip(s.boPhan.tomTat, 160)} [${s.boPhan.nguon}]` : null;
  const ltGiuCho = bpCand ? packLoaiTru(s.loaiTru, maxChars - len - 1 - bpCand.length - 1) : null;
  const ltLine = ltGiuCho && !ltGiuCho.startsWith('  LOẠI TRỪ (sang nhóm khác): …')
    ? ltGiuCho
    : packLoaiTru(s.loaiTru, maxChars - len - 1);
  if (ltLine) { out.push(ltLine); len += ltLine.length + 1; }

  let rem = maxChars - len;
  let bpLine = null;
  if (bpCand && bpCand.length + 1 <= rem) { bpLine = bpCand; rem -= bpCand.length + 1; }
  const pb = (s.phanBiet || []).slice(0, 4).map((x) => `${clip(x.hoi, 110)} có→${x.neuCo} / không→${x.neuKhong}`);
  const pbLine = packInline('  Câu hỏi phân biệt: ', pb, rem - 1);
  if (pbLine) rem -= pbLine.length + 1;

  const d8 = (s.dong8 || []).filter((d) => !want || want.has(nz(d.hs))).slice(0, 12).map((d) => `    ${nz(d.hs)}: ${clip(d.dieuKien, 90)}${d.loaiKhac ? ' (dòng Loại khác)' : ''}`);
  if (d8.length) {
    const hdr = '  Điều kiện dòng 8 số:';
    if (hdr.length + 1 + d8[0].length + 1 <= rem) {
      out.push(hdr); rem -= hdr.length + 1;
      for (const line of d8) {
        if (line.length + 1 > rem) break;
        out.push(line); rem -= line.length + 1;
      }
    }
  }
  if (pbLine) out.push(pbLine);
  if (bpLine) out.push(bpLine);
  return out.join('\n');
}

// ───────────────────────── cổng ─────────────────────────
const UNIT_RULES = [
  // fact (tên trong sổ tay) → đơn vị cần có trong hồ sơ. Chỉ các đại lượng đọc được chắc từ trang bán/tem nhãn.
  { fact: /khoi_luong|trong_luong/, unit: 'kg', re: /(?:khối lượng|trọng lượng|nặng|净重|重量|毛重|weight)[^\d\n]{0,15}(\d+(?:[.,]\d+)?)\s*(?:kg|公斤|千克)/gi },
  { fact: /dien_ap/, unit: 'V', re: /(\d+(?:[.,]\d+)?)\s*(?:v|vôn|volt|伏)(?![a-zà-ỹ])/gi },
  { fact: /dung_tich/, unit: 'lít', re: /(\d+(?:[.,]\d+)?)\s*(?:lít|lit|l|升)(?![a-zà-ỹ])/gi },
];
const cmp = (a, op, b) => (op === '<=' ? a <= b : op === '<' ? a < b : op === '>=' ? a >= b : op === '>' ? a > b : true);

function numbersFor(rule, text) {
  const out = [];
  for (const m of String(text || '').matchAll(rule.re)) {
    const v = Number(String(m[1]).replace(',', '.'));
    if (Number.isFinite(v)) out.push(v);
  }
  return out;
}

// Dòng bộ phận: tên dòng VN mở đầu bằng "Bộ phận/Phụ tùng", hoặc phân nhóm WCO "…; parts …" / "Parts …".
// "… and parts thereof" (7323.93 đồ gia dụng VÀ bộ phận) KHÔNG phải dòng bộ phận — chạy khô 09/10 bắt lỗi này.
const isPartsLine = (hs) => /^[-\s–]*(bộ phận|phụ tùng)/i.test(String(taxData[hs]?.vn || '')) || /(^|;\s*)parts?\b/i.test(wcoText6(hs.slice(0, 6)));

// Chạy khô 09/10/2026 (763 tờ khai giữ riêng, 651 có sổ tay cho nhóm đúng — data/so-tay/bao-cao/chay-kho.json): cổng loại
// trừ bật oan trên mã ĐÚNG: theo pool 16,9 % (không đạt), theo tên hàng 3,2 %, cả hai 0,8 %. Mặc định theo tên hàng: pool
// của động cơ thật (giả thuyết AI + tiền lệ + made-in-china) khác pool chạy khô, tín hiệu tên hàng thì không đổi.
const DEFAULT_OPTS = { loaiTruRequire: 'phrase', dong8: true };

/**
 * Chế độ sổ tay lúc chạy — MỘT bộ đọc công tắc cho động cơ hai vòng (lib/engine-loop.js) và các cổng cảnh báo có đọc
 * sổ tay (lib/subheading-check.js, lib/residual-guard.js), để tắt khẩn cấp một chỗ là tắt hết: HS_SO_TAY=gates | full
 * (full/1/true/on); trống hay giá trị khác → 'off'. Đọc lúc gọi (không lúc nạp) để đổi được giữa các lượt đo/test.
 */
function soTayMode() {
  const v = String(process.env.HS_SO_TAY || '').trim().toLowerCase();
  if (['full', '1', 'true', 'on'].includes(v)) return 'full';
  return v === 'gates' ? 'gates' : 'off';
}

/**
 * Cổng sổ tay cho mã đã chọn. Không chặn — trả `challenges[]` để động cơ hỏi lại AI một lượt (kết cục C).
 * @param {object} p
 * @param {string} p.hs           mã đang chọn (6 hoặc 8 số)
 * @param {string} p.productText  mô tả hàng (gốc + tên Việt) để đọc số có đơn vị
 * @param {string} [p.productName] tên hàng tiếng Việt (danh từ đầu dùng để khớp tên trong câu luật); thiếu → lấy từ productText
 * @param {string} [p.form]       dạng hàng vòng 1 đọc ra: 'hoàn chỉnh' | 'bộ phận' | …
 * @param {Array<{h4:string, from:string}>} [p.pool]  nhóm khác đang có mặt trong hồ sơ vụ việc
 * @param {object} [opts]  { loaiTruRequire: 'pool' | 'phrase' | 'pool+phrase' | 'pool|phrase', dong8: bool }
 */
function soTayGates({ hs, productText = '', productName = '', form = '', pool = [] } = {}, opts = {}) {
  const o = { ...DEFAULT_OPTS, ...opts };
  const code = nz(hs);
  const h4 = code.slice(0, 4);
  const s = code.length >= 4 ? loadSoTay(h4) : null;
  if (!s) return { checked: false, challenges: [] };
  const text = productHead(productName || productText);
  const poolBy = new Map();
  for (const p of pool) { const k = nz(p.h4).slice(0, 4); if (k.length === 4 && k !== h4) poolBy.set(k, [...(poolBy.get(k) || []), p.from]); }
  const challenges = [];

  // 1. Loại trừ đích danh.
  let prodTokens = null;
  for (const it of s.loaiTru || []) {
    const targets = [...new Set(String(it.sangNhom).split(/[|,;\s]+/).map((c) => nz(c).slice(0, 4)).filter((c) => c.length === 4 && c !== h4))];
    if (!targets.length) continue;
    const inPool = targets.filter((t) => poolBy.has(t));
    let hit = phraseHit(it.dieuKien, text);
    if (hit && ownHeadPhrases(h4).has(hit)) {
      const qTokens = qualifierTokens(it.dieuKien, hit);
      if (qTokens.length > 0) {
        prodTokens ||= new Set(syllables(`${productName || ''} ${productText || ''}`));
        if (!qTokens.some((w) => prodTokens.has(w))) hit = null;
      }
    }
    const need = o.loaiTruRequire;
    const fire = need === 'pool' ? inPool.length > 0 : need === 'phrase' ? !!hit : need === 'pool|phrase' ? (inPool.length > 0 || !!hit) : (inPool.length > 0 && !!hit);
    if (!fire) continue;
    const to = (inPool.length ? inPool : targets).map(dotted).join(' / ');
    challenges.push({
      gate: 'SO_TAY_LOAI_TRU', h4, target: inPool[0] || targets[0], matched: hit, poolFrom: inPool.flatMap((t) => poolBy.get(t)),
      reasonVi: `Chú giải nhóm ${dotted(h4)} LOẠI TRỪ "${clip(it.dieuKien, 120)}" sang nhóm ${to}${hit ? ` — tên hàng có cụm "${hit}"` : ''}${inPool.length ? `; nhóm ${to} cũng đang có trong hồ sơ vụ việc (${[...new Set(inPool.flatMap((t) => poolBy.get(t)))].join(', ')})` : ''}.`,
      questionVi: `Hàng có thuộc diện "${clip(it.dieuKien, 120)}" không? Nếu có → nhóm ${to}; nếu không → nêu đặc điểm (trích nguyên văn hồ sơ) cho thấy hàng KHÔNG thuộc diện loại trừ này.`,
      legal: [{ nguon: it.nguon, trich: it.trich }],
    });
  }

  // 2. Ngưỡng số của điều kiện vào nhóm.
  for (const d of s.dieuKienVao || []) {
    if (typeof d.value !== 'number' || !['<=', '<', '>=', '>'].includes(d.op)) continue;
    const rule = UNIT_RULES.find((r) => r.fact.test(String(d.fact || '')));
    if (!rule) continue;
    const nums = numbersFor(rule, productText);
    if (!nums.length || nums.some((v) => cmp(v, d.op, d.value))) continue; // mọi số đọc được đều trái ngưỡng mới bật
    if ((d.ngoaiTru || []).some((x) => phraseHit(x, text))) continue; // hàng thuộc ngoại lệ "khối lượng bất kỳ"
    challenges.push({
      gate: 'SO_TAY_NGUONG', h4, target: null,
      reasonVi: `Điều kiện vào nhóm ${dotted(h4)}: ${d.fact} ${d.op} ${d.value} ${d.donVi || rule.unit}, hồ sơ ghi ${nums.join(', ')} ${rule.unit}${d.ngoaiTru?.length ? ` (ngoại lệ không giới hạn: ${clip(d.ngoaiTru.join('; '), 120)})` : ''}.`,
      questionVi: `Hồ sơ ghi ${nums.join(', ')} ${rule.unit} — trái ngưỡng ${d.op} ${d.value} của nhóm ${dotted(h4)}. Hàng có thuộc ngoại lệ không? Nếu không → chọn nhóm khác.`,
      legal: [{ nguon: d.nguon, trich: d.trich }],
    });
  }

  // 2b. Ngưỡng số phân nhóm 6 số giữa phân nhóm có tên đứng trước và phân nhóm "<tên> … khác" (khuôn g6@1, vd 8501.10 ≤ 37,5 W ↔ 8501.3x/.40/.5x).
  if (code.length >= 6 && s.kiemTra?.tieuChi6?.khuon === 'g6@1' && Array.isArray(s.tieuChi6) && s.tieuChi6.length) {
    const s6 = code.slice(0, 6);
    const fullTxt = String(`${productName || ''} ${productText || ''}`).normalize('NFC').trim();
    const byPn6 = new Map();
    for (const it of s.tieuChi6) {
      const p6 = nz(it?.hs6);
      if (p6.length !== 6) continue;
      if (!byPn6.has(p6)) byPn6.set(p6, []);
      byPn6.get(p6).push(it);
    }
    const mucS6 = byPn6.get(s6) || [];
    const ttOf = (arr) => arr.map((x) => x.thuTu).find(Number.isInteger) ?? 1e9;
    const ttS6 = ttOf(mucS6);
    if (mucS6.length && ttS6 < 1e9) {
      const coUuTienSau = [...byPn6.values()].some((arr) => ttOf(arr) > ttS6 && arr.some((x) => Boolean(x?.uuTien)));
      const dongChon = code.length === 8 ? (s.dong8 || []).find((d) => nz(d.hs) === code) : null;
      if (!coUuTienSau) {
        for (const [ear6, mucEar] of byPn6.entries()) {
          const ttEar = ttOf(mucEar);
          if (ear6 === s6 || ttEar >= ttS6) continue;
          if (mucEar.some((x) => x.phanConLai === true || x.chuaSoHoa !== undefined || x.chieu === 'PHAI_KHONG' || x.dieuKienTru)) continue;
          const dkTenEar = mucEar.filter((x) => x.fact === 'tenLoai' && x.op === 'TEN_LOAI');
          const dkSoEar = mucEar.filter((x) => typeof x.value === 'number' && ['<=', '<', '>=', '>'].includes(x.op) && khoaCuaFact(x.fact));
          if (dkTenEar.length !== 1 || !dkSoEar.length || dkTenEar.length + dkSoEar.length !== mucEar.length) continue;
          const tenEarDs = [dkTenEar[0].value].flat().map((v) => String(v || '').trim()).filter(Boolean);
          if (tenEarDs.length !== 1) continue;
          const tenA = tenEarDs[0];
          const reVeKhac = new RegExp(`(?<![\\p{L}])${tenA.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}(?:\\s+[^;,.()]+)?\\s+khác(?![\\p{L}])`, 'iu');
          const mucKhacS6 = mucS6.find((x) => /^tieuDe\./.test(String(x.nguon || '')) && reVeKhac.test(String(x.trich || '')));
          if (!mucKhacS6) continue;
          const soDoc = [];
          const moiSoThoa = dkSoEar.every((c) => {
            const r = DK().danhGiaTuChu(c, fullTxt, ear6);
            if (!r.tatDinh || r.trangThai !== 'THOA') return false;
            const gt = giaTriCua(c.fact, fullTxt);
            const khoaCu = khoaCuaFact(c.fact);
            const q = ((khoaCu ? LOAI_GIA_TRI[khoaCu]?.quyDoi : undefined) || {})[String(c.donVi).toLowerCase()];
            if (gt.length && Number.isFinite(q) && !gt.every((v) => cmp(v, c.op, c.value * q))) return false;
            if (gt.length && Number.isFinite(q)) soDoc.push(`${Number((gt[0] / q).toFixed(3))} ${c.donVi}`);
            else if (r.giaTriDocDuoc !== undefined) soDoc.push(`${r.giaTriDocDuoc} ${c.donVi}`);
            return true;
          });
          if (!moiSoThoa) continue;
          const khopTenA = phraseHit(tenA, text)
            || (DK().khopCumTrongChu(fullTxt, tenA, { laTenLoai: true })?.trangThai === 'KHANG_DINH' ? tenA.toLowerCase() : null);
          if (!khopTenA) continue;
          const tenS6Ds = mucS6.filter((x) => x.fact === 'tenLoai' && x.op === 'TEN_LOAI' && x.chieu !== 'PHAI_KHONG')
            .flatMap((x) => [x.value].flat()).map((v) => String(v || '').trim()).filter(Boolean);
          const tenNgoai = tenS6Ds.filter((v) => v.toLowerCase() !== tenA.toLowerCase());
          const khopTenNgoai = tenNgoai.some((y) => Boolean(phraseHit(y, text))
            || DK().khopCumTrongChu(fullTxt, y, { laTenLoai: true })?.trangThai === 'KHANG_DINH'
            || (dongChon?.dieuKienSo || []).some((d) => d.fact === 'tenLoai' && [d.value].flat().some((dv) => String(dv || '').trim().toLowerCase() === y.toLowerCase())));
          if (khopTenNgoai) continue;
          const pnChonFmt = `${s6.slice(0, 4)}.${s6.slice(4)}`;
          const pnEarFmt = `${ear6.slice(0, 4)}.${ear6.slice(4)}`;
          const dk0 = dkSoEar[0];
          const docMoTa = soDoc[0] || `${dk0.op} ${dk0.value} ${dk0.donVi}`;
          challenges.push({
            gate: 'SO_TAY_NGUONG',
            h4,
            target: ear6,
            matched: khopTenA,
            reasonVi: `Phân nhóm ${pnChonFmt} chỉ gồm "${tenA.toLowerCase()} … khác" sau phân nhóm ${pnEarFmt} ("${clip(dk0.trich, 100)}"), nhưng hồ sơ là "${khopTenA}" có thông số ${docMoTa} thoả ngưỡng ${dk0.op} ${dk0.value} ${dk0.donVi} của phân nhóm ${pnEarFmt}.`,
            questionVi: `Hàng là ${tenA.toLowerCase()} có thông số ${docMoTa} (${dk0.op} ${dk0.value} ${dk0.donVi}) phải xét phân nhóm ${pnEarFmt} (${ear6}), không xếp vào ${pnChonFmt}? (Có → xét ${ear6}; Không → nêu căn cứ vượt ngưỡng ${dk0.value} ${dk0.donVi} hoặc thuộc vế khác.)`,
            legal: [{ nguon: dk0.nguon, trich: dk0.trich }, { nguon: mucKhacS6.nguon, trich: mucKhacS6.trich }],
          });
          break;
        }
      }
    }
  }

  // 3. Hồ sơ nói BỘ PHẬN mà dòng chọn là hàng hoàn chỉnh, trong nhóm có dòng bộ phận riêng.
  //    Chiều ngược mặc định TẮT (bánh xe đẩy, chân bàn… vừa hoàn chỉnh vừa là bộ phận). Opt-in qua
  //    boPhan.thachThucKhiHoanChinh.requireAny — khớp trên toàn mô tả (kể cả model AR2000), OZV-1320.
  if (s.boPhan && code.length >= 6) {
    const lines = Object.keys(taxData).filter((k) => k.startsWith(h4) && /^\d{8}$/.test(k));
    const partLines = lines.filter(isPartsLine);
    const chosenIsPart = isPartsLine(code.length === 8 ? code : (lines.find((k) => k.startsWith(code)) || code));
    const f = String(form || '').toLowerCase();
    if (partLines.length && partLines.length < lines.length) {
      if (f === 'bộ phận' && !chosenIsPart) {
        challenges.push({
          gate: 'SO_TAY_BO_PHAN', h4, target: partLines[0],
          reasonVi: `Hồ sơ cho thấy hàng là BỘ PHẬN nhưng dòng chọn ${code} là hàng hoàn chỉnh; nhóm ${dotted(h4)} có dòng bộ phận riêng (${partLines.slice(0, 3).join(', ')}).`,
          questionVi: `Hàng là bộ phận rời hay máy/hàng hoàn chỉnh? Nếu là bộ phận → xét dòng ${partLines.slice(0, 3).join(', ')} (hoặc nhóm riêng của bộ phận đó theo quy tắc bộ phận).`,
          legal: [{ nguon: s.boPhan.nguon, trich: s.boPhan.trich }],
        });
      }
      const th = s.boPhan.thachThucKhiHoanChinh;
      const requireAny = Array.isArray(th?.requireAny) ? th.requireAny : [];
      if (chosenIsPart && f !== 'bộ phận' && requireAny.length) {
        const folded = ` ${String(`${productName || ''} ${productText || ''}`)
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd').replace(/Đ/g, 'D')
          .toLowerCase().replace(/\s+/g, ' ').trim()} `;
        let hit = null;
        for (const raw of requireAny) {
          const p = String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd').replace(/Đ/g, 'D')
            .toLowerCase().replace(/\s+/g, ' ').trim();
          if (p && folded.includes(p)) { hit = String(raw).trim(); break; }
        }
        if (hit) {
          const goiY = nz(th.sangHsGoiY);
          const target = (goiY.length === 8 && goiY.startsWith(h4) && !isPartsLine(goiY))
            ? goiY
            : (lines.find((k) => !isPartsLine(k)) || h4);
          challenges.push({
            gate: 'SO_TAY_BO_PHAN', h4, target, matched: hit,
            reasonVi: `Hồ sơ là hàng hoàn chỉnh (khớp "${clip(hit, 60)}") nhưng chọn phân nhóm/dòng bộ phận ${code} trong nhóm ${dotted(h4)}. Xét thiết bị van/điều áp hoàn chỉnh (vd ${target}), không xếp phụ tùng 8481.90 khi tên hàng là model hoàn chỉnh.`,
            questionVi: `Hàng là thiết bị hoàn chỉnh hay bộ phận rời? Nếu hoàn chỉnh → xét ${target}; nếu đúng là phụ tùng/vỏ/thân van rời thì giữ ${code} và nêu bằng chứng.`,
            legal: [{ nguon: th.nguon || s.boPhan.nguon, trich: th.trich || s.boPhan.trich }],
          });
        }
      }
    }
  }

  // 4. Dòng "Loại khác" trong khi tên một dòng cụ thể cùng phân nhóm 6 số có trong mô tả.
  if (o.dong8 && code.length === 8) {
    const s6 = code.slice(0, 6);
    const { rg, dongCungPn6 } = dong8HieuLuc(s, s6);
    const mine = dongCungPn6.find((d) => nz(d.hs) === code);
    if (mine?.loaiKhac) {
      const mucTK = DK().layMucTenKhac(code);
      for (const d of dongCungPn6) {
        const c = nz(d.hs);
        if (c === code || d.loaiKhac || c.slice(0, 6) !== s6) continue;
        const name = String(taxData[c]?.vn || '').replace(/^[-\s–]+/, '');
        const hasDk = Array.isArray(d.dieuKienSo) && d.dieuKienSo.length > 0;
        const dg = hasDk ? danhGiaDong(d, productName || productText) : null;
        if (dg && dg.trangThai === 'TRAI') continue; // #1180(3b): điều kiện số/loại trừ của dòng anh em đã TRÁI → không cảnh báo oan
        let hit = phraseHit(name, text);
        if (hit && DK().khopCumTrongChu(String(productName || productText || '').normalize('NFC'), hit, { laTenLoai: true })?.trangThai === 'PHU_DINH') continue;
        if (!hit && rg && dg?.trangThai === 'THOA' && mucTK.some((m) => nz(m.ma || m.hs) === c && m.loai !== 'TRAI_NGHIA' && m.nhan !== 'THAM_KHAO' && m.nguon?.nhan !== 'THAM_KHAO')) {
          hit = dg.chiTiet.find((x) => x.bangChung)?.bangChung || clip(name, 80);
        }
        if (!hit) continue;
        challenges.push({
          gate: 'SO_TAY_DONG8', h4, target: c, sibling: c, matched: hit,
          reasonVi: `Chọn dòng "Loại khác" ${code} nhưng mô tả có "${hit}" — đúng tên dòng cụ thể ${c} "${clip(name, 80)}".`,
          questionVi: `Hàng có phải "${clip(name, 80)}" (dòng ${c}) không? Dòng "Loại khác" chỉ dùng khi hàng không thoả dòng cụ thể nào.`,
          legal: [{ nguon: d.nguon, trich: d.trich }],
        });
        break;
      }
    }
  }
  return { checked: true, challenges };
}

// ───────────────────────── CHỐT DÒNG 8 SỐ (kết cục D, #195) ─────────────────────────
// Máy ĐỊNH ĐOẠT đuôi 8 số trong CÙNG phân nhóm 6 bằng điều kiện số đã qua máy kiểm trích dẫn
// (data/so-tay/<nhóm>.json → dong8[].dieuKienSo). Chỉ đổi ĐUÔI, không đụng nhóm/phân nhóm.
//   đúng 1 dòng thỏa mọi điều kiện      → CHOT (đổi đuôi, kèm trích dẫn)
//   mọi dòng có điều kiện đều TRÁI      → LOAI_KHAC (phép phủ định hoàn chỉnh — chỉ khi có dòng LK cùng PN6)
//   có dòng chưa biết (thiếu số hồ sơ)  → THIEU_SO_LIEU + missingFacts (động cơ hỏi, không đoán)
//   ≥2 dòng cùng thỏa                   → TRANH_CAP (cờ chuyên viên)
//   phân nhóm chưa có điều kiện số      → KHONG_THE_CHOT (điểm mù — độ đo ở chạy khô)
// Đọc số từ hồ sơ: mỗi loại đại lượng đòi TỪ NGỮ CẢNH BÁO (đường kính/khối lượng…) gần số — tránh
// "10 x 20 cm" (kích thước bao) lọt thành đường kính. DN25 = đường kính danh nghĩa 25 mm.
const LOAI_GIA_TRI = {
  duong_kinh: { ctx: /đường kính|thông kính|kính (?:trong|thùng)|bore|dia\.?\s*\d|dn\s*\d|直径|口径|内径|外径|通径|⌀\s*\d|φ\s*\d/gi, he: 'dai', quyDoi: { mm: 0.1, cm: 1, m: 100, inch: 2.54 } },
  chieu_rong: { ctx: /chiều rộng|bề rộng|khổ\s*\d|width|宽|幅宽/gi, he: 'dai', quyDoi: { mm: 0.1, cm: 1, m: 100, inch: 2.54 } },
  chieu_dai: { ctx: /chiều dài|dài\s*[:\d]|length|长度|管长/gi, he: 'dai', quyDoi: { mm: 0.1, cm: 1, m: 100, inch: 2.54 } },
  chieu_cao: { ctx: /chiều cao|cao\s*[:\d]|height|高/gi, he: 'dai', quyDoi: { mm: 0.1, cm: 1, m: 100, inch: 2.54 } },
  be_day: { ctx: /chiều\s+dày|độ dày|bề dày|thick|壁厚|厚度/gi, he: 'dai', quyDoi: { mm: 0.1, cm: 1, m: 100, inch: 2.54 } },
  khoi_luong: { ctx: /khối lượng|trọng lượng|nặng\s*[:\d]|净重|重量|毛重|weight/gi, he: 'nang', quyDoi: { g: 0.001, kg: 1, tấn: 1000 } },
  cong_suat: { ctx: /công suất|sức mạnh|power|功率/gi, he: 'congSuat', quyDoi: { w: 1, kw: 1000, kva: 1000, kvar: 1000, hp: 745.7 } },
  dien_ap: { ctx: /điện áp|vôn|volt|电压/gi, he: 'dienAp', quyDoi: { v: 1, mv: 0.001, kv: 1000 } },
  dong_dien: { ctx: /dòng điện|dòng định mức|current|电流/gi, he: 'dongDien', quyDoi: { a: 1, ma: 0.001 } },
  dung_tich: { ctx: /dung tích|thể tích|capacity|容量/gi, he: 'theTich', quyDoi: { cm3: 1, cc: 1, ml: 1, lít: 1000, l: 1000, m3: 1e6 } },
  ham_luong: { ctx: /hàm lượng|nồng độ|chứa\s*\d|content|含量/gi, he: 'phanTram', quyDoi: { '%': 1 } },
  ap_suat: { ctx: /áp suất|pressure|压力/gi, he: 'apSuat', quyDoi: { bar: 1, kpa: 0.01, mpa: 10 } },
};
// Đơn vị theo hệ (chiều dài/khối lượng/công suất…) — dùng để loại số có đơn vị lệch hệ khỏi phép so
const HE_CUA_DON_VI = (() => {
  const m = new Map();
  for (const loai of Object.values(LOAI_GIA_TRI)) for (const [u] of Object.entries(loai.quyDoi)) if (!m.has(u)) m.set(u, loai.he);
  return m;
})();
const SO_DON_VI_RE = /(\d+(?:[.,]\d+)?)\s*(mm|cm|km|m|inch|g|kg|tấn|w|kw|kva|kvar|hp|mv|v|kv|ma|a|cm3|cm³|cc|ml|lít|lit|l|m3|m³|%|bar|kpa|mpa)\b/gi;

// Vật liệu phân biệt (op LA, #195 vòng 3): canonical → mẫu nhận diện Việt + Hán. Dùng cho cả bóc (kiểm trích)
// và chấm điểm lúc chạy (đọc vật liệu từ mô tả hàng).
// Ranh giới chữ UNICODE (#434): `\b` của JS — kể cả khi có cờ u — chỉ biết chữ ASCII, nên `\bsứ\b` khớp "trang sức"
// (giữa "ứ" và "c" bị coi là ranh giới) mà không bao giờ khớp "Bát sứ". Chặn bằng lookaround trên CHỮ (\p{L}, \p{M} — chữ
// số thì được: "Inox304") đúng ở chỗ một âm tiết Việt có thể nằm TRONG âm tiết khác: "sứ" ⊂ sức/sứa/sứt (chặn sau), "gỗ" ⊂
// ngỗng/ngỗ (chặn chữ n trước); và quanh từ Anh ngắn (pvc, abs, wood, metal, glass — "Slabs" không phải ABS; "uPVC",
// "CPVC" vẫn là nhựa). Âm tiết Việt khác không nằm trong âm tiết nào khác nên giữ khớp chuỗi con: mô tả viết dính vẫn đọc
// được ("CL vảidệt", "cao sulưu hoá" — gặp thật trong data/oz-gold-final.jsonl). Gốc tiếng Anh dài (plastic, rubber,
// silicone, paper, ceramic, textile, fabric) giữ như cũ ("ceramics"). Chữ Hán không có khoảng trắng nên khớp chuỗi con, chỉ
// chặn 仿 (giả) đứng trước và 纹/色 (vân/màu) sau 木 — như bên chữ Việt. "sắt" là kim loại (trước đây thiếu: "Dao CNC …
// bằng sắt" chỉ được nhận kim loại nhờ chữ "gia công kim loại" — phôi — mà luật động từ gia công bên dưới đã bỏ).
// CHƯA thêm "hợp kim": sổ tay 8481.40.10 còn ghi "đường kính trong từ 2,5 cm trở xuống" là ">= 2,5" — có "hợp kim" thì
// "Van … hợp kim đồng, đường kính trong 14mm" bị chốt sang 8481.40.90. Chờ mô hình vật liệu đồng rồi sửa cả hai.
const W = (alts) => `(?<![\\p{L}\\p{M}])(?:${alts})(?![\\p{L}\\p{M}])`;
// Mỗi mẫu là MỘT nhóm: nơi khác ghép tiền tố vào `.source` (scripts/so-tay-extract-conditions.mjs) vẫn áp cho mọi phương án.
const matRe = (src) => new RegExp(`(?:${src})`, 'iu');
const MATERIALS = [
  ['plastic', matRe(`nhựa|${W('u?pvc|cpvc|abs')}|plastic|塑料|聚(?:氯乙烯|丙烯|乙烯|酯)|树脂`)],
  ['cao su', matRe('cao su|rubber|silicone|橡胶|硅胶')],
  ['giấy', matRe('giấy|paper|纸(?!箱|巾)')],
  ['gỗ', matRe(`(?<!n)gỗ|${W('wood')}|(?<!仿)木(?![兰纹色])`)],
  ['kim loại', matRe(`kim loại|thép|nhôm|inox|đồng thau|sắt|${W('metal')}|(?<!仿)(?:金属|不锈钢|钢|铝|铜|铁)`)],
  ['thủy tinh', matRe(`thủy tinh|thuỷ tinh|${W('glass')}|(?<!仿)玻璃`)],
  ['gốm sứ', matRe('gốm|sứ(?![\\p{L}\\p{M}])|ceramic|(?<!仿)(?:陶瓷|瓷(?!砖))')],
  ['vải dệt', matRe('vải|dệt|textile|fabric|布|织物')],
  // #OZV-581 (OZV-540 PA-3): "vật liệu cách điện tổng hợp" — chú giải nhóm 8546 liệt kê là một trong các
  // vật liệu làm được vật cách điện (cùng hàng với bazan nóng chảy · cao su cứng · plastic ⇒ tiêu đề
  // 854690 "Loại khác", KHÔNG phải 854610 thuỷ tinh / 854620 gốm sứ).
  // Đọc được ở đâu cũng KHÔNG tự chốt: chỉ dùng khi nhóm khai vế trong `data/ho-so/phan-biet-vat-lieu/
  // <nhom>.json` (opt-in theo nhóm) — xem `lib/ho-so/phan-biet-vat-lieu.js` và hook ở `chotDong8`.
  // Mẫu đọc: "vật liệu tổng hợp" / "vật liệu cách điện tổng hợp" (chữ chú giải), "vật liệu composite" +
  // "composite(s)" (tiếng Anh trong tờ khai), "复合绝缘子 / 复合材料" (Trung Quốc).
  // Ranh giới chữ theo `W()`: "composites" (số nhiều) khớp, "compositeness" không; các bẫy "vân/màu/giả",
  // "máy … đúc/ép" và cụm không phải vật liệu do bộ chặn CHUNG (KHONG_PHAI_VAT_LIEU · BE_NGOAI_TRUOC ·
  // GIA_CONG_TRUOC) áp cho mọi vật liệu — không rộp thêm luật riêng cho vật liệu này.
  ['vật liệu tổng hợp', matRe(`vật\\s+liệu(?:\\s+cách\\s+điện)?\\s+tổng\\s+hợp|vật\\s+liệu\\s+composite|${W('composites?')}|复合绝缘子|复合材料`)],
];
/** Mẫu THÔ của một vật liệu — để kiểm câu trích luật ("Bằng plastic…") có nêu vật liệu (lib/so-tay.js). */
const chatLieuRegex = (name) => MATERIALS.find(([n]) => n === name)?.[1] || null;
const MATERIALS_G = MATERIALS.map(([n, re]) => [n, new RegExp(re.source, `${re.flags}g`)]);

// Chữ tên vật liệu mà KHÔNG nói hàng LÀM BẰNG vật liệu đó (#434). Chỉ áp khi đọc MÔ TẢ HÀNG (chatLieuTrong) — câu trích
// luật vẫn kiểm bằng mẫu thô. Một vật liệu được tính khi còn ÍT NHẤT MỘT lần nhắc không rơi vào các trường hợp dưới.
//  · Cụm cố định: "vải thiều" / "vải sấy" / "quả vải" (trái cây); "giấy phép / giấy tờ / giấy chứng nhận / giấy bảo
//    hành / giấy đăng ký…" (chứng từ — "đã có giấy phép NK"). KHÔNG gồm "giấy báo": trong mô tả hàng đó là giấy in báo /
//    báo cũ (vật liệu thật); nghĩa "thông báo" gần như không gặp, mà bỏ nhầm thì mất một vật liệu đúng.
const KHONG_PHAI_VAT_LIEU = new RegExp(W('tiền\\s+giấy|vải\\s+(?:thiều|sấy)|(?:quả|trái)\\s+vải|giấy\\s+(?:phép|tờ|chứng\\s+(?:nhận|từ)|bảo\\s+hành|mời|đăng\\s+k[ýí]|xác\\s+nhận|kiểm\\s+định|(?:ủy|uỷ)\\s+quyền|giới\\s+thiệu)'), 'giu');
//  · Bề ngoài đứng NGAY TRƯỚC tên vật liệu: "vân gỗ", "giả gỗ", "màu nhôm", "giả sứ", "mạ nhôm", "phủ nhựa", "tráng nhôm"
//    → màu / vân / lớp phủ, không phải chất liệu chính ("Khay nhựa vân gỗ" vẫn là nhựa). Không gồm "bọc"/"lót": vỏ bọc
//    cách điện của cáp và lớp lót vải của tấm cao su chính là điều kiện dòng 8 số (8544.42.94, 4008.11.10). "giả" đứng sau
//    tên món ĐỒ GIẢ ("tóc giả dệt kim", "hoa giả nhựa", "da giả nhựa", "răng giả sứ") thì vật liệu sau nó là vật liệu thật.
const BE_NGOAI_TRUOC = new RegExp(`(?<![\\p{L}\\p{M}])(?:màu|vân|(?<!(?:hoa|tóc|da|mi|móng|răng|cây|cỏ|lá|quả|trái|râu|lông)\\s)giả|mạ|ánh|tông|sơn|phủ|tráng|nhũ|(?:hoạ|họa)\\s+tiết|in\\s+hình|kiểu)\\s+$`, 'iu');
//  · Động từ gia công đứng ngay trước tên vật liệu, mà trước động từ là tên MÁY / DỤNG CỤ (cho xen 1 từ: "Máy laser cắt
//    thép") hoặc "dùng / để": "Máy cắt thép", "Máy hàn inox", "Máy đúc nhôm", "Đá cắt inox", "dùng để cắt thép" → vật
//    liệu là PHÔI được gia công, không phải chất liệu hàng. Không có tên máy thì GIỮ: "Vỏ đúc nhôm", "Que hàn inox", "Ván
//    ép gỗ" là vật liệu của chính hàng; "Van thép đúc" — "đúc" đứng SAU. Không gồm "mũi": "Mũi khoan thép gió" (HSS).
const GIA_CONG_TRUOC = new RegExp(`(?<![\\p{L}\\p{M}])(?:máy|thiết\\s+bị|dụng\\s+cụ|lưỡi|đá|đĩa|khuôn|dùng|để)(?:\\s+\\p{L}+)?\\s+(?:cắt|hàn|uốn|khoan|mài|dập|đột|gia\\s+công|xử\\s+l[ýí]|đánh\\s+bóng|ép|cán|tiện|phay|đúc)\\s+$`, 'iu');

/** Các vật liệu CỦA HÀNG nhận diện được trong một đoạn mô tả (canonical, có thể nhiều). */
function chatLieuTrong(text) {
  const t = String(text || '').normalize('NFC').replace(KHONG_PHAI_VAT_LIEU, (m) => ' '.repeat(m.length));
  const out = [];
  for (const [name, re] of MATERIALS_G) {
    for (const m of t.matchAll(re)) {
      const truoc = t.slice(Math.max(0, m.index - 40), m.index);
      if (BE_NGOAI_TRUOC.test(truoc) || GIA_CONG_TRUOC.test(truoc)) continue;
      out.push(name);
      break;
    }
  }
  return out;
}

/** Chữ báo "hàng LÀM BẰNG vật liệu nào" — dùng để chọn vật liệu quyết định khi mô tả nêu nhiều vật liệu (#OZV-558). */
const MARKER_VAT_LIEU = /(?<![\p{L}\p{M}])(?:làm bằng|bằng|chất liệu|vật liệu|material|made of)(?![\p{L}\p{M}])/giu;

/** Các vật liệu đọc được trong mô tả, kèm VỊ TRÍ (đầu/cuối) — cùng bộ chặn của `chatLieuTrong`. */
function chatLieuTrongViTri(text) {
  const t = String(text || '').normalize('NFC').replace(KHONG_PHAI_VAT_LIEU, (m) => ' '.repeat(m.length));
  const out = [];
  for (const [name, re] of MATERIALS_G) {
    let dau = -1; let cuoi = -1;
    for (const m of t.matchAll(re)) {
      const truoc = t.slice(Math.max(0, m.index - 40), m.index);
      if (BE_NGOAI_TRUOC.test(truoc) || GIA_CONG_TRUOC.test(truoc)) continue;
      if (dau < 0) dau = m.index;
      cuoi = m.index;
    }
    if (dau >= 0) out.push({ ten: name, viTriDau: dau, viTriCuoi: cuoi });
  }
  return out;
}

/**
 * Vật liệu QUYẾT ĐỊNH trong mô tả khi mô tả nêu NHIỀU vật liệu (#OZV-558): ưu tiên vật liệu đứng ngay sau
 * chữ "bằng/chất liệu/vật liệu" (chữ báo hàng làm bằng vật liệu nào — vd "Sứ đứng cách điện BẰNG NHỰA
 * epoxid": chữ "sứ" ở đầu là TÊN HÀNG, vật liệu là nhựa); không có chữ báo thì lấy vật liệu nêu SAU CÙNG.
 * Chỉ xét vật liệu trong `tenChapNhan` (vật liệu mà nhóm HS này khai phân biệt).
 */
function chonVatLieuQuyetDinh(text, tenChapNhan) {
  const ds = chatLieuTrongViTri(text).filter((d) => tenChapNhan.has(d.ten));
  if (!ds.length) return null;
  if (ds.length === 1) return ds[0];
  const t = String(text || '').normalize('NFC');
  const markers = [...t.matchAll(MARKER_VAT_LIEU)].map((m) => m.index);
  if (markers.length) {
    const mk = Math.max(...markers);
    const sau = ds.filter((d) => d.viTriDau > mk).sort((a, b) => a.viTriDau - b.viTriDau);
    if (sau.length) return sau[0];
    const truoc = ds.filter((d) => d.viTriCuoi <= mk).sort((a, b) => b.viTriCuoi - a.viTriCuoi);
    if (truoc.length) return truoc[0];
  }
  return ds.sort((a, b) => b.viTriCuoi - a.viTriCuoi)[0];
}

// ── Ký hiệu ren hệ mét ISO: M8, M8x30, M8×1.25, M 10, M12x1.5x40 — số ngay sau "M" là ĐƯỜNG KÍNH DANH NGHĨA (mm) ──
// Với bu lông / vít / đai ốc / guzông / ty ren, đó chính là đường kính ngoài của thân mà biểu thuế chia dòng: 7318.15.10
// "Đường kính ngoài của thân không quá 16 mm"; đai ốc 7318.16.10 "Cho bu lông có đường kính ngoài của thân…" (đai ốc M10
// lắp bu lông M10). Prod 25/10/2026: "Bu lông lục giác … M8x30, kèm đai ốc" → hỏi lại "đường kính" + cảnh báo dòng .90.
// LUẬT NHẬN (đo trên data/oz-gold-final.jsonl 25/10/2026, 31 mô tả có ký hiệu M thuộc phân nhóm chia theo đường kính):
//  1. TÊN HÀNG phải là chi tiết lắp xiết đặt cỡ bằng ký hiệu M (DAU_LAP_XIET_*), lấy theo danh từ đầu như productHead —
//     "kèm / có / dùng cho…" cắt tên hàng nên "Van bướm DN100 kèm bu lông M16" KHÔNG phải bu lông. Chữ "ren" hay dạng
//     chặt "M20x1.5" một mình KHÔNG đủ: kho mẫu có "Bánh xe 2 phanh … M12 * 25" (ren trục, 8302), "chân ren M20x1.5" của
//     đồng hồ áp suất, "loại ren: M5x0.8mm", van khí nén "…-M5" — ở đó số ren KHÔNG phải đường kính của hàng, mà 8302 /
//     8481 / 7307 đều có dòng 8 số chia theo đường kính và chotDong8 lấy số nào thoả cũng được (bánh xe 300 mm + ren M12
//     sẽ "thoả" ngưỡng ≤ 250 mm). Mã model / chip / máy ảnh ("Apple M2", "M3 Pro", "Leica M10", "D-M9BV", "M14GC") rơi
//     ở luật này và ở mẫu ký hiệu (không dính chữ/số hai bên, không nằm trong mã nối gạch).
//  2. Chỉ là bộ đọc DỰ PHÒNG: mô tả đã ghi đường kính bằng chữ / DN / ⌀ thì giữ số đó, không cộng số M (gặp thật: "Đai ốc
//     xoáy … M16x1.5, … đường kính: 20mm" khai 7318.16.90) — đọc thêm chỉ được ở chỗ hôm nay máy CHƯA đọc được gì.
//  3. "m" thường phải dính số ("m8x30"; "2 m2", "g/m2", "m3/h" là đơn vị); phần lẻ chỉ ở cỡ < M5 (M1.6, M2.5, M3.5) —
//     "M8.8" là cấp bền, bỏ; cỡ ngoài 1–150 mm bỏ.
const KY_HIEU_REN_M = /(?<![\p{L}\p{N}])(?<![\p{L}\p{N}]-)(?<!\p{L}\s?\/\s?)(M\s?|m)(\d{1,3})(?:[.,](\d))?(?!\d)(?:\s?[x×*X]\s?\d+(?:[.,]\d+)?)*(?:\s?[mM][mM])?(?![\p{L}\p{N}])(?!-[\p{L}\p{N}])/gu;
const DAU_LAP_XIET_VI = new RegExp('^(?:(?:bộ|con|cái|chiếc|các|set|túi|hộp|gói)\\s)?(?:b[uù]\\s?lo?[ôo]ng|đai\\sốc|ê\\s?cu|đinh\\s(?:vít|hàn|tán)'
  + '|ốc(?=\\s?m\\d|\\s(?:vít|lục|tai|chìm|đầu|inox|thép|bắn|ren|hãm|thăng|nở|neo|cấy|khóa|khoá|trí|\\d)|$)' // không phải "ốc hương", "ốc siết cáp"
  + '|vít(?!\\s(?:me|tải)(?![\\p{L}\\p{M}]))|gu\\s?[zd][ôo]ng|t[iy]\\sren|thanh\\sren)(?![\\p{L}\\p{M}])', 'u'); // "vít me", "vít tải" là cơ cấu truyền động
const DAU_LAP_XIET_EN = /^(?:bolts?|screws?|nuts?|studs?|rivets?)$/; // tiếng Anh: danh từ đứng SAU định ngữ ("Hex bolt")
const DINH_NGU_EN = /^(?:for|with|of|and|including|incl|w|in|on|to|plus)$/;
const DAU_LAP_XIET_ZH = /螺栓|螺丝(?![刀批起])|螺钉|螺母|螺柱|铆钉|焊钉|栓钉|牙条/u; // 螺丝刀 = tua vít
const KEM_ZH = /带|配|含|附|送|用于|适用/u;
/** Tên hàng (danh từ đầu) là chi tiết lắp xiết đặt cỡ bằng ký hiệu ren M? Xem luật 1 ở trên. */
function laChiTietLapXiet(text) {
  const head = productHead(text);
  while (head.length && /\d/.test(head[0])) head.shift(); // "M20x80 bu lông", "304 bu lông"
  const s = head.join(' ');
  if (DAU_LAP_XIET_VI.test(s)) return true;
  if (/[À-ỹ]/u.test(s)) return false; // tên hàng tiếng Việt mà không phải chi tiết lắp xiết
  const en = [];
  for (const w of head) { if (DINH_NGU_EN.test(w)) break; en.push(w); }
  if (en.some((w) => DAU_LAP_XIET_EN.test(w)) || /threaded rods?/.test(en.join(' '))) return true;
  const dong1 = String(text || '').split('\n')[0];
  const m = dong1.match(DAU_LAP_XIET_ZH);
  return !!m && !KEM_ZH.test(dong1.slice(0, m.index));
}
/** Đường kính (cm, cùng hệ số mm → cm của LOAI_GIA_TRI) đọc từ ký hiệu ren M khi tên hàng là chi tiết lắp xiết. */
function duongKinhRenM(text) {
  const t = String(text || '');
  if (!laChiTietLapXiet(t)) return [];
  const mm = LOAI_GIA_TRI.duong_kinh.quyDoi.mm;
  const out = new Set();
  for (const m of t.matchAll(KY_HIEU_REN_M)) {
    if (m[1] === 'm' && /\d\s*$/.test(t.slice(Math.max(0, m.index - 4), m.index))) continue; // "2 m2" — đơn vị
    if (m[3] != null && Number(m[2]) >= 5) continue; // "M8.8" — cấp bền
    const d = Number(m[3] != null ? `${m[2]}.${m[3]}` : m[2]);
    if (d >= 1 && d <= 150) out.add(d * mm);
  }
  return [...out];
}

// #OZV-723: hồ sơ ranh-gioi-spec@1 bắt buộc fact ∈ tu-vung@2 (khoá camelCase như `duongKinh`) còn
// LOAI_GIA_TRI dựng theo khoá cũ của sổ tay (`duong_kinh`). Tra NGƯỢC bảng data/tu-vung/anh-xa-cu.json
// (qua hàm đọc của lib/dieu-kien-so.js — không chép bảng thứ hai) để một điều kiện viết bằng khoá MỚI
// vẫn dùng được mẫu/quy đổi của khoá cũ. Dữ liệu cũ (274 chỗ `duong_kinh` trong data/so-tay/) không đổi.
let _khoaCuCuaMoi = null;
function khoaCuCuaMoi() {
  if (!_khoaCuCuaMoi) {
    _khoaCuCuaMoi = new Map();
    let ax = {};
    try { ax = DK().anhXaCu() || {}; } catch { /* thiếu tệp → chỉ dùng khoá cũ */ }
    for (const [cu, moi] of Object.entries(ax)) {
      if (Object.prototype.hasOwnProperty.call(LOAI_GIA_TRI, cu) && !_khoaCuCuaMoi.has(moi)) _khoaCuCuaMoi.set(moi, cu);
    }
    if (!_khoaCuCuaMoi.has("duongKinh")) _khoaCuCuaMoi.set("duongKinh", "duong_kinh");
  }
  return _khoaCuCuaMoi;
}
/** Khoá LOAI_GIA_TRI của một fact: khoá cũ giữ nguyên; khoá mới (tu-vung@2) tra ngược anh-xa-cu về khoá cũ; lạ → null. */
function khoaCuaFact(fact) {
  if (Object.prototype.hasOwnProperty.call(LOAI_GIA_TRI, fact)) return fact;
  return khoaCuCuaMoi().get(fact) || null;
}

/** Mọi số đọc được của một loại đại lượng, đã QUY ĐỔI về đơn vị chuẩn của loại (cm/kg/W/V/A/cm3/%/bar). */
function giaTriCua(fact, text) {
  const khoa = khoaCuaFact(fact); // #OZV-723: `duongKinh` → mẫu của `duong_kinh`
  const loai = khoa ? LOAI_GIA_TRI[khoa] : null;
  if (!loai) return [];
  const t = String(text || '').normalize('NFC');
  const ctxRe = new RegExp(loai.ctx.source, 'gi');
  const out = [];
  for (const m of t.matchAll(SO_DON_VI_RE)) {
    const donVi = m[2].toLowerCase().replace('³', '3').replace(/^lít$/, 'l').replace(/^lit$/, 'l');
    if (HE_CUA_DON_VI.get(donVi) !== loai.he) continue;
    // Cửa sổ 50 ký tự (OZV-920): định ngữ biểu thuế kiểu "Đường kính ngoài của thân không quá 16 mm"
    // dài 36–45 ký tự; cửa sổ 30 cũ bỏ sót. Khi từ khoá cách số > 30 ký tự, phần giữa không được
    // chứa ;/: hay một số+đơn vị khác — tránh "đường kính 10 mm; dài 200 mm" lấy nhầm 200.
    const truoc = t.slice(Math.max(0, m.index - 50), m.index);
    ctxRe.lastIndex = 0;
    let lastCtx = null;
    let cm;
    while ((cm = ctxRe.exec(truoc)) !== null) lastCtx = cm;
    if (!lastCtx) continue;
    const khoangCach = truoc.length - lastCtx.index;
    if (khoangCach > 30) {
      const giua = truoc.slice(lastCtx.index + lastCtx[0].length);
      if (/[;:]/.test(giua)) continue;
      const soGiuaRe = new RegExp(SO_DON_VI_RE.source, 'gi');
      if (soGiuaRe.test(giua)) continue;
    }
    // Ngưỡng pháp lý trong tên dòng ("trên 5 cm", "trên 5 cm nhưng không quá 40 cm") — không phải số đo hàng.
    // Đọc 5 vào op `>` / `<=` làm trượt sang dòng anh em (84811011 → 84811022, 84811022 → 84811021, 84181091 → 84181031). Hàng thật ghi "… 8 cm".
    if (/\btrên\s*$/iu.test(truoc)) continue;
    const so = Number(m[1].replace(',', '.'));
    const hs = loai.quyDoi[donVi];
    if (Number.isFinite(so) && Number.isFinite(hs)) out.push(so * hs);
  }
  if (khoa === 'duong_kinh') {
    // DN25 / DN 25 → đường kính danh nghĩa 25 mm (tem thường không lặp đơn vị sau DN)
    for (const m of t.matchAll(/\bDN\s*(\d{1,3})\b/gi)) { const v = Number(m[1]) * 0.1; if (Number.isFinite(v)) out.push(v); }
    // Ký hiệu ren M8 / M8x30 của bu lông, vít, đai ốc… — DỰ PHÒNG khi chưa đọc được đường kính nào (xem KY_HIEU_REN_M).
    if (!out.length) out.push(...duongKinhRenM(t));
  }
  if ((khoa === 'be_day' || khoa === 'chieu_rong') && !out.length && /(?:[x×*]\s*(?:cuộn|coil)\b|cán\s+(?:nóng|nguội))/iu.test(t)) {
    const mm = loai.quyDoi.mm;
    for (const m of t.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(?:(?:mm|ly)\s*)?[x×*]\s*(\d+(?:[.,]\d+)?)\s*(?:mm|ly)\b/gi)) {
      const v1 = Number(m[1].replace(',', '.'));
      const v2 = Number(m[2].replace(',', '.'));
      if (v1 >= 0.02 && v1 <= 50 && v2 >= 100 && v2 >= v1 * 3 && Number.isFinite(mm)) {
        out.push((khoa === 'be_day' ? v1 : v2) * mm);
      }
    }
  }
  return out;
}

/** Chấm MỘT điều kiện số đơn ({fact,op,value,donVi}) trên mô tả hàng: THOA | TRAI | CHUA_BIET. */
function trangThaiMot(c, productText) {
  const khoa = khoaCuaFact(c.fact); // #OZV-723: điều kiện khoá mới vẫn quy đổi được đơn vị
  const quyDoiDonVi = ((khoa ? LOAI_GIA_TRI[khoa]?.quyDoi : undefined) || {})[String(c.donVi).toLowerCase()];
  if (!Number.isFinite(quyDoiDonVi)) return { ...c, trangThai: 'CHUA_BIET' };
  const vals = giaTriCua(c.fact, productText);
  if (!vals.length) return { ...c, trangThai: 'CHUA_BIET' };
  const thoa = vals.some((v) => cmp(v, c.op, c.value * quyDoiDonVi));
  return { ...c, trangThai: thoa ? 'THOA' : 'TRAI', giaTriDocDuoc: vals };
}

// #573 (L1-3b): điều kiện CÓ KIỂU (fact ∈ tu-vung@1 — op CO/KHONG/TRONG/TEN_LOAI/CONG_DUNG, số/LA trên khoá tu-vung) chấm bằng
// lib/dieu-kien-so.js#danhGiaTuChu (đọc dữ kiện bằng docGiaTri của lib/tu-vung.js). Nạp chậm: tu-vung nạp file này.
let _dk = null;
const DK = () => (_dk ||= require('./dieu-kien-so.js'));
const laDkCoKieu = (c) => Boolean(c) && DK().laDieuKienCoKieu(c); // #577: kể cả HOAC có kiểu (DNF)

/** HS_CHE_DO_GIAM_HOI_THUA gồm tu-tra-loi-dong8/3b hoặc on (#3221 mục 3b): mặc định TẮT. */
function batTuTraLoiDong8() {
  const { coCheDoGiamHoiThua } = require('./compliance-data.js');
  return coCheDoGiamHoiThua('tu-tra-loi-dong8') || coCheDoGiamHoiThua('3b');
}

/** Khoá câu hỏi thống nhất với lib/hop-dong-cau-hoi.js (dòng 8 số → `laDong:<ma>`, nút 7 số → `la_<ma>`). */
const khoaCauDong = (ma) => (/^\d{8}$/.test(String(ma || '')) ? `laDong:${ma}` : `la_${ma}`);

const STOP_CHUNG_NHOM = new Set([
  'của', 'cho', 'và', 'các', 'loại', 'dùng', 'trong', 'bằng', 'để', 'với',
  'hoặc', 'hay', 'khác', 'thiết', 'bị', 'máy', 'kể', 'cả', 'có', 'không',
  'trên', 'dưới', 'từ', 'theo', 'phần', 'nguyên', 'lý', 'tự', 'động', 'hoàn',
  'toàn', 'một', 'bán', 'thủ', 'công', 'tay', 'xách', 'cố', 'định', 'nghiệp',
  'gia', 'đình', 'dụng', 'điện', 'tử', 'kim', 'vật', 'liệu', 'sản', 'phẩm',
  'hàng', 'hoá', 'hóa', 'khả', 'năng', 'nhóm', 'phân', 'được', 'làm', 'tạo',
  'nên', 'chất', 'những', 'mà', 'thể', 'vì', 'này', 'đó', 'như', 'nào',
  'chiều', 'xoay',
]);
const STOP_KHOP_MAY = new Set([
  'của', 'cho', 'và', 'các', 'loại', 'dùng', 'trong', 'bằng', 'để', 'với',
  'hoặc', 'hay', 'khác', 'máy', 'thiết', 'bị',
]);

function tachTuChung(s, stop = STOP_CHUNG_NHOM) {
  return [...new Set(
    String(s || '')
      .normalize('NFC')
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .filter((w) => w.length >= 2 && !stop.has(w)),
  )];
}

/**
 * Đối chiếu CÔNG DỤNG / DÙNG CHO của dòng bộ phận với các nhánh máy anh em cùng nhóm 4 số
 * hoàn toàn tổng quát (không viết mã HS cứng, không bảng từ khoá theo từng mặt hàng):
 *  1) Ánh xạ điều kiện `vals` sang nút/lá máy `M_cond` trong các nhánh máy cùng nhóm (`hs-tree`).
 *  2) Nếu `M_cond` quy về đúng 1 nút/dòng có điều kiện có kiểu (`dieuKienSo`) trong `loadSoTay(h4)`
 *     mà dữ kiện khách trái tất định điều kiện phi-tự-do (vd `loaiDongDien: XOAY_CHIEU` vs "một chiều"),
 *     trả `true` ("Không").
 *  3) Ngược lại, dựng tập từ ĐỘC QUYỀN của từng nhánh máy cấp 1 (từ `hs-tree` + `tieuChi6` nguyên văn
 *     + mục con `(A)/(B)/(C)...` trong `vanBanNhom` nếu được truyền vào). Nếu dữ kiện khách chỉ khớp
 *     duy nhất 1 nhánh máy cấp 1 khác hoàn toàn nhánh chứa `M_cond`, trả `true` ("Không").
 */
function doiChieuNhanhMayCungNhom(vals, giaTriKhach, pn6, vanBanNhom = null) {
  const h4 = nz(pn6).slice(0, 4);
  if (h4.length !== 4 || !Array.isArray(vals) || !vals.length || !giaTriKhach) return false;
  let laPhanNhomBoPhan = false;
  try {
    const boPhan = require('./compliance-data.js').headingFieldsData?.headings?.[h4]?.boPhan;
    if (boPhan && typeof boPhan === 'object') {
      laPhanNhomBoPhan = Object.values(boPhan).some((ds) => String(ds || '').split(' ').some((c) => c.startsWith(pn6)));
    }
  } catch { laPhanNhomBoPhan = false; }
  if (!laPhanNhomBoPhan) return false;
  const T = require('./hs-tree.js');
  const root = T.nodeOf(h4);
  if (!root || !Array.isArray(root.children)) return false;

  const laLoaiKhacTen = (ten) => /^(?:lo[aạ]i|máy\s+và\s+thiết\s+bị|các\s+bộ\s+phận|bộ\s+phận)\s+kh[aá]c\s*$/iu.test(String(ten || '').replace(/^[-–\s]+/, '').trim());
  const laNhanhBoPhan = (id) => {
    const sid = String(id || '');
    if (sid.startsWith(pn6) || pn6.startsWith(sid)) return true;
    const ten = String(T.nodeOf(sid)?.tenVi || '').replace(/^[-–\s]+/, '').trim();
    return /^(?:các\s+)?(?:bộ\s+phận|phụ\s+tùng)\b/iu.test(ten);
  };

  const topBranches = root.children.filter((id) => !laNhanhBoPhan(id));
  if (topBranches.length < 2) return false;

  const branchNodes = new Map();
  const walk = (id, topId, acc, depth = 0) => {
    if (depth > 6) return;
    const n = T.nodeOf(id);
    if (!n) return;
    const ten = String(n.tenVi || '').replace(/^[-–\s]+/, '').trim();
    if (ten && !laLoaiKhacTen(ten)) acc.push({ id: String(id), topId: String(topId), tenVi: ten });
    for (const c of (n.children || [])) walk(c, topId, acc, depth + 1);
  };
  for (const bId of topBranches) {
    const acc = [];
    walk(bId, bId, acc, 0);
    if (acc.length) branchNodes.set(String(bId), acc);
  }
  if (branchNodes.size < 2) return false;

  const allNodes = [...branchNodes.values()].flat();
  const matchedNodes = [];
  for (const v of vals) {
    const vToks = tachTuChung(v, STOP_KHOP_MAY);
    if (!vToks.length) continue;
    for (const node of allNodes) {
      const nNorm = node.tenVi.normalize('NFC').toLowerCase();
      if (vToks.every((tok) => new RegExp(`(?<![\\p{L}\\d])${tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu').test(nNorm))) {
        matchedNodes.push(node);
      }
    }
  }
  if (!matchedNodes.length) return false;

  // 2) Nếu ánh xạ gọn vào đúng 1 nút/dòng máy có điều kiện có kiểu trong sổ tay nhóm h4
  const uniqCondIds = [...new Set(matchedNodes.map((n) => n.id))];
  const st = loadSoTay(h4);
  if (st && uniqCondIds.length === 1) {
    const targetId = uniqCondIds[0];
    const muc = (st.dong8 || []).find((d) => nz(d.hs) === nz(targetId))
      || (st.dieuKienNut || []).find((d) => String(d.id) === targetId);
    if (muc && Array.isArray(muc.dieuKienSo) && muc.dieuKienSo.length) {
      for (const cc of muc.dieuKienSo) {
        if (!cc || DK().laOpChuTuDo(cc.op) || !laDkCoKieu(cc)) continue;
        try {
          const r = DK().danhGiaTuChu(cc, giaTriKhach, targetId);
          if (r?.tatDinh && r.trangThai === 'TRAI') return true;
        } catch { /* bỏ qua nếu không đánh giá được */ }
      }
    }
  }

  // 3) Đối chiếu tập từ độc quyền giữa các nhánh máy cấp 1 (từ hs-tree + tieuChi6 + mục con chú giải nhóm nếu có)
  const branchCorpus = new Map();
  for (const [bId, nodes] of branchNodes.entries()) {
    const parts = nodes.map((n) => n.tenVi);
    if (st && Array.isArray(st.tieuChi6)) {
      for (const tc of st.tieuChi6) {
        const hs6 = String(tc?.hs6 || '');
        if (hs6 && (hs6.startsWith(bId) || bId.startsWith(hs6))) {
          if (tc.trich) parts.push(String(tc.trich));
          for (const kc of (tc.kiemChung || [])) {
            if (kc?.trich) parts.push(String(kc.trich));
          }
        }
      }
    }
    branchCorpus.set(bId, parts);
  }
  if (typeof vanBanNhom === 'string' && vanBanNhom.trim()) {
    const secs = vanBanNhom.split(/\n(?=\([A-Z]{1,2}\)\s+)/g);
    for (const sec of secs) {
      const m = /^\(([A-Z]{1,2})\)\s+([^\n]+)/.exec(sec);
      if (!m) continue;
      const headToks = new Set(tachTuChung(m[2]));
      if (headToks.size < 2) continue;
      const hits = [];
      for (const bId of branchCorpus.keys()) {
        const bToks = tachTuChung(T.nodeOf(bId)?.tenVi || '');
        const shared = bToks.filter((t) => headToks.has(t)).length;
        if (shared >= 2) hits.push({ bId, shared });
      }
      hits.sort((a, b) => b.shared - a.shared);
      if (hits.length === 1 || (hits.length > 1 && hits[0].shared > hits[1].shared)) {
        branchCorpus.get(hits[0].bId).push(sec);
      }
    }
  }

  const tokenBranches = new Map();
  for (const [bId, parts] of branchCorpus.entries()) {
    const toks = new Set(tachTuChung(parts.join(' | ')));
    for (const t of toks) {
      if (!tokenBranches.has(t)) tokenBranches.set(t, new Set());
      tokenBranches.get(t).add(bId);
    }
  }
  const khachToks = tachTuChung(giaTriKhach);
  const khachBranches = new Set();
  for (const t of khachToks) {
    const set = tokenBranches.get(t);
    if (set && set.size === 1) {
      for (const bId of set) khachBranches.add(bId);
    }
  }
  // Bổ sung tổng quát bằng cặp 2 từ nội dung liền kề (không phân biệt thứ tự, vd "hàn điểm" ↔ "điểm hàn"
  // khác "điểm nóng chảy") khi unigram bị trùng giữa >= 2 nhánh — tuyệt đối không viết từ khoá theo mặt hàng.
  if (khachBranches.size === 0) {
    const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const pairBranches = new Map();
    for (const [bId, parts] of branchCorpus.entries()) {
      for (const part of parts) {
        for (const sent of String(part || '').normalize('NFC').toLowerCase().split(/[.;:!?\n|()]+/)) {
          const rawToks = sent.split(/[^\p{L}\d]+/u).filter(Boolean);
          for (let i = 0; i + 1 < rawToks.length; i += 1) {
            if (rawToks[i].length < 2 || rawToks[i + 1].length < 2 || rawToks[i] === rawToks[i + 1]) continue;
            const pk = pairKey(rawToks[i], rawToks[i + 1]);
            if (!pairBranches.has(pk)) pairBranches.set(pk, new Set());
            pairBranches.get(pk).add(bId);
          }
        }
      }
    }
    const khachRaw = String(giaTriKhach || '').normalize('NFC').toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);
    for (let i = 0; i + 1 < khachRaw.length; i += 1) {
      if (khachRaw[i].length < 2 || khachRaw[i + 1].length < 2 || khachRaw[i] === khachRaw[i + 1]) continue;
      const set = pairBranches.get(pairKey(khachRaw[i], khachRaw[i + 1]));
      if (set && set.size === 1) {
        for (const bId of set) khachBranches.add(bId);
      }
    }
  }
  if (khachBranches.size !== 1) return false;
  const bKhach = [...khachBranches][0];
  const condBranches = new Set(matchedNodes.map((n) => n.topId));
  return !condBranches.has(bKhach);
}

/**
 * Chấm một điều kiện dòng/nút dựa CHỈ trên văn bản gốc có căn cứ (`groundedText`), phục vụ HS_CHE_DO_GIAM_HOI_THUA=tu-tra-loi-dong8 (#3221 3b).
 * Cơ chế chung hoàn toàn: không viết mã HS cứng, không bảng từ khoá theo mặt hàng, không dùng `coCumPhanBiet` để phủ định.
 * Trả null nếu không đủ căn cứ tất định (phải giữ CHUA_BIET để hỏi khách).
 */
function chamDieuKienDongCoCanCu(c, groundedText, maHs, opts = {}) {
  const g = String(groundedText || '').slice(0, 8000).normalize('NFC');
  if (!g.trim() || !c || typeof c !== 'object') return null;
  if (c.chieu === 'PHAI_KHONG') return null;
  const pn6 = nz(maHs).slice(0, 6);
  const gLow = g.toLowerCase();
  const TV = require('./tu-vung.js');
  const T = require('./hs-tree.js');

  let tRieng = g;
  let anc = nz(maHs).slice(0, 6);
  for (let i = 0; anc && i < 8; i += 1) {
    const ten = String(T.nodeOf(anc)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
    if (ten.length >= 12 && tRieng.includes(ten)) tRieng = tRieng.split(ten).join(' ');
    anc = T.chaTang(anc);
  }

  if (c.op === 'CONG_DUNG' && (c.fact === 'dungCho' || c.fact === 'congDung')) {
    const vals = (Array.isArray(c.value) ? c.value : [c.value]).map((v) => String(v || '').trim()).filter(Boolean);
    const maTham = vals.flatMap((v) => DK().maThamChieu(v));
    let dc = null;
    try { dc = TV.docGiaTri(c.fact, tRieng); } catch { dc = null; }
    if (dc?.trangThai === 'DA_CO' && dc.giaTri && dc.bangChung && gLow.includes(String(dc.bangChung).toLowerCase())) {
      const rRieng = DK().danhGiaTuChu(c, tRieng, maHs);
      const rGoc = DK().danhGiaTuChu(c, g, maHs);
      if (rRieng.trangThai === 'THOA' && rGoc.trangThai === 'THOA') {
        const bc = String(rGoc.bangChung || dc.bangChung).trim();
        if (bc && gLow.includes(bc.toLowerCase())) {
          return { trangThai: 'THOA', tatDinh: true, tuTraLoi: 'Có', bangChung: bc };
        }
      }
      if (rRieng.trangThai === 'TRAI' && rGoc.trangThai === 'TRAI') {
        if (maTham.length > 0) {
          let maKhach = [];
          try { maKhach = DK().maThamChieu(dc.giaTri); } catch { maKhach = []; }
          if (!maKhach.length) return null;
          const giaoNhau = maKhach.some((mk) => maTham.some((mt) => mk.startsWith(mt) || mt.startsWith(mk)));
          if (giaoNhau) return null;
          return { trangThai: 'TRAI', tatDinh: true, tuTraLoi: 'Không', bangChung: dc.bangChung };
        }
        if (doiChieuNhanhMayCungNhom(vals, dc.giaTri, pn6, opts.vanBanNhom || null)) {
          return { trangThai: 'TRAI', tatDinh: true, tuTraLoi: 'Không', bangChung: dc.bangChung };
        }
      }
    }
    return null;
  }

  if (c.op === 'TEN_LOAI' && c.fact === 'tenLoai') {
    const rRieng = DK().danhGiaTuChu(c, tRieng, maHs);
    const rGoc = DK().danhGiaTuChu(c, g, maHs);
    if (rRieng.trangThai === 'THOA' && rGoc.trangThai === 'THOA') {
      const bc = String(rGoc.bangChung || '').trim();
      if (bc && gLow.includes(bc.toLowerCase())) {
        const sibs = (T.conTang(pn6) || []).filter((id) => nz(id) !== nz(maHs));
        const trungAnhEm = sibs.some((id) => String(T.nodeOf(id)?.tenVi || '').toLowerCase().includes(bc.toLowerCase()));
        if (!trungAnhEm) {
          return { trangThai: 'THOA', tatDinh: true, tuTraLoi: 'Có', bangChung: bc };
        }
      }
    }
    return null;
  }

  return null;
}

/** Chấm mọi điều kiện số (dieuKienSo) của MỘT dòng 8 số trên mô tả hàng: THOA (mọi điều kiện thoả) | TRAI | CHUA_BIET. */
function danhGiaDong(d, productText, opts = {}) {
  const chiTiet = [];
  const groundedTuTraLoi = (batTuTraLoiDong8() && typeof opts?.groundedText === 'string' && opts.groundedText.trim())
    ? opts.groundedText
    : null;
  const coTenLoaiPhanBiet = Boolean(opts?.coTenLoaiPhanBiet) || (d.dieuKienSo || []).some((c) => c && (c.op === 'TEN_LOAI' || (c.op === 'CONG_DUNG' && (!c.tuNut || !(d.dieuKienSo || []).some((x) => x && x.op === 'HOAC')))) && laDkCoKieu(c) && DK().danhGiaTuChu(c, productText, d.hs).tatDinh && DK().danhGiaTuChu(c, productText, d.hs).trangThai === 'THOA');
  for (const c of d.dieuKienSo) {
    if (laDkCoKieu(c)) {
      let r = DK().danhGiaTuChu(c, productText, d.hs, { coTenLoaiPhanBiet });
      if (
        (c.fact === 'laBoPhan')
        || (!r.tatDinh && c.chieu === 'PHAI_KHONG' && (c.op === 'TEN_LOAI' || c.op === 'CONG_DUNG'))
      ) {
        const T = require('./hs-tree.js');
        let tRieng = String(productText || '');
        const goc = c.tuNut || d.hs;
        let anc = c.fact === 'laBoPhan' ? T.chaTang(goc) : nz(d.hs).slice(0, 6);
        for (let i = 0; anc && i < 8; i += 1) {
          const ten = String(T.nodeOf(anc)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
          if (ten.length >= 12 && tRieng.includes(ten)) tRieng = tRieng.split(ten).join(' ');
          anc = T.chaTang(anc);
        }
        if (tRieng !== String(productText || '')) {
          r = DK().danhGiaTuChu(c, tRieng, d.hs, { coTenLoaiPhanBiet });
        }
      }
      // So chữ tự do (TEN_LOAI, CONG_DUNG) không tất định → chotDong8 (căn cứ DETERMINISTIC) coi là CHUA_BIET, giữ kết quả so chữ ở soChu.
      let tt = r.tatDinh ? r.trangThai : 'CHUA_BIET';
      let giaTriDoc = r.giaTriDocDuoc !== undefined ? dsDoc(r.giaTriDocDuoc) : undefined;
      let tuTraLoiInfo = null;
      if (tt === 'CHUA_BIET' && groundedTuTraLoi && !r.tatDinh) {
        const t = chamDieuKienDongCoCanCu(c, groundedTuTraLoi, d.hs, { vanBanNhom: opts?.vanBanNhom || null });
        if (t && (t.trangThai === 'THOA' || t.trangThai === 'TRAI')) {
          tt = t.trangThai;
          tuTraLoiInfo = { traLoi: t.tuTraLoi, bangChung: t.bangChung };
        }
      }
      if (tt === 'CHUA_BIET' && (c.fact === 'duong_kinh' || c.fact === 'duongKinh') && !/đường\s*kính\s*trong/i.test(productText) && ['<=', '<', '>=', '>'].includes(c.op) && khoaCuaFact(c.fact)) {
        const fb = trangThaiMot(c, productText);
        if (fb.trangThai !== 'CHUA_BIET') {
          tt = fb.trangThai;
          const khoaCu = khoaCuaFact(c.fact);
          const q = ((khoaCu ? LOAI_GIA_TRI[khoaCu]?.quyDoi : undefined) || {})[String(c.donVi).toLowerCase()];
          giaTriDoc = (fb.giaTriDocDuoc || []).map((v) => `${q ? Number((v / q).toFixed(3)) : v} ${c.donVi}`);
        }
      }
      chiTiet.push({
        ...c,
        trangThai: tt,
        ...(giaTriDoc !== undefined ? { giaTriDocDuoc: giaTriDoc } : {}),
        ...(tuTraLoiInfo ? { bangChung: tuTraLoiInfo.bangChung, tuTraLoi: tuTraLoiInfo.traLoi } : (r.bangChung ? { bangChung: r.bangChung } : {})),
        coKieu: true,
        ...((r.tatDinh || tuTraLoiInfo) ? {} : { khongTatDinh: true, soChu: r.trangThai }),
      });
      continue;
    }
    if (c.op === 'LA') {
      const co = chatLieuTrong(productText);
      const thoaMat = co.includes(c.value);
      chiTiet.push({ ...c, trangThai: thoaMat ? 'THOA' : co.length ? 'TRAI' : 'CHUA_BIET', giaTriDocDuoc: co });
      continue;
    }
    if (c.op === 'HOAC') {
      // Phép CHỌN: mọi vế nối AND; một vế THOA là cả mục THOA; mọi vế có ít nhất một điều kiện TRÁI → TRAI; còn lại chưa biết.
      let anyThoa = false; let allFail = true; let anyChua = false;
      for (const alt of c.phuongAn || []) {
        const trangThaiAlt = alt.map((cc) => trangThaiMot(cc, productText));
        if (trangThaiAlt.every((x) => x.trangThai === 'THOA')) { anyThoa = true; allFail = false; break; }
        if (trangThaiAlt.some((x) => x.trangThai === 'TRAI')) { /* vế này trượt */ } else { allFail = false; anyChua = true; }
      }
      chiTiet.push({ ...c, trangThai: anyThoa ? 'THOA' : (allFail ? 'TRAI' : 'CHUA_BIET') });
      continue;
    }
    chiTiet.push(trangThaiMot(c, productText));
  }
  const maHs = nz(d.hs);
  if (!d.loaiKhac && maHs.length === 8 && !coTenLoaiPhanBiet && !chiTiet.some((x) => x.trangThai === 'TRAI')) {
    const rawTen = String(taxData[maHs]?.vn || d.trich || '').replace(/^\d{6,8}\s*/, '').replace(/^[-\s–]+/, '');
    const cums = headPhrases(rawTen).map((p) => p.join(' ')).filter((p) => DK().coCumPhanBiet(p, maHs));
    for (const m of DK().layMucTenKhac(maHs)) {
      if (nz(m.ma || m.hs) !== maHs || m.loai === 'TRAI_NGHIA') continue;
      for (const p of [...(m.cachDoc?.vi || []), ...(m.cachDoc?.en || [])]) {
        if (DK().coCumPhanBiet(p, maHs) && !cums.includes(p)) cums.push(p);
      }
    }
    if (cums.length) {
      const tNorm = String(productText || '').normalize('NFC');
      let coKhangDinh = false;
      let hitPhuDinh = null;
      for (const p of cums) {
        const hit = DK().khopCumTrongChu(tNorm, p, { laTenLoai: true });
        if (hit?.trangThai === 'KHANG_DINH') { coKhangDinh = true; break; }
        if (hit?.trangThai === 'PHU_DINH' && !hitPhuDinh) hitPhuDinh = hit;
      }
      if (!coKhangDinh && hitPhuDinh) {
        chiTiet.push({ fact: 'tenLoai', op: 'TEN_LOAI', value: hitPhuDinh.bangChung, trangThai: 'TRAI', bangChung: hitPhuDinh.bangChung, coKieu: true });
      }
    }
  }
  const trangThai = chiTiet.length && chiTiet.every((x) => x.trangThai === 'THOA') ? 'THOA'
    : chiTiet.some((x) => x.trangThai === 'TRAI') ? 'TRAI' : 'CHUA_BIET';
  return { hs: d.hs, trich: d.trich, nguon: d.nguon, trangThai, chiTiet };
}

/**
 * Các VẾ của câu trích (cắt ở ";" và "," không phải dấu thập phân) mà điều kiện của dòng NÓI TỚI: vế chứa ngưỡng số của
 * một điều kiện (kể cả phương án HOẶC) hoặc tên vật liệu của điều kiện LA. Vế còn lại là phần dòng máy KHÔNG chấm được —
 * vd "Bằng đồng hoặc hợp kim đồng" của 8481.40.10 (sổ tay chưa có vật liệu "đồng"): THOẢ ngưỡng đường kính không chứng
 * minh được hàng bằng đồng, nên cổng cảnh báo không được coi THOẢ là đủ.
 */
function veMoHinh(d) {
  const nguong = []; const vatLieu = []; const coKieu = [];
  for (const c of d.dieuKienSo || []) {
    if (laDkCoKieu(c)) { coKieu.push(c); for (const cc of DK().traiPhang([c])) if (typeof cc.value === 'number') nguong.push(cc.value); continue; }
    if (c.op === 'LA') { const re = chatLieuRegex(c.value); if (re) vatLieu.push(re); } else if (c.op === 'HOAC') {
      for (const alt of c.phuongAn || []) for (const cc of alt || []) nguong.push(cc.value);
    } else nguong.push(c.value);
  }
  const coSo = (ve, n) => [String(n), String(n).replace('.', ',')].some((s) => new RegExp(`(?<![\\d.,])${s.replace('.', '\\.')}(?![\\d]|[.,]\\d)`).test(ve));
  return String(d.trich || '').split(/;|,(?!\d)/).filter((ve) => nguong.some((n) => Number.isFinite(n) && coSo(ve, n)) || vatLieu.some((re) => re.test(ve))
    || coKieu.some((c) => typeof c.value !== 'number' && DK().kiemDieuKien({ ...c, chieu: undefined }, ve) === null));
}

/**
 * Mô tả hàng có chứng minh ĐIỀU KIỆN SỐ của chính dòng 8 số `hs` (sổ tay dong8[].dieuKienSo) không — cùng máy chấm
 * (danhGiaDong) và cùng bộ đọc số / vật liệu (giaTriCua, chatLieuTrong) với chotDong8 và /api/so-tay-questions, để cổng
 * cảnh báo chữ đặc trưng (lib/subheading-check.js, lib/residual-guard.js) không nói ngược câu hỏi / chốt dòng. Chỉ chấm
 * đúng dòng đó, không chọn dòng, không đổi mã. `veMoHinh`: các vế câu trích mà điều kiện đã chấm nói tới — cổng cảnh báo
 * chỉ tin kết quả khi các vế này phủ HẾT chữ đặc trưng của dòng.
 * @returns {null|{hs:string, trangThai:'THOA'|'TRAI'|'CHUA_BIET', chiTiet:object[], nguon:string, trich:string, veMoHinh:string[]}}
 *          null khi nhóm chưa có sổ tay hoặc dòng không có điều kiện số (dòng "Loại khác" không mang điều kiện khẳng định).
 */
function trangThaiDong8({ hs, productText = '' } = {}) {
  const code = nz(hs);
  if (code.length !== 8) return null;
  const s = loadSoTay(code.slice(0, 4));
  const d = (s?.dong8 || []).find((x) => nz(x.hs) === code);
  if (!d || d.loaiKhac || !Array.isArray(d.dieuKienSo) || !d.dieuKienSo.length) return null;
  return { ...danhGiaDong({ ...d, hs: code }, productText), veMoHinh: veMoHinh(d) };
}

const dsDoc = (v) => (Array.isArray(v) ? v : [v]);
const inGiaTri = (v) => (v && typeof v === 'object' ? (v.chatLieu || JSON.stringify(v)) : v === true ? 'có' : v === false ? 'không' : String(v));
/** Lời nêu các điều kiện TRÁI của một kết quả danhGiaDong, số đổi lại đơn vị của điều kiện: "duong_kinh <= 16 mm (mô tả ghi 20 mm)". */
function moTaDieuKienTrai(dg) {
  return (dg?.chiTiet || []).filter((c) => c.trangThai === 'TRAI').map((c) => {
    if (c.coKieu || laDkCoKieu(c)) return `${DK().moTaNgan(c)}${c.giaTriDocDuoc !== undefined ? ` (mô tả ghi ${dsDoc(c.giaTriDocDuoc).map(inGiaTri).join(', ')})` : ''}`;
    if (c.op === 'LA') return `chất liệu ${c.value} (mô tả ghi ${(c.giaTriDocDuoc || []).join(', ')})`;
    if (c.op === 'HOAC') return 'điều kiện "hoặc" (mọi phương án đều trái)';
    const khoaCu = khoaCuaFact(c.fact); // #OZV-723
    const q = ((khoaCu ? LOAI_GIA_TRI[khoaCu]?.quyDoi : undefined) || {})[String(c.donVi).toLowerCase()];
    const doc = (c.giaTriDocDuoc || []).map((v) => (q ? Number((v / q).toFixed(3)) : v));
    return `${c.fact} ${c.op} ${c.value} ${c.donVi} (mô tả ghi ${doc.join(', ')} ${c.donVi})`;
  }).join('; ');
}

/**
 * Chốt dòng 8 số cho mã đang chọn (≥6 số) trong cùng phân nhóm 6. Tất định, không AI.
 * @returns {{checked:boolean, ketQua:string, hs?:string, tuHs?:string, dongThoa?:string[], traNguon?:{nguon:string,trich:string}[], missingFacts?:{fact:string,donVi:string,canThoa:string}[], lyDo?:string}}
 */
function chotDong8({ hs, productText = '', groundedText = null, vanBanNhom = null } = {}) {
  const code = nz(hs);
  const dgOpts = (batTuTraLoiDong8() && typeof groundedText === 'string' && groundedText.trim())
    ? { groundedText, ...(typeof vanBanNhom === 'string' && vanBanNhom.trim() ? { vanBanNhom } : {}) }
    : {};
  try {
    if (code.length < 6) return { checked: false, ketQua: 'KHONG_THE_CHOT', lyDo: 'duoi-6-so' };
    const s6 = code.slice(0, 6); const h4 = code.slice(0, 4);
    const s = loadSoTay(h4);
    if (!s) return { checked: false, ketQua: 'KHONG_THE_CHOT', lyDo: 'nhom-chua-co-so-tay' };
    const T = require('./hs-tree.js');
    // #2694/#2695 (rà 05/12/2026): thông số trong mô tả TRÁI ngưỡng số ghi trong tên phân nhóm 6 số (tường minh, hoặc
    // ngầm "… khác" sau phân nhóm anh em "… không quá X") ⇒ không chốt dòng nào trong phân nhóm này (chiều an toàn).
    // Đổi trạng thái trả khách (CHỐT → KHÔNG_THỂ_CHỐT) ⇒ sau cờ HS_NGUONG_PHAN_NHOM, mặc định TẮT (tắt = như main; Quản trị
    // mac-agy rà ADR-0015, 07/12/2026).
    const nguong = /^(on|1|true|yes)$/i.test(String(process.env.HS_NGUONG_PHAN_NHOM || '').trim())
      ? require('./nguong-phan-nhom.js').kiemNguongPhanNhom(s6, productText)
      : null;
    if (nguong?.trai) {
      return {
        checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: 'trai-nguong-phan-nhom',
        ...(nguong.deXuat ? { deXuat: nguong.deXuat } : {}),
        dieuKien: [{ fact: nguong.rangBuoc.lop, op: nguong.rangBuoc.op, value: nguong.rangBuoc.x, giaTriHang: nguong.giaTri }],
        traNguon: [{ nguon: nguong.nguon, trich: clip(nguong.trich, 200) }],
      };
    }
    const { rg, dongCungPn6 } = dong8HieuLuc(s, s6);
    if (!dongCungPn6.length) return { checked: false, ketQua: 'KHONG_THE_CHOT', lyDo: 'phan-nhom-chua-co-trong-so-tay' };

    // #OZV-558 (OZV-540 T2): VẬT LIỆU quyết định TIÊU ĐỀ 6 SỐ.
    // Nhóm 8546 có 3 tiêu đề 6 số ANH EM phân biệt nhau bằng vật liệu: 854610 (thuỷ tinh) · 854620 (gốm, sứ) ·
    // 854690 (loại khác: bazan nóng chảy, cao su cứng, plastic, vật liệu cách điện tổng hợp — theo chú giải
    // nhóm). Máy chốt dòng 8 số trong CÙNG phân nhóm (`dong8HieuLuc` lọc ứng viên theo đúng 6 số) nên hàng
    // nhựa/cao su hỏi ở 854620 bị chốt 85462010 (gốm sứ) — SAI VẬT LIỆU (4 ca đỏ của cổng GĐ).
    // Vế phân biệt khai trong `data/ho-so/phan-biet-vat-lieu/<nhom>.json` — mỗi nhóm TỰ KHAI (opt-in) ⇒ phạm vi
    // thay đổi đúng nhóm khai báo. KHÔNG đọc được vật liệu (mô tả không nêu / vật liệu chưa có trong bảng đọc)
    // ⇒ giữ nguyên hành vi cũ, không đoán.
    const tenVL = vatLieuDaKhai(h4);
    if (tenVL.size) {
      const chonVL = chonVatLieuQuyetDinh(productText, tenVL);
      const vay = chonVL ? vayTheoVatLieu(h4, chonVL.ten) : null;
      if (vay && vay.pn6 !== s6) {
        const dich = dong8HieuLuc(s, vay.pn6).dongCungPn6.filter((d) => /^\d{8}$/.test(d.hs));
        const nguon = [{ nguon: vay.nguon, trich: clip(vay.trich, 200) }];
        if (dich.length === 1) {
          // Tiêu đề đích có ĐÚNG MỘT dòng 8 số ⇒ chốt được (vật liệu đã đủ để chọn tiêu đề + đuôi).
          return {
            checked: true, ketQua: 'CHOT', tuHs: code.length === 8 ? code : null, hs: dich[0].hs, dongThoa: [dich[0].hs],
            traNguon: nguon, dieuKien: [{ fact: 'vật liệu', op: 'LA', value: chonVL.ten }],
            lyDo: 'phan-biet-vat-lieu-theo-tieu-de-6-so',
          };
        }
        // Tiêu đề đích có NHIỀU dòng 8 số ⇒ KHÔNG đoán dòng nào: từ chối + đề xuất tiêu đề đúng.
        return {
          checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null,
          lyDo: 'vat-lieu-khac-tieu-de-dich', deXuat: vay.pn6, traNguon: nguon,
        };
      }
    }

    // #1180(3b): Phân nhóm 1 dòng duy nhất chưa có ranh-gioi.json lùi về đọc tên dòng từ biểu thuế
    if (dongCungPn6.length === 1) {
      const d0 = dongCungPn6[0];
      if (!Array.isArray(d0.dieuKienSo) || !d0.dieuKienSo.length) {
        const rawTen = String(taxData[d0.hs]?.vn || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
        if (!d0.loaiKhac && rawTen) {
          const parts = rawTen.split(';').map((x) => x.trim()).filter(Boolean);
          d0.dieuKienSo = [{ fact: 'tenLoai', op: 'TEN_LOAI', value: parts.length > 1 ? parts : rawTen }];
          d0.nguon = d0.nguon || `tax.${d0.hs}`;
          d0.trich = d0.trich || taxData[d0.hs]?.vn || rawTen;
        } else if (d0.loaiKhac) {
          const chaId = T.chaTang(d0.hs);
          const chaTen = String(T.nodeOf(chaId)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
          if (chaTen && !T.nodeOf(chaId)?.loaiKhac && !/^lo[aạ]i\s+kh[aá]c$/iu.test(chaTen)) {
            const sibTens = new Set(
              (T.nodeOf(chaId)?.con || [])
                .filter((id) => id !== d0.hs && id !== s6)
                .map((id) => String(T.nodeOf(id)?.tenVi || '').replace(/^[-\s–]+/, '').trim().toLowerCase())
                .filter(Boolean),
            );
            const parts = chaTen.split(';').map((x) => x.trim()).filter((x) => x && !sibTens.has(x.toLowerCase()));
            if (parts.length) {
              d0.loaiKhac = false;
              d0.dieuKienSo = [{ fact: 'tenLoai', op: 'TEN_LOAI', value: parts.length > 1 ? parts : parts[0] }];
              d0.nguon = d0.nguon || `tax.${d0.hs}`;
              d0.trich = d0.trich || chaTen;
            }
          }
        }
      }
    }

    const dieuKienNut = rg?.dieuKienNut || s.dieuKienNut || [];
    const nutMap = new Map(dieuKienNut.filter((x) => x?.id && Array.isArray(x.dieuKienSo) && x.dieuKienSo.length).map((x) => [T.chuanMa(x.id), x]));
    const dgNut = new Map();
    for (const [id, nut] of nutMap.entries()) {
      dgNut.set(id, danhGiaDong({ hs: id, trich: nut.trich, nguon: nut.nguon, dieuKienSo: nut.dieuKienSo }, productText, dgOpts));
    }
    for (const n of dieuKienNut) {
      const id = T.chuanMa(n?.id || n?.ma || n?.nut);
      if (!id || !n?.phanConLai || (Array.isArray(n.dieuKienSo) && n.dieuKienSo.length)) continue;
      const tenN = String(T.nodeOf(id)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
      if (tenN.length >= 12 && !/^lo[aạ]i kh[aá]c\b/i.test(tenN) && String(productText || '').toLowerCase().includes(tenN.toLowerCase())) {
        const conCha = T.conTang(T.chaTang(id));
        const idx = conCha.indexOf(id);
        for (const sibId of (idx >= 0 ? conCha.slice(0, idx) : [])) {
          if (dgNut.has(sibId)) dgNut.set(sibId, { ...dgNut.get(sibId), trangThai: 'TRAI' });
        }
      }
    }
    for (const [id, nut] of nutMap.entries()) {
      const dg = dgNut.get(id);
      if (!nut.phanConLai || !dg) continue;
      const cha = T.chaTang(id);
      const sibNutsTruoc = [...nutMap.keys()].filter((nid) => nid !== id && T.chaTang(nid) === cha && nid < id);
      if (sibNutsTruoc.some((nid) => dgNut.get(nid)?.trangThai === 'THOA')) {
        dgNut.set(id, { ...dg, trangThai: 'TRAI' });
      } else if (dg.trangThai === 'THOA' && sibNutsTruoc.some((nid) => dgNut.get(nid)?.trangThai === 'CHUA_BIET' && (dgNut.get(nid)?.chiTiet || []).some((c) => c.trangThai === 'CHUA_BIET' && !c.khongTatDinh))) {
        dgNut.set(id, { ...dg, trangThai: 'CHUA_BIET' });
      }
    }

    const laLkTran = (d) => {
      const n = T.nodeOf(d.hs);
      if (n) return Boolean(n.loaiKhacTran);
      return Boolean(d.loaiKhac && !(Array.isArray(d.dieuKienSo) && d.dieuKienSo.length));
    };
    const isCondLine = (d) => (!d.loaiKhac) || (!laLkTran(d) && Array.isArray(d.dieuKienSo) && d.dieuKienSo.length > 0);

    /** Nút tầng tổ tiên của một dòng 8 số trong phân nhóm này (tiêu đề quốc gia 5/7 số, nút `~r…`), từ NGOÀI vào trong. */
    const nutToTien = (h) => {
      const ds = [];
      let id = T.chaTang(h);
      // Chặn vòng lặp vô hạn nếu cây có cạnh lạ: phân nhóm 6 không bao giờ sâu quá vài tầng.
      for (let i = 0; id && id !== s6 && i < 8; i += 1) { ds.unshift(id); id = T.chaTang(id); }
      return ds;
    };

    const coDieuKien = dongCungPn6.filter((d) => isCondLine(d) && ((Array.isArray(d.dieuKienSo) && d.dieuKienSo.length) || (Array.isArray(d.phanConLai) && d.phanConLai.length))).map((d) => {
      const chaTrucTiep = T.chaTang(d.hs);
      const ancs = nutToTien(d.hs);
      const sibTruocCha = chaTrucTiep ? T.conTang(T.chaTang(chaTrucTiep)) : [];
      const idxCha = sibTruocCha.indexOf(chaTrucTiep);
      const coNutAnhEmTruocCha = idxCha > 0 && sibTruocCha.slice(0, idxCha).some((nid) => nutMap.has(nid));
      const chanKeThuaNut = chaTrucTiep && !nutMap.has(chaTrucTiep) && String(chaTrucTiep).includes('~')
        && (!coNutAnhEmTruocCha || ancs.some((id) => (nutMap.get(id)?.dieuKienSo || []).some((c) => c.fact === 'laBoPhan' && c.op === 'KHONG')));
      const ancNuts = [];
      const dkNut = [];
      const traiKhiNutThoa = [];
      for (const ancId of ancs) {
        if (nutMap.has(ancId)) {
          if (!chanKeThuaNut) {
            ancNuts.push(ancId);
            // OZV-1553: đánh dấu vế thừa kế từ nút cha (`tuNut`) để bên dưới tách điều kiện RIÊNG của dòng với vế của nút.
            dkNut.push(...nutMap.get(ancId).dieuKienSo.map((c) => ({ ...c, tuNut: ancId })));
          }
        } else if (ancId !== s6) {
          const tenAnc = String(T.nodeOf(ancId)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
          const khopTenAnc = tenAnc.length >= 12
            && !/^lo[aạ]i kh[aá]c\b/i.test(tenAnc)
            && String(productText || '').toLowerCase().includes(tenAnc.toLowerCase());
          const chaCuaAnc = T.chaTang(ancId);
          const conCha = T.conTang(chaCuaAnc);
          const idxAnc = conCha.indexOf(ancId);
          const dsSib = khopTenAnc ? [] : (idxAnc >= 0 ? conCha.slice(0, idxAnc) : conCha);
          for (const nid of dsSib) {
            if (nutMap.has(nid) && !traiKhiNutThoa.includes(nid)) traiKhiNutThoa.push(nid);
          }
        }
      }
      return {
        ...d,
        ...(ancNuts.length ? { _ancNut: ancNuts[ancNuts.length - 1], _ancNuts: ancNuts, dieuKienSo: [...dkNut, ...d.dieuKienSo] } : {}),
        ...(traiKhiNutThoa.length ? { _traiKhiNutThoa: traiKhiNutThoa } : {}),
      };
    });
    if (!coDieuKien.length) return { checked: true, ketQua: 'KHONG_THE_CHOT', lyDo: 'ranh-gioi-chua-so-hoa', dongAnhEm: dongCungPn6.map((d) => d.hs) };
    const lkLines = dongCungPn6.filter((d) => !isCondLine(d));
    const namedLines = dongCungPn6.filter(isCondLine);
    // Phủ định chỉ HOÀN CHỈNH khi MỌI dòng anh em có tên đều có điều kiện đã kiểm (đọc tay 13 ca 8504.40 ngày 13/10:
    // PN6 có 2 dòng "Loại khác" ở hai độ sâu khác nhau — máy từng lấy dòng đầu; và dòng .94 dính chất liệu chưa mô hình).
    const phuDinhHoanChinh = namedLines.length > 0 && namedLines.every((d) => (Array.isArray(d.dieuKienSo) && d.dieuKienSo.length) || DK().coPhanConLai(d));

    const byHsCond = new Map(coDieuKien.map((d) => [d.hs, d]));

    /**
     * Phần mô tả RIÊNG của hàng: `productText` sau khi gỡ tên các nút TỔ TIÊN CHUNG (phân nhóm 6 → nhóm 4 → chương).
     * Tên tổ tiên chung là nhãn của cả phân nhóm, KHÔNG phân biệt được nhánh nào trong phân nhóm, nên chữ lấy từ đó
     * không phải dữ kiện về hàng. 170290 là ca thật: nút `1702901` "Mantoza và xirô mantoza" bắt được chữ "mantoza"
     * từ tên nhóm 1702 ("Đường khác, kể cả đường lactoza, mantoza, glucoza và fructoza…") trong khi hàng là *Đường
     * sáp dừa* — tính là "chữ khớp" thì G3 chặn oan 17029051/17029059 (mất 2 chốt đúng, đo 12/11).
     * Chỉ gỡ tên nút ≥ 6 số trở LÊN: tên nút tầng `~r…`/tiêu đề quốc gia bên trong phân nhóm chính là vế phân biệt
     * cần giữ. Ngưỡng 12 ký tự để không gỡ nhãn ngắn kiểu "Loại khác"/"Bộ phận" khỏi mô tả hàng thật.
     */
    const moTaRieng = (() => {
      let t = ` ${String(productText || '')} `;
      let id = s6;
      for (let i = 0; id && i < 8; i += 1) {
        const ten = String(T.nodeOf(id)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
        if (ten.length >= 12 && t.includes(ten)) t = t.split(ten).join(' ');
        id = T.chaTang(id);
      }
      return t.toLowerCase();
    })();

    /** Bằng chứng chữ của một vế có đến từ PHẦN MÔ TẢ HÀNG (không phải từ đoạn lineage tên cha) không? */
    // Vế không ghi `bangChung` thì không kết luận được là lineage ⇒ giữ nguyên cách cũ (vẫn tính là chữ khớp).
    const chuTuMoTaHang = (c) => {
      const bc = String(c?.bangChung || '').trim().toLowerCase();
      return !bc || moTaRieng.includes(bc);
    };

    /**
     * Giá trị vế so chữ (tên nhánh…) có nằm trong PHẦN MÔ TẢ RIÊNG không — không thì chữ "khớp" có thể chỉ đến từ
     * tên tổ tiên chung lọt vào mô tả (OZV-1553, cùng ranh giới `chuTuMoTaHang` nhưng cho vế không có bangChung).
     */
    const giaTriTrongMoTaRieng = (c) => {
      const ds = Array.isArray(c?.value) ? c.value : [c?.value];
      return ds.some((v) => typeof v === 'string' && v.trim().length >= 2 && moTaRieng.includes(v.trim().toLowerCase()));
    };

    const khopTenDongPhanConLai = (hs8) => {
      const meta = byHsCond.get(hs8);
      if (!meta?.phanConLai) return false;
      const tenD = String(T.nodeOf(hs8)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
      return (tenD.length >= 12 || (tenD.length >= 8 && /\bkh[aá]c$/iu.test(tenD))) && !/^lo[aạ]i kh[aá]c\b/i.test(tenD) && moTaRieng.includes(tenD.toLowerCase());
    };

    const danhGiaTho = coDieuKien.map((d) => {
      let dg = danhGiaDong(d, productText, { ...dgOpts, coTenLoaiPhanBiet: khopTenDongPhanConLai(d.hs) });
      const ancList = d._ancNuts || (d._ancNut ? [d._ancNut] : []);
      if (ancList.length) {
        // OZV-1553 + OZV-1677: quyết định nhánh lấy từ ĐÁNH GIÁ CỦA MỌI NÚT TỔ TIÊN (dgNut — ngữ cảnh `hs` của nút),
        // còn dòng giữ kết quả các điều kiện RIÊNG (bỏ vế thừa kế `tuNut`). Không return sớm để còn xét `_traiKhiNutThoa`
        // từ các tầng tổ tiên "Loại khác" xen kẽ (vd 8523299 → 852329~r15511 / 852329~r15515).
        const rieng = (dg.chiTiet || []).filter((c) => !c.tuNut);
        let ttRieng = rieng.length
          ? (rieng.some((c) => c.trangThai === 'TRAI') ? 'TRAI' : rieng.every((c) => c.trangThai === 'THOA') ? 'THOA' : 'CHUA_BIET')
          : dg.trangThai;
        for (const ancId of ancList) {
          if (!dgNut.has(ancId)) continue;
          const dgAnc = dgNut.get(ancId);
          const ctAnc = dgAnc.chiTiet || [];
          if (dgAnc.trangThai === 'TRAI') {
            return { ...dg, trangThai: 'TRAI', chiTiet: (dg.chiTiet || []).map((c) => (c.tuNut === ancId ? { ...c, trangThai: 'TRAI' } : c)) };
          }
          if (dgAnc.trangThai !== 'THOA') {
            const chuaBietThucSu = ctAnc.some((c) => c.trangThai !== 'THOA' && c.trangThai !== 'TRAI'
              && (!c.khongTatDinh || c.soChu === 'CHUA_BIET' || !giaTriTrongMoTaRieng(c)));
            if (chuaBietThucSu) {
              if (ttRieng === 'THOA') ttRieng = 'CHUA_BIET';
              if (!rieng.length && dg.trangThai === 'THOA') dg = { ...dg, trangThai: 'CHUA_BIET' };
              continue;
            }
            const trichAnc = String(nutMap.get(ancId)?.trich || '').toLowerCase();
            const duChamDinhPhiTen = rieng.some((c) => c.trangThai === 'THOA' && !c.khongTatDinh
              && ((c.op !== 'TEN_LOAI' && c.op !== 'CONG_DUNG' && c.op !== 'TUONG_TU')
                || (giaTriTrongMoTaRieng(c) && !(Array.isArray(c.value) ? c.value : [c.value]).some((v) => typeof v === 'string' && trichAnc.includes(v.trim().toLowerCase())))));
            if (!duChamDinhPhiTen && ttRieng === 'THOA') ttRieng = 'CHUA_BIET';
          }
        }
        if (rieng.length) dg = { ...dg, trangThai: ttRieng };
      }
      if (d._traiKhiNutThoa?.some((nid) => dgNut.get(nid)?.trangThai === 'THOA')) {
        return { ...dg, trangThai: 'TRAI' };
      }
      const nutConTranhChap = (nid) => {
        const dgn = dgNut.get(nid);
        if (dgn?.trangThai !== 'CHUA_BIET') return false;
        const ct = dgn.chiTiet || [];
        if (ct.some((c) => c.khongTatDinh && (c.soChu !== 'THOA' || !chuTuMoTaHang(c)))) return false;
        if (ct.some((c) => c.op === 'HOAC' && Array.isArray(c.phuongAn) && c.phuongAn.every((alt) => (alt || []).some((lc) => {
          const r = DK().danhGiaTuChu(lc, productText, nid);
          return !r.tatDinh && r.trangThai !== 'THOA';
        })))) return false;
        const hoacCoVeKhop = (c) => c.op === 'HOAC' && Array.isArray(c.phuongAn) && c.phuongAn.some((alt) => (alt || []).some((lc) => {
          const r = DK().danhGiaTuChu(lc, productText, nid);
          return r.trangThai === 'THOA';
        }));
        if (dg.trangThai === 'THOA' && !ct.some((c) => c.trangThai === 'THOA' || c.soChu === 'THOA' || hoacCoVeKhop(c))) {
          const conTrongNut = coDieuKien.filter((s) => (s._ancNuts || []).includes(nid));
          if (conTrongNut.length > 0) {
            const chungAnc = new Set(nutToTien(nid));
            const soThoaRiengD = (dg.chiTiet || []).filter((c) => c.trangThai === 'THOA' && (!c.tuNut || !chungAnc.has(c.tuNut))).length;
            const coConKhop = conTrongNut.some((s) => {
              if (Boolean(d.phanConLai) !== Boolean(s.phanConLai)) return false;
              const riengS = (s.dieuKienSo || []).filter((c) => !c.tuNut);
              if (!riengS.length || soThoaRiengD > riengS.length) return false;
              return danhGiaDong({ ...s, dieuKienSo: riengS }, productText).trangThai === 'THOA';
            });
            if (!coConKhop) return false;
          }
        }
        return ct.some((c) => c.trangThai === 'CHUA_BIET' && (!c.khongTatDinh || c.soChu === 'THOA'));
      };
      const nutTranh = (d._traiKhiNutThoa || []).filter(nutConTranhChap);
      if (nutTranh.length) {
        const nutChuaBiet = nutTranh.flatMap((nid) => (dgNut.get(nid)?.chiTiet || []).filter((c) => c.trangThai === 'CHUA_BIET' && !c.khongTatDinh));
        return { ...dg, trangThai: dg.trangThai === 'THOA' ? 'CHUA_BIET' : dg.trangThai, chiTiet: [...nutChuaBiet, ...dg.chiTiet] };
      }
      return dg;
    });
    const dgByHs = new Map(danhGiaTho.map((x) => [x.hs, x]));
    const danhGia = danhGiaTho.map((dg) => {
      const meta = byHsCond.get(dg.hs);
      const riengDg = dg.chiTiet.filter((c) => !c.tuNut);
      if (!riengDg.length && Array.isArray(meta?.phanConLai) && meta.phanConLai.length) {
        if (dg.trangThai === 'TRAI') return dg;
        const ancList = meta._ancNuts || (meta._ancNut ? [meta._ancNut] : []);
        const ancThoa = ancList.length ? dg.trangThai === 'THOA' : true;
        const sibsPcl = meta.phanConLai.map((ex) => dgByHs.get(nz(ex))).filter(Boolean);
        if (sibsPcl.some((s) => s.trangThai === 'THOA')) return { ...dg, trangThai: 'TRAI' };
        if (ancThoa && sibsPcl.length && sibsPcl.every((s) => s.trangThai === 'TRAI')) {
          return { ...dg, trangThai: 'THOA' };
        }
        const themChiTiet = sibsPcl.flatMap((s) => s.chiTiet.filter((c) => c.trangThai === 'CHUA_BIET'));
        return { ...dg, trangThai: 'CHUA_BIET', chiTiet: [...themChiTiet, ...dg.chiTiet] };
      }
      if (dg.trangThai !== 'THOA' || (!meta?.phanConLai && !meta?.loaiKhac)) return dg;
      const coTenThoaRieng = khopTenDongPhanConLai(dg.hs) || dg.chiTiet.some((c) => !c.tuNut && (c.op === 'TEN_LOAI' || c.op === 'CONG_DUNG') && c.trangThai === 'THOA');
      if (coTenThoaRieng) return dg;
      const cha = T.chaTang(dg.hs);
      const sibs = Array.isArray(meta.phanConLai)
        ? meta.phanConLai.map((ex) => dgByHs.get(nz(ex))).filter(Boolean)
        : danhGiaTho.filter((s) => s.hs !== dg.hs && T.chaTang(s.hs) === cha && (meta.phanConLai ? s.hs < dg.hs : !byHsCond.get(s.hs)?.loaiKhac));
      // OZV-1648 + OZV-1677 + OZV-1830: nhánh demotion dòng 1 điều kiện không hạ khi sibling `s` có vế so chữ không khớp hoặc chỉ khớp từ tên tổ tiên chung.
      const sibKhongKhopSoChu = (s) => s.chiTiet.some((c) => c.khongTatDinh && (c.soChu !== 'THOA' || !chuTuMoTaHang(c)))
        || s.chiTiet.some((c) => c.op === 'HOAC' && Array.isArray(c.phuongAn) && c.phuongAn.every((alt) => (alt || []).some((lc) => {
          const r = DK().danhGiaTuChu(lc, productText, s.hs);
          return !r.tatDinh && r.trangThai !== 'THOA';
        })));
      const sibChuaBiet = sibs.filter((s) => s.trangThai === 'CHUA_BIET' && !sibKhongKhopSoChu(s) && (
        riengDg.every((c) => s.chiTiet.some((sc) => sc.fact === c.fact && sc.op === c.op && sc.trangThai === 'THOA'))
        || (riengDg.length === 1 && s.chiTiet.some((c) => c.trangThai === 'CHUA_BIET' && !c.khongTatDinh))
      ));
      if (!sibChuaBiet.length) return dg;
      const themChiTiet = sibChuaBiet.flatMap((s) => s.chiTiet.filter((c) => c.trangThai === 'CHUA_BIET'));
      return { ...dg, trangThai: 'CHUA_BIET', chiTiet: [...themChiTiet, ...dg.chiTiet] };
    });

    let thoa = danhGia.filter((d) => d.trangThai === 'THOA');
    if (thoa.length > 1) {
      const thoaSet = new Set(thoa.map((x) => x.hs));
      // 1. Dòng mang phanConLai bị loại nếu dòng anh em đứng trước đã THOA
      thoa = thoa.filter((d) => {
        const meta = byHsCond.get(d.hs);
        if (!meta?.phanConLai) return true;
        if (Array.isArray(meta.phanConLai)) return !meta.phanConLai.some((ex) => thoaSet.has(nz(ex)));
        const cha = T.chaTang(d.hs);
        return !coDieuKien.some((sib) => sib.hs !== d.hs && T.chaTang(sib.hs) === cha && sib.hs < d.hs && thoaSet.has(sib.hs));
      });
      // 2. Dòng "Loại khác, <vế>" bị loại nếu dòng có tên cùng cha đã THOA
      if (thoa.length > 1) {
        const ts2 = new Set(thoa.map((x) => x.hs));
        thoa = thoa.filter((d) => {
          const meta = byHsCond.get(d.hs);
          if (!meta?.loaiKhac) return true;
          const cha = T.chaTang(d.hs);
          return !coDieuKien.some((sib) => !sib.loaiKhac && T.chaTang(sib.hs) === cha && ts2.has(sib.hs));
        });
      }
      // 3. Dòng con dưới nút tiêu đề trung gian đã THOA (vd 85392941 dưới 8539294) ưu tiên hơn dòng anh em của nút cha cùng điều kiện
      if (thoa.length > 1 && thoa.some((d) => byHsCond.get(d.hs)?._ancNut)) {
        const coAnc = thoa.filter((d) => byHsCond.get(d.hs)?._ancNut);
        if (coAnc.length === 1) thoa = coAnc;
      }
    }

    // ── OZV-420: TỪ CHỐI ĐOÁN khi ranh giới giữa các dòng anh em chưa tất định ────────────────────────────────────
    // Thu hoạch từ OZV-401 (khung sổ tay Chương 98 nhóm 9849 + 9818): dữ liệu sạch 402/402 mục kiểm được nguồn mà
    // cổng luật xấu đi `chotSai` +1 · `chotLoaiKhacSai` +5 — lõi đoán bừa, không phải dữ liệu sai. Trích sai mã tệ hơn
    // không trích: đây là bằng chứng người khai đưa cho Hải quan. Cùng cách #1240 đã làm với 98110010/98110090.

    /**
     * Đường đi tầng tới `h` đã SẠCH chưa: mọi nút tầng tổ tiên CÓ KHAI điều kiện phải THOA.
     * Nút tổ tiên CHUA_BIET ⇒ chưa biết hàng có thuộc nhánh đó không; nút TRAI ⇒ hàng KHÔNG thuộc nhánh đó.
     * Cả hai trường hợp, chốt một dòng dưới nhánh ấy là đoán (981822: nút 9818221 TRAI mà máy vẫn rơi vào
     * 98182219 "Loại khác" nằm dưới chính nút đó).
     */
    const toTienChuaThoa = (h) => nutToTien(h).find((id) => dgNut.has(id) && dgNut.get(id).trangThai === 'TRAI') || null;

    /**
     * Nút tầng này CHUA_BIET mà chữ trong mô tả lại KHỚP tên nhánh (`khongTatDinh` + `soChu === 'THOA'`)?
     * Đây là dấu hiệu "máy không chắc nhưng chữ lại khớp" — khác hẳn CHUA_BIET vì mô tả KHÔNG nhắc tới nhánh đó
     * (`soChu === 'TRAI'`, chiếm gần hết các nhánh anh em của mọi phân nhóm, chặn vào là chặn oan 192 chốt đúng).
     * Dùng cùng khuôn `khongTatDinh`/`soChu` mà danhGiaDong và nhánh `_traiKhiNutThoa` ở trên đã dùng.
     */
    // Vế nào so chữ ra TRAI thì nhánh đã bị mô tả BÁC BỎ, không còn là đối thủ: 8483102 "Trục cam và trục khuỷu dùng
    // cho động cơ xe của Chương 87" khớp chữ "trục cam" (lấy từ chính tên phân nhóm 6) nhưng `dungCho` so ra TRAI vì
    // mô tả ghi "Dùng cho động cơ máy thủy" ⇒ phải để 84831031 chốt như cũ.
    const chuKhopMaChuaChac = (dg) => dg?.trangThai === 'CHUA_BIET'
      && (dg.chiTiet || []).some((c) => c.trangThai === 'CHUA_BIET' && c.khongTatDinh && c.soChu === 'THOA' && chuTuMoTaHang(c))
      && !(dg.chiTiet || []).some((c) => c.khongTatDinh && (c.soChu === 'TRAI' || (c.op === 'CONG_DUNG' && c.soChu !== 'THOA')));

    /**
     * Nút tầng anh em ĐỨNG TRƯỚC trên đường đi tới `h` mà chưa bị loại dứt khoát (không TRAI).
     * Biểu xếp dòng cụ thể trước dòng "Loại khác", nên còn một nhánh có tên chưa loại được thì chưa rơi xuống nhánh
     * sau (984932: nút "Đèn pha gắn kín" r19684 và "Bóng đèn ha-lo-gien vonfram" r19687 đều CHUA_BIET — vế tên chỉ so
     * chữ, không tất định — mà máy vẫn CHOT 98493230 nằm dưới nút "Loại khác" r19689 đứng sau).
     */
    const anhEmTangChuaLoai = (h) => {
      for (const nutId of nutToTien(h)) {
        // Thứ tự anh em lấy từ cây (`conTang`), KHÔNG so chuỗi id: id nút tầng tổng hợp (`984932~r19684`) và id tiêu đề
        // quốc gia (`9849321`) không cùng dạng nên `<` giữa chúng vô nghĩa.
        const anhEm = T.conTang(T.chaTang(nutId));
        const viTri = anhEm.indexOf(nutId);
        if (viTri < 0) continue;
        for (const sibId of anhEm.slice(0, viTri)) {
          if (chuKhopMaChuaChac(dgNut.get(sibId))) return sibId;
        }
      }
      return null;
    };

    /** Tên dòng trong biểu, bỏ dấu gạch phân cấp + mã dẫn đầu + dấu hai chấm cuối — để so TRÙNG TÊN y hệt. */
    const tenBieu = (h) => String(taxData[h]?.vn || '').replace(/^[-\s–]+/, '').replace(/^\d{8}\s*/, '').replace(/\s*[:：]\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();

    /**
     * Dòng "Loại khác" anh em TRÙNG TÊN Y HỆT `h` mà nhánh của nó CHƯA bị loại dứt khoát (không nút tổ tiên nào TRAI).
     * Chương 98 nhóm 9849 có 51 cặp/chùm như vậy (98492215/98492225; chùm 13 mã 98493432…98493499 đều tên "Loại khác"):
     * các nút tầng chứa chúng cũng trùng tên nhau, nên chọn MỘT trong các mã đồng tên là bốc thăm, không phải phân loại.
     */
    // Chỉ tính dòng đồng tên thực sự CÒN TRANH được: nhánh chứa nó không nút nào TRAI, mà có nút ĐÃ THOA (hoặc chữ
    // khớp mà máy chưa chắc). Đó mới là bốc thăm: 984922 có `9849221` "Dùng cho xe khác thuộc Chương 87" và `9849222`
    // "Dùng cho động cơ của xe khác thuộc Chương 87" THOA CÙNG LÚC (vế `dungCho` của nút trước là tập con của nút sau),
    // mỗi nút một dòng "Loại khác" tên y hệt. 984925 còn nặng hơn: `9849252/3/4` cùng điều kiện `dungCho "xe có động cơ"`
    // nên luôn THOA cả ba. Ngược lại 010229/040320 cũng có hai dòng "Loại khác" đồng tên ở hai độ sâu, nhưng vế phân
    // biệt đọc được dứt khoát nên nhánh đối thủ TRAI (hoặc không có nút) ⇒ vẫn chốt như cũ, không chặn oan.
    const lkDongTenChuaLoai = (h) => lkLines
      .filter((lk) => {
        if (lk.hs === h || !tenBieu(h) || tenBieu(lk.hs) !== tenBieu(h)) return false;
        // Chỉ xét phần đường đi RIÊNG của đối thủ (bỏ các nút tổ tiên chung với `h`): 87087019 và 87087018 cùng nằm
        // dưới 8708701, nút chung đó THOA cho cả hai nên không phân biệt được gì — tính vào là chặn oan.
        const chung = new Set(nutToTien(h));
        const nuts = nutToTien(lk.hs).filter((id) => !chung.has(id)).map((id) => dgNut.get(id)).filter(Boolean);
        if (!nuts.length || nuts.some((dg) => dg.trangThai === 'TRAI')) return false;
        return nuts.some((dg) => dg.trangThai === 'THOA' || chuKhopMaChuaChac(dg));
      })
      .map((lk) => lk.hs);

    /** Gộp ba phép kiểm: `h` có chốt được dứt khoát không, hay phải từ chối đoán. Trả mã nhánh chặn hoặc null. */
    const viSaoKhongChotDuoc = (h, { dongTen = true } = {}) => {
      const toTien = toTienChuaThoa(h);
      if (toTien) return { lyDo: 'ranh-gioi-tang-to-tien-chua-thoa', nut: toTien };
      const anhEm = anhEmTangChuaLoai(h);
      if (anhEm) return { lyDo: 'ranh-gioi-tang-anh-em-chua-loai', nut: anhEm };
      if (dongTen) {
        const ds = lkDongTenChuaLoai(h);
        if (ds.length) return { lyDo: 'ranh-gioi-so-chu-khong-tat-dinh', dongAnhEm: [h, ...ds] };
      }
      return null;
    };
    const tuChoiDoan = (chan) => ({ checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: chan.lyDo, ...(chan.nut ? { nutChan: chan.nut } : {}), ...(chan.dongAnhEm ? { dongAnhEm: chan.dongAnhEm } : {}) });

    const traNguon = (arr) => arr.slice(0, 4).map((d) => ({ nguon: d.nguon, trich: clip(d.trich, 200) }));
    const cauTuTraLoi = [];
    if (dgOpts.groundedText) {
      const seenTl = new Set();
      const thuThapTl = (ma, dg) => {
        if (!dg || seenTl.has(ma)) return;
        const hit = (dg.chiTiet || []).find((c) => c.tuTraLoi && c.bangChung && !c.tuNut);
        if (!hit) return;
        seenTl.add(ma);
        cauTuTraLoi.push({
          khoa: khoaCauDong(ma),
          dong: ma,
          traLoi: hit.tuTraLoi,
          bangChung: hit.bangChung,
          nguon: dg.nguon || '',
          trich: clip(dg.trich || '', 240),
        });
      };
      for (const [id, dgN] of dgNut.entries()) thuThapTl(id, dgN);
      for (const dg of danhGia) thuThapTl(dg.hs, dg);
    }
    const kemTl = (obj) => (cauTuTraLoi.length ? { ...obj, cauTuTraLoi } : obj);
    // Phủ định chưa hoàn chỉnh (còn anh em chưa số hóa) → cả ba đường chốt/hỏi đều bị chặn:
    // chốt dương tính cũng không đủ tin (vd 8504.40.20 "máy nạp ắc quy >100kVA" — vế TÊN không kiểm được),
    // còn hỏi khách "công suất >100 kVA?" cho bộ nguồn 260W là câu hỏi vô nghĩa (đo 13/10).
    if (!phuDinhHoanChinh) return { checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: 'phu-dinh-chua-hoan-chinh', dongAnhEm: namedLines.filter((d) => !(Array.isArray(d.dieuKienSo) && d.dieuKienSo.length)).map((d) => d.hs) };
    if (thoa.length === 1) {
      // OZV-420: dòng THOA một mình vẫn chưa chốt được nếu đường đi tầng tới nó chưa sạch (984932: vế tên của nhánh
      // "Đèn pha gắn kín" chỉ so chữ ⇒ CHUA_BIET, mà máy từng CHOT .30 nằm ở nhánh sau).
      const chan = viSaoKhongChotDuoc(thoa[0].hs, { dongTen: Boolean(byHsCond.get(thoa[0].hs)?.loaiKhac) });
      if (chan) return kemTl({ ...tuChoiDoan(chan), dongThoa: [thoa[0].hs], traNguon: traNguon(thoa) });
      return kemTl({ checked: true, ketQua: 'CHOT', tuHs: code.length === 8 ? code : null, hs: thoa[0].hs, dongThoa: [thoa[0].hs], traNguon: traNguon(thoa), dieuKien: thoa[0].chiTiet.map(({ fact, op, value, donVi, viTri, chieu }) => ({ fact, op, value, donVi, ...(viTri ? { viTri } : {}), ...(chieu ? { chieu } : {}) })) });
    }
    if (thoa.length >= 2) {
      return kemTl({ checked: true, ketQua: 'TRANH_CAP', tuHs: code.length === 8 ? code : null, dongThoa: thoa.map((d) => d.hs), traNguon: traNguon(thoa) });
    }
    // Nhánh nút tiêu đề trung gian (vd 8539223, 8539294) đã THOA mà mọi dòng có tên dưới nút đó đều TRAI → rơi vào dòng Loại khác của nút đó
    if (nutMap.size > 0 && lkLines.length > 1) {
      for (const [nutId, dgN] of dgNut.entries()) {
        if (dgN.trangThai !== 'THOA') continue;
        const conTrongNut = danhGia.filter((d) => T.chaTang(d.hs) === nutId);
        const lkTrongNut = lkLines.filter((lk) => T.chaTang(lk.hs) === nutId);
        const anhEmTruocNut = danhGia.filter((d) => T.chaTang(d.hs) === T.chaTang(nutId) && d.hs < nutId);
        if (lkTrongNut.length === 1 && conTrongNut.length > 0 && conTrongNut.every((d) => d.trangThai === 'TRAI') && anhEmTruocNut.every((d) => d.trangThai !== 'THOA')) {
          // OZV-420: nút THOA nhưng mọi con có tên TRAI nghĩa là hàng *có thể* thuộc dòng Loại khác của nút — hoặc
          // mô tả thiếu một dữ kiện làm con TRAI oan (981822: `laBoPhan KHONG` của .11 chấm TRÁI vì mô tả không khai
          // "không phải bộ phận", mã đúng là .11 chứ không phải .19). Và nếu có dòng Loại khác anh em TRÙNG TÊN y hệt
          // ở nút khác chưa bị loại thì chọn mã nào cũng là bốc thăm (984922/984925).
          const chan = viSaoKhongChotDuoc(lkTrongNut[0].hs);
          if (chan) return kemTl({ ...tuChoiDoan(chan), traNguon: traNguon([dgN, ...conTrongNut]) });
          return kemTl({ checked: true, ketQua: 'LOAI_KHAC', tuHs: code.length === 8 ? code : null, hs: lkTrongNut[0].hs, traNguon: traNguon([dgN, ...conTrongNut]), lyDo: 'moi-anh-em-co-dieu-kien-va-deu-trai' });
        }
      }
    }
    if (danhGia.every((d) => d.trangThai === 'TRAI')) {
      if (lkLines.length > 1 && nutMap.size > 0 && [...dgNut.values()].every((x) => x.trangThai === 'TRAI')) {
        const lkNgoaiNut = lkLines.filter((lk) => !nutMap.has(T.chaTang(lk.hs)));
        if (lkNgoaiNut.length === 1) {
          const chan = viSaoKhongChotDuoc(lkNgoaiNut[0].hs);
          if (chan) return kemTl({ ...tuChoiDoan(chan), traNguon: traNguon(danhGia) });
          return kemTl({ checked: true, ketQua: 'LOAI_KHAC', tuHs: code.length === 8 ? code : null, hs: lkNgoaiNut[0].hs, traNguon: traNguon(danhGia), lyDo: 'moi-anh-em-co-dieu-kien-va-deu-trai' });
        }
      }
      if (lkLines.length > 1) return { checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: 'nhieu-dong-loai-khac', dongAnhEm: lkLines.map((d) => d.hs) };
      if (lkLines.length === 1) {
        const chan = viSaoKhongChotDuoc(lkLines[0].hs);
        if (chan) return kemTl({ ...tuChoiDoan(chan), traNguon: traNguon(danhGia) });
        return kemTl({ checked: true, ketQua: 'LOAI_KHAC', tuHs: code.length === 8 ? code : null, hs: lkLines[0].hs, traNguon: traNguon(danhGia), lyDo: 'moi-anh-em-co-dieu-kien-va-deu-trai' });
      }
      return { checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: 'phu-dinh-nhung-khong-co-dong-loai-khac' };
    }
    const TV = require('./tu-vung');
    const danhGiaLaHoac = (x, d, c) => {
      if (!x || typeof x !== 'object') return { trangThai: 'CHUA_BIET', tatDinh: false };
      if (laDkCoKieu(x)) {
        let r = DK().danhGiaTuChu(x, productText, d.hs);
        if (
          (x.fact === 'laBoPhan')
          || (!r.tatDinh && x.chieu === 'PHAI_KHONG' && (x.op === 'TEN_LOAI' || x.op === 'CONG_DUNG'))
        ) {
          let tRieng = String(productText || '');
          const goc = x.tuNut || c.tuNut || d.hs;
          let anc = x.fact === 'laBoPhan' ? T.chaTang(goc) : nz(d.hs).slice(0, 6);
          for (let i = 0; anc && i < 8; i += 1) {
            const ten = String(T.nodeOf(anc)?.tenVi || '').replace(/^[-\s–]+/, '').replace(/\s*[:：]\s*$/, '').trim();
            if (ten.length >= 12 && tRieng.includes(ten)) tRieng = tRieng.split(ten).join(' ');
            anc = T.chaTang(anc);
          }
          if (tRieng !== String(productText || '')) {
            r = DK().danhGiaTuChu(x, tRieng, d.hs);
          }
        }
        if (r.tatDinh && r.trangThai === 'CHUA_BIET' && (x.fact === 'duong_kinh' || x.fact === 'duongKinh') && !/đường\s*kính\s*trong/i.test(productText) && ['<=', '<', '>=', '>'].includes(x.op) && khoaCuaFact(x.fact)) {
          const fb = trangThaiMot(x, productText);
          if (fb.trangThai !== 'CHUA_BIET') return { trangThai: fb.trangThai, tatDinh: true };
        }
        return { trangThai: r.trangThai, tatDinh: Boolean(r.tatDinh) };
      }
      if (x.op === 'LA') {
        const co = chatLieuTrong(productText);
        return { trangThai: co.includes(x.value) ? 'THOA' : co.length ? 'TRAI' : 'CHUA_BIET', tatDinh: true };
      }
      return { trangThai: trangThaiMot(x, productText).trangThai, tatDinh: true };
    };
    const dongChuaBiet = danhGia.filter((d) => d.trangThai === 'CHUA_BIET');
    const missing = [];
    const missingByFact = new Map();
    const dongCoMissingTatDinh = [];
    const dongCoMissingTatDinhSet = new Set();
    const dongCoMissingKhongTatDinh = [];
    const dongCoMissingKhongTatDinhSet = new Set();

    const taoMucMissing = (c, lc, khongTatDinh) => {
      // #573: điều kiện có kiểu → câu hỏi lấy từ tu-vung@1 (cauHoi), canThoa bằng lời ngắn; donVi rỗng khi không phải số.
      if ((c.op !== 'HOAC' && c.coKieu) || laDkCoKieu(lc)) {
        let cauHoi = null;
        try { cauHoi = TV.cauHoiCho(lc.fact, 'vi'); } catch { cauHoi = null; }
        if (!cauHoi) return null;
        return { fact: lc.fact, donVi: lc.donVi || '', canThoa: DK().moTaNgan(lc), cauHoi, ...(khongTatDinh ? { khongTatDinh: true } : {}) };
      }
      return { fact: lc.fact, donVi: lc.donVi, canThoa: `${lc.op} ${lc.value}`, ...(khongTatDinh ? { khongTatDinh: true } : {}) };
    };

    const thuThapTu = (dsDong, ghiNguon) => {
      for (const d of dsDong) {
        let dongThemTatDinh = false;
        let dongThemKhongTatDinh = false;
        for (const c of d.chiTiet) {
          if (c.trangThai !== 'CHUA_BIET' || c.khongTatDinh) continue;
          // #1180(3e) + #2700 H-1: điều kiện HOAC bỏ phương án có lá TRAI; các phương án khả dĩ giữ lá CHUA_BIET
          // và gắn cờ khongTatDinh: true khi lá hoặc phương án còn vế không tất định chưa khớp mô tả.
          const leafItems = [];
          if (c.op === 'HOAC' && Array.isArray(c.phuongAn)) {
            for (const alt of c.phuongAn) {
              if (!Array.isArray(alt) || !alt.length) continue;
              const kqAlt = alt.map((lc) => ({ lc, r: danhGiaLaHoac(lc, d, c) }));
              if (kqAlt.some(({ r }) => r.trangThai === 'TRAI')) continue;
              const altKhongTatDinh = kqAlt.some(({ r }) => !r.tatDinh && r.trangThai !== 'THOA');
              for (const { lc, r } of kqAlt) {
                if (r.trangThai === 'CHUA_BIET') {
                  leafItems.push({ lc, khongTatDinh: !r.tatDinh || altKhongTatDinh });
                }
              }
            }
          } else if (c.op !== 'HOAC') {
            leafItems.push({ lc: c, khongTatDinh: false });
          }
          for (const { lc, khongTatDinh } of leafItems) {
            if (!lc || !lc.fact) continue;
            const existed = missingByFact.get(lc.fact);
            if (existed) {
              if (!khongTatDinh && existed.khongTatDinh) {
                const nangCap = taoMucMissing(c, lc, false);
                if (nangCap) Object.assign(existed, nangCap);
                delete existed.khongTatDinh;
                if (ghiNguon) dongThemTatDinh = true;
              }
              continue;
            }
            const item = taoMucMissing(c, lc, khongTatDinh);
            if (!item) continue;
            missing.push(item);
            missingByFact.set(lc.fact, item);
            if (ghiNguon) {
              if (khongTatDinh) dongThemKhongTatDinh = true;
              else dongThemTatDinh = true;
            }
          }
        }
        if (ghiNguon) {
          if (dongThemTatDinh && !dongCoMissingTatDinhSet.has(d)) {
            dongCoMissingTatDinhSet.add(d);
            dongCoMissingTatDinh.push(d);
          } else if (dongThemKhongTatDinh && !dongCoMissingTatDinhSet.has(d) && !dongCoMissingKhongTatDinhSet.has(d)) {
            dongCoMissingKhongTatDinhSet.add(d);
            dongCoMissingKhongTatDinh.push(d);
          }
        }
      }
    };

    thuThapTu(dongChuaBiet, true);
    if (!missing.length) {
      // Fallback sang các dòng còn lại chỉ khi dongChuaBiet không tạo ra mục nào để giữ nguyên ketQua ca cũ;
      // ghiNguon = false để tuyệt đối không đẩy dòng TRAI vào traNguon.
      thuThapTu(danhGia.filter((d) => d.trangThai !== 'CHUA_BIET'), false);
    }
    // #573: chỉ còn vướng điều kiện so chữ không tất định (tên loại / công dụng) → không hỏi lại điều khách đã khai, không chốt.
    if (!missing.length) return { checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: 'ranh-gioi-so-chu-khong-tat-dinh', traNguon: traNguon(dongChuaBiet) };
    const missingXep = [...missing.filter((m) => !m.khongTatDinh), ...missing.filter((m) => m.khongTatDinh)];
    const dongCoMissingKhongTatDinhLoc = dongCoMissingKhongTatDinh.filter((d) => !dongCoMissingTatDinhSet.has(d));
    const daCoNguon = new Set([...dongCoMissingTatDinh, ...dongCoMissingKhongTatDinhLoc]);
    const dongNguon = [
      ...dongCoMissingTatDinh,
      ...dongCoMissingKhongTatDinhLoc,
      ...dongChuaBiet.filter((d) => !daCoNguon.has(d)),
    ];
    return { checked: true, ketQua: 'THIEU_SO_LIEU', tuHs: code.length === 8 ? code : null, missingFacts: missingXep.slice(0, 3), traNguon: traNguon(dongNguon) };
  } catch (err) {
    return { checked: true, ketQua: 'KHONG_THE_CHOT', tuHs: code.length === 8 ? code : null, lyDo: 'loi-noi-bo-chot-dong-8', chiTietLoi: String(err?.message || err) };
  }
}

// ───────────────────────── TÁC ĐỘNG THUẾ của một câu hỏi chốt dòng (#411) ─────────────────────────
// Câu hỏi đặc điểm `fact` (vd duong_kinh) ở phân nhóm 6 của mã quyết định hàng rơi vào dòng nào trong số:
// các dòng 8 số cùng PN6 mà dieuKienSo nhắc tới fact (kể cả vế trong phuongAn của op HOAC) + các dòng
// "Loại khác" cùng PN6 (nơi rơi về khi trái mọi điều kiện). Đọc mfn/acfta của các dòng đó từ tax.json →
// chênh MFN = tiền thuế treo trên câu trả lời, để bên hỏi (ERP "kỷ luật hỏi") xếp câu theo tác động thuế.
// CHỈ TÍNH, không chọn dòng, không đổi thứ tự câu. Số dạng %: lấy số đầu của chuỗi biểu ("25 (NHN: 80)" → 25,
// "15 (-KH, TH)" → 15); "*" / rỗng → null. acftaKhac = mức ACFTA (số đầu, kể cả "không có") khác nhau giữa các dòng.
const soThue = (raw) => { const m = String(raw ?? '').trim().match(/^(\d+(?:[.,]\d+)?)/); return m ? Number(m[1].replace(',', '.')) : null; };
const factsCuaDong = (d) => {
  const out = new Set();
  for (const c of d.dieuKienSo || []) {
    if (c.fact) out.add(c.fact);
    for (const alt of c.phuongAn || []) for (const cc of alt || []) if (cc.fact) out.add(cc.fact);
  }
  return out;
};
/**
 * Tác động thuế của câu hỏi `fact` tại phân nhóm 6 của `hs` (≥ 6 số).
 * @returns {{mfnMin:number|null, mfnMax:number|null, chenh:number|null, acftaKhac:boolean, dong:string[]}|null}
 *          null khi nhóm chưa có sổ tay / phân nhóm chưa có dòng 8 số trong sổ tay.
 */
function tacDongThueDong8({ hs, fact } = {}) {
  const code = nz(hs);
  if (code.length < 6 || !fact) return null;
  const s = loadSoTay(code.slice(0, 4));
  if (!s) return null;
  const s6 = code.slice(0, 6);
  const cungPn6 = (s.dong8 || []).map((d) => ({ ...d, hs: nz(d.hs) })).filter((d) => d.hs.length === 8 && d.hs.slice(0, 6) === s6);
  if (!cungPn6.length) return null;
  let dong = cungPn6.filter((d) => d.loaiKhac || factsCuaDong(d).has(fact));
  if (!dong.some((d) => !d.loaiKhac)) dong = cungPn6; // fact không nằm ở dòng có tên nào → lấy cả phân nhóm
  const coThue = dong.filter((d) => taxData[d.hs]);
  const mfn = coThue.map((d) => soThue(taxData[d.hs].mfn)).filter((v) => v != null);
  const acfta = coThue.map((d) => soThue(taxData[d.hs].acfta));
  const mfnMin = mfn.length ? Math.min(...mfn) : null;
  const mfnMax = mfn.length ? Math.max(...mfn) : null;
  return {
    mfnMin,
    mfnMax,
    chenh: mfnMin == null ? null : Number((mfnMax - mfnMin).toFixed(2)),
    acftaKhac: new Set(acfta.map((v) => (v == null ? 'NA' : String(v)))).size > 1,
    dong: dong.map((d) => d.hs),
  };
}

// ───────────────────────── Cạnh nhóm ↔ nhóm của sổ tay (HS_TIM_TRUOC, lib/tim-truoc.js) ─────────────────────────
// Sổ tay nhóm A ghi "loại trừ sang nhóm B" / "phân biệt: nếu có → B" nhưng sổ tay B thường KHÔNG ghi chiều ngược lại
// (đo 21/11: phần lớn cạnh chỉ có một chiều). Chỉ mục HAI CHIỀU dựng một lần trong RAM từ dữ liệu sẵn có (không ghi tệp):
// A là ứng viên ⇒ mọi B mà sổ tay A trỏ sang HOẶC sổ tay B trỏ sang A đều là "nhóm dễ nhầm".
// Đọc thẳng tệp (không qua cache của loadSoTay) để không giữ toàn bộ 21 MB sổ tay trong RAM.
let _canhSoTay = null;
function canhSoTay() {
  if (_canhSoTay) return _canhSoTay;
  const m = new Map();
  const them = (a, b) => { if (a === b) return; if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); };
  let tep = [];
  try { tep = khoTep.lietKe('so-tay', dataReadPath('so-tay'), { toanCuc: true }).filter((f) => /^\d{4}\.json$/.test(f)); } catch { tep = []; }
  for (const f of tep) {
    const a = f.slice(0, 4);
    let s = null;
    try { s = JSON.parse(khoTep.docTep(`so-tay/${a}.json`, dataReadPath(`so-tay/${a}.json`), { toanCuc: true })); } catch { s = null; }
    if (!s || s.nhom !== a) continue;
    const dich = [...(s.loaiTru || []).map((l) => l?.sangNhom), ...(s.phanBiet || []).flatMap((p) => [p?.neuCo, p?.neuKhong])];
    for (const d of dich) {
      for (const t of String(d || '').split(/[|,;\s]+/)) {
        const b = nz(t).slice(0, 4);
        if (b.length === 4 && nz(t).length >= 4) { them(a, b); them(b, a); }
      }
    }
  }
  _canhSoTay = m;
  return m;
}
/** Các nhóm 4 số nối với h4 qua loaiTru / phanBiet của sổ tay, CẢ HAI CHIỀU (đã sắp xếp; rỗng nếu không có). */
function nhomLienQuanSoTay(h4) {
  return [...(canhSoTay().get(nz(h4).slice(0, 4)) || [])].sort();
}

module.exports = { nhomLienQuanSoTay, soTayMode, loadSoTay, loadRanhGioiDuyet, dong8HieuLuc, soTayBlock, boMucDaIn, soTayGates, chotDong8, danhGiaDong, trangThaiDong8, moTaDieuKienTrai, tacDongThueDong8, giaTriCua, khoaCuaFact, chatLieuTrong, chatLieuRegex, MATERIALS, GIA_CONG_TRUOC, phraseHit, headPhrases, productHead, QUALIFIER, isPartsLine, ownHeadPhrases, qualifierTokens, batTuTraLoiDong8, chamDieuKienDongCoCanCu, khoaCauDong };
