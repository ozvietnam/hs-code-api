/**
 * Cây quan hệ HS 4 → (nhóm một gạch) → 6 → (tiêu đề quốc gia) → 8, dựng lại từ chính biểu thuế (#236).
 *
 * VÌ SAO TỰ DỰNG ĐƯỢC (CEO chốt 11/10/2026: "phải tự định nghĩa"):
 * data/tax.json chỉ có 11.871 dòng LÁ 8 số; mọi dòng tiêu đề trung gian (kết thúc ":") đã bị lược lúc nhập.
 * Nhưng cấu trúc KHÔNG mất, vì mã số mang nó:
 *   - chữ số 5–6 là phân nhóm WCO. Quy ước HS: `xxxx.x0` là phân nhóm MỘT gạch (con trực tiếp của nhóm);
 *     `xxxx.xy` (y≠0) là phân nhóm HAI gạch, nằm dưới nhóm một gạch `xxxx.x` (không có mã riêng); `xxxx.00` = nhóm
 *     không chia. Kiểm trên biểu thuế 2026: 5.700/5.784 phân nhóm khớp; lệch là chương 98 (chương riêng VN) và
 *     vài dòng mất gạch trong dữ liệu — cả hai vẫn đặt đúng chỗ nhờ chữ số.
 *   - chữ số 7 là cấp quốc gia thứ nhất: `…z0` là dòng lá; `…z1..9` nằm dưới một tiêu đề quốc gia `xxxxxxz`
 *     (tên bị lược; z = 9 theo quy ước AHTN gần như luôn là "Loại khác:").
 *   - chữ số 8 là cấp quốc gia thứ hai (lá).
 *   - trên nhóm: chữ số 1–2 là chương; phần lấy từ data/hs-sections.json.
 * CEO chốt 11/10/2026: quan hệ ĂN THẲNG VÀO SỐ. Số gạch chỉ là TẦNG HIỂN THỊ (ghi lại ở `gach` để in), KHÔNG là căn cứ
 * cấu trúc: không lần ngược lên dòng ít gạch hơn (cạm bẫy ở lib/hs-breadcrumb.js: 85041000 bị gán làm cha của
 * 85044090), không gom nhóm theo gạch khi gạch sâu hơn chữ số (85043121/22 và 85043123/24/29 đều là anh em dưới
 * 8504312). Chỗ gạch lệch với chữ số chỉ ghi vào `anomalies` làm ghi chú chất lượng dữ liệu.
 *
 * Nút ảo (tiêu đề bị lược) có `suyRa: true`; tên tiếng Anh của nhóm/phân nhóm lấy nguyên văn từ
 * data/wco-hs-international.csv. Không bịa tên: nơi nào không có nguồn thì để null, phạm vi được định nghĩa bằng
 * quan hệ (cha trừ anh em) — xem loaiKhacOf().
 *
 * 12/10/2026 — TÊN NGUYÊN VĂN TỪ BIỂU THUẾ TỔNG CỤC (data/bieu-thue/<phiên bản>/ten-nut.json, skill bieu-thue-xnk):
 * dòng tiêu đề không mã của biểu ("- Máy biến điện sử dụng điện môi lỏng:") được nối vào nút mà tập lá dưới tiêu đề
 * khớp đúng tập lá của nút (`doTinCay: KHOP_TAP`) → `tenVi`/`tenEn` của nút ảo và của phân nhóm 6 số (vốn chỉ có tên
 * WCO tiếng Anh), kèm `tenNguon: "bieu-thue@2026.04.05"`. `suyRa` vẫn true (cấu trúc suy từ chữ số); chỉ tên là có nguồn.
 * Tiêu đề chỉ khớp tiền tố (TIEN_TO) ghi ở `tenViNghi`, không dùng làm tên.
 */
const { readFileSync } = require('fs');
const { join } = require('path');
const { taxData } = require('./data');
const { indentationLevel } = require('./gir-specificity');

let cache = null;

const digits = (v) => String(v == null ? '' : v).replace(/\D/g, '');
const stripDashes = (vn) => String(vn || '').replace(/^[-\s]+/, '').trim();
/** "Loại khác" TRẦN (có thể kèm "(SEN)") — dòng dư kết thúc nhóm anh em. "Loại khác, dùng cho…" là dòng dư CÓ ĐIỀU KIỆN, không tính. */
const isBareOther = (vn) => /^lo[aạ]i kh[aá]c\s*(\(SEN\))?\s*$/i.test(stripDashes(vn));
const isOther = (vn) => /^lo[aạ]i kh[aá]c\b/i.test(stripDashes(vn));

function parseCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

function wcoNames() {
  const m = new Map();
  try {
    const lines = readFileSync(join(__dirname, '..', 'data', 'wco-hs-international.csv'), 'utf8').split('\n');
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const [, code, desc] = parseCsvLine(lines[i]);
      if (code) m.set(code.trim(), (desc || '').trim());
    }
  } catch { /* thiếu tệp → chỉ không có tên tiếng Anh */ }
  return m;
}

/** Tên tiếng Việt của chương từ dòng đầu chú giải chương ("Chương 85: Máy điện…"). */
function chapterNamesVi() {
  const m = new Map();
  try {
    const cg = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'chu-giai-chuong.json'), 'utf8'));
    for (const [ch, v] of Object.entries(cg)) {
      const first = String(v?.chuong || '').split('\n')[0];
      const t = first.match(/^Chương\s*\d+\s*[:.\-–]\s*(.+)$/i);
      if (t) m.set(String(ch).padStart(2, '0'), t[1].trim());
    }
  } catch { /* thiếu tệp → không có tên tiếng Việt chương */ }
  return m;
}

function sections() {
  try { return JSON.parse(readFileSync(join(__dirname, '..', 'data', 'hs-sections.json'), 'utf8')).sections || []; } catch { return []; }
}

