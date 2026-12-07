// lib/plhq-registry.js — tra hiệu lực văn bản trong sổ đăng ký cộng đồng oz-wiki-plhq.
//
// Cột chính sách (`cs`) của biểu thuế dẫn văn bản theo nhiều kiểu viết ("1182/QĐ-BCT-PL2-2021",
// "12/2022/TT-BGTVT PL1", "01/2024/TT-BNNPTNT M9", "2711/QĐ-BKHCN 2022"). Module này rút số hiệu,
// đưa về khoá chung với kho cộng đồng (tools/lib/registry.mjs → khoa()) và trả tình trạng hiệu lực,
// văn bản thay thế, mức xác minh. Không đổi `cs`; chỉ báo.
const fs = require('fs');
const { dataReadPath } = require('./data-paths');
const { keywords, meaningful } = require('./vi-tokens');

const WIKI = 'https://github.com/ozvietnam/oz-wiki-plhq/blob/main/registry/van-ban';
// Số hiệu trong chữ: 28/2026/TT-BCT, 08/2015/NĐ-CP, 1182/QĐ-BCT, 10.2022/TT-BTTT, 54/2014/QH13
const RE_SO_HIEU = /\b\d{1,5}(?:[./](?:I_)?\d{4})?\/(?:TT|FT|NĐ|ND|QĐ|QD|NQ|TTLT)-[A-ZĐa-z]+|\b\d{1,3}\/\d{4}\/QH\d{2}\b/g;
// Lỗi gõ hay gặp trong biểu thuế → ký hiệu đúng.
const SUA_KY_HIEU = { BHKCN: 'BKHCN', BTTT: 'BTTTT', BBNPTNT: 'BNNPTNT', BNNMT: 'BNNPTNT' };

let _so = null;
function load() {
  if (_so) return _so;
  try {
    const raw = JSON.parse(fs.readFileSync(dataReadPath('plhq-registry.json'), 'utf8'));
    const theoKhoa = new Map();
    // Số hiệu chuẩn trước, cách viết khác (so_hieu_khac — vd lỗi gõ trong biểu thuế) sau, không đè.
    for (const d of raw.documents || []) theoKhoa.set(khoa(d.soHieu), d);
    for (const d of raw.documents || []) for (const s of d.soHieuKhac || []) if (!theoKhoa.has(khoa(s))) theoKhoa.set(khoa(s), d);
    _so = { meta: { registryVersion: raw.registryVersion, syncedAt: raw.syncedAt, total: raw.total, repo: raw.repo }, theoKhoa, documents: raw.documents || [] };
  } catch {
    _so = { meta: null, theoKhoa: new Map(), documents: [] };
  }
  return _so;
}