/** Tên tiếng Việt của nhóm 4 số và nhóm một gạch 5 số: nguyên văn biểu thuế (data/luat-goc/bieu.jsonl, nút `bieu:<4 hoặc 5 số>`), bỏ dấu chú thích "(1)", "(*)", "(SEN)". */
function headingNamesVi() {
  const m = new Map();
  try {
    for (const dong of readFileSync(join(__dirname, '..', 'data', 'luat-goc', 'bieu.jsonl'), 'utf8').split('\n')) {
      const id = /^\{"id": ?"bieu:(\d{4,5})"/.exec(dong);
      if (!id) continue;
      const t = String(JSON.parse(dong).nguyenVan || '').replace(/\s*\((?:\d|\*|\s*SEN\s*)\)/g, '').replace(/\s+/g, ' ').replace(/\.\s*$/, '').trim();
      if (t) m.set(id[1], t);
    }
  } catch { /* thiếu tệp → không có tên tiếng Việt nhóm */ }
  return m;
}

/** Tên nút từ biểu thuế Tổng cục (phiên bản mới nhất trong data/bieu-thue). Thiếu → Map rỗng, cây vẫn dựng. */
function bieuThueNames() {
  const out = { ver: null, ten: new Map(), tenMa: new Map() };
  try {
    const { dataReadPath } = require('./data-paths');
    const { readdirSync, existsSync } = require('fs');
    const ver = readdirSync(dataReadPath('bieu-thue')).filter((d) => /^\d{4}\.\d{2}\.\d{2}$/.test(d) && existsSync(dataReadPath('bieu-thue', d, 'ten-nut.json'))).sort().pop();
    if (!ver) return out;
    const j = JSON.parse(readFileSync(dataReadPath('bieu-thue', ver, 'ten-nut.json'), 'utf8'));
    out.ver = ver;
    for (const [id, v] of Object.entries(j.ten || {})) out.ten.set(id, v);
    for (const [id, v] of Object.entries(j.tenMa || {})) out.tenMa.set(id, v);
  } catch { /* chưa có biểu thuế đã trích → không có tên */ }
  return out;
}
const boHaiCham = (t) => String(t || '').replace(/\s*[:：]\s*$/, '').trim();

function build() {
  const wco = wcoNames();
  const chVi = chapterNamesVi();
  const h4Vi = headingNamesVi();
  const nodes = new Map();
  const anomalies = [];
  const mk = (id, extra) => { const n = { id, children: [], ...extra }; nodes.set(id, n); return n; };
  const ensure = (id, make) => nodes.get(id) || make();
  const attach = (child, parentId) => { child.parent = parentId; nodes.get(parentId).children.push(child.id); };

  // Phần (I…XXI) → chương (2 số): khung trên của cây, từ data/hs-sections.json + chú giải chương.
  const sectionOfChapter = new Map();
  for (const sec of sections()) {
    const id = `P:${sec.code}`;
    mk(id, { cap: 'PHAN', depth: -2, parent: null, tenVi: sec.titleVi || null, tenEn: null, suyRa: false, ma: sec.code });
    for (const ch of sec.chapters || []) sectionOfChapter.set(String(ch).padStart(2, '0'), id);
  }

  const codes = Object.keys(taxData).filter((c) => /^\d{8}$/.test(c)).sort();
  // Nhóm một gạch `xxxxx` chỉ tồn tại khi có phân nhóm hai gạch `xxxxxy` (y≠0).
  for (const c of codes) {
    const ch2 = c.slice(0, 2); const h4 = c.slice(0, 4); const s6 = c.slice(0, 6); const g5 = c.slice(0, 5);
    const z6 = c[5]; const z7 = c[6]; const z8 = c[7];
    ensure(ch2, () => { const n = mk(ch2, { cap: 2, depth: -1, parent: null, tenEn: wco.get(ch2) || null, tenVi: chVi.get(ch2) || null, suyRa: false }); const p = sectionOfChapter.get(ch2); if (p) attach(n, p); return n; });
    ensure(h4, () => { const n = mk(h4, { cap: 4, depth: 0, tenEn: wco.get(h4) || null, tenVi: h4Vi.get(h4) || null, suyRa: false }); attach(n, ch2); return n; });
    // ── cấp 6 (WCO): độ sâu và cha của phân nhóm theo quy ước chữ số ──
    const khongChia = s6 === `${h4}00`;
    const d6 = khongChia ? 0 : z6 === '0' ? 1 : 2;
    let cha6 = h4;
    if (d6 === 2) cha6 = ensure(g5, () => { const n = mk(g5, { cap: 'NHOM_MOT_GACH', depth: 1, tenEn: null, tenVi: null, suyRa: true }); attach(n, h4); return n; }).id;
    const vn = taxData[c].vn;
    const d = indentationLevel(vn);
    const leaf = mk(c, { cap: 8, tenVi: stripDashes(vn), gach: d, loaiKhac: isOther(vn), loaiKhacTran: isBareOther(vn), suyRa: false });
    // ── cấp quốc gia ──
    if (z7 === '0' && z8 === '0') {
      // Một dòng duy nhất: lá CHÍNH LÀ phân nhóm 6 số (hoặc nhóm không chia). Không tạo nút 6 số riêng; mã 6 số
      // trỏ thẳng vào lá (nodeOf('853932') → 85393200).
      leaf.depth = d6; leaf.laPhanNhom = khongChia ? h4 : s6; leaf.tenEn = wco.get(s6) || null;
      attach(leaf, cha6);
      if (!khongChia) nodes.set(s6, leaf);
      if (d !== d6) anomalies.push({ ma: c, loai: 'gach-lech', gach: d, mongDoi: d6 });
      continue;
    }
    let p6;
    if (khongChia) p6 = nodes.get(h4);
    else {
      p6 = ensure(s6, () => { const n = mk(s6, { cap: 6, depth: d6, tenEn: wco.get(s6) || null, tenVi: null, suyRa: false }); attach(n, cha6); return n; });
      if (p6.cap === 8) anomalies.push({ ma: c, loai: 'phan-nhom-vua-la-vua-cha', phanNhom: s6 }); // xxxxxx00 lẫn xxxxxxz…
    }
    const expect = z8 === '0' ? d6 + 1 : d6 + 2;
    if (z8 === '0') {
      // dòng lá cấp quốc gia thứ nhất (chữ số 7 là của chính nó)
      leaf.depth = d6 + 1; attach(leaf, p6.id);
    } else {
      const h7 = c.slice(0, 7);
      const hdr = ensure(h7, () => { const n = mk(h7, { cap: 'TIEU_DE_QG', depth: d6 + 1, tenEn: null, tenVi: null, suyRa: true, nghiLoaiKhac: z7 === '9' }); attach(n, p6.id); return n; });
      leaf.depth = d6 + 2; attach(leaf, hdr.id);
    }
    // Gạch chỉ là tầng hiển thị; lệch với chữ số → ghi chú chất lượng dữ liệu, không đổi cấu trúc.
    if (d !== expect) anomalies.push({ ma: c, loai: 'gach-lech', gach: d, mongDoi: expect });
  }
  // Tên nguyên văn từ biểu thuế cho nút ảo + phân nhóm 6 số (chỉ khi tập lá khớp đúng).
  const bt = bieuThueNames();
  for (const [id, v] of bt.ten) {
    const n = nodes.get(id); if (!n || n.id !== id) continue;
    const dich = n.suyRa || (n.cap === 6 && !n.tenVi);
    if (!dich) continue;
    if (v.doTinCay === 'KHOP_TAP') { n.tenVi = boHaiCham(v.tenVi) || n.tenVi; if (!n.tenEn && v.tenEn) n.tenEn = boHaiCham(v.tenEn); n.tenNguon = `bieu-thue@${bt.ver}`; if (typeof v.gach === 'number') n.gachTen = v.gach; }
    else if (!n.tenVi) n.tenViNghi = boHaiCham(v.tenVi);
  }
  // Nhóm một gạch mà ten-nut.json không nối được tên (nay chỉ còn 85235 "Phương tiện lưu trữ thông tin bán dẫn"): lấy tên ở kho luật, để riêng ở `tenLuat`
  // cho câu hỏi khách. Không ghi vào `tenVi` vì bước chọn phân nhóm 6 số (lib/do-thi/tieu-chi-6.js) và sổ tay cũng đọc `tenVi`: đổi ở đó là đổi cách ra mã.
  for (const n of nodes.values()) if (n.cap === 'NHOM_MOT_GACH' && !n.tenVi && h4Vi.has(n.id)) n.tenLuat = boHaiCham(stripDashes(h4Vi.get(n.id)));
  // #725 lỗi 29: phân nhóm 6 số có DÒNG MÃ riêng trong sheet chính ("845611 - - Hoạt động bằng tia laser:") — tên theo chính
  // mã đó (KHOP_MA). Trước đây chỉ nối tiêu đề không mã → 987/2.035 phân nhóm chỉ có tên WCO tiếng Anh. Tên theo mã ĐÈ tên
  // khớp-tập: khớp-tập của phân nhóm phần lớn lấy từ sheet phụ (VNCU, AC — danh mục cũ) và sai ở 11 phân nhóm (vd 852351
  // "Phương tiện lưu trữ thông tin bán dẫn" của AHTN cũ thay vì "Các thiết bị lưu trữ bền vững, thể rắn" của biểu hiện hành).
  for (const [id, v] of bt.tenMa) {
    const n = nodes.get(id); if (!n || n.id !== id || ![4, 6].includes(n.cap)) continue;
    // Nhóm 4 số đã có tên từ headingNamesVi. Chương 98 (biện pháp riêng của Việt Nam, NĐ 26/2023/NĐ-CP Mục II) lấy theo dòng mã
    // 98xx của biểu và ghi `tenNguon`, vì tên đó là căn cứ phạm vi của nhóm (#1109).
    if (n.cap === 4 && !n.id.startsWith('98')) continue;
    const ten = boHaiCham(stripDashes(v.tenVi)).replace(/\.\s*$/, ''); if (!ten) continue;
    n.tenVi = ten; n.tenNguon = `bieu-thue@${bt.ver}`;
  }
  // 07/11/2026 (#1109, 984935/984913): phân nhóm Chương 98 không có dòng mã riêng — tên là tiêu đề không mã phủ ĐÚNG mọi lá của
  // nó (lib/ho-so/tang-khong-ma.js#tieuDeTrongPhanNhom gắn khopTap = pn6, đã áp hiệu chỉnh gạch có căn cứ).
  try {
    const TKM = require('./ho-so/tang-khong-ma');
    for (const n of nodes.values()) {
      if (n.cap !== 6 || n.tenVi || !String(n.id).startsWith('98')) continue;
      const x = TKM.tieuDeTrongPhanNhom(n.id).find((y) => y.khopTap === n.id);
      const ten = x && boHaiCham(stripDashes(x.chu)).replace(/\.\s*$/, '');
      if (ten) { n.tenVi = ten; n.tenNguon = `bieu-thue@${bt.ver}`; }
    }
  } catch { /* thiếu biểu thuế đã trích */ }
  return { nodes, anomalies, codes, bieuThue: bt.ver };
}

function tree() { return (cache ||= build()); }
function reset() { cache = null; tangCache = new Map(); }

/**
 * Nút theo mã (2/4/5/6/7/8 số hoặc id nút ảo), hoặc null. Mã WCO viết đủ 6 số cho nhóm không chia (`xxxx00`, vd ý kiến
 * WCO 160100) trỏ về nhóm 4 số; mã 5 số `xxxxx` của phân nhóm một gạch viết tắt (`xxxxx0`) trỏ về phân nhóm đó.
 */
function nodeOf(code) {
  const t = tree();
  if (laIdTang(code)) return tangCua(chuanMa(code).split('~')[0]).nut.get(chuanMa(code)) || null;
  if (t.nodes.has(code)) return t.nodes.get(code);
  const d = digits(code);
  if (t.nodes.has(d)) return t.nodes.get(d);
  if (d.length === 6 && d.endsWith('00')) return t.nodes.get(d.slice(0, 4)) || null;
  if (d.length === 5 && t.nodes.has(`${d}0`)) return t.nodes.get(`${d}0`);
  return null;
}

/** Chuỗi tổ tiên từ phần → chương → nhóm 4 số … xuống tới cha trực tiếp. */
function ancestorsOf(code) {
  const t = tree(); const out = []; let n = nodeOf(code);
  while (n && n.parent) { n = t.nodes.get(n.parent); if (n) out.unshift(n); }
  return out;
}

/** Anh em (cùng cha), không gồm chính nó. */
function siblingsOf(code) {
  const t = tree(); const n = nodeOf(code);
  if (!n || !n.parent) return [];
  return t.nodes.get(n.parent).children.filter((id) => id !== n.id).map((id) => t.nodes.get(id));
}

/** Tiêu đề (không phải dòng lá) có tên là "Loại khác…" (trần hoặc có vế điều kiện). */
const laTieuDeLoaiKhac = (x) => Boolean(x) && x.cap !== 8 && Boolean(x.tenVi) && isOther(x.tenVi);
/** Tiêu đề có tên mà là "phần còn lại có tên" ("Van plastic khác", "Động cơ khác") — vẫn ngầm trừ anh em đứng cùng tầng. */
const laTieuDePhanConLai = (x) => Boolean(x) && x.cap !== 8 && Boolean(x.tenVi) && !isOther(x.tenVi) && /(^|[\s,(])kh[aá]c(?=$|[\s,:;)])/i.test(stripDashes(x.tenVi));
const squashTenNut = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Dấu hiệu cây đã GỘP NHÁNH ở một tầng (cấu trúc chữ số lệch cấu trúc gạch của biểu, vd 8481807 gộp "Van bi:" 71–72 với
 * "Van cổng …:" 73–77 khi chưa có lớp tầng): tên dòng anh em trùng nhau, ≥ 2 dòng "Loại khác" trần, số gạch của các dòng
 * anh em khác nhau. Trả [] khi tầng sạch.
 */
function dauHieuGopNhanh(kids) {
  const la = kids.filter((x) => x && x.cap === 8);
  const out = [];
  const theoTen = new Map();
  for (const x of la) if (!x.loaiKhac) { const k = squashTenNut(x.tenVi); theoTen.set(k, [...(theoTen.get(k) || []), x.id]); }
  const trung = [...theoTen.values()].filter((ids) => ids.length > 1);
  if (trung.length) out.push({ loai: 'TEN_ANH_EM_TRUNG', ma: trung.flat() });
  const tran = la.filter((x) => x.loaiKhacTran).map((x) => x.id);
  if (tran.length >= 2) out.push({ loai: 'NHIEU_DONG_LOAI_KHAC_TRAN', ma: tran });
  const gach = [...new Set(la.map((x) => x.gach).filter((g) => Number.isFinite(g)))];
  if (gach.length > 1) out.push({ loai: 'GACH_LECH', gach: gach.sort() });
  return out;
}

/**
 * Định nghĩa dòng "Loại khác" bằng quan hệ, theo đúng cấu trúc gạch của biểu (LỚP TẦNG: chaTang/conTang — tiêu đề không mã
 * có tên của biểu thuế chen vào, nhóm chữ số không tên được làm trong suốt; phân nhóm không có tầng thì lớp tầng ≡ cây theo
 * chữ số). Đi từ dòng lên tới tổ tiên không suy ra (phân nhóm WCO / nhóm). Ở mỗi tầng, nút `cur` trên đường đi:
 *   - `cur` là "Loại khác" (dòng, hoặc tiêu đề "Loại khác…")  → TRỪ mọi anh em có tên của `cur` (`tru`); tiêu đề
 *     "Loại khác, <vế>" thêm vế làm điều kiện khẳng định (`dieuKienTieuDe`).
 *   - `cur` là tiêu đề CÓ TÊN (tên nguyên văn biểu thuế)        → điều kiện KHẲNG ĐỊNH (`dieuKienTieuDe`), KHÔNG trừ anh em của
 *     nó (anh em đã tách bằng chính tên tiêu đề). Trước #725 vòng leo bỏ qua tên này: 85044019 mất điều kiện tiêu đề 8504401
 *     "Dùng cho các máy xử lý dữ liệu tự động … và thiết bị viễn thông" và bị "trừ" oan 85044020/30/40; 84818059 (dưới
 *     8481805 "Van và vòi có khoang pha trộn") bị "trừ" 84818011/13 "Bằng đồng" của nhánh van săm.
 *     Tiêu đề "phần còn lại có tên" ("Van plastic khác") vừa là điều kiện vừa trừ anh em cùng tầng.
 *   - `cur` là tiêu đề BỊ LƯỢC TÊN                               → không biết là "Loại khác" hay có nội dung: vẫn liệt anh em
 *     (`tru`, hướng an toàn) nhưng `dinhNghiaDuoc: false`, lý do TIEU_DE_BI_LUOC_TEN.
 * `dinhNghiaDuoc` false (kèm `lyDoKhongDinhNghia[]`) khi: không có tổ tiên có tên; trừ một dòng "Loại khác, …" có điều kiện;
 * tiêu đề bị lược tên trên đường đi; tầng có dấu hiệu gộp nhánh (dauHieuGopNhanh); tầng không mã của biểu đặt không được
 * (KHONG_DAT) mà chạm dòng này hoặc dòng bị trừ.
 *
 * `anhEmCoTen` CHỈ là tầng gần nhất (anh em cùng cha) — giữ cho hợp đồng cũ. Phạm vi ĐỦ = `toTienCoTen` ∩ `dieuKienTieuDe`
 * TRỪ `truDayDu` (mọi nút bị trừ ở MỌI tầng của `chuoi`, tầng gần trước). Vd 39269099: tầng tiêu đề 3926909 trừ 39269091–93,
 * tầng 6 số 392690 trừ thêm 39269010, 39269020, 3926903, 3926904, 3926905, 39269060, 3926908. Nơi mô tả phạm vi "Loại khác"
 * phải dùng `truDayDu` / `chuoi` (hoặc namedExclusionLeaves) + `dieuKienTieuDe`, không chỉ `anhEmCoTen`.
 * Id trong `chuoi`/`tru`/`cha` có thể là id tầng `<pn6>~r<dòng>` (T.nodeOf đọc được).
 * @returns {null|{ma, cha, anhEmCoTen: string[], truDayDu: string[], chuoi: Array<{nut, cap, tru: string[], phaiThuoc?: string, phanConLai?: true}>,
 *   dieuKienTieuDe: Array<{nut, tenVi, tenNguon?, loai: 'TIEU_DE_CO_TEN'|'LOAI_KHAC_CO_VE'|'PHAN_CON_LAI_CO_TEN'}>, toTienCoTen,
 *   dinhNghiaDuoc: boolean, lyDoKhongDinhNghia?: Array<{loai, nut?, ma?, chiTiet?}>}}
 */
function loaiKhacOf(code) {
  const n = nodeOf(code);
  if (!n || n.cap !== 8 || !n.loaiKhac) return null;
  const chuoi = []; const dieuKienTieuDe = []; const lyDo = [];
  let cur = n; let coTen = null;
  const laConLaiTranLa = (id) => { const x = nodeOf(id); return Boolean(x) && x.cap === 8 && x.loaiKhacTran; };
  for (let buoc = 0; buoc < 16; buoc += 1) {
    const pid = chaTang(cur.id);
    const p = pid ? nodeOf(pid) : null;
    if (!p) break;
    const kids = conTang(p.id);
    const truAnhEm = () => kids.filter((id) => id !== cur.id && !laConLaiTranLa(id));
    const dk = (loai) => dieuKienTieuDe.push({ nut: cur.id, tenVi: cur.tenVi, ...(cur.tenNguon ? { tenNguon: cur.tenNguon } : {}), loai });
    let tru; const them = {};
    if (cur === n || laTieuDeLoaiKhac(cur)) {
      tru = truAnhEm();
      if (cur !== n && !isBareOther(String(cur.tenVi).replace(/\s*[:：]\s*$/, ''))) dk('LOAI_KHAC_CO_VE');
    } else if (!cur.tenVi) {
      tru = truAnhEm();
      lyDo.push({ loai: 'TIEU_DE_BI_LUOC_TEN', nut: cur.id, chiTiet: `Tiêu đề ${cur.id} không có tên trong biểu thuế đã trích — không biết là "Loại khác" hay tiêu đề có nội dung${cur.nghiLoaiKhac ? ' (chữ số 9 gợi ý "Loại khác:", chưa chắc)' : ''}` });
    } else if (laTieuDePhanConLai(cur)) {
      tru = truAnhEm(); dk('PHAN_CON_LAI_CO_TEN'); them.phaiThuoc = cur.id; them.phanConLai = true;
    } else {
      tru = []; dk('TIEU_DE_CO_TEN'); them.phaiThuoc = cur.id;
    }
    if (tru.length) {
      const g = dauHieuGopNhanh(kids.map((id) => nodeOf(id)));
      for (const x of g) lyDo.push({ ...x, nut: p.id, chiTiet: `Tầng ${p.id}: ${x.loai === 'TEN_ANH_EM_TRUNG' ? `dòng anh em trùng tên (${x.ma.join(', ')})` : x.loai === 'NHIEU_DONG_LOAI_KHAC_TRAN' ? `nhiều dòng "Loại khác" trần (${x.ma.join(', ')})` : `số gạch các dòng anh em khác nhau (${x.gach.join('/')})`} — nghi cây gộp hai nhánh của biểu` });
    }
    chuoi.push({ nut: p.id, cap: p.cap, tru, ...them });
    if (!p.suyRa) { coTen = p; break; }
    cur = p;
  }
  const anhEmCoTen = chuoi.length ? chuoi[0].tru : [];
  const truDayDu = [...new Set(chuoi.flatMap((c) => c.tru))];
  if (!coTen) lyDo.push({ loai: 'KHONG_CO_TO_TIEN_CO_TEN' });
  // Trừ một dòng "Loại khác, …" có điều kiện chưa phân tích ⇒ phạm vi không định nghĩa được bằng máy (Đợt 0A: xét MỌI tầng).
  const lkCoDk = truDayDu.filter((id) => { const s = nodeOf(id); return s && s.cap === 8 && s.loaiKhac; });
  if (lkCoDk.length) lyDo.push({ loai: 'TRU_DONG_LOAI_KHAC_CO_DIEU_KIEN', ma: lkCoDk });
  // Tầng không mã của biểu đặt không được vào lớp tầng (KHONG_DAT) mà chạm dòng này / dòng bị trừ ⇒ cấu trúc chưa chắc.
  const pn6 = n.id.slice(0, 6);
  const v = tangCua(pn6);
  if (v.khongDat.length) {
    const lienQuan = new Set([n.id, ...truDayDu.flatMap((id) => laCuaTang(id))]);
    for (const x of v.khongDat) if (x.dongDuoi.some((h) => lienQuan.has(h))) lyDo.push({ loai: 'TANG_KHONG_MA_KHONG_DAT', nut: `${pn6}~r${x.r}`, chiTiet: `Tiêu đề không mã "${stripDashes(x.chu)}" (biểu thuế r${x.r}) không đặt được vào cây (${x.lyDo})` });
  }
  const dinhNghiaDuoc = lyDo.length === 0;
  return { ma: n.id, cha: chuoi.length ? chuoi[0].nut : n.parent, anhEmCoTen, truDayDu, chuoi, dieuKienTieuDe, toTienCoTen: coTen ? coTen.id : null, dinhNghiaDuoc, ...(lyDo.length ? { lyDoKhongDinhNghia: lyDo } : {}) };
}

/** Lá 8 số bên trong một nút theo lớp tầng (lá → chính nó). */
function laCuaTang(id) {
  const x = nodeOf(id);
  if (!x) return [];
  if (x.cap === 8) return [x.id];
  return conTang(x.id).flatMap(laCuaTang);
}

/**
 * Tiêu đề CÓ TÊN (theo lớp tầng) nằm giữa nút `tren` (không gồm) và dòng `hs` (không gồm), ngoài trước — điều kiện mà dòng anh
 * em bị trừ mang theo từ tầng cha của nó (85365051 "Dòng điện dưới 16 A" nằm dưới 8536505 "Công tắc điện tử …").
 * Mỗi mục {id, tenVi, loai: 'TIEU_DE_CO_TEN'|'LOAI_KHAC_CO_VE'|'LOAI_KHAC'|'BI_LUOC_TEN'}.
 */
function tieuDeGiua(hs, tren) {
  const out = [];
  let id = chaTang(hs);
  for (let k = 0; id && id !== tren && k < 16; k += 1) {
    const x = nodeOf(id);
    if (!x || x.cap === 6 || x.cap === 4 || !x.suyRa) break;
    const loai = !x.tenVi ? 'BI_LUOC_TEN' : laTieuDeLoaiKhac(x) ? (isBareOther(String(x.tenVi).replace(/\s*[:：]\s*$/, '')) ? 'LOAI_KHAC' : 'LOAI_KHAC_CO_VE') : 'TIEU_DE_CO_TEN';
    out.unshift({ id: x.id, tenVi: x.tenVi || null, loai });
    id = chaTang(id);
  }
  return out;
}

/** Nhãn một nút để in cho người đọc (breadcrumb, /api/tree, mẫu duyệt). Tên bị lược thì nói rõ, không bịa. */
function labelOf(n) {
  if (!n) return '';
  if (n.cap === 'PHAN') return `Phần ${n.ma}: ${n.tenVi || ''}`.trim();
  if (n.cap === 2) return n.tenVi || n.tenEn ? `Chương ${n.id}: ${n.tenVi || n.tenEn}` : `Chương ${n.id}`;
  if (n.cap === 4) return n.tenVi || n.tenEn ? `Nhóm ${n.id}: ${n.tenVi || n.tenEn}` : `Nhóm ${n.id}`;
  if (n.cap === 6) return n.tenVi || n.tenEn ? `Phân nhóm ${n.id}: ${n.tenVi || n.tenEn}` : `Phân nhóm ${n.id}`;
  if (n.cap === 8) return `${n.id}: ${n.tenVi || ''}`.trim();
  if (n.cap === 'NHOM_MOT_GACH') return n.tenVi ? `Nhóm con ${n.id}: ${n.tenVi}` : `Nhóm con ${n.id} (một gạch, tên bị lược)`;
  if (n.cap === 'TANG_KHONG_MA') return `Tiêu đề không mã ${n.id}: ${n.tenVi}`;
  return n.tenVi ? `Tiêu đề ${n.id}: ${n.tenVi}` : `Tiêu đề ${n.id} (tên bị lược${n.nghiLoaiKhac ? ', nghi "Loại khác:"' : ''})`;
}

/**
 * Dòng lá CÓ TÊN anh em của một mã, dùng để loại trừ: lá cùng cha, bỏ "Loại khác" trần; anh em là tiêu đề (nhóm con)
 * thì mở ra lấy mọi dòng lá bên trong. Dùng cho bộ loại trừ "Loại khác" và khối giải trình trong sổ tay lúc chạy.
 */
function namedSiblingLeaves(code) {
  const t = tree(); const n = nodeOf(code);
  if (!n) return [];
  const out = [];
  const walk = (id) => { const x = t.nodes.get(id); if (!x) return; if (x.cap === 8) { if (!x.loaiKhacTran && x.id !== n.id) out.push(x.id); return; } x.children.forEach(walk); };
  for (const sib of siblingsOf(code)) walk(sib.id);
  return out;
}

/**
 * Dòng lá CÓ TÊN nằm trong phần bị TRỪ khỏi phạm vi một dòng "Loại khác", theo TỪNG TẦNG của loaiKhacOf().chuoi (tầng
 * gần nhất trước): [{nut, cap, la: string[]}]. Nút bị trừ là tiêu đề thì mở ra lấy mọi lá có tên bên trong (bỏ "Loại
 * khác" trần — không có tên để đối chiếu). Không phải dòng "Loại khác" → [].
 */
function exclusionLeavesByTier(code) {
  const lk = loaiKhacOf(code);
  if (!lk) return [];
  const seen = new Set();
  return lk.chuoi.map((c) => {
    const la = [];
    // Theo lớp tầng (nút bị trừ có thể là tầng không mã `<pn6>~r<dòng>`).
    const walk = (id) => { const x = nodeOf(id); if (!x) return; if (x.cap === 8) { if (!x.loaiKhacTran && x.id !== lk.ma && !seen.has(x.id)) { seen.add(x.id); la.push(x.id); } return; } conTang(x.id).forEach(walk); };
    c.tru.forEach(walk);
    return { nut: c.nut, cap: c.cap, la };
  });
}

/**
 * Như namedSiblingLeaves nhưng với dòng "Loại khác" thì lấy ĐỦ MỌI TẦNG phủ định (tầng gần trước) — tập dòng có tên mà
 * hàng phải KHÔNG thuộc thì mới giữ được mã "Loại khác". Mã không phải "Loại khác" → namedSiblingLeaves (y như cũ).
 */
function namedExclusionLeaves(code) {
  const n = nodeOf(code);
  if (!n || n.cap !== 8 || !n.loaiKhac) return namedSiblingLeaves(code);
  return exclusionLeavesByTier(code).flatMap((g) => g.la);
}

/** Thống kê để báo cáo/kiểm: mọi lá có đường về nhóm; nút ảo nào cũng có con. */
function stats() {
  const t = tree(); const s = { la: 0, phan: 0, chuong: 0, nhom4: 0, nhomMotGach: 0, phanNhom6: 0, tieuDeQg: 0, nghiLoaiKhac: 0, loaiKhac: 0, loaiKhacTran: 0, loaiKhacDinhNghiaDuoc: 0, nutAoKhongCon: 0, laKhongVeNhom: 0, batThuong: t.anomalies.length, bieuThue: t.bieuThue || null, nutAoCoTen: 0, phanNhom6CoTenVi: 0 };
  for (const n of new Set(t.nodes.values())) { // Set: mã 6 số trỏ vào lá là bí danh, không đếm hai lần
    if (n.suyRa && n.tenVi) s.nutAoCoTen++;
    if (n.cap === 6 && n.tenVi) s.phanNhom6CoTenVi++;
    if (n.cap === 8) { s.la++; if (n.loaiKhac) { s.loaiKhac++; if (n.loaiKhacTran) s.loaiKhacTran++; if (loaiKhacOf(n.id)?.dinhNghiaDuoc) s.loaiKhacDinhNghiaDuoc++; } const a = ancestorsOf(n.id); if (!a.some((x) => x.cap === 4)) s.laKhongVeNhom++; }
    else if (n.cap === 4) s.nhom4++;
    else if (n.cap === 2) s.chuong++;
    else if (n.cap === 'PHAN') s.phan++;
    else if (n.cap === 6) s.phanNhom6++;
    else if (n.cap === 'NHOM_MOT_GACH') s.nhomMotGach++;
    else if (n.cap === 'TIEU_DE_QG') { s.tieuDeQg++; if (n.nghiLoaiKhac) s.nghiLoaiKhac++; }
    if (n.suyRa && !n.children.length) s.nutAoKhongCon++;
  }
  return s;
}

/** Nhãn một nút trong bản in cây (render / renderTang). */
function nhanIn(n) {
  if (n.cap === 'PHAN') return `PHẦN ${n.ma}${n.tenVi ? ` — ${n.tenVi}` : ''}`;
  if (n.cap === 2) return `CHƯƠNG ${n.id}${n.tenVi ? ` — ${n.tenVi}` : n.tenEn ? ` — ${n.tenEn}` : ''}`;
  if (n.cap === 4) return `NHÓM ${n.id}${n.tenVi ? ` — ${n.tenVi}` : n.tenEn ? ` — ${n.tenEn}` : ''}`;
  if (n.cap === 6) return `${n.id}${n.tenEn ? ` — ${n.tenEn}` : ''}`;
  if (n.cap === 8) return `${n.id} ${n.tenVi}${n.laPhanNhom && n.laPhanNhom !== n.id.slice(0, 4) ? `  (= phân nhóm ${n.laPhanNhom}${n.tenEn ? `: ${n.tenEn}` : ''})` : ''}${n.loaiKhacTran ? '  [LK]' : n.loaiKhac ? '  [LK có điều kiện]' : ''}`;
  if (n.cap === 'NHOM_MOT_GACH') return n.tenVi ? `[${n.id}] ${n.tenVi}` : `[${n.id} — nhóm một gạch, tên bị lược]`;
  if (n.cap === 'TIEU_DE_QG') return n.tenVi ? `[${n.id}] ${n.tenVi}` : `[${n.id} — tiêu đề quốc gia, tên bị lược${n.nghiLoaiKhac ? ', nghi "Loại khác:"' : ''}]`;
  if (n.cap === 'TANG_KHONG_MA') return `[${n.id}] ${n.tenVi}  (tầng không mã, biểu thuế r${n.r}, gạch ${n.gach})`;
  return `[${n.id}]`;
}
function inCay(gocId, layNut, layCon) {
  const lines = [];
  const walk = (id, ind) => {
    const n = layNut(id); if (!n) return;
    lines.push(`${'  '.repeat(ind)}${nhanIn(n)}${n.cap === 8 && n.gach > n.depth ? `  (gạch ${n.gach})` : ''}`);
    for (const c of layCon(id)) walk(c, ind + 1);
  };
  walk(gocId, 0);
  return lines.join('\n');
}

/** In cây dạng chữ từ một nút bất kỳ: chương (2 số), nhóm (4 số), phân nhóm (6 số)… (cho báo cáo và mẫu duyệt). */
function render(code) {
  const t = tree();
  return inCay(nodes_has(t, code), (id) => t.nodes.get(id), (id) => t.nodes.get(id)?.children || []);
}

function nodes_has(t, code) { const d = digits(code); return t.nodes.has(code) ? code : t.nodes.has(d) ? d : d.slice(0, 4); }

// ── TẦNG KHÔNG MÃ (#577) ──────────────────────────────────────────────────────────────────────────────────────
/**
 * Biểu thuế Tổng cục có những dòng TIÊU ĐỀ KHÔNG MÃ ("- - - Loại khác:", "- - Bộ phận và phụ kiện:") gom một số dòng 8 số
 * thành một tầng mà chữ số của mã không mang (lib/ho-so/tang-khong-ma.js tìm chúng: tiêu đề không mã của sheet chính KHÔNG
 * nối khớp-tập vào nút nào, kèm các dòng 8 số dưới nó theo số gạch). Cây theo chữ số làm mất tầng này: dòng dưới tầng bị treo
 * làm anh em của dòng bên ngoài.
 *
 * LỚP TẦNG dựng lại tầng thành NÚT ẢO `<pn6>~r<dòng biểu>` — `{cap: 'TANG_KHONG_MA', pn6, r, gach, tenVi (nguyên văn, bỏ gạch
 * và ":"), tenViNguyenVan, tenNguon: 'bieu-thue@<bản>', suyRa: true, khongMa: true, parent, children}` — CHỈ trong lớp tầng:
 * tangCua(pn6) / chaTang(id) / conTang(id) / nodeOf(<id tầng>) / renderTang(pn6). Cây theo chữ số (tree().nodes, parent /
 * children của nút số, render, khối `cay` của sổ tay) KHÔNG đổi. Người dùng lớp tầng: luật đi ranh giới 6→8 số
 * (lib/dieu-kien-so.js#duongDiDong8), cổng ranh giới (lib/ho-so/cong-ranh-gioi.js), câu chọn gửi khách
 * (lib/so-tay-cau-hoi.js#conCoTen) và — từ #725 — phạm vi "Loại khác"
 * (loaiKhacOf / exclusionLeavesByTier / namedExclusionLeaves → /api/tree, sổ tay lúc chạy, soát tờ khai): 84818072 thuộc tầng
 * "Van bi" chứ không gộp với "Van cổng …" 73–77 dưới nhóm chữ số không tên 8481807.
 *
 * Đặt một tầng (tầng ngoài trước: nhiều lá hơn, rồi ít gạch hơn): đi xuống từ gốc phân nhóm tới nút sâu nhất (số hoặc tầng)
 * chứa trọn tập lá L của tầng; tại đó các con phải chia sạch theo L (con nằm trọn trong L hoặc trọn ngoài L) và hội các con
 * trong L đúng bằng L —
 *   - một phần con, liền nhau  → CO_NUT: chèn nút tầng vào vị trí con đầu, các con đó thành con của nút tầng;
 *   - mọi con của một nút tầng → CO_NUT: tầng lồng cùng tập lá (nút tầng mới làm con duy nhất của nút tầng ngoài);
 *   - mọi con của gốc phân nhóm, hoặc của tiêu đề số ĐÃ có cùng tên → TRUNG: cùng một tiêu đề (vd 950300 r18732 = 9503009
 *     "Loại khác" tên lấy từ sheet khác) — không dựng nút;
 *   - mọi con của tiêu đề số BỊ LƯỢC TÊN → CO_NUT, nút tầng THAY tiêu đề số đó trong lớp tầng (`thay[]`);
 *   - còn lại (cắt ngang con, không liền nhau, trùng tập mà khác tên, lá ngoài cây) → KHONG_DAT: không biểu diễn được, giữ chặn.
 * Gạch chỉ dùng để biết dòng nào dưới tiêu đề không mã (như tang-khong-ma.js); quan hệ giữa các nút số vẫn ăn theo chữ số.
 *
 * NHÓM CHỮ SỐ KHÔNG TÊN — TRONG SUỐT (#606/#577, 848180): tiêu đề quốc gia 7 số mà cây theo chữ số dựng ra nhưng biểu thuế
 * KHÔNG có dòng nào cho nó (không dòng có mã, không tiêu đề không mã nào có tập dòng 8 số dưới nó đúng bằng tập lá của nút) chỉ
 * là cách đánh số, không phải một tầng của biểu: 848180 r14562 "Loại khác:" có mười mục gạch 3 làm con trực tiếp, cây chữ số chia
 * chúng thành 8481807/8481808/8481809 nên 84818097 "Loại khác, …" chỉ phủ định anh em trong 8481809. Trong LỚP TẦNG, nút như
 * vậy bị bỏ (trước khi đặt tầng không mã): con của nó nối thẳng vào cha của nó, đúng vị trí; "Loại khác" phủ định đủ tập anh em
 * mà chữ biểu định nghĩa. Nhận diện CHỈ từ dữ liệu biểu thuế (laNhomChuSoKhongTen) — không đoán theo tên; thiếu biểu thuế hoặc
 * tập dòng 8 số của phân nhóm trong biểu lệch tập lá của cây ⇒ không làm trong suốt (giữ chặn tieu-de-bi-luoc-ten như cũ).
 * Danh sách ở `tangCua(pn6).trongSuot`. Cây theo chữ số (tree()) vẫn không đổi.
 */
const RE_TANG = /^(\d{6})~r(\d+)$/;
const laIdTang = (v) => RE_TANG.test(String(v == null ? '' : v).trim());
/** Chuẩn hoá mã/id nút: id tầng `<pn6>~r<dòng>` giữ nguyên, còn lại chỉ giữ chữ số. */
const chuanMa = (v) => { const s = String(v == null ? '' : v).trim(); return RE_TANG.test(s) ? s : digits(s); };
let tangCache = new Map();
let trongSuotBat = true;

/**
 * Nút `n` (đang xét trong phân nhóm) có phải NHÓM CHỮ SỐ KHÔNG TÊN không — chỉ từ dữ liệu biểu thuế, không theo tên.
 * @param {object} n nút cây chữ số
 * @param {string[]} laNut tập lá (8 số) của n theo cây
 * @param {null|{laPhanNhom: string[], laCay: string[], ma: Set<string>, tieuDe: {dongDuoi: string[]}[]}} bt dữ liệu biểu thuế của
 *   phân nhóm: dòng 8 số trong biểu (`laPhanNhom`), lá của phân nhóm theo cây (`laCay`), mọi mã có dòng (`ma`), mọi tiêu đề không
 *   mã trong phạm vi (`tieuDe`). null = thiếu biểu thuế ⇒ false.
 */
function laNhomChuSoKhongTen(n, laNut, bt) {
  if (!n || n.cap !== 'TIEU_DE_QG' || !n.suyRa || n.tenVi) return false;
  if (!bt || !Array.isArray(bt.laPhanNhom) || !bt.laPhanNhom.length || !Array.isArray(laNut) || !laNut.length) return false;
  // Biểu thuế phải phủ ĐÚNG tập lá của phân nhóm theo cây — lệch (dòng thiếu/thừa) thì tập dòng dưới tiêu đề không so được.
  const bieu = new Set(bt.laPhanNhom);
  if (bieu.size !== bt.laCay.length || !bt.laCay.every((h) => bieu.has(h))) return false;
  if (bt.ma.has(n.id)) return false; // có dòng mang chính mã của nút
  const khoa = (ds) => [...ds].sort().join(',');
  const k = khoa(laNut);
  return !bt.tieuDe.some((x) => khoa(x.dongDuoi) === k); // có tiêu đề không mã đúng tập lá ⇒ nút có dòng (dù chưa nối tên)
}

function dungTang(code) {
  const t = tree();
  const out = { pn6: code, goc: null, bieuThue: null, tang: [], ds: [], trung: [], thay: [], khongDat: [], trongSuot: [], nut: new Map(), cha: new Map(), con: new Map() };
  const goc = code.length === 6 ? nodeOf(code) : null;
  if (!goc || goc.cap === 8 || !(goc.cap === 6 || (goc.cap === 4 && code.endsWith('00')))) return out;
  out.goc = goc.id;
  const init = (id) => { const n = t.nodes.get(id); if (!n || n.cap === 8) return; out.con.set(id, [...n.children]); for (const c of n.children) { out.cha.set(c, id); init(c); } };
  init(goc.id);
  let raw = []; let ver = null; let bt = null;
  try {
    const TKM = require('./ho-so/tang-khong-ma');
    raw = TKM.tangKhongMa(code); ver = TKM.nguonBieuThue().ver;
    const dm = TKM.dongCoMa(code);
    if (dm) bt = { laPhanNhom: dm.la, ma: dm.ma, tieuDe: TKM.tieuDeTrongPhanNhom(code) };
  } catch { raw = []; bt = null; }
  out.bieuThue = ver;
  const nutV = (id) => out.nut.get(id) || t.nodes.get(id);
  const la = (id) => { const n = nutV(id); if (!n) return []; if (n.cap === 8) return [id]; return (out.con.get(id) || []).flatMap(la); };
  // Nhóm chữ số không tên ⇒ trong suốt: con nối thẳng vào cha, đúng vị trí (trước khi đặt tầng không mã).
  out.trongSuot = [];
  if (trongSuotBat && bt) {
    const btPn = { ...bt, laCay: la(goc.id) };
    const ds = [...out.cha.keys()].filter((id) => laNhomChuSoKhongTen(t.nodes.get(id), la(id), btPn));
    for (const X of ds) {
      const P = out.cha.get(X); const kids = out.con.get(X) || [];
      out.con.set(P, out.con.get(P).flatMap((c) => (c === X ? kids : [c])));
      for (const c of kids) out.cha.set(c, P);
      out.con.delete(X); out.cha.delete(X);
      out.trongSuot.push({ nut: X, cha: P, con: [...kids] });
    }
  }
  const trangThai = new Map();
  const thuTu = raw.map((x, i) => ({ x, i })).sort((a, b) => b.x.dongDuoi.length - a.x.dongDuoi.length || a.x.gach - b.x.gach || a.x.r - b.x.r);
  for (const { x, i } of thuTu) {
    const L = new Set(x.dongDuoi);
    const id = `${code}~r${x.r}`;
    const tenVi = boHaiCham(stripDashes(x.chu));
    const khongDat = (lyDo) => trangThai.set(i, { trangThai: 'KHONG_DAT', lyDo });
    const chua = (ids) => [...L].every((h) => ids.includes(h));
    if (!chua(la(goc.id))) { khongDat('la-ngoai-cay'); continue; }
    let X = goc.id;
    for (;;) { const nx = (out.con.get(X) || []).find((c) => nutV(c).cap !== 8 && chua(la(c))); if (!nx) break; X = nx; }
    const kids = out.con.get(X) || [];
    const trong = []; let cat = false;
    kids.forEach((c, k) => { const lc = la(c); const n = lc.filter((h) => L.has(h)).length; if (n && n === lc.length) trong.push(k); else if (n) cat = true; });
    const hoi = trong.reduce((a, k) => a + la(kids[k]).length, 0);
    if (cat || hoi !== L.size) { khongDat('cat-ngang-nut-so'); continue; }
    const nX = nutV(X);
    const tao = (parent, children) => {
      const n = { id, cap: 'TANG_KHONG_MA', pn6: code, r: x.r, gach: x.gach, tenVi, tenViNguyenVan: x.chu, tenNguon: ver ? `bieu-thue@${ver}` : null, suyRa: true, khongMa: true, parent, children: [] };
      out.nut.set(id, n); out.con.set(id, children); out.cha.set(id, parent);
      for (const c of children) out.cha.set(c, id);
      trangThai.set(i, { trangThai: 'CO_NUT', id });
      return n;
    };
    if (trong.length === kids.length) {
      if (nX.cap === 'TANG_KHONG_MA') { tao(X, [...kids]); out.con.set(X, [id]); continue; }
      if (X === goc.id) { trangThai.set(i, { trangThai: 'TRUNG', nut: X }); out.trung.push({ r: x.r, chu: x.chu, nut: X }); continue; }
      if (nX.tenVi) {
        if (squashTen(nX.tenVi) === squashTen(tenVi)) { trangThai.set(i, { trangThai: 'TRUNG', nut: X }); out.trung.push({ r: x.r, chu: x.chu, nut: X }); continue; }
        // 07/11/2026 (#1109, 984914 r19480): tiêu đề "Loại khác:" TRẦN cùng tập lá với nút có tên khác ("- - Loại khác:" ⊃ "- - -
        // Loại dùng cho các xe khác thuộc Chương 87:") là tầng BỌC NGOÀI nút đó (phần còn lại của anh em nó) — không phải mâu thuẫn tên.
        // Cũng vậy khi tiêu đề ở GẠCH NGOÀI dòng tên của nút (gạch nhỏ hơn — 984928 r19614 "- - Trục truyền động…:" ⊃ r19615 "- - -
        // Trục cam và trục khuỷu…:" ⊃ 9849281 "- - - - Loại khác"): tiêu đề có tên lồng nhau cùng tập lá ⇒ tầng bọc ngoài, giữ cả hai tên.
        if (isBareOther(tenVi) || (typeof nX.gachTen === 'number' && typeof x.gach === 'number' && x.gach < nX.gachTen)) {
          const P = out.cha.get(X);
          tao(P, [X]);
          out.con.set(P, out.con.get(P).map((c) => (c === X ? id : c)));
          continue;
        }
        khongDat('trung-tap-khac-ten');
        continue;
      }
      // Tiêu đề số bị lược tên mà tập lá đúng bằng tầng: nút tầng thay nó trong lớp tầng.
      const P = out.cha.get(X);
      tao(P, [...kids]);
      out.con.set(P, out.con.get(P).map((c) => (c === X ? id : c)));
      out.con.delete(X); out.cha.delete(X);
      out.thay.push({ r: x.r, nut: X, id });
      continue;
    }
    if (trong.some((k, j) => j && k !== trong[j - 1] + 1)) { khongDat('khong-lien-nhau'); continue; }
    const thanhVien = trong.map((k) => kids[k]);
    tao(X, thanhVien);
    out.con.set(X, [...kids.slice(0, trong[0]), id, ...kids.slice(trong[trong.length - 1] + 1)]);
  }
  for (const n of out.nut.values()) { n.parent = out.cha.get(n.id); n.children = out.con.get(n.id) || []; }
  out.tang = [...out.nut.values()].sort((a, b) => a.r - b.r);
  out.ds = raw.map((x, i) => ({ ...x, ...trangThai.get(i) }));
  out.khongDat = out.ds.filter((x) => x.trangThai === 'KHONG_DAT');
  return out;
}
const squashTen = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Lớp tầng của một phân nhóm 6 số: { pn6, goc, bieuThue, tang: nút tầng[], ds: mọi tầng không mã gốc kèm trangThai
 * (CO_NUT + id | TRUNG + nut | KHONG_DAT + lyDo), trung[], thay[], khongDat[], trongSuot: [{nut, cha, con}] (nhóm chữ số không tên đã
 * bỏ), nut/cha/con: Map của lớp tầng }.
 */
function tangCua(pn6) {
  const code = digits(pn6).slice(0, 6);
  if (!tangCache.has(code)) tangCache.set(code, dungTang(code));
  return tangCache.get(code);
}
/**
 * Bật/tắt làm trong suốt nhóm chữ số không tên (mặc định BẬT) và xoá bộ đệm lớp tầng. Chỉ để test đối chiếu trước/sau
 * (scripts/test-hs-tree-trong-suot.mjs) — runtime không gọi.
 */
function datTrongSuot(bat) { trongSuotBat = Boolean(bat); tangCache = new Map(); }
/** Lớp tầng chứa nút `id` (id tầng, hoặc nút số nằm trong cây con của phân nhóm), hoặc null. */
function lopCua(id) {
  const m = id.match(RE_TANG);
  if (m) return tangCua(m[1]);
  if (id.length >= 6) { const v = tangCua(id.slice(0, 6)); return v.goc === id || v.cha.has(id) ? v : null; }
  if (id.length === 4) { const v = tangCua(`${id}00`); return v.goc === id ? v : null; }
  return null;
}
/** Cha của một nút trong lớp tầng (nút số ngoài phân nhóm có tầng: cha theo chữ số). Id tầng không có → null. */
function chaTang(id) {
  const i = chuanMa(id); const v = lopCua(i);
  if (v && v.cha.has(i)) return v.cha.get(i);
  if (laIdTang(i)) return null;
  return tree().nodes.get(i)?.parent || null;
}
/** Con của một nút trong lớp tầng (tầng chen vào giữa); ngoài lớp tầng = con theo chữ số. */
function conTang(id) {
  const i = chuanMa(id); const v = lopCua(i);
  if (v && v.con.has(i)) return [...v.con.get(i)];
  if (laIdTang(i)) return [];
  return [...(tree().nodes.get(i)?.children || [])];
}
/** In cây của một phân nhóm có nút tầng (cho gói soạn ranh giới). */
function renderTang(pn6) {
  const v = tangCua(pn6);
  if (!v.goc) return render(pn6);
  return inCay(v.goc, (id) => nodeOf(id), (id) => conTang(id));
}

module.exports = { tree, reset, nodeOf, ancestorsOf, siblingsOf, namedSiblingLeaves, namedExclusionLeaves, exclusionLeavesByTier, labelOf, loaiKhacOf, tieuDeGiua, laCuaTang, dauHieuGopNhanh, stats, render, isBareOther, isOther, tangCua, chaTang, conTang, renderTang, chuanMa, laIdTang, laNhomChuSoKhongTen, datTrongSuot };