/** Khoá so khớp — giống khoa() của oz-wiki-plhq + sửa lỗi gõ + bỏ năm/I_ thừa trước loại văn bản. */
function khoa(soHieu) {
  let s = String(soHieu || '').normalize('NFC').toUpperCase().replace(/Đ/g, 'D').replace(/\s+/g, '').replace(/[.,;:]$/, '');
  s = s.replace(/^(\d+)\.(\d{4})\//, '$1/$2/').replace(/\/I_(\d{4})\//, '/$1/').replace(/\/FT-/, '/TT-');
  // QĐ của bộ: "1182/2021/QD-BCT" → "1182/QD-BCT" (số hiệu chuẩn không mang năm)
  s = s.replace(/^(\d+)\/\d{4}\/QD-(?!TTG)/, '$1/QD-');
  s = s.replace(/-([A-Z]+)$/, (m, k) => `-${SUA_KY_HIEU[k] || k}`);
  return s;
}

/** Rút các số hiệu (đã chuẩn hoá, không trùng) trong một đoạn chữ chính sách. */
function trichSoHieu(text) {
  const seen = new Map();
  for (const m of String(text || '').match(RE_SO_HIEU) || []) {
    const k = khoa(m);
    if (!seen.has(k)) seen.set(k, m);
  }
  return [...seen.entries()].map(([k, raw]) => ({ khoa: k, raw }));
}

function tomTat(d) {
  const ng = d.quanHeNguoc || {};
  const ds = (ten) => (ng[ten] || []).map((e) => e.tu);
  return {
    soHieu: d.soHieu,
    ten: d.ten,
    coQuan: d.coQuan || null,
    tinhTrang: d.tinhTrang,
    hetHieuLucTu: d.hetHieuLucTu,
    biThayTheBoi: ds('bi_thay_the_boi'),
    biBaiBoBoi: ds('bi_bai_bo_boi'),
    biSuaDoiBoi: ds('bi_sua_doi_boi'),
    biTamNgungBoi: ds('bi_tam_ngung_boi'),
    hieuLucDaDoiChieu: d.xacMinh?.hieuLucDaDoiChieu === true,
    xacMinh: d.xacMinh?.muc || 'CHUA_XAC_MINH',
    url: d.slug ? `${WIKI}/${d.slug}.yaml` : null,
  };
}

/**
 * registryReview(csText) → null | {
 *   citations: [{ cited, found, ...tomTat }],
 *   counts: { total, found, notFound, expired, unverified },
 *   registryVersion, syncedAt
 * }
 */
function registryReview(csText) {
  const { meta, theoKhoa } = load();
  if (!meta) return null;
  const cites = trichSoHieu(csText);
  if (!cites.length) return null;
  const citations = cites.map(({ khoa: k, raw }) => {
    const d = theoKhoa.get(k);
    return d ? { cited: raw, found: true, ...tomTat(d) } : { cited: raw, found: false };
  });
  const found = citations.filter((c) => c.found);
  return {
    citations,
    counts: {
      total: citations.length,
      found: found.length,
      notFound: citations.length - found.length,
      expired: found.filter((c) => c.tinhTrang === 'HET_HIEU_LUC').length,
      unverified: found.filter((c) => !c.hieuLucDaDoiChieu).length,
    },
    registryVersion: meta.registryVersion,
    syncedAt: meta.syncedAt,
  };
}

function lookup(soHieu) {
  // Số hiệu có thể kèm hậu tố phụ lục / năm ("1182/QĐ-BCT-PL2-2021") — rút số hiệu trước khi tra.
  const raw = trichSoHieu(soHieu)[0]?.raw || soHieu;
  const d = load().theoKhoa.get(khoa(raw));
  return d ? tomTat(d) : null;
}

// 25 viết tắt thường gặp khi khách tìm theo tên (vd "thuế GTGT", "ATTP") ↔ dạng đầy đủ trên sổ
// (đồng bộ với oz-wiki-plhq). Không mở rộng thì TB-TCHQ ghi đúng chữ viết tắt
// chiếm hết top-N hoặc văn bản nguồn chính bị trượt hoàn toàn.
const VIET_TAT_TEN = {
  gtgt: 'gia tri gia tang',
  ktcn: 'kiem tra chuyen nganh',
  attp: 'an toan thuc pham',
  cbpg: 'chong ban pha gia',
  pvtm: 'phong ve thuong mai',
  co: 'xuat xu hang hoa',
  xnk: 'xuat nhap khau',
  hq: 'hai quan',
  ttdb: 'tieu thu dac biet',
  bvmt: 'bao ve moi truong',
  tntx: 'tam nhap tai xuat',
  dncx: 'doanh nghiep che xuat',
  qlrr: 'quan ly rui ro',
  kstq: 'kiem tra sau thong quan',
  gcn: 'giay chung nhan',
  qcvn: 'quy chuan ky thuat quoc gia',
  tcvn: 'tieu chuan quoc gia',
  vbhn: 'van ban hop nhat',
  vphc: 'vi pham hanh chinh',
  mfn: 'thue suat uu dai',
  acfta: 'asean trung quoc',
  evfta: 'viet nam lien minh chau au',
  rcep: 'doi tac kinh te toan dien khu vuc',
  kd: 'kiem dich',
  ktcl: 'kiem tra chat luong',
};

// Cùng độ khớp: văn bản đang hiệu lực trước văn bản đã hết hiệu lực, rồi mới xét cấp văn bản
// (Luật/NĐ/TT trước thông báo TB-TCHQ — tránh TB hoặc văn bản cũ chiếm hết slot top-N).
const UU_TIEN_HIEU_LUC = {
  CON_HIEU_LUC: 3,
  HET_HIEU_LUC_MOT_PHAN: 2,
  CHUA_CO_HIEU_LUC: 1,
  TAM_NGUNG_HIEU_LUC: 0,
  CHUA_XAC_MINH: 0,
  HET_HIEU_LUC: -1,
};

const UU_TIEN_LOAI = {
  LUAT: 100,
  NGHI_QUYET: 90,
  NGHI_DINH: 80,
  THONG_TU: 70,
  THONG_TU_LIEN_TICH: 68,
  VAN_BAN_HOP_NHAT: 65,
  QUYET_DINH: 50,
  DIEU_UOC: 45,
  TIEU_CHUAN: 40,
  CONG_VAN: 20,
  THONG_BAO: 10,
};

function foldTimTen(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function hayCoTokenTen(hay, token) {
  if (hay.includes(token)) return true;
  const moRong = VIET_TAT_TEN[token];
  return Boolean(moRong && hay.includes(moRong));
}

function searchByTen(query, limit = 10) {
  const q = foldTimTen(query).trim();
  if (q.length < 3) return [];
  const tokens = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  if (!tokens.length) return [];
  const results = [];
  for (const d of load().documents || []) {
    // Chuẩn hoá dấu câu thành khoảng trắng để cụm nhiều từ (vd "tạm nhập, tái xuất") khớp được moRong.
    const hay = `${foldTimTen(d.ten)} ${foldTimTen(d.soHieu)}`.replace(/[^a-z0-9]+/g, ' ').trim();
    const matched = tokens.filter((t) => hayCoTokenTen(hay, t)).length;
    if (matched >= Math.ceil(tokens.length * 0.5)) {
      results.push({
        ...tomTat(d),
        doKhop: Math.round((matched / tokens.length) * 100),
        _uuTienHieuLuc: UU_TIEN_HIEU_LUC[d.tinhTrang] ?? 0,
        _uuTienLoai: UU_TIEN_LOAI[d.loai] || 0,
      });
    }
  }
  results.sort((a, b) => b.doKhop - a.doKhop || b._uuTienHieuLuc - a._uuTienHieuLuc || b._uuTienLoai - a._uuTienLoai);
  return results.slice(0, limit).map(({ _uuTienHieuLuc, _uuTienLoai, ...rest }) => rest);
}

// Trạng thái trong thư viện riêng (data/legal-docs.json) → các tình trạng của sổ cộng đồng được coi là khớp.
const TUONG_THICH = {
  ACTIVE: ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'],
  AMENDED: ['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'],
  EXPIRED: ['HET_HIEU_LUC', 'TAM_NGUNG_HIEU_LUC'],
  REPLACED: ['HET_HIEU_LUC'],
};

/**
 * Tình trạng theo sổ cộng đồng của một văn bản trong thư viện riêng, kèm cờ lệch.
 * statusConflict = true khi sổ cộng đồng ĐÃ ghi tình trạng (không phải CHUA_XAC_MINH) mà khác thư viện.
 * Không tự sửa thư viện: lệch là việc cần người đối chiếu nguồn A.
 */
function docRegistry(code, libraryStatus) {
  const r = lookup(code);
  if (!r) return null;
  const ok = TUONG_THICH[libraryStatus];
  const statusConflict = Boolean(ok) && r.tinhTrang !== 'CHUA_XAC_MINH' && !ok.includes(r.tinhTrang);
  return { ...r, statusConflict };
}

/** Các văn bản thư viện riêng lệch tình trạng với sổ cộng đồng. docs: [{ code, status, titleVi }]. */
function libraryConflicts(docs) {
  const out = [];
  for (const d of docs || []) {
    const r = docRegistry(d.code, d.status);
    if (r?.statusConflict) out.push({ code: d.code, libraryStatus: d.status, registry: r });
  }
  return out;
}

function registryMeta() {
  return load().meta;
}

// ── Lớp mã HS ↔ văn bản (data/plhq-hs-index.json ← dist/hs-index.json của kho; docs/luoc-do-danh-muc-hs.md) ──
const WIKI_RAW = 'https://github.com/ozvietnam/oz-wiki-plhq/blob/main';
let _hs = null;
function loadHs() {
  if (_hs) return _hs;
  try {
    const raw = JSON.parse(fs.readFileSync(dataReadPath('plhq-hs-index.json'), 'utf8'));
    // Chỉ mục theo tiền tố 4/6/8 số → các dòng bảng.
    const theoMa = new Map();
    // Dòng KHÔNG có mã (hs: null — văn bản dẫn chiếu / mô tả mặt hàng, vd 24/2026/TT-BYT "Sản phẩm,
    // hàng hóa là thiết bị y tế") trước đây bị bỏ → mất hẳn. CEO 08/10/2026: hàng có chính sách mà
    // chỉ dò được theo TÊN thì phải gắn cờ "NV kiểm". Gom vào chỉ mục tên theo từ khoá.
    const theoTen = { entries: [], byToken: new Map() };
    // Văn bản ĐÃ có bảng mã HS trong chỉ mục (ít nhất một dòng có mã) — khoá chuẩn số hiệu.
    const bangMa = new Map(); // khoá → bảng đã đối chiếu bản gốc (table.verified === true)?
    for (const d of raw.documents || []) {
      for (const r of d.rows || []) {
        if (!r.hs) {
          if (!r.moTa || !meaningful(r.moTa)) continue; // "Sản phẩm" trơn → không khớp được gì
          const e = {
            soHieu: d.soHieu, ten: d.ten, moTa: r.moTa, loaiTacDong: r.loaiTacDong, dieuKien: r.dieuKien || null,
            nhanh: r.nhom || null, phuLuc: r.phuLuc || null, danChieu: r.danChieu || null, tinhTrang: d.tinhTrang,
            hieuLucTu: d.hieuLucTu, hetHieuLucTu: d.hetHieuLucTu, active: dangApDung(d, todayVN()),
          };
          const idx = theoTen.entries.push(e) - 1;
          for (const k of keywords(r.moTa)) {
            if (!theoTen.byToken.has(k)) theoTen.byToken.set(k, []);
            theoTen.byToken.get(k).push(idx);
          }
          continue;
        }
        if (!theoMa.has(r.hs)) theoMa.set(r.hs, []);
        theoMa.get(r.hs).push({ d, r });
        if (!bangMa.has(khoa(d.soHieu)) || d.table?.verified === true) bangMa.set(khoa(d.soHieu), d.table?.verified === true);
      }
    }
    _hs = { meta: { registryVersion: raw.registryVersion, syncedAt: raw.syncedAt, documents: (raw.documents || []).length }, theoMa, theoTen, bangMa };
  } catch {
    _hs = { meta: null, theoMa: new Map(), theoTen: { entries: [], byToken: new Map() }, bangMa: new Map() };
  }
  return _hs;
}

/**
 * coBangMa(soHieu, { daDoiChieu }) → true khi chỉ mục danh mục (plhq-hs-index) đã có bảng mã HS của văn bản này (ít nhất một
 * dòng có mã); `daDoiChieu: true` ⇒ bảng còn phải được đối chiếu bản gốc (table.verified === true). Dùng để biết "mã không
 * có trong bảng của văn bản X" là thông tin thật hay chỉ vì bảng X chưa nạp / chưa soát đủ (#2776).
 */
function coBangMa(soHieu, { daDoiChieu = false } = {}) {
  const m = loadHs().bangMa;
  const k = khoa(soHieu);
  return m.has(k) && (!daDoiChieu || m.get(k) === true);
}

/**
 * nameListings() → { entries: [{ soHieu, ten, moTa, loaiTacDong, dieuKien, nhanh, active, … }], byToken: Map<từ khoá, [idx]> }
 * Dòng bảng không có mã HS — chỉ khớp được theo tên gọi (lib/policy-name-match.js). Không có mã nên
 * KHÔNG lọc được theo chương; người khớp phải tự cân nhắc.
 */
function nameListings() {
  return loadHs().theoTen;
}

const todayVN = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

/** Văn bản đang áp dụng tại ngày asOf (theo sổ cộng đồng). */
function dangApDung(d, asOf) {
  if (d.hetHieuLucTu && d.hetHieuLucTu <= asOf) return false;
  if (['CON_HIEU_LUC', 'HET_HIEU_LUC_MOT_PHAN'].includes(d.tinhTrang)) return !d.hieuLucTu || d.hieuLucTu <= asOf;
  if (d.tinhTrang === 'CHUA_CO_HIEU_LUC') return Boolean(d.hieuLucTu && d.hieuLucTu <= asOf);
  return false; // HET_HIEU_LUC, TAM_NGUNG_HIEU_LUC, CHUA_XAC_MINH → không khẳng định đang áp dụng
}

/**
 * hsListings(hs8, { asOf }) → [{ soHieu, ten, tinhTrang, active, match:{level, code}, moTa, moTaMau[], soDong, phuLuc, nhom, loaiTacDong,
 *   mucRuiRo, dieuKien, trang, effectiveFrom, effectiveTo, hieuLucDaDoiChieu, table:{source, verified}, url }]
 * Khớp theo tiền tố: dòng 8 số khớp đúng mã; dòng 4/6 số khớp mọi mã bên dưới (phải đọc dieuKien).
 * Văn bản chưa xác minh / hết hiệu lực vẫn trả về nhưng active=false — để thấy lịch sử, không để kết luận.
 */
function hsListings(hs, { asOf = todayVN() } = {}) {
  const code = String(hs || '').replace(/\D/g, '');
  if (code.length !== 8) return [];
  const { theoMa } = loadHs();
  const out = [];
  // Một phụ lục có thể liệt kê hàng trăm mặt hàng cùng một mã (vd 09/2024/TT-BYT: 808 loại thuốc
  // đều 3004.90.99) → gộp các dòng giống nhau về nghĩa vụ thành MỘT mục, đếm soDong, giữ ≤ 3 mô tả mẫu.
  const groups = new Map();
  for (const len of [8, 6, 4]) {
    for (const { d, r } of theoMa.get(code.slice(0, len)) || []) {
      const key = [d.soHieu, len, r.hs, r.phuLuc, r.loaiTacDong, r.mucRuiRo, r.dieuKien].join('\u0001');
      const g = groups.get(key);
      if (g) {
        g.soDong += 1;
        if (r.moTa && g.moTaMau.length < 3 && !g.moTaMau.includes(r.moTa)) g.moTaMau.push(r.moTa);
        continue;
      }
      const item = {
        soHieu: d.soHieu,
        ten: d.ten,
        coQuan: d.coQuan || null,
        tinhTrang: d.tinhTrang,
        active: dangApDung(d, asOf),
        match: { level: `HS${len}`, code: r.hs },
        moTa: r.moTa,
        moTaMau: r.moTa ? [r.moTa] : [],
        soDong: 1,
        phuLuc: r.phuLuc,
        nhom: r.nhom,
        loaiTacDong: r.loaiTacDong,
        mucRuiRo: r.mucRuiRo,
        dieuKien: r.dieuKien,
        trang: r.trang,
        effectiveFrom: d.hieuLucTu,
        effectiveTo: d.hetHieuLucTu,
        hieuLucDaDoiChieu: d.hieuLucDaDoiChieu,
        table: { source: d.table?.source || null, verified: d.table?.verified === true },
        url: d.table?.file ? `${WIKI_RAW}/${d.table.file}` : null,
      };
      groups.set(key, item);
      out.push(item);
    }
  }
  return out;
}

function hsIndexMeta() {
  return loadHs().meta;
}

/** Toàn bộ văn bản của bản chụp (cho /api/dataset?resource=hieu_luc_sap_doi). */
function allDocuments() { return load().documents.slice(); }

module.exports = {
  allDocuments,
  VIET_TAT_TEN,
  searchByTen, registryReview, lookup, registryMeta, trichSoHieu, khoa, docRegistry, libraryConflicts, hsListings, nameListings, hsIndexMeta, coBangMa };
